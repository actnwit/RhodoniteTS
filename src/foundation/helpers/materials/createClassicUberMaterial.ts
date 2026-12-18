import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { ClassicUber } from './ClassicUberMaterialType';

/**
 * Creates a Classic Uber material for traditional non-PBR rendering.
 * This material is suitable for classic shading models and legacy content.
 *
 * This is the option-based entry point of the {@link ClassicUber} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `ClassicUber.create` creates the same material, and literal feature options there make those parameters required or
 * absent.
 *
 * @param options - Configuration object for the Classic material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.isLighting - Enable lighting calculations
 * @param options.isMorphing - Enable morph target animation support
 * @param options.isShadow - Enable shadow mapping support
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured Classic Uber Material instance
 */
export function createClassicUberMaterial(
  engine: Engine,
  {
    additionalName = '',
    isSkinning = true,
    isLighting = false,
    isMorphing = false,
    isShadow = false,
    maxInstancesNumber = engine.config.materialCountPerBufferView,
  }: {
    additionalName?: string;
    isSkinning?: boolean;
    isLighting?: boolean;
    isMorphing?: boolean;
    isShadow?: boolean;
    maxInstancesNumber?: Count;
  } = {}
): MaterialOfType<typeof ClassicUber> {
  return ClassicUber.create(engine, {
    features: { lighting: isLighting, shadow: isShadow, skinning: isSkinning, morphing: isMorphing },
    additionalName,
    maxInstancesNumber,
  });
}
