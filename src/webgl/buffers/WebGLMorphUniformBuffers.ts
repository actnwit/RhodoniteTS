import { BlendShapeComponent } from '../../foundation/components/BlendShape/BlendShapeComponent';
import { BufferUse } from '../../foundation/definitions/BufferUse';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Accessor } from '../../foundation/memory/Accessor';
import type { Buffer } from '../../foundation/memory/Buffer';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle } from '../../types/CommonTypes';

/**
 * The two uniform buffers with which the WebGL2 vertex shader applies morph targets (blend shapes):
 * the offsets of the morph target positions in the data texture, and the blend shape weights.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls `load` when meshes are loaded, `prerender` every frame after the data
 * texture is updated, and `destroy` when the engine is destroyed.
 */
export class WebGLMorphUniformBuffers {
  private __engine: Engine;
  private __morphOffsetsUniformBufferUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __morphWeightsUniformBufferUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __uniformMorphOffsetsTypedArray?: Uint32Array;
  private __uniformMorphWeightsTypedArray?: Float32Array;
  private __isPreviousMorphWeightsSettled = true;
  private __lastBlendShapeComponentsUpdateCountForWeights = -1;
  private __lastMorphMaxIndex = -1;
  private __lastTotalSizeOfGPUShaderDataStorageExceptMorphData = -1;
  private __lastMorphOffsetsUniformDataSize = -1;
  private __lastMorphWeightsUniformDataSize = -1;
  private __countOfBlendShapeComponents = -1;

  constructor(engine: Engine) {
    this.__engine = engine;
  }

  /** The uniform buffer of the offsets of the morph target positions in the data texture. */
  get morphOffsetsUniformBufferUid(): CGAPIResourceHandle {
    return this.__morphOffsetsUniformBufferUid;
  }

  /** The uniform buffer of the blend shape weights. */
  get morphWeightsUniformBufferUid(): CGAPIResourceHandle {
    return this.__morphWeightsUniformBufferUid;
  }

  /**
   * The GLSL functions with which the vertex shader of a morphing material reads the morphed position
   * (`get_position`, and `get_previousMorphedPosition` for the motion vectors of temporal anti-aliasing), with the
   * tables of the morph targets and blend shape weights of the current primitives as constants.
   *
   * @param engine - The engine
   * @returns The GLSL code
   */
  static getMorphedPositionGetter(engine: Engine): string {
    const morphUniformDataTargetNumbers = Primitive.getMorphUniformDataTargetNumbers();
    const morphUniformDataTargetNumbersStr = `
    const int rnMorphUniformDataTargetNumbers[${morphUniformDataTargetNumbers.length}] = int[${morphUniformDataTargetNumbers.length}](${morphUniformDataTargetNumbers.join(', ')});
    `;
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    const morphUniformDataOffsetsStr = `
    const int rnMorphUniformDataOffsets[${morphUniformDataOffsets.length}] = int[${morphUniformDataOffsets.length}](${morphUniformDataOffsets.join(', ')});
    `;
    const blendShapeUniformDataOffsets = BlendShapeComponent.getOffsetsInUniform(engine);
    const blendShapeUniformDataOffsetsStr = `
    const int rnBlendShapeUniformDataOffsets[${blendShapeUniformDataOffsets.length}] = int[${blendShapeUniformDataOffsets.length}](${blendShapeUniformDataOffsets.join(', ')});
    `;

    // The morphed position with the weights of the previous frame (motion vectors of temporal anti-aliasing).
    const previousMorphedPositionStr = engine._isPreviousMorphWeightsEnabled
      ? `
      vec3 get_previousMorphedPosition(uint vertexId, vec3 basePosition, uint blendShapeComponentSID) {
        int currentPrimitiveIdx = u_currentPrimitiveIdx;
        int offsetInUniform = rnMorphUniformDataOffsets[currentPrimitiveIdx];
        int offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID] + ${BlendShapeComponent._getPreviousMorphWeightsOffset(engine)};
        vec3 position = basePosition;
        int scalar_idx = 3 * int(vertexId);
        for (int i=0; i<rnMorphUniformDataTargetNumbers[currentPrimitiveIdx]; i++) {
          int idx = offsetInUniform + i;
          ivec4 offsets = uniformMorphOffsets.data[ idx / 4];
          int offsetPosition = offsets[idx % 4];
          int basePosIn4bytes = offsetPosition * 4 + scalar_idx;
          vec3 addPos = fetchVec3No16BytesAligned(basePosIn4bytes);
          int idx2 = offsetInUniform2 + i;
          vec4 morphWeights = uniformMorphWeights.data[ idx2 / 4];
          position += addPos * morphWeights[idx2 % 4];
        }
        return position;
      }`
      : '';
    const morphingStr = `
    #ifdef RN_IS_VERTEX_SHADER
      #ifdef RN_IS_MORPHING
      ${morphUniformDataTargetNumbersStr}
      ${morphUniformDataOffsetsStr}
      ${blendShapeUniformDataOffsetsStr}
      vec3 get_position(uint vertexId, vec3 basePosition, uint blendShapeComponentSID) {
        int currentPrimitiveIdx = u_currentPrimitiveIdx;
        int offsetInUniform = rnMorphUniformDataOffsets[currentPrimitiveIdx];
        int offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID];
        vec3 position = basePosition;
        int scalar_idx = 3 * int(vertexId);
        for (int i=0; i<rnMorphUniformDataTargetNumbers[currentPrimitiveIdx]; i++) {
          int idx = offsetInUniform + i;
          ivec4 offsets = uniformMorphOffsets.data[ idx / 4];
          int offsetPosition = offsets[idx % 4];

          int basePosIn4bytes = offsetPosition * 4 + scalar_idx;
          vec3 addPos = fetchVec3No16BytesAligned(basePosIn4bytes);

          int idx2 = offsetInUniform2 + i;
          vec4 morphWeights = uniformMorphWeights.data[ idx2 / 4];
          float morphWeight = morphWeights[idx2 % 4];

          position += addPos * morphWeight;
        }

        return position;
      }
      ${previousMorphedPositionStr}
      #endif
    #endif
    `;

    return morphingStr;
  }

  /**
   * Creates the uniform buffers, or recreates the ones whose size changed (the number of morph targets or blend
   * shape weights grew), and binds them to the uniform blocks.
   */
  load() {
    let needsRebindMorphUniformBuffers = false;
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    const morphOffsetsUniformDataSize = Math.max(
      Math.ceil(morphUniformDataOffsets[morphUniformDataOffsets.length - 1] / 4) * 4 * 4,
      4
    );

    if (morphOffsetsUniformDataSize !== this.__lastMorphOffsetsUniformDataSize) {
      // delete the old morph offsets uniform buffer
      if (this.__morphOffsetsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.__engine.webglResourceRepository.deleteUniformBuffer(this.__morphOffsetsUniformBufferUid);
        this.__morphOffsetsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
      // create the new morph offsets uniform buffer
      this.__lastMorphOffsetsUniformDataSize = morphOffsetsUniformDataSize;
      if (this.__morphOffsetsUniformBufferUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayOffsets = new Uint32Array(morphOffsetsUniformDataSize);
        this.__uniformMorphOffsetsTypedArray = inputArrayOffsets;
        this.__morphOffsetsUniformBufferUid =
          this.__engine.webglResourceRepository.createUniformBufferWithBufferView(inputArrayOffsets);
        this.__updateMorphOffsetsUniformBuffersInner();
      }

      this.__lastMorphOffsetsUniformDataSize = morphOffsetsUniformDataSize;

      needsRebindMorphUniformBuffers = true;
    }

    const blendShapeWeightsUniformDataSize = BlendShapeComponent._getMorphWeightsUniformBufferFloatCount(this.__engine);

    if (blendShapeWeightsUniformDataSize !== this.__lastMorphWeightsUniformDataSize) {
      // delete the old morph weights uniform buffer
      if (this.__morphWeightsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.__engine.webglResourceRepository.deleteUniformBuffer(this.__morphWeightsUniformBufferUid);
        this.__morphWeightsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }

      // create the new morph weights uniform buffer
      if (this.__morphWeightsUniformBufferUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayWeights = new Float32Array(blendShapeWeightsUniformDataSize);
        this.__uniformMorphWeightsTypedArray = inputArrayWeights;
        this.__morphWeightsUniformBufferUid =
          this.__engine.webglResourceRepository.createUniformBufferWithBufferView(inputArrayWeights);
        this.__updateMorphWeightsUniformBuffer(true);
      }

      this.__lastMorphWeightsUniformDataSize = blendShapeWeightsUniformDataSize;

      needsRebindMorphUniformBuffers = true;
    }

    if (needsRebindMorphUniformBuffers) {
      this.__bindMorphUniformBuffers();
    }
  }

  /**
   * Updates the uniform buffers for this frame: uploads the blend shape weights when they changed (or settles the
   * weights of the previous frame once they stopped changing), and the morph target offsets when the morph targets
   * or the layout of the data texture changed.
   */
  prerender(): void {
    if (
      BlendShapeComponent.updateCount !== this.__lastBlendShapeComponentsUpdateCountForWeights ||
      BlendShapeComponent.getCountOfBlendShapeComponents(this.__engine) !== this.__countOfBlendShapeComponents
    ) {
      this.__updateMorphWeightsUniformBuffer();
      this.__lastBlendShapeComponentsUpdateCountForWeights = BlendShapeComponent.updateCount;
      this.__countOfBlendShapeComponents = BlendShapeComponent.getCountOfBlendShapeComponents(this.__engine);
      this.__engine.materialRepository._makeShaderInvalidateToMorphMaterials();
    } else {
      this.__settlePreviousMorphWeights();
    }

    this.__updateMorphOffsetsUniformBuffers();
  }

  /**
   * Deletes the uniform buffers.
   */
  destroy(): void {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    if (this.__morphOffsetsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.__morphOffsetsUniformBufferUid);
      this.__morphOffsetsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.__morphWeightsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.__morphWeightsUniformBufferUid);
      this.__morphWeightsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }

  private __bindMorphUniformBuffers() {
    if (
      this.__morphOffsetsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid &&
      this.__morphWeightsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid
    ) {
      this.__engine.webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(
        this.__morphOffsetsUniformBufferUid,
        this.__morphWeightsUniformBufferUid
      );
    }
  }

  private __updateMorphOffsetsUniformBuffers() {
    const morphMaxIndex = Primitive.getPrimitiveCountHasMorph();
    if (
      morphMaxIndex !== this.__lastMorphMaxIndex ||
      this.__engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData !==
        this.__lastTotalSizeOfGPUShaderDataStorageExceptMorphData
    ) {
      this.__updateMorphOffsetsUniformBuffersInner();
      this.__lastTotalSizeOfGPUShaderDataStorageExceptMorphData =
        this.__engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData;
      this.__lastMorphMaxIndex = morphMaxIndex;
    }
  }

  private __updateMorphOffsetsUniformBuffersInner() {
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
            (this.__engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData +
              byteOffsetOfExistingBuffer +
              accessor.byteOffsetInBuffer) /
            4 /
            4;
        }
      } else {
        break;
      }
    }
    const elementNumToCopy = morphUniformDataOffsets[morphUniformDataOffsets.length - 1];
    this.__engine.webglResourceRepository.updateUniformBuffer(
      this.__morphOffsetsUniformBufferUid,
      this.__uniformMorphOffsetsTypedArray!,
      0,
      elementNumToCopy
    );
  }

  /**
   * Updates uniform buffers containing morph target weights for blend shape animation.
   * Copies weight values from blend shape components to GPU-accessible uniform buffers.
   */
  private __updateMorphWeightsUniformBuffer(isNewBuffer = false) {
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
    this.__engine.webglResourceRepository.updateUniformBuffer(
      this.__morphWeightsUniformBufferUid,
      this.__uniformMorphWeightsTypedArray!,
      0,
      elementNumToCopy
    );
  }

  /**
   * Makes the weights of the previous frame in the morph weights uniform buffer equal to the current weights once
   * the weights stopped changing (temporal anti-aliasing only).
   */
  private __settlePreviousMorphWeights() {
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
