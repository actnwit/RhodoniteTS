import GaussianBlurShaderFragment_ from '../../../webgl/shaderity_shaders/GaussianBlurShader/GaussianBlurShader.frag';
import GaussianBlurShaderVertex_ from '../../../webgl/shaderity_shaders/GaussianBlurShader/GaussianBlurShader.vert';
import GaussianBlurShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/GaussianBlurShader/GaussianBlurShader.frag';
import GaussianBlurShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/GaussianBlurShader/GaussianBlurShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { gaussianBlurParams } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const GaussianBlurShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? GaussianBlurShaderVertex_ : undefined;
const GaussianBlurShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? GaussianBlurShaderFragment_ : undefined;
const GaussianBlurShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? GaussianBlurShaderVertexWebGpu_ : undefined;
const GaussianBlurShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? GaussianBlurShaderFragmentWebGpu_ : undefined;

/**
 * The full screen material type that blurs a texture in one direction (e.g. for bloom).
 *
 * ```ts
 * const material = GaussianBlurMaterial.create(engine);
 * material.params.gaussianKernelSize = 9;
 * ```
 */
// Exported as GaussianBlurMaterial, because GaussianBlur is the blur helper class (GaussianBlurHelper.ts).
export const GaussianBlurMaterial = /* @__PURE__ */ defineMaterialType({
  name: 'GaussianBlur',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: GaussianBlurShaderVertex, pixel: GaussianBlurShaderFragment },
    webgpu: { vertex: GaussianBlurShaderVertexWebGpu, pixel: GaussianBlurShaderFragmentWebGpu },
  }),
  features: {},
  params: {
    ...gaussianBlurParams,
  },
});

/** The Gaussian blur material type's schema type. */
export type GaussianBlurMaterialType = typeof GaussianBlurMaterial;
