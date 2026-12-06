import { beforeAll, describe, expect, test } from 'vitest';
import { BlendShapeComponent } from '../../foundation/components/BlendShape/BlendShapeComponent';
import { CameraComponent } from '../../foundation/components/Camera/CameraComponent';
import { createCameraEntity } from '../../foundation/components/Camera/createCameraEntity';
import { Component } from '../../foundation/core/Component';
import { RenderBackend } from '../../foundation/definitions/RenderBackend';
import { ShaderType } from '../../foundation/definitions/ShaderType';
import { Primitive } from '../../foundation/geometry/Primitive';
import { Engine } from '../../foundation/system/Engine';
import {
  getMorphedPositionGetter,
  getVertexShaderMethodDefinitions_storageBuffer,
} from './WebGpuVertexShaderDefinitions';

let engine: Engine;

beforeAll(async () => {
  engine = await Engine.init({
    backend: RenderBackend.None,
    canvas: document.createElement('canvas'),
    notToDisplayRnInfoAtInit: true,
  });
  createCameraEntity(engine, false);
  createCameraEntity(engine, false);
  createCameraEntity(engine, false);
});

describe('getVertexShaderMethodDefinitions_storageBuffer', () => {
  test('declares the buffer view offset tables at module scope', () => {
    const offsets = Component.getLocationOffsetOfMemberOfComponent(engine, CameraComponent, 'viewMatrix');

    const source = getVertexShaderMethodDefinitions_storageBuffer(engine, ShaderType.VertexShader);

    // A var<function> array is initialized on every call of the accessor, so the table of the buffer view offsets
    // must be a module-scope const (one entry per camera buffer view can be large in scenes with many cameras).
    const table = `const rnIndices_viewMatrix: array<u32, ${offsets.length}> = array<u32, ${offsets.length}>(${offsets
      .map(offset => `${offset}u`)
      .join(', ')})`;
    expect(source).toContain(table);
    expect(source).not.toContain('var<function> indices');
  });

  test('emits the accessors with the buffer view stride of the component', () => {
    const cameraBufferViews = Component.getComponentCountPerBufferView(engine).get(CameraComponent) ?? 1;

    const source = getVertexShaderMethodDefinitions_storageBuffer(engine, ShaderType.VertexShader);

    expect(source).toContain('fn get_viewMatrix(instanceId: u32) -> mat4x4<f32>');
    expect(source).toContain(`let instanceIdOfBufferViews = instanceId / ${cameraBufferViews};`);
    expect(source).toContain(`let instanceIdInBufferView = instanceId % ${cameraBufferViews};`);
  });

  test('emits the variable-length array accessors with the location member', () => {
    const locationMember = Component._getVariableLengthLocationMemberName('boneData');

    const source = getVertexShaderMethodDefinitions_storageBuffer(engine, ShaderType.VertexShader);

    expect(source).toContain('fn get_boneData(instanceId: u32, idxOfArray: u32) -> vec4<f32>');
    expect(source).toContain(`let location = get_${locationMember}(instanceId);`);
    expect(source).toContain(`* ${Component._variableLengthLocationRadix}u +`);
  });
});

describe('getMorphedPositionGetter', () => {
  test('emits the blend shape accessors and the morph uniform tables', () => {
    const targetNumbers = Primitive.getMorphUniformDataTargetNumbers();
    const offsets = Primitive.getMorphUniformDataOffsets();
    const blendShapeOffsets = BlendShapeComponent.getOffsetsInUniform(engine);

    const source = getMorphedPositionGetter(engine);

    expect(source).toContain('#ifdef RN_IS_VERTEX_SHADER');
    expect(source).toContain('#ifdef RN_IS_MORPHING');
    expect(source).toContain('fn get_position(vertexId: u32, basePosition: vec3<f32>, blendShapeComponentSID: u32)');
    expect(source).toContain(`const rnMorphUniformDataTargetNumbers: array<u32, ${targetNumbers.length}>`);
    expect(source).toContain(`const rnMorphUniformDataOffsets: array<u32, ${offsets.length}>`);
    expect(source).toContain(`const rnBlendShapeUniformDataOffsets: array<u32, ${blendShapeOffsets.length}>`);
    // The previous frame's getter is only declared when the previous morph weights are enabled.
    expect(source).not.toContain('fn get_previousMorphedPosition(');
  });

  test('adds the previous morph getter when the previous weights are enabled', () => {
    engine._enablePreviousMorphWeights();
    const previousOffset = BlendShapeComponent._getPreviousMorphWeightsOffset(engine);

    const source = getMorphedPositionGetter(engine);

    expect(source).toContain('fn get_previousMorphedPosition(');
    expect(source).toContain(
      `let offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID] + ${previousOffset}u;`
    );
  });
});
