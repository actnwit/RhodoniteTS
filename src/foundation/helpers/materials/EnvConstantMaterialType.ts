import EnvConstantSingleShaderFragment_ from '../../../webgl/shaderity_shaders/EnvConstantSingleShader/EnvConstantSingleShader.frag';
import EnvConstantSingleShaderVertex_ from '../../../webgl/shaderity_shaders/EnvConstantSingleShader/EnvConstantSingleShader.vert';
import EnvConstantSingleShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/EnvConstantSingleShader/EnvConstantSingleShader.frag';
import EnvConstantSingleShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/EnvConstantSingleShader/EnvConstantSingleShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { environmentBackgroundParams } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const EnvConstantSingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? EnvConstantSingleShaderFragment_ : undefined;
const EnvConstantSingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? EnvConstantSingleShaderVertex_ : undefined;
const EnvConstantSingleShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? EnvConstantSingleShaderFragmentWebGpu_ : undefined;
const EnvConstantSingleShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? EnvConstantSingleShaderVertexWebGpu_ : undefined;

/**
 * The environment material type: draws the environment cube map (`colorEnvTexture`) on a mesh, typically a sky sphere.
 *
 * ```ts
 * const material = EnvConstant.create(engine);
 * material.params.colorEnvTexture = [cubeTexture, sampler];
 * material.params.envRotation = Math.PI / 2;
 * ```
 */
export const EnvConstant = /* @__PURE__ */ defineMaterialType({
  name: 'EnvConstant',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: EnvConstantSingleShaderVertex, pixel: EnvConstantSingleShaderFragment },
    webgpu: { vertex: EnvConstantSingleShaderVertexWebGpu, pixel: EnvConstantSingleShaderFragmentWebGpu },
  }),
  features: {},
  params: {
    /** Whether the view rotation applies; when false the mesh is drawn in view space. */
    enableViewMatrix: param.bool(true, { stage: 'vertex', min: 0, max: 1, step: 1 }),
    ...environmentBackgroundParams,
  },
});

/** The environment material type's schema type. */
export type EnvConstantMaterialType = typeof EnvConstant;
