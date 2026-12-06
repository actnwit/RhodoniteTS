import { BasisCompressionType, type BasisCompressionTypeEnum } from '../../foundation/definitions/BasisCompressionType';
import type { CompressionTextureTypeEnum } from '../../foundation/definitions/CompressionTextureType';
import type { TextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import { decodeBasisImage } from '../../foundation/textures/decodeBasisImage';
import type { BasisFile } from '../../types/BasisTexture';
import type { Index, Size, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { RnWebGLTexture } from '../context/WebGLExtendedTypes';
import type { WebGLResource } from '../resources/WebGLResourceRepository';

/**
 * What `WebGLCompressedTextures` needs from the textures module that owns it.
 */
export interface WebGLCompressedTextureResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Registers a WebGL object and returns its resource handle. */
  registerResource(obj: WebGLResource): WebGLResourceHandle;
}

/**
 * Creates the compressed textures of the WebGL backend: from pre-transcoded mip data and from Basis Universal files.
 *
 * Owned by `WebGLTextures`, which exposes these operations through its public methods.
 */
export class WebGLCompressedTextures {
  private __resources: WebGLCompressedTextureResources;

  constructor(resources: WebGLCompressedTextureResources) {
    this.__resources = resources;
  }

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.getContextWrapper();
  }

  private __registerResource(obj: WebGLResource): WebGLResourceHandle {
    return this.__resources.registerResource(obj);
  }

  /**
   * Creates a compressed texture from pre-transcoded texture data for multiple mip levels.
   * This method handles various compressed texture formats and uploads the data to GPU.
   *
   * @param textureDataArray - Array of texture data for each mipmap level
   * @param compressionTextureType - The compression format type (e.g., DXT, ETC, ASTC)
   * @returns Promise that resolves to the handle of the created compressed texture
   */
  async createCompressedTexture(
    textureDataArray: TextureData[],
    compressionTextureType: CompressionTextureTypeEnum
  ): Promise<WebGLResourceHandle> {
    const gl = this.__glw!.getRawContext();

    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTexture2D(15, texture);

    const internalFormat = compressionTextureType.index;

    for (const textureData of textureDataArray) {
      gl.compressedTexImage2D(
        gl.TEXTURE_2D,
        textureData.level,
        internalFormat,
        textureData.width,
        textureData.height,
        0,
        textureData.buffer
      );
    }

    this.__glw!.unbindTexture2D(15);

    return resourceHandle;
  }

  /**
   * Creates a compressed texture from a Basis Universal file.
   * This method automatically detects the best compression format supported by the hardware
   * and transcodes the Basis file accordingly.
   *
   * @param basisFile - The Basis Universal file containing the compressed texture data
   * @param params - Configuration object for texture creation
   * @param params.border - Border width (must be 0 in WebGL)
   * @returns The handle of the created compressed texture
   */
  createCompressedTextureFromBasis(
    basisFile: BasisFile,
    {
      border,
    }: {
      border: Size;
    }
  ): WebGLResourceHandle {
    let basisCompressionType: BasisCompressionTypeEnum;
    let compressionType: Index;

    const gl = this.__glw!.getRawContext();
    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTexture2D(15, texture);

    const s3tc = gl.getExtension('WEBGL_compressed_texture_s3tc');
    if (s3tc) {
      basisCompressionType = BasisCompressionType.BC3;
      compressionType = s3tc.COMPRESSED_RGBA_S3TC_DXT5_EXT;
    }
    const etc1 = gl.getExtension('WEBGL_compressed_texture_etc1');
    if (etc1) {
      basisCompressionType = BasisCompressionType.ETC1;
      compressionType = etc1.COMPRESSED_RGB_ETC1_WEBGL;
    }
    const atc = gl.getExtension('WEBGL_compressed_texture_atc');
    if (atc) {
      basisCompressionType = BasisCompressionType.ATC_RGBA;
      compressionType = atc.COMPRESSED_RGBA_ATC_INTERPOLATED_ALPHA_WEBGL;
    }
    const etc2 = gl.getExtension('WEBGL_compressed_texture_etc');
    if (etc2) {
      basisCompressionType = BasisCompressionType.ETC2;
      compressionType = etc2.COMPRESSED_RGBA8_ETC2_EAC;
    }
    const pvrtc =
      gl.getExtension('WEBGL_compressed_texture_pvrtc') || gl.getExtension('WEBKIT_WEBGL_compressed_texture_pvrtc');
    if (pvrtc) {
      basisCompressionType = BasisCompressionType.PVRTC1_RGBA;
      compressionType = pvrtc.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;
    }
    const astc = gl.getExtension('WEBGL_compressed_texture_astc');
    if (astc) {
      basisCompressionType = BasisCompressionType.ASTC;
      compressionType = astc.COMPRESSED_RGBA_ASTC_4x4_KHR;
    }
    const mipmapDepth = basisFile.getNumLevels(0);

    for (let i = 0; i < mipmapDepth; i++) {
      const width = basisFile.getImageWidth(0, i);
      const height = basisFile.getImageHeight(0, i);
      const textureSource = decodeBasisImage(basisFile, basisCompressionType!, 0, i);
      gl.compressedTexImage2D(gl.TEXTURE_2D, i, compressionType!, width, height, border, textureSource);
    }

    this.__glw!.unbindTexture2D(15);

    return resourceHandle;
  }
}
