import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { WebGpuDrawParameters } from './WebGpuDrawParameters';

const STAGE = { VERTEX: 1, FRAGMENT: 2 };
const ALIGNMENT = 256;
const ENTRIES_PER_BUFFER = 1024;
const BYTE_SIZE = 32;

/** Creates the module over a fake device that records the buffer and bind group creation. */
function setup() {
  let nextObject = 0;
  const writes: { buffer: any; offset: number; data: number[] }[] = [];
  const device = {
    limits: { minUniformBufferOffsetAlignment: ALIGNMENT },
    createBindGroupLayout: vi.fn((desc: any) => ({ id: `layout#${++nextObject}`, desc })),
    createBuffer: vi.fn((desc: any) => ({ id: `buffer#${++nextObject}`, desc, destroy: vi.fn() })),
    createBindGroup: vi.fn((desc: any) => ({ id: `bindGroup#${++nextObject}`, desc })),
    queue: {
      writeBuffer: vi.fn((buffer: any, offset: number, data: Uint32Array) => {
        writes.push({ buffer, offset, data: Array.from(data) });
      }),
    },
  };
  const drawParameters = new WebGpuDrawParameters({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
  });
  return { drawParameters, device, writes };
}

beforeEach(() => {
  vi.stubGlobal('GPUShaderStage', STAGE);
  vi.stubGlobal('GPUBufferUsage', { COPY_DST: 1, UNIFORM: 2 });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGpuDrawParameters', () => {
  test('creates the group 3 layout', () => {
    const { drawParameters, device } = setup();

    drawParameters.createBindGroupLayoutForDrawParameters();

    expect(device.createBindGroupLayout).toHaveBeenCalledWith({
      entries: [{ binding: 0, buffer: { type: 'uniform' }, visibility: STAGE.VERTEX | STAGE.FRAGMENT }],
    });
    expect(drawParameters.getBindGroupLayout()).toBe(device.createBindGroupLayout.mock.results[0].value);
  });

  test('setDrawParameters writes the six values and creates one bind group', () => {
    const { drawParameters, device, writes } = setup();
    drawParameters.createBindGroupLayoutForDrawParameters();

    drawParameters.setDrawParameters(3, 4, 8, 5, 6, 7);

    expect(device.createBuffer).toHaveBeenCalledWith({
      size: ALIGNMENT * ENTRIES_PER_BUFFER,
      usage: 1 | 2,
    });
    expect(writes).toEqual([{ buffer: expect.anything(), offset: 0, data: [3, 4, 5, 6, 7, 8, 0, 0] }]);
    expect(device.createBindGroup).toHaveBeenCalledWith({
      layout: drawParameters.getBindGroupLayout(),
      entries: [
        {
          binding: 0,
          resource: { buffer: expect.anything(), offset: 0, size: BYTE_SIZE },
        },
      ],
    });
    expect(drawParameters.getCurrentDrawParametersBindGroup()).toBe(device.createBindGroup.mock.results[0].value);
  });

  test('reuses the bind group of the same parameters', () => {
    const { drawParameters, device } = setup();
    drawParameters.createBindGroupLayoutForDrawParameters();

    drawParameters.setDrawParameters(1, 2, 0, 3, 4);
    const first = drawParameters.getCurrentDrawParametersBindGroup();
    drawParameters.setDrawParameters(1, 2, 0, 3, 4);

    expect(device.createBindGroup).toHaveBeenCalledTimes(1);
    expect(device.queue.writeBuffer).toHaveBeenCalledTimes(1);
    expect(drawParameters.getCurrentDrawParametersBindGroup()).toBe(first);
  });

  test('puts different parameters at the next aligned offset, including the deformed vertex offset in the key', () => {
    const { drawParameters, device } = setup();
    drawParameters.createBindGroupLayoutForDrawParameters();

    drawParameters.setDrawParameters(1, 2, 0, 3, 4);
    drawParameters.setDrawParameters(1, 2, 0, 3, 4, 9);

    expect(device.createBindGroup).toHaveBeenCalledTimes(2);
    const second = device.createBindGroup.mock.calls[1][0] as any;
    expect(second.entries[0].resource.offset).toBe(ALIGNMENT);
    expect(device.queue.writeBuffer.mock.calls[1][2]).toEqual(new Uint32Array([1, 2, 3, 4, 9, 0, 0, 0]));
  });

  test('includes the environment SID in the key and writes it after the deformed vertex offset', () => {
    const { drawParameters, device } = setup();
    drawParameters.createBindGroupLayoutForDrawParameters();

    drawParameters.setDrawParameters(1, 2, 0, 3, 4);
    drawParameters.setDrawParameters(1, 2, 5, 3, 4);

    expect(device.createBindGroup).toHaveBeenCalledTimes(2);
    expect(device.queue.writeBuffer.mock.calls[1][2]).toEqual(new Uint32Array([1, 2, 3, 4, 0, 5, 0, 0]));
  });

  test('selectDeformedVertexOffset reuses the last parameters with the new offset', () => {
    const { drawParameters, writes } = setup();
    drawParameters.createBindGroupLayoutForDrawParameters();

    drawParameters.setDrawParameters(1, 2, 0, 3, 4);
    drawParameters.selectDeformedVertexOffset(11);

    expect(writes.at(-1)!.data).toEqual([1, 2, 3, 4, 11, 0, 0, 0]);
  });

  test('starts a new uniform buffer when the current one is full', () => {
    const { drawParameters, device } = setup();
    drawParameters.createBindGroupLayoutForDrawParameters();

    for (let i = 0; i < ENTRIES_PER_BUFFER + 1; i++) {
      drawParameters.setDrawParameters(i, 0, 0, 0, 0);
    }

    expect(device.createBuffer).toHaveBeenCalledTimes(2);
    // The entry after the full buffer goes to offset 0 of the second buffer.
    const last = device.createBindGroup.mock.calls.at(-1)![0] as any;
    expect(last.entries[0].resource.offset).toBe(0);
    expect(device.queue.writeBuffer.mock.calls.at(-1)![1]).toBe(0);
  });
});
