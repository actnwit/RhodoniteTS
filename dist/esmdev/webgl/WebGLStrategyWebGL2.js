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
    this.LE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.IE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.JE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.OE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.fF = -1;
    this.IF = -1;
    /**
     * 1 when every mesh drawn in the current pass shows all of its instances, which lets the
     * vertex shader skip the remap texture fetch and read the SID texel directly.
     */
    this.ME = 1;
    /** Reused numeric run plan of the current bucket (no per-frame allocation). */
    this.JF = {
      starts: new Int32Array(0),
      counts: new Int32Array(0),
      keys: new Int32Array(0),
      count: 0
    };
    /** Layout of the instance SID / remap regions inside the data texture. */
    this.PE = 0;
    this.XE = 0;
    this.YE = 0;
    this.QE = 0;
    this.RE = 0;
    this.ZE = 0;
    this._totalSizeOfGPUShaderDataStorageExceptMorphData = 0;
    /**
     * Total byte length of the GPUVertexData (morph target) buffers that the current data texture
     * contains. They are appended after the instance data, so the texture has to be recreated when
     * a mesh setup adds new ones.
     */
    this._E = 0;
    this.aF = true;
    this.jF = -1;
    this.kF = -1;
    this.lF = -1;
    this.mF = -1;
    this.Mc = -1;
    this.nF = -1;
    this.oF = -1;
    this.Lc = -1;
    this.pF = -1;
    this.vB = -1;
    this.Nc = -1;
    this.qF = -1;
    this.bF = -1;
    this.rF = -1;
    this.sF = -1;
    this.c = engine;
    this.KE = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
  }
  /**
   * method definitions for component data access for data texture-based rendering.
   * Provides GLSL functions for accessing component data through data textures.
   * @param shaderType - The shader type (VertexShader or PixelShader)
   * @returns GLSL shader code string for the component data access method definitions
   */
  static tF(engine, shaderType) {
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
  static KF(engine) {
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
      _WebGLStrategyWebGL2.tF(this.c, ShaderType.VertexShader),
      _WebGLStrategyWebGL2.tF(this.c, ShaderType.PixelShader),
      _WebGLStrategyWebGL2.LF,
      _WebGLStrategyWebGL2.MF,
      _WebGLStrategyWebGL2.KF(this.c),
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
        this.IE,
        this.JE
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
  static LF(engine, info) {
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
  static MF(engine, materialTypeName, info) {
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
    this.KE = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
    if (!mesh.isSetUpDone()) {
      mesh._updateVBOAndVAO();
      this.NF();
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
  NF() {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      return;
    }
    const morphBuffers = this.c.memoryManager.getBuffers(BufferUse.GPUVertexData);
    let morphDataByteLength = 0;
    for (const buffer of morphBuffers) {
      morphDataByteLength += buffer.byteLength;
    }
    if (morphDataByteLength !== this._E) {
      this.deleteDataTexture();
    }
  }
  uF() {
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
          this.$E[morphUniformDataOffsets[i] + j] = (this.c.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData + byteOffsetOfExistingBuffer + accessor.byteOffsetInBuffer) / 4 / 4;
        }
      } else {
        break;
      }
    }
    const elementNumToCopy = morphUniformDataOffsets[morphUniformDataOffsets.length - 1];
    this.c.webglResourceRepository.updateUniformBuffer(
      this.IE,
      this.$E,
      0,
      elementNumToCopy
    );
  }
  common_$load() {
    this.OF();
  }
  OF() {
    let needsRebindMorphUniformBuffers = false;
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    const morphOffsetsUniformDataSize = Math.max(
      Math.ceil(morphUniformDataOffsets[morphUniformDataOffsets.length - 1] / 4) * 4 * 4,
      4
    );
    if (morphOffsetsUniformDataSize !== this.bF) {
      if (this.IE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.c.webglResourceRepository.deleteUniformBuffer(this.IE);
        this.IE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
      this.bF = morphOffsetsUniformDataSize;
      if (this.IE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayOffsets = new Uint32Array(morphOffsetsUniformDataSize);
        this.$E = inputArrayOffsets;
        this.IE = this.c.webglResourceRepository.createUniformBufferWithBufferView(inputArrayOffsets);
        this.uF();
      }
      this.bF = morphOffsetsUniformDataSize;
      needsRebindMorphUniformBuffers = true;
    }
    const blendShapeWeightsUniformDataSize = BlendShapeComponent._getMorphWeightsUniformBufferFloatCount(this.c);
    if (blendShapeWeightsUniformDataSize !== this.rF) {
      if (this.JE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.c.webglResourceRepository.deleteUniformBuffer(this.JE);
        this.JE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
      if (this.JE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayWeights = new Float32Array(blendShapeWeightsUniformDataSize);
        this.NE = inputArrayWeights;
        this.JE = this.c.webglResourceRepository.createUniformBufferWithBufferView(inputArrayWeights);
        this.vF(true);
      }
      this.rF = blendShapeWeightsUniformDataSize;
      needsRebindMorphUniformBuffers = true;
    }
    if (needsRebindMorphUniformBuffers) {
      this.PF();
    }
  }
  PF() {
    if (this.IE !== CGAPIResourceRepository.InvalidCGAPIResourceUid && this.JE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      this.c.webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(
        this.IE,
        this.JE
      );
    }
  }
  QF() {
    const morphMaxIndex = Primitive.getPrimitiveCountHasMorph();
    if (morphMaxIndex !== this.kF || this.c.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData !== this.oF) {
      this.uF();
      this.oF = this.c.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData;
      this.kF = morphMaxIndex;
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
  RF() {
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
    if (gpuInstanceDataBufferCount !== this.qF) {
      this.qF = gpuInstanceDataBufferCount;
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
          this.SE(layerArray, layerByteOffset, start, end, dataTextureWidth);
        }
        layerByteOffset += gpuInstanceDataBuffer.byteLength;
      }
      for (const [start, end] of lightClusterSystem._takeDirtyByteRanges()) {
        let layerStart = 0;
        for (const buffer of gpuInstanceDataBuffers) {
          const layerEnd = layerStart + buffer.byteLength;
          if (start >= layerStart && end <= layerEnd) {
            const layerArray = new Float32Array(buffer.getArrayBuffer());
            this.SE(layerArray, layerStart, start, end, dataTextureWidth);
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
      this.PE = dataTextureWidth;
      this.XE = dataRows;
      this.YE = dataRows + sidRows;
      this.QE = this.XE * dataTextureWidth;
      this.RE = this.YE * dataTextureWidth;
      this.ZE = sidSlotCapacity;
      this._E = morphBufferByteLength;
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
        this.SE(
          new Float32Array(buffer.getArrayBuffer()),
          dstByteOffset,
          dstByteOffset,
          dstByteOffset + buffer.takenSizeInByte,
          dataTextureWidth
        );
        dstByteOffset += instanceDataRegionSizes[i];
      });
      morphBuffers.forEach((buffer) => {
        this.SE(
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
  SE(layerArray, layerByteOffset, start, end, width) {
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
    this.ZE = 0;
    this.PE = 0;
    this._E = 0;
    this.OE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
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
      if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid && sidTable.usedEnd > this.ZE) {
        this.deleteDataTexture();
      }
    }
    if (AnimationComponent.getIsAnimating(this.c) || TransformComponent.getUpdateCount(this.c) !== this.Lc || SceneGraphComponent.getUpdateCount(this.c) !== this.pF || CameraComponent.getCurrentCameraUpdateCount(this.c) !== this.vB || _getCameraControllerUpdateCount(this.c) !== this.Nc || this.c.materialRepository.stateVersion !== this.lF || this.c.lightClusterSystem.dataVersion !== this.mF || LightComponent.getUpdateCount(this.c) !== this.Mc || this.c._gpuInstanceDataVersion !== this.nF || this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      this.RF();
      this.SF();
      this.Lc = TransformComponent.getUpdateCount(this.c);
      this.pF = SceneGraphComponent.getUpdateCount(this.c);
      this.vB = CameraComponent.getCurrentCameraUpdateCount(this.c);
      this.Nc = _getCameraControllerUpdateCount(this.c);
      this.lF = this.c.materialRepository.stateVersion;
      this.mF = this.c.lightClusterSystem.dataVersion;
      this.Mc = LightComponent.getUpdateCount(this.c);
      this.nF = this.c._gpuInstanceDataVersion;
    }
    if (BlendShapeComponent.updateCount !== this.jF || BlendShapeComponent.getCountOfBlendShapeComponents(this.c) !== this.sF) {
      this.vF();
      this.jF = BlendShapeComponent.updateCount;
      this.sF = BlendShapeComponent.getCountOfBlendShapeComponents(this.c);
      this.c.materialRepository._makeShaderInvalidateToMorphMaterials();
    } else {
      this.TF();
    }
    this.QF();
    this.gF = this.c.componentRepository.getComponentsWithType(LightComponent);
  }
  /**
   * Updates uniform buffers containing morph target weights for blend shape animation.
   * Copies weight values from blend shape components to GPU-accessible uniform buffers.
   */
  vF(isNewBuffer = false) {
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
      this.NE,
      isNewBuffer
    );
    this.aF = false;
    if (elementNumToCopy > 0) {
      this.wF(elementNumToCopy);
    }
  }
  wF(elementNumToCopy) {
    this.c.webglResourceRepository.updateUniformBuffer(
      this.JE,
      this.NE,
      0,
      elementNumToCopy
    );
  }
  /**
   * Makes the weights of the previous frame in the morph weights uniform buffer equal to the current weights once
   * the weights stopped changing (temporal anti-aliasing only).
   */
  TF() {
    if (this.aF || this.NE == null) {
      return;
    }
    this.aF = true;
    const elementNumToCopy = BlendShapeComponent._settlePreviousMorphWeights(
      this.c,
      this.NE
    );
    if (elementNumToCopy > 0) {
      this.wF(elementNumToCopy);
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
  UF() {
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
  SF() {
    if (this.UF()) {
      const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
      const alignedMaxUniformBlockSize = glw.getAlignedMaxUniformBlockSize();
      const maxConventionBlocks = glw.getMaxConventionUniformBlocks();
      const memoryManager = this.c.memoryManager;
      const buffer = memoryManager.getBuffer(BufferUse.GPUInstanceData);
      if (this.LE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.LE = this.c.webglResourceRepository.setupUniformBufferDataArea(
          new Float32Array(buffer.getArrayBuffer())
        );
      } else {
        const array = new Float32Array(buffer.getArrayBuffer());
        this.c.webglResourceRepository.updateUniformBuffer(
          this.LE,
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
  xF(renderPass, displayIdx, isVRMainPass) {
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
      this.KE._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponentSid;
    } else {
      let cameraComponent = renderPass.cameraComponent;
      if (cameraComponent == null) {
        cameraComponent = this.c.componentRepository.getComponent(
          CameraComponent,
          CameraComponent.getCurrent(this.c)
        );
      }
      if (cameraComponent) {
        this.KE._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponent.componentSID;
      } else {
        this.KE._v[WellKnownComponentTIDs.CameraComponentTID] = -1;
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
  yF(_gl, material, _shaderProgram) {
    if (this.KE == null) {
      this.KE = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
    }
    this.KE._v[0] = material.materialSID;
  }
  /**
   * Packs the visible instances of every mesh drawn in this pass into the engine-wide
   * remap table and uploads the instance SID / remap textures once before drawing.
   * This must happen before any draw so that a multi-draw batch spanning several meshes
   * sees the remap entries of all its meshes.
   */
  VF(primitiveUids, renderPass, primitives) {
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
    this.ME = anyCulled ? 0 : 1;
    if (!anyCulled) {
      this.zF(table);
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
    this.zF(table);
  }
  /**
   * Uploads the dirty instance SID / remap rows into the engine data texture.
   * The two tables are stored in reserved rows after the component data, so the
   * shader can read them from texture unit 0 and no extra texture unit is consumed.
   */
  zF(table) {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid || this.PE <= 0) {
      return;
    }
    const usedEnd = table.usedEnd;
    if (usedEnd <= 0) {
      table.clearSidDirty();
      table.clearRemapDirty();
      return;
    }
    if (table.sidDirty) {
      this.AF(
        this.XE,
        usedEnd,
        (dst, texelOffset, count) => table.writeSidTexels(dst, texelOffset, count)
      );
      table.clearSidDirty();
    }
    if (table.remapDirty && this.ME === 0) {
      this.AF(
        this.YE,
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
  AF(baseRow, texelCount, fill) {
    const width = this.PE;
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
      this.WF(gl, renderPass, isVRMainPass);
      gl.depthMask(true);
      return true;
    }
    this.VF(primitiveUids, renderPass, primitives);
    let renderedSomething = false;
    if (renderPass._toRenderOpaquePrimitives) {
      if (!renderPass.depthWriteMask) {
        gl.depthMask(false);
      }
      renderedSomething = this.TE(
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
      renderedSomething = this.TE(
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
      renderedSomething = this.TE(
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
      renderedSomething = this.TE(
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
    this.IF = renderPassTickCount;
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
  WF(gl, renderPass, isVRMainPass) {
    const material = renderPass.material;
    const primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    setupShaderProgram(material, primitive, this);
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    const shaderProgram = this.c.webglResourceRepository.getWebGLResource(shaderProgramUid);
    gl.useProgram(shaderProgram);
    this.OE = shaderProgramUid;
    this.bindDataTexture(gl, shaderProgram);
    this.yF(gl, material, shaderProgram);
    this.xF(renderPass, 0, isVRMainPass);
    this.BF(gl, shaderProgram);
    this.CF(gl, shaderProgram);
    if (shaderProgram.vrState != null && isVRMainPass) {
      const vrState = this.c.globalDataRepository.getValue("vrState", 0);
      vrState._v[0] = isVRMainPass ? 1 : 0;
      vrState._v[1] = 0;
      shaderProgram._gl.uniform2iv(shaderProgram.vrState, vrState._v);
    }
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
    this.c.webglResourceRepository.setViewport(this.c, renderPass.getViewport());
    const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
    if (glw != null && this.cF(glw)) {
      gl.bindVertexArray(null);
      gl.vertexAttribI4ui(VertexAttribute.MaterialSid.getAttributeSlot(), material.materialSID, 0, 0, 0);
      gl.vertexAttribI4ui(VertexAttribute.Instance.getAttributeSlot(), 0, 0, 0, 0);
      this.DF(gl, shaderProgram);
      this.EF(gl, shaderProgram);
    }
    gl.drawArrays(
      renderPass._primitiveModeForBufferLessRendering.index,
      0,
      renderPass._drawVertexNumberForBufferLessRendering
    );
  }
  /** Whether the per-vertex materialSID / instanceBase attribute path is active. */
  cF(glw) {
    return this.c.config.isMultiDrawEnabled && glw.webgl2ExtMD != null && this.c.webglResourceRepository.instanceSidTable.isSupported;
  }
  /**
   * Binds the VAO variant matching the effective material and sets the generic
   * materialSID when the per-vertex materialSID buffer must not be used
   * (non-grouped primitives and render-pass material overrides).
   */
  XF(primitive, material, glw) {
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
  TE(primitiveUids, primitives, start, end, step, glw, renderPass, isVRMainPass, displayCount) {
    const useMultiDraw = !isVRMainPass && displayCount === 1 && this.c.config.isMultiDrawEnabled && glw.webgl2ExtMD != null && this.c.webglResourceRepository.isInstanceSidTextureCapable;
    let renderedSomething = false;
    if (!useMultiDraw) {
      for (let i = start; step > 0 ? i <= end : i >= end; i += step) {
        renderedSomething = this.UE(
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
    const plan = planMultiDrawRunsInto(start, end, step, getRunKey, this.JF);
    for (let r = 0; r < plan.count; r++) {
      const runStart = plan.starts[r];
      const runCount = plan.counts[r];
      if (plan.keys[r] === -1 || runCount < 2) {
        for (let k = 0; k < runCount; k++) {
          const index = runStart + k * step;
          renderedSomething = this.UE(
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
        renderedSomething = this.YF(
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
  YF(primitiveUids, primitives, firstIndex, runCount, step, glw, renderPass, displayCount) {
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
    const renderedFirst = this.UE(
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
        rendered = this.UE(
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
  UE(primitiveUid, glw, renderPass, isVRMainPass, displayCount, deferredDraw, primitiveArg) {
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
    if (this.cF(glw)) {
      this.XF(primitive, material, glw);
    }
    let firstTimeForShaderProgram = false;
    let firstTimeForMaterial = false;
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    if (shaderProgramUid !== this.OE || gl.yE) {
      if (isSkipDrawing(material, primitive)) {
        this.dettachVertexData(glw);
        return false;
      }
      const shaderProgram = this.c.webglResourceRepository.getWebGLResource(shaderProgramUid);
      gl.useProgram(shaderProgram);
      gl.yE = false;
      this.bindDataTexture(gl, shaderProgram);
      this.HE = shaderProgram;
      firstTimeForShaderProgram = true;
      firstTimeForMaterial = true;
    }
    if (((_b = this.eF) == null ? void 0 : _b.deref()) !== material) {
      firstTimeForMaterial = true;
      this.eF = new WeakRef(material);
    }
    if (this.fF !== material.stateVersion) {
      firstTimeForMaterial = true;
      this.fF = material.stateVersion;
    }
    if (this.cF(glw) && this.HE != null) {
      this.DF(gl, this.HE);
      this.EF(gl, this.HE);
    }
    const renderingArg = {
      glw,
      entity,
      worldMatrix: entity.getSceneGraph().matrixInner,
      normalMatrix: entity.getSceneGraph().normalMatrixInner,
      isBillboard: entity.getSceneGraph().isBillboard,
      isVisible: entity.getSceneGraph().isVisible,
      lightComponents: this.gF,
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
        shaderProgram: this.HE,
        firstTime: firstTimeForShaderProgram,
        args: renderingArg
      });
    }
    if (firstTimeForMaterial) {
      this.yF(gl, material, this.HE);
      WebGLStrategyCommonMethod.setWebGLParameters(this.c, material, gl);
      material._setParametersToGpuWebGL({
        engine: this.c,
        material,
        shaderProgram: this.HE,
        firstTime: firstTimeForMaterial,
        args: renderingArg
      });
    }
    material._setParametersToGpuWebGLPerPrimitive({
      material,
      shaderProgram: this.HE,
      firstTime: firstTimeForMaterial,
      args: renderingArg
    });
    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      if (isVRMainPass) {
        WebGLStrategyCommonMethod.setVRViewport(this.c, renderPass, displayIdx);
      }
      this.xF(renderPass, displayIdx, isVRMainPass);
      this.BF(gl, this.HE);
      this.CF(gl, this.HE);
      if (this.HE.vrState != null && isVRMainPass && displayCount > 1) {
        const vrState = this.c.globalDataRepository.getValue("vrState", 0);
        vrState._v[0] = isVRMainPass ? 1 : 0;
        vrState._v[1] = displayIdx;
        this.HE._gl.uniform2iv(this.HE.vrState, vrState._v);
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
    this.OE = shaderProgramUid;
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
  CF(gl, shaderProgram) {
    const program = shaderProgram;
    const location = program.lightClusterView;
    if (location == null) {
      return;
    }
    const cameraSid = this.KE._v[WellKnownComponentTIDs.CameraComponentTID];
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
  BF(gl, shaderProgram) {
    const values = this.KE._v;
    let lastValues = this.iF;
    if (this.hF === shaderProgram && lastValues != null && lastValues.length === values.length) {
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
      this.iF = lastValues;
    }
    lastValues.set(values);
    this.hF = shaderProgram;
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
    if (program.ZF === void 0) {
      program.VE = gl.getUniformLocation(
        shaderProgram,
        "u_instanceSidDataTextureIndex"
      );
      program.dF = gl.getUniformLocation(
        shaderProgram,
        "u_instanceRemapDataTextureIndex"
      );
      program.WE = gl.getUniformLocation(shaderProgram, "u_instanceRemapIdentity");
      program.ZF = null;
    }
    if (program.VE != null) {
      gl.uniform1i(program.VE, this.QE);
      program.FF = this.QE;
    }
    if (program.dF != null) {
      gl.uniform1i(program.dF, this.RE);
      program.GF = this.RE;
    }
    if (program.WE != null) {
      gl.uniform1i(program.WE, this.ME);
      program.HF = this.ME;
    }
  }
  /**
   * Keeps the data-texture base indices of the instance tables in sync with the
   * current texture layout. The indices change when the data texture is recreated
   * (e.g. the instance slot capacity grew) while the same program stays bound.
   */
  EF(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.VE == null) {
      return;
    }
    const sidBase = this.QE;
    if (program.FF !== sidBase) {
      gl.uniform1i(program.VE, sidBase);
      program.FF = sidBase;
    }
    const remapBase = this.RE;
    if (program.GF !== remapBase) {
      gl.uniform1i(program.dF, remapBase);
      program.GF = remapBase;
    }
  }
  /**
   * Keeps the remap-identity uniform in sync with the current render pass. The culling
   * state can change between passes while the same shader program stays bound, so this
   * is checked before every draw (a cheap property comparison when unchanged).
   */
  DF(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.WE == null) {
      return;
    }
    const identity = this.ME;
    if (program.HF === identity) {
      return;
    }
    gl.uniform1i(program.WE, identity);
    program.HF = identity;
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
    if (this.LE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.LE);
      this.LE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.IE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.IE);
      this.IE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.JE !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.JE);
      this.JE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }
  // $render(): void {}
};
export {
  WebGLStrategyWebGL2
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMU3RyYXRlZ3lXZWJHTDIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IEFuaW1hdGlvbkNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9BbmltYXRpb24vQW5pbWF0aW9uQ29tcG9uZW50JztcbmltcG9ydCB7IEJsZW5kU2hhcGVDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQmxlbmRTaGFwZS9CbGVuZFNoYXBlQ29tcG9uZW50JztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhQ29udHJvbGxlci9DYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQnO1xuaW1wb3J0IHsgTGlnaHRDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoL01lc2hDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaFJlbmRlcmVyQ29tcG9uZW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9NZXNoUmVuZGVyZXJDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgVHJhbnNmb3JtQ29tcG9uZW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL1RyYW5zZm9ybS9UcmFuc2Zvcm1Db21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9XZWxsS25vd25Db21wb25lbnRUSURzJztcbmltcG9ydCB7IENvbXBvbmVudCwgdHlwZSBNZW1iZXJJbmZvIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFBpeGVsRm9ybWF0IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9QaXhlbEZvcm1hdCc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc05hbWUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljcyc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljc0luZm8nO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSwgdHlwZSBTaGFkZXJUeXBlRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBUZXh0dXJlRm9ybWF0IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9UZXh0dXJlRm9ybWF0JztcbmltcG9ydCB7IFZlcnRleEF0dHJpYnV0ZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB0eXBlIHsgTWVzaCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZ2VvbWV0cnkvTWVzaCc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IFZlY3RvcjIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvVmVjdG9yMic7XG5pbXBvcnQgdHlwZSB7IFZlY3Rvck4gfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvVmVjdG9yTic7XG5pbXBvcnQgdHlwZSB7IEFjY2Vzc29yIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHR5cGUgeyBCdWZmZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBDR0FQSVN0cmF0ZWd5IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVN0cmF0ZWd5JztcbmltcG9ydCB7IHN1YnRyYWN0Qnl0ZVJhbmdlcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvbGlnaHRDbHVzdGVyL0xpZ2h0Q2x1c3RlckxheW91dCc7XG5pbXBvcnQgeyBpc1NraXBEcmF3aW5nIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJpbmdDb21tb25NZXRob2RzJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7XG4gIEJ5dGUsXG4gIENHQVBJUmVzb3VyY2VIYW5kbGUsXG4gIENvdW50LFxuICBJbmRleCxcbiAgSW5kZXhPZjRCeXRlcyxcbiAgSW5kZXhPZjE2Qnl0ZXMsXG4gIFByaW1pdGl2ZVVJRCxcbiAgV2ViR0xSZXNvdXJjZUhhbmRsZSxcbn0gZnJvbSAnLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBJbnN0YW5jZVNpZFRhYmxlIH0gZnJvbSAnLi9JbnN0YW5jZVNpZFRhYmxlJztcbmltcG9ydCB7XG4gIHR5cGUgRGVmZXJyZWRNdWx0aURyYXcsXG4gIGdldE11bHRpRHJhd1N0YXRlS2V5SWQsXG4gIGdldFByaW1pdGl2ZU1lc2hSZW5kZXJlckZpbmdlclByaW50SWQsXG4gIHR5cGUgTXVsdGlEcmF3UnVuUGxhbixcbiAgcGxhbk11bHRpRHJhd1J1bnNJbnRvLFxufSBmcm9tICcuL011bHRpRHJhdyc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlcmluZ0FyZ1dlYkdMIH0gZnJvbSAnLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdMQ29udGV4dFdyYXBwZXIgfSBmcm9tICcuL1dlYkdMQ29udGV4dFdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBTaGFkZXJTb3VyY2VzLCBXZWJHTFN0cmF0ZWd5IH0gZnJvbSAnLi9XZWJHTFN0cmF0ZWd5JztcbmltcG9ydCBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLCB7IHNldHVwU2hhZGVyUHJvZ3JhbSB9IGZyb20gJy4vV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZCc7XG5cbmRlY2xhcmUgY29uc3Qgc3BlY3RvcjogYW55O1xuXG4vKipcbiAqIFdlYkdMIHJlbmRlcmluZyBzdHJhdGVneSBpbXBsZW1lbnRhdGlvbiB0aGF0IHVzZXMgZGF0YSB0ZXh0dXJlcyBmb3Igc3RvcmluZyBzaGFkZXIgZGF0YS5cbiAqIFRoaXMgc3RyYXRlZ3kgc3RvcmVzIHVuaWZvcm0gZGF0YSBpbiB0ZXh0dXJlcyByYXRoZXIgdGhhbiB0cmFkaXRpb25hbCB1bmlmb3JtIHZhcmlhYmxlcyxcbiAqIGVuYWJsaW5nIHN1cHBvcnQgZm9yIGxhcmdlciBhbW91bnRzIG9mIGluc3RhbmNlIGRhdGEgYW5kIG1vcmUgZWZmaWNpZW50IGJhdGNoIHJlbmRlcmluZy5cbiAqXG4gKiBAcmVtYXJrc1xuICogVGhpcyBjbGFzcyBpbXBsZW1lbnRzIGJvdGggQ0dBUElTdHJhdGVneSBhbmQgV2ViR0xTdHJhdGVneSBpbnRlcmZhY2VzLCBwcm92aWRpbmdcbiAqIGEgY29tcGxldGUgcmVuZGVyaW5nIHBpcGVsaW5lIGZvciBXZWJHTCB3aXRoIGRhdGEgdGV4dHVyZSBvcHRpbWl6YXRpb24uXG4gKiBUaGUgc3RyYXRlZ3kgaXMgcGFydGljdWxhcmx5IHVzZWZ1bCBmb3IgcmVuZGVyaW5nIG1hbnkgaW5zdGFuY2VzIHdpdGggdW5pcXVlIHByb3BlcnRpZXMuXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHTFN0cmF0ZWd5V2ViR0wyIGltcGxlbWVudHMgQ0dBUElTdHJhdGVneSwgV2ViR0xTdHJhdGVneSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX2RhdGFUZXh0dXJlVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19kYXRhVUJPVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19sYXN0U2hhZGVyOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19sYXN0TWF0ZXJpYWw/OiBXZWFrUmVmPE1hdGVyaWFsPjtcbiAgcHJpdmF0ZSBfX2xhc3RNYXRlcmlhbFN0YXRlVmVyc2lvbiA9IC0xO1xuICBwcml2YXRlIF9fc2hhZGVyUHJvZ3JhbT86IFdlYkdMUHJvZ3JhbTtcbiAgcHJpdmF0ZSBfX2xhc3RSZW5kZXJQYXNzVGlja0NvdW50ID0gLTE7XG4gIC8qKlxuICAgKiAxIHdoZW4gZXZlcnkgbWVzaCBkcmF3biBpbiB0aGUgY3VycmVudCBwYXNzIHNob3dzIGFsbCBvZiBpdHMgaW5zdGFuY2VzLCB3aGljaCBsZXRzIHRoZVxuICAgKiB2ZXJ0ZXggc2hhZGVyIHNraXAgdGhlIHJlbWFwIHRleHR1cmUgZmV0Y2ggYW5kIHJlYWQgdGhlIFNJRCB0ZXhlbCBkaXJlY3RseS5cbiAgICovXG4gIHByaXZhdGUgX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkgPSAxO1xuICAvKiogUmV1c2VkIG51bWVyaWMgcnVuIHBsYW4gb2YgdGhlIGN1cnJlbnQgYnVja2V0IChubyBwZXItZnJhbWUgYWxsb2NhdGlvbikuICovXG4gIHByaXZhdGUgX19ydW5QbGFuOiBNdWx0aURyYXdSdW5QbGFuID0ge1xuICAgIHN0YXJ0czogbmV3IEludDMyQXJyYXkoMCksXG4gICAgY291bnRzOiBuZXcgSW50MzJBcnJheSgwKSxcbiAgICBrZXlzOiBuZXcgSW50MzJBcnJheSgwKSxcbiAgICBjb3VudDogMCxcbiAgfTtcbiAgLyoqIExheW91dCBvZiB0aGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgcmVnaW9ucyBpbnNpZGUgdGhlIGRhdGEgdGV4dHVyZS4gKi9cbiAgcHJpdmF0ZSBfX2RhdGFUZXh0dXJlV2lkdGggPSAwO1xuICBwcml2YXRlIF9faW5zdGFuY2VTaWRCYXNlUm93ID0gMDtcbiAgcHJpdmF0ZSBfX2luc3RhbmNlUmVtYXBCYXNlUm93ID0gMDtcbiAgcHJpdmF0ZSBfX2luc3RhbmNlU2lkQmFzZVZlYzQgPSAwO1xuICBwcml2YXRlIF9faW5zdGFuY2VSZW1hcEJhc2VWZWM0ID0gMDtcbiAgcHJpdmF0ZSBfX2luc3RhbmNlU2lkQ2FwYWNpdHkgPSAwO1xuICBwcml2YXRlIF9fbGlnaHRDb21wb25lbnRzPzogTGlnaHRDb21wb25lbnRbXTtcbiAgcHJpdmF0ZSBfX2N1cnJlbnRDb21wb25lbnRTSURzPzogVmVjdG9yTjtcbiAgLyoqIFByb2dyYW0gYW5kIHZhbHVlcyBvZiB0aGUgbGFzdCBjdXJyZW50Q29tcG9uZW50U0lEcyB1cGxvYWQsIHVzZWQgdG8gc2tpcCByZWR1bmRhbnQgdXBsb2Fkcy4gKi9cbiAgcHJpdmF0ZSBfX2xhc3RDb21wb25lbnRTSURzUHJvZ3JhbT86IFdlYkdMUHJvZ3JhbTtcbiAgcHJpdmF0ZSBfX2xhc3RVcGxvYWRlZENvbXBvbmVudFNJRHM/OiBGbG9hdDMyQXJyYXk7XG4gIHB1YmxpYyBfdG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YSA9IDA7XG4gIC8qKlxuICAgKiBUb3RhbCBieXRlIGxlbmd0aCBvZiB0aGUgR1BVVmVydGV4RGF0YSAobW9ycGggdGFyZ2V0KSBidWZmZXJzIHRoYXQgdGhlIGN1cnJlbnQgZGF0YSB0ZXh0dXJlXG4gICAqIGNvbnRhaW5zLiBUaGV5IGFyZSBhcHBlbmRlZCBhZnRlciB0aGUgaW5zdGFuY2UgZGF0YSwgc28gdGhlIHRleHR1cmUgaGFzIHRvIGJlIHJlY3JlYXRlZCB3aGVuXG4gICAqIGEgbWVzaCBzZXR1cCBhZGRzIG5ldyBvbmVzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2RhdGFUZXh0dXJlTW9ycGhEYXRhQnl0ZUxlbmd0aCA9IDA7XG5cbiAgcHJpdmF0ZSBfX3VuaWZvcm1Nb3JwaE9mZnNldHNUeXBlZEFycmF5PzogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX191bmlmb3JtTW9ycGhXZWlnaHRzVHlwZWRBcnJheT86IEZsb2F0MzJBcnJheTtcbiAgcHJpdmF0ZSBfX2lzUHJldmlvdXNNb3JwaFdlaWdodHNTZXR0bGVkID0gdHJ1ZTtcbiAgcHJpdmF0ZSBfX2xhc3RCbGVuZFNoYXBlQ29tcG9uZW50c1VwZGF0ZUNvdW50Rm9yV2VpZ2h0cyA9IC0xO1xuICBwcml2YXRlIF9fbGFzdE1vcnBoTWF4SW5kZXggPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0VG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YSA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0R3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQgPSAtMTtcblxuICBwcml2YXRlIF9fbGFzdE1vcnBoT2Zmc2V0c1VuaWZvcm1EYXRhU2l6ZSA9IC0xO1xuICBwcml2YXRlIF9fbGFzdE1vcnBoV2VpZ2h0c1VuaWZvcm1EYXRhU2l6ZSA9IC0xO1xuICBwcml2YXRlIF9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzID0gLTE7XG5cbiAgLyoqXG4gICAqIFByaXZhdGUgY29uc3RydWN0b3IgdG8gZW5mb3JjZSBzaW5nbGV0b24gcGF0dGVybi5cbiAgICogSW1tZWRpYXRlbHkgaW5pdGlhbGl6ZXMgX19jdXJyZW50Q29tcG9uZW50U0lEcyBmcm9tIHRoZSBlbmdpbmUncyBHbG9iYWxEYXRhUmVwb3NpdG9yeVxuICAgKiB0byBhdm9pZCBudWxsIHJlZmVyZW5jZSBlcnJvcnMgZHVyaW5nIHJlbmRlcmluZy5cbiAgICovXG4gIHByaXZhdGUgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIC8vIEluaXRpYWxpemUgX19jdXJyZW50Q29tcG9uZW50U0lEcyBpbW1lZGlhdGVseSB0byBwcmV2ZW50IG51bGwgcmVmZXJlbmNlIGVycm9yc1xuICAgIC8vIFRoaXMgbXVzdCBiZSBkb25lIGFmdGVyIEdsb2JhbERhdGFSZXBvc2l0b3J5LmluaXRpYWxpemUoKSBoYXMgYmVlbiBjYWxsZWQgaW4gRW5naW5lLmluaXQoKVxuICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyA9IHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ2N1cnJlbnRDb21wb25lbnRTSURzJywgMCk7XG4gIH1cblxuICAvKipcbiAgICogbWV0aG9kIGRlZmluaXRpb25zIGZvciBjb21wb25lbnQgZGF0YSBhY2Nlc3MgZm9yIGRhdGEgdGV4dHVyZS1iYXNlZCByZW5kZXJpbmcuXG4gICAqIFByb3ZpZGVzIEdMU0wgZnVuY3Rpb25zIGZvciBhY2Nlc3NpbmcgY29tcG9uZW50IGRhdGEgdGhyb3VnaCBkYXRhIHRleHR1cmVzLlxuICAgKiBAcGFyYW0gc2hhZGVyVHlwZSAtIFRoZSBzaGFkZXIgdHlwZSAoVmVydGV4U2hhZGVyIG9yIFBpeGVsU2hhZGVyKVxuICAgKiBAcmV0dXJucyBHTFNMIHNoYWRlciBjb2RlIHN0cmluZyBmb3IgdGhlIGNvbXBvbmVudCBkYXRhIGFjY2VzcyBtZXRob2QgZGVmaW5pdGlvbnNcbiAgICovXG4gIHN0YXRpYyBfX2dldENvbXBvbmVudERhdGFBY2Nlc3NNZXRob2REZWZpbml0aW9uc19kYXRhVGV4dHVyZShlbmdpbmU6IEVuZ2luZSwgc2hhZGVyVHlwZTogU2hhZGVyVHlwZUVudW0pIHtcbiAgICBsZXQgc3RyID0gJyc7XG4gICAgY29uc3QgbWVtYmVySW5mbyA9IENvbXBvbmVudC5nZXRNZW1iZXJJbmZvKGVuZ2luZSk7XG4gICAgbWVtYmVySW5mby5mb3JFYWNoKChtYXBNZW1iZXJOYW1lTWVtYmVySW5mbywgY29tcG9uZW50Q2xhc3MpID0+IHtcbiAgICAgIG1hcE1lbWJlck5hbWVNZW1iZXJJbmZvLmZvckVhY2goKG1lbWJlckluZm8sIG1lbWJlck5hbWUpID0+IHtcbiAgICAgICAgaWYgKG1lbWJlckluZm8uc2hhZGVyVHlwZSAhPT0gc2hhZGVyVHlwZSAmJiBtZW1iZXJJbmZvLnNoYWRlclR5cGUgIT09IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIpIHtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3ID0gQ29tcG9uZW50LmdldENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyhlbmdpbmUpLmdldChjb21wb25lbnRDbGFzcykgPz8gMTtcbiAgICAgICAgaWYgKENvbXBvc2l0aW9uVHlwZS5pc0FycmF5KG1lbWJlckluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgICAgIHByb2Nlc3NGb3JBcnJheVR5cGUobWVtYmVySW5mbywgY29tcG9uZW50Q2xhc3MsIG1lbWJlck5hbWUsIGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgcHJvY2Vzc0Zvck5vbkFycmF5VHlwZShtZW1iZXJJbmZvLCBjb21wb25lbnRDbGFzcywgbWVtYmVyTmFtZSwgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3KTtcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gc3RyO1xuXG4gICAgZnVuY3Rpb24gcHJvY2Vzc0ZvckFycmF5VHlwZShcbiAgICAgIG1lbWJlckluZm86IE1lbWJlckluZm8sXG4gICAgICBjb21wb25lbnRDbGFzczogdHlwZW9mIENvbXBvbmVudCxcbiAgICAgIG1lbWJlck5hbWU6IHN0cmluZyxcbiAgICAgIGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldzogbnVtYmVyXG4gICAgKSB7XG4gICAgICBsZXQgdHlwZVN0ciA9ICcnO1xuICAgICAgbGV0IGZldGNoVHlwZVN0ciA9ICcnO1xuICAgICAgc3dpdGNoIChtZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZSkge1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWM0QXJyYXk6XG4gICAgICAgICAgdHlwZVN0ciA9ICd2ZWM0JztcbiAgICAgICAgICBmZXRjaFR5cGVTdHIgPSAnZmV0Y2hWZWM0JztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0NEFycmF5OlxuICAgICAgICAgIHR5cGVTdHIgPSAnbWF0NCc7XG4gICAgICAgICAgZmV0Y2hUeXBlU3RyID0gJ2ZldGNoTWF0NCc7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDR4M0FycmF5OlxuICAgICAgICAgIHR5cGVTdHIgPSAnbWF0NHgzJztcbiAgICAgICAgICBmZXRjaFR5cGVTdHIgPSAnZmV0Y2hNYXQ0eDMnO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgVW5zdXBwb3J0ZWQgY29tcG9zaXRpb24gdHlwZTogJHttZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZS5zdHJ9YCk7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHZlYzRTaXplT2ZQcm9wZXJ0eTogSW5kZXhPZjE2Qnl0ZXMgPSBtZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZS5nZXRWZWM0U2l6ZU9mUHJvcGVydHkoKTtcblxuICAgICAgaWYgKG1lbWJlckluZm8uaXNWYXJpYWJsZUxlbmd0aCA9PT0gdHJ1ZSkge1xuICAgICAgICAvLyBFYWNoIGluc3RhbmNlIGhhcyBpdHMgb3duIGNodW5rLiBJdHMgbG9jYXRpb24gaXMgc3RvcmVkIGluIHRoZSBgJHttZW1iZXJOYW1lfUxvY2F0aW9uYCBtZW1iZXIsXG4gICAgICAgIC8vIHdob3NlIGdldHRlciBpcyBnZW5lcmF0ZWQgYmVmb3JlIHRoaXMgb25lIChpdCBpcyByZWdpc3RlcmVkIGJlZm9yZSB0aGUgdmFyaWFibGUtbGVuZ3RoIG1lbWJlcikuXG4gICAgICAgIGNvbnN0IHJhZGl4ID0gQ29tcG9uZW50Ll92YXJpYWJsZUxlbmd0aExvY2F0aW9uUmFkaXg7XG4gICAgICAgIHN0ciArPSBgXG4gICR7dHlwZVN0cn0gZ2V0XyR7bWVtYmVyTmFtZX0odWludCBpbnN0YW5jZUlkLCB1aW50IGlkeE9mQXJyYXkpIHtcbiAgICB2ZWM0IGxvY2F0aW9uID0gZ2V0XyR7Q29tcG9uZW50Ll9nZXRWYXJpYWJsZUxlbmd0aExvY2F0aW9uTWVtYmVyTmFtZShtZW1iZXJOYW1lKX0oaW5zdGFuY2VJZCk7XG4gICAgaW50IGluZGV4ID0gaW50KGxvY2F0aW9uLngpICogJHtyYWRpeH0gKyBpbnQobG9jYXRpb24ueSkgKyAke3ZlYzRTaXplT2ZQcm9wZXJ0eX0gKiBpbnQoaWR4T2ZBcnJheSk7XG4gICAgJHt0eXBlU3RyfSB2YWx1ZSA9ICR7ZmV0Y2hUeXBlU3RyfShpbmRleCk7XG4gICAgcmV0dXJuIHZhbHVlO1xuICB9XG5gO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGxvY2F0aW9uT2Zmc2V0c192ZWM0X2lkeCA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoXG4gICAgICAgIGVuZ2luZSxcbiAgICAgICAgY29tcG9uZW50Q2xhc3MsXG4gICAgICAgIG1lbWJlck5hbWVcbiAgICAgICk7XG4gICAgICBjb25zdCBhcnJheUxlbmd0aE1hcCA9IENvbXBvbmVudC5nZXRBcnJheUxlbmd0aE9mTWVtYmVyKGVuZ2luZSkuZ2V0KGNvbXBvbmVudENsYXNzKSA/PyBuZXcgTWFwPHN0cmluZywgbnVtYmVyPigpO1xuICAgICAgY29uc3QgYXJyYXlMZW5ndGggPSBhcnJheUxlbmd0aE1hcC5nZXQobWVtYmVyTmFtZSkgPz8gMDtcbiAgICAgIGNvbnN0IGFycmF5TGVuZ3RoU3RyID0gYGludCBhcnJheUxlbmd0aCA9ICR7YXJyYXlMZW5ndGh9O2A7XG4gICAgICAvLyBUaGUgb2Zmc2V0cyBvZiB0aGUgYnVmZmVyIHZpZXdzIGFyZSBhIGNvbXBpbGUtdGltZSBjb25zdGFudC4gVGhleSBtdXN0IGJlIGRlY2xhcmVkIGF0IGdsb2JhbCBzY29wZTogYSBsb2NhbFxuICAgICAgLy8gYXJyYXkgaW5pdGlhbGl6ZXIgcnVucyBvbiBldmVyeSBjYWxsLCB3aGljaCBpcyBleHBlbnNpdmUgd2hlbiBhIHNjZW5lIGhhcyBtYW55IGNvbXBvbmVudHMgb2YgdGhlIGNsYXNzXG4gICAgICAvLyAodGhlIHRhYmxlIGhhcyBvbmUgZW50cnkgcGVyIGJ1ZmZlciB2aWV3LCBpLmUuIHBlciBjYW1lcmEgZm9yIGNhbWVyYUNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyAxKS5cbiAgICAgIGNvbnN0IGluZGljZXNOYW1lID0gYHJuSW5kaWNlc18ke21lbWJlck5hbWV9YDtcbiAgICAgIGNvbnN0IGluZGV4U3RyID0gYGludCBpbmRleCA9ICR7aW5kaWNlc05hbWV9W2luc3RhbmNlSWRPZkJ1ZmZlclZpZXdzXSArIGludChpbnN0YW5jZUlkSW5CdWZmZXJWaWV3KSAqICR7dmVjNFNpemVPZlByb3BlcnR5fSAqIGFycmF5TGVuZ3RoICsgJHt2ZWM0U2l6ZU9mUHJvcGVydHl9ICogaW50KGlkeE9mQXJyYXkpO2A7IC8vIHZlYzRfaWR4XG4gICAgICBsZXQgY29udmVyc2lvblN0ciA9ICcnO1xuICAgICAgaWYgKG1lbWJlckluZm8uY29udmVydFRvQm9vbCkge1xuICAgICAgICBjb252ZXJzaW9uU3RyID0gJ3JldHVybiAodmFsdWUgPiAwLjUpID8gdHJ1ZSA6IGZhbHNlOyc7XG4gICAgICB9XG4gICAgICBzdHIgKz0gYFxuICBjb25zdCBpbnQgJHtpbmRpY2VzTmFtZX1bJHtsb2NhdGlvbk9mZnNldHNfdmVjNF9pZHgubGVuZ3RofV0gPSBpbnRbJHtsb2NhdGlvbk9mZnNldHNfdmVjNF9pZHgubGVuZ3RofV0oJHtsb2NhdGlvbk9mZnNldHNfdmVjNF9pZHguam9pbignLCAnKX0pO1xuICAke21lbWJlckluZm8uY29udmVydFRvQm9vbCA/ICdib29sJyA6IHR5cGVTdHJ9IGdldF8ke21lbWJlck5hbWV9KHVpbnQgaW5zdGFuY2VJZCwgdWludCBpZHhPZkFycmF5KSB7XG4gICAgdWludCBpbnN0YW5jZUlkT2ZCdWZmZXJWaWV3cyA9IGluc3RhbmNlSWQgLyAke2NvbXBvbmVudENvdW50UGVyQnVmZmVyVmlld311O1xuICAgIHVpbnQgaW5zdGFuY2VJZEluQnVmZmVyVmlldyA9IGluc3RhbmNlSWQgJSAke2NvbXBvbmVudENvdW50UGVyQnVmZmVyVmlld311O1xuICAgICR7YXJyYXlMZW5ndGhTdHJ9XG4gICAgJHtpbmRleFN0cn1cbiAgICAke3R5cGVTdHJ9IHZhbHVlID0gJHtmZXRjaFR5cGVTdHJ9KGluZGV4KTtcbiAgICAke21lbWJlckluZm8uY29udmVydFRvQm9vbCA/IGNvbnZlcnNpb25TdHIgOiAncmV0dXJuIHZhbHVlOyd9XG4gIH1cbmA7XG4gICAgfVxuICAgIGZ1bmN0aW9uIHByb2Nlc3NGb3JOb25BcnJheVR5cGUoXG4gICAgICBtZW1iZXJJbmZvOiBNZW1iZXJJbmZvLFxuICAgICAgY29tcG9uZW50Q2xhc3M6IHR5cGVvZiBDb21wb25lbnQsXG4gICAgICBtZW1iZXJOYW1lOiBzdHJpbmcsXG4gICAgICBjb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXc6IG51bWJlclxuICAgICkge1xuICAgICAgbGV0IHR5cGVTdHIgPSAnJztcbiAgICAgIGxldCBmZXRjaFR5cGVTdHIgPSAnJztcbiAgICAgIHN3aXRjaCAobWVtYmVySW5mby5jb21wb3NpdGlvblR5cGUpIHtcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0NDpcbiAgICAgICAgICB0eXBlU3RyID0gJ21hdDQnO1xuICAgICAgICAgIGZldGNoVHlwZVN0ciA9ICdmZXRjaE1hdDQnO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQzOlxuICAgICAgICAgIHR5cGVTdHIgPSAnbWF0Myc7XG4gICAgICAgICAgZmV0Y2hUeXBlU3RyID0gJ2ZldGNoTWF0M05vMTZCeXRlc0FsaWduZWQnO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWM0OlxuICAgICAgICAgIHR5cGVTdHIgPSAndmVjNCc7XG4gICAgICAgICAgZmV0Y2hUeXBlU3RyID0gJ2ZldGNoVmVjNCc7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzM6XG4gICAgICAgICAgdHlwZVN0ciA9ICd2ZWMzJztcbiAgICAgICAgICBmZXRjaFR5cGVTdHIgPSAnZmV0Y2hWZWMzTm8xNkJ5dGVzQWxpZ25lZCc7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlNjYWxhcjpcbiAgICAgICAgICB0eXBlU3RyID0gJ2Zsb2F0JztcbiAgICAgICAgICBmZXRjaFR5cGVTdHIgPSAnZmV0Y2hTY2FsYXJObzE2Qnl0ZXNBbGlnbmVkJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgZGVmYXVsdDpcbiAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYFVuc3VwcG9ydGVkIGNvbXBvc2l0aW9uIHR5cGU6ICR7bWVtYmVySW5mby5jb21wb3NpdGlvblR5cGUuc3RyfWApO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBsb2NhdGlvbk9mZnNldHNfdmVjNF9pZHggPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KFxuICAgICAgICBlbmdpbmUsXG4gICAgICAgIGNvbXBvbmVudENsYXNzLFxuICAgICAgICBtZW1iZXJOYW1lXG4gICAgICApO1xuICAgICAgY29uc3QgaW5kaWNlc05hbWUgPSBgcm5JbmRpY2VzXyR7bWVtYmVyTmFtZX1gO1xuICAgICAgbGV0IGluZGV4U3RyID0gJyc7XG4gICAgICBzd2l0Y2ggKG1lbWJlckluZm8uY29tcG9zaXRpb25UeXBlKSB7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDQ6XG4gICAgICAgICAgaW5kZXhTdHIgPSBgaW50IGluZGV4ID0gJHtpbmRpY2VzTmFtZX1baW5zdGFuY2VJZE9mQnVmZmVyVmlld3NdICsgNCAqIGludChpbnN0YW5jZUlkSW5CdWZmZXJWaWV3KTtgOyAvLyB2ZWM0X2lkeFxuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQzOlxuICAgICAgICAgIGluZGV4U3RyID0gYGludCBpbmRleCA9ICR7aW5kaWNlc05hbWV9W2luc3RhbmNlSWRPZkJ1ZmZlclZpZXdzXSAqIDQgKyA5ICogaW50KGluc3RhbmNlSWRJbkJ1ZmZlclZpZXcpO2A7IC8vIHNjYWxhcl9pZHhcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjNDpcbiAgICAgICAgICBpbmRleFN0ciA9IGBpbnQgaW5kZXggPSAke2luZGljZXNOYW1lfVtpbnN0YW5jZUlkT2ZCdWZmZXJWaWV3c10gKyAxICogaW50KGluc3RhbmNlSWRJbkJ1ZmZlclZpZXcpO2A7IC8vIHZlYzRfaWR4XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzM6XG4gICAgICAgICAgaW5kZXhTdHIgPSBgaW50IGluZGV4ID0gJHtpbmRpY2VzTmFtZX1baW5zdGFuY2VJZE9mQnVmZmVyVmlld3NdICogNCArIDMgKiBpbnQoaW5zdGFuY2VJZEluQnVmZmVyVmlldyk7YDsgLy8gc2NhbGFyX2lkeFxuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5TY2FsYXI6XG4gICAgICAgICAgaW5kZXhTdHIgPSBgaW50IGluZGV4ID0gJHtpbmRpY2VzTmFtZX1baW5zdGFuY2VJZE9mQnVmZmVyVmlld3NdICogNCArIDEgKiBpbnQoaW5zdGFuY2VJZEluQnVmZmVyVmlldyk7YDsgLy8gc2NhbGFyX2lkeFxuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgVW5zdXBwb3J0ZWQgY29tcG9zaXRpb24gdHlwZTogJHttZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZS5zdHJ9YCk7XG4gICAgICB9XG4gICAgICBsZXQgY29udmVyc2lvblN0ciA9ICcnO1xuICAgICAgaWYgKG1lbWJlckluZm8uY29udmVydFRvQm9vbCkge1xuICAgICAgICBjb252ZXJzaW9uU3RyID0gJ3JldHVybiAodmFsdWUgPiAwLjUpID8gdHJ1ZSA6IGZhbHNlOyc7XG4gICAgICB9XG4gICAgICAvLyBHbG9iYWwgY29uc3QsIGZvciB0aGUgc2FtZSByZWFzb24gYXMgaW4gcHJvY2Vzc0ZvckFycmF5VHlwZS5cbiAgICAgIHN0ciArPSBgXG4gIGNvbnN0IGludCAke2luZGljZXNOYW1lfVske2xvY2F0aW9uT2Zmc2V0c192ZWM0X2lkeC5sZW5ndGh9XSA9IGludFske2xvY2F0aW9uT2Zmc2V0c192ZWM0X2lkeC5sZW5ndGh9XSgke2xvY2F0aW9uT2Zmc2V0c192ZWM0X2lkeC5qb2luKCcsICcpfSk7XG4gICR7bWVtYmVySW5mby5jb252ZXJ0VG9Cb29sID8gJ2Jvb2wnIDogdHlwZVN0cn0gZ2V0XyR7bWVtYmVyTmFtZX0odWludCBpbnN0YW5jZUlkKSB7XG4gICAgdWludCBpbnN0YW5jZUlkT2ZCdWZmZXJWaWV3cyA9IGluc3RhbmNlSWQgLyAke2NvbXBvbmVudENvdW50UGVyQnVmZmVyVmlld311O1xuICAgIHVpbnQgaW5zdGFuY2VJZEluQnVmZmVyVmlldyA9IGluc3RhbmNlSWQgJSAke2NvbXBvbmVudENvdW50UGVyQnVmZmVyVmlld311O1xuICAgICR7aW5kZXhTdHJ9XG4gICAgJHt0eXBlU3RyfSB2YWx1ZSA9ICR7ZmV0Y2hUeXBlU3RyfShpbmRleCk7XG4gICAgJHttZW1iZXJJbmZvLmNvbnZlcnRUb0Jvb2wgPyBjb252ZXJzaW9uU3RyIDogJ3JldHVybiB2YWx1ZTsnfVxuICB9XG5gO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0TW9ycGhlZFBvc2l0aW9uR2V0dGVyKGVuZ2luZTogRW5naW5lKTogc3RyaW5nIHtcbiAgICBjb25zdCBtb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVycyA9IFByaW1pdGl2ZS5nZXRNb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVycygpO1xuICAgIGNvbnN0IG1vcnBoVW5pZm9ybURhdGFUYXJnZXROdW1iZXJzU3RyID0gYFxuICAgIGNvbnN0IGludCBybk1vcnBoVW5pZm9ybURhdGFUYXJnZXROdW1iZXJzWyR7bW9ycGhVbmlmb3JtRGF0YVRhcmdldE51bWJlcnMubGVuZ3RofV0gPSBpbnRbJHttb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVycy5sZW5ndGh9XSgke21vcnBoVW5pZm9ybURhdGFUYXJnZXROdW1iZXJzLmpvaW4oJywgJyl9KTtcbiAgICBgO1xuICAgIGNvbnN0IG1vcnBoVW5pZm9ybURhdGFPZmZzZXRzID0gUHJpbWl0aXZlLmdldE1vcnBoVW5pZm9ybURhdGFPZmZzZXRzKCk7XG4gICAgY29uc3QgbW9ycGhVbmlmb3JtRGF0YU9mZnNldHNTdHIgPSBgXG4gICAgY29uc3QgaW50IHJuTW9ycGhVbmlmb3JtRGF0YU9mZnNldHNbJHttb3JwaFVuaWZvcm1EYXRhT2Zmc2V0cy5sZW5ndGh9XSA9IGludFske21vcnBoVW5pZm9ybURhdGFPZmZzZXRzLmxlbmd0aH1dKCR7bW9ycGhVbmlmb3JtRGF0YU9mZnNldHMuam9pbignLCAnKX0pO1xuICAgIGA7XG4gICAgY29uc3QgYmxlbmRTaGFwZVVuaWZvcm1EYXRhT2Zmc2V0cyA9IEJsZW5kU2hhcGVDb21wb25lbnQuZ2V0T2Zmc2V0c0luVW5pZm9ybShlbmdpbmUpO1xuICAgIGNvbnN0IGJsZW5kU2hhcGVVbmlmb3JtRGF0YU9mZnNldHNTdHIgPSBgXG4gICAgY29uc3QgaW50IHJuQmxlbmRTaGFwZVVuaWZvcm1EYXRhT2Zmc2V0c1ske2JsZW5kU2hhcGVVbmlmb3JtRGF0YU9mZnNldHMubGVuZ3RofV0gPSBpbnRbJHtibGVuZFNoYXBlVW5pZm9ybURhdGFPZmZzZXRzLmxlbmd0aH1dKCR7YmxlbmRTaGFwZVVuaWZvcm1EYXRhT2Zmc2V0cy5qb2luKCcsICcpfSk7XG4gICAgYDtcblxuICAgIC8vIFRoZSBtb3JwaGVkIHBvc2l0aW9uIHdpdGggdGhlIHdlaWdodHMgb2YgdGhlIHByZXZpb3VzIGZyYW1lIChtb3Rpb24gdmVjdG9ycyBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nKS5cbiAgICBjb25zdCBwcmV2aW91c01vcnBoZWRQb3NpdGlvblN0ciA9IGVuZ2luZS5faXNQcmV2aW91c01vcnBoV2VpZ2h0c0VuYWJsZWRcbiAgICAgID8gYFxuICAgICAgdmVjMyBnZXRfcHJldmlvdXNNb3JwaGVkUG9zaXRpb24odWludCB2ZXJ0ZXhJZCwgdmVjMyBiYXNlUG9zaXRpb24sIHVpbnQgYmxlbmRTaGFwZUNvbXBvbmVudFNJRCkge1xuICAgICAgICBpbnQgY3VycmVudFByaW1pdGl2ZUlkeCA9IHVfY3VycmVudFByaW1pdGl2ZUlkeDtcbiAgICAgICAgaW50IG9mZnNldEluVW5pZm9ybSA9IHJuTW9ycGhVbmlmb3JtRGF0YU9mZnNldHNbY3VycmVudFByaW1pdGl2ZUlkeF07XG4gICAgICAgIGludCBvZmZzZXRJblVuaWZvcm0yID0gcm5CbGVuZFNoYXBlVW5pZm9ybURhdGFPZmZzZXRzW2JsZW5kU2hhcGVDb21wb25lbnRTSURdICsgJHtCbGVuZFNoYXBlQ29tcG9uZW50Ll9nZXRQcmV2aW91c01vcnBoV2VpZ2h0c09mZnNldChlbmdpbmUpfTtcbiAgICAgICAgdmVjMyBwb3NpdGlvbiA9IGJhc2VQb3NpdGlvbjtcbiAgICAgICAgaW50IHNjYWxhcl9pZHggPSAzICogaW50KHZlcnRleElkKTtcbiAgICAgICAgZm9yIChpbnQgaT0wOyBpPHJuTW9ycGhVbmlmb3JtRGF0YVRhcmdldE51bWJlcnNbY3VycmVudFByaW1pdGl2ZUlkeF07IGkrKykge1xuICAgICAgICAgIGludCBpZHggPSBvZmZzZXRJblVuaWZvcm0gKyBpO1xuICAgICAgICAgIGl2ZWM0IG9mZnNldHMgPSB1bmlmb3JtTW9ycGhPZmZzZXRzLmRhdGFbIGlkeCAvIDRdO1xuICAgICAgICAgIGludCBvZmZzZXRQb3NpdGlvbiA9IG9mZnNldHNbaWR4ICUgNF07XG4gICAgICAgICAgaW50IGJhc2VQb3NJbjRieXRlcyA9IG9mZnNldFBvc2l0aW9uICogNCArIHNjYWxhcl9pZHg7XG4gICAgICAgICAgdmVjMyBhZGRQb3MgPSBmZXRjaFZlYzNObzE2Qnl0ZXNBbGlnbmVkKGJhc2VQb3NJbjRieXRlcyk7XG4gICAgICAgICAgaW50IGlkeDIgPSBvZmZzZXRJblVuaWZvcm0yICsgaTtcbiAgICAgICAgICB2ZWM0IG1vcnBoV2VpZ2h0cyA9IHVuaWZvcm1Nb3JwaFdlaWdodHMuZGF0YVsgaWR4MiAvIDRdO1xuICAgICAgICAgIHBvc2l0aW9uICs9IGFkZFBvcyAqIG1vcnBoV2VpZ2h0c1tpZHgyICUgNF07XG4gICAgICAgIH1cbiAgICAgICAgcmV0dXJuIHBvc2l0aW9uO1xuICAgICAgfWBcbiAgICAgIDogJyc7XG4gICAgY29uc3QgbW9ycGhpbmdTdHIgPSBgXG4gICAgI2lmZGVmIFJOX0lTX1ZFUlRFWF9TSEFERVJcbiAgICAgICNpZmRlZiBSTl9JU19NT1JQSElOR1xuICAgICAgJHttb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVyc1N0cn1cbiAgICAgICR7bW9ycGhVbmlmb3JtRGF0YU9mZnNldHNTdHJ9XG4gICAgICAke2JsZW5kU2hhcGVVbmlmb3JtRGF0YU9mZnNldHNTdHJ9XG4gICAgICB2ZWMzIGdldF9wb3NpdGlvbih1aW50IHZlcnRleElkLCB2ZWMzIGJhc2VQb3NpdGlvbiwgdWludCBibGVuZFNoYXBlQ29tcG9uZW50U0lEKSB7XG4gICAgICAgIGludCBjdXJyZW50UHJpbWl0aXZlSWR4ID0gdV9jdXJyZW50UHJpbWl0aXZlSWR4O1xuICAgICAgICBpbnQgb2Zmc2V0SW5Vbmlmb3JtID0gcm5Nb3JwaFVuaWZvcm1EYXRhT2Zmc2V0c1tjdXJyZW50UHJpbWl0aXZlSWR4XTtcbiAgICAgICAgaW50IG9mZnNldEluVW5pZm9ybTIgPSBybkJsZW5kU2hhcGVVbmlmb3JtRGF0YU9mZnNldHNbYmxlbmRTaGFwZUNvbXBvbmVudFNJRF07XG4gICAgICAgIHZlYzMgcG9zaXRpb24gPSBiYXNlUG9zaXRpb247XG4gICAgICAgIGludCBzY2FsYXJfaWR4ID0gMyAqIGludCh2ZXJ0ZXhJZCk7XG4gICAgICAgIGZvciAoaW50IGk9MDsgaTxybk1vcnBoVW5pZm9ybURhdGFUYXJnZXROdW1iZXJzW2N1cnJlbnRQcmltaXRpdmVJZHhdOyBpKyspIHtcbiAgICAgICAgICBpbnQgaWR4ID0gb2Zmc2V0SW5Vbmlmb3JtICsgaTtcbiAgICAgICAgICBpdmVjNCBvZmZzZXRzID0gdW5pZm9ybU1vcnBoT2Zmc2V0cy5kYXRhWyBpZHggLyA0XTtcbiAgICAgICAgICBpbnQgb2Zmc2V0UG9zaXRpb24gPSBvZmZzZXRzW2lkeCAlIDRdO1xuXG4gICAgICAgICAgaW50IGJhc2VQb3NJbjRieXRlcyA9IG9mZnNldFBvc2l0aW9uICogNCArIHNjYWxhcl9pZHg7XG4gICAgICAgICAgdmVjMyBhZGRQb3MgPSBmZXRjaFZlYzNObzE2Qnl0ZXNBbGlnbmVkKGJhc2VQb3NJbjRieXRlcyk7XG5cbiAgICAgICAgICBpbnQgaWR4MiA9IG9mZnNldEluVW5pZm9ybTIgKyBpO1xuICAgICAgICAgIHZlYzQgbW9ycGhXZWlnaHRzID0gdW5pZm9ybU1vcnBoV2VpZ2h0cy5kYXRhWyBpZHgyIC8gNF07XG4gICAgICAgICAgZmxvYXQgbW9ycGhXZWlnaHQgPSBtb3JwaFdlaWdodHNbaWR4MiAlIDRdO1xuXG4gICAgICAgICAgcG9zaXRpb24gKz0gYWRkUG9zICogbW9ycGhXZWlnaHQ7XG4gICAgICAgIH1cblxuICAgICAgICByZXR1cm4gcG9zaXRpb247XG4gICAgICB9XG4gICAgICAke3ByZXZpb3VzTW9ycGhlZFBvc2l0aW9uU3RyfVxuICAgICAgI2VuZGlmXG4gICAgI2VuZGlmXG4gICAgYDtcblxuICAgIHJldHVybiBtb3JwaGluZ1N0cjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIGEgc2hhZGVyIHByb2dyYW0gZm9yIHRoZSBzcGVjaWZpZWQgbWF0ZXJpYWwgYW5kIHByaW1pdGl2ZS5cbiAgICogVGhpcyBtZXRob2QgY3JlYXRlcyBhbmQgY29uZmlndXJlcyB0aGUgY29tcGxldGUgc2hhZGVyIHByb2dyYW0gaW5jbHVkaW5nXG4gICAqIHVuaWZvcm0gbG9jYXRpb25zIGFuZCBkYXRhIHRleHR1cmUtc3BlY2lmaWMgc2hhZGVyIGRlZmluaXRpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgdGhhdCByZXF1aXJlcyBzaGFkZXIgc2V0dXBcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgZ2VvbWV0cnkgdGhhdCB3aWxsIHVzZSB0aGlzIHNoYWRlclxuICAgKiBAcmV0dXJucyBUaGUgcmVzb3VyY2UgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIG9yIHJldHJpZXZlZCBzaGFkZXIgcHJvZ3JhbVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzOlxuICAgKiAtIENyZWF0aW5nIHRoZSBXZWJHTCBzaGFkZXIgcHJvZ3JhbSB3aXRoIGRhdGEgdGV4dHVyZSBtZXRob2QgZGVmaW5pdGlvbnNcbiAgICogLSBTZXR0aW5nIHVwIGJhc2ljIHVuaWZvcm0gbG9jYXRpb25zIGZvciB0aGUgbWF0ZXJpYWxcbiAgICogLSBDb25maWd1cmluZyBtYXRlcmlhbCBub2RlIHVuaWZvcm0gbG9jYXRpb25zXG4gICAqIC0gU2V0dGluZyB1cCBhZGRpdGlvbmFsIHVuaWZvcm0gbG9jYXRpb25zIGZvciBwb2ludCBzcHJpdGVzXG4gICAqIC0gQ29uZmlndXJpbmcgZGF0YSB0ZXh0dXJlLXNwZWNpZmljIHVuaWZvcm0gbG9jYXRpb25zXG4gICAqL1xuICBwdWJsaWMgc2V0dXBTaGFkZXJGb3JNYXRlcmlhbChtYXRlcmlhbDogTWF0ZXJpYWwsIHByaW1pdGl2ZTogUHJpbWl0aXZlKTogQ0dBUElSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IF9nbHcgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciE7XG5cbiAgICBjb25zdCBbcHJvZ3JhbVVpZCwgbmV3T25lXSA9IG1hdGVyaWFsLl9jcmVhdGVQcm9ncmFtV2ViR0woXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgV2ViR0xTdHJhdGVneVdlYkdMMi5fX2dldENvbXBvbmVudERhdGFBY2Nlc3NNZXRob2REZWZpbml0aW9uc19kYXRhVGV4dHVyZSh0aGlzLl9fZW5naW5lLCBTaGFkZXJUeXBlLlZlcnRleFNoYWRlciksXG4gICAgICBXZWJHTFN0cmF0ZWd5V2ViR0wyLl9fZ2V0Q29tcG9uZW50RGF0YUFjY2Vzc01ldGhvZERlZmluaXRpb25zX2RhdGFUZXh0dXJlKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIpLFxuICAgICAgV2ViR0xTdHJhdGVneVdlYkdMMi5fX2dldFNoYWRlclByb3BlcnR5T2ZHbG9iYWxEYXRhUmVwb3NpdG9yeSxcbiAgICAgIFdlYkdMU3RyYXRlZ3lXZWJHTDIuX19nZXRTaGFkZXJQcm9wZXJ0eU9mTWF0ZXJpYWwsXG4gICAgICBXZWJHTFN0cmF0ZWd5V2ViR0wyLl9fZ2V0TW9ycGhlZFBvc2l0aW9uR2V0dGVyKHRoaXMuX19lbmdpbmUpLFxuICAgICAgcHJpbWl0aXZlXG4gICAgKTtcblxuICAgIGlmIChuZXdPbmUpIHtcbiAgICAgIG1hdGVyaWFsLl9zZXR1cEJhc2ljVW5pZm9ybXNMb2NhdGlvbnMocHJpbWl0aXZlKTtcblxuICAgICAgbWF0ZXJpYWwuX3NldFVuaWZvcm1Mb2NhdGlvbnNPZk1hdGVyaWFsTm9kZXMocHJpbWl0aXZlKTtcblxuICAgICAgbWF0ZXJpYWwuX3NldHVwQWRkaXRpb25hbFVuaWZvcm1Mb2NhdGlvbnMoXG4gICAgICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QuZ2V0UG9pbnRTcHJpdGVTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkoKSxcbiAgICAgICAgcHJpbWl0aXZlXG4gICAgICApO1xuXG4gICAgICB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5Ll9zZXRVbmlmb3JtTG9jYXRpb25zRm9yV2ViR0wyTW9kZU9ubHkobWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpKTtcblxuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuc2V0VW5pZm9ybUJsb2NrQmluZGluZ0Zvck1vcnBoT2Zmc2V0c0FuZFdlaWdodHMoXG4gICAgICAgIHByb2dyYW1VaWQsXG4gICAgICAgIHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkLFxuICAgICAgICB0aGlzLl9fbW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlclVpZFxuICAgICAgKTtcbiAgICB9XG5cbiAgICByZXR1cm4gcHJvZ3JhbVVpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZS1lc3RhYmxpc2hlcyBhIHNoYWRlciBwcm9ncmFtIGZvciBhIG1hdGVyaWFsIHVzaW5nIHVwZGF0ZWQgc2hhZGVyIHNvdXJjZXMuXG4gICAqIFRoaXMgbWV0aG9kIGlzIHR5cGljYWxseSBjYWxsZWQgYnkgZGVidWdnaW5nIHRvb2xzIGxpa2UgU3BlY3Rvci5qcyB3aGVuXG4gICAqIHNoYWRlciBzb3VyY2VzIGFyZSBtb2RpZmllZCBhdCBydW50aW1lIGZvciBpbnNwZWN0aW9uIG9yIGRlYnVnZ2luZy5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHdob3NlIHNoYWRlciBuZWVkcyB0byBiZSByZS1zZXR1cFxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBnZW9tZXRyeSBhc3NvY2lhdGVkIHdpdGggdGhlIHNoYWRlclxuICAgKiBAcGFyYW0gdXBkYXRlZFNoYWRlclNvdXJjZXMgLSBUaGUgbW9kaWZpZWQgc2hhZGVyIHNvdXJjZSBjb2RlXG4gICAqIEBwYXJhbSBvbkVycm9yIC0gQ2FsbGJhY2sgZnVuY3Rpb24gdG8gaGFuZGxlIGNvbXBpbGF0aW9uIG9yIGxpbmtpbmcgZXJyb3JzXG4gICAqIEByZXR1cm5zIFRoZSByZXNvdXJjZSBoYW5kbGUgb2YgdGhlIHVwZGF0ZWQgc2hhZGVyIHByb2dyYW0sIG9yIEludmFsaWRDR0FQSVJlc291cmNlVWlkIG9uIGZhaWx1cmVcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgdGhlIHNhbWUgc2V0dXAgYXMgc2V0dXBTaGFkZXJGb3JNYXRlcmlhbCBidXQgdXNlc1xuICAgKiBleHRlcm5hbGx5IHByb3ZpZGVkIHNoYWRlciBzb3VyY2VzIGluc3RlYWQgb2YgZ2VuZXJhdGluZyB0aGVtLiBJdCdzIHByaW1hcmlseVxuICAgKiB1c2VkIGZvciBkZWJ1Z2dpbmcgd29ya2Zsb3dzIHdoZXJlIHNoYWRlcnMgYXJlIG1vZGlmaWVkIGF0IHJ1bnRpbWUuXG4gICAqL1xuICBwdWJsaWMgX3JlU2V0dXBTaGFkZXJGb3JNYXRlcmlhbEJ5U3BlY3RvcihcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgdXBkYXRlZFNoYWRlclNvdXJjZXM6IFNoYWRlclNvdXJjZXMsXG4gICAgb25FcnJvcjogKG1lc3NhZ2U6IHN0cmluZykgPT4gdm9pZFxuICApOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBbcHJvZ3JhbVVpZCwgbmV3T25lXSA9IG1hdGVyaWFsLl9jcmVhdGVQcm9ncmFtQnlVcGRhdGVkU291cmNlcyh1cGRhdGVkU2hhZGVyU291cmNlcywgcHJpbWl0aXZlLCBvbkVycm9yKTtcbiAgICBpZiAocHJvZ3JhbVVpZCA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIHJldHVybiBwcm9ncmFtVWlkO1xuICAgIH1cblxuICAgIGlmIChuZXdPbmUpIHtcbiAgICAgIG1hdGVyaWFsLl9zZXR1cEJhc2ljVW5pZm9ybXNMb2NhdGlvbnMocHJpbWl0aXZlKTtcblxuICAgICAgbWF0ZXJpYWwuX3NldFVuaWZvcm1Mb2NhdGlvbnNPZk1hdGVyaWFsTm9kZXMocHJpbWl0aXZlKTtcblxuICAgICAgbWF0ZXJpYWwuX3NldHVwQWRkaXRpb25hbFVuaWZvcm1Mb2NhdGlvbnMoXG4gICAgICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QuZ2V0UG9pbnRTcHJpdGVTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkoKSxcbiAgICAgICAgcHJpbWl0aXZlXG4gICAgICApO1xuICAgIH1cblxuICAgIHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuX3NldFVuaWZvcm1Mb2NhdGlvbnNGb3JXZWJHTDJNb2RlT25seShtYXRlcmlhbC5nZXRTaGFkZXJQcm9ncmFtVWlkKHByaW1pdGl2ZSkpO1xuXG4gICAgcmV0dXJuIHByb2dyYW1VaWQ7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIEdMU0wgc2hhZGVyIGNvZGUgZm9yIGFjY2Vzc2luZyBnbG9iYWwgcHJvcGVydGllcy5cbiAgICogVGhpcyBtZXRob2QgY3JlYXRlcyBzaGFkZXIgZnVuY3Rpb25zIHRoYXQgY2FuIGZldGNoIGRhdGEgZnJvbSBlaXRoZXIgZGF0YSB0ZXh0dXJlc1xuICAgKiBvciB1bmlmb3JtIHZhcmlhYmxlcywgZGVwZW5kaW5nIG9uIHRoZSBwcm9wZXJ0eSB0eXBlIGFuZCByZW5kZXJpbmcgY29uZmlndXJhdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIGluZm8gLSBEZXRhaWxlZCBpbmZvcm1hdGlvbiBhYm91dCB0aGUgc2hhZGVyIHNlbWFudGljIHByb3BlcnR5XG4gICAqIEByZXR1cm5zIEdMU0wgc2hhZGVyIGNvZGUgc3RyaW5nIGZvciB0aGUgcHJvcGVydHkgYWNjZXNzb3IgZnVuY3Rpb25cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyBkaWZmZXJlbnQgZGF0YSB0eXBlcyBpbmNsdWRpbmc6XG4gICAqIC0gU2NhbGFycywgdmVjdG9ycywgYW5kIG1hdHJpY2VzIG9mIHZhcmlvdXMgc2l6ZXNcbiAgICogLSBBcnJheSB0eXBlcyB3aXRoIHByb3BlciBpbmRleGluZ1xuICAgKiAtIFRleHR1cmUgc2FtcGxlcnNcbiAgICogLSBQcm9wZXJ0aWVzIHRoYXQgcmVxdWlyZSBleHBsaWNpdCB1bmlmb3JtIHZhcmlhYmxlc1xuICAgKiBUaGUgZ2VuZXJhdGVkIGNvZGUgb3B0aW1pemVzIGRhdGEgYWNjZXNzIGJhc2VkIG9uIHRoZSBwcm9wZXJ0eSBsYXlvdXQgaW4gZGF0YSB0ZXh0dXJlcy5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0U2hhZGVyUHJvcGVydHlPZkdsb2JhbERhdGFSZXBvc2l0b3J5KGVuZ2luZTogRW5naW5lLCBpbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvKSB7XG4gICAgY29uc3QgcmV0dXJuVHlwZSA9IGluZm8uY29tcG9zaXRpb25UeXBlLmdldEdsc2xTdHIoaW5mby5jb21wb25lbnRUeXBlKTtcblxuICAgIGxldCBpbmRleFN0cjogc3RyaW5nO1xuXG4gICAgY29uc3QgaXNUZXh0dXJlID0gQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSk7XG5cbiAgICBjb25zdCBtZXRob2ROYW1lID0gaW5mby5zZW1hbnRpYy5yZXBsYWNlKCcuJywgJ18nKTtcblxuICAgIC8vIGRlZmluaXRpb24gb2YgdW5pZm9ybSB2YXJpYWJsZSBmb3IgdGV4dHVyZSBzYW1wbGVyIG9yIHdoYXQgbXVzdCBiZSBleHBsaWNpdGx5IHVuaWZvcm0gdmFyaWFibClcbiAgICBsZXQgdmFyRGVmID0gJyc7XG4gICAgY29uc3QgdmFyVHlwZSA9IGluZm8uY29tcG9zaXRpb25UeXBlLmdldEdsc2xTdHIoaW5mby5jb21wb25lbnRUeXBlKTtcbiAgICBsZXQgdmFySW5kZXhTdHIgPSAnJztcbiAgICBpZiAoaW5mby5hcnJheUxlbmd0aCkge1xuICAgICAgdmFySW5kZXhTdHIgPSBgWyR7aW5mby5hcnJheUxlbmd0aH1dYDtcbiAgICB9XG4gICAgaWYgKGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSB8fCBpc1RleHR1cmUpIHtcbiAgICAgIHZhckRlZiA9IGAgIHVuaWZvcm0gJHt2YXJUeXBlfSB1XyR7bWV0aG9kTmFtZX0ke3ZhckluZGV4U3RyfTtcXG5gO1xuICAgIH1cblxuICAgIC8vIGlubmVyIGNvbnRlbnRzIG9mICdnZXRfJyBzaGFkZXIgZnVuY3Rpb25cbiAgICBjb25zdCB2ZWM0U2l6ZU9mUHJvcGVydHk6IEluZGV4T2YxNkJ5dGVzID0gaW5mby5jb21wb3NpdGlvblR5cGUuZ2V0VmVjNFNpemVPZlByb3BlcnR5KCk7XG4gICAgLy8gZm9yIG5vbi1gaW5kZXhgIHByb3BlcnR5ICh0aGlzIGlzIGdlbmVyYWwgY2FzZSlcbiAgICBjb25zdCBzY2FsYXJTaXplT2ZQcm9wZXJ0eTogSW5kZXhPZjRCeXRlcyA9IGluZm8uY29tcG9zaXRpb25UeXBlLmdldE51bWJlck9mQ29tcG9uZW50cygpO1xuICAgIGNvbnN0IG9mZnNldE9mUHJvcGVydHk6IEluZGV4T2YxNkJ5dGVzID0gV2ViR0xTdHJhdGVneVdlYkdMMi5nZXRPZmZzZXRPZlByb3BlcnR5T2ZHbG9iYWxEYXRhUmVwb3NpdG9yeShcbiAgICAgIGVuZ2luZSxcbiAgICAgIGluZm8uc2VtYW50aWNcbiAgICApO1xuXG4gICAgaWYgKG9mZnNldE9mUHJvcGVydHkgPT09IC0xKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignQ291bGQgbm90IGdldCB0aGUgbG9jYXRpb24gb2Zmc2V0IG9mIHRoZSBwcm9wZXJ0eS4nKTtcbiAgICB9XG5cbiAgICBsZXQgaW5zdGFuY2VTaXplID0gdmVjNFNpemVPZlByb3BlcnR5O1xuICAgIGluZGV4U3RyID0gYGludCB2ZWM0X2lkeCA9ICR7b2Zmc2V0T2ZQcm9wZXJ0eX0gKyAke2luc3RhbmNlU2l6ZX0gKiBpbnN0YW5jZUlkO1xcbmA7XG4gICAgaWYgKENvbXBvc2l0aW9uVHlwZS5pc0FycmF5KGluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgaW5zdGFuY2VTaXplID0gdmVjNFNpemVPZlByb3BlcnR5ICogKGluZm8uYXJyYXlMZW5ndGggPz8gMSk7XG4gICAgICBjb25zdCBwYWRkZWRBc1ZlYzQgPSBNYXRoLmNlaWwoc2NhbGFyU2l6ZU9mUHJvcGVydHkgLyA0KSAqIDQ7XG4gICAgICBjb25zdCBpbnN0YW5jZVNpemVJblNjYWxhciA9IHBhZGRlZEFzVmVjNCAqIChpbmZvLmFycmF5TGVuZ3RoID8/IDEpO1xuICAgICAgaW5kZXhTdHIgPSBgaW50IHZlYzRfaWR4ID0gJHtvZmZzZXRPZlByb3BlcnR5fSArICR7aW5zdGFuY2VTaXplfSAqIGluc3RhbmNlSWQgKyAke3ZlYzRTaXplT2ZQcm9wZXJ0eX0gKiBpbnQoaWR4T2ZBcnJheSk7XFxuYDtcbiAgICAgIGluZGV4U3RyICs9IGBpbnQgc2NhbGFyX2lkeCA9ICR7XG4gICAgICAgIC8vIEluZGV4T2Y0Qnl0ZXNcbiAgICAgICAgb2Zmc2V0T2ZQcm9wZXJ0eSAqIDQgLy8gSW5kZXhPZjE2Ynl0ZXMgdG8gSW5kZXhPZjRCeXRlc1xuICAgICAgfSArICR7aW5zdGFuY2VTaXplSW5TY2FsYXJ9ICogaW5zdGFuY2VJZCArICR7c2NhbGFyU2l6ZU9mUHJvcGVydHl9ICogaW50KGlkeE9mQXJyYXkpO1xcbmA7XG4gICAgfVxuXG4gICAgbGV0IGludFN0ciA9ICcnO1xuICAgIGlmIChpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuSW50ICYmIGluZm8uY29tcG9zaXRpb25UeXBlICE9PSBDb21wb3NpdGlvblR5cGUuU2NhbGFyKSB7XG4gICAgICBpbnRTdHIgPSAnaSc7XG4gICAgfVxuXG4gICAgbGV0IGZpcnN0UGFydE9mSW5uZXJGdW5jID0gJyc7XG4gICAgaWYgKCFpc1RleHR1cmUgJiYgIWluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSkge1xuICAgICAgZmlyc3RQYXJ0T2ZJbm5lckZ1bmMgKz0gYFxuJHtyZXR1cm5UeXBlfSBnZXRfJHttZXRob2ROYW1lfShoaWdocCB1aW50IF9pbnN0YW5jZUlkLCBjb25zdCB1aW50IGlkeE9mQXJyYXkpIHtcbiAgaW50IGluc3RhbmNlSWQgPSBpbnQoX2luc3RhbmNlSWQpO1xuICAke2luZGV4U3RyfVxuICBgO1xuXG4gICAgICBsZXQgc3RyID0gYCR7dmFyRGVmfVxcbiR7Zmlyc3RQYXJ0T2ZJbm5lckZ1bmN9YDtcblxuICAgICAgc3dpdGNoIChpbmZvLmNvbXBvc2l0aW9uVHlwZSkge1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWM0OlxuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWM0QXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIGhpZ2hwIHZlYzQgdmFsID0gZmV0Y2hFbGVtZW50KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5WZWMzOlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICB2ZWM0IGNvbDAgPSBmZXRjaEVsZW1lbnQodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgc3RyICs9IGAgICAgICAgIGhpZ2hwICR7aW50U3RyfXZlYzMgdmFsID0gJHtpbnRTdHJ9dmVjMyhjb2wwLnh5eik7YDtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjM0FycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICB2ZWMzIHZhbCA9IGZldGNoVmVjM05vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjMjpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgaGlnaHAgdmVjNCBjb2wwID0gZmV0Y2hFbGVtZW50KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIHN0ciArPSBgICAgICAgICBoaWdocCAke2ludFN0cn12ZWMyIHZhbCA9ICR7aW50U3RyfXZlYzIoY29sMC54eSk7YDtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjMkFycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBoaWdocCB2ZWMyIHZhbCA9IGZldGNoVmVjMk5vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuU2NhbGFyOlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICB2ZWM0IGNvbDAgPSBmZXRjaEVsZW1lbnQodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgaWYgKGluZm8uY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5JbnQpIHtcbiAgICAgICAgICAgIHN0ciArPSAnICAgICAgICBpbnQgdmFsID0gaW50KGNvbDAueCk7JztcbiAgICAgICAgICB9IGVsc2UgaWYgKGluZm8uY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5Cb29sKSB7XG4gICAgICAgICAgICBzdHIgKz0gJyAgICAgICAgYm9vbCB2YWwgPSBib29sKGNvbDAueCk7JztcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgc3RyICs9ICcgICAgICAgZmxvYXQgdmFsID0gY29sMC54Oyc7XG4gICAgICAgICAgfVxuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5TY2FsYXJBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgZmxvYXQgY29sMCA9IGZldGNoU2NhbGFyTm8xNkJ5dGVzQWxpZ25lZChzY2FsYXJfaWR4KTtcXG4nO1xuICAgICAgICAgIGlmIChpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuSW50KSB7XG4gICAgICAgICAgICBzdHIgKz0gJyAgICAgICAgaW50IHZhbCA9IGludChjb2wwKTsnO1xuICAgICAgICAgIH0gZWxzZSBpZiAoaW5mby5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkJvb2wpIHtcbiAgICAgICAgICAgIHN0ciArPSAnICAgICAgICBib29sIHZhbCA9IGJvb2woY29sMCk7JztcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgc3RyICs9ICcgICAgICAgZmxvYXQgdmFsID0gY29sMDsnO1xuICAgICAgICAgIH1cbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0NDpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgbWF0NCB2YWwgPSBmZXRjaE1hdDQodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDRBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgbWF0NCB2YWwgPSBmZXRjaE1hdDQodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDM6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDMgdmFsID0gZmV0Y2hNYXQzKHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQzQXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDMgdmFsID0gZmV0Y2hNYXQzTm8xNkJ5dGVzQWxpZ25lZChzY2FsYXJfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQyOlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQyIHZhbCA9IGZldGNoTWF0Mih2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0MkFycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQyIHZhbCA9IGZldGNoTWF0Mk5vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0NHgzQXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDR4MyB2YWwgPSBmZXRjaE1hdDR4Myh2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgZGVmYXVsdDpcbiAgICAgICAgICAvLyBMb2dnZXIuZGVmYXVsdC5lcnJvcigndW5rbm93biBjb21wb3NpdGlvbiB0eXBlJywgaW5mby5jb21wb3NpdGlvblR5cGUuc3RyLCBtZW1iZXJOYW1lKTtcbiAgICAgICAgICBzdHIgKz0gJyc7XG4gICAgICB9XG4gICAgICBzdHIgKz0gYFxuICByZXR1cm4gdmFsO1xufVxuYDtcbiAgICAgIHJldHVybiBzdHI7XG4gICAgfVxuICAgIGlmICghaXNUZXh0dXJlICYmIGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSkge1xuICAgICAgbGV0IHZhckluZGV4U3RyID0gJyc7XG4gICAgICBpZiAoaW5mby5hcnJheUxlbmd0aCkge1xuICAgICAgICB2YXJJbmRleFN0ciA9ICdbaWR4T2ZBcnJheV0nO1xuICAgICAgfVxuICAgICAgY29uc3Qgc3RyID0gYCR7dmFyRGVmfVxuJHtyZXR1cm5UeXBlfSBnZXRfJHttZXRob2ROYW1lfShoaWdocCB1aW50IF9pbnN0YW5jZUlkLCBjb25zdCB1aW50IGlkeE9mQXJyYXkpIHtcbiAgcmV0dXJuIHVfJHttZXRob2ROYW1lfSR7dmFySW5kZXhTdHJ9O1xufVxuYDtcbiAgICAgIHJldHVybiBzdHI7XG4gICAgfVxuICAgIHJldHVybiB2YXJEZWY7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIEdMU0wgc2hhZGVyIGNvZGUgZm9yIGFjY2Vzc2luZyBtYXRlcmlhbCBwcm9wZXJ0aWVzLlxuICAgKiBUaGlzIG1ldGhvZCBjcmVhdGVzIHNoYWRlciBmdW5jdGlvbnMgdGhhdCBjYW4gZmV0Y2ggZGF0YSBmcm9tIGVpdGhlciBkYXRhIHRleHR1cmVzXG4gICAqIG9yIHVuaWZvcm0gdmFyaWFibGVzLCBkZXBlbmRpbmcgb24gdGhlIHByb3BlcnR5IHR5cGUgYW5kIHJlbmRlcmluZyBjb25maWd1cmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gaW5mbyAtIERldGFpbGVkIGluZm9ybWF0aW9uIGFib3V0IHRoZSBzaGFkZXIgc2VtYW50aWMgcHJvcGVydHlcbiAgICogQHJldHVybnMgR0xTTCBzaGFkZXIgY29kZSBzdHJpbmcgZm9yIHRoZSBwcm9wZXJ0eSBhY2Nlc3NvciBmdW5jdGlvblxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIGRpZmZlcmVudCBkYXRhIHR5cGVzIGluY2x1ZGluZzpcbiAgICogLSBTY2FsYXJzLCB2ZWN0b3JzLCBhbmQgbWF0cmljZXMgb2YgdmFyaW91cyBzaXplc1xuICAgKiAtIEFycmF5IHR5cGVzIHdpdGggcHJvcGVyIGluZGV4aW5nXG4gICAqIC0gVGV4dHVyZSBzYW1wbGVyc1xuICAgKiAtIFByb3BlcnRpZXMgdGhhdCByZXF1aXJlIGV4cGxpY2l0IHVuaWZvcm0gdmFyaWFibGVzXG4gICAqIFRoZSBnZW5lcmF0ZWQgY29kZSBvcHRpbWl6ZXMgZGF0YSBhY2Nlc3MgYmFzZWQgb24gdGhlIHByb3BlcnR5IGxheW91dCBpbiBkYXRhIHRleHR1cmVzLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRTaGFkZXJQcm9wZXJ0eU9mTWF0ZXJpYWwoZW5naW5lOiBFbmdpbmUsIG1hdGVyaWFsVHlwZU5hbWU6IHN0cmluZywgaW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbykge1xuICAgIGNvbnN0IHJldHVyblR5cGUgPSBpbmZvLmNvbXBvc2l0aW9uVHlwZS5nZXRHbHNsU3RyKGluZm8uY29tcG9uZW50VHlwZSk7XG5cbiAgICBsZXQgaW5kZXhTdHI6IHN0cmluZztcblxuICAgIGNvbnN0IGlzVGV4dHVyZSA9IENvbXBvc2l0aW9uVHlwZS5pc1RleHR1cmUoaW5mby5jb21wb3NpdGlvblR5cGUpO1xuXG4gICAgY29uc3QgbWV0aG9kTmFtZSA9IGluZm8uc2VtYW50aWMucmVwbGFjZSgnLicsICdfJyk7XG5cbiAgICAvLyBkZWZpbml0aW9uIG9mIHVuaWZvcm0gdmFyaWFibGUgZm9yIHRleHR1cmUgc2FtcGxlciBvciB3aGF0IG11c3QgYmUgZXhwbGljaXRseSB1bmlmb3JtIHZhcmlhYmwpXG4gICAgbGV0IHZhckRlZiA9ICcnO1xuICAgIGNvbnN0IHZhclR5cGUgPSBpbmZvLmNvbXBvc2l0aW9uVHlwZS5nZXRHbHNsU3RyKGluZm8uY29tcG9uZW50VHlwZSk7XG4gICAgbGV0IHZhckluZGV4U3RyID0gJyc7XG4gICAgaWYgKGluZm8uYXJyYXlMZW5ndGgpIHtcbiAgICAgIHZhckluZGV4U3RyID0gYFske2luZm8uYXJyYXlMZW5ndGh9XWA7XG4gICAgfVxuICAgIGlmIChpbmZvLm5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGUgfHwgaXNUZXh0dXJlKSB7XG4gICAgICB2YXJEZWYgPSBgICB1bmlmb3JtICR7dmFyVHlwZX0gdV8ke21ldGhvZE5hbWV9JHt2YXJJbmRleFN0cn07XFxuYDtcbiAgICB9XG5cbiAgICAvLyBpbm5lciBjb250ZW50cyBvZiAnZ2V0Xycgc2hhZGVyIGZ1bmN0aW9uXG4gICAgY29uc3QgdmVjNFNpemVPZlByb3BlcnR5OiBJbmRleE9mMTZCeXRlcyA9IGluZm8uY29tcG9zaXRpb25UeXBlLmdldFZlYzRTaXplT2ZQcm9wZXJ0eSgpO1xuICAgIC8vIGZvciBub24tYGluZGV4YCBwcm9wZXJ0eSAodGhpcyBpcyBnZW5lcmFsIGNhc2UpXG4gICAgY29uc3Qgc2NhbGFyU2l6ZU9mUHJvcGVydHk6IEluZGV4T2Y0Qnl0ZXMgPSBpbmZvLmNvbXBvc2l0aW9uVHlwZS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKTtcbiAgICBjb25zdCBvZmZzZXRPZlByb3BlcnR5OiBJbmRleE9mMTZCeXRlc1tdID0gV2ViR0xTdHJhdGVneVdlYkdMMi5nZXRPZmZzZXRPZlByb3BlcnR5T2ZNYXRlcmlhbChcbiAgICAgIGVuZ2luZSxcbiAgICAgIGluZm8uc2VtYW50aWMsXG4gICAgICBtYXRlcmlhbFR5cGVOYW1lXG4gICAgKTtcbiAgICBjb25zdCBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2dldE1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3KG1hdGVyaWFsVHlwZU5hbWUpITtcblxuICAgIC8vIEdsb2JhbCBjb25zdDogYSBsb2NhbCBhcnJheSBpbml0aWFsaXplciBydW5zIG9uIGV2ZXJ5IGNhbGwsIHdoaWNoIGlzIGV4cGVuc2l2ZSB3aGVuIHRoZSBtYXRlcmlhbCB0eXBlIHNwYW5zXG4gICAgLy8gbWFueSBidWZmZXIgdmlld3MuXG4gICAgY29uc3Qgb2Zmc2V0c05hbWUgPSBgcm5PZmZzZXRzXyR7bWV0aG9kTmFtZX1gO1xuICAgIGNvbnN0IG9mZnNldFN0ciA9IGBjb25zdCBpbnQgJHtvZmZzZXRzTmFtZX1bJHtvZmZzZXRPZlByb3BlcnR5Lmxlbmd0aH1dID0gaW50WyR7b2Zmc2V0T2ZQcm9wZXJ0eS5sZW5ndGh9XSgke29mZnNldE9mUHJvcGVydHkuam9pbignLCAnKX0pO2A7XG5cbiAgICBsZXQgaW5zdGFuY2VTaXplID0gdmVjNFNpemVPZlByb3BlcnR5O1xuICAgIGluZGV4U3RyID0gYGludCB2ZWM0X2lkeCA9ICR7b2Zmc2V0c05hbWV9W2luc3RhbmNlSWRPZkJ1ZmZlclZpZXdzXSArICR7aW5zdGFuY2VTaXplfSAqIGludChpbnN0YW5jZUlkSW5CdWZmZXJWaWV3KTtcXG5gO1xuICAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNBcnJheShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgIGluc3RhbmNlU2l6ZSA9IHZlYzRTaXplT2ZQcm9wZXJ0eSAqIChpbmZvLmFycmF5TGVuZ3RoID8/IDEpO1xuICAgICAgY29uc3QgcGFkZGVkQXNWZWM0ID0gTWF0aC5jZWlsKHNjYWxhclNpemVPZlByb3BlcnR5IC8gNCkgKiA0O1xuICAgICAgY29uc3QgaW5zdGFuY2VTaXplSW5TY2FsYXIgPSBwYWRkZWRBc1ZlYzQgKiAoaW5mby5hcnJheUxlbmd0aCA/PyAxKTtcbiAgICAgIGluZGV4U3RyID0gYGludCB2ZWM0X2lkeCA9ICR7b2Zmc2V0c05hbWV9W2luc3RhbmNlSWRPZkJ1ZmZlclZpZXdzXSArICR7aW5zdGFuY2VTaXplfSAqIGludChpbnN0YW5jZUlkSW5CdWZmZXJWaWV3KSArICR7dmVjNFNpemVPZlByb3BlcnR5fSAqIGludChpZHhPZkFycmF5KTtcXG5gO1xuICAgICAgaW5kZXhTdHIgKz0gYGludCBzY2FsYXJfaWR4ID0gJHtvZmZzZXRzTmFtZX1baW5zdGFuY2VJZE9mQnVmZmVyVmlld3NdICogNCArICR7aW5zdGFuY2VTaXplSW5TY2FsYXJ9ICogaW50KGluc3RhbmNlSWRJbkJ1ZmZlclZpZXcpICsgJHtzY2FsYXJTaXplT2ZQcm9wZXJ0eX0gKiBpbnQoaWR4T2ZBcnJheSk7XFxuYDtcbiAgICB9XG5cbiAgICBsZXQgaW50U3RyID0gJyc7XG4gICAgaWYgKGluZm8uY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5JbnQgJiYgaW5mby5jb21wb3NpdGlvblR5cGUgIT09IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIpIHtcbiAgICAgIGludFN0ciA9ICdpJztcbiAgICB9XG5cbiAgICBsZXQgZmlyc3RQYXJ0T2ZJbm5lckZ1bmMgPSAnJztcbiAgICBpZiAoIWlzVGV4dHVyZSAmJiAhaW5mby5uZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlKSB7XG4gICAgICBmaXJzdFBhcnRPZklubmVyRnVuYyArPSBgXG4ke29mZnNldFN0cn1cbiR7cmV0dXJuVHlwZX0gZ2V0XyR7bWV0aG9kTmFtZX0oaGlnaHAgdWludCBfaW5zdGFuY2VJZCwgY29uc3QgdWludCBpZHhPZkFycmF5KSB7XG4gIHVpbnQgaW5zdGFuY2VJZCA9IF9pbnN0YW5jZUlkO1xuICB1aW50IGluc3RhbmNlSWRPZkJ1ZmZlclZpZXdzID0gaW5zdGFuY2VJZCAvICR7bWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXd9dTtcbiAgdWludCBpbnN0YW5jZUlkSW5CdWZmZXJWaWV3ID0gaW5zdGFuY2VJZCAlICR7bWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXd9dTtcbiAgJHtpbmRleFN0cn1cbiAgYDtcblxuICAgICAgbGV0IHN0ciA9IGAke3ZhckRlZn1cXG4ke2ZpcnN0UGFydE9mSW5uZXJGdW5jfWA7XG5cbiAgICAgIHN3aXRjaCAoaW5mby5jb21wb3NpdGlvblR5cGUpIHtcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjNDpcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjNEFycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBoaWdocCB2ZWM0IHZhbCA9IGZldGNoRWxlbWVudCh2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuVmVjMzpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgdmVjNCBjb2wwID0gZmV0Y2hFbGVtZW50KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIHN0ciArPSBgICAgICAgICBoaWdocCAke2ludFN0cn12ZWMzIHZhbCA9ICR7aW50U3RyfXZlYzMoY29sMC54eXopO2A7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzNBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgdmVjMyB2YWwgPSBmZXRjaFZlYzNObzE2Qnl0ZXNBbGlnbmVkKHNjYWxhcl9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzI6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIGhpZ2hwIHZlYzQgY29sMCA9IGZldGNoRWxlbWVudCh2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBzdHIgKz0gYCAgICAgICAgaGlnaHAgJHtpbnRTdHJ9dmVjMiB2YWwgPSAke2ludFN0cn12ZWMyKGNvbDAueHkpO2A7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlZlYzJBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgaGlnaHAgdmVjMiB2YWwgPSBmZXRjaFZlYzJObzE2Qnl0ZXNBbGlnbmVkKHNjYWxhcl9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLlNjYWxhcjpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgdmVjNCBjb2wwID0gZmV0Y2hFbGVtZW50KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGlmIChpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuSW50KSB7XG4gICAgICAgICAgICBzdHIgKz0gJyAgICAgICAgaW50IHZhbCA9IGludChjb2wwLngpOyc7XG4gICAgICAgICAgfSBlbHNlIGlmIChpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuQm9vbCkge1xuICAgICAgICAgICAgc3RyICs9ICcgICAgICAgIGJvb2wgdmFsID0gYm9vbChjb2wwLngpOyc7XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIHN0ciArPSAnICAgICAgIGZsb2F0IHZhbCA9IGNvbDAueDsnO1xuICAgICAgICAgIH1cbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuU2NhbGFyQXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIGZsb2F0IGNvbDAgPSBmZXRjaFNjYWxhck5vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBpZiAoaW5mby5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkludCkge1xuICAgICAgICAgICAgc3RyICs9ICcgICAgICAgIGludCB2YWwgPSBpbnQoY29sMCk7JztcbiAgICAgICAgICB9IGVsc2UgaWYgKGluZm8uY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5Cb29sKSB7XG4gICAgICAgICAgICBzdHIgKz0gJyAgICAgICAgYm9vbCB2YWwgPSBib29sKGNvbDApOyc7XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIHN0ciArPSAnICAgICAgIGZsb2F0IHZhbCA9IGNvbDA7JztcbiAgICAgICAgICB9XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDQ6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDQgdmFsID0gZmV0Y2hNYXQ0KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQ0QXJyYXk6XG4gICAgICAgICAgc3RyICs9ICcgICAgICAgIG1hdDQgdmFsID0gZmV0Y2hNYXQ0KHZlYzRfaWR4KTtcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIENvbXBvc2l0aW9uVHlwZS5NYXQzOlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQzIHZhbCA9IGZldGNoTWF0Myh2ZWM0X2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0M0FycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQzIHZhbCA9IGZldGNoTWF0M05vMTZCeXRlc0FsaWduZWQoc2NhbGFyX2lkeCk7XFxuJztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSBDb21wb3NpdGlvblR5cGUuTWF0MjpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgbWF0MiB2YWwgPSBmZXRjaE1hdDIodmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDJBcnJheTpcbiAgICAgICAgICBzdHIgKz0gJyAgICAgICAgbWF0MiB2YWwgPSBmZXRjaE1hdDJObzE2Qnl0ZXNBbGlnbmVkKHNjYWxhcl9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgQ29tcG9zaXRpb25UeXBlLk1hdDR4M0FycmF5OlxuICAgICAgICAgIHN0ciArPSAnICAgICAgICBtYXQ0eDMgdmFsID0gZmV0Y2hNYXQ0eDModmVjNF9pZHgpO1xcbic7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgLy8gTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ3Vua25vd24gY29tcG9zaXRpb24gdHlwZScsIGluZm8uY29tcG9zaXRpb25UeXBlLnN0ciwgbWVtYmVyTmFtZSk7XG4gICAgICAgICAgc3RyICs9ICcnO1xuICAgICAgfVxuICAgICAgc3RyICs9IGBcbiAgcmV0dXJuIHZhbDtcbn1cbmA7XG4gICAgICByZXR1cm4gc3RyO1xuICAgIH1cbiAgICBpZiAoIWlzVGV4dHVyZSAmJiBpbmZvLm5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGUpIHtcbiAgICAgIGxldCB2YXJJbmRleFN0ciA9ICcnO1xuICAgICAgaWYgKGluZm8uYXJyYXlMZW5ndGgpIHtcbiAgICAgICAgdmFySW5kZXhTdHIgPSAnW2lkeE9mQXJyYXldJztcbiAgICAgIH1cbiAgICAgIGNvbnN0IHN0ciA9IGAke3ZhckRlZn1cbiR7cmV0dXJuVHlwZX0gZ2V0XyR7bWV0aG9kTmFtZX0oaGlnaHAgdWludCBfaW5zdGFuY2VJZCwgY29uc3QgdWludCBpZHhPZkFycmF5KSB7XG4gIHJldHVybiB1XyR7bWV0aG9kTmFtZX0ke3ZhckluZGV4U3RyfTtcbn1cbmA7XG4gICAgICByZXR1cm4gc3RyO1xuICAgIH1cbiAgICByZXR1cm4gdmFyRGVmO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyB0aGUgb2Zmc2V0IHBvc2l0aW9uIG9mIGEgcHJvcGVydHkgd2l0aGluIHRoZSBzaGFkZXIgZGF0YSBsYXlvdXQuXG4gICAqIFRoaXMgbWV0aG9kIGNhbGN1bGF0ZXMgd2hlcmUgYSBzcGVjaWZpYyBwcm9wZXJ0eSBpcyBsb2NhdGVkIGluIGVpdGhlciB0aGVcbiAgICogZ2xvYmFsIGRhdGEgcmVwb3NpdG9yeSBvciBtYXRlcmlhbC1zcGVjaWZpYyBkYXRhIHN0b3JhZ2UuXG4gICAqXG4gICAqIEBwYXJhbSBpc0dsb2JhbERhdGEgLSBXaGV0aGVyIHRvIGxvb2sgaW4gZ2xvYmFsIGRhdGEgb3IgbWF0ZXJpYWwtc3BlY2lmaWMgZGF0YVxuICAgKiBAcGFyYW0gcHJvcGVydHlOYW1lIC0gVGhlIHNlbWFudGljIG5hbWUgb2YgdGhlIHByb3BlcnR5IHRvIGxvY2F0ZVxuICAgKiBAcGFyYW0gbWF0ZXJpYWxUeXBlTmFtZSAtIFRoZSBuYW1lIG9mIHRoZSBtYXRlcmlhbCB0eXBlICh1c2VkIGZvciBtYXRlcmlhbC1zcGVjaWZpYyBwcm9wZXJ0aWVzKVxuICAgKiBAcmV0dXJucyBUaGUgb2Zmc2V0IHBvc2l0aW9uIG9mIHRoZSBwcm9wZXJ0eSBpbiB0aGUgZGF0YSBsYXlvdXQsIG9yIC0xIGlmIG5vdCBmb3VuZFxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBpcyBlc3NlbnRpYWwgZm9yIGdlbmVyYXRpbmcgY29ycmVjdCBzaGFkZXIgY29kZSB0aGF0IGNhbiBhY2Nlc3NcbiAgICogcHJvcGVydGllcyBmcm9tIHRoZSBkYXRhIHRleHR1cmUgYXQgdGhlIHJpZ2h0IG1lbW9yeSBsb2NhdGlvbnMuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBnZXRPZmZzZXRPZlByb3BlcnR5T2ZNYXRlcmlhbChcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBwcm9wZXJ0eU5hbWU6IFNoYWRlclNlbWFudGljc05hbWUsXG4gICAgbWF0ZXJpYWxUeXBlTmFtZTogc3RyaW5nXG4gICkge1xuICAgIGNvbnN0IGRhdGFCZWdpblBvcyA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mTWF0ZXJpYWwoXG4gICAgICBlbmdpbmUsXG4gICAgICBtYXRlcmlhbFR5cGVOYW1lLFxuICAgICAgcHJvcGVydHlOYW1lXG4gICAgKTtcbiAgICByZXR1cm4gZGF0YUJlZ2luUG9zO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyB0aGUgb2Zmc2V0IHBvc2l0aW9uIG9mIGEgcHJvcGVydHkgd2l0aGluIHRoZSBnbG9iYWwgZGF0YSByZXBvc2l0b3J5LlxuICAgKiBUaGlzIG1ldGhvZCBjYWxjdWxhdGVzIHdoZXJlIGEgc3BlY2lmaWMgcHJvcGVydHkgaXMgbG9jYXRlZCBpbiB0aGUgZ2xvYmFsIGRhdGEgcmVwb3NpdG9yeS5cbiAgICpcbiAgICogQHBhcmFtIHByb3BlcnR5TmFtZSAtIFRoZSBzZW1hbnRpYyBuYW1lIG9mIHRoZSBwcm9wZXJ0eSB0byBsb2NhdGVcbiAgICogQHJldHVybnMgVGhlIG9mZnNldCBwb3NpdGlvbiBvZiB0aGUgcHJvcGVydHkgaW4gdGhlIGdsb2JhbCBkYXRhIHJlcG9zaXRvcnksIG9yIC0xIGlmIG5vdCBmb3VuZFxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBpcyBlc3NlbnRpYWwgZm9yIGdlbmVyYXRpbmcgY29ycmVjdCBzaGFkZXIgY29kZSB0aGF0IGNhbiBhY2Nlc3NcbiAgICogcHJvcGVydGllcyBmcm9tIHRoZSBkYXRhIHRleHR1cmUgYXQgdGhlIHJpZ2h0IG1lbW9yeSBsb2NhdGlvbnMuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBnZXRPZmZzZXRPZlByb3BlcnR5T2ZHbG9iYWxEYXRhUmVwb3NpdG9yeShlbmdpbmU6IEVuZ2luZSwgcHJvcGVydHlOYW1lOiBTaGFkZXJTZW1hbnRpY3NOYW1lKSB7XG4gICAgY29uc3QgZ2xvYmFsRGF0YVJlcG9zaXRvcnkgPSBlbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnk7XG4gICAgY29uc3QgZGF0YUJlZ2luUG9zID0gZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0TG9jYXRpb25PZmZzZXRPZlByb3BlcnR5KHByb3BlcnR5TmFtZSk7XG4gICAgcmV0dXJuIGRhdGFCZWdpblBvcztcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2FkcyBhbmQgcHJlcGFyZXMgYSBtZXNoIGNvbXBvbmVudCBmb3IgcmVuZGVyaW5nIHdpdGggdGhlIGRhdGEgdGV4dHVyZSBzdHJhdGVneS5cbiAgICogVGhpcyBtZXRob2QgdmFsaWRhdGVzIHRoZSBtZXNoLCB1cGRhdGVzIGN1cnJlbnQgY29tcG9uZW50IFNJRHMsIGFuZCBlbnN1cmVzXG4gICAqIHRoZSBtZXNoJ3MgVkJPIGFuZCBWQU8gYXJlIHByb3Blcmx5IHNldCB1cC5cbiAgICpcbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgdG8gbG9hZCBhbmQgcHJlcGFyZSBmb3IgcmVuZGVyaW5nXG4gICAqIEByZXR1cm5zIHRydWUgaWYgdGhlIG1lc2ggd2FzIHN1Y2Nlc3NmdWxseSBsb2FkZWQsIGZhbHNlIGlmIHRoZXJlIHdhcyBhbiBlcnJvclxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyBzZXZlcmFsIGltcG9ydGFudCB0YXNrczpcbiAgICogLSBWYWxpZGF0ZXMgdGhhdCB0aGUgbWVzaCBjb21wb25lbnQgaGFzIGEgdmFsaWQgbWVzaFxuICAgKiAtIFVwZGF0ZXMgdGhlIGN1cnJlbnQgY29tcG9uZW50IFNJRHMgZm9yIGRhdGEgdGV4dHVyZSBhY2Nlc3NcbiAgICogLSBUcmlnZ2VycyBWQk8vVkFPIHNldHVwIGlmIHRoZSBtZXNoIGhhc24ndCBiZWVuIHNldCB1cCB5ZXRcbiAgICogLSBSZWNyZWF0ZXMgdGhlIGRhdGEgdGV4dHVyZSBvbmx5IHdoZW4gdGhlIHNldHVwIGFkZGVkIG1vcnBoIHRhcmdldCBkYXRhXG4gICAqL1xuICAkbG9hZChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50KSB7XG4gICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaCBhcyBNZXNoO1xuICAgIGlmIChtZXNoID09IG51bGwpIHtcbiAgICAgIE1lc2hDb21wb25lbnQuYWxlcnROb01lc2hTZXQobWVzaENvbXBvbmVudCk7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzID0gdGhpcy5fX2VuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRWYWx1ZSgnY3VycmVudENvbXBvbmVudFNJRHMnLCAwKTtcblxuICAgIC8vIHVwZGF0ZSBWQk8gYW5kIFZBT1xuICAgIGlmICghbWVzaC5pc1NldFVwRG9uZSgpKSB7XG4gICAgICBtZXNoLl91cGRhdGVWQk9BbmRWQU8oKTtcbiAgICAgIHRoaXMuX19yZWNyZWF0ZURhdGFUZXh0dXJlSWZNb3JwaERhdGFHcmV3KCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogUmVjcmVhdGVzIHRoZSBkYXRhIHRleHR1cmUgd2hlbiB0aGUgbWVzaCBzZXR1cCBhZGRlZCBtb3JwaCB0YXJnZXQgZGF0YS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhlIEdQVVZlcnRleERhdGEgKG1vcnBoIHRhcmdldCkgYnVmZmVycyBhcmUgbGFpZCBvdXQgYWZ0ZXIgdGhlIGluc3RhbmNlIGRhdGEgaW4gdGhlIGRhdGFcbiAgICogdGV4dHVyZSwgc28gbmV3IGJ1ZmZlcnMgY2hhbmdlIHRoZSB0ZXh0dXJlIGxheW91dCBhbmQgdGhlIHRleHR1cmUgaGFzIHRvIGJlIHJlY3JlYXRlZC4gQW55XG4gICAqIG90aGVyIG1lc2ggc2V0dXAgb25seSBhZGRzIGluc3RhbmNlIGRhdGEgd2l0aGluIHRoZSBhbHJlYWR5IGFsbG9jYXRlZCBsYXllcnMsIHdoaWNoIHRoZVxuICAgKiByb3ctcmFuZ2UgdXBkYXRlIG9mIGBfX2NyZWF0ZUFuZFVwZGF0ZURhdGFUZXh0dXJlSW5uZXJgIHVwbG9hZHMgd2l0aG91dCBhIGZ1bGwgcmVjcmVhdGlvbi5cbiAgICovXG4gIHByaXZhdGUgX19yZWNyZWF0ZURhdGFUZXh0dXJlSWZNb3JwaERhdGFHcmV3KCkge1xuICAgIGlmICh0aGlzLl9fZGF0YVRleHR1cmVVaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICAvLyBUaGUgbmV4dCBwcmVyZW5kZXIgY3JlYXRlcyB0aGUgdGV4dHVyZSB3aXRoIHRoZSBjdXJyZW50IGRhdGEuXG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IG1vcnBoQnVmZmVycyA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlci5nZXRCdWZmZXJzKEJ1ZmZlclVzZS5HUFVWZXJ0ZXhEYXRhKTtcbiAgICBsZXQgbW9ycGhEYXRhQnl0ZUxlbmd0aCA9IDA7XG4gICAgZm9yIChjb25zdCBidWZmZXIgb2YgbW9ycGhCdWZmZXJzKSB7XG4gICAgICBtb3JwaERhdGFCeXRlTGVuZ3RoICs9IGJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgIH1cbiAgICBpZiAobW9ycGhEYXRhQnl0ZUxlbmd0aCAhPT0gdGhpcy5fX2RhdGFUZXh0dXJlTW9ycGhEYXRhQnl0ZUxlbmd0aCkge1xuICAgICAgdGhpcy5kZWxldGVEYXRhVGV4dHVyZSgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX191cGRhdGVNb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyc0lubmVyKCkge1xuICAgIGNvbnN0IG1vcnBoVW5pZm9ybURhdGFPZmZzZXRzID0gUHJpbWl0aXZlLmdldE1vcnBoVW5pZm9ybURhdGFPZmZzZXRzKCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVIYXNNb3JwaChpKTtcbiAgICAgIGlmIChwcmltaXRpdmUgIT0gbnVsbCkge1xuICAgICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aDsgaisrKSB7XG4gICAgICAgICAgY29uc3QgdGFyZ2V0ID0gcHJpbWl0aXZlLnRhcmdldHNbal07XG4gICAgICAgICAgY29uc3QgYWNjZXNzb3IgPSB0YXJnZXQuZ2V0KFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopIGFzIEFjY2Vzc29yO1xuICAgICAgICAgIGNvbnN0IGJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyLmdldEJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVycyhcbiAgICAgICAgICAgIEJ1ZmZlclVzZS5HUFVWZXJ0ZXhEYXRhLFxuICAgICAgICAgICAgYWNjZXNzb3IuYnVmZmVyVmlldy5idWZmZXIuaW5kZXhPZlRoZUJ1ZmZlclVzYWdlXG4gICAgICAgICAgKTtcbiAgICAgICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoT2Zmc2V0c1R5cGVkQXJyYXkhW21vcnBoVW5pZm9ybURhdGFPZmZzZXRzW2ldICsgal0gPVxuICAgICAgICAgICAgKHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUudG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YSArXG4gICAgICAgICAgICAgIGJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVyICtcbiAgICAgICAgICAgICAgYWNjZXNzb3IuYnl0ZU9mZnNldEluQnVmZmVyKSAvXG4gICAgICAgICAgICA0IC9cbiAgICAgICAgICAgIDQ7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCBlbGVtZW50TnVtVG9Db3B5ID0gbW9ycGhVbmlmb3JtRGF0YU9mZnNldHNbbW9ycGhVbmlmb3JtRGF0YU9mZnNldHMubGVuZ3RoIC0gMV07XG4gICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS51cGRhdGVVbmlmb3JtQnVmZmVyKFxuICAgICAgdGhpcy5fX21vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQsXG4gICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoT2Zmc2V0c1R5cGVkQXJyYXkhLFxuICAgICAgMCxcbiAgICAgIGVsZW1lbnROdW1Ub0NvcHlcbiAgICApO1xuICB9XG5cbiAgY29tbW9uXyRsb2FkKCk6IHZvaWQge1xuICAgIHRoaXMuX19pbml0TW9ycGhVbmlmb3JtQnVmZmVycygpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2luaXRNb3JwaFVuaWZvcm1CdWZmZXJzKCkge1xuICAgIGxldCBuZWVkc1JlYmluZE1vcnBoVW5pZm9ybUJ1ZmZlcnMgPSBmYWxzZTtcbiAgICBjb25zdCBtb3JwaFVuaWZvcm1EYXRhT2Zmc2V0cyA9IFByaW1pdGl2ZS5nZXRNb3JwaFVuaWZvcm1EYXRhT2Zmc2V0cygpO1xuICAgIGNvbnN0IG1vcnBoT2Zmc2V0c1VuaWZvcm1EYXRhU2l6ZSA9IE1hdGgubWF4KFxuICAgICAgTWF0aC5jZWlsKG1vcnBoVW5pZm9ybURhdGFPZmZzZXRzW21vcnBoVW5pZm9ybURhdGFPZmZzZXRzLmxlbmd0aCAtIDFdIC8gNCkgKiA0ICogNCxcbiAgICAgIDRcbiAgICApO1xuXG4gICAgaWYgKG1vcnBoT2Zmc2V0c1VuaWZvcm1EYXRhU2l6ZSAhPT0gdGhpcy5fX2xhc3RNb3JwaE9mZnNldHNVbmlmb3JtRGF0YVNpemUpIHtcbiAgICAgIC8vIGRlbGV0ZSB0aGUgb2xkIG1vcnBoIG9mZnNldHMgdW5pZm9ybSBidWZmZXJcbiAgICAgIGlmICh0aGlzLl9fbW9ycGhPZmZzZXRzVW5pZm9ybUJ1ZmZlclVpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVVbmlmb3JtQnVmZmVyKHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkKTtcbiAgICAgICAgdGhpcy5fX21vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICAgIH1cbiAgICAgIC8vIGNyZWF0ZSB0aGUgbmV3IG1vcnBoIG9mZnNldHMgdW5pZm9ybSBidWZmZXJcbiAgICAgIHRoaXMuX19sYXN0TW9ycGhPZmZzZXRzVW5pZm9ybURhdGFTaXplID0gbW9ycGhPZmZzZXRzVW5pZm9ybURhdGFTaXplO1xuICAgICAgaWYgKHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgICBjb25zdCBpbnB1dEFycmF5T2Zmc2V0cyA9IG5ldyBVaW50MzJBcnJheShtb3JwaE9mZnNldHNVbmlmb3JtRGF0YVNpemUpO1xuICAgICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoT2Zmc2V0c1R5cGVkQXJyYXkgPSBpbnB1dEFycmF5T2Zmc2V0cztcbiAgICAgICAgdGhpcy5fX21vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQgPVxuICAgICAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVW5pZm9ybUJ1ZmZlcldpdGhCdWZmZXJWaWV3KGlucHV0QXJyYXlPZmZzZXRzKTtcbiAgICAgICAgdGhpcy5fX3VwZGF0ZU1vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJzSW5uZXIoKTtcbiAgICAgIH1cblxuICAgICAgdGhpcy5fX2xhc3RNb3JwaE9mZnNldHNVbmlmb3JtRGF0YVNpemUgPSBtb3JwaE9mZnNldHNVbmlmb3JtRGF0YVNpemU7XG5cbiAgICAgIG5lZWRzUmViaW5kTW9ycGhVbmlmb3JtQnVmZmVycyA9IHRydWU7XG4gICAgfVxuXG4gICAgY29uc3QgYmxlbmRTaGFwZVdlaWdodHNVbmlmb3JtRGF0YVNpemUgPSBCbGVuZFNoYXBlQ29tcG9uZW50Ll9nZXRNb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyRmxvYXRDb3VudCh0aGlzLl9fZW5naW5lKTtcblxuICAgIGlmIChibGVuZFNoYXBlV2VpZ2h0c1VuaWZvcm1EYXRhU2l6ZSAhPT0gdGhpcy5fX2xhc3RNb3JwaFdlaWdodHNVbmlmb3JtRGF0YVNpemUpIHtcbiAgICAgIC8vIGRlbGV0ZSB0aGUgb2xkIG1vcnBoIHdlaWdodHMgdW5pZm9ybSBidWZmZXJcbiAgICAgIGlmICh0aGlzLl9fbW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlclVpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVVbmlmb3JtQnVmZmVyKHRoaXMuX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkKTtcbiAgICAgICAgdGhpcy5fX21vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXJVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICAgIH1cblxuICAgICAgLy8gY3JlYXRlIHRoZSBuZXcgbW9ycGggd2VpZ2h0cyB1bmlmb3JtIGJ1ZmZlclxuICAgICAgaWYgKHRoaXMuX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgICBjb25zdCBpbnB1dEFycmF5V2VpZ2h0cyA9IG5ldyBGbG9hdDMyQXJyYXkoYmxlbmRTaGFwZVdlaWdodHNVbmlmb3JtRGF0YVNpemUpO1xuICAgICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c1R5cGVkQXJyYXkgPSBpbnB1dEFycmF5V2VpZ2h0cztcbiAgICAgICAgdGhpcy5fX21vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXJVaWQgPVxuICAgICAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVW5pZm9ybUJ1ZmZlcldpdGhCdWZmZXJWaWV3KGlucHV0QXJyYXlXZWlnaHRzKTtcbiAgICAgICAgdGhpcy5fX3VwZGF0ZU1vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXIodHJ1ZSk7XG4gICAgICB9XG5cbiAgICAgIHRoaXMuX19sYXN0TW9ycGhXZWlnaHRzVW5pZm9ybURhdGFTaXplID0gYmxlbmRTaGFwZVdlaWdodHNVbmlmb3JtRGF0YVNpemU7XG5cbiAgICAgIG5lZWRzUmViaW5kTW9ycGhVbmlmb3JtQnVmZmVycyA9IHRydWU7XG4gICAgfVxuXG4gICAgaWYgKG5lZWRzUmViaW5kTW9ycGhVbmlmb3JtQnVmZmVycykge1xuICAgICAgdGhpcy5fX2JpbmRNb3JwaFVuaWZvcm1CdWZmZXJzKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2JpbmRNb3JwaFVuaWZvcm1CdWZmZXJzKCkge1xuICAgIGlmIChcbiAgICAgIHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCAmJlxuICAgICAgdGhpcy5fX21vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXJVaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkXG4gICAgKSB7XG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFVuaWZvcm1CbG9ja0JpbmRpbmdGb3JNb3JwaE9mZnNldHNBbmRXZWlnaHRzV2l0aG91dFNoYWRlclByb2dyYW0oXG4gICAgICAgIHRoaXMuX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkLFxuICAgICAgICB0aGlzLl9fbW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlclVpZFxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fdXBkYXRlTW9ycGhPZmZzZXRzVW5pZm9ybUJ1ZmZlcnMoKSB7XG4gICAgY29uc3QgbW9ycGhNYXhJbmRleCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudEhhc01vcnBoKCk7XG4gICAgaWYgKFxuICAgICAgbW9ycGhNYXhJbmRleCAhPT0gdGhpcy5fX2xhc3RNb3JwaE1heEluZGV4IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLnRvdGFsU2l6ZU9mR1BVU2hhZGVyRGF0YVN0b3JhZ2VFeGNlcHRNb3JwaERhdGEgIT09XG4gICAgICAgIHRoaXMuX19sYXN0VG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YVxuICAgICkge1xuICAgICAgdGhpcy5fX3VwZGF0ZU1vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJzSW5uZXIoKTtcbiAgICAgIHRoaXMuX19sYXN0VG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YSA9XG4gICAgICAgIHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUudG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YTtcbiAgICAgIHRoaXMuX19sYXN0TW9ycGhNYXhJbmRleCA9IG1vcnBoTWF4SW5kZXg7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYW5kIHVwZGF0ZXMgdGhlIGRhdGEgdGV4dHVyZSB3aXRoIGN1cnJlbnQgc2hhZGVyIGRhdGEuXG4gICAqIFRoaXMgaXMgdGhlIG1haW4gZW50cnkgcG9pbnQgZm9yIGRhdGEgdGV4dHVyZSBtYW5hZ2VtZW50IHRoYXQgaGFuZGxlc1xuICAgKiB0aGUgY29tcGxldGUgdXBkYXRlIHByb2Nlc3MuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGRlbGVnYXRlcyB0byBfX2NyZWF0ZUFuZFVwZGF0ZURhdGFUZXh0dXJlSW5uZXIgd2l0aCBubyBzaXplIGxpbWl0LFxuICAgKiBlbnN1cmluZyB0aGUgZW50aXJlIEdQVSBpbnN0YW5jZSBkYXRhIGJ1ZmZlciBpcyBjb3BpZWQgdG8gdGhlIGRhdGEgdGV4dHVyZS5cbiAgICovXG4gIHByaXZhdGUgX19jcmVhdGVBbmRVcGRhdGVEYXRhVGV4dHVyZSgpIHtcbiAgICB0aGlzLl9fY3JlYXRlQW5kVXBkYXRlRGF0YVRleHR1cmVJbm5lcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIGltcGxlbWVudGF0aW9uIGZvciBjcmVhdGluZyBhbmQgdXBkYXRpbmcgdGhlIGRhdGEgdGV4dHVyZS5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB0aGUgYWN0dWFsIHRleHR1cmUgY3JlYXRpb24sIGRhdGEgY29weWluZywgYW5kIEdQVSB1cGxvYWQuXG4gICAqXG4gICAqIEBwYXJhbSBfY29weVNpemVJbkJ5dGUgLSBPcHRpb25hbCBsaW1pdCBvbiBob3cgbWFueSBieXRlcyB0byBjb3B5IGZyb20gdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGJ1ZmZlclxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyBzZXZlcmFsIGNyaXRpY2FsIG9wZXJhdGlvbnM6XG4gICAqIC0gUmV0cmlldmVzIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBidWZmZXIgZnJvbSBtZW1vcnkgbWFuYWdlclxuICAgKiAtIENhbGN1bGF0ZXMgYXBwcm9wcmlhdGUgdGV4dHVyZSBzaXplIGJhc2VkIG9uIHRoZSByZXNlcnZlZCBsYXlvdXRcbiAgICogLSBIYW5kbGVzIGJvdGggdGV4dHVyZSBjcmVhdGlvbiAoZmlyc3QgdGltZSkgYW5kIHRleHR1cmUgdXBkYXRlcyAoc3Vic2VxdWVudCBjYWxscylcbiAgICogLSBDb21iaW5lcyBHUFUgaW5zdGFuY2UgZGF0YSB3aXRoIG1vcnBoIHRhcmdldCBkYXRhIGZvciBjb21wbGV0ZSB0ZXh0dXJlXG4gICAqIC0gVXBsb2FkcyBvbmx5IHRoZSBieXRlcyBpbiB1c2UsIG5vdCB0aGUgd2hvbGUgcmVzZXJ2ZWQgY2FwYWNpdHlcbiAgICogLSBNYW5hZ2VzIHRleHR1cmUgYWxpZ25tZW50IGFuZCBwYWRkaW5nIHJlcXVpcmVtZW50c1xuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZUFuZFVwZGF0ZURhdGFUZXh0dXJlSW5uZXIoKSB7XG4gICAgY29uc3QgbWVtb3J5TWFuYWdlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlcjtcblxuICAgIC8vIHRoZSBHUFUgZ2xvYmFsIFN0b3JhZ2VcbiAgICBjb25zdCBzaXplc09mVGhlQnVmZmVycyA9IG1lbW9yeU1hbmFnZXIuZ2V0U2l6ZXNPZlRoZUJ1ZmZlcnMoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSk7XG4gICAgY29uc3QgdG90YWxTaXplT2ZUaGVCdWZmZXJzID0gc2l6ZXNPZlRoZUJ1ZmZlcnMucmVkdWNlKChhY2MsIHNpemUpID0+IGFjYyArIHNpemUsIDApO1xuICAgIGNvbnN0IGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMgPSBtZW1vcnlNYW5hZ2VyLmdldEJ1ZmZlcnMoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSk7XG4gICAgY29uc3QgZ3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQgPSBncHVJbnN0YW5jZURhdGFCdWZmZXJzLmxlbmd0aDtcbiAgICBpZiAoZ3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQgIT09IHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQpIHtcbiAgICAgIHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhQnVmZmVyQ291bnQgPSBncHVJbnN0YW5jZURhdGFCdWZmZXJDb3VudDtcbiAgICAgIHRoaXMuZGVsZXRlRGF0YVRleHR1cmUoKTtcbiAgICB9XG5cbiAgICBjb25zdCBnbHcgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgIGlmIChnbHcgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBkYXRhVGV4dHVyZVdpZHRoID0gZ2x3LmdldE1heFRleHR1cmVTaXplKCk7XG4gICAgaWYgKHRoaXMuX19kYXRhVGV4dHVyZVVpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIGNvbnN0IHRvdGFsU2l6ZU9mVGhlQnVmZmVyc0luVGV4ZWwgPSB0b3RhbFNpemVPZlRoZUJ1ZmZlcnMgLyA0IC8gNDtcbiAgICAgIGNvbnN0IGRhdGFUZXh0dXJlSGVpZ2h0ID0gTWF0aC5jZWlsKHRvdGFsU2l6ZU9mVGhlQnVmZmVyc0luVGV4ZWwgLyBkYXRhVGV4dHVyZVdpZHRoKTtcbiAgICAgIGNvbnN0IGRhdGFUZXh0dXJlQnl0ZVNpemUgPSBkYXRhVGV4dHVyZVdpZHRoICogZGF0YVRleHR1cmVIZWlnaHQgKiA0ICogNDtcbiAgICAgIC8vIFRoZSBsaWdodCBjbHVzdGVyIGxpc3RzIGFyZSBsYXJnZSBhbmQgdXBsb2FkZWQgYXMgZGlydHkgcmFuZ2VzLCBzbyB0aGUgZ2VuZXJpYyB1cGxvYWQgc2tpcHMgdGhlbS5cbiAgICAgIGNvbnN0IGxpZ2h0Q2x1c3RlclN5c3RlbSA9IHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtO1xuICAgICAgY29uc3QgZXhjbHVkZWRCeXRlUmFuZ2VzID0gbGlnaHRDbHVzdGVyU3lzdGVtLl9nZXRFeGNsdWRlZEJ5dGVSYW5nZXMoKTtcbiAgICAgIGxldCBsYXllckJ5dGVPZmZzZXQgPSAwO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBncHVJbnN0YW5jZURhdGFCdWZmZXJzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IGdwdUluc3RhbmNlRGF0YUJ1ZmZlciA9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnNbaV07XG4gICAgICAgIC8vIE9ubHkgdGhlIGJ5dGVzIGluIHVzZSBhcmUgdXBsb2FkZWQuIFRoZSByZXN0IG9mIHRoZSBsYXllciBpcyBhbGxvY2F0ZWQgYnV0IG5ldmVyIHJlYWQuXG4gICAgICAgIGNvbnN0IGJ1ZmZlclNpemVGb3JEYXRhVGV4dHVyZUluQnl0ZSA9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlci50YWtlblNpemVJbkJ5dGU7XG4gICAgICAgIGlmIChidWZmZXJTaXplRm9yRGF0YVRleHR1cmVJbkJ5dGUgPiBkYXRhVGV4dHVyZUJ5dGVTaXplKSB7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybignVGhlIGJ1ZmZlciBzaXplIGV4Y2VlZHMgdGhlIHNpemUgb2YgdGhlIGRhdGEgdGV4dHVyZS4nKTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBsYXllckFycmF5ID0gbmV3IEZsb2F0MzJBcnJheShncHVJbnN0YW5jZURhdGFCdWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSk7XG4gICAgICAgIGZvciAoY29uc3QgW3N0YXJ0LCBlbmRdIG9mIHN1YnRyYWN0Qnl0ZVJhbmdlcyhcbiAgICAgICAgICBsYXllckJ5dGVPZmZzZXQsXG4gICAgICAgICAgbGF5ZXJCeXRlT2Zmc2V0ICsgTWF0aC5taW4oYnVmZmVyU2l6ZUZvckRhdGFUZXh0dXJlSW5CeXRlLCBkYXRhVGV4dHVyZUJ5dGVTaXplKSxcbiAgICAgICAgICBleGNsdWRlZEJ5dGVSYW5nZXNcbiAgICAgICAgKSkge1xuICAgICAgICAgIHRoaXMuX191cGxvYWREYXRhVGV4dHVyZVRleGVscyhsYXllckFycmF5LCBsYXllckJ5dGVPZmZzZXQsIHN0YXJ0LCBlbmQsIGRhdGFUZXh0dXJlV2lkdGgpO1xuICAgICAgICB9XG5cbiAgICAgICAgbGF5ZXJCeXRlT2Zmc2V0ICs9IGdwdUluc3RhbmNlRGF0YUJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgICAgfVxuICAgICAgLy8gVXBsb2FkIHRoZSBieXRlIHJhbmdlcyB0aGUgbGlnaHQgY2x1c3RlciBzeXN0ZW0gcmVidWlsdCBvbiB0aGUgQ1BVIHNpbmNlIHRoZSBsYXN0IGZyYW1lLiBUaGV5IHdlcmUgc2tpcHBlZFxuICAgICAgLy8gYnkgdGhlIGdlbmVyaWMgdXBsb2FkIGFib3ZlOyB0aGUgcmFuZ2VzIG9mIGEgdmlldyBuZXZlciBjcm9zcyBhIGJ1ZmZlciBib3VuZGFyeSAoYSB2aWV3IHJlZ2lvbiBpcyBhbGxvY2F0ZWRcbiAgICAgIC8vIGluIG9uZSBidWZmZXIpLCBzbyB0aGUgbGF5ZXIgY2FuIGJlIGZvdW5kIHdpdGggYSBzaW1wbGUgY29udGFpbm1lbnQgdGVzdC5cbiAgICAgIGZvciAoY29uc3QgW3N0YXJ0LCBlbmRdIG9mIGxpZ2h0Q2x1c3RlclN5c3RlbS5fdGFrZURpcnR5Qnl0ZVJhbmdlcygpKSB7XG4gICAgICAgIGxldCBsYXllclN0YXJ0ID0gMDtcbiAgICAgICAgZm9yIChjb25zdCBidWZmZXIgb2YgZ3B1SW5zdGFuY2VEYXRhQnVmZmVycykge1xuICAgICAgICAgIGNvbnN0IGxheWVyRW5kID0gbGF5ZXJTdGFydCArIGJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgICAgICAgIGlmIChzdGFydCA+PSBsYXllclN0YXJ0ICYmIGVuZCA8PSBsYXllckVuZCkge1xuICAgICAgICAgICAgY29uc3QgbGF5ZXJBcnJheSA9IG5ldyBGbG9hdDMyQXJyYXkoYnVmZmVyLmdldEFycmF5QnVmZmVyKCkpO1xuICAgICAgICAgICAgdGhpcy5fX3VwbG9hZERhdGFUZXh0dXJlVGV4ZWxzKGxheWVyQXJyYXksIGxheWVyU3RhcnQsIHN0YXJ0LCBlbmQsIGRhdGFUZXh0dXJlV2lkdGgpO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgICAgfVxuICAgICAgICAgIGxheWVyU3RhcnQgPSBsYXllckVuZDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBtb3JwaEJ1ZmZlcnMgPSBtZW1vcnlNYW5hZ2VyLmdldEJ1ZmZlcnMoQnVmZmVyVXNlLkdQVVZlcnRleERhdGEpO1xuXG4gICAgICAvLyBSZXNlcnZlIHRoZSB3aG9sZSBjYXBhY2l0eSBvZiBlYWNoIEdQVSBpbnN0YW5jZSBkYXRhIGJ1ZmZlciAoYWxpZ25lZCB0byB0aGUgcm93cyBvZiB0aGUgdGV4dHVyZSksXG4gICAgICAvLyBhbmQgcGxhY2UgdGhlIG1vcnBoIGRhdGEgYWZ0ZXIgdGhlbS4gVGhpcyBsYXlvdXQgbWF0Y2hlcyB0aGUgdXBkYXRlIHBhdGggYWJvdmUgYW5kIHRoZSBsb2NhdGlvbnNcbiAgICAgIC8vIHVzZWQgYnkgc2hhZGVycyAoc2VlIE1lbW9yeU1hbmFnZXIuZ2V0Qnl0ZU9mZnNldE9mRXhpc3RpbmdCdWZmZXJzKSwgYW5kIGFsbG9jYXRpb25zIGFmdGVyIHRoZSBjcmVhdGlvblxuICAgICAgLy8gb2YgdGhlIHRleHR1cmUgKGUuZy4gYm9uZSBkYXRhIG9mIGEgU2tlbGV0YWxDb21wb25lbnQpIG5ldmVyIG92ZXJ3cml0ZSB0aGUgbW9ycGggZGF0YS5cbiAgICAgIGNvbnN0IGRhdGFUZXh0dXJlV2lkdGhJbkJ5dGUgPSBkYXRhVGV4dHVyZVdpZHRoICogNCAqIDQ7XG4gICAgICBjb25zdCBpbnN0YW5jZURhdGFSZWdpb25TaXplczogQnl0ZVtdID0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVycy5tYXAoXG4gICAgICAgIGJ1ZmZlciA9PiBNYXRoLmNlaWwoYnVmZmVyLmJ5dGVMZW5ndGggLyBkYXRhVGV4dHVyZVdpZHRoSW5CeXRlKSAqIGRhdGFUZXh0dXJlV2lkdGhJbkJ5dGVcbiAgICAgICk7XG4gICAgICBjb25zdCBpbnN0YW5jZURhdGFSZWdpb25Ub3RhbFNpemUgPSBpbnN0YW5jZURhdGFSZWdpb25TaXplcy5yZWR1Y2UoKGFjYywgc2l6ZSkgPT4gYWNjICsgc2l6ZSwgMCk7XG4gICAgICBjb25zdCBtb3JwaEJ1ZmZlckJ5dGVMZW5ndGggPSBtb3JwaEJ1ZmZlcnMucmVkdWNlKChhY2MsIGJ1ZmZlcikgPT4gYWNjICsgYnVmZmVyLmJ5dGVMZW5ndGgsIDApO1xuICAgICAgY29uc3QgZGF0YVJvd3MgPSBNYXRoLm1heChcbiAgICAgICAgTWF0aC5jZWlsKChpbnN0YW5jZURhdGFSZWdpb25Ub3RhbFNpemUgKyBtb3JwaEJ1ZmZlckJ5dGVMZW5ndGgpIC8gZGF0YVRleHR1cmVXaWR0aEluQnl0ZSksXG4gICAgICAgIDFcbiAgICAgICk7XG5cbiAgICAgIC8vIEFwcGVuZCB0aGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgdGFibGVzIHRvIHRoZSBkYXRhIHRleHR1cmUgc28gdGhhdCBtdWx0aS1kcmF3XG4gICAgICAvLyByZW5kZXJpbmcgZG9lcyBub3QgY29uc3VtZSBleHRyYSB0ZXh0dXJlIHVuaXRzIChtb2JpbGUgdGV4dHVyZSB1bml0IGxpbWl0cykuXG4gICAgICAvLyBUaGUgcm93cyBhcmUgb25seSByZXNlcnZlZCB3aGlsZSB0aGUgZmVhdHVyZSBpcyB1c2FibGUuXG4gICAgICBjb25zdCBpc0luc3RhbmNlU2lkRW5hYmxlZCA9XG4gICAgICAgIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCAmJiB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmlzSW5zdGFuY2VTaWRUZXh0dXJlQ2FwYWJsZTtcbiAgICAgIGNvbnN0IHNpZFRhYmxlID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuICAgICAgY29uc3Qgc2lkU2xvdENhcGFjaXR5ID0gaXNJbnN0YW5jZVNpZEVuYWJsZWQgPyBNYXRoLm1heChzaWRUYWJsZS51c2VkRW5kLCAxKSA6IDA7XG4gICAgICBjb25zdCBzaWRSb3dzID0gaXNJbnN0YW5jZVNpZEVuYWJsZWQgPyBNYXRoLm1heChNYXRoLmNlaWwoc2lkU2xvdENhcGFjaXR5IC8gZGF0YVRleHR1cmVXaWR0aCksIDEpIDogMDtcbiAgICAgIGNvbnN0IHJlbWFwUm93cyA9IGlzSW5zdGFuY2VTaWRFbmFibGVkXG4gICAgICAgID8gTWF0aC5tYXgoTWF0aC5jZWlsKE1hdGguY2VpbChzaWRTbG90Q2FwYWNpdHkgLyA0KSAvIGRhdGFUZXh0dXJlV2lkdGgpLCAxKVxuICAgICAgICA6IDA7XG4gICAgICBjb25zdCBkYXRhVGV4dHVyZUhlaWdodCA9IGRhdGFSb3dzICsgc2lkUm93cyArIHJlbWFwUm93cztcbiAgICAgIHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoID0gZGF0YVRleHR1cmVXaWR0aDtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZEJhc2VSb3cgPSBkYXRhUm93cztcbiAgICAgIHRoaXMuX19pbnN0YW5jZVJlbWFwQmFzZVJvdyA9IGRhdGFSb3dzICsgc2lkUm93cztcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZEJhc2VWZWM0ID0gdGhpcy5fX2luc3RhbmNlU2lkQmFzZVJvdyAqIGRhdGFUZXh0dXJlV2lkdGg7XG4gICAgICB0aGlzLl9faW5zdGFuY2VSZW1hcEJhc2VWZWM0ID0gdGhpcy5fX2luc3RhbmNlUmVtYXBCYXNlUm93ICogZGF0YVRleHR1cmVXaWR0aDtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZENhcGFjaXR5ID0gc2lkU2xvdENhcGFjaXR5O1xuICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlTW9ycGhEYXRhQnl0ZUxlbmd0aCA9IG1vcnBoQnVmZmVyQnl0ZUxlbmd0aDtcbiAgICAgIGlmIChpc0luc3RhbmNlU2lkRW5hYmxlZCkge1xuICAgICAgICAvLyBUaGUgbmV3IHRleHR1cmUgc3RhcnRzIHplcm9lZCwgc28gYm90aCByZWdpb25zIG11c3QgYmUgdXBsb2FkZWQgYWdhaW4uXG4gICAgICAgIHNpZFRhYmxlLm1hcmtBbGxEaXJ0eSgpO1xuICAgICAgfVxuXG4gICAgICB0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLnRvdGFsU2l6ZU9mR1BVU2hhZGVyRGF0YVN0b3JhZ2VFeGNlcHRNb3JwaERhdGEgPSBpbnN0YW5jZURhdGFSZWdpb25Ub3RhbFNpemU7XG5cbiAgICAgIC8vIENyZWF0ZSB0aGUgc3RvcmFnZSB3aXRob3V0IHVwbG9hZGluZyBpdHMgd2hvbGUgKG1vc3RseSB1bnVzZWQpIGNhcGFjaXR5LiB0ZXhTdG9yYWdlMkQgemVyby1maWxsc1xuICAgICAgLy8gdGhlIHRleHR1cmUsIGFuZCBvbmx5IHRoZSBieXRlcyBpbiB1c2UgYXJlIHVwbG9hZGVkIGJlbG93LCBzbyBhIHJlY3JlYXRpb24gY29zdHMgdGhlIGRhdGEgaW4gdXNlXG4gICAgICAvLyAoZS5nLiBhIGZldyBodW5kcmVkIEtCKSBpbnN0ZWFkIG9mIHRoZSBmdWxsIHJlc2VydmVkIHBvb2wgKDEyOCBNQiBhdCB0aGUgZGVmYXVsdCByYXRpb3MpLlxuICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlVWlkID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVUZXhTdG9yYWdlMkQoe1xuICAgICAgICBsZXZlbHM6IDEsXG4gICAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0LlJHQkEzMkYsXG4gICAgICAgIHdpZHRoOiBkYXRhVGV4dHVyZVdpZHRoLFxuICAgICAgICBoZWlnaHQ6IGRhdGFUZXh0dXJlSGVpZ2h0LFxuICAgICAgfSk7XG4gICAgICBsZXQgZHN0Qnl0ZU9mZnNldCA9IDA7XG4gICAgICBncHVJbnN0YW5jZURhdGFCdWZmZXJzLmZvckVhY2goKGJ1ZmZlciwgaSkgPT4ge1xuICAgICAgICAvLyBUaGUgcmVzdCBvZiB0aGUgcmVnaW9uIGlzIG5vdCB0YWtlbiB5ZXQsIHNvIGl0IHN0YXlzIHplcm8uXG4gICAgICAgIHRoaXMuX191cGxvYWREYXRhVGV4dHVyZVRleGVscyhcbiAgICAgICAgICBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlci5nZXRBcnJheUJ1ZmZlcigpKSxcbiAgICAgICAgICBkc3RCeXRlT2Zmc2V0LFxuICAgICAgICAgIGRzdEJ5dGVPZmZzZXQsXG4gICAgICAgICAgZHN0Qnl0ZU9mZnNldCArIGJ1ZmZlci50YWtlblNpemVJbkJ5dGUsXG4gICAgICAgICAgZGF0YVRleHR1cmVXaWR0aFxuICAgICAgICApO1xuICAgICAgICBkc3RCeXRlT2Zmc2V0ICs9IGluc3RhbmNlRGF0YVJlZ2lvblNpemVzW2ldO1xuICAgICAgfSk7XG4gICAgICBtb3JwaEJ1ZmZlcnMuZm9yRWFjaChidWZmZXIgPT4ge1xuICAgICAgICB0aGlzLl9fdXBsb2FkRGF0YVRleHR1cmVUZXhlbHMoXG4gICAgICAgICAgbmV3IEZsb2F0MzJBcnJheShidWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSksXG4gICAgICAgICAgZHN0Qnl0ZU9mZnNldCxcbiAgICAgICAgICBkc3RCeXRlT2Zmc2V0LFxuICAgICAgICAgIGRzdEJ5dGVPZmZzZXQgKyBidWZmZXIuYnl0ZUxlbmd0aCxcbiAgICAgICAgICBkYXRhVGV4dHVyZVdpZHRoXG4gICAgICAgICk7XG4gICAgICAgIGRzdEJ5dGVPZmZzZXQgKz0gYnVmZmVyLmJ5dGVMZW5ndGg7XG4gICAgICB9KTtcblxuICAgICAgLy8gVGhlIG5ldyB0ZXh0dXJlIGNvbnRhaW5zIGV2ZXJ5dGhpbmcsIGluY2x1ZGluZyB0aGUgbGlnaHQgY2x1c3RlcnMgYnVpbHQgb24gdGhlIENQVS5cbiAgICAgIHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtLl90YWtlRGlydHlCeXRlUmFuZ2VzKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgdGhlIGJ5dGVzIGBbc3RhcnQsIGVuZClgIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSAoMTYtYnl0ZSBhbGlnbmVkLCBpbiB0aGUgY29uY2F0ZW5hdGVkIGxheWVycykgdG8gdGhlXG4gICAqIGRhdGEgdGV4dHVyZSwgd2hlcmUgdGV4ZWwgYG5gIGhvbGRzIGJ5dGVzIGAxNm5gIHRvIGAxNm4gKyAxNWAuIFRoZSByYW5nZSBpcyBzcGxpdCBpbnRvIGEgcGFydGlhbCBmaXJzdCByb3csIGZ1bGxcbiAgICogcm93cyBhbmQgYSBwYXJ0aWFsIGxhc3Qgcm93LlxuICAgKlxuICAgKiBAcGFyYW0gbGF5ZXJBcnJheSAtIFRoZSB3aG9sZSBtZW1vcnkgb2YgdGhlIGxheWVyIHRoYXQgY29udGFpbnMgdGhlIHJhbmdlXG4gICAqIEBwYXJhbSBsYXllckJ5dGVPZmZzZXQgLSBUaGUgYnl0ZSBvZmZzZXQgb2YgdGhlIGxheWVyIGluIHRoZSBjb25jYXRlbmF0ZWQgbGF5ZXJzXG4gICAqL1xuICBwcml2YXRlIF9fdXBsb2FkRGF0YVRleHR1cmVUZXhlbHMoXG4gICAgbGF5ZXJBcnJheTogRmxvYXQzMkFycmF5LFxuICAgIGxheWVyQnl0ZU9mZnNldDogbnVtYmVyLFxuICAgIHN0YXJ0OiBudW1iZXIsXG4gICAgZW5kOiBudW1iZXIsXG4gICAgd2lkdGg6IG51bWJlclxuICApIHtcbiAgICBjb25zdCByZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBsZXQgdGV4ZWwgPSBNYXRoLmZsb29yKHN0YXJ0IC8gMTYpO1xuICAgIGNvbnN0IGVuZFRleGVsID0gTWF0aC5jZWlsKGVuZCAvIDE2KTtcbiAgICBjb25zdCBsYXllclRleGVsID0gbGF5ZXJCeXRlT2Zmc2V0IC8gMTY7XG4gICAgY29uc3QgdXBsb2FkID0gKHg6IG51bWJlciwgeTogbnVtYmVyLCB3OiBudW1iZXIsIGg6IG51bWJlciwgZmlyc3RUZXhlbDogbnVtYmVyKSA9PiB7XG4gICAgICBjb25zdCBmcm9tID0gKGZpcnN0VGV4ZWwgLSBsYXllclRleGVsKSAqIDQ7XG4gICAgICByZXBvc2l0b3J5LnVwZGF0ZVRleHR1cmUodGhpcy5fX2RhdGFUZXh0dXJlVWlkLCBsYXllckFycmF5LnN1YmFycmF5KGZyb20sIGZyb20gKyB3ICogaCAqIDQpLCB7XG4gICAgICAgIGxldmVsOiAwLFxuICAgICAgICBvZmZzZXRYOiB4LFxuICAgICAgICBvZmZzZXRZOiB5LFxuICAgICAgICB3aWR0aDogdyxcbiAgICAgICAgaGVpZ2h0OiBoLFxuICAgICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICAgIHR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICB9KTtcbiAgICB9O1xuICAgIHdoaWxlICh0ZXhlbCA8IGVuZFRleGVsKSB7XG4gICAgICBjb25zdCB4ID0gdGV4ZWwgJSB3aWR0aDtcbiAgICAgIGNvbnN0IHkgPSBNYXRoLmZsb29yKHRleGVsIC8gd2lkdGgpO1xuICAgICAgaWYgKHggIT09IDAgfHwgZW5kVGV4ZWwgLSB0ZXhlbCA8IHdpZHRoKSB7XG4gICAgICAgIC8vIGEgcGFydGlhbCByb3dcbiAgICAgICAgY29uc3QgY291bnQgPSBNYXRoLm1pbih3aWR0aCAtIHgsIGVuZFRleGVsIC0gdGV4ZWwpO1xuICAgICAgICB1cGxvYWQoeCwgeSwgY291bnQsIDEsIHRleGVsKTtcbiAgICAgICAgdGV4ZWwgKz0gY291bnQ7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICAvLyBmdWxsIHJvd3NcbiAgICAgICAgY29uc3Qgcm93cyA9IE1hdGguZmxvb3IoKGVuZFRleGVsIC0gdGV4ZWwpIC8gd2lkdGgpO1xuICAgICAgICB1cGxvYWQoMCwgeSwgd2lkdGgsIHJvd3MsIHRleGVsKTtcbiAgICAgICAgdGV4ZWwgKz0gcm93cyAqIHdpZHRoO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIHRoZSBjdXJyZW50IGRhdGEgdGV4dHVyZSBhbmQgZnJlZXMgYXNzb2NpYXRlZCBHUFUgcmVzb3VyY2VzLlxuICAgKiBUaGlzIG1ldGhvZCBzaG91bGQgYmUgY2FsbGVkIHdoZW4gdGhlIGRhdGEgdGV4dHVyZSBuZWVkcyB0byBiZSByZWNyZWF0ZWRcbiAgICogb3Igd2hlbiBjbGVhbmluZyB1cCByZXNvdXJjZXMuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIEFmdGVyIGNhbGxpbmcgdGhpcyBtZXRob2QsIHRoZSBkYXRhIHRleHR1cmUgVUlEIGlzIHJlc2V0IHRvIGFuIGludmFsaWQgc3RhdGUsXG4gICAqIGFuZCBhIG5ldyBkYXRhIHRleHR1cmUgd2lsbCBiZSBjcmVhdGVkIG9uIHRoZSBuZXh0IHJlbmRlcmluZyBjeWNsZS5cbiAgICovXG4gIGRlbGV0ZURhdGFUZXh0dXJlKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9fZGF0YVRleHR1cmVVaWQgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVUZXh0dXJlKHRoaXMuX19kYXRhVGV4dHVyZVVpZCk7XG4gICAgICB0aGlzLl9fZGF0YVRleHR1cmVVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICB9XG4gICAgdGhpcy5fX2luc3RhbmNlU2lkQ2FwYWNpdHkgPSAwO1xuICAgIHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoID0gMDtcbiAgICB0aGlzLl9fZGF0YVRleHR1cmVNb3JwaERhdGFCeXRlTGVuZ3RoID0gMDtcbiAgICAvLyBUaGUgb2xkIHRleHR1cmUgb2JqZWN0IGlzIGdvbmUsIHNvIHRoZSBuZXh0IGRyYXcgbXVzdCBiaW5kIHRoZSBwcm9ncmFtIGFuZCB0aGVcbiAgICAvLyBkYXRhIHRleHR1cmUgYWdhaW4gZXZlbiBpZiB0aGUgc2FtZSBzaGFkZXIgcHJvZ3JhbSBpcyBzdGlsbCBjdXJyZW50LlxuICAgIHRoaXMuX19sYXN0U2hhZGVyID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIH1cblxuICAvKipcbiAgICogUHJlcGFyZXMgdGhlIHJlbmRlcmluZyBwaXBlbGluZSBiZWZvcmUgYWN0dWFsIHJlbmRlcmluZyBiZWdpbnMuXG4gICAqIFRoaXMgbWV0aG9kIHVwZGF0ZXMgR1BVIHN0b3JhZ2UgKGRhdGEgdGV4dHVyZSBhbmQgVUJPKSBiYXNlZCBvbiBjb21wb25lbnRcbiAgICogdXBkYXRlIHN0YXRlcyBhbmQgbWFuYWdlcyBsaWdodCBjb21wb25lbnRzIGZvciB0aGUgY3VycmVudCBmcmFtZS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgY29uZGl0aW9uYWwgdXBkYXRlcyBiYXNlZCBvbiB3aGF0IGhhcyBjaGFuZ2VkOlxuICAgKiAtIEZ1bGwgdXBkYXRlOiBXaGVuIGFuaW1hdGlvbiwgdHJhbnNmb3Jtcywgc2NlbmUgZ3JhcGgsIG9yIG1hdGVyaWFscyBjaGFuZ2VcbiAgICogLSBDYW1lcmEtb25seSB1cGRhdGU6IFdoZW4gb25seSBjYW1lcmEgb3IgY2FtZXJhIGNvbnRyb2xsZXIgZGF0YSBjaGFuZ2VzXG4gICAqIC0gQWxzbyByZXRyaWV2ZXMgY3VycmVudCBsaWdodCBjb21wb25lbnRzIGZvciB0aGUgcmVuZGVyaW5nIHBhc3NcbiAgICpcbiAgICogVGhlIG1ldGhvZCB0cmFja3MgdXBkYXRlIGNvdW50cyB0byBhdm9pZCB1bm5lY2Vzc2FyeSBHUFUgdXBsb2FkcyBhbmRcbiAgICogcHJvdmlkZXMgb3B0aW1hbCBwZXJmb3JtYW5jZSBieSB1cGRhdGluZyBvbmx5IHdoYXQgaGFzIGNoYW5nZWQuXG4gICAqL1xuICBwcmVyZW5kZXIoKTogdm9pZCB7XG4gICAgLy8gVGhlIGluc3RhbmNlIFNJRCAvIHJlbWFwIHJlZ2lvbnMgYXJlIGFwcGVuZGVkIHRvIHRoZSBkYXRhIHRleHR1cmUuIFJlY3JlYXRlIGl0XG4gICAgLy8gd2hlbiB0aGUgbnVtYmVyIG9mIHN0YWJsZSBpbnN0YW5jZSBzbG90cyBvdXRncm93cyB0aGUgY3VycmVudGx5IHJlc2VydmVkIHJvd3MuXG4gICAgY29uc3QgaW5zdGFuY2VTaWRFbmFibGVkID1cbiAgICAgIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCAmJiB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmlzSW5zdGFuY2VTaWRUZXh0dXJlQ2FwYWJsZTtcbiAgICBpZiAoaW5zdGFuY2VTaWRFbmFibGVkKSB7XG4gICAgICBjb25zdCBzaWRUYWJsZSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZTtcbiAgICAgIGlmIChcbiAgICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCAmJlxuICAgICAgICBzaWRUYWJsZS51c2VkRW5kID4gdGhpcy5fX2luc3RhbmNlU2lkQ2FwYWNpdHlcbiAgICAgICkge1xuICAgICAgICB0aGlzLmRlbGV0ZURhdGFUZXh0dXJlKCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gUmUtdXBsb2FkIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSB3aGVuIGFueSBvZiBpdHMgc291cmNlcyBjaGFuZ2VkLiBUaGUgbGlnaHQgY2x1c3RlciBzeXN0ZW0gaXMgb25lIG9mIHRoZW06XG4gICAgLy8gaXQgd3JpdGVzIHRoZSBhbGwtbGlnaHQgbGlzdCBhbmQgdGhlIGNsdXN0ZXIgdGFibGVzIGludG8gdGhlIHNhbWUgZGF0YSwgc28gaXRzIGBkYXRhVmVyc2lvbmAgaGFzIHRvIGJlXG4gICAgLy8gY29tcGFyZWQgbGlrZSB0aGUgY29tcG9uZW50IHVwZGF0ZSBjb3VudHMuIChUaGUgY2x1c3RlciB0YWJsZXMgdGhlbXNlbHZlcyBhcmUgdXBsb2FkZWQgYXMgZGlydHkgcmFuZ2VzIGJ5XG4gICAgLy8gX19jcmVhdGVBbmRVcGRhdGVEYXRhVGV4dHVyZUlubmVyLilcbiAgICBpZiAoXG4gICAgICBBbmltYXRpb25Db21wb25lbnQuZ2V0SXNBbmltYXRpbmcodGhpcy5fX2VuZ2luZSkgfHxcbiAgICAgIFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuc3RhdGVWZXJzaW9uICE9PSB0aGlzLl9fbGFzdE1hdGVyaWFsc1VwZGF0ZUNvdW50IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLmxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbiAhPT0gdGhpcy5fX2xhc3RMaWdodENsdXN0ZXJEYXRhVmVyc2lvbiB8fFxuICAgICAgTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIHRoaXMuX19lbmdpbmUuX2dwdUluc3RhbmNlRGF0YVZlcnNpb24gIT09IHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhVmVyc2lvbiB8fFxuICAgICAgdGhpcy5fX2RhdGFUZXh0dXJlVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZFxuICAgICkge1xuICAgICAgLy8gU2V0dXAgR1BVIFN0b3JhZ2UgKERhdGEgVGV4dHVyZSAmIFVCTylcbiAgICAgIHRoaXMuX19jcmVhdGVBbmRVcGRhdGVEYXRhVGV4dHVyZSgpO1xuICAgICAgdGhpcy5fX2NyZWF0ZUFuZFVwZGF0ZVVCTygpO1xuICAgICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgPSBTY2VuZUdyYXBoQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudENhbWVyYVVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gX2dldENhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0TWF0ZXJpYWxzVXBkYXRlQ291bnQgPSB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5zdGF0ZVZlcnNpb247XG4gICAgICB0aGlzLl9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uID0gdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb247XG4gICAgICB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50ID0gTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24gPSB0aGlzLl9fZW5naW5lLl9ncHVJbnN0YW5jZURhdGFWZXJzaW9uO1xuICAgIH1cblxuICAgIGlmIChcbiAgICAgIEJsZW5kU2hhcGVDb21wb25lbnQudXBkYXRlQ291bnQgIT09IHRoaXMuX19sYXN0QmxlbmRTaGFwZUNvbXBvbmVudHNVcGRhdGVDb3VudEZvcldlaWdodHMgfHxcbiAgICAgIEJsZW5kU2hhcGVDb21wb25lbnQuZ2V0Q291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzKHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzXG4gICAgKSB7XG4gICAgICB0aGlzLl9fdXBkYXRlTW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlcigpO1xuICAgICAgdGhpcy5fX2xhc3RCbGVuZFNoYXBlQ29tcG9uZW50c1VwZGF0ZUNvdW50Rm9yV2VpZ2h0cyA9IEJsZW5kU2hhcGVDb21wb25lbnQudXBkYXRlQ291bnQ7XG4gICAgICB0aGlzLl9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzID0gQmxlbmRTaGFwZUNvbXBvbmVudC5nZXRDb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHModGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5fbWFrZVNoYWRlckludmFsaWRhdGVUb01vcnBoTWF0ZXJpYWxzKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX19zZXR0bGVQcmV2aW91c01vcnBoV2VpZ2h0cygpO1xuICAgIH1cblxuICAgIHRoaXMuX191cGRhdGVNb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVycygpO1xuXG4gICAgdGhpcy5fX2xpZ2h0Q29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoTGlnaHRDb21wb25lbnQpIGFzXG4gICAgICB8IExpZ2h0Q29tcG9uZW50W11cbiAgICAgIHwgdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdW5pZm9ybSBidWZmZXJzIGNvbnRhaW5pbmcgbW9ycGggdGFyZ2V0IHdlaWdodHMgZm9yIGJsZW5kIHNoYXBlIGFuaW1hdGlvbi5cbiAgICogQ29waWVzIHdlaWdodCB2YWx1ZXMgZnJvbSBibGVuZCBzaGFwZSBjb21wb25lbnRzIHRvIEdQVS1hY2Nlc3NpYmxlIHVuaWZvcm0gYnVmZmVycy5cbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVNb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyKGlzTmV3QnVmZmVyID0gZmFsc2UpIHtcbiAgICBjb25zdCBtZW1vcnlNYW5hZ2VyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyO1xuICAgIGNvbnN0IGJsZW5kU2hhcGVEYXRhQnVmZmVyOiBCdWZmZXIgfCB1bmRlZmluZWQgPSBtZW1vcnlNYW5hZ2VyLmdldEJ1ZmZlcihCdWZmZXJVc2UuR1BVVmVydGV4RGF0YSk7XG4gICAgaWYgKGJsZW5kU2hhcGVEYXRhQnVmZmVyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKGJsZW5kU2hhcGVEYXRhQnVmZmVyLnRha2VuU2l6ZUluQnl0ZSA9PT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGVsZW1lbnROdW1Ub0NvcHkgPSBCbGVuZFNoYXBlQ29tcG9uZW50Ll93cml0ZU1vcnBoV2VpZ2h0c1VuaWZvcm1BcnJheShcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c1R5cGVkQXJyYXkhLFxuICAgICAgaXNOZXdCdWZmZXJcbiAgICApO1xuICAgIHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzU2V0dGxlZCA9IGZhbHNlO1xuICAgIGlmIChlbGVtZW50TnVtVG9Db3B5ID4gMCkge1xuICAgICAgdGhpcy5fX3VwbG9hZE1vcnBoV2VpZ2h0cyhlbGVtZW50TnVtVG9Db3B5KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fdXBsb2FkTW9ycGhXZWlnaHRzKGVsZW1lbnROdW1Ub0NvcHk6IG51bWJlcikge1xuICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkudXBkYXRlVW5pZm9ybUJ1ZmZlcihcbiAgICAgIHRoaXMuX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkLFxuICAgICAgdGhpcy5fX3VuaWZvcm1Nb3JwaFdlaWdodHNUeXBlZEFycmF5ISxcbiAgICAgIDAsXG4gICAgICBlbGVtZW50TnVtVG9Db3B5XG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYWtlcyB0aGUgd2VpZ2h0cyBvZiB0aGUgcHJldmlvdXMgZnJhbWUgaW4gdGhlIG1vcnBoIHdlaWdodHMgdW5pZm9ybSBidWZmZXIgZXF1YWwgdG8gdGhlIGN1cnJlbnQgd2VpZ2h0cyBvbmNlXG4gICAqIHRoZSB3ZWlnaHRzIHN0b3BwZWQgY2hhbmdpbmcgKHRlbXBvcmFsIGFudGktYWxpYXNpbmcgb25seSkuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dGxlUHJldmlvdXNNb3JwaFdlaWdodHMoKSB7XG4gICAgaWYgKHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzU2V0dGxlZCB8fCB0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c1R5cGVkQXJyYXkgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9faXNQcmV2aW91c01vcnBoV2VpZ2h0c1NldHRsZWQgPSB0cnVlO1xuICAgIGNvbnN0IGVsZW1lbnROdW1Ub0NvcHkgPSBCbGVuZFNoYXBlQ29tcG9uZW50Ll9zZXR0bGVQcmV2aW91c01vcnBoV2VpZ2h0cyhcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICB0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c1R5cGVkQXJyYXlcbiAgICApO1xuICAgIGlmIChlbGVtZW50TnVtVG9Db3B5ID4gMCkge1xuICAgICAgdGhpcy5fX3VwbG9hZE1vcnBoV2VpZ2h0cyhlbGVtZW50TnVtVG9Db3B5KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB3aGV0aGVyIFVuaWZvcm0gQnVmZmVyIE9iamVjdHMgKFVCTykgc2hvdWxkIGJlIHVzZWQgZm9yIGRhdGEgc3RvcmFnZS5cbiAgICogVUJPcyBhcmUgb25seSB1c2VkIHdoZW4gYm90aCBXZWJHTCAyLjAgaXMgYXZhaWxhYmxlIGFuZCBVQk8gdXNhZ2UgaXMgZW5hYmxlZCBpbiBjb25maWd1cmF0aW9uLlxuICAgKlxuICAgKiBAcmV0dXJucyB0cnVlIGlmIFVCT3Mgc2hvdWxkIGJlIHVzZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBVQk9zIHByb3ZpZGUgbW9yZSBlZmZpY2llbnQgdW5pZm9ybSBkYXRhIHRyYW5zZmVyIGZvciBXZWJHTCAyLjAgY29udGV4dHNcbiAgICogYW5kIGNhbiBzdG9yZSBsYXJnZXIgYW1vdW50cyBvZiB1bmlmb3JtIGRhdGEgY29tcGFyZWQgdG8gaW5kaXZpZHVhbCB1bmlmb3Jtcy5cbiAgICovXG4gIHByaXZhdGUgX19pc1Vib1VzZSgpIHtcbiAgICByZXR1cm4gKFxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciEuaXNXZWJHTDIgJiYgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNVYm9FbmFibGVkXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuZCB1cGRhdGVzIHRoZSBVbmlmb3JtIEJ1ZmZlciBPYmplY3QgKFVCTykgd2l0aCBjdXJyZW50IHNoYWRlciBkYXRhLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBvbmx5IGFjdGl2ZSB3aGVuIFVCTyB1c2FnZSBpcyBlbmFibGVkIGFuZCBXZWJHTCAyLjAgaXMgYXZhaWxhYmxlLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgVUJPIHN0b3JlcyB0aGUgc2FtZSBkYXRhIGFzIHRoZSBkYXRhIHRleHR1cmUgYnV0IGluIGEgZGlmZmVyZW50IGZvcm1hdFxuICAgKiBvcHRpbWl6ZWQgZm9yIHVuaWZvcm0gYnVmZmVyIGFjY2Vzcy4gVGhpcyBtZXRob2QgaGFuZGxlczpcbiAgICogLSBJbml0aWFsIFVCTyBjcmVhdGlvbiB3aXRoIHByb3BlciBzaXplIGFsbG9jYXRpb25cbiAgICogLSBVcGRhdGluZyBleGlzdGluZyBVQk8gd2l0aCBuZXcgZGF0YSBmcm9tIEdQVSBpbnN0YW5jZSBidWZmZXJcbiAgICogLSBSZXNwZWN0aW5nIGFsaWdubWVudCByZXF1aXJlbWVudHMgZm9yIHVuaWZvcm0gYnVmZmVyIGxheW91dHNcbiAgICovXG4gIHByaXZhdGUgX19jcmVhdGVBbmRVcGRhdGVVQk8oKSB7XG4gICAgaWYgKHRoaXMuX19pc1Vib1VzZSgpKSB7XG4gICAgICBjb25zdCBnbHcgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgICAgY29uc3QgYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgPSBnbHchLmdldEFsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplKCk7XG4gICAgICBjb25zdCBtYXhDb252ZW50aW9uQmxvY2tzID0gZ2x3IS5nZXRNYXhDb252ZW50aW9uVW5pZm9ybUJsb2NrcygpO1xuICAgICAgY29uc3QgbWVtb3J5TWFuYWdlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlcjtcbiAgICAgIGNvbnN0IGJ1ZmZlcjogQnVmZmVyIHwgdW5kZWZpbmVkID0gbWVtb3J5TWFuYWdlci5nZXRCdWZmZXIoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSk7XG4gICAgICBpZiAodGhpcy5fX2RhdGFVQk9VaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICAgIHRoaXMuX19kYXRhVUJPVWlkID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXR1cFVuaWZvcm1CdWZmZXJEYXRhQXJlYShcbiAgICAgICAgICBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlciEuZ2V0QXJyYXlCdWZmZXIoKSlcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IGFycmF5ID0gbmV3IEZsb2F0MzJBcnJheShidWZmZXIhLmdldEFycmF5QnVmZmVyKCkpO1xuICAgICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnVwZGF0ZVVuaWZvcm1CdWZmZXIoXG4gICAgICAgICAgdGhpcy5fX2RhdGFVQk9VaWQsXG4gICAgICAgICAgYXJyYXksXG4gICAgICAgICAgMCxcbiAgICAgICAgICAoYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgKiBtYXhDb252ZW50aW9uQmxvY2tzKSAvIDQgLy8gKDQgYnl0ZXMgdW5pdClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXR0YWNoZXMgR1BVIGRhdGEgZm9yIGEgcHJpbWl0aXZlIChwbGFjZWhvbGRlciBpbXBsZW1lbnRhdGlvbikuXG4gICAqIFRoaXMgbWV0aG9kIGlzIHBhcnQgb2YgdGhlIENHQVBJU3RyYXRlZ3kgaW50ZXJmYWNlIGJ1dCBpcyBub3QgdXNlZFxuICAgKiBpbiB0aGUgZGF0YSB0ZXh0dXJlIHN0cmF0ZWd5IHNpbmNlIGRhdGEgaXMgaGFuZGxlZCB0aHJvdWdoIHRleHR1cmVzLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0byBhdHRhY2ggR1BVIGRhdGEgZm9yXG4gICAqL1xuICBhdHRhY2hHUFVEYXRhKF9wcmltaXRpdmU6IFByaW1pdGl2ZSk6IHZvaWQge31cblxuICAvKipcbiAgICogSW50ZXJuYWwgR1BVIGRhdGEgYXR0YWNobWVudCAocGxhY2Vob2xkZXIgaW1wbGVtZW50YXRpb24pLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBwYXJ0IG9mIHRoZSBpbnRlcmZhY2UgYnV0IG5vdCBhY3RpdmVseSB1c2VkIGluIGRhdGEgdGV4dHVyZSBzdHJhdGVneS5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMIHJlbmRlcmluZyBjb250ZXh0XG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtIC0gVGhlIHNoYWRlciBwcm9ncmFtIHRvIGF0dGFjaCBkYXRhIHRvXG4gICAqL1xuICBhdHRhY2hHUFVEYXRhSW5uZXIoX2dsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQsIF9zaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pIHt9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIHZlcnRleCBkYXRhIGZvciBhIHByaW1pdGl2ZSAocGxhY2Vob2xkZXIgaW1wbGVtZW50YXRpb24pLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBwYXJ0IG9mIHRoZSBpbnRlcmZhY2UgYnV0IGRlbGVnYXRlcyB0byBhdHRhY2hWZXJ0ZXhEYXRhSW5uZXIuXG4gICAqXG4gICAqIEBwYXJhbSBpIC0gSW5kZXggcGFyYW1ldGVyICh1bnVzZWQgaW4gdGhpcyBpbXBsZW1lbnRhdGlvbilcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdG8gYXR0YWNoIHZlcnRleCBkYXRhIGZvclxuICAgKiBAcGFyYW0gZ2x3IC0gVGhlIFdlYkdMIGNvbnRleHQgd3JhcHBlclxuICAgKiBAcGFyYW0gaW5zdGFuY2VJREJ1ZmZlclVpZCAtIFRoZSBpbnN0YW5jZSBJRCBidWZmZXIgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBhdHRhY2hWZXJ0ZXhEYXRhKFxuICAgIF9pOiBudW1iZXIsXG4gICAgX3ByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIF9nbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIsXG4gICAgX2luc3RhbmNlSURCdWZmZXJVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGVcbiAgKTogdm9pZCB7fVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBpbXBsZW1lbnRhdGlvbiBmb3IgYXR0YWNoaW5nIHZlcnRleCBkYXRhIHRvIHRoZSByZW5kZXJpbmcgcGlwZWxpbmUuXG4gICAqIFRoaXMgbWV0aG9kIGJpbmRzIHRoZSBhcHByb3ByaWF0ZSBWZXJ0ZXggQXJyYXkgT2JqZWN0IChWQU8pIG9yIHNldHMgdXBcbiAgICogdmVydGV4IGF0dHJpYnV0ZSBwb2ludGVycyBhbmQgZWxlbWVudCBidWZmZXIgYmluZGluZ3MuXG4gICAqXG4gICAqIEBwYXJhbSBtZXNoIC0gVGhlIG1lc2ggY29udGFpbmluZyB0aGUgdmVydGV4IGRhdGFcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBzcGVjaWZpYyBwcmltaXRpdmUgd2l0aGluIHRoZSBtZXNoXG4gICAqIEBwYXJhbSBwcmltaXRpdmVJbmRleCAtIEluZGV4IG9mIHRoZSBwcmltaXRpdmUgd2l0aGluIHRoZSBtZXNoXG4gICAqIEBwYXJhbSBnbHcgLSBUaGUgV2ViR0wgY29udGV4dCB3cmFwcGVyIGZvciBXZWJHTCBvcGVyYXRpb25zXG4gICAqIEBwYXJhbSBpbnN0YW5jZUlEQnVmZmVyVWlkIC0gUmVzb3VyY2UgaGFuZGxlIGZvciBpbnN0YW5jZSBJRCBidWZmZXJcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB0d28gc2NlbmFyaW9zOlxuICAgKiAtIElmIGEgVkFPIGV4aXN0cywgaXQgc2ltcGx5IGJpbmRzIHRoZSBWQU8gKG1vc3QgZWZmaWNpZW50KVxuICAgKiAtIElmIG5vIFZBTyBleGlzdHMsIGl0IG1hbnVhbGx5IHNldHMgdXAgdmVydGV4IGF0dHJpYnV0ZXMgYW5kIGluZGV4IGJ1ZmZlclxuICAgKi9cbiAgYXR0YWNoVmVydGV4RGF0YUlubmVyKFxuICAgIG1lc2g6IE1lc2gsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgcHJpbWl0aXZlSW5kZXg6IEluZGV4LFxuICAgIGdsdzogV2ViR0xDb250ZXh0V3JhcHBlcixcbiAgICBfaW5zdGFuY2VJREJ1ZmZlclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZVxuICApOiB2b2lkIHtcbiAgICAvLyBiaW5kXG4gICAgY29uc3QgdmFvID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHTFJlc291cmNlKFxuICAgICAgbWVzaC5nZXRWYW9VaWRzKHByaW1pdGl2ZUluZGV4KVxuICAgICkgYXMgV2ViR0xWZXJ0ZXhBcnJheU9iamVjdE9FUztcbiAgICBpZiAodmFvICE9IG51bGwpIHtcbiAgICAgIGdsdy5iaW5kVmVydGV4QXJyYXkodmFvKTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gVGhlIHByZXZpb3VzIGRyYXcgbWF5IGhhdmUgbGVmdCBpdHMgVkFPIGJvdW5kLiBVbmJpbmQgaXQgc28gdGhhdCB0aGUgYXR0cmlidXRlIHNldHVwIGJlbG93XG4gICAgICAvLyBnb2VzIHRvIHRoZSBkZWZhdWx0IHZlcnRleCBhcnJheSBpbnN0ZWFkIG9mIG92ZXJ3cml0aW5nIHRoYXQgVkFPLlxuICAgICAgZ2x3LmJpbmRWZXJ0ZXhBcnJheShudWxsKTtcbiAgICAgIGNvbnN0IHZlcnRleEhhbmRsZXMgPSBwcmltaXRpdmUudmVydGV4SGFuZGxlcyE7XG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFZlcnRleERhdGFUb1BpcGVsaW5lKHZlcnRleEhhbmRsZXMsIHByaW1pdGl2ZSwgbWVzaC5fdmFyaWF0aW9uVkJPVWlkKTtcbiAgICAgIGNvbnN0IGlibyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZSh2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZSEpIGFzIFdlYkdMQnVmZmVyO1xuICAgICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgaWJvKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGV0YWNoZXMgdmVydGV4IGRhdGEgYWZ0ZXIgcmVuZGVyaW5nIHRvIGtlZXAgVkFPIHN0YXRlIGlzb2xhdGVkIGZyb20gZXh0ZXJuYWwgcmVuZGVyZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x3IC0gVGhlIFdlYkdMIGNvbnRleHQgd3JhcHBlciBmb3IgV2ViR0wgb3BlcmF0aW9uc1xuICAgKi9cbiAgZGV0dGFjaFZlcnRleERhdGEoZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyKTogdm9pZCB7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgIGdsdy5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgbnVsbCk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHTFN0cmF0ZWd5V2ViR0wyLlxuICAgKiBDcmVhdGVzIHRoZSBpbnN0YW5jZSBpZiBpdCBkb2Vzbid0IGV4aXN0IGFuZCBpbml0aWFsaXplcyB0aGUgV2ViWFIgc3lzdGVtIHJlZmVyZW5jZS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHTFN0cmF0ZWd5V2ViR0wyXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGVuc3VyZXMgb25seSBvbmUgaW5zdGFuY2Ugb2YgdGhlIHN0cmF0ZWd5IGV4aXN0cyB0aHJvdWdob3V0IHRoZSBhcHBsaWNhdGlvblxuICAgKiBhbmQgcHJvcGVybHkgaW5pdGlhbGl6ZXMgdGhlIFdlYlhSIHN5c3RlbSBmb3IgVlIvQVIgcmVuZGVyaW5nIGNhcGFiaWxpdGllcy5cbiAgICovXG4gIHN0YXRpYyBpbml0KGVuZ2luZTogRW5naW5lKSB7XG4gICAgcmV0dXJuIG5ldyBXZWJHTFN0cmF0ZWd5V2ViR0wyKGVuZ2luZSk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY3VycmVudCBjb21wb25lbnQgU0lEcyBmb3IgZWFjaCBkaXNwbGF5IGluZGV4IGluIFZSL25vbi1WUiByZW5kZXJpbmcuXG4gICAqIFRoaXMgbWV0aG9kIGNvbmZpZ3VyZXMgY2FtZXJhIGNvbXBvbmVudCBTSURzIGJhc2VkIG9uIHRoZSByZW5kZXJpbmcgbW9kZVxuICAgKiBhbmQgZGlzcGxheSBjb25maWd1cmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSBjdXJyZW50IHJlbmRlciBwYXNzIGJlaW5nIHByb2Nlc3NlZFxuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBkaXNwbGF5IGluZGV4ICgwIG9yIDEgZm9yIHN0ZXJlbyByZW5kZXJpbmcpXG4gICAqIEBwYXJhbSBpc1ZSTWFpblBhc3MgLSBXaGV0aGVyIHRoaXMgaXMgYSBWUiBtYWluIHJlbmRlcmluZyBwYXNzXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIEZvciBWUiByZW5kZXJpbmc6XG4gICAqIC0gVXNlcyBXZWJYUiBzeXN0ZW0gdG8gZ2V0IGFwcHJvcHJpYXRlIGNhbWVyYSBjb21wb25lbnQgU0lEXG4gICAqIC0gSGFuZGxlcyBib3RoIG11bHRpdmlldyBhbmQgc2VwYXJhdGUgZXllIHJlbmRlcmluZ1xuICAgKiBGb3Igbm9uLVZSIHJlbmRlcmluZzpcbiAgICogLSBVc2VzIHRoZSByZW5kZXIgcGFzcyBjYW1lcmEgb3IgZmFsbHMgYmFjayB0byBjdXJyZW50IGNhbWVyYVxuICAgKiAtIFNldHMgY2FtZXJhIGNvbXBvbmVudCBTSUQgdG8gLTEgaWYgbm8gY2FtZXJhIGlzIGF2YWlsYWJsZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaERpc3BsYXlJZHgocmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogMCB8IDEsIGlzVlJNYWluUGFzczogYm9vbGVhbikge1xuICAgIGlmIChpc1ZSTWFpblBhc3MpIHtcbiAgICAgIGxldCBjYW1lcmFDb21wb25lbnRTaWQgPSAtMTtcbiAgICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgICBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlKSB7XG4gICAgICAgIGlmICh3ZWJ4clN5c3RlbS5pc011bHRpVmlldygpKSB7XG4gICAgICAgICAgY2FtZXJhQ29tcG9uZW50U2lkID0gd2VieHJTeXN0ZW0uX2dldENhbWVyYUNvbXBvbmVudFNJREF0KDApO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGNhbWVyYUNvbXBvbmVudFNpZCA9IHdlYnhyU3lzdGVtLl9nZXRDYW1lcmFDb21wb25lbnRTSURBdChkaXNwbGF5SWR4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF0gPSBjYW1lcmFDb21wb25lbnRTaWQ7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIE5vbi1WUiBSZW5kZXJpbmdcbiAgICAgIGxldCBjYW1lcmFDb21wb25lbnQgPSByZW5kZXJQYXNzLmNhbWVyYUNvbXBvbmVudDtcbiAgICAgIGlmIChjYW1lcmFDb21wb25lbnQgPT0gbnVsbCkge1xuICAgICAgICAvLyBpZiB0aGUgcmVuZGVyUGFzcyBoYXMgbm8gY2FtZXJhQ29tcG9uZW50LCB0cnkgdG8gZ2V0IHRoZSBjdXJyZW50IGNhbWVyYUNvbXBvbmVudFxuICAgICAgICBjYW1lcmFDb21wb25lbnQgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFxuICAgICAgICAgIENhbWVyYUNvbXBvbmVudCxcbiAgICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICAgICApIGFzIENhbWVyYUNvbXBvbmVudDtcbiAgICAgIH1cbiAgICAgIGlmIChjYW1lcmFDb21wb25lbnQpIHtcbiAgICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF0gPSBjYW1lcmFDb21wb25lbnQuY29tcG9uZW50U0lEO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF0gPSAtMTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY3VycmVudCBjb21wb25lbnQgU0lEcyBmb3IgZWFjaCBwcmltaXRpdmUgYmVpbmcgcmVuZGVyZWQuXG4gICAqIFRoaXMgbWV0aG9kIHVwZGF0ZXMgdGhlIGdsb2JhbCBjb21wb25lbnQgU0lEIGFycmF5IHdpdGggbWF0ZXJpYWwtc3BlY2lmaWMgaW5mb3JtYXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgYmVpbmcgdXNlZCBmb3IgcmVuZGVyaW5nXG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtIC0gVGhlIGFjdGl2ZSBzaGFkZXIgcHJvZ3JhbVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBlbnN1cmVzIHRoZSBzaGFkZXIgaGFzIGFjY2VzcyB0byB0aGUgY29ycmVjdCBtYXRlcmlhbCBTSURcbiAgICogYW5kIGluaXRpYWxpemVzIHRoZSBjb21wb25lbnQgU0lEIGFycmF5IGlmIGl0IGhhc24ndCBiZWVuIHNldCB1cCB5ZXQuXG4gICAqIFRoZSBtYXRlcmlhbCBTSUQgaXMgc3RvcmVkIGF0IGluZGV4IDAgb2YgdGhlIGNvbXBvbmVudCBTSUQgYXJyYXkuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0Q3VycmVudENvbXBvbmVudFNJRHNGb3JFYWNoUHJpbWl0aXZlKFxuICAgIF9nbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0LFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBfc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtXG4gICkge1xuICAgIGlmICh0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzID0gdGhpcy5fX2VuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRWYWx1ZSgnY3VycmVudENvbXBvbmVudFNJRHMnLCAwKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMhLl92WzBdID0gbWF0ZXJpYWwubWF0ZXJpYWxTSUQ7XG4gIH1cblxuICAvKipcbiAgICogUGFja3MgdGhlIHZpc2libGUgaW5zdGFuY2VzIG9mIGV2ZXJ5IG1lc2ggZHJhd24gaW4gdGhpcyBwYXNzIGludG8gdGhlIGVuZ2luZS13aWRlXG4gICAqIHJlbWFwIHRhYmxlIGFuZCB1cGxvYWRzIHRoZSBpbnN0YW5jZSBTSUQgLyByZW1hcCB0ZXh0dXJlcyBvbmNlIGJlZm9yZSBkcmF3aW5nLlxuICAgKiBUaGlzIG11c3QgaGFwcGVuIGJlZm9yZSBhbnkgZHJhdyBzbyB0aGF0IGEgbXVsdGktZHJhdyBiYXRjaCBzcGFubmluZyBzZXZlcmFsIG1lc2hlc1xuICAgKiBzZWVzIHRoZSByZW1hcCBlbnRyaWVzIG9mIGFsbCBpdHMgbWVzaGVzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwbG9hZEluc3RhbmNlVGFibGVzKFxuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgcHJpbWl0aXZlczogUHJpbWl0aXZlW10gfCBudWxsXG4gICk6IHZvaWQge1xuICAgIGlmICghdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBnbHcgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICBpZiAoZ2x3ID09IG51bGwgfHwgZ2x3LndlYmdsMkV4dE1EID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdGFibGUgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuICAgIGlmICghdGFibGUuaXNTdXBwb3J0ZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBjdWxsaW5nU3RhdGUgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2dldEluc3RhbmNlQ3VsbGluZ1N0YXRlKHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGFueUN1bGxlZCA9IGN1bGxpbmdTdGF0ZSAhPSBudWxsICYmIGN1bGxpbmdTdGF0ZS5jdWxsZWRFbnRpdHlDb3VudCA+IDA7XG4gICAgLy8gRXZlcnkgbWVzaCBzaG93cyBhbGwgb2YgaXRzIGluc3RhbmNlczogdGhlIHJlbWFwIHRhYmxlIGlzIHRoZSBpZGVudGl0eSwgc28gdGhlXG4gICAgLy8gdmVydGV4IHNoYWRlciBjYW4gaW5kZXggdGhlIFNJRCB0ZXhlbCBkaXJlY3RseSBhbmQgc2tpcCBhIGRlcGVuZGVudCBmZXRjaC5cbiAgICB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5ID0gYW55Q3VsbGVkID8gMCA6IDE7XG4gICAgaWYgKCFhbnlDdWxsZWQpIHtcbiAgICAgIC8vIFJlbWFwIGVudHJpZXMgYXJlIHVudXNlZCBhbmQgZXZlcnkgZHJhd24gbWVzaCdzIFNJRCByZWNvcmRzIGFyZSBhbHJlYWR5IHdyaXR0ZW4sXG4gICAgICAvLyBzbyBub3RoaW5nIGhhcyB0byBiZSBwYWNrZWQgZm9yIHRoaXMgcGFzcy5cbiAgICAgIHRoaXMuX191cGxvYWRJbnN0YW5jZVNpZERhdGFUZXh0dXJlKHRhYmxlKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBjdWxsZWRFbnRpdHlTdGFtcCA9IGN1bGxpbmdTdGF0ZSEuY3VsbGVkRW50aXR5U3RhbXA7XG4gICAgY29uc3QgY3VsbFRpY2sgPSBjdWxsaW5nU3RhdGUhLmN1bGxUaWNrO1xuICAgIGNvbnN0IGN1bGxpbmdJZCA9IGN1bGxpbmdTdGF0ZSEuY3VsbGluZ0lkO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlVWlkcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpXTtcbiAgICAgIGlmIChwcmltaXRpdmVVaWQgPT09IC0xKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlcyAhPSBudWxsID8gcHJpbWl0aXZlc1tpXSA6IFByaW1pdGl2ZS5nZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkKTtcbiAgICAgIGlmIChwcmltaXRpdmUgPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1lc2ggPSBwcmltaXRpdmUubWVzaCBhcyBNZXNoO1xuICAgICAgaWYgKG1lc2ggPT0gbnVsbCB8fCBtZXNoLl9yZW1hcFByZXBhc3NJZCA9PT0gY3VsbGluZ0lkKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgbWVzaC5fcmVtYXBQcmVwYXNzSWQgPSBjdWxsaW5nSWQ7XG4gICAgICBtZXNoLl9wYWNrVmlzaWJsZUluc3RhbmNlc1RvVmFyaWF0aW9uVkJPKGN1bGxlZEVudGl0eVN0YW1wLCBjdWxsVGljayk7XG4gICAgfVxuICAgIHRoaXMuX191cGxvYWRJbnN0YW5jZVNpZERhdGFUZXh0dXJlKHRhYmxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGxvYWRzIHRoZSBkaXJ0eSBpbnN0YW5jZSBTSUQgLyByZW1hcCByb3dzIGludG8gdGhlIGVuZ2luZSBkYXRhIHRleHR1cmUuXG4gICAqIFRoZSB0d28gdGFibGVzIGFyZSBzdG9yZWQgaW4gcmVzZXJ2ZWQgcm93cyBhZnRlciB0aGUgY29tcG9uZW50IGRhdGEsIHNvIHRoZVxuICAgKiBzaGFkZXIgY2FuIHJlYWQgdGhlbSBmcm9tIHRleHR1cmUgdW5pdCAwIGFuZCBubyBleHRyYSB0ZXh0dXJlIHVuaXQgaXMgY29uc3VtZWQuXG4gICAqL1xuICBwcml2YXRlIF9fdXBsb2FkSW5zdGFuY2VTaWREYXRhVGV4dHVyZSh0YWJsZTogSW5zdGFuY2VTaWRUYWJsZSk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9fZGF0YVRleHR1cmVVaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkIHx8IHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoIDw9IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdXNlZEVuZCA9IHRhYmxlLnVzZWRFbmQ7XG4gICAgaWYgKHVzZWRFbmQgPD0gMCkge1xuICAgICAgdGFibGUuY2xlYXJTaWREaXJ0eSgpO1xuICAgICAgdGFibGUuY2xlYXJSZW1hcERpcnR5KCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRhYmxlLnNpZERpcnR5KSB7XG4gICAgICB0aGlzLl9fdXBsb2FkSW5zdGFuY2VSZWdpb24odGhpcy5fX2luc3RhbmNlU2lkQmFzZVJvdywgdXNlZEVuZCwgKGRzdCwgdGV4ZWxPZmZzZXQsIGNvdW50KSA9PlxuICAgICAgICB0YWJsZS53cml0ZVNpZFRleGVscyhkc3QsIHRleGVsT2Zmc2V0LCBjb3VudClcbiAgICAgICk7XG4gICAgICB0YWJsZS5jbGVhclNpZERpcnR5KCk7XG4gICAgfVxuICAgIC8vIFdoZW4gbm8gaW5zdGFuY2UgaXMgY3VsbGVkIHRoZSBzaGFkZXIgc2tpcHMgdGhlIHJlbWFwIGxvb2t1cCwgc28gYSBzdGFsZSByZW1hcFxuICAgIC8vIHJlZ2lvbiBpcyBoYXJtbGVzcyBhbmQgdGhlIHVwbG9hZCBjYW4gYmUgZGVmZXJyZWQgdW50aWwgYSBjdWxsZWQgcGFzcyBuZWVkcyBpdC5cbiAgICBpZiAodGFibGUucmVtYXBEaXJ0eSAmJiB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5ID09PSAwKSB7XG4gICAgICB0aGlzLl9fdXBsb2FkSW5zdGFuY2VSZWdpb24odGhpcy5fX2luc3RhbmNlUmVtYXBCYXNlUm93LCBNYXRoLmNlaWwodXNlZEVuZCAvIDQpLCAoZHN0LCB0ZXhlbE9mZnNldCwgY291bnQpID0+XG4gICAgICAgIHRhYmxlLndyaXRlUmVtYXBUZXhlbHMoZHN0LCB0ZXhlbE9mZnNldCwgY291bnQpXG4gICAgICApO1xuICAgICAgdGFibGUuY2xlYXJSZW1hcERpcnR5KCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgYHRleGVsQ291bnRgIHRleGVscyBzdGFydGluZyBhdCBgYmFzZVJvd2AgdG8gdGhlIGRhdGEgdGV4dHVyZS4gUm93cyBhcmVcbiAgICogYHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoYCB0ZXhlbHMgd2lkZSwgc28gdGhlIGxhc3Qgcm93IGlzIHVwbG9hZGVkIHBhcnRpYWxseS5cbiAgICovXG4gIHByaXZhdGUgX191cGxvYWRJbnN0YW5jZVJlZ2lvbihcbiAgICBiYXNlUm93OiBudW1iZXIsXG4gICAgdGV4ZWxDb3VudDogbnVtYmVyLFxuICAgIGZpbGw6IChkc3Q6IEZsb2F0MzJBcnJheSwgdGV4ZWxPZmZzZXQ6IG51bWJlciwgY291bnQ6IG51bWJlcikgPT4gdm9pZFxuICApOiB2b2lkIHtcbiAgICBjb25zdCB3aWR0aCA9IHRoaXMuX19kYXRhVGV4dHVyZVdpZHRoO1xuICAgIGxldCByZW1haW5pbmcgPSB0ZXhlbENvdW50O1xuICAgIGxldCB0ZXhlbE9mZnNldCA9IDA7XG4gICAgbGV0IHJvdyA9IGJhc2VSb3c7XG4gICAgd2hpbGUgKHJlbWFpbmluZyA+IDApIHtcbiAgICAgIGNvbnN0IGNvdW50ID0gTWF0aC5taW4ocmVtYWluaW5nLCB3aWR0aCk7XG4gICAgICBjb25zdCBkYXRhID0gbmV3IEZsb2F0MzJBcnJheShjb3VudCAqIDQpO1xuICAgICAgZmlsbChkYXRhLCB0ZXhlbE9mZnNldCwgY291bnQpO1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS51cGRhdGVUZXh0dXJlKHRoaXMuX19kYXRhVGV4dHVyZVVpZCwgZGF0YSwge1xuICAgICAgICBsZXZlbDogMCxcbiAgICAgICAgb2Zmc2V0WDogMCxcbiAgICAgICAgb2Zmc2V0WTogcm93LFxuICAgICAgICB3aWR0aDogY291bnQsXG4gICAgICAgIGhlaWdodDogMSxcbiAgICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgICB0eXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgfSk7XG4gICAgICByZW1haW5pbmcgLT0gY291bnQ7XG4gICAgICB0ZXhlbE9mZnNldCArPSBjb3VudDtcbiAgICAgIHJvdysrO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBNYWluIHJlbmRlcmluZyBtZXRob2QgdGhhdCBwcm9jZXNzZXMgYWxsIHByaW1pdGl2ZXMgaW4gYSByZW5kZXIgcGFzcy5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyBkaWZmZXJlbnQgcHJpbWl0aXZlIHR5cGVzIChvcGFxdWUsIHRyYW5zbHVjZW50LCBibGVuZClcbiAgICogYW5kIG1hbmFnZXMgVlIvbm9uLVZSIHJlbmRlcmluZyBtb2Rlcy5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZVVpZHMgLSBBcnJheSBvZiBwcmltaXRpdmUgVUlEcyB0byByZW5kZXJcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29uZmlndXJhdGlvblxuICAgKiBAcGFyYW0gcmVuZGVyUGFzc1RpY2tDb3VudCAtIEN1cnJlbnQgdGljayBjb3VudCBmb3IgdGhlIHJlbmRlciBwYXNzXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGluZGV4IG9mIHRoZSBkaXNwbGF5IHRvIHJlbmRlciB0b1xuICAgKiBAcmV0dXJucyB0cnVlIGlmIGFueSBwcmltaXRpdmVzIHdlcmUgc3VjY2Vzc2Z1bGx5IHJlbmRlcmVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcHJvY2Vzc2VzIHByaW1pdGl2ZXMgaW4gdGhlIGZvbGxvd2luZyBvcmRlcjpcbiAgICogMS4gT3BhcXVlIHByaW1pdGl2ZXMgKGJhY2stdG8tZnJvbnQgZm9yIGRlcHRoIG9wdGltaXphdGlvbilcbiAgICogMi4gVHJhbnNsdWNlbnQgcHJpbWl0aXZlcyAoZnJvbnQtdG8tYmFjayBmb3IgcHJvcGVyIGJsZW5kaW5nKVxuICAgKiAzLiBCbGVuZCBwcmltaXRpdmVzIHdpdGggWi13cml0ZSBlbmFibGVkXG4gICAqIDQuIEJsZW5kIHByaW1pdGl2ZXMgd2l0aG91dCBaLXdyaXRlXG4gICAqXG4gICAqIFRoZSBtZXRob2QgYWxzbyBoYW5kbGVzIGJ1ZmZlci1sZXNzIHJlbmRlcmluZyBtb2RlIGZvciBzcGVjaWFsIGNhc2VzXG4gICAqIGFuZCBtYW5hZ2VzIGRlcHRoIG1hc2sgc2V0dGluZ3MgZm9yIGRpZmZlcmVudCBwcmltaXRpdmUgdHlwZXMuXG4gICAqL1xuICBjb21tb25fJHJlbmRlcihcbiAgICBwcmltaXRpdmVVaWRzOiBQcmltaXRpdmVVSURbXSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IENvdW50LFxuICAgIF9kaXNwbGF5SWR4OiBJbmRleFxuICApIHtcbiAgICBpZiAodHlwZW9mIHNwZWN0b3IgIT09ICd1bmRlZmluZWQnKSB7XG4gICAgICBzcGVjdG9yLnNldE1hcmtlcignfCAgfCAgV2ViR0wyOmNvbW1vbl8kcmVuZGVyIycpO1xuICAgIH1cbiAgICBjb25zdCBnbHcgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyITtcbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGNvbnN0IGlzVlJNYWluUGFzcyA9IFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QuaXNWck1haW5QYXNzKHRoaXMuX19lbmdpbmUsIHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGRpc3BsYXlDb3VudCA9IFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QuZ2V0RGlzcGxheUNvdW50KGlzVlJNYWluUGFzcywgdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQpO1xuICAgIC8vIFRoZSBzb3J0IHB1Ymxpc2hlcyB0aGUgcHJpbWl0aXZlcyBpbiB0aGUgc2FtZSBvcmRlciBhcyB0aGVpciB1aWRzLCBzbyB0aGUgaG90IGxvb3BzIGNhblxuICAgIC8vIHNraXAgYSByZXBvc2l0b3J5IGxvb2t1cCBwZXIgcHJpbWl0aXZlLiBUaGUgY2hlY2sga2VlcHMgdGhpcyB2YWxpZCBmb3IgY2FsbGVycyB0aGF0IHBhc3NcbiAgICAvLyBhbm90aGVyIGFycmF5IChlLmcuIGEgY2xvbmVkIHJlbmRlciBwYXNzKS5cbiAgICBjb25zdCBwcmltaXRpdmVzID0gcmVuZGVyUGFzcy5fbGFzdFByaW1pdGl2ZVVpZHMgPT09IHByaW1pdGl2ZVVpZHMgPyByZW5kZXJQYXNzLl9sYXN0UHJpbWl0aXZlcyA6IG51bGw7XG5cbiAgICBpZiAocmVuZGVyUGFzcy5pc0J1ZmZlckxlc3NSZW5kZXJpbmdNb2RlKCkpIHtcbiAgICAgIHRoaXMuX19yZW5kZXJXaXRob3V0QnVmZmVycyhnbCwgcmVuZGVyUGFzcywgaXNWUk1haW5QYXNzKTtcbiAgICAgIGdsLmRlcHRoTWFzayh0cnVlKTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cblxuICAgIHRoaXMuX191cGxvYWRJbnN0YW5jZVRhYmxlcyhwcmltaXRpdmVVaWRzLCByZW5kZXJQYXNzLCBwcmltaXRpdmVzKTtcblxuICAgIGxldCByZW5kZXJlZFNvbWV0aGluZyA9IGZhbHNlO1xuXG4gICAgLy8gRm9yIG9wYXF1ZSBwcmltaXRpdmVzXG4gICAgaWYgKHJlbmRlclBhc3MuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcykge1xuICAgICAgaWYgKCFyZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrKSB7XG4gICAgICAgIGdsLmRlcHRoTWFzayhmYWxzZSk7XG4gICAgICB9XG4gICAgICAvLyBEcmF3aW5nIGZyb20gdGhlIG5lYXJlc3Qgb2JqZWN0XG4gICAgICByZW5kZXJlZFNvbWV0aGluZyA9XG4gICAgICAgIHRoaXMuX19yZW5kZXJCdWNrZXQoXG4gICAgICAgICAgcHJpbWl0aXZlVWlkcyxcbiAgICAgICAgICBwcmltaXRpdmVzLFxuICAgICAgICAgIHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleCxcbiAgICAgICAgICAwLFxuICAgICAgICAgIC0xLFxuICAgICAgICAgIGdsdyxcbiAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICBkaXNwbGF5Q291bnRcbiAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICB9XG5cbiAgICBpZiAocmVuZGVyUGFzcy5fdG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIERyYXcgVHJhbnNsdWNlbnQgcHJpbWl0aXZlc1xuICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICB0aGlzLl9fcmVuZGVyQnVja2V0KFxuICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXggKyAxLFxuICAgICAgICAgIHJlbmRlclBhc3MuX2xhc3RUcmFuc2x1Y2VudEluZGV4LFxuICAgICAgICAgIDEsXG4gICAgICAgICAgZ2x3LFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIERyYXcgQmxlbmQgcHJpbWl0aXZlcyB3aXRoIFpXcml0ZVxuICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICB0aGlzLl9fcmVuZGVyQnVja2V0KFxuICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCArIDEsXG4gICAgICAgICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4LFxuICAgICAgICAgIDEsXG4gICAgICAgICAgZ2x3LFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIGRpc2FibGUgZGVwdGggd3JpdGUgZm9yIGJsZW5kIHByaW1pdGl2ZXNcbiAgICAgIGdsLmRlcHRoTWFzayhmYWxzZSk7XG5cbiAgICAgIC8vIERyYXcgQmxlbmQgcHJpbWl0aXZlcyB3aXRob3V0IFpXcml0ZVxuICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICB0aGlzLl9fcmVuZGVyQnVja2V0KFxuICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggKyAxLFxuICAgICAgICAgIHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCxcbiAgICAgICAgICAxLFxuICAgICAgICAgIGdsdyxcbiAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICBkaXNwbGF5Q291bnRcbiAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICB9XG5cbiAgICBnbC5kZXB0aE1hc2sodHJ1ZSk7XG5cbiAgICAvLyBEcmF3cyBsZWF2ZSB0aGVpciBWQU8gYm91bmQgKHNlZSBfX3JlbmRlcklubmVyKSwgc28gZGV0YWNoIG9uY2UgcGVyIHBhc3MgdG8ga2VlcCB0aGUgVkFPIHN0YXRlXG4gICAgLy8gaXNvbGF0ZWQgZnJvbSBleHRlcm5hbCByZW5kZXJlcnMgKGUuZy4gRWZmZWtzZWVyKSBhbmQgZnJvbSBvdGhlciBwYXNzZXMuXG4gICAgdGhpcy5kZXR0YWNoVmVydGV4RGF0YShnbHcpO1xuXG4gICAgdGhpcy5fX2xhc3RSZW5kZXJQYXNzVGlja0NvdW50ID0gcmVuZGVyUGFzc1RpY2tDb3VudDtcblxuICAgIC8vIHRoaXMuX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeS51bmJpbmRUZXh0dXJlU2FtcGxlcnMoKTtcblxuICAgIHJldHVybiByZW5kZXJlZFNvbWV0aGluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW5kZXJzIHByaW1pdGl2ZXMgd2l0aG91dCB1c2luZyB2ZXJ0ZXgvaW5kZXggYnVmZmVycy5cbiAgICogVGhpcyBzcGVjaWFsaXplZCByZW5kZXJpbmcgbW9kZSBpcyB1c2VkIGZvciBjZXJ0YWluIHR5cGVzIG9mIHByb2NlZHVyYWxcbiAgICogb3Igc2hhZGVyLWdlbmVyYXRlZCBnZW9tZXRyeS5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMIDIuMCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb25maWd1cmF0aW9uXG4gICAqIEBwYXJhbSBpc1ZSTWFpblBhc3MgLSBXaGV0aGVyIHRoaXMgaXMgYSBWUiBtYWluIHJlbmRlcmluZyBwYXNzXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgYnVmZmVyLWxlc3MgcmVuZGVyaW5nIGJ5OlxuICAgKiAtIFNldHRpbmcgdXAgdGhlIHNoYWRlciBwcm9ncmFtIGFuZCBkYXRhIHRleHR1cmUgYmluZGluZ1xuICAgKiAtIENvbmZpZ3VyaW5nIGNvbXBvbmVudCBTSURzIGFuZCBWUiBzdGF0ZVxuICAgKiAtIFNldHRpbmcgbWF0ZXJpYWwgcGFyYW1ldGVycyBkaXJlY3RseVxuICAgKiAtIFVzaW5nIGRyYXdBcnJheXMgd2l0aCB0aGUgc3BlY2lmaWVkIHByaW1pdGl2ZSBtb2RlIGFuZCB2ZXJ0ZXggY291bnRcbiAgICovXG4gIHByaXZhdGUgX19yZW5kZXJXaXRob3V0QnVmZmVycyhnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgaXNWUk1haW5QYXNzOiBib29sZWFuKSB7XG4gICAgLy8gc2V0dXAgc2hhZGVyIHByb2dyYW1cbiAgICBjb25zdCBtYXRlcmlhbDogTWF0ZXJpYWwgPSByZW5kZXJQYXNzLm1hdGVyaWFsITtcbiAgICBjb25zdCBwcmltaXRpdmU6IFByaW1pdGl2ZSA9IHJlbmRlclBhc3MuX2R1bW15UHJpbWl0aXZlRm9yQnVmZmVyTGVzc1JlbmRlcmluZztcbiAgICBzZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSwgdGhpcyk7XG5cbiAgICBjb25zdCBzaGFkZXJQcm9ncmFtVWlkID0gbWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpO1xuICAgIGNvbnN0IHNoYWRlclByb2dyYW0gPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2Uoc2hhZGVyUHJvZ3JhbVVpZCkhIGFzIFdlYkdMUHJvZ3JhbTtcbiAgICBnbC51c2VQcm9ncmFtKHNoYWRlclByb2dyYW0pO1xuICAgIHRoaXMuX19sYXN0U2hhZGVyID0gc2hhZGVyUHJvZ3JhbVVpZDtcblxuICAgIC8vIEJpbmQgRGF0YVRleHR1cmVcbiAgICB0aGlzLmJpbmREYXRhVGV4dHVyZShnbCwgc2hhZGVyUHJvZ3JhbSk7XG5cbiAgICB0aGlzLl9fc2V0Q3VycmVudENvbXBvbmVudFNJRHNGb3JFYWNoUHJpbWl0aXZlKGdsLCBtYXRlcmlhbCwgc2hhZGVyUHJvZ3JhbSk7XG4gICAgdGhpcy5fX3NldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaERpc3BsYXlJZHgocmVuZGVyUGFzcywgMCwgaXNWUk1haW5QYXNzKTtcblxuICAgIHRoaXMuX191cGxvYWRDdXJyZW50Q29tcG9uZW50U0lEcyhnbCwgc2hhZGVyUHJvZ3JhbSk7XG4gICAgdGhpcy5fX3VwbG9hZExpZ2h0Q2x1c3RlclZpZXcoZ2wsIHNoYWRlclByb2dyYW0pO1xuXG4gICAgaWYgKChzaGFkZXJQcm9ncmFtIGFzIGFueSkudnJTdGF0ZSAhPSBudWxsICYmIGlzVlJNYWluUGFzcykge1xuICAgICAgY29uc3QgdnJTdGF0ZSA9IHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ3ZyU3RhdGUnLCAwKSBhcyBWZWN0b3IyO1xuICAgICAgdnJTdGF0ZS5fdlswXSA9IGlzVlJNYWluUGFzcyA/IDEgOiAwO1xuICAgICAgdnJTdGF0ZS5fdlsxXSA9IDA7XG4gICAgICAoc2hhZGVyUHJvZ3JhbSBhcyBhbnkpLl9nbC51bmlmb3JtMml2KChzaGFkZXJQcm9ncmFtIGFzIGFueSkudnJTdGF0ZSwgdnJTdGF0ZS5fdik7XG4gICAgfVxuXG4gICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5zZXRXZWJHTFBhcmFtZXRlcnModGhpcy5fX2VuZ2luZSwgbWF0ZXJpYWwsIGdsKTtcblxuICAgIG1hdGVyaWFsLl9zZXRQYXJhbWV0ZXJzVG9HcHVXZWJHTFdpdGhPdXRJbnRlcm5hbFNldHRpbmcoe1xuICAgICAgc2hhZGVyUHJvZ3JhbSxcbiAgICAgIGZpcnN0VGltZTogdHJ1ZSxcbiAgICB9KTtcblxuICAgIGlmIChyZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrKSB7XG4gICAgICBnbC5kZXB0aE1hc2sodHJ1ZSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGdsLmRlcHRoTWFzayhmYWxzZSk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXRWaWV3cG9ydCh0aGlzLl9fZW5naW5lLCByZW5kZXJQYXNzLmdldFZpZXdwb3J0KCkpO1xuXG4gICAgLy8gQSBidWZmZXItbGVzcyBkcmF3IGJpbmRzIG5vIHZlcnRleCBidWZmZXIsIHNvIHRoZSBzaGFkZXIgcmVhZHMgdGhlIGdlbmVyaWMgdmFsdWUgb2YgdGhlXG4gICAgLy8gbWF0ZXJpYWxTSUQgYXR0cmlidXRlLiBGdWxsLXNjcmVlbiBzaGFkZXJzIChibHVyLCBsdW1pbmFuY2UgZGV0ZWN0aW9uLCB0b25lIG1hcHBpbmcsIC4uLilcbiAgICAvLyBsb29rIHVwIHRoZWlyIHBhcmFtZXRlcnMgaW4gdGhlIGRhdGEgdGV4dHVyZSBieSBtYXRlcmlhbFNJRCwgc28gaXQgbXVzdCBiZSBzZXQgZm9yIHRoaXNcbiAgICAvLyBkcmF3OyBvdGhlcndpc2UgdGhleSByZWFkIGFub3RoZXIgbWF0ZXJpYWwncyByb3cgKG9yIGFuIHVuZGVmaW5lZCB2YWx1ZSkuIFRoZSBpbnN0YW5jZSBTSURcbiAgICAvLyBsb29rdXAgaXMgdW51c2VkIGJ5IHRoZXNlIHNoYWRlcnMsIGJ1dCBwcmVyZXF1aXNpdGVzIHN0aWxsIGRlY2xhcmVzIGl0cyB1bmlmb3Jtcywgc28ga2VlcFxuICAgIC8vIHRoZW0gZGVmaW5lZCBhcyB3ZWxsLlxuICAgIGNvbnN0IGdsdyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgaWYgKGdsdyAhPSBudWxsICYmIHRoaXMuX191c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZShnbHcpKSB7XG4gICAgICAvLyBUaGUgZGVmYXVsdCBWQU8gaGFzIG5vIGVuYWJsZWQgYXR0cmlidXRlIGFycmF5cywgc28gdGhlIGdlbmVyaWMgdmFsdWVzIGFyZSB1c2VkLlxuICAgICAgZ2wuYmluZFZlcnRleEFycmF5KG51bGwpO1xuICAgICAgZ2wudmVydGV4QXR0cmliSTR1aShWZXJ0ZXhBdHRyaWJ1dGUuTWF0ZXJpYWxTaWQuZ2V0QXR0cmlidXRlU2xvdCgpLCBtYXRlcmlhbC5tYXRlcmlhbFNJRCwgMCwgMCwgMCk7XG4gICAgICBnbC52ZXJ0ZXhBdHRyaWJJNHVpKFZlcnRleEF0dHJpYnV0ZS5JbnN0YW5jZS5nZXRBdHRyaWJ1dGVTbG90KCksIDAsIDAsIDAsIDApO1xuICAgICAgdGhpcy5fX3NldEluc3RhbmNlUmVtYXBJZGVudGl0eShnbCwgc2hhZGVyUHJvZ3JhbSk7XG4gICAgICB0aGlzLl9fc2V0SW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGljZXMoZ2wsIHNoYWRlclByb2dyYW0pO1xuICAgIH1cblxuICAgIGdsLmRyYXdBcnJheXMoXG4gICAgICByZW5kZXJQYXNzLl9wcmltaXRpdmVNb2RlRm9yQnVmZmVyTGVzc1JlbmRlcmluZy5pbmRleCxcbiAgICAgIDAsXG4gICAgICByZW5kZXJQYXNzLl9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZ1xuICAgICk7XG4gIH1cblxuICAvKiogV2hldGhlciB0aGUgcGVyLXZlcnRleCBtYXRlcmlhbFNJRCAvIGluc3RhbmNlQmFzZSBhdHRyaWJ1dGUgcGF0aCBpcyBhY3RpdmUuICovXG4gIHByaXZhdGUgX191c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZShnbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIpOiBib29sZWFuIHtcbiAgICByZXR1cm4gKFxuICAgICAgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkICYmXG4gICAgICBnbHcud2ViZ2wyRXh0TUQgIT0gbnVsbCAmJlxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlLmlzU3VwcG9ydGVkXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyB0aGUgVkFPIHZhcmlhbnQgbWF0Y2hpbmcgdGhlIGVmZmVjdGl2ZSBtYXRlcmlhbCBhbmQgc2V0cyB0aGUgZ2VuZXJpY1xuICAgKiBtYXRlcmlhbFNJRCB3aGVuIHRoZSBwZXItdmVydGV4IG1hdGVyaWFsU0lEIGJ1ZmZlciBtdXN0IG5vdCBiZSB1c2VkXG4gICAqIChub24tZ3JvdXBlZCBwcmltaXRpdmVzIGFuZCByZW5kZXItcGFzcyBtYXRlcmlhbCBvdmVycmlkZXMpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2JpbmRNdWx0aURyYXdWZXJ0ZXhEYXRhRm9yTWF0ZXJpYWwoXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIGdsdzogV2ViR0xDb250ZXh0V3JhcHBlclxuICApOiB2b2lkIHtcbiAgICBjb25zdCBzbG90ID0gVmVydGV4QXR0cmlidXRlLk1hdGVyaWFsU2lkLmdldEF0dHJpYnV0ZVNsb3QoKTtcbiAgICBjb25zdCBncm91cCA9IHByaW1pdGl2ZS5fbXVsdGlEcmF3R3JvdXA7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgaWYgKGdyb3VwID09IG51bGwgfHwgZ3JvdXAudmVydGV4SGFuZGxlcyA9PSBudWxsKSB7XG4gICAgICAvLyBMZWdhY3kgVkFPOiB0aGUgYXR0cmlidXRlIGlzIGRpc2FibGVkIGFuZCByZWFkcyB0aGUgZ2VuZXJpYyB2YWx1ZS5cbiAgICAgIGdsLnZlcnRleEF0dHJpYkk0dWkoc2xvdCwgbWF0ZXJpYWwubWF0ZXJpYWxTSUQsIDAsIDAsIDApO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBpc1BlclZlcnRleE1hdGVyaWFsID0gbWF0ZXJpYWwgPT09IHByaW1pdGl2ZS5tYXRlcmlhbDtcbiAgICBjb25zdCB2YW9IYW5kbGUgPSBpc1BlclZlcnRleE1hdGVyaWFsID8gZ3JvdXAudmVydGV4SGFuZGxlcy52YW9IYW5kbGUgOiBncm91cC5nZW5lcmljTWF0ZXJpYWxTaWRWYW9IYW5kbGU7XG4gICAgaWYgKHZhb0hhbmRsZSAhPSBudWxsKSB7XG4gICAgICBjb25zdCB2YW8gPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2UodmFvSGFuZGxlKSBhcyBXZWJHTFZlcnRleEFycmF5T2JqZWN0T0VTO1xuICAgICAgaWYgKHZhbyAhPSBudWxsKSB7XG4gICAgICAgIGdsdy5iaW5kVmVydGV4QXJyYXkodmFvKTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKCFpc1BlclZlcnRleE1hdGVyaWFsKSB7XG4gICAgICBnbC52ZXJ0ZXhBdHRyaWJJNHVpKHNsb3QsIG1hdGVyaWFsLm1hdGVyaWFsU0lELCAwLCAwLCAwKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVuZGVycyBhIGJ1Y2tldCByYW5nZSwgYmF0Y2hpbmcgY29uc2VjdXRpdmUgcHJpbWl0aXZlcyB0aGF0IHNoYXJlIGEgbXVsdGktZHJhd1xuICAgKiBncm91cCwgbWF0ZXJpYWwgYW5kIHNoYWRlciBwcm9ncmFtIGludG8gb25lIFdFQkdMX211bHRpX2RyYXcgY2FsbC5cbiAgICovXG4gIHByaXZhdGUgX19yZW5kZXJCdWNrZXQoXG4gICAgcHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sXG4gICAgcHJpbWl0aXZlczogUHJpbWl0aXZlW10gfCBudWxsLFxuICAgIHN0YXJ0OiBudW1iZXIsXG4gICAgZW5kOiBudW1iZXIsXG4gICAgc3RlcDogMSB8IC0xLFxuICAgIGdsdzogV2ViR0xDb250ZXh0V3JhcHBlcixcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGlzVlJNYWluUGFzczogYm9vbGVhbixcbiAgICBkaXNwbGF5Q291bnQ6IG51bWJlclxuICApOiBib29sZWFuIHtcbiAgICBjb25zdCB1c2VNdWx0aURyYXcgPVxuICAgICAgIWlzVlJNYWluUGFzcyAmJlxuICAgICAgZGlzcGxheUNvdW50ID09PSAxICYmXG4gICAgICB0aGlzLl9fZW5naW5lLmNvbmZpZy5pc011bHRpRHJhd0VuYWJsZWQgJiZcbiAgICAgIGdsdy53ZWJnbDJFeHRNRCAhPSBudWxsICYmXG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmlzSW5zdGFuY2VTaWRUZXh0dXJlQ2FwYWJsZTtcblxuICAgIGxldCByZW5kZXJlZFNvbWV0aGluZyA9IGZhbHNlO1xuICAgIGlmICghdXNlTXVsdGlEcmF3KSB7XG4gICAgICBmb3IgKGxldCBpID0gc3RhcnQ7IHN0ZXAgPiAwID8gaSA8PSBlbmQgOiBpID49IGVuZDsgaSArPSBzdGVwKSB7XG4gICAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgICB0aGlzLl9fcmVuZGVySW5uZXIoXG4gICAgICAgICAgICBwcmltaXRpdmVVaWRzW2ldLFxuICAgICAgICAgICAgZ2x3LFxuICAgICAgICAgICAgcmVuZGVyUGFzcyxcbiAgICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICAgIGRpc3BsYXlDb3VudCxcbiAgICAgICAgICAgIHVuZGVmaW5lZCxcbiAgICAgICAgICAgIHByaW1pdGl2ZXM/LltpXVxuICAgICAgICAgICkgfHwgcmVuZGVyZWRTb21ldGhpbmc7XG4gICAgICB9XG4gICAgICByZXR1cm4gcmVuZGVyZWRTb21ldGhpbmc7XG4gICAgfVxuXG4gICAgY29uc3QgZ2V0UnVuS2V5ID0gKGluZGV4OiBudW1iZXIpOiBudW1iZXIgfCBudWxsID0+IHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZVVpZHNbaW5kZXhdO1xuICAgICAgaWYgKHByaW1pdGl2ZVVpZCA9PT0gLTEpIHtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzICE9IG51bGwgPyBwcmltaXRpdmVzW2luZGV4XSA6IFByaW1pdGl2ZS5nZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkKTtcbiAgICAgIGlmIChwcmltaXRpdmUgPT0gbnVsbCB8fCBwcmltaXRpdmUuX211bHRpRHJhd0dyb3VwID09IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG4gICAgICBjb25zdCBtYXRlcmlhbCA9IHJlbmRlclBhc3MuZ2V0QXBwcm9wcmlhdGVNYXRlcmlhbChwcmltaXRpdmUpO1xuICAgICAgaWYgKCFtYXRlcmlhbC5fbWF0ZXJpYWxDb250ZW50LmlzTXVsdGlEcmF3Q29tcGF0aWJsZSkge1xuICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgIH1cbiAgICAgIHJldHVybiBnZXRNdWx0aURyYXdTdGF0ZUtleUlkKHByaW1pdGl2ZSwgbWF0ZXJpYWwsIGdldFByaW1pdGl2ZU1lc2hSZW5kZXJlckZpbmdlclByaW50SWQocHJpbWl0aXZlKSk7XG4gICAgfTtcblxuICAgIGNvbnN0IHBsYW4gPSBwbGFuTXVsdGlEcmF3UnVuc0ludG8oc3RhcnQsIGVuZCwgc3RlcCwgZ2V0UnVuS2V5LCB0aGlzLl9fcnVuUGxhbik7XG4gICAgZm9yIChsZXQgciA9IDA7IHIgPCBwbGFuLmNvdW50OyByKyspIHtcbiAgICAgIGNvbnN0IHJ1blN0YXJ0ID0gcGxhbi5zdGFydHNbcl07XG4gICAgICBjb25zdCBydW5Db3VudCA9IHBsYW4uY291bnRzW3JdO1xuICAgICAgaWYgKHBsYW4ua2V5c1tyXSA9PT0gLTEgfHwgcnVuQ291bnQgPCAyKSB7XG4gICAgICAgIGZvciAobGV0IGsgPSAwOyBrIDwgcnVuQ291bnQ7IGsrKykge1xuICAgICAgICAgIGNvbnN0IGluZGV4ID0gcnVuU3RhcnQgKyBrICogc3RlcDtcbiAgICAgICAgICByZW5kZXJlZFNvbWV0aGluZyA9XG4gICAgICAgICAgICB0aGlzLl9fcmVuZGVySW5uZXIoXG4gICAgICAgICAgICAgIHByaW1pdGl2ZVVpZHNbaW5kZXhdLFxuICAgICAgICAgICAgICBnbHcsXG4gICAgICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICAgICAgZGlzcGxheUNvdW50LFxuICAgICAgICAgICAgICB1bmRlZmluZWQsXG4gICAgICAgICAgICAgIHByaW1pdGl2ZXM/LltpbmRleF1cbiAgICAgICAgICAgICkgfHwgcmVuZGVyZWRTb21ldGhpbmc7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgICB0aGlzLl9fcmVuZGVyTXVsdGlEcmF3QmF0Y2goXG4gICAgICAgICAgICBwcmltaXRpdmVVaWRzLFxuICAgICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICAgIHJ1blN0YXJ0LFxuICAgICAgICAgICAgcnVuQ291bnQsXG4gICAgICAgICAgICBzdGVwLFxuICAgICAgICAgICAgZ2x3LFxuICAgICAgICAgICAgcmVuZGVyUGFzcyxcbiAgICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICAgICkgfHwgcmVuZGVyZWRTb21ldGhpbmc7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiByZW5kZXJlZFNvbWV0aGluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBEcmF3cyBhIHJ1biBvZiBncm91cGVkIHByaW1pdGl2ZXMgd2l0aCBvbmUgbXVsdGktZHJhdyBjYWxsLiBUaGUgcmVuZGVyIHN0YXRlXG4gICAqIChzaGFkZXIgcHJvZ3JhbSwgbWF0ZXJpYWwsIFZBTywgdGV4dHVyZXMpIGlzIHByZXBhcmVkIGJ5IHJlbmRlcmluZyB0aGUgZmlyc3RcbiAgICogcHJpbWl0aXZlIHdpdGggYSBkZWZlcnJlZCBkcmF3LlxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlbmRlck11bHRpRHJhd0JhdGNoKFxuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLFxuICAgIHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdIHwgbnVsbCxcbiAgICBmaXJzdEluZGV4OiBudW1iZXIsXG4gICAgcnVuQ291bnQ6IG51bWJlcixcbiAgICBzdGVwOiAxIHwgLTEsXG4gICAgZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUNvdW50OiBudW1iZXJcbiAgKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZmlyc3RQcmltaXRpdmUgPVxuICAgICAgcHJpbWl0aXZlcyAhPSBudWxsID8gcHJpbWl0aXZlc1tmaXJzdEluZGV4XSA6IFByaW1pdGl2ZS5nZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkc1tmaXJzdEluZGV4XSk7XG4gICAgaWYgKGZpcnN0UHJpbWl0aXZlID09IG51bGwgfHwgZmlyc3RQcmltaXRpdmUuX211bHRpRHJhd0dyb3VwID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgZmlyc3RNZXNoID0gZmlyc3RQcmltaXRpdmUubWVzaCBhcyBNZXNoO1xuXG4gICAgY29uc3QgZGVmZXJyZWQ6IERlZmVycmVkTXVsdGlEcmF3ID0ge1xuICAgICAgcHJpbWl0aXZlOiBmaXJzdFByaW1pdGl2ZSxcbiAgICAgIG1lc2g6IGZpcnN0TWVzaCxcbiAgICAgIGluZGV4ZWQ6IGZpcnN0UHJpbWl0aXZlLmhhc0luZGljZXMoKSxcbiAgICAgIG1vZGU6IGZpcnN0UHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUuaW5kZXgsXG4gICAgICBpbmRleEJpdFNpemU6IGZpcnN0UHJpbWl0aXZlLmdldFJlbmRlckluZGV4Qml0U2l6ZSgpLFxuICAgICAgY291bnQ6IDAsXG4gICAgICBvZmZzZXQ6IDAsXG4gICAgICBpbnN0YW5jZUNvdW50OiAwLFxuICAgIH07XG5cbiAgICBjb25zdCByZW5kZXJlZEZpcnN0ID0gdGhpcy5fX3JlbmRlcklubmVyKFxuICAgICAgcHJpbWl0aXZlVWlkc1tmaXJzdEluZGV4XSxcbiAgICAgIGdsdyxcbiAgICAgIHJlbmRlclBhc3MsXG4gICAgICBmYWxzZSxcbiAgICAgIGRpc3BsYXlDb3VudCxcbiAgICAgIGRlZmVycmVkLFxuICAgICAgZmlyc3RQcmltaXRpdmVcbiAgICApO1xuICAgIGlmICghcmVuZGVyZWRGaXJzdCkge1xuICAgICAgLy8gVGhlIGZpcnN0IHByaW1pdGl2ZSB3YXMgc2tpcHBlZCAoaGlkZGVuIG9yIG5vIHZpc2libGUgaW5zdGFuY2UpLiBEcmF3IHRoZSByZXN0IGluZGl2aWR1YWxseS5cbiAgICAgIGxldCByZW5kZXJlZCA9IGZhbHNlO1xuICAgICAgZm9yIChsZXQgayA9IDE7IGsgPCBydW5Db3VudDsgaysrKSB7XG4gICAgICAgIGNvbnN0IGluZGV4ID0gZmlyc3RJbmRleCArIGsgKiBzdGVwO1xuICAgICAgICByZW5kZXJlZCA9XG4gICAgICAgICAgdGhpcy5fX3JlbmRlcklubmVyKFxuICAgICAgICAgICAgcHJpbWl0aXZlVWlkc1tpbmRleF0sXG4gICAgICAgICAgICBnbHcsXG4gICAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgICAgZmFsc2UsXG4gICAgICAgICAgICBkaXNwbGF5Q291bnQsXG4gICAgICAgICAgICB1bmRlZmluZWQsXG4gICAgICAgICAgICBwcmltaXRpdmVzPy5baW5kZXhdXG4gICAgICAgICAgKSB8fCByZW5kZXJlZDtcbiAgICAgIH1cbiAgICAgIHJldHVybiByZW5kZXJlZDtcbiAgICB9XG5cbiAgICBjb25zdCBncm91cCA9IGZpcnN0UHJpbWl0aXZlLl9tdWx0aURyYXdHcm91cDtcbiAgICBjb25zdCBjb3VudHMgPSBncm91cC5jb3VudHMhO1xuICAgIGNvbnN0IG9mZnNldHMgPSBncm91cC5vZmZzZXRzITtcbiAgICBjb25zdCBpbnN0YW5jZUNvdW50cyA9IGdyb3VwLmluc3RhbmNlQ291bnRzITtcbiAgICBjb25zdCBmaXJzdHMgPSBncm91cC5maXJzdHMhO1xuICAgIGNvbnN0IHZlcnRleENvdW50cyA9IGdyb3VwLnZlcnRleENvdW50cyE7XG4gICAgY29uc3QgaW5kZXhlZCA9IGRlZmVycmVkLmluZGV4ZWQ7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICBsZXQgZHJhd0NvdW50ID0gMDtcbiAgICBjb3VudHNbZHJhd0NvdW50XSA9IGRlZmVycmVkLmNvdW50O1xuICAgIG9mZnNldHNbZHJhd0NvdW50XSA9IGRlZmVycmVkLm9mZnNldDtcbiAgICBmaXJzdHNbZHJhd0NvdW50XSA9IGRlZmVycmVkLm9mZnNldDtcbiAgICB2ZXJ0ZXhDb3VudHNbZHJhd0NvdW50XSA9IGRlZmVycmVkLmNvdW50O1xuICAgIGluc3RhbmNlQ291bnRzW2RyYXdDb3VudF0gPSBkZWZlcnJlZC5pbnN0YW5jZUNvdW50O1xuICAgIGRyYXdDb3VudCsrO1xuXG4gICAgY29uc3QgY3VsbGluZ1N0YXRlID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9nZXRJbnN0YW5jZUN1bGxpbmdTdGF0ZShyZW5kZXJQYXNzKTtcbiAgICBjb25zdCBjdWxsZWRFbnRpdHlTdGFtcCA9IGN1bGxpbmdTdGF0ZT8uY3VsbGVkRW50aXR5U3RhbXA7XG4gICAgY29uc3QgY3VsbFRpY2sgPSBjdWxsaW5nU3RhdGU/LmN1bGxUaWNrID8/IDA7XG5cbiAgICBmb3IgKGxldCBrID0gMTsgayA8IHJ1bkNvdW50OyBrKyspIHtcbiAgICAgIGNvbnN0IGluZGV4ID0gZmlyc3RJbmRleCArIGsgKiBzdGVwO1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlcyAhPSBudWxsID8gcHJpbWl0aXZlc1tpbmRleF0gOiBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlKHByaW1pdGl2ZVVpZHNbaW5kZXhdKTtcbiAgICAgIGlmIChwcmltaXRpdmUgPT0gbnVsbCB8fCBwcmltaXRpdmUuX211bHRpRHJhd0dyb3VwICE9PSBncm91cCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1hdGVyaWFsID0gcmVuZGVyUGFzcy5nZXRBcHByb3ByaWF0ZU1hdGVyaWFsKHByaW1pdGl2ZSk7XG4gICAgICAvLyBBIGNyb3NzLW1hdGVyaWFsIGJhdGNoIGNvbnRhaW5zIG1hdGVyaWFscyB3aG9zZSBzaGFkZXIgcHJvZ3JhbSBoYXMgbm90IGJlZW5cbiAgICAgIC8vIHJlZ2lzdGVyZWQgeWV0ICh0aGUgZmlyc3QgcHJpbWl0aXZlJ3MgX19yZW5kZXJJbm5lciBvbmx5IHJlZ2lzdGVycyBpdHMgb3duXG4gICAgICAvLyBtYXRlcmlhbCkuIFJlZ2lzdGVyIHRoZSBzaGFyZWQgcHJvZ3JhbSBiZWZvcmUgdGhlIGRyYXc7IG90aGVyd2lzZVxuICAgICAgLy8gaXNTa2lwRHJhd2luZygpIHdvdWxkIHNraXAgZXZlcnkgb3RoZXIgbWF0ZXJpYWwuXG4gICAgICBpZiAobWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpID09PSAtMSkge1xuICAgICAgICBzZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSwgdGhpcyk7XG4gICAgICB9XG4gICAgICBpZiAoaXNTa2lwRHJhd2luZyhtYXRlcmlhbCwgcHJpbWl0aXZlKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1lc2ggPSBwcmltaXRpdmUubWVzaCBhcyBNZXNoO1xuICAgICAgY29uc3QgaW5zdGFuY2VDb3VudCA9IG1lc2guX3BhY2tWaXNpYmxlSW5zdGFuY2VzVG9WYXJpYXRpb25WQk8oY3VsbGVkRW50aXR5U3RhbXAsIGN1bGxUaWNrKTtcbiAgICAgIGlmIChpbnN0YW5jZUNvdW50ID09PSAwKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgZW50cnkgPSBwcmltaXRpdmUuX211bHRpRHJhd0VudHJ5O1xuICAgICAgaWYgKGVudHJ5ID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb3VudHNbZHJhd0NvdW50XSA9IGVudHJ5LmluZGV4Q291bnQ7XG4gICAgICBvZmZzZXRzW2RyYXdDb3VudF0gPSBlbnRyeS5pbmRleEJ5dGVPZmZzZXQ7XG4gICAgICBmaXJzdHNbZHJhd0NvdW50XSA9IGVudHJ5LnZlcnRleE9mZnNldDtcbiAgICAgIHZlcnRleENvdW50c1tkcmF3Q291bnRdID0gZW50cnkudmVydGV4Q291bnQ7XG4gICAgICBpbnN0YW5jZUNvdW50c1tkcmF3Q291bnRdID0gaW5zdGFuY2VDb3VudDtcbiAgICAgIGRyYXdDb3VudCsrO1xuICAgIH1cblxuICAgIGlmIChkcmF3Q291bnQgPj0gMikge1xuICAgICAgaWYgKGluZGV4ZWQpIHtcbiAgICAgICAgZ2x3Lm11bHRpRHJhd0VsZW1lbnRzSW5zdGFuY2VkKFxuICAgICAgICAgIGRlZmVycmVkLm1vZGUsXG4gICAgICAgICAgY291bnRzLFxuICAgICAgICAgIDAsXG4gICAgICAgICAgZ2wuVU5TSUdORURfSU5ULFxuICAgICAgICAgIG9mZnNldHMsXG4gICAgICAgICAgMCxcbiAgICAgICAgICBpbnN0YW5jZUNvdW50cyxcbiAgICAgICAgICAwLFxuICAgICAgICAgIGRyYXdDb3VudFxuICAgICAgICApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZ2x3Lm11bHRpRHJhd0FycmF5c0luc3RhbmNlZChkZWZlcnJlZC5tb2RlLCBmaXJzdHMsIDAsIHZlcnRleENvdW50cywgMCwgaW5zdGFuY2VDb3VudHMsIDAsIGRyYXdDb3VudCk7XG4gICAgICB9XG4gICAgfSBlbHNlIGlmIChkcmF3Q291bnQgPT09IDEpIHtcbiAgICAgIGlmIChpbmRleGVkKSB7XG4gICAgICAgIGdsLmRyYXdFbGVtZW50c0luc3RhbmNlZChkZWZlcnJlZC5tb2RlLCBjb3VudHNbMF0sIGdsLlVOU0lHTkVEX0lOVCwgb2Zmc2V0c1swXSwgaW5zdGFuY2VDb3VudHNbMF0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZ2wuZHJhd0FycmF5c0luc3RhbmNlZChkZWZlcnJlZC5tb2RlLCBmaXJzdHNbMF0sIHZlcnRleENvdW50c1swXSwgaW5zdGFuY2VDb3VudHNbMF0pO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIHJlbmRlcmluZyBpbXBsZW1lbnRhdGlvbiBmb3IgaW5kaXZpZHVhbCBwcmltaXRpdmVzLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHRoZSBjb21wbGV0ZSByZW5kZXJpbmcgcGlwZWxpbmUgZm9yIGEgc2luZ2xlIHByaW1pdGl2ZSxcbiAgICogaW5jbHVkaW5nIHNoYWRlciBzZXR1cCwgbWF0ZXJpYWwgY29uZmlndXJhdGlvbiwgYW5kIGRyYXcgY2FsbHMuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWQgLSBVbmlxdWUgaWRlbnRpZmllciBvZiB0aGUgcHJpbWl0aXZlIHRvIHJlbmRlclxuICAgKiBAcGFyYW0gZ2x3IC0gVGhlIFdlYkdMIGNvbnRleHQgd3JhcHBlclxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSBjdXJyZW50IHJlbmRlciBwYXNzIGNvbmZpZ3VyYXRpb25cbiAgICogQHBhcmFtIGlzVlJNYWluUGFzcyAtIFdoZXRoZXIgdGhpcyBpcyBhIFZSIG1haW4gcmVuZGVyaW5nIHBhc3NcbiAgICogQHBhcmFtIGRpc3BsYXlDb3VudCAtIE51bWJlciBvZiBkaXNwbGF5cyB0byByZW5kZXIgdG8gKDEgZm9yIG5vcm1hbCwgMiBmb3Igc3RlcmVvIFZSKVxuICAgKiBAcmV0dXJucyB0cnVlIGlmIHRoZSBwcmltaXRpdmUgd2FzIHN1Y2Nlc3NmdWxseSByZW5kZXJlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIHBlcmZvcm1zIHRoZSBmb2xsb3dpbmcgb3BlcmF0aW9uczpcbiAgICogLSBWYWxpZGF0ZXMgdGhlIHByaW1pdGl2ZSBhbmQgcmV0cmlldmVzIGFzc29jaWF0ZWQgbWVzaCBhbmQgbWF0ZXJpYWxcbiAgICogLSBTZXRzIHVwIHNoYWRlciBwcm9ncmFtIGlmIG5lZWRlZCAod2l0aCBjYWNoaW5nIGZvciBwZXJmb3JtYW5jZSlcbiAgICogLSBDb25maWd1cmVzIHZlcnRleCBkYXRhIGFuZCBWQU8vVkJPIGJpbmRpbmdzXG4gICAqIC0gU2V0cyBtYXRlcmlhbCBwYXJhbWV0ZXJzIGFuZCB1bmlmb3Jtc1xuICAgKiAtIEhhbmRsZXMgcGVyLWRpc3BsYXkgcmVuZGVyaW5nIGZvciBWUiBzdGVyZW9cbiAgICogLSBFeGVjdXRlcyBkcmF3IGNhbGxzIChpbnN0YW5jZWQgcmVuZGVyaW5nIGZvciBtdWx0aXBsZSBtZXNoIGVudGl0aWVzKVxuICAgKlxuICAgKiBUaGUgbWV0aG9kIG9wdGltaXplcyBwZXJmb3JtYW5jZSBieSBjYWNoaW5nIHNoYWRlciBwcm9ncmFtcyBhbmQgbWF0ZXJpYWxzXG4gICAqIGJldHdlZW4gZHJhdyBjYWxscyBhbmQgb25seSB1cGRhdGluZyBHUFUgc3RhdGUgd2hlbiBuZWNlc3NhcnkuXG4gICAqL1xuICBwcml2YXRlIF9fcmVuZGVySW5uZXIoXG4gICAgcHJpbWl0aXZlVWlkOiBQcmltaXRpdmVVSUQsXG4gICAgZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgaXNWUk1haW5QYXNzOiBib29sZWFuLFxuICAgIGRpc3BsYXlDb3VudDogbnVtYmVyLFxuICAgIGRlZmVycmVkRHJhdz86IERlZmVycmVkTXVsdGlEcmF3LFxuICAgIHByaW1pdGl2ZUFyZz86IFByaW1pdGl2ZVxuICApIHtcbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVBcmcgPz8gUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWQpO1xuICAgIGlmIChwcmltaXRpdmUgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBtZXNoID0gcHJpbWl0aXZlLm1lc2ggYXMgTWVzaDtcbiAgICBjb25zdCBlbnRpdHkgPSBtZXNoLm1lc2hFbnRpdGllc0lubmVyWzBdOyAvLyBnZXQgYmFzZSBtZXNoIGZvciBpbnN0YW5jaW5nIGRyYXdcbiAgICAvLyBzZXR1cCBzaGFkZXIgcHJvZ3JhbVxuICAgIGNvbnN0IG1hdGVyaWFsOiBNYXRlcmlhbCA9IHJlbmRlclBhc3MuZ2V0QXBwcm9wcmlhdGVNYXRlcmlhbChwcmltaXRpdmUpO1xuICAgIHNldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlLCB0aGlzKTtcblxuICAgIGNvbnN0IG1lc2hSZW5kZXJlckNvbXBvbmVudCA9IGVudGl0eS5nZXRNZXNoUmVuZGVyZXIoKSE7XG5cbiAgICAvLyBQZXItaW5zdGFuY2UgY3VsbGluZzogZHJhdyBvbmx5IHRoZSBpbnN0YW5jZXMgdGhhdCB3ZXJlIG5vdCBjdWxsZWQgaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICAvLyBXaXRob3V0IHRoaXMsIGV2ZXJ5IGluc3RhbmNlIHNoYXJpbmcgdGhlIG1lc2ggaXMgc2tpbm5lZCBhbmQgcmFzdGVyaXplZCBldmVuIHdoZW4gaXQgaXNcbiAgICAvLyBvdXRzaWRlIHRoZSB2aWV3IGZydXN0dW0sIHdoaWNoIGRvbWluYXRlcyB0aGUgR1BVIHRpbWUgb2YgY3Jvd2Qgc2NlbmVzLlxuICAgIGNvbnN0IGluc3RhbmNlQ3VsbGluZ1N0YXRlID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9nZXRJbnN0YW5jZUN1bGxpbmdTdGF0ZShyZW5kZXJQYXNzKTtcbiAgICBjb25zdCBpbnN0YW5jZUNvdW50ID0gbWVzaC5fcGFja1Zpc2libGVJbnN0YW5jZXNUb1ZhcmlhdGlvblZCTyhcbiAgICAgIGluc3RhbmNlQ3VsbGluZ1N0YXRlPy5jdWxsZWRFbnRpdHlTdGFtcCxcbiAgICAgIGluc3RhbmNlQ3VsbGluZ1N0YXRlPy5jdWxsVGljayA/PyAwXG4gICAgKTtcbiAgICBpZiAoaW5zdGFuY2VDb3VudCA9PT0gMCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIGNvbnN0IHByaW1pdGl2ZUluZGV4ID0gbWVzaC5nZXRQcmltaXRpdmVJbmRleEluTWVzaChwcmltaXRpdmUpO1xuICAgIHRoaXMuYXR0YWNoVmVydGV4RGF0YUlubmVyKG1lc2gsIHByaW1pdGl2ZSwgcHJpbWl0aXZlSW5kZXgsIGdsdywgbWVzaC5fdmFyaWF0aW9uVkJPVWlkKTtcbiAgICBpZiAodGhpcy5fX3VzZU1hdGVyaWFsU2lkQXR0cmlidXRlKGdsdykpIHtcbiAgICAgIHRoaXMuX19iaW5kTXVsdGlEcmF3VmVydGV4RGF0YUZvck1hdGVyaWFsKHByaW1pdGl2ZSwgbWF0ZXJpYWwsIGdsdyk7XG4gICAgfVxuXG4gICAgbGV0IGZpcnN0VGltZUZvclNoYWRlclByb2dyYW0gPSBmYWxzZTtcbiAgICBsZXQgZmlyc3RUaW1lRm9yTWF0ZXJpYWwgPSBmYWxzZTtcbiAgICBjb25zdCBzaGFkZXJQcm9ncmFtVWlkID0gbWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpO1xuICAgIGlmIChzaGFkZXJQcm9ncmFtVWlkICE9PSB0aGlzLl9fbGFzdFNoYWRlciB8fCAoZ2wgYXMgYW55KS5fX2NoYW5nZWRQcm9ncmFtKSB7XG4gICAgICBpZiAoaXNTa2lwRHJhd2luZyhtYXRlcmlhbCwgcHJpbWl0aXZlKSkge1xuICAgICAgICB0aGlzLmRldHRhY2hWZXJ0ZXhEYXRhKGdsdyk7XG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIH1cblxuICAgICAgY29uc3Qgc2hhZGVyUHJvZ3JhbSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZShzaGFkZXJQcm9ncmFtVWlkKSEgYXMgV2ViR0xQcm9ncmFtO1xuICAgICAgZ2wudXNlUHJvZ3JhbShzaGFkZXJQcm9ncmFtKTtcbiAgICAgIChnbCBhcyBhbnkpLl9fY2hhbmdlZFByb2dyYW0gPSBmYWxzZTtcbiAgICAgIC8vIEJpbmQgRGF0YVRleHR1cmVcbiAgICAgIHRoaXMuYmluZERhdGFUZXh0dXJlKGdsLCBzaGFkZXJQcm9ncmFtKTtcblxuICAgICAgLy8gZ2wudW5pZm9ybTFpKChzaGFkZXJQcm9ncmFtIGFzIGFueSkuaXNNYWluVnIsIGlzVlJNYWluUGFzcyA/IDEgOiAwKTsgLy8gVlIgTXVsdGlWaWV3IGlzIG5vdCBzdXBwb3J0ZWQgeWV0XG5cbiAgICAgIHRoaXMuX19zaGFkZXJQcm9ncmFtID0gc2hhZGVyUHJvZ3JhbTtcbiAgICAgIGZpcnN0VGltZUZvclNoYWRlclByb2dyYW0gPSB0cnVlO1xuICAgICAgZmlyc3RUaW1lRm9yTWF0ZXJpYWwgPSB0cnVlO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2xhc3RNYXRlcmlhbD8uZGVyZWYoKSAhPT0gbWF0ZXJpYWwpIHtcbiAgICAgIGZpcnN0VGltZUZvck1hdGVyaWFsID0gdHJ1ZTtcbiAgICAgIHRoaXMuX19sYXN0TWF0ZXJpYWwgPSBuZXcgV2Vha1JlZihtYXRlcmlhbCk7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fbGFzdE1hdGVyaWFsU3RhdGVWZXJzaW9uICE9PSBtYXRlcmlhbC5zdGF0ZVZlcnNpb24pIHtcbiAgICAgIGZpcnN0VGltZUZvck1hdGVyaWFsID0gdHJ1ZTtcbiAgICAgIHRoaXMuX19sYXN0TWF0ZXJpYWxTdGF0ZVZlcnNpb24gPSBtYXRlcmlhbC5zdGF0ZVZlcnNpb247XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX191c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZShnbHcpICYmIHRoaXMuX19zaGFkZXJQcm9ncmFtICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19zZXRJbnN0YW5jZVJlbWFwSWRlbnRpdHkoZ2wsIHRoaXMuX19zaGFkZXJQcm9ncmFtKTtcbiAgICAgIHRoaXMuX19zZXRJbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kaWNlcyhnbCwgdGhpcy5fX3NoYWRlclByb2dyYW0pO1xuICAgIH1cblxuICAgIGNvbnN0IHJlbmRlcmluZ0FyZzogUmVuZGVyaW5nQXJnV2ViR0wgPSB7XG4gICAgICBnbHc6IGdsdyxcbiAgICAgIGVudGl0eTogZW50aXR5LFxuICAgICAgd29ybGRNYXRyaXg6IGVudGl0eS5nZXRTY2VuZUdyYXBoKCkhLm1hdHJpeElubmVyLFxuICAgICAgbm9ybWFsTWF0cml4OiBlbnRpdHkuZ2V0U2NlbmVHcmFwaCgpIS5ub3JtYWxNYXRyaXhJbm5lcixcbiAgICAgIGlzQmlsbGJvYXJkOiBlbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzQmlsbGJvYXJkLFxuICAgICAgaXNWaXNpYmxlOiBlbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZSxcbiAgICAgIGxpZ2h0Q29tcG9uZW50czogdGhpcy5fX2xpZ2h0Q29tcG9uZW50cyEsXG4gICAgICByZW5kZXJQYXNzOiByZW5kZXJQYXNzLFxuICAgICAgcHJpbWl0aXZlOiBwcmltaXRpdmUsXG4gICAgICBkaWZmdXNlQ3ViZTogbWVzaFJlbmRlcmVyQ29tcG9uZW50LmRpZmZ1c2VDdWJlTWFwLFxuICAgICAgc3BlY3VsYXJDdWJlOiBtZXNoUmVuZGVyZXJDb21wb25lbnQuc3BlY3VsYXJDdWJlTWFwISxcbiAgICAgIHNoZWVuQ3ViZTogbWVzaFJlbmRlcmVyQ29tcG9uZW50LnNoZWVuQ3ViZU1hcCxcbiAgICAgIGlzVnI6IGlzVlJNYWluUGFzcyxcbiAgICAgIGRpc3BsYXlJZHg6IC0xLFxuICAgIH07XG5cbiAgICBpZiAoZmlyc3RUaW1lRm9yU2hhZGVyUHJvZ3JhbSkge1xuICAgICAgbWF0ZXJpYWwuX3NldFBhcmFtZXRlcnNUb0dwdVdlYkdMUGVyU2hhZGVyUHJvZ3JhbSh7XG4gICAgICAgIGVuZ2luZTogdGhpcy5fX2VuZ2luZSxcbiAgICAgICAgbWF0ZXJpYWwsXG4gICAgICAgIHNoYWRlclByb2dyYW06IHRoaXMuX19zaGFkZXJQcm9ncmFtISxcbiAgICAgICAgZmlyc3RUaW1lOiBmaXJzdFRpbWVGb3JTaGFkZXJQcm9ncmFtLFxuICAgICAgICBhcmdzOiByZW5kZXJpbmdBcmcsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBpZiAoZmlyc3RUaW1lRm9yTWF0ZXJpYWwpIHtcbiAgICAgIHRoaXMuX19zZXRDdXJyZW50Q29tcG9uZW50U0lEc0ZvckVhY2hQcmltaXRpdmUoZ2wsIG1hdGVyaWFsLCB0aGlzLl9fc2hhZGVyUHJvZ3JhbSEpO1xuXG4gICAgICBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLnNldFdlYkdMUGFyYW1ldGVycyh0aGlzLl9fZW5naW5lLCBtYXRlcmlhbCwgZ2wpO1xuXG4gICAgICBtYXRlcmlhbC5fc2V0UGFyYW1ldGVyc1RvR3B1V2ViR0woe1xuICAgICAgICBlbmdpbmU6IHRoaXMuX19lbmdpbmUsXG4gICAgICAgIG1hdGVyaWFsOiBtYXRlcmlhbCxcbiAgICAgICAgc2hhZGVyUHJvZ3JhbTogdGhpcy5fX3NoYWRlclByb2dyYW0hLFxuICAgICAgICBmaXJzdFRpbWU6IGZpcnN0VGltZUZvck1hdGVyaWFsLFxuICAgICAgICBhcmdzOiByZW5kZXJpbmdBcmcsXG4gICAgICB9KTtcbiAgICB9XG4gICAgbWF0ZXJpYWwuX3NldFBhcmFtZXRlcnNUb0dwdVdlYkdMUGVyUHJpbWl0aXZlKHtcbiAgICAgIG1hdGVyaWFsOiBtYXRlcmlhbCxcbiAgICAgIHNoYWRlclByb2dyYW06IHRoaXMuX19zaGFkZXJQcm9ncmFtISxcbiAgICAgIGZpcnN0VGltZTogZmlyc3RUaW1lRm9yTWF0ZXJpYWwsXG4gICAgICBhcmdzOiByZW5kZXJpbmdBcmcsXG4gICAgfSk7XG5cbiAgICBmb3IgKGxldCBkaXNwbGF5SWR4ID0gMDsgZGlzcGxheUlkeCA8IGRpc3BsYXlDb3VudDsgZGlzcGxheUlkeCsrKSB7XG4gICAgICBpZiAoaXNWUk1haW5QYXNzKSB7XG4gICAgICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2Quc2V0VlJWaWV3cG9ydCh0aGlzLl9fZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19zZXRDdXJyZW50Q29tcG9uZW50U0lEc0ZvckVhY2hEaXNwbGF5SWR4KHJlbmRlclBhc3MsIGRpc3BsYXlJZHggYXMgMCB8IDEsIGlzVlJNYWluUGFzcyk7XG5cbiAgICAgIHRoaXMuX191cGxvYWRDdXJyZW50Q29tcG9uZW50U0lEcyhnbCwgdGhpcy5fX3NoYWRlclByb2dyYW0hKTtcbiAgICAgIHRoaXMuX191cGxvYWRMaWdodENsdXN0ZXJWaWV3KGdsLCB0aGlzLl9fc2hhZGVyUHJvZ3JhbSEpO1xuXG4gICAgICBpZiAoKHRoaXMuX19zaGFkZXJQcm9ncmFtIGFzIGFueSkudnJTdGF0ZSAhPSBudWxsICYmIGlzVlJNYWluUGFzcyAmJiBkaXNwbGF5Q291bnQgPiAxKSB7XG4gICAgICAgIGNvbnN0IHZyU3RhdGUgPSB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCd2clN0YXRlJywgMCkgYXMgVmVjdG9yMjtcbiAgICAgICAgdnJTdGF0ZS5fdlswXSA9IGlzVlJNYWluUGFzcyA/IDEgOiAwO1xuICAgICAgICB2clN0YXRlLl92WzFdID0gZGlzcGxheUlkeDtcbiAgICAgICAgKHRoaXMuX19zaGFkZXJQcm9ncmFtIGFzIGFueSkuX2dsLnVuaWZvcm0yaXYoKHRoaXMuX19zaGFkZXJQcm9ncmFtIGFzIGFueSkudnJTdGF0ZSwgdnJTdGF0ZS5fdik7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHVzZUluc3RhbmNlU2lkVGV4dHVyZSA9XG4gICAgICAgIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCAmJlxuICAgICAgICBnbHcud2ViZ2wyRXh0TUQgIT0gbnVsbCAmJlxuICAgICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5Lmluc3RhbmNlU2lkVGFibGUuaXNTdXBwb3J0ZWQ7XG4gICAgICBpZiAodXNlSW5zdGFuY2VTaWRUZXh0dXJlICYmIHByaW1pdGl2ZS5fbXVsdGlEcmF3R3JvdXAgPT0gbnVsbCkge1xuICAgICAgICAvLyBBIGdyb3VwZWQgcHJpbWl0aXZlIGRyYXdzIHdpdGggdGhlIG11bHRpLWRyYXcgZ3JvdXAgVkFPLCB3aGljaCBlbmFibGVzIHRoZVxuICAgICAgICAvLyBwZXItdmVydGV4IGluc3RhbmNlQmFzZSBhdHRyaWJ1dGUsIHNvIHRoZSBnZW5lcmljIHZhbHVlIHdvdWxkIGJlIGlnbm9yZWQuXG4gICAgICAgIC8vIE9ubHkgdGhlIGxlZ2FjeSBWQU8gbmVlZHMgaXQgKGl0cyBpbnN0YW5jZSBhdHRyaWJ1dGUgaXMgZGlzYWJsZWQpLlxuICAgICAgICAvLyBUaGUgc2hhZGVyIGFkZHMgZ2xfSW5zdGFuY2VJRCBhbmQgcmVzb2x2ZXMgdGhlIHZpc2libGUgaW5zdGFuY2UgdGhyb3VnaCB0aGUgcmVtYXAgdGFibGUuXG4gICAgICAgIGdsLnZlcnRleEF0dHJpYkk0dWkoVmVydGV4QXR0cmlidXRlLkluc3RhbmNlLmdldEF0dHJpYnV0ZVNsb3QoKSwgTWF0aC5tYXgoMCwgbWVzaC5faW5zdGFuY2VTaWRCYXNlKSwgMCwgMCwgMCk7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGluZGljZXNBY2Nlc3NvciA9IHByaW1pdGl2ZS5pbmRpY2VzQWNjZXNzb3I7XG4gICAgICBjb25zdCBpbmRleGVkID0gaW5kaWNlc0FjY2Vzc29yICE9IG51bGw7XG4gICAgICBjb25zdCBpbmRleEJpdFNpemUgPSBwcmltaXRpdmUuZ2V0UmVuZGVySW5kZXhCaXRTaXplKCk7XG4gICAgICBjb25zdCBpbmRleFR5cGUgPSBpbmRleEJpdFNpemUgPT09ICd1aW50MzInID8gZ2wuVU5TSUdORURfSU5UIDogZ2wuVU5TSUdORURfU0hPUlQ7XG4gICAgICBjb25zdCBtdWx0aURyYXdFbnRyeSA9IHByaW1pdGl2ZS5fbXVsdGlEcmF3RW50cnk7XG4gICAgICBjb25zdCBpbmRleEJ5dGVPZmZzZXQgPSBtdWx0aURyYXdFbnRyeT8uaW5kZXhCeXRlT2Zmc2V0ID8/IDA7XG4gICAgICBjb25zdCBmaXJzdFZlcnRleCA9IG11bHRpRHJhd0VudHJ5Py52ZXJ0ZXhPZmZzZXQgPz8gMDtcblxuICAgICAgaWYgKGRlZmVycmVkRHJhdyAhPSBudWxsKSB7XG4gICAgICAgIGRlZmVycmVkRHJhdy5wcmltaXRpdmUgPSBwcmltaXRpdmU7XG4gICAgICAgIGRlZmVycmVkRHJhdy5tZXNoID0gbWVzaDtcbiAgICAgICAgZGVmZXJyZWREcmF3LmluZGV4ZWQgPSBpbmRleGVkO1xuICAgICAgICBkZWZlcnJlZERyYXcubW9kZSA9IHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlLmluZGV4O1xuICAgICAgICBkZWZlcnJlZERyYXcuaW5kZXhCaXRTaXplID0gaW5kZXhCaXRTaXplO1xuICAgICAgICBkZWZlcnJlZERyYXcuY291bnQgPSBpbmRleGVkID8gaW5kaWNlc0FjY2Vzc29yIS5lbGVtZW50Q291bnQgOiBwcmltaXRpdmUuZ2V0VmVydGV4Q291bnRBc1ZlcnRpY2VzQmFzZWQoKTtcbiAgICAgICAgZGVmZXJyZWREcmF3Lm9mZnNldCA9IGluZGV4ZWQgPyBpbmRleEJ5dGVPZmZzZXQgOiBmaXJzdFZlcnRleDtcbiAgICAgICAgZGVmZXJyZWREcmF3Lmluc3RhbmNlQ291bnQgPSBpbnN0YW5jZUNvdW50O1xuICAgICAgfSBlbHNlIGlmIChpbmRleGVkKSB7XG4gICAgICAgIGdsLmRyYXdFbGVtZW50c0luc3RhbmNlZChcbiAgICAgICAgICBwcmltaXRpdmUucHJpbWl0aXZlTW9kZS5pbmRleCxcbiAgICAgICAgICBpbmRpY2VzQWNjZXNzb3IhLmVsZW1lbnRDb3VudCxcbiAgICAgICAgICBpbmRleFR5cGUsXG4gICAgICAgICAgaW5kZXhCeXRlT2Zmc2V0LFxuICAgICAgICAgIGluc3RhbmNlQ291bnRcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGdsLmRyYXdBcnJheXNJbnN0YW5jZWQoXG4gICAgICAgICAgcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUuaW5kZXgsXG4gICAgICAgICAgZmlyc3RWZXJ0ZXgsXG4gICAgICAgICAgcHJpbWl0aXZlLmdldFZlcnRleENvdW50QXNWZXJ0aWNlc0Jhc2VkKCksXG4gICAgICAgICAgaW5zdGFuY2VDb3VudFxuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMuX19sYXN0U2hhZGVyID0gc2hhZGVyUHJvZ3JhbVVpZDtcbiAgICAvLyBUaGUgVkFPIGlzIGxlZnQgYm91bmQgb24gcHVycG9zZTogdW5iaW5kaW5nIGl0IGFmdGVyIGV2ZXJ5IGRyYXcgaXNzdWVkIHRocmVlIGV4dHJhIEdMIGNhbGxzXG4gICAgLy8gcGVyIGRyYXcuIFRoZSBuZXh0IGRyYXcgYmluZHMgaXRzIG93biBWQU8sIGFuZCBjb21tb25fJHJlbmRlcigpIGRldGFjaGVzIG9uY2UgYXQgdGhlIGVuZC5cblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgdGhlIGxpZ2h0IGNsdXN0ZXIgdmlldyBvZiB0aGUgY2FtZXJhIG9mIHRoZSBkcmF3IChgdV9saWdodENsdXN0ZXJWaWV3YCkgd2hlbiB0aGUgcHJvZ3JhbSB1c2VzIGl0IGFuZFxuICAgKiB0aGUgY2FtZXJhIG9yIHRoZSBsaWdodCBjbHVzdGVyIGRhdGEgY2hhbmdlZCBzaW5jZSB0aGUgbGFzdCB1cGxvYWQgdG8gdGhlIHByb2dyYW0uXG4gICAqXG4gICAqIFRoZSA3IHZlYzQgYXJlIFtoZWFkZXIgKDYgdmVjNCldWyh2aWV3IHZlYzQgaW5kZXgsIDAsIDAsIDApXSwgb3IgYSB2aWV3IGluZGV4IG9mIC0xIHdoZW4gdGhlIGNhbWVyYSBoYXMgbm9cbiAgICogY2x1c3RlcnMuIFVuaWZvcm0gdmFsdWVzIHBlcnNpc3QgaW4gdGhlIHByb2dyYW0gb2JqZWN0LCBzbyBjb25zZWN1dGl2ZSBkcmF3cyBvZiB0aGUgc2FtZSBjYW1lcmEgc2tpcCB0aGVcbiAgICogdXBsb2FkOyB0aGUgY2hlY2sga2VlcHMgdGhlIHBlci1kcmF3IGNvc3QgdG8gYSBjb21wYXJpc29uIGluIHRoZSBjb21tb24gY2FzZS5cbiAgICovXG4gIHByaXZhdGUgX191cGxvYWRMaWdodENsdXN0ZXJWaWV3KGdsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pIHtcbiAgICBjb25zdCBwcm9ncmFtID0gc2hhZGVyUHJvZ3JhbSBhcyBhbnk7XG4gICAgY29uc3QgbG9jYXRpb24gPSBwcm9ncmFtLmxpZ2h0Q2x1c3RlclZpZXcgYXMgV2ViR0xVbmlmb3JtTG9jYXRpb24gfCBudWxsIHwgdW5kZWZpbmVkO1xuICAgIGlmIChsb2NhdGlvbiA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGNhbWVyYVNpZCA9IHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyEuX3ZbV2VsbEtub3duQ29tcG9uZW50VElEcy5DYW1lcmFDb21wb25lbnRUSURdO1xuICAgIGNvbnN0IGxpZ2h0Q2x1c3RlclN5c3RlbSA9IHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtO1xuICAgIGNvbnN0IHZlcnNpb24gPSBsaWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb247XG4gICAgaWYgKHByb2dyYW0uX2xpZ2h0Q2x1c3RlclZpZXdDYW1lcmFTaWQgPT09IGNhbWVyYVNpZCAmJiBwcm9ncmFtLl9saWdodENsdXN0ZXJWaWV3VmVyc2lvbiA9PT0gdmVyc2lvbikge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBnbC51bmlmb3JtNGZ2KGxvY2F0aW9uLCBsaWdodENsdXN0ZXJTeXN0ZW0uX2dldFZpZXdVbmlmb3JtRGF0YShjYW1lcmFTaWQpKTtcbiAgICBwcm9ncmFtLl9saWdodENsdXN0ZXJWaWV3Q2FtZXJhU2lkID0gY2FtZXJhU2lkO1xuICAgIHByb2dyYW0uX2xpZ2h0Q2x1c3RlclZpZXdWZXJzaW9uID0gdmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGxvYWRzIHRoZSBjdXJyZW50Q29tcG9uZW50U0lEcyB1bmlmb3JtIHVubGVzcyB0aGUgc2FtZSB2YWx1ZXMgd2VyZSBhbHJlYWR5IHVwbG9hZGVkIHRvIHRoZVxuICAgKiBzYW1lIHByb2dyYW0gYnkgdGhlIHByZXZpb3VzIHVwbG9hZC4gVW5pZm9ybSB2YWx1ZXMgcGVyc2lzdCBpbiB0aGUgcHJvZ3JhbSBvYmplY3QsIHNvXG4gICAqIGNvbnNlY3V0aXZlIGRyYXdzIG9mIHRoZSBzYW1lIG1hdGVyaWFsIChlLmcuIGEgc2hhZG93IHBhc3MpIGRvIG5vdCBuZWVkIHRvIHVwbG9hZCBhZ2Fpbi5cbiAgICovXG4gIHByaXZhdGUgX191cGxvYWRDdXJyZW50Q29tcG9uZW50U0lEcyhcbiAgICBnbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCxcbiAgICBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW1cbiAgKSB7XG4gICAgY29uc3QgdmFsdWVzID0gdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdiBhcyBGbG9hdDMyQXJyYXk7XG4gICAgbGV0IGxhc3RWYWx1ZXMgPSB0aGlzLl9fbGFzdFVwbG9hZGVkQ29tcG9uZW50U0lEcztcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fbGFzdENvbXBvbmVudFNJRHNQcm9ncmFtID09PSBzaGFkZXJQcm9ncmFtICYmXG4gICAgICBsYXN0VmFsdWVzICE9IG51bGwgJiZcbiAgICAgIGxhc3RWYWx1ZXMubGVuZ3RoID09PSB2YWx1ZXMubGVuZ3RoXG4gICAgKSB7XG4gICAgICBsZXQgaXNTYW1lID0gdHJ1ZTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdmFsdWVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGlmIChsYXN0VmFsdWVzW2ldICE9PSB2YWx1ZXNbaV0pIHtcbiAgICAgICAgICBpc1NhbWUgPSBmYWxzZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKGlzU2FtZSkge1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgfVxuICAgIGdsLnVuaWZvcm0xZnYoKHNoYWRlclByb2dyYW0gYXMgYW55KS5jdXJyZW50Q29tcG9uZW50U0lEcywgdmFsdWVzKTtcbiAgICBpZiAobGFzdFZhbHVlcyA9PSBudWxsIHx8IGxhc3RWYWx1ZXMubGVuZ3RoICE9PSB2YWx1ZXMubGVuZ3RoKSB7XG4gICAgICBsYXN0VmFsdWVzID0gbmV3IEZsb2F0MzJBcnJheSh2YWx1ZXMubGVuZ3RoKTtcbiAgICAgIHRoaXMuX19sYXN0VXBsb2FkZWRDb21wb25lbnRTSURzID0gbGFzdFZhbHVlcztcbiAgICB9XG4gICAgbGFzdFZhbHVlcy5zZXQodmFsdWVzKTtcbiAgICB0aGlzLl9fbGFzdENvbXBvbmVudFNJRHNQcm9ncmFtID0gc2hhZGVyUHJvZ3JhbTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyB0aGUgZGF0YSB0ZXh0dXJlIHRvIHRoZSBXZWJHTCBjb250ZXh0IGZvciBzaGFkZXIgYWNjZXNzLlxuICAgKiBUaGlzIG1ldGhvZCBzZXRzIHVwIHRoZSB0ZXh0dXJlIGJpbmRpbmcgYW5kIHNhbXBsZXIgY29uZmlndXJhdGlvblxuICAgKiB0aGF0IGFsbG93cyBzaGFkZXJzIHRvIGFjY2VzcyB0aGUgZGF0YSB0ZXh0dXJlLlxuICAgKlxuICAgKiBAcGFyYW0gZ2wgLSBUaGUgV2ViR0wgcmVuZGVyaW5nIGNvbnRleHRcbiAgICogQHBhcmFtIHNoYWRlclByb2dyYW0gLSBUaGUgc2hhZGVyIHByb2dyYW0gdGhhdCB3aWxsIGFjY2VzcyB0aGUgZGF0YSB0ZXh0dXJlXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIHBlcmZvcm1zIHRoZSBmb2xsb3dpbmcgb3BlcmF0aW9uczpcbiAgICogLSBTZXRzIHRoZSBkYXRhIHRleHR1cmUgdW5pZm9ybSB0byB0ZXh0dXJlIHVuaXQgMFxuICAgKiAtIEJpbmRzIHRoZSBkYXRhIHRleHR1cmUgdG8gdGV4dHVyZSB1bml0IDBcbiAgICogLSBDcmVhdGVzIGFuZCBiaW5kcyBhIHJlcGVhdC9uZWFyZXN0IHNhbXBsZXIgZm9yIG9wdGltYWwgZGF0YSB0ZXh0dXJlIGFjY2Vzc1xuICAgKlxuICAgKiBUZXh0dXJlIHVuaXQgMCBpcyB1c2VkIGFzIGEgZGVkaWNhdGVkIHNsb3QgZm9yIGRhdGEgdGV4dHVyZSBhY2Nlc3MuXG4gICAqIE90aGVyIG1hdGVyaWFsIHRleHR1cmVzIHNob3VsZCBzdGFydCBmcm9tIHRleHR1cmUgdW5pdCAxLlxuICAgKi9cbiAgcHJpdmF0ZSBiaW5kRGF0YVRleHR1cmUoZ2w6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSkge1xuICAgIGdsLnVuaWZvcm0xaSgoc2hhZGVyUHJvZ3JhbSBhcyBhbnkpLmRhdGFUZXh0dXJlLCAwKTtcbiAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmJpbmRUZXh0dXJlMkQoMCwgdGhpcy5fX2RhdGFUZXh0dXJlVWlkKTtcbiAgICBjb25zdCBzYW1wbGVyVWlkID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVPckdldFRleHR1cmVTYW1wbGVyUmVwZWF0TmVhcmVzdCgpO1xuICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuYmluZFRleHR1cmVTYW1wbGVyKDAsIHNhbXBsZXJVaWQpO1xuICAgIHRoaXMuYmluZEluc3RhbmNlU2lkVGV4dHVyZXMoZ2wsIHNoYWRlclByb2dyYW0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIHRoZSBlbmdpbmUtd2lkZSBpbnN0YW5jZSBTSUQgLyByZW1hcCB0ZXh0dXJlcyB1c2VkIGJ5IG11bHRpLWRyYXcgcmVuZGVyaW5nLlxuICAgKiBUaGUgdGV4dHVyZXMgYXJlIGRlY2xhcmVkIGluIHRoZSBjb21tb24gdmVydGV4IHNoYWRlciBpbmNsdWRlIGFuZCBhcmUgb25seSB1c2VkXG4gICAqIHdoZW4gUk5fVVNFX0lOU1RBTkNFX1NJRF9URVhUVVJFIGlzIGRlZmluZWQuXG4gICAqL1xuICBwcml2YXRlIGJpbmRJbnN0YW5jZVNpZFRleHR1cmVzKFxuICAgIGdsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LFxuICAgIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbVxuICApOiB2b2lkIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgZ2x3ID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgaWYgKGdsdyA9PSBudWxsIHx8IGdsdy53ZWJnbDJFeHRNRCA9PSBudWxsIHx8ICF0aGlzLl9fZW5naW5lLmNvbmZpZy5pc011bHRpRHJhd0VuYWJsZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdGFibGUgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuICAgIGlmICghdGFibGUuaXNTdXBwb3J0ZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBwcm9ncmFtID0gc2hhZGVyUHJvZ3JhbSBhcyBhbnk7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVNpZFRleHR1cmVMb2NhdGlvbiA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24gPSBnbC5nZXRVbmlmb3JtTG9jYXRpb24oXG4gICAgICAgIHNoYWRlclByb2dyYW0sXG4gICAgICAgICd1X2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleCdcbiAgICAgICk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiA9IGdsLmdldFVuaWZvcm1Mb2NhdGlvbihcbiAgICAgICAgc2hhZGVyUHJvZ3JhbSxcbiAgICAgICAgJ3VfaW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXgnXG4gICAgICApO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eUxvY2F0aW9uID0gZ2wuZ2V0VW5pZm9ybUxvY2F0aW9uKHNoYWRlclByb2dyYW0sICd1X2luc3RhbmNlUmVtYXBJZGVudGl0eScpO1xuICAgICAgLy8gS2VlcCB0aGUgb2xkIHByb3BlcnR5IG5hbWUgZGVmaW5lZCBzbyB0aGUgb25lLXRpbWUgbG9jYXRpb24gbG9va3VwIGlzIG5vdCByZXBlYXRlZC5cbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVNpZFRleHR1cmVMb2NhdGlvbiA9IG51bGw7XG4gICAgfVxuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24gIT0gbnVsbCkge1xuICAgICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiwgdGhpcy5fX2luc3RhbmNlU2lkQmFzZVZlYzQpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleFZhbHVlID0gdGhpcy5fX2luc3RhbmNlU2lkQmFzZVZlYzQ7XG4gICAgfVxuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiAhPSBudWxsKSB7XG4gICAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4TG9jYXRpb24sIHRoaXMuX19pbnN0YW5jZVJlbWFwQmFzZVZlYzQpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4VmFsdWUgPSB0aGlzLl9faW5zdGFuY2VSZW1hcEJhc2VWZWM0O1xuICAgIH1cbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eUxvY2F0aW9uICE9IG51bGwpIHtcbiAgICAgIGdsLnVuaWZvcm0xaShwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24sIHRoaXMuX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eVZhbHVlID0gdGhpcy5fX2luc3RhbmNlUmVtYXBJZGVudGl0eTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogS2VlcHMgdGhlIGRhdGEtdGV4dHVyZSBiYXNlIGluZGljZXMgb2YgdGhlIGluc3RhbmNlIHRhYmxlcyBpbiBzeW5jIHdpdGggdGhlXG4gICAqIGN1cnJlbnQgdGV4dHVyZSBsYXlvdXQuIFRoZSBpbmRpY2VzIGNoYW5nZSB3aGVuIHRoZSBkYXRhIHRleHR1cmUgaXMgcmVjcmVhdGVkXG4gICAqIChlLmcuIHRoZSBpbnN0YW5jZSBzbG90IGNhcGFjaXR5IGdyZXcpIHdoaWxlIHRoZSBzYW1lIHByb2dyYW0gc3RheXMgYm91bmQuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0SW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGljZXMoZ2w6IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSk6IHZvaWQge1xuICAgIGNvbnN0IHByb2dyYW0gPSBzaGFkZXJQcm9ncmFtIGFzIGFueTtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleExvY2F0aW9uID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3Qgc2lkQmFzZSA9IHRoaXMuX19pbnN0YW5jZVNpZEJhc2VWZWM0O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4VmFsdWUgIT09IHNpZEJhc2UpIHtcbiAgICAgIGdsLnVuaWZvcm0xaShwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24sIHNpZEJhc2UpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleFZhbHVlID0gc2lkQmFzZTtcbiAgICB9XG4gICAgY29uc3QgcmVtYXBCYXNlID0gdGhpcy5fX2luc3RhbmNlUmVtYXBCYXNlVmVjNDtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4VmFsdWUgIT09IHJlbWFwQmFzZSkge1xuICAgICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleExvY2F0aW9uLCByZW1hcEJhc2UpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4VmFsdWUgPSByZW1hcEJhc2U7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEtlZXBzIHRoZSByZW1hcC1pZGVudGl0eSB1bmlmb3JtIGluIHN5bmMgd2l0aCB0aGUgY3VycmVudCByZW5kZXIgcGFzcy4gVGhlIGN1bGxpbmdcbiAgICogc3RhdGUgY2FuIGNoYW5nZSBiZXR3ZWVuIHBhc3NlcyB3aGlsZSB0aGUgc2FtZSBzaGFkZXIgcHJvZ3JhbSBzdGF5cyBib3VuZCwgc28gdGhpc1xuICAgKiBpcyBjaGVja2VkIGJlZm9yZSBldmVyeSBkcmF3IChhIGNoZWFwIHByb3BlcnR5IGNvbXBhcmlzb24gd2hlbiB1bmNoYW5nZWQpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldEluc3RhbmNlUmVtYXBJZGVudGl0eShnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKTogdm9pZCB7XG4gICAgY29uc3QgcHJvZ3JhbSA9IHNoYWRlclByb2dyYW0gYXMgYW55O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBpZGVudGl0eSA9IHRoaXMuX19pbnN0YW5jZVJlbWFwSWRlbnRpdHk7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlWYWx1ZSA9PT0gaWRlbnRpdHkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiwgaWRlbnRpdHkpO1xuICAgIHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlWYWx1ZSA9IGlkZW50aXR5O1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIGFsbCBHUFUgcmVzb3VyY2VzIGhlbGQgYnkgdGhpcyBzdHJhdGVneS5cbiAgICogU2hvdWxkIGJlIGNhbGxlZCB3aGVuIHRoZSBlbmdpbmUgaXMgYmVpbmcgZGVzdHJveWVkLlxuICAgKi9cbiAgZGVzdHJveSgpOiB2b2lkIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgaWYgKHRoaXMuX19kYXRhVGV4dHVyZVVpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmRlbGV0ZVRleHR1cmUodGhpcy5fX2RhdGFUZXh0dXJlVWlkKTtcbiAgICAgIHRoaXMuX19kYXRhVGV4dHVyZVVpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2RhdGFVQk9VaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVVbmlmb3JtQnVmZmVyKHRoaXMuX19kYXRhVUJPVWlkKTtcbiAgICAgIHRoaXMuX19kYXRhVUJPVWlkID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fbW9ycGhPZmZzZXRzVW5pZm9ybUJ1ZmZlclVpZCAhPT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmRlbGV0ZVVuaWZvcm1CdWZmZXIodGhpcy5fX21vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQpO1xuICAgICAgdGhpcy5fX21vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVW5pZm9ybUJ1ZmZlcih0aGlzLl9fbW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlclVpZCk7XG4gICAgICB0aGlzLl9fbW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlclVpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgIH1cbiAgfVxuXG4gIC8vICRyZW5kZXIoKTogdm9pZCB7fVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsdUNBQXVDO0FBQ2hELFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsNkJBQTZCO0FBQ3RDLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsOEJBQThCO0FBQ3ZDLFNBQVMsaUJBQWtDO0FBQzNDLFNBQVMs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QyxTQUFTO0FBQ3ZFLGNBQVFHLEtBQXVDO0FBQUEsSUFDakQ7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT1FmLEdBQTJCLElBQTRCLGVBQW1DO0FBQ2hHLFVBQU0sVUFBVTtBQUNoQixRQUFJLFFBQVFhLE1BQW1DLE1BQU07QUFDbkQ7QUFBQSxJQUNGO0FBQ0EsVUFBTSxXQUFXLEtBQUt2RTtBQUN0QixRQUFJLFFBQVEwRSxPQUFpQyxVQUFVO0FBQ3JEO0FBQUEsSUFDRjtBQUNBLE9BQUcsVUFBVSxRQUFRSCxJQUFpQyxRQUFRO0FBQzlELFlBQVFHLEtBQStCO0FBQUEsRUFDekM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsVUFBZ0I7QUFDZCxVQUFNLDBCQUEwQixLQUFLakQsRUFBUztBQUM5QyxRQUFJLEtBQUsscUJBQXFCLHdCQUF3Qix5QkFBeUI7QUFDN0UsOEJBQXdCLGNBQWMsS0FBSyxnQkFBZ0I7QUFDM0QsV0FBSyxtQkFBbUIsd0JBQXdCO0FBQUEsSUFDbEQ7QUFDQSxRQUFJLEtBQUsvQixPQUFpQix3QkFBd0IseUJBQXlCO0FBQ3pFLDhCQUF3QixvQkFBb0IsS0FBS0EsRUFBWTtBQUM3RCxXQUFLQSxLQUFlLHdCQUF3QjtBQUFBLElBQzlDO0FBQ0EsUUFBSSxLQUFLQyxPQUFtQyx3QkFBd0IseUJBQXlCO0FBQzNGLDhCQUF3QixvQkFBb0IsS0FBS0EsRUFBOEI7QUFDL0UsV0FBS0EsS0FBaUMsd0JBQXdCO0FBQUEsSUFDaEU7QUFDQSxRQUFJLEtBQUtDLE9BQW1DLHdCQUF3Qix5QkFBeUI7QUFDM0YsOEJBQXdCLG9CQUFvQixLQUFLQSxFQUE4QjtBQUMvRSxXQUFLQSxLQUFpQyx3QkFBd0I7QUFBQSxJQUNoRTtBQUFBLEVBQ0Y7QUFBQTtBQUdGOyIsCiAgIm5hbWVzIjogWyJfX2RhdGFVQk9VaWQiLCAiX19tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkIiwgIl9fbW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlclVpZCIsICJfX2xhc3RTaGFkZXIiLCAiX19sYXN0TWF0ZXJpYWxTdGF0ZVZlcnNpb24iLCAiX19sYXN0UmVuZGVyUGFzc1RpY2tDb3VudCIsICJfX2luc3RhbmNlUmVtYXBJZGVudGl0eSIsICJfX3J1blBsYW4iLCAiX19kYXRhVGV4dHVyZVdpZHRoIiwgIl9faW5zdGFuY2VTaWRCYXNlUm93IiwgIl9faW5zdGFuY2VSZW1hcEJhc2VSb3ciLCAiX19pbnN0YW5jZVNpZEJhc2VWZWM0IiwgIl9faW5zdGFuY2VSZW1hcEJhc2VWZWM0IiwgIl9faW5zdGFuY2VTaWRDYXBhY2l0eSIsICJfX2RhdGFUZXh0dXJlTW9ycGhEYXRhQnl0ZUxlbmd0aCIsICJfX2lzUHJldmlvdXNNb3JwaFdlaWdodHNTZXR0bGVkIiwgIl9fbGFzdEJsZW5kU2hhcGVDb21wb25lbnRzVXBkYXRlQ291bnRGb3JXZWlnaHRzIiwgIl9fbGFzdE1vcnBoTWF4SW5kZXgiLCAiX19sYXN0TWF0ZXJpYWxzVXBkYXRlQ291bnQiLCAiX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24iLCAiX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0R3B1SW5zdGFuY2VEYXRhVmVyc2lvbiIsICJfX2xhc3RUb3RhbFNpemVPZkdQVVNoYWRlckRhdGFTdG9yYWdlRXhjZXB0TW9ycGhEYXRhIiwgIl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdEdwdUluc3RhbmNlRGF0YUJ1ZmZlckNvdW50IiwgIl9fbGFzdE1vcnBoT2Zmc2V0c1VuaWZvcm1EYXRhU2l6ZSIsICJfX2xhc3RNb3JwaFdlaWdodHNVbmlmb3JtRGF0YVNpemUiLCAiX19jb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHMiLCAiX19lbmdpbmUiLCAiX19jdXJyZW50Q29tcG9uZW50U0lEcyIsICJfX2dldENvbXBvbmVudERhdGFBY2Nlc3NNZXRob2REZWZpbml0aW9uc19kYXRhVGV4dHVyZSIsICJtZW1iZXJJbmZvIiwgIl9fZ2V0TW9ycGhlZFBvc2l0aW9uR2V0dGVyIiwgIl9fZ2V0U2hhZGVyUHJvcGVydHlPZkdsb2JhbERhdGFSZXBvc2l0b3J5IiwgIl9fZ2V0U2hhZGVyUHJvcGVydHlPZk1hdGVyaWFsIiwgInZhckluZGV4U3RyIiwgIl9fcmVjcmVhdGVEYXRhVGV4dHVyZUlmTW9ycGhEYXRhR3JldyIsICJfX3VwZGF0ZU1vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJzSW5uZXIiLCAiX191bmlmb3JtTW9ycGhPZmZzZXRzVHlwZWRBcnJheSIsICJfX2luaXRNb3JwaFVuaWZvcm1CdWZmZXJzIiwgIl9fdW5pZm9ybU1vcnBoV2VpZ2h0c1R5cGVkQXJyYXkiLCAiX191cGRhdGVNb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyIiwgIl9fYmluZE1vcnBoVW5pZm9ybUJ1ZmZlcnMiLCAiX191cGRhdGVNb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVycyIsICJfX2NyZWF0ZUFuZFVwZGF0ZURhdGFUZXh0dXJlIiwgIl9fdXBsb2FkRGF0YVRleHR1cmVUZXhlbHMiLCAiX19jcmVhdGVBbmRVcGRhdGVVQk8iLCAiX19zZXR0bGVQcmV2aW91c01vcnBoV2VpZ2h0cyIsICJfX2xpZ2h0Q29tcG9uZW50cyIsICJfX3VwbG9hZE1vcnBoV2VpZ2h0cyIsICJfX2lzVWJvVXNlIiwgIl9fc2V0Q3VycmVudENvbXBvbmVudFNJRHNGb3JFYWNoRGlzcGxheUlkeCIsICJfX3NldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaFByaW1pdGl2ZSIsICJfX3VwbG9hZEluc3RhbmNlVGFibGVzIiwgIl9fdXBsb2FkSW5zdGFuY2VTaWREYXRhVGV4dHVyZSIsICJfX3VwbG9hZEluc3RhbmNlUmVnaW9uIiwgIl9fcmVuZGVyV2l0aG91dEJ1ZmZlcnMiLCAiX19yZW5kZXJCdWNrZXQiLCAiX191cGxvYWRDdXJyZW50Q29tcG9uZW50U0lEcyIsICJfX3VwbG9hZExpZ2h0Q2x1c3RlclZpZXciLCAiX191c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZSIsICJfX3NldEluc3RhbmNlUmVtYXBJZGVudGl0eSIsICJfX3NldEluc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRpY2VzIiwgIl9fYmluZE11bHRpRHJhd1ZlcnRleERhdGFGb3JNYXRlcmlhbCIsICJfX3JlbmRlcklubmVyIiwgIl9fcmVuZGVyTXVsdGlEcmF3QmF0Y2giLCAiX19jaGFuZ2VkUHJvZ3JhbSIsICJfX3NoYWRlclByb2dyYW0iLCAiX19sYXN0TWF0ZXJpYWwiLCAiX19sYXN0VXBsb2FkZWRDb21wb25lbnRTSURzIiwgIl9fbGFzdENvbXBvbmVudFNJRHNQcm9ncmFtIiwgIl9faW5zdGFuY2VTaWRUZXh0dXJlTG9jYXRpb24iLCAiX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiIsICJfX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4TG9jYXRpb24iLCAiX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiIsICJfX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleFZhbHVlIiwgIl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhWYWx1ZSIsICJfX2luc3RhbmNlUmVtYXBJZGVudGl0eVZhbHVlIl0KfQo=
