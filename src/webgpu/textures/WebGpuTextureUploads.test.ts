import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { TextureFormat } from '../../foundation/definitions/TextureFormat';
import { MathUtil } from '../../foundation/math/MathUtil';
import { WebGpuTextureUploads } from './WebGpuTextureUploads';

/** A DOM image that fires onload (or onerror) when its src is set. */
class FakeImage {
  width = 4;
  height = 4;
  complete = true;
  naturalWidth = 4;
  crossOrigin = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  decode = async () => {};

  set src(_value: string) {
    queueMicrotask(() => this.onload?.());
  }
}

/** Creates the module over a fake device that records the texture and buffer operations. */
function setup() {
  const device: any = {
    createTexture: vi.fn((desc: any) => ({ id: 'texture', desc })),
    createBuffer: vi.fn((desc: any) => {
      const mapped = new ArrayBuffer(desc.size);
      return { desc, mapped, getMappedRange: () => mapped, unmap: vi.fn() };
    }),
    createCommandEncoder: vi.fn(() => ({
      copyBufferToTexture: vi.fn(),
      finish: vi.fn(() => 'commands'),
    })),
    queue: {
      copyExternalImageToTexture: vi.fn(),
      submit: vi.fn(),
      onSubmittedWorkDone: vi.fn(async () => {}),
    },
  };
  const wrapper = { gpuDevice: device };
  const textures = new Map<number, any>([[3, { id: 'existing' }]]);
  const resources = {
    getDeviceWrapper: () => wrapper as any,
    registerResource: vi.fn(() => 10),
    getResource: vi.fn((handle: number) => textures.get(handle)),
    generateMipmaps: vi.fn(),
  };
  const uploads = new WebGpuTextureUploads(resources as any);
  return { uploads, device, resources, textures };
}

const internalFormat = { webgpu: 'rgba8unorm' } as any;

beforeEach(() => {
  vi.stubGlobal('GPUTextureUsage', { TEXTURE_BINDING: 1, COPY_DST: 2, RENDER_ATTACHMENT: 4 });
  vi.stubGlobal('GPUBufferUsage', { COPY_SRC: 1 });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WebGpuTextureUploads', () => {
  test('creates a mipmapped texture from an ImageBitmap', async () => {
    const context = setup();
    const imageData = { width: 4, height: 4 } as any;

    const handle = await context.uploads.createTextureFromImageBitmapData(imageData, {
      internalFormat,
      width: 4,
      height: 4,
      generateMipmap: true,
    });

    expect(handle).toBe(10);
    expect(context.device.createTexture).toHaveBeenCalledTimes(1);
    const desc = context.device.createTexture.mock.calls[0][0];
    expect(desc).toMatchObject({
      size: [4, 4, 1],
      format: 'rgba8unorm',
      usage: 1 | 2 | 4,
      mipLevelCount: MathUtil.getMipLevelCount(4, 4),
    });
    expect(context.device.queue.copyExternalImageToTexture).toHaveBeenCalledWith(
      { source: imageData },
      { texture: { id: 'texture', desc } },
      [4, 4]
    );
    expect(context.resources.generateMipmaps).toHaveBeenCalledWith({ id: 'texture', desc }, desc);
    expect(context.resources.registerResource).toHaveBeenCalledTimes(1);
  });

  test('creates a single-level texture when mipmaps are disabled', async () => {
    const context = setup();

    await context.uploads.createTextureFromImageBitmapData({} as any, {
      internalFormat,
      width: 4,
      height: 4,
      generateMipmap: false,
    });

    const desc = context.device.createTexture.mock.calls[0][0];
    expect(desc.mipLevelCount).toBeUndefined();
    expect(context.resources.generateMipmaps).not.toHaveBeenCalled();
  });

  test('loads an image from a data URI', async () => {
    const context = setup();
    vi.stubGlobal('Image', FakeImage);
    const bitmap = { id: 'bitmap' };
    const createImageBitmap = vi.fn(async () => bitmap);
    vi.stubGlobal('createImageBitmap', createImageBitmap);

    const handle = await context.uploads.createTextureFromDataUri('data:image/png;base64,AAAA', {
      internalFormat,
      generateMipmap: false,
    });

    expect(handle).toBe(10);
    expect(createImageBitmap).toHaveBeenCalledTimes(1);
    expect(context.device.queue.copyExternalImageToTexture).toHaveBeenCalledWith(
      { source: bitmap },
      { texture: context.device.createTexture.mock.results[0].value },
      [4, 4]
    );
  });

  test('pads the row data to 256 bytes when loading a mip level', async () => {
    const context = setup();
    const data = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

    await context.uploads.loadImageToMipLevelOfTexture2D({
      mipLevel: 1,
      textureUid: 3,
      format: TextureFormat.RGBA8,
      type: ComponentType.UnsignedByte,
      xOffset: 0,
      yOffset: 0,
      width: 2,
      height: 1,
      rowSizeByPixel: 3,
      data,
    });

    // 3 pixels x 4 components x 1 byte = 12 bytes per row, padded to 256.
    expect(context.device.createBuffer).toHaveBeenCalledWith({
      size: 256,
      usage: 1,
      mappedAtCreation: true,
    });
    const buffer = context.device.createBuffer.mock.results[0].value;
    expect(Array.from(new Uint8Array(buffer.mapped, 0, 12))).toEqual(Array.from(data));
    expect(context.device.createCommandEncoder).toHaveBeenCalledTimes(1);
    const encoder = context.device.createCommandEncoder.mock.results[0].value;
    expect(encoder.copyBufferToTexture).toHaveBeenCalledWith(
      { buffer, offset: 0, bytesPerRow: 256, rowsPerImage: 1 },
      { texture: { id: 'existing' }, mipLevel: 1, origin: { x: 0, y: 0, z: 0 } },
      { width: 2, height: 1, depthOrArrayLayers: 1 }
    );
    expect(context.device.queue.onSubmittedWorkDone).toHaveBeenCalledTimes(1);
  });
});
