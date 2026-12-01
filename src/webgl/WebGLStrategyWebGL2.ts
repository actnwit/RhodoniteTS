import { AnimationComponent } from '../foundation/components/Animation/AnimationComponent';
import { BlendShapeComponent } from '../foundation/components/BlendShape/BlendShapeComponent';
import { CameraComponent } from '../foundation/components/Camera/CameraComponent';
import { _getCameraControllerUpdateCount } from '../foundation/components/CameraController/CameraControllerUpdateCount';
import { LightComponent } from '../foundation/components/Light/LightComponent';
import { MeshComponent } from '../foundation/components/Mesh/MeshComponent';
import { MeshRendererComponent } from '../foundation/components/MeshRenderer/MeshRendererComponent';
import { SceneGraphComponent } from '../foundation/components/SceneGraph/SceneGraphComponent';
import { TransformComponent } from '../foundation/components/Transform/TransformComponent';
import { WellKnownComponentTIDs } from '../foundation/components/WellKnownComponentTIDs';
import { Component, type MemberInfo } from '../foundation/core/Component';
import { BufferUse } from '../foundation/definitions/BufferUse';
import { ComponentType } from '../foundation/definitions/ComponentType';
import { CompositionType } from '../foundation/definitions/CompositionType';
import { PixelFormat } from '../foundation/definitions/PixelFormat';
import type { ShaderSemanticsName } from '../foundation/definitions/ShaderSemantics';
import type { ShaderSemanticsInfo } from '../foundation/definitions/ShaderSemanticsInfo';
import { ShaderType, type ShaderTypeEnum } from '../foundation/definitions/ShaderType';
import { TextureFormat } from '../foundation/definitions/TextureFormat';
import { VertexAttribute } from '../foundation/definitions/VertexAttribute';
import type { Mesh } from '../foundation/geometry/Mesh';
import { Primitive } from '../foundation/geometry/Primitive';
import type { Material } from '../foundation/materials/core/Material';
import type { Vector2 } from '../foundation/math/Vector2';
import type { VectorN } from '../foundation/math/VectorN';
import type { Accessor } from '../foundation/memory/Accessor';
import type { Buffer } from '../foundation/memory/Buffer';
import { Logger } from '../foundation/misc/Logger';
import { CGAPIResourceRepository } from '../foundation/renderer/CGAPIResourceRepository';
import type { CGAPIStrategy } from '../foundation/renderer/CGAPIStrategy';
import { subtractByteRanges } from '../foundation/renderer/lightCluster/LightClusterLayout';
import { isSkipDrawing } from '../foundation/renderer/RenderingCommonMethods';
import type { RenderPass } from '../foundation/renderer/RenderPass';
import type { Engine } from '../foundation/system/Engine';
import type {
  Byte,
  CGAPIResourceHandle,
  Count,
  Index,
  IndexOf4Bytes,
  IndexOf16Bytes,
  PrimitiveUID,
  WebGLResourceHandle,
} from '../types/CommonTypes';
import type { InstanceSidTable } from './InstanceSidTable';
import {
  type DeferredMultiDraw,
  getMultiDrawStateKeyId,
  getPrimitiveMeshRendererFingerPrintId,
  type MultiDrawRunPlan,
  planMultiDrawRunsInto,
} from './MultiDraw';
import type { RenderingArgWebGL } from './types/CommonTypes';
import type { WebGLContextWrapper } from './WebGLContextWrapper';
import type { ShaderSources, WebGLStrategy } from './WebGLStrategy';
import WebGLStrategyCommonMethod, { setupShaderProgram } from './WebGLStrategyCommonMethod';

declare const spector: any;

/**
 * WebGL rendering strategy implementation that uses data textures for storing shader data.
 * This strategy stores uniform data in textures rather than traditional uniform variables,
 * enabling support for larger amounts of instance data and more efficient batch rendering.
 *
 * @remarks
 * This class implements both CGAPIStrategy and WebGLStrategy interfaces, providing
 * a complete rendering pipeline for WebGL with data texture optimization.
 * The strategy is particularly useful for rendering many instances with unique properties.
 */
export class WebGLStrategyWebGL2 implements CGAPIStrategy, WebGLStrategy {
  private __engine: Engine;
  private __dataTextureUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __dataUBOUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __morphOffsetsUniformBufferUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __morphWeightsUniformBufferUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __lastShader: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __lastMaterial?: WeakRef<Material>;
  private __lastMaterialStateVersion = -1;
  private __shaderProgram?: WebGLProgram;
  private __lastRenderPassTickCount = -1;
  /**
   * 1 when every mesh drawn in the current pass shows all of its instances, which lets the
   * vertex shader skip the remap texture fetch and read the SID texel directly.
   */
  private __instanceRemapIdentity = 1;
  /** Reused numeric run plan of the current bucket (no per-frame allocation). */
  private __runPlan: MultiDrawRunPlan = {
    starts: new Int32Array(0),
    counts: new Int32Array(0),
    keys: new Int32Array(0),
    count: 0,
  };
  /** Layout of the instance SID / remap regions inside the data texture. */
  private __dataTextureWidth = 0;
  private __instanceSidBaseRow = 0;
  private __instanceRemapBaseRow = 0;
  private __instanceSidBaseVec4 = 0;
  private __instanceRemapBaseVec4 = 0;
  private __instanceSidCapacity = 0;
  private __lightComponents?: LightComponent[];
  private __currentComponentSIDs?: VectorN;
  /** Program and values of the last currentComponentSIDs upload, used to skip redundant uploads. */
  private __lastComponentSIDsProgram?: WebGLProgram;
  private __lastUploadedComponentSIDs?: Float32Array;
  public _totalSizeOfGPUShaderDataStorageExceptMorphData = 0;
  /**
   * Total byte length of the GPUVertexData (morph target) buffers that the current data texture
   * contains. They are appended after the instance data, so the texture has to be recreated when
   * a mesh setup adds new ones.
   */
  private __dataTextureMorphDataByteLength = 0;

  private __uniformMorphOffsetsTypedArray?: Uint32Array;
  private __uniformMorphWeightsTypedArray?: Float32Array;
  private __isPreviousMorphWeightsSettled = true;
  private __lastBlendShapeComponentsUpdateCountForWeights = -1;
  private __lastMorphMaxIndex = -1;
  private __lastMaterialsUpdateCount = -1;
  private __lastLightClusterDataVersion = -1;
  private __lastLightComponentsUpdateCount = -1;
  private __lastGpuInstanceDataVersion = -1;
  private __lastTotalSizeOfGPUShaderDataStorageExceptMorphData = -1;
  private __lastTransformComponentsUpdateCount = -1;
  private __lastSceneGraphComponentsUpdateCount = -1;
  private __lastCameraComponentsUpdateCount = -1;
  private __lastCameraControllerComponentsUpdateCount = -1;
  private __lastGpuInstanceDataBufferCount = -1;

  private __lastMorphOffsetsUniformDataSize = -1;
  private __lastMorphWeightsUniformDataSize = -1;
  private __countOfBlendShapeComponents = -1;

  /**
   * Private constructor to enforce singleton pattern.
   * Immediately initializes __currentComponentSIDs from the engine's GlobalDataRepository
   * to avoid null reference errors during rendering.
   */
  private constructor(engine: Engine) {
    this.__engine = engine;
    // Initialize __currentComponentSIDs immediately to prevent null reference errors
    // This must be done after GlobalDataRepository.initialize() has been called in Engine.init()
    this.__currentComponentSIDs = this.__engine.globalDataRepository.getValue('currentComponentSIDs', 0);
  }

  /**
   * method definitions for component data access for data texture-based rendering.
   * Provides GLSL functions for accessing component data through data textures.
   * @param shaderType - The shader type (VertexShader or PixelShader)
   * @returns GLSL shader code string for the component data access method definitions
   */
  static __getComponentDataAccessMethodDefinitions_dataTexture(engine: Engine, shaderType: ShaderTypeEnum) {
    let str = '';
    const memberInfo = Component.getMemberInfo(engine);
    memberInfo.forEach((mapMemberNameMemberInfo, componentClass) => {
      mapMemberNameMemberInfo.forEach((memberInfo, memberName) => {
        if (memberInfo.shaderType !== shaderType && memberInfo.shaderType !== ShaderType.VertexAndPixelShader) {
          return;
        }
        const componentCountPerBufferView = Component.getComponentCountPerBufferView(engine).get(componentClass) ?? 1;
        if (CompositionType.isArray(memberInfo.compositionType)) {
          processForArrayType(memberInfo, componentClass, memberName, componentCountPerBufferView);
        } else {
          processForNonArrayType(memberInfo, componentClass, memberName, componentCountPerBufferView);
        }
      });
    });

    return str;

    function processForArrayType(
      memberInfo: MemberInfo,
      componentClass: typeof Component,
      memberName: string,
      componentCountPerBufferView: number
    ) {
      let typeStr = '';
      let fetchTypeStr = '';
      switch (memberInfo.compositionType) {
        case CompositionType.Vec4Array:
          typeStr = 'vec4';
          fetchTypeStr = 'fetchVec4';
          break;
        case CompositionType.Mat4Array:
          typeStr = 'mat4';
          fetchTypeStr = 'fetchMat4';
          break;
        case CompositionType.Mat4x3Array:
          typeStr = 'mat4x3';
          fetchTypeStr = 'fetchMat4x3';
          break;
        default:
          throw new Error(`Unsupported composition type: ${memberInfo.compositionType.str}`);
      }

      const vec4SizeOfProperty: IndexOf16Bytes = memberInfo.compositionType.getVec4SizeOfProperty();

      if (memberInfo.isVariableLength === true) {
        // Each instance has its own chunk. Its location is stored in the `${memberName}Location` member,
        // whose getter is generated before this one (it is registered before the variable-length member).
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
      const arrayLengthMap = Component.getArrayLengthOfMember(engine).get(componentClass) ?? new Map<string, number>();
      const arrayLength = arrayLengthMap.get(memberName) ?? 0;
      const arrayLengthStr = `int arrayLength = ${arrayLength};`;
      // The offsets of the buffer views are a compile-time constant. They must be declared at global scope: a local
      // array initializer runs on every call, which is expensive when a scene has many components of the class
      // (the table has one entry per buffer view, i.e. per camera for cameraComponentCountPerBufferView 1).
      const indicesName = `rnIndices_${memberName}`;
      const indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] + int(instanceIdInBufferView) * ${vec4SizeOfProperty} * arrayLength + ${vec4SizeOfProperty} * int(idxOfArray);`; // vec4_idx
      let conversionStr = '';
      if (memberInfo.convertToBool) {
        conversionStr = 'return (value > 0.5) ? true : false;';
      }
      str += `
  const int ${indicesName}[${locationOffsets_vec4_idx.length}] = int[${locationOffsets_vec4_idx.length}](${locationOffsets_vec4_idx.join(', ')});
  ${memberInfo.convertToBool ? 'bool' : typeStr} get_${memberName}(uint instanceId, uint idxOfArray) {
    uint instanceIdOfBufferViews = instanceId / ${componentCountPerBufferView}u;
    uint instanceIdInBufferView = instanceId % ${componentCountPerBufferView}u;
    ${arrayLengthStr}
    ${indexStr}
    ${typeStr} value = ${fetchTypeStr}(index);
    ${memberInfo.convertToBool ? conversionStr : 'return value;'}
  }
`;
    }
    function processForNonArrayType(
      memberInfo: MemberInfo,
      componentClass: typeof Component,
      memberName: string,
      componentCountPerBufferView: number
    ) {
      let typeStr = '';
      let fetchTypeStr = '';
      switch (memberInfo.compositionType) {
        case CompositionType.Mat4:
          typeStr = 'mat4';
          fetchTypeStr = 'fetchMat4';
          break;
        case CompositionType.Mat3:
          typeStr = 'mat3';
          fetchTypeStr = 'fetchMat3No16BytesAligned';
          break;
        case CompositionType.Vec4:
          typeStr = 'vec4';
          fetchTypeStr = 'fetchVec4';
          break;
        case CompositionType.Vec3:
          typeStr = 'vec3';
          fetchTypeStr = 'fetchVec3No16BytesAligned';
          break;
        case CompositionType.Scalar:
          typeStr = 'float';
          fetchTypeStr = 'fetchScalarNo16BytesAligned';
          break;
        default:
          throw new Error(`Unsupported composition type: ${memberInfo.compositionType.str}`);
      }

      const locationOffsets_vec4_idx = Component.getLocationOffsetOfMemberOfComponent(
        engine,
        componentClass,
        memberName
      );
      const indicesName = `rnIndices_${memberName}`;
      let indexStr = '';
      switch (memberInfo.compositionType) {
        case CompositionType.Mat4:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] + 4 * int(instanceIdInBufferView);`; // vec4_idx
          break;
        case CompositionType.Mat3:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] * 4 + 9 * int(instanceIdInBufferView);`; // scalar_idx
          break;
        case CompositionType.Vec4:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] + 1 * int(instanceIdInBufferView);`; // vec4_idx
          break;
        case CompositionType.Vec3:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] * 4 + 3 * int(instanceIdInBufferView);`; // scalar_idx
          break;
        case CompositionType.Scalar:
          indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] * 4 + 1 * int(instanceIdInBufferView);`; // scalar_idx
          break;
        default:
          throw new Error(`Unsupported composition type: ${memberInfo.compositionType.str}`);
      }
      let conversionStr = '';
      if (memberInfo.convertToBool) {
        conversionStr = 'return (value > 0.5) ? true : false;';
      }
      // Global const, for the same reason as in processForArrayType.
      str += `
  const int ${indicesName}[${locationOffsets_vec4_idx.length}] = int[${locationOffsets_vec4_idx.length}](${locationOffsets_vec4_idx.join(', ')});
  ${memberInfo.convertToBool ? 'bool' : typeStr} get_${memberName}(uint instanceId) {
    uint instanceIdOfBufferViews = instanceId / ${componentCountPerBufferView}u;
    uint instanceIdInBufferView = instanceId % ${componentCountPerBufferView}u;
    ${indexStr}
    ${typeStr} value = ${fetchTypeStr}(index);
    ${memberInfo.convertToBool ? conversionStr : 'return value;'}
  }
`;
    }
  }

  private static __getMorphedPositionGetter(engine: Engine): string {
    const morphUniformDataTargetNumbers = Primitive.getMorphUniformDataTargetNumbers();
    const morphUniformDataTargetNumbersStr = `
    const int rnMorphUniformDataTargetNumbers[${morphUniformDataTargetNumbers.length}] = int[${morphUniformDataTargetNumbers.length}](${morphUniformDataTargetNumbers.join(', ')});
    `;
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    const morphUniformDataOffsetsStr = `
    const int rnMorphUniformDataOffsets[${morphUniformDataOffsets.length}] = int[${morphUniformDataOffsets.length}](${morphUniformDataOffsets.join(', ')});
    `;
    const blendShapeUniformDataOffsets = BlendShapeComponent.getOffsetsInUniform(engine);
    const blendShapeUniformDataOffsetsStr = `
    const int rnBlendShapeUniformDataOffsets[${blendShapeUniformDataOffsets.length}] = int[${blendShapeUniformDataOffsets.length}](${blendShapeUniformDataOffsets.join(', ')});
    `;

    // The morphed position with the weights of the previous frame (motion vectors of temporal anti-aliasing).
    const previousMorphedPositionStr = engine._isPreviousMorphWeightsEnabled
      ? `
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
      }`
      : '';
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
  public setupShaderForMaterial(material: Material, primitive: Primitive): CGAPIResourceHandle {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    const _glw = webglResourceRepository.currentWebGLContextWrapper!;

    const [programUid, newOne] = material._createProgramWebGL(
      this.__engine,
      WebGLStrategyWebGL2.__getComponentDataAccessMethodDefinitions_dataTexture(this.__engine, ShaderType.VertexShader),
      WebGLStrategyWebGL2.__getComponentDataAccessMethodDefinitions_dataTexture(this.__engine, ShaderType.PixelShader),
      WebGLStrategyWebGL2.__getShaderPropertyOfGlobalDataRepository,
      WebGLStrategyWebGL2.__getShaderPropertyOfMaterial,
      WebGLStrategyWebGL2.__getMorphedPositionGetter(this.__engine),
      primitive
    );

    if (newOne) {
      material._setupBasicUniformsLocations(primitive);

      material._setUniformLocationsOfMaterialNodes(primitive);

      material._setupAdditionalUniformLocations(
        WebGLStrategyCommonMethod.getPointSpriteShaderSemanticsInfoArray(),
        primitive
      );

      this.__engine.globalDataRepository._setUniformLocationsForWebGL2ModeOnly(material.getShaderProgramUid(primitive));

      webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeights(
        programUid,
        this.__morphOffsetsUniformBufferUid,
        this.__morphWeightsUniformBufferUid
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
  public _reSetupShaderForMaterialBySpector(
    material: Material,
    primitive: Primitive,
    updatedShaderSources: ShaderSources,
    onError: (message: string) => void
  ): CGAPIResourceHandle {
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

    this.__engine.globalDataRepository._setUniformLocationsForWebGL2ModeOnly(material.getShaderProgramUid(primitive));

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
  private static __getShaderPropertyOfGlobalDataRepository(engine: Engine, info: ShaderSemanticsInfo) {
    const returnType = info.compositionType.getGlslStr(info.componentType);

    let indexStr: string;

    const isTexture = CompositionType.isTexture(info.compositionType);

    const methodName = info.semantic.replace('.', '_');

    // definition of uniform variable for texture sampler or what must be explicitly uniform variabl)
    let varDef = '';
    const varType = info.compositionType.getGlslStr(info.componentType);
    let varIndexStr = '';
    if (info.arrayLength) {
      varIndexStr = `[${info.arrayLength}]`;
    }
    if (info.needUniformInDataTextureMode || isTexture) {
      varDef = `  uniform ${varType} u_${methodName}${varIndexStr};\n`;
    }

    // inner contents of 'get_' shader function
    const vec4SizeOfProperty: IndexOf16Bytes = info.compositionType.getVec4SizeOfProperty();
    // for non-`index` property (this is general case)
    const scalarSizeOfProperty: IndexOf4Bytes = info.compositionType.getNumberOfComponents();
    const offsetOfProperty: IndexOf16Bytes = WebGLStrategyWebGL2.getOffsetOfPropertyOfGlobalDataRepository(
      engine,
      info.semantic
    );

    if (offsetOfProperty === -1) {
      Logger.default.error('Could not get the location offset of the property.');
    }

    let instanceSize = vec4SizeOfProperty;
    indexStr = `int vec4_idx = ${offsetOfProperty} + ${instanceSize} * instanceId;\n`;
    if (CompositionType.isArray(info.compositionType)) {
      instanceSize = vec4SizeOfProperty * (info.arrayLength ?? 1);
      const paddedAsVec4 = Math.ceil(scalarSizeOfProperty / 4) * 4;
      const instanceSizeInScalar = paddedAsVec4 * (info.arrayLength ?? 1);
      indexStr = `int vec4_idx = ${offsetOfProperty} + ${instanceSize} * instanceId + ${vec4SizeOfProperty} * int(idxOfArray);\n`;
      indexStr += `int scalar_idx = ${
        // IndexOf4Bytes
        offsetOfProperty * 4 // IndexOf16bytes to IndexOf4Bytes
      } + ${instanceSizeInScalar} * instanceId + ${scalarSizeOfProperty} * int(idxOfArray);\n`;
    }

    let intStr = '';
    if (info.componentType === ComponentType.Int && info.compositionType !== CompositionType.Scalar) {
      intStr = 'i';
    }

    let firstPartOfInnerFunc = '';
    if (!isTexture && !info.needUniformInDataTextureMode) {
      firstPartOfInnerFunc += `
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  int instanceId = int(_instanceId);
  ${indexStr}
  `;

      let str = `${varDef}\n${firstPartOfInnerFunc}`;

      switch (info.compositionType) {
        case CompositionType.Vec4:
        case CompositionType.Vec4Array:
          str += '        highp vec4 val = fetchElement(vec4_idx);\n';
          break;
        case CompositionType.Vec3:
          str += '        vec4 col0 = fetchElement(vec4_idx);\n';
          str += `        highp ${intStr}vec3 val = ${intStr}vec3(col0.xyz);`;
          break;
        case CompositionType.Vec3Array:
          str += '        vec3 val = fetchVec3No16BytesAligned(scalar_idx);\n';
          break;
        case CompositionType.Vec2:
          str += '        highp vec4 col0 = fetchElement(vec4_idx);\n';
          str += `        highp ${intStr}vec2 val = ${intStr}vec2(col0.xy);`;
          break;
        case CompositionType.Vec2Array:
          str += '        highp vec2 val = fetchVec2No16BytesAligned(scalar_idx);\n';
          break;
        case CompositionType.Scalar:
          str += '        vec4 col0 = fetchElement(vec4_idx);\n';
          if (info.componentType === ComponentType.Int) {
            str += '        int val = int(col0.x);';
          } else if (info.componentType === ComponentType.Bool) {
            str += '        bool val = bool(col0.x);';
          } else {
            str += '       float val = col0.x;';
          }
          break;
        case CompositionType.ScalarArray:
          str += '        float col0 = fetchScalarNo16BytesAligned(scalar_idx);\n';
          if (info.componentType === ComponentType.Int) {
            str += '        int val = int(col0);';
          } else if (info.componentType === ComponentType.Bool) {
            str += '        bool val = bool(col0);';
          } else {
            str += '       float val = col0;';
          }
          break;
        case CompositionType.Mat4:
          str += '        mat4 val = fetchMat4(vec4_idx);\n';
          break;
        case CompositionType.Mat4Array:
          str += '        mat4 val = fetchMat4(vec4_idx);\n';
          break;
        case CompositionType.Mat3:
          str += '        mat3 val = fetchMat3(vec4_idx);\n';
          break;
        case CompositionType.Mat3Array:
          str += '        mat3 val = fetchMat3No16BytesAligned(scalar_idx);\n';
          break;
        case CompositionType.Mat2:
          str += '        mat2 val = fetchMat2(vec4_idx);\n';
          break;
        case CompositionType.Mat2Array:
          str += '        mat2 val = fetchMat2No16BytesAligned(scalar_idx);\n';
          break;
        case CompositionType.Mat4x3Array:
          str += '        mat4x3 val = fetchMat4x3(vec4_idx);\n';
          break;
        default:
          // Logger.default.error('unknown composition type', info.compositionType.str, memberName);
          str += '';
      }
      str += `
  return val;
}
`;
      return str;
    }
    if (!isTexture && info.needUniformInDataTextureMode) {
      let varIndexStr = '';
      if (info.arrayLength) {
        varIndexStr = '[idxOfArray]';
      }
      const str = `${varDef}
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  return u_${methodName}${varIndexStr};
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
  private static __getShaderPropertyOfMaterial(engine: Engine, materialTypeName: string, info: ShaderSemanticsInfo) {
    const returnType = info.compositionType.getGlslStr(info.componentType);

    let indexStr: string;

    const isTexture = CompositionType.isTexture(info.compositionType);

    const methodName = info.semantic.replace('.', '_');

    // definition of uniform variable for texture sampler or what must be explicitly uniform variabl)
    let varDef = '';
    const varType = info.compositionType.getGlslStr(info.componentType);
    let varIndexStr = '';
    if (info.arrayLength) {
      varIndexStr = `[${info.arrayLength}]`;
    }
    if (info.needUniformInDataTextureMode || isTexture) {
      varDef = `  uniform ${varType} u_${methodName}${varIndexStr};\n`;
    }

    // inner contents of 'get_' shader function
    const vec4SizeOfProperty: IndexOf16Bytes = info.compositionType.getVec4SizeOfProperty();
    // for non-`index` property (this is general case)
    const scalarSizeOfProperty: IndexOf4Bytes = info.compositionType.getNumberOfComponents();
    const offsetOfProperty: IndexOf16Bytes[] = WebGLStrategyWebGL2.getOffsetOfPropertyOfMaterial(
      engine,
      info.semantic,
      materialTypeName
    );
    const materialCountPerBufferView = engine.materialRepository._getMaterialCountPerBufferView(materialTypeName)!;

    // Global const: a local array initializer runs on every call, which is expensive when the material type spans
    // many buffer views.
    const offsetsName = `rnOffsets_${methodName}`;
    const offsetStr = `const int ${offsetsName}[${offsetOfProperty.length}] = int[${offsetOfProperty.length}](${offsetOfProperty.join(', ')});`;

    let instanceSize = vec4SizeOfProperty;
    indexStr = `int vec4_idx = ${offsetsName}[instanceIdOfBufferViews] + ${instanceSize} * int(instanceIdInBufferView);\n`;
    if (CompositionType.isArray(info.compositionType)) {
      instanceSize = vec4SizeOfProperty * (info.arrayLength ?? 1);
      const paddedAsVec4 = Math.ceil(scalarSizeOfProperty / 4) * 4;
      const instanceSizeInScalar = paddedAsVec4 * (info.arrayLength ?? 1);
      indexStr = `int vec4_idx = ${offsetsName}[instanceIdOfBufferViews] + ${instanceSize} * int(instanceIdInBufferView) + ${vec4SizeOfProperty} * int(idxOfArray);\n`;
      indexStr += `int scalar_idx = ${offsetsName}[instanceIdOfBufferViews] * 4 + ${instanceSizeInScalar} * int(instanceIdInBufferView) + ${scalarSizeOfProperty} * int(idxOfArray);\n`;
    }

    let intStr = '';
    if (info.componentType === ComponentType.Int && info.compositionType !== CompositionType.Scalar) {
      intStr = 'i';
    }

    let firstPartOfInnerFunc = '';
    if (!isTexture && !info.needUniformInDataTextureMode) {
      firstPartOfInnerFunc += `
${offsetStr}
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  uint instanceId = _instanceId;
  uint instanceIdOfBufferViews = instanceId / ${materialCountPerBufferView}u;
  uint instanceIdInBufferView = instanceId % ${materialCountPerBufferView}u;
  ${indexStr}
  `;

      let str = `${varDef}\n${firstPartOfInnerFunc}`;

      switch (info.compositionType) {
        case CompositionType.Vec4:
        case CompositionType.Vec4Array:
          str += '        highp vec4 val = fetchElement(vec4_idx);\n';
          break;
        case CompositionType.Vec3:
          str += '        vec4 col0 = fetchElement(vec4_idx);\n';
          str += `        highp ${intStr}vec3 val = ${intStr}vec3(col0.xyz);`;
          break;
        case CompositionType.Vec3Array:
          str += '        vec3 val = fetchVec3No16BytesAligned(scalar_idx);\n';
          break;
        case CompositionType.Vec2:
          str += '        highp vec4 col0 = fetchElement(vec4_idx);\n';
          str += `        highp ${intStr}vec2 val = ${intStr}vec2(col0.xy);`;
          break;
        case CompositionType.Vec2Array:
          str += '        highp vec2 val = fetchVec2No16BytesAligned(scalar_idx);\n';
          break;
        case CompositionType.Scalar:
          str += '        vec4 col0 = fetchElement(vec4_idx);\n';
          if (info.componentType === ComponentType.Int) {
            str += '        int val = int(col0.x);';
          } else if (info.componentType === ComponentType.Bool) {
            str += '        bool val = bool(col0.x);';
          } else {
            str += '       float val = col0.x;';
          }
          break;
        case CompositionType.ScalarArray:
          str += '        float col0 = fetchScalarNo16BytesAligned(scalar_idx);\n';
          if (info.componentType === ComponentType.Int) {
            str += '        int val = int(col0);';
          } else if (info.componentType === ComponentType.Bool) {
            str += '        bool val = bool(col0);';
          } else {
            str += '       float val = col0;';
          }
          break;
        case CompositionType.Mat4:
          str += '        mat4 val = fetchMat4(vec4_idx);\n';
          break;
        case CompositionType.Mat4Array:
          str += '        mat4 val = fetchMat4(vec4_idx);\n';
          break;
        case CompositionType.Mat3:
          str += '        mat3 val = fetchMat3(vec4_idx);\n';
          break;
        case CompositionType.Mat3Array:
          str += '        mat3 val = fetchMat3No16BytesAligned(scalar_idx);\n';
          break;
        case CompositionType.Mat2:
          str += '        mat2 val = fetchMat2(vec4_idx);\n';
          break;
        case CompositionType.Mat2Array:
          str += '        mat2 val = fetchMat2No16BytesAligned(scalar_idx);\n';
          break;
        case CompositionType.Mat4x3Array:
          str += '        mat4x3 val = fetchMat4x3(vec4_idx);\n';
          break;
        default:
          // Logger.default.error('unknown composition type', info.compositionType.str, memberName);
          str += '';
      }
      str += `
  return val;
}
`;
      return str;
    }
    if (!isTexture && info.needUniformInDataTextureMode) {
      let varIndexStr = '';
      if (info.arrayLength) {
        varIndexStr = '[idxOfArray]';
      }
      const str = `${varDef}
${returnType} get_${methodName}(highp uint _instanceId, const uint idxOfArray) {
  return u_${methodName}${varIndexStr};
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
  private static getOffsetOfPropertyOfMaterial(
    engine: Engine,
    propertyName: ShaderSemanticsName,
    materialTypeName: string
  ) {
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
  private static getOffsetOfPropertyOfGlobalDataRepository(engine: Engine, propertyName: ShaderSemanticsName) {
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
  $load(meshComponent: MeshComponent) {
    const mesh = meshComponent.mesh as Mesh;
    if (mesh == null) {
      MeshComponent.alertNoMeshSet(meshComponent);
      return false;
    }

    this.__currentComponentSIDs = this.__engine.globalDataRepository.getValue('currentComponentSIDs', 0);

    // update VBO and VAO
    if (!mesh.isSetUpDone()) {
      mesh._updateVBOAndVAO();
      this.__recreateDataTextureIfMorphDataGrew();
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
  private __recreateDataTextureIfMorphDataGrew() {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      // The next prerender creates the texture with the current data.
      return;
    }
    const morphBuffers = this.__engine.memoryManager.getBuffers(BufferUse.GPUVertexData);
    let morphDataByteLength = 0;
    for (const buffer of morphBuffers) {
      morphDataByteLength += buffer.byteLength;
    }
    if (morphDataByteLength !== this.__dataTextureMorphDataByteLength) {
      this.deleteDataTexture();
    }
  }

  private __updateMorphOffsetsUniformBuffersInner() {
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    for (let i = 0; i < Primitive.getPrimitiveCountHasMorph(); i++) {
      const primitive = Primitive.getPrimitiveHasMorph(i);
      if (primitive != null) {
        for (let j = 0; j < primitive.targets.length; j++) {
          const target = primitive.targets[j];
          const accessor = target.get(VertexAttribute.Position.XYZ) as Accessor;
          const byteOffsetOfExistingBuffer = this.__engine.memoryManager.getByteOffsetOfExistingBuffers(
            BufferUse.GPUVertexData,
            accessor.bufferView.buffer.indexOfTheBufferUsage
          );
          this.__uniformMorphOffsetsTypedArray![morphUniformDataOffsets[i] + j] =
            (this.__engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData +
              byteOffsetOfExistingBuffer +
              accessor.byteOffsetInBuffer) /
            4 /
            4;
        }
      } else {
        break;
      }
    }
    const elementNumToCopy = morphUniformDataOffsets[morphUniformDataOffsets.length - 1];
    this.__engine.webglResourceRepository.updateUniformBuffer(
      this.__morphOffsetsUniformBufferUid,
      this.__uniformMorphOffsetsTypedArray!,
      0,
      elementNumToCopy
    );
  }

  common_$load(): void {
    this.__initMorphUniformBuffers();
  }

  private __initMorphUniformBuffers() {
    let needsRebindMorphUniformBuffers = false;
    const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
    const morphOffsetsUniformDataSize = Math.max(
      Math.ceil(morphUniformDataOffsets[morphUniformDataOffsets.length - 1] / 4) * 4 * 4,
      4
    );

    if (morphOffsetsUniformDataSize !== this.__lastMorphOffsetsUniformDataSize) {
      // delete the old morph offsets uniform buffer
      if (this.__morphOffsetsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.__engine.webglResourceRepository.deleteUniformBuffer(this.__morphOffsetsUniformBufferUid);
        this.__morphOffsetsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
      // create the new morph offsets uniform buffer
      this.__lastMorphOffsetsUniformDataSize = morphOffsetsUniformDataSize;
      if (this.__morphOffsetsUniformBufferUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayOffsets = new Uint32Array(morphOffsetsUniformDataSize);
        this.__uniformMorphOffsetsTypedArray = inputArrayOffsets;
        this.__morphOffsetsUniformBufferUid =
          this.__engine.webglResourceRepository.createUniformBufferWithBufferView(inputArrayOffsets);
        this.__updateMorphOffsetsUniformBuffersInner();
      }

      this.__lastMorphOffsetsUniformDataSize = morphOffsetsUniformDataSize;

      needsRebindMorphUniformBuffers = true;
    }

    const blendShapeWeightsUniformDataSize = BlendShapeComponent._getMorphWeightsUniformBufferFloatCount(this.__engine);

    if (blendShapeWeightsUniformDataSize !== this.__lastMorphWeightsUniformDataSize) {
      // delete the old morph weights uniform buffer
      if (this.__morphWeightsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.__engine.webglResourceRepository.deleteUniformBuffer(this.__morphWeightsUniformBufferUid);
        this.__morphWeightsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }

      // create the new morph weights uniform buffer
      if (this.__morphWeightsUniformBufferUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        const inputArrayWeights = new Float32Array(blendShapeWeightsUniformDataSize);
        this.__uniformMorphWeightsTypedArray = inputArrayWeights;
        this.__morphWeightsUniformBufferUid =
          this.__engine.webglResourceRepository.createUniformBufferWithBufferView(inputArrayWeights);
        this.__updateMorphWeightsUniformBuffer(true);
      }

      this.__lastMorphWeightsUniformDataSize = blendShapeWeightsUniformDataSize;

      needsRebindMorphUniformBuffers = true;
    }

    if (needsRebindMorphUniformBuffers) {
      this.__bindMorphUniformBuffers();
    }
  }

  private __bindMorphUniformBuffers() {
    if (
      this.__morphOffsetsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid &&
      this.__morphWeightsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid
    ) {
      this.__engine.webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(
        this.__morphOffsetsUniformBufferUid,
        this.__morphWeightsUniformBufferUid
      );
    }
  }

  private __updateMorphOffsetsUniformBuffers() {
    const morphMaxIndex = Primitive.getPrimitiveCountHasMorph();
    if (
      morphMaxIndex !== this.__lastMorphMaxIndex ||
      this.__engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData !==
        this.__lastTotalSizeOfGPUShaderDataStorageExceptMorphData
    ) {
      this.__updateMorphOffsetsUniformBuffersInner();
      this.__lastTotalSizeOfGPUShaderDataStorageExceptMorphData =
        this.__engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData;
      this.__lastMorphMaxIndex = morphMaxIndex;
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
  private __createAndUpdateDataTexture() {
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
  private __createAndUpdateDataTextureInner() {
    const memoryManager = this.__engine.memoryManager;

    // the GPU global Storage
    const sizesOfTheBuffers = memoryManager.getSizesOfTheBuffers(BufferUse.GPUInstanceData);
    const totalSizeOfTheBuffers = sizesOfTheBuffers.reduce((acc, size) => acc + size, 0);
    const gpuInstanceDataBuffers = memoryManager.getBuffers(BufferUse.GPUInstanceData);
    const gpuInstanceDataBufferCount = gpuInstanceDataBuffers.length;
    if (gpuInstanceDataBufferCount !== this.__lastGpuInstanceDataBufferCount) {
      this.__lastGpuInstanceDataBufferCount = gpuInstanceDataBufferCount;
      this.deleteDataTexture();
    }

    const glw = this.__engine.webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null) {
      return;
    }
    const dataTextureWidth = glw.getMaxTextureSize();
    if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const totalSizeOfTheBuffersInTexel = totalSizeOfTheBuffers / 4 / 4;
      const dataTextureHeight = Math.ceil(totalSizeOfTheBuffersInTexel / dataTextureWidth);
      const dataTextureByteSize = dataTextureWidth * dataTextureHeight * 4 * 4;
      // The light cluster lists are large and uploaded as dirty ranges, so the generic upload skips them.
      const lightClusterSystem = this.__engine.lightClusterSystem;
      const excludedByteRanges = lightClusterSystem._getExcludedByteRanges();
      let layerByteOffset = 0;
      for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
        const gpuInstanceDataBuffer = gpuInstanceDataBuffers[i];
        // Only the bytes in use are uploaded. The rest of the layer is allocated but never read.
        const bufferSizeForDataTextureInByte = gpuInstanceDataBuffer.takenSizeInByte;
        if (bufferSizeForDataTextureInByte > dataTextureByteSize) {
          Logger.default.warn('The buffer size exceeds the size of the data texture.');
        }
        const layerArray = new Float32Array(gpuInstanceDataBuffer.getArrayBuffer());
        for (const [start, end] of subtractByteRanges(
          layerByteOffset,
          layerByteOffset + Math.min(bufferSizeForDataTextureInByte, dataTextureByteSize),
          excludedByteRanges
        )) {
          this.__uploadDataTextureTexels(layerArray, layerByteOffset, start, end, dataTextureWidth);
        }

        layerByteOffset += gpuInstanceDataBuffer.byteLength;
      }
      // Upload the byte ranges the light cluster system rebuilt on the CPU since the last frame. They were skipped
      // by the generic upload above; the ranges of a view never cross a buffer boundary (a view region is allocated
      // in one buffer), so the layer can be found with a simple containment test.
      for (const [start, end] of lightClusterSystem._takeDirtyByteRanges()) {
        let layerStart = 0;
        for (const buffer of gpuInstanceDataBuffers) {
          const layerEnd = layerStart + buffer.byteLength;
          if (start >= layerStart && end <= layerEnd) {
            const layerArray = new Float32Array(buffer.getArrayBuffer());
            this.__uploadDataTextureTexels(layerArray, layerStart, start, end, dataTextureWidth);
            break;
          }
          layerStart = layerEnd;
        }
      }
    } else {
      const morphBuffers = memoryManager.getBuffers(BufferUse.GPUVertexData);

      // Reserve the whole capacity of each GPU instance data buffer (aligned to the rows of the texture),
      // and place the morph data after them. This layout matches the update path above and the locations
      // used by shaders (see MemoryManager.getByteOffsetOfExistingBuffers), and allocations after the creation
      // of the texture (e.g. bone data of a SkeletalComponent) never overwrite the morph data.
      const dataTextureWidthInByte = dataTextureWidth * 4 * 4;
      const instanceDataRegionSizes: Byte[] = gpuInstanceDataBuffers.map(
        buffer => Math.ceil(buffer.byteLength / dataTextureWidthInByte) * dataTextureWidthInByte
      );
      const instanceDataRegionTotalSize = instanceDataRegionSizes.reduce((acc, size) => acc + size, 0);
      const morphBufferByteLength = morphBuffers.reduce((acc, buffer) => acc + buffer.byteLength, 0);
      const dataRows = Math.max(
        Math.ceil((instanceDataRegionTotalSize + morphBufferByteLength) / dataTextureWidthInByte),
        1
      );

      // Append the instance SID / remap tables to the data texture so that multi-draw
      // rendering does not consume extra texture units (mobile texture unit limits).
      // The rows are only reserved while the feature is usable.
      const isInstanceSidEnabled =
        this.__engine.config.isMultiDrawEnabled && this.__engine.webglResourceRepository.isInstanceSidTextureCapable;
      const sidTable = this.__engine.webglResourceRepository.instanceSidTable;
      const sidSlotCapacity = isInstanceSidEnabled ? Math.max(sidTable.usedEnd, 1) : 0;
      const sidRows = isInstanceSidEnabled ? Math.max(Math.ceil(sidSlotCapacity / dataTextureWidth), 1) : 0;
      const remapRows = isInstanceSidEnabled
        ? Math.max(Math.ceil(Math.ceil(sidSlotCapacity / 4) / dataTextureWidth), 1)
        : 0;
      const dataTextureHeight = dataRows + sidRows + remapRows;
      this.__dataTextureWidth = dataTextureWidth;
      this.__instanceSidBaseRow = dataRows;
      this.__instanceRemapBaseRow = dataRows + sidRows;
      this.__instanceSidBaseVec4 = this.__instanceSidBaseRow * dataTextureWidth;
      this.__instanceRemapBaseVec4 = this.__instanceRemapBaseRow * dataTextureWidth;
      this.__instanceSidCapacity = sidSlotCapacity;
      this.__dataTextureMorphDataByteLength = morphBufferByteLength;
      if (isInstanceSidEnabled) {
        // The new texture starts zeroed, so both regions must be uploaded again.
        sidTable.markAllDirty();
      }

      this.__engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData = instanceDataRegionTotalSize;

      // Create the storage without uploading its whole (mostly unused) capacity. texStorage2D zero-fills
      // the texture, and only the bytes in use are uploaded below, so a recreation costs the data in use
      // (e.g. a few hundred KB) instead of the full reserved pool (128 MB at the default ratios).
      this.__dataTextureUid = this.__engine.webglResourceRepository.createTexStorage2D({
        levels: 1,
        internalFormat: TextureFormat.RGBA32F,
        width: dataTextureWidth,
        height: dataTextureHeight,
      });
      let dstByteOffset = 0;
      gpuInstanceDataBuffers.forEach((buffer, i) => {
        // The rest of the region is not taken yet, so it stays zero.
        this.__uploadDataTextureTexels(
          new Float32Array(buffer.getArrayBuffer()),
          dstByteOffset,
          dstByteOffset,
          dstByteOffset + buffer.takenSizeInByte,
          dataTextureWidth
        );
        dstByteOffset += instanceDataRegionSizes[i];
      });
      morphBuffers.forEach(buffer => {
        this.__uploadDataTextureTexels(
          new Float32Array(buffer.getArrayBuffer()),
          dstByteOffset,
          dstByteOffset,
          dstByteOffset + buffer.byteLength,
          dataTextureWidth
        );
        dstByteOffset += buffer.byteLength;
      });

      // The new texture contains everything, including the light clusters built on the CPU.
      this.__engine.lightClusterSystem._takeDirtyByteRanges();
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
  private __uploadDataTextureTexels(
    layerArray: Float32Array,
    layerByteOffset: number,
    start: number,
    end: number,
    width: number
  ) {
    const repository = this.__engine.webglResourceRepository;
    let texel = Math.floor(start / 16);
    const endTexel = Math.ceil(end / 16);
    const layerTexel = layerByteOffset / 16;
    const upload = (x: number, y: number, w: number, h: number, firstTexel: number) => {
      const from = (firstTexel - layerTexel) * 4;
      repository.updateTexture(this.__dataTextureUid, layerArray.subarray(from, from + w * h * 4), {
        level: 0,
        offsetX: x,
        offsetY: y,
        width: w,
        height: h,
        format: PixelFormat.RGBA,
        type: ComponentType.Float,
      });
    };
    while (texel < endTexel) {
      const x = texel % width;
      const y = Math.floor(texel / width);
      if (x !== 0 || endTexel - texel < width) {
        // a partial row
        const count = Math.min(width - x, endTexel - texel);
        upload(x, y, count, 1, texel);
        texel += count;
      } else {
        // full rows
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
  deleteDataTexture(): void {
    if (this.__dataTextureUid != null) {
      this.__engine.webglResourceRepository.deleteTexture(this.__dataTextureUid);
      this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    this.__instanceSidCapacity = 0;
    this.__dataTextureWidth = 0;
    this.__dataTextureMorphDataByteLength = 0;
    // The old texture object is gone, so the next draw must bind the program and the
    // data texture again even if the same shader program is still current.
    this.__lastShader = CGAPIResourceRepository.InvalidCGAPIResourceUid;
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
  prerender(): void {
    // The instance SID / remap regions are appended to the data texture. Recreate it
    // when the number of stable instance slots outgrows the currently reserved rows.
    const instanceSidEnabled =
      this.__engine.config.isMultiDrawEnabled && this.__engine.webglResourceRepository.isInstanceSidTextureCapable;
    if (instanceSidEnabled) {
      const sidTable = this.__engine.webglResourceRepository.instanceSidTable;
      if (
        this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid &&
        sidTable.usedEnd > this.__instanceSidCapacity
      ) {
        this.deleteDataTexture();
      }
    }

    // Re-upload the GPU instance data when any of its sources changed. The light cluster system is one of them:
    // it writes the all-light list and the cluster tables into the same data, so its `dataVersion` has to be
    // compared like the component update counts. (The cluster tables themselves are uploaded as dirty ranges by
    // __createAndUpdateDataTextureInner.)
    if (
      AnimationComponent.getIsAnimating(this.__engine) ||
      TransformComponent.getUpdateCount(this.__engine) !== this.__lastTransformComponentsUpdateCount ||
      SceneGraphComponent.getUpdateCount(this.__engine) !== this.__lastSceneGraphComponentsUpdateCount ||
      CameraComponent.getCurrentCameraUpdateCount(this.__engine) !== this.__lastCameraComponentsUpdateCount ||
      _getCameraControllerUpdateCount(this.__engine) !== this.__lastCameraControllerComponentsUpdateCount ||
      this.__engine.materialRepository.stateVersion !== this.__lastMaterialsUpdateCount ||
      this.__engine.lightClusterSystem.dataVersion !== this.__lastLightClusterDataVersion ||
      LightComponent.getUpdateCount(this.__engine) !== this.__lastLightComponentsUpdateCount ||
      this.__engine._gpuInstanceDataVersion !== this.__lastGpuInstanceDataVersion ||
      this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid
    ) {
      // Setup GPU Storage (Data Texture & UBO)
      this.__createAndUpdateDataTexture();
      this.__createAndUpdateUBO();
      this.__lastTransformComponentsUpdateCount = TransformComponent.getUpdateCount(this.__engine);
      this.__lastSceneGraphComponentsUpdateCount = SceneGraphComponent.getUpdateCount(this.__engine);
      this.__lastCameraComponentsUpdateCount = CameraComponent.getCurrentCameraUpdateCount(this.__engine);
      this.__lastCameraControllerComponentsUpdateCount = _getCameraControllerUpdateCount(this.__engine);
      this.__lastMaterialsUpdateCount = this.__engine.materialRepository.stateVersion;
      this.__lastLightClusterDataVersion = this.__engine.lightClusterSystem.dataVersion;
      this.__lastLightComponentsUpdateCount = LightComponent.getUpdateCount(this.__engine);
      this.__lastGpuInstanceDataVersion = this.__engine._gpuInstanceDataVersion;
    }

    if (
      BlendShapeComponent.updateCount !== this.__lastBlendShapeComponentsUpdateCountForWeights ||
      BlendShapeComponent.getCountOfBlendShapeComponents(this.__engine) !== this.__countOfBlendShapeComponents
    ) {
      this.__updateMorphWeightsUniformBuffer();
      this.__lastBlendShapeComponentsUpdateCountForWeights = BlendShapeComponent.updateCount;
      this.__countOfBlendShapeComponents = BlendShapeComponent.getCountOfBlendShapeComponents(this.__engine);
      this.__engine.materialRepository._makeShaderInvalidateToMorphMaterials();
    } else {
      this.__settlePreviousMorphWeights();
    }

    this.__updateMorphOffsetsUniformBuffers();

    this.__lightComponents = this.__engine.componentRepository.getComponentsWithType(LightComponent) as
      | LightComponent[]
      | undefined;
  }

  /**
   * Updates uniform buffers containing morph target weights for blend shape animation.
   * Copies weight values from blend shape components to GPU-accessible uniform buffers.
   */
  private __updateMorphWeightsUniformBuffer(isNewBuffer = false) {
    const memoryManager = this.__engine.memoryManager;
    const blendShapeDataBuffer: Buffer | undefined = memoryManager.getBuffer(BufferUse.GPUVertexData);
    if (blendShapeDataBuffer == null) {
      return;
    }
    if (blendShapeDataBuffer.takenSizeInByte === 0) {
      return;
    }

    const elementNumToCopy = BlendShapeComponent._writeMorphWeightsUniformArray(
      this.__engine,
      this.__uniformMorphWeightsTypedArray!,
      isNewBuffer
    );
    this.__isPreviousMorphWeightsSettled = false;
    if (elementNumToCopy > 0) {
      this.__uploadMorphWeights(elementNumToCopy);
    }
  }

  private __uploadMorphWeights(elementNumToCopy: number) {
    this.__engine.webglResourceRepository.updateUniformBuffer(
      this.__morphWeightsUniformBufferUid,
      this.__uniformMorphWeightsTypedArray!,
      0,
      elementNumToCopy
    );
  }

  /**
   * Makes the weights of the previous frame in the morph weights uniform buffer equal to the current weights once
   * the weights stopped changing (temporal anti-aliasing only).
   */
  private __settlePreviousMorphWeights() {
    if (this.__isPreviousMorphWeightsSettled || this.__uniformMorphWeightsTypedArray == null) {
      return;
    }
    this.__isPreviousMorphWeightsSettled = true;
    const elementNumToCopy = BlendShapeComponent._settlePreviousMorphWeights(
      this.__engine,
      this.__uniformMorphWeightsTypedArray
    );
    if (elementNumToCopy > 0) {
      this.__uploadMorphWeights(elementNumToCopy);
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
  private __isUboUse() {
    return (
      this.__engine.webglResourceRepository.currentWebGLContextWrapper!.isWebGL2 && this.__engine.config.isUboEnabled
    );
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
  private __createAndUpdateUBO() {
    if (this.__isUboUse()) {
      const glw = this.__engine.webglResourceRepository.currentWebGLContextWrapper;
      const alignedMaxUniformBlockSize = glw!.getAlignedMaxUniformBlockSize();
      const maxConventionBlocks = glw!.getMaxConventionUniformBlocks();
      const memoryManager = this.__engine.memoryManager;
      const buffer: Buffer | undefined = memoryManager.getBuffer(BufferUse.GPUInstanceData);
      if (this.__dataUBOUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.__dataUBOUid = this.__engine.webglResourceRepository.setupUniformBufferDataArea(
          new Float32Array(buffer!.getArrayBuffer())
        );
      } else {
        const array = new Float32Array(buffer!.getArrayBuffer());
        this.__engine.webglResourceRepository.updateUniformBuffer(
          this.__dataUBOUid,
          array,
          0,
          (alignedMaxUniformBlockSize * maxConventionBlocks) / 4 // (4 bytes unit)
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
  attachGPUData(_primitive: Primitive): void {}

  /**
   * Internal GPU data attachment (placeholder implementation).
   * This method is part of the interface but not actively used in data texture strategy.
   *
   * @param gl - The WebGL rendering context
   * @param shaderProgram - The shader program to attach data to
   */
  attachGPUDataInner(_gl: WebGLRenderingContext, _shaderProgram: WebGLProgram) {}

  /**
   * Attaches vertex data for a primitive (placeholder implementation).
   * This method is part of the interface but delegates to attachVertexDataInner.
   *
   * @param i - Index parameter (unused in this implementation)
   * @param primitive - The primitive to attach vertex data for
   * @param glw - The WebGL context wrapper
   * @param instanceIDBufferUid - The instance ID buffer resource handle
   */
  attachVertexData(
    _i: number,
    _primitive: Primitive,
    _glw: WebGLContextWrapper,
    _instanceIDBufferUid: WebGLResourceHandle
  ): void {}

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
  attachVertexDataInner(
    mesh: Mesh,
    primitive: Primitive,
    primitiveIndex: Index,
    glw: WebGLContextWrapper,
    _instanceIDBufferUid: WebGLResourceHandle
  ): void {
    // bind
    const vao = this.__engine.webglResourceRepository.getWebGLResource(
      mesh.getVaoUids(primitiveIndex)
    ) as WebGLVertexArrayObjectOES;
    if (vao != null) {
      glw.bindVertexArray(vao);
    } else {
      // The previous draw may have left its VAO bound. Unbind it so that the attribute setup below
      // goes to the default vertex array instead of overwriting that VAO.
      glw.bindVertexArray(null);
      const vertexHandles = primitive.vertexHandles!;
      this.__engine.webglResourceRepository.setVertexDataToPipeline(vertexHandles, primitive, mesh._variationVBOUid);
      const ibo = this.__engine.webglResourceRepository.getWebGLResource(vertexHandles.iboHandle!) as WebGLBuffer;
      const gl = glw.getRawContext();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    }
  }

  /**
   * Detaches vertex data after rendering to keep VAO state isolated from external renderers.
   *
   * @param glw - The WebGL context wrapper for WebGL operations
   */
  dettachVertexData(glw: WebGLContextWrapper): void {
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
  static init(engine: Engine) {
    return new WebGLStrategyWebGL2(engine);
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
  private __setCurrentComponentSIDsForEachDisplayIdx(renderPass: RenderPass, displayIdx: 0 | 1, isVRMainPass: boolean) {
    if (isVRMainPass) {
      let cameraComponentSid = -1;
      const webxrSystem = this.__engine._webXRSystemIfEnabled;
      if (webxrSystem?.isWebXRMode) {
        if (webxrSystem.isMultiView()) {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(0);
        } else {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(displayIdx);
        }
      }
      this.__currentComponentSIDs!._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponentSid;
    } else {
      // Non-VR Rendering
      let cameraComponent = renderPass.cameraComponent;
      if (cameraComponent == null) {
        // if the renderPass has no cameraComponent, try to get the current cameraComponent
        cameraComponent = this.__engine.componentRepository.getComponent(
          CameraComponent,
          CameraComponent.getCurrent(this.__engine)
        ) as CameraComponent;
      }
      if (cameraComponent) {
        this.__currentComponentSIDs!._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponent.componentSID;
      } else {
        this.__currentComponentSIDs!._v[WellKnownComponentTIDs.CameraComponentTID] = -1;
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
  private __setCurrentComponentSIDsForEachPrimitive(
    _gl: WebGLRenderingContext,
    material: Material,
    _shaderProgram: WebGLProgram
  ) {
    if (this.__currentComponentSIDs == null) {
      this.__currentComponentSIDs = this.__engine.globalDataRepository.getValue('currentComponentSIDs', 0);
    }

    this.__currentComponentSIDs!._v[0] = material.materialSID;
  }

  /**
   * Packs the visible instances of every mesh drawn in this pass into the engine-wide
   * remap table and uploads the instance SID / remap textures once before drawing.
   * This must happen before any draw so that a multi-draw batch spanning several meshes
   * sees the remap entries of all its meshes.
   */
  private __uploadInstanceTables(
    primitiveUids: PrimitiveUID[],
    renderPass: RenderPass,
    primitives: Primitive[] | null
  ): void {
    if (!this.__engine.config.isMultiDrawEnabled) {
      return;
    }
    const webglResourceRepository = this.__engine.webglResourceRepository;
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
    // Every mesh shows all of its instances: the remap table is the identity, so the
    // vertex shader can index the SID texel directly and skip a dependent fetch.
    this.__instanceRemapIdentity = anyCulled ? 0 : 1;
    if (!anyCulled) {
      // Remap entries are unused and every drawn mesh's SID records are already written,
      // so nothing has to be packed for this pass.
      this.__uploadInstanceSidDataTexture(table);
      return;
    }

    const culledEntityStamp = cullingState!.culledEntityStamp;
    const cullTick = cullingState!.cullTick;
    const cullingId = cullingState!.cullingId;
    for (let i = 0; i < primitiveUids.length; i++) {
      const primitiveUid = primitiveUids[i];
      if (primitiveUid === -1) {
        continue;
      }
      const primitive = primitives != null ? primitives[i] : Primitive.getPrimitive(primitiveUid);
      if (primitive == null) {
        continue;
      }
      const mesh = primitive.mesh as Mesh;
      if (mesh == null || mesh._remapPrepassId === cullingId) {
        continue;
      }
      mesh._remapPrepassId = cullingId;
      mesh._packVisibleInstancesToVariationVBO(culledEntityStamp, cullTick);
    }
    this.__uploadInstanceSidDataTexture(table);
  }

  /**
   * Uploads the dirty instance SID / remap rows into the engine data texture.
   * The two tables are stored in reserved rows after the component data, so the
   * shader can read them from texture unit 0 and no extra texture unit is consumed.
   */
  private __uploadInstanceSidDataTexture(table: InstanceSidTable): void {
    if (this.__dataTextureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid || this.__dataTextureWidth <= 0) {
      return;
    }
    const usedEnd = table.usedEnd;
    if (usedEnd <= 0) {
      table.clearSidDirty();
      table.clearRemapDirty();
      return;
    }

    if (table.sidDirty) {
      this.__uploadInstanceRegion(this.__instanceSidBaseRow, usedEnd, (dst, texelOffset, count) =>
        table.writeSidTexels(dst, texelOffset, count)
      );
      table.clearSidDirty();
    }
    // When no instance is culled the shader skips the remap lookup, so a stale remap
    // region is harmless and the upload can be deferred until a culled pass needs it.
    if (table.remapDirty && this.__instanceRemapIdentity === 0) {
      this.__uploadInstanceRegion(this.__instanceRemapBaseRow, Math.ceil(usedEnd / 4), (dst, texelOffset, count) =>
        table.writeRemapTexels(dst, texelOffset, count)
      );
      table.clearRemapDirty();
    }
  }

  /**
   * Uploads `texelCount` texels starting at `baseRow` to the data texture. Rows are
   * `this.__dataTextureWidth` texels wide, so the last row is uploaded partially.
   */
  private __uploadInstanceRegion(
    baseRow: number,
    texelCount: number,
    fill: (dst: Float32Array, texelOffset: number, count: number) => void
  ): void {
    const width = this.__dataTextureWidth;
    let remaining = texelCount;
    let texelOffset = 0;
    let row = baseRow;
    while (remaining > 0) {
      const count = Math.min(remaining, width);
      const data = new Float32Array(count * 4);
      fill(data, texelOffset, count);
      this.__engine.webglResourceRepository.updateTexture(this.__dataTextureUid, data, {
        level: 0,
        offsetX: 0,
        offsetY: row,
        width: count,
        height: 1,
        format: PixelFormat.RGBA,
        type: ComponentType.Float,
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
  common_$render(
    primitiveUids: PrimitiveUID[],
    renderPass: RenderPass,
    renderPassTickCount: Count,
    _displayIdx: Index
  ) {
    if (typeof spector !== 'undefined') {
      spector.setMarker('|  |  WebGL2:common_$render#');
    }
    const glw = this.__engine.webglResourceRepository.currentWebGLContextWrapper!;
    const gl = glw.getRawContextAsWebGL2();

    const isVRMainPass = WebGLStrategyCommonMethod.isVrMainPass(this.__engine, renderPass);
    const displayCount = WebGLStrategyCommonMethod.getDisplayCount(isVRMainPass, this.__engine._webXRSystemIfEnabled);
    // The sort publishes the primitives in the same order as their uids, so the hot loops can
    // skip a repository lookup per primitive. The check keeps this valid for callers that pass
    // another array (e.g. a cloned render pass).
    const primitives = renderPass._lastPrimitiveUids === primitiveUids ? renderPass._lastPrimitives : null;

    if (renderPass.isBufferLessRenderingMode()) {
      this.__renderWithoutBuffers(gl, renderPass, isVRMainPass);
      gl.depthMask(true);
      return true;
    }

    this.__uploadInstanceTables(primitiveUids, renderPass, primitives);

    let renderedSomething = false;

    // For opaque primitives
    if (renderPass._toRenderOpaquePrimitives) {
      if (!renderPass.depthWriteMask) {
        gl.depthMask(false);
      }
      // Drawing from the nearest object
      renderedSomething =
        this.__renderBucket(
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
      // Draw Translucent primitives
      renderedSomething =
        this.__renderBucket(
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
      // Draw Blend primitives with ZWrite
      renderedSomething =
        this.__renderBucket(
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
      // disable depth write for blend primitives
      gl.depthMask(false);

      // Draw Blend primitives without ZWrite
      renderedSomething =
        this.__renderBucket(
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

    // Draws leave their VAO bound (see __renderInner), so detach once per pass to keep the VAO state
    // isolated from external renderers (e.g. Effekseer) and from other passes.
    this.dettachVertexData(glw);

    this.__lastRenderPassTickCount = renderPassTickCount;

    // this.__webglResourceRepository.unbindTextureSamplers();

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
  private __renderWithoutBuffers(gl: WebGL2RenderingContext, renderPass: RenderPass, isVRMainPass: boolean) {
    // setup shader program
    const material: Material = renderPass.material!;
    const primitive: Primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    setupShaderProgram(material, primitive, this);

    const shaderProgramUid = material.getShaderProgramUid(primitive);
    const shaderProgram = this.__engine.webglResourceRepository.getWebGLResource(shaderProgramUid)! as WebGLProgram;
    gl.useProgram(shaderProgram);
    this.__lastShader = shaderProgramUid;

    // Bind DataTexture
    this.bindDataTexture(gl, shaderProgram);

    this.__setCurrentComponentSIDsForEachPrimitive(gl, material, shaderProgram);

    // The regular draws loop over the eyes of a stereo VR pass themselves (the engine does not
    // split the pass for WebGL). The buffer-less pass has to do the same: drawing once with the
    // camera of display 0 gave the right eye the left eye's background (or none at all).
    const displayCount = WebGLStrategyCommonMethod.getDisplayCount(isVRMainPass, this.__engine._webXRSystemIfEnabled);

    WebGLStrategyCommonMethod.setWebGLParameters(this.__engine, material, gl);

    material._setParametersToGpuWebGLWithOutInternalSetting({
      shaderProgram,
      firstTime: true,
    });

    if (renderPass.depthWriteMask) {
      gl.depthMask(true);
    } else {
      gl.depthMask(false);
    }

    // A buffer-less draw binds no vertex buffer, so the shader reads the generic value of the
    // materialSID attribute. Full-screen shaders (blur, luminance detection, tone mapping, ...)
    // look up their parameters in the data texture by materialSID, so it must be set for this
    // draw; otherwise they read another material's row (or an undefined value). The instance SID
    // lookup is unused by these shaders, but prerequisites still declares its uniforms, so keep
    // them defined as well.
    const glw = this.__engine.webglResourceRepository.currentWebGLContextWrapper;
    if (glw != null && this.__useMaterialSidAttribute(glw)) {
      // The default VAO has no enabled attribute arrays, so the generic values are used.
      gl.bindVertexArray(null);
      gl.vertexAttribI4ui(VertexAttribute.MaterialSid.getAttributeSlot(), material.materialSID, 0, 0, 0);
      gl.vertexAttribI4ui(VertexAttribute.Instance.getAttributeSlot(), 0, 0, 0, 0);
      this.__setInstanceRemapIdentity(gl, shaderProgram);
      this.__setInstanceSidDataTextureIndices(gl, shaderProgram);
    }

    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      if (isVRMainPass) {
        WebGLStrategyCommonMethod.setVRViewport(this.__engine, renderPass, displayIdx);
      } else {
        this.__engine.webglResourceRepository.setViewport(this.__engine, renderPass.getViewport());
      }
      this.__setCurrentComponentSIDsForEachDisplayIdx(renderPass, displayIdx as 0 | 1, isVRMainPass);

      this.__uploadCurrentComponentSIDs(gl, shaderProgram);
      this.__uploadLightClusterView(gl, shaderProgram);

      if ((shaderProgram as any).vrState != null && isVRMainPass) {
        const vrState = this.__engine.globalDataRepository.getValue('vrState', 0) as Vector2;
        vrState._v[0] = 1;
        vrState._v[1] = displayCount > 1 ? displayIdx : 0;
        (shaderProgram as any)._gl.uniform2iv((shaderProgram as any).vrState, vrState._v);
      }

      gl.drawArrays(
        renderPass._primitiveModeForBufferLessRendering.index,
        0,
        renderPass._drawVertexNumberForBufferLessRendering
      );
    }
  }

  /** Whether the per-vertex materialSID / instanceBase attribute path is active. */
  private __useMaterialSidAttribute(glw: WebGLContextWrapper): boolean {
    return (
      this.__engine.config.isMultiDrawEnabled &&
      glw.webgl2ExtMD != null &&
      this.__engine.webglResourceRepository.instanceSidTable.isSupported
    );
  }

  /**
   * Binds the VAO variant matching the effective material and sets the generic
   * materialSID when the per-vertex materialSID buffer must not be used
   * (non-grouped primitives and render-pass material overrides).
   */
  private __bindMultiDrawVertexDataForMaterial(
    primitive: Primitive,
    material: Material,
    glw: WebGLContextWrapper
  ): void {
    const slot = VertexAttribute.MaterialSid.getAttributeSlot();
    const group = primitive._multiDrawGroup;
    const gl = glw.getRawContextAsWebGL2();
    if (group == null || group.vertexHandles == null) {
      // Legacy VAO: the attribute is disabled and reads the generic value.
      gl.vertexAttribI4ui(slot, material.materialSID, 0, 0, 0);
      return;
    }
    const isPerVertexMaterial = material === primitive.material;
    const vaoHandle = isPerVertexMaterial ? group.vertexHandles.vaoHandle : group.genericMaterialSidVaoHandle;
    if (vaoHandle != null) {
      const vao = this.__engine.webglResourceRepository.getWebGLResource(vaoHandle) as WebGLVertexArrayObjectOES;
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
  private __renderBucket(
    primitiveUids: PrimitiveUID[],
    primitives: Primitive[] | null,
    start: number,
    end: number,
    step: 1 | -1,
    glw: WebGLContextWrapper,
    renderPass: RenderPass,
    isVRMainPass: boolean,
    displayCount: number
  ): boolean {
    const useMultiDraw =
      !isVRMainPass &&
      displayCount === 1 &&
      this.__engine.config.isMultiDrawEnabled &&
      glw.webgl2ExtMD != null &&
      this.__engine.webglResourceRepository.isInstanceSidTextureCapable;

    let renderedSomething = false;
    if (!useMultiDraw) {
      for (let i = start; step > 0 ? i <= end : i >= end; i += step) {
        renderedSomething =
          this.__renderInner(
            primitiveUids[i],
            glw,
            renderPass,
            isVRMainPass,
            displayCount,
            undefined,
            primitives?.[i]
          ) || renderedSomething;
      }
      return renderedSomething;
    }

    const getRunKey = (index: number): number | null => {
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

    const plan = planMultiDrawRunsInto(start, end, step, getRunKey, this.__runPlan);
    for (let r = 0; r < plan.count; r++) {
      const runStart = plan.starts[r];
      const runCount = plan.counts[r];
      if (plan.keys[r] === -1 || runCount < 2) {
        for (let k = 0; k < runCount; k++) {
          const index = runStart + k * step;
          renderedSomething =
            this.__renderInner(
              primitiveUids[index],
              glw,
              renderPass,
              isVRMainPass,
              displayCount,
              undefined,
              primitives?.[index]
            ) || renderedSomething;
        }
      } else {
        renderedSomething =
          this.__renderMultiDrawBatch(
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
  private __renderMultiDrawBatch(
    primitiveUids: PrimitiveUID[],
    primitives: Primitive[] | null,
    firstIndex: number,
    runCount: number,
    step: 1 | -1,
    glw: WebGLContextWrapper,
    renderPass: RenderPass,
    displayCount: number
  ): boolean {
    const firstPrimitive =
      primitives != null ? primitives[firstIndex] : Primitive.getPrimitive(primitiveUids[firstIndex]);
    if (firstPrimitive == null || firstPrimitive._multiDrawGroup == null) {
      return false;
    }
    const firstMesh = firstPrimitive.mesh as Mesh;

    const deferred: DeferredMultiDraw = {
      primitive: firstPrimitive,
      mesh: firstMesh,
      indexed: firstPrimitive.hasIndices(),
      mode: firstPrimitive.primitiveMode.index,
      indexBitSize: firstPrimitive.getRenderIndexBitSize(),
      count: 0,
      offset: 0,
      instanceCount: 0,
    };

    const renderedFirst = this.__renderInner(
      primitiveUids[firstIndex],
      glw,
      renderPass,
      false,
      displayCount,
      deferred,
      firstPrimitive
    );
    if (!renderedFirst) {
      // The first primitive was skipped (hidden or no visible instance). Draw the rest individually.
      let rendered = false;
      for (let k = 1; k < runCount; k++) {
        const index = firstIndex + k * step;
        rendered =
          this.__renderInner(
            primitiveUids[index],
            glw,
            renderPass,
            false,
            displayCount,
            undefined,
            primitives?.[index]
          ) || rendered;
      }
      return rendered;
    }

    const group = firstPrimitive._multiDrawGroup;
    const counts = group.counts!;
    const offsets = group.offsets!;
    const instanceCounts = group.instanceCounts!;
    const firsts = group.firsts!;
    const vertexCounts = group.vertexCounts!;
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
    const culledEntityStamp = cullingState?.culledEntityStamp;
    const cullTick = cullingState?.cullTick ?? 0;

    for (let k = 1; k < runCount; k++) {
      const index = firstIndex + k * step;
      const primitive = primitives != null ? primitives[index] : Primitive.getPrimitive(primitiveUids[index]);
      if (primitive == null || primitive._multiDrawGroup !== group) {
        continue;
      }
      const material = renderPass.getAppropriateMaterial(primitive);
      // A cross-material batch contains materials whose shader program has not been
      // registered yet (the first primitive's __renderInner only registers its own
      // material). Register the shared program before the draw; otherwise
      // isSkipDrawing() would skip every other material.
      if (material.getShaderProgramUid(primitive) === -1) {
        setupShaderProgram(material, primitive, this);
      }
      if (isSkipDrawing(material, primitive)) {
        continue;
      }
      const mesh = primitive.mesh as Mesh;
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
  private __renderInner(
    primitiveUid: PrimitiveUID,
    glw: WebGLContextWrapper,
    renderPass: RenderPass,
    isVRMainPass: boolean,
    displayCount: number,
    deferredDraw?: DeferredMultiDraw,
    primitiveArg?: Primitive
  ) {
    const gl = glw.getRawContextAsWebGL2();
    const primitive = primitiveArg ?? Primitive.getPrimitive(primitiveUid);
    if (primitive == null) {
      return false;
    }
    const mesh = primitive.mesh as Mesh;
    const entity = mesh.meshEntitiesInner[0]; // get base mesh for instancing draw
    // setup shader program
    const material: Material = renderPass.getAppropriateMaterial(primitive);
    setupShaderProgram(material, primitive, this);

    const meshRendererComponent = entity.getMeshRenderer()!;

    // Per-instance culling: draw only the instances that were not culled in this render pass.
    // Without this, every instance sharing the mesh is skinned and rasterized even when it is
    // outside the view frustum, which dominates the GPU time of crowd scenes.
    const instanceCullingState = MeshRendererComponent._getInstanceCullingState(renderPass);
    const instanceCount = mesh._packVisibleInstancesToVariationVBO(
      instanceCullingState?.culledEntityStamp,
      instanceCullingState?.cullTick ?? 0
    );
    if (instanceCount === 0) {
      return false;
    }

    const primitiveIndex = mesh.getPrimitiveIndexInMesh(primitive);
    this.attachVertexDataInner(mesh, primitive, primitiveIndex, glw, mesh._variationVBOUid);
    if (this.__useMaterialSidAttribute(glw)) {
      this.__bindMultiDrawVertexDataForMaterial(primitive, material, glw);
    }

    let firstTimeForShaderProgram = false;
    let firstTimeForMaterial = false;
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    if (shaderProgramUid !== this.__lastShader || (gl as any).__changedProgram) {
      if (isSkipDrawing(material, primitive)) {
        this.dettachVertexData(glw);
        return false;
      }

      const shaderProgram = this.__engine.webglResourceRepository.getWebGLResource(shaderProgramUid)! as WebGLProgram;
      gl.useProgram(shaderProgram);
      (gl as any).__changedProgram = false;
      // Bind DataTexture
      this.bindDataTexture(gl, shaderProgram);

      // gl.uniform1i((shaderProgram as any).isMainVr, isVRMainPass ? 1 : 0); // VR MultiView is not supported yet

      this.__shaderProgram = shaderProgram;
      firstTimeForShaderProgram = true;
      firstTimeForMaterial = true;
    }
    if (this.__lastMaterial?.deref() !== material) {
      firstTimeForMaterial = true;
      this.__lastMaterial = new WeakRef(material);
    }
    if (this.__lastMaterialStateVersion !== material.stateVersion) {
      firstTimeForMaterial = true;
      this.__lastMaterialStateVersion = material.stateVersion;
    }

    if (this.__useMaterialSidAttribute(glw) && this.__shaderProgram != null) {
      this.__setInstanceRemapIdentity(gl, this.__shaderProgram);
      this.__setInstanceSidDataTextureIndices(gl, this.__shaderProgram);
    }

    const renderingArg: RenderingArgWebGL = {
      glw: glw,
      entity: entity,
      worldMatrix: entity.getSceneGraph()!.matrixInner,
      normalMatrix: entity.getSceneGraph()!.normalMatrixInner,
      isBillboard: entity.getSceneGraph().isBillboard,
      isVisible: entity.getSceneGraph().isVisible,
      lightComponents: this.__lightComponents!,
      renderPass: renderPass,
      primitive: primitive,
      diffuseCube: meshRendererComponent.diffuseCubeMap,
      specularCube: meshRendererComponent.specularCubeMap!,
      sheenCube: meshRendererComponent.sheenCubeMap,
      isVr: isVRMainPass,
      displayIdx: -1,
    };

    if (firstTimeForShaderProgram) {
      material._setParametersToGpuWebGLPerShaderProgram({
        engine: this.__engine,
        material,
        shaderProgram: this.__shaderProgram!,
        firstTime: firstTimeForShaderProgram,
        args: renderingArg,
      });
    }

    if (firstTimeForMaterial) {
      this.__setCurrentComponentSIDsForEachPrimitive(gl, material, this.__shaderProgram!);

      WebGLStrategyCommonMethod.setWebGLParameters(this.__engine, material, gl);

      material._setParametersToGpuWebGL({
        engine: this.__engine,
        material: material,
        shaderProgram: this.__shaderProgram!,
        firstTime: firstTimeForMaterial,
        args: renderingArg,
      });
    }
    material._setParametersToGpuWebGLPerPrimitive({
      material: material,
      shaderProgram: this.__shaderProgram!,
      firstTime: firstTimeForMaterial,
      args: renderingArg,
    });

    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      if (isVRMainPass) {
        WebGLStrategyCommonMethod.setVRViewport(this.__engine, renderPass, displayIdx);
      }
      this.__setCurrentComponentSIDsForEachDisplayIdx(renderPass, displayIdx as 0 | 1, isVRMainPass);

      this.__uploadCurrentComponentSIDs(gl, this.__shaderProgram!);
      this.__uploadLightClusterView(gl, this.__shaderProgram!);

      if ((this.__shaderProgram as any).vrState != null && isVRMainPass && displayCount > 1) {
        const vrState = this.__engine.globalDataRepository.getValue('vrState', 0) as Vector2;
        vrState._v[0] = isVRMainPass ? 1 : 0;
        vrState._v[1] = displayIdx;
        (this.__shaderProgram as any)._gl.uniform2iv((this.__shaderProgram as any).vrState, vrState._v);
      }

      const useInstanceSidTexture =
        this.__engine.config.isMultiDrawEnabled &&
        glw.webgl2ExtMD != null &&
        this.__engine.webglResourceRepository.instanceSidTable.isSupported;
      if (useInstanceSidTexture && primitive._multiDrawGroup == null) {
        // A grouped primitive draws with the multi-draw group VAO, which enables the
        // per-vertex instanceBase attribute, so the generic value would be ignored.
        // Only the legacy VAO needs it (its instance attribute is disabled).
        // The shader adds gl_InstanceID and resolves the visible instance through the remap table.
        gl.vertexAttribI4ui(VertexAttribute.Instance.getAttributeSlot(), Math.max(0, mesh._instanceSidBase), 0, 0, 0);
      }

      const indicesAccessor = primitive.indicesAccessor;
      const indexed = indicesAccessor != null;
      const indexBitSize = primitive.getRenderIndexBitSize();
      const indexType = indexBitSize === 'uint32' ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      const multiDrawEntry = primitive._multiDrawEntry;
      const indexByteOffset = multiDrawEntry?.indexByteOffset ?? 0;
      const firstVertex = multiDrawEntry?.vertexOffset ?? 0;

      if (deferredDraw != null) {
        deferredDraw.primitive = primitive;
        deferredDraw.mesh = mesh;
        deferredDraw.indexed = indexed;
        deferredDraw.mode = primitive.primitiveMode.index;
        deferredDraw.indexBitSize = indexBitSize;
        deferredDraw.count = indexed ? indicesAccessor!.elementCount : primitive.getVertexCountAsVerticesBased();
        deferredDraw.offset = indexed ? indexByteOffset : firstVertex;
        deferredDraw.instanceCount = instanceCount;
      } else if (indexed) {
        gl.drawElementsInstanced(
          primitive.primitiveMode.index,
          indicesAccessor!.elementCount,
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

    this.__lastShader = shaderProgramUid;
    // The VAO is left bound on purpose: unbinding it after every draw issued three extra GL calls
    // per draw. The next draw binds its own VAO, and common_$render() detaches once at the end.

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
  private __uploadLightClusterView(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram) {
    const program = shaderProgram as any;
    const location = program.lightClusterView as WebGLUniformLocation | null | undefined;
    if (location == null) {
      return;
    }
    const cameraSid = this.__currentComponentSIDs!._v[WellKnownComponentTIDs.CameraComponentTID];
    const lightClusterSystem = this.__engine.lightClusterSystem;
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
  private __uploadCurrentComponentSIDs(
    gl: WebGLRenderingContext | WebGL2RenderingContext,
    shaderProgram: WebGLProgram
  ) {
    const values = this.__currentComponentSIDs!._v as Float32Array;
    let lastValues = this.__lastUploadedComponentSIDs;
    if (
      this.__lastComponentSIDsProgram === shaderProgram &&
      lastValues != null &&
      lastValues.length === values.length
    ) {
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
    gl.uniform1fv((shaderProgram as any).currentComponentSIDs, values);
    if (lastValues == null || lastValues.length !== values.length) {
      lastValues = new Float32Array(values.length);
      this.__lastUploadedComponentSIDs = lastValues;
    }
    lastValues.set(values);
    this.__lastComponentSIDsProgram = shaderProgram;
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
  private bindDataTexture(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram) {
    gl.uniform1i((shaderProgram as any).dataTexture, 0);
    this.__engine.webglResourceRepository.bindTexture2D(0, this.__dataTextureUid);
    const samplerUid = this.__engine.webglResourceRepository.createOrGetTextureSamplerRepeatNearest();
    this.__engine.webglResourceRepository.bindTextureSampler(0, samplerUid);
    this.bindInstanceSidTextures(gl, shaderProgram);
  }

  /**
   * Binds the engine-wide instance SID / remap textures used by multi-draw rendering.
   * The textures are declared in the common vertex shader include and are only used
   * when RN_USE_INSTANCE_SID_TEXTURE is defined.
   */
  private bindInstanceSidTextures(
    gl: WebGLRenderingContext | WebGL2RenderingContext,
    shaderProgram: WebGLProgram
  ): void {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null || glw.webgl2ExtMD == null || !this.__engine.config.isMultiDrawEnabled) {
      return;
    }
    const table = webglResourceRepository.instanceSidTable;
    if (!table.isSupported) {
      return;
    }

    const program = shaderProgram as any;
    if (program.__instanceSidTextureLocation === undefined) {
      program.__instanceSidDataTextureIndexLocation = gl.getUniformLocation(
        shaderProgram,
        'u_instanceSidDataTextureIndex'
      );
      program.__instanceRemapDataTextureIndexLocation = gl.getUniformLocation(
        shaderProgram,
        'u_instanceRemapDataTextureIndex'
      );
      program.__instanceRemapIdentityLocation = gl.getUniformLocation(shaderProgram, 'u_instanceRemapIdentity');
      // Keep the old property name defined so the one-time location lookup is not repeated.
      program.__instanceSidTextureLocation = null;
    }
    if (program.__instanceSidDataTextureIndexLocation != null) {
      gl.uniform1i(program.__instanceSidDataTextureIndexLocation, this.__instanceSidBaseVec4);
      program.__instanceSidDataTextureIndexValue = this.__instanceSidBaseVec4;
    }
    if (program.__instanceRemapDataTextureIndexLocation != null) {
      gl.uniform1i(program.__instanceRemapDataTextureIndexLocation, this.__instanceRemapBaseVec4);
      program.__instanceRemapDataTextureIndexValue = this.__instanceRemapBaseVec4;
    }
    if (program.__instanceRemapIdentityLocation != null) {
      gl.uniform1i(program.__instanceRemapIdentityLocation, this.__instanceRemapIdentity);
      program.__instanceRemapIdentityValue = this.__instanceRemapIdentity;
    }
  }

  /**
   * Keeps the data-texture base indices of the instance tables in sync with the
   * current texture layout. The indices change when the data texture is recreated
   * (e.g. the instance slot capacity grew) while the same program stays bound.
   */
  private __setInstanceSidDataTextureIndices(gl: WebGL2RenderingContext, shaderProgram: WebGLProgram): void {
    const program = shaderProgram as any;
    if (program.__instanceSidDataTextureIndexLocation == null) {
      return;
    }
    const sidBase = this.__instanceSidBaseVec4;
    if (program.__instanceSidDataTextureIndexValue !== sidBase) {
      gl.uniform1i(program.__instanceSidDataTextureIndexLocation, sidBase);
      program.__instanceSidDataTextureIndexValue = sidBase;
    }
    const remapBase = this.__instanceRemapBaseVec4;
    if (program.__instanceRemapDataTextureIndexValue !== remapBase) {
      gl.uniform1i(program.__instanceRemapDataTextureIndexLocation, remapBase);
      program.__instanceRemapDataTextureIndexValue = remapBase;
    }
  }

  /**
   * Keeps the remap-identity uniform in sync with the current render pass. The culling
   * state can change between passes while the same shader program stays bound, so this
   * is checked before every draw (a cheap property comparison when unchanged).
   */
  private __setInstanceRemapIdentity(gl: WebGL2RenderingContext, shaderProgram: WebGLProgram): void {
    const program = shaderProgram as any;
    if (program.__instanceRemapIdentityLocation == null) {
      return;
    }
    const identity = this.__instanceRemapIdentity;
    if (program.__instanceRemapIdentityValue === identity) {
      return;
    }
    gl.uniform1i(program.__instanceRemapIdentityLocation, identity);
    program.__instanceRemapIdentityValue = identity;
  }

  /**
   * Destroys all GPU resources held by this strategy.
   * Should be called when the engine is being destroyed.
   */
  destroy(): void {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    if (this.__dataTextureUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteTexture(this.__dataTextureUid);
      this.__dataTextureUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.__dataUBOUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.__dataUBOUid);
      this.__dataUBOUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.__morphOffsetsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.__morphOffsetsUniformBufferUid);
      this.__morphOffsetsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    if (this.__morphWeightsUniformBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.__morphWeightsUniformBufferUid);
      this.__morphWeightsUniformBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }

  // $render(): void {}
}
