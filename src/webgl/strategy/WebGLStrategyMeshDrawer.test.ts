import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { MeshRendererComponent } from '../../foundation/components/MeshRenderer/MeshRendererComponent';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Engine } from '../../foundation/system/Engine';
import { bindEnvironmentTexturesWebGL } from '../draw/WebGLEnvironmentTextures';
import { _setMaterialParametersToGpuWebGL } from '../programs/WebGLMaterialParameters';
import { WebGLStrategyMeshDrawer } from './WebGLStrategyMeshDrawer';

const commonMethodMocks = vi.hoisted(() => ({
  setWebGLParameters: vi.fn(),
  setDepthWriteAllowed: vi.fn(),
  setDepthState: vi.fn(),
  setStencilReference: vi.fn(),
  setStencilState: vi.fn(),
  setVRViewport: vi.fn(),
  getDisplayCount: vi.fn(),
}));

vi.mock('./WebGLStrategyCommonMethod', () => ({ default: commonMethodMocks }));
vi.mock('../draw/WebGLEnvironmentTextures', () => ({ bindEnvironmentTexturesWebGL: vi.fn() }));
vi.mock('../programs/WebGLMaterialParameters', () => ({
  _setMaterialParametersToGpuWebGL: vi.fn(),
  _setMaterialParametersToGpuWebGLWithoutInternalSetting: vi.fn(),
}));

const GL = { TRIANGLES: 4, UNSIGNED_SHORT: 0x1403 };

/** Creates the drawer over a fake engine, uploader and strategy callbacks. */
function setup({ multiDraw = false, sidCapable = true } = {}) {
  const program = { id: 'program', _gl: { uniform2iv: vi.fn() } } as any;
  const gl: any = {
    ...GL,
    useProgram: vi.fn(),
    drawElementsInstanced: vi.fn(),
    drawArraysInstanced: vi.fn(),
    drawArrays: vi.fn(),
    depthMask: vi.fn(),
    bindVertexArray: vi.fn(),
    vertexAttribI4ui: vi.fn(),
  };
  const glw: any = {
    webgl2ExtMD: multiDraw ? { id: 'md' } : null,
    getRawContextAsWebGL2: () => gl,
    bindVertexArray: vi.fn(),
  };
  const engine: any = {
    config: { isMultiDrawEnabled: multiDraw },
    webglResourceRepository: {
      getWebGLResource: vi.fn(() => program),
      currentWebGLContextWrapper: glw,
      instanceSidTable: { isSupported: sidCapable },
      setViewport: vi.fn(),
    },
    globalDataRepository: { getValue: vi.fn(() => ({ _v: [0, 0] })) },
    environmentRepository: { bindingVersion: 0 },
    _webXRSystemIfEnabled: undefined,
  };
  const uploader: any = {
    bindDataTexture: vi.fn(),
    setCurrentComponentSIDsForEachPrimitive: vi.fn(),
    setCurrentComponentSIDsForEachDisplayIdx: vi.fn(),
    uploadCurrentComponentSIDs: vi.fn(),
    uploadLightClusterView: vi.fn(),
    setInstanceRemapIdentity: vi.fn(),
    setInstanceSidDataTextureIndices: vi.fn(),
  };
  const resources = {
    setupShaderProgram: vi.fn(),
    attachVertexDataInner: vi.fn(),
    dettachVertexData: vi.fn(),
    getLightComponents: vi.fn(() => []),
  };
  const drawer = new WebGLStrategyMeshDrawer(engine as unknown as Engine, uploader, resources);
  return { drawer, engine, gl, glw, uploader, resources, program };
}

/** A material whose shader program is either registered (>= 0) or not (-1). */
function materialFor({ shaderProgramUid = 5, isQueueDepthWritable = true } = {}) {
  return {
    materialSID: 3,
    _isQueueDepthWritable: () => isQueueDepthWritable,
    stateVersion: 1,
    _materialContent: {
      _setInternalSettingParametersToGpuWebGLPerShaderProgram: vi.fn(),
      _setInternalSettingParametersToGpuWebGLPerPrimitive: vi.fn(),
    },
    getShaderProgramUid: () => shaderProgramUid,
  } as any;
}

/** A mesh-backed primitive with an optional multi-draw group and a visible instance count. */
function primitive({
  material = materialFor(),
  indicesAccessor = { elementCount: 6 } as any,
  indexBitSize = 'uint16',
  entry = null as any,
  multiDrawGroup = null as any,
  instanceSidBase = 0,
  vertexCount = 9,
  visibleInstances = 2,
} = {}) {
  const mesh: any = {
    meshEntitiesInner: [
      {
        getSceneGraph: () => ({
          matrixInner: { id: 'world' },
          normalMatrixInner: { id: 'normal' },
          isBillboard: false,
          isVisible: true,
        }),
      },
    ],
    getPrimitiveIndexInMesh: () => 0,
    _variationVBOUid: 4,
    _webglResources: {
      packVisibleInstancesToVariationVBO: () => visibleInstances,
      instanceSidBase,
    },
  };
  return {
    mesh,
    material,
    primitiveMode: { index: GL.TRIANGLES },
    indicesAccessor,
    getRenderIndexBitSize: () => indexBitSize,
    _multiDrawEntry: entry,
    getVertexCountAsVerticesBased: () => vertexCount,
    _multiDrawGroup: multiDrawGroup,
  } as any;
}

/** A render pass that applies the given material to every primitive. */
/** The environment of the render passes (its SID keys the environment texture binding). */
const passEnvironment = { environmentSID: 1 };

function renderPassFor(primitive: any, material = primitive.material, environment: object = passEnvironment) {
  return {
    _getEffectiveEnvironment: () => environment,
    getAppropriateMaterial: () => material,
    getViewport: () => undefined,
    depthWriteMask: true,
    stencilReference: 0,
    material,
    _dummyPrimitiveForBufferLessRendering: primitive,
    _primitiveModeForBufferLessRendering: { index: GL.TRIANGLES },
    _drawVertexNumberForBufferLessRendering: 3,
  } as any;
}

beforeEach(() => {
  vi.clearAllMocks();
  commonMethodMocks.getDisplayCount.mockReturnValue(1);
  vi.spyOn(MeshRendererComponent, '_getInstanceCullingState').mockReturnValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGLStrategyMeshDrawer.renderInner', () => {
  test('draws an indexed primitive with the visible instances', () => {
    const context = setup();
    const meshPrimitive = primitive();
    const renderPass = renderPassFor(meshPrimitive);

    const rendered = context.drawer.renderInner(1, context.glw, renderPass, false, 1, undefined, meshPrimitive);

    expect(rendered).toBe(true);
    expect(context.resources.setupShaderProgram).toHaveBeenCalledWith(meshPrimitive.material, meshPrimitive);
    expect(context.resources.attachVertexDataInner).toHaveBeenCalledWith(
      meshPrimitive.mesh,
      meshPrimitive,
      0,
      context.glw,
      4
    );
    expect(context.gl.useProgram).toHaveBeenCalledWith(context.program);
    expect(context.uploader.bindDataTexture).toHaveBeenCalledWith(context.gl, context.program);
    expect(context.uploader.setCurrentComponentSIDsForEachDisplayIdx).toHaveBeenCalledWith(renderPass, 0, false);
    expect(context.uploader.uploadCurrentComponentSIDs).toHaveBeenCalledWith(context.gl, context.program);
    expect(context.uploader.uploadLightClusterView).toHaveBeenCalledWith(context.gl, context.program);
    expect(context.gl.drawElementsInstanced).toHaveBeenCalledWith(GL.TRIANGLES, 6, GL.UNSIGNED_SHORT, 0, 2);
    // The depth state is applied for every draw, not only when the material changes.
    expect(commonMethodMocks.setDepthState).toHaveBeenCalledWith(context.engine, meshPrimitive.material, context.gl);
    context.drawer.renderInner(1, context.glw, renderPass, false, 1, undefined, meshPrimitive);
    expect(commonMethodMocks.setDepthState).toHaveBeenCalledTimes(2);
    expect(commonMethodMocks.setWebGLParameters).toHaveBeenCalledTimes(1);
    expect(
      meshPrimitive.material._materialContent._setInternalSettingParametersToGpuWebGLPerPrimitive
    ).toHaveBeenCalledTimes(2);
    expect(_setMaterialParametersToGpuWebGL).toHaveBeenCalledTimes(1);
  });

  test('draws a non-indexed primitive with the vertex count and the entry vertex offset', () => {
    const context = setup();
    const meshPrimitive = primitive({ indicesAccessor: null, entry: { vertexOffset: 3 }, vertexCount: 9 });

    context.drawer.renderInner(1, context.glw, renderPassFor(meshPrimitive), false, 1, undefined, meshPrimitive);

    expect(context.gl.drawElementsInstanced).not.toHaveBeenCalled();
    expect(context.gl.drawArraysInstanced).toHaveBeenCalledWith(GL.TRIANGLES, 3, 9, 2);
  });

  test('skips a primitive whose instances are all culled', () => {
    const context = setup();
    const meshPrimitive = primitive({ visibleInstances: 0 });

    const rendered = context.drawer.renderInner(
      1,
      context.glw,
      renderPassFor(meshPrimitive),
      false,
      1,
      undefined,
      meshPrimitive
    );

    expect(rendered).toBe(false);
    expect(context.resources.attachVertexDataInner).not.toHaveBeenCalled();
    expect(context.gl.drawElementsInstanced).not.toHaveBeenCalled();
  });

  test('skips and detaches a primitive whose shader program is not registered', () => {
    const context = setup();
    const skipped = primitive({ material: materialFor({ shaderProgramUid: -1 }) });
    // Another program was bound before, so the draw has to look at this material's program.
    context.gl.__changedProgram = true;

    const rendered = context.drawer.renderInner(1, context.glw, renderPassFor(skipped), false, 1, undefined, skipped);

    expect(rendered).toBe(false);
    expect(context.resources.dettachVertexData).toHaveBeenCalledWith(context.glw);
    expect(context.gl.drawElementsInstanced).not.toHaveBeenCalled();
  });

  test('skips a primitive whose program failed when it is the first drawn after the shader cache was reset', () => {
    const context = setup();
    const skipped = primitive({ material: materialFor({ shaderProgramUid: -1 }) });
    // A failed program has the invalid uid, which is also the initial last shader: no program change is seen.
    context.gl.__changedProgram = false;

    const rendered = context.drawer.renderInner(1, context.glw, renderPassFor(skipped), false, 1, undefined, skipped);

    expect(rendered).toBe(false);
    expect(context.resources.dettachVertexData).toHaveBeenCalledWith(context.glw);
    expect(context.gl.drawElementsInstanced).not.toHaveBeenCalled();
  });

  test('skips a primitive whose material is over the texture limit while its program is current', () => {
    const context = setup();
    const drawn = primitive();
    context.drawer.renderInner(1, context.glw, renderPassFor(drawn), false, 1, undefined, drawn);
    const overLimit = { ...materialFor(), _isOverTextureLimit: true };
    const skipped = primitive({ material: overLimit });

    const rendered = context.drawer.renderInner(1, context.glw, renderPassFor(skipped), false, 1, undefined, skipped);

    expect(rendered).toBe(false);
    expect(context.gl.drawElementsInstanced).toHaveBeenCalledTimes(1);
  });

  test('returns false for a primitive that no longer exists', () => {
    const context = setup();
    const lookup = vi.spyOn(Primitive, 'getPrimitive').mockReturnValue(undefined as any);

    expect(context.drawer.renderInner(99, context.glw, {} as any, false, 1)).toBe(false);
    expect(lookup).toHaveBeenCalledWith(99);
  });

  test('fills the deferred multi-draw arguments instead of drawing', () => {
    const context = setup();
    const meshPrimitive = primitive({ entry: { indexByteOffset: 12, vertexOffset: 3 } });
    const deferred: any = {};

    const rendered = context.drawer.renderInner(
      1,
      context.glw,
      renderPassFor(meshPrimitive),
      false,
      1,
      deferred,
      meshPrimitive
    );

    expect(rendered).toBe(true);
    expect(context.gl.drawElementsInstanced).not.toHaveBeenCalled();
    expect(deferred).toMatchObject({
      primitive: meshPrimitive,
      mesh: meshPrimitive.mesh,
      indexed: true,
      mode: GL.TRIANGLES,
      indexBitSize: 'uint16',
      count: 6,
      offset: 12,
      instanceCount: 2,
    });
  });

  test('reuses the bound program and re-binds it after invalidateShaderCache', () => {
    const context = setup();
    const meshPrimitive = primitive();
    const renderPass = renderPassFor(meshPrimitive);

    context.drawer.renderInner(1, context.glw, renderPass, false, 1, undefined, meshPrimitive);
    context.drawer.renderInner(1, context.glw, renderPass, false, 1, undefined, meshPrimitive);

    expect(context.gl.useProgram).toHaveBeenCalledTimes(1);
    expect(context.uploader.bindDataTexture).toHaveBeenCalledTimes(1);
    // The material state did not change, so its parameters are not re-applied.
    expect(_setMaterialParametersToGpuWebGL).toHaveBeenCalledTimes(1);

    context.drawer.invalidateShaderCache();
    context.drawer.renderInner(1, context.glw, renderPass, false, 1, undefined, meshPrimitive);

    expect(context.gl.useProgram).toHaveBeenCalledTimes(2);
    expect(context.uploader.bindDataTexture).toHaveBeenCalledTimes(2);
  });

  test('binds the environment textures on a program change, an environment change or a binding change', () => {
    const context = setup();
    const meshPrimitive = primitive();
    const renderPass = renderPassFor(meshPrimitive);

    context.drawer.renderInner(1, context.glw, renderPass, false, 1, undefined, meshPrimitive);
    expect(bindEnvironmentTexturesWebGL).toHaveBeenCalledTimes(1);
    expect(bindEnvironmentTexturesWebGL).toHaveBeenCalledWith(
      context.engine,
      meshPrimitive.material,
      context.program,
      passEnvironment
    );

    // Same program, same environment: the texture units still hold its cube maps.
    context.drawer.renderInner(1, context.glw, renderPass, false, 1, undefined, meshPrimitive);
    expect(bindEnvironmentTexturesWebGL).toHaveBeenCalledTimes(1);

    // Another pass with another environment, still the same program.
    const otherEnvironment = { environmentSID: 2 };
    const otherPass = renderPassFor(meshPrimitive, meshPrimitive.material, otherEnvironment);
    context.drawer.renderInner(1, context.glw, otherPass, false, 1, undefined, meshPrimitive);
    expect(bindEnvironmentTexturesWebGL).toHaveBeenCalledTimes(2);
    expect(vi.mocked(bindEnvironmentTexturesWebGL).mock.calls[1][3]).toBe(otherEnvironment);

    // The cube maps of an environment changed (or became ready).
    context.engine.environmentRepository.bindingVersion++;
    context.drawer.renderInner(1, context.glw, otherPass, false, 1, undefined, meshPrimitive);
    expect(bindEnvironmentTexturesWebGL).toHaveBeenCalledTimes(3);

    // Another program may have used the texture units.
    context.drawer.invalidateShaderCache();
    context.drawer.renderInner(1, context.glw, otherPass, false, 1, undefined, meshPrimitive);
    expect(bindEnvironmentTexturesWebGL).toHaveBeenCalledTimes(4);
  });

  test('binds the multi-draw group VAO and the generic materialSID for a material override', () => {
    const context = setup({ multiDraw: true });
    const overrideMaterial = materialFor();
    const groupVao = { id: 'groupVao' };
    const genericMaterialVao = { id: 'genericMaterialVao' };
    (context.engine.webglResourceRepository.getWebGLResource as any).mockImplementation((handle: number) => {
      if (handle === 7) return groupVao;
      if (handle === 8) return genericMaterialVao;
      return context.program;
    });
    const meshPrimitive = primitive({
      multiDrawGroup: { vertexHandles: { vaoHandle: 7 }, genericMaterialSidVaoHandle: 8 },
    });

    context.drawer.renderInner(
      1,
      context.glw,
      renderPassFor(meshPrimitive, overrideMaterial),
      false,
      1,
      undefined,
      meshPrimitive
    );

    expect(context.glw.bindVertexArray).toHaveBeenCalledWith(genericMaterialVao);
    expect(context.gl.vertexAttribI4ui).toHaveBeenCalledWith(
      VertexAttribute.MaterialSid.getAttributeSlot(),
      overrideMaterial.materialSID,
      0,
      0,
      0
    );
  });

  test('sets the generic instance attribute for a primitive without a multi-draw group', () => {
    const context = setup({ multiDraw: true });
    const meshPrimitive = primitive({ instanceSidBase: 4 });

    context.drawer.renderInner(1, context.glw, renderPassFor(meshPrimitive), false, 1, undefined, meshPrimitive);

    expect(context.gl.vertexAttribI4ui).toHaveBeenCalledWith(VertexAttribute.Instance.getAttributeSlot(), 4, 0, 0, 0);
  });

  test('updates the VR state and viewport for each display of a stereo pass', () => {
    const context = setup();
    (context.program as any).vrState = { id: 'vrState' };
    const meshPrimitive = primitive();

    context.drawer.renderInner(1, context.glw, renderPassFor(meshPrimitive), true, 2, undefined, meshPrimitive);

    expect(commonMethodMocks.setVRViewport).toHaveBeenCalledTimes(2);
    expect(context.gl.drawElementsInstanced).toHaveBeenCalledTimes(2);
    expect((context.program as any)._gl.uniform2iv).toHaveBeenNthCalledWith(1, { id: 'vrState' }, [1, 0]);
    expect((context.program as any)._gl.uniform2iv).toHaveBeenNthCalledWith(2, { id: 'vrState' }, [1, 1]);
  });
});

describe('WebGLStrategyMeshDrawer.renderWithoutBuffers', () => {
  test('draws the buffer-less pass and applies the depth write mask', () => {
    const context = setup();
    const material = materialFor();
    const dummyPrimitive = primitive({ material });
    const renderPass = renderPassFor(dummyPrimitive, material);

    expect(context.drawer.renderWithoutBuffers(context.gl, renderPass, false)).toBe(true);

    expect(context.resources.setupShaderProgram).toHaveBeenCalledWith(material, dummyPrimitive);
    expect(context.gl.useProgram).toHaveBeenCalledWith(context.program);
    expect(context.uploader.bindDataTexture).toHaveBeenCalledWith(context.gl, context.program);
    expect(commonMethodMocks.setDepthWriteAllowed).toHaveBeenCalledWith(context.engine, true);
    expect(commonMethodMocks.setDepthState).toHaveBeenCalledWith(context.engine, material, context.gl);
    expect(context.engine.webglResourceRepository.setViewport).toHaveBeenCalled();
    expect(context.gl.drawArrays).toHaveBeenCalledWith(GL.TRIANGLES, 0, 3);
  });

  test('skips the buffer-less draw of a material that cannot be drawn', () => {
    for (const material of [
      Object.assign(materialFor(), { _isOverTextureLimit: true }),
      materialFor({ shaderProgramUid: -1 }),
    ]) {
      const context = setup();
      const dummyPrimitive = primitive({ material });

      expect(context.drawer.renderWithoutBuffers(context.gl, renderPassFor(dummyPrimitive, material), false)).toBe(
        false
      );

      expect(context.gl.useProgram).not.toHaveBeenCalled();
      expect(context.gl.drawArrays).not.toHaveBeenCalled();
    }
  });

  test('disables the depth write when the pass has no depth write mask', () => {
    const context = setup();
    const material = materialFor();
    const dummyPrimitive = primitive({ material });
    const renderPass = renderPassFor(dummyPrimitive, material);
    renderPass.depthWriteMask = false;

    context.drawer.renderWithoutBuffers(context.gl, renderPass, false);

    expect(commonMethodMocks.setDepthWriteAllowed).toHaveBeenCalledWith(context.engine, false);
  });

  test('disables the depth write of a blended material without depthWriteWhenBlend', () => {
    const context = setup();
    const material = materialFor({ isQueueDepthWritable: false });
    const dummyPrimitive = primitive({ material });

    context.drawer.renderWithoutBuffers(context.gl, renderPassFor(dummyPrimitive, material), false);

    expect(commonMethodMocks.setDepthWriteAllowed).toHaveBeenCalledWith(context.engine, false);
  });

  test('defines the generic materialSID and instance attributes for the buffer-less draw', () => {
    const context = setup({ multiDraw: true });
    const material = materialFor();
    const dummyPrimitive = primitive({ material });

    context.drawer.renderWithoutBuffers(context.gl, renderPassFor(dummyPrimitive, material), false);

    expect(context.gl.bindVertexArray).toHaveBeenCalledWith(null);
    expect(context.gl.vertexAttribI4ui).toHaveBeenCalledWith(
      VertexAttribute.MaterialSid.getAttributeSlot(),
      material.materialSID,
      0,
      0,
      0
    );
    expect(context.gl.vertexAttribI4ui).toHaveBeenCalledWith(VertexAttribute.Instance.getAttributeSlot(), 0, 0, 0, 0);
    expect(context.uploader.setInstanceRemapIdentity).toHaveBeenCalledWith(context.gl, context.program);
    expect(context.uploader.setInstanceSidDataTextureIndices).toHaveBeenCalledWith(context.gl, context.program);
  });
});
