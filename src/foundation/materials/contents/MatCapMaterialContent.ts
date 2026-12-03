import MatCapShaderFragment_ from '../../../webgl/shaderity_shaders/MatCapShader/MatCapShader.frag';
import MatCapShaderVertex_ from '../../../webgl/shaderity_shaders/MatCapShader/MatCapShader.vert';
import { ComponentType } from '../../definitions/ComponentType';
import { CompositionType } from '../../definitions/CompositionType';
import { ShaderSemanticsClass } from '../../definitions/ShaderSemantics';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { ShaderType } from '../../definitions/ShaderType';
import { Scalar } from '../../math/Scalar';
import { Vector3 } from '../../math/Vector3';
import { Logger } from '../../misc/Logger';
import type { Engine } from '../../system/Engine';
import { AbstractTexture } from '../../textures/AbstractTexture';
import type { Sampler } from '../../textures/Sampler';
import { Texture } from '../../textures/Texture';
import { AbstractMaterialContent } from '../core/AbstractMaterialContent';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const MatCapShaderFragment = typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? MatCapShaderFragment_ : undefined;
const MatCapShaderVertex = typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? MatCapShaderVertex_ : undefined;

/**
 * Material content implementation for MatCap (Material Capture) rendering.
 * MatCap is a technique that captures material appearance from a sphere under specific lighting conditions
 * and applies it to 3D objects for realistic material representation.
 */
export class MatCapMaterialContent extends AbstractMaterialContent {
  static MatCapTexture = new ShaderSemanticsClass({ str: 'matCapTexture' });

  /**
   * Creates a new MatCap material content instance.
   *
   * @param engine - The engine instance
   * @param materialName - The name identifier for this material
   * @param isSkinning - Whether this material supports skeletal animation/skinning
   * @param uri - Optional URI to load the MatCap texture from
   * @param texture - Optional pre-existing texture to use as the MatCap texture
   * @param sampler - Optional sampler settings for texture sampling behavior
   */
  constructor(
    engine: Engine,
    materialName: string,
    isSkinning: boolean,
    uri?: string,
    texture?: AbstractTexture,
    sampler?: Sampler
  ) {
    super(materialName, { isSkinning: isSkinning }, MatCapShaderVertex, MatCapShaderFragment, engine);

    let matCapTexture: any;
    if (typeof uri === 'string') {
      matCapTexture = new Texture(engine);
      (async (uri: string) => {
        await matCapTexture.generateTextureFromUrl(uri, {
          type: ComponentType.UnsignedByte,
        });
      })(uri);
    } else if (texture instanceof AbstractTexture) {
      matCapTexture = texture;
    } else {
      Logger.default.warn('no matcap texture');
      matCapTexture = engine.dummyTextures.dummyBlackTexture;
    }

    const shaderSemanticsInfoArray: ShaderSemanticsInfo[] = [];

    shaderSemanticsInfoArray.push({
      semantic: 'wireframe',
      componentType: ComponentType.Float,
      compositionType: CompositionType.Vec3,
      stage: ShaderType.PixelShader,
      initialValue: Vector3.fromCopyArray([0, 0, 1]),
      min: 0,
      max: 1,
      valueStep: 0.001,
    });

    // point cloud
    shaderSemanticsInfoArray.push(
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
      }
    );

    shaderSemanticsInfoArray.push({
      semantic: 'matCapTexture',
      componentType: ComponentType.Int,
      compositionType: CompositionType.Texture2D,
      stage: ShaderType.PixelShader,
      initialValue: [1, matCapTexture, sampler],
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
    });

    this.setShaderSemanticsInfoArray(shaderSemanticsInfoArray);
  }
}
