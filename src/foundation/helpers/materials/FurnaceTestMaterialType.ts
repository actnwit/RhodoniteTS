import FurnaceTestShaderFragment_ from '../../../webgl/shaderity_shaders/FurnaceTestShader/FurnaceTestShader.frag';
import FurnaceTestShaderVertex_ from '../../../webgl/shaderity_shaders/FurnaceTestShader/FurnaceTestShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const FurnaceTestShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? FurnaceTestShaderVertex_ : undefined;
const FurnaceTestShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? FurnaceTestShaderFragment_ : undefined;

/**
 * The full screen material type of the white furnace test, which checks the energy conservation of the PBR BRDF.
 * WebGL2 only.
 *
 * ```ts
 * const material = FurnaceTest.create(engine);
 * material.params.screenInfo = [width, height];
 * material.params.g_type = 3;
 * ```
 */
export const FurnaceTest = /* @__PURE__ */ defineMaterialType({
  name: 'FurnaceTest',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: FurnaceTestShaderVertex, pixel: FurnaceTestShaderFragment },
    webgpu: { vertex: undefined, pixel: undefined },
  }),
  features: {},
  params: {
    debugView: param.i32(0, { min: 0, max: 1, step: 1 }),
    disable_fresnel: param.i32(0, { min: 0, max: 1, step: 1 }),
    f0: param.f32(1, { min: 0, max: 1, step: 0.001 }),
    g_type: param.i32(0, { min: 0, max: 3, step: 1 }),
    mode: param.i32(0, { min: 0, max: 1, step: 1 }),
    screenInfo: param.vec2([0, 0], { hidden: true, min: 0, max: Number.MAX_SAFE_INTEGER, step: 0.001 }),
    metallicRoughnessFactor: param.vec2([1, 1], { min: 0, max: 2, step: 0.001 }),
    metallicRoughnessTexture: param.texture2d('white', { slot: 1 }),
  },
});

/** The FurnaceTest material type's schema type. */
export type FurnaceTestMaterialType = typeof FurnaceTest;
