import SynthesizeHDRTextureShaderFragment_ from '../../../webgl/shaderity_shaders/SynthesizeHDRTextureShader/SynthesizeHDRTextureShader.frag';
import SynthesizeHDRTextureShaderVertex_ from '../../../webgl/shaderity_shaders/SynthesizeHDRTextureShader/SynthesizeHDRTextureShader.vert';
import SynthesizeHDRTextureShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/SynthesizeHDRTextureShader/SynthesizeHDRTextureShader.frag';
import SynthesizeHDRTextureShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/SynthesizeHDRTextureShader/SynthesizeHDRTextureShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { unitRange } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const SynthesizeHDRTextureShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? SynthesizeHDRTextureShaderVertex_ : undefined;
const SynthesizeHDRTextureShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? SynthesizeHDRTextureShaderFragment_ : undefined;
const SynthesizeHDRTextureShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? SynthesizeHDRTextureShaderVertexWebGpu_ : undefined;
const SynthesizeHDRTextureShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? SynthesizeHDRTextureShaderFragmentWebGpu_ : undefined;

const synthesizeTexture = (slot: number) => param.texture2d('zero', { slot, sampler: 'clamp' });

/**
 * The full screen material type that adds up to six textures, each weighted by its `synthesizeCoefficient` (e.g. the
 * glare of the bloom). Unused textures stay black.
 *
 * ```ts
 * const material = SynthesizeHDR.create(engine);
 * material.params.synthesize0Texture = sceneTexture;
 * material.params.synthesize1Texture = blurredTexture;
 * material.params.synthesizeCoefficient = [1, 0.5, 0, 0, 0, 0];
 * ```
 */
export const SynthesizeHDR = /* @__PURE__ */ defineMaterialType({
  name: 'SynthesizeHDR',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: SynthesizeHDRTextureShaderVertex, pixel: SynthesizeHDRTextureShaderFragment },
    webgpu: { vertex: SynthesizeHDRTextureShaderVertexWebGpu, pixel: SynthesizeHDRTextureShaderFragmentWebGpu },
  }),
  features: {},
  params: {
    // The shaders read the coefficients as uniforms (u_synthesizeCoefficient[i]).
    synthesizeCoefficient: param.f32Array(6, 0, { hidden: true, uniform: true, ...unitRange }),
    synthesize0Texture: synthesizeTexture(1),
    synthesize1Texture: synthesizeTexture(2),
    synthesize2Texture: synthesizeTexture(3),
    synthesize3Texture: synthesizeTexture(4),
    synthesize4Texture: synthesizeTexture(5),
    synthesize5Texture: synthesizeTexture(6),
  },
});

/** The SynthesizeHDR material type's schema type. */
export type SynthesizeHDRMaterialType = typeof SynthesizeHDR;
