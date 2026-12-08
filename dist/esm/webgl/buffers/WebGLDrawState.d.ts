import { Vector4 } from '../../foundation/math/Vector4';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle, Index, Size, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
/**
 * What `WebGLDrawState` needs from the resource repository that owns it.
 */
export interface WebGLDrawStateResources {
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
 * Sets the WebGL draw state: the viewport, the scissor rectangle, the clear values and the depth test, resizes
 * the canvas, creates the transform feedback objects and caches the canvas context attributes.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGLDrawState {
    private __resources;
    private __canvasContextAttributes?;
    private __canvasContextAttributesOwner?;
    constructor(resources: WebGLDrawStateResources);
    private get __glw();
    private __registerResource;
    private getWebGLResource;
    createTransformFeedback(): number;
    deleteTransformFeedback(transformFeedbackUid: WebGLResourceHandle): void;
    setViewport(engine: Engine, viewport?: Vector4): void;
    /**
     * Applies the scissor rectangle of a render pass (a culling hint for the draw).
     *
     * The rectangle uses a top-left origin; WebGL's scissor origin is the bottom-left,
     * so the y coordinate is flipped against the render target height.
     *
     * @param renderPass - The pass whose scissor rectangle is applied, or undefined
     * to render the whole target
     */
    setScissorRect(renderPass?: RenderPass): void;
    clearFrameBuffer(engine: Engine, renderPass: RenderPass, _?: number): void;
    /**
     * Whether the canvas (default framebuffer) has a depth / stencil buffer. Cached because
     * getContextAttributes() allocates a new object on every call. While the context is lost the
     * attributes are unknown, so both are reported as present and nothing is skipped.
     */
    private __getCanvasContextAttributes;
    resizeCanvas(width: Size, height: Size): void;
    switchDepthTest(flag: boolean): void;
    /**
     * Binds a 2D texture to the specified texture slot.
     *
     * @param textureSlotIndex - The texture slot index to bind to
     * @param textureUid - The handle of the texture to bind
     */
    bindTexture2D(textureSlotIndex: Index, textureUid: CGAPIResourceHandle): void;
    /**
     * Binds a texture sampler to the specified texture slot.
     *
     * @param textureSlotIndex - The texture slot index to bind to
     * @param samplerUid - The handle of the sampler to bind, or -1 to unbind
     */
    bindTextureSampler(textureSlotIndex: Index, samplerUid: CGAPIResourceHandle): void;
    /**
     * Binds a cube texture to the specified texture slot.
     *
     * @param textureSlotIndex - The texture slot index to bind to
     * @param textureUid - The handle of the cube texture to bind
     */
    bindTextureCube(textureSlotIndex: Index, textureUid: CGAPIResourceHandle): void;
    /**
     * Binds a 2D texture array to the specified texture slot.
     *
     * @param textureSlotIndex - The texture slot index to bind to
     * @param textureUid - The handle of the 2D texture array to bind
     */
    bindTexture2DArray(textureSlotIndex: Index, textureUid: CGAPIResourceHandle): void;
}
