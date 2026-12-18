import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { DepthEncode } from './DepthEncodeMaterialType';

/**
 * Creates a material for encoding depth values into color channels.
 * This material is used for depth-based effects and shadow mapping.
 *
 * This is the untyped entry point of the {@link DepthEncode} material type: `DepthEncode.create` creates the same
 * material with typed parameters (`material.params`).
 *
 * @param options - Configuration object for the depth encode material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.depthPow - Power value for depth encoding (affects depth precision)
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Depth Encode Material instance
 */
export function createDepthEncodeMaterial(
  engine: Engine,
  {
    additionalName = '',
    isSkinning = false,
    depthPow = 1.0,
    maxInstancesNumber = 10,
  }: { additionalName?: string; isSkinning?: boolean; depthPow?: number; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof DepthEncode> {
  const material = DepthEncode.create(engine, {
    features: { skinning: isSkinning },
    additionalName,
    maxInstancesNumber,
  });
  material.params.depthPow = depthPow;
  return material;
}
