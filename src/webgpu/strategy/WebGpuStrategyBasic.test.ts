import { describe, expect, test, vi } from 'vitest';
import { CameraComponent } from '../../foundation/components/Camera/CameraComponent';
import { createCameraEntity } from '../../foundation/components/Camera/createCameraEntity';
import { Component } from '../../foundation/core/Component';
import { RenderBackend } from '../../foundation/definitions/RenderBackend';
import { ShaderType } from '../../foundation/definitions/ShaderType';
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
});
