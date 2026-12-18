import type { RenderingArgWebGL } from '../../../webgl/types/CommonTypes';
import type { RenderPass } from '../../renderer/RenderPass';
import type { Engine } from '../../system/Engine';
import type { Material } from '../core/Material';
import { setParamByName } from '../schema/defineMaterialType';
import { CustomMaterialContent } from './CustomMaterialContent';

/**
 * The material content of the `ShadowMapDecodeClassic` material type (see `ShadowMapDecodeClassicMaterialType.ts`):
 * before a material is drawn, it sets the light's view projection matrix and the near and far planes from the camera of
 * the render pass that encoded the depth.
 */
export class ShadowMapDecodeClassicMaterialContent extends CustomMaterialContent {
  /**
   * The render pass that encodes the depth from the light (with a `DepthEncode` material). Set by
   * `createShadowMapDecodeClassicSingleMaterial`; without it, the material keeps the values it has.
   */
  encodedDepthRenderPass?: RenderPass;

  /**
   * Sets the light's view projection matrix and the near and far planes of the depth encoding camera for WebGL
   * rendering.
   *
   * @param params - Parameters for setting internal WebGL settings
   * @param params.material - The material instance being configured
   *
   * @internal This method is called internally during the rendering pipeline
   */
  _setInternalSettingParametersToGpuWebGLPerMaterial({
    material,
  }: {
    engine: Engine;
    material: Material;
    shaderProgram: WebGLProgram;
    firstTime: boolean;
    args: RenderingArgWebGL;
  }) {
    const encodedDepthCameraComponent = this.encodedDepthRenderPass?.cameraComponent;
    if (encodedDepthCameraComponent == null) {
      return;
    }

    setParamByName(material, 'zNearInner', encodedDepthCameraComponent.zNearInner);
    setParamByName(material, 'zFarInner', encodedDepthCameraComponent.zFarInner);
    setParamByName(material, 'lightViewProjectionMatrix', encodedDepthCameraComponent.viewProjectionMatrix);
  }
}
