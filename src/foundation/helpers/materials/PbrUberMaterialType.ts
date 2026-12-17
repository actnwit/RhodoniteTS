import pbrSingleShaderFragment_ from '../../../webgl/shaderity_shaders/PbrSingleShader/PbrSingleShader.frag';
import pbrSingleShaderVertex_ from '../../../webgl/shaderity_shaders/PbrSingleShader/PbrSingleShader.vert';
import pbrSingleShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/PbrSingleShader/PbrSingleShader.frag';
import pbrSingleShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/PbrSingleShader/PbrSingleShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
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
    baseColorFactor: param.vec4([1, 1, 1, 1], unit),
    baseColorTexture: param.texture2d('white', coreTexture(1)),
    baseColorTextureTransformScale: param.vec2([1, 1], transformScale),
    baseColorTextureTransformOffset: param.vec2([0, 0], transformOffset),
    baseColorTextureTransformRotation: param.f32(0, transformRotation),
    baseColorTexcoordIndex: param.i32(0, { ...texcoordIndex, webgpu: { kind: 'f32' } }),

    // Metallic roughness
    metallicFactor: param.f32(1, unit),
    roughnessFactor: param.f32(1, unit),
    metallicRoughnessTexture: param.texture2d('white', coreTexture(2)),
    metallicRoughnessTextureTransformScale: param.vec2([1, 1], transformScale),
    metallicRoughnessTextureTransformOffset: param.vec2([0, 0], transformOffset),
    metallicRoughnessTextureTransformRotation: param.f32(0, transformRotation),
    metallicRoughnessTexcoordIndex: param.i32(0, { ...texcoordIndex, webgpu: { kind: 'f32' } }),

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
    ior: param.f32(1.5, { min: 1, max: 2.5, step: 0.001 }),

    // Normal
    normalTexture: param.texture2d('black', { ...coreTexture(3), when: 'normalTexture' }),
    normalScale: param.f32(1, { when: 'normalTexture', min: 0, max: 2, step: 0.01 }),
    normalTextureTransformScale: param.vec2([1, 1], transformScale),
    normalTextureTransformOffset: param.vec2([0, 0], transformOffset),
    normalTextureTransformRotation: param.f32(0, transformRotation),
    normalTexcoordIndex: param.i32(0, { ...texcoordIndex, webgpu: { kind: 'f32' } }),

    // Occlusion
    occlusionTexture: param.texture2d('white', { ...coreTexture(4), when: 'occlusion' }),
    occlusionTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'occlusion', webgpu: { kind: 'u32' } }),
    occlusionTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'occlusion' }),
    occlusionTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'occlusion' }),
    occlusionTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'occlusion' }),
    occlusionStrength: param.f32(1, { ...unit, when: 'occlusion' }),

    // Emissive
    emissiveTexture: param.texture2d('white', { ...coreTexture(5), when: 'emissive' }),
    emissiveTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'emissive', webgpu: { kind: 'u32' } }),
    emissiveTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'emissive' }),
    emissiveTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'emissive' }),
    emissiveTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'emissive' }),
    emissiveFactor: param.vec3([0, 0, 0], unit),
    emissiveStrength: param.f32(1, { when: 'emissiveStrength', min: 0, max: 100, step: 0.01 }),

    // KHR_materials_clearcoat
    clearcoatFactor: param.f32(0, { ...unit, when: 'clearcoat' }),
    clearcoatRoughnessFactor: param.f32(0, { ...unit, when: 'clearcoat' }),
    clearcoatTexture: param.texture2d('white', { ...extensionTexture, when: 'clearcoat' }),
    clearcoatRoughnessTexture: param.texture2d('white', { ...extensionTexture, when: 'clearcoat' }),
    clearcoatNormalTexture: param.texture2d('blue', { ...extensionTexture, when: 'clearcoat' }),
    clearcoatTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'clearcoat' }),
    clearcoatTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'clearcoat' }),
    clearcoatTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'clearcoat' }),
    clearcoatRoughnessTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'clearcoat' }),
    clearcoatRoughnessTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'clearcoat' }),
    clearcoatRoughnessTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'clearcoat' }),
    clearcoatNormalTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'clearcoat' }),
    clearcoatNormalTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'clearcoat' }),
    clearcoatNormalTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'clearcoat' }),
    clearcoatTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'clearcoat', webgpu: { kind: 'u32' } }),
    clearcoatRoughnessTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'clearcoat', webgpu: { kind: 'u32' } }),
    clearcoatNormalTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'clearcoat', webgpu: { kind: 'u32' } }),

    // KHR_materials_transmission
    transmissionFactor: param.f32(0, { ...unit, when: 'transmission' }),
    transmissionTexture: param.texture2d('white', { ...extensionTexture, when: 'transmission' }),
    backBufferTexture: param.texture2d('black', { ...extensionTexture, when: 'transmission', owner: 'engine' }),
    transmissionTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'transmission' }),
    transmissionTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'transmission' }),
    transmissionTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'transmission' }),
    transmissionTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'transmission', webgpu: { kind: 'u32' } }),

    // KHR_materials_volume (the transmission shading reads the thickness as well)
    thicknessFactor: param.f32(0, { when: ['volume', 'transmission'], min: 0, max: 10, step: 0.001 }),
    thicknessTexture: param.texture2d('white', { ...extensionTexture, when: 'volume' }),
    attenuationDistance: param.f32(0.000001, { when: ['volume', 'transmission'], min: 0, max: 100, step: 0.000001 }),
    attenuationColor: param.vec3([1, 1, 1], { ...unit, when: ['volume', 'transmission'] }),
    thicknessTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: ['volume', 'transmission'] }),
    thicknessTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: ['volume', 'transmission'] }),
    thicknessTextureTransformRotation: param.f32(0, { ...transformRotation, when: ['volume', 'transmission'] }),
    thicknessTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: ['volume', 'transmission'],
      webgpu: { kind: 'u32' },
    }),

    // KHR_materials_sheen
    sheenColorFactor: param.vec3([0, 0, 0], { ...unit, when: 'sheen' }),
    sheenRoughnessFactor: param.f32(0, { ...unit, when: 'sheen' }),
    sheenColorTexture: param.texture2d('white', { ...extensionTexture, when: 'sheen' }),
    sheenRoughnessTexture: param.texture2d('white', { ...extensionTexture, when: 'sheen' }),
    sheenLutTexture: param.texture2d('sheenLut', { ...extensionTexture, when: 'sheen', owner: 'engine' }),
    sheenEnvTexture: param.textureCube('blackCube', {
      ...extensionTexture,
      when: 'sheen',
      owner: 'engine',
      internal: true,
    }),
    sheenColorTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'sheen' }),
    sheenColorTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'sheen' }),
    sheenColorTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'sheen' }),
    sheenColorTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'sheen', webgpu: { kind: 'u32' } }),
    sheenRoughnessTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'sheen' }),
    sheenRoughnessTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'sheen' }),
    sheenRoughnessTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'sheen' }),
    sheenRoughnessTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'sheen', webgpu: { kind: 'u32' } }),

    // KHR_materials_specular
    specularFactor: param.f32(1, { ...unit, when: 'specular' }),
    specularColorFactor: param.vec3([1, 1, 1], { when: 'specular', min: 0, max: 2, step: 0.001 }),
    specularTexture: param.texture2d('white', { ...extensionTexture, when: 'specular' }),
    specularColorTexture: param.texture2d('white', { ...extensionTexture, when: 'specular' }),
    specularTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'specular' }),
    specularTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'specular' }),
    specularTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'specular' }),
    specularTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'specular', webgpu: { kind: 'u32' } }),
    specularColorTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'specular' }),
    specularColorTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'specular' }),
    specularColorTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'specular' }),
    specularColorTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'specular', webgpu: { kind: 'u32' } }),

    // KHR_materials_iridescence
    iridescenceFactor: param.f32(0, { ...unit, when: 'iridescence' }),
    iridescenceIor: param.f32(1.3, { when: 'iridescence', min: 1, max: 2.5, step: 0.001 }),
    iridescenceThicknessMinimum: param.f32(100, { when: 'iridescence', min: 0, max: 1000, step: 1 }),
    iridescenceThicknessMaximum: param.f32(400, { when: 'iridescence', min: 0, max: 1000, step: 1 }),
    iridescenceTexture: param.texture2d('white', { ...extensionTexture, when: 'iridescence' }),
    iridescenceThicknessTexture: param.texture2d('white', { ...extensionTexture, when: 'iridescence' }),
    iridescenceTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'iridescence' }),
    iridescenceTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'iridescence' }),
    iridescenceTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'iridescence' }),
    iridescenceTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'iridescence', webgpu: { kind: 'u32' } }),
    iridescenceThicknessTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'iridescence' }),
    iridescenceThicknessTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'iridescence' }),
    iridescenceThicknessTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'iridescence' }),
    iridescenceThicknessTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'iridescence',
      webgpu: { kind: 'u32' },
    }),

    // KHR_materials_anisotropy
    anisotropyStrength: param.f32(0, { ...unit, when: 'anisotropy' }),
    anisotropyRotation: param.vec2([1, 0], { when: 'anisotropy', min: -1, max: 1, step: 0.001 }),
    anisotropyTexture: param.texture2d('anisotropy', { ...extensionTexture, when: 'anisotropy' }),
    anisotropyTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'anisotropy' }),
    anisotropyTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'anisotropy' }),
    anisotropyTextureTransformRotation: param.f32(0, { ...transformRotation, when: 'anisotropy' }),
    anisotropyTexcoordIndex: param.i32(0, { ...texcoordIndex, when: 'anisotropy', webgpu: { kind: 'u32' } }),

    // KHR_materials_diffuse_transmission
    diffuseTransmissionFactor: param.f32(0, { ...unit, when: 'diffuseTransmission' }),
    diffuseTransmissionColorFactor: param.vec3([1, 1, 1], { ...unit, when: 'diffuseTransmission' }),
    diffuseTransmissionTexture: param.texture2d('white', { ...extensionTexture, when: 'diffuseTransmission' }),
    diffuseTransmissionColorTexture: param.texture2d('white', { ...extensionTexture, when: 'diffuseTransmission' }),
    diffuseTransmissionTextureTransformScale: param.vec2([1, 1], { ...transformScale, when: 'diffuseTransmission' }),
    diffuseTransmissionTextureTransformOffset: param.vec2([0, 0], { ...transformOffset, when: 'diffuseTransmission' }),
    diffuseTransmissionTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'diffuseTransmission',
    }),
    diffuseTransmissionTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'diffuseTransmission',
      webgpu: { kind: 'u32' },
    }),
    diffuseTransmissionColorTextureTransformScale: param.vec2([1, 1], {
      ...transformScale,
      when: 'diffuseTransmission',
    }),
    diffuseTransmissionColorTextureTransformOffset: param.vec2([0, 0], {
      ...transformOffset,
      when: 'diffuseTransmission',
    }),
    diffuseTransmissionColorTextureTransformRotation: param.f32(0, {
      ...transformRotation,
      when: 'diffuseTransmission',
    }),
    diffuseTransmissionColorTexcoordIndex: param.i32(0, {
      ...texcoordIndex,
      when: 'diffuseTransmission',
      webgpu: { kind: 'u32' },
    }),

    // KHR_materials_dispersion
    dispersion: param.f32(0, { when: 'dispersion', min: 0, max: 10, step: 0.01 }),

    // Alpha
    alphaCutoff: param.f32(0.01, unit),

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
