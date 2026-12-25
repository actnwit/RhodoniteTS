import { afterEach, describe, expect, test, vi } from 'vitest';
import { PrimitiveMode } from '../../definitions/PrimitiveMode';
import { Primitive } from '../../geometry/Primitive';
import {
  PrimitiveSortKey_BitOffset_RenderQueue,
  PrimitiveSortKey_BitOffset_TranslucencyType,
} from '../../geometry/types/GeometryTypes';
import type { Material } from '../../materials/core/Material';
import { MaterialRenderState } from '../../materials/core/MaterialRenderState';
import { SceneGraphComponent } from '../SceneGraph/SceneGraphComponent';
import { MeshRendererComponent } from './MeshRendererComponent';

/** The stencil state of a material that does not use the stencil. */
const DEFAULT_STENCIL = new MaterialRenderState({ _onRenderStateChanged() {} }).stencil;

/** The sort key of a blended primitive that does not write depth, in render queue 0. */
const BLEND_SORT_KEY = 3 << PrimitiveSortKey_BitOffset_TranslucencyType;

type Scratch = {
  primitives: unknown[];
  stamp: Uint32Array;
  stampTick: number;
};

const helpers = MeshRendererComponent as any;

function createScratch(stampLength = 4): Scratch {
  return { primitives: [], stamp: new Uint32Array(stampLength), stampTick: 0 };
}

function createPrimitive(primitiveUid: number) {
  return { primitiveUid };
}

function collectUids(primitives: unknown[]) {
  return (primitives as { primitiveUid: number }[]).map(primitive => primitive.primitiveUid);
}

describe('MeshRendererComponent.__removeDuplicatedPrimitives', () => {
  test('removes duplicates while keeping the first occurrence order', () => {
    const scratch = createScratch();
    const primitives = [3, 1, 3, 2, 1, 5].map(createPrimitive);

    helpers.__removeDuplicatedPrimitives(primitives, scratch);

    expect(collectUids(primitives)).toEqual([3, 1, 2, 5]);
    expect(primitives.length).toBe(4);
  });

  test('keeps the working buffers reusable across calls', () => {
    const scratch = createScratch();

    const first = [1, 1, 2].map(createPrimitive);
    helpers.__removeDuplicatedPrimitives(first, scratch);
    expect(collectUids(first)).toEqual([1, 2]);

    const second = [4, 2, 4, 1].map(createPrimitive);
    helpers.__removeDuplicatedPrimitives(second, scratch);
    expect(collectUids(second)).toEqual([4, 2, 1]);

    const third = [1, 2, 3].map(createPrimitive);
    helpers.__removeDuplicatedPrimitives(third, scratch);
    expect(collectUids(third)).toEqual([1, 2, 3]);
  });

  test('grows the stamp array when a primitive UID is out of range', () => {
    const scratch = createScratch(2);
    const primitives = [10, 2, 10, 0].map(createPrimitive);

    helpers.__removeDuplicatedPrimitives(primitives, scratch);

    expect(collectUids(primitives)).toEqual([10, 2, 0]);
    expect(scratch.stamp.length).toBeGreaterThanOrEqual(11);
  });

  test('keeps primitives without a valid UID', () => {
    const scratch = createScratch();
    const primitives = [createPrimitive(-1), createPrimitive(2), createPrimitive(-1)];

    helpers.__removeDuplicatedPrimitives(primitives, scratch);

    expect(collectUids(primitives)).toEqual([-1, 2, -1]);
  });

  test('does nothing for empty and single element lists', () => {
    const scratch = createScratch();

    const empty: unknown[] = [];
    helpers.__removeDuplicatedPrimitives(empty, scratch);
    expect(empty.length).toBe(0);

    const single = [createPrimitive(7)];
    helpers.__removeDuplicatedPrimitives(single, scratch);
    expect(collectUids(single)).toEqual([7]);
  });
});

describe('MeshRendererComponent.__createPrimitiveUids', () => {
  test('maps primitive UIDs and appends the -1 sentinel', () => {
    const primitiveUids = helpers.__createPrimitiveUids([7, 3, 5].map(createPrimitive));

    expect(primitiveUids).toEqual([7, 3, 5, -1]);
  });

  test('appends only the sentinel for an empty list', () => {
    expect(helpers.__createPrimitiveUids([])).toEqual([-1]);
  });
});

describe('MeshRendererComponent.__reorderOpaqueForMultiDraw', () => {
  /** An opaque primitive without a multi-draw group, keyed by its material UID. */
  function keyedPrimitive(
    primitiveUid: number,
    materialUID: number,
    depthCompare = 'less',
    depthWrite = true,
    colorWriteMask = [true, true, true, true]
  ) {
    return {
      primitiveUid,
      _multiDrawGroup: null,
      material: { materialUID, renderState: { depthCompare, depthWrite, stencil: DEFAULT_STENCIL, colorWriteMask } },
    };
  }

  function reorder(primitives: ReturnType<typeof keyedPrimitive>[]) {
    const scratch = { keyedPrimitives: [] };
    const renderPass = { getAppropriateMaterial: (primitive: ReturnType<typeof keyedPrimitive>) => primitive.material };
    helpers.__reorderOpaqueForMultiDraw(primitives, primitives.length, scratch, renderPass);
    return collectUids(primitives);
  }

  test('groups the draws by material, keeping their order within a material', () => {
    // A group without multi-draw is keyed by -(materialUID + 1), so material 2 comes first.
    expect(reorder([keyedPrimitive(1, 1), keyedPrimitive(2, 2), keyedPrimitive(3, 1), keyedPrimitive(4, 2)])).toEqual([
      2, 4, 1, 3,
    ]);
  });

  test('keeps the place of draws whose depth state depends on the order', () => {
    // 4 draws with 'always' and 8 writes no depth: the draws before, between and after them are grouped separately.
    expect(
      reorder([
        keyedPrimitive(1, 1),
        keyedPrimitive(2, 2),
        keyedPrimitive(3, 1),
        keyedPrimitive(4, 1, 'always'),
        keyedPrimitive(5, 2),
        keyedPrimitive(6, 1),
        keyedPrimitive(7, 2),
        keyedPrimitive(8, 2, 'less', false),
        keyedPrimitive(9, 1),
        keyedPrimitive(10, 2),
        keyedPrimitive(11, 1),
      ])
    ).toEqual([2, 1, 3, 4, 5, 7, 6, 8, 10, 9, 11]);
  });

  test('keeps the place of draws that do not write every color channel among draws with other masks', () => {
    // 4 writes red only: drawn after a farther draw it keeps the green and blue of that draw, drawn before it does not.
    const redOnly = [true, false, false, false];
    expect(
      reorder([
        keyedPrimitive(1, 1),
        keyedPrimitive(2, 2),
        keyedPrimitive(3, 1),
        keyedPrimitive(4, 3, 'less', true, redOnly),
        keyedPrimitive(5, 2),
        keyedPrimitive(6, 1),
        keyedPrimitive(7, 2),
      ])
    ).toEqual([2, 1, 3, 4, 5, 7, 6]);
  });

  test('reorders draws that all write the same channels', () => {
    // The moments of a point light shadow map: every draw writes red and green only.
    const redGreen = [true, true, false, false];
    expect(
      reorder([
        keyedPrimitive(1, 1, 'less', true, redGreen),
        keyedPrimitive(2, 2, 'less', true, [...redGreen]),
        keyedPrimitive(3, 1, 'less', true, redGreen),
        keyedPrimitive(4, 2, 'less', true, redGreen),
      ])
    ).toEqual([2, 4, 1, 3]);
  });
});

describe('MeshRendererComponent.sort_$render cache', () => {
  test('sorts again when the depth order dependence of a material or a material override changes', () => {
    const engine = {
      webglResourceRepository: null,
      materialRepository: { _drawOrderVersion: 3 },
      config: { isGpuCullingEnabled: false, isComputeSkinningEnabled: false, isMultiDrawEnabled: false },
      engineState: { currentRenderBackend: undefined },
    } as any;
    const cachedUids = [-1];
    const renderPass = {
      cameraComponent: { updateFrustum: () => {}, frustum: { culling: () => true } },
      isVrRendering: false,
      _optimizedMeshComponents: [],
      _lastTransformComponentsUpdateCount: 0,
      _lastCameraControllerComponentsUpdateCount: 0,
      _lastSceneGraphComponentsUpdateCount: 0,
      _lastMultiDrawGroupVersion: 0,
      _drawStateVersion: 0,
      _lastPrimitiveUids: cachedUids,
      isBufferLessRenderingMode: () => false,
    } as any;
    // The state of a previous sort with depth order version 3.
    const scratch = helpers.__getSortScratch(renderPass);
    scratch.isGpuCullingActive = false;
    scratch.isComputeSkinningEnabled = false;
    scratch.drawOrderVersion = 3;
    scratch.drawStateVersion = 0;

    expect(MeshRendererComponent.sort_$render(engine, renderPass)).toBe(cachedUids);

    engine.materialRepository._drawOrderVersion = 4;
    const sorted = MeshRendererComponent.sort_$render(engine, renderPass);
    expect(sorted).not.toBe(cachedUids);
    expect(scratch.drawOrderVersion).toBe(4);
    expect(MeshRendererComponent.sort_$render(engine, renderPass)).toBe(sorted);

    // A changed material override of the pass sorts again too, and counts as a changed result even with the same
    // primitives, so that the WebGPU render bundles recorded with the previous materials are recorded again.
    renderPass._drawStateVersion = 1;
    renderPass._isOpaquePartChanged = false;
    renderPass._isBlendPartChanged = false;
    const sortedAfterOverride = MeshRendererComponent.sort_$render(engine, renderPass);
    expect(sortedAfterOverride).not.toBe(sorted);
    expect(sortedAfterOverride).toEqual(sorted);
    expect(renderPass._isOpaquePartChanged).toBe(true);
    expect(renderPass._isBlendPartChanged).toBe(true);
    expect(MeshRendererComponent.sort_$render(engine, renderPass)).toBe(sortedAfterOverride);
  });
});

describe('MeshRendererComponent.__comparePrimitives', () => {
  test('sorts blended primitives by sortkey and falls back to view depth', () => {
    const near = BLEND_SORT_KEY | (1 << PrimitiveSortKey_BitOffset_RenderQueue);
    const primitives = [
      { primitiveUid: 0, _sortkey: near, _viewDepth: 5 },
      { primitiveUid: 1, _sortkey: BLEND_SORT_KEY, _viewDepth: 9 },
      { primitiveUid: 2, _sortkey: near, _viewDepth: 1 },
      { primitiveUid: 3, _sortkey: near, _viewDepth: 8 },
    ];

    primitives.sort(helpers.__comparePrimitives);

    expect(collectUids(primitives)).toEqual([1, 2, 0, 3]);
  });

  test('keeps the order of opaque primitives with the same sortkey whatever their view depth', () => {
    const primitives = [
      { primitiveUid: 0, _sortkey: 2, _viewDepth: 5 },
      { primitiveUid: 1, _sortkey: 1, _viewDepth: 9 },
      { primitiveUid: 2, _sortkey: 2, _viewDepth: 1 },
    ];

    primitives.sort(helpers.__comparePrimitives);

    expect(collectUids(primitives)).toEqual([1, 0, 2]);
  });
});

describe('MeshRendererComponent.sort_$render changes', () => {
  function setUp() {
    let sceneGraphUpdateCount = 0;
    vi.spyOn(SceneGraphComponent, 'getUpdateCount').mockImplementation(() => sceneGraphUpdateCount);
    const engine = {
      webglResourceRepository: null,
      materialRepository: {
        _drawOrderVersion: 0,
        _incrementDrawOrderVersion() {
          this._drawOrderVersion++;
        },
      },
      config: { isGpuCullingEnabled: false, isComputeSkinningEnabled: false, isMultiDrawEnabled: false },
      engineState: { currentRenderBackend: undefined },
    } as any;
    const renderPass = {
      cameraComponent: { updateFrustum: () => {}, frustum: { culling: () => true } },
      isVrRendering: false,
      _optimizedMeshComponents: [] as unknown[],
      _drawStateVersion: 0,
      _lastOpaqueIndex: -1,
      _lastTranslucentIndex: -1,
      _lastBlendWithZWriteIndex: -1,
      _lastBlendWithoutZWriteIndex: -1,
      _lastPrimitiveUids: [],
      isBufferLessRenderingMode: () => false,
    } as any;
    /** A mesh with one opaque and one blended primitive, which moves to the given view depth. */
    const createMeshComponent = (entityUID: number) => {
      const primitives = [
        { primitiveUid: entityUID * 10, _sortkey: 0, _viewDepth: 0 },
        { primitiveUid: entityUID * 10 + 1, _sortkey: BLEND_SORT_KEY, _viewDepth: 0 },
      ];
      const entity = {
        getSceneGraph: () => ({ isVisible: true }),
        getTagValue: () => undefined,
        tryToGetSkeletal: () => undefined,
      };
      const component = {
        _isAlive: true,
        entityUID,
        entity,
        mesh: { primitives, meshEntitiesInner: [entity] },
        viewDepth: 0,
        calcViewDepth: () => component.viewDepth,
      };
      return component;
    };
    const sort = (isSceneStatic = false) => {
      sceneGraphUpdateCount += isSceneStatic ? 0 : 1;
      renderPass._isOpaquePartChanged = false;
      renderPass._isBlendPartChanged = false;
      const uids = MeshRendererComponent.sort_$render(engine, renderPass);
      return { uids, opaque: renderPass._isOpaquePartChanged, blend: renderPass._isBlendPartChanged };
    };
    return { engine, renderPass, createMeshComponent, sort };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('reports only the blend part when meshes with opaque and blended primitives pass each other', () => {
    const { renderPass, createMeshComponent, sort } = setUp();
    const a = createMeshComponent(1);
    const b = createMeshComponent(2);
    a.viewDepth = -5;
    b.viewDepth = -3;
    renderPass._optimizedMeshComponents = [a, b];

    expect(sort()).toEqual({ uids: [10, 20, 11, 21, -1], opaque: true, blend: true });
    expect(sort()).toEqual({ uids: [10, 20, 11, 21, -1], opaque: false, blend: false });

    a.viewDepth = -2;
    expect(sort()).toEqual({ uids: [10, 20, 21, 11, -1], opaque: false, blend: true });
  });

  test('reports only the opaque part when an opaque primitive is added before the blended ones', () => {
    const { renderPass, createMeshComponent, sort } = setUp();
    const a = createMeshComponent(1);
    const opaqueOnly = createMeshComponent(2);
    opaqueOnly.mesh.primitives.length = 1;
    renderPass._optimizedMeshComponents = [a];
    sort();

    renderPass._optimizedMeshComponents = [a, opaqueOnly];
    expect(sort()).toEqual({ uids: [10, 20, 11, -1], opaque: true, blend: false });
  });

  test('sorts the primitives of a static scene again when a material or a render queue is replaced', () => {
    const { engine, renderPass, createMeshComponent, sort } = setUp();
    const createMaterial = (materialUID: number, isBlend: boolean) =>
      ({
        materialUID,
        isBlend: () => isBlend,
        isTranslucentOpaque: () => false,
        renderState: { depthWriteWhenBlend: false },
        _addBelongPrimitive: () => {},
      }) as unknown as Material;
    const createPrimitive = (primitiveUid: number, material: Material) => {
      const primitive = Object.create(Primitive.prototype);
      Object.assign(primitive, {
        __primitiveUid: primitiveUid,
        __engine: engine,
        __mode: PrimitiveMode.Triangles,
        _sortkey: 0,
        _viewDepth: 0,
      });
      primitive.material = material;
      return primitive as Primitive;
    };
    const component = createMeshComponent(1);
    const [a, b, c] = [
      createPrimitive(1, createMaterial(1, false)),
      createPrimitive(2, createMaterial(2, true)),
      createPrimitive(3, createMaterial(3, true)),
    ];
    component.mesh.primitives = [a, b, c] as any;
    renderPass._optimizedMeshComponents = [component];
    expect(sort().uids).toEqual([1, 2, 3, -1]);
    expect(renderPass._lastOpaqueIndex).toBe(0);
    expect(sort(true)).toEqual({ uids: [1, 2, 3, -1], opaque: false, blend: false });

    // From blended to opaque: drawn with the opaque primitives, which write depth.
    c.material = createMaterial(4, false);
    expect(sort(true)).toEqual({ uids: [1, 3, 2, -1], opaque: true, blend: true });
    expect(renderPass._lastOpaqueIndex).toBe(1);
    expect(renderPass._lastTranslucentIndex).toBe(1);

    a.setRenderQueue(1);
    expect(sort(true)).toEqual({ uids: [3, 1, 2, -1], opaque: true, blend: false });
    expect(sort(true)).toEqual({ uids: [3, 1, 2, -1], opaque: false, blend: false });
  });
});

describe('MeshRendererComponent.__cullSiblingInstances', () => {
  function createSibling(entityUID: number) {
    return { entityUID, getSceneGraph: () => ({ isVisible: true }), getTagValue: () => undefined, getMesh: () => ({}) };
  }

  function createCullingScratch() {
    return {
      culledEntityStamp: new Uint32Array(8),
      handledEntityStamp: new Uint32Array(8),
      meshCullTick: new WeakMap(),
      culledEntityCount: 0,
    };
  }

  function setUp(isGpuCullable: boolean) {
    const siblings = [createSibling(1), createSibling(2), createSibling(3)];
    const mesh = { meshEntitiesInner: siblings, _isGpuCullable: isGpuCullable };
    const meshComponent = { _isAlive: true, mesh };
    let cullingCalls = 0;
    // A frustum that culls everything it is asked about.
    const frustum = {
      culling: () => {
        cullingCalls++;
        return false;
      },
    };
    const scratch = createCullingScratch();
    // The registered entity (1) was handled by the main culling loop.
    scratch.handledEntityStamp[1] = 1;
    return { meshComponent, frustum, scratch, getCullingCalls: () => cullingCalls };
  }

  test('culls the siblings that are not registered in the render pass on the CPU', () => {
    const { meshComponent, frustum, scratch, getCullingCalls } = setUp(true);

    helpers.__cullSiblingInstances([meshComponent], frustum, scratch, 1, false);

    expect(getCullingCalls()).toBe(2);
    expect(scratch.culledEntityStamp[2]).toBe(1);
    expect(scratch.culledEntityStamp[3]).toBe(1);
    expect(scratch.culledEntityCount).toBe(2);
  });

  test('skips the meshes culled on the GPU', () => {
    const { meshComponent, frustum, scratch, getCullingCalls } = setUp(true);

    helpers.__cullSiblingInstances([meshComponent], frustum, scratch, 1, true);

    expect(getCullingCalls()).toBe(0);
    expect(scratch.culledEntityCount).toBe(0);
  });

  test('keeps culling the siblings of meshes that are not GPU cullable', () => {
    const { meshComponent, frustum, scratch, getCullingCalls } = setUp(false);

    helpers.__cullSiblingInstances([meshComponent], frustum, scratch, 1, true);

    expect(getCullingCalls()).toBe(2);
    expect(scratch.culledEntityCount).toBe(2);
  });
});

describe('MeshRendererComponent.__appendPrimitivesOfCulledInstancedMeshes', () => {
  function setUp(culledEntityUIDs: number[]) {
    const primitives = [createPrimitive(10), createPrimitive(11)];
    const instances = [1, 2, 3].map(entityUID => ({ entityUID }));
    const mesh = { meshEntitiesInner: instances, primitives };
    const meshComponent = { _isAlive: true, mesh, entityUID: 1 };
    const scratch = {
      culledEntityStamp: new Uint32Array(8),
      culledInstancedMeshComponents: [meshComponent],
      meshAppendTick: new WeakMap(),
    };
    for (const entityUID of culledEntityUIDs) {
      scratch.culledEntityStamp[entityUID] = 1;
    }
    return { mesh, scratch };
  }

  test('draws the mesh when an instance other than the culled registered one is visible', () => {
    const { scratch } = setUp([1, 3]);
    const outPrimitives: unknown[] = [];

    helpers.__appendPrimitivesOfCulledInstancedMeshes(undefined, outPrimitives, scratch, 1);

    expect(collectUids(outPrimitives)).toEqual([10, 11]);
    expect(scratch.culledInstancedMeshComponents.length).toBe(0);
  });

  test('drops the mesh when every instance is culled', () => {
    const { scratch } = setUp([1, 2, 3]);
    const outPrimitives: unknown[] = [];

    helpers.__appendPrimitivesOfCulledInstancedMeshes(undefined, outPrimitives, scratch, 1);

    expect(outPrimitives.length).toBe(0);
  });

  test('does not append a mesh whose primitives were already appended by a visible registered instance', () => {
    const { mesh, scratch } = setUp([1]);
    scratch.meshAppendTick.set(mesh, 1);
    const outPrimitives: unknown[] = [];

    helpers.__appendPrimitivesOfCulledInstancedMeshes(undefined, outPrimitives, scratch, 1);

    expect(outPrimitives.length).toBe(0);
  });
});

describe('MeshRendererComponent.__cullingWithViewFrustum', () => {
  function createCullingScratch() {
    return {
      cullTick: 0,
      culledEntityStamp: new Uint32Array(8),
      handledEntityStamp: new Uint32Array(8),
      meshCullTick: new WeakMap(),
      meshAppendTick: new WeakMap(),
      culledEntityCount: 0,
      culledInstancedMeshComponents: [],
      cullingId: 0,
    };
  }

  test('skips a dead mesh component whose entity was removed from the repository', () => {
    // A render pass keeps its mesh components until it is rebuilt. Deleting a gizmo entity leaves
    // its destroyed MeshComponent in the pass for a moment, with no entity to look up.
    const scratch = createCullingScratch();
    const deadComponent = { _isAlive: false, entity: undefined, entityUID: 0, mesh: undefined };

    expect(() => helpers.__cullingWithViewFrustum(null, [deadComponent], [], scratch, false)).not.toThrow();
  });
});
