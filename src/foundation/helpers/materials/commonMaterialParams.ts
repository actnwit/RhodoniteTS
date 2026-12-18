import { AlphaMode } from '../../definitions/AlphaMode';
import type { Material } from '../../materials/core/Material';
import { setParamByName } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import type { IRenderable } from '../../textures/IRenderable';
import type { Sampler } from '../../textures/Sampler';

// Parameter definitions and glTF bindings shared by several material type schemas.

/** The ranges of the material inspector shared by many parameters. */
export const unitRange = { min: 0, max: 1, step: 0.001 } as const;
export const transformScaleRange = { min: 0, max: 10, step: 0.001 } as const;
export const transformOffsetRange = { min: -10, max: 10, step: 0.001 } as const;
export const transformRotationRange = { min: -6.2832, max: 6.2832, step: 0.001 } as const;

/**
 * The glTF binding of the alpha cutoff. It applies to alpha mode MASK only, so the importer and the exporter handle it
 * with the alpha mode (`import: false`, `export: false`); the binding gives the exporter's alpha writer and
 * `KHR_animation_pointer` its pointer.
 */
export const gltfAlphaCutoff = {
  pointer: '/alphaCutoff',
  default: 0.5,
  minimum: 0,
  import: false,
  export: false,
} as const;

const KHR_TEXTURE_TRANSFORM = '/extensions/KHR_texture_transform';

/**
 * The glTF bindings of a textureInfo object (see `GltfParamBinding`): the texture, its texture coordinate set and its
 * `KHR_texture_transform` values with their glTF defaults.
 * @param path - The JSON pointer of the textureInfo, relative to the material
 */
export const gltfTextureInfo = (path: string) =>
  ({
    texture: path,
    texCoord: `${path}/texCoord`,
    scale: { pointer: `${path}${KHR_TEXTURE_TRANSFORM}/scale`, default: [1, 1] },
    offset: { pointer: `${path}${KHR_TEXTURE_TRANSFORM}/offset`, default: [0, 0] },
    rotation: { pointer: `${path}${KHR_TEXTURE_TRANSFORM}/rotation`, default: 0 },
  }) as const;

/**
 * The image-based lighting cube maps, bound from the environment of the render pass. WebGL2 and WebGPU declare them in
 * different slots.
 */
export const iblEnvironmentTextureParams = {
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
} as const;

const maxLightNumber = (engine: Engine) => engine.config.maxLightNumber;

/**
 * The shadow map parameters, written by the shadow system, of a material type with a `shadow` feature (the
 * `RN_USE_SHADOW_MAPPING` shader code). Spread them into the schema's `params`.
 */
export const shadowMapParams = {
  depthTexture: param.texture2dArray('depthMomentArray', { min: 0, sampler: 'clamp', when: 'shadow', owner: 'engine' }),
  paraboloidDepthTexture: param.texture2dArray('depthMomentArray', {
    min: 0,
    sampler: 'clamp',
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
  pointLightShadowMapUvScale: param.f32(0.93, { when: 'shadow', owner: 'engine', hidden: true, ...unitRange }),
} as const;

/** The parameters of the materials that draw the environment cube map as the background. */
export const environmentBackgroundParams = {
  envHdriFormat: param.i32(0, { min: 0, max: 5, step: 1 }),
  envRotation: param.f32(0, transformRotationRange),
  diffuseColorFactor: param.vec4([1, 1, 1, 1], { ...unitRange, gltf: '/pbrMetallicRoughness/baseColorFactor' }),
  colorEnvTexture: param.textureCube('blackCube', { slot: 1 }),
  makeOutputSrgb: param.bool(true, { min: 0, max: 1, step: 1 }),
  inverseEnvironment: param.bool(false, { min: 0, max: 1, step: 1 }),
} as const;

/** The parameters of the materials that blur a texture in one direction. */
export const gaussianBlurParams = {
  isHorizontal: param.bool(true, { hidden: true, min: 0, max: 1, step: 1 }),
  gaussianRatio: param.f32Array(30, 0, { hidden: true, ...unitRange }),
  gaussianKernelSize: param.i32(1, { hidden: true, min: 1, max: 30, step: 1 }),
  framebufferSize: param.vec2([1, 1], { hidden: true, min: 0, max: Number.MAX_SAFE_INTEGER, step: 0.001 }),
  baseColorTexture: param.texture2d('black'),
} as const;

/** The point size and its distance attenuation (WebGL2 point clouds), read by the vertex shader. */
export const pointCloudParams = {
  pointSize: param.f32(30, { stage: 'vertex', solo: true, min: 0, max: 100, step: 0.1 }),
  pointDistanceAttenuation: param.vec3([0.0, 0.1, 0.01], { stage: 'vertex', solo: true, ...unitRange }),
} as const;

/**
 * The near and far planes of the camera that encodes the depth, which the material content sets before a material is
 * drawn.
 */
export const depthCameraPlaneParams = {
  zNearInner: param.f32(0.1, { owner: 'engine', internal: true, min: 0.0001, max: 10000, step: 0.001 }),
  zFarInner: param.f32(10000, { owner: 'engine', internal: true, min: 0.0001, max: 10000, step: 0.001 }),
} as const;

/** The features of the classic shadow map decoding material types (`ShadowMapDecodeClassic`, its variance version). */
export const classicShadowDecodeFeatures = {
  morphing: { define: 'RN_IS_MORPHING', default: false },
  skinning: { define: 'RN_IS_SKINNING', default: false },
  // Without lighting the material shows its color, darkened where it is in the shadow.
  lighting: { define: 'RN_IS_LIGHTING', default: true },
  // Shows the area out of the depth map in the debug color.
  debugging: { define: 'RN_IS_DEBUGGING', default: false },
} as const;

/** The light's view projection matrix of the classic shadow map decoding material types, set by their contents. */
export const lightViewProjectionMatrixParam = param.mat4(new Array(16).fill(0), {
  stage: 'vertex',
  owner: 'engine',
  hidden: true,
  step: 0.001,
});

/**
 * Binds a texture to a texture parameter of a material, with a sampler or with the sampler the parameter has (none, or
 * the schema's initial sampler). Unlike `setTextureParameter`, it neither adds a sampler nor changes the alpha mode:
 * the `create*Material` factories bind the textures their options give as the materials used to start with them.
 * @param material - The material
 * @param name - The texture parameter
 * @param texture - The texture, or a color attachment of a framebuffer (a render target texture)
 * @param sampler - The sampler; the parameter's current sampler when omitted
 */
export function bindInitialTexture(
  material: Material,
  name: string,
  texture: AbstractTexture | IRenderable,
  sampler?: Sampler
) {
  const current = material._getTextureBinding(name) as [number, AbstractTexture, Sampler | undefined] | undefined;
  material._setTextureBinding(name, texture as AbstractTexture, sampler ?? current?.[2]);
}

/** The texture parameters for which the deprecated `setTextureParameter` also set the alpha mode. */
const BASE_COLOR_TEXTURES = new Set(['baseColorTexture', 'diffuseColorTexture']);

/**
 * Sets a texture parameter by name as the deprecated `Material.setTextureParameter` did: a transparent texture bound to
 * the base color switches the material to `AlphaMode.Blend`. The engine code that kept that behavior calls this, so
 * that dropping it later is a change in one place.
 * @internal
 * @param material - The material
 * @param name - The texture parameter
 * @param texture - The texture
 * @param sampler - The sampler; a shared linear, repeating sampler when omitted
 * @returns Whether the material has the parameter
 */
export function setTextureParamWithLegacyAlpha(
  material: Material,
  name: string,
  texture: AbstractTexture,
  sampler?: Sampler
): boolean {
  const before = material._getTextureBinding(name);
  if (setParamByName(material, name, { texture, sampler }).isErr()) {
    return false;
  }
  // As setTextureParameter, only when the binding changed: binding the same texture and sampler again keeps an alpha
  // mode the caller has set since.
  const after = material._getTextureBinding(name);
  const changed = before?.[1] !== after?.[1] || before?.[2] !== after?.[2];
  if (changed && BASE_COLOR_TEXTURES.has(name) && texture.isTransparent) {
    material.alphaMode = AlphaMode.Blend;
  }
  return true;
}
