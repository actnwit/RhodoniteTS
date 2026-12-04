import type { Index } from '../../types/CommonTypes';
import { HdriFormat } from '../definitions/HdriFormat';
import { TextureFormat, type TextureFormatEnum } from '../definitions/TextureFormat';
import { MathUtil } from '../math/MathUtil';
import { AbstractRenderTargetTexture } from './AbstractRenderTargetTexture';

/**
 * A cube texture that can be used as a render target for rendering operations.
 * This class extends AbstractRenderTargetTexture and implements IRenderable to provide
 * cube map rendering capabilities with support for multiple mip levels.
 *
 * @example
 * ```typescript
 * const cubeTexture = new RenderTargetTextureCube();
 * cubeTexture.create({
 *   width: 512,
 *   height: 512,
 *   format: TextureFormat.RGBA8
 * });
 * ```
 */
export class RenderTargetTextureCube extends AbstractRenderTargetTexture {
  public hdriFormat = HdriFormat.HDR_LINEAR;
  /**
   * The number of lowest specular IBL mip levels the runtime does not sample.
   * The default is 0 (sample the whole chain); set this to the value used by the prefilter bake
   * (4 for the mip-skip bake).
   */
  public iblMipLevelSkip = 0;

  /**
   * Creates and initializes the cube render target texture with the specified parameters.
   * This method sets up the internal texture resources and calculates mip levels if not provided.
   *
   * @param params - Configuration object for texture creation
   * @param params.width - Width of each cube face in pixels
   * @param params.height - Height of each cube face in pixels (should equal width for proper cube)
   * @param params.mipLevelCount - Optional number of mip levels. If not provided, calculates automatically
   * @param params.format - Internal texture format to use
   *
   * @example
   * ```typescript
   * cubeTexture.create({
   *   width: 1024,
   *   height: 1024,
   *   mipLevelCount: 10,
   *   format: TextureFormat.RGBA16F
   * });
   * ```
   */
  create({
    width,
    height,
    mipLevelCount,
    format: internalFormat,
  }: {
    width: number;
    height: number;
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
   * Creates the underlying 3D API texture resources for the cube render target.
   * This method handles both WebGL and WebGPU resource creation and sets up
   * appropriate texture views for rendering operations.
   *
   * @private
   */
  protected __createRenderTargetTexture() {
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    const texture = cgApiResourceRepository.createRenderTargetTextureCube({
      width: this.__width,
      height: this.__height,
      mipLevelCount: this.__mipLevelCount,
      format: this.__internalFormat,
    });
    this._textureResourceUid = texture;

    this._textureViewResourceUid = cgApiResourceRepository.createTextureViewCube(this._textureResourceUid);
    this._textureViewAsRenderTargetResourceUid = cgApiResourceRepository.createCubeTextureViewAsRenderTarget(
      this._textureResourceUid,
      0,
      0
    );
  }

  /**
   * Generates mipmaps for the cube texture using the graphics API.
   * This method creates a complete mipmap chain for all faces of the cube texture,
   * which is useful for proper filtering and rendering quality.
   *
   * @remarks
   * This operation should be called after rendering to the base level (mip 0)
   * to ensure proper mipmap generation from the rendered content.
   */
  generateMipmaps() {
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    cgApiResourceRepository.generateMipmapsCube(this._textureResourceUid, this.width, this.height);
  }

  /**
   * Creates a texture view for a specific cube face and mip level that can be used as a render target.
   * This allows rendering to individual faces of the cube texture on WebGPU.
   *
   * @param faceIdx - Index of the cube face (0-5: +X, -X, +Y, -Y, +Z, -Z)
   * @param mipLevel - Mip level to create the view for (0 = base level)
   *
   * @remarks
   * WebGL has no texture views and attaches faces through framebuffer operations instead,
   * so the view handle stays -1 there.
   */
  createCubeTextureViewAsRenderTarget(faceIdx: Index, mipLevel: Index): void {
    this._textureViewAsRenderTargetResourceUid =
      this.__engine.cgApiResourceRepository.createCubeTextureViewAsRenderTarget(
        this._textureResourceUid,
        faceIdx,
        mipLevel
      );
  }

  /**
   * Gets the number of mip levels in this cube texture.
   *
   * @returns The total number of mip levels, including the base level
   */
  get mipmapLevelNumber() {
    return this.__mipLevelCount;
  }

  /**
   * Marks the texture as ready for use.
   * This method sets the internal ready state flag to indicate that
   * the texture has been properly initialized and can be used for rendering.
   *
   * @remarks
   * This is typically called internally after successful texture creation
   * and resource allocation.
   */
  setIsTextureReady() {
    this.__isTextureReady = true;
  }
}
