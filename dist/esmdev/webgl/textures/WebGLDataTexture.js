// src/webgl/textures/WebGLDataTexture.ts
import { BufferUse } from "../../foundation/definitions/BufferUse.js";
import { ComponentType } from "../../foundation/definitions/ComponentType.js";
import { PixelFormat } from "../../foundation/definitions/PixelFormat.js";
import { TextureFormat } from "../../foundation/definitions/TextureFormat.js";
import { Logger } from "../../foundation/misc/Logger.js";
import { CGAPIResourceRepository } from "../../foundation/renderer/CGAPIResourceRepository.js";
import { subtractByteRanges } from "../../foundation/renderer/lightCluster/LightClusterLayout.js";
var WebGLDataTexture = class {
  /**
   * @param engine - The engine
   * @param onDeleted - Called whenever the texture is deleted (to be recreated by the next `update`), so that the
   *   owner binds the new texture at the next draw
   */
  constructor(engine, onDeleted) {
    this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    /** Layout of the instance SID / remap regions inside the data texture. */
    this.pG = 0;
    this.rG = 0;
    this.sG = 0;
    this.wG = 0;
    this.xG = 0;
    this.tG = 0;
    /**
     * Total byte length of the GPUVertexData (morph target) buffers that the current data texture
     * contains. They are appended after the instance data, so the texture has to be recreated when
     * a mesh setup adds new ones.
     */
    this.uG = 0;
    this.yG = -1;
    this.c = engine;
    this.vG = onDeleted;
  }
  /** The texture, or `InvalidCGAPIResourceUid` until the next `update` creates it. */
  get textureUid() {
    return this.__dataTextureUid;
  }
  /** The index (in vec4 texels) of the instance SID region in the data texture. */
  get instanceSidBaseVec4() {
    return this.wG;
  }
  /** The index (in vec4 texels) of the instance remap region in the data texture. */
  get instanceRemapBaseVec4() {
    return this.xG;
  }
  /**
   * Creates the data texture, or uploads the changed data of the GPU instance data to it.
   * This method handles the actual texture creation, data copying, and GPU upload.
   *
   * @remarks
   * This method performs several critical operations:
   * - Retrieves the GPU instance data buffer from memory manager
   * - Calculates appropriate texture size based on the reserved layout
   * - Handles both texture creation (first time) and texture updates (subsequent calls)
   * - Combines GPU instance data with morph target data for complete texture
   * - Uploads only the bytes in use, not the whole reserved capacity
   * - Manages texture alignment and padding requirements
   */
  update() {
    const memoryManager = this.c.memoryManager;
    const sizesOfTheBuffers = memoryManager.getSizesOfTheBuffers(BufferUse.GPUInstanceData);
    const totalSizeOfTheBuffers = sizesOfTheBuffers.reduce((acc, size) => acc + size, 0);
    const gpuInstanceDataBuffers = memoryManager.getBuffers(BufferUse.GPUInstanceData);
    const gpuInstanceDataBufferCount = gpuInstanceDataBuffers.length;
    if (gpuInstanceDataBufferCount !== this.yG) {
      this.yG = gpuInstanceDataBufferCount;
      this.delete();
    }
    const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null) {
      return;
    }
    const dataTextureWidth = glw.getMaxTextureSize();
    if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const totalSizeOfTheBuffersInTexel = totalSizeOfTheBuffers / 4 / 4;
      const dataTextureHeight = Math.ceil(totalSizeOfTheBuffersInTexel / dataTextureWidth);
      const dataTextureByteSize = dataTextureWidth * dataTextureHeight * 4 * 4;
      const lightClusterSystem = this.c.lightClusterSystem;
      const excludedByteRanges = lightClusterSystem._getExcludedByteRanges();
      let layerByteOffset = 0;
      for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
        const gpuInstanceDataBuffer = gpuInstanceDataBuffers[i];
        const bufferSizeForDataTextureInByte = gpuInstanceDataBuffer.takenSizeInByte;
        if (bufferSizeForDataTextureInByte > dataTextureByteSize) {
          Logger.default.warn("The buffer size exceeds the size of the data texture.");
        }
        const layerArray = new Float32Array(gpuInstanceDataBuffer.getArrayBuffer());
        for (const [start, end] of subtractByteRanges(
          layerByteOffset,
          layerByteOffset + Math.min(bufferSizeForDataTextureInByte, dataTextureByteSize),
          excludedByteRanges
        )) {
          this.qG(layerArray, layerByteOffset, start, end, dataTextureWidth);
        }
        layerByteOffset += gpuInstanceDataBuffer.byteLength;
      }
      for (const [start, end] of lightClusterSystem._takeDirtyByteRanges()) {
        let layerStart = 0;
        for (const buffer of gpuInstanceDataBuffers) {
          const layerEnd = layerStart + buffer.byteLength;
          if (start >= layerStart && end <= layerEnd) {
            const layerArray = new Float32Array(buffer.getArrayBuffer());
            this.qG(layerArray, layerStart, start, end, dataTextureWidth);
            break;
          }
          layerStart = layerEnd;
        }
      }
    } else {
      const morphBuffers = memoryManager.getBuffers(BufferUse.GPUVertexData);
      const dataTextureWidthInByte = dataTextureWidth * 4 * 4;
      const instanceDataRegionSizes = gpuInstanceDataBuffers.map(
        (buffer) => Math.ceil(buffer.byteLength / dataTextureWidthInByte) * dataTextureWidthInByte
      );
      const instanceDataRegionTotalSize = instanceDataRegionSizes.reduce((acc, size) => acc + size, 0);
      const morphBufferByteLength = morphBuffers.reduce((acc, buffer) => acc + buffer.byteLength, 0);
      const dataRows = Math.max(
        Math.ceil((instanceDataRegionTotalSize + morphBufferByteLength) / dataTextureWidthInByte),
        1
      );
      const isInstanceSidEnabled = this.c.config.isMultiDrawEnabled && this.c.webglResourceRepository.isInstanceSidTextureCapable;
      const sidTable = this.c.webglResourceRepository.instanceSidTable;
      const sidSlotCapacity = isInstanceSidEnabled ? Math.max(sidTable.usedEnd, 1) : 0;
      const sidRows = isInstanceSidEnabled ? Math.max(Math.ceil(sidSlotCapacity / dataTextureWidth), 1) : 0;
      const remapRows = isInstanceSidEnabled ? Math.max(Math.ceil(Math.ceil(sidSlotCapacity / 4) / dataTextureWidth), 1) : 0;
      const dataTextureHeight = dataRows + sidRows + remapRows;
      this.pG = dataTextureWidth;
      this.rG = dataRows;
      this.sG = dataRows + sidRows;
      this.wG = this.rG * dataTextureWidth;
      this.xG = this.sG * dataTextureWidth;
      this.tG = sidSlotCapacity;
      this.uG = morphBufferByteLength;
      if (isInstanceSidEnabled) {
        sidTable.markAllDirty();
      }
      this.c.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData = instanceDataRegionTotalSize;
      this.__dataTextureUid = this.c.webglResourceRepository.createTexStorage2D({
        levels: 1,
        internalFormat: TextureFormat.RGBA32F,
        width: dataTextureWidth,
        height: dataTextureHeight
      });
      let dstByteOffset = 0;
      gpuInstanceDataBuffers.forEach((buffer, i) => {
        this.qG(
          new Float32Array(buffer.getArrayBuffer()),
          dstByteOffset,
          dstByteOffset,
          dstByteOffset + buffer.takenSizeInByte,
          dataTextureWidth
        );
        dstByteOffset += instanceDataRegionSizes[i];
      });
      morphBuffers.forEach((buffer) => {
        this.qG(
          new Float32Array(buffer.getArrayBuffer()),
          dstByteOffset,
          dstByteOffset,
          dstByteOffset + buffer.byteLength,
          dataTextureWidth
        );
        dstByteOffset += buffer.byteLength;
      });
      this.c.lightClusterSystem._takeDirtyByteRanges();
    }
  }
  /**
   * Uploads the bytes `[start, end)` of the GPU instance data (16-byte aligned, in the concatenated layers) to the
   * data texture, where texel `n` holds bytes `16n` to `16n + 15`. The range is split into a partial first row, full
   * rows and a partial last row.
   *
   * @param layerArray - The whole memory of the layer that contains the range
   * @param layerByteOffset - The byte offset of the layer in the concatenated layers
   */
  qG(layerArray, layerByteOffset, start, end, width) {
    const repository = this.c.webglResourceRepository;
    let texel = Math.floor(start / 16);
    const endTexel = Math.ceil(end / 16);
    const layerTexel = layerByteOffset / 16;
    const upload = (x, y, w, h, firstTexel) => {
      const from = (firstTexel - layerTexel) * 4;
      repository.updateTexture(this.__dataTextureUid, layerArray.subarray(from, from + w * h * 4), {
        level: 0,
        offsetX: x,
        offsetY: y,
        width: w,
        height: h,
        format: PixelFormat.RGBA,
        type: ComponentType.Float
      });
    };
    while (texel < endTexel) {
      const x = texel % width;
      const y = Math.floor(texel / width);
      if (x !== 0 || endTexel - texel < width) {
        const count = Math.min(width - x, endTexel - texel);
        upload(x, y, count, 1, texel);
        texel += count;
      } else {
        const rows = Math.floor((endTexel - texel) / width);
        upload(0, y, width, rows, texel);
        texel += rows * width;
      }
    }
  }
  /**
   * Recreates the data texture when the mesh setup added morph target data.
   *
   * @remarks
   * The GPUVertexData (morph target) buffers are laid out after the instance data in the data
   * texture, so new buffers change the texture layout and the texture has to be recreated. Any
   * other mesh setup only adds instance data within the already allocated layers, which the
   * row-range update of `update` uploads without a full recreation.
   */
  recreateIfMorphDataGrew() {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      return;
    }
    const morphBuffers = this.c.memoryManager.getBuffers(BufferUse.GPUVertexData);
    let morphDataByteLength = 0;
    for (const buffer of morphBuffers) {
      morphDataByteLength += buffer.byteLength;
    }
    if (morphDataByteLength !== this.uG) {
      this.delete();
    }
  }
  /**
   * Recreates the data texture when the instance SID / remap regions appended to it are too small: when the number
   * of stable instance slots outgrows the currently reserved rows.
   */
  recreateIfInstanceSidCapacityExceeded() {
    const instanceSidEnabled = this.c.config.isMultiDrawEnabled && this.c.webglResourceRepository.isInstanceSidTextureCapable;
    if (instanceSidEnabled) {
      const sidTable = this.c.webglResourceRepository.instanceSidTable;
      if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid && sidTable.usedEnd > this.tG) {
        this.delete();
      }
    }
  }
  /**
   * Uploads the dirty instance SID / remap rows into the engine data texture.
   * The two tables are stored in reserved rows after the component data, so the
   * shader can read them from texture unit 0 and no extra texture unit is consumed.
   *
   * @param table - The engine-wide instance SID table
   * @param instanceRemapIdentity - 1 when no instance of the pass is culled (the shader skips the remap lookup)
   */
  uploadInstanceSidTables(table, instanceRemapIdentity) {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid || this.pG <= 0) {
      return;
    }
    const usedEnd = table.usedEnd;
    if (usedEnd <= 0) {
      table.clearSidDirty();
      table.clearRemapDirty();
      return;
    }
    if (table.sidDirty) {
      this.zG(
        this.rG,
        usedEnd,
        (dst, texelOffset, count) => table.writeSidTexels(dst, texelOffset, count)
      );
      table.clearSidDirty();
    }
    if (table.remapDirty && instanceRemapIdentity === 0) {
      this.zG(
        this.sG,
        Math.ceil(usedEnd / 4),
        (dst, texelOffset, count) => table.writeRemapTexels(dst, texelOffset, count)
      );
      table.clearRemapDirty();
    }
  }
  /**
   * Uploads `texelCount` texels starting at `baseRow` to the data texture. Rows are
   * `this.__dataTextureWidth` texels wide, so the last row is uploaded partially.
   */
  zG(baseRow, texelCount, fill) {
    const width = this.pG;
    let remaining = texelCount;
    let texelOffset = 0;
    let row = baseRow;
    while (remaining > 0) {
      const count = Math.min(remaining, width);
      const data = new Float32Array(count * 4);
      fill(data, texelOffset, count);
      this.c.webglResourceRepository.updateTexture(this.__dataTextureUid, data, {
        level: 0,
        offsetX: 0,
        offsetY: row,
        width: count,
        height: 1,
        format: PixelFormat.RGBA,
        type: ComponentType.Float
      });
      remaining -= count;
      texelOffset += count;
      row++;
    }
  }
  /**
   * Deletes the current data texture and frees associated GPU resources.
   * This method should be called when the data texture needs to be recreated
   * or when cleaning up resources.
   *
   * @remarks
   * After calling this method, the data texture UID is reset to an invalid state,
   * and a new data texture will be created on the next rendering cycle.
   */
  delete() {
    if (this.__dataTextureUid != null) {
      this.c.webglResourceRepository.deleteTexture(this.__dataTextureUid);
      this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    this.tG = 0;
    this.pG = 0;
    this.uG = 0;
    this.vG();
  }
  /**
   * Deletes the texture when the engine is destroyed.
   */
  destroy() {
    const webglResourceRepository = this.c.webglResourceRepository;
    if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteTexture(this.__dataTextureUid);
      this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }
};
export {
  WebGLDataTexture
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3RleHR1cmVzL1dlYkdMRGF0YVRleHR1cmUudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IEJ1ZmZlclVzZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQnVmZmVyVXNlJztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgUGl4ZWxGb3JtYXQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1BpeGVsRm9ybWF0JztcbmltcG9ydCB7IFRleHR1cmVGb3JtYXQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1RleHR1cmVGb3JtYXQnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgc3VidHJhY3RCeXRlUmFuZ2VzIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9saWdodENsdXN0ZXIvTGlnaHRDbHVzdGVyTGF5b3V0JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQnl0ZSwgQ0dBUElSZXNvdXJjZUhhbmRsZSB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB0eXBlIHsgSW5zdGFuY2VTaWRUYWJsZSB9IGZyb20gJy4uL2RyYXcvSW5zdGFuY2VTaWRUYWJsZSc7XG5cbi8qKlxuICogVGhlIGRhdGEgdGV4dHVyZSBvZiB0aGUgV2ViR0wyIHJlbmRlcmVyOiBhbiBSR0JBMzJGIHRleHR1cmUgdGhhdCBob2xkcyB0aGUgR1BVIGluc3RhbmNlIGRhdGEgKHRoZSBjb21wb25lbnQgYW5kXG4gKiBtYXRlcmlhbCBkYXRhIHJlYWQgYnkgdGhlIHNoYWRlcnMpLCB0aGUgbW9ycGggdGFyZ2V0IGRhdGEgYWZ0ZXIgaXQsIGFuZCwgZm9yIG11bHRpLWRyYXcgcmVuZGVyaW5nLCB0aGUgaW5zdGFuY2VcbiAqIFNJRCAvIHJlbWFwIHRhYmxlcyBpbiByZXNlcnZlZCByb3dzIGF0IHRoZSBlbmQuXG4gKlxuICogT3duZWQgYnkgYFdlYkdMU3RyYXRlZ3lXZWJHTDJgLCB3aGljaCBjYWxscyBgdXBkYXRlYCB3aGVuIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBjaGFuZ2VkIGFuZCBiaW5kcyB0aGUgdGV4dHVyZSB0b1xuICogdGV4dHVyZSB1bml0IDAgd2hlbiBpdCBkcmF3cy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMRGF0YVRleHR1cmUge1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG4gIHByaXZhdGUgX19vbkRlbGV0ZWQ6ICgpID0+IHZvaWQ7XG4gIHByaXZhdGUgX19kYXRhVGV4dHVyZVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAvKiogTGF5b3V0IG9mIHRoZSBpbnN0YW5jZSBTSUQgLyByZW1hcCByZWdpb25zIGluc2lkZSB0aGUgZGF0YSB0ZXh0dXJlLiAqL1xuICBwcml2YXRlIF9fZGF0YVRleHR1cmVXaWR0aCA9IDA7XG4gIHByaXZhdGUgX19pbnN0YW5jZVNpZEJhc2VSb3cgPSAwO1xuICBwcml2YXRlIF9faW5zdGFuY2VSZW1hcEJhc2VSb3cgPSAwO1xuICBwcml2YXRlIF9faW5zdGFuY2VTaWRCYXNlVmVjNCA9IDA7XG4gIHByaXZhdGUgX19pbnN0YW5jZVJlbWFwQmFzZVZlYzQgPSAwO1xuICBwcml2YXRlIF9faW5zdGFuY2VTaWRDYXBhY2l0eSA9IDA7XG4gIC8qKlxuICAgKiBUb3RhbCBieXRlIGxlbmd0aCBvZiB0aGUgR1BVVmVydGV4RGF0YSAobW9ycGggdGFyZ2V0KSBidWZmZXJzIHRoYXQgdGhlIGN1cnJlbnQgZGF0YSB0ZXh0dXJlXG4gICAqIGNvbnRhaW5zLiBUaGV5IGFyZSBhcHBlbmRlZCBhZnRlciB0aGUgaW5zdGFuY2UgZGF0YSwgc28gdGhlIHRleHR1cmUgaGFzIHRvIGJlIHJlY3JlYXRlZCB3aGVuXG4gICAqIGEgbWVzaCBzZXR1cCBhZGRzIG5ldyBvbmVzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2RhdGFUZXh0dXJlTW9ycGhEYXRhQnl0ZUxlbmd0aCA9IDA7XG4gIHByaXZhdGUgX19sYXN0R3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQgPSAtMTtcblxuICAvKipcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmVcbiAgICogQHBhcmFtIG9uRGVsZXRlZCAtIENhbGxlZCB3aGVuZXZlciB0aGUgdGV4dHVyZSBpcyBkZWxldGVkICh0byBiZSByZWNyZWF0ZWQgYnkgdGhlIG5leHQgYHVwZGF0ZWApLCBzbyB0aGF0IHRoZVxuICAgKiAgIG93bmVyIGJpbmRzIHRoZSBuZXcgdGV4dHVyZSBhdCB0aGUgbmV4dCBkcmF3XG4gICAqL1xuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSwgb25EZWxldGVkOiAoKSA9PiB2b2lkKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fb25EZWxldGVkID0gb25EZWxldGVkO1xuICB9XG5cbiAgLyoqIFRoZSB0ZXh0dXJlLCBvciBgSW52YWxpZENHQVBJUmVzb3VyY2VVaWRgIHVudGlsIHRoZSBuZXh0IGB1cGRhdGVgIGNyZWF0ZXMgaXQuICovXG4gIGdldCB0ZXh0dXJlVWlkKCk6IENHQVBJUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fZGF0YVRleHR1cmVVaWQ7XG4gIH1cblxuICAvKiogVGhlIGluZGV4IChpbiB2ZWM0IHRleGVscykgb2YgdGhlIGluc3RhbmNlIFNJRCByZWdpb24gaW4gdGhlIGRhdGEgdGV4dHVyZS4gKi9cbiAgZ2V0IGluc3RhbmNlU2lkQmFzZVZlYzQoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX2luc3RhbmNlU2lkQmFzZVZlYzQ7XG4gIH1cblxuICAvKiogVGhlIGluZGV4IChpbiB2ZWM0IHRleGVscykgb2YgdGhlIGluc3RhbmNlIHJlbWFwIHJlZ2lvbiBpbiB0aGUgZGF0YSB0ZXh0dXJlLiAqL1xuICBnZXQgaW5zdGFuY2VSZW1hcEJhc2VWZWM0KCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19pbnN0YW5jZVJlbWFwQmFzZVZlYzQ7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyB0aGUgZGF0YSB0ZXh0dXJlLCBvciB1cGxvYWRzIHRoZSBjaGFuZ2VkIGRhdGEgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHRvIGl0LlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHRoZSBhY3R1YWwgdGV4dHVyZSBjcmVhdGlvbiwgZGF0YSBjb3B5aW5nLCBhbmQgR1BVIHVwbG9hZC5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgc2V2ZXJhbCBjcml0aWNhbCBvcGVyYXRpb25zOlxuICAgKiAtIFJldHJpZXZlcyB0aGUgR1BVIGluc3RhbmNlIGRhdGEgYnVmZmVyIGZyb20gbWVtb3J5IG1hbmFnZXJcbiAgICogLSBDYWxjdWxhdGVzIGFwcHJvcHJpYXRlIHRleHR1cmUgc2l6ZSBiYXNlZCBvbiB0aGUgcmVzZXJ2ZWQgbGF5b3V0XG4gICAqIC0gSGFuZGxlcyBib3RoIHRleHR1cmUgY3JlYXRpb24gKGZpcnN0IHRpbWUpIGFuZCB0ZXh0dXJlIHVwZGF0ZXMgKHN1YnNlcXVlbnQgY2FsbHMpXG4gICAqIC0gQ29tYmluZXMgR1BVIGluc3RhbmNlIGRhdGEgd2l0aCBtb3JwaCB0YXJnZXQgZGF0YSBmb3IgY29tcGxldGUgdGV4dHVyZVxuICAgKiAtIFVwbG9hZHMgb25seSB0aGUgYnl0ZXMgaW4gdXNlLCBub3QgdGhlIHdob2xlIHJlc2VydmVkIGNhcGFjaXR5XG4gICAqIC0gTWFuYWdlcyB0ZXh0dXJlIGFsaWdubWVudCBhbmQgcGFkZGluZyByZXF1aXJlbWVudHNcbiAgICovXG4gIHVwZGF0ZSgpOiB2b2lkIHtcbiAgICBjb25zdCBtZW1vcnlNYW5hZ2VyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyO1xuXG4gICAgLy8gdGhlIEdQVSBnbG9iYWwgU3RvcmFnZVxuICAgIGNvbnN0IHNpemVzT2ZUaGVCdWZmZXJzID0gbWVtb3J5TWFuYWdlci5nZXRTaXplc09mVGhlQnVmZmVycyhCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhKTtcbiAgICBjb25zdCB0b3RhbFNpemVPZlRoZUJ1ZmZlcnMgPSBzaXplc09mVGhlQnVmZmVycy5yZWR1Y2UoKGFjYywgc2l6ZSkgPT4gYWNjICsgc2l6ZSwgMCk7XG4gICAgY29uc3QgZ3B1SW5zdGFuY2VEYXRhQnVmZmVycyA9IG1lbW9yeU1hbmFnZXIuZ2V0QnVmZmVycyhCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhKTtcbiAgICBjb25zdCBncHVJbnN0YW5jZURhdGFCdWZmZXJDb3VudCA9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMubGVuZ3RoO1xuICAgIGlmIChncHVJbnN0YW5jZURhdGFCdWZmZXJDb3VudCAhPT0gdGhpcy5fX2xhc3RHcHVJbnN0YW5jZURhdGFCdWZmZXJDb3VudCkge1xuICAgICAgdGhpcy5fX2xhc3RHcHVJbnN0YW5jZURhdGFCdWZmZXJDb3VudCA9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlckNvdW50O1xuICAgICAgdGhpcy5kZWxldGUoKTtcbiAgICB9XG5cbiAgICBjb25zdCBnbHcgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgIGlmIChnbHcgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBkYXRhVGV4dHVyZVdpZHRoID0gZ2x3LmdldE1heFRleHR1cmVTaXplKCk7XG4gICAgaWYgKHRoaXMuX19kYXRhVGV4dHVyZVVpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIGNvbnN0IHRvdGFsU2l6ZU9mVGhlQnVmZmVyc0luVGV4ZWwgPSB0b3RhbFNpemVPZlRoZUJ1ZmZlcnMgLyA0IC8gNDtcbiAgICAgIGNvbnN0IGRhdGFUZXh0dXJlSGVpZ2h0ID0gTWF0aC5jZWlsKHRvdGFsU2l6ZU9mVGhlQnVmZmVyc0luVGV4ZWwgLyBkYXRhVGV4dHVyZVdpZHRoKTtcbiAgICAgIGNvbnN0IGRhdGFUZXh0dXJlQnl0ZVNpemUgPSBkYXRhVGV4dHVyZVdpZHRoICogZGF0YVRleHR1cmVIZWlnaHQgKiA0ICogNDtcbiAgICAgIC8vIFRoZSBsaWdodCBjbHVzdGVyIGxpc3RzIGFyZSBsYXJnZSBhbmQgdXBsb2FkZWQgYXMgZGlydHkgcmFuZ2VzLCBzbyB0aGUgZ2VuZXJpYyB1cGxvYWQgc2tpcHMgdGhlbS5cbiAgICAgIGNvbnN0IGxpZ2h0Q2x1c3RlclN5c3RlbSA9IHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtO1xuICAgICAgY29uc3QgZXhjbHVkZWRCeXRlUmFuZ2VzID0gbGlnaHRDbHVzdGVyU3lzdGVtLl9nZXRFeGNsdWRlZEJ5dGVSYW5nZXMoKTtcbiAgICAgIGxldCBsYXllckJ5dGVPZmZzZXQgPSAwO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBncHVJbnN0YW5jZURhdGFCdWZmZXJzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IGdwdUluc3RhbmNlRGF0YUJ1ZmZlciA9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnNbaV07XG4gICAgICAgIC8vIE9ubHkgdGhlIGJ5dGVzIGluIHVzZSBhcmUgdXBsb2FkZWQuIFRoZSByZXN0IG9mIHRoZSBsYXllciBpcyBhbGxvY2F0ZWQgYnV0IG5ldmVyIHJlYWQuXG4gICAgICAgIGNvbnN0IGJ1ZmZlclNpemVGb3JEYXRhVGV4dHVyZUluQnl0ZSA9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlci50YWtlblNpemVJbkJ5dGU7XG4gICAgICAgIGlmIChidWZmZXJTaXplRm9yRGF0YVRleHR1cmVJbkJ5dGUgPiBkYXRhVGV4dHVyZUJ5dGVTaXplKSB7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybignVGhlIGJ1ZmZlciBzaXplIGV4Y2VlZHMgdGhlIHNpemUgb2YgdGhlIGRhdGEgdGV4dHVyZS4nKTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBsYXllckFycmF5ID0gbmV3IEZsb2F0MzJBcnJheShncHVJbnN0YW5jZURhdGFCdWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSk7XG4gICAgICAgIGZvciAoY29uc3QgW3N0YXJ0LCBlbmRdIG9mIHN1YnRyYWN0Qnl0ZVJhbmdlcyhcbiAgICAgICAgICBsYXllckJ5dGVPZmZzZXQsXG4gICAgICAgICAgbGF5ZXJCeXRlT2Zmc2V0ICsgTWF0aC5taW4oYnVmZmVyU2l6ZUZvckRhdGFUZXh0dXJlSW5CeXRlLCBkYXRhVGV4dHVyZUJ5dGVTaXplKSxcbiAgICAgICAgICBleGNsdWRlZEJ5dGVSYW5nZXNcbiAgICAgICAgKSkge1xuICAgICAgICAgIHRoaXMuX191cGxvYWREYXRhVGV4dHVyZVRleGVscyhsYXllckFycmF5LCBsYXllckJ5dGVPZmZzZXQsIHN0YXJ0LCBlbmQsIGRhdGFUZXh0dXJlV2lkdGgpO1xuICAgICAgICB9XG5cbiAgICAgICAgbGF5ZXJCeXRlT2Zmc2V0ICs9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgICAgfVxuICAgICAgLy8gVXBsb2FkIHRoZSBieXRlIHJhbmdlcyB0aGUgbGlnaHQgY2x1c3RlciBzeXN0ZW0gcmVidWlsdCBvbiB0aGUgQ1BVIHNpbmNlIHRoZSBsYXN0IGZyYW1lLiBUaGV5IHdlcmUgc2tpcHBlZFxuICAgICAgLy8gYnkgdGhlIGdlbmVyaWMgdXBsb2FkIGFib3ZlOyB0aGUgcmFuZ2VzIG9mIGEgdmlldyBuZXZlciBjcm9zcyBhIGJ1ZmZlciBib3VuZGFyeSAoYSB2aWV3IHJlZ2lvbiBpcyBhbGxvY2F0ZWRcbiAgICAgIC8vIGluIG9uZSBidWZmZXIpLCBzbyB0aGUgbGF5ZXIgY2FuIGJlIGZvdW5kIHdpdGggYSBzaW1wbGUgY29udGFpbm1lbnQgdGVzdC5cbiAgICAgIGZvciAoY29uc3QgW3N0YXJ0LCBlbmRdIG9mIGxpZ2h0Q2x1c3RlclN5c3RlbS5fdGFrZURpcnR5Qnl0ZVJhbmdlcygpKSB7XG4gICAgICAgIGxldCBsYXllclN0YXJ0ID0gMDtcbiAgICAgICAgZm9yIChjb25zdCBidWZmZXIgb2YgZ3B1SW5zdGFuY2VEYXRhQnVmZmVycykge1xuICAgICAgICAgIGNvbnN0IGxheWVyRW5kID0gbGF5ZXJTdGFydCArIGJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgICAgICAgIGlmIChzdGFydCA+PSBsYXllclN0YXJ0ICYmIGVuZCA8PSBsYXllckVuZCkge1xuICAgICAgICAgICAgY29uc3QgbGF5ZXJBcnJheSA9IG5ldyBGbG9hdDMyQXJyYXkoYnVmZmVyLmdldEFycmF5QnVmZmVyKCkpO1xuICAgICAgICAgICAgdGhpcy5fX3VwbG9hZERhdGFUZXh0dXJlVGV4ZWxzKGxheWVyQXJyYXksIGxheWVyU3RhcnQsIHN0YXJ0LCBlbmQsIGRhdGFUZXh0dXJlV2lkdGgpO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgICAgfVxuICAgICAgICAgIGxheWVyU3RhcnQgPSBsYXllckVuZDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBtb3JwaEJ1ZmZlcnMgPSBtZW1vcnlNYW5hZ2VyLmdldEJ1ZmZlcnMoQnVmZmVyVXNlLkdQVVZlcnRleERhdGEpO1xuXG4gICAgICAvLyBSZXNlcnZlIHRoZSB3aG9sZSBjYXBhY2l0eSBvZiBlYWNoIEdQVSBpbnN0YW5jZSBkYXRhIGJ1ZmZlciAoYWxpZ25lZCB0byB0aGUgcm93cyBvZiB0aGUgdGV4dHVyZSksXG4gICAgICAvLyBhbmQgcGxhY2UgdGhlIG1vcnBoIGRhdGEgYWZ0ZXIgdGhlbS4gVGhpcyBsYXlvdXQgbWF0Y2hlcyB0aGUgdXBkYXRlIHBhdGggYWJvdmUgYW5kIHRoZSBsb2NhdGlvbnNcbiAgICAgIC8vIHVzZWQgYnkgc2hhZGVycyAoc2VlIE1lbW9yeU1hbmFnZXIuZ2V0Qnl0ZU9mZnNldE9mRXhpc3RpbmdCdWZmZXJzKSwgYW5kIGFsbG9jYXRpb25zIGFmdGVyIHRoZSBjcmVhdGlvblxuICAgICAgLy8gb2YgdGhlIHRleHR1cmUgKGUuZy4gYm9uZSBkYXRhIG9mIGEgU2tlbGV0YWxDb21wb25lbnQpIG5ldmVyIG92ZXJ3cml0ZSB0aGUgbW9ycGggZGF0YS5cbiAgICAgIGNvbnN0IGRhdGFUZXh0dXJlV2lkdGhJbkJ5dGUgPSBkYXRhVGV4dHVyZVdpZHRoICogNCAqIDQ7XG4gICAgICBjb25zdCBpbnN0YW5jZURhdGFSZWdpb25TaXplczogQnl0ZVtdID0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVycy5tYXAoXG4gICAgICAgIGJ1ZmZlciA9PiBNYXRoLmNlaWwoYnVmZmVyLmJ5dGVMZW5ndGggLyBkYXRhVGV4dHVyZVdpZHRoSW5CeXRlKSAqIGRhdGFUZXh0dXJlV2lkdGhJbkJ5dGVcbiAgICAgICk7XG4gICAgICBjb25zdCBpbnN0YW5jZURhdGFSZWdpb25Ub3RhbFNpemUgPSBpbnN0YW5jZURhdGFSZWdpb25TaXplcy5yZWR1Y2UoKGFjYywgc2l6ZSkgPT4gYWNjICsgc2l6ZSwgMCk7XG4gICAgICBjb25zdCBtb3JwaEJ1ZmZlckJ5dGVMZW5ndGggPSBtb3JwaEJ1ZmZlcnMucmVkdWNlKChhY2MsIGJ1ZmZlcikgPT4gYWNjICsgYnVmZmVyLmJ5dGVMZW5ndGgsIDApO1xuICAgICAgY29uc3QgZGF0YVJvd3MgPSBNYXRoLm1heChcbiAgICAgICAgTWF0aC5jZWlsKChpbnN0YW5jZURhdGFSZWdpb25Ub3RhbFNpemUgKyBtb3JwaEJ1ZmZlckJ5dGVMZW5ndGgpIC8gZGF0YVRleHR1cmVXaWR0aEluQnl0ZSksXG4gICAgICAgIDFcbiAgICAgICk7XG5cbiAgICAgIC8vIEFwcGVuZCB0aGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgdGFibGVzIHRvIHRoZSBkYXRhIHRleHR1cmUgc28gdGhhdCBtdWx0aS1kcmF3XG4gICAgICAvLyByZW5kZXJpbmcgZG9lcyBub3QgY29uc3VtZSBleHRyYSB0ZXh0dXJlIHVuaXRzIChtb2JpbGUgdGV4dHVyZSB1bml0IGxpbWl0cykuXG4gICAgICAvLyBUaGUgcm93cyBhcmUgb25seSByZXNlcnZlZCB3aGlsZSB0aGUgZmVhdHVyZSBpcyB1c2FibGUuXG4gICAgICBjb25zdCBpc0luc3RhbmNlU2lkRW5hYmxlZCA9XG4gICAgICAgIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCAmJiB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmlzSW5zdGFuY2VTaWRUZXh0dXJlQ2FwYWJsZTtcbiAgICAgIGNvbnN0IHNpZFRhYmxlID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuICAgICAgY29uc3Qgc2lkU2xvdENhcGFjaXR5ID0gaXNJbnN0YW5jZVNpZEVuYWJsZWQgPyBNYXRoLm1heChzaWRUYWJsZS51c2VkRW5kLCAxKSA6IDA7XG4gICAgICBjb25zdCBzaWRSb3dzID0gaXNJbnN0YW5jZVNpZEVuYWJsZWQgPyBNYXRoLm1heChNYXRoLmNlaWwoc2lkU2xvdENhcGFjaXR5IC8gZGF0YVRleHR1cmVXaWR0aCksIDEpIDogMDtcbiAgICAgIGNvbnN0IHJlbWFwUm93cyA9IGlzSW5zdGFuY2VTaWRFbmFibGVkXG4gICAgICAgID8gTWF0aC5tYXgoTWF0aC5jZWlsKE1hdGguY2VpbChzaWRTbG90Q2FwYWNpdHkgLyA0KSAvIGRhdGFUZXh0dXJlV2lkdGgpLCAxKVxuICAgICAgICA6IDA7XG4gICAgICBjb25zdCBkYXRhVGV4dHVyZUhlaWdodCA9IGRhdGFSb3dzICsgc2lkUm93cyArIHJlbWFwUm93cztcbiAgICAgIHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoID0gZGF0YVRleHR1cmVXaWR0aDtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZEJhc2VSb3cgPSBkYXRhUm93cztcbiAgICAgIHRoaXMuX19pbnN0YW5jZVJlbWFwQmFzZVJvdyA9IGRhdGFSb3dzICsgc2lkUm93cztcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZEJhc2VWZWM0ID0gdGhpcy5fX2luc3RhbmNlU2lkQmFzZVJvdyAqIGRhdGFUZXh0dXJlV2lkdGg7XG4gICAgICB0aGlzLl9faW5zdGFuY2VSZW1hcEJhc2VWZWM0ID0gdGhpcy5fX2luc3RhbmNlUmVtYXBCYXNlUm93ICogZGF0YVRleHR1cmVXaWR0aDtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZENhcGFjaXR5ID0gc2lkU2xvdENhcGFjaXR5O1xuICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlTW9ycGhEYXRhQnl0ZUxlbmd0aCA9IG1vcnBoQnVmZmVyQnl0ZUxlbmd0aDtcbiAgICAgIGlmIChpc0luc3RhbmNlU2lkRW5hYmxlZCkge1xuICAgICAgICAvLyBUaGUgbmV3IHRleHR1cmUgc3RhcnRzIHplcm9lZCwgc28gYm90aCByZWdpb25zIG11c3QgYmUgdXBsb2FkZWQgYWdhaW4uXG4gICAgICAgIHNpZFRhYmxlLm1hcmtBbGxEaXJ0eSgpO1xuICAgICAgfVxuXG4gICAgICB0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLnRvdGFsU2l6ZU9mR1BVU2hhZGVyRGF0YVN0b3JhZ2VFeGNlcHRNb3JwaERhdGEgPSBpbnN0YW5jZURhdGFSZWdpb25Ub3RhbFNpemU7XG5cbiAgICAgIC8vIENyZWF0ZSB0aGUgc3RvcmFnZSB3aXRob3V0IHVwbG9hZGluZyBpdHMgd2hvbGUgKG1vc3RseSB1bnVzZWQpIGNhcGFjaXR5LiB0ZXhTdG9yYWdlMkQgemVyby1maWxsc1xuICAgICAgLy8gdGhlIHRleHR1cmUsIGFuZCBvbmx5IHRoZSBieXRlcyBpbiB1c2UgYXJlIHVwbG9hZGVkIGJlbG93LCBzbyBhIHJlY3JlYXRpb24gY29zdHMgdGhlIGRhdGEgaW4gdXNlXG4gICAgICAvLyAoZS5nLiBhIGZldyBodW5kcmVkIEtCKSBpbnN0ZWFkIG9mIHRoZSBmdWxsIHJlc2VydmVkIHBvb2wgKDEyOCBNQiBhdCB0aGUgZGVmYXVsdCByYXRpb3MpLlxuICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlVWlkID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVUZXhTdG9yYWdlMkQoe1xuICAgICAgICBsZXZlbHM6IDEsXG4gICAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0LlJHQkEzMkYsXG4gICAgICAgIHdpZHRoOiBkYXRhVGV4dHVyZVdpZHRoLFxuICAgICAgICBoZWlnaHQ6IGRhdGFUZXh0dXJlSGVpZ2h0LFxuICAgICAgfSk7XG4gICAgICBsZXQgZHN0Qnl0ZU9mZnNldCA9IDA7XG4gICAgICBncHVJbnN0YW5jZURhdGFCdWZmZXJzLmZvckVhY2goKGJ1ZmZlciwgaSkgPT4ge1xuICAgICAgICAvLyBUaGUgcmVzdCBvZiB0aGUgcmVnaW9uIGlzIG5vdCB0YWtlbiB5ZXQsIHNvIGl0IHN0YXlzIHplcm8uXG4gICAgICAgIHRoaXMuX191cGxvYWREYXRhVGV4dHVyZVRleGVscyhcbiAgICAgICAgICBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlci5nZXRBcnJheUJ1ZmZlcigpKSxcbiAgICAgICAgICBkc3RCeXRlT2Zmc2V0LFxuICAgICAgICAgIGRzdEJ5dGVPZmZzZXQsXG4gICAgICAgICAgZHN0Qnl0ZU9mZnNldCArIGJ1ZmZlci50YWtlblNpemVJbkJ5dGUsXG4gICAgICAgICAgZGF0YVRleHR1cmVXaWR0aFxuICAgICAgICApO1xuICAgICAgICBkc3RCeXRlT2Zmc2V0ICs9IGluc3RhbmNlRGF0YVJlZ2lvblNpemVzW2ldO1xuICAgICAgfSk7XG4gICAgICBtb3JwaEJ1ZmZlcnMuZm9yRWFjaChidWZmZXIgPT4ge1xuICAgICAgICB0aGlzLl9fdXBsb2FkRGF0YVRleHR1cmVUZXhlbHMoXG4gICAgICAgICAgbmV3IEZsb2F0MzJBcnJheShidWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSksXG4gICAgICAgICAgZHN0Qnl0ZU9mZnNldCxcbiAgICAgICAgICBkc3RCeXRlT2Zmc2V0LFxuICAgICAgICAgIGRzdEJ5dGVPZmZzZXQgKyBidWZmZXIuYnl0ZUxlbmd0aCxcbiAgICAgICAgICBkYXRhVGV4dHVyZVdpZHRoXG4gICAgICAgICk7XG4gICAgICAgIGRzdEJ5dGVPZmZzZXQgKz0gYnVmZmVyLmJ5dGVMZW5ndGg7XG4gICAgICB9KTtcblxuICAgICAgLy8gVGhlIG5ldyB0ZXh0dXJlIGNvbnRhaW5zIGV2ZXJ5dGhpbmcsIGluY2x1ZGluZyB0aGUgbGlnaHQgY2x1c3RlcnMgYnVpbHQgb24gdGhlIENQVS5cbiAgICAgIHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtLl90YWtlRGlydHlCeXRlUmFuZ2VzKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgdGhlIGJ5dGVzIGBbc3RhcnQsIGVuZClgIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSAoMTYtYnl0ZSBhbGlnbmVkLCBpbiB0aGUgY29uY2F0ZW5hdGVkIGxheWVycykgdG8gdGhlXG4gICAqIGRhdGEgdGV4dHVyZSwgd2hlcmUgdGV4ZWwgYG5gIGhvbGRzIGJ5dGVzIGAxNm5gIHRvIGAxNm4gKyAxNWAuIFRoZSByYW5nZSBpcyBzcGxpdCBpbnRvIGEgcGFydGlhbCBmaXJzdCByb3csIGZ1bGxcbiAgICogcm93cyBhbmQgYSBwYXJ0aWFsIGxhc3Qgcm93LlxuICAgKlxuICAgKiBAcGFyYW0gbGF5ZXJBcnJheSAtIFRoZSB3aG9sZSBtZW1vcnkgb2YgdGhlIGxheWVyIHRoYXQgY29udGFpbnMgdGhlIHJhbmdlXG4gICAqIEBwYXJhbSBsYXllckJ5dGVPZmZzZXQgLSBUaGUgYnl0ZSBvZmZzZXQgb2YgdGhlIGxheWVyIGluIHRoZSBjb25jYXRlbmF0ZWQgbGF5ZXJzXG4gICAqL1xuICBwcml2YXRlIF9fdXBsb2FkRGF0YVRleHR1cmVUZXhlbHMoXG4gICAgbGF5ZXJBcnJheTogRmxvYXQzMkFycmF5LFxuICAgIGxheWVyQnl0ZU9mZnNldDogbnVtYmVyLFxuICAgIHN0YXJ0OiBudW1iZXIsXG4gICAgZW5kOiBudW1iZXIsXG4gICAgd2lkdGg6IG51bWJlclxuICApIHtcbiAgICBjb25zdCByZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBsZXQgdGV4ZWwgPSBNYXRoLmZsb29yKHN0YXJ0IC8gMTYpO1xuICAgIGNvbnN0IGVuZFRleGVsID0gTWF0aC5jZWlsKGVuZCAvIDE2KTtcbiAgICBjb25zdCBsYXllclRleGVsID0gbGF5ZXJCeXRlT2Zmc2V0IC8gMTY7XG4gICAgY29uc3QgdXBsb2FkID0gKHg6IG51bWJlciwgeTogbnVtYmVyLCB3OiBudW1iZXIsIGg6IG51bWJlciwgZmlyc3RUZXhlbDogbnVtYmVyKSA9PiB7XG4gICAgICBjb25zdCBmcm9tID0gKGZpcnN0VGV4ZWwgLSBsYXllclRleGVsKSAqIDQ7XG4gICAgICByZXBvc2l0b3J5LnVwZGF0ZVRleHR1cmUodGhpcy5fX2RhdGFUZXh0dXJlVWlkLCBsYXllckFycmF5LnN1YmFycmF5KGZyb20sIGZyb20gKyB3ICogaCAqIDQpLCB7XG4gICAgICAgIGxldmVsOiAwLFxuICAgICAgICBvZmZzZXRYOiB4LFxuICAgICAgICBvZmZzZXRZOiB5LFxuICAgICAgICB3aWR0aDogdyxcbiAgICAgICAgaGVpZ2h0OiBoLFxuICAgICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICAgIHR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICB9KTtcbiAgICB9O1xuICAgIHdoaWxlICh0ZXhlbCA8IGVuZFRleGVsKSB7XG4gICAgICBjb25zdCB4ID0gdGV4ZWwgJSB3aWR0aDtcbiAgICAgIGNvbnN0IHkgPSBNYXRoLmZsb29yKHRleGVsIC8gd2lkdGgpO1xuICAgICAgaWYgKHggIT09IDAgfHwgZW5kVGV4ZWwgLSB0ZXhlbCA8IHdpZHRoKSB7XG4gICAgICAgIC8vIGEgcGFydGlhbCByb3dcbiAgICAgICAgY29uc3QgY291bnQgPSBNYXRoLm1pbih3aWR0aCAtIHgsIGVuZFRleGVsIC0gdGV4ZWwpO1xuICAgICAgICB1cGxvYWQoeCwgeSwgY291bnQsIDEsIHRleGVsKTtcbiAgICAgICAgdGV4ZWwgKz0gY291bnQ7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICAvLyBmdWxsIHJvd3NcbiAgICAgICAgY29uc3Qgcm93cyA9IE1hdGguZmxvb3IoKGVuZFRleGVsIC0gdGV4ZWwpIC8gd2lkdGgpO1xuICAgICAgICB1cGxvYWQoMCwgeSwgd2lkdGgsIHJvd3MsIHRleGVsKTtcbiAgICAgICAgdGV4ZWwgKz0gcm93cyAqIHdpZHRoO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNyZWF0ZXMgdGhlIGRhdGEgdGV4dHVyZSB3aGVuIHRoZSBtZXNoIHNldHVwIGFkZGVkIG1vcnBoIHRhcmdldCBkYXRhLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgR1BVVmVydGV4RGF0YSAobW9ycGggdGFyZ2V0KSBidWZmZXJzIGFyZSBsYWlkIG91dCBhZnRlciB0aGUgaW5zdGFuY2UgZGF0YSBpbiB0aGUgZGF0YVxuICAgKiB0ZXh0dXJlLCBzbyBuZXcgYnVmZmVycyBjaGFuZ2UgdGhlIHRleHR1cmUgbGF5b3V0IGFuZCB0aGUgdGV4dHVyZSBoYXMgdG8gYmUgcmVjcmVhdGVkLiBBbnlcbiAgICogb3RoZXIgbWVzaCBzZXR1cCBvbmx5IGFkZHMgaW5zdGFuY2UgZGF0YSB3aXRoaW4gdGhlIGFscmVhZHkgYWxsb2NhdGVkIGxheWVycywgd2hpY2ggdGhlXG4gICAqIHJvdy1yYW5nZSB1cGRhdGUgb2YgYHVwZGF0ZWAgdXBsb2FkcyB3aXRob3V0IGEgZnVsbCByZWNyZWF0aW9uLlxuICAgKi9cbiAgcmVjcmVhdGVJZk1vcnBoRGF0YUdyZXcoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX19kYXRhVGV4dHVyZVVpZCA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIC8vIFRoZSBuZXh0IHByZXJlbmRlciBjcmVhdGVzIHRoZSB0ZXh0dXJlIHdpdGggdGhlIGN1cnJlbnQgZGF0YS5cbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgbW9ycGhCdWZmZXJzID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyLmdldEJ1ZmZlcnMoQnVmZmVyVXNlLkdQVVZlcnRleERhdGEpO1xuICAgIGxldCBtb3JwaERhdGFCeXRlTGVuZ3RoID0gMDtcbiAgICBmb3IgKGNvbnN0IGJ1ZmZlciBvZiBtb3JwaEJ1ZmZlcnMpIHtcbiAgICAgIG1vcnBoRGF0YUJ5dGVMZW5ndGggKz0gYnVmZmVyLmJ5dGVMZW5ndGg7XG4gICAgfVxuICAgIGlmIChtb3JwaERhdGFCeXRlTGVuZ3RoICE9PSB0aGlzLl9fZGF0YVRleHR1cmVNb3JwaERhdGFCeXRlTGVuZ3RoKSB7XG4gICAgICB0aGlzLmRlbGV0ZSgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNyZWF0ZXMgdGhlIGRhdGEgdGV4dHVyZSB3aGVuIHRoZSBpbnN0YW5jZSBTSUQgLyByZW1hcCByZWdpb25zIGFwcGVuZGVkIHRvIGl0IGFyZSB0b28gc21hbGw6IHdoZW4gdGhlIG51bWJlclxuICAgKiBvZiBzdGFibGUgaW5zdGFuY2Ugc2xvdHMgb3V0Z3Jvd3MgdGhlIGN1cnJlbnRseSByZXNlcnZlZCByb3dzLlxuICAgKi9cbiAgcmVjcmVhdGVJZkluc3RhbmNlU2lkQ2FwYWNpdHlFeGNlZWRlZCgpOiB2b2lkIHtcbiAgICBjb25zdCBpbnN0YW5jZVNpZEVuYWJsZWQgPVxuICAgICAgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkICYmIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaXNJbnN0YW5jZVNpZFRleHR1cmVDYXBhYmxlO1xuICAgIGlmIChpbnN0YW5jZVNpZEVuYWJsZWQpIHtcbiAgICAgIGNvbnN0IHNpZFRhYmxlID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuICAgICAgaWYgKFxuICAgICAgICB0aGlzLl9fZGF0YVRleHR1cmVVaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkICYmXG4gICAgICAgIHNpZFRhYmxlLnVzZWRFbmQgPiB0aGlzLl9faW5zdGFuY2VTaWRDYXBhY2l0eVxuICAgICAgKSB7XG4gICAgICAgIHRoaXMuZGVsZXRlKCk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgdGhlIGRpcnR5IGluc3RhbmNlIFNJRCAvIHJlbWFwIHJvd3MgaW50byB0aGUgZW5naW5lIGRhdGEgdGV4dHVyZS5cbiAgICogVGhlIHR3byB0YWJsZXMgYXJlIHN0b3JlZCBpbiByZXNlcnZlZCByb3dzIGFmdGVyIHRoZSBjb21wb25lbnQgZGF0YSwgc28gdGhlXG4gICAqIHNoYWRlciBjYW4gcmVhZCB0aGVtIGZyb20gdGV4dHVyZSB1bml0IDAgYW5kIG5vIGV4dHJhIHRleHR1cmUgdW5pdCBpcyBjb25zdW1lZC5cbiAgICpcbiAgICogQHBhcmFtIHRhYmxlIC0gVGhlIGVuZ2luZS13aWRlIGluc3RhbmNlIFNJRCB0YWJsZVxuICAgKiBAcGFyYW0gaW5zdGFuY2VSZW1hcElkZW50aXR5IC0gMSB3aGVuIG5vIGluc3RhbmNlIG9mIHRoZSBwYXNzIGlzIGN1bGxlZCAodGhlIHNoYWRlciBza2lwcyB0aGUgcmVtYXAgbG9va3VwKVxuICAgKi9cbiAgdXBsb2FkSW5zdGFuY2VTaWRUYWJsZXModGFibGU6IEluc3RhbmNlU2lkVGFibGUsIGluc3RhbmNlUmVtYXBJZGVudGl0eTogbnVtYmVyKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX19kYXRhVGV4dHVyZVVpZCA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQgfHwgdGhpcy5fX2RhdGFUZXh0dXJlV2lkdGggPD0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCB1c2VkRW5kID0gdGFibGUudXNlZEVuZDtcbiAgICBpZiAodXNlZEVuZCA8PSAwKSB7XG4gICAgICB0YWJsZS5jbGVhclNpZERpcnR5KCk7XG4gICAgICB0YWJsZS5jbGVhclJlbWFwRGlydHkoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGFibGUuc2lkRGlydHkpIHtcbiAgICAgIHRoaXMuX191cGxvYWRJbnN0YW5jZVJlZ2lvbih0aGlzLl9faW5zdGFuY2VTaWRCYXNlUm93LCB1c2VkRW5kLCAoZHN0LCB0ZXhlbE9mZnNldCwgY291bnQpID0+XG4gICAgICAgIHRhYmxlLndyaXRlU2lkVGV4ZWxzKGRzdCwgdGV4ZWxPZmZzZXQsIGNvdW50KVxuICAgICAgKTtcbiAgICAgIHRhYmxlLmNsZWFyU2lkRGlydHkoKTtcbiAgICB9XG4gICAgLy8gV2hlbiBubyBpbnN0YW5jZSBpcyBjdWxsZWQgdGhlIHNoYWRlciBza2lwcyB0aGUgcmVtYXAgbG9va3VwLCBzbyBhIHN0YWxlIHJlbWFwXG4gICAgLy8gcmVnaW9uIGlzIGhhcm1sZXNzIGFuZCB0aGUgdXBsb2FkIGNhbiBiZSBkZWZlcnJlZCB1bnRpbCBhIGN1bGxlZCBwYXNzIG5lZWRzIGl0LlxuICAgIGlmICh0YWJsZS5yZW1hcERpcnR5ICYmIGluc3RhbmNlUmVtYXBJZGVudGl0eSA9PT0gMCkge1xuICAgICAgdGhpcy5fX3VwbG9hZEluc3RhbmNlUmVnaW9uKHRoaXMuX19pbnN0YW5jZVJlbWFwQmFzZVJvdywgTWF0aC5jZWlsKHVzZWRFbmQgLyA0KSwgKGRzdCwgdGV4ZWxPZmZzZXQsIGNvdW50KSA9PlxuICAgICAgICB0YWJsZS53cml0ZVJlbWFwVGV4ZWxzKGRzdCwgdGV4ZWxPZmZzZXQsIGNvdW50KVxuICAgICAgKTtcbiAgICAgIHRhYmxlLmNsZWFyUmVtYXBEaXJ0eSgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBVcGxvYWRzIGB0ZXhlbENvdW50YCB0ZXhlbHMgc3RhcnRpbmcgYXQgYGJhc2VSb3dgIHRvIHRoZSBkYXRhIHRleHR1cmUuIFJvd3MgYXJlXG4gICAqIGB0aGlzLl9fZGF0YVRleHR1cmVXaWR0aGAgdGV4ZWxzIHdpZGUsIHNvIHRoZSBsYXN0IHJvdyBpcyB1cGxvYWRlZCBwYXJ0aWFsbHkuXG4gICAqL1xuICBwcml2YXRlIF9fdXBsb2FkSW5zdGFuY2VSZWdpb24oXG4gICAgYmFzZVJvdzogbnVtYmVyLFxuICAgIHRleGVsQ291bnQ6IG51bWJlcixcbiAgICBmaWxsOiAoZHN0OiBGbG9hdDMyQXJyYXksIHRleGVsT2Zmc2V0OiBudW1iZXIsIGNvdW50OiBudW1iZXIpID0+IHZvaWRcbiAgKTogdm9pZCB7XG4gICAgY29uc3Qgd2lkdGggPSB0aGlzLl9fZGF0YVRleHR1cmVXaWR0aDtcbiAgICBsZXQgcmVtYWluaW5nID0gdGV4ZWxDb3VudDtcbiAgICBsZXQgdGV4ZWxPZmZzZXQgPSAwO1xuICAgIGxldCByb3cgPSBiYXNlUm93O1xuICAgIHdoaWxlIChyZW1haW5pbmcgPiAwKSB7XG4gICAgICBjb25zdCBjb3VudCA9IE1hdGgubWluKHJlbWFpbmluZywgd2lkdGgpO1xuICAgICAgY29uc3QgZGF0YSA9IG5ldyBGbG9hdDMyQXJyYXkoY291bnQgKiA0KTtcbiAgICAgIGZpbGwoZGF0YSwgdGV4ZWxPZmZzZXQsIGNvdW50KTtcbiAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkudXBkYXRlVGV4dHVyZSh0aGlzLl9fZGF0YVRleHR1cmVVaWQsIGRhdGEsIHtcbiAgICAgICAgbGV2ZWw6IDAsXG4gICAgICAgIG9mZnNldFg6IDAsXG4gICAgICAgIG9mZnNldFk6IHJvdyxcbiAgICAgICAgd2lkdGg6IGNvdW50LFxuICAgICAgICBoZWlnaHQ6IDEsXG4gICAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXQuUkdCQSxcbiAgICAgICAgdHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgIH0pO1xuICAgICAgcmVtYWluaW5nIC09IGNvdW50O1xuICAgICAgdGV4ZWxPZmZzZXQgKz0gY291bnQ7XG4gICAgICByb3crKztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlcyB0aGUgY3VycmVudCBkYXRhIHRleHR1cmUgYW5kIGZyZWVzIGFzc29jaWF0ZWQgR1BVIHJlc291cmNlcy5cbiAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIGNhbGxlZCB3aGVuIHRoZSBkYXRhIHRleHR1cmUgbmVlZHMgdG8gYmUgcmVjcmVhdGVkXG4gICAqIG9yIHdoZW4gY2xlYW5pbmcgdXAgcmVzb3VyY2VzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBBZnRlciBjYWxsaW5nIHRoaXMgbWV0aG9kLCB0aGUgZGF0YSB0ZXh0dXJlIFVJRCBpcyByZXNldCB0byBhbiBpbnZhbGlkIHN0YXRlLFxuICAgKiBhbmQgYSBuZXcgZGF0YSB0ZXh0dXJlIHdpbGwgYmUgY3JlYXRlZCBvbiB0aGUgbmV4dCByZW5kZXJpbmcgY3ljbGUuXG4gICAqL1xuICBkZWxldGUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX19kYXRhVGV4dHVyZVVpZCAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmRlbGV0ZVRleHR1cmUodGhpcy5fX2RhdGFUZXh0dXJlVWlkKTtcbiAgICAgIHRoaXMuX19kYXRhVGV4dHVyZVVpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgIH1cbiAgICB0aGlzLl9faW5zdGFuY2VTaWRDYXBhY2l0eSA9IDA7XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlV2lkdGggPSAwO1xuICAgIHRoaXMuX19kYXRhVGV4dHVyZU1vcnBoRGF0YUJ5dGVMZW5ndGggPSAwO1xuICAgIC8vIFRoZSBvbGQgdGV4dHVyZSBvYmplY3QgaXMgZ29uZSwgc28gdGhlIG5leHQgZHJhdyBtdXN0IGJpbmQgdGhlIHByb2dyYW0gYW5kIHRoZVxuICAgIC8vIGRhdGEgdGV4dHVyZSBhZ2FpbiBldmVuIGlmIHRoZSBzYW1lIHNoYWRlciBwcm9ncmFtIGlzIHN0aWxsIGN1cnJlbnQuXG4gICAgdGhpcy5fX29uRGVsZXRlZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgdGhlIHRleHR1cmUgd2hlbiB0aGUgZW5naW5lIGlzIGRlc3Ryb3llZC5cbiAgICovXG4gIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGlmICh0aGlzLl9fZGF0YVRleHR1cmVVaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVUZXh0dXJlKHRoaXMuX19kYXRhVGV4dHVyZVVpZCk7XG4gICAgICB0aGlzLl9fZGF0YVRleHR1cmVVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICB9XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLHFCQUFxQjtBQUM5QixTQUFTLG1CQUFtQjtBQUM1QixTQUFTLHFCQUFxQjtBQUM5QixTQUFTLGNBQWM7QUFDdkIsU0FBUywrQkFBK0I7QUFDeEMsU0FBUywwQkFBMEI7QUFhNUIsSUFBTSxtQkFBTixNQUF1QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQXdCNUIsWUFBWSxRQUFnQixXQUF1QjtBQXJCbkQsU0FBUSxtQkFBd0Msd0JBQXdCO0FBRXhFO0FBQUEsU0FBUUEsS0FBcUI7QUFDN0IsU0FBUUMsS0FBdUI7QUFDL0IsU0FBUUMsS0FBeUI7QUFDakMsU0FBUUMsS0FBd0I7QUFDaEMsU0FBUUMsS0FBMEI7QUFDbEMsU0FBUUMsS0FBd0I7QUFNaEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQVFDLEtBQW1DO0FBQzNDLFNBQVFDLEtBQW1DO0FBUXpDLFNBQUtDLElBQVc7QUFDaEIsU0FBS0MsS0FBYztBQUFBLEVBQ3JCO0FBQUE7QUFBQSxFQUdBLElBQUksYUFBa0M7QUFDcEMsV0FBTyxLQUFLO0FBQUEsRUFDZDtBQUFBO0FBQUEsRUFHQSxJQUFJLHNCQUE4QjtBQUNoQyxXQUFPLEtBQUtOO0FBQUEsRUFDZDtBQUFBO0FBQUEsRUFHQSxJQUFJLHdCQUFnQztBQUNsQyxXQUFPLEtBQUtDO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFlQSxTQUFlO0FBQ2IsVUFBTSxnQkFBZ0IsS0FBS0ksRUFBUztBQUdwQyxVQUFNLG9CQUFvQixjQUFjLHFCQUFxQixVQUFVLGVBQWU7QUFDdEYsVUFBTSx3QkFBd0Isa0JBQWtCLE9BQU8sQ0FBQyxLQUFLLFNBQVMsTUFBTSxNQUFNLENBQUM7QUFDbkYsVUFBTSx5QkFBeUIsY0FBYyxXQUFXLFVBQVUsZUFBZTtBQUNqRixVQUFNLDZCQUE2Qix1QkFBdUI7QUFDMUQsUUFBSSwrQkFBK0IsS0FBS0QsSUFBa0M7QUFDeEUsV0FBS0EsS0FBbUM7QUFDeEMsV0FBSyxPQUFPO0FBQUEsSUFDZDtBQUVBLFVBQU0sTUFBTSxLQUFLQyxFQUFTLHdCQUF3QjtBQUNsRCxRQUFJLE9BQU8sTUFBTTtBQUNmO0FBQUEsSUFDRjtBQUNBLFVBQU0sbUJBQW1CLElBQUksa0JBQWtCO0FBQy9DLFFBQUksS0FBSyxxQkFBcUIsd0JBQXdCLHlCQUF5QjtBQUM3RSxZQUFNLCtCQUErQix3QkFBd0IsSUFBSTtBQUNqRSxZQUFNLG9CQUFvQixLQUFLLEtBQUssK0JBQStCLGdCQUFnQjtBQUNuRixZQUFNLHNCQUFzQixtQkFBbUIsb0JBQW9CLElBQUk7QUFFdkUsWUFBTSxxQkFBcUIsS0FBS0EsRUFBUztBQUN6QyxZQUFNLHFCQUFxQixtQkFBbUIsdUJBQXVCO0FBQ3JFLFVBQUksa0JBQWtCO0FBQ3RCLGVBQVMsSUFBSSxHQUFHLElBQUksdUJBQXVCLFFBQVEsS0FBSztBQUN0RCxjQUFNLHdCQUF3Qix1QkFBdUIsQ0FBQztBQUV0RCxjQUFNLGlDQUFpQyxzQkFBc0I7QUFDN0QsWUFBSSxpQ0FBaUMscUJBQXFCO0FBQ3hELGlCQUFPLFFBQVEsS0FBSyx1REFBdUQ7QUFBQSxRQUM3RTtBQUNBLGNBQU0sYUFBYSxJQUFJLGFBQWEsc0JBQXNCLGVBQWUsQ0FBQztBQUMxRSxtQkFBVyxDQUFDLE9BQU8sR0FBRyxLQUFLO0FBQUEsVUFDekI7QUFBQSxVQUNBLGtCQUFrQixLQUFLLElBQUksZ0NBQWdDLG1CQUFtQjtBQUFBLFVBQzlFO0FBQUEsUUFDRixHQUFHO0FBQ0QsZUFBS0UsR0FBMEIsWUFBWSxpQkFBaUIsT0FBTyxLQUFLLGdCQUFnQjtBQUFBLFFBQzFGO0FBRUEsMkJBQW1CLHNCQUFzQjtBQUFBLE1BQzNDO0FBSUEsaUJBQVcsQ0FBQyxPQUFPLEdBQUcsS0FBSyxtQkFBbUIscUJBQXFCLEdBQUc7QUFDcEUsWUFBSSxhQUFhO0FBQ2pCLG1CQUFXLFVBQVUsd0JBQXdCO0FBQzNDLGdCQUFNLFdBQVcsYUFBYSxPQUFPO0FBQ3JDLGNBQUksU0FBUyxjQUFjLE9BQU8sVUFBVTtBQUMxQyxrQkFBTSxhQUFhLElBQUksYUFBYSxPQUFPLGVBQWUsQ0FBQztBQUMzRCxpQkFBS0EsR0FBMEIsWUFBWSxZQUFZLE9BQU8sS0FBSyxnQkFBZ0I7QUFDbkY7QUFBQSxVQUNGO0FBQ0EsdUJBQWE7QUFBQSxRQUNmO0FBQUEsTUFDRjtBQUFBLElBQ0YsT0FBTztBQUNMLFlBQU0sZUFBZSxjQUFjLFdBQVcsVUFBVSxhQUFhO0FBTXJFLFlBQU0seUJBQXlCLG1CQUFtQixJQUFJO0FBQ3RELFlBQU0sMEJBQWtDLHVCQUF1QjtBQUFBLFFBQzdELFlBQVUsS0FBSyxLQUFLLE9BQU8sYUFBYSxzQkFBc0IsSUFBSTtBQUFBLE1BQ3BFO0FBQ0EsWUFBTSw4QkFBOEIsd0JBQXdCLE9BQU8sQ0FBQyxLQUFLLFNBQVMsTUFBTSxNQUFNLENBQUM7QUFDL0YsWUFBTSx3QkFBd0IsYUFBYSxPQUFPLENBQUMsS0FBSyxXQUFXLE1BQU0sT0FBTyxZQUFZLENBQUM7QUFDN0YsWUFBTSxXQUFXLEtBQUs7QUFBQSxRQUNwQixLQUFLLE1BQU0sOEJBQThCLHlCQUF5QixzQkFBc0I7QUFBQSxRQUN4RjtBQUFBLE1BQ0Y7QUFLQSxZQUFNLHVCQUNKLEtBQUtGLEVBQVMsT0FBTyxzQkFBc0IsS0FBS0EsRUFBUyx3QkFBd0I7QUFDbkYsWUFBTSxXQUFXLEtBQUtBLEVBQVMsd0JBQXdCO0FBQ3ZELFlBQU0sa0JBQWtCLHVCQUF1QixLQUFLLElBQUksU0FBUyxTQUFTLENBQUMsSUFBSTtBQUMvRSxZQUFNLFVBQVUsdUJBQXVCLEtBQUssSUFBSSxLQUFLLEtBQUssa0JBQWtCLGdCQUFnQixHQUFHLENBQUMsSUFBSTtBQUNwRyxZQUFNLFlBQVksdUJBQ2QsS0FBSyxJQUFJLEtBQUssS0FBSyxLQUFLLEtBQUssa0JBQWtCLENBQUMsSUFBSSxnQkFBZ0IsR0FBRyxDQUFDLElBQ3hFO0FBQ0osWUFBTSxvQkFBb0IsV0FBVyxVQUFVO0FBQy9DLFdBQUtSLEtBQXFCO0FBQzFCLFdBQUtDLEtBQXVCO0FBQzVCLFdBQUtDLEtBQXlCLFdBQVc7QUFDekMsV0FBS0MsS0FBd0IsS0FBS0YsS0FBdUI7QUFDekQsV0FBS0csS0FBMEIsS0FBS0YsS0FBeUI7QUFDN0QsV0FBS0csS0FBd0I7QUFDN0IsV0FBS0MsS0FBbUM7QUFDeEMsVUFBSSxzQkFBc0I7QUFFeEIsaUJBQVMsYUFBYTtBQUFBLE1BQ3hCO0FBRUEsV0FBS0UsRUFBUyxZQUFZLGlEQUFpRDtBQUszRSxXQUFLLG1CQUFtQixLQUFLQSxFQUFTLHdCQUF3QixtQkFBbUI7QUFBQSxRQUMvRSxRQUFRO0FBQUEsUUFDUixnQkFBZ0IsY0FBYztBQUFBLFFBQzlCLE9BQU87QUFBQSxRQUNQLFFBQVE7QUFBQSxNQUNWLENBQUM7QUFDRCxVQUFJLGdCQUFnQjtBQUNwQiw2QkFBdUIsUUFBUSxDQUFDLFFBQVEsTUFBTTtBQUU1QyxhQUFLRTtBQUFBLFVBQ0gsSUFBSSxhQUFhLE9BQU8sZUFBZSxDQUFDO0FBQUEsVUFDeEM7QUFBQSxVQUNBO0FBQUEsVUFDQSxnQkFBZ0IsT0FBTztBQUFBLFVBQ3ZCO0FBQUEsUUFDRjtBQUNBLHlCQUFpQix3QkFBd0IsQ0FBQztBQUFBLE1BQzVDLENBQUM7QUFDRCxtQkFBYSxRQUFRLFlBQVU7QUFDN0IsYUFBS0E7QUFBQSxVQUNILElBQUksYUFBYSxPQUFPLGVBQWUsQ0FBQztBQUFBLFVBQ3hDO0FBQUEsVUFDQTtBQUFBLFVBQ0EsZ0JBQWdCLE9BQU87QUFBQSxVQUN2QjtBQUFBLFFBQ0Y7QUFDQSx5QkFBaUIsT0FBTztBQUFBLE1BQzFCLENBQUM7QUFHRCxXQUFLRixFQUFTLG1CQUFtQixxQkFBcUI7QUFBQSxJQUN4RDtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVUUUsR0FDTixZQUNBLGlCQUNBLE9BQ0EsS0FDQSxPQUNBO0FBQ0EsVUFBTSxhQUFhLEtBQUtGLEVBQVM7QUFDakMsUUFBSSxRQUFRLEtBQUssTUFBTSxRQUFRLEVBQUU7QUFDakMsVUFBTSxXQUFXLEtBQUssS0FBSyxNQUFNLEVBQUU7QUFDbkMsVUFBTSxhQUFhLGtCQUFrQjtBQUNyQyxVQUFNLFNBQVMsQ0FBQyxHQUFXLEdBQVcsR0FBVyxHQUFXLGVBQXVCO0FBQ2pGLFlBQU0sUUFBUSxhQUFhLGNBQWM7QUFDekMsaUJBQVcsY0FBYyxLQUFLLGtCQUFrQixXQUFXLFNBQVMsTUFBTSxPQUFPLElBQUksSUFBSSxDQUFDLEdBQUc7QUFBQSxRQUMzRixPQUFPO0FBQUEsUUFDUCxTQUFTO0FBQUEsUUFDVCxTQUFTO0FBQUEsUUFDVCxPQUFPO0FBQUEsUUFDUCxRQUFRO0FBQUEsUUFDUixRQUFRLFlBQVk7QUFBQSxRQUNwQixNQUFNLGNBQWM7QUFBQSxNQUN0QixDQUFDO0FBQUEsSUFDSDtBQUNBLFdBQU8sUUFBUSxVQUFVO0FBQ3ZCLFlBQU0sSUFBSSxRQUFRO0FBQ2xCLFlBQU0sSUFBSSxLQUFLLE1BQU0sUUFBUSxLQUFLO0FBQ2xDLFVBQUksTUFBTSxLQUFLLFdBQVcsUUFBUSxPQUFPO0FBRXZDLGNBQU0sUUFBUSxLQUFLLElBQUksUUFBUSxHQUFHLFdBQVcsS0FBSztBQUNsRCxlQUFPLEdBQUcsR0FBRyxPQUFPLEdBQUcsS0FBSztBQUM1QixpQkFBUztBQUFBLE1BQ1gsT0FBTztBQUVMLGNBQU0sT0FBTyxLQUFLLE9BQU8sV0FBVyxTQUFTLEtBQUs7QUFDbEQsZUFBTyxHQUFHLEdBQUcsT0FBTyxNQUFNLEtBQUs7QUFDL0IsaUJBQVMsT0FBTztBQUFBLE1BQ2xCO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVdBLDBCQUFnQztBQUM5QixRQUFJLEtBQUsscUJBQXFCLHdCQUF3Qix5QkFBeUI7QUFFN0U7QUFBQSxJQUNGO0FBQ0EsVUFBTSxlQUFlLEtBQUtBLEVBQVMsY0FBYyxXQUFXLFVBQVUsYUFBYTtBQUNuRixRQUFJLHNCQUFzQjtBQUMxQixlQUFXLFVBQVUsY0FBYztBQUNqQyw2QkFBdUIsT0FBTztBQUFBLElBQ2hDO0FBQ0EsUUFBSSx3QkFBd0IsS0FBS0YsSUFBa0M7QUFDakUsV0FBSyxPQUFPO0FBQUEsSUFDZDtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsd0NBQThDO0FBQzVDLFVBQU0scUJBQ0osS0FBS0UsRUFBUyxPQUFPLHNCQUFzQixLQUFLQSxFQUFTLHdCQUF3QjtBQUNuRixRQUFJLG9CQUFvQjtBQUN0QixZQUFNLFdBQVcsS0FBS0EsRUFBUyx3QkFBd0I7QUFDdkQsVUFDRSxLQUFLLHFCQUFxQix3QkFBd0IsMkJBQ2xELFNBQVMsVUFBVSxLQUFLSCxJQUN4QjtBQUNBLGFBQUssT0FBTztBQUFBLE1BQ2Q7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVVBLHdCQUF3QixPQUF5Qix1QkFBcUM7QUFDcEYsUUFBSSxLQUFLLHFCQUFxQix3QkFBd0IsMkJBQTJCLEtBQUtMLE1BQXNCLEdBQUc7QUFDN0c7QUFBQSxJQUNGO0FBQ0EsVUFBTSxVQUFVLE1BQU07QUFDdEIsUUFBSSxXQUFXLEdBQUc7QUFDaEIsWUFBTSxjQUFjO0FBQ3BCLFlBQU0sZ0JBQWdCO0FBQ3RCO0FBQUEsSUFDRjtBQUVBLFFBQUksTUFBTSxVQUFVO0FBQ2xCLFdBQUtXO0FBQUEsUUFBdUIsS0FBS1Y7QUFBQSxRQUFzQjtBQUFBLFFBQVMsQ0FBQyxLQUFLLGFBQWEsVUFDakYsTUFBTSxlQUFlLEtBQUssYUFBYSxLQUFLO0FBQUEsTUFDOUM7QUFDQSxZQUFNLGNBQWM7QUFBQSxJQUN0QjtBQUdBLFFBQUksTUFBTSxjQUFjLDBCQUEwQixHQUFHO0FBQ25ELFdBQUtVO0FBQUEsUUFBdUIsS0FBS1Q7QUFBQSxRQUF3QixLQUFLLEtBQUssVUFBVSxDQUFDO0FBQUEsUUFBRyxDQUFDLEtBQUssYUFBYSxVQUNsRyxNQUFNLGlCQUFpQixLQUFLLGFBQWEsS0FBSztBQUFBLE1BQ2hEO0FBQ0EsWUFBTSxnQkFBZ0I7QUFBQSxJQUN4QjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTVFTLEdBQ04sU0FDQSxZQUNBLE1BQ007QUFDTixVQUFNLFFBQVEsS0FBS1g7QUFDbkIsUUFBSSxZQUFZO0FBQ2hCLFFBQUksY0FBYztBQUNsQixRQUFJLE1BQU07QUFDVixXQUFPLFlBQVksR0FBRztBQUNwQixZQUFNLFFBQVEsS0FBSyxJQUFJLFdBQVcsS0FBSztBQUN2QyxZQUFNLE9BQU8sSUFBSSxhQUFhLFFBQVEsQ0FBQztBQUN2QyxXQUFLLE1BQU0sYUFBYSxLQUFLO0FBQzdCLFdBQUtRLEVBQVMsd0JBQXdCLGNBQWMsS0FBSyxrQkFBa0IsTUFBTTtBQUFBLFFBQy9FLE9BQU87QUFBQSxRQUNQLFNBQVM7QUFBQSxRQUNULFNBQVM7QUFBQSxRQUNULE9BQU87QUFBQSxRQUNQLFFBQVE7QUFBQSxRQUNSLFFBQVEsWUFBWTtBQUFBLFFBQ3BCLE1BQU0sY0FBYztBQUFBLE1BQ3RCLENBQUM7QUFDRCxtQkFBYTtBQUNiLHFCQUFlO0FBQ2Y7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBV0EsU0FBZTtBQUNiLFFBQUksS0FBSyxvQkFBb0IsTUFBTTtBQUNqQyxXQUFLQSxFQUFTLHdCQUF3QixjQUFjLEtBQUssZ0JBQWdCO0FBQ3pFLFdBQUssbUJBQW1CLHdCQUF3QjtBQUFBLElBQ2xEO0FBQ0EsU0FBS0gsS0FBd0I7QUFDN0IsU0FBS0wsS0FBcUI7QUFDMUIsU0FBS00sS0FBbUM7QUFHeEMsU0FBS0csR0FBWTtBQUFBLEVBQ25CO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLQSxVQUFnQjtBQUNkLFVBQU0sMEJBQTBCLEtBQUtELEVBQVM7QUFDOUMsUUFBSSxLQUFLLHFCQUFxQix3QkFBd0IseUJBQXlCO0FBQzdFLDhCQUF3QixjQUFjLEtBQUssZ0JBQWdCO0FBQzNELFdBQUssbUJBQW1CLHdCQUF3QjtBQUFBLElBQ2xEO0FBQUEsRUFDRjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2RhdGFUZXh0dXJlV2lkdGgiLCAiX19pbnN0YW5jZVNpZEJhc2VSb3ciLCAiX19pbnN0YW5jZVJlbWFwQmFzZVJvdyIsICJfX2luc3RhbmNlU2lkQmFzZVZlYzQiLCAiX19pbnN0YW5jZVJlbWFwQmFzZVZlYzQiLCAiX19pbnN0YW5jZVNpZENhcGFjaXR5IiwgIl9fZGF0YVRleHR1cmVNb3JwaERhdGFCeXRlTGVuZ3RoIiwgIl9fbGFzdEdwdUluc3RhbmNlRGF0YUJ1ZmZlckNvdW50IiwgIl9fZW5naW5lIiwgIl9fb25EZWxldGVkIiwgIl9fdXBsb2FkRGF0YVRleHR1cmVUZXhlbHMiLCAiX191cGxvYWRJbnN0YW5jZVJlZ2lvbiJdCn0K
