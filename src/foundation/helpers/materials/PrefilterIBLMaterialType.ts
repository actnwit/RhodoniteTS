import PrefilterIBLShaderFragment_ from '../../../webgl/shaderity_shaders/PrefilterIBLShader/PrefilterIBLShader.frag';
import PrefilterIBLShaderVertex_ from '../../../webgl/shaderity_shaders/PrefilterIBLShader/PrefilterIBLShader.vert';
import PrefilterIBLShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/PrefilterIBLShader/PrefilterIBLShader.frag.wgsl';
import PrefilterIBLShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/PrefilterIBLShader/PrefilterIBLShader.vert.wgsl';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const PrefilterIBLShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? PrefilterIBLShaderVertex_ : undefined;
const PrefilterIBLShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? PrefilterIBLShaderFragment_ : undefined;
const PrefilterIBLShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? PrefilterIBLShaderVertexWebGpu_ : undefined;
const PrefilterIBLShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? PrefilterIBLShaderFragmentWebGpu_ : undefined;

/**
 * The material type that prefilters a face of an environment cube map for image-based lighting.
 *
 * ```ts
 * const material = PrefilterIBL.create(engine);
 * material.params.roughness = 0.5;
 * ```
 */
export const PrefilterIBL = /* @__PURE__ */ defineMaterialType({
  name: 'PrefilterIBL',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: PrefilterIBLShaderVertex, pixel: PrefilterIBLShaderFragment },
    webgpu: { vertex: PrefilterIBLShaderVertexWebGpu, pixel: PrefilterIBLShaderFragmentWebGpu },
  }),
  features: {},
  params: {
    baseColorTexture: param.textureCube('blackCube', { slot: 1 }),
    cubeMapFaceId: param.i32(0, { hidden: true, min: 0, max: 5, step: 1 }),
    // 0: Lambertian, 1: GGX, 2: Charlie
    distributionType: param.i32(0, { hidden: true, min: 0, max: 2, step: 1 }),
    roughness: param.f32(0, { hidden: true, min: 0, max: 1, step: 0.001 }),
    sampleCount: param.i32(1024, { hidden: true, min: 1, max: 4096, step: 1 }),
  },
});

/** The PrefilterIBL material type's schema type. */
export type PrefilterIBLMaterialType = typeof PrefilterIBL;
