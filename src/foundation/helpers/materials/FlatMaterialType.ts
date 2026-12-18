import FlatSingleShaderFragment_ from '../../../webgl/shaderity_shaders/FlatSingleShader/FlatSingleShader.frag';
import FlatSingleShaderVertex_ from '../../../webgl/shaderity_shaders/FlatSingleShader/FlatSingleShader.vert';
import FlatSingleShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/FlatSingleShader/FlatSingleShader.frag';
import FlatSingleShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/FlatSingleShader/FlatSingleShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import {
  gltfAlphaCutoff,
  gltfTextureInfo,
  transformOffsetRange,
  transformRotationRange,
  transformScaleRange,
  unitRange,
} from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const FlatSingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? FlatSingleShaderFragment_ : undefined;
const FlatSingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? FlatSingleShaderVertex_ : undefined;
const FlatSingleShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? FlatSingleShaderFragmentWebGpu_ : undefined;
const FlatSingleShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? FlatSingleShaderVertexWebGpu_ : undefined;

const diffuseColorTex = gltfTextureInfo('/pbrMetallicRoughness/baseColorTexture');

/**
 * The flat material type: an unlit diffuse color, stored as the glTF base color.
 *
 * ```ts
 * const material = Flat.create(engine);
 * material.params.diffuseColorFactor = [1, 0, 0, 1];
 * ```
 */
export const Flat = /* @__PURE__ */ defineMaterialType({
  name: 'Flat',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: FlatSingleShaderVertex, pixel: FlatSingleShaderFragment },
    webgpu: { vertex: FlatSingleShaderVertexWebGpu, pixel: FlatSingleShaderFragmentWebGpu },
  }),
  // The shaders read the skinning attributes whether or not the material is skinned.
  defines: ['RN_IS_SKINNING'],
  features: {
    skinning: { default: true },
    morphing: { default: false },
  },
  flags: { skinning: 'skinning', morphing: 'morphing' },
  params: {
    // Vertex shader (WebGL2 only)
    pointSize: param.f32(30, { stage: 'vertex', backends: ['webgl'], min: 0, max: 100, step: 0.1 }),
    pointDistanceAttenuation: param.vec3([0.0, 0.1, 0.01], { stage: 'vertex', backends: ['webgl'], ...unitRange }),

    shadingModel: param.i32(0, { backends: ['webgl'], min: 0, max: 3, step: 1 }),
    alphaCutoff: param.f32(0.01, { backends: ['webgl'], ...unitRange, gltf: gltfAlphaCutoff }),
    diffuseColorFactor: param.vec4([1, 1, 1, 1], { ...unitRange, gltf: '/pbrMetallicRoughness/baseColorFactor' }),
    diffuseColorTexture: param.texture2d('white', { slot: 1, gltf: diffuseColorTex.texture }),
    normalTexture: param.texture2d('blue', { slot: 2, backends: ['webgl'] }),
    diffuseColorTextureTransformScale: param.vec2([1, 1], { ...transformScaleRange, gltf: diffuseColorTex.scale }),
    diffuseColorTextureTransformOffset: param.vec2([0, 0], { ...transformOffsetRange, gltf: diffuseColorTex.offset }),
    diffuseColorTextureRotation: param.f32(0, { ...transformRotationRange, gltf: diffuseColorTex.rotation }),
  },
});

/** The flat material type's schema type. */
export type FlatMaterialType = typeof Flat;
