import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { RenderPassPart } from '../../foundation/renderer/RenderPassPart';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
/** The part of a buffer range that a vertex or index buffer binding needs. */
export type BufferRangeBinding = {
    buffer: GPUBuffer;
    offset: number;
    size: number;
};
/**
 * What `WebGpuRenderBundles` needs from the resource repository that owns it.
 */
export interface WebGpuRenderBundleResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Returns the WebGPU object of a resource handle. */
    getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
    /** The depth texture the engine renders the scene into before presenting it. */
    getSystemDepthTexture(): GPUTexture | undefined;
    /** The GPU frustum culling, which owns the allocations of the cached bundles. */
    getGpuCulling(): WebGpuGpuCulling | undefined;
    /** Creates the GPU frustum culling on first use. */
    ensureGpuCulling(): WebGpuGpuCulling;
    /** The render pass encoder that is currently open, if any. */
    getRenderPassEncoder(): GPURenderPassEncoder | undefined;
    /** Opens a render pass encoder for the render pass if none is open (or the open one cannot be merged). */
    ensureRenderPassEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number): void;
    /** Drops the bundles whose recorded state no longer matches (materials, cameras, culling flags, buffers). */
    prepareRenderBundles(engine: Engine): void;
    /** Drops the cached bundles and releases the GPU culling allocations of their draws. */
    clearRenderBundleCache(): void;
}
/**
 * Records, caches and executes the render bundles of the WebGPU backend. A bundle holds the commands of one part of a
 * render pass (see `RenderPassPart`), replayed every frame; the per-command setters skip commands that would set the state already
 * set by the previous draw of the same encoder.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGpuRenderBundles {
    private __resources;
    /** State last recorded into the current render bundle encoder, used to skip redundant commands. */
    private __bundlePipeline?;
    private __bundleBindGroups;
    private __bundleVertexBuffers;
    private __bundleIndexBuffer?;
    private __bundleIndexFormat?;
    private __renderBundleEncoder?;
    /** The attachment state (formats and sample count) of the render bundle encoder. See __toAttachmentStateKey. */
    private __renderBundleEncoderKey?;
    private __renderBundleEncoderOwner?;
    private __renderBundleEncoderDisplayIdx;
    /** The cached render bundles by render pass, display and part. See __toBundleKey. */
    private __renderBundles;
    /** The number of the current frame, to find the cached bundles that are not used anymore. */
    private __frame;
    /** Render bundles waiting to be executed in the open render pass. See __executeRenderBundle(). */
    private __pendingRenderBundles;
    constructor(resources: WebGpuRenderBundleResources);
    private get __webGpuDeviceWrapper();
    private __getResource;
    private __getGpuCulling;
    /** Records the pipeline of the next draw, skipping a pipeline that is already set. */
    setPipeline(pipeline: GPURenderPipeline): void;
    /** Records a bind group of the next draw, skipping a group that is already bound at that index. */
    setBindGroup(index: number, bindGroup: GPUBindGroup): void;
    /** Records a vertex buffer of the next draw, skipping a range that is already bound at that slot. */
    setVertexBuffer(index: number, range: BufferRangeBinding): void;
    /** Records the index buffer of the next draw, skipping a range and format that are already set. */
    setIndexBuffer(range: BufferRangeBinding, format: GPUIndexFormat): void;
    draw(vertexCount: number, instanceCount?: number): void;
    drawIndexed(indexCount: number, instanceCount?: number): void;
    drawIndirect(indirectBuffer: GPUBuffer, indirectOffset: number): void;
    drawIndexedIndirect(indirectBuffer: GPUBuffer, indirectOffset: number): void;
    /**
     * Finishes the render bundle encoder into the open render pass encoder, when it was recorded for it.
     * With `checkOwner` false, any open bundle encoder is finished (external rendering).
     */
    finishIntoPass(renderPassEncoder: GPURenderPassEncoder, owner: RenderPass | undefined, displayIdx: number, checkOwner?: boolean): void;
    /**
     * Ends the render bundle encoder without finishing it (the bundle is dropped).
     */
    clearRenderBundleEncoder(): void;
    /** Notifies the start of a frame. */
    beginFrame(): void;
    /**
     * Drops every cached render bundle. The GPU culling allocations of the dropped bundles are released by
     * the repository (see clearRenderBundleCache).
     */
    clearCache(): void;
    /**
     * Creates a render bundle encoder for efficient rendering.
     * Render bundles allow pre-recording of rendering commands for better performance.
     *
     * @param renderPass - The render pass that will use this render bundle encoder
     */
    private __getRenderBundleDescriptor;
    /** A key of the attachment state of a render bundle descriptor: the color and depth formats and the sample count. */
    private static __toAttachmentStateKey;
    /** The attachment state the render pass has now (it changes when the render pass is retargeted). */
    private __getAttachmentStateKey;
    /**
     * The attachment state of the render bundle encoder being recorded, which the render pipelines recorded into it are
     * created for (so the pipeline cache keys them by it).
     */
    getRenderBundleEncoderAttachmentStateKey(): string | undefined;
    private static __toBundleKey;
    /** Drops a cached render bundle, and the GPU culling allocations of its draws. */
    private __dropRenderBundle;
    /**
     * Drops the cached render bundles that were not used in the last frames.
     */
    private __dropUnusedRenderBundles;
    createRenderBundleEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number): void;
    /**
     * Forgets the state recorded into the render bundle encoder. A new encoder starts without any
     * pipeline, bind group or buffer set.
     */
    private __resetBundleEncoderState;
    /**
     * Executes the batched render bundles in the open render pass.
     */
    executePendingBundles(): void;
    private __clearRenderBundleEncoder;
    /**
     * Caches the result of a recording, or drops the cache when caching is disabled.
     * @param renderBundle - The recorded bundle, or undefined when nothing was drawn
     */
    private __cacheRenderBundle;
    /**
     * Records a part of a render pass into a new render bundle and caches it.
     * @returns The bundle, or undefined when nothing was drawn
     */
    private __recordRenderBundle;
    /**
     * Draws a render pass with its cached render bundles, and records the ones that are missing or whose draws changed.
     *
     * Only the changed part of the render pass is recorded again: the bundles of the other part and of the other render
     * passes stay valid. All the parts are recorded before the first one is executed, because recording can end the open
     * render pass (e.g. to generate mipmaps).
     *
     * @param recordPart - Records the draws of a part and returns whether something was drawn
     * @param executesImmediately - Whether the bundles must be executed now, because the render pass encoder is used for
     *   direct drawing afterwards. Otherwise they are batched until the pass is ended
     * @returns Whether a part was recorded, and whether the render pass draws something
     */
    renderWithRenderBundles(engine: Engine, renderPass: RenderPass, displayIdx: number, recordPart: (part: RenderPassPart) => boolean, executesImmediately: boolean): {
        isRecorded: boolean;
        isDrawn: boolean;
    };
}
