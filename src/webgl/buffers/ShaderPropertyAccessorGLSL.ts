import { ComponentType } from '../../foundation/definitions/ComponentType';
import { CompositionType, type CompositionTypeEnum } from '../../foundation/definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../../foundation/definitions/ShaderSemanticsInfo';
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
 * Generates the GLSL accessors (`get_<semantic>(instanceId, idxOfArray)`) of material and
 * global properties for the data texture mode of WebGL2.
 *
 * Properties that need a uniform (textures and `needUniformInDataTextureMode`) are read from
 * `u_<semantic>`; the others are fetched from the data texture at the location described by
 * {@link ShaderPropertyLayout}.
 */

/**
 * Where the property of the current instance starts, as GLSL expressions.
 */
type GlslPropertyBase = {
  /** Start of the property, in vec4 units. */
  vec4: string;
  /** Start of the property, in scalars. */
  scalar: string;
  /** Index of the instance within the property's data. */
  instance: string;
};

/** Declarations of `val` for the types that are fetched without a conversion. */
const GLSL_VALUE_DECLARATIONS: ReadonlyMap<CompositionTypeEnum, string> = new Map<CompositionTypeEnum, string>([
  [CompositionType.Vec4, 'highp vec4'],
  [CompositionType.Vec4Array, 'highp vec4'],
  [CompositionType.Vec3Array, 'vec3'],
  [CompositionType.Vec2Array, 'highp vec2'],
  [CompositionType.Mat4, 'mat4'],
  [CompositionType.Mat4Array, 'mat4'],
  [CompositionType.Mat3, 'mat3'],
  [CompositionType.Mat3Array, 'mat3'],
  [CompositionType.Mat2, 'mat2'],
  [CompositionType.Mat2Array, 'mat2'],
  [CompositionType.Mat4x3Array, 'mat4x3'],
]);

/**
 * Returns the GLSL statements that compute `vec4_idx` (and `scalar_idx` for arrays).
 */
function getIndexStatements(strides: ShaderPropertyStrides, base: GlslPropertyBase): string {
  const { vec4Size, scalarSize, instanceSize, instanceSizeInScalar } = strides;
  if (!strides.isArray) {
    return `int vec4_idx = ${base.vec4} + ${instanceSize} * ${base.instance};\n`;
  }
  return (
    `int vec4_idx = ${base.vec4} + ${instanceSize} * ${base.instance} + ${vec4Size} * int(idxOfArray);\n` +
    `int scalar_idx = ${base.scalar} + ${instanceSizeInScalar} * ${base.instance} + ${scalarSize} * int(idxOfArray);\n`
  );
}

/**
 * Returns the declaration of a scalar `val` converted from the fetched float.
 */
function getScalarValueStatement(info: ShaderSemanticsInfo, fetched: string): string {
  if (info.componentType === ComponentType.Int) {
    return `        int val = int(${fetched});`;
  }
  if (info.componentType === ComponentType.Bool) {
    return `        bool val = bool(${fetched});`;
  }
  return `       float val = ${fetched};`;
}

/**
 * Returns the GLSL statements that fetch the property into `val`.
 */
function getFetchStatements(info: ShaderSemanticsInfo): string {
  const fetch = getShaderPropertyFetch(info.compositionType);
  if (fetch == null) {
    return '';
  }
  const call = `${fetch.functionName}(${fetch.index})`;
  // Integer vectors are fetched as floats and converted.
  const intPrefix = info.componentType === ComponentType.Int ? 'i' : '';
  switch (info.compositionType) {
    case CompositionType.Vec3:
      return `        vec4 col0 = ${call};\n        highp ${intPrefix}vec3 val = ${intPrefix}vec3(col0.xyz);`;
    case CompositionType.Vec2:
      return `        highp vec4 col0 = ${call};\n        highp ${intPrefix}vec2 val = ${intPrefix}vec2(col0.xy);`;
    case CompositionType.Scalar:
      return `        vec4 col0 = ${call};\n${getScalarValueStatement(info, 'col0.x')}`;
    case CompositionType.ScalarArray:
      return `        float col0 = ${call};\n${getScalarValueStatement(info, 'col0')}`;
    default:
      return `        ${GLSL_VALUE_DECLARATIONS.get(info.compositionType)} val = ${call};\n`;
  }
}

/**
 * Returns the accessor of a property.
 *
 * @param info - The property
 * @param getFetchedAccessorHead - Returns the declarations before the function and the first statements of
 *   its body, used when the property is fetched from the data texture
 * @param base - Where the property of the current instance starts
 */
function getPropertyAccessor(
  info: ShaderSemanticsInfo,
  getFetchedAccessorHead: (returnType: string, methodName: string, indexStatements: string) => string,
  base: GlslPropertyBase
): string {
  const returnType = info.compositionType.getGlslStr(info.componentType);
  const isTexture = CompositionType.isTexture(info.compositionType);
  const methodName = info.semantic.replace('.', '_');

  // Uniform variable of textures and of the properties that must be uniforms
  let varDef = '';
  if (info.needUniformInDataTextureMode || isTexture) {
    const varIndexStr = info.arrayLength ? `[${info.arrayLength}]` : '';
    varDef = `  uniform ${returnType} u_${methodName}${varIndexStr};\n`;
  }
  if (isTexture) {
    return varDef;
  }

  if (info.needUniformInDataTextureMode) {
    const varIndexStr = info.arrayLength ? '[idxOfArray]' : '';
    return `${varDef}
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  return u_${methodName}${varIndexStr};
}
`;
  }

  const indexStatements = getIndexStatements(getShaderPropertyStrides(info), base);
  return `${varDef}\n${getFetchedAccessorHead(returnType, methodName, indexStatements)}${getFetchStatements(info)}
  return val;
}
`;
}

/**
 * Returns the GLSL accessor of a material property.
 * The instance ID is the material's SID.
 */
export function getGlslMaterialPropertyAccessor(
  engine: Engine,
  materialTypeName: string,
  info: ShaderSemanticsInfo
): string {
  const offsets = getMaterialPropertyOffsets(engine, materialTypeName, info.semantic);
  const materialCountPerBufferView = engine.materialRepository._getMaterialCountPerBufferView(materialTypeName)!;
  const methodName = info.semantic.replace('.', '_');

  // Global const: a local array initializer runs on every call, which is expensive when the material type spans
  // many buffer views.
  const offsetsName = `rnOffsets_${methodName}`;
  const offsetsStr = `const int ${offsetsName}[${offsets.length}] = int[${offsets.length}](${offsets.join(', ')});`;

  return getPropertyAccessor(
    info,
    (returnType, methodName, indexStatements) => `
${offsetsStr}
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  uint instanceId = _instanceId;
  uint instanceIdOfBufferViews = instanceId / ${materialCountPerBufferView}u;
  uint instanceIdInBufferView = instanceId % ${materialCountPerBufferView}u;
  ${indexStatements}
  `,
    {
      vec4: `${offsetsName}[instanceIdOfBufferViews]`,
      scalar: `${offsetsName}[instanceIdOfBufferViews] * 4`,
      instance: 'int(instanceIdInBufferView)',
    }
  );
}

/**
 * Returns the GLSL accessor of a global property.
 */
export function getGlslGlobalPropertyAccessor(engine: Engine, info: ShaderSemanticsInfo): string {
  const offset = getGlobalPropertyOffset(engine, info.semantic);
  if (offset === -1) {
    Logger.default.error('Could not get the location offset of the property.');
  }

  return getPropertyAccessor(
    info,
    (returnType, methodName, indexStatements) => `
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  int instanceId = int(_instanceId);
  ${indexStatements}
  `,
    {
      vec4: `${offset}`,
      scalar: `${offset * 4}`,
      instance: 'instanceId',
    }
  );
}
