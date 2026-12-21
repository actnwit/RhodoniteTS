import type { MaterialTypeSchema } from './defineMaterialType';
import { type GltfValueEncoding, isTextureParamKind, type ParamKind } from './MaterialParams';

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

const cache = new WeakMap<MaterialTypeSchema, GltfMaterialBindings>();

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const ANIMATABLE_KINDS: ReadonlySet<ParamKind> = new Set(['f32', 'vec2', 'vec3', 'vec4']);

/**
 * The value kinds a glTF binding can have: glTF material properties are numbers, booleans and fixed-size number
 * arrays. Arrays and matrices have no glTF material counterpart.
 */
const BINDABLE_VALUE_KINDS: ReadonlySet<ParamKind> = new Set(['f32', 'i32', 'u32', 'bool', 'vec2', 'vec3', 'vec4']);

function decodePointerToken(token: string): string {
  return token.replace(/~1/g, '/').replace(/~0/g, '~');
}

/**
 * Resolves a JSON pointer (RFC 6901) relative to an object.
 * @param root - The object, e.g. a glTF material
 * @param pointer - The pointer, `''` for the object itself
 * @returns The value, or undefined when a step of the pointer does not exist
 */
export function resolveJsonPointer(root: unknown, pointer: string): unknown {
  if (pointer === '') {
    return root;
  }
  let current: unknown = root;
  for (const token of pointer.slice(1).split('/')) {
    if (current == null || typeof current !== 'object') {
      return undefined;
    }
    const key = decodePointerToken(token);
    if (!Object.hasOwn(current, key)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function createBindings(schema: MaterialTypeSchema): GltfMaterialBindings {
  const list: GltfMaterialBinding[] = [];
  const byParam = new Map<string, GltfMaterialBinding>();
  const byPointer = new Map<string, GltfMaterialBinding>();
  for (const [name, def] of Object.entries(schema.params)) {
    if (def.gltf == null) {
      continue;
    }
    const options = typeof def.gltf === 'string' ? { pointer: def.gltf } : def.gltf;
    const pointer = options.pointer;
    if (!pointer.startsWith('/') || pointer.endsWith('/')) {
      throw new Error(
        `Material type '${schema.name}': parameter '${name}' has an invalid glTF pointer '${pointer}' (it must start with '/' and name a property).`
      );
    }
    const other = byPointer.get(pointer);
    if (other != null) {
      throw new Error(
        `Material type '${schema.name}': parameters '${other.param}' and '${name}' have the same glTF pointer '${pointer}'.`
      );
    }
    const isTexture = isTextureParamKind(def.kind);
    if (
      isTexture &&
      (options.default != null ||
        options.encoding != null ||
        options.minimum != null ||
        options.exclusiveMinimum != null)
    ) {
      throw new Error(
        `Material type '${schema.name}': texture parameter '${name}' cannot have a glTF default, encoding or range.`
      );
    }
    if (!isTexture && !BINDABLE_VALUE_KINDS.has(def.kind)) {
      throw new Error(
        `Material type '${schema.name}': parameter '${name}' of kind '${def.kind}' cannot have a glTF binding.`
      );
    }
    if (options.encoding === 'angleToDirection' && def.kind !== 'vec2') {
      throw new Error(
        `Material type '${schema.name}': parameter '${name}' with the 'angleToDirection' glTF encoding must be a vec2.`
      );
    }
    if (!isTexture && (def as { solo?: boolean }).solo === true) {
      // A solo value is shared by every material of the type, so importing an asset would change other assets.
      throw new Error(
        `Material type '${schema.name}': solo parameter '${name}' cannot have a glTF binding (it is shared by every material of the type).`
      );
    }
    const separator = pointer.lastIndexOf('/');
    const binding: Mutable<GltfMaterialBinding> = {
      param: name,
      kind: def.kind,
      pointer,
      parentPointer: pointer.slice(0, separator),
      property: decodePointerToken(pointer.slice(separator + 1)),
      default: options.default,
      encoding: options.encoding,
      import: options.import ?? true,
      export: options.export ?? true,
      minimum: options.minimum,
      exclusiveMinimum: options.exclusiveMinimum,
      textureInfoPointer: undefined,
      animatable: options.encoding == null && ANIMATABLE_KINDS.has(def.kind),
    };
    list.push(binding);
    byParam.set(name, binding);
    byPointer.set(pointer, binding);
  }
  const texturePointers = list.filter(binding => isTextureParamKind(binding.kind)).map(binding => binding.pointer);
  for (const binding of list as Mutable<GltfMaterialBinding>[]) {
    binding.textureInfoPointer = texturePointers.find(texture => binding.pointer.startsWith(`${texture}/`));
    Object.freeze(binding);
  }
  return Object.freeze({
    list: Object.freeze(list),
    byParam: (name: string) => byParam.get(name),
    byPointer: (pointer: string) => byPointer.get(pointer),
  });
}

/**
 * Returns the glTF bindings of a material type schema (built once per schema).
 * @param schema - The material type schema, e.g. `PbrUber.schema`
 * @returns The bindings
 */
export function getGltfMaterialBindings(schema: MaterialTypeSchema): GltfMaterialBindings {
  let bindings = cache.get(schema);
  if (bindings == null) {
    bindings = createBindings(schema);
    cache.set(schema, bindings);
  }
  return bindings;
}

/**
 * Returns the texture features of a material type for a glTF material: a feature that has the name of a texture
 * parameter with a glTF binding and that refines another feature (`requires`, e.g. `clearcoatTexture` of `clearcoat`)
 * is enabled when the material has that texture, so that the material samples only the textures it has.
 * @param schema - The material type schema, e.g. `PbrUber.schema`
 * @param materialJson - The glTF material
 * @returns The texture features, enabled or disabled
 */
export function getGltfTextureFeatures(schema: MaterialTypeSchema, materialJson: unknown): Record<string, boolean> {
  const features: Record<string, boolean> = {};
  for (const [name, feature] of Object.entries(schema.features)) {
    const def = schema.params[name];
    if (feature.requires == null || def == null || !isTextureParamKind(def.kind) || def.gltf == null) {
      continue;
    }
    const pointer = typeof def.gltf === 'string' ? def.gltf : def.gltf.pointer;
    features[name] = resolveJsonPointer(materialJson, pointer) != null;
  }
  return features;
}

/**
 * Converts a glTF value to the parameter value of a binding (e.g. an anisotropy rotation angle to `[cos, sin]`).
 * @param binding - The binding
 * @param value - The glTF value
 * @returns The parameter value
 */
export function decodeGltfValue(binding: GltfMaterialBinding, value: number | readonly number[]) {
  if (binding.encoding === 'angleToDirection') {
    const angle = value as number;
    return [Math.cos(angle), Math.sin(angle)] as const;
  }
  return value;
}

/**
 * Converts a parameter value to its glTF value: the inverse of {@link decodeGltfValue}.
 * @param binding - The binding of the parameter
 * @param value - The parameter value
 * @returns The glTF value
 */
export function encodeGltfValue(binding: GltfMaterialBinding, value: number | readonly number[]) {
  if (binding.encoding === 'angleToDirection') {
    const direction = value as readonly number[];
    return Math.atan2(direction[1], direction[0]);
  }
  return value;
}

/**
 * The textureInfo objects that `KHR_materials_unlit` leaves unused: the importer skips them, the exporter does not
 * write them.
 */
export const GLTF_UNLIT_UNUSED_TEXTURES: readonly string[] = [
  '/pbrMetallicRoughness/metallicRoughnessTexture',
  '/normalTexture',
  '/occlusionTexture',
  '/emissiveTexture',
];

/** The values of a `KHR_materials_unlit` material, used instead of the material's own. */
export const GLTF_UNLIT_VALUES: ReadonlyMap<string, number | readonly number[]> = new Map<
  string,
  number | readonly number[]
>([
  ['/pbrMetallicRoughness/metallicFactor', 0],
  ['/pbrMetallicRoughness/roughnessFactor', 1],
  ['/emissiveFactor', [0, 0, 0]],
]);

/**
 * Whether a binding is in a textureInfo that `KHR_materials_unlit` leaves unused.
 * @param binding - The binding
 * @returns Whether `KHR_materials_unlit` leaves it unused
 */
export function isUnusedWhenUnlit(binding: GltfMaterialBinding): boolean {
  return GLTF_UNLIT_UNUSED_TEXTURES.some(path => binding.pointer === path || binding.pointer.startsWith(`${path}/`));
}
