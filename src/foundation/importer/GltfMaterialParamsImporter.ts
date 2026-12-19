import type { RnM2Material, RnM2Texture, RnM2TextureInfo } from '../../types/RnM2';
import type { TextureColorSpace } from '../definitions/TextureColorSpace';
import { getGltfMaterialBindingsOf } from '../helpers/materials/PbrUberMaterialType';
import type { Material } from '../materials/core/Material';
import { type MaterialTypeSchema, setParamByName } from '../materials/schema/defineMaterialType';
import {
  decodeGltfValue,
  GLTF_UNLIT_VALUES,
  type GltfMaterialBinding,
  getGltfMaterialBindings,
  isUnusedWhenUnlit,
  resolveJsonPointer,
} from '../materials/schema/GltfMaterialBindings';
import { isTextureParamKind, type TextureParamDef } from '../materials/schema/MaterialParams';
import { Vector2 } from '../math/Vector2';
import { Vector3 } from '../math/Vector3';
import { Vector4 } from '../math/Vector4';
import { Logger } from '../misc/Logger';
import type { Sampler } from '../textures/Sampler';
import type { Texture } from '../textures/Texture';

const VECTOR_LENGTHS: { readonly [kind: string]: number } = { vec2: 2, vec3: 3, vec4: 4 };

/**
 * Checks a glTF value against the binding (the asset is external data) and returns it as a number or a number array,
 * or undefined when it does not fit.
 */
function readGltfValue(binding: GltfMaterialBinding, value: unknown): number | readonly number[] | undefined {
  const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (binding.encoding != null) {
    // Encoded values are given in glTF as a single number (e.g. an angle).
    return isNumber(value) ? value : undefined;
  }
  switch (binding.kind) {
    case 'f32':
    case 'i32':
    case 'u32':
      return isNumber(value) ? value : undefined;
    case 'bool':
      if (typeof value === 'boolean') {
        return value ? 1 : 0;
      }
      return isNumber(value) ? value : undefined;
    default: {
      const length = VECTOR_LENGTHS[binding.kind];
      if (length != null && Array.isArray(value) && value.length === length && value.every(isNumber)) {
        return value;
      }
      return undefined;
    }
  }
}

/** Converts a value to the value `Material.setParameter` takes. */
function toParameterValue(value: number | readonly number[]) {
  if (typeof value === 'number') {
    return value;
  }
  switch (value.length) {
    case 2:
      return Vector2.fromCopyArray2(value as [number, number]);
    case 3:
      return Vector3.fromCopyArray3(value as [number, number, number]);
    default:
      return Vector4.fromCopyArray4(value as [number, number, number, number]);
  }
}

function hasOwn(object: object, key: string) {
  return Object.hasOwn(object, key);
}

/** Returns the glTF texture a textureInfo refers to: the one the loader linked, or the one at its `index`. */
function getTextureOf(info: unknown, gltfTextures: readonly RnM2Texture[] | undefined): RnM2Texture | undefined {
  if (info == null || typeof info !== 'object') {
    return undefined;
  }
  const textureInfo = info as RnM2TextureInfo;
  if (textureInfo.texture != null) {
    return textureInfo.texture;
  }
  // Texture infos of extensions the loader does not know are not linked; resolve their index.
  return typeof textureInfo.index === 'number' ? gltfTextures?.[textureInfo.index] : undefined;
}

/**
 * Calls `callback` with the image of every texture reference (an object with a numeric `index`, as glTF texture infos
 * and the texture uniforms of `RHODONITE_materials_node`) found anywhere in a glTF material, extensions included.
 *
 * Only plain objects and arrays are walked, each once (the loader links shared objects into the JSON), with an
 * explicit stack so that deep data cannot exhaust the call stack. The texture that the loader links into a texture
 * reference (the object at `gltfTextures[index]`) is not walked: the reference's `index` already names it. Any other
 * `texture` property (e.g. a node uniform named `texture`) is.
 */
function forEachReferencedImage(
  root: unknown,
  gltfTextures: readonly RnM2Texture[] | undefined,
  callback: (image: number) => void
): void {
  const visited = new Set<object>();
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const value = stack.pop();
    if (value == null || typeof value !== 'object' || visited.has(value)) {
      continue;
    }
    visited.add(value);
    if (Array.isArray(value)) {
      // Pushed one by one: spreading a large array into push() can exceed the engine's argument count limit.
      for (const item of value) {
        stack.push(item);
      }
      continue;
    }
    if (Object.getPrototypeOf(value) !== Object.prototype) {
      continue;
    }
    const record = value as Record<string, unknown>;
    const referencedTexture = typeof record.index === 'number' ? gltfTextures?.[record.index] : undefined;
    if (referencedTexture?.source != null) {
      callback(referencedTexture.source);
    }
    for (const [key, child] of Object.entries(record)) {
      if (!(key === 'texture' && child === referencedTexture)) {
        stack.push(child);
      }
    }
  }
}

/**
 * Sets the parameters of a material from a glTF material, driven by the glTF bindings of the material's type (see
 * {@link getGltfMaterialBindingsOf}): factors, textures with their samplers, texture coordinate sets,
 * `KHR_texture_transform` and the `KHR_materials_*` properties.
 *
 * - A present property is written. An omitted one is written with its glTF default when the binding has one and the
 *   object holding it exists (e.g. the factors of a present `KHR_materials_*` extension).
 * - A present value of the wrong type or size is skipped with a warning.
 * - Parameters are written by name, so materials without the parameter (another material type or a disabled feature)
 *   ignore it.
 * - `KHR_materials_unlit` materials skip the metallic-roughness, normal, occlusion and emissive textures and get
 *   metallic 0, roughness 1 and no emission.
 * - A texture whose image is not loaded (e.g. by `convertToRhodoniteObjectSimple`) leaves the fallback texture bound.
 *
 * Alpha mode, `alphaCutoff` and `doubleSided` are not parameters of the bindings' importer; the caller sets them.
 *
 * @param material - The material to set
 * @param materialJson - The glTF material
 * @param rnTextures - The textures of the glTF model, by image index
 * @param rnSamplers - The samplers of the glTF model, by sampler index
 * @param gltfTextures - The textures of the glTF model, to resolve texture infos the loader did not link
 */
export function importGltfMaterialParams(
  material: Material,
  materialJson: RnM2Material,
  rnTextures: Texture[],
  rnSamplers: Sampler[],
  gltfTextures?: readonly RnM2Texture[]
): void {
  const bindings = getGltfMaterialBindingsOf(material);
  const isUnlit = materialJson.extensions?.KHR_materials_unlit != null;

  for (const binding of bindings.list) {
    if (!binding.import || (isUnlit && isUnusedWhenUnlit(binding))) {
      continue;
    }
    if (isTextureParamKind(binding.kind)) {
      const texture = getTextureOf(resolveJsonPointer(materialJson, binding.pointer), gltfTextures);
      if (texture?.source == null) {
        continue;
      }
      const rnTexture = rnTextures[texture.source];
      if (rnTexture == null) {
        continue;
      }
      const sampler = texture.sampler != null ? rnSamplers[texture.sampler] : undefined;
      // Binding a texture does not change the alpha mode: the caller sets the glTF alphaMode (OPAQUE when omitted).
      setParamByName(material, binding.param, { texture: rnTexture, sampler });
      continue;
    }
    const parent = resolveJsonPointer(materialJson, binding.parentPointer);
    if (parent == null || typeof parent !== 'object') {
      continue;
    }
    const unlitValue = isUnlit ? GLTF_UNLIT_VALUES.get(binding.pointer) : undefined;
    let value: number | readonly number[] | undefined;
    if (unlitValue != null) {
      value = unlitValue;
    } else if (hasOwn(parent, binding.property)) {
      const raw = (parent as Record<string, unknown>)[binding.property];
      value = readGltfValue(binding, raw);
      if (value == null) {
        Logger.default.warn(
          `glTF material: '${binding.pointer}' has an invalid value (${JSON.stringify(raw)}) for the ${binding.kind} parameter '${binding.param}'; it is ignored.`
        );
        continue;
      }
    } else {
      value = binding.default;
    }
    if (value != null) {
      setParamByName(material, binding.param, toParameterValue(decodeGltfValue(binding, value)));
    }
  }
}

/**
 * Returns the color space of the images of a glTF model, by image index, from the texture parameters whose glTF
 * bindings use them (`colorSpace` in `TextureParamOptions`), in the material type that the importer creates for each
 * material (`PbrUber`, `MToon1`):
 *
 * - `'srgb'` when the image is used by parameters that expect sRGB data (e.g. `baseColorTexture`), and otherwise only
 *   by parameters that declare no color space (they read only alpha, which an sRGB format keeps linear);
 * - `'linear'` when it is used only by parameters that expect linear data (and by ones that declare none);
 * - undefined when it is used both ways, by a material whose type the importer does not know from its glTF bindings
 *   (through any reference in the material, e.g. a `RHODONITE_materials_node` texture uniform), or not at all.
 *
 * The importer sets the result as the textures' `colorSpace` before uploading them, so that the sRGB images are
 * stored in an sRGB format.
 *
 * @param materials - The glTF materials
 * @param imageCount - The number of images
 * @param gltfTextures - The textures of the glTF model, to resolve the texture infos
 * @param schemaOf - The schema of the material type the importer creates for a glTF material and binds its glTF
 *   textures with, or undefined when it creates another material
 */
export function getGltfImageColorSpaces(
  materials: readonly RnM2Material[],
  imageCount: number,
  gltfTextures: readonly RnM2Texture[] | undefined,
  schemaOf: (materialJson: RnM2Material) => MaterialTypeSchema | undefined
): (TextureColorSpace | undefined)[] {
  // Per image: whether a use expects sRGB, linear, or something unknown (another material type).
  const uses: { srgb: boolean; linear: boolean; unknown: boolean }[] = [];
  for (let i = 0; i < imageCount; i++) {
    uses.push({ srgb: false, linear: false, unknown: false });
  }
  for (const materialJson of materials) {
    const schema = schemaOf(materialJson);
    if (schema == null) {
      // The material may sample any texture it references without knowing whether it is stored in an sRGB format.
      forEachReferencedImage(materialJson, gltfTextures, image => {
        if (uses[image] != null) {
          uses[image].unknown = true;
        }
      });
      continue;
    }
    for (const binding of getGltfMaterialBindings(schema).list) {
      if (!isTextureParamKind(binding.kind)) {
        continue;
      }
      const image = getTextureOf(resolveJsonPointer(materialJson, binding.pointer), gltfTextures)?.source;
      if (image == null || uses[image] == null) {
        continue;
      }
      const colorSpace = (schema.params[binding.param] as TextureParamDef).colorSpace;
      if (colorSpace === 'srgb') {
        uses[image].srgb = true;
      } else if (colorSpace === 'linear') {
        uses[image].linear = true;
      }
    }
  }
  return uses.map(use => {
    if (use.unknown || use.srgb === use.linear) {
      return undefined;
    }
    return use.srgb ? 'srgb' : 'linear';
  });
}
