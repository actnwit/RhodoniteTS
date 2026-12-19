import { afterEach, describe, expect, test, vi } from 'vitest';
import { ComponentType } from '../definitions/ComponentType';
import { CompressionTextureType } from '../definitions/CompressionTextureType';
import { PixelFormat } from '../definitions/PixelFormat';
import { TextureFormat } from '../definitions/TextureFormat';
import type { Engine } from '../system/Engine';
import { Texture } from './Texture';
import { VideoTexture } from './VideoTexture';

/**
 * Creates an engine whose repositories record the texture creation calls.
 * Every created resource and view gets its own handle.
 */
function createEngine({ isSrgbTextureFormatEnabled = false } = {}) {
  const repository = {
    createTextureFromHTMLImageElement: vi.fn(async () => 21),
    createTextureFromImageBitmapData: vi.fn(async () => 22),
    createCompressedTexture: vi.fn(async () => 23),
    allocateTexture: vi.fn(() => 24),
    createTextureView2d: vi.fn(() => 101),
    createCompressedTextureFromBasis: vi.fn(() => 25),
  };
  const engine = {
    config: { isSrgbTextureFormatEnabled },
    cgApiResourceRepository: repository,
    webglResourceRepository: repository,
  } as unknown as Engine;
  return { engine, repository };
}

/** A real HTMLImageElement with the size and a src setter that fires onload, as a loaded image would. */
function createLoadedImage(width: number, height: number) {
  const img = document.createElement('img');
  Object.defineProperty(img, 'width', { value: width, configurable: true });
  Object.defineProperty(img, 'height', { value: height, configurable: true });
  let src = '';
  Object.defineProperty(img, 'src', {
    set(value: string) {
      src = value;
      queueMicrotask(() => img.onload?.(new Event('load')));
    },
    get() {
      return src;
    },
    configurable: true,
  });
  return img;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Texture image loading', () => {
  test('generateTextureFromImage uploads the image with its size and creates the sampling view', async () => {
    const { engine, repository } = createEngine();
    const texture = new Texture(engine);
    const img = createLoadedImage(4, 2);

    await texture.generateTextureFromImage(img, { generateMipmap: false });

    expect(repository.createTextureFromHTMLImageElement).toHaveBeenCalledWith(img, {
      level: 0,
      internalFormat: TextureFormat.RGBA8,
      width: 4,
      height: 2,
      border: 0,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
      generateMipmap: false,
    });
    expect(repository.createTextureView2d).toHaveBeenCalledWith(21);
    expect(texture._textureResourceUid).toBe(21);
    expect(texture._textureViewResourceUid).toBe(101);
    expect(texture.isTextureReady).toBe(true);
    expect(texture.width).toBe(4);
    expect(texture.height).toBe(2);
  });

  test('generateTextureFromUrl waits for the image to load and sets up the texture the same way', async () => {
    const { engine, repository } = createEngine();
    const texture = new Texture(engine);

    // The method creates the image itself, so give every HTMLImageElement a size and a src that fires onload.
    const original = {
      src: Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!,
      width: Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'width')!,
      height: Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'height')!,
    };
    Object.defineProperty(HTMLImageElement.prototype, 'width', { get: () => 8, configurable: true });
    Object.defineProperty(HTMLImageElement.prototype, 'height', { get: () => 4, configurable: true });
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      set: function (this: HTMLImageElement) {
        queueMicrotask(() => this.onload?.(new Event('load')));
      },
      get: () => '',
      configurable: true,
    });
    try {
      await texture.generateTextureFromUrl('data:image/png;base64,stub');
    } finally {
      Object.defineProperty(HTMLImageElement.prototype, 'src', original.src);
      Object.defineProperty(HTMLImageElement.prototype, 'width', original.width);
      Object.defineProperty(HTMLImageElement.prototype, 'height', original.height);
    }

    expect(repository.createTextureFromHTMLImageElement).toHaveBeenCalledWith(
      expect.any(HTMLImageElement),
      expect.objectContaining({ width: 8, height: 4, generateMipmap: true })
    );
    expect(texture._textureResourceUid).toBe(21);
    expect(texture._textureViewResourceUid).toBe(101);
    expect(texture.isTextureReady).toBe(true);
    expect(texture.width).toBe(8);
    expect(texture.height).toBe(4);
  });

  test('generateTextureFromImage rejects a source that is not an image', async () => {
    const { engine, repository } = createEngine();
    const texture = new Texture(engine);

    await expect(texture.generateTextureFromImage(document.createElement('canvas') as any)).rejects.toThrow(
      'Unsupported image type.'
    );
    expect(repository.createTextureFromHTMLImageElement).not.toHaveBeenCalled();
  });
});

describe('Texture resource setup', () => {
  test('allocate uses the shared mip level count and creates the sampling view', () => {
    const { engine, repository } = createEngine();
    const texture = new Texture(engine);

    texture.allocate({ width: 100, height: 50, format: TextureFormat.RGBA8 });

    expect(repository.allocateTexture).toHaveBeenCalledWith({
      mipLevelCount: 7,
      width: 100,
      height: 50,
      format: TextureFormat.RGBA8,
    });
    expect(texture._textureResourceUid).toBe(24);
    expect(texture._textureViewResourceUid).toBe(101);
    expect(texture.width).toBe(100);
    expect(texture.height).toBe(50);
  });

  test('generateCompressedTextureFromTypedArray creates the sampling view', async () => {
    const { engine } = createEngine();
    const texture = new Texture(engine);

    await texture.generateCompressedTextureFromTypedArray(
      new Uint8Array(4) as any,
      4,
      4,
      CompressionTextureType.S3TC_RGB_DXT1
    );

    expect(texture._textureResourceUid).toBe(23);
    expect(texture._textureViewResourceUid).toBe(101);
    expect(texture.isTextureReady).toBe(true);
  });
});

describe('VideoTexture resource setup', () => {
  test('generateTextureFromVideo uploads the frame with the video size and makes the texture ready', async () => {
    const { engine, repository } = createEngine();
    const texture = new VideoTexture(engine);
    const video = {
      videoWidth: 8,
      videoHeight: 4,
      autoplay: false,
      muted: false,
      src: 'video.mp4',
    } as unknown as HTMLVideoElement;

    await texture.generateTextureFromVideo(video, { generateMipmap: true });

    expect(repository.createTextureFromImageBitmapData).toHaveBeenCalledWith(video, {
      internalFormat: TextureFormat.RGBA8,
      width: 8,
      height: 4,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
      generateMipmap: true,
    });
    expect(texture._textureResourceUid).toBe(22);
    expect(texture.isTextureReady).toBe(true);
    expect(texture.width).toBe(8);
    expect(texture.height).toBe(4);
    expect(texture.uri).toBe('video.mp4');
    // mutedAutoPlay defaults to true.
    expect(video.autoplay).toBe(true);
    expect(video.muted).toBe(true);
  });
});

describe('Texture sRGB formats', () => {
  test.each<[string, 'srgb' | 'linear' | undefined, boolean, boolean]>([
    ['an sRGB image when the engine enables sRGB formats', 'srgb', true, true],
    ['an sRGB image when the engine does not', 'srgb', false, false],
    ['a linear image', 'linear', true, false],
    ['an image of unknown color space', undefined, true, false],
  ])('stores %s accordingly', async (_name, colorSpace, isSrgbTextureFormatEnabled, isSrgbFormat) => {
    const { engine, repository } = createEngine({ isSrgbTextureFormatEnabled });
    const texture = new Texture(engine);
    texture.colorSpace = colorSpace;

    await texture.generateTextureFromImage(createLoadedImage(4, 2), { generateMipmap: false });

    expect(repository.createTextureFromHTMLImageElement).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ internalFormat: isSrgbFormat ? TextureFormat.SRGB8_ALPHA8 : TextureFormat.RGBA8 })
    );
    expect(texture.isSrgbFormat).toBe(isSrgbFormat);
  });

  test('records an sRGB format that the caller requests', async () => {
    const { engine, repository } = createEngine();
    const texture = new Texture(engine);

    await texture.generateTextureFromImage(createLoadedImage(4, 2), {
      internalFormat: TextureFormat.SRGB8_ALPHA8,
      generateMipmap: false,
    });

    expect(repository.createTextureFromHTMLImageElement).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ internalFormat: TextureFormat.SRGB8_ALPHA8 })
    );
    expect(texture.isSrgbFormat).toBe(true);
  });

  test('records the sRGB format of compressed and allocated textures', async () => {
    const { engine } = createEngine();
    const compressed = new Texture(engine);
    await compressed.generateCompressedTextureWithMipmapFromTypedArray(
      [{ level: 0, width: 4, height: 4, buffer: new Uint8Array(16) }],
      CompressionTextureType.ASTC_SRGB_4x4
    );
    expect(compressed.isSrgbFormat).toBe(true);

    const linear = new Texture(engine);
    await linear.generateCompressedTextureWithMipmapFromTypedArray(
      [{ level: 0, width: 4, height: 4, buffer: new Uint8Array(16) }],
      CompressionTextureType.ASTC_RGBA_4x4
    );
    expect(linear.isSrgbFormat).toBe(false);

    const allocated = new Texture(engine);
    allocated.allocate({ width: 4, height: 4, format: TextureFormat.SRGB8_ALPHA8 });
    expect(allocated.isSrgbFormat).toBe(true);
  });

  test('replaces the view with the texture when a Basis file is uploaded', async () => {
    const { engine, repository } = createEngine();
    const texture = new Texture(engine);
    texture.allocate({ width: 4, height: 4, format: TextureFormat.SRGB8_ALPHA8 });
    repository.createTextureView2d.mockReturnValueOnce(102);
    const listener = vi.fn(() => {
      // The new view is published before the materials are told.
      expect(texture._textureViewResourceUid).toBe(102);
    });
    texture._addSrgbFormatListener('a', listener);

    class FakeBasisFile {
      startTranscoding() {
        return true;
      }
      close() {}
      delete() {}
    }
    (Texture as unknown as { __BasisFile?: unknown }).__BasisFile = FakeBasisFile;
    (Texture as unknown as { __loadedBasisFunc: boolean }).__loadedBasisFunc = true;
    try {
      await texture.generateTextureFromBasis(new Uint8Array(4), {});
    } finally {
      (Texture as unknown as { __BasisFile?: unknown }).__BasisFile = undefined;
      (Texture as unknown as { __loadedBasisFunc: boolean }).__loadedBasisFunc = false;
    }

    expect(texture._textureResourceUid).toBe(25);
    expect(texture._textureViewResourceUid).toBe(102);
    expect(texture.isSrgbFormat).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test('tells the listeners at each upload until they are removed', async () => {
    const { engine } = createEngine();
    const texture = new Texture(engine);
    const formats: boolean[] = [];
    const listener = vi.fn(() => formats.push(texture.isSrgbFormat));
    texture._addSrgbFormatListener('a', listener);

    texture.allocate({ width: 4, height: 4, format: TextureFormat.SRGB8_ALPHA8 });
    // Uploaded again in another format.
    await texture.generateTextureFromImage(createLoadedImage(4, 2), { generateMipmap: false });
    expect(formats).toEqual([true, false]);

    texture._removeSrgbFormatListener('a');
    texture._setIsSrgbFormat(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
