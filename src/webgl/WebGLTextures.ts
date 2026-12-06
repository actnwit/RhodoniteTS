import { BasisCompressionType, type BasisCompressionTypeEnum } from '../foundation/definitions/BasisCompressionType';
import type { ComponentTypeEnum } from '../foundation/definitions/ComponentType';
import type { CompressionTextureTypeEnum } from '../foundation/definitions/CompressionTextureType';
import type { PixelFormatEnum } from '../foundation/definitions/PixelFormat';
import type { TextureFormatEnum } from '../foundation/definitions/TextureFormat';
import type { TextureParameterEnum } from '../foundation/definitions/TextureParameter';
import { MathUtil } from '../foundation/math/MathUtil';
import { Logger } from '../foundation/misc/Logger';
import { MiscUtil } from '../foundation/misc/MiscUtil';
import type { DirectTextureData, ImageBitmapData, TextureData } from '../foundation/renderer/CGAPIResourceRepository';
import { decodeBasisImage } from '../foundation/textures/decodeBasisImage';
import type { BasisFile } from '../types/BasisTexture';
import type {
  CGAPIResourceHandle,
  Count,
  Index,
  Offset,
  Size,
  TypedArray,
  WebGLResourceHandle,
} from '../types/CommonTypes';
import { GL_TEXTURE_2D } from '../types/WebGLConstants';
import { readColorAttachmentAsRgba8, withReadFramebuffer } from './readColorAttachmentAsRgba8';
import type { WebGLContextWrapper } from './WebGLContextWrapper';
import type { RnWebGLTexture } from './WebGLExtendedTypes';
import type { WebGLResource } from './WebGLResourceRepository';
import { WebGLSamplers } from './WebGLSamplers';
import { WebGLTextureUploads } from './WebGLTextureUploads';

/**
 * What `WebGLTextures` needs from the resource repository that owns it.
 */
export interface WebGLTextureResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Registers a WebGL object and returns its resource handle. */
  registerResource(obj: WebGLResource): WebGLResourceHandle;
  /** Returns the WebGL object of a resource handle. */
  getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
  /** Removes a resource handle from the repository. */
  deleteWebGLResource(handle: WebGLResourceHandle): void;
}

/**
 * Creates the 2D, array, cube and compressed textures of the WebGL backend, their samplers and texture views,
 * generates their mip levels, uploads image data and reads 2D textures back.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGLTextures {
  private __resources: WebGLTextureResources;
  private __samplers: WebGLSamplers;
  private __uploads: WebGLTextureUploads;

  constructor(resources: WebGLTextureResources) {
    this.__resources = resources;
    this.__samplers = new WebGLSamplers({
      getContextWrapper: () => this.__resources.getContextWrapper(),
      registerResource: obj => this.__resources.registerResource(obj),
    });
    this.__uploads = new WebGLTextureUploads({
      getContextWrapper: () => this.__resources.getContextWrapper(),
      registerResource: obj => this.__resources.registerResource(obj),
      getWebGLResource: handle => this.__resources.getWebGLResource(handle),
      generateMipmapsAndUnbind: (gl, width, height, generateMipmap) =>
        this.__generateMipmapsAndUnbind(gl, width, height, generateMipmap),
    });
  }

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.getContextWrapper();
  }

  private __registerResource(obj: WebGLResource): WebGLResourceHandle {
    return this.__resources.registerResource(obj);
  }

  private getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null {
    return this.__resources.getWebGLResource(handle);
  }

  /**
   * Creates a 2D texture with immutable storage using texStorage2D.
   * This method allocates texture storage with the specified parameters.
   *
   * @param params - Configuration object for texture creation
   * @param params.levels - Number of mipmap levels to allocate
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @returns The handle of the created texture
   */
  createTexStorage2D({
    levels,
    internalFormat,
    width,
    height,
  }: {
    levels: Index;
    internalFormat: TextureParameterEnum | PixelFormatEnum;
    width: Size;
    height: Size;
  }): WebGLResourceHandle {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    this.__glw!.bindTexture2D(15, texture!);
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, width, height);
    const resourceHandle = this.__registerResource(texture!);
    this.__glw!.unbindTexture2D(15);

    return resourceHandle;
  }

  /**
   * Creates a new texture sampler with the specified filtering and wrapping parameters.
   */
  createTextureSampler({
    magFilter,
    minFilter,
    wrapS,
    wrapT,
    wrapR,
    anisotropy,
    shadowCompareMode,
  }: {
    magFilter: TextureParameterEnum;
    minFilter: TextureParameterEnum;
    wrapS: TextureParameterEnum;
    wrapT: TextureParameterEnum;
    wrapR: TextureParameterEnum;
    anisotropy: boolean;
    shadowCompareMode: boolean;
  }) {
    return this.__samplers.createTextureSampler({
      magFilter,
      minFilter,
      wrapS,
      wrapT,
      wrapR,
      anisotropy,
      shadowCompareMode,
    });
  }

  createOrGetTextureSamplerClampToEdgeLinear() {
    return this.__samplers.createOrGetTextureSamplerClampToEdgeLinear();
  }

  createOrGetTextureSamplerRepeatNearest() {
    return this.__samplers.createOrGetTextureSamplerRepeatNearest();
  }

  createOrGetTextureSamplerRepeatTriLinear() {
    return this.__samplers.createOrGetTextureSamplerRepeatTriLinear();
  }

  createOrGetTextureSamplerShadow() {
    return this.__samplers.createOrGetTextureSamplerShadow();
  }

  async createTextureFromImageBitmapData(
    imageData: ImageBitmapData,
    {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
    }: {
      internalFormat: TextureFormatEnum;
      width: Size;
      height: Size;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
      generateMipmap: boolean;
    }
  ): Promise<WebGLResourceHandle> {
    return this.__uploads.createTextureFromImageBitmapData(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
    });
  }

  async createTextureFromHTMLImageElement(
    imageData: HTMLImageElement,
    {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      width: Size;
      height: Size;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
      generateMipmap: boolean;
    }
  ): Promise<WebGLResourceHandle> {
    return this.__uploads.createTextureFromHTMLImageElement(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
    });
  }

  loadImageToMipLevelOfTexture2D({
    mipLevel,
    textureUid,
    format,
    type,
    xOffset,
    yOffset,
    width,
    height,
    rowSizeByPixel,
    data,
  }: {
    mipLevel: Index;
    textureUid: WebGLResourceHandle;
    format: TextureFormatEnum;
    type: ComponentTypeEnum;
    xOffset: number;
    yOffset: number;
    width: number;
    height: number;
    rowSizeByPixel: number;
    data: TypedArray;
  }) {
    this.__uploads.loadImageToMipLevelOfTexture2D({
      mipLevel,
      textureUid,
      format,
      type,
      xOffset,
      yOffset,
      width,
      height,
      rowSizeByPixel,
      data,
    });
  }

  /**
   * Creates a 2D texture array with specified dimensions and format.
   * Texture arrays allow storing multiple texture layers in a single texture object.
   *
   * @param width - Width of each texture layer
   * @param height - Height of each texture layer
   * @param arrayLength - Number of texture layers in the array
   * @param mipLevelCount - Number of mipmap levels
   * @param internalFormat - Internal format of the texture
   * @param format - Pixel format of the source data
   * @param type - Data type of the source data
   * @param imageData - Typed array containing the texture data
   * @returns The handle of the created texture array
   */
  createTextureArray(
    width: Size,
    height: Size,
    arrayLength: Size,
    mipLevelCount: Size,
    internalFormat: TextureFormatEnum,
    format: PixelFormatEnum,
    type: ComponentTypeEnum,
    imageData: TypedArray
  ): CGAPIResourceHandle {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTexture2DArray(15, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mipLevelCount, internalFormat.index, width, height, arrayLength);

    for (let layer = 0; layer < arrayLength; layer++) {
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        0, // Mipmap Level
        0, // x Offset
        0, // y Offset
        layer, // z Offset
        width,
        height,
        1, // depth
        format.index,
        type.index,
        imageData
      );
    }

    this.__glw!.unbindTexture2DArray(15);

    return resourceHandle;
  }

  /**
   * Allocates texture storage without uploading any image data.
   * This method creates an empty texture with the specified format and dimensions.
   *
   * @param params - Configuration object for texture allocation
   * @param params.format - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.mipLevelCount - Number of mipmap levels to allocate
   * @returns The handle of the allocated texture
   */
  allocateTexture({
    format,
    width,
    height,
    mipLevelCount,
  }: {
    format: TextureFormatEnum;
    width: Size;
    height: Size;
    mipLevelCount: Count;
  }): WebGLResourceHandle {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTexture2D(15, texture);
    gl.texStorage2D(GL_TEXTURE_2D, mipLevelCount, format.index, width, height);
    this.__glw!.unbindTexture2D(15);

    return resourceHandle;
  }

  /**
   * Creates a 2D texture from a typed array with specified parameters.
   * This method is useful for creating textures from raw pixel data.
   *
   * @param imageData - The typed array containing the pixel data
   * @param params - Configuration object for texture creation
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.format - Pixel format of the source data
   * @param params.type - Data type of the source data
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns The handle of the created texture
   */
  createTextureFromTypedArray(
    imageData: TypedArray,
    {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
    }: {
      internalFormat: TextureFormatEnum;
      width: Size;
      height: Size;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
      generateMipmap: boolean;
    }
  ): WebGLResourceHandle {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTexture2D(15, texture);
    const levels = generateMipmap ? MathUtil.getMipLevelCount(width, height) : 1;
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, width, height);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      width,
      height,
      format.index,
      type.index,
      imageData as any as ArrayBufferView
    );

    this.__generateMipmapsAndUnbind(gl, width, height, generateMipmap);

    return resourceHandle;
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

  /**
   * create a RenderTargetTexture
   * @param param0
   * @returns
   */
  createRenderTargetTexture({
    width,
    height,
    mipLevelCount,
    format,
  }: {
    width: Size;
    height: Size;
    mipLevelCount: Count;
    format: TextureParameterEnum;
  }) {
    const gl = this.__glw!.getRawContextAsWebGL2();

    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTexture2D(15, texture);

    gl.texStorage2D(gl.TEXTURE_2D, mipLevelCount, format.index, width, height);

    this.__glw!.unbindTexture2D(15);

    return resourceHandle;
  }

  /**
   * create a RenderTargetTextureArray
   * @param param0
   * @returns
   */
  createRenderTargetTextureArray({
    width,
    height,
    internalFormat,
    arrayLength,
  }: {
    width: Size;
    height: Size;
    internalFormat: TextureParameterEnum;
    arrayLength: Count;
  }): WebGLResourceHandle {
    const gl = this.__glw!.getRawContextAsWebGL2();

    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTexture2DArray(15, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, internalFormat.index, width, height, arrayLength);
    this.__glw!.unbindTexture2DArray(15);
    return resourceHandle;
  }

  /**
   * create a RenderTargetTextureCube
   * @param param0
   * @returns
   */
  createRenderTargetTextureCube({
    width,
    height,
    mipLevelCount,
    format,
  }: {
    width: Size;
    height: Size;
    mipLevelCount: Size;
    format: TextureParameterEnum;
  }) {
    const gl = this.__glw!.getRawContextAsWebGL2();

    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTextureCube(15, texture);

    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, mipLevelCount, format.index, width, height);

    this.__glw!.unbindTextureCube(15);

    return resourceHandle;
  }

  setWebGLTextureDirectly(webGLTexture: WebGLTexture) {
    const texture = webGLTexture;
    const resourceHandle = this.__registerResource(texture);

    return resourceHandle;
  }

  async createTextureFromDataUri(
    dataUri: string,
    {
      internalFormat,
      format,
      type,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
      generateMipmap: boolean;
    }
  ): Promise<WebGLResourceHandle> {
    return new Promise<WebGLResourceHandle>(resolve => {
      const img = new Image();
      if (!dataUri.match(/^data:/)) {
        img.crossOrigin = 'Anonymous';
      }
      img.onload = () => {
        const width = img.width;
        const height = img.height;

        const texture = this.createTextureFromHTMLImageElement(img, {
          internalFormat,
          width,
          height,
          format,
          type,
          generateMipmap,
        });

        resolve(texture);
      };

      img.src = dataUri;
    });
  }

  updateTexture(
    textureUid: WebGLResourceHandle,
    textureData: DirectTextureData,
    {
      level,
      offsetX,
      offsetY,
      width,
      height,
      format,
      type,
    }: {
      level: Index;
      offsetX: Offset;
      offsetY: Offset;
      width: Size;
      height: Size;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
    }
  ) {
    const texture = this.getWebGLResource(textureUid) as WebGLTexture;

    this.__glw!.bindTexture2D(15, texture);

    const gl = this.__glw!.getRawContextAsWebGL2();
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      level,
      offsetX,
      offsetY,
      width,
      height,
      format.index,
      type.index,
      textureData as any as ArrayBufferView
    );
    this.__glw!.unbindTexture2D(15);
  }

  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureView2d(_textureHandle: WebGLResourceHandle): WebGLResourceHandle {
    return -1;
  }

  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureViewAsRenderTarget(_textureHandle: WebGLResourceHandle): WebGLResourceHandle {
    return -1;
  }

  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the cube texture
   * @returns -1
   */
  createTextureViewCube(_textureHandle: WebGLResourceHandle): WebGLResourceHandle {
    return -1;
  }

  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the array texture
   * @param _arrayLayerCount - Number of layers of the view
   * @returns -1
   */
  createTextureView2dArray(_textureHandle: WebGLResourceHandle, _arrayLayerCount: Count): WebGLResourceHandle {
    return -1;
  }

  /**
   * WebGL has no texture views: returns -1. Layers are attached with
   * attachColorBufferLayerToFrameBufferObject instead.
   *
   * @param _textureHandle - Handle to the array texture
   * @param _arrayIdx - Layer to render to
   * @param _mipLevel - Mip level to render to
   * @returns -1
   */
  createTextureView2dArrayAsRenderTarget(
    _textureHandle: WebGLResourceHandle,
    _arrayIdx: Index,
    _mipLevel: Index
  ): WebGLResourceHandle {
    return -1;
  }

  /**
   * WebGL has no texture views: returns -1. Faces are attached with
   * attachColorBufferCubeToFrameBufferObject instead.
   *
   * @param _textureHandle - Handle to the cube texture
   * @param _faceIdx - Face to render to
   * @param _mipLevel - Mip level to render to
   * @returns -1
   */
  createCubeTextureViewAsRenderTarget(
    _textureHandle: WebGLResourceHandle,
    _faceIdx: Index,
    _mipLevel: Index
  ): WebGLResourceHandle {
    return -1;
  }

  deleteTexture(textureHandle: WebGLResourceHandle) {
    const texture = this.getWebGLResource(textureHandle) as WebGLTexture;
    const gl = this.__glw!.getRawContext();
    if (texture != null) {
      gl.deleteTexture(texture!);
      this.__resources.deleteWebGLResource(textureHandle);
      Logger.default.debug(`gl.deleteTexture called: ${textureHandle}`);
    }
  }

  generateMipmaps2d(textureHandle: WebGLResourceHandle, width: number, height: number): void {
    if (!MathUtil.isPowerOfTwoTexture(width, height) && MiscUtil.isIOS()) {
      return;
    }

    const gl = this.__glw!.getRawContext();
    const texture = this.getWebGLResource(textureHandle) as WebGLTexture;
    this.__glw!.bindTexture2D(15, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.__glw!.unbindTexture2D(15);
  }

  generateMipmapsCube(textureHandle: WebGLResourceHandle, _width: number, _height: number): void {
    const gl = this.__glw!.getRawContext();
    const texture = this.getWebGLResource(textureHandle) as WebGLTexture;
    this.__glw!.bindTextureCube(15, texture);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    this.__glw!.unbindTextureCube(15);
  }

  /**
   * Reads the pixels of a render target texture as RGBA8, from the frame buffer object it is attached to.
   * Normalized fixed-point buffers are read as stored; floating-point buffers are clamped to [0, 1] and converted
   * to 8 bits, as the WebGPU backend does.
   *
   * @param _textureHandle - Not used: the texture is read through its frame buffer object
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @param frameBufferUid - Handle to the frame buffer object the texture is attached to
   * @param colorAttachmentIndex - Index of the color attachment of the texture
   * @returns Promise that resolves to the pixel data, `width * 4` bytes per row, starting from the bottom row
   */
  async getTexturePixelData(
    _textureHandle: WebGLResourceHandle,
    width: number,
    height: number,
    frameBufferUid: WebGLResourceHandle,
    colorAttachmentIndex: number
  ): Promise<Uint8Array> {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(frameBufferUid) as WebGLFramebuffer | null;
    if (fbo == null) {
      throw new Error('getTexturePixelData: the texture is not attached to a frame buffer object.');
    }
    if (colorAttachmentIndex < 0) {
      throw new Error('getTexturePixelData: only a color attachment can be read back, not a depth or stencil one.');
    }
    const attachment = gl.COLOR_ATTACHMENT0 + colorAttachmentIndex;
    return withReadFramebuffer(gl, fbo, attachment, () =>
      readColorAttachmentAsRgba8(gl, attachment, 0, 0, width, height)
    );
  }

  /**
   * Internal helper method for common texture setup operations.
   * This method handles mipmap generation and texture parameter setup.
   *
   * @param gl - The WebGL2 rendering context
   * @param width - Width of the texture
   * @param height - Height of the texture
   * @param generateMipmap - Whether to generate mipmaps
   */
  private __generateMipmapsAndUnbind(
    gl: WebGL2RenderingContext,
    _width: number,
    _height: number,
    _generateMipmap: boolean
  ) {
    // gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS.index);
    // gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT.index);
    // gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, magFilter.index);
    // gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter.index);
    // if (isPremultipliedAlpha) {
    //   // gl.texParameteri(gl.TEXTURE_2D, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    // } else {
    //   // gl.texParameteri(gl.TEXTURE_2D, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    // }
    // if (MathUtil.isPowerOfTwoTexture(width, height)) {
    // if (anisotropy) {
    //   if (this.__glw!.webgl2ExtTFA) {
    //     gl.texParameteri(gl.TEXTURE_2D, this.__glw!.webgl2ExtTFA!.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    //   }
    // }

    gl.generateMipmap(gl.TEXTURE_2D);

    this.__glw!.unbindTexture2D(15);
  }

  /**
   * Reads a region of mip level 0 of a 2D texture as RGBA8, through a temporary frame buffer object.
   * Normalized fixed-point textures are read as stored; floating-point textures are clamped to [0, 1] and converted
   * to 8 bits, as the WebGPU backend does. Texels outside the texture are returned as zero.
   *
   * @param texUid - Handle to the texture to read from
   * @param x - X offset of the region, in texels from the left
   * @param y - Y offset of the region, in texels from texel row 0 (the bottom row of a render target, the first row of
   * the uploaded image or data of another texture)
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns The pixel data, `width * 4` bytes per row from texel row `y`, or an empty array for a missing texture or
   * an empty region
   * @throws When the texture cannot be attached as a color buffer (e.g. a depth, compressed or RGB float texture)
   */
  getPixelDataFromTexture(texUid: WebGLResourceHandle, x: number, y: number, width: number, height: number) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const texture = this.getWebGLResource(texUid) as WebGLTexture | null;
    if (texture == null || width <= 0 || height <= 0) {
      return new Uint8Array(0);
    }
    const fbo = gl.createFramebuffer()!;
    try {
      return withReadFramebuffer(gl, fbo, gl.COLOR_ATTACHMENT0, () => {
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        const status = gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER);
        if (status !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error(
            `getPixelDataFromTexture: the texture cannot be read back (framebuffer status 0x${status.toString(16)}).`
          );
        }
        return readColorAttachmentAsRgba8(gl, gl.COLOR_ATTACHMENT0, x, y, width, height);
      });
    } finally {
      gl.deleteFramebuffer(fbo);
    }
  }

  /**
   * Reads pixel data directly from a 2D texture asynchronously.
   * This is the async version of getPixelDataFromTexture for API consistency with WebGPU.
   *
   * @param texUid - Handle to the texture to read from
   * @param x - X offset to start reading from
   * @param y - Y offset to start reading from
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns Promise resolving to the pixel data as a Uint8Array in RGBA format
   */
  async getPixelDataFromTextureAsync(
    texUid: WebGLResourceHandle,
    x: number,
    y: number,
    width: number,
    height: number
  ): Promise<Uint8Array> {
    // WebGL readPixels is synchronous, so we just wrap the sync version
    return this.getPixelDataFromTexture(texUid, x, y, width, height);
  }
}
