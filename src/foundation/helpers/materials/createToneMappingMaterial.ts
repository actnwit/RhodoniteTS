import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { ToneMapping } from './ToneMappingMaterialType';

/**
 * Creates a material for tone mapping HDR content to LDR display.
 * This material converts high dynamic range colors to displayable range using tone mapping algorithms.
 *
 * This is the option-based entry point of the {@link ToneMapping} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `ToneMapping.create` creates the same material, and literal feature options there make those parameters required or
 * absent.
 *
 * @param options - Configuration object for the tone mapping material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Tone Mapping Material instance
 */
export function createToneMappingMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 1 }: { additionalName?: string; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof ToneMapping> {
  return ToneMapping.create(engine, { additionalName, maxInstancesNumber });
}
