import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { BlendShapeComponent } from '../../foundation/components/BlendShape/BlendShapeComponent';
import { BufferUse } from '../../foundation/definitions/BufferUse';
import { Primitive } from '../../foundation/geometry/Primitive';
import { WebGpuStrategyStorage } from './WebGpuStrategyStorage';

const { builderInstances } = vi.hoisted(() => ({ builderInstances: [] as any[] }));

vi.mock('../gpuDriven/WebGpuLightClusterBuilder', () => ({
  WebGpuLightClusterBuilder: class {
    build = vi.fn();
    destroy = vi.fn();
    constructor(_device: unknown) {
      builderInstances.push(this);
    }
  },
}));

/** Creates the helper over fake engine services and records the repository calls. */
function setup() {
  const memoryBuffers = {
    instance: [] as any[],
    vertex: [] as any[],
  };
  const memoryManager = {
    getBuffers: vi.fn((use: unknown) =>
      use === BufferUse.GPUVertexData ? memoryBuffers.vertex : memoryBuffers.instance
    ),
    getBuffer: vi.fn((use: unknown) => (use === BufferUse.GPUVertexData ? memoryBuffers.vertex[0] : undefined)),
    getByteOffsetOfExistingBuffers: vi.fn(() => 0),
  };
  const lightClusterSystem = {
    _getExcludedByteRanges: vi.fn(() => [[0, 4]]),
    _takeDirtyByteRanges: vi.fn(() => [[8, 12]]),
    _getGpuBuildParams: vi.fn(() => ({ params: true })),
  };
  const repository = {
    flush: vi.fn(),
    clearCache: vi.fn(),
    deleteUniformBuffer: vi.fn(),
    createUniformMorphOffsetsBuffer: vi.fn(() => 100),
    createUniformMorphWeightsBuffer: vi.fn(() => 101),
    updateUniformMorphOffsetsBuffer: vi.fn(),
    updateUniformMorphWeightsBuffer: vi.fn(),
    destroyStorageBuffer: vi.fn(),
    updateStorageBuffer: vi.fn(),
    updateStorageBufferRanges: vi.fn(),
    createStorageBuffer: vi.fn(() => 200),
    deleteStorageBlendShapeBuffer: vi.fn(),
    updateStorageBlendShapeBuffer: vi.fn(),
    createStorageBlendShapeBuffer: vi.fn((_data: Float32Array) => 201),
    _getStorageBuffer: vi.fn(() => ({ id: 'storageBuffer' })),
    _getGpuTimer: vi.fn(() => ({ id: 'timer' })),
    getWebGpuDeviceWrapper: vi.fn(() => ({ gpuDevice: { id: 'device' } })),
  };
  const engine = {
    webGpuResourceRepository: repository,
    memoryManager,
    lightClusterSystem,
    gpuTimerEnabled: false,
  } as any;
  const storage = new WebGpuStrategyStorage(engine);
  return { storage, engine, repository, memoryManager, memoryBuffers, lightClusterSystem };
}

/** A stand-in for the foundation Buffer. */
const buffer = (floats: number[], takenSizeInByte = floats.length * 4) => {
  const data = new Float32Array(floats);
  return {
    byteLength: data.byteLength,
    takenSizeInByte,
    getArrayBuffer: () => data.buffer,
  } as any;
};

beforeEach(() => {
  builderInstances.length = 0;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGpuStrategyStorage morph buffers', () => {
  test('creates the morph offsets and weights buffers from the static sizes', () => {
    const context = setup();
    vi.spyOn(Primitive, 'getMorphUniformDataOffsets').mockReturnValue([0, 2]);
    vi.spyOn(Primitive, 'getPrimitiveCountHasMorph').mockReturnValue(0);
    vi.spyOn(BlendShapeComponent, '_getMorphWeightsUniformBufferFloatCount').mockReturnValue(4);
    vi.spyOn(BlendShapeComponent, '_writeMorphWeightsUniformArray').mockReturnValue(0);

    context.storage.initMorphUniformBuffers();

    // The offsets data is 16 bytes (one 4-float row), allocated as 4 floats.
    expect(context.repository.createUniformMorphOffsetsBuffer).toHaveBeenCalledWith(16 * 4);
    expect(context.repository.createUniformMorphWeightsBuffer).toHaveBeenCalledWith(4 * 4);
  });

  test('recreates the buffers when their sizes change', () => {
    const context = setup();
    const offsets = vi.spyOn(Primitive, 'getMorphUniformDataOffsets').mockReturnValue([0, 2]);
    vi.spyOn(Primitive, 'getPrimitiveCountHasMorph').mockReturnValue(0);
    vi.spyOn(BlendShapeComponent, '_getMorphWeightsUniformBufferFloatCount').mockReturnValue(4);
    vi.spyOn(BlendShapeComponent, '_writeMorphWeightsUniformArray').mockReturnValue(0);

    context.storage.initMorphUniformBuffers();
    context.storage.initMorphUniformBuffers();
    expect(context.repository.createUniformMorphOffsetsBuffer).toHaveBeenCalledTimes(1);

    offsets.mockReturnValue([0, 8]);
    context.storage.initMorphUniformBuffers();

    expect(context.repository.flush).toHaveBeenCalled();
    expect(context.repository.clearCache).toHaveBeenCalled();
    expect(context.repository.deleteUniformBuffer).toHaveBeenCalledWith(100);
    expect(context.repository.createUniformMorphOffsetsBuffer).toHaveBeenCalledTimes(2);
  });
});

describe('WebGpuStrategyStorage storage buffer', () => {
  test('creates the storage buffer on the first call and updates it afterwards', () => {
    const context = setup();
    context.memoryBuffers.instance.push(buffer([1, 2, 3, 4]));

    expect(context.storage.createAndUpdateStorageBuffer()).toBe(true);
    expect(context.repository.createStorageBuffer).toHaveBeenCalledWith(context.memoryBuffers.instance);
    // Creating from the CPU data consumes the dirty ranges of the light clusters.
    expect(context.lightClusterSystem._takeDirtyByteRanges).toHaveBeenCalledTimes(1);

    context.repository.createStorageBuffer.mockClear();
    expect(context.storage.createAndUpdateStorageBuffer()).toBe(false);
    expect(context.repository.createStorageBuffer).not.toHaveBeenCalled();
    expect(context.repository.updateStorageBuffer).toHaveBeenCalledWith(200, context.memoryBuffers.instance, [[0, 4]]);
    expect(context.repository.updateStorageBufferRanges).toHaveBeenCalledWith(200, context.memoryBuffers.instance, [
      [8, 12],
    ]);
  });

  test('recreates the storage buffer when the number of instance data buffers changes', () => {
    const context = setup();
    context.memoryBuffers.instance.push(buffer([1, 2]));
    context.storage.createAndUpdateStorageBuffer();

    context.memoryBuffers.instance.push(buffer([3, 4]));
    expect(context.storage.createAndUpdateStorageBuffer()).toBe(true);

    expect(context.repository.destroyStorageBuffer).toHaveBeenCalledWith(200);
    expect(context.repository.createStorageBuffer).toHaveBeenCalledTimes(2);
  });

  test('builds the light clusters when their version changed or the storage buffer was recreated', () => {
    const context = setup();

    context.storage.updateLightClusters(1, true);
    expect(builderInstances[0].build).toHaveBeenCalledWith(
      context.repository._getStorageBuffer.mock.results[0].value,
      { params: true },
      undefined
    );

    builderInstances[0].build.mockClear();
    context.storage.updateLightClusters(1, false);
    expect(builderInstances[0].build).not.toHaveBeenCalled();

    context.storage.updateLightClusters(2, false);
    expect(builderInstances[0].build).toHaveBeenCalledTimes(1);
  });
});

describe('WebGpuStrategyStorage blend shape buffers', () => {
  test('concatenates the blend shape buffers and creates or updates their storage buffer', () => {
    const context = setup();
    vi.spyOn(Primitive, 'getMorphUniformDataOffsets').mockReturnValue([0]);
    vi.spyOn(Primitive, 'getPrimitiveCountHasMorph').mockReturnValue(0);
    vi.spyOn(BlendShapeComponent, '_getMorphWeightsUniformBufferFloatCount').mockReturnValue(4);
    vi.spyOn(BlendShapeComponent, '_writeMorphWeightsUniformArray').mockReturnValue(0);
    context.memoryBuffers.vertex.push(buffer([1, 2]), buffer([3, 4]));
    context.storage.initMorphUniformBuffers();

    context.storage.createOrUpdateStorageBlendShapeBuffer();

    const uploaded = context.repository.createStorageBlendShapeBuffer.mock.calls[0][0];
    expect(Array.from(uploaded)).toEqual([1, 2, 3, 4]);
    expect(context.repository.updateUniformMorphOffsetsBuffer).toHaveBeenCalledWith(expect.any(Uint32Array), 0);

    context.repository.createStorageBlendShapeBuffer.mockClear();
    context.storage.createOrUpdateStorageBlendShapeBuffer();
    expect(context.repository.updateStorageBlendShapeBuffer).toHaveBeenCalledWith(201, expect.any(Float32Array), 4);
  });

  test('does nothing without blend shape buffers', () => {
    const context = setup();

    context.storage.createOrUpdateStorageBlendShapeBuffer();

    expect(context.repository.createStorageBlendShapeBuffer).not.toHaveBeenCalled();
  });
});

describe('WebGpuStrategyStorage morph weights', () => {
  test('uploads the weights and settles the previous weights once', () => {
    const context = setup();
    vi.spyOn(Primitive, 'getMorphUniformDataOffsets').mockReturnValue([0]);
    vi.spyOn(Primitive, 'getPrimitiveCountHasMorph').mockReturnValue(0);
    vi.spyOn(BlendShapeComponent, '_getMorphWeightsUniformBufferFloatCount').mockReturnValue(4);
    const write = vi.spyOn(BlendShapeComponent, '_writeMorphWeightsUniformArray').mockReturnValue(2);
    const settle = vi.spyOn(BlendShapeComponent, '_settlePreviousMorphWeights').mockReturnValue(3);
    context.memoryBuffers.vertex.push(buffer([1, 2, 3, 4]));
    context.storage.initMorphUniformBuffers();
    context.repository.updateUniformMorphWeightsBuffer.mockClear();

    context.storage.updateMorphWeightsUniformBuffer();
    expect(write).toHaveBeenCalled();
    expect(context.repository.updateUniformMorphWeightsBuffer).toHaveBeenCalledTimes(1);

    context.storage.settlePreviousMorphWeights();
    expect(settle).toHaveBeenCalledTimes(1);
    expect(context.repository.updateUniformMorphWeightsBuffer).toHaveBeenCalledTimes(2);

    // The previous weights are settled only once.
    context.storage.settlePreviousMorphWeights();
    expect(settle).toHaveBeenCalledTimes(1);
  });
});

describe('WebGpuStrategyStorage.destroy', () => {
  test('destroys the created buffers and the light cluster builder', () => {
    const context = setup();
    vi.spyOn(BlendShapeComponent, '_getMorphWeightsUniformBufferFloatCount').mockReturnValue(4);
    vi.spyOn(BlendShapeComponent, '_writeMorphWeightsUniformArray').mockReturnValue(0);
    context.memoryBuffers.instance.push(buffer([1, 2]));
    context.memoryBuffers.vertex.push(buffer([3, 4]));
    vi.spyOn(Primitive, 'getMorphUniformDataOffsets').mockReturnValue([0]);
    vi.spyOn(Primitive, 'getPrimitiveCountHasMorph').mockReturnValue(0);
    context.storage.createAndUpdateStorageBuffer();
    context.storage.createOrUpdateStorageBlendShapeBuffer();
    context.storage.initMorphUniformBuffers();
    context.storage.updateLightClusters(1, true);

    context.storage.destroy();

    expect(context.repository.destroyStorageBuffer).toHaveBeenCalledWith(200);
    expect(context.repository.deleteStorageBlendShapeBuffer).toHaveBeenCalledWith(201);
    expect(context.repository.deleteUniformBuffer).toHaveBeenCalledWith(100);
    expect(context.repository.deleteUniformBuffer).toHaveBeenCalledWith(101);
    expect(builderInstances[0].destroy).toHaveBeenCalledTimes(1);
  });
});
