import type { Gltf2MaterialEx } from '../../types/glTF2ForOutput';
import type { Material } from '../materials/core/Material';
import type { AbstractTexture } from '../textures/AbstractTexture';
import type { Sampler } from '../textures/Sampler';
/** Adds a texture (and its image and sampler) to the glTF document; returns its index, or undefined to omit it. */
export type GltfTextureWriter = (texture: AbstractTexture, sampler?: Sampler) => number | undefined;
/**
 * Adds the extensions that glTF requires together with an exported extension (`KHR_materials_volume` for
 * `KHR_materials_dispersion`). Call it again whenever extensions are added to the material after
 * {@link exportGltfMaterialParams}, e.g. for animation targets.
 * @param gltfMaterial - The glTF material to complete
 * @param ensureExtensionUsed - Adds an extension name to `extensionsUsed`
 */
export declare function addRequiredGltfExtensions(gltfMaterial: {
    readonly extensions?: unknown;
}, ensureExtensionUsed: (extensionName: string) => void): void;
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
export declare function exportGltfMaterialParams(material: Material, gltfMaterial: Gltf2MaterialEx, writeTexture: GltfTextureWriter, ensureExtensionUsed: (extensionName: string) => void): void;
/**
 * Writes the alpha mode of a material to a glTF material, `alphaCutoff` for alpha mode MASK (omitted when it is the
 * glTF default 0.5) and `doubleSided` when the material does not cull faces.
 * @param material - The material to export
 * @param gltfMaterial - The glTF material to write to
 */
export declare function exportGltfMaterialAlpha(material: Material, gltfMaterial: Gltf2MaterialEx): void;
