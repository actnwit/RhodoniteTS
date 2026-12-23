// src/foundation/core/GlobalDataRepository.ts
import { WellKnownComponentTIDs } from "../components/WellKnownComponentTIDs.js";
import { BufferUse } from "../definitions/BufferUse.js";
import { ComponentType } from "../definitions/ComponentType.js";
import { CompositionType } from "../definitions/CompositionType.js";
import { calcAlignedByteLength } from "../definitions/ShaderSemanticsInfo.js";
import { ShaderType } from "../definitions/ShaderType.js";
import { MathClassUtil } from "../math/MathClassUtil.js";
import { Scalar } from "../math/Scalar.js";
import { Vector2 } from "../math/Vector2.js";
import { Vector3 } from "../math/Vector3.js";
import { Vector4 } from "../math/Vector4.js";
import { VectorN } from "../math/VectorN.js";
import { getLightClusterGlobalPropertyLength } from "../renderer/lightCluster/LightClusterLayout.js";
var CURRENT_ENVIRONMENT_SID_INDEX = WellKnownComponentTIDs.maxWellKnownTidNumber + 1;
var ENVIRONMENT_SEMANTICS = {
  /** (mip level count of the specular cube map, diffuse contribution, specular contribution, rotation) */
  iblParameter: "iblParameter",
  /** (HdriFormat index of the diffuse cube map, HdriFormat index of the specular cube map) */
  hdriFormat: "hdriFormat",
  /** Lowest specular mip levels that are not sampled (CubeTexture.iblMipLevelSkip) */
  iblMipLevelSkip: "iblMipLevelSkip"
};
var GlobalDataRepository = class _GlobalDataRepository {
  constructor(engine) {
    this.$i = /* @__PURE__ */ new Map();
    this.c = engine;
  }
  /**
   * Initializes the GlobalDataRepository with all required global properties.
   * Sets up data structures for camera matrices, lighting, skeletal animation,
   * and other rendering parameters based on the specified render backend.
   *
   * @param approach - The processing approach that determines
   *                   how data is organized and accessed in shaders
   */
  initialize(_backend) {
    const currentComponentSIDsLength = CURRENT_ENVIRONMENT_SID_INDEX + 1;
    const currentComponentSIDsInfo = {
      semantic: "currentComponentSIDs",
      compositionType: CompositionType.ScalarArray,
      componentType: ComponentType.Float,
      arrayLength: currentComponentSIDsLength,
      stage: ShaderType.VertexAndPixelShader,
      min: -Number.MAX_VALUE,
      max: Number.MAX_VALUE,
      isInternalSetting: true,
      needUniformInDataTextureMode: true,
      initialValue: new VectorN(new Float32Array(currentComponentSIDsLength))
    };
    this._i(currentComponentSIDsInfo, 1);
    this.takeOne("currentComponentSIDs");
    this.aj(Math.max(1, this.c.config.maxEnvironmentNumber));
    const skeletalComponentSIDInfo = {
      semantic: "skinningMode",
      compositionType: CompositionType.Scalar,
      componentType: ComponentType.Int,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: 1,
      isInternalSetting: true,
      initialValue: Scalar.fromCopyNumber(-1)
    };
    this._i(skeletalComponentSIDInfo, 1);
    this.takeOne("skinningMode");
    const lightNumberInfo = {
      semantic: "lightNumber",
      compositionType: CompositionType.Scalar,
      componentType: ComponentType.Int,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      isInternalSetting: true,
      initialValue: Scalar.fromCopyNumber(0)
    };
    this._i(lightNumberInfo, 1);
    this.takeOne("lightNumber");
    const clusteredLightDataLength = getLightClusterGlobalPropertyLength(this.c.config.maxLightListLength);
    const clusteredLightDataInfo = {
      semantic: "clusteredLightData",
      compositionType: CompositionType.Vec4Array,
      componentType: ComponentType.Float,
      arrayLength: clusteredLightDataLength,
      stage: ShaderType.VertexAndPixelShader,
      min: -Number.MAX_VALUE,
      max: Number.MAX_VALUE,
      isInternalSetting: true,
      initialValue: new VectorN(new Float32Array(clusteredLightDataLength * 4))
    };
    this._i(clusteredLightDataInfo, 1);
    this.takeOne("clusteredLightData");
    const ambientLightIntensityInfo = {
      semantic: "ambientLightIntensity",
      compositionType: CompositionType.Vec3,
      componentType: ComponentType.Float,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_VALUE,
      isInternalSetting: true,
      initialValue: Vector3.fromCopy3(0, 0, 0)
    };
    this._i(ambientLightIntensityInfo, 1);
    this.takeOne("ambientLightIntensity");
    const backBufferTextureSize = {
      semantic: "backBufferTextureSize",
      compositionType: CompositionType.Vec2,
      componentType: ComponentType.Float,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      isInternalSetting: true,
      needUniformInDataTextureMode: true,
      initialValue: Vector2.fromCopy2(0, 0)
    };
    this._i(backBufferTextureSize, 1);
    this.takeOne("backBufferTextureSize");
    const vrState = {
      semantic: "vrState",
      compositionType: CompositionType.Vec2,
      componentType: ComponentType.Int,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      isInternalSetting: true,
      needUniformInDataTextureMode: true,
      initialValue: Vector2.fromCopy2(0, 0)
      // x: 0: not vr, 1: vr
      // y: 0: left eye, 1: right eye
    };
    this._i(vrState, 1);
    this.takeOne("vrState");
    const timeInfo = {
      semantic: "time",
      compositionType: CompositionType.Scalar,
      componentType: ComponentType.Float,
      stage: ShaderType.VertexAndPixelShader,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      isInternalSetting: true,
      initialValue: Scalar.fromCopyNumber(0)
    };
    this._i(timeInfo, 1);
    this.takeOne("time");
  }
  /**
   * Returns the singleton instance of GlobalDataRepository.
   * Creates a new instance if it doesn't exist yet.
   *
   * @returns The singleton instance of GlobalDataRepository
   */
  static init(engine) {
    return new _GlobalDataRepository(engine);
  }
  aj(environmentCount) {
    const infos = [
      {
        semantic: ENVIRONMENT_SEMANTICS.iblParameter,
        compositionType: CompositionType.Vec4,
        componentType: ComponentType.Float,
        stage: ShaderType.VertexAndPixelShader,
        min: 0,
        max: Number.MAX_VALUE,
        isInternalSetting: true,
        // The empty environment: no mip levels and no contribution, so the shaders skip the IBL
        initialValue: Vector4.fromCopy4(1, 0, 0, 0)
      },
      {
        semantic: ENVIRONMENT_SEMANTICS.hdriFormat,
        compositionType: CompositionType.Vec2,
        componentType: ComponentType.Int,
        stage: ShaderType.VertexAndPixelShader,
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        isInternalSetting: true,
        initialValue: Vector2.fromCopy2(0, 0)
      },
      {
        semantic: ENVIRONMENT_SEMANTICS.iblMipLevelSkip,
        compositionType: CompositionType.Scalar,
        componentType: ComponentType.Float,
        stage: ShaderType.VertexAndPixelShader,
        min: 0,
        max: Number.MAX_VALUE,
        isInternalSetting: true,
        initialValue: Scalar.fromCopyNumber(0)
      }
    ];
    for (const info of infos) {
      this._i(info, environmentCount);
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
  _i(semanticInfo, maxCount) {
    var _a;
    const alignedByteLength = calcAlignedByteLength(semanticInfo);
    const byteLengthToNeed = alignedByteLength * maxCount;
    const memoryManager = this.c.memoryManager;
    const layerCount = (_a = memoryManager.getConfiguredLayerCount(BufferUse.GPUInstanceData)) != null ? _a : 0;
    let bufferView;
    for (let layer = 0; layer < layerCount && bufferView === void 0; layer++) {
      const bufferViewResult = memoryManager.createOrGetBuffer(BufferUse.GPUInstanceData, layer).takeBufferView({ byteLengthToNeed, byteStride: 0 });
      if (bufferViewResult.isOk()) {
        bufferView = bufferViewResult.get();
      }
    }
    if (bufferView === void 0) {
      throw new Error(
        `GlobalDataRepository: the global property '${semanticInfo.semantic}' (${maxCount} x ${alignedByteLength} bytes) fits in no GPU instance data buffer layer. Reduce its count (e.g. Config.maxEnvironmentNumber) or enlarge the layers (Config.bufferSizeDivisionRatiosForGPUInstanceDataUsage).`
      );
    }
    let maxArrayLength = semanticInfo.arrayLength;
    if (CompositionType.isArray(semanticInfo.compositionType) && maxArrayLength == null) {
      maxArrayLength = 100;
    }
    const accessor = bufferView.takeAccessor({
      compositionType: semanticInfo.compositionType,
      componentType: ComponentType.Float,
      count: maxCount,
      byteStride: alignedByteLength,
      arrayLength: maxArrayLength
    }).unwrapForce();
    const globalPropertyStruct = {
      shaderSemanticsInfo: semanticInfo,
      values: [],
      maxCount,
      accessor
    };
    this.$i.set(semanticInfo.semantic, globalPropertyStruct);
  }
  /**
   * Allocates and returns a new instance of the specified global property.
   * Initializes the property with its default value and adds it to the internal tracking.
   *
   * @param shaderSemantic - The name of the shader semantic property to allocate
   * @returns The newly allocated property value object, or undefined if the property doesn't exist
   */
  takeOne(shaderSemantic) {
    const globalPropertyStruct = this.$i.get(shaderSemantic);
    if (globalPropertyStruct) {
      const semanticInfo = globalPropertyStruct.shaderSemanticsInfo;
      const typedArray = globalPropertyStruct.accessor.takeOne();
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
  setValue(shaderSemantic, countIndex, value) {
    const globalPropertyStruct = this.$i.get(shaderSemantic);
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
  getValue(shaderSemantic, countIndex) {
    const globalPropertyStruct = this.$i.get(shaderSemantic);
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
  getPropertyTable() {
    const table = [];
    this.$i.forEach((globalPropertyStruct, semantic) => {
      table.push({
        semantic,
        info: globalPropertyStruct.shaderSemanticsInfo,
        value: globalPropertyStruct.values[0],
        vec4Index: this.getLocationOffsetOfProperty(semantic),
        maxCount: globalPropertyStruct.maxCount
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
  _setUniformLocationsForWebGL2ModeOnly(shaderProgramUid) {
    const webglResourceRepository = this.c.webglResourceRepository;
    const semanticsInfoArray = [];
    this.$i.forEach((globalPropertyStruct) => {
      const semanticInfo = globalPropertyStruct.shaderSemanticsInfo;
      if (semanticInfo.needUniformInDataTextureMode) {
        semanticsInfoArray.push(semanticInfo);
      }
    });
    webglResourceRepository.setupUniformLocations(this.c.config, shaderProgramUid, semanticsInfoArray);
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
  getLocationOffsetOfProperty(propertyName) {
    const globalPropertyStruct = this.$i.get(propertyName);
    if (globalPropertyStruct) {
      const accessor = globalPropertyStruct.accessor;
      const byteOffsetOfExistingBuffers = this.c.memoryManager.getByteOffsetOfExistingBuffers(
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
  _addPropertiesStr(vertexPropertiesStr, pixelPropertiesStr, propertySetter) {
    this.$i.forEach((globalPropertyStruct) => {
      const info = globalPropertyStruct.shaderSemanticsInfo;
      if (info.stage === ShaderType.VertexShader || info.stage === ShaderType.VertexAndPixelShader) {
        vertexPropertiesStr += propertySetter(this.c, info);
      }
      if (info.stage === ShaderType.PixelShader || info.stage === ShaderType.VertexAndPixelShader) {
        pixelPropertiesStr += propertySetter(this.c, info);
      }
    });
    return [vertexPropertiesStr, pixelPropertiesStr];
  }
};
export {
  CURRENT_ENVIRONMENT_SID_INDEX,
  ENVIRONMENT_SEMANTICS,
  GlobalDataRepository
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29yZS9HbG9iYWxEYXRhUmVwb3NpdG9yeS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBSZW5kZXJCYWNrZW5kRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUsIENvdW50LCBJbmRleCwgSW5kZXhPZjE2Qnl0ZXMgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBXZWxsS25vd25Db21wb25lbnRUSURzIH0gZnJvbSAnLi4vY29tcG9uZW50cy9XZWxsS25vd25Db21wb25lbnRUSURzJztcbmltcG9ydCB7IEJ1ZmZlclVzZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHR5cGUgeyBnZXRTaGFkZXJQcm9wZXJ0eUZ1bmNPZkdsb2JhbERhdGFSZXBvc2l0b3J5LCBTaGFkZXJTZW1hbnRpY3NOYW1lIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzJztcbmltcG9ydCB7IGNhbGNBbGlnbmVkQnl0ZUxlbmd0aCwgdHlwZSBTaGFkZXJTZW1hbnRpY3NJbmZvIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzSW5mbyc7XG5pbXBvcnQgeyBTaGFkZXJUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBNYXRoQ2xhc3NVdGlsIH0gZnJvbSAnLi4vbWF0aC9NYXRoQ2xhc3NVdGlsJztcbmltcG9ydCB7IFNjYWxhciB9IGZyb20gJy4uL21hdGgvU2NhbGFyJztcbmltcG9ydCB7IFZlY3RvcjIgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjInO1xuaW1wb3J0IHsgVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvVmVjdG9yMyc7XG5pbXBvcnQgeyBWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9WZWN0b3I0JztcbmltcG9ydCB7IFZlY3Rvck4gfSBmcm9tICcuLi9tYXRoL1ZlY3Rvck4nO1xuaW1wb3J0IHR5cGUgeyBBY2Nlc3NvciB9IGZyb20gJy4uL21lbW9yeS9BY2Nlc3Nvcic7XG5pbXBvcnQgdHlwZSB7IEJ1ZmZlclZpZXcgfSBmcm9tICcuLi9tZW1vcnkvQnVmZmVyVmlldyc7XG5pbXBvcnQgeyBnZXRMaWdodENsdXN0ZXJHbG9iYWxQcm9wZXJ0eUxlbmd0aCB9IGZyb20gJy4uL3JlbmRlcmVyL2xpZ2h0Q2x1c3Rlci9MaWdodENsdXN0ZXJMYXlvdXQnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi9zeXN0ZW0vRW5naW5lJztcblxuLyoqXG4gKiBUaGUgaW5kZXggb2YgdGhlIGBjdXJyZW50Q29tcG9uZW50U0lEc2AgZWxlbWVudCAoV2ViR0wyKSB0aGF0IGhvbGRzIHRoZSBTSUQgb2YgdGhlIGVudmlyb25tZW50IG9mIHRoZSBjdXJyZW50XG4gKiByZW5kZXIgcGFzcyAoc2VlIHtAbGluayBFbnZpcm9ubWVudH0pLiBJbmRleCAwIGhvbGRzIHRoZSBtYXRlcmlhbCBTSUQgYW5kIHRoZSBpbmRpY2VzIDEgdG9cbiAqIGBtYXhXZWxsS25vd25UaWROdW1iZXJgIHRoZSBjb21wb25lbnQgU0lEcyBieSBjb21wb25lbnQgVElELCBzbyB0aGUgZW52aXJvbm1lbnQgY29tZXMgYWZ0ZXIgdGhlbS5cbiAqIFRoZSBHTFNMIHNoYWRlcnMgcmVhZCBpdCBhcyBgdV9jdXJyZW50Q29tcG9uZW50U0lEc1tXZWxsS25vd25Db21wb25lbnRUSURzLm1heFdlbGxLbm93blRpZE51bWJlcisxXWAuXG4gKi9cbmV4cG9ydCBjb25zdCBDVVJSRU5UX0VOVklST05NRU5UX1NJRF9JTkRFWCA9IFdlbGxLbm93bkNvbXBvbmVudFRJRHMubWF4V2VsbEtub3duVGlkTnVtYmVyICsgMTtcblxuLyoqIFRoZSBpbWFnZS1iYXNlZCBsaWdodGluZyB2YWx1ZXMgb2YgYW4gZW52aXJvbm1lbnQsIG9uZSB2YWx1ZSBwZXIgc2xvdCBvZiB0aGUgZW52aXJvbm1lbnQgdGFibGUuICovXG5leHBvcnQgY29uc3QgRU5WSVJPTk1FTlRfU0VNQU5USUNTID0ge1xuICAvKiogKG1pcCBsZXZlbCBjb3VudCBvZiB0aGUgc3BlY3VsYXIgY3ViZSBtYXAsIGRpZmZ1c2UgY29udHJpYnV0aW9uLCBzcGVjdWxhciBjb250cmlidXRpb24sIHJvdGF0aW9uKSAqL1xuICBpYmxQYXJhbWV0ZXI6ICdpYmxQYXJhbWV0ZXInLFxuICAvKiogKEhkcmlGb3JtYXQgaW5kZXggb2YgdGhlIGRpZmZ1c2UgY3ViZSBtYXAsIEhkcmlGb3JtYXQgaW5kZXggb2YgdGhlIHNwZWN1bGFyIGN1YmUgbWFwKSAqL1xuICBoZHJpRm9ybWF0OiAnaGRyaUZvcm1hdCcsXG4gIC8qKiBMb3dlc3Qgc3BlY3VsYXIgbWlwIGxldmVscyB0aGF0IGFyZSBub3Qgc2FtcGxlZCAoQ3ViZVRleHR1cmUuaWJsTWlwTGV2ZWxTa2lwKSAqL1xuICBpYmxNaXBMZXZlbFNraXA6ICdpYmxNaXBMZXZlbFNraXAnLFxufSBhcyBjb25zdDtcblxudHlwZSBHbG9iYWxQcm9wZXJ0eVN0cnVjdCA9IHtcbiAgc2hhZGVyU2VtYW50aWNzSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbztcbiAgdmFsdWVzOiBhbnlbXTtcbiAgbWF4Q291bnQ6IENvdW50O1xuICBhY2Nlc3NvcjogQWNjZXNzb3I7XG59O1xuXG4vKipcbiAqIFRoZSByZXBvc2l0b3J5IGNsYXNzIHRoYXQgbWFuYWdlcyBnbG9iYWwgZGF0YSB1c2VkIHRocm91Z2hvdXQgdGhlIHJlbmRlcmluZyBwaXBlbGluZS5cbiAqIFRoaXMgc2luZ2xldG9uIGNsYXNzIGhhbmRsZXMgZ2xvYmFsIHByb3BlcnRpZXMgc3VjaCBhcyBjYW1lcmEgbWF0cmljZXMsIGxpZ2h0aW5nIGRhdGEsXG4gKiBib25lIHRyYW5zZm9ybWF0aW9ucyBmb3Igc2tlbGV0YWwgYW5pbWF0aW9uLCBhbmQgb3RoZXIgc2hhcmVkIHJlbmRlcmluZyBzdGF0ZS5cbiAqL1xuZXhwb3J0IGNsYXNzIEdsb2JhbERhdGFSZXBvc2l0b3J5IHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIHN0YXRpYyBfX2luc3RhbmNlOiBHbG9iYWxEYXRhUmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX2ZpZWxkczogTWFwPFNoYWRlclNlbWFudGljc05hbWUsIEdsb2JhbFByb3BlcnR5U3RydWN0PiA9IG5ldyBNYXAoKTtcblxuICBwcml2YXRlIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplcyB0aGUgR2xvYmFsRGF0YVJlcG9zaXRvcnkgd2l0aCBhbGwgcmVxdWlyZWQgZ2xvYmFsIHByb3BlcnRpZXMuXG4gICAqIFNldHMgdXAgZGF0YSBzdHJ1Y3R1cmVzIGZvciBjYW1lcmEgbWF0cmljZXMsIGxpZ2h0aW5nLCBza2VsZXRhbCBhbmltYXRpb24sXG4gICAqIGFuZCBvdGhlciByZW5kZXJpbmcgcGFyYW1ldGVycyBiYXNlZCBvbiB0aGUgc3BlY2lmaWVkIHJlbmRlciBiYWNrZW5kLlxuICAgKlxuICAgKiBAcGFyYW0gYXBwcm9hY2ggLSBUaGUgcHJvY2Vzc2luZyBhcHByb2FjaCB0aGF0IGRldGVybWluZXNcbiAgICogICAgICAgICAgICAgICAgICAgaG93IGRhdGEgaXMgb3JnYW5pemVkIGFuZCBhY2Nlc3NlZCBpbiBzaGFkZXJzXG4gICAqL1xuICBpbml0aWFsaXplKF9iYWNrZW5kOiBSZW5kZXJCYWNrZW5kRW51bSkge1xuICAgIC8vIEN1cnJlbnRDb21wb25lbnRTSURzOiBbbWF0ZXJpYWwgU0lELCBjb21wb25lbnQgU0lEcyBieSBUSUQgKDEgdG8gbWF4V2VsbEtub3duVGlkTnVtYmVyKSwgZW52aXJvbm1lbnQgU0lEXVxuICAgIGNvbnN0IGN1cnJlbnRDb21wb25lbnRTSURzTGVuZ3RoID0gQ1VSUkVOVF9FTlZJUk9OTUVOVF9TSURfSU5ERVggKyAxO1xuICAgIGNvbnN0IGN1cnJlbnRDb21wb25lbnRTSURzSW5mbyA9IHtcbiAgICAgIHNlbWFudGljOiAnY3VycmVudENvbXBvbmVudFNJRHMnLFxuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyQXJyYXksXG4gICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgYXJyYXlMZW5ndGg6IGN1cnJlbnRDb21wb25lbnRTSURzTGVuZ3RoLFxuICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICBtaW46IC1OdW1iZXIuTUFYX1ZBTFVFLFxuICAgICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgICAgaXNJbnRlcm5hbFNldHRpbmc6IHRydWUsXG4gICAgICBuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlOiB0cnVlLFxuICAgICAgaW5pdGlhbFZhbHVlOiBuZXcgVmVjdG9yTihuZXcgRmxvYXQzMkFycmF5KGN1cnJlbnRDb21wb25lbnRTSURzTGVuZ3RoKSksXG4gICAgfTtcbiAgICB0aGlzLl9fcmVnaXN0ZXJQcm9wZXJ0eShjdXJyZW50Q29tcG9uZW50U0lEc0luZm8sIDEpO1xuICAgIHRoaXMudGFrZU9uZSgnY3VycmVudENvbXBvbmVudFNJRHMnKTtcblxuICAgIC8vIFRoZSBlbnZpcm9ubWVudCB0YWJsZSAoc2VlIEVudmlyb25tZW50IGFuZCBFbnZpcm9ubWVudFJlcG9zaXRvcnkpOiB0aGUgaW1hZ2UtYmFzZWQgbGlnaHRpbmcgdmFsdWVzIG9mIGVhY2hcbiAgICAvLyBlbnZpcm9ubWVudCwgcmVhZCBieSB0aGUgc2hhZGVycyB3aXRoIHRoZSBlbnZpcm9ubWVudCBTSUQgb2YgdGhlIHJlbmRlciBwYXNzLiBUaGV5IHVzZWQgdG8gYmUgbWF0ZXJpYWxcbiAgICAvLyBwYXJhbWV0ZXJzIHdyaXR0ZW4gZm9yIGV2ZXJ5IGRyYXcgZnJvbSB0aGUgbWVzaCByZW5kZXJlciBjb21wb25lbnQsIHNvIG1hdGVyaWFscyBzaGFyZWQgYnkgZW50aXRpZXMgd2l0aFxuICAgIC8vIGRpZmZlcmVudCBJQkwgc2V0dGluZ3MgcmVuZGVyZWQgYWxsIG9mIHRoZW0gd2l0aCB0aGUgdmFsdWVzIG9mIG9uZSBlbnRpdHkuXG4gICAgdGhpcy5fX3JlZ2lzdGVyRW52aXJvbm1lbnRQcm9wZXJ0aWVzKE1hdGgubWF4KDEsIHRoaXMuX19lbmdpbmUuY29uZmlnLm1heEVudmlyb25tZW50TnVtYmVyKSk7XG5cbiAgICAvLyBTa2lubmluZ1xuICAgIC8vIE5vdGU6IGJvbmUgZGF0YSBhbmQgaXRzIHBlci1za2VsZXRvbiBpbmZvIChib25lIGRhdGEgdHlwZSwgZGVxdWFudGl6YXRpb24gZmFjdG9ycylcbiAgICAvLyBhcmUgc3RvcmVkIGluIFNrZWxldGFsQ29tcG9uZW50J3MgR1BVIGluc3RhbmNlIGRhdGEgKCdib25lRGF0YScgLyAnYm9uZURhdGFJbmZvJykuXG4gICAgY29uc3Qgc2tlbGV0YWxDb21wb25lbnRTSURJbmZvID0ge1xuICAgICAgc2VtYW50aWM6ICdza2lubmluZ01vZGUnLFxuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICAgIG1pbjogMCxcbiAgICAgIG1heDogMSxcbiAgICAgIGlzSW50ZXJuYWxTZXR0aW5nOiB0cnVlLFxuICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIoLTEpLFxuICAgIH07XG4gICAgdGhpcy5fX3JlZ2lzdGVyUHJvcGVydHkoc2tlbGV0YWxDb21wb25lbnRTSURJbmZvLCAxKTtcbiAgICB0aGlzLnRha2VPbmUoJ3NraW5uaW5nTW9kZScpO1xuXG4gICAgLy8gTGlnaHRpbmdcbiAgICBjb25zdCBsaWdodE51bWJlckluZm8gPSB7XG4gICAgICBzZW1hbnRpYzogJ2xpZ2h0TnVtYmVyJyxcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICBtaW46IDAsXG4gICAgICBtYXg6IE51bWJlci5NQVhfU0FGRV9JTlRFR0VSLFxuICAgICAgaXNJbnRlcm5hbFNldHRpbmc6IHRydWUsXG4gICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigwKSxcbiAgICB9O1xuICAgIHRoaXMuX19yZWdpc3RlclByb3BlcnR5KGxpZ2h0TnVtYmVySW5mbywgMSk7XG4gICAgdGhpcy50YWtlT25lKCdsaWdodE51bWJlcicpO1xuXG4gICAgLy8gQ2x1c3RlcmVkIEZvcndhcmQgbGlnaHQgbGlzdCAoc2VlIExpZ2h0Q2x1c3RlckxheW91dCk6IGEgdmVjNCBhcnJheSB0aGUgc2hhZGVycyByZWFkIHRocm91Z2hcbiAgICAvLyBnZXRfY2x1c3RlcmVkTGlnaHREYXRhKCkuIExpZ2h0Q2x1c3RlclN5c3RlbSB3cml0ZXMgdGhlIGFsbC1saWdodCBsaXN0IGludG8gaXQgZXZlcnkgZnJhbWU7IHRoZSB2aWV3IHJlZ2lvbnNcbiAgICAvLyAodGhlIHBlci1jYW1lcmEgY2x1c3RlciB0YWJsZXMpIGFyZSBub3QgcGFydCBvZiB0aGlzIHByb3BlcnR5LCB0aGV5IGxpdmUgaW4gdGhlIEdQVSBpbnN0YW5jZSBkYXRhLlxuICAgIGNvbnN0IGNsdXN0ZXJlZExpZ2h0RGF0YUxlbmd0aCA9IGdldExpZ2h0Q2x1c3Rlckdsb2JhbFByb3BlcnR5TGVuZ3RoKHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TGlzdExlbmd0aCk7XG4gICAgY29uc3QgY2x1c3RlcmVkTGlnaHREYXRhSW5mbyA9IHtcbiAgICAgIHNlbWFudGljOiAnY2x1c3RlcmVkTGlnaHREYXRhJyxcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzRBcnJheSxcbiAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICBhcnJheUxlbmd0aDogY2x1c3RlcmVkTGlnaHREYXRhTGVuZ3RoLFxuICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICBtaW46IC1OdW1iZXIuTUFYX1ZBTFVFLFxuICAgICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgICAgaXNJbnRlcm5hbFNldHRpbmc6IHRydWUsXG4gICAgICBpbml0aWFsVmFsdWU6IG5ldyBWZWN0b3JOKG5ldyBGbG9hdDMyQXJyYXkoY2x1c3RlcmVkTGlnaHREYXRhTGVuZ3RoICogNCkpLFxuICAgIH07XG4gICAgdGhpcy5fX3JlZ2lzdGVyUHJvcGVydHkoY2x1c3RlcmVkTGlnaHREYXRhSW5mbywgMSk7XG4gICAgdGhpcy50YWtlT25lKCdjbHVzdGVyZWRMaWdodERhdGEnKTtcblxuICAgIC8vIFRoZSBzdW0gb2YgKGNvbG9yICogaW50ZW5zaXR5KSBvZiB0aGUgZW5hYmxlZCBhbWJpZW50IGxpZ2h0cy4gQW1iaWVudCBsaWdodHMgYXJlIG5vdCBpbiB0aGUgbGlnaHQgbGlzdHM6IHRoZVxuICAgIC8vIHNoYWRlcnMgYWRkIHRoaXMgdW5pZm9ybSBkaWZmdXNlIHRlcm0gb25jZSwgb3V0c2lkZSB0aGUgbGlnaHQgbG9vcC4gTGlnaHRDbHVzdGVyU3lzdGVtIHdyaXRlcyBpdCBldmVyeSBmcmFtZVxuICAgIC8vIHRoZSBsaWdodHMgY2hhbmdlOyBpdCBzdGF5cyB6ZXJvIHVudGlsIHRoZSBmaXJzdCBsaWdodCBleGlzdHMuXG4gICAgY29uc3QgYW1iaWVudExpZ2h0SW50ZW5zaXR5SW5mbyA9IHtcbiAgICAgIHNlbWFudGljOiAnYW1iaWVudExpZ2h0SW50ZW5zaXR5JyxcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICBtaW46IDAsXG4gICAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgICBpc0ludGVybmFsU2V0dGluZzogdHJ1ZSxcbiAgICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMy5mcm9tQ29weTMoMCwgMCwgMCksXG4gICAgfTtcbiAgICB0aGlzLl9fcmVnaXN0ZXJQcm9wZXJ0eShhbWJpZW50TGlnaHRJbnRlbnNpdHlJbmZvLCAxKTtcbiAgICB0aGlzLnRha2VPbmUoJ2FtYmllbnRMaWdodEludGVuc2l0eScpO1xuXG4gICAgLy8gQmFja0J1ZmZlclRleHR1cmVTaXplXG4gICAgY29uc3QgYmFja0J1ZmZlclRleHR1cmVTaXplID0ge1xuICAgICAgc2VtYW50aWM6ICdiYWNrQnVmZmVyVGV4dHVyZVNpemUnLFxuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMixcbiAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICAgIG1pbjogMCxcbiAgICAgIG1heDogTnVtYmVyLk1BWF9TQUZFX0lOVEVHRVIsXG4gICAgICBpc0ludGVybmFsU2V0dGluZzogdHJ1ZSxcbiAgICAgIG5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGU6IHRydWUsXG4gICAgICBpbml0aWFsVmFsdWU6IFZlY3RvcjIuZnJvbUNvcHkyKDAsIDApLFxuICAgIH07XG4gICAgdGhpcy5fX3JlZ2lzdGVyUHJvcGVydHkoYmFja0J1ZmZlclRleHR1cmVTaXplLCAxKTtcbiAgICB0aGlzLnRha2VPbmUoJ2JhY2tCdWZmZXJUZXh0dXJlU2l6ZScpO1xuXG4gICAgLy8gVnJTdGF0ZVxuICAgIGNvbnN0IHZyU3RhdGUgPSB7XG4gICAgICBzZW1hbnRpYzogJ3ZyU3RhdGUnLFxuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMixcbiAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICBtaW46IDAsXG4gICAgICBtYXg6IE51bWJlci5NQVhfU0FGRV9JTlRFR0VSLFxuICAgICAgaXNJbnRlcm5hbFNldHRpbmc6IHRydWUsXG4gICAgICBuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlOiB0cnVlLFxuICAgICAgaW5pdGlhbFZhbHVlOiBWZWN0b3IyLmZyb21Db3B5MigwLCAwKSxcbiAgICAgIC8vIHg6IDA6IG5vdCB2ciwgMTogdnJcbiAgICAgIC8vIHk6IDA6IGxlZnQgZXllLCAxOiByaWdodCBleWVcbiAgICB9O1xuICAgIHRoaXMuX19yZWdpc3RlclByb3BlcnR5KHZyU3RhdGUsIDEpO1xuICAgIHRoaXMudGFrZU9uZSgndnJTdGF0ZScpO1xuXG4gICAgLy8gVGltZVxuICAgIGNvbnN0IHRpbWVJbmZvID0ge1xuICAgICAgc2VtYW50aWM6ICd0aW1lJyxcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICAgIG1pbjogMCxcbiAgICAgIG1heDogTnVtYmVyLk1BWF9TQUZFX0lOVEVHRVIsXG4gICAgICBpc0ludGVybmFsU2V0dGluZzogdHJ1ZSxcbiAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDApLFxuICAgIH07XG4gICAgdGhpcy5fX3JlZ2lzdGVyUHJvcGVydHkodGltZUluZm8sIDEpO1xuICAgIHRoaXMudGFrZU9uZSgndGltZScpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBHbG9iYWxEYXRhUmVwb3NpdG9yeS5cbiAgICogQ3JlYXRlcyBhIG5ldyBpbnN0YW5jZSBpZiBpdCBkb2Vzbid0IGV4aXN0IHlldC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBHbG9iYWxEYXRhUmVwb3NpdG9yeVxuICAgKi9cbiAgc3RhdGljIGluaXQoZW5naW5lOiBFbmdpbmUpIHtcbiAgICByZXR1cm4gbmV3IEdsb2JhbERhdGFSZXBvc2l0b3J5KGVuZ2luZSk7XG4gIH1cblxuICBwcml2YXRlIF9fcmVnaXN0ZXJFbnZpcm9ubWVudFByb3BlcnRpZXMoZW52aXJvbm1lbnRDb3VudDogQ291bnQpIHtcbiAgICAvLyBCb3RoIHN0YWdlczogdGhlIG5vZGUtYmFzZWQgc2hhZGVycyBpbmNsdWRlIHRoZSBJQkwgZnVuY3Rpb25zIGluIHRoZSB2ZXJ0ZXggc2hhZGVycyBhcyB3ZWxsLlxuICAgIGNvbnN0IGluZm9zOiBTaGFkZXJTZW1hbnRpY3NJbmZvW10gPSBbXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiBFTlZJUk9OTUVOVF9TRU1BTlRJQ1MuaWJsUGFyYW1ldGVyLFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWM0LFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgICAgIGlzSW50ZXJuYWxTZXR0aW5nOiB0cnVlLFxuICAgICAgICAvLyBUaGUgZW1wdHkgZW52aXJvbm1lbnQ6IG5vIG1pcCBsZXZlbHMgYW5kIG5vIGNvbnRyaWJ1dGlvbiwgc28gdGhlIHNoYWRlcnMgc2tpcCB0aGUgSUJMXG4gICAgICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yNC5mcm9tQ29weTQoMSwgMCwgMCwgMCksXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogRU5WSVJPTk1FTlRfU0VNQU5USUNTLmhkcmlGb3JtYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzIsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfU0FGRV9JTlRFR0VSLFxuICAgICAgICBpc0ludGVybmFsU2V0dGluZzogdHJ1ZSxcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBWZWN0b3IyLmZyb21Db3B5MigwLCAwKSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiBFTlZJUk9OTUVOVF9TRU1BTlRJQ1MuaWJsTWlwTGV2ZWxTa2lwLFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogTnVtYmVyLk1BWF9WQUxVRSxcbiAgICAgICAgaXNJbnRlcm5hbFNldHRpbmc6IHRydWUsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDApLFxuICAgICAgfSxcbiAgICBdO1xuICAgIGZvciAoY29uc3QgaW5mbyBvZiBpbmZvcykge1xuICAgICAgdGhpcy5fX3JlZ2lzdGVyUHJvcGVydHkoaW5mbywgZW52aXJvbm1lbnRDb3VudCk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGVudmlyb25tZW50Q291bnQ7IGkrKykge1xuICAgICAgICB0aGlzLnRha2VPbmUoaW5mby5zZW1hbnRpYyk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlZ2lzdGVycyBhIG5ldyBnbG9iYWwgcHJvcGVydHkgd2l0aCBpdHMgc2VtYW50aWMgaW5mb3JtYXRpb24gYW5kIG1heGltdW0gY291bnQuXG4gICAqIENyZWF0ZXMgdGhlIG5lY2Vzc2FyeSBidWZmZXIgbWVtb3J5IGFsbG9jYXRpb24gYW5kIGFjY2Vzc29yIGZvciB0aGUgcHJvcGVydHkuXG4gICAqXG4gICAqIEBwYXJhbSBzZW1hbnRpY0luZm8gLSBUaGUgc2hhZGVyIHNlbWFudGljIGluZm9ybWF0aW9uIGRlZmluaW5nIHRoZSBwcm9wZXJ0eSBzdHJ1Y3R1cmVcbiAgICogQHBhcmFtIG1heENvdW50IC0gVGhlIG1heGltdW0gbnVtYmVyIG9mIGluc3RhbmNlcyB0aGlzIHByb3BlcnR5IGNhbiBoYXZlXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fcmVnaXN0ZXJQcm9wZXJ0eShzZW1hbnRpY0luZm86IFNoYWRlclNlbWFudGljc0luZm8sIG1heENvdW50OiBDb3VudCk6IHZvaWQge1xuICAgIGNvbnN0IGFsaWduZWRCeXRlTGVuZ3RoID0gY2FsY0FsaWduZWRCeXRlTGVuZ3RoKHNlbWFudGljSW5mbyk7XG4gICAgY29uc3QgYnl0ZUxlbmd0aFRvTmVlZCA9IGFsaWduZWRCeXRlTGVuZ3RoICogbWF4Q291bnQ7XG5cbiAgICAvLyBUaGUgZmlyc3QgY29uZmlndXJlZCBsYXllciB3aXRoIHJvb20gd2luczsgYSBmdWxsIGxheWVyIGRvZXMgbm90IHN0b3AgdGhlIHNlYXJjaC4gVGhlIHNlYXJjaCBlbmRzIGF0IHRoZSBsYXN0XG4gICAgLy8gY29uZmlndXJlZCBsYXllcjogdGhlcmUgaXMgbm8gbGF5ZXIgcGFzdCBpdCwgc28gYSBwcm9wZXJ0eSB0aGF0IGZpdHMgbm9uZSBvZiB0aGVtIGlzIGFuIGVycm9yIChmb3IgZXhhbXBsZSBhXG4gICAgLy8gbGFyZ2UgQ29uZmlnLm1heEVudmlyb25tZW50TnVtYmVyKSBpbnN0ZWFkIG9mIGEgcmV0cnkgdGhhdCBuZXZlciBlbmRzLlxuICAgIGNvbnN0IG1lbW9yeU1hbmFnZXIgPSB0aGlzLl9fZW5naW5lLm1lbW9yeU1hbmFnZXI7XG4gICAgY29uc3QgbGF5ZXJDb3VudCA9IG1lbW9yeU1hbmFnZXIuZ2V0Q29uZmlndXJlZExheWVyQ291bnQoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSkgPz8gMDtcbiAgICBsZXQgYnVmZmVyVmlldzogQnVmZmVyVmlldyB8IHVuZGVmaW5lZDtcbiAgICBmb3IgKGxldCBsYXllciA9IDA7IGxheWVyIDwgbGF5ZXJDb3VudCAmJiBidWZmZXJWaWV3ID09PSB1bmRlZmluZWQ7IGxheWVyKyspIHtcbiAgICAgIGNvbnN0IGJ1ZmZlclZpZXdSZXN1bHQgPSBtZW1vcnlNYW5hZ2VyXG4gICAgICAgIC5jcmVhdGVPckdldEJ1ZmZlcihCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhLCBsYXllcilcbiAgICAgICAgLnRha2VCdWZmZXJWaWV3KHsgYnl0ZUxlbmd0aFRvTmVlZCwgYnl0ZVN0cmlkZTogMCB9KTtcbiAgICAgIGlmIChidWZmZXJWaWV3UmVzdWx0LmlzT2soKSkge1xuICAgICAgICBidWZmZXJWaWV3ID0gYnVmZmVyVmlld1Jlc3VsdC5nZXQoKTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKGJ1ZmZlclZpZXcgPT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFxuICAgICAgICBgR2xvYmFsRGF0YVJlcG9zaXRvcnk6IHRoZSBnbG9iYWwgcHJvcGVydHkgJyR7c2VtYW50aWNJbmZvLnNlbWFudGljfScgKCR7bWF4Q291bnR9IHggJHthbGlnbmVkQnl0ZUxlbmd0aH0gYnl0ZXMpIGAgK1xuICAgICAgICAgIGBmaXRzIGluIG5vIEdQVSBpbnN0YW5jZSBkYXRhIGJ1ZmZlciBsYXllci4gUmVkdWNlIGl0cyBjb3VudCAoZS5nLiBDb25maWcubWF4RW52aXJvbm1lbnROdW1iZXIpIG9yIGAgK1xuICAgICAgICAgICdlbmxhcmdlIHRoZSBsYXllcnMgKENvbmZpZy5idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVJbnN0YW5jZURhdGFVc2FnZSkuJ1xuICAgICAgKTtcbiAgICB9XG5cbiAgICBsZXQgbWF4QXJyYXlMZW5ndGggPSBzZW1hbnRpY0luZm8uYXJyYXlMZW5ndGg7XG4gICAgaWYgKENvbXBvc2l0aW9uVHlwZS5pc0FycmF5KHNlbWFudGljSW5mby5jb21wb3NpdGlvblR5cGUpICYmIG1heEFycmF5TGVuZ3RoID09IG51bGwpIHtcbiAgICAgIG1heEFycmF5TGVuZ3RoID0gMTAwO1xuICAgIH1cblxuICAgIGNvbnN0IGFjY2Vzc29yID0gYnVmZmVyVmlld1xuICAgICAgLnRha2VBY2Nlc3Nvcih7XG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogc2VtYW50aWNJbmZvLmNvbXBvc2l0aW9uVHlwZSxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY291bnQ6IG1heENvdW50LFxuICAgICAgICBieXRlU3RyaWRlOiBhbGlnbmVkQnl0ZUxlbmd0aCxcbiAgICAgICAgYXJyYXlMZW5ndGg6IG1heEFycmF5TGVuZ3RoLFxuICAgICAgfSlcbiAgICAgIC51bndyYXBGb3JjZSgpO1xuXG4gICAgY29uc3QgZ2xvYmFsUHJvcGVydHlTdHJ1Y3Q6IEdsb2JhbFByb3BlcnR5U3RydWN0ID0ge1xuICAgICAgc2hhZGVyU2VtYW50aWNzSW5mbzogc2VtYW50aWNJbmZvLFxuICAgICAgdmFsdWVzOiBbXSxcbiAgICAgIG1heENvdW50OiBtYXhDb3VudCxcbiAgICAgIGFjY2Vzc29yOiBhY2Nlc3NvcixcbiAgICB9O1xuXG4gICAgdGhpcy5fX2ZpZWxkcy5zZXQoc2VtYW50aWNJbmZvLnNlbWFudGljLCBnbG9iYWxQcm9wZXJ0eVN0cnVjdCk7XG4gIH1cblxuICAvKipcbiAgICogQWxsb2NhdGVzIGFuZCByZXR1cm5zIGEgbmV3IGluc3RhbmNlIG9mIHRoZSBzcGVjaWZpZWQgZ2xvYmFsIHByb3BlcnR5LlxuICAgKiBJbml0aWFsaXplcyB0aGUgcHJvcGVydHkgd2l0aCBpdHMgZGVmYXVsdCB2YWx1ZSBhbmQgYWRkcyBpdCB0byB0aGUgaW50ZXJuYWwgdHJhY2tpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBzaGFkZXJTZW1hbnRpYyAtIFRoZSBuYW1lIG9mIHRoZSBzaGFkZXIgc2VtYW50aWMgcHJvcGVydHkgdG8gYWxsb2NhdGVcbiAgICogQHJldHVybnMgVGhlIG5ld2x5IGFsbG9jYXRlZCBwcm9wZXJ0eSB2YWx1ZSBvYmplY3QsIG9yIHVuZGVmaW5lZCBpZiB0aGUgcHJvcGVydHkgZG9lc24ndCBleGlzdFxuICAgKi9cbiAgcHVibGljIHRha2VPbmUoc2hhZGVyU2VtYW50aWM6IFNoYWRlclNlbWFudGljc05hbWUpOiBhbnkge1xuICAgIGNvbnN0IGdsb2JhbFByb3BlcnR5U3RydWN0ID0gdGhpcy5fX2ZpZWxkcy5nZXQoc2hhZGVyU2VtYW50aWMpO1xuICAgIGlmIChnbG9iYWxQcm9wZXJ0eVN0cnVjdCkge1xuICAgICAgY29uc3Qgc2VtYW50aWNJbmZvID0gZ2xvYmFsUHJvcGVydHlTdHJ1Y3Quc2hhZGVyU2VtYW50aWNzSW5mbztcbiAgICAgIGNvbnN0IHR5cGVkQXJyYXkgPSBnbG9iYWxQcm9wZXJ0eVN0cnVjdC5hY2Nlc3Nvci50YWtlT25lKCkgYXMgRmxvYXQzMkFycmF5O1xuICAgICAgY29uc3QgY291bnRJbmRleCA9IGdsb2JhbFByb3BlcnR5U3RydWN0LnZhbHVlcy5sZW5ndGg7XG4gICAgICBjb25zdCB2YWx1ZU9iaiA9IE1hdGhDbGFzc1V0aWwuaW5pdFdpdGhGbG9hdDMyQXJyYXkoc2VtYW50aWNJbmZvLmluaXRpYWxWYWx1ZSwgdHlwZWRBcnJheSk7XG4gICAgICBnbG9iYWxQcm9wZXJ0eVN0cnVjdC52YWx1ZXNbY291bnRJbmRleF0gPSB2YWx1ZU9iajtcbiAgICAgIHJldHVybiB2YWx1ZU9iajtcbiAgICB9XG4gICAgcmV0dXJuIHZvaWQgMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2YWx1ZSBvZiBhIHNwZWNpZmljIGluc3RhbmNlIG9mIGEgZ2xvYmFsIHByb3BlcnR5LlxuICAgKiBVcGRhdGVzIHRoZSB1bmRlcmx5aW5nIG1lbW9yeSBidWZmZXIgd2l0aCB0aGUgbmV3IHZhbHVlLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyU2VtYW50aWMgLSBUaGUgbmFtZSBvZiB0aGUgc2hhZGVyIHNlbWFudGljIHByb3BlcnR5IHRvIHVwZGF0ZVxuICAgKiBAcGFyYW0gY291bnRJbmRleCAtIFRoZSBpbmRleCBvZiB0aGUgc3BlY2lmaWMgaW5zdGFuY2UgdG8gdXBkYXRlXG4gICAqIEBwYXJhbSB2YWx1ZSAtIFRoZSBuZXcgdmFsdWUgdG8gc2V0IGZvciB0aGlzIHByb3BlcnR5IGluc3RhbmNlXG4gICAqL1xuICBwdWJsaWMgc2V0VmFsdWUoc2hhZGVyU2VtYW50aWM6IFNoYWRlclNlbWFudGljc05hbWUsIGNvdW50SW5kZXg6IEluZGV4LCB2YWx1ZTogYW55KTogdm9pZCB7XG4gICAgY29uc3QgZ2xvYmFsUHJvcGVydHlTdHJ1Y3QgPSB0aGlzLl9fZmllbGRzLmdldChzaGFkZXJTZW1hbnRpYyk7XG4gICAgaWYgKGdsb2JhbFByb3BlcnR5U3RydWN0KSB7XG4gICAgICBjb25zdCB2YWx1ZU9iaiA9IGdsb2JhbFByb3BlcnR5U3RydWN0LnZhbHVlc1tjb3VudEluZGV4XTtcbiAgICAgIE1hdGhDbGFzc1V0aWwuX3NldEZvcmNlKHZhbHVlT2JqLCB2YWx1ZSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyB0aGUgdmFsdWUgb2YgYSBzcGVjaWZpYyBpbnN0YW5jZSBvZiBhIGdsb2JhbCBwcm9wZXJ0eS5cbiAgICpcbiAgICogQHBhcmFtIHNoYWRlclNlbWFudGljIC0gVGhlIG5hbWUgb2YgdGhlIHNoYWRlciBzZW1hbnRpYyBwcm9wZXJ0eSB0byByZXRyaWV2ZVxuICAgKiBAcGFyYW0gY291bnRJbmRleCAtIFRoZSBpbmRleCBvZiB0aGUgc3BlY2lmaWMgaW5zdGFuY2UgdG8gcmV0cmlldmVcbiAgICogQHJldHVybnMgVGhlIHZhbHVlIG9iamVjdCBmb3IgdGhlIHNwZWNpZmllZCBwcm9wZXJ0eSBpbnN0YW5jZSwgb3IgdW5kZWZpbmVkIGlmIG5vdCBmb3VuZFxuICAgKi9cbiAgcHVibGljIGdldFZhbHVlKHNoYWRlclNlbWFudGljOiBTaGFkZXJTZW1hbnRpY3NOYW1lLCBjb3VudEluZGV4OiBJbmRleCk6IGFueSB7XG4gICAgY29uc3QgZ2xvYmFsUHJvcGVydHlTdHJ1Y3QgPSB0aGlzLl9fZmllbGRzLmdldChzaGFkZXJTZW1hbnRpYyk7XG4gICAgaWYgKGdsb2JhbFByb3BlcnR5U3RydWN0KSB7XG4gICAgICBjb25zdCB2YWx1ZU9iaiA9IGdsb2JhbFByb3BlcnR5U3RydWN0LnZhbHVlc1tjb3VudEluZGV4XTtcbiAgICAgIHJldHVybiB2YWx1ZU9iajtcbiAgICB9XG4gICAgcmV0dXJuIHZvaWQgMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIGV2ZXJ5IHJlZ2lzdGVyZWQgZ2xvYmFsIHByb3BlcnR5IHdpdGggaXRzIGN1cnJlbnQgdmFsdWUgYW5kIGxheW91dCBvZmZzZXQuXG4gICAqIFRoaXMgaXMgaW50ZW5kZWQgZm9yIGRlYnVnZ2luZyB0b29sczsgaXQgZG9lcyBub3QgYWxsb2NhdGUgb3IgbW9kaWZ5IGFueXRoaW5nLlxuICAgKi9cbiAgcHVibGljIGdldFByb3BlcnR5VGFibGUoKTogQXJyYXk8e1xuICAgIHNlbWFudGljOiBTaGFkZXJTZW1hbnRpY3NOYW1lO1xuICAgIGluZm86IFNoYWRlclNlbWFudGljc0luZm87XG4gICAgdmFsdWU6IGFueTtcbiAgICB2ZWM0SW5kZXg6IEluZGV4T2YxNkJ5dGVzO1xuICAgIG1heENvdW50OiBDb3VudDtcbiAgfT4ge1xuICAgIGNvbnN0IHRhYmxlOiBBcnJheTx7XG4gICAgICBzZW1hbnRpYzogU2hhZGVyU2VtYW50aWNzTmFtZTtcbiAgICAgIGluZm86IFNoYWRlclNlbWFudGljc0luZm87XG4gICAgICB2YWx1ZTogYW55O1xuICAgICAgdmVjNEluZGV4OiBJbmRleE9mMTZCeXRlcztcbiAgICAgIG1heENvdW50OiBDb3VudDtcbiAgICB9PiA9IFtdO1xuICAgIHRoaXMuX19maWVsZHMuZm9yRWFjaCgoZ2xvYmFsUHJvcGVydHlTdHJ1Y3QsIHNlbWFudGljKSA9PiB7XG4gICAgICB0YWJsZS5wdXNoKHtcbiAgICAgICAgc2VtYW50aWMsXG4gICAgICAgIGluZm86IGdsb2JhbFByb3BlcnR5U3RydWN0LnNoYWRlclNlbWFudGljc0luZm8sXG4gICAgICAgIHZhbHVlOiBnbG9iYWxQcm9wZXJ0eVN0cnVjdC52YWx1ZXNbMF0sXG4gICAgICAgIHZlYzRJbmRleDogdGhpcy5nZXRMb2NhdGlvbk9mZnNldE9mUHJvcGVydHkoc2VtYW50aWMpLFxuICAgICAgICBtYXhDb3VudDogZ2xvYmFsUHJvcGVydHlTdHJ1Y3QubWF4Q291bnQsXG4gICAgICB9KTtcbiAgICB9KTtcbiAgICByZXR1cm4gdGFibGU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCB1bmlmb3JtIGxvY2F0aW9ucyBmb3IgcHJvcGVydGllcyB0aGF0IG5lZWQgdW5pZm9ybSBhY2Nlc3MgaW4gZGF0YSB0ZXh0dXJlIG1vZGUuXG4gICAqIE9ubHkgc2V0cyB1cCB1bmlmb3JtcyBmb3IgcHJvcGVydGllcyBtYXJrZWQgd2l0aCBuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlIGZsYWcuXG4gICAqXG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtVWlkIC0gVGhlIHVuaXF1ZSBpZGVudGlmaWVyIG9mIHRoZSBzaGFkZXIgcHJvZ3JhbVxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9zZXRVbmlmb3JtTG9jYXRpb25zRm9yV2ViR0wyTW9kZU9ubHkoc2hhZGVyUHJvZ3JhbVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBzZW1hbnRpY3NJbmZvQXJyYXk6IFNoYWRlclNlbWFudGljc0luZm9bXSA9IFtdO1xuICAgIHRoaXMuX19maWVsZHMuZm9yRWFjaCgoZ2xvYmFsUHJvcGVydHlTdHJ1Y3Q6IEdsb2JhbFByb3BlcnR5U3RydWN0KSA9PiB7XG4gICAgICBjb25zdCBzZW1hbnRpY0luZm8gPSBnbG9iYWxQcm9wZXJ0eVN0cnVjdC5zaGFkZXJTZW1hbnRpY3NJbmZvO1xuICAgICAgaWYgKHNlbWFudGljSW5mby5uZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlKSB7XG4gICAgICAgIHNlbWFudGljc0luZm9BcnJheS5wdXNoKHNlbWFudGljSW5mbyk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXR1cFVuaWZvcm1Mb2NhdGlvbnModGhpcy5fX2VuZ2luZS5jb25maWcsIHNoYWRlclByb2dyYW1VaWQsIHNlbWFudGljc0luZm9BcnJheSk7XG4gIH1cblxuICAvLyBnZXRMb2NhdGlvbk9mZnNldE9mUHJvcGVydHkocHJvcGVydHlJbmRleDogSW5kZXgsIGNvdW50SW5kZXg6IEluZGV4KSB7XG4gIC8vICAgY29uc3QgZ2xvYmFsUHJvcGVydHlTdHJ1Y3QgPSB0aGlzLl9fZmllbGRzLmdldChwcm9wZXJ0eUluZGV4KTtcbiAgLy8gICBpZiAoZ2xvYmFsUHJvcGVydHlTdHJ1Y3QpIHtcbiAgLy8gICAgIGNvbnN0IHZhbHVlID0gZ2xvYmFsUHJvcGVydHlTdHJ1Y3QudmFsdWVzW2NvdW50SW5kZXhdO1xuICAvLyAgICAgcmV0dXJuICh2YWx1ZS5fdiBhcyBGbG9hdDMyQXJyYXkpLmJ5dGVPZmZzZXQgLyA0IC8gNDtcbiAgLy8gICB9XG4gIC8vICAgcmV0dXJuIHZvaWQgMDtcbiAgLy8gfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtZW1vcnkgbG9jYXRpb24gb2Zmc2V0IG9mIGEgZ2xvYmFsIHByb3BlcnR5IGluIDE2LWJ5dGUgYWxpZ25lZCB1bml0cy5cbiAgICogVGhpcyBpcyB1c2VkIGZvciBkYXRhIHRleHR1cmUgbW9kZSB0byBkZXRlcm1pbmUgd2hlcmUgcHJvcGVydGllcyBhcmUgc3RvcmVkIGluIG1lbW9yeS5cbiAgICpcbiAgICogQHBhcmFtIHByb3BlcnR5TmFtZSAtIFRoZSBuYW1lIG9mIHRoZSBwcm9wZXJ0eSB0byBnZXQgdGhlIG9mZnNldCBmb3JcbiAgICogQHJldHVybnMgVGhlIG9mZnNldCBpbiAxNi1ieXRlIHVuaXRzLCBvciAtMSBpZiB0aGUgcHJvcGVydHkgaXMgbm90IGZvdW5kXG4gICAqL1xuICBnZXRMb2NhdGlvbk9mZnNldE9mUHJvcGVydHkocHJvcGVydHlOYW1lOiBTaGFkZXJTZW1hbnRpY3NOYW1lKTogSW5kZXhPZjE2Qnl0ZXMge1xuICAgIGNvbnN0IGdsb2JhbFByb3BlcnR5U3RydWN0ID0gdGhpcy5fX2ZpZWxkcy5nZXQocHJvcGVydHlOYW1lKTtcbiAgICBpZiAoZ2xvYmFsUHJvcGVydHlTdHJ1Y3QpIHtcbiAgICAgIGNvbnN0IGFjY2Vzc29yID0gZ2xvYmFsUHJvcGVydHlTdHJ1Y3QuYWNjZXNzb3I7XG4gICAgICBjb25zdCBieXRlT2Zmc2V0T2ZFeGlzdGluZ0J1ZmZlcnMgPSB0aGlzLl9fZW5naW5lLm1lbW9yeU1hbmFnZXIuZ2V0Qnl0ZU9mZnNldE9mRXhpc3RpbmdCdWZmZXJzKFxuICAgICAgICBCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhLFxuICAgICAgICBhY2Nlc3Nvci5idWZmZXJWaWV3LmJ1ZmZlci5pbmRleE9mVGhlQnVmZmVyVXNhZ2VcbiAgICAgICk7XG5cbiAgICAgIGNvbnN0IGJ5dGVPZmZzZXQgPSBieXRlT2Zmc2V0T2ZFeGlzdGluZ0J1ZmZlcnMgKyBhY2Nlc3Nvci5ieXRlT2Zmc2V0SW5CdWZmZXI7XG4gICAgICByZXR1cm4gYnl0ZU9mZnNldCAvIDQgLyA0O1xuICAgIH1cbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBnbG9iYWwgcHJvcGVydHkgZGVjbGFyYXRpb25zIHRvIHZlcnRleCBhbmQgcGl4ZWwgc2hhZGVyIGNvZGUgc3RyaW5ncy5cbiAgICogVGhpcyBtZXRob2QgaXMgdXNlZCBkdXJpbmcgc2hhZGVyIGNvbXBpbGF0aW9uIHRvIGluamVjdCB0aGUgbmVjZXNzYXJ5IHVuaWZvcm1cbiAgICogZGVjbGFyYXRpb25zIGZvciBhbGwgcmVnaXN0ZXJlZCBnbG9iYWwgcHJvcGVydGllcy5cbiAgICpcbiAgICogQHBhcmFtIHZlcnRleFByb3BlcnRpZXNTdHIgLSBUaGUgc3RyaW5nIHRvIGFwcGVuZCB2ZXJ0ZXggc2hhZGVyIHByb3BlcnR5IGRlY2xhcmF0aW9ucyB0b1xuICAgKiBAcGFyYW0gcGl4ZWxQcm9wZXJ0aWVzU3RyIC0gVGhlIHN0cmluZyB0byBhcHBlbmQgcGl4ZWwgc2hhZGVyIHByb3BlcnR5IGRlY2xhcmF0aW9ucyB0b1xuICAgKiBAcGFyYW0gcHJvcGVydHlTZXR0ZXIgLSBUaGUgZnVuY3Rpb24gdXNlZCB0byBnZW5lcmF0ZSBwcm9wZXJ0eSBkZWNsYXJhdGlvbiBjb2RlXG4gICAqIEBwYXJhbSBpc1dlYkdMMiAtIFdoZXRoZXIgdGhlIHRhcmdldCBpcyBXZWJHTCAyLjAgKGFmZmVjdHMgc3ludGF4IGdlbmVyYXRpb24pXG4gICAqIEByZXR1cm5zIEEgdHVwbGUgY29udGFpbmluZyB0aGUgdXBkYXRlZCB2ZXJ0ZXggYW5kIHBpeGVsIHNoYWRlciBwcm9wZXJ0eSBzdHJpbmdzXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2FkZFByb3BlcnRpZXNTdHIoXG4gICAgdmVydGV4UHJvcGVydGllc1N0cjogc3RyaW5nLFxuICAgIHBpeGVsUHJvcGVydGllc1N0cjogc3RyaW5nLFxuICAgIHByb3BlcnR5U2V0dGVyOiBnZXRTaGFkZXJQcm9wZXJ0eUZ1bmNPZkdsb2JhbERhdGFSZXBvc2l0b3J5XG4gICkge1xuICAgIHRoaXMuX19maWVsZHMuZm9yRWFjaCgoZ2xvYmFsUHJvcGVydHlTdHJ1Y3Q6IEdsb2JhbFByb3BlcnR5U3RydWN0KSA9PiB7XG4gICAgICBjb25zdCBpbmZvID0gZ2xvYmFsUHJvcGVydHlTdHJ1Y3Quc2hhZGVyU2VtYW50aWNzSW5mbztcbiAgICAgIGlmIChpbmZvIS5zdGFnZSA9PT0gU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXIgfHwgaW5mbyEuc3RhZ2UgPT09IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIpIHtcbiAgICAgICAgdmVydGV4UHJvcGVydGllc1N0ciArPSBwcm9wZXJ0eVNldHRlcih0aGlzLl9fZW5naW5lLCBpbmZvISk7XG4gICAgICB9XG4gICAgICBpZiAoaW5mbyEuc3RhZ2UgPT09IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIgfHwgaW5mbyEuc3RhZ2UgPT09IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIpIHtcbiAgICAgICAgcGl4ZWxQcm9wZXJ0aWVzU3RyICs9IHByb3BlcnR5U2V0dGVyKHRoaXMuX19lbmdpbmUsIGluZm8hKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHJldHVybiBbdmVydGV4UHJvcGVydGllc1N0ciwgcGl4ZWxQcm9wZXJ0aWVzU3RyXTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUVBLFNBQVMsOEJBQThCO0FBQ3ZDLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsNkJBQXVEO0FBQ2hFLFNBQVMsa0JBQWtCO0FBQzNCLFNBQVMscUJBQXFCO0FBQzlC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QUFBLE1BQ2pDLENBQUM7QUFBQSxJQUNILENBQUM7QUFDRCxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTQSxzQ0FBc0Msa0JBQXVDO0FBQzNFLFVBQU0sMEJBQTBCLEtBQUtDLEVBQVM7QUFDOUMsVUFBTSxxQkFBNEMsQ0FBQztBQUNuRCxTQUFLRCxHQUFTLFFBQVEsQ0FBQyx5QkFBK0M7QUFDcEUsWUFBTSxlQUFlLHFCQUFxQjtBQUMxQyxVQUFJLGFBQWEsOEJBQThCO0FBQzdDLDJCQUFtQixLQUFLLFlBQVk7QUFBQSxNQUN0QztBQUFBLElBQ0YsQ0FBQztBQUVELDRCQUF3QixzQkFBc0IsS0FBS0MsRUFBUyxRQUFRLGtCQUFrQixrQkFBa0I7QUFBQSxFQUMxRztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBa0JBLDRCQUE0QixjQUFtRDtBQUM3RSxVQUFNLHVCQUF1QixLQUFLRCxHQUFTLElBQUksWUFBWTtBQUMzRCxRQUFJLHNCQUFzQjtBQUN4QixZQUFNLFdBQVcscUJBQXFCO0FBQ3RDLFlBQU0sOEJBQThCLEtBQUtDLEVBQVMsY0FBYztBQUFBLFFBQzlELFVBQVU7QUFBQSxRQUNWLFNBQVMsV0FBVyxPQUFPO0FBQUEsTUFDN0I7QUFFQSxZQUFNLGFBQWEsOEJBQThCLFNBQVM7QUFDMUQsYUFBTyxhQUFhLElBQUk7QUFBQSxJQUMxQjtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFjQSxrQkFDRSxxQkFDQSxvQkFDQSxnQkFDQTtBQUNBLFNBQUtELEdBQVMsUUFBUSxDQUFDLHlCQUErQztBQUNwRSxZQUFNLE9BQU8scUJBQXFCO0FBQ2xDLFVBQUksS0FBTSxVQUFVLFdBQVcsZ0JBQWdCLEtBQU0sVUFBVSxXQUFXLHNCQUFzQjtBQUM5RiwrQkFBdUIsZUFBZSxLQUFLQyxHQUFVLElBQUs7QUFBQSxNQUM1RDtBQUNBLFVBQUksS0FBTSxVQUFVLFdBQVcsZUFBZSxLQUFNLFVBQVUsV0FBVyxzQkFBc0I7QUFDN0YsOEJBQXNCLGVBQWUsS0FBS0EsR0FBVSxJQUFLO0FBQUEsTUFDM0Q7QUFBQSxJQUNGLENBQUM7QUFFRCxXQUFPLENBQUMscUJBQXFCLGtCQUFrQjtBQUFBLEVBQ2pEO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fZmllbGRzIiwgIl9fZW5naW5lIiwgIl9fcmVnaXN0ZXJQcm9wZXJ0eSIsICJfX3JlZ2lzdGVyRW52aXJvbm1lbnRQcm9wZXJ0aWVzIl0KfQo=
