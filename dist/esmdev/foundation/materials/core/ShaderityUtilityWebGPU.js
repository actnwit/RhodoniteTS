// src/foundation/materials/core/ShaderityUtilityWebGPU.ts
import ShaderityModule from "../../../_deps/shaderity.js";
import { BlendShapeComponent } from "../../components/BlendShape/BlendShapeComponent.js";
import { TextureParameter } from "../../definitions/index.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { MutableMatrix22 } from "../../math/MutableMatrix22.js";
import { MutableMatrix33 } from "../../math/MutableMatrix33.js";
import { MutableMatrix44 } from "../../math/MutableMatrix44.js";
import { MutableScalar } from "../../math/MutableScalar.js";
import { MutableVector2 } from "../../math/MutableVector2.js";
import { MutableVector3 } from "../../math/MutableVector3.js";
import { MutableVector4 } from "../../math/MutableVector4.js";
import { Logger } from "../../misc/Logger.js";
import { Sampler } from "../../textures/Sampler.js";
var Shaderity = ShaderityModule.default || ShaderityModule;
var ShaderityUtilityWebGPU = class {
  /**
   * Fills template placeholders in a Shaderity shader object with provided arguments.
   * Performs a two-step template filling process: first with user-provided args,
   * then with internal configuration values.
   *
   * @param shaderityObject - The Shaderity shader object to process
   * @param args - Object containing template arguments to fill
   * @returns A new ShaderityObject with templates filled
   */
  static fillTemplate(engine, shaderityObject, primitive, args) {
    const step1 = Shaderity.fillTemplate(shaderityObject, args);
    const morphUniformDataOffsets = primitive.constructor.getMorphUniformDataOffsets();
    const templateObject = {
      maxMorphOffsetsDataNumber: `${Math.max(Math.ceil(morphUniformDataOffsets[morphUniformDataOffsets.length - 1] / 4), 1)}`,
      maxMorphWeightsDataNumber: `${BlendShapeComponent._getMorphWeightsVec4Count(engine)}`
    };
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
  static getShaderDataReflection(engine, shaderityObject) {
    const copiedShaderityObject = this.xt(shaderityObject);
    const textureMap = /* @__PURE__ */ new Map();
    const splitCode = shaderityObject.code.split(/\r\n|\n/);
    const uniformOmittedShaderRows = [];
    const shaderSemanticsInfoArray = [];
    for (const row of splitCode) {
      const reg = /^[\t ]*\/\/[\t ]*#param[\t ]+(\w+)[ \t]*:[\t ]*([\w><]+);[\t ]*(\/\/)*[\t ]*(.*)/;
      const matchUniformDeclaration = row.match(reg);
      const tex = /^[\t ]*@group\(1\) @binding\((\d+)\)[ \t]*var[ \t]*(\w+)[ \t]*:[ \t]*([\w><]+);[\t ]*\/\/*[\t ]*(.*)/;
      const matchTextureDeclaration = row.match(tex);
      const sampler = /^[\t ]*@group\(2\) @binding\((\d+)\)[ \t]*var[ \t]*(\w+)[ \t]*:[ \t]*sampler;/;
      const matchSamplerDeclaration = row.match(sampler);
      if (matchUniformDeclaration) {
        const type = matchUniformDeclaration[2];
        const variableName = matchUniformDeclaration[1];
        const info = matchUniformDeclaration[4];
        const shaderSemanticsInfo = this.zt(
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
        const shaderSemanticsInfo = this.Dt(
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
            const sampler2 = new Sampler(engine, {
              magFilter: TextureParameter.Linear,
              minFilter: TextureParameter.Linear,
              wrapS: TextureParameter.Repeat,
              wrapT: TextureParameter.Repeat,
              wrapR: TextureParameter.Repeat,
              anisotropy: false
            });
            textureShaderSemanticsInfo.initialValue[2] = sampler2;
          }
        }
      } else {
        uniformOmittedShaderRows.push(row);
      }
    }
    copiedShaderityObject.code = uniformOmittedShaderRows.join("\n");
    return {
      shaderSemanticsInfoArray,
      shaderityObject: copiedShaderityObject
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
  static Dt(engine, type, variableName, binding, info, isFragmentShader) {
    const componentType = ComponentType.Int;
    let compositionType = CompositionType.Texture2D;
    if (type.indexOf("texture_2d") !== -1) {
      compositionType = CompositionType.Texture2D;
    } else if (type.indexOf("texture_cube") !== -1) {
      compositionType = CompositionType.TextureCube;
    }
    const stage = isFragmentShader ? ShaderType.PixelShader : ShaderType.VertexShader;
    const shaderSemanticsInfo = {
      semantic: variableName,
      compositionType,
      componentType,
      min: -Number.MAX_VALUE,
      max: Number.MAX_VALUE,
      isInternalSetting: false,
      stage
    };
    const initialValue = info.match(/initialValue[\t ]*=[\t ]*(\([^)]*\)|[^,]+)/);
    if (initialValue) {
      const initialValueText = initialValue[1].trim();
      shaderSemanticsInfo.initialValue = this.Et(
        engine,
        shaderSemanticsInfo,
        binding,
        initialValueText
      );
    } else {
      shaderSemanticsInfo.initialValue = this.Ct(engine, shaderSemanticsInfo);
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
  static zt(engine, type, variableName, info, isFragmentShader) {
    const componentType = ComponentType.fromWgslString(type);
    const compositionType = CompositionType.fromWgslString(type);
    const stage = isFragmentShader ? ShaderType.PixelShader : ShaderType.VertexShader;
    const shaderSemanticsInfo = {
      semantic: variableName,
      compositionType,
      componentType,
      min: -Number.MAX_VALUE,
      max: Number.MAX_VALUE,
      isInternalSetting: false,
      stage
    };
    this.At(engine, shaderSemanticsInfo, info);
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
  static At(engine, shaderSemanticsInfo, info) {
    const soloDatum = info.match(/soloDatum[\t ]*=[\t ]*(\w+)[,\t ]*/);
    let isSoloDatumFlg = false;
    if ((soloDatum == null ? void 0 : soloDatum[1]) === "true") {
      isSoloDatumFlg = true;
    }
    shaderSemanticsInfo.soloDatum = isSoloDatumFlg;
    const isInternalSetting = info.match(/isInternalSetting[\t ]*=[\t ]*(\w+)[,\t ]*/);
    let isInternalSettingFlg = false;
    if ((isInternalSetting == null ? void 0 : isInternalSetting[1]) === "true") {
      isInternalSettingFlg = true;
    }
    shaderSemanticsInfo.isInternalSetting = isInternalSettingFlg;
    const isHiddenInEditor = info.match(/isHiddenInEditor[\t ]*=[\t ]*(\w+)/);
    shaderSemanticsInfo.isHiddenInEditor = (isHiddenInEditor == null ? void 0 : isHiddenInEditor[1]) === "true";
    const initialValue = info.match(/initialValue[\t ]*=[\t ]*(\([^)]*\)|[^,]+)/);
    if (initialValue) {
      const initialValueText = initialValue[1].trim();
      shaderSemanticsInfo.initialValue = this.Bt(shaderSemanticsInfo, initialValueText);
    } else {
      shaderSemanticsInfo.initialValue = this.Ct(engine, shaderSemanticsInfo);
    }
    const needUniformInDataTextureMode = info.match(/needUniformInDataTextureMode[\t ]*=[\t ]*(\w+)/);
    if (needUniformInDataTextureMode) {
      let needUniformInDataTextureModeFlg = false;
      if ((needUniformInDataTextureMode == null ? void 0 : needUniformInDataTextureMode[1]) === "true") {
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
  static Et(engine, shaderSemanticsInfo, binding, initialValueText) {
    let initialValue;
    const sampler = new Sampler(engine, {
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.Linear,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
      wrapR: TextureParameter.ClampToEdge,
      anisotropy: false
    });
    if (shaderSemanticsInfo.compositionType === CompositionType.Texture2D || shaderSemanticsInfo.compositionType === CompositionType.Texture2DShadow) {
      const color = initialValueText.charAt(0).toUpperCase() + initialValueText.slice(1);
      initialValue = [binding, engine.dummyTextures[`dummy${color}Texture`], sampler];
    } else if (shaderSemanticsInfo.compositionType === CompositionType.TextureCube) {
      const color = initialValueText.charAt(0).toUpperCase() + initialValueText.slice(1);
      initialValue = [binding, engine.dummyTextures[`dummy${color}CubeTexture`], sampler];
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
  static Bt(shaderSemanticsInfo, initialValueText) {
    const tuple = initialValueText.match(/\(([\d\w., ]+)\)/);
    const checkCompositionNumber = (expected) => {
      if (shaderSemanticsInfo.compositionType !== expected) {
        Logger.default.error(`component number of initialValue is invalid:${shaderSemanticsInfo.semantic}`);
      }
    };
    let initialValue;
    if (tuple) {
      const text = tuple[1];
      const split = text.split(",");
      switch (split.length) {
        case 1:
          checkCompositionNumber(CompositionType.Scalar);
          if (split[0] === "true") {
            initialValue = new MutableScalar(new Float32Array([1]));
          } else if (split[0] === "false") {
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
            Number.parseFloat(split[2])
          ]);
          break;
        case 4:
          checkCompositionNumber(CompositionType.Vec4);
          initialValue = MutableVector4.fromCopyArray([
            Number.parseFloat(split[0]),
            Number.parseFloat(split[1]),
            Number.parseFloat(split[2]),
            Number.parseFloat(split[3])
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
          Logger.default.error("Invalid format");
      }
    } else {
      checkCompositionNumber(CompositionType.Scalar);
      if (initialValueText === "true") {
        initialValue = new MutableScalar(new Float32Array([1]));
      } else if (initialValueText === "false") {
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
  static Ct(engine, shaderSemanticsInfo) {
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
    Logger.default.warn("initial value is not found");
    return;
  }
  /**
   * Creates a deep copy of a ShaderityObject.
   * Preserves the code, shaderStage, and isFragmentShader properties.
   *
   * @param obj - The ShaderityObject to copy
   * @returns A new ShaderityObject with copied properties
   */
  static xt(obj) {
    const copiedObj = {
      code: obj.code,
      shaderStage: obj.shaderStage,
      isFragmentShader: obj.shaderStage === "fragment"
    };
    return copiedObj;
  }
};
export {
  ShaderityUtilityWebGPU
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvU2hhZGVyaXR5VXRpbGl0eVdlYkdQVS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IFNoYWRlcml0eU1vZHVsZSwgeyB0eXBlIFNoYWRlcml0eU9iamVjdCwgdHlwZSBUZW1wbGF0ZU9iamVjdCB9IGZyb20gJ3NoYWRlcml0eSc7XG5pbXBvcnQgeyBCbGVuZFNoYXBlQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29tcG9uZW50cy9CbGVuZFNoYXBlL0JsZW5kU2hhcGVDb21wb25lbnQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zJztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUsIHR5cGUgQ29tcG9uZW50VHlwZUVudW0gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSwgdHlwZSBDb21wb3NpdGlvblR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB0eXBlIHsgU2hhZGVyU2VtYW50aWNzSW5mbyB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljc0luZm8nO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclR5cGUnO1xuaW1wb3J0IHR5cGUgeyBWZXJ0ZXhBdHRyaWJ1dGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB7IE11dGFibGVNYXRyaXgyMiB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZU1hdHJpeDIyJztcbmltcG9ydCB7IE11dGFibGVNYXRyaXgzMyB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZU1hdHJpeDMzJztcbmltcG9ydCB7IE11dGFibGVNYXRyaXg0NCB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZU1hdHJpeDQ0JztcbmltcG9ydCB7IE11dGFibGVTY2FsYXIgfSBmcm9tICcuLi8uLi9tYXRoL011dGFibGVTY2FsYXInO1xuaW1wb3J0IHsgTXV0YWJsZVZlY3RvcjIgfSBmcm9tICcuLi8uLi9tYXRoL011dGFibGVWZWN0b3IyJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IzIH0gZnJvbSAnLi4vLi4vbWF0aC9NdXRhYmxlVmVjdG9yMyc7XG5pbXBvcnQgeyBNdXRhYmxlVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZVZlY3RvcjQnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IFNhbXBsZXIgfSBmcm9tICcuLi8uLi90ZXh0dXJlcy9TYW1wbGVyJztcblxuY29uc3QgU2hhZGVyaXR5ID0gKFNoYWRlcml0eU1vZHVsZSBhcyBhbnkpLmRlZmF1bHQgfHwgU2hhZGVyaXR5TW9kdWxlO1xuXG4vKipcbiAqIE9iamVjdCBjb250YWluaW5nIGtleS12YWx1ZSBwYWlycyBmb3IgdGVtcGxhdGUgZmlsbGluZyBhcmd1bWVudHMuXG4gKi9cbmV4cG9ydCB0eXBlIEZpbGxBcmdzT2JqZWN0ID0ge1xuICBba2V5OiBzdHJpbmddOiBzdHJpbmcgfCBvYmplY3Q7XG59O1xuXG4vKipcbiAqIExheW91dCBkZWZpbml0aW9uIGZvciB2ZXJ0ZXggYXR0cmlidXRlcyBpbmNsdWRpbmcgbmFtZXMsIHNlbWFudGljcywgY29tcG9zaXRpb25zLCBhbmQgY29tcG9uZW50cy5cbiAqL1xuZXhwb3J0IHR5cGUgVmVydGV4QXR0cmlidXRlc0xheW91dCA9IHtcbiAgbmFtZXM6IHN0cmluZ1tdO1xuICBzZW1hbnRpY3M6IFZlcnRleEF0dHJpYnV0ZUVudW1bXTtcbiAgY29tcG9zaXRpb25zOiBDb21wb3NpdGlvblR5cGVFbnVtW107XG4gIGNvbXBvbmVudHM6IENvbXBvbmVudFR5cGVFbnVtW107XG59O1xuXG50eXBlIEJpbmRpbmcgPSBudW1iZXI7XG5cbi8qKlxuICogVXRpbGl0eSBjbGFzcyBmb3IgV2ViR1BVIHNoYWRlciBwcm9jZXNzaW5nIHVzaW5nIHRoZSBTaGFkZXJpdHkgbGlicmFyeS5cbiAqIFByb3ZpZGVzIGZ1bmN0aW9uYWxpdHkgZm9yIHRlbXBsYXRlIGZpbGxpbmcsIHNoYWRlciByZWZsZWN0aW9uLCBhbmQgcGFyYW1ldGVyIGV4dHJhY3Rpb24uXG4gKi9cbmV4cG9ydCBjbGFzcyBTaGFkZXJpdHlVdGlsaXR5V2ViR1BVIHtcbiAgLyoqXG4gICAqIEZpbGxzIHRlbXBsYXRlIHBsYWNlaG9sZGVycyBpbiBhIFNoYWRlcml0eSBzaGFkZXIgb2JqZWN0IHdpdGggcHJvdmlkZWQgYXJndW1lbnRzLlxuICAgKiBQZXJmb3JtcyBhIHR3by1zdGVwIHRlbXBsYXRlIGZpbGxpbmcgcHJvY2VzczogZmlyc3Qgd2l0aCB1c2VyLXByb3ZpZGVkIGFyZ3MsXG4gICAqIHRoZW4gd2l0aCBpbnRlcm5hbCBjb25maWd1cmF0aW9uIHZhbHVlcy5cbiAgICpcbiAgICogQHBhcmFtIHNoYWRlcml0eU9iamVjdCAtIFRoZSBTaGFkZXJpdHkgc2hhZGVyIG9iamVjdCB0byBwcm9jZXNzXG4gICAqIEBwYXJhbSBhcmdzIC0gT2JqZWN0IGNvbnRhaW5pbmcgdGVtcGxhdGUgYXJndW1lbnRzIHRvIGZpbGxcbiAgICogQHJldHVybnMgQSBuZXcgU2hhZGVyaXR5T2JqZWN0IHdpdGggdGVtcGxhdGVzIGZpbGxlZFxuICAgKi9cbiAgcHVibGljIHN0YXRpYyBmaWxsVGVtcGxhdGUoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgc2hhZGVyaXR5T2JqZWN0OiBTaGFkZXJpdHlPYmplY3QsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgYXJnczogRmlsbEFyZ3NPYmplY3RcbiAgKTogU2hhZGVyaXR5T2JqZWN0IHtcbiAgICBjb25zdCBzdGVwMSA9IFNoYWRlcml0eS5maWxsVGVtcGxhdGUoc2hhZGVyaXR5T2JqZWN0LCBhcmdzKTtcblxuICAgIGNvbnN0IG1vcnBoVW5pZm9ybURhdGFPZmZzZXRzID0gKHByaW1pdGl2ZS5jb25zdHJ1Y3RvciBhcyB0eXBlb2YgUHJpbWl0aXZlKS5nZXRNb3JwaFVuaWZvcm1EYXRhT2Zmc2V0cygpO1xuICAgIGNvbnN0IHRlbXBsYXRlT2JqZWN0ID0ge1xuICAgICAgbWF4TW9ycGhPZmZzZXRzRGF0YU51bWJlcjogYCR7TWF0aC5tYXgoTWF0aC5jZWlsKG1vcnBoVW5pZm9ybURhdGFPZmZzZXRzW21vcnBoVW5pZm9ybURhdGFPZmZzZXRzLmxlbmd0aCAtIDFdIC8gNCksIDEpfWAsXG4gICAgICBtYXhNb3JwaFdlaWdodHNEYXRhTnVtYmVyOiBgJHtCbGVuZFNoYXBlQ29tcG9uZW50Ll9nZXRNb3JwaFdlaWdodHNWZWM0Q291bnQoZW5naW5lKX1gLFxuICAgIH0gYXMgdW5rbm93biBhcyBUZW1wbGF0ZU9iamVjdDtcblxuICAgIHJldHVybiBTaGFkZXJpdHkuZmlsbFRlbXBsYXRlKHN0ZXAxLCB0ZW1wbGF0ZU9iamVjdCk7XG4gIH1cblxuICAvKipcbiAgICogRXh0cmFjdHMgc2hhZGVyIGRhdGEgcmVmbGVjdGlvbiBpbmZvcm1hdGlvbiBmcm9tIGEgU2hhZGVyaXR5IG9iamVjdC5cbiAgICogUGFyc2VzIHRoZSBzaGFkZXIgY29kZSB0byBpZGVudGlmeSB1bmlmb3JtIHBhcmFtZXRlcnMsIHRleHR1cmVzLCBhbmQgc2FtcGxlcnMsXG4gICAqIGNyZWF0aW5nIFNoYWRlclNlbWFudGljc0luZm8gb2JqZWN0cyBmb3IgZWFjaCBkaXNjb3ZlcmVkIHBhcmFtZXRlci5cbiAgICpcbiAgICogQHBhcmFtIHNoYWRlcml0eU9iamVjdCAtIFRoZSBTaGFkZXJpdHkgc2hhZGVyIG9iamVjdCB0byBhbmFseXplXG4gICAqIEByZXR1cm5zIE9iamVjdCBjb250YWluaW5nIGFycmF5IG9mIHNoYWRlciBzZW1hbnRpY3MgaW5mbyBhbmQgcHJvY2Vzc2VkIHNoYWRlciBvYmplY3RcbiAgICovXG4gIHB1YmxpYyBzdGF0aWMgZ2V0U2hhZGVyRGF0YVJlZmxlY3Rpb24oXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgc2hhZGVyaXR5T2JqZWN0OiBTaGFkZXJpdHlPYmplY3RcbiAgKToge1xuICAgIHNoYWRlclNlbWFudGljc0luZm9BcnJheTogU2hhZGVyU2VtYW50aWNzSW5mb1tdO1xuICAgIHNoYWRlcml0eU9iamVjdDogU2hhZGVyaXR5T2JqZWN0O1xuICB9IHtcbiAgICBjb25zdCBjb3BpZWRTaGFkZXJpdHlPYmplY3QgPSB0aGlzLl9fY29weVNoYWRlcml0eU9iamVjdChzaGFkZXJpdHlPYmplY3QpO1xuICAgIGNvbnN0IHRleHR1cmVNYXAgPSBuZXcgTWFwPEJpbmRpbmcsIFNoYWRlclNlbWFudGljc0luZm8+KCk7XG5cbiAgICBjb25zdCBzcGxpdENvZGUgPSBzaGFkZXJpdHlPYmplY3QuY29kZS5zcGxpdCgvXFxyXFxufFxcbi8pO1xuICAgIGNvbnN0IHVuaWZvcm1PbWl0dGVkU2hhZGVyUm93cyA9IFtdO1xuXG4gICAgY29uc3Qgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5ID0gW107XG4gICAgZm9yIChjb25zdCByb3cgb2Ygc3BsaXRDb2RlKSB7XG4gICAgICBjb25zdCByZWcgPSAvXltcXHQgXSpcXC9cXC9bXFx0IF0qI3BhcmFtW1xcdCBdKyhcXHcrKVsgXFx0XSo6W1xcdCBdKihbXFx3PjxdKyk7W1xcdCBdKihcXC9cXC8pKltcXHQgXSooLiopLztcbiAgICAgIGNvbnN0IG1hdGNoVW5pZm9ybURlY2xhcmF0aW9uID0gcm93Lm1hdGNoKHJlZyk7XG5cbiAgICAgIGNvbnN0IHRleCA9XG4gICAgICAgIC9eW1xcdCBdKkBncm91cFxcKDFcXCkgQGJpbmRpbmdcXCgoXFxkKylcXClbIFxcdF0qdmFyWyBcXHRdKihcXHcrKVsgXFx0XSo6WyBcXHRdKihbXFx3PjxdKyk7W1xcdCBdKlxcL1xcLypbXFx0IF0qKC4qKS87XG4gICAgICBjb25zdCBtYXRjaFRleHR1cmVEZWNsYXJhdGlvbiA9IHJvdy5tYXRjaCh0ZXgpO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IC9eW1xcdCBdKkBncm91cFxcKDJcXCkgQGJpbmRpbmdcXCgoXFxkKylcXClbIFxcdF0qdmFyWyBcXHRdKihcXHcrKVsgXFx0XSo6WyBcXHRdKnNhbXBsZXI7LztcbiAgICAgIGNvbnN0IG1hdGNoU2FtcGxlckRlY2xhcmF0aW9uID0gcm93Lm1hdGNoKHNhbXBsZXIpO1xuXG4gICAgICBpZiAobWF0Y2hVbmlmb3JtRGVjbGFyYXRpb24pIHtcbiAgICAgICAgY29uc3QgdHlwZSA9IG1hdGNoVW5pZm9ybURlY2xhcmF0aW9uWzJdO1xuICAgICAgICBjb25zdCB2YXJpYWJsZU5hbWUgPSBtYXRjaFVuaWZvcm1EZWNsYXJhdGlvblsxXTtcbiAgICAgICAgY29uc3QgaW5mbyA9IG1hdGNoVW5pZm9ybURlY2xhcmF0aW9uWzRdO1xuXG4gICAgICAgIGNvbnN0IHNoYWRlclNlbWFudGljc0luZm8gPSB0aGlzLl9fY3JlYXRlU2hhZGVyU2VtYW50aWNzSW5mbyhcbiAgICAgICAgICBlbmdpbmUsXG4gICAgICAgICAgdHlwZSxcbiAgICAgICAgICB2YXJpYWJsZU5hbWUsXG4gICAgICAgICAgaW5mbyxcbiAgICAgICAgICBzaGFkZXJpdHlPYmplY3QuaXNGcmFnbWVudFNoYWRlclxuICAgICAgICApO1xuXG4gICAgICAgIHNoYWRlclNlbWFudGljc0luZm9BcnJheS5wdXNoKHNoYWRlclNlbWFudGljc0luZm8pO1xuICAgICAgfSBlbHNlIGlmIChtYXRjaFRleHR1cmVEZWNsYXJhdGlvbikge1xuICAgICAgICBjb25zdCBiaW5kaW5nID0gTnVtYmVyLnBhcnNlSW50KG1hdGNoVGV4dHVyZURlY2xhcmF0aW9uWzFdLCAxMCk7XG4gICAgICAgIGNvbnN0IHZhcmlhYmxlTmFtZSA9IG1hdGNoVGV4dHVyZURlY2xhcmF0aW9uWzJdO1xuICAgICAgICBjb25zdCB0eXBlID0gbWF0Y2hUZXh0dXJlRGVjbGFyYXRpb25bM107XG4gICAgICAgIGNvbnN0IGluZm8gPSBtYXRjaFRleHR1cmVEZWNsYXJhdGlvbls0XTtcblxuICAgICAgICBjb25zdCBzaGFkZXJTZW1hbnRpY3NJbmZvID0gdGhpcy5fX2NyZWF0ZVNoYWRlclNlbWFudGljSW5mb0ZvclRleHR1cmUoXG4gICAgICAgICAgZW5naW5lLFxuICAgICAgICAgIHR5cGUsXG4gICAgICAgICAgdmFyaWFibGVOYW1lLFxuICAgICAgICAgIGJpbmRpbmcsXG4gICAgICAgICAgaW5mbyxcbiAgICAgICAgICBzaGFkZXJpdHlPYmplY3QuaXNGcmFnbWVudFNoYWRlclxuICAgICAgICApO1xuXG4gICAgICAgIHRleHR1cmVNYXAuc2V0KGJpbmRpbmcsIHNoYWRlclNlbWFudGljc0luZm8pO1xuXG4gICAgICAgIHNoYWRlclNlbWFudGljc0luZm9BcnJheS5wdXNoKHNoYWRlclNlbWFudGljc0luZm8pO1xuICAgICAgfSBlbHNlIGlmIChtYXRjaFNhbXBsZXJEZWNsYXJhdGlvbikge1xuICAgICAgICBjb25zdCBiaW5kaW5nID0gTnVtYmVyLnBhcnNlSW50KG1hdGNoU2FtcGxlckRlY2xhcmF0aW9uWzFdLCAxMCk7XG5cbiAgICAgICAgaWYgKHRleHR1cmVNYXAuaGFzKGJpbmRpbmcpKSB7XG4gICAgICAgICAgY29uc3QgdGV4dHVyZVNoYWRlclNlbWFudGljc0luZm8gPSB0ZXh0dXJlTWFwLmdldChiaW5kaW5nKTtcbiAgICAgICAgICBpZiAodGV4dHVyZVNoYWRlclNlbWFudGljc0luZm8pIHtcbiAgICAgICAgICAgIGNvbnN0IHNhbXBsZXIgPSBuZXcgU2FtcGxlcihlbmdpbmUsIHtcbiAgICAgICAgICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgICAgICAgICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgICAgICAgICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0LFxuICAgICAgICAgICAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICAgICAgICAgIHdyYXBSOiBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICAgICAgICAgICAgYW5pc290cm9weTogZmFsc2UsXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIHRleHR1cmVTaGFkZXJTZW1hbnRpY3NJbmZvLmluaXRpYWxWYWx1ZVsyXSA9IHNhbXBsZXI7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9IGVsc2Uge1xuICAgICAgICAvLyBub3QgbWF0Y2hcbiAgICAgICAgdW5pZm9ybU9taXR0ZWRTaGFkZXJSb3dzLnB1c2gocm93KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb3BpZWRTaGFkZXJpdHlPYmplY3QuY29kZSA9IHVuaWZvcm1PbWl0dGVkU2hhZGVyUm93cy5qb2luKCdcXG4nKTtcblxuICAgIHJldHVybiB7XG4gICAgICBzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXk6IHNoYWRlclNlbWFudGljc0luZm9BcnJheSxcbiAgICAgIHNoYWRlcml0eU9iamVjdDogY29waWVkU2hhZGVyaXR5T2JqZWN0LFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIFNoYWRlclNlbWFudGljc0luZm8gb2JqZWN0IGZvciB0ZXh0dXJlIHBhcmFtZXRlcnMuXG4gICAqIEhhbmRsZXMgdGV4dHVyZSB0eXBlIGRldGVjdGlvbiAoMkQsIEN1YmUpIGFuZCBzZXRzIHVwIGFwcHJvcHJpYXRlIGluaXRpYWwgdmFsdWVzLlxuICAgKlxuICAgKiBAcGFyYW0gdHlwZSAtIFRoZSBXR1NMIHRleHR1cmUgdHlwZSBzdHJpbmdcbiAgICogQHBhcmFtIHZhcmlhYmxlTmFtZSAtIFRoZSB2YXJpYWJsZSBuYW1lIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBiaW5kaW5nIC0gVGhlIGJpbmRpbmcgaW5kZXggZm9yIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBpbmZvIC0gQWRkaXRpb25hbCBwYXJhbWV0ZXIgaW5mb3JtYXRpb24gc3RyaW5nXG4gICAqIEBwYXJhbSBpc0ZyYWdtZW50U2hhZGVyIC0gV2hldGhlciB0aGlzIGlzIGZvciBhIGZyYWdtZW50IHNoYWRlclxuICAgKiBAcmV0dXJucyBBIGNvbmZpZ3VyZWQgU2hhZGVyU2VtYW50aWNzSW5mbyBvYmplY3QgZm9yIHRoZSB0ZXh0dXJlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NyZWF0ZVNoYWRlclNlbWFudGljSW5mb0ZvclRleHR1cmUoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgdHlwZTogc3RyaW5nLFxuICAgIHZhcmlhYmxlTmFtZTogc3RyaW5nLFxuICAgIGJpbmRpbmc6IG51bWJlcixcbiAgICBpbmZvOiBzdHJpbmcsXG4gICAgaXNGcmFnbWVudFNoYWRlcjogYm9vbGVhblxuICApOiBTaGFkZXJTZW1hbnRpY3NJbmZvIHtcbiAgICBjb25zdCBjb21wb25lbnRUeXBlID0gQ29tcG9uZW50VHlwZS5JbnQ7XG4gICAgbGV0IGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlRW51bSA9IENvbXBvc2l0aW9uVHlwZS5UZXh0dXJlMkQ7XG4gICAgaWYgKHR5cGUuaW5kZXhPZigndGV4dHVyZV8yZCcpICE9PSAtMSkge1xuICAgICAgY29tcG9zaXRpb25UeXBlID0gQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRDtcbiAgICB9IGVsc2UgaWYgKHR5cGUuaW5kZXhPZigndGV4dHVyZV9jdWJlJykgIT09IC0xKSB7XG4gICAgICBjb21wb3NpdGlvblR5cGUgPSBDb21wb3NpdGlvblR5cGUuVGV4dHVyZUN1YmU7XG4gICAgfVxuXG4gICAgY29uc3Qgc3RhZ2UgPSBpc0ZyYWdtZW50U2hhZGVyID8gU2hhZGVyVHlwZS5QaXhlbFNoYWRlciA6IFNoYWRlclR5cGUuVmVydGV4U2hhZGVyO1xuXG4gICAgY29uc3Qgc2hhZGVyU2VtYW50aWNzSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbyA9IHtcbiAgICAgIHNlbWFudGljOiB2YXJpYWJsZU5hbWUsXG4gICAgICBjb21wb3NpdGlvblR5cGUsXG4gICAgICBjb21wb25lbnRUeXBlLFxuICAgICAgbWluOiAtTnVtYmVyLk1BWF9WQUxVRSxcbiAgICAgIG1heDogTnVtYmVyLk1BWF9WQUxVRSxcbiAgICAgIGlzSW50ZXJuYWxTZXR0aW5nOiBmYWxzZSxcbiAgICAgIHN0YWdlLFxuICAgIH07XG5cbiAgICBjb25zdCBpbml0aWFsVmFsdWUgPSBpbmZvLm1hdGNoKC9pbml0aWFsVmFsdWVbXFx0IF0qPVtcXHQgXSooXFwoW14pXSpcXCl8W14sXSspLyk7XG4gICAgaWYgKGluaXRpYWxWYWx1ZSkge1xuICAgICAgY29uc3QgaW5pdGlhbFZhbHVlVGV4dCA9IGluaXRpYWxWYWx1ZVsxXS50cmltKCk7XG4gICAgICBzaGFkZXJTZW1hbnRpY3NJbmZvLmluaXRpYWxWYWx1ZSA9IHRoaXMuX19nZXRJbml0aWFsVmFsdWVGcm9tVGV4dEZvclRleHR1cmUoXG4gICAgICAgIGVuZ2luZSxcbiAgICAgICAgc2hhZGVyU2VtYW50aWNzSW5mbyxcbiAgICAgICAgYmluZGluZyxcbiAgICAgICAgaW5pdGlhbFZhbHVlVGV4dFxuICAgICAgKTtcbiAgICB9IGVsc2Uge1xuICAgICAgc2hhZGVyU2VtYW50aWNzSW5mby5pbml0aWFsVmFsdWUgPSB0aGlzLl9fZ2V0RGVmYXVsdEluaXRpYWxWYWx1ZShlbmdpbmUsIHNoYWRlclNlbWFudGljc0luZm8pO1xuICAgIH1cblxuICAgIHJldHVybiBzaGFkZXJTZW1hbnRpY3NJbmZvO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBTaGFkZXJTZW1hbnRpY3NJbmZvIG9iamVjdCBmb3IgdW5pZm9ybSBwYXJhbWV0ZXJzLlxuICAgKiBQYXJzZXMgdHlwZSBpbmZvcm1hdGlvbiBhbmQgYWRkaXRpb25hbCBwYXJhbWV0ZXIgc2V0dGluZ3MgZnJvbSB0aGUgc2hhZGVyIGNvZGUuXG4gICAqXG4gICAqIEBwYXJhbSB0eXBlIC0gVGhlIFdHU0wgdHlwZSBzdHJpbmdcbiAgICogQHBhcmFtIHZhcmlhYmxlTmFtZSAtIFRoZSB2YXJpYWJsZSBuYW1lIG9mIHRoZSB1bmlmb3JtXG4gICAqIEBwYXJhbSBpbmZvIC0gQWRkaXRpb25hbCBwYXJhbWV0ZXIgaW5mb3JtYXRpb24gc3RyaW5nIGNvbnRhaW5pbmcgbWV0YWRhdGFcbiAgICogQHBhcmFtIGlzRnJhZ21lbnRTaGFkZXIgLSBXaGV0aGVyIHRoaXMgaXMgZm9yIGEgZnJhZ21lbnQgc2hhZGVyXG4gICAqIEByZXR1cm5zIEEgY29uZmlndXJlZCBTaGFkZXJTZW1hbnRpY3NJbmZvIG9iamVjdCBmb3IgdGhlIHVuaWZvcm1cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3JlYXRlU2hhZGVyU2VtYW50aWNzSW5mbyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICB0eXBlOiBzdHJpbmcsXG4gICAgdmFyaWFibGVOYW1lOiBzdHJpbmcsXG4gICAgaW5mbzogc3RyaW5nLFxuICAgIGlzRnJhZ21lbnRTaGFkZXI6IGJvb2xlYW5cbiAgKTogU2hhZGVyU2VtYW50aWNzSW5mbyB7XG4gICAgY29uc3QgY29tcG9uZW50VHlwZSA9IENvbXBvbmVudFR5cGUuZnJvbVdnc2xTdHJpbmcodHlwZSk7XG4gICAgY29uc3QgY29tcG9zaXRpb25UeXBlID0gQ29tcG9zaXRpb25UeXBlLmZyb21XZ3NsU3RyaW5nKHR5cGUpO1xuICAgIGNvbnN0IHN0YWdlID0gaXNGcmFnbWVudFNoYWRlciA/IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIgOiBTaGFkZXJUeXBlLlZlcnRleFNoYWRlcjtcblxuICAgIGNvbnN0IHNoYWRlclNlbWFudGljc0luZm86IFNoYWRlclNlbWFudGljc0luZm8gPSB7XG4gICAgICBzZW1hbnRpYzogdmFyaWFibGVOYW1lLFxuICAgICAgY29tcG9zaXRpb25UeXBlLFxuICAgICAgY29tcG9uZW50VHlwZSxcbiAgICAgIG1pbjogLU51bWJlci5NQVhfVkFMVUUsXG4gICAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgICBpc0ludGVybmFsU2V0dGluZzogZmFsc2UsXG4gICAgICBzdGFnZSxcbiAgICB9O1xuXG4gICAgdGhpcy5fX3NldFJob2Rvbml0ZU9yaWdpbmFsUGFyYW1ldGVyc1RvKGVuZ2luZSwgc2hhZGVyU2VtYW50aWNzSW5mbywgaW5mbyk7XG5cbiAgICByZXR1cm4gc2hhZGVyU2VtYW50aWNzSW5mbztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIFJob2RvaXRlLXNwZWNpZmljIHBhcmFtZXRlcnMgdG8gYSBTaGFkZXJTZW1hbnRpY3NJbmZvIG9iamVjdC5cbiAgICogUGFyc2VzIHRoZSBpbmZvIHN0cmluZyB0byBleHRyYWN0IHNldHRpbmdzIGxpa2Ugc29sb0RhdHVtLCBpc0ludGVybmFsU2V0dGluZyxcbiAgICogaW5pdGlhbFZhbHVlLCBhbmQgbmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZS5cbiAgICpcbiAgICogQHBhcmFtIHNoYWRlclNlbWFudGljc0luZm8gLSBUaGUgU2hhZGVyU2VtYW50aWNzSW5mbyBvYmplY3QgdG8gbW9kaWZ5XG4gICAqIEBwYXJhbSBpbmZvIC0gVGhlIHBhcmFtZXRlciBpbmZvcm1hdGlvbiBzdHJpbmcgdG8gcGFyc2VcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fc2V0UmhvZG9uaXRlT3JpZ2luYWxQYXJhbWV0ZXJzVG8oXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgc2hhZGVyU2VtYW50aWNzSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbyxcbiAgICBpbmZvOiBzdHJpbmdcbiAgKSB7XG4gICAgY29uc3Qgc29sb0RhdHVtID0gaW5mby5tYXRjaCgvc29sb0RhdHVtW1xcdCBdKj1bXFx0IF0qKFxcdyspWyxcXHQgXSovKTtcbiAgICBsZXQgaXNTb2xvRGF0dW1GbGcgPSBmYWxzZTtcbiAgICBpZiAoc29sb0RhdHVtPy5bMV0gPT09ICd0cnVlJykge1xuICAgICAgaXNTb2xvRGF0dW1GbGcgPSB0cnVlO1xuICAgIH1cbiAgICBzaGFkZXJTZW1hbnRpY3NJbmZvLnNvbG9EYXR1bSA9IGlzU29sb0RhdHVtRmxnO1xuXG4gICAgY29uc3QgaXNJbnRlcm5hbFNldHRpbmcgPSBpbmZvLm1hdGNoKC9pc0ludGVybmFsU2V0dGluZ1tcXHQgXSo9W1xcdCBdKihcXHcrKVssXFx0IF0qLyk7XG4gICAgbGV0IGlzSW50ZXJuYWxTZXR0aW5nRmxnID0gZmFsc2U7XG4gICAgaWYgKGlzSW50ZXJuYWxTZXR0aW5nPy5bMV0gPT09ICd0cnVlJykge1xuICAgICAgaXNJbnRlcm5hbFNldHRpbmdGbGcgPSB0cnVlO1xuICAgIH1cbiAgICBzaGFkZXJTZW1hbnRpY3NJbmZvLmlzSW50ZXJuYWxTZXR0aW5nID0gaXNJbnRlcm5hbFNldHRpbmdGbGc7XG5cbiAgICBjb25zdCBpc0hpZGRlbkluRWRpdG9yID0gaW5mby5tYXRjaCgvaXNIaWRkZW5JbkVkaXRvcltcXHQgXSo9W1xcdCBdKihcXHcrKS8pO1xuICAgIHNoYWRlclNlbWFudGljc0luZm8uaXNIaWRkZW5JbkVkaXRvciA9IGlzSGlkZGVuSW5FZGl0b3I/LlsxXSA9PT0gJ3RydWUnO1xuXG4gICAgLy8gQ2FwdHVyZSBlaXRoZXIgYSBwYXJlbnRoZXNpemVkIHR1cGxlICh3aGljaCBtYXkgY29udGFpbiBjb21tYXMpIG9yIGEgc2luZ2xlXG4gICAgLy8gdG9rZW4gdXAgdG8gdGhlIG5leHQgY29tbWEsIHNvIG1ldGFkYXRhIHRoYXQgZm9sbG93cyBpbml0aWFsVmFsdWVcbiAgICAvLyAobWluLCBtYXgsIHZhbHVlU3RlcCwgLi4uKSBjYW5ub3QgbGVhayBpbnRvIHRoZSB2YWx1ZSB0ZXh0LlxuICAgIGNvbnN0IGluaXRpYWxWYWx1ZSA9IGluZm8ubWF0Y2goL2luaXRpYWxWYWx1ZVtcXHQgXSo9W1xcdCBdKihcXChbXildKlxcKXxbXixdKykvKTtcbiAgICBpZiAoaW5pdGlhbFZhbHVlKSB7XG4gICAgICBjb25zdCBpbml0aWFsVmFsdWVUZXh0ID0gaW5pdGlhbFZhbHVlWzFdLnRyaW0oKTtcbiAgICAgIHNoYWRlclNlbWFudGljc0luZm8uaW5pdGlhbFZhbHVlID0gdGhpcy5fX2dldEluaXRpYWxWYWx1ZUZyb21UZXh0KHNoYWRlclNlbWFudGljc0luZm8sIGluaXRpYWxWYWx1ZVRleHQpO1xuICAgIH0gZWxzZSB7XG4gICAgICBzaGFkZXJTZW1hbnRpY3NJbmZvLmluaXRpYWxWYWx1ZSA9IHRoaXMuX19nZXREZWZhdWx0SW5pdGlhbFZhbHVlKGVuZ2luZSwgc2hhZGVyU2VtYW50aWNzSW5mbyk7XG4gICAgfVxuXG4gICAgY29uc3QgbmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSA9IGluZm8ubWF0Y2goL25lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGVbXFx0IF0qPVtcXHQgXSooXFx3KykvKTtcbiAgICBpZiAobmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSkge1xuICAgICAgbGV0IG5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGVGbGcgPSBmYWxzZTtcbiAgICAgIGlmIChuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlPy5bMV0gPT09ICd0cnVlJykge1xuICAgICAgICBuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlRmxnID0gdHJ1ZTtcbiAgICAgIH1cbiAgICAgIHNoYWRlclNlbWFudGljc0luZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSA9IG5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGVGbGc7XG4gICAgfVxuXG4gICAgY29uc3QgbWF0Y2hNYXggPSBpbmZvLm1hdGNoKC9tYXhbXFx0IF0qPVtcXHQgXSooLT8oPzpcXGQrXFwuP1xcZCp8XFwuXFxkKykoPzpbZUVdWystXT9cXGQrKT8pLyk7XG4gICAgaWYgKG1hdGNoTWF4KSB7XG4gICAgICBzaGFkZXJTZW1hbnRpY3NJbmZvLm1heCA9IE51bWJlci5wYXJzZUZsb2F0KG1hdGNoTWF4WzFdKTtcbiAgICB9XG5cbiAgICBjb25zdCBtYXRjaE1pbiA9IGluZm8ubWF0Y2goL21pbltcXHQgXSo9W1xcdCBdKigtPyg/OlxcZCtcXC4/XFxkKnxcXC5cXGQrKSg/OltlRV1bKy1dP1xcZCspPykvKTtcbiAgICBpZiAobWF0Y2hNaW4pIHtcbiAgICAgIHNoYWRlclNlbWFudGljc0luZm8ubWluID0gTnVtYmVyLnBhcnNlRmxvYXQobWF0Y2hNaW5bMV0pO1xuICAgIH1cblxuICAgIGNvbnN0IG1hdGNoVmFsdWVTdGVwID0gaW5mby5tYXRjaCgvdmFsdWVTdGVwW1xcdCBdKj1bXFx0IF0qKC0/KD86XFxkK1xcLj9cXGQqfFxcLlxcZCspKD86W2VFXVsrLV0/XFxkKyk/KS8pO1xuICAgIGlmIChtYXRjaFZhbHVlU3RlcCkge1xuICAgICAgc2hhZGVyU2VtYW50aWNzSW5mby52YWx1ZVN0ZXAgPSBOdW1iZXIucGFyc2VGbG9hdChtYXRjaFZhbHVlU3RlcFsxXSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFBhcnNlcyBpbml0aWFsIHZhbHVlIHRleHQgZm9yIHRleHR1cmUgcGFyYW1ldGVycyBhbmQgY3JlYXRlcyBhcHByb3ByaWF0ZSB0ZXh0dXJlL3NhbXBsZXIgb2JqZWN0cy5cbiAgICogU3VwcG9ydHMgYm90aCAyRCB0ZXh0dXJlcyBhbmQgY3ViZSB0ZXh0dXJlcyB3aXRoIGNvbmZpZ3VyYWJsZSBjb2xvciB2YWx1ZXMuXG4gICAqXG4gICAqIEBwYXJhbSBzaGFkZXJTZW1hbnRpY3NJbmZvIC0gVGhlIFNoYWRlclNlbWFudGljc0luZm8gb2JqZWN0IGZvciBjb250ZXh0XG4gICAqIEBwYXJhbSBiaW5kaW5nIC0gVGhlIGJpbmRpbmcgaW5kZXggZm9yIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBpbml0aWFsVmFsdWVUZXh0IC0gVGhlIHRleHQgY29udGFpbmluZyB0aGUgaW5pdGlhbCB2YWx1ZSBzcGVjaWZpY2F0aW9uXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IGNvbnRhaW5pbmcgYmluZGluZywgdGV4dHVyZSwgYW5kIHNhbXBsZXIgb2JqZWN0c1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRJbml0aWFsVmFsdWVGcm9tVGV4dEZvclRleHR1cmUoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgc2hhZGVyU2VtYW50aWNzSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbyxcbiAgICBiaW5kaW5nOiBudW1iZXIsXG4gICAgaW5pdGlhbFZhbHVlVGV4dDogc3RyaW5nXG4gICkge1xuICAgIGxldCBpbml0aWFsVmFsdWU6IGFueTtcbiAgICBjb25zdCBzYW1wbGVyID0gbmV3IFNhbXBsZXIoZW5naW5lLCB7XG4gICAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICAgIGFuaXNvdHJvcHk6IGZhbHNlLFxuICAgIH0pO1xuICAgIGlmIChcbiAgICAgIHNoYWRlclNlbWFudGljc0luZm8uY29tcG9zaXRpb25UeXBlID09PSBDb21wb3NpdGlvblR5cGUuVGV4dHVyZTJEIHx8XG4gICAgICBzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRFNoYWRvd1xuICAgICkge1xuICAgICAgY29uc3QgY29sb3IgPSBpbml0aWFsVmFsdWVUZXh0LmNoYXJBdCgwKS50b1VwcGVyQ2FzZSgpICsgaW5pdGlhbFZhbHVlVGV4dC5zbGljZSgxKTtcbiAgICAgIGluaXRpYWxWYWx1ZSA9IFtiaW5kaW5nLCAoZW5naW5lLmR1bW15VGV4dHVyZXMgYXMgYW55KVtgZHVtbXkke2NvbG9yfVRleHR1cmVgXSwgc2FtcGxlcl07XG4gICAgfSBlbHNlIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlRleHR1cmVDdWJlKSB7XG4gICAgICBjb25zdCBjb2xvciA9IGluaXRpYWxWYWx1ZVRleHQuY2hhckF0KDApLnRvVXBwZXJDYXNlKCkgKyBpbml0aWFsVmFsdWVUZXh0LnNsaWNlKDEpO1xuICAgICAgaW5pdGlhbFZhbHVlID0gW2JpbmRpbmcsIChlbmdpbmUuZHVtbXlUZXh0dXJlcyBhcyBhbnkpW2BkdW1teSR7Y29sb3J9Q3ViZVRleHR1cmVgXSwgc2FtcGxlcl07XG4gICAgfVxuICAgIHJldHVybiBpbml0aWFsVmFsdWU7XG4gIH1cblxuICAvKipcbiAgICogUGFyc2VzIGluaXRpYWwgdmFsdWUgdGV4dCBmb3IgdW5pZm9ybSBwYXJhbWV0ZXJzIGFuZCBjcmVhdGVzIGFwcHJvcHJpYXRlIG1hdGhlbWF0aWNhbCBvYmplY3RzLlxuICAgKiBTdXBwb3J0cyBzY2FsYXIgdmFsdWVzLCB2ZWN0b3JzICgyRCwgM0QsIDREKSwgYW5kIG1hdHJpY2VzICgyeDIsIDN4MywgNHg0KS5cbiAgICogQWxzbyBoYW5kbGVzIGJvb2xlYW4gdmFsdWVzIGJ5IGNvbnZlcnRpbmcgdGhlbSB0byBudW1lcmljIHJlcHJlc2VudGF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyU2VtYW50aWNzSW5mbyAtIFRoZSBTaGFkZXJTZW1hbnRpY3NJbmZvIG9iamVjdCBmb3IgdHlwZSB2YWxpZGF0aW9uXG4gICAqIEBwYXJhbSBpbml0aWFsVmFsdWVUZXh0IC0gVGhlIHRleHQgY29udGFpbmluZyB0aGUgaW5pdGlhbCB2YWx1ZSBzcGVjaWZpY2F0aW9uXG4gICAqIEByZXR1cm5zIEEgbWF0aGVtYXRpY2FsIG9iamVjdCByZXByZXNlbnRpbmcgdGhlIGluaXRpYWwgdmFsdWVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0SW5pdGlhbFZhbHVlRnJvbVRleHQoc2hhZGVyU2VtYW50aWNzSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbywgaW5pdGlhbFZhbHVlVGV4dDogc3RyaW5nKSB7XG4gICAgY29uc3QgdHVwbGUgPSBpbml0aWFsVmFsdWVUZXh0Lm1hdGNoKC9cXCgoW1xcZFxcdy4sIF0rKVxcKS8pO1xuICAgIGNvbnN0IGNoZWNrQ29tcG9zaXRpb25OdW1iZXIgPSAoZXhwZWN0ZWQ6IENvbXBvc2l0aW9uVHlwZUVudW0pID0+IHtcbiAgICAgIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSAhPT0gZXhwZWN0ZWQpIHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoYGNvbXBvbmVudCBudW1iZXIgb2YgaW5pdGlhbFZhbHVlIGlzIGludmFsaWQ6JHtzaGFkZXJTZW1hbnRpY3NJbmZvLnNlbWFudGljfWApO1xuICAgICAgfVxuICAgIH07XG5cbiAgICBsZXQgaW5pdGlhbFZhbHVlOiBhbnk7XG4gICAgaWYgKHR1cGxlKSB7XG4gICAgICBjb25zdCB0ZXh0ID0gdHVwbGVbMV07XG4gICAgICBjb25zdCBzcGxpdCA9IHRleHQuc3BsaXQoJywnKTtcbiAgICAgIHN3aXRjaCAoc3BsaXQubGVuZ3RoKSB7XG4gICAgICAgIGNhc2UgMTpcbiAgICAgICAgICBjaGVja0NvbXBvc2l0aW9uTnVtYmVyKENvbXBvc2l0aW9uVHlwZS5TY2FsYXIpO1xuICAgICAgICAgIGlmIChzcGxpdFswXSA9PT0gJ3RydWUnKSB7XG4gICAgICAgICAgICBpbml0aWFsVmFsdWUgPSBuZXcgTXV0YWJsZVNjYWxhcihuZXcgRmxvYXQzMkFycmF5KFsxXSkpO1xuICAgICAgICAgIH0gZWxzZSBpZiAoc3BsaXRbMF0gPT09ICdmYWxzZScpIHtcbiAgICAgICAgICAgIGluaXRpYWxWYWx1ZSA9IG5ldyBNdXRhYmxlU2NhbGFyKG5ldyBGbG9hdDMyQXJyYXkoWzBdKSk7XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIGluaXRpYWxWYWx1ZSA9IG5ldyBNdXRhYmxlU2NhbGFyKG5ldyBGbG9hdDMyQXJyYXkoW051bWJlci5wYXJzZUZsb2F0KHNwbGl0WzBdKV0pKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgMjpcbiAgICAgICAgICBjaGVja0NvbXBvc2l0aW9uTnVtYmVyKENvbXBvc2l0aW9uVHlwZS5WZWMyKTtcbiAgICAgICAgICBpbml0aWFsVmFsdWUgPSBNdXRhYmxlVmVjdG9yMi5mcm9tQ29weUFycmF5KFtOdW1iZXIucGFyc2VGbG9hdChzcGxpdFswXSksIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzFdKV0pO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIDM6XG4gICAgICAgICAgY2hlY2tDb21wb3NpdGlvbk51bWJlcihDb21wb3NpdGlvblR5cGUuVmVjMyk7XG4gICAgICAgICAgaW5pdGlhbFZhbHVlID0gTXV0YWJsZVZlY3RvcjMuZnJvbUNvcHlBcnJheShbXG4gICAgICAgICAgICBOdW1iZXIucGFyc2VGbG9hdChzcGxpdFswXSksXG4gICAgICAgICAgICBOdW1iZXIucGFyc2VGbG9hdChzcGxpdFsxXSksXG4gICAgICAgICAgICBOdW1iZXIucGFyc2VGbG9hdChzcGxpdFsyXSksXG4gICAgICAgICAgXSk7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgNDpcbiAgICAgICAgICBjaGVja0NvbXBvc2l0aW9uTnVtYmVyKENvbXBvc2l0aW9uVHlwZS5WZWM0KTtcbiAgICAgICAgICBpbml0aWFsVmFsdWUgPSBNdXRhYmxlVmVjdG9yNC5mcm9tQ29weUFycmF5KFtcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzBdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzFdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzJdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzNdKSxcbiAgICAgICAgICBdKTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSA5OlxuICAgICAgICAgIGNoZWNrQ29tcG9zaXRpb25OdW1iZXIoQ29tcG9zaXRpb25UeXBlLk1hdDMpO1xuICAgICAgICAgIGluaXRpYWxWYWx1ZSA9IE11dGFibGVNYXRyaXgzMy5mcm9tQ29weTlSb3dNYWpvcihcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzBdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzFdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzJdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzNdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzRdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzVdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzZdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzddKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzhdKVxuICAgICAgICAgICk7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgMTY6XG4gICAgICAgICAgY2hlY2tDb21wb3NpdGlvbk51bWJlcihDb21wb3NpdGlvblR5cGUuTWF0NCk7XG4gICAgICAgICAgaW5pdGlhbFZhbHVlID0gTXV0YWJsZU1hdHJpeDQ0LmZyb21Db3B5MTZSb3dNYWpvcihcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzBdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzFdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzJdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzNdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzRdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzVdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzZdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzddKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzhdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzldKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzEwXSksXG4gICAgICAgICAgICBOdW1iZXIucGFyc2VGbG9hdChzcGxpdFsxMV0pLFxuICAgICAgICAgICAgTnVtYmVyLnBhcnNlRmxvYXQoc3BsaXRbMTJdKSxcbiAgICAgICAgICAgIE51bWJlci5wYXJzZUZsb2F0KHNwbGl0WzEzXSksXG4gICAgICAgICAgICBOdW1iZXIucGFyc2VGbG9hdChzcGxpdFsxNF0pLFxuICAgICAgICAgICAgTnVtYmVyLnBhcnNlRmxvYXQoc3BsaXRbMTVdKVxuICAgICAgICAgICk7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ0ludmFsaWQgZm9ybWF0Jyk7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGNoZWNrQ29tcG9zaXRpb25OdW1iZXIoQ29tcG9zaXRpb25UeXBlLlNjYWxhcik7XG4gICAgICBpZiAoaW5pdGlhbFZhbHVlVGV4dCA9PT0gJ3RydWUnKSB7XG4gICAgICAgIGluaXRpYWxWYWx1ZSA9IG5ldyBNdXRhYmxlU2NhbGFyKG5ldyBGbG9hdDMyQXJyYXkoWzFdKSk7XG4gICAgICB9IGVsc2UgaWYgKGluaXRpYWxWYWx1ZVRleHQgPT09ICdmYWxzZScpIHtcbiAgICAgICAgaW5pdGlhbFZhbHVlID0gbmV3IE11dGFibGVTY2FsYXIobmV3IEZsb2F0MzJBcnJheShbMF0pKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGluaXRpYWxWYWx1ZSA9IG5ldyBNdXRhYmxlU2NhbGFyKG5ldyBGbG9hdDMyQXJyYXkoW051bWJlci5wYXJzZUZsb2F0KGluaXRpYWxWYWx1ZVRleHQpXSkpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBpbml0aWFsVmFsdWU7XG4gIH1cblxuICAvKipcbiAgICogUHJvdmlkZXMgZGVmYXVsdCBpbml0aWFsIHZhbHVlcyBmb3IgZGlmZmVyZW50IGNvbXBvc2l0aW9uIHR5cGVzLlxuICAgKiBDcmVhdGVzIGlkZW50aXR5IG1hdHJpY2VzIGZvciBtYXRyaXggdHlwZXMsIHplcm8gdmVjdG9ycyBmb3IgdmVjdG9yIHR5cGVzLFxuICAgKiBhbmQgYXBwcm9wcmlhdGUgZHVtbXkgdGV4dHVyZXMgZm9yIHRleHR1cmUgdHlwZXMuXG4gICAqXG4gICAqIEBwYXJhbSBzaGFkZXJTZW1hbnRpY3NJbmZvIC0gVGhlIFNoYWRlclNlbWFudGljc0luZm8gb2JqZWN0IHRvIGdldCBkZWZhdWx0IHZhbHVlIGZvclxuICAgKiBAcmV0dXJucyBBIGRlZmF1bHQgaW5pdGlhbCB2YWx1ZSBhcHByb3ByaWF0ZSBmb3IgdGhlIGdpdmVuIGNvbXBvc2l0aW9uIHR5cGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0RGVmYXVsdEluaXRpYWxWYWx1ZShlbmdpbmU6IEVuZ2luZSwgc2hhZGVyU2VtYW50aWNzSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbykge1xuICAgIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlNjYWxhcikge1xuICAgICAgcmV0dXJuIG5ldyBNdXRhYmxlU2NhbGFyKG5ldyBGbG9hdDMyQXJyYXkoWzBdKSk7XG4gICAgfVxuICAgIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzIpIHtcbiAgICAgIHJldHVybiBNdXRhYmxlVmVjdG9yMi56ZXJvKCk7XG4gICAgfVxuICAgIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzMpIHtcbiAgICAgIHJldHVybiBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gICAgfVxuICAgIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzQpIHtcbiAgICAgIHJldHVybiBNdXRhYmxlVmVjdG9yNC56ZXJvKCk7XG4gICAgfVxuICAgIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLk1hdDIpIHtcbiAgICAgIHJldHVybiBNdXRhYmxlTWF0cml4MjIuaWRlbnRpdHkoKTtcbiAgICB9XG4gICAgaWYgKHNoYWRlclNlbWFudGljc0luZm8uY29tcG9zaXRpb25UeXBlID09PSBDb21wb3NpdGlvblR5cGUuTWF0Mykge1xuICAgICAgcmV0dXJuIE11dGFibGVNYXRyaXgzMy5pZGVudGl0eSgpO1xuICAgIH1cbiAgICBpZiAoc2hhZGVyU2VtYW50aWNzSW5mby5jb21wb3NpdGlvblR5cGUgPT09IENvbXBvc2l0aW9uVHlwZS5NYXQ0KSB7XG4gICAgICByZXR1cm4gTXV0YWJsZU1hdHJpeDQ0LmlkZW50aXR5KCk7XG4gICAgfVxuICAgIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCkge1xuICAgICAgcmV0dXJuIFswLCBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teVdoaXRlVGV4dHVyZV07XG4gICAgfVxuICAgIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRFNoYWRvdykge1xuICAgICAgcmV0dXJuIFswLCBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teVdoaXRlVGV4dHVyZV07XG4gICAgfVxuICAgIGlmIChzaGFkZXJTZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlRleHR1cmVDdWJlKSB7XG4gICAgICByZXR1cm4gWzAsIGVuZ2luZS5kdW1teVRleHR1cmVzLmR1bW15QmxhY2tUZXh0dXJlXTtcbiAgICB9XG5cbiAgICBMb2dnZXIuZGVmYXVsdC53YXJuKCdpbml0aWFsIHZhbHVlIGlzIG5vdCBmb3VuZCcpO1xuICAgIHJldHVybjtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgZGVlcCBjb3B5IG9mIGEgU2hhZGVyaXR5T2JqZWN0LlxuICAgKiBQcmVzZXJ2ZXMgdGhlIGNvZGUsIHNoYWRlclN0YWdlLCBhbmQgaXNGcmFnbWVudFNoYWRlciBwcm9wZXJ0aWVzLlxuICAgKlxuICAgKiBAcGFyYW0gb2JqIC0gVGhlIFNoYWRlcml0eU9iamVjdCB0byBjb3B5XG4gICAqIEByZXR1cm5zIEEgbmV3IFNoYWRlcml0eU9iamVjdCB3aXRoIGNvcGllZCBwcm9wZXJ0aWVzXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NvcHlTaGFkZXJpdHlPYmplY3Qob2JqOiBTaGFkZXJpdHlPYmplY3QpIHtcbiAgICBjb25zdCBjb3BpZWRPYmo6IFNoYWRlcml0eU9iamVjdCA9IHtcbiAgICAgIGNvZGU6IG9iai5jb2RlLFxuICAgICAgc2hhZGVyU3RhZ2U6IG9iai5zaGFkZXJTdGFnZSxcbiAgICAgIGlzRnJhZ21lbnRTaGFkZXI6IG9iai5zaGFkZXJTdGFnZSA9PT0gJ2ZyYWdtZW50JyxcbiAgICB9O1xuXG4gICAgcmV0dXJuIGNvcGllZE9iajtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLE9BQU8scUJBQW9FO0FBQzNFLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMscUJBQTZDO0FBQ3RELFNBQVMsdUJBQWlEO0FBRTFELFNBQVMsa0JBQWtCO0FBRzNCLFNBQVMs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QyxHQUFHLE9BQU8sY0FBYyxpQkFBaUI7QUFBQSxJQUNuRDtBQUNBLFFBQUksb0JBQW9CLG9CQUFvQixnQkFBZ0IsaUJBQWlCO0FBQzNFLGFBQU8sQ0FBQyxHQUFHLE9BQU8sY0FBYyxpQkFBaUI7QUFBQSxJQUNuRDtBQUNBLFFBQUksb0JBQW9CLG9CQUFvQixnQkFBZ0IsYUFBYTtBQUN2RSxhQUFPLENBQUMsR0FBRyxPQUFPLGNBQWMsaUJBQWlCO0FBQUEsSUFDbkQ7QUFFQSxXQUFPLFFBQVEsS0FBSyw0QkFBNEI7QUFDaEQ7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLE9BQWVMLEdBQXNCLEtBQXNCO0FBQ3pELFVBQU0sWUFBNkI7QUFBQSxNQUNqQyxNQUFNLElBQUk7QUFBQSxNQUNWLGFBQWEsSUFBSTtBQUFBLE1BQ2pCLGtCQUFrQixJQUFJLGdCQUFnQjtBQUFBLElBQ3hDO0FBRUEsV0FBTztBQUFBLEVBQ1Q7QUFDRjsiLAogICJuYW1lcyI6IFsiX19jb3B5U2hhZGVyaXR5T2JqZWN0IiwgIl9fY3JlYXRlU2hhZGVyU2VtYW50aWNzSW5mbyIsICJfX2NyZWF0ZVNoYWRlclNlbWFudGljSW5mb0ZvclRleHR1cmUiLCAic2FtcGxlciIsICJfX2dldEluaXRpYWxWYWx1ZUZyb21UZXh0Rm9yVGV4dHVyZSIsICJfX2dldERlZmF1bHRJbml0aWFsVmFsdWUiLCAiX19zZXRSaG9kb25pdGVPcmlnaW5hbFBhcmFtZXRlcnNUbyIsICJfX2dldEluaXRpYWxWYWx1ZUZyb21UZXh0Il0KfQo=
