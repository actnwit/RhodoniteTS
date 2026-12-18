import EnvConstantScreenSpaceShaderFragment_ from '../../../webgl/shaderity_shaders/EnvConstantScreenSpaceShader/EnvConstantScreenSpaceShader.frag';
import EnvConstantScreenSpaceShaderVertex_ from '../../../webgl/shaderity_shaders/EnvConstantScreenSpaceShader/EnvConstantScreenSpaceShader.vert';
import EnvConstantScreenSpaceShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/EnvConstantScreenSpaceShader/EnvConstantScreenSpaceShader.frag.wgsl';
import EnvConstantScreenSpaceShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/EnvConstantScreenSpaceShader/EnvConstantScreenSpaceShader.vert.wgsl';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { environmentBackgroundParams } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const EnvConstantScreenSpaceShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? EnvConstantScreenSpaceShaderFragment_ : undefined;
const EnvConstantScreenSpaceShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? EnvConstantScreenSpaceShaderVertex_ : undefined;
const EnvConstantScreenSpaceShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? EnvConstantScreenSpaceShaderFragmentWebGpu_ : undefined;
const EnvConstantScreenSpaceShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? EnvConstantScreenSpaceShaderVertexWebGpu_ : undefined;

/**
 * The screen-space environment material type: draws the environment cube map as the background in a buffer-less
 * full-screen pass (see `ForwardRenderPipeline.setBackgroundMaterial`).
 *
 * ```ts
 * const material = EnvConstantScreenSpace.create(engine);
 * material.params.colorEnvTexture = [cubeTexture, sampler];
 * ```
 */
export const EnvConstantScreenSpace = /* @__PURE__ */ defineMaterialType({
  name: 'EnvConstantScreenSpace',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: EnvConstantScreenSpaceShaderVertex, pixel: EnvConstantScreenSpaceShaderFragment },
    webgpu: { vertex: EnvConstantScreenSpaceShaderVertexWebGpu, pixel: EnvConstantScreenSpaceShaderFragmentWebGpu },
  }),
  features: {},
  params: environmentBackgroundParams,
});

/** The screen-space environment material type's schema type. */
export type EnvConstantScreenSpaceMaterialType = typeof EnvConstantScreenSpace;
