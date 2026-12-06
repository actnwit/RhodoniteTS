import { BlendShapeComponent } from '../../foundation/components/BlendShape/BlendShapeComponent';
import { BufferUse } from '../../foundation/definitions/BufferUse';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Accessor } from '../../foundation/memory/Accessor';
import type { Buffer } from '../../foundation/memory/Buffer';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle } from '../../types/CommonTypes';
import { WebGpuLightClusterBuilder } from '../gpuDriven/WebGpuLightClusterBuilder';

/**
 * Uploads the per-frame storage buffers of the WebGPU strategy: the GPU instance data (with the light
 * clusters built on the GPU), the blend shape data and the morph target offsets and weights.
 *
 * Owned by `WebGpuStrategyBasic`, which calls it from common_$load, prerender and destroy.
 */
export class WebGpuStrategyStorage {
  private __engine: Engine;
  private __storageBufferUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __storageBlendShapeBufferUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __uniformMorphOffsetsTypedArray?: Uint32Array;
  private __uniformMorphWeightsTypedArray?: Float32Array;
  private __isPreviousMorphWeightsSettled = true;
  private __lightClusterBuilder?: WebGpuLightClusterBuilder;
  private __lastLightClusterBuildDataVersion = -1;
  private __lastGpuInstanceDataBufferCount = -1;
  private __lastMorphOffsetsUniformDataSize = -1;
  private __lastMorphWeightsUniformDataSize = -1;
  private __morphOffsetsUniformBufferUid = -1;
  private __morphWeightsUniformBufferUid = -1;
  private __storageBlendShapeBufferByteLength = -1;

  constructor(engine: Engine) {
    this.__engine = engine;
  }

  /**
   * Rebuilds the light clusters when their inputs changed, or after a new storage buffer was created
   * from the CPU data (which does not contain the clusters built on the GPU).
   */
  updateLightClusters(lightClusterDataVersion: number, wasStorageBufferRecreated: boolean) {
    if (wasStorageBufferRecreated || lightClusterDataVersion !== this.__lastLightClusterBuildDataVersion) {
      this.__buildLightClustersOnGpu();
      this.__lastLightClusterBuildDataVersion = lightClusterDataVersion;
    }
  }

  /**
   * Destroys the storage buffers and the light cluster builder.
   */
  destroy(): void {
    const webGpuResourceRepository = this.__engine.webGpuResourceRepository;
    this.__lightClusterBuilder?.destroy();
    this.__lightClusterBuilder = undefined;
    if (this.__storageBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webGpuResourceRepository.destroyStorageBuffer(this.__storageBufferUid);
      this.__storageBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.__storageBlendShapeBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webGpuResourceRepository.deleteStorageBlendShapeBuffer(this.__storageBlendShapeBufferUid);
      this.__storageBlendShapeBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.__morphOffsetsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webGpuResourceRepository.deleteUniformBuffer(this.__morphOffsetsUniformBufferUid);
      this.__morphOffsetsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.__morphWeightsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webGpuResourceRepository.deleteUniformBuffer(this.__morphWeightsUniformBufferUid);
      this.__morphWeightsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }

  initMorphUniformBuffers() {
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    const morphOffsetsUniformDataSize = Math.max(
      Math.ceil(morphUniformDataOffsets[morphUniformDataOffsets.length - 1] / 4) * 4 * 4,
      4
    );

    if (morphOffsetsUniformDataSize !== this.__lastMorphOffsetsUniformDataSize) {
      const webGpuResourceRepository = this.__engine.webGpuResourceRepository;
      // delete the old morph offsets uniform buffer
      if (this.__morphOffsetsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        webGpuResourceRepository.flush();
        webGpuResourceRepository.clearCache();
        webGpuResourceRepository.deleteUniformBuffer(this.__morphOffsetsUniformBufferUid);
        this.__morphOffsetsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
      // create the new morph offsets uniform buffer
      this.__lastMorphOffsetsUniformDataSize = morphOffsetsUniformDataSize;
      if (this.__morphOffsetsUniformBufferUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayOffsets = new Uint32Array(morphOffsetsUniformDataSize);
        this.__uniformMorphOffsetsTypedArray = inputArrayOffsets;
        this.__morphOffsetsUniformBufferUid = webGpuResourceRepository.createUniformMorphOffsetsBuffer(
          morphOffsetsUniformDataSize * 4
        );
        this.__updateMorphOffsetsUniformBuffer();
      }

      this.__lastMorphOffsetsUniformDataSize = morphOffsetsUniformDataSize;
    }

    const blendShapeWeightsUniformDataSize = BlendShapeComponent._getMorphWeightsUniformBufferFloatCount(this.__engine);

    if (blendShapeWeightsUniformDataSize !== this.__lastMorphWeightsUniformDataSize) {
      const webGpuResourceRepository = this.__engine.webGpuResourceRepository;
      // delete the old morph weights uniform buffer
      if (this.__morphWeightsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        webGpuResourceRepository.flush();
        webGpuResourceRepository.clearCache();
        webGpuResourceRepository.deleteUniformBuffer(this.__morphWeightsUniformBufferUid);
        this.__morphWeightsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }

      // create the new morph weights uniform buffer
      if (this.__morphWeightsUniformBufferUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayWeights = new Float32Array(blendShapeWeightsUniformDataSize);
        this.__uniformMorphWeightsTypedArray = inputArrayWeights;
        this.__morphWeightsUniformBufferUid = webGpuResourceRepository.createUniformMorphWeightsBuffer(
          blendShapeWeightsUniformDataSize * 4
        );
        this.updateMorphWeightsUniformBuffer(true);
      }

      this.__lastMorphWeightsUniformDataSize = blendShapeWeightsUniformDataSize;
    }
  }

  /**
   * Creates or updates the main storage buffer containing all GPU instance data.
   * This buffer holds transform matrices, material properties, and other per-instance data
   * required for rendering all objects in the scene.
   */
  createAndUpdateStorageBuffer(): boolean {
    const memoryManager = this.__engine.memoryManager;

    // the GPU global Storage
    const gpuInstanceDataBuffers = memoryManager.getBuffers(BufferUse.GPUInstanceData);
    const gpuInstanceDataBufferCount = gpuInstanceDataBuffers.length;
    const webGpuResourceRepository = this.__engine.webGpuResourceRepository;
    if (gpuInstanceDataBufferCount !== this.__lastGpuInstanceDataBufferCount) {
      this.__lastGpuInstanceDataBufferCount = gpuInstanceDataBufferCount;
      webGpuResourceRepository.destroyStorageBuffer(this.__storageBufferUid);
      this.__storageBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }

    // const dataTextureByteSize =
    //   MemoryManager.bufferWidthLength * MemoryManager.bufferHeightLength * 4 * 4;
    if (this.__storageBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      // Update. The light cluster lists are large and written by the compute shaders or uploaded as dirty ranges,
      // so the generic upload skips them.
      const lightClusterSystem = this.__engine.lightClusterSystem;
      webGpuResourceRepository.updateStorageBuffer(
        this.__storageBufferUid,
        gpuInstanceDataBuffers,
        lightClusterSystem._getExcludedByteRanges()
      );
      const dirtyRanges = lightClusterSystem._takeDirtyByteRanges();
      if (dirtyRanges.length > 0) {
        webGpuResourceRepository.updateStorageBufferRanges(
          this.__storageBufferUid,
          gpuInstanceDataBuffers,
          dirtyRanges
        );
      }
      return false;
    }
    // Create (uploads everything, including the light clusters built on the CPU)
    this.__storageBufferUid = webGpuResourceRepository.createStorageBuffer(gpuInstanceDataBuffers);
    this.__engine.lightClusterSystem._takeDirtyByteRanges();
    return true;
  }

  /**
   * Builds the Clustered Forward light cluster tables with compute shaders when the LightClusterSystem
   * builds them on the GPU. It must run after every upload of the GPU instance data, which overwrites the tables.
   */
  private __buildLightClustersOnGpu() {
    const params = this.__engine.lightClusterSystem._getGpuBuildParams();
    if (params == null) {
      return;
    }
    const webGpuResourceRepository = this.__engine.webGpuResourceRepository;
    const storageBuffer = webGpuResourceRepository._getStorageBuffer();
    if (storageBuffer == null) {
      return;
    }
    this.__lightClusterBuilder ??= new WebGpuLightClusterBuilder(
      webGpuResourceRepository.getWebGpuDeviceWrapper().gpuDevice
    );
    const gpuTimer = this.__engine.gpuTimerEnabled ? webGpuResourceRepository._getGpuTimer() : undefined;
    this.__lightClusterBuilder.build(storageBuffer, params, gpuTimer);
  }

  /**
   * Creates or updates the storage buffer containing blend shape vertex data.
   * This buffer holds morph target positions and other vertex attributes needed for blend shape animation.
   */
  createOrUpdateStorageBlendShapeBuffer() {
    const memoryManager = this.__engine.memoryManager;

    // the GPU global Storage
    const blendShapeDataBuffers: Buffer[] = memoryManager.getBuffers(BufferUse.GPUVertexData);

    if (blendShapeDataBuffers.length === 0) {
      return;
    }

    const blendShapeDataBufferByteLength = blendShapeDataBuffers.reduce((acc, buffer) => acc + buffer.byteLength, 0);

    if (blendShapeDataBufferByteLength !== this.__storageBlendShapeBufferByteLength) {
      this.__engine.webGpuResourceRepository.deleteStorageBlendShapeBuffer(this.__storageBlendShapeBufferUid);
      this.__storageBlendShapeBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      this.__storageBlendShapeBufferByteLength = blendShapeDataBufferByteLength;
    }

    const webGpuResourceRepository = this.__engine.webGpuResourceRepository;
    const float32Array = new Float32Array(blendShapeDataBufferByteLength / 4);
    // copy the data from the blendShapeDataBuffers to the float32Array
    let offset = 0;
    for (let i = 0; i < blendShapeDataBuffers.length; i++) {
      const buffer = blendShapeDataBuffers[i];
      float32Array.set(new Float32Array(buffer.getArrayBuffer()), offset);
      offset += buffer.byteLength / 4;
    }

    if (this.__storageBlendShapeBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      // Update
      const componentSizeForDataTexture = blendShapeDataBufferByteLength / 4;
      webGpuResourceRepository.updateStorageBlendShapeBuffer(
        this.__storageBlendShapeBufferUid,
        float32Array,
        componentSizeForDataTexture
      );
    } else {
      // Create
      this.__storageBlendShapeBufferUid = webGpuResourceRepository.createStorageBlendShapeBuffer(float32Array);
    }

    this.__updateMorphOffsetsUniformBuffer();
  }

  private __updateMorphOffsetsUniformBuffer() {
    const webGpuResourceRepository = this.__engine.webGpuResourceRepository;
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    for (let i = 0; i < Primitive.getPrimitiveCountHasMorph(); i++) {
      const primitive = Primitive.getPrimitiveHasMorph(i);
      if (primitive != null) {
        for (let j = 0; j < primitive.targets.length; j++) {
          const target = primitive.targets[j];
          const accessor = target.get(VertexAttribute.Position.XYZ) as Accessor;
          const byteOffsetOfExistingBuffer = this.__engine.memoryManager.getByteOffsetOfExistingBuffers(
            BufferUse.GPUVertexData,
            accessor.bufferView.buffer.indexOfTheBufferUsage
          );
          this.__uniformMorphOffsetsTypedArray![morphUniformDataOffsets[i] + j] =
            (byteOffsetOfExistingBuffer + accessor.byteOffsetInBuffer) / 4 / 4;
        }
      } else {
        break;
      }
    }
    const elementNumToCopy = morphUniformDataOffsets[morphUniformDataOffsets.length - 1];
    webGpuResourceRepository.updateUniformMorphOffsetsBuffer(this.__uniformMorphOffsetsTypedArray!, elementNumToCopy);
  }

  /**
   * Updates uniform buffers containing morph target weights for blend shape animation.
   * Copies weight values from blend shape components to GPU-accessible uniform buffers.
   */
  updateMorphWeightsUniformBuffer(isNewBuffer = false) {
    const memoryManager = this.__engine.memoryManager;
    const blendShapeDataBuffer: Buffer | undefined = memoryManager.getBuffer(BufferUse.GPUVertexData);
    if (blendShapeDataBuffer == null) {
      return;
    }
    if (blendShapeDataBuffer.takenSizeInByte === 0) {
      return;
    }

    const elementNumToCopy = BlendShapeComponent._writeMorphWeightsUniformArray(
      this.__engine,
      this.__uniformMorphWeightsTypedArray!,
      isNewBuffer
    );
    this.__isPreviousMorphWeightsSettled = false;
    if (elementNumToCopy > 0) {
      this.__uploadMorphWeights(elementNumToCopy);
    }
  }

  private __uploadMorphWeights(elementNumToCopy: number) {
    this.__engine.webGpuResourceRepository.updateUniformMorphWeightsBuffer(
      this.__uniformMorphWeightsTypedArray!,
      elementNumToCopy
    );
  }

  /**
   * Makes the weights of the previous frame in the morph weights uniform buffer equal to the current weights once
   * the weights stopped changing (temporal anti-aliasing only).
   */
  settlePreviousMorphWeights() {
    if (this.__isPreviousMorphWeightsSettled || this.__uniformMorphWeightsTypedArray == null) {
      return;
    }
    this.__isPreviousMorphWeightsSettled = true;
    const elementNumToCopy = BlendShapeComponent._settlePreviousMorphWeights(
      this.__engine,
      this.__uniformMorphWeightsTypedArray
    );
    if (elementNumToCopy > 0) {
      this.__uploadMorphWeights(elementNumToCopy);
    }
  }
}
