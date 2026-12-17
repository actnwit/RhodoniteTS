import type { RenderBackendEnum } from '../../foundation/definitions/RenderBackend';
import type { CGAPIResourceHandle, Count, Index, IndexOf16Bytes } from '../../types/CommonTypes';
import { WellKnownComponentTIDs } from '../components/WellKnownComponentTIDs';
import { BufferUse } from '../definitions/BufferUse';
import { ComponentType } from '../definitions/ComponentType';
import { CompositionType } from '../definitions/CompositionType';
import type { getShaderPropertyFuncOfGlobalDataRepository, ShaderSemanticsName } from '../definitions/ShaderSemantics';
import { calcAlignedByteLength, type ShaderSemanticsInfo } from '../definitions/ShaderSemanticsInfo';
import { ShaderType } from '../definitions/ShaderType';
import { MathClassUtil } from '../math/MathClassUtil';
import { Scalar } from '../math/Scalar';
import { Vector2 } from '../math/Vector2';
import { Vector3 } from '../math/Vector3';
import { Vector4 } from '../math/Vector4';
import { VectorN } from '../math/VectorN';
import type { Accessor } from '../memory/Accessor';
import type { BufferView } from '../memory/BufferView';
import { getLightClusterGlobalPropertyLength } from '../renderer/lightCluster/LightClusterLayout';
import type { Engine } from '../system/Engine';

/**
 * The index of the `currentComponentSIDs` element (WebGL2) that holds the SID of the environment of the current
 * render pass (see {@link Environment}). Index 0 holds the material SID and the indices 1 to
 * `maxWellKnownTidNumber` the component SIDs by component TID, so the environment comes after them.
 * The GLSL shaders read it as `u_currentComponentSIDs[WellKnownComponentTIDs.maxWellKnownTidNumber+1]`.
 */
export const CURRENT_ENVIRONMENT_SID_INDEX = WellKnownComponentTIDs.maxWellKnownTidNumber + 1;

/** The image-based lighting values of an environment, one value per slot of the environment table. */
export const ENVIRONMENT_SEMANTICS = {
  /** (mip level count of the specular cube map, diffuse contribution, specular contribution, rotation) */
  iblParameter: 'iblParameter',
  /** (HdriFormat index of the diffuse cube map, HdriFormat index of the specular cube map) */
  hdriFormat: 'hdriFormat',
  /** Lowest specular mip levels that are not sampled (CubeTexture.iblMipLevelSkip) */
  iblMipLevelSkip: 'iblMipLevelSkip',
} as const;

type GlobalPropertyStruct = {
  shaderSemanticsInfo: ShaderSemanticsInfo;
  values: any[];
  maxCount: Count;
  accessor: Accessor;
};

/**
 * The repository class that manages global data used throughout the rendering pipeline.
 * This singleton class handles global properties such as camera matrices, lighting data,
 * bone transformations for skeletal animation, and other shared rendering state.
 */
export class GlobalDataRepository {
  private __engine: Engine;
  private static __instance: GlobalDataRepository;
  private __fields: Map<ShaderSemanticsName, GlobalPropertyStruct> = new Map();

  private constructor(engine: Engine) {
    this.__engine = engine;
  }

  /**
   * Initializes the GlobalDataRepository with all required global properties.
   * Sets up data structures for camera matrices, lighting, skeletal animation,
   * and other rendering parameters based on the specified render backend.
   *
   * @param approach - The processing approach that determines
   *                   how data is organized and accessed in shaders
   */
  initialize(_backend: RenderBackendEnum) {
    // CurrentComponentSIDs: [material SID, component SIDs by TID (1 to maxWellKnownTidNumber), environment SID]
    const currentComponentSIDsLength = CURRENT_ENVIRONMENT_SID_INDEX + 1;
    const currentComponentSIDsInfo = {
      semantic: 'currentComponentSIDs',
      compositionType: CompositionType.ScalarArray,
      componentType: ComponentType.Float,
      arrayLength: currentComponentSIDsLength,
      stage: ShaderType.VertexAndPixelShader,
      min: -Number.MAX_VALUE,
      max: Number.MAX_VALUE,
      isInternalSetting: true,
      needUniformInDataTextureMode: true,
      initialValue: new VectorN(new Float32Array(currentComponentSIDsLength)),
    };
    this.__registerProperty(currentComponentSIDsInfo, 1);
    this.takeOne('currentComponentSIDs');

    // The environment table (see Environment and EnvironmentRepository): the image-based lighting values of each
    // environment, read by the shaders with the environment SID of the render pass. They used to be material
    // parameters written for every draw from the mesh renderer component, so materials shared by entities with
    // different IBL settings rendered all of them with the values of one entity.
    this.__registerEnvironmentProperties(Math.max(1, this.__engine.config.maxEnvironmentNumber));

    // Skinning
    // Note: bone data and its per-skeleton info (bone data type, dequantization factors)
    // are stored in SkeletalComponent's GPU instance data ('boneData' / 'boneDataInfo').
    const skeletalComponentSIDInfo = {
      semantic: 'skinningMode',
      compositionType: CompositionType.Scalar,
      componentType: ComponentType.Int,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: 1,
      isInternalSetting: true,
      initialValue: Scalar.fromCopyNumber(-1),
    };
    this.__registerProperty(skeletalComponentSIDInfo, 1);
    this.takeOne('skinningMode');

    // Lighting
    const lightNumberInfo = {
      semantic: 'lightNumber',
      compositionType: CompositionType.Scalar,
      componentType: ComponentType.Int,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      isInternalSetting: true,
      initialValue: Scalar.fromCopyNumber(0),
    };
    this.__registerProperty(lightNumberInfo, 1);
    this.takeOne('lightNumber');

    // Clustered Forward light list (see LightClusterLayout): a vec4 array the shaders read through
    // get_clusteredLightData(). LightClusterSystem writes the all-light list into it every frame; the view regions
    // (the per-camera cluster tables) are not part of this property, they live in the GPU instance data.
    const clusteredLightDataLength = getLightClusterGlobalPropertyLength(this.__engine.config.maxLightListLength);
    const clusteredLightDataInfo = {
      semantic: 'clusteredLightData',
      compositionType: CompositionType.Vec4Array,
      componentType: ComponentType.Float,
      arrayLength: clusteredLightDataLength,
      stage: ShaderType.VertexAndPixelShader,
      min: -Number.MAX_VALUE,
      max: Number.MAX_VALUE,
      isInternalSetting: true,
      initialValue: new VectorN(new Float32Array(clusteredLightDataLength * 4)),
    };
    this.__registerProperty(clusteredLightDataInfo, 1);
    this.takeOne('clusteredLightData');

    // The sum of (color * intensity) of the enabled ambient lights. Ambient lights are not in the light lists: the
    // shaders add this uniform diffuse term once, outside the light loop. LightClusterSystem writes it every frame
    // the lights change; it stays zero until the first light exists.
    const ambientLightIntensityInfo = {
      semantic: 'ambientLightIntensity',
      compositionType: CompositionType.Vec3,
      componentType: ComponentType.Float,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_VALUE,
      isInternalSetting: true,
      initialValue: Vector3.fromCopy3(0, 0, 0),
    };
    this.__registerProperty(ambientLightIntensityInfo, 1);
    this.takeOne('ambientLightIntensity');

    // BackBufferTextureSize
    const backBufferTextureSize = {
      semantic: 'backBufferTextureSize',
      compositionType: CompositionType.Vec2,
      componentType: ComponentType.Float,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      isInternalSetting: true,
      needUniformInDataTextureMode: true,
      initialValue: Vector2.fromCopy2(0, 0),
    };
    this.__registerProperty(backBufferTextureSize, 1);
    this.takeOne('backBufferTextureSize');

    // VrState
    const vrState = {
      semantic: 'vrState',
      compositionType: CompositionType.Vec2,
      componentType: ComponentType.Int,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      isInternalSetting: true,
      needUniformInDataTextureMode: true,
      initialValue: Vector2.fromCopy2(0, 0),
      // x: 0: not vr, 1: vr
      // y: 0: left eye, 1: right eye
    };
    this.__registerProperty(vrState, 1);
    this.takeOne('vrState');

    // Time
    const timeInfo = {
      semantic: 'time',
      compositionType: CompositionType.Scalar,
      componentType: ComponentType.Float,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      isInternalSetting: true,
      initialValue: Scalar.fromCopyNumber(0),
    };
    this.__registerProperty(timeInfo, 1);
    this.takeOne('time');
  }

  /**
   * Returns the singleton instance of GlobalDataRepository.
   * Creates a new instance if it doesn't exist yet.
   *
   * @returns The singleton instance of GlobalDataRepository
   */
  static init(engine: Engine) {
    return new GlobalDataRepository(engine);
  }

  private __registerEnvironmentProperties(environmentCount: Count) {
    // Both stages: the node-based shaders include the IBL functions in the vertex shaders as well.
    const infos: ShaderSemanticsInfo[] = [
      {
        semantic: ENVIRONMENT_SEMANTICS.iblParameter,
        compositionType: CompositionType.Vec4,
        componentType: ComponentType.Float,
        stage: ShaderType.VertexAndPixelShader,
        min: 0,
        max: Number.MAX_VALUE,
        isInternalSetting: true,
        // The empty environment: no mip levels and no contribution, so the shaders skip the IBL
        initialValue: Vector4.fromCopy4(1, 0, 0, 0),
      },
      {
        semantic: ENVIRONMENT_SEMANTICS.hdriFormat,
        compositionType: CompositionType.Vec2,
        componentType: ComponentType.Int,
        stage: ShaderType.VertexAndPixelShader,
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        isInternalSetting: true,
        initialValue: Vector2.fromCopy2(0, 0),
      },
      {
        semantic: ENVIRONMENT_SEMANTICS.iblMipLevelSkip,
        compositionType: CompositionType.Scalar,
        componentType: ComponentType.Float,
        stage: ShaderType.VertexAndPixelShader,
        min: 0,
        max: Number.MAX_VALUE,
        isInternalSetting: true,
        initialValue: Scalar.fromCopyNumber(0),
      },
    ];
    for (const info of infos) {
      this.__registerProperty(info, environmentCount);
      for (let i = 0; i < environmentCount; i++) {
        this.takeOne(info.semantic);
      }
    }
  }

  /**
   * Registers a new global property with its semantic information and maximum count.
   * Creates the necessary buffer memory allocation and accessor for the property.
   *
   * @param semanticInfo - The shader semantic information defining the property structure
   * @param maxCount - The maximum number of instances this property can have
   * @private
   */
  private __registerProperty(semanticInfo: ShaderSemanticsInfo, maxCount: Count): void {
    const alignedByteLength = calcAlignedByteLength(semanticInfo);
    const byteLengthToNeed = alignedByteLength * maxCount;

    // The first configured layer with room wins; a full layer does not stop the search. The search ends at the last
    // configured layer: there is no layer past it, so a property that fits none of them is an error (for example a
    // large Config.maxEnvironmentNumber) instead of a retry that never ends.
    const memoryManager = this.__engine.memoryManager;
    const layerCount = memoryManager.getConfiguredLayerCount(BufferUse.GPUInstanceData) ?? 0;
    let bufferView: BufferView | undefined;
    for (let layer = 0; layer < layerCount && bufferView === undefined; layer++) {
      const bufferViewResult = memoryManager
        .createOrGetBuffer(BufferUse.GPUInstanceData, layer)
        .takeBufferView({ byteLengthToNeed, byteStride: 0 });
      if (bufferViewResult.isOk()) {
        bufferView = bufferViewResult.get();
      }
    }
    if (bufferView === undefined) {
      throw new Error(
        `GlobalDataRepository: the global property '${semanticInfo.semantic}' (${maxCount} x ${alignedByteLength} bytes) ` +
          `fits in no GPU instance data buffer layer. Reduce its count (e.g. Config.maxEnvironmentNumber) or ` +
          'enlarge the layers (Config.bufferSizeDivisionRatiosForGPUInstanceDataUsage).'
      );
    }

    let maxArrayLength = semanticInfo.arrayLength;
    if (CompositionType.isArray(semanticInfo.compositionType) && maxArrayLength == null) {
      maxArrayLength = 100;
    }

    const accessor = bufferView
      .takeAccessor({
        compositionType: semanticInfo.compositionType,
        componentType: ComponentType.Float,
        count: maxCount,
        byteStride: alignedByteLength,
        arrayLength: maxArrayLength,
      })
      .unwrapForce();

    const globalPropertyStruct: GlobalPropertyStruct = {
      shaderSemanticsInfo: semanticInfo,
      values: [],
      maxCount: maxCount,
      accessor: accessor,
    };

    this.__fields.set(semanticInfo.semantic, globalPropertyStruct);
  }

  /**
   * Allocates and returns a new instance of the specified global property.
   * Initializes the property with its default value and adds it to the internal tracking.
   *
   * @param shaderSemantic - The name of the shader semantic property to allocate
   * @returns The newly allocated property value object, or undefined if the property doesn't exist
   */
  public takeOne(shaderSemantic: ShaderSemanticsName): any {
    const globalPropertyStruct = this.__fields.get(shaderSemantic);
    if (globalPropertyStruct) {
      const semanticInfo = globalPropertyStruct.shaderSemanticsInfo;
      const typedArray = globalPropertyStruct.accessor.takeOne() as Float32Array;
      const countIndex = globalPropertyStruct.values.length;
      const valueObj = MathClassUtil.initWithFloat32Array(semanticInfo.initialValue, typedArray);
      globalPropertyStruct.values[countIndex] = valueObj;
      return valueObj;
    }
    return void 0;
  }

  /**
   * Sets the value of a specific instance of a global property.
   * Updates the underlying memory buffer with the new value.
   *
   * @param shaderSemantic - The name of the shader semantic property to update
   * @param countIndex - The index of the specific instance to update
   * @param value - The new value to set for this property instance
   */
  public setValue(shaderSemantic: ShaderSemanticsName, countIndex: Index, value: any): void {
    const globalPropertyStruct = this.__fields.get(shaderSemantic);
    if (globalPropertyStruct) {
      const valueObj = globalPropertyStruct.values[countIndex];
      MathClassUtil._setForce(valueObj, value);
    }
  }

  /**
   * Retrieves the value of a specific instance of a global property.
   *
   * @param shaderSemantic - The name of the shader semantic property to retrieve
   * @param countIndex - The index of the specific instance to retrieve
   * @returns The value object for the specified property instance, or undefined if not found
   */
  public getValue(shaderSemantic: ShaderSemanticsName, countIndex: Index): any {
    const globalPropertyStruct = this.__fields.get(shaderSemantic);
    if (globalPropertyStruct) {
      const valueObj = globalPropertyStruct.values[countIndex];
      return valueObj;
    }
    return void 0;
  }

  /**
   * Returns every registered global property with its current value and layout offset.
   * This is intended for debugging tools; it does not allocate or modify anything.
   */
  public getPropertyTable(): Array<{
    semantic: ShaderSemanticsName;
    info: ShaderSemanticsInfo;
    value: any;
    vec4Index: IndexOf16Bytes;
    maxCount: Count;
  }> {
    const table: Array<{
      semantic: ShaderSemanticsName;
      info: ShaderSemanticsInfo;
      value: any;
      vec4Index: IndexOf16Bytes;
      maxCount: Count;
    }> = [];
    this.__fields.forEach((globalPropertyStruct, semantic) => {
      table.push({
        semantic,
        info: globalPropertyStruct.shaderSemanticsInfo,
        value: globalPropertyStruct.values[0],
        vec4Index: this.getLocationOffsetOfProperty(semantic),
        maxCount: globalPropertyStruct.maxCount,
      });
    });
    return table;
  }

  /**
   * Sets up uniform locations for properties that need uniform access in data texture mode.
   * Only sets up uniforms for properties marked with needUniformInDataTextureMode flag.
   *
   * @param shaderProgramUid - The unique identifier of the shader program
   * @internal
   */
  _setUniformLocationsForWebGL2ModeOnly(shaderProgramUid: CGAPIResourceHandle) {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    const semanticsInfoArray: ShaderSemanticsInfo[] = [];
    this.__fields.forEach((globalPropertyStruct: GlobalPropertyStruct) => {
      const semanticInfo = globalPropertyStruct.shaderSemanticsInfo;
      if (semanticInfo.needUniformInDataTextureMode) {
        semanticsInfoArray.push(semanticInfo);
      }
    });

    webglResourceRepository.setupUniformLocations(this.__engine.config, shaderProgramUid, semanticsInfoArray);
  }

  // getLocationOffsetOfProperty(propertyIndex: Index, countIndex: Index) {
  //   const globalPropertyStruct = this.__fields.get(propertyIndex);
  //   if (globalPropertyStruct) {
  //     const value = globalPropertyStruct.values[countIndex];
  //     return (value._v as Float32Array).byteOffset / 4 / 4;
  //   }
  //   return void 0;
  // }

  /**
   * Gets the memory location offset of a global property in 16-byte aligned units.
   * This is used for data texture mode to determine where properties are stored in memory.
   *
   * @param propertyName - The name of the property to get the offset for
   * @returns The offset in 16-byte units, or -1 if the property is not found
   */
  getLocationOffsetOfProperty(propertyName: ShaderSemanticsName): IndexOf16Bytes {
    const globalPropertyStruct = this.__fields.get(propertyName);
    if (globalPropertyStruct) {
      const accessor = globalPropertyStruct.accessor;
      const byteOffsetOfExistingBuffers = this.__engine.memoryManager.getByteOffsetOfExistingBuffers(
        BufferUse.GPUInstanceData,
        accessor.bufferView.buffer.indexOfTheBufferUsage
      );

      const byteOffset = byteOffsetOfExistingBuffers + accessor.byteOffsetInBuffer;
      return byteOffset / 4 / 4;
    }
    return -1;
  }

  /**
   * Adds global property declarations to vertex and pixel shader code strings.
   * This method is used during shader compilation to inject the necessary uniform
   * declarations for all registered global properties.
   *
   * @param vertexPropertiesStr - The string to append vertex shader property declarations to
   * @param pixelPropertiesStr - The string to append pixel shader property declarations to
   * @param propertySetter - The function used to generate property declaration code
   * @param isWebGL2 - Whether the target is WebGL 2.0 (affects syntax generation)
   * @returns A tuple containing the updated vertex and pixel shader property strings
   * @internal
   */
  _addPropertiesStr(
    vertexPropertiesStr: string,
    pixelPropertiesStr: string,
    propertySetter: getShaderPropertyFuncOfGlobalDataRepository
  ) {
    this.__fields.forEach((globalPropertyStruct: GlobalPropertyStruct) => {
      const info = globalPropertyStruct.shaderSemanticsInfo;
      if (info!.stage === ShaderType.VertexShader || info!.stage === ShaderType.VertexAndPixelShader) {
        vertexPropertiesStr += propertySetter(this.__engine, info!);
      }
      if (info!.stage === ShaderType.PixelShader || info!.stage === ShaderType.VertexAndPixelShader) {
        pixelPropertiesStr += propertySetter(this.__engine, info!);
      }
    });

    return [vertexPropertiesStr, pixelPropertiesStr];
  }
}
