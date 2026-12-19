import type { Vrm0xMaterialProperty } from '../../../types';
import type { Count } from '../../../types/CommonTypes';
import { RenderBackend } from '../../definitions';
import { AlphaMode } from '../../definitions/AlphaMode';
import { Blend } from '../../definitions/Blend';
import { MToon0xMaterialContent } from '../../materials/contents/MToon0xMaterialContent';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import type { Sampler } from '../../textures/Sampler';
import { MToon0x } from './MToon0xMaterialType';

/** The Unity shader float properties of an MToon 0.x material without VRM material properties. */
const DEFAULT_FLOAT_PROPERTIES: Record<string, number> = {
  _BlendMode: 0,
  _BumpScale: 1,
  _CullMode: 2,
  _Cutoff: 0.5,
  _DebugMode: 0,
  _DstBlend: 0,
  _IndirectLightIntensity: 0.1,
  _LightColorAttenuation: 0,
  _OutlineColorMode: 0,
  _OutlineCullMode: 1,
  _OutlineLightingMix: 1,
  _OutlineScaledMaxDistance: 1,
  _OutlineWidth: 0.5,
  _OutlineWidthMode: 0,
  _ReceiveShadowRate: 1,
  _RimFresnelPower: 1,
  _RimLift: 0,
  _RimLightingMix: 0,
  _ShadeShift: 0,
  _ShadeToony: 0.9,
  _ShadingGradeRate: 1,
  _SrcBlend: 1,
  _ZWrite: 1,
  _UvAnimScrollX: 0,
  _UvAnimScrollY: 0,
  _UvAnimRotation: 0,
};

/** The Unity shader vector properties of an MToon 0.x material without VRM material properties. */
const DEFAULT_VECTOR_PROPERTIES: Record<string, readonly number[]> = {
  _Color: [1, 1, 1, 1],
  _EmissionColor: [0, 0, 0],
  _OutlineColor: [0, 0, 0, 1],
  _ShadeColor: [0.97, 0.81, 0.86, 1],
  _RimColor: [0, 0, 0],
};

const FUNC_ADD = 32774;
const MAX = 32776;

/**
 * Creates an MToon 0.x material for VRM character rendering with toon shading.
 * This material implements the MToon 0.x specification for anime/toon-style rendering.
 *
 * The VRM 0.x material properties (Unity shader properties) set the features (outline, blend and debug modes), the
 * parameters and the render state (blending, culling, depth write) of the {@link MToon0x} material.
 *
 * @param options - Configuration object for the MToon 0.x material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isMorphing - Enable morph target animation support
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.isLighting - Enable lighting calculations
 * @param options.useTangentAttribute - Use tangent attributes for normal mapping
 * @param options.isOutline - Enable outline rendering
 * @param options.materialProperties - MToon material property definitions
 * @param options.textures - Unused; the importer binds the textures
 * @param options.samplers - Unused; the importer binds the textures with their samplers
 * @param options.debugMode - Debug mode settings (overrides `_DebugMode`)
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param options.makeOutputSrgb - Whether to convert output to sRGB color space
 * @returns A configured MToon 0.x Material instance
 */
export function createMToon0xMaterial(
  engine: Engine,
  {
    additionalName = '',
    isMorphing = false,
    isSkinning = false,
    isLighting = true,
    useTangentAttribute = false,
    isOutline = false,
    materialProperties,
    debugMode,
    maxInstancesNumber = engine.config.materialCountPerBufferView,
    makeOutputSrgb = true,
  }: {
    additionalName?: string;
    isMorphing?: boolean;
    isSkinning?: boolean;
    isLighting?: boolean;
    useTangentAttribute?: boolean;
    isOutline?: boolean;
    materialProperties?: Vrm0xMaterialProperty;
    textures?: any[];
    samplers?: Sampler[];
    debugMode?: any;
    maxInstancesNumber?: Count;
    makeOutputSrgb?: boolean;
  }
): MaterialOfType<typeof MToon0x> {
  const floatProperties: Record<string, number | undefined> =
    materialProperties?.floatProperties ?? DEFAULT_FLOAT_PROPERTIES;
  const vectorProperties: Record<string, readonly number[] | undefined> =
    materialProperties?.vectorProperties ?? DEFAULT_VECTOR_PROPERTIES;
  const textureProperties: Record<string, number | undefined> = materialProperties?.textureProperties ?? {};
  const float = (name: string) => floatProperties[name] ?? DEFAULT_FLOAT_PROPERTIES[name];
  const rgba = (name: string) => {
    const v = vectorProperties[name] ?? DEFAULT_VECTOR_PROPERTIES[name];
    return [v[0], v[1], v[2], v[3] ?? 1] as const;
  };
  const rgb = (name: string) => {
    const v = rgba(name);
    return [v[0], v[1], v[2]] as const;
  };

  const debug = debugMode ? debugMode : float('_DebugMode');
  const blendMode = float('_BlendMode');
  const outlineWidthMode = float('_OutlineWidthMode');
  const outlineColorMode = float('_OutlineColorMode');
  const material = MToon0x.create(engine, {
    additionalName,
    maxInstancesNumber,
    features: {
      lighting: isLighting,
      skinning: isSkinning,
      morphing: isMorphing,
      tangentAttribute: useTangentAttribute,
      outline: isOutline,
      outlineNone: isOutline && outlineWidthMode === 0,
      outlineWidthWorld: isOutline && outlineWidthMode === 1,
      outlineWidthScreen: isOutline && outlineWidthMode === 2,
      outlineColorFixed: isOutline && outlineColorMode === 0,
      outlineColorMixed: isOutline && outlineColorMode === 1,
      bumpMap: (textureProperties._BumpMap ?? -1) >= 0,
      outlineWidthTexture: (textureProperties._OutlineWidthTexture ?? -1) >= 0,
      debugNormal: debug === 1,
      debugLitShadeRate: debug === 2,
      alphaTest: blendMode === 1,
      alphaBlend: blendMode === 2 || blendMode === 3,
    },
  });

  const params = material.params;
  params.cutoff = float('_Cutoff');
  params.litColor = rgba('_Color');
  params.shadeColor = rgb('_ShadeColor');
  params.bumpScale = float('_BumpScale');
  params.receiveShadowRate = float('_ReceiveShadowRate');
  params.shadingGradeRate = float('_ShadingGradeRate');
  params.shadeShift = float('_ShadeShift');
  params.shadeToony = float('_ShadeToony');
  params.lightColorAttenuation = float('_LightColorAttenuation');
  params.indirectLightIntensity = float('_IndirectLightIntensity');
  params.rimColor = rgb('_RimColor');
  params.rimLightingMix = float('_RimLightingMix');
  params.rimFresnelPower = float('_RimFresnelPower');
  params.rimLift = float('_RimLift');
  params.emissionColor = rgb('_EmissionColor');
  params.uvAnimationScrollXSpeedFactor = float('_UvAnimScrollX');
  params.uvAnimationScrollYSpeedFactor = float('_UvAnimScrollY');
  params.uvAnimationRotationSpeedFactor = float('_UvAnimRotation');
  params.makeOutputSrgb = makeOutputSrgb;
  if (isOutline) {
    params.outlineWidth = float('_OutlineWidth');
    params.outlineScaledMaxDistance = float('_OutlineScaledMaxDistance');
    params.outlineColor = rgb('_OutlineColor');
    params.outlineLightingMix = float('_OutlineLightingMix');
  }

  // Blending
  if (blendMode !== 0) {
    material.alphaMode = blendMode === 1 ? AlphaMode.Mask : AlphaMode.Blend;
    const blendEquationModeAlpha = getUsableBlendEquationModeAlpha(engine);
    // Factors without a Rhodonite counterpart (e.g. DST_COLOR) keep the default (premultiplied alpha).
    const srcFactor = Blend.from(MToon0xMaterialContent.unityBlendEnumCorrespondence(float('_SrcBlend')));
    const dstFactor = Blend.from(MToon0xMaterialContent.unityBlendEnumCorrespondence(float('_DstBlend')));
    const factors = { ...(srcFactor != null ? { srcFactor } : {}), ...(dstFactor != null ? { dstFactor } : {}) };
    material.renderState.blendColor = { operation: Blend.from(FUNC_ADD), ...factors };
    material.renderState.blendAlpha = { operation: Blend.from(blendEquationModeAlpha), ...factors };
  }

  // Culling: 0 off, 1 front faces, 2 back faces
  const cullMode = float(isOutline ? '_OutlineCullMode' : '_CullMode');
  if (cullMode === 0) {
    material.renderState.cullMode = 'none';
  } else if (cullMode === 1 || cullMode === 2) {
    material.renderState.cullMode = cullMode === 2 ? 'back' : 'front';
  }

  material.renderState.depthWriteWhenBlend = float('_ZWrite') === 1;

  return material;
}

/**
 * Returns the blend equation of the alpha channel of transparent MToon materials: MAX where the backend supports it.
 * @param engine - The engine
 */
function getUsableBlendEquationModeAlpha(engine: Engine): number {
  if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
    return MAX;
  }
  const glw = engine.webglResourceRepository.currentWebGLContextWrapper;
  const gl = glw!.getRawContextAsWebGL2();
  if (glw!.isWebGL2) {
    return gl.MAX;
  }
  if (glw!.webgl1ExtBM) {
    return glw!.webgl1ExtBM.MAX_EXT;
  }
  return gl.FUNC_ADD;
}
