import { ComponentType } from '../../foundation/definitions/ComponentType';
import { CompositionType } from '../../foundation/definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../../foundation/definitions/ShaderSemanticsInfo';
import { getTextureAndSamplerNames } from '../../foundation/helpers/ShaderHelper';
import { Logger } from '../../foundation/misc/Logger';
import {
  getGlobalPropertyOffset,
  getMaterialPropertyOffsets,
  getShaderPropertyFetch,
  getShaderPropertyStrides,
  type ShaderPropertyStrides,
} from '../../foundation/renderer/ShaderPropertyLayout';
import type { Engine } from '../../foundation/system/Engine';

/**
 * Generates the WGSL accessors (`get_<semantic>(instanceId, idxOfArray)`) of material and
 * global properties, which read the storage buffer of WebGPU at the location described by
 * {@link ShaderPropertyLayout}. Textures are declared as bindings instead.
 */

/**
 * Where the property of the current instance starts, as WGSL expressions.
 */
type WgslPropertyBase = {
  /** Start of the property, in vec4 units. */
  vec4: string;
  /** Start of the property, in scalars. */
  scalar: string;
  /** Index of the instance within the property's data. */
  instance: string;
};

/**
 * Returns the WGSL statements that compute `vec4_idx` (and `scalar_idx` for arrays).
 */
function getIndexStatements(strides: ShaderPropertyStrides, base: WgslPropertyBase): string {
  const { vec4Size, scalarSize, instanceSize, instanceSizeInScalar } = strides;
  if (!strides.isArray) {
    return `  let vec4_idx: u32 = ${base.vec4} + ${instanceSize}u * ${base.instance};\n`;
  }
  return (
    `  let vec4_idx: u32 = ${base.vec4} + ${instanceSize} * ${base.instance} + ${vec4Size}u * idxOfArray;\n` +
    `  let scalar_idx: u32 = ${base.scalar} + ${instanceSizeInScalar} * ${base.instance} + ${scalarSize}u * idxOfArray;\n`
  );
}

/**
 * Returns the declaration of a scalar `val` converted from the fetched float.
 */
function getScalarValueStatement(info: ShaderSemanticsInfo, fetched: string): string {
  switch (info.componentType) {
    case ComponentType.Int:
      return `  let val = i32(${fetched});`;
    case ComponentType.UnsignedInt:
      return `  let val = u32(${fetched});`;
    case ComponentType.Bool:
      return `  let val = ${fetched} >= 0.5;`;
    default:
      return `  let val = ${fetched};`;
  }
}

/**
 * Returns the WGSL statements that fetch the property into `val`.
 */
function getFetchStatements(info: ShaderSemanticsInfo, returnType: string): string {
  const fetch = getShaderPropertyFetch(info.compositionType);
  if (fetch == null) {
    return '';
  }
  const call = `${fetch.functionName}(${fetch.index})`;
  switch (info.compositionType) {
    case CompositionType.Vec3:
      return `  let col0 = ${call};\n  let val = ${returnType}(col0.xyz);`;
    case CompositionType.Vec2:
      return `  let col0 = ${call};\n  let val = ${returnType}(col0.xy);`;
    case CompositionType.Scalar:
      return `  let col0 = ${call};\n${getScalarValueStatement(info, 'col0.x')}`;
    case CompositionType.ScalarArray:
      return `  let col0 = ${call};\n${getScalarValueStatement(info, 'col0')}`;
    default:
      return `  let val = ${call};\n`;
  }
}

/**
 * Returns the texture binding of a texture property. Its sampler is declared by the shader program builder
 * (`applyWgslSamplerAssignment`), since textures whose samplers sample identically share one.
 */
function getTextureBindings(info: ShaderSemanticsInfo, methodName: string): string {
  let textureType = 'texture_2d<f32>';
  if (info.compositionType === CompositionType.TextureCube) {
    textureType = 'texture_cube<f32>';
  } else if (info.compositionType === CompositionType.Texture2DArray) {
    textureType = 'texture_2d_array<f32>';
  }
  const { textureName } = getTextureAndSamplerNames(methodName);
  return `
@group(1) @binding(${info.initialValue[0]}) var ${textureName}: ${textureType};
`;
}

/**
 * Returns the accessor of a non-texture property.
 *
 * @param info - The property
 * @param getAccessorHead - Returns the declarations before the function and its first statements
 * @param base - Where the property of the current instance starts
 */
function getPropertyAccessor(
  info: ShaderSemanticsInfo,
  getAccessorHead: (returnType: string, methodName: string, indexStatements: string) => string,
  base: WgslPropertyBase
): string {
  const returnType = info.compositionType.toWGSLType(info.componentType);
  const methodName = info.semantic.replace('.', '_');
  const indexStatements = getIndexStatements(getShaderPropertyStrides(info), base);
  return `${getAccessorHead(returnType, methodName, indexStatements)}${getFetchStatements(info, returnType)}
  return val;
}
`;
}

/**
 * Returns the WGSL accessor (or texture bindings) of a material property.
 * The instance ID is the material's SID.
 */
export function getWgslMaterialPropertyAccessor(
  engine: Engine,
  materialTypeName: string,
  info: ShaderSemanticsInfo
): string {
  const methodName = info.semantic.replace('.', '_');
  if (CompositionType.isTexture(info.compositionType)) {
    return getTextureBindings(info, methodName);
  }

  const offsets = getMaterialPropertyOffsets(engine, materialTypeName, info.semantic);
  const materialCountPerBufferView = engine.materialRepository._getMaterialCountPerBufferView(materialTypeName)!;

  // Module-scope const: a var<function> array is initialized on every call, which is expensive when the material
  // type spans many buffer views.
  const offsetsName = `rnOffsets_${methodName}`;
  const offsetsStr = `const ${offsetsName}: array<u32, ${offsets.length}> = array<u32, ${offsets.length}>(${offsets.map(offset => `${offset}u`).join(', ')});`;

  return getPropertyAccessor(
    info,
    (returnType, methodName, indexStatements) => `
${offsetsStr}
fn get_${methodName}(instanceId: u32, idxOfArray: u32) -> ${returnType} {
  let instanceIdOfBufferViews = instanceId / ${materialCountPerBufferView};
  let instanceIdInBufferView = instanceId % ${materialCountPerBufferView};
${indexStatements}
`,
    {
      vec4: `${offsetsName}[instanceIdOfBufferViews]`,
      scalar: `${offsetsName}[instanceIdOfBufferViews] * 4`,
      instance: 'instanceIdInBufferView',
    }
  );
}

/**
 * Returns the WGSL accessor (or texture bindings) of a global property.
 */
export function getWgslGlobalPropertyAccessor(engine: Engine, info: ShaderSemanticsInfo): string {
  const methodName = info.semantic.replace('.', '_');
  if (CompositionType.isTexture(info.compositionType)) {
    return getTextureBindings(info, methodName);
  }

  const offset = getGlobalPropertyOffset(engine, info.semantic);
  if (offset === -1) {
    Logger.default.error('Could not get the location offset of the property.');
  }

  return getPropertyAccessor(
    info,
    (returnType, methodName, indexStatements) => `
fn get_${methodName}(instanceId: u32, idxOfArray: u32) -> ${returnType} {
${indexStatements}
`,
    {
      vec4: `${offset}u`,
      scalar: `${offset * 4}`,
      instance: 'instanceId',
    }
  );
}
