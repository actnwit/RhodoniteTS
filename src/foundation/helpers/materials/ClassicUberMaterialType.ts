import ClassicSingleShaderFragment_ from '../../../webgl/shaderity_shaders/ClassicSingleShader/ClassicSingleShader.frag';
import ClassicSingleShaderVertex_ from '../../../webgl/shaderity_shaders/ClassicSingleShader/ClassicSingleShader.vert';
import ClassicSingleShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/ClassicSingleShader/ClassicSingleShader.frag';
import ClassicSingleShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/ClassicSingleShader/ClassicSingleShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { gltfAlphaCutoff, shadowMapParams, transformRotationRange, unitRange } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const ClassicSingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ClassicSingleShaderFragment_ : undefined;
const ClassicSingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ClassicSingleShaderVertex_ : undefined;
const ClassicSingleShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? ClassicSingleShaderFragmentWebGpu_ : undefined;
const ClassicSingleShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? ClassicSingleShaderVertexWebGpu_ : undefined;

/**
 * The classic uber material type: constant, Lambert, Blinn-Phong or Phong shading (`shadingModel`) of a diffuse color.
 * The diffuse color is stored as the glTF base color, the normal texture and the alpha cutoff as the glTF ones.
 *
 * ```ts
 * const material = ClassicUber.create(engine, { features: { lighting: true } });
 * material.params.diffuseColorFactor = [1, 0, 0, 1];
 * material.params.shadingModel = 2;
 * ```
 */
export const ClassicUber = /* @__PURE__ */ defineMaterialType({
  name: 'ClassicUber',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: ClassicSingleShaderVertex, pixel: ClassicSingleShaderFragment },
    webgpu: { vertex: ClassicSingleShaderVertexWebGpu, pixel: ClassicSingleShaderFragmentWebGpu },
  }),
  // The shaders read the skinning attributes whether or not the material is skinned.
  defines: ['RN_USE_NORMAL_TEXTURE', 'RN_IS_SKINNING'],
  features: {
    lighting: { define: 'RN_IS_LIGHTING', default: false },
    shadow: {
      define: 'RN_USE_SHADOW_MAPPING',
      default: false,
      available: engine => engine.config.maxLightNumber > 0,
    },
    skinning: { default: true },
    morphing: { default: false },
  },
  flags: { lighting: 'lighting', skinning: 'skinning', morphing: 'morphing' },
  params: {
    // Vertex shader (WebGL2 only)
    pointSize: param.f32(30, { stage: 'vertex', backends: ['webgl'], min: 0, max: 100, step: 0.1 }),
    pointDistanceAttenuation: param.vec3([0.0, 0.1, 0.01], { stage: 'vertex', backends: ['webgl'], ...unitRange }),

    shadingModel: param.i32(0, { min: 0, max: 3, step: 1, webgpu: { kind: 'u32' } }),
    alphaCutoff: param.f32(0.01, { ...unitRange, gltf: gltfAlphaCutoff }),
    shininess: param.f32(5, { min: 0, max: 100, step: 0.1 }),
    diffuseColorFactor: param.vec4([1, 1, 1, 1], { ...unitRange, gltf: '/pbrMetallicRoughness/baseColorFactor' }),
    diffuseColorTexture: param.texture2d('white', { slot: 1, gltf: '/pbrMetallicRoughness/baseColorTexture' }),
    normalTexture: param.texture2d('blue', { slot: 2, gltf: '/normalTexture' }),
    /** The scale (xy) and the offset (zw) of the diffuse color texture coordinates. */
    diffuseColorTextureTransform: param.vec4([1, 1, 0, 0], { min: -10, max: 10, step: 0.001 }),
    diffuseColorTextureRotation: param.f32(0, transformRotationRange),

    // Shadow maps (written by the shadow system)
    ...shadowMapParams,
  },
});

/** The classic uber material type's schema type. */
export type ClassicUberMaterialType = typeof ClassicUber;
