import type { TextureColorSpace } from '../../definitions/TextureColorSpace';
import type { IVector2 } from '../../math/IVector';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import type { Sampler } from '../../textures/Sampler';
/**
 * The parameter definitions of a material type schema (see {@link defineMaterialType}).
 *
 * A parameter definition is the single source of a material parameter: the shader declarations, the memory layout,
 * the TypeScript type of its value and the editor metadata are all derived from it.
 */
/** Scalar parameter kinds. `bool` is stored as 0 / 1. */
export type ScalarParamKind = 'f32' | 'i32' | 'u32' | 'bool';
/** Float vector parameter kinds. */
export type VectorParamKind = 'vec2' | 'vec3' | 'vec4';
/** Array parameter kinds; their length is given by `arrayLength`. */
export type ArrayParamKind = 'f32[]' | 'i32[]' | 'mat4[]';
/** Kinds of the parameters that are stored in the material data (everything but textures). */
export type ValueParamKind = ScalarParamKind | VectorParamKind | 'mat4' | ArrayParamKind;
/** Texture parameter kinds. */
export type TextureParamKind = 'texture2d' | 'textureCube' | 'texture2dArray';
/** Every parameter kind. */
export type ParamKind = ValueParamKind | TextureParamKind;
/** The rendering backends a parameter can be declared for. */
export type ParamBackend = 'webgl' | 'webgpu';
/** The shader stages that read a parameter. */
export type ParamStage = 'vertex' | 'pixel' | 'both';
/**
 * Who writes a parameter. `material` parameters are set by the application and appear in the typed `params` of a
 * material; `engine` parameters (shadow maps, environment cube maps, the back buffer, ...) are written by the engine
 * and stay out of the typed API.
 */
export type ParamOwner = 'material' | 'engine';
/** The dummy textures a texture parameter can start with (see `DummyTextures`). */
export type FallbackTextureName = 'white' | 'black' | 'blue' | 'zero' | 'anisotropy' | 'blackCube' | 'depthMomentArray' | 'sheenLut';
/**
 * The sampler a texture parameter starts with: `none` (the renderer's default), a new `repeat` sampler (linear,
 * repeat) or the engine's `clamp` shared sampler (linear, clamp to edge).
 */
export type InitialSamplerName = 'none' | 'repeat' | 'clamp';
/** Settings of a value parameter that may differ per backend. */
export type ValueParamBackendOverride = {
    /** The kind declared for the backend; the value type of the typed API stays the one of the definition. */
    readonly kind?: ScalarParamKind;
};
/** Settings of a texture parameter that may differ per backend. */
export type TextureParamBackendOverride = {
    readonly internal?: boolean;
    readonly sampler?: InitialSamplerName;
};
/**
 * How a glTF value is converted to the parameter value. `angleToDirection`: the glTF value is an angle in radians and
 * the parameter stores `[cos, sin]` of it (`KHR_materials_anisotropy` rotation).
 */
export type GltfValueEncoding = 'angleToDirection';
/**
 * Where a parameter is stored in a glTF material: a JSON pointer relative to the material object, e.g.
 * `/pbrMetallicRoughness/baseColorFactor`. A texture parameter points to its textureInfo object. The glTF importer,
 * the exporter and `KHR_animation_pointer` (`/materials/<index><pointer>`) use it.
 *
 * The string form is the pointer alone; the object form adds:
 * - `default`: the glTF default, written by the importer when the object holding the property exists but the property
 *   does not (e.g. a `KHR_materials_*` factor). Without it the importer writes present values only.
 * - `encoding`: how the glTF value is converted (see {@link GltfValueEncoding}). Encoded parameters are not animated
 *   through `KHR_animation_pointer`.
 * - `import` / `export`: `false` when the importer / exporter handles the parameter itself (e.g. `alphaCutoff`, which
 *   applies to alpha mode MASK only); the binding still serves `KHR_animation_pointer`.
 * - `minimum` / `exclusiveMinimum`: the range glTF allows (as in the glTF JSON schemas). The exporter clamps a value
 *   below `minimum` and omits a value not above `exclusiveMinimum`.
 *
 * The exporter omits a value equal to `default`, so give `default` wherever glTF defines one for an omitted property.
 */
export type GltfParamBinding = string | {
    readonly pointer: string;
    readonly default?: number | readonly number[];
    readonly encoding?: GltfValueEncoding;
    readonly import?: boolean;
    readonly export?: boolean;
    readonly minimum?: number;
    readonly exclusiveMinimum?: number;
};
/** Options shared by every parameter definition. */
export type CommonParamOptions = {
    /** Where the parameter is stored in a glTF material (see {@link GltfParamBinding}). */
    readonly gltf?: GltfParamBinding;
    /**
     * The feature(s) of the material type whose shader code declares the parameter; the parameter exists when any of
     * them is enabled. Parameters without `when` always exist.
     */
    readonly when?: string | readonly string[];
    /** The shader stages that read the parameter. Defaults to `pixel`. */
    readonly stage?: ParamStage;
    /** Who writes the parameter. Defaults to `material`. */
    readonly owner?: ParamOwner;
    /** The backends whose shaders declare the parameter. Defaults to every backend. */
    readonly backends?: readonly ParamBackend[];
    /** Whether the renderer sets the parameter itself instead of binding it automatically (`isInternalSetting`). */
    readonly internal?: boolean;
    /** Whether the material inspector hides the parameter. */
    readonly hidden?: boolean;
    /** The minimum value shown by the material inspector. */
    readonly min?: number;
    /** The maximum value shown by the material inspector. */
    readonly max?: number;
};
/** Options of a value parameter definition. */
export type ValueParamOptions = CommonParamOptions & {
    /** The step of the material inspector's value editor. */
    readonly step?: number;
    /** Whether one value is shared by every material of the type (`soloDatum`). */
    readonly solo?: boolean;
    /** Whether WebGL2 reads the parameter from a uniform instead of the data texture. */
    readonly uniform?: boolean;
    readonly webgl?: ValueParamBackendOverride;
    readonly webgpu?: ValueParamBackendOverride;
};
/**
 * Options of a texture parameter definition. The texture slot (WebGL2 texture unit, WebGPU binding) is not an option:
 * each material type variant numbers its textures from 1 in declaration order (see `defineMaterialType`).
 */
export type TextureParamOptions = CommonParamOptions & {
    /**
     * The sampler the parameter starts with. Defaults to `none` on WebGL2 and to `repeat` on WebGPU, whose bind groups
     * need a sampler for every texture.
     */
    readonly sampler?: InitialSamplerName;
    readonly webgl?: TextureParamBackendOverride;
    readonly webgpu?: TextureParamBackendOverride;
    /**
     * Declares the glTF `textureInfo` of the texture with it: the texture coordinate set and the `KHR_texture_transform`
     * values, as the parameters `<base>TexcoordIndex` and `<name>TransformScale` / `Offset` / `Rotation` (`<name>` is
     * the texture's name and must end with `Texture`; `<base>` is the name without it). Their glTF bindings are derived
     * from the texture's `gltf` pointer. The texture's value in `material.params` then also takes these values (see
     * {@link TextureInfoValue}).
     *
     * The parameters exist when the texture does; `when` gives them other features (`'always'` for no feature), for a
     * shader that reads them when the texture is absent. These features must include the texture's, so that the
     * parameters exist whenever the texture does.
     */
    readonly textureInfo?: true | {
        readonly when: string | readonly string[];
    };
    /**
     * The transfer function the shader expects the RGB channels of the texture to be encoded with: `srgb` when the
     * shader decodes them to linear (glTF color textures), `linear` when it reads them as data (normals, roughness,
     * occlusion). Binding a texture whose `colorSpace` is known and different logs a warning. Leave it out when the
     * shader reads only the alpha channel, which is linear in both, or accepts either.
     */
    readonly colorSpace?: TextureColorSpace;
};
/** The initial value of a value parameter, or a function that computes it from the engine (e.g. its config). */
export type InitialParamValue = number | readonly number[] | ((engine: Engine) => number | readonly number[]);
/** A value parameter definition. */
export type ValueParamDef<K extends ValueParamKind = ValueParamKind> = ValueParamOptions & {
    readonly kind: K;
    readonly initial: InitialParamValue;
    /** The array length of an array parameter, or a function that computes it from the engine. */
    readonly arrayLength?: number | ((engine: Engine) => number);
};
/** A texture parameter definition. */
export type TextureParamDef<K extends TextureParamKind = TextureParamKind> = TextureParamOptions & {
    readonly kind: K;
    readonly fallback: FallbackTextureName;
};
/** Any parameter definition. */
export type ParamDef = ValueParamDef | TextureParamDef;
/** A set of parameter definitions keyed by the parameter name (the shader semantic). */
export type ParamDefs = {
    readonly [name: string]: ParamDef;
};
/**
 * Builders of parameter definitions.
 *
 * ```ts
 * const params = {
 *   baseColorFactor: param.vec4([1, 1, 1, 1], { min: 0, max: 1, step: 0.001 }),
 *   baseColorTexture: param.texture2d('white', { gltf: '/pbrMetallicRoughness/baseColorTexture' }),
 * };
 * ```
 */
export declare const param: {
    f32: <const O extends ValueParamOptions = {}>(initial: InitialParamValue, options?: O) => O & {
        readonly kind: "f32";
        readonly initial: InitialParamValue;
    };
    /**
     * An integer parameter. Single integers are stored as 32-bit floats (the material data layout), so `setParam`
     * accepts only integers whose magnitude is at most 2^24, where floats are exact. The PBR texture coordinate indices
     * (0..7) are far inside this range. `i32Array` elements are stored as 32-bit integers.
     */
    i32: <const O extends ValueParamOptions = {}>(initial: InitialParamValue, options?: O) => O & {
        readonly kind: "i32";
        readonly initial: InitialParamValue;
    };
    /** A non-negative integer parameter, stored like `i32` (integers up to 2^24). */
    u32: <const O extends ValueParamOptions = {}>(initial: InitialParamValue, options?: O) => O & {
        readonly kind: "u32";
        readonly initial: InitialParamValue;
    };
    bool: <const O extends ValueParamOptions = {}>(initial: boolean, options?: O) => O & {
        readonly kind: "bool";
        readonly initial: InitialParamValue;
    };
    vec2: <const O extends ValueParamOptions = {}>(initial: readonly [number, number], options?: O) => O & {
        readonly kind: "vec2";
        readonly initial: InitialParamValue;
    };
    vec3: <const O extends ValueParamOptions = {}>(initial: readonly [number, number, number], options?: O) => O & {
        readonly kind: "vec3";
        readonly initial: InitialParamValue;
    };
    vec4: <const O extends ValueParamOptions = {}>(initial: readonly [number, number, number, number], options?: O) => O & {
        readonly kind: "vec4";
        readonly initial: InitialParamValue;
    };
    /** A 4x4 matrix parameter; `initial` gives its 16 elements in column-major order. */
    mat4: <const O extends ValueParamOptions = {}>(initial: readonly number[], options?: O) => O & {
        readonly kind: "mat4";
        readonly initial: InitialParamValue;
    };
    /** An array parameter of floats; `initial` gives every element (a number) or the whole array. */
    f32Array: <const O extends ValueParamOptions = {}>(arrayLength: number | ((engine: Engine) => number), initial: InitialParamValue, options?: O) => O & {
        kind: "f32[]";
        initial: InitialParamValue;
        arrayLength: number | ((engine: Engine) => number);
    };
    /** An array parameter of integers; `initial` gives every element (a number) or the whole array. */
    i32Array: <const O extends ValueParamOptions = {}>(arrayLength: number | ((engine: Engine) => number), initial: InitialParamValue, options?: O) => O & {
        kind: "i32[]";
        initial: InitialParamValue;
        arrayLength: number | ((engine: Engine) => number);
    };
    /** An array parameter of 4x4 matrices (column major); `initial` gives every element (a number) or the whole array. */
    mat4Array: <const O extends ValueParamOptions = {}>(arrayLength: number | ((engine: Engine) => number), initial: InitialParamValue, options?: O) => O & {
        kind: "mat4[]";
        initial: InitialParamValue;
        arrayLength: number | ((engine: Engine) => number);
    };
    texture2d: <const O extends TextureParamOptions = {}>(fallback: FallbackTextureName, options?: O) => O & {
        readonly kind: "texture2d";
        readonly fallback: FallbackTextureName;
    };
    textureCube: <const O extends TextureParamOptions = {}>(fallback: FallbackTextureName, options?: O) => O & {
        readonly kind: "textureCube";
        readonly fallback: FallbackTextureName;
    };
    texture2dArray: <const O extends TextureParamOptions = {}>(fallback: FallbackTextureName, options?: O) => O & {
        readonly kind: "texture2dArray";
        readonly fallback: FallbackTextureName;
    };
};
/** Returns whether a parameter kind is a texture kind. */
export declare function isTextureParamKind(kind: ParamKind): kind is TextureParamKind;
/**
 * A float vector given as a tuple, a typed array or a Rhodonite vector or color (anything with `_v`, such as
 * `Vector4`, `MutableVector4` or `ColorRgba`). The math classes declare `_v` as any typed array, so it is typed as an
 * array-like here. A value with too few elements (a `Vector3` for a `vec4` parameter) throws a `TypeError` when it is
 * set.
 */
export type Vec2Like = readonly [number, number] | Float32Array | {
    readonly _v: ArrayLike<number>;
};
export type Vec3Like = readonly [number, number, number] | Float32Array | {
    readonly _v: ArrayLike<number>;
};
export type Vec4Like = readonly [number, number, number, number] | Float32Array | {
    readonly _v: ArrayLike<number>;
};
/** A 4x4 matrix in column-major order, as an array, a typed array or a Rhodonite matrix. */
export type Mat4Like = ArrayLike<number> | {
    readonly _v: ArrayLike<number>;
};
/** The elements of an array parameter. */
export type ArrayParamLike = ArrayLike<number> | {
    readonly _v: ArrayLike<number>;
};
/** A texture with an optional sampler. A bare texture uses a linear, repeating sampler. */
export type TextureBinding = AbstractTexture | {
    readonly texture: AbstractTexture;
    readonly sampler?: Sampler;
};
/**
 * The fields of a texture with a glTF `textureInfo` (see `textureInfo` in {@link TextureParamOptions}) to change,
 * named as in glTF. Omitted fields keep their values, except the sampler: a texture given without a sampler is bound
 * with a linear, repeating sampler, as a bare texture is.
 */
export type TextureInfoPatch = {
    readonly texture?: AbstractTexture;
    readonly sampler?: Sampler;
    /** The texture coordinate set. */
    readonly texCoord?: number;
    /** The `KHR_texture_transform` offset. */
    readonly offset?: Vec2Like;
    /** The `KHR_texture_transform` scale. */
    readonly scale?: Vec2Like;
    /** The `KHR_texture_transform` rotation in radians. */
    readonly rotation?: number;
};
/**
 * The value of a texture with a glTF `textureInfo` in the typed API: a texture (bound with a linear, repeating
 * sampler, the other fields unchanged) or the fields to change.
 *
 * ```ts
 * material.params.baseColorTexture = texture;
 * material.params.baseColorTexture = { texture, sampler, texCoord: 1 };
 * material.params.baseColorTexture = { offset: [0.5, 0] }; // the other fields keep their values
 * ```
 */
export type TextureInfoValue = AbstractTexture | TextureInfoPatch;
/**
 * A live view of a texture with a glTF `textureInfo`, as reading `material.params.<texture>`, {@link getParam} and
 * {@link getParamByName} return it: its properties read the material's current values, and setting `texCoord`,
 * `offset`, `scale` or `rotation` writes them. It can be given to another material as a {@link TextureInfoPatch}.
 *
 * It has no own properties, so spreading it (`{ ...view }`) gives an empty object, which the setter rejects. To keep
 * the current values, copy the fields: `{ texture: view.texture, sampler: view.sampler, offset: view.offset.clone() }`.
 */
export interface TextureInfoView {
    readonly texture: AbstractTexture;
    readonly sampler: Sampler | undefined;
    get texCoord(): number;
    set texCoord(value: number);
    /** A read-only view of the material's memory. */
    get offset(): IVector2;
    set offset(value: Vec2Like);
    /** A read-only view of the material's memory. */
    get scale(): IVector2;
    set scale(value: Vec2Like);
    get rotation(): number;
    set rotation(value: number);
}
/** The value type of a parameter kind in the typed API. */
export type ParamValueOf<K extends ParamKind> = K extends 'f32' | 'i32' | 'u32' ? number : K extends 'bool' ? boolean : K extends 'vec2' ? Vec2Like : K extends 'vec3' ? Vec3Like : K extends 'vec4' ? Vec4Like : K extends 'mat4' ? Mat4Like : K extends ArrayParamKind ? ArrayParamLike : K extends TextureParamKind ? TextureBinding : never;
/**
 * A typed handle of a parameter of a material type. Handles are the fast path of the typed API: writing through a
 * handle goes straight to the material's memory without a lookup by name.
 */
export type ParamHandle<K extends ParamKind = ParamKind> = {
    /** The parameter name (the shader semantic). */
    readonly name: string;
    readonly kind: K;
    /** The index of the parameter in its material type (stable across the variants of the type). */
    readonly index: number;
};
/** The handle of a texture with a glTF `textureInfo` (see `textureInfo` in {@link TextureParamOptions}). */
export type TextureInfoParamHandle<K extends TextureParamKind = TextureParamKind> = ParamHandle<K> & {
    readonly textureInfo: true;
};
