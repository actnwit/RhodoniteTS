import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { RenderPass } from '../../renderer/RenderPass';
import type { Engine } from '../../system/Engine';
import { ShadowMapDecodeClassic } from './ShadowMapDecodeClassicMaterialType';
/**
 * Creates a material for decoding classic shadow maps in the rendering pipeline.
 * This material applies shadow mapping techniques to create realistic shadows.
 *
 * This is the option-based entry point of the {@link ShadowMapDecodeClassic} material type. It returns a typed
 * material (`material.params`); the parameters of the features it enables from run-time options are optional. Besides
 * creating the material, it binds the depth texture and the camera of the depth encoding render pass, and shrinks that
 * render pass's viewport by one pixel on each side.
 *
 * @param options - Configuration object for the shadow map decode material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isMorphing - Enable morph target animation support
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.isLighting - Enable lighting calculations (when false, shows the original colors except in shadows)
 * @param options.isDebugging - Enable debug visualization of the area outside the depth map
 * @param options.colorAttachmentsNumber - The color attachment of the render pass that holds the encoded depth
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param depthEncodeRenderPass - The render pass that encodes depth information (with a `DepthEncode` material)
 * @returns A configured Shadow Map Decode Classic Material instance
 */
export declare function createShadowMapDecodeClassicSingleMaterial(engine: Engine, { additionalName, isMorphing, isSkinning, isLighting, isDebugging, colorAttachmentsNumber, maxInstancesNumber, }: {
    additionalName?: string;
    isMorphing?: boolean;
    isSkinning?: boolean;
    isLighting?: boolean;
    isDebugging?: boolean;
    colorAttachmentsNumber?: Count;
    maxInstancesNumber?: Count;
}, depthEncodeRenderPass: RenderPass): MaterialOfType<typeof ShadowMapDecodeClassic>;
