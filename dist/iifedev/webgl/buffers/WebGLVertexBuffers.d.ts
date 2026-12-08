import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Accessor } from '../../foundation/memory/Accessor';
import { type VertexHandles } from '../../foundation/renderer/CGAPIResourceRepository';
import type { TypedArray, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { MultiDrawGroup } from '../draw/MultiDraw';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
/**
 * What `WebGLVertexBuffers` needs from the resource repository that owns it.
 */
export interface WebGLVertexBufferResources {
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
 * Creates, updates and deletes the vertex buffers, index buffers and vertex array objects of the WebGL2 backend, and
 * sets up the vertex attributes of a vertex array object.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGLVertexBuffers {
    private __resources;
    constructor(resources: WebGLVertexBufferResources);
    /** The current context wrapper; throws when no context has been added. */
    private get __glw();
    private __registerResource;
    private getWebGLResource;
    /**
     * Creates a buffer object for `target` with STATIC_DRAW data and registers it.
     *
     * The vertex array is unbound first, so that binding an ELEMENT_ARRAY_BUFFER does not change the VAO bound by
     * the caller.
     */
    private __createBuffer;
    /**
     * Overwrites the beginning of a registered buffer object with `data`.
     *
     * @param unbindVertexArray - Whether to unbind the vertex array first. An ELEMENT_ARRAY_BUFFER binding is part of
     *   the VAO state, so updating an index buffer must unbind it; an ARRAY_BUFFER binding is not.
     */
    private __updateBuffer;
    /** Deletes a registered buffer object and forgets its handle. */
    private __deleteBuffer;
    /**
     * Creates an index buffer from the provided accessor data.
     *
     * @param accessor - The accessor containing index data
     * @returns The handle of the created index buffer
     * @throws Error if no WebGL context is available
     */
    createIndexBuffer(accessor: Accessor): number;
    /**
     * Updates an existing index buffer with new data from the accessor.
     *
     * @param accessor - The accessor containing new index data
     * @param resourceHandle - The handle of the index buffer to update
     * @throws Error if no WebGL context is available or IBO not found
     */
    updateIndexBuffer(accessor: Accessor, resourceHandle: number): void;
    /**
     * Creates a vertex buffer from the provided accessor data.
     *
     * @param accessor - The accessor containing vertex data
     * @returns The handle of the created vertex buffer
     * @throws Error if no WebGL context is available
     */
    createVertexBuffer(accessor: Accessor): number;
    /**
     * Creates a vertex buffer directly from a typed array.
     *
     * @param typedArray - The typed array containing vertex data
     * @returns The handle of the created vertex buffer
     * @throws Error if no WebGL context is available
     */
    createVertexBufferFromTypedArray(typedArray: TypedArray): number;
    /**
     * Creates an index buffer directly from a typed array.
     *
     * @param typedArray - The typed array containing index data
     * @returns The handle of the created index buffer
     */
    createIndexBufferFromTypedArray(typedArray: TypedArray): number;
    /**
     * Updates an existing vertex buffer with new data from the accessor.
     *
     * @param accessor - The accessor containing new vertex data
     * @param resourceHandle - The handle of the vertex buffer to update
     * @throws Error if no WebGL context is available or VBO not found
     */
    updateVertexBuffer(accessor: Accessor, resourceHandle: number): void;
    /**
     * Overwrites the beginning of an existing vertex buffer with the given typed array.
     *
     * The vertex array binding is left untouched: the ARRAY_BUFFER binding is not part of the VAO state,
     * so this can be called between draw calls without disturbing the bound VAO.
     *
     * @param resourceHandle - The handle of the vertex buffer to update
     * @param typedArray - The data written from the beginning of the buffer
     * @throws Error if no WebGL context is available or VBO not found
     */
    updateVertexBufferWithTypedArray(resourceHandle: WebGLResourceHandle, typedArray: TypedArray): void;
    /**
     * Creates a new vertex array object (VAO).
     *
     * @returns The handle of the created VAO or undefined if creation failed
     * @throws Error if no WebGL context is available
     */
    createVertexArray(): number | undefined;
    /**
     * Creates vertex buffers and index buffers for a primitive and returns handles for them.
     * This method processes all vertex attributes of the primitive and creates corresponding VBOs.
     *
     * @param primitive - The primitive object containing vertex and index data
     * @returns VertexHandles object containing all created buffer handles and metadata
     */
    createVertexBufferAndIndexBuffer(primitive: Primitive): VertexHandles;
    /**
     * Updates existing vertex buffers and index buffers with new data from a primitive.
     *
     * @param primitive - The primitive object containing updated vertex and index data
     * @param vertexHandles - The handles of the buffers to update
     */
    updateVertexBufferAndIndexBuffer(primitive: Primitive, vertexHandles: VertexHandles): void;
    /**
     * Configures vertex data for rendering by setting up VAO with VBOs and IBO.
     * This method binds vertex arrays, index buffers, and configures vertex attribute pointers.
     *
     * @param handles - Object containing VAO, IBO, and VBO handles
     * @param handles.vaoHandle - Handle to the vertex array object
     * @param handles.iboHandle - Handle to the index buffer object (optional)
     * @param handles.vboHandles - Array of vertex buffer object handles
     * @param primitive - The primitive object containing vertex attribute information
     * @param instanceIDBufferUid - Handle to instance ID buffer for instanced rendering (optional)
     * @throws Error if required buffers are not found
     */
    setVertexDataToPipeline({ vaoHandle, iboHandle, vboHandles, }: {
        vaoHandle: WebGLResourceHandle;
        iboHandle?: WebGLResourceHandle;
        vboHandles: Array<WebGLResourceHandle>;
    }, primitive: Primitive, instanceIDBufferUid?: WebGLResourceHandle): void;
    /**
     * Configures a multi-draw group's VAO with the merged vertex buffers, the merged
     * uint32 index buffer, and the per-vertex instanceBase attribute (divisor 0).
     *
     * @param group - The multi-draw group whose vertexHandles/vertices are already created
     */
    setMultiDrawVertexDataToPipeline(group: MultiDrawGroup, vaoHandle?: WebGLResourceHandle, useMaterialSidAttribute?: boolean): void;
    /**
     * Deletes the index buffer, the vertex buffers and the vertex array object of a primitive.
     *
     * @param vertexHandles - The handles created by createVertexBufferAndIndexBuffer and createVertexArray
     */
    deleteVertexDataResources(vertexHandles: VertexHandles): void;
    /**
     * Deletes a vertex array object and forgets its handle.
     *
     * @param vaoHandle - The handle of the vertex array object
     */
    deleteVertexArray(vaoHandle: WebGLResourceHandle): void;
    /**
     * Deletes a vertex buffer object and forgets its handle.
     *
     * @param vboUid - The handle of the vertex buffer object
     */
    deleteVertexBuffer(vboUid: WebGLResourceHandle): void;
}
