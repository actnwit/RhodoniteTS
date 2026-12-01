import EnvConstantScreenSpaceShaderFragment_ from '../../../webgl/shaderity_shaders/EnvConstantScreenSpaceShader/EnvConstantScreenSpaceShader.frag';
import EnvConstantScreenSpaceShaderVertex_ from '../../../webgl/shaderity_shaders/EnvConstantScreenSpaceShader/EnvConstantScreenSpaceShader.vert';
import EnvConstantScreenSpaceShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/EnvConstantScreenSpaceShader/EnvConstantScreenSpaceShader.frag.wgsl';
import EnvConstantScreenSpaceShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/EnvConstantScreenSpaceShader/EnvConstantScreenSpaceShader.vert.wgsl';
import { CustomMaterialContent } from '../../materials/contents/CustomMaterialContent';
import type { Engine } from '../../system/Engine';
import { createMaterial } from './createMaterial';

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
 * Creates a material that draws the environment cube map as a screen-space background.
 *
 * Unlike {@link createEnvConstantMaterial}, which samples the cube map from a sphere
 * mesh, this material is meant to be rendered by a buffer-less full-screen pass (see
 * `ForwardRenderPipeline.setBackgroundMaterial`). It reconstructs the world-space view
 * direction per pixel and has no geometry, so the background is independent of the
 * camera's near / far planes, frustum culling and any mesh scale.
 *
 * @param options - Configuration object for the background material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param options.makeOutputSrgb - Whether to convert output to sRGB color space
 * @returns A configured screen-space environment material
 */
export function createEnvConstantScreenSpaceMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 5, makeOutputSrgb = true } = {}
) {
  const materialName = `EnvConstantScreenSpace_${additionalName}`;

  const materialContent = new CustomMaterialContent(engine, {
    name: materialName,
    isSkinning: false,
    isLighting: false,
    isMorphing: false,
    vertexShader: EnvConstantScreenSpaceShaderVertex,
    pixelShader: EnvConstantScreenSpaceShaderFragment,
    vertexShaderWebGpu: EnvConstantScreenSpaceShaderVertexWebGpu,
    pixelShaderWebGpu: EnvConstantScreenSpaceShaderFragmentWebGpu,
    additionalShaderSemanticInfo: [],
  });
  const material = createMaterial(engine, materialContent, maxInstancesNumber);
  material.setParameter('makeOutputSrgb', makeOutputSrgb ? 1 : 0);
  return material;
}
