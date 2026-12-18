import { describe, expect, test, vi } from 'vitest';
import { RenderBackend } from '../definitions/RenderBackend';
import { ModelConverter } from '../importer/ModelConverter';
import type { Material } from '../materials/core/Material';
import { defineMaterialType } from '../materials/schema/defineMaterialType';
import { type GltfMaterialBinding, getGltfMaterialBindings } from '../materials/schema/GltfMaterialBindings';
import { param } from '../materials/schema/MaterialParams';
import { Logger } from '../misc/Logger';
import { Engine } from '../system/Engine';
import { Gltf2Exporter } from './Gltf2Exporter';

const engine = await Engine.init({
  backend: RenderBackend.None,
  canvas: document.createElement('canvas'),
  notToDisplayRnInfoAtInit: true,
});

const shader = { code: '', shaderStage: 'fragment' as const, isFragmentShader: true };
const TestType = defineMaterialType({
  name: 'MaterialAnimationPointerTargetsTest',
  shaders: () => ({ webgl: { vertex: shader, pixel: shader }, webgpu: { vertex: shader, pixel: shader } }),
  features: {},
  params: {
    roughnessFactor: param.f32(1, { gltf: { pointer: '/pbrMetallicRoughness/roughnessFactor', default: 1 } }),
    baseColorTexture: param.texture2d('white', { slot: 1, gltf: '/pbrMetallicRoughness/baseColorTexture' }),
    baseColorTexcoordIndex: param.i32(0, { gltf: '/pbrMetallicRoughness/baseColorTexture/texCoord' }),
    baseColorTextureTransformOffset: param.vec2([0.25, 0.5], {
      gltf: '/pbrMetallicRoughness/baseColorTexture/extensions/KHR_texture_transform/offset',
    }),
    xStrength: param.f32(2, { gltf: { pointer: '/extensions/KHR_materials_x/xStrength', default: 1 } }),
    dispersion: param.f32(0, { gltf: { pointer: '/extensions/KHR_materials_dispersion/dispersion', default: 0 } }),
  },
});
const bindings = getGltfMaterialBindings(TestType.schema);

const getAnimatedParamName = (material: Material, pointer: string) =>
  (
    ModelConverter as unknown as {
      __getAnimatedMaterialParamName(material: Material, pointer: string): string | undefined;
    }
  ).__getAnimatedMaterialParamName(material, pointer);

describe('ModelConverter material pointer resolution', () => {
  test('resolves bound pointers, and falls back by name only for unbound names', () => {
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => {});
    const material = TestType.create(engine);

    expect(getAnimatedParamName(material, '/pbrMetallicRoughness/roughnessFactor')).toBe('roughnessFactor');
    // Not animatable: an integer texture coordinate set.
    expect(getAnimatedParamName(material, '/pbrMetallicRoughness/baseColorTexture/texCoord')).toBeUndefined();
    // Vendor properties without a binding.
    expect(getAnimatedParamName(material, '/extensions/EXT_custom/customValue')).toBe('customValue');
    expect(
      getAnimatedParamName(material, '/extensions/EXT_custom/maskTexture/extensions/KHR_texture_transform/rotation')
    ).toBe('maskTextureTransformRotation');
    // The name is bound to another glTF property: not an alias of this one.
    expect(getAnimatedParamName(material, '/extensions/EXT_custom/roughnessFactor')).toBeUndefined();
    expect(
      getAnimatedParamName(material, '/extensions/EXT_custom/baseColorTexture/extensions/KHR_texture_transform/offset')
    ).toBeUndefined();
    warn.mockRestore();
  });
});

const ensureTarget = (json: unknown, index: number, material: Material, binding: GltfMaterialBinding) =>
  (
    Gltf2Exporter as unknown as {
      __ensureMaterialAnimationTarget(
        json: unknown,
        index: number,
        material: Material,
        binding: GltfMaterialBinding
      ): boolean;
    }
  ).__ensureMaterialAnimationTarget(json, index, material, binding);

describe('Gltf2Exporter material animation targets', () => {
  test('creates omitted extension objects and properties with the current value', () => {
    const material = TestType.create(engine);
    const json = { materials: [{ pbrMetallicRoughness: {} }], extensionsUsed: [] as string[] };

    expect(ensureTarget(json, 0, material, bindings.byParam('xStrength')!)).toBe(true);
    expect(ensureTarget(json, 0, material, bindings.byParam('roughnessFactor')!)).toBe(true);

    expect(json.materials[0]).toEqual({
      pbrMetallicRoughness: { roughnessFactor: 1 },
      extensions: { KHR_materials_x: { xStrength: 2 } },
    });
    expect(json.extensionsUsed).toEqual(['KHR_materials_x']);
  });

  test('adds the extensions that a created extension requires', () => {
    // A dispersion animated from the default 0 is omitted from the material body, so the target creates it.
    const material = TestType.create(engine);
    const json = { materials: [{ pbrMetallicRoughness: {} }], extensionsUsed: [] as string[] };

    expect(ensureTarget(json, 0, material, bindings.byParam('dispersion')!)).toBe(true);

    expect(json.materials[0]).toEqual({
      pbrMetallicRoughness: {},
      extensions: { KHR_materials_dispersion: { dispersion: 0 }, KHR_materials_volume: {} },
    });
    expect(json.extensionsUsed).toEqual(['KHR_materials_dispersion', 'KHR_materials_volume']);
  });

  test('keeps present values and adds KHR_texture_transform to an exported texture', () => {
    const material = TestType.create(engine);
    const json = {
      materials: [{ pbrMetallicRoughness: { roughnessFactor: 0.5, baseColorTexture: { index: 0 } } }],
      extensionsUsed: [] as string[],
    };

    expect(ensureTarget(json, 0, material, bindings.byParam('roughnessFactor')!)).toBe(true);
    expect(ensureTarget(json, 0, material, bindings.byParam('baseColorTextureTransformOffset')!)).toBe(true);

    expect(json.materials[0].pbrMetallicRoughness).toEqual({
      roughnessFactor: 0.5,
      baseColorTexture: { index: 0, extensions: { KHR_texture_transform: { offset: [0.25, 0.5] } } },
    });
    expect(json.extensionsUsed).toEqual(['KHR_texture_transform']);
  });

  test('refuses a target inside a texture info that was not exported', () => {
    const material = TestType.create(engine);
    const json = { materials: [{ pbrMetallicRoughness: {} }], extensionsUsed: [] as string[] };

    expect(ensureTarget(json, 0, material, bindings.byParam('baseColorTextureTransformOffset')!)).toBe(false);
    expect(json.materials[0]).toEqual({ pbrMetallicRoughness: {} });

    // Nothing is created on the way to a refused target.
    const bare = { materials: [{}], extensionsUsed: [] as string[] };
    expect(ensureTarget(bare, 0, material, bindings.byParam('baseColorTextureTransformOffset')!)).toBe(false);
    expect(bare.materials[0]).toEqual({});
    expect(json.extensionsUsed).toEqual([]);
  });
});
