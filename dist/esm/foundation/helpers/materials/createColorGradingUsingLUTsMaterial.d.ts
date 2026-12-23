import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { RenderPass } from '../../renderer/RenderPass';
import type { Engine } from '../../system/Engine';
import { Texture } from '../../textures/Texture';
import { ColorGradingUsingLUTs } from './ColorGradingUsingLUTsMaterialType';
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
export declare function createColorGradingUsingLUTsMaterial(engine: Engine, { additionalName, colorAttachmentsNumber, uri, texture, maxInstancesNumber, }: {
    additionalName?: string;
    colorAttachmentsNumber?: Count;
    uri?: string;
    texture?: Texture;
    maxInstancesNumber?: Count;
}, targetRenderPass: RenderPass): MaterialOfType<typeof ColorGradingUsingLUTs>;
