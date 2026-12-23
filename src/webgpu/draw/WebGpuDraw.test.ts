import { afterEach, describe, expect, test, vi } from 'vitest';
import { MeshRendererComponent } from '../../foundation/components/MeshRenderer/MeshRendererComponent';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import { WebGpuDraw } from './WebGpuDraw';

/** Creates the module over fake bind groups, pipelines, bundles, draw parameters and vertex buffers. */
function setup({ gpuCulling = undefined as any } = {}) {
  const order: string[] = [];
  const bindGroups = {
    getDrawBindGroups: vi.fn(() => ({
      storage: { id: 'storage' },
      texture: { id: 'texture' },
      sampler: { id: 'sampler' },
      pipelineLayout: { id: 'layout' },
      pipelineLayoutKey: 'layoutKey',
    })),
  };
  const renderPipelines = {
    // The finger print is the first argument of the real call; typing it keeps the record readable.
    getOrCreateRenderPipeline: vi.fn((_fingerPrint: string) => [{ id: 'pipeline' }, false] as const),
  };
  const renderBundles = {
    setBindGroup: vi.fn((index: number) => order.push(`bindGroup${index}`)),
    setPipeline: vi.fn(() => order.push('pipeline')),
    setVertexBuffer: vi.fn((index: number) => order.push(`vertexBuffer${index}`)),
    setIndexBuffer: vi.fn(() => order.push('indexBuffer')),
    draw: vi.fn((count: number, instances?: number) => order.push(`draw:${count}:${instances}`)),
    drawIndexed: vi.fn((count: number, instances?: number) => order.push(`drawIndexed:${count}:${instances}`)),
    drawIndirect: vi.fn(() => order.push('drawIndirect')),
    drawIndexedIndirect: vi.fn(() => order.push('drawIndexedIndirect')),
    getRenderBundleEncoderAttachmentStateKey: () => 'rgba8unorm|depth32float|1',
  };
  const drawParameters = {
    getCurrentDrawParametersBindGroup: () => ({ id: 'drawParameters' }),
    selectDeformedVertexOffset: vi.fn(),
  };
  const ranges: Record<number, any> = {};
  const range = (handle: number) => {
    ranges[handle] ??= { buffer: { id: `buffer${handle}` }, offset: handle * 4, size: 16 };
    return ranges[handle];
  };
  const vertexBuffers = {
    _getVertexBufferRange: vi.fn((handle: number) => range(handle)),
  };
  const draw = new WebGpuDraw({
    getBindGroups: () => bindGroups as any,
    getRenderPipelines: () => renderPipelines as any,
    getRenderBundles: () => renderBundles as any,
    getDrawParameters: () => drawParameters as any,
    getVertexBuffers: () => vertexBuffers as any,
    getGpuCulling: () => gpuCulling,
  });
  const engine = {} as Engine;
  return { draw, engine, order, bindGroups, renderPipelines, renderBundles, drawParameters, vertexBuffers };
}

/** The environment of the render passes: the draws bind its cube maps. */
const environment = {
  diffuseCubeMap: { id: 'diffuse' },
  specularCubeMap: { id: 'specular' },
  sheenCubeMap: { id: 'sheen' },
};

const bufferlessPass = () =>
  ({
    renderPassUID: 1,
    isBufferLessRenderingMode: () => true,
    _drawVertexNumberForBufferLessRendering: 3,
    _getEffectiveEnvironment: () => environment,
  }) as unknown as RenderPass;

const bufferlessPrimitive = () =>
  ({
    _vertexHandles: null,
    _getFingerPrint: () => 'primitive',
    hasIndices: () => false,
    attributeAccessors: [{ elementCount: 3 }],
  }) as any;

/**
 * The mock primitives and materials below only carry the members the draw reads, so they are cast at the
 * boundary to what the module takes: the real objects are far larger.
 */
const asPrimitive = (primitive: object) => primitive as unknown as Primitive;
const asMaterial = (material: object) => material as unknown as Material;

const bufferlessMaterial = () =>
  ({
    __materialTypeName: 'TestMaterial',
    getTextureParameter: () => undefined,
  }) as any;

type MockVertexHandles = { vboHandles: number[]; iboHandle: number } | null;

/** A mesh-backed primitive with two vertex buffers and an index buffer. */
function setupMeshPrimitive({ hasIndices = true, gpuCullable = false } = {} as any) {
  const mesh = {
    meshEntitiesInner: [{ id: 'entity' }],
    _variationVBOUid: 4,
    _variationInstanceCount: 5,
    _isGpuCullable: gpuCullable,
  };
  const primitive = {
    mesh,
    // Null-able so that a test can drop the handles, as a primitive without a vertex buffer has.
    _vertexHandles: { vboHandles: [1, 2], iboHandle: 3 } as MockVertexHandles,
    _getFingerPrint: () => 'primitive',
    hasIndices: () => hasIndices,
    indicesAccessor: { elementCount: 6 },
    getIndexBitSize: () => 'uint16',
    attributeAccessors: [{ elementCount: 9 }],
  };
  const material = {
    _materialContent: { _setInternalSettingParametersToGpuWebGpu: vi.fn() },
    __materialTypeName: 'TestMaterial',
    getTextureParameter: () => undefined,
  };
  const renderPass = {
    renderPassUID: 1,
    isBufferLessRenderingMode: () => false,
    _getEffectiveEnvironment: () => environment,
  } as unknown as RenderPass;
  return { mesh, primitive, material, renderPass };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGpuDraw.draw', () => {
  test('records a buffer-less draw with the bind groups and the pipeline', () => {
    const context = setup();
    const primitive = bufferlessPrimitive();
    const material = bufferlessMaterial();
    const renderPass = bufferlessPass();

    context.draw.draw(context.engine, primitive, material, renderPass, 7, true, 0);

    expect(context.bindGroups.getDrawBindGroups).toHaveBeenCalledWith(
      context.engine,
      material,
      environment.diffuseCubeMap,
      environment.specularCubeMap,
      environment.sheenCubeMap
    );
    expect(context.renderPipelines.getOrCreateRenderPipeline).toHaveBeenCalledWith(
      // The attachment state of the bundle encoder is in the key.
      'primitive 1 true rgba8unorm|depth32float|1',
      'layoutKey',
      { id: 'layout' },
      primitive,
      material,
      renderPass,
      true,
      {}
    );
    expect(context.order).toEqual([
      'bindGroup0',
      'pipeline',
      'bindGroup1',
      'bindGroup2',
      'bindGroup3',
      'draw:3:undefined',
    ]);
  });

  test('records an indexed draw with the instance, vertex and index buffers', () => {
    const context = setup();
    const { primitive, material, renderPass } = setupMeshPrimitive();

    context.draw.draw(context.engine, asPrimitive(primitive), asMaterial(material), renderPass, 7, false, 0);

    expect(material._materialContent._setInternalSettingParametersToGpuWebGpu).toHaveBeenCalledWith({
      engine: context.engine,
      material,
      args: {
        cameraComponentSid: 7,
        entity: primitive.mesh.meshEntitiesInner[0],
      },
    });
    // The IBL cube maps come from the environment of the render pass, not from the mesh renderer.
    expect(context.bindGroups.getDrawBindGroups).toHaveBeenCalledWith(
      context.engine,
      material,
      environment.diffuseCubeMap,
      environment.specularCubeMap,
      environment.sheenCubeMap
    );
    expect(context.renderPipelines.getOrCreateRenderPipeline.mock.calls[0][0]).toBe(
      'primitive 1 false rgba8unorm|depth32float|1'
    );

    expect(context.renderBundles.setVertexBuffer.mock.calls).toEqual([
      [0, context.vertexBuffers._getVertexBufferRange(4)],
      [1, context.vertexBuffers._getVertexBufferRange(1)],
      [2, context.vertexBuffers._getVertexBufferRange(2)],
    ]);
    expect(context.renderBundles.setIndexBuffer).toHaveBeenCalledWith(
      context.vertexBuffers._getVertexBufferRange(3),
      'uint16'
    );
    expect(context.renderBundles.drawIndexed).toHaveBeenCalledWith(6, 5);
    expect(context.renderBundles.draw).not.toHaveBeenCalled();
  });

  test('records a non-indexed draw with the vertex count and the instance count', () => {
    const context = setup();
    const { primitive, material, renderPass } = setupMeshPrimitive({ hasIndices: false });

    context.draw.draw(context.engine, asPrimitive(primitive), asMaterial(material), renderPass, 7, false, 0);

    expect(context.renderBundles.drawIndexed).not.toHaveBeenCalled();
    expect(context.renderBundles.draw).toHaveBeenCalledWith(9, 5);
  });

  test('records a GPU-culled indexed draw as an indirect draw with the visible instances', () => {
    const indirect = {
      deformedVertexOffset: 7,
      indirectBuffer: { id: 'indirect' },
      indirectOffset: 8,
      instanceVertexBuffer: { buffer: { id: 'visible' }, offset: 2, size: 32 },
    };
    const gpuCulling = { isRecording: true, registerDraw: vi.fn(() => indirect) };
    const context = setup({ gpuCulling });
    vi.spyOn(MeshRendererComponent, '_isGpuCullingActive').mockReturnValue(true);
    const { primitive, material, renderPass } = setupMeshPrimitive({ gpuCullable: true });

    context.draw.draw(context.engine, asPrimitive(primitive), asMaterial(material), renderPass, 7, false, 0);

    expect(gpuCulling.registerDraw).toHaveBeenCalledWith(context.engine, primitive.mesh, primitive, 7, 6);
    expect(context.drawParameters.selectDeformedVertexOffset).toHaveBeenCalledWith(7);
    expect(context.renderBundles.setVertexBuffer.mock.calls[0]).toEqual([0, indirect.instanceVertexBuffer]);
    expect(context.renderBundles.drawIndexedIndirect).toHaveBeenCalledWith(indirect.indirectBuffer, 8);
    expect(context.renderBundles.drawIndexed).not.toHaveBeenCalled();
  });

  test('records a GPU-culled non-indexed draw as an indirect draw', () => {
    const indirect = {
      indirectBuffer: { id: 'indirect' },
      indirectOffset: 8,
      instanceVertexBuffer: { buffer: { id: 'visible' }, offset: 2, size: 32 },
    };
    const gpuCulling = { isRecording: true, registerDraw: vi.fn(() => indirect) };
    const context = setup({ gpuCulling });
    vi.spyOn(MeshRendererComponent, '_isGpuCullingActive').mockReturnValue(true);
    const { primitive, material, renderPass } = setupMeshPrimitive({ hasIndices: false, gpuCullable: true });

    context.draw.draw(context.engine, asPrimitive(primitive), asMaterial(material), renderPass, 7, false, 0);

    expect(gpuCulling.registerDraw).toHaveBeenCalledWith(context.engine, primitive.mesh, primitive, 7, 9);
    expect(context.renderBundles.drawIndirect).toHaveBeenCalledWith(indirect.indirectBuffer, 8);
  });

  test('does nothing for a mesh draw without vertex handles', () => {
    const context = setup();
    const { primitive, material, renderPass } = setupMeshPrimitive();
    primitive._vertexHandles = null;

    context.draw.draw(context.engine, asPrimitive(primitive), asMaterial(material), renderPass, 7, false, 0);

    expect(context.renderBundles.setPipeline).not.toHaveBeenCalled();
    expect(context.bindGroups.getDrawBindGroups).not.toHaveBeenCalled();
  });

  test('does not register a culled draw when the GPU culling is not recording', () => {
    const gpuCulling = { isRecording: false, registerDraw: vi.fn() };
    const context = setup({ gpuCulling });
    const { primitive, material, renderPass } = setupMeshPrimitive({ gpuCullable: true });

    context.draw.draw(context.engine, asPrimitive(primitive), asMaterial(material), renderPass, 7, false, 0);

    expect(gpuCulling.registerDraw).not.toHaveBeenCalled();
    expect(context.renderBundles.drawIndexed).toHaveBeenCalledWith(6, 5);
  });
});
