import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { HdriFormat } from '../../foundation/definitions/HdriFormat';
import { Logger } from '../../foundation/misc/Logger';
import type { Engine } from '../../foundation/system/Engine';
import { WebGLCubeTextureFileLoader, type WebGLCubeTextureFileLoaderResources } from './WebGLCubeTextureFileLoader';

/** A DOM image that fires onload (or onerror) when its src is set. */
class FakeImage {
  static instances: FakeImage[] = [];
  static failNext = 0;
  static alwaysFail = false;
  static width = 4;
  static height = 2;

  width = FakeImage.width;
  height = FakeImage.height;
  crossOrigin = '';
  onload: (() => void) | null = null;
  onerror: ((error?: unknown) => void) | null = null;
  uri = '';
  hdriFormat: unknown;
  side: unknown;

  constructor() {
    FakeImage.instances.push(this);
  }

  set src(value: string) {
    this.uri = value;
    if (FakeImage.alwaysFail || FakeImage.failNext > 0) {
      if (FakeImage.failNext > 0) {
        FakeImage.failNext--;
      }
      queueMicrotask(() => this.onerror?.(value));
    } else {
      queueMicrotask(() => this.onload?.());
    }
  }
}

const GL = {
  TEXTURE_CUBE_MAP_POSITIVE_X: 0x8515,
  TEXTURE_CUBE_MAP_NEGATIVE_X: 0x8516,
  TEXTURE_CUBE_MAP_POSITIVE_Y: 0x8517,
  TEXTURE_CUBE_MAP_NEGATIVE_Y: 0x8518,
  TEXTURE_CUBE_MAP_POSITIVE_Z: 0x8519,
  TEXTURE_CUBE_MAP_NEGATIVE_Z: 0x851a,
};

/** Creates the loader over a fake context and a fake createCubeTexture. */
function setup() {
  const gl: any = { ...GL };
  const gl2: any = {
    createTexture: vi.fn(() => ({ id: 'decodeTexture' })),
    createFramebuffer: vi.fn(() => ({ id: 'decodeFramebuffer' })),
    bindTexture: vi.fn(),
    texImage2D: vi.fn(),
    bindFramebuffer: vi.fn(),
    framebufferTexture2D: vi.fn(),
    readPixels: vi.fn((_x, _y, _w, _h, _format, _type, bytes: Uint8Array) => bytes.fill(0xff)),
    deleteTexture: vi.fn(),
    deleteFramebuffer: vi.fn(),
  };
  const glw = {
    getRawContext: () => gl,
    getRawContextAsWebGL2: () => gl2,
  };
  // Typed with the arguments of the real call so that the recorded calls keep their types.
  const createCubeTexture = vi.fn(
    (..._args: Parameters<WebGLCubeTextureFileLoaderResources['createCubeTexture']>) => [7, 'sampler'] as const
  );
  const loader = new WebGLCubeTextureFileLoader({
    getContextWrapper: () => glw as any,
    createCubeTexture: createCubeTexture as any,
  });
  const engine = {} as Engine;
  return { loader, engine, gl, gl2, createCubeTexture };
}

beforeEach(() => {
  FakeImage.instances = [];
  FakeImage.failNext = 0;
  FakeImage.alwaysFail = false;
  vi.stubGlobal('Image', FakeImage);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGLCubeTextureFileLoader.createCubeTextureFromFiles', () => {
  test('loads the six faces of a mip level and creates the cube texture', async () => {
    const context = setup();

    const result = await context.loader.createCubeTextureFromFiles(
      context.engine,
      'tex/cube_',
      1,
      false,
      HdriFormat.LDR_SRGB
    );

    expect(FakeImage.instances).toHaveLength(6);
    expect(FakeImage.instances.map(image => image.uri)).toEqual([
      'tex/cube__right_0.jpg',
      'tex/cube__left_0.jpg',
      'tex/cube__top_0.jpg',
      'tex/cube__bottom_0.jpg',
      'tex/cube__front_0.jpg',
      'tex/cube__back_0.jpg',
    ]);
    expect(FakeImage.instances.every(image => image.crossOrigin === 'Anonymous')).toBe(true);
    expect(context.createCubeTexture).toHaveBeenCalledTimes(1);
    const [, mipLevelCount, imageArgs, width, height] = context.createCubeTexture.mock.calls[0];
    expect(mipLevelCount).toBe(1);
    expect(imageArgs).toHaveLength(1);
    // Without the RGB9_E5 decode the loaded images themselves are the face data.
    expect(imageArgs[0].posX).toBeInstanceOf(FakeImage);
    expect(width).toBe(4);
    expect(height).toBe(2);
    expect(result).toEqual([7, 'sampler', 4, 2]);
  });

  test('loads one set of faces per mip level', async () => {
    const context = setup();

    await context.loader.createCubeTextureFromFiles(context.engine, 'tex/cube_', 2, false, HdriFormat.LDR_SRGB);

    expect(FakeImage.instances).toHaveLength(12);
    expect(FakeImage.instances[6].uri).toBe('tex/cube__right_1.jpg');
    const [, , imageArgs] = context.createCubeTexture.mock.calls[0];
    expect(imageArgs).toHaveLength(2);
    expect(imageArgs[1].negZ).toBeInstanceOf(FakeImage);
  });

  test('uses the pos/neg face names when requested', async () => {
    const context = setup();

    await context.loader.createCubeTextureFromFiles(context.engine, 'tex/cube_', 1, true, HdriFormat.LDR_SRGB);

    expect(FakeImage.instances[0].uri).toBe('tex/cube__posx_0.jpg');
    expect(FakeImage.instances[1].uri).toBe('tex/cube__negx_0.jpg');
  });

  test('decodes the RGB9_E5 PNG faces and releases the decode texture and framebuffer', async () => {
    const context = setup();

    await context.loader.createCubeTextureFromFiles(context.engine, 'tex/cube_', 1, false, HdriFormat.RGB9_E5_PNG);

    expect(FakeImage.instances[0].uri).toBe('tex/cube__right_0.RGB9_E5.PNG');
    expect(context.gl2.createTexture).toHaveBeenCalledTimes(1);
    expect(context.gl2.createFramebuffer).toHaveBeenCalledTimes(1);
    expect(context.gl2.deleteTexture).toHaveBeenCalledTimes(1);
    expect(context.gl2.deleteFramebuffer).toHaveBeenCalledTimes(1);

    const [, , imageArgs] = context.createCubeTexture.mock.calls[0];
    // The RGB9_E5 faces are uploaded as the repacked native word array, not as the image.
    const face = imageArgs[0].posX as unknown as {
      hdriFormat: unknown;
      width: number;
      height: number;
      rgb9e5: Uint32Array;
    };
    expect(face.hdriFormat).toBe(HdriFormat.RGB9_E5_PNG);
    expect(face.width).toBe(4);
    expect(face.height).toBe(2);
    // The bytes 0xff are repacked to the native layout: 0xffffffff stays 0xffffffff.
    expect(Array.from(face.rgb9e5 as Uint32Array)).toEqual(new Array(8).fill(0xffffffff));
  });

  test('retries once when the first load of a level fails', async () => {
    const context = setup();
    FakeImage.failNext = 6;

    await context.loader.createCubeTextureFromFiles(context.engine, 'tex/cube_', 1, false, HdriFormat.LDR_SRGB);

    expect(FakeImage.instances).toHaveLength(12);
    expect(context.createCubeTexture).toHaveBeenCalledTimes(1);
  });

  test('logs and rejects when the faces cannot be loaded twice', async () => {
    const context = setup();
    FakeImage.alwaysFail = true;
    const error = vi.spyOn(Logger.default, 'error').mockImplementation(() => {});

    await expect(
      context.loader.createCubeTextureFromFiles(context.engine, 'tex/cube_', 1, false, HdriFormat.LDR_SRGB)
    ).rejects.toThrow();
    expect(error).toHaveBeenCalledTimes(1);
    expect(context.createCubeTexture).not.toHaveBeenCalled();
  });
});
