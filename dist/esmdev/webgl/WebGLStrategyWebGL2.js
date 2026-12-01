// src/webgl/WebGLStrategyWebGL2.ts
import { AnimationComponent } from "../foundation/components/Animation/AnimationComponent.js";
import { BlendShapeComponent } from "../foundation/components/BlendShape/BlendShapeComponent.js";
import { CameraComponent } from "../foundation/components/Camera/CameraComponent.js";
import { _getCameraControllerUpdateCount } from "../foundation/components/CameraController/CameraControllerUpdateCount.js";
import { LightComponent } from "../foundation/components/Light/LightComponent.js";
import { MeshComponent } from "../foundation/components/Mesh/MeshComponent.js";
import { MeshRendererComponent } from "../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { SceneGraphComponent } from "../foundation/components/SceneGraph/SceneGraphComponent.js";
import { TransformComponent } from "../foundation/components/Transform/TransformComponent.js";
import { WellKnownComponentTIDs } from "../foundation/components/WellKnownComponentTIDs.js";
import { Component } from "../foundation/core/Component.js";
import { BufferUse } from "../foundation/definitions/BufferUse.js";
import { ComponentType } from "../foundation/definitions/ComponentType.js";
import { CompositionType } from "../foundation/definitions/CompositionType.js";
import { PixelFormat } from "../foundation/definitions/PixelFormat.js";
import { ShaderType } from "../foundation/definitions/ShaderType.js";
import { TextureFormat } from "../foundation/definitions/TextureFormat.js";
import { VertexAttribute } from "../foundation/definitions/VertexAttribute.js";
import { Primitive } from "../foundation/geometry/Primitive.js";
import { Logger } from "../foundation/misc/Logger.js";
import { CGAPIResourceRepository } from "../foundation/renderer/CGAPIResourceRepository.js";
import { subtractByteRanges } from "../foundation/renderer/lightCluster/LightClusterLayout.js";
import { isSkipDrawing } from "../foundation/renderer/RenderingCommonMethods.js";
import {
  getMultiDrawStateKeyId,
  getPrimitiveMeshRendererFingerPrintId,
  planMultiDrawRunsInto
} from "./MultiDraw.js";
import WebGLStrategyCommonMethod, { setupShaderProgram } from "./WebGLStrategyCommonMethod.js";
var WebGLStrategyWebGL2 = class _WebGLStrategyWebGL2 {
  /**
   * Private constructor to enforce singleton pattern.
   * Immediately initializes __currentComponentSIDs from the engine's GlobalDataRepository
   * to avoid null reference errors during rendering.
   */
  constructor(engine) {
    this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.TE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.QE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.RE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.WE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.nF = -1;
    this.QF = -1;
    /**
     * 1 when every mesh drawn in the current pass shows all of its instances, which lets the
     * vertex shader skip the remap texture fetch and read the SID texel directly.
     */
    this.UE = 1;
    /** Reused numeric run plan of the current bucket (no per-frame allocation). */
    this.RF = {
      starts: new Int32Array(0),
      counts: new Int32Array(0),
      keys: new Int32Array(0),
      count: 0
    };
    /** Layout of the instance SID / remap regions inside the data texture. */
    this.XE = 0;
    this.dF = 0;
    this.eF = 0;
    this.YE = 0;
    this.ZE = 0;
    this.fF = 0;
    this._totalSizeOfGPUShaderDataStorageExceptMorphData = 0;
    /**
     * Total byte length of the GPUVertexData (morph target) buffers that the current data texture
     * contains. They are appended after the instance data, so the texture has to be recreated when
     * a mesh setup adds new ones.
     */
    this.gF = 0;
    this.iF = true;
    this.rF = -1;
    this.sF = -1;
    this.tF = -1;
    this.uF = -1;
    this.Mc = -1;
    this.vF = -1;
    this.wF = -1;
    this.Lc = -1;
    this.xF = -1;
    this.DB = -1;
    this.Nc = -1;
    this.yF = -1;
    this.jF = -1;
    this.zF = -1;
    this.AF = -1;
    this.c = engine;
    this.SE = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
  }
  /**
   * method definitions for component data access for data texture-based rendering.
   * Provides GLSL functions for accessing component data through data textures.
   * @param shaderType - The shader type (VertexShader or PixelShader)
   * @returns GLSL shader code string for the component data access method definitions
   */
  static BF(engine, shaderType) {
    let str = "";
    const memberInfo = Component.getMemberInfo(engine);
    memberInfo.forEach((mapMemberNameMemberInfo, componentClass) => {
      mapMemberNameMemberInfo.forEach((memberInfo2, memberName) => {
        var _a;
        if (memberInfo2.shaderType !== shaderType && memberInfo2.shaderType !== ShaderType.VertexAndPixelShader) {
          return;
        }
        const componentCountPerBufferView = (_a = Component.getComponentCountPerBufferView(engine).get(componentClass)) != null ? _a : 1;
        if (CompositionType.isArray(memberInfo2.compositionType)) {
          processForArrayType(memberInfo2, componentClass, memberName, componentCountPerBufferView);
        } else {
          processForNonArrayType(memberInfo2, componentClass, memberName, componentCountPerBufferView);
        }
      });
    });
    return str;
    function processForArrayType(memberInfo2, componentClass, memberName, componentCountPerBufferView) {
      var _a, _b;
      let typeStr = "";
      let fetchTypeStr = "";
      switch (memberInfo2.compositionType) {
        case CompositionType.Vec4Array:
          typeStr = "vec4";
          fetchTypeStr = "fetchVec4";
          break;
        case CompositionType.Mat4Array:
          typeStr = "mat4";
          fetchTypeStr = "fetchMat4";
          break;
        case CompositionType.Mat4x3Array:
          typeStr = "mat4x3";
          fetchTypeStr = "fetchMat4x3";
          break;
        default:
          throw new Error(`Unsupported composition type: ${memberInfo2.compositionType.str}`);
      }
      const vec4SizeOfProperty = memberInfo2.compositionType.getVec4SizeOfProperty();
      if (memberInfo2.isVariableLength === true) {
        const radix = Component._variableLengthLocationRadix;
        str += `
  ${typeStr} get_${memberName}(uint instanceId, uint idxOfArray) {
    vec4 location = get_${Component._getVariableLengthLocationMemberName(memberName)}(instanceId);
    int index = int(location.x) * ${radix} + int(location.y) + ${vec4SizeOfProperty} * int(idxOfArray);
    ${typeStr} value = ${fetchTypeStr}(index);
    return value;
  }
`;
        return;
      }
      const locationOffsets_vec4_idx = Component.getLocationOffsetOfMemberOfComponent(
        engine,
        componentClass,
        memberName
      );
      const arrayLengthMap = (_a = Component.getArrayLengthOfMember(engine).get(componentClass)) != null ? _a : /* @__PURE__ */ new Map();
      const arrayLength = (_b = arrayLengthMap.get(memberName)) != null ? _b : 0;
      const arrayLengthStr = `int arrayLength = ${arrayLength};`;
      const indicesName = `rnIndices_${memberName}`;
      const indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] + int(instanceIdInBufferView) * ${vec4SizeOfProperty} * arrayLength + ${vec4SizeOfProperty} * int(idxOfArray);`;
      let conversionStr = "";
      if (memberInfo2.convertToBool) {
        conversionStr = "return (value > 0.5) ? true : false;";
      }
      str += `
  const int ${indicesName}[${locationOffsets_vec4_idx.length}] = int[${locationOffsets_vec4_idx.length}](${locationOffsets_vec4_idx.join(", ")});
  ${memberInfo2.convertToBool ? "bool" : typeStr} get_${memberName}(uint instanceId, uint idxOfArray) {
    uint instanceIdOfBufferViews = instanceId / ${componentCountPerBufferView}u;
    uint instanceIdInBufferView = instanceId % ${componentCountPerBufferView}u;
    ${arrayLengthStr}
    ${indexStr}
    ${typeStr} value = ${fetchTypeStr}(index);
    ${memberInfo2.convertToBool ? conversionStr : "return value;"}
  }
`;
    }
    function processForNonArrayType(memberInfo2, componentClass, memberName, componentCountPerBufferView) {
      let typeStr = "";
      let fetchTypeStr = "";
      switch (memberInfo2.compositionType) {
        case CompositionType.Mat4:
          typeStr = "mat4";
          fetchTypeStr = "fetchMat4";
          break;
        case CompositionType.Mat3:
          typeStr = "mat3";
          fetchTypeStr = "fetchMat3No16BytesAligned";
          break;
        case CompositionType.Vec4:
          typeStr = "vec4";
          fetchTypeStr = "fetchVec4";
          break;
        case CompositionType.Vec3:
          typeStr = "vec3";
          fetchTypeStr = "fetchVec3No16BytesAligned";
          break;
        case CompositionType.Scalar:
          typeStr = "float";
          fetchTypeStr = "fetchScalarNo16BytesAligned";
          break;
        default:
          throw new Error(`Unsupported composition type: ${memberInfo2.compositionType.str}`);
      }
      const locationOffsets_vec4_idx = Component.getLocationOffsetOfMemberOfComponent(
        engine,
        componentClass,
        memberName
      );
      const indicesName = `rnIndices_${memberName}`;
      let indexStr = "";
      switch (memberInfo2.compositionType) {
        case CompositionType.Mat4:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] + 4 * int(instanceIdInBufferView);`;
          break;
        case CompositionType.Mat3:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] * 4 + 9 * int(instanceIdInBufferView);`;
          break;
        case CompositionType.Vec4:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] + 1 * int(instanceIdInBufferView);`;
          break;
        case CompositionType.Vec3:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] * 4 + 3 * int(instanceIdInBufferView);`;
          break;
        case CompositionType.Scalar:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] * 4 + 1 * int(instanceIdInBufferView);`;
          break;
        default:
          throw new Error(`Unsupported composition type: ${memberInfo2.compositionType.str}`);
      }
      let conversionStr = "";
      if (memberInfo2.convertToBool) {
        conversionStr = "return (value > 0.5) ? true : false;";
      }
      str += `
  const int ${indicesName}[${locationOffsets_vec4_idx.length}] = int[${locationOffsets_vec4_idx.length}](${locationOffsets_vec4_idx.join(", ")});
  ${memberInfo2.convertToBool ? "bool" : typeStr} get_${memberName}(uint instanceId) {
    uint instanceIdOfBufferViews = instanceId / ${componentCountPerBufferView}u;
    uint instanceIdInBufferView = instanceId % ${componentCountPerBufferView}u;
    ${indexStr}
    ${typeStr} value = ${fetchTypeStr}(index);
    ${memberInfo2.convertToBool ? conversionStr : "return value;"}
  }
`;
    }
  }
  static SF(engine) {
    const morphUniformDataTargetNumbers = Primitive.getMorphUniformDataTargetNumbers();
    const morphUniformDataTargetNumbersStr = `
    const int rnMorphUniformDataTargetNumbers[${morphUniformDataTargetNumbers.length}] = int[${morphUniformDataTargetNumbers.length}](${morphUniformDataTargetNumbers.join(", ")});
    `;
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    const morphUniformDataOffsetsStr = `
    const int rnMorphUniformDataOffsets[${morphUniformDataOffsets.length}] = int[${morphUniformDataOffsets.length}](${morphUniformDataOffsets.join(", ")});
    `;
    const blendShapeUniformDataOffsets = BlendShapeComponent.getOffsetsInUniform(engine);
    const blendShapeUniformDataOffsetsStr = `
    const int rnBlendShapeUniformDataOffsets[${blendShapeUniformDataOffsets.length}] = int[${blendShapeUniformDataOffsets.length}](${blendShapeUniformDataOffsets.join(", ")});
    `;
    const previousMorphedPositionStr = engine._isPreviousMorphWeightsEnabled ? `
      vec3 get_previousMorphedPosition(uint vertexId, vec3 basePosition, uint blendShapeComponentSID) {
        int currentPrimitiveIdx = u_currentPrimitiveIdx;
        int offsetInUniform = rnMorphUniformDataOffsets[currentPrimitiveIdx];
        int offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID] + ${BlendShapeComponent._getPreviousMorphWeightsOffset(engine)};
        vec3 position = basePosition;
        int scalar_idx = 3 * int(vertexId);
        for (int i=0; i<rnMorphUniformDataTargetNumbers[currentPrimitiveIdx]; i++) {
          int idx = offsetInUniform + i;
          ivec4 offsets = uniformMorphOffsets.data[ idx / 4];
          int offsetPosition = offsets[idx % 4];
          int basePosIn4bytes = offsetPosition * 4 + scalar_idx;
          vec3 addPos = fetchVec3No16BytesAligned(basePosIn4bytes);
          int idx2 = offsetInUniform2 + i;
          vec4 morphWeights = uniformMorphWeights.data[ idx2 / 4];
          position += addPos * morphWeights[idx2 % 4];
        }
        return position;
      }` : "";
    const morphingStr = `
    #ifdef RN_IS_VERTEX_SHADER
      #ifdef RN_IS_MORPHING
      ${morphUniformDataTargetNumbersStr}
      ${morphUniformDataOffsetsStr}
      ${blendShapeUniformDataOffsetsStr}
      vec3 get_position(uint vertexId, vec3 basePosition, uint blendShapeComponentSID) {
        int currentPrimitiveIdx = u_currentPrimitiveIdx;
        int offsetInUniform = rnMorphUniformDataOffsets[currentPrimitiveIdx];
        int offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID];
        vec3 position = basePosition;
        int scalar_idx = 3 * int(vertexId);
        for (int i=0; i<rnMorphUniformDataTargetNumbers[currentPrimitiveIdx]; i++) {
          int idx = offsetInUniform + i;
          ivec4 offsets = uniformMorphOffsets.data[ idx / 4];
          int offsetPosition = offsets[idx % 4];

          int basePosIn4bytes = offsetPosition * 4 + scalar_idx;
          vec3 addPos = fetchVec3No16BytesAligned(basePosIn4bytes);

          int idx2 = offsetInUniform2 + i;
          vec4 morphWeights = uniformMorphWeights.data[ idx2 / 4];
          float morphWeight = morphWeights[idx2 % 4];

          position += addPos * morphWeight;
        }

        return position;
      }
      ${previousMorphedPositionStr}
      #endif
    #endif
    `;
    return morphingStr;
  }
  /**
   * Sets up a shader program for the specified material and primitive.
   * This method creates and configures the complete shader program including
   * uniform locations and data texture-specific shader definitions.
   *
   * @param material - The material that requires shader setup
   * @param primitive - The primitive geometry that will use this shader
   * @returns The resource handle of the created or retrieved shader program
   *
   * @remarks
   * This method handles:
   * - Creating the WebGL shader program with data texture method definitions
   * - Setting up basic uniform locations for the material
   * - Configuring material node uniform locations
   * - Setting up additional uniform locations for point sprites
   * - Configuring data texture-specific uniform locations
   */
  setupShaderForMaterial(material, primitive) {
    const webglResourceRepository = this.c.webglResourceRepository;
    const _glw = webglResourceRepository.currentWebGLContextWrapper;
    const [programUid, newOne] = material._createProgramWebGL(
      this.c,
      _WebGLStrategyWebGL2.BF(this.c, ShaderType.VertexShader),
      _WebGLStrategyWebGL2.BF(this.c, ShaderType.PixelShader),
      _WebGLStrategyWebGL2.TF,
      _WebGLStrategyWebGL2.UF,
      _WebGLStrategyWebGL2.SF(this.c),
      primitive
    );
    if (newOne) {
      material._setupBasicUniformsLocations(primitive);
      material._setUniformLocationsOfMaterialNodes(primitive);
      material._setupAdditionalUniformLocations(
        WebGLStrategyCommonMethod.getPointSpriteShaderSemanticsInfoArray(),
        primitive
      );
      this.c.globalDataRepository._setUniformLocationsForWebGL2ModeOnly(material.getShaderProgramUid(primitive));
      webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeights(
        programUid,
        this.QE,
        this.RE
      );
    }
    return programUid;
  }
  /**
   * Re-establishes a shader program for a material using updated shader sources.
   * This method is typically called by debugging tools like Spector.js when
   * shader sources are modified at runtime for inspection or debugging.
   *
   * @param material - The material whose shader needs to be re-setup
   * @param primitive - The primitive geometry associated with the shader
   * @param updatedShaderSources - The modified shader source code
   * @param onError - Callback function to handle compilation or linking errors
   * @returns The resource handle of the updated shader program, or InvalidCGAPIResourceUid on failure
   *
   * @remarks
   * This method performs the same setup as setupShaderForMaterial but uses
   * externally provided shader sources instead of generating them. It's primarily
   * used for debugging workflows where shaders are modified at runtime.
   */
  _reSetupShaderForMaterialBySpector(material, primitive, updatedShaderSources, onError) {
    const [programUid, newOne] = material._createProgramByUpdatedSources(updatedShaderSources, primitive, onError);
    if (programUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      return programUid;
    }
    if (newOne) {
      material._setupBasicUniformsLocations(primitive);
      material._setUniformLocationsOfMaterialNodes(primitive);
      material._setupAdditionalUniformLocations(
        WebGLStrategyCommonMethod.getPointSpriteShaderSemanticsInfoArray(),
        primitive
      );
    }
    this.c.globalDataRepository._setUniformLocationsForWebGL2ModeOnly(material.getShaderProgramUid(primitive));
    return programUid;
  }
  /**
   * Generates GLSL shader code for accessing global properties.
   * This method creates shader functions that can fetch data from either data textures
   * or uniform variables, depending on the property type and rendering configuration.
   *
   * @param info - Detailed information about the shader semantic property
   * @returns GLSL shader code string for the property accessor function
   *
   * @remarks
   * This method handles different data types including:
   * - Scalars, vectors, and matrices of various sizes
   * - Array types with proper indexing
   * - Texture samplers
   * - Properties that require explicit uniform variables
   * The generated code optimizes data access based on the property layout in data textures.
   */
  static TF(engine, info) {
    var _a, _b;
    const returnType = info.compositionType.getGlslStr(info.componentType);
    let indexStr;
    const isTexture = CompositionType.isTexture(info.compositionType);
    const methodName = info.semantic.replace(".", "_");
    let varDef = "";
    const varType = info.compositionType.getGlslStr(info.componentType);
    let varIndexStr = "";
    if (info.arrayLength) {
      varIndexStr = `[${info.arrayLength}]`;
    }
    if (info.needUniformInDataTextureMode || isTexture) {
      varDef = `  uniform ${varType} u_${methodName}${varIndexStr};
`;
    }
    const vec4SizeOfProperty = info.compositionType.getVec4SizeOfProperty();
    const scalarSizeOfProperty = info.compositionType.getNumberOfComponents();
    const offsetOfProperty = _WebGLStrategyWebGL2.getOffsetOfPropertyOfGlobalDataRepository(
      engine,
      info.semantic
    );
    if (offsetOfProperty === -1) {
      Logger.default.error("Could not get the location offset of the property.");
    }
    let instanceSize = vec4SizeOfProperty;
    indexStr = `int vec4_idx = ${offsetOfProperty} + ${instanceSize} * instanceId;
`;
    if (CompositionType.isArray(info.compositionType)) {
      instanceSize = vec4SizeOfProperty * ((_a = info.arrayLength) != null ? _a : 1);
      const paddedAsVec4 = Math.ceil(scalarSizeOfProperty / 4) * 4;
      const instanceSizeInScalar = paddedAsVec4 * ((_b = info.arrayLength) != null ? _b : 1);
      indexStr = `int vec4_idx = ${offsetOfProperty} + ${instanceSize} * instanceId + ${vec4SizeOfProperty} * int(idxOfArray);
`;
      indexStr += `int scalar_idx = ${// IndexOf4Bytes
      offsetOfProperty * 4} + ${instanceSizeInScalar} * instanceId + ${scalarSizeOfProperty} * int(idxOfArray);
`;
    }
    let intStr = "";
    if (info.componentType === ComponentType.Int && info.compositionType !== CompositionType.Scalar) {
      intStr = "i";
    }
    let firstPartOfInnerFunc = "";
    if (!isTexture && !info.needUniformInDataTextureMode) {
      firstPartOfInnerFunc += `
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  int instanceId = int(_instanceId);
  ${indexStr}
  `;
      let str = `${varDef}
${firstPartOfInnerFunc}`;
      switch (info.compositionType) {
        case CompositionType.Vec4:
        case CompositionType.Vec4Array:
          str += "        highp vec4 val = fetchElement(vec4_idx);\n";
          break;
        case CompositionType.Vec3:
          str += "        vec4 col0 = fetchElement(vec4_idx);\n";
          str += `        highp ${intStr}vec3 val = ${intStr}vec3(col0.xyz);`;
          break;
        case CompositionType.Vec3Array:
          str += "        vec3 val = fetchVec3No16BytesAligned(scalar_idx);\n";
          break;
        case CompositionType.Vec2:
          str += "        highp vec4 col0 = fetchElement(vec4_idx);\n";
          str += `        highp ${intStr}vec2 val = ${intStr}vec2(col0.xy);`;
          break;
        case CompositionType.Vec2Array:
          str += "        highp vec2 val = fetchVec2No16BytesAligned(scalar_idx);\n";
          break;
        case CompositionType.Scalar:
          str += "        vec4 col0 = fetchElement(vec4_idx);\n";
          if (info.componentType === ComponentType.Int) {
            str += "        int val = int(col0.x);";
          } else if (info.componentType === ComponentType.Bool) {
            str += "        bool val = bool(col0.x);";
          } else {
            str += "       float val = col0.x;";
          }
          break;
        case CompositionType.ScalarArray:
          str += "        float col0 = fetchScalarNo16BytesAligned(scalar_idx);\n";
          if (info.componentType === ComponentType.Int) {
            str += "        int val = int(col0);";
          } else if (info.componentType === ComponentType.Bool) {
            str += "        bool val = bool(col0);";
          } else {
            str += "       float val = col0;";
          }
          break;
        case CompositionType.Mat4:
          str += "        mat4 val = fetchMat4(vec4_idx);\n";
          break;
        case CompositionType.Mat4Array:
          str += "        mat4 val = fetchMat4(vec4_idx);\n";
          break;
        case CompositionType.Mat3:
          str += "        mat3 val = fetchMat3(vec4_idx);\n";
          break;
        case CompositionType.Mat3Array:
          str += "        mat3 val = fetchMat3No16BytesAligned(scalar_idx);\n";
          break;
        case CompositionType.Mat2:
          str += "        mat2 val = fetchMat2(vec4_idx);\n";
          break;
        case CompositionType.Mat2Array:
          str += "        mat2 val = fetchMat2No16BytesAligned(scalar_idx);\n";
          break;
        case CompositionType.Mat4x3Array:
          str += "        mat4x3 val = fetchMat4x3(vec4_idx);\n";
          break;
        default:
          str += "";
      }
      str += `
  return val;
}
`;
      return str;
    }
    if (!isTexture && info.needUniformInDataTextureMode) {
      let varIndexStr2 = "";
      if (info.arrayLength) {
        varIndexStr2 = "[idxOfArray]";
      }
      const str = `${varDef}
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  return u_${methodName}${varIndexStr2};
}
`;
      return str;
    }
    return varDef;
  }
  /**
   * Generates GLSL shader code for accessing material properties.
   * This method creates shader functions that can fetch data from either data textures
   * or uniform variables, depending on the property type and rendering configuration.
   *
   * @param info - Detailed information about the shader semantic property
   * @returns GLSL shader code string for the property accessor function
   *
   * @remarks
   * This method handles different data types including:
   * - Scalars, vectors, and matrices of various sizes
   * - Array types with proper indexing
   * - Texture samplers
   * - Properties that require explicit uniform variables
   * The generated code optimizes data access based on the property layout in data textures.
   */
  static UF(engine, materialTypeName, info) {
    var _a, _b;
    const returnType = info.compositionType.getGlslStr(info.componentType);
    let indexStr;
    const isTexture = CompositionType.isTexture(info.compositionType);
    const methodName = info.semantic.replace(".", "_");
    let varDef = "";
    const varType = info.compositionType.getGlslStr(info.componentType);
    let varIndexStr = "";
    if (info.arrayLength) {
      varIndexStr = `[${info.arrayLength}]`;
    }
    if (info.needUniformInDataTextureMode || isTexture) {
      varDef = `  uniform ${varType} u_${methodName}${varIndexStr};
`;
    }
    const vec4SizeOfProperty = info.compositionType.getVec4SizeOfProperty();
    const scalarSizeOfProperty = info.compositionType.getNumberOfComponents();
    const offsetOfProperty = _WebGLStrategyWebGL2.getOffsetOfPropertyOfMaterial(
      engine,
      info.semantic,
      materialTypeName
    );
    const materialCountPerBufferView = engine.materialRepository._getMaterialCountPerBufferView(materialTypeName);
    const offsetsName = `rnOffsets_${methodName}`;
    const offsetStr = `const int ${offsetsName}[${offsetOfProperty.length}] = int[${offsetOfProperty.length}](${offsetOfProperty.join(", ")});`;
    let instanceSize = vec4SizeOfProperty;
    indexStr = `int vec4_idx = ${offsetsName}[instanceIdOfBufferViews] + ${instanceSize} * int(instanceIdInBufferView);
`;
    if (CompositionType.isArray(info.compositionType)) {
      instanceSize = vec4SizeOfProperty * ((_a = info.arrayLength) != null ? _a : 1);
      const paddedAsVec4 = Math.ceil(scalarSizeOfProperty / 4) * 4;
      const instanceSizeInScalar = paddedAsVec4 * ((_b = info.arrayLength) != null ? _b : 1);
      indexStr = `int vec4_idx = ${offsetsName}[instanceIdOfBufferViews] + ${instanceSize} * int(instanceIdInBufferView) + ${vec4SizeOfProperty} * int(idxOfArray);
`;
      indexStr += `int scalar_idx = ${offsetsName}[instanceIdOfBufferViews] * 4 + ${instanceSizeInScalar} * int(instanceIdInBufferView) + ${scalarSizeOfProperty} * int(idxOfArray);
`;
    }
    let intStr = "";
    if (info.componentType === ComponentType.Int && info.compositionType !== CompositionType.Scalar) {
      intStr = "i";
    }
    let firstPartOfInnerFunc = "";
    if (!isTexture && !info.needUniformInDataTextureMode) {
      firstPartOfInnerFunc += `
${offsetStr}
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  uint instanceId = _instanceId;
  uint instanceIdOfBufferViews = instanceId / ${materialCountPerBufferView}u;
  uint instanceIdInBufferView = instanceId % ${materialCountPerBufferView}u;
  ${indexStr}
  `;
      let str = `${varDef}
${firstPartOfInnerFunc}`;
      switch (info.compositionType) {
        case CompositionType.Vec4:
        case CompositionType.Vec4Array:
          str += "        highp vec4 val = fetchElement(vec4_idx);\n";
          break;
        case CompositionType.Vec3:
          str += "        vec4 col0 = fetchElement(vec4_idx);\n";
          str += `        highp ${intStr}vec3 val = ${intStr}vec3(col0.xyz);`;
          break;
        case CompositionType.Vec3Array:
          str += "        vec3 val = fetchVec3No16BytesAligned(scalar_idx);\n";
          break;
        case CompositionType.Vec2:
          str += "        highp vec4 col0 = fetchElement(vec4_idx);\n";
          str += `        highp ${intStr}vec2 val = ${intStr}vec2(col0.xy);`;
          break;
        case CompositionType.Vec2Array:
          str += "        highp vec2 val = fetchVec2No16BytesAligned(scalar_idx);\n";
          break;
        case CompositionType.Scalar:
          str += "        vec4 col0 = fetchElement(vec4_idx);\n";
          if (info.componentType === ComponentType.Int) {
            str += "        int val = int(col0.x);";
          } else if (info.componentType === ComponentType.Bool) {
            str += "        bool val = bool(col0.x);";
          } else {
            str += "       float val = col0.x;";
          }
          break;
        case CompositionType.ScalarArray:
          str += "        float col0 = fetchScalarNo16BytesAligned(scalar_idx);\n";
          if (info.componentType === ComponentType.Int) {
            str += "        int val = int(col0);";
          } else if (info.componentType === ComponentType.Bool) {
            str += "        bool val = bool(col0);";
          } else {
            str += "       float val = col0;";
          }
          break;
        case CompositionType.Mat4:
          str += "        mat4 val = fetchMat4(vec4_idx);\n";
          break;
        case CompositionType.Mat4Array:
          str += "        mat4 val = fetchMat4(vec4_idx);\n";
          break;
        case CompositionType.Mat3:
          str += "        mat3 val = fetchMat3(vec4_idx);\n";
          break;
        case CompositionType.Mat3Array:
          str += "        mat3 val = fetchMat3No16BytesAligned(scalar_idx);\n";
          break;
        case CompositionType.Mat2:
          str += "        mat2 val = fetchMat2(vec4_idx);\n";
          break;
        case CompositionType.Mat2Array:
          str += "        mat2 val = fetchMat2No16BytesAligned(scalar_idx);\n";
          break;
        case CompositionType.Mat4x3Array:
          str += "        mat4x3 val = fetchMat4x3(vec4_idx);\n";
          break;
        default:
          str += "";
      }
      str += `
  return val;
}
`;
      return str;
    }
    if (!isTexture && info.needUniformInDataTextureMode) {
      let varIndexStr2 = "";
      if (info.arrayLength) {
        varIndexStr2 = "[idxOfArray]";
      }
      const str = `${varDef}
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  return u_${methodName}${varIndexStr2};
}
`;
      return str;
    }
    return varDef;
  }
  /**
   * Retrieves the offset position of a property within the shader data layout.
   * This method calculates where a specific property is located in either the
   * global data repository or material-specific data storage.
   *
   * @param isGlobalData - Whether to look in global data or material-specific data
   * @param propertyName - The semantic name of the property to locate
   * @param materialTypeName - The name of the material type (used for material-specific properties)
   * @returns The offset position of the property in the data layout, or -1 if not found
   *
   * @remarks
   * This method is essential for generating correct shader code that can access
   * properties from the data texture at the right memory locations.
   */
  static getOffsetOfPropertyOfMaterial(engine, propertyName, materialTypeName) {
    const dataBeginPos = engine.materialRepository.getLocationOffsetOfMemberOfMaterial(
      engine,
      materialTypeName,
      propertyName
    );
    return dataBeginPos;
  }
  /**
   * Retrieves the offset position of a property within the global data repository.
   * This method calculates where a specific property is located in the global data repository.
   *
   * @param propertyName - The semantic name of the property to locate
   * @returns The offset position of the property in the global data repository, or -1 if not found
   *
   * @remarks
   * This method is essential for generating correct shader code that can access
   * properties from the data texture at the right memory locations.
   */
  static getOffsetOfPropertyOfGlobalDataRepository(engine, propertyName) {
    const globalDataRepository = engine.globalDataRepository;
    const dataBeginPos = globalDataRepository.getLocationOffsetOfProperty(propertyName);
    return dataBeginPos;
  }
  /**
   * Loads and prepares a mesh component for rendering with the data texture strategy.
   * This method validates the mesh, updates current component SIDs, and ensures
   * the mesh's VBO and VAO are properly set up.
   *
   * @param meshComponent - The mesh component to load and prepare for rendering
   * @returns true if the mesh was successfully loaded, false if there was an error
   *
   * @remarks
   * This method performs several important tasks:
   * - Validates that the mesh component has a valid mesh
   * - Updates the current component SIDs for data texture access
   * - Triggers VBO/VAO setup if the mesh hasn't been set up yet
   * - Recreates the data texture only when the setup added morph target data
   */
  $load(meshComponent) {
    const mesh = meshComponent.mesh;
    if (mesh == null) {
      MeshComponent.alertNoMeshSet(meshComponent);
      return false;
    }
    this.SE = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
    if (!mesh.isSetUpDone()) {
      mesh._updateVBOAndVAO();
      this.VF();
    }
    return true;
  }
  /**
   * Recreates the data texture when the mesh setup added morph target data.
   *
   * @remarks
   * The GPUVertexData (morph target) buffers are laid out after the instance data in the data
   * texture, so new buffers change the texture layout and the texture has to be recreated. Any
   * other mesh setup only adds instance data within the already allocated layers, which the
   * row-range update of `__createAndUpdateDataTextureInner` uploads without a full recreation.
   */
  VF() {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      return;
    }
    const morphBuffers = this.c.memoryManager.getBuffers(BufferUse.GPUVertexData);
    let morphDataByteLength = 0;
    for (const buffer of morphBuffers) {
      morphDataByteLength += buffer.byteLength;
    }
    if (morphDataByteLength !== this.gF) {
      this.deleteDataTexture();
    }
  }
  CF() {
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    for (let i = 0; i < Primitive.getPrimitiveCountHasMorph(); i++) {
      const primitive = Primitive.getPrimitiveHasMorph(i);
      if (primitive != null) {
        for (let j = 0; j < primitive.targets.length; j++) {
          const target = primitive.targets[j];
          const accessor = target.get(VertexAttribute.Position.XYZ);
          const byteOffsetOfExistingBuffer = this.c.memoryManager.getByteOffsetOfExistingBuffers(
            BufferUse.GPUVertexData,
            accessor.bufferView.buffer.indexOfTheBufferUsage
          );
          this.hF[morphUniformDataOffsets[i] + j] = (this.c.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData + byteOffsetOfExistingBuffer + accessor.byteOffsetInBuffer) / 4 / 4;
        }
      } else {
        break;
      }
    }
    const elementNumToCopy = morphUniformDataOffsets[morphUniformDataOffsets.length - 1];
    this.c.webglResourceRepository.updateUniformBuffer(
      this.QE,
      this.hF,
      0,
      elementNumToCopy
    );
  }
  common_$load() {
    this.WF();
  }
  WF() {
    let needsRebindMorphUniformBuffers = false;
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    const morphOffsetsUniformDataSize = Math.max(
      Math.ceil(morphUniformDataOffsets[morphUniformDataOffsets.length - 1] / 4) * 4 * 4,
      4
    );
    if (morphOffsetsUniformDataSize !== this.jF) {
      if (this.QE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.c.webglResourceRepository.deleteUniformBuffer(this.QE);
        this.QE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
      this.jF = morphOffsetsUniformDataSize;
      if (this.QE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayOffsets = new Uint32Array(morphOffsetsUniformDataSize);
        this.hF = inputArrayOffsets;
        this.QE = this.c.webglResourceRepository.createUniformBufferWithBufferView(inputArrayOffsets);
        this.CF();
      }
      this.jF = morphOffsetsUniformDataSize;
      needsRebindMorphUniformBuffers = true;
    }
    const blendShapeWeightsUniformDataSize = BlendShapeComponent._getMorphWeightsUniformBufferFloatCount(this.c);
    if (blendShapeWeightsUniformDataSize !== this.zF) {
      if (this.RE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.c.webglResourceRepository.deleteUniformBuffer(this.RE);
        this.RE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
      if (this.RE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayWeights = new Float32Array(blendShapeWeightsUniformDataSize);
        this.VE = inputArrayWeights;
        this.RE = this.c.webglResourceRepository.createUniformBufferWithBufferView(inputArrayWeights);
        this.DF(true);
      }
      this.zF = blendShapeWeightsUniformDataSize;
      needsRebindMorphUniformBuffers = true;
    }
    if (needsRebindMorphUniformBuffers) {
      this.XF();
    }
  }
  XF() {
    if (this.QE !== CGAPIResourceRepository.InvalidCGAPIResourceUid && this.RE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      this.c.webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(
        this.QE,
        this.RE
      );
    }
  }
  YF() {
    const morphMaxIndex = Primitive.getPrimitiveCountHasMorph();
    if (morphMaxIndex !== this.sF || this.c.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData !== this.wF) {
      this.CF();
      this.wF = this.c.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData;
      this.sF = morphMaxIndex;
    }
  }
  /**
   * Creates and updates the data texture with current shader data.
   * This is the main entry point for data texture management that handles
   * the complete update process.
   *
   * @remarks
   * This method delegates to __createAndUpdateDataTextureInner with no size limit,
   * ensuring the entire GPU instance data buffer is copied to the data texture.
   */
  ZF() {
    this.__createAndUpdateDataTextureInner();
  }
  /**
   * Internal implementation for creating and updating the data texture.
   * This method handles the actual texture creation, data copying, and GPU upload.
   *
   * @param _copySizeInByte - Optional limit on how many bytes to copy from the GPU instance data buffer
   *
   * @remarks
   * This method performs several critical operations:
   * - Retrieves the GPU instance data buffer from memory manager
   * - Calculates appropriate texture size based on the reserved layout
   * - Handles both texture creation (first time) and texture updates (subsequent calls)
   * - Combines GPU instance data with morph target data for complete texture
   * - Uploads only the bytes in use, not the whole reserved capacity
   * - Manages texture alignment and padding requirements
   */
  __createAndUpdateDataTextureInner() {
    const memoryManager = this.c.memoryManager;
    const sizesOfTheBuffers = memoryManager.getSizesOfTheBuffers(BufferUse.GPUInstanceData);
    const totalSizeOfTheBuffers = sizesOfTheBuffers.reduce((acc, size) => acc + size, 0);
    const gpuInstanceDataBuffers = memoryManager.getBuffers(BufferUse.GPUInstanceData);
    const gpuInstanceDataBufferCount = gpuInstanceDataBuffers.length;
    if (gpuInstanceDataBufferCount !== this.yF) {
      this.yF = gpuInstanceDataBufferCount;
      this.deleteDataTexture();
    }
    const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null) {
      return;
    }
    const dataTextureWidth = glw.getMaxTextureSize();
    if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const totalSizeOfTheBuffersInTexel = totalSizeOfTheBuffers / 4 / 4;
      const dataTextureHeight = Math.ceil(totalSizeOfTheBuffersInTexel / dataTextureWidth);
      const dataTextureByteSize = dataTextureWidth * dataTextureHeight * 4 * 4;
      const lightClusterSystem = this.c.lightClusterSystem;
      const excludedByteRanges = lightClusterSystem._getExcludedByteRanges();
      let layerByteOffset = 0;
      for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
        const gpuInstanceDataBuffer = gpuInstanceDataBuffers[i];
        const bufferSizeForDataTextureInByte = gpuInstanceDataBuffer.takenSizeInByte;
        if (bufferSizeForDataTextureInByte > dataTextureByteSize) {
          Logger.default.warn("The buffer size exceeds the size of the data texture.");
        }
        const layerArray = new Float32Array(gpuInstanceDataBuffer.getArrayBuffer());
        for (const [start, end] of subtractByteRanges(
          layerByteOffset,
          layerByteOffset + Math.min(bufferSizeForDataTextureInByte, dataTextureByteSize),
          excludedByteRanges
        )) {
          this._E(layerArray, layerByteOffset, start, end, dataTextureWidth);
        }
        layerByteOffset += gpuInstanceDataBuffer.byteLength;
      }
      for (const [start, end] of lightClusterSystem._takeDirtyByteRanges()) {
        let layerStart = 0;
        for (const buffer of gpuInstanceDataBuffers) {
          const layerEnd = layerStart + buffer.byteLength;
          if (start >= layerStart && end <= layerEnd) {
            const layerArray = new Float32Array(buffer.getArrayBuffer());
            this._E(layerArray, layerStart, start, end, dataTextureWidth);
            break;
          }
          layerStart = layerEnd;
        }
      }
    } else {
      const morphBuffers = memoryManager.getBuffers(BufferUse.GPUVertexData);
      const dataTextureWidthInByte = dataTextureWidth * 4 * 4;
      const instanceDataRegionSizes = gpuInstanceDataBuffers.map(
        (buffer) => Math.ceil(buffer.byteLength / dataTextureWidthInByte) * dataTextureWidthInByte
      );
      const instanceDataRegionTotalSize = instanceDataRegionSizes.reduce((acc, size) => acc + size, 0);
      const morphBufferByteLength = morphBuffers.reduce((acc, buffer) => acc + buffer.byteLength, 0);
      const dataRows = Math.max(
        Math.ceil((instanceDataRegionTotalSize + morphBufferByteLength) / dataTextureWidthInByte),
        1
      );
      const isInstanceSidEnabled = this.c.config.isMultiDrawEnabled && this.c.webglResourceRepository.isInstanceSidTextureCapable;
      const sidTable = this.c.webglResourceRepository.instanceSidTable;
      const sidSlotCapacity = isInstanceSidEnabled ? Math.max(sidTable.usedEnd, 1) : 0;
      const sidRows = isInstanceSidEnabled ? Math.max(Math.ceil(sidSlotCapacity / dataTextureWidth), 1) : 0;
      const remapRows = isInstanceSidEnabled ? Math.max(Math.ceil(Math.ceil(sidSlotCapacity / 4) / dataTextureWidth), 1) : 0;
      const dataTextureHeight = dataRows + sidRows + remapRows;
      this.XE = dataTextureWidth;
      this.dF = dataRows;
      this.eF = dataRows + sidRows;
      this.YE = this.dF * dataTextureWidth;
      this.ZE = this.eF * dataTextureWidth;
      this.fF = sidSlotCapacity;
      this.gF = morphBufferByteLength;
      if (isInstanceSidEnabled) {
        sidTable.markAllDirty();
      }
      this.c.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData = instanceDataRegionTotalSize;
      this.__dataTextureUid = this.c.webglResourceRepository.createTexStorage2D({
        levels: 1,
        internalFormat: TextureFormat.RGBA32F,
        width: dataTextureWidth,
        height: dataTextureHeight
      });
      let dstByteOffset = 0;
      gpuInstanceDataBuffers.forEach((buffer, i) => {
        this._E(
          new Float32Array(buffer.getArrayBuffer()),
          dstByteOffset,
          dstByteOffset,
          dstByteOffset + buffer.takenSizeInByte,
          dataTextureWidth
        );
        dstByteOffset += instanceDataRegionSizes[i];
      });
      morphBuffers.forEach((buffer) => {
        this._E(
          new Float32Array(buffer.getArrayBuffer()),
          dstByteOffset,
          dstByteOffset,
          dstByteOffset + buffer.byteLength,
          dataTextureWidth
        );
        dstByteOffset += buffer.byteLength;
      });
      this.c.lightClusterSystem._takeDirtyByteRanges();
    }
  }
  /**
   * Uploads the bytes `[start, end)` of the GPU instance data (16-byte aligned, in the concatenated layers) to the
   * data texture, where texel `n` holds bytes `16n` to `16n + 15`. The range is split into a partial first row, full
   * rows and a partial last row.
   *
   * @param layerArray - The whole memory of the layer that contains the range
   * @param layerByteOffset - The byte offset of the layer in the concatenated layers
   */
  _E(layerArray, layerByteOffset, start, end, width) {
    const repository = this.c.webglResourceRepository;
    let texel = Math.floor(start / 16);
    const endTexel = Math.ceil(end / 16);
    const layerTexel = layerByteOffset / 16;
    const upload = (x, y, w, h, firstTexel) => {
      const from = (firstTexel - layerTexel) * 4;
      repository.updateTexture(this.__dataTextureUid, layerArray.subarray(from, from + w * h * 4), {
        level: 0,
        offsetX: x,
        offsetY: y,
        width: w,
        height: h,
        format: PixelFormat.RGBA,
        type: ComponentType.Float
      });
    };
    while (texel < endTexel) {
      const x = texel % width;
      const y = Math.floor(texel / width);
      if (x !== 0 || endTexel - texel < width) {
        const count = Math.min(width - x, endTexel - texel);
        upload(x, y, count, 1, texel);
        texel += count;
      } else {
        const rows = Math.floor((endTexel - texel) / width);
        upload(0, y, width, rows, texel);
        texel += rows * width;
      }
    }
  }
  /**
   * Deletes the current data texture and frees associated GPU resources.
   * This method should be called when the data texture needs to be recreated
   * or when cleaning up resources.
   *
   * @remarks
   * After calling this method, the data texture UID is reset to an invalid state,
   * and a new data texture will be created on the next rendering cycle.
   */
  deleteDataTexture() {
    if (this.__dataTextureUid != null) {
      this.c.webglResourceRepository.deleteTexture(this.__dataTextureUid);
      this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    this.fF = 0;
    this.XE = 0;
    this.gF = 0;
    this.WE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  }
  /**
   * Prepares the rendering pipeline before actual rendering begins.
   * This method updates GPU storage (data texture and UBO) based on component
   * update states and manages light components for the current frame.
   *
   * @remarks
   * This method performs conditional updates based on what has changed:
   * - Full update: When animation, transforms, scene graph, or materials change
   * - Camera-only update: When only camera or camera controller data changes
   * - Also retrieves current light components for the rendering pass
   *
   * The method tracks update counts to avoid unnecessary GPU uploads and
   * provides optimal performance by updating only what has changed.
   */
  prerender() {
    const instanceSidEnabled = this.c.config.isMultiDrawEnabled && this.c.webglResourceRepository.isInstanceSidTextureCapable;
    if (instanceSidEnabled) {
      const sidTable = this.c.webglResourceRepository.instanceSidTable;
      if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid && sidTable.usedEnd > this.fF) {
        this.deleteDataTexture();
      }
    }
    if (AnimationComponent.getIsAnimating(this.c) || TransformComponent.getUpdateCount(this.c) !== this.Lc || SceneGraphComponent.getUpdateCount(this.c) !== this.xF || CameraComponent.getCurrentCameraUpdateCount(this.c) !== this.DB || _getCameraControllerUpdateCount(this.c) !== this.Nc || this.c.materialRepository.stateVersion !== this.tF || this.c.lightClusterSystem.dataVersion !== this.uF || LightComponent.getUpdateCount(this.c) !== this.Mc || this.c._gpuInstanceDataVersion !== this.vF || this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      this.ZF();
      this._F();
      this.Lc = TransformComponent.getUpdateCount(this.c);
      this.xF = SceneGraphComponent.getUpdateCount(this.c);
      this.DB = CameraComponent.getCurrentCameraUpdateCount(this.c);
      this.Nc = _getCameraControllerUpdateCount(this.c);
      this.tF = this.c.materialRepository.stateVersion;
      this.uF = this.c.lightClusterSystem.dataVersion;
      this.Mc = LightComponent.getUpdateCount(this.c);
      this.vF = this.c._gpuInstanceDataVersion;
    }
    if (BlendShapeComponent.updateCount !== this.rF || BlendShapeComponent.getCountOfBlendShapeComponents(this.c) !== this.AF) {
      this.DF();
      this.rF = BlendShapeComponent.updateCount;
      this.AF = BlendShapeComponent.getCountOfBlendShapeComponents(this.c);
      this.c.materialRepository._makeShaderInvalidateToMorphMaterials();
    } else {
      this.$F();
    }
    this.YF();
    this.oF = this.c.componentRepository.getComponentsWithType(LightComponent);
  }
  /**
   * Updates uniform buffers containing morph target weights for blend shape animation.
   * Copies weight values from blend shape components to GPU-accessible uniform buffers.
   */
  DF(isNewBuffer = false) {
    const memoryManager = this.c.memoryManager;
    const blendShapeDataBuffer = memoryManager.getBuffer(BufferUse.GPUVertexData);
    if (blendShapeDataBuffer == null) {
      return;
    }
    if (blendShapeDataBuffer.takenSizeInByte === 0) {
      return;
    }
    const elementNumToCopy = BlendShapeComponent._writeMorphWeightsUniformArray(
      this.c,
      this.VE,
      isNewBuffer
    );
    this.iF = false;
    if (elementNumToCopy > 0) {
      this.EF(elementNumToCopy);
    }
  }
  EF(elementNumToCopy) {
    this.c.webglResourceRepository.updateUniformBuffer(
      this.RE,
      this.VE,
      0,
      elementNumToCopy
    );
  }
  /**
   * Makes the weights of the previous frame in the morph weights uniform buffer equal to the current weights once
   * the weights stopped changing (temporal anti-aliasing only).
   */
  $F() {
    if (this.iF || this.VE == null) {
      return;
    }
    this.iF = true;
    const elementNumToCopy = BlendShapeComponent._settlePreviousMorphWeights(
      this.c,
      this.VE
    );
    if (elementNumToCopy > 0) {
      this.EF(elementNumToCopy);
    }
  }
  /**
   * Determines whether Uniform Buffer Objects (UBO) should be used for data storage.
   * UBOs are only used when both WebGL 2.0 is available and UBO usage is enabled in configuration.
   *
   * @returns true if UBOs should be used, false otherwise
   *
   * @remarks
   * UBOs provide more efficient uniform data transfer for WebGL 2.0 contexts
   * and can store larger amounts of uniform data compared to individual uniforms.
   */
  aG() {
    return this.c.webglResourceRepository.currentWebGLContextWrapper.isWebGL2 && this.c.config.isUboEnabled;
  }
  /**
   * Creates and updates the Uniform Buffer Object (UBO) with current shader data.
   * This method is only active when UBO usage is enabled and WebGL 2.0 is available.
   *
   * @remarks
   * The UBO stores the same data as the data texture but in a different format
   * optimized for uniform buffer access. This method handles:
   * - Initial UBO creation with proper size allocation
   * - Updating existing UBO with new data from GPU instance buffer
   * - Respecting alignment requirements for uniform buffer layouts
   */
  _F() {
    if (this.aG()) {
      const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
      const alignedMaxUniformBlockSize = glw.getAlignedMaxUniformBlockSize();
      const maxConventionBlocks = glw.getMaxConventionUniformBlocks();
      const memoryManager = this.c.memoryManager;
      const buffer = memoryManager.getBuffer(BufferUse.GPUInstanceData);
      if (this.TE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.TE = this.c.webglResourceRepository.setupUniformBufferDataArea(
          new Float32Array(buffer.getArrayBuffer())
        );
      } else {
        const array = new Float32Array(buffer.getArrayBuffer());
        this.c.webglResourceRepository.updateUniformBuffer(
          this.TE,
          array,
          0,
          alignedMaxUniformBlockSize * maxConventionBlocks / 4
          // (4 bytes unit)
        );
      }
    }
  }
  /**
   * Attaches GPU data for a primitive (placeholder implementation).
   * This method is part of the CGAPIStrategy interface but is not used
   * in the data texture strategy since data is handled through textures.
   *
   * @param primitive - The primitive to attach GPU data for
   */
  attachGPUData(_primitive) {
  }
  /**
   * Internal GPU data attachment (placeholder implementation).
   * This method is part of the interface but not actively used in data texture strategy.
   *
   * @param gl - The WebGL rendering context
   * @param shaderProgram - The shader program to attach data to
   */
  attachGPUDataInner(_gl, _shaderProgram) {
  }
  /**
   * Attaches vertex data for a primitive (placeholder implementation).
   * This method is part of the interface but delegates to attachVertexDataInner.
   *
   * @param i - Index parameter (unused in this implementation)
   * @param primitive - The primitive to attach vertex data for
   * @param glw - The WebGL context wrapper
   * @param instanceIDBufferUid - The instance ID buffer resource handle
   */
  attachVertexData(_i, _primitive, _glw, _instanceIDBufferUid) {
  }
  /**
   * Internal implementation for attaching vertex data to the rendering pipeline.
   * This method binds the appropriate Vertex Array Object (VAO) or sets up
   * vertex attribute pointers and element buffer bindings.
   *
   * @param mesh - The mesh containing the vertex data
   * @param primitive - The specific primitive within the mesh
   * @param primitiveIndex - Index of the primitive within the mesh
   * @param glw - The WebGL context wrapper for WebGL operations
   * @param instanceIDBufferUid - Resource handle for instance ID buffer
   *
   * @remarks
   * This method handles two scenarios:
   * - If a VAO exists, it simply binds the VAO (most efficient)
   * - If no VAO exists, it manually sets up vertex attributes and index buffer
   */
  attachVertexDataInner(mesh, primitive, primitiveIndex, glw, _instanceIDBufferUid) {
    const vao = this.c.webglResourceRepository.getWebGLResource(
      mesh.getVaoUids(primitiveIndex)
    );
    if (vao != null) {
      glw.bindVertexArray(vao);
    } else {
      glw.bindVertexArray(null);
      const vertexHandles = primitive.vertexHandles;
      this.c.webglResourceRepository.setVertexDataToPipeline(vertexHandles, primitive, mesh._variationVBOUid);
      const ibo = this.c.webglResourceRepository.getWebGLResource(vertexHandles.iboHandle);
      const gl = glw.getRawContext();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    }
  }
  /**
   * Detaches vertex data after rendering to keep VAO state isolated from external renderers.
   *
   * @param glw - The WebGL context wrapper for WebGL operations
   */
  dettachVertexData(glw) {
    const gl = glw.getRawContext();
    glw.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  /**
   * Gets the singleton instance of WebGLStrategyWebGL2.
   * Creates the instance if it doesn't exist and initializes the WebXR system reference.
   *
   * @returns The singleton instance of WebGLStrategyWebGL2
   *
   * @remarks
   * This method ensures only one instance of the strategy exists throughout the application
   * and properly initializes the WebXR system for VR/AR rendering capabilities.
   */
  static init(engine) {
    return new _WebGLStrategyWebGL2(engine);
  }
  /**
   * Sets the current component SIDs for each display index in VR/non-VR rendering.
   * This method configures camera component SIDs based on the rendering mode
   * and display configuration.
   *
   * @param renderPass - The current render pass being processed
   * @param displayIdx - The display index (0 or 1 for stereo rendering)
   * @param isVRMainPass - Whether this is a VR main rendering pass
   *
   * @remarks
   * For VR rendering:
   * - Uses WebXR system to get appropriate camera component SID
   * - Handles both multiview and separate eye rendering
   * For non-VR rendering:
   * - Uses the render pass camera or falls back to current camera
   * - Sets camera component SID to -1 if no camera is available
   */
  FF(renderPass, displayIdx, isVRMainPass) {
    if (isVRMainPass) {
      let cameraComponentSid = -1;
      const webxrSystem = this.c._webXRSystemIfEnabled;
      if (webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) {
        if (webxrSystem.isMultiView()) {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(0);
        } else {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(displayIdx);
        }
      }
      this.SE._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponentSid;
    } else {
      let cameraComponent = renderPass.cameraComponent;
      if (cameraComponent == null) {
        cameraComponent = this.c.componentRepository.getComponent(
          CameraComponent,
          CameraComponent.getCurrent(this.c)
        );
      }
      if (cameraComponent) {
        this.SE._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponent.componentSID;
      } else {
        this.SE._v[WellKnownComponentTIDs.CameraComponentTID] = -1;
      }
    }
  }
  /**
   * Sets the current component SIDs for each primitive being rendered.
   * This method updates the global component SID array with material-specific information.
   *
   * @param gl - The WebGL rendering context
   * @param material - The material being used for rendering
   * @param shaderProgram - The active shader program
   *
   * @remarks
   * This method ensures the shader has access to the correct material SID
   * and initializes the component SID array if it hasn't been set up yet.
   * The material SID is stored at index 0 of the component SID array.
   */
  GF(_gl, material, _shaderProgram) {
    if (this.SE == null) {
      this.SE = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
    }
    this.SE._v[0] = material.materialSID;
  }
  /**
   * Packs the visible instances of every mesh drawn in this pass into the engine-wide
   * remap table and uploads the instance SID / remap textures once before drawing.
   * This must happen before any draw so that a multi-draw batch spanning several meshes
   * sees the remap entries of all its meshes.
   */
  bG(primitiveUids, renderPass, primitives) {
    if (!this.c.config.isMultiDrawEnabled) {
      return;
    }
    const webglResourceRepository = this.c.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null || glw.webgl2ExtMD == null) {
      return;
    }
    const table = webglResourceRepository.instanceSidTable;
    if (!table.isSupported) {
      return;
    }
    const cullingState = MeshRendererComponent._getInstanceCullingState(renderPass);
    const anyCulled = cullingState != null && cullingState.culledEntityCount > 0;
    this.UE = anyCulled ? 0 : 1;
    if (!anyCulled) {
      this.HF(table);
      return;
    }
    const culledEntityStamp = cullingState.culledEntityStamp;
    const cullTick = cullingState.cullTick;
    const cullingId = cullingState.cullingId;
    for (let i = 0; i < primitiveUids.length; i++) {
      const primitiveUid = primitiveUids[i];
      if (primitiveUid === -1) {
        continue;
      }
      const primitive = primitives != null ? primitives[i] : Primitive.getPrimitive(primitiveUid);
      if (primitive == null) {
        continue;
      }
      const mesh = primitive.mesh;
      if (mesh == null || mesh._remapPrepassId === cullingId) {
        continue;
      }
      mesh._remapPrepassId = cullingId;
      mesh._packVisibleInstancesToVariationVBO(culledEntityStamp, cullTick);
    }
    this.HF(table);
  }
  /**
   * Uploads the dirty instance SID / remap rows into the engine data texture.
   * The two tables are stored in reserved rows after the component data, so the
   * shader can read them from texture unit 0 and no extra texture unit is consumed.
   */
  HF(table) {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid || this.XE <= 0) {
      return;
    }
    const usedEnd = table.usedEnd;
    if (usedEnd <= 0) {
      table.clearSidDirty();
      table.clearRemapDirty();
      return;
    }
    if (table.sidDirty) {
      this.IF(
        this.dF,
        usedEnd,
        (dst, texelOffset, count) => table.writeSidTexels(dst, texelOffset, count)
      );
      table.clearSidDirty();
    }
    if (table.remapDirty && this.UE === 0) {
      this.IF(
        this.eF,
        Math.ceil(usedEnd / 4),
        (dst, texelOffset, count) => table.writeRemapTexels(dst, texelOffset, count)
      );
      table.clearRemapDirty();
    }
  }
  /**
   * Uploads `texelCount` texels starting at `baseRow` to the data texture. Rows are
   * `this.__dataTextureWidth` texels wide, so the last row is uploaded partially.
   */
  IF(baseRow, texelCount, fill) {
    const width = this.XE;
    let remaining = texelCount;
    let texelOffset = 0;
    let row = baseRow;
    while (remaining > 0) {
      const count = Math.min(remaining, width);
      const data = new Float32Array(count * 4);
      fill(data, texelOffset, count);
      this.c.webglResourceRepository.updateTexture(this.__dataTextureUid, data, {
        level: 0,
        offsetX: 0,
        offsetY: row,
        width: count,
        height: 1,
        format: PixelFormat.RGBA,
        type: ComponentType.Float
      });
      remaining -= count;
      texelOffset += count;
      row++;
    }
  }
  /**
   * Main rendering method that processes all primitives in a render pass.
   * This method handles different primitive types (opaque, translucent, blend)
   * and manages VR/non-VR rendering modes.
   *
   * @param primitiveUids - Array of primitive UIDs to render
   * @param renderPass - The render pass configuration
   * @param renderPassTickCount - Current tick count for the render pass
   * @param displayIdx - The index of the display to render to
   * @returns true if any primitives were successfully rendered, false otherwise
   *
   * @remarks
   * This method processes primitives in the following order:
   * 1. Opaque primitives (back-to-front for depth optimization)
   * 2. Translucent primitives (front-to-back for proper blending)
   * 3. Blend primitives with Z-write enabled
   * 4. Blend primitives without Z-write
   *
   * The method also handles buffer-less rendering mode for special cases
   * and manages depth mask settings for different primitive types.
   */
  common_$render(primitiveUids, renderPass, renderPassTickCount, _displayIdx) {
    if (typeof spector !== "undefined") {
      spector.setMarker("|  |  WebGL2:common_$render#");
    }
    const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
    const gl = glw.getRawContextAsWebGL2();
    const isVRMainPass = WebGLStrategyCommonMethod.isVrMainPass(this.c, renderPass);
    const displayCount = WebGLStrategyCommonMethod.getDisplayCount(isVRMainPass, this.c._webXRSystemIfEnabled);
    const primitives = renderPass._lastPrimitiveUids === primitiveUids ? renderPass._lastPrimitives : null;
    if (renderPass.isBufferLessRenderingMode()) {
      this.cG(gl, renderPass, isVRMainPass);
      gl.depthMask(true);
      return true;
    }
    this.bG(primitiveUids, renderPass, primitives);
    let renderedSomething = false;
    if (renderPass._toRenderOpaquePrimitives) {
      if (!renderPass.depthWriteMask) {
        gl.depthMask(false);
      }
      renderedSomething = this.$E(
        primitiveUids,
        primitives,
        renderPass._lastOpaqueIndex,
        0,
        -1,
        glw,
        renderPass,
        isVRMainPass,
        displayCount
      ) || renderedSomething;
    }
    if (renderPass._toRenderTranslucentPrimitives) {
      renderedSomething = this.$E(
        primitiveUids,
        primitives,
        renderPass._lastOpaqueIndex + 1,
        renderPass._lastTranslucentIndex,
        1,
        glw,
        renderPass,
        isVRMainPass,
        displayCount
      ) || renderedSomething;
    }
    if (renderPass._toRenderBlendWithZWritePrimitives) {
      renderedSomething = this.$E(
        primitiveUids,
        primitives,
        renderPass._lastTranslucentIndex + 1,
        renderPass._lastBlendWithZWriteIndex,
        1,
        glw,
        renderPass,
        isVRMainPass,
        displayCount
      ) || renderedSomething;
    }
    if (renderPass._toRenderBlendWithoutZWritePrimitives) {
      gl.depthMask(false);
      renderedSomething = this.$E(
        primitiveUids,
        primitives,
        renderPass._lastBlendWithZWriteIndex + 1,
        renderPass._lastBlendWithoutZWriteIndex,
        1,
        glw,
        renderPass,
        isVRMainPass,
        displayCount
      ) || renderedSomething;
    }
    gl.depthMask(true);
    this.dettachVertexData(glw);
    this.QF = renderPassTickCount;
    return renderedSomething;
  }
  /**
   * Renders primitives without using vertex/index buffers.
   * This specialized rendering mode is used for certain types of procedural
   * or shader-generated geometry.
   *
   * @param gl - The WebGL 2.0 rendering context
   * @param renderPass - The render pass configuration
   * @param isVRMainPass - Whether this is a VR main rendering pass
   *
   * @remarks
   * This method handles buffer-less rendering by:
   * - Setting up the shader program and data texture binding
   * - Configuring component SIDs and VR state
   * - Setting material parameters directly
   * - Using drawArrays with the specified primitive mode and vertex count
   */
  cG(gl, renderPass, isVRMainPass) {
    const material = renderPass.material;
    const primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    setupShaderProgram(material, primitive, this);
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    const shaderProgram = this.c.webglResourceRepository.getWebGLResource(shaderProgramUid);
    gl.useProgram(shaderProgram);
    this.WE = shaderProgramUid;
    this.bindDataTexture(gl, shaderProgram);
    this.GF(gl, material, shaderProgram);
    const displayCount = WebGLStrategyCommonMethod.getDisplayCount(isVRMainPass, this.c._webXRSystemIfEnabled);
    WebGLStrategyCommonMethod.setWebGLParameters(this.c, material, gl);
    material._setParametersToGpuWebGLWithOutInternalSetting({
      shaderProgram,
      firstTime: true
    });
    if (renderPass.depthWriteMask) {
      gl.depthMask(true);
    } else {
      gl.depthMask(false);
    }
    const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
    if (glw != null && this.kF(glw)) {
      gl.bindVertexArray(null);
      gl.vertexAttribI4ui(VertexAttribute.MaterialSid.getAttributeSlot(), material.materialSID, 0, 0, 0);
      gl.vertexAttribI4ui(VertexAttribute.Instance.getAttributeSlot(), 0, 0, 0, 0);
      this.JF(gl, shaderProgram);
      this.KF(gl, shaderProgram);
    }
    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      if (isVRMainPass) {
        WebGLStrategyCommonMethod.setVRViewport(this.c, renderPass, displayIdx);
      } else {
        this.c.webglResourceRepository.setViewport(this.c, renderPass.getViewport());
      }
      this.FF(renderPass, displayIdx, isVRMainPass);
      this.LF(gl, shaderProgram);
      this.MF(gl, shaderProgram);
      if (shaderProgram.vrState != null && isVRMainPass) {
        const vrState = this.c.globalDataRepository.getValue("vrState", 0);
        vrState._v[0] = 1;
        vrState._v[1] = displayCount > 1 ? displayIdx : 0;
        shaderProgram._gl.uniform2iv(shaderProgram.vrState, vrState._v);
      }
      gl.drawArrays(
        renderPass._primitiveModeForBufferLessRendering.index,
        0,
        renderPass._drawVertexNumberForBufferLessRendering
      );
    }
  }
  /** Whether the per-vertex materialSID / instanceBase attribute path is active. */
  kF(glw) {
    return this.c.config.isMultiDrawEnabled && glw.webgl2ExtMD != null && this.c.webglResourceRepository.instanceSidTable.isSupported;
  }
  /**
   * Binds the VAO variant matching the effective material and sets the generic
   * materialSID when the per-vertex materialSID buffer must not be used
   * (non-grouped primitives and render-pass material overrides).
   */
  dG(primitive, material, glw) {
    const slot = VertexAttribute.MaterialSid.getAttributeSlot();
    const group = primitive._multiDrawGroup;
    const gl = glw.getRawContextAsWebGL2();
    if (group == null || group.vertexHandles == null) {
      gl.vertexAttribI4ui(slot, material.materialSID, 0, 0, 0);
      return;
    }
    const isPerVertexMaterial = material === primitive.material;
    const vaoHandle = isPerVertexMaterial ? group.vertexHandles.vaoHandle : group.genericMaterialSidVaoHandle;
    if (vaoHandle != null) {
      const vao = this.c.webglResourceRepository.getWebGLResource(vaoHandle);
      if (vao != null) {
        glw.bindVertexArray(vao);
      }
    }
    if (!isPerVertexMaterial) {
      gl.vertexAttribI4ui(slot, material.materialSID, 0, 0, 0);
    }
  }
  /**
   * Renders a bucket range, batching consecutive primitives that share a multi-draw
   * group, material and shader program into one WEBGL_multi_draw call.
   */
  $E(primitiveUids, primitives, start, end, step, glw, renderPass, isVRMainPass, displayCount) {
    const useMultiDraw = !isVRMainPass && displayCount === 1 && this.c.config.isMultiDrawEnabled && glw.webgl2ExtMD != null && this.c.webglResourceRepository.isInstanceSidTextureCapable;
    let renderedSomething = false;
    if (!useMultiDraw) {
      for (let i = start; step > 0 ? i <= end : i >= end; i += step) {
        renderedSomething = this.aF(
          primitiveUids[i],
          glw,
          renderPass,
          isVRMainPass,
          displayCount,
          void 0,
          primitives == null ? void 0 : primitives[i]
        ) || renderedSomething;
      }
      return renderedSomething;
    }
    const getRunKey = (index) => {
      const primitiveUid = primitiveUids[index];
      if (primitiveUid === -1) {
        return null;
      }
      const primitive = primitives != null ? primitives[index] : Primitive.getPrimitive(primitiveUid);
      if (primitive == null || primitive._multiDrawGroup == null) {
        return null;
      }
      const material = renderPass.getAppropriateMaterial(primitive);
      if (!material._materialContent.isMultiDrawCompatible) {
        return null;
      }
      return getMultiDrawStateKeyId(primitive, material, getPrimitiveMeshRendererFingerPrintId(primitive));
    };
    const plan = planMultiDrawRunsInto(start, end, step, getRunKey, this.RF);
    for (let r = 0; r < plan.count; r++) {
      const runStart = plan.starts[r];
      const runCount = plan.counts[r];
      if (plan.keys[r] === -1 || runCount < 2) {
        for (let k = 0; k < runCount; k++) {
          const index = runStart + k * step;
          renderedSomething = this.aF(
            primitiveUids[index],
            glw,
            renderPass,
            isVRMainPass,
            displayCount,
            void 0,
            primitives == null ? void 0 : primitives[index]
          ) || renderedSomething;
        }
      } else {
        renderedSomething = this.eG(
          primitiveUids,
          primitives,
          runStart,
          runCount,
          step,
          glw,
          renderPass,
          displayCount
        ) || renderedSomething;
      }
    }
    return renderedSomething;
  }
  /**
   * Draws a run of grouped primitives with one multi-draw call. The render state
   * (shader program, material, VAO, textures) is prepared by rendering the first
   * primitive with a deferred draw.
   */
  eG(primitiveUids, primitives, firstIndex, runCount, step, glw, renderPass, displayCount) {
    var _a;
    const firstPrimitive = primitives != null ? primitives[firstIndex] : Primitive.getPrimitive(primitiveUids[firstIndex]);
    if (firstPrimitive == null || firstPrimitive._multiDrawGroup == null) {
      return false;
    }
    const firstMesh = firstPrimitive.mesh;
    const deferred = {
      primitive: firstPrimitive,
      mesh: firstMesh,
      indexed: firstPrimitive.hasIndices(),
      mode: firstPrimitive.primitiveMode.index,
      indexBitSize: firstPrimitive.getRenderIndexBitSize(),
      count: 0,
      offset: 0,
      instanceCount: 0
    };
    const renderedFirst = this.aF(
      primitiveUids[firstIndex],
      glw,
      renderPass,
      false,
      displayCount,
      deferred,
      firstPrimitive
    );
    if (!renderedFirst) {
      let rendered = false;
      for (let k = 1; k < runCount; k++) {
        const index = firstIndex + k * step;
        rendered = this.aF(
          primitiveUids[index],
          glw,
          renderPass,
          false,
          displayCount,
          void 0,
          primitives == null ? void 0 : primitives[index]
        ) || rendered;
      }
      return rendered;
    }
    const group = firstPrimitive._multiDrawGroup;
    const counts = group.counts;
    const offsets = group.offsets;
    const instanceCounts = group.instanceCounts;
    const firsts = group.firsts;
    const vertexCounts = group.vertexCounts;
    const indexed = deferred.indexed;
    const gl = glw.getRawContextAsWebGL2();
    let drawCount = 0;
    counts[drawCount] = deferred.count;
    offsets[drawCount] = deferred.offset;
    firsts[drawCount] = deferred.offset;
    vertexCounts[drawCount] = deferred.count;
    instanceCounts[drawCount] = deferred.instanceCount;
    drawCount++;
    const cullingState = MeshRendererComponent._getInstanceCullingState(renderPass);
    const culledEntityStamp = cullingState == null ? void 0 : cullingState.culledEntityStamp;
    const cullTick = (_a = cullingState == null ? void 0 : cullingState.cullTick) != null ? _a : 0;
    for (let k = 1; k < runCount; k++) {
      const index = firstIndex + k * step;
      const primitive = primitives != null ? primitives[index] : Primitive.getPrimitive(primitiveUids[index]);
      if (primitive == null || primitive._multiDrawGroup !== group) {
        continue;
      }
      const material = renderPass.getAppropriateMaterial(primitive);
      if (material.getShaderProgramUid(primitive) === -1) {
        setupShaderProgram(material, primitive, this);
      }
      if (isSkipDrawing(material, primitive)) {
        continue;
      }
      const mesh = primitive.mesh;
      const instanceCount = mesh._packVisibleInstancesToVariationVBO(culledEntityStamp, cullTick);
      if (instanceCount === 0) {
        continue;
      }
      const entry = primitive._multiDrawEntry;
      if (entry == null) {
        continue;
      }
      counts[drawCount] = entry.indexCount;
      offsets[drawCount] = entry.indexByteOffset;
      firsts[drawCount] = entry.vertexOffset;
      vertexCounts[drawCount] = entry.vertexCount;
      instanceCounts[drawCount] = instanceCount;
      drawCount++;
    }
    if (drawCount >= 2) {
      if (indexed) {
        glw.multiDrawElementsInstanced(
          deferred.mode,
          counts,
          0,
          gl.UNSIGNED_INT,
          offsets,
          0,
          instanceCounts,
          0,
          drawCount
        );
      } else {
        glw.multiDrawArraysInstanced(deferred.mode, firsts, 0, vertexCounts, 0, instanceCounts, 0, drawCount);
      }
    } else if (drawCount === 1) {
      if (indexed) {
        gl.drawElementsInstanced(deferred.mode, counts[0], gl.UNSIGNED_INT, offsets[0], instanceCounts[0]);
      } else {
        gl.drawArraysInstanced(deferred.mode, firsts[0], vertexCounts[0], instanceCounts[0]);
      }
    }
    return true;
  }
  /**
   * Internal rendering implementation for individual primitives.
   * This method handles the complete rendering pipeline for a single primitive,
   * including shader setup, material configuration, and draw calls.
   *
   * @param primitiveUid - Unique identifier of the primitive to render
   * @param glw - The WebGL context wrapper
   * @param renderPass - The current render pass configuration
   * @param isVRMainPass - Whether this is a VR main rendering pass
   * @param displayCount - Number of displays to render to (1 for normal, 2 for stereo VR)
   * @returns true if the primitive was successfully rendered, false otherwise
   *
   * @remarks
   * This method performs the following operations:
   * - Validates the primitive and retrieves associated mesh and material
   * - Sets up shader program if needed (with caching for performance)
   * - Configures vertex data and VAO/VBO bindings
   * - Sets material parameters and uniforms
   * - Handles per-display rendering for VR stereo
   * - Executes draw calls (instanced rendering for multiple mesh entities)
   *
   * The method optimizes performance by caching shader programs and materials
   * between draw calls and only updating GPU state when necessary.
   */
  aF(primitiveUid, glw, renderPass, isVRMainPass, displayCount, deferredDraw, primitiveArg) {
    var _a, _b, _c, _d;
    const gl = glw.getRawContextAsWebGL2();
    const primitive = primitiveArg != null ? primitiveArg : Primitive.getPrimitive(primitiveUid);
    if (primitive == null) {
      return false;
    }
    const mesh = primitive.mesh;
    const entity = mesh.meshEntitiesInner[0];
    const material = renderPass.getAppropriateMaterial(primitive);
    setupShaderProgram(material, primitive, this);
    const meshRendererComponent = entity.getMeshRenderer();
    const instanceCullingState = MeshRendererComponent._getInstanceCullingState(renderPass);
    const instanceCount = mesh._packVisibleInstancesToVariationVBO(
      instanceCullingState == null ? void 0 : instanceCullingState.culledEntityStamp,
      (_a = instanceCullingState == null ? void 0 : instanceCullingState.cullTick) != null ? _a : 0
    );
    if (instanceCount === 0) {
      return false;
    }
    const primitiveIndex = mesh.getPrimitiveIndexInMesh(primitive);
    this.attachVertexDataInner(mesh, primitive, primitiveIndex, glw, mesh._variationVBOUid);
    if (this.kF(glw)) {
      this.dG(primitive, material, glw);
    }
    let firstTimeForShaderProgram = false;
    let firstTimeForMaterial = false;
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    if (shaderProgramUid !== this.WE || gl.GE) {
      if (isSkipDrawing(material, primitive)) {
        this.dettachVertexData(glw);
        return false;
      }
      const shaderProgram = this.c.webglResourceRepository.getWebGLResource(shaderProgramUid);
      gl.useProgram(shaderProgram);
      gl.GE = false;
      this.bindDataTexture(gl, shaderProgram);
      this.PE = shaderProgram;
      firstTimeForShaderProgram = true;
      firstTimeForMaterial = true;
    }
    if (((_b = this.mF) == null ? void 0 : _b.deref()) !== material) {
      firstTimeForMaterial = true;
      this.mF = new WeakRef(material);
    }
    if (this.nF !== material.stateVersion) {
      firstTimeForMaterial = true;
      this.nF = material.stateVersion;
    }
    if (this.kF(glw) && this.PE != null) {
      this.JF(gl, this.PE);
      this.KF(gl, this.PE);
    }
    const renderingArg = {
      glw,
      entity,
      worldMatrix: entity.getSceneGraph().matrixInner,
      normalMatrix: entity.getSceneGraph().normalMatrixInner,
      isBillboard: entity.getSceneGraph().isBillboard,
      isVisible: entity.getSceneGraph().isVisible,
      lightComponents: this.oF,
      renderPass,
      primitive,
      diffuseCube: meshRendererComponent.diffuseCubeMap,
      specularCube: meshRendererComponent.specularCubeMap,
      sheenCube: meshRendererComponent.sheenCubeMap,
      isVr: isVRMainPass,
      displayIdx: -1
    };
    if (firstTimeForShaderProgram) {
      material._setParametersToGpuWebGLPerShaderProgram({
        engine: this.c,
        material,
        shaderProgram: this.PE,
        firstTime: firstTimeForShaderProgram,
        args: renderingArg
      });
    }
    if (firstTimeForMaterial) {
      this.GF(gl, material, this.PE);
      WebGLStrategyCommonMethod.setWebGLParameters(this.c, material, gl);
      material._setParametersToGpuWebGL({
        engine: this.c,
        material,
        shaderProgram: this.PE,
        firstTime: firstTimeForMaterial,
        args: renderingArg
      });
    }
    material._setParametersToGpuWebGLPerPrimitive({
      material,
      shaderProgram: this.PE,
      firstTime: firstTimeForMaterial,
      args: renderingArg
    });
    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      if (isVRMainPass) {
        WebGLStrategyCommonMethod.setVRViewport(this.c, renderPass, displayIdx);
      }
      this.FF(renderPass, displayIdx, isVRMainPass);
      this.LF(gl, this.PE);
      this.MF(gl, this.PE);
      if (this.PE.vrState != null && isVRMainPass && displayCount > 1) {
        const vrState = this.c.globalDataRepository.getValue("vrState", 0);
        vrState._v[0] = isVRMainPass ? 1 : 0;
        vrState._v[1] = displayIdx;
        this.PE._gl.uniform2iv(this.PE.vrState, vrState._v);
      }
      const useInstanceSidTexture = this.c.config.isMultiDrawEnabled && glw.webgl2ExtMD != null && this.c.webglResourceRepository.instanceSidTable.isSupported;
      if (useInstanceSidTexture && primitive._multiDrawGroup == null) {
        gl.vertexAttribI4ui(VertexAttribute.Instance.getAttributeSlot(), Math.max(0, mesh._instanceSidBase), 0, 0, 0);
      }
      const indicesAccessor = primitive.indicesAccessor;
      const indexed = indicesAccessor != null;
      const indexBitSize = primitive.getRenderIndexBitSize();
      const indexType = indexBitSize === "uint32" ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      const multiDrawEntry = primitive._multiDrawEntry;
      const indexByteOffset = (_c = multiDrawEntry == null ? void 0 : multiDrawEntry.indexByteOffset) != null ? _c : 0;
      const firstVertex = (_d = multiDrawEntry == null ? void 0 : multiDrawEntry.vertexOffset) != null ? _d : 0;
      if (deferredDraw != null) {
        deferredDraw.primitive = primitive;
        deferredDraw.mesh = mesh;
        deferredDraw.indexed = indexed;
        deferredDraw.mode = primitive.primitiveMode.index;
        deferredDraw.indexBitSize = indexBitSize;
        deferredDraw.count = indexed ? indicesAccessor.elementCount : primitive.getVertexCountAsVerticesBased();
        deferredDraw.offset = indexed ? indexByteOffset : firstVertex;
        deferredDraw.instanceCount = instanceCount;
      } else if (indexed) {
        gl.drawElementsInstanced(
          primitive.primitiveMode.index,
          indicesAccessor.elementCount,
          indexType,
          indexByteOffset,
          instanceCount
        );
      } else {
        gl.drawArraysInstanced(
          primitive.primitiveMode.index,
          firstVertex,
          primitive.getVertexCountAsVerticesBased(),
          instanceCount
        );
      }
    }
    this.WE = shaderProgramUid;
    return true;
  }
  /**
   * Uploads the light cluster view of the camera of the draw (`u_lightClusterView`) when the program uses it and
   * the camera or the light cluster data changed since the last upload to the program.
   *
   * The 7 vec4 are [header (6 vec4)][(view vec4 index, 0, 0, 0)], or a view index of -1 when the camera has no
   * clusters. Uniform values persist in the program object, so consecutive draws of the same camera skip the
   * upload; the check keeps the per-draw cost to a comparison in the common case.
   */
  MF(gl, shaderProgram) {
    const program = shaderProgram;
    const location = program.lightClusterView;
    if (location == null) {
      return;
    }
    const cameraSid = this.SE._v[WellKnownComponentTIDs.CameraComponentTID];
    const lightClusterSystem = this.c.lightClusterSystem;
    const version = lightClusterSystem.dataVersion;
    if (program._lightClusterViewCameraSid === cameraSid && program._lightClusterViewVersion === version) {
      return;
    }
    gl.uniform4fv(location, lightClusterSystem._getViewUniformData(cameraSid));
    program._lightClusterViewCameraSid = cameraSid;
    program._lightClusterViewVersion = version;
  }
  /**
   * Uploads the currentComponentSIDs uniform unless the same values were already uploaded to the
   * same program by the previous upload. Uniform values persist in the program object, so
   * consecutive draws of the same material (e.g. a shadow pass) do not need to upload again.
   */
  LF(gl, shaderProgram) {
    const values = this.SE._v;
    let lastValues = this.qF;
    if (this.pF === shaderProgram && lastValues != null && lastValues.length === values.length) {
      let isSame = true;
      for (let i = 0; i < values.length; i++) {
        if (lastValues[i] !== values[i]) {
          isSame = false;
          break;
        }
      }
      if (isSame) {
        return;
      }
    }
    gl.uniform1fv(shaderProgram.currentComponentSIDs, values);
    if (lastValues == null || lastValues.length !== values.length) {
      lastValues = new Float32Array(values.length);
      this.qF = lastValues;
    }
    lastValues.set(values);
    this.pF = shaderProgram;
  }
  /**
   * Binds the data texture to the WebGL context for shader access.
   * This method sets up the texture binding and sampler configuration
   * that allows shaders to access the data texture.
   *
   * @param gl - The WebGL rendering context
   * @param shaderProgram - The shader program that will access the data texture
   *
   * @remarks
   * This method performs the following operations:
   * - Sets the data texture uniform to texture unit 0
   * - Binds the data texture to texture unit 0
   * - Creates and binds a repeat/nearest sampler for optimal data texture access
   *
   * Texture unit 0 is used as a dedicated slot for data texture access.
   * Other material textures should start from texture unit 1.
   */
  bindDataTexture(gl, shaderProgram) {
    gl.uniform1i(shaderProgram.dataTexture, 0);
    this.c.webglResourceRepository.bindTexture2D(0, this.__dataTextureUid);
    const samplerUid = this.c.webglResourceRepository.createOrGetTextureSamplerRepeatNearest();
    this.c.webglResourceRepository.bindTextureSampler(0, samplerUid);
    this.bindInstanceSidTextures(gl, shaderProgram);
  }
  /**
   * Binds the engine-wide instance SID / remap textures used by multi-draw rendering.
   * The textures are declared in the common vertex shader include and are only used
   * when RN_USE_INSTANCE_SID_TEXTURE is defined.
   */
  bindInstanceSidTextures(gl, shaderProgram) {
    const webglResourceRepository = this.c.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null || glw.webgl2ExtMD == null || !this.c.config.isMultiDrawEnabled) {
      return;
    }
    const table = webglResourceRepository.instanceSidTable;
    if (!table.isSupported) {
      return;
    }
    const program = shaderProgram;
    if (program.fG === void 0) {
      program.bF = gl.getUniformLocation(
        shaderProgram,
        "u_instanceSidDataTextureIndex"
      );
      program.lF = gl.getUniformLocation(
        shaderProgram,
        "u_instanceRemapDataTextureIndex"
      );
      program.cF = gl.getUniformLocation(shaderProgram, "u_instanceRemapIdentity");
      program.fG = null;
    }
    if (program.bF != null) {
      gl.uniform1i(program.bF, this.YE);
      program.NF = this.YE;
    }
    if (program.lF != null) {
      gl.uniform1i(program.lF, this.ZE);
      program.OF = this.ZE;
    }
    if (program.cF != null) {
      gl.uniform1i(program.cF, this.UE);
      program.PF = this.UE;
    }
  }
  /**
   * Keeps the data-texture base indices of the instance tables in sync with the
   * current texture layout. The indices change when the data texture is recreated
   * (e.g. the instance slot capacity grew) while the same program stays bound.
   */
  KF(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.bF == null) {
      return;
    }
    const sidBase = this.YE;
    if (program.NF !== sidBase) {
      gl.uniform1i(program.bF, sidBase);
      program.NF = sidBase;
    }
    const remapBase = this.ZE;
    if (program.OF !== remapBase) {
      gl.uniform1i(program.lF, remapBase);
      program.OF = remapBase;
    }
  }
  /**
   * Keeps the remap-identity uniform in sync with the current render pass. The culling
   * state can change between passes while the same shader program stays bound, so this
   * is checked before every draw (a cheap property comparison when unchanged).
   */
  JF(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.cF == null) {
      return;
    }
    const identity = this.UE;
    if (program.PF === identity) {
      return;
    }
    gl.uniform1i(program.cF, identity);
    program.PF = identity;
  }
  /**
   * Destroys all GPU resources held by this strategy.
   * Should be called when the engine is being destroyed.
   */
  destroy() {
    const webglResourceRepository = this.c.webglResourceRepository;
    if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteTexture(this.__dataTextureUid);
      this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.TE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.TE);
      this.TE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.QE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.QE);
      this.QE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.RE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.RE);
      this.RE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }
  // $render(): void {}
};
export {
  WebGLStrategyWebGL2
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMU3RyYXRlZ3lXZWJHTDIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IEFuaW1hdGlvbkNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9BbmltYXRpb24vQW5pbWF0aW9uQ29tcG9uZW50JztcbmltcG9ydCB7IEJsZW5kU2hhcGVDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQmxlbmRTaGFwZS9CbGVuZFNoYXBlQ29tcG9uZW50JztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhQ29udHJvbGxlci9DYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQnO1xuaW1wb3J0IHsgTGlnaHRDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoL01lc2hDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaFJlbmRlcmVyQ29tcG9uZW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9NZXNoUmVuZGVyZXJDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgVHJhbnNmb3JtQ29tcG9uZW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL1RyYW5zZm9ybS9UcmFuc2Zvcm1Db21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9XZWxsS25vd25Db21wb25lbnRUSURzJztcbmltcG9ydCB7IENvbXBvbmVudCwgdHlwZSBNZW1iZXJJbmZvIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFBpeGVsRm9ybWF0IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9QaXhlbEZvcm1hdCc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc05hbWUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljcyc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljc0luZm8nO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSwgdHlwZSBTaGFkZXJUeXBlRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBUZXh0dXJlRm9ybWF0IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9UZXh0dXJlRm9ybWF0JztcbmltcG9ydCB7IFZlcnRleEF0dHJpYnV0ZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB0eXBlIHsgTWVzaCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZ2VvbWV0cnkvTWVzaCc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IFZlY3RvcjIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvVmVjdG9yMic7XG5pbXBvcnQgdHlwZSB7IFZlY3Rvck4gfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvVmVjdG9yTic7XG5pbXBvcnQgdHlwZSB7IEFjY2Vzc29yIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHR5cGUgeyBCdWZmZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBDR0FQSVN0cmF0ZWd5IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVN0cmF0ZWd5JztcbmltcG9ydCB7IHN1YnRyYWN0Qnl0ZVJhbmdlcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvbGlnaHRDbHVzdGVyL0xpZ2h0Q2x1c3RlckxheW91dCc7XG5pbXBvcnQgeyBpc1NraXBEcmF3aW5nIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJpbmdDb21tb25NZXRob2RzJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7XG4gIEJ5dGUsXG4gIENHQVBJUmVzb3VyY2VIYW5kbGUsXG4gIENvdW50LFxuICBJbmRleCxcbiAgSW5kZXhPZjRCeXRlcyxcbiAgSW5kZXhPZjE2Qnl0ZXMsXG4gIFByaW1pdGl2ZVVJRCxcbiAgV2ViR0xSZXNvdXJjZUhhbmRsZSxcbn0gZnJvbSAnLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBJbnN0YW5jZVNpZFRhYmxlIH0gZnJvbSAnLi9JbnN0YW5jZVNpZFRhYmxlJztcbmltcG9ydCB7XG4gIHR5cGUgRGVmZXJyZWRNdWx0aURyYXcsXG4gIGdldE11bHRpRHJhd1N0YXRlS2V5SWQsXG4gIGdldFByaW1pdGl2ZU1lc2hSZW5kZXJlckZpbmdlclByaW50SWQsXG4gIHR5cGUgTXVsdGlEcmF3UnVuUGxhbixcbiAgcGxhbk11bHRpRHJhd1J1bnNJbnRvLFxufSBmcm9tICcuL011bHRpRHJhdyc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlcmluZ0FyZ1dlYkdMIH0gZnJvbSAnLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdMQ29udGV4dFdyYXBwZXIgfSBmcm9tICcuL1dlYkdMQ29udGV4dFdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBTaGFkZXJTb3VyY2VzLCBXZWJHTFN0cmF0ZWd5IH0gZnJvbSAnLi9XZWJHTFN0cmF0ZWd5JztcbmltcG9ydCBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLCB7IHNldHVwU2hhZGVyUHJvZ3JhbSB9IGZyb20gJy4vV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZCc7XG5cbmRlY2xhcmUgY29uc3Qgc3BlY3RvcjogYW55O1xuXG4vKipcbiAqIFdlYkdMIHJlbmRlcmluZyBzdHJhdGVneSBpbXBsZW1lbnRhdGlvbiB0aGF0IHVzZXMgZGF0YSB0ZXh0dXJlcyBmb3Igc3RvcmluZyBzaGFkZXIgZGF0YS5cbiAqIFRoaXMgc3RyYXRlZ3kgc3RvcmVzIHVuaWZvcm0gZGF0YSBpbiB0ZXh0dXJlcyByYXRoZXIgdGhhbiB0cmFkaXRpb25hbCB1bmlmb3JtIHZhcmlhYmxlcyxcbiAqIGVuYWJsaW5nIHN1cHBvcnQgZm9yIGxhcmdlciBhbW91bnRzIG9mIGluc3RhbmNlIGRhdGEgYW5kIG1vcmUgZWZmaWNpZW50IGJhdGNoIHJlbmRlcmluZy5cbiAqXG4gKiBAcmVtYXJrc1xuICogVGhpcyBjbGFzcyBpbXBsZW1lbnRzIGJvdGggQ0dBUElTdHJhdGVneSBhbmQgV2ViR0xTdHJhdGVneSBpbnRlcmZhY2VzLCBwcm92aWRpbmdcbiAqIGEgY29tcGxldGUgcmVuZGVyaW5nIHBpcGVsaW5lIGZvciBXZWJHTCB3aXRoIGRhdGEgdGV4dHVyZSBvcHRpbWl6YXRpb24uXG4gKiBUaGUgc3RyYXRlZ3kgaXMgcGFydGljdWxhcmx5IHVzZWZ1bCBmb3IgcmVuZGVyaW5nIG1hbnkgaW5zdGFuY2VzIHdpdGggdW5pcXVlIHByb3BlcnRpZXMuXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHTFN0cmF0ZWd5V2ViR0wyIGltcGxlbWVudHMgQ0dBUElTdHJhdGVneSwgV2ViR0xTdHJhdGVneSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX2RhdGFUZXh0dXJlVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19kYXRhVUJPVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19sYXN0U2hhZGVyOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19sYXN0TWF0ZXJpYWw/OiBXZWFrUmVmPE1hdGVyaWFsPjtcbiAgcHJpdmF0ZSBfX2xhc3RNYXRlcmlhbFN0YXRlVmVyc2lvbiA9IC0xO1xuICBwcml2YXRlIF9fc2hhZGVyUHJvZ3JhbT86IFdlYkdMUHJvZ3JhbTtcbiAgcHJpdmF0ZSBfX2xhc3RSZW5kZXJQYXNzVGlja0NvdW50ID0gLTE7XG4gIC8qKlxuICAgKiAxIHdoZW4gZXZlcnkgbWVzaCBkcmF3biBpbiB0aGUgY3VycmVudCBwYXNzIHNob3dzIGFsbCBvZiBpdHMgaW5zdGFuY2VzLCB3aGljaCBsZXRzIHRoZVxuICAgKiB2ZXJ0ZXggc2hhZGVyIHNraXAgdGhlIHJlbWFwIHRleHR1cmUgZmV0Y2ggYW5kIHJlYWQgdGhlIFNJRCB0ZXhlbCBkaXJlY3RseS5cbiAgICovXG4gIHByaXZhdGUgX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkgPSAxO1xuICAvKiogUmV1c2VkIG51bWVyaWMgcnVuIHBsYW4gb2YgdGhlIGN1cnJlbnQgYnVja2V0IChubyBwZXItZnJhbWUgYWxsb2NhdGlvbikuICovXG4gIHByaXZhdGUgX19ydW5QbGFuOiBNdWx0aURyYXdSdW5QbGFuID0ge1xuICAgIHN0YXJ0czogbmV3IEludDMyQXJyYXkoMCksXG4gICAgY291bnRzOiBuZXcgSW50MzJBcnJheSgwKSxcbiAgICBrZXlzOiBuZXcgSW50MzJBcnJheSgwKSxcbiAgICBjb3VudDogMCxcbiAgfTtcbiAgLyoqIExheW91dCBvZiB0aGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgcmVnaW9ucyBpbnNpZGUgdGhlIGRhdGEgdGV4dHVyZS4gKi9cbiAgcHJpdmF0ZSBfX2RhdGFUZXh0dXJlV2lkdGggPSAwO1xuICBwcml2YXRlIF9faW5zdGFuY2VTaWRCYXNlUm93ID0gMDtcbiAgcHJpdmF0ZSBfX2luc3RhbmNlUmVtYXBCYXNlUm93ID0gMDtcbiAgcHJpdmF0ZSBfX2luc3RhbmNlU2lkQmFzZVZlYzQgPSAwO1xuICBwcml2YXRlIF9faW5zdGFuY2VSZW1hcEJhc2VWZWM0ID0gMDtcbiAgcHJpdmF0ZSBfX2luc3RhbmNlU2lkQ2FwYWNpdHkgPSAwO1xuICBwcml2YXRlIF9fbGlnaHRDb21wb25lbnRzPzogTGlnaHRDb21wb25lbnRbXTtcbiAgcHJpdmF0ZSBfX2N1cnJlbnRDb21wb25lbnRTSURzPzogVmVjdG9yTjtcbiAgLyoqIFByb2dyYW0gYW5kIHZhbHVlcyBvZiB0aGUgbGFzdCBjdXJyZW50Q29tcG9uZW50U0lEcyB1cGxvYWQsIHVzZWQgdG8gc2tpcCByZWR1bmRhbnQgdXBsb2Fkcy4gKi9cbiAgcHJpdmF0ZSBfX2xhc3RDb21wb25lbnRTSURzUHJvZ3JhbT86IFdlYkdMUHJvZ3JhbTtcbiAgcHJpdmF0ZSBfX2xhc3RVcGxvYWRlZENvbXBvbmVudFNJRHM/OiBGbG9hdDMyQXJyYXk7XG4gIHB1YmxpYyBfdG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YSA9IDA7XG4gIC8qKlxuICAgKiBUb3RhbCBieXRlIGxlbmd0aCBvZiB0aGUgR1BVVmVydGV4RGF0YSAobW9ycGggdGFyZ2V0KSBidWZmZXJzIHRoYXQgdGhlIGN1cnJlbnQgZGF0YSB0ZXh0dXJlXG4gICAqIGNvbnRhaW5zLiBUaGV5IGFyZSBhcHBlbmRlZCBhZnRlciB0aGUgaW5zdGFuY2UgZGF0YSwgc28gdGhlIHRleHR1cmUgaGFzIHRvIGJlIHJlY3JlYXRlZCB3aGVuXG4gICAqIGEgbWVzaCBzZXR1cCBhZGRzIG5ldyBvbmVzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2RhdGFUZXh0dXJlTW9ycGhEYXRhQnl0ZUxlbmd0aCA9IDA7XG5cbiAgcHJpdmF0ZSBfX3VuaWZvcm1Nb3JwaE9mZnNldHNUeXBlZEFycmF5PzogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX191bmlmb3JtTW9ycGhXZWlnaHRzVHlwZWRBcnJheT86IEZsb2F0MzJBcnJheTtcbiAgcHJpdmF0ZSBfX2lzUHJldmlvdXNNb3JwaFdlaWdodHNTZXR0bGVkID0gdHJ1ZTtcbiAgcHJpdmF0ZSBfX2xhc3RCbGVuZFNoYXBlQ29tcG9uZW50c1VwZGF0ZUNvdW50Rm9yV2VpZ2h0cyA9IC0xO1xuICBwcml2YXRlIF9fbGFzdE1vcnBoTWF4SW5kZXggPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0VG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YSA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0R3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQgPSAtMTtcblxuICBwcml2YXRlIF9fbGFzdE1vcnBoT2Zmc2V0c1VuaWZvcm1EYXRhU2l6ZSA9IC0xO1xuICBwcml2YXRlIF9fbGFzdE1vcnBoV2VpZ2h0c1VuaWZvcm1EYXRhU2l6ZSA9IC0xO1xuICBwcml2YXRlIF9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzID0gLTE7XG5cbiAgLyoqXG4gICAqIFByaXZhdGUgY29uc3RydWN0b3IgdG8gZW5mb3JjZSBzaW5nbGV0b24gcGF0dGVybi5cbiAgICogSW1tZWRpYXRlbHkgaW5pdGlhbGl6ZXMgX19jdXJyZW50Q29tcG9uZW50U0lEcyBmcm9tIHRoZSBlbmdpbmUncyBHbG9iYWxEYXRhUmVwb3NpdG9yeVxuICAgKiB0byBhdm9pZCBudWxsIHJlZmVyZW5jZSBlcnJvcnMgZHVyaW5nIHJlbmRlcmluZy5cbiAgICovXG4gIHByaXZhdGUgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIC8vIEluaXRpYWxpemUgX19jdXJyZW50Q29tcG9uZW50U0lEcyBpbW1lZGlhdGVseSB0byBwcmV2ZW50IG51bGwgcmVmZXJlbmNlIGVycm9yc1xuICAgIC8vIFRoaXMgbXVzdCBiZSBkb25lIGFmdGVyIEdsb2JhbERhdGFSZXBvc2l0b3J5LmluaXRpYWxpemUoKSBoYXMgYmVlbiBjYWxsZWQgaW4gRW5naW5lLmluaXQoKVxuICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyA9IHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ2N1cnJlbnRDb21wb25lbnRTSURzJywgMCk7XG4gIH1cblxuICAvKipcbiAgICogbWV0aG9kIGRlZmluaXRpb25zIGZvciBjb21wb25lbnQgZGF0YSBhY2Nlc3MgZm9yIGRhdGEgdGV4dHVyZS1iYXNlZCByZW5kZXJpbmcuXG4gICAqIFByb3ZpZGVzIEdMU0wgZnVuY3Rpb25zIGZvciBhY2Nlc3NpbmcgY29tcG9uZW50IGRhdGEgdGhyb3VnaCBkYXRhIHRleHR1cmVzLlxuICAgKiBAcGFyYW0gc2hhZGVyVHlwZSAtIFRoZSBzaGFkZXIgdHlwZSAoVmVydGV4U2hhZGVyIG9yIFBpeGVsU2hhZGVyKVxuICAgKiBAcmV0dXJucyBHTFNMIHNoYWRlciBjb2RlIHN0cmluZyBmb3IgdGhlIGNvbXBvbmVudCBkYXRhIGFjY2VzcyBtZXRob2QgZGVmaW5pdGlvbnNcbiAgICovXG4gIHN0YXRpYyBfX2dldENvbXBvbmVudERhdGFBY2Nlc3NNZXRob2REZWZpbml0aW9uc19kYXRhVGV4dHVyZShlbmdpbmU6IEVuZ2luZSwgc2hhZGVyVHlwZTogU2hhZGVyVHlwZUVudW0pIHtcbiAgICBsZXQgc3RyID0gJyc7XG4gICAgY29uc3QgbWVtYmVySW5mbyA9IENvbXBvbmVudC5nZXRNZW1iZXJJbmZvKGVuZ2luZSk7XG4gICAgbWVtYmVySW5mby5mb3JFYWNoKChtYXBNZW1iZXJOYW1lTWVtYmVySW5mbywgY29tcG9uZW50Q2xhc3MpID0+IHtcbiAgICAgIG1hcE1lbWJlck5hbWVNZW1iZXJJbmZvLmZvckVhY2goKG1lbWJlckluZm8sIG1lbWJlck5hbWUpID0+IHtcbiAgICAgICAgaWYgKG1lbWJlckluZm8uc2hhZGVyVHlwZSAhPT0gc2hhZGVyVHlwZSAmJiBtZW1iZXJJbmZvLnNoYWRlclR5cGUgIT09IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIpIHtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3ID0gQ29tcG9uZW50LmdldENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyhlbmdpbmUpLmdldChjb21wb25lbnRDbGFzcykgPz8gMTtcbiAgICAgICAgaWYgKENvbXBvc2l0aW9uVHlwZS5pc0FycmF5KG1lbWJlckluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgICAgIHByb2Nlc3NGb3JBcnJheVR5cGUobWVtYmVySW5mbywgY29tcG9uZW50Q2xhc3MsIG1lbWJlck5hbWUsIGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgcHJvY2Vzc0Zvck5vbkFycmF5VHlwZShtZW1iZXJJbmZvLCBjb21wb25lbnRDbGFzcywgbWVtYmVyTmFtZSwgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3KTtcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gc3RyO1xuXG4gICAgZnVuY3Rpb24gcHJvY2Vzc0ZvckFycmF5VHlwZShcbiAgICAgIG1lbWJlckluZm86IE1lbWJlckluZm8sXG4gICAgICBjb21wb25lbnRDbGFzczogdHlwZW9mIENvbXBvbmVudCxcbiAgICAgIG1lbWJlck5hbWU6IHN0cmluZyxcbiAgICAgIGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldzogbnVtYmVyXG4gICAgKSB7XG4gICAgICBsZXQgdHlwZVN0ciA9ICcnO1xuICAgICAgbGV0IGZldGNoVHlwZVN0ciA9ICcnO1xuICAgICAgc3dpdGNoIChtZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZSkge1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWM0QXJyYXk6XG4gICAgICAgICAgdHlwZVN0ciA9ICd2ZWM0JztcbiAgICAgICAgICBmZXRjaFR5cGVTdHIgPSAnZmV0Y2hWZWM0JztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0NEFycmF5OlxuICAgICAgICAgIHR5cGVTdHIgPSAnbWF0NCc7XG4gICAgICAgICAgZmV0Y2hUeXBlU3RyID0gJ2ZldGNoTWF0NCc7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDR4M0FycmF5OlxuICAgICAgICAgIHR5cGVTdHIgPSAnbWF0NHgzJztcbiAgICAgICAgICBmZXRjaFR5cGVTdHIgPSAnZmV0Y2hNYXQ0eDMnO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgVW5zdXBwb3J0ZWQgY29tcG9zaXRpb24gdHlwZTogJHttZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZS5zdHJ9YCk7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHZlYzRTaXplT2ZQcm9wZXJ0eTogSW5kZXhPZjE2Qnl0ZXMgPSBtZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZS5nZXRWZWM0U2l6ZU9mUHJvcGVydHkoKTtcblxuICAgICAgaWYgKG1lbWJlckluZm8uaXNWYXJpYWJsZUxlbmd0aCA9PT0gdHJ1ZSkge1xuICAgICAgICAvLyBFYWNoIGluc3RhbmNlIGhhcyBpdHMgb3duIGNodW5rLiBJdHMgbG9jYXRpb24gaXMgc3RvcmVkIGluIHRoZSBgJHttZW1iZXJOYW1lfUxvY2F0aW9uYCBtZW1iZXIsXG4gICAgICAgIC8vIHdob3NlIGdldHRlciBpcyBnZW5lcmF0ZWQgYmVmb3JlIHRoaXMgb25lIChpdCBpcyByZWdpc3RlcmVkIGJlZm9yZSB0aGUgdmFyaWFibGUtbGVuZ3RoIG1lbWJlcikuXG4gICAgICAgIGNvbnN0IHJhZGl4ID0gQ29tcG9uZW50Ll92YXJpYWJsZUxlbmd0aExvY2F0aW9uUmFkaXg7XG4gICAgICAgIHN0ciArPSBgXG4gICR7dHlwZVN0cn0gZ2V0XyR7bWVtYmVyTmFtZX0odWludCBpbnN0YW5jZUlkLCB1aW50IGlkeE9mQXJyYXkpIHtcbiAgICB2ZWM0IGxvY2F0aW9uID0gZ2V0XyR7Q29tcG9uZW50Ll9nZXRWYXJpYWJsZUxlbmd0aExvY2F0aW9uTWVtYmVyTmFtZShtZW1iZXJOYW1lKX0oaW5zdGFuY2VJZCk7XG4gICAgaW50IGluZGV4ID0gaW50KGxvY2F0aW9uLngpICogJHtyYWRpeH0gKyBpbnQobG9jYXRpb24ueSkgKyAke3ZlYzRTaXplT2ZQcm9wZXJ0eX0gKiBpbnQoaWR4T2ZBcnJheSk7XG4gICAgJHt0eXBlU3RyfSB2YWx1ZSA9ICR7ZmV0Y2hUeXBlU3RyfShpbmRleCk7XG4gICAgcmV0dXJuIHZhbHVlO1xuICB9XG5gO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGxvY2F0aW9uT2Zmc2V0c192ZWM0X2lkeCA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoXG4gICAgICAgIGVuZ2luZSxcbiAgICAgICAgY29tcG9uZW50Q2xhc3MsXG4gICAgICAgIG1lbWJlck5hbWVcbiAgICAgICk7XG4gICAgICBjb25zdCBhcnJheUxlbmd0aE1hcCA9IENvbXBvbmVudC5nZXRBcnJheUxlbmd0aE9mTWVtYmVyKGVuZ2luZSkuZ2V0KGNvbXBvbmVudENsYXNzKSA/PyBuZXcgTWFwPHN0cmluZywgbnVtYmVyPigpO1xuICAgICAgY29uc3QgYXJyYXlMZW5ndGggPSBhcnJheUxlbmd0aE1hcC5nZXQobWVtYmVyTmFtZSkgPz8gMDtcbiAgICAgIGNvbnN0IGFycmF5TGVuZ3RoU3RyID0gYGludCBhcnJheUxlbmd0aCA9ICR7YXJyYXlMZW5ndGh9O2A7XG4gICAgICAvLyBUaGUgb2Zmc2V0cyBvZiB0aGUgYnVmZmVyIHZpZXdzIGFyZSBhIGNvbXBpbGUtdGltZSBjb25zdGFudC4gVGhleSBtdXN0IGJlIGRlY2xhcmVkIGF0IGdsb2JhbCBzY29wZTogYSBsb2NhbFxuICAgICAgLy8gYXJyYXkgaW5pdGlhbGl6ZXIgcnVucyBvbiBldmVyeSBjYWxsLCB3aGljaCBpcyBleHBlbnNpdmUgd2hlbiBhIHNjZW5lIGhhcyBtYW55IGNvbXBvbmVudHMgb2YgdGhlIGNsYXNzXG4gICAgICAvLyAodGhlIHRhYmxlIGhhcyBvbmUgZW50cnkgcGVyIGJ1ZmZlciB2aWV3LCBpLmUuIHBlciBjYW1lcmEgZm9yIGNhbWVyYUNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyAxKS5cbiAgICAgIGNvbnN0IGluZGljZXNOYW1lID0gYHJuSW5kaWNlc18ke21lbWJlck5hbWV9YDtcbiAgICAgIGNvbnN0IGluZGV4U3RyID0gYGludCBpbmRleCA9ICR7aW5kaWNlc05hbWV9W2luc3RhbmNlSWRPZkJ1ZmZlclZpZXdzXSArIGludChpbnN0YW5jZUlkSW5CdWZmZXJWaWV3KSAqICR7dmVjNFNpemVPZlByb3BlcnR5fSAqIGFycmF5TGVuZ3RoICsgJHt2ZWM0U2l6ZU9mUHJvcGVydHl9ICogaW50KGlkeE9mQXJyYXkpO2A7IC8vIHZlYzRfaWR4XG4gICAgICBsZXQgY29udmVyc2lvblN0ciA9ICcnO1xuICAgICAgaWYgKG1lbWJlckluZm8uY29udmVydFRvQm9vbCkge1xuICAgICAgICBjb252ZXJzaW9uU3RyID0gJ3JldHVybiAodmFsdWUgPiAwLjUpID8gdHJ1ZSA6IGZhbHNlOyc7XG4gICAgICB9XG4gICAgICBzdHIgKz0gYFxuICBjb25zdCBpbnQgJHtpbmRpY2VzTmFtZX1bJHtsb2NhdGlvbk9mZnNldHNfdmVjNF9pZHgubGVuZ3RofV0gPSBpbnRbJHtsb2NhdGlvbk9mZnNldHNfdmVjNF9pZHgubGVuZ3RofV0oJHtsb2NhdGlvbk9mZnNldHNfdmVjNF9pZHguam9pbignLCAnKX0pO1xuICAke21lbWJlckluZm8uY29udmVydFRvQm9vbCA/ICdib29sJyA6IHR5cGVTdHJ9IGdldF8ke21lbWJlck5hbWV9KHVpbnQgaW5zdGFuY2VJZCwgdWludCBpZHhPZkFycmF5KSB7XG4gICAgdWludCBpbnN0YW5jZUlkT2ZCdWZmZXJWaWV3cyA9IGluc3RhbmNlSWQgLyAke2NvbXBvbmVudENvdW50UGVyQnVmZmVyVmlld311O1xuICAgIHVpbnQgaW5zdGFuY2VJZEluQnVmZmVyVmlldyA9IGluc3RhbmNlSWQgJSAke2NvbXBvbmVudENvdW50UGVyQnVmZmVyVmlld311O1xuICAgICR7YXJyYXlMZW5ndGhTdHJ9XG4gICAgJHtpbmRleFN0cn1cbiAgICAke3R5cGVTdHJ9IHZhbHVlID0gJHtmZXRjaFR5cGVTdHJ9KGluZGV4KTtcbiAgICAke21lbWJlckluZm8uY29udmVydFRvQm9vbCA/IGNvbnZlcnNpb25TdHIgOiAncmV0dXJuIHZhbHVlOyd9XG4gIH1cbmA7XG4gICAgfVxuICAgIGZ1bmN0aW9uIHByb2Nlc3NGb3JOb25BcnJheVR5cGUoXG4gICAgICBtZW1iZXJJbmZvOiBNZW1iZXJJbmZvLFxuICAgICAgY29tcG9uZW50Q2xhc3M6IHR5cGVvZiBDb21wb25lbnQsXG4gICAgICBtZW1iZXJOYW1lOiBzdHJpbmcsXG4gICAgICBjb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXc6IG51bWJlclxuICAgICkge1xuICAgICAgbGV0IHR5cGVTdHIgPSAnJztcbiAgICAgIGxldCBmZXRjaFR5cGVTdHIgPSAnJztcbiAgICAgIHN3aXRjaCAobWVtYmVySW5mby5jb21wb3NpdGlvblR5cGUpIHtcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0NDpcbiAgICAgICAgICB0eXBlU3RyID0gJ21hdDQnO1xuICAgICAgICAgIGZldGNoVHlwZVN0ciA9ICdmZXRjaE1hdDQnO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQzOlxuICAgICAgICAgIHR5cGVTdHIgPSAnbWF0Myc7XG4gICAgICAgICAgZmV0Y2hUeXBlU3RyID0gJ2ZldGNoTWF0M05vMTZCeXRlc0FsaWduZWQnO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWM0OlxuICAgICAgICAgIHR5cGVTdHIgPSAndmVjNCc7XG4gICAgICAgICAgZmV0Y2hUeXBlU3RyID0gJ2ZldGNoVmVjNCc7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzM6XG4gICAgICAgICAgdHlwZVN0ciA9ICd2ZWMzJztcbiAgICAgICAgICBmZXRjaFR5cGVTdHIgPSAnZmV0Y2hWZWMzTm8xNkJ5dGVzQWxpZ25lZCc7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlNjYWxhcjpcbiAgICAgICAgICB0eXBlU3RyID0gJ2Zsb2F0JztcbiAgICAgICAgICBmZXRjaFR5cGVTdHIgPSAnZmV0Y2hTY2FsYXJObzE2Qnl0ZXNBbGlnbmVkJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgZGVmYXVsdDpcbiAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYFVuc3VwcG9ydGVkIGNvbXBvc2l0aW9uIHR5cGU6ICR7bWVtYmVySW5mby5jb21wb3NpdGlvblR5cGUuc3RyfWApO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBsb2NhdGlvbk9mZnNldHNfdmVjNF9pZHggPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KFxuICAgICAgICBlbmdpbmUsXG4gICAgICAgIGNvbXBvbmVudENsYXNzLFxuICAgICAgICBtZW1iZXJOYW1lXG4gICAgICApO1xuICAgICAgY29uc3QgaW5kaWNlc05hbWUgPSBgcm5JbmRpY2VzXyR7bWVtYmVyTmFtZX1gO1xuICAgICAgbGV0IGluZGV4U3RyID0gJyc7XG4gICAgICBzd2l0Y2ggKG1lbWJlckluZm8uY29tcG9zaXRpb25UeXBlKSB7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDQ6XG4gICAgICAgICAgaW5kZXhTdHIgPSBgaW50IGluZGV4ID0gJHtpbmRpY2VzTmFtZX1baW5zdGFuY2VJZE9mQnVmZmVyVmlld3NdICsgNCAqIGludChpbnN0YW5jZUlkSW5CdWZmZXJWaWV3KTtgOyAvLyB2ZWM0X2lkeFxuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQzOlxuICAgICAgICAgIGluZGV4U3RyID0gYGludCBpbmRleCA9ICR7aW5kaWNlc05hbWV9W2luc3RhbmNlSWRPZkJ1ZmZlclZpZXdzXSAqIDQgKyA5ICogaW50KGluc3RhbmNlSWRJbkJ1ZmZlclZpZXcpO2A7IC8vIHNjYWxhcl9pZHhcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjNDpcbiAgICAgICAgICBpbmRleFN0ciA9IGBpbnQgaW5kZXggPSAke2luZGljZXNOYW1lfVtpbnN0YW5jZUlkT2ZCdWZmZXJWaWV3c10gKyAxICogaW50KGluc3RhbmNlSWRJbkJ1ZmZlclZpZXcpO2A7IC8vIHZlYzRfaWR4XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzM6XG4gICAgICAgICAgaW5kZXhTdHIgPSBgaW50IGluZGV4ID0gJHtpbmRpY2VzTmFtZX1baW5zdGFuY2VJZE9mQnVmZmVyVmlld3NdICogNCArIDMgKiBpbnQoaW5zdGFuY2VJZEluQnVmZmVyVmlldyk7YDsgLy8gc2NhbGFyX2lkeFxuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5TY2FsYXI6XG4gICAgICAgICAgaW5kZXhTdHIgPSBgaW50IGluZGV4ID0gJHtpbmRpY2VzTmFtZX1baW5zdGFuY2VJZE9mQnVmZmVyVmlld3NdICogNCArIDEgKiBpbnQoaW5zdGFuY2VJZEluQnVmZmVyVmlldyk7YDsgLy8gc2NhbGFyX2lkeFxuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgVW5zdXBwb3J0ZWQgY29tcG9zaXRpb24gdHlwZTogJHttZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZS5zdHJ9YCk7XG4gICAgICB9XG4gICAgICBsZXQgY29udmVyc2lvblN0ciA9ICcnO1xuICAgICAgaWYgKG1lbWJlckluZm8uY29udmVydFRvQm9vbCkge1xuICAgICAgICBjb252ZXJzaW9uU3RyID0gJ3JldHVybiAodmFsdWUgPiAwLjUpID8gdHJ1ZSA6IGZhbHNlOyc7XG4gICAgICB9XG4gICAgICAvLyBHbG9iYWwgY29uc3QsIGZvciB0aGUgc2FtZSByZWFzb24gYXMgaW4gcHJvY2Vzc0ZvckFycmF5VHlwZS5cbiAgICAgIHN0ciArPSBgXG4gIGNvbnN0IGludCAke2luZGljZXNOYW1lfVske2xvY2F0aW9uT2Zmc2V0c192ZWM0X2lkeC5sZW5ndGh9XSA9IGludFske2xvY2F0aW9uT2Zmc2V0c192ZWM0X2lkeC5sZW5ndGh9XSgke2xvY2F0aW9uT2Zmc2V0c192ZWM0X2lkeC5qb2luKCcsICcpfSk7XG4gICR7bWVtYmVySW5mby5jb252ZXJ0VG9Cb29sID8gJ2Jvb2wnIDogdHlwZVN0cn0gZ2V0XyR7bWVtYmVyTmFtZX0odWludCBpbnN0YW5jZUlkKSB7XG4gICAgdWludCBpbnN0YW5jZUlkT2ZCdWZmZXJWaWV3cyA9IGluc3RhbmNlSWQgLyAke2NvbXBvbmVudENvdW50UGVyQnVmZmVyVmlld311O1xuICAgIHVpbnQgaW5zdGFuY2VJZEluQnVmZmVyVmlldyA9IGluc3RhbmNlSWQgJSAke2NvbXBvbmVudENvdW50UGVyQnVmZmVyVmlld311O1xuICAgICR7aW5kZXhTdHJ9XG4gICAgJHt0eXBlU3RyfSB2YWx1ZSA9ICR7ZmV0Y2hUeXBlU3RyfShpbmRleCk7XG4gICAgJHttZW1iZXJJbmZvLmNvbnZlcnRUb0Jvb2wgPyBjb252ZXJzaW9uU3RyIDogJ3JldHVybiB2YWx1ZTsnfVxuICB9XG5gO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0TW9ycGhlZFBvc2l0aW9uR2V0dGVyKGVuZ2luZTogRW5naW5lKTogc3RyaW5nIHtcbiAgICBjb25zdCBtb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVycyA9IFByaW1pdGl2ZS5nZXRNb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVycygpO1xuICAgIGNvbnN0IG1vcnBoVW5pZm9ybURhdGFUYXJnZXROdW1iZXJzU3RyID0gYFxuICAgIGNvbnN0IGludCBybk1vcnBoVW5pZm9ybURhdGFUYXJnZXROdW1iZXJzWyR7bW9ycGhVbmlmb3JtRGF0YVRhcmdldE51bWJlcnMubGVuZ3RofV0gPSBpbnRbJHttb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVycy5sZW5ndGh9XSgke21vcnBoVW5pZm9ybURhdGFUYXJnZXROdW1iZXJzLmpvaW4oJywgJyl9KTtcbiAgICBgO1xuICAgIGNvbnN0IG1vcnBoVW5pZm9ybURhdGFPZmZzZXRzID0gUHJpbWl0aXZlLmdldE1vcnBoVW5pZm9ybURhdGFPZmZzZXRzKCk7XG4gICAgY29uc3QgbW9ycGhVbmlmb3JtRGF0YU9mZnNldHNTdHIgPSBgXG4gICAgY29uc3QgaW50IHJuTW9ycGhVbmlmb3JtRGF0YU9mZnNldHNbJHttb3JwaFVuaWZvcm1EYXRhT2Zmc2V0cy5sZW5ndGh9XSA9IGludFske21vcnBoVW5pZm9ybURhdGFPZmZzZXRzLmxlbmd0aH1dKCR7bW9ycGhVbmlmb3JtRGF0YU9mZnNldHMuam9pbignLCAnKX0pO1xuICAgIGA7XG4gICAgY29uc3QgYmxlbmRTaGFwZVVuaWZvcm1EYXRhT2Zmc2V0cyA9IEJsZW5kU2hhcGVDb21wb25lbnQuZ2V0T2Zmc2V0c0luVW5pZm9ybShlbmdpbmUpO1xuICAgIGNvbnN0IGJsZW5kU2hhcGVVbmlmb3JtRGF0YU9mZnNldHNTdHIgPSBgXG4gICAgY29uc3QgaW50IHJuQmxlbmRTaGFwZVVuaWZvcm1EYXRhT2Zmc2V0c1ske2JsZW5kU2hhcGVVbmlmb3JtRGF0YU9mZnNldHMubGVuZ3RofV0gPSBpbnRbJHtibGVuZFNoYXBlVW5pZm9ybURhdGFPZmZzZXRzLmxlbmd0aH1dKCR7YmxlbmRTaGFwZVVuaWZvcm1EYXRhT2Zmc2V0cy5qb2luKCcsICcpfSk7XG4gICAgYDtcblxuICAgIC8vIFRoZSBtb3JwaGVkIHBvc2l0aW9uIHdpdGggdGhlIHdlaWdodHMgb2YgdGhlIHByZXZpb3VzIGZyYW1lIChtb3Rpb24gdmVjdG9ycyBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nKS5cbiAgICBjb25zdCBwcmV2aW91c01vcnBoZWRQb3NpdGlvblN0ciA9IGVuZ2luZS5faXNQcmV2aW91c01vcnBoV2VpZ2h0c0VuYWJsZWRcbiAgICAgID8gYFxuICAgICAgdmVjMyBnZXRfcHJldmlvdXNNb3JwaGVkUG9zaXRpb24odWludCB2ZXJ0ZXhJZCwgdmVjMyBiYXNlUG9zaXRpb24sIHVpbnQgYmxlbmRTaGFwZUNvbXBvbmVudFNJRCkge1xuICAgICAgICBpbnQgY3VycmVudFByaW1pdGl2ZUlkeCA9IHVfY3VycmVudFByaW1pdGl2ZUlkeDtcbiAgICAgICAgaW50IG9mZnNldEluVW5pZm9ybSA9IHJuTW9ycGhVbmlmb3JtRGF0YU9mZnNldHNbY3VycmVudFByaW1pdGl2ZUlkeF07XG4gICAgICAgIGludCBvZmZzZXRJblVuaWZvcm0yID0gcm5CbGVuZFNoYXBlVW5pZm9ybURhdGFPZmZzZXRzW2JsZW5kU2hhcGVDb21wb25lbnRTSURdICsgJHtCbGVuZFNoYXBlQ29tcG9uZW50Ll9nZXRQcmV2aW91c01vcnBoV2VpZ2h0c09mZnNldChlbmdpbmUpfTtcbiAgICAgICAgdmVjMyBwb3NpdGlvbiA9IGJhc2VQb3NpdGlvbjtcbiAgICAgICAgaW50IHNjYWxhcl9pZHggPSAzICogaW50KHZlcnRleElkKTtcbiAgICAgICAgZm9yIChpbnQgaT0wOyBpPHJuTW9ycGhVbmlmb3JtRGF0YVRhcmdldE51bWJlcnNbY3VycmVudFByaW1pdGl2ZUlkeF07IGkrKykge1xuICAgICAgICAgIGludCBpZHggPSBvZmZzZXRJblVuaWZvcm0gKyBpO1xuICAgICAgICAgIGl2ZWM0IG9mZnNldHMgPSB1bmlmb3JtTW9ycGhPZmZzZXRzLmRhdGFbIGlkeCAvIDRdO1xuICAgICAgICAgIGludCBvZmZzZXRQb3NpdGlvbiA9IG9mZnNldHNbaWR4ICUgNF07XG4gICAgICAgICAgaW50IGJhc2VQb3NJbjRieXRlcyA9IG9mZnNldFBvc2l0aW9uICogNCArIHNjYWxhcl9pZHg7XG4gICAgICAgICAgdmVjMyBhZGRQb3MgPSBmZXRjaFZlYzNObzE2Qnl0ZXNBbGlnbmVkKGJhc2VQb3NJbjRieXRlcyk7XG4gICAgICAgICAgaW50IGlkeDIgPSBvZmZzZXRJblVuaWZvcm0yICsgaTtcbiAgICAgICAgICB2ZWM0IG1vcnBoV2VpZ2h0cyA9IHVuaWZvcm1Nb3JwaFdlaWdodHMuZGF0YVsgaWR4MiAvIDRdO1xuICAgICAgICAgIHBvc2l0aW9uICs9IGFkZFBvcyAqIG1vcnBoV2VpZ2h0c1tpZHgyICUgNF07XG4gICAgICAgIH1cbiAgICAgICAgcmV0dXJuIHBvc2l0aW9uO1xuICAgICAgfWBcbiAgICAgIDogJyc7XG4gICAgY29uc3QgbW9ycGhpbmdTdHIgPSBgXG4gICAgI2lmZGVmIFJOX0lTX1ZFUlRFWF9TSEFERVJcbiAgICAgICNpZmRlZiBSTl9JU19NT1JQSElOR1xuICAgICAgJHttb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVyc1N0cn1cbiAgICAgICR7bW9ycGhVbmlmb3JtRGF0YU9mZnNldHNTdHJ9XG4gICAgICAke2JsZW5kU2hhcGVVbmlmb3JtRGF0YU9mZnNldHNTdHJ9XG4gICAgICB2ZWMzIGdldF9wb3NpdGlvbih1aW50IHZlcnRleElkLCB2ZWMzIGJhc2VQb3NpdGlvbiwgdWludCBibGVuZFNoYXBlQ29tcG9uZW50U0lEKSB7XG4gICAgICAgIGludCBjdXJyZW50UHJpbWl0aXZlSWR4ID0gdV9jdXJyZW50UHJpbWl0aXZlSWR4O1xuICAgICAgICBpbnQgb2Zmc2V0SW5Vbmlmb3JtID0gcm5Nb3JwaFVuaWZvcm1EYXRhT2Zmc2V0c1tjdXJyZW50UHJpbWl0aXZlSWR4XTtcbiAgICAgICAgaW50IG9mZnNldEluVW5pZm9ybTIgPSBybkJsZW5kU2hhcGVVbmlmb3JtRGF0YU9mZnNldHNbYmxlbmRTaGFwZUNvbXBvbmVudFNJRF07XG4gICAgICAgIHZlYzMgcG9zaXRpb24gPSBiYXNlUG9zaXRpb247XG4gICAgICAgIGludCBzY2FsYXJfaWR4ID0gMyAqIGludCh2ZXJ0ZXhJZCk7XG4gICAgICAgIGZvciAoaW50IGk9MDsgaTxybk1vcnBoVW5pZm9ybURhdGFUYXJnZXROdW1iZXJzW2N1cnJlbnRQcmltaXRpdmVJZHhdOyBpKyspIHtcbiAgICAgICAgICBpbnQgaWR4ID0gb2Zmc2V0SW5Vbmlmb3JtICsgaTtcbiAgICAgICAgICBpdmVjNCBvZmZzZXRzID0gdW5pZm9ybU1vcnBoT2Zmc2V0cy5kYXRhWyBpZHggLyA0XTtcbiAgICAgICAgICBpbnQgb2Zmc2V0UG9zaXRpb24gPSBvZmZzZXRzW2lkeCAlIDRdO1xuXG4gICAgICAgICAgaW50IGJhc2VQb3NJbjRieXRlcyA9IG9mZnNldFBvc2l0aW9uICogNCArIHNjYWxhcl9pZHg7XG4gICAgICAgICAgdmVjMyBhZGRQb3MgPSBmZXRjaFZlYzNObzE2Qnl0ZXNBbGlnbmVkKGJhc2VQb3NJbjRieXRlcyk7XG5cbiAgICAgICAgICBpbnQgaWR4MiA9IG9mZnNldEluVW5pZm9ybTIgKyBpO1xuICAgICAgICAgIHZlYzQgbW9ycGhXZWlnaHRzID0gdW5pZm9ybU1vcnBoV2VpZ2h0cy5kYXRhWyBpZHgyIC8gNF07XG4gICAgICAgICAgZmxvYXQgbW9ycGhXZWlnaHQgPSBtb3JwaFdlaWdodHNbaWR4MiAlIDRdO1xuXG4gICAgICAgICAgcG9zaXRpb24gKz0gYWRkUG9zICogbW9ycGhXZWlnaHQ7XG4gICAgICAgIH1cblxuICAgICAgICByZXR1cm4gcG9zaXRpb247XG4gICAgICB9XG4gICAgICAke3ByZXZpb3VzTW9ycGhlZFBvc2l0aW9uU3RyfVxuICAgICAgI2VuZGlmXG4gICAgI2VuZGlmXG4gICAgYDtcblxuICAgIHJldHVybiBtb3JwaGluZ1N0cjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIGEgc2hhZGVyIHByb2dyYW0gZm9yIHRoZSBzcGVjaWZpZWQgbWF0ZXJpYWwgYW5kIHByaW1pdGl2ZS5cbiAgICogVGhpcyBtZXRob2QgY3JlYXRlcyBhbmQgY29uZmlndXJlcyB0aGUgY29tcGxldGUgc2hhZGVyIHByb2dyYW0gaW5jbHVkaW5nXG4gICAqIHVuaWZvcm0gbG9jYXRpb25zIGFuZCBkYXRhIHRleHR1cmUtc3BlY2lmaWMgc2hhZGVyIGRlZmluaXRpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgdGhhdCByZXF1aXJlcyBzaGFkZXIgc2V0dXBcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgZ2VvbWV0cnkgdGhhdCB3aWxsIHVzZSB0aGlzIHNoYWRlclxuICAgKiBAcmV0dXJucyBUaGUgcmVzb3VyY2UgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIG9yIHJldHJpZXZlZCBzaGFkZXIgcHJvZ3JhbVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzOlxuICAgKiAtIENyZWF0aW5nIHRoZSBXZWJHTCBzaGFkZXIgcHJvZ3JhbSB3aXRoIGRhdGEgdGV4dHVyZSBtZXRob2QgZGVmaW5pdGlvbnNcbiAgICogLSBTZXR0aW5nIHVwIGJhc2ljIHVuaWZvcm0gbG9jYXRpb25zIGZvciB0aGUgbWF0ZXJpYWxcbiAgICogLSBDb25maWd1cmluZyBtYXRlcmlhbCBub2RlIHVuaWZvcm0gbG9jYXRpb25zXG4gICAqIC0gU2V0dGluZyB1cCBhZGRpdGlvbmFsIHVuaWZvcm0gbG9jYXRpb25zIGZvciBwb2ludCBzcHJpdGVzXG4gICAqIC0gQ29uZmlndXJpbmcgZGF0YSB0ZXh0dXJlLXNwZWNpZmljIHVuaWZvcm0gbG9jYXRpb25zXG4gICAqL1xuICBwdWJsaWMgc2V0dXBTaGFkZXJGb3JNYXRlcmlhbChtYXRlcmlhbDogTWF0ZXJpYWwsIHByaW1pdGl2ZTogUHJpbWl0aXZlKTogQ0dBUElSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IF9nbHcgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciE7XG5cbiAgICBjb25zdCBbcHJvZ3JhbVVpZCwgbmV3T25lXSA9IG1hdGVyaWFsLl9jcmVhdGVQcm9ncmFtV2ViR0woXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgV2ViR0xTdHJhdGVneVdlYkdMMi5fX2dldENvbXBvbmVudERhdGFBY2Nlc3NNZXRob2REZWZpbml0aW9uc19kYXRhVGV4dHVyZSh0aGlzLl9fZW5naW5lLCBTaGFkZXJUeXBlLlZlcnRleFNoYWRlciksXG4gICAgICBXZWJHTFN0cmF0ZWd5V2ViR0wyLl9fZ2V0Q29tcG9uZW50RGF0YUFjY2Vzc01ldGhvZERlZmluaXRpb25zX2RhdGFUZXh0dXJlKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIpLFxuICAgICAgV2ViR0xTdHJhdGVneVdlYkdMMi5fX2dldFNoYWRlclByb3BlcnR5T2ZHbG9iYWxEYXRhUmVwb3NpdG9yeSxcbiAgICAgIFdlYkdMU3RyYXRlZ3lXZWJHTDIuX19nZXRTaGFkZXJQcm9wZXJ0eU9mTWF0ZXJpYWwsXG4gICAgICBXZWJHTFN0cmF0ZWd5V2ViR0wyLl9fZ2V0TW9ycGhlZFBvc2l0aW9uR2V0dGVyKHRoaXMuX19lbmdpbmUpLFxuICAgICAgcHJpbWl0aXZlXG4gICAgKTtcblxuICAgIGlmIChuZXdPbmUpIHtcbiAgICAgIG1hdGVyaWFsLl9zZXR1cEJhc2ljVW5pZm9ybXNMb2NhdGlvbnMocHJpbWl0aXZlKTtcblxuICAgICAgbWF0ZXJpYWwuX3NldFVuaWZvcm1Mb2NhdGlvbnNPZk1hdGVyaWFsTm9kZXMocHJpbWl0aXZlKTtcblxuICAgICAgbWF0ZXJpYWwuX3NldHVwQWRkaXRpb25hbFVuaWZvcm1Mb2NhdGlvbnMoXG4gICAgICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QuZ2V0UG9pbnRTcHJpdGVTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkoKSxcbiAgICAgICAgcHJpbWl0aXZlXG4gICAgICApO1xuXG4gICAgICB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5Ll9zZXRVbmlmb3JtTG9jYXRpb25zRm9yV2ViR0wyTW9kZU9ubHkobWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpKTtcblxuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuc2V0VW5pZm9ybUJsb2NrQmluZGluZ0Zvck1vcnBoT2Zmc2V0c0FuZFdlaWdodHMoXG4gICAgICAgIHByb2dyYW1VaWQsXG4gICAgICAgIHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkLFxuICAgICAgICB0aGlzLl9fbW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlclVpZFxuICAgICAgKTtcbiAgICB9XG5cbiAgICByZXR1cm4gcHJvZ3JhbVVpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZS1lc3RhYmxpc2hlcyBhIHNoYWRlciBwcm9ncmFtIGZvciBhIG1hdGVyaWFsIHVzaW5nIHVwZGF0ZWQgc2hhZGVyIHNvdXJjZXMuXG4gICAqIFRoaXMgbWV0aG9kIGlzIHR5cGljYWxseSBjYWxsZWQgYnkgZGVidWdnaW5nIHRvb2xzIGxpa2UgU3BlY3Rvci5qcyB3aGVuXG4gICAqIHNoYWRlciBzb3VyY2VzIGFyZSBtb2RpZmllZCBhdCBydW50aW1lIGZvciBpbnNwZWN0aW9uIG9yIGRlYnVnZ2luZy5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHdob3NlIHNoYWRlciBuZWVkcyB0byBiZSByZS1zZXR1cFxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBnZW9tZXRyeSBhc3NvY2lhdGVkIHdpdGggdGhlIHNoYWRlclxuICAgKiBAcGFyYW0gdXBkYXRlZFNoYWRlclNvdXJjZXMgLSBUaGUgbW9kaWZpZWQgc2hhZGVyIHNvdXJjZSBjb2RlXG4gICAqIEBwYXJhbSBvbkVycm9yIC0gQ2FsbGJhY2sgZnVuY3Rpb24gdG8gaGFuZGxlIGNvbXBpbGF0aW9uIG9yIGxpbmtpbmcgZXJyb3JzXG4gICAqIEByZXR1cm5zIFRoZSByZXNvdXJjZSBoYW5kbGUgb2YgdGhlIHVwZGF0ZWQgc2hhZGVyIHByb2dyYW0sIG9yIEludmFsaWRDR0FQSVJlc291cmNlVWlkIG9uIGZhaWx1cmVcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgdGhlIHNhbWUgc2V0dXAgYXMgc2V0dXBTaGFkZXJGb3JNYXRlcmlhbCBidXQgdXNlc1xuICAgKiBleHRlcm5hbGx5IHByb3ZpZGVkIHNoYWRlciBzb3VyY2VzIGluc3RlYWQgb2YgZ2VuZXJhdGluZyB0aGVtLiBJdCdzIHByaW1hcmlseVxuICAgKiB1c2VkIGZvciBkZWJ1Z2dpbmcgd29ya2Zsb3dzIHdoZXJlIHNoYWRlcnMgYXJlIG1vZGlmaWVkIGF0IHJ1bnRpbWUuXG4gICAqL1xuICBwdWJsaWMgX3JlU2V0dXBTaGFkZXJGb3JNYXRlcmlhbEJ5U3BlY3RvcihcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgdXBkYXRlZFNoYWRlclNvdXJjZXM6IFNoYWRlclNvdXJjZXMsXG4gICAgb25FcnJvcjogKG1lc3NhZ2U6IHN0cmluZykgPT4gdm9pZFxuICApOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBbcHJvZ3JhbVVpZCwgbmV3T25lXSA9IG1hdGVyaWFsLl9jcmVhdGVQcm9ncmFtQnlVcGRhdGVkU291cmNlcyh1cGRhdGVkU2hhZGVyU291cmNlcywgcHJpbWl0aXZlLCBvbkVycm9yKTtcbiAgICBpZiAocHJvZ3JhbVVpZCA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIHJldHVybiBwcm9ncmFtVWlkO1xuICAgIH1cblxuICAgIGlmIChuZXdPbmUpIHtcbiAgICAgIG1hdGVyaWFsLl9zZXR1cEJhc2ljVW5pZm9ybXNMb2NhdGlvbnMocHJpbWl0aXZlKTtcblxuICAgICAgbWF0ZXJpYWwuX3NldFVuaWZvcm1Mb2NhdGlvbnNPZk1hdGVyaWFsTm9kZXMocHJpbWl0aXZlKTtcblxuICAgICAgbWF0ZXJpYWwuX3NldHVwQWRkaXRpb25hbFVuaWZvcm1Mb2NhdGlvbnMoXG4gICAgICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QuZ2V0UG9pbnRTcHJpdGVTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkoKSxcbiAgICAgICAgcHJpbWl0aXZlXG4gICAgICApO1xuICAgIH1cblxuICAgIHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuX3NldFVuaWZvcm1Mb2NhdGlvbnNGb3JXZWJHTDJNb2RlT25seShtYXRlcmlhbC5nZXRTaGFkZXJQcm9ncmFtVWlkKHByaW1pdGl2ZSkpO1xuXG4gICAgcmV0dXJuIHByb2dyYW1VaWQ7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIEdMU0wgc2hhZGVyIGNvZGUgZm9yIGFjY2Vzc2luZyBnbG9iYWwgcHJvcGVydGllcy5cbiAgICogVGhpcyBtZXRob2QgY3JlYXRlcyBzaGFkZXIgZnVuY3Rpb25zIHRoYXQgY2FuIGZldGNoIGRhdGEgZnJvbSBlaXRoZXIgZGF0YSB0ZXh0dXJlc1xuICAgKiBvciB1bmlmb3JtIHZhcmlhYmxlcywgZGVwZW5kaW5nIG9uIHRoZSBwcm9wZXJ0eSB0eXBlIGFuZCByZW5kZXJpbmcgY29uZmlndXJhdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIGluZm8gLSBEZXRhaWxlZCBpbmZvcm1hdGlvbiBhYm91dCB0aGUgc2hhZGVyIHNlbWFudGljIHByb3BlcnR5XG4gICAqIEByZXR1cm5zIEdMU0wgc2hhZGVyIGNvZGUgc3RyaW5nIGZvciB0aGUgcHJvcGVydHkgYWNjZXNzb3IgZnVuY3Rpb25cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyBkaWZmZXJlbnQgZGF0YSB0eXBlcyBpbmNsdWRpbmc6XG4gICAqIC0gU2NhbGFycywgdmVjdG9ycywgYW5kIG1hdHJpY2VzIG9mIHZhcmlvdXMgc2l6ZXNcbiAgICogLSBBcnJheSB0eXBlcyB3aXRoIHByb3BlciBpbmRleGluZ1xuICAgKiAtIFRleHR1cmUgc2FtcGxlcnNcbiAgICogLSBQcm9wZXJ0aWVzIHRoYXQgcmVxdWlyZSBleHBsaWNpdCB1bmlmb3JtIHZhcmlhYmxlc1xuICAgKiBUaGUgZ2VuZXJhdGVkIGNvZGUgb3B0aW1pemVzIGRhdGEgYWNjZXNzIGJhc2VkIG9uIHRoZSBwcm9wZXJ0eSBsYXlvdXQgaW4gZGF0YSB0ZXh0dXJlcy5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0U2hhZGVyUHJvcGVydHlPZkdsb2JhbERhdGFSZXBvc2l0b3J5KGVuZ2luZTogRW5naW5lLCBpbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvKSB7XG4gICAgY29uc3QgcmV0dXJuVHlwZSA9IGluZm8uY29tcG9zaXRpb25UeXBlLmdldEdsc2xTdHIoaW5mby5jb21wb25lbnRUeXBlKTtcblxuICAgIGxldCBpbmRleFN0cjogc3RyaW5nO1xuXG4gICAgY29uc3QgaXNUZXh0dXJlID0gQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSk7XG5cbiAgICBjb25zdCBtZXRob2ROYW1lID0gaW5mby5zZW1hbnRpYy5yZXBsYWNlKCcuJywgJ18nKTtcblxuICAgIC8vIGRlZmluaXRpb24gb2YgdW5pZm9ybSB2YXJpYWJsZSBmb3IgdGV4dHVyZSBzYW1wbGVyIG9yIHdoYXQgbXVzdCBiZSBleHBsaWNpdGx5IHVuaWZvcm0gdmFyaWFibClcbiAgICBsZXQgdmFyRGVmID0gJyc7XG4gICAgY29uc3QgdmFyVHlwZSA9IGluZm8uY29tcG9zaXRpb25UeXBlLmdldEdsc2xTdHIoaW5mby5jb21wb25lbnRUeXBlKTtcbiAgICBsZXQgdmFySW5kZXhTdHIgPSAnJztcbiAgICBpZiAoaW5mby5hcnJheUxlbmd0aCkge1xuICAgICAgdmFySW5kZXhTdHIgPSBgWyR7aW5mby5hcnJheUxlbmd0aH1dYDtcbiAgICB9XG4gICAgaWYgKGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSB8fCBpc1RleHR1cmUpIHtcbiAgICAgIHZhckRlZiA9IGAgIHVuaWZvcm0gJHt2YXJUeXBlfSB1XyR7bWV0aG9kTmFtZX0ke3ZhckluZGV4U3RyfTtcXG5gO1xuICAgIH1cblxuICAgIC8vIGlubmVyIGNvbnRlbnRzIG9mICdnZXRfJyBzaGFkZXIgZnVuY3Rpb25cbiAgICBjb25zdCB2ZWM0U2l6ZU9mUHJvcGVydHk6IEluZGV4T2YxNkJ5dGVzID0gaW5mby5jb21wb3NpdGlvblR5cGUuZ2V0VmVjNFNpemVPZlByb3BlcnR5KCk7XG4gICAgLy8gZm9yIG5vbi1gaW5kZXhgIHByb3BlcnR5ICh0aGlzIGlzIGdlbmVyYWwgY2FzZSlcbiAgICBjb25zdCBzY2FsYXJTaXplT2ZQcm9wZXJ0eTogSW5kZXhPZjRCeXRlcyA9IGluZm8uY29tcG9zaXRpb25UeXBlLmdldE51bWJlck9mQ29tcG9uZW50cygpO1xuICAgIGNvbnN0IG9mZnNldE9mUHJvcGVydHk6IEluZGV4T2YxNkJ5dGVzID0gV2ViR0xTdHJhdGVneVdlYkdMMi5nZXRPZmZzZXRPZlByb3BlcnR5T2ZHbG9iYWxEYXRhUmVwb3NpdG9yeShcbiAgICAgIGVuZ2luZSxcbiAgICAgIGluZm8uc2VtYW50aWNcbiAgICApO1xuXG4gICAgaWYgKG9mZnNldE9mUHJvcGVydHkgPT09IC0xKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignQ291bGQgbm90IGdldCB0aGUgbG9jYXRpb24gb2Zmc2V0IG9mIHRoZSBwcm9wZXJ0eS4nKTtcbiAgICB9XG5cbiAgICBsZXQgaW5zdGFuY2VTaXplID0gdmVjNFNpemVPZlByb3BlcnR5O1xuICAgIGluZGV4U3RyID0gYGludCB2ZWM0X2lkeCA9ICR7b2Zmc2V0T2ZQcm9wZXJ0eX0gKyAke2luc3RhbmNlU2l6ZX0gKiBpbnN0YW5jZUlkO1xcbmA7XG4gICAgaWYgKENvbXBvc2l0aW9uVHlwZS5pc0FycmF5KGluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgaW5zdGFuY2VTaXplID0gdmVjNFNpemVPZlByb3BlcnR5ICogKGluZm8uYXJyYXlMZW5ndGggPz8gMSk7XG4gICAgICBjb25zdCBwYWRkZWRBc1ZlYzQgPSBNYXRoLmNlaWwoc2NhbGFyU2l6ZU9mUHJvcGVydHkgLyA0KSAqIDQ7XG4gICAgICBjb25zdCBpbnN0YW5jZVNpemVJblNjYWxhciA9IHBhZGRlZEFzVmVjNCAqIChpbmZvLmFycmF5TGVuZ3RoID8/IDEpO1xuICAgICAgaW5kZXhTdHIgPSBgaW50IHZlYzRfaWR4ID0gJHtvZmZzZXRPZlByb3BlcnR5fSArICR7aW5zdGFuY2VTaXplfSAqIGluc3RhbmNlSWQgKyAke3ZlYzRTaXplT2ZQcm9wZXJ0eX0gKiBpbnQoaWR4T2ZBcnJheSk7XFxuYDtcbiAgICAgIGluZGV4U3RyICs9IGBpbnQgc2NhbGFyX2lkeCA9ICR7XG4gICAgICAgIC8vIEluZGV4T2Y0Qnl0ZXNcbiAgICAgICAgb2Zmc2V0T2ZQcm9wZXJ0eSAqIDQgLy8gSW5kZXhPZjE2Ynl0ZXMgdG8gSW5kZXhPZjRCeXRlc1xuICAgICAgfSArICR7aW5zdGFuY2VTaXplSW5TY2FsYXJ9ICogaW5zdGFuY2VJZCArICR7c2NhbGFyU2l6ZU9mUHJvcGVydHl9ICogaW50KGlkeE9mQXJyYXkpO1xcbmA7XG4gICAgfVxuXG4gICAgbGV0IGludFN0ciA9ICcnO1xuICAgIGlmIChpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuSW50ICYmIGluZm8uY29tcG9zaXRpb25UeXBlICE9PSBDb21wb3NpdGlvblR5cGUuU2NhbGFyKSB7XG4gICAgICBpbnRTdHIgPSAnaSc7XG4gICAgfVxuXG4gICAgbGV0IGZpcnN0UGFydE9mSW5uZXJGdW5jID0gJyc7XG4gICAgaWYgKCFpc1RleHR1cmUgJiYgIWluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSkge1xuICAgICAgZmlyc3RQYXJ0T2ZJbm5lckZ1bmMgKz0gYFxuJHtyZXR1cm5UeXBlfSBnZXRfJHttZXRob2ROYW1lfShoaWdocCB1aW50IF9pbnN0YW5jZUlkLCBjb25zdCB1aW50IGlkeE9mQXJyYXkpIHtcbiAgaW50IGluc3RhbmNlSWQgPSBpbnQoX2luc3RhbmNlSWQpO1xuICAke2luZGV4U3RyfVxuICBgO1xuXG4gICAgICBsZXQgc3RyID0gYCR7dmFyRGVmfVxcbiR7Zmlyc3RQYXJ0T2ZJbm5lckZ1bmN9YDtcblxuICAgICAgc3dpdGNoIChpbmZvLmNvbXBvc2l0aW9uVHlwZSkge1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWM0OlxuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWM0QXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIGhpZ2hwIHZlYzQgdmFsID0gZmV0Y2hFbGVtZW50KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWMzOlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICB2ZWM0IGNvbDAgPSBmZXRjaEVsZW1lbnQodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgc3RyICs9IGAgICAgICAgIGhpZ2hwICR7aW50U3RyfXZlYzMgdmFsID0gJHtpbnRTdHJ9dmVjMyhjb2wwLnh5eik7YDtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjM0FycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICB2ZWMzIHZhbCA9IGZldGNoVmVjM05vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjMjpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgaGlnaHAgdmVjNCBjb2wwID0gZmV0Y2hFbGVtZW50KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIHN0ciArPSBgICAgICAgICBoaWdocCAke2ludFN0cn12ZWMyIHZhbCA9ICR7aW50U3RyfXZlYzIoY29sMC54eSk7YDtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjMkFycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBoaWdocCB2ZWMyIHZhbCA9IGZldGNoVmVjMk5vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuU2NhbGFyOlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICB2ZWM0IGNvbDAgPSBmZXRjaEVsZW1lbnQodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgaWYgKGluZm8uY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5JbnQpIHtcbiAgICAgICAgICAgIHN0ciArPSAnICAgICAgICBpbnQgdmFsID0gaW50KGNvbDAueCk7JztcbiAgICAgICAgICB9IGVsc2UgaWYgKGluZm8uY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5Cb29sKSB7XG4gICAgICAgICAgICBzdHIgKz0gJyAgICAgICAgYm9vbCB2YWwgPSBib29sKGNvbDAueCk7JztcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgc3RyICs9ICcgICAgICAgZmxvYXQgdmFsID0gY29sMC54Oyc7XG4gICAgICAgICAgfVxuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5TY2FsYXJBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgZmxvYXQgY29sMCA9IGZldGNoU2NhbGFyTm8xNkJ5dGVzQWxpZ25lZChzY2FsYXJfaWR4KTtcXG4nO1xuICAgICAgICAgIGlmIChpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuSW50KSB7XG4gICAgICAgICAgICBzdHIgKz0gJyAgICAgICAgaW50IHZhbCA9IGludChjb2wwKTsnO1xuICAgICAgICAgIH0gZWxzZSBpZiAoaW5mby5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkJvb2wpIHtcbiAgICAgICAgICAgIHN0ciArPSAnICAgICAgICBib29sIHZhbCA9IGJvb2woY29sMCk7JztcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgc3RyICs9ICcgICAgICAgZmxvYXQgdmFsID0gY29sMDsnO1xuICAgICAgICAgIH1cbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0NDpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgbWF0NCB2YWwgPSBmZXRjaE1hdDQodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDRBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgbWF0NCB2YWwgPSBmZXRjaE1hdDQodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDM6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDMgdmFsID0gZmV0Y2hNYXQzKHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQzQXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDMgdmFsID0gZmV0Y2hNYXQzTm8xNkJ5dGVzQWxpZ25lZChzY2FsYXJfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQyOlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQyIHZhbCA9IGZldGNoTWF0Mih2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0MkFycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQyIHZhbCA9IGZldGNoTWF0Mk5vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0NHgzQXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDR4MyB2YWwgPSBmZXRjaE1hdDR4Myh2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgZGVmYXVsdDpcbiAgICAgICAgICAvLyBMb2dnZXIuZGVmYXVsdC5lcnJvcigndW5rbm93biBjb21wb3NpdGlvbiB0eXBlJywgaW5mby5jb21wb3NpdGlvblR5cGUuc3RyLCBtZW1iZXJOYW1lKTtcbiAgICAgICAgICBzdHIgKz0gJyc7XG4gICAgICB9XG4gICAgICBzdHIgKz0gYFxuICByZXR1cm4gdmFsO1xufVxuYDtcbiAgICAgIHJldHVybiBzdHI7XG4gICAgfVxuICAgIGlmICghaXNUZXh0dXJlICYmIGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSkge1xuICAgICAgbGV0IHZhckluZGV4U3RyID0gJyc7XG4gICAgICBpZiAoaW5mby5hcnJheUxlbmd0aCkge1xuICAgICAgICB2YXJJbmRleFN0ciA9ICdbaWR4T2ZBcnJheV0nO1xuICAgICAgfVxuICAgICAgY29uc3Qgc3RyID0gYCR7dmFyRGVmfVxuJHtyZXR1cm5UeXBlfSBnZXRfJHttZXRob2ROYW1lfShoaWdocCB1aW50IF9pbnN0YW5jZUlkLCBjb25zdCB1aW50IGlkeE9mQXJyYXkpIHtcbiAgcmV0dXJuIHVfJHttZXRob2ROYW1lfSR7dmFySW5kZXhTdHJ9O1xufVxuYDtcbiAgICAgIHJldHVybiBzdHI7XG4gICAgfVxuICAgIHJldHVybiB2YXJEZWY7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIEdMU0wgc2hhZGVyIGNvZGUgZm9yIGFjY2Vzc2luZyBtYXRlcmlhbCBwcm9wZXJ0aWVzLlxuICAgKiBUaGlzIG1ldGhvZCBjcmVhdGVzIHNoYWRlciBmdW5jdGlvbnMgdGhhdCBjYW4gZmV0Y2ggZGF0YSBmcm9tIGVpdGhlciBkYXRhIHRleHR1cmVzXG4gICAqIG9yIHVuaWZvcm0gdmFyaWFibGVzLCBkZXBlbmRpbmcgb24gdGhlIHByb3BlcnR5IHR5cGUgYW5kIHJlbmRlcmluZyBjb25maWd1cmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gaW5mbyAtIERldGFpbGVkIGluZm9ybWF0aW9uIGFib3V0IHRoZSBzaGFkZXIgc2VtYW50aWMgcHJvcGVydHlcbiAgICogQHJldHVybnMgR0xTTCBzaGFkZXIgY29kZSBzdHJpbmcgZm9yIHRoZSBwcm9wZXJ0eSBhY2Nlc3NvciBmdW5jdGlvblxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIGRpZmZlcmVudCBkYXRhIHR5cGVzIGluY2x1ZGluZzpcbiAgICogLSBTY2FsYXJzLCB2ZWN0b3JzLCBhbmQgbWF0cmljZXMgb2YgdmFyaW91cyBzaXplc1xuICAgKiAtIEFycmF5IHR5cGVzIHdpdGggcHJvcGVyIGluZGV4aW5nXG4gICAqIC0gVGV4dHVyZSBzYW1wbGVyc1xuICAgKiAtIFByb3BlcnRpZXMgdGhhdCByZXF1aXJlIGV4cGxpY2l0IHVuaWZvcm0gdmFyaWFibGVzXG4gICAqIFRoZSBnZW5lcmF0ZWQgY29kZSBvcHRpbWl6ZXMgZGF0YSBhY2Nlc3MgYmFzZWQgb24gdGhlIHByb3BlcnR5IGxheW91dCBpbiBkYXRhIHRleHR1cmVzLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRTaGFkZXJQcm9wZXJ0eU9mTWF0ZXJpYWwoZW5naW5lOiBFbmdpbmUsIG1hdGVyaWFsVHlwZU5hbWU6IHN0cmluZywgaW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbykge1xuICAgIGNvbnN0IHJldHVyblR5cGUgPSBpbmZvLmNvbXBvc2l0aW9uVHlwZS5nZXRHbHNsU3RyKGluZm8uY29tcG9uZW50VHlwZSk7XG5cbiAgICBsZXQgaW5kZXhTdHI6IHN0cmluZztcblxuICAgIGNvbnN0IGlzVGV4dHVyZSA9IENvbXBvc2l0aW9uVHlwZS5pc1RleHR1cmUoaW5mby5jb21wb3NpdGlvblR5cGUpO1xuXG4gICAgY29uc3QgbWV0aG9kTmFtZSA9IGluZm8uc2VtYW50aWMucmVwbGFjZSgnLicsICdfJyk7XG5cbiAgICAvLyBkZWZpbml0aW9uIG9mIHVuaWZvcm0gdmFyaWFibGUgZm9yIHRleHR1cmUgc2FtcGxlciBvciB3aGF0IG11c3QgYmUgZXhwbGljaXRseSB1bmlmb3JtIHZhcmlhYmwpXG4gICAgbGV0IHZhckRlZiA9ICcnO1xuICAgIGNvbnN0IHZhclR5cGUgPSBpbmZvLmNvbXBvc2l0aW9uVHlwZS5nZXRHbHNsU3RyKGluZm8uY29tcG9uZW50VHlwZSk7XG4gICAgbGV0IHZhckluZGV4U3RyID0gJyc7XG4gICAgaWYgKGluZm8uYXJyYXlMZW5ndGgpIHtcbiAgICAgIHZhckluZGV4U3RyID0gYFske2luZm8uYXJyYXlMZW5ndGh9XWA7XG4gICAgfVxuICAgIGlmIChpbmZvLm5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGUgfHwgaXNUZXh0dXJlKSB7XG4gICAgICB2YXJEZWYgPSBgICB1bmlmb3JtICR7dmFyVHlwZX0gdV8ke21ldGhvZE5hbWV9JHt2YXJJbmRleFN0cn07XFxuYDtcbiAgICB9XG5cbiAgICAvLyBpbm5lciBjb250ZW50cyBvZiAnZ2V0Xycgc2hhZGVyIGZ1bmN0aW9uXG4gICAgY29uc3QgdmVjNFNpemVPZlByb3BlcnR5OiBJbmRleE9mMTZCeXRlcyA9IGluZm8uY29tcG9zaXRpb25UeXBlLmdldFZlYzRTaXplT2ZQcm9wZXJ0eSgpO1xuICAgIC8vIGZvciBub24tYGluZGV4YCBwcm9wZXJ0eSAodGhpcyBpcyBnZW5lcmFsIGNhc2UpXG4gICAgY29uc3Qgc2NhbGFyU2l6ZU9mUHJvcGVydHk6IEluZGV4T2Y0Qnl0ZXMgPSBpbmZvLmNvbXBvc2l0aW9uVHlwZS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKTtcbiAgICBjb25zdCBvZmZzZXRPZlByb3BlcnR5OiBJbmRleE9mMTZCeXRlc1tdID0gV2ViR0xTdHJhdGVneVdlYkdMMi5nZXRPZmZzZXRPZlByb3BlcnR5T2ZNYXRlcmlhbChcbiAgICAgIGVuZ2luZSxcbiAgICAgIGluZm8uc2VtYW50aWMsXG4gICAgICBtYXRlcmlhbFR5cGVOYW1lXG4gICAgKTtcbiAgICBjb25zdCBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2dldE1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3KG1hdGVyaWFsVHlwZU5hbWUpITtcblxuICAgIC8vIEdsb2JhbCBjb25zdDogYSBsb2NhbCBhcnJheSBpbml0aWFsaXplciBydW5zIG9uIGV2ZXJ5IGNhbGwsIHdoaWNoIGlzIGV4cGVuc2l2ZSB3aGVuIHRoZSBtYXRlcmlhbCB0eXBlIHNwYW5zXG4gICAgLy8gbWFueSBidWZmZXIgdmlld3MuXG4gICAgY29uc3Qgb2Zmc2V0c05hbWUgPSBgcm5PZmZzZXRzXyR7bWV0aG9kTmFtZX1gO1xuICAgIGNvbnN0IG9mZnNldFN0ciA9IGBjb25zdCBpbnQgJHtvZmZzZXRzTmFtZX1bJHtvZmZzZXRPZlByb3BlcnR5Lmxlbmd0aH1dID0gaW50WyR7b2Zmc2V0T2ZQcm9wZXJ0eS5sZW5ndGh9XSgke29mZnNldE9mUHJvcGVydHkuam9pbignLCAnKX0pO2A7XG5cbiAgICBsZXQgaW5zdGFuY2VTaXplID0gdmVjNFNpemVPZlByb3BlcnR5O1xuICAgIGluZGV4U3RyID0gYGludCB2ZWM0X2lkeCA9ICR7b2Zmc2V0c05hbWV9W2luc3RhbmNlSWRPZkJ1ZmZlclZpZXdzXSArICR7aW5zdGFuY2VTaXplfSAqIGludChpbnN0YW5jZUlkSW5CdWZmZXJWaWV3KTtcXG5gO1xuICAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNBcnJheShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgIGluc3RhbmNlU2l6ZSA9IHZlYzRTaXplT2ZQcm9wZXJ0eSAqIChpbmZvLmFycmF5TGVuZ3RoID8/IDEpO1xuICAgICAgY29uc3QgcGFkZGVkQXNWZWM0ID0gTWF0aC5jZWlsKHNjYWxhclNpemVPZlByb3BlcnR5IC8gNCkgKiA0O1xuICAgICAgY29uc3QgaW5zdGFuY2VTaXplSW5TY2FsYXIgPSBwYWRkZWRBc1ZlYzQgKiAoaW5mby5hcnJheUxlbmd0aCA/PyAxKTtcbiAgICAgIGluZGV4U3RyID0gYGludCB2ZWM0X2lkeCA9ICR7b2Zmc2V0c05hbWV9W2luc3RhbmNlSWRPZkJ1ZmZlclZpZXdzXSArICR7aW5zdGFuY2VTaXplfSAqIGludChpbnN0YW5jZUlkSW5CdWZmZXJWaWV3KSArICR7dmVjNFNpemVPZlByb3BlcnR5fSAqIGludChpZHhPZkFycmF5KTtcXG5gO1xuICAgICAgaW5kZXhTdHIgKz0gYGludCBzY2FsYXJfaWR4ID0gJHtvZmZzZXRzTmFtZX1baW5zdGFuY2VJZE9mQnVmZmVyVmlld3NdICogNCArICR7aW5zdGFuY2VTaXplSW5TY2FsYXJ9ICogaW50KGluc3RhbmNlSWRJbkJ1ZmZlclZpZXcpICsgJHtzY2FsYXJTaXplT2ZQcm9wZXJ0eX0gKiBpbnQoaWR4T2ZBcnJheSk7XFxuYDtcbiAgICB9XG5cbiAgICBsZXQgaW50U3RyID0gJyc7XG4gICAgaWYgKGluZm8uY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5JbnQgJiYgaW5mby5jb21wb3NpdGlvblR5cGUgIT09IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIpIHtcbiAgICAgIGludFN0ciA9ICdpJztcbiAgICB9XG5cbiAgICBsZXQgZmlyc3RQYXJ0T2ZJbm5lckZ1bmMgPSAnJztcbiAgICBpZiAoIWlzVGV4dHVyZSAmJiAhaW5mby5uZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlKSB7XG4gICAgICBmaXJzdFBhcnRPZklubmVyRnVuYyArPSBgXG4ke29mZnNldFN0cn1cbiR7cmV0dXJuVHlwZX0gZ2V0XyR7bWV0aG9kTmFtZX0oaGlnaHAgdWludCBfaW5zdGFuY2VJZCwgY29uc3QgdWludCBpZHhPZkFycmF5KSB7XG4gIHVpbnQgaW5zdGFuY2VJZCA9IF9pbnN0YW5jZUlkO1xuICB1aW50IGluc3RhbmNlSWRPZkJ1ZmZlclZpZXdzID0gaW5zdGFuY2VJZCAvICR7bWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXd9dTtcbiAgdWludCBpbnN0YW5jZUlkSW5CdWZmZXJWaWV3ID0gaW5zdGFuY2VJZCAlICR7bWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXd9dTtcbiAgJHtpbmRleFN0cn1cbiAgYDtcblxuICAgICAgbGV0IHN0ciA9IGAke3ZhckRlZn1cXG4ke2ZpcnN0UGFydE9mSW5uZXJGdW5jfWA7XG5cbiAgICAgIHN3aXRjaCAoaW5mby5jb21wb3NpdGlvblR5cGUpIHtcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjNDpcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjNEFycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBoaWdocCB2ZWM0IHZhbCA9IGZldGNoRWxlbWVudCh2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjMzpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgdmVjNCBjb2wwID0gZmV0Y2hFbGVtZW50KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIHN0ciArPSBgICAgICAgICBoaWdocCAke2ludFN0cn12ZWMzIHZhbCA9ICR7aW50U3RyfXZlYzMoY29sMC54eXopO2A7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzNBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgdmVjMyB2YWwgPSBmZXRjaFZlYzNObzE2Qnl0ZXNBbGlnbmVkKHNjYWxhcl9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzI6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIGhpZ2hwIHZlYzQgY29sMCA9IGZldGNoRWxlbWVudCh2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBzdHIgKz0gYCAgICAgICAgaGlnaHAgJHtpbnRTdHJ9dmVjMiB2YWwgPSAke2ludFN0cn12ZWMyKGNvbDAueHkpO2A7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzJBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgaGlnaHAgdmVjMiB2YWwgPSBmZXRjaFZlYzJObzE2Qnl0ZXNBbGlnbmVkKHNjYWxhcl9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlNjYWxhcjpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgdmVjNCBjb2wwID0gZmV0Y2hFbGVtZW50KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGlmIChpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuSW50KSB7XG4gICAgICAgICAgICBzdHIgKz0gJyAgICAgICAgaW50IHZhbCA9IGludChjb2wwLngpOyc7XG4gICAgICAgICAgfSBlbHNlIGlmIChpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuQm9vbCkge1xuICAgICAgICAgICAgc3RyICs9ICcgICAgICAgIGJvb2wgdmFsID0gYm9vbChjb2wwLngpOyc7XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIHN0ciArPSAnICAgICAgIGZsb2F0IHZhbCA9IGNvbDAueDsnO1xuICAgICAgICAgIH1cbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuU2NhbGFyQXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIGZsb2F0IGNvbDAgPSBmZXRjaFNjYWxhck5vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBpZiAoaW5mby5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkludCkge1xuICAgICAgICAgICAgc3RyICs9ICcgICAgICAgIGludCB2YWwgPSBpbnQoY29sMCk7JztcbiAgICAgICAgICB9IGVsc2UgaWYgKGluZm8uY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5Cb29sKSB7XG4gICAgICAgICAgICBzdHIgKz0gJyAgICAgICAgYm9vbCB2YWwgPSBib29sKGNvbDApOyc7XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIHN0ciArPSAnICAgICAgIGZsb2F0IHZhbCA9IGNvbDA7JztcbiAgICAgICAgICB9XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDQ6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDQgdmFsID0gZmV0Y2hNYXQ0KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQ0QXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDQgdmFsID0gZmV0Y2hNYXQ0KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQzOlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQzIHZhbCA9IGZldGNoTWF0Myh2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0M0FycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQzIHZhbCA9IGZldGNoTWF0M05vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0MjpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgbWF0MiB2YWwgPSBmZXRjaE1hdDIodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDJBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgbWF0MiB2YWwgPSBmZXRjaE1hdDJObzE2Qnl0ZXNBbGlnbmVkKHNjYWxhcl9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDR4M0FycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQ0eDMgdmFsID0gZmV0Y2hNYXQ0eDModmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgLy8gTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ3Vua25vd24gY29tcG9zaXRpb24gdHlwZScsIGluZm8uY29tcG9zaXRpb25UeXBlLnN0ciwgbWVtYmVyTmFtZSk7XG4gICAgICAgICAgc3RyICs9ICcnO1xuICAgICAgfVxuICAgICAgc3RyICs9IGBcbiAgcmV0dXJuIHZhbDtcbn1cbmA7XG4gICAgICByZXR1cm4gc3RyO1xuICAgIH1cbiAgICBpZiAoIWlzVGV4dHVyZSAmJiBpbmZvLm5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGUpIHtcbiAgICAgIGxldCB2YXJJbmRleFN0ciA9ICcnO1xuICAgICAgaWYgKGluZm8uYXJyYXlMZW5ndGgpIHtcbiAgICAgICAgdmFySW5kZXhTdHIgPSAnW2lkeE9mQXJyYXldJztcbiAgICAgIH1cbiAgICAgIGNvbnN0IHN0ciA9IGAke3ZhckRlZn1cbiR7cmV0dXJuVHlwZX0gZ2V0XyR7bWV0aG9kTmFtZX0oaGlnaHAgdWludCBfaW5zdGFuY2VJZCwgY29uc3QgdWludCBpZHhPZkFycmF5KSB7XG4gIHJldHVybiB1XyR7bWV0aG9kTmFtZX0ke3ZhckluZGV4U3RyfTtcbn1cbmA7XG4gICAgICByZXR1cm4gc3RyO1xuICAgIH1cbiAgICByZXR1cm4gdmFyRGVmO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyB0aGUgb2Zmc2V0IHBvc2l0aW9uIG9mIGEgcHJvcGVydHkgd2l0aGluIHRoZSBzaGFkZXIgZGF0YSBsYXlvdXQuXG4gICAqIFRoaXMgbWV0aG9kIGNhbGN1bGF0ZXMgd2hlcmUgYSBzcGVjaWZpYyBwcm9wZXJ0eSBpcyBsb2NhdGVkIGluIGVpdGhlciB0aGVcbiAgICogZ2xvYmFsIGRhdGEgcmVwb3NpdG9yeSBvciBtYXRlcmlhbC1zcGVjaWZpYyBkYXRhIHN0b3JhZ2UuXG4gICAqXG4gICAqIEBwYXJhbSBpc0dsb2JhbERhdGEgLSBXaGV0aGVyIHRvIGxvb2sgaW4gZ2xvYmFsIGRhdGEgb3IgbWF0ZXJpYWwtc3BlY2lmaWMgZGF0YVxuICAgKiBAcGFyYW0gcHJvcGVydHlOYW1lIC0gVGhlIHNlbWFudGljIG5hbWUgb2YgdGhlIHByb3BlcnR5IHRvIGxvY2F0ZVxuICAgKiBAcGFyYW0gbWF0ZXJpYWxUeXBlTmFtZSAtIFRoZSBuYW1lIG9mIHRoZSBtYXRlcmlhbCB0eXBlICh1c2VkIGZvciBtYXRlcmlhbC1zcGVjaWZpYyBwcm9wZXJ0aWVzKVxuICAgKiBAcmV0dXJucyBUaGUgb2Zmc2V0IHBvc2l0aW9uIG9mIHRoZSBwcm9wZXJ0eSBpbiB0aGUgZGF0YSBsYXlvdXQsIG9yIC0xIGlmIG5vdCBmb3VuZFxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBpcyBlc3NlbnRpYWwgZm9yIGdlbmVyYXRpbmcgY29ycmVjdCBzaGFkZXIgY29kZSB0aGF0IGNhbiBhY2Nlc3NcbiAgICogcHJvcGVydGllcyBmcm9tIHRoZSBkYXRhIHRleHR1cmUgYXQgdGhlIHJpZ2h0IG1lbW9yeSBsb2NhdGlvbnMuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBnZXRPZmZzZXRPZlByb3BlcnR5T2ZNYXRlcmlhbChcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBwcm9wZXJ0eU5hbWU6IFNoYWRlclNlbWFudGljc05hbWUsXG4gICAgbWF0ZXJpYWxUeXBlTmFtZTogc3RyaW5nXG4gICkge1xuICAgIGNvbnN0IGRhdGFCZWdpblBvcyA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mTWF0ZXJpYWwoXG4gICAgICBlbmdpbmUsXG4gICAgICBtYXRlcmlhbFR5cGVOYW1lLFxuICAgICAgcHJvcGVydHlOYW1lXG4gICAgKTtcbiAgICByZXR1cm4gZGF0YUJlZ2luUG9zO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyB0aGUgb2Zmc2V0IHBvc2l0aW9uIG9mIGEgcHJvcGVydHkgd2l0aGluIHRoZSBnbG9iYWwgZGF0YSByZXBvc2l0b3J5LlxuICAgKiBUaGlzIG1ldGhvZCBjYWxjdWxhdGVzIHdoZXJlIGEgc3BlY2lmaWMgcHJvcGVydHkgaXMgbG9jYXRlZCBpbiB0aGUgZ2xvYmFsIGRhdGEgcmVwb3NpdG9yeS5cbiAgICpcbiAgICogQHBhcmFtIHByb3BlcnR5TmFtZSAtIFRoZSBzZW1hbnRpYyBuYW1lIG9mIHRoZSBwcm9wZXJ0eSB0byBsb2NhdGVcbiAgICogQHJldHVybnMgVGhlIG9mZnNldCBwb3NpdGlvbiBvZiB0aGUgcHJvcGVydHkgaW4gdGhlIGdsb2JhbCBkYXRhIHJlcG9zaXRvcnksIG9yIC0xIGlmIG5vdCBmb3VuZFxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBpcyBlc3NlbnRpYWwgZm9yIGdlbmVyYXRpbmcgY29ycmVjdCBzaGFkZXIgY29kZSB0aGF0IGNhbiBhY2Nlc3NcbiAgICogcHJvcGVydGllcyBmcm9tIHRoZSBkYXRhIHRleHR1cmUgYXQgdGhlIHJpZ2h0IG1lbW9yeSBsb2NhdGlvbnMuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBnZXRPZmZzZXRPZlByb3BlcnR5T2ZHbG9iYWxEYXRhUmVwb3NpdG9yeShlbmdpbmU6IEVuZ2luZSwgcHJvcGVydHlOYW1lOiBTaGFkZXJTZW1hbnRpY3NOYW1lKSB7XG4gICAgY29uc3QgZ2xvYmFsRGF0YVJlcG9zaXRvcnkgPSBlbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnk7XG4gICAgY29uc3QgZGF0YUJlZ2luUG9zID0gZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0TG9jYXRpb25PZmZzZXRPZlByb3BlcnR5KHByb3BlcnR5TmFtZSk7XG4gICAgcmV0dXJuIGRhdGFCZWdpblBvcztcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2FkcyBhbmQgcHJlcGFyZXMgYSBtZXNoIGNvbXBvbmVudCBmb3IgcmVuZGVyaW5nIHdpdGggdGhlIGRhdGEgdGV4dHVyZSBzdHJhdGVneS5cbiAgICogVGhpcyBtZXRob2QgdmFsaWRhdGVzIHRoZSBtZXNoLCB1cGRhdGVzIGN1cnJlbnQgY29tcG9uZW50IFNJRHMsIGFuZCBlbnN1cmVzXG4gICAqIHRoZSBtZXNoJ3MgVkJPIGFuZCBWQU8gYXJlIHByb3Blcmx5IHNldCB1cC5cbiAgICpcbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgdG8gbG9hZCBhbmQgcHJlcGFyZSBmb3IgcmVuZGVyaW5nXG4gICAqIEByZXR1cm5zIHRydWUgaWYgdGhlIG1lc2ggd2FzIHN1Y2Nlc3NmdWxseSBsb2FkZWQsIGZhbHNlIGlmIHRoZXJlIHdhcyBhbiBlcnJvclxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyBzZXZlcmFsIGltcG9ydGFudCB0YXNrczpcbiAgICogLSBWYWxpZGF0ZXMgdGhhdCB0aGUgbWVzaCBjb21wb25lbnQgaGFzIGEgdmFsaWQgbWVzaFxuICAgKiAtIFVwZGF0ZXMgdGhlIGN1cnJlbnQgY29tcG9uZW50IFNJRHMgZm9yIGRhdGEgdGV4dHVyZSBhY2Nlc3NcbiAgICogLSBUcmlnZ2VycyBWQk8vVkFPIHNldHVwIGlmIHRoZSBtZXNoIGhhc24ndCBiZWVuIHNldCB1cCB5ZXRcbiAgICogLSBSZWNyZWF0ZXMgdGhlIGRhdGEgdGV4dHVyZSBvbmx5IHdoZW4gdGhlIHNldHVwIGFkZGVkIG1vcnBoIHRhcmdldCBkYXRhXG4gICAqL1xuICAkbG9hZChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50KSB7XG4gICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaCBhcyBNZXNoO1xuICAgIGlmIChtZXNoID09IG51bGwpIHtcbiAgICAgIE1lc2hDb21wb25lbnQuYWxlcnROb01lc2hTZXQobWVzaENvbXBvbmVudCk7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzID0gdGhpcy5fX2VuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRWYWx1ZSgnY3VycmVudENvbXBvbmVudFNJRHMnLCAwKTtcblxuICAgIC8vIHVwZGF0ZSBWQk8gYW5kIFZBT1xuICAgIGlmICghbWVzaC5pc1NldFVwRG9uZSgpKSB7XG4gICAgICBtZXNoLl91cGRhdGVWQk9BbmRWQU8oKTtcbiAgICAgIHRoaXMuX19yZWNyZWF0ZURhdGFUZXh0dXJlSWZNb3JwaERhdGFHcmV3KCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogUmVjcmVhdGVzIHRoZSBkYXRhIHRleHR1cmUgd2hlbiB0aGUgbWVzaCBzZXR1cCBhZGRlZCBtb3JwaCB0YXJnZXQgZGF0YS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhlIEdQVVZlcnRleERhdGEgKG1vcnBoIHRhcmdldCkgYnVmZmVycyBhcmUgbGFpZCBvdXQgYWZ0ZXIgdGhlIGluc3RhbmNlIGRhdGEgaW4gdGhlIGRhdGFcbiAgICogdGV4dHVyZSwgc28gbmV3IGJ1ZmZlcnMgY2hhbmdlIHRoZSB0ZXh0dXJlIGxheW91dCBhbmQgdGhlIHRleHR1cmUgaGFzIHRvIGJlIHJlY3JlYXRlZC4gQW55XG4gICAqIG90aGVyIG1lc2ggc2V0dXAgb25seSBhZGRzIGluc3RhbmNlIGRhdGEgd2l0aGluIHRoZSBhbHJlYWR5IGFsbG9jYXRlZCBsYXllcnMsIHdoaWNoIHRoZVxuICAgKiByb3ctcmFuZ2UgdXBkYXRlIG9mIGBfX2NyZWF0ZUFuZFVwZGF0ZURhdGFUZXh0dXJlSW5uZXJgIHVwbG9hZHMgd2l0aG91dCBhIGZ1bGwgcmVjcmVhdGlvbi5cbiAgICovXG4gIHByaXZhdGUgX19yZWNyZWF0ZURhdGFUZXh0dXJlSWZNb3JwaERhdGFHcmV3KCkge1xuICAgIGlmICh0aGlzLl9fZGF0YVRleHR1cmVVaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICAvLyBUaGUgbmV4dCBwcmVyZW5kZXIgY3JlYXRlcyB0aGUgdGV4dHVyZSB3aXRoIHRoZSBjdXJyZW50IGRhdGEuXG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IG1vcnBoQnVmZmVycyA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlci5nZXRCdWZmZXJzKEJ1ZmZlclVzZS5HUFVWZXJ0ZXhEYXRhKTtcbiAgICBsZXQgbW9ycGhEYXRhQnl0ZUxlbmd0aCA9IDA7XG4gICAgZm9yIChjb25zdCBidWZmZXIgb2YgbW9ycGhCdWZmZXJzKSB7XG4gICAgICBtb3JwaERhdGFCeXRlTGVuZ3RoICs9IGJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgIH1cbiAgICBpZiAobW9ycGhEYXRhQnl0ZUxlbmd0aCAhPT0gdGhpcy5fX2RhdGFUZXh0dXJlTW9ycGhEYXRhQnl0ZUxlbmd0aCkge1xuICAgICAgdGhpcy5kZWxldGVEYXRhVGV4dHVyZSgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX191cGRhdGVNb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyc0lubmVyKCkge1xuICAgIGNvbnN0IG1vcnBoVW5pZm9ybURhdGFPZmZzZXRzID0gUHJpbWl0aXZlLmdldE1vcnBoVW5pZm9ybURhdGFPZmZzZXRzKCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVIYXNNb3JwaChpKTtcbiAgICAgIGlmIChwcmltaXRpdmUgIT0gbnVsbCkge1xuICAgICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aDsgaisrKSB7XG4gICAgICAgICAgY29uc3QgdGFyZ2V0ID0gcHJpbWl0aXZlLnRhcmdldHNbal07XG4gICAgICAgICAgY29uc3QgYWNjZXNzb3IgPSB0YXJnZXQuZ2V0KFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopIGFzIEFjY2Vzc29yO1xuICAgICAgICAgIGNvbnN0IGJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyLmdldEJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVycyhcbiAgICAgICAgICAgIEJ1ZmZlclVzZS5HUFVWZXJ0ZXhEYXRhLFxuICAgICAgICAgICAgYWNjZXNzb3IuYnVmZmVyVmlldy5idWZmZXIuaW5kZXhPZlRoZUJ1ZmZlclVzYWdlXG4gICAgICAgICAgKTtcbiAgICAgICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoT2Zmc2V0c1R5cGVkQXJyYXkhW21vcnBoVW5pZm9ybURhdGFPZmZzZXRzW2ldICsgal0gPVxuICAgICAgICAgICAgKHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUudG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YSArXG4gICAgICAgICAgICAgIGJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVyICtcbiAgICAgICAgICAgICAgYWNjZXNzb3IuYnl0ZU9mZnNldEluQnVmZmVyKSAvXG4gICAgICAgICAgICA0IC9cbiAgICAgICAgICAgIDQ7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCBlbGVtZW50TnVtVG9Db3B5ID0gbW9ycGhVbmlmb3JtRGF0YU9mZnNldHNbbW9ycGhVbmlmb3JtRGF0YU9mZnNldHMubGVuZ3RoIC0gMV07XG4gICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS51cGRhdGVVbmlmb3JtQnVmZmVyKFxuICAgICAgdGhpcy5fX21vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQsXG4gICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoT2Zmc2V0c1R5cGVkQXJyYXkhLFxuICAgICAgMCxcbiAgICAgIGVsZW1lbnROdW1Ub0NvcHlcbiAgICApO1xuICB9XG5cbiAgY29tbW9uXyRsb2FkKCk6IHZvaWQge1xuICAgIHRoaXMuX19pbml0TW9ycGhVbmlmb3JtQnVmZmVycygpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2luaXRNb3JwaFVuaWZvcm1CdWZmZXJzKCkge1xuICAgIGxldCBuZWVkc1JlYmluZE1vcnBoVW5pZm9ybUJ1ZmZlcnMgPSBmYWxzZTtcbiAgICBjb25zdCBtb3JwaFVuaWZvcm1EYXRhT2Zmc2V0cyA9IFByaW1pdGl2ZS5nZXRNb3JwaFVuaWZvcm1EYXRhT2Zmc2V0cygpO1xuICAgIGNvbnN0IG1vcnBoT2Zmc2V0c1VuaWZvcm1EYXRhU2l6ZSA9IE1hdGgubWF4KFxuICAgICAgTWF0aC5jZWlsKG1vcnBoVW5pZm9ybURhdGFPZmZzZXRzW21vcnBoVW5pZm9ybURhdGFPZmZzZXRzLmxlbmd0aCAtIDFdIC8gNCkgKiA0ICogNCxcbiAgICAgIDRcbiAgICApO1xuXG4gICAgaWYgKG1vcnBoT2Zmc2V0c1VuaWZvcm1EYXRhU2l6ZSAhPT0gdGhpcy5fX2xhc3RNb3JwaE9mZnNldHNVbmlmb3JtRGF0YVNpemUpIHtcbiAgICAgIC8vIGRlbGV0ZSB0aGUgb2xkIG1vcnBoIG9mZnNldHMgdW5pZm9ybSBidWZmZXJcbiAgICAgIGlmICh0aGlzLl9fbW9ycGhPZmZzZXRzVW5pZm9ybUJ1ZmZlclVpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVVbmlmb3JtQnVmZmVyKHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkKTtcbiAgICAgICAgdGhpcy5fX21vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICAgIH1cbiAgICAgIC8vIGNyZWF0ZSB0aGUgbmV3IG1vcnBoIG9mZnNldHMgdW5pZm9ybSBidWZmZXJcbiAgICAgIHRoaXMuX19sYXN0TW9ycGhPZmZzZXRzVW5pZm9ybURhdGFTaXplID0gbW9ycGhPZmZzZXRzVW5pZm9ybURhdGFTaXplO1xuICAgICAgaWYgKHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgICBjb25zdCBpbnB1dEFycmF5T2Zmc2V0cyA9IG5ldyBVaW50MzJBcnJheShtb3JwaE9mZnNldHNVbmlmb3JtRGF0YVNpemUpO1xuICAgICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoT2Zmc2V0c1R5cGVkQXJyYXkgPSBpbnB1dEFycmF5T2Zmc2V0cztcbiAgICAgICAgdGhpcy5fX21vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQgPVxuICAgICAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVW5pZm9ybUJ1ZmZlcldpdGhCdWZmZXJWaWV3KGlucHV0QXJyYXlPZmZzZXRzKTtcbiAgICAgICAgdGhpcy5fX3VwZGF0ZU1vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJzSW5uZXIoKTtcbiAgICAgIH1cblxuICAgICAgdGhpcy5fX2xhc3RNb3JwaE9mZnNldHNVbmlmb3JtRGF0YVNpemUgPSBtb3JwaE9mZnNldHNVbmlmb3JtRGF0YVNpemU7XG5cbiAgICAgIG5lZWRzUmViaW5kTW9ycGhVbmlmb3JtQnVmZmVycyA9IHRydWU7XG4gICAgfVxuXG4gICAgY29uc3QgYmxlbmRTaGFwZVdlaWdodHNVbmlmb3JtRGF0YVNpemUgPSBCbGVuZFNoYXBlQ29tcG9uZW50Ll9nZXRNb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyRmxvYXRDb3VudCh0aGlzLl9fZW5naW5lKTtcblxuICAgIGlmIChibGVuZFNoYXBlV2VpZ2h0c1VuaWZvcm1EYXRhU2l6ZSAhPT0gdGhpcy5fX2xhc3RNb3JwaFdlaWdodHNVbmlmb3JtRGF0YVNpemUpIHtcbiAgICAgIC8vIGRlbGV0ZSB0aGUgb2xkIG1vcnBoIHdlaWdodHMgdW5pZm9ybSBidWZmZXJcbiAgICAgIGlmICh0aGlzLl9fbW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlclVpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVVbmlmb3JtQnVmZmVyKHRoaXMuX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkKTtcbiAgICAgICAgdGhpcy5fX21vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXJVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICAgIH1cblxuICAgICAgLy8gY3JlYXRlIHRoZSBuZXcgbW9ycGggd2VpZ2h0cyB1bmlmb3JtIGJ1ZmZlclxuICAgICAgaWYgKHRoaXMuX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgICBjb25zdCBpbnB1dEFycmF5V2VpZ2h0cyA9IG5ldyBGbG9hdDMyQXJyYXkoYmxlbmRTaGFwZVdlaWdodHNVbmlmb3JtRGF0YVNpemUpO1xuICAgICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c1R5cGVkQXJyYXkgPSBpbnB1dEFycmF5V2VpZ2h0cztcbiAgICAgICAgdGhpcy5fX21vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXJVaWQgPVxuICAgICAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVW5pZm9ybUJ1ZmZlcldpdGhCdWZmZXJWaWV3KGlucHV0QXJyYXlXZWlnaHRzKTtcbiAgICAgICAgdGhpcy5fX3VwZGF0ZU1vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXIodHJ1ZSk7XG4gICAgICB9XG5cbiAgICAgIHRoaXMuX19sYXN0TW9ycGhXZWlnaHRzVW5pZm9ybURhdGFTaXplID0gYmxlbmRTaGFwZVdlaWdodHNVbmlmb3JtRGF0YVNpemU7XG5cbiAgICAgIG5lZWRzUmViaW5kTW9ycGhVbmlmb3JtQnVmZmVycyA9IHRydWU7XG4gICAgfVxuXG4gICAgaWYgKG5lZWRzUmViaW5kTW9ycGhVbmlmb3JtQnVmZmVycykge1xuICAgICAgdGhpcy5fX2JpbmRNb3JwaFVuaWZvcm1CdWZmZXJzKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2JpbmRNb3JwaFVuaWZvcm1CdWZmZXJzKCkge1xuICAgIGlmIChcbiAgICAgIHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCAmJlxuICAgICAgdGhpcy5fX21vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXJVaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkXG4gICAgKSB7XG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFVuaWZvcm1CbG9ja0JpbmRpbmdGb3JNb3JwaE9mZnNldHNBbmRXZWlnaHRzV2l0aG91dFNoYWRlclByb2dyYW0oXG4gICAgICAgIHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkLFxuICAgICAgICB0aGlzLl9fbW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlclVpZFxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fdXBkYXRlTW9ycGhPZmZzZXRzVW5pZm9ybUJ1ZmZlcnMoKSB7XG4gICAgY29uc3QgbW9ycGhNYXhJbmRleCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudEhhc01vcnBoKCk7XG4gICAgaWYgKFxuICAgICAgbW9ycGhNYXhJbmRleCAhPT0gdGhpcy5fX2xhc3RNb3JwaE1heEluZGV4IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLnRvdGFsU2l6ZU9mR1BVU2hhZGVyRGF0YVN0b3JhZ2VFeGNlcHRNb3JwaERhdGEgIT09XG4gICAgICAgIHRoaXMuX19sYXN0VG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YVxuICAgICkge1xuICAgICAgdGhpcy5fX3VwZGF0ZU1vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJzSW5uZXIoKTtcbiAgICAgIHRoaXMuX19sYXN0VG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YSA9XG4gICAgICAgIHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUudG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YTtcbiAgICAgIHRoaXMuX19sYXN0TW9ycGhNYXhJbmRleCA9IG1vcnBoTWF4SW5kZXg7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYW5kIHVwZGF0ZXMgdGhlIGRhdGEgdGV4dHVyZSB3aXRoIGN1cnJlbnQgc2hhZGVyIGRhdGEuXG4gICAqIFRoaXMgaXMgdGhlIG1haW4gZW50cnkgcG9pbnQgZm9yIGRhdGEgdGV4dHVyZSBtYW5hZ2VtZW50IHRoYXQgaGFuZGxlc1xuICAgKiB0aGUgY29tcGxldGUgdXBkYXRlIHByb2Nlc3MuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGRlbGVnYXRlcyB0byBfX2NyZWF0ZUFuZFVwZGF0ZURhdGFUZXh0dXJlSW5uZXIgd2l0aCBubyBzaXplIGxpbWl0LFxuICAgKiBlbnN1cmluZyB0aGUgZW50aXJlIEdQVSBpbnN0YW5jZSBkYXRhIGJ1ZmZlciBpcyBjb3BpZWQgdG8gdGhlIGRhdGEgdGV4dHVyZS5cbiAgICovXG4gIHByaXZhdGUgX19jcmVhdGVBbmRVcGRhdGVEYXRhVGV4dHVyZSgpIHtcbiAgICB0aGlzLl9fY3JlYXRlQW5kVXBkYXRlRGF0YVRleHR1cmVJbm5lcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIGltcGxlbWVudGF0aW9uIGZvciBjcmVhdGluZyBhbmQgdXBkYXRpbmcgdGhlIGRhdGEgdGV4dHVyZS5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB0aGUgYWN0dWFsIHRleHR1cmUgY3JlYXRpb24sIGRhdGEgY29weWluZywgYW5kIEdQVSB1cGxvYWQuXG4gICAqXG4gICAqIEBwYXJhbSBfY29weVNpemVJbkJ5dGUgLSBPcHRpb25hbCBsaW1pdCBvbiBob3cgbWFueSBieXRlcyB0byBjb3B5IGZyb20gdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGJ1ZmZlclxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyBzZXZlcmFsIGNyaXRpY2FsIG9wZXJhdGlvbnM6XG4gICAqIC0gUmV0cmlldmVzIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBidWZmZXIgZnJvbSBtZW1vcnkgbWFuYWdlclxuICAgKiAtIENhbGN1bGF0ZXMgYXBwcm9wcmlhdGUgdGV4dHVyZSBzaXplIGJhc2VkIG9uIHRoZSByZXNlcnZlZCBsYXlvdXRcbiAgICogLSBIYW5kbGVzIGJvdGggdGV4dHVyZSBjcmVhdGlvbiAoZmlyc3QgdGltZSkgYW5kIHRleHR1cmUgdXBkYXRlcyAoc3Vic2VxdWVudCBjYWxscylcbiAgICogLSBDb21iaW5lcyBHUFUgaW5zdGFuY2UgZGF0YSB3aXRoIG1vcnBoIHRhcmdldCBkYXRhIGZvciBjb21wbGV0ZSB0ZXh0dXJlXG4gICAqIC0gVXBsb2FkcyBvbmx5IHRoZSBieXRlcyBpbiB1c2UsIG5vdCB0aGUgd2hvbGUgcmVzZXJ2ZWQgY2FwYWNpdHlcbiAgICogLSBNYW5hZ2VzIHRleHR1cmUgYWxpZ25tZW50IGFuZCBwYWRkaW5nIHJlcXVpcmVtZW50c1xuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZUFuZFVwZGF0ZURhdGFUZXh0dXJlSW5uZXIoKSB7XG4gICAgY29uc3QgbWVtb3J5TWFuYWdlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlcjtcblxuICAgIC8vIHRoZSBHUFUgZ2xvYmFsIFN0b3JhZ2VcbiAgICBjb25zdCBzaXplc09mVGhlQnVmZmVycyA9IG1lbW9yeU1hbmFnZXIuZ2V0U2l6ZXNPZlRoZUJ1ZmZlcnMoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSk7XG4gICAgY29uc3QgdG90YWxTaXplT2ZUaGVCdWZmZXJzID0gc2l6ZXNPZlRoZUJ1ZmZlcnMucmVkdWNlKChhY2MsIHNpemUpID0+IGFjYyArIHNpemUsIDApO1xuICAgIGNvbnN0IGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMgPSBtZW1vcnlNYW5hZ2VyLmdldEJ1ZmZlcnMoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSk7XG4gICAgY29uc3QgZ3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQgPSBncHVJbnN0YW5jZURhdGFCdWZmZXJzLmxlbmd0aDtcbiAgICBpZiAoZ3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQgIT09IHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQpIHtcbiAgICAgIHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQgPSBncHVJbnN0YW5jZURhdGFCdWZmZXJDb3VudDtcbiAgICAgIHRoaXMuZGVsZXRlRGF0YVRleHR1cmUoKTtcbiAgICB9XG5cbiAgICBjb25zdCBnbHcgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgIGlmIChnbHcgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBkYXRhVGV4dHVyZVdpZHRoID0gZ2x3LmdldE1heFRleHR1cmVTaXplKCk7XG4gICAgaWYgKHRoaXMuX19kYXRhVGV4dHVyZVVpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIGNvbnN0IHRvdGFsU2l6ZU9mVGhlQnVmZmVyc0luVGV4ZWwgPSB0b3RhbFNpemVPZlRoZUJ1ZmZlcnMgLyA0IC8gNDtcbiAgICAgIGNvbnN0IGRhdGFUZXh0dXJlSGVpZ2h0ID0gTWF0aC5jZWlsKHRvdGFsU2l6ZU9mVGhlQnVmZmVyc0luVGV4ZWwgLyBkYXRhVGV4dHVyZVdpZHRoKTtcbiAgICAgIGNvbnN0IGRhdGFUZXh0dXJlQnl0ZVNpemUgPSBkYXRhVGV4dHVyZVdpZHRoICogZGF0YVRleHR1cmVIZWlnaHQgKiA0ICogNDtcbiAgICAgIC8vIFRoZSBsaWdodCBjbHVzdGVyIGxpc3RzIGFyZSBsYXJnZSBhbmQgdXBsb2FkZWQgYXMgZGlydHkgcmFuZ2VzLCBzbyB0aGUgZ2VuZXJpYyB1cGxvYWQgc2tpcHMgdGhlbS5cbiAgICAgIGNvbnN0IGxpZ2h0Q2x1c3RlclN5c3RlbSA9IHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtO1xuICAgICAgY29uc3QgZXhjbHVkZWRCeXRlUmFuZ2VzID0gbGlnaHRDbHVzdGVyU3lzdGVtLl9nZXRFeGNsdWRlZEJ5dGVSYW5nZXMoKTtcbiAgICAgIGxldCBsYXllckJ5dGVPZmZzZXQgPSAwO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBncHVJbnN0YW5jZURhdGFCdWZmZXJzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IGdwdUluc3RhbmNlRGF0YUJ1ZmZlciA9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnNbaV07XG4gICAgICAgIC8vIE9ubHkgdGhlIGJ5dGVzIGluIHVzZSBhcmUgdXBsb2FkZWQuIFRoZSByZXN0IG9mIHRoZSBsYXllciBpcyBhbGxvY2F0ZWQgYnV0IG5ldmVyIHJlYWQuXG4gICAgICAgIGNvbnN0IGJ1ZmZlclNpemVGb3JEYXRhVGV4dHVyZUluQnl0ZSA9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlci50YWtlblNpemVJbkJ5dGU7XG4gICAgICAgIGlmIChidWZmZXJTaXplRm9yRGF0YVRleHR1cmVJbkJ5dGUgPiBkYXRhVGV4dHVyZUJ5dGVTaXplKSB7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybignVGhlIGJ1ZmZlciBzaXplIGV4Y2VlZHMgdGhlIHNpemUgb2YgdGhlIGRhdGEgdGV4dHVyZS4nKTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBsYXllckFycmF5ID0gbmV3IEZsb2F0MzJBcnJheShncHVJbnN0YW5jZURhdGFCdWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSk7XG4gICAgICAgIGZvciAoY29uc3QgW3N0YXJ0LCBlbmRdIG9mIHN1YnRyYWN0Qnl0ZVJhbmdlcyhcbiAgICAgICAgICBsYXllckJ5dGVPZmZzZXQsXG4gICAgICAgICAgbGF5ZXJCeXRlT2Zmc2V0ICsgTWF0aC5taW4oYnVmZmVyU2l6ZUZvckRhdGFUZXh0dXJlSW5CeXRlLCBkYXRhVGV4dHVyZUJ5dGVTaXplKSxcbiAgICAgICAgICBleGNsdWRlZEJ5dGVSYW5nZXNcbiAgICAgICAgKSkge1xuICAgICAgICAgIHRoaXMuX191cGxvYWREYXRhVGV4dHVyZVRleGVscyhsYXllckFycmF5LCBsYXllckJ5dGVPZmZzZXQsIHN0YXJ0LCBlbmQsIGRhdGFUZXh0dXJlV2lkdGgpO1xuICAgICAgICB9XG5cbiAgICAgICAgbGF5ZXJCeXRlT2Zmc2V0ICs9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgICAgfVxuICAgICAgLy8gVXBsb2FkIHRoZSBieXRlIHJhbmdlcyB0aGUgbGlnaHQgY2x1c3RlciBzeXN0ZW0gcmVidWlsdCBvbiB0aGUgQ1BVIHNpbmNlIHRoZSBsYXN0IGZyYW1lLiBUaGV5IHdlcmUgc2tpcHBlZFxuICAgICAgLy8gYnkgdGhlIGdlbmVyaWMgdXBsb2FkIGFib3ZlOyB0aGUgcmFuZ2VzIG9mIGEgdmlldyBuZXZlciBjcm9zcyBhIGJ1ZmZlciBib3VuZGFyeSAoYSB2aWV3IHJlZ2lvbiBpcyBhbGxvY2F0ZWRcbiAgICAgIC8vIGluIG9uZSBidWZmZXIpLCBzbyB0aGUgbGF5ZXIgY2FuIGJlIGZvdW5kIHdpdGggYSBzaW1wbGUgY29udGFpbm1lbnQgdGVzdC5cbiAgICAgIGZvciAoY29uc3QgW3N0YXJ0LCBlbmRdIG9mIGxpZ2h0Q2x1c3RlclN5c3RlbS5fdGFrZURpcnR5Qnl0ZVJhbmdlcygpKSB7XG4gICAgICAgIGxldCBsYXllclN0YXJ0ID0gMDtcbiAgICAgICAgZm9yIChjb25zdCBidWZmZXIgb2YgZ3B1SW5zdGFuY2VEYXRhQnVmZmVycykge1xuICAgICAgICAgIGNvbnN0IGxheWVyRW5kID0gbGF5ZXJTdGFydCArIGJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgICAgICAgIGlmIChzdGFydCA+PSBsYXllclN0YXJ0ICYmIGVuZCA8PSBsYXllckVuZCkge1xuICAgICAgICAgICAgY29uc3QgbGF5ZXJBcnJheSA9IG5ldyBGbG9hdDMyQXJyYXkoYnVmZmVyLmdldEFycmF5QnVmZmVyKCkpO1xuICAgICAgICAgICAgdGhpcy5fX3VwbG9hZERhdGFUZXh0dXJlVGV4ZWxzKGxheWVyQXJyYXksIGxheWVyU3RhcnQsIHN0YXJ0LCBlbmQsIGRhdGFUZXh0dXJlV2lkdGgpO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgICAgfVxuICAgICAgICAgIGxheWVyU3RhcnQgPSBsYXllckVuZDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBtb3JwaEJ1ZmZlcnMgPSBtZW1vcnlNYW5hZ2VyLmdldEJ1ZmZlcnMoQnVmZmVyVXNlLkdQVVZlcnRleERhdGEpO1xuXG4gICAgICAvLyBSZXNlcnZlIHRoZSB3aG9sZSBjYXBhY2l0eSBvZiBlYWNoIEdQVSBpbnN0YW5jZSBkYXRhIGJ1ZmZlciAoYWxpZ25lZCB0byB0aGUgcm93cyBvZiB0aGUgdGV4dHVyZSksXG4gICAgICAvLyBhbmQgcGxhY2UgdGhlIG1vcnBoIGRhdGEgYWZ0ZXIgdGhlbS4gVGhpcyBsYXlvdXQgbWF0Y2hlcyB0aGUgdXBkYXRlIHBhdGggYWJvdmUgYW5kIHRoZSBsb2NhdGlvbnNcbiAgICAgIC8vIHVzZWQgYnkgc2hhZGVycyAoc2VlIE1lbW9yeU1hbmFnZXIuZ2V0Qnl0ZU9mZnNldE9mRXhpc3RpbmdCdWZmZXJzKSwgYW5kIGFsbG9jYXRpb25zIGFmdGVyIHRoZSBjcmVhdGlvblxuICAgICAgLy8gb2YgdGhlIHRleHR1cmUgKGUuZy4gYm9uZSBkYXRhIG9mIGEgU2tlbGV0YWxDb21wb25lbnQpIG5ldmVyIG92ZXJ3cml0ZSB0aGUgbW9ycGggZGF0YS5cbiAgICAgIGNvbnN0IGRhdGFUZXh0dXJlV2lkdGhJbkJ5dGUgPSBkYXRhVGV4dHVyZVdpZHRoICogNCAqIDQ7XG4gICAgICBjb25zdCBpbnN0YW5jZURhdGFSZWdpb25TaXplczogQnl0ZVtdID0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVycy5tYXAoXG4gICAgICAgIGJ1ZmZlciA9PiBNYXRoLmNlaWwoYnVmZmVyLmJ5dGVMZW5ndGggLyBkYXRhVGV4dHVyZVdpZHRoSW5CeXRlKSAqIGRhdGFUZXh0dXJlV2lkdGhJbkJ5dGVcbiAgICAgICk7XG4gICAgICBjb25zdCBpbnN0YW5jZURhdGFSZWdpb25Ub3RhbFNpemUgPSBpbnN0YW5jZURhdGFSZWdpb25TaXplcy5yZWR1Y2UoKGFjYywgc2l6ZSkgPT4gYWNjICsgc2l6ZSwgMCk7XG4gICAgICBjb25zdCBtb3JwaEJ1ZmZlckJ5dGVMZW5ndGggPSBtb3JwaEJ1ZmZlcnMucmVkdWNlKChhY2MsIGJ1ZmZlcikgPT4gYWNjICsgYnVmZmVyLmJ5dGVMZW5ndGgsIDApO1xuICAgICAgY29uc3QgZGF0YVJvd3MgPSBNYXRoLm1heChcbiAgICAgICAgTWF0aC5jZWlsKChpbnN0YW5jZURhdGFSZWdpb25Ub3RhbFNpemUgKyBtb3JwaEJ1ZmZlckJ5dGVMZW5ndGgpIC8gZGF0YVRleHR1cmVXaWR0aEluQnl0ZSksXG4gICAgICAgIDFcbiAgICAgICk7XG5cbiAgICAgIC8vIEFwcGVuZCB0aGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgdGFibGVzIHRvIHRoZSBkYXRhIHRleHR1cmUgc28gdGhhdCBtdWx0aS1kcmF3XG4gICAgICAvLyByZW5kZXJpbmcgZG9lcyBub3QgY29uc3VtZSBleHRyYSB0ZXh0dXJlIHVuaXRzIChtb2JpbGUgdGV4dHVyZSB1bml0IGxpbWl0cykuXG4gICAgICAvLyBUaGUgcm93cyBhcmUgb25seSByZXNlcnZlZCB3aGlsZSB0aGUgZmVhdHVyZSBpcyB1c2FibGUuXG4gICAgICBjb25zdCBpc0luc3RhbmNlU2lkRW5hYmxlZCA9XG4gICAgICAgIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCAmJiB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmlzSW5zdGFuY2VTaWRUZXh0dXJlQ2FwYWJsZTtcbiAgICAgIGNvbnN0IHNpZFRhYmxlID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuICAgICAgY29uc3Qgc2lkU2xvdENhcGFjaXR5ID0gaXNJbnN0YW5jZVNpZEVuYWJsZWQgPyBNYXRoLm1heChzaWRUYWJsZS51c2VkRW5kLCAxKSA6IDA7XG4gICAgICBjb25zdCBzaWRSb3dzID0gaXNJbnN0YW5jZVNpZEVuYWJsZWQgPyBNYXRoLm1heChNYXRoLmNlaWwoc2lkU2xvdENhcGFjaXR5IC8gZGF0YVRleHR1cmVXaWR0aCksIDEpIDogMDtcbiAgICAgIGNvbnN0IHJlbWFwUm93cyA9IGlzSW5zdGFuY2VTaWRFbmFibGVkXG4gICAgICAgID8gTWF0aC5tYXgoTWF0aC5jZWlsKE1hdGguY2VpbChzaWRTbG90Q2FwYWNpdHkgLyA0KSAvIGRhdGFUZXh0dXJlV2lkdGgpLCAxKVxuICAgICAgICA6IDA7XG4gICAgICBjb25zdCBkYXRhVGV4dHVyZUhlaWdodCA9IGRhdGFSb3dzICsgc2lkUm93cyArIHJlbWFwUm93cztcbiAgICAgIHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoID0gZGF0YVRleHR1cmVXaWR0aDtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZEJhc2VSb3cgPSBkYXRhUm93cztcbiAgICAgIHRoaXMuX19pbnN0YW5jZVJlbWFwQmFzZVJvdyA9IGRhdGFSb3dzICsgc2lkUm93cztcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZEJhc2VWZWM0ID0gdGhpcy5fX2luc3RhbmNlU2lkQmFzZVJvdyAqIGRhdGFUZXh0dXJlV2lkdGg7XG4gICAgICB0aGlzLl9faW5zdGFuY2VSZW1hcEJhc2VWZWM0ID0gdGhpcy5fX2luc3RhbmNlUmVtYXBCYXNlUm93ICogZGF0YVRleHR1cmVXaWR0aDtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZENhcGFjaXR5ID0gc2lkU2xvdENhcGFjaXR5O1xuICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlTW9ycGhEYXRhQnl0ZUxlbmd0aCA9IG1vcnBoQnVmZmVyQnl0ZUxlbmd0aDtcbiAgICAgIGlmIChpc0luc3RhbmNlU2lkRW5hYmxlZCkge1xuICAgICAgICAvLyBUaGUgbmV3IHRleHR1cmUgc3RhcnRzIHplcm9lZCwgc28gYm90aCByZWdpb25zIG11c3QgYmUgdXBsb2FkZWQgYWdhaW4uXG4gICAgICAgIHNpZFRhYmxlLm1hcmtBbGxEaXJ0eSgpO1xuICAgICAgfVxuXG4gICAgICB0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLnRvdGFsU2l6ZU9mR1BVU2hhZGVyRGF0YVN0b3JhZ2VFeGNlcHRNb3JwaERhdGEgPSBpbnN0YW5jZURhdGFSZWdpb25Ub3RhbFNpemU7XG5cbiAgICAgIC8vIENyZWF0ZSB0aGUgc3RvcmFnZSB3aXRob3V0IHVwbG9hZGluZyBpdHMgd2hvbGUgKG1vc3RseSB1bnVzZWQpIGNhcGFjaXR5LiB0ZXhTdG9yYWdlMkQgemVyby1maWxsc1xuICAgICAgLy8gdGhlIHRleHR1cmUsIGFuZCBvbmx5IHRoZSBieXRlcyBpbiB1c2UgYXJlIHVwbG9hZGVkIGJlbG93LCBzbyBhIHJlY3JlYXRpb24gY29zdHMgdGhlIGRhdGEgaW4gdXNlXG4gICAgICAvLyAoZS5nLiBhIGZldyBodW5kcmVkIEtCKSBpbnN0ZWFkIG9mIHRoZSBmdWxsIHJlc2VydmVkIHBvb2wgKDEyOCBNQiBhdCB0aGUgZGVmYXVsdCByYXRpb3MpLlxuICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlVWlkID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVUZXhTdG9yYWdlMkQoe1xuICAgICAgICBsZXZlbHM6IDEsXG4gICAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0LlJHQkEzMkYsXG4gICAgICAgIHdpZHRoOiBkYXRhVGV4dHVyZVdpZHRoLFxuICAgICAgICBoZWlnaHQ6IGRhdGFUZXh0dXJlSGVpZ2h0LFxuICAgICAgfSk7XG4gICAgICBsZXQgZHN0Qnl0ZU9mZnNldCA9IDA7XG4gICAgICBncHVJbnN0YW5jZURhdGFCdWZmZXJzLmZvckVhY2goKGJ1ZmZlciwgaSkgPT4ge1xuICAgICAgICAvLyBUaGUgcmVzdCBvZiB0aGUgcmVnaW9uIGlzIG5vdCB0YWtlbiB5ZXQsIHNvIGl0IHN0YXlzIHplcm8uXG4gICAgICAgIHRoaXMuX191cGxvYWREYXRhVGV4dHVyZVRleGVscyhcbiAgICAgICAgICBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlci5nZXRBcnJheUJ1ZmZlcigpKSxcbiAgICAgICAgICBkc3RCeXRlT2Zmc2V0LFxuICAgICAgICAgIGRzdEJ5dGVPZmZzZXQsXG4gICAgICAgICAgZHN0Qnl0ZU9mZnNldCArIGJ1ZmZlci50YWtlblNpemVJbkJ5dGUsXG4gICAgICAgICAgZGF0YVRleHR1cmVXaWR0aFxuICAgICAgICApO1xuICAgICAgICBkc3RCeXRlT2Zmc2V0ICs9IGluc3RhbmNlRGF0YVJlZ2lvblNpemVzW2ldO1xuICAgICAgfSk7XG4gICAgICBtb3JwaEJ1ZmZlcnMuZm9yRWFjaChidWZmZXIgPT4ge1xuICAgICAgICB0aGlzLl9fdXBsb2FkRGF0YVRleHR1cmVUZXhlbHMoXG4gICAgICAgICAgbmV3IEZsb2F0MzJBcnJheShidWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSksXG4gICAgICAgICAgZHN0Qnl0ZU9mZnNldCxcbiAgICAgICAgICBkc3RCeXRlT2Zmc2V0LFxuICAgICAgICAgIGRzdEJ5dGVPZmZzZXQgKyBidWZmZXIuYnl0ZUxlbmd0aCxcbiAgICAgICAgICBkYXRhVGV4dHVyZVdpZHRoXG4gICAgICAgICk7XG4gICAgICAgIGRzdEJ5dGVPZmZzZXQgKz0gYnVmZmVyLmJ5dGVMZW5ndGg7XG4gICAgICB9KTtcblxuICAgICAgLy8gVGhlIG5ldyB0ZXh0dXJlIGNvbnRhaW5zIGV2ZXJ5dGhpbmcsIGluY2x1ZGluZyB0aGUgbGlnaHQgY2x1c3RlcnMgYnVpbHQgb24gdGhlIENQVS5cbiAgICAgIHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtLl90YWtlRGlydHlCeXRlUmFuZ2VzKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgdGhlIGJ5dGVzIGBbc3RhcnQsIGVuZClgIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSAoMTYtYnl0ZSBhbGlnbmVkLCBpbiB0aGUgY29uY2F0ZW5hdGVkIGxheWVycykgdG8gdGhlXG4gICAqIGRhdGEgdGV4dHVyZSwgd2hlcmUgdGV4ZWwgYG5gIGhvbGRzIGJ5dGVzIGAxNm5gIHRvIGAxNm4gKyAxNWAuIFRoZSByYW5nZSBpcyBzcGxpdCBpbnRvIGEgcGFydGlhbCBmaXJzdCByb3csIGZ1bGxcbiAgICogcm93cyBhbmQgYSBwYXJ0aWFsIGxhc3Qgcm93LlxuICAgKlxuICAgKiBAcGFyYW0gbGF5ZXJBcnJheSAtIFRoZSB3aG9sZSBtZW1vcnkgb2YgdGhlIGxheWVyIHRoYXQgY29udGFpbnMgdGhlIHJhbmdlXG4gICAqIEBwYXJhbSBsYXllckJ5dGVPZmZzZXQgLSBUaGUgYnl0ZSBvZmZzZXQgb2YgdGhlIGxheWVyIGluIHRoZSBjb25jYXRlbmF0ZWQgbGF5ZXJzXG4gICAqL1xuICBwcml2YXRlIF9fdXBsb2FkRGF0YVRleHR1cmVUZXhlbHMoXG4gICAgbGF5ZXJBcnJheTogRmxvYXQzMkFycmF5LFxuICAgIGxheWVyQnl0ZU9mZnNldDogbnVtYmVyLFxuICAgIHN0YXJ0OiBudW1iZXIsXG4gICAgZW5kOiBudW1iZXIsXG4gICAgd2lkdGg6IG51bWJlclxuICApIHtcbiAgICBjb25zdCByZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBsZXQgdGV4ZWwgPSBNYXRoLmZsb29yKHN0YXJ0IC8gMTYpO1xuICAgIGNvbnN0IGVuZFRleGVsID0gTWF0aC5jZWlsKGVuZCAvIDE2KTtcbiAgICBjb25zdCBsYXllclRleGVsID0gbGF5ZXJCeXRlT2Zmc2V0IC8gMTY7XG4gICAgY29uc3QgdXBsb2FkID0gKHg6IG51bWJlciwgeTogbnVtYmVyLCB3OiBudW1iZXIsIGg6IG51bWJlciwgZmlyc3RUZXhlbDogbnVtYmVyKSA9PiB7XG4gICAgICBjb25zdCBmcm9tID0gKGZpcnN0VGV4ZWwgLSBsYXllclRleGVsKSAqIDQ7XG4gICAgICByZXBvc2l0b3J5LnVwZGF0ZVRleHR1cmUodGhpcy5fX2RhdGFUZXh0dXJlVWlkLCBsYXllckFycmF5LnN1YmFycmF5KGZyb20sIGZyb20gKyB3ICogaCAqIDQpLCB7XG4gICAgICAgIGxldmVsOiAwLFxuICAgICAgICBvZmZzZXRYOiB4LFxuICAgICAgICBvZmZzZXRZOiB5LFxuICAgICAgICB3aWR0aDogdyxcbiAgICAgICAgaGVpZ2h0OiBoLFxuICAgICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICAgIHR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICB9KTtcbiAgICB9O1xuICAgIHdoaWxlICh0ZXhlbCA8IGVuZFRleGVsKSB7XG4gICAgICBjb25zdCB4ID0gdGV4ZWwgJSB3aWR0aDtcbiAgICAgIGNvbnN0IHkgPSBNYXRoLmZsb29yKHRleGVsIC8gd2lkdGgpO1xuICAgICAgaWYgKHggIT09IDAgfHwgZW5kVGV4ZWwgLSB0ZXhlbCA8IHdpZHRoKSB7XG4gICAgICAgIC8vIGEgcGFydGlhbCByb3dcbiAgICAgICAgY29uc3QgY291bnQgPSBNYXRoLm1pbih3aWR0aCAtIHgsIGVuZFRleGVsIC0gdGV4ZWwpO1xuICAgICAgICB1cGxvYWQoeCwgeSwgY291bnQsIDEsIHRleGVsKTtcbiAgICAgICAgdGV4ZWwgKz0gY291bnQ7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICAvLyBmdWxsIHJvd3NcbiAgICAgICAgY29uc3Qgcm93cyA9IE1hdGguZmxvb3IoKGVuZFRleGVsIC0gdGV4ZWwpIC8gd2lkdGgpO1xuICAgICAgICB1cGxvYWQoMCwgeSwgd2lkdGgsIHJvd3MsIHRleGVsKTtcbiAgICAgICAgdGV4ZWwgKz0gcm93cyAqIHdpZHRoO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIHRoZSBjdXJyZW50IGRhdGEgdGV4dHVyZSBhbmQgZnJlZXMgYXNzb2NpYXRlZCBHUFUgcmVzb3VyY2VzLlxuICAgKiBUaGlzIG1ldGhvZCBzaG91bGQgYmUgY2FsbGVkIHdoZW4gdGhlIGRhdGEgdGV4dHVyZSBuZWVkcyB0byBiZSByZWNyZWF0ZWRcbiAgICogb3Igd2hlbiBjbGVhbmluZyB1cCByZXNvdXJjZXMuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIEFmdGVyIGNhbGxpbmcgdGhpcyBtZXRob2QsIHRoZSBkYXRhIHRleHR1cmUgVUlEIGlzIHJlc2V0IHRvIGFuIGludmFsaWQgc3RhdGUsXG4gICAqIGFuZCBhIG5ldyBkYXRhIHRleHR1cmUgd2lsbCBiZSBjcmVhdGVkIG9uIHRoZSBuZXh0IHJlbmRlcmluZyBjeWNsZS5cbiAgICovXG4gIGRlbGV0ZURhdGFUZXh0dXJlKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9fZGF0YVRleHR1cmVVaWQgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVUZXh0dXJlKHRoaXMuX19kYXRhVGV4dHVyZVVpZCk7XG4gICAgICB0aGlzLl9fZGF0YVRleHR1cmVVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICB9XG4gICAgdGhpcy5fX2luc3RhbmNlU2lkQ2FwYWNpdHkgPSAwO1xuICAgIHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoID0gMDtcbiAgICB0aGlzLl9fZGF0YVRleHR1cmVNb3JwaERhdGFCeXRlTGVuZ3RoID0gMDtcbiAgICAvLyBUaGUgb2xkIHRleHR1cmUgb2JqZWN0IGlzIGdvbmUsIHNvIHRoZSBuZXh0IGRyYXcgbXVzdCBiaW5kIHRoZSBwcm9ncmFtIGFuZCB0aGVcbiAgICAvLyBkYXRhIHRleHR1cmUgYWdhaW4gZXZlbiBpZiB0aGUgc2FtZSBzaGFkZXIgcHJvZ3JhbSBpcyBzdGlsbCBjdXJyZW50LlxuICAgIHRoaXMuX19sYXN0U2hhZGVyID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIH1cblxuICAvKipcbiAgICogUHJlcGFyZXMgdGhlIHJlbmRlcmluZyBwaXBlbGluZSBiZWZvcmUgYWN0dWFsIHJlbmRlcmluZyBiZWdpbnMuXG4gICAqIFRoaXMgbWV0aG9kIHVwZGF0ZXMgR1BVIHN0b3JhZ2UgKGRhdGEgdGV4dHVyZSBhbmQgVUJPKSBiYXNlZCBvbiBjb21wb25lbnRcbiAgICogdXBkYXRlIHN0YXRlcyBhbmQgbWFuYWdlcyBsaWdodCBjb21wb25lbnRzIGZvciB0aGUgY3VycmVudCBmcmFtZS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgY29uZGl0aW9uYWwgdXBkYXRlcyBiYXNlZCBvbiB3aGF0IGhhcyBjaGFuZ2VkOlxuICAgKiAtIEZ1bGwgdXBkYXRlOiBXaGVuIGFuaW1hdGlvbiwgdHJhbnNmb3Jtcywgc2NlbmUgZ3JhcGgsIG9yIG1hdGVyaWFscyBjaGFuZ2VcbiAgICogLSBDYW1lcmEtb25seSB1cGRhdGU6IFdoZW4gb25seSBjYW1lcmEgb3IgY2FtZXJhIGNvbnRyb2xsZXIgZGF0YSBjaGFuZ2VzXG4gICAqIC0gQWxzbyByZXRyaWV2ZXMgY3VycmVudCBsaWdodCBjb21wb25lbnRzIGZvciB0aGUgcmVuZGVyaW5nIHBhc3NcbiAgICpcbiAgICogVGhlIG1ldGhvZCB0cmFja3MgdXBkYXRlIGNvdW50cyB0byBhdm9pZCB1bm5lY2Vzc2FyeSBHUFUgdXBsb2FkcyBhbmRcbiAgICogcHJvdmlkZXMgb3B0aW1hbCBwZXJmb3JtYW5jZSBieSB1cGRhdGluZyBvbmx5IHdoYXQgaGFzIGNoYW5nZWQuXG4gICAqL1xuICBwcmVyZW5kZXIoKTogdm9pZCB7XG4gICAgLy8gVGhlIGluc3RhbmNlIFNJRCAvIHJlbWFwIHJlZ2lvbnMgYXJlIGFwcGVuZGVkIHRvIHRoZSBkYXRhIHRleHR1cmUuIFJlY3JlYXRlIGl0XG4gICAgLy8gd2hlbiB0aGUgbnVtYmVyIG9mIHN0YWJsZSBpbnN0YW5jZSBzbG90cyBvdXRncm93cyB0aGUgY3VycmVudGx5IHJlc2VydmVkIHJvd3MuXG4gICAgY29uc3QgaW5zdGFuY2VTaWRFbmFibGVkID1cbiAgICAgIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCAmJiB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmlzSW5zdGFuY2VTaWRUZXh0dXJlQ2FwYWJsZTtcbiAgICBpZiAoaW5zdGFuY2VTaWRFbmFibGVkKSB7XG4gICAgICBjb25zdCBzaWRUYWJsZSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZTtcbiAgICAgIGlmIChcbiAgICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCAmJlxuICAgICAgICBzaWRUYWJsZS51c2VkRW5kID4gdGhpcy5fX2luc3RhbmNlU2lkQ2FwYWNpdHlcbiAgICAgICkge1xuICAgICAgICB0aGlzLmRlbGV0ZURhdGFUZXh0dXJlKCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gUmUtdXBsb2FkIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSB3aGVuIGFueSBvZiBpdHMgc291cmNlcyBjaGFuZ2VkLiBUaGUgbGlnaHQgY2x1c3RlciBzeXN0ZW0gaXMgb25lIG9mIHRoZW06XG4gICAgLy8gaXQgd3JpdGVzIHRoZSBhbGwtbGlnaHQgbGlzdCBhbmQgdGhlIGNsdXN0ZXIgdGFibGVzIGludG8gdGhlIHNhbWUgZGF0YSwgc28gaXRzIGBkYXRhVmVyc2lvbmAgaGFzIHRvIGJlXG4gICAgLy8gY29tcGFyZWQgbGlrZSB0aGUgY29tcG9uZW50IHVwZGF0ZSBjb3VudHMuIChUaGUgY2x1c3RlciB0YWJsZXMgdGhlbXNlbHZlcyBhcmUgdXBsb2FkZWQgYXMgZGlydHkgcmFuZ2VzIGJ5XG4gICAgLy8gX19jcmVhdGVBbmRVcGRhdGVEYXRhVGV4dHVyZUlubmVyLilcbiAgICBpZiAoXG4gICAgICBBbmltYXRpb25Db21wb25lbnQuZ2V0SXNBbmltYXRpbmcodGhpcy5fX2VuZ2luZSkgfHxcbiAgICAgIFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuc3RhdGVWZXJzaW9uICE9PSB0aGlzLl9fbGFzdE1hdGVyaWFsc1VwZGF0ZUNvdW50IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLmxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbiAhPT0gdGhpcy5fX2xhc3RMaWdodENsdXN0ZXJEYXRhVmVyc2lvbiB8fFxuICAgICAgTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIHRoaXMuX19lbmdpbmUuX2dwdUluc3RhbmNlRGF0YVZlcnNpb24gIT09IHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhVmVyc2lvbiB8fFxuICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZFxuICAgICkge1xuICAgICAgLy8gU2V0dXAgR1BVIFN0b3JhZ2UgKERhdGEgVGV4dHVyZSAmIFVCTylcbiAgICAgIHRoaXMuX19jcmVhdGVBbmRVcGRhdGVEYXRhVGV4dHVyZSgpO1xuICAgICAgdGhpcy5fX2NyZWF0ZUFuZFVwZGF0ZVVCTygpO1xuICAgICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgPSBTY2VuZUdyYXBoQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudENhbWVyYVVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gX2dldENhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0TWF0ZXJpYWxzVXBkYXRlQ291bnQgPSB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5zdGF0ZVZlcnNpb247XG4gICAgICB0aGlzLl9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uID0gdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb247XG4gICAgICB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50ID0gTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24gPSB0aGlzLl9fZW5naW5lLl9ncHVJbnN0YW5jZURhdGFWZXJzaW9uO1xuICAgIH1cblxuICAgIGlmIChcbiAgICAgIEJsZW5kU2hhcGVDb21wb25lbnQudXBkYXRlQ291bnQgIT09IHRoaXMuX19sYXN0QmxlbmRTaGFwZUNvbXBvbmVudHNVcGRhdGVDb3VudEZvcldlaWdodHMgfHxcbiAgICAgIEJsZW5kU2hhcGVDb21wb25lbnQuZ2V0Q291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzKHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzXG4gICAgKSB7XG4gICAgICB0aGlzLl9fdXBkYXRlTW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlcigpO1xuICAgICAgdGhpcy5fX2xhc3RCbGVuZFNoYXBlQ29tcG9uZW50c1VwZGF0ZUNvdW50Rm9yV2VpZ2h0cyA9IEJsZW5kU2hhcGVDb21wb25lbnQudXBkYXRlQ291bnQ7XG4gICAgICB0aGlzLl9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzID0gQmxlbmRTaGFwZUNvbXBvbmVudC5nZXRDb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHModGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5fbWFrZVNoYWRlckludmFsaWRhdGVUb01vcnBoTWF0ZXJpYWxzKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX19zZXR0bGVQcmV2aW91c01vcnBoV2VpZ2h0cygpO1xuICAgIH1cblxuICAgIHRoaXMuX191cGRhdGVNb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVycygpO1xuXG4gICAgdGhpcy5fX2xpZ2h0Q29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoTGlnaHRDb21wb25lbnQpIGFzXG4gICAgICB8IExpZ2h0Q29tcG9uZW50W11cbiAgICAgIHwgdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdW5pZm9ybSBidWZmZXJzIGNvbnRhaW5pbmcgbW9ycGggdGFyZ2V0IHdlaWdodHMgZm9yIGJsZW5kIHNoYXBlIGFuaW1hdGlvbi5cbiAgICogQ29waWVzIHdlaWdodCB2YWx1ZXMgZnJvbSBibGVuZCBzaGFwZSBjb21wb25lbnRzIHRvIEdQVS1hY2Nlc3NpYmxlIHVuaWZvcm0gYnVmZmVycy5cbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVNb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyKGlzTmV3QnVmZmVyID0gZmFsc2UpIHtcbiAgICBjb25zdCBtZW1vcnlNYW5hZ2VyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyO1xuICAgIGNvbnN0IGJsZW5kU2hhcGVEYXRhQnVmZmVyOiBCdWZmZXIgfCB1bmRlZmluZWQgPSBtZW1vcnlNYW5hZ2VyLmdldEJ1ZmZlcihCdWZmZXJVc2UuR1BVVmVydGV4RGF0YSk7XG4gICAgaWYgKGJsZW5kU2hhcGVEYXRhQnVmZmVyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKGJsZW5kU2hhcGVEYXRhQnVmZmVyLnRha2VuU2l6ZUluQnl0ZSA9PT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGVsZW1lbnROdW1Ub0NvcHkgPSBCbGVuZFNoYXBlQ29tcG9uZW50Ll93cml0ZU1vcnBoV2VpZ2h0c1VuaWZvcm1BcnJheShcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c1R5cGVkQXJyYXkhLFxuICAgICAgaXNOZXdCdWZmZXJcbiAgICApO1xuICAgIHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzU2V0dGxlZCA9IGZhbHNlO1xuICAgIGlmIChlbGVtZW50TnVtVG9Db3B5ID4gMCkge1xuICAgICAgdGhpcy5fX3VwbG9hZE1vcnBoV2VpZ2h0cyhlbGVtZW50TnVtVG9Db3B5KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fdXBsb2FkTW9ycGhXZWlnaHRzKGVsZW1lbnROdW1Ub0NvcHk6IG51bWJlcikge1xuICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkudXBkYXRlVW5pZm9ybUJ1ZmZlcihcbiAgICAgIHRoaXMuX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkLFxuICAgICAgdGhpcy5fX3VuaWZvcm1Nb3JwaFdlaWdodHNUeXBlZEFycmF5ISxcbiAgICAgIDAsXG4gICAgICBlbGVtZW50TnVtVG9Db3B5XG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYWtlcyB0aGUgd2VpZ2h0cyBvZiB0aGUgcHJldmlvdXMgZnJhbWUgaW4gdGhlIG1vcnBoIHdlaWdodHMgdW5pZm9ybSBidWZmZXIgZXF1YWwgdG8gdGhlIGN1cnJlbnQgd2VpZ2h0cyBvbmNlXG4gICAqIHRoZSB3ZWlnaHRzIHN0b3BwZWQgY2hhbmdpbmcgKHRlbXBvcmFsIGFudGktYWxpYXNpbmcgb25seSkuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dGxlUHJldmlvdXNNb3JwaFdlaWdodHMoKSB7XG4gICAgaWYgKHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzU2V0dGxlZCB8fCB0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c1R5cGVkQXJyYXkgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9faXNQcmV2aW91c01vcnBoV2VpZ2h0c1NldHRsZWQgPSB0cnVlO1xuICAgIGNvbnN0IGVsZW1lbnROdW1Ub0NvcHkgPSBCbGVuZFNoYXBlQ29tcG9uZW50Ll9zZXR0bGVQcmV2aW91c01vcnBoV2VpZ2h0cyhcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c1R5cGVkQXJyYXlcbiAgICApO1xuICAgIGlmIChlbGVtZW50TnVtVG9Db3B5ID4gMCkge1xuICAgICAgdGhpcy5fX3VwbG9hZE1vcnBoV2VpZ2h0cyhlbGVtZW50TnVtVG9Db3B5KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB3aGV0aGVyIFVuaWZvcm0gQnVmZmVyIE9iamVjdHMgKFVCTykgc2hvdWxkIGJlIHVzZWQgZm9yIGRhdGEgc3RvcmFnZS5cbiAgICogVUJPcyBhcmUgb25seSB1c2VkIHdoZW4gYm90aCBXZWJHTCAyLjAgaXMgYXZhaWxhYmxlIGFuZCBVQk8gdXNhZ2UgaXMgZW5hYmxlZCBpbiBjb25maWd1cmF0aW9uLlxuICAgKlxuICAgKiBAcmV0dXJucyB0cnVlIGlmIFVCT3Mgc2hvdWxkIGJlIHVzZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBVQk9zIHByb3ZpZGUgbW9yZSBlZmZpY2llbnQgdW5pZm9ybSBkYXRhIHRyYW5zZmVyIGZvciBXZWJHTCAyLjAgY29udGV4dHNcbiAgICogYW5kIGNhbiBzdG9yZSBsYXJnZXIgYW1vdW50cyBvZiB1bmlmb3JtIGRhdGEgY29tcGFyZWQgdG8gaW5kaXZpZHVhbCB1bmlmb3Jtcy5cbiAgICovXG4gIHByaXZhdGUgX19pc1Vib1VzZSgpIHtcbiAgICByZXR1cm4gKFxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciEuaXNXZWJHTDIgJiYgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNVYm9FbmFibGVkXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuZCB1cGRhdGVzIHRoZSBVbmlmb3JtIEJ1ZmZlciBPYmplY3QgKFVCTykgd2l0aCBjdXJyZW50IHNoYWRlciBkYXRhLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBvbmx5IGFjdGl2ZSB3aGVuIFVCTyB1c2FnZSBpcyBlbmFibGVkIGFuZCBXZWJHTCAyLjAgaXMgYXZhaWxhYmxlLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgVUJPIHN0b3JlcyB0aGUgc2FtZSBkYXRhIGFzIHRoZSBkYXRhIHRleHR1cmUgYnV0IGluIGEgZGlmZmVyZW50IGZvcm1hdFxuICAgKiBvcHRpbWl6ZWQgZm9yIHVuaWZvcm0gYnVmZmVyIGFjY2Vzcy4gVGhpcyBtZXRob2QgaGFuZGxlczpcbiAgICogLSBJbml0aWFsIFVCTyBjcmVhdGlvbiB3aXRoIHByb3BlciBzaXplIGFsbG9jYXRpb25cbiAgICogLSBVcGRhdGluZyBleGlzdGluZyBVQk8gd2l0aCBuZXcgZGF0YSBmcm9tIEdQVSBpbnN0YW5jZSBidWZmZXJcbiAgICogLSBSZXNwZWN0aW5nIGFsaWdubWVudCByZXF1aXJlbWVudHMgZm9yIHVuaWZvcm0gYnVmZmVyIGxheW91dHNcbiAgICovXG4gIHByaXZhdGUgX19jcmVhdGVBbmRVcGRhdGVVQk8oKSB7XG4gICAgaWYgKHRoaXMuX19pc1Vib1VzZSgpKSB7XG4gICAgICBjb25zdCBnbHcgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgICAgY29uc3QgYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgPSBnbHchLmdldEFsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplKCk7XG4gICAgICBjb25zdCBtYXhDb252ZW50aW9uQmxvY2tzID0gZ2x3IS5nZXRNYXhDb252ZW50aW9uVW5pZm9ybUJsb2NrcygpO1xuICAgICAgY29uc3QgbWVtb3J5TWFuYWdlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlcjtcbiAgICAgIGNvbnN0IGJ1ZmZlcjogQnVmZmVyIHwgdW5kZWZpbmVkID0gbWVtb3J5TWFuYWdlci5nZXRCdWZmZXIoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSk7XG4gICAgICBpZiAodGhpcy5fX2RhdGFVQk9VaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICAgIHRoaXMuX19kYXRhVUJPVWlkID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXR1cFVuaWZvcm1CdWZmZXJEYXRhQXJlYShcbiAgICAgICAgICBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlciEuZ2V0QXJyYXlCdWZmZXIoKSlcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IGFycmF5ID0gbmV3IEZsb2F0MzJBcnJheShidWZmZXIhLmdldEFycmF5QnVmZmVyKCkpO1xuICAgICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnVwZGF0ZVVuaWZvcm1CdWZmZXIoXG4gICAgICAgICAgdGhpcy5fX2RhdGFVQk9VaWQsXG4gICAgICAgICAgYXJyYXksXG4gICAgICAgICAgMCxcbiAgICAgICAgICAoYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgKiBtYXhDb252ZW50aW9uQmxvY2tzKSAvIDQgLy8gKDQgYnl0ZXMgdW5pdClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXR0YWNoZXMgR1BVIGRhdGEgZm9yIGEgcHJpbWl0aXZlIChwbGFjZWhvbGRlciBpbXBsZW1lbnRhdGlvbikuXG4gICAqIFRoaXMgbWV0aG9kIGlzIHBhcnQgb2YgdGhlIENHQVBJU3RyYXRlZ3kgaW50ZXJmYWNlIGJ1dCBpcyBub3QgdXNlZFxuICAgKiBpbiB0aGUgZGF0YSB0ZXh0dXJlIHN0cmF0ZWd5IHNpbmNlIGRhdGEgaXMgaGFuZGxlZCB0aHJvdWdoIHRleHR1cmVzLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0byBhdHRhY2ggR1BVIGRhdGEgZm9yXG4gICAqL1xuICBhdHRhY2hHUFVEYXRhKF9wcmltaXRpdmU6IFByaW1pdGl2ZSk6IHZvaWQge31cblxuICAvKipcbiAgICogSW50ZXJuYWwgR1BVIGRhdGEgYXR0YWNobWVudCAocGxhY2Vob2xkZXIgaW1wbGVtZW50YXRpb24pLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBwYXJ0IG9mIHRoZSBpbnRlcmZhY2UgYnV0IG5vdCBhY3RpdmVseSB1c2VkIGluIGRhdGEgdGV4dHVyZSBzdHJhdGVneS5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMIHJlbmRlcmluZyBjb250ZXh0XG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtIC0gVGhlIHNoYWRlciBwcm9ncmFtIHRvIGF0dGFjaCBkYXRhIHRvXG4gICAqL1xuICBhdHRhY2hHUFVEYXRhSW5uZXIoX2dsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQsIF9zaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pIHt9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIHZlcnRleCBkYXRhIGZvciBhIHByaW1pdGl2ZSAocGxhY2Vob2xkZXIgaW1wbGVtZW50YXRpb24pLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBwYXJ0IG9mIHRoZSBpbnRlcmZhY2UgYnV0IGRlbGVnYXRlcyB0byBhdHRhY2hWZXJ0ZXhEYXRhSW5uZXIuXG4gICAqXG4gICAqIEBwYXJhbSBpIC0gSW5kZXggcGFyYW1ldGVyICh1bnVzZWQgaW4gdGhpcyBpbXBsZW1lbnRhdGlvbilcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdG8gYXR0YWNoIHZlcnRleCBkYXRhIGZvclxuICAgKiBAcGFyYW0gZ2x3IC0gVGhlIFdlYkdMIGNvbnRleHQgd3JhcHBlclxuICAgKiBAcGFyYW0gaW5zdGFuY2VJREJ1ZmZlclVpZCAtIFRoZSBpbnN0YW5jZSBJRCBidWZmZXIgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBhdHRhY2hWZXJ0ZXhEYXRhKFxuICAgIF9pOiBudW1iZXIsXG4gICAgX3ByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIF9nbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIsXG4gICAgX2luc3RhbmNlSURCdWZmZXJVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGVcbiAgKTogdm9pZCB7fVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBpbXBsZW1lbnRhdGlvbiBmb3IgYXR0YWNoaW5nIHZlcnRleCBkYXRhIHRvIHRoZSByZW5kZXJpbmcgcGlwZWxpbmUuXG4gICAqIFRoaXMgbWV0aG9kIGJpbmRzIHRoZSBhcHByb3ByaWF0ZSBWZXJ0ZXggQXJyYXkgT2JqZWN0IChWQU8pIG9yIHNldHMgdXBcbiAgICogdmVydGV4IGF0dHJpYnV0ZSBwb2ludGVycyBhbmQgZWxlbWVudCBidWZmZXIgYmluZGluZ3MuXG4gICAqXG4gICAqIEBwYXJhbSBtZXNoIC0gVGhlIG1lc2ggY29udGFpbmluZyB0aGUgdmVydGV4IGRhdGFcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBzcGVjaWZpYyBwcmltaXRpdmUgd2l0aGluIHRoZSBtZXNoXG4gICAqIEBwYXJhbSBwcmltaXRpdmVJbmRleCAtIEluZGV4IG9mIHRoZSBwcmltaXRpdmUgd2l0aGluIHRoZSBtZXNoXG4gICAqIEBwYXJhbSBnbHcgLSBUaGUgV2ViR0wgY29udGV4dCB3cmFwcGVyIGZvciBXZWJHTCBvcGVyYXRpb25zXG4gICAqIEBwYXJhbSBpbnN0YW5jZUlEQnVmZmVyVWlkIC0gUmVzb3VyY2UgaGFuZGxlIGZvciBpbnN0YW5jZSBJRCBidWZmZXJcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB0d28gc2NlbmFyaW9zOlxuICAgKiAtIElmIGEgVkFPIGV4aXN0cywgaXQgc2ltcGx5IGJpbmRzIHRoZSBWQU8gKG1vc3QgZWZmaWNpZW50KVxuICAgKiAtIElmIG5vIFZBTyBleGlzdHMsIGl0IG1hbnVhbGx5IHNldHMgdXAgdmVydGV4IGF0dHJpYnV0ZXMgYW5kIGluZGV4IGJ1ZmZlclxuICAgKi9cbiAgYXR0YWNoVmVydGV4RGF0YUlubmVyKFxuICAgIG1lc2g6IE1lc2gsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgcHJpbWl0aXZlSW5kZXg6IEluZGV4LFxuICAgIGdsdzogV2ViR0xDb250ZXh0V3JhcHBlcixcbiAgICBfaW5zdGFuY2VJREJ1ZmZlclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZVxuICApOiB2b2lkIHtcbiAgICAvLyBiaW5kXG4gICAgY29uc3QgdmFvID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHTFJlc291cmNlKFxuICAgICAgbWVzaC5nZXRWYW9VaWRzKHByaW1pdGl2ZUluZGV4KVxuICAgICkgYXMgV2ViR0xWZXJ0ZXhBcnJheU9iamVjdE9FUztcbiAgICBpZiAodmFvICE9IG51bGwpIHtcbiAgICAgIGdsdy5iaW5kVmVydGV4QXJyYXkodmFvKTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gVGhlIHByZXZpb3VzIGRyYXcgbWF5IGhhdmUgbGVmdCBpdHMgVkFPIGJvdW5kLiBVbmJpbmQgaXQgc28gdGhhdCB0aGUgYXR0cmlidXRlIHNldHVwIGJlbG93XG4gICAgICAvLyBnb2VzIHRvIHRoZSBkZWZhdWx0IHZlcnRleCBhcnJheSBpbnN0ZWFkIG9mIG92ZXJ3cml0aW5nIHRoYXQgVkFPLlxuICAgICAgZ2x3LmJpbmRWZXJ0ZXhBcnJheShudWxsKTtcbiAgICAgIGNvbnN0IHZlcnRleEhhbmRsZXMgPSBwcmltaXRpdmUudmVydGV4SGFuZGxlcyE7XG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFZlcnRleERhdGFUb1BpcGVsaW5lKHZlcnRleEhhbmRsZXMsIHByaW1pdGl2ZSwgbWVzaC5fdmFyaWF0aW9uVkJPVWlkKTtcbiAgICAgIGNvbnN0IGlibyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZSh2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZSEpIGFzIFdlYkdMQnVmZmVyO1xuICAgICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgaWJvKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGV0YWNoZXMgdmVydGV4IGRhdGEgYWZ0ZXIgcmVuZGVyaW5nIHRvIGtlZXAgVkFPIHN0YXRlIGlzb2xhdGVkIGZyb20gZXh0ZXJuYWwgcmVuZGVyZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x3IC0gVGhlIFdlYkdMIGNvbnRleHQgd3JhcHBlciBmb3IgV2ViR0wgb3BlcmF0aW9uc1xuICAgKi9cbiAgZGV0dGFjaFZlcnRleERhdGEoZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyKTogdm9pZCB7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgIGdsdy5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgbnVsbCk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHTFN0cmF0ZWd5V2ViR0wyLlxuICAgKiBDcmVhdGVzIHRoZSBpbnN0YW5jZSBpZiBpdCBkb2Vzbid0IGV4aXN0IGFuZCBpbml0aWFsaXplcyB0aGUgV2ViWFIgc3lzdGVtIHJlZmVyZW5jZS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHTFN0cmF0ZWd5V2ViR0wyXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGVuc3VyZXMgb25seSBvbmUgaW5zdGFuY2Ugb2YgdGhlIHN0cmF0ZWd5IGV4aXN0cyB0aHJvdWdob3V0IHRoZSBhcHBsaWNhdGlvblxuICAgKiBhbmQgcHJvcGVybHkgaW5pdGlhbGl6ZXMgdGhlIFdlYlhSIHN5c3RlbSBmb3IgVlIvQVIgcmVuZGVyaW5nIGNhcGFiaWxpdGllcy5cbiAgICovXG4gIHN0YXRpYyBpbml0KGVuZ2luZTogRW5naW5lKSB7XG4gICAgcmV0dXJuIG5ldyBXZWJHTFN0cmF0ZWd5V2ViR0wyKGVuZ2luZSk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY3VycmVudCBjb21wb25lbnQgU0lEcyBmb3IgZWFjaCBkaXNwbGF5IGluZGV4IGluIFZSL25vbi1WUiByZW5kZXJpbmcuXG4gICAqIFRoaXMgbWV0aG9kIGNvbmZpZ3VyZXMgY2FtZXJhIGNvbXBvbmVudCBTSURzIGJhc2VkIG9uIHRoZSByZW5kZXJpbmcgbW9kZVxuICAgKiBhbmQgZGlzcGxheSBjb25maWd1cmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSBjdXJyZW50IHJlbmRlciBwYXNzIGJlaW5nIHByb2Nlc3NlZFxuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBkaXNwbGF5IGluZGV4ICgwIG9yIDEgZm9yIHN0ZXJlbyByZW5kZXJpbmcpXG4gICAqIEBwYXJhbSBpc1ZSTWFpblBhc3MgLSBXaGV0aGVyIHRoaXMgaXMgYSBWUiBtYWluIHJlbmRlcmluZyBwYXNzXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIEZvciBWUiByZW5kZXJpbmc6XG4gICAqIC0gVXNlcyBXZWJYUiBzeXN0ZW0gdG8gZ2V0IGFwcHJvcHJpYXRlIGNhbWVyYSBjb21wb25lbnQgU0lEXG4gICAqIC0gSGFuZGxlcyBib3RoIG11bHRpdmlldyBhbmQgc2VwYXJhdGUgZXllIHJlbmRlcmluZ1xuICAgKiBGb3Igbm9uLVZSIHJlbmRlcmluZzpcbiAgICogLSBVc2VzIHRoZSByZW5kZXIgcGFzcyBjYW1lcmEgb3IgZmFsbHMgYmFjayB0byBjdXJyZW50IGNhbWVyYVxuICAgKiAtIFNldHMgY2FtZXJhIGNvbXBvbmVudCBTSUQgdG8gLTEgaWYgbm8gY2FtZXJhIGlzIGF2YWlsYWJsZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaERpc3BsYXlJZHgocmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogMCB8IDEsIGlzVlJNYWluUGFzczogYm9vbGVhbikge1xuICAgIGlmIChpc1ZSTWFpblBhc3MpIHtcbiAgICAgIGxldCBjYW1lcmFDb21wb25lbnRTaWQgPSAtMTtcbiAgICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgICBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlKSB7XG4gICAgICAgIGlmICh3ZWJ4clN5c3RlbS5pc011bHRpVmlldygpKSB7XG4gICAgICAgICAgY2FtZXJhQ29tcG9uZW50U2lkID0gd2VieHJTeXN0ZW0uX2dldENhbWVyYUNvbXBvbmVudFNJREF0KDApO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGNhbWVyYUNvbXBvbmVudFNpZCA9IHdlYnhyU3lzdGVtLl9nZXRDYW1lcmFDb21wb25lbnRTSURBdChkaXNwbGF5SWR4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF0gPSBjYW1lcmFDb21wb25lbnRTaWQ7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIE5vbi1WUiBSZW5kZXJpbmdcbiAgICAgIGxldCBjYW1lcmFDb21wb25lbnQgPSByZW5kZXJQYXNzLmNhbWVyYUNvbXBvbmVudDtcbiAgICAgIGlmIChjYW1lcmFDb21wb25lbnQgPT0gbnVsbCkge1xuICAgICAgICAvLyBpZiB0aGUgcmVuZGVyUGFzcyBoYXMgbm8gY2FtZXJhQ29tcG9uZW50LCB0cnkgdG8gZ2V0IHRoZSBjdXJyZW50IGNhbWVyYUNvbXBvbmVudFxuICAgICAgICBjYW1lcmFDb21wb25lbnQgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFxuICAgICAgICAgIENhbWVyYUNvbXBvbmVudCxcbiAgICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICAgICApIGFzIENhbWVyYUNvbXBvbmVudDtcbiAgICAgIH1cbiAgICAgIGlmIChjYW1lcmFDb21wb25lbnQpIHtcbiAgICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF0gPSBjYW1lcmFDb21wb25lbnQuY29tcG9uZW50U0lEO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF0gPSAtMTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY3VycmVudCBjb21wb25lbnQgU0lEcyBmb3IgZWFjaCBwcmltaXRpdmUgYmVpbmcgcmVuZGVyZWQuXG4gICAqIFRoaXMgbWV0aG9kIHVwZGF0ZXMgdGhlIGdsb2JhbCBjb21wb25lbnQgU0lEIGFycmF5IHdpdGggbWF0ZXJpYWwtc3BlY2lmaWMgaW5mb3JtYXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgYmVpbmcgdXNlZCBmb3IgcmVuZGVyaW5nXG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtIC0gVGhlIGFjdGl2ZSBzaGFkZXIgcHJvZ3JhbVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBlbnN1cmVzIHRoZSBzaGFkZXIgaGFzIGFjY2VzcyB0byB0aGUgY29ycmVjdCBtYXRlcmlhbCBTSURcbiAgICogYW5kIGluaXRpYWxpemVzIHRoZSBjb21wb25lbnQgU0lEIGFycmF5IGlmIGl0IGhhc24ndCBiZWVuIHNldCB1cCB5ZXQuXG4gICAqIFRoZSBtYXRlcmlhbCBTSUQgaXMgc3RvcmVkIGF0IGluZGV4IDAgb2YgdGhlIGNvbXBvbmVudCBTSUQgYXJyYXkuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0Q3VycmVudENvbXBvbmVudFNJRHNGb3JFYWNoUHJpbWl0aXZlKFxuICAgIF9nbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0LFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBfc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtXG4gICkge1xuICAgIGlmICh0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzID0gdGhpcy5fX2VuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRWYWx1ZSgnY3VycmVudENvbXBvbmVudFNJRHMnLCAwKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMhLl92WzBdID0gbWF0ZXJpYWwubWF0ZXJpYWxTSUQ7XG4gIH1cblxuICAvKipcbiAgICogUGFja3MgdGhlIHZpc2libGUgaW5zdGFuY2VzIG9mIGV2ZXJ5IG1lc2ggZHJhd24gaW4gdGhpcyBwYXNzIGludG8gdGhlIGVuZ2luZS13aWRlXG4gICAqIHJlbWFwIHRhYmxlIGFuZCB1cGxvYWRzIHRoZSBpbnN0YW5jZSBTSUQgLyByZW1hcCB0ZXh0dXJlcyBvbmNlIGJlZm9yZSBkcmF3aW5nLlxuICAgKiBUaGlzIG11c3QgaGFwcGVuIGJlZm9yZSBhbnkgZHJhdyBzbyB0aGF0IGEgbXVsdGktZHJhdyBiYXRjaCBzcGFubmluZyBzZXZlcmFsIG1lc2hlc1xuICAgKiBzZWVzIHRoZSByZW1hcCBlbnRyaWVzIG9mIGFsbCBpdHMgbWVzaGVzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwbG9hZEluc3RhbmNlVGFibGVzKFxuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgcHJpbWl0aXZlczogUHJpbWl0aXZlW10gfCBudWxsXG4gICk6IHZvaWQge1xuICAgIGlmICghdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBnbHcgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICBpZiAoZ2x3ID09IG51bGwgfHwgZ2x3LndlYmdsMkV4dE1EID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdGFibGUgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuICAgIGlmICghdGFibGUuaXNTdXBwb3J0ZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBjdWxsaW5nU3RhdGUgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2dldEluc3RhbmNlQ3VsbGluZ1N0YXRlKHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGFueUN1bGxlZCA9IGN1bGxpbmdTdGF0ZSAhPSBudWxsICYmIGN1bGxpbmdTdGF0ZS5jdWxsZWRFbnRpdHlDb3VudCA+IDA7XG4gICAgLy8gRXZlcnkgbWVzaCBzaG93cyBhbGwgb2YgaXRzIGluc3RhbmNlczogdGhlIHJlbWFwIHRhYmxlIGlzIHRoZSBpZGVudGl0eSwgc28gdGhlXG4gICAgLy8gdmVydGV4IHNoYWRlciBjYW4gaW5kZXggdGhlIFNJRCB0ZXhlbCBkaXJlY3RseSBhbmQgc2tpcCBhIGRlcGVuZGVudCBmZXRjaC5cbiAgICB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5ID0gYW55Q3VsbGVkID8gMCA6IDE7XG4gICAgaWYgKCFhbnlDdWxsZWQpIHtcbiAgICAgIC8vIFJlbWFwIGVudHJpZXMgYXJlIHVudXNlZCBhbmQgZXZlcnkgZHJhd24gbWVzaCdzIFNJRCByZWNvcmRzIGFyZSBhbHJlYWR5IHdyaXR0ZW4sXG4gICAgICAvLyBzbyBub3RoaW5nIGhhcyB0byBiZSBwYWNrZWQgZm9yIHRoaXMgcGFzcy5cbiAgICAgIHRoaXMuX191cGxvYWRJbnN0YW5jZVNpZERhdGFUZXh0dXJlKHRhYmxlKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBjdWxsZWRFbnRpdHlTdGFtcCA9IGN1bGxpbmdTdGF0ZSEuY3VsbGVkRW50aXR5U3RhbXA7XG4gICAgY29uc3QgY3VsbFRpY2sgPSBjdWxsaW5nU3RhdGUhLmN1bGxUaWNrO1xuICAgIGNvbnN0IGN1bGxpbmdJZCA9IGN1bGxpbmdTdGF0ZSEuY3VsbGluZ0lkO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlVWlkcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpXTtcbiAgICAgIGlmIChwcmltaXRpdmVVaWQgPT09IC0xKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlcyAhPSBudWxsID8gcHJpbWl0aXZlc1tpXSA6IFByaW1pdGl2ZS5nZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkKTtcbiAgICAgIGlmIChwcmltaXRpdmUgPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1lc2ggPSBwcmltaXRpdmUubWVzaCBhcyBNZXNoO1xuICAgICAgaWYgKG1lc2ggPT0gbnVsbCB8fCBtZXNoLl9yZW1hcFByZXBhc3NJZCA9PT0gY3VsbGluZ0lkKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgbWVzaC5fcmVtYXBQcmVwYXNzSWQgPSBjdWxsaW5nSWQ7XG4gICAgICBtZXNoLl9wYWNrVmlzaWJsZUluc3RhbmNlc1RvVmFyaWF0aW9uVkJPKGN1bGxlZEVudGl0eVN0YW1wLCBjdWxsVGljayk7XG4gICAgfVxuICAgIHRoaXMuX191cGxvYWRJbnN0YW5jZVNpZERhdGFUZXh0dXJlKHRhYmxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGxvYWRzIHRoZSBkaXJ0eSBpbnN0YW5jZSBTSUQgLyByZW1hcCByb3dzIGludG8gdGhlIGVuZ2luZSBkYXRhIHRleHR1cmUuXG4gICAqIFRoZSB0d28gdGFibGVzIGFyZSBzdG9yZWQgaW4gcmVzZXJ2ZWQgcm93cyBhZnRlciB0aGUgY29tcG9uZW50IGRhdGEsIHNvIHRoZVxuICAgKiBzaGFkZXIgY2FuIHJlYWQgdGhlbSBmcm9tIHRleHR1cmUgdW5pdCAwIGFuZCBubyBleHRyYSB0ZXh0dXJlIHVuaXQgaXMgY29uc3VtZWQuXG4gICAqL1xuICBwcml2YXRlIF9fdXBsb2FkSW5zdGFuY2VTaWREYXRhVGV4dHVyZSh0YWJsZTogSW5zdGFuY2VTaWRUYWJsZSk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9fZGF0YVRleHR1cmVVaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkIHx8IHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoIDw9IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdXNlZEVuZCA9IHRhYmxlLnVzZWRFbmQ7XG4gICAgaWYgKHVzZWRFbmQgPD0gMCkge1xuICAgICAgdGFibGUuY2xlYXJTaWREaXJ0eSgpO1xuICAgICAgdGFibGUuY2xlYXJSZW1hcERpcnR5KCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRhYmxlLnNpZERpcnR5KSB7XG4gICAgICB0aGlzLl9fdXBsb2FkSW5zdGFuY2VSZWdpb24odGhpcy5fX2luc3RhbmNlU2lkQmFzZVJvdywgdXNlZEVuZCwgKGRzdCwgdGV4ZWxPZmZzZXQsIGNvdW50KSA9PlxuICAgICAgICB0YWJsZS53cml0ZVNpZFRleGVscyhkc3QsIHRleGVsT2Zmc2V0LCBjb3VudClcbiAgICAgICk7XG4gICAgICB0YWJsZS5jbGVhclNpZERpcnR5KCk7XG4gICAgfVxuICAgIC8vIFdoZW4gbm8gaW5zdGFuY2UgaXMgY3VsbGVkIHRoZSBzaGFkZXIgc2tpcHMgdGhlIHJlbWFwIGxvb2t1cCwgc28gYSBzdGFsZSByZW1hcFxuICAgIC8vIHJlZ2lvbiBpcyBoYXJtbGVzcyBhbmQgdGhlIHVwbG9hZCBjYW4gYmUgZGVmZXJyZWQgdW50aWwgYSBjdWxsZWQgcGFzcyBuZWVkcyBpdC5cbiAgICBpZiAodGFibGUucmVtYXBEaXJ0eSAmJiB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5ID09PSAwKSB7XG4gICAgICB0aGlzLl9fdXBsb2FkSW5zdGFuY2VSZWdpb24odGhpcy5fX2luc3RhbmNlUmVtYXBCYXNlUm93LCBNYXRoLmNlaWwodXNlZEVuZCAvIDQpLCAoZHN0LCB0ZXhlbE9mZnNldCwgY291bnQpID0+XG4gICAgICAgIHRhYmxlLndyaXRlUmVtYXBUZXhlbHMoZHN0LCB0ZXhlbE9mZnNldCwgY291bnQpXG4gICAgICApO1xuICAgICAgdGFibGUuY2xlYXJSZW1hcERpcnR5KCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgYHRleGVsQ291bnRgIHRleGVscyBzdGFydGluZyBhdCBgYmFzZVJvd2AgdG8gdGhlIGRhdGEgdGV4dHVyZS4gUm93cyBhcmVcbiAgICogYHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoYCB0ZXhlbHMgd2lkZSwgc28gdGhlIGxhc3Qgcm93IGlzIHVwbG9hZGVkIHBhcnRpYWxseS5cbiAgICovXG4gIHByaXZhdGUgX191cGxvYWRJbnN0YW5jZVJlZ2lvbihcbiAgICBiYXNlUm93OiBudW1iZXIsXG4gICAgdGV4ZWxDb3VudDogbnVtYmVyLFxuICAgIGZpbGw6IChkc3Q6IEZsb2F0MzJBcnJheSwgdGV4ZWxPZmZzZXQ6IG51bWJlciwgY291bnQ6IG51bWJlcikgPT4gdm9pZFxuICApOiB2b2lkIHtcbiAgICBjb25zdCB3aWR0aCA9IHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoO1xuICAgIGxldCByZW1haW5pbmcgPSB0ZXhlbENvdW50O1xuICAgIGxldCB0ZXhlbE9mZnNldCA9IDA7XG4gICAgbGV0IHJvdyA9IGJhc2VSb3c7XG4gICAgd2hpbGUgKHJlbWFpbmluZyA+IDApIHtcbiAgICAgIGNvbnN0IGNvdW50ID0gTWF0aC5taW4ocmVtYWluaW5nLCB3aWR0aCk7XG4gICAgICBjb25zdCBkYXRhID0gbmV3IEZsb2F0MzJBcnJheShjb3VudCAqIDQpO1xuICAgICAgZmlsbChkYXRhLCB0ZXhlbE9mZnNldCwgY291bnQpO1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS51cGRhdGVUZXh0dXJlKHRoaXMuX19kYXRhVGV4dHVyZVVpZCwgZGF0YSwge1xuICAgICAgICBsZXZlbDogMCxcbiAgICAgICAgb2Zmc2V0WDogMCxcbiAgICAgICAgb2Zmc2V0WTogcm93LFxuICAgICAgICB3aWR0aDogY291bnQsXG4gICAgICAgIGhlaWdodDogMSxcbiAgICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgICB0eXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgfSk7XG4gICAgICByZW1haW5pbmcgLT0gY291bnQ7XG4gICAgICB0ZXhlbE9mZnNldCArPSBjb3VudDtcbiAgICAgIHJvdysrO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBNYWluIHJlbmRlcmluZyBtZXRob2QgdGhhdCBwcm9jZXNzZXMgYWxsIHByaW1pdGl2ZXMgaW4gYSByZW5kZXIgcGFzcy5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyBkaWZmZXJlbnQgcHJpbWl0aXZlIHR5cGVzIChvcGFxdWUsIHRyYW5zbHVjZW50LCBibGVuZClcbiAgICogYW5kIG1hbmFnZXMgVlIvbm9uLVZSIHJlbmRlcmluZyBtb2Rlcy5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZVVpZHMgLSBBcnJheSBvZiBwcmltaXRpdmUgVUlEcyB0byByZW5kZXJcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29uZmlndXJhdGlvblxuICAgKiBAcGFyYW0gcmVuZGVyUGFzc1RpY2tDb3VudCAtIEN1cnJlbnQgdGljayBjb3VudCBmb3IgdGhlIHJlbmRlciBwYXNzXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGluZGV4IG9mIHRoZSBkaXNwbGF5IHRvIHJlbmRlciB0b1xuICAgKiBAcmV0dXJucyB0cnVlIGlmIGFueSBwcmltaXRpdmVzIHdlcmUgc3VjY2Vzc2Z1bGx5IHJlbmRlcmVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcHJvY2Vzc2VzIHByaW1pdGl2ZXMgaW4gdGhlIGZvbGxvd2luZyBvcmRlcjpcbiAgICogMS4gT3BhcXVlIHByaW1pdGl2ZXMgKGJhY2stdG8tZnJvbnQgZm9yIGRlcHRoIG9wdGltaXphdGlvbilcbiAgICogMi4gVHJhbnNsdWNlbnQgcHJpbWl0aXZlcyAoZnJvbnQtdG8tYmFjayBmb3IgcHJvcGVyIGJsZW5kaW5nKVxuICAgKiAzLiBCbGVuZCBwcmltaXRpdmVzIHdpdGggWi13cml0ZSBlbmFibGVkXG4gICAqIDQuIEJsZW5kIHByaW1pdGl2ZXMgd2l0aG91dCBaLXdyaXRlXG4gICAqXG4gICAqIFRoZSBtZXRob2QgYWxzbyBoYW5kbGVzIGJ1ZmZlci1sZXNzIHJlbmRlcmluZyBtb2RlIGZvciBzcGVjaWFsIGNhc2VzXG4gICAqIGFuZCBtYW5hZ2VzIGRlcHRoIG1hc2sgc2V0dGluZ3MgZm9yIGRpZmZlcmVudCBwcmltaXRpdmUgdHlwZXMuXG4gICAqL1xuICBjb21tb25fJHJlbmRlcihcbiAgICBwcmltaXRpdmVVaWRzOiBQcmltaXRpdmVVSURbXSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IENvdW50LFxuICAgIF9kaXNwbGF5SWR4OiBJbmRleFxuICApIHtcbiAgICBpZiAodHlwZW9mIHNwZWN0b3IgIT09ICd1bmRlZmluZWQnKSB7XG4gICAgICBzcGVjdG9yLnNldE1hcmtlcignfCAgfCAgV2ViR0wyOmNvbW1vbl8kcmVuZGVyIycpO1xuICAgIH1cbiAgICBjb25zdCBnbHcgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyITtcbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGNvbnN0IGlzVlJNYWluUGFzcyA9IFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QuaXNWck1haW5QYXNzKHRoaXMuX19lbmdpbmUsIHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGRpc3BsYXlDb3VudCA9IFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QuZ2V0RGlzcGxheUNvdW50KGlzVlJNYWluUGFzcywgdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQpO1xuICAgIC8vIFRoZSBzb3J0IHB1Ymxpc2hlcyB0aGUgcHJpbWl0aXZlcyBpbiB0aGUgc2FtZSBvcmRlciBhcyB0aGVpciB1aWRzLCBzbyB0aGUgaG90IGxvb3BzIGNhblxuICAgIC8vIHNraXAgYSByZXBvc2l0b3J5IGxvb2t1cCBwZXIgcHJpbWl0aXZlLiBUaGUgY2hlY2sga2VlcHMgdGhpcyB2YWxpZCBmb3IgY2FsbGVycyB0aGF0IHBhc3NcbiAgICAvLyBhbm90aGVyIGFycmF5IChlLmcuIGEgY2xvbmVkIHJlbmRlciBwYXNzKS5cbiAgICBjb25zdCBwcmltaXRpdmVzID0gcmVuZGVyUGFzcy5fbGFzdFByaW1pdGl2ZVVpZHMgPT09IHByaW1pdGl2ZVVpZHMgPyByZW5kZXJQYXNzLl9sYXN0UHJpbWl0aXZlcyA6IG51bGw7XG5cbiAgICBpZiAocmVuZGVyUGFzcy5pc0J1ZmZlckxlc3NSZW5kZXJpbmdNb2RlKCkpIHtcbiAgICAgIHRoaXMuX19yZW5kZXJXaXRob3V0QnVmZmVycyhnbCwgcmVuZGVyUGFzcywgaXNWUk1haW5QYXNzKTtcbiAgICAgIGdsLmRlcHRoTWFzayh0cnVlKTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cblxuICAgIHRoaXMuX191cGxvYWRJbnN0YW5jZVRhYmxlcyhwcmltaXRpdmVVaWRzLCByZW5kZXJQYXNzLCBwcmltaXRpdmVzKTtcblxuICAgIGxldCByZW5kZXJlZFNvbWV0aGluZyA9IGZhbHNlO1xuXG4gICAgLy8gRm9yIG9wYXF1ZSBwcmltaXRpdmVzXG4gICAgaWYgKHJlbmRlclBhc3MuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcykge1xuICAgICAgaWYgKCFyZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrKSB7XG4gICAgICAgIGdsLmRlcHRoTWFzayhmYWxzZSk7XG4gICAgICB9XG4gICAgICAvLyBEcmF3aW5nIGZyb20gdGhlIG5lYXJlc3Qgb2JqZWN0XG4gICAgICByZW5kZXJlZFNvbWV0aGluZyA9XG4gICAgICAgIHRoaXMuX19yZW5kZXJCdWNrZXQoXG4gICAgICAgICAgcHJpbWl0aXZlVWlkcyxcbiAgICAgICAgICBwcmltaXRpdmVzLFxuICAgICAgICAgIHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleCxcbiAgICAgICAgICAwLFxuICAgICAgICAgIC0xLFxuICAgICAgICAgIGdsdyxcbiAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICBkaXNwbGF5Q291bnRcbiAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICB9XG5cbiAgICBpZiAocmVuZGVyUGFzcy5fdG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIERyYXcgVHJhbnNsdWNlbnQgcHJpbWl0aXZlc1xuICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICB0aGlzLl9fcmVuZGVyQnVja2V0KFxuICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXggKyAxLFxuICAgICAgICAgIHJlbmRlclBhc3MuX2xhc3RUcmFuc2x1Y2VudEluZGV4LFxuICAgICAgICAgIDEsXG4gICAgICAgICAgZ2x3LFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIERyYXcgQmxlbmQgcHJpbWl0aXZlcyB3aXRoIFpXcml0ZVxuICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICB0aGlzLl9fcmVuZGVyQnVja2V0KFxuICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCArIDEsXG4gICAgICAgICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4LFxuICAgICAgICAgIDEsXG4gICAgICAgICAgZ2x3LFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIGRpc2FibGUgZGVwdGggd3JpdGUgZm9yIGJsZW5kIHByaW1pdGl2ZXNcbiAgICAgIGdsLmRlcHRoTWFzayhmYWxzZSk7XG5cbiAgICAgIC8vIERyYXcgQmxlbmQgcHJpbWl0aXZlcyB3aXRob3V0IFpXcml0ZVxuICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICB0aGlzLl9fcmVuZGVyQnVja2V0KFxuICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggKyAxLFxuICAgICAgICAgIHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCxcbiAgICAgICAgICAxLFxuICAgICAgICAgIGdsdyxcbiAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICBkaXNwbGF5Q291bnRcbiAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICB9XG5cbiAgICBnbC5kZXB0aE1hc2sodHJ1ZSk7XG5cbiAgICAvLyBEcmF3cyBsZWF2ZSB0aGVpciBWQU8gYm91bmQgKHNlZSBfX3JlbmRlcklubmVyKSwgc28gZGV0YWNoIG9uY2UgcGVyIHBhc3MgdG8ga2VlcCB0aGUgVkFPIHN0YXRlXG4gICAgLy8gaXNvbGF0ZWQgZnJvbSBleHRlcm5hbCByZW5kZXJlcnMgKGUuZy4gRWZmZWtzZWVyKSBhbmQgZnJvbSBvdGhlciBwYXNzZXMuXG4gICAgdGhpcy5kZXR0YWNoVmVydGV4RGF0YShnbHcpO1xuXG4gICAgdGhpcy5fX2xhc3RSZW5kZXJQYXNzVGlja0NvdW50ID0gcmVuZGVyUGFzc1RpY2tDb3VudDtcblxuICAgIC8vIHRoaXMuX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeS51bmJpbmRUZXh0dXJlU2FtcGxlcnMoKTtcblxuICAgIHJldHVybiByZW5kZXJlZFNvbWV0aGluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW5kZXJzIHByaW1pdGl2ZXMgd2l0aG91dCB1c2luZyB2ZXJ0ZXgvaW5kZXggYnVmZmVycy5cbiAgICogVGhpcyBzcGVjaWFsaXplZCByZW5kZXJpbmcgbW9kZSBpcyB1c2VkIGZvciBjZXJ0YWluIHR5cGVzIG9mIHByb2NlZHVyYWxcbiAgICogb3Igc2hhZGVyLWdlbmVyYXRlZCBnZW9tZXRyeS5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMIDIuMCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb25maWd1cmF0aW9uXG4gICAqIEBwYXJhbSBpc1ZSTWFpblBhc3MgLSBXaGV0aGVyIHRoaXMgaXMgYSBWUiBtYWluIHJlbmRlcmluZyBwYXNzXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgYnVmZmVyLWxlc3MgcmVuZGVyaW5nIGJ5OlxuICAgKiAtIFNldHRpbmcgdXAgdGhlIHNoYWRlciBwcm9ncmFtIGFuZCBkYXRhIHRleHR1cmUgYmluZGluZ1xuICAgKiAtIENvbmZpZ3VyaW5nIGNvbXBvbmVudCBTSURzIGFuZCBWUiBzdGF0ZVxuICAgKiAtIFNldHRpbmcgbWF0ZXJpYWwgcGFyYW1ldGVycyBkaXJlY3RseVxuICAgKiAtIFVzaW5nIGRyYXdBcnJheXMgd2l0aCB0aGUgc3BlY2lmaWVkIHByaW1pdGl2ZSBtb2RlIGFuZCB2ZXJ0ZXggY291bnRcbiAgICovXG4gIHByaXZhdGUgX19yZW5kZXJXaXRob3V0QnVmZmVycyhnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgaXNWUk1haW5QYXNzOiBib29sZWFuKSB7XG4gICAgLy8gc2V0dXAgc2hhZGVyIHByb2dyYW1cbiAgICBjb25zdCBtYXRlcmlhbDogTWF0ZXJpYWwgPSByZW5kZXJQYXNzLm1hdGVyaWFsITtcbiAgICBjb25zdCBwcmltaXRpdmU6IFByaW1pdGl2ZSA9IHJlbmRlclBhc3MuX2R1bW15UHJpbWl0aXZlRm9yQnVmZmVyTGVzc1JlbmRlcmluZztcbiAgICBzZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSwgdGhpcyk7XG5cbiAgICBjb25zdCBzaGFkZXJQcm9ncmFtVWlkID0gbWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpO1xuICAgIGNvbnN0IHNoYWRlclByb2dyYW0gPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2Uoc2hhZGVyUHJvZ3JhbVVpZCkhIGFzIFdlYkdMUHJvZ3JhbTtcbiAgICBnbC51c2VQcm9ncmFtKHNoYWRlclByb2dyYW0pO1xuICAgIHRoaXMuX19sYXN0U2hhZGVyID0gc2hhZGVyUHJvZ3JhbVVpZDtcblxuICAgIC8vIEJpbmQgRGF0YVRleHR1cmVcbiAgICB0aGlzLmJpbmREYXRhVGV4dHVyZShnbCwgc2hhZGVyUHJvZ3JhbSk7XG5cbiAgICB0aGlzLl9fc2V0Q3VycmVudENvbXBvbmVudFNJRHNGb3JFYWNoUHJpbWl0aXZlKGdsLCBtYXRlcmlhbCwgc2hhZGVyUHJvZ3JhbSk7XG5cbiAgICAvLyBUaGUgcmVndWxhciBkcmF3cyBsb29wIG92ZXIgdGhlIGV5ZXMgb2YgYSBzdGVyZW8gVlIgcGFzcyB0aGVtc2VsdmVzICh0aGUgZW5naW5lIGRvZXMgbm90XG4gICAgLy8gc3BsaXQgdGhlIHBhc3MgZm9yIFdlYkdMKS4gVGhlIGJ1ZmZlci1sZXNzIHBhc3MgaGFzIHRvIGRvIHRoZSBzYW1lOiBkcmF3aW5nIG9uY2Ugd2l0aCB0aGVcbiAgICAvLyBjYW1lcmEgb2YgZGlzcGxheSAwIGdhdmUgdGhlIHJpZ2h0IGV5ZSB0aGUgbGVmdCBleWUncyBiYWNrZ3JvdW5kIChvciBub25lIGF0IGFsbCkuXG4gICAgY29uc3QgZGlzcGxheUNvdW50ID0gV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5nZXREaXNwbGF5Q291bnQoaXNWUk1haW5QYXNzLCB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZCk7XG5cbiAgICBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLnNldFdlYkdMUGFyYW1ldGVycyh0aGlzLl9fZW5naW5lLCBtYXRlcmlhbCwgZ2wpO1xuXG4gICAgbWF0ZXJpYWwuX3NldFBhcmFtZXRlcnNUb0dwdVdlYkdMV2l0aE91dEludGVybmFsU2V0dGluZyh7XG4gICAgICBzaGFkZXJQcm9ncmFtLFxuICAgICAgZmlyc3RUaW1lOiB0cnVlLFxuICAgIH0pO1xuXG4gICAgaWYgKHJlbmRlclBhc3MuZGVwdGhXcml0ZU1hc2spIHtcbiAgICAgIGdsLmRlcHRoTWFzayh0cnVlKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZ2wuZGVwdGhNYXNrKGZhbHNlKTtcbiAgICB9XG5cbiAgICAvLyBBIGJ1ZmZlci1sZXNzIGRyYXcgYmluZHMgbm8gdmVydGV4IGJ1ZmZlciwgc28gdGhlIHNoYWRlciByZWFkcyB0aGUgZ2VuZXJpYyB2YWx1ZSBvZiB0aGVcbiAgICAvLyBtYXRlcmlhbFNJRCBhdHRyaWJ1dGUuIEZ1bGwtc2NyZWVuIHNoYWRlcnMgKGJsdXIsIGx1bWluYW5jZSBkZXRlY3Rpb24sIHRvbmUgbWFwcGluZywgLi4uKVxuICAgIC8vIGxvb2sgdXAgdGhlaXIgcGFyYW1ldGVycyBpbiB0aGUgZGF0YSB0ZXh0dXJlIGJ5IG1hdGVyaWFsU0lELCBzbyBpdCBtdXN0IGJlIHNldCBmb3IgdGhpc1xuICAgIC8vIGRyYXc7IG90aGVyd2lzZSB0aGV5IHJlYWQgYW5vdGhlciBtYXRlcmlhbCdzIHJvdyAob3IgYW4gdW5kZWZpbmVkIHZhbHVlKS4gVGhlIGluc3RhbmNlIFNJRFxuICAgIC8vIGxvb2t1cCBpcyB1bnVzZWQgYnkgdGhlc2Ugc2hhZGVycywgYnV0IHByZXJlcXVpc2l0ZXMgc3RpbGwgZGVjbGFyZXMgaXRzIHVuaWZvcm1zLCBzbyBrZWVwXG4gICAgLy8gdGhlbSBkZWZpbmVkIGFzIHdlbGwuXG4gICAgY29uc3QgZ2x3ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICBpZiAoZ2x3ICE9IG51bGwgJiYgdGhpcy5fX3VzZU1hdGVyaWFsU2lkQXR0cmlidXRlKGdsdykpIHtcbiAgICAgIC8vIFRoZSBkZWZhdWx0IFZBTyBoYXMgbm8gZW5hYmxlZCBhdHRyaWJ1dGUgYXJyYXlzLCBzbyB0aGUgZ2VuZXJpYyB2YWx1ZXMgYXJlIHVzZWQuXG4gICAgICBnbC5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG4gICAgICBnbC52ZXJ0ZXhBdHRyaWJJNHVpKFZlcnRleEF0dHJpYnV0ZS5NYXRlcmlhbFNpZC5nZXRBdHRyaWJ1dGVTbG90KCksIG1hdGVyaWFsLm1hdGVyaWFsU0lELCAwLCAwLCAwKTtcbiAgICAgIGdsLnZlcnRleEF0dHJpYkk0dWkoVmVydGV4QXR0cmlidXRlLkluc3RhbmNlLmdldEF0dHJpYnV0ZVNsb3QoKSwgMCwgMCwgMCwgMCk7XG4gICAgICB0aGlzLl9fc2V0SW5zdGFuY2VSZW1hcElkZW50aXR5KGdsLCBzaGFkZXJQcm9ncmFtKTtcbiAgICAgIHRoaXMuX19zZXRJbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kaWNlcyhnbCwgc2hhZGVyUHJvZ3JhbSk7XG4gICAgfVxuXG4gICAgZm9yIChsZXQgZGlzcGxheUlkeCA9IDA7IGRpc3BsYXlJZHggPCBkaXNwbGF5Q291bnQ7IGRpc3BsYXlJZHgrKykge1xuICAgICAgaWYgKGlzVlJNYWluUGFzcykge1xuICAgICAgICBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLnNldFZSVmlld3BvcnQodGhpcy5fX2VuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFZpZXdwb3J0KHRoaXMuX19lbmdpbmUsIHJlbmRlclBhc3MuZ2V0Vmlld3BvcnQoKSk7XG4gICAgICB9XG4gICAgICB0aGlzLl9fc2V0Q3VycmVudENvbXBvbmVudFNJRHNGb3JFYWNoRGlzcGxheUlkeChyZW5kZXJQYXNzLCBkaXNwbGF5SWR4IGFzIDAgfCAxLCBpc1ZSTWFpblBhc3MpO1xuXG4gICAgICB0aGlzLl9fdXBsb2FkQ3VycmVudENvbXBvbmVudFNJRHMoZ2wsIHNoYWRlclByb2dyYW0pO1xuICAgICAgdGhpcy5fX3VwbG9hZExpZ2h0Q2x1c3RlclZpZXcoZ2wsIHNoYWRlclByb2dyYW0pO1xuXG4gICAgICBpZiAoKHNoYWRlclByb2dyYW0gYXMgYW55KS52clN0YXRlICE9IG51bGwgJiYgaXNWUk1haW5QYXNzKSB7XG4gICAgICAgIGNvbnN0IHZyU3RhdGUgPSB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCd2clN0YXRlJywgMCkgYXMgVmVjdG9yMjtcbiAgICAgICAgdnJTdGF0ZS5fdlswXSA9IDE7XG4gICAgICAgIHZyU3RhdGUuX3ZbMV0gPSBkaXNwbGF5Q291bnQgPiAxID8gZGlzcGxheUlkeCA6IDA7XG4gICAgICAgIChzaGFkZXJQcm9ncmFtIGFzIGFueSkuX2dsLnVuaWZvcm0yaXYoKHNoYWRlclByb2dyYW0gYXMgYW55KS52clN0YXRlLCB2clN0YXRlLl92KTtcbiAgICAgIH1cblxuICAgICAgZ2wuZHJhd0FycmF5cyhcbiAgICAgICAgcmVuZGVyUGFzcy5fcHJpbWl0aXZlTW9kZUZvckJ1ZmZlckxlc3NSZW5kZXJpbmcuaW5kZXgsXG4gICAgICAgIDAsXG4gICAgICAgIHJlbmRlclBhc3MuX2RyYXdWZXJ0ZXhOdW1iZXJGb3JCdWZmZXJMZXNzUmVuZGVyaW5nXG4gICAgICApO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBXaGV0aGVyIHRoZSBwZXItdmVydGV4IG1hdGVyaWFsU0lEIC8gaW5zdGFuY2VCYXNlIGF0dHJpYnV0ZSBwYXRoIGlzIGFjdGl2ZS4gKi9cbiAgcHJpdmF0ZSBfX3VzZU1hdGVyaWFsU2lkQXR0cmlidXRlKGdsdzogV2ViR0xDb250ZXh0V3JhcHBlcik6IGJvb2xlYW4ge1xuICAgIHJldHVybiAoXG4gICAgICB0aGlzLl9fZW5naW5lLmNvbmZpZy5pc011bHRpRHJhd0VuYWJsZWQgJiZcbiAgICAgIGdsdy53ZWJnbDJFeHRNRCAhPSBudWxsICYmXG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5Lmluc3RhbmNlU2lkVGFibGUuaXNTdXBwb3J0ZWRcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIHRoZSBWQU8gdmFyaWFudCBtYXRjaGluZyB0aGUgZWZmZWN0aXZlIG1hdGVyaWFsIGFuZCBzZXRzIHRoZSBnZW5lcmljXG4gICAqIG1hdGVyaWFsU0lEIHdoZW4gdGhlIHBlci12ZXJ0ZXggbWF0ZXJpYWxTSUQgYnVmZmVyIG11c3Qgbm90IGJlIHVzZWRcbiAgICogKG5vbi1ncm91cGVkIHByaW1pdGl2ZXMgYW5kIHJlbmRlci1wYXNzIG1hdGVyaWFsIG92ZXJyaWRlcykuXG4gICAqL1xuICBwcml2YXRlIF9fYmluZE11bHRpRHJhd1ZlcnRleERhdGFGb3JNYXRlcmlhbChcbiAgICBwcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyXG4gICk6IHZvaWQge1xuICAgIGNvbnN0IHNsb3QgPSBWZXJ0ZXhBdHRyaWJ1dGUuTWF0ZXJpYWxTaWQuZ2V0QXR0cmlidXRlU2xvdCgpO1xuICAgIGNvbnN0IGdyb3VwID0gcHJpbWl0aXZlLl9tdWx0aURyYXdHcm91cDtcbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBpZiAoZ3JvdXAgPT0gbnVsbCB8fCBncm91cC52ZXJ0ZXhIYW5kbGVzID09IG51bGwpIHtcbiAgICAgIC8vIExlZ2FjeSBWQU86IHRoZSBhdHRyaWJ1dGUgaXMgZGlzYWJsZWQgYW5kIHJlYWRzIHRoZSBnZW5lcmljIHZhbHVlLlxuICAgICAgZ2wudmVydGV4QXR0cmliSTR1aShzbG90LCBtYXRlcmlhbC5tYXRlcmlhbFNJRCwgMCwgMCwgMCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGlzUGVyVmVydGV4TWF0ZXJpYWwgPSBtYXRlcmlhbCA9PT0gcHJpbWl0aXZlLm1hdGVyaWFsO1xuICAgIGNvbnN0IHZhb0hhbmRsZSA9IGlzUGVyVmVydGV4TWF0ZXJpYWwgPyBncm91cC52ZXJ0ZXhIYW5kbGVzLnZhb0hhbmRsZSA6IGdyb3VwLmdlbmVyaWNNYXRlcmlhbFNpZFZhb0hhbmRsZTtcbiAgICBpZiAodmFvSGFuZGxlICE9IG51bGwpIHtcbiAgICAgIGNvbnN0IHZhbyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZSh2YW9IYW5kbGUpIGFzIFdlYkdMVmVydGV4QXJyYXlPYmplY3RPRVM7XG4gICAgICBpZiAodmFvICE9IG51bGwpIHtcbiAgICAgICAgZ2x3LmJpbmRWZXJ0ZXhBcnJheSh2YW8pO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoIWlzUGVyVmVydGV4TWF0ZXJpYWwpIHtcbiAgICAgIGdsLnZlcnRleEF0dHJpYkk0dWkoc2xvdCwgbWF0ZXJpYWwubWF0ZXJpYWxTSUQsIDAsIDAsIDApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZW5kZXJzIGEgYnVja2V0IHJhbmdlLCBiYXRjaGluZyBjb25zZWN1dGl2ZSBwcmltaXRpdmVzIHRoYXQgc2hhcmUgYSBtdWx0aS1kcmF3XG4gICAqIGdyb3VwLCBtYXRlcmlhbCBhbmQgc2hhZGVyIHByb2dyYW0gaW50byBvbmUgV0VCR0xfbXVsdGlfZHJhdyBjYWxsLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlbmRlckJ1Y2tldChcbiAgICBwcmltaXRpdmVVaWRzOiBQcmltaXRpdmVVSURbXSxcbiAgICBwcmltaXRpdmVzOiBQcmltaXRpdmVbXSB8IG51bGwsXG4gICAgc3RhcnQ6IG51bWJlcixcbiAgICBlbmQ6IG51bWJlcixcbiAgICBzdGVwOiAxIHwgLTEsXG4gICAgZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgaXNWUk1haW5QYXNzOiBib29sZWFuLFxuICAgIGRpc3BsYXlDb3VudDogbnVtYmVyXG4gICk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IHVzZU11bHRpRHJhdyA9XG4gICAgICAhaXNWUk1haW5QYXNzICYmXG4gICAgICBkaXNwbGF5Q291bnQgPT09IDEgJiZcbiAgICAgIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCAmJlxuICAgICAgZ2x3LndlYmdsMkV4dE1EICE9IG51bGwgJiZcbiAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaXNJbnN0YW5jZVNpZFRleHR1cmVDYXBhYmxlO1xuXG4gICAgbGV0IHJlbmRlcmVkU29tZXRoaW5nID0gZmFsc2U7XG4gICAgaWYgKCF1c2VNdWx0aURyYXcpIHtcbiAgICAgIGZvciAobGV0IGkgPSBzdGFydDsgc3RlcCA+IDAgPyBpIDw9IGVuZCA6IGkgPj0gZW5kOyBpICs9IHN0ZXApIHtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICAgIHRoaXMuX19yZW5kZXJJbm5lcihcbiAgICAgICAgICAgIHByaW1pdGl2ZVVpZHNbaV0sXG4gICAgICAgICAgICBnbHcsXG4gICAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgICAgZGlzcGxheUNvdW50LFxuICAgICAgICAgICAgdW5kZWZpbmVkLFxuICAgICAgICAgICAgcHJpbWl0aXZlcz8uW2ldXG4gICAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICAgIH1cbiAgICAgIHJldHVybiByZW5kZXJlZFNvbWV0aGluZztcbiAgICB9XG5cbiAgICBjb25zdCBnZXRSdW5LZXkgPSAoaW5kZXg6IG51bWJlcik6IG51bWJlciB8IG51bGwgPT4ge1xuICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpbmRleF07XG4gICAgICBpZiAocHJpbWl0aXZlVWlkID09PSAtMSkge1xuICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXMgIT0gbnVsbCA/IHByaW1pdGl2ZXNbaW5kZXhdIDogUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWQpO1xuICAgICAgaWYgKHByaW1pdGl2ZSA9PSBudWxsIHx8IHByaW1pdGl2ZS5fbXVsdGlEcmF3R3JvdXAgPT0gbnVsbCkge1xuICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1hdGVyaWFsID0gcmVuZGVyUGFzcy5nZXRBcHByb3ByaWF0ZU1hdGVyaWFsKHByaW1pdGl2ZSk7XG4gICAgICBpZiAoIW1hdGVyaWFsLl9tYXRlcmlhbENvbnRlbnQuaXNNdWx0aURyYXdDb21wYXRpYmxlKSB7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuICAgICAgcmV0dXJuIGdldE11bHRpRHJhd1N0YXRlS2V5SWQocHJpbWl0aXZlLCBtYXRlcmlhbCwgZ2V0UHJpbWl0aXZlTWVzaFJlbmRlcmVyRmluZ2VyUHJpbnRJZChwcmltaXRpdmUpKTtcbiAgICB9O1xuXG4gICAgY29uc3QgcGxhbiA9IHBsYW5NdWx0aURyYXdSdW5zSW50byhzdGFydCwgZW5kLCBzdGVwLCBnZXRSdW5LZXksIHRoaXMuX19ydW5QbGFuKTtcbiAgICBmb3IgKGxldCByID0gMDsgciA8IHBsYW4uY291bnQ7IHIrKykge1xuICAgICAgY29uc3QgcnVuU3RhcnQgPSBwbGFuLnN0YXJ0c1tyXTtcbiAgICAgIGNvbnN0IHJ1bkNvdW50ID0gcGxhbi5jb3VudHNbcl07XG4gICAgICBpZiAocGxhbi5rZXlzW3JdID09PSAtMSB8fCBydW5Db3VudCA8IDIpIHtcbiAgICAgICAgZm9yIChsZXQgayA9IDA7IGsgPCBydW5Db3VudDsgaysrKSB7XG4gICAgICAgICAgY29uc3QgaW5kZXggPSBydW5TdGFydCArIGsgKiBzdGVwO1xuICAgICAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgICAgIHRoaXMuX19yZW5kZXJJbm5lcihcbiAgICAgICAgICAgICAgcHJpbWl0aXZlVWlkc1tpbmRleF0sXG4gICAgICAgICAgICAgIGdsdyxcbiAgICAgICAgICAgICAgcmVuZGVyUGFzcyxcbiAgICAgICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgICAgICBkaXNwbGF5Q291bnQsXG4gICAgICAgICAgICAgIHVuZGVmaW5lZCxcbiAgICAgICAgICAgICAgcHJpbWl0aXZlcz8uW2luZGV4XVxuICAgICAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICAgIHRoaXMuX19yZW5kZXJNdWx0aURyYXdCYXRjaChcbiAgICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgICBwcmltaXRpdmVzLFxuICAgICAgICAgICAgcnVuU3RhcnQsXG4gICAgICAgICAgICBydW5Db3VudCxcbiAgICAgICAgICAgIHN0ZXAsXG4gICAgICAgICAgICBnbHcsXG4gICAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgICAgZGlzcGxheUNvdW50XG4gICAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHJlbmRlcmVkU29tZXRoaW5nO1xuICB9XG5cbiAgLyoqXG4gICAqIERyYXdzIGEgcnVuIG9mIGdyb3VwZWQgcHJpbWl0aXZlcyB3aXRoIG9uZSBtdWx0aS1kcmF3IGNhbGwuIFRoZSByZW5kZXIgc3RhdGVcbiAgICogKHNoYWRlciBwcm9ncmFtLCBtYXRlcmlhbCwgVkFPLCB0ZXh0dXJlcykgaXMgcHJlcGFyZWQgYnkgcmVuZGVyaW5nIHRoZSBmaXJzdFxuICAgKiBwcmltaXRpdmUgd2l0aCBhIGRlZmVycmVkIGRyYXcuXG4gICAqL1xuICBwcml2YXRlIF9fcmVuZGVyTXVsdGlEcmF3QmF0Y2goXG4gICAgcHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sXG4gICAgcHJpbWl0aXZlczogUHJpbWl0aXZlW10gfCBudWxsLFxuICAgIGZpcnN0SW5kZXg6IG51bWJlcixcbiAgICBydW5Db3VudDogbnVtYmVyLFxuICAgIHN0ZXA6IDEgfCAtMSxcbiAgICBnbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBkaXNwbGF5Q291bnQ6IG51bWJlclxuICApOiBib29sZWFuIHtcbiAgICBjb25zdCBmaXJzdFByaW1pdGl2ZSA9XG4gICAgICBwcmltaXRpdmVzICE9IG51bGwgPyBwcmltaXRpdmVzW2ZpcnN0SW5kZXhdIDogUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWRzW2ZpcnN0SW5kZXhdKTtcbiAgICBpZiAoZmlyc3RQcmltaXRpdmUgPT0gbnVsbCB8fCBmaXJzdFByaW1pdGl2ZS5fbXVsdGlEcmF3R3JvdXAgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBmaXJzdE1lc2ggPSBmaXJzdFByaW1pdGl2ZS5tZXNoIGFzIE1lc2g7XG5cbiAgICBjb25zdCBkZWZlcnJlZDogRGVmZXJyZWRNdWx0aURyYXcgPSB7XG4gICAgICBwcmltaXRpdmU6IGZpcnN0UHJpbWl0aXZlLFxuICAgICAgbWVzaDogZmlyc3RNZXNoLFxuICAgICAgaW5kZXhlZDogZmlyc3RQcmltaXRpdmUuaGFzSW5kaWNlcygpLFxuICAgICAgbW9kZTogZmlyc3RQcmltaXRpdmUucHJpbWl0aXZlTW9kZS5pbmRleCxcbiAgICAgIGluZGV4Qml0U2l6ZTogZmlyc3RQcmltaXRpdmUuZ2V0UmVuZGVySW5kZXhCaXRTaXplKCksXG4gICAgICBjb3VudDogMCxcbiAgICAgIG9mZnNldDogMCxcbiAgICAgIGluc3RhbmNlQ291bnQ6IDAsXG4gICAgfTtcblxuICAgIGNvbnN0IHJlbmRlcmVkRmlyc3QgPSB0aGlzLl9fcmVuZGVySW5uZXIoXG4gICAgICBwcmltaXRpdmVVaWRzW2ZpcnN0SW5kZXhdLFxuICAgICAgZ2x3LFxuICAgICAgcmVuZGVyUGFzcyxcbiAgICAgIGZhbHNlLFxuICAgICAgZGlzcGxheUNvdW50LFxuICAgICAgZGVmZXJyZWQsXG4gICAgICBmaXJzdFByaW1pdGl2ZVxuICAgICk7XG4gICAgaWYgKCFyZW5kZXJlZEZpcnN0KSB7XG4gICAgICAvLyBUaGUgZmlyc3QgcHJpbWl0aXZlIHdhcyBza2lwcGVkIChoaWRkZW4gb3Igbm8gdmlzaWJsZSBpbnN0YW5jZSkuIERyYXcgdGhlIHJlc3QgaW5kaXZpZHVhbGx5LlxuICAgICAgbGV0IHJlbmRlcmVkID0gZmFsc2U7XG4gICAgICBmb3IgKGxldCBrID0gMTsgayA8IHJ1bkNvdW50OyBrKyspIHtcbiAgICAgICAgY29uc3QgaW5kZXggPSBmaXJzdEluZGV4ICsgayAqIHN0ZXA7XG4gICAgICAgIHJlbmRlcmVkID1cbiAgICAgICAgICB0aGlzLl9fcmVuZGVySW5uZXIoXG4gICAgICAgICAgICBwcmltaXRpdmVVaWRzW2luZGV4XSxcbiAgICAgICAgICAgIGdsdyxcbiAgICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgICBmYWxzZSxcbiAgICAgICAgICAgIGRpc3BsYXlDb3VudCxcbiAgICAgICAgICAgIHVuZGVmaW5lZCxcbiAgICAgICAgICAgIHByaW1pdGl2ZXM/LltpbmRleF1cbiAgICAgICAgICApIHx8IHJlbmRlcmVkO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHJlbmRlcmVkO1xuICAgIH1cblxuICAgIGNvbnN0IGdyb3VwID0gZmlyc3RQcmltaXRpdmUuX211bHRpRHJhd0dyb3VwO1xuICAgIGNvbnN0IGNvdW50cyA9IGdyb3VwLmNvdW50cyE7XG4gICAgY29uc3Qgb2Zmc2V0cyA9IGdyb3VwLm9mZnNldHMhO1xuICAgIGNvbnN0IGluc3RhbmNlQ291bnRzID0gZ3JvdXAuaW5zdGFuY2VDb3VudHMhO1xuICAgIGNvbnN0IGZpcnN0cyA9IGdyb3VwLmZpcnN0cyE7XG4gICAgY29uc3QgdmVydGV4Q291bnRzID0gZ3JvdXAudmVydGV4Q291bnRzITtcbiAgICBjb25zdCBpbmRleGVkID0gZGVmZXJyZWQuaW5kZXhlZDtcbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGxldCBkcmF3Q291bnQgPSAwO1xuICAgIGNvdW50c1tkcmF3Q291bnRdID0gZGVmZXJyZWQuY291bnQ7XG4gICAgb2Zmc2V0c1tkcmF3Q291bnRdID0gZGVmZXJyZWQub2Zmc2V0O1xuICAgIGZpcnN0c1tkcmF3Q291bnRdID0gZGVmZXJyZWQub2Zmc2V0O1xuICAgIHZlcnRleENvdW50c1tkcmF3Q291bnRdID0gZGVmZXJyZWQuY291bnQ7XG4gICAgaW5zdGFuY2VDb3VudHNbZHJhd0NvdW50XSA9IGRlZmVycmVkLmluc3RhbmNlQ291bnQ7XG4gICAgZHJhd0NvdW50Kys7XG5cbiAgICBjb25zdCBjdWxsaW5nU3RhdGUgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2dldEluc3RhbmNlQ3VsbGluZ1N0YXRlKHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGN1bGxlZEVudGl0eVN0YW1wID0gY3VsbGluZ1N0YXRlPy5jdWxsZWRFbnRpdHlTdGFtcDtcbiAgICBjb25zdCBjdWxsVGljayA9IGN1bGxpbmdTdGF0ZT8uY3VsbFRpY2sgPz8gMDtcblxuICAgIGZvciAobGV0IGsgPSAxOyBrIDwgcnVuQ291bnQ7IGsrKykge1xuICAgICAgY29uc3QgaW5kZXggPSBmaXJzdEluZGV4ICsgayAqIHN0ZXA7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzICE9IG51bGwgPyBwcmltaXRpdmVzW2luZGV4XSA6IFByaW1pdGl2ZS5nZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkc1tpbmRleF0pO1xuICAgICAgaWYgKHByaW1pdGl2ZSA9PSBudWxsIHx8IHByaW1pdGl2ZS5fbXVsdGlEcmF3R3JvdXAgIT09IGdyb3VwKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgbWF0ZXJpYWwgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlKTtcbiAgICAgIC8vIEEgY3Jvc3MtbWF0ZXJpYWwgYmF0Y2ggY29udGFpbnMgbWF0ZXJpYWxzIHdob3NlIHNoYWRlciBwcm9ncmFtIGhhcyBub3QgYmVlblxuICAgICAgLy8gcmVnaXN0ZXJlZCB5ZXQgKHRoZSBmaXJzdCBwcmltaXRpdmUncyBfX3JlbmRlcklubmVyIG9ubHkgcmVnaXN0ZXJzIGl0cyBvd25cbiAgICAgIC8vIG1hdGVyaWFsKS4gUmVnaXN0ZXIgdGhlIHNoYXJlZCBwcm9ncmFtIGJlZm9yZSB0aGUgZHJhdzsgb3RoZXJ3aXNlXG4gICAgICAvLyBpc1NraXBEcmF3aW5nKCkgd291bGQgc2tpcCBldmVyeSBvdGhlciBtYXRlcmlhbC5cbiAgICAgIGlmIChtYXRlcmlhbC5nZXRTaGFkZXJQcm9ncmFtVWlkKHByaW1pdGl2ZSkgPT09IC0xKSB7XG4gICAgICAgIHNldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlLCB0aGlzKTtcbiAgICAgIH1cbiAgICAgIGlmIChpc1NraXBEcmF3aW5nKG1hdGVyaWFsLCBwcmltaXRpdmUpKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgbWVzaCA9IHByaW1pdGl2ZS5tZXNoIGFzIE1lc2g7XG4gICAgICBjb25zdCBpbnN0YW5jZUNvdW50ID0gbWVzaC5fcGFja1Zpc2libGVJbnN0YW5jZXNUb1ZhcmlhdGlvblZCTyhjdWxsZWRFbnRpdHlTdGFtcCwgY3VsbFRpY2spO1xuICAgICAgaWYgKGluc3RhbmNlQ291bnQgPT09IDApIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBlbnRyeSA9IHByaW1pdGl2ZS5fbXVsdGlEcmF3RW50cnk7XG4gICAgICBpZiAoZW50cnkgPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvdW50c1tkcmF3Q291bnRdID0gZW50cnkuaW5kZXhDb3VudDtcbiAgICAgIG9mZnNldHNbZHJhd0NvdW50XSA9IGVudHJ5LmluZGV4Qnl0ZU9mZnNldDtcbiAgICAgIGZpcnN0c1tkcmF3Q291bnRdID0gZW50cnkudmVydGV4T2Zmc2V0O1xuICAgICAgdmVydGV4Q291bnRzW2RyYXdDb3VudF0gPSBlbnRyeS52ZXJ0ZXhDb3VudDtcbiAgICAgIGluc3RhbmNlQ291bnRzW2RyYXdDb3VudF0gPSBpbnN0YW5jZUNvdW50O1xuICAgICAgZHJhd0NvdW50Kys7XG4gICAgfVxuXG4gICAgaWYgKGRyYXdDb3VudCA+PSAyKSB7XG4gICAgICBpZiAoaW5kZXhlZCkge1xuICAgICAgICBnbHcubXVsdGlEcmF3RWxlbWVudHNJbnN0YW5jZWQoXG4gICAgICAgICAgZGVmZXJyZWQubW9kZSxcbiAgICAgICAgICBjb3VudHMsXG4gICAgICAgICAgMCxcbiAgICAgICAgICBnbC5VTlNJR05FRF9JTlQsXG4gICAgICAgICAgb2Zmc2V0cyxcbiAgICAgICAgICAwLFxuICAgICAgICAgIGluc3RhbmNlQ291bnRzLFxuICAgICAgICAgIDAsXG4gICAgICAgICAgZHJhd0NvdW50XG4gICAgICAgICk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBnbHcubXVsdGlEcmF3QXJyYXlzSW5zdGFuY2VkKGRlZmVycmVkLm1vZGUsIGZpcnN0cywgMCwgdmVydGV4Q291bnRzLCAwLCBpbnN0YW5jZUNvdW50cywgMCwgZHJhd0NvdW50KTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKGRyYXdDb3VudCA9PT0gMSkge1xuICAgICAgaWYgKGluZGV4ZWQpIHtcbiAgICAgICAgZ2wuZHJhd0VsZW1lbnRzSW5zdGFuY2VkKGRlZmVycmVkLm1vZGUsIGNvdW50c1swXSwgZ2wuVU5TSUdORURfSU5ULCBvZmZzZXRzWzBdLCBpbnN0YW5jZUNvdW50c1swXSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBnbC5kcmF3QXJyYXlzSW5zdGFuY2VkKGRlZmVycmVkLm1vZGUsIGZpcnN0c1swXSwgdmVydGV4Q291bnRzWzBdLCBpbnN0YW5jZUNvdW50c1swXSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgcmVuZGVyaW5nIGltcGxlbWVudGF0aW9uIGZvciBpbmRpdmlkdWFsIHByaW1pdGl2ZXMuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdGhlIGNvbXBsZXRlIHJlbmRlcmluZyBwaXBlbGluZSBmb3IgYSBzaW5nbGUgcHJpbWl0aXZlLFxuICAgKiBpbmNsdWRpbmcgc2hhZGVyIHNldHVwLCBtYXRlcmlhbCBjb25maWd1cmF0aW9uLCBhbmQgZHJhdyBjYWxscy5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZVVpZCAtIFVuaXF1ZSBpZGVudGlmaWVyIG9mIHRoZSBwcmltaXRpdmUgdG8gcmVuZGVyXG4gICAqIEBwYXJhbSBnbHcgLSBUaGUgV2ViR0wgY29udGV4dCB3cmFwcGVyXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIGN1cnJlbnQgcmVuZGVyIHBhc3MgY29uZmlndXJhdGlvblxuICAgKiBAcGFyYW0gaXNWUk1haW5QYXNzIC0gV2hldGhlciB0aGlzIGlzIGEgVlIgbWFpbiByZW5kZXJpbmcgcGFzc1xuICAgKiBAcGFyYW0gZGlzcGxheUNvdW50IC0gTnVtYmVyIG9mIGRpc3BsYXlzIHRvIHJlbmRlciB0byAoMSBmb3Igbm9ybWFsLCAyIGZvciBzdGVyZW8gVlIpXG4gICAqIEByZXR1cm5zIHRydWUgaWYgdGhlIHByaW1pdGl2ZSB3YXMgc3VjY2Vzc2Z1bGx5IHJlbmRlcmVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgdGhlIGZvbGxvd2luZyBvcGVyYXRpb25zOlxuICAgKiAtIFZhbGlkYXRlcyB0aGUgcHJpbWl0aXZlIGFuZCByZXRyaWV2ZXMgYXNzb2NpYXRlZCBtZXNoIGFuZCBtYXRlcmlhbFxuICAgKiAtIFNldHMgdXAgc2hhZGVyIHByb2dyYW0gaWYgbmVlZGVkICh3aXRoIGNhY2hpbmcgZm9yIHBlcmZvcm1hbmNlKVxuICAgKiAtIENvbmZpZ3VyZXMgdmVydGV4IGRhdGEgYW5kIFZBTy9WQk8gYmluZGluZ3NcbiAgICogLSBTZXRzIG1hdGVyaWFsIHBhcmFtZXRlcnMgYW5kIHVuaWZvcm1zXG4gICAqIC0gSGFuZGxlcyBwZXItZGlzcGxheSByZW5kZXJpbmcgZm9yIFZSIHN0ZXJlb1xuICAgKiAtIEV4ZWN1dGVzIGRyYXcgY2FsbHMgKGluc3RhbmNlZCByZW5kZXJpbmcgZm9yIG11bHRpcGxlIG1lc2ggZW50aXRpZXMpXG4gICAqXG4gICAqIFRoZSBtZXRob2Qgb3B0aW1pemVzIHBlcmZvcm1hbmNlIGJ5IGNhY2hpbmcgc2hhZGVyIHByb2dyYW1zIGFuZCBtYXRlcmlhbHNcbiAgICogYmV0d2VlbiBkcmF3IGNhbGxzIGFuZCBvbmx5IHVwZGF0aW5nIEdQVSBzdGF0ZSB3aGVuIG5lY2Vzc2FyeS5cbiAgICovXG4gIHByaXZhdGUgX19yZW5kZXJJbm5lcihcbiAgICBwcmltaXRpdmVVaWQ6IFByaW1pdGl2ZVVJRCxcbiAgICBnbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBpc1ZSTWFpblBhc3M6IGJvb2xlYW4sXG4gICAgZGlzcGxheUNvdW50OiBudW1iZXIsXG4gICAgZGVmZXJyZWREcmF3PzogRGVmZXJyZWRNdWx0aURyYXcsXG4gICAgcHJpbWl0aXZlQXJnPzogUHJpbWl0aXZlXG4gICkge1xuICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZUFyZyA/PyBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlKHByaW1pdGl2ZVVpZCk7XG4gICAgaWYgKHByaW1pdGl2ZSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IG1lc2ggPSBwcmltaXRpdmUubWVzaCBhcyBNZXNoO1xuICAgIGNvbnN0IGVudGl0eSA9IG1lc2gubWVzaEVudGl0aWVzSW5uZXJbMF07IC8vIGdldCBiYXNlIG1lc2ggZm9yIGluc3RhbmNpbmcgZHJhd1xuICAgIC8vIHNldHVwIHNoYWRlciBwcm9ncmFtXG4gICAgY29uc3QgbWF0ZXJpYWw6IE1hdGVyaWFsID0gcmVuZGVyUGFzcy5nZXRBcHByb3ByaWF0ZU1hdGVyaWFsKHByaW1pdGl2ZSk7XG4gICAgc2V0dXBTaGFkZXJQcm9ncmFtKG1hdGVyaWFsLCBwcmltaXRpdmUsIHRoaXMpO1xuXG4gICAgY29uc3QgbWVzaFJlbmRlcmVyQ29tcG9uZW50ID0gZW50aXR5LmdldE1lc2hSZW5kZXJlcigpITtcblxuICAgIC8vIFBlci1pbnN0YW5jZSBjdWxsaW5nOiBkcmF3IG9ubHkgdGhlIGluc3RhbmNlcyB0aGF0IHdlcmUgbm90IGN1bGxlZCBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgIC8vIFdpdGhvdXQgdGhpcywgZXZlcnkgaW5zdGFuY2Ugc2hhcmluZyB0aGUgbWVzaCBpcyBza2lubmVkIGFuZCByYXN0ZXJpemVkIGV2ZW4gd2hlbiBpdCBpc1xuICAgIC8vIG91dHNpZGUgdGhlIHZpZXcgZnJ1c3R1bSwgd2hpY2ggZG9taW5hdGVzIHRoZSBHUFUgdGltZSBvZiBjcm93ZCBzY2VuZXMuXG4gICAgY29uc3QgaW5zdGFuY2VDdWxsaW5nU3RhdGUgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2dldEluc3RhbmNlQ3VsbGluZ1N0YXRlKHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGluc3RhbmNlQ291bnQgPSBtZXNoLl9wYWNrVmlzaWJsZUluc3RhbmNlc1RvVmFyaWF0aW9uVkJPKFxuICAgICAgaW5zdGFuY2VDdWxsaW5nU3RhdGU/LmN1bGxlZEVudGl0eVN0YW1wLFxuICAgICAgaW5zdGFuY2VDdWxsaW5nU3RhdGU/LmN1bGxUaWNrID8/IDBcbiAgICApO1xuICAgIGlmIChpbnN0YW5jZUNvdW50ID09PSAwKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgY29uc3QgcHJpbWl0aXZlSW5kZXggPSBtZXNoLmdldFByaW1pdGl2ZUluZGV4SW5NZXNoKHByaW1pdGl2ZSk7XG4gICAgdGhpcy5hdHRhY2hWZXJ0ZXhEYXRhSW5uZXIobWVzaCwgcHJpbWl0aXZlLCBwcmltaXRpdmVJbmRleCwgZ2x3LCBtZXNoLl92YXJpYXRpb25WQk9VaWQpO1xuICAgIGlmICh0aGlzLl9fdXNlTWF0ZXJpYWxTaWRBdHRyaWJ1dGUoZ2x3KSkge1xuICAgICAgdGhpcy5fX2JpbmRNdWx0aURyYXdWZXJ0ZXhEYXRhRm9yTWF0ZXJpYWwocHJpbWl0aXZlLCBtYXRlcmlhbCwgZ2x3KTtcbiAgICB9XG5cbiAgICBsZXQgZmlyc3RUaW1lRm9yU2hhZGVyUHJvZ3JhbSA9IGZhbHNlO1xuICAgIGxldCBmaXJzdFRpbWVGb3JNYXRlcmlhbCA9IGZhbHNlO1xuICAgIGNvbnN0IHNoYWRlclByb2dyYW1VaWQgPSBtYXRlcmlhbC5nZXRTaGFkZXJQcm9ncmFtVWlkKHByaW1pdGl2ZSk7XG4gICAgaWYgKHNoYWRlclByb2dyYW1VaWQgIT09IHRoaXMuX19sYXN0U2hhZGVyIHx8IChnbCBhcyBhbnkpLl9fY2hhbmdlZFByb2dyYW0pIHtcbiAgICAgIGlmIChpc1NraXBEcmF3aW5nKG1hdGVyaWFsLCBwcmltaXRpdmUpKSB7XG4gICAgICAgIHRoaXMuZGV0dGFjaFZlcnRleERhdGEoZ2x3KTtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBzaGFkZXJQcm9ncmFtID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHTFJlc291cmNlKHNoYWRlclByb2dyYW1VaWQpISBhcyBXZWJHTFByb2dyYW07XG4gICAgICBnbC51c2VQcm9ncmFtKHNoYWRlclByb2dyYW0pO1xuICAgICAgKGdsIGFzIGFueSkuX19jaGFuZ2VkUHJvZ3JhbSA9IGZhbHNlO1xuICAgICAgLy8gQmluZCBEYXRhVGV4dHVyZVxuICAgICAgdGhpcy5iaW5kRGF0YVRleHR1cmUoZ2wsIHNoYWRlclByb2dyYW0pO1xuXG4gICAgICAvLyBnbC51bmlmb3JtMWkoKHNoYWRlclByb2dyYW0gYXMgYW55KS5pc01haW5WciwgaXNWUk1haW5QYXNzID8gMSA6IDApOyAvLyBWUiBNdWx0aVZpZXcgaXMgbm90IHN1cHBvcnRlZCB5ZXRcblxuICAgICAgdGhpcy5fX3NoYWRlclByb2dyYW0gPSBzaGFkZXJQcm9ncmFtO1xuICAgICAgZmlyc3RUaW1lRm9yU2hhZGVyUHJvZ3JhbSA9IHRydWU7XG4gICAgICBmaXJzdFRpbWVGb3JNYXRlcmlhbCA9IHRydWU7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fbGFzdE1hdGVyaWFsPy5kZXJlZigpICE9PSBtYXRlcmlhbCkge1xuICAgICAgZmlyc3RUaW1lRm9yTWF0ZXJpYWwgPSB0cnVlO1xuICAgICAgdGhpcy5fX2xhc3RNYXRlcmlhbCA9IG5ldyBXZWFrUmVmKG1hdGVyaWFsKTtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19sYXN0TWF0ZXJpYWxTdGF0ZVZlcnNpb24gIT09IG1hdGVyaWFsLnN0YXRlVmVyc2lvbikge1xuICAgICAgZmlyc3RUaW1lRm9yTWF0ZXJpYWwgPSB0cnVlO1xuICAgICAgdGhpcy5fX2xhc3RNYXRlcmlhbFN0YXRlVmVyc2lvbiA9IG1hdGVyaWFsLnN0YXRlVmVyc2lvbjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX3VzZU1hdGVyaWFsU2lkQXR0cmlidXRlKGdsdykgJiYgdGhpcy5fX3NoYWRlclByb2dyYW0gIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3NldEluc3RhbmNlUmVtYXBJZGVudGl0eShnbCwgdGhpcy5fX3NoYWRlclByb2dyYW0pO1xuICAgICAgdGhpcy5fX3NldEluc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRpY2VzKGdsLCB0aGlzLl9fc2hhZGVyUHJvZ3JhbSk7XG4gICAgfVxuXG4gICAgY29uc3QgcmVuZGVyaW5nQXJnOiBSZW5kZXJpbmdBcmdXZWJHTCA9IHtcbiAgICAgIGdsdzogZ2x3LFxuICAgICAgZW50aXR5OiBlbnRpdHksXG4gICAgICB3b3JsZE1hdHJpeDogZW50aXR5LmdldFNjZW5lR3JhcGgoKSEubWF0cml4SW5uZXIsXG4gICAgICBub3JtYWxNYXRyaXg6IGVudGl0eS5nZXRTY2VuZUdyYXBoKCkhLm5vcm1hbE1hdHJpeElubmVyLFxuICAgICAgaXNCaWxsYm9hcmQ6IGVudGl0eS5nZXRTY2VuZUdyYXBoKCkuaXNCaWxsYm9hcmQsXG4gICAgICBpc1Zpc2libGU6IGVudGl0eS5nZXRTY2VuZUdyYXBoKCkuaXNWaXNpYmxlLFxuICAgICAgbGlnaHRDb21wb25lbnRzOiB0aGlzLl9fbGlnaHRDb21wb25lbnRzISxcbiAgICAgIHJlbmRlclBhc3M6IHJlbmRlclBhc3MsXG4gICAgICBwcmltaXRpdmU6IHByaW1pdGl2ZSxcbiAgICAgIGRpZmZ1c2VDdWJlOiBtZXNoUmVuZGVyZXJDb21wb25lbnQuZGlmZnVzZUN1YmVNYXAsXG4gICAgICBzcGVjdWxhckN1YmU6IG1lc2hSZW5kZXJlckNvbXBvbmVudC5zcGVjdWxhckN1YmVNYXAhLFxuICAgICAgc2hlZW5DdWJlOiBtZXNoUmVuZGVyZXJDb21wb25lbnQuc2hlZW5DdWJlTWFwLFxuICAgICAgaXNWcjogaXNWUk1haW5QYXNzLFxuICAgICAgZGlzcGxheUlkeDogLTEsXG4gICAgfTtcblxuICAgIGlmIChmaXJzdFRpbWVGb3JTaGFkZXJQcm9ncmFtKSB7XG4gICAgICBtYXRlcmlhbC5fc2V0UGFyYW1ldGVyc1RvR3B1V2ViR0xQZXJTaGFkZXJQcm9ncmFtKHtcbiAgICAgICAgZW5naW5lOiB0aGlzLl9fZW5naW5lLFxuICAgICAgICBtYXRlcmlhbCxcbiAgICAgICAgc2hhZGVyUHJvZ3JhbTogdGhpcy5fX3NoYWRlclByb2dyYW0hLFxuICAgICAgICBmaXJzdFRpbWU6IGZpcnN0VGltZUZvclNoYWRlclByb2dyYW0sXG4gICAgICAgIGFyZ3M6IHJlbmRlcmluZ0FyZyxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGlmIChmaXJzdFRpbWVGb3JNYXRlcmlhbCkge1xuICAgICAgdGhpcy5fX3NldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaFByaW1pdGl2ZShnbCwgbWF0ZXJpYWwsIHRoaXMuX19zaGFkZXJQcm9ncmFtISk7XG5cbiAgICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2Quc2V0V2ViR0xQYXJhbWV0ZXJzKHRoaXMuX19lbmdpbmUsIG1hdGVyaWFsLCBnbCk7XG5cbiAgICAgIG1hdGVyaWFsLl9zZXRQYXJhbWV0ZXJzVG9HcHVXZWJHTCh7XG4gICAgICAgIGVuZ2luZTogdGhpcy5fX2VuZ2luZSxcbiAgICAgICAgbWF0ZXJpYWw6IG1hdGVyaWFsLFxuICAgICAgICBzaGFkZXJQcm9ncmFtOiB0aGlzLl9fc2hhZGVyUHJvZ3JhbSEsXG4gICAgICAgIGZpcnN0VGltZTogZmlyc3RUaW1lRm9yTWF0ZXJpYWwsXG4gICAgICAgIGFyZ3M6IHJlbmRlcmluZ0FyZyxcbiAgICAgIH0pO1xuICAgIH1cbiAgICBtYXRlcmlhbC5fc2V0UGFyYW1ldGVyc1RvR3B1V2ViR0xQZXJQcmltaXRpdmUoe1xuICAgICAgbWF0ZXJpYWw6IG1hdGVyaWFsLFxuICAgICAgc2hhZGVyUHJvZ3JhbTogdGhpcy5fX3NoYWRlclByb2dyYW0hLFxuICAgICAgZmlyc3RUaW1lOiBmaXJzdFRpbWVGb3JNYXRlcmlhbCxcbiAgICAgIGFyZ3M6IHJlbmRlcmluZ0FyZyxcbiAgICB9KTtcblxuICAgIGZvciAobGV0IGRpc3BsYXlJZHggPSAwOyBkaXNwbGF5SWR4IDwgZGlzcGxheUNvdW50OyBkaXNwbGF5SWR4KyspIHtcbiAgICAgIGlmIChpc1ZSTWFpblBhc3MpIHtcbiAgICAgICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5zZXRWUlZpZXdwb3J0KHRoaXMuX19lbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX3NldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaERpc3BsYXlJZHgocmVuZGVyUGFzcywgZGlzcGxheUlkeCBhcyAwIHwgMSwgaXNWUk1haW5QYXNzKTtcblxuICAgICAgdGhpcy5fX3VwbG9hZEN1cnJlbnRDb21wb25lbnRTSURzKGdsLCB0aGlzLl9fc2hhZGVyUHJvZ3JhbSEpO1xuICAgICAgdGhpcy5fX3VwbG9hZExpZ2h0Q2x1c3RlclZpZXcoZ2wsIHRoaXMuX19zaGFkZXJQcm9ncmFtISk7XG5cbiAgICAgIGlmICgodGhpcy5fX3NoYWRlclByb2dyYW0gYXMgYW55KS52clN0YXRlICE9IG51bGwgJiYgaXNWUk1haW5QYXNzICYmIGRpc3BsYXlDb3VudCA+IDEpIHtcbiAgICAgICAgY29uc3QgdnJTdGF0ZSA9IHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ3ZyU3RhdGUnLCAwKSBhcyBWZWN0b3IyO1xuICAgICAgICB2clN0YXRlLl92WzBdID0gaXNWUk1haW5QYXNzID8gMSA6IDA7XG4gICAgICAgIHZyU3RhdGUuX3ZbMV0gPSBkaXNwbGF5SWR4O1xuICAgICAgICAodGhpcy5fX3NoYWRlclByb2dyYW0gYXMgYW55KS5fZ2wudW5pZm9ybTJpdigodGhpcy5fX3NoYWRlclByb2dyYW0gYXMgYW55KS52clN0YXRlLCB2clN0YXRlLl92KTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgdXNlSW5zdGFuY2VTaWRUZXh0dXJlID1cbiAgICAgICAgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkICYmXG4gICAgICAgIGdsdy53ZWJnbDJFeHRNRCAhPSBudWxsICYmXG4gICAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZS5pc1N1cHBvcnRlZDtcbiAgICAgIGlmICh1c2VJbnN0YW5jZVNpZFRleHR1cmUgJiYgcHJpbWl0aXZlLl9tdWx0aURyYXdHcm91cCA9PSBudWxsKSB7XG4gICAgICAgIC8vIEEgZ3JvdXBlZCBwcmltaXRpdmUgZHJhd3Mgd2l0aCB0aGUgbXVsdGktZHJhdyBncm91cCBWQU8sIHdoaWNoIGVuYWJsZXMgdGhlXG4gICAgICAgIC8vIHBlci12ZXJ0ZXggaW5zdGFuY2VCYXNlIGF0dHJpYnV0ZSwgc28gdGhlIGdlbmVyaWMgdmFsdWUgd291bGQgYmUgaWdub3JlZC5cbiAgICAgICAgLy8gT25seSB0aGUgbGVnYWN5IFZBTyBuZWVkcyBpdCAoaXRzIGluc3RhbmNlIGF0dHJpYnV0ZSBpcyBkaXNhYmxlZCkuXG4gICAgICAgIC8vIFRoZSBzaGFkZXIgYWRkcyBnbF9JbnN0YW5jZUlEIGFuZCByZXNvbHZlcyB0aGUgdmlzaWJsZSBpbnN0YW5jZSB0aHJvdWdoIHRoZSByZW1hcCB0YWJsZS5cbiAgICAgICAgZ2wudmVydGV4QXR0cmliSTR1aShWZXJ0ZXhBdHRyaWJ1dGUuSW5zdGFuY2UuZ2V0QXR0cmlidXRlU2xvdCgpLCBNYXRoLm1heCgwLCBtZXNoLl9pbnN0YW5jZVNpZEJhc2UpLCAwLCAwLCAwKTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgaW5kaWNlc0FjY2Vzc29yID0gcHJpbWl0aXZlLmluZGljZXNBY2Nlc3NvcjtcbiAgICAgIGNvbnN0IGluZGV4ZWQgPSBpbmRpY2VzQWNjZXNzb3IgIT0gbnVsbDtcbiAgICAgIGNvbnN0IGluZGV4Qml0U2l6ZSA9IHByaW1pdGl2ZS5nZXRSZW5kZXJJbmRleEJpdFNpemUoKTtcbiAgICAgIGNvbnN0IGluZGV4VHlwZSA9IGluZGV4Qml0U2l6ZSA9PT0gJ3VpbnQzMicgPyBnbC5VTlNJR05FRF9JTlQgOiBnbC5VTlNJR05FRF9TSE9SVDtcbiAgICAgIGNvbnN0IG11bHRpRHJhd0VudHJ5ID0gcHJpbWl0aXZlLl9tdWx0aURyYXdFbnRyeTtcbiAgICAgIGNvbnN0IGluZGV4Qnl0ZU9mZnNldCA9IG11bHRpRHJhd0VudHJ5Py5pbmRleEJ5dGVPZmZzZXQgPz8gMDtcbiAgICAgIGNvbnN0IGZpcnN0VmVydGV4ID0gbXVsdGlEcmF3RW50cnk/LnZlcnRleE9mZnNldCA/PyAwO1xuXG4gICAgICBpZiAoZGVmZXJyZWREcmF3ICE9IG51bGwpIHtcbiAgICAgICAgZGVmZXJyZWREcmF3LnByaW1pdGl2ZSA9IHByaW1pdGl2ZTtcbiAgICAgICAgZGVmZXJyZWREcmF3Lm1lc2ggPSBtZXNoO1xuICAgICAgICBkZWZlcnJlZERyYXcuaW5kZXhlZCA9IGluZGV4ZWQ7XG4gICAgICAgIGRlZmVycmVkRHJhdy5tb2RlID0gcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUuaW5kZXg7XG4gICAgICAgIGRlZmVycmVkRHJhdy5pbmRleEJpdFNpemUgPSBpbmRleEJpdFNpemU7XG4gICAgICAgIGRlZmVycmVkRHJhdy5jb3VudCA9IGluZGV4ZWQgPyBpbmRpY2VzQWNjZXNzb3IhLmVsZW1lbnRDb3VudCA6IHByaW1pdGl2ZS5nZXRWZXJ0ZXhDb3VudEFzVmVydGljZXNCYXNlZCgpO1xuICAgICAgICBkZWZlcnJlZERyYXcub2Zmc2V0ID0gaW5kZXhlZCA/IGluZGV4Qnl0ZU9mZnNldCA6IGZpcnN0VmVydGV4O1xuICAgICAgICBkZWZlcnJlZERyYXcuaW5zdGFuY2VDb3VudCA9IGluc3RhbmNlQ291bnQ7XG4gICAgICB9IGVsc2UgaWYgKGluZGV4ZWQpIHtcbiAgICAgICAgZ2wuZHJhd0VsZW1lbnRzSW5zdGFuY2VkKFxuICAgICAgICAgIHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlLmluZGV4LFxuICAgICAgICAgIGluZGljZXNBY2Nlc3NvciEuZWxlbWVudENvdW50LFxuICAgICAgICAgIGluZGV4VHlwZSxcbiAgICAgICAgICBpbmRleEJ5dGVPZmZzZXQsXG4gICAgICAgICAgaW5zdGFuY2VDb3VudFxuICAgICAgICApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZ2wuZHJhd0FycmF5c0luc3RhbmNlZChcbiAgICAgICAgICBwcmltaXRpdmUucHJpbWl0aXZlTW9kZS5pbmRleCxcbiAgICAgICAgICBmaXJzdFZlcnRleCxcbiAgICAgICAgICBwcmltaXRpdmUuZ2V0VmVydGV4Q291bnRBc1ZlcnRpY2VzQmFzZWQoKSxcbiAgICAgICAgICBpbnN0YW5jZUNvdW50XG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy5fX2xhc3RTaGFkZXIgPSBzaGFkZXJQcm9ncmFtVWlkO1xuICAgIC8vIFRoZSBWQU8gaXMgbGVmdCBib3VuZCBvbiBwdXJwb3NlOiB1bmJpbmRpbmcgaXQgYWZ0ZXIgZXZlcnkgZHJhdyBpc3N1ZWQgdGhyZWUgZXh0cmEgR0wgY2FsbHNcbiAgICAvLyBwZXIgZHJhdy4gVGhlIG5leHQgZHJhdyBiaW5kcyBpdHMgb3duIFZBTywgYW5kIGNvbW1vbl8kcmVuZGVyKCkgZGV0YWNoZXMgb25jZSBhdCB0aGUgZW5kLlxuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogVXBsb2FkcyB0aGUgbGlnaHQgY2x1c3RlciB2aWV3IG9mIHRoZSBjYW1lcmEgb2YgdGhlIGRyYXcgKGB1X2xpZ2h0Q2x1c3RlclZpZXdgKSB3aGVuIHRoZSBwcm9ncmFtIHVzZXMgaXQgYW5kXG4gICAqIHRoZSBjYW1lcmEgb3IgdGhlIGxpZ2h0IGNsdXN0ZXIgZGF0YSBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IHVwbG9hZCB0byB0aGUgcHJvZ3JhbS5cbiAgICpcbiAgICogVGhlIDcgdmVjNCBhcmUgW2hlYWRlciAoNiB2ZWM0KV1bKHZpZXcgdmVjNCBpbmRleCwgMCwgMCwgMCldLCBvciBhIHZpZXcgaW5kZXggb2YgLTEgd2hlbiB0aGUgY2FtZXJhIGhhcyBub1xuICAgKiBjbHVzdGVycy4gVW5pZm9ybSB2YWx1ZXMgcGVyc2lzdCBpbiB0aGUgcHJvZ3JhbSBvYmplY3QsIHNvIGNvbnNlY3V0aXZlIGRyYXdzIG9mIHRoZSBzYW1lIGNhbWVyYSBza2lwIHRoZVxuICAgKiB1cGxvYWQ7IHRoZSBjaGVjayBrZWVwcyB0aGUgcGVyLWRyYXcgY29zdCB0byBhIGNvbXBhcmlzb24gaW4gdGhlIGNvbW1vbiBjYXNlLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwbG9hZExpZ2h0Q2x1c3RlclZpZXcoZ2w6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSkge1xuICAgIGNvbnN0IHByb2dyYW0gPSBzaGFkZXJQcm9ncmFtIGFzIGFueTtcbiAgICBjb25zdCBsb2NhdGlvbiA9IHByb2dyYW0ubGlnaHRDbHVzdGVyVmlldyBhcyBXZWJHTFVuaWZvcm1Mb2NhdGlvbiB8IG51bGwgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGxvY2F0aW9uID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgY2FtZXJhU2lkID0gdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF07XG4gICAgY29uc3QgbGlnaHRDbHVzdGVyU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW07XG4gICAgY29uc3QgdmVyc2lvbiA9IGxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbjtcbiAgICBpZiAocHJvZ3JhbS5fbGlnaHRDbHVzdGVyVmlld0NhbWVyYVNpZCA9PT0gY2FtZXJhU2lkICYmIHByb2dyYW0uX2xpZ2h0Q2x1c3RlclZpZXdWZXJzaW9uID09PSB2ZXJzaW9uKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGdsLnVuaWZvcm00ZnYobG9jYXRpb24sIGxpZ2h0Q2x1c3RlclN5c3RlbS5fZ2V0Vmlld1VuaWZvcm1EYXRhKGNhbWVyYVNpZCkpO1xuICAgIHByb2dyYW0uX2xpZ2h0Q2x1c3RlclZpZXdDYW1lcmFTaWQgPSBjYW1lcmFTaWQ7XG4gICAgcHJvZ3JhbS5fbGlnaHRDbHVzdGVyVmlld1ZlcnNpb24gPSB2ZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgdGhlIGN1cnJlbnRDb21wb25lbnRTSURzIHVuaWZvcm0gdW5sZXNzIHRoZSBzYW1lIHZhbHVlcyB3ZXJlIGFscmVhZHkgdXBsb2FkZWQgdG8gdGhlXG4gICAqIHNhbWUgcHJvZ3JhbSBieSB0aGUgcHJldmlvdXMgdXBsb2FkLiBVbmlmb3JtIHZhbHVlcyBwZXJzaXN0IGluIHRoZSBwcm9ncmFtIG9iamVjdCwgc29cbiAgICogY29uc2VjdXRpdmUgZHJhd3Mgb2YgdGhlIHNhbWUgbWF0ZXJpYWwgKGUuZy4gYSBzaGFkb3cgcGFzcykgZG8gbm90IG5lZWQgdG8gdXBsb2FkIGFnYWluLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwbG9hZEN1cnJlbnRDb21wb25lbnRTSURzKFxuICAgIGdsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LFxuICAgIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbVxuICApIHtcbiAgICBjb25zdCB2YWx1ZXMgPSB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMhLl92IGFzIEZsb2F0MzJBcnJheTtcbiAgICBsZXQgbGFzdFZhbHVlcyA9IHRoaXMuX19sYXN0VXBsb2FkZWRDb21wb25lbnRTSURzO1xuICAgIGlmIChcbiAgICAgIHRoaXMuX19sYXN0Q29tcG9uZW50U0lEc1Byb2dyYW0gPT09IHNoYWRlclByb2dyYW0gJiZcbiAgICAgIGxhc3RWYWx1ZXMgIT0gbnVsbCAmJlxuICAgICAgbGFzdFZhbHVlcy5sZW5ndGggPT09IHZhbHVlcy5sZW5ndGhcbiAgICApIHtcbiAgICAgIGxldCBpc1NhbWUgPSB0cnVlO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB2YWx1ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgaWYgKGxhc3RWYWx1ZXNbaV0gIT09IHZhbHVlc1tpXSkge1xuICAgICAgICAgIGlzU2FtZSA9IGZhbHNlO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoaXNTYW1lKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICB9XG4gICAgZ2wudW5pZm9ybTFmdigoc2hhZGVyUHJvZ3JhbSBhcyBhbnkpLmN1cnJlbnRDb21wb25lbnRTSURzLCB2YWx1ZXMpO1xuICAgIGlmIChsYXN0VmFsdWVzID09IG51bGwgfHwgbGFzdFZhbHVlcy5sZW5ndGggIT09IHZhbHVlcy5sZW5ndGgpIHtcbiAgICAgIGxhc3RWYWx1ZXMgPSBuZXcgRmxvYXQzMkFycmF5KHZhbHVlcy5sZW5ndGgpO1xuICAgICAgdGhpcy5fX2xhc3RVcGxvYWRlZENvbXBvbmVudFNJRHMgPSBsYXN0VmFsdWVzO1xuICAgIH1cbiAgICBsYXN0VmFsdWVzLnNldCh2YWx1ZXMpO1xuICAgIHRoaXMuX19sYXN0Q29tcG9uZW50U0lEc1Byb2dyYW0gPSBzaGFkZXJQcm9ncmFtO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIHRoZSBkYXRhIHRleHR1cmUgdG8gdGhlIFdlYkdMIGNvbnRleHQgZm9yIHNoYWRlciBhY2Nlc3MuXG4gICAqIFRoaXMgbWV0aG9kIHNldHMgdXAgdGhlIHRleHR1cmUgYmluZGluZyBhbmQgc2FtcGxlciBjb25maWd1cmF0aW9uXG4gICAqIHRoYXQgYWxsb3dzIHNoYWRlcnMgdG8gYWNjZXNzIHRoZSBkYXRhIHRleHR1cmUuXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbSAtIFRoZSBzaGFkZXIgcHJvZ3JhbSB0aGF0IHdpbGwgYWNjZXNzIHRoZSBkYXRhIHRleHR1cmVcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgdGhlIGZvbGxvd2luZyBvcGVyYXRpb25zOlxuICAgKiAtIFNldHMgdGhlIGRhdGEgdGV4dHVyZSB1bmlmb3JtIHRvIHRleHR1cmUgdW5pdCAwXG4gICAqIC0gQmluZHMgdGhlIGRhdGEgdGV4dHVyZSB0byB0ZXh0dXJlIHVuaXQgMFxuICAgKiAtIENyZWF0ZXMgYW5kIGJpbmRzIGEgcmVwZWF0L25lYXJlc3Qgc2FtcGxlciBmb3Igb3B0aW1hbCBkYXRhIHRleHR1cmUgYWNjZXNzXG4gICAqXG4gICAqIFRleHR1cmUgdW5pdCAwIGlzIHVzZWQgYXMgYSBkZWRpY2F0ZWQgc2xvdCBmb3IgZGF0YSB0ZXh0dXJlIGFjY2Vzcy5cbiAgICogT3RoZXIgbWF0ZXJpYWwgdGV4dHVyZXMgc2hvdWxkIHN0YXJ0IGZyb20gdGV4dHVyZSB1bml0IDEuXG4gICAqL1xuICBwcml2YXRlIGJpbmREYXRhVGV4dHVyZShnbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKSB7XG4gICAgZ2wudW5pZm9ybTFpKChzaGFkZXJQcm9ncmFtIGFzIGFueSkuZGF0YVRleHR1cmUsIDApO1xuICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuYmluZFRleHR1cmUyRCgwLCB0aGlzLl9fZGF0YVRleHR1cmVVaWQpO1xuICAgIGNvbnN0IHNhbXBsZXJVaWQgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXROZWFyZXN0KCk7XG4gICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5iaW5kVGV4dHVyZVNhbXBsZXIoMCwgc2FtcGxlclVpZCk7XG4gICAgdGhpcy5iaW5kSW5zdGFuY2VTaWRUZXh0dXJlcyhnbCwgc2hhZGVyUHJvZ3JhbSk7XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgdGhlIGVuZ2luZS13aWRlIGluc3RhbmNlIFNJRCAvIHJlbWFwIHRleHR1cmVzIHVzZWQgYnkgbXVsdGktZHJhdyByZW5kZXJpbmcuXG4gICAqIFRoZSB0ZXh0dXJlcyBhcmUgZGVjbGFyZWQgaW4gdGhlIGNvbW1vbiB2ZXJ0ZXggc2hhZGVyIGluY2x1ZGUgYW5kIGFyZSBvbmx5IHVzZWRcbiAgICogd2hlbiBSTl9VU0VfSU5TVEFOQ0VfU0lEX1RFWFRVUkUgaXMgZGVmaW5lZC5cbiAgICovXG4gIHByaXZhdGUgYmluZEluc3RhbmNlU2lkVGV4dHVyZXMoXG4gICAgZ2w6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsXG4gICAgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtXG4gICk6IHZvaWQge1xuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBnbHcgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICBpZiAoZ2x3ID09IG51bGwgfHwgZ2x3LndlYmdsMkV4dE1EID09IG51bGwgfHwgIXRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCB0YWJsZSA9IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5Lmluc3RhbmNlU2lkVGFibGU7XG4gICAgaWYgKCF0YWJsZS5pc1N1cHBvcnRlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHByb2dyYW0gPSBzaGFkZXJQcm9ncmFtIGFzIGFueTtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlU2lkVGV4dHVyZUxvY2F0aW9uID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiA9IGdsLmdldFVuaWZvcm1Mb2NhdGlvbihcbiAgICAgICAgc2hhZGVyUHJvZ3JhbSxcbiAgICAgICAgJ3VfaW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4J1xuICAgICAgKTtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleExvY2F0aW9uID0gZ2wuZ2V0VW5pZm9ybUxvY2F0aW9uKFxuICAgICAgICBzaGFkZXJQcm9ncmFtLFxuICAgICAgICAndV9pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleCdcbiAgICAgICk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24gPSBnbC5nZXRVbmlmb3JtTG9jYXRpb24oc2hhZGVyUHJvZ3JhbSwgJ3VfaW5zdGFuY2VSZW1hcElkZW50aXR5Jyk7XG4gICAgICAvLyBLZWVwIHRoZSBvbGQgcHJvcGVydHkgbmFtZSBkZWZpbmVkIHNvIHRoZSBvbmUtdGltZSBsb2NhdGlvbiBsb29rdXAgaXMgbm90IHJlcGVhdGVkLlxuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlU2lkVGV4dHVyZUxvY2F0aW9uID0gbnVsbDtcbiAgICB9XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiAhPSBudWxsKSB7XG4gICAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleExvY2F0aW9uLCB0aGlzLl9faW5zdGFuY2VTaWRCYXNlVmVjNCk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4VmFsdWUgPSB0aGlzLl9faW5zdGFuY2VTaWRCYXNlVmVjNDtcbiAgICB9XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleExvY2F0aW9uICE9IG51bGwpIHtcbiAgICAgIGdsLnVuaWZvcm0xaShwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiwgdGhpcy5fX2luc3RhbmNlUmVtYXBCYXNlVmVjNCk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhWYWx1ZSA9IHRoaXMuX19pbnN0YW5jZVJlbWFwQmFzZVZlYzQ7XG4gICAgfVxuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24gIT0gbnVsbCkge1xuICAgICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiwgdGhpcy5fX2luc3RhbmNlUmVtYXBJZGVudGl0eSk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5VmFsdWUgPSB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBLZWVwcyB0aGUgZGF0YS10ZXh0dXJlIGJhc2UgaW5kaWNlcyBvZiB0aGUgaW5zdGFuY2UgdGFibGVzIGluIHN5bmMgd2l0aCB0aGVcbiAgICogY3VycmVudCB0ZXh0dXJlIGxheW91dC4gVGhlIGluZGljZXMgY2hhbmdlIHdoZW4gdGhlIGRhdGEgdGV4dHVyZSBpcyByZWNyZWF0ZWRcbiAgICogKGUuZy4gdGhlIGluc3RhbmNlIHNsb3QgY2FwYWNpdHkgZ3Jldykgd2hpbGUgdGhlIHNhbWUgcHJvZ3JhbSBzdGF5cyBib3VuZC5cbiAgICovXG4gIHByaXZhdGUgX19zZXRJbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kaWNlcyhnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKTogdm9pZCB7XG4gICAgY29uc3QgcHJvZ3JhbSA9IHNoYWRlclByb2dyYW0gYXMgYW55O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBzaWRCYXNlID0gdGhpcy5fX2luc3RhbmNlU2lkQmFzZVZlYzQ7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhWYWx1ZSAhPT0gc2lkQmFzZSkge1xuICAgICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiwgc2lkQmFzZSk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4VmFsdWUgPSBzaWRCYXNlO1xuICAgIH1cbiAgICBjb25zdCByZW1hcEJhc2UgPSB0aGlzLl9faW5zdGFuY2VSZW1hcEJhc2VWZWM0O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhWYWx1ZSAhPT0gcmVtYXBCYXNlKSB7XG4gICAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4TG9jYXRpb24sIHJlbWFwQmFzZSk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhWYWx1ZSA9IHJlbWFwQmFzZTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogS2VlcHMgdGhlIHJlbWFwLWlkZW50aXR5IHVuaWZvcm0gaW4gc3luYyB3aXRoIHRoZSBjdXJyZW50IHJlbmRlciBwYXNzLiBUaGUgY3VsbGluZ1xuICAgKiBzdGF0ZSBjYW4gY2hhbmdlIGJldHdlZW4gcGFzc2VzIHdoaWxlIHRoZSBzYW1lIHNoYWRlciBwcm9ncmFtIHN0YXlzIGJvdW5kLCBzbyB0aGlzXG4gICAqIGlzIGNoZWNrZWQgYmVmb3JlIGV2ZXJ5IGRyYXcgKGEgY2hlYXAgcHJvcGVydHkgY29tcGFyaXNvbiB3aGVuIHVuY2hhbmdlZCkuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0SW5zdGFuY2VSZW1hcElkZW50aXR5KGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pOiB2b2lkIHtcbiAgICBjb25zdCBwcm9ncmFtID0gc2hhZGVyUHJvZ3JhbSBhcyBhbnk7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGlkZW50aXR5ID0gdGhpcy5fX2luc3RhbmNlUmVtYXBJZGVudGl0eTtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eVZhbHVlID09PSBpZGVudGl0eSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eUxvY2F0aW9uLCBpZGVudGl0eSk7XG4gICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eVZhbHVlID0gaWRlbnRpdHk7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgYWxsIEdQVSByZXNvdXJjZXMgaGVsZCBieSB0aGlzIHN0cmF0ZWd5LlxuICAgKiBTaG91bGQgYmUgY2FsbGVkIHdoZW4gdGhlIGVuZ2luZSBpcyBiZWluZyBkZXN0cm95ZWQuXG4gICAqL1xuICBkZXN0cm95KCk6IHZvaWQge1xuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBpZiAodGhpcy5fX2RhdGFUZXh0dXJlVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVGV4dHVyZSh0aGlzLl9fZGF0YVRleHR1cmVVaWQpO1xuICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlVWlkID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fZGF0YVVCT1VpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmRlbGV0ZVVuaWZvcm1CdWZmZXIodGhpcy5fX2RhdGFVQk9VaWQpO1xuICAgICAgdGhpcy5fX2RhdGFVQk9VaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVW5pZm9ybUJ1ZmZlcih0aGlzLl9fbW9ycGhPZmZzZXRzVW5pZm9ybUJ1ZmZlclVpZCk7XG4gICAgICB0aGlzLl9fbW9ycGhPZmZzZXRzVW5pZm9ybUJ1ZmZlclVpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX21vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXJVaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVVbmlmb3JtQnVmZmVyKHRoaXMuX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkKTtcbiAgICAgIHRoaXMuX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgfVxuICB9XG5cbiAgLy8gJHJlbmRlcigpOiB2b2lkIHt9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUywwQkFBMEI7QUFDbkMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyx1Q0FBdUM7QUFDaEQsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUywwQkFBMEI7QUFDbkMsU0FBUyw4QkFBOEI7QUFDdkMsU0FBUyxpQkFBa0M7QUFDM0MsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxtQkFBbUI7QUFHNUIsU0FBUyxrQkFBdUM7QUFDaEQsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx1QkFBdUI7QUFFaEMsU0FBUyxpQkFBaUI7QUFNMUIsU0FBUyxjQUFjO0FBQ3ZCLFNBQVMsK0JBQStCO0FBRXhDLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMscUJBQXFCO0FBYzlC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RyxLQUF1QztBQUFBLElBQ2pEO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9RakIsR0FBMkIsSUFBNEIsZUFBbUM7QUFDaEcsVUFBTSxVQUFVO0FBQ2hCLFFBQUksUUFBUWUsTUFBbUMsTUFBTTtBQUNuRDtBQUFBLElBQ0Y7QUFDQSxVQUFNLFdBQVcsS0FBS3ZFO0FBQ3RCLFFBQUksUUFBUTBFLE9BQWlDLFVBQVU7QUFDckQ7QUFBQSxJQUNGO0FBQ0EsT0FBRyxVQUFVLFFBQVFILElBQWlDLFFBQVE7QUFDOUQsWUFBUUcsS0FBK0I7QUFBQSxFQUN6QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxVQUFnQjtBQUNkLFVBQU0sMEJBQTBCLEtBQUtqRCxFQUFTO0FBQzlDLFFBQUksS0FBSyxxQkFBcUIsd0JBQXdCLHlCQUF5QjtBQUM3RSw4QkFBd0IsY0FBYyxLQUFLLGdCQUFnQjtBQUMzRCxXQUFLLG1CQUFtQix3QkFBd0I7QUFBQSxJQUNsRDtBQUNBLFFBQUksS0FBSy9CLE9BQWlCLHdCQUF3Qix5QkFBeUI7QUFDekUsOEJBQXdCLG9CQUFvQixLQUFLQSxFQUFZO0FBQzdELFdBQUtBLEtBQWUsd0JBQXdCO0FBQUEsSUFDOUM7QUFDQSxRQUFJLEtBQUtDLE9BQW1DLHdCQUF3Qix5QkFBeUI7QUFDM0YsOEJBQXdCLG9CQUFvQixLQUFLQSxFQUE4QjtBQUMvRSxXQUFLQSxLQUFpQyx3QkFBd0I7QUFBQSxJQUNoRTtBQUNBLFFBQUksS0FBS0MsT0FBbUMsd0JBQXdCLHlCQUF5QjtBQUMzRiw4QkFBd0Isb0JBQW9CLEtBQUtBLEVBQThCO0FBQy9FLFdBQUtBLEtBQWlDLHdCQUF3QjtBQUFBLElBQ2hFO0FBQUEsRUFDRjtBQUFBO0FBR0Y7IiwKICAibmFtZXMiOiBbIl9fZGF0YVVCT1VpZCIsICJfX21vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQiLCAiX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkIiwgIl9fbGFzdFNoYWRlciIsICJfX2xhc3RNYXRlcmlhbFN0YXRlVmVyc2lvbiIsICJfX2xhc3RSZW5kZXJQYXNzVGlja0NvdW50IiwgIl9faW5zdGFuY2VSZW1hcElkZW50aXR5IiwgIl9fcnVuUGxhbiIsICJfX2RhdGFUZXh0dXJlV2lkdGgiLCAiX19pbnN0YW5jZVNpZEJhc2VSb3ciLCAiX19pbnN0YW5jZVJlbWFwQmFzZVJvdyIsICJfX2luc3RhbmNlU2lkQmFzZVZlYzQiLCAiX19pbnN0YW5jZVJlbWFwQmFzZVZlYzQiLCAiX19pbnN0YW5jZVNpZENhcGFjaXR5IiwgIl9fZGF0YVRleHR1cmVNb3JwaERhdGFCeXRlTGVuZ3RoIiwgIl9faXNQcmV2aW91c01vcnBoV2VpZ2h0c1NldHRsZWQiLCAiX19sYXN0QmxlbmRTaGFwZUNvbXBvbmVudHNVcGRhdGVDb3VudEZvcldlaWdodHMiLCAiX19sYXN0TW9ycGhNYXhJbmRleCIsICJfX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCIsICJfX2xhc3RMaWdodENsdXN0ZXJEYXRhVmVyc2lvbiIsICJfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uIiwgIl9fbGFzdFRvdGFsU2l6ZU9mR1BVU2hhZGVyRGF0YVN0b3JhZ2VFeGNlcHRNb3JwaERhdGEiLCAiX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0R3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQiLCAiX19sYXN0TW9ycGhPZmZzZXRzVW5pZm9ybURhdGFTaXplIiwgIl9fbGFzdE1vcnBoV2VpZ2h0c1VuaWZvcm1EYXRhU2l6ZSIsICJfX2NvdW50T2ZCbGVuZFNoYXBlQ29tcG9uZW50cyIsICJfX2VuZ2luZSIsICJfX2N1cnJlbnRDb21wb25lbnRTSURzIiwgIl9fZ2V0Q29tcG9uZW50RGF0YUFjY2Vzc01ldGhvZERlZmluaXRpb25zX2RhdGFUZXh0dXJlIiwgIm1lbWJlckluZm8iLCAiX19nZXRNb3JwaGVkUG9zaXRpb25HZXR0ZXIiLCAiX19nZXRTaGFkZXJQcm9wZXJ0eU9mR2xvYmFsRGF0YVJlcG9zaXRvcnkiLCAiX19nZXRTaGFkZXJQcm9wZXJ0eU9mTWF0ZXJpYWwiLCAidmFySW5kZXhTdHIiLCAiX19yZWNyZWF0ZURhdGFUZXh0dXJlSWZNb3JwaERhdGFHcmV3IiwgIl9fdXBkYXRlTW9ycGhPZmZzZXRzVW5pZm9ybUJ1ZmZlcnNJbm5lciIsICJfX3VuaWZvcm1Nb3JwaE9mZnNldHNUeXBlZEFycmF5IiwgIl9faW5pdE1vcnBoVW5pZm9ybUJ1ZmZlcnMiLCAiX191bmlmb3JtTW9ycGhXZWlnaHRzVHlwZWRBcnJheSIsICJfX3VwZGF0ZU1vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXIiLCAiX19iaW5kTW9ycGhVbmlmb3JtQnVmZmVycyIsICJfX3VwZGF0ZU1vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJzIiwgIl9fY3JlYXRlQW5kVXBkYXRlRGF0YVRleHR1cmUiLCAiX191cGxvYWREYXRhVGV4dHVyZVRleGVscyIsICJfX2NyZWF0ZUFuZFVwZGF0ZVVCTyIsICJfX3NldHRsZVByZXZpb3VzTW9ycGhXZWlnaHRzIiwgIl9fbGlnaHRDb21wb25lbnRzIiwgIl9fdXBsb2FkTW9ycGhXZWlnaHRzIiwgIl9faXNVYm9Vc2UiLCAiX19zZXRDdXJyZW50Q29tcG9uZW50U0lEc0ZvckVhY2hEaXNwbGF5SWR4IiwgIl9fc2V0Q3VycmVudENvbXBvbmVudFNJRHNGb3JFYWNoUHJpbWl0aXZlIiwgIl9fdXBsb2FkSW5zdGFuY2VUYWJsZXMiLCAiX191cGxvYWRJbnN0YW5jZVNpZERhdGFUZXh0dXJlIiwgIl9fdXBsb2FkSW5zdGFuY2VSZWdpb24iLCAiX19yZW5kZXJXaXRob3V0QnVmZmVycyIsICJfX3JlbmRlckJ1Y2tldCIsICJfX3VzZU1hdGVyaWFsU2lkQXR0cmlidXRlIiwgIl9fc2V0SW5zdGFuY2VSZW1hcElkZW50aXR5IiwgIl9fc2V0SW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGljZXMiLCAiX191cGxvYWRDdXJyZW50Q29tcG9uZW50U0lEcyIsICJfX3VwbG9hZExpZ2h0Q2x1c3RlclZpZXciLCAiX19iaW5kTXVsdGlEcmF3VmVydGV4RGF0YUZvck1hdGVyaWFsIiwgIl9fcmVuZGVySW5uZXIiLCAiX19yZW5kZXJNdWx0aURyYXdCYXRjaCIsICJfX2NoYW5nZWRQcm9ncmFtIiwgIl9fc2hhZGVyUHJvZ3JhbSIsICJfX2xhc3RNYXRlcmlhbCIsICJfX2xhc3RVcGxvYWRlZENvbXBvbmVudFNJRHMiLCAiX19sYXN0Q29tcG9uZW50U0lEc1Byb2dyYW0iLCAiX19pbnN0YW5jZVNpZFRleHR1cmVMb2NhdGlvbiIsICJfX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleExvY2F0aW9uIiwgIl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiIsICJfX2luc3RhbmNlUmVtYXBJZGVudGl0eUxvY2F0aW9uIiwgIl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4VmFsdWUiLCAiX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleFZhbHVlIiwgIl9faW5zdGFuY2VSZW1hcElkZW50aXR5VmFsdWUiXQp9Cg==
