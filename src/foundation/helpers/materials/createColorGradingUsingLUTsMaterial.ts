import type { Count } from '../../../types/CommonTypes';
import { ComponentType } from '../../definitions/ComponentType';
import { TextureParameter } from '../../definitions/TextureParameter';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import { Logger } from '../../misc/Logger';
import type { RenderPass } from '../../renderer/RenderPass';
import type { Engine } from '../../system/Engine';
import { getSharedSampler } from '../../textures/Sampler';
import { Texture } from '../../textures/Texture';
import { ColorGradingUsingLUTs } from './ColorGradingUsingLUTsMaterialType';
import { bindInitialTexture } from './commonMaterialParams';

/**
 * Creates a material for color grading using LUT (Look-Up Table) textures.
 * This material applies color correction and grading effects using 3D LUT textures.
 *
 * This is the option-based entry point of the {@link ColorGradingUsingLUTs} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional.
 * `ColorGradingUsingLUTs.create` creates the same material, without binding the textures, and literal feature options
 * there make those parameters required or absent.
 *
 * @param options - Configuration object for the color grading material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.colorAttachmentsNumber - The color attachment of the target render pass to grade
 * @param options.uri - URI path to the LUT texture
 * @param options.texture - Pre-loaded LUT texture
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param targetRenderPass - The render pass to apply color grading to
 * @returns A configured Color Grading using LUTs Material instance
 *
 * @remarks
 * Either `uri` or `texture` should be provided to specify the lookup table.
 * If neither is provided, a dummy black texture is used and a warning is logged.
 */
export function createColorGradingUsingLUTsMaterial(
  engine: Engine,
  {
    additionalName = '',
    colorAttachmentsNumber = 0,
    uri,
    texture,
    maxInstancesNumber = 1,
  }: {
    additionalName?: string;
    colorAttachmentsNumber?: Count;
    uri?: string;
    texture?: Texture;
    maxInstancesNumber?: Count;
  },
  targetRenderPass: RenderPass
): MaterialOfType<typeof ColorGradingUsingLUTs> {
  const material = ColorGradingUsingLUTs.create(engine, { additionalName, maxInstancesNumber });

  const framebuffer = targetRenderPass.getFramebuffer();
  const targetTexture = framebuffer?.colorAttachments[colorAttachmentsNumber];
  if (targetTexture != null) {
    bindInitialTexture(material, 'baseColorTexture', targetTexture);
  } else if (framebuffer != null) {
    Logger.default.warn(`renderPass does not have framebuffer.colorAttachments[${colorAttachmentsNumber}]`);
  } else {
    Logger.default.warn('renderPass does not have framebuffer');
  }

  let lookupTableTexture = engine.dummyTextures.dummyBlackTexture;
  if (typeof uri === 'string') {
    const loadedTexture = new Texture(engine);
    loadedTexture.generateTextureFromUrl(uri, { type: ComponentType.UnsignedByte });
    lookupTableTexture = loadedTexture;
  } else if (texture != null) {
    lookupTableTexture = texture;
  } else {
    Logger.default.warn('no LUT texture is specified');
  }
  const sampler = getSharedSampler(engine, {
    minFilter: TextureParameter.Nearest,
    magFilter: TextureParameter.Nearest,
    wrapS: TextureParameter.ClampToEdge,
    wrapT: TextureParameter.ClampToEdge,
    anisotropy: false,
  });
  bindInitialTexture(material, 'lookupTableTexture', lookupTableTexture, sampler);

  return material;
}
