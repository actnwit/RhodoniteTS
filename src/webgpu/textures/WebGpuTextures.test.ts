import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { TextureFormat } from '../../foundation/definitions/TextureFormat';
import { TextureParameter } from '../../foundation/definitions/TextureParameter';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
import { WebGpuTextures } from './WebGpuTextures';

const USAGE = { TEXTURE_BINDING: 1, COPY_DST: 2, COPY_SRC: 4, RENDER_ATTACHMENT: 8 };
const TEXTURE_USAGE = USAGE.TEXTURE_BINDING | USAGE.COPY_DST | USAGE.RENDER_ATTACHMENT;
const RENDER_TARGET_USAGE = USAGE.TEXTURE_BINDING | USAGE.COPY_DST | USAGE.COPY_SRC | USAGE.RENDER_ATTACHMENT;

/** Creates the module over a fake device that records its calls and registers every object it is given. */
function setup() {
  const calls: { method: string; args: unknown[] }[] = [];
  let nextId = 0;
  const createTexture = vi.fn((desc: any) => {
    const texture = {
      id: `texture#${++nextId}`,
      desc,
      createView: vi.fn((viewDesc?: any) => ({ id: `view#${++nextId}`, viewDesc })),
    };
    calls.push({ method: 'createTexture', args: [desc] });
    return texture;
  });
  const device = {
    createTexture,
    createSampler: vi.fn((desc: any) => {
      calls.push({ method: 'createSampler', args: [desc] });
      return { id: `sampler#${++nextId}` };
    }),
    queue: {
      copyExternalImageToTexture: vi.fn((...args: unknown[]) =>
        calls.push({ method: 'copyExternalImageToTexture', args })
      ),
      onSubmittedWorkDone: async () => {},
    },
  };
  const mipmapGenerator = { generateMipmaps: vi.fn() };
  const resources = new Map<number, WebGpuResource>();
  let nextHandle = 0;
  const textures = new WebGpuTextures({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
    registerResource: obj => {
      resources.set(++nextHandle, obj);
      return nextHandle;
    },
    getResource: handle => resources.get(handle),
    getMipmapGenerator: () => mipmapGenerator as any,
  });
  const resource = (handle: number) => resources.get(handle) as any;
  return { textures, device, mipmapGenerator, resource, calls };
}

const format = (textureFormat: typeof TextureFormat.RGBA8) => textureFormat as any;

beforeEach(() => {
  vi.stubGlobal('GPUTextureUsage', USAGE);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGpuTextures', () => {
  test('createTextureFromImageBitmapData allocates the full mip chain and generates the mips', async () => {
    const { textures, device, mipmapGenerator, calls } = setup();

    await textures.createTextureFromImageBitmapData({} as any, {
      internalFormat: format(TextureFormat.RGBA8),
      width: 100,
      height: 50,
      generateMipmap: true,
    });

    // 100 x 50 has a 7-level chain down to 1 x 1.
    expect(device.createTexture).toHaveBeenCalledWith({
      size: [100, 50, 1],
      format: TextureFormat.RGBA8.webgpu,
      usage: TEXTURE_USAGE,
      mipLevelCount: 7,
    });
    expect(calls.find(call => call.method === 'copyExternalImageToTexture')).toBeDefined();
    expect(mipmapGenerator.generateMipmaps).toHaveBeenCalledTimes(1);
  });

  test('createTextureFromImageBitmapData allocates a single level without generateMipmap', async () => {
    const { textures, device, mipmapGenerator } = setup();

    await textures.createTextureFromImageBitmapData({} as any, {
      internalFormat: format(TextureFormat.RGBA8),
      width: 100,
      height: 50,
      generateMipmap: false,
    });

    expect(device.createTexture).toHaveBeenCalledWith(
      expect.not.objectContaining({ mipLevelCount: expect.anything() })
    );
    expect(mipmapGenerator.generateMipmaps).not.toHaveBeenCalled();
  });

  test('marks only the textures it creates as render targets', async () => {
    const { textures, resource } = setup();

    const renderTarget = resource(
      textures.createRenderTargetTexture({
        width: 4,
        height: 4,
        mipLevelCount: 1,
        format: format(TextureFormat.RGBA8),
      })
    );
    const imageTexture = resource(
      await textures.createTextureFromImageBitmapData({} as any, {
        internalFormat: format(TextureFormat.RGBA8),
        width: 4,
        height: 4,
        generateMipmap: false,
      })
    );

    expect(textures.isRenderTarget(renderTarget)).toBe(true);
    expect(textures.isRenderTarget(imageTexture)).toBe(false);
  });

  test('createRenderTargetTexture uses COPY_SRC usage for readback', () => {
    const { textures, device } = setup();

    textures.createRenderTargetTexture({
      width: 4,
      height: 4,
      mipLevelCount: 1,
      format: format(TextureFormat.RGBA8),
    });

    expect(device.createTexture).toHaveBeenCalledWith({
      size: [4, 4, 1],
      format: TextureFormat.RGBA8.webgpu,
      mipLevelCount: 1,
      usage: RENDER_TARGET_USAGE,
    });
  });

  test('createTextureView2d wraps the texture in a sampling view', () => {
    const { textures, resource } = setup();
    const textureHandle = textures.createRenderTargetTexture({
      width: 4,
      height: 4,
      mipLevelCount: 1,
      format: format(TextureFormat.RGBA8),
    });

    const viewHandle = textures.createTextureView2d(textureHandle);

    const view = resource(viewHandle);
    expect(view.viewDesc).toBeUndefined();
    expect(resource(textureHandle).createView).toHaveBeenCalledTimes(1);
  });

  test('createTextureViewAsRenderTarget targets the base mip level and the first layer', () => {
    const { textures, resource } = setup();
    const textureHandle = textures.createRenderTargetTexture({
      width: 4,
      height: 4,
      mipLevelCount: 1,
      format: format(TextureFormat.RGBA8),
    });

    const viewHandle = textures.createTextureViewAsRenderTarget(textureHandle);

    expect(resource(textureHandle).createView).toHaveBeenCalledWith({
      baseMipLevel: 0,
      mipLevelCount: 1,
      arrayLayerCount: 1,
    });
    expect(resource(viewHandle).viewDesc).toEqual({ baseMipLevel: 0, mipLevelCount: 1, arrayLayerCount: 1 });
  });

  test('createTextureSampler keeps anisotropy off for nearest filtering and on for linear filtering', () => {
    const { textures, device } = setup();

    textures.createTextureSampler({
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.Nearest,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
      wrapR: TextureParameter.Repeat,
      anisotropy: true,
    });
    expect(device.createSampler).toHaveBeenLastCalledWith(
      expect.objectContaining({ magFilter: 'linear', minFilter: 'nearest', mipmapFilter: 'nearest', maxAnisotropy: 1 })
    );

    textures.createTextureSampler({
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.LinearMipmapLinear,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
      wrapR: TextureParameter.Repeat,
      anisotropy: true,
    });
    expect(device.createSampler).toHaveBeenLastCalledWith(
      expect.objectContaining({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 4 })
    );
  });

  test('allocateTexture creates a single texture with the requested level count', () => {
    const { textures, device } = setup();

    textures.allocateTexture({ format: TextureFormat.RGBA8, width: 8, height: 8, mipLevelCount: 3 });

    expect(device.createTexture).toHaveBeenCalledWith({
      size: [8, 8, 1],
      mipLevelCount: 3,
      format: TextureFormat.RGBA8.webgpu,
      usage: TEXTURE_USAGE,
    });
  });
});
