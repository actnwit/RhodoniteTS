import type { RnM2Material, RnM2Texture } from '../../types/RnM2';
import type { TextureColorSpace } from '../definitions/TextureColorSpace';
import type { Material } from '../materials/core/Material';
import { type MaterialTypeSchema } from '../materials/schema/defineMaterialType';
import type { Sampler } from '../textures/Sampler';
import type { Texture } from '../textures/Texture';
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
export declare function importGltfMaterialParams(material: Material, materialJson: RnM2Material, rnTextures: Texture[], rnSamplers: Sampler[], gltfTextures?: readonly RnM2Texture[]): void;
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
export declare function getGltfImageColorSpaces(materials: readonly RnM2Material[], imageCount: number, gltfTextures: readonly RnM2Texture[] | undefined, schemaOf: (materialJson: RnM2Material) => MaterialTypeSchema | undefined): (TextureColorSpace | undefined)[];
