import { param } from '../../materials/schema/MaterialParams';
import type { Engine } from '../../system/Engine';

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
