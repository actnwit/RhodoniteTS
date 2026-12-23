import { describe, expect, test, vi } from 'vitest';
import { CameraComponent } from '../../foundation/components/Camera/CameraComponent';
import { createCameraEntity } from '../../foundation/components/Camera/createCameraEntity';
import { Component } from '../../foundation/core/Component';
import { AlphaMode } from '../../foundation/definitions/AlphaMode';
import { RenderBackend } from '../../foundation/definitions/RenderBackend';
import { ShaderType } from '../../foundation/definitions/ShaderType';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { type DepthCompare, MaterialRenderState } from '../../foundation/materials/core/MaterialRenderState';
import { Logger } from '../../foundation/misc/Logger';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import { Engine } from '../../foundation/system/Engine';
import { _isDepthPrepassCompatible, _isDrawnInDepthPrepass, WebGpuStrategyBasic } from './WebGpuStrategyBasic';

/** The stencil state of a material that does not use the stencil. */
const DEFAULT_STENCIL = new MaterialRenderState({ _onRenderStateChanged() {} }).stencil;

describe('WebGpuStrategyBasic', () => {
  test('declares the buffer view offset tables at module scope', async () => {
    const engine = await Engine.init({
      backend: RenderBackend.None,
      canvas: document.createElement('canvas'),
      notToDisplayRnInfoAtInit: true,
    });
    createCameraEntity(engine, false);
    createCameraEntity(engine, false);
    createCameraEntity(engine, false);

    const cameraBufferViewCount = Component.getLocationOffsetOfMemberOfComponent(
      engine,
      CameraComponent,
      'viewMatrix'
    ).length;

    const source = WebGpuStrategyBasic.getVertexShaderMethodDefinitions_storageBuffer(engine, ShaderType.VertexShader);

    // A var<function> array is initialized on every call of the accessor, so the table of the buffer view offsets
    // must be a module-scope const (one entry per camera buffer view can be large in scenes with many cameras).
    expect(source).toContain(`const rnIndices_viewMatrix: array<u32, ${cameraBufferViewCount}>`);
    expect(source).not.toContain('var<function> indices');
  });

  test('records no buffer-less draw for a material that cannot be drawn, but keeps the pass armed', () => {
    const draw = vi.fn();
    const setDrawParameters = vi.fn();
    const engine = { webGpuResourceRepository: { draw, setDrawParameters } } as unknown as Engine;
    const strategy = WebGpuStrategyBasic.init(engine);
    const material = {
      _isOverTextureLimit: true,
      isShaderProgramReady: () => true,
      _shaderSamplerAssignmentKey: '',
      _getSamplerAssignment: () => ({ bindings: new Map(), count: 0, key: '' }),
      getShaderProgramUid: () => 1,
      _isQueueDepthWritable: () => true,
    };
    const renderPass = {
      isBufferLessRenderingMode: () => true,
      material,
      _dummyPrimitiveForBufferLessRendering: {},
      cameraComponent: { componentSID: 0 },
      _getEffectiveEnvironment: () => ({ environmentSID: 0 }),
    } as unknown as Parameters<WebGpuStrategyBasic['common_$render']>[1];

    // True keeps the pass armed (a material set later with setMaterial is drawn) and lets the frame renderer open
    // the pass's attachments (clear, MSAA resolve).
    expect(strategy.common_$render([], renderPass, 0, 0)).toBe(true);
    expect(setDrawParameters).not.toHaveBeenCalled();
    expect(draw).not.toHaveBeenCalled();

    material._isOverTextureLimit = false;
    expect(strategy.common_$render([], renderPass, 0, 0)).toBe(true);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  test('lets a buffer-less blended material write depth only with depthWriteWhenBlend', () => {
    const draw = vi.fn();
    const engine = { webGpuResourceRepository: { draw, setDrawParameters: vi.fn() } } as unknown as Engine;
    const strategy = WebGpuStrategyBasic.init(engine);
    let isQueueDepthWritable = true;
    const material = {
      _isOverTextureLimit: false,
      isShaderProgramReady: () => true,
      _shaderSamplerAssignmentKey: '',
      _getSamplerAssignment: () => ({ bindings: new Map(), count: 0, key: '' }),
      getShaderProgramUid: () => 1,
      _isQueueDepthWritable: () => isQueueDepthWritable,
    };
    const renderPass = {
      isBufferLessRenderingMode: () => true,
      material,
      _dummyPrimitiveForBufferLessRendering: {},
      cameraComponent: { componentSID: 0 },
      _getEffectiveEnvironment: () => ({ environmentSID: 0 }),
      isDepthTest: true,
      depthWriteMask: true,
    } as unknown as Parameters<WebGpuStrategyBasic['common_$render']>[1];
    const zWriteOfLastDraw = () => draw.mock.calls[draw.mock.calls.length - 1][5];

    strategy.common_$render([], renderPass, 0, 0);
    expect(zWriteOfLastDraw()).toBe(true);

    isQueueDepthWritable = false;
    strategy.common_$render([], renderPass, 0, 0);
    expect(zWriteOfLastDraw()).toBe(false);
  });

  test('relaxes the depth compare after the prepass only for the materials drawn in the prepass', () => {
    const draw = vi.fn();
    const engine = { webGpuResourceRepository: { draw, setDrawParameters: vi.fn() } } as unknown as Engine;
    const strategy = WebGpuStrategyBasic.init(engine);
    const material = {
      _isOverTextureLimit: false,
      isShaderProgramReady: () => true,
      _shaderSamplerAssignmentKey: '',
      _getSamplerAssignment: () => ({ bindings: new Map(), count: 0, key: '' }),
      getShaderProgramUid: () => 1,
      alphaMode: AlphaMode.Opaque,
      isShaderDefine: () => false,
      renderState: {
        alphaToCoverage: false,
        depthWrite: true,
        depthCompare: 'less',
        stencil: DEFAULT_STENCIL,
        colorWriteMask: [true, true, true, true],
      },
    };
    const primitive = { primitiveUid: 1, material, targets: [] };
    vi.spyOn(Primitive, 'getPrimitive').mockImplementation(() => primitive as unknown as Primitive);
    const renderPass = {
      isVrRendering: false,
      cameraComponent: { componentSID: 0 },
      getAppropriateMaterial: () => material,
      _getEffectiveEnvironment: () => ({ environmentSID: 0 }),
    } as unknown as RenderPass;
    const optionsOfLastDraw = () => draw.mock.calls[draw.mock.calls.length - 1][7];

    strategy.renderInner(1, renderPass, true, 0, { allowEqualDepth: true });
    expect(optionsOfLastDraw()).toEqual({ allowEqualDepth: true });

    // Kept out of the prepass: no prepass depth of its own to pass, so it keeps its compare.
    material.renderState.depthWrite = false;
    strategy.renderInner(1, renderPass, true, 0, { allowEqualDepth: true });
    expect(optionsOfLastDraw().allowEqualDepth).toBeFalsy();
    material.renderState.depthWrite = true;
    material.alphaMode = AlphaMode.Mask;
    strategy.renderInner(1, renderPass, true, 0, { allowEqualDepth: true });
    expect(optionsOfLastDraw().allowEqualDepth).toBeFalsy();
    // Nor is it drawn depth-only.
    const drawCount = draw.mock.calls.length;
    expect(strategy.renderInner(1, renderPass, true, 0, { depthOnly: true })).toBe(false);
    expect(draw).toHaveBeenCalledTimes(drawCount);
    vi.restoreAllMocks();
  });

  test('runs no depth prepass in a render pass with an opaque draw that uses the stencil or a partial color mask', () => {
    const draw = vi.fn();
    const engine = {
      webGpuResourceRepository: { draw, setDrawParameters: vi.fn() },
      config: { isDepthPrepassEnabled: true },
    } as unknown as Engine;
    const strategy = WebGpuStrategyBasic.init(engine);
    const createMaterial = (stencilKeyId: number, colorWriteMask = [true, true, true, true]) => ({
      _isOverTextureLimit: false,
      isShaderProgramReady: () => true,
      _shaderSamplerAssignmentKey: '',
      _getSamplerAssignment: () => ({ bindings: new Map(), count: 0, key: '' }),
      getShaderProgramUid: () => 1,
      alphaMode: AlphaMode.Opaque,
      isShaderDefine: () => false,
      _stencilKeyId: stencilKeyId,
      renderState: {
        alphaToCoverage: false,
        depthWrite: true,
        depthCompare: 'less',
        stencil: DEFAULT_STENCIL,
        colorWriteMask,
      },
    });
    const plain = createMaterial(0);
    const materials = new Map<number, ReturnType<typeof createMaterial>>([
      [1, plain],
      [2, plain],
    ]);
    vi.spyOn(Primitive, 'getPrimitive').mockImplementation(
      uid => ({ primitiveUid: uid, material: materials.get(uid), targets: [] }) as unknown as Primitive
    );
    const renderPass = {
      isBufferLessRenderingMode: () => false,
      material: undefined,
      isDepthTest: true,
      depthWriteMask: true,
      getFramebuffer: () => undefined,
      _toRenderOpaquePrimitives: true,
      _lastOpaqueIndex: 1,
      isVrRendering: false,
      cameraComponent: { componentSID: 0 },
      getAppropriateMaterial: (primitive: { material: unknown }) => primitive.material,
      _getEffectiveEnvironment: () => ({ environmentSID: 0 }),
    } as unknown as RenderPass;
    const depthOnlyDraws = () => draw.mock.calls.filter(call => call[7]?.depthOnly).length;

    strategy.common_$render([1, 2], renderPass, 0, 0);
    expect(depthOnlyDraws()).toBe(2);

    // The stencil ops of the draw depend on the depth of the draws before it, which the prepass would write first.
    materials.set(2, createMaterial(1));
    draw.mockClear();
    strategy.common_$render([1, 2], renderPass, 0, 0);
    expect(depthOnlyDraws()).toBe(0);
    expect(draw).toHaveBeenCalledTimes(2);
    expect(draw.mock.calls.every(call => !call[7]?.allowEqualDepth)).toBe(true);

    // The channels a draw does not write keep the color of a farther draw before it only where that one passed, which
    // the prepass depth of a draw after it, between the two, would prevent.
    materials.set(2, createMaterial(0, [true, false, false, false]));
    draw.mockClear();
    strategy.common_$render([1, 2], renderPass, 0, 0);
    expect(depthOnlyDraws()).toBe(0);
    expect(draw).toHaveBeenCalledTimes(2);
    expect(draw.mock.calls.every(call => !call[7]?.allowEqualDepth)).toBe(true);
    vi.restoreAllMocks();
  });

  describe('sampler assignment', () => {
    function setupStrategy(maxSamplers: number) {
      const error = vi.fn();
      const engine = {
        webGpuResourceRepository: { getMaxSamplersPerShaderStage: () => maxSamplers },
        logger: { error },
      } as unknown as Engine;
      const strategy = WebGpuStrategyBasic.init(engine);
      const needsSetup = (material: unknown, primitive: object = {}) =>
        strategy._needsShaderProgramSetup(material as Material, primitive as Primitive);
      return { error, needsSetup };
    }

    function materialWith(assignment: { count: number; key: string }, built: { ready: boolean; key?: string }) {
      return {
        materialTypeName: 'TestType___semanticsVariation_a_b',
        _materialType: { name: 'TestType' },
        isShaderProgramReady: () => built.ready,
        _shaderSamplerAssignmentKey: built.key,
        _getSamplerAssignment: () => ({ bindings: new Map(), ...assignment }),
        makeShadersInvalidate: vi.fn(() => {
          built.ready = false;
        }),
      };
    }

    test('rebuilds the program when the bound samplers change the sampler assignment', () => {
      const { needsSetup } = setupStrategy(16);
      const unchanged = materialWith({ count: 1, key: '0,0,' }, { ready: true, key: '0,0,' });
      expect(needsSetup(unchanged)).toBe(false);
      expect(unchanged.makeShadersInvalidate).not.toHaveBeenCalled();

      const changed = materialWith({ count: 2, key: '0,1,' }, { ready: true, key: '0,0,' });
      expect(needsSetup(changed)).toBe(true);
      expect(changed.makeShadersInvalidate).toHaveBeenCalledTimes(1);

      expect(needsSetup(materialWith({ count: 1, key: '0,0,' }, { ready: false }))).toBe(true);
    });

    test('sets up no program for a material with more sampler bindings than the device allows', () => {
      const { error, needsSetup } = setupStrategy(2);
      const material = materialWith({ count: 3, key: '0,1,2,' }, { ready: false });
      expect(needsSetup(material)).toBe(false);
      expect(needsSetup(material)).toBe(false);
      // Reported once per material type and assignment.
      expect(error).toHaveBeenCalledTimes(1);
      expect(error.mock.calls[0][0]).toBe(
        "Material type 'TestType': the textures of a material are bound with 3 distinct samplers (textures whose samplers sample identically share one), but this device allows 2 in a shader stage. The material will not be drawn; bind its textures with fewer distinct samplers."
      );

      expect(needsSetup(materialWith({ count: 2, key: '0,1,1,' }, { ready: false }))).toBe(true);
    });

    test('drops the programs of every primitive when a primitive without a program is set up after a rebind', () => {
      const { needsSetup } = setupStrategy(16);
      // Primitive A has a program built with the previous assignment; primitive B has none yet.
      const primitiveA = {};
      const primitiveB = {};
      const ready = new Map<object, boolean>([
        [primitiveA, true],
        [primitiveB, false],
      ]);
      const material = {
        materialTypeName: 'TestType',
        _shaderSamplerAssignmentKey: '0,0,' as string | undefined,
        isShaderProgramReady: (primitive: object) => ready.get(primitive) ?? false,
        _getSamplerAssignment: () => ({ bindings: new Map(), count: 2, key: '0,1,' }),
        makeShadersInvalidate: vi.fn(() => ready.clear()),
      };

      // B is set up first: A's program, built with the previous assignment, is dropped as well.
      expect(needsSetup(material, primitiveB)).toBe(true);
      expect(material.makeShadersInvalidate).toHaveBeenCalledTimes(1);
      // The builder records the new key when it builds B's program.
      material._shaderSamplerAssignmentKey = '0,1,';
      ready.set(primitiveB, true);

      // A is rebuilt instead of keeping its program with bind groups of the new assignment.
      expect(needsSetup(material, primitiveA)).toBe(true);
      expect(needsSetup(material, primitiveB)).toBe(false);
      expect(material.makeShadersInvalidate).toHaveBeenCalledTimes(1);
    });

    test('checks the material restored after a failed setup like any other', () => {
      const { error } = setupStrategy(2);
      const engine = {
        webGpuResourceRepository: { getMaxSamplersPerShaderStage: () => 2 },
        logger: { error },
      } as unknown as Engine;
      const strategy = WebGpuStrategyBasic.init(engine);
      vi.spyOn(Logger.default, 'error').mockImplementation(() => undefined);
      const failing = materialWith({ count: 1, key: '0,' }, { ready: false });
      // The material set up before was rebound since: its programs were built with another assignment, and it now
      // has more sampler bindings than the device allows.
      const restored = materialWith({ count: 3, key: '0,1,2,' }, { ready: true, key: '0,0,0,' });
      const primitive = {
        material: failing as unknown,
        _backupMaterial: vi.fn(),
        _restoreMaterial: vi.fn(() => {
          primitive.material = restored;
        }),
      };
      // The setup of the failing material throws (with this engine, already while building the shader definitions).
      const setupShaderForMaterial = vi.spyOn(strategy, 'setupShaderForMaterial').mockImplementation(() => {
        throw new Error('compile error');
      });

      (strategy as unknown as { _setupShaderProgram(m: unknown, p: unknown): void })._setupShaderProgram(
        failing,
        primitive
      );

      expect(primitive._restoreMaterial).toHaveBeenCalledTimes(1);
      expect(restored.makeShadersInvalidate).toHaveBeenCalledTimes(1);
      // The restored material is skipped (no program) instead of being set up over the sampler limit.
      expect(setupShaderForMaterial.mock.calls.some(call => call[0] === (restored as unknown))).toBe(false);
      expect(error).toHaveBeenCalledTimes(1);
    });

    test('keeps a pass armed when it skipped a material for its sampler count', () => {
      const error = vi.fn();
      const engine = {
        webGpuResourceRepository: { getMaxSamplersPerShaderStage: () => 2 },
        logger: { error },
      } as unknown as Engine;
      const strategy = WebGpuStrategyBasic.init(engine);
      const material = {
        ...materialWith({ count: 3, key: '0,1,2,' }, { ready: false }),
        _isOverTextureLimit: false,
        // No program is set up for the material.
        getShaderProgramUid: () => -1,
      };
      const primitive = { material };
      vi.spyOn(Primitive, 'getPrimitive').mockImplementation(
        uid => (uid === 1 ? (primitive as unknown as Primitive) : undefined) as Primitive
      );
      const renderPass = {
        isBufferLessRenderingMode: () => false,
        getAppropriateMaterial: () => material,
        isDepthTest: true,
        depthWriteMask: true,
        material: undefined,
        getFramebuffer: () => undefined,
        _toRenderOpaquePrimitives: true,
        _lastOpaqueIndex: 0,
        _lastTranslucentIndex: 0,
        _lastBlendWithZWriteIndex: 0,
        _lastBlendWithoutZWriteIndex: 0,
        _toRenderTranslucentPrimitives: false,
        _toRenderBlendWithZWritePrimitives: false,
        _toRenderBlendWithoutZWritePrimitives: false,
      } as unknown as RenderPass;
      (engine as unknown as { config: object }).config = { isDepthPrepassEnabled: false };

      // Nothing is drawn, but a later binding change can make the material drawable, so the pass is not dropped.
      expect(strategy.common_$render([1], renderPass, 0, 0)).toBe(true);
      // A pass without such a material reports what it drew.
      expect(strategy.common_$render([], renderPass, 0, 0)).toBe(false);
    });
  });
});

describe('_isDepthPrepassCompatible', () => {
  test('lets only materials that write depth and compare with less or less-equal into the depth prepass', () => {
    const state = (depthCompare: DepthCompare, depthWrite = true, colorWriteMask = [true, true, true, true]) =>
      ({ depthCompare, depthWrite, stencil: DEFAULT_STENCIL, colorWriteMask }) as unknown as MaterialRenderState;
    expect(_isDepthPrepassCompatible(state('less'))).toBe(true);
    expect(_isDepthPrepassCompatible(state('less-equal'))).toBe(true);
    expect(_isDepthPrepassCompatible(state('less', false))).toBe(false);
    for (const compare of ['never', 'equal', 'greater', 'not-equal', 'greater-equal', 'always'] as const) {
      expect(_isDepthPrepassCompatible(state(compare))).toBe(false);
    }
    // A nearer draw that writes some channels keeps the others of a farther draw only when that one is drawn first,
    // which its prepass depth would prevent.
    expect(_isDepthPrepassCompatible(state('less', true, [true, false, false, false]))).toBe(false);
    expect(_isDepthPrepassCompatible(state('less', true, [false, false, false, false]))).toBe(false);
  });
});

describe('_isDrawnInDepthPrepass', () => {
  test('leaves out masked, alpha-to-coverage, wireframe and order-dependent materials', () => {
    const material = ({
      alphaMode = AlphaMode.Opaque,
      alphaToCoverage = false,
      wireframe = false,
      depthCompare = 'less' as DepthCompare,
      depthWrite = true,
      stencil = DEFAULT_STENCIL,
      colorWriteMask = [true, true, true, true],
    } = {}) =>
      ({
        alphaMode,
        isShaderDefine: (name: string) => wireframe && name === 'RN_USE_WIREFRAME',
        renderState: { alphaToCoverage, depthCompare, depthWrite, stencil, colorWriteMask },
      }) as unknown as Material;
    expect(_isDrawnInDepthPrepass(material())).toBe(true);
    expect(_isDrawnInDepthPrepass(material({ depthCompare: 'less-equal' }))).toBe(true);
    expect(_isDrawnInDepthPrepass(material({ alphaMode: AlphaMode.Mask }))).toBe(false);
    expect(_isDrawnInDepthPrepass(material({ alphaToCoverage: true }))).toBe(false);
    expect(_isDrawnInDepthPrepass(material({ wireframe: true }))).toBe(false);
    expect(_isDrawnInDepthPrepass(material({ depthWrite: false }))).toBe(false);
    expect(_isDrawnInDepthPrepass(material({ depthCompare: 'greater' }))).toBe(false);
    expect(_isDrawnInDepthPrepass(material({ colorWriteMask: [true, true, false, true] }))).toBe(false);
    // The prepass would write depth where the stencil test fails.
    const state = new MaterialRenderState({ _onRenderStateChanged() {} });
    state.stencil = { compare: 'equal' };
    expect(_isDrawnInDepthPrepass(material({ stencil: state.stencil }))).toBe(false);
  });
});
