import type { ShaderityObject } from 'shaderity';
import type { Count } from '../../../types/CommonTypes';
import type { IAnimatedValue } from '../../math/IAnimatedValue';
import type { IMatrix44 } from '../../math/IMatrix';
import type { IVector2, IVector3, IVector4 } from '../../math/IVector';
import { type Result } from '../../misc/Result';
import type { Engine } from '../../system/Engine';
import { AbstractTexture } from '../../textures/AbstractTexture';
import { Sampler } from '../../textures/Sampler';
import { CustomMaterialContent, type CustomMaterialContentInit } from '../contents/CustomMaterialContent';
import { type Material } from '../core/Material';
import { type ParamBackend, type ParamDef, type ParamHandle, type ParamKind, type ParamValueOf, type TextureInfoParamHandle, type TextureInfoValue, type TextureInfoView, type TextureParamKind } from './MaterialParams';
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
    readonly webgl: {
        readonly vertex: ShaderityObject | undefined;
        readonly pixel: ShaderityObject | undefined;
    };
    readonly webgpu: {
        readonly vertex: ShaderityObject | undefined;
        readonly pixel: ShaderityObject | undefined;
    };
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
    readonly features: {
        readonly [name: string]: MaterialFeatureDef;
    };
    /**
     * The parameters, in the order of their memory layout. The shaders read a value parameter with `get_<name>`, so its
     * name must not be that of a getter Rhodonite's shaders already have (e.g. `lightDirection`, `time`).
     */
    readonly params: {
        readonly [name: string]: SchemaParamDef;
    };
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
export type FeatureOptions<S extends MaterialTypeSchema> = {
    readonly [F in keyof S['features']]?: boolean;
};
/** The options of `create`. */
export type CreateMaterialOptions<O> = {
    /** Enables / disables the features of the material type. */
    readonly features?: O;
    /** A suffix of the material type name, to register a separate material type (and memory) for these materials. */
    readonly additionalName?: string;
    /** The number of materials per buffer view of the material type. Defaults to `Config.materialCountPerBufferView`. */
    readonly maxInstancesNumber?: Count;
};
type DefaultPresence<D> = D extends {
    readonly default: true;
} ? 'on' : D extends {
    readonly default: false;
} ? 'off' : 'maybe';
type OptionPresence<V, D> = [V] extends [undefined] ? DefaultPresence<D> : [V] extends [true] ? 'on' : [V] extends [false] ? 'off' : 'maybe';
type AllOf<A, B> = [A] extends ['off'] ? 'off' : [B] extends ['off'] ? 'off' : [A | B] extends ['on'] ? 'on' : 'maybe';
/** Whether a feature is enabled for the options O: on, off, or not known at compile time. */
type FeaturePresence<S extends MaterialTypeSchema, O, F> = F extends keyof S['features'] ? S['features'][F] extends {
    readonly requires: infer R extends string;
} ? AllOf<OwnFeaturePresence<S, O, F>, FeaturePresence<S, O, R>> : OwnFeaturePresence<S, O, F> : 'maybe';
/** Whether a feature is enabled for the options O, ignoring the feature it requires. */
type OwnFeaturePresence<S extends MaterialTypeSchema, O, F> = F extends keyof S['features'] ? S['features'][F] extends {
    readonly available: (engine: Engine) => boolean;
} ? OptionPresence<F extends keyof O ? O[F] : undefined, S['features'][F]> extends 'off' ? 'off' : 'maybe' : OptionPresence<F extends keyof O ? O[F] : undefined, S['features'][F]> : 'maybe';
type AnyOf<P> = 'on' extends P ? 'on' : [P] extends ['off'] ? 'off' : 'maybe';
type WhenOf<D> = D extends {
    readonly when: infer W;
} ? (W extends readonly (infer U)[] ? U : W) : never;
type ParamPresence<S extends MaterialTypeSchema, O, D> = ([
    WhenOf<D>
] extends [never] ? 'on' : AnyOf<FeaturePresence<S, O, WhenOf<D>>>) extends infer P ? D extends {
    readonly backends: readonly ParamBackend[];
} ? P extends 'off' ? 'off' : 'maybe' : P : never;
/** The names of the parameters an application sets (not the engine-owned ones). */
type MaterialParamName<S extends MaterialTypeSchema> = {
    [K in keyof S['params']]: S['params'][K] extends {
        readonly owner: 'engine';
    } ? never : K;
}[keyof S['params']];
/** The value type of a parameter definition in the typed API. */
type ParamValueOfDef<D extends ParamDef> = D extends {
    readonly textureInfo: unknown;
} ? TextureInfoValue : ParamValueOf<D['kind']>;
/**
 * The typed parameters of a material created with the feature options O. Parameters that exist in every material
 * of the variant are required; parameters that exist only for some engines or backends are optional; parameters of
 * disabled features are absent. The parameters of a texture's glTF `textureInfo` are not listed: they are set
 * through the texture's value ({@link TextureInfoValue}).
 */
export type MaterialParamsOf<S extends MaterialTypeSchema, O> = {
    -readonly [K in MaterialParamName<S> as ParamPresence<S, O, S['params'][K]> extends 'on' ? K : never]: ParamValueOfDef<S['params'][K]>;
} & {
    -readonly [K in MaterialParamName<S> as ParamPresence<S, O, S['params'][K]> extends 'maybe' ? K : never]?: ParamValueOfDef<S['params'][K]> | undefined;
};
/** A material created from a material type schema, with its typed parameters. */
export type TypedMaterial<P> = Material & {
    readonly params: P;
};
/**
 * The material of a material type whose features are chosen at run time, as the `create*Material` factories return:
 * the parameters of the features are optional, the others required. Use it to type a field that holds such a material.
 */
export type MaterialOfType<T extends {
    readonly schema: MaterialTypeSchema;
}> = TypedMaterial<MaterialParamsOf<T['schema'], FeatureOptions<T['schema']>>>;
/** The handles of the parameters an application sets. */
export type MaterialParamHandles<S extends MaterialTypeSchema> = {
    readonly [K in MaterialParamName<S>]: S['params'][K] extends {
        readonly textureInfo: unknown;
    } ? TextureInfoParamHandle<S['params'][K]['kind'] & TextureParamKind> : ParamHandle<S['params'][K]['kind']>;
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
    create<const O extends FeatureOptions<S> = {}>(engine: Engine, options?: CreateMaterialOptions<O>): TypedMaterial<MaterialParamsOf<S, O>>;
    /**
     * Returns which features a material of this type is created with for the options (after the defaults and the
     * availability checks).
     */
    resolveFeatures(engine: Engine, features?: FeatureOptions<S>): Record<keyof S['features'] & string, boolean>;
};
/** The value read back from a parameter. */
export type ParamReadOf<K extends ParamKind> = K extends 'f32' | 'i32' | 'u32' ? number : K extends 'bool' ? boolean : K extends 'vec2' ? IVector2 : K extends 'vec3' ? IVector3 : K extends 'vec4' ? IVector4 : K extends 'mat4' ? IMatrix44 : K extends 'f32[]' | 'i32[]' | 'mat4[]' ? ArrayLike<number> : {
    readonly texture: AbstractTexture;
    readonly sampler: Sampler | undefined;
};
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
export declare function setParam<K extends TextureParamKind>(material: Material, handle: TextureInfoParamHandle<K>, value: TextureInfoValue): void;
export declare function setParam<K extends ParamKind>(material: Material, handle: ParamHandle<K>, value: ParamValueOf<K>): void;
/**
 * Reads a parameter of a material through its handle. Vectors and matrices are returned as read-only views of the
 * material's memory; they change when the parameter is set. A texture with a glTF `textureInfo` is returned as a
 * live {@link TextureInfoView}.
 *
 * @param material - A material of the handle's material type
 * @param handle - The parameter
 * @returns The value, or undefined when the material does not have the parameter
 */
export declare function getParam<K extends TextureParamKind>(material: Material, handle: TextureInfoParamHandle<K>): TextureInfoView | undefined;
export declare function getParam<K extends ParamKind>(material: Material, handle: ParamHandle<K>): ParamReadOf<K> | undefined;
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
export declare function setParamByName(material: Material, name: string, value: unknown): Result<void, SetParamError>;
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
export declare function getParamByName(material: Material, name: string): unknown;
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
export declare function bindAnimatedValue(material: Material, name: string, value: IAnimatedValue): Result<void, SetParamError>;
/**
 * Declares a material type. See the module documentation for an example.
 *
 * @param schema - The declaration of the material type
 * @returns The material type: its parameter handles and its `create` function
 */
export declare function defineMaterialType<const S extends MaterialTypeSchema>(declaration: S): MaterialType<S>;
export {};
