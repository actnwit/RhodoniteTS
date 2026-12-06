import type { Buffer } from '../../foundation/memory/Buffer';
import { subtractByteRanges } from '../../foundation/renderer/lightCluster/LightClusterLayout';
import type { Count, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { assertArrayBufferView } from '../helpers/assertArrayBufferView';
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
export class WebGpuStorageBuffers {
  private __resources: WebGpuStorageBufferResources;
  private __storageBuffer?: GPUBuffer;
  private __storageBlendShapeBuffer?: GPUBuffer;
  private __uniformMorphOffsetsBuffer?: GPUBuffer;
  private __uniformMorphWeightsBuffer?: GPUBuffer;

  constructor(resources: WebGpuStorageBufferResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __registerResource(obj: WebGpuResource): WebGPUResourceHandle {
    return this.__resources.registerResource(obj);
  }

  private __getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined {
    return this.__resources.getResource(handle);
  }

  private __deleteResource(handle: WebGPUResourceHandle): void {
    this.__resources.deleteResource(handle);
  }

  /** The storage buffer of the GPU instance data (bound at group 0, binding 0 of the render pipelines). */
  getStorageBuffer(): GPUBuffer | undefined {
    return this.__storageBuffer;
  }

  /** The storage buffer of the blend shape data (bound at group 0). */
  getStorageBlendShapeBuffer(): GPUBuffer | undefined {
    return this.__storageBlendShapeBuffer;
  }

  /** The uniform buffer of the morph target offsets (bound at group 0 and read by the vertex deformer). */
  getUniformMorphOffsetsBuffer(): GPUBuffer | undefined {
    return this.__uniformMorphOffsetsBuffer;
  }

  /** The uniform buffer of the morph target weights (bound at group 0 and read by the vertex deformer). */
  getUniformMorphWeightsBuffer(): GPUBuffer | undefined {
    return this.__uniformMorphWeightsBuffer;
  }

  /**
   * Creates a storage buffer from a Float32Array and registers it as a WebGPU resource.
   * Storage buffers are used for storing large amounts of data accessible from shaders.
   *
   * @param gpuInstanceDataBuffers - The buffers containing the data to store
   * @returns Handle to the created storage buffer resource
   */
  createStorageBuffer(gpuInstanceDataBuffers: Buffer[]) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = gpuDevice.createBuffer({
      size: gpuInstanceDataBuffers.reduce((acc, buffer) => acc + buffer.byteLength, 0),
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    let offset = 0;
    for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
      const buffer = gpuInstanceDataBuffers[i];
      const inputArray = new Float32Array(buffer.getArrayBuffer());
      assertArrayBufferView(inputArray);
      const copySize = i === gpuInstanceDataBuffers.length - 1 ? buffer.takenSizeInByte : buffer.byteLength;
      gpuDevice.queue.writeBuffer(storageBuffer, offset, inputArray, 0, copySize / 4);
      offset += copySize;
    }

    this.__storageBuffer = storageBuffer;

    const storageBufferHandle = this.__registerResource(storageBuffer);

    return storageBufferHandle;
  }

  /**
   * Updates an existing storage buffer with new data.
   * Only updates the specified number of components to optimize data transfer.
   *
   * @param storageBufferHandle - Handle to the storage buffer to update
   * @param gpuInstanceDataBuffers - New data to write to the buffer
   */
  updateStorageBuffer(
    storageBufferHandle: WebGPUResourceHandle,
    gpuInstanceDataBuffers: Buffer[],
    excludedByteRanges: readonly [number, number][] = []
  ) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = this.__getResource(storageBufferHandle) as GPUBuffer;
    let offset = 0;
    for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
      const buffer = gpuInstanceDataBuffers[i];
      const inputArray = new Float32Array(buffer.getArrayBuffer());
      assertArrayBufferView(inputArray);
      const copySize = i === gpuInstanceDataBuffers.length - 1 ? buffer.takenSizeInByte : buffer.byteLength;
      // The excluded ranges (e.g. the light cluster lists) are written separately, so they are skipped here.
      for (const [start, end] of subtractByteRanges(offset, offset + copySize, excludedByteRanges)) {
        gpuDevice.queue.writeBuffer(storageBuffer, start, inputArray, (start - offset) / 4, (end - start) / 4);
      }
      offset += buffer.byteLength;
    }
  }

  /**
   * Writes byte ranges of the GPU instance data to the storage buffer.
   *
   * @param storageBufferHandle - Handle to the storage buffer
   * @param gpuInstanceDataBuffers - The GPU instance data buffers (layers)
   * @param byteRanges - The ranges `[start, end)` in the concatenated layers. A range must not span layers.
   */
  updateStorageBufferRanges(
    storageBufferHandle: WebGPUResourceHandle,
    gpuInstanceDataBuffers: Buffer[],
    byteRanges: readonly [number, number][]
  ) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = this.__getResource(storageBufferHandle) as GPUBuffer;
    for (const [start, end] of byteRanges) {
      let layerStart = 0;
      for (const buffer of gpuInstanceDataBuffers) {
        const layerEnd = layerStart + buffer.byteLength;
        if (start >= layerStart && end <= layerEnd) {
          const inputArray = new Float32Array(buffer.getArrayBuffer());
          gpuDevice.queue.writeBuffer(storageBuffer, start, inputArray, (start - layerStart) / 4, (end - start) / 4);
          break;
        }
        layerStart = layerEnd;
      }
    }
  }

  destroyStorageBuffer(storageBufferHandle: WebGPUResourceHandle) {
    const storageBuffer = this.__getResource(storageBufferHandle) as GPUBuffer;
    if (storageBuffer == null) {
      return;
    }
    storageBuffer.destroy();
    this.__deleteResource(storageBufferHandle);
  }

  createStorageBlendShapeBuffer(inputArray: Float32Array) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = gpuDevice.createBuffer({
      size: inputArray.byteLength,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE,
    });
    assertArrayBufferView(inputArray);
    gpuDevice.queue.writeBuffer(storageBuffer, 0, inputArray);

    this.__storageBlendShapeBuffer = storageBuffer;

    const storageBufferHandle = this.__registerResource(storageBuffer);

    return storageBufferHandle;
  }

  deleteStorageBlendShapeBuffer(storageBufferHandle: WebGPUResourceHandle) {
    const storageBuffer = this.__getResource(storageBufferHandle) as GPUBuffer;
    if (storageBuffer == null) {
      return;
    }
    storageBuffer.destroy();
    this.__deleteResource(storageBufferHandle);
  }

  updateStorageBlendShapeBuffer(
    storageBufferHandle: WebGPUResourceHandle,
    inputArray: Float32Array,
    updateComponentSize: Count
  ) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = this.__getResource(storageBufferHandle) as GPUBuffer;
    assertArrayBufferView(inputArray);
    gpuDevice.queue.writeBuffer(storageBuffer, 0, inputArray, 0, updateComponentSize);
  }

  createUniformMorphOffsetsBuffer(sizeInByte: Count) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const uniformBuffer = gpuDevice.createBuffer({
      size: sizeInByte,
      // STORAGE: also read by the vertex deformation compute shader (WebGpuVertexDeformer).
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM | GPUBufferUsage.STORAGE,
    });

    this.__uniformMorphOffsetsBuffer = uniformBuffer;

    const uniformBufferHandle = this.__registerResource(uniformBuffer);

    return uniformBufferHandle;
  }

  updateUniformMorphOffsetsBuffer(inputArray: Uint32Array, elementNum: Count) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    if (this.__uniformMorphOffsetsBuffer == null) {
      throw new Error('Not found uniform morph buffer.');
    }
    assertArrayBufferView(inputArray);
    gpuDevice.queue.writeBuffer(this.__uniformMorphOffsetsBuffer, 0, inputArray, 0, elementNum);
  }

  createUniformMorphWeightsBuffer(sizeInByte: Count) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const uniformBuffer = gpuDevice.createBuffer({
      size: sizeInByte,
      // STORAGE: also read by the vertex deformation compute shader (WebGpuVertexDeformer).
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM | GPUBufferUsage.STORAGE,
    });

    this.__uniformMorphWeightsBuffer = uniformBuffer;

    const uniformBufferHandle = this.__registerResource(uniformBuffer);

    return uniformBufferHandle;
  }

  updateUniformMorphWeightsBuffer(inputArray: Float32Array, elementNum: Count) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    if (this.__uniformMorphWeightsBuffer == null) {
      throw new Error('Not found uniform morph buffer.');
    }
    assertArrayBufferView(inputArray);
    gpuDevice.queue.writeBuffer(this.__uniformMorphWeightsBuffer, 0, inputArray, 0, elementNum);
  }

  deleteUniformBuffer(uniformBufferHandle: WebGPUResourceHandle) {
    const uniformBuffer = this.__getResource(uniformBufferHandle) as GPUBuffer;
    if (uniformBuffer == null) {
      return;
    }
    uniformBuffer.destroy();
    this.__deleteResource(uniformBufferHandle);
  }
}
