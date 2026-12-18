import FXAA3QualityShaderFragment_ from '../../../webgl/shaderity_shaders/FXAA3QualityShader/FXAA3QualitySingleShader.frag';
import FXAA3QualityShaderVertex_ from '../../../webgl/shaderity_shaders/FXAA3QualityShader/FXAA3QualitySingleShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const FXAA3QualityShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? FXAA3QualityShaderVertex_ : undefined;
const FXAA3QualityShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? FXAA3QualityShaderFragment_ : undefined;

/**
 * The full screen material type of FXAA 3 (quality preset). WebGL2 only.
 *
 * ```ts
 * const material = FXAA3Quality.create(engine);
 * material.params.baseColorTexture = texture;
 * ```
 */
export const FXAA3Quality = /* @__PURE__ */ defineMaterialType({
  name: 'FXAA3Quality',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: FXAA3QualityShaderVertex, pixel: FXAA3QualityShaderFragment },
    webgpu: { vertex: undefined, pixel: undefined },
  }),
  features: {},
  params: {
    baseColorTexture: param.texture2d('white', { slot: 1 }),
  },
});

/** The FXAA3Quality material type's schema type. */
export type FXAA3QualityMaterialType = typeof FXAA3Quality;
