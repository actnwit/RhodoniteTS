import type { Material } from '../../foundation/materials/core/Material';
import type { Engine } from '../../foundation/system/Engine';
import { CubeTexture } from '../../foundation/textures/CubeTexture';
import { RenderTargetTextureCube } from '../../foundation/textures/RenderTargetTextureCube';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuStorageBuffers } from '../buffers/WebGpuStorageBuffers';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
import type { WebGpuDrawParameters } from './WebGpuDrawParameters';
/** Bind groups and their layouts used by a draw, shared by every draw with the same content. */
export type DrawBindGroups = {
    storage: GPUBindGroup;
    texture: GPUBindGroup;
    sampler: GPUBindGroup;
    pipelineLayout: GPUPipelineLayout;
    pipelineLayoutKey: string;
};
/**
 * What `WebGpuBindGroups` needs from the resource repository that owns it.
 */
export interface WebGpuBindGroupResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Returns the WebGPU object of a resource handle. */
    getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
    /** The GPU culling compute pass, whose deformed vertex buffer is bound at group 0 while it runs. */
    getGpuCulling(): WebGpuGpuCulling | undefined;
    /** The storage and morph buffers bound at group 0. */
    getStorageBuffers(): WebGpuStorageBuffers;
    /** The draw parameters bind group layout used by the pipeline layouts. */
    getDrawParameters(): WebGpuDrawParameters;
    /** Drops the recorded render bundles, which bind bind groups that may have been replaced. */
    clearRenderBundleCache(): void;
}
/**
 * Builds the bind groups of a draw: the storage buffers (group 0), the textures (group 1), the samplers
 * (group 2) and, with their layouts, the pipeline layout of the draw.
 *
 * Bind groups and pipelines are cached independently of each other:
 * - Bind group layouts and pipeline layouts are keyed by their descriptors, so every pipeline and bind group
 *   with the same layout shares one object.
 * - Bind groups are keyed by their layout and the resources they bind, so draws binding the same resources
 *   share one bind group regardless of the pipeline, material or render pass. Sharing lets draw() skip a
 *   setBindGroup() that would rebind the same group, which is otherwise replayed by the browser's GPU process
 *   for every draw of a render bundle on every frame.
 *
 * Owned by `WebGpuResourceRepository`, which exposes getDrawBindGroups through its public methods.
 */
export declare class WebGpuBindGroups {
    private __resources;
    /** Group 0: the storage buffer, the blend shape buffer and the morph uniform buffers. */
    private __bindGroupStorageBuffer?;
    private __bindGroupLayoutStorageBuffer?;
    private __bindGroupLayoutKeyStorageBuffer;
    /** The buffers bound by `__bindGroupStorageBuffer`, used to detect when it must be recreated. */
    private __storageBindGroupBuffers;
    /** Bound to the blend shape slot of group 0 when there is no blend shape buffer. */
    private __dummyBlendShapeBuffer?;
    /** Bound at group 0, binding 4 while the GPU culling (and its deformed vertex buffer) does not exist. */
    private __dummyDeformedVerticesBuffer?;
    private __bindGroupLayoutCache;
    private __pipelineLayoutCache;
    /** Group 1 (textures), keyed by layout and bound texture views. */
    private __textureBindGroupCache;
    /** Group 2 (samplers), keyed by layout and bound samplers. */
    private __samplerBindGroupCache;
    /** Views created for dummy textures when a texture has no view yet, by texture and dimension. */
    private __dummyTextureViews;
    /** Identifiers of GPU objects used to build cache keys. */
    private __gpuObjectIds;
    private __gpuObjectIdCount;
    private __textureSamplerBindings;
    private __drawBindGroups;
    constructor(resources: WebGpuBindGroupResources);
    private get __webGpuDeviceWrapper();
    private __getResource;
    private get __storageBuffers();
    private get __drawParameters();
    private __clearRenderBundleCache;
    /**
     * Clears the bind groups cached for the deleted textures and the group 0 bind group.
     */
    clearCache(): void;
    /**
     * Whether the group 0 bind group binds other buffers than the current storage and morph buffers
     * (for example after WebGpuStorageBuffers replaced one of them).
     */
    isStorageBindGroupStale(): boolean;
    /**
     * Returns a stable identifier of a GPU object for cache keys.
     */
    private __getGpuObjectId;
    /**
     * Returns the bind group layout for the given descriptor, shared by every bind group and pipeline
     * layout with the same descriptor.
     */
    private __getOrCreateBindGroupLayout;
    /**
     * Returns the view of a dummy texture with the given dimension. The view is created once per texture.
     */
    private __getDummyTextureView;
    /**
     * The buffer bound at group 0, binding 4: the vertices deformed by the GPU culling, or a dummy buffer without it.
     */
    private __getDeformedVerticesBuffer;
    /**
     * Returns the group 0 bind group (storage buffer, blend shape buffer, morph uniform buffers, deformed vertices).
     * It is recreated only when one of those buffers is replaced.
     */
    private __getStorageBindGroup;
    /**
     * Appends a texture binding to `__textureSamplerBindings` and binds its sampler at its sampler binding, unless
     * another texture sharing the binding bound one already (they sample identically).
     */
    private __pushTextureSamplerBinding;
    /**
     * Collects the textures and samplers bound by a material into `__textureSamplerBindings`.
     * The IBL cube maps come from the environment of the render pass, not from the material.
     */
    private __collectTextureSamplerBindings;
    /**
     * Returns the bind groups and the pipeline layout for drawing with a material.
     *
     * The texture (group 1) and sampler (group 2) bind groups are looked up by the resources they bind,
     * so materials binding the same textures and samplers share them. They do not depend on the render
     * pipeline, so a pipeline can be recreated without recreating bind groups and vice versa.
     */
    getDrawBindGroups(engine: Engine, material: Material, diffuseCubeMap?: CubeTexture | RenderTargetTextureCube, specularCubeMap?: CubeTexture | RenderTargetTextureCube, sheenCubeMap?: CubeTexture | RenderTargetTextureCube): DrawBindGroups;
    private __getTextureBindGroupLayout;
    private __getSamplerBindGroupLayout;
}
