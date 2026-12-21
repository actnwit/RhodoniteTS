import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CompositionType } from '../../foundation/definitions/CompositionType';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { WebGpuBindGroups } from './WebGpuBindGroups';

const STAGE = { VERTEX: 1, FRAGMENT: 2 };
const USAGE = { COPY_DST: 1, STORAGE: 2 };

/** Creates the module over a fake device and fake storage / draw parameter modules. */
function setup() {
  let next = 0;
  const device = {
    createBindGroupLayout: vi.fn((desc: any) => ({ id: `layout#${++next}`, desc })),
    createBindGroup: vi.fn((desc: any) => ({ id: `bindGroup#${++next}`, desc })),
    createPipelineLayout: vi.fn((desc: any) => ({ id: `pipelineLayout#${++next}`, desc })),
    createBuffer: vi.fn((desc: any) => ({ id: `buffer#${++next}`, desc })),
  };
  const resources = new Map<number, any>();
  const storage = {
    current: { id: 'storageBuffer' } as any,
    getStorageBuffer(): any {
      return this.current;
    },
    getStorageBlendShapeBuffer: () => undefined,
    getUniformMorphOffsetsBuffer: () => undefined,
    getUniformMorphWeightsBuffer: () => undefined,
  };
  const drawLayout = { id: 'drawLayout' };
  const clearRenderBundleCache = vi.fn();
  const bindGroups = new WebGpuBindGroups({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
    getResource: handle => resources.get(handle),
    getGpuCulling: () => undefined,
    getStorageBuffers: () => storage as any,
    getDrawParameters: () => ({ getBindGroupLayout: () => drawLayout }) as any,
    clearRenderBundleCache,
  });
  return { bindGroups, device, resources, storage, drawLayout, clearRenderBundleCache };
}

/**
 * A material with one 2D texture and its sampler, plus the dummy textures the engine provides.
 * The texture's sampling view is resource 10 and the sampler is resource 11.
 */
function setupMaterial(context: ReturnType<typeof setup>, { viewHandle = 10 } = {}) {
  const sampler = { created: false, create: vi.fn(), _samplerResourceUid: 11 };
  const view = { id: `view#${viewHandle}` };
  context.resources.set(viewHandle, view);
  context.resources.set(11, { id: 'sampler#11' });
  const dummyTexture = {
    _textureResourceUid: 20,
    _textureViewResourceUid: 21,
    _samplerResourceUid: 22,
  };
  const dummyView = { id: 'dummyView' };
  context.resources.set(20, { id: 'dummyTexture', createView: () => dummyView });
  context.resources.set(21, { id: 'dummyView21' });
  context.resources.set(22, { id: 'dummySampler22' });
  const engine = {
    dummyTextures: { dummyWhiteTexture: dummyTexture, dummyBlackCubeTexture: dummyTexture },
  } as any;
  const texture = { _textureViewResourceUid: viewHandle, _textureResourceUid: 1, _samplerResourceUid: 11 };
  const material = {
    _autoTextureFieldVariablesOnly: new Map([
      [
        'albedo',
        {
          info: { semantic: 'albedoTexture', compositionType: CompositionType.Texture2D },
          value: [0, texture, sampler],
        },
      ],
    ]),
    _getTextureBinding: () => undefined,
    _getSamplerAssignment: () => ({ bindings: new Map([['albedoTexture', 0]]), count: 1, key: '0,' }),
  } as any;
  return { engine, material, sampler, view, dummyView };
}

beforeEach(() => {
  vi.stubGlobal('GPUShaderStage', STAGE);
  vi.stubGlobal('GPUBufferUsage', USAGE);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGpuBindGroups.getDrawBindGroups', () => {
  test('builds the storage, texture and sampler bind groups and the pipeline layout', () => {
    const context = setup();
    const { engine, material, sampler, view } = setupMaterial(context);

    const result = context.bindGroups.getDrawBindGroups(engine, material);

    // Group 0 has the storage buffer, the dummy blend shape buffer and the dummy deformed vertices buffer.
    const storageLayout = context.device.createBindGroupLayout.mock.calls[0][0] as any;
    expect(storageLayout.entries.map((entry: any) => entry.binding)).toEqual([0, 1, 4]);
    expect(storageLayout.entries[0]).toMatchObject({ buffer: { type: 'read-only-storage' }, visibility: 3 });
    expect(storageLayout.entries[1]).toMatchObject({ buffer: { type: 'read-only-storage' }, visibility: 3 });
    expect(storageLayout.entries[2]).toMatchObject({ buffer: { type: 'read-only-storage' }, visibility: STAGE.VERTEX });
    // One dummy buffer for the blend shape data and one for the deformed vertices.
    expect(context.device.createBuffer).toHaveBeenCalledTimes(2);

    expect(context.device.createBindGroup).toHaveBeenCalledTimes(3);
    const textureGroup = context.device.createBindGroup.mock.calls[1][0] as any;
    expect(textureGroup.entries).toEqual([{ binding: 0, resource: view }]);
    const samplerGroup = context.device.createBindGroup.mock.calls[2][0] as any;
    expect(samplerGroup.entries).toEqual([{ binding: 0, resource: { id: 'sampler#11' } }]);
    expect(sampler.create).toHaveBeenCalledTimes(1);

    expect(result.storage).toBe(context.device.createBindGroup.mock.results[0].value);
    expect(result.texture).toBe(context.device.createBindGroup.mock.results[1].value);
    expect(result.sampler).toBe(context.device.createBindGroup.mock.results[2].value);
    expect(result.pipelineLayoutKey).toMatch(/^storage:sbd#texture:0\/2d\/3,#?sampler:3,#?/);

    expect(context.device.createPipelineLayout).toHaveBeenCalledWith({
      bindGroupLayouts: [
        context.device.createBindGroupLayout.mock.results[0].value,
        context.device.createBindGroupLayout.mock.results[1].value,
        context.device.createBindGroupLayout.mock.results[2].value,
        context.drawLayout,
      ],
    });
    expect(result.pipelineLayout).toBe(context.device.createPipelineLayout.mock.results[0].value);
  });

  test('reuses the bind groups, layouts and pipeline layout for the same material', () => {
    const context = setup();
    const { engine, material } = setupMaterial(context);

    const first = context.bindGroups.getDrawBindGroups(engine, material);
    const second = context.bindGroups.getDrawBindGroups(engine, material);

    expect(context.device.createBindGroup).toHaveBeenCalledTimes(3);
    expect(context.device.createBindGroupLayout).toHaveBeenCalledTimes(3);
    expect(context.device.createPipelineLayout).toHaveBeenCalledTimes(1);
    expect(second.storage).toBe(first.storage);
    expect(second.texture).toBe(first.texture);
    expect(second.sampler).toBe(first.sampler);
    expect(second.pipelineLayout).toBe(first.pipelineLayout);
  });

  test('creates separate texture bind groups for different textures', () => {
    const context = setup();
    const first = setupMaterial(context, { viewHandle: 10 });
    const second = setupMaterial(context, { viewHandle: 12 });

    const a = context.bindGroups.getDrawBindGroups(first.engine, first.material);
    // The returned object is reused by the module, so copy the texture bind group before the next call.
    const firstTexture = a.texture;
    const b = context.bindGroups.getDrawBindGroups(second.engine, second.material);

    // The storage group and the sampler group (same sampler resource) are shared; the texture group differs.
    expect(context.device.createBindGroup).toHaveBeenCalledTimes(4);
    expect(b.texture).not.toBe(firstTexture);
  });

  test('uses the dummy texture view when the texture has no view yet', () => {
    const context = setup();
    const { engine, material, dummyView } = setupMaterial(context, { viewHandle: 99 });
    // The dummy sampling view of the dummy texture (resource 20) is created on demand.
    context.resources.delete(99);

    context.bindGroups.getDrawBindGroups(engine, material);

    const textureGroup = context.device.createBindGroup.mock.calls[1][0] as any;
    expect(textureGroup.entries[0].resource).toBe(dummyView);
  });

  test('drops the cached bind groups on clearCache', () => {
    const context = setup();
    const { engine, material } = setupMaterial(context);
    context.bindGroups.getDrawBindGroups(engine, material);
    const createsBefore = context.device.createBindGroup.mock.calls.length;

    context.bindGroups.clearCache();
    context.bindGroups.getDrawBindGroups(engine, material);

    // Group 0 is recreated; the texture and sampler bind groups are recreated after their caches were cleared.
    expect(context.device.createBindGroup.mock.calls.length).toBe(createsBefore + 3);
    // Layouts and pipeline layouts are not cleared by clearCache.
    expect(context.device.createBindGroupLayout).toHaveBeenCalledTimes(3);
    expect(context.device.createPipelineLayout).toHaveBeenCalledTimes(1);
  });

  test('reports when the group 0 bind group binds replaced storage buffers', () => {
    const context = setup();
    const { engine, material } = setupMaterial(context);

    expect(context.bindGroups.isStorageBindGroupStale()).toBe(false);
    context.bindGroups.getDrawBindGroups(engine, material);
    expect(context.bindGroups.isStorageBindGroupStale()).toBe(false);

    context.storage.current = { id: 'newStorageBuffer' };
    expect(context.bindGroups.isStorageBindGroupStale()).toBe(true);

    context.bindGroups.getDrawBindGroups(engine, material);
    expect(context.bindGroups.isStorageBindGroupStale()).toBe(false);
  });

  test('binds the samplers at the bindings of the material sampler assignment', () => {
    const context = setup();
    const { engine } = setupMaterial(context);
    const texture = (viewHandle: number) => {
      context.resources.set(viewHandle, { id: `view#${viewHandle}` });
      return { _textureViewResourceUid: viewHandle, _textureResourceUid: 1 };
    };
    const sampler = (samplerHandle: number) => {
      context.resources.set(samplerHandle, { id: `sampler#${samplerHandle}` });
      return { created: true, create: vi.fn(), _samplerResourceUid: samplerHandle };
    };
    const field = (semantic: string, slot: number, viewHandle: number, samplerHandle: number) =>
      [
        semantic,
        {
          info: { semantic, compositionType: CompositionType.Texture2D },
          value: [slot, texture(viewHandle), sampler(samplerHandle)],
        },
      ] as const;
    // a and b share sampler binding 0 (their samplers sample identically); c has binding 1; binding 2 belongs to a
    // texture that is declared but not bound, which gets the dummy sampler.
    const material = {
      _autoTextureFieldVariablesOnly: new Map([field('a', 1, 31, 41), field('b', 2, 32, 42), field('c', 3, 33, 43)]),
      _getTextureBinding: () => undefined,
      _getSamplerAssignment: () => ({
        bindings: new Map([
          ['a', 0],
          ['b', 0],
          ['c', 1],
          ['d', 2],
        ]),
        count: 3,
        key: '0,0,1,2,',
      }),
    } as any;

    const result = context.bindGroups.getDrawBindGroups(engine, material);

    const textureGroup = context.device.createBindGroup.mock.calls[1][0] as any;
    expect(textureGroup.entries.map((entry: any) => [entry.binding, entry.resource.id])).toEqual([
      [1, 'view#31'],
      [2, 'view#32'],
      [3, 'view#33'],
    ]);
    const samplerGroup = context.device.createBindGroup.mock.calls[2][0] as any;
    expect(samplerGroup.entries.map((entry: any) => [entry.binding, entry.resource.id])).toEqual([
      [0, 'sampler#41'],
      [1, 'sampler#43'],
      [2, 'dummySampler22'],
    ]);
    const samplerLayout = context.device.createBindGroupLayout.mock.calls[2][0] as any;
    expect(samplerLayout.entries).toEqual([
      { binding: 0, sampler: { type: 'filtering' }, visibility: 3 },
      { binding: 1, sampler: { type: 'filtering' }, visibility: 3 },
      { binding: 2, sampler: { type: 'filtering' }, visibility: 3 },
    ]);
    expect(result.pipelineLayoutKey).toMatch(/#sampler:3,3,3,$/);
  });
});
