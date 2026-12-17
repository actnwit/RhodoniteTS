import type { RnM2Material, RnM2TextureInfo } from '../../types/RnM2';
import { getGltfMaterialBindingsOf } from '../helpers/materials/PbrUberMaterialType';
import type { Material } from '../materials/core/Material';
import {
  decodeGltfValue,
  type GltfMaterialBinding,
  resolveJsonPointer,
} from '../materials/schema/GltfMaterialBindings';
import { isTextureParamKind } from '../materials/schema/MaterialParams';
import { Vector2 } from '../math/Vector2';
import { Vector3 } from '../math/Vector3';
import { Vector4 } from '../math/Vector4';
import type { Sampler } from '../textures/Sampler';
import type { Texture } from '../textures/Texture';

/** The textureInfo objects that KHR_materials_unlit leaves unused; their textures and properties are not imported. */
const UNLIT_UNUSED_TEXTURES = [
  '/pbrMetallicRoughness/metallicRoughnessTexture',
  '/normalTexture',
  '/occlusionTexture',
  '/emissiveTexture',
] as const;

/** The values a KHR_materials_unlit material gets, set when the object holding the property exists. */
const UNLIT_VALUES: readonly (readonly [string, number | readonly number[]])[] = [
  ['/pbrMetallicRoughness/metallicFactor', 0],
  ['/pbrMetallicRoughness/roughnessFactor', 1],
  ['/emissiveFactor', [0, 0, 0]],
];

function isUnusedWhenUnlit(binding: GltfMaterialBinding) {
  return UNLIT_UNUSED_TEXTURES.some(path => binding.pointer === path || binding.pointer.startsWith(`${path}/`));
}

/** Converts a glTF value to the value `Material.setParameter` takes. */
function toParameterValue(value: number | readonly number[]) {
  if (typeof value === 'number') {
    return value;
  }
  switch (value.length) {
    case 2:
      return Vector2.fromCopyArray2(value as [number, number]);
    case 3:
      return Vector3.fromCopyArray3(value as [number, number, number]);
    case 4:
      return Vector4.fromCopyArray4(value as [number, number, number, number]);
    default:
      throw new Error(`Unsupported glTF material value length: ${value.length}`);
  }
}

function setValue(material: Material, binding: GltfMaterialBinding, value: number | readonly number[]) {
  material.setParameter(binding.param, toParameterValue(decodeGltfValue(binding, value)));
}

/**
 * Sets the parameters of a material from a glTF material, driven by the glTF bindings of the material's type (see
 * {@link getGltfMaterialBindingsOf}): factors, textures with their samplers, texture coordinate sets,
 * `KHR_texture_transform` and the `KHR_materials_*` properties.
 *
 * - A present property is written. An omitted one is written with its glTF default when the binding has one and the
 *   object holding it exists (e.g. the factors of a present `KHR_materials_*` extension).
 * - Parameters are written by name, so materials without the parameter (another material type or a disabled feature)
 *   ignore it.
 * - `KHR_materials_unlit` materials skip the metallic-roughness, normal, occlusion and emissive textures and get
 *   metallic 0, roughness 1 and no emission.
 *
 * Alpha mode, `alphaCutoff` and `doubleSided` are not parameters of the bindings' importer; the caller sets them.
 *
 * @param material - The material to set
 * @param materialJson - The glTF material
 * @param rnTextures - The textures of the glTF model, by image index
 * @param rnSamplers - The samplers of the glTF model, by sampler index
 */
export function importGltfMaterialParams(
  material: Material,
  materialJson: RnM2Material,
  rnTextures: Texture[],
  rnSamplers: Sampler[]
): void {
  const bindings = getGltfMaterialBindingsOf(material);
  const isUnlit = materialJson.extensions?.KHR_materials_unlit != null;

  for (const binding of bindings.list) {
    if (!binding.import || (isUnlit && isUnusedWhenUnlit(binding))) {
      continue;
    }
    if (isTextureParamKind(binding.kind)) {
      const texture = (resolveJsonPointer(materialJson, binding.pointer) as RnM2TextureInfo | undefined)?.texture;
      if (texture?.source == null) {
        continue;
      }
      const sampler = texture.sampler != null ? rnSamplers[texture.sampler] : undefined;
      material.setTextureParameter(binding.param, rnTextures[texture.source], sampler);
      continue;
    }
    const parent = resolveJsonPointer(materialJson, binding.parentPointer);
    if (parent == null || typeof parent !== 'object') {
      continue;
    }
    const value = ((parent as Record<string, unknown>)[binding.property] ?? binding.default) as
      | number
      | readonly number[]
      | undefined;
    if (value != null) {
      setValue(material, binding, value);
    }
  }

  if (isUnlit) {
    for (const [pointer, value] of UNLIT_VALUES) {
      const binding = bindings.byPointer(pointer);
      if (binding != null && resolveJsonPointer(materialJson, binding.parentPointer) != null) {
        setValue(material, binding, value);
      }
    }
  }
}
