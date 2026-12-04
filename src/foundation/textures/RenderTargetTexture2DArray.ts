import type { Index, Size } from '../../types/CommonTypes';
import { ComponentType, type ComponentTypeEnum } from '../definitions/ComponentType';
import { PixelFormat, type PixelFormatEnum } from '../definitions/PixelFormat';
import { TextureFormat, type TextureFormatEnum } from '../definitions/TextureFormat';
import { AbstractReadableRenderTargetTexture } from './AbstractReadableRenderTargetTexture';

/**
 * A 2D texture array that can be used as a render target.
 * This class extends AbstractReadableRenderTargetTexture and implements IRenderable to provide
 * functionality for creating and managing 2D texture arrays that can be
 * rendered to in graphics pipelines.
 */
export class RenderTargetTexture2DArray extends AbstractReadableRenderTargetTexture {
  private __arrayLength = 0;

  /**
   * Creates and initializes the 2D texture array with the specified parameters.
   * @param params - Configuration object for texture creation
   * @param params.width - Width of the texture in pixels
   * @param params.height - Height of the texture in pixels
   * @param params.level - Mipmap level (default: 0)
   * @param params.internalFormat - Internal format of the texture (default: RGB8)
   * @param params.format - Pixel format of the texture (default: RGBA)
   * @param params.type - Component type of the texture data (default: UnsignedByte)
   * @param params.arrayLength - Number of layers in the texture array
   */
  create({
    width,
    height,
    level = 0,
    internalFormat = TextureFormat.RGB8,
    format = PixelFormat.RGBA,
    type = ComponentType.UnsignedByte,
    arrayLength,
  }: {
    width: Size;
    height: Size;
    level: number;
    internalFormat: TextureFormatEnum;
    format: PixelFormatEnum;
    type: ComponentTypeEnum;
    arrayLength: number;
  }) {
    this.__width = width;
    this.__height = height;
    this.__level = level;
    this.__internalFormat = internalFormat;
    this.__format = format;
    this.__type = type;
    this.__arrayLength = arrayLength;

    this.__createRenderTargetTexture();
  }

  /**
   * Gets the number of layers in the texture array.
   * @returns The array length (number of layers)
   */
  get arrayLength() {
    return this.__arrayLength;
  }

  /**
   * Creates the underlying graphics API resources for the render target texture array.
   * This method handles both WebGL and WebGPU resource creation.
   * @private
   */
  protected __createRenderTargetTexture() {
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    const texture = cgApiResourceRepository.createRenderTargetTextureArray({
      width: this.__width,
      height: this.__height,
      level: this.__level,
      internalFormat: this.__internalFormat,
      format: this.__format,
      type: this.__type,
      arrayLength: this.__arrayLength,
    });
    this._textureResourceUid = texture;

    this._textureViewResourceUid = cgApiResourceRepository.createTextureView2dArray(
      this._textureResourceUid,
      this.__arrayLength
    );
    this._textureViewAsRenderTargetResourceUid = cgApiResourceRepository.createTextureView2dArrayAsRenderTarget(
      this._textureResourceUid,
      0,
      0
    );
  }

  /**
   * Changes the render target layer for WebGPU rendering.
   * This method creates a new texture view targeting a specific layer of the array.
   * On WebGL, which attaches layers to the framebuffer instead, the view handle stays -1.
   * @param layerIndex - The index of the layer to target for rendering
   */
  public changeRenderTargetLayerWebGPU(layerIndex: Index) {
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    this._textureViewAsRenderTargetResourceUid = cgApiResourceRepository.createTextureView2dArrayAsRenderTarget(
      this._textureResourceUid,
      layerIndex,
      0
    );
  }

  /**
   * Generates mipmaps for the texture.
   * This creates lower resolution versions of the texture for improved rendering performance
   * and quality when the texture is viewed at different distances.
   */
  generateMipmaps() {
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    cgApiResourceRepository.generateMipmaps2d(this._textureResourceUid, this.width, this.height);
  }

  /**
   * Blits (copies) data from this texture array to a 2D texture.
   * This operation copies the first layer of the array to the target texture.
   * @param targetTexture2D - The target 2D texture to copy data to
   */
  blitToTexture2dFromTexture2dArray(targetTexture2D: RenderTargetTexture2DArray) {
    if (this.__arrayLength === 0) {
      return;
    }
    const webglResourceRepository = this.__engine.webglResourceRepository;
    webglResourceRepository.blitToTexture2dFromTexture2dArray(
      this._textureResourceUid,
      targetTexture2D.fbo!.cgApiResourceUid,
      targetTexture2D.width,
      targetTexture2D.height
    );
  }

  /**
   * Performs a fake blit operation from this texture array to a 2D texture.
   * This is likely a fallback or alternative implementation for specific use cases.
   * @param targetTexture2D - The target 2D texture to copy data to
   */
  blitToTexture2dFromTexture2dArrayFake(targetTexture2D: RenderTargetTexture2DArray) {
    if (this.__arrayLength === 0) {
      return;
    }
    const webglResourceRepository = this.__engine.webglResourceRepository;
    webglResourceRepository.blitToTexture2dFromTexture2dArrayFake(
      this._textureResourceUid,
      targetTexture2D.fbo!.cgApiResourceUid,
      targetTexture2D.width,
      targetTexture2D.height
    );
  }

  /**
   * Alternative blit implementation from texture array to 2D texture.
   * This version uses a different approach and scales the target to half width.
   * @param targetTexture2D - The target 2D texture to copy data to
   */
  blitToTexture2dFromTexture2dArray2(targetTexture2D: RenderTargetTexture2DArray) {
    if (this.__arrayLength === 0) {
      return;
    }
    const webglResourceRepository = this.__engine.webglResourceRepository;
    webglResourceRepository.blitToTexture2dFromTexture2dArray2(
      this._textureResourceUid,
      targetTexture2D._textureResourceUid,
      targetTexture2D.width / 2,
      targetTexture2D.height
    );
  }
}
