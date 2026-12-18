import PanoramaToCubeShaderFragment_ from '../../../webgl/shaderity_shaders/PanoramaToCubeShader/PanoramaToCubeShader.frag';
import PanoramaToCubeShaderVertex_ from '../../../webgl/shaderity_shaders/PanoramaToCubeShader/PanoramaToCubeShader.vert';
import PanoramaToCubeShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/PanoramaToCubeShader/PanoramaToCubeShader.frag.wgsl';
import PanoramaToCubeShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/PanoramaToCubeShader/PanoramaToCubeShader.vert.wgsl';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const PanoramaToCubeShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? PanoramaToCubeShaderVertex_ : undefined;
const PanoramaToCubeShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? PanoramaToCubeShaderFragment_ : undefined;
const PanoramaToCubeShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? PanoramaToCubeShaderVertexWebGpu_ : undefined;
const PanoramaToCubeShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? PanoramaToCubeShaderFragmentWebGpu_ : undefined;

/**
 * The material type that renders a face of a cube map from an equirectangular panorama.
 *
 * ```ts
 * const material = PanoramaToCube.create(engine);
 * material.params.cubeMapFaceId = 2;
 * ```
 */
export const PanoramaToCube = /* @__PURE__ */ defineMaterialType({
  name: 'PanoramaToCube',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: PanoramaToCubeShaderVertex, pixel: PanoramaToCubeShaderFragment },
    webgpu: { vertex: PanoramaToCubeShaderVertexWebGpu, pixel: PanoramaToCubeShaderFragmentWebGpu },
  }),
  features: {},
  params: {
    baseColorTexture: param.texture2d('white', { slot: 1 }),
    cubeMapFaceId: param.i32(0, { hidden: true, min: 0, max: 5, step: 1 }),
  },
});

/** The PanoramaToCube material type's schema type. */
export type PanoramaToCubeMaterialType = typeof PanoramaToCube;
