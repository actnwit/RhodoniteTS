import type { Byte, Count, Index } from '../../types/CommonTypes';
import { BufferUse, type BufferUseEnum } from '../definitions/BufferUse';
import { Buffer } from '../memory/Buffer';
import { DataUtil } from '../misc/DataUtil';
import { MiscUtil } from '../misc/MiscUtil';
import type { Engine } from '../system/Engine';

/**
 * MemoryManager is a singleton class that manages the memory allocation and buffers for the Rhodonite library.
 * It handles different types of buffers including CPU generic data, GPU instance data, and GPU vertex data.
 */

type IndexOfBufferLayer = Index;
export class MemoryManager {
  private __engine: Engine;
  private __buffers: Map<BufferUseEnum, Map<IndexOfBufferLayer, Buffer>> = new Map();
  private __countOfTheBufferUsageMap: Map<BufferUseEnum, Count> = new Map();
  private __maxGPUDataStorageSize: Byte = 0;
  private __bufferSizeDivisionRatiosForGPUInstanceDataUsage;
  // private __bufferSizeDivisionRatiosForGPUInstanceDataUsage = [
  //   1 / 8192,
  //   1 / 4096,
  //   1 / 2048,
  //   1 / 1024,
  //   1 / 512,
  //   1 / 256,
  //   1 / 128,
  //   1 / 64,
  //   1 / 32,
  //   1 / 16,
  //   3 / 16,
  //   8 / 16,
  // ];
  private __bufferSizeDivisionRatiosForGPUVertexDataUsage = [8 / 32];

  /**
   * Private constructor to ensure singleton pattern.
   * Initializes memory size ratios for different buffer types.
   * @param maxGPUDataStorageSize - The maximum GPU data storage size in bytes
   */
  private constructor(engine: Engine, maxGPUDataStorageSize: Byte) {
    this.__engine = engine;
    this.__bufferSizeDivisionRatiosForGPUInstanceDataUsage =
      engine.config.bufferSizeDivisionRatiosForGPUInstanceDataUsage;
    this.__maxGPUDataStorageSize = maxGPUDataStorageSize;
  }

  /**
   * Creates a MemoryManager instance if it doesn't exist, or returns the existing instance.
   * This method enforces the singleton pattern.
   * @param maxGPUDataStorageSize - The maximum GPU data storage size in bytes
   * @returns The MemoryManager singleton instance
   */
  static createInstanceIfNotCreated(engine: Engine, maxGPUDataStorageSize: Byte) {
    return new MemoryManager(engine, maxGPUDataStorageSize);
  }

  /**
   * Ensures the memory size is a multiple of 4 bytes for proper alignment.
   * @param memorySize - The original memory size in bytes
   * @returns The adjusted memory size that is a multiple of 4 bytes
   */
  private __makeMultipleOf4byteSize(memorySize: number) {
    return memorySize + (memorySize % 4 === 0 ? 0 : 4 - (memorySize % 4));
  }

  /**
   * Creates a new buffer for the specified buffer use type.
   * Sets appropriate byte alignment based on buffer type (4 bytes for CPU, 16 bytes for GPU).
   * @param bufferUse - The type of buffer to create
   * @returns The newly created Buffer instance
   */
  private __createBuffer(bufferUse: BufferUseEnum) {
    const count = this.getLayerCountOfTheBufferUsage(bufferUse);
    const configuredLayerCount = this.getConfiguredLayerCount(bufferUse);
    if (configuredLayerCount !== undefined && count >= configuredLayerCount) {
      // The size of each layer comes from its division ratio. A layer past the configured ratios would have no size,
      // so a caller retrying the next layer until an allocation fits would add empty layers forever.
      throw new Error(
        `MemoryManager: no buffer layer left for ${bufferUse.str}: all ${configuredLayerCount} configured layers exist.`
      );
    }
    let rawMemorySize = (this.__maxGPUDataStorageSize * 1) / 16;
    if (bufferUse === BufferUse.GPUInstanceData) {
      rawMemorySize = this.__maxGPUDataStorageSize * this.__bufferSizeDivisionRatiosForGPUInstanceDataUsage[count];
    } else if (bufferUse === BufferUse.GPUVertexData) {
      rawMemorySize = this.__maxGPUDataStorageSize * this.__bufferSizeDivisionRatiosForGPUVertexDataUsage[count];
    }
    const memorySize = Math.floor(rawMemorySize / 16) * 16;
    const arrayBuffer = new ArrayBuffer(memorySize);

    let byteAlign = 4;
    if (bufferUse === BufferUse.GPUInstanceData || bufferUse === BufferUse.GPUVertexData) {
      byteAlign = 16;
    }

    const buffer = new Buffer({
      byteLength: arrayBuffer.byteLength,
      buffer: arrayBuffer,
      name: bufferUse.str,
      byteAlign: byteAlign,
      bufferUsage: bufferUse,
      indexOfTheBufferUsage: count,
    });

    // add the buffer to the buffer map
    let bufferMap = this.__buffers.get(bufferUse);
    if (bufferMap == null) {
      bufferMap = new Map();
      this.__buffers.set(bufferUse, bufferMap);
    }
    bufferMap.set(count, buffer);

    // increment the count of the buffer usage
    this.incrementCountOfTheBufferUsage(bufferUse);

    return buffer;
  }

  /**
   * Retrieves an existing buffer for the specified buffer use type.
   * @param bufferUse - The type of buffer to retrieve
   * @returns The Buffer instance if it exists, undefined otherwise
   */
  public getBuffer(bufferUse: BufferUseEnum, indexOfTheBufferLayer?: Index): Buffer | undefined {
    const bufferMap = this.__buffers.get(bufferUse);
    if (bufferMap == null) {
      return undefined;
    }
    const count = indexOfTheBufferLayer ?? this.getActiveBufferLayerIndexOfTheBufferUsage(bufferUse);
    return bufferMap.get(count);
  }

  /**
   * Gets an existing buffer or creates a new one if it doesn't exist.
   * @param bufferUse - The type of buffer to retrieve or create
   * @param requireIndexOfTheBufferLayer - The index of the buffer layer to retrieve or create
   * @returns The Buffer instance (existing or newly created)
   */
  public createOrGetBuffer(bufferUse: BufferUseEnum, requireIndexOfTheBufferLayer: Index = 0): Buffer {
    const currentBufferLayerCount = this.getLayerCountOfTheBufferUsage(bufferUse);
    if (requireIndexOfTheBufferLayer >= currentBufferLayerCount) {
      return this.__createBuffer(bufferUse);
    }
    let buffer = this.getBuffer(bufferUse, Math.min(requireIndexOfTheBufferLayer, currentBufferLayerCount - 1));
    return buffer ?? this.__createBuffer(bufferUse);
  }

  /**
   * Checks whether a buffer use takes part in the GPU data layout, where buffers are addressed
   * by their layer index (for example the byte offsets of the WebGL data texture).
   * @param bufferUse - The type of buffer to check
   * @returns True when buffers of this use are registered as layers of the buffer use
   */
  private static __isLayerAddressedBufferUse(bufferUse: BufferUseEnum) {
    return bufferUse === BufferUse.GPUInstanceData || bufferUse === BufferUse.GPUVertexData;
  }

  /**
   * Creates a buffer on-demand with custom size and alignment for a specific object.
   *
   * Only buffer uses that take part in the GPU data layout (`GPUInstanceData` and
   * `GPUVertexData`) are registered as a new layer of the buffer use. The renderer addresses those
   * layers by index (the data texture byte offsets), so they stay registered until the engine is
   * destroyed.
   *
   * Any other buffer use (for example `CPUGeneric` geometry data) is not part of the GPU layout.
   * Such a buffer is returned without being registered, so it is owned by the BufferViews and
   * Accessors created from it and is reclaimed by the garbage collector together with the object
   * that holds them. Registering them used to keep the vertex data of every primitive alive for
   * the whole session even after the primitive was destroyed (issue #1846).
   *
   * @param bufferUse - The type of buffer to create
   * @param size - The size of the buffer in bytes
   * @param byteAlign - The byte alignment requirement for the buffer
   * @returns The newly created Buffer instance
   */
  public createBufferOnDemand(bufferUse: BufferUseEnum, size: Byte, byteAlign: Byte) {
    const alignedSize = DataUtil.addPaddingBytes(size, byteAlign);
    const arrayBuffer = new ArrayBuffer(alignedSize);
    const isLayerAddressed = MemoryManager.__isLayerAddressedBufferUse(bufferUse);
    const count = isLayerAddressed ? this.getLayerCountOfTheBufferUsage(bufferUse) : 0;
    const buffer = new Buffer({
      byteLength: arrayBuffer.byteLength,
      buffer: arrayBuffer,
      name: bufferUse.toString(),
      byteAlign: byteAlign,
      bufferUsage: bufferUse,
      indexOfTheBufferUsage: count,
    });

    if (!isLayerAddressed) {
      return buffer;
    }

    // add the buffer to the buffer map
    let bufferMap = this.__buffers.get(bufferUse);
    if (bufferMap == null) {
      bufferMap = new Map();
      this.__buffers.set(bufferUse, bufferMap);
    }
    bufferMap.set(count, buffer);

    this.incrementCountOfTheBufferUsage(bufferUse);
    return buffer;
  }

  /**
   * Gets the index of the active buffer layer for the specified buffer use type.
   * @param bufferUse - The type of buffer to get the active layer index of
   * @returns The index of the active buffer layer
   */
  getActiveBufferLayerIndexOfTheBufferUsage(bufferUse: BufferUseEnum): Index {
    return this.getLayerCountOfTheBufferUsage(bufferUse) - 1;
  }

  /**
   * Gets the number of buffer layers that `createOrGetBuffer` can create for the buffer use. Each layer of
   * `GPUInstanceData` / `GPUVertexData` has its own division ratio of the GPU data storage size, so there are as
   * many layers as ratios; the other buffer uses have no limit.
   * @param bufferUse - The type of buffer
   * @returns The number of creatable layers, or undefined when it is not limited
   */
  getConfiguredLayerCount(bufferUse: BufferUseEnum): Count | undefined {
    if (bufferUse === BufferUse.GPUInstanceData) {
      return this.__bufferSizeDivisionRatiosForGPUInstanceDataUsage.length;
    }
    if (bufferUse === BufferUse.GPUVertexData) {
      return this.__bufferSizeDivisionRatiosForGPUVertexDataUsage.length;
    }
    return undefined;
  }

  /**
   * Gets the count of the buffer layers for the specified buffer use type.
   * @param bufferUse - The type of buffer to get the count of layers of
   * @returns The count of the buffer layers
   */
  getLayerCountOfTheBufferUsage(bufferUse: BufferUseEnum): Count {
    const count = this.__countOfTheBufferUsageMap.get(bufferUse);
    if (count != null) {
      return count;
    }

    this.__countOfTheBufferUsageMap.set(bufferUse, 0);

    return 0;
  }

  /**
   * Increments the count of the buffer layers for the specified buffer use type.
   * @param bufferUse - The type of buffer to increment the count of layers of
   */
  incrementCountOfTheBufferUsage(bufferUse: BufferUseEnum): void {
    const count = this.__countOfTheBufferUsageMap.get(bufferUse);
    if (count == null) {
      this.__countOfTheBufferUsageMap.set(bufferUse, 1);
      return;
    }

    this.__countOfTheBufferUsageMap.set(bufferUse, count + 1);
  }

  /**
   * Gets the sizes of the buffers for the specified buffer use type.
   * @param bufferUse - The type of buffer to get the sizes of
   * @returns The sizes of the buffers in bytes
   */
  getSizesOfTheBuffers(bufferUse: BufferUseEnum): Byte[] {
    const sizes: Byte[] = [];
    const bufferCount = this.getLayerCountOfTheBufferUsage(bufferUse);
    for (let i = 0; i < bufferCount; i++) {
      const buffer = this.getBuffer(bufferUse, i);
      if (buffer == null) {
        continue;
      }
      sizes.push(buffer.byteLength);
    }
    return sizes;
  }

  getBuffers(bufferUse: BufferUseEnum): Buffer[] {
    const buffers: Buffer[] = [];
    const bufferCount = this.getLayerCountOfTheBufferUsage(bufferUse);
    for (let i = 0; i < bufferCount; i++) {
      const buffer = this.getBuffer(bufferUse, i);
      if (buffer != null) {
        buffers.push(buffer);
      }
    }
    return buffers;
  }
  /**
   * Gets the byte offset of the existing buffers for the specified buffer use type and index of the buffer layer.
   * @param bufferUse - The type of buffer to get the byte offset of
   * @param indexOfTheBufferLayer - The index of the buffer layer to get the byte offset of
   * @returns The byte offset of the existing buffers in bytes
   */
  getByteOffsetOfExistingBuffers(bufferUse: BufferUseEnum, indexOfTheBufferLayer: Index): Byte {
    const sizesOfTheBuffers = this.getSizesOfTheBuffers(bufferUse).slice(0, indexOfTheBufferLayer);
    const byteOffsetOfExistingBuffers = sizesOfTheBuffers.reduce((acc, size) => acc + size, 0);
    return byteOffsetOfExistingBuffers;
  }

  /**
   * Reads float values from the concatenated layers of a buffer usage.
   *
   * This is intended for debugging tools. The returned array is a copy when the range
   * spans buffer layers, and a view into the layer otherwise.
   *
   * @param bufferUse - The buffer usage to read
   * @param byteOffset - Byte offset from the start of the first layer
   * @param count - Number of float values to read
   * @returns The read values, or null when the range is outside the allocated buffers
   */
  public readFloat32Array(bufferUse: BufferUseEnum, byteOffset: Byte, count: Count): Float32Array | null {
    if (byteOffset < 0 || count <= 0) {
      return null;
    }
    const buffers = this.getBuffers(bufferUse);
    let remainingByteOffset = byteOffset;
    let written = 0;
    const result = new Float32Array(count);

    for (const buffer of buffers) {
      const layerByteLength = buffer.byteLength;
      if (remainingByteOffset >= layerByteLength) {
        remainingByteOffset -= layerByteLength;
        continue;
      }
      const availableFloats = Math.floor((layerByteLength - remainingByteOffset) / 4);
      const floatsToRead = Math.min(availableFloats, count - written);
      if (floatsToRead > 0) {
        const alignedByteOffset = Math.floor(remainingByteOffset / 4) * 4;
        const source = new Float32Array(buffer.getArrayBuffer(), alignedByteOffset, floatsToRead);
        result.set(source, written);
        written += floatsToRead;
      }
      remainingByteOffset = 0;
      if (written >= count) {
        break;
      }
    }

    return written >= count ? result : null;
  }

  /**
   * Prints memory usage statistics for all managed buffers to the console.
   * Shows used bytes, total bytes, and usage percentage for each buffer type.
   */
  public printMemoryUsage() {
    console.log('Memory Usage in Memory Manager\n');

    const printBufferUsage = (bufferUse: BufferUseEnum): void => {
      const bufferCount = this.getLayerCountOfTheBufferUsage(bufferUse);
      for (let i = 0; i < bufferCount; i++) {
        const buffer = this.getBuffer(bufferUse, i);
        if (buffer == null) {
          continue;
        }
        console.log(
          `${bufferUse.str} ${i}: ${buffer.takenSizeInByte} byte of ${buffer.byteLength} bytes. (${(buffer.takenSizeInByte / buffer.byteLength) * 100} %) `
        );
      }
    };

    printBufferUsage(BufferUse.CPUGeneric);
    printBufferUsage(BufferUse.GPUInstanceData);
    printBufferUsage(BufferUse.GPUVertexData);
  }

  /**
   * Dumps the contents of a buffer to a downloadable file for debugging purposes.
   * @param bufferUse - The type of buffer to dump
   */
  public dumpBuffer(bufferUse: BufferUseEnum): void {
    const bufferCount = this.getLayerCountOfTheBufferUsage(bufferUse);
    for (let i = 0; i < bufferCount; i++) {
      const buffer = this.getBuffer(bufferUse, i);
      if (buffer == null) {
        continue;
      }
      MiscUtil.downloadArrayBuffer(bufferUse.str + i, buffer.getArrayBuffer());
    }
  }

  /**
   * Destroys all allocated buffers and clears internal state.
   *
   * @remarks
   * This method clears all buffer maps and resets the buffer usage counters.
   * After calling this method, the MemoryManager should not be used.
   */
  public destroy(): void {
    // Clear all buffers
    this.__buffers.clear();

    // Reset all buffer usage counts
    this.__countOfTheBufferUsageMap.clear();
  }
}
