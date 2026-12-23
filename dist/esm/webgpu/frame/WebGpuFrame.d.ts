import type { WebGpuStorageBuffers } from '../buffers/WebGpuStorageBuffers';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import { WebGpuGpuTimer } from './WebGpuGpuTimer';
import type { WebGpuRenderPassEncoders } from './WebGpuRenderPassEncoders';
/**
 * What `WebGpuFrame` needs from the resource repository that owns it.
 */
export interface WebGpuFrameResources {
    /** The render pass encoders that record the frame. */
    getRenderPassEncoders(): WebGpuRenderPassEncoders;
    /** The GPU frustum culling of the instances, when it was created. */
    getGpuCulling(): WebGpuGpuCulling | undefined;
    /** The storage buffers submitted to the GPU culling. */
    getStorageBuffers(): WebGpuStorageBuffers;
    /** Marks that the GPU culling recreated its buffers, so the bundles must be re-recorded. */
    markGpuCullingResetPending(): void;
    /** Drops the cached render bundles. */
    clearRenderBundleCache(): void;
}
/**
 * Owns the WebGPU device of the frame, its command encoder and queue, the GPU timer and the system depth
 * texture, and submits the recorded commands in flush().
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGpuFrame {
    private __resources;
    private __webGpuDeviceWrapper?;
    private __commandEncoder?;
    private __gpuQueue?;
    private __gpuTimer?;
    private __systemDepthTexture?;
    private __systemDepthTextureView?;
    /**
     * Replaced system depth textures that commands recorded before the replacement (a render pass, a deferred clear)
     * still attach, destroyed after the next submission: a destroyed attachment would make the whole submission fail.
     * A replaced texture that nothing recorded attaches is destroyed at once, so resizes without rendering keep none.
     */
    private __retiredSystemDepthTextures;
    constructor(resources: WebGpuFrameResources);
    /** Sets up the frame device: the command encoder and the queue of the device. */
    addDeviceWrapper(webGpuDeviceWrapper: WebGpuDeviceWrapper): void;
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    getCommandEncoder(): GPUCommandEncoder | undefined;
    getSystemDepthTexture(): GPUTexture | undefined;
    getSystemDepthTextureView(): GPUTextureView | undefined;
    getGpuTimer(): WebGpuGpuTimer | undefined;
    /** Returns the GPU timer, creating it on first use. */
    getOrCreateGpuTimer(): WebGpuGpuTimer;
    /**
     * Recreates the system depth texture with the current canvas dimensions.
     * This is called when the canvas is resized or initialized.
     */
    recreateSystemDepthTexture(): void;
    /**
     * Submits all recorded commands to the GPU queue and resets the command encoder.
     * This method must be called to execute any recorded rendering commands.
     */
    flush(): void;
}
