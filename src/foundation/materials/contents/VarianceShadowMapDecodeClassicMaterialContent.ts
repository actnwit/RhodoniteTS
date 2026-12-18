import type { RenderingArgWebGL } from '../../../webgl/types/CommonTypes';
import type { CameraComponent } from '../../components/Camera/CameraComponent';
import { ShaderSemantics } from '../../definitions/ShaderSemantics';
import type { Engine } from '../../system/Engine';
import type { Material } from '../core/Material';
import { setParamByName } from '../schema/defineMaterialType';
import { CustomMaterialContent } from './CustomMaterialContent';

/**
 * The material content of the `VarianceShadowMapDecodeClassic` material type (see
 * `VarianceShadowMapDecodeClassicMaterialType.ts`): before a material is drawn, it sets the light's view projection
 * matrix and the near and far planes from the depth camera.
 */
export class VarianceShadowMapDecodeClassicMaterialContent extends CustomMaterialContent {
  private __depthCameraComponent?: CameraComponent;

  /**
   * Sets the light's view projection matrix and the near and far planes of the depth camera (or of the render pass's
   * camera when no depth camera is set) for WebGL rendering.
   *
   * @param params - The rendering parameters object
   * @param params.engine - The engine
   * @param params.material - The material instance being rendered
   * @param params.shaderProgram - The WebGL shader program to configure
   * @param params.args - WebGL-specific rendering arguments containing the render pass
   *
   * @internal This method is called internally during the rendering pipeline
   */
  _setInternalSettingParametersToGpuWebGLPerMaterial({
    engine,
    material,
    shaderProgram,
    args,
  }: {
    engine: Engine;
    material: Material;
    shaderProgram: WebGLProgram;
    firstTime: boolean;
    args: RenderingArgWebGL;
  }) {
    const encodedDepthCameraComponent =
      this.__depthCameraComponent ?? (args.renderPass.cameraComponent as CameraComponent);

    setParamByName(material, 'zNearInner', encodedDepthCameraComponent.zNearInner);
    setParamByName(material, 'zFarInner', encodedDepthCameraComponent.zFarInner);
    setParamByName(material, 'lightViewProjectionMatrix', encodedDepthCameraComponent.viewProjectionMatrix);

    engine.webglResourceRepository.setUniformValue(
      shaderProgram,
      ShaderSemantics.LightViewProjectionMatrix.str,
      true,
      encodedDepthCameraComponent.viewProjectionMatrix
    );
  }

  /**
   * Sets the depth camera: the camera of the render passes that encode the depth and the squared depth from the light.
   *
   * @param depthCameraComponent - The camera component representing the light's view for shadow mapping
   */
  set depthCameraComponent(depthCameraComponent: CameraComponent) {
    this.__depthCameraComponent = depthCameraComponent;
  }
}
