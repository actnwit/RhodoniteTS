import type { MaterialTypeSchema } from './defineMaterialType';
import { type GltfValueEncoding, type ParamKind } from './MaterialParams';
/**
 * The glTF bindings of a material type: which parameter is stored where in a glTF material. They are derived from the
 * `gltf` options of the schema's parameters, so the glTF importer, the exporter and `KHR_animation_pointer` share one
 * table instead of keeping their own name maps.
 */
/** A parameter's place in a glTF material, resolved from its `gltf` option. */
export type GltfMaterialBinding = {
    /** The parameter name (the shader semantic). */
    readonly param: string;
    readonly kind: ParamKind;
    /** The JSON pointer relative to the glTF material object, e.g. `/pbrMetallicRoughness/baseColorFactor`. */
    readonly pointer: string;
    /** The pointer of the object holding the property, e.g. `/pbrMetallicRoughness`. */
    readonly parentPointer: string;
    /** The property name in its parent object, e.g. `baseColorFactor`. */
    readonly property: string;
    /** The glTF default written when the parent object exists but the property does not; undefined to skip it. */
    readonly default: number | readonly number[] | undefined;
    readonly encoding: GltfValueEncoding | undefined;
    /** Whether the importer sets the parameter from the material JSON. */
    readonly import: boolean;
    /** Whether the exporter writes the parameter to the material JSON. */
    readonly export: boolean;
    /** The smallest value glTF allows; the exporter clamps smaller values. */
    readonly minimum: number | undefined;
    /** The exporter omits values not above it. */
    readonly exclusiveMinimum: number | undefined;
    /**
     * The pointer of the textureInfo holding the property (a texture coordinate set, a `KHR_texture_transform` value,
     * a normal scale, ...), or undefined. Such a property exists in glTF only with its texture.
     */
    readonly textureInfoPointer: string | undefined;
    /**
     * Whether `KHR_animation_pointer` can target the parameter: float values that are stored as they are in glTF
     * (not textures, integer texture coordinate indices or encoded values).
     */
    readonly animatable: boolean;
};
/** The glTF bindings of a material type, in the parameter order of the schema. */
export type GltfMaterialBindings = {
    readonly list: readonly GltfMaterialBinding[];
    /** Returns the binding of a parameter by its name. */
    byParam(name: string): GltfMaterialBinding | undefined;
    /** Returns the binding stored at a pointer relative to the material, e.g. `/emissiveFactor`. */
    byPointer(pointer: string): GltfMaterialBinding | undefined;
};
/**
 * Resolves a JSON pointer (RFC 6901) relative to an object.
 * @param root - The object, e.g. a glTF material
 * @param pointer - The pointer, `''` for the object itself
 * @returns The value, or undefined when a step of the pointer does not exist
 */
export declare function resolveJsonPointer(root: unknown, pointer: string): unknown;
/**
 * Returns the glTF bindings of a material type schema (built once per schema).
 * @param schema - The material type schema, e.g. `PbrUber.schema`
 * @returns The bindings
 */
export declare function getGltfMaterialBindings(schema: MaterialTypeSchema): GltfMaterialBindings;
/**
 * Returns the texture features of a material type for a glTF material: a feature that has the name of a texture
 * parameter with a glTF binding and that refines another feature (`requires`, e.g. `clearcoatTexture` of `clearcoat`)
 * is enabled when the material has that texture, so that the material samples only the textures it has.
 * @param schema - The material type schema, e.g. `PbrUber.schema`
 * @param materialJson - The glTF material
 * @returns The texture features, enabled or disabled
 */
export declare function getGltfTextureFeatures(schema: MaterialTypeSchema, materialJson: unknown): Record<string, boolean>;
/**
 * Converts a glTF value to the parameter value of a binding (e.g. an anisotropy rotation angle to `[cos, sin]`).
 * @param binding - The binding
 * @param value - The glTF value
 * @returns The parameter value
 */
export declare function decodeGltfValue(binding: GltfMaterialBinding, value: number | readonly number[]): number | readonly number[];
/**
 * Converts a parameter value to its glTF value: the inverse of {@link decodeGltfValue}.
 * @param binding - The binding of the parameter
 * @param value - The parameter value
 * @returns The glTF value
 */
export declare function encodeGltfValue(binding: GltfMaterialBinding, value: number | readonly number[]): number | readonly number[];
/**
 * The textureInfo objects that `KHR_materials_unlit` leaves unused: the importer skips them, the exporter does not
 * write them.
 */
export declare const GLTF_UNLIT_UNUSED_TEXTURES: readonly string[];
/** The values of a `KHR_materials_unlit` material, used instead of the material's own. */
export declare const GLTF_UNLIT_VALUES: ReadonlyMap<string, number | readonly number[]>;
/**
 * Whether a binding is in a textureInfo that `KHR_materials_unlit` leaves unused.
 * @param binding - The binding
 * @returns Whether `KHR_materials_unlit` leaves it unused
 */
export declare function isUnusedWhenUnlit(binding: GltfMaterialBinding): boolean;
