import GaussianBlurForEncodedDepthShaderFragment_ from '../../../webgl/shaderity_shaders/GaussianBlurForEncodedDepthShader/GaussianBlurForEncodedDepthShader.frag';
import GaussianBlurForEncodedDepthShaderVertex_ from '../../../webgl/shaderity_shaders/GaussianBlurForEncodedDepthShader/GaussianBlurForEncodedDepthShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { gaussianBlurParams } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const GaussianBlurForEncodedDepthShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? GaussianBlurForEncodedDepthShaderVertex_ : undefined;
const GaussianBlurForEncodedDepthShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? GaussianBlurForEncodedDepthShaderFragment_ : undefined;

/**
 * The full screen material type that blurs encoded depth (the soft shadows of the variance shadow mapping) in one
 * direction. WebGL2 only.
 *
 * ```ts
 * const material = GaussianBlurForEncodedDepth.create(engine);
 * material.params.isHorizontal = false;
 * ```
 */
export const GaussianBlurForEncodedDepth = /* @__PURE__ */ defineMaterialType({
  name: 'GaussianBlurForEncodedDepth',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: GaussianBlurForEncodedDepthShaderVertex, pixel: GaussianBlurForEncodedDepthShaderFragment },
    webgpu: { vertex: undefined, pixel: undefined },
  }),
  features: {},
  params: {
    ...gaussianBlurParams,
    // The shader reads u_gaussianRatio directly (not through a getter), so it needs the uniform in every mode.
    gaussianRatio: param.f32Array(30, 0, { hidden: true, uniform: true, min: 0, max: 1, step: 0.001 }),
  },
});

/** The GaussianBlurForEncodedDepth material type's schema type. */
export type GaussianBlurForEncodedDepthMaterialType = typeof GaussianBlurForEncodedDepth;
