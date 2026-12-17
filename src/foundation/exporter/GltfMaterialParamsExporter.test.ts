import { describe, expect, test } from 'vitest';
import type { Gltf2MaterialEx } from '../../types/glTF2ForOutput';
import { AlphaMode } from '../definitions/AlphaMode';
import { PbrUber } from '../helpers/materials/PbrUberMaterialType';
import type { Material } from '../materials/core/Material';
import { exportGltfMaterialAlpha, exportGltfMaterialParams } from './GltfMaterialParamsExporter';

const vec = (...values: number[]) => ({ _v: new Float32Array(values) });

type Options = {
  isLighting?: boolean;
  schemaLess?: boolean;
  textures?: Record<string, string>;
  alphaMode?: typeof AlphaMode.Opaque;
  cullFace?: boolean;
};

/** A material stub with the PbrUber bindings (or none, as a material without a schema). */
function material(params: Record<string, unknown>, options: Options = {}) {
  const textures = options.textures ?? {};
  return {
    _materialType: options.schemaLess ? undefined : { schema: PbrUber.schema },
    isLighting: options.isLighting ?? true,
    alphaMode: options.alphaMode ?? AlphaMode.Opaque,
    cullFace: options.cullFace ?? true,
    getParameter: (name: string) => params[name],
    getTextureParameter: (name: string) =>
      textures[name] != null ? [0, { name: textures[name] }, undefined] : undefined,
  } as unknown as Material;
}

/** Exports a material stub; textures named 'skip' are not exported (e.g. dummy textures). */
function exportMaterial(rnMaterial: Material) {
  const gltfMaterial: Gltf2MaterialEx = { pbrMetallicRoughness: {} };
  const extensionsUsed = new Set<string>();
  const images: string[] = [];
  exportGltfMaterialParams(
    rnMaterial,
    gltfMaterial,
    texture => {
      const name = (texture as unknown as { name: string }).name;
      return name === 'skip' ? undefined : images.push(name) - 1;
    },
    name => extensionsUsed.add(name)
  );
  exportGltfMaterialAlpha(rnMaterial, gltfMaterial);
  return { gltfMaterial: JSON.parse(JSON.stringify(gltfMaterial)), extensionsUsed: [...extensionsUsed].sort(), images };
}

describe('exportGltfMaterialParams', () => {
  test('omits values equal to their glTF defaults and writes values without a default', () => {
    const { gltfMaterial, extensionsUsed } = exportMaterial(
      material({
        baseColorFactor: vec(1, 1, 1, 1),
        metallicFactor: 1,
        roughnessFactor: 0.5,
        emissiveFactor: vec(0, 0, 0),
        clearcoatFactor: 0,
        ior: 1.5,
        iridescenceIor: Math.fround(1.3),
        attenuationDistance: Math.fround(1e20),
      })
    );
    expect(gltfMaterial).toEqual({
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], roughnessFactor: 0.5 },
      emissiveFactor: [0, 0, 0],
      alphaMode: 'OPAQUE',
    });
    expect(extensionsUsed).toEqual([]);
  });

  test('writes textureInfo properties only with their texture, and only the non-default transform values', () => {
    const { gltfMaterial, extensionsUsed, images } = exportMaterial(
      material(
        {
          baseColorTexcoordIndex: 1,
          baseColorTextureTransformScale: vec(1, 1),
          baseColorTextureTransformOffset: vec(0.5, 0),
          baseColorTextureTransformRotation: 0,
          normalScale: 0.5,
          normalTexcoordIndex: 0,
          occlusionStrength: 0.25,
          emissiveTextureTransformOffset: vec(0.5, 0.5),
        },
        { textures: { baseColorTexture: 'base', normalTexture: 'normal', emissiveTexture: 'skip' } }
      )
    );
    expect(images).toEqual(['base', 'normal']);
    expect(gltfMaterial.pbrMetallicRoughness.baseColorTexture).toEqual({
      index: 0,
      texCoord: 1,
      extensions: { KHR_texture_transform: { offset: [0.5, 0] } },
    });
    expect(gltfMaterial.normalTexture).toEqual({ index: 1, texCoord: 0, scale: 0.5 });
    // No occlusion texture: its strength is not written. The emissive texture was not exported.
    expect(gltfMaterial.occlusionTexture).toBeUndefined();
    expect(gltfMaterial.emissiveTexture).toBeUndefined();
    expect(extensionsUsed).toEqual(['KHR_texture_transform']);
  });

  test('creates an extension only for the values and textures written into it', () => {
    const { gltfMaterial, extensionsUsed } = exportMaterial(
      material(
        {
          clearcoatFactor: 0,
          clearcoatRoughnessFactor: 0,
          sheenColorFactor: vec(0, 0, 0),
          specularFactor: 0.5,
          specularColorFactor: vec(1, 1, 1),
          anisotropyStrength: 0,
          anisotropyRotation: vec(0, 1),
        },
        { textures: { clearcoatTexture: 'clearcoat' } }
      )
    );
    expect(gltfMaterial.extensions).toEqual({
      KHR_materials_clearcoat: { clearcoatTexture: { index: 0 } },
      KHR_materials_specular: { specularFactor: 0.5 },
      // Stored as [cos, sin], written as an angle.
      KHR_materials_anisotropy: { anisotropyRotation: Math.PI / 2 },
    });
    expect(extensionsUsed).toEqual(['KHR_materials_anisotropy', 'KHR_materials_clearcoat', 'KHR_materials_specular']);
  });

  test('clamps values to the glTF minimum and omits values not above the exclusive minimum', () => {
    const { gltfMaterial } = exportMaterial(
      material({
        ior: 0.5,
        iridescenceFactor: 1,
        iridescenceIor: 0.5,
        emissiveStrength: -1,
        thicknessFactor: 1,
        attenuationDistance: 0,
        dispersion: -1,
      })
    );
    expect(gltfMaterial.extensions).toEqual({
      KHR_materials_ior: { ior: 1 },
      KHR_materials_iridescence: { iridescenceFactor: 1, iridescenceIor: 1 },
      KHR_materials_emissive_strength: { emissiveStrength: 0 },
      KHR_materials_volume: { thicknessFactor: 1 },
    });

    const positive = exportMaterial(material({ attenuationDistance: 5 })).gltfMaterial;
    expect(positive.extensions).toEqual({ KHR_materials_volume: { attenuationDistance: 5 } });
  });

  test('adds the volume extension that KHR_materials_dispersion requires', () => {
    const { gltfMaterial, extensionsUsed } = exportMaterial(material({ dispersion: 0.5 }));
    expect(gltfMaterial.extensions).toEqual({
      KHR_materials_dispersion: { dispersion: 0.5 },
      KHR_materials_volume: {},
    });
    expect(extensionsUsed).toEqual(['KHR_materials_dispersion', 'KHR_materials_volume']);
  });

  test('writes a material without lighting as KHR_materials_unlit', () => {
    const { gltfMaterial, extensionsUsed, images } = exportMaterial(
      material(
        {
          baseColorFactor: vec(0.5, 0.5, 0.5, 1),
          metallicFactor: 0.9,
          roughnessFactor: 0.1,
          emissiveFactor: vec(1, 1, 1),
          emissiveStrength: 5,
          clearcoatFactor: 1,
        },
        { isLighting: false, textures: { baseColorTexture: 'base', normalTexture: 'normal' } }
      )
    );
    expect(images).toEqual(['base']);
    expect(gltfMaterial).toEqual({
      pbrMetallicRoughness: {
        baseColorFactor: [0.5, 0.5, 0.5, 1],
        baseColorTexture: { index: 0 },
        metallicFactor: 0,
      },
      emissiveFactor: [0, 0, 0],
      extensions: { KHR_materials_unlit: {} },
      alphaMode: 'OPAQUE',
    });
    expect(extensionsUsed).toEqual(['KHR_materials_unlit']);
  });

  test('reads the diffuse color of materials without a schema as the base color', () => {
    const { gltfMaterial } = exportMaterial(
      material(
        { diffuseColorFactor: vec(0.2, 0.4, 0.6, 1) },
        { schemaLess: true, textures: { diffuseColorTexture: 'diffuse' } }
      )
    );
    expect(gltfMaterial.pbrMetallicRoughness).toEqual({
      baseColorFactor: [0.2, 0.4, 0.6, 1].map(Math.fround),
      baseColorTexture: { index: 0 },
    });
  });
});

describe('exportGltfMaterialAlpha', () => {
  test('writes alphaCutoff for MASK only, omitting the glTF default, and doubleSided', () => {
    const mask = exportMaterial(material({ alphaCutoff: 0.25 }, { alphaMode: AlphaMode.Mask, cullFace: false }));
    expect(mask.gltfMaterial).toMatchObject({ alphaMode: 'MASK', alphaCutoff: 0.25, doubleSided: true });

    const defaultCutoff = exportMaterial(material({ alphaCutoff: 0.5 }, { alphaMode: AlphaMode.Mask }));
    expect(defaultCutoff.gltfMaterial.alphaCutoff).toBeUndefined();
    expect(defaultCutoff.gltfMaterial.doubleSided).toBeUndefined();

    const blend = exportMaterial(material({ alphaCutoff: 0.25 }, { alphaMode: AlphaMode.Blend }));
    expect(blend.gltfMaterial).toEqual({ pbrMetallicRoughness: {}, alphaMode: 'BLEND' });
  });
});
