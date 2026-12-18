import MotionVectorShaderFragment_ from '../../../webgl/shaderity_shaders/MotionVectorShader/MotionVectorShader.frag';
import MotionVectorShaderVertex_ from '../../../webgl/shaderity_shaders/MotionVectorShader/MotionVectorShader.vert';
import MotionVectorShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/MotionVectorShader/MotionVectorShader.frag.wgsl';
import MotionVectorShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/MotionVectorShader/MotionVectorShader.vert.wgsl';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { unitRange } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const MotionVectorShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? MotionVectorShaderVertex_ : undefined;
const MotionVectorShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? MotionVectorShaderFragment_ : undefined;
const MotionVectorShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? MotionVectorShaderVertexWebGpu_ : undefined;
const MotionVectorShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? MotionVectorShaderFragmentWebGpu_ : undefined;

/**
 * The material type that renders the motion vectors (and the depth) of temporal anti-aliasing. See
 * {@link createMotionVectorMaterial}.
 * @internal
 */
export const MotionVector = /* @__PURE__ */ defineMaterialType({
  name: 'MotionVector',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: MotionVectorShaderVertex, pixel: MotionVectorShaderFragment },
    webgpu: { vertex: MotionVectorShaderVertexWebGpu, pixel: MotionVectorShaderFragmentWebGpu },
  }),
  // The shaders read the skinning and morphing data of every primitive.
  defines: ['RN_IS_SKINNING', 'RN_IS_MORPHING'],
  features: {},
  // Morphing sets the morph uniforms (u_currentPrimitiveIdx in WebGL2) for primitives with morph targets.
  flags: { skinning: true, morphing: true },
  params: {
    // Vertex shader (WebGL2 only)
    pointSize: param.f32(30, { stage: 'vertex', backends: ['webgl'], solo: true, min: 0, max: 100, step: 0.1 }),
    pointDistanceAttenuation: param.vec3([0.0, 0.1, 0.01], {
      stage: 'vertex',
      backends: ['webgl'],
      solo: true,
      ...unitRange,
    }),
    previousViewProjectionMatrix: param.mat4([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], {
      stage: 'vertex',
      hidden: true,
      step: 0.001,
    }),
    currentJitter: param.vec2([0, 0], { stage: 'vertex', hidden: true, min: -1, max: 1, step: 0.001 }),
  },
});

/** The MotionVector material type's schema type. */
export type MotionVectorMaterialType = typeof MotionVector;
