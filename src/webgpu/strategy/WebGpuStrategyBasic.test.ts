import { describe, expect, test, vi } from 'vitest';
import { CameraComponent } from '../../foundation/components/Camera/CameraComponent';
import { createCameraEntity } from '../../foundation/components/Camera/createCameraEntity';
import { Component } from '../../foundation/core/Component';
import { RenderBackend } from '../../foundation/definitions/RenderBackend';
import { ShaderType } from '../../foundation/definitions/ShaderType';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { Engine } from '../../foundation/system/Engine';
import { WebGpuStrategyBasic } from './WebGpuStrategyBasic';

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

  describe('sampler assignment', () => {
    function setupStrategy(maxSamplers: number) {
      const error = vi.fn();
      const engine = {
        webGpuResourceRepository: { getMaxSamplersPerShaderStage: () => maxSamplers },
        logger: { error },
      } as unknown as Engine;
      const strategy = WebGpuStrategyBasic.init(engine);
      const needsSetup = (material: unknown) =>
        strategy._needsShaderProgramSetup(material as Material, {} as Primitive);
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
  });
});
