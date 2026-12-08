import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
/**
 * What `WebGpuMipmapGenerator` needs from the resource repository that owns it.
 */
export interface WebGpuMipmapGeneratorResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Ends the open render pass and encodes a pending clear, so that passes can be recorded on the encoder. */
    flushRenderPassWork(): void;
    /** The command encoder of the current frame, on which the mipmap passes are recorded. */
    getCommandEncoder(): GPUCommandEncoder | undefined;
}
/**
 * Generates the mip levels of 2D and cube textures with render passes, and caches the pipeline, the per-texture
 * views and the bind groups that it uses.
 *
 * Owned by `WebGpuResourceRepository`, which exposes this through its public methods and calls `forgetTexture`
 * when a texture is deleted.
 */
export declare class WebGpuMipmapGenerator {
    private __resources;
    private __generateMipmapsShaderModule?;
    /** One pipeline per render target format. They share the bind group layout and the pipeline layout. */
    private __generateMipmapsPipelines;
    private __generateMipmapsSampler?;
    private __generateMipmapsBindGroupLayout?;
    private __generateMipmapsPipelineLayout?;
    private __srcTextureViewsForGeneratingMipmaps;
    private __dstTextureViewsForGeneratingMipmaps;
    private __bindGroupsForGeneratingMipmaps;
    constructor(resources: WebGpuMipmapGeneratorResources);
    private get __webGpuDeviceWrapper();
    private get __commandEncoder();
    private __flushRenderPassWork;
    /**
     * Generates mipmaps for a texture using render passes (including CubeMap support).
     * This is an optimized method adapted from WebGPU best practices that uses
     * a custom shader to generate each mipmap level from the previous one.
     *
     * @remarks
     * Adapted from: https://toji.dev/webgpu-best-practices/img-textures#generating-mipmaps
     *
     * The levels and the format are those of the texture itself, so a texture allocated with a single level is left
     * unchanged (as `gl.generateMipmap` does in WebGL), instead of creating views of levels it does not have.
     *
     * @param texture - The GPU texture to generate mipmaps for
     */
    generateMipmaps(texture: GPUTexture): void;
    /**
     * Drops the views and bind groups cached for a texture. Called when the texture is deleted.
     * @param texture - The deleted texture
     */
    forgetTexture(texture: GPUTexture): void;
}
