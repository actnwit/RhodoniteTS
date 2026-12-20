import { describe, expect, test, vi } from 'vitest';
import type { RnM2Material } from '../../types/RnM2';
import { AlphaMode } from '../definitions/AlphaMode';
import { RenderBackend } from '../definitions/RenderBackend';
import { TextureParameter } from '../definitions/TextureParameter';
import { MToon1 } from '../helpers/materials/MToon1MaterialType';
import { PbrUber } from '../helpers/materials/PbrUberMaterialType';
import { defineMaterialType, getParam } from '../materials/schema/defineMaterialType';
import { param } from '../materials/schema/MaterialParams';
import { Logger } from '../misc/Logger';
import { Engine } from '../system/Engine';
import { Sampler } from '../textures/Sampler';
import { Texture } from '../textures/Texture';
import { getGltfImageColorSpaces, importGltfMaterialParams } from './GltfMaterialParamsImporter';
import { ModelConverter } from './ModelConverter';

const engine = await Engine.init({
  backend: RenderBackend.None,
  canvas: document.createElement('canvas'),
  notToDisplayRnInfoAtInit: true,
});

const shader = { code: '', shaderStage: 'fragment' as const, isFragmentShader: true };
const BASE_COLOR_TEXTURE = '/pbrMetallicRoughness/baseColorTexture';
const EXT = '/extensions/KHR_materials_x';

let typeCounter = 0;
function defineTestType() {
  return defineMaterialType({
    name: `GltfImportTest${typeCounter++}`,
    shaders: () => ({ webgl: { vertex: shader, pixel: shader }, webgpu: { vertex: shader, pixel: shader } }),
    features: { off: { define: 'RN_OFF', default: false } },
    params: {
      baseColorFactor: param.vec4([1, 1, 1, 1], { gltf: '/pbrMetallicRoughness/baseColorFactor' }),
      baseColorTexture: param.texture2d('white', { slot: 1, gltf: BASE_COLOR_TEXTURE }),
      baseColorTexcoordIndex: param.i32(0, { gltf: `${BASE_COLOR_TEXTURE}/texCoord` }),
      baseColorTextureTransformOffset: param.vec2([0, 0], {
        gltf: { pointer: `${BASE_COLOR_TEXTURE}/extensions/KHR_texture_transform/offset`, default: [0, 0] },
      }),
      // An initial value other than the glTF default, so the tests see the default being written.
      baseColorTextureTransformScale: param.vec2([2, 2], {
        gltf: { pointer: `${BASE_COLOR_TEXTURE}/extensions/KHR_texture_transform/scale`, default: [1, 1] },
      }),
      metallicFactor: param.f32(1, { gltf: { pointer: '/pbrMetallicRoughness/metallicFactor', default: 1 } }),
      roughnessFactor: param.f32(1, { gltf: { pointer: '/pbrMetallicRoughness/roughnessFactor', default: 1 } }),
      emissiveFactor: param.vec3([0, 0, 0], { gltf: '/emissiveFactor' }),
      normalTexture: param.texture2d('black', { slot: 2, gltf: '/normalTexture' }),
      normalScale: param.f32(1, { gltf: '/normalTexture/scale' }),
      xFactor: param.f32(0.25, { gltf: { pointer: `${EXT}/xFactor`, default: 0.75 } }),
      xRotation: param.vec2([1, 0], {
        gltf: { pointer: `${EXT}/xRotation`, default: 0, encoding: 'angleToDirection' },
      }),
      alphaCutoff: param.f32(0.01, { gltf: { pointer: '/alphaCutoff', default: 0.5, import: false } }),
      gated: param.f32(0, { when: 'off', gltf: '/gated' }),
      xEnabled: param.bool(false, { gltf: `${EXT}/xEnabled` }),
      xTexture: param.texture2d('white', { slot: 3, gltf: `${EXT}/xTexture` }),
    },
  });
}

const textures = [new Texture(engine), new Texture(engine)];
const samplers = [
  new Sampler(engine, {
    magFilter: TextureParameter.Nearest,
    minFilter: TextureParameter.Nearest,
    wrapS: TextureParameter.ClampToEdge,
    wrapT: TextureParameter.ClampToEdge,
  }),
];

function textureInfo(source: number, extra: Record<string, unknown> = {}) {
  return { index: source, texture: { source, sampler: 0 }, ...extra };
}

describe('importGltfMaterialParams', () => {
  test('writes present values, textures with their samplers, and decoded values', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const json = {
      pbrMetallicRoughness: {
        baseColorFactor: [0.5, 0.25, 1, 1],
        metallicFactor: 0.5,
        baseColorTexture: textureInfo(0, {
          texCoord: 1,
          extensions: { KHR_texture_transform: { offset: [0.5, 0.25] } },
        }),
      },
      normalTexture: textureInfo(1, { scale: 0.5 }),
      emissiveFactor: [1, 0, 0],
      alphaCutoff: 0.9,
      gated: 3,
      extensions: { KHR_materials_x: { xRotation: Math.PI / 2 } },
    } as unknown as RnM2Material;

    importGltfMaterialParams(material, json, textures, samplers);

    expect(Array.from(getParam(material, Type.p.baseColorFactor)!._v)).toEqual([0.5, 0.25, 1, 1]);
    expect(getParam(material, Type.p.metallicFactor)).toBe(0.5);
    // Omitted, but its binding has a default and its parent object exists.
    expect(getParam(material, Type.p.roughnessFactor)).toBe(1);
    expect(getParam(material, Type.p.baseColorTexture)).toEqual({ texture: textures[0], sampler: samplers[0] });
    expect(getParam(material, Type.p.baseColorTexcoordIndex)).toBe(1);
    expect(Array.from(getParam(material, Type.p.baseColorTextureTransformOffset)!._v)).toEqual([0.5, 0.25]);
    expect(Array.from(getParam(material, Type.p.baseColorTextureTransformScale)!._v)).toEqual([1, 1]);
    expect(getParam(material, Type.p.normalTexture)!.texture).toBe(textures[1]);
    expect(getParam(material, Type.p.normalScale)).toBe(0.5);
    expect(Array.from(getParam(material, Type.p.emissiveFactor)!._v)).toEqual([1, 0, 0]);
    // The extension exists: the omitted factor gets its glTF default, not the initial value.
    expect(getParam(material, Type.p.xFactor)).toBe(0.75);
    const rotation = Array.from(getParam(material, Type.p.xRotation)!._v);
    expect(rotation[0]).toBeCloseTo(0);
    expect(rotation[1]).toBeCloseTo(1);
    // `import: false`: the caller sets it (alpha mode MASK only).
    expect(getParam(material, Type.p.alphaCutoff)).toBeCloseTo(0.01);
  });

  test('leaves parameters whose parent object is missing at their initial values', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    importGltfMaterialParams(material, {} as RnM2Material, textures, samplers);

    expect(getParam(material, Type.p.metallicFactor)).toBe(1);
    expect(getParam(material, Type.p.xFactor)).toBe(0.25);
    expect(Array.from(getParam(material, Type.p.xRotation)!._v)).toEqual([1, 0]);
    expect(Array.from(getParam(material, Type.p.baseColorTextureTransformScale)!._v)).toEqual([2, 2]);
    expect(getParam(material, Type.p.baseColorTexture)!.texture).not.toBe(textures[0]);
  });

  test('binds a transparent base color texture without changing the alpha mode', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const texture = new Texture(engine);
    Object.defineProperty(texture, 'isTransparent', { get: () => true });
    const json = { pbrMetallicRoughness: { baseColorTexture: textureInfo(0) } } as unknown as RnM2Material;
    importGltfMaterialParams(material, json, [texture], samplers);
    expect(getParam(material, Type.p.baseColorTexture)!.texture).toBe(texture);
    // glTF: a material without alphaMode is OPAQUE; the caller sets the alpha mode.
    expect(material.alphaMode).toBe(AlphaMode.Opaque);
  });

  test('skips textureInfo objects without a texture source', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const before = getParam(material, Type.p.baseColorTexture)!.texture;
    const json = { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } } as unknown as RnM2Material;
    importGltfMaterialParams(material, json, textures, samplers);
    expect(getParam(material, Type.p.baseColorTexture)!.texture).toBe(before);
  });

  test('applies KHR_materials_unlit', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const json = {
      pbrMetallicRoughness: { metallicFactor: 0.5, roughnessFactor: 0.25, baseColorTexture: textureInfo(0) },
      normalTexture: textureInfo(1, { scale: 0.5, extensions: { KHR_texture_transform: { offset: [1, 1] } } }),
      emissiveFactor: [1, 1, 1],
      extensions: { KHR_materials_unlit: {} },
    } as unknown as RnM2Material;

    importGltfMaterialParams(material, json, textures, samplers);

    expect(getParam(material, Type.p.baseColorTexture)!.texture).toBe(textures[0]);
    expect(getParam(material, Type.p.normalTexture)!.texture).not.toBe(textures[1]);
    expect(getParam(material, Type.p.normalScale)).toBe(1);
    expect(getParam(material, Type.p.metallicFactor)).toBe(0);
    expect(getParam(material, Type.p.roughnessFactor)).toBe(1);
    expect(Array.from(getParam(material, Type.p.emissiveFactor)!._v)).toEqual([0, 0, 0]);
  });

  test('treats inherited properties as omitted', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const pbrMetallicRoughness = Object.create({ metallicFactor: 0.25 });
    importGltfMaterialParams(material, { pbrMetallicRoughness } as RnM2Material, textures, samplers);
    // The glTF default, not the inherited value.
    expect(getParam(material, Type.p.metallicFactor)).toBe(1);
  });

  test('skips values of the wrong type or size with a warning and converts booleans', () => {
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => {});
    const Type = defineTestType();
    const material = Type.create(engine);
    const json = {
      pbrMetallicRoughness: { baseColorFactor: [1, 0, 0], metallicFactor: '0.5', roughnessFactor: 0.5 },
      emissiveFactor: [1, 0, 0, 1, 0],
      extensions: { KHR_materials_x: { xRotation: [1, 0], xEnabled: true } },
    } as unknown as RnM2Material;

    importGltfMaterialParams(material, json, textures, samplers);

    expect(Array.from(getParam(material, Type.p.baseColorFactor)!._v)).toEqual([1, 1, 1, 1]);
    expect(getParam(material, Type.p.metallicFactor)).toBe(1);
    expect(getParam(material, Type.p.roughnessFactor)).toBe(0.5);
    expect(Array.from(getParam(material, Type.p.emissiveFactor)!._v)).toEqual([0, 0, 0]);
    expect(Array.from(getParam(material, Type.p.xRotation)!._v)).toEqual([1, 0]);
    expect(getParam(material, Type.p.xEnabled)).toBe(true);
    const warned = warn.mock.calls.map(([message]) => String(message)).join('\n');
    for (const name of ['baseColorFactor', 'metallicFactor', 'emissiveFactor', 'xRotation']) {
      expect(warned).toContain(`'${name}'`);
    }
    warn.mockRestore();
  });

  test('resolves texture infos that the loader did not link through their index', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const json = { extensions: { KHR_materials_x: { xTexture: { index: 0 } } } } as unknown as RnM2Material;
    importGltfMaterialParams(material, json, textures, samplers, [{ source: 1, sampler: 0 }]);
    expect(getParam(material, Type.p.xTexture)).toEqual({ texture: textures[1], sampler: samplers[0] });
  });

  test('keeps the fallback texture when the image is not loaded', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const before = getParam(material, Type.p.baseColorTexture)!.texture;
    const json = { pbrMetallicRoughness: { baseColorTexture: textureInfo(0) } } as unknown as RnM2Material;
    // convertToRhodoniteObjectSimple passes no textures.
    expect(() => importGltfMaterialParams(material, json, [], [])).not.toThrow();
    expect(getParam(material, Type.p.baseColorTexture)!.texture).toBe(before);
  });

  test('replaces invalid values of an unlit material and keeps import: false bindings', () => {
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => {});
    const Type = defineMaterialType({
      name: `GltfImportUnlitTest${typeCounter++}`,
      shaders: () => ({ webgl: { vertex: shader, pixel: shader }, webgpu: { vertex: shader, pixel: shader } }),
      features: {},
      params: {
        metallicFactor: param.f32(0.5, { gltf: { pointer: '/pbrMetallicRoughness/metallicFactor', import: false } }),
        roughnessFactor: param.f32(0.5, { gltf: '/pbrMetallicRoughness/roughnessFactor' }),
        emissiveFactor: param.vec3([1, 1, 1], { gltf: '/emissiveFactor' }),
      },
    });
    const material = Type.create(engine);
    const json = {
      pbrMetallicRoughness: { metallicFactor: 0.25, roughnessFactor: 'bad' },
      emissiveFactor: [1, 1],
      extensions: { KHR_materials_unlit: {} },
    } as unknown as RnM2Material;

    importGltfMaterialParams(material, json, textures, samplers);

    // The caller manages it: neither the asset value nor the unlit value is written.
    expect(getParam(material, Type.p.metallicFactor)).toBe(0.5);
    expect(getParam(material, Type.p.roughnessFactor)).toBe(1);
    expect(Array.from(getParam(material, Type.p.emissiveFactor)!._v)).toEqual([0, 0, 0]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  test('imports the VRMC_materials_mtoon properties of an MToon 1.0 material', () => {
    // The MToon 1.0 parameters with shaders that unit tests can compile.
    const Type = defineMaterialType({
      name: `GltfImportMToonTest${typeCounter++}`,
      shaders: () => ({ webgl: { vertex: shader, pixel: shader }, webgpu: { vertex: shader, pixel: shader } }),
      features: {},
      params: MToon1.schema.params,
    });
    const material = Type.create(engine);
    const json = {
      pbrMetallicRoughness: { baseColorFactor: [0.5, 0.5, 0.5, 1] },
      emissiveFactor: [0.1, 0.2, 0.3],
      extensions: {
        VRMC_materials_mtoon: {
          specVersion: '1.0',
          transparentWithZWrite: true,
          shadeColorFactor: [0.25, 0.5, 0.75],
          shadingToonyFactor: 0.4,
          shadingShiftTexture: textureInfo(1, { texCoord: 1, scale: 0.5 }),
          rimMultiplyTexture: textureInfo(0),
          outlineWidthMode: 'screenCoordinates',
          outlineWidthFactor: 0.02,
          uvAnimationScrollXSpeedFactor: 0.3,
        },
      },
    } as unknown as RnM2Material;

    importGltfMaterialParams(material, json, textures, samplers);

    expect(Array.from(getParam(material, Type.p.baseColorFactor)!._v)).toEqual([0.5, 0.5, 0.5, 1]);
    expect(Array.from(getParam(material, Type.p.shadeColorFactor)!._v)).toEqual([0.25, 0.5, 0.75]);
    expect(getParam(material, Type.p.shadingToonyFactor)).toBeCloseTo(0.4);
    expect(getParam(material, Type.p.outlineWidthFactor)).toBeCloseTo(0.02);
    expect(getParam(material, Type.p.uvAnimationScrollXSpeedFactor)).toBeCloseTo(0.3);
    expect(getParam(material, Type.p.shadingShiftTexture)).toEqual({ texture: textures[1], sampler: samplers[0] });
    expect(getParam(material, Type.p.shadingShiftTexcoordIndex)).toBe(1);
    expect(getParam(material, Type.p.shadingShiftTextureScale)).toBe(0.5);
    expect(getParam(material, Type.p.rimMultiplyTexture)!.texture).toBe(textures[0]);
    // Omitted properties keep their values, and the string outline width mode is left to createMToon1Material.
    expect(getParam(material, Type.p.giEqualizationFactor)).toBeCloseTo(0.9);
    expect(getParam(material, Type.p.outlineWidthMode)).toBe(0);
  });
});

describe('getGltfImageColorSpaces', () => {
  // Texture i uses image i.
  const textures = [0, 1, 2, 3, 4, 5].map(source => ({ source }));

  test('derives the color space of each image from the PbrUber slots that use it', () => {
    const materials: RnM2Material[] = [
      {
        pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 1 } },
        emissiveTexture: { index: 2 },
        normalTexture: { index: 3 },
      },
      {
        // The sheen color (sRGB) and roughness (alpha only, no color space) share an image.
        extensions: { KHR_materials_sheen: { sheenColorTexture: { index: 4 }, sheenRoughnessTexture: { index: 4 } } },
        // Used both ways: the color space is unknown.
        pbrMetallicRoughness: { baseColorTexture: { index: 5 } },
        occlusionTexture: { index: 5 },
      },
    ] as unknown as RnM2Material[];

    expect(getGltfImageColorSpaces(materials, 7, textures, () => PbrUber.schema)).toEqual([
      'srgb',
      'linear',
      'srgb',
      'linear',
      'srgb',
      undefined,
      undefined, // not used
    ]);
  });

  test('derives the color space from the MToon1 slots of a VRMC_materials_mtoon material', () => {
    const materials = [
      {
        pbrMetallicRoughness: { baseColorTexture: { index: 0 } },
        normalTexture: { index: 1 },
        extensions: {
          VRMC_materials_mtoon: { shadeMultiplyTexture: { index: 0 }, shadingShiftTexture: { index: 2 } },
        },
      },
    ] as unknown as RnM2Material[];

    expect(getGltfImageColorSpaces(materials, 3, textures, () => MToon1.schema)).toEqual(['srgb', 'linear', 'linear']);
  });

  test('leaves the images that another material type uses unknown', () => {
    const materials = [
      { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
      { name: 'node', pbrMetallicRoughness: { baseColorTexture: { index: 1 } } },
      { pbrMetallicRoughness: { baseColorTexture: { index: 1 } } },
    ] as unknown as RnM2Material[];

    expect(
      getGltfImageColorSpaces(materials, 2, textures, material =>
        material.name !== 'node' ? PbrUber.schema : undefined
      )
    ).toEqual(['srgb', undefined]);
  });

  test('leaves the images that another material type references anywhere unknown', () => {
    const materials = [
      { pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, emissiveTexture: { index: 1 } },
      {
        name: 'node',
        extensions: { RHODONITE_materials_node: { uniforms: { u_albedo: { index: 0 }, u_scale: 2 } } },
      },
      { name: 'mtoon', extensions: { VRMC_materials_mtoon: { shadeMultiplyTexture: { index: 1 } } } },
    ] as unknown as RnM2Material[];

    expect(
      getGltfImageColorSpaces(materials, 2, textures, material => (material.name == null ? PbrUber.schema : undefined))
    ).toEqual([undefined, undefined]);
  });

  test('counts a node uniform named texture, but not the texture the loader links into a reference', () => {
    const linkedTexture = { source: 1 };
    const materials = [
      { pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, emissiveTexture: { index: 1 } },
      {
        name: 'node',
        extensions: { RHODONITE_materials_node: { uniforms: { texture: { index: 0 } } } },
        // A reference to image 2 whose linked texture names another image: only the index counts.
        occlusionTexture: { index: 2, texture: linkedTexture },
      },
    ] as unknown as RnM2Material[];

    expect(
      getGltfImageColorSpaces(materials, 3, textures, material => (material.name == null ? PbrUber.schema : undefined))
    ).toEqual([undefined, 'srgb', undefined]);
  });

  test('counts a texture property that is not the texture the loader linked', () => {
    const materials = [
      { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
      // Texture 99 does not exist; its texture property is another reference.
      {
        name: 'node',
        extensions: { RHODONITE_materials_node: { uniforms: { u: { index: 99, texture: { index: 0 } } } } },
      },
    ] as unknown as RnM2Material[];

    expect(
      getGltfImageColorSpaces(materials, 1, textures, material => (material.name == null ? PbrUber.schema : undefined))
    ).toEqual([undefined]);
  });

  test('walks large arrays', () => {
    const materials = [
      { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
      { name: 'other', extras: { values: [...new Array(500000).fill(0), { index: 0 }] } },
    ] as unknown as RnM2Material[];

    expect(
      getGltfImageColorSpaces(materials, 1, textures, material => (material.name == null ? PbrUber.schema : undefined))
    ).toEqual([undefined]);
  });

  test('walks deep and cyclic material data without exhausting the call stack', () => {
    let deep: Record<string, unknown> = { index: 0 };
    for (let i = 0; i < 100000; i++) {
      deep = { child: deep };
    }
    const cyclic: Record<string, unknown> = { index: 1 };
    cyclic.self = cyclic;
    const materials = [
      { pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, emissiveTexture: { index: 1 } },
      { name: 'other', extras: { deep, cyclic } },
    ] as unknown as RnM2Material[];

    expect(
      getGltfImageColorSpaces(materials, 2, textures, material => (material.name == null ? PbrUber.schema : undefined))
    ).toEqual([undefined, undefined]);
  });
});

describe('ModelConverter.__materialSchemaOf', () => {
  const materialSchemaOf = (gltfModel: unknown, materialJson: RnM2Material) =>
    (
      ModelConverter as unknown as {
        __materialSchemaOf(gltfModel: unknown, materialJson: RnM2Material): unknown;
      }
    ).__materialSchemaOf(gltfModel, materialJson);
  const material = { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } } as unknown as RnM2Material;

  test('classifies the images of a PbrUber material', () => {
    expect(materialSchemaOf({ asset: { version: '2.0', extras: { rnLoaderOptions: {} } } }, material)).toBe(
      PbrUber.schema
    );
  });

  test.each([
    ['generateMaterial', { isNeededToUseThisMaterial: vi.fn(() => false), generateMaterial: () => ({}) }],
    ['setupMaterial', { setupMaterial: () => {} }],
  ])('leaves the images unknown with a loader extension that has %s, without asking it', (_name, loaderExtension) => {
    const gltfModel = { asset: { version: '2.0', extras: { rnLoaderOptions: { loaderExtension } } } };
    expect(materialSchemaOf(gltfModel, material)).toBeUndefined();
    if ('isNeededToUseThisMaterial' in loaderExtension) {
      expect(loaderExtension.isNeededToUseThisMaterial).not.toHaveBeenCalled();
    }
  });
});
