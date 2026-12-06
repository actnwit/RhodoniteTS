import { afterEach, describe, expect, test, vi } from 'vitest';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { PixelFormat } from '../../foundation/definitions/PixelFormat';
import { TextureFormat } from '../../foundation/definitions/TextureFormat';
import { TextureParameter } from '../../foundation/definitions/TextureParameter';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
import { WebGLTextures } from './WebGLTextures';

const GL = {
  TEXTURE_2D: 0x0de1,
  TEXTURE_CUBE_MAP: 0x8513,
  TEXTURE_2D_ARRAY: 0x8c1a,
  TEXTURE_MIN_FILTER: 0x2801,
  TEXTURE_MAG_FILTER: 0x2800,
  TEXTURE_WRAP_S: 0x2802,
  TEXTURE_WRAP_T: 0x2803,
  TEXTURE_WRAP_R: 0x8072,
  TEXTURE_COMPARE_MODE: 0x884c,
  TEXTURE_COMPARE_FUNC: 0x884e,
  FRAMEBUFFER_COMPLETE: 0x8cd5,
  COMPARE_REF_TO_TEXTURE: 0x884d,
  LESS: 0x0201,
  LINEAR: 0x2601,
  NEAREST: 0x2600,
  LINEAR_MIPMAP_LINEAR: 0x2703,
  REPEAT: 0x2901,
  CLAMP_TO_EDGE: 0x812f,
};

const TFA = { TEXTURE_MAX_ANISOTROPY_EXT: 0x84fe };

/** Creates the module over a fake WebGL2 context that records its calls. */
function setup({ framebufferStatus }: { framebufferStatus?: number } = {}) {
  const calls: { method: string; args: unknown[] }[] = [];
  let nextObject = 0;
  const gl = new Proxy(
    {
      ...GL,
      createTexture: () => ({ id: `texture#${++nextObject}` }),
      ...(framebufferStatus != null ? { checkFramebufferStatus: () => framebufferStatus } : {}),
      createSampler: () => {
        calls.push({ method: 'createSampler', args: [] });
        return { id: `sampler#${++nextObject}` };
      },
      getExtension: () => null,
    } as Record<string, unknown>,
    {
      get: (target, property: string) =>
        property in target
          ? target[property]
          : (...args: unknown[]) => {
              calls.push({ method: property, args });
            },
    }
  );
  const record =
    (method: string) =>
    (...args: unknown[]) =>
      calls.push({ method, args });
  const glw = {
    getRawContext: () => gl,
    getRawContextAsWebGL2: () => gl,
    bindTexture2D: record('bindTexture2D'),
    unbindTexture2D: record('unbindTexture2D'),
    bindTexture2DArray: record('bindTexture2DArray'),
    unbindTexture2DArray: record('unbindTexture2DArray'),
    bindTextureCube: record('bindTextureCube'),
    unbindTextureCube: record('unbindTextureCube'),
    webgl2ExtTFA: TFA,
  } as unknown as WebGLContextWrapper;

  const resources = new Map<number, WebGLResource>();
  let nextHandle = 0;
  const deleteWebGLResource = vi.fn((handle: number) => {
    resources.delete(handle);
  });
  const textures = new WebGLTextures({
    getContextWrapper: () => glw,
    registerResource: obj => {
      resources.set(++nextHandle, obj);
      return nextHandle;
    },
    getWebGLResource: handle => resources.get(handle) ?? null,
    deleteWebGLResource,
  });
  const methods = (name: string) => calls.filter(call => call.method === name);
  const resource = (handle: number) => resources.get(handle) as any;
  return { textures, calls, methods, resource, resources, deleteWebGLResource };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGLTextures', () => {
  test('createTexStorage2D allocates the requested levels', () => {
    const { textures, methods } = setup();

    const handle = textures.createTexStorage2D({
      levels: 7,
      internalFormat: TextureFormat.RGBA8,
      width: 100,
      height: 50,
    });

    expect(handle).toBe(1);
    expect(methods('texStorage2D')).toEqual([
      { method: 'texStorage2D', args: [GL.TEXTURE_2D, 7, TextureFormat.RGBA8.index, 100, 50] },
    ]);
    expect(methods('bindTexture2D')).toHaveLength(1);
    expect(methods('unbindTexture2D')).toHaveLength(1);
  });

  test('createTextureSampler sets the filters, wrapping and shadow comparison', () => {
    const { textures, methods } = setup();

    textures.createTextureSampler({
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.LinearMipmapLinear,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.ClampToEdge,
      wrapR: TextureParameter.Repeat,
      anisotropy: true,
      shadowCompareMode: true,
    });

    expect(methods('samplerParameteri').map(call => call.args.slice(1))).toEqual([
      [GL.TEXTURE_MIN_FILTER, TextureParameter.LinearMipmapLinear.index],
      [GL.TEXTURE_MAG_FILTER, TextureParameter.Linear.index],
      [GL.TEXTURE_WRAP_S, TextureParameter.Repeat.index],
      [GL.TEXTURE_WRAP_T, TextureParameter.ClampToEdge.index],
      [GL.TEXTURE_WRAP_R, TextureParameter.Repeat.index],
      [GL.TEXTURE_COMPARE_MODE, GL.COMPARE_REF_TO_TEXTURE],
      [GL.TEXTURE_COMPARE_FUNC, GL.LESS],
      [TFA.TEXTURE_MAX_ANISOTROPY_EXT, 4],
    ]);
  });

  test('the shared samplers are created once and reused', () => {
    const { textures, calls } = setup();

    const first = textures.createOrGetTextureSamplerClampToEdgeLinear();
    const second = textures.createOrGetTextureSamplerClampToEdgeLinear();

    expect(second).toBe(first);
    expect(calls.filter(call => call.method === 'createSampler')).toHaveLength(1);
  });

  test('createTextureArray allocates the layers and uploads the data to each of them', () => {
    const { textures, methods } = setup();
    const data = new Uint8Array(16);

    textures.createTextureArray(2, 2, 3, 2, TextureFormat.RGBA8, PixelFormat.RGBA, ComponentType.UnsignedByte, data);

    expect(methods('texStorage3D')).toEqual([
      { method: 'texStorage3D', args: [GL.TEXTURE_2D_ARRAY, 2, TextureFormat.RGBA8.index, 2, 2, 3] },
    ]);
    const uploads = methods('texSubImage3D');
    expect(uploads).toHaveLength(3);
    expect(uploads.map(call => call.args[4])).toEqual([0, 1, 2]);
  });

  test('allocateTexture and the render target textures use texStorage2D with their settings', () => {
    const { textures, methods } = setup();

    textures.allocateTexture({ format: TextureFormat.RGBA8, width: 8, height: 4, mipLevelCount: 3 });
    textures.createRenderTargetTexture({
      width: 4,
      height: 4,
      mipLevelCount: 1,
      format: TextureFormat.RGBA8,
    });
    textures.createRenderTargetTextureArray({
      width: 4,
      height: 4,
      internalFormat: TextureFormat.RGBA8,
      arrayLength: 2,
    });
    textures.createRenderTargetTextureCube({
      width: 4,
      height: 4,
      mipLevelCount: 6,
      format: TextureFormat.RGBA8,
    });

    expect(methods('texStorage2D').map(call => call.args)).toEqual([
      [GL.TEXTURE_2D, 3, TextureFormat.RGBA8.index, 8, 4],
      [GL.TEXTURE_2D, 1, TextureFormat.RGBA8.index, 4, 4],
      [GL.TEXTURE_CUBE_MAP, 6, TextureFormat.RGBA8.index, 4, 4],
    ]);
    expect(methods('texStorage3D').map(call => call.args)).toEqual([
      [GL.TEXTURE_2D_ARRAY, 1, TextureFormat.RGBA8.index, 4, 4, 2],
    ]);
    expect(methods('bindTexture2DArray')).toHaveLength(1);
    expect(methods('bindTextureCube')).toHaveLength(1);
  });

  test('createTextureFromTypedArray allocates the full mip chain and generates the mips', () => {
    const { textures, methods } = setup();

    textures.createTextureFromTypedArray(new Uint8Array(4), {
      internalFormat: TextureFormat.RGBA8,
      width: 100,
      height: 50,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
      generateMipmap: true,
    });

    expect(methods('texStorage2D')[0].args[1]).toBe(7);
    expect(methods('generateMipmap')).toHaveLength(1);
  });

  test('loadImageToMipLevelOfTexture2D extracts the pixels of each row and uploads them', () => {
    const { textures, methods } = setup();
    const textureHandle = textures.createRenderTargetTexture({
      width: 3,
      height: 2,
      mipLevelCount: 1,
      format: TextureFormat.RGBA8,
    });
    // Rows are 3 pixels long in the source data, but only the first 2 pixels of each row are copied.
    const data = new Uint8Array([
      1, 2, 3, 4, 5, 6, 7, 8, 99, 99, 99, 99, 9, 10, 11, 12, 13, 14, 15, 16, 99, 99, 99, 99,
    ]);

    textures.loadImageToMipLevelOfTexture2D({
      mipLevel: 0,
      textureUid: textureHandle,
      format: TextureFormat.RGBA8,
      type: ComponentType.UnsignedByte,
      xOffset: 0,
      yOffset: 0,
      width: 2,
      height: 2,
      rowSizeByPixel: 3,
      data,
    });

    const upload = methods('texSubImage2D')[0];
    expect(Array.from(upload.args[8] as Uint8Array)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  });

  test('updateTexture uploads the sub region of the bound texture', () => {
    const { textures, methods } = setup();
    const textureHandle = textures.createRenderTargetTexture({
      width: 4,
      height: 4,
      mipLevelCount: 1,
      format: TextureFormat.RGBA8,
    });
    const data = new Uint8Array(16);

    textures.updateTexture(textureHandle, data, {
      level: 1,
      offsetX: 1,
      offsetY: 2,
      width: 3,
      height: 4,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
    });

    expect(methods('texSubImage2D').map(call => call.args)).toEqual([
      [GL.TEXTURE_2D, 1, 1, 2, 3, 4, PixelFormat.RGBA.index, ComponentType.UnsignedByte.index, data],
    ]);
  });

  test('deleteTexture deletes the WebGL object and forgets the handle', () => {
    const { textures, methods, deleteWebGLResource, resources } = setup();
    const handle = textures.createRenderTargetTexture({
      width: 4,
      height: 4,
      mipLevelCount: 1,
      format: TextureFormat.RGBA8,
    });
    const texture = resources.get(handle);

    textures.deleteTexture(handle);

    expect(methods('deleteTexture')).toEqual([{ method: 'deleteTexture', args: [texture] }]);
    expect(deleteWebGLResource).toHaveBeenCalledWith(handle);
    expect(resources.has(handle)).toBe(false);
  });

  test('generateMipmaps2d generates the mips of the bound texture', () => {
    const { textures, methods } = setup();
    const handle = textures.createRenderTargetTexture({
      width: 4,
      height: 4,
      mipLevelCount: 1,
      format: TextureFormat.RGBA8,
    });
    const bindsBefore = methods('bindTexture2D').length;
    const unbindsBefore = methods('unbindTexture2D').length;

    textures.generateMipmaps2d(handle, 4, 4);

    expect(methods('bindTexture2D')).toHaveLength(bindsBefore + 1);
    expect(methods('generateMipmap')).toEqual([{ method: 'generateMipmap', args: [GL.TEXTURE_2D] }]);
    expect(methods('unbindTexture2D')).toHaveLength(unbindsBefore + 1);
  });

  test('WebGL has no texture views', () => {
    const { textures } = setup();

    expect(textures.createTextureView2d(1)).toBe(-1);
    expect(textures.createTextureViewAsRenderTarget(1)).toBe(-1);
    expect(textures.createTextureViewCube(1)).toBe(-1);
    expect(textures.createTextureView2dArray(1, 2)).toBe(-1);
    expect(textures.createTextureView2dArrayAsRenderTarget(1, 0, 0)).toBe(-1);
    expect(textures.createCubeTextureViewAsRenderTarget(1, 0, 0)).toBe(-1);
  });

  test('setWebGLTextureDirectly registers the given texture', () => {
    const { textures, resource } = setup();
    const texture = { id: 'direct' } as unknown as WebGLTexture;

    const handle = textures.setWebGLTextureDirectly(texture);

    expect(resource(handle)).toBe(texture);
  });
});

describe('WebGLTextures.getPixelDataFromTexture', () => {
  test('returns an empty array for a missing texture or an empty region', () => {
    const { textures, calls } = setup();
    const handle = textures.createRenderTargetTexture({
      width: 4,
      height: 4,
      mipLevelCount: 1,
      format: TextureFormat.RGBA8,
    });

    expect(textures.getPixelDataFromTexture(999, 0, 0, 4, 4)).toEqual(new Uint8Array(0));
    expect(textures.getPixelDataFromTexture(handle, 0, 0, 0, 4)).toEqual(new Uint8Array(0));
    // Only the texture creation touched the context.
    expect(calls.filter(call => call.method === 'createFramebuffer')).toHaveLength(0);
  });

  test('throws when the temporary framebuffer cannot read the texture back', () => {
    const { textures, methods } = setup({ framebufferStatus: 0x8cd6 });
    const handle = textures.createRenderTargetTexture({
      width: 4,
      height: 4,
      mipLevelCount: 1,
      format: TextureFormat.RGBA8,
    });

    expect(() => textures.getPixelDataFromTexture(handle, 0, 0, 4, 4)).toThrow('cannot be read back');
    // The temporary framebuffer is deleted even when the read fails.
    expect(methods('deleteFramebuffer')).toHaveLength(1);
  });

  test('getPixelDataFromTextureAsync wraps the synchronous read', async () => {
    const { textures } = setup();
    const data = new Uint8Array([1, 2, 3, 4]);
    const spy = vi.spyOn(textures, 'getPixelDataFromTexture').mockReturnValue(data);

    expect(await textures.getPixelDataFromTextureAsync(1, 2, 3, 4, 5)).toBe(data);
    expect(spy).toHaveBeenCalledWith(1, 2, 3, 4, 5);
  });
});
