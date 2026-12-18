import type { Count } from '../../../types/CommonTypes';
import type { Vrm1_Material } from '../../../types/VRMC_materials_mtoon';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import type { Sampler } from '../../textures/Sampler';
import { MToon1 } from './MToon1MaterialType';

/** The `outlineWidthMode` parameter values of the VRMC_materials_mtoon outline width modes. */
const OUTLINE_WIDTH_MODES = { none: 0, worldCoordinates: 1, screenCoordinates: 2 } as const;

/**
 * Creates an MToon 1.0 material for VRM 1.0 character rendering with enhanced toon shading.
 * This material implements the MToon 1.0 specification with improved features over 0.x.
 *
 * The glTF importer sets the parameters stored in the material JSON (the bindings of the {@link MToon1} schema); this
 * function sets up the features, the culling, the depth write and the outline width mode from it.
 *
 * @param options - Configuration object for the MToon 1.0 material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isMorphing - Enable morph target animation support
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.isLighting - Enable lighting calculations
 * @param options.useTangentAttribute - Unused
 * @param options.isOutline - Enable outline rendering
 * @param options.materialJson - MToon 1.0 material JSON definition
 * @param options.textures - Unused
 * @param options.samplers - Unused
 * @param options.debugMode - Unused
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param options.makeOutputSrgb - Whether to convert output to sRGB color space
 * @returns A configured MToon 1.0 Material instance
 */
export function createMToon1Material(
  engine: Engine,
  {
    additionalName = '',
    isMorphing = false,
    isSkinning = false,
    isLighting = true,
    isOutline = false,
    materialJson,
    maxInstancesNumber = engine.config.materialCountPerBufferView,
    makeOutputSrgb = true,
  }: {
    additionalName?: string;
    isMorphing?: boolean;
    isSkinning?: boolean;
    isLighting?: boolean;
    useTangentAttribute?: boolean;
    isOutline?: boolean;
    materialJson: Vrm1_Material;
    textures?: any[];
    samplers?: Sampler[];
    debugMode?: any;
    maxInstancesNumber?: Count;
    makeOutputSrgb?: boolean;
  }
): MaterialOfType<typeof MToon1> {
  const mToon = materialJson.extensions.VRMC_materials_mtoon;
  const material = MToon1.create(engine, {
    additionalName,
    maxInstancesNumber,
    features: {
      lighting: isLighting,
      skinning: isSkinning,
      morphing: isMorphing,
      outline: isOutline,
      normalTexture: materialJson.normalTexture != null,
      alphaTest: materialJson.alphaMode === 'MASK',
    },
  });

  // The outline pass draws the back faces.
  if (isOutline) {
    material.cullFace = true;
    material.cullFaceBack = false;
  } else if (materialJson.doubleSided) {
    material.cullFace = false;
  } else {
    material.cullFace = true;
    material.cullFaceBack = true;
  }
  material.zWriteWhenBlend = mToon.transparentWithZWrite ?? false;
  material.params.makeOutputSrgb = makeOutputSrgb;
  const outlineWidthMode = OUTLINE_WIDTH_MODES[mToon.outlineWidthMode as keyof typeof OUTLINE_WIDTH_MODES];
  if (outlineWidthMode != null) {
    material.params.outlineWidthMode = outlineWidthMode;
  }

  return material;
}
