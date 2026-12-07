import { describe, expect, test, vi } from 'vitest';
import { createRaymarchingEntity } from '../../components/Raymarching/createRaymarchingEntity';
import { RenderBackend } from '../../definitions/RenderBackend';
import type { Material } from '../../materials/core/Material';
import { AABB } from '../../math/AABB';
import type { IMatrix44 } from '../../math/IMatrix';
import { Matrix44 } from '../../math/Matrix44';
import { Vector3 } from '../../math/Vector3';
import { Engine } from '../../system/Engine';
import { type RaymarchingAabb, RaymarchingRenderer, type RaymarchingRendererHost } from './RaymarchingRenderer';

// A RenderPass creates the default material of its dummy primitive, which parses shader sources that are only
// inlined in the dist bundle. The passes under test render buffer-less with their own materials, so replace the
// factory with a minimal stub (as in MemoryManager.test.ts).
vi.mock('../../helpers/materials/createClassicUberMaterial', () => ({
  createClassicUberMaterial: () => ({
    materialUID: 0,
    isTranslucentOpaque: () => false,
    isBlend: () => false,
    _addBelongPrimitive: () => {},
  }),
}));

const engine = await Engine.init({
  backend: RenderBackend.None,
  canvas: document.createElement('canvas'),
  notToDisplayRnInfoAtInit: true,
});

function createHost(width = 100, height = 100) {
  const host = {
    getRenderTargetSize: () => ({ width, height }),
    getShadowSystem: () => undefined,
    configurePassTargets: vi.fn(),
    getIblEnvironment: () => ({ rotation: 0, diffuseContribution: 1, specularContribution: 1 }),
    getBackBuffer: () => undefined,
    requestExpressionRebuild: vi.fn(),
  } satisfies RaymarchingRendererHost;
  return host;
}

/** A material that is not PBR-shaded (no IBL textures) and does not use transmission. */
let fakeMaterialCount = 0;
function createFakeMaterial(): Material {
  return {
    objectUID: -100 - fakeMaterialCount++,
    getTextureParameter: () => undefined,
    isShaderDefine: () => false,
  } as unknown as Material;
}

function createComponent() {
  return createRaymarchingEntity(engine).getRaymarching();
}

describe('RaymarchingRenderer materials and passes', () => {
  test('registers and removes component materials, rebuilding the frame each time', () => {
    const host = createHost();
    const renderer = new RaymarchingRenderer(engine, host);
    const component = createComponent();
    const material = createFakeMaterial();

    renderer.setComponentMaterial(component, material);
    expect(renderer.getComponentMaterial(component)).toBe(material);
    expect(renderer.getAllMaterials()).toEqual([material]);
    expect(host.requestExpressionRebuild).toHaveBeenCalledTimes(1);

    renderer.removeComponentMaterial(component);
    expect(renderer.getComponentMaterial(component)).toBeUndefined();
    expect(renderer.getAllMaterials()).toEqual([]);
    expect(host.requestExpressionRebuild).toHaveBeenCalledTimes(2);

    // Removing a component without a material changes nothing.
    renderer.removeComponentMaterial(component);
    expect(host.requestExpressionRebuild).toHaveBeenCalledTimes(2);
  });

  test('builds one pass per component material in component SID order, ignoring the legacy pass', () => {
    const renderer = new RaymarchingRenderer(engine, createHost());
    renderer.setupLegacyPass();
    const legacyMaterial = createFakeMaterial();
    renderer.setLegacyMaterial(legacyMaterial);
    const first = createComponent();
    createComponent(); // without a material: no pass
    const third = createComponent();
    const thirdMaterial = createFakeMaterial();
    const firstMaterial = createFakeMaterial();
    renderer.setComponentMaterial(third, thirdMaterial);
    renderer.setComponentMaterial(first, firstMaterial);

    const expression = renderer.buildExpression();

    expect(expression.renderPasses.map(renderPass => renderPass.material)).toEqual([firstMaterial, thirdMaterial]);
    // The passes are reused while their components keep a material.
    expect(renderer.buildExpression().renderPasses).toEqual(expression.renderPasses);
  });

  test('builds the legacy pass when no component material is assigned, and nothing without a material', () => {
    const renderer = new RaymarchingRenderer(engine, createHost());
    renderer.setupLegacyPass();
    expect(renderer.buildExpression().renderPasses).toEqual([]);

    const legacyMaterial = createFakeMaterial();
    renderer.setLegacyMaterial(legacyMaterial);
    const passes = renderer.buildExpression().renderPasses;
    expect(passes.map(renderPass => renderPass.material)).toEqual([legacyMaterial]);
    expect(renderer.getLegacyMaterial()).toBe(legacyMaterial);
  });

  test('drops the materials of deleted components when the expression is built', () => {
    const renderer = new RaymarchingRenderer(engine, createHost());
    const component = createComponent();
    renderer.setComponentMaterial(component, createFakeMaterial());

    engine.entityRepository.deleteEntity(component.entity.entityUID);
    renderer.buildExpression();

    expect(renderer.getAllMaterials()).toEqual([]);
  });

  test('keeps the component materials when the pipeline resources are reset', () => {
    const renderer = new RaymarchingRenderer(engine, createHost());
    const component = createComponent();
    const material = createFakeMaterial();
    renderer.setComponentMaterial(component, material);
    renderer.setupLegacyPass();
    renderer.setLegacyMaterial(createFakeMaterial());

    renderer.resetResources();
    // A resize creates a new legacy pass; the pipeline reassigns the legacy material afterwards.
    renderer.setupLegacyPass();

    expect(renderer.getComponentMaterial(component)).toBe(material);
    expect(renderer.getLegacyMaterial()).toBeUndefined();
    expect(renderer.buildExpression().renderPasses.map(renderPass => renderPass.material)).toEqual([material]);
  });
});

describe('RaymarchingRenderer AABB cache', () => {
  function stubWorldAabb(component: ReturnType<typeof createComponent>) {
    const aabb = new AABB();
    aabb.addPosition(Vector3.fromCopy3(-1, -2, -3));
    aabb.addPosition(Vector3.fromCopy3(1, 2, 3));
    return vi.spyOn(component, 'calcWorldAABB').mockReturnValue(aabb);
  }

  test('reuses the AABB until the AABB version or the world matrix changes', () => {
    const renderer = new RaymarchingRenderer(engine, createHost());
    const component = createComponent();
    const calcWorldAABB = stubWorldAabb(component);
    // The world matrix is updated by the engine's logic stage, so the test drives it directly.
    const sceneGraph = { matrixInner: Matrix44.identity(), setWorldAABBDirtyParentRecursively: () => {} };
    vi.spyOn(component.entity, 'tryToGetSceneGraph').mockReturnValue(
      sceneGraph as unknown as ReturnType<typeof component.entity.tryToGetSceneGraph>
    );

    const aabb = renderer._getCachedAabb(component);
    expect(aabb?.min.toString()).toBe(Vector3.fromCopy3(-1, -2, -3).toString());
    expect(aabb?.max.toString()).toBe(Vector3.fromCopy3(1, 2, 3).toString());
    expect(renderer._getCachedAabb(component)).toBe(aabb);
    expect(calcWorldAABB).toHaveBeenCalledTimes(1);

    component.invalidateAABB();
    renderer._getCachedAabb(component);
    expect(calcWorldAABB).toHaveBeenCalledTimes(2);

    sceneGraph.matrixInner = Matrix44.fromCopy16RowMajor(1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    renderer._getCachedAabb(component);
    expect(calcWorldAABB).toHaveBeenCalledTimes(3);
    renderer._getCachedAabb(component);
    expect(calcWorldAABB).toHaveBeenCalledTimes(3);
  });

  test('is cleared when the pipeline resources are reset', () => {
    const renderer = new RaymarchingRenderer(engine, createHost());
    const component = createComponent();
    const calcWorldAABB = stubWorldAabb(component);

    renderer._getCachedAabb(component);
    renderer.resetResources();
    renderer._getCachedAabb(component);

    expect(calcWorldAABB).toHaveBeenCalledTimes(2);
  });

  test('returns null for an unbounded SDF', () => {
    const renderer = new RaymarchingRenderer(engine, createHost());
    const component = createComponent();
    vi.spyOn(component, 'calcWorldAABB').mockReturnValue(null);

    expect(renderer._getCachedAabb(component)).toBeNull();
  });
});

describe('RaymarchingRenderer scissor rectangle', () => {
  /** An engine whose current camera projects with the given view projection matrix. */
  function createRenderer(viewProjectionMatrix: IMatrix44, width = 100, height = 100) {
    const stubEngine = {
      engineUid: -1,
      componentRepository: { getComponent: () => ({ viewProjectionMatrix }) },
    } as unknown as Engine;
    return new RaymarchingRenderer(stubEngine, createHost(width, height));
  }

  function aabb(min: [number, number, number], max: [number, number, number]): RaymarchingAabb {
    return { min: Vector3.fromCopyArray3(min), max: Vector3.fromCopyArray3(max) };
  }

  test('covers the projected AABB with a 2 pixel margin', () => {
    // With the identity matrix, NDC x/y in [-0.5, 0.5] maps to pixels [25, 75].
    const renderer = createRenderer(Matrix44.identity());
    expect(renderer._calcScissorRect(aabb([-0.5, -0.5, 0], [0.5, 0.5, 0]))).toEqual({
      x: 23,
      y: 23,
      width: 54,
      height: 54,
    });
  });

  test('flips y from NDC to pixels', () => {
    const renderer = createRenderer(Matrix44.identity());
    // NDC y in [0.5, 1] is the top quarter of the screen (pixel y in [0, 25]).
    expect(renderer._calcScissorRect(aabb([-0.5, 0.5, 0], [0.5, 1, 0]))).toEqual({
      x: 23,
      y: 0,
      width: 54,
      height: 27,
    });
  });

  test('renders the whole target when the AABB covers it', () => {
    const renderer = createRenderer(Matrix44.identity());
    expect(renderer._calcScissorRect(aabb([-2, -2, 0], [2, 2, 0]))).toBeUndefined();
  });

  test('keeps one pixel when the AABB is off-screen', () => {
    const renderer = createRenderer(Matrix44.identity());
    expect(renderer._calcScissorRect(aabb([5, 5, 0], [6, 6, 0]))).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });

  test('renders the whole target when a corner is behind the camera', () => {
    // w = -1 for every corner
    const behind = Matrix44.fromCopy16RowMajor(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1);
    const renderer = createRenderer(behind);
    expect(renderer._calcScissorRect(aabb([-0.5, -0.5, 0], [0.5, 0.5, 0]))).toBeUndefined();
  });

  test('renders the whole target for unbounded SDFs and empty targets', () => {
    expect(createRenderer(Matrix44.identity())._calcScissorRect(null)).toBeUndefined();
    expect(createRenderer(Matrix44.identity(), 0, 100)._calcScissorRect(aabb([0, 0, 0], [0.1, 0.1, 0]))).toBe(
      undefined
    );
  });
});
