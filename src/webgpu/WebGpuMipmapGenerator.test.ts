import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import { WebGpuMipmapGenerator } from './WebGpuMipmapGenerator';

const GPU_SHADER_STAGE = { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };

type Call = [string, ...any[]];

/**
 * A GPUDevice and command encoder that record every call into one list. Created objects are plain objects with an
 * `id`, so that the test can follow which view, bind group and pipeline a pass used.
 */
function setup() {
  const calls: Call[] = [];
  const record = (...call: Call) => calls.push(call);
  let next = 0;
  const id = (kind: string) => `${kind}#${++next}`;
  /** Records `[method, descriptor, createdId]` and returns an object with that id. */
  const create = (method: string, kind: string, desc: any) => {
    const object = { id: id(kind) };
    record(method, desc, object.id);
    return object;
  };
  const device = {
    createShaderModule: (desc: any) => create('createShaderModule', 'shaderModule', desc),
    createBindGroupLayout: (desc: any) => create('createBindGroupLayout', 'bindGroupLayout', desc),
    createPipelineLayout: (desc: any) => create('createPipelineLayout', 'pipelineLayout', desc),
    createRenderPipeline: (desc: any) => create('createRenderPipeline', 'pipeline', desc),
    createSampler: (desc: any) => create('createSampler', 'sampler', desc),
    createBindGroup: (desc: any) => create('createBindGroup', 'bindGroup', desc),
  };
  let encoder: any;
  const createEncoder = (name: string) => ({
    name,
    beginRenderPass: (desc: any) => {
      record('beginRenderPass', name, desc.colorAttachments[0].view.id, desc);
      return {
        setPipeline: (pipeline: any) => record('setPipeline', pipeline.id),
        setBindGroup: (index: number, bindGroup: any) => record('setBindGroup', index, bindGroup.id),
        draw: (count: number) => record('draw', count),
        end: () => record('end'),
      };
    },
  });
  encoder = createEncoder('encoder1');
  const generator = new WebGpuMipmapGenerator({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
    flushRenderPassWork: () => record('flushRenderPassWork'),
    getCommandEncoder: () => encoder,
  });
  const createTexture = (depthOrArrayLayers: number, format: GPUTextureFormat = 'rgba8unorm') => {
    const texture = {
      id: id('texture'),
      dimension: '2d',
      depthOrArrayLayers,
      format,
      createView: (desc: any) => {
        const view = { id: `${texture.id}/layer${desc.baseArrayLayer}/mip${desc.baseMipLevel}`, desc };
        record('createView', view.id, desc);
        return view;
      },
    };
    return texture as unknown as GPUTexture & { id: string };
  };
  const descriptor = (texture: GPUTexture, mipLevelCount: number) =>
    ({
      size: [8, 8, texture.depthOrArrayLayers],
      format: texture.format,
      mipLevelCount,
      usage: 0,
    }) as GPUTextureDescriptor;
  return {
    generator,
    calls,
    createTexture,
    descriptor,
    replaceEncoder: (name: string) => {
      encoder = createEncoder(name);
    },
  };
}

const named = (calls: Call[], name: string) => calls.filter(call => call[0] === name);

beforeEach(() => {
  vi.stubGlobal('GPUShaderStage', GPU_SHADER_STAGE);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WebGpuMipmapGenerator.generateMipmaps', () => {
  test('flushes the render pass work and then draws each level of a 2D texture from the previous one', () => {
    const { generator, calls, createTexture, descriptor } = setup();
    const texture = createTexture(1);

    generator.generateMipmaps(texture, descriptor(texture, 4));

    const flushIndex = calls.findIndex(call => call[0] === 'flushRenderPassWork');
    expect(flushIndex).toBeGreaterThan(-1);
    expect(calls.findIndex(call => call[0] === 'beginRenderPass')).toBeGreaterThan(flushIndex);
    expect(named(calls, 'flushRenderPassWork')).toHaveLength(1);

    const t = texture.id;
    expect(named(calls, 'beginRenderPass').map(call => [call[1], call[2]])).toEqual([
      ['encoder1', `${t}/layer0/mip1`],
      ['encoder1', `${t}/layer0/mip2`],
      ['encoder1', `${t}/layer0/mip3`],
    ]);
    expect(named(calls, 'beginRenderPass')[0][3].colorAttachments[0]).toMatchObject({
      loadOp: 'load',
      storeOp: 'store',
    });
    // Each level samples the level above it.
    expect(named(calls, 'createBindGroup').map(call => call[1].entries[1].resource.id)).toEqual([
      `${t}/layer0/mip0`,
      `${t}/layer0/mip1`,
      `${t}/layer0/mip2`,
    ]);
    expect(named(calls, 'createView').map(call => call[2])).toEqual(
      [0, 1, 2, 3].map(mip => ({
        dimension: '2d',
        baseMipLevel: mip,
        mipLevelCount: 1,
        baseArrayLayer: 0,
        arrayLayerCount: 1,
      }))
    );
    const pipelineId = named(calls, 'createRenderPipeline')[0][2];
    const passCalls = calls.filter(call => ['setPipeline', 'setBindGroup', 'draw', 'end'].includes(call[0]));
    expect(passCalls).toEqual(
      named(calls, 'createBindGroup').flatMap(call => [
        ['setPipeline', pipelineId],
        ['setBindGroup', 0, call[2]],
        ['draw', 4],
        ['end'],
      ])
    );
  });

  test('draws every face of a cube texture', () => {
    const { generator, calls, createTexture, descriptor } = setup();
    const texture = createTexture(6);

    generator.generateMipmaps(texture, descriptor(texture, 3));

    const t = texture.id;
    expect(named(calls, 'beginRenderPass').map(call => call[2])).toEqual(
      [0, 1, 2, 3, 4, 5].flatMap(layer => [`${t}/layer${layer}/mip1`, `${t}/layer${layer}/mip2`])
    );
    expect(named(calls, 'createBindGroup').map(call => call[1].entries[1].resource.id)).toEqual(
      [0, 1, 2, 3, 4, 5].flatMap(layer => [`${t}/layer${layer}/mip0`, `${t}/layer${layer}/mip1`])
    );
  });

  test('treats a 2D array that does not have six layers as a single layer', () => {
    const { generator, calls, createTexture, descriptor } = setup();
    const texture = createTexture(4);

    generator.generateMipmaps(texture, descriptor(texture, 2));

    expect(named(calls, 'beginRenderPass').map(call => call[2])).toEqual([`${texture.id}/layer0/mip1`]);
  });

  test('creates the pipeline for the texture format with a filtering sampler and a 2D texture binding', () => {
    const { generator, calls, createTexture, descriptor } = setup();
    const texture = createTexture(1, 'rgba16float');

    generator.generateMipmaps(texture, descriptor(texture, 2));

    const [shaderModuleId, layoutId, pipelineLayoutId, samplerId] = [
      'createShaderModule',
      'createBindGroupLayout',
      'createPipelineLayout',
      'createSampler',
    ].map(name => named(calls, name)[0][2]);
    expect(named(calls, 'createShaderModule')).toHaveLength(1);
    expect(named(calls, 'createBindGroupLayout')[0][1].entries).toEqual([
      { binding: 0, visibility: GPU_SHADER_STAGE.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 1, visibility: GPU_SHADER_STAGE.FRAGMENT, texture: { viewDimension: '2d' } },
    ]);
    expect(named(calls, 'createPipelineLayout')[0][1].bindGroupLayouts.map((layout: any) => layout.id)).toEqual([
      layoutId,
    ]);
    const pipeline = named(calls, 'createRenderPipeline')[0][1];
    expect(pipeline.layout.id).toBe(pipelineLayoutId);
    expect(pipeline.vertex).toEqual({ module: { id: shaderModuleId }, entryPoint: 'vertexMain' });
    expect(pipeline.fragment).toEqual({
      module: { id: shaderModuleId },
      entryPoint: 'fragmentMain',
      targets: [{ format: 'rgba16float' }],
    });
    expect(pipeline.primitive).toEqual({ topology: 'triangle-strip', stripIndexFormat: 'uint32' });
    expect(named(calls, 'createSampler').map(call => call[1])).toEqual([{ minFilter: 'linear' }]);
    const bindGroup = named(calls, 'createBindGroup')[0][1];
    expect(bindGroup.layout.id).toBe(layoutId);
    expect(bindGroup.entries[0]).toEqual({ binding: 0, resource: { id: samplerId } });
  });

  test('reuses the pipeline, views and bind groups when the same texture is generated again', () => {
    const { generator, calls, createTexture, descriptor, replaceEncoder } = setup();
    const texture = createTexture(6);
    generator.generateMipmaps(texture, descriptor(texture, 3));
    const firstBindGroups = calls.filter(call => call[0] === 'setBindGroup').map(call => call[2]);
    calls.length = 0;
    replaceEncoder('encoder2');

    generator.generateMipmaps(texture, descriptor(texture, 3));

    expect(calls.map(call => call[0]).filter(name => name.startsWith('create'))).toEqual([]);
    expect(named(calls, 'flushRenderPassWork')).toHaveLength(1);
    // The passes are recorded on the encoder that is current at the time of the call.
    expect(new Set(named(calls, 'beginRenderPass').map(call => call[1]))).toEqual(new Set(['encoder2']));
    expect(named(calls, 'beginRenderPass')).toHaveLength(12);
    expect(calls.filter(call => call[0] === 'setBindGroup').map(call => call[2])).toEqual(firstBindGroups);
  });

  test('creates views and bind groups for the levels that were not generated before', () => {
    const { generator, calls, createTexture, descriptor } = setup();
    const texture = createTexture(1);
    generator.generateMipmaps(texture, descriptor(texture, 2));
    calls.length = 0;

    generator.generateMipmaps(texture, descriptor(texture, 4));

    expect(named(calls, 'createView').map(call => call[1])).toEqual([
      `${texture.id}/layer0/mip2`,
      `${texture.id}/layer0/mip3`,
    ]);
    expect(named(calls, 'createBindGroup').map(call => call[1].entries[1].resource.id)).toEqual([
      `${texture.id}/layer0/mip1`,
      `${texture.id}/layer0/mip2`,
    ]);
  });

  test('creates the views and bind groups of each texture separately', () => {
    const { generator, calls, createTexture, descriptor } = setup();
    const first = createTexture(1);
    const second = createTexture(1);
    generator.generateMipmaps(first, descriptor(first, 2));
    calls.length = 0;

    generator.generateMipmaps(second, descriptor(second, 2));

    expect(named(calls, 'createView').map(call => call[1])).toEqual([
      `${second.id}/layer0/mip0`,
      `${second.id}/layer0/mip1`,
    ]);
    expect(named(calls, 'createBindGroup')).toHaveLength(1);
    expect(named(calls, 'createRenderPipeline')).toHaveLength(0);
  });

  test('recreates the pipeline when the format changes, but keeps the shader module and the sampler', () => {
    const { generator, calls, createTexture, descriptor } = setup();
    const ldr = createTexture(1, 'rgba8unorm');
    const hdr = createTexture(1, 'rgba16float');
    generator.generateMipmaps(ldr, descriptor(ldr, 2));
    generator.generateMipmaps(hdr, descriptor(hdr, 2));
    generator.generateMipmaps(hdr, descriptor(hdr, 2));
    generator.generateMipmaps(ldr, descriptor(ldr, 2));

    expect(named(calls, 'createRenderPipeline').map(call => call[1].fragment.targets[0].format)).toEqual([
      'rgba8unorm',
      'rgba16float',
      'rgba8unorm',
    ]);
    expect(named(calls, 'createShaderModule')).toHaveLength(1);
    expect(named(calls, 'createSampler')).toHaveLength(1);
    const pipelines = named(calls, 'createRenderPipeline').length;
    expect(named(calls, 'createBindGroupLayout')).toHaveLength(pipelines);
    const used = calls.filter(call => call[0] === 'setPipeline').map(call => call[1]);
    expect(new Set(used).size).toBe(3);
  });
});

describe('WebGpuMipmapGenerator.forgetTexture', () => {
  test('drops the cached views and bind groups of the texture', () => {
    const { generator, calls, createTexture, descriptor } = setup();
    const texture = createTexture(6);
    const other = createTexture(1);
    generator.generateMipmaps(texture, descriptor(texture, 2));
    generator.generateMipmaps(other, descriptor(other, 2));
    calls.length = 0;

    generator.forgetTexture(texture);
    generator.generateMipmaps(texture, descriptor(texture, 2));
    generator.generateMipmaps(other, descriptor(other, 2));

    expect(named(calls, 'createView')).toHaveLength(12);
    expect(named(calls, 'createView').every(call => call[1].startsWith(texture.id))).toBe(true);
    expect(named(calls, 'createBindGroup')).toHaveLength(6);
    expect(named(calls, 'createRenderPipeline')).toHaveLength(0);
  });
});
