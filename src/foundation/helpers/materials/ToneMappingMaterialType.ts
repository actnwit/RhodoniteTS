import ToneMappingShaderFragment_ from '../../../webgl/shaderity_shaders/ToneMappingShader/ToneMappingShader.frag';
import ToneMappingShaderVertex_ from '../../../webgl/shaderity_shaders/ToneMappingShader/ToneMappingShader.vert';
import ToneMappingShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/ToneMappingShader/ToneMappingShader.frag.wgsl';
import ToneMappingShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/ToneMappingShader/ToneMappingShader.vert.wgsl';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const ToneMappingShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ToneMappingShaderVertex_ : undefined;
const ToneMappingShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ToneMappingShaderFragment_ : undefined;
const ToneMappingShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? ToneMappingShaderVertexWebGpu_ : undefined;
const ToneMappingShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? ToneMappingShaderFragmentWebGpu_ : undefined;

/**
 * The full screen material type that maps an HDR color to the display range.
 *
 * ```ts
 * const material = ToneMapping.create(engine);
 * material.params.baseColorTexture = hdrTexture;
 * ```
 */
export const ToneMapping = /* @__PURE__ */ defineMaterialType({
  name: 'ToneMapping',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: ToneMappingShaderVertex, pixel: ToneMappingShaderFragment },
    webgpu: { vertex: ToneMappingShaderVertexWebGpu, pixel: ToneMappingShaderFragmentWebGpu },
  }),
  // The default operator; ForwardRenderPipeline.setToneMappingType replaces the define of a material.
  defines: ['RN_USE_GT_TONEMAP'],
  features: {},
  params: {
    baseColorTexture: param.texture2d('white', { slot: 1 }),
    enableLinearToSrgb: param.bool(true, { min: 0, max: 1, step: 1 }),
  },
});

/** The ToneMapping material type's schema type. */
export type ToneMappingMaterialType = typeof ToneMapping;
