import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { FXAA3Quality } from './FXAA3QualityMaterialType';

/**
 * Creates a FXAA (Fast Approximate Anti-Aliasing) post-processing material.
 * This material applies FXAA3 quality anti-aliasing to reduce edge aliasing.
 *
 * This is the untyped entry point of the {@link FXAA3Quality} material type: `FXAA3Quality.create` creates the same material with
 * typed parameters (`material.params`).
 *
 * @param options - Configuration object for the FXAA material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured FXAA3 Quality Material instance
 */
export function createFXAA3QualityMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 1 }: { additionalName?: string; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof FXAA3Quality> {
  return FXAA3Quality.create(engine, { additionalName, maxInstancesNumber });
}
