import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { BlendShapeComponent } from '../../foundation/components/BlendShape/BlendShapeComponent';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import { Primitive } from '../../foundation/geometry/Primitive';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import { WebGLMorphUniformBuffers } from './WebGLMorphUniformBuffers';

const INVALID = CGAPIResourceRepository.InvalidCGAPIResourceUid;

type Call = [string, ...unknown[]];

/**
 * The morph state that the stubbed `Primitive` and `BlendShapeComponent` statics read:
 * the morph target count of each primitive with morph targets, and the blend shape state.
 */
interface MorphState {
  targetCounts: number[];
  /** The index of the GPUVertexData buffer that holds the morph targets of each primitive. */
  bufferIndices: number[];
  weightsFloatCount: number;
  blendShapeUpdateCount: number;
  blendShapeComponentCount: number;
  /** The number of floats that `_settlePreviousMorphWeights` reports to upload. */
  settleCount: number;
}

let state: MorphState;

function primitiveWithTargets(targetCount: number, bufferIndex: number) {
  const targets = [];
  for (let i = 0; i < targetCount; i++) {
    const accessor = { bufferView: { buffer: { indexOfTheBufferUsage: bufferIndex } }, byteOffsetInBuffer: i * 64 };
    targets.push(new Map([[VertexAttribute.Position.XYZ, accessor]]));
  }
  return { targets } as unknown as Primitive;
}

beforeEach(() => {
  state = {
    targetCounts: [2, 1],
    bufferIndices: [0, 1],
    weightsFloatCount: 16,
    blendShapeUpdateCount: 0,
    blendShapeComponentCount: 1,
    settleCount: 0,
  };
  vi.spyOn(Primitive, 'getPrimitiveCountHasMorph').mockImplementation(() => state.targetCounts.length);
  vi.spyOn(Primitive, 'getPrimitiveHasMorph').mockImplementation(i =>
    i < state.targetCounts.length ? primitiveWithTargets(state.targetCounts[i], state.bufferIndices[i]) : undefined
  );
  vi.spyOn(Primitive, 'getMorphUniformDataOffsets').mockImplementation(() => {
    const offsets = [0];
    for (const count of state.targetCounts) {
      offsets.push(offsets[offsets.length - 1] + count);
    }
    return offsets;
  });
  vi.spyOn(Primitive, 'getMorphUniformDataTargetNumbers').mockImplementation(() => [...state.targetCounts]);
  vi.spyOn(BlendShapeComponent, '_getMorphWeightsUniformBufferFloatCount').mockImplementation(
    () => state.weightsFloatCount
  );
  vi.spyOn(BlendShapeComponent, '_writeMorphWeightsUniformArray').mockImplementation((_engine, array, isNewBuffer) => {
    array[0] = isNewBuffer ? 1 : 2;
    return 3;
  });
  vi.spyOn(BlendShapeComponent, '_settlePreviousMorphWeights').mockImplementation(() => state.settleCount);
  vi.spyOn(BlendShapeComponent, 'getCountOfBlendShapeComponents').mockImplementation(
    () => state.blendShapeComponentCount
  );
  vi.spyOn(BlendShapeComponent, 'updateCount', 'get').mockImplementation(() => state.blendShapeUpdateCount);
  vi.spyOn(BlendShapeComponent, 'getOffsetsInUniform').mockImplementation(() => [0, 4]);
  vi.spyOn(BlendShapeComponent, '_getPreviousMorphWeightsOffset').mockImplementation(() => 8);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * An engine whose WebGL repository records the uniform buffer calls in `calls`. The uniform buffers get the uids
 * 10, 11, ... in creation order, and `updateUniformBuffer` records the uploaded elements.
 */
function createEngine(
  calls: Call[],
  { morphDataTaken = 1024 as number | null, totalSize = 4096, isPreviousMorphWeightsEnabled = false } = {}
) {
  let nextUid = 10;
  const engine = {
    _isPreviousMorphWeightsEnabled: isPreviousMorphWeightsEnabled,
    engineState: { totalSizeOfGPUShaderDataStorageExceptMorphData: totalSize },
    memoryManager: {
      getBuffer: () => (morphDataTaken != null ? { takenSizeInByte: morphDataTaken } : undefined),
      // The GPUVertexData buffer `index` starts at `index * 1024` bytes in the morph data region.
      getByteOffsetOfExistingBuffers: (_use: unknown, index: number) => index * 1024,
    },
    materialRepository: {
      _makeShaderInvalidateToMorphMaterials: () => calls.push(['invalidateMorphMaterials']),
    },
    webglResourceRepository: {
      createUniformBufferWithBufferView: (array: Uint32Array | Float32Array) => {
        const uid = nextUid++;
        calls.push(['create', uid, array.constructor.name, array.length]);
        return uid;
      },
      updateUniformBuffer: (uid: number, array: ArrayLike<number>, offset: number, count: number) =>
        calls.push(['update', uid, Array.from(array).slice(offset, offset + count)]),
      deleteUniformBuffer: (uid: number) => calls.push(['delete', uid]),
      setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram: (offsetsUid: number, weightsUid: number) =>
        calls.push(['bind', offsetsUid, weightsUid]),
    },
  };
  return engine as unknown as Engine & typeof engine;
}

/** The expected morph target offsets (in 16 bytes) of the default state with the given data texture size. */
function expectedOffsets(totalSize: number) {
  // Primitive 0: two targets in buffer 0, primitive 1: one target in buffer 1 (byteOffsetInBuffer = i * 64).
  return [totalSize / 16, (totalSize + 64) / 16, (totalSize + 1024) / 16];
}

describe('WebGLMorphUniformBuffers.load', () => {
  test('creates the offsets and weights buffers, fills them and binds them to the uniform blocks', () => {
    const calls: Call[] = [];
    const buffers = new WebGLMorphUniformBuffers(createEngine(calls));

    buffers.load();

    expect(calls).toEqual([
      // ceil(3 targets / 4) * 4 * 4 elements.
      ['create', 10, 'Uint32Array', 16],
      ['update', 10, expectedOffsets(4096)],
      ['create', 11, 'Float32Array', 16],
      // The weights of a new buffer.
      ['update', 11, [1, 0, 0]],
      ['bind', 10, 11],
    ]);
    expect(buffers.morphOffsetsUniformBufferUid).toBe(10);
    expect(buffers.morphWeightsUniformBufferUid).toBe(11);
  });

  test('does nothing again while the sizes stay the same', () => {
    const calls: Call[] = [];
    const buffers = new WebGLMorphUniformBuffers(createEngine(calls));
    buffers.load();
    calls.length = 0;

    buffers.load();

    expect(calls).toEqual([]);
  });

  test('recreates only the buffer whose size grew, and binds the buffers again', () => {
    const calls: Call[] = [];
    const buffers = new WebGLMorphUniformBuffers(createEngine(calls));
    buffers.load();
    calls.length = 0;

    state.weightsFloatCount = 32;
    buffers.load();

    expect(calls).toEqual([
      ['delete', 11],
      ['create', 12, 'Float32Array', 32],
      ['update', 12, [1, 0, 0]],
      ['bind', 10, 12],
    ]);

    calls.length = 0;
    state.targetCounts = [2, 1, 3, 1];
    state.bufferIndices = [0, 1, 1, 1];
    buffers.load();

    expect(calls).toEqual([
      ['delete', 10],
      // ceil(7 targets / 4) * 4 * 4 elements.
      ['create', 13, 'Uint32Array', 32],
      // Primitive 0 in buffer 0, primitives 1 to 3 in buffer 1, the targets 64 bytes apart.
      ['update', 13, [256, 260, 320, 320, 324, 328, 320]],
      ['bind', 13, 12],
    ]);
  });

  test('writes no weights while no morph target data is allocated', () => {
    for (const morphDataTaken of [null, 0]) {
      const calls: Call[] = [];
      const buffers = new WebGLMorphUniformBuffers(createEngine(calls, { morphDataTaken }));

      buffers.load();

      expect(calls.map(call => call[0])).toEqual(['create', 'update', 'create', 'bind']);
      expect(BlendShapeComponent._writeMorphWeightsUniformArray).not.toHaveBeenCalled();
    }
  });
});

describe('WebGLMorphUniformBuffers.prerender', () => {
  test('uploads the weights and invalidates the morph materials when the blend shapes changed', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls);
    const buffers = new WebGLMorphUniformBuffers(engine);
    buffers.load();
    calls.length = 0;

    // The first frame differs from the initial state (-1) of the change detection.
    buffers.prerender();

    expect(calls).toEqual([
      ['update', 11, [2, 0, 0]],
      ['invalidateMorphMaterials'],
      // The first offsets update of the frames.
      ['update', 10, expectedOffsets(4096)],
    ]);

    for (const change of [() => state.blendShapeUpdateCount++, () => state.blendShapeComponentCount++]) {
      calls.length = 0;
      change();
      buffers.prerender();
      expect(calls).toEqual([['update', 11, [2, 0, 0]], ['invalidateMorphMaterials']]);
    }
  });

  test('settles the previous weights once in the frame after the weights stopped changing', () => {
    const calls: Call[] = [];
    const buffers = new WebGLMorphUniformBuffers(createEngine(calls, { isPreviousMorphWeightsEnabled: true }));
    buffers.load();
    buffers.prerender();
    calls.length = 0;
    vi.mocked(BlendShapeComponent._settlePreviousMorphWeights).mockClear();
    state.settleCount = 2;

    buffers.prerender();
    buffers.prerender();

    expect(BlendShapeComponent._settlePreviousMorphWeights).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([['update', 11, [2, 0]]]);

    // Changing the weights again makes the next still frame settle them again.
    state.blendShapeUpdateCount++;
    buffers.prerender();
    calls.length = 0;
    buffers.prerender();

    expect(BlendShapeComponent._settlePreviousMorphWeights).toHaveBeenCalledTimes(2);
    expect(calls).toEqual([['update', 11, [2, 0]]]);
  });

  test('uploads nothing when settling finds the previous weights equal', () => {
    const calls: Call[] = [];
    const buffers = new WebGLMorphUniformBuffers(createEngine(calls));
    buffers.load();
    buffers.prerender();
    calls.length = 0;

    buffers.prerender();

    expect(BlendShapeComponent._settlePreviousMorphWeights).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
  });

  test('updates the offsets when the morph targets or the size of the data before the morph data changed', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls);
    const buffers = new WebGLMorphUniformBuffers(engine);
    buffers.load();
    buffers.prerender();
    calls.length = 0;

    engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData = 8192;
    buffers.prerender();

    expect(calls).toEqual([['update', 10, expectedOffsets(8192)]]);

    calls.length = 0;
    state.targetCounts = [2];
    buffers.prerender();

    expect(calls).toEqual([['update', 10, expectedOffsets(8192).slice(0, 2)]]);

    calls.length = 0;
    buffers.prerender();

    expect(calls).toEqual([]);
  });
});

describe('WebGLMorphUniformBuffers.destroy', () => {
  test('deletes both buffers', () => {
    const calls: Call[] = [];
    const buffers = new WebGLMorphUniformBuffers(createEngine(calls));
    buffers.load();
    calls.length = 0;

    buffers.destroy();
    buffers.destroy();

    expect(calls).toEqual([
      ['delete', 10],
      ['delete', 11],
    ]);
    expect(buffers.morphOffsetsUniformBufferUid).toBe(INVALID);
    expect(buffers.morphWeightsUniformBufferUid).toBe(INVALID);
  });
});

describe('WebGLMorphUniformBuffers.getMorphedPositionGetter', () => {
  test('embeds the morph target and blend shape tables, and the previous position only for motion vectors', () => {
    const glsl = WebGLMorphUniformBuffers.getMorphedPositionGetter(createEngine([]));

    expect(glsl).toContain('const int rnMorphUniformDataTargetNumbers[2] = int[2](2, 1);');
    expect(glsl).toContain('const int rnMorphUniformDataOffsets[3] = int[3](0, 2, 3);');
    expect(glsl).toContain('const int rnBlendShapeUniformDataOffsets[2] = int[2](0, 4);');
    expect(glsl).toContain('vec3 get_position(');
    expect(glsl).not.toContain('get_previousMorphedPosition');

    const withPrevious = WebGLMorphUniformBuffers.getMorphedPositionGetter(
      createEngine([], { isPreviousMorphWeightsEnabled: true })
    );

    expect(withPrevious).toContain('vec3 get_previousMorphedPosition(');
    expect(withPrevious).toContain('rnBlendShapeUniformDataOffsets[blendShapeComponentSID] + 8;');
  });
});
