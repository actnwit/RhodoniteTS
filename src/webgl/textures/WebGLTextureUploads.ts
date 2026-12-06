import type { ComponentTypeEnum } from '../../foundation/definitions/ComponentType';
import { PixelFormat, type PixelFormatEnum } from '../../foundation/definitions/PixelFormat';
import { TextureFormat, type TextureFormatEnum } from '../../foundation/definitions/TextureFormat';
import type { TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
import { MathUtil } from '../../foundation/math/MathUtil';
import { DataUtil } from '../../foundation/misc/DataUtil';
import { MiscUtil } from '../../foundation/misc/MiscUtil';
import type { ImageBitmapData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Index, Size, TypedArray, WebGLResourceHandle } from '../../types/CommonTypes';
import { GL_TEXTURE_2D } from '../../types/WebGLConstants';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { RnWebGLTexture } from '../context/WebGLExtendedTypes';
import type { WebGLResource } from '../resources/WebGLResourceRepository';

/**
 * What `WebGLTextureUploads` needs from the textures module that owns it.
 */
export interface WebGLTextureUploadResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Registers a WebGL object and returns its resource handle. */
  registerResource(obj: WebGLResource): WebGLResourceHandle;
  /** Returns the WebGL object of a resource handle. */
  getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
  /** Generates the mipmap chain of the texture bound to unit 15 and unbinds it. */
  generateMipmapsAndUnbind(gl: WebGL2RenderingContext, width: number, height: number, generateMipmap: boolean): void;
}

/**
 * Uploads image data to 2D textures of the WebGL backend: ImageBitmap and HTMLImageElement sources, and the pixels
 * of one mip level with row padding.
 *
 * Owned by `WebGLTextures`, which exposes these operations through its public methods.
 */
export class WebGLTextureUploads {
  private __resources: WebGLTextureUploadResources;

  constructor(resources: WebGLTextureUploadResources) {
    this.__resources = resources;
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
   * Creates a 2D texture from ImageBitmap data with specified parameters.
   * This method allocates texture storage and uploads the image data to the GPU.
   *
   * @param imageData - The ImageBitmap or ImageBitmapSource data to upload
   * @param params - Configuration object for texture creation
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.format - Pixel format of the source data
   * @param params.type - Data type of the source data
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns Promise that resolves to the handle of the created texture
   */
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
    const gl = this.__glw!.getRawContextAsWebGL2();

    // NPOTの場合はPOTサイズに変換
    let finalImageData: ImageBitmapData = imageData;
    let finalWidth = width;
    let finalHeight = height;
    if (!MathUtil.isPowerOfTwoTexture(width, height) && MiscUtil.isIOS()) {
      finalWidth = DataUtil.getNearestPowerOfTwo(width);
      finalHeight = DataUtil.getNearestPowerOfTwo(height);
      const canvas = new OffscreenCanvas(finalWidth, finalHeight);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(imageData, 0, 0, finalWidth, finalHeight);
      finalImageData = await createImageBitmap(canvas);
    }

    const texture = gl.createTexture() as RnWebGLTexture;
    const textureHandle = this.__registerResource(texture);

    this.__glw!.bindTexture2D(15, texture);
    const levels = generateMipmap ? MathUtil.getMipLevelCount(finalWidth, finalHeight) : 1;
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, finalWidth, finalHeight);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, format.index, type.index, finalImageData);

    this.__resources.generateMipmapsAndUnbind(gl, finalWidth, finalHeight, generateMipmap);

    return textureHandle;
  }

  /**
   * Creates a 2D texture from an HTML image element with specified parameters.
   * This method allocates texture storage and uploads the image data to the GPU.
   *
   * @param imageData - The HTML image element containing the image data
   * @param params - Configuration object for texture creation
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.format - Pixel format of the source data
   * @param params.type - Data type of the source data
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns Promise that resolves to the handle of the created texture
   */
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
    const gl = this.__glw!.getRawContextAsWebGL2();

    // NPOTの場合はPOTサイズに変換（iOS向け）
    let finalImageData: ImageBitmapData = imageData;
    let finalWidth = width;
    let finalHeight = height;
    if (!MathUtil.isPowerOfTwoTexture(width, height) && MiscUtil.isIOS()) {
      finalWidth = DataUtil.getNearestPowerOfTwo(width);
      finalHeight = DataUtil.getNearestPowerOfTwo(height);
      const canvas = new OffscreenCanvas(finalWidth, finalHeight);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(imageData, 0, 0, finalWidth, finalHeight);
      finalImageData = await createImageBitmap(canvas);
    }

    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTexture2D(15, texture);
    const levels = generateMipmap ? MathUtil.getMipLevelCount(finalWidth, finalHeight) : 1;
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, finalWidth, finalHeight);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, format.index, type.index, finalImageData);

    this.__resources.generateMipmapsAndUnbind(gl, finalWidth, finalHeight, generateMipmap);

    return resourceHandle;
  }

  /**
   * Loads image data to a specific mip level of an existing 2D texture.
   * This method supports uploading data with row padding, extracting only the relevant pixels.
   *
   * @param params - Configuration object for image loading
   * @param params.mipLevel - The mip level to load the image to
   * @param params.textureUid - The handle of the target texture
   * @param params.format - The format of the image
   * @param params.type - The data type of the image
   * @param params.xOffset - X offset of the copy region
   * @param params.yOffset - Y offset of the copy region
   * @param params.width - Width of the image to copy
   * @param params.height - Height of the image to copy
   * @param params.rowSizeByPixel - Size of each row in pixels (including padding)
   * @param params.data - The typed array containing the image data
   */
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
    const gl = this.__glw!.getRawContextAsWebGL2();
    const texture = this.getWebGLResource(textureUid) as RnWebGLTexture;
    const pixelFormat = TextureFormat.getPixelFormatFromTextureFormat(format);
    const compositionNum = PixelFormat.getCompositionNumFromPixelFormat(pixelFormat);

    const reducedData = new (data.constructor as any)(width * height * compositionNum);

    for (let y = 0; y < height; y++) {
      const srcOffset = y * rowSizeByPixel * compositionNum;
      const destOffset = y * width * compositionNum;
      for (let x = 0; x < width; x++) {
        reducedData.set(
          data.subarray(srcOffset + x * compositionNum, srcOffset + (x + 1) * compositionNum),
          destOffset + x * compositionNum
        );
      }
    }

    this.__glw!.bindTexture2D(15, texture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      mipLevel,
      xOffset,
      yOffset,
      width,
      height,
      pixelFormat.index,
      type.index,
      reducedData
    );
    this.__glw!.unbindTexture2D(15);
  }
}
