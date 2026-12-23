import type { Count } from '../../../types/CommonTypes';
import type { CameraComponent } from '../../components/Camera/CameraComponent';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { RenderPass } from '../../renderer/RenderPass';
import type { Engine } from '../../system/Engine';
import { VarianceShadowMapDecodeClassic } from './VarianceShadowMapDecodeClassicMaterialType';
/**
 * Creates a material for decoding variance shadow maps with classic single-pass rendering.
 * This material implements variance shadow mapping for soft shadow effects.
 *
 * This is the option-based entry point of the {@link VarianceShadowMapDecodeClassic} material type. It returns a typed
 * material (`material.params`); the parameters of the features it enables from run-time options are optional. Besides
 * creating the material, it binds the depth textures and the depth camera, and shrinks the viewports of the depth
 * encoding render passes by one pixel on each side.
 *
 * @param options - Configuration object for the variance shadow map material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isMorphing - Enable morph target animation support
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.isDebugging - Enable debug visualization of the area outside the depth map
 * @param options.isLighting - Enable lighting calculations (when false, shows the original colors except in shadows)
 * @param options.colorAttachmentsNumberDepth - The color attachment of the first render pass that holds the depth
 * @param options.colorAttachmentsNumberSquareDepth - The color attachment of the second render pass that holds the
 * squared depth
 * @param options.depthCameraComponent - The camera of the depth encoding render passes; the render pass's camera when
 * omitted
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param encodedDepthRenderPasses - The two render passes that encode the depth and the squared depth
 * @returns A configured Variance Shadow Map Decode Classic Material instance
 */
export declare function createVarianceShadowMapDecodeClassicSingleMaterial(engine: Engine, { additionalName, isMorphing, isSkinning, isDebugging, isLighting, colorAttachmentsNumberDepth, colorAttachmentsNumberSquareDepth, depthCameraComponent, maxInstancesNumber, }: {
    additionalName?: string;
    isMorphing?: boolean;
    isSkinning?: boolean;
    isDebugging?: boolean;
    isLighting?: boolean;
    colorAttachmentsNumberDepth?: Count;
    colorAttachmentsNumberSquareDepth?: Count;
    depthCameraComponent?: CameraComponent;
    maxInstancesNumber?: Count;
}, encodedDepthRenderPasses: RenderPass[]): MaterialOfType<typeof VarianceShadowMapDecodeClassic>;
