import type { Count } from '../../../types/CommonTypes';
import type { CameraComponent } from '../../components/Camera/CameraComponent';
import type { VarianceShadowMapDecodeClassicMaterialContent } from '../../materials/contents/VarianceShadowMapDecodeClassicMaterialContent';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { MutableVector4 } from '../../math/MutableVector4';
import { Logger } from '../../misc/Logger';
import type { RenderPass } from '../../renderer/RenderPass';
import type { Engine } from '../../system/Engine';
import { bindInitialTexture } from './commonMaterialParams';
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
export function createVarianceShadowMapDecodeClassicSingleMaterial(
  engine: Engine,
  {
    additionalName = '',
    isMorphing = false,
    isSkinning = false,
    isDebugging = false,
    isLighting = true,
    colorAttachmentsNumberDepth = 0,
    colorAttachmentsNumberSquareDepth = 0,
    depthCameraComponent = undefined,
    maxInstancesNumber = 10,
  }: {
    additionalName?: string;
    isMorphing?: boolean;
    isSkinning?: boolean;
    isDebugging?: boolean;
    isLighting?: boolean;
    colorAttachmentsNumberDepth?: Count;
    colorAttachmentsNumberSquareDepth?: Count;
    depthCameraComponent?: CameraComponent;
    maxInstancesNumber?: Count;
  },
  encodedDepthRenderPasses: RenderPass[]
): MaterialOfType<typeof VarianceShadowMapDecodeClassic> {
  const material = VarianceShadowMapDecodeClassic.create(engine, {
    features: { morphing: isMorphing, skinning: isSkinning, lighting: isLighting, debugging: isDebugging },
    additionalName,
    maxInstancesNumber,
  });

  if (encodedDepthRenderPasses.length !== 2) {
    Logger.default.error('invalid length of renderPasses');
  }
  if (depthCameraComponent == null) {
    Logger.default.warn('need to set depth camera component');
  } else {
    (material._materialContent as VarianceShadowMapDecodeClassicMaterialContent).depthCameraComponent =
      depthCameraComponent;
  }

  for (const encodedDepthRenderPass of encodedDepthRenderPasses) {
    const viewport = encodedDepthRenderPass.getViewport() as MutableVector4;
    viewport.setComponents(1, 1, viewport.z - 1, viewport.w - 1);
    encodedDepthRenderPass.setViewport(viewport);
  }

  const depthTextures: [string, RenderPass | undefined, Count][] = [
    ['depthTexture', encodedDepthRenderPasses[0], colorAttachmentsNumberDepth],
    ['squareDepthTexture', encodedDepthRenderPasses[1], colorAttachmentsNumberSquareDepth],
  ];
  for (const [name, renderPass, colorAttachmentsNumber] of depthTextures) {
    const framebuffer = renderPass?.getFramebuffer();
    if (framebuffer != null) {
      bindInitialTexture(material, name, framebuffer.colorAttachments[colorAttachmentsNumber]);
    } else {
      Logger.default.warn(
        `renderPass of ${name === 'depthTexture' ? 'depth' : 'square depth'} does not have framebuffer`
      );
    }
  }

  return material;
}
