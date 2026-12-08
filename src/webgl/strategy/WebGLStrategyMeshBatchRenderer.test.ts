import { afterEach, describe, expect, test, vi } from 'vitest';
import { MeshRendererComponent } from '../../foundation/components/MeshRenderer/MeshRendererComponent';
import type { Engine } from '../../foundation/system/Engine';
import { type WebGLMeshBatchRendererResources, WebGLStrategyMeshBatchRenderer } from './WebGLStrategyMeshBatchRenderer';

const GL = { UNSIGNED_INT: 0x1405, TRIANGLES: 4 };

/** Creates the helper over fake engine, context and render callbacks. */
function setup({ multiDraw = true, sidCapable = true } = {}) {
  const gl = { ...GL, drawElementsInstanced: vi.fn(), drawArraysInstanced: vi.fn() };
  const glw = {
    webgl2ExtMD: multiDraw ? { id: 'md' } : null,
    getRawContextAsWebGL2: () => gl,
    multiDrawElementsInstanced: vi.fn(),
    multiDrawArraysInstanced: vi.fn(),
  } as any;
  const engine = {
    config: { isMultiDrawEnabled: multiDraw },
    webglResourceRepository: { isInstanceSidTextureCapable: sidCapable },
  } as unknown as Engine;
  // Typed with the arguments of the real callback so that the recorded calls keep their types.
  const renderInner = vi.fn((..._args: Parameters<WebGLMeshBatchRendererResources['renderInner']>) => true);
  const setupShaderProgram = vi.fn();
  const batchRenderer = new WebGLStrategyMeshBatchRenderer(engine, { renderInner, setupShaderProgram });
  const renderPass = { getAppropriateMaterial: vi.fn((primitive: any) => primitive.material) } as any;
  return { batchRenderer, engine, glw, renderInner, setupShaderProgram, renderPass };
}

/** A primitive that belongs to a multi-draw group and can be batched. */
function primitive({ groupUid = 10, group = null as any, material, entry = null as any } = {} as any) {
  const multiDrawGroup = group ?? {
    uid: groupUid,
    counts: new Int32Array(4),
    offsets: new Int32Array(4),
    instanceCounts: new Int32Array(4),
    firsts: new Int32Array(4),
    vertexCounts: new Int32Array(4),
  };
  const mat =
    material ??
    ({
      materialUID: 1,
      stateVersion: 1,
      _materialContent: { isMultiDrawCompatible: true },
      _getMultiDrawStateKey: () => 'state',
      getShaderProgramUid: () => 5,
    } as any);
  const primitive = {
    material: mat,
    mesh: {
      meshEntitiesInner: [{ getMeshRenderer: () => ({ getFingerPrintId: () => 0 }) }],
      _webglResources: { packVisibleInstancesToVariationVBO: () => 2 },
    },
    _multiDrawGroup: multiDrawGroup,
    _multiDrawEntry: entry,
    primitiveMode: { index: GL.TRIANGLES },
    getRenderIndexBitSize: () => 'uint32',
    hasIndices: () => true,
  } as any;
  primitive.material = mat;
  return primitive;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGLStrategyMeshBatchRenderer.renderBucket', () => {
  test('draws the primitives one by one without multi-draw', () => {
    const context = setup({ multiDraw: false });
    const primitives = [primitive(), primitive()];
    const primitiveUids = [1, 2];

    const rendered = context.batchRenderer.renderBucket(
      primitiveUids,
      primitives,
      0,
      1,
      1,
      context.glw,
      context.renderPass,
      false,
      1
    );

    expect(rendered).toBe(true);
    expect(context.renderInner.mock.calls.map(call => call[0])).toEqual([1, 2]);
    expect(context.glw.multiDrawElementsInstanced).not.toHaveBeenCalled();
  });

  test('walks the range backwards for the reverse step', () => {
    const context = setup({ multiDraw: false });
    const primitives = [primitive(), primitive(), primitive()];

    context.batchRenderer.renderBucket([1, 2, 3], primitives, 2, 0, -1, context.glw, context.renderPass, false, 1);

    expect(context.renderInner.mock.calls.map(call => call[0])).toEqual([3, 2, 1]);
  });

  test('returns false when every draw is skipped', () => {
    const context = setup({ multiDraw: false });
    context.renderInner.mockReturnValue(false);

    expect(
      context.batchRenderer.renderBucket([1], [primitive()], 0, 0, 1, context.glw, context.renderPass, false, 1)
    ).toBe(false);
  });

  test('falls back to individual draws for primitives without a group', () => {
    const context = setup();
    const primitives = [primitive(), primitive()];
    for (const p of primitives) {
      p._multiDrawGroup = null;
    }

    context.batchRenderer.renderBucket([1, 2], primitives, 0, 1, 1, context.glw, context.renderPass, false, 1);

    expect(context.renderInner).toHaveBeenCalledTimes(2);
    expect(context.glw.multiDrawElementsInstanced).not.toHaveBeenCalled();
  });

  test('draws a grouped run with one multi-draw call', () => {
    const context = setup();
    vi.spyOn(MeshRendererComponent, '_getInstanceCullingState').mockReturnValue(undefined);
    const entry = { indexCount: 6, indexByteOffset: 12, vertexOffset: 3, vertexCount: 4 };
    const sharedGroup = {
      uid: 10,
      counts: new Int32Array(4),
      offsets: new Int32Array(4),
      instanceCounts: new Int32Array(4),
      firsts: new Int32Array(4),
      vertexCounts: new Int32Array(4),
    };
    const first = primitive({ group: sharedGroup });
    const second = primitive({ group: sharedGroup, entry });
    // The first draw is deferred: fill in its draw arguments.
    context.renderInner.mockImplementation((_uid: number, _glw: any, _rp: any, _vr: any, _dc: any, deferred: any) => {
      if (deferred != null) {
        deferred.count = 3;
        deferred.offset = 0;
        deferred.instanceCount = 5;
      }
      return true;
    });

    const rendered = context.batchRenderer.renderBucket(
      [1, 2],
      [first, second],
      0,
      1,
      1,
      context.glw,
      context.renderPass,
      false,
      1
    );

    expect(rendered).toBe(true);
    // The deferred draw of the first primitive is not issued, the batch covers both.
    expect(context.renderInner).toHaveBeenCalledTimes(1);
    const call = context.glw.multiDrawElementsInstanced.mock.calls[0];
    expect(call[0]).toBe(GL.TRIANGLES);
    expect(Array.from(call[1]).slice(0, 2)).toEqual([3, 6]);
    expect(call[2]).toBe(0);
    expect(call[3]).toBe(GL.UNSIGNED_INT);
    expect(Array.from(call[4]).slice(0, 2)).toEqual([0, 12]);
    expect(call[5]).toBe(0);
    expect(Array.from(call[6]).slice(0, 2)).toEqual([5, 2]);
    expect(call[7]).toBe(0);
    expect(call[8]).toBe(2);
  });

  test('draws the rest individually when the first primitive of a run is skipped', () => {
    const context = setup();
    vi.spyOn(MeshRendererComponent, '_getInstanceCullingState').mockReturnValue(undefined);
    const sharedGroup = {
      uid: 10,
      counts: new Int32Array(4),
      offsets: new Int32Array(4),
      instanceCounts: new Int32Array(4),
      firsts: new Int32Array(4),
      vertexCounts: new Int32Array(4),
    };
    const first = primitive({ group: sharedGroup });
    const second = primitive({
      group: sharedGroup,
      entry: { indexCount: 6, indexByteOffset: 12, vertexOffset: 3, vertexCount: 4 },
    });
    context.renderInner.mockImplementation(
      (_uid: number, _glw: any, _rp: any, _vr: any, _dc: any, deferred: any) => deferred == null
    );

    context.batchRenderer.renderBucket([1, 2], [first, second], 0, 1, 1, context.glw, context.renderPass, false, 1);

    expect(context.renderInner).toHaveBeenCalledTimes(2);
    expect(context.glw.multiDrawElementsInstanced).not.toHaveBeenCalled();
  });
});

describe('WebGLStrategyMeshBatchRenderer single-entry runs', () => {
  test('draws a one-entry run with drawElementsInstanced', () => {
    const context = setup();
    vi.spyOn(MeshRendererComponent, '_getInstanceCullingState').mockReturnValue(undefined);
    const sharedGroup = {
      uid: 10,
      counts: new Int32Array(4),
      offsets: new Int32Array(4),
      instanceCounts: new Int32Array(4),
      firsts: new Int32Array(4),
      vertexCounts: new Int32Array(4),
    };
    const first = primitive({ group: sharedGroup });
    const skipped = primitive({ group: sharedGroup, entry: null });
    context.renderInner.mockImplementation((_uid: number, _glw: any, _rp: any, _vr: any, _dc: any, deferred: any) => {
      if (deferred != null) {
        deferred.count = 3;
        deferred.offset = 0;
        deferred.instanceCount = 5;
      }
      return true;
    });

    context.batchRenderer.renderBucket([1, 2], [first, skipped], 0, 1, 1, context.glw, context.renderPass, false, 1);

    expect(context.glw.multiDrawElementsInstanced).not.toHaveBeenCalled();
    expect((context.glw as any).getRawContextAsWebGL2().drawElementsInstanced).toHaveBeenCalledWith(
      4,
      3,
      GL.UNSIGNED_INT,
      0,
      5
    );
  });
});
