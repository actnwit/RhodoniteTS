import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { PrefilterIBL } from './PrefilterIBLMaterialType';

/**
 * Creates a material for prefiltering IBL (Image-Based Lighting) environment maps.
 * This material generates prefiltered mipmap levels for environment map reflections.
 *
 * This is the option-based entry point of the {@link PrefilterIBL} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `PrefilterIBL.create` creates the same material, and literal feature options there make those parameters required or
 * absent.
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
