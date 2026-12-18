import ParaboloidDepthMomentEncodeShaderFragment_ from '../../../webgl/shaderity_shaders/ParaboloidDepthMomentEncodeShader/ParaboloidDepthMomentEncodeShader.frag.glsl';
import ParaboloidDepthMomentEncodeShaderVertex_ from '../../../webgl/shaderity_shaders/ParaboloidDepthMomentEncodeShader/ParaboloidDepthMomentEncodeShader.vert.glsl';
import ParaboloidDepthMomentEncodeShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/ParaboloidDepthMomentEncodeShader/ParaboloidDepthMomentEncodeShader.frag.wgsl';
import ParaboloidDepthMomentEncodeShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/ParaboloidDepthMomentEncodeShader/ParaboloidDepthMomentEncodeShader.vert.wgsl';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const ParaboloidDepthMomentEncodeShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ParaboloidDepthMomentEncodeShaderVertex_ : undefined;
const ParaboloidDepthMomentEncodeShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ParaboloidDepthMomentEncodeShaderFragment_ : undefined;
const ParaboloidDepthMomentEncodeShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? ParaboloidDepthMomentEncodeShaderVertexWebGpu_ : undefined;
const ParaboloidDepthMomentEncodeShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? ParaboloidDepthMomentEncodeShaderFragmentWebGpu_ : undefined;

/**
 * The material type that encodes depth moments into the paraboloid shadow maps of point lights.
 *
 * ```ts
 * const material = ParaboloidDepthMomentEncode.create(engine);
 * material.params.farPlane = 100;
 * ```
 */
export const ParaboloidDepthMomentEncode = /* @__PURE__ */ defineMaterialType({
  name: 'ParaboloidDepthMomentEncode',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: ParaboloidDepthMomentEncodeShaderVertex, pixel: ParaboloidDepthMomentEncodeShaderFragment },
    webgpu: {
      vertex: ParaboloidDepthMomentEncodeShaderVertexWebGpu,
      pixel: ParaboloidDepthMomentEncodeShaderFragmentWebGpu,
    },
  }),
  // The shaders read the skinning attributes whether or not the material is skinned.
  defines: ['RN_IS_SKINNING'],
  features: {
    skinning: { default: true },
    morphing: { default: false },
  },
  // The vertex shader reads the position of the light.
  flags: { lighting: true, skinning: 'skinning', morphing: 'morphing' },
  params: {
    frontHemisphere: param.bool(true, { stage: 'both', hidden: true, min: 0, max: 1, step: 1 }),
    lightIndex: param.i32(0, { stage: 'vertex', webgpu: { kind: 'u32' }, hidden: true, min: 0, max: 1023, step: 1 }),
    farPlane: param.f32(1000, { stage: 'vertex', hidden: true, min: 0, max: 10000, step: 1 }),
  },
});

/** The ParaboloidDepthMomentEncode material type's schema type. */
export type ParaboloidDepthMomentEncodeMaterialType = typeof ParaboloidDepthMomentEncode;
