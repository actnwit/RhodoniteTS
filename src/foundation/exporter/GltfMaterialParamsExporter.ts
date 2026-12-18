import type { Gltf2MaterialEx } from '../../types/glTF2ForOutput';
import { AlphaMode } from '../definitions/AlphaMode';
import { getGltfMaterialBindingsOf } from '../helpers/materials/PbrUberMaterialType';
import type { Material } from '../materials/core/Material';
import {
  encodeGltfValue,
  GLTF_UNLIT_VALUES,
  type GltfMaterialBinding,
  isUnusedWhenUnlit,
} from '../materials/schema/GltfMaterialBindings';
import { isTextureParamKind } from '../materials/schema/MaterialParams';
import type { AbstractTexture } from '../textures/AbstractTexture';
import type { Sampler } from '../textures/Sampler';

/** Adds a texture (and its image and sampler) to the glTF document; returns its index, or undefined to omit it. */
export type GltfTextureWriter = (texture: AbstractTexture, sampler?: Sampler) => number | undefined;

type GltfValue = number | boolean | readonly number[];

const VECTOR_LENGTHS: { readonly [kind: string]: number | undefined } = { vec2: 2, vec3: 3, vec4: 4 };

/** The relative tolerance under which an exported value counts as equal to its glTF default (float32 storage). */
const DEFAULT_TOLERANCE = 1e-6;

/**
 * Parameters that materials without a schema (e.g. the classic material) store under another name. Their values are
 * exported to the glTF property of the binding.
 */
const LEGACY_PARAM_ALIASES: { readonly [param: string]: string } = {
  baseColorFactor: 'diffuseColorFactor',
  baseColorTexture: 'diffuseColorTexture',
};

/**
 * The glTF defaults of the core properties that `KHR_materials_unlit` sets ({@link GLTF_UNLIT_VALUES}), for material
 * types that do not bind them.
 */
const GLTF_CORE_DEFAULTS: ReadonlyMap<string, number | readonly number[]> = new Map<string, number | readonly number[]>(
  [
    ['/pbrMetallicRoughness/metallicFactor', 1],
    ['/pbrMetallicRoughness/roughnessFactor', 1],
    ['/emissiveFactor', [0, 0, 0]],
  ]
);

/** Extensions glTF requires together: `KHR_materials_dispersion` is defined for volumes only. */
const REQUIRED_EXTENSIONS: readonly (readonly [string, string])[] = [
  ['KHR_materials_dispersion', 'KHR_materials_volume'],
];

function getParameter(material: Material, param: string): unknown {
  const value = material.getParameter(param);
  if (value != null || material._materialType != null) {
    return value;
  }
  const alias = LEGACY_PARAM_ALIASES[param];
  return alias != null ? material.getParameter(alias) : undefined;
}

function getTextureParameter(material: Material, param: string) {
  const value = material.getTextureParameter(param) as [number, AbstractTexture, Sampler | undefined] | undefined;
  if (value != null || material._materialType != null) {
    return value;
  }
  const alias = LEGACY_PARAM_ALIASES[param];
  return alias != null
    ? (material.getTextureParameter(alias) as [number, AbstractTexture, Sampler | undefined] | undefined)
    : undefined;
}

/** Reads a material parameter value (a number, a Scalar or a vector) as a number or a number array. */
function toNumbers(value: unknown): number | readonly number[] | undefined {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  if (value == null || typeof value !== 'object') {
    return undefined;
  }
  const components = ((value as { _v?: unknown })._v ?? value) as ArrayLike<number>;
  if (!ArrayBuffer.isView(components) && !Array.isArray(components)) {
    return undefined;
  }
  const numbers = Array.from(components);
  return numbers.length === 1 ? numbers[0] : numbers;
}

function isSameValue(value: GltfValue, gltfDefault: number | readonly number[]): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) <= DEFAULT_TOLERANCE * Math.max(1, Math.abs(b));
  if (typeof value === 'boolean') {
    return (value ? 1 : 0) === gltfDefault;
  }
  if (typeof value === 'number' || typeof gltfDefault === 'number') {
    return typeof value === 'number' && typeof gltfDefault === 'number' && near(value, gltfDefault);
  }
  return value.length === gltfDefault.length && value.every((v, i) => near(v, gltfDefault[i]));
}

/**
 * Converts a parameter value to the glTF value of its binding: encoded, rounded for integers, clamped to `minimum`
 * (every component of a vector). Returns undefined for a value glTF cannot hold (not finite, a component not above
 * `exclusiveMinimum`, wrong size).
 */
function toGltfValue(binding: GltfMaterialBinding, rawValue: number | readonly number[]): GltfValue | undefined {
  const length = binding.encoding == null ? VECTOR_LENGTHS[binding.kind] : undefined;
  const value = encodeGltfValue(binding, rawValue);
  // A single number for a vector binding (e.g. a Scalar of a material without a schema) does not fit.
  if (typeof value === 'number' ? length != null : length == null || value.length < length) {
    return undefined;
  }
  const components = typeof value === 'number' ? [value] : value.slice(0, length);
  if (!components.every(Number.isFinite)) {
    return undefined;
  }
  if (binding.kind === 'bool') {
    return components[0] !== 0;
  }
  const isInteger = binding.kind === 'i32' || binding.kind === 'u32';
  const result: number[] = [];
  for (const component of components) {
    const v = isInteger ? Math.round(component) : component;
    if (binding.exclusiveMinimum != null && v <= binding.exclusiveMinimum) {
      return undefined;
    }
    result.push(binding.minimum != null ? Math.max(binding.minimum, v) : v);
  }
  return typeof value === 'number' ? result[0] : result;
}

/**
 * Adds the extensions that glTF requires together with an exported extension (`KHR_materials_volume` for
 * `KHR_materials_dispersion`). Call it again whenever extensions are added to the material after
 * {@link exportGltfMaterialParams}, e.g. for animation targets.
 * @param gltfMaterial - The glTF material to complete
 * @param ensureExtensionUsed - Adds an extension name to `extensionsUsed`
 */
export function addRequiredGltfExtensions(
  gltfMaterial: { readonly extensions?: unknown },
  ensureExtensionUsed: (extensionName: string) => void
): void {
  const extensions = gltfMaterial.extensions as Record<string, unknown> | undefined;
  if (extensions == null) {
    return;
  }
  for (const [extension, required] of REQUIRED_EXTENSIONS) {
    if (extensions[extension] != null && extensions[required] == null) {
      extensions[required] = {};
      ensureExtensionUsed(required);
    }
  }
}

/**
 * Writes the parameters of a material to a glTF material, driven by the glTF bindings of the material's type (see
 * {@link getGltfMaterialBindingsOf}): factors, textures, texture coordinate sets, `KHR_texture_transform` and the
 * `KHR_materials_*` extensions. The inverse of `importGltfMaterialParams`.
 *
 * - A value equal to its binding's glTF default is omitted; a value without a default is always written.
 * - A property of a textureInfo (`texCoord`, a transform, a normal scale, ...) is written only with its texture.
 * - Objects (extensions, `KHR_texture_transform`) are created only for the values written into them, and the
 *   extensions are reported through `ensureExtensionUsed`.
 * - A material without lighting is written as `KHR_materials_unlit`: base color only, metallic 0, roughness 1 and no
 *   emission.
 *
 * Alpha mode, `alphaCutoff` and `doubleSided` are written by {@link exportGltfMaterialAlpha}.
 *
 * @param material - The material to export
 * @param gltfMaterial - The glTF material to write to
 * @param writeTexture - Adds a texture to the glTF document and returns its index
 * @param ensureExtensionUsed - Adds an extension name to `extensionsUsed`
 */
export function exportGltfMaterialParams(
  material: Material,
  gltfMaterial: Gltf2MaterialEx,
  writeTexture: GltfTextureWriter,
  ensureExtensionUsed: (extensionName: string) => void
): void {
  const bindings = getGltfMaterialBindingsOf(material);
  const isUnlit = material.isLighting === false;
  const root = gltfMaterial as unknown as Record<string, unknown>;

  /** Sets a value at a pointer, creating the objects on the way. */
  const put = (pointer: string, value: unknown) => {
    const keys = pointer
      .slice(1)
      .split('/')
      .map(token => token.replace(/~1/g, '/').replace(/~0/g, '~'));
    let parent = root;
    for (let i = 0; i < keys.length - 1; i++) {
      parent[keys[i]] ??= {};
      parent = parent[keys[i]] as Record<string, unknown>;
    }
    parent[keys[keys.length - 1]] = value;
    // Every object created under an `extensions` object is an extension.
    keys.forEach((key, i) => {
      if (i > 0 && keys[i - 1] === 'extensions') {
        ensureExtensionUsed(key);
      }
    });
  };

  const isSkipped = (binding: GltfMaterialBinding) =>
    !binding.export || (isUnlit && (isUnusedWhenUnlit(binding) || binding.pointer.startsWith('/extensions/')));

  if (isUnlit) {
    put('/extensions/KHR_materials_unlit', {});
  }

  const exportedTextureInfos = new Set<string>();
  for (const binding of bindings.list) {
    if (!isTextureParamKind(binding.kind) || isSkipped(binding)) {
      continue;
    }
    const textureParameter = getTextureParameter(material, binding.param);
    const texture = textureParameter?.[1];
    if (texture == null) {
      continue;
    }
    const index = writeTexture(texture, textureParameter![2]);
    if (index == null) {
      continue;
    }
    put(binding.pointer, { index });
    exportedTextureInfos.add(binding.pointer);
  }

  for (const binding of bindings.list) {
    if (isTextureParamKind(binding.kind) || isSkipped(binding)) {
      continue;
    }
    if (binding.textureInfoPointer != null && !exportedTextureInfos.has(binding.textureInfoPointer)) {
      continue;
    }
    const rawValue =
      (isUnlit ? GLTF_UNLIT_VALUES.get(binding.pointer) : undefined) ??
      toNumbers(getParameter(material, binding.param));
    if (rawValue == null) {
      continue;
    }
    const value = toGltfValue(binding, rawValue);
    if (value == null || (binding.default != null && isSameValue(value, binding.default))) {
      continue;
    }
    put(binding.pointer, value);
  }

  // The unlit fallback values of the core material (metallic 0) do not depend on the parameters of the material type:
  // a viewer without KHR_materials_unlit renders the material as nonmetallic.
  if (isUnlit) {
    for (const [pointer, value] of GLTF_UNLIT_VALUES) {
      const gltfDefault = GLTF_CORE_DEFAULTS.get(pointer);
      if (bindings.byPointer(pointer) == null && gltfDefault != null && !isSameValue(value, gltfDefault)) {
        put(pointer, value);
      }
    }
  }

  addRequiredGltfExtensions(gltfMaterial, ensureExtensionUsed);
}

/**
 * Writes the alpha mode of a material to a glTF material, `alphaCutoff` for alpha mode MASK (omitted when it is the
 * glTF default 0.5) and `doubleSided` when the material does not cull faces.
 * @param material - The material to export
 * @param gltfMaterial - The glTF material to write to
 */
export function exportGltfMaterialAlpha(material: Material, gltfMaterial: Gltf2MaterialEx): void {
  gltfMaterial.alphaMode = material.alphaMode.toGltfString();
  if (material.alphaMode === AlphaMode.Mask) {
    const binding = getGltfMaterialBindingsOf(material).byPointer('/alphaCutoff');
    const rawValue = binding != null ? toNumbers(material.getParameter(binding.param)) : undefined;
    const value = binding != null && rawValue != null ? toGltfValue(binding, rawValue) : undefined;
    if (typeof value === 'number' && !(binding!.default != null && isSameValue(value, binding!.default))) {
      gltfMaterial.alphaCutoff = value;
    }
  }
  if (!material.cullFace) {
    gltfMaterial.doubleSided = true;
  }
}
