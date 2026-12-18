import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { PrefilterIBL } from './PrefilterIBLMaterialType';

/**
 * Creates a material for prefiltering IBL (Image-Based Lighting) environment maps.
 * This material generates prefiltered mipmap levels for environment map reflections.
 *
 * This is the untyped entry point of the {@link PrefilterIBL} material type: `PrefilterIBL.create` creates the same material with
 * typed parameters (`material.params`).
 *
 * @param options - Configuration object for the IBL prefilter material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Prefilter IBL Material instance
 */
export function createPrefilterIBLMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 1 }: { additionalName?: string; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof PrefilterIBL> {
  return PrefilterIBL.create(engine, { additionalName, maxInstancesNumber });
}
