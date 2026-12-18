import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { GaussianBlurForEncodedDepth } from './GaussianBlurForEncodedDepthMaterialType';

/**
 * Creates a material for Gaussian blur applied to encoded depth textures.
 * This material is used for creating soft shadows by blurring depth maps.
 *
 * This is the option-based entry point of the {@link GaussianBlurForEncodedDepth} material type. It returns a typed
 * material (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `GaussianBlurForEncodedDepth.create` creates the same material, and literal feature options there make those
 * parameters required or absent.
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
