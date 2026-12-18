import DetectHighLuminanceAndCorrectShaderFragment_ from '../../../webgl/shaderity_shaders/DetectHighLuminanceAndCorrectShader/DetectHighLuminanceAndCorrectShader.frag';
import DetectHighLuminanceAndCorrectShaderVertex_ from '../../../webgl/shaderity_shaders/DetectHighLuminanceAndCorrectShader/DetectHighLuminanceAndCorrectShader.vert';
import DetectHighLuminanceAndCorrectShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/DetectHighLuminanceAndCorrectShader/DetectHighLuminanceAndCorrectShader.frag';
import DetectHighLuminanceAndCorrectShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/DetectHighLuminanceAndCorrectShader/DetectHighLuminanceAndCorrectShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const DetectHighLuminanceAndCorrectShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DetectHighLuminanceAndCorrectShaderVertex_ : undefined;
const DetectHighLuminanceAndCorrectShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DetectHighLuminanceAndCorrectShaderFragment_ : undefined;
const DetectHighLuminanceAndCorrectShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? DetectHighLuminanceAndCorrectShaderVertexWebGpu_ : undefined;
const DetectHighLuminanceAndCorrectShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__
    ? DetectHighLuminanceAndCorrectShaderFragmentWebGpu_
    : undefined;

/**
 * The full screen material type that keeps the pixels of a texture whose luminance exceeds a criterion (the bright
 * pass of the bloom).
 *
 * ```ts
 * const material = DetectHighLuminance.create(engine);
 * material.params.baseColorTexture = hdrTexture;
 * material.params.luminanceCriterion = 1.5;
 * ```
 */
export const DetectHighLuminance = /* @__PURE__ */ defineMaterialType({
  name: 'DetectHighLuminance',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: DetectHighLuminanceAndCorrectShaderVertex, pixel: DetectHighLuminanceAndCorrectShaderFragment },
    webgpu: {
      vertex: DetectHighLuminanceAndCorrectShaderVertexWebGpu,
      pixel: DetectHighLuminanceAndCorrectShaderFragmentWebGpu,
    },
  }),
  features: {},
  params: {
    luminanceCriterion: param.f32(2, { min: 0, max: 10, step: 0.01 }),
    baseColorTexture: param.texture2d('white', { slot: 1, sampler: 'clamp' }),
  },
});

/** The DetectHighLuminance material type's schema type. */
export type DetectHighLuminanceMaterialType = typeof DetectHighLuminance;
