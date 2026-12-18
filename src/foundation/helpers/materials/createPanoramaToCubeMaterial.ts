import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { PanoramaToCube } from './PanoramaToCubeMaterialType';

/**
 * Creates a material for converting panoramic textures to cube map format.
 * This material transforms equirectangular panoramic images into cube map textures.
 *
 * This is the untyped entry point of the {@link PanoramaToCube} material type: `PanoramaToCube.create` creates the same material with
 * typed parameters (`material.params`).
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
