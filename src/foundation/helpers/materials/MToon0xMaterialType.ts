import mToonSingleShaderFragment_ from '../../../webgl/shaderity_shaders/MToon0xSingleShader/MToon0xSingleShader.frag.glsl';
import mToonSingleShaderVertex_ from '../../../webgl/shaderity_shaders/MToon0xSingleShader/MToon0xSingleShader.vert.glsl';
import mToonSingleShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/MToon0xSingleShader/MToon0xSingleShader.frag.wgsl';
import mToonSingleShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/MToon0xSingleShader/MToon0xSingleShader.vert.wgsl';
import { MToon0xMaterialContent } from '../../materials/contents/MToon0xMaterialContent';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { iblEnvironmentTextureParams, unitRange } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const mToonSingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? mToonSingleShaderFragment_ : undefined;
const mToonSingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? mToonSingleShaderVertex_ : undefined;
const mToonSingleShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? mToonSingleShaderFragmentWebGpu_ : undefined;
const mToonSingleShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? mToonSingleShaderVertexWebGpu_ : undefined;

const uvAnimationSpeed = { min: -10, max: 10, step: 0.001 } as const;

/**
 * The MToon 0.x material type, the toon shading of VRM 0.x avatars.
 *
 * VRM 0.x stores the material as Unity shader properties (`_Color`, `_OutlineWidthMode`, ...), not as glTF material
 * properties, so `createMToon0xMaterial` maps them to the features, the parameters and the render state. Its
 * material content sets the camera's up vector (and the aspect ratio of screen space outlines) before drawing.
 *
 * ```ts
 * const material = MToon0x.create(engine, { features: { outline: true, outlineWidthWorld: true } });
 * material.params.outlineWidth = 0.2;
 * ```
 */
export const MToon0x = /* @__PURE__ */ defineMaterialType({
  name: 'MToon0x',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: mToonSingleShaderVertex, pixel: mToonSingleShaderFragment },
    webgpu: { vertex: mToonSingleShaderVertexWebGpu, pixel: mToonSingleShaderFragmentWebGpu },
  }),
  defines: ['RN_USE_PBR'],
  features: {
    lighting: { define: ['RN_USE_LIGHTING', 'RN_IS_LIGHTING'], default: true },
    skinning: { define: 'RN_IS_SKINNING', default: false },
    morphing: { define: 'RN_IS_MORPHING', default: false },
    tangentAttribute: { define: 'RN_USE_TANGENT_ATTRIBUTE', default: false },
    // The outline pass: the back faces pushed out along the normals. Its width and color modes (`_OutlineWidthMode`,
    // `_OutlineColorMode`) are the features below.
    outline: { define: ['RN_USE_OUTLINE', 'RN_MTOON_IS_OUTLINE'], default: false },
    outlineNone: { define: 'RN_MTOON_OUTLINE_NONE', default: false },
    outlineWidthWorld: { define: 'RN_MTOON_OUTLINE_WIDTH_WORLD', default: false },
    outlineWidthScreen: { define: 'RN_MTOON_OUTLINE_WIDTH_SCREEN', default: false },
    outlineColorFixed: { define: 'RN_MTOON_OUTLINE_COLOR_FIXED', default: false },
    outlineColorMixed: { define: 'RN_MTOON_OUTLINE_COLOR_MIXED', default: false },
    // Whether the material has a normal map (`_BumpMap`) and an outline width texture.
    bumpMap: { define: 'RN_MTOON_HAS_BUMPMAP', default: false },
    outlineWidthTexture: { define: 'RN_MTOON_HAS_OUTLINE_WIDTH_TEXTURE', default: false },
    // `_DebugMode`: shows the normals or the lit / shade rate.
    debugNormal: { define: 'RN_MTOON_DEBUG_NORMAL', default: false },
    debugLitShadeRate: { define: 'RN_MTOON_DEBUG_LITSHADERATE', default: false },
    // `_BlendMode`: cutout (1) and transparent (2, 3).
    alphaTest: { define: 'RN_ALPHATEST_ON', default: false },
    alphaBlend: { define: 'RN_ALPHABLEND_ON', default: false },
  },
  flags: { lighting: 'lighting', skinning: 'skinning', morphing: 'morphing' },
  content: MToon0xMaterialContent,
  params: {
    inverseEnvironment: param.bool(false, { min: 0, max: 1, step: 1 }),
    // Global illumination: the environment of the render pass
    ...iblEnvironmentTextureParams,

    cutoff: param.f32(0.5, unitRange),
    litColor: param.vec4([1, 1, 1, 1], unitRange),
    shadeColor: param.vec3([0.97, 0.81, 0.86], unitRange),
    // Not read by the shaders; kept for the `_BumpScale` property.
    bumpScale: param.f32(1, unitRange),
    receiveShadowRate: param.f32(1, unitRange),
    shadingGradeRate: param.f32(1, unitRange),
    shadeShift: param.f32(0, { min: -1, max: 1, step: 0.001 }),
    shadeToony: param.f32(0.9, unitRange),
    lightColorAttenuation: param.f32(0, unitRange),
    indirectLightIntensity: param.f32(0.1, unitRange),
    rimColor: param.vec3([0, 0, 0], unitRange),
    rimLightingMix: param.f32(0, unitRange),
    rimFresnelPower: param.f32(1, { min: 0, max: 100, step: 0.01 }),
    rimLift: param.f32(0, unitRange),
    // The up vector of the camera, set by the material content.
    cameraUp: param.vec3([0, 1, 0], { owner: 'engine', solo: true, hidden: true, min: -1, max: 1, step: 0.001 }),
    emissionColor: param.vec3([0, 0, 0], unitRange),
    uvAnimationScrollXSpeedFactor: param.f32(0, uvAnimationSpeed),
    uvAnimationScrollYSpeedFactor: param.f32(0, uvAnimationSpeed),
    uvAnimationRotationSpeedFactor: param.f32(0, uvAnimationSpeed),
    wireframe: param.vec3([0, 0, 1], unitRange),
    makeOutputSrgb: param.bool(true, { min: 0, max: 1, step: 1 }),

    // Outline
    outlineWidth: param.f32(0.5, { stage: 'vertex', when: 'outline', ...unitRange }),
    outlineScaledMaxDistance: param.f32(1, { stage: 'vertex', when: 'outline', min: 0, max: 10, step: 0.001 }),
    outlineColor: param.vec3([0, 0, 0], { when: 'outline', ...unitRange }),
    outlineLightingMix: param.f32(1, { when: 'outline', ...unitRange }),
    // The aspect ratio of the camera, set by the material content for screen space outline widths.
    aspect: param.f32(1, {
      stage: 'vertex',
      when: 'outline',
      owner: 'engine',
      internal: true,
      solo: true,
      min: 0.1,
      max: 10,
      step: 0.001,
    }),

    // Textures (the shader decodes the color textures from sRGB)
    litColorTexture: param.texture2d('white', { colorSpace: 'srgb' }),
    shadeColorTexture: param.texture2d('white', { colorSpace: 'srgb' }),
    receiveShadowTexture: param.texture2d('white', { colorSpace: 'linear' }),
    shadingGradeTexture: param.texture2d('white', { colorSpace: 'linear' }),
    rimTexture: param.texture2d('black', { colorSpace: 'srgb' }),
    matCapTexture: param.texture2d('black', { colorSpace: 'srgb' }),
    emissionTexture: param.texture2d('black', { colorSpace: 'srgb' }),
    // The normal map of the glTF material is the `_BumpMap` of the VRM 0.x material.
    normalTexture: param.texture2d('white', { gltf: '/normalTexture', colorSpace: 'linear' }),
    uvAnimationMaskTexture: param.texture2d('white', { colorSpace: 'linear' }),
    outlineWidthTexture: param.texture2d('white', { stage: 'vertex', when: 'outline', colorSpace: 'linear' }),
  },
});

/** The MToon 0.x material type. */
export type MToon0xMaterialType = typeof MToon0x;
