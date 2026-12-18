import type { Count } from '../../../types/CommonTypes';
import { ComponentType } from '../../definitions/ComponentType';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import { Logger } from '../../misc/Logger';
import type { Engine } from '../../system/Engine';
import type { Sampler } from '../../textures/Sampler';
import { Texture } from '../../textures/Texture';
import { bindInitialTexture } from './commonMaterialParams';
import { MatCap } from './MatCapMaterialType';

/**
 * Creates a Material Capture (MatCap) material for stylized lighting effects.
 * This material uses a material capture texture to simulate lighting without actual light sources.
 *
 * This is the option-based entry point of the {@link MatCap} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional. `MatCap.create`
 * creates the same material, without binding the texture, and literal feature options there make those parameters
 * required or absent.
 *
 * @param options - Configuration object for the MatCap material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.uri - URI path to the MatCap texture
 * @param options.texture - Pre-loaded MatCap texture
 * @param options.sampler - Texture sampler for the MatCap texture
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured MatCap Material instance
 */
export function createMatCapMaterial(
  engine: Engine,
  {
    additionalName = '',
    isSkinning = false,
    uri,
    texture,
    sampler,
    maxInstancesNumber = 10,
  }: {
    additionalName?: string;
    isSkinning?: boolean;
    uri?: string;
    texture?: Texture;
    sampler?: Sampler;
    maxInstancesNumber?: Count;
  }
): MaterialOfType<typeof MatCap> {
  const material = MatCap.create(engine, { features: { skinning: isSkinning }, additionalName, maxInstancesNumber });

  if (typeof uri === 'string') {
    const matCapTexture = new Texture(engine);
    matCapTexture.generateTextureFromUrl(uri, { type: ComponentType.UnsignedByte });
    bindInitialTexture(material, 'matCapTexture', matCapTexture, sampler);
  } else if (texture != null) {
    bindInitialTexture(material, 'matCapTexture', texture, sampler);
  } else {
    Logger.default.warn('no matcap texture');
    if (sampler != null) {
      bindInitialTexture(material, 'matCapTexture', engine.dummyTextures.dummyBlackTexture, sampler);
    }
  }
  return material;
}
