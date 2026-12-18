import mToon1SingleShaderFragment_ from '../../../webgl/shaderity_shaders/MToon1SingleShader/MToon1SingleShader.frag.glsl';
import mToon1SingleShaderVertex_ from '../../../webgl/shaderity_shaders/MToon1SingleShader/MToon1SingleShader.vert.glsl';
import mToon1SingleShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/MToon1SingleShader/MToon1SingleShader.frag.wgsl';
import mToon1SingleShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/MToon1SingleShader/MToon1SingleShader.vert.wgsl';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import {
  gltfAlphaCutoff,
  gltfTextureInfo,
  iblEnvironmentTextureParams,
  transformOffsetRange,
  transformRotationRange,
  transformScaleRange,
  unitRange,
} from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const mToon1SingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? mToon1SingleShaderFragment_ : undefined;
const mToon1SingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? mToon1SingleShaderVertex_ : undefined;
const mToon1SingleShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? mToon1SingleShaderFragmentWebGpu_ : undefined;
const mToon1SingleShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? mToon1SingleShaderVertexWebGpu_ : undefined;

/** WebGL2 reads the texture coordinate sets from int uniforms, WebGPU from floats. */
const texcoordIndex = { min: 0, max: 7, step: 1, webgpu: { kind: 'f32' } } as const;

/** The path of a VRMC_materials_mtoon property, relative to the material. */
const MTOON = '/extensions/VRMC_materials_mtoon';
/**
 * The binding of a VRMC_materials_mtoon property. The importer sets the properties a material has; Rhodonite does not
 * export VRM, so the exporter skips them.
 */
const mtoon = (property: string) => ({ pointer: `${MTOON}/${property}`, export: false }) as const;
/** The bindings of a VRMC_materials_mtoon textureInfo: the texture and its texture coordinate set. */
const mtoonTexture = (property: string) =>
  ({
    texture: mtoon(property),
    texCoord: mtoon(`${property}/texCoord`),
  }) as const;

const baseColorTex = gltfTextureInfo('/pbrMetallicRoughness/baseColorTexture');
const normalTex = gltfTextureInfo('/normalTexture');
const emissiveTex = gltfTextureInfo('/emissiveTexture');
const shadingShiftTex = mtoonTexture('shadingShiftTexture');
const shadeMultiplyTex = mtoonTexture('shadeMultiplyTexture');
const matcapTex = mtoonTexture('matcapTexture');
const rimMultiplyTex = mtoonTexture('rimMultiplyTexture');
const outlineWidthMultiplyTex = mtoonTexture('outlineWidthMultiplyTexture');
const uvAnimationMaskTex = mtoonTexture('uvAnimationMaskTexture');

/**
 * The MToon 1.0 material type (VRMC_materials_mtoon), the toon shading of VRM 1.0 avatars.
 *
 * The parameters stored in glTF declare their bindings: the core glTF properties (base color, normal, emissive) and
 * the VRMC_materials_mtoon properties, which the glTF importer sets. `outlineWidthMode` is a string in glTF, so
 * `createMToon1Material` sets it. WebGL2 and WebGPU bind several textures in different slots.
 *
 * ```ts
 * const material = MToon1.create(engine, { features: { outline: true } });
 * material.params.outlineWidthFactor = 0.002;
 * ```
 */
export const MToon1 = /* @__PURE__ */ defineMaterialType({
  name: 'MToon1',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: mToon1SingleShaderVertex, pixel: mToon1SingleShaderFragment },
    webgpu: { vertex: mToon1SingleShaderVertexWebGpu, pixel: mToon1SingleShaderFragmentWebGpu },
  }),
  defines: ['RN_USE_PBR'],
  features: {
    lighting: { define: ['RN_USE_LIGHTING', 'RN_IS_LIGHTING'], default: true },
    skinning: { define: 'RN_IS_SKINNING', default: false },
    morphing: { define: 'RN_IS_MORPHING', default: false },
    // The outline pass: the back faces pushed out along the normals.
    outline: { define: ['RN_USE_OUTLINE', 'RN_MTOON_IS_OUTLINE'], default: false },
    normalTexture: { define: 'RN_USE_NORMAL_TEXTURE', default: false },
    // Alpha mode MASK: the pixels below alphaCutoff are discarded.
    alphaTest: { define: 'RN_ALPHATEST_ON', default: false },
  },
  flags: { lighting: 'lighting', skinning: 'skinning', morphing: 'morphing' },
  params: {
    // Outline (vertex shader)
    outlineWidthMode: param.i32(0, { stage: 'vertex', min: 0, max: 2, step: 1 }),
    outlineWidthFactor: param.f32(0.0008, {
      stage: 'vertex',
      min: 0,
      max: 0.1,
      step: 0.0001,
      gltf: mtoon('outlineWidthFactor'),
    }),
    outlineWidthMultiplyTexture: param.texture2d('white', {
      stage: 'vertex',
      slot: 1,
      gltf: outlineWidthMultiplyTex.texture,
    }),

    wireframe: param.vec3([0, 0, 1], unitRange),

    // Base color
    baseColorFactor: param.vec4([1, 1, 1, 1], { ...unitRange, gltf: '/pbrMetallicRoughness/baseColorFactor' }),
    baseColorTexture: param.texture2d('white', { slot: 2, gltf: baseColorTex.texture }),
    baseColorTexcoordIndex: param.i32(0, { ...texcoordIndex, gltf: baseColorTex.texCoord }),
    baseColorTextureTransformScale: param.vec2([1, 1], { ...transformScaleRange, gltf: baseColorTex.scale }),
    baseColorTextureTransformOffset: param.vec2([0, 0], { ...transformOffsetRange, gltf: baseColorTex.offset }),
    baseColorTextureTransformRotation: param.f32(0, { ...transformRotationRange, gltf: baseColorTex.rotation }),

    // Normal
    normalTexture: param.texture2d('black', { slot: 3, gltf: normalTex.texture }),
    normalTextureTransformScale: param.vec2([1, 1], { ...transformScaleRange, gltf: normalTex.scale }),
    normalTextureTransformOffset: param.vec2([0, 0], { ...transformOffsetRange, gltf: normalTex.offset }),
    normalTextureTransformRotation: param.f32(0, { ...transformRotationRange, gltf: normalTex.rotation }),
    normalTexcoordIndex: param.i32(0, { ...texcoordIndex, gltf: normalTex.texCoord }),
    normalScale: param.f32(1, { min: 0, max: 2, step: 0.01, gltf: `${normalTex.texture}/scale` }),

    // Shading
    shadingShiftFactor: param.f32(0, { min: -1, max: 1, step: 0.001, gltf: mtoon('shadingShiftFactor') }),
    shadingShiftTexture: param.texture2d('black', { slot: 4, gltf: shadingShiftTex.texture }),
    shadingShiftTexcoordIndex: param.i32(0, { ...texcoordIndex, gltf: shadingShiftTex.texCoord }),
    shadingShiftTextureScale: param.f32(1, {
      min: 0,
      max: 2,
      step: 0.01,
      gltf: mtoon('shadingShiftTexture/scale'),
    }),
    shadingToonyFactor: param.f32(0.9, { ...unitRange, gltf: mtoon('shadingToonyFactor') }),
    shadeColorFactor: param.vec3([0, 0, 0], { ...unitRange, gltf: mtoon('shadeColorFactor') }),
    shadeMultiplyTexture: param.texture2d('white', { slot: 5, gltf: shadeMultiplyTex.texture }),
    shadeMultiplyTexcoordIndex: param.i32(0, { ...texcoordIndex, gltf: shadeMultiplyTex.texCoord }),

    // Global illumination: the environment of the render pass
    ...iblEnvironmentTextureParams,
    giEqualizationFactor: param.f32(0.9, { ...unitRange, gltf: mtoon('giEqualizationFactor') }),

    // Rim lighting
    matcapTexture: param.texture2d('black', { webgl: { slot: 9 }, webgpu: { slot: 6 }, gltf: matcapTex.texture }),
    matcapFactor: param.vec3([1, 1, 1], { ...unitRange, gltf: mtoon('matcapFactor') }),
    parametricRimColorFactor: param.vec3([0, 0, 0], { ...unitRange, gltf: mtoon('parametricRimColorFactor') }),
    parametricRimFresnelPowerFactor: param.f32(5, {
      min: 0,
      max: 100,
      step: 0.01,
      gltf: mtoon('parametricRimFresnelPowerFactor'),
    }),
    parametricRimLiftFactor: param.f32(0, { ...unitRange, gltf: mtoon('parametricRimLiftFactor') }),
    rimMultiplyTexture: param.texture2d('white', {
      webgl: { slot: 10 },
      webgpu: { slot: 7 },
      gltf: rimMultiplyTex.texture,
    }),
    rimMultiplyTexcoordIndex: param.i32(0, { ...texcoordIndex, gltf: rimMultiplyTex.texCoord }),
    rimLightingMixFactor: param.f32(1, { ...unitRange, gltf: mtoon('rimLightingMixFactor') }),

    // Emission
    emissiveFactor: param.vec3([0, 0, 0], { ...unitRange, gltf: '/emissiveFactor' }),
    emissiveTexture: param.texture2d('white', { webgl: { slot: 11 }, webgpu: { slot: 8 }, gltf: emissiveTex.texture }),
    emissiveTexcoordIndex: param.i32(0, { ...texcoordIndex, gltf: emissiveTex.texCoord }),

    // Outline color
    outlineColorFactor: param.vec3([0, 0, 0], { ...unitRange, gltf: mtoon('outlineColorFactor') }),
    outlineLightingMixFactor: param.f32(1, { ...unitRange, gltf: mtoon('outlineLightingMixFactor') }),

    // UV animation
    uvAnimationMaskTexture: param.texture2d('white', {
      webgl: { slot: 12 },
      webgpu: { slot: 9 },
      gltf: uvAnimationMaskTex.texture,
    }),
    uvAnimationMaskTexcoordIndex: param.i32(0, { ...texcoordIndex, gltf: uvAnimationMaskTex.texCoord }),
    uvAnimationScrollXSpeedFactor: param.f32(0, {
      min: -10,
      max: 10,
      step: 0.001,
      gltf: mtoon('uvAnimationScrollXSpeedFactor'),
    }),
    uvAnimationScrollYSpeedFactor: param.f32(0, {
      min: -10,
      max: 10,
      step: 0.001,
      gltf: mtoon('uvAnimationScrollYSpeedFactor'),
    }),
    uvAnimationRotationSpeedFactor: param.f32(0, {
      min: -10,
      max: 10,
      step: 0.001,
      gltf: mtoon('uvAnimationRotationSpeedFactor'),
    }),

    inverseEnvironment: param.bool(false, { min: 0, max: 1, step: 1 }),
    alphaCutoff: param.f32(0.5, { ...unitRange, gltf: gltfAlphaCutoff }),
    makeOutputSrgb: param.bool(true, { min: 0, max: 1, step: 1 }),
  },
});

/** The MToon 1.0 material type. */
export type MToon1MaterialType = typeof MToon1;
