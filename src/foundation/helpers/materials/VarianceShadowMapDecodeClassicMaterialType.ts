import VarianceShadowMapDecodeClassicShaderFragment_ from '../../../webgl/shaderity_shaders/VarianceShadowMapDecodeClassicShader/VarianceShadowMapDecodeClassicShader.frag';
import VarianceShadowMapDecodeClassicShaderVertex_ from '../../../webgl/shaderity_shaders/VarianceShadowMapDecodeClassicShader/VarianceShadowMapDecodeClassicShader.vert';
import { ShadingModel } from '../../definitions/ShadingModel';
import { VarianceShadowMapDecodeClassicMaterialContent } from '../../materials/contents/VarianceShadowMapDecodeClassicMaterialContent';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import {
  classicShadowDecodeFeatures,
  depthCameraPlaneParams,
  lightViewProjectionMatrixParam,
  pointCloudParams,
  unitRange,
} from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const VarianceShadowMapDecodeClassicShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? VarianceShadowMapDecodeClassicShaderVertex_ : undefined;
const VarianceShadowMapDecodeClassicShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? VarianceShadowMapDecodeClassicShaderFragment_ : undefined;

/**
 * The material type that shades with a classic variance shadow map: the depth and the squared depth that `DepthEncode`
 * materials encoded from the light. Before a material is drawn, its content reads the light's matrices from the depth
 * camera, which `createVarianceShadowMapDecodeClassicSingleMaterial` binds (with the depth textures). WebGL2 only.
 */
export const VarianceShadowMapDecodeClassic = /* @__PURE__ */ defineMaterialType({
  name: 'VarianceShadowMapDecodeClassic',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: {
      vertex: VarianceShadowMapDecodeClassicShaderVertex,
      pixel: VarianceShadowMapDecodeClassicShaderFragment,
    },
    webgpu: { vertex: undefined, pixel: undefined },
  }),
  features: classicShadowDecodeFeatures,
  flags: { lighting: 'lighting', skinning: 'skinning', morphing: 'morphing' },
  content: VarianceShadowMapDecodeClassicMaterialContent,
  params: {
    lightViewProjectionMatrix: lightViewProjectionMatrixParam,
    shadingModel: param.i32(ShadingModel.Constant.index, { min: 0, max: 3, step: 1 }),
    shininess: param.f32(5, { min: 0, max: 100, step: 0.1 }),
    allowableDepthError: param.f32(0.0001, unitRange),
    shadowColor: param.vec4([0.5, 0.5, 0.5, 1], unitRange),
    diffuseColorFactor: param.vec4([1, 1, 1, 1], unitRange),
    ...depthCameraPlaneParams,
    isPointLight: param.bool(true, { min: 0, max: 1, step: 1 }),
    wireframe: param.vec3([0, 0, 1], unitRange),
    depthAdjustment: param.f32(0, unitRange),
    lightBleedingParameter: param.f32(0, unitRange),
    minimumVariance: param.f32(0.0000001, { min: 0, max: 0.01, step: 0.0000001 }),
    textureDepthAdjustment: param.f32(0, unitRange),
    normalTexture: param.texture2d('blue', { slot: 1 }),
    diffuseColorTexture: param.texture2d('white', { slot: 2 }),
    // The encoded depth and squared depth from the light.
    depthTexture: param.texture2d('black', { slot: 3 }),
    squareDepthTexture: param.texture2d('black', { slot: 4 }),
    ...pointCloudParams,
    debugColorFactor: param.vec4([1, 0, 0, 1], { when: 'debugging', ...unitRange }),
  },
});

/** The VarianceShadowMapDecodeClassic material type's schema type. */
export type VarianceShadowMapDecodeClassicMaterialType = typeof VarianceShadowMapDecodeClassic;
