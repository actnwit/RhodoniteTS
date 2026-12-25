// src/foundation/materials/core/MaterialRepository.ts
import { BufferUse } from "../../definitions/BufferUse.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { calcAlignedByteLength } from "../../definitions/ShaderSemanticsInfo.js";
import { MathClassUtil } from "../../math/MathClassUtil.js";
import { Is } from "../../misc/Is.js";
import { Logger } from "../../misc/Logger.js";
import { Material } from "./Material.js";
var _MaterialRepository = class _MaterialRepository {
  constructor() {
    this.Hs = /* @__PURE__ */ new Map();
    this.Js = /* @__PURE__ */ new Map();
    this.Os = /* @__PURE__ */ new Map();
    this.Ms = /* @__PURE__ */ new Map();
    this.Ns = /* @__PURE__ */ new Map();
    this.Is = /* @__PURE__ */ new Map();
    this.Ks = /* @__PURE__ */ new Map();
    this.Ki = /* @__PURE__ */ new Map();
    /** Tracks version incremented when a new buffer view is allocated for a material type. */
    this.Ls = /* @__PURE__ */ new Map();
    /** Solo datum fields for each material type (engine-specific, not shared across engines) */
    this._soloDatumFields = /* @__PURE__ */ new Map();
    /** State version counter for tracking material changes (engine-specific) */
    this.Ji = 0;
    /**
     * State version counter for changes that invalidate WebGPU bind groups and
     * render bundles (texture bindings, pipelines). Uniform-only updates do not
     * bump this, so render bundles stay reusable across frames.
     */
    this.Ps = 0;
    /**
     * Incremented when a material's draws change between draw-order independent and dependent
     * (`_isDrawOrderIndependent`) or when its color write mask changes (the reorder compares the masks of the draws,
     * see `_isColorWriteMaskFull`), which decide whether the multi-draw reorder may move them.
     */
    this.Qs = 0;
  }
  /**
   * Registers a new material type with the repository.
   * This method creates the necessary data structures and allocates memory for the material type.
   * If the material type is already registered, the registration will be skipped.
   *
   * @param materialTypeName - The unique name identifier for the material type
   * @param materialNode - The material content definition containing shader semantics and properties
   * @param materialCountPerBufferView - The number of materials per buffer view
   * @returns True if the material type was successfully registered, false if it was already registered
   */
  registerMaterial(engine, materialTypeName, materialNode, materialCountPerBufferView = engine.config.materialCountPerBufferView) {
    if (!this.Ns.has(materialTypeName)) {
      this.Rs(materialTypeName, materialNode, materialCountPerBufferView);
      return true;
    }
    return false;
  }
  /**
   * Forcibly registers a material type, overwriting any existing registration.
   * This method bypasses the duplicate check and always performs the registration.
   * Use with caution as it can replace existing material type definitions.
   *
   * @param materialTypeName - The unique name identifier for the material type
   * @param materialNode - The material content definition containing shader semantics and properties
   * @param materialCountPerBufferView - The number of materials per buffer view
   * @returns Always returns true as the registration is forced
   */
  forceRegisterMaterial(engine, materialTypeName, materialNode, materialCountPerBufferView = engine.config.materialCountPerBufferView) {
    this.Rs(materialTypeName, materialNode, materialCountPerBufferView);
    return true;
  }
  /**
   * Checks if a material type is already registered in the repository.
   *
   * @param materialTypeName - The name of the material type to check
   * @returns True if the material type is registered, false otherwise
   */
  isRegisteredMaterialType(materialTypeName) {
    return this.Ns.has(materialTypeName);
  }
  /**
   * Retrieves a material instance by its unique identifier.
   * Returns undefined if the material doesn't exist or has been garbage collected.
   *
   * @param materialUid - The unique identifier of the material to retrieve
   * @returns The material instance if found and still alive, undefined otherwise
   */
  getMaterialByMaterialUid(materialUid) {
    var _a;
    return (_a = this.Hs.get(materialUid)) == null ? void 0 : _a.deref();
  }
  /**
   * Gets all currently active material instances from the repository.
   * Returns an array of WeakRef objects that may contain undefined values
   * if materials have been garbage collected.
   *
   * @returns Array of WeakRef objects pointing to all registered materials
   */
  getAllMaterials() {
    return Array.from(this.Hs.values());
  }
  /**
   * Creates a new material instance of the specified type.
   * The material type must be registered before calling this method.
   * This method handles instance counting and initialization.
   *
   * @param materialTypeName - The name of the registered material type
   * @param materialNode - The material content definition for this specific instance
   * @returns A new Material instance with proper initialization
   * @throws Error if the material type is not registered or maximum instances exceeded
   */
  createMaterial(engine, materialTypeName, materialNode) {
    let countOfThisType = this.Ms.get(materialTypeName);
    const materialCountPerBufferView = this.Is.get(materialTypeName);
    const indexInTheBufferView = countOfThisType % materialCountPerBufferView;
    const indexOfBufferViews = Math.floor(countOfThisType / materialCountPerBufferView);
    let newlyAllocatedBufferView = false;
    if (indexInTheBufferView === 0) {
      newlyAllocatedBufferView = this.Us(engine, materialTypeName, materialNode, indexOfBufferViews);
    }
    const material = new Material(
      engine,
      this.Os.get(materialTypeName),
      ++_MaterialRepository.Ts,
      countOfThisType++,
      materialTypeName,
      materialNode
    );
    this.Vs(material, countOfThisType, indexOfBufferViews, indexInTheBufferView);
    if (newlyAllocatedBufferView && indexOfBufferViews > 0) {
      this.Ws(materialTypeName);
    }
    return material;
  }
  /**
   * Determines if a new material node is compatible with an existing material.
   * Compatibility is checked by comparing shader semantics information arrays.
   * Materials are compatible if they have identical shader semantic structures.
   *
   * @param currentMaterial - The existing material to compare against
   * @param newMaterialNode - The new material node to check for compatibility
   * @returns True if the materials are compatible, false otherwise
   */
  isMaterialCompatible(currentMaterial, newMaterialNode) {
    var _a;
    const existingMaterial = (_a = this.Hs.get(currentMaterial.materialUID)) == null ? void 0 : _a.deref();
    if (Is.not.exist(existingMaterial)) {
      return false;
    }
    const existingShaderSemanticsInfoList = Array.from(existingMaterial._allFieldsInfo.values());
    const existingShaderSemanticsInfoListString = existingShaderSemanticsInfoList.map((info) => info.semantic + info.compositionType.str + info.componentType.str + info.stage.index).join("");
    const newShaderSemanticsInfoList = newMaterialNode._semanticsInfoArray;
    const newShaderSemanticsInfoListString = newShaderSemanticsInfoList.map((info) => info.semantic + info.compositionType.str + info.componentType.str + info.stage.index).join("");
    if (existingShaderSemanticsInfoListString !== newShaderSemanticsInfoListString) {
      return false;
    }
    return true;
  }
  /**
   * Initializes a newly created material instance with proper data structures and memory allocation.
   * This method sets up the material's shader variables, semantic information, and registers
   * the material in the repository's tracking maps.
   *
   * @param material - The material instance to initialize
   * @param countOfThisType - The current count of instances for this material type
   * @private
   */
  Vs(material, countOfThisType, indexOfBufferViews, _indexInTheBufferView) {
    {
      this.Hs.set(material.materialUID, new WeakRef(material));
      let map = this.Js.get(material.Wr);
      if (Is.not.exist(map)) {
        map = /* @__PURE__ */ new Map();
        this.Js.set(material.materialTypeName, map);
      }
      map.set(material.materialSID, new WeakRef(material));
      this.Ms.set(material.materialTypeName, countOfThisType);
    }
    if (Is.exist(material._materialContent)) {
      const semanticsInfoArray = material._materialContent._semanticsInfoArray;
      const accessorMap = this.Ki.get(material.materialTypeName).get(indexOfBufferViews);
      semanticsInfoArray.forEach((semanticsInfo) => {
        material._allFieldsInfo.set(semanticsInfo.semantic, semanticsInfo);
        if (!semanticsInfo.soloDatum) {
          const accessor = accessorMap.get(semanticsInfo.semantic);
          const typedArray = accessor.takeOne();
          const shaderVariable = {
            info: semanticsInfo,
            value: MathClassUtil.initWithFloat32Array(semanticsInfo.initialValue, typedArray)
          };
          material._allFieldVariables.set(semanticsInfo.semantic, shaderVariable);
          if (!semanticsInfo.isInternalSetting) {
            material._autoFieldVariablesOnly.set(semanticsInfo.semantic, shaderVariable);
            if (CompositionType.isTexture(semanticsInfo.compositionType)) {
              material._autoTextureFieldVariablesOnly.set(semanticsInfo.semantic, shaderVariable);
            }
            if (semanticsInfo.needUniformInDataTextureMode) {
              material._autoUniformFieldVariablesOnly.set(semanticsInfo.semantic, shaderVariable);
            }
          }
        }
      });
    }
  }
  /**
   * Gets the memory location offset for a specific property of a material type.
   * The offset is calculated in 16-byte aligned units for GPU buffer access.
   * This is used for efficient GPU memory access in shaders.
   *
   * @param engine - The engine instance
   * @param materialTypeName - The name of the material type
   * @param propertyName - The shader semantic name of the property
   * @returns The byte offset divided by 16 (IndexOf16Bytes) for the property location
   */
  getLocationOffsetOfMemberOfMaterial(engine, materialTypeName, propertyName) {
    const map = this.Js.get(materialTypeName);
    const materialRef = Array.from(map.values()).find((m) => m.deref() !== void 0);
    if (Is.not.exist(materialRef == null ? void 0 : materialRef.deref())) {
      Logger.default.warn(
        `Material is not found. getLocationOffsetOfMemberOfMaterial returns invalid 0 value. materialTypeName: ${materialTypeName}`
      );
      return [0];
    }
    const material = materialRef.deref();
    const info = material._allFieldsInfo.get(propertyName);
    if (info.soloDatum) {
      const value = this._soloDatumFields.get(material.materialTypeName).get(propertyName);
      return [value.value._v.byteOffset / 4 / 4];
    }
    const propertiesOfBufferViews = this.Ki.get(materialTypeName);
    const locationOffsets = [];
    propertiesOfBufferViews == null ? void 0 : propertiesOfBufferViews.forEach((properties) => {
      const accessor = properties.get(propertyName);
      const byteOffsetOfExistingBuffers = engine.memoryManager.getByteOffsetOfExistingBuffers(
        BufferUse.GPUInstanceData,
        accessor.bufferView.buffer.indexOfTheBufferUsage
      );
      const byteOffset = byteOffsetOfExistingBuffers + accessor.byteOffsetInBuffer;
      locationOffsets.push(byteOffset / 4 / 4);
    });
    return locationOffsets;
  }
  /**
   * Internal method that performs the actual material type registration.
   * This method sets up the material type ID, allocates buffer views,
   * and initializes all necessary data structures.
   *
   * @param materialTypeName - The unique name identifier for the material type
   * @param materialNode - The material content definition
   * @param materialCountPerBufferView - The number of materials per buffer view
   * @private
   */
  Rs(materialTypeName, materialNode, materialCountPerBufferView) {
    const materialTid = ++_MaterialRepository.Ss;
    this.Ns.set(materialTypeName, materialNode);
    this.Os.set(materialTypeName, materialTid);
    this.Is.set(materialTypeName, materialCountPerBufferView);
    this.Ms.set(materialTypeName, 0);
    this.Ls.set(materialTypeName, 0);
  }
  /**
   * Allocates GPU buffer memory for a material type based on its shader semantics.
   * This method calculates the total memory requirements, creates buffer views,
   * and sets up accessors for efficient GPU data access.
   *
   * @param materialTypeName - The name of the material type to allocate memory for
   * @param materialNode - The material node containing semantic information
   * @returns Whether a new BufferView was allocated (true) or an existing one was reused (false)
   * @private
   */
  Us(engine, materialTypeName, materialNode, indexOfBufferViews) {
    var _a, _b, _c;
    let newlyAllocated = false;
    let totalByteLength = 0;
    const alignedByteLengthAndSemanticInfoArray = [];
    for (const semanticInfo of materialNode._semanticsInfoArray) {
      const alignedByteLength = calcAlignedByteLength(semanticInfo);
      let dataCount = 1;
      if (!semanticInfo.soloDatum) {
        dataCount = this.Is.get(materialTypeName);
      }
      totalByteLength += alignedByteLength * dataCount;
      alignedByteLengthAndSemanticInfoArray.push({
        alignedByte: alignedByteLength,
        semanticInfo
      });
    }
    if (!this.Ki.has(materialTypeName)) {
      this.Ki.set(materialTypeName, /* @__PURE__ */ new Map());
    }
    let bufferView;
    if (this.Ks.has(materialTypeName)) {
      const map = this.Ks.get(materialTypeName);
      bufferView = map.get(indexOfBufferViews);
    } else {
      this.Ks.set(materialTypeName, /* @__PURE__ */ new Map());
    }
    if (bufferView == null) {
      let bufferViewResult;
      let requireBufferLayerIndex = 0;
      do {
        const buffer = engine.memoryManager.createOrGetBuffer(BufferUse.GPUInstanceData, requireBufferLayerIndex);
        bufferViewResult = buffer.takeBufferView({
          byteLengthToNeed: totalByteLength,
          byteStride: 0
        });
        if (bufferViewResult.isErr()) {
          requireBufferLayerIndex++;
        }
      } while (bufferViewResult.isErr());
      bufferView = bufferViewResult.get();
      this.Ks.get(materialTypeName).set(indexOfBufferViews, bufferView);
      newlyAllocated = true;
      const currentVersion = (_a = this.Ls.get(materialTypeName)) != null ? _a : 0;
      this.Ls.set(materialTypeName, currentVersion + 1);
    }
    for (let i = 0; i < alignedByteLengthAndSemanticInfoArray.length; i++) {
      const alignedByte = alignedByteLengthAndSemanticInfoArray[i].alignedByte;
      const semanticInfo = alignedByteLengthAndSemanticInfoArray[i].semanticInfo;
      let count = 1;
      if (!semanticInfo.soloDatum) {
        count = this.Is.get(materialTypeName);
      }
      let maxArrayLength = semanticInfo.arrayLength;
      if (CompositionType.isArray(semanticInfo.compositionType) && maxArrayLength == null) {
        maxArrayLength = 100;
      }
      const accessor = bufferView.takeAccessor({
        compositionType: semanticInfo.compositionType,
        componentType: ComponentType.Float,
        count,
        byteStride: alignedByte,
        arrayLength: maxArrayLength
      }).unwrapForce();
      if (semanticInfo.soloDatum) {
        const typedArray = accessor.takeOne();
        let map = this._soloDatumFields.get(materialTypeName);
        if (map == null) {
          map = /* @__PURE__ */ new Map();
          this._soloDatumFields.set(materialTypeName, map);
        }
        const previous = (_c = (_b = map.get(semanticInfo.semantic)) == null ? void 0 : _b.value) == null ? void 0 : _c._v;
        const value = MathClassUtil.initWithFloat32Array(semanticInfo.initialValue, typedArray);
        if (previous != null) {
          const length = Math.min(previous.length, typedArray.length);
          for (let j = 0; j < length; j++) {
            typedArray[j] = previous[j];
          }
        }
        map.set(semanticInfo.semantic, {
          info: semanticInfo,
          value
        });
      } else {
        let properties = this.Ki.get(materialTypeName).get(indexOfBufferViews);
        if (properties == null) {
          const map = /* @__PURE__ */ new Map();
          this.Ki.get(materialTypeName).set(indexOfBufferViews, map);
          properties = map;
        }
        properties.set(semanticInfo.semantic, accessor);
      }
    }
    return newlyAllocated;
  }
  _getMaterialCountPerBufferView(materialTypeName) {
    return this.Is.get(materialTypeName);
  }
  /**
   * Public accessor used by debugging tools. The material SID selects a buffer view
   * with `floor(materialSID / materialCountPerBufferView)`.
   */
  getMaterialCountPerBufferView(materialTypeName) {
    return this._getMaterialCountPerBufferView(materialTypeName);
  }
  _getBufferViewVersion(materialTypeName) {
    var _a;
    return (_a = this.Ls.get(materialTypeName)) != null ? _a : 0;
  }
  /**
   * Invalidates all shader programs for all registered materials.
   * This method is typically called when global shader settings change
   * and all materials need to recompile their shaders.
   *
   * @internal
   */
  _makeShaderInvalidateToAllMaterials() {
    var _a;
    for (const material of this.Hs.values()) {
      (_a = material.deref()) == null ? void 0 : _a.makeShadersInvalidate();
    }
  }
  /**
   * Invalidates shader programs only for materials that are affected by morph changes.
   * Affected materials are those that support morphing and are currently used by primitives
   * with morph targets.
   *
   * @internal
   */
  _makeShaderInvalidateToMorphMaterials() {
    for (const materialRef of this.Hs.values()) {
      const material = materialRef.deref();
      if (material == null || material.isMorphing === false) {
        continue;
      }
      const primitives = material.getBelongPrimitives();
      for (const primitive of primitives.values()) {
        if (primitive.targets.length > 0) {
          material.makeShadersInvalidate();
          break;
        }
      }
    }
  }
  Ws(materialTypeName) {
    var _a;
    const materials = this.Js.get(materialTypeName);
    if (materials == null) {
      return;
    }
    for (const materialRef of materials.values()) {
      (_a = materialRef.deref()) == null ? void 0 : _a.makeShadersInvalidate();
    }
  }
  /**
   * Gets the current state version for materials in this repository.
   * This version is incremented whenever any material's state changes.
   * @returns The current state version number
   */
  get stateVersion() {
    return this.Ji;
  }
  /**
   * Gets the state version that invalidates GPU bind groups and render bundles.
   * @returns The binding state version number
   */
  get bindingStateVersion() {
    return this.Ps;
  }
  /**
   * Increments the state version counter.
   * Called when a material's state changes.
   * @internal
   */
  _incrementStateVersion() {
    this.Ji++;
  }
  /**
   * Increments the state version that invalidates WebGPU bind groups and
   * render bundles.
   * @internal
   */
  _incrementBindingStateVersion() {
    this.Ps++;
  }
  /**
   * The version of the draw order dependence of the materials (see `_isDrawOrderIndependent`), of their color write
   * masks and of the sort keys of the primitives. The sorted draw order of a render pass is reused while it is
   * unchanged.
   * @internal
   */
  get _drawOrderVersion() {
    return this.Qs;
  }
  /**
   * Increments the draw order version.
   * @internal Called by {@link Material} when its depth state changes the order dependence of its draws, and by
   *   `Primitive` when its sort key changes
   */
  _incrementDrawOrderVersion() {
    this.Qs++;
  }
};
_MaterialRepository.Ss = -1;
_MaterialRepository.Ts = -1;
var MaterialRepository = _MaterialRepository;
export {
  MaterialRepository
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWxSZXBvc2l0b3J5LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7XG4gIEJ5dGUsXG4gIENvdW50LFxuICBJbmRleCxcbiAgSW5kZXhPZjE2Qnl0ZXMsXG4gIE1hdGVyaWFsU0lELFxuICBNYXRlcmlhbFRJRCxcbiAgTWF0ZXJpYWxVSUQsXG59IGZyb20gJy4uLy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IEJ1ZmZlclVzZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHR5cGUgeyBTaGFkZXJTZW1hbnRpY3NOYW1lIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzJztcbmltcG9ydCB7IGNhbGNBbGlnbmVkQnl0ZUxlbmd0aCwgdHlwZSBTaGFkZXJTZW1hbnRpY3NJbmZvIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzSW5mbyc7XG5pbXBvcnQgeyBNYXRoQ2xhc3NVdGlsIH0gZnJvbSAnLi4vLi4vbWF0aC9NYXRoQ2xhc3NVdGlsJztcbmltcG9ydCB0eXBlIHsgQWNjZXNzb3IgfSBmcm9tICcuLi8uLi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHR5cGUgeyBCdWZmZXJWaWV3IH0gZnJvbSAnLi4vLi4vbWVtb3J5L0J1ZmZlclZpZXcnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi8uLi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgUmVzdWx0IH0gZnJvbSAnLi4vLi4vbWlzYy9SZXN1bHQnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQgfSBmcm9tICcuL0Fic3RyYWN0TWF0ZXJpYWxDb250ZW50JztcbmltcG9ydCB7IE1hdGVyaWFsIH0gZnJvbSAnLi9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IEluZGV4T2ZCdWZmZXJWaWV3cywgTWF0ZXJpYWxUeXBlTmFtZSwgU2hhZGVyVmFyaWFibGUgfSBmcm9tICcuL01hdGVyaWFsVHlwZXMnO1xuXG4vKipcbiAqIFJlcG9zaXRvcnkgY2xhc3MgZm9yIG1hbmFnaW5nIG1hdGVyaWFsIHR5cGVzIGFuZCBpbnN0YW5jZXMuXG4gKiBIYW5kbGVzIHJlZ2lzdHJhdGlvbiwgY3JlYXRpb24sIGFuZCBsaWZlY3ljbGUgbWFuYWdlbWVudCBvZiBtYXRlcmlhbHMuXG4gKi9cbmV4cG9ydCBjbGFzcyBNYXRlcmlhbFJlcG9zaXRvcnkge1xuICBwcml2YXRlIF9fbWF0ZXJpYWxNYXA6IE1hcDxNYXRlcmlhbFVJRCwgV2Vha1JlZjxNYXRlcmlhbD4+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9faW5zdGFuY2VzOiBNYXA8TWF0ZXJpYWxUeXBlTmFtZSwgTWFwPE1hdGVyaWFsU0lELCBXZWFrUmVmPE1hdGVyaWFsPj4+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fbWF0ZXJpYWxUaWRzOiBNYXA8TWF0ZXJpYWxUeXBlTmFtZSwgTWF0ZXJpYWxUSUQ+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fbWF0ZXJpYWxJbnN0YW5jZUNvdW50T2ZUeXBlOiBNYXA8TWF0ZXJpYWxUeXBlTmFtZSwgQ291bnQ+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fbWF0ZXJpYWxOb2RlczogTWFwPE1hdGVyaWFsVHlwZU5hbWUsIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50IHwgdW5kZWZpbmVkPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX21hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3TWFwOiBNYXA8TWF0ZXJpYWxUeXBlTmFtZSwgQ291bnQ+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fYnVmZmVyVmlld3M6IE1hcDxNYXRlcmlhbFR5cGVOYW1lLCBNYXA8SW5kZXhPZkJ1ZmZlclZpZXdzLCBCdWZmZXJWaWV3Pj4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19hY2Nlc3NvcnM6IE1hcDxNYXRlcmlhbFR5cGVOYW1lLCBNYXA8SW5kZXhPZkJ1ZmZlclZpZXdzLCBNYXA8U2hhZGVyU2VtYW50aWNzTmFtZSwgQWNjZXNzb3I+Pj4gPSBuZXcgTWFwKCk7XG4gIC8qKiBUcmFja3MgdmVyc2lvbiBpbmNyZW1lbnRlZCB3aGVuIGEgbmV3IGJ1ZmZlciB2aWV3IGlzIGFsbG9jYXRlZCBmb3IgYSBtYXRlcmlhbCB0eXBlLiAqL1xuICBwcml2YXRlIF9fYnVmZmVyVmlld1ZlcnNpb25zOiBNYXA8TWF0ZXJpYWxUeXBlTmFtZSwgbnVtYmVyPiA9IG5ldyBNYXAoKTtcbiAgLyoqIFNvbG8gZGF0dW0gZmllbGRzIGZvciBlYWNoIG1hdGVyaWFsIHR5cGUgKGVuZ2luZS1zcGVjaWZpYywgbm90IHNoYXJlZCBhY3Jvc3MgZW5naW5lcykgKi9cbiAgX3NvbG9EYXR1bUZpZWxkczogTWFwPE1hdGVyaWFsVHlwZU5hbWUsIE1hcDxTaGFkZXJTZW1hbnRpY3NOYW1lLCBTaGFkZXJWYXJpYWJsZT4+ID0gbmV3IE1hcCgpO1xuICAvKiogU3RhdGUgdmVyc2lvbiBjb3VudGVyIGZvciB0cmFja2luZyBtYXRlcmlhbCBjaGFuZ2VzIChlbmdpbmUtc3BlY2lmaWMpICovXG4gIHByaXZhdGUgX19zdGF0ZVZlcnNpb24gPSAwO1xuICAvKipcbiAgICogU3RhdGUgdmVyc2lvbiBjb3VudGVyIGZvciBjaGFuZ2VzIHRoYXQgaW52YWxpZGF0ZSBXZWJHUFUgYmluZCBncm91cHMgYW5kXG4gICAqIHJlbmRlciBidW5kbGVzICh0ZXh0dXJlIGJpbmRpbmdzLCBwaXBlbGluZXMpLiBVbmlmb3JtLW9ubHkgdXBkYXRlcyBkbyBub3RcbiAgICogYnVtcCB0aGlzLCBzbyByZW5kZXIgYnVuZGxlcyBzdGF5IHJldXNhYmxlIGFjcm9zcyBmcmFtZXMuXG4gICAqL1xuICBwcml2YXRlIF9fYmluZGluZ1N0YXRlVmVyc2lvbiA9IDA7XG4gIC8qKlxuICAgKiBJbmNyZW1lbnRlZCB3aGVuIGEgbWF0ZXJpYWwncyBkcmF3cyBjaGFuZ2UgYmV0d2VlbiBkcmF3LW9yZGVyIGluZGVwZW5kZW50IGFuZCBkZXBlbmRlbnRcbiAgICogKGBfaXNEcmF3T3JkZXJJbmRlcGVuZGVudGApIG9yIHdoZW4gaXRzIGNvbG9yIHdyaXRlIG1hc2sgY2hhbmdlcyAodGhlIHJlb3JkZXIgY29tcGFyZXMgdGhlIG1hc2tzIG9mIHRoZSBkcmF3cyxcbiAgICogc2VlIGBfaXNDb2xvcldyaXRlTWFza0Z1bGxgKSwgd2hpY2ggZGVjaWRlIHdoZXRoZXIgdGhlIG11bHRpLWRyYXcgcmVvcmRlciBtYXkgbW92ZSB0aGVtLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2RyYXdPcmRlclZlcnNpb24gPSAwO1xuICBwcml2YXRlIHN0YXRpYyBfX21hdGVyaWFsVGlkQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19tYXRlcmlhbFVpZENvdW50ID0gLTE7XG5cbiAgLyoqXG4gICAqIFJlZ2lzdGVycyBhIG5ldyBtYXRlcmlhbCB0eXBlIHdpdGggdGhlIHJlcG9zaXRvcnkuXG4gICAqIFRoaXMgbWV0aG9kIGNyZWF0ZXMgdGhlIG5lY2Vzc2FyeSBkYXRhIHN0cnVjdHVyZXMgYW5kIGFsbG9jYXRlcyBtZW1vcnkgZm9yIHRoZSBtYXRlcmlhbCB0eXBlLlxuICAgKiBJZiB0aGUgbWF0ZXJpYWwgdHlwZSBpcyBhbHJlYWR5IHJlZ2lzdGVyZWQsIHRoZSByZWdpc3RyYXRpb24gd2lsbCBiZSBza2lwcGVkLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxUeXBlTmFtZSAtIFRoZSB1bmlxdWUgbmFtZSBpZGVudGlmaWVyIGZvciB0aGUgbWF0ZXJpYWwgdHlwZVxuICAgKiBAcGFyYW0gbWF0ZXJpYWxOb2RlIC0gVGhlIG1hdGVyaWFsIGNvbnRlbnQgZGVmaW5pdGlvbiBjb250YWluaW5nIHNoYWRlciBzZW1hbnRpY3MgYW5kIHByb3BlcnRpZXNcbiAgICogQHBhcmFtIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3IC0gVGhlIG51bWJlciBvZiBtYXRlcmlhbHMgcGVyIGJ1ZmZlciB2aWV3XG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIG1hdGVyaWFsIHR5cGUgd2FzIHN1Y2Nlc3NmdWxseSByZWdpc3RlcmVkLCBmYWxzZSBpZiBpdCB3YXMgYWxyZWFkeSByZWdpc3RlcmVkXG4gICAqL1xuICBwdWJsaWMgcmVnaXN0ZXJNYXRlcmlhbChcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcsXG4gICAgbWF0ZXJpYWxOb2RlOiBBYnN0cmFjdE1hdGVyaWFsQ29udGVudCxcbiAgICBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldzogbnVtYmVyID0gZW5naW5lLmNvbmZpZy5tYXRlcmlhbENvdW50UGVyQnVmZmVyVmlld1xuICApOiBib29sZWFuIHtcbiAgICBpZiAoIXRoaXMuX19tYXRlcmlhbE5vZGVzLmhhcyhtYXRlcmlhbFR5cGVOYW1lKSkge1xuICAgICAgdGhpcy5fX3JlZ2lzdGVySW5uZXIobWF0ZXJpYWxUeXBlTmFtZSwgbWF0ZXJpYWxOb2RlLCBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyk7XG5cbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICAvLyBjb25zb2xlLmluZm8oYCR7bWF0ZXJpYWxUeXBlTmFtZX0gaXMgYWxyZWFkeSByZWdpc3RlcmVkLmApO1xuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBGb3JjaWJseSByZWdpc3RlcnMgYSBtYXRlcmlhbCB0eXBlLCBvdmVyd3JpdGluZyBhbnkgZXhpc3RpbmcgcmVnaXN0cmF0aW9uLlxuICAgKiBUaGlzIG1ldGhvZCBieXBhc3NlcyB0aGUgZHVwbGljYXRlIGNoZWNrIGFuZCBhbHdheXMgcGVyZm9ybXMgdGhlIHJlZ2lzdHJhdGlvbi5cbiAgICogVXNlIHdpdGggY2F1dGlvbiBhcyBpdCBjYW4gcmVwbGFjZSBleGlzdGluZyBtYXRlcmlhbCB0eXBlIGRlZmluaXRpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxUeXBlTmFtZSAtIFRoZSB1bmlxdWUgbmFtZSBpZGVudGlmaWVyIGZvciB0aGUgbWF0ZXJpYWwgdHlwZVxuICAgKiBAcGFyYW0gbWF0ZXJpYWxOb2RlIC0gVGhlIG1hdGVyaWFsIGNvbnRlbnQgZGVmaW5pdGlvbiBjb250YWluaW5nIHNoYWRlciBzZW1hbnRpY3MgYW5kIHByb3BlcnRpZXNcbiAgICogQHBhcmFtIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3IC0gVGhlIG51bWJlciBvZiBtYXRlcmlhbHMgcGVyIGJ1ZmZlciB2aWV3XG4gICAqIEByZXR1cm5zIEFsd2F5cyByZXR1cm5zIHRydWUgYXMgdGhlIHJlZ2lzdHJhdGlvbiBpcyBmb3JjZWRcbiAgICovXG4gIHB1YmxpYyBmb3JjZVJlZ2lzdGVyTWF0ZXJpYWwoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWF0ZXJpYWxUeXBlTmFtZTogc3RyaW5nLFxuICAgIG1hdGVyaWFsTm9kZTogQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQsXG4gICAgbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXc6IG51bWJlciA9IGVuZ2luZS5jb25maWcubWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXdcbiAgKTogYm9vbGVhbiB7XG4gICAgdGhpcy5fX3JlZ2lzdGVySW5uZXIobWF0ZXJpYWxUeXBlTmFtZSwgbWF0ZXJpYWxOb2RlLCBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIGEgbWF0ZXJpYWwgdHlwZSBpcyBhbHJlYWR5IHJlZ2lzdGVyZWQgaW4gdGhlIHJlcG9zaXRvcnkuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbFR5cGVOYW1lIC0gVGhlIG5hbWUgb2YgdGhlIG1hdGVyaWFsIHR5cGUgdG8gY2hlY2tcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgbWF0ZXJpYWwgdHlwZSBpcyByZWdpc3RlcmVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHB1YmxpYyBpc1JlZ2lzdGVyZWRNYXRlcmlhbFR5cGUobWF0ZXJpYWxUeXBlTmFtZTogc3RyaW5nKSB7XG4gICAgcmV0dXJuIHRoaXMuX19tYXRlcmlhbE5vZGVzLmhhcyhtYXRlcmlhbFR5cGVOYW1lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXRyaWV2ZXMgYSBtYXRlcmlhbCBpbnN0YW5jZSBieSBpdHMgdW5pcXVlIGlkZW50aWZpZXIuXG4gICAqIFJldHVybnMgdW5kZWZpbmVkIGlmIHRoZSBtYXRlcmlhbCBkb2Vzbid0IGV4aXN0IG9yIGhhcyBiZWVuIGdhcmJhZ2UgY29sbGVjdGVkLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxVaWQgLSBUaGUgdW5pcXVlIGlkZW50aWZpZXIgb2YgdGhlIG1hdGVyaWFsIHRvIHJldHJpZXZlXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBpbnN0YW5jZSBpZiBmb3VuZCBhbmQgc3RpbGwgYWxpdmUsIHVuZGVmaW5lZCBvdGhlcndpc2VcbiAgICovXG4gIHB1YmxpYyBnZXRNYXRlcmlhbEJ5TWF0ZXJpYWxVaWQobWF0ZXJpYWxVaWQ6IE1hdGVyaWFsU0lEKTogTWF0ZXJpYWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxNYXAuZ2V0KG1hdGVyaWFsVWlkKT8uZGVyZWYoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCBjdXJyZW50bHkgYWN0aXZlIG1hdGVyaWFsIGluc3RhbmNlcyBmcm9tIHRoZSByZXBvc2l0b3J5LlxuICAgKiBSZXR1cm5zIGFuIGFycmF5IG9mIFdlYWtSZWYgb2JqZWN0cyB0aGF0IG1heSBjb250YWluIHVuZGVmaW5lZCB2YWx1ZXNcbiAgICogaWYgbWF0ZXJpYWxzIGhhdmUgYmVlbiBnYXJiYWdlIGNvbGxlY3RlZC5cbiAgICpcbiAgICogQHJldHVybnMgQXJyYXkgb2YgV2Vha1JlZiBvYmplY3RzIHBvaW50aW5nIHRvIGFsbCByZWdpc3RlcmVkIG1hdGVyaWFsc1xuICAgKi9cbiAgcHVibGljIGdldEFsbE1hdGVyaWFscygpIHtcbiAgICByZXR1cm4gQXJyYXkuZnJvbSh0aGlzLl9fbWF0ZXJpYWxNYXAudmFsdWVzKCkpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgbWF0ZXJpYWwgaW5zdGFuY2Ugb2YgdGhlIHNwZWNpZmllZCB0eXBlLlxuICAgKiBUaGUgbWF0ZXJpYWwgdHlwZSBtdXN0IGJlIHJlZ2lzdGVyZWQgYmVmb3JlIGNhbGxpbmcgdGhpcyBtZXRob2QuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgaW5zdGFuY2UgY291bnRpbmcgYW5kIGluaXRpYWxpemF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxUeXBlTmFtZSAtIFRoZSBuYW1lIG9mIHRoZSByZWdpc3RlcmVkIG1hdGVyaWFsIHR5cGVcbiAgICogQHBhcmFtIG1hdGVyaWFsTm9kZSAtIFRoZSBtYXRlcmlhbCBjb250ZW50IGRlZmluaXRpb24gZm9yIHRoaXMgc3BlY2lmaWMgaW5zdGFuY2VcbiAgICogQHJldHVybnMgQSBuZXcgTWF0ZXJpYWwgaW5zdGFuY2Ugd2l0aCBwcm9wZXIgaW5pdGlhbGl6YXRpb25cbiAgICogQHRocm93cyBFcnJvciBpZiB0aGUgbWF0ZXJpYWwgdHlwZSBpcyBub3QgcmVnaXN0ZXJlZCBvciBtYXhpbXVtIGluc3RhbmNlcyBleGNlZWRlZFxuICAgKi9cbiAgcHVibGljIGNyZWF0ZU1hdGVyaWFsKGVuZ2luZTogRW5naW5lLCBtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcsIG1hdGVyaWFsTm9kZTogQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQpOiBNYXRlcmlhbCB7XG4gICAgLy8gZ2V0IHRoZSBjb3VudCBvZiBpbnN0YW5jZSBmb3IgdGhlIG1hdGVyaWFsIHR5cGVcbiAgICBsZXQgY291bnRPZlRoaXNUeXBlID0gdGhpcy5fX21hdGVyaWFsSW5zdGFuY2VDb3VudE9mVHlwZS5nZXQobWF0ZXJpYWxUeXBlTmFtZSkgYXMgbnVtYmVyO1xuXG4gICAgY29uc3QgbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXcgPSB0aGlzLl9fbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXdNYXAuZ2V0KG1hdGVyaWFsVHlwZU5hbWUpIGFzIG51bWJlcjtcbiAgICBjb25zdCBpbmRleEluVGhlQnVmZmVyVmlldyA9IGNvdW50T2ZUaGlzVHlwZSAlIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3O1xuICAgIGNvbnN0IGluZGV4T2ZCdWZmZXJWaWV3cyA9IE1hdGguZmxvb3IoY291bnRPZlRoaXNUeXBlIC8gbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXcpO1xuICAgIGxldCBuZXdseUFsbG9jYXRlZEJ1ZmZlclZpZXcgPSBmYWxzZTtcbiAgICBpZiAoaW5kZXhJblRoZUJ1ZmZlclZpZXcgPT09IDApIHtcbiAgICAgIG5ld2x5QWxsb2NhdGVkQnVmZmVyVmlldyA9IHRoaXMuX19hbGxvY2F0ZUJ1ZmZlclZpZXcoZW5naW5lLCBtYXRlcmlhbFR5cGVOYW1lLCBtYXRlcmlhbE5vZGUsIGluZGV4T2ZCdWZmZXJWaWV3cyk7XG4gICAgfVxuXG4gICAgY29uc3QgbWF0ZXJpYWwgPSBuZXcgTWF0ZXJpYWwoXG4gICAgICBlbmdpbmUsXG4gICAgICB0aGlzLl9fbWF0ZXJpYWxUaWRzLmdldChtYXRlcmlhbFR5cGVOYW1lKSEsXG4gICAgICArK01hdGVyaWFsUmVwb3NpdG9yeS5fX21hdGVyaWFsVWlkQ291bnQsXG4gICAgICBjb3VudE9mVGhpc1R5cGUrKyxcbiAgICAgIG1hdGVyaWFsVHlwZU5hbWUsXG4gICAgICBtYXRlcmlhbE5vZGVcbiAgICApO1xuXG4gICAgdGhpcy5fX2luaXRpYWxpemVNYXRlcmlhbChtYXRlcmlhbCwgY291bnRPZlRoaXNUeXBlLCBpbmRleE9mQnVmZmVyVmlld3MsIGluZGV4SW5UaGVCdWZmZXJWaWV3KTtcbiAgICBpZiAobmV3bHlBbGxvY2F0ZWRCdWZmZXJWaWV3ICYmIGluZGV4T2ZCdWZmZXJWaWV3cyA+IDApIHtcbiAgICAgIHRoaXMuX19tYWtlU2hhZGVySW52YWxpZGF0ZUZvck1hdGVyaWFsVHlwZShtYXRlcmlhbFR5cGVOYW1lKTtcbiAgICB9XG5cbiAgICByZXR1cm4gbWF0ZXJpYWw7XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyBpZiBhIG5ldyBtYXRlcmlhbCBub2RlIGlzIGNvbXBhdGlibGUgd2l0aCBhbiBleGlzdGluZyBtYXRlcmlhbC5cbiAgICogQ29tcGF0aWJpbGl0eSBpcyBjaGVja2VkIGJ5IGNvbXBhcmluZyBzaGFkZXIgc2VtYW50aWNzIGluZm9ybWF0aW9uIGFycmF5cy5cbiAgICogTWF0ZXJpYWxzIGFyZSBjb21wYXRpYmxlIGlmIHRoZXkgaGF2ZSBpZGVudGljYWwgc2hhZGVyIHNlbWFudGljIHN0cnVjdHVyZXMuXG4gICAqXG4gICAqIEBwYXJhbSBjdXJyZW50TWF0ZXJpYWwgLSBUaGUgZXhpc3RpbmcgbWF0ZXJpYWwgdG8gY29tcGFyZSBhZ2FpbnN0XG4gICAqIEBwYXJhbSBuZXdNYXRlcmlhbE5vZGUgLSBUaGUgbmV3IG1hdGVyaWFsIG5vZGUgdG8gY2hlY2sgZm9yIGNvbXBhdGliaWxpdHlcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgbWF0ZXJpYWxzIGFyZSBjb21wYXRpYmxlLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGlzTWF0ZXJpYWxDb21wYXRpYmxlKGN1cnJlbnRNYXRlcmlhbDogTWF0ZXJpYWwsIG5ld01hdGVyaWFsTm9kZTogQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQpOiBib29sZWFuIHtcbiAgICBjb25zdCBleGlzdGluZ01hdGVyaWFsID0gdGhpcy5fX21hdGVyaWFsTWFwLmdldChjdXJyZW50TWF0ZXJpYWwubWF0ZXJpYWxVSUQpPy5kZXJlZigpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QoZXhpc3RpbmdNYXRlcmlhbCkpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICBjb25zdCBleGlzdGluZ1NoYWRlclNlbWFudGljc0luZm9MaXN0ID0gQXJyYXkuZnJvbShleGlzdGluZ01hdGVyaWFsLl9hbGxGaWVsZHNJbmZvLnZhbHVlcygpKTtcbiAgICAvLyBJbmNsdWRlIHN0YWdlIGluZm9ybWF0aW9uIGluIHRoZSBjb21wYXJpc29uIHRvIGVuc3VyZSBzaGFkZXIgcHJvcGVydGllcyBhcmUgZ2VuZXJhdGVkIGNvcnJlY3RseVxuICAgIGNvbnN0IGV4aXN0aW5nU2hhZGVyU2VtYW50aWNzSW5mb0xpc3RTdHJpbmcgPSBleGlzdGluZ1NoYWRlclNlbWFudGljc0luZm9MaXN0XG4gICAgICAubWFwKGluZm8gPT4gaW5mby5zZW1hbnRpYyArIGluZm8uY29tcG9zaXRpb25UeXBlLnN0ciArIGluZm8uY29tcG9uZW50VHlwZS5zdHIgKyBpbmZvLnN0YWdlLmluZGV4KVxuICAgICAgLmpvaW4oJycpO1xuICAgIGNvbnN0IG5ld1NoYWRlclNlbWFudGljc0luZm9MaXN0ID0gbmV3TWF0ZXJpYWxOb2RlLl9zZW1hbnRpY3NJbmZvQXJyYXk7XG4gICAgY29uc3QgbmV3U2hhZGVyU2VtYW50aWNzSW5mb0xpc3RTdHJpbmcgPSBuZXdTaGFkZXJTZW1hbnRpY3NJbmZvTGlzdFxuICAgICAgLm1hcChpbmZvID0+IGluZm8uc2VtYW50aWMgKyBpbmZvLmNvbXBvc2l0aW9uVHlwZS5zdHIgKyBpbmZvLmNvbXBvbmVudFR5cGUuc3RyICsgaW5mby5zdGFnZS5pbmRleClcbiAgICAgIC5qb2luKCcnKTtcbiAgICBpZiAoZXhpc3RpbmdTaGFkZXJTZW1hbnRpY3NJbmZvTGlzdFN0cmluZyAhPT0gbmV3U2hhZGVyU2VtYW50aWNzSW5mb0xpc3RTdHJpbmcpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplcyBhIG5ld2x5IGNyZWF0ZWQgbWF0ZXJpYWwgaW5zdGFuY2Ugd2l0aCBwcm9wZXIgZGF0YSBzdHJ1Y3R1cmVzIGFuZCBtZW1vcnkgYWxsb2NhdGlvbi5cbiAgICogVGhpcyBtZXRob2Qgc2V0cyB1cCB0aGUgbWF0ZXJpYWwncyBzaGFkZXIgdmFyaWFibGVzLCBzZW1hbnRpYyBpbmZvcm1hdGlvbiwgYW5kIHJlZ2lzdGVyc1xuICAgKiB0aGUgbWF0ZXJpYWwgaW4gdGhlIHJlcG9zaXRvcnkncyB0cmFja2luZyBtYXBzLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgaW5zdGFuY2UgdG8gaW5pdGlhbGl6ZVxuICAgKiBAcGFyYW0gY291bnRPZlRoaXNUeXBlIC0gVGhlIGN1cnJlbnQgY291bnQgb2YgaW5zdGFuY2VzIGZvciB0aGlzIG1hdGVyaWFsIHR5cGVcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19pbml0aWFsaXplTWF0ZXJpYWwoXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIGNvdW50T2ZUaGlzVHlwZTogQ291bnQsXG4gICAgaW5kZXhPZkJ1ZmZlclZpZXdzOiBJbmRleCxcbiAgICBfaW5kZXhJblRoZUJ1ZmZlclZpZXc6IEluZGV4XG4gICkge1xuICAgIC8vIFNldCBuYW1lXG4gICAgLy8gbWF0ZXJpYWwudHJ5VG9TZXRVbmlxdWVOYW1lKG1hdGVyaWFsLl9fbWF0ZXJpYWxUeXBlTmFtZSwgdHJ1ZSk7XG5cbiAgICAvLyBTZXQgbWV0YSBkYXRhIHRvIE1hdGVyaWFsUmVwb3NpdG9yeVxuICAgIHtcbiAgICAgIHRoaXMuX19tYXRlcmlhbE1hcC5zZXQobWF0ZXJpYWwubWF0ZXJpYWxVSUQsIG5ldyBXZWFrUmVmKG1hdGVyaWFsKSk7XG5cbiAgICAgIC8vIHNldCB0aGlzIG1hdGVyaWFsIGluc3RhbmNlIGZvciB0aGUgbWF0ZXJpYWwgdHlwZVxuICAgICAgbGV0IG1hcCA9IHRoaXMuX19pbnN0YW5jZXMuZ2V0KG1hdGVyaWFsLl9fbWF0ZXJpYWxUeXBlTmFtZSk7XG4gICAgICBpZiAoSXMubm90LmV4aXN0KG1hcCkpIHtcbiAgICAgICAgbWFwID0gbmV3IE1hcCgpO1xuICAgICAgICB0aGlzLl9faW5zdGFuY2VzLnNldChtYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lLCBtYXApO1xuICAgICAgfVxuICAgICAgbWFwLnNldChtYXRlcmlhbC5tYXRlcmlhbFNJRCwgbmV3IFdlYWtSZWYobWF0ZXJpYWwpKTtcblxuICAgICAgLy8gc2V0IHRoZSBjb3VudCBvZiBpbnN0YW5jZSBmb3IgdGhlIG1hdGVyaWFsIHR5cGVcbiAgICAgIHRoaXMuX19tYXRlcmlhbEluc3RhbmNlQ291bnRPZlR5cGUuc2V0KG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUsIGNvdW50T2ZUaGlzVHlwZSk7XG4gICAgfVxuXG4gICAgLy8gU2V0IHNlbWFudGljc0luZm8gYW5kIHNoYWRlclZhcmlhYmxlcyB0byB0aGUgbWF0ZXJpYWwgaW5zdGFuY2VcbiAgICBpZiAoSXMuZXhpc3QobWF0ZXJpYWwuX21hdGVyaWFsQ29udGVudCkpIHtcbiAgICAgIGNvbnN0IHNlbWFudGljc0luZm9BcnJheSA9IG1hdGVyaWFsLl9tYXRlcmlhbENvbnRlbnQuX3NlbWFudGljc0luZm9BcnJheTtcbiAgICAgIGNvbnN0IGFjY2Vzc29yTWFwID0gdGhpcy5fX2FjY2Vzc29ycy5nZXQobWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZSkhLmdldChpbmRleE9mQnVmZmVyVmlld3MpITtcbiAgICAgIHNlbWFudGljc0luZm9BcnJheS5mb3JFYWNoKHNlbWFudGljc0luZm8gPT4ge1xuICAgICAgICBtYXRlcmlhbC5fYWxsRmllbGRzSW5mby5zZXQoc2VtYW50aWNzSW5mby5zZW1hbnRpYywgc2VtYW50aWNzSW5mbyk7XG4gICAgICAgIGlmICghc2VtYW50aWNzSW5mby5zb2xvRGF0dW0pIHtcbiAgICAgICAgICBjb25zdCBhY2Nlc3NvciA9IGFjY2Vzc29yTWFwLmdldChzZW1hbnRpY3NJbmZvLnNlbWFudGljKSBhcyBBY2Nlc3NvcjtcbiAgICAgICAgICBjb25zdCB0eXBlZEFycmF5ID0gYWNjZXNzb3IudGFrZU9uZSgpIGFzIEZsb2F0MzJBcnJheTtcbiAgICAgICAgICBjb25zdCBzaGFkZXJWYXJpYWJsZSA9IHtcbiAgICAgICAgICAgIGluZm86IHNlbWFudGljc0luZm8sXG4gICAgICAgICAgICB2YWx1ZTogTWF0aENsYXNzVXRpbC5pbml0V2l0aEZsb2F0MzJBcnJheShzZW1hbnRpY3NJbmZvLmluaXRpYWxWYWx1ZSwgdHlwZWRBcnJheSksXG4gICAgICAgICAgfTtcbiAgICAgICAgICBtYXRlcmlhbC5fYWxsRmllbGRWYXJpYWJsZXMuc2V0KHNlbWFudGljc0luZm8uc2VtYW50aWMsIHNoYWRlclZhcmlhYmxlKTtcbiAgICAgICAgICBpZiAoIXNlbWFudGljc0luZm8uaXNJbnRlcm5hbFNldHRpbmcpIHtcbiAgICAgICAgICAgIG1hdGVyaWFsLl9hdXRvRmllbGRWYXJpYWJsZXNPbmx5LnNldChzZW1hbnRpY3NJbmZvLnNlbWFudGljLCBzaGFkZXJWYXJpYWJsZSk7XG4gICAgICAgICAgICBpZiAoQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShzZW1hbnRpY3NJbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgICAgICAgbWF0ZXJpYWwuX2F1dG9UZXh0dXJlRmllbGRWYXJpYWJsZXNPbmx5LnNldChzZW1hbnRpY3NJbmZvLnNlbWFudGljLCBzaGFkZXJWYXJpYWJsZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBpZiAoc2VtYW50aWNzSW5mby5uZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlKSB7XG4gICAgICAgICAgICAgIG1hdGVyaWFsLl9hdXRvVW5pZm9ybUZpZWxkVmFyaWFibGVzT25seS5zZXQoc2VtYW50aWNzSW5mby5zZW1hbnRpYywgc2hhZGVyVmFyaWFibGUpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1lbW9yeSBsb2NhdGlvbiBvZmZzZXQgZm9yIGEgc3BlY2lmaWMgcHJvcGVydHkgb2YgYSBtYXRlcmlhbCB0eXBlLlxuICAgKiBUaGUgb2Zmc2V0IGlzIGNhbGN1bGF0ZWQgaW4gMTYtYnl0ZSBhbGlnbmVkIHVuaXRzIGZvciBHUFUgYnVmZmVyIGFjY2Vzcy5cbiAgICogVGhpcyBpcyB1c2VkIGZvciBlZmZpY2llbnQgR1BVIG1lbW9yeSBhY2Nlc3MgaW4gc2hhZGVycy5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIG1hdGVyaWFsVHlwZU5hbWUgLSBUaGUgbmFtZSBvZiB0aGUgbWF0ZXJpYWwgdHlwZVxuICAgKiBAcGFyYW0gcHJvcGVydHlOYW1lIC0gVGhlIHNoYWRlciBzZW1hbnRpYyBuYW1lIG9mIHRoZSBwcm9wZXJ0eVxuICAgKiBAcmV0dXJucyBUaGUgYnl0ZSBvZmZzZXQgZGl2aWRlZCBieSAxNiAoSW5kZXhPZjE2Qnl0ZXMpIGZvciB0aGUgcHJvcGVydHkgbG9jYXRpb25cbiAgICovXG4gIGdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZk1hdGVyaWFsKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIG1hdGVyaWFsVHlwZU5hbWU6IHN0cmluZyxcbiAgICBwcm9wZXJ0eU5hbWU6IFNoYWRlclNlbWFudGljc05hbWVcbiAgKTogSW5kZXhPZjE2Qnl0ZXNbXSB7XG4gICAgY29uc3QgbWFwID0gdGhpcy5fX2luc3RhbmNlcy5nZXQobWF0ZXJpYWxUeXBlTmFtZSkhO1xuICAgIGNvbnN0IG1hdGVyaWFsUmVmID0gQXJyYXkuZnJvbShtYXAudmFsdWVzKCkpLmZpbmQobSA9PiBtLmRlcmVmKCkgIT09IHVuZGVmaW5lZCk7IC8vIGZpbmQgYW4gYWN0dWFsIGV4aXN0IG1hdGVyaWFsXG4gICAgaWYgKElzLm5vdC5leGlzdChtYXRlcmlhbFJlZj8uZGVyZWYoKSkpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgIGBNYXRlcmlhbCBpcyBub3QgZm91bmQuIGdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZk1hdGVyaWFsIHJldHVybnMgaW52YWxpZCAwIHZhbHVlLiBtYXRlcmlhbFR5cGVOYW1lOiAke21hdGVyaWFsVHlwZU5hbWV9YFxuICAgICAgKTtcbiAgICAgIHJldHVybiBbMF07XG4gICAgfVxuICAgIGNvbnN0IG1hdGVyaWFsID0gbWF0ZXJpYWxSZWYuZGVyZWYoKSE7XG4gICAgY29uc3QgaW5mbyA9IG1hdGVyaWFsLl9hbGxGaWVsZHNJbmZvLmdldChwcm9wZXJ0eU5hbWUpITtcbiAgICBpZiAoaW5mby5zb2xvRGF0dW0pIHtcbiAgICAgIGNvbnN0IHZhbHVlID0gdGhpcy5fc29sb0RhdHVtRmllbGRzLmdldChtYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lKSEuZ2V0KHByb3BlcnR5TmFtZSk7XG4gICAgICByZXR1cm4gWyh2YWx1ZSEudmFsdWUuX3YgYXMgRmxvYXQzMkFycmF5KS5ieXRlT2Zmc2V0IC8gNCAvIDRdO1xuICAgIH1cbiAgICBjb25zdCBwcm9wZXJ0aWVzT2ZCdWZmZXJWaWV3cyA9IHRoaXMuX19hY2Nlc3NvcnMuZ2V0KG1hdGVyaWFsVHlwZU5hbWUpO1xuICAgIGNvbnN0IGxvY2F0aW9uT2Zmc2V0czogSW5kZXhPZjE2Qnl0ZXNbXSA9IFtdO1xuICAgIHByb3BlcnRpZXNPZkJ1ZmZlclZpZXdzPy5mb3JFYWNoKHByb3BlcnRpZXMgPT4ge1xuICAgICAgY29uc3QgYWNjZXNzb3IgPSBwcm9wZXJ0aWVzLmdldChwcm9wZXJ0eU5hbWUpITtcbiAgICAgIGNvbnN0IGJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVycyA9IGVuZ2luZS5tZW1vcnlNYW5hZ2VyLmdldEJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVycyhcbiAgICAgICAgQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSxcbiAgICAgICAgYWNjZXNzb3IuYnVmZmVyVmlldy5idWZmZXIuaW5kZXhPZlRoZUJ1ZmZlclVzYWdlXG4gICAgICApO1xuICAgICAgY29uc3QgYnl0ZU9mZnNldCA9IGJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVycyArIGFjY2Vzc29yLmJ5dGVPZmZzZXRJbkJ1ZmZlcjtcbiAgICAgIGxvY2F0aW9uT2Zmc2V0cy5wdXNoKGJ5dGVPZmZzZXQgLyA0IC8gNCk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gbG9jYXRpb25PZmZzZXRzO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCB0aGF0IHBlcmZvcm1zIHRoZSBhY3R1YWwgbWF0ZXJpYWwgdHlwZSByZWdpc3RyYXRpb24uXG4gICAqIFRoaXMgbWV0aG9kIHNldHMgdXAgdGhlIG1hdGVyaWFsIHR5cGUgSUQsIGFsbG9jYXRlcyBidWZmZXIgdmlld3MsXG4gICAqIGFuZCBpbml0aWFsaXplcyBhbGwgbmVjZXNzYXJ5IGRhdGEgc3RydWN0dXJlcy5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsVHlwZU5hbWUgLSBUaGUgdW5pcXVlIG5hbWUgaWRlbnRpZmllciBmb3IgdGhlIG1hdGVyaWFsIHR5cGVcbiAgICogQHBhcmFtIG1hdGVyaWFsTm9kZSAtIFRoZSBtYXRlcmlhbCBjb250ZW50IGRlZmluaXRpb25cbiAgICogQHBhcmFtIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3IC0gVGhlIG51bWJlciBvZiBtYXRlcmlhbHMgcGVyIGJ1ZmZlciB2aWV3XG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fcmVnaXN0ZXJJbm5lcihcbiAgICBtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcsXG4gICAgbWF0ZXJpYWxOb2RlOiBBYnN0cmFjdE1hdGVyaWFsQ29udGVudCxcbiAgICBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldzogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IG1hdGVyaWFsVGlkID0gKytNYXRlcmlhbFJlcG9zaXRvcnkuX19tYXRlcmlhbFRpZENvdW50O1xuICAgIHRoaXMuX19tYXRlcmlhbE5vZGVzLnNldChtYXRlcmlhbFR5cGVOYW1lLCBtYXRlcmlhbE5vZGUpO1xuICAgIHRoaXMuX19tYXRlcmlhbFRpZHMuc2V0KG1hdGVyaWFsVHlwZU5hbWUsIG1hdGVyaWFsVGlkKTtcbiAgICB0aGlzLl9fbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXdNYXAuc2V0KG1hdGVyaWFsVHlwZU5hbWUsIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3KTtcbiAgICB0aGlzLl9fbWF0ZXJpYWxJbnN0YW5jZUNvdW50T2ZUeXBlLnNldChtYXRlcmlhbFR5cGVOYW1lLCAwKTtcbiAgICB0aGlzLl9fYnVmZmVyVmlld1ZlcnNpb25zLnNldChtYXRlcmlhbFR5cGVOYW1lLCAwKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBbGxvY2F0ZXMgR1BVIGJ1ZmZlciBtZW1vcnkgZm9yIGEgbWF0ZXJpYWwgdHlwZSBiYXNlZCBvbiBpdHMgc2hhZGVyIHNlbWFudGljcy5cbiAgICogVGhpcyBtZXRob2QgY2FsY3VsYXRlcyB0aGUgdG90YWwgbWVtb3J5IHJlcXVpcmVtZW50cywgY3JlYXRlcyBidWZmZXIgdmlld3MsXG4gICAqIGFuZCBzZXRzIHVwIGFjY2Vzc29ycyBmb3IgZWZmaWNpZW50IEdQVSBkYXRhIGFjY2Vzcy5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsVHlwZU5hbWUgLSBUaGUgbmFtZSBvZiB0aGUgbWF0ZXJpYWwgdHlwZSB0byBhbGxvY2F0ZSBtZW1vcnkgZm9yXG4gICAqIEBwYXJhbSBtYXRlcmlhbE5vZGUgLSBUaGUgbWF0ZXJpYWwgbm9kZSBjb250YWluaW5nIHNlbWFudGljIGluZm9ybWF0aW9uXG4gICAqIEByZXR1cm5zIFdoZXRoZXIgYSBuZXcgQnVmZmVyVmlldyB3YXMgYWxsb2NhdGVkICh0cnVlKSBvciBhbiBleGlzdGluZyBvbmUgd2FzIHJldXNlZCAoZmFsc2UpXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fYWxsb2NhdGVCdWZmZXJWaWV3KFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIG1hdGVyaWFsVHlwZU5hbWU6IHN0cmluZyxcbiAgICBtYXRlcmlhbE5vZGU6IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50LFxuICAgIGluZGV4T2ZCdWZmZXJWaWV3czogSW5kZXhPZkJ1ZmZlclZpZXdzXG4gICk6IGJvb2xlYW4ge1xuICAgIGxldCBuZXdseUFsbG9jYXRlZCA9IGZhbHNlO1xuICAgIC8vIENhbGN1bGF0ZSBhIEJ1ZmZlclZpZXcgc2l6ZSB0byB0YWtlXG4gICAgbGV0IHRvdGFsQnl0ZUxlbmd0aCA9IDA7XG4gICAgY29uc3QgYWxpZ25lZEJ5dGVMZW5ndGhBbmRTZW1hbnRpY0luZm9BcnJheToge1xuICAgICAgYWxpZ25lZEJ5dGU6IG51bWJlcjtcbiAgICAgIHNlbWFudGljSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbztcbiAgICB9W10gPSBbXTtcbiAgICBmb3IgKGNvbnN0IHNlbWFudGljSW5mbyBvZiBtYXRlcmlhbE5vZGUuX3NlbWFudGljc0luZm9BcnJheSkge1xuICAgICAgY29uc3QgYWxpZ25lZEJ5dGVMZW5ndGggPSBjYWxjQWxpZ25lZEJ5dGVMZW5ndGgoc2VtYW50aWNJbmZvKTtcbiAgICAgIGxldCBkYXRhQ291bnQgPSAxO1xuICAgICAgaWYgKCFzZW1hbnRpY0luZm8uc29sb0RhdHVtKSB7XG4gICAgICAgIGRhdGFDb3VudCA9IHRoaXMuX19tYXRlcmlhbENvdW50UGVyQnVmZmVyVmlld01hcC5nZXQobWF0ZXJpYWxUeXBlTmFtZSkhO1xuICAgICAgfVxuXG4gICAgICB0b3RhbEJ5dGVMZW5ndGggKz0gYWxpZ25lZEJ5dGVMZW5ndGggKiBkYXRhQ291bnQ7XG4gICAgICBhbGlnbmVkQnl0ZUxlbmd0aEFuZFNlbWFudGljSW5mb0FycmF5LnB1c2goe1xuICAgICAgICBhbGlnbmVkQnl0ZTogYWxpZ25lZEJ5dGVMZW5ndGgsXG4gICAgICAgIHNlbWFudGljSW5mbzogc2VtYW50aWNJbmZvLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgaWYgKCF0aGlzLl9fYWNjZXNzb3JzLmhhcyhtYXRlcmlhbFR5cGVOYW1lKSkge1xuICAgICAgdGhpcy5fX2FjY2Vzc29ycy5zZXQobWF0ZXJpYWxUeXBlTmFtZSwgbmV3IE1hcCgpKTtcbiAgICB9XG5cbiAgICAvLyB0YWtlIEEgQnVmZmVyIFZpZXcgZnJvbSBHUFVJbnN0YW5jZURhdGEgYnVmZmVyLCBvciByZXVzZSBpdCBpZiBpdCBhbHJlYWR5IGV4aXN0c1xuICAgIGxldCBidWZmZXJWaWV3OiBCdWZmZXJWaWV3IHwgdW5kZWZpbmVkO1xuICAgIGlmICh0aGlzLl9fYnVmZmVyVmlld3MuaGFzKG1hdGVyaWFsVHlwZU5hbWUpKSB7XG4gICAgICBjb25zdCBtYXAgPSB0aGlzLl9fYnVmZmVyVmlld3MuZ2V0KG1hdGVyaWFsVHlwZU5hbWUpITtcbiAgICAgIGJ1ZmZlclZpZXcgPSBtYXAuZ2V0KGluZGV4T2ZCdWZmZXJWaWV3cyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX19idWZmZXJWaWV3cy5zZXQobWF0ZXJpYWxUeXBlTmFtZSwgbmV3IE1hcCgpKTtcbiAgICB9XG4gICAgaWYgKGJ1ZmZlclZpZXcgPT0gbnVsbCkge1xuICAgICAgbGV0IGJ1ZmZlclZpZXdSZXN1bHQ6IFJlc3VsdDxCdWZmZXJWaWV3LCB7ICdCdWZmZXIuYnl0ZUxlbmd0aCc6IEJ5dGU7ICdCdWZmZXIudGFrZW5TaXplSW5CeXRlJzogQnl0ZSB9PjtcbiAgICAgIGxldCByZXF1aXJlQnVmZmVyTGF5ZXJJbmRleCA9IDA7XG4gICAgICBkbyB7XG4gICAgICAgIGNvbnN0IGJ1ZmZlciA9IGVuZ2luZS5tZW1vcnlNYW5hZ2VyLmNyZWF0ZU9yR2V0QnVmZmVyKEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsIHJlcXVpcmVCdWZmZXJMYXllckluZGV4KTtcbiAgICAgICAgYnVmZmVyVmlld1Jlc3VsdCA9IGJ1ZmZlci50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogdG90YWxCeXRlTGVuZ3RoLFxuICAgICAgICAgIGJ5dGVTdHJpZGU6IDAsXG4gICAgICAgIH0pO1xuICAgICAgICBpZiAoYnVmZmVyVmlld1Jlc3VsdC5pc0VycigpKSB7XG4gICAgICAgICAgcmVxdWlyZUJ1ZmZlckxheWVySW5kZXgrKztcbiAgICAgICAgfVxuICAgICAgfSB3aGlsZSAoYnVmZmVyVmlld1Jlc3VsdC5pc0VycigpKTtcbiAgICAgIGJ1ZmZlclZpZXcgPSBidWZmZXJWaWV3UmVzdWx0LmdldCgpO1xuICAgICAgdGhpcy5fX2J1ZmZlclZpZXdzLmdldChtYXRlcmlhbFR5cGVOYW1lKSEuc2V0KGluZGV4T2ZCdWZmZXJWaWV3cywgYnVmZmVyVmlldyk7XG4gICAgICBuZXdseUFsbG9jYXRlZCA9IHRydWU7XG4gICAgICAvLyBidW1wIGJ1ZmZlciB2aWV3IHZlcnNpb24gc28gc2hhZGVycyBwaWNrIHVwIG5ldyBvZmZzZXRzXG4gICAgICBjb25zdCBjdXJyZW50VmVyc2lvbiA9IHRoaXMuX19idWZmZXJWaWV3VmVyc2lvbnMuZ2V0KG1hdGVyaWFsVHlwZU5hbWUpID8/IDA7XG4gICAgICB0aGlzLl9fYnVmZmVyVmlld1ZlcnNpb25zLnNldChtYXRlcmlhbFR5cGVOYW1lLCBjdXJyZW50VmVyc2lvbiArIDEpO1xuICAgIH1cblxuICAgIC8vIFRha2UgQWNjZXNzb3JzIGFuZCByZWdpc3RlciBpdFxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYWxpZ25lZEJ5dGVMZW5ndGhBbmRTZW1hbnRpY0luZm9BcnJheS5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgYWxpZ25lZEJ5dGUgPSBhbGlnbmVkQnl0ZUxlbmd0aEFuZFNlbWFudGljSW5mb0FycmF5W2ldLmFsaWduZWRCeXRlO1xuICAgICAgY29uc3Qgc2VtYW50aWNJbmZvID0gYWxpZ25lZEJ5dGVMZW5ndGhBbmRTZW1hbnRpY0luZm9BcnJheVtpXS5zZW1hbnRpY0luZm87XG5cbiAgICAgIGxldCBjb3VudCA9IDE7XG4gICAgICBpZiAoIXNlbWFudGljSW5mby5zb2xvRGF0dW0pIHtcbiAgICAgICAgY291bnQgPSB0aGlzLl9fbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXdNYXAuZ2V0KG1hdGVyaWFsVHlwZU5hbWUpITtcbiAgICAgIH1cbiAgICAgIGxldCBtYXhBcnJheUxlbmd0aCA9IHNlbWFudGljSW5mby5hcnJheUxlbmd0aDtcbiAgICAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNBcnJheShzZW1hbnRpY0luZm8uY29tcG9zaXRpb25UeXBlKSAmJiBtYXhBcnJheUxlbmd0aCA9PSBudWxsKSB7XG4gICAgICAgIG1heEFycmF5TGVuZ3RoID0gMTAwO1xuICAgICAgfVxuICAgICAgLy8gdGFrZSBhbiBBY2Nlc3NvclxuICAgICAgY29uc3QgYWNjZXNzb3IgPSBidWZmZXJWaWV3IVxuICAgICAgICAudGFrZUFjY2Vzc29yKHtcbiAgICAgICAgICBjb21wb3NpdGlvblR5cGU6IHNlbWFudGljSW5mby5jb21wb3NpdGlvblR5cGUsXG4gICAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgICBjb3VudDogY291bnQsXG4gICAgICAgICAgYnl0ZVN0cmlkZTogYWxpZ25lZEJ5dGUsXG4gICAgICAgICAgYXJyYXlMZW5ndGg6IG1heEFycmF5TGVuZ3RoLFxuICAgICAgICB9KVxuICAgICAgICAudW53cmFwRm9yY2UoKTtcblxuICAgICAgaWYgKHNlbWFudGljSW5mby5zb2xvRGF0dW0pIHtcbiAgICAgICAgY29uc3QgdHlwZWRBcnJheSA9IGFjY2Vzc29yLnRha2VPbmUoKSBhcyBGbG9hdDMyQXJyYXk7XG4gICAgICAgIGxldCBtYXAgPSB0aGlzLl9zb2xvRGF0dW1GaWVsZHMuZ2V0KG1hdGVyaWFsVHlwZU5hbWUpO1xuICAgICAgICBpZiAobWFwID09IG51bGwpIHtcbiAgICAgICAgICBtYXAgPSBuZXcgTWFwKCk7XG4gICAgICAgICAgdGhpcy5fc29sb0RhdHVtRmllbGRzLnNldChtYXRlcmlhbFR5cGVOYW1lLCBtYXApO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQSBzb2xvIGRhdHVtIGlzIG9uZSB2YWx1ZSBmb3IgdGhlIHdob2xlIG1hdGVyaWFsIHR5cGUuIEEgbmV3IGJ1ZmZlciB2aWV3IG11c3Qga2VlcCB0aGUgdmFsdWUgc2V0IHNvIGZhclxuICAgICAgICAvLyAodGhyb3VnaCBhbnkgZWFybGllciB2aWV3KSwgbm90IHJlc2V0IGl0IHRvIHRoZSBpbml0aWFsIHZhbHVlLlxuICAgICAgICBjb25zdCBwcmV2aW91cyA9IG1hcC5nZXQoc2VtYW50aWNJbmZvLnNlbWFudGljKT8udmFsdWU/Ll92IGFzIEFycmF5TGlrZTxudW1iZXI+IHwgdW5kZWZpbmVkO1xuICAgICAgICBjb25zdCB2YWx1ZSA9IE1hdGhDbGFzc1V0aWwuaW5pdFdpdGhGbG9hdDMyQXJyYXkoc2VtYW50aWNJbmZvLmluaXRpYWxWYWx1ZSwgdHlwZWRBcnJheSk7XG4gICAgICAgIGlmIChwcmV2aW91cyAhPSBudWxsKSB7XG4gICAgICAgICAgY29uc3QgbGVuZ3RoID0gTWF0aC5taW4ocHJldmlvdXMubGVuZ3RoLCB0eXBlZEFycmF5Lmxlbmd0aCk7XG4gICAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBsZW5ndGg7IGorKykge1xuICAgICAgICAgICAgdHlwZWRBcnJheVtqXSA9IHByZXZpb3VzW2pdO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBtYXAuc2V0KHNlbWFudGljSW5mby5zZW1hbnRpYywge1xuICAgICAgICAgIGluZm86IHNlbWFudGljSW5mbyxcbiAgICAgICAgICB2YWx1ZSxcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICAvLyBTZXQgYW4gYWNjZXNzb3IgdG8gdGhpcy5fX2FjY2Vzc29yc1xuICAgICAgICBsZXQgcHJvcGVydGllcyA9IHRoaXMuX19hY2Nlc3NvcnMuZ2V0KG1hdGVyaWFsVHlwZU5hbWUpIS5nZXQoaW5kZXhPZkJ1ZmZlclZpZXdzKTtcbiAgICAgICAgaWYgKHByb3BlcnRpZXMgPT0gbnVsbCkge1xuICAgICAgICAgIGNvbnN0IG1hcCA9IG5ldyBNYXAoKTtcbiAgICAgICAgICB0aGlzLl9fYWNjZXNzb3JzLmdldChtYXRlcmlhbFR5cGVOYW1lKSEuc2V0KGluZGV4T2ZCdWZmZXJWaWV3cywgbWFwKTtcbiAgICAgICAgICBwcm9wZXJ0aWVzID0gbWFwO1xuICAgICAgICB9XG4gICAgICAgIHByb3BlcnRpZXMuc2V0KHNlbWFudGljSW5mby5zZW1hbnRpYywgYWNjZXNzb3IpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBuZXdseUFsbG9jYXRlZDtcbiAgfVxuXG4gIF9nZXRNYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyhtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcpOiBDb3VudCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19tYXRlcmlhbENvdW50UGVyQnVmZmVyVmlld01hcC5nZXQobWF0ZXJpYWxUeXBlTmFtZSk7XG4gIH1cblxuICAvKipcbiAgICogUHVibGljIGFjY2Vzc29yIHVzZWQgYnkgZGVidWdnaW5nIHRvb2xzLiBUaGUgbWF0ZXJpYWwgU0lEIHNlbGVjdHMgYSBidWZmZXIgdmlld1xuICAgKiB3aXRoIGBmbG9vcihtYXRlcmlhbFNJRCAvIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3KWAuXG4gICAqL1xuICBnZXRNYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyhtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcpOiBDb3VudCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX2dldE1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3KG1hdGVyaWFsVHlwZU5hbWUpO1xuICB9XG5cbiAgX2dldEJ1ZmZlclZpZXdWZXJzaW9uKG1hdGVyaWFsVHlwZU5hbWU6IHN0cmluZyk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19idWZmZXJWaWV3VmVyc2lvbnMuZ2V0KG1hdGVyaWFsVHlwZU5hbWUpID8/IDA7XG4gIH1cblxuICAvKipcbiAgICogSW52YWxpZGF0ZXMgYWxsIHNoYWRlciBwcm9ncmFtcyBmb3IgYWxsIHJlZ2lzdGVyZWQgbWF0ZXJpYWxzLlxuICAgKiBUaGlzIG1ldGhvZCBpcyB0eXBpY2FsbHkgY2FsbGVkIHdoZW4gZ2xvYmFsIHNoYWRlciBzZXR0aW5ncyBjaGFuZ2VcbiAgICogYW5kIGFsbCBtYXRlcmlhbHMgbmVlZCB0byByZWNvbXBpbGUgdGhlaXIgc2hhZGVycy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfbWFrZVNoYWRlckludmFsaWRhdGVUb0FsbE1hdGVyaWFscygpIHtcbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIHRoaXMuX19tYXRlcmlhbE1hcC52YWx1ZXMoKSkge1xuICAgICAgbWF0ZXJpYWwuZGVyZWYoKT8ubWFrZVNoYWRlcnNJbnZhbGlkYXRlKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEludmFsaWRhdGVzIHNoYWRlciBwcm9ncmFtcyBvbmx5IGZvciBtYXRlcmlhbHMgdGhhdCBhcmUgYWZmZWN0ZWQgYnkgbW9ycGggY2hhbmdlcy5cbiAgICogQWZmZWN0ZWQgbWF0ZXJpYWxzIGFyZSB0aG9zZSB0aGF0IHN1cHBvcnQgbW9ycGhpbmcgYW5kIGFyZSBjdXJyZW50bHkgdXNlZCBieSBwcmltaXRpdmVzXG4gICAqIHdpdGggbW9ycGggdGFyZ2V0cy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfbWFrZVNoYWRlckludmFsaWRhdGVUb01vcnBoTWF0ZXJpYWxzKCkge1xuICAgIGZvciAoY29uc3QgbWF0ZXJpYWxSZWYgb2YgdGhpcy5fX21hdGVyaWFsTWFwLnZhbHVlcygpKSB7XG4gICAgICBjb25zdCBtYXRlcmlhbCA9IG1hdGVyaWFsUmVmLmRlcmVmKCk7XG4gICAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCB8fCBtYXRlcmlhbC5pc01vcnBoaW5nID09PSBmYWxzZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgcHJpbWl0aXZlcyA9IG1hdGVyaWFsLmdldEJlbG9uZ1ByaW1pdGl2ZXMoKTtcbiAgICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIHByaW1pdGl2ZXMudmFsdWVzKCkpIHtcbiAgICAgICAgaWYgKHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICBtYXRlcmlhbC5tYWtlU2hhZGVyc0ludmFsaWRhdGUoKTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19tYWtlU2hhZGVySW52YWxpZGF0ZUZvck1hdGVyaWFsVHlwZShtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcpIHtcbiAgICBjb25zdCBtYXRlcmlhbHMgPSB0aGlzLl9faW5zdGFuY2VzLmdldChtYXRlcmlhbFR5cGVOYW1lKTtcbiAgICBpZiAobWF0ZXJpYWxzID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsUmVmIG9mIG1hdGVyaWFscy52YWx1ZXMoKSkge1xuICAgICAgbWF0ZXJpYWxSZWYuZGVyZWYoKT8ubWFrZVNoYWRlcnNJbnZhbGlkYXRlKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgc3RhdGUgdmVyc2lvbiBmb3IgbWF0ZXJpYWxzIGluIHRoaXMgcmVwb3NpdG9yeS5cbiAgICogVGhpcyB2ZXJzaW9uIGlzIGluY3JlbWVudGVkIHdoZW5ldmVyIGFueSBtYXRlcmlhbCdzIHN0YXRlIGNoYW5nZXMuXG4gICAqIEByZXR1cm5zIFRoZSBjdXJyZW50IHN0YXRlIHZlcnNpb24gbnVtYmVyXG4gICAqL1xuICBnZXQgc3RhdGVWZXJzaW9uKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19zdGF0ZVZlcnNpb247XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc3RhdGUgdmVyc2lvbiB0aGF0IGludmFsaWRhdGVzIEdQVSBiaW5kIGdyb3VwcyBhbmQgcmVuZGVyIGJ1bmRsZXMuXG4gICAqIEByZXR1cm5zIFRoZSBiaW5kaW5nIHN0YXRlIHZlcnNpb24gbnVtYmVyXG4gICAqL1xuICBnZXQgYmluZGluZ1N0YXRlVmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fYmluZGluZ1N0YXRlVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbmNyZW1lbnRzIHRoZSBzdGF0ZSB2ZXJzaW9uIGNvdW50ZXIuXG4gICAqIENhbGxlZCB3aGVuIGEgbWF0ZXJpYWwncyBzdGF0ZSBjaGFuZ2VzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9pbmNyZW1lbnRTdGF0ZVZlcnNpb24oKTogdm9pZCB7XG4gICAgdGhpcy5fX3N0YXRlVmVyc2lvbisrO1xuICB9XG5cbiAgLyoqXG4gICAqIEluY3JlbWVudHMgdGhlIHN0YXRlIHZlcnNpb24gdGhhdCBpbnZhbGlkYXRlcyBXZWJHUFUgYmluZCBncm91cHMgYW5kXG4gICAqIHJlbmRlciBidW5kbGVzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9pbmNyZW1lbnRCaW5kaW5nU3RhdGVWZXJzaW9uKCk6IHZvaWQge1xuICAgIHRoaXMuX19iaW5kaW5nU3RhdGVWZXJzaW9uKys7XG4gIH1cblxuICAvKipcbiAgICogVGhlIHZlcnNpb24gb2YgdGhlIGRyYXcgb3JkZXIgZGVwZW5kZW5jZSBvZiB0aGUgbWF0ZXJpYWxzIChzZWUgYF9pc0RyYXdPcmRlckluZGVwZW5kZW50YCksIG9mIHRoZWlyIGNvbG9yIHdyaXRlXG4gICAqIG1hc2tzIGFuZCBvZiB0aGUgc29ydCBrZXlzIG9mIHRoZSBwcmltaXRpdmVzLiBUaGUgc29ydGVkIGRyYXcgb3JkZXIgb2YgYSByZW5kZXIgcGFzcyBpcyByZXVzZWQgd2hpbGUgaXQgaXNcbiAgICogdW5jaGFuZ2VkLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfZHJhd09yZGVyVmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fZHJhd09yZGVyVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbmNyZW1lbnRzIHRoZSBkcmF3IG9yZGVyIHZlcnNpb24uXG4gICAqIEBpbnRlcm5hbCBDYWxsZWQgYnkge0BsaW5rIE1hdGVyaWFsfSB3aGVuIGl0cyBkZXB0aCBzdGF0ZSBjaGFuZ2VzIHRoZSBvcmRlciBkZXBlbmRlbmNlIG9mIGl0cyBkcmF3cywgYW5kIGJ5XG4gICAqICAgYFByaW1pdGl2ZWAgd2hlbiBpdHMgc29ydCBrZXkgY2hhbmdlc1xuICAgKi9cbiAgX2luY3JlbWVudERyYXdPcmRlclZlcnNpb24oKTogdm9pZCB7XG4gICAgdGhpcy5fX2RyYXdPcmRlclZlcnNpb24rKztcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQVNBLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsNkJBQXVEO0FBQ2hFLFNBQVMscUJBQXFCO0FBRzlCLFNBQVMsVUFBVTtBQUNuQixTQUFTLGNBQWM7QUFJdkIsU0FBUyxnQkFBZ0I7QUFPbEIsSUFBTSxzQkFBTixNQUFNLG9CQUFtQjtBQUFBLEVBQXpCO0FBQ0wsU0FBUUEsS0FBcUQsb0JBQUksSUFBSTtBQUNyRSxTQUFRQyxLQUEwRSxvQkFBSSxJQUFJO0FBQzFGLFNBQVFDLEtBQXFELG9CQUFJLElBQUk7QUFDckUsU0FBUUMsS0FBOEQsb0JBQUksSUFBSTtBQUM5RSxTQUFRQyxLQUE4RSxvQkFBSSxJQUFJO0FBQzlGLFNBQVFDLEtBQWdFLG9CQUFJLElBQUk7QUFDaEYsU0FBUUMsS0FBNEUsb0JBQUksSUFBSTtBQUM1RixTQUFRQyxLQUFrRyxvQkFBSSxJQUFJO0FBRWxIO0FBQUEsU0FBUUMsS0FBc0Qsb0JBQUksSUFBSTtBQUV0RTtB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LElBQ0Y7QUFBQSxFQUNGO0FBQUEsRUFFUWdCLEdBQXNDLGtCQUEwQjtBQXZnQjFFO0FBd2dCSSxVQUFNLFlBQVksS0FBS2YsR0FBWSxJQUFJLGdCQUFnQjtBQUN2RCxRQUFJLGFBQWEsTUFBTTtBQUNyQjtBQUFBLElBQ0Y7QUFFQSxlQUFXLGVBQWUsVUFBVSxPQUFPLEdBQUc7QUFDNUMsd0JBQVksTUFBTSxNQUFsQixtQkFBcUI7QUFBQSxJQUN2QjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxJQUFJLGVBQXVCO0FBQ3pCLFdBQU8sS0FBS1E7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksc0JBQThCO0FBQ2hDLFdBQU8sS0FBS0M7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EseUJBQStCO0FBQzdCLFNBQUtEO0FBQUEsRUFDUDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLGdDQUFzQztBQUNwQyxTQUFLQztBQUFBLEVBQ1A7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLElBQUksb0JBQTRCO0FBQzlCLFdBQU8sS0FBS0M7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsNkJBQW1DO0FBQ2pDLFNBQUtBO0FBQUEsRUFDUDtBQUNGO0FBMWlCYSxvQkEyQklPLEtBQXFCO0FBM0J6QixvQkE0QklKLEtBQXFCO0FBNUIvQixJQUFNLHFCQUFOOyIsCiAgIm5hbWVzIjogWyJfX21hdGVyaWFsTWFwIiwgIl9faW5zdGFuY2VzIiwgIl9fbWF0ZXJpYWxUaWRzIiwgIl9fbWF0ZXJpYWxJbnN0YW5jZUNvdW50T2ZUeXBlIiwgIl9fbWF0ZXJpYWxOb2RlcyIsICJfX21hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3TWFwIiwgIl9fYnVmZmVyVmlld3MiLCAiX19hY2Nlc3NvcnMiLCAiX19idWZmZXJWaWV3VmVyc2lvbnMiLCAiX19zdGF0ZVZlcnNpb24iLCAiX19iaW5kaW5nU3RhdGVWZXJzaW9uIiwgIl9fZHJhd09yZGVyVmVyc2lvbiIsICJfX3JlZ2lzdGVySW5uZXIiLCAiX19hbGxvY2F0ZUJ1ZmZlclZpZXciLCAiX19tYXRlcmlhbFVpZENvdW50IiwgIl9faW5pdGlhbGl6ZU1hdGVyaWFsIiwgIl9fbWFrZVNoYWRlckludmFsaWRhdGVGb3JNYXRlcmlhbFR5cGUiLCAiX19tYXRlcmlhbFR5cGVOYW1lIiwgIl9fbWF0ZXJpYWxUaWRDb3VudCJdCn0K
