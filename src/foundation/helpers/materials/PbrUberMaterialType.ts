import pbrSingleShaderFragment_ from '../../../webgl/shaderity_shaders/PbrSingleShader/PbrSingleShader.frag';
import pbrSingleShaderVertex_ from '../../../webgl/shaderity_shaders/PbrSingleShader/PbrSingleShader.vert';
import pbrSingleShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/PbrSingleShader/PbrSingleShader.frag';
import pbrSingleShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/PbrSingleShader/PbrSingleShader.vert';
import type { Material } from '../../materials/core/Material';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { type GltfMaterialBindings, getGltfMaterialBindings } from '../../materials/schema/GltfMaterialBindings';
import { param } from '../../materials/schema/MaterialParams';
import type { Engine } from '../../system/Engine';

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
const texcoordIndex = { min: 0, max: 7, step: 1 } as const;
const transformScale = { min: 0, max: 10, step: 0.001 } as const;
const transformOffset = { min: -10, max: 10, step: 0.001 } as const;
const transformRotation = { min: -6.2832, max: 6.2832, step: 0.001 } as const;

/** The textures added by the glTF extensions start with the clamping shared sampler and a free slot. */
const extensionTexture = { min: 0, sampler: 'clamp' } as const;
/** The core textures have fixed slots, and WebGPU starts them with a repeating sampler. */
const coreTexture = (slot: number) => ({ slot, webgpu: { sampler: 'repeat' } }) as const;

const maxLightNumber = (engine: Engine) => engine.config.maxLightNumber;

// glTF bindings: where each parameter is stored in a glTF material (see GltfParamBinding). The importer, the exporter
// and KHR_animation_pointer read them from here.

const KHR_TEXTURE_TRANSFORM = '/extensions/KHR_texture_transform';

/** The bindings of a textureInfo object: the texture, its texture coordinate set and its KHR_texture_transform. */
const gltfTexture = (path: string) =>
  ({
    texture: path,
    texCoord: `${path}/texCoord`,
    scale: { pointer: `${path}${KHR_TEXTURE_TRANSFORM}/scale`, default: [1, 1] },
    offset: { pointer: `${path}${KHR_TEXTURE_TRANSFORM}/offset`, default: [0, 0] },
    rotation: { pointer: `${path}${KHR_TEXTURE_TRANSFORM}/rotation`, default: 0 },
  }) as const;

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

const baseColorTex = gltfTexture('/pbrMetallicRoughness/baseColorTexture');
const metallicRoughnessTex = gltfTexture('/pbrMetallicRoughness/metallicRoughnessTexture');
const normalTex = gltfTexture('/normalTexture');
const occlusionTex = gltfTexture('/occlusionTexture');
const emissiveTex = gltfTexture('/emissiveTexture');
const clearcoatTex = gltfTexture(`${extension('clearcoat')}/clearcoatTexture`);
const clearcoatRoughnessTex = gltfTexture(`${extension('clearcoat')}/clearcoatRoughnessTexture`);
const clearcoatNormalTex = gltfTexture(`${extension('clearcoat')}/clearcoatNormalTexture`);
const transmissionTex = gltfTexture(`${extension('transmission')}/transmissionTexture`);
const thicknessTex = gltfTexture(`${extension('volume')}/thicknessTexture`);
const sheenColorTex = gltfTexture(`${extension('sheen')}/sheenColorTexture`);
const sheenRoughnessTex = gltfTexture(`${extension('sheen')}/sheenRoughnessTexture`);
const specularTex = gltfTexture(`${extension('specular')}/specularTexture`);
const specularColorTex = gltfTexture(`${extension('specular')}/specularColorTexture`);
const iridescenceTex = gltfTexture(`${extension('iridescence')}/iridescenceTexture`);
const iridescenceThicknessTex = gltfTexture(`${extension('iridescence')}/iridescenceThicknessTexture`);
const anisotropyTex = gltfTexture(`${extension('anisotropy')}/anisotropyTexture`);
const diffuseTransmissionTex = gltfTexture(`${extension('diffuse_transmission')}/diffuseTransmissionTexture`);
const diffuseTransmissionColorTex = gltfTexture(`${extension('diffuse_transmission')}/diffuseTransmissionColorTexture`);

/**
 * The PBR uber material type: glTF metallic-roughness PBR with the `KHR_materials_*` extensions as features.
 *
 * The parameters are declared here only; the shaders read them through the generated `get_<name>()` accessors.
 * WebGL2 and WebGPU declare a few parameters differently (the texture coordinate index types, the environment cube
 * map slots, the point size parameters), which the per-backend overrides keep as they were.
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
    baseColorTexture: param.texture2d('white', { ...coreTexture(1), gltf: baseColorTex.texture }),
    baseColorTextureTransformScale: param.vec2([1, 1], { ...transformScale, gltf: baseColorTex.scale }),
    baseColorTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, gltf: baseColorTex.offset }),
    baseColorTextureTransformRotation: param.f32(0, { ...transformRotation, gltf: baseColorTex.rotation }),
    baseColorTexcoordIndex: param.i32(0, { ...texcoordIndex, webgpu: { kind: 'f32' }, gltf: baseColorTex.texCoord }),

    // Metallic roughness
    metallicFactor: param.f32(1, { ...unit, gltf: { pointer: '/pbrMetallicRoughness/metallicFactor', default: 1 } }),
    roughnessFactor: param.f32(1, { ...unit, gltf: { pointer: '/pbrMetallicRoughness/roughnessFactor', default: 1 } }),
    metallicRoughnessTexture: param.texture2d('white', { ...coreTexture(2), gltf: metallicRoughnessTex.texture }),
    metallicRoughnessTextureTransformScale: param.vec2([1, 1], { ...transformScale, gltf: metallicRoughnessTex.scale }),
    metallicRoughnessTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      gltf: metallicRoughnessTex.offset,
    }),
    metallicRoughnessTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      gltf: metallicRoughnessTex.rotation,
    }),
    metallicRoughnessTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      webgpu: { kind: 'f32' },
      gltf: metallicRoughnessTex.texCoord,
    }),

    // Image-based lighting: the environment of the render pass
    diffuseEnvTexture: param.textureCube('blackCube', {
      owner: 'engine',
      webgl: { slot: 6, internal: true },
      webgpu: { slot: 17, sampler: 'repeat' },
    }),
    specularEnvTexture: param.textureCube('blackCube', {
      owner: 'engine',
      webgl: { slot: 7, internal: true },
      webgpu: { slot: 18, sampler: 'repeat' },
    }),
    inverseEnvironment: param.bool(false, { min: 0, max: 1, step: 1 }),
    ior: param.f32(1.5, { min: 1, max: 2.5, step: 0.001, gltf: extensionFactor('ior', 'ior', 1.5, { minimum: 1 }) }),

    // Normal
    normalTexture: param.texture2d('black', { ...coreTexture(3), when: 'normalTexture', gltf: normalTex.texture }),
    normalScale: param.f32(1, {
      when: 'normalTexture',
      min: 0,
      max: 2,
      step: 0.01,
      gltf: `${normalTex.texture}/scale`,
    }),
    normalTextureTransformScale: param.vec2([1, 1], { ...transformScale, gltf: normalTex.scale }),
    normalTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, gltf: normalTex.offset }),
    normalTextureTransformRotation: param.f32(0, { ...transformRotation, gltf: normalTex.rotation }),
    normalTexcoordIndex: param.i32(0, { ...texcoordIndex, webgpu: { kind: 'f32' }, gltf: normalTex.texCoord }),

    // Occlusion
    occlusionTexture: param.texture2d('white', { ...coreTexture(4), when: 'occlusion', gltf: occlusionTex.texture }),
    occlusionTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'occlusion',
      webgpu: { kind: 'u32' },
      gltf: occlusionTex.texCoord,
    }),
    occlusionTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'occlusion',
      gltf: occlusionTex.scale,
    }),
    occlusionTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'occlusion',
      gltf: occlusionTex.offset,
    }),
    occlusionTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'occlusion',
      gltf: occlusionTex.rotation,
    }),
    occlusionStrength: param.f32(1, { ...unit, when: 'occlusion', gltf: `${occlusionTex.texture}/strength` }),

    // Emissive
    emissiveTexture: param.texture2d('white', { ...coreTexture(5), when: 'emissive', gltf: emissiveTex.texture }),
    emissiveTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'emissive',
      webgpu: { kind: 'u32' },
      gltf: emissiveTex.texCoord,
    }),
    emissiveTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'emissive', gltf: emissiveTex.scale }),
    emissiveTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'emissive',
      gltf: emissiveTex.offset,
    }),
    emissiveTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'emissive',
      gltf: emissiveTex.rotation,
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
    clearcoatTexture: param.texture2d('white', { ...extensionTexture, when: 'clearcoat', gltf: clearcoatTex.texture }),
    clearcoatRoughnessTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'clearcoat',
      gltf: clearcoatRoughnessTex.texture,
    }),
    clearcoatNormalTexture: param.texture2d('blue', {
      ...extensionTexture,
      when: 'clearcoat',
      gltf: clearcoatNormalTex.texture,
    }),
    clearcoatTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'clearcoat',
      gltf: clearcoatTex.scale,
    }),
    clearcoatTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'clearcoat',
      gltf: clearcoatTex.offset,
    }),
    clearcoatTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'clearcoat',
      gltf: clearcoatTex.rotation,
    }),
    clearcoatRoughnessTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'clearcoat',
      gltf: clearcoatRoughnessTex.scale,
    }),
    clearcoatRoughnessTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'clearcoat',
      gltf: clearcoatRoughnessTex.offset,
    }),
    clearcoatRoughnessTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'clearcoat',
      gltf: clearcoatRoughnessTex.rotation,
    }),
    clearcoatNormalTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'clearcoat',
      gltf: clearcoatNormalTex.scale,
    }),
    clearcoatNormalTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'clearcoat',
      gltf: clearcoatNormalTex.offset,
    }),
    clearcoatNormalTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'clearcoat',
      gltf: clearcoatNormalTex.rotation,
    }),
    clearcoatTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'clearcoat',
      webgpu: { kind: 'u32' },
      gltf: clearcoatTex.texCoord,
    }),
    clearcoatRoughnessTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'clearcoat',
      webgpu: { kind: 'u32' },
      gltf: clearcoatRoughnessTex.texCoord,
    }),
    clearcoatNormalTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'clearcoat',
      webgpu: { kind: 'u32' },
      gltf: clearcoatNormalTex.texCoord,
    }),

    // KHR_materials_transmission
    transmissionFactor: param.f32(0, {
      ...unit,
      when: 'transmission',
      gltf: extensionFactor('transmission', 'transmissionFactor', 0),
    }),
    transmissionTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'transmission',
      gltf: transmissionTex.texture,
    }),
    backBufferTexture: param.texture2d('black', { ...extensionTexture, when: 'transmission', owner: 'engine' }),
    transmissionTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'transmission',
      gltf: transmissionTex.scale,
    }),
    transmissionTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'transmission',
      gltf: transmissionTex.offset,
    }),
    transmissionTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'transmission',
      gltf: transmissionTex.rotation,
    }),
    transmissionTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'transmission',
      webgpu: { kind: 'u32' },
      gltf: transmissionTex.texCoord,
    }),

    // KHR_materials_volume (the transmission shading reads the thickness as well)
    thicknessFactor: param.f32(0, {
      when: ['volume', 'transmission'],
      min: 0,
      max: 10,
      step: 0.001,
      gltf: extensionFactor('volume', 'thicknessFactor', 0),
    }),
    thicknessTexture: param.texture2d('white', { ...extensionTexture, when: 'volume', gltf: thicknessTex.texture }),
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
    thicknessTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: ['volume', 'transmission'],
      gltf: thicknessTex.scale,
    }),
    thicknessTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: ['volume', 'transmission'],
      gltf: thicknessTex.offset,
    }),
    thicknessTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: ['volume', 'transmission'],
      gltf: thicknessTex.rotation,
    }),
    thicknessTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: ['volume', 'transmission'],
      webgpu: { kind: 'u32' },
      gltf: thicknessTex.texCoord,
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
    sheenColorTexture: param.texture2d('white', { ...extensionTexture, when: 'sheen', gltf: sheenColorTex.texture }),
    sheenRoughnessTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'sheen',
      gltf: sheenRoughnessTex.texture,
    }),
    sheenLutTexture: param.texture2d('sheenLut', { ...extensionTexture, when: 'sheen', owner: 'engine' }),
    sheenEnvTexture: param.textureCube('blackCube', {
      ...extensionTexture,
      when: 'sheen',
      owner: 'engine',
      internal: true,
    }),
    sheenColorTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'sheen',
      gltf: sheenColorTex.scale,
    }),
    sheenColorTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'sheen',
      gltf: sheenColorTex.offset,
    }),
    sheenColorTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'sheen',
      gltf: sheenColorTex.rotation,
    }),
    sheenColorTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'sheen',
      webgpu: { kind: 'u32' },
      gltf: sheenColorTex.texCoord,
    }),
    sheenRoughnessTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'sheen',
      gltf: sheenRoughnessTex.scale,
    }),
    sheenRoughnessTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'sheen',
      gltf: sheenRoughnessTex.offset,
    }),
    sheenRoughnessTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'sheen',
      gltf: sheenRoughnessTex.rotation,
    }),
    sheenRoughnessTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'sheen',
      webgpu: { kind: 'u32' },
      gltf: sheenRoughnessTex.texCoord,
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
    specularTexture: param.texture2d('white', { ...extensionTexture, when: 'specular', gltf: specularTex.texture }),
    specularColorTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'specular',
      gltf: specularColorTex.texture,
    }),
    specularTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'specular', gltf: specularTex.scale }),
    specularTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'specular',
      gltf: specularTex.offset,
    }),
    specularTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'specular',
      gltf: specularTex.rotation,
    }),
    specularTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'specular',
      webgpu: { kind: 'u32' },
      gltf: specularTex.texCoord,
    }),
    specularColorTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'specular',
      gltf: specularColorTex.scale,
    }),
    specularColorTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'specular',
      gltf: specularColorTex.offset,
    }),
    specularColorTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'specular',
      gltf: specularColorTex.rotation,
    }),
    specularColorTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'specular',
      webgpu: { kind: 'u32' },
      gltf: specularColorTex.texCoord,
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
      when: 'iridescence',
      gltf: iridescenceTex.texture,
    }),
    iridescenceThicknessTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'iridescence',
      gltf: iridescenceThicknessTex.texture,
    }),
    iridescenceTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'iridescence',
      gltf: iridescenceTex.scale,
    }),
    iridescenceTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'iridescence',
      gltf: iridescenceTex.offset,
    }),
    iridescenceTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'iridescence',
      gltf: iridescenceTex.rotation,
    }),
    iridescenceTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'iridescence',
      webgpu: { kind: 'u32' },
      gltf: iridescenceTex.texCoord,
    }),
    iridescenceThicknessTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'iridescence',
      gltf: iridescenceThicknessTex.scale,
    }),
    iridescenceThicknessTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'iridescence',
      gltf: iridescenceThicknessTex.offset,
    }),
    iridescenceThicknessTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'iridescence',
      gltf: iridescenceThicknessTex.rotation,
    }),
    iridescenceThicknessTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'iridescence',
      webgpu: { kind: 'u32' },
      gltf: iridescenceThicknessTex.texCoord,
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
      when: 'anisotropy',
      gltf: anisotropyTex.texture,
    }),
    anisotropyTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'anisotropy',
      gltf: anisotropyTex.scale,
    }),
    anisotropyTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'anisotropy',
      gltf: anisotropyTex.offset,
    }),
    anisotropyTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'anisotropy',
      gltf: anisotropyTex.rotation,
    }),
    anisotropyTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'anisotropy',
      webgpu: { kind: 'u32' },
      gltf: anisotropyTex.texCoord,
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
      when: 'diffuseTransmission',
      gltf: diffuseTransmissionTex.texture,
    }),
    diffuseTransmissionColorTexture: param.texture2d('white', {
      ...extensionTexture,
      when: 'diffuseTransmission',
      gltf: diffuseTransmissionColorTex.texture,
    }),
    diffuseTransmissionTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'diffuseTransmission',
      gltf: diffuseTransmissionTex.scale,
    }),
    diffuseTransmissionTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'diffuseTransmission',
      gltf: diffuseTransmissionTex.offset,
    }),
    diffuseTransmissionTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'diffuseTransmission',
      gltf: diffuseTransmissionTex.rotation,
    }),
    diffuseTransmissionTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'diffuseTransmission',
      webgpu: { kind: 'u32' },
      gltf: diffuseTransmissionTex.texCoord,
    }),
    diffuseTransmissionColorTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'diffuseTransmission',
      gltf: diffuseTransmissionColorTex.scale,
    }),
    diffuseTransmissionColorTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'diffuseTransmission',
      gltf: diffuseTransmissionColorTex.offset,
    }),
    diffuseTransmissionColorTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'diffuseTransmission',
      gltf: diffuseTransmissionColorTex.rotation,
    }),
    diffuseTransmissionColorTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'diffuseTransmission',
      webgpu: { kind: 'u32' },
      gltf: diffuseTransmissionColorTex.texCoord,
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
    alphaCutoff: param.f32(0.01, {
      ...unit,
      gltf: { pointer: '/alphaCutoff', default: 0.5, minimum: 0, import: false, export: false },
    }),

    // Shadow maps (written by the shadow system)
    depthTexture: param.texture2dArray('depthMomentArray', { ...extensionTexture, when: 'shadow', owner: 'engine' }),
    paraboloidDepthTexture: param.texture2dArray('depthMomentArray', {
      ...extensionTexture,
      when: 'shadow',
      owner: 'engine',
    }),
    depthTextureIndexList: param.i32Array(maxLightNumber, 0, {
      when: 'shadow',
      owner: 'engine',
      hidden: true,
      min: 0,
      step: 1,
    }),
    // BiasMatrix * LightProjectionMatrix * LightViewMatrix, See: http://www.opengl-tutorial.org/intermediate-tutorials/tutorial-16-shadow-mapping/#basic-shader
    depthBiasPV: param.mat4Array(maxLightNumber, 0, {
      when: 'shadow',
      owner: 'engine',
      hidden: true,
      min: 0,
      step: 0.001,
    }),
    // The paraboloid shadow map stores depth divided by a far plane. It is an array because
    // each point light with a shadow slot can use a different far plane (its effective range).
    pointLightFarPlane: param.f32Array(maxLightNumber, 1000, {
      when: 'shadow',
      owner: 'engine',
      hidden: true,
      min: 0,
      max: 10000,
      step: 1,
    }),
    pointLightShadowMapUvScale: param.f32(0.93, { when: 'shadow', owner: 'engine', hidden: true, ...unit }),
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
