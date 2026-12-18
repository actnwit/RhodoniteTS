import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { GammaCorrection } from './GammaCorrectionMaterialType';

/**
 * Creates a material for gamma correction post-processing.
 * This material applies gamma correction to convert linear color space to sRGB.
 *
 * This is the untyped entry point of the {@link GammaCorrection} material type: `GammaCorrection.create` creates the same material with
 * typed parameters (`material.params`).
 *
 * @param options - Configuration object for the gamma correction material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Gamma Correction Material instance
 */
export function createGammaCorrectionMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 1 }: { additionalName?: string; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof GammaCorrection> {
  return GammaCorrection.create(engine, { additionalName, maxInstancesNumber });
}
