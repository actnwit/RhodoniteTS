import { ComponentType } from '../../foundation/definitions/ComponentType';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Accessor } from '../../foundation/memory/Accessor';
import { Is } from '../../foundation/misc/Is';
import type { VertexHandles } from '../../foundation/renderer/CGAPIResourceRepository';
import type { TypedArray, WebGLResourceHandle, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { WebGpuBufferArena, type WebGpuBufferRange } from '../resources/WebGpuBufferArena';

/**
 * Vertex formats that normalize integer data to floats inside the GPU.
 * WebGPU only provides these formats for two or four components.
 */
const normalizedVertexFormats = new Set<string>([
  'unorm8x2',
  'unorm8x4',
  'snorm8x2',
  'snorm8x4',
  'unorm16x2',
  'unorm16x4',
  'snorm16x2',
  'snorm16x4',
]);

/**
 * Returns the WebGPU vertex format for an attribute accessor.
 * An accessor with the normalized flag uses a unorm/snorm format so that the GPU converts
 * its integer data to the [0, 1] / [-1, 1] range before the vertex shader reads it.
 *
 * @param accessor - Accessor of the vertex attribute
 * @returns The vertex format to declare in the pipeline layout
 */
export function getVertexFormat(accessor: Accessor): GPUVertexFormat {
  const componentType = accessor.componentType;
  const compositionType = accessor.compositionType;
  if (accessor.normalized) {
    let prefix = '';
    if (componentType === ComponentType.UnsignedByte) {
      prefix = 'unorm8';
    } else if (componentType === ComponentType.Byte) {
      prefix = 'snorm8';
    } else if (componentType === ComponentType.UnsignedShort) {
      prefix = 'unorm16';
    } else if (componentType === ComponentType.Short) {
      prefix = 'snorm16';
    }
    const normalizedFormat = prefix + compositionType.webgpu;
    if (prefix !== '' && normalizedVertexFormats.has(normalizedFormat)) {
      return normalizedFormat as GPUVertexFormat;
    }
  }
  return (componentType.webgpu + compositionType.webgpu) as GPUVertexFormat;
}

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
export class WebGpuVertexBuffers {
  private __resources: WebGpuVertexBufferResources;
  private __vertexBufferArena?: WebGpuBufferArena;
  private __vertexBufferRanges: Map<WebGPUResourceHandle, WebGpuBufferRange> = new Map();

  constructor(resources: WebGpuVertexBufferResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __getResourceNumber(): WebGPUResourceHandle {
    return this.__resources.getResourceNumber();
  }

  private __clearRenderBundleCache(): void {
    this.__resources.clearRenderBundleCache();
  }

  /**
   * Creates a WebGPU vertex buffer from an accessor containing vertex data.
   * The buffer is created with the appropriate size and the data is uploaded immediately.
   *
   * @param accessor - Accessor containing the vertex data to upload
   * @returns Handle to the created vertex buffer
   */
  public createVertexBuffer(accessor: Accessor): WebGPUResourceHandle {
    return this.__allocateVertexBufferRange(accessor.getUint8Array());
  }

  /**
   * Creates a WebGPU vertex buffer from a typed array.
   * This is a more direct method when you have raw typed array data.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns Handle to the created vertex buffer resource
   */
  createVertexBufferFromTypedArray(typedArray: TypedArray): WebGPUResourceHandle {
    return this.__allocateVertexBufferRange(
      new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength)
    );
  }

  /**
   * Creates a WebGPU index buffer from an accessor containing index data.
   * Automatically converts UnsignedByte indices to UnsignedShort since WebGPU
   * doesn't support 8-bit index buffers.
   *
   * @param accessor - Accessor containing the index data to upload
   * @returns Handle to the created index buffer resource
   */
  public createIndexBuffer(accessor: Accessor): WebGPUResourceHandle {
    return this.__allocateVertexBufferRange(WebGpuVertexBuffers.__getIndexData(accessor));
  }

  /**
   * Returns the index data of an accessor in a format WebGPU accepts.
   * WebGPU does not support 8-bit indices, so they are widened to 16 bits.
   */
  private static __getIndexData(accessor: Accessor): Uint8Array {
    if (accessor.componentType !== ComponentType.UnsignedByte) {
      return accessor.getUint8Array();
    }
    const typedArray = accessor.getTypedArray();
    const uint16Array = new Uint16Array(typedArray.length);
    for (let i = 0; i < typedArray.length; i++) {
      uint16Array[i] = typedArray[i];
    }
    return new Uint8Array(uint16Array.buffer);
  }

  private __getVertexBufferArena(): WebGpuBufferArena {
    if (this.__vertexBufferArena == null) {
      this.__vertexBufferArena = new WebGpuBufferArena(
        this.__webGpuDeviceWrapper!.gpuDevice,
        GPUBufferUsage.VERTEX | GPUBufferUsage.INDEX
      );
    }
    return this.__vertexBufferArena;
  }

  /**
   * Uploads vertex or index data into the shared vertex buffer arena and returns a handle to the range.
   */
  private __allocateVertexBufferRange(data: Uint8Array): WebGPUResourceHandle {
    const range = this.__getVertexBufferArena().allocate(data);
    const handle = this.__getResourceNumber();
    this.__vertexBufferRanges.set(handle, range);
    return handle;
  }

  /**
   * Returns the buffer range of a vertex or index buffer handle.
   * @internal
   */
  _getVertexBufferRange(resourceHandle: WebGPUResourceHandle): WebGpuBufferRange | undefined {
    return this.__vertexBufferRanges.get(resourceHandle);
  }

  private __releaseVertexBufferRange(resourceHandle: WebGPUResourceHandle): boolean {
    const range = this.__vertexBufferRanges.get(resourceHandle);
    if (range == null) {
      return false;
    }
    this.__vertexBufferArena!.release(range);
    this.__vertexBufferRanges.delete(resourceHandle);
    // A released range can be reused for other data right away. Recorded render bundles may still bind
    // it, so drop them; they are re-recorded on the next frame. Releases are rare (meshes or instances
    // being replaced), so this does not affect static scenes.
    this.__clearRenderBundleCache();
    return true;
  }

  /**
   * Updates the data in an existing vertex buffer with new data from an accessor.
   * The data must not be larger than the data the buffer was created with.
   *
   * @param accessor - Accessor containing the new vertex data
   * @param resourceHandle - Handle to the existing vertex buffer to update
   * @throws Error if the vertex buffer is not found
   */
  updateVertexBuffer(accessor: Accessor, resourceHandle: WebGPUResourceHandle) {
    const range = this.__vertexBufferRanges.get(resourceHandle);
    if (Is.not.exist(range)) {
      throw new Error('Not found VBO.');
    }
    this.__vertexBufferArena!.write(range, accessor.getUint8Array());
  }

  /**
   * Updates the data in an existing index buffer with new data from an accessor.
   * Automatically handles conversion of UnsignedByte indices to UnsignedShort if needed.
   *
   * @param accessor - Accessor containing the new index data
   * @param resourceHandle - Handle to the existing index buffer to update
   * @throws Error if the index buffer is not found
   */
  updateIndexBuffer(accessor: Accessor, resourceHandle: WebGPUResourceHandle) {
    const range = this.__vertexBufferRanges.get(resourceHandle);
    if (Is.not.exist(range)) {
      throw new Error('Not found IBO.');
    }
    this.__vertexBufferArena!.write(range, WebGpuVertexBuffers.__getIndexData(accessor));
  }

  /**
   * Deletes a vertex buffer and releases its range of the vertex buffer arena.
   *
   * @param resourceHandle - Handle to the vertex buffer to delete
   * @throws Error if the vertex buffer is not found
   */
  deleteVertexBuffer(resourceHandle: WebGPUResourceHandle) {
    if (!this.__releaseVertexBufferRange(resourceHandle)) {
      throw new Error('Not found VBO.');
    }
  }

  /**
   * Creates vertex and index buffers for a primitive and returns their handles.
   * This method processes all vertex attributes and creates appropriate buffers
   * while tracking which attributes are present.
   *
   * @param primitive - The primitive containing vertex and index data
   * @returns Object containing buffer handles and attribute flags
   */
  createVertexBufferAndIndexBuffer(primitive: Primitive): VertexHandles {
    let iboHandle: WebGPUResourceHandle;
    if (primitive.hasIndices()) {
      iboHandle = this.createIndexBuffer(primitive.indicesAccessor!);
    }

    const attributesFlags: boolean[] = [];
    for (let i = 0; i < VertexAttribute.AttributeTypeNumber; i++) {
      attributesFlags[i] = false;
    }
    const vboHandles: Array<WebGLResourceHandle> = [];
    primitive.attributeAccessors.forEach((accessor: Accessor, i: number) => {
      const vboHandle = this.createVertexBuffer(accessor);
      const slotIdx = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);
      attributesFlags[slotIdx] = true;
      vboHandles.push(vboHandle);
    });

    return {
      vaoHandle: -1,
      iboHandle: iboHandle!,
      vboHandles: vboHandles,
      attributesFlags: attributesFlags,
      setComplete: false,
    };
  }

  /**
   * Updates the vertex and index buffers for a primitive with new data.
   * This method updates all existing buffers with fresh data from the primitive.
   *
   * @param primitive - The primitive containing the updated vertex and index data
   * @param vertexHandles - Object containing the handles to the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive: Primitive, vertexHandles: VertexHandles) {
    if (vertexHandles.iboHandle) {
      this.updateIndexBuffer(primitive.indicesAccessor as Accessor, vertexHandles.iboHandle);
    }

    const attributeAccessors = primitive.attributeAccessors;
    for (let i = 0; i < attributeAccessors.length; i++) {
      this.updateVertexBuffer(attributeAccessors[i], vertexHandles.vboHandles[i]);
    }
  }

  /**
   * Deletes all vertex data resources (vertex and index buffers) associated with vertex handles.
   * This method destroys both vertex buffers and index buffers to free GPU memory.
   *
   * @param vertexHandles - Object containing handles to the vertex data resources to delete
   */
  deleteVertexDataResources(vertexHandles: VertexHandles) {
    if (Is.exist(vertexHandles.iboHandle)) {
      this.__releaseVertexBufferRange(vertexHandles.iboHandle);
    }

    for (const vboHandle of vertexHandles.vboHandles) {
      this.__releaseVertexBufferRange(vboHandle);
    }
  }

  /**
   * Configures vertex data layout for the rendering pipeline.
   * This method sets up vertex buffer layouts including both per-vertex and per-instance data.
   *
   * @param bufferHandles - Object containing vertex array object, index buffer, and vertex buffer handles
   * @param bufferHandles.vboHandles - Array of vertex buffer handles
   * @param primitive - The primitive containing vertex attribute information
   */
  setVertexDataToPipeline(
    {
      vboHandles,
    }: {
      vboHandles: Array<WebGPUResourceHandle>;
    },
    primitive: Primitive
  ) {
    const buffers: GPUVertexBufferLayout[] = [];

    // Vertex Buffer Settings
    /// Each vertex attributes
    const attributes: GPUVertexAttribute[] = [];
    for (let i = 0; i < vboHandles.length; i++) {
      const shaderLocation = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);

      const gpuVertexFormat = getVertexFormat(primitive.attributeAccessors[i]);
      attributes.push({
        shaderLocation,
        offset: primitive.attributeAccessors[i].byteOffsetInBufferView,
        format: gpuVertexFormat,
      });
    }
    buffers[0] = {
      stepMode: 'vertex',
      attributes,
      arrayStride: primitive.attributeAccessors[0].byteStride,
    };

    /// Instance Buffer
    buffers[1] = {
      stepMode: 'instance',
      attributes: [
        {
          shaderLocation: VertexAttribute.Instance.getAttributeSlot(),
          offset: 0,
          format: 'uint32x4',
        },
      ],
      arrayStride: 4 * 4,
    };
  }
}
