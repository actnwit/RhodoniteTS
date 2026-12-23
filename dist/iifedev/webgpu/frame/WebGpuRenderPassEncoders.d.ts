import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuRenderBundles } from '../draw/WebGpuRenderBundles';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
import type { WebGpuGpuTimer } from './WebGpuGpuTimer';
/**
 * What `WebGpuRenderPassEncoders` needs from the resource repository that owns it.
 */
export interface WebGpuRenderPassEncoderResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** The command encoder of the frame. */
    getCommandEncoder(): GPUCommandEncoder | undefined;
    /** Returns the WebGPU object of a resource handle. */
    getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
    /** The depth texture view the engine renders the scene into before presenting it. */
    getSystemDepthTextureView(): GPUTextureView | undefined;
    /** The GPU timer that measures the render passes, when a frame is being measured. */
    getGpuTimer(): WebGpuGpuTimer | undefined;
    /** The render bundles recorded for the render passes. */
    getRenderBundles(): WebGpuRenderBundles;
}
/**
 * Begins and ends the render passes of the WebGPU backend, merges the passes that target the same
 * attachments into one encoder, and defers the clears of passes that draw nothing.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGpuRenderPassEncoders {
    private __resources;
    private __externalRenderPass;
    private __renderPassEncoder?;
    private __renderPassEncoderOwner?;
    private __renderPassEncoderDisplayIdx;
    private __renderPassEncoderTargetKind;
    /** The stencil reference set on the open render pass encoder (a new encoder starts with 0). */
    private __stencilReference;
    private __renderPassEncoderTargetViews;
    /** Scratch array swapped with `__renderPassEncoderTargetViews` to avoid per-pass allocations. */
    private __candidateRenderPassTargetViews;
    /**
     * The clear of a render pass that draws nothing, not encoded yet. See clearFrameBuffer().
     * The object is reused to keep the per-frame path free of allocations.
     */
    private __pendingClear;
    /** Whether a render pass recorded since the last submission attaches the current system depth texture. */
    private __isSystemDepthTextureRecorded;
    /** A depth clear of the system depth texture deferred to the next render pass attaching it. See flush(). */
    private __deferredSystemDepthClearValue;
    /** The canvas texture view of this frame, created once and invalidated after the frame is submitted. */
    private __contextCurrentTextureView?;
    private static __textureAsAttachmentViewSupport;
    constructor(resources: WebGpuRenderPassEncoderResources);
    private get __webGpuDeviceWrapper();
    private __getResource;
    private __getGpuTimer;
    /** The render pass encoder that is currently open, if any. */
    getRenderPassEncoder(): GPURenderPassEncoder | undefined;
    /**
     * Defers a depth-only clear of the system depth texture with nothing drawn after it in this frame.
     * The texture is only a render attachment, so its contents can only be observed by later render
     * passes: the clear is deferred to the next render pass that attaches it (see __beginRenderPass).
     */
    deferPendingSystemDepthClearForFlush(): void;
    /** A recreated system depth texture starts empty, so a deferred clear of the old one is dropped. */
    resetDeferredSystemDepthClear(): void;
    /**
     * Whether commands recorded and not submitted yet (render passes, or the pending clear) attach the current system
     * depth texture, which must then stay alive until they are submitted.
     */
    isSystemDepthTextureReferenced(): boolean;
    /** Called after a submission and when the system depth texture is replaced (nothing recorded attaches the new one). */
    resetRecordedSystemDepthTexture(): void;
    /** The canvas texture view of the frame is dropped after the frame is submitted. */
    resetContextTextureView(): void;
    /**
     * Creates a render pass encoder for immediate rendering commands.
     * This encoder is used for recording rendering commands that will be executed immediately.
     *
     * @param engine - The engine instance
     * @param renderPass - The render pass configuration including targets and clear values
     * @param displayIdx - The display index for stereo rendering (0 for left eye, 1 for right eye)
     */
    createRenderPassEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number): void;
    /**
     * Sets the render pass's stencil reference on the open encoder. Render bundles cannot set it: they draw with the
     * reference of the pass encoder when they are executed, so the bundles batched for the previous reference are
     * executed first.
     */
    private __applyStencilReference;
    private static __isSameTargetViews;
    /**
     * Collects the attachment views `__beginRenderPassEncoder` would use for the render pass.
     * Must be kept in sync with the attachment selection in `__beginRenderPassEncoder`.
     *
     * @returns The kind of the target, or `RENDER_PASS_TARGET_KIND_NONE` if the render pass must not be merged.
     */
    private __collectRenderPassTargetViews;
    /**
     * Returns the attachment for the current canvas texture of this frame.
     *
     * When the browser accepts a GPUTexture where a GPUTextureView is expected (the texture's default
     * view is used), the texture itself is returned. This saves a `createView()` call per frame.
     */
    private __getContextCurrentTextureView;
    /**
     * Detects once whether a GPUTexture can be passed as a render pass attachment view.
     * Browsers that do not support it throw a TypeError while converting the descriptor.
     */
    private static __isTextureAsAttachmentViewSupported;
    /**
     * Begins a render pass on the frame's command encoder. A deferred clear of the system depth
     * texture (see flush()) is applied here to the first render pass that attaches it.
     */
    private __beginRenderPass;
    /** Lets the GPU timer measure the render pass while a frame is being measured. */
    private __addTimestampWrites;
    /**
     * Encodes the pending clear (see clearFrameBuffer) as a render pass of its own.
     * Anything recorded in the open render pass happened before the clear, so it is ended first.
     */
    private __encodePendingClear;
    private __resetPendingClear;
    /**
     * Ends the open render pass (if any) and encodes a pending clear, so that commands can be recorded
     * directly on the command encoder (copies, mipmap generation, external rendering, submission).
     */
    flushRenderPassWork(): void;
    /**
     * Ends the open render pass encoder, if any.
     *
     * A pending render bundle encoder is executed into the pass only when it was recorded for the
     * same render pass. Otherwise it belongs to a render pass that is still being recorded (the open
     * encoder is just being kept for merging) and must stay pending.
     */
    private __endRenderPassEncoder;
    /**
     * Begins a new render pass encoder for the render pass. The caller must have ended any open encoder.
     */
    private __beginRenderPassEncoder;
    /** The format of the depth view that __collectRenderPassTargetViews collects for the render pass, if any. */
    private __getTargetDepthFormat;
    /**
     * Whether the depth buffer that a clear of the render pass would attach has a stencil. A framebuffer without a depth
     * attachment has none: the system depth buffer that an MSAA pass attaches then is not its.
     */
    private __hasStencilToClear;
    /**
     * Clears the framebuffer with the specified clear values.
     * This method is executed when the render pass has no entities to render,
     * but still needs to perform clear operations.
     *
     * @param renderPass - The render pass containing clear settings and target framebuffer
     */
    clearFrameBuffer(engine: Engine, renderPass: RenderPass, displayIdx: number): void;
    getEffekseerRenderPassOptions(engine: Engine, renderPass?: RenderPass, displayIdx?: number): {
        colorFormat?: GPUTextureFormat;
        depthFormat?: GPUTextureFormat;
    };
    getOrCreateRenderPassEncoderForEffekseerExternalRendering(engine: Engine, renderPass: RenderPass, displayIdx: number): GPURenderPassEncoder | undefined;
    endRenderPassEncoderForExternalRendering(): void;
}
