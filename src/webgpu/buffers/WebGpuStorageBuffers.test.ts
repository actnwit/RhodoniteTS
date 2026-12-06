import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { WebGpuStorageBuffers } from './WebGpuStorageBuffers';

const USAGE = { COPY_DST: 1, STORAGE: 2, COPY_SRC: 4, UNIFORM: 8 };

/** Creates the module over a fake device that records the buffer creation and uploads. */
function setup() {
  let nextBuffer = 0;
  const device = {
    createBuffer: vi.fn((desc: any) => ({ id: `buffer#${++nextBuffer}`, desc, destroy: vi.fn() })),
    queue: { writeBuffer: vi.fn() },
  };
  const resources = new Map<number, any>();
  let nextHandle = 0;
  const deleteResource = vi.fn((handle: number) => {
    resources.delete(handle);
  });
  const storageBuffers = new WebGpuStorageBuffers({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
    registerResource: obj => {
      resources.set(++nextHandle, obj);
      return nextHandle;
    },
    getResource: handle => resources.get(handle),
    deleteResource,
  });
  return { storageBuffers, device, resources, deleteResource };
}

/** A stand-in for the foundation Buffer that the GPU instance data is stored in. */
const instanceBuffer = (floats: number[], takenSizeInByte = floats.length * 4) => {
  const data = new Float32Array(floats);
  return {
    byteLength: data.byteLength,
    takenSizeInByte,
    getArrayBuffer: () => data.buffer,
  } as any;
};

beforeEach(() => {
  vi.stubGlobal('GPUBufferUsage', USAGE);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGpuStorageBuffers', () => {
  test('createStorageBuffer concatenates the layers and uploads them with the copy sizes', () => {
    const { storageBuffers, device } = setup();

    const handle = storageBuffers.createStorageBuffer([
      instanceBuffer([1, 2, 3, 4]),
      instanceBuffer([5, 6, 7, 8, 9, 10], 8),
    ]);

    expect(handle).toBe(1);
    expect(device.createBuffer).toHaveBeenCalledWith({
      size: 4 * 4 + 6 * 4,
      usage: USAGE.COPY_DST | USAGE.STORAGE | USAGE.COPY_SRC,
    });
    // The last layer uploads only its taken components.
    expect(device.queue.writeBuffer.mock.calls.map(call => call.slice(1, 5))).toEqual([
      [0, expect.anything(), 0, 4],
      [16, expect.anything(), 0, 2],
    ]);
    expect(storageBuffers.getStorageBuffer()).toBe(device.createBuffer.mock.results[0].value);
  });

  test('updateStorageBuffer skips the excluded byte ranges', () => {
    const { storageBuffers, device } = setup();
    const handle = storageBuffers.createStorageBuffer([instanceBuffer([1, 2, 3, 4])]);
    device.queue.writeBuffer.mockClear();

    storageBuffers.updateStorageBuffer(handle, [instanceBuffer([1, 2, 3, 4])], [[4, 8]]);

    // The bytes 4..8 are written separately, so only 0..4 and 8..16 are uploaded here.
    expect(device.queue.writeBuffer.mock.calls.map(call => [call[1], call[3], call[4]])).toEqual([
      [0, 0, 1],
      [8, 2, 2],
    ]);
  });

  test('updateStorageBufferRanges writes only the ranges that stay inside a layer', () => {
    const { storageBuffers, device } = setup();
    const handle = storageBuffers.createStorageBuffer([instanceBuffer([1, 2]), instanceBuffer([3, 4])]);
    device.queue.writeBuffer.mockClear();

    // Two layers of 8 bytes each: [4, 12] spans both layers and is ignored.
    storageBuffers.updateStorageBufferRanges(
      handle,
      [instanceBuffer([1, 2]), instanceBuffer([3, 4])],
      [
        [4, 12],
        [0, 4],
        [8, 12],
      ]
    );

    expect(device.queue.writeBuffer.mock.calls.map(call => [call[1], call[3], call[4]])).toEqual([
      [0, 0, 1],
      [8, 0, 1],
    ]);
  });

  test('destroyStorageBuffer destroys the buffer and forgets the handle', () => {
    const { storageBuffers, resources, deleteResource } = setup();
    const handle = storageBuffers.createStorageBuffer([instanceBuffer([1, 2, 3, 4])]);
    const buffer = resources.get(handle);

    storageBuffers.destroyStorageBuffer(handle);

    expect(buffer.destroy).toHaveBeenCalledTimes(1);
    expect(deleteResource).toHaveBeenCalledWith(handle);
    expect(resources.has(handle)).toBe(false);
  });

  test('creates, updates and deletes the blend shape storage buffer', () => {
    const { storageBuffers, device, deleteResource } = setup();

    const handle = storageBuffers.createStorageBlendShapeBuffer(new Float32Array([1, 2, 3]));
    expect(device.createBuffer).toHaveBeenCalledWith({
      size: 12,
      usage: USAGE.COPY_DST | USAGE.STORAGE,
    });

    device.queue.writeBuffer.mockClear();
    storageBuffers.updateStorageBlendShapeBuffer(handle, new Float32Array([4, 5, 6]), 2);
    expect(device.queue.writeBuffer.mock.calls[0].slice(1)).toEqual([0, expect.anything(), 0, 2]);

    storageBuffers.deleteStorageBlendShapeBuffer(handle);
    expect(deleteResource).toHaveBeenCalledWith(handle);
  });

  test('the morph buffers are created with the uniform and storage usages and can be updated', () => {
    const { storageBuffers, device } = setup();

    const offsetsHandle = storageBuffers.createUniformMorphOffsetsBuffer(64);
    const weightsHandle = storageBuffers.createUniformMorphWeightsBuffer(64);

    expect(device.createBuffer).toHaveBeenCalledWith({
      size: 64,
      usage: USAGE.COPY_DST | USAGE.UNIFORM | USAGE.STORAGE,
    });
    expect(offsetsHandle).toBe(1);
    expect(weightsHandle).toBe(2);
    expect(storageBuffers.getUniformMorphOffsetsBuffer()).toBeDefined();
    expect(storageBuffers.getUniformMorphWeightsBuffer()).toBeDefined();

    device.queue.writeBuffer.mockClear();
    storageBuffers.updateUniformMorphOffsetsBuffer(new Uint32Array([1, 2]), 2);
    storageBuffers.updateUniformMorphWeightsBuffer(new Float32Array([0.5, 0.25]), 2);
    expect(device.queue.writeBuffer.mock.calls.map(call => call[4])).toEqual([2, 2]);
  });

  test('rejects updates of the morph buffers before they are created', () => {
    const { storageBuffers } = setup();

    expect(() => storageBuffers.updateUniformMorphOffsetsBuffer(new Uint32Array([1]), 1)).toThrow(
      'Not found uniform morph buffer.'
    );
    expect(() => storageBuffers.updateUniformMorphWeightsBuffer(new Float32Array([1]), 1)).toThrow(
      'Not found uniform morph buffer.'
    );
  });

  test('deleteUniformBuffer destroys the buffer and ignores an unknown handle', () => {
    const { storageBuffers, device, resources, deleteResource } = setup();
    const handle = storageBuffers.createUniformMorphOffsetsBuffer(16);
    const buffer = resources.get(handle);

    storageBuffers.deleteUniformBuffer(handle);
    expect(buffer.destroy).toHaveBeenCalledTimes(1);
    expect(deleteResource).toHaveBeenCalledWith(handle);

    storageBuffers.deleteUniformBuffer(999);
    expect(device.createBuffer).toHaveBeenCalledTimes(1);
  });
});
