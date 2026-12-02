import ShaderityModule, { type ShaderityObject, type TemplateObject } from 'shaderity';
import { BlendShapeComponent } from '../../components/BlendShape/BlendShapeComponent';
import { TextureParameter } from '../../definitions';
import { ComponentType, type ComponentTypeEnum } from '../../definitions/ComponentType';
import { CompositionType, type CompositionTypeEnum } from '../../definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { ShaderType } from '../../definitions/ShaderType';
import type { VertexAttributeEnum } from '../../definitions/VertexAttribute';
import type { Primitive } from '../../geometry/Primitive';
import { MutableMatrix22 } from '../../math/MutableMatrix22';
import { MutableMatrix33 } from '../../math/MutableMatrix33';
import { MutableMatrix44 } from '../../math/MutableMatrix44';
import { MutableScalar } from '../../math/MutableScalar';
import { MutableVector2 } from '../../math/MutableVector2';
import { MutableVector3 } from '../../math/MutableVector3';
import { MutableVector4 } from '../../math/MutableVector4';
import { Logger } from '../../misc/Logger';
import type { Engine } from '../../system/Engine';
import { Sampler } from '../../textures/Sampler';

const Shaderity = (ShaderityModule as any).default || ShaderityModule;

/**
 * Object containing key-value pairs for template filling arguments.
 */
export type FillArgsObject = {
  [key: string]: string | object;
};

/**
 * Layout definition for vertex attributes including names, semantics, compositions, and components.
 */
export type VertexAttributesLayout = {
  names: string[];
  semantics: VertexAttributeEnum[];
  compositions: CompositionTypeEnum[];
  components: ComponentTypeEnum[];
};

type Binding = number;

/**
 * Utility class for WebGPU shader processing using the Shaderity library.
 * Provides functionality for template filling, shader reflection, and parameter extraction.
 */
export class ShaderityUtilityWebGPU {
  /**
   * Fills template placeholders in a Shaderity shader object with provided arguments.
   * Performs a two-step template filling process: first with user-provided args,
   * then with internal configuration values.
   *
   * @param shaderityObject - The Shaderity shader object to process
   * @param args - Object containing template arguments to fill
   * @returns A new ShaderityObject with templates filled
   */
  public static fillTemplate(
    engine: Engine,
    shaderityObject: ShaderityObject,
    primitive: Primitive,
    args: FillArgsObject
  ): ShaderityObject {
    const step1 = Shaderity.fillTemplate(shaderityObject, args);

    const morphUniformDataOffsets = (primitive.constructor as typeof Primitive).getMorphUniformDataOffsets();
    const templateObject = {
      maxMorphOffsetsDataNumber: `${Math.max(Math.ceil(morphUniformDataOffsets[morphUniformDataOffsets.length - 1] / 4), 1)}`,
      maxMorphWeightsDataNumber: `${BlendShapeComponent._getMorphWeightsVec4Count(engine)}`,
    } as unknown as TemplateObject;

    return Shaderity.fillTemplate(step1, templateObject);
  }

  /**
   * Extracts shader data reflection information from a Shaderity object.
   * Parses the shader code to identify uniform parameters, textures, and samplers,
   * creating ShaderSemanticsInfo objects for each discovered parameter.
   *
   * @param shaderityObject - The Shaderity shader object to analyze
   * @returns Object containing array of shader semantics info and processed shader object
   */
  public static getShaderDataReflection(
    engine: Engine,
    shaderityObject: ShaderityObject
  ): {
    shaderSemanticsInfoArray: ShaderSemanticsInfo[];
    shaderityObject: ShaderityObject;
  } {
    const copiedShaderityObject = this.__copyShaderityObject(shaderityObject);
    const textureMap = new Map<Binding, ShaderSemanticsInfo>();

    const splitCode = shaderityObject.code.split(/\r\n|\n/);
    const uniformOmittedShaderRows = [];

    const shaderSemanticsInfoArray = [];
    for (const row of splitCode) {
      const reg = /^[\t ]*\/\/[\t ]*#param[\t ]+(\w+)[ \t]*:[\t ]*([\w><]+);[\t ]*(\/\/)*[\t ]*(.*)/;
      const matchUniformDeclaration = row.match(reg);

      const tex =
        /^[\t ]*@group\(1\) @binding\((\d+)\)[ \t]*var[ \t]*(\w+)[ \t]*:[ \t]*([\w><]+);[\t ]*\/\/*[\t ]*(.*)/;
      const matchTextureDeclaration = row.match(tex);
      const sampler = /^[\t ]*@group\(2\) @binding\((\d+)\)[ \t]*var[ \t]*(\w+)[ \t]*:[ \t]*sampler;/;
      const matchSamplerDeclaration = row.match(sampler);

      if (matchUniformDeclaration) {
        const type = matchUniformDeclaration[2];
        const variableName = matchUniformDeclaration[1];
        const info = matchUniformDeclaration[4];

        const shaderSemanticsInfo = this.__createShaderSemanticsInfo(
          engine,
          type,
          variableName,
          info,
          shaderityObject.isFragmentShader
        );

        shaderSemanticsInfoArray.push(shaderSemanticsInfo);
      } else if (matchTextureDeclaration) {
        const binding = Number.parseInt(matchTextureDeclaration[1], 10);
        const variableName = matchTextureDeclaration[2];
        const type = matchTextureDeclaration[3];
        const info = matchTextureDeclaration[4];

        const shaderSemanticsInfo = this.__createShaderSemanticInfoForTexture(
          engine,
          type,
          variableName,
          binding,
          info,
          shaderityObject.isFragmentShader
        );

        textureMap.set(binding, shaderSemanticsInfo);

        shaderSemanticsInfoArray.push(shaderSemanticsInfo);
      } else if (matchSamplerDeclaration) {
        const binding = Number.parseInt(matchSamplerDeclaration[1], 10);

        if (textureMap.has(binding)) {
          const textureShaderSemanticsInfo = textureMap.get(binding);
          if (textureShaderSemanticsInfo) {
            const sampler = new Sampler(engine, {
              magFilter: TextureParameter.Linear,
              minFilter: TextureParameter.Linear,
              wrapS: TextureParameter.Repeat,
              wrapT: TextureParameter.Repeat,
              wrapR: TextureParameter.Repeat,
              anisotropy: false,
            });
            textureShaderSemanticsInfo.initialValue[2] = sampler;
          }
        }
      } else {
        // not match
        uniformOmittedShaderRows.push(row);
      }
    }

    copiedShaderityObject.code = uniformOmittedShaderRows.join('\n');

    return {
      shaderSemanticsInfoArray: shaderSemanticsInfoArray,
      shaderityObject: copiedShaderityObject,
    };
  }

  /**
   * Creates a ShaderSemanticsInfo object for texture parameters.
   * Handles texture type detection (2D, Cube) and sets up appropriate initial values.
   *
   * @param type - The WGSL texture type string
   * @param variableName - The variable name of the texture
   * @param binding - The binding index for the texture
   * @param info - Additional parameter information string
   * @param isFragmentShader - Whether this is for a fragment shader
   * @returns A configured ShaderSemanticsInfo object for the texture
   */
  private static __createShaderSemanticInfoForTexture(
    engine: Engine,
    type: string,
    variableName: string,
    binding: number,
    info: string,
    isFragmentShader: boolean
  ): ShaderSemanticsInfo {
    const componentType = ComponentType.Int;
    let compositionType: CompositionTypeEnum = CompositionType.Texture2D;
    if (type.indexOf('texture_2d') !== -1) {
      compositionType = CompositionType.Texture2D;
    } else if (type.indexOf('texture_cube') !== -1) {
      compositionType = CompositionType.TextureCube;
    }

    const stage = isFragmentShader ? ShaderType.PixelShader : ShaderType.VertexShader;

    const shaderSemanticsInfo: ShaderSemanticsInfo = {
      semantic: variableName,
      compositionType,
      componentType,
      min: -Number.MAX_VALUE,
      max: Number.MAX_VALUE,
      isInternalSetting: false,
      stage,
    };

    const initialValue = info.match(/initialValue[\t ]*=[\t ]*(\([^)]*\)|[^,]+)/);
    if (initialValue) {
      const initialValueText = initialValue[1].trim();
      shaderSemanticsInfo.initialValue = this.__getInitialValueFromTextForTexture(
        engine,
        shaderSemanticsInfo,
        binding,
        initialValueText
      );
    } else {
      shaderSemanticsInfo.initialValue = this.__getDefaultInitialValue(engine, shaderSemanticsInfo);
    }

    return shaderSemanticsInfo;
  }

  /**
   * Creates a ShaderSemanticsInfo object for uniform parameters.
   * Parses type information and additional parameter settings from the shader code.
   *
   * @param type - The WGSL type string
   * @param variableName - The variable name of the uniform
   * @param info - Additional parameter information string containing metadata
   * @param isFragmentShader - Whether this is for a fragment shader
   * @returns A configured ShaderSemanticsInfo object for the uniform
   */
  private static __createShaderSemanticsInfo(
    engine: Engine,
    type: string,
    variableName: string,
    info: string,
    isFragmentShader: boolean
  ): ShaderSemanticsInfo {
    const componentType = ComponentType.fromWgslString(type);
    const compositionType = CompositionType.fromWgslString(type);
    const stage = isFragmentShader ? ShaderType.PixelShader : ShaderType.VertexShader;

    const shaderSemanticsInfo: ShaderSemanticsInfo = {
      semantic: variableName,
      compositionType,
      componentType,
      min: -Number.MAX_VALUE,
      max: Number.MAX_VALUE,
      isInternalSetting: false,
      stage,
    };

    this.__setRhodoniteOriginalParametersTo(engine, shaderSemanticsInfo, info);

    return shaderSemanticsInfo;
  }

  /**
   * Sets Rhodoite-specific parameters to a ShaderSemanticsInfo object.
   * Parses the info string to extract settings like soloDatum, isInternalSetting,
   * initialValue, and needUniformInDataTextureMode.
   *
   * @param shaderSemanticsInfo - The ShaderSemanticsInfo object to modify
   * @param info - The parameter information string to parse
   */
  private static __setRhodoniteOriginalParametersTo(
    engine: Engine,
    shaderSemanticsInfo: ShaderSemanticsInfo,
    info: string
  ) {
    const soloDatum = info.match(/soloDatum[\t ]*=[\t ]*(\w+)[,\t ]*/);
    let isSoloDatumFlg = false;
    if (soloDatum?.[1] === 'true') {
      isSoloDatumFlg = true;
    }
    shaderSemanticsInfo.soloDatum = isSoloDatumFlg;

    const isInternalSetting = info.match(/isInternalSetting[\t ]*=[\t ]*(\w+)[,\t ]*/);
    let isInternalSettingFlg = false;
    if (isInternalSetting?.[1] === 'true') {
      isInternalSettingFlg = true;
    }
    shaderSemanticsInfo.isInternalSetting = isInternalSettingFlg;

    const isHiddenInEditor = info.match(/isHiddenInEditor[\t ]*=[\t ]*(\w+)/);
    shaderSemanticsInfo.isHiddenInEditor = isHiddenInEditor?.[1] === 'true';

    // Capture either a parenthesized tuple (which may contain commas) or a single
    // token up to the next comma, so metadata that follows initialValue
    // (min, max, valueStep, ...) cannot leak into the value text.
    const initialValue = info.match(/initialValue[\t ]*=[\t ]*(\([^)]*\)|[^,]+)/);
    if (initialValue) {
      const initialValueText = initialValue[1].trim();
      shaderSemanticsInfo.initialValue = this.__getInitialValueFromText(shaderSemanticsInfo, initialValueText);
    } else {
      shaderSemanticsInfo.initialValue = this.__getDefaultInitialValue(engine, shaderSemanticsInfo);
    }

    const needUniformInDataTextureMode = info.match(/needUniformInDataTextureMode[\t ]*=[\t ]*(\w+)/);
    if (needUniformInDataTextureMode) {
      let needUniformInDataTextureModeFlg = false;
      if (needUniformInDataTextureMode?.[1] === 'true') {
        needUniformInDataTextureModeFlg = true;
      }
      shaderSemanticsInfo.needUniformInDataTextureMode = needUniformInDataTextureModeFlg;
    }

    const matchMax = info.match(/max[\t ]*=[\t ]*(-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/);
    if (matchMax) {
      shaderSemanticsInfo.max = Number.parseFloat(matchMax[1]);
    }

    const matchMin = info.match(/min[\t ]*=[\t ]*(-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/);
    if (matchMin) {
      shaderSemanticsInfo.min = Number.parseFloat(matchMin[1]);
    }

    const matchValueStep = info.match(/valueStep[\t ]*=[\t ]*(-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/);
    if (matchValueStep) {
      shaderSemanticsInfo.valueStep = Number.parseFloat(matchValueStep[1]);
    }
  }

  /**
   * Parses initial value text for texture parameters and creates appropriate texture/sampler objects.
   * Supports both 2D textures and cube textures with configurable color values.
   *
   * @param shaderSemanticsInfo - The ShaderSemanticsInfo object for context
   * @param binding - The binding index for the texture
   * @param initialValueText - The text containing the initial value specification
   * @returns An array containing binding, texture, and sampler objects
   */
  private static __getInitialValueFromTextForTexture(
    engine: Engine,
    shaderSemanticsInfo: ShaderSemanticsInfo,
    binding: number,
    initialValueText: string
  ) {
    let initialValue: any;
    const sampler = new Sampler(engine, {
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.Linear,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
      wrapR: TextureParameter.ClampToEdge,
      anisotropy: false,
    });
    if (
      shaderSemanticsInfo.compositionType === CompositionType.Texture2D ||
      shaderSemanticsInfo.compositionType === CompositionType.Texture2DShadow
    ) {
      const color = initialValueText.charAt(0).toUpperCase() + initialValueText.slice(1);
      initialValue = [binding, (engine.dummyTextures as any)[`dummy${color}Texture`], sampler];
    } else if (shaderSemanticsInfo.compositionType === CompositionType.TextureCube) {
      const color = initialValueText.charAt(0).toUpperCase() + initialValueText.slice(1);
      initialValue = [binding, (engine.dummyTextures as any)[`dummy${color}CubeTexture`], sampler];
    }
    return initialValue;
  }

  /**
   * Parses initial value text for uniform parameters and creates appropriate mathematical objects.
   * Supports scalar values, vectors (2D, 3D, 4D), and matrices (2x2, 3x3, 4x4).
   * Also handles boolean values by converting them to numeric representation.
   *
   * @param shaderSemanticsInfo - The ShaderSemanticsInfo object for type validation
   * @param initialValueText - The text containing the initial value specification
   * @returns A mathematical object representing the initial value
   */
  private static __getInitialValueFromText(shaderSemanticsInfo: ShaderSemanticsInfo, initialValueText: string) {
    const tuple = initialValueText.match(/\(([\d\w., ]+)\)/);
    const checkCompositionNumber = (expected: CompositionTypeEnum) => {
      if (shaderSemanticsInfo.compositionType !== expected) {
        Logger.default.error(`component number of initialValue is invalid:${shaderSemanticsInfo.semantic}`);
      }
    };

    let initialValue: any;
    if (tuple) {
      const text = tuple[1];
      const split = text.split(',');
      switch (split.length) {
        case 1:
          checkCompositionNumber(CompositionType.Scalar);
          if (split[0] === 'true') {
            initialValue = new MutableScalar(new Float32Array([1]));
          } else if (split[0] === 'false') {
            initialValue = new MutableScalar(new Float32Array([0]));
          } else {
            initialValue = new MutableScalar(new Float32Array([Number.parseFloat(split[0])]));
          }
          break;
        case 2:
          checkCompositionNumber(CompositionType.Vec2);
          initialValue = MutableVector2.fromCopyArray([Number.parseFloat(split[0]), Number.parseFloat(split[1])]);
          break;
        case 3:
          checkCompositionNumber(CompositionType.Vec3);
          initialValue = MutableVector3.fromCopyArray([
            Number.parseFloat(split[0]),
            Number.parseFloat(split[1]),
            Number.parseFloat(split[2]),
          ]);
          break;
        case 4:
          checkCompositionNumber(CompositionType.Vec4);
          initialValue = MutableVector4.fromCopyArray([
            Number.parseFloat(split[0]),
            Number.parseFloat(split[1]),
            Number.parseFloat(split[2]),
            Number.parseFloat(split[3]),
          ]);
          break;
        case 9:
          checkCompositionNumber(CompositionType.Mat3);
          initialValue = MutableMatrix33.fromCopy9RowMajor(
            Number.parseFloat(split[0]),
            Number.parseFloat(split[1]),
            Number.parseFloat(split[2]),
            Number.parseFloat(split[3]),
            Number.parseFloat(split[4]),
            Number.parseFloat(split[5]),
            Number.parseFloat(split[6]),
            Number.parseFloat(split[7]),
            Number.parseFloat(split[8])
          );
          break;
        case 16:
          checkCompositionNumber(CompositionType.Mat4);
          initialValue = MutableMatrix44.fromCopy16RowMajor(
            Number.parseFloat(split[0]),
            Number.parseFloat(split[1]),
            Number.parseFloat(split[2]),
            Number.parseFloat(split[3]),
            Number.parseFloat(split[4]),
            Number.parseFloat(split[5]),
            Number.parseFloat(split[6]),
            Number.parseFloat(split[7]),
            Number.parseFloat(split[8]),
            Number.parseFloat(split[9]),
            Number.parseFloat(split[10]),
            Number.parseFloat(split[11]),
            Number.parseFloat(split[12]),
            Number.parseFloat(split[13]),
            Number.parseFloat(split[14]),
            Number.parseFloat(split[15])
          );
          break;
        default:
          Logger.default.error('Invalid format');
      }
    } else {
      checkCompositionNumber(CompositionType.Scalar);
      if (initialValueText === 'true') {
        initialValue = new MutableScalar(new Float32Array([1]));
      } else if (initialValueText === 'false') {
        initialValue = new MutableScalar(new Float32Array([0]));
      } else {
        initialValue = new MutableScalar(new Float32Array([Number.parseFloat(initialValueText)]));
      }
    }

    return initialValue;
  }

  /**
   * Provides default initial values for different composition types.
   * Creates identity matrices for matrix types, zero vectors for vector types,
   * and appropriate dummy textures for texture types.
   *
   * @param shaderSemanticsInfo - The ShaderSemanticsInfo object to get default value for
   * @returns A default initial value appropriate for the given composition type
   */
  private static __getDefaultInitialValue(engine: Engine, shaderSemanticsInfo: ShaderSemanticsInfo) {
    if (shaderSemanticsInfo.compositionType === CompositionType.Scalar) {
      return new MutableScalar(new Float32Array([0]));
    }
    if (shaderSemanticsInfo.compositionType === CompositionType.Vec2) {
      return MutableVector2.zero();
    }
    if (shaderSemanticsInfo.compositionType === CompositionType.Vec3) {
      return MutableVector3.zero();
    }
    if (shaderSemanticsInfo.compositionType === CompositionType.Vec4) {
      return MutableVector4.zero();
    }
    if (shaderSemanticsInfo.compositionType === CompositionType.Mat2) {
      return MutableMatrix22.identity();
    }
    if (shaderSemanticsInfo.compositionType === CompositionType.Mat3) {
      return MutableMatrix33.identity();
    }
    if (shaderSemanticsInfo.compositionType === CompositionType.Mat4) {
      return MutableMatrix44.identity();
    }
    if (shaderSemanticsInfo.compositionType === CompositionType.Texture2D) {
      return [0, engine.dummyTextures.dummyWhiteTexture];
    }
    if (shaderSemanticsInfo.compositionType === CompositionType.Texture2DShadow) {
      return [0, engine.dummyTextures.dummyWhiteTexture];
    }
    if (shaderSemanticsInfo.compositionType === CompositionType.TextureCube) {
      return [0, engine.dummyTextures.dummyBlackTexture];
    }

    Logger.default.warn('initial value is not found');
    return;
  }

  /**
   * Creates a deep copy of a ShaderityObject.
   * Preserves the code, shaderStage, and isFragmentShader properties.
   *
   * @param obj - The ShaderityObject to copy
   * @returns A new ShaderityObject with copied properties
   */
  private static __copyShaderityObject(obj: ShaderityObject) {
    const copiedObj: ShaderityObject = {
      code: obj.code,
      shaderStage: obj.shaderStage,
      isFragmentShader: obj.shaderStage === 'fragment',
    };

    return copiedObj;
  }
}
