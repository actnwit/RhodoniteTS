import ShadowMapDecodeClassicSingleShaderFragment_ from '../../../webgl/shaderity_shaders/ShadowMapDecodeClassicSingleShader/ShadowMapDecodeClassicSingleShader.frag';
import ShadowMapDecodeClassicSingleShaderVertex_ from '../../../webgl/shaderity_shaders/ShadowMapDecodeClassicSingleShader/ShadowMapDecodeClassicSingleShader.vert';
import { ShadingModel } from '../../definitions/ShadingModel';
import { ShadowMapDecodeClassicMaterialContent } from '../../materials/contents/ShadowMapDecodeClassicMaterialContent';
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
const ShadowMapDecodeClassicSingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ShadowMapDecodeClassicSingleShaderVertex_ : undefined;
const ShadowMapDecodeClassicSingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ShadowMapDecodeClassicSingleShaderFragment_ : undefined;

/**
 * The material type that shades with a classic shadow map: the depth a `DepthEncode` material encoded from the light.
 * Before a material is drawn, its content reads the light's matrices from the camera of that render pass, which
 * `createShadowMapDecodeClassicSingleMaterial` binds (with the depth texture). WebGL2 only.
 */
export const ShadowMapDecodeClassic = /* @__PURE__ */ defineMaterialType({
  name: 'ShadowMapDecodeClassic',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: ShadowMapDecodeClassicSingleShaderVertex, pixel: ShadowMapDecodeClassicSingleShaderFragment },
    webgpu: { vertex: undefined, pixel: undefined },
  }),
  features: classicShadowDecodeFeatures,
  flags: { lighting: 'lighting', skinning: 'skinning', morphing: 'morphing' },
  content: ShadowMapDecodeClassicMaterialContent,
  params: {
    lightViewProjectionMatrix: lightViewProjectionMatrixParam,
    shadingModel: param.i32(ShadingModel.Constant.index, { min: 0, max: 3, step: 1 }),
    shininess: param.f32(5, { min: 0, max: 100, step: 0.1 }),
    allowableDepthError: param.f32(0.0001, unitRange),
    shadowColorFactor: param.vec4([0.5, 0.5, 0.5, 1], unitRange),
    diffuseColorFactor: param.vec4([1, 1, 1, 1], unitRange),
    isPointLight: param.bool(true, { min: 0, max: 1, step: 1 }),
    wireframe: param.vec3([0, 0, 1], unitRange),
    // The encoded depth from the light.
    depthTexture: param.texture2d('black', { slot: 1 }),
    diffuseColorTexture: param.texture2d('white', { slot: 2 }),
    ...depthCameraPlaneParams,
    ...pointCloudParams,
    debugColorFactor: param.vec4([1, 0, 0, 1], { when: 'debugging', ...unitRange }),
  },
});

/** The ShadowMapDecodeClassic material type's schema type. */
export type ShadowMapDecodeClassicMaterialType = typeof ShadowMapDecodeClassic;
