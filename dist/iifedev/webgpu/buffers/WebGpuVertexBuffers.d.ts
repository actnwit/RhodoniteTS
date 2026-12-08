import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Accessor } from '../../foundation/memory/Accessor';
import type { VertexHandles } from '../../foundation/renderer/CGAPIResourceRepository';
import type { TypedArray, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { type WebGpuBufferRange } from '../resources/WebGpuBufferArena';
/**
 * Returns the WebGPU vertex format for an attribute accessor.
 * An accessor with the normalized flag uses a unorm/snorm format so that the GPU converts
 * its integer data to the [0, 1] / [-1, 1] range before the vertex shader reads it.
 *
 * @param accessor - Accessor of the vertex attribute
 * @returns The vertex format to declare in the pipeline layout
 */
export declare function getVertexFormat(accessor: Accessor): GPUVertexFormat;
/**
 * What `WebGpuVertexBuffers` needs from the resource repository that owns it.
 */
export interface WebGpuVertexBufferResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Returns the next resource handle. */
    getResourceNumber(): WebGPUResourceHandle;
    /** Drops the recorded render bundles, which may still bind a released buffer range. */
    clearRenderBundleCache(): void;
}
/**
 * Creates and updates the vertex and index buffers of the WebGPU backend. The data is sub-allocated
 * from a few large GPU buffers by `WebGpuBufferArena`.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGpuVertexBuffers {
    private __resources;
    private __vertexBufferArena?;
    private __vertexBufferRanges;
    constructor(resources: WebGpuVertexBufferResources);
    private get __webGpuDeviceWrapper();
    private __getResourceNumber;
    private __clearRenderBundleCache;
    /**
     * Creates a WebGPU vertex buffer from an accessor containing vertex data.
     * The buffer is created with the appropriate size and the data is uploaded immediately.
     *
     * @param accessor - Accessor containing the vertex data to upload
     * @returns Handle to the created vertex buffer
     */
    createVertexBuffer(accessor: Accessor): WebGPUResourceHandle;
    /**
     * Creates a WebGPU vertex buffer from a typed array.
     * This is a more direct method when you have raw typed array data.
     *
     * @param typedArray - The typed array containing vertex data
     * @returns Handle to the created vertex buffer resource
     */
    createVertexBufferFromTypedArray(typedArray: TypedArray): WebGPUResourceHandle;
    /**
     * Creates a WebGPU index buffer from an accessor containing index data.
     * Automatically converts UnsignedByte indices to UnsignedShort since WebGPU
     * doesn't support 8-bit index buffers.
     *
     * @param accessor - Accessor containing the index data to upload
     * @returns Handle to the created index buffer resource
     */
    createIndexBuffer(accessor: Accessor): WebGPUResourceHandle;
    /**
     * Returns the index data of an accessor in a format WebGPU accepts.
     * WebGPU does not support 8-bit indices, so they are widened to 16 bits.
     */
    private static __getIndexData;
    private __getVertexBufferArena;
    /**
     * Uploads vertex or index data into the shared vertex buffer arena and returns a handle to the range.
     */
    private __allocateVertexBufferRange;
    /**
     * Returns the buffer range of a vertex or index buffer handle.
     * @internal
     */
    _getVertexBufferRange(resourceHandle: WebGPUResourceHandle): WebGpuBufferRange | undefined;
    private __releaseVertexBufferRange;
    /**
     * Updates the data in an existing vertex buffer with new data from an accessor.
     * The data must not be larger than the data the buffer was created with.
     *
     * @param accessor - Accessor containing the new vertex data
     * @param resourceHandle - Handle to the existing vertex buffer to update
     * @throws Error if the vertex buffer is not found
     */
    updateVertexBuffer(accessor: Accessor, resourceHandle: WebGPUResourceHandle): void;
    /**
     * Updates the data in an existing index buffer with new data from an accessor.
     * Automatically handles conversion of UnsignedByte indices to UnsignedShort if needed.
     *
     * @param accessor - Accessor containing the new index data
     * @param resourceHandle - Handle to the existing index buffer to update
     * @throws Error if the index buffer is not found
     */
    updateIndexBuffer(accessor: Accessor, resourceHandle: WebGPUResourceHandle): void;
    /**
     * Deletes a vertex buffer and releases its range of the vertex buffer arena.
     *
     * @param resourceHandle - Handle to the vertex buffer to delete
     * @throws Error if the vertex buffer is not found
     */
    deleteVertexBuffer(resourceHandle: WebGPUResourceHandle): void;
    /**
     * Creates vertex and index buffers for a primitive and returns their handles.
     * This method processes all vertex attributes and creates appropriate buffers
     * while tracking which attributes are present.
     *
     * @param primitive - The primitive containing vertex and index data
     * @returns Object containing buffer handles and attribute flags
     */
    createVertexBufferAndIndexBuffer(primitive: Primitive): VertexHandles;
    /**
     * Updates the vertex and index buffers for a primitive with new data.
     * This method updates all existing buffers with fresh data from the primitive.
     *
     * @param primitive - The primitive containing the updated vertex and index data
     * @param vertexHandles - Object containing the handles to the buffers to update
     */
    updateVertexBufferAndIndexBuffer(primitive: Primitive, vertexHandles: VertexHandles): void;
    /**
     * Deletes all vertex data resources (vertex and index buffers) associated with vertex handles.
     * This method destroys both vertex buffers and index buffers to free GPU memory.
     *
     * @param vertexHandles - Object containing handles to the vertex data resources to delete
     */
    deleteVertexDataResources(vertexHandles: VertexHandles): void;
    /**
     * Configures vertex data layout for the rendering pipeline.
     * This method sets up vertex buffer layouts including both per-vertex and per-instance data.
     *
     * @param bufferHandles - Object containing vertex array object, index buffer, and vertex buffer handles
     * @param bufferHandles.vboHandles - Array of vertex buffer handles
     * @param primitive - The primitive containing vertex attribute information
     */
    setVertexDataToPipeline({ vboHandles, }: {
        vboHandles: Array<WebGPUResourceHandle>;
    }, primitive: Primitive): void;
}
