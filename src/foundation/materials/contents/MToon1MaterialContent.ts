import type { Vrm1_Material } from '../../../types/VRMC_materials_mtoon';
import mToon1SingleShaderFragment_ from '../../../webgl/shaderity_shaders/MToon1SingleShader/MToon1SingleShader.frag.glsl';
import mToon1SingleShaderVertex_ from '../../../webgl/shaderity_shaders/MToon1SingleShader/MToon1SingleShader.vert.glsl';
import type { RenderingArgWebGL } from '../../../webgl/types/CommonTypes';
import mToon1SingleShaderFragmentWebGpu_ from '../../../webgpu/shaderity_shaders/MToon1SingleShader/MToon1SingleShader.frag.wgsl';
import mToon1SingleShaderVertexWebGpu_ from '../../../webgpu/shaderity_shaders/MToon1SingleShader/MToon1SingleShader.vert.wgsl';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import type { Engine } from '../../system/Engine';
import { AbstractMaterialContent } from '../core/AbstractMaterialContent';
import type { Material } from '../core/Material';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const mToon1SingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? mToon1SingleShaderFragment_ : undefined;
const mToon1SingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? mToon1SingleShaderVertex_ : undefined;
const mToon1SingleShaderFragmentWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? mToon1SingleShaderFragmentWebGpu_ : undefined;
const mToon1SingleShaderVertexWebGpu =
  typeof __RN_WEBGPU__ === 'undefined' || __RN_WEBGPU__ ? mToon1SingleShaderVertexWebGpu_ : undefined;

/**
 * Material content implementation for MToon 1.0 specification.
 * MToon is a toon shading material specification designed primarily for VRM avatars.
 * This class handles shader compilation, parameter setup, and rendering for MToon materials.
 */
export class MToon1MaterialContent extends AbstractMaterialContent {
  /**
   * Constructs a new MToon1MaterialContent instance with specified rendering features.
   *
   * @param engine - The engine instance
   * @param materialName - The name identifier for this material
   * @param isMorphing - Whether this material supports vertex morphing/blend shapes
   * @param isSkinning - Whether this material supports skeletal animation
   * @param isLighting - Whether this material uses lighting calculations
   * @param isOutline - Whether this material is used for outline rendering
   * @param definitions - Additional shader preprocessor definitions
   */
  constructor(
    engine: Engine,
    materialName: string,
    isMorphing: boolean,
    isSkinning: boolean,
    isLighting: boolean,
    isOutline: boolean,
    definitions: string[]
  ) {
    super(materialName, {
      isMorphing: isMorphing,
      isSkinning: isSkinning,
      isLighting: isLighting,
    });

    const shaderSemanticsInfoArray: ShaderSemanticsInfo[] = this.doShaderReflection(
      engine,
      mToon1SingleShaderVertex,
      mToon1SingleShaderFragment,
      mToon1SingleShaderVertexWebGpu,
      mToon1SingleShaderFragmentWebGpu,
      definitions
    );

    if (isLighting) {
      this.__definitions += '#define RN_IS_LIGHTING\n';
    }

    if (isSkinning) {
      this.__definitions += '#define RN_IS_SKINNING\n';
    }

    if (isMorphing) {
      this.__definitions += '#define RN_IS_MORPHING\n';
    }

    if (isOutline) {
      this.__definitions += '#define RN_MTOON_IS_OUTLINE\n';
    }

    this.setShaderSemanticsInfoArray(shaderSemanticsInfoArray);
  }

  /**
   * Configures material parameters based on MToon material properties and rendering mode.
   * Sets up culling behavior, alpha testing, and other material-specific settings.
   *
   * @param material - The material instance to configure
   * @param isOutline - Whether this material is being used for outline rendering
   * @param materialJson - The MToon material specification from VRM
   */
  setMaterialParameters(material: Material, isOutline: boolean, materialJson: Vrm1_Material) {
    if (isOutline) {
      material.cullFace = true;
      material.cullFaceBack = false;
    } else {
      if (materialJson.doubleSided) {
        material.cullFace = false;
      } else {
        material.cullFace = true;
        material.cullFaceBack = true;
      }
    }

    if (materialJson.alphaMode === 'MASK') {
      this.__definitions += '#define RN_ALPHATEST_ON\n';
    }
  }

  /**
   * Sets per-material parameters for WebGL rendering.
   * Configures the morphing data. The image-based lighting comes from the environment of the render pass.
   *
   * @param params - Object containing material, shader program and rendering context
   * @param params.engine - The engine instance
   * @param params.material - The material instance being rendered
   * @param params.shaderProgram - The compiled WebGL shader program
   * @param params.firstTime - Whether this is the first time setting parameters for this material
   * @param params.args - WebGL rendering arguments with entity and environment data
   */
  _setInternalSettingParametersToGpuWebGLPerMaterial({
    engine,
    shaderProgram,
    args,
  }: {
    engine: Engine;
    material: Material;
    shaderProgram: WebGLProgram;
    firstTime: boolean;
    args: RenderingArgWebGL;
  }) {
    // Morph
    this.setMorphInfo(engine, shaderProgram, args.primitive);
  }
}
