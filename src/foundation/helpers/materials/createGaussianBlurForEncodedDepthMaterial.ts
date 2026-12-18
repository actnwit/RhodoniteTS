import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { GaussianBlurForEncodedDepth } from './GaussianBlurForEncodedDepthMaterialType';

/**
 * Creates a material for Gaussian blur applied to encoded depth textures.
 * This material is used for creating soft shadows by blurring depth maps.
 *
 * This is the untyped entry point of the {@link GaussianBlurForEncodedDepth} material type: `GaussianBlurForEncodedDepth.create` creates the same material with
 * typed parameters (`material.params`).
 *
 * @param options - Configuration object for the Gaussian blur material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Gaussian Blur for Encoded Depth Material instance
 */
export function createGaussianBlurForEncodedDepthMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 10 }: { additionalName?: string; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof GaussianBlurForEncodedDepth> {
  return GaussianBlurForEncodedDepth.create(engine, { additionalName, maxInstancesNumber });
}
