// src/foundation/core/MemoryManager.ts
import { BufferUse } from "../definitions/BufferUse.js";
import { Buffer } from "../memory/Buffer.js";
import { DataUtil } from "../misc/DataUtil.js";
import { MiscUtil } from "../misc/MiscUtil.js";
var MemoryManager = class _MemoryManager {
  /**
   * Private constructor to ensure singleton pattern.
   * Initializes memory size ratios for different buffer types.
   * @param maxGPUDataStorageSize - The maximum GPU data storage size in bytes
   */
  constructor(engine, maxGPUDataStorageSize) {
    this.cj = /* @__PURE__ */ new Map();
    this.dj = /* @__PURE__ */ new Map();
    this.ej = 0;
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
    this.gj = [8 / 32];
    this.c = engine;
    this.fj = engine.config.bufferSizeDivisionRatiosForGPUInstanceDataUsage;
    this.ej = maxGPUDataStorageSize;
  }
  /**
   * Creates a MemoryManager instance if it doesn't exist, or returns the existing instance.
   * This method enforces the singleton pattern.
   * @param maxGPUDataStorageSize - The maximum GPU data storage size in bytes
   * @returns The MemoryManager singleton instance
   */
  static createInstanceIfNotCreated(engine, maxGPUDataStorageSize) {
    return new _MemoryManager(engine, maxGPUDataStorageSize);
  }
  /**
   * Ensures the memory size is a multiple of 4 bytes for proper alignment.
   * @param memorySize - The original memory size in bytes
   * @returns The adjusted memory size that is a multiple of 4 bytes
   */
  jj(memorySize) {
    return memorySize + (memorySize % 4 === 0 ? 0 : 4 - memorySize % 4);
  }
  /**
   * Creates a new buffer for the specified buffer use type.
   * Sets appropriate byte alignment based on buffer type (4 bytes for CPU, 16 bytes for GPU).
   * @param bufferUse - The type of buffer to create
   * @returns The newly created Buffer instance
   */
  hj(bufferUse) {
    const count = this.getLayerCountOfTheBufferUsage(bufferUse);
    const configuredLayerCount = this.getConfiguredLayerCount(bufferUse);
    if (configuredLayerCount !== void 0 && count >= configuredLayerCount) {
      throw new Error(
        `MemoryManager: no buffer layer left for ${bufferUse.str}: all ${configuredLayerCount} configured layers exist.`
      );
    }
    let rawMemorySize = this.ej * 1 / 16;
    if (bufferUse === BufferUse.GPUInstanceData) {
      rawMemorySize = this.ej * this.fj[count];
    } else if (bufferUse === BufferUse.GPUVertexData) {
      rawMemorySize = this.ej * this.gj[count];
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
      byteAlign,
      bufferUsage: bufferUse,
      indexOfTheBufferUsage: count
    });
    let bufferMap = this.cj.get(bufferUse);
    if (bufferMap == null) {
      bufferMap = /* @__PURE__ */ new Map();
      this.cj.set(bufferUse, bufferMap);
    }
    bufferMap.set(count, buffer);
    this.incrementCountOfTheBufferUsage(bufferUse);
    return buffer;
  }
  /**
   * Retrieves an existing buffer for the specified buffer use type.
   * @param bufferUse - The type of buffer to retrieve
   * @returns The Buffer instance if it exists, undefined otherwise
   */
  getBuffer(bufferUse, indexOfTheBufferLayer) {
    const bufferMap = this.cj.get(bufferUse);
    if (bufferMap == null) {
      return void 0;
    }
    const count = indexOfTheBufferLayer != null ? indexOfTheBufferLayer : this.getActiveBufferLayerIndexOfTheBufferUsage(bufferUse);
    return bufferMap.get(count);
  }
  /**
   * Gets an existing buffer or creates a new one if it doesn't exist.
   * @param bufferUse - The type of buffer to retrieve or create
   * @param requireIndexOfTheBufferLayer - The index of the buffer layer to retrieve or create
   * @returns The Buffer instance (existing or newly created)
   */
  createOrGetBuffer(bufferUse, requireIndexOfTheBufferLayer = 0) {
    const currentBufferLayerCount = this.getLayerCountOfTheBufferUsage(bufferUse);
    if (requireIndexOfTheBufferLayer >= currentBufferLayerCount) {
      return this.hj(bufferUse);
    }
    let buffer = this.getBuffer(bufferUse, Math.min(requireIndexOfTheBufferLayer, currentBufferLayerCount - 1));
    return buffer != null ? buffer : this.hj(bufferUse);
  }
  /**
   * Checks whether a buffer use takes part in the GPU data layout, where buffers are addressed
   * by their layer index (for example the byte offsets of the WebGL data texture).
   * @param bufferUse - The type of buffer to check
   * @returns True when buffers of this use are registered as layers of the buffer use
   */
  static ij(bufferUse) {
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
  createBufferOnDemand(bufferUse, size, byteAlign) {
    const alignedSize = DataUtil.addPaddingBytes(size, byteAlign);
    const arrayBuffer = new ArrayBuffer(alignedSize);
    const isLayerAddressed = _MemoryManager.ij(bufferUse);
    const count = isLayerAddressed ? this.getLayerCountOfTheBufferUsage(bufferUse) : 0;
    const buffer = new Buffer({
      byteLength: arrayBuffer.byteLength,
      buffer: arrayBuffer,
      name: bufferUse.toString(),
      byteAlign,
      bufferUsage: bufferUse,
      indexOfTheBufferUsage: count
    });
    if (!isLayerAddressed) {
      return buffer;
    }
    let bufferMap = this.cj.get(bufferUse);
    if (bufferMap == null) {
      bufferMap = /* @__PURE__ */ new Map();
      this.cj.set(bufferUse, bufferMap);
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
  getActiveBufferLayerIndexOfTheBufferUsage(bufferUse) {
    return this.getLayerCountOfTheBufferUsage(bufferUse) - 1;
  }
  /**
   * Gets the number of buffer layers that `createOrGetBuffer` can create for the buffer use. Each layer of
   * `GPUInstanceData` / `GPUVertexData` has its own division ratio of the GPU data storage size, so there are as
   * many layers as ratios; the other buffer uses have no limit.
   * @param bufferUse - The type of buffer
   * @returns The number of creatable layers, or undefined when it is not limited
   */
  getConfiguredLayerCount(bufferUse) {
    if (bufferUse === BufferUse.GPUInstanceData) {
      return this.fj.length;
    }
    if (bufferUse === BufferUse.GPUVertexData) {
      return this.gj.length;
    }
    return void 0;
  }
  /**
   * Gets the count of the buffer layers for the specified buffer use type.
   * @param bufferUse - The type of buffer to get the count of layers of
   * @returns The count of the buffer layers
   */
  getLayerCountOfTheBufferUsage(bufferUse) {
    const count = this.dj.get(bufferUse);
    if (count != null) {
      return count;
    }
    this.dj.set(bufferUse, 0);
    return 0;
  }
  /**
   * Increments the count of the buffer layers for the specified buffer use type.
   * @param bufferUse - The type of buffer to increment the count of layers of
   */
  incrementCountOfTheBufferUsage(bufferUse) {
    const count = this.dj.get(bufferUse);
    if (count == null) {
      this.dj.set(bufferUse, 1);
      return;
    }
    this.dj.set(bufferUse, count + 1);
  }
  /**
   * Gets the sizes of the buffers for the specified buffer use type.
   * @param bufferUse - The type of buffer to get the sizes of
   * @returns The sizes of the buffers in bytes
   */
  getSizesOfTheBuffers(bufferUse) {
    const sizes = [];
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
  getBuffers(bufferUse) {
    const buffers = [];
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
  getByteOffsetOfExistingBuffers(bufferUse, indexOfTheBufferLayer) {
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
  readFloat32Array(bufferUse, byteOffset, count) {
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
  printMemoryUsage() {
    console.log("Memory Usage in Memory Manager\n");
    const printBufferUsage = (bufferUse) => {
      const bufferCount = this.getLayerCountOfTheBufferUsage(bufferUse);
      for (let i = 0; i < bufferCount; i++) {
        const buffer = this.getBuffer(bufferUse, i);
        if (buffer == null) {
          continue;
        }
        console.log(
          `${bufferUse.str} ${i}: ${buffer.takenSizeInByte} byte of ${buffer.byteLength} bytes. (${buffer.takenSizeInByte / buffer.byteLength * 100} %) `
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
  dumpBuffer(bufferUse) {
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
  destroy() {
    this.cj.clear();
    this.dj.clear();
  }
};
export {
  MemoryManager
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29yZS9NZW1vcnlNYW5hZ2VyLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IEJ5dGUsIENvdW50LCBJbmRleCB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IEJ1ZmZlclVzZSwgdHlwZSBCdWZmZXJVc2VFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQnVmZmVyVXNlJztcbmltcG9ydCB7IEJ1ZmZlciB9IGZyb20gJy4uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IE1pc2NVdGlsIH0gZnJvbSAnLi4vbWlzYy9NaXNjVXRpbCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuXG4vKipcbiAqIE1lbW9yeU1hbmFnZXIgaXMgYSBzaW5nbGV0b24gY2xhc3MgdGhhdCBtYW5hZ2VzIHRoZSBtZW1vcnkgYWxsb2NhdGlvbiBhbmQgYnVmZmVycyBmb3IgdGhlIFJob2Rvbml0ZSBsaWJyYXJ5LlxuICogSXQgaGFuZGxlcyBkaWZmZXJlbnQgdHlwZXMgb2YgYnVmZmVycyBpbmNsdWRpbmcgQ1BVIGdlbmVyaWMgZGF0YSwgR1BVIGluc3RhbmNlIGRhdGEsIGFuZCBHUFUgdmVydGV4IGRhdGEuXG4gKi9cblxudHlwZSBJbmRleE9mQnVmZmVyTGF5ZXIgPSBJbmRleDtcbmV4cG9ydCBjbGFzcyBNZW1vcnlNYW5hZ2VyIHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fYnVmZmVyczogTWFwPEJ1ZmZlclVzZUVudW0sIE1hcDxJbmRleE9mQnVmZmVyTGF5ZXIsIEJ1ZmZlcj4+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fY291bnRPZlRoZUJ1ZmZlclVzYWdlTWFwOiBNYXA8QnVmZmVyVXNlRW51bSwgQ291bnQ+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fbWF4R1BVRGF0YVN0b3JhZ2VTaXplOiBCeXRlID0gMDtcbiAgcHJpdmF0ZSBfX2J1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVUluc3RhbmNlRGF0YVVzYWdlO1xuICAvLyBwcml2YXRlIF9fYnVmZmVyU2l6ZURpdmlzaW9uUmF0aW9zRm9yR1BVSW5zdGFuY2VEYXRhVXNhZ2UgPSBbXG4gIC8vICAgMSAvIDgxOTIsXG4gIC8vICAgMSAvIDQwOTYsXG4gIC8vICAgMSAvIDIwNDgsXG4gIC8vICAgMSAvIDEwMjQsXG4gIC8vICAgMSAvIDUxMixcbiAgLy8gICAxIC8gMjU2LFxuICAvLyAgIDEgLyAxMjgsXG4gIC8vICAgMSAvIDY0LFxuICAvLyAgIDEgLyAzMixcbiAgLy8gICAxIC8gMTYsXG4gIC8vICAgMyAvIDE2LFxuICAvLyAgIDggLyAxNixcbiAgLy8gXTtcbiAgcHJpdmF0ZSBfX2J1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVVZlcnRleERhdGFVc2FnZSA9IFs4IC8gMzJdO1xuXG4gIC8qKlxuICAgKiBQcml2YXRlIGNvbnN0cnVjdG9yIHRvIGVuc3VyZSBzaW5nbGV0b24gcGF0dGVybi5cbiAgICogSW5pdGlhbGl6ZXMgbWVtb3J5IHNpemUgcmF0aW9zIGZvciBkaWZmZXJlbnQgYnVmZmVyIHR5cGVzLlxuICAgKiBAcGFyYW0gbWF4R1BVRGF0YVN0b3JhZ2VTaXplIC0gVGhlIG1heGltdW0gR1BVIGRhdGEgc3RvcmFnZSBzaXplIGluIGJ5dGVzXG4gICAqL1xuICBwcml2YXRlIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lLCBtYXhHUFVEYXRhU3RvcmFnZVNpemU6IEJ5dGUpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX19idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVJbnN0YW5jZURhdGFVc2FnZSA9XG4gICAgICBlbmdpbmUuY29uZmlnLmJ1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVUluc3RhbmNlRGF0YVVzYWdlO1xuICAgIHRoaXMuX19tYXhHUFVEYXRhU3RvcmFnZVNpemUgPSBtYXhHUFVEYXRhU3RvcmFnZVNpemU7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIE1lbW9yeU1hbmFnZXIgaW5zdGFuY2UgaWYgaXQgZG9lc24ndCBleGlzdCwgb3IgcmV0dXJucyB0aGUgZXhpc3RpbmcgaW5zdGFuY2UuXG4gICAqIFRoaXMgbWV0aG9kIGVuZm9yY2VzIHRoZSBzaW5nbGV0b24gcGF0dGVybi5cbiAgICogQHBhcmFtIG1heEdQVURhdGFTdG9yYWdlU2l6ZSAtIFRoZSBtYXhpbXVtIEdQVSBkYXRhIHN0b3JhZ2Ugc2l6ZSBpbiBieXRlc1xuICAgKiBAcmV0dXJucyBUaGUgTWVtb3J5TWFuYWdlciBzaW5nbGV0b24gaW5zdGFuY2VcbiAgICovXG4gIHN0YXRpYyBjcmVhdGVJbnN0YW5jZUlmTm90Q3JlYXRlZChlbmdpbmU6IEVuZ2luZSwgbWF4R1BVRGF0YVN0b3JhZ2VTaXplOiBCeXRlKSB7XG4gICAgcmV0dXJuIG5ldyBNZW1vcnlNYW5hZ2VyKGVuZ2luZSwgbWF4R1BVRGF0YVN0b3JhZ2VTaXplKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFbnN1cmVzIHRoZSBtZW1vcnkgc2l6ZSBpcyBhIG11bHRpcGxlIG9mIDQgYnl0ZXMgZm9yIHByb3BlciBhbGlnbm1lbnQuXG4gICAqIEBwYXJhbSBtZW1vcnlTaXplIC0gVGhlIG9yaWdpbmFsIG1lbW9yeSBzaXplIGluIGJ5dGVzXG4gICAqIEByZXR1cm5zIFRoZSBhZGp1c3RlZCBtZW1vcnkgc2l6ZSB0aGF0IGlzIGEgbXVsdGlwbGUgb2YgNCBieXRlc1xuICAgKi9cbiAgcHJpdmF0ZSBfX21ha2VNdWx0aXBsZU9mNGJ5dGVTaXplKG1lbW9yeVNpemU6IG51bWJlcikge1xuICAgIHJldHVybiBtZW1vcnlTaXplICsgKG1lbW9yeVNpemUgJSA0ID09PSAwID8gMCA6IDQgLSAobWVtb3J5U2l6ZSAlIDQpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IGJ1ZmZlciBmb3IgdGhlIHNwZWNpZmllZCBidWZmZXIgdXNlIHR5cGUuXG4gICAqIFNldHMgYXBwcm9wcmlhdGUgYnl0ZSBhbGlnbm1lbnQgYmFzZWQgb24gYnVmZmVyIHR5cGUgKDQgYnl0ZXMgZm9yIENQVSwgMTYgYnl0ZXMgZm9yIEdQVSkuXG4gICAqIEBwYXJhbSBidWZmZXJVc2UgLSBUaGUgdHlwZSBvZiBidWZmZXIgdG8gY3JlYXRlXG4gICAqIEByZXR1cm5zIFRoZSBuZXdseSBjcmVhdGVkIEJ1ZmZlciBpbnN0YW5jZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZUJ1ZmZlcihidWZmZXJVc2U6IEJ1ZmZlclVzZUVudW0pIHtcbiAgICBjb25zdCBjb3VudCA9IHRoaXMuZ2V0TGF5ZXJDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlKTtcbiAgICBjb25zdCBjb25maWd1cmVkTGF5ZXJDb3VudCA9IHRoaXMuZ2V0Q29uZmlndXJlZExheWVyQ291bnQoYnVmZmVyVXNlKTtcbiAgICBpZiAoY29uZmlndXJlZExheWVyQ291bnQgIT09IHVuZGVmaW5lZCAmJiBjb3VudCA+PSBjb25maWd1cmVkTGF5ZXJDb3VudCkge1xuICAgICAgLy8gVGhlIHNpemUgb2YgZWFjaCBsYXllciBjb21lcyBmcm9tIGl0cyBkaXZpc2lvbiByYXRpby4gQSBsYXllciBwYXN0IHRoZSBjb25maWd1cmVkIHJhdGlvcyB3b3VsZCBoYXZlIG5vIHNpemUsXG4gICAgICAvLyBzbyBhIGNhbGxlciByZXRyeWluZyB0aGUgbmV4dCBsYXllciB1bnRpbCBhbiBhbGxvY2F0aW9uIGZpdHMgd291bGQgYWRkIGVtcHR5IGxheWVycyBmb3JldmVyLlxuICAgICAgdGhyb3cgbmV3IEVycm9yKFxuICAgICAgICBgTWVtb3J5TWFuYWdlcjogbm8gYnVmZmVyIGxheWVyIGxlZnQgZm9yICR7YnVmZmVyVXNlLnN0cn06IGFsbCAke2NvbmZpZ3VyZWRMYXllckNvdW50fSBjb25maWd1cmVkIGxheWVycyBleGlzdC5gXG4gICAgICApO1xuICAgIH1cbiAgICBsZXQgcmF3TWVtb3J5U2l6ZSA9ICh0aGlzLl9fbWF4R1BVRGF0YVN0b3JhZ2VTaXplICogMSkgLyAxNjtcbiAgICBpZiAoYnVmZmVyVXNlID09PSBCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhKSB7XG4gICAgICByYXdNZW1vcnlTaXplID0gdGhpcy5fX21heEdQVURhdGFTdG9yYWdlU2l6ZSAqIHRoaXMuX19idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVJbnN0YW5jZURhdGFVc2FnZVtjb3VudF07XG4gICAgfSBlbHNlIGlmIChidWZmZXJVc2UgPT09IEJ1ZmZlclVzZS5HUFVWZXJ0ZXhEYXRhKSB7XG4gICAgICByYXdNZW1vcnlTaXplID0gdGhpcy5fX21heEdQVURhdGFTdG9yYWdlU2l6ZSAqIHRoaXMuX19idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVWZXJ0ZXhEYXRhVXNhZ2VbY291bnRdO1xuICAgIH1cbiAgICBjb25zdCBtZW1vcnlTaXplID0gTWF0aC5mbG9vcihyYXdNZW1vcnlTaXplIC8gMTYpICogMTY7XG4gICAgY29uc3QgYXJyYXlCdWZmZXIgPSBuZXcgQXJyYXlCdWZmZXIobWVtb3J5U2l6ZSk7XG5cbiAgICBsZXQgYnl0ZUFsaWduID0gNDtcbiAgICBpZiAoYnVmZmVyVXNlID09PSBCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhIHx8IGJ1ZmZlclVzZSA9PT0gQnVmZmVyVXNlLkdQVVZlcnRleERhdGEpIHtcbiAgICAgIGJ5dGVBbGlnbiA9IDE2O1xuICAgIH1cblxuICAgIGNvbnN0IGJ1ZmZlciA9IG5ldyBCdWZmZXIoe1xuICAgICAgYnl0ZUxlbmd0aDogYXJyYXlCdWZmZXIuYnl0ZUxlbmd0aCxcbiAgICAgIGJ1ZmZlcjogYXJyYXlCdWZmZXIsXG4gICAgICBuYW1lOiBidWZmZXJVc2Uuc3RyLFxuICAgICAgYnl0ZUFsaWduOiBieXRlQWxpZ24sXG4gICAgICBidWZmZXJVc2FnZTogYnVmZmVyVXNlLFxuICAgICAgaW5kZXhPZlRoZUJ1ZmZlclVzYWdlOiBjb3VudCxcbiAgICB9KTtcblxuICAgIC8vIGFkZCB0aGUgYnVmZmVyIHRvIHRoZSBidWZmZXIgbWFwXG4gICAgbGV0IGJ1ZmZlck1hcCA9IHRoaXMuX19idWZmZXJzLmdldChidWZmZXJVc2UpO1xuICAgIGlmIChidWZmZXJNYXAgPT0gbnVsbCkge1xuICAgICAgYnVmZmVyTWFwID0gbmV3IE1hcCgpO1xuICAgICAgdGhpcy5fX2J1ZmZlcnMuc2V0KGJ1ZmZlclVzZSwgYnVmZmVyTWFwKTtcbiAgICB9XG4gICAgYnVmZmVyTWFwLnNldChjb3VudCwgYnVmZmVyKTtcblxuICAgIC8vIGluY3JlbWVudCB0aGUgY291bnQgb2YgdGhlIGJ1ZmZlciB1c2FnZVxuICAgIHRoaXMuaW5jcmVtZW50Q291bnRPZlRoZUJ1ZmZlclVzYWdlKGJ1ZmZlclVzZSk7XG5cbiAgICByZXR1cm4gYnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyBhbiBleGlzdGluZyBidWZmZXIgZm9yIHRoZSBzcGVjaWZpZWQgYnVmZmVyIHVzZSB0eXBlLlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIHJldHJpZXZlXG4gICAqIEByZXR1cm5zIFRoZSBCdWZmZXIgaW5zdGFuY2UgaWYgaXQgZXhpc3RzLCB1bmRlZmluZWQgb3RoZXJ3aXNlXG4gICAqL1xuICBwdWJsaWMgZ2V0QnVmZmVyKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSwgaW5kZXhPZlRoZUJ1ZmZlckxheWVyPzogSW5kZXgpOiBCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IGJ1ZmZlck1hcCA9IHRoaXMuX19idWZmZXJzLmdldChidWZmZXJVc2UpO1xuICAgIGlmIChidWZmZXJNYXAgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3QgY291bnQgPSBpbmRleE9mVGhlQnVmZmVyTGF5ZXIgPz8gdGhpcy5nZXRBY3RpdmVCdWZmZXJMYXllckluZGV4T2ZUaGVCdWZmZXJVc2FnZShidWZmZXJVc2UpO1xuICAgIHJldHVybiBidWZmZXJNYXAuZ2V0KGNvdW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFuIGV4aXN0aW5nIGJ1ZmZlciBvciBjcmVhdGVzIGEgbmV3IG9uZSBpZiBpdCBkb2Vzbid0IGV4aXN0LlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIHJldHJpZXZlIG9yIGNyZWF0ZVxuICAgKiBAcGFyYW0gcmVxdWlyZUluZGV4T2ZUaGVCdWZmZXJMYXllciAtIFRoZSBpbmRleCBvZiB0aGUgYnVmZmVyIGxheWVyIHRvIHJldHJpZXZlIG9yIGNyZWF0ZVxuICAgKiBAcmV0dXJucyBUaGUgQnVmZmVyIGluc3RhbmNlIChleGlzdGluZyBvciBuZXdseSBjcmVhdGVkKVxuICAgKi9cbiAgcHVibGljIGNyZWF0ZU9yR2V0QnVmZmVyKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSwgcmVxdWlyZUluZGV4T2ZUaGVCdWZmZXJMYXllcjogSW5kZXggPSAwKTogQnVmZmVyIHtcbiAgICBjb25zdCBjdXJyZW50QnVmZmVyTGF5ZXJDb3VudCA9IHRoaXMuZ2V0TGF5ZXJDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlKTtcbiAgICBpZiAocmVxdWlyZUluZGV4T2ZUaGVCdWZmZXJMYXllciA+PSBjdXJyZW50QnVmZmVyTGF5ZXJDb3VudCkge1xuICAgICAgcmV0dXJuIHRoaXMuX19jcmVhdGVCdWZmZXIoYnVmZmVyVXNlKTtcbiAgICB9XG4gICAgbGV0IGJ1ZmZlciA9IHRoaXMuZ2V0QnVmZmVyKGJ1ZmZlclVzZSwgTWF0aC5taW4ocmVxdWlyZUluZGV4T2ZUaGVCdWZmZXJMYXllciwgY3VycmVudEJ1ZmZlckxheWVyQ291bnQgLSAxKSk7XG4gICAgcmV0dXJuIGJ1ZmZlciA/PyB0aGlzLl9fY3JlYXRlQnVmZmVyKGJ1ZmZlclVzZSk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIHdoZXRoZXIgYSBidWZmZXIgdXNlIHRha2VzIHBhcnQgaW4gdGhlIEdQVSBkYXRhIGxheW91dCwgd2hlcmUgYnVmZmVycyBhcmUgYWRkcmVzc2VkXG4gICAqIGJ5IHRoZWlyIGxheWVyIGluZGV4IChmb3IgZXhhbXBsZSB0aGUgYnl0ZSBvZmZzZXRzIG9mIHRoZSBXZWJHTCBkYXRhIHRleHR1cmUpLlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIGNoZWNrXG4gICAqIEByZXR1cm5zIFRydWUgd2hlbiBidWZmZXJzIG9mIHRoaXMgdXNlIGFyZSByZWdpc3RlcmVkIGFzIGxheWVycyBvZiB0aGUgYnVmZmVyIHVzZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19pc0xheWVyQWRkcmVzc2VkQnVmZmVyVXNlKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSkge1xuICAgIHJldHVybiBidWZmZXJVc2UgPT09IEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEgfHwgYnVmZmVyVXNlID09PSBCdWZmZXJVc2UuR1BVVmVydGV4RGF0YTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgYnVmZmVyIG9uLWRlbWFuZCB3aXRoIGN1c3RvbSBzaXplIGFuZCBhbGlnbm1lbnQgZm9yIGEgc3BlY2lmaWMgb2JqZWN0LlxuICAgKlxuICAgKiBPbmx5IGJ1ZmZlciB1c2VzIHRoYXQgdGFrZSBwYXJ0IGluIHRoZSBHUFUgZGF0YSBsYXlvdXQgKGBHUFVJbnN0YW5jZURhdGFgIGFuZFxuICAgKiBgR1BVVmVydGV4RGF0YWApIGFyZSByZWdpc3RlcmVkIGFzIGEgbmV3IGxheWVyIG9mIHRoZSBidWZmZXIgdXNlLiBUaGUgcmVuZGVyZXIgYWRkcmVzc2VzIHRob3NlXG4gICAqIGxheWVycyBieSBpbmRleCAodGhlIGRhdGEgdGV4dHVyZSBieXRlIG9mZnNldHMpLCBzbyB0aGV5IHN0YXkgcmVnaXN0ZXJlZCB1bnRpbCB0aGUgZW5naW5lIGlzXG4gICAqIGRlc3Ryb3llZC5cbiAgICpcbiAgICogQW55IG90aGVyIGJ1ZmZlciB1c2UgKGZvciBleGFtcGxlIGBDUFVHZW5lcmljYCBnZW9tZXRyeSBkYXRhKSBpcyBub3QgcGFydCBvZiB0aGUgR1BVIGxheW91dC5cbiAgICogU3VjaCBhIGJ1ZmZlciBpcyByZXR1cm5lZCB3aXRob3V0IGJlaW5nIHJlZ2lzdGVyZWQsIHNvIGl0IGlzIG93bmVkIGJ5IHRoZSBCdWZmZXJWaWV3cyBhbmRcbiAgICogQWNjZXNzb3JzIGNyZWF0ZWQgZnJvbSBpdCBhbmQgaXMgcmVjbGFpbWVkIGJ5IHRoZSBnYXJiYWdlIGNvbGxlY3RvciB0b2dldGhlciB3aXRoIHRoZSBvYmplY3RcbiAgICogdGhhdCBob2xkcyB0aGVtLiBSZWdpc3RlcmluZyB0aGVtIHVzZWQgdG8ga2VlcCB0aGUgdmVydGV4IGRhdGEgb2YgZXZlcnkgcHJpbWl0aXZlIGFsaXZlIGZvclxuICAgKiB0aGUgd2hvbGUgc2Vzc2lvbiBldmVuIGFmdGVyIHRoZSBwcmltaXRpdmUgd2FzIGRlc3Ryb3llZCAoaXNzdWUgIzE4NDYpLlxuICAgKlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIGNyZWF0ZVxuICAgKiBAcGFyYW0gc2l6ZSAtIFRoZSBzaXplIG9mIHRoZSBidWZmZXIgaW4gYnl0ZXNcbiAgICogQHBhcmFtIGJ5dGVBbGlnbiAtIFRoZSBieXRlIGFsaWdubWVudCByZXF1aXJlbWVudCBmb3IgdGhlIGJ1ZmZlclxuICAgKiBAcmV0dXJucyBUaGUgbmV3bHkgY3JlYXRlZCBCdWZmZXIgaW5zdGFuY2VcbiAgICovXG4gIHB1YmxpYyBjcmVhdGVCdWZmZXJPbkRlbWFuZChidWZmZXJVc2U6IEJ1ZmZlclVzZUVudW0sIHNpemU6IEJ5dGUsIGJ5dGVBbGlnbjogQnl0ZSkge1xuICAgIGNvbnN0IGFsaWduZWRTaXplID0gRGF0YVV0aWwuYWRkUGFkZGluZ0J5dGVzKHNpemUsIGJ5dGVBbGlnbik7XG4gICAgY29uc3QgYXJyYXlCdWZmZXIgPSBuZXcgQXJyYXlCdWZmZXIoYWxpZ25lZFNpemUpO1xuICAgIGNvbnN0IGlzTGF5ZXJBZGRyZXNzZWQgPSBNZW1vcnlNYW5hZ2VyLl9faXNMYXllckFkZHJlc3NlZEJ1ZmZlclVzZShidWZmZXJVc2UpO1xuICAgIGNvbnN0IGNvdW50ID0gaXNMYXllckFkZHJlc3NlZCA/IHRoaXMuZ2V0TGF5ZXJDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlKSA6IDA7XG4gICAgY29uc3QgYnVmZmVyID0gbmV3IEJ1ZmZlcih7XG4gICAgICBieXRlTGVuZ3RoOiBhcnJheUJ1ZmZlci5ieXRlTGVuZ3RoLFxuICAgICAgYnVmZmVyOiBhcnJheUJ1ZmZlcixcbiAgICAgIG5hbWU6IGJ1ZmZlclVzZS50b1N0cmluZygpLFxuICAgICAgYnl0ZUFsaWduOiBieXRlQWxpZ24sXG4gICAgICBidWZmZXJVc2FnZTogYnVmZmVyVXNlLFxuICAgICAgaW5kZXhPZlRoZUJ1ZmZlclVzYWdlOiBjb3VudCxcbiAgICB9KTtcblxuICAgIGlmICghaXNMYXllckFkZHJlc3NlZCkge1xuICAgICAgcmV0dXJuIGJ1ZmZlcjtcbiAgICB9XG5cbiAgICAvLyBhZGQgdGhlIGJ1ZmZlciB0byB0aGUgYnVmZmVyIG1hcFxuICAgIGxldCBidWZmZXJNYXAgPSB0aGlzLl9fYnVmZmVycy5nZXQoYnVmZmVyVXNlKTtcbiAgICBpZiAoYnVmZmVyTWFwID09IG51bGwpIHtcbiAgICAgIGJ1ZmZlck1hcCA9IG5ldyBNYXAoKTtcbiAgICAgIHRoaXMuX19idWZmZXJzLnNldChidWZmZXJVc2UsIGJ1ZmZlck1hcCk7XG4gICAgfVxuICAgIGJ1ZmZlck1hcC5zZXQoY291bnQsIGJ1ZmZlcik7XG5cbiAgICB0aGlzLmluY3JlbWVudENvdW50T2ZUaGVCdWZmZXJVc2FnZShidWZmZXJVc2UpO1xuICAgIHJldHVybiBidWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5kZXggb2YgdGhlIGFjdGl2ZSBidWZmZXIgbGF5ZXIgZm9yIHRoZSBzcGVjaWZpZWQgYnVmZmVyIHVzZSB0eXBlLlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIGdldCB0aGUgYWN0aXZlIGxheWVyIGluZGV4IG9mXG4gICAqIEByZXR1cm5zIFRoZSBpbmRleCBvZiB0aGUgYWN0aXZlIGJ1ZmZlciBsYXllclxuICAgKi9cbiAgZ2V0QWN0aXZlQnVmZmVyTGF5ZXJJbmRleE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlOiBCdWZmZXJVc2VFbnVtKTogSW5kZXgge1xuICAgIHJldHVybiB0aGlzLmdldExheWVyQ291bnRPZlRoZUJ1ZmZlclVzYWdlKGJ1ZmZlclVzZSkgLSAxO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG51bWJlciBvZiBidWZmZXIgbGF5ZXJzIHRoYXQgYGNyZWF0ZU9yR2V0QnVmZmVyYCBjYW4gY3JlYXRlIGZvciB0aGUgYnVmZmVyIHVzZS4gRWFjaCBsYXllciBvZlxuICAgKiBgR1BVSW5zdGFuY2VEYXRhYCAvIGBHUFVWZXJ0ZXhEYXRhYCBoYXMgaXRzIG93biBkaXZpc2lvbiByYXRpbyBvZiB0aGUgR1BVIGRhdGEgc3RvcmFnZSBzaXplLCBzbyB0aGVyZSBhcmUgYXNcbiAgICogbWFueSBsYXllcnMgYXMgcmF0aW9zOyB0aGUgb3RoZXIgYnVmZmVyIHVzZXMgaGF2ZSBubyBsaW1pdC5cbiAgICogQHBhcmFtIGJ1ZmZlclVzZSAtIFRoZSB0eXBlIG9mIGJ1ZmZlclxuICAgKiBAcmV0dXJucyBUaGUgbnVtYmVyIG9mIGNyZWF0YWJsZSBsYXllcnMsIG9yIHVuZGVmaW5lZCB3aGVuIGl0IGlzIG5vdCBsaW1pdGVkXG4gICAqL1xuICBnZXRDb25maWd1cmVkTGF5ZXJDb3VudChidWZmZXJVc2U6IEJ1ZmZlclVzZUVudW0pOiBDb3VudCB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKGJ1ZmZlclVzZSA9PT0gQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSkge1xuICAgICAgcmV0dXJuIHRoaXMuX19idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVJbnN0YW5jZURhdGFVc2FnZS5sZW5ndGg7XG4gICAgfVxuICAgIGlmIChidWZmZXJVc2UgPT09IEJ1ZmZlclVzZS5HUFVWZXJ0ZXhEYXRhKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2J1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVVZlcnRleERhdGFVc2FnZS5sZW5ndGg7XG4gICAgfVxuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY291bnQgb2YgdGhlIGJ1ZmZlciBsYXllcnMgZm9yIHRoZSBzcGVjaWZpZWQgYnVmZmVyIHVzZSB0eXBlLlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIGdldCB0aGUgY291bnQgb2YgbGF5ZXJzIG9mXG4gICAqIEByZXR1cm5zIFRoZSBjb3VudCBvZiB0aGUgYnVmZmVyIGxheWVyc1xuICAgKi9cbiAgZ2V0TGF5ZXJDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlOiBCdWZmZXJVc2VFbnVtKTogQ291bnQge1xuICAgIGNvbnN0IGNvdW50ID0gdGhpcy5fX2NvdW50T2ZUaGVCdWZmZXJVc2FnZU1hcC5nZXQoYnVmZmVyVXNlKTtcbiAgICBpZiAoY291bnQgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGNvdW50O1xuICAgIH1cblxuICAgIHRoaXMuX19jb3VudE9mVGhlQnVmZmVyVXNhZ2VNYXAuc2V0KGJ1ZmZlclVzZSwgMCk7XG5cbiAgICByZXR1cm4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbmNyZW1lbnRzIHRoZSBjb3VudCBvZiB0aGUgYnVmZmVyIGxheWVycyBmb3IgdGhlIHNwZWNpZmllZCBidWZmZXIgdXNlIHR5cGUuXG4gICAqIEBwYXJhbSBidWZmZXJVc2UgLSBUaGUgdHlwZSBvZiBidWZmZXIgdG8gaW5jcmVtZW50IHRoZSBjb3VudCBvZiBsYXllcnMgb2ZcbiAgICovXG4gIGluY3JlbWVudENvdW50T2ZUaGVCdWZmZXJVc2FnZShidWZmZXJVc2U6IEJ1ZmZlclVzZUVudW0pOiB2b2lkIHtcbiAgICBjb25zdCBjb3VudCA9IHRoaXMuX19jb3VudE9mVGhlQnVmZmVyVXNhZ2VNYXAuZ2V0KGJ1ZmZlclVzZSk7XG4gICAgaWYgKGNvdW50ID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19jb3VudE9mVGhlQnVmZmVyVXNhZ2VNYXAuc2V0KGJ1ZmZlclVzZSwgMSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5fX2NvdW50T2ZUaGVCdWZmZXJVc2FnZU1hcC5zZXQoYnVmZmVyVXNlLCBjb3VudCArIDEpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpemVzIG9mIHRoZSBidWZmZXJzIGZvciB0aGUgc3BlY2lmaWVkIGJ1ZmZlciB1c2UgdHlwZS5cbiAgICogQHBhcmFtIGJ1ZmZlclVzZSAtIFRoZSB0eXBlIG9mIGJ1ZmZlciB0byBnZXQgdGhlIHNpemVzIG9mXG4gICAqIEByZXR1cm5zIFRoZSBzaXplcyBvZiB0aGUgYnVmZmVycyBpbiBieXRlc1xuICAgKi9cbiAgZ2V0U2l6ZXNPZlRoZUJ1ZmZlcnMoYnVmZmVyVXNlOiBCdWZmZXJVc2VFbnVtKTogQnl0ZVtdIHtcbiAgICBjb25zdCBzaXplczogQnl0ZVtdID0gW107XG4gICAgY29uc3QgYnVmZmVyQ291bnQgPSB0aGlzLmdldExheWVyQ291bnRPZlRoZUJ1ZmZlclVzYWdlKGJ1ZmZlclVzZSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBidWZmZXJDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBidWZmZXIgPSB0aGlzLmdldEJ1ZmZlcihidWZmZXJVc2UsIGkpO1xuICAgICAgaWYgKGJ1ZmZlciA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgc2l6ZXMucHVzaChidWZmZXIuYnl0ZUxlbmd0aCk7XG4gICAgfVxuICAgIHJldHVybiBzaXplcztcbiAgfVxuXG4gIGdldEJ1ZmZlcnMoYnVmZmVyVXNlOiBCdWZmZXJVc2VFbnVtKTogQnVmZmVyW10ge1xuICAgIGNvbnN0IGJ1ZmZlcnM6IEJ1ZmZlcltdID0gW107XG4gICAgY29uc3QgYnVmZmVyQ291bnQgPSB0aGlzLmdldExheWVyQ291bnRPZlRoZUJ1ZmZlclVzYWdlKGJ1ZmZlclVzZSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBidWZmZXJDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBidWZmZXIgPSB0aGlzLmdldEJ1ZmZlcihidWZmZXJVc2UsIGkpO1xuICAgICAgaWYgKGJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICAgIGJ1ZmZlcnMucHVzaChidWZmZXIpO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gYnVmZmVycztcbiAgfVxuICAvKipcbiAgICogR2V0cyB0aGUgYnl0ZSBvZmZzZXQgb2YgdGhlIGV4aXN0aW5nIGJ1ZmZlcnMgZm9yIHRoZSBzcGVjaWZpZWQgYnVmZmVyIHVzZSB0eXBlIGFuZCBpbmRleCBvZiB0aGUgYnVmZmVyIGxheWVyLlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIGdldCB0aGUgYnl0ZSBvZmZzZXQgb2ZcbiAgICogQHBhcmFtIGluZGV4T2ZUaGVCdWZmZXJMYXllciAtIFRoZSBpbmRleCBvZiB0aGUgYnVmZmVyIGxheWVyIHRvIGdldCB0aGUgYnl0ZSBvZmZzZXQgb2ZcbiAgICogQHJldHVybnMgVGhlIGJ5dGUgb2Zmc2V0IG9mIHRoZSBleGlzdGluZyBidWZmZXJzIGluIGJ5dGVzXG4gICAqL1xuICBnZXRCeXRlT2Zmc2V0T2ZFeGlzdGluZ0J1ZmZlcnMoYnVmZmVyVXNlOiBCdWZmZXJVc2VFbnVtLCBpbmRleE9mVGhlQnVmZmVyTGF5ZXI6IEluZGV4KTogQnl0ZSB7XG4gICAgY29uc3Qgc2l6ZXNPZlRoZUJ1ZmZlcnMgPSB0aGlzLmdldFNpemVzT2ZUaGVCdWZmZXJzKGJ1ZmZlclVzZSkuc2xpY2UoMCwgaW5kZXhPZlRoZUJ1ZmZlckxheWVyKTtcbiAgICBjb25zdCBieXRlT2Zmc2V0T2ZFeGlzdGluZ0J1ZmZlcnMgPSBzaXplc09mVGhlQnVmZmVycy5yZWR1Y2UoKGFjYywgc2l6ZSkgPT4gYWNjICsgc2l6ZSwgMCk7XG4gICAgcmV0dXJuIGJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVycztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBmbG9hdCB2YWx1ZXMgZnJvbSB0aGUgY29uY2F0ZW5hdGVkIGxheWVycyBvZiBhIGJ1ZmZlciB1c2FnZS5cbiAgICpcbiAgICogVGhpcyBpcyBpbnRlbmRlZCBmb3IgZGVidWdnaW5nIHRvb2xzLiBUaGUgcmV0dXJuZWQgYXJyYXkgaXMgYSBjb3B5IHdoZW4gdGhlIHJhbmdlXG4gICAqIHNwYW5zIGJ1ZmZlciBsYXllcnMsIGFuZCBhIHZpZXcgaW50byB0aGUgbGF5ZXIgb3RoZXJ3aXNlLlxuICAgKlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIGJ1ZmZlciB1c2FnZSB0byByZWFkXG4gICAqIEBwYXJhbSBieXRlT2Zmc2V0IC0gQnl0ZSBvZmZzZXQgZnJvbSB0aGUgc3RhcnQgb2YgdGhlIGZpcnN0IGxheWVyXG4gICAqIEBwYXJhbSBjb3VudCAtIE51bWJlciBvZiBmbG9hdCB2YWx1ZXMgdG8gcmVhZFxuICAgKiBAcmV0dXJucyBUaGUgcmVhZCB2YWx1ZXMsIG9yIG51bGwgd2hlbiB0aGUgcmFuZ2UgaXMgb3V0c2lkZSB0aGUgYWxsb2NhdGVkIGJ1ZmZlcnNcbiAgICovXG4gIHB1YmxpYyByZWFkRmxvYXQzMkFycmF5KGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSwgYnl0ZU9mZnNldDogQnl0ZSwgY291bnQ6IENvdW50KTogRmxvYXQzMkFycmF5IHwgbnVsbCB7XG4gICAgaWYgKGJ5dGVPZmZzZXQgPCAwIHx8IGNvdW50IDw9IDApIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgICBjb25zdCBidWZmZXJzID0gdGhpcy5nZXRCdWZmZXJzKGJ1ZmZlclVzZSk7XG4gICAgbGV0IHJlbWFpbmluZ0J5dGVPZmZzZXQgPSBieXRlT2Zmc2V0O1xuICAgIGxldCB3cml0dGVuID0gMDtcbiAgICBjb25zdCByZXN1bHQgPSBuZXcgRmxvYXQzMkFycmF5KGNvdW50KTtcblxuICAgIGZvciAoY29uc3QgYnVmZmVyIG9mIGJ1ZmZlcnMpIHtcbiAgICAgIGNvbnN0IGxheWVyQnl0ZUxlbmd0aCA9IGJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgICAgaWYgKHJlbWFpbmluZ0J5dGVPZmZzZXQgPj0gbGF5ZXJCeXRlTGVuZ3RoKSB7XG4gICAgICAgIHJlbWFpbmluZ0J5dGVPZmZzZXQgLT0gbGF5ZXJCeXRlTGVuZ3RoO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGF2YWlsYWJsZUZsb2F0cyA9IE1hdGguZmxvb3IoKGxheWVyQnl0ZUxlbmd0aCAtIHJlbWFpbmluZ0J5dGVPZmZzZXQpIC8gNCk7XG4gICAgICBjb25zdCBmbG9hdHNUb1JlYWQgPSBNYXRoLm1pbihhdmFpbGFibGVGbG9hdHMsIGNvdW50IC0gd3JpdHRlbik7XG4gICAgICBpZiAoZmxvYXRzVG9SZWFkID4gMCkge1xuICAgICAgICBjb25zdCBhbGlnbmVkQnl0ZU9mZnNldCA9IE1hdGguZmxvb3IocmVtYWluaW5nQnl0ZU9mZnNldCAvIDQpICogNDtcbiAgICAgICAgY29uc3Qgc291cmNlID0gbmV3IEZsb2F0MzJBcnJheShidWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSwgYWxpZ25lZEJ5dGVPZmZzZXQsIGZsb2F0c1RvUmVhZCk7XG4gICAgICAgIHJlc3VsdC5zZXQoc291cmNlLCB3cml0dGVuKTtcbiAgICAgICAgd3JpdHRlbiArPSBmbG9hdHNUb1JlYWQ7XG4gICAgICB9XG4gICAgICByZW1haW5pbmdCeXRlT2Zmc2V0ID0gMDtcbiAgICAgIGlmICh3cml0dGVuID49IGNvdW50KSB7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB3cml0dGVuID49IGNvdW50ID8gcmVzdWx0IDogbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBQcmludHMgbWVtb3J5IHVzYWdlIHN0YXRpc3RpY3MgZm9yIGFsbCBtYW5hZ2VkIGJ1ZmZlcnMgdG8gdGhlIGNvbnNvbGUuXG4gICAqIFNob3dzIHVzZWQgYnl0ZXMsIHRvdGFsIGJ5dGVzLCBhbmQgdXNhZ2UgcGVyY2VudGFnZSBmb3IgZWFjaCBidWZmZXIgdHlwZS5cbiAgICovXG4gIHB1YmxpYyBwcmludE1lbW9yeVVzYWdlKCkge1xuICAgIGNvbnNvbGUubG9nKCdNZW1vcnkgVXNhZ2UgaW4gTWVtb3J5IE1hbmFnZXJcXG4nKTtcblxuICAgIGNvbnN0IHByaW50QnVmZmVyVXNhZ2UgPSAoYnVmZmVyVXNlOiBCdWZmZXJVc2VFbnVtKTogdm9pZCA9PiB7XG4gICAgICBjb25zdCBidWZmZXJDb3VudCA9IHRoaXMuZ2V0TGF5ZXJDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlKTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYnVmZmVyQ291bnQ7IGkrKykge1xuICAgICAgICBjb25zdCBidWZmZXIgPSB0aGlzLmdldEJ1ZmZlcihidWZmZXJVc2UsIGkpO1xuICAgICAgICBpZiAoYnVmZmVyID09IG51bGwpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBjb25zb2xlLmxvZyhcbiAgICAgICAgICBgJHtidWZmZXJVc2Uuc3RyfSAke2l9OiAke2J1ZmZlci50YWtlblNpemVJbkJ5dGV9IGJ5dGUgb2YgJHtidWZmZXIuYnl0ZUxlbmd0aH0gYnl0ZXMuICgkeyhidWZmZXIudGFrZW5TaXplSW5CeXRlIC8gYnVmZmVyLmJ5dGVMZW5ndGgpICogMTAwfSAlKSBgXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfTtcblxuICAgIHByaW50QnVmZmVyVXNhZ2UoQnVmZmVyVXNlLkNQVUdlbmVyaWMpO1xuICAgIHByaW50QnVmZmVyVXNhZ2UoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSk7XG4gICAgcHJpbnRCdWZmZXJVc2FnZShCdWZmZXJVc2UuR1BVVmVydGV4RGF0YSk7XG4gIH1cblxuICAvKipcbiAgICogRHVtcHMgdGhlIGNvbnRlbnRzIG9mIGEgYnVmZmVyIHRvIGEgZG93bmxvYWRhYmxlIGZpbGUgZm9yIGRlYnVnZ2luZyBwdXJwb3Nlcy5cbiAgICogQHBhcmFtIGJ1ZmZlclVzZSAtIFRoZSB0eXBlIG9mIGJ1ZmZlciB0byBkdW1wXG4gICAqL1xuICBwdWJsaWMgZHVtcEJ1ZmZlcihidWZmZXJVc2U6IEJ1ZmZlclVzZUVudW0pOiB2b2lkIHtcbiAgICBjb25zdCBidWZmZXJDb3VudCA9IHRoaXMuZ2V0TGF5ZXJDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJ1ZmZlckNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IGJ1ZmZlciA9IHRoaXMuZ2V0QnVmZmVyKGJ1ZmZlclVzZSwgaSk7XG4gICAgICBpZiAoYnVmZmVyID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBNaXNjVXRpbC5kb3dubG9hZEFycmF5QnVmZmVyKGJ1ZmZlclVzZS5zdHIgKyBpLCBidWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIGFsbCBhbGxvY2F0ZWQgYnVmZmVycyBhbmQgY2xlYXJzIGludGVybmFsIHN0YXRlLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBjbGVhcnMgYWxsIGJ1ZmZlciBtYXBzIGFuZCByZXNldHMgdGhlIGJ1ZmZlciB1c2FnZSBjb3VudGVycy5cbiAgICogQWZ0ZXIgY2FsbGluZyB0aGlzIG1ldGhvZCwgdGhlIE1lbW9yeU1hbmFnZXIgc2hvdWxkIG5vdCBiZSB1c2VkLlxuICAgKi9cbiAgcHVibGljIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgLy8gQ2xlYXIgYWxsIGJ1ZmZlcnNcbiAgICB0aGlzLl9fYnVmZmVycy5jbGVhcigpO1xuXG4gICAgLy8gUmVzZXQgYWxsIGJ1ZmZlciB1c2FnZSBjb3VudHNcbiAgICB0aGlzLl9fY291bnRPZlRoZUJ1ZmZlclVzYWdlTWFwLmNsZWFyKCk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFDQSxTQUFTLGlCQUFxQztBQUM5QyxTQUFTLGNBQWM7QUFDdkIsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxnQkFBZ0I7QUFTbEIsSUFBTSxnQkFBTixNQUFNLGVBQWM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUEyQmpCLFlBQVksUUFBZ0IsdUJBQTZCO0FBekJqRSxTQUFRQSxLQUFpRSxvQkFBSSxJQUFJO0FBQ2pGLFNBQVFDLEtBQXdELG9CQUFJLElBQUk7QUFDeEUsU0FBUUMsS0FBZ0M7QUFnQnhDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxTQUFRQyxLQUFrRCxDQUFDLElBQUksRUFBRTtBQVEvRCxTQUFLQyxJQUFXO0FBQ2hCLFNBQUtDLEtBQ0gsT0FBTyxPQUFPO0FBQ2hCLFNBQUtILEtBQTBCO0FBQUEsRUFDakM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLE9BQU8sMkJBQTJCLFFBQWdCLHVCQUE2QjtBQUM3RSxXQUFPLElBQUksZUFBYyxRQUFRLHFCQUFxQjtBQUFBLEVBQ3hEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT1FJLEdBQTBCLFlBQW9CO0FBQ3BELFdBQU8sY0FBYyxhQUFhLE1BQU0sSUFBSSxJQUFJLElBQUssYUFBYTtBQUFBLEVBQ3BFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRUUMsR0FBZSxXQUEwQjtBQUMvQyxVQUFNLFFBQVEsS0FBSyw4QkFBOEIsU0FBUztBQUMxRCxVQUFNLHVCQUF1QixLQUFLLHdCQUF3QixTQUFTO0FBQ25FLFFBQUkseUJBQXlCLFVBQWEsU0FBUyxzQkFBc0I7QUFHdkUsWUFBTSxJQUFJO0FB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QUE7QUFBQSxFQU1PLFdBQVcsV0FBZ0M7QUFDaEQsVUFBTSxjQUFjLEtBQUssOEJBQThCLFNBQVM7QUFDaEUsYUFBUyxJQUFJLEdBQUcsSUFBSSxhQUFhLEtBQUs7QUFDcEMsWUFBTSxTQUFTLEtBQUssVUFBVSxXQUFXLENBQUM7QUFDMUMsVUFBSSxVQUFVLE1BQU07QUFDbEI7QUFBQSxNQUNGO0FBQ0EsZUFBUyxvQkFBb0IsVUFBVSxNQUFNLEdBQUcsT0FBTyxlQUFlLENBQUM7QUFBQSxJQUN6RTtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU08sVUFBZ0I7QUFFckIsU0FBS0QsR0FBVSxNQUFNO0FBR3JCLFNBQUtDLEdBQTJCLE1BQU07QUFBQSxFQUN4QztBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2J1ZmZlcnMiLCAiX19jb3VudE9mVGhlQnVmZmVyVXNhZ2VNYXAiLCAiX19tYXhHUFVEYXRhU3RvcmFnZVNpemUiLCAiX19idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVWZXJ0ZXhEYXRhVXNhZ2UiLCAiX19lbmdpbmUiLCAiX19idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVJbnN0YW5jZURhdGFVc2FnZSIsICJfX21ha2VNdWx0aXBsZU9mNGJ5dGVTaXplIiwgIl9fY3JlYXRlQnVmZmVyIiwgIl9faXNMYXllckFkZHJlc3NlZEJ1ZmZlclVzZSJdCn0K
