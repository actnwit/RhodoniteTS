import { describe, expect, expectTypeOf, test } from 'vitest';
import { AlphaMode } from '../../definitions/AlphaMode';
import { AnimationInterpolation } from '../../definitions/AnimationInterpolation';
import { CompositionType } from '../../definitions/CompositionType';
import { RenderBackend } from '../../definitions/RenderBackend';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { TextureParameter } from '../../definitions/TextureParameter';
import { ClassicUber } from '../../helpers/materials/ClassicUberMaterialType';
import { ColorGradingUsingLUTs } from '../../helpers/materials/ColorGradingUsingLUTsMaterialType';
import {
  bindInitialTexture,
  depthCameraPlaneParams,
  lightViewProjectionMatrixParam,
  setTextureParamWithLegacyAlpha,
} from '../../helpers/materials/commonMaterialParams';
import { DepthEncode } from '../../helpers/materials/DepthEncodeMaterialType';
import { EntityUIDOutput } from '../../helpers/materials/EntityUIDOutputMaterialType';
import { EnvConstant } from '../../helpers/materials/EnvConstantMaterialType';
import { Flat } from '../../helpers/materials/FlatMaterialType';
import { GaussianBlurForEncodedDepth } from '../../helpers/materials/GaussianBlurForEncodedDepthMaterialType';
import { GaussianBlurMaterial } from '../../helpers/materials/GaussianBlurMaterialType';
import { MatCap } from '../../helpers/materials/MatCapMaterialType';
import { MotionVector } from '../../helpers/materials/MotionVectorMaterialType';
import { MToon0x } from '../../helpers/materials/MToon0xMaterialType';
import { MToon1 } from '../../helpers/materials/MToon1MaterialType';
import { ParaboloidDepthMomentEncode } from '../../helpers/materials/ParaboloidDepthMomentEncodeMaterialType';
import { PbrUber } from '../../helpers/materials/PbrUberMaterialType';
import { PrefilterIBL } from '../../helpers/materials/PrefilterIBLMaterialType';
import { ShadowMapDecodeClassic } from '../../helpers/materials/ShadowMapDecodeClassicMaterialType';
import { SynthesizeHDR } from '../../helpers/materials/SynthesizeHDRMaterialType';
import { TemporalAAResolve } from '../../helpers/materials/TemporalAAResolveMaterialType';
import { ToneMapping } from '../../helpers/materials/ToneMappingMaterialType';
import { VarianceShadowMapDecodeClassic } from '../../helpers/materials/VarianceShadowMapDecodeClassicMaterialType';
import { AnimatedScalar } from '../../math/AnimatedScalar';
import { Matrix44 } from '../../math/Matrix44';
import { Scalar } from '../../math/Scalar';
import { Vector3 } from '../../math/Vector3';
import { Engine } from '../../system/Engine';
import { Sampler } from '../../textures/Sampler';
import { Texture } from '../../textures/Texture';
import { CustomMaterialContent } from '../contents/CustomMaterialContent';
import { MToon0xMaterialContent } from '../contents/MToon0xMaterialContent';
import { ShadowMapDecodeClassicMaterialContent } from '../contents/ShadowMapDecodeClassicMaterialContent';
import type { Material } from '../core/Material';
import {
  bindAnimatedValue,
  defineMaterialType,
  getParam,
  getParamByName,
  type MaterialParamsOf,
  setParam,
  setParamByName,
} from './defineMaterialType';
import { getGltfMaterialBindings } from './GltfMaterialBindings';
import {
  type ArrayParamLike,
  type Mat4Like,
  param,
  type Vec2Like,
  type Vec3Like,
  type Vec4Like,
} from './MaterialParams';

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
const shaders = () => ({
  webgl: { vertex: emptyShader(false), pixel: emptyShader(true) },
  webgpu: { vertex: emptyShader(false), pixel: emptyShader(true) },
});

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
      unsignedValue: param.u32(0),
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

  test('rejects an empty when list and fixed texture slots that collide', () => {
    expect(() =>
      defineMaterialType({
        name: `SchemaTest${typeCounter++}`,
        shaders,
        features: {},
        params: { value: param.f32(0, { when: [] }) },
      })
    ).toThrow(/empty 'when'/);

    const Colliding = defineMaterialType({
      name: `SchemaTest${typeCounter++}`,
      shaders,
      features: { a: { default: true }, b: { default: false } },
      params: {
        textureA: param.texture2d('white', { slot: 1, when: 'a' }),
        textureB: param.texture2d('white', { slot: 1, when: 'b' }),
      },
    });
    // The two textures may share the slot as long as they are not enabled together.
    expect(() => Colliding.create(engine)).not.toThrow();
    expect(() => Colliding.create(engine, { features: { b: true } })).toThrow(/same slot 1/);
  });

  test('gives every WebGPU texture a sampler', () => {
    const Type = defineTestType();
    expect(infoOf(Type.create(engine), 'baseColorTexture')!.initialValue[2]).toBeUndefined();
    Object.defineProperty(engine, 'renderBackend', { get: () => RenderBackend.WebGPU, configurable: true });
    try {
      const webgpuMaterial = Type.create(engine, { additionalName: 'webgpuSampler' });
      expect(infoOf(webgpuMaterial, 'baseColorTexture')!.initialValue[2]).toBeInstanceOf(Sampler);
    } finally {
      Reflect.deleteProperty(engine, 'renderBackend');
    }
  });

  test('keeps a solo value when the material type allocates another buffer view', () => {
    const Type = defineTestType();
    const first = Type.create(engine, { maxInstancesNumber: 1 });
    setParam(first, Type.p.sharedValue, 7);
    const second = Type.create(engine, { maxInstancesNumber: 1 });
    expect(getParam(second, Type.p.sharedValue)).toBe(7);
    expect(getParam(first, Type.p.sharedValue)).toBe(7);
  });

  test('sets the content flags that are true for every material', () => {
    const Type = defineMaterialType({
      name: `SchemaTest${typeCounter++}`,
      shaders,
      features: { morphing: { default: false } },
      flags: { lighting: true, skinning: true, morphing: 'morphing' },
      params: { value: param.f32(0) },
    });
    const material = Type.create(engine);
    expect([material.isLighting, material.isSkinning, material.isMorphing]).toEqual([true, true, false]);
    expect(Type.create(engine, { features: { morphing: true } }).isMorphing).toBe(true);
  });

  test('stores a mat4 parameter in column-major order', () => {
    const Type = defineMaterialType({
      name: `SchemaTest${typeCounter++}`,
      shaders,
      features: {},
      params: { matrix: param.mat4([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) },
    });
    const material = Type.create(engine);
    expect(infoOf(material, 'matrix')!.compositionType).toBe(CompositionType.Mat4);
    const translation = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1];
    material.params.matrix = translation;
    expect(Array.from(getParam(material, Type.p.matrix)!._v)).toEqual(translation);
    expect(() => {
      material.params.matrix = [1, 0, 0];
    }).toThrow(/16 numbers/);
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

    // A value that rounds to the stored float32 is not a change.
    setParam(material, Type.p.roughness, 0.1);
    const roundedVersion = material.stateVersion;
    setParam(material, Type.p.roughness, 0.1);
    expect(material.stateVersion).toBe(roundedVersion);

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
    expect(() => setParam(material, Type.p.texcoordIndex, 1.5)).toThrow(TypeError);
    expect(() => setParam(material, Type.p.texcoordIndex, 2 ** 24 + 2)).toThrow(TypeError);
    expect(() => setParam(material, Type.p.unsignedValue, -1)).toThrow(TypeError);
  });

  test('validates the whole value before writing any of it', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const version = material.stateVersion;
    expect(() => setParam(material, Type.p.baseColorFactor, [0, 'x', 0, 0] as never)).toThrow(TypeError);
    expect(Array.from(getParam(material, Type.p.baseColorFactor)!._v)).toEqual([1, 1, 1, 1]);
    expect(material.stateVersion).toBe(version);
    expect(() => setParam(material, Type.p.baseColorFactor, new DataView(new ArrayBuffer(16)) as never)).toThrow(
      TypeError
    );
    // Indexed array-likes are accepted.
    setParam(material, Type.p.baseColorFactor, { 0: 0, 1: 0.5, 2: 1, 3: 1, length: 4 } as never);
    expect(Array.from(getParam(material, Type.p.baseColorFactor)!._v)).toEqual([0, 0.5, 1, 1]);
  });

  test('rejects an invalid texture binding and keeps the previous one', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const before = getParam(material, Type.p.baseColorTexture)!.texture;
    expect(() => setParam(material, Type.p.baseColorTexture, {} as never)).toThrow(TypeError);
    expect(() =>
      setParam(material, Type.p.baseColorTexture, { texture: new Texture(engine), sampler: {} } as never)
    ).toThrow(TypeError);
    expect(getParam(material, Type.p.baseColorTexture)!.texture).toBe(before);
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

describe('ClassicUber, Flat and EnvConstant', () => {
  test('type their parameters, with the shadow maps and WebGL2-only parameters as for PbrUber', () => {
    type Classic = MaterialParamsOf<(typeof ClassicUber)['schema'], {}>;
    expectTypeOf<Classic['diffuseColorFactor']>().toEqualTypeOf<Vec4Like>();
    expectTypeOf<Classic['shininess']>().toEqualTypeOf<number>();
    expectTypeOf<Classic['pointSize']>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Classic>().not.toHaveProperty('depthBiasPV');

    type FlatParams = MaterialParamsOf<(typeof Flat)['schema'], {}>;
    expectTypeOf<FlatParams['diffuseColorTextureTransformScale']>().toEqualTypeOf<Vec2Like>();
    // Declared by the WebGL2 shaders only.
    expectTypeOf<FlatParams['shadingModel']>().toEqualTypeOf<number | undefined>();

    type Env = MaterialParamsOf<(typeof EnvConstant)['schema'], {}>;
    expectTypeOf<Env['makeOutputSrgb']>().toEqualTypeOf<boolean>();
  });

  test('declare a handle for every application parameter', () => {
    expect(ClassicUber.p.diffuseColorFactor).toMatchObject({ name: 'diffuseColorFactor', kind: 'vec4' });
    expect(Object.keys(ClassicUber.p)).not.toContain('depthTexture');
    expect(Flat.p.diffuseColorTexture).toMatchObject({ name: 'diffuseColorTexture', kind: 'texture2d' });
    expect(EnvConstant.p.colorEnvTexture).toMatchObject({ name: 'colorEnvTexture', kind: 'textureCube' });
  });
});

describe('post-process, shadow and temporal anti-aliasing materials', () => {
  test('type their parameters', () => {
    type Paraboloid = MaterialParamsOf<(typeof ParaboloidDepthMomentEncode)['schema'], {}>;
    expectTypeOf<Paraboloid['farPlane']>().toEqualTypeOf<number>();
    expectTypeOf<Paraboloid['frontHemisphere']>().toEqualTypeOf<boolean>();

    type Blur = MaterialParamsOf<(typeof GaussianBlurMaterial)['schema'], {}>;
    expectTypeOf<Blur['gaussianRatio']>().toEqualTypeOf<ArrayParamLike>();
    expectTypeOf<Blur['framebufferSize']>().toEqualTypeOf<Vec2Like>();

    type Motion = MaterialParamsOf<(typeof MotionVector)['schema'], {}>;
    expectTypeOf<Motion['previousViewProjectionMatrix']>().toEqualTypeOf<Mat4Like>();
    // Declared by the WebGL2 shaders only.
    expectTypeOf<Motion['pointSize']>().toEqualTypeOf<number | undefined>();
  });

  test('declare their handles, defines and flags', () => {
    expect(PrefilterIBL.p.baseColorTexture).toMatchObject({ name: 'baseColorTexture', kind: 'textureCube' });
    expect(TemporalAAResolve.p.historyTexture).toMatchObject({ name: 'historyTexture', kind: 'texture2d' });
    expect(Object.keys(GaussianBlurForEncodedDepth.p)).toEqual(Object.keys(GaussianBlurMaterial.p));
    // The WebGL2 shader reads u_gaussianRatio directly, so it needs the uniform.
    expect(GaussianBlurForEncodedDepth.schema.params.gaussianRatio.uniform).toBe(true);
    expect(ToneMapping.schema.defines).toEqual(['RN_USE_GT_TONEMAP']);
    expect(ParaboloidDepthMomentEncode.schema.flags).toMatchObject({ lighting: true });
    expect(MotionVector.schema.flags).toEqual({ skinning: true, morphing: true });
  });
});

describe('materials with their own material contents', () => {
  test('are created with the content class of the schema', () => {
    class TestContent extends CustomMaterialContent {}
    const Type = defineMaterialType({
      name: `SchemaContentTest${typeCounter++}`,
      shaders,
      features: {},
      content: TestContent,
      params: { roughness: param.f32(0.5) },
    });
    const material = Type.create(engine);
    expect(material._materialContent).toBeInstanceOf(TestContent);
    expect(infoOf(material, 'roughness')).toBeDefined();
    expect(defineTestType().create(engine)._materialContent.constructor).toBe(CustomMaterialContent);
  });

  test('set the light camera values before drawing when the depth render pass is bound', () => {
    const Type = defineMaterialType({
      name: `SchemaShadowDecodeTest${typeCounter++}`,
      shaders,
      features: {},
      content: ShadowMapDecodeClassicMaterialContent,
      params: { lightViewProjectionMatrix: lightViewProjectionMatrixParam, ...depthCameraPlaneParams },
    });
    const material = Type.create(engine);
    const content = material._materialContent as ShadowMapDecodeClassicMaterialContent;
    const draw = () =>
      content._setInternalSettingParametersToGpuWebGLPerMaterial({ material } as unknown as Parameters<
        ShadowMapDecodeClassicMaterialContent['_setInternalSettingParametersToGpuWebGLPerMaterial']
      >[0]);

    // Without the depth render pass the material keeps its values.
    draw();
    expect(material.getParameter('zFarInner')._v[0]).toBe(10000);

    const viewProjectionMatrix = Matrix44.fromCopy16RowMajor(1, 0, 0, 2, 0, 1, 0, 3, 0, 0, 1, 4, 0, 0, 0, 1);
    content.encodedDepthRenderPass = {
      cameraComponent: { zNearInner: 0.5, zFarInner: 50, viewProjectionMatrix },
    } as unknown as ShadowMapDecodeClassicMaterialContent['encodedDepthRenderPass'];
    draw();
    expect(material.getParameter('zNearInner')._v[0]).toBe(0.5);
    expect(material.getParameter('zFarInner')._v[0]).toBe(50);
    expect(Array.from(material.getParameter('lightViewProjectionMatrix')._v)).toEqual(
      Array.from(viewProjectionMatrix._v)
    );
  });

  test('bind initial textures with the sampler of the parameter', () => {
    const Type = defineMaterialType({
      name: `SchemaInitialTextureTest${typeCounter++}`,
      shaders: () => ({ webgl: shaders().webgl, webgpu: { vertex: undefined, pixel: undefined } }),
      features: {},
      params: {
        plainTexture: param.texture2d('zero', { slot: 1 }),
        clampedTexture: param.texture2d('white', { slot: 2, sampler: 'clamp' }),
      },
    });
    const material: Material = Type.create(engine);
    expect(material.getTextureParameter('plainTexture')![1]).toBe(engine.dummyTextures.dummyZeroTexture);
    const clampSampler = material.getTextureParameter('clampedTexture')![2];
    expect(clampSampler).toBeInstanceOf(Sampler);

    const texture = new Texture(engine);
    bindInitialTexture(material, 'plainTexture', texture);
    bindInitialTexture(material, 'clampedTexture', texture);
    // No sampler is added (WebGL2 then samples with the texture's own settings), and the alpha mode stays.
    expect(material.getTextureParameter('plainTexture')!.slice(1)).toEqual([texture, undefined]);
    expect(material.getTextureParameter('clampedTexture')!.slice(1)).toEqual([texture, clampSampler]);

    const sampler = new Sampler(engine, {
      minFilter: TextureParameter.Nearest,
      magFilter: TextureParameter.Nearest,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
    });
    bindInitialTexture(material, 'plainTexture', texture, sampler);
    expect(material.getTextureParameter('plainTexture')![2]).toBe(sampler);
  });

  test('type their parameters', () => {
    type Debugging = MaterialParamsOf<(typeof ShadowMapDecodeClassic)['schema'], { debugging: true }>;
    expectTypeOf<Debugging['debugColorFactor']>().toEqualTypeOf<Vec4Like>();
    type NotDebugging = MaterialParamsOf<(typeof VarianceShadowMapDecodeClassic)['schema'], {}>;
    expectTypeOf<NotDebugging>().not.toHaveProperty('debugColorFactor');
    // Set by the material content from the depth camera, so not in the typed parameters.
    expectTypeOf<NotDebugging>().not.toHaveProperty('zNearInner');
    expectTypeOf<NotDebugging>().not.toHaveProperty('lightViewProjectionMatrix');

    type Synthesize = MaterialParamsOf<(typeof SynthesizeHDR)['schema'], {}>;
    expectTypeOf<Synthesize['synthesizeCoefficient']>().toEqualTypeOf<ArrayParamLike>();
    type Depth = MaterialParamsOf<(typeof DepthEncode)['schema'], {}>;
    expectTypeOf<Depth['depthPow']>().toEqualTypeOf<number>();
  });

  test('declare their handles, defines and flags', () => {
    expect(ColorGradingUsingLUTs.p.lookupTableTexture).toMatchObject({ kind: 'texture2d' });
    expect(Object.keys(ShadowMapDecodeClassic.p)).not.toContain('zFarInner');
    expect(ShadowMapDecodeClassic.schema.features.lighting).toEqual({ define: 'RN_IS_LIGHTING', default: true });
    expect(VarianceShadowMapDecodeClassic.schema.features).toBe(ShadowMapDecodeClassic.schema.features);
    expect(ShadowMapDecodeClassic.schema.params).not.toHaveProperty('normalTexture');
    expect(DepthEncode.schema.content?.name).toBe('DepthEncodeMaterialContent');
    expect(EntityUIDOutput.schema.flags).toEqual({ skinning: true });
    expect(MatCap.schema.flags).toEqual({ skinning: 'skinning' });
    expect(SynthesizeHDR.schema.params.synthesize5Texture).toMatchObject({
      slot: 6,
      fallback: 'zero',
      sampler: 'clamp',
    });
  });
});

describe('MToon materials', () => {
  test('MToon 0.x sets the camera values before drawing', () => {
    const Type = defineMaterialType({
      name: `SchemaMToonTest${typeCounter++}`,
      shaders,
      features: {
        outline: { define: 'RN_MTOON_IS_OUTLINE', default: true },
        screen: { define: 'RN_MTOON_OUTLINE_WIDTH_SCREEN', default: false },
      },
      content: MToon0xMaterialContent,
      params: { cameraUp: MToon0x.schema.params.cameraUp, aspect: MToon0x.schema.params.aspect },
    });
    const draw = (material: Material) =>
      (material._materialContent as MToon0xMaterialContent)._setInternalSettingParametersToGpuWebGLPerMaterial({
        engine,
        material,
        args: { renderPass: { cameraComponent: { upInner: Vector3.fromCopy3(0, 0, 1), aspect: 2 } } },
      } as unknown as Parameters<MToon0xMaterialContent['_setInternalSettingParametersToGpuWebGLPerMaterial']>[0]);

    const world = Type.create(engine);
    draw(world);
    expect(Array.from(world.getParameter('cameraUp')._v)).toEqual([0, 0, 1]);
    expect(world.getParameter('aspect')._v[0]).toBe(1);

    const screen = Type.create(engine, { features: { screen: true } });
    draw(screen);
    expect(screen.getParameter('aspect')._v[0]).toBe(2);
  });

  test('type their parameters', () => {
    type Outline = MaterialParamsOf<(typeof MToon0x)['schema'], { outline: true }>;
    expectTypeOf<Outline['outlineColor']>().toEqualTypeOf<Vec3Like>();
    type NoOutline = MaterialParamsOf<(typeof MToon0x)['schema'], { outline: false }>;
    expectTypeOf<NoOutline>().not.toHaveProperty('outlineWidth');
    // Set by the material content from the camera.
    expectTypeOf<NoOutline>().not.toHaveProperty('cameraUp');
    type M1 = MaterialParamsOf<(typeof MToon1)['schema'], {}>;
    expectTypeOf<M1['shadeColorFactor']>().toEqualTypeOf<Vec3Like>();
    expectTypeOf<M1>().not.toHaveProperty('diffuseEnvTexture');
  });

  test('bind the MToon 1.0 parameters to VRMC_materials_mtoon', () => {
    const bindings = getGltfMaterialBindings(MToon1.schema);
    expect(bindings.byPointer('/extensions/VRMC_materials_mtoon/shadingShiftTexture/scale')).toMatchObject({
      param: 'shadingShiftTextureScale',
      import: true,
      export: false,
      textureInfoPointer: '/extensions/VRMC_materials_mtoon/shadingShiftTexture',
    });
    expect(bindings.byParam('baseColorFactor')).toMatchObject({ export: true });
    expect(bindings.byParam('outlineWidthMode')).toBeUndefined();
    // MToon 0.x stores its properties as Unity shader properties; only the normal map is a glTF property.
    expect(getGltfMaterialBindings(MToon0x.schema).list.map(binding => binding.param)).toEqual(['normalTexture']);
    expect(MToon0x.schema.content).toBe(MToon0xMaterialContent);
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
    expect(kindOf('detailTexture', engine.dummyTextures.dummyWhiteTexture)).toBe('Absent');
    expect(kindOf('roughness', [1, 2])).toBe('TypeMismatch');
    expect(kindOf('toString', 1)).toBe('UnknownParam');
    expect(kindOf('__proto__', 1)).toBe('UnknownParam');
    expect(kindOf('baseColorTexture', {})).toBe('TypeMismatch');
    expect(kindOf('texcoordIndex', 0.5)).toBe('TypeMismatch');
  });

  test('takes the values setParameter took', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    // Parameters the engine owns, which the typed API leaves out.
    expect(setParamByName(material, 'engineValue', 3).isOk()).toBe(true);
    expect(material.getParameter('engineValue')._v[0]).toBe(3);
    // A number for a bool, a Scalar for a number, a math object for a vector.
    expect(setParamByName(material, 'useFog', 1).isOk()).toBe(true);
    expect(getParam(material, Type.p.useFog)).toBe(true);
    expect(setParamByName(material, 'useFog', 0).isOk()).toBe(true);
    expect(getParam(material, Type.p.useFog)).toBe(false);
    expect(setParamByName(material, 'roughness', Scalar.fromCopyNumber(0.25)).isOk()).toBe(true);
    expect(getParam(material, Type.p.roughness)).toBe(0.25);
    // A Scalar viewing a longer array, and a boolean for a number.
    expect(setParamByName(material, 'roughness', new Scalar(new Float32Array([0.5, 9]))).isOk()).toBe(true);
    expect(getParam(material, Type.p.roughness)).toBe(0.5);
    expect(setParamByName(material, 'roughness', true).isOk()).toBe(true);
    expect(getParam(material, Type.p.roughness)).toBe(1);
    expect(setParamByName(material, 'roughness', false).isOk()).toBe(true);
    expect(getParam(material, Type.p.roughness)).toBe(0);
    // A vector is not a scalar.
    const vectorResult = setParamByName(material, 'roughness', Vector3.fromCopy3(1, 2, 3));
    expect(vectorResult.isErr() && vectorResult.getRnError().error.kind).toBe('TypeMismatch');
    expect(setParamByName(material, 'tintColor', Vector3.fromCopy3(0, 1, 0)).isOk()).toBe(true);
    expect(Array.from(getParam(material, Type.p.tintColor)!._v)).toEqual([0, 1, 0]);
    // A texture with or without its sampler; the alpha mode stays.
    const texture = new Texture(engine);
    Object.defineProperty(texture, 'isTransparent', { get: () => true });
    expect(setParamByName(material, 'baseColorTexture', texture).isOk()).toBe(true);
    expect(material.getTextureParameter('baseColorTexture')![1]).toBe(texture);
    expect(material.alphaMode).toBe(AlphaMode.Opaque);
    const sampler = new Sampler(engine, {
      magFilter: TextureParameter.Nearest,
      minFilter: TextureParameter.Nearest,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
    });
    expect(setParamByName(material, 'baseColorTexture', { texture, sampler }).isOk()).toBe(true);
    expect(material.getTextureParameter('baseColorTexture')![2]).toBe(sampler);
  });

  test('sets the parameters of a material without a schema by name', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    material._materialType = undefined;
    expect(setParamByName(material, 'roughness', 0.75).isOk()).toBe(true);
    expect(material.getParameter('roughness')._v[0]).toBe(0.75);
    const result = setParamByName(material, 'nonexistent', 1);
    expect(result.isErr() && result.getRnError().error.kind).toBe('UnknownParam');
  });

  test('sets a parameter the material has but its schema does not declare by name', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    // As for a uniform reflected from a shader chunk (e.g. currentPrimitiveIdx).
    material._materialType = { ...material._materialType!, schema: { ...Type.schema, params: {} } };
    expect(setParamByName(material, 'roughness', 0.75).isOk()).toBe(true);
    expect(material.getParameter('roughness')._v[0]).toBe(0.75);
  });
});

describe('getParamByName', () => {
  test('returns what material.params returns', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    material.params.roughness = 0.25;
    material.params.useFog = true;
    expect(getParamByName(material, 'roughness')).toBe(0.25);
    expect(getParamByName(material, 'useFog')).toBe(true);
    expect(Array.from((getParamByName(material, 'tintColor') as Vector3)._v)).toEqual([1, 0, 0]);
    expect(getParamByName(material, 'baseColorTexture')).toEqual(material.params.baseColorTexture);
    // The parameters the engine owns and the solo ones.
    expect(getParamByName(material, 'engineValue')).toBe(0);
    expect(getParamByName(material, 'sharedValue')).toBe(2);
    // A parameter of a disabled feature, and an unknown one.
    expect(getParamByName(material, 'detailTexture')).toBeUndefined();
    expect(getParamByName(material, 'nonexistent')).toBeUndefined();
  });

  test('reads the parameters of a material without a schema as plain values', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    material.params.roughness = 0.75;
    material.params.useFog = true;
    const texture = material.params.baseColorTexture;
    material._materialType = undefined;
    expect(getParamByName(material, 'roughness')).toBe(0.75);
    expect(getParamByName(material, 'useFog')).toBe(true);
    expect(Array.from((getParamByName(material, 'baseColorFactor') as Vector3)._v)).toEqual([1, 1, 1, 1]);
    expect(getParamByName(material, 'baseColorTexture')).toEqual(texture);
  });
});

describe('bindAnimatedValue', () => {
  const createAnimatedScalar = () =>
    new AnimatedScalar(
      new Map([
        [
          'track',
          {
            input: new Float32Array([0, 1]),
            output: new Float32Array([0.25, 0.75]),
            outputComponentN: 1 as const,
            interpolationMethod: AnimationInterpolation.Linear,
          },
        ],
      ]),
      'track'
    );

  test('makes the animated value write into the parameter', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const animated = createAnimatedScalar();
    const before = material.stateVersion;
    expect(bindAnimatedValue(material, 'roughness', animated).isOk()).toBe(true);
    expect(material._getParameterValue('roughness')).toBe(animated);
    expect(material.stateVersion).toBeGreaterThan(before);
    expect(getParamByName(material, 'roughness')).toBe(0.25);
    animated.setTime(0.5);
    expect(material.params.roughness).toBe(0.5);
    // Binding the bound value again records the change.
    const rebound = material.stateVersion;
    expect(bindAnimatedValue(material, 'roughness', animated).isOk()).toBe(true);
    expect(material.stateVersion).toBeGreaterThan(rebound);
  });

  test('rejects an animated value that is not a built-in one and keeps the parameter', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const custom = { setFloat32Array: () => {} } as unknown as Parameters<typeof bindAnimatedValue>[2];
    const result = bindAnimatedValue(material, 'roughness', custom);
    expect(result.isErr() && result.getRnError().error.kind).toBe('TypeMismatch');
    expect(material._getParameterValue('roughness')._v).toBeInstanceOf(Float32Array);
    expect(material.params.roughness).toBe(0.5);
  });

  test('reports a parameter the material does not have', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const unknown = bindAnimatedValue(material, 'nonexistent', createAnimatedScalar());
    expect(unknown.isErr() && unknown.getRnError().error.kind).toBe('UnknownParam');
    const absent = bindAnimatedValue(material, 'unavailableValue', createAnimatedScalar());
    expect(absent.isErr() && absent.getRnError().error.kind).toBe('Absent');
  });
});

describe('setTextureParamWithLegacyAlpha', () => {
  test('switches to Blend only when it binds a transparent base color texture', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    const texture = new Texture(engine);
    Object.defineProperty(texture, 'isTransparent', { get: () => true });
    const sampler = new Sampler(engine, {
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.Linear,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
    });
    expect(setTextureParamWithLegacyAlpha(material, 'baseColorTexture', texture, sampler)).toBe(true);
    expect(material.alphaMode).toBe(AlphaMode.Blend);
    // The same binding again keeps the alpha mode the caller has set since.
    material.alphaMode = AlphaMode.Mask;
    expect(setTextureParamWithLegacyAlpha(material, 'baseColorTexture', texture, sampler)).toBe(true);
    expect(material.alphaMode).toBe(AlphaMode.Mask);
    // Another parameter never changes it, and a missing one is reported.
    material.alphaMode = AlphaMode.Opaque;
    expect(setTextureParamWithLegacyAlpha(material, 'detailMask', texture, sampler)).toBe(false);
    expect(material.alphaMode).toBe(AlphaMode.Opaque);
  });
});
