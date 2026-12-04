import type { Size } from '../../types/CommonTypes';
import { TextureFormat, type TextureFormatEnum } from '../definitions/TextureFormat';
import { MathUtil } from '../math/MathUtil';
import { AbstractReadableRenderTargetTexture } from './AbstractReadableRenderTargetTexture';

/**
 * A texture that can be used as a render target for off-screen rendering.
 * This class extends AbstractReadableRenderTargetTexture and implements IRenderable to provide
 * functionality for rendering to texture, which is commonly used for
 * post-processing effects, shadow mapping, and other advanced rendering techniques.
 */
export class RenderTargetTexture extends AbstractReadableRenderTargetTexture {
  /**
   * Creates and initializes the render target texture with the specified parameters.
   *
   * @param params - Configuration object for the render target texture
   * @param params.width - Width of the texture in pixels
   * @param params.height - Height of the texture in pixels
   * @param params.mipLevelCount - Number of mip levels to generate (optional, defaults to full mip chain)
   * @param params.format - Internal format of the texture
   */
  create({
    width,
    height,
    mipLevelCount,
    format: internalFormat,
  }: {
    width: Size;
    height: Size;
    mipLevelCount?: number;
    format: TextureFormatEnum;
  }) {
    this.__width = width;
    this.__height = height;
    this.__mipLevelCount = mipLevelCount ?? MathUtil.getMipLevelCount(width, height);

    const { format, type } = TextureFormat.getPixelFormatAndComponentTypeFromTextureFormat(internalFormat);

    this.__internalFormat = internalFormat;
    this.__format = format;
    this.__type = type;

    this.__createRenderTargetTexture();
  }

  /**
   * Creates the underlying 3D API resources for the render target texture.
   * This method handles both WebGL and WebGPU resource creation.
   *
   * @private
   */
  protected __createRenderTargetTexture() {
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    const texture = cgApiResourceRepository.createRenderTargetTexture({
      width: this.__width,
      height: this.__height,
      mipLevelCount: this.__mipLevelCount,
      format: this.__internalFormat,
    });
    this._textureResourceUid = texture;

    this._textureViewResourceUid = cgApiResourceRepository.createTextureView2d(this._textureResourceUid);
    this._textureViewAsRenderTargetResourceUid = cgApiResourceRepository.createTextureViewAsRenderTarget(
      this._textureResourceUid
    );
  }

  /**
   * Generates mipmaps for the render target texture.
   * Mipmaps are pre-calculated, optimized sequences of images that accompany
   * a main texture, intended to increase rendering speed and reduce aliasing artifacts.
   */
  generateMipmaps() {
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    cgApiResourceRepository.generateMipmaps2d(this._textureResourceUid, this.width, this.height);
  }
}
