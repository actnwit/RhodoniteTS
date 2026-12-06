import { expect, test } from 'vitest';
import type { ShaderSemanticsName } from '../../foundation/definitions/ShaderSemantics';
import {
  getGlslGlobalPropertyAccessor,
  getGlslMaterialPropertyAccessor,
} from '../../webgl/buffers/ShaderPropertyAccessorGLSL';
import {
  getWgslGlobalPropertyAccessor,
  getWgslMaterialPropertyAccessor,
} from '../../webgpu/buffers/ShaderPropertyAccessorWGSL';
import { ComponentType, type ComponentTypeEnum } from '../definitions/ComponentType';
import { CompositionType, type CompositionTypeEnum } from '../definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../definitions/ShaderSemanticsInfo';
import { ShaderType } from '../definitions/ShaderType';
import type { Engine } from '../system/Engine';

const MATERIAL_TYPE_NAME = 'TestMaterial';
/** Offsets of the property in each buffer view of the material type, in vec4 units. */
const MATERIAL_OFFSETS = [3, 40, 77];
const MATERIAL_COUNT_PER_BUFFER_VIEW = 17;
const GLOBAL_OFFSET = 5;

/** The parts of the engine that the shader property accessor generators read. */
const engine = {
  materialRepository: {
    getLocationOffsetOfMemberOfMaterial: () => MATERIAL_OFFSETS,
    _getMaterialCountPerBufferView: () => MATERIAL_COUNT_PER_BUFFER_VIEW,
  },
  globalDataRepository: {
    getLocationOffsetOfProperty: () => GLOBAL_OFFSET,
  },
} as unknown as Engine;

const generators: { name: string; generate: (info: ShaderSemanticsInfo) => string }[] = [
  {
    name: 'GLSL material',
    generate: info => getGlslMaterialPropertyAccessor(engine, MATERIAL_TYPE_NAME, info),
  },
  {
    name: 'GLSL global',
    generate: info => getGlslGlobalPropertyAccessor(engine, info),
  },
  {
    name: 'WGSL material',
    generate: info => getWgslMaterialPropertyAccessor(engine, MATERIAL_TYPE_NAME, info),
  },
  {
    name: 'WGSL global',
    generate: info => getWgslGlobalPropertyAccessor(engine, info),
  },
];

const ALL_COMPONENT_TYPES = [ComponentType.Float, ComponentType.Int, ComponentType.UnsignedInt, ComponentType.Bool];

/**
 * Property types to generate accessors for. The component type only changes the generated code of
 * scalars and vectors, so the other composition types are generated for floats only.
 */
const CASES: { compositionType: CompositionTypeEnum; componentTypes: ComponentTypeEnum[] }[] = [
  { compositionType: CompositionType.Scalar, componentTypes: ALL_COMPONENT_TYPES },
  { compositionType: CompositionType.Vec2, componentTypes: ALL_COMPONENT_TYPES },
  { compositionType: CompositionType.Vec3, componentTypes: ALL_COMPONENT_TYPES },
  { compositionType: CompositionType.Vec4, componentTypes: ALL_COMPONENT_TYPES },
  { compositionType: CompositionType.Mat2, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.Mat3, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.Mat4, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.ScalarArray, componentTypes: ALL_COMPONENT_TYPES },
  { compositionType: CompositionType.Vec2Array, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.Vec3Array, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.Vec4Array, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.Mat2Array, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.Mat3Array, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.Mat4Array, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.Mat4x3Array, componentTypes: [ComponentType.Float] },
  { compositionType: CompositionType.Texture2D, componentTypes: [ComponentType.Int] },
  { compositionType: CompositionType.TextureCube, componentTypes: [ComponentType.Int] },
  { compositionType: CompositionType.Texture2DArray, componentTypes: [ComponentType.Int] },
  { compositionType: CompositionType.Texture2DShadow, componentTypes: [ComponentType.Int] },
];

function createInfo(
  compositionType: CompositionTypeEnum,
  componentType: ComponentTypeEnum,
  options: { arrayLength?: number; needUniformInDataTextureMode?: boolean }
): ShaderSemanticsInfo {
  return {
    semantic: `test.${compositionType.str}_${componentType.str}` as ShaderSemanticsName,
    compositionType,
    componentType,
    stage: ShaderType.PixelShader,
    min: 0,
    max: 1,
    initialValue: [2],
    ...options,
  };
}

function* variants() {
  for (const { compositionType, componentTypes } of CASES) {
    for (const componentType of componentTypes) {
      if (CompositionType.isArray(compositionType)) {
        yield createInfo(compositionType, componentType, { arrayLength: 3 });
        yield createInfo(compositionType, componentType, {});
        yield createInfo(compositionType, componentType, { arrayLength: 3, needUniformInDataTextureMode: true });
      } else {
        yield createInfo(compositionType, componentType, {});
        if (!CompositionType.isTexture(compositionType)) {
          yield createInfo(compositionType, componentType, { needUniformInDataTextureMode: true });
        }
      }
    }
  }
}

test('generates the same GLSL and WGSL property accessors', async () => {
  const sections: string[] = [];
  for (const info of variants()) {
    const title = `${info.compositionType.str}<${info.componentType.str}> arrayLength=${info.arrayLength ?? '-'} needUniform=${info.needUniformInDataTextureMode ?? false}`;
    for (const { name, generate } of generators) {
      sections.push(`==== ${name}: ${title}\n${generate(info)}`);
    }
  }
  await expect(`${sections.join('\n')}\n`).toMatchFileSnapshot('./__snapshots__/ShaderPropertyLayout.test.ts.txt');
});
