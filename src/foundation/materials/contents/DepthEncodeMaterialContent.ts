import DepthEncodeSingleShaderFragment_ from '../../../webgl/shaderity_shaders/DepthEncodeSingleShader/DepthEncodeSingleShader.frag';
import DepthEncodeSingleShaderVertex_ from '../../../webgl/shaderity_shaders/DepthEncodeSingleShader/DepthEncodeSingleShader.vert';
import type { RenderingArgWebGL } from '../../../webgl/types/CommonTypes';
import { CameraComponent } from '../../components/Camera/CameraComponent';
import { ComponentType } from '../../definitions/ComponentType';
import { CompositionType } from '../../definitions/CompositionType';
import { ShaderSemanticsClass } from '../../definitions/ShaderSemantics';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { ShaderType } from '../../definitions/ShaderType';
import { Scalar } from '../../math/Scalar';
import { Vector3 } from '../../math/Vector3';
import type { Engine } from '../../system/Engine';
import { AbstractMaterialContent } from '../core/AbstractMaterialContent';
import type { Material } from '../core/Material';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const DepthEncodeSingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DepthEncodeSingleShaderFragment_ : undefined;
const DepthEncodeSingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DepthEncodeSingleShaderVertex_ : undefined;

/**
 * Material content for depth encoding functionality.
 * This class handles encoding depth information into textures for shadow mapping and depth-based effects.
 */
export class DepthEncodeMaterialContent extends AbstractMaterialContent {
  /** Shader semantic for the inner z-near clipping plane value */
  static zNearInner = new ShaderSemanticsClass({ str: 'zNearInner' });

  /** Shader semantic for the inner z-far clipping plane value */
  static zFarInner = new ShaderSemanticsClass({ str: 'zFarInner' });

  /** Shader semantic to indicate if the light source is a point light */
  static isPointLight = new ShaderSemanticsClass({ str: 'isPointLight' });

  /** Shader semantic for the depth power factor used in depth encoding */
  static depthPow = new ShaderSemanticsClass({ str: 'depthPow' });

  /** Cached value of the last z-near plane to avoid unnecessary uniform updates */
  private __lastZNear = 0.0;

  /** Cached value of the last z-far plane to avoid unnecessary uniform updates */
  private __lastZFar = 0.0;

  /**
   * Creates a new DepthEncodeMaterialContent instance.
   *
   * @param engine - The engine instance
   * @param materialName - The name identifier for this material
   * @param depthPow - The power factor for depth encoding (1.0-2.0 range)
   * @param options - Configuration options for the material
   * @param options.isSkinning - Whether skeletal animation skinning is enabled
   */
  constructor(engine: Engine, materialName: string, depthPow: number, { isSkinning }: { isSkinning: boolean }) {
    super(
      materialName,
      { isMorphing: false, isSkinning, isLighting: false },
      DepthEncodeSingleShaderVertex,
      DepthEncodeSingleShaderFragment,
      engine
    );

    const shaderSemanticsInfoArray: ShaderSemanticsInfo[] = [
      {
        semantic: 'zNearInner',
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        isInternalSetting: true,
        initialValue: Scalar.fromCopyNumber(0.1),
        min: 0.0001,
        max: 10000,
        valueStep: 0.001,
      },
      {
        semantic: 'zFarInner',
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        isInternalSetting: true,
        initialValue: Scalar.fromCopyNumber(10000.0),
        min: 0.0001,
        max: 10000,
        valueStep: 0.001,
      },
      {
        semantic: 'isPointLight',
        componentType: ComponentType.Bool,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(1),
        min: 0,
        max: 1,
        valueStep: 1,
      },
      {
        semantic: 'depthPow',
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(depthPow),
        min: 1,
        max: 2,
        valueStep: 0.01,
      },
      {
        semantic: 'pointSize',
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.VertexShader,
        soloDatum: true,
        initialValue: Scalar.fromCopyNumber(30.0),
        min: 0,
        max: 100,
        valueStep: 0.1,
      },
      {
        semantic: 'pointDistanceAttenuation',
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec3,
        stage: ShaderType.VertexShader,
        soloDatum: true,
        initialValue: Vector3.fromCopyArray([0.0, 0.1, 0.01]),
        min: 0,
        max: 1,
        valueStep: 0.001,
      },
    ];

    this.setShaderSemanticsInfoArray(shaderSemanticsInfoArray);
  }

  /**
   * Sets internal shader parameters specific to depth encoding for WebGL rendering.
   * This method configures camera-related parameters and handles uniform updates
   * for the depth encoding shader.
   *
   * @param params - Parameters for setting internal WebGL settings
   * @param params.material - The material instance being configured
   * @param params.shaderProgram - The WebGL shader program to configure
   * @param params.firstTime - Whether this is the first time setting parameters
   * @param params.args - WebGL rendering arguments containing camera and entity data
   */
  _setInternalSettingParametersToGpuWebGLPerMaterial({
    engine,
    material,
    shaderProgram,
    firstTime,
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

    material.setParameter('zNearInner', cameraComponent.zNearInner);
    material.setParameter('zFarInner', cameraComponent.zFarInner);
  }
}
