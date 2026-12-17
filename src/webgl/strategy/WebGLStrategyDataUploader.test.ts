import { afterEach, describe, expect, test, vi } from 'vitest';
import { WellKnownComponentTIDs } from '../../foundation/components/WellKnownComponentTIDs';
import { CURRENT_ENVIRONMENT_SID_INDEX } from '../../foundation/core/GlobalDataRepository';
import { WebGLStrategyDataUploader } from './WebGLStrategyDataUploader';

/** Creates the helper over fake engine services and a fake data texture. */
function setup({ ubo = false, multiDraw = false } = {}) {
  const glw = {
    isWebGL2: true,
    webgl2ExtMD: multiDraw ? { id: 'md' } : null,
    getAlignedMaxUniformBlockSize: () => 64,
    getMaxConventionUniformBlocks: () => 2,
  };
  const instanceSidTable = { isSupported: multiDraw };
  const repository = {
    currentWebGLContextWrapper: glw,
    instanceSidTable,
    setupUniformBufferDataArea: vi.fn(() => 50),
    updateUniformBuffer: vi.fn(),
    deleteUniformBuffer: vi.fn(),
    bindTexture2D: vi.fn(),
    bindTextureSampler: vi.fn(),
    createOrGetTextureSamplerRepeatNearest: vi.fn(() => 9),
  };
  const instanceBuffer = { byteLength: 8, getArrayBuffer: () => new Float32Array([1, 2]).buffer };
  const memoryManager = { getBuffer: vi.fn(() => instanceBuffer) };
  // Large enough for the well-known component TIDs (the camera one is above index 3).
  const sids = { _v: new Float32Array(32) };
  const globalDataRepository = { getValue: vi.fn(() => sids) };
  const lightClusterSystem = { dataVersion: 3, _getViewUniformData: vi.fn(() => [1, 2, 3]) };
  const engine = {
    webglResourceRepository: repository,
    memoryManager,
    globalDataRepository,
    lightClusterSystem,
    config: { isUboEnabled: ubo, isMultiDrawEnabled: multiDraw },
    _webXRSystemIfEnabled: undefined,
    componentRepository: { getComponent: vi.fn() },
  } as any;
  const uploader = new WebGLStrategyDataUploader(engine, () => {});
  const dataTexture = {
    textureUid: 7,
    instanceSidBaseVec4: 2,
    instanceRemapBaseVec4: 3,
    delete: vi.fn(),
    destroy: vi.fn(),
    recreateIfMorphDataGrew: vi.fn(),
    recreateIfInstanceSidCapacityExceeded: vi.fn(),
    update: vi.fn(),
    uploadInstanceSidTables: vi.fn(),
  };
  (uploader as any).__dataTexture = dataTexture;
  (uploader as any).__currentComponentSIDs = sids;
  return { uploader, engine, repository, memoryManager, sids, lightClusterSystem, dataTexture };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGLStrategyDataUploader data texture', () => {
  test('forwards the data texture operations', () => {
    const context = setup();

    expect(context.uploader.isDataTextureInvalid()).toBe(false);
    context.uploader.updateDataTexture();
    context.uploader.recreateIfMorphDataGrew();
    context.uploader.recreateIfInstanceSidCapacityExceeded();
    context.uploader.deleteDataTexture();

    expect(context.dataTexture.update).toHaveBeenCalledTimes(1);
    expect(context.dataTexture.recreateIfMorphDataGrew).toHaveBeenCalledTimes(1);
    expect(context.dataTexture.recreateIfInstanceSidCapacityExceeded).toHaveBeenCalledTimes(1);
    expect(context.dataTexture.delete).toHaveBeenCalledTimes(1);

    (context.dataTexture as any).textureUid = -1;
    expect(context.uploader.isDataTextureInvalid()).toBe(true);
  });

  test('creates then updates the UBO when UBOs are enabled, and deletes it on destroy', () => {
    const context = setup({ ubo: true });

    context.uploader.createAndUpdateUBO();
    context.uploader.createAndUpdateUBO();

    expect(context.repository.setupUniformBufferDataArea).toHaveBeenCalledTimes(1);
    expect(context.repository.updateUniformBuffer).toHaveBeenCalledWith(50, expect.any(Float32Array), 0, (64 * 2) / 4);

    context.uploader.destroy();
    expect(context.dataTexture.destroy).toHaveBeenCalledTimes(1);
    expect(context.repository.deleteUniformBuffer).toHaveBeenCalledWith(50);
  });

  test('does not create a UBO when UBOs are disabled', () => {
    const context = setup();

    context.uploader.createAndUpdateUBO();

    expect(context.repository.setupUniformBufferDataArea).not.toHaveBeenCalled();
  });
});

describe('WebGLStrategyDataUploader instance tables and bindings', () => {
  test('uploads the instance SID tables when multi-draw is enabled', () => {
    const context = setup({ multiDraw: true });

    context.uploader.uploadInstanceTables([1], {} as any, null);

    // No culled instances: the remap table is the identity.
    expect(context.dataTexture.uploadInstanceSidTables).toHaveBeenCalledWith(context.repository.instanceSidTable, 1);
  });

  test('skips the instance tables without multi-draw', () => {
    const context = setup();
    context.uploader.uploadInstanceTables([1], {} as any, null);
    expect(context.dataTexture.uploadInstanceSidTables).not.toHaveBeenCalled();
  });

  test('binds the data texture and the sampler', () => {
    const context = setup();
    const gl = { uniform1i: vi.fn() } as any;
    const program = { dataTexture: 'dataTextureLocation' } as any;

    context.uploader.bindDataTexture(gl, program);

    expect(gl.uniform1i).toHaveBeenCalledWith('dataTextureLocation', 0);
    expect(context.repository.bindTexture2D).toHaveBeenCalledWith(0, 7);
    expect(context.repository.bindTextureSampler).toHaveBeenCalledWith(0, 9);
  });

  test('sets the instance SID uniform indices and the remap identity', () => {
    const context = setup();
    const gl = { uniform1i: vi.fn() } as any;
    const program = {
      __instanceSidDataTextureIndexLocation: 'sidLoc',
      __instanceRemapDataTextureIndexLocation: 'remapLoc',
      __instanceRemapIdentityLocation: 'identityLoc',
    } as any;

    context.uploader.setInstanceSidDataTextureIndices(gl, program);
    context.uploader.setInstanceSidDataTextureIndices(gl, program);
    context.uploader.setInstanceRemapIdentity(gl, program);

    expect(gl.uniform1i.mock.calls).toEqual([
      ['sidLoc', 2],
      ['remapLoc', 3],
      ['identityLoc', 1],
    ]);
  });
});

describe('WebGLStrategyDataUploader component SIDs and light clusters', () => {
  test('sets the material SID, the camera SID and the environment SID', () => {
    const context = setup();
    const renderPass = {
      cameraComponent: { componentSID: 7 },
      _getEffectiveEnvironment: () => ({ environmentSID: 3 }),
    } as any;

    context.uploader.setCurrentComponentSIDsForEachPrimitive({} as any, { materialSID: 42 } as any, {} as any);
    context.uploader.setCurrentComponentSIDsForEachDisplayIdx(renderPass, 0, false);

    expect(context.sids._v[0]).toBe(42);
    expect(context.sids._v[WellKnownComponentTIDs.CameraComponentTID]).toBe(7);
    expect(context.sids._v[CURRENT_ENVIRONMENT_SID_INDEX]).toBe(3);
  });

  test('skips an unchanged currentComponentSIDs upload to the same program', () => {
    const context = setup();
    const gl = { uniform1fv: vi.fn() } as any;
    const program = { currentComponentSIDs: 'sidsLoc' } as any;
    context.sids._v.set([1, 2, 3, 4]);

    context.uploader.uploadCurrentComponentSIDs(gl, program);
    context.uploader.uploadCurrentComponentSIDs(gl, program);
    expect(gl.uniform1fv).toHaveBeenCalledTimes(1);

    context.sids._v[2] = 9;
    context.uploader.uploadCurrentComponentSIDs(gl, program);
    expect(gl.uniform1fv).toHaveBeenCalledTimes(2);
  });

  test('uploads the light cluster view only when the camera or the version changed', () => {
    const context = setup();
    const gl = { uniform4fv: vi.fn() } as any;
    const program = { lightClusterView: 'clusterLoc' } as any;
    context.sids._v[WellKnownComponentTIDs.CameraComponentTID] = 7;

    context.uploader.uploadLightClusterView(gl, program);
    context.uploader.uploadLightClusterView(gl, program);
    expect(gl.uniform4fv).toHaveBeenCalledTimes(1);
    expect(context.lightClusterSystem._getViewUniformData).toHaveBeenCalledWith(7);

    context.lightClusterSystem.dataVersion = 4;
    context.uploader.uploadLightClusterView(gl, program);
    expect(gl.uniform4fv).toHaveBeenCalledTimes(2);
  });
});
