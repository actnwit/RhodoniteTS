import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { EnvConstant } from './EnvConstantMaterialType';

/**
 * Creates a material for rendering environment constant colors.
 * This material is typically used for skyboxes or environment background rendering.
 *
 * This is the option-based entry point of the {@link EnvConstant} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `EnvConstant.create` creates the same material, and literal feature options there make those parameters required or
 * absent.
 *
 * @param options - Configuration object for the environment material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param options.makeOutputSrgb - Whether to convert output to sRGB color space
 * @returns A configured Environment Constant Material instance
 */
export function createEnvConstantMaterial(
  engine: Engine,
  {
    additionalName = '',
    maxInstancesNumber = 5,
    makeOutputSrgb = true,
  }: { additionalName?: string; maxInstancesNumber?: Count; makeOutputSrgb?: boolean } = {}
): MaterialOfType<typeof EnvConstant> {
  const material = EnvConstant.create(engine, { additionalName, maxInstancesNumber });
  material.params.makeOutputSrgb = makeOutputSrgb;
  return material;
}
