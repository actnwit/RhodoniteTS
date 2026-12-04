import type { Index, Size } from '../../types/CommonTypes';
import { CGAPIResourceRepository } from '../renderer/CGAPIResourceRepository';
import type { FrameBuffer } from '../renderer/FrameBuffer';
import { AbstractTexture } from './AbstractTexture';
import type { IRenderable } from './IRenderable';

/**
 * Base class for textures that can be used as render targets for off-screen rendering.
 *
 * It holds what the 2D, 2D array and cube render target textures share: the frame buffer association,
 * destroying the 3D API resources and recreating them on resize, and the empty cube face view.
 * Reading the rendered image back to the CPU, which only the 2D render target textures support, is in
 * AbstractReadableRenderTargetTexture.
 *
 * @abstract
 * @extends AbstractTexture
 */
export abstract class AbstractRenderTargetTexture extends AbstractTexture implements IRenderable {
  protected __fbo?: FrameBuffer;

  /**
   * Sets the framebuffer object associated with this render target texture.
   *
   * @param fbo - The FrameBuffer object to associate with this texture
   */
  set _fbo(fbo: FrameBuffer) {
    this.__fbo = fbo;
  }

  /**
   * Gets the framebuffer object associated with this render target texture.
   *
   * @returns The associated FrameBuffer object, or undefined if not set
   */
  get fbo() {
    return this.__fbo;
  }

  /**
   * Creates the underlying 3D API resources of the texture.
   * Called when the texture is created and when it is resized.
   *
   * @private
   */
  protected abstract __createRenderTargetTexture(): void;

  /**
   * Resizes the render target texture to the specified dimensions.
   * This operation destroys the existing resources and creates new ones.
   *
   * @param width - New width in pixels
   * @param height - New height in pixels
   */
  resize(width: Size, height: Size) {
    this.destroy3DAPIResources();
    this.__width = width;
    this.__height = height;
    this.__createRenderTargetTexture();
  }

  /**
   * Destroys all 3D API resources associated with this render target texture.
   * This method should be called when the texture is no longer needed to free GPU memory.
   *
   * @returns True if the resources were successfully destroyed
   */
  destroy3DAPIResources() {
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    cgApiResourceRepository.deleteTexture(this._textureResourceUid);
    this._textureResourceUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;

    return true;
  }

  /**
   * Creates a cube texture view as a render target for the specified face and mip level.
   * Only a cube render target has faces to view, so this is a no-op for the other textures.
   *
   * @param _faceIdx - Index of the cube face (0-5)
   * @param _mipLevel - Mip level to create the view for
   */
  createCubeTextureViewAsRenderTarget(_faceIdx: Index, _mipLevel: Index): void {}
}
