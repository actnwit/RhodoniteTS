import type { ShaderityObject } from 'shaderity';
import type { RenderingArgWebGL } from '../../../webgl/types/CommonTypes';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import type { Engine } from '../../system/Engine';
import { AbstractMaterialContent } from '../core/AbstractMaterialContent';

/** The options of a {@link CustomMaterialContent} (and of the material content classes of material types). */
export type CustomMaterialContentInit = {
  name: string;
  isMorphing: boolean;
  isSkinning: boolean;
  isLighting: boolean;
  vertexShader?: ShaderityObject;
  pixelShader?: ShaderityObject;
  additionalShaderSemanticInfo: ShaderSemanticsInfo[];
  vertexShaderWebGpu?: ShaderityObject;
  pixelShaderWebGpu?: ShaderityObject;
  definitions?: string[];
};

/**
 * Custom material content class that extends AbstractMaterialContent to provide
 * custom shader handling and rendering capabilities with support for morphing, skinning, and various shader
 * semantics. The image-based lighting comes from the environment of the render pass (see `Environment`).
 */
export class CustomMaterialContent extends AbstractMaterialContent {
  /**
   * Creates a new CustomMaterialContent instance with custom shaders and configuration.
   *
   * @param params - Configuration object for the custom material
   * @param params.name - The name identifier for this material content
   * @param params.isMorphing - Whether this material supports vertex morphing/blending
   * @param params.isSkinning - Whether this material supports skeletal animation skinning
   * @param params.isLighting - Whether this material uses lighting calculations
   * @param params.vertexShader - Optional vertex shader object for WebGL rendering
   * @param params.pixelShader - Optional pixel/fragment shader object for WebGL rendering
   * @param params.additionalShaderSemanticInfo - Array of additional shader semantic information
   * @param params.vertexShaderWebGpu - Optional vertex shader object for WebGPU rendering
   * @param params.pixelShaderWebGpu - Optional pixel/fragment shader object for WebGPU rendering
   * @param params.definitions - Optional array of preprocessor definitions for shaders
   */
  constructor(
    engine: Engine,
    {
      name,
      isMorphing,
      isSkinning,
      isLighting,
      vertexShader,
      pixelShader,
      additionalShaderSemanticInfo,
      vertexShaderWebGpu,
      pixelShaderWebGpu,
      definitions = [],
    }: CustomMaterialContentInit
  ) {
    super(name, { isMorphing, isSkinning, isLighting }, undefined, undefined, engine);

    // Shader Reflection
    const shaderSemanticsInfoArray: ShaderSemanticsInfo[] = this.doShaderReflection(
      engine,
      vertexShader!,
      pixelShader!,
      vertexShaderWebGpu!,
      pixelShaderWebGpu!,
      definitions
    );

    this.setShaderSemanticsInfoArray(shaderSemanticsInfoArray.concat(additionalShaderSemanticInfo));
  }

  /**
   * Sets internal parameters for WebGL rendering on a per-primitive basis.
   * Handles morph target/blend shape information for vertex animation.
   *
   * @param params - Parameters object
   * @param params.engine - The engine instance
   * @param params.shaderProgram - The WebGL shader program to use
   * @param params.args - WebGL rendering arguments containing entity, mesh, and primitive data
   */
  _setInternalSettingParametersToGpuWebGLPerPrimitive({
    engine,
    shaderProgram,
    args,
  }: {
    engine: Engine;
    shaderProgram: WebGLProgram;
    args: RenderingArgWebGL;
  }) {
    // Morph
    this.setMorphInfo(engine, shaderProgram, args.primitive);
  }
}
