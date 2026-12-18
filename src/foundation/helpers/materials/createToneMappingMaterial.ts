import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { ToneMapping } from './ToneMappingMaterialType';

/**
 * Creates a material for tone mapping HDR content to LDR display.
 * This material converts high dynamic range colors to displayable range using tone mapping algorithms.
 *
 * This is the untyped entry point of the {@link ToneMapping} material type: `ToneMapping.create` creates the same material with
 * typed parameters (`material.params`).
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
