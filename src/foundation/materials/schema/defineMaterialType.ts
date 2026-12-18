import type { ShaderityObject } from 'shaderity';
import type { Count } from '../../../types/CommonTypes';
import { ComponentType } from '../../definitions/ComponentType';
import { CompositionType } from '../../definitions/CompositionType';
import { RenderBackend } from '../../definitions/RenderBackend';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { TextureParameter } from '../../definitions/TextureParameter';
import { createMaterial } from '../../helpers/materials/createMaterial';
import type { IAnimatedValue } from '../../math/IAnimatedValue';
import type { IMatrix44 } from '../../math/IMatrix';
import type { IVector2, IVector3, IVector4 } from '../../math/IVector';
import { Scalar_ } from '../../math/Scalar';
import { Err, Ok, type Result } from '../../misc/Result';
import type { Engine } from '../../system/Engine';
import { AbstractTexture } from '../../textures/AbstractTexture';
import { getSharedSampler, Sampler } from '../../textures/Sampler';
import { CustomMaterialContent, type CustomMaterialContentInit } from '../contents/CustomMaterialContent';
import type { Material, MaterialTypeRuntime } from '../core/Material';
import type { ShaderVariable } from '../core/MaterialTypes';
import {
  isTextureParamKind,
  type ParamBackend,
  type ParamDef,
  type ParamHandle,
  type ParamKind,
  type ParamValueOf,
  type TextureBinding,
} from './MaterialParams';
import { createShaderSemanticsInfo, isParamDeclaredFor } from './MaterialSemantics';

/**
 * Material type schemas: a material type is declared once in TypeScript, and its typed API (handles, the
 * `material.params` object, the per-variant types) and its shader data (the `ShaderSemanticsInfo` records from which
 * the shader declarations and the memory layout are generated) are derived from that declaration.
 *
 * ```ts
 * const Unlit = defineMaterialType({
 *   name: 'Unlit',
 *   shaders: () => ({ webgl: { vertex, pixel }, webgpu: { vertex, pixel } }),
 *   features: { vertexColor: { define: 'RN_USE_VERTEX_COLOR', default: false } },
 *   params: {
 *     baseColorFactor: param.vec4([1, 1, 1, 1]),
 *     vertexColorStrength: param.f32(1, { when: 'vertexColor' }),
 *   },
 * });
 *
 * const material = Unlit.create(engine, { features: { vertexColor: true } });
 * material.params.baseColorFactor = [1, 0, 0, 1];
 * material.params.vertexColorStrength = 0.5; // a type error without `vertexColor: true`
 * setParam(material, Unlit.p.baseColorFactor, [0, 1, 0, 1]); // the fast path
 * ```
 */

/** A shader variant switch of a material type. */
export type MaterialFeatureDef = {
  /** The shader define(s) the feature adds. */
  readonly define?: string | readonly string[];
  /** Whether the feature is enabled when the options do not mention it. */
  readonly default: boolean;
  /**
   * Whether the engine supports the feature; when it returns false the feature stays disabled. The parameters of a
   * feature with this check are optional in the types even when the options enable it.
   */
  readonly available?: (engine: Engine) => boolean;
  /** Called when a material is created with the feature enabled (e.g. to load a lookup texture on demand). */
  readonly onEnable?: (engine: Engine) => void;
};

/** A parameter definition of a schema: a parameter definition and the features that declare it. */
export type SchemaParamDef = ParamDef & {
  /**
   * The feature(s) whose shader code declares the parameter; the parameter exists when any of them is enabled.
   * Parameters without `when` always exist.
   */
  readonly when?: string | readonly string[];
};

/** The shaders of a material type, per backend. Undefined shaders belong to a backend excluded at build time. */
export type MaterialTypeShaders = {
  readonly webgl: { readonly vertex: ShaderityObject | undefined; readonly pixel: ShaderityObject | undefined };
  readonly webgpu: { readonly vertex: ShaderityObject | undefined; readonly pixel: ShaderityObject | undefined };
};

/**
 * A material content class of a material type: a {@link CustomMaterialContent} subclass that adds rendering hooks
 * (for example, parameters the material sets from a camera before it is drawn).
 */
export type MaterialTypeContentClass = new (engine: Engine, init: CustomMaterialContentInit) => CustomMaterialContent;

/** The declaration of a material type. */
export type MaterialTypeSchema = {
  /** The name of the material type; materials are registered as `<name>_<additionalName>_<variant>`. */
  readonly name: string;
  /**
   * Returns the shaders. A factory, because backend-gated shader imports must not be read at module top level
   * (see the tree-shaking rules); it is called when a material is created.
   */
  readonly shaders: () => MaterialTypeShaders;
  /** The shader defines of every variant. */
  readonly defines?: readonly string[];
  readonly features: { readonly [name: string]: MaterialFeatureDef };
  /** The parameters, in the order of their memory layout. */
  readonly params: { readonly [name: string]: SchemaParamDef };
  /**
   * The features that make the material lit, skinned and morphed (the material content flags); `true` sets a flag
   * for every material of the type.
   */
  readonly flags?: {
    readonly lighting?: string | true;
    readonly skinning?: string | true;
    readonly morphing?: string | true;
  };
  /** The material content class of the materials. Defaults to {@link CustomMaterialContent}. */
  readonly content?: MaterialTypeContentClass;
};

/** The options of a material type's features: `true` / `false` enable / disable a feature, omitted ones use the default. */
export type FeatureOptions<S extends MaterialTypeSchema> = { readonly [F in keyof S['features']]?: boolean };

/** The options of `create`. */
export type CreateMaterialOptions<O> = {
  /** Enables / disables the features of the material type. */
  readonly features?: O;
  /** A suffix of the material type name, to register a separate material type (and memory) for these materials. */
  readonly additionalName?: string;
  /** The number of materials per buffer view of the material type. Defaults to `Config.materialCountPerBufferView`. */
  readonly maxInstancesNumber?: Count;
};

type DefaultPresence<D> = D extends { readonly default: true }
  ? 'on'
  : D extends { readonly default: false }
    ? 'off'
    : 'maybe';

type OptionPresence<V, D> = [V] extends [true]
  ? 'on'
  : [V] extends [false]
    ? 'off'
    : [V] extends [undefined]
      ? DefaultPresence<D>
      : 'maybe';

/** Whether a feature is enabled for the options O: on, off, or not known at compile time. */
type FeaturePresence<S extends MaterialTypeSchema, O, F> = F extends keyof S['features']
  ? S['features'][F] extends { readonly available: (engine: Engine) => boolean }
    ? OptionPresence<F extends keyof O ? O[F] : undefined, S['features'][F]> extends 'off'
      ? 'off'
      : 'maybe'
    : OptionPresence<F extends keyof O ? O[F] : undefined, S['features'][F]>
  : 'maybe';

type AnyOf<P> = 'on' extends P ? 'on' : [P] extends ['off'] ? 'off' : 'maybe';

type WhenOf<D> = D extends { readonly when: infer W } ? (W extends readonly (infer U)[] ? U : W) : never;

type ParamPresence<S extends MaterialTypeSchema, O, D> = (
  [WhenOf<D>] extends [never]
    ? 'on'
    : AnyOf<FeaturePresence<S, O, WhenOf<D>>>
) extends infer P
  ? D extends { readonly backends: readonly ParamBackend[] }
    ? P extends 'off'
      ? 'off'
      : 'maybe'
    : P
  : never;

/** The names of the parameters an application sets (not the engine-owned ones). */
type MaterialParamName<S extends MaterialTypeSchema> = {
  [K in keyof S['params']]: S['params'][K] extends { readonly owner: 'engine' } ? never : K;
}[keyof S['params']];

/**
 * The typed parameters of a material created with the feature options O. Parameters that exist in every material
 * of the variant are required; parameters that exist only for some engines or backends are optional; parameters of
 * disabled features are absent.
 */
export type MaterialParamsOf<S extends MaterialTypeSchema, O> = {
  -readonly [K in MaterialParamName<S> as ParamPresence<S, O, S['params'][K]> extends 'on' ? K : never]: ParamValueOf<
    S['params'][K]['kind']
  >;
} & {
  -readonly [K in MaterialParamName<S> as ParamPresence<S, O, S['params'][K]> extends 'maybe' ? K : never]?:
    | ParamValueOf<S['params'][K]['kind']>
    | undefined;
};

/** A material created from a material type schema, with its typed parameters. */
export type TypedMaterial<P> = Material & { readonly params: P };

/**
 * The material of a material type whose features are chosen at run time, as the `create*Material` factories return:
 * the parameters of the features are optional, the others required. Use it to type a field that holds such a material.
 */
export type MaterialOfType<T extends { readonly schema: MaterialTypeSchema }> = TypedMaterial<
  MaterialParamsOf<T['schema'], FeatureOptions<T['schema']>>
>;

/** The handles of the parameters an application sets. */
export type MaterialParamHandles<S extends MaterialTypeSchema> = {
  readonly [K in MaterialParamName<S>]: ParamHandle<S['params'][K]['kind']>;
};

/** A material type declared with {@link defineMaterialType}. */
export type MaterialType<S extends MaterialTypeSchema> = {
  readonly name: S['name'];
  readonly schema: S;
  /** The handles of the parameters, for {@link setParam} / {@link getParam}. */
  readonly p: MaterialParamHandles<S>;
  /**
   * Creates a material. The features given as literals decide which parameters the material's type has.
   * @param engine - The engine
   * @param options - The features and the registration options
   */
  create<const O extends FeatureOptions<S> = {}>(
    engine: Engine,
    options?: CreateMaterialOptions<O>
  ): TypedMaterial<MaterialParamsOf<S, O>>;
  /**
   * Returns which features a material of this type is created with for the options (after the defaults and the
   * availability checks).
   */
  resolveFeatures(engine: Engine, features?: FeatureOptions<S>): Record<keyof S['features'] & string, boolean>;
};

type HandleInternal = ParamHandle & {
  /** The material type the handle belongs to. */
  readonly _type: MaterialTypeRuntime;
};

/** The value read back from a parameter. */
export type ParamReadOf<K extends ParamKind> = K extends 'f32' | 'i32' | 'u32'
  ? number
  : K extends 'bool'
    ? boolean
    : K extends 'vec2'
      ? IVector2
      : K extends 'vec3'
        ? IVector3
        : K extends 'vec4'
          ? IVector4
          : K extends 'mat4'
            ? IMatrix44
            : K extends 'f32[]' | 'i32[]' | 'mat4[]'
              ? ArrayLike<number>
              : { readonly texture: AbstractTexture; readonly sampler: Sampler | undefined };

function getBackend(engine: Engine): ParamBackend {
  return engine.renderBackend === RenderBackend.WebGPU ? 'webgpu' : 'webgl';
}

function getWhenList(def: SchemaParamDef): readonly string[] | undefined {
  if (def.when == null) {
    return undefined;
  }
  return typeof def.when === 'string' ? [def.when] : def.when;
}

function validateSchema(schema: MaterialTypeSchema) {
  for (const [name, def] of Object.entries(schema.params)) {
    const when = getWhenList(def);
    if (when != null && when.length === 0) {
      // An empty list would make the parameter absent at run time but required in the types.
      throw new Error(
        `Material type '${schema.name}': parameter '${name}' has an empty 'when' list; omit 'when' for a parameter that always exists.`
      );
    }
    for (const feature of when ?? []) {
      if (schema.features[feature] == null) {
        throw new Error(
          `Material type '${schema.name}': parameter '${name}' refers to an unknown feature '${feature}'.`
        );
      }
    }
  }
  for (const [flag, feature] of Object.entries(schema.flags ?? {})) {
    if (typeof feature === 'string' && schema.features[feature] == null) {
      throw new Error(`Material type '${schema.name}': flag '${flag}' refers to an unknown feature '${feature}'.`);
    }
  }
}

function getVariable(material: Material, name: string): ShaderVariable | undefined {
  const info = material._allFieldsInfo.get(name);
  if (info == null) {
    return undefined;
  }
  if (info.soloDatum) {
    return material._getSoloDatumVariable(name);
  }
  return material._allFieldVariables.get(name);
}

function checkHandle(material: Material, handle: ParamHandle): void {
  if (material._materialType !== (handle as HandleInternal)._type) {
    throw new Error(
      `The parameter '${handle.name}' of the material type '${(handle as HandleInternal)._type.name}' was used with a material of another type (${material._materialType?.name ?? material.materialTypeName}).`
    );
  }
}

function missingParamError(material: Material, name: string): Error {
  return new Error(
    `The material '${material.materialTypeName}' has no parameter '${name}': the feature that declares it is disabled or the backend does not use it.`
  );
}

/** The largest integer magnitude a 32-bit float stores exactly. */
const MAX_EXACT_FLOAT32_INTEGER = 2 ** 24;

function isArrayLikeOfLength(value: unknown): value is ArrayLike<unknown> {
  if (value == null || typeof value !== 'object' || value instanceof DataView) {
    return false;
  }
  const length = (value as { length?: unknown }).length;
  return typeof length === 'number' && Number.isInteger(length) && length >= 0;
}

function getSourceArray(value: unknown): ArrayLike<unknown> {
  // Arrays, typed arrays (not DataView) and other indexed array-likes, or a Rhodonite math object (its `_v`).
  const source = isArrayLikeOfLength(value) ? value : (value as { _v?: unknown } | null | undefined)?._v;
  if (!isArrayLikeOfLength(source)) {
    throw new TypeError(
      'A vector, matrix or array parameter needs an array, a typed array or a Rhodonite math object.'
    );
  }
  return source;
}

function checkNumber(kind: ParamKind, element: unknown): number {
  if (typeof element !== 'number') {
    throw new TypeError(`A ${kind} parameter needs numbers.`);
  }
  if (kind === 'i32' || kind === 'u32') {
    const min = kind === 'u32' ? 0 : -MAX_EXACT_FLOAT32_INTEGER;
    if (!Number.isInteger(element) || element < min || element > MAX_EXACT_FLOAT32_INTEGER) {
      throw new TypeError(
        `A ${kind} parameter needs an integer in [${min}, ${MAX_EXACT_FLOAT32_INTEGER}] (it is stored as a float), but ${element} was given.`
      );
    }
  }
  return element;
}

/**
 * Writes a value into the memory of a parameter. The whole value is validated before anything is written, so a
 * failure leaves the parameter unchanged. A change is detected by reading the stored element back, so a value that
 * rounds to the stored one (e.g. a float64 written into a float32) does not count as a change.
 */
function writeValue(target: Float32Array | Int32Array, kind: ParamKind, value: unknown): boolean {
  let elements: ArrayLike<number>;
  if (kind === 'bool') {
    if (typeof value !== 'boolean') {
      throw new TypeError('A bool parameter needs a boolean.');
    }
    elements = [value ? 1 : 0];
  } else if (kind === 'f32' || kind === 'i32' || kind === 'u32') {
    elements = [checkNumber(kind, value)];
  } else {
    const source = getSourceArray(value);
    const isArrayKind = kind === 'f32[]' || kind === 'i32[]' || kind === 'mat4[]';
    if (!isArrayKind && source.length < target.length) {
      throw new TypeError(`A ${kind} parameter needs ${target.length} numbers, but ${source.length} were given.`);
    }
    const length = Math.min(source.length, target.length);
    const checked = new Array<number>(length);
    for (let i = 0; i < length; i++) {
      checked[i] = checkNumber(kind, source[i]);
    }
    elements = checked;
  }
  let changed = false;
  for (let i = 0; i < elements.length; i++) {
    const before = target[i];
    target[i] = elements[i];
    if (!Object.is(target[i], before)) {
      changed = true;
    }
  }
  return changed;
}

/**
 * Sets a parameter of a material through its handle. This is the fast path of the typed API: the value is written
 * straight into the material's memory, without a lookup of the parameter definition by name or a pipeline state
 * update. Texture parameters bind the texture and the sampler (a bare texture uses a shared linear, repeating
 * sampler) and never change the alpha mode.
 *
 * @param material - A material of the handle's material type
 * @param handle - The parameter (e.g. `PbrUber.p.baseColorFactor`)
 * @param value - The value
 * @throws When the material is of another type, does not have the parameter (a disabled feature), or the value
 *   does not fit the parameter
 */
export function setParam<K extends ParamKind>(
  material: Material,
  handle: ParamHandle<K>,
  value: ParamValueOf<K>
): void {
  checkHandle(material, handle);
  if (isTextureParamKind(handle.kind)) {
    setTextureParam(material, handle.name, value as TextureBinding);
    return;
  }
  const variable = getVariable(material, handle.name);
  if (variable == null) {
    throw missingParamError(material, handle.name);
  }
  if (writeValue(variable.value._v as Float32Array | Int32Array, handle.kind, value)) {
    material._notifyParameterValueChanged();
  }
}

function setTextureParam(material: Material, name: string, binding: TextureBinding): void {
  if (!material._allFieldVariables.has(name)) {
    throw missingParamError(material, name);
  }
  // Validated before anything is bound: an invalid binding must leave the previous one in place.
  let texture: unknown;
  let sampler: unknown;
  if (binding instanceof AbstractTexture) {
    texture = binding;
  } else if (binding != null && typeof binding === 'object') {
    texture = binding.texture;
    sampler = binding.sampler;
  }
  if (!(texture instanceof AbstractTexture)) {
    throw new TypeError(`The texture parameter '${name}' needs a texture or { texture, sampler? }.`);
  }
  if (sampler != null && !(sampler instanceof Sampler)) {
    throw new TypeError(`The sampler of the texture parameter '${name}' must be a Sampler.`);
  }
  if (sampler == null) {
    sampler = getSharedSampler(material._getEngine(), {
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.Linear,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
    });
  }
  if (material._setTextureBinding(name, texture, sampler as Sampler)) {
    material.calcFingerPrint();
  }
}

/**
 * Reads a parameter of a material through its handle. Vectors and matrices are returned as read-only views of the
 * material's memory; they change when the parameter is set.
 *
 * @param material - A material of the handle's material type
 * @param handle - The parameter
 * @returns The value, or undefined when the material does not have the parameter
 */
export function getParam<K extends ParamKind>(material: Material, handle: ParamHandle<K>): ParamReadOf<K> | undefined {
  checkHandle(material, handle);
  return readParam(material, handle.name, handle.kind) as ParamReadOf<K> | undefined;
}

function readParam(material: Material, name: string, kind: ParamKind): unknown {
  const variable = getVariable(material, name);
  if (variable == null) {
    return undefined;
  }
  if (isTextureParamKind(kind)) {
    return { texture: variable.value[1], sampler: variable.value[2] };
  }
  switch (kind) {
    case 'f32':
    case 'i32':
    case 'u32':
      return variable.value._v[0];
    case 'bool':
      return variable.value._v[0] !== 0;
    case 'f32[]':
    case 'i32[]':
    case 'mat4[]':
      return variable.value._v;
    default:
      return variable.value;
  }
}

/** Why {@link setParamByName} could not set a parameter. */
export type SetParamError = {
  /**
   * - `UnknownParam`: neither the material nor its material type has a parameter of this name
   * - `Absent`: the material type declares the parameter, but for a disabled feature or for another backend
   * - `TypeMismatch`: the value does not fit the parameter
   */
  readonly kind: 'UnknownParam' | 'Absent' | 'TypeMismatch';
  readonly name: string;
};

/**
 * Sets a parameter by its name, for callers that get the name at run time (an editor, a glTF `KHR_animation_pointer`
 * target) or do not know the material's type (any material of a primitive). It replaces `Material.setParameter` and
 * `Material.setTextureParameter`. Unlike {@link setParam}, it reports a failure as a result instead of throwing, so a
 * caller that ignores the result skips the materials without the parameter, as `setParameter` did.
 *
 * Differences from the typed API, for code that used `setParameter`:
 * - It also sets the parameters the engine owns (which the engine overwrites when it draws).
 * - A `bool` parameter also takes a number (non-zero is true), and a number parameter a boolean (1 or 0) or a `Scalar`.
 * - A material without a schema (node-based materials), and a parameter the material has but its schema does not
 *   declare (a uniform of a shader chunk), are written as `setParameter` did, without the type checks.
 * - A texture parameter takes a texture or `{ texture, sampler }`; it does not change the alpha mode
 *   (`setTextureParameter` set `Blend` for a transparent base color texture).
 *
 * @param material - The material
 * @param name - The parameter name
 * @param value - The value
 * @returns Ok, or Err with a {@link SetParamError}
 */
export function setParamByName(material: Material, name: string, value: unknown): Result<void, SetParamError> {
  const fail = (kind: SetParamError['kind'], message: string) =>
    new Err<void, SetParamError>({ message, error: { kind, name } });
  const type = material._materialType;
  const def = type != null && Object.hasOwn(type.schema.params, name) ? type.schema.params[name] : undefined;
  const info = material._allFieldsInfo.get(name);
  if (info == null) {
    if (def != null) {
      return fail('Absent', missingParamError(material, name).message);
    }
    return fail(
      'UnknownParam',
      type != null
        ? `The material type '${type.name}' has no parameter '${name}'.`
        : `The material '${material.materialTypeName}' has no parameter '${name}'.`
    );
  }
  try {
    if (CompositionType.isTexture(info.compositionType)) {
      setTextureParam(material, name, value as TextureBinding);
    } else if (def == null) {
      material._setParameterValue(name, value);
    } else {
      const variable = getVariable(material, name)!;
      if (writeValue(variable.value._v as Float32Array | Int32Array, def.kind, toTypedValue(def.kind, value))) {
        material._notifyParameterValueChanged();
      }
    }
  } catch (error) {
    if (error instanceof TypeError) {
      return fail('TypeMismatch', error.message);
    }
    throw error;
  }
  return new Ok<void, SetParamError>(undefined);
}

/**
 * Reads a parameter by its name, for callers that get the name at run time or do not know the material's type. It
 * replaces `Material.getParameter` and `Material.getTextureParameter`, and returns what `material.params.<name>`
 * returns:
 * - a number for a number parameter, a boolean for a bool parameter;
 * - a read-only view of the material's memory for a vector or matrix (the math object) and for an array (the typed
 *   array); it changes when the parameter is set;
 * - `{ texture, sampler }` for a texture parameter.
 *
 * A parameter the material's schema does not declare (a material without a schema, a uniform of a shader chunk) is
 * read from its value object: a scalar as a number (a boolean for a bool), the others as the value object.
 *
 * @param material - The material
 * @param name - The parameter name
 * @returns The value, or undefined when the material does not have the parameter
 */
export function getParamByName(material: Material, name: string): unknown {
  const info = material._allFieldsInfo.get(name);
  if (info == null) {
    return undefined;
  }
  const type = material._materialType;
  if (type != null && Object.hasOwn(type.schema.params, name)) {
    return readParam(material, name, type.schema.params[name].kind);
  }
  const variable = getVariable(material, name);
  if (variable == null) {
    return undefined;
  }
  if (CompositionType.isTexture(info.compositionType)) {
    return { texture: variable.value[1], sampler: variable.value[2] };
  }
  if (info.compositionType === CompositionType.Scalar) {
    const value = variable.value._v[0];
    return info.componentType === ComponentType.Bool ? value !== 0 : value;
  }
  return variable.value;
}

/**
 * Binds an animated value (`AnimatedScalar`, `AnimatedVector2`, `AnimatedVector3`, `AnimatedVector4`,
 * `AnimatedQuaternion` or `AnimatedVectorN`) to a parameter: the animated value then writes its values into the
 * material's memory when the animation evaluates it. It replaces passing an animated value to
 * `Material.setParameter`.
 *
 * @param material - The material
 * @param name - The parameter name
 * @param value - The animated value
 * @returns Ok, or Err with a {@link SetParamError}: `UnknownParam` or `Absent` when the material does not have the
 *   parameter, `TypeMismatch` for an `IAnimatedValue` that is not one of the built-in animated values (the renderers
 *   read a parameter's values from the math object the built-in ones extend)
 */
export function bindAnimatedValue(
  material: Material,
  name: string,
  value: IAnimatedValue
): Result<void, SetParamError> {
  if (!material._isAnimatedValue(value)) {
    return new Err<void, SetParamError>({
      message: `The value bound to '${name}' is not one of the built-in animated values (AnimatedScalar, AnimatedVector2, ...).`,
      error: { kind: 'TypeMismatch', name },
    });
  }
  if (material._bindAnimatedValue(name, value)) {
    return new Ok<void, SetParamError>(undefined);
  }
  const type = material._materialType;
  const isDeclared = type != null && Object.hasOwn(type.schema.params, name);
  return new Err<void, SetParamError>({
    message: isDeclared
      ? missingParamError(material, name).message
      : `The material '${material.materialTypeName}' has no parameter '${name}'.`,
    error: { kind: isDeclared ? 'Absent' : 'UnknownParam', name },
  });
}

/**
 * Converts the values `setParameter` took for a scalar parameter to typed values: a `Scalar` (its first element,
 * whatever the length of its backing array), a number for a bool (non-zero is true) and a boolean for a number
 * (1 or 0). Other objects, such as vectors, are left as they are and rejected.
 */
function toTypedValue(kind: ParamKind, value: unknown): unknown {
  if (kind !== 'bool' && kind !== 'f32' && kind !== 'i32' && kind !== 'u32') {
    return value;
  }
  const scalar = value instanceof Scalar_ ? value._v[0] : value;
  if (kind === 'bool') {
    return typeof scalar === 'number' ? scalar !== 0 : scalar;
  }
  return typeof scalar === 'boolean' ? (scalar ? 1 : 0) : scalar;
}

/**
 * Creates the class of the `params` object of a material type: one accessor per parameter on the prototype, so a
 * `params` object holds only its material.
 */
function createParamsClass(handles: readonly HandleInternal[]) {
  class MaterialParams {
    declare readonly _material: Material;
    constructor(material: Material) {
      // Not enumerable, so that `for...in` over the params lists the parameters only.
      Object.defineProperty(this, '_material', { value: material });
      Object.preventExtensions(this);
    }
  }
  for (const handle of handles) {
    Object.defineProperty(MaterialParams.prototype, handle.name, {
      enumerable: true,
      get(this: MaterialParams) {
        return readParam(this._material, handle.name, handle.kind);
      },
      set(this: MaterialParams, value: unknown) {
        setParam(this._material, handle, value as never);
      },
    });
  }
  return MaterialParams;
}

/**
 * Rejects two textures of one variant with the same fixed slot (after the backend overrides). Textures that are never
 * enabled together may share a slot.
 */
function checkFixedTextureSlots(typeName: string, infos: readonly ShaderSemanticsInfo[]) {
  const slots = new Map<number, string>();
  for (const info of infos) {
    if (!CompositionType.isTexture(info.compositionType)) {
      continue;
    }
    const slot = info.initialValue[0] as number;
    if (slot < 0) {
      continue;
    }
    const other = slots.get(slot);
    if (other != null) {
      throw new Error(
        `Material type '${typeName}': textures '${other}' and '${info.semantic}' use the same slot ${slot}.`
      );
    }
    slots.set(slot, info.semantic);
  }
}

/**
 * Declares a material type. See the module documentation for an example.
 *
 * @param schema - The declaration of the material type
 * @returns The material type: its parameter handles and its `create` function
 */
export function defineMaterialType<const S extends MaterialTypeSchema>(schema: S): MaterialType<S> {
  validateSchema(schema);

  const paramEntries = Object.entries(schema.params);
  const handles: HandleInternal[] = [];
  // A null-prototype record, so that names such as 'toString' are not found as handles.
  const p: Record<string, HandleInternal> = Object.create(null);
  let ParamsClass: ReturnType<typeof createParamsClass> | undefined;

  const runtime: MaterialTypeRuntime = {
    name: schema.name,
    schema,
    _createParams(material: Material) {
      ParamsClass ??= createParamsClass(handles);
      return new ParamsClass(material);
    },
    _getHandle(name: string) {
      return p[name];
    },
  };

  paramEntries.forEach(([name, def], index) => {
    if (def.owner === 'engine') {
      return;
    }
    const handle: HandleInternal = Object.freeze({ name, kind: def.kind, index, _type: runtime });
    handles.push(handle);
    p[name] = handle;
  });

  const resolveFeatures = (engine: Engine, options: { readonly [name: string]: boolean | undefined } = {}) => {
    const enabled: Record<string, boolean> = {};
    for (const [name, def] of Object.entries(schema.features)) {
      let on = options[name] ?? def.default;
      if (on && def.available != null && !def.available(engine)) {
        on = false;
      }
      enabled[name] = on;
    }
    return enabled;
  };

  const create = (engine: Engine, options: CreateMaterialOptions<{ readonly [name: string]: boolean }> = {}) => {
    const enabled = resolveFeatures(engine, options.features);
    const backend = getBackend(engine);

    const definitions: string[] = [...(schema.defines ?? [])];
    for (const [name, def] of Object.entries(schema.features)) {
      if (!enabled[name]) {
        continue;
      }
      def.onEnable?.(engine);
      if (def.define != null) {
        definitions.push(...(typeof def.define === 'string' ? [def.define] : def.define));
      }
    }

    const infos = [];
    for (const [name, def] of paramEntries) {
      const when = getWhenList(def);
      if (when != null && !when.some(feature => enabled[feature])) {
        continue;
      }
      if (!isParamDeclaredFor(def, backend)) {
        continue;
      }
      infos.push(createShaderSemanticsInfo(engine, name, def, backend));
    }
    checkFixedTextureSlots(schema.name, infos);

    const flags = schema.flags ?? {};
    const isFeatureFlagOn = (feature: string | true | undefined) =>
      feature === true || (feature != null && enabled[feature] === true);
    const shaders = schema.shaders();
    const ContentClass = schema.content ?? CustomMaterialContent;
    const materialContent = new ContentClass(engine, {
      name: `${schema.name}_${options.additionalName ?? ''}_`,
      isLighting: isFeatureFlagOn(flags.lighting),
      isSkinning: isFeatureFlagOn(flags.skinning),
      isMorphing: isFeatureFlagOn(flags.morphing),
      vertexShader: shaders.webgl.vertex,
      pixelShader: shaders.webgl.pixel,
      vertexShaderWebGpu: shaders.webgpu.vertex,
      pixelShaderWebGpu: shaders.webgpu.pixel,
      additionalShaderSemanticInfo: infos,
      definitions,
    });

    const material = createMaterial(
      engine,
      materialContent,
      options.maxInstancesNumber ?? engine.config.materialCountPerBufferView
    );
    for (const definition of definitions) {
      material.addShaderDefine(definition);
    }
    material._materialType = runtime;
    return material;
  };

  return {
    name: schema.name,
    schema,
    p: Object.freeze(p),
    create,
    resolveFeatures,
  } as unknown as MaterialType<S>;
}
