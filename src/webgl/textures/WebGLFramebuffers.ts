import { RenderBufferTarget } from '../../foundation/definitions/RenderBufferTarget';
import { TextureFormat } from '../../foundation/definitions/TextureFormat';
import type { TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
import { Is } from '../../foundation/misc/Is';
import type { FrameBuffer } from '../../foundation/renderer/FrameBuffer';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { IRenderable } from '../../foundation/textures/IRenderable';
import { RenderTargetTexture } from '../../foundation/textures/RenderTargetTexture';
import { RenderTargetTexture2DArray } from '../../foundation/textures/RenderTargetTexture2DArray';
import type { Count, Index, Size, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';

/** GL_DEPTH_ATTACHMENT */
const DEPTH_ATTACHMENT = 0x8d00;
/** GL_STENCIL_ATTACHMENT */
const STENCIL_ATTACHMENT = 0x8d20;
/** GL_DEPTH_STENCIL_ATTACHMENT */
const DEPTH_STENCIL_ATTACHMENT = 0x821a;
/** The sample count of a multisampled multiview attachment of a `RenderTargetTexture2DArray`. */
const MULTIVIEW_RENDER_TARGET_SAMPLE_COUNT = 4;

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
  /**
   * The framebuffers whose depth attachment has a depth-stencil format, which attached its stencil as well
   * (`attachDepthBufferToFrameBufferObject`).
   */
  private __depthBufferStencils = new WeakSet<FrameBuffer>();

  constructor(resources: WebGLFramebufferResources) {
    this.__resources = resources;
  }

  private get __glw(): WebGLContextWrapper {
    const glw = this.__resources.getContextWrapper();
    if (glw == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }
    return glw;
  }

  /**
   * Creates a new framebuffer object for off-screen rendering.
   * Framebuffers are used for render-to-texture operations and post-processing effects.
   *
   * @returns The handle of the created framebuffer object
   */
  createFrameBufferObject() {
    const gl = this.__glw.getRawContext();
    const fbo = gl.createFramebuffer();
    return this.__resources.registerResource(fbo!);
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
    this.__attachRenderable(framebuffer, renderable, this.__glw.colorAttachment(attachmentIndex));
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
    const attachment = this.__glw.colorAttachment(attachmentIndex);
    this.__attach(framebuffer, renderable, (gl, texture) => {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, attachment, texture as WebGLTexture, mipLevel, layerIndex);
    });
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
    const attachment = this.__glw.colorAttachment(attachmentIndex);
    this.__attach(framebuffer, renderable, (gl, texture) => {
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        attachment,
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + faceIndex,
        texture as WebGLTexture,
        mipLevel
      );
    });
  }

  /**
   * Attaches a depth buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth texture or renderbuffer to attach
   */
  attachDepthBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable) {
    // A depth buffer with a stencil format is attached with its stencil, as WebGPU uses it (materials'
    // renderState.stencil).
    const format = renderable._internalFormat;
    const isDepthStencil = format === TextureFormat.Depth24Stencil8 || format === TextureFormat.Depth32FStencil8;
    this.__attachRenderable(framebuffer, renderable, isDepthStencil ? DEPTH_STENCIL_ATTACHMENT : DEPTH_ATTACHMENT);
    if (isDepthStencil) {
      this.__depthBufferStencils.add(framebuffer);
    } else if (this.__depthBufferStencils.delete(framebuffer)) {
      // The depth buffer set before attached its stencil too, which a depth-only one does not replace.
      this.__detach(framebuffer, STENCIL_ATTACHMENT);
    }
  }

  /**
   * Detaches whatever is attached to an attachment point of a framebuffer object (nothing happens if it has none).
   *
   * @param framebuffer - The framebuffer
   * @param attachment - The attachment point
   */
  private __detach(framebuffer: FrameBuffer, attachment: number) {
    const gl = this.__glw.getRawContextAsWebGL2();
    const fbo = this.__resources.getWebGLResource(framebuffer.framebufferUID) as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * Attaches a stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The stencil texture or renderbuffer to attach
   */
  attachStencilBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable) {
    // The stencil is now the stencil attachment's, which a later depth buffer must not detach.
    this.__depthBufferStencils.delete(framebuffer);
    this.__attachRenderable(framebuffer, renderable, STENCIL_ATTACHMENT);
  }

  /**
   * Attaches a combined depth-stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth-stencil texture or renderbuffer to attach
   */
  attachDepthStencilBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable) {
    this.__depthBufferStencils.delete(framebuffer);
    this.__attachRenderable(framebuffer, renderable, DEPTH_STENCIL_ATTACHMENT);
  }

  /**
   * Attaches a whole renderable: every view of a `RenderTargetTexture2DArray` (multiview VR rendering), mip level 0
   * of a `RenderTargetTexture`, or a renderbuffer.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The texture or renderbuffer to attach
   * @param attachment - The attachment point (GL_COLOR_ATTACHMENTi, GL_DEPTH_ATTACHMENT, ...)
   */
  private __attachRenderable(framebuffer: FrameBuffer, renderable: IRenderable, attachment: number) {
    this.__attach(framebuffer, renderable, (gl, resource) => {
      if (renderable instanceof RenderTargetTexture2DArray) {
        this.__attachMultiview(
          gl,
          attachment,
          resource as WebGLTexture,
          renderable.arrayLength,
          MULTIVIEW_RENDER_TARGET_SAMPLE_COUNT
        );
      } else if (renderable instanceof RenderTargetTexture) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, resource as WebGLTexture, 0);
      } else {
        // It must be a RenderBuffer.
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, resource as WebGLRenderbuffer);
      }
    });
  }

  /**
   * Binds the framebuffer, records it as the framebuffer of the renderable, runs `attach` with the WebGL object of the
   * renderable, and unbinds the framebuffer.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The texture or renderbuffer to attach
   * @param attach - Attaches the WebGL object of the renderable to the bound FRAMEBUFFER
   */
  private __attach(
    framebuffer: FrameBuffer,
    renderable: IRenderable,
    attach: (gl: WebGL2RenderingContext, resource: WebGLResource) => void
  ) {
    const gl = this.__glw.getRawContextAsWebGL2();
    const fbo = this.__resources.getWebGLResource(framebuffer.framebufferUID) as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    // RenderTargetTexture, RenderTargetTexture2DArray, RenderTargetTextureCube and RenderBuffer have a _fbo setter.
    (renderable as IRenderable & { _fbo: FrameBuffer })._fbo = framebuffer;
    attach(gl, this.__resources.getWebGLResource(renderable._textureResourceUid)!);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * Attaches the layers of a texture array as the views of the bound DRAW_FRAMEBUFFER (OVR_multiview2), multisampled
   * when the extension is OCULUS_multiview.
   *
   * @param gl - The context
   * @param attachment - The attachment point
   * @param texture - The texture array
   * @param numViews - The number of views, starting at layer 0
   * @param samples - The sample count, used when the extension is multisampled
   */
  private __attachMultiview(
    gl: WebGL2RenderingContext,
    attachment: number,
    texture: WebGLTexture,
    numViews: number,
    samples: number
  ) {
    const multiview = this.__glw.webgl2ExtMLTVIEW!;
    if (multiview.is_multisample) {
      multiview.framebufferTextureMultisampleMultiviewOVR(
        gl.DRAW_FRAMEBUFFER,
        attachment,
        texture,
        0,
        samples,
        0,
        numViews
      );
    } else {
      multiview.framebufferTextureMultiviewOVR(gl.DRAW_FRAMEBUFFER, attachment, texture, 0, 0, numViews);
    }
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
    const gl = this.__glw.getRawContextAsWebGL2();
    const renderBuffer = gl.createRenderbuffer();
    const resourceHandle = this.__resources.registerResource(renderBuffer!);
    const format = (gl as unknown as Record<string, number>)[internalFormat.str];

    gl.bindRenderbuffer(gl.RENDERBUFFER, renderBuffer);
    if (isMSAA) {
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, sampleCountMSAA, format, width, height);
    } else {
      gl.renderbufferStorage(gl.RENDERBUFFER, format, width, height);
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
        this.__glw.drawBuffers(renderBufferTargetEnums);
      } else {
        this.__glw.drawBuffers(framebuffer.colorAttachmentsRenderBufferTargets);
      }
    } else {
      this.__glw.drawBuffers([RenderBufferTarget.Back]);
    }
  }

  /**
   * bind Framebuffer
   * @param framebuffer
   */
  bindFramebuffer(framebuffer?: FrameBuffer) {
    const gl = this.__glw.getRawContext();
    const fbo = framebuffer
      ? (this.__resources.getWebGLResource(framebuffer.framebufferUID) as WebGLFramebuffer)
      : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  }

  deleteFrameBufferObject(frameBufferObjectHandle: WebGLResourceHandle) {
    this.__deleteObject(frameBufferObjectHandle, (gl, fbo) => gl.deleteFramebuffer(fbo as WebGLFramebuffer));
  }

  deleteRenderBuffer(renderBufferUid: WebGLResourceHandle) {
    this.__deleteObject(renderBufferUid, (gl, renderBuffer) =>
      gl.deleteRenderbuffer(renderBuffer as WebGLRenderbuffer)
    );
  }

  /**
   * Deletes the WebGL object of a handle and forgets the handle. Does nothing for a handle that has no object.
   *
   * @param handle - The resource handle
   * @param deleteObject - Deletes the WebGL object
   */
  private __deleteObject(
    handle: WebGLResourceHandle,
    deleteObject: (gl: WebGL2RenderingContext, obj: WebGLResource) => void
  ) {
    const obj = this.__resources.getWebGLResource(handle);
    if (obj == null) {
      return;
    }
    deleteObject(this.__glw.getRawContextAsWebGL2(), obj);
    this.__resources.deleteWebGLResource(handle);
  }
}
