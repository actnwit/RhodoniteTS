import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { EnvConstantScreenSpace } from './EnvConstantScreenSpaceMaterialType';

/**
 * Creates a material that draws the environment cube map as a screen-space background.
 *
 * Unlike {@link createEnvConstantMaterial}, which samples the cube map from a sphere
 * mesh, this material is meant to be rendered by a buffer-less full-screen pass (see
 * `ForwardRenderPipeline.setBackgroundMaterial`). It reconstructs the world-space view
 * direction per pixel and has no geometry, so the background is independent of the
 * camera's near / far planes, frustum culling and any mesh scale.
 *
 * This is the untyped entry point of the {@link EnvConstantScreenSpace} material type: `EnvConstantScreenSpace.create` creates the same
 * material with typed parameters (`material.params`).
 *
 * @param options - Configuration object for the background material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param options.makeOutputSrgb - Whether to convert output to sRGB color space
 * @returns A configured screen-space environment material
 */
export function createEnvConstantScreenSpaceMaterial(
  engine: Engine,
  {
    additionalName = '',
    maxInstancesNumber = 5,
    makeOutputSrgb = true,
  }: { additionalName?: string; maxInstancesNumber?: Count; makeOutputSrgb?: boolean } = {}
): MaterialOfType<typeof EnvConstantScreenSpace> {
  const material = EnvConstantScreenSpace.create(engine, { additionalName, maxInstancesNumber });
  material.params.makeOutputSrgb = makeOutputSrgb;
  return material;
}
