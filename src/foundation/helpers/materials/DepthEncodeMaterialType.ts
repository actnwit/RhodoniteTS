import DepthEncodeSingleShaderFragment_ from '../../../webgl/shaderity_shaders/DepthEncodeSingleShader/DepthEncodeSingleShader.frag';
import DepthEncodeSingleShaderVertex_ from '../../../webgl/shaderity_shaders/DepthEncodeSingleShader/DepthEncodeSingleShader.vert';
import { DepthEncodeMaterialContent } from '../../materials/contents/DepthEncodeMaterialContent';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { depthCameraPlaneParams, pointCloudParams } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const DepthEncodeSingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DepthEncodeSingleShaderVertex_ : undefined;
const DepthEncodeSingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DepthEncodeSingleShaderFragment_ : undefined;

/**
 * The material type that encodes the depth from the camera of the render pass into the color (the classic shadow
 * map). Before a material is drawn, it reads the near and far planes of that camera. WebGL2 only.
 *
 * ```ts
 * const material = DepthEncode.create(engine, { features: { skinning: true } });
 * material.params.depthPow = 1.5;
 * ```
 */
export const DepthEncode = /* @__PURE__ */ defineMaterialType({
  name: 'DepthEncode',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: DepthEncodeSingleShaderVertex, pixel: DepthEncodeSingleShaderFragment },
    webgpu: { vertex: undefined, pixel: undefined },
  }),
  features: {
    skinning: { define: 'RN_IS_SKINNING', default: false },
  },
  flags: { skinning: 'skinning' },
  content: DepthEncodeMaterialContent,
  params: {
    ...depthCameraPlaneParams,
    isPointLight: param.bool(true, { min: 0, max: 1, step: 1 }),
    // The exponent of the encoded depth.
    depthPow: param.f32(1, { min: 1, max: 2, step: 0.01 }),
    ...pointCloudParams,
  },
});

/** The DepthEncode material type's schema type. */
export type DepthEncodeMaterialType = typeof DepthEncode;
