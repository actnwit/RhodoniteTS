import { describe, expect, test, vi } from 'vitest';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { PixelFormat } from '../../foundation/definitions/PixelFormat';
import { TextureFormat } from '../../foundation/definitions/TextureFormat';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import { WebGLResourceRepository } from '../resources/WebGLResourceRepository';
import { WebGLTextures } from './WebGLTextures';

const GL = { TEXTURE_2D: 0x0de1 };

/** Creates a repository whose WebGL context records the calls, so texStorage2D can be inspected. */
function setup() {
  const calls: unknown[][] = [];
  const gl = new Proxy(
    {
      ...GL,
      createTexture: () => ({ id: 'texture' }),
    } as Record<string, unknown>,
    {
      get: (target, property: string) =>
        property in target ? target[property] : (...args: unknown[]) => calls.push([property, ...args]),
    }
  );
  const glw = {
    getRawContextAsWebGL2: () => gl,
    bindTexture2D: (...args: unknown[]) => calls.push(['bindTexture2D', ...args]),
    unbindTexture2D: (...args: unknown[]) => calls.push(['unbindTexture2D', ...args]),
  } as unknown as WebGLContextWrapper;
  const repository = Object.create(WebGLResourceRepository.prototype) as WebGLResourceRepository;
  (repository as any).__glw = glw;
  (repository as any).__textures = new WebGLTextures({
    getContextWrapper: () => glw,
    registerResource: vi.fn(() => 7),
    getWebGLResource: () => null,
    deleteWebGLResource: vi.fn(),
  });
  const texStorage2DArguments = () => calls.find(call => call[0] === 'texStorage2D')?.slice(1);
  return { repository, texStorage2DArguments };
}

const options = (width: number, height: number, generateMipmap: boolean) => ({
  internalFormat: TextureFormat.RGBA8,
  width,
  height,
  format: PixelFormat.RGBA,
  type: ComponentType.UnsignedByte,
  generateMipmap,
});

/**
 * The three texture creation paths that compute their own mip level count.
 * 100 x 50 is not square and not a power of two: the old max(log2 w, log2 h) formula gave 6.64
 * (6 levels after the WebGL conversion), which skipped the 1 x 1 level.
 */
const creators = [
  [
    'createTextureFromImageBitmapData',
    async (repository: WebGLResourceRepository, params: ReturnType<typeof options>) => {
      await repository.createTextureFromImageBitmapData({} as any, params);
    },
  ],
  [
    'createTextureFromHTMLImageElement',
    async (repository: WebGLResourceRepository, params: ReturnType<typeof options>) => {
      await repository.createTextureFromHTMLImageElement({} as any, params);
    },
  ],
  [
    'createTextureFromTypedArray',
    async (repository: WebGLResourceRepository, params: ReturnType<typeof options>) => {
      repository.createTextureFromTypedArray(new Uint8Array(4), params);
    },
  ],
] as const;

describe.each(creators)('%s', (_name, create) => {
  test.each([
    [100, 50, true, 7],
    [512, 512, true, 10],
    [3, 5, true, 3],
    [1, 1, true, 1],
    [100, 50, false, 1],
  ])('%i x %i with generateMipmap %s allocates %i levels', async (width, height, generateMipmap, levels) => {
    const { repository, texStorage2DArguments } = setup();

    await create(repository, options(width, height, generateMipmap));

    expect(texStorage2DArguments()).toEqual([GL.TEXTURE_2D, levels, TextureFormat.RGBA8.index, width, height]);
  });
});
