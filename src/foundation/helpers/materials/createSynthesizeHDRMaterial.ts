import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import { bindInitialTexture } from './commonMaterialParams';
import { SynthesizeHDR } from './SynthesizeHDRMaterialType';

/**
 * Creates a material for synthesizing HDR (High Dynamic Range) textures.
 * This material adds up to six textures, each weighted by its `synthesizeCoefficient`, e.g. for glare effects.
 *
 * This is the untyped entry point of the {@link SynthesizeHDR} material type: `SynthesizeHDR.create` creates the same
 * material with typed parameters (`material.params`).
 *
 * @param options - Configuration object for the HDR synthesis material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param synthesizeTextures - The textures to synthesize (up to six)
 * @returns A configured Synthesize HDR Material instance
 */
export function createSynthesizeHDRMaterial(
  engine: Engine,
  {
    additionalName = '',
    maxInstancesNumber = 1,
  }: {
    additionalName?: string;
    maxInstancesNumber?: Count;
  },
  synthesizeTextures: AbstractTexture[]
): MaterialOfType<typeof SynthesizeHDR> {
  const material = SynthesizeHDR.create(engine, { additionalName, maxInstancesNumber });
  synthesizeTextures.slice(0, 6).forEach((texture, i) => {
    bindInitialTexture(material, `synthesize${i}Texture`, texture);
  });
  return material;
}
