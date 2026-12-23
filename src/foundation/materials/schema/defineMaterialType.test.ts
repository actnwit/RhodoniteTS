import { afterEach, describe, expect, expectTypeOf, test, vi } from 'vitest';
import { AlphaMode } from '../../definitions/AlphaMode';
import { AnimationInterpolation } from '../../definitions/AnimationInterpolation';
import { CompositionType } from '../../definitions/CompositionType';
import { RenderBackend } from '../../definitions/RenderBackend';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { TextureParameter } from '../../definitions/TextureParameter';
import type { Primitive } from '../../geometry/Primitive';
import { ClassicUber } from '../../helpers/materials/ClassicUberMaterialType';
import { ColorGradingUsingLUTs } from '../../helpers/materials/ColorGradingUsingLUTsMaterialType';
import {
  bindInitialTexture,
  depthCameraPlaneParams,
  lightViewProjectionMatrixParam,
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
import { ColorRgb } from '../../math/ColorRgb';
import { ColorRgba } from '../../math/ColorRgba';
import { Matrix44 } from '../../math/Matrix44';
import { MutableVector4 } from '../../math/MutableVector4';
import { Scalar } from '../../math/Scalar';
import { Vector2 } from '../../math/Vector2';
import { Vector3 } from '../../math/Vector3';
import { Vector4 } from '../../math/Vector4';
import { Logger } from '../../misc/Logger';
import { isSkipDrawing } from '../../renderer/RenderingCommonMethods';
import { Engine } from '../../system/Engine';
import { Sampler } from '../../textures/Sampler';
import { Texture } from '../../textures/Texture';
import { CustomMaterialContent } from '../contents/CustomMaterialContent';
import { MToon0xMaterialContent } from '../contents/MToon0xMaterialContent';
import { ShadowMapDecodeClassicMaterialContent } from '../contents/ShadowMapDecodeClassicMaterialContent';
import { _textureNameForLog, type Material } from '../core/Material';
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
  type TextureBinding,
  type TextureInfoValue,
  type TextureInfoView,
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
      baseColorTexture: param.texture2d('white'),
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

    // The textures of the variant take the slots 1, 2, ... in declaration order.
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

  test('rejects an empty when list', () => {
    expect(() =>
      defineMaterialType({
        name: `SchemaTest${typeCounter++}`,
        shaders,
        features: {},
        params: { value: param.f32(0, { when: [] }) },
      })
    ).toThrow(/empty 'when'/);
  });

  test('disables a feature whose required feature is disabled, in the types too', () => {
    const Type = defineMaterialType({
      name: `SchemaTest${typeCounter++}`,
      shaders,
      features: {
        coat: { define: 'RN_USE_COAT', default: false },
        coatTexture: { define: 'RN_USE_COAT_TEXTURE', default: true, requires: 'coat' },
        coatMask: { define: 'RN_USE_COAT_MASK', default: true, requires: 'coatTexture' },
      },
      params: {
        coatFactor: param.f32(0, { when: 'coat' }),
        coatTexture: param.texture2d('white', { when: 'coatTexture' }),
        coatMaskTexture: param.texture2d('white', { when: 'coatMask' }),
      },
    });

    const plain = Type.create(engine, { features: { coatTexture: true } });
    expect([...plain.getShaderDefines()]).toEqual([]);
    expect(plain._allFieldsInfo.has('coatTexture')).toBe(false);
    expectTypeOf(plain.params).not.toHaveProperty('coatTexture');

    const coated = Type.create(engine, { features: { coat: true } });
    expect([...coated.getShaderDefines()].sort()).toEqual(['RN_USE_COAT', 'RN_USE_COAT_MASK', 'RN_USE_COAT_TEXTURE']);
    expectTypeOf(coated.params.coatTexture).toEqualTypeOf<TextureBinding>();
    expectTypeOf(coated.params.coatMaskTexture).toEqualTypeOf<TextureBinding>();

    // Disabling a feature disables the features that require it, transitively.
    const untextured = Type.create(engine, { features: { coat: true, coatTexture: false } });
    expect([...untextured.getShaderDefines()]).toEqual(['RN_USE_COAT']);
    expect(untextured._allFieldsInfo.has('coatMaskTexture')).toBe(false);
    expectTypeOf(untextured.params).not.toHaveProperty('coatTexture');
    expectTypeOf(untextured.params).not.toHaveProperty('coatMaskTexture');
    expect(Type.resolveFeatures(engine, { coat: true, coatTexture: false })).toEqual({
      coat: true,
      coatTexture: false,
      coatMask: false,
    });

    // A required feature chosen at run time leaves the parameters optional.
    const chosen = Type.create(engine, { features: { coat: Math.random() > 2 } });
    expectTypeOf(chosen.params.coatTexture).toEqualTypeOf<TextureBinding | undefined>();
  });

  test('resolves a feature named __proto__ as a boolean', () => {
    const protoKey = '__proto__';
    const Type = defineMaterialType({
      name: `SchemaTest${typeCounter++}`,
      shaders,
      // A computed key, so that it is an own property rather than the prototype setter.
      features: { [protoKey]: { default: false }, child: { default: true, requires: protoKey } },
      params: {},
    });
    const read = (features: Record<string, boolean>) => Object.getOwnPropertyDescriptor(features, protoKey)?.value;
    const resolved = Type.resolveFeatures(engine);
    expect(read(resolved)).toBe(false);
    expect(resolved.child).toBe(false);
    const enabled = Type.resolveFeatures(engine, { [protoKey]: true } as Record<string, boolean>);
    expect(read(enabled)).toBe(true);
    expect(enabled.child).toBe(true);
  });

  test('rejects a feature that requires an unknown or later feature', () => {
    const define = (features: Record<string, { default: boolean; requires?: string }>) =>
      defineMaterialType({ name: `SchemaTest${typeCounter++}`, shaders, features, params: {} });
    expect(() => define({ child: { default: true, requires: 'missing' } })).toThrow(/requires 'missing'/);
    expect(() => define({ child: { default: true, requires: 'parent' }, parent: { default: true } })).toThrow(
      /declared before it/
    );
  });

  test('numbers the textures of a variant identically on both backends', () => {
    const Type = defineMaterialType({
      name: `SchemaTest${typeCounter++}`,
      shaders,
      features: { a: { default: true }, b: { default: false } },
      params: {
        textureA: param.texture2d('white', { when: 'a' }),
        webgpuTexture: param.texture2d('white', { backends: ['webgpu'] }),
        textureB: param.texture2d('white', { when: 'b' }),
        lastTexture: param.textureCube('blackCube'),
      },
    });
    const slotsOf = (material: Material) =>
      Object.fromEntries(
        [...material._allFieldsInfo.values()].map(info => [info.semantic, info.initialValue[0] as number])
      );
    // Textures of disabled features take no slot; a texture of the other backend keeps its slot.
    expect(slotsOf(Type.create(engine))).toEqual({ textureA: 1, lastTexture: 3 });
    expect(slotsOf(Type.create(engine, { features: { a: false, b: true } }))).toEqual({ textureB: 2, lastTexture: 3 });
    Object.defineProperty(engine, 'renderBackend', { get: () => RenderBackend.WebGPU, configurable: true });
    try {
      expect(slotsOf(Type.create(engine, { additionalName: 'webgpuSlots' }))).toEqual({
        textureA: 1,
        webgpuTexture: 2,
        lastTexture: 3,
      });
    } finally {
      Reflect.deleteProperty(engine, 'renderBackend');
    }
  });

  test('rejects a variant with more textures than slots', () => {
    const params: Record<string, ReturnType<typeof param.texture2d>> = {};
    for (let i = 0; i < 32; i++) {
      params[`texture${i}`] = param.texture2d('white', { when: i < 31 ? undefined : 'many' });
    }
    const Type = defineMaterialType({
      name: `SchemaTest${typeCounter++}`,
      shaders,
      features: { many: { default: false } },
      params,
    });
    expect(() => Type.create(engine)).not.toThrow();
    expect(() => Type.create(engine, { features: { many: true } })).toThrow(/more than 31 textures \(at 'texture31'\)/);
  });

  test('logs an error once per variant and marks the material when a stage reads more textures than the device allows', () => {
    const error = vi.spyOn(engine.logger, 'error').mockImplementation(() => undefined);
    const Type = defineMaterialType({
      name: `SchemaTest${typeCounter++}`,
      shaders,
      features: { many: { default: false } },
      params: {
        vertexTexture: param.texture2d('white', { stage: 'vertex' }),
        bothTexture: param.texture2d('white', { stage: 'both' }),
        pixelTexture: param.texture2d('white'),
        extraTexture: param.texture2d('white', { when: 'many' }),
        webgpuTexture: param.texture2d('white', { backends: ['webgpu'] }),
      },
    });
    const limits = { vertex: 2, pixel: 2 };
    Object.defineProperty(engine, 'cgApiResourceRepository', {
      get: () => ({ getMaxMaterialTexturesPerShaderStage: () => limits }),
      configurable: true,
    });
    try {
      // WebGL2: the vertex stage reads vertexTexture and bothTexture, the pixel stage bothTexture and pixelTexture.
      expect(Type.create(engine)._isOverTextureLimit).toBe(false);
      expect(error).not.toHaveBeenCalled();

      const over = Type.create(engine, { features: { many: true } });
      expect(over._isOverTextureLimit).toBe(true);
      // The renderers skip it before looking up its shader program.
      expect(isSkipDrawing(over, {} as Primitive)).toBe(true);
      expect(error).toHaveBeenCalledTimes(1);
      expect(error.mock.calls[0][0]).toBe(
        `Material type '${Type.name}': the enabled features (many) read 3 textures in the pixel stage, but this device allows 2 for a material. The material will not be drawn; enable fewer features. Textures: bothTexture, pixelTexture, extraTexture.`
      );
      // Reported once per engine and variant; every material of the variant is marked.
      expect(Type.create(engine, { features: { many: true } })._isOverTextureLimit).toBe(true);
      expect(error).toHaveBeenCalledTimes(1);

      // WebGPU binds every texture to the fragment stage, whatever its declared stage.
      Object.defineProperty(engine, 'renderBackend', { get: () => RenderBackend.WebGPU, configurable: true });
      limits.pixel = 4;
      expect(Type.create(engine, { additionalName: 'webgpuLimit' })._isOverTextureLimit).toBe(false);
      limits.pixel = 3;
      expect(Type.create(engine, { additionalName: 'webgpuLimit' })._isOverTextureLimit).toBe(true);
      expect(error.mock.calls[1][0]).toMatch(/read 4 textures in the pixel stage, but this device allows 3 /);

      // A lost WebGL2 context has no limits: a material created then is not marked for good.
      Object.defineProperty(engine, 'cgApiResourceRepository', {
        get: () => ({ getMaxMaterialTexturesPerShaderStage: () => undefined }),
        configurable: true,
      });
      expect(Type.create(engine, { additionalName: 'contextLost' })._isOverTextureLimit).toBe(false);
    } finally {
      Reflect.deleteProperty(engine, 'renderBackend');
      Reflect.deleteProperty(engine, 'cgApiResourceRepository');
      error.mockRestore();
    }
    // Without a graphics API (RenderBackend.None) nothing is checked.
    expect(Type.create(engine, { features: { many: true } })._isOverTextureLimit).toBe(false);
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

  test('rejects a value parameter whose getter the shaders already define', () => {
    const define = (params: Parameters<typeof defineMaterialType>[0]['params']) =>
      defineMaterialType({ name: 'Clash', shaders, features: {}, params });
    // A component member, a global property and a function of the shader sources
    for (const name of ['lightDirection', 'time', 'radiance']) {
      expect(() => define({ [name]: param.vec3([0, 0, 1]) })).toThrow(
        `Material type 'Clash': the parameter '${name}' needs another name, because Rhodonite's shaders already define its getter 'get_${name}'.`
      );
    }
    // The getter of a name with a '.' has a '_' instead.
    expect(() => define({ 'radiance.sheen': param.vec3([0, 0, 1]) })).toThrow("its getter 'get_radiance_sheen'");
    // Textures have no getter, and names are compared as a whole.
    expect(() => define({ lightDirection: param.texture2d('white') })).not.toThrow();
    expect(() => define({ toonLightDirection: param.vec3([0, 0, 1]), toString: param.f32(0) })).not.toThrow();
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

  test('takes Rhodonite vectors, colors and matrices for vector and matrix parameters', () => {
    const Type = defineMaterialType({
      name: `SchemaTest${typeCounter++}`,
      shaders,
      features: {},
      params: {
        offset: param.vec2([0, 0]),
        color: param.vec3([0, 0, 0]),
        factor: param.vec4([0, 0, 0, 0]),
        matrix: param.mat4([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
      },
    });
    const material = Type.create(engine);
    // The math classes declare `_v` as any typed array: these assignments are also the type check.
    material.params.offset = Vector2.fromCopy2(0.5, 0.25);
    material.params.color = ColorRgb.fromCopy3(0.1, 0.2, 0.3);
    material.params.factor = Vector4.fromCopy4(1, 2, 3, 4);
    expect(Array.from(getParam(material, Type.p.factor)!._v)).toEqual([1, 2, 3, 4]);
    material.params.factor = MutableVector4.fromCopy4(5, 6, 7, 8);
    expect(Array.from(getParam(material, Type.p.factor)!._v)).toEqual([5, 6, 7, 8]);
    material.params.factor = ColorRgba.fromCopy4(0.25, 0.5, 0.75, 1);
    material.params.matrix = Matrix44.fromCopy16RowMajor(1, 0, 0, 5, 0, 1, 0, 6, 0, 0, 1, 7, 0, 0, 0, 1);

    expect(Array.from(getParam(material, Type.p.offset)!._v)).toEqual([0.5, 0.25]);
    expect(Array.from(getParam(material, Type.p.color)!._v)).toEqual([0.1, 0.2, 0.3].map(Math.fround));
    expect(Array.from(getParam(material, Type.p.factor)!._v)).toEqual([0.25, 0.5, 0.75, 1]);
    expect(Array.from(getParam(material, Type.p.matrix)!._v)).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1]);
    expect(() => {
      material.params.factor = Vector3.fromCopy3(1, 2, 3);
    }).toThrow(/4 numbers/);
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
    expect(Array.from(material._getParameterValue('baseColorFactor')._v)).toEqual([0.25, 0.5, 0.75, 1]);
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

describe('texture color spaces', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  let colorSpaceTypeCounter = 0;
  function defineColorSpaceType() {
    return defineMaterialType({
      name: `ColorSpaceTest${colorSpaceTypeCounter++}`,
      shaders,
      features: {},
      params: {
        colorTexture: param.texture2d('white', { colorSpace: 'srgb' }),
        dataTexture: param.texture2d('white', { colorSpace: 'linear' }),
        alphaTexture: param.texture2d('white'),
      },
    });
  }

  function textureIn(colorSpace: 'srgb' | 'linear' | undefined, name: string) {
    const texture = new Texture(engine);
    texture.name = name;
    texture.colorSpace = colorSpace;
    return texture;
  }

  test('carries the declared color space into the shader semantics', () => {
    const material = defineColorSpaceType().create(engine);
    expect(infoOf(material, 'colorTexture')!.colorSpace).toBe('srgb');
    expect(infoOf(material, 'dataTexture')!.colorSpace).toBe('linear');
    expect(infoOf(material, 'alphaTexture')!.colorSpace).toBeUndefined();
  });

  test('warns once per texture and parameter when the color spaces differ', () => {
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => undefined);
    const Type = defineColorSpaceType();
    const first = Type.create(engine);
    const second = Type.create(engine);
    const normalMap = textureIn('srgb', 'normalMap');

    first.params.dataTexture = normalMap;
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toBe(
      `Material '${first.materialTypeName}': the texture 'normalMap' bound to 'dataTexture' has the color space 'srgb', but the parameter expects 'linear', so it renders with wrong colors or values.`
    );
    // The binding is made anyway.
    expect(getParam(first, Type.p.dataTexture)!.texture).toBe(normalMap);

    // The same texture and parameter on another material: not reported again.
    second.params.dataTexture = normalMap;
    expect(warn).toHaveBeenCalledTimes(1);

    // The same texture on another parameter that expects the other color space: reported.
    first.params.colorTexture = textureIn('linear', 'albedo');
    expect(warn).toHaveBeenCalledTimes(2);
  });

  test('does not warn when the color spaces match or one of them is unknown', () => {
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => undefined);
    const material = defineColorSpaceType().create(engine);

    material.params.colorTexture = textureIn('srgb', 'albedo');
    material.params.dataTexture = textureIn('linear', 'normal');
    material.params.colorTexture = textureIn(undefined, 'unknown');
    material.params.alphaTexture = textureIn('srgb', 'alpha');
    material.params.alphaTexture = textureIn('linear', 'alpha2');

    expect(warn).not.toHaveBeenCalled();
  });

  test('warns when a texture is bound again after its color space was set', () => {
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => undefined);
    const material = defineColorSpaceType().create(engine);
    const texture = textureIn(undefined, 'late');

    material.params.dataTexture = texture;
    expect(warn).not.toHaveBeenCalled();
    texture.colorSpace = 'srgb';
    material.params.dataTexture = texture;
    expect(warn).toHaveBeenCalledTimes(1);
  });

  test('does not log the data of an embedded image named after its data URI', () => {
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => undefined);
    const material = defineColorSpaceType().create(engine);

    material.params.dataTexture = textureIn('srgb', `data:image/ktx2;base64,${'A'.repeat(1000)}`);
    expect(warn.mock.calls[0][0]).toContain(`the texture 'data:image/ktx2;base64,...' bound to 'dataTexture'`);
    expect(warn.mock.calls[0][0]).not.toContain('AAAA');
    expect(_textureNameForLog('data:image/png')).toBe('data:image/png,...');
    expect(_textureNameForLog('albedo.png')).toBe('albedo.png');
  });
});

describe('sRGB texture formats', () => {
  let srgbFormatTypeCounter = 0;
  function defineSrgbFormatType() {
    return defineMaterialType({
      name: `SrgbFormatTest${srgbFormatTypeCounter++}`,
      shaders,
      features: {},
      params: {
        colorTexture: param.texture2d('white', { colorSpace: 'srgb' }),
        dataTexture: param.texture2d('white', { colorSpace: 'linear' }),
        alphaTexture: param.texture2d('white'),
      },
    });
  }

  /** A texture that is uploaded (stored in an sRGB format or not), or not uploaded yet. */
  function uploadedTexture(isSrgbFormat: boolean | undefined) {
    const texture = new Texture(engine);
    if (isSrgbFormat != null) {
      texture._textureResourceUid = 1000;
      texture._setIsSrgbFormat(isSrgbFormat);
    }
    return texture;
  }

  const flagOf = (material: Material, name: string) => material._getParameterValue(`${name}IsSrgbFormat`)._v[0];

  test('adds a hidden uniform flag per sRGB texture parameter', () => {
    const material = defineSrgbFormatType().create(engine);

    const flag = infoOf(material, 'colorTextureIsSrgbFormat')!;
    expect(flag.isHiddenInEditor).toBe(true);
    expect(flag.needUniformInDataTextureMode).toBe(true);
    expect(infoOf(material, 'dataTextureIsSrgbFormat')).toBeUndefined();
    expect(infoOf(material, 'alphaTextureIsSrgbFormat')).toBeUndefined();
    expect(flagOf(material, 'colorTexture')).toBe(0);
  });

  test('sets the flag from the format of the bound texture', () => {
    const material = defineSrgbFormatType().create(engine);

    material.params.colorTexture = uploadedTexture(true);
    expect(flagOf(material, 'colorTexture')).toBe(1);
    material.params.colorTexture = uploadedTexture(false);
    expect(flagOf(material, 'colorTexture')).toBe(0);
  });

  test('sets the flag once a texture bound before its upload is uploaded', () => {
    const material = defineSrgbFormatType().create(engine);
    const texture = uploadedTexture(undefined);

    material.params.colorTexture = texture;
    expect(flagOf(material, 'colorTexture')).toBe(0);
    texture._textureResourceUid = 1001;
    texture._setIsSrgbFormat(true);
    expect(flagOf(material, 'colorTexture')).toBe(1);
  });

  test('ignores the upload of a texture that is no longer bound', () => {
    const material = defineSrgbFormatType().create(engine);
    const texture = uploadedTexture(undefined);

    material.params.colorTexture = texture;
    material.params.colorTexture = uploadedTexture(false);
    texture._textureResourceUid = 1002;
    texture._setIsSrgbFormat(true);
    expect(flagOf(material, 'colorTexture')).toBe(0);
  });

  test('sets the flag again when the bound texture is uploaded again in another format', () => {
    const material = defineSrgbFormatType().create(engine);
    const texture = uploadedTexture(false);

    material.params.colorTexture = texture;
    expect(flagOf(material, 'colorTexture')).toBe(0);
    texture._setIsSrgbFormat(true);
    expect(flagOf(material, 'colorTexture')).toBe(1);
    // Binding the same texture again changes nothing, and the flag still follows its uploads.
    material.params.colorTexture = texture;
    texture._setIsSrgbFormat(false);
    expect(flagOf(material, 'colorTexture')).toBe(0);
  });

  test('invalidates the WebGPU bindings when the bound texture is uploaded again', () => {
    const material = defineSrgbFormatType().create(engine);
    const texture = uploadedTexture(false);
    material.params.colorTexture = texture;
    const bindingStateVersion = engine.materialRepository.bindingStateVersion;
    const textureStateVersion = material.textureStateVersion;

    texture._setIsSrgbFormat(true);
    expect(engine.materialRepository.bindingStateVersion).toBeGreaterThan(bindingStateVersion);
    expect(material.textureStateVersion).toBeGreaterThan(textureStateVersion);
  });

  test('stops following a texture once another one is bound', () => {
    const material = defineSrgbFormatType().create(engine);
    const texture = uploadedTexture(false);
    const removeSpy = vi.spyOn(texture, '_removeSrgbFormatListener');

    material.params.colorTexture = texture;
    material.params.colorTexture = uploadedTexture(false);
    expect(removeSpy).toHaveBeenCalledTimes(1);
    texture._setIsSrgbFormat(true);
    expect(flagOf(material, 'colorTexture')).toBe(0);
  });

  test('rejects a parameter with the name of a flag', () => {
    const Type = defineMaterialType({
      name: `SrgbFormatTest${srgbFormatTypeCounter++}`,
      shaders,
      features: {},
      params: {
        colorTexture: param.texture2d('white', { colorSpace: 'srgb' }),
        colorTextureIsSrgbFormat: param.f32(0),
      },
    });
    expect(() => Type.create(engine)).toThrow(
      `Material type '${Type.name}': the parameter 'colorTextureIsSrgbFormat' is reserved for 'colorTexture'.`
    );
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
  test('declares the glTF color space of its textures', () => {
    const params = PbrUber.schema.params as Record<string, { colorSpace?: string }>;
    const colorSpaces = Object.fromEntries(
      Object.entries(params)
        .filter(([, def]) => 'colorSpace' in def)
        .map(([name, def]) => [name, def.colorSpace])
    );
    // The glTF color textures are sRGB encoded; the other textures hold linear data. The specular, sheen roughness
    // and diffuse transmission textures are read from the alpha channel only, which is linear in both, so they often
    // share an sRGB texture with a color texture and declare none.
    expect(colorSpaces).toEqual({
      baseColorTexture: 'srgb',
      emissiveTexture: 'srgb',
      sheenColorTexture: 'srgb',
      specularColorTexture: 'srgb',
      diffuseTransmissionColorTexture: 'srgb',
      metallicRoughnessTexture: 'linear',
      normalTexture: 'linear',
      occlusionTexture: 'linear',
      clearcoatTexture: 'linear',
      clearcoatRoughnessTexture: 'linear',
      clearcoatNormalTexture: 'linear',
      transmissionTexture: 'linear',
      thicknessTexture: 'linear',
      iridescenceTexture: 'linear',
      iridescenceThicknessTexture: 'linear',
      anisotropyTexture: 'linear',
    });
  });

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
    expect(material._getParameterValue('zFarInner')._v[0]).toBe(10000);

    const viewProjectionMatrix = Matrix44.fromCopy16RowMajor(1, 0, 0, 2, 0, 1, 0, 3, 0, 0, 1, 4, 0, 0, 0, 1);
    content.encodedDepthRenderPass = {
      cameraComponent: { zNearInner: 0.5, zFarInner: 50, viewProjectionMatrix },
    } as unknown as ShadowMapDecodeClassicMaterialContent['encodedDepthRenderPass'];
    draw();
    expect(material._getParameterValue('zNearInner')._v[0]).toBe(0.5);
    expect(material._getParameterValue('zFarInner')._v[0]).toBe(50);
    expect(Array.from(material._getParameterValue('lightViewProjectionMatrix')._v)).toEqual(
      Array.from(viewProjectionMatrix._v)
    );
  });

  test('bind initial textures with the sampler of the parameter', () => {
    const Type = defineMaterialType({
      name: `SchemaInitialTextureTest${typeCounter++}`,
      shaders: () => ({ webgl: shaders().webgl, webgpu: { vertex: undefined, pixel: undefined } }),
      features: {},
      params: {
        plainTexture: param.texture2d('zero'),
        clampedTexture: param.texture2d('white', { sampler: 'clamp' }),
      },
    });
    const material: Material = Type.create(engine);
    expect(material._getTextureBinding('plainTexture')![1]).toBe(engine.dummyTextures.dummyZeroTexture);
    const clampSampler = material._getTextureBinding('clampedTexture')![2];
    expect(clampSampler).toBeInstanceOf(Sampler);

    const texture = new Texture(engine);
    bindInitialTexture(material, 'plainTexture', texture);
    bindInitialTexture(material, 'clampedTexture', texture);
    // No sampler is added (WebGL2 then samples with the texture's own settings), and the alpha mode stays.
    expect(material._getTextureBinding('plainTexture')!.slice(1)).toEqual([texture, undefined]);
    expect(material._getTextureBinding('clampedTexture')!.slice(1)).toEqual([texture, clampSampler]);

    const sampler = new Sampler(engine, {
      minFilter: TextureParameter.Nearest,
      magFilter: TextureParameter.Nearest,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
    });
    bindInitialTexture(material, 'plainTexture', texture, sampler);
    expect(material._getTextureBinding('plainTexture')![2]).toBe(sampler);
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
    expect(Array.from(world._getParameterValue('cameraUp')._v)).toEqual([0, 0, 1]);
    expect(world._getParameterValue('aspect')._v[0]).toBe(1);

    const screen = Type.create(engine, { features: { screen: true } });
    draw(screen);
    expect(screen._getParameterValue('aspect')._v[0]).toBe(2);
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

  test('takes plain values, Scalars and math objects for the parameters', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    // Parameters the engine owns, which the typed API leaves out.
    expect(setParamByName(material, 'engineValue', 3).isOk()).toBe(true);
    expect(material._getParameterValue('engineValue')._v[0]).toBe(3);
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
    expect(material._getTextureBinding('baseColorTexture')![1]).toBe(texture);
    expect(material.alphaMode).toBe(AlphaMode.Opaque);
    const sampler = new Sampler(engine, {
      magFilter: TextureParameter.Nearest,
      minFilter: TextureParameter.Nearest,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
    });
    expect(setParamByName(material, 'baseColorTexture', { texture, sampler }).isOk()).toBe(true);
    expect(material._getTextureBinding('baseColorTexture')![2]).toBe(sampler);
  });

  test('sets the parameters of a material without a schema by name', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    material._materialType = undefined;
    expect(setParamByName(material, 'roughness', 0.75).isOk()).toBe(true);
    expect(material._getParameterValue('roughness')._v[0]).toBe(0.75);
    const result = setParamByName(material, 'nonexistent', 1);
    expect(result.isErr() && result.getRnError().error.kind).toBe('UnknownParam');
  });

  test('sets a parameter the material has but its schema does not declare by name', () => {
    const Type = defineTestType();
    const material = Type.create(engine);
    // As for a uniform reflected from a shader chunk (e.g. currentPrimitiveIdx).
    material._materialType = { ...material._materialType!, schema: { ...Type.schema, params: {} } };
    expect(setParamByName(material, 'roughness', 0.75).isOk()).toBe(true);
    expect(material._getParameterValue('roughness')._v[0]).toBe(0.75);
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

describe('textureInfo', () => {
  /** A material type with textures that declare their glTF textureInfo. */
  function defineTextureInfoType() {
    return defineMaterialType({
      name: `TextureInfoTest${typeCounter++}`,
      shaders,
      features: {
        detail: { define: 'RN_USE_DETAIL', default: false },
        extra: { define: 'RN_USE_EXTRA', default: false },
      },
      params: {
        baseColorTexture: param.texture2d('white', {
          textureInfo: true,
          gltf: '/pbrMetallicRoughness/baseColorTexture',
        }),
        detailTexture: param.texture2d('white', { when: 'detail', textureInfo: true }),
        normalTexture: param.texture2d('black', {
          when: 'detail',
          textureInfo: { when: 'always' },
          gltf: { pointer: '/normalTexture', export: false },
        }),
        thicknessTexture: param.texture2d('white', { when: 'detail', textureInfo: { when: ['detail', 'extra'] } }),
        plainTexture: param.texture2d('white'),
      },
    });
  }

  test('declares the texture coordinate set and the KHR_texture_transform values after the texture', () => {
    const Type = defineTextureInfoType();
    expect(Object.keys(Type.schema.params).slice(0, 5)).toEqual([
      'baseColorTexture',
      'baseColorTexcoordIndex',
      'baseColorTextureTransformScale',
      'baseColorTextureTransformOffset',
      'baseColorTextureTransformRotation',
    ]);
    const params = Type.schema.params as Record<string, Record<string, unknown>>;
    expect(params.baseColorTexcoordIndex).toEqual({
      kind: 'i32',
      initial: 0,
      min: 0,
      max: 7,
      step: 1,
      webgpu: { kind: 'u32' },
      gltf: '/pbrMetallicRoughness/baseColorTexture/texCoord',
    });
    expect(params.baseColorTextureTransformScale).toEqual({
      kind: 'vec2',
      initial: [1, 1],
      min: 0,
      max: 10,
      step: 0.001,
      gltf: {
        pointer: '/pbrMetallicRoughness/baseColorTexture/extensions/KHR_texture_transform/scale',
        default: [1, 1],
      },
    });
    // The members follow the texture's feature unless textureInfo gives others; the glTF flags carry over.
    expect(params.detailTextureTransformOffset.when).toBe('detail');
    expect(params.detailTextureTransformOffset.gltf).toBeUndefined();
    expect(params.normalTexcoordIndex.when).toBeUndefined();
    expect(params.normalTexcoordIndex.gltf).toEqual({ pointer: '/normalTexture/texCoord', export: false });
    expect(params.thicknessTextureTransformRotation.when).toEqual(['detail', 'extra']);
    expect(params.plainTextureTransformScale).toBeUndefined();

    const bindings = getGltfMaterialBindings(Type.schema);
    expect(bindings.byParam('baseColorTextureTransformOffset')?.textureInfoPointer).toBe(
      '/pbrMetallicRoughness/baseColorTexture'
    );

    // Only the declared parameters have handles; the members are set through the texture.
    expect(Type.p.baseColorTexture.textureInfo).toBe(true);
    // A handle's index is its position in the schema, members included.
    expect(Type.p.detailTexture.index).toBe(Object.keys(Type.schema.params).indexOf('detailTexture'));
    expect(Type.p.detailTexture.index).toBe(5);
    expect((Type.p as Record<string, unknown>).baseColorTextureTransformScale).toBeUndefined();
    const material = Type.create(engine);
    expect(infoOf(material, 'normalTexcoordIndex')).toBeDefined();
    expect(infoOf(material, 'normalTexture')).toBeUndefined();
  });

  test('can be declared again from the schema of a material type', () => {
    const Type = defineTextureInfoType();
    const Copy = defineMaterialType({
      name: `TextureInfoCopy${typeCounter++}`,
      shaders,
      features: Type.schema.features,
      params: Type.schema.params,
    });
    expect(Object.keys(Copy.schema.params)).toEqual(Object.keys(Type.schema.params));
    expect(Copy.p.baseColorTexture.textureInfo).toBe(true);

    // A spread of the schema's parameters, with a parameter added: the members are added again, not declared twice.
    const Extended = defineMaterialType({
      name: `TextureInfoExtended${typeCounter++}`,
      shaders,
      features: Type.schema.features,
      params: { ...Type.schema.params, extraFactor: param.f32(1) },
    });
    expect(Object.keys(Extended.schema.params)).toEqual([...Object.keys(Type.schema.params), 'extraFactor']);
    expect((Extended.p as Record<string, unknown>).baseColorTextureTransformScale).toBeUndefined();
    expect(Extended.p.baseColorTexture.index).toBe(Type.p.baseColorTexture.index);

    // A parameter of the application with a member's name is still declared twice.
    expect(() =>
      defineMaterialType({
        name: `TextureInfoConflict${typeCounter++}`,
        shaders,
        features: Type.schema.features,
        params: { ...Type.schema.params, baseColorTextureTransformScale: param.vec2([1, 1]) },
      })
    ).toThrow(/'baseColorTextureTransformScale' is declared twice/);
  });

  test('rejects textureInfo on a parameter that cannot have one, and member names declared twice', () => {
    const declare = (params: Record<string, ReturnType<typeof param.texture2d> | ReturnType<typeof param.f32>>) => () =>
      defineMaterialType({ name: `TextureInfoInvalid${typeCounter++}`, shaders, features: {}, params });
    expect(declare({ baseColorMap: param.texture2d('white', { textureInfo: true }) })).toThrow(/ends with 'Texture'/);
    expect(declare({ envTexture: param.texture2d('white', { textureInfo: true, owner: 'engine' }) })).toThrow(
      /material owns/
    );
    expect(
      declare({
        baseColorTexture: param.texture2d('white', { textureInfo: true }),
        baseColorTexcoordIndex: param.f32(0),
      })
    ).toThrow(/'baseColorTexcoordIndex' is declared twice/);

    // The parameters must exist whenever the texture does.
    const declareWithFeatures = (
      textureWhen: string | undefined,
      textureInfo: { readonly when: string | readonly string[] }
    ) =>
      defineMaterialType({
        name: `TextureInfoWhen${typeCounter++}`,
        shaders,
        features: { a: { default: false }, b: { default: false } },
        params: {
          baseColorTexture: param.texture2d('white', {
            ...(textureWhen != null ? { when: textureWhen } : {}),
            textureInfo,
          }),
        },
      });
    expect(() => declareWithFeatures(undefined, { when: 'a' })).toThrow(/must include the texture's features/);
    expect(() => declareWithFeatures('a', { when: 'b' })).toThrow(/must include the texture's features/);
    expect(() => declareWithFeatures('a', { when: ['a', 'b'] })).not.toThrow();
    expect(() => declareWithFeatures('a', { when: 'always' })).not.toThrow();
  });

  test('takes a texture or the fields to change, and keeps the omitted ones', () => {
    const Type = defineTextureInfoType();
    const material = Type.create(engine);
    const texture = new Texture(engine);
    const sampler = new Sampler(engine, {
      magFilter: TextureParameter.Nearest,
      minFilter: TextureParameter.Nearest,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
    });

    material.params.baseColorTexture = { texCoord: 1, offset: [0.5, 0.25], scale: [2, 2], rotation: 0.5 };
    material.params.baseColorTexture = texture;
    let view = getParam(material, Type.p.baseColorTexture)!;
    expect(view.texture).toBe(texture);
    expect(view.sampler).toBeDefined();
    expect(view.sampler).not.toBe(sampler);
    expect(view.texCoord).toBe(1);
    expect(Array.from(view.offset._v)).toEqual([0.5, 0.25]);
    expect(Array.from(view.scale._v)).toEqual([2, 2]);
    expect(view.rotation).toBeCloseTo(0.5);

    // A sampler alone rebinds the current texture.
    material.params.baseColorTexture = { sampler };
    view = getParam(material, Type.p.baseColorTexture)!;
    expect(view.texture).toBe(texture);
    expect(view.sampler).toBe(sampler);

    // The member parameters are still set and read by name.
    expect(setParamByName(material, 'baseColorTextureTransformScale', [3, 4]).isOk()).toBe(true);
    expect(Array.from((getParamByName(material, 'baseColorTextureTransformScale') as { _v: Float32Array })._v)).toEqual(
      [3, 4]
    );
  });

  test('validates every field before writing any of them', () => {
    const Type = defineTextureInfoType();
    const material = Type.create(engine);
    const before = getParam(material, Type.p.baseColorTexture)!.texture;
    const texture = new Texture(engine);
    const version = material.stateVersion;
    expect(() => setParam(material, Type.p.baseColorTexture, { texture, texCoord: 1.5 })).toThrow(TypeError);
    expect(() => setParam(material, Type.p.baseColorTexture, { offset: [1] as never })).toThrow(TypeError);
    expect(() => setParam(material, Type.p.baseColorTexture, { texture: {} as never })).toThrow(TypeError);
    expect(() => setParam(material, Type.p.baseColorTexture, { uv: 1 } as never)).toThrow(/no field 'uv'/);
    expect(() => setParam(material, Type.p.baseColorTexture, 1 as never)).toThrow(TypeError);
    // An empty patch, such as a spread view (no own properties), is rejected instead of doing nothing.
    expect(() => setParam(material, Type.p.baseColorTexture, {})).toThrow(/no field to change/);
    expect(() =>
      setParam(material, Type.p.baseColorTexture, { ...getParam(material, Type.p.baseColorTexture)! })
    ).toThrow(/no field to change/);
    const view = getParam(material, Type.p.baseColorTexture)!;
    expect(view.texture).toBe(before);
    expect(view.texCoord).toBe(0);
    expect(Array.from(view.offset._v)).toEqual([0, 0]);
    expect(material.stateVersion).toBe(version);

    const result = setParamByName(material, 'baseColorTexture', { rotation: 'a' });
    expect(result.isErr() && result.getRnError().error.kind).toBe('TypeMismatch');
    expect(setParamByName(material, 'detailTexture', { rotation: 1 }).isErr()).toBe(true);
  });

  test('reads a live view that writes its fields and copies to another material', () => {
    const Type = defineTextureInfoType();
    const material = Type.create(engine);
    const other = Type.create(engine);
    const texture = new Texture(engine);
    const view = getParamByName(material, 'baseColorTexture') as ReturnType<typeof getParam<'texture2d'>> &
      Record<string, unknown>;
    expect(view).toBe(view);
    material.params.baseColorTexture = { texture, offset: [0.25, 0.5] };
    expect(view.texture).toBe(texture);
    expect(Array.from((view.offset as { _v: Float32Array })._v)).toEqual([0.25, 0.5]);

    const live = getParam(material, Type.p.baseColorTexture)!;
    live.rotation = 1;
    live.scale = [2, 3];
    live.texCoord = 2;
    expect(getParamByName(material, 'baseColorTextureTransformRotation')).toBeCloseTo(1);
    expect(Object.keys(live)).toEqual([]);

    other.params.baseColorTexture = material.params.baseColorTexture;
    const copy = getParam(other, Type.p.baseColorTexture)!;
    expect(copy.texture).toBe(texture);
    expect(copy.sampler).toBe(live.sampler);
    expect(copy.texCoord).toBe(2);
    expect(Array.from(copy.scale._v)).toEqual([2, 3]);
    expect(Array.from(copy.offset._v)).toEqual([0.25, 0.5]);
    expect(getParam(Type.create(engine), Type.p.detailTexture)).toBeUndefined();
  });

  test('is typed by what it takes', () => {
    const Type = defineTextureInfoType();
    const material = Type.create(engine, { features: { detail: true } });
    expectTypeOf(material.params.baseColorTexture).toEqualTypeOf<TextureInfoValue>();
    expectTypeOf(material.params.plainTexture).toEqualTypeOf<TextureBinding>();
    expectTypeOf(getParam(material, Type.p.baseColorTexture)).toEqualTypeOf<TextureInfoView | undefined>();
    expect(() => {
      // @ts-expect-error The members are set through the texture.
      material.params.baseColorTextureTransformScale = [1, 1];
    }).toThrow(TypeError);
  });

  test('declares a PbrUber extension texture and its textureInfo only with its texture feature', () => {
    // The PbrUber declaration with shaders that unit tests can load.
    const Type = defineMaterialType({ ...PbrUber.schema, name: `SchemaTest${typeCounter++}`, shaders });
    const textured = Type.create(engine, { features: { clearcoat: true } });
    const untextured = Type.create(engine, {
      features: { clearcoat: true, clearcoatTexture: false, clearcoatRoughnessTexture: false },
    });
    for (const name of ['clearcoatTexture', 'clearcoatTexcoordIndex', 'clearcoatTextureTransformScale']) {
      expect(textured._allFieldsInfo.has(name)).toBe(true);
      expect(untextured._allFieldsInfo.has(name)).toBe(false);
    }
    expect(untextured._allFieldsInfo.has('clearcoatNormalTexture')).toBe(true);
    expect(untextured._allFieldsInfo.has('clearcoatFactor')).toBe(true);
    expect(untextured.getShaderDefines().has('RN_USE_CLEARCOAT_TEXTURE')).toBe(false);
    expect(untextured.getShaderDefines().has('RN_USE_CLEARCOAT_NORMAL_TEXTURE')).toBe(true);
    expectTypeOf(untextured.params).not.toHaveProperty('clearcoatTexture');
    expectTypeOf(untextured.params.clearcoatNormalTexture).toEqualTypeOf<TextureInfoValue>();
  });

  test('declares the textureInfo of the PbrUber and MToon1 textures', () => {
    const pbr = PbrUber.schema.params as Record<string, { kind: string; when?: unknown; webgpu?: unknown }>;
    expect(pbr.baseColorTexcoordIndex.webgpu).toEqual({ kind: 'u32' });
    expect(pbr.normalTextureTransformScale.when).toBeUndefined();
    expect(pbr.thicknessTexcoordIndex.when).toBe('thicknessTexture');
    expect(pbr.sheenColorTextureTransformOffset.when).toBe('sheenColorTexture');
    expect(PbrUber.p.baseColorTexture.textureInfo).toBe(true);
    expect(MToon1.p.normalTexture.textureInfo).toBe(true);
    expect((MToon1.p as Record<string, { textureInfo?: true }>).shadingShiftTexture.textureInfo).toBeUndefined();
  });
});

describe('sampler assignment', () => {
  const samplerWith = (wrap: typeof TextureParameter.Repeat) =>
    new Sampler(engine, {
      minFilter: TextureParameter.Linear,
      magFilter: TextureParameter.Linear,
      wrapS: wrap,
      wrapT: wrap,
    });

  test('shares a sampler binding between textures bound with identical samplers', () => {
    const material = defineTestType().create(engine, { features: { detail: true } });
    const texture = new Texture(engine);
    const repeat = samplerWith(TextureParameter.Repeat);
    material.params.baseColorTexture = { texture, sampler: repeat };
    // Another sampler object with the same descriptor.
    material.params.detailTexture = { texture, sampler: samplerWith(TextureParameter.Repeat) };
    material.params.detailMask = { texture, sampler: samplerWith(TextureParameter.ClampToEdge) };

    const assignment = material._getSamplerAssignment();
    expect([...assignment.bindings.keys()]).toEqual(['baseColorTexture', 'detailTexture', 'detailMask']);
    expect(assignment.bindings.get('detailTexture')).toBe(assignment.bindings.get('baseColorTexture'));
    expect(assignment.bindings.get('detailMask')).not.toBe(assignment.bindings.get('baseColorTexture'));
    expect(assignment.count).toBe(2);
    // Cached until a binding changes.
    expect(material._getSamplerAssignment()).toBe(assignment);

    // Binding an identical sampler to the third texture changes the assignment, and so the WebGPU shader program.
    material.params.detailMask = { texture, sampler: repeat };
    const shared = material._getSamplerAssignment();
    expect(shared.count).toBe(1);
    expect(shared.key).not.toBe(assignment.key);
  });
});
