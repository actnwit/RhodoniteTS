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
    this.hj = /* @__PURE__ */ new Map();
    this.ij = /* @__PURE__ */ new Map();
    this.jj = 0;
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
    this.mj = [8 / 32];
    this.c = engine;
    this.kj = engine.config.bufferSizeDivisionRatiosForGPUInstanceDataUsage;
    this.jj = maxGPUDataStorageSize;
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
  oj(memorySize) {
    return memorySize + (memorySize % 4 === 0 ? 0 : 4 - memorySize % 4);
  }
  /**
   * Creates a new buffer for the specified buffer use type.
   * Sets appropriate byte alignment based on buffer type (4 bytes for CPU, 16 bytes for GPU).
   * @param bufferUse - The type of buffer to create
   * @returns The newly created Buffer instance
   */
  lj(bufferUse) {
    const count = this.getLayerCountOfTheBufferUsage(bufferUse);
    let rawMemorySize = this.jj * 1 / 16;
    if (bufferUse === BufferUse.GPUInstanceData) {
      rawMemorySize = this.jj * this.kj[count];
    } else if (bufferUse === BufferUse.GPUVertexData) {
      rawMemorySize = this.jj * this.mj[count];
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
    let bufferMap = this.hj.get(bufferUse);
    if (bufferMap == null) {
      bufferMap = /* @__PURE__ */ new Map();
      this.hj.set(bufferUse, bufferMap);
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
    const bufferMap = this.hj.get(bufferUse);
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
      return this.lj(bufferUse);
    }
    let buffer = this.getBuffer(bufferUse, Math.min(requireIndexOfTheBufferLayer, currentBufferLayerCount - 1));
    return buffer != null ? buffer : this.lj(bufferUse);
  }
  /**
   * Checks whether a buffer use takes part in the GPU data layout, where buffers are addressed
   * by their layer index (for example the byte offsets of the WebGL data texture).
   * @param bufferUse - The type of buffer to check
   * @returns True when buffers of this use are registered as layers of the buffer use
   */
  static nj(bufferUse) {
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
    const isLayerAddressed = _MemoryManager.nj(bufferUse);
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
    let bufferMap = this.hj.get(bufferUse);
    if (bufferMap == null) {
      bufferMap = /* @__PURE__ */ new Map();
      this.hj.set(bufferUse, bufferMap);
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
   * Gets the count of the buffer layers for the specified buffer use type.
   * @param bufferUse - The type of buffer to get the count of layers of
   * @returns The count of the buffer layers
   */
  getLayerCountOfTheBufferUsage(bufferUse) {
    const count = this.ij.get(bufferUse);
    if (count != null) {
      return count;
    }
    this.ij.set(bufferUse, 0);
    return 0;
  }
  /**
   * Increments the count of the buffer layers for the specified buffer use type.
   * @param bufferUse - The type of buffer to increment the count of layers of
   */
  incrementCountOfTheBufferUsage(bufferUse) {
    const count = this.ij.get(bufferUse);
    if (count == null) {
      this.ij.set(bufferUse, 1);
      return;
    }
    this.ij.set(bufferUse, count + 1);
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
    this.hj.clear();
    this.ij.clear();
  }
};
export {
  MemoryManager
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29yZS9NZW1vcnlNYW5hZ2VyLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IEJ5dGUsIENvdW50LCBJbmRleCB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IEJ1ZmZlclVzZSwgdHlwZSBCdWZmZXJVc2VFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQnVmZmVyVXNlJztcbmltcG9ydCB7IEJ1ZmZlciB9IGZyb20gJy4uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IE1pc2NVdGlsIH0gZnJvbSAnLi4vbWlzYy9NaXNjVXRpbCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuXG4vKipcbiAqIE1lbW9yeU1hbmFnZXIgaXMgYSBzaW5nbGV0b24gY2xhc3MgdGhhdCBtYW5hZ2VzIHRoZSBtZW1vcnkgYWxsb2NhdGlvbiBhbmQgYnVmZmVycyBmb3IgdGhlIFJob2Rvbml0ZSBsaWJyYXJ5LlxuICogSXQgaGFuZGxlcyBkaWZmZXJlbnQgdHlwZXMgb2YgYnVmZmVycyBpbmNsdWRpbmcgQ1BVIGdlbmVyaWMgZGF0YSwgR1BVIGluc3RhbmNlIGRhdGEsIGFuZCBHUFUgdmVydGV4IGRhdGEuXG4gKi9cblxudHlwZSBJbmRleE9mQnVmZmVyTGF5ZXIgPSBJbmRleDtcbmV4cG9ydCBjbGFzcyBNZW1vcnlNYW5hZ2VyIHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fYnVmZmVyczogTWFwPEJ1ZmZlclVzZUVudW0sIE1hcDxJbmRleE9mQnVmZmVyTGF5ZXIsIEJ1ZmZlcj4+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fY291bnRPZlRoZUJ1ZmZlclVzYWdlTWFwOiBNYXA8QnVmZmVyVXNlRW51bSwgQ291bnQ+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fbWF4R1BVRGF0YVN0b3JhZ2VTaXplOiBCeXRlID0gMDtcbiAgcHJpdmF0ZSBfX2J1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVUluc3RhbmNlRGF0YVVzYWdlO1xuICAvLyBwcml2YXRlIF9fYnVmZmVyU2l6ZURpdmlzaW9uUmF0aW9zRm9yR1BVSW5zdGFuY2VEYXRhVXNhZ2UgPSBbXG4gIC8vICAgMSAvIDgxOTIsXG4gIC8vICAgMSAvIDQwOTYsXG4gIC8vICAgMSAvIDIwNDgsXG4gIC8vICAgMSAvIDEwMjQsXG4gIC8vICAgMSAvIDUxMixcbiAgLy8gICAxIC8gMjU2LFxuICAvLyAgIDEgLyAxMjgsXG4gIC8vICAgMSAvIDY0LFxuICAvLyAgIDEgLyAzMixcbiAgLy8gICAxIC8gMTYsXG4gIC8vICAgMyAvIDE2LFxuICAvLyAgIDggLyAxNixcbiAgLy8gXTtcbiAgcHJpdmF0ZSBfX2J1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVVZlcnRleERhdGFVc2FnZSA9IFs4IC8gMzJdO1xuXG4gIC8qKlxuICAgKiBQcml2YXRlIGNvbnN0cnVjdG9yIHRvIGVuc3VyZSBzaW5nbGV0b24gcGF0dGVybi5cbiAgICogSW5pdGlhbGl6ZXMgbWVtb3J5IHNpemUgcmF0aW9zIGZvciBkaWZmZXJlbnQgYnVmZmVyIHR5cGVzLlxuICAgKiBAcGFyYW0gbWF4R1BVRGF0YVN0b3JhZ2VTaXplIC0gVGhlIG1heGltdW0gR1BVIGRhdGEgc3RvcmFnZSBzaXplIGluIGJ5dGVzXG4gICAqL1xuICBwcml2YXRlIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lLCBtYXhHUFVEYXRhU3RvcmFnZVNpemU6IEJ5dGUpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX19idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVJbnN0YW5jZURhdGFVc2FnZSA9XG4gICAgICBlbmdpbmUuY29uZmlnLmJ1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVUluc3RhbmNlRGF0YVVzYWdlO1xuICAgIHRoaXMuX19tYXhHUFVEYXRhU3RvcmFnZVNpemUgPSBtYXhHUFVEYXRhU3RvcmFnZVNpemU7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIE1lbW9yeU1hbmFnZXIgaW5zdGFuY2UgaWYgaXQgZG9lc24ndCBleGlzdCwgb3IgcmV0dXJucyB0aGUgZXhpc3RpbmcgaW5zdGFuY2UuXG4gICAqIFRoaXMgbWV0aG9kIGVuZm9yY2VzIHRoZSBzaW5nbGV0b24gcGF0dGVybi5cbiAgICogQHBhcmFtIG1heEdQVURhdGFTdG9yYWdlU2l6ZSAtIFRoZSBtYXhpbXVtIEdQVSBkYXRhIHN0b3JhZ2Ugc2l6ZSBpbiBieXRlc1xuICAgKiBAcmV0dXJucyBUaGUgTWVtb3J5TWFuYWdlciBzaW5nbGV0b24gaW5zdGFuY2VcbiAgICovXG4gIHN0YXRpYyBjcmVhdGVJbnN0YW5jZUlmTm90Q3JlYXRlZChlbmdpbmU6IEVuZ2luZSwgbWF4R1BVRGF0YVN0b3JhZ2VTaXplOiBCeXRlKSB7XG4gICAgcmV0dXJuIG5ldyBNZW1vcnlNYW5hZ2VyKGVuZ2luZSwgbWF4R1BVRGF0YVN0b3JhZ2VTaXplKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFbnN1cmVzIHRoZSBtZW1vcnkgc2l6ZSBpcyBhIG11bHRpcGxlIG9mIDQgYnl0ZXMgZm9yIHByb3BlciBhbGlnbm1lbnQuXG4gICAqIEBwYXJhbSBtZW1vcnlTaXplIC0gVGhlIG9yaWdpbmFsIG1lbW9yeSBzaXplIGluIGJ5dGVzXG4gICAqIEByZXR1cm5zIFRoZSBhZGp1c3RlZCBtZW1vcnkgc2l6ZSB0aGF0IGlzIGEgbXVsdGlwbGUgb2YgNCBieXRlc1xuICAgKi9cbiAgcHJpdmF0ZSBfX21ha2VNdWx0aXBsZU9mNGJ5dGVTaXplKG1lbW9yeVNpemU6IG51bWJlcikge1xuICAgIHJldHVybiBtZW1vcnlTaXplICsgKG1lbW9yeVNpemUgJSA0ID09PSAwID8gMCA6IDQgLSAobWVtb3J5U2l6ZSAlIDQpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IGJ1ZmZlciBmb3IgdGhlIHNwZWNpZmllZCBidWZmZXIgdXNlIHR5cGUuXG4gICAqIFNldHMgYXBwcm9wcmlhdGUgYnl0ZSBhbGlnbm1lbnQgYmFzZWQgb24gYnVmZmVyIHR5cGUgKDQgYnl0ZXMgZm9yIENQVSwgMTYgYnl0ZXMgZm9yIEdQVSkuXG4gICAqIEBwYXJhbSBidWZmZXJVc2UgLSBUaGUgdHlwZSBvZiBidWZmZXIgdG8gY3JlYXRlXG4gICAqIEByZXR1cm5zIFRoZSBuZXdseSBjcmVhdGVkIEJ1ZmZlciBpbnN0YW5jZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZUJ1ZmZlcihidWZmZXJVc2U6IEJ1ZmZlclVzZUVudW0pIHtcbiAgICBjb25zdCBjb3VudCA9IHRoaXMuZ2V0TGF5ZXJDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlKTtcbiAgICBsZXQgcmF3TWVtb3J5U2l6ZSA9ICh0aGlzLl9fbWF4R1BVRGF0YVN0b3JhZ2VTaXplICogMSkgLyAxNjtcbiAgICBpZiAoYnVmZmVyVXNlID09PSBCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhKSB7XG4gICAgICByYXdNZW1vcnlTaXplID0gdGhpcy5fX21heEdQVURhdGFTdG9yYWdlU2l6ZSAqIHRoaXMuX19idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVJbnN0YW5jZURhdGFVc2FnZVtjb3VudF07XG4gICAgfSBlbHNlIGlmIChidWZmZXJVc2UgPT09IEJ1ZmZlclVzZS5HUFVWZXJ0ZXhEYXRhKSB7XG4gICAgICByYXdNZW1vcnlTaXplID0gdGhpcy5fX21heEdQVURhdGFTdG9yYWdlU2l6ZSAqIHRoaXMuX19idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVWZXJ0ZXhEYXRhVXNhZ2VbY291bnRdO1xuICAgIH1cbiAgICBjb25zdCBtZW1vcnlTaXplID0gTWF0aC5mbG9vcihyYXdNZW1vcnlTaXplIC8gMTYpICogMTY7XG4gICAgY29uc3QgYXJyYXlCdWZmZXIgPSBuZXcgQXJyYXlCdWZmZXIobWVtb3J5U2l6ZSk7XG5cbiAgICBsZXQgYnl0ZUFsaWduID0gNDtcbiAgICBpZiAoYnVmZmVyVXNlID09PSBCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhIHx8IGJ1ZmZlclVzZSA9PT0gQnVmZmVyVXNlLkdQVVZlcnRleERhdGEpIHtcbiAgICAgIGJ5dGVBbGlnbiA9IDE2O1xuICAgIH1cblxuICAgIGNvbnN0IGJ1ZmZlciA9IG5ldyBCdWZmZXIoe1xuICAgICAgYnl0ZUxlbmd0aDogYXJyYXlCdWZmZXIuYnl0ZUxlbmd0aCxcbiAgICAgIGJ1ZmZlcjogYXJyYXlCdWZmZXIsXG4gICAgICBuYW1lOiBidWZmZXJVc2Uuc3RyLFxuICAgICAgYnl0ZUFsaWduOiBieXRlQWxpZ24sXG4gICAgICBidWZmZXJVc2FnZTogYnVmZmVyVXNlLFxuICAgICAgaW5kZXhPZlRoZUJ1ZmZlclVzYWdlOiBjb3VudCxcbiAgICB9KTtcblxuICAgIC8vIGFkZCB0aGUgYnVmZmVyIHRvIHRoZSBidWZmZXIgbWFwXG4gICAgbGV0IGJ1ZmZlck1hcCA9IHRoaXMuX19idWZmZXJzLmdldChidWZmZXJVc2UpO1xuICAgIGlmIChidWZmZXJNYXAgPT0gbnVsbCkge1xuICAgICAgYnVmZmVyTWFwID0gbmV3IE1hcCgpO1xuICAgICAgdGhpcy5fX2J1ZmZlcnMuc2V0KGJ1ZmZlclVzZSwgYnVmZmVyTWFwKTtcbiAgICB9XG4gICAgYnVmZmVyTWFwLnNldChjb3VudCwgYnVmZmVyKTtcblxuICAgIC8vIGluY3JlbWVudCB0aGUgY291bnQgb2YgdGhlIGJ1ZmZlciB1c2FnZVxuICAgIHRoaXMuaW5jcmVtZW50Q291bnRPZlRoZUJ1ZmZlclVzYWdlKGJ1ZmZlclVzZSk7XG5cbiAgICByZXR1cm4gYnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyBhbiBleGlzdGluZyBidWZmZXIgZm9yIHRoZSBzcGVjaWZpZWQgYnVmZmVyIHVzZSB0eXBlLlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIHJldHJpZXZlXG4gICAqIEByZXR1cm5zIFRoZSBCdWZmZXIgaW5zdGFuY2UgaWYgaXQgZXhpc3RzLCB1bmRlZmluZWQgb3RoZXJ3aXNlXG4gICAqL1xuICBwdWJsaWMgZ2V0QnVmZmVyKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSwgaW5kZXhPZlRoZUJ1ZmZlckxheWVyPzogSW5kZXgpOiBCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IGJ1ZmZlck1hcCA9IHRoaXMuX19idWZmZXJzLmdldChidWZmZXJVc2UpO1xuICAgIGlmIChidWZmZXJNYXAgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3QgY291bnQgPSBpbmRleE9mVGhlQnVmZmVyTGF5ZXIgPz8gdGhpcy5nZXRBY3RpdmVCdWZmZXJMYXllckluZGV4T2ZUaGVCdWZmZXJVc2FnZShidWZmZXJVc2UpO1xuICAgIHJldHVybiBidWZmZXJNYXAuZ2V0KGNvdW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFuIGV4aXN0aW5nIGJ1ZmZlciBvciBjcmVhdGVzIGEgbmV3IG9uZSBpZiBpdCBkb2Vzbid0IGV4aXN0LlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIHJldHJpZXZlIG9yIGNyZWF0ZVxuICAgKiBAcGFyYW0gcmVxdWlyZUluZGV4T2ZUaGVCdWZmZXJMYXllciAtIFRoZSBpbmRleCBvZiB0aGUgYnVmZmVyIGxheWVyIHRvIHJldHJpZXZlIG9yIGNyZWF0ZVxuICAgKiBAcmV0dXJucyBUaGUgQnVmZmVyIGluc3RhbmNlIChleGlzdGluZyBvciBuZXdseSBjcmVhdGVkKVxuICAgKi9cbiAgcHVibGljIGNyZWF0ZU9yR2V0QnVmZmVyKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSwgcmVxdWlyZUluZGV4T2ZUaGVCdWZmZXJMYXllcjogSW5kZXggPSAwKTogQnVmZmVyIHtcbiAgICBjb25zdCBjdXJyZW50QnVmZmVyTGF5ZXJDb3VudCA9IHRoaXMuZ2V0TGF5ZXJDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlKTtcbiAgICBpZiAocmVxdWlyZUluZGV4T2ZUaGVCdWZmZXJMYXllciA+PSBjdXJyZW50QnVmZmVyTGF5ZXJDb3VudCkge1xuICAgICAgcmV0dXJuIHRoaXMuX19jcmVhdGVCdWZmZXIoYnVmZmVyVXNlKTtcbiAgICB9XG4gICAgbGV0IGJ1ZmZlciA9IHRoaXMuZ2V0QnVmZmVyKGJ1ZmZlclVzZSwgTWF0aC5taW4ocmVxdWlyZUluZGV4T2ZUaGVCdWZmZXJMYXllciwgY3VycmVudEJ1ZmZlckxheWVyQ291bnQgLSAxKSk7XG4gICAgcmV0dXJuIGJ1ZmZlciA/PyB0aGlzLl9fY3JlYXRlQnVmZmVyKGJ1ZmZlclVzZSk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIHdoZXRoZXIgYSBidWZmZXIgdXNlIHRha2VzIHBhcnQgaW4gdGhlIEdQVSBkYXRhIGxheW91dCwgd2hlcmUgYnVmZmVycyBhcmUgYWRkcmVzc2VkXG4gICAqIGJ5IHRoZWlyIGxheWVyIGluZGV4IChmb3IgZXhhbXBsZSB0aGUgYnl0ZSBvZmZzZXRzIG9mIHRoZSBXZWJHTCBkYXRhIHRleHR1cmUpLlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIGNoZWNrXG4gICAqIEByZXR1cm5zIFRydWUgd2hlbiBidWZmZXJzIG9mIHRoaXMgdXNlIGFyZSByZWdpc3RlcmVkIGFzIGxheWVycyBvZiB0aGUgYnVmZmVyIHVzZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19pc0xheWVyQWRkcmVzc2VkQnVmZmVyVXNlKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSkge1xuICAgIHJldHVybiBidWZmZXJVc2UgPT09IEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEgfHwgYnVmZmVyVXNlID09PSBCdWZmZXJVc2UuR1BVVmVydGV4RGF0YTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgYnVmZmVyIG9uLWRlbWFuZCB3aXRoIGN1c3RvbSBzaXplIGFuZCBhbGlnbm1lbnQgZm9yIGEgc3BlY2lmaWMgb2JqZWN0LlxuICAgKlxuICAgKiBPbmx5IGJ1ZmZlciB1c2VzIHRoYXQgdGFrZSBwYXJ0IGluIHRoZSBHUFUgZGF0YSBsYXlvdXQgKGBHUFVJbnN0YW5jZURhdGFgIGFuZFxuICAgKiBgR1BVVmVydGV4RGF0YWApIGFyZSByZWdpc3RlcmVkIGFzIGEgbmV3IGxheWVyIG9mIHRoZSBidWZmZXIgdXNlLiBUaGUgcmVuZGVyZXIgYWRkcmVzc2VzIHRob3NlXG4gICAqIGxheWVycyBieSBpbmRleCAodGhlIGRhdGEgdGV4dHVyZSBieXRlIG9mZnNldHMpLCBzbyB0aGV5IHN0YXkgcmVnaXN0ZXJlZCB1bnRpbCB0aGUgZW5naW5lIGlzXG4gICAqIGRlc3Ryb3llZC5cbiAgICpcbiAgICogQW55IG90aGVyIGJ1ZmZlciB1c2UgKGZvciBleGFtcGxlIGBDUFVHZW5lcmljYCBnZW9tZXRyeSBkYXRhKSBpcyBub3QgcGFydCBvZiB0aGUgR1BVIGxheW91dC5cbiAgICogU3VjaCBhIGJ1ZmZlciBpcyByZXR1cm5lZCB3aXRob3V0IGJlaW5nIHJlZ2lzdGVyZWQsIHNvIGl0IGlzIG93bmVkIGJ5IHRoZSBCdWZmZXJWaWV3cyBhbmRcbiAgICogQWNjZXNzb3JzIGNyZWF0ZWQgZnJvbSBpdCBhbmQgaXMgcmVjbGFpbWVkIGJ5IHRoZSBnYXJiYWdlIGNvbGxlY3RvciB0b2dldGhlciB3aXRoIHRoZSBvYmplY3RcbiAgICogdGhhdCBob2xkcyB0aGVtLiBSZWdpc3RlcmluZyB0aGVtIHVzZWQgdG8ga2VlcCB0aGUgdmVydGV4IGRhdGEgb2YgZXZlcnkgcHJpbWl0aXZlIGFsaXZlIGZvclxuICAgKiB0aGUgd2hvbGUgc2Vzc2lvbiBldmVuIGFmdGVyIHRoZSBwcmltaXRpdmUgd2FzIGRlc3Ryb3llZCAoaXNzdWUgIzE4NDYpLlxuICAgKlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIGNyZWF0ZVxuICAgKiBAcGFyYW0gc2l6ZSAtIFRoZSBzaXplIG9mIHRoZSBidWZmZXIgaW4gYnl0ZXNcbiAgICogQHBhcmFtIGJ5dGVBbGlnbiAtIFRoZSBieXRlIGFsaWdubWVudCByZXF1aXJlbWVudCBmb3IgdGhlIGJ1ZmZlclxuICAgKiBAcmV0dXJucyBUaGUgbmV3bHkgY3JlYXRlZCBCdWZmZXIgaW5zdGFuY2VcbiAgICovXG4gIHB1YmxpYyBjcmVhdGVCdWZmZXJPbkRlbWFuZChidWZmZXJVc2U6IEJ1ZmZlclVzZUVudW0sIHNpemU6IEJ5dGUsIGJ5dGVBbGlnbjogQnl0ZSkge1xuICAgIGNvbnN0IGFsaWduZWRTaXplID0gRGF0YVV0aWwuYWRkUGFkZGluZ0J5dGVzKHNpemUsIGJ5dGVBbGlnbik7XG4gICAgY29uc3QgYXJyYXlCdWZmZXIgPSBuZXcgQXJyYXlCdWZmZXIoYWxpZ25lZFNpemUpO1xuICAgIGNvbnN0IGlzTGF5ZXJBZGRyZXNzZWQgPSBNZW1vcnlNYW5hZ2VyLl9faXNMYXllckFkZHJlc3NlZEJ1ZmZlclVzZShidWZmZXJVc2UpO1xuICAgIGNvbnN0IGNvdW50ID0gaXNMYXllckFkZHJlc3NlZCA/IHRoaXMuZ2V0TGF5ZXJDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlKSA6IDA7XG4gICAgY29uc3QgYnVmZmVyID0gbmV3IEJ1ZmZlcih7XG4gICAgICBieXRlTGVuZ3RoOiBhcnJheUJ1ZmZlci5ieXRlTGVuZ3RoLFxuICAgICAgYnVmZmVyOiBhcnJheUJ1ZmZlcixcbiAgICAgIG5hbWU6IGJ1ZmZlclVzZS50b1N0cmluZygpLFxuICAgICAgYnl0ZUFsaWduOiBieXRlQWxpZ24sXG4gICAgICBidWZmZXJVc2FnZTogYnVmZmVyVXNlLFxuICAgICAgaW5kZXhPZlRoZUJ1ZmZlclVzYWdlOiBjb3VudCxcbiAgICB9KTtcblxuICAgIGlmICghaXNMYXllckFkZHJlc3NlZCkge1xuICAgICAgcmV0dXJuIGJ1ZmZlcjtcbiAgICB9XG5cbiAgICAvLyBhZGQgdGhlIGJ1ZmZlciB0byB0aGUgYnVmZmVyIG1hcFxuICAgIGxldCBidWZmZXJNYXAgPSB0aGlzLl9fYnVmZmVycy5nZXQoYnVmZmVyVXNlKTtcbiAgICBpZiAoYnVmZmVyTWFwID09IG51bGwpIHtcbiAgICAgIGJ1ZmZlck1hcCA9IG5ldyBNYXAoKTtcbiAgICAgIHRoaXMuX19idWZmZXJzLnNldChidWZmZXJVc2UsIGJ1ZmZlck1hcCk7XG4gICAgfVxuICAgIGJ1ZmZlck1hcC5zZXQoY291bnQsIGJ1ZmZlcik7XG5cbiAgICB0aGlzLmluY3JlbWVudENvdW50T2ZUaGVCdWZmZXJVc2FnZShidWZmZXJVc2UpO1xuICAgIHJldHVybiBidWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5kZXggb2YgdGhlIGFjdGl2ZSBidWZmZXIgbGF5ZXIgZm9yIHRoZSBzcGVjaWZpZWQgYnVmZmVyIHVzZSB0eXBlLlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIGdldCB0aGUgYWN0aXZlIGxheWVyIGluZGV4IG9mXG4gICAqIEByZXR1cm5zIFRoZSBpbmRleCBvZiB0aGUgYWN0aXZlIGJ1ZmZlciBsYXllclxuICAgKi9cbiAgZ2V0QWN0aXZlQnVmZmVyTGF5ZXJJbmRleE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlOiBCdWZmZXJVc2VFbnVtKTogSW5kZXgge1xuICAgIHJldHVybiB0aGlzLmdldExheWVyQ291bnRPZlRoZUJ1ZmZlclVzYWdlKGJ1ZmZlclVzZSkgLSAxO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvdW50IG9mIHRoZSBidWZmZXIgbGF5ZXJzIGZvciB0aGUgc3BlY2lmaWVkIGJ1ZmZlciB1c2UgdHlwZS5cbiAgICogQHBhcmFtIGJ1ZmZlclVzZSAtIFRoZSB0eXBlIG9mIGJ1ZmZlciB0byBnZXQgdGhlIGNvdW50IG9mIGxheWVycyBvZlxuICAgKiBAcmV0dXJucyBUaGUgY291bnQgb2YgdGhlIGJ1ZmZlciBsYXllcnNcbiAgICovXG4gIGdldExheWVyQ291bnRPZlRoZUJ1ZmZlclVzYWdlKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSk6IENvdW50IHtcbiAgICBjb25zdCBjb3VudCA9IHRoaXMuX19jb3VudE9mVGhlQnVmZmVyVXNhZ2VNYXAuZ2V0KGJ1ZmZlclVzZSk7XG4gICAgaWYgKGNvdW50ICE9IG51bGwpIHtcbiAgICAgIHJldHVybiBjb3VudDtcbiAgICB9XG5cbiAgICB0aGlzLl9fY291bnRPZlRoZUJ1ZmZlclVzYWdlTWFwLnNldChidWZmZXJVc2UsIDApO1xuXG4gICAgcmV0dXJuIDA7XG4gIH1cblxuICAvKipcbiAgICogSW5jcmVtZW50cyB0aGUgY291bnQgb2YgdGhlIGJ1ZmZlciBsYXllcnMgZm9yIHRoZSBzcGVjaWZpZWQgYnVmZmVyIHVzZSB0eXBlLlxuICAgKiBAcGFyYW0gYnVmZmVyVXNlIC0gVGhlIHR5cGUgb2YgYnVmZmVyIHRvIGluY3JlbWVudCB0aGUgY291bnQgb2YgbGF5ZXJzIG9mXG4gICAqL1xuICBpbmNyZW1lbnRDb3VudE9mVGhlQnVmZmVyVXNhZ2UoYnVmZmVyVXNlOiBCdWZmZXJVc2VFbnVtKTogdm9pZCB7XG4gICAgY29uc3QgY291bnQgPSB0aGlzLl9fY291bnRPZlRoZUJ1ZmZlclVzYWdlTWFwLmdldChidWZmZXJVc2UpO1xuICAgIGlmIChjb3VudCA9PSBudWxsKSB7XG4gICAgICB0aGlzLl9fY291bnRPZlRoZUJ1ZmZlclVzYWdlTWFwLnNldChidWZmZXJVc2UsIDEpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX19jb3VudE9mVGhlQnVmZmVyVXNhZ2VNYXAuc2V0KGJ1ZmZlclVzZSwgY291bnQgKyAxKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaXplcyBvZiB0aGUgYnVmZmVycyBmb3IgdGhlIHNwZWNpZmllZCBidWZmZXIgdXNlIHR5cGUuXG4gICAqIEBwYXJhbSBidWZmZXJVc2UgLSBUaGUgdHlwZSBvZiBidWZmZXIgdG8gZ2V0IHRoZSBzaXplcyBvZlxuICAgKiBAcmV0dXJucyBUaGUgc2l6ZXMgb2YgdGhlIGJ1ZmZlcnMgaW4gYnl0ZXNcbiAgICovXG4gIGdldFNpemVzT2ZUaGVCdWZmZXJzKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSk6IEJ5dGVbXSB7XG4gICAgY29uc3Qgc2l6ZXM6IEJ5dGVbXSA9IFtdO1xuICAgIGNvbnN0IGJ1ZmZlckNvdW50ID0gdGhpcy5nZXRMYXllckNvdW50T2ZUaGVCdWZmZXJVc2FnZShidWZmZXJVc2UpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYnVmZmVyQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgYnVmZmVyID0gdGhpcy5nZXRCdWZmZXIoYnVmZmVyVXNlLCBpKTtcbiAgICAgIGlmIChidWZmZXIgPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHNpemVzLnB1c2goYnVmZmVyLmJ5dGVMZW5ndGgpO1xuICAgIH1cbiAgICByZXR1cm4gc2l6ZXM7XG4gIH1cblxuICBnZXRCdWZmZXJzKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSk6IEJ1ZmZlcltdIHtcbiAgICBjb25zdCBidWZmZXJzOiBCdWZmZXJbXSA9IFtdO1xuICAgIGNvbnN0IGJ1ZmZlckNvdW50ID0gdGhpcy5nZXRMYXllckNvdW50T2ZUaGVCdWZmZXJVc2FnZShidWZmZXJVc2UpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYnVmZmVyQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgYnVmZmVyID0gdGhpcy5nZXRCdWZmZXIoYnVmZmVyVXNlLCBpKTtcbiAgICAgIGlmIChidWZmZXIgIT0gbnVsbCkge1xuICAgICAgICBidWZmZXJzLnB1c2goYnVmZmVyKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGJ1ZmZlcnM7XG4gIH1cbiAgLyoqXG4gICAqIEdldHMgdGhlIGJ5dGUgb2Zmc2V0IG9mIHRoZSBleGlzdGluZyBidWZmZXJzIGZvciB0aGUgc3BlY2lmaWVkIGJ1ZmZlciB1c2UgdHlwZSBhbmQgaW5kZXggb2YgdGhlIGJ1ZmZlciBsYXllci5cbiAgICogQHBhcmFtIGJ1ZmZlclVzZSAtIFRoZSB0eXBlIG9mIGJ1ZmZlciB0byBnZXQgdGhlIGJ5dGUgb2Zmc2V0IG9mXG4gICAqIEBwYXJhbSBpbmRleE9mVGhlQnVmZmVyTGF5ZXIgLSBUaGUgaW5kZXggb2YgdGhlIGJ1ZmZlciBsYXllciB0byBnZXQgdGhlIGJ5dGUgb2Zmc2V0IG9mXG4gICAqIEByZXR1cm5zIFRoZSBieXRlIG9mZnNldCBvZiB0aGUgZXhpc3RpbmcgYnVmZmVycyBpbiBieXRlc1xuICAgKi9cbiAgZ2V0Qnl0ZU9mZnNldE9mRXhpc3RpbmdCdWZmZXJzKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSwgaW5kZXhPZlRoZUJ1ZmZlckxheWVyOiBJbmRleCk6IEJ5dGUge1xuICAgIGNvbnN0IHNpemVzT2ZUaGVCdWZmZXJzID0gdGhpcy5nZXRTaXplc09mVGhlQnVmZmVycyhidWZmZXJVc2UpLnNsaWNlKDAsIGluZGV4T2ZUaGVCdWZmZXJMYXllcik7XG4gICAgY29uc3QgYnl0ZU9mZnNldE9mRXhpc3RpbmdCdWZmZXJzID0gc2l6ZXNPZlRoZUJ1ZmZlcnMucmVkdWNlKChhY2MsIHNpemUpID0+IGFjYyArIHNpemUsIDApO1xuICAgIHJldHVybiBieXRlT2Zmc2V0T2ZFeGlzdGluZ0J1ZmZlcnM7XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgZmxvYXQgdmFsdWVzIGZyb20gdGhlIGNvbmNhdGVuYXRlZCBsYXllcnMgb2YgYSBidWZmZXIgdXNhZ2UuXG4gICAqXG4gICAqIFRoaXMgaXMgaW50ZW5kZWQgZm9yIGRlYnVnZ2luZyB0b29scy4gVGhlIHJldHVybmVkIGFycmF5IGlzIGEgY29weSB3aGVuIHRoZSByYW5nZVxuICAgKiBzcGFucyBidWZmZXIgbGF5ZXJzLCBhbmQgYSB2aWV3IGludG8gdGhlIGxheWVyIG90aGVyd2lzZS5cbiAgICpcbiAgICogQHBhcmFtIGJ1ZmZlclVzZSAtIFRoZSBidWZmZXIgdXNhZ2UgdG8gcmVhZFxuICAgKiBAcGFyYW0gYnl0ZU9mZnNldCAtIEJ5dGUgb2Zmc2V0IGZyb20gdGhlIHN0YXJ0IG9mIHRoZSBmaXJzdCBsYXllclxuICAgKiBAcGFyYW0gY291bnQgLSBOdW1iZXIgb2YgZmxvYXQgdmFsdWVzIHRvIHJlYWRcbiAgICogQHJldHVybnMgVGhlIHJlYWQgdmFsdWVzLCBvciBudWxsIHdoZW4gdGhlIHJhbmdlIGlzIG91dHNpZGUgdGhlIGFsbG9jYXRlZCBidWZmZXJzXG4gICAqL1xuICBwdWJsaWMgcmVhZEZsb2F0MzJBcnJheShidWZmZXJVc2U6IEJ1ZmZlclVzZUVudW0sIGJ5dGVPZmZzZXQ6IEJ5dGUsIGNvdW50OiBDb3VudCk6IEZsb2F0MzJBcnJheSB8IG51bGwge1xuICAgIGlmIChieXRlT2Zmc2V0IDwgMCB8fCBjb3VudCA8PSAwKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3QgYnVmZmVycyA9IHRoaXMuZ2V0QnVmZmVycyhidWZmZXJVc2UpO1xuICAgIGxldCByZW1haW5pbmdCeXRlT2Zmc2V0ID0gYnl0ZU9mZnNldDtcbiAgICBsZXQgd3JpdHRlbiA9IDA7XG4gICAgY29uc3QgcmVzdWx0ID0gbmV3IEZsb2F0MzJBcnJheShjb3VudCk7XG5cbiAgICBmb3IgKGNvbnN0IGJ1ZmZlciBvZiBidWZmZXJzKSB7XG4gICAgICBjb25zdCBsYXllckJ5dGVMZW5ndGggPSBidWZmZXIuYnl0ZUxlbmd0aDtcbiAgICAgIGlmIChyZW1haW5pbmdCeXRlT2Zmc2V0ID49IGxheWVyQnl0ZUxlbmd0aCkge1xuICAgICAgICByZW1haW5pbmdCeXRlT2Zmc2V0IC09IGxheWVyQnl0ZUxlbmd0aDtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBhdmFpbGFibGVGbG9hdHMgPSBNYXRoLmZsb29yKChsYXllckJ5dGVMZW5ndGggLSByZW1haW5pbmdCeXRlT2Zmc2V0KSAvIDQpO1xuICAgICAgY29uc3QgZmxvYXRzVG9SZWFkID0gTWF0aC5taW4oYXZhaWxhYmxlRmxvYXRzLCBjb3VudCAtIHdyaXR0ZW4pO1xuICAgICAgaWYgKGZsb2F0c1RvUmVhZCA+IDApIHtcbiAgICAgICAgY29uc3QgYWxpZ25lZEJ5dGVPZmZzZXQgPSBNYXRoLmZsb29yKHJlbWFpbmluZ0J5dGVPZmZzZXQgLyA0KSAqIDQ7XG4gICAgICAgIGNvbnN0IHNvdXJjZSA9IG5ldyBGbG9hdDMyQXJyYXkoYnVmZmVyLmdldEFycmF5QnVmZmVyKCksIGFsaWduZWRCeXRlT2Zmc2V0LCBmbG9hdHNUb1JlYWQpO1xuICAgICAgICByZXN1bHQuc2V0KHNvdXJjZSwgd3JpdHRlbik7XG4gICAgICAgIHdyaXR0ZW4gKz0gZmxvYXRzVG9SZWFkO1xuICAgICAgfVxuICAgICAgcmVtYWluaW5nQnl0ZU9mZnNldCA9IDA7XG4gICAgICBpZiAod3JpdHRlbiA+PSBjb3VudCkge1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gd3JpdHRlbiA+PSBjb3VudCA/IHJlc3VsdCA6IG51bGw7XG4gIH1cblxuICAvKipcbiAgICogUHJpbnRzIG1lbW9yeSB1c2FnZSBzdGF0aXN0aWNzIGZvciBhbGwgbWFuYWdlZCBidWZmZXJzIHRvIHRoZSBjb25zb2xlLlxuICAgKiBTaG93cyB1c2VkIGJ5dGVzLCB0b3RhbCBieXRlcywgYW5kIHVzYWdlIHBlcmNlbnRhZ2UgZm9yIGVhY2ggYnVmZmVyIHR5cGUuXG4gICAqL1xuICBwdWJsaWMgcHJpbnRNZW1vcnlVc2FnZSgpIHtcbiAgICBjb25zb2xlLmxvZygnTWVtb3J5IFVzYWdlIGluIE1lbW9yeSBNYW5hZ2VyXFxuJyk7XG5cbiAgICBjb25zdCBwcmludEJ1ZmZlclVzYWdlID0gKGJ1ZmZlclVzZTogQnVmZmVyVXNlRW51bSk6IHZvaWQgPT4ge1xuICAgICAgY29uc3QgYnVmZmVyQ291bnQgPSB0aGlzLmdldExheWVyQ291bnRPZlRoZUJ1ZmZlclVzYWdlKGJ1ZmZlclVzZSk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJ1ZmZlckNvdW50OyBpKyspIHtcbiAgICAgICAgY29uc3QgYnVmZmVyID0gdGhpcy5nZXRCdWZmZXIoYnVmZmVyVXNlLCBpKTtcbiAgICAgICAgaWYgKGJ1ZmZlciA9PSBudWxsKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgY29uc29sZS5sb2coXG4gICAgICAgICAgYCR7YnVmZmVyVXNlLnN0cn0gJHtpfTogJHtidWZmZXIudGFrZW5TaXplSW5CeXRlfSBieXRlIG9mICR7YnVmZmVyLmJ5dGVMZW5ndGh9IGJ5dGVzLiAoJHsoYnVmZmVyLnRha2VuU2l6ZUluQnl0ZSAvIGJ1ZmZlci5ieXRlTGVuZ3RoKSAqIDEwMH0gJSkgYFxuICAgICAgICApO1xuICAgICAgfVxuICAgIH07XG5cbiAgICBwcmludEJ1ZmZlclVzYWdlKEJ1ZmZlclVzZS5DUFVHZW5lcmljKTtcbiAgICBwcmludEJ1ZmZlclVzYWdlKEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEpO1xuICAgIHByaW50QnVmZmVyVXNhZ2UoQnVmZmVyVXNlLkdQVVZlcnRleERhdGEpO1xuICB9XG5cbiAgLyoqXG4gICAqIER1bXBzIHRoZSBjb250ZW50cyBvZiBhIGJ1ZmZlciB0byBhIGRvd25sb2FkYWJsZSBmaWxlIGZvciBkZWJ1Z2dpbmcgcHVycG9zZXMuXG4gICAqIEBwYXJhbSBidWZmZXJVc2UgLSBUaGUgdHlwZSBvZiBidWZmZXIgdG8gZHVtcFxuICAgKi9cbiAgcHVibGljIGR1bXBCdWZmZXIoYnVmZmVyVXNlOiBCdWZmZXJVc2VFbnVtKTogdm9pZCB7XG4gICAgY29uc3QgYnVmZmVyQ291bnQgPSB0aGlzLmdldExheWVyQ291bnRPZlRoZUJ1ZmZlclVzYWdlKGJ1ZmZlclVzZSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBidWZmZXJDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBidWZmZXIgPSB0aGlzLmdldEJ1ZmZlcihidWZmZXJVc2UsIGkpO1xuICAgICAgaWYgKGJ1ZmZlciA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgTWlzY1V0aWwuZG93bmxvYWRBcnJheUJ1ZmZlcihidWZmZXJVc2Uuc3RyICsgaSwgYnVmZmVyLmdldEFycmF5QnVmZmVyKCkpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyBhbGwgYWxsb2NhdGVkIGJ1ZmZlcnMgYW5kIGNsZWFycyBpbnRlcm5hbCBzdGF0ZS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgY2xlYXJzIGFsbCBidWZmZXIgbWFwcyBhbmQgcmVzZXRzIHRoZSBidWZmZXIgdXNhZ2UgY291bnRlcnMuXG4gICAqIEFmdGVyIGNhbGxpbmcgdGhpcyBtZXRob2QsIHRoZSBNZW1vcnlNYW5hZ2VyIHNob3VsZCBub3QgYmUgdXNlZC5cbiAgICovXG4gIHB1YmxpYyBkZXN0cm95KCk6IHZvaWQge1xuICAgIC8vIENsZWFyIGFsbCBidWZmZXJzXG4gICAgdGhpcy5fX2J1ZmZlcnMuY2xlYXIoKTtcblxuICAgIC8vIFJlc2V0IGFsbCBidWZmZXIgdXNhZ2UgY291bnRzXG4gICAgdGhpcy5fX2NvdW50T2ZUaGVCdWZmZXJVc2FnZU1hcC5jbGVhcigpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0EsU0FBUyxpQkFBcUM7QUFDOUMsU0FBUyxjQUFjO0FBQ3ZCLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsZ0JBQWdCO0FBU2xCLElBQU0sZ0JBQU4sTUFBTSxlQUFjO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBMkJqQixZQUFZLFFBQWdCLHVCQUE2QjtBQXpCakUsU0FBUUEsS0FBaUUsb0JBQUksSUFBSTtBQUNqRixTQUFRQyxLQUF3RCxvQkFBSSxJQUFJO0FBQ3hFLFNBQVFDLEtBQWdDO0FBZ0J4QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsU0FBUUMsS0FBa0QsQ0FBQyxJQUFJLEVBQUU7QUFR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QSxNQUNGO0FBQUEsSUFDRjtBQUVBLHFCQUFpQixVQUFVLFVBQVU7QUFDckMscUJBQWlCLFVBQVUsZUFBZTtBQUMxQyxxQkFBaUIsVUFBVSxhQUFhO0FBQUEsRUFDMUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTU8sV0FBVyxXQUFnQztBQUNoRCxVQUFNLGNBQWMsS0FBSyw4QkFBOEIsU0FBUztBQUNoRSxhQUFTLElBQUksR0FBRyxJQUFJLGFBQWEsS0FBSztBQUNwQyxZQUFNLFNBQVMsS0FBSyxVQUFVLFdBQVcsQ0FBQztBQUMxQyxVQUFJLFVBQVUsTUFBTTtBQUNsQjtBQUFBLE1BQ0Y7QUFDQSxlQUFTLG9CQUFvQixVQUFVLE1BQU0sR0FBRyxPQUFPLGVBQWUsQ0FBQztBQUFBLElBQ3pFO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTTyxVQUFnQjtBQUVyQixTQUFLRCxHQUFVLE1BQU07QUFHckIsU0FBS0MsR0FBMkIsTUFBTTtBQUFBLEVBQ3hDO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fYnVmZmVycyIsICJfX2NvdW50T2ZUaGVCdWZmZXJVc2FnZU1hcCIsICJfX21heEdQVURhdGFTdG9yYWdlU2l6ZSIsICJfX2J1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVVZlcnRleERhdGFVc2FnZSIsICJfX2VuZ2luZSIsICJfX2J1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVUluc3RhbmNlRGF0YVVzYWdlIiwgIl9fbWFrZU11bHRpcGxlT2Y0Ynl0ZVNpemUiLCAiX19jcmVhdGVCdWZmZXIiLCAiX19pc0xheWVyQWRkcmVzc2VkQnVmZmVyVXNlIl0KfQo=
