import type { ShaderityObject } from 'shaderity';
import type { Count } from '../../../types/CommonTypes';
import { RenderBackend } from '../../definitions/RenderBackend';
import { TextureParameter } from '../../definitions/TextureParameter';
import { createMaterial } from '../../helpers/materials/createMaterial';
import type { IMatrix44 } from '../../math/IMatrix';
import type { IVector2, IVector3, IVector4 } from '../../math/IVector';
import { Err, Ok, type Result } from '../../misc/Result';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import { getSharedSampler, type Sampler } from '../../textures/Sampler';
import { CustomMaterialContent } from '../contents/CustomMaterialContent';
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
 *   shaders: { webgl: { vertex, pixel }, webgpu: { vertex, pixel } },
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

/** The declaration of a material type. */
export type MaterialTypeSchema = {
  /** The name of the material type; materials are registered as `<name>_<additionalName>_<variant>`. */
  readonly name: string;
  readonly shaders: MaterialTypeShaders;
  /** The shader defines of every variant. */
  readonly defines?: readonly string[];
  readonly features: { readonly [name: string]: MaterialFeatureDef };
  /** The parameters, in the order of their memory layout. */
  readonly params: { readonly [name: string]: SchemaParamDef };
  /** The features that make the material lit, skinned and morphed (the material content flags). */
  readonly flags?: {
    readonly lighting?: string;
    readonly skinning?: string;
    readonly morphing?: string;
  };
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
    for (const feature of getWhenList(def) ?? []) {
      if (schema.features[feature] == null) {
        throw new Error(
          `Material type '${schema.name}': parameter '${name}' refers to an unknown feature '${feature}'.`
        );
      }
    }
  }
  for (const [flag, feature] of Object.entries(schema.flags ?? {})) {
    if (feature != null && schema.features[feature] == null) {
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

function getSourceArray(value: unknown): ArrayLike<number> {
  if (Array.isArray(value) || ArrayBuffer.isView(value)) {
    return value as unknown as ArrayLike<number>;
  }
  const v = (value as { _v?: ArrayLike<number> } | null)?._v;
  if (v == null) {
    throw new TypeError(
      'A vector, matrix or array parameter needs an array, a typed array or a Rhodonite math object.'
    );
  }
  return v;
}

function writeValue(target: Float32Array, kind: ParamKind, value: unknown): boolean {
  if (kind === 'f32' || kind === 'i32' || kind === 'u32' || kind === 'bool') {
    let scalar: number;
    if (kind === 'bool') {
      if (typeof value !== 'boolean') {
        throw new TypeError('A bool parameter needs a boolean.');
      }
      scalar = value ? 1 : 0;
    } else {
      if (typeof value !== 'number') {
        throw new TypeError(`A ${kind} parameter needs a number.`);
      }
      scalar = value;
    }
    if (target[0] === scalar) {
      return false;
    }
    target[0] = scalar;
    return true;
  }
  const source = getSourceArray(value);
  const isArrayKind = kind === 'f32[]' || kind === 'i32[]' || kind === 'mat4[]';
  if (!isArrayKind && source.length < target.length) {
    throw new TypeError(`A ${kind} parameter needs ${target.length} numbers, but ${source.length} were given.`);
  }
  const length = Math.min(source.length, target.length);
  let changed = false;
  for (let i = 0; i < length; i++) {
    const element = source[i];
    if (target[i] !== element) {
      target[i] = element;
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
  if (writeValue(variable.value._v as Float32Array, handle.kind, value)) {
    material._notifyParameterValueChanged();
  }
}

function setTextureParam(material: Material, name: string, binding: TextureBinding): void {
  if (!material._allFieldVariables.has(name)) {
    throw missingParamError(material, name);
  }
  let texture: AbstractTexture;
  let sampler: Sampler | undefined;
  if ('textureUID' in binding) {
    texture = binding;
  } else {
    texture = binding.texture;
    sampler = binding.sampler;
  }
  if (sampler == null) {
    sampler = getSharedSampler(material._getEngine(), {
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.Linear,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
    });
  }
  if (material._setTextureBinding(name, texture, sampler)) {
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
   * - `NotTyped`: the material was not created from a material type schema
   * - `UnknownParam`: the material type has no parameter of this name an application sets
   * - `Absent`: the parameter belongs to a disabled feature or to another backend
   * - `TypeMismatch`: the value does not fit the parameter
   */
  readonly kind: 'NotTyped' | 'UnknownParam' | 'Absent' | 'TypeMismatch';
  readonly name: string;
};

/**
 * Sets a parameter by its name, for callers that get the name at run time (an editor, a glTF `KHR_animation_pointer`
 * target). Unlike {@link setParam}, it reports a failure as a result instead of throwing.
 *
 * @param material - A material created from a material type schema
 * @param name - The parameter name
 * @param value - The value
 * @returns Ok, or Err with a {@link SetParamError}
 */
export function setParamByName(material: Material, name: string, value: unknown): Result<void, SetParamError> {
  const fail = (kind: SetParamError['kind'], message: string) =>
    new Err<void, SetParamError>({ message, error: { kind, name } });
  const type = material._materialType;
  if (type == null) {
    return fail('NotTyped', `The material '${material.materialTypeName}' was not created from a material type schema.`);
  }
  const handle = type._getHandle(name) as ParamHandle | undefined;
  if (handle == null) {
    return fail('UnknownParam', `The material type '${type.name}' has no parameter '${name}'.`);
  }
  if (!material._allFieldsInfo.has(name)) {
    return fail('Absent', missingParamError(material, name).message);
  }
  try {
    setParam(material, handle, value as never);
  } catch (error) {
    if (error instanceof TypeError) {
      return fail('TypeMismatch', error.message);
    }
    throw error;
  }
  return new Ok<void, SetParamError>(undefined);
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
 * Declares a material type. See the module documentation for an example.
 *
 * @param schema - The declaration of the material type
 * @returns The material type: its parameter handles and its `create` function
 */
export function defineMaterialType<const S extends MaterialTypeSchema>(schema: S): MaterialType<S> {
  validateSchema(schema);

  const paramEntries = Object.entries(schema.params);
  const handles: HandleInternal[] = [];
  const p: Record<string, HandleInternal> = {};
  let ParamsClass: ReturnType<typeof createParamsClass> | undefined;

  const runtime: MaterialTypeRuntime = {
    name: schema.name,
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

    const flags = schema.flags ?? {};
    const isFeatureFlagOn = (feature: string | undefined) => (feature != null ? enabled[feature] : false);
    const materialContent = new CustomMaterialContent(engine, {
      name: `${schema.name}_${options.additionalName ?? ''}_`,
      isLighting: isFeatureFlagOn(flags.lighting),
      isSkinning: isFeatureFlagOn(flags.skinning),
      isMorphing: isFeatureFlagOn(flags.morphing),
      vertexShader: schema.shaders.webgl.vertex,
      pixelShader: schema.shaders.webgl.pixel,
      vertexShaderWebGpu: schema.shaders.webgpu.vertex,
      pixelShaderWebGpu: schema.shaders.webgpu.pixel,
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
