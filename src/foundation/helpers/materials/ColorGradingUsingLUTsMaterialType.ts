import ColorGradingUsingLUTsShaderFragment_ from '../../../webgl/shaderity_shaders/ColorGradingUsingLUTsShader/ColorGradingUsingLUTsShader.frag';
import ColorGradingUsingLUTsShaderVertex_ from '../../../webgl/shaderity_shaders/ColorGradingUsingLUTsShader/ColorGradingUsingLUTsShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const ColorGradingUsingLUTsShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ColorGradingUsingLUTsShaderVertex_ : undefined;
const ColorGradingUsingLUTsShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? ColorGradingUsingLUTsShaderFragment_ : undefined;

/**
 * The full screen material type that grades the colors of a texture with a lookup table texture (a 256x16 strip of
 * 16 slices). WebGL2 only.
 *
 * ```ts
 * const material = ColorGradingUsingLUTs.create(engine);
 * material.params.baseColorTexture = renderTargetTexture;
 * material.params.lookupTableTexture = { texture: lut, sampler: nearestClampSampler };
 * ```
 */
export const ColorGradingUsingLUTs = /* @__PURE__ */ defineMaterialType({
  name: 'ColorGradingUsingLUTs',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: ColorGradingUsingLUTsShaderVertex, pixel: ColorGradingUsingLUTsShaderFragment },
    webgpu: { vertex: undefined, pixel: undefined },
  }),
  features: {},
  params: {
    baseColorTexture: param.texture2d('black', { slot: 1 }),
    lookupTableTexture: param.texture2d('black', { slot: 2 }),
  },
});

/** The ColorGradingUsingLUTs material type's schema type. */
export type ColorGradingUsingLUTsMaterialType = typeof ColorGradingUsingLUTs;
