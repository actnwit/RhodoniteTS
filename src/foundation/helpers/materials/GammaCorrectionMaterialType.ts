import GammaCorrectionShaderFragment_ from '../../../webgl/shaderity_shaders/GammaCorrectionShader/GammaCorrectionShader.frag';
import GammaCorrectionShaderVertex_ from '../../../webgl/shaderity_shaders/GammaCorrectionShader/GammaCorrectionShader.vert';
import GammaCorrectionShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/GammaCorrectionShader/GammaCorrectionShader.frag';
import GammaCorrectionShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/GammaCorrectionShader/GammaCorrectionShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const GammaCorrectionShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? GammaCorrectionShaderVertex_ : undefined;
const GammaCorrectionShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? GammaCorrectionShaderFragment_ : undefined;
const GammaCorrectionShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? GammaCorrectionShaderVertexWebGpu_ : undefined;
const GammaCorrectionShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? GammaCorrectionShaderFragmentWebGpu_ : undefined;

/**
 * The full screen material type that converts a linear color to sRGB.
 *
 * ```ts
 * const material = GammaCorrection.create(engine);
 * material.params.baseColorTexture = texture;
 * ```
 */
export const GammaCorrection = /* @__PURE__ */ defineMaterialType({
  name: 'GammaCorrection',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: GammaCorrectionShaderVertex, pixel: GammaCorrectionShaderFragment },
    webgpu: { vertex: GammaCorrectionShaderVertexWebGpu, pixel: GammaCorrectionShaderFragmentWebGpu },
  }),
  features: {},
  params: {
    baseColorTexture: param.texture2d('white', { slot: 1 }),
    enableLinearToSrgb: param.bool(true, { min: 0, max: 1, step: 1 }),
  },
});

/** The GammaCorrection material type's schema type. */
export type GammaCorrectionMaterialType = typeof GammaCorrection;
