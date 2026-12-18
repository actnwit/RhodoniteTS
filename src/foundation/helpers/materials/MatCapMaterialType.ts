import MatCapShaderFragment_ from '../../../webgl/shaderity_shaders/MatCapShader/MatCapShader.frag';
import MatCapShaderVertex_ from '../../../webgl/shaderity_shaders/MatCapShader/MatCapShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { pointCloudParams, unitRange } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const MatCapShaderVertex = typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? MatCapShaderVertex_ : undefined;
const MatCapShaderFragment = typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? MatCapShaderFragment_ : undefined;

/**
 * The MatCap (material capture) material type: it shades with a texture of a lit sphere, looked up by the view-space
 * normal. WebGL2 only.
 *
 * ```ts
 * const material = MatCap.create(engine, { features: { skinning: true } });
 * material.params.matCapTexture = texture;
 * ```
 */
export const MatCap = /* @__PURE__ */ defineMaterialType({
  name: 'MatCap',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: MatCapShaderVertex, pixel: MatCapShaderFragment },
    webgpu: { vertex: undefined, pixel: undefined },
  }),
  features: {
    skinning: { define: 'RN_IS_SKINNING', default: false },
  },
  flags: { skinning: 'skinning' },
  params: {
    wireframe: param.vec3([0, 0, 1], unitRange),
    ...pointCloudParams,
    matCapTexture: param.texture2d('black', { slot: 1 }),
  },
});

/** The MatCap material type's schema type. */
export type MatCapMaterialType = typeof MatCap;
