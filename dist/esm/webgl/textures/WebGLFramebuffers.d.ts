import type { TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
import type { FrameBuffer } from '../../foundation/renderer/FrameBuffer';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { IRenderable } from '../../foundation/textures/IRenderable';
import type { Count, Index, Size, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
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
export declare class WebGLFramebuffers {
    private __resources;
    /**
     * The framebuffers whose depth attachment has a depth-stencil format, which attached its stencil as well
     * (`attachDepthBufferToFrameBufferObject`).
     */
    private __depthBufferStencils;
    constructor(resources: WebGLFramebufferResources);
    private get __glw();
    /**
     * Creates a new framebuffer object for off-screen rendering.
     * Framebuffers are used for render-to-texture operations and post-processing effects.
     *
     * @returns The handle of the created framebuffer object
     */
    createFrameBufferObject(): number;
    /**
     * Attaches a color buffer (texture or renderbuffer) to a framebuffer object.
     * This method supports both regular textures and multiview VR textures.
     *
     * @param framebuffer - The framebuffer to attach to
     * @param attachmentIndex - The color attachment index (0-based)
     * @param renderable - The texture or renderbuffer to attach
     */
    attachColorBufferToFrameBufferObject(framebuffer: FrameBuffer, attachmentIndex: Index, renderable: IRenderable): void;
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
    attachColorBufferLayerToFrameBufferObject(framebuffer: FrameBuffer, attachmentIndex: Index, renderable: IRenderable, layerIndex: Index, mipLevel: Index): void;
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
    attachColorBufferCubeToFrameBufferObject(framebuffer: FrameBuffer, attachmentIndex: Index, faceIndex: Index, mipLevel: Index, renderable: IRenderable): void;
    /**
     * Attaches a depth buffer to a framebuffer object.
     *
     * @param framebuffer - The framebuffer to attach to
     * @param renderable - The depth texture or renderbuffer to attach
     */
    attachDepthBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable): void;
    /**
     * Detaches whatever is attached to an attachment point of a framebuffer object (nothing happens if it has none).
     *
     * @param framebuffer - The framebuffer
     * @param attachment - The attachment point
     */
    private __detach;
    /**
     * Attaches a stencil buffer to a framebuffer object.
     *
     * @param framebuffer - The framebuffer to attach to
     * @param renderable - The stencil texture or renderbuffer to attach
     */
    attachStencilBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable): void;
    /**
     * Attaches a combined depth-stencil buffer to a framebuffer object.
     *
     * @param framebuffer - The framebuffer to attach to
     * @param renderable - The depth-stencil texture or renderbuffer to attach
     */
    attachDepthStencilBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable): void;
    /**
     * Attaches a whole renderable: every view of a `RenderTargetTexture2DArray` (multiview VR rendering), mip level 0
     * of a `RenderTargetTexture`, or a renderbuffer.
     *
     * @param framebuffer - The framebuffer to attach to
     * @param renderable - The texture or renderbuffer to attach
     * @param attachment - The attachment point (GL_COLOR_ATTACHMENTi, GL_DEPTH_ATTACHMENT, ...)
     */
    private __attachRenderable;
    /**
     * Binds the framebuffer, records it as the framebuffer of the renderable, runs `attach` with the WebGL object of the
     * renderable, and unbinds the framebuffer.
     *
     * @param framebuffer - The framebuffer to attach to
     * @param renderable - The texture or renderbuffer to attach
     * @param attach - Attaches the WebGL object of the renderable to the bound FRAMEBUFFER
     */
    private __attach;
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
    private __attachMultiview;
    /**
     * create Renderbuffer
     */
    createRenderBuffer(width: Size, height: Size, internalFormat: TextureParameterEnum, isMSAA: boolean, sampleCountMSAA: Count): number;
    /**
     * set drawTargets
     * @param framebuffer
     */
    setDrawTargets(renderPass: RenderPass): void;
    /**
     * bind Framebuffer
     * @param framebuffer
     */
    bindFramebuffer(framebuffer?: FrameBuffer): void;
    deleteFrameBufferObject(frameBufferObjectHandle: WebGLResourceHandle): void;
    deleteRenderBuffer(renderBufferUid: WebGLResourceHandle): void;
    /**
     * Deletes the WebGL object of a handle and forgets the handle. Does nothing for a handle that has no object.
     *
     * @param handle - The resource handle
     * @param deleteObject - Deletes the WebGL object
     */
    private __deleteObject;
}
