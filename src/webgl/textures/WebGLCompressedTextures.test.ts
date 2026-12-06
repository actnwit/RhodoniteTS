import { describe, expect, test, vi } from 'vitest';
import { BasisCompressionType } from '../../foundation/definitions/BasisCompressionType';
import { CompressionTextureType } from '../../foundation/definitions/CompressionTextureType';
import { decodeBasisImage } from '../../foundation/textures/decodeBasisImage';
import { WebGLCompressedTextures } from './WebGLCompressedTextures';

vi.mock('../../foundation/textures/decodeBasisImage', () => ({
  decodeBasisImage: vi.fn(() => new Uint8Array([1, 2, 3, 4])),
}));

const TEXTURE_2D = 0x0de1;

/** Creates the module over a fake context with the given extensions. */
function setup({ extensions = {} as Record<string, any> } = {}) {
  const gl: any = {
    TEXTURE_2D,
    createTexture: vi.fn(() => ({ id: 'texture' })),
    compressedTexImage2D: vi.fn(),
    getExtension: vi.fn((name: string) => extensions[name] ?? null),
  };
  const glw = { getRawContext: () => gl, bindTexture2D: vi.fn(), unbindTexture2D: vi.fn() };
  const resources = { getContextWrapper: () => glw as any, registerResource: vi.fn(() => 10) };
  const textures = new WebGLCompressedTextures(resources);
  return { textures, gl, glw, resources };
}

describe('WebGLCompressedTextures', () => {
  test('uploads the pre-transcoded mip levels', async () => {
    const context = setup();
    const textureDataArray = [
      { level: 0, width: 4, height: 4, buffer: new Uint8Array([1]) },
      { level: 1, width: 2, height: 2, buffer: new Uint8Array([2]) },
    ] as any[];

    const handle = await context.textures.createCompressedTexture(
      textureDataArray,
      CompressionTextureType.ASTC_RGBA_4x4
    );

    expect(handle).toBe(10);
    expect(context.glw.bindTexture2D).toHaveBeenCalledWith(15, { id: 'texture' });
    expect(context.gl.compressedTexImage2D.mock.calls).toEqual([
      [TEXTURE_2D, 0, CompressionTextureType.ASTC_RGBA_4x4.index, 4, 4, 0, textureDataArray[0].buffer],
      [TEXTURE_2D, 1, CompressionTextureType.ASTC_RGBA_4x4.index, 2, 2, 0, textureDataArray[1].buffer],
    ]);
    expect(context.glw.unbindTexture2D).toHaveBeenCalledWith(15);
  });

  test('transcodes the Basis levels with the detected compression format', () => {
    const etc2 = { COMPRESSED_RGBA8_ETC2_EAC: 0x9278 };
    const context = setup({ extensions: { WEBGL_compressed_texture_etc: etc2 } });
    const basisFile = {
      getNumLevels: vi.fn(() => 2),
      getImageWidth: vi.fn(() => 4),
      getImageHeight: vi.fn(() => 4),
    };

    const handle = context.textures.createCompressedTextureFromBasis(basisFile as any, { border: 0 });

    expect(handle).toBe(10);
    expect(decodeBasisImage).toHaveBeenCalledTimes(2);
    expect(decodeBasisImage).toHaveBeenNthCalledWith(1, basisFile, BasisCompressionType.ETC2, 0, 0);
    expect(decodeBasisImage).toHaveBeenNthCalledWith(2, basisFile, BasisCompressionType.ETC2, 0, 1);
    expect(context.gl.compressedTexImage2D).toHaveBeenNthCalledWith(
      1,
      TEXTURE_2D,
      0,
      etc2.COMPRESSED_RGBA8_ETC2_EAC,
      4,
      4,
      0,
      new Uint8Array([1, 2, 3, 4])
    );
    expect(context.gl.compressedTexImage2D).toHaveBeenNthCalledWith(
      2,
      TEXTURE_2D,
      1,
      etc2.COMPRESSED_RGBA8_ETC2_EAC,
      4,
      4,
      0,
      new Uint8Array([1, 2, 3, 4])
    );
    expect(context.glw.unbindTexture2D).toHaveBeenCalledWith(15);
  });
});
