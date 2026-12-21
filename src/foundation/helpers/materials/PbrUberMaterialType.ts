import pbrSingleShaderFragment_ from '../../../webgl/shaderity_shaders/PbrSingleShader/PbrSingleShader.frag';
import pbrSingleShaderVertex_ from '../../../webgl/shaderity_shaders/PbrSingleShader/PbrSingleShader.vert';
import pbrSingleShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/PbrSingleShader/PbrSingleShader.frag';
import pbrSingleShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/PbrSingleShader/PbrSingleShader.vert';
import type { Material } from '../../materials/core/Material';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { type GltfMaterialBindings, getGltfMaterialBindings } from '../../materials/schema/GltfMaterialBindings';
import { param } from '../../materials/schema/MaterialParams';
import { gltfAlphaCutoff, iblEnvironmentTextureParams, shadowMapParams } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const pbrSingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? pbrSingleShaderFragment_ : undefined;
const pbrSingleShaderVertex = typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? pbrSingleShaderVertex_ : undefined;
const pbrSingleShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? pbrSingleShaderFragmentWebGpu_ : undefined;
const pbrSingleShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? pbrSingleShaderVertexWebGpu_ : undefined;

/** The ranges of the material inspector shared by many parameters. */
const unit = { min: 0, max: 1, step: 0.001 } as const;

/** The textures added by the glTF extensions start with the clamping shared sampler. */
const extensionTexture = { min: 0, sampler: 'clamp' } as const;
/** WebGPU starts the core textures with a repeating sampler. */
const coreTexture = { webgpu: { sampler: 'repeat' } } as const;

// glTF bindings: where each parameter is stored in a glTF material (see GltfParamBinding). The importer, the exporter
// and KHR_animation_pointer read them from here.

/** The path of a KHR_materials_* extension object. */
const extension = (name: string) => `/extensions/KHR_materials_${name}`;

/**
 * The binding of a KHR_materials_* property, with the glTF default (written by the importer when the property is
 * omitted, omitted by the exporter) and the range glTF allows.
 */
const extensionFactor = (
  name: string,
  property: string,
  gltfDefault: number | readonly number[],
  range: { readonly minimum?: number; readonly exclusiveMinimum?: number } = {}
) => ({
  pointer: `${extension(name)}/${property}`,
  default: gltfDefault,
  ...range,
});

/** The infinite attenuation distance of KHR_materials_volume, as a large finite value. */
const GLTF_INFINITE_DISTANCE = 1e20;

// The glTF paths of the textureInfo objects. A texture declares the bindings of its texture coordinate set and its
// KHR_texture_transform with `textureInfo`.
const baseColorTex = '/pbrMetallicRoughness/baseColorTexture';
const metallicRoughnessTex = '/pbrMetallicRoughness/metallicRoughnessTexture';
const normalTex = '/normalTexture';
const occlusionTex = '/occlusionTexture';
const emissiveTex = '/emissiveTexture';
const clearcoatTex = `${extension('clearcoat')}/clearcoatTexture`;
const clearcoatRoughnessTex = `${extension('clearcoat')}/clearcoatRoughnessTexture`;
const clearcoatNormalTex = `${extension('clearcoat')}/clearcoatNormalTexture`;
const transmissionTex = `${extension('transmission')}/transmissionTexture`;
const thicknessTex = `${extension('volume')}/thicknessTexture`;
const sheenColorTex = `${extension('sheen')}/sheenColorTexture`;
const sheenRoughnessTex = `${extension('sheen')}/sheenRoughnessTexture`;
const specularTex = `${extension('specular')}/specularTexture`;
const specularColorTex = `${extension('specular')}/specularColorTexture`;
const iridescenceTex = `${extension('iridescence')}/iridescenceTexture`;
const iridescenceThicknessTex = `${extension('iridescence')}/iridescenceThicknessTexture`;
const anisotropyTex = `${extension('anisotropy')}/anisotropyTexture`;
const diffuseTransmissionTex = `${extension('diffuse_transmission')}/diffuseTransmissionTexture`;
const diffuseTransmissionColorTex = `${extension('diffuse_transmission')}/diffuseTransmissionColorTexture`;

/**
 * The PBR uber material type: glTF metallic-roughness PBR with the `KHR_materials_*` extensions as features.
 *
 * The parameters are declared here only; the shaders read them through the generated `get_<name>()` accessors.
 * WebGL2 and WebGPU declare a few parameters differently (the texture coordinate index types, the point size
 * parameters), which the per-backend overrides keep as they were.
 *
 * ```ts
 * const material = PbrUber.create(engine, { features: { clearcoat: true } });
 * material.params.baseColorFactor = [1, 0.5, 0, 1];
 * material.params.clearcoatFactor = 1; // a type error without `clearcoat: true`
 * ```
 */
export const PbrUber = /* @__PURE__ */ defineMaterialType({
  name: 'PbrUber',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: pbrSingleShaderVertex, pixel: pbrSingleShaderFragment },
    webgpu: { vertex: pbrSingleShaderVertexWebGpu, pixel: pbrSingleShaderFragmentWebGpu },
  }),
  defines: ['RN_USE_PBR'],
  features: {
    lighting: { define: 'RN_IS_LIGHTING', default: true },
    shadow: {
      define: 'RN_USE_SHADOW_MAPPING',
      default: false,
      available: engine => engine.config.maxLightNumber > 0,
    },
    skinning: { define: 'RN_IS_SKINNING', default: true },
    morphing: { define: 'RN_IS_MORPHING', default: true },
    normalTexture: { define: 'RN_USE_NORMAL_TEXTURE', default: true },
    occlusion: { define: 'RN_USE_OCCLUSION_TEXTURE', default: false },
    emissive: { define: 'RN_USE_EMISSIVE_TEXTURE', default: false },
    clearcoat: { define: 'RN_USE_CLEARCOAT', default: false },
    transmission: { define: 'RN_USE_TRANSMISSION', default: false },
    volume: { define: 'RN_USE_VOLUME', default: false },
    sheen: {
      define: 'RN_USE_SHEEN',
      default: false,
      // The LUT image is loaded on demand so applications without sheen never download it.
      onEnable: engine => engine.dummyTextures.requestSheenLutTexture(),
    },
    specular: { define: 'RN_USE_SPECULAR', default: false },
    iridescence: { define: 'RN_USE_IRIDESCENCE', default: false },
    anisotropy: { define: 'RN_USE_ANISOTROPY', default: false },
    dispersion: { define: 'RN_USE_DISPERSION', default: false },
    emissiveStrength: { define: 'RN_USE_EMISSIVE_STRENGTH', default: false },
    diffuseTransmission: { define: 'RN_USE_DIFFUSE_TRANSMISSION', default: false },
    // The textures of the extensions, each a feature, so that a material samples only the textures it has (the glTF
    // importer enables those of the glTF material): a device allows few textures per shader stage. Without its
    // texture, the shader uses the value of the fallback texture.
    clearcoatTexture: { define: 'RN_USE_CLEARCOAT_TEXTURE', default: true, requires: 'clearcoat' },
    clearcoatRoughnessTexture: { define: 'RN_USE_CLEARCOAT_ROUGHNESS_TEXTURE', default: true, requires: 'clearcoat' },
    clearcoatNormalTexture: { define: 'RN_USE_CLEARCOAT_NORMAL_TEXTURE', default: true, requires: 'clearcoat' },
    transmissionTexture: { define: 'RN_USE_TRANSMISSION_TEXTURE', default: true, requires: 'transmission' },
    thicknessTexture: { define: 'RN_USE_THICKNESS_TEXTURE', default: true, requires: 'volume' },
    sheenColorTexture: { define: 'RN_USE_SHEEN_COLOR_TEXTURE', default: true, requires: 'sheen' },
    sheenRoughnessTexture: { define: 'RN_USE_SHEEN_ROUGHNESS_TEXTURE', default: true, requires: 'sheen' },
    specularTexture: { define: 'RN_USE_SPECULAR_TEXTURE', default: true, requires: 'specular' },
    specularColorTexture: { define: 'RN_USE_SPECULAR_COLOR_TEXTURE', default: true, requires: 'specular' },
    iridescenceTexture: { define: 'RN_USE_IRIDESCENCE_TEXTURE', default: true, requires: 'iridescence' },
    iridescenceThicknessTexture: {
      define: 'RN_USE_IRIDESCENCE_THICKNESS_TEXTURE',
      default: true,
      requires: 'iridescence',
    },
    anisotropyTexture: { define: 'RN_USE_ANISOTROPY_TEXTURE', default: true, requires: 'anisotropy' },
    diffuseTransmissionTexture: {
      define: 'RN_USE_DIFFUSE_TRANSMISSION_TEXTURE',
      default: true,
      requires: 'diffuseTransmission',
    },
    diffuseTransmissionColorTexture: {
      define: 'RN_USE_DIFFUSE_TRANSMISSION_COLOR_TEXTURE',
      default: true,
      requires: 'diffuseTransmission',
    },
  },
  flags: { lighting: 'lighting', skinning: 'skinning', morphing: 'morphing' },
  params: {
    // Vertex shader (WebGL2 only)
    pointSize: param.f32(30, { stage: 'vertex', solo: true, backends: ['webgl'], min: 0, max: 100, step: 0.1 }),
    pointDistanceAttenuation: param.vec3([0.0, 0.1, 0.01], {
      stage: 'vertex',
      solo: true,
      backends: ['webgl'],
      min: 0,
      max: 1,
      step: 0.001,
    }),
    lightIndex: param.i32(0, {
      when: 'shadow',
      stage: 'vertex',
      owner: 'engine',
      backends: ['webgl'],
      hidden: true,
      min: 0,
      max: 1023,
      step: 1,
    }),

    // Output
    wireframe: param.vec3([0, 0, 1], unit),
    isOutputHDR: param.bool(false, { backends: ['webgl'], min: 0, max: 1, step: 1 }),
    makeOutputSrgb: param.bool(true, { min: 0, max: 1, step: 1 }),

    // Base color
    baseColorFactor: param.vec4([1, 1, 1, 1], { ...unit, gltf: '/pbrMetallicRoughness/baseColorFactor' }),
    baseColorTexture: param.texture2d('white', {
      ...coreTexture,
      gltf: baseColorTex,
      textureInfo: true,
      colorSpace: 'srgb',
    }),

    // Metallic roughness
    metallicFactor: param.f32(1, { ...unit, gltf: { pointer: '/pbrMetallicRoughness/metallicFactor', default: 1 } }),
    roughnessFactor: param.f32(1, { ...unit, gltf: { pointer: '/pbrMetallicRoughness/roughnessFactor', default: 1 } }),
    metallicRoughnessTexture: param.texture2d('white', {
      ...coreTexture,
      gltf: metallicRoughnessTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),

    // Image-based lighting: the environment of the render pass
    ...iblEnvironmentTextureParams,
    inverseEnvironment: param.bool(false, { min: 0, max: 1, step: 1 }),
    ior: param.f32(1.5, { min: 1, max: 2.5, step: 0.001, gltf: extensionFactor('ior', 'ior', 1.5, { minimum: 1 }) }),

    // Normal
    normalTexture: param.texture2d('black', {
      ...coreTexture,
      when: 'normalTexture',
      gltf: normalTex,
      textureInfo: { when: 'always' },
      colorSpace: 'linear',
    }),
    normalScale: param.f32(1, {
      when: 'normalTexture',
      min: 0,
      max: 2,
      step: 0.01,
      gltf: `${normalTex}/scale`,
    }),

    // Occlusion
    occlusionTexture: param.texture2d('white', {
      ...coreTexture,
      when: 'occlusion',
      gltf: occlusionTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),
    occlusionStrength: param.f32(1, { ...unit, when: 'occlusion', gltf: `${occlusionTex}/strength` }),

    // Emissive
    emissiveTexture: param.texture2d('white', {
      ...coreTexture,
      when: 'emissive',
      gltf: emissiveTex,
      textureInfo: true,
      colorSpace: 'srgb',
    }),
    emissiveFactor: param.vec3([0, 0, 0], { ...unit, gltf: '/emissiveFactor' }),
    emissiveStrength: param.f32(1, {
      when: 'emissiveStrength',
      min: 0,
      max: 100,
      step: 0.01,
      gltf: extensionFactor('emissive_strength', 'emissiveStrength', 1, { minimum: 0 }),
    }),

    // KHR_materials_clearcoat
    clearcoatFactor: param.f32(0, {
      ...unit,
      when: 'clearcoat',
      gltf: extensionFactor('clearcoat', 'clearcoatFactor', 0),
    }),
    clearcoatRoughnessFactor: param.f32(0, {
      ...unit,
      when: 'clearcoat',
      gltf: extensionFactor('clearcoat', 'clearcoatRoughnessFactor', 0),
    }),
    clearcoatTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'clearcoatTexture',
      gltf: clearcoatTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),
    clearcoatRoughnessTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'clearcoatRoughnessTexture',
      gltf: clearcoatRoughnessTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),
    clearcoatNormalTexture: param.texture2d('blue', {
      ...extensionTexture,
      when: 'clearcoatNormalTexture',
      gltf: clearcoatNormalTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),

    // KHR_materials_transmission
    transmissionFactor: param.f32(0, {
      ...unit,
      when: 'transmission',
      gltf: extensionFactor('transmission', 'transmissionFactor', 0),
    }),
    transmissionTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'transmissionTexture',
      gltf: transmissionTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),
    backBufferTexture: param.texture2d('black', { ...extensionTexture, when: 'transmission', owner: 'engine' }),

    // KHR_materials_volume (the transmission shading reads the thickness as well)
    thicknessFactor: param.f32(0, {
      when: ['volume', 'transmission'],
      min: 0,
      max: 10,
      step: 0.001,
      gltf: extensionFactor('volume', 'thicknessFactor', 0),
    }),
    thicknessTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'thicknessTexture',
      gltf: thicknessTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),
    attenuationDistance: param.f32(0.000001, {
      when: ['volume', 'transmission'],
      min: 0,
      max: 100,
      step: 0.000001,
      gltf: extensionFactor('volume', 'attenuationDistance', GLTF_INFINITE_DISTANCE, { exclusiveMinimum: 0 }),
    }),
    attenuationColor: param.vec3([1, 1, 1], {
      ...unit,
      when: ['volume', 'transmission'],
      gltf: extensionFactor('volume', 'attenuationColor', [1, 1, 1]),
    }),

    // KHR_materials_sheen
    sheenColorFactor: param.vec3([0, 0, 0], {
      ...unit,
      when: 'sheen',
      gltf: extensionFactor('sheen', 'sheenColorFactor', [0, 0, 0]),
    }),
    sheenRoughnessFactor: param.f32(0, {
      ...unit,
      when: 'sheen',
      gltf: extensionFactor('sheen', 'sheenRoughnessFactor', 0),
    }),
    sheenColorTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'sheenColorTexture',
      gltf: sheenColorTex,
      textureInfo: true,
      colorSpace: 'srgb',
    }),
    sheenRoughnessTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'sheenRoughnessTexture',
      gltf: sheenRoughnessTex,
      textureInfo: true,
    }),
    sheenLutTexture: param.texture2d('sheenLut', { ...extensionTexture, when: 'sheen', owner: 'engine' }),
    sheenEnvTexture: param.textureCube('blackCube', {
      ...extensionTexture,
      when: 'sheen',
      owner: 'engine',
      internal: true,
    }),

    // KHR_materials_specular
    specularFactor: param.f32(1, { ...unit, when: 'specular', gltf: extensionFactor('specular', 'specularFactor', 1) }),
    specularColorFactor: param.vec3([1, 1, 1], {
      when: 'specular',
      min: 0,
      max: 2,
      step: 0.001,
      gltf: extensionFactor('specular', 'specularColorFactor', [1, 1, 1]),
    }),
    specularTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'specularTexture',
      gltf: specularTex,
      textureInfo: true,
    }),
    specularColorTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'specularColorTexture',
      gltf: specularColorTex,
      textureInfo: true,
      colorSpace: 'srgb',
    }),

    // KHR_materials_iridescence
    iridescenceFactor: param.f32(0, {
      ...unit,
      when: 'iridescence',
      gltf: extensionFactor('iridescence', 'iridescenceFactor', 0),
    }),
    iridescenceIor: param.f32(1.3, {
      when: 'iridescence',
      min: 1,
      max: 2.5,
      step: 0.001,
      gltf: extensionFactor('iridescence', 'iridescenceIor', 1.3, { minimum: 1 }),
    }),
    iridescenceThicknessMinimum: param.f32(100, {
      when: 'iridescence',
      min: 0,
      max: 1000,
      step: 1,
      gltf: extensionFactor('iridescence', 'iridescenceThicknessMinimum', 100),
    }),
    iridescenceThicknessMaximum: param.f32(400, {
      when: 'iridescence',
      min: 0,
      max: 1000,
      step: 1,
      gltf: extensionFactor('iridescence', 'iridescenceThicknessMaximum', 400),
    }),
    iridescenceTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'iridescenceTexture',
      gltf: iridescenceTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),
    iridescenceThicknessTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'iridescenceThicknessTexture',
      gltf: iridescenceThicknessTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),

    // KHR_materials_anisotropy
    anisotropyStrength: param.f32(0, {
      ...unit,
      when: 'anisotropy',
      gltf: extensionFactor('anisotropy', 'anisotropyStrength', 0),
    }),
    anisotropyRotation: param.vec2([1, 0], {
      when: 'anisotropy',
      min: -1,
      max: 1,
      step: 0.001,
      gltf: { ...extensionFactor('anisotropy', 'anisotropyRotation', 0), encoding: 'angleToDirection' },
    }),
    anisotropyTexture: param.texture2d('anisotropy', {
      ...extensionTexture,
      when: 'anisotropyTexture',
      gltf: anisotropyTex,
      textureInfo: true,
      colorSpace: 'linear',
    }),

    // KHR_materials_diffuse_transmission
    diffuseTransmissionFactor: param.f32(0, {
      ...unit,
      when: 'diffuseTransmission',
      gltf: extensionFactor('diffuse_transmission', 'diffuseTransmissionFactor', 0),
    }),
    diffuseTransmissionColorFactor: param.vec3([1, 1, 1], {
      ...unit,
      when: 'diffuseTransmission',
      gltf: extensionFactor('diffuse_transmission', 'diffuseTransmissionColorFactor', [1, 1, 1]),
    }),
    diffuseTransmissionTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'diffuseTransmissionTexture',
      gltf: diffuseTransmissionTex,
      textureInfo: true,
    }),
    diffuseTransmissionColorTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'diffuseTransmissionColorTexture',
      gltf: diffuseTransmissionColorTex,
      textureInfo: true,
      colorSpace: 'srgb',
    }),

    // KHR_materials_dispersion
    dispersion: param.f32(0, {
      when: 'dispersion',
      min: 0,
      max: 10,
      step: 0.01,
      gltf: extensionFactor('dispersion', 'dispersion', 0, { minimum: 0 }),
    }),

    // Alpha
    // Applies to alpha mode MASK only, so the importer and the exporter handle it with the alpha mode.
    alphaCutoff: param.f32(0.01, { ...unit, gltf: gltfAlphaCutoff }),

    // Shadow maps (written by the shadow system)
    ...shadowMapParams,
  },
});

/** The PBR uber material type's schema type. */
export type PbrUberMaterialType = typeof PbrUber;

/**
 * Returns the glTF bindings of a material: those of its material type, or the PbrUber ones for a material without a
 * schema (node-based, MToon, ...), whose glTF parameters have the same names. The glTF importer and exporter read
 * the material parameters by name through these bindings.
 * @param material - The material
 * @returns The bindings
 */
export function getGltfMaterialBindingsOf(material: Material): GltfMaterialBindings {
  return getGltfMaterialBindings(material._materialType?.schema ?? PbrUber.schema);
}
