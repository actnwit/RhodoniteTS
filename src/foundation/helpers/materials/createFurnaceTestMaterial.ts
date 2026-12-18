import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { FurnaceTest } from './FurnaceTestMaterialType';

/**
 * Creates a furnace test material for validating material energy conservation.
 * This material is used for testing purposes to ensure materials conserve energy properly.
 *
 * This is the option-based entry point of the {@link FurnaceTest} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `FurnaceTest.create` creates the same material, and literal feature options there make those parameters required or
 * absent.
 *
 * @param options - Configuration object for the furnace test material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Furnace Test Material instance
 */
export function createFurnaceTestMaterial(
  engine: Engine,
  { additionalName = '', maxInstancesNumber = 1 }: { additionalName?: string; maxInstancesNumber?: Count } = {}
): MaterialOfType<typeof FurnaceTest> {
  return FurnaceTest.create(engine, { additionalName, maxInstancesNumber });
}
