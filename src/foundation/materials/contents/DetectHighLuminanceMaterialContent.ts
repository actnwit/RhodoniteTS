import DetectHighLuminanceAndCorrectShaderFragment_ from '../../../webgl/shaderity_shaders/DetectHighLuminanceAndCorrectShader/DetectHighLuminanceAndCorrectShader.frag';
import DetectHighLuminanceAndCorrectShaderVertex_ from '../../../webgl/shaderity_shaders/DetectHighLuminanceAndCorrectShader/DetectHighLuminanceAndCorrectShader.vert';
import type { RenderingArgWebGL } from '../../../webgl/types/CommonTypes';
import DetectHighLuminanceAndCorrectShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/DetectHighLuminanceAndCorrectShader/DetectHighLuminanceAndCorrectShader.frag';
import DetectHighLuminanceAndCorrectShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/DetectHighLuminanceAndCorrectShader/DetectHighLuminanceAndCorrectShader.vert';
import { TextureParameter } from '../../definitions';
import { ComponentType } from '../../definitions/ComponentType';
import { CompositionType } from '../../definitions/CompositionType';
import { ProcessApproach } from '../../definitions/ProcessApproach';
import { ShaderSemanticsClass, type ShaderSemanticsEnum } from '../../definitions/ShaderSemantics';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { ShaderType } from '../../definitions/ShaderType';
import { Scalar } from '../../math/Scalar';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import { Sampler } from '../../textures/Sampler';
import { AbstractMaterialContent } from '../core/AbstractMaterialContent';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const DetectHighLuminanceAndCorrectShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DetectHighLuminanceAndCorrectShaderFragment_ : undefined;
const DetectHighLuminanceAndCorrectShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? DetectHighLuminanceAndCorrectShaderVertex_ : undefined;
const DetectHighLuminanceAndCorrectShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__
    ? DetectHighLuminanceAndCorrectShaderFragmentWebGpu_
    : undefined;
const DetectHighLuminanceAndCorrectShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? DetectHighLuminanceAndCorrectShaderVertexWebGpu_ : undefined;

/**
 * A material content class that detects high luminance areas in textures and applies correction.
 * This is typically used for bloom effects or tone mapping where bright areas need to be identified.
 */
export class DetectHighLuminanceMaterialContent extends AbstractMaterialContent {
  /**
   * Shader semantic for the luminance criterion threshold value.
   * This determines the minimum luminance value to be considered as "high luminance".
   */
  static LuminanceCriterion: ShaderSemanticsEnum = new ShaderSemanticsClass({
    str: 'luminanceCriterion',
  });
  // static LuminanceReduce: ShaderSemanticsEnum = new ShaderSemanticsClass({
  //   str: 'luminanceReduce',
  // });

  /**
   * Creates a new DetectHighLuminanceMaterialContent instance.
   *
   * @param engine - The engine instance
   * @param materialName - The name identifier for this material
   * @param textureToDetectHighLuminance - The source texture to analyze for high luminance areas
   */
  constructor(engine: Engine, materialName: string, textureToDetectHighLuminance: AbstractTexture) {
    super(materialName, {}, undefined, undefined, engine);

    const sampler = new Sampler(engine, {
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
      minFilter: TextureParameter.Linear,
      magFilter: TextureParameter.Linear,
    });
    sampler.create();

    const shaderSemanticsInfoArray: ShaderSemanticsInfo[] = [
      {
        semantic: 'luminanceCriterion',
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(2),
        min: 0,
        max: 10,
        valueStep: 0.01,
      },
      // {
      //   semantic: DetectHighLuminanceMaterialContent.LuminanceReduce,
      //   componentType: ComponentType.Float,
      //   compositionType: CompositionType.Scalar,
      //   stage: ShaderType.PixelShader,
      //   initialValue: Scalar.fromCopyNumber(0.25),
      //   min: 0,
      //   max: 1,
      // },
      {
        semantic: 'baseColorTexture',
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [1, textureToDetectHighLuminance, sampler],
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
      },
    ];

    if (engine.engineState.currentProcessApproach === ProcessApproach.WebGPU) {
      this.setVertexShaderityObject(DetectHighLuminanceAndCorrectShaderVertexWebGpu);
      this.setPixelShaderityObject(DetectHighLuminanceAndCorrectShaderFragmentWebGpu);
    } else {
      this.setVertexShaderityObject(DetectHighLuminanceAndCorrectShaderVertex);
      this.setPixelShaderityObject(DetectHighLuminanceAndCorrectShaderFragment);
    }

    this.setShaderSemanticsInfoArray(shaderSemanticsInfoArray);
  }

  /**
   * Sets internal GPU parameters for WebGL rendering on a per-material basis.
   * This method configures matrices and camera-related uniforms for the shader.
   *
   * @param params - The parameters object containing material, shader program, and rendering arguments
   * @param params.material - The material instance being rendered
   * @param params.shaderProgram - The WebGL shader program to configure
   * @param params.firstTime - Whether this is the first time setting up this material
   * @param params.args - WebGL rendering arguments including world matrix, render pass, and camera info
   */
  _setInternalSettingParametersToGpuWebGLPerMaterial({
    engine,
    shaderProgram,
    args,
  }: {
    engine: Engine;
    shaderProgram: WebGLProgram;
    args: RenderingArgWebGL;
  }) {
    // Parameters are uploaded through the WebGL2 data texture.
  }
}
