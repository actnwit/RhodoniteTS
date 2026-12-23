import type { ShaderityObject } from 'shaderity';
import type { Count } from '../../../types/CommonTypes';
import { ComponentType } from '../../definitions/ComponentType';
import { CompositionType } from '../../definitions/CompositionType';
import { RenderBackend } from '../../definitions/RenderBackend';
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
import {
  _srgbFormatFlagName,
  type Material,
  type MaterialTypeRuntime,
  type TextureInfoParamNames,
} from '../core/Material';
import type { ShaderVariable } from '../core/MaterialTypes';
import {
  type GltfParamBinding,
  isTextureParamKind,
  type ParamBackend,
  type ParamDef,
  type ParamHandle,
  type ParamKind,
  type ParamValueOf,
  param,
  type TextureBinding,
  type TextureInfoParamHandle,
  type TextureInfoValue,
  type TextureInfoView,
  type TextureParamDef,
  type TextureParamKind,
} from './MaterialParams';
import { createShaderSemanticsInfo, isParamDeclaredFor } from './MaterialSemantics';
import { isReservedParamName } from './ReservedParamNames';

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
  /**
   * The feature this one refines (declared before it): the feature is disabled whenever that one is, whatever the
   * options say. For example, a feature that samples one texture of a glTF extension requires the extension's.
   */
  readonly requires?: string;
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
  /**
   * The parameters, in the order of their memory layout. The shaders read a value parameter with `get_<name>`, so its
   * name must not be that of a getter Rhodonite's shaders already have (e.g. `lightDirection`, `time`).
   */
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

// `undefined` (an omitted option) is tested first: without `strictNullChecks` it also extends `true` and `false`.
type OptionPresence<V, D> = [V] extends [undefined]
  ? DefaultPresence<D>
  : [V] extends [true]
    ? 'on'
    : [V] extends [false]
      ? 'off'
      : 'maybe';

type AllOf<A, B> = [A] extends ['off'] ? 'off' : [B] extends ['off'] ? 'off' : [A | B] extends ['on'] ? 'on' : 'maybe';

/** Whether a feature is enabled for the options O: on, off, or not known at compile time. */
type FeaturePresence<S extends MaterialTypeSchema, O, F> = F extends keyof S['features']
  ? S['features'][F] extends { readonly requires: infer R extends string }
    ? AllOf<OwnFeaturePresence<S, O, F>, FeaturePresence<S, O, R>>
    : OwnFeaturePresence<S, O, F>
  : 'maybe';

/** Whether a feature is enabled for the options O, ignoring the feature it requires. */
type OwnFeaturePresence<S extends MaterialTypeSchema, O, F> = F extends keyof S['features']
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

/** The value type of a parameter definition in the typed API. */
type ParamValueOfDef<D extends ParamDef> = D extends { readonly textureInfo: unknown }
  ? TextureInfoValue
  : ParamValueOf<D['kind']>;

/**
 * The typed parameters of a material created with the feature options O. Parameters that exist in every material
 * of the variant are required; parameters that exist only for some engines or backends are optional; parameters of
 * disabled features are absent. The parameters of a texture's glTF `textureInfo` are not listed: they are set
 * through the texture's value ({@link TextureInfoValue}).
 */
export type MaterialParamsOf<S extends MaterialTypeSchema, O> = {
  -readonly [K in MaterialParamName<S> as ParamPresence<S, O, S['params'][K]> extends 'on'
    ? K
    : never]: ParamValueOfDef<S['params'][K]>;
} & {
  -readonly [K in MaterialParamName<S> as ParamPresence<S, O, S['params'][K]> extends 'maybe' ? K : never]?:
    | ParamValueOfDef<S['params'][K]>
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
  readonly [K in MaterialParamName<S>]: S['params'][K] extends { readonly textureInfo: unknown }
    ? TextureInfoParamHandle<S['params'][K]['kind'] & TextureParamKind>
    : ParamHandle<S['params'][K]['kind']>;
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
  /** Whether the handle is a texture with a glTF `textureInfo`. */
  readonly textureInfo?: true;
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
    // Textures are read from their variables and have no getter. The accessor generators replace a '.' in the same way.
    const getterName = name.replace('.', '_');
    if (!isTextureParamKind(def.kind) && isReservedParamName(getterName)) {
      throw new Error(
        `Material type '${schema.name}': the parameter '${name}' needs another name, because Rhodonite's shaders already define its getter 'get_${getterName}'.`
      );
    }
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
  const featureNames = Object.keys(schema.features);
  for (const [index, [name, def]] of Object.entries(schema.features).entries()) {
    if (def.requires != null && !featureNames.slice(0, index).includes(def.requires)) {
      // Declared before, so that the features are resolved in one pass in declaration order.
      throw new Error(
        `Material type '${schema.name}': feature '${name}' requires '${def.requires}', which must be a feature declared before it.`
      );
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
  return storeElements(target, checkValue(target, kind, value));
}

/** Validates a value for the memory of a parameter and returns the elements to store. */
function checkValue(target: Float32Array | Int32Array, kind: ParamKind, value: unknown): ArrayLike<number> {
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
  return elements;
}

/** Stores validated elements into the memory of a parameter and returns whether a stored element changed. */
function storeElements(target: Float32Array | Int32Array, elements: ArrayLike<number>): boolean {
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
 * sampler) and never change the alpha mode. A texture with a glTF `textureInfo` also takes the fields of its
 * `textureInfo` to change ({@link TextureInfoValue}).
 *
 * @param material - A material of the handle's material type
 * @param handle - The parameter (e.g. `PbrUber.p.baseColorFactor`)
 * @param value - The value
 * @throws When the material is of another type, does not have the parameter (a disabled feature), or the value
 *   does not fit the parameter
 */
export function setParam<K extends TextureParamKind>(
  material: Material,
  handle: TextureInfoParamHandle<K>,
  value: TextureInfoValue
): void;
export function setParam<K extends ParamKind>(material: Material, handle: ParamHandle<K>, value: ParamValueOf<K>): void;
export function setParam(material: Material, handle: ParamHandle, value: unknown): void {
  checkHandle(material, handle);
  if ((handle as HandleInternal).textureInfo) {
    setTextureInfo(material, (handle as HandleInternal)._type._getTextureInfo(handle.name)!, value);
    return;
  }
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

/** Validates a texture binding and returns the texture and the sampler to bind (a shared one when none is given). */
function checkTextureBinding(
  material: Material,
  name: string,
  texture: unknown,
  sampler: unknown
): [AbstractTexture, Sampler] {
  if (!(texture instanceof AbstractTexture)) {
    throw new TypeError(`The texture parameter '${name}' needs a texture or { texture, sampler? }.`);
  }
  if (sampler != null && !(sampler instanceof Sampler)) {
    throw new TypeError(`The sampler of the texture parameter '${name}' must be a Sampler.`);
  }
  if (sampler == null) {
    return [
      texture,
      getSharedSampler(material._getEngine(), {
        magFilter: TextureParameter.Linear,
        minFilter: TextureParameter.Linear,
        wrapS: TextureParameter.Repeat,
        wrapT: TextureParameter.Repeat,
      }),
    ];
  }
  return [texture, sampler];
}

function setTextureParam(material: Material, name: string, binding: TextureBinding): void {
  if (!material._allFieldVariables.has(name)) {
    throw missingParamError(material, name);
  }
  // Validated before anything is bound: an invalid binding must leave the previous one in place.
  const [texture, sampler] =
    binding instanceof AbstractTexture
      ? checkTextureBinding(material, name, binding, undefined)
      : checkTextureBinding(
          material,
          name,
          (binding as { texture?: unknown } | null | undefined)?.texture,
          (binding as { sampler?: unknown } | null | undefined)?.sampler
        );
  material._setTextureBinding(name, texture, sampler);
}

/** The fields of a {@link TextureInfoPatch}. */
const TEXTURE_INFO_FIELDS_LIST = ['texture', 'sampler', 'texCoord', 'offset', 'scale', 'rotation'] as const;
const TEXTURE_INFO_FIELDS = new Set<string>(TEXTURE_INFO_FIELDS_LIST);

/** The member fields of a texture's glTF `textureInfo`, with their parameter kinds. */
const TEXTURE_INFO_MEMBERS = [
  ['texCoord', 'i32'],
  ['offset', 'vec2'],
  ['scale', 'vec2'],
  ['rotation', 'f32'],
] as const;

/**
 * Sets a texture with a glTF `textureInfo` from a {@link TextureInfoValue}: binds a given texture (with the given
 * sampler, or a shared linear, repeating one), rebinds the current texture with a sampler given alone, and writes
 * the given member fields. Everything is validated before anything is written.
 */
function setTextureInfo(material: Material, names: TextureInfoParamNames, value: unknown): void {
  if (!material._allFieldVariables.has(names.texture)) {
    throw missingParamError(material, names.texture);
  }
  if (value instanceof AbstractTexture) {
    setTextureParam(material, names.texture, value);
    return;
  }
  if (value == null || typeof value !== 'object') {
    throw new TypeError(
      `The texture parameter '${names.texture}' needs a texture or { texture?, sampler?, texCoord?, offset?, scale?, rotation? }.`
    );
  }
  for (const key of Object.keys(value)) {
    if (!TEXTURE_INFO_FIELDS.has(key)) {
      throw new TypeError(
        `The texture parameter '${names.texture}' has no field '${key}' (texture, sampler, texCoord, offset, scale, rotation).`
      );
    }
  }
  const patch = value as Record<string, unknown>;
  // Fields are read through property access, so that a TextureInfoView (prototype accessors) is a patch too. An
  // empty patch is rejected: it is almost always a spread TextureInfoView, which has no own properties.
  if (TEXTURE_INFO_FIELDS_LIST.every(field => patch[field] === undefined)) {
    throw new TypeError(
      `The texture parameter '${names.texture}' was given no field to change; a TextureInfoView has no own properties, so copy its fields instead of spreading it.`
    );
  }
  let binding: [AbstractTexture, Sampler] | undefined;
  if (patch.texture !== undefined) {
    binding = checkTextureBinding(material, names.texture, patch.texture, patch.sampler);
  } else if (patch.sampler !== undefined) {
    const current = material._allFieldVariables.get(names.texture)!.value[1];
    binding = checkTextureBinding(material, names.texture, current, patch.sampler);
  }
  const writes: [Float32Array | Int32Array, ArrayLike<number>][] = [];
  for (const [field, kind] of TEXTURE_INFO_MEMBERS) {
    const fieldValue = patch[field];
    if (fieldValue === undefined) {
      continue;
    }
    const variable = getVariable(material, names[field]);
    if (variable == null) {
      throw missingParamError(material, names[field]);
    }
    const target = variable.value._v as Float32Array | Int32Array;
    writes.push([target, checkValue(target, kind, fieldValue)]);
  }
  if (binding != null) {
    material._setTextureBinding(names.texture, binding[0], binding[1]);
  }
  let changed = false;
  for (const [target, elements] of writes) {
    changed = storeElements(target, elements) || changed;
  }
  if (changed) {
    material._notifyParameterValueChanged();
  }
}

/** The implementation of {@link TextureInfoView}: accessors over the material's parameters, created on access. */
class TextureInfoViewImpl {
  declare readonly _material: Material;
  declare readonly _names: TextureInfoParamNames;
  constructor(material: Material, names: TextureInfoParamNames) {
    // Not enumerable, so that the view has no own keys and can be given to setParam as a patch.
    Object.defineProperty(this, '_material', { value: material });
    Object.defineProperty(this, '_names', { value: names });
    Object.freeze(this);
  }
  get texture() {
    return getVariable(this._material, this._names.texture)?.value[1];
  }
  get sampler() {
    return getVariable(this._material, this._names.texture)?.value[2];
  }
  get texCoord() {
    return readParam(this._material, this._names.texCoord, 'i32');
  }
  set texCoord(value: unknown) {
    setTextureInfo(this._material, this._names, { texCoord: value });
  }
  get offset() {
    return readParam(this._material, this._names.offset, 'vec2');
  }
  set offset(value: unknown) {
    setTextureInfo(this._material, this._names, { offset: value });
  }
  get scale() {
    return readParam(this._material, this._names.scale, 'vec2');
  }
  set scale(value: unknown) {
    setTextureInfo(this._material, this._names, { scale: value });
  }
  get rotation() {
    return readParam(this._material, this._names.rotation, 'f32');
  }
  set rotation(value: unknown) {
    setTextureInfo(this._material, this._names, { rotation: value });
  }
}

function readTextureInfo(material: Material, names: TextureInfoParamNames): TextureInfoView | undefined {
  if (!material._allFieldVariables.has(names.texture)) {
    return undefined;
  }
  return new TextureInfoViewImpl(material, names) as unknown as TextureInfoView;
}

/**
 * Reads a parameter of a material through its handle. Vectors and matrices are returned as read-only views of the
 * material's memory; they change when the parameter is set. A texture with a glTF `textureInfo` is returned as a
 * live {@link TextureInfoView}.
 *
 * @param material - A material of the handle's material type
 * @param handle - The parameter
 * @returns The value, or undefined when the material does not have the parameter
 */
export function getParam<K extends TextureParamKind>(
  material: Material,
  handle: TextureInfoParamHandle<K>
): TextureInfoView | undefined;
export function getParam<K extends ParamKind>(material: Material, handle: ParamHandle<K>): ParamReadOf<K> | undefined;
export function getParam(material: Material, handle: ParamHandle): unknown {
  checkHandle(material, handle);
  if ((handle as HandleInternal).textureInfo) {
    return readTextureInfo(material, (handle as HandleInternal)._type._getTextureInfo(handle.name)!);
  }
  return readParam(material, handle.name, handle.kind);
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
 * - A texture parameter takes a texture or `{ texture, sampler }` (a texture with a glTF `textureInfo` also the
 *   fields of a {@link TextureInfoPatch}); it does not change the alpha mode (`setTextureParameter` set `Blend` for a
 *   transparent base color texture).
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
    const textureInfo = type?._getTextureInfo(name);
    if (textureInfo != null) {
      setTextureInfo(material, textureInfo, value);
    } else if (CompositionType.isTexture(info.compositionType)) {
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
 * - `{ texture, sampler }` for a texture parameter, and a live {@link TextureInfoView} for a texture with a glTF
 *   `textureInfo`.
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
  const textureInfo = type?._getTextureInfo(name);
  if (textureInfo != null) {
    return readTextureInfo(material, textureInfo);
  }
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
    const textureInfo = handle.textureInfo ? handle._type._getTextureInfo(handle.name) : undefined;
    Object.defineProperty(MaterialParams.prototype, handle.name, {
      enumerable: true,
      get(this: MaterialParams) {
        if (textureInfo != null) {
          return readTextureInfo(this._material, textureInfo);
        }
        return readParam(this._material, handle.name, handle.kind);
      },
      set(this: MaterialParams, value: unknown) {
        setParam(this._material, handle, value as never);
      },
    });
  }
  return MaterialParams;
}

/** The first texture slot of a material type variant; slot 0 is the WebGL2 data texture. */
const FIRST_TEXTURE_SLOT = 1;
/** The last texture slot: WebGL2 guarantees 32 combined texture units (0..31). */
const LAST_TEXTURE_SLOT = 31;

/** The variants (material type and enabled features) whose texture count over the device limit was reported. */
const reportedTextureLimitVariants = new WeakMap<Engine, Set<string>>();

/**
 * Returns whether a variant reads more textures in a shader stage than the device allows, and logs an error, once per
 * engine and variant, when it does. Such a material cannot be drawn: its shader fails to link on WebGL2 (silently
 * unless `Config.cgApiDebugConsoleOutput` is on), and its bind group layout is invalid on WebGPU, which invalidates
 * the command buffer that draws it. The renderers skip it (`Material._isOverTextureLimit`).
 */
function checkTextureLimit(
  engine: Engine,
  typeName: string,
  enabled: { readonly [feature: string]: boolean },
  texturesByStage: { readonly vertex: readonly string[]; readonly pixel: readonly string[] }
): boolean {
  // Undefined when there is no graphics API (RenderBackend.None).
  const repository = engine.cgApiResourceRepository as typeof engine.cgApiResourceRepository | undefined;
  if (repository == null) {
    return false;
  }
  // Unknown while the WebGL2 context is lost: the material is not marked, as if the limits were not exceeded (its
  // program would then fail to link as before, but a material created then is not vetoed for good).
  const limits = repository.getMaxMaterialTexturesPerShaderStage();
  if (limits == null) {
    return false;
  }
  const stages = (['vertex', 'pixel'] as const).filter(stage => texturesByStage[stage].length > limits[stage]);
  if (stages.length === 0) {
    return false;
  }
  const features = Object.keys(enabled).filter(feature => enabled[feature]);
  const key = `${typeName}:${features.join(',')}`;
  let reported = reportedTextureLimitVariants.get(engine);
  if (reported == null) {
    reported = new Set();
    reportedTextureLimitVariants.set(engine, reported);
  }
  if (reported.has(key)) {
    return true;
  }
  reported.add(key);
  for (const stage of stages) {
    const textures = texturesByStage[stage];
    engine.logger.error(
      `Material type '${typeName}': the enabled features (${features.join(', ') || 'none'}) read ${textures.length} textures in the ${stage} stage, but this device allows ${limits[stage]} for a material. The material will not be drawn; enable fewer features. Textures: ${textures.join(', ')}.`
    );
  }
  return true;
}

/** The material inspector ranges of the parameters of a texture's glTF `textureInfo`. */
const TEXCOORD_RANGE = { min: 0, max: 7, step: 1 } as const;
const TRANSFORM_SCALE_RANGE = { min: 0, max: 10, step: 0.001 } as const;
const TRANSFORM_OFFSET_RANGE = { min: -10, max: 10, step: 0.001 } as const;
const TRANSFORM_ROTATION_RANGE = { min: -6.2832, max: 6.2832, step: 0.001 } as const;

/**
 * The parameter definitions that {@link expandTextureInfos} added for a texture's `textureInfo`. A material type can be
 * declared with (a spread of) the `schema.params` of another one: these definitions are then added again after their
 * texture, not taken as declared parameters.
 */
const generatedParamDefs = new WeakSet<SchemaParamDef>();

/**
 * Returns the schema with the parameters of each texture's glTF `textureInfo` (`textureInfo` in
 * `TextureParamOptions`) added after the texture, the names of these parameters per texture, and all their names.
 */
function expandTextureInfos(schema: MaterialTypeSchema): {
  readonly schema: MaterialTypeSchema;
  readonly textureInfos: ReadonlyMap<string, TextureInfoParamNames>;
  readonly memberNames: ReadonlySet<string>;
} {
  const textureInfos = new Map<string, TextureInfoParamNames>();
  for (const [name, def] of Object.entries(schema.params)) {
    if ((def as TextureParamDef).textureInfo == null) {
      continue;
    }
    if (!isTextureParamKind(def.kind) || def.owner === 'engine' || !name.endsWith('Texture') || name === 'Texture') {
      throw new Error(
        `Material type '${schema.name}': 'textureInfo' needs a texture parameter that the material owns and whose name ends with 'Texture' ('${name}').`
      );
    }
    // The parameters must exist whenever the texture does, so that every field of its value can be set: their
    // features must include the texture's.
    const textureInfo = (def as TextureParamDef).textureInfo!;
    if (textureInfo !== true && textureInfo.when !== 'always') {
      const memberWhen = typeof textureInfo.when === 'string' ? [textureInfo.when] : textureInfo.when;
      const textureWhen = getWhenList(def);
      if (textureWhen == null || textureWhen.some(feature => !memberWhen.includes(feature))) {
        throw new Error(
          `Material type '${schema.name}': the 'textureInfo' features of '${name}' must include the texture's features ('${(textureWhen ?? ['always']).join("', '")}'), so that its parameters exist whenever the texture does.`
        );
      }
    }
    textureInfos.set(name, {
      texture: name,
      texCoord: `${name.slice(0, -'Texture'.length)}TexcoordIndex`,
      scale: `${name}TransformScale`,
      offset: `${name}TransformOffset`,
      rotation: `${name}TransformRotation`,
    });
  }
  const memberNames = new Set<string>();
  for (const names of textureInfos.values()) {
    memberNames.add(names.texCoord).add(names.scale).add(names.offset).add(names.rotation);
  }
  if (textureInfos.size === 0) {
    return { schema, textureInfos, memberNames };
  }
  // A parameter added for a texture's `textureInfo` in an earlier expansion: it is added again after its texture.
  const isRegenerated = (name: string, def: SchemaParamDef) => generatedParamDefs.has(def) && memberNames.has(name);

  const params: Record<string, SchemaParamDef> = {};
  // A parameter of a texture's `textureInfo` must not have the name of another parameter, declared or added.
  const add = (name: string, def: SchemaParamDef, isAdded: boolean) => {
    const isConflict =
      Object.hasOwn(params, name) ||
      (isAdded && Object.hasOwn(schema.params, name) && !isRegenerated(name, schema.params[name]));
    if (isConflict) {
      throw new Error(`Material type '${schema.name}': the parameter '${name}' is declared twice.`);
    }
    if (isAdded) {
      generatedParamDefs.add(def);
    }
    params[name] = def;
  };
  for (const [name, def] of Object.entries(schema.params)) {
    if (isRegenerated(name, def)) {
      continue;
    }
    add(name, def, false);
    const names = textureInfos.get(name);
    if (names == null) {
      continue;
    }
    const textureInfo = (def as TextureParamDef).textureInfo!;
    const when = textureInfo === true ? def.when : textureInfo.when === 'always' ? undefined : textureInfo.when;
    const gltf = def.gltf == null ? undefined : typeof def.gltf === 'string' ? { pointer: def.gltf } : def.gltf;
    const gltfFlags = {
      ...(gltf?.import != null ? { import: gltf.import } : {}),
      ...(gltf?.export != null ? { export: gltf.export } : {}),
    };
    const bind = (path: string, gltfDefault?: number | readonly number[]): { gltf?: GltfParamBinding } => {
      if (gltf == null) {
        return {};
      }
      const pointer = `${gltf.pointer}${path}`;
      if (gltfDefault == null && Object.keys(gltfFlags).length === 0) {
        return { gltf: pointer };
      }
      return { gltf: { pointer, ...(gltfDefault != null ? { default: gltfDefault } : {}), ...gltfFlags } };
    };
    const common = {
      ...(when != null ? { when } : {}),
      ...(def.stage != null ? { stage: def.stage } : {}),
      ...(def.backends != null ? { backends: def.backends } : {}),
    };
    const transform = '/extensions/KHR_texture_transform';
    add(
      names.texCoord,
      param.i32(0, { ...TEXCOORD_RANGE, webgpu: { kind: 'u32' }, ...common, ...bind('/texCoord') }),
      true
    );
    add(
      names.scale,
      param.vec2([1, 1], { ...TRANSFORM_SCALE_RANGE, ...common, ...bind(`${transform}/scale`, [1, 1]) }),
      true
    );
    add(
      names.offset,
      param.vec2([0, 0], { ...TRANSFORM_OFFSET_RANGE, ...common, ...bind(`${transform}/offset`, [0, 0]) }),
      true
    );
    add(
      names.rotation,
      param.f32(0, { ...TRANSFORM_ROTATION_RANGE, ...common, ...bind(`${transform}/rotation`, 0) }),
      true
    );
  }
  return { schema: { ...schema, params }, textureInfos, memberNames };
}

/**
 * Declares a material type. See the module documentation for an example.
 *
 * @param schema - The declaration of the material type
 * @returns The material type: its parameter handles and its `create` function
 */
export function defineMaterialType<const S extends MaterialTypeSchema>(declaration: S): MaterialType<S> {
  // The runtime schema: the declaration with the parameters of the textures' glTF `textureInfo`.
  const { schema, textureInfos, memberNames } = expandTextureInfos(declaration);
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
    _getTextureInfo(name: string) {
      return textureInfos.get(name);
    },
  };

  // Handles for the declared parameters only (the parameters of a texture's `textureInfo` are set through the
  // texture), with their index in the expanded schema.
  paramEntries.forEach(([name, def], index) => {
    if (def.owner === 'engine' || memberNames.has(name)) {
      return;
    }
    const handle: HandleInternal = Object.freeze({
      name,
      kind: def.kind,
      index,
      _type: runtime,
      ...(textureInfos.has(name) ? { textureInfo: true as const } : {}),
    });
    handles.push(handle);
    p[name] = handle;
  });

  const resolveFeatures = (engine: Engine, options: { readonly [name: string]: boolean | undefined } = {}) => {
    // A null-prototype record, and own options only, so that a feature named like an Object.prototype member
    // ('__proto__', 'constructor') is stored and read as a boolean.
    const enabled: Record<string, boolean> = Object.create(null);
    for (const [name, def] of Object.entries(schema.features)) {
      let on = (Object.hasOwn(options, name) ? options[name] : undefined) ?? def.default;
      if (on && def.available != null && !def.available(engine)) {
        on = false;
      }
      // The required feature is declared before (see validateSchema), so it is already resolved.
      if (on && def.requires != null && !enabled[def.requires]) {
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

    // The textures of the variant take the slots 1, 2, ... in declaration order (slot 0 is the WebGL2 data texture).
    // Textures that only the other backend declares are counted too, so a texture has the same slot on both backends.
    const infos = [];
    const texturesByStage: { vertex: string[]; pixel: string[] } = { vertex: [], pixel: [] };
    let nextTextureSlot = FIRST_TEXTURE_SLOT;
    for (const [name, def] of paramEntries) {
      const when = getWhenList(def);
      if (when != null && !when.some(feature => enabled[feature])) {
        continue;
      }
      let textureSlot = -1;
      if (isTextureParamKind(def.kind)) {
        if (nextTextureSlot > LAST_TEXTURE_SLOT) {
          throw new Error(
            `Material type '${schema.name}': the enabled features declare more than ${LAST_TEXTURE_SLOT} textures (at '${name}').`
          );
        }
        textureSlot = nextTextureSlot++;
      }
      if (!isParamDeclaredFor(def, backend)) {
        continue;
      }
      if (textureSlot >= 0) {
        // WebGPU makes every texture of a material visible to the fragment stage (and most to the vertex stage too),
        // so the fragment stage reads the most.
        const stage = backend === 'webgpu' ? 'pixel' : (def.stage ?? 'pixel');
        if (stage !== 'pixel') {
          texturesByStage.vertex.push(name);
        }
        if (stage !== 'vertex') {
          texturesByStage.pixel.push(name);
        }
      }
      const info = createShaderSemanticsInfo(engine, name, def, backend, textureSlot);
      infos.push(info);
      // A texture parameter that expects sRGB data is decoded per binding: by the sampler when the bound texture is
      // stored in an sRGB format, by the shader otherwise (the shader reads <texture>IsSrgbFormat and decodes only
      // when it is 0). The material sets the flag when a texture is bound (see Material._setTextureBinding).
      if (info.colorSpace === 'srgb') {
        const flagName = _srgbFormatFlagName(name);
        if (Object.hasOwn(schema.params, flagName)) {
          throw new Error(`Material type '${schema.name}': the parameter '${flagName}' is reserved for '${name}'.`);
        }
        infos.push(
          createShaderSemanticsInfo(
            engine,
            flagName,
            param.f32(0, {
              min: 0,
              max: 1,
              step: 1,
              hidden: true,
              uniform: true,
              ...(def.stage != null ? { stage: def.stage } : {}),
            }),
            backend
          )
        );
      }
    }

    const isOverTextureLimit = checkTextureLimit(engine, schema.name, enabled, texturesByStage);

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
    material._isOverTextureLimit = isOverTextureLimit;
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
