import { RenderBufferTarget } from '../foundation/definitions/RenderBufferTarget';
import type { TextureParameterEnum } from '../foundation/definitions/TextureParameter';
import { Is } from '../foundation/misc/Is';
import type { FrameBuffer } from '../foundation/renderer/FrameBuffer';
import type { RenderPass } from '../foundation/renderer/RenderPass';
import type { IRenderable } from '../foundation/textures/IRenderable';
import type { RenderBuffer } from '../foundation/textures/RenderBuffer';
import { RenderTargetTexture } from '../foundation/textures/RenderTargetTexture';
import { RenderTargetTexture2DArray } from '../foundation/textures/RenderTargetTexture2DArray';
import type { Count, Index, Size, WebGLResourceHandle } from '../types/CommonTypes';
import type { WebGLContextWrapper } from './WebGLContextWrapper';
import type { WebGLResource } from './WebGLResourceRepository';

/**
 * What `WebGLFramebuffers` needs from the resource repository that owns it.
 */
export interface WebGLFramebufferResources {
  /** The current context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Registers a WebGL object and returns its resource handle. */
  registerResource(obj: WebGLResource): WebGLResourceHandle;
  /** Returns the WebGL object of a resource handle. */
  getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
  /** Forgets a resource handle (the WebGL object is deleted by the caller). */
  deleteWebGLResource(handle: WebGLResourceHandle): void;
}

/**
 * Creates, binds and deletes the framebuffers and renderbuffers of the WebGL2 backend, and attaches textures and
 * renderbuffers to framebuffers.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGLFramebuffers {
  private __resources: WebGLFramebufferResources;

  constructor(resources: WebGLFramebufferResources) {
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

  private __deleteWebGLResource(handle: WebGLResourceHandle): void {
    this.__resources.deleteWebGLResource(handle);
  }

  /**
   * Creates a new framebuffer object for off-screen rendering.
   * Framebuffers are used for render-to-texture operations and post-processing effects.
   *
   * @returns The handle of the created framebuffer object
   */
  createFrameBufferObject() {
    const gl = this.__glw!.getRawContext();
    const fbo = gl.createFramebuffer();
    const resourceHandle = this.__registerResource(fbo!);

    return resourceHandle;
  }

  /**
   * Attaches a color buffer (texture or renderbuffer) to a framebuffer object.
   * This method supports both regular textures and multiview VR textures.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param attachmentIndex - The color attachment index (0-based)
   * @param renderable - The texture or renderbuffer to attach
   */
  attachColorBufferToFrameBufferObject(framebuffer: FrameBuffer, attachmentIndex: Index, renderable: IRenderable) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(framebuffer.framebufferUID)! as WebGLFramebuffer;

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    const renderableWebGLResource = this.getWebGLResource(renderable._textureResourceUid)! as WebGLTexture;
    const attachmentId = this.__glw!.colorAttachment(attachmentIndex);

    if (renderable instanceof RenderTargetTexture2DArray) {
      // It's must be TextureArray for MultiView VR Rendering
      (renderable as RenderTargetTexture2DArray)._fbo = framebuffer;
      if (this.__glw!.webgl2ExtMLTVIEW!.is_multisample) {
        this.__glw!.webgl2ExtMLTVIEW!.framebufferTextureMultisampleMultiviewOVR(
          gl.DRAW_FRAMEBUFFER,
          attachmentId,
          renderableWebGLResource,
          0,
          4, // sample count
          0,
          renderable.arrayLength
        );
      } else {
        this.__glw!.webgl2ExtMLTVIEW!.framebufferTextureMultiviewOVR(
          gl.DRAW_FRAMEBUFFER,
          attachmentId,
          renderableWebGLResource,
          0,
          0,
          renderable.arrayLength
        );
      }
    } else if (renderable instanceof RenderTargetTexture) {
      (renderable as RenderTargetTexture)._fbo = framebuffer;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, attachmentId, gl.TEXTURE_2D, renderableWebGLResource, 0);
    } else {
      // It's must be RenderBuffer
      (renderable as RenderBuffer)._fbo = framebuffer;
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        attachmentId,
        gl.RENDERBUFFER,
        renderableWebGLResource as any as WebGLRenderbuffer
      );
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * Attaches a specific layer of a texture array to a framebuffer object.
   * This method is useful for rendering to individual layers of a texture array.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param attachmentIndex - The color attachment index (0-based)
   * @param renderable - The texture array to attach
   * @param layerIndex - The layer index within the texture array
   * @param mipLevel - The mip level to attach
   */
  attachColorBufferLayerToFrameBufferObject(
    framebuffer: FrameBuffer,
    attachmentIndex: Index,
    renderable: IRenderable,
    layerIndex: Index,
    mipLevel: Index
  ) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(framebuffer.framebufferUID)! as WebGLFramebuffer;

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    const renderableWebGLResource = this.getWebGLResource(renderable._textureResourceUid)! as WebGLTexture;
    const attachmentId = this.__glw!.colorAttachment(attachmentIndex);

    (renderable as RenderTargetTexture)._fbo = framebuffer;
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, attachmentId, renderableWebGLResource, mipLevel, layerIndex);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * Attaches a specific face of a cube texture to a framebuffer object.
   * This method is used for rendering to individual faces of cube maps.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param attachmentIndex - The color attachment index (0-based)
   * @param faceIndex - The cube face index (0-5: +X, -X, +Y, -Y, +Z, -Z)
   * @param mipLevel - The mip level to attach
   * @param renderable - The cube texture to attach
   */
  attachColorBufferCubeToFrameBufferObject(
    framebuffer: FrameBuffer,
    attachmentIndex: Index,
    faceIndex: Index,
    mipLevel: Index,
    renderable: IRenderable
  ) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(framebuffer.framebufferUID)! as WebGLFramebuffer;

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    const renderableWebGLResource = this.getWebGLResource(renderable._textureResourceUid)! as WebGLTexture;
    const attachmentId = this.__glw!.colorAttachment(attachmentIndex);

    (renderable as RenderBuffer)._fbo = framebuffer;
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      attachmentId,
      gl.TEXTURE_CUBE_MAP_POSITIVE_X + faceIndex,
      renderableWebGLResource,
      mipLevel
    );

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * Attaches a depth buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth texture or renderbuffer to attach
   */
  attachDepthBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable) {
    this.__attachDepthOrStencilBufferToFrameBufferObject(framebuffer, renderable, 36096); // gl.DEPTH_ATTACHMENT
  }

  /**
   * Attaches a stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The stencil texture or renderbuffer to attach
   */
  attachStencilBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable) {
    this.__attachDepthOrStencilBufferToFrameBufferObject(framebuffer, renderable, 36128); // gl.STENCIL_ATTACHMENT
  }

  /**
   * Attaches a combined depth-stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth-stencil texture or renderbuffer to attach
   */
  attachDepthStencilBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable) {
    this.__attachDepthOrStencilBufferToFrameBufferObject(framebuffer, renderable, 33306); // gl.DEPTH_STENCIL_ATTACHMENT
  }

  /**
   * Internal method for attaching depth or stencil buffers to framebuffers.
   * This method handles the common logic for depth, stencil, and depth-stencil attachments.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The texture or renderbuffer to attach
   * @param attachmentType - The WebGL attachment type constant
   */
  private __attachDepthOrStencilBufferToFrameBufferObject(
    framebuffer: FrameBuffer,
    renderable: IRenderable,
    attachmentType: number
  ) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(framebuffer.framebufferUID)! as WebGLFramebuffer;

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    const renderableWebGLResource = this.getWebGLResource(renderable._textureResourceUid)! as WebGLTexture;

    if (renderable instanceof RenderTargetTexture2DArray) {
      // It's must be TextureArray for MultiView VR Rendering
      (renderable as RenderTargetTexture2DArray)._fbo = framebuffer;
      if (this.__glw!.webgl2ExtMLTVIEW!.is_multisample) {
        this.__glw!.webgl2ExtMLTVIEW!.framebufferTextureMultisampleMultiviewOVR(
          gl.DRAW_FRAMEBUFFER,
          attachmentType,
          renderableWebGLResource,
          0,
          4, // sample count
          0,
          renderable.arrayLength
        );
      } else {
        this.__glw!.webgl2ExtMLTVIEW!.framebufferTextureMultiviewOVR(
          gl.DRAW_FRAMEBUFFER,
          attachmentType,
          renderableWebGLResource,
          0,
          0,
          renderable.arrayLength
        );
      }
    } else if (renderable instanceof RenderTargetTexture) {
      (renderable as RenderTargetTexture)._fbo = framebuffer;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, attachmentType, gl.TEXTURE_2D, renderableWebGLResource, 0);
    } else {
      // It's must be RenderBuffer
      (renderable as RenderBuffer)._fbo = framebuffer;
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        attachmentType,
        gl.RENDERBUFFER,
        renderableWebGLResource as any as WebGLRenderbuffer
      );
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * create Renderbuffer
   */
  createRenderBuffer(
    width: Size,
    height: Size,
    internalFormat: TextureParameterEnum,
    isMSAA: boolean,
    sampleCountMSAA: Count
  ) {
    const gl = this.__glw!.getRawContext();
    const renderBuffer = gl.createRenderbuffer();
    const resourceHandle = this.__registerResource(renderBuffer!);

    gl.bindRenderbuffer(gl.RENDERBUFFER, renderBuffer);
    if (isMSAA) {
      (gl as WebGL2RenderingContext).renderbufferStorageMultisample(
        gl.RENDERBUFFER,
        sampleCountMSAA,
        (gl as any)[internalFormat.str],
        width,
        height
      );
    } else {
      gl.renderbufferStorage(gl.RENDERBUFFER, (gl as any)[internalFormat.str], width, height);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);

    return resourceHandle;
  }

  /**
   * set drawTargets
   * @param framebuffer
   */
  setDrawTargets(renderPass: RenderPass) {
    const framebuffer = renderPass.getFramebuffer();
    if (framebuffer) {
      const renderBufferTargetEnums = renderPass.getRenderTargetColorAttachments();
      if (Is.exist(renderBufferTargetEnums)) {
        this.__glw!.drawBuffers(renderBufferTargetEnums);
      } else {
        this.__glw!.drawBuffers(framebuffer.colorAttachmentsRenderBufferTargets);
      }
    } else {
      this.__glw!.drawBuffers([RenderBufferTarget.Back]);
    }
  }

  /**
   * bind Framebuffer
   * @param framebuffer
   */
  bindFramebuffer(framebuffer?: FrameBuffer) {
    const gl = this.__glw!.getRawContext();
    if (framebuffer) {
      const fboUid = framebuffer.cgApiResourceUid;
      const fbo = this.getWebGLResource(fboUid) as WebGLFramebuffer;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  deleteFrameBufferObject(frameBufferObjectHandle: WebGLResourceHandle) {
    const fbo = this.getWebGLResource(frameBufferObjectHandle) as WebGLFramebuffer;
    const gl = this.__glw!.getRawContext();
    if (fbo != null) {
      gl.deleteFramebuffer(fbo!);
      this.__deleteWebGLResource(frameBufferObjectHandle);
    }
  }

  deleteRenderBuffer(renderBufferUid: WebGLResourceHandle) {
    const gl = this.__glw!.getRawContext();

    const renderBuffer = this.getWebGLResource(renderBufferUid)! as WebGLRenderbuffer;
    gl.deleteRenderbuffer(renderBuffer);
    this.__deleteWebGLResource(renderBufferUid);
  }

  createMultiviewFramebuffer(
    width: number,
    height: number,
    samples: number
  ): [WebGLResourceHandle, WebGLResourceHandle] {
    if (Is.not.exist(this.__glw!.webgl2ExtMLTVIEW)) {
      return [-1, -1];
    }
    const gl = this.__glw!.getRawContextAsWebGL2();
    const framebuffer = gl.createFramebuffer();
    const framebufferHandle = this.__registerResource(framebuffer!);

    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, framebuffer);

    // color texture / attachment
    const colorTexture = gl.createTexture()!;
    const colorTextureHandle = this.__registerResource(colorTexture);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, colorTexture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, width, height, 2);
    if (!this.__glw!.webgl2ExtMLTVIEW.is_multisample)
      this.__glw!.webgl2ExtMLTVIEW.framebufferTextureMultiviewOVR(
        gl.DRAW_FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        colorTexture!,
        0,
        0,
        2
      );
    else
      this.__glw!.webgl2ExtMLTVIEW.framebufferTextureMultisampleMultiviewOVR(
        gl.DRAW_FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        colorTexture!,
        0,
        samples,
        0,
        2
      );

    // depth texture / attachment
    const depthStencilTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, depthStencilTex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH32F_STENCIL8, width, height, 2);
    if (!this.__glw!.webgl2ExtMLTVIEW.is_multisample)
      this.__glw!.webgl2ExtMLTVIEW.framebufferTextureMultiviewOVR(
        gl.DRAW_FRAMEBUFFER,
        gl.DEPTH_STENCIL_ATTACHMENT,
        depthStencilTex!,
        0,
        0,
        2
      );
    else
      this.__glw!.webgl2ExtMLTVIEW.framebufferTextureMultisampleMultiviewOVR(
        gl.DRAW_FRAMEBUFFER,
        gl.DEPTH_STENCIL_ATTACHMENT,
        depthStencilTex!,
        0,
        samples,
        0,
        2
      );

    return [framebufferHandle, colorTextureHandle];
  }
}
