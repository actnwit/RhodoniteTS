import { describe, expect, expectTypeOf, test } from 'vitest';
import { AlphaMode } from '../../definitions/AlphaMode';
import { CompositionType } from '../../definitions/CompositionType';
import { RenderBackend } from '../../definitions/RenderBackend';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { PbrUber } from '../../helpers/materials/PbrUberMaterialType';
import { Engine } from '../../system/Engine';
import { Texture } from '../../textures/Texture';
import { defineMaterialType, getParam, type MaterialParamsOf, setParam, setParamByName } from './defineMaterialType';
import { param, type Vec2Like, type Vec4Like } from './MaterialParams';

const engine = await Engine.init({
  backend: RenderBackend.None,
  canvas: document.createElement('canvas'),
  notToDisplayRnInfoAtInit: true,
});

const emptyShader = (isFragmentShader: boolean) => ({
  code: '',
  shaderStage: isFragmentShader ? ('fragment' as const) : ('vertex' as const),
  isFragmentShader,
});
const shaders = {
  webgl: { vertex: emptyShader(false), pixel: emptyShader(true) },
  webgpu: { vertex: emptyShader(false), pixel: emptyShader(true) },
} as const;

let typeCounter = 0;
/** Declares a fresh material type, so every test registers its own memory. */
function defineTestType() {
  return defineMaterialType({
    name: `SchemaTest${typeCounter++}`,
    shaders,
    defines: ['RN_TEST'],
    features: {
      tint: { define: 'RN_USE_TINT', default: true },
      detail: { define: 'RN_USE_DETAIL', default: false },
      unavailable: { define: 'RN_USE_UNAVAILABLE', default: true, available: () => false },
    },
    params: {
      baseColorFactor: param.vec4([1, 1, 1, 1], { min: 0, max: 1, step: 0.001 }),
      baseColorTexture: param.texture2d('white', { slot: 1 }),
      roughness: param.f32(0.5),
      useFog: param.bool(false),
      tintColor: param.vec3([1, 0, 0], { when: 'tint' }),
      detailTexture: param.texture2d('white', { when: 'detail' }),
      detailScale: param.vec2([1, 1], { when: ['detail', 'tint'] }),
      detailMask: param.texture2d('black', { when: 'detail' }),
      webglOnly: param.f32(1, { backends: ['webgl'] }),
      unavailableValue: param.f32(0, { when: 'unavailable' }),
      engineValue: param.f32(0, { owner: 'engine' }),
      sharedValue: param.f32(2, { solo: true }),
      texcoordIndex: param.i32(0, { webgpu: { kind: 'u32' } }),
    },
  });
}

function infoOf(material: { _allFieldsInfo: Map<string, ShaderSemanticsInfo> }, name: string) {
  return material._allFieldsInfo.get(name);
}

describe('defineMaterialType', () => {
  test('declares the parameters of the enabled features only', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const names = [...material._allFieldsInfo.keys()];
    expect(names).toContain('tintColor');
    expect(names).toContain('detailScale');
    expect(names).not.toContain('detailTexture');
    expect(names).not.toContain('unavailableValue');
    expect(names).toContain('webglOnly');
    expect([...material.getShaderDefines()].sort()).toEqual(['RN_TEST', 'RN_USE_TINT']);

    const detailed = Type.create(engine, { features: { tint: false, detail: true } });
    const detailedNames = [...detailed._allFieldsInfo.keys()];
    expect(detailedNames).not.toContain('tintColor');
    expect(detailedNames).toContain('detailTexture');
    expect(detailedNames).toContain('detailScale');
    expect([...detailed.getShaderDefines()].sort()).toEqual(['RN_TEST', 'RN_USE_DETAIL']);
  });

  test('converts the definitions into shader semantics', () => {
    const Type = defineTestType();
    const material = Type.create(engine, { features: { detail: true } });
    const baseColor = infoOf(material, 'baseColorFactor')!;
    expect(baseColor.compositionType).toBe(CompositionType.Vec4);
    expect(baseColor.max).toBe(1);
    expect(baseColor.valueStep).toBe(0.001);
    expect(Array.from(baseColor.initialValue._v)).toEqual([1, 1, 1, 1]);
    expect(infoOf(material, 'roughness')!.min).toBe(-Number.MAX_VALUE);
    expect(infoOf(material, 'sharedValue')!.soloDatum).toBe(true);

    // Fixed slots stay; the others get free slots in declaration order.
    expect(infoOf(material, 'baseColorTexture')!.initialValue[0]).toBe(1);
    expect(infoOf(material, 'detailTexture')!.initialValue[0]).toBe(2);
    expect(infoOf(material, 'detailMask')!.initialValue[0]).toBe(3);
  });

  test('applies the per-backend overrides', () => {
    const Type = defineTestType();
    const webglMaterial = Type.create(engine);
    expect(infoOf(webglMaterial, 'texcoordIndex')!.componentType.str).toBe('INT');

    Object.defineProperty(engine, 'renderBackend', { get: () => RenderBackend.WebGPU, configurable: true });
    try {
      const webgpuMaterial = Type.create(engine, { additionalName: 'webgpu' });
      expect(infoOf(webgpuMaterial, 'texcoordIndex')!.componentType.str).toBe('UNSIGNED_INT');
      expect(webgpuMaterial._allFieldsInfo.has('webglOnly')).toBe(false);
    } finally {
      Reflect.deleteProperty(engine, 'renderBackend');
    }
  });

  test('handles exclude the engine-owned parameters', () => {
    const Type = defineTestType();
    expect(Object.keys(Type.p)).not.toContain('engineValue');
    expect(Type.p.roughness).toMatchObject({ name: 'roughness', kind: 'f32' });
  });
});

describe('setParam / getParam', () => {
  test('writes into the material memory and bumps the state version only on a change', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const version = material.stateVersion;

    setParam(material, Type.p.baseColorFactor, [0.25, 0.5, 0.75, 1]);
    expect(Array.from(material.getParameter('baseColorFactor')._v)).toEqual([0.25, 0.5, 0.75, 1]);
    expect(material.stateVersion).toBe(version + 1);

    setParam(material, Type.p.baseColorFactor, new Float32Array([0.25, 0.5, 0.75, 1]));
    expect(material.stateVersion).toBe(version + 1);

    setParam(material, Type.p.useFog, true);
    expect(getParam(material, Type.p.useFog)).toBe(true);
    setParam(material, Type.p.roughness, 0.125);
    expect(getParam(material, Type.p.roughness)).toBe(0.125);
  });

  test('keeps the values of each material separate', () => {
    const Type = defineTestType();
    const a = Type.create(engine);
    const b = Type.create(engine);
    setParam(a, Type.p.roughness, 0.25);
    expect(getParam(a, Type.p.roughness)).toBe(0.25);
    expect(getParam(b, Type.p.roughness)).toBe(0.5);
  });

  test('throws for a parameter of a disabled feature, another material type or a wrong value', () => {
    const Type = defineTestType();
    const Other = defineTestType();
    const material = Type.create(engine);
    expect(() => setParam(material, Type.p.detailTexture, engine.dummyTextures.dummyWhiteTexture)).toThrow(
      /no parameter 'detailTexture'/
    );
    expect(() => setParam(material, Other.p.roughness, 1)).toThrow(/another type/);
    expect(() => setParam(material, Type.p.roughness, 'rough' as never)).toThrow(TypeError);
    expect(() => setParam(material, Type.p.baseColorFactor, [1, 2] as never)).toThrow(TypeError);
  });

  test('binds textures without changing the alpha mode', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const texture = new Texture(engine);
    Object.defineProperty(texture, 'isTransparent', { get: () => true });
    setParam(material, Type.p.baseColorTexture, texture);
    const binding = getParam(material, Type.p.baseColorTexture)!;
    expect(binding.texture).toBe(texture);
    expect(binding.sampler).toBeDefined();
    expect(material.alphaMode).toBe(AlphaMode.Opaque);
  });
});

describe('material.params', () => {
  test('reads and writes the parameters by property', () => {
    const Type = defineTestType();
    const material = Type.create(engine, { features: { detail: true } });
    material.params.roughness = 0.75;
    material.params.detailScale = [2, 3];
    expect(material.params.roughness).toBe(0.75);
    expect(Array.from(getParam(material, Type.p.detailScale)!._v)).toEqual([2, 3]);
    const names: string[] = [];
    for (const name in material.params) {
      names.push(name);
    }
    expect(names).toContain('baseColorFactor');
    expect(names).not.toContain('_material');
    expect(() => {
      (material.params as Record<string, unknown>).typo = 1;
    }).toThrow(TypeError);
    expect(material.params).toBe(material.params);
  });

  test('is undefined for materials not created from a schema', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    material._materialType = undefined;
    expect((material as { params: unknown }).params).toBeUndefined();
  });

  test('is typed by the feature options', () => {
    const Type = defineTestType();
    const defaults = Type.create(engine);
    expectTypeOf(defaults.params.roughness).toEqualTypeOf<number>();
    expectTypeOf(defaults.params.baseColorFactor).toEqualTypeOf<Vec4Like>();
    expectTypeOf(defaults.params.tintColor).not.toBeUndefined();
    expectTypeOf(defaults.params).not.toHaveProperty('detailTexture');
    expectTypeOf(defaults.params).not.toHaveProperty('engineValue');
    // Engine-dependent features and backend-limited parameters are optional.
    expectTypeOf(defaults.params.unavailableValue).toEqualTypeOf<number | undefined>();
    expectTypeOf(defaults.params.webglOnly).toEqualTypeOf<number | undefined>();

    const detailed = Type.create(engine, { features: { detail: true, tint: false } });
    expectTypeOf(detailed.params).toHaveProperty('detailTexture');
    expectTypeOf(detailed.params.detailScale).toEqualTypeOf<Vec2Like>();
    expectTypeOf(detailed.params).not.toHaveProperty('tintColor');

    const runtime = (flag: boolean) => Type.create(engine, { features: { detail: flag } });
    expectTypeOf(runtime(true).params.detailScale).toEqualTypeOf<Vec2Like>();
    expectTypeOf(runtime(true).params.detailTexture).toEqualTypeOf<
      import('./MaterialParams').TextureBinding | undefined
    >();
  });
});

describe('PbrUber', () => {
  test('types the parameters of the enabled glTF extensions', () => {
    type Schema = (typeof PbrUber)['schema'];
    type Defaults = MaterialParamsOf<Schema, {}>;
    expectTypeOf<Defaults['baseColorFactor']>().toEqualTypeOf<Vec4Like>();
    expectTypeOf<Defaults['normalScale']>().toEqualTypeOf<number>();
    expectTypeOf<Defaults>().not.toHaveProperty('clearcoatFactor');
    expectTypeOf<Defaults>().not.toHaveProperty('diffuseEnvTexture');
    expectTypeOf<Defaults>().not.toHaveProperty('depthBiasPV');

    type Clearcoat = MaterialParamsOf<Schema, { clearcoat: true; normalTexture: false }>;
    expectTypeOf<Clearcoat['clearcoatFactor']>().toEqualTypeOf<number>();
    expectTypeOf<Clearcoat>().not.toHaveProperty('normalScale');
    // The thickness parameters belong to both the volume and the transmission features.
    expectTypeOf<MaterialParamsOf<Schema, { transmission: true }>['thicknessFactor']>().toEqualTypeOf<number>();
    // WebGL2-only parameters are optional.
    expectTypeOf<Defaults['isOutputHDR']>().toEqualTypeOf<boolean | undefined>();
  });

  test('declares a handle for every application parameter', () => {
    expect(PbrUber.p.clearcoatFactor).toMatchObject({ name: 'clearcoatFactor', kind: 'f32' });
    expect(Object.keys(PbrUber.p)).not.toContain('specularEnvTexture');
    expect(Object.keys(PbrUber.p)).not.toContain('backBufferTexture');
  });
});

describe('setParamByName', () => {
  test('reports why a parameter cannot be set', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    expect(setParamByName(material, 'roughness', 0.3).isOk()).toBe(true);
    expect(getParam(material, Type.p.roughness)).toBeCloseTo(0.3);

    const kindOf = (name: string, value: unknown) => {
      const result = setParamByName(material, name, value);
      return result.isErr() ? result.getRnError().error.kind : 'Ok';
    };
    expect(kindOf('nonexistent', 1)).toBe('UnknownParam');
    expect(kindOf('engineValue', 1)).toBe('UnknownParam');
    expect(kindOf('detailTexture', engine.dummyTextures.dummyWhiteTexture)).toBe('Absent');
    expect(kindOf('roughness', [1, 2])).toBe('TypeMismatch');

    material._materialType = undefined;
    expect(kindOf('roughness', 1)).toBe('NotTyped');
  });
});
