import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { EntityUIDOutput } from './EntityUIDOutputMaterialType';

/**
 * Creates a material for outputting entity unique identifiers to render targets.
 * This material is used for object picking and selection by rendering entity IDs.
 *
 * This is the option-based entry point of the {@link EntityUIDOutput} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `EntityUIDOutput.create` creates the same material, and literal feature options there make those parameters required
 * or absent.
 *
 * @param options - Configuration object for the entity UID output material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Entity UID Output Material instance
 */
export function createEntityUIDOutputMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 10 }: { additionalName?: string; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof EntityUIDOutput> {
  return EntityUIDOutput.create(engine, { additionalName, maxInstancesNumber });
}
