import type { RenderingArgWebGL } from '../../../webgl/types/CommonTypes';
import { CameraComponent } from '../../components/Camera/CameraComponent';
import type { Engine } from '../../system/Engine';
import type { Material } from '../core/Material';
import { setParamByName } from '../schema/defineMaterialType';
import { CustomMaterialContent } from './CustomMaterialContent';

/**
 * The material content of the `DepthEncode` material type (see `DepthEncodeMaterialType.ts`): before a material is
 * drawn, it sets the near and far planes of the render pass's camera.
 */
export class DepthEncodeMaterialContent extends CustomMaterialContent {
  /**
   * Sets the near and far planes of the render pass's camera (or the current camera) for WebGL rendering.
   *
   * @param params - Parameters for setting internal WebGL settings
   * @param params.engine - The engine
   * @param params.material - The material instance being configured
   * @param params.args - WebGL rendering arguments containing the render pass
   */
  _setInternalSettingParametersToGpuWebGLPerMaterial({
    engine,
    material,
    args,
  }: {
    engine: Engine;
    material: Material;
    shaderProgram: WebGLProgram;
    firstTime: boolean;
    args: RenderingArgWebGL;
  }) {
    let cameraComponent = args.renderPass.cameraComponent as CameraComponent;
    if (cameraComponent == null) {
      cameraComponent = engine.componentRepository.getComponent(
        CameraComponent,
        CameraComponent.getCurrent(engine)
      ) as CameraComponent;
    }

    setParamByName(material, 'zNearInner', cameraComponent.zNearInner);
    setParamByName(material, 'zFarInner', cameraComponent.zFarInner);
  }
}
