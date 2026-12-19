import { ComponentType, type ComponentTypeEnum } from '../../definitions/ComponentType';
import { CompositionType, type CompositionTypeEnum } from '../../definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { ShaderType, type ShaderTypeEnum } from '../../definitions/ShaderType';
import { TextureParameter } from '../../definitions/TextureParameter';
import { MutableMatrix44 } from '../../math/MutableMatrix44';
import { MutableScalar } from '../../math/MutableScalar';
import { MutableVector2 } from '../../math/MutableVector2';
import { MutableVector3 } from '../../math/MutableVector3';
import { MutableVector4 } from '../../math/MutableVector4';
import { VectorN } from '../../math/VectorN';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import { getSharedSampler, Sampler } from '../../textures/Sampler';
import {
  type FallbackTextureName,
  type InitialSamplerName,
  isTextureParamKind,
  type ParamBackend,
  type ParamDef,
  type ParamKind,
  type ParamStage,
  type TextureParamDef,
  type ValueParamDef,
} from './MaterialParams';

/**
 * Converts the parameter definitions of a material type schema into the `ShaderSemanticsInfo` records that the
 * material repository (memory layout), the shader program builders (declarations and accessors) and the material
 * inspector read.
 */

const COMPOSITION_AND_COMPONENT: Record<ParamKind, [CompositionTypeEnum, ComponentTypeEnum]> = {
  f32: [CompositionType.Scalar, ComponentType.Float],
  i32: [CompositionType.Scalar, ComponentType.Int],
  u32: [CompositionType.Scalar, ComponentType.UnsignedInt],
  bool: [CompositionType.Scalar, ComponentType.Bool],
  vec2: [CompositionType.Vec2, ComponentType.Float],
  vec3: [CompositionType.Vec3, ComponentType.Float],
  vec4: [CompositionType.Vec4, ComponentType.Float],
  mat4: [CompositionType.Mat4, ComponentType.Float],
  'f32[]': [CompositionType.ScalarArray, ComponentType.Float],
  'i32[]': [CompositionType.ScalarArray, ComponentType.Int],
  'mat4[]': [CompositionType.Mat4Array, ComponentType.Float],
  texture2d: [CompositionType.Texture2D, ComponentType.Int],
  textureCube: [CompositionType.TextureCube, ComponentType.Int],
  texture2dArray: [CompositionType.Texture2DArray, ComponentType.Int],
};

const STAGES: Record<ParamStage, ShaderTypeEnum> = {
  vertex: ShaderType.VertexShader,
  pixel: ShaderType.PixelShader,
  both: ShaderType.VertexAndPixelShader,
};

/** The number of scalars of one element of a value parameter kind. */
const ELEMENT_SIZES: Record<string, number> = {
  f32: 1,
  i32: 1,
  u32: 1,
  bool: 1,
  vec2: 2,
  vec3: 3,
  vec4: 4,
  mat4: 16,
  'f32[]': 1,
  'i32[]': 1,
  'mat4[]': 16,
};

function getFallbackTexture(engine: Engine, name: FallbackTextureName): AbstractTexture {
  const dummyTextures = engine.dummyTextures;
  switch (name) {
    case 'white':
      return dummyTextures.dummyWhiteTexture;
    case 'black':
      return dummyTextures.dummyBlackTexture;
    case 'blue':
      return dummyTextures.dummyBlueTexture;
    case 'zero':
      return dummyTextures.dummyZeroTexture;
    case 'anisotropy':
      return dummyTextures.dummyAnisotropyTexture;
    case 'blackCube':
      return dummyTextures.dummyBlackCubeTexture;
    case 'depthMomentArray':
      return dummyTextures.dummyDepthMomentTextureArray;
    case 'sheenLut':
      return dummyTextures.sheenLutTexture;
  }
}

function createInitialSampler(engine: Engine, name: InitialSamplerName): Sampler | undefined {
  switch (name) {
    case 'none':
      return undefined;
    case 'repeat':
      return new Sampler(engine, {
        magFilter: TextureParameter.Linear,
        minFilter: TextureParameter.Linear,
        wrapS: TextureParameter.Repeat,
        wrapT: TextureParameter.Repeat,
        wrapR: TextureParameter.Repeat,
        anisotropy: false,
      });
    case 'clamp':
      return getSharedSampler(engine, {
        minFilter: TextureParameter.Linear,
        magFilter: TextureParameter.Linear,
        wrapS: TextureParameter.ClampToEdge,
        wrapT: TextureParameter.ClampToEdge,
      });
  }
}

/**
 * Returns the array length of a value parameter (undefined for non-array kinds).
 */
export function resolveArrayLength(engine: Engine, def: ValueParamDef): number | undefined {
  if (def.arrayLength == null) {
    return undefined;
  }
  return typeof def.arrayLength === 'function' ? def.arrayLength(engine) : def.arrayLength;
}

function createInitialValue(engine: Engine, def: ValueParamDef, arrayLength: number | undefined) {
  const initial = typeof def.initial === 'function' ? def.initial(engine) : def.initial;
  const elementSize = ELEMENT_SIZES[def.kind];
  if (arrayLength != null) {
    const length = arrayLength * elementSize;
    const array = def.kind === 'i32[]' ? new Int32Array(length) : new Float32Array(length);
    if (typeof initial === 'number') {
      array.fill(initial);
    } else {
      array.set(initial.slice(0, length));
    }
    return new VectorN(array);
  }
  const values = typeof initial === 'number' ? [initial] : Array.from(initial);
  if (values.length !== elementSize) {
    throw new Error(`The initial value of a '${def.kind}' parameter must have ${elementSize} element(s).`);
  }
  switch (def.kind) {
    case 'vec2':
      return MutableVector2.fromCopyArray(values);
    case 'vec3':
      return MutableVector3.fromCopyArray(values);
    case 'vec4':
      return MutableVector4.fromCopyArray(values);
    case 'mat4':
      return MutableMatrix44.fromCopyArrayColumnMajor(values);
    default:
      return new MutableScalar(new Float32Array(values));
  }
}

/**
 * Returns whether a parameter is declared for the backend.
 */
export function isParamDeclaredFor(def: ParamDef, backend: ParamBackend): boolean {
  return def.backends == null || def.backends.includes(backend);
}

function createValueParamInfo(
  engine: Engine,
  name: string,
  def: ValueParamDef,
  backend: ParamBackend
): ShaderSemanticsInfo {
  const kind = def[backend]?.kind ?? def.kind;
  const [compositionType, componentType] = COMPOSITION_AND_COMPONENT[kind];
  const arrayLength = resolveArrayLength(engine, def);
  const info: ShaderSemanticsInfo = {
    semantic: name,
    compositionType: arrayLength != null ? COMPOSITION_AND_COMPONENT[def.kind][0] : compositionType,
    componentType,
    stage: STAGES[def.stage ?? 'pixel'],
    min: def.min ?? -Number.MAX_VALUE,
    max: def.max ?? Number.MAX_VALUE,
    soloDatum: def.solo ?? false,
    isInternalSetting: def.internal ?? false,
    isHiddenInEditor: def.hidden ?? false,
    initialValue: createInitialValue(engine, def, arrayLength),
  };
  if (def.step != null) {
    info.valueStep = def.step;
  }
  if (arrayLength != null) {
    info.arrayLength = arrayLength;
  }
  if (def.uniform != null) {
    info.needUniformInDataTextureMode = def.uniform;
  }
  return info;
}

function createTextureParamInfo(
  engine: Engine,
  name: string,
  def: TextureParamDef,
  backend: ParamBackend,
  slot: number
): ShaderSemanticsInfo {
  const override = def[backend];
  const [compositionType, componentType] = COMPOSITION_AND_COMPONENT[def.kind];
  const initialValue: unknown[] = [slot, getFallbackTexture(engine, def.fallback)];
  // WebGPU bind groups bind a sampler for every texture, so a WebGPU texture never starts without one.
  const defaultSampler: InitialSamplerName = backend === 'webgpu' ? 'repeat' : 'none';
  const sampler = createInitialSampler(engine, override?.sampler ?? def.sampler ?? defaultSampler);
  if (sampler != null) {
    initialValue.push(sampler);
  }
  const info: ShaderSemanticsInfo = {
    semantic: name,
    compositionType,
    componentType,
    stage: STAGES[def.stage ?? 'pixel'],
    min: def.min ?? -Number.MAX_VALUE,
    max: def.max ?? Number.MAX_VALUE,
    isInternalSetting: override?.internal ?? def.internal ?? false,
    isHiddenInEditor: def.hidden ?? false,
    initialValue,
  };
  if (def.colorSpace != null) {
    info.colorSpace = def.colorSpace;
  }
  return info;
}

/**
 * Creates the `ShaderSemanticsInfo` of a parameter for the backend.
 *
 * @param textureSlot - The slot of a texture parameter (WebGL2 texture unit, WebGPU binding), which the material type
 *   variant assigns. -1 lets `AbstractMaterialContent.setShaderSemanticsInfoArray` pick a free slot.
 */
export function createShaderSemanticsInfo(
  engine: Engine,
  name: string,
  def: ParamDef,
  backend: ParamBackend,
  textureSlot = -1
): ShaderSemanticsInfo {
  if (isTextureParamKind(def.kind)) {
    return createTextureParamInfo(engine, name, def as TextureParamDef, backend, textureSlot);
  }
  return createValueParamInfo(engine, name, def as ValueParamDef, backend);
}

/** The number of scalars of a value parameter (all elements of an array parameter). */
export function getValueParamScalarCount(kind: ParamKind, arrayLength: number | undefined): number {
  return (ELEMENT_SIZES[kind] ?? 0) * (arrayLength ?? 1);
}
