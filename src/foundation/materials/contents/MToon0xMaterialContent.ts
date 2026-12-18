import {
  GL_DST_ALPHA,
  GL_DST_COLOR,
  GL_ONE,
  GL_ONE_MINUS_DST_ALPHA,
  GL_ONE_MINUS_DST_COLOR,
  GL_ONE_MINUS_SRC_ALPHA,
  GL_ONE_MINUS_SRC_COLOR,
  GL_SRC_ALPHA,
  GL_SRC_ALPHA_SATURATE,
  GL_SRC_COLOR,
  GL_ZERO,
} from '../../../types';
import type { RenderingArgWebGL, RenderingArgWebGpu } from '../../../webgl/types/CommonTypes';
import { CameraComponent } from '../../components/Camera/CameraComponent';
import { WellKnownComponentTIDs } from '../../components/WellKnownComponentTIDs';
import type { Engine } from '../../system/Engine';
import type { Material } from '../core/Material';
import { setParamByName } from '../schema/defineMaterialType';
import { CustomMaterialContent, type CustomMaterialContentInit } from './CustomMaterialContent';

/**
 * The material content of the `MToon0x` material type (MToon 0.x, see `MToon0xMaterialType.ts`): before a material is
 * drawn, it sets the up vector of the camera, and the aspect ratio for outlines whose width is in screen space.
 */
export class MToon0xMaterialContent extends CustomMaterialContent {
  private readonly __isOutlineWidthScreen: boolean;

  /**
   * @param engine - The engine
   * @param init - The options of the material content, from the material type
   */
  constructor(engine: Engine, init: CustomMaterialContentInit) {
    super(engine, init);
    this.__isOutlineWidthScreen = init.definitions?.includes('RN_MTOON_OUTLINE_WIDTH_SCREEN') ?? false;
  }

  /**
   * Sets the camera values for WebGPU rendering.
   *
   * @param params - The parameters
   * @param params.engine - The engine
   * @param params.material - The material
   * @param params.args - The WebGPU rendering arguments
   */
  _setInternalSettingParametersToGpuWebGpu({
    engine,
    material,
    args,
  }: {
    engine: Engine;
    material: Material;
    args: RenderingArgWebGpu;
  }) {
    const cameraComponent = engine.componentRepository.getComponentFromComponentTID(
      WellKnownComponentTIDs.CameraComponentTID,
      args.cameraComponentSid
    ) as CameraComponent;
    this.__setCameraValues(material, cameraComponent);
  }

  /**
   * Sets the camera values of the render pass's camera (or the current camera) for WebGL rendering.
   *
   * @param params - The parameters
   * @param params.engine - The engine
   * @param params.material - The material
   * @param params.args - The WebGL rendering arguments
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
    let cameraComponent = args.renderPass.cameraComponent;
    if (cameraComponent == null) {
      cameraComponent = engine.componentRepository.getComponent(
        CameraComponent,
        CameraComponent.getCurrent(engine)
      ) as CameraComponent;
    }
    this.__setCameraValues(material, cameraComponent);
  }

  private __setCameraValues(material: Material, cameraComponent: CameraComponent) {
    setParamByName(material, 'cameraUp', cameraComponent.upInner);
    if (this.__isOutlineWidthScreen) {
      setParamByName(material, 'aspect', cameraComponent.aspect);
    }
  }

  /**
   * Converts Unity blend mode enum values to corresponding WebGL blend constants.
   * This method maps Unity's blend mode enumeration to the appropriate
   * WebGL blend function constants for proper alpha blending.
   *
   * @param enumNumber - Unity blend mode enum value
   * @returns Corresponding WebGL blend constant
   */
  static unityBlendEnumCorrespondence(enumNumber: number) {
    let result = GL_ZERO as number; // gl.ZERO
    switch (enumNumber) {
      case 0:
        result = GL_ZERO;
        break;
      case 1:
        result = GL_ONE;
        break;
      case 2:
        result = GL_DST_COLOR;
        break;
      case 3:
        result = GL_SRC_COLOR;
        break;
      case 4:
        result = GL_ONE_MINUS_DST_COLOR;
        break;
      case 5:
        result = GL_SRC_ALPHA;
        break;
      case 6:
        result = GL_ONE_MINUS_SRC_COLOR;
        break;
      case 7:
        result = GL_DST_ALPHA;
        break;
      case 8:
        result = GL_ONE_MINUS_DST_ALPHA;
        break;
      case 9:
        result = GL_SRC_ALPHA_SATURATE;
        break;
      case 10:
        result = GL_ONE_MINUS_SRC_ALPHA;
        break;
    }
    return result;
  }
}
