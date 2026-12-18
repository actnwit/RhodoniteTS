import TemporalAAResolveShaderFragment_ from '../../../webgl/shaderity_shaders/TemporalAAResolveShader/TemporalAAResolveShader.frag';
import TemporalAAResolveShaderVertex_ from '../../../webgl/shaderity_shaders/TemporalAAResolveShader/TemporalAAResolveShader.vert';
import TemporalAAResolveShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/TemporalAAResolveShader/TemporalAAResolveShader.frag.wgsl';
import TemporalAAResolveShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/TemporalAAResolveShader/TemporalAAResolveShader.vert.wgsl';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const TemporalAAResolveShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? TemporalAAResolveShaderVertex_ : undefined;
const TemporalAAResolveShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? TemporalAAResolveShaderFragment_ : undefined;
const TemporalAAResolveShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? TemporalAAResolveShaderVertexWebGpu_ : undefined;
const TemporalAAResolveShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? TemporalAAResolveShaderFragmentWebGpu_ : undefined;

/**
 * The full screen material type that resolves temporal anti-aliasing. See {@link createTemporalAAResolveMaterial}
 * for its parameters.
 * @internal
 */
export const TemporalAAResolve = /* @__PURE__ */ defineMaterialType({
  name: 'TemporalAAResolve',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: TemporalAAResolveShaderVertex, pixel: TemporalAAResolveShaderFragment },
    webgpu: { vertex: TemporalAAResolveShaderVertexWebGpu, pixel: TemporalAAResolveShaderFragmentWebGpu },
  }),
  features: {},
  params: {
    baseColorTexture: param.texture2d('black'),
    historyTexture: param.texture2d('black'),
    velocityTexture: param.texture2d('black'),
    framebufferSize: param.vec2([1, 1], { hidden: true, min: 0, max: Number.MAX_SAFE_INTEGER, step: 0.001 }),
    currentJitter: param.vec2([0, 0], { hidden: true, min: -1, max: 1, step: 0.001 }),
    currentFrameWeight: param.f32(0.1, { hidden: true, min: 0, max: 1, step: 0.001 }),
    staticFrameWeight: param.f32(0.04, { hidden: true, min: 0, max: 1, step: 0.001 }),
    historyFrameCount: param.f32(0, { hidden: true, min: 0, max: 1024, step: 1 }),
    varianceClipGamma: param.f32(1, { hidden: true, min: 0, max: 4, step: 0.01 }),
    isHistoryValid: param.bool(false, { hidden: true, min: 0, max: 1, step: 1 }),
  },
});

/** The TemporalAAResolve material type's schema type. */
export type TemporalAAResolveMaterialType = typeof TemporalAAResolve;
