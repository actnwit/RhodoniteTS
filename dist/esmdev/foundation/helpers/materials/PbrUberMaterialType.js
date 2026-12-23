// src/foundation/helpers/materials/PbrUberMaterialType.ts
import pbrSingleShaderFragment_ from "../../../webgl/shaderity_shaders/PbrSingleShader/PbrSingleShader.frag.js";
import pbrSingleShaderVertex_ from "../../../webgl/shaderity_shaders/PbrSingleShader/PbrSingleShader.vert.js";
import pbrSingleShaderFragmentWebGpu_ from "../../../webgpu/shaderity_shaders/PbrSingleShader/PbrSingleShader.frag.js";
import pbrSingleShaderVertexWebGpu_ from "../../../webgpu/shaderity_shaders/PbrSingleShader/PbrSingleShader.vert.js";
import { defineMaterialType } from "../../materials/schema/defineMaterialType.js";
import { getGltfMaterialBindings } from "../../materials/schema/GltfMaterialBindings.js";
import { param } from "../../materials/schema/MaterialParams.js";
import { gltfAlphaCutoff, iblEnvironmentTextureParams, shadowMapParams } from "./commonMaterialParams.js";
var pbrSingleShaderFragment = typeof __RN_WEBGL__ === "undefined" || __RN_WEBGL__ ? pbrSingleShaderFragment_ : void 0;
var pbrSingleShaderVertex = typeof __RN_WEBGL__ === "undefined" || __RN_WEBGL__ ? pbrSingleShaderVertex_ : void 0;
var pbrSingleShaderFragmentWebGpu = typeof __RN_WEBGPU__ === "undefined" || __RN_WEBGPU__ ? pbrSingleShaderFragmentWebGpu_ : void 0;
var pbrSingleShaderVertexWebGpu = typeof __RN_WEBGPU__ === "undefined" || __RN_WEBGPU__ ? pbrSingleShaderVertexWebGpu_ : void 0;
var unit = { min: 0, max: 1, step: 1e-3 };
var extensionTexture = { min: 0, sampler: "clamp" };
var coreTexture = { webgpu: { sampler: "repeat" } };
var extension = (name) => `/extensions/KHR_materials_${name}`;
var extensionFactor = (name, property, gltfDefault, range = {}) => ({
  pointer: `${extension(name)}/${property}`,
  default: gltfDefault,
  ...range
});
var GLTF_INFINITE_DISTANCE = 1e20;
var baseColorTex = "/pbrMetallicRoughness/baseColorTexture";
var metallicRoughnessTex = "/pbrMetallicRoughness/metallicRoughnessTexture";
var normalTex = "/normalTexture";
var occlusionTex = "/occlusionTexture";
var emissiveTex = "/emissiveTexture";
var clearcoatTex = `${extension("clearcoat")}/clearcoatTexture`;
var clearcoatRoughnessTex = `${extension("clearcoat")}/clearcoatRoughnessTexture`;
var clearcoatNormalTex = `${extension("clearcoat")}/clearcoatNormalTexture`;
var transmissionTex = `${extension("transmission")}/transmissionTexture`;
var thicknessTex = `${extension("volume")}/thicknessTexture`;
var sheenColorTex = `${extension("sheen")}/sheenColorTexture`;
var sheenRoughnessTex = `${extension("sheen")}/sheenRoughnessTexture`;
var specularTex = `${extension("specular")}/specularTexture`;
var specularColorTex = `${extension("specular")}/specularColorTexture`;
var iridescenceTex = `${extension("iridescence")}/iridescenceTexture`;
var iridescenceThicknessTex = `${extension("iridescence")}/iridescenceThicknessTexture`;
var anisotropyTex = `${extension("anisotropy")}/anisotropyTexture`;
var diffuseTransmissionTex = `${extension("diffuse_transmission")}/diffuseTransmissionTexture`;
var diffuseTransmissionColorTex = `${extension("diffuse_transmission")}/diffuseTransmissionColorTexture`;
var PbrUber = /* @__PURE__ */ defineMaterialType({
  name: "PbrUber",
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: pbrSingleShaderVertex, pixel: pbrSingleShaderFragment },
    webgpu: { vertex: pbrSingleShaderVertexWebGpu, pixel: pbrSingleShaderFragmentWebGpu }
  }),
  defines: ["RN_USE_PBR"],
  features: {
    lighting: { define: "RN_IS_LIGHTING", default: true },
    shadow: {
      define: "RN_USE_SHADOW_MAPPING",
      default: false,
      available: (engine) => engine.config.maxLightNumber > 0
    },
    skinning: { define: "RN_IS_SKINNING", default: true },
    morphing: { define: "RN_IS_MORPHING", default: true },
    normalTexture: { define: "RN_USE_NORMAL_TEXTURE", default: true },
    occlusion: { define: "RN_USE_OCCLUSION_TEXTURE", default: false },
    emissive: { define: "RN_USE_EMISSIVE_TEXTURE", default: false },
    clearcoat: { define: "RN_USE_CLEARCOAT", default: false },
    transmission: { define: "RN_USE_TRANSMISSION", default: false },
    volume: { define: "RN_USE_VOLUME", default: false },
    sheen: {
      define: "RN_USE_SHEEN",
      default: false,
      // The LUT image is loaded on demand so applications without sheen never download it.
      onEnable: (engine) => engine.dummyTextures.requestSheenLutTexture()
    },
    specular: { define: "RN_USE_SPECULAR", default: false },
    iridescence: { define: "RN_USE_IRIDESCENCE", default: false },
    anisotropy: { define: "RN_USE_ANISOTROPY", default: false },
    dispersion: { define: "RN_USE_DISPERSION", default: false },
    emissiveStrength: { define: "RN_USE_EMISSIVE_STRENGTH", default: false },
    diffuseTransmission: { define: "RN_USE_DIFFUSE_TRANSMISSION", default: false },
    // The textures of the extensions, each a feature, so that a material samples only the textures it has (the glTF
    // importer enables those of the glTF material): a device allows few textures per shader stage. Without its
    // texture, the shader uses the value of the fallback texture.
    clearcoatTexture: { define: "RN_USE_CLEARCOAT_TEXTURE", default: true, requires: "clearcoat" },
    clearcoatRoughnessTexture: { define: "RN_USE_CLEARCOAT_ROUGHNESS_TEXTURE", default: true, requires: "clearcoat" },
    clearcoatNormalTexture: { define: "RN_USE_CLEARCOAT_NORMAL_TEXTURE", default: true, requires: "clearcoat" },
    transmissionTexture: { define: "RN_USE_TRANSMISSION_TEXTURE", default: true, requires: "transmission" },
    thicknessTexture: { define: "RN_USE_THICKNESS_TEXTURE", default: true, requires: "volume" },
    sheenColorTexture: { define: "RN_USE_SHEEN_COLOR_TEXTURE", default: true, requires: "sheen" },
    sheenRoughnessTexture: { define: "RN_USE_SHEEN_ROUGHNESS_TEXTURE", default: true, requires: "sheen" },
    specularTexture: { define: "RN_USE_SPECULAR_TEXTURE", default: true, requires: "specular" },
    specularColorTexture: { define: "RN_USE_SPECULAR_COLOR_TEXTURE", default: true, requires: "specular" },
    iridescenceTexture: { define: "RN_USE_IRIDESCENCE_TEXTURE", default: true, requires: "iridescence" },
    iridescenceThicknessTexture: {
      define: "RN_USE_IRIDESCENCE_THICKNESS_TEXTURE",
      default: true,
      requires: "iridescence"
    },
    anisotropyTexture: { define: "RN_USE_ANISOTROPY_TEXTURE", default: true, requires: "anisotropy" },
    diffuseTransmissionTexture: {
      define: "RN_USE_DIFFUSE_TRANSMISSION_TEXTURE",
      default: true,
      requires: "diffuseTransmission"
    },
    diffuseTransmissionColorTexture: {
      define: "RN_USE_DIFFUSE_TRANSMISSION_COLOR_TEXTURE",
      default: true,
      requires: "diffuseTransmission"
    }
  },
  flags: { lighting: "lighting", skinning: "skinning", morphing: "morphing" },
  params: {
    // Vertex shader (WebGL2 only)
    pointSize: param.f32(30, { stage: "vertex", solo: true, backends: ["webgl"], min: 0, max: 100, step: 0.1 }),
    pointDistanceAttenuation: param.vec3([0, 0.1, 0.01], {
      stage: "vertex",
      solo: true,
      backends: ["webgl"],
      min: 0,
      max: 1,
      step: 1e-3
    }),
    lightIndex: param.i32(0, {
      when: "shadow",
      stage: "vertex",
      owner: "engine",
      backends: ["webgl"],
      hidden: true,
      min: 0,
      max: 1023,
      step: 1
    }),
    // Output
    wireframe: param.vec3([0, 0, 1], unit),
    isOutputHDR: param.bool(false, { backends: ["webgl"], min: 0, max: 1, step: 1 }),
    makeOutputSrgb: param.bool(true, { min: 0, max: 1, step: 1 }),
    // Base color
    baseColorFactor: param.vec4([1, 1, 1, 1], { ...unit, gltf: "/pbrMetallicRoughness/baseColorFactor" }),
    baseColorTexture: param.texture2d("white", {
      ...coreTexture,
      gltf: baseColorTex,
      textureInfo: true,
      colorSpace: "srgb"
    }),
    // Metallic roughness
    metallicFactor: param.f32(1, { ...unit, gltf: { pointer: "/pbrMetallicRoughness/metallicFactor", default: 1 } }),
    roughnessFactor: param.f32(1, { ...unit, gltf: { pointer: "/pbrMetallicRoughness/roughnessFactor", default: 1 } }),
    metallicRoughnessTexture: param.texture2d("white", {
      ...coreTexture,
      gltf: metallicRoughnessTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    // Image-based lighting: the environment of the render pass
    ...iblEnvironmentTextureParams,
    inverseEnvironment: param.bool(false, { min: 0, max: 1, step: 1 }),
    ior: param.f32(1.5, { min: 1, max: 2.5, step: 1e-3, gltf: extensionFactor("ior", "ior", 1.5, { minimum: 1 }) }),
    // Normal
    normalTexture: param.texture2d("black", {
      ...coreTexture,
      when: "normalTexture",
      gltf: normalTex,
      textureInfo: { when: "always" },
      colorSpace: "linear"
    }),
    normalScale: param.f32(1, {
      when: "normalTexture",
      min: 0,
      max: 2,
      step: 0.01,
      gltf: `${normalTex}/scale`
    }),
    // Occlusion
    occlusionTexture: param.texture2d("white", {
      ...coreTexture,
      when: "occlusion",
      gltf: occlusionTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    occlusionStrength: param.f32(1, { ...unit, when: "occlusion", gltf: `${occlusionTex}/strength` }),
    // Emissive
    emissiveTexture: param.texture2d("white", {
      ...coreTexture,
      when: "emissive",
      gltf: emissiveTex,
      textureInfo: true,
      colorSpace: "srgb"
    }),
    emissiveFactor: param.vec3([0, 0, 0], { ...unit, gltf: "/emissiveFactor" }),
    emissiveStrength: param.f32(1, {
      when: "emissiveStrength",
      min: 0,
      max: 100,
      step: 0.01,
      gltf: extensionFactor("emissive_strength", "emissiveStrength", 1, { minimum: 0 })
    }),
    // KHR_materials_clearcoat
    clearcoatFactor: param.f32(0, {
      ...unit,
      when: "clearcoat",
      gltf: extensionFactor("clearcoat", "clearcoatFactor", 0)
    }),
    clearcoatRoughnessFactor: param.f32(0, {
      ...unit,
      when: "clearcoat",
      gltf: extensionFactor("clearcoat", "clearcoatRoughnessFactor", 0)
    }),
    clearcoatTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "clearcoatTexture",
      gltf: clearcoatTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    clearcoatRoughnessTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "clearcoatRoughnessTexture",
      gltf: clearcoatRoughnessTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    clearcoatNormalTexture: param.texture2d("blue", {
      ...extensionTexture,
      when: "clearcoatNormalTexture",
      gltf: clearcoatNormalTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    // KHR_materials_transmission
    transmissionFactor: param.f32(0, {
      ...unit,
      when: "transmission",
      gltf: extensionFactor("transmission", "transmissionFactor", 0)
    }),
    transmissionTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "transmissionTexture",
      gltf: transmissionTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    backBufferTexture: param.texture2d("black", { ...extensionTexture, when: "transmission", owner: "engine" }),
    // KHR_materials_volume (the transmission shading reads the thickness as well)
    thicknessFactor: param.f32(0, {
      when: ["volume", "transmission"],
      min: 0,
      max: 10,
      step: 1e-3,
      gltf: extensionFactor("volume", "thicknessFactor", 0)
    }),
    thicknessTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "thicknessTexture",
      gltf: thicknessTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    attenuationDistance: param.f32(1e-6, {
      when: ["volume", "transmission"],
      min: 0,
      max: 100,
      step: 1e-6,
      gltf: extensionFactor("volume", "attenuationDistance", GLTF_INFINITE_DISTANCE, { exclusiveMinimum: 0 })
    }),
    attenuationColor: param.vec3([1, 1, 1], {
      ...unit,
      when: ["volume", "transmission"],
      gltf: extensionFactor("volume", "attenuationColor", [1, 1, 1])
    }),
    // KHR_materials_sheen
    sheenColorFactor: param.vec3([0, 0, 0], {
      ...unit,
      when: "sheen",
      gltf: extensionFactor("sheen", "sheenColorFactor", [0, 0, 0])
    }),
    sheenRoughnessFactor: param.f32(0, {
      ...unit,
      when: "sheen",
      gltf: extensionFactor("sheen", "sheenRoughnessFactor", 0)
    }),
    sheenColorTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "sheenColorTexture",
      gltf: sheenColorTex,
      textureInfo: true,
      colorSpace: "srgb"
    }),
    sheenRoughnessTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "sheenRoughnessTexture",
      gltf: sheenRoughnessTex,
      textureInfo: true
    }),
    sheenLutTexture: param.texture2d("sheenLut", { ...extensionTexture, when: "sheen", owner: "engine" }),
    sheenEnvTexture: param.textureCube("blackCube", {
      ...extensionTexture,
      when: "sheen",
      owner: "engine",
      internal: true
    }),
    // KHR_materials_specular
    specularFactor: param.f32(1, { ...unit, when: "specular", gltf: extensionFactor("specular", "specularFactor", 1) }),
    specularColorFactor: param.vec3([1, 1, 1], {
      when: "specular",
      min: 0,
      max: 2,
      step: 1e-3,
      gltf: extensionFactor("specular", "specularColorFactor", [1, 1, 1])
    }),
    specularTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "specularTexture",
      gltf: specularTex,
      textureInfo: true
    }),
    specularColorTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "specularColorTexture",
      gltf: specularColorTex,
      textureInfo: true,
      colorSpace: "srgb"
    }),
    // KHR_materials_iridescence
    iridescenceFactor: param.f32(0, {
      ...unit,
      when: "iridescence",
      gltf: extensionFactor("iridescence", "iridescenceFactor", 0)
    }),
    iridescenceIor: param.f32(1.3, {
      when: "iridescence",
      min: 1,
      max: 2.5,
      step: 1e-3,
      gltf: extensionFactor("iridescence", "iridescenceIor", 1.3, { minimum: 1 })
    }),
    iridescenceThicknessMinimum: param.f32(100, {
      when: "iridescence",
      min: 0,
      max: 1e3,
      step: 1,
      gltf: extensionFactor("iridescence", "iridescenceThicknessMinimum", 100)
    }),
    iridescenceThicknessMaximum: param.f32(400, {
      when: "iridescence",
      min: 0,
      max: 1e3,
      step: 1,
      gltf: extensionFactor("iridescence", "iridescenceThicknessMaximum", 400)
    }),
    iridescenceTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "iridescenceTexture",
      gltf: iridescenceTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    iridescenceThicknessTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "iridescenceThicknessTexture",
      gltf: iridescenceThicknessTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    // KHR_materials_anisotropy
    anisotropyStrength: param.f32(0, {
      ...unit,
      when: "anisotropy",
      gltf: extensionFactor("anisotropy", "anisotropyStrength", 0)
    }),
    anisotropyRotation: param.vec2([1, 0], {
      when: "anisotropy",
      min: -1,
      max: 1,
      step: 1e-3,
      gltf: { ...extensionFactor("anisotropy", "anisotropyRotation", 0), encoding: "angleToDirection" }
    }),
    anisotropyTexture: param.texture2d("anisotropy", {
      ...extensionTexture,
      when: "anisotropyTexture",
      gltf: anisotropyTex,
      textureInfo: true,
      colorSpace: "linear"
    }),
    // KHR_materials_diffuse_transmission
    diffuseTransmissionFactor: param.f32(0, {
      ...unit,
      when: "diffuseTransmission",
      gltf: extensionFactor("diffuse_transmission", "diffuseTransmissionFactor", 0)
    }),
    diffuseTransmissionColorFactor: param.vec3([1, 1, 1], {
      ...unit,
      when: "diffuseTransmission",
      gltf: extensionFactor("diffuse_transmission", "diffuseTransmissionColorFactor", [1, 1, 1])
    }),
    diffuseTransmissionTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "diffuseTransmissionTexture",
      gltf: diffuseTransmissionTex,
      textureInfo: true
    }),
    diffuseTransmissionColorTexture: param.texture2d("white", {
      ...extensionTexture,
      when: "diffuseTransmissionColorTexture",
      gltf: diffuseTransmissionColorTex,
      textureInfo: true,
      colorSpace: "srgb"
    }),
    // KHR_materials_dispersion
    dispersion: param.f32(0, {
      when: "dispersion",
      min: 0,
      max: 10,
      step: 0.01,
      gltf: extensionFactor("dispersion", "dispersion", 0, { minimum: 0 })
    }),
    // Alpha
    // Applies to alpha mode MASK only, so the importer and the exporter handle it with the alpha mode.
    alphaCutoff: param.f32(0.01, { ...unit, gltf: gltfAlphaCutoff }),
    // Shadow maps (written by the shadow system)
    ...shadowMapParams
  }
});
function getGltfMaterialBindingsOf(material) {
  var _a, _b;
  return getGltfMaterialBindings((_b = (_a = material._materialType) == null ? void 0 : _a.schema) != null ? _b : PbrUber.schema);
}
export {
  PbrUber,
  getGltfMaterialBindingsOf
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaGVscGVycy9tYXRlcmlhbHMvUGJyVWJlck1hdGVyaWFsVHlwZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHBiclNpbmdsZVNoYWRlckZyYWdtZW50XyBmcm9tICcuLi8uLi8uLi93ZWJnbC9zaGFkZXJpdHlfc2hhZGVycy9QYnJTaW5nbGVTaGFkZXIvUGJyU2luZ2xlU2hhZGVyLmZyYWcnO1xuaW1wb3J0IHBiclNpbmdsZVNoYWRlclZlcnRleF8gZnJvbSAnLi4vLi4vLi4vd2ViZ2wvc2hhZGVyaXR5X3NoYWRlcnMvUGJyU2luZ2xlU2hhZGVyL1BiclNpbmdsZVNoYWRlci52ZXJ0JztcbmltcG9ydCBwYnJTaW5nbGVTaGFkZXJGcmFnbWVudFdlYkdwdV8gZnJvbSAnLi4vLi4vLi4vd2ViZ3B1L3NoYWRlcml0eV9zaGFkZXJzL1BiclNpbmdsZVNoYWRlci9QYnJTaW5nbGVTaGFkZXIuZnJhZyc7XG5pbXBvcnQgcGJyU2luZ2xlU2hhZGVyVmVydGV4V2ViR3B1XyBmcm9tICcuLi8uLi8uLi93ZWJncHUvc2hhZGVyaXR5X3NoYWRlcnMvUGJyU2luZ2xlU2hhZGVyL1BiclNpbmdsZVNoYWRlci52ZXJ0JztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBkZWZpbmVNYXRlcmlhbFR5cGUgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvc2NoZW1hL2RlZmluZU1hdGVyaWFsVHlwZSc7XG5pbXBvcnQgeyB0eXBlIEdsdGZNYXRlcmlhbEJpbmRpbmdzLCBnZXRHbHRmTWF0ZXJpYWxCaW5kaW5ncyB9IGZyb20gJy4uLy4uL21hdGVyaWFscy9zY2hlbWEvR2x0Zk1hdGVyaWFsQmluZGluZ3MnO1xuaW1wb3J0IHsgcGFyYW0gfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvc2NoZW1hL01hdGVyaWFsUGFyYW1zJztcbmltcG9ydCB7IGdsdGZBbHBoYUN1dG9mZiwgaWJsRW52aXJvbm1lbnRUZXh0dXJlUGFyYW1zLCBzaGFkb3dNYXBQYXJhbXMgfSBmcm9tICcuL2NvbW1vbk1hdGVyaWFsUGFyYW1zJztcblxuLy8gU2hhZGVycyBvZiBhIGJhY2tlbmQgZXhjbHVkZWQgYXQgYnVpbGQgdGltZSAoc2VlIHNyYy9iYWNrZW5kRmxhZ3MuZC50cykgYXJlIGRyb3BwZWQgYnkgdGhlIGJ1bmRsZXIuXG5jb25zdCBwYnJTaW5nbGVTaGFkZXJGcmFnbWVudCA9XG4gIHR5cGVvZiBfX1JOX1dFQkdMX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR0xfXyA/IHBiclNpbmdsZVNoYWRlckZyYWdtZW50XyA6IHVuZGVmaW5lZDtcbmNvbnN0IHBiclNpbmdsZVNoYWRlclZlcnRleCA9IHR5cGVvZiBfX1JOX1dFQkdMX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR0xfXyA/IHBiclNpbmdsZVNoYWRlclZlcnRleF8gOiB1bmRlZmluZWQ7XG5jb25zdCBwYnJTaW5nbGVTaGFkZXJGcmFnbWVudFdlYkdwdSA9XG4gIHR5cGVvZiBfX1JOX1dFQkdQVV9fID09PSAndW5kZWZpbmVkJyB8fCBfX1JOX1dFQkdQVV9fID8gcGJyU2luZ2xlU2hhZGVyRnJhZ21lbnRXZWJHcHVfIDogdW5kZWZpbmVkO1xuY29uc3QgcGJyU2luZ2xlU2hhZGVyVmVydGV4V2ViR3B1ID1cbiAgdHlwZW9mIF9fUk5fV0VCR1BVX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR1BVX18gPyBwYnJTaW5nbGVTaGFkZXJWZXJ0ZXhXZWJHcHVfIDogdW5kZWZpbmVkO1xuXG4vKiogVGhlIHJhbmdlcyBvZiB0aGUgbWF0ZXJpYWwgaW5zcGVjdG9yIHNoYXJlZCBieSBtYW55IHBhcmFtZXRlcnMuICovXG5jb25zdCB1bml0ID0geyBtaW46IDAsIG1heDogMSwgc3RlcDogMC4wMDEgfSBhcyBjb25zdDtcblxuLyoqIFRoZSB0ZXh0dXJlcyBhZGRlZCBieSB0aGUgZ2xURiBleHRlbnNpb25zIHN0YXJ0IHdpdGggdGhlIGNsYW1waW5nIHNoYXJlZCBzYW1wbGVyLiAqL1xuY29uc3QgZXh0ZW5zaW9uVGV4dHVyZSA9IHsgbWluOiAwLCBzYW1wbGVyOiAnY2xhbXAnIH0gYXMgY29uc3Q7XG4vKiogV2ViR1BVIHN0YXJ0cyB0aGUgY29yZSB0ZXh0dXJlcyB3aXRoIGEgcmVwZWF0aW5nIHNhbXBsZXIuICovXG5jb25zdCBjb3JlVGV4dHVyZSA9IHsgd2ViZ3B1OiB7IHNhbXBsZXI6ICdyZXBlYXQnIH0gfSBhcyBjb25zdDtcblxuLy8gZ2xURiBiaW5kaW5nczogd2hlcmUgZWFjaCBwYXJhbWV0ZXIgaXMgc3RvcmVkIGluIGEgZ2xURiBtYXRlcmlhbCAoc2VlIEdsdGZQYXJhbUJpbmRpbmcpLiBUaGUgaW1wb3J0ZXIsIHRoZSBleHBvcnRlclxuLy8gYW5kIEtIUl9hbmltYXRpb25fcG9pbnRlciByZWFkIHRoZW0gZnJvbSBoZXJlLlxuXG4vKiogVGhlIHBhdGggb2YgYSBLSFJfbWF0ZXJpYWxzXyogZXh0ZW5zaW9uIG9iamVjdC4gKi9cbmNvbnN0IGV4dGVuc2lvbiA9IChuYW1lOiBzdHJpbmcpID0+IGAvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzXyR7bmFtZX1gO1xuXG4vKipcbiAqIFRoZSBiaW5kaW5nIG9mIGEgS0hSX21hdGVyaWFsc18qIHByb3BlcnR5LCB3aXRoIHRoZSBnbFRGIGRlZmF1bHQgKHdyaXR0ZW4gYnkgdGhlIGltcG9ydGVyIHdoZW4gdGhlIHByb3BlcnR5IGlzXG4gKiBvbWl0dGVkLCBvbWl0dGVkIGJ5IHRoZSBleHBvcnRlcikgYW5kIHRoZSByYW5nZSBnbFRGIGFsbG93cy5cbiAqL1xuY29uc3QgZXh0ZW5zaW9uRmFjdG9yID0gKFxuICBuYW1lOiBzdHJpbmcsXG4gIHByb3BlcnR5OiBzdHJpbmcsXG4gIGdsdGZEZWZhdWx0OiBudW1iZXIgfCByZWFkb25seSBudW1iZXJbXSxcbiAgcmFuZ2U6IHsgcmVhZG9ubHkgbWluaW11bT86IG51bWJlcjsgcmVhZG9ubHkgZXhjbHVzaXZlTWluaW11bT86IG51bWJlciB9ID0ge31cbikgPT4gKHtcbiAgcG9pbnRlcjogYCR7ZXh0ZW5zaW9uKG5hbWUpfS8ke3Byb3BlcnR5fWAsXG4gIGRlZmF1bHQ6IGdsdGZEZWZhdWx0LFxuICAuLi5yYW5nZSxcbn0pO1xuXG4vKiogVGhlIGluZmluaXRlIGF0dGVudWF0aW9uIGRpc3RhbmNlIG9mIEtIUl9tYXRlcmlhbHNfdm9sdW1lLCBhcyBhIGxhcmdlIGZpbml0ZSB2YWx1ZS4gKi9cbmNvbnN0IEdMVEZfSU5GSU5JVEVfRElTVEFOQ0UgPSAxZTIwO1xuXG4vLyBUaGUgZ2xURiBwYXRocyBvZiB0aGUgdGV4dHVyZUluZm8gb2JqZWN0cy4gQSB0ZXh0dXJlIGRlY2xhcmVzIHRoZSBiaW5kaW5ncyBvZiBpdHMgdGV4dHVyZSBjb29yZGluYXRlIHNldCBhbmQgaXRzXG4vLyBLSFJfdGV4dHVyZV90cmFuc2Zvcm0gd2l0aCBgdGV4dHVyZUluZm9gLlxuY29uc3QgYmFzZUNvbG9yVGV4ID0gJy9wYnJNZXRhbGxpY1JvdWdobmVzcy9iYXNlQ29sb3JUZXh0dXJlJztcbmNvbnN0IG1ldGFsbGljUm91Z2huZXNzVGV4ID0gJy9wYnJNZXRhbGxpY1JvdWdobmVzcy9tZXRhbGxpY1JvdWdobmVzc1RleHR1cmUnO1xuY29uc3Qgbm9ybWFsVGV4ID0gJy9ub3JtYWxUZXh0dXJlJztcbmNvbnN0IG9jY2x1c2lvblRleCA9ICcvb2NjbHVzaW9uVGV4dHVyZSc7XG5jb25zdCBlbWlzc2l2ZVRleCA9ICcvZW1pc3NpdmVUZXh0dXJlJztcbmNvbnN0IGNsZWFyY29hdFRleCA9IGAke2V4dGVuc2lvbignY2xlYXJjb2F0Jyl9L2NsZWFyY29hdFRleHR1cmVgO1xuY29uc3QgY2xlYXJjb2F0Um91Z2huZXNzVGV4ID0gYCR7ZXh0ZW5zaW9uKCdjbGVhcmNvYXQnKX0vY2xlYXJjb2F0Um91Z2huZXNzVGV4dHVyZWA7XG5jb25zdCBjbGVhcmNvYXROb3JtYWxUZXggPSBgJHtleHRlbnNpb24oJ2NsZWFyY29hdCcpfS9jbGVhcmNvYXROb3JtYWxUZXh0dXJlYDtcbmNvbnN0IHRyYW5zbWlzc2lvblRleCA9IGAke2V4dGVuc2lvbigndHJhbnNtaXNzaW9uJyl9L3RyYW5zbWlzc2lvblRleHR1cmVgO1xuY29uc3QgdGhpY2tuZXNzVGV4ID0gYCR7ZXh0ZW5zaW9uKCd2b2x1bWUnKX0vdGhpY2tuZXNzVGV4dHVyZWA7XG5jb25zdCBzaGVlbkNvbG9yVGV4ID0gYCR7ZXh0ZW5zaW9uKCdzaGVlbicpfS9zaGVlbkNvbG9yVGV4dHVyZWA7XG5jb25zdCBzaGVlblJvdWdobmVzc1RleCA9IGAke2V4dGVuc2lvbignc2hlZW4nKX0vc2hlZW5Sb3VnaG5lc3NUZXh0dXJlYDtcbmNvbnN0IHNwZWN1bGFyVGV4ID0gYCR7ZXh0ZW5zaW9uKCdzcGVjdWxhcicpfS9zcGVjdWxhclRleHR1cmVgO1xuY29uc3Qgc3BlY3VsYXJDb2xvclRleCA9IGAke2V4dGVuc2lvbignc3BlY3VsYXInKX0vc3BlY3VsYXJDb2xvclRleHR1cmVgO1xuY29uc3QgaXJpZGVzY2VuY2VUZXggPSBgJHtleHRlbnNpb24oJ2lyaWRlc2NlbmNlJyl9L2lyaWRlc2NlbmNlVGV4dHVyZWA7XG5jb25zdCBpcmlkZXNjZW5jZVRoaWNrbmVzc1RleCA9IGAke2V4dGVuc2lvbignaXJpZGVzY2VuY2UnKX0vaXJpZGVzY2VuY2VUaGlja25lc3NUZXh0dXJlYDtcbmNvbnN0IGFuaXNvdHJvcHlUZXggPSBgJHtleHRlbnNpb24oJ2FuaXNvdHJvcHknKX0vYW5pc290cm9weVRleHR1cmVgO1xuY29uc3QgZGlmZnVzZVRyYW5zbWlzc2lvblRleCA9IGAke2V4dGVuc2lvbignZGlmZnVzZV90cmFuc21pc3Npb24nKX0vZGlmZnVzZVRyYW5zbWlzc2lvblRleHR1cmVgO1xuY29uc3QgZGlmZnVzZVRyYW5zbWlzc2lvbkNvbG9yVGV4ID0gYCR7ZXh0ZW5zaW9uKCdkaWZmdXNlX3RyYW5zbWlzc2lvbicpfS9kaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3JUZXh0dXJlYDtcblxuLyoqXG4gKiBUaGUgUEJSIHViZXIgbWF0ZXJpYWwgdHlwZTogZ2xURiBtZXRhbGxpYy1yb3VnaG5lc3MgUEJSIHdpdGggdGhlIGBLSFJfbWF0ZXJpYWxzXypgIGV4dGVuc2lvbnMgYXMgZmVhdHVyZXMuXG4gKlxuICogVGhlIHBhcmFtZXRlcnMgYXJlIGRlY2xhcmVkIGhlcmUgb25seTsgdGhlIHNoYWRlcnMgcmVhZCB0aGVtIHRocm91Z2ggdGhlIGdlbmVyYXRlZCBgZ2V0XzxuYW1lPigpYCBhY2Nlc3NvcnMuXG4gKiBXZWJHTDIgYW5kIFdlYkdQVSBkZWNsYXJlIGEgZmV3IHBhcmFtZXRlcnMgZGlmZmVyZW50bHkgKHRoZSB0ZXh0dXJlIGNvb3JkaW5hdGUgaW5kZXggdHlwZXMsIHRoZSBwb2ludCBzaXplXG4gKiBwYXJhbWV0ZXJzKSwgd2hpY2ggdGhlIHBlci1iYWNrZW5kIG92ZXJyaWRlcyBrZWVwIGFzIHRoZXkgd2VyZS5cbiAqXG4gKiBgYGB0c1xuICogY29uc3QgbWF0ZXJpYWwgPSBQYnJVYmVyLmNyZWF0ZShlbmdpbmUsIHsgZmVhdHVyZXM6IHsgY2xlYXJjb2F0OiB0cnVlIH0gfSk7XG4gKiBtYXRlcmlhbC5wYXJhbXMuYmFzZUNvbG9yRmFjdG9yID0gWzEsIDAuNSwgMCwgMV07XG4gKiBtYXRlcmlhbC5wYXJhbXMuY2xlYXJjb2F0RmFjdG9yID0gMTsgLy8gYSB0eXBlIGVycm9yIHdpdGhvdXQgYGNsZWFyY29hdDogdHJ1ZWBcbiAqIGBgYFxuICovXG5leHBvcnQgY29uc3QgUGJyVWJlciA9IC8qIEBfX1BVUkVfXyAqLyBkZWZpbmVNYXRlcmlhbFR5cGUoe1xuICBuYW1lOiAnUGJyVWJlcicsXG4gIC8vIEEgZmFjdG9yeSwgc28gdGhlIGdhdGVkIHNoYWRlcnMgYXJlIHJlYWQgd2hlbiBhIG1hdGVyaWFsIGlzIGNyZWF0ZWQgYW5kIG5ldmVyIGF0IG1vZHVsZSB0b3AgbGV2ZWwuXG4gIHNoYWRlcnM6ICgpID0+ICh7XG4gICAgd2ViZ2w6IHsgdmVydGV4OiBwYnJTaW5nbGVTaGFkZXJWZXJ0ZXgsIHBpeGVsOiBwYnJTaW5nbGVTaGFkZXJGcmFnbWVudCB9LFxuICAgIHdlYmdwdTogeyB2ZXJ0ZXg6IHBiclNpbmdsZVNoYWRlclZlcnRleFdlYkdwdSwgcGl4ZWw6IHBiclNpbmdsZVNoYWRlckZyYWdtZW50V2ViR3B1IH0sXG4gIH0pLFxuICBkZWZpbmVzOiBbJ1JOX1VTRV9QQlInXSxcbiAgZmVhdHVyZXM6IHtcbiAgICBsaWdodGluZzogeyBkZWZpbmU6ICdSTl9JU19MSUdIVElORycsIGRlZmF1bHQ6IHRydWUgfSxcbiAgICBzaGFkb3c6IHtcbiAgICAgIGRlZmluZTogJ1JOX1VTRV9TSEFET1dfTUFQUElORycsXG4gICAgICBkZWZhdWx0OiBmYWxzZSxcbiAgICAgIGF2YWlsYWJsZTogZW5naW5lID0+IGVuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPiAwLFxuICAgIH0sXG4gICAgc2tpbm5pbmc6IHsgZGVmaW5lOiAnUk5fSVNfU0tJTk5JTkcnLCBkZWZhdWx0OiB0cnVlIH0sXG4gICAgbW9ycGhpbmc6IHsgZGVmaW5lOiAnUk5fSVNfTU9SUEhJTkcnLCBkZWZhdWx0OiB0cnVlIH0sXG4gICAgbm9ybWFsVGV4dHVyZTogeyBkZWZpbmU6ICdSTl9VU0VfTk9STUFMX1RFWFRVUkUnLCBkZWZhdWx0OiB0cnVlIH0sXG4gICAgb2NjbHVzaW9uOiB7IGRlZmluZTogJ1JOX1VTRV9PQ0NMVVNJT05fVEVYVFVSRScsIGRlZmF1bHQ6IGZhbHNlIH0sXG4gICAgZW1pc3NpdmU6IHsgZGVmaW5lOiAnUk5fVVNFX0VNSVNTSVZFX1RFWFRVUkUnLCBkZWZhdWx0OiBmYWxzZSB9LFxuICAgIGNsZWFyY29hdDogeyBkZWZpbmU6ICdSTl9VU0VfQ0xFQVJDT0FUJywgZGVmYXVsdDogZmFsc2UgfSxcbiAgICB0cmFuc21pc3Npb246IHsgZGVmaW5lOiAnUk5fVVNFX1RSQU5TTUlTU0lPTicsIGRlZmF1bHQ6IGZhbHNlIH0sXG4gICAgdm9sdW1lOiB7IGRlZmluZTogJ1JOX1VTRV9WT0xVTUUnLCBkZWZhdWx0OiBmYWxzZSB9LFxuICAgIHNoZWVuOiB7XG4gICAgICBkZWZpbmU6ICdSTl9VU0VfU0hFRU4nLFxuICAgICAgZGVmYXVsdDogZmFsc2UsXG4gICAgICAvLyBUaGUgTFVUIGltYWdlIGlzIGxvYWRlZCBvbiBkZW1hbmQgc28gYXBwbGljYXRpb25zIHdpdGhvdXQgc2hlZW4gbmV2ZXIgZG93bmxvYWQgaXQuXG4gICAgICBvbkVuYWJsZTogZW5naW5lID0+IGVuZ2luZS5kdW1teVRleHR1cmVzLnJlcXVlc3RTaGVlbkx1dFRleHR1cmUoKSxcbiAgICB9LFxuICAgIHNwZWN1bGFyOiB7IGRlZmluZTogJ1JOX1VTRV9TUEVDVUxBUicsIGRlZmF1bHQ6IGZhbHNlIH0sXG4gICAgaXJpZGVzY2VuY2U6IHsgZGVmaW5lOiAnUk5fVVNFX0lSSURFU0NFTkNFJywgZGVmYXVsdDogZmFsc2UgfSxcbiAgICBhbmlzb3Ryb3B5OiB7IGRlZmluZTogJ1JOX1VTRV9BTklTT1RST1BZJywgZGVmYXVsdDogZmFsc2UgfSxcbiAgICBkaXNwZXJzaW9uOiB7IGRlZmluZTogJ1JOX1VTRV9ESVNQRVJTSU9OJywgZGVmYXVsdDogZmFsc2UgfSxcbiAgICBlbWlzc2l2ZVN0cmVuZ3RoOiB7IGRlZmluZTogJ1JOX1VTRV9FTUlTU0lWRV9TVFJFTkdUSCcsIGRlZmF1bHQ6IGZhbHNlIH0sXG4gICAgZGlmZnVzZVRyYW5zbWlzc2lvbjogeyBkZWZpbmU6ICdSTl9VU0VfRElGRlVTRV9UUkFOU01JU1NJT04nLCBkZWZhdWx0OiBmYWxzZSB9LFxuICAgIC8vIFRoZSB0ZXh0dXJlcyBvZiB0aGUgZXh0ZW5zaW9ucywgZWFjaCBhIGZlYXR1cmUsIHNvIHRoYXQgYSBtYXRlcmlhbCBzYW1wbGVzIG9ubHkgdGhlIHRleHR1cmVzIGl0IGhhcyAodGhlIGdsVEZcbiAgICAvLyBpbXBvcnRlciBlbmFibGVzIHRob3NlIG9mIHRoZSBnbFRGIG1hdGVyaWFsKTogYSBkZXZpY2UgYWxsb3dzIGZldyB0ZXh0dXJlcyBwZXIgc2hhZGVyIHN0YWdlLiBXaXRob3V0IGl0c1xuICAgIC8vIHRleHR1cmUsIHRoZSBzaGFkZXIgdXNlcyB0aGUgdmFsdWUgb2YgdGhlIGZhbGxiYWNrIHRleHR1cmUuXG4gICAgY2xlYXJjb2F0VGV4dHVyZTogeyBkZWZpbmU6ICdSTl9VU0VfQ0xFQVJDT0FUX1RFWFRVUkUnLCBkZWZhdWx0OiB0cnVlLCByZXF1aXJlczogJ2NsZWFyY29hdCcgfSxcbiAgICBjbGVhcmNvYXRSb3VnaG5lc3NUZXh0dXJlOiB7IGRlZmluZTogJ1JOX1VTRV9DTEVBUkNPQVRfUk9VR0hORVNTX1RFWFRVUkUnLCBkZWZhdWx0OiB0cnVlLCByZXF1aXJlczogJ2NsZWFyY29hdCcgfSxcbiAgICBjbGVhcmNvYXROb3JtYWxUZXh0dXJlOiB7IGRlZmluZTogJ1JOX1VTRV9DTEVBUkNPQVRfTk9STUFMX1RFWFRVUkUnLCBkZWZhdWx0OiB0cnVlLCByZXF1aXJlczogJ2NsZWFyY29hdCcgfSxcbiAgICB0cmFuc21pc3Npb25UZXh0dXJlOiB7IGRlZmluZTogJ1JOX1VTRV9UUkFOU01JU1NJT05fVEVYVFVSRScsIGRlZmF1bHQ6IHRydWUsIHJlcXVpcmVzOiAndHJhbnNtaXNzaW9uJyB9LFxuICAgIHRoaWNrbmVzc1RleHR1cmU6IHsgZGVmaW5lOiAnUk5fVVNFX1RISUNLTkVTU19URVhUVVJFJywgZGVmYXVsdDogdHJ1ZSwgcmVxdWlyZXM6ICd2b2x1bWUnIH0sXG4gICAgc2hlZW5Db2xvclRleHR1cmU6IHsgZGVmaW5lOiAnUk5fVVNFX1NIRUVOX0NPTE9SX1RFWFRVUkUnLCBkZWZhdWx0OiB0cnVlLCByZXF1aXJlczogJ3NoZWVuJyB9LFxuICAgIHNoZWVuUm91Z2huZXNzVGV4dHVyZTogeyBkZWZpbmU6ICdSTl9VU0VfU0hFRU5fUk9VR0hORVNTX1RFWFRVUkUnLCBkZWZhdWx0OiB0cnVlLCByZXF1aXJlczogJ3NoZWVuJyB9LFxuICAgIHNwZWN1bGFyVGV4dHVyZTogeyBkZWZpbmU6ICdSTl9VU0VfU1BFQ1VMQVJfVEVYVFVSRScsIGRlZmF1bHQ6IHRydWUsIHJlcXVpcmVzOiAnc3BlY3VsYXInIH0sXG4gICAgc3BlY3VsYXJDb2xvclRleHR1cmU6IHsgZGVmaW5lOiAnUk5fVVNFX1NQRUNVTEFSX0NPTE9SX1RFWFRVUkUnLCBkZWZhdWx0OiB0cnVlLCByZXF1aXJlczogJ3NwZWN1bGFyJyB9LFxuICAgIGlyaWRlc2NlbmNlVGV4dHVyZTogeyBkZWZpbmU6ICdSTl9VU0VfSVJJREVTQ0VOQ0VfVEVYVFVSRScsIGRlZmF1bHQ6IHRydWUsIHJlcXVpcmVzOiAnaXJpZGVzY2VuY2UnIH0sXG4gICAgaXJpZGVzY2VuY2VUaGlja25lc3NUZXh0dXJlOiB7XG4gICAgICBkZWZpbmU6ICdSTl9VU0VfSVJJREVTQ0VOQ0VfVEhJQ0tORVNTX1RFWFRVUkUnLFxuICAgICAgZGVmYXVsdDogdHJ1ZSxcbiAgICAgIHJlcXVpcmVzOiAnaXJpZGVzY2VuY2UnLFxuICAgIH0sXG4gICAgYW5pc290cm9weVRleHR1cmU6IHsgZGVmaW5lOiAnUk5fVVNFX0FOSVNPVFJPUFlfVEVYVFVSRScsIGRlZmF1bHQ6IHRydWUsIHJlcXVpcmVzOiAnYW5pc290cm9weScgfSxcbiAgICBkaWZmdXNlVHJhbnNtaXNzaW9uVGV4dHVyZToge1xuICAgICAgZGVmaW5lOiAnUk5fVVNFX0RJRkZVU0VfVFJBTlNNSVNTSU9OX1RFWFRVUkUnLFxuICAgICAgZGVmYXVsdDogdHJ1ZSxcbiAgICAgIHJlcXVpcmVzOiAnZGlmZnVzZVRyYW5zbWlzc2lvbicsXG4gICAgfSxcbiAgICBkaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3JUZXh0dXJlOiB7XG4gICAgICBkZWZpbmU6ICdSTl9VU0VfRElGRlVTRV9UUkFOU01JU1NJT05fQ09MT1JfVEVYVFVSRScsXG4gICAgICBkZWZhdWx0OiB0cnVlLFxuICAgICAgcmVxdWlyZXM6ICdkaWZmdXNlVHJhbnNtaXNzaW9uJyxcbiAgICB9LFxuICB9LFxuICBmbGFnczogeyBsaWdodGluZzogJ2xpZ2h0aW5nJywgc2tpbm5pbmc6ICdza2lubmluZycsIG1vcnBoaW5nOiAnbW9ycGhpbmcnIH0sXG4gIHBhcmFtczoge1xuICAgIC8vIFZlcnRleCBzaGFkZXIgKFdlYkdMMiBvbmx5KVxuICAgIHBvaW50U2l6ZTogcGFyYW0uZjMyKDMwLCB7IHN0YWdlOiAndmVydGV4Jywgc29sbzogdHJ1ZSwgYmFja2VuZHM6IFsnd2ViZ2wnXSwgbWluOiAwLCBtYXg6IDEwMCwgc3RlcDogMC4xIH0pLFxuICAgIHBvaW50RGlzdGFuY2VBdHRlbnVhdGlvbjogcGFyYW0udmVjMyhbMC4wLCAwLjEsIDAuMDFdLCB7XG4gICAgICBzdGFnZTogJ3ZlcnRleCcsXG4gICAgICBzb2xvOiB0cnVlLFxuICAgICAgYmFja2VuZHM6IFsnd2ViZ2wnXSxcbiAgICAgIG1pbjogMCxcbiAgICAgIG1heDogMSxcbiAgICAgIHN0ZXA6IDAuMDAxLFxuICAgIH0pLFxuICAgIGxpZ2h0SW5kZXg6IHBhcmFtLmkzMigwLCB7XG4gICAgICB3aGVuOiAnc2hhZG93JyxcbiAgICAgIHN0YWdlOiAndmVydGV4JyxcbiAgICAgIG93bmVyOiAnZW5naW5lJyxcbiAgICAgIGJhY2tlbmRzOiBbJ3dlYmdsJ10sXG4gICAgICBoaWRkZW46IHRydWUsXG4gICAgICBtaW46IDAsXG4gICAgICBtYXg6IDEwMjMsXG4gICAgICBzdGVwOiAxLFxuICAgIH0pLFxuXG4gICAgLy8gT3V0cHV0XG4gICAgd2lyZWZyYW1lOiBwYXJhbS52ZWMzKFswLCAwLCAxXSwgdW5pdCksXG4gICAgaXNPdXRwdXRIRFI6IHBhcmFtLmJvb2woZmFsc2UsIHsgYmFja2VuZHM6IFsnd2ViZ2wnXSwgbWluOiAwLCBtYXg6IDEsIHN0ZXA6IDEgfSksXG4gICAgbWFrZU91dHB1dFNyZ2I6IHBhcmFtLmJvb2wodHJ1ZSwgeyBtaW46IDAsIG1heDogMSwgc3RlcDogMSB9KSxcblxuICAgIC8vIEJhc2UgY29sb3JcbiAgICBiYXNlQ29sb3JGYWN0b3I6IHBhcmFtLnZlYzQoWzEsIDEsIDEsIDFdLCB7IC4uLnVuaXQsIGdsdGY6ICcvcGJyTWV0YWxsaWNSb3VnaG5lc3MvYmFzZUNvbG9yRmFjdG9yJyB9KSxcbiAgICBiYXNlQ29sb3JUZXh0dXJlOiBwYXJhbS50ZXh0dXJlMmQoJ3doaXRlJywge1xuICAgICAgLi4uY29yZVRleHR1cmUsXG4gICAgICBnbHRmOiBiYXNlQ29sb3JUZXgsXG4gICAgICB0ZXh0dXJlSW5mbzogdHJ1ZSxcbiAgICAgIGNvbG9yU3BhY2U6ICdzcmdiJyxcbiAgICB9KSxcblxuICAgIC8vIE1ldGFsbGljIHJvdWdobmVzc1xuICAgIG1ldGFsbGljRmFjdG9yOiBwYXJhbS5mMzIoMSwgeyAuLi51bml0LCBnbHRmOiB7IHBvaW50ZXI6ICcvcGJyTWV0YWxsaWNSb3VnaG5lc3MvbWV0YWxsaWNGYWN0b3InLCBkZWZhdWx0OiAxIH0gfSksXG4gICAgcm91Z2huZXNzRmFjdG9yOiBwYXJhbS5mMzIoMSwgeyAuLi51bml0LCBnbHRmOiB7IHBvaW50ZXI6ICcvcGJyTWV0YWxsaWNSb3VnaG5lc3Mvcm91Z2huZXNzRmFjdG9yJywgZGVmYXVsdDogMSB9IH0pLFxuICAgIG1ldGFsbGljUm91Z2huZXNzVGV4dHVyZTogcGFyYW0udGV4dHVyZTJkKCd3aGl0ZScsIHtcbiAgICAgIC4uLmNvcmVUZXh0dXJlLFxuICAgICAgZ2x0ZjogbWV0YWxsaWNSb3VnaG5lc3NUZXgsXG4gICAgICB0ZXh0dXJlSW5mbzogdHJ1ZSxcbiAgICAgIGNvbG9yU3BhY2U6ICdsaW5lYXInLFxuICAgIH0pLFxuXG4gICAgLy8gSW1hZ2UtYmFzZWQgbGlnaHRpbmc6IHRoZSBlbnZpcm9ubWVudCBvZiB0aGUgcmVuZGVyIHBhc3NcbiAgICAuLi5pYmxFbnZpcm9ubWVudFRleHR1cmVQYXJhbXMsXG4gICAgaW52ZXJzZUVudmlyb25tZW50OiBwYXJhbS5ib29sKGZhbHNlLCB7IG1pbjogMCwgbWF4OiAxLCBzdGVwOiAxIH0pLFxuICAgIGlvcjogcGFyYW0uZjMyKDEuNSwgeyBtaW46IDEsIG1heDogMi41LCBzdGVwOiAwLjAwMSwgZ2x0ZjogZXh0ZW5zaW9uRmFjdG9yKCdpb3InLCAnaW9yJywgMS41LCB7IG1pbmltdW06IDEgfSkgfSksXG5cbiAgICAvLyBOb3JtYWxcbiAgICBub3JtYWxUZXh0dXJlOiBwYXJhbS50ZXh0dXJlMmQoJ2JsYWNrJywge1xuICAgICAgLi4uY29yZVRleHR1cmUsXG4gICAgICB3aGVuOiAnbm9ybWFsVGV4dHVyZScsXG4gICAgICBnbHRmOiBub3JtYWxUZXgsXG4gICAgICB0ZXh0dXJlSW5mbzogeyB3aGVuOiAnYWx3YXlzJyB9LFxuICAgICAgY29sb3JTcGFjZTogJ2xpbmVhcicsXG4gICAgfSksXG4gICAgbm9ybWFsU2NhbGU6IHBhcmFtLmYzMigxLCB7XG4gICAgICB3aGVuOiAnbm9ybWFsVGV4dHVyZScsXG4gICAgICBtaW46IDAsXG4gICAgICBtYXg6IDIsXG4gICAgICBzdGVwOiAwLjAxLFxuICAgICAgZ2x0ZjogYCR7bm9ybWFsVGV4fS9zY2FsZWAsXG4gICAgfSksXG5cbiAgICAvLyBPY2NsdXNpb25cbiAgICBvY2NsdXNpb25UZXh0dXJlOiBwYXJhbS50ZXh0dXJlMmQoJ3doaXRlJywge1xuICAgICAgLi4uY29yZVRleHR1cmUsXG4gICAgICB3aGVuOiAnb2NjbHVzaW9uJyxcbiAgICAgIGdsdGY6IG9jY2x1c2lvblRleCxcbiAgICAgIHRleHR1cmVJbmZvOiB0cnVlLFxuICAgICAgY29sb3JTcGFjZTogJ2xpbmVhcicsXG4gICAgfSksXG4gICAgb2NjbHVzaW9uU3RyZW5ndGg6IHBhcmFtLmYzMigxLCB7IC4uLnVuaXQsIHdoZW46ICdvY2NsdXNpb24nLCBnbHRmOiBgJHtvY2NsdXNpb25UZXh9L3N0cmVuZ3RoYCB9KSxcblxuICAgIC8vIEVtaXNzaXZlXG4gICAgZW1pc3NpdmVUZXh0dXJlOiBwYXJhbS50ZXh0dXJlMmQoJ3doaXRlJywge1xuICAgICAgLi4uY29yZVRleHR1cmUsXG4gICAgICB3aGVuOiAnZW1pc3NpdmUnLFxuICAgICAgZ2x0ZjogZW1pc3NpdmVUZXgsXG4gICAgICB0ZXh0dXJlSW5mbzogdHJ1ZSxcbiAgICAgIGNvbG9yU3BhY2U6ICdzcmdiJyxcbiAgICB9KSxcbiAgICBlbWlzc2l2ZUZhY3RvcjogcGFyYW0udmVjMyhbMCwgMCwgMF0sIHsgLi4udW5pdCwgZ2x0ZjogJy9lbWlzc2l2ZUZhY3RvcicgfSksXG4gICAgZW1pc3NpdmVTdHJlbmd0aDogcGFyYW0uZjMyKDEsIHtcbiAgICAgIHdoZW46ICdlbWlzc2l2ZVN0cmVuZ3RoJyxcbiAgICAgIG1pbjogMCxcbiAgICAgIG1heDogMTAwLFxuICAgICAgc3RlcDogMC4wMSxcbiAgICAgIGdsdGY6IGV4dGVuc2lvbkZhY3RvcignZW1pc3NpdmVfc3RyZW5ndGgnLCAnZW1pc3NpdmVTdHJlbmd0aCcsIDEsIHsgbWluaW11bTogMCB9KSxcbiAgICB9KSxcblxuICAgIC8vIEtIUl9tYXRlcmlhbHNfY2xlYXJjb2F0XG4gICAgY2xlYXJjb2F0RmFjdG9yOiBwYXJhbS5mMzIoMCwge1xuICAgICAgLi4udW5pdCxcbiAgICAgIHdoZW46ICdjbGVhcmNvYXQnLFxuICAgICAgZ2x0ZjogZXh0ZW5zaW9uRmFjdG9yKCdjbGVhcmNvYXQnLCAnY2xlYXJjb2F0RmFjdG9yJywgMCksXG4gICAgfSksXG4gICAgY2xlYXJjb2F0Um91Z2huZXNzRmFjdG9yOiBwYXJhbS5mMzIoMCwge1xuICAgICAgLi4udW5pdCxcbiAgICAgIHdoZW46ICdjbGVhcmNvYXQnLFxuICAgICAgZ2x0ZjogZXh0ZW5zaW9uRmFjdG9yKCdjbGVhcmNvYXQnLCAnY2xlYXJjb2F0Um91Z2huZXNzRmFjdG9yJywgMCksXG4gICAgfSksXG4gICAgY2xlYXJjb2F0VGV4dHVyZTogcGFyYW0udGV4dHVyZTJkKCd3aGl0ZScsIHtcbiAgICAgIC4uLmV4dGVuc2lvblRleHR1cmUsXG4gICAgICB3aGVuOiAnY2xlYXJjb2F0VGV4dHVyZScsXG4gICAgICBnbHRmOiBjbGVhcmNvYXRUZXgsXG4gICAgICB0ZXh0dXJlSW5mbzogdHJ1ZSxcbiAgICAgIGNvbG9yU3BhY2U6ICdsaW5lYXInLFxuICAgIH0pLFxuICAgIGNsZWFyY29hdFJvdWdobmVzc1RleHR1cmU6IHBhcmFtLnRleHR1cmUyZCgnd2hpdGUnLCB7XG4gICAgICAuLi5leHRlbnNpb25UZXh0dXJlLFxuICAgICAgd2hlbjogJ2NsZWFyY29hdFJvdWdobmVzc1RleHR1cmUnLFxuICAgICAgZ2x0ZjogY2xlYXJjb2F0Um91Z2huZXNzVGV4LFxuICAgICAgdGV4dHVyZUluZm86IHRydWUsXG4gICAgICBjb2xvclNwYWNlOiAnbGluZWFyJyxcbiAgICB9KSxcbiAgICBjbGVhcmNvYXROb3JtYWxUZXh0dXJlOiBwYXJhbS50ZXh0dXJlMmQoJ2JsdWUnLCB7XG4gICAgICAuLi5leHRlbnNpb25UZXh0dXJlLFxuICAgICAgd2hlbjogJ2NsZWFyY29hdE5vcm1hbFRleHR1cmUnLFxuICAgICAgZ2x0ZjogY2xlYXJjb2F0Tm9ybWFsVGV4LFxuICAgICAgdGV4dHVyZUluZm86IHRydWUsXG4gICAgICBjb2xvclNwYWNlOiAnbGluZWFyJyxcbiAgICB9KSxcblxuICAgIC8vIEtIUl9tYXRlcmlhbHNfdHJhbnNtaXNzaW9uXG4gICAgdHJhbnNtaXNzaW9uRmFjdG9yOiBwYXJhbS5mMzIoMCwge1xuICAgICAgLi4udW5pdCxcbiAgICAgIHdoZW46ICd0cmFuc21pc3Npb24nLFxuICAgICAgZ2x0ZjogZXh0ZW5zaW9uRmFjdG9yKCd0cmFuc21pc3Npb24nLCAndHJhbnNtaXNzaW9uRmFjdG9yJywgMCksXG4gICAgfSksXG4gICAgdHJhbnNtaXNzaW9uVGV4dHVyZTogcGFyYW0udGV4dHVyZTJkKCd3aGl0ZScsIHtcbiAgICAgIC4uLmV4dGVuc2lvblRleHR1cmUsXG4gICAgICB3aGVuOiAndHJhbnNtaXNzaW9uVGV4dHVyZScsXG4gICAgICBnbHRmOiB0cmFuc21pc3Npb25UZXgsXG4gICAgICB0ZXh0dXJlSW5mbzogdHJ1ZSxcbiAgICAgIGNvbG9yU3BhY2U6ICdsaW5lYXInLFxuICAgIH0pLFxuICAgIGJhY2tCdWZmZXJUZXh0dXJlOiBwYXJhbS50ZXh0dXJlMmQoJ2JsYWNrJywgeyAuLi5leHRlbnNpb25UZXh0dXJlLCB3aGVuOiAndHJhbnNtaXNzaW9uJywgb3duZXI6ICdlbmdpbmUnIH0pLFxuXG4gICAgLy8gS0hSX21hdGVyaWFsc192b2x1bWUgKHRoZSB0cmFuc21pc3Npb24gc2hhZGluZyByZWFkcyB0aGUgdGhpY2tuZXNzIGFzIHdlbGwpXG4gICAgdGhpY2tuZXNzRmFjdG9yOiBwYXJhbS5mMzIoMCwge1xuICAgICAgd2hlbjogWyd2b2x1bWUnLCAndHJhbnNtaXNzaW9uJ10sXG4gICAgICBtaW46IDAsXG4gICAgICBtYXg6IDEwLFxuICAgICAgc3RlcDogMC4wMDEsXG4gICAgICBnbHRmOiBleHRlbnNpb25GYWN0b3IoJ3ZvbHVtZScsICd0aGlja25lc3NGYWN0b3InLCAwKSxcbiAgICB9KSxcbiAgICB0aGlja25lc3NUZXh0dXJlOiBwYXJhbS50ZXh0dXJlMmQoJ3doaXRlJywge1xuICAgICAgLi4uZXh0ZW5zaW9uVGV4dHVyZSxcbiAgICAgIHdoZW46ICd0aGlja25lc3NUZXh0dXJlJyxcbiAgICAgIGdsdGY6IHRoaWNrbmVzc1RleCxcbiAgICAgIHRleHR1cmVJbmZvOiB0cnVlLFxuICAgICAgY29sb3JTcGFjZTogJ2xpbmVhcicsXG4gICAgfSksXG4gICAgYXR0ZW51YXRpb25EaXN0YW5jZTogcGFyYW0uZjMyKDAuMDAwMDAxLCB7XG4gICAgICB3aGVuOiBbJ3ZvbHVtZScsICd0cmFuc21pc3Npb24nXSxcbiAgICAgIG1pbjogMCxcbiAgICAgIG1heDogMTAwLFxuICAgICAgc3RlcDogMC4wMDAwMDEsXG4gICAgICBnbHRmOiBleHRlbnNpb25GYWN0b3IoJ3ZvbHVtZScsICdhdHRlbnVhdGlvbkRpc3RhbmNlJywgR0xURl9JTkZJTklURV9ESVNUQU5DRSwgeyBleGNsdXNpdmVNaW5pbXVtOiAwIH0pLFxuICAgIH0pLFxuICAgIGF0dGVudWF0aW9uQ29sb3I6IHBhcmFtLnZlYzMoWzEsIDEsIDFdLCB7XG4gICAgICAuLi51bml0LFxuICAgICAgd2hlbjogWyd2b2x1bWUnLCAndHJhbnNtaXNzaW9uJ10sXG4gICAgICBnbHRmOiBleHRlbnNpb25GYWN0b3IoJ3ZvbHVtZScsICdhdHRlbnVhdGlvbkNvbG9yJywgWzEsIDEsIDFdKSxcbiAgICB9KSxcblxuICAgIC8vIEtIUl9tYXRlcmlhbHNfc2hlZW5cbiAgICBzaGVlbkNvbG9yRmFjdG9yOiBwYXJhbS52ZWMzKFswLCAwLCAwXSwge1xuICAgICAgLi4udW5pdCxcbiAgICAgIHdoZW46ICdzaGVlbicsXG4gICAgICBnbHRmOiBleHRlbnNpb25GYWN0b3IoJ3NoZWVuJywgJ3NoZWVuQ29sb3JGYWN0b3InLCBbMCwgMCwgMF0pLFxuICAgIH0pLFxuICAgIHNoZWVuUm91Z2huZXNzRmFjdG9yOiBwYXJhbS5mMzIoMCwge1xuICAgICAgLi4udW5pdCxcbiAgICAgIHdoZW46ICdzaGVlbicsXG4gICAgICBnbHRmOiBleHRlbnNpb25GYWN0b3IoJ3NoZWVuJywgJ3NoZWVuUm91Z2huZXNzRmFjdG9yJywgMCksXG4gICAgfSksXG4gICAgc2hlZW5Db2xvclRleHR1cmU6IHBhcmFtLnRleHR1cmUyZCgnd2hpdGUnLCB7XG4gICAgICAuLi5leHRlbnNpb25UZXh0dXJlLFxuICAgICAgd2hlbjogJ3NoZWVuQ29sb3JUZXh0dXJlJyxcbiAgICAgIGdsdGY6IHNoZWVuQ29sb3JUZXgsXG4gICAgICB0ZXh0dXJlSW5mbzogdHJ1ZSxcbiAgICAgIGNvbG9yU3BhY2U6ICdzcmdiJyxcbiAgICB9KSxcbiAgICBzaGVlblJvdWdobmVzc1RleHR1cmU6IHBhcmFtLnRleHR1cmUyZCgnd2hpdGUnLCB7XG4gICAgICAuLi5leHRlbnNpb25UZXh0dXJlLFxuICAgICAgd2hlbjogJ3NoZWVuUm91Z2huZXNzVGV4dHVyZScsXG4gICAgICBnbHRmOiBzaGVlblJvdWdobmVzc1RleCxcbiAgICAgIHRleHR1cmVJbmZvOiB0cnVlLFxuICAgIH0pLFxuICAgIHNoZWVuTHV0VGV4dHVyZTogcGFyYW0udGV4dHVyZTJkKCdzaGVlbkx1dCcsIHsgLi4uZXh0ZW5zaW9uVGV4dHVyZSwgd2hlbjogJ3NoZWVuJywgb3duZXI6ICdlbmdpbmUnIH0pLFxuICAgIHNoZWVuRW52VGV4dHVyZTogcGFyYW0udGV4dHVyZUN1YmUoJ2JsYWNrQ3ViZScsIHtcbiAgICAgIC4uLmV4dGVuc2lvblRleHR1cmUsXG4gICAgICB3aGVuOiAnc2hlZW4nLFxuICAgICAgb3duZXI6ICdlbmdpbmUnLFxuICAgICAgaW50ZXJuYWw6IHRydWUsXG4gICAgfSksXG5cbiAgICAvLyBLSFJfbWF0ZXJpYWxzX3NwZWN1bGFyXG4gICAgc3BlY3VsYXJGYWN0b3I6IHBhcmFtLmYzMigxLCB7IC4uLnVuaXQsIHdoZW46ICdzcGVjdWxhcicsIGdsdGY6IGV4dGVuc2lvbkZhY3Rvcignc3BlY3VsYXInLCAnc3BlY3VsYXJGYWN0b3InLCAxKSB9KSxcbiAgICBzcGVjdWxhckNvbG9yRmFjdG9yOiBwYXJhbS52ZWMzKFsxLCAxLCAxXSwge1xuICAgICAgd2hlbjogJ3NwZWN1bGFyJyxcbiAgICAgIG1pbjogMCxcbiAgICAgIG1heDogMixcbiAgICAgIHN0ZXA6IDAuMDAxLFxuICAgICAgZ2x0ZjogZXh0ZW5zaW9uRmFjdG9yKCdzcGVjdWxhcicsICdzcGVjdWxhckNvbG9yRmFjdG9yJywgWzEsIDEsIDFdKSxcbiAgICB9KSxcbiAgICBzcGVjdWxhclRleHR1cmU6IHBhcmFtLnRleHR1cmUyZCgnd2hpdGUnLCB7XG4gICAgICAuLi5leHRlbnNpb25UZXh0dXJlLFxuICAgICAgd2hlbjogJ3NwZWN1bGFyVGV4dHVyZScsXG4gICAgICBnbHRmOiBzcGVjdWxhclRleCxcbiAgICAgIHRleHR1cmVJbmZvOiB0cnVlLFxuICAgIH0pLFxuICAgIHNwZWN1bGFyQ29sb3JUZXh0dXJlOiBwYXJhbS50ZXh0dXJlMmQoJ3doaXRlJywge1xuICAgICAgLi4uZXh0ZW5zaW9uVGV4dHVyZSxcbiAgICAgIHdoZW46ICdzcGVjdWxhckNvbG9yVGV4dHVyZScsXG4gICAgICBnbHRmOiBzcGVjdWxhckNvbG9yVGV4LFxuICAgICAgdGV4dHVyZUluZm86IHRydWUsXG4gICAgICBjb2xvclNwYWNlOiAnc3JnYicsXG4gICAgfSksXG5cbiAgICAvLyBLSFJfbWF0ZXJpYWxzX2lyaWRlc2NlbmNlXG4gICAgaXJpZGVzY2VuY2VGYWN0b3I6IHBhcmFtLmYzMigwLCB7XG4gICAgICAuLi51bml0LFxuICAgICAgd2hlbjogJ2lyaWRlc2NlbmNlJyxcbiAgICAgIGdsdGY6IGV4dGVuc2lvbkZhY3RvcignaXJpZGVzY2VuY2UnLCAnaXJpZGVzY2VuY2VGYWN0b3InLCAwKSxcbiAgICB9KSxcbiAgICBpcmlkZXNjZW5jZUlvcjogcGFyYW0uZjMyKDEuMywge1xuICAgICAgd2hlbjogJ2lyaWRlc2NlbmNlJyxcbiAgICAgIG1pbjogMSxcbiAgICAgIG1heDogMi41LFxuICAgICAgc3RlcDogMC4wMDEsXG4gICAgICBnbHRmOiBleHRlbnNpb25GYWN0b3IoJ2lyaWRlc2NlbmNlJywgJ2lyaWRlc2NlbmNlSW9yJywgMS4zLCB7IG1pbmltdW06IDEgfSksXG4gICAgfSksXG4gICAgaXJpZGVzY2VuY2VUaGlja25lc3NNaW5pbXVtOiBwYXJhbS5mMzIoMTAwLCB7XG4gICAgICB3aGVuOiAnaXJpZGVzY2VuY2UnLFxuICAgICAgbWluOiAwLFxuICAgICAgbWF4OiAxMDAwLFxuICAgICAgc3RlcDogMSxcbiAgICAgIGdsdGY6IGV4dGVuc2lvbkZhY3RvcignaXJpZGVzY2VuY2UnLCAnaXJpZGVzY2VuY2VUaGlja25lc3NNaW5pbXVtJywgMTAwKSxcbiAgICB9KSxcbiAgICBpcmlkZXNjZW5jZVRoaWNrbmVzc01heGltdW06IHBhcmFtLmYzMig0MDAsIHtcbiAgICAgIHdoZW46ICdpcmlkZXNjZW5jZScsXG4gICAgICBtaW46IDAsXG4gICAgICBtYXg6IDEwMDAsXG4gICAgICBzdGVwOiAxLFxuICAgICAgZ2x0ZjogZXh0ZW5zaW9uRmFjdG9yKCdpcmlkZXNjZW5jZScsICdpcmlkZXNjZW5jZVRoaWNrbmVzc01heGltdW0nLCA0MDApLFxuICAgIH0pLFxuICAgIGlyaWRlc2NlbmNlVGV4dHVyZTogcGFyYW0udGV4dHVyZTJkKCd3aGl0ZScsIHtcbiAgICAgIC4uLmV4dGVuc2lvblRleHR1cmUsXG4gICAgICB3aGVuOiAnaXJpZGVzY2VuY2VUZXh0dXJlJyxcbiAgICAgIGdsdGY6IGlyaWRlc2NlbmNlVGV4LFxuICAgICAgdGV4dHVyZUluZm86IHRydWUsXG4gICAgICBjb2xvclNwYWNlOiAnbGluZWFyJyxcbiAgICB9KSxcbiAgICBpcmlkZXNjZW5jZVRoaWNrbmVzc1RleHR1cmU6IHBhcmFtLnRleHR1cmUyZCgnd2hpdGUnLCB7XG4gICAgICAuLi5leHRlbnNpb25UZXh0dXJlLFxuICAgICAgd2hlbjogJ2lyaWRlc2NlbmNlVGhpY2tuZXNzVGV4dHVyZScsXG4gICAgICBnbHRmOiBpcmlkZXNjZW5jZVRoaWNrbmVzc1RleCxcbiAgICAgIHRleHR1cmVJbmZvOiB0cnVlLFxuICAgICAgY29sb3JTcGFjZTogJ2xpbmVhcicsXG4gICAgfSksXG5cbiAgICAvLyBLSFJfbWF0ZXJpYWxzX2FuaXNvdHJvcHlcbiAgICBhbmlzb3Ryb3B5U3RyZW5ndGg6IHBhcmFtLmYzMigwLCB7XG4gICAgICAuLi51bml0LFxuICAgICAgd2hlbjogJ2FuaXNvdHJvcHknLFxuICAgICAgZ2x0ZjogZXh0ZW5zaW9uRmFjdG9yKCdhbmlzb3Ryb3B5JywgJ2FuaXNvdHJvcHlTdHJlbmd0aCcsIDApLFxuICAgIH0pLFxuICAgIGFuaXNvdHJvcHlSb3RhdGlvbjogcGFyYW0udmVjMihbMSwgMF0sIHtcbiAgICAgIHdoZW46ICdhbmlzb3Ryb3B5JyxcbiAgICAgIG1pbjogLTEsXG4gICAgICBtYXg6IDEsXG4gICAgICBzdGVwOiAwLjAwMSxcbiAgICAgIGdsdGY6IHsgLi4uZXh0ZW5zaW9uRmFjdG9yKCdhbmlzb3Ryb3B5JywgJ2FuaXNvdHJvcHlSb3RhdGlvbicsIDApLCBlbmNvZGluZzogJ2FuZ2xlVG9EaXJlY3Rpb24nIH0sXG4gICAgfSksXG4gICAgYW5pc290cm9weVRleHR1cmU6IHBhcmFtLnRleHR1cmUyZCgnYW5pc290cm9weScsIHtcbiAgICAgIC4uLmV4dGVuc2lvblRleHR1cmUsXG4gICAgICB3aGVuOiAnYW5pc290cm9weVRleHR1cmUnLFxuICAgICAgZ2x0ZjogYW5pc290cm9weVRleCxcbiAgICAgIHRleHR1cmVJbmZvOiB0cnVlLFxuICAgICAgY29sb3JTcGFjZTogJ2xpbmVhcicsXG4gICAgfSksXG5cbiAgICAvLyBLSFJfbWF0ZXJpYWxzX2RpZmZ1c2VfdHJhbnNtaXNzaW9uXG4gICAgZGlmZnVzZVRyYW5zbWlzc2lvbkZhY3RvcjogcGFyYW0uZjMyKDAsIHtcbiAgICAgIC4uLnVuaXQsXG4gICAgICB3aGVuOiAnZGlmZnVzZVRyYW5zbWlzc2lvbicsXG4gICAgICBnbHRmOiBleHRlbnNpb25GYWN0b3IoJ2RpZmZ1c2VfdHJhbnNtaXNzaW9uJywgJ2RpZmZ1c2VUcmFuc21pc3Npb25GYWN0b3InLCAwKSxcbiAgICB9KSxcbiAgICBkaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3JGYWN0b3I6IHBhcmFtLnZlYzMoWzEsIDEsIDFdLCB7XG4gICAgICAuLi51bml0LFxuICAgICAgd2hlbjogJ2RpZmZ1c2VUcmFuc21pc3Npb24nLFxuICAgICAgZ2x0ZjogZXh0ZW5zaW9uRmFjdG9yKCdkaWZmdXNlX3RyYW5zbWlzc2lvbicsICdkaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3JGYWN0b3InLCBbMSwgMSwgMV0pLFxuICAgIH0pLFxuICAgIGRpZmZ1c2VUcmFuc21pc3Npb25UZXh0dXJlOiBwYXJhbS50ZXh0dXJlMmQoJ3doaXRlJywge1xuICAgICAgLi4uZXh0ZW5zaW9uVGV4dHVyZSxcbiAgICAgIHdoZW46ICdkaWZmdXNlVHJhbnNtaXNzaW9uVGV4dHVyZScsXG4gICAgICBnbHRmOiBkaWZmdXNlVHJhbnNtaXNzaW9uVGV4LFxuICAgICAgdGV4dHVyZUluZm86IHRydWUsXG4gICAgfSksXG4gICAgZGlmZnVzZVRyYW5zbWlzc2lvbkNvbG9yVGV4dHVyZTogcGFyYW0udGV4dHVyZTJkKCd3aGl0ZScsIHtcbiAgICAgIC4uLmV4dGVuc2lvblRleHR1cmUsXG4gICAgICB3aGVuOiAnZGlmZnVzZVRyYW5zbWlzc2lvbkNvbG9yVGV4dHVyZScsXG4gICAgICBnbHRmOiBkaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3JUZXgsXG4gICAgICB0ZXh0dXJlSW5mbzogdHJ1ZSxcbiAgICAgIGNvbG9yU3BhY2U6ICdzcmdiJyxcbiAgICB9KSxcblxuICAgIC8vIEtIUl9tYXRlcmlhbHNfZGlzcGVyc2lvblxuICAgIGRpc3BlcnNpb246IHBhcmFtLmYzMigwLCB7XG4gICAgICB3aGVuOiAnZGlzcGVyc2lvbicsXG4gICAgICBtaW46IDAsXG4gICAgICBtYXg6IDEwLFxuICAgICAgc3RlcDogMC4wMSxcbiAgICAgIGdsdGY6IGV4dGVuc2lvbkZhY3RvcignZGlzcGVyc2lvbicsICdkaXNwZXJzaW9uJywgMCwgeyBtaW5pbXVtOiAwIH0pLFxuICAgIH0pLFxuXG4gICAgLy8gQWxwaGFcbiAgICAvLyBBcHBsaWVzIHRvIGFscGhhIG1vZGUgTUFTSyBvbmx5LCBzbyB0aGUgaW1wb3J0ZXIgYW5kIHRoZSBleHBvcnRlciBoYW5kbGUgaXQgd2l0aCB0aGUgYWxwaGEgbW9kZS5cbiAgICBhbHBoYUN1dG9mZjogcGFyYW0uZjMyKDAuMDEsIHsgLi4udW5pdCwgZ2x0ZjogZ2x0ZkFscGhhQ3V0b2ZmIH0pLFxuXG4gICAgLy8gU2hhZG93IG1hcHMgKHdyaXR0ZW4gYnkgdGhlIHNoYWRvdyBzeXN0ZW0pXG4gICAgLi4uc2hhZG93TWFwUGFyYW1zLFxuICB9LFxufSk7XG5cbi8qKiBUaGUgUEJSIHViZXIgbWF0ZXJpYWwgdHlwZSdzIHNjaGVtYSB0eXBlLiAqL1xuZXhwb3J0IHR5cGUgUGJyVWJlck1hdGVyaWFsVHlwZSA9IHR5cGVvZiBQYnJVYmVyO1xuXG4vKipcbiAqIFJldHVybnMgdGhlIGdsVEYgYmluZGluZ3Mgb2YgYSBtYXRlcmlhbDogdGhvc2Ugb2YgaXRzIG1hdGVyaWFsIHR5cGUsIG9yIHRoZSBQYnJVYmVyIG9uZXMgZm9yIGEgbWF0ZXJpYWwgd2l0aG91dCBhXG4gKiBzY2hlbWEgKG5vZGUtYmFzZWQsIE1Ub29uLCAuLi4pLCB3aG9zZSBnbFRGIHBhcmFtZXRlcnMgaGF2ZSB0aGUgc2FtZSBuYW1lcy4gVGhlIGdsVEYgaW1wb3J0ZXIgYW5kIGV4cG9ydGVyIHJlYWRcbiAqIHRoZSBtYXRlcmlhbCBwYXJhbWV0ZXJzIGJ5IG5hbWUgdGhyb3VnaCB0aGVzZSBiaW5kaW5ncy5cbiAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbFxuICogQHJldHVybnMgVGhlIGJpbmRpbmdzXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXRHbHRmTWF0ZXJpYWxCaW5kaW5nc09mKG1hdGVyaWFsOiBNYXRlcmlhbCk6IEdsdGZNYXRlcmlhbEJpbmRpbmdzIHtcbiAgcmV0dXJuIGdldEdsdGZNYXRlcmlhbEJpbmRpbmdzKG1hdGVyaWFsLl9tYXRlcmlhbFR5cGU/LnNjaGVtYSA/PyBQYnJVYmVyLnNjaGVtYSk7XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsT0FBTyw4QkFBOEI7QUFDckMsT0FBTyw0QkFBNEI7QUFDbkMsT0FBTyxvQ0FBb0M7QUFDM0MsT0FBTyxrQ0FBa0M7QUFFekMsU0FBUywwQkFBMEI7QUFDbkMsU0FBb0MsK0JBQStCO0FBQ25FLFNBQVMsYUFBYTtBQUN0QixTQUFTLGlCQUFpQiw2QkFBNkIsdUJBQXVCO0FBRzlFLElBQU0sMEJBQ0osT0FBTyxpQkFBaUIsZUFBZSxlQUFlLDJCQUEyQjtBQUNuRixJQUFNLHdCQUF3QixPQUFPLGlCQUFpQixlQUFlLGVBQWUseUJBQXlCO0FBQzdHLElBQU0sZ0NBQ0osT0FBTyxrQkFBa0IsZUFBZSxnQkFBZ0IsaUNBQWlDO0FBQzNGLElBQU0sOEJBQ0osT0FBTyxrQkFBa0IsZUFBZSxnQkFBZ0IsK0JBQStCO0FBR3pGLElBQU0sT0FBTyxFQUFFLEtBQUssR0FBRyxLQUFLLEdBQUcsTUFBTSxLQUFNO0FBRzNDLElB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QUUsR0FBRyxnQkFBZ0IsY0FBYyxzQkFBc0IsQ0FBQyxHQUFHLFVBQVUsbUJBQW1CO0FBQUEsSUFDbEcsQ0FBQztBQUFBLElBQ0QsbUJBQW1CLE1BQU0sVUFBVSxjQUFjO0FBQUEsTUFDL0MsR0FBRztBQUFBLE1BQ0gsTUFBTTtBQUFBLE1BQ04sTUFBTTtBQUFBLE1BQ04sYUFBYTtBQUFBLE1BQ2IsWUFBWTtBQUFBLElBQ2QsQ0FBQztBQUFBO0FBQUEsSUFHRCwyQkFBMkIsTUFBTSxJQUFJLEdBQUc7QUFBQSxNQUN0QyxHQUFHO0FBQUEsTUFDSCxNQUFNO0FBQUEsTUFDTixNQUFNLGdCQUFnQix3QkFBd0IsNkJBQTZCLENBQUM7QUFBQSxJQUM5RSxDQUFDO0FBQUEsSUFDRCxnQ0FBZ0MsTUFBTSxLQUFLLENBQUMsR0FBRyxHQUFHLENBQUMsR0FBRztBQUFBLE1BQ3BELEdBQUc7QUFBQSxNQUNILE1BQU07QUFBQSxNQUNOLE1BQU0sZ0JBQWdCLHdCQUF3QixrQ0FBa0MsQ0FBQyxHQUFHLEdBQUcsQ0FBQyxDQUFDO0FBQUEsSUFDM0YsQ0FBQztBQUFBLElBQ0QsNEJBQTRCLE1BQU0sVUFBVSxTQUFTO0FBQUEsTUFDbkQsR0FBRztBQUFBLE1BQ0gsTUFBTTtBQUFBLE1BQ04sTUFBTTtBQUFBLE1BQ04sYUFBYTtBQUFBLElBQ2YsQ0FBQztBQUFBLElBQ0QsaUNBQWlDLE1BQU0sVUFBVSxTQUFTO0FBQUEsTUFDeEQsR0FBRztBQUFBLE1BQ0gsTUFBTTtBQUFBLE1BQ04sTUFBTTtBQUFBLE1BQ04sYUFBYTtBQUFBLE1BQ2IsWUFBWTtBQUFBLElBQ2QsQ0FBQztBQUFBO0FBQUEsSUFHRCxZQUFZLE1BQU0sSUFBSSxHQUFHO0FBQUEsTUFDdkIsTUFBTTtBQUFBLE1BQ04sS0FBSztBQUFBLE1BQ0wsS0FBSztBQUFBLE1BQ0wsTUFBTTtBQUFBLE1BQ04sTUFBTSxnQkFBZ0IsY0FBYyxjQUFjLEdBQUcsRUFBRSxTQUFTLEVBQUUsQ0FBQztBQUFBLElBQ3JFLENBQUM7QUFBQTtBQUFBO0FBQUEsSUFJRCxhQUFhLE1BQU0sSUFBSSxNQUFNLEVBQUUsR0FBRyxNQUFNLE1BQU0sZ0JBQWdCLENBQUM7QUFBQTtBQUFBLElBRy9ELEdBQUc7QUFBQSxFQUNMO0FBQ0YsQ0FBQztBQVlNLFNBQVMsMEJBQTBCLFVBQTBDO0FBN2VwRjtBQThlRSxTQUFPLHlCQUF3QixvQkFBUyxrQkFBVCxtQkFBd0IsV0FBeEIsWUFBa0MsUUFBUSxNQUFNO0FBQ2pGOyIsCiAgIm5hbWVzIjogW10KfQo=
