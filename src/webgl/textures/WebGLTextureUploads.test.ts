import { describe, expect, test, vi } from 'vitest';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { PixelFormat } from '../../foundation/definitions/PixelFormat';
import { TextureFormat } from '../../foundation/definitions/TextureFormat';
import { MathUtil } from '../../foundation/math/MathUtil';
import { GL_TEXTURE_2D } from '../../types/WebGLConstants';
import { WebGLTextureUploads } from './WebGLTextureUploads';

/** Creates the module over a fake context and resource repository. */
function setup() {
  const gl = {
    createTexture: vi.fn(() => ({ id: 'texture' })),
    TEXTURE_2D: 0x0de1,
    texStorage2D: vi.fn(),
    texSubImage2D: vi.fn(),
  };
  const glw = {
    getRawContextAsWebGL2: () => gl,
    bindTexture2D: vi.fn(),
    unbindTexture2D: vi.fn(),
  };
  const resources = {
    getContextWrapper: () => glw as any,
    registerResource: vi.fn(() => 10),
    getWebGLResource: vi.fn((handle: number) => (handle === 3 ? { id: 'existing' } : null)),
    generateMipmapsAndUnbind: vi.fn(),
  };
  const uploads = new WebGLTextureUploads(resources);
  return { uploads, gl, glw, resources };
}

const params = {
  internalFormat: TextureFormat.RGBA8,
  width: 4,
  height: 4,
  format: PixelFormat.RGBA,
  type: ComponentType.UnsignedByte,
  generateMipmap: true,
};

describe('WebGLTextureUploads', () => {
  test('uploads an ImageBitmap and generates its mipmaps', async () => {
    const context = setup();
    const imageData = { width: 4, height: 4 } as any;

    const handle = await context.uploads.createTextureFromImageBitmapData(imageData, params);

    expect(handle).toBe(10);
    expect(context.gl.createTexture).toHaveBeenCalledTimes(1);
    expect(context.glw.bindTexture2D).toHaveBeenCalledWith(15, { id: 'texture' });
    expect(context.gl.texStorage2D).toHaveBeenCalledWith(
      GL_TEXTURE_2D,
      MathUtil.getMipLevelCount(4, 4),
      TextureFormat.RGBA8.index,
      4,
      4
    );
    expect(context.gl.texSubImage2D).toHaveBeenCalledWith(
      context.gl.TEXTURE_2D,
      0,
      0,
      0,
      PixelFormat.RGBA.index,
      ComponentType.UnsignedByte.index,
      imageData
    );
    expect(context.resources.generateMipmapsAndUnbind).toHaveBeenCalledWith(context.gl, 4, 4, true);
  });

  test('uploads an HTMLImageElement with a single level when mipmaps are disabled', async () => {
    const context = setup();
    const imageData = { width: 4, height: 4 } as unknown as HTMLImageElement;

    await context.uploads.createTextureFromHTMLImageElement(imageData, { ...params, generateMipmap: false });

    expect(context.gl.texStorage2D).toHaveBeenCalledWith(GL_TEXTURE_2D, 1, TextureFormat.RGBA8.index, 4, 4);
    expect(context.resources.generateMipmapsAndUnbind).toHaveBeenCalledWith(context.gl, 4, 4, false);
  });

  test('removes the row padding when loading pixels into a mip level', () => {
    const context = setup();
    const data = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 99, 99, 99, 99]);

    context.uploads.loadImageToMipLevelOfTexture2D({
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

    expect(context.glw.bindTexture2D).toHaveBeenCalledWith(15, { id: 'existing' });
    expect(context.gl.texSubImage2D).toHaveBeenCalledTimes(1);
    const call = context.gl.texSubImage2D.mock.calls[0];
    expect(call[1]).toBe(1);
    expect(call[4]).toBe(2);
    expect(call[5]).toBe(1);
    expect(call[6]).toBe(PixelFormat.RGBA.index);
    expect(call[7]).toBe(ComponentType.UnsignedByte.index);
    // The padding column (99,...) is dropped and only the two pixels are uploaded.
    expect(Array.from(call[8] as Uint8Array)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(context.glw.unbindTexture2D).toHaveBeenCalledWith(15);
  });
});
