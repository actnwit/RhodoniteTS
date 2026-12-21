import { describe, expect, test } from 'vitest';
import { ClassicUber } from '../../helpers/materials/ClassicUberMaterialType';
import { EnvConstant } from '../../helpers/materials/EnvConstantMaterialType';
import { EnvConstantScreenSpace } from '../../helpers/materials/EnvConstantScreenSpaceMaterialType';
import { Flat } from '../../helpers/materials/FlatMaterialType';
import { PbrUber } from '../../helpers/materials/PbrUberMaterialType';
import { defineMaterialType, type MaterialTypeSchema } from './defineMaterialType';
import {
  decodeGltfValue,
  getGltfMaterialBindings,
  getGltfTextureFeatures,
  resolveJsonPointer,
} from './GltfMaterialBindings';
import { isTextureParamKind, param } from './MaterialParams';

const shaders = () => {
  const shader = { code: '', shaderStage: 'fragment' as const, isFragmentShader: true };
  return { webgl: { vertex: shader, pixel: shader }, webgpu: { vertex: shader, pixel: shader } };
};

let typeCounter = 0;
function schemaWith(params: Parameters<typeof defineMaterialType>[0]['params']) {
  return defineMaterialType({ name: `GltfBindingsTest${typeCounter++}`, shaders, features: {}, params }).schema;
}

describe('resolveJsonPointer', () => {
  const json = { a: { b: [10, { c: 'x' }] }, 'd/e': 1, 'f~g': 2, z: null };

  test('resolves objects, arrays and escaped tokens', () => {
    expect(resolveJsonPointer(json, '')).toBe(json);
    expect(resolveJsonPointer(json, '/a/b/0')).toBe(10);
    expect(resolveJsonPointer(json, '/a/b/1/c')).toBe('x');
    expect(resolveJsonPointer(json, '/d~1e')).toBe(1);
    expect(resolveJsonPointer(json, '/f~0g')).toBe(2);
  });

  test('returns undefined for missing steps and inherited properties', () => {
    expect(resolveJsonPointer(json, '/a/missing')).toBeUndefined();
    expect(resolveJsonPointer(json, '/z/below')).toBeUndefined();
    expect(resolveJsonPointer(json, '/a/b/0/deeper')).toBeUndefined();
    expect(resolveJsonPointer(json, '/toString')).toBeUndefined();
    expect(resolveJsonPointer(json, '/a/constructor')).toBeUndefined();
  });
});

describe('getGltfMaterialBindings', () => {
  test('derives the bindings from the gltf options in the parameter order', () => {
    const schema = schemaWith({
      plain: param.f32(0),
      factor: param.vec3([1, 1, 1], { gltf: '/factor' }),
      texture: param.texture2d('white', { gltf: '/someTexture' }),
      texCoord: param.i32(0, { gltf: '/someTexture/texCoord' }),
      extFactor: param.f32(0, { gltf: { pointer: '/extensions/EXT_x/value', default: 0.5 } }),
      rotation: param.vec2([1, 0], {
        gltf: { pointer: '/extensions/EXT_x/rotation', default: 0, encoding: 'angleToDirection' },
      }),
      cutoff: param.f32(0.5, { gltf: { pointer: '/alphaCutoff', import: false } }),
    });
    const bindings = getGltfMaterialBindings(schema);

    expect(bindings.list.map(binding => binding.param)).toEqual([
      'factor',
      'texture',
      'texCoord',
      'extFactor',
      'rotation',
      'cutoff',
    ]);
    expect(bindings.byParam('plain')).toBeUndefined();
    expect(bindings.byPointer('/someTexture/texCoord')?.param).toBe('texCoord');
    expect(bindings.byPointer('/missing')).toBeUndefined();

    const extFactor = bindings.byParam('extFactor')!;
    expect(extFactor.parentPointer).toBe('/extensions/EXT_x');
    expect(extFactor.property).toBe('value');
    expect(extFactor.default).toBe(0.5);
    expect(extFactor.import).toBe(true);
    expect(bindings.byParam('factor')!.parentPointer).toBe('');
    expect(bindings.byParam('factor')!.default).toBeUndefined();
    expect(bindings.byParam('cutoff')!.import).toBe(false);

    // Only floats stored as they are in glTF can be animated through KHR_animation_pointer.
    const animatable = bindings.list.filter(binding => binding.animatable).map(binding => binding.param);
    expect(animatable).toEqual(['factor', 'extFactor', 'cutoff']);

    expect(getGltfMaterialBindings(schema)).toBe(bindings);
  });

  test('decodes encoded values', () => {
    const schema = schemaWith({
      rotation: param.vec2([1, 0], { gltf: { pointer: '/r', encoding: 'angleToDirection' } }),
      factor: param.f32(0, { gltf: '/f' }),
    });
    const bindings = getGltfMaterialBindings(schema);
    const [x, y] = decodeGltfValue(bindings.byParam('rotation')!, Math.PI / 2) as readonly number[];
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(1);
    expect(decodeGltfValue(bindings.byParam('factor')!, 3)).toBe(3);
  });

  test('rejects invalid, duplicated and texture-incompatible bindings', () => {
    expect(() => getGltfMaterialBindings(schemaWith({ a: param.f32(0, { gltf: 'noSlash' }) }))).toThrow(
      /invalid glTF pointer 'noSlash'/
    );
    expect(() => getGltfMaterialBindings(schemaWith({ a: param.f32(0, { gltf: '/a/' }) }))).toThrow(
      /invalid glTF pointer/
    );
    expect(() =>
      getGltfMaterialBindings(schemaWith({ a: param.f32(0, { gltf: '/x' }), b: param.f32(0, { gltf: '/x' }) }))
    ).toThrow(/'a' and 'b' have the same glTF pointer '\/x'/);
    expect(() =>
      getGltfMaterialBindings(schemaWith({ t: param.texture2d('white', { gltf: { pointer: '/t', default: 1 } }) }))
    ).toThrow(/texture parameter 't' cannot have a glTF default/);
    expect(() => getGltfMaterialBindings(schemaWith({ a: param.f32Array(4, 0, { gltf: '/a' }) }))).toThrow(
      /kind 'f32\[\]' cannot have a glTF binding/
    );
    expect(() =>
      getGltfMaterialBindings(
        schemaWith({ a: param.f32(0, { gltf: { pointer: '/a', encoding: 'angleToDirection' } }) })
      )
    ).toThrow(/must be a vec2/);
    expect(() => getGltfMaterialBindings(schemaWith({ a: param.f32(0, { solo: true, gltf: '/a' }) }))).toThrow(
      /solo parameter 'a' cannot have a glTF binding/
    );
    expect(() => getGltfMaterialBindings(schemaWith({ a: param.bool(false, { gltf: '/a' }) }))).not.toThrow();
  });
});

describe('PbrUber glTF bindings', () => {
  const bindings = getGltfMaterialBindings(PbrUber.schema);

  test('keep the KHR_animation_pointer targets of the former importer and exporter maps', () => {
    const expected: Record<string, string> = {
      baseColorFactor: '/pbrMetallicRoughness/baseColorFactor',
      metallicFactor: '/pbrMetallicRoughness/metallicFactor',
      roughnessFactor: '/pbrMetallicRoughness/roughnessFactor',
      emissiveFactor: '/emissiveFactor',
      emissiveStrength: '/extensions/KHR_materials_emissive_strength/emissiveStrength',
      diffuseTransmissionFactor: '/extensions/KHR_materials_diffuse_transmission/diffuseTransmissionFactor',
      diffuseTransmissionColorFactor: '/extensions/KHR_materials_diffuse_transmission/diffuseTransmissionColorFactor',
      transmissionFactor: '/extensions/KHR_materials_transmission/transmissionFactor',
      thicknessFactor: '/extensions/KHR_materials_volume/thicknessFactor',
      attenuationDistance: '/extensions/KHR_materials_volume/attenuationDistance',
      attenuationColor: '/extensions/KHR_materials_volume/attenuationColor',
      dispersion: '/extensions/KHR_materials_dispersion/dispersion',
      ior: '/extensions/KHR_materials_ior/ior',
      iridescenceFactor: '/extensions/KHR_materials_iridescence/iridescenceFactor',
      iridescenceIor: '/extensions/KHR_materials_iridescence/iridescenceIor',
      iridescenceThicknessMinimum: '/extensions/KHR_materials_iridescence/iridescenceThicknessMinimum',
      iridescenceThicknessMaximum: '/extensions/KHR_materials_iridescence/iridescenceThicknessMaximum',
      clearcoatFactor: '/extensions/KHR_materials_clearcoat/clearcoatFactor',
      clearcoatRoughnessFactor: '/extensions/KHR_materials_clearcoat/clearcoatRoughnessFactor',
      sheenColorFactor: '/extensions/KHR_materials_sheen/sheenColorFactor',
      sheenRoughnessFactor: '/extensions/KHR_materials_sheen/sheenRoughnessFactor',
      specularFactor: '/extensions/KHR_materials_specular/specularFactor',
      specularColorFactor: '/extensions/KHR_materials_specular/specularColorFactor',
      anisotropyStrength: '/extensions/KHR_materials_anisotropy/anisotropyStrength',
      normalScale: '/normalTexture/scale',
      occlusionStrength: '/occlusionTexture/strength',
      alphaCutoff: '/alphaCutoff',
      baseColorTextureTransformOffset: '/pbrMetallicRoughness/baseColorTexture/extensions/KHR_texture_transform/offset',
      emissiveTextureTransformScale: '/emissiveTexture/extensions/KHR_texture_transform/scale',
      clearcoatNormalTextureTransformRotation:
        '/extensions/KHR_materials_clearcoat/clearcoatNormalTexture/extensions/KHR_texture_transform/rotation',
      diffuseTransmissionColorTextureTransformOffset:
        '/extensions/KHR_materials_diffuse_transmission/diffuseTransmissionColorTexture/extensions/KHR_texture_transform/offset',
    };
    for (const [name, pointer] of Object.entries(expected)) {
      const binding = bindings.byParam(name);
      expect(binding?.pointer, name).toBe(pointer);
      expect(binding?.animatable, name).toBe(true);
      expect(bindings.byPointer(pointer)?.param, pointer).toBe(name);
    }
  });

  test('bind every application texture with its texture coordinate set and KHR_texture_transform', () => {
    for (const [name, def] of Object.entries(PbrUber.schema.params as MaterialTypeSchema['params'])) {
      if (!isTextureParamKind(def.kind)) {
        continue;
      }
      const binding = bindings.byParam(name);
      if (def.owner === 'engine') {
        expect(binding, name).toBeUndefined();
        continue;
      }
      expect(binding, name).toBeDefined();
      const path = binding!.pointer;
      const prefix = name.replace(/Texture$/, '');
      expect(bindings.byPointer(`${path}/texCoord`)?.param, name).toBe(`${prefix}TexcoordIndex`);
      for (const [property, suffix] of [
        ['scale', 'Scale'],
        ['offset', 'Offset'],
        ['rotation', 'Rotation'],
      ]) {
        const transform = bindings.byPointer(`${path}/extensions/KHR_texture_transform/${property}`);
        expect(transform?.param, `${name} ${property}`).toBe(`${name}Transform${suffix}`);
        expect(transform?.default, `${name} ${property}`).toEqual(
          property === 'scale' ? [1, 1] : property === 'offset' ? [0, 0] : 0
        );
      }
    }
  });

  test('do not animate texture coordinate sets or the encoded anisotropy rotation', () => {
    expect(bindings.byParam('baseColorTexcoordIndex')!.animatable).toBe(false);
    expect(bindings.byParam('baseColorTexture')!.animatable).toBe(false);
    const rotation = bindings.byParam('anisotropyRotation')!;
    expect(rotation.pointer).toBe('/extensions/KHR_materials_anisotropy/anisotropyRotation');
    expect(rotation.encoding).toBe('angleToDirection');
    expect(rotation.animatable).toBe(false);
    expect(bindings.byParam('alphaCutoff')!.import).toBe(false);
  });
});

describe('the glTF bindings of the diffuse color materials', () => {
  test('store the diffuse color as the base color', () => {
    for (const type of [ClassicUber, Flat, EnvConstant, EnvConstantScreenSpace]) {
      const bindings = getGltfMaterialBindings(type.schema);
      expect(bindings.byPointer('/pbrMetallicRoughness/baseColorFactor')?.param, type.name).toBe('diffuseColorFactor');
    }
    for (const type of [ClassicUber, Flat]) {
      const bindings = getGltfMaterialBindings(type.schema);
      expect(bindings.byPointer('/pbrMetallicRoughness/baseColorTexture')?.param, type.name).toBe(
        'diffuseColorTexture'
      );
    }
    // The alpha cutoff is bound where the material type stores one: the exporter's alpha writer and animation
    // pointers find it through the binding.
    for (const type of [ClassicUber, Flat]) {
      expect(getGltfMaterialBindings(type.schema).byParam('alphaCutoff'), type.name).toMatchObject({
        pointer: '/alphaCutoff',
        default: 0.5,
        animatable: true,
      });
    }
    expect(getGltfMaterialBindings(ClassicUber.schema).byPointer('/normalTexture')?.param).toBe('normalTexture');
    // The classic transform packs scale and offset into one vec4, which has no glTF counterpart.
    expect(getGltfMaterialBindings(ClassicUber.schema).byParam('diffuseColorTextureTransform')).toBeUndefined();
    const flat = getGltfMaterialBindings(Flat.schema);
    expect(flat.byParam('diffuseColorTextureTransformScale')).toMatchObject({
      pointer: '/pbrMetallicRoughness/baseColorTexture/extensions/KHR_texture_transform/scale',
      default: [1, 1],
      animatable: true,
    });
  });
});

describe('getGltfTextureFeatures', () => {
  test('enables the PbrUber extension texture features of the textures a glTF material has', () => {
    const features = getGltfTextureFeatures(PbrUber.schema, {
      extensions: {
        KHR_materials_clearcoat: { clearcoatFactor: 1, clearcoatNormalTexture: { index: 0 } },
        KHR_materials_sheen: { sheenColorFactor: [1, 1, 1] },
      },
    });
    expect(features).toEqual({
      clearcoatTexture: false,
      clearcoatRoughnessTexture: false,
      clearcoatNormalTexture: true,
      transmissionTexture: false,
      thicknessTexture: false,
      sheenColorTexture: false,
      sheenRoughnessTexture: false,
      specularTexture: false,
      specularColorTexture: false,
      iridescenceTexture: false,
      iridescenceThicknessTexture: false,
      anisotropyTexture: false,
      diffuseTransmissionTexture: false,
      diffuseTransmissionColorTexture: false,
    });
    // Every extension texture of PbrUber is a feature.
    const extensionTextures = Object.entries(PbrUber.schema.params)
      .filter(([, def]) => {
        const gltf = (def as { gltf?: unknown }).gltf;
        return isTextureParamKind(def.kind) && typeof gltf === 'string' && gltf.includes('/extensions/');
      })
      .map(([name]) => name);
    expect(Object.keys(getGltfTextureFeatures(PbrUber.schema, undefined)).sort()).toEqual(extensionTextures.sort());
  });
});
