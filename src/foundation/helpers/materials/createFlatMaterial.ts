import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { Flat } from './FlatMaterialType';

/**
 * Creates a flat shading material with uniform color rendering.
 * This material renders objects with flat, unlit colors without lighting calculations.
 *
 * This is the option-based entry point of the {@link Flat} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional. `Flat.create`
 * creates the same material, and literal feature options there make those parameters required or absent.
 *
 * @param options - Configuration object for the flat material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.isMorphing - Enable morph target animation support
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Flat Material instance
 */
export function createFlatMaterial(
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
): MaterialOfType<typeof Flat> {
  return Flat.create(engine, {
    features: { skinning: isSkinning, morphing: isMorphing },
    additionalName,
    maxInstancesNumber,
  });
}
