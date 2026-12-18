import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { GaussianBlurMaterial } from './GaussianBlurMaterialType';

/**
 * Creates a material for Gaussian blur post-processing effects.
 * This material applies Gaussian blur for various effects like depth of field or bloom.
 *
 * This is the untyped entry point of the {@link GaussianBlurMaterial} material type: `GaussianBlurMaterial.create` creates the same material with
 * typed parameters (`material.params`).
 *
 * @param options - Configuration object for the Gaussian blur material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Gaussian Blur Material instance
 */
export function createGaussianBlurMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 10 }: { additionalName?: string; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof GaussianBlurMaterial> {
  return GaussianBlurMaterial.create(engine, { additionalName, maxInstancesNumber });
}
