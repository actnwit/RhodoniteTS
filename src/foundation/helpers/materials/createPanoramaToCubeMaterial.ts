import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { PanoramaToCube } from './PanoramaToCubeMaterialType';

/**
 * Creates a material for converting panoramic textures to cube map format.
 * This material transforms equirectangular panoramic images into cube map textures.
 *
 * This is the option-based entry point of the {@link PanoramaToCube} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `PanoramaToCube.create` creates the same material, and literal feature options there make those parameters required
 * or absent.
 *
 * @param options - Configuration object for the panorama to cube material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Panorama to Cube Material instance
 */
export function createPanoramaToCubeMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 1 }: { additionalName?: string; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof PanoramaToCube> {
  return PanoramaToCube.create(engine, { additionalName, maxInstancesNumber });
}
