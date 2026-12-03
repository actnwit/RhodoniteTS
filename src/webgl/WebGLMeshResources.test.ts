import { afterEach, describe, expect, test, vi } from 'vitest';
import { ProcessApproach } from '../foundation/definitions/ProcessApproach';
import { Mesh } from '../foundation/geometry/Mesh';
import type { Primitive } from '../foundation/geometry/Primitive';
import type { IMeshEntity } from '../foundation/helpers/EntityHelper';
import { CGAPIResourceRepository } from '../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../foundation/system/Engine';
import { ModuleManager } from '../foundation/system/ModuleManager';
import { WebGLMeshResources } from './WebGLMeshResources';

const INVALID = CGAPIResourceRepository.InvalidCGAPIResourceUid;
const INVALID_ID = 0xffff_ffff;
const VARIATION_VBO = 50;

/** An entity whose scene graph SID is `sid`, with an optional skeletal component. */
function createEntity(sid: number, skeletalSid?: number): IMeshEntity {
  return {
    getSceneGraph: () => ({ componentSID: sid }),
    tryToGetSkeletal: () => (skeletalSid != null ? { componentSID: skeletalSid } : undefined),
    tryToGetBlendShape: () => undefined,
  } as unknown as IMeshEntity;
}

/**
 * An engine whose WebGL repository records the calls. `multiDraw` enables the instance SID texture mode.
 */
function createEngine({ multiDraw = false } = {}) {
  let nextSlot = 100;
  let nextVao = 1;
  const groupVaos = new Set<number>();
  const table = {
    isSupported: true,
    allocate: vi.fn((count: number) => {
      const base = nextSlot;
      nextSlot += count;
      return base;
    }),
    free: vi.fn(),
    writeIdentityRemap: vi.fn(),
    setRecord: vi.fn(),
    setRemap: vi.fn(),
  };
  const multiDrawRepository = { markDirtyForMesh: vi.fn(), hasVaoHandle: (handle: number) => groupVaos.has(handle) };
  const repository = {
    currentWebGLContextWrapper: { webgl2ExtMD: multiDraw ? {} : undefined },
    instanceSidTable: table,
    getMultiDrawRepository: () => multiDrawRepository,
    updateVertexBufferWithTypedArray: vi.fn(),
    createVertexArray: vi.fn(() => nextVao++),
    deleteVertexArray: vi.fn(),
    setVertexDataToPipeline: vi.fn(),
  };
  const engine = {
    config: { isMultiDrawEnabled: true },
    engineState: { currentProcessApproach: ProcessApproach.WebGL2 },
    webglResourceRepository: repository,
  } as unknown as Engine;
  return { engine, repository, table, multiDrawRepository, groupVaos };
}

/** A mesh with three instances (scene graph SIDs 10, 20, 30; entity UIDs 5, 6, 7). */
function createMesh(primitives: Primitive[] = []) {
  const entityInfo = new Uint32Array([10, 1, 2, 0, 20, 1, 2, 0, 30, 1, 2, 0]);
  return {
    meshEntitiesInner: [createEntity(10), createEntity(20, 3), createEntity(30)],
    _variationEntityInfo: entityInfo,
    _variationEntityUIDs: new Int32Array([5, 6, 7]),
    _variationVBOUid: VARIATION_VBO,
    primitives,
  } as unknown as Mesh & { meshEntitiesInner: IMeshEntity[] };
}

/** A stamp array in which the given entity UIDs were culled at `tick`. */
function culled(tick: number, ...entityUIDs: number[]) {
  const stamp = new Uint32Array(8);
  for (const entityUID of entityUIDs) {
    stamp[entityUID] = tick;
  }
  return stamp;
}

describe('WebGLMeshResources variation VBO packing', () => {
  function setup() {
    const env = createEngine();
    const mesh = createMesh();
    const resources = new WebGLMeshResources(env.engine, mesh);
    resources.onVariationDataUpdated(mesh._variationEntityInfo, 3);
    return { ...env, mesh, resources };
  }

  test('packs the visible instances to the front and uploads only when the content changes', () => {
    const { resources, repository } = setup();

    // Nothing culled: the content equals what was uploaded with the variation data.
    expect(resources.packVisibleInstancesToVariationVBO(undefined, 0)).toBe(3);
    expect(repository.updateVertexBufferWithTypedArray).not.toHaveBeenCalled();

    // Entity 6 culled: the instances of entities 5 and 7 move to the front.
    const stamp = culled(1, 6);
    expect(resources.packVisibleInstancesToVariationVBO(stamp, 1)).toBe(2);
    expect(repository.updateVertexBufferWithTypedArray).toHaveBeenCalledTimes(1);
    const [vbo, data] = repository.updateVertexBufferWithTypedArray.mock.calls[0];
    expect(vbo).toBe(VARIATION_VBO);
    expect(Array.from(data as Uint32Array)).toEqual([10, 1, 2, 0, 30, 1, 2, 0]);

    // The same culling result is packed once for all the primitives: the next primitive of the mesh reuses the
    // packing, even if the stamps were written again in the meantime.
    stamp[5] = 1;
    expect(resources.packVisibleInstancesToVariationVBO(stamp, 1)).toBe(2);
    stamp[5] = 0;
    expect(repository.updateVertexBufferWithTypedArray).toHaveBeenCalledTimes(1);

    // A later culling that culled nothing brings the third instance back.
    expect(resources.packVisibleInstancesToVariationVBO(stamp, 2)).toBe(3);
    expect(repository.updateVertexBufferWithTypedArray).toHaveBeenCalledTimes(2);
    expect(Array.from(repository.updateVertexBufferWithTypedArray.mock.calls[1][1] as Uint32Array)).toEqual([
      10, 1, 2, 0, 20, 1, 2, 0, 30, 1, 2, 0,
    ]);
  });

  test('draws every instance while the variation VBO is missing', () => {
    const { resources, repository } = setup();
    resources.onVariationVBODeleted();

    expect(resources.packVisibleInstancesToVariationVBO(culled(1, 6), 1)).toBe(3);
    expect(repository.updateVertexBufferWithTypedArray).not.toHaveBeenCalled();
  });
});

describe('WebGLMeshResources instance SID slots (multi-draw)', () => {
  test('is active only with multi-draw enabled and supported', () => {
    const mesh = createMesh();
    expect(new WebGLMeshResources(createEngine({ multiDraw: true }).engine, mesh).isInstanceSidTextureMode()).toBe(
      true
    );
    expect(new WebGLMeshResources(createEngine().engine, mesh).isInstanceSidTextureMode()).toBe(false);

    const disabled = createEngine({ multiDraw: true });
    disabled.engine.config.isMultiDrawEnabled = false;
    expect(new WebGLMeshResources(disabled.engine, mesh).isInstanceSidTextureMode()).toBe(false);

    const unsupported = createEngine({ multiDraw: true });
    unsupported.table.isSupported = false;
    expect(new WebGLMeshResources(unsupported.engine, mesh).isInstanceSidTextureMode()).toBe(false);
  });

  test('marks the multi-draw groups dirty only in multi-draw mode', () => {
    const multiDraw = createEngine({ multiDraw: true });
    new WebGLMeshResources(multiDraw.engine, createMesh()).markMultiDrawDirty();
    expect(multiDraw.multiDrawRepository.markDirtyForMesh).toHaveBeenCalledTimes(1);

    const legacy = createEngine();
    new WebGLMeshResources(legacy.engine, createMesh()).markMultiDrawDirty();
    expect(legacy.multiDrawRepository.markDirtyForMesh).not.toHaveBeenCalled();
  });

  test('allocates the slots once per instance count and refreshes the records every time', () => {
    const { engine, table } = createEngine({ multiDraw: true });
    const mesh = createMesh();
    const resources = new WebGLMeshResources(engine, mesh);

    expect(resources.ensureInstanceSidBase()).toBe(100);
    expect(table.allocate).toHaveBeenCalledWith(3);
    expect(table.writeIdentityRemap).toHaveBeenCalledWith(100, 3);
    expect(table.setRecord.mock.calls).toEqual([
      [100, 10, INVALID_ID, INVALID_ID],
      [101, 20, 3, INVALID_ID],
      [102, 30, INVALID_ID, INVALID_ID],
    ]);

    expect(resources.ensureInstanceSidBase()).toBe(100);
    expect(table.allocate).toHaveBeenCalledTimes(1);
    expect(table.setRecord).toHaveBeenCalledTimes(6);

    // A fourth instance needs a new contiguous range.
    mesh.meshEntitiesInner.push(createEntity(40));
    expect(resources.ensureInstanceSidBase()).toBe(103);
    expect(table.free).toHaveBeenCalledWith(100, 3);
    expect(resources.instanceSidBase).toBe(103);
  });

  test('packs the visible instances into the remap table', () => {
    const { engine, table } = createEngine({ multiDraw: true });
    const resources = new WebGLMeshResources(engine, createMesh());
    resources.onVariationDataUpdated(undefined, 3);

    expect(resources.packVisibleInstancesToVariationVBO(culled(1, 6), 1)).toBe(2);
    // The slots are allocated on first use; the visible instances 0 and 2 go to the first two remap entries.
    expect(table.setRemap.mock.calls).toEqual([
      [100, 0],
      [101, 2],
    ]);
  });

  test('frees the slots only when no entity uses the mesh', () => {
    const { engine, table } = createEngine({ multiDraw: true });
    const mesh = createMesh();
    const resources = new WebGLMeshResources(engine, mesh);
    resources.ensureInstanceSidBase();

    resources.freeUnusedInstanceSidSlots();
    expect(table.free).not.toHaveBeenCalled();

    mesh.meshEntitiesInner.length = 0;
    resources.freeUnusedInstanceSidSlots();
    expect(table.free).toHaveBeenCalledWith(100, 3);
    expect(resources.instanceSidBase).toBe(-1);
  });
});

describe('WebGLMeshResources VAOs', () => {
  function createPrimitive(groupVao?: number) {
    return {
      _multiDrawGroup: groupVao != null ? { vertexHandles: { vaoHandle: groupVao } } : undefined,
      vertexHandles: { vaoHandle: INVALID },
    } as unknown as Primitive;
  }

  test('creates a VAO per primitive, shares the group VAO, and never deletes it', () => {
    const { engine, repository, groupVaos } = createEngine();
    groupVaos.add(900);
    const primitives = [createPrimitive(), createPrimitive(900), createPrimitive()];
    const resources = new WebGLMeshResources(engine, createMesh(primitives));

    resources.updateVAO();
    expect([0, 1, 2].map(i => resources.getVaoUid(i))).toEqual([1, 900, 2]);
    expect(repository.setVertexDataToPipeline).toHaveBeenCalledTimes(2);
    expect(repository.setVertexDataToPipeline.mock.calls[0][2]).toBe(VARIATION_VBO);

    // Removing the last primitive deletes its VAO.
    primitives.pop();
    resources.updateVAO();
    expect(repository.deleteVertexArray.mock.calls).toEqual([[2]]);
    expect(resources.getVaoUid(2)).toBe(INVALID);

    resources.deleteVAO();
    // The group VAO is never deleted. The slot that updateVAO cleared keeps -1, which the `vaoUid &&` check lets
    // through; the repository looks up no VAO for it, and gl.deleteVertexArray(null) does nothing.
    expect(repository.deleteVertexArray.mock.calls).toEqual([[2], [1], [INVALID]]);
    expect([0, 1].map(i => resources.getVaoUid(i))).toEqual([INVALID, INVALID]);
  });

  test('forgets the group VAOs before the multi-draw group is released', () => {
    const { engine, groupVaos } = createEngine();
    groupVaos.add(900);
    const resources = new WebGLMeshResources(engine, createMesh([createPrimitive(), createPrimitive(900)]));
    resources.updateVAO();

    resources.clearMultiDrawVaoUids();

    expect(resources.getVaoUid(0)).toBe(1);
    expect(resources.getVaoUid(1)).toBe(INVALID);
  });
});

describe('Mesh WebGL resources', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Makes the Mesh create a fake WebGLMeshResources that records the calls. */
  function stubWebGLModule() {
    const created: Record<string, ReturnType<typeof vi.fn> | boolean>[] = [];
    class FakeResources {
      isSidMode = false;
      isInstanceSidTextureMode = vi.fn(() => this.isSidMode);
      markMultiDrawDirty = vi.fn();
      onVariationDataUpdated = vi.fn();
      onVariationVBODeleted = vi.fn();
      ensureInstanceSidBase = vi.fn();
      freeUnusedInstanceSidSlots = vi.fn();
      updateVAO = vi.fn();
      deleteVAO = vi.fn();
      getVaoUid = vi.fn(() => 7);
      constructor() {
        created.push(this as unknown as Record<string, ReturnType<typeof vi.fn> | boolean>);
      }
    }
    vi.spyOn(ModuleManager.getInstance(), 'getModule').mockReturnValue({ WebGLMeshResources: FakeResources });
    return created as unknown as FakeResources[];
  }

  function createEngineFor(approach: typeof ProcessApproach.WebGL2) {
    let nextVbo = 50;
    return {
      engineState: { currentProcessApproach: approach },
      cgApiResourceRepository: {
        createVertexBufferFromTypedArray: vi.fn(() => nextVbo++),
        deleteVertexBuffer: vi.fn(),
      },
      webglResourceRepository: { deleteVertexBuffer: vi.fn() },
    } as unknown as Engine;
  }

  test('creates the WebGL resources once, and only for WebGL2', () => {
    const created = stubWebGLModule();
    const webgpuMesh = new Mesh(createEngineFor(ProcessApproach.WebGPU));
    expect(webgpuMesh.getVaoUids(0)).toBe(INVALID);
    webgpuMesh.updateVAO();
    webgpuMesh.deleteVAO();
    expect(created).toHaveLength(0);

    const mesh = new Mesh(createEngineFor(ProcessApproach.WebGL2));
    expect(mesh.getVaoUids(0)).toBe(7);
    mesh.updateVAO();
    expect(created).toHaveLength(1);
    expect(mesh._webglResources).toBe(created[0]);
    expect(created[0].updateVAO).toHaveBeenCalledTimes(1);
  });

  test('marks the multi-draw groups dirty when an instance joins or leaves', () => {
    const created = stubWebGLModule();
    const mesh = new Mesh(createEngineFor(ProcessApproach.WebGL2));
    const meshComponent = { entity: createEntity(10) } as Parameters<Mesh['_belongToMeshComponent']>[0];

    mesh._belongToMeshComponent(meshComponent);
    mesh._removeMeshComponent(meshComponent);
    mesh._invalidateMultiDrawStructure();

    expect(created[0].markMultiDrawDirty).toHaveBeenCalledTimes(3);
  });

  test('hands the rebuilt variation data to the WebGL resources', () => {
    const created = stubWebGLModule();
    const engine = createEngineFor(ProcessApproach.WebGL2);
    const mesh = new Mesh(engine);
    mesh._belongToMeshComponent({ entity: createEntity(10) } as Parameters<Mesh['_belongToMeshComponent']>[0]);
    const resources = created[0];

    // Legacy instancing: a per-mesh variation VBO.
    mesh.updateVariationVBO();
    expect(mesh._variationVBOUid).toBe(50);
    expect(resources.onVariationDataUpdated).toHaveBeenCalledWith(mesh._variationEntityInfo, 1);
    expect(Array.from(mesh._variationEntityInfo!)).toEqual([10, INVALID_ID, INVALID_ID, 0]);

    // Multi-draw: the identities go to the instance SID table instead of a VBO.
    resources.isSidMode = true;
    mesh.updateVariationVBO();
    expect(mesh._variationVBOUid).toBe(INVALID);
    expect(resources.onVariationDataUpdated).toHaveBeenLastCalledWith(undefined, 1);
    expect(resources.ensureInstanceSidBase).toHaveBeenCalledTimes(1);
    expect(mesh.isSetUpDone()).toBe(true);

    resources.isSidMode = false;
    mesh.updateVariationVBO();
    expect(mesh.deleteVariationVBO()).toBe(true);
    expect(resources.onVariationVBODeleted).toHaveBeenCalledTimes(1);
    expect(mesh._variationEntityUIDs).toBeUndefined();

    mesh.delete3DAPIVertexData();
    expect(resources.freeUnusedInstanceSidSlots).toHaveBeenCalledTimes(1);
  });
});
