import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { ParaboloidDepthMomentEncode } from './ParaboloidDepthMomentEncodeMaterialType';

/**
 * Creates a material for encoding depth moments in paraboloid projection.
 * This material is used for omnidirectional shadow mapping with paraboloid projections.
 *
 * This is the option-based entry point of the {@link ParaboloidDepthMomentEncode} material type. It returns a typed
 * material (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `ParaboloidDepthMomentEncode.create` creates the same material, and literal feature options there make those
 * parameters required or absent.
 *
 * @param options - Configuration object for the paraboloid depth material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.isMorphing - Enable morph target animation support
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Paraboloid Depth Moment Encode Material instance
 */
export function createParaboloidDepthMomentEncodeMaterial(
  engine: Engine,
  {
    additionalName = '',
    isSkinning = true,
    isMorphing = false,
    maxInstancesNumber = engine.config.materialCountPerBufferView,
  }: {
    additionalName?: string;
    isSkinning?: boolean;
    isMorphing?: boolean;
    maxInstancesNumber?: Count;
  } = {}
): MaterialOfType<typeof ParaboloidDepthMomentEncode> {
  return ParaboloidDepthMomentEncode.create(engine, {
    features: { skinning: isSkinning, morphing: isMorphing },
    additionalName,
    maxInstancesNumber,
  });
}
