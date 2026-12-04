import { afterEach, describe, expect, test, vi } from 'vitest';
import { ComponentType } from '../definitions/ComponentType';
import { PixelFormat } from '../definitions/PixelFormat';
import { TextureFormat } from '../definitions/TextureFormat';
import type { FrameBuffer } from '../renderer/FrameBuffer';
import type { Engine } from '../system/Engine';
import { RenderTargetTexture } from './RenderTargetTexture';
import { RenderTargetTexture2DArray } from './RenderTargetTexture2DArray';
import { RenderTargetTextureCube } from './RenderTargetTextureCube';

/**
 * Creates an engine whose repository records what the render target textures ask of it.
 * Every render target texture gets a new handle, so a test can tell a recreated resource from the old one.
 */
function createEngine(pixelData: Uint8Array = new Uint8Array(0)) {
  let nextTextureHandle = 7;
  const repository = {
    createRenderTargetTexture: vi.fn(() => nextTextureHandle++),
    createRenderTargetTextureArray: vi.fn(() => nextTextureHandle++),
    createRenderTargetTextureCube: vi.fn(() => nextTextureHandle++),
    createTextureView2d: vi.fn(() => 100),
    createTextureViewAsRenderTarget: vi.fn(() => 101),
    createTextureView2dArray: vi.fn(() => 102),
    createTextureView2dArrayAsRenderTarget: vi.fn(() => 103),
    createTextureViewCube: vi.fn(() => 104),
    createCubeTextureViewAsRenderTarget: vi.fn(() => 105),
    deleteTexture: vi.fn(),
    generateMipmaps2d: vi.fn(),
    generateMipmapsCube: vi.fn(),
    getTexturePixelData: vi.fn(() => pixelData),
  };
  const engine = { cgApiResourceRepository: repository } as unknown as Engine;
  return { engine, repository };
}

/** A 2 x 2 image whose rows are [1,2,3,4] [5,6,7,8] [9,10,11,12] [13,14,15,16], bottom row first. */
const ROWS_BOTTOM_FIRST = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AbstractReadableRenderTargetTexture.getTexturePixelData', () => {
  test('reads the texture through the frame buffer that holds it, or directly without one', async () => {
    const { engine, repository } = createEngine(ROWS_BOTTOM_FIRST);
    const texture = new RenderTargetTexture(engine);
    texture.create({ width: 2, height: 2, format: TextureFormat.RGBA8 });

    expect(await texture.getTexturePixelData()).toBe(ROWS_BOTTOM_FIRST);
    expect(repository.getTexturePixelData).toHaveBeenLastCalledWith(7, 2, 2, -1, -1);

    // The WebGPU backend reads the texture directly, but WebGL needs the frame buffer and the attachment index.
    const whichColorAttachment = vi.fn(() => 1);
    texture._fbo = { framebufferUID: 42, whichColorAttachment } as unknown as FrameBuffer;
    await texture.getTexturePixelData();

    expect(repository.getTexturePixelData).toHaveBeenLastCalledWith(7, 2, 2, 42, 1);
    expect(whichColorAttachment).toHaveBeenCalledWith(texture);
  });

  test('is shared with the 2D array render target texture', async () => {
    const { engine, repository } = createEngine(ROWS_BOTTOM_FIRST);
    const texture = new RenderTargetTexture2DArray(engine);
    texture.create({
      width: 2,
      height: 2,
      level: 0,
      internalFormat: TextureFormat.RGBA8,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
      arrayLength: 2,
    });

    expect(await texture.getTexturePixelData()).toBe(ROWS_BOTTOM_FIRST);
    expect(repository.getTexturePixelData).toHaveBeenLastCalledWith(7, 2, 2, -1, -1);
  });

  test('is not offered by the cube render target texture', () => {
    const { engine } = createEngine();
    const texture = new RenderTargetTextureCube(engine);

    // A cube face is read through getCubeTexturePixelData, so the 2D readback must not leak into this class.
    expect((texture as unknown as Record<string, unknown>).getTexturePixelData).toBeUndefined();
    expect((texture as unknown as Record<string, unknown>).downloadTexturePixelData).toBeUndefined();
  });
});

describe('AbstractReadableRenderTargetTexture.getPixelValueAt', () => {
  test('counts y from the bottom row', async () => {
    const { engine, repository } = createEngine(ROWS_BOTTOM_FIRST);
    const texture = new RenderTargetTexture(engine);
    texture.create({ width: 2, height: 2, format: TextureFormat.RGBA8 });

    const rgba = async (x: number, y: number) => {
      const color = await texture.getPixelValueAt(x, y);
      return [color.x, color.y, color.z, color.w];
    };
    expect(await rgba(0, 0)).toEqual([1, 2, 3, 4]);
    expect(await rgba(1, 0)).toEqual([5, 6, 7, 8]);
    expect(await rgba(0, 1)).toEqual([9, 10, 11, 12]);
    expect(await rgba(1, 1)).toEqual([13, 14, 15, 16]);

    // A pre-fetched array is used without reading the texture again.
    repository.getTexturePixelData.mockClear();
    const preFetched = await texture.getPixelValueAt(1, 1, ROWS_BOTTOM_FIRST);
    expect([preFetched.x, preFetched.y, preFetched.z, preFetched.w]).toEqual([13, 14, 15, 16]);
    expect(repository.getTexturePixelData).not.toHaveBeenCalled();
  });
});

describe('AbstractReadableRenderTargetTexture.downloadTexturePixelData', () => {
  /** Runs downloadTexturePixelData with the canvas and the download link stubbed out. */
  async function download(texture: RenderTargetTexture) {
    const putImageData = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ putImageData } as any);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,stub');
    const link = { href: '', download: '', dispatched: 0 };
    vi.spyOn(HTMLAnchorElement.prototype, 'dispatchEvent').mockImplementation(function (this: HTMLAnchorElement) {
      link.href = this.href;
      link.download = this.download;
      link.dispatched++;
      return true;
    });

    await texture.downloadTexturePixelData();

    return { putImageData, link, imageData: putImageData.mock.calls[0][0] as ImageData };
  }

  test('draws the image at the origin with the bottom row of the data as the bottom row of the canvas', async () => {
    const { engine } = createEngine(
      new Uint8Array([
        255,
        0,
        0,
        255, // bottom row: red
        0,
        0,
        255,
        255, // top row: blue
      ])
    );
    const texture = new RenderTargetTexture(engine);
    texture.create({ width: 1, height: 2, format: TextureFormat.RGBA8 });

    const { putImageData, link, imageData } = await download(texture);

    expect(putImageData).toHaveBeenCalledTimes(1);
    expect(putImageData.mock.calls[0][1]).toBe(0);
    expect(putImageData.mock.calls[0][2]).toBe(0);
    expect(imageData.width).toBe(1);
    expect(imageData.height).toBe(2);
    // The canvas rows start from the top, so the blue row of the data comes first.
    expect(Array.from(imageData.data)).toEqual([0, 0, 255, 255, 255, 0, 0, 255]);
    expect(link.href).toBe('data:image/png;base64,stub');
    expect(link.download).toBe('texture.png');
    expect(link.dispatched).toBe(1);
  });

  test('rejects pixel data that is not backed by an ArrayBuffer', async () => {
    const { engine } = createEngine(new Uint8Array(new SharedArrayBuffer(4)));
    const texture = new RenderTargetTexture(engine);
    texture.create({ width: 1, height: 1, format: TextureFormat.RGBA8 });

    await expect(download(texture)).rejects.toThrow('SharedArrayBuffer is not supported');
  });
});

describe('AbstractRenderTargetTexture resource lifetime', () => {
  test('resize destroys the old texture and creates the resources again', () => {
    const { engine, repository } = createEngine();
    const texture = new RenderTargetTexture(engine);
    texture.create({ width: 2, height: 2, format: TextureFormat.RGBA8 });
    expect(texture._textureResourceUid).toBe(7);

    texture.resize(4, 3);

    expect(repository.deleteTexture).toHaveBeenCalledWith(7);
    expect(repository.createRenderTargetTexture).toHaveBeenLastCalledWith({
      width: 4,
      height: 3,
      mipLevelCount: expect.any(Number),
      format: TextureFormat.RGBA8,
    });
    expect(texture.width).toBe(4);
    expect(texture.height).toBe(3);
    expect(texture._textureResourceUid).toBe(8);
    expect(texture._textureViewResourceUid).toBe(100);
    expect(texture._textureViewAsRenderTargetResourceUid).toBe(101);
  });

  test('destroy3DAPIResources deletes the texture and invalidates the handle', () => {
    const { engine, repository } = createEngine();
    const texture = new RenderTargetTexture(engine);
    texture.create({ width: 2, height: 2, format: TextureFormat.RGBA8 });

    expect(texture.destroy3DAPIResources()).toBe(true);

    expect(repository.deleteTexture).toHaveBeenCalledWith(7);
    expect(texture._textureResourceUid).toBe(-1);
  });

  test('is shared with the cube render target texture', () => {
    const { engine, repository } = createEngine();
    const texture = new RenderTargetTextureCube(engine);
    texture.create({ width: 2, height: 2, format: TextureFormat.RGBA8 });

    texture.resize(4, 4);

    expect(repository.deleteTexture).toHaveBeenCalledWith(7);
    expect(repository.createRenderTargetTextureCube).toHaveBeenLastCalledWith(
      expect.objectContaining({ width: 4, height: 4 })
    );
    expect(texture._textureResourceUid).toBe(8);
  });
});
