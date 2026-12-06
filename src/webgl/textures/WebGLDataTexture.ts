import { BufferUse } from '../../foundation/definitions/BufferUse';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { PixelFormat } from '../../foundation/definitions/PixelFormat';
import { TextureFormat } from '../../foundation/definitions/TextureFormat';
import { Logger } from '../../foundation/misc/Logger';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import { subtractByteRanges } from '../../foundation/renderer/lightCluster/LightClusterLayout';
import type { Engine } from '../../foundation/system/Engine';
import type { Byte, CGAPIResourceHandle } from '../../types/CommonTypes';
import type { InstanceSidTable } from '../draw/InstanceSidTable';

/**
 * The data texture of the WebGL2 renderer: an RGBA32F texture that holds the GPU instance data (the component and
 * material data read by the shaders), the morph target data after it, and, for multi-draw rendering, the instance
 * SID / remap tables in reserved rows at the end.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls `update` when the GPU instance data changed and binds the texture to
 * texture unit 0 when it draws.
 */
export class WebGLDataTexture {
  private __engine: Engine;
  private __onDeleted: () => void;
  private __dataTextureUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  /** Layout of the instance SID / remap regions inside the data texture. */
  private __dataTextureWidth = 0;
  private __instanceSidBaseRow = 0;
  private __instanceRemapBaseRow = 0;
  private __instanceSidBaseVec4 = 0;
  private __instanceRemapBaseVec4 = 0;
  private __instanceSidCapacity = 0;
  /**
   * Total byte length of the GPUVertexData (morph target) buffers that the current data texture
   * contains. They are appended after the instance data, so the texture has to be recreated when
   * a mesh setup adds new ones.
   */
  private __dataTextureMorphDataByteLength = 0;
  private __lastGpuInstanceDataBufferCount = -1;

  /**
   * @param engine - The engine
   * @param onDeleted - Called whenever the texture is deleted (to be recreated by the next `update`), so that the
   *   owner binds the new texture at the next draw
   */
  constructor(engine: Engine, onDeleted: () => void) {
    this.__engine = engine;
    this.__onDeleted = onDeleted;
  }

  /** The texture, or `InvalidCGAPIResourceUid` until the next `update` creates it. */
  get textureUid(): CGAPIResourceHandle {
    return this.__dataTextureUid;
  }

  /** The index (in vec4 texels) of the instance SID region in the data texture. */
  get instanceSidBaseVec4(): number {
    return this.__instanceSidBaseVec4;
  }

  /** The index (in vec4 texels) of the instance remap region in the data texture. */
  get instanceRemapBaseVec4(): number {
    return this.__instanceRemapBaseVec4;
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
  update(): void {
    const memoryManager = this.__engine.memoryManager;

    // the GPU global Storage
    const sizesOfTheBuffers = memoryManager.getSizesOfTheBuffers(BufferUse.GPUInstanceData);
    const totalSizeOfTheBuffers = sizesOfTheBuffers.reduce((acc, size) => acc + size, 0);
    const gpuInstanceDataBuffers = memoryManager.getBuffers(BufferUse.GPUInstanceData);
    const gpuInstanceDataBufferCount = gpuInstanceDataBuffers.length;
    if (gpuInstanceDataBufferCount !== this.__lastGpuInstanceDataBufferCount) {
      this.__lastGpuInstanceDataBufferCount = gpuInstanceDataBufferCount;
      this.delete();
    }

    const glw = this.__engine.webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null) {
      return;
    }
    const dataTextureWidth = glw.getMaxTextureSize();
    if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const totalSizeOfTheBuffersInTexel = totalSizeOfTheBuffers / 4 / 4;
      const dataTextureHeight = Math.ceil(totalSizeOfTheBuffersInTexel / dataTextureWidth);
      const dataTextureByteSize = dataTextureWidth * dataTextureHeight * 4 * 4;
      // The light cluster lists are large and uploaded as dirty ranges, so the generic upload skips them.
      const lightClusterSystem = this.__engine.lightClusterSystem;
      const excludedByteRanges = lightClusterSystem._getExcludedByteRanges();
      let layerByteOffset = 0;
      for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
        const gpuInstanceDataBuffer = gpuInstanceDataBuffers[i];
        // Only the bytes in use are uploaded. The rest of the layer is allocated but never read.
        const bufferSizeForDataTextureInByte = gpuInstanceDataBuffer.takenSizeInByte;
        if (bufferSizeForDataTextureInByte > dataTextureByteSize) {
          Logger.default.warn('The buffer size exceeds the size of the data texture.');
        }
        const layerArray = new Float32Array(gpuInstanceDataBuffer.getArrayBuffer());
        for (const [start, end] of subtractByteRanges(
          layerByteOffset,
          layerByteOffset + Math.min(bufferSizeForDataTextureInByte, dataTextureByteSize),
          excludedByteRanges
        )) {
          this.__uploadDataTextureTexels(layerArray, layerByteOffset, start, end, dataTextureWidth);
        }

        layerByteOffset += gpuInstanceDataBuffer.byteLength;
      }
      // Upload the byte ranges the light cluster system rebuilt on the CPU since the last frame. They were skipped
      // by the generic upload above; the ranges of a view never cross a buffer boundary (a view region is allocated
      // in one buffer), so the layer can be found with a simple containment test.
      for (const [start, end] of lightClusterSystem._takeDirtyByteRanges()) {
        let layerStart = 0;
        for (const buffer of gpuInstanceDataBuffers) {
          const layerEnd = layerStart + buffer.byteLength;
          if (start >= layerStart && end <= layerEnd) {
            const layerArray = new Float32Array(buffer.getArrayBuffer());
            this.__uploadDataTextureTexels(layerArray, layerStart, start, end, dataTextureWidth);
            break;
          }
          layerStart = layerEnd;
        }
      }
    } else {
      const morphBuffers = memoryManager.getBuffers(BufferUse.GPUVertexData);

      // Reserve the whole capacity of each GPU instance data buffer (aligned to the rows of the texture),
      // and place the morph data after them. This layout matches the update path above and the locations
      // used by shaders (see MemoryManager.getByteOffsetOfExistingBuffers), and allocations after the creation
      // of the texture (e.g. bone data of a SkeletalComponent) never overwrite the morph data.
      const dataTextureWidthInByte = dataTextureWidth * 4 * 4;
      const instanceDataRegionSizes: Byte[] = gpuInstanceDataBuffers.map(
        buffer => Math.ceil(buffer.byteLength / dataTextureWidthInByte) * dataTextureWidthInByte
      );
      const instanceDataRegionTotalSize = instanceDataRegionSizes.reduce((acc, size) => acc + size, 0);
      const morphBufferByteLength = morphBuffers.reduce((acc, buffer) => acc + buffer.byteLength, 0);
      const dataRows = Math.max(
        Math.ceil((instanceDataRegionTotalSize + morphBufferByteLength) / dataTextureWidthInByte),
        1
      );

      // Append the instance SID / remap tables to the data texture so that multi-draw
      // rendering does not consume extra texture units (mobile texture unit limits).
      // The rows are only reserved while the feature is usable.
      const isInstanceSidEnabled =
        this.__engine.config.isMultiDrawEnabled && this.__engine.webglResourceRepository.isInstanceSidTextureCapable;
      const sidTable = this.__engine.webglResourceRepository.instanceSidTable;
      const sidSlotCapacity = isInstanceSidEnabled ? Math.max(sidTable.usedEnd, 1) : 0;
      const sidRows = isInstanceSidEnabled ? Math.max(Math.ceil(sidSlotCapacity / dataTextureWidth), 1) : 0;
      const remapRows = isInstanceSidEnabled
        ? Math.max(Math.ceil(Math.ceil(sidSlotCapacity / 4) / dataTextureWidth), 1)
        : 0;
      const dataTextureHeight = dataRows + sidRows + remapRows;
      this.__dataTextureWidth = dataTextureWidth;
      this.__instanceSidBaseRow = dataRows;
      this.__instanceRemapBaseRow = dataRows + sidRows;
      this.__instanceSidBaseVec4 = this.__instanceSidBaseRow * dataTextureWidth;
      this.__instanceRemapBaseVec4 = this.__instanceRemapBaseRow * dataTextureWidth;
      this.__instanceSidCapacity = sidSlotCapacity;
      this.__dataTextureMorphDataByteLength = morphBufferByteLength;
      if (isInstanceSidEnabled) {
        // The new texture starts zeroed, so both regions must be uploaded again.
        sidTable.markAllDirty();
      }

      this.__engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData = instanceDataRegionTotalSize;

      // Create the storage without uploading its whole (mostly unused) capacity. texStorage2D zero-fills
      // the texture, and only the bytes in use are uploaded below, so a recreation costs the data in use
      // (e.g. a few hundred KB) instead of the full reserved pool (128 MB at the default ratios).
      this.__dataTextureUid = this.__engine.webglResourceRepository.createTexStorage2D({
        levels: 1,
        internalFormat: TextureFormat.RGBA32F,
        width: dataTextureWidth,
        height: dataTextureHeight,
      });
      let dstByteOffset = 0;
      gpuInstanceDataBuffers.forEach((buffer, i) => {
        // The rest of the region is not taken yet, so it stays zero.
        this.__uploadDataTextureTexels(
          new Float32Array(buffer.getArrayBuffer()),
          dstByteOffset,
          dstByteOffset,
          dstByteOffset + buffer.takenSizeInByte,
          dataTextureWidth
        );
        dstByteOffset += instanceDataRegionSizes[i];
      });
      morphBuffers.forEach(buffer => {
        this.__uploadDataTextureTexels(
          new Float32Array(buffer.getArrayBuffer()),
          dstByteOffset,
          dstByteOffset,
          dstByteOffset + buffer.byteLength,
          dataTextureWidth
        );
        dstByteOffset += buffer.byteLength;
      });

      // The new texture contains everything, including the light clusters built on the CPU.
      this.__engine.lightClusterSystem._takeDirtyByteRanges();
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
  private __uploadDataTextureTexels(
    layerArray: Float32Array,
    layerByteOffset: number,
    start: number,
    end: number,
    width: number
  ) {
    const repository = this.__engine.webglResourceRepository;
    let texel = Math.floor(start / 16);
    const endTexel = Math.ceil(end / 16);
    const layerTexel = layerByteOffset / 16;
    const upload = (x: number, y: number, w: number, h: number, firstTexel: number) => {
      const from = (firstTexel - layerTexel) * 4;
      repository.updateTexture(this.__dataTextureUid, layerArray.subarray(from, from + w * h * 4), {
        level: 0,
        offsetX: x,
        offsetY: y,
        width: w,
        height: h,
        format: PixelFormat.RGBA,
        type: ComponentType.Float,
      });
    };
    while (texel < endTexel) {
      const x = texel % width;
      const y = Math.floor(texel / width);
      if (x !== 0 || endTexel - texel < width) {
        // a partial row
        const count = Math.min(width - x, endTexel - texel);
        upload(x, y, count, 1, texel);
        texel += count;
      } else {
        // full rows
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
  recreateIfMorphDataGrew(): void {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      // The next prerender creates the texture with the current data.
      return;
    }
    const morphBuffers = this.__engine.memoryManager.getBuffers(BufferUse.GPUVertexData);
    let morphDataByteLength = 0;
    for (const buffer of morphBuffers) {
      morphDataByteLength += buffer.byteLength;
    }
    if (morphDataByteLength !== this.__dataTextureMorphDataByteLength) {
      this.delete();
    }
  }

  /**
   * Recreates the data texture when the instance SID / remap regions appended to it are too small: when the number
   * of stable instance slots outgrows the currently reserved rows.
   */
  recreateIfInstanceSidCapacityExceeded(): void {
    const instanceSidEnabled =
      this.__engine.config.isMultiDrawEnabled && this.__engine.webglResourceRepository.isInstanceSidTextureCapable;
    if (instanceSidEnabled) {
      const sidTable = this.__engine.webglResourceRepository.instanceSidTable;
      if (
        this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid &&
        sidTable.usedEnd > this.__instanceSidCapacity
      ) {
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
  uploadInstanceSidTables(table: InstanceSidTable, instanceRemapIdentity: number): void {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid || this.__dataTextureWidth <= 0) {
      return;
    }
    const usedEnd = table.usedEnd;
    if (usedEnd <= 0) {
      table.clearSidDirty();
      table.clearRemapDirty();
      return;
    }

    if (table.sidDirty) {
      this.__uploadInstanceRegion(this.__instanceSidBaseRow, usedEnd, (dst, texelOffset, count) =>
        table.writeSidTexels(dst, texelOffset, count)
      );
      table.clearSidDirty();
    }
    // When no instance is culled the shader skips the remap lookup, so a stale remap
    // region is harmless and the upload can be deferred until a culled pass needs it.
    if (table.remapDirty && instanceRemapIdentity === 0) {
      this.__uploadInstanceRegion(this.__instanceRemapBaseRow, Math.ceil(usedEnd / 4), (dst, texelOffset, count) =>
        table.writeRemapTexels(dst, texelOffset, count)
      );
      table.clearRemapDirty();
    }
  }

  /**
   * Uploads `texelCount` texels starting at `baseRow` to the data texture. Rows are
   * `this.__dataTextureWidth` texels wide, so the last row is uploaded partially.
   */
  private __uploadInstanceRegion(
    baseRow: number,
    texelCount: number,
    fill: (dst: Float32Array, texelOffset: number, count: number) => void
  ): void {
    const width = this.__dataTextureWidth;
    let remaining = texelCount;
    let texelOffset = 0;
    let row = baseRow;
    while (remaining > 0) {
      const count = Math.min(remaining, width);
      const data = new Float32Array(count * 4);
      fill(data, texelOffset, count);
      this.__engine.webglResourceRepository.updateTexture(this.__dataTextureUid, data, {
        level: 0,
        offsetX: 0,
        offsetY: row,
        width: count,
        height: 1,
        format: PixelFormat.RGBA,
        type: ComponentType.Float,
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
  delete(): void {
    if (this.__dataTextureUid != null) {
      this.__engine.webglResourceRepository.deleteTexture(this.__dataTextureUid);
      this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    this.__instanceSidCapacity = 0;
    this.__dataTextureWidth = 0;
    this.__dataTextureMorphDataByteLength = 0;
    // The old texture object is gone, so the next draw must bind the program and the
    // data texture again even if the same shader program is still current.
    this.__onDeleted();
  }

  /**
   * Deletes the texture when the engine is destroyed.
   */
  destroy(): void {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteTexture(this.__dataTextureUid);
      this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }
}
