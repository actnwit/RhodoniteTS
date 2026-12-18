import DepthMomentEncodeShaderFragment_ from '../../../webgl/shaderity_shaders/DepthMomentEncodeShader/DepthMomentEncodeShader.frag';
import DepthMomentEncodeShaderVertex_ from '../../../webgl/shaderity_shaders/DepthMomentEncodeShader/DepthMomentEncodeShader.vert';
import DepthMomentEncodeShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/DepthMomentEncodeShader/DepthMomentEncodeShader.frag.wgsl';
import DepthMomentEncodeShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/DepthMomentEncodeShader/DepthMomentEncodeShader.vert.wgsl';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { unitRange } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const DepthMomentEncodeShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DepthMomentEncodeShaderVertex_ : undefined;
const DepthMomentEncodeShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DepthMomentEncodeShaderFragment_ : undefined;
const DepthMomentEncodeShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? DepthMomentEncodeShaderVertexWebGpu_ : undefined;
const DepthMomentEncodeShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? DepthMomentEncodeShaderFragmentWebGpu_ : undefined;

/**
 * The material type that encodes depth moments into the shadow maps of the variance shadow mapping.
 *
 * ```ts
 * const material = DepthMomentEncode.create(engine, { features: { morphing: true } });
 * ```
 */
export const DepthMomentEncode = /* @__PURE__ */ defineMaterialType({
  name: 'DepthMomentEncode',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: DepthMomentEncodeShaderVertex, pixel: DepthMomentEncodeShaderFragment },
    webgpu: { vertex: DepthMomentEncodeShaderVertexWebGpu, pixel: DepthMomentEncodeShaderFragmentWebGpu },
  }),
  // The shaders read the skinning attributes whether or not the material is skinned.
  defines: ['RN_IS_SKINNING'],
  features: {
    skinning: { default: true },
    morphing: { default: false },
  },
  flags: { skinning: 'skinning', morphing: 'morphing' },
  params: {
    // Vertex shader (WebGL2 only)
    pointSize: param.f32(30, { stage: 'vertex', backends: ['webgl'], solo: true, min: 0, max: 100, step: 0.1 }),
    pointDistanceAttenuation: param.vec3([0.0, 0.1, 0.01], {
      stage: 'vertex',
      backends: ['webgl'],
      solo: true,
      ...unitRange,
    }),
  },
});

/** The DepthMomentEncode material type's schema type. */
export type DepthMomentEncodeMaterialType = typeof DepthMomentEncode;
