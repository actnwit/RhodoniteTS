import type { Buffer } from '../../foundation/memory/Buffer';
import type { Count, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
/**
 * What `WebGpuStorageBuffers` needs from the resource repository that owns it.
 */
export interface WebGpuStorageBufferResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Registers a WebGPU object and returns its resource handle. */
    registerResource(obj: WebGpuResource): WebGPUResourceHandle;
    /** Returns the WebGPU object of a resource handle. */
    getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
    /** Removes a resource handle from the repository. */
    deleteResource(handle: WebGPUResourceHandle): void;
}
/**
 * Creates and updates the storage buffers of the WebGPU backend (the GPU instance data, the blend shape data)
 * and the uniform buffers of the morph targets and weights.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods and reads the
 * buffers through the getters when it builds the bind groups and render pipelines.
 */
export declare class WebGpuStorageBuffers {
    private __resources;
    private __storageBuffer?;
    private __storageBlendShapeBuffer?;
    private __uniformMorphOffsetsBuffer?;
    private __uniformMorphWeightsBuffer?;
    constructor(resources: WebGpuStorageBufferResources);
    private get __webGpuDeviceWrapper();
    private __registerResource;
    private __getResource;
    private __deleteResource;
    /** The storage buffer of the GPU instance data (bound at group 0, binding 0 of the render pipelines). */
    getStorageBuffer(): GPUBuffer | undefined;
    /** The storage buffer of the blend shape data (bound at group 0). */
    getStorageBlendShapeBuffer(): GPUBuffer | undefined;
    /** The uniform buffer of the morph target offsets (bound at group 0 and read by the vertex deformer). */
    getUniformMorphOffsetsBuffer(): GPUBuffer | undefined;
    /** The uniform buffer of the morph target weights (bound at group 0 and read by the vertex deformer). */
    getUniformMorphWeightsBuffer(): GPUBuffer | undefined;
    /**
     * Creates a storage buffer from a Float32Array and registers it as a WebGPU resource.
     * Storage buffers are used for storing large amounts of data accessible from shaders.
     *
     * @param gpuInstanceDataBuffers - The buffers containing the data to store
     * @returns Handle to the created storage buffer resource
     */
    createStorageBuffer(gpuInstanceDataBuffers: Buffer[]): number;
    /**
     * Updates an existing storage buffer with new data.
     * Only updates the specified number of components to optimize data transfer.
     *
     * @param storageBufferHandle - Handle to the storage buffer to update
     * @param gpuInstanceDataBuffers - New data to write to the buffer
     */
    updateStorageBuffer(storageBufferHandle: WebGPUResourceHandle, gpuInstanceDataBuffers: Buffer[], excludedByteRanges?: readonly [number, number][]): void;
    /**
     * Writes byte ranges of the GPU instance data to the storage buffer.
     *
     * @param storageBufferHandle - Handle to the storage buffer
     * @param gpuInstanceDataBuffers - The GPU instance data buffers (layers)
     * @param byteRanges - The ranges `[start, end)` in the concatenated layers. A range must not span layers.
     */
    updateStorageBufferRanges(storageBufferHandle: WebGPUResourceHandle, gpuInstanceDataBuffers: Buffer[], byteRanges: readonly [number, number][]): void;
    destroyStorageBuffer(storageBufferHandle: WebGPUResourceHandle): void;
    createStorageBlendShapeBuffer(inputArray: Float32Array): number;
    deleteStorageBlendShapeBuffer(storageBufferHandle: WebGPUResourceHandle): void;
    updateStorageBlendShapeBuffer(storageBufferHandle: WebGPUResourceHandle, inputArray: Float32Array, updateComponentSize: Count): void;
    createUniformMorphOffsetsBuffer(sizeInByte: Count): number;
    updateUniformMorphOffsetsBuffer(inputArray: Uint32Array, elementNum: Count): void;
    createUniformMorphWeightsBuffer(sizeInByte: Count): number;
    updateUniformMorphWeightsBuffer(inputArray: Float32Array, elementNum: Count): void;
    deleteUniformBuffer(uniformBufferHandle: WebGPUResourceHandle): void;
}
