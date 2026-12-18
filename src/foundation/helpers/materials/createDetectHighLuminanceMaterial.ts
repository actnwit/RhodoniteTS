import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import { bindInitialTexture } from './commonMaterialParams';
import { DetectHighLuminance } from './DetectHighLuminanceMaterialType';

/**
 * Creates a material for detecting high luminance areas in textures.
 * This material is typically used in HDR rendering pipelines for bloom effects.
 *
 * This is the option-based entry point of the {@link DetectHighLuminance} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `DetectHighLuminance.create` creates the same material, and literal feature options there make those parameters
 * required or absent.
 *
 * @param options - Configuration object for the high luminance detection material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param textureToDetectHighLuminance - The texture to analyze for high luminance areas
 * @returns A configured Detect High Luminance Material instance
 */
export function createDetectHighLuminanceMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 5 }: { additionalName?: string; maxInstancesNumber?: Count },
  textureToDetectHighLuminance: AbstractTexture
): MaterialOfType<typeof DetectHighLuminance> {
  const material = DetectHighLuminance.create(engine, { additionalName, maxInstancesNumber });
  bindInitialTexture(material, 'baseColorTexture', textureToDetectHighLuminance);
  return material;
}
