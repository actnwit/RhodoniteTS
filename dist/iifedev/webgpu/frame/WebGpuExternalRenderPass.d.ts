import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGpuRenderBundles } from '../draw/WebGpuRenderBundles';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
/**
 * What `WebGpuExternalRenderPass` needs from the render pass encoders that own it.
 */
export interface WebGpuExternalRenderPassResources {
    /** Returns the WebGPU object of a resource handle. */
    getResource(handle: WebGLResourceHandle): WebGpuResource | undefined;
    /** The render bundles recorded for the render passes. */
    getRenderBundles(): WebGpuRenderBundles;
    /** The command encoder of the frame. */
    getCommandEncoder(): GPUCommandEncoder | undefined;
    /** The canvas texture view of this frame. */
    getContextCurrentTextureView(): GPUTextureView;
    /** Lets the GPU timer measure the render pass while a frame is being measured. */
    addTimestampWrites(renderPassDescriptor: GPURenderPassDescriptor): void;
    /** Ends the open render pass and encodes a pending clear, so commands can be recorded directly. */
    flushRenderPassWork(): void;
    /** The render pass encoder that is currently open, if any. */
    getRenderPassEncoder(): GPURenderPassEncoder | undefined;
    /** Makes the given encoder the open render pass encoder. */
    setRenderPassEncoder(renderPassEncoder: GPURenderPassEncoder | undefined): void;
    /** Ends the open render pass encoder (executing its pending bundles). */
    endRenderPassEncoder(): void;
}
/**
 * The render pass of the Effekseer external renderer: a load-only pass over the current targets that the external
 * renderer draws into on its own command buffer.
 *
 * Owned by `WebGpuRenderPassEncoders`, which exposes these operations through its public methods.
 */
export declare class WebGpuExternalRenderPass {
    private __resources;
    constructor(resources: WebGpuExternalRenderPassResources);
    getEffekseerRenderPassOptions(engine: Engine, renderPass?: RenderPass, displayIdx?: number): {
        colorFormat?: GPUTextureFormat;
        depthFormat?: GPUTextureFormat;
    };
    getOrCreateRenderPassEncoderForEffekseerExternalRendering(engine: Engine, renderPass: RenderPass, displayIdx: number): GPURenderPassEncoder | undefined;
    endRenderPassEncoderForExternalRendering(): void;
}
