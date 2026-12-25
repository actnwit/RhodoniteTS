// src/foundation/materials/core/Material.ts
import { Component } from "../../core/Component.js";
import { RnObject } from "../../core/RnObject.js";
import { AlphaMode } from "../../definitions/AlphaMode.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { AnimatedQuaternion } from "../../math/AnimatedQuaternion.js";
import { AnimatedScalar } from "../../math/AnimatedScalar.js";
import { AnimatedVector2 } from "../../math/AnimatedVector2.js";
import { AnimatedVector3 } from "../../math/AnimatedVector3.js";
import { AnimatedVector4 } from "../../math/AnimatedVector4.js";
import { AnimatedVectorN } from "../../math/AnimatedVectorN.js";
import { MathClassUtil } from "../../math/MathClassUtil.js";
import { Logger } from "../../misc/Logger.js";
import {
  _getDefaultRenderStateBits,
  _isDrawOrderIndependent,
  MaterialRenderState,
  RENDER_STATE_KEY_BITS
} from "./MaterialRenderState.js";
import { assignSamplerBindings } from "./MaterialSamplerAssignment.js";
var colorSpaceWarnings = /* @__PURE__ */ new WeakMap();
function _srgbFormatFlagName(textureParamName) {
  return `${textureParamName}IsSrgbFormat`;
}
function _textureNameForLog(name) {
  if (name.startsWith("data:")) {
    const comma = name.indexOf(",");
    const header = (comma >= 0 ? name.slice(0, comma) : name).slice(0, 64);
    return `${header},...`;
  }
  return name;
}
function warnColorSpaceMismatch(materialTypeName, shaderSemantic, expected, texture) {
  let reported = colorSpaceWarnings.get(texture);
  if (reported == null) {
    reported = /* @__PURE__ */ new Set();
    colorSpaceWarnings.set(texture, reported);
  }
  if (reported.has(shaderSemantic)) {
    return;
  }
  reported.add(shaderSemantic);
  Logger.default.warn(
    `Material '${materialTypeName}': the texture '${_textureNameForLog(texture.name)}' bound to '${shaderSemantic}' has the color space '${texture.colorSpace}', but the parameter expects '${expected}', so it renders with wrong colors or values.`
  );
}
var Material = class extends RnObject {
  /**
   * Creates a new Material instance.
   * @param materialTid - The material type ID
   * @param materialUid - The unique material ID
   * @param materialSid - The material serial ID within the material type
   * @param materialTypeName - The name of the material type
   * @param materialNode - The abstract material content associated with this material
   */
  constructor(engine, materialTid, materialUid, materialSid, materialTypeName, materialNode) {
    super();
    this._allFieldVariables = /* @__PURE__ */ new Map();
    this._autoFieldVariablesOnly = /* @__PURE__ */ new Map();
    this._autoTextureFieldVariablesOnly = /* @__PURE__ */ new Map();
    this._autoUniformFieldVariablesOnly = /* @__PURE__ */ new Map();
    this._allFieldsInfo = /* @__PURE__ */ new Map();
    this.ds = /* @__PURE__ */ new Map();
    // Ids
    this._shaderProgramUidMap = /* @__PURE__ */ new Map();
    // Tracks component buffer layout version per primitive to invalidate shaders when new BufferViews are added
    this._shaderProgramComponentStateVersionMap = /* @__PURE__ */ new Map();
    this.es = -1;
    this.ks = -1;
    // material serial Id in the material type
    // Common Rendering States
    this._r = AlphaMode.Opaque;
    this.$r = false;
    this.Xr = void 0;
    // The key of the default state (the alpha mode Opaque has index 0).
    this.as = _getDefaultRenderStateBits();
    // The interned id of the stencil state (0 without stencil). Kept out of the numeric key, which it would make inexact
    // above 2^53: the ids grow with the distinct stencil states created.
    this.bs = 0;
    // Whether the draws of the material may be reordered (the default state: depth writes, 'less', no stencil).
    this.ls = true;
    // The channels the material writes (bit 0 red to bit 3 alpha), which the draw order also depends on: the multi-draw
    // reorder compares the color write masks of the draws (see _isColorWriteMaskFull).
    this.ms = 15;
    this.Ji = 0;
    // Incremented only when the render pipeline configuration changes (shader
    // program, blend state, cull mode, ...). Uniform value updates do not need a
    // new pipeline, so they must not bump this version.
    this.ns = 0;
    // Incremented only when texture/sampler bindings change. WebGPU bind groups
    // must be recreated for these changes, while uniform updates are written to
    // the storage buffer and leave the bind groups untouched.
    this.Yr = 0;
    this.Zr = /* @__PURE__ */ new Set();
    /**
     * The material type that created this material, when it was created from a material type schema
     * (see `defineMaterialType`). Undefined for the other materials.
     * @internal
     */
    this._materialType = void 0;
    /**
     * Whether the material reads more textures in a shader stage than the device allows (see `defineMaterialType`).
     * Such a material is not drawn (see `isSkipDrawing`).
     * @internal
     */
    this._isOverTextureLimit = false;
    this.fs = void 0;
    this.qs = "";
    this.rs = -1;
    this.cs = void 0;
    this.ss = -1;
    /**
     * The key of the sampler assignment ({@link Material._getSamplerAssignment}) that the WebGPU shader programs of this
     * material were built with. When the bound samplers change it, the programs are rebuilt.
     * @internal
     */
    this._shaderSamplerAssignmentKey = void 0;
    this.is = "";
    this.ts = -1;
    this.c = engine;
    this._materialContent = materialNode;
    this.js = materialTid;
    this.es = materialUid;
    this.ks = materialSid;
    this.Wr = materialTypeName;
  }
  /**
   * Adds a shader define directive that will be included in shader compilation.
   * This will invalidate existing shaders and require recompilation.
   * @param define - The define directive to add (e.g., "USE_NORMAL_MAPPING")
   */
  addShaderDefine(define) {
    this.Zr.add(define);
    this.makeShadersInvalidate();
  }
  /**
   * Removes a shader define directive from the material.
   * This will invalidate existing shaders and require recompilation.
   * @param define - The define directive to remove
   */
  removeShaderDefine(define) {
    this.Zr.delete(define);
    this.makeShadersInvalidate();
  }
  /**
   * Gets all shader define directives currently set on this material.
   * @returns A Set containing all shader defines
   */
  getShaderDefines() {
    return this.Zr;
  }
  /**
   * Checks if a specific shader define directive is set on this material.
   * @param define - The define directive to check for
   * @returns True if the define is set, false otherwise
   */
  isShaderDefine(define) {
    return this.Zr.has(define);
  }
  /**
   * The fixed-function state the material draws with: culling, color write mask, blending, depth writes of blended
   * materials and alpha to coverage. See {@link MaterialRenderState}.
   */
  get renderState() {
    var _a, _b;
    (_b = this[_a = "Xr"]) != null ? _b : this[_a] = new MaterialRenderState(this);
    return this.Xr;
  }
  /**
   * Updates the render state key after a change of the render state, the alpha mode or the translucency.
   * @internal Called by {@link MaterialRenderState}
   */
  _onRenderStateChanged() {
    var _a, _b, _c, _d, _e;
    const key = ((_b = (_a = this.Xr) == null ? void 0 : _a._pack()) != null ? _b : _getDefaultRenderStateBits()) + this._r.index * 2 ** RENDER_STATE_KEY_BITS + (this.$r ? 1 : 0) * 2 ** (RENDER_STATE_KEY_BITS + 2);
    const stencilKeyId = (_d = (_c = this.Xr) == null ? void 0 : _c._stencilKeyId) != null ? _d : 0;
    if (key !== this.as || stencilKeyId !== this.bs) {
      this.as = key;
      this.bs = stencilKeyId;
      this.Ji++;
      this.c.materialRepository._incrementStateVersion();
      this.hs();
      const isDrawOrderIndependent = this.Xr == null || _isDrawOrderIndependent(this.Xr);
      const mask = (_e = this.Xr) == null ? void 0 : _e.colorWriteMask;
      const colorWriteMaskBits = mask == null ? 15 : (mask[0] ? 1 : 0) + (mask[1] ? 2 : 0) + (mask[2] ? 4 : 0) + (mask[3] ? 8 : 0);
      if (isDrawOrderIndependent !== this.ls || colorWriteMaskBits !== this.ms) {
        this.ls = isDrawOrderIndependent;
        this.ms = colorWriteMaskBits;
        this.c.materialRepository._incrementDrawOrderVersion();
      }
    }
  }
  /**
   * A number that identifies the render state of the material (its {@link renderState}, alpha mode and translucency)
   * except the stencil, which {@link _stencilKeyId} identifies: materials with the same keys and the same shader
   * program can share a render pipeline.
   * @internal For the renderers
   */
  get _renderStateKey() {
    return this.as;
  }
  /**
   * The id of the material's stencil state (`renderState.stencil`; 0 for the default state, which uses no stencil).
   * Equal ids are equal states.
   * @internal For the renderers
   */
  get _stencilKeyId() {
    return this.bs;
  }
  hs() {
    this.ns++;
    this.c.materialRepository._incrementBindingStateVersion();
  }
  /**
   * Returns the sampler bindings of the textures of this material (WebGPU bind group 2): textures whose bound
   * samplers sample identically share one, so that the material can read more textures in a shader stage than the
   * device allows samplers. The WGSL declarations and the bind groups both follow it.
   * @internal
   */
  _getSamplerAssignment() {
    var _a;
    if (this.cs != null && this.ss === this.Yr) {
      return this.cs;
    }
    const textures = [];
    for (const [semantic, info] of this._allFieldsInfo) {
      if (CompositionType.isTexture(info.compositionType)) {
        const sampler = (_a = this._allFieldVariables.get(semantic)) == null ? void 0 : _a.value[2];
        textures.push({ semantic, sampler });
      }
    }
    this.cs = assignSamplerBindings(textures);
    this.ss = this.Yr;
    return this.cs;
  }
  /**
   * Signature of the texture/sampler bindings and the true uniforms that are set per
   * material in WebGL2 mode. Materials with the same signature can share one
   * multi-draw batch (their per-draw state differs only in the data texture row).
   * @internal
   */
  _getTextureBindingSignature() {
    var _a, _b, _c, _d, _e;
    if (this.rs === this.Ji) {
      return this.qs;
    }
    let str = "";
    for (const [semantic, field] of this._autoTextureFieldVariablesOnly) {
      const value = field.value;
      str += `${semantic}:${value[0]}:${(_b = (_a = value[1]) == null ? void 0 : _a._textureResourceUid) != null ? _b : -1}:${(_d = (_c = value[2]) == null ? void 0 : _c._samplerResourceUid) != null ? _d : -1};`;
    }
    for (const [semantic, field] of this._autoUniformFieldVariablesOnly) {
      const value = field.value;
      const raw = (_e = value == null ? void 0 : value._v) != null ? _e : value;
      str += `${semantic}:${Array.isArray(raw) || ArrayBuffer.isView(raw) ? Array.from(raw).join(",") : String(raw)};`;
    }
    this.qs = str;
    this.rs = this.Ji;
    return str;
  }
  /**
   * Key of the material state that must be identical for a multi-draw batch:
   * material type, shader semantics variant, shader defines, render state key,
   * texture bindings and true-uniform values.
   * @internal
   */
  _getMultiDrawStateKey() {
    if (this.ts === this.Ji) {
      return this.is;
    }
    this.is = `${this.Wr}|${this._materialContent.getMaterialSemanticsVariantName()}|${[
      ...this.Zr
    ].sort().join(",")}|${this.as}|${this.bs}|${this._getTextureBindingSignature()}`;
    this.ts = this.Ji;
    return this.is;
  }
  ///
  /// Parameter Setters
  ///
  /**
   * Checks if a value is an animated value (implements IAnimatedValue).
   * @param value - The value to check
   * @returns True if the value is an animated value, false otherwise
   */
  _isAnimatedValue(value) {
    return value instanceof AnimatedScalar || value instanceof AnimatedVector2 || value instanceof AnimatedVector3 || value instanceof AnimatedVector4 || value instanceof AnimatedQuaternion || value instanceof AnimatedVectorN;
  }
  /**
   * Writes a parameter value by name, without type checks; nothing happens when the material does not have the
   * parameter.
   * @internal Called from `setParamByName` (for the materials without a schema)
   * @param shaderSemanticName - The parameter
   * @param value - The value (can be static or animated)
   */
  _setParameterValue(shaderSemanticName, value) {
    const info = this._allFieldsInfo.get(shaderSemanticName);
    if (info != null) {
      let valueObj;
      if (info.soloDatum) {
        valueObj = this.c.materialRepository._soloDatumFields.get(this.Wr).get(shaderSemanticName);
      } else {
        valueObj = this._allFieldVariables.get(shaderSemanticName);
      }
      if (this._isAnimatedValue(value)) {
        this.us(valueObj, value);
      } else {
        const updated = MathClassUtil._setForce(valueObj.value, value);
        if (updated) {
          this.Ji++;
          this.c.materialRepository._incrementStateVersion();
        }
      }
    }
  }
  /**
   * Binds an animated value to a parameter: the animated value writes its values into the parameter's memory when it
   * is evaluated. Binding the bound value again records that it changed (the animation system calls it every frame).
   * Only the built-in animated values (`AnimatedScalar`, `AnimatedVector2`, ...) store their values in a math object's
   * `_v`, which the renderers read; the values of another `IAnimatedValue` implementation are copied, not bound.
   * @internal Called from `bindAnimatedValue` and the animation system
   * @param shaderSemanticName - The parameter
   * @param value - The animated value
   * @returns Whether the material has the parameter
   */
  _bindAnimatedValue(shaderSemanticName, value) {
    if (!this._isAnimatedValue(value)) {
      if (!this._allFieldsInfo.has(shaderSemanticName)) {
        return false;
      }
      this._setParameterValue(shaderSemanticName, value);
      return true;
    }
    const info = this._allFieldsInfo.get(shaderSemanticName);
    if (info == null) {
      return false;
    }
    const valueObj = info.soloDatum ? this._getSoloDatumVariable(shaderSemanticName) : this._allFieldVariables.get(shaderSemanticName);
    if (valueObj == null) {
      return false;
    }
    this.us(valueObj, value);
    return true;
  }
  us(valueObj, value) {
    value.setFloat32Array(valueObj.value._v);
    valueObj.value = value;
    this.Ji++;
    this.c.materialRepository._incrementStateVersion();
  }
  /**
   * Binds a texture and a sampler to a texture parameter. It does not change the alpha mode.
   * @internal Called from the typed parameter API (`setParam`, `setParamByName`)
   * @param shaderSemantic - The texture parameter
   * @param texture - The texture to bind
   * @param sampler - The sampler to bind; undefined binds none (WebGL2 then samples with the texture's own settings)
   * @returns Whether the binding changed (false when the parameter does not exist or the binding is the same)
   */
  _setTextureBinding(shaderSemantic, texture, sampler) {
    if (sampler != null && !sampler.created) {
      sampler.create();
    }
    const array = this._allFieldVariables.get(shaderSemantic);
    if (array == null) {
      return false;
    }
    if (array.info.colorSpace != null && texture.colorSpace != null && texture.colorSpace !== array.info.colorSpace) {
      warnColorSpaceMismatch(this.Wr, shaderSemantic, array.info.colorSpace, texture);
    }
    if (array.value[1] === texture && array.value[2] === sampler) {
      return false;
    }
    const previousTexture = array.value[1];
    const shaderVariable = {
      value: [array.value[0], texture, sampler],
      info: array.info
    };
    this._allFieldVariables.set(shaderSemantic, shaderVariable);
    if (!array.info.isInternalSetting) {
      this._autoFieldVariablesOnly.set(shaderSemantic, shaderVariable);
      if (CompositionType.isTexture(array.info.compositionType)) {
        this._autoTextureFieldVariablesOnly.set(shaderSemantic, shaderVariable);
      }
    }
    this.Ji++;
    this.Yr++;
    this.c.materialRepository._incrementStateVersion();
    this.c.materialRepository._incrementBindingStateVersion();
    if (array.info.colorSpace === "srgb") {
      this.vs(shaderSemantic, texture, previousTexture);
    }
    return true;
  }
  /**
   * Sets the flag that tells the shader whether the texture bound to a parameter that expects sRGB data is stored in
   * an sRGB format (decoded by the sampler) or must be decoded by the shader. The flag is set again each time the
   * texture is uploaded (its first upload when it was bound before, or a later upload in another format).
   */
  vs(shaderSemantic, texture, previousTexture) {
    const flagName = _srgbFormatFlagName(shaderSemantic);
    if (!this._allFieldVariables.has(flagName)) {
      return;
    }
    const key = `${this.es}:${shaderSemantic}`;
    if (previousTexture != null && previousTexture !== texture) {
      previousTexture._removeSrgbFormatListener(key);
    }
    this._setParameterValue(flagName, texture.isSrgbFormat ? 1 : 0);
    const materialRef = new WeakRef(this);
    texture._addSrgbFormatListener(key, () => {
      var _a;
      const material = materialRef.deref();
      if (material == null || ((_a = material._allFieldVariables.get(shaderSemantic)) == null ? void 0 : _a.value[1]) !== texture) {
        texture._removeSrgbFormatListener(key);
        return;
      }
      material._setParameterValue(flagName, texture.isSrgbFormat ? 1 : 0);
      material.Yr++;
      material.c.materialRepository._incrementBindingStateVersion();
    });
  }
  /**
   * Records that the value of a non-texture parameter was written in place (into the memory of its value object).
   * Values are not part of the render state, so the pipelines are kept.
   * @internal Called from the typed parameter API (`setParam`)
   */
  _notifyParameterValueChanged() {
    this.Ji++;
    this.c.materialRepository._incrementStateVersion();
  }
  /**
   * Returns the shared variable of a solo datum parameter (one value for every material of the type).
   * @internal
   */
  _getSoloDatumVariable(shaderSemantic) {
    var _a;
    return (_a = this.c.materialRepository._soloDatumFields.get(this.Wr)) == null ? void 0 : _a.get(shaderSemantic);
  }
  /**
   * Returns the engine the material belongs to.
   * @internal
   */
  _getEngine() {
    return this.c;
  }
  /**
   * The typed parameters of a material created from a material type schema (see `defineMaterialType`), or
   * undefined for the other materials. The material type's `create` returns the material with this property typed.
   */
  get params() {
    if (this.fs === void 0 && this._materialType !== void 0) {
      this.fs = this._materialType._createParams(this);
    }
    return this.fs;
  }
  /**
   * Returns the binding of a texture parameter: `[slot, texture, sampler]`, or undefined when the material does not
   * have the parameter.
   * @internal For the renderers, which need the slot
   * @param shaderSemantic - The texture parameter
   */
  _getTextureBinding(shaderSemantic) {
    if (this._allFieldsInfo.has(shaderSemantic)) {
      const array = this._allFieldVariables.get(shaderSemantic);
      return array.value;
    }
    return void 0;
  }
  /**
   * Returns the value object of a parameter (a math object, or the animated value bound to it), or undefined when
   * the material does not have the parameter.
   * @internal For the engine code that needs the value object itself
   * @param shaderSemantic - The parameter
   */
  _getParameterValue(shaderSemantic) {
    var _a, _b;
    const info = this._allFieldsInfo.get(shaderSemantic);
    if (info != null) {
      if (info.soloDatum) {
        return (_a = this.c.materialRepository._soloDatumFields.get(this.Wr).get(shaderSemantic)) == null ? void 0 : _a.value;
      }
      return (_b = this._allFieldVariables.get(shaderSemantic)) == null ? void 0 : _b.value;
    }
    return void 0;
  }
  /**
   * Checks if the shader program is ready for the given primitive.
   * @param primitive - The primitive to check shader readiness for
   * @returns True if the shader program is ready, false otherwise
   */
  isShaderProgramReady(primitive) {
    const primitiveFingerPrint = primitive._getFingerPrint();
    const componentStateVersion = this._shaderProgramComponentStateVersionMap.get(primitiveFingerPrint);
    if (componentStateVersion !== Component.getStateVersion(this.c)) {
      this._shaderProgramUidMap.delete(primitiveFingerPrint);
      this._shaderProgramComponentStateVersionMap.delete(primitiveFingerPrint);
      return false;
    }
    return this._shaderProgramUidMap.has(primitiveFingerPrint);
  }
  /**
   * Gets the shader program UID for the given primitive.
   * @param primitive - The primitive to get the shader program UID for
   * @returns The shader program UID or -1 if not found
   */
  getShaderProgramUid(primitive) {
    var _a;
    const primitiveFingerPrint = primitive._getFingerPrint();
    return (_a = this._shaderProgramUidMap.get(primitiveFingerPrint)) != null ? _a : -1;
  }
  /**
   * Adds a primitive to the list of primitives that belong to this material.
   *
   * The primitive is held weakly: a material that stays reachable (for example a shared material) must not
   * keep the primitives assigned to it, and with them their CPU vertex data, alive after they are destroyed.
   * @internal Called from Primitive class only
   * @param primitive - The primitive to add
   */
  _addBelongPrimitive(primitive) {
    this.ds.set(primitive.primitiveUid, new WeakRef(primitive));
  }
  /**
   * Gets all primitives that belong to this material and are still alive.
   *
   * Entries whose primitive has been collected are pruned while resolving the map.
   * @returns A Map of primitive UIDs to the live Primitive objects
   */
  getBelongPrimitives() {
    const belongPrimitives = /* @__PURE__ */ new Map();
    for (const [primitiveUid, primitiveRef] of this.ds) {
      const primitive = primitiveRef.deref();
      if (primitive != null) {
        belongPrimitives.set(primitiveUid, primitive);
      } else {
        this.ds.delete(primitiveUid);
      }
    }
    return belongPrimitives;
  }
  /**
   * Registers the shader program created for this material and the given primitive.
   * @internal Called from WebGLStrategyWebGL2 and WebGpuStrategyBasic, after the backend's shader program builder
   * (`webgl/WebGLShaderProgramBuilder`, `webgpu/WebGpuShaderProgramBuilder`) created or found the program
   * @param primitive - The primitive the program was created for
   * @param programUid - The shader program
   */
  _registerShaderProgram(primitive, programUid) {
    const primitiveFingerPrint = primitive._getFingerPrint();
    this._shaderProgramUidMap.set(primitiveFingerPrint, programUid);
    this._shaderProgramComponentStateVersionMap.set(primitiveFingerPrint, Component.getStateVersion(this.c));
    this.c.materialRepository._incrementStateVersion();
  }
  /**
   * Gets shader property strings for vertex and pixel shaders.
   * @internal
   * @param propertySetter - Function to set shader properties
   * @returns Object containing vertex and pixel property strings
   */
  _getProperties(engine, propertySetterOfGlobalDataRepository, propertySetterOfMaterial) {
    let vertexPropertiesStr = "";
    let pixelPropertiesStr = "";
    this._allFieldsInfo.forEach((info) => {
      if (info.stage === ShaderType.VertexShader || info.stage === ShaderType.VertexAndPixelShader) {
        vertexPropertiesStr += propertySetterOfMaterial(engine, this.Wr, info);
      }
      if (info.stage === ShaderType.PixelShader || info.stage === ShaderType.VertexAndPixelShader) {
        pixelPropertiesStr += propertySetterOfMaterial(engine, this.Wr, info);
      }
    });
    const globalDataRepository = engine.globalDataRepository;
    [vertexPropertiesStr, pixelPropertiesStr] = globalDataRepository._addPropertiesStr(
      vertexPropertiesStr,
      pixelPropertiesStr,
      propertySetterOfGlobalDataRepository
    );
    return { vertexPropertiesStr, pixelPropertiesStr };
  }
  // setMaterialNode(materialNode: AbstractMaterialNode) {
  //   this.__materialNode = materialNode;
  // }
  ///
  /// Getters
  ///
  /**
   * Checks if the material is in blend mode.
   * @returns True if alpha mode is Blend, false otherwise
   */
  isBlend() {
    if (this.alphaMode === AlphaMode.Blend) {
      return true;
    }
    return false;
  }
  /**
   * Whether the render queue of this material may write depth: a blended material writes depth only with
   * `renderState.depthWriteWhenBlend`. The render queues apply it by their order; buffer-less draws, which have no
   * queue, ask this.
   * @internal
   */
  _isQueueDepthWritable() {
    return this.alphaMode !== AlphaMode.Blend || this.renderState.depthWriteWhenBlend;
  }
  /**
   * Checks if the material is translucent but not in blend mode.
   * @returns True if alpha mode is Opaque or Mask and the material is translucent
   */
  isTranslucentOpaque() {
    if (this.alphaMode !== AlphaMode.Blend && this.isTranslucent) {
      return true;
    }
    return false;
  }
  /**
   * Checks if the material is either in blend mode or translucent.
   * @returns True if in blend mode or translucent, false otherwise
   */
  isBlendOrTranslucent() {
    if (this.alphaMode === AlphaMode.Blend || this.isTranslucent) {
      return true;
    }
    return false;
  }
  /**
   * Checks if the material is in opaque mode.
   * @returns True if alpha mode is Opaque, false otherwise
   */
  isOpaque() {
    return this.alphaMode === AlphaMode.Opaque;
  }
  /**
   * Checks if the material is in mask mode.
   * @returns True if alpha mode is Mask, false otherwise
   */
  isMask() {
    return this.alphaMode === AlphaMode.Mask;
  }
  /**
   * Gets the material type ID.
   * @returns The material type ID
   */
  get materialTID() {
    return this.js;
  }
  /**
   * Gets an array of all field information for this material.
   * @returns Array of shader semantics information
   */
  get fieldsInfoArray() {
    return Array.from(this._allFieldsInfo.values());
  }
  /**
   * Gets the current alpha mode of the material.
   * @returns The alpha mode
   */
  get alphaMode() {
    return this._r;
  }
  /**
   * Sets the alpha mode of the material.
   * This will invalidate shaders and update the render state key.
   * @param mode - The alpha mode to set
   */
  set alphaMode(mode) {
    if (mode === this._r) {
      return;
    }
    this._r = mode;
    this._onRenderStateChanged();
    this.makeShadersInvalidate();
  }
  /**
   * Whether the material is translucent (`KHR_materials_transmission`): it is drawn after the opaque materials and
   * reads the back buffer.
   */
  get isTranslucent() {
    return this.$r;
  }
  set isTranslucent(value) {
    if (value !== this.$r) {
      this.$r = value;
      this._onRenderStateChanged();
    }
  }
  /**
   * Gets the unique material ID.
   * @returns The material UID
   */
  get materialUID() {
    return this.es;
  }
  /**
   * Gets the material serial ID within the material type.
   * @returns The material SID
   */
  get materialSID() {
    return this.ks;
  }
  /**
   * Checks if this material supports skinning.
   * @returns True if skinning is supported, false otherwise
   */
  get isSkinning() {
    return this._materialContent.isSkinning;
  }
  /**
   * Checks if this material supports morphing.
   * @returns True if morphing is supported, false otherwise
   */
  get isMorphing() {
    return this._materialContent.isMorphing;
  }
  /**
   * Checks if this material supports lighting.
   * @returns True if lighting is supported, false otherwise
   */
  get isLighting() {
    return this._materialContent.isLighting;
  }
  /**
   * Gets the material type name.
   * This includes the full type name with variation identifier for internal use.
   * @returns The material type name
   */
  get materialTypeName() {
    return this.Wr;
  }
  /**
   * Gets the base material name without variation identifier.
   * This is the human-readable material type name (e.g., "PbrUber", "ClassicUber").
   * @returns The base material name
   */
  get baseMaterialName() {
    return this._materialContent.getBaseMaterialName();
  }
  /**
   * Gets the material variation identifier.
   * This represents the parameter variation part of the material type.
   * @returns The variation identifier string
   */
  get materialVariationIdentifier() {
    return this._materialContent.getMaterialVariationIdentifier();
  }
  /**
   * Gets the current state version of this material.
   * This is incremented whenever the material's state changes.
   * @returns The state version number
   */
  get stateVersion() {
    return this.Ji;
  }
  /**
   * Invalidates all shader programs associated with this material.
   * This forces shader recompilation on the next render.
   */
  makeShadersInvalidate() {
    this._shaderProgramUidMap.clear();
    this._shaderProgramComponentStateVersionMap.clear();
    this.Ji++;
    this.hs();
    this.c.materialRepository._incrementStateVersion();
  }
  updateStateVersion() {
    this.Ji++;
    this.hs();
    this.c.materialRepository._incrementStateVersion();
  }
  /**
   * Gets the version that is bumped only when the render pipeline
   * configuration changes (shader program, blend state, cull mode, ...).
   * Uniform parameter updates do not affect this version.
   * @returns The pipeline state version number
   */
  get pipelineStateVersion() {
    return this.ns;
  }
  /**
   * Gets the version that is bumped only when texture or sampler bindings
   * change. Used to invalidate WebGPU bind groups and render bundles.
   * @returns The texture binding state version number
   */
  get textureStateVersion() {
    return this.Yr;
  }
  /**
   * Gets the shader node JSON data for node-based materials.
   * This is used by RHODONITE_materials_node extension.
   * @returns The shader node JSON data, or undefined if not a node-based material
   */
  get shaderNodeJson() {
    return this.gs;
  }
  /**
   * Sets the shader node JSON data for node-based materials.
   * This marks the material as a node-based custom shader material.
   * @param json - The shader node JSON data
   */
  set shaderNodeJson(json) {
    this.gs = json;
  }
  /**
   * Gets the uniform values for node-based materials.
   * @returns The uniform values object, or undefined if not set
   */
  get shaderNodeUniforms() {
    return this.os;
  }
  /**
   * Sets the uniform values for node-based materials.
   * @param uniforms - The uniform values object
   */
  set shaderNodeUniforms(uniforms) {
    this.os = uniforms;
  }
  /**
   * Checks if this material is a node-based custom shader material.
   * @returns True if this is a node-based material (has shaderNodeJson set)
   */
  get isNodeBasedMaterial() {
    return this.gs != null;
  }
  /**
   * Gets the shader node file name for export.
   * This is used to specify the .rmn file name in the RHODONITE_materials_node extension.
   * @returns The shader node file name, or undefined if not set
   */
  get shaderNodeFileName() {
    return this.ps;
  }
  /**
   * Sets the shader node file name for export.
   * @param fileName - The .rmn file name to use in the RHODONITE_materials_node extension
   */
  set shaderNodeFileName(fileName) {
    this.ps = fileName;
  }
};
export {
  Material,
  _srgbFormatFlagName,
  _textureNameForLog
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHtcbiAgQ0dBUElSZXNvdXJjZUhhbmRsZSxcbiAgSW5kZXgsXG4gIE1hdGVyaWFsU0lELFxuICBNYXRlcmlhbFRJRCxcbiAgTWF0ZXJpYWxVSUQsXG4gIFByaW1pdGl2ZVVJRCxcbn0gZnJvbSAnLi4vLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29yZS9Db21wb25lbnQnO1xuaW1wb3J0IHsgUm5PYmplY3QgfSBmcm9tICcuLi8uLi9jb3JlL1JuT2JqZWN0JztcbmltcG9ydCB0eXBlIHsgU2hhZGVyU2VtYW50aWNzSW5mbyB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zJztcbmltcG9ydCB7IEFscGhhTW9kZSwgdHlwZSBBbHBoYU1vZGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQWxwaGFNb2RlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgdHlwZSB7XG4gIGdldFNoYWRlclByb3BlcnR5RnVuY09mR2xvYmFsRGF0YVJlcG9zaXRvcnksXG4gIGdldFNoYWRlclByb3BlcnR5RnVuY09mTWF0ZXJpYWwsXG4gIFNoYWRlclNlbWFudGljc05hbWUsXG59IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljcyc7XG5pbXBvcnQgeyBTaGFkZXJUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgdHlwZSB7IFRleHR1cmVDb2xvclNwYWNlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvVGV4dHVyZUNvbG9yU3BhY2UnO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHsgQW5pbWF0ZWRRdWF0ZXJuaW9uIH0gZnJvbSAnLi4vLi4vbWF0aC9BbmltYXRlZFF1YXRlcm5pb24nO1xuaW1wb3J0IHsgQW5pbWF0ZWRTY2FsYXIgfSBmcm9tICcuLi8uLi9tYXRoL0FuaW1hdGVkU2NhbGFyJztcbmltcG9ydCB7IEFuaW1hdGVkVmVjdG9yMiB9IGZyb20gJy4uLy4uL21hdGgvQW5pbWF0ZWRWZWN0b3IyJztcbmltcG9ydCB7IEFuaW1hdGVkVmVjdG9yMyB9IGZyb20gJy4uLy4uL21hdGgvQW5pbWF0ZWRWZWN0b3IzJztcbmltcG9ydCB7IEFuaW1hdGVkVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvQW5pbWF0ZWRWZWN0b3I0JztcbmltcG9ydCB7IEFuaW1hdGVkVmVjdG9yTiB9IGZyb20gJy4uLy4uL21hdGgvQW5pbWF0ZWRWZWN0b3JOJztcbmltcG9ydCB0eXBlIHsgSUFuaW1hdGVkVmFsdWUgfSBmcm9tICcuLi8uLi9tYXRoL0lBbmltYXRlZFZhbHVlJztcbmltcG9ydCB7IE1hdGhDbGFzc1V0aWwgfSBmcm9tICcuLi8uLi9tYXRoL01hdGhDbGFzc1V0aWwnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvQWJzdHJhY3RUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgU2FtcGxlciB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbFR5cGVTY2hlbWEgfSBmcm9tICcuLi9zY2hlbWEvZGVmaW5lTWF0ZXJpYWxUeXBlJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQgfSBmcm9tICcuL0Fic3RyYWN0TWF0ZXJpYWxDb250ZW50JztcbmltcG9ydCB7XG4gIF9nZXREZWZhdWx0UmVuZGVyU3RhdGVCaXRzLFxuICBfaXNEcmF3T3JkZXJJbmRlcGVuZGVudCxcbiAgTWF0ZXJpYWxSZW5kZXJTdGF0ZSxcbiAgUkVOREVSX1NUQVRFX0tFWV9CSVRTLFxufSBmcm9tICcuL01hdGVyaWFsUmVuZGVyU3RhdGUnO1xuaW1wb3J0IHsgYXNzaWduU2FtcGxlckJpbmRpbmdzLCB0eXBlIFNhbXBsZXJBc3NpZ25tZW50IH0gZnJvbSAnLi9NYXRlcmlhbFNhbXBsZXJBc3NpZ25tZW50JztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWxUeXBlTmFtZSwgU2hhZGVyVmFyaWFibGUgfSBmcm9tICcuL01hdGVyaWFsVHlwZXMnO1xuXG50eXBlIFByaW1pdGl2ZUZpbmdlclByaW50ID0gc3RyaW5nO1xuXG4vKiogVGhlIHRleHR1cmUgcGFyYW1ldGVycyBlYWNoIHRleHR1cmUgaGFzIGJlZW4gcmVwb3J0ZWQgZm9yLCBzbyB0aGF0IGEgbWlzbWF0Y2ggaXMgcmVwb3J0ZWQgb25jZS4gKi9cbmNvbnN0IGNvbG9yU3BhY2VXYXJuaW5ncyA9IG5ldyBXZWFrTWFwPEFic3RyYWN0VGV4dHVyZSwgU2V0PFNoYWRlclNlbWFudGljc05hbWU+PigpO1xuXG4vKipcbiAqIFJldHVybnMgdGhlIG5hbWUgb2YgdGhlIGhpZGRlbiBmbGFnIHBhcmFtZXRlciB0aGF0IHJlY29yZHMgd2hldGhlciB0aGUgdGV4dHVyZSBib3VuZCB0byBhIHRleHR1cmUgcGFyYW1ldGVyIHRoYXRcbiAqIGV4cGVjdHMgc1JHQiBkYXRhIGlzIHN0b3JlZCBpbiBhbiBzUkdCIGZvcm1hdCwgc28gdGhhdCB0aGUgc2hhZGVyIGRlY29kZXMgaXQgb25seSB3aGVuIGl0IGlzIG5vdC5cbiAqIEBpbnRlcm5hbFxuICovXG5leHBvcnQgZnVuY3Rpb24gX3NyZ2JGb3JtYXRGbGFnTmFtZSh0ZXh0dXJlUGFyYW1OYW1lOiBzdHJpbmcpOiBzdHJpbmcge1xuICByZXR1cm4gYCR7dGV4dHVyZVBhcmFtTmFtZX1Jc1NyZ2JGb3JtYXRgO1xufVxuXG4vKipcbiAqIFNob3J0ZW5zIGEgdGV4dHVyZSBuYW1lIGZvciBhIGxvZyBtZXNzYWdlLiBUaGUgZ2xURiBpbXBvcnRlciBuYW1lcyBhIHRleHR1cmUgYWZ0ZXIgaXRzIGltYWdlIFVSSSwgd2hpY2ggZm9yIGFuXG4gKiBlbWJlZGRlZCBpbWFnZSBpcyBhIGRhdGEgVVJJIGhvbGRpbmcgdGhlIHdob2xlIGVuY29kZWQgaW1hZ2U6IG9ubHkgaXRzIG1lZGlhIHR5cGUgaXMga2VwdC5cbiAqIEBpbnRlcm5hbCBFeHBvcnRlZCBmb3IgdGVzdHNcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIF90ZXh0dXJlTmFtZUZvckxvZyhuYW1lOiBzdHJpbmcpOiBzdHJpbmcge1xuICBpZiAobmFtZS5zdGFydHNXaXRoKCdkYXRhOicpKSB7XG4gICAgY29uc3QgY29tbWEgPSBuYW1lLmluZGV4T2YoJywnKTtcbiAgICBjb25zdCBoZWFkZXIgPSAoY29tbWEgPj0gMCA/IG5hbWUuc2xpY2UoMCwgY29tbWEpIDogbmFtZSkuc2xpY2UoMCwgNjQpO1xuICAgIHJldHVybiBgJHtoZWFkZXJ9LC4uLmA7XG4gIH1cbiAgcmV0dXJuIG5hbWU7XG59XG5cbi8qKlxuICogV2FybnMgdGhhdCBhIHRleHR1cmUgc3RvcmVkIGluIG9uZSBjb2xvciBzcGFjZSBpcyBib3VuZCB0byBhIHRleHR1cmUgcGFyYW1ldGVyIHdob3NlIHNoYWRlciBleHBlY3RzIHRoZSBvdGhlciBvbmUuXG4gKiBSZXBvcnRlZCBvbmNlIHBlciB0ZXh0dXJlIGFuZCBwYXJhbWV0ZXIgbmFtZSwgc2luY2UgYSBtb2RlbCB1c3VhbGx5IGJpbmRzIHRoZSBzYW1lIHRleHR1cmUgdG8gbWFueSBtYXRlcmlhbHMuXG4gKi9cbmZ1bmN0aW9uIHdhcm5Db2xvclNwYWNlTWlzbWF0Y2goXG4gIG1hdGVyaWFsVHlwZU5hbWU6IE1hdGVyaWFsVHlwZU5hbWUsXG4gIHNoYWRlclNlbWFudGljOiBTaGFkZXJTZW1hbnRpY3NOYW1lLFxuICBleHBlY3RlZDogVGV4dHVyZUNvbG9yU3BhY2UsXG4gIHRleHR1cmU6IEFic3RyYWN0VGV4dHVyZVxuKSB7XG4gIGxldCByZXBvcnRlZCA9IGNvbG9yU3BhY2VXYXJuaW5ncy5nZXQodGV4dHVyZSk7XG4gIGlmIChyZXBvcnRlZCA9PSBudWxsKSB7XG4gICAgcmVwb3J0ZWQgPSBuZXcgU2V0KCk7XG4gICAgY29sb3JTcGFjZVdhcm5pbmdzLnNldCh0ZXh0dXJlLCByZXBvcnRlZCk7XG4gIH1cbiAgaWYgKHJlcG9ydGVkLmhhcyhzaGFkZXJTZW1hbnRpYykpIHtcbiAgICByZXR1cm47XG4gIH1cbiAgcmVwb3J0ZWQuYWRkKHNoYWRlclNlbWFudGljKTtcbiAgTG9nZ2VyLmRlZmF1bHQud2FybihcbiAgICBgTWF0ZXJpYWwgJyR7bWF0ZXJpYWxUeXBlTmFtZX0nOiB0aGUgdGV4dHVyZSAnJHtfdGV4dHVyZU5hbWVGb3JMb2codGV4dHVyZS5uYW1lKX0nIGJvdW5kIHRvICcke3NoYWRlclNlbWFudGljfScgaGFzIHRoZSBjb2xvciBzcGFjZSAnJHt0ZXh0dXJlLmNvbG9yU3BhY2V9JywgYnV0IHRoZSBwYXJhbWV0ZXIgZXhwZWN0cyAnJHtleHBlY3RlZH0nLCBzbyBpdCByZW5kZXJzIHdpdGggd3JvbmcgY29sb3JzIG9yIHZhbHVlcy5gXG4gICk7XG59XG5cbi8qKlxuICogV2hhdCBhIG1hdGVyaWFsIGtlZXBzIG9mIHRoZSBtYXRlcmlhbCB0eXBlIHNjaGVtYSB0aGF0IGNyZWF0ZWQgaXQgKHNlZSBgZGVmaW5lTWF0ZXJpYWxUeXBlYCkuXG4gKiBAaW50ZXJuYWxcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBNYXRlcmlhbFR5cGVSdW50aW1lIHtcbiAgLyoqIFRoZSBuYW1lIG9mIHRoZSBtYXRlcmlhbCB0eXBlLiAqL1xuICByZWFkb25seSBuYW1lOiBzdHJpbmc7XG4gIC8qKiBUaGUgZGVjbGFyYXRpb24gb2YgdGhlIG1hdGVyaWFsIHR5cGUgKGUuZy4gZm9yIGl0cyBnbFRGIGJpbmRpbmdzKS4gKi9cbiAgcmVhZG9ubHkgc2NoZW1hOiBNYXRlcmlhbFR5cGVTY2hlbWE7XG4gIC8qKiBDcmVhdGVzIHRoZSB0eXBlZCBwYXJhbWV0ZXIgb2JqZWN0IChgbWF0ZXJpYWwucGFyYW1zYCkgb2YgYSBtYXRlcmlhbCBvZiB0aGlzIHR5cGUuICovXG4gIF9jcmVhdGVQYXJhbXMobWF0ZXJpYWw6IE1hdGVyaWFsKTogb2JqZWN0O1xuICAvKiogUmV0dXJucyB0aGUgaGFuZGxlIG9mIGFuIGFwcGxpY2F0aW9uLXNldCBwYXJhbWV0ZXIgb2YgdGhpcyB0eXBlIGJ5IGl0cyBuYW1lLiAqL1xuICBfZ2V0SGFuZGxlKG5hbWU6IHN0cmluZyk6IHsgcmVhZG9ubHkgbmFtZTogc3RyaW5nOyByZWFkb25seSBraW5kOiBzdHJpbmc7IHJlYWRvbmx5IGluZGV4OiBudW1iZXIgfSB8IHVuZGVmaW5lZDtcbiAgLyoqIFJldHVybnMgdGhlIHBhcmFtZXRlcnMgb2YgYSB0ZXh0dXJlJ3MgZ2xURiBgdGV4dHVyZUluZm9gLCBvciB1bmRlZmluZWQgd2hlbiB0aGUgdGV4dHVyZSBkZWNsYXJlcyBub25lLiAqL1xuICBfZ2V0VGV4dHVyZUluZm8obmFtZTogc3RyaW5nKTogVGV4dHVyZUluZm9QYXJhbU5hbWVzIHwgdW5kZWZpbmVkO1xufVxuXG4vKiogVGhlIHBhcmFtZXRlcnMgdGhhdCBob2xkIGEgdGV4dHVyZSdzIGdsVEYgYHRleHR1cmVJbmZvYCAoc2VlIGB0ZXh0dXJlSW5mb2AgaW4gYFRleHR1cmVQYXJhbU9wdGlvbnNgKS4gKi9cbmV4cG9ydCB0eXBlIFRleHR1cmVJbmZvUGFyYW1OYW1lcyA9IHtcbiAgcmVhZG9ubHkgdGV4dHVyZTogc3RyaW5nO1xuICByZWFkb25seSB0ZXhDb29yZDogc3RyaW5nO1xuICByZWFkb25seSBzY2FsZTogc3RyaW5nO1xuICByZWFkb25seSBvZmZzZXQ6IHN0cmluZztcbiAgcmVhZG9ubHkgcm90YXRpb246IHN0cmluZztcbn07XG5cbi8qKlxuICogVGhlIE1hdGVyaWFsIGNsYXNzIHJlcHJlc2VudHMgYSBtYXRlcmlhbCBkZWZpbml0aW9uIGZvciAzRCByZW5kZXJpbmcgaW4gdGhlIFJob2Rvbml0ZSBlbmdpbmUuXG4gKlxuICogQSBtYXRlcmlhbCBkZWZpbmVzIGhvdyBhIDNEIG9iamVjdCdzIHN1cmZhY2UgYXBwZWFycyB3aGVuIHJlbmRlcmVkLCBpbmNsdWRpbmc6XG4gKiAtIFNoYWRlciBwcm9ncmFtcyBhbmQgdGhlaXIgcGFyYW1ldGVyc1xuICogLSBUZXh0dXJlIGJpbmRpbmdzIGFuZCBzYW1wbGluZyBjb25maWd1cmF0aW9uc1xuICogLSBCbGVuZGluZyBhbmQgdHJhbnNwYXJlbmN5IHNldHRpbmdzXG4gKiAtIFJlbmRlcmluZyBzdGF0ZSBjb25maWd1cmF0aW9uIChjdWxsaW5nLCBkZXB0aCB0ZXN0aW5nLCBldGMuKVxuICpcbiAqICMjIEtleSBGZWF0dXJlczpcbiAqIC0gKipTaGFkZXIgTWFuYWdlbWVudCoqOiBBdXRvbWF0aWNhbGx5IGNvbXBpbGVzIGFuZCBjYWNoZXMgc2hhZGVyIHByb2dyYW1zIHBlciBwcmltaXRpdmVcbiAqIC0gKipQYXJhbWV0ZXIgQmluZGluZyoqOiBTdXBwb3J0cyBib3RoIHN0YXRpYyBhbmQgYW5pbWF0ZWQgc2hhZGVyIHBhcmFtZXRlcnNcbiAqIC0gKipUZXh0dXJlIEhhbmRsaW5nKio6IE1hbmFnZXMgdGV4dHVyZSBiaW5kaW5ncyB3aXRoIGN1c3RvbWl6YWJsZSBzYW1wbGVyc1xuICogLSAqKkJsZW5kaW5nIENvbnRyb2wqKjogRmluZS1ncmFpbmVkIGNvbnRyb2wgb3ZlciBhbHBoYSBibGVuZGluZyBvcGVyYXRpb25zXG4gKiAtICoqTXVsdGktQVBJIFN1cHBvcnQqKjogQ29tcGF0aWJsZSB3aXRoIGJvdGggV2ViR0wgYW5kIFdlYkdQVSByZW5kZXJpbmcgYmFja2VuZHNcbiAqIC0gKipQZXJmb3JtYW5jZSBPcHRpbWl6YXRpb24qKjogQSBudW1lcmljIHJlbmRlciBzdGF0ZSBrZXkgYW5kIHN0YXRlIHZlcnNpb25pbmdcbiAqXG4gKiAjIyBNYXRlcmlhbCBUeXBlczpcbiAqIE1hdGVyaWFscyBhcmUgY2F0ZWdvcml6ZWQgYnkgdHlwZSAoZS5nLiwgUEJSLCBQaG9uZywgQ3VzdG9tKSBhbmQgY2FuIHN1cHBvcnQ6XG4gKiAtIFNraW5uaW5nIGFuaW1hdGlvbnMgZm9yIHNrZWxldGFsIG1lc2hlc1xuICogLSBNb3JwaGluZyBhbmltYXRpb25zIGZvciB2ZXJ0ZXgtYmFzZWQgZGVmb3JtYXRpb25zXG4gKiAtIExpZ2h0aW5nIGNhbGN1bGF0aW9ucyB3aXRoIHZhcmlvdXMgbW9kZWxzXG4gKlxuICogIyMgVXNhZ2UgRXhhbXBsZXM6XG4gKiBgYGB0eXBlc2NyaXB0XG4gKiAvLyBTZXQgYSBwYXJhbWV0ZXIgb2YgYSB0eXBlZCBtYXRlcmlhbCAoZS5nLiBjcmVhdGVkIGJ5IGBQYnJVYmVyLmNyZWF0ZWAgb3IgYGNyZWF0ZVBiclViZXJNYXRlcmlhbGApXG4gKiBtYXRlcmlhbC5wYXJhbXMuYmFzZUNvbG9yRmFjdG9yID0gWzEuMCwgMC41LCAwLjAsIDEuMF07XG4gKlxuICogLy8gU2V0IGEgcGFyYW1ldGVyIG9mIGEgbWF0ZXJpYWwgb2YgYW4gdW5rbm93biB0eXBlLCBieSBuYW1lXG4gKiBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2Jhc2VDb2xvckZhY3RvcicsIFsxLjAsIDAuNSwgMC4wLCAxLjBdKTtcbiAqXG4gKiAvLyBBc3NpZ24gYSB0ZXh0dXJlIHdpdGggYSBjdXN0b20gc2FtcGxlciAoYmluZGluZyBhIHRleHR1cmUgbmV2ZXIgY2hhbmdlcyB0aGUgYWxwaGEgbW9kZSlcbiAqIGNvbnN0IHNhbXBsZXIgPSBuZXcgU2FtcGxlcihlbmdpbmUsIHsgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhciwgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhciB9KTtcbiAqIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAnYmFzZUNvbG9yVGV4dHVyZScsIHsgdGV4dHVyZSwgc2FtcGxlciB9KTtcbiAqXG4gKiAvLyBDb25maWd1cmUgYmxlbmRpbmcgZm9yIHRyYW5zcGFyZW5jeSwgYW5kIGRyYXcgYm90aCBmYWNlc1xuICogbWF0ZXJpYWwuYWxwaGFNb2RlID0gQWxwaGFNb2RlLkJsZW5kO1xuICogbWF0ZXJpYWwucmVuZGVyU3RhdGUuYmxlbmRDb2xvciA9IHsgc3JjRmFjdG9yOiBCbGVuZC5TcmNBbHBoYSwgZHN0RmFjdG9yOiBCbGVuZC5PbmVNaW51c1NyY0FscGhhIH07XG4gKiBtYXRlcmlhbC5yZW5kZXJTdGF0ZS5jdWxsTW9kZSA9ICdub25lJztcbiAqIGBgYFxuICpcbiAqICMjIFN0YXRlIE1hbmFnZW1lbnQ6XG4gKiBUaGUgbWF0ZXJpYWwgbWFpbnRhaW5zIGludGVybmFsIHN0YXRlIHZlcnNpb25pbmcgZm9yIGVmZmljaWVudCBjaGFuZ2UgZGV0ZWN0aW9uXG4gKiBhbmQgc2hhZGVyIHByb2dyYW0gaW52YWxpZGF0aW9uIHdoZW4gcGFyYW1ldGVycyBjaGFuZ2UuXG4gKlxuICogQHNlZSB7QGxpbmsgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnR9IGZvciBtYXRlcmlhbC1zcGVjaWZpYyBpbXBsZW1lbnRhdGlvbnNcbiAqIEBzZWUge0BsaW5rIEFscGhhTW9kZX0gZm9yIHRyYW5zcGFyZW5jeSBjb25maWd1cmF0aW9uIG9wdGlvbnNcbiAqIEBzZWUge0BsaW5rIFByaW1pdGl2ZX0gZm9yIGdlb21ldHJ5IHRoYXQgdXNlcyBtYXRlcmlhbHNcbiAqL1xuZXhwb3J0IGNsYXNzIE1hdGVyaWFsIGV4dGVuZHMgUm5PYmplY3Qge1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG4gIC8vIEludGVybmFsIFJlc291cmNlc1xuICBfX21hdGVyaWFsVHlwZU5hbWU6IE1hdGVyaWFsVHlwZU5hbWU7XG4gIF9tYXRlcmlhbENvbnRlbnQ6IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50O1xuICBfYWxsRmllbGRWYXJpYWJsZXM6IE1hcDxTaGFkZXJTZW1hbnRpY3NOYW1lLCBTaGFkZXJWYXJpYWJsZT4gPSBuZXcgTWFwKCk7XG4gIF9hdXRvRmllbGRWYXJpYWJsZXNPbmx5OiBNYXA8U2hhZGVyU2VtYW50aWNzTmFtZSwgU2hhZGVyVmFyaWFibGU+ID0gbmV3IE1hcCgpO1xuICBfYXV0b1RleHR1cmVGaWVsZFZhcmlhYmxlc09ubHk6IE1hcDxTaGFkZXJTZW1hbnRpY3NOYW1lLCBTaGFkZXJWYXJpYWJsZT4gPSBuZXcgTWFwKCk7XG4gIF9hdXRvVW5pZm9ybUZpZWxkVmFyaWFibGVzT25seTogTWFwPFNoYWRlclNlbWFudGljc05hbWUsIFNoYWRlclZhcmlhYmxlPiA9IG5ldyBNYXAoKTtcbiAgX2FsbEZpZWxkc0luZm86IE1hcDxTaGFkZXJTZW1hbnRpY3NOYW1lLCBTaGFkZXJTZW1hbnRpY3NJbmZvPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX2JlbG9uZ1ByaW1pdGl2ZXM6IE1hcDxQcmltaXRpdmVVSUQsIFdlYWtSZWY8UHJpbWl0aXZlPj4gPSBuZXcgTWFwKCk7XG5cbiAgLy8gSWRzXG4gIHByaXZhdGUgX3NoYWRlclByb2dyYW1VaWRNYXA6IE1hcDxQcmltaXRpdmVGaW5nZXJQcmludCwgQ0dBUElSZXNvdXJjZUhhbmRsZT4gPSBuZXcgTWFwKCk7XG4gIC8vIFRyYWNrcyBjb21wb25lbnQgYnVmZmVyIGxheW91dCB2ZXJzaW9uIHBlciBwcmltaXRpdmUgdG8gaW52YWxpZGF0ZSBzaGFkZXJzIHdoZW4gbmV3IEJ1ZmZlclZpZXdzIGFyZSBhZGRlZFxuICBwcml2YXRlIF9zaGFkZXJQcm9ncmFtQ29tcG9uZW50U3RhdGVWZXJzaW9uTWFwOiBNYXA8UHJpbWl0aXZlRmluZ2VyUHJpbnQsIG51bWJlcj4gPSBuZXcgTWFwKCk7XG4gIF9fbWF0ZXJpYWxVaWQ6IE1hdGVyaWFsVUlEID0gLTE7XG4gIHByaXZhdGUgX19tYXRlcmlhbFRpZDogTWF0ZXJpYWxUSUQ7XG4gIF9fbWF0ZXJpYWxTaWQ6IE1hdGVyaWFsU0lEID0gLTE7IC8vIG1hdGVyaWFsIHNlcmlhbCBJZCBpbiB0aGUgbWF0ZXJpYWwgdHlwZVxuXG4gIC8vIENvbW1vbiBSZW5kZXJpbmcgU3RhdGVzXG4gIHByaXZhdGUgX19hbHBoYU1vZGUgPSBBbHBoYU1vZGUuT3BhcXVlO1xuICBwcml2YXRlIF9faXNUcmFuc2x1Y2VudCA9IGZhbHNlO1xuICBwcml2YXRlIF9fcmVuZGVyU3RhdGU6IE1hdGVyaWFsUmVuZGVyU3RhdGUgfCB1bmRlZmluZWQgPSB1bmRlZmluZWQ7XG4gIC8vIFRoZSBrZXkgb2YgdGhlIGRlZmF1bHQgc3RhdGUgKHRoZSBhbHBoYSBtb2RlIE9wYXF1ZSBoYXMgaW5kZXggMCkuXG4gIHByaXZhdGUgX19yZW5kZXJTdGF0ZUtleSA9IF9nZXREZWZhdWx0UmVuZGVyU3RhdGVCaXRzKCk7XG4gIC8vIFRoZSBpbnRlcm5lZCBpZCBvZiB0aGUgc3RlbmNpbCBzdGF0ZSAoMCB3aXRob3V0IHN0ZW5jaWwpLiBLZXB0IG91dCBvZiB0aGUgbnVtZXJpYyBrZXksIHdoaWNoIGl0IHdvdWxkIG1ha2UgaW5leGFjdFxuICAvLyBhYm92ZSAyXjUzOiB0aGUgaWRzIGdyb3cgd2l0aCB0aGUgZGlzdGluY3Qgc3RlbmNpbCBzdGF0ZXMgY3JlYXRlZC5cbiAgcHJpdmF0ZSBfX3N0ZW5jaWxLZXlJZCA9IDA7XG4gIC8vIFdoZXRoZXIgdGhlIGRyYXdzIG9mIHRoZSBtYXRlcmlhbCBtYXkgYmUgcmVvcmRlcmVkICh0aGUgZGVmYXVsdCBzdGF0ZTogZGVwdGggd3JpdGVzLCAnbGVzcycsIG5vIHN0ZW5jaWwpLlxuICBwcml2YXRlIF9faXNEcmF3T3JkZXJJbmRlcGVuZGVudCA9IHRydWU7XG4gIC8vIFRoZSBjaGFubmVscyB0aGUgbWF0ZXJpYWwgd3JpdGVzIChiaXQgMCByZWQgdG8gYml0IDMgYWxwaGEpLCB3aGljaCB0aGUgZHJhdyBvcmRlciBhbHNvIGRlcGVuZHMgb246IHRoZSBtdWx0aS1kcmF3XG4gIC8vIHJlb3JkZXIgY29tcGFyZXMgdGhlIGNvbG9yIHdyaXRlIG1hc2tzIG9mIHRoZSBkcmF3cyAoc2VlIF9pc0NvbG9yV3JpdGVNYXNrRnVsbCkuXG4gIHByaXZhdGUgX19jb2xvcldyaXRlTWFza0JpdHMgPSAwYjExMTE7XG5cbiAgcHJpdmF0ZSBfX3N0YXRlVmVyc2lvbiA9IDA7XG4gIC8vIEluY3JlbWVudGVkIG9ubHkgd2hlbiB0aGUgcmVuZGVyIHBpcGVsaW5lIGNvbmZpZ3VyYXRpb24gY2hhbmdlcyAoc2hhZGVyXG4gIC8vIHByb2dyYW0sIGJsZW5kIHN0YXRlLCBjdWxsIG1vZGUsIC4uLikuIFVuaWZvcm0gdmFsdWUgdXBkYXRlcyBkbyBub3QgbmVlZCBhXG4gIC8vIG5ldyBwaXBlbGluZSwgc28gdGhleSBtdXN0IG5vdCBidW1wIHRoaXMgdmVyc2lvbi5cbiAgcHJpdmF0ZSBfX3BpcGVsaW5lU3RhdGVWZXJzaW9uID0gMDtcbiAgLy8gSW5jcmVtZW50ZWQgb25seSB3aGVuIHRleHR1cmUvc2FtcGxlciBiaW5kaW5ncyBjaGFuZ2UuIFdlYkdQVSBiaW5kIGdyb3Vwc1xuICAvLyBtdXN0IGJlIHJlY3JlYXRlZCBmb3IgdGhlc2UgY2hhbmdlcywgd2hpbGUgdW5pZm9ybSB1cGRhdGVzIGFyZSB3cml0dGVuIHRvXG4gIC8vIHRoZSBzdG9yYWdlIGJ1ZmZlciBhbmQgbGVhdmUgdGhlIGJpbmQgZ3JvdXBzIHVudG91Y2hlZC5cbiAgcHJpdmF0ZSBfX3RleHR1cmVTdGF0ZVZlcnNpb24gPSAwO1xuXG4gIHByaXZhdGUgX19zaGFkZXJEZWZpbmVzOiBTZXQ8c3RyaW5nPiA9IG5ldyBTZXQoKTtcblxuICAvKipcbiAgICogVGhlIG1hdGVyaWFsIHR5cGUgdGhhdCBjcmVhdGVkIHRoaXMgbWF0ZXJpYWwsIHdoZW4gaXQgd2FzIGNyZWF0ZWQgZnJvbSBhIG1hdGVyaWFsIHR5cGUgc2NoZW1hXG4gICAqIChzZWUgYGRlZmluZU1hdGVyaWFsVHlwZWApLiBVbmRlZmluZWQgZm9yIHRoZSBvdGhlciBtYXRlcmlhbHMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX21hdGVyaWFsVHlwZTogTWF0ZXJpYWxUeXBlUnVudGltZSB8IHVuZGVmaW5lZCA9IHVuZGVmaW5lZDtcbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIG1hdGVyaWFsIHJlYWRzIG1vcmUgdGV4dHVyZXMgaW4gYSBzaGFkZXIgc3RhZ2UgdGhhbiB0aGUgZGV2aWNlIGFsbG93cyAoc2VlIGBkZWZpbmVNYXRlcmlhbFR5cGVgKS5cbiAgICogU3VjaCBhIG1hdGVyaWFsIGlzIG5vdCBkcmF3biAoc2VlIGBpc1NraXBEcmF3aW5nYCkuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2lzT3ZlclRleHR1cmVMaW1pdCA9IGZhbHNlO1xuICBwcml2YXRlIF9fcGFyYW1zOiBvYmplY3QgfCB1bmRlZmluZWQgPSB1bmRlZmluZWQ7XG5cbiAgLy8gTm9kZS1iYXNlZCBzaGFkZXIgbWF0ZXJpYWwgcHJvcGVydGllcyAoZm9yIFJIT0RPTklURV9tYXRlcmlhbHNfbm9kZSBleHRlbnNpb24pXG4gIHByaXZhdGUgX19zaGFkZXJOb2RlSnNvbj86IHVua25vd247XG4gIHByaXZhdGUgX19zaGFkZXJOb2RlVW5pZm9ybXM/OiB7IFtuYW1lOiBzdHJpbmddOiBudW1iZXIgfCBudW1iZXJbXSB9O1xuICBwcml2YXRlIF9fc2hhZGVyTm9kZUZpbGVOYW1lPzogc3RyaW5nO1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IE1hdGVyaWFsIGluc3RhbmNlLlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxUaWQgLSBUaGUgbWF0ZXJpYWwgdHlwZSBJRFxuICAgKiBAcGFyYW0gbWF0ZXJpYWxVaWQgLSBUaGUgdW5pcXVlIG1hdGVyaWFsIElEXG4gICAqIEBwYXJhbSBtYXRlcmlhbFNpZCAtIFRoZSBtYXRlcmlhbCBzZXJpYWwgSUQgd2l0aGluIHRoZSBtYXRlcmlhbCB0eXBlXG4gICAqIEBwYXJhbSBtYXRlcmlhbFR5cGVOYW1lIC0gVGhlIG5hbWUgb2YgdGhlIG1hdGVyaWFsIHR5cGVcbiAgICogQHBhcmFtIG1hdGVyaWFsTm9kZSAtIFRoZSBhYnN0cmFjdCBtYXRlcmlhbCBjb250ZW50IGFzc29jaWF0ZWQgd2l0aCB0aGlzIG1hdGVyaWFsXG4gICAqL1xuICBjb25zdHJ1Y3RvcihcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtYXRlcmlhbFRpZDogSW5kZXgsXG4gICAgbWF0ZXJpYWxVaWQ6IE1hdGVyaWFsVUlELFxuICAgIG1hdGVyaWFsU2lkOiBNYXRlcmlhbFNJRCxcbiAgICBtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcsXG4gICAgbWF0ZXJpYWxOb2RlOiBBYnN0cmFjdE1hdGVyaWFsQ29udGVudFxuICApIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fbWF0ZXJpYWxDb250ZW50ID0gbWF0ZXJpYWxOb2RlO1xuICAgIHRoaXMuX19tYXRlcmlhbFRpZCA9IG1hdGVyaWFsVGlkO1xuICAgIHRoaXMuX19tYXRlcmlhbFVpZCA9IG1hdGVyaWFsVWlkO1xuICAgIHRoaXMuX19tYXRlcmlhbFNpZCA9IG1hdGVyaWFsU2lkO1xuICAgIHRoaXMuX19tYXRlcmlhbFR5cGVOYW1lID0gbWF0ZXJpYWxUeXBlTmFtZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBZGRzIGEgc2hhZGVyIGRlZmluZSBkaXJlY3RpdmUgdGhhdCB3aWxsIGJlIGluY2x1ZGVkIGluIHNoYWRlciBjb21waWxhdGlvbi5cbiAgICogVGhpcyB3aWxsIGludmFsaWRhdGUgZXhpc3Rpbmcgc2hhZGVycyBhbmQgcmVxdWlyZSByZWNvbXBpbGF0aW9uLlxuICAgKiBAcGFyYW0gZGVmaW5lIC0gVGhlIGRlZmluZSBkaXJlY3RpdmUgdG8gYWRkIChlLmcuLCBcIlVTRV9OT1JNQUxfTUFQUElOR1wiKVxuICAgKi9cbiAgYWRkU2hhZGVyRGVmaW5lKGRlZmluZTogc3RyaW5nKSB7XG4gICAgdGhpcy5fX3NoYWRlckRlZmluZXMuYWRkKGRlZmluZSk7XG4gICAgdGhpcy5tYWtlU2hhZGVyc0ludmFsaWRhdGUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmVzIGEgc2hhZGVyIGRlZmluZSBkaXJlY3RpdmUgZnJvbSB0aGUgbWF0ZXJpYWwuXG4gICAqIFRoaXMgd2lsbCBpbnZhbGlkYXRlIGV4aXN0aW5nIHNoYWRlcnMgYW5kIHJlcXVpcmUgcmVjb21waWxhdGlvbi5cbiAgICogQHBhcmFtIGRlZmluZSAtIFRoZSBkZWZpbmUgZGlyZWN0aXZlIHRvIHJlbW92ZVxuICAgKi9cbiAgcmVtb3ZlU2hhZGVyRGVmaW5lKGRlZmluZTogc3RyaW5nKSB7XG4gICAgdGhpcy5fX3NoYWRlckRlZmluZXMuZGVsZXRlKGRlZmluZSk7XG4gICAgdGhpcy5tYWtlU2hhZGVyc0ludmFsaWRhdGUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCBzaGFkZXIgZGVmaW5lIGRpcmVjdGl2ZXMgY3VycmVudGx5IHNldCBvbiB0aGlzIG1hdGVyaWFsLlxuICAgKiBAcmV0dXJucyBBIFNldCBjb250YWluaW5nIGFsbCBzaGFkZXIgZGVmaW5lc1xuICAgKi9cbiAgZ2V0U2hhZGVyRGVmaW5lcygpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlckRlZmluZXM7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIGEgc3BlY2lmaWMgc2hhZGVyIGRlZmluZSBkaXJlY3RpdmUgaXMgc2V0IG9uIHRoaXMgbWF0ZXJpYWwuXG4gICAqIEBwYXJhbSBkZWZpbmUgLSBUaGUgZGVmaW5lIGRpcmVjdGl2ZSB0byBjaGVjayBmb3JcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgZGVmaW5lIGlzIHNldCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBpc1NoYWRlckRlZmluZShkZWZpbmU6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyRGVmaW5lcy5oYXMoZGVmaW5lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgZml4ZWQtZnVuY3Rpb24gc3RhdGUgdGhlIG1hdGVyaWFsIGRyYXdzIHdpdGg6IGN1bGxpbmcsIGNvbG9yIHdyaXRlIG1hc2ssIGJsZW5kaW5nLCBkZXB0aCB3cml0ZXMgb2YgYmxlbmRlZFxuICAgKiBtYXRlcmlhbHMgYW5kIGFscGhhIHRvIGNvdmVyYWdlLiBTZWUge0BsaW5rIE1hdGVyaWFsUmVuZGVyU3RhdGV9LlxuICAgKi9cbiAgZ2V0IHJlbmRlclN0YXRlKCk6IE1hdGVyaWFsUmVuZGVyU3RhdGUge1xuICAgIC8vIENyZWF0ZWQgb24gZmlyc3QgYWNjZXNzLCBzbyB0aGF0IG1hdGVyaWFscyB0aGF0IGtlZXAgdGhlIGRlZmF1bHRzIGRvIG5vdCBob2xkIG9uZS5cbiAgICB0aGlzLl9fcmVuZGVyU3RhdGUgPz89IG5ldyBNYXRlcmlhbFJlbmRlclN0YXRlKHRoaXMpO1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyU3RhdGU7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgcmVuZGVyIHN0YXRlIGtleSBhZnRlciBhIGNoYW5nZSBvZiB0aGUgcmVuZGVyIHN0YXRlLCB0aGUgYWxwaGEgbW9kZSBvciB0aGUgdHJhbnNsdWNlbmN5LlxuICAgKiBAaW50ZXJuYWwgQ2FsbGVkIGJ5IHtAbGluayBNYXRlcmlhbFJlbmRlclN0YXRlfVxuICAgKi9cbiAgX29uUmVuZGVyU3RhdGVDaGFuZ2VkKCk6IHZvaWQge1xuICAgIC8vIEFkZGVkIGFyaXRobWV0aWNhbGx5OiB0aGUga2V5IGhhcyBtb3JlIGJpdHMgdGhhbiB0aGUgMzIgb2YgdGhlIGJpdHdpc2Ugb3BlcmF0b3JzLlxuICAgIGNvbnN0IGtleSA9XG4gICAgICAodGhpcy5fX3JlbmRlclN0YXRlPy5fcGFjaygpID8/IF9nZXREZWZhdWx0UmVuZGVyU3RhdGVCaXRzKCkpICtcbiAgICAgIHRoaXMuX19hbHBoYU1vZGUuaW5kZXggKiAyICoqIFJFTkRFUl9TVEFURV9LRVlfQklUUyArXG4gICAgICAodGhpcy5fX2lzVHJhbnNsdWNlbnQgPyAxIDogMCkgKiAyICoqIChSRU5ERVJfU1RBVEVfS0VZX0JJVFMgKyAyKTtcbiAgICBjb25zdCBzdGVuY2lsS2V5SWQgPSB0aGlzLl9fcmVuZGVyU3RhdGU/Ll9zdGVuY2lsS2V5SWQgPz8gMDtcbiAgICBpZiAoa2V5ICE9PSB0aGlzLl9fcmVuZGVyU3RhdGVLZXkgfHwgc3RlbmNpbEtleUlkICE9PSB0aGlzLl9fc3RlbmNpbEtleUlkKSB7XG4gICAgICB0aGlzLl9fcmVuZGVyU3RhdGVLZXkgPSBrZXk7XG4gICAgICB0aGlzLl9fc3RlbmNpbEtleUlkID0gc3RlbmNpbEtleUlkO1xuICAgICAgdGhpcy5fX3N0YXRlVmVyc2lvbisrO1xuICAgICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2luY3JlbWVudFN0YXRlVmVyc2lvbigpO1xuICAgICAgdGhpcy5fX2luY3JlbWVudFBpcGVsaW5lU3RhdGVWZXJzaW9uKCk7XG4gICAgICBjb25zdCBpc0RyYXdPcmRlckluZGVwZW5kZW50ID0gdGhpcy5fX3JlbmRlclN0YXRlID09IG51bGwgfHwgX2lzRHJhd09yZGVySW5kZXBlbmRlbnQodGhpcy5fX3JlbmRlclN0YXRlKTtcbiAgICAgIGNvbnN0IG1hc2sgPSB0aGlzLl9fcmVuZGVyU3RhdGU/LmNvbG9yV3JpdGVNYXNrO1xuICAgICAgY29uc3QgY29sb3JXcml0ZU1hc2tCaXRzID1cbiAgICAgICAgbWFzayA9PSBudWxsID8gMGIxMTExIDogKG1hc2tbMF0gPyAxIDogMCkgKyAobWFza1sxXSA/IDIgOiAwKSArIChtYXNrWzJdID8gNCA6IDApICsgKG1hc2tbM10gPyA4IDogMCk7XG4gICAgICBpZiAoXG4gICAgICAgIGlzRHJhd09yZGVySW5kZXBlbmRlbnQgIT09IHRoaXMuX19pc0RyYXdPcmRlckluZGVwZW5kZW50IHx8XG4gICAgICAgIGNvbG9yV3JpdGVNYXNrQml0cyAhPT0gdGhpcy5fX2NvbG9yV3JpdGVNYXNrQml0c1xuICAgICAgKSB7XG4gICAgICAgIHRoaXMuX19pc0RyYXdPcmRlckluZGVwZW5kZW50ID0gaXNEcmF3T3JkZXJJbmRlcGVuZGVudDtcbiAgICAgICAgdGhpcy5fX2NvbG9yV3JpdGVNYXNrQml0cyA9IGNvbG9yV3JpdGVNYXNrQml0cztcbiAgICAgICAgLy8gVGhlIHNvcnRlZCBkcmF3IG9yZGVyIG9mIHRoZSByZW5kZXIgcGFzc2VzICh0aGUgbXVsdGktZHJhdyByZW9yZGVyKSBkZXBlbmRzIG9uIGl0LlxuICAgICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50RHJhd09yZGVyVmVyc2lvbigpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBIG51bWJlciB0aGF0IGlkZW50aWZpZXMgdGhlIHJlbmRlciBzdGF0ZSBvZiB0aGUgbWF0ZXJpYWwgKGl0cyB7QGxpbmsgcmVuZGVyU3RhdGV9LCBhbHBoYSBtb2RlIGFuZCB0cmFuc2x1Y2VuY3kpXG4gICAqIGV4Y2VwdCB0aGUgc3RlbmNpbCwgd2hpY2gge0BsaW5rIF9zdGVuY2lsS2V5SWR9IGlkZW50aWZpZXM6IG1hdGVyaWFscyB3aXRoIHRoZSBzYW1lIGtleXMgYW5kIHRoZSBzYW1lIHNoYWRlclxuICAgKiBwcm9ncmFtIGNhbiBzaGFyZSBhIHJlbmRlciBwaXBlbGluZS5cbiAgICogQGludGVybmFsIEZvciB0aGUgcmVuZGVyZXJzXG4gICAqL1xuICBnZXQgX3JlbmRlclN0YXRlS2V5KCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19yZW5kZXJTdGF0ZUtleTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgaWQgb2YgdGhlIG1hdGVyaWFsJ3Mgc3RlbmNpbCBzdGF0ZSAoYHJlbmRlclN0YXRlLnN0ZW5jaWxgOyAwIGZvciB0aGUgZGVmYXVsdCBzdGF0ZSwgd2hpY2ggdXNlcyBubyBzdGVuY2lsKS5cbiAgICogRXF1YWwgaWRzIGFyZSBlcXVhbCBzdGF0ZXMuXG4gICAqIEBpbnRlcm5hbCBGb3IgdGhlIHJlbmRlcmVyc1xuICAgKi9cbiAgZ2V0IF9zdGVuY2lsS2V5SWQoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX3N0ZW5jaWxLZXlJZDtcbiAgfVxuXG4gIHByaXZhdGUgX19pbmNyZW1lbnRQaXBlbGluZVN0YXRlVmVyc2lvbigpIHtcbiAgICB0aGlzLl9fcGlwZWxpbmVTdGF0ZVZlcnNpb24rKztcbiAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50QmluZGluZ1N0YXRlVmVyc2lvbigpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3RleHR1cmVCaW5kaW5nU2lnbmF0dXJlID0gJyc7XG4gIHByaXZhdGUgX190ZXh0dXJlQmluZGluZ1NpZ25hdHVyZVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX3NhbXBsZXJBc3NpZ25tZW50OiBTYW1wbGVyQXNzaWdubWVudCB8IHVuZGVmaW5lZCA9IHVuZGVmaW5lZDtcbiAgcHJpdmF0ZSBfX3NhbXBsZXJBc3NpZ25tZW50VmVyc2lvbiA9IC0xO1xuXG4gIC8qKlxuICAgKiBUaGUga2V5IG9mIHRoZSBzYW1wbGVyIGFzc2lnbm1lbnQgKHtAbGluayBNYXRlcmlhbC5fZ2V0U2FtcGxlckFzc2lnbm1lbnR9KSB0aGF0IHRoZSBXZWJHUFUgc2hhZGVyIHByb2dyYW1zIG9mIHRoaXNcbiAgICogbWF0ZXJpYWwgd2VyZSBidWlsdCB3aXRoLiBXaGVuIHRoZSBib3VuZCBzYW1wbGVycyBjaGFuZ2UgaXQsIHRoZSBwcm9ncmFtcyBhcmUgcmVidWlsdC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfc2hhZGVyU2FtcGxlckFzc2lnbm1lbnRLZXk6IHN0cmluZyB8IHVuZGVmaW5lZCA9IHVuZGVmaW5lZDtcblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgc2FtcGxlciBiaW5kaW5ncyBvZiB0aGUgdGV4dHVyZXMgb2YgdGhpcyBtYXRlcmlhbCAoV2ViR1BVIGJpbmQgZ3JvdXAgMik6IHRleHR1cmVzIHdob3NlIGJvdW5kXG4gICAqIHNhbXBsZXJzIHNhbXBsZSBpZGVudGljYWxseSBzaGFyZSBvbmUsIHNvIHRoYXQgdGhlIG1hdGVyaWFsIGNhbiByZWFkIG1vcmUgdGV4dHVyZXMgaW4gYSBzaGFkZXIgc3RhZ2UgdGhhbiB0aGVcbiAgICogZGV2aWNlIGFsbG93cyBzYW1wbGVycy4gVGhlIFdHU0wgZGVjbGFyYXRpb25zIGFuZCB0aGUgYmluZCBncm91cHMgYm90aCBmb2xsb3cgaXQuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldFNhbXBsZXJBc3NpZ25tZW50KCk6IFNhbXBsZXJBc3NpZ25tZW50IHtcbiAgICBpZiAodGhpcy5fX3NhbXBsZXJBc3NpZ25tZW50ICE9IG51bGwgJiYgdGhpcy5fX3NhbXBsZXJBc3NpZ25tZW50VmVyc2lvbiA9PT0gdGhpcy5fX3RleHR1cmVTdGF0ZVZlcnNpb24pIHtcbiAgICAgIHJldHVybiB0aGlzLl9fc2FtcGxlckFzc2lnbm1lbnQ7XG4gICAgfVxuICAgIGNvbnN0IHRleHR1cmVzOiB7IHNlbWFudGljOiBTaGFkZXJTZW1hbnRpY3NOYW1lOyBzYW1wbGVyOiBTYW1wbGVyIHwgdW5kZWZpbmVkIH1bXSA9IFtdO1xuICAgIGZvciAoY29uc3QgW3NlbWFudGljLCBpbmZvXSBvZiB0aGlzLl9hbGxGaWVsZHNJbmZvKSB7XG4gICAgICBpZiAoQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgY29uc3Qgc2FtcGxlciA9IHRoaXMuX2FsbEZpZWxkVmFyaWFibGVzLmdldChzZW1hbnRpYyk/LnZhbHVlWzJdIGFzIFNhbXBsZXIgfCB1bmRlZmluZWQ7XG4gICAgICAgIHRleHR1cmVzLnB1c2goeyBzZW1hbnRpYywgc2FtcGxlciB9KTtcbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5fX3NhbXBsZXJBc3NpZ25tZW50ID0gYXNzaWduU2FtcGxlckJpbmRpbmdzKHRleHR1cmVzKTtcbiAgICB0aGlzLl9fc2FtcGxlckFzc2lnbm1lbnRWZXJzaW9uID0gdGhpcy5fX3RleHR1cmVTdGF0ZVZlcnNpb247XG4gICAgcmV0dXJuIHRoaXMuX19zYW1wbGVyQXNzaWdubWVudDtcbiAgfVxuICBwcml2YXRlIF9fbXVsdGlEcmF3U3RhdGVLZXkgPSAnJztcbiAgcHJpdmF0ZSBfX211bHRpRHJhd1N0YXRlS2V5VmVyc2lvbiA9IC0xO1xuXG4gIC8qKlxuICAgKiBTaWduYXR1cmUgb2YgdGhlIHRleHR1cmUvc2FtcGxlciBiaW5kaW5ncyBhbmQgdGhlIHRydWUgdW5pZm9ybXMgdGhhdCBhcmUgc2V0IHBlclxuICAgKiBtYXRlcmlhbCBpbiBXZWJHTDIgbW9kZS4gTWF0ZXJpYWxzIHdpdGggdGhlIHNhbWUgc2lnbmF0dXJlIGNhbiBzaGFyZSBvbmVcbiAgICogbXVsdGktZHJhdyBiYXRjaCAodGhlaXIgcGVyLWRyYXcgc3RhdGUgZGlmZmVycyBvbmx5IGluIHRoZSBkYXRhIHRleHR1cmUgcm93KS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0VGV4dHVyZUJpbmRpbmdTaWduYXR1cmUoKTogc3RyaW5nIHtcbiAgICBpZiAodGhpcy5fX3RleHR1cmVCaW5kaW5nU2lnbmF0dXJlVmVyc2lvbiA9PT0gdGhpcy5fX3N0YXRlVmVyc2lvbikge1xuICAgICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlQmluZGluZ1NpZ25hdHVyZTtcbiAgICB9XG4gICAgbGV0IHN0ciA9ICcnO1xuICAgIGZvciAoY29uc3QgW3NlbWFudGljLCBmaWVsZF0gb2YgdGhpcy5fYXV0b1RleHR1cmVGaWVsZFZhcmlhYmxlc09ubHkpIHtcbiAgICAgIGNvbnN0IHZhbHVlID0gZmllbGQudmFsdWU7XG4gICAgICBzdHIgKz0gYCR7c2VtYW50aWN9OiR7dmFsdWVbMF19OiR7dmFsdWVbMV0/Ll90ZXh0dXJlUmVzb3VyY2VVaWQgPz8gLTF9OiR7dmFsdWVbMl0/Ll9zYW1wbGVyUmVzb3VyY2VVaWQgPz8gLTF9O2A7XG4gICAgfVxuICAgIGZvciAoY29uc3QgW3NlbWFudGljLCBmaWVsZF0gb2YgdGhpcy5fYXV0b1VuaWZvcm1GaWVsZFZhcmlhYmxlc09ubHkpIHtcbiAgICAgIGNvbnN0IHZhbHVlID0gZmllbGQudmFsdWU7XG4gICAgICBjb25zdCByYXcgPSB2YWx1ZT8uX3YgPz8gdmFsdWU7XG4gICAgICBzdHIgKz0gYCR7c2VtYW50aWN9OiR7QXJyYXkuaXNBcnJheShyYXcpIHx8IEFycmF5QnVmZmVyLmlzVmlldyhyYXcpID8gQXJyYXkuZnJvbShyYXcgYXMgYW55KS5qb2luKCcsJykgOiBTdHJpbmcocmF3KX07YDtcbiAgICB9XG4gICAgdGhpcy5fX3RleHR1cmVCaW5kaW5nU2lnbmF0dXJlID0gc3RyO1xuICAgIHRoaXMuX190ZXh0dXJlQmluZGluZ1NpZ25hdHVyZVZlcnNpb24gPSB0aGlzLl9fc3RhdGVWZXJzaW9uO1xuICAgIHJldHVybiBzdHI7XG4gIH1cblxuICAvKipcbiAgICogS2V5IG9mIHRoZSBtYXRlcmlhbCBzdGF0ZSB0aGF0IG11c3QgYmUgaWRlbnRpY2FsIGZvciBhIG11bHRpLWRyYXcgYmF0Y2g6XG4gICAqIG1hdGVyaWFsIHR5cGUsIHNoYWRlciBzZW1hbnRpY3MgdmFyaWFudCwgc2hhZGVyIGRlZmluZXMsIHJlbmRlciBzdGF0ZSBrZXksXG4gICAqIHRleHR1cmUgYmluZGluZ3MgYW5kIHRydWUtdW5pZm9ybSB2YWx1ZXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldE11bHRpRHJhd1N0YXRlS2V5KCk6IHN0cmluZyB7XG4gICAgaWYgKHRoaXMuX19tdWx0aURyYXdTdGF0ZUtleVZlcnNpb24gPT09IHRoaXMuX19zdGF0ZVZlcnNpb24pIHtcbiAgICAgIHJldHVybiB0aGlzLl9fbXVsdGlEcmF3U3RhdGVLZXk7XG4gICAgfVxuICAgIHRoaXMuX19tdWx0aURyYXdTdGF0ZUtleSA9IGAke3RoaXMuX19tYXRlcmlhbFR5cGVOYW1lfXwke3RoaXMuX21hdGVyaWFsQ29udGVudC5nZXRNYXRlcmlhbFNlbWFudGljc1ZhcmlhbnROYW1lKCl9fCR7W1xuICAgICAgLi4udGhpcy5fX3NoYWRlckRlZmluZXMsXG4gICAgXVxuICAgICAgLnNvcnQoKVxuICAgICAgLmpvaW4oJywnKX18JHt0aGlzLl9fcmVuZGVyU3RhdGVLZXl9fCR7dGhpcy5fX3N0ZW5jaWxLZXlJZH18JHt0aGlzLl9nZXRUZXh0dXJlQmluZGluZ1NpZ25hdHVyZSgpfWA7XG4gICAgdGhpcy5fX211bHRpRHJhd1N0YXRlS2V5VmVyc2lvbiA9IHRoaXMuX19zdGF0ZVZlcnNpb247XG4gICAgcmV0dXJuIHRoaXMuX19tdWx0aURyYXdTdGF0ZUtleTtcbiAgfVxuXG4gIC8vL1xuICAvLy8gUGFyYW1ldGVyIFNldHRlcnNcbiAgLy8vXG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBhIHZhbHVlIGlzIGFuIGFuaW1hdGVkIHZhbHVlIChpbXBsZW1lbnRzIElBbmltYXRlZFZhbHVlKS5cbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIHZhbHVlIHRvIGNoZWNrXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIHZhbHVlIGlzIGFuIGFuaW1hdGVkIHZhbHVlLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHB1YmxpYyBfaXNBbmltYXRlZFZhbHVlKHZhbHVlOiBhbnkpOiB2YWx1ZSBpcyBJQW5pbWF0ZWRWYWx1ZSB7XG4gICAgcmV0dXJuIChcbiAgICAgIHZhbHVlIGluc3RhbmNlb2YgQW5pbWF0ZWRTY2FsYXIgfHxcbiAgICAgIHZhbHVlIGluc3RhbmNlb2YgQW5pbWF0ZWRWZWN0b3IyIHx8XG4gICAgICB2YWx1ZSBpbnN0YW5jZW9mIEFuaW1hdGVkVmVjdG9yMyB8fFxuICAgICAgdmFsdWUgaW5zdGFuY2VvZiBBbmltYXRlZFZlY3RvcjQgfHxcbiAgICAgIHZhbHVlIGluc3RhbmNlb2YgQW5pbWF0ZWRRdWF0ZXJuaW9uIHx8XG4gICAgICB2YWx1ZSBpbnN0YW5jZW9mIEFuaW1hdGVkVmVjdG9yTlxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGVzIGEgcGFyYW1ldGVyIHZhbHVlIGJ5IG5hbWUsIHdpdGhvdXQgdHlwZSBjaGVja3M7IG5vdGhpbmcgaGFwcGVucyB3aGVuIHRoZSBtYXRlcmlhbCBkb2VzIG5vdCBoYXZlIHRoZVxuICAgKiBwYXJhbWV0ZXIuXG4gICAqIEBpbnRlcm5hbCBDYWxsZWQgZnJvbSBgc2V0UGFyYW1CeU5hbWVgIChmb3IgdGhlIG1hdGVyaWFscyB3aXRob3V0IGEgc2NoZW1hKVxuICAgKiBAcGFyYW0gc2hhZGVyU2VtYW50aWNOYW1lIC0gVGhlIHBhcmFtZXRlclxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgdmFsdWUgKGNhbiBiZSBzdGF0aWMgb3IgYW5pbWF0ZWQpXG4gICAqL1xuICBfc2V0UGFyYW1ldGVyVmFsdWUoc2hhZGVyU2VtYW50aWNOYW1lOiBTaGFkZXJTZW1hbnRpY3NOYW1lLCB2YWx1ZTogYW55KTogdm9pZCB7XG4gICAgY29uc3QgaW5mbyA9IHRoaXMuX2FsbEZpZWxkc0luZm8uZ2V0KHNoYWRlclNlbWFudGljTmFtZSk7XG4gICAgaWYgKGluZm8gIT0gbnVsbCkge1xuICAgICAgbGV0IHZhbHVlT2JqOiBTaGFkZXJWYXJpYWJsZSB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChpbmZvLnNvbG9EYXR1bSkge1xuICAgICAgICB2YWx1ZU9iaiA9IHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5Ll9zb2xvRGF0dW1GaWVsZHNcbiAgICAgICAgICAuZ2V0KHRoaXMuX19tYXRlcmlhbFR5cGVOYW1lKSFcbiAgICAgICAgICAuZ2V0KHNoYWRlclNlbWFudGljTmFtZSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB2YWx1ZU9iaiA9IHRoaXMuX2FsbEZpZWxkVmFyaWFibGVzLmdldChzaGFkZXJTZW1hbnRpY05hbWUpO1xuICAgICAgfVxuICAgICAgaWYgKHRoaXMuX2lzQW5pbWF0ZWRWYWx1ZSh2YWx1ZSkpIHtcbiAgICAgICAgdGhpcy5fX2JpbmRBbmltYXRlZFZhbHVlVG8odmFsdWVPYmohLCB2YWx1ZSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCB1cGRhdGVkID0gTWF0aENsYXNzVXRpbC5fc2V0Rm9yY2UodmFsdWVPYmohLnZhbHVlLCB2YWx1ZSk7XG4gICAgICAgIGlmICh1cGRhdGVkKSB7XG4gICAgICAgICAgdGhpcy5fX3N0YXRlVmVyc2lvbisrO1xuICAgICAgICAgIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5Ll9pbmNyZW1lbnRTdGF0ZVZlcnNpb24oKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyBhbiBhbmltYXRlZCB2YWx1ZSB0byBhIHBhcmFtZXRlcjogdGhlIGFuaW1hdGVkIHZhbHVlIHdyaXRlcyBpdHMgdmFsdWVzIGludG8gdGhlIHBhcmFtZXRlcidzIG1lbW9yeSB3aGVuIGl0XG4gICAqIGlzIGV2YWx1YXRlZC4gQmluZGluZyB0aGUgYm91bmQgdmFsdWUgYWdhaW4gcmVjb3JkcyB0aGF0IGl0IGNoYW5nZWQgKHRoZSBhbmltYXRpb24gc3lzdGVtIGNhbGxzIGl0IGV2ZXJ5IGZyYW1lKS5cbiAgICogT25seSB0aGUgYnVpbHQtaW4gYW5pbWF0ZWQgdmFsdWVzIChgQW5pbWF0ZWRTY2FsYXJgLCBgQW5pbWF0ZWRWZWN0b3IyYCwgLi4uKSBzdG9yZSB0aGVpciB2YWx1ZXMgaW4gYSBtYXRoIG9iamVjdCdzXG4gICAqIGBfdmAsIHdoaWNoIHRoZSByZW5kZXJlcnMgcmVhZDsgdGhlIHZhbHVlcyBvZiBhbm90aGVyIGBJQW5pbWF0ZWRWYWx1ZWAgaW1wbGVtZW50YXRpb24gYXJlIGNvcGllZCwgbm90IGJvdW5kLlxuICAgKiBAaW50ZXJuYWwgQ2FsbGVkIGZyb20gYGJpbmRBbmltYXRlZFZhbHVlYCBhbmQgdGhlIGFuaW1hdGlvbiBzeXN0ZW1cbiAgICogQHBhcmFtIHNoYWRlclNlbWFudGljTmFtZSAtIFRoZSBwYXJhbWV0ZXJcbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIGFuaW1hdGVkIHZhbHVlXG4gICAqIEByZXR1cm5zIFdoZXRoZXIgdGhlIG1hdGVyaWFsIGhhcyB0aGUgcGFyYW1ldGVyXG4gICAqL1xuICBfYmluZEFuaW1hdGVkVmFsdWUoc2hhZGVyU2VtYW50aWNOYW1lOiBTaGFkZXJTZW1hbnRpY3NOYW1lLCB2YWx1ZTogSUFuaW1hdGVkVmFsdWUpOiBib29sZWFuIHtcbiAgICBpZiAoIXRoaXMuX2lzQW5pbWF0ZWRWYWx1ZSh2YWx1ZSkpIHtcbiAgICAgIGlmICghdGhpcy5fYWxsRmllbGRzSW5mby5oYXMoc2hhZGVyU2VtYW50aWNOYW1lKSkge1xuICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICB9XG4gICAgICB0aGlzLl9zZXRQYXJhbWV0ZXJWYWx1ZShzaGFkZXJTZW1hbnRpY05hbWUsIHZhbHVlKTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICBjb25zdCBpbmZvID0gdGhpcy5fYWxsRmllbGRzSW5mby5nZXQoc2hhZGVyU2VtYW50aWNOYW1lKTtcbiAgICBpZiAoaW5mbyA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IHZhbHVlT2JqID0gaW5mby5zb2xvRGF0dW1cbiAgICAgID8gdGhpcy5fZ2V0U29sb0RhdHVtVmFyaWFibGUoc2hhZGVyU2VtYW50aWNOYW1lKVxuICAgICAgOiB0aGlzLl9hbGxGaWVsZFZhcmlhYmxlcy5nZXQoc2hhZGVyU2VtYW50aWNOYW1lKTtcbiAgICBpZiAodmFsdWVPYmogPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICB0aGlzLl9fYmluZEFuaW1hdGVkVmFsdWVUbyh2YWx1ZU9iaiwgdmFsdWUpO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2JpbmRBbmltYXRlZFZhbHVlVG8odmFsdWVPYmo6IFNoYWRlclZhcmlhYmxlLCB2YWx1ZTogSUFuaW1hdGVkVmFsdWUpIHtcbiAgICB2YWx1ZS5zZXRGbG9hdDMyQXJyYXkodmFsdWVPYmoudmFsdWUuX3YpO1xuICAgIHZhbHVlT2JqLnZhbHVlID0gdmFsdWU7XG4gICAgdGhpcy5fX3N0YXRlVmVyc2lvbisrO1xuICAgIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5Ll9pbmNyZW1lbnRTdGF0ZVZlcnNpb24oKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyBhIHRleHR1cmUgYW5kIGEgc2FtcGxlciB0byBhIHRleHR1cmUgcGFyYW1ldGVyLiBJdCBkb2VzIG5vdCBjaGFuZ2UgdGhlIGFscGhhIG1vZGUuXG4gICAqIEBpbnRlcm5hbCBDYWxsZWQgZnJvbSB0aGUgdHlwZWQgcGFyYW1ldGVyIEFQSSAoYHNldFBhcmFtYCwgYHNldFBhcmFtQnlOYW1lYClcbiAgICogQHBhcmFtIHNoYWRlclNlbWFudGljIC0gVGhlIHRleHR1cmUgcGFyYW1ldGVyXG4gICAqIEBwYXJhbSB0ZXh0dXJlIC0gVGhlIHRleHR1cmUgdG8gYmluZFxuICAgKiBAcGFyYW0gc2FtcGxlciAtIFRoZSBzYW1wbGVyIHRvIGJpbmQ7IHVuZGVmaW5lZCBiaW5kcyBub25lIChXZWJHTDIgdGhlbiBzYW1wbGVzIHdpdGggdGhlIHRleHR1cmUncyBvd24gc2V0dGluZ3MpXG4gICAqIEByZXR1cm5zIFdoZXRoZXIgdGhlIGJpbmRpbmcgY2hhbmdlZCAoZmFsc2Ugd2hlbiB0aGUgcGFyYW1ldGVyIGRvZXMgbm90IGV4aXN0IG9yIHRoZSBiaW5kaW5nIGlzIHRoZSBzYW1lKVxuICAgKi9cbiAgX3NldFRleHR1cmVCaW5kaW5nKFxuICAgIHNoYWRlclNlbWFudGljOiBTaGFkZXJTZW1hbnRpY3NOYW1lLFxuICAgIHRleHR1cmU6IEFic3RyYWN0VGV4dHVyZSxcbiAgICBzYW1wbGVyOiBTYW1wbGVyIHwgdW5kZWZpbmVkXG4gICk6IGJvb2xlYW4ge1xuICAgIGlmIChzYW1wbGVyICE9IG51bGwgJiYgIXNhbXBsZXIuY3JlYXRlZCkge1xuICAgICAgc2FtcGxlci5jcmVhdGUoKTtcbiAgICB9XG4gICAgY29uc3QgYXJyYXkgPSB0aGlzLl9hbGxGaWVsZFZhcmlhYmxlcy5nZXQoc2hhZGVyU2VtYW50aWMpO1xuICAgIGlmIChhcnJheSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIC8vIENoZWNrZWQgYmVmb3JlIHRoZSBpZGVudGljYWwtYmluZGluZyByZXR1cm4sIHNvIHRoYXQgYmluZGluZyBhIHRleHR1cmUgYWdhaW4gYWZ0ZXIgaXRzIGNvbG9yIHNwYWNlIHdhcyBzZXRcbiAgICAvLyByZXBvcnRzIGEgbWlzbWF0Y2ggdG9vLlxuICAgIGlmIChhcnJheS5pbmZvLmNvbG9yU3BhY2UgIT0gbnVsbCAmJiB0ZXh0dXJlLmNvbG9yU3BhY2UgIT0gbnVsbCAmJiB0ZXh0dXJlLmNvbG9yU3BhY2UgIT09IGFycmF5LmluZm8uY29sb3JTcGFjZSkge1xuICAgICAgd2FybkNvbG9yU3BhY2VNaXNtYXRjaCh0aGlzLl9fbWF0ZXJpYWxUeXBlTmFtZSwgc2hhZGVyU2VtYW50aWMsIGFycmF5LmluZm8uY29sb3JTcGFjZSwgdGV4dHVyZSk7XG4gICAgfVxuICAgIC8vIFJlbmRlcmVycyBjYWxsIHRoaXMgZXZlcnkgZnJhbWUgd2l0aCB0aGUgc2FtZSB0ZXh0dXJlL3NhbXBsZXIgKGZvclxuICAgIC8vIGV4YW1wbGUgSUJMIGVudmlyb25tZW50IG1hcHMpLiBSZWFzc2lnbmluZyBpZGVudGljYWwgYmluZGluZ3MgbXVzdCBub3RcbiAgICAvLyBpbnZhbGlkYXRlIHBpcGVsaW5lcyBvciBiaW5kIGdyb3Vwcywgb3RoZXJ3aXNlIFdlYkdQVSByZWNyZWF0ZXMgdGhlbVxuICAgIC8vIGV2ZXJ5IGZyYW1lIGFuZCByZW5kZXIgYnVuZGxlcyBjYW4gbmV2ZXIgYmUgcmV1c2VkLlxuICAgIGlmIChhcnJheS52YWx1ZVsxXSA9PT0gdGV4dHVyZSAmJiBhcnJheS52YWx1ZVsyXSA9PT0gc2FtcGxlcikge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBwcmV2aW91c1RleHR1cmUgPSBhcnJheS52YWx1ZVsxXSBhcyBBYnN0cmFjdFRleHR1cmUgfCB1bmRlZmluZWQ7XG4gICAgY29uc3Qgc2hhZGVyVmFyaWFibGUgPSB7XG4gICAgICB2YWx1ZTogW2FycmF5LnZhbHVlWzBdLCB0ZXh0dXJlLCBzYW1wbGVyXSxcbiAgICAgIGluZm86IGFycmF5LmluZm8sXG4gICAgfTtcbiAgICB0aGlzLl9hbGxGaWVsZFZhcmlhYmxlcy5zZXQoc2hhZGVyU2VtYW50aWMsIHNoYWRlclZhcmlhYmxlKTtcbiAgICBpZiAoIWFycmF5LmluZm8uaXNJbnRlcm5hbFNldHRpbmcpIHtcbiAgICAgIHRoaXMuX2F1dG9GaWVsZFZhcmlhYmxlc09ubHkuc2V0KHNoYWRlclNlbWFudGljLCBzaGFkZXJWYXJpYWJsZSk7XG4gICAgICBpZiAoQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShhcnJheS5pbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgdGhpcy5fYXV0b1RleHR1cmVGaWVsZFZhcmlhYmxlc09ubHkuc2V0KHNoYWRlclNlbWFudGljLCBzaGFkZXJWYXJpYWJsZSk7XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19zdGF0ZVZlcnNpb24rKztcbiAgICB0aGlzLl9fdGV4dHVyZVN0YXRlVmVyc2lvbisrO1xuICAgIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5Ll9pbmNyZW1lbnRTdGF0ZVZlcnNpb24oKTtcbiAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50QmluZGluZ1N0YXRlVmVyc2lvbigpO1xuICAgIGlmIChhcnJheS5pbmZvLmNvbG9yU3BhY2UgPT09ICdzcmdiJykge1xuICAgICAgdGhpcy5fX3VwZGF0ZVNyZ2JGb3JtYXRGbGFnKHNoYWRlclNlbWFudGljLCB0ZXh0dXJlLCBwcmV2aW91c1RleHR1cmUpO1xuICAgIH1cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBmbGFnIHRoYXQgdGVsbHMgdGhlIHNoYWRlciB3aGV0aGVyIHRoZSB0ZXh0dXJlIGJvdW5kIHRvIGEgcGFyYW1ldGVyIHRoYXQgZXhwZWN0cyBzUkdCIGRhdGEgaXMgc3RvcmVkIGluXG4gICAqIGFuIHNSR0IgZm9ybWF0IChkZWNvZGVkIGJ5IHRoZSBzYW1wbGVyKSBvciBtdXN0IGJlIGRlY29kZWQgYnkgdGhlIHNoYWRlci4gVGhlIGZsYWcgaXMgc2V0IGFnYWluIGVhY2ggdGltZSB0aGVcbiAgICogdGV4dHVyZSBpcyB1cGxvYWRlZCAoaXRzIGZpcnN0IHVwbG9hZCB3aGVuIGl0IHdhcyBib3VuZCBiZWZvcmUsIG9yIGEgbGF0ZXIgdXBsb2FkIGluIGFub3RoZXIgZm9ybWF0KS5cbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVTcmdiRm9ybWF0RmxhZyhcbiAgICBzaGFkZXJTZW1hbnRpYzogU2hhZGVyU2VtYW50aWNzTmFtZSxcbiAgICB0ZXh0dXJlOiBBYnN0cmFjdFRleHR1cmUsXG4gICAgcHJldmlvdXNUZXh0dXJlOiBBYnN0cmFjdFRleHR1cmUgfCB1bmRlZmluZWRcbiAgKSB7XG4gICAgY29uc3QgZmxhZ05hbWUgPSBfc3JnYkZvcm1hdEZsYWdOYW1lKHNoYWRlclNlbWFudGljKTtcbiAgICBpZiAoIXRoaXMuX2FsbEZpZWxkVmFyaWFibGVzLmhhcyhmbGFnTmFtZSkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3Qga2V5ID0gYCR7dGhpcy5fX21hdGVyaWFsVWlkfToke3NoYWRlclNlbWFudGljfWA7XG4gICAgaWYgKHByZXZpb3VzVGV4dHVyZSAhPSBudWxsICYmIHByZXZpb3VzVGV4dHVyZSAhPT0gdGV4dHVyZSkge1xuICAgICAgcHJldmlvdXNUZXh0dXJlLl9yZW1vdmVTcmdiRm9ybWF0TGlzdGVuZXIoa2V5KTtcbiAgICB9XG4gICAgdGhpcy5fc2V0UGFyYW1ldGVyVmFsdWUoZmxhZ05hbWUsIHRleHR1cmUuaXNTcmdiRm9ybWF0ID8gMSA6IDApO1xuICAgIC8vIFRoZSBtYXRlcmlhbCBpcyBoZWxkIHdlYWtseSwgc28gdGhhdCBhIHRleHR1cmUgdGhhdCBvdXRsaXZlcyB0aGUgbWF0ZXJpYWwgZG9lcyBub3Qga2VlcCBpdCBhbGl2ZS5cbiAgICBjb25zdCBtYXRlcmlhbFJlZiA9IG5ldyBXZWFrUmVmPE1hdGVyaWFsPih0aGlzKTtcbiAgICB0ZXh0dXJlLl9hZGRTcmdiRm9ybWF0TGlzdGVuZXIoa2V5LCAoKSA9PiB7XG4gICAgICBjb25zdCBtYXRlcmlhbCA9IG1hdGVyaWFsUmVmLmRlcmVmKCk7XG4gICAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCB8fCBtYXRlcmlhbC5fYWxsRmllbGRWYXJpYWJsZXMuZ2V0KHNoYWRlclNlbWFudGljKT8udmFsdWVbMV0gIT09IHRleHR1cmUpIHtcbiAgICAgICAgdGV4dHVyZS5fcmVtb3ZlU3JnYkZvcm1hdExpc3RlbmVyKGtleSk7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIG1hdGVyaWFsLl9zZXRQYXJhbWV0ZXJWYWx1ZShmbGFnTmFtZSwgdGV4dHVyZS5pc1NyZ2JGb3JtYXQgPyAxIDogMCk7XG4gICAgICAvLyBUaGUgdXBsb2FkIHJlcGxhY2VkIHRoZSB0ZXh0dXJlJ3MgdmlldzogV2ViR1BVIG11c3QgcmVidWlsZCB0aGUgYmluZCBncm91cHMgYW5kIHJlLXJlY29yZCB0aGUgcmVuZGVyIGJ1bmRsZXNcbiAgICAgIC8vIHRoYXQgYmluZCB0aGUgZm9ybWVyIG9uZSwgc28gdGhhdCB0aGUgdmlldyBhbmQgdGhlIGZsYWcgY2hhbmdlIHRvZ2V0aGVyLlxuICAgICAgbWF0ZXJpYWwuX190ZXh0dXJlU3RhdGVWZXJzaW9uKys7XG4gICAgICBtYXRlcmlhbC5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2luY3JlbWVudEJpbmRpbmdTdGF0ZVZlcnNpb24oKTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmRzIHRoYXQgdGhlIHZhbHVlIG9mIGEgbm9uLXRleHR1cmUgcGFyYW1ldGVyIHdhcyB3cml0dGVuIGluIHBsYWNlIChpbnRvIHRoZSBtZW1vcnkgb2YgaXRzIHZhbHVlIG9iamVjdCkuXG4gICAqIFZhbHVlcyBhcmUgbm90IHBhcnQgb2YgdGhlIHJlbmRlciBzdGF0ZSwgc28gdGhlIHBpcGVsaW5lcyBhcmUga2VwdC5cbiAgICogQGludGVybmFsIENhbGxlZCBmcm9tIHRoZSB0eXBlZCBwYXJhbWV0ZXIgQVBJIChgc2V0UGFyYW1gKVxuICAgKi9cbiAgX25vdGlmeVBhcmFtZXRlclZhbHVlQ2hhbmdlZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fc3RhdGVWZXJzaW9uKys7XG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2luY3JlbWVudFN0YXRlVmVyc2lvbigpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIHNoYXJlZCB2YXJpYWJsZSBvZiBhIHNvbG8gZGF0dW0gcGFyYW1ldGVyIChvbmUgdmFsdWUgZm9yIGV2ZXJ5IG1hdGVyaWFsIG9mIHRoZSB0eXBlKS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0U29sb0RhdHVtVmFyaWFibGUoc2hhZGVyU2VtYW50aWM6IFNoYWRlclNlbWFudGljc05hbWUpOiBTaGFkZXJWYXJpYWJsZSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5Ll9zb2xvRGF0dW1GaWVsZHMuZ2V0KHRoaXMuX19tYXRlcmlhbFR5cGVOYW1lKT8uZ2V0KHNoYWRlclNlbWFudGljKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBlbmdpbmUgdGhlIG1hdGVyaWFsIGJlbG9uZ3MgdG8uXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldEVuZ2luZSgpOiBFbmdpbmUge1xuICAgIHJldHVybiB0aGlzLl9fZW5naW5lO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSB0eXBlZCBwYXJhbWV0ZXJzIG9mIGEgbWF0ZXJpYWwgY3JlYXRlZCBmcm9tIGEgbWF0ZXJpYWwgdHlwZSBzY2hlbWEgKHNlZSBgZGVmaW5lTWF0ZXJpYWxUeXBlYCksIG9yXG4gICAqIHVuZGVmaW5lZCBmb3IgdGhlIG90aGVyIG1hdGVyaWFscy4gVGhlIG1hdGVyaWFsIHR5cGUncyBgY3JlYXRlYCByZXR1cm5zIHRoZSBtYXRlcmlhbCB3aXRoIHRoaXMgcHJvcGVydHkgdHlwZWQuXG4gICAqL1xuICBnZXQgcGFyYW1zKCk6IHVua25vd24ge1xuICAgIGlmICh0aGlzLl9fcGFyYW1zID09PSB1bmRlZmluZWQgJiYgdGhpcy5fbWF0ZXJpYWxUeXBlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMuX19wYXJhbXMgPSB0aGlzLl9tYXRlcmlhbFR5cGUuX2NyZWF0ZVBhcmFtcyh0aGlzKTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19wYXJhbXM7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgYmluZGluZyBvZiBhIHRleHR1cmUgcGFyYW1ldGVyOiBgW3Nsb3QsIHRleHR1cmUsIHNhbXBsZXJdYCwgb3IgdW5kZWZpbmVkIHdoZW4gdGhlIG1hdGVyaWFsIGRvZXMgbm90XG4gICAqIGhhdmUgdGhlIHBhcmFtZXRlci5cbiAgICogQGludGVybmFsIEZvciB0aGUgcmVuZGVyZXJzLCB3aGljaCBuZWVkIHRoZSBzbG90XG4gICAqIEBwYXJhbSBzaGFkZXJTZW1hbnRpYyAtIFRoZSB0ZXh0dXJlIHBhcmFtZXRlclxuICAgKi9cbiAgX2dldFRleHR1cmVCaW5kaW5nKHNoYWRlclNlbWFudGljOiBTaGFkZXJTZW1hbnRpY3NOYW1lKSB7XG4gICAgaWYgKHRoaXMuX2FsbEZpZWxkc0luZm8uaGFzKHNoYWRlclNlbWFudGljKSkge1xuICAgICAgY29uc3QgYXJyYXkgPSB0aGlzLl9hbGxGaWVsZFZhcmlhYmxlcy5nZXQoc2hhZGVyU2VtYW50aWMpITtcbiAgICAgIHJldHVybiBhcnJheS52YWx1ZTtcbiAgICB9XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSB2YWx1ZSBvYmplY3Qgb2YgYSBwYXJhbWV0ZXIgKGEgbWF0aCBvYmplY3QsIG9yIHRoZSBhbmltYXRlZCB2YWx1ZSBib3VuZCB0byBpdCksIG9yIHVuZGVmaW5lZCB3aGVuXG4gICAqIHRoZSBtYXRlcmlhbCBkb2VzIG5vdCBoYXZlIHRoZSBwYXJhbWV0ZXIuXG4gICAqIEBpbnRlcm5hbCBGb3IgdGhlIGVuZ2luZSBjb2RlIHRoYXQgbmVlZHMgdGhlIHZhbHVlIG9iamVjdCBpdHNlbGZcbiAgICogQHBhcmFtIHNoYWRlclNlbWFudGljIC0gVGhlIHBhcmFtZXRlclxuICAgKi9cbiAgX2dldFBhcmFtZXRlclZhbHVlKHNoYWRlclNlbWFudGljOiBTaGFkZXJTZW1hbnRpY3NOYW1lKTogYW55IHtcbiAgICBjb25zdCBpbmZvID0gdGhpcy5fYWxsRmllbGRzSW5mby5nZXQoc2hhZGVyU2VtYW50aWMpO1xuICAgIGlmIChpbmZvICE9IG51bGwpIHtcbiAgICAgIGlmIChpbmZvLnNvbG9EYXR1bSkge1xuICAgICAgICByZXR1cm4gdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX3NvbG9EYXR1bUZpZWxkcy5nZXQodGhpcy5fX21hdGVyaWFsVHlwZU5hbWUpIS5nZXQoc2hhZGVyU2VtYW50aWMpXG4gICAgICAgICAgPy52YWx1ZTtcbiAgICAgIH1cbiAgICAgIHJldHVybiB0aGlzLl9hbGxGaWVsZFZhcmlhYmxlcy5nZXQoc2hhZGVyU2VtYW50aWMpPy52YWx1ZTtcbiAgICB9XG5cbiAgICByZXR1cm4gdm9pZCAwO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgc2hhZGVyIHByb2dyYW0gaXMgcmVhZHkgZm9yIHRoZSBnaXZlbiBwcmltaXRpdmUuXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGNoZWNrIHNoYWRlciByZWFkaW5lc3MgZm9yXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIHNoYWRlciBwcm9ncmFtIGlzIHJlYWR5LCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHB1YmxpYyBpc1NoYWRlclByb2dyYW1SZWFkeShwcmltaXRpdmU6IFByaW1pdGl2ZSk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IHByaW1pdGl2ZUZpbmdlclByaW50ID0gcHJpbWl0aXZlLl9nZXRGaW5nZXJQcmludCgpO1xuICAgIGNvbnN0IGNvbXBvbmVudFN0YXRlVmVyc2lvbiA9IHRoaXMuX3NoYWRlclByb2dyYW1Db21wb25lbnRTdGF0ZVZlcnNpb25NYXAuZ2V0KHByaW1pdGl2ZUZpbmdlclByaW50KTtcbiAgICBpZiAoY29tcG9uZW50U3RhdGVWZXJzaW9uICE9PSBDb21wb25lbnQuZ2V0U3RhdGVWZXJzaW9uKHRoaXMuX19lbmdpbmUpKSB7XG4gICAgICB0aGlzLl9zaGFkZXJQcm9ncmFtVWlkTWFwLmRlbGV0ZShwcmltaXRpdmVGaW5nZXJQcmludCk7XG4gICAgICB0aGlzLl9zaGFkZXJQcm9ncmFtQ29tcG9uZW50U3RhdGVWZXJzaW9uTWFwLmRlbGV0ZShwcmltaXRpdmVGaW5nZXJQcmludCk7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRoaXMuX3NoYWRlclByb2dyYW1VaWRNYXAuaGFzKHByaW1pdGl2ZUZpbmdlclByaW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgcHJvZ3JhbSBVSUQgZm9yIHRoZSBnaXZlbiBwcmltaXRpdmUuXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGdldCB0aGUgc2hhZGVyIHByb2dyYW0gVUlEIGZvclxuICAgKiBAcmV0dXJucyBUaGUgc2hhZGVyIHByb2dyYW0gVUlEIG9yIC0xIGlmIG5vdCBmb3VuZFxuICAgKi9cbiAgZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmU6IFByaW1pdGl2ZSk6IENHQVBJUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IHByaW1pdGl2ZUZpbmdlclByaW50ID0gcHJpbWl0aXZlLl9nZXRGaW5nZXJQcmludCgpO1xuICAgIHJldHVybiB0aGlzLl9zaGFkZXJQcm9ncmFtVWlkTWFwLmdldChwcmltaXRpdmVGaW5nZXJQcmludCkgPz8gLTE7XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBhIHByaW1pdGl2ZSB0byB0aGUgbGlzdCBvZiBwcmltaXRpdmVzIHRoYXQgYmVsb25nIHRvIHRoaXMgbWF0ZXJpYWwuXG4gICAqXG4gICAqIFRoZSBwcmltaXRpdmUgaXMgaGVsZCB3ZWFrbHk6IGEgbWF0ZXJpYWwgdGhhdCBzdGF5cyByZWFjaGFibGUgKGZvciBleGFtcGxlIGEgc2hhcmVkIG1hdGVyaWFsKSBtdXN0IG5vdFxuICAgKiBrZWVwIHRoZSBwcmltaXRpdmVzIGFzc2lnbmVkIHRvIGl0LCBhbmQgd2l0aCB0aGVtIHRoZWlyIENQVSB2ZXJ0ZXggZGF0YSwgYWxpdmUgYWZ0ZXIgdGhleSBhcmUgZGVzdHJveWVkLlxuICAgKiBAaW50ZXJuYWwgQ2FsbGVkIGZyb20gUHJpbWl0aXZlIGNsYXNzIG9ubHlcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdG8gYWRkXG4gICAqL1xuICBfYWRkQmVsb25nUHJpbWl0aXZlKHByaW1pdGl2ZTogUHJpbWl0aXZlKSB7XG4gICAgdGhpcy5fX2JlbG9uZ1ByaW1pdGl2ZXMuc2V0KHByaW1pdGl2ZS5wcmltaXRpdmVVaWQsIG5ldyBXZWFrUmVmKHByaW1pdGl2ZSkpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYWxsIHByaW1pdGl2ZXMgdGhhdCBiZWxvbmcgdG8gdGhpcyBtYXRlcmlhbCBhbmQgYXJlIHN0aWxsIGFsaXZlLlxuICAgKlxuICAgKiBFbnRyaWVzIHdob3NlIHByaW1pdGl2ZSBoYXMgYmVlbiBjb2xsZWN0ZWQgYXJlIHBydW5lZCB3aGlsZSByZXNvbHZpbmcgdGhlIG1hcC5cbiAgICogQHJldHVybnMgQSBNYXAgb2YgcHJpbWl0aXZlIFVJRHMgdG8gdGhlIGxpdmUgUHJpbWl0aXZlIG9iamVjdHNcbiAgICovXG4gIGdldEJlbG9uZ1ByaW1pdGl2ZXMoKSB7XG4gICAgY29uc3QgYmVsb25nUHJpbWl0aXZlczogTWFwPFByaW1pdGl2ZVVJRCwgUHJpbWl0aXZlPiA9IG5ldyBNYXAoKTtcbiAgICBmb3IgKGNvbnN0IFtwcmltaXRpdmVVaWQsIHByaW1pdGl2ZVJlZl0gb2YgdGhpcy5fX2JlbG9uZ1ByaW1pdGl2ZXMpIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZVJlZi5kZXJlZigpO1xuICAgICAgaWYgKHByaW1pdGl2ZSAhPSBudWxsKSB7XG4gICAgICAgIGJlbG9uZ1ByaW1pdGl2ZXMuc2V0KHByaW1pdGl2ZVVpZCwgcHJpbWl0aXZlKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMuX19iZWxvbmdQcmltaXRpdmVzLmRlbGV0ZShwcmltaXRpdmVVaWQpO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gYmVsb25nUHJpbWl0aXZlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgdGhlIHNoYWRlciBwcm9ncmFtIGNyZWF0ZWQgZm9yIHRoaXMgbWF0ZXJpYWwgYW5kIHRoZSBnaXZlbiBwcmltaXRpdmUuXG4gICAqIEBpbnRlcm5hbCBDYWxsZWQgZnJvbSBXZWJHTFN0cmF0ZWd5V2ViR0wyIGFuZCBXZWJHcHVTdHJhdGVneUJhc2ljLCBhZnRlciB0aGUgYmFja2VuZCdzIHNoYWRlciBwcm9ncmFtIGJ1aWxkZXJcbiAgICogKGB3ZWJnbC9XZWJHTFNoYWRlclByb2dyYW1CdWlsZGVyYCwgYHdlYmdwdS9XZWJHcHVTaGFkZXJQcm9ncmFtQnVpbGRlcmApIGNyZWF0ZWQgb3IgZm91bmQgdGhlIHByb2dyYW1cbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdGhlIHByb2dyYW0gd2FzIGNyZWF0ZWQgZm9yXG4gICAqIEBwYXJhbSBwcm9ncmFtVWlkIC0gVGhlIHNoYWRlciBwcm9ncmFtXG4gICAqL1xuICBfcmVnaXN0ZXJTaGFkZXJQcm9ncmFtKHByaW1pdGl2ZTogUHJpbWl0aXZlLCBwcm9ncmFtVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlKSB7XG4gICAgY29uc3QgcHJpbWl0aXZlRmluZ2VyUHJpbnQgPSBwcmltaXRpdmUuX2dldEZpbmdlclByaW50KCk7XG4gICAgdGhpcy5fc2hhZGVyUHJvZ3JhbVVpZE1hcC5zZXQocHJpbWl0aXZlRmluZ2VyUHJpbnQsIHByb2dyYW1VaWQpO1xuICAgIHRoaXMuX3NoYWRlclByb2dyYW1Db21wb25lbnRTdGF0ZVZlcnNpb25NYXAuc2V0KHByaW1pdGl2ZUZpbmdlclByaW50LCBDb21wb25lbnQuZ2V0U3RhdGVWZXJzaW9uKHRoaXMuX19lbmdpbmUpKTtcbiAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50U3RhdGVWZXJzaW9uKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBzaGFkZXIgcHJvcGVydHkgc3RyaW5ncyBmb3IgdmVydGV4IGFuZCBwaXhlbCBzaGFkZXJzLlxuICAgKiBAaW50ZXJuYWxcbiAgICogQHBhcmFtIHByb3BlcnR5U2V0dGVyIC0gRnVuY3Rpb24gdG8gc2V0IHNoYWRlciBwcm9wZXJ0aWVzXG4gICAqIEByZXR1cm5zIE9iamVjdCBjb250YWluaW5nIHZlcnRleCBhbmQgcGl4ZWwgcHJvcGVydHkgc3RyaW5nc1xuICAgKi9cbiAgX2dldFByb3BlcnRpZXMoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcHJvcGVydHlTZXR0ZXJPZkdsb2JhbERhdGFSZXBvc2l0b3J5OiBnZXRTaGFkZXJQcm9wZXJ0eUZ1bmNPZkdsb2JhbERhdGFSZXBvc2l0b3J5LFxuICAgIHByb3BlcnR5U2V0dGVyT2ZNYXRlcmlhbDogZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZNYXRlcmlhbFxuICApIHtcbiAgICBsZXQgdmVydGV4UHJvcGVydGllc1N0ciA9ICcnO1xuICAgIGxldCBwaXhlbFByb3BlcnRpZXNTdHIgPSAnJztcbiAgICB0aGlzLl9hbGxGaWVsZHNJbmZvLmZvckVhY2goaW5mbyA9PiB7XG4gICAgICBpZiAoaW5mbyEuc3RhZ2UgPT09IFNoYWRlclR5cGUuVmVydGV4U2hhZGVyIHx8IGluZm8hLnN0YWdlID09PSBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyKSB7XG4gICAgICAgIHZlcnRleFByb3BlcnRpZXNTdHIgKz0gcHJvcGVydHlTZXR0ZXJPZk1hdGVyaWFsKGVuZ2luZSwgdGhpcy5fX21hdGVyaWFsVHlwZU5hbWUsIGluZm8hKTtcbiAgICAgIH1cbiAgICAgIGlmIChpbmZvIS5zdGFnZSA9PT0gU2hhZGVyVHlwZS5QaXhlbFNoYWRlciB8fCBpbmZvIS5zdGFnZSA9PT0gU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcikge1xuICAgICAgICBwaXhlbFByb3BlcnRpZXNTdHIgKz0gcHJvcGVydHlTZXR0ZXJPZk1hdGVyaWFsKGVuZ2luZSwgdGhpcy5fX21hdGVyaWFsVHlwZU5hbWUsIGluZm8hKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgICBjb25zdCBnbG9iYWxEYXRhUmVwb3NpdG9yeSA9IGVuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeTtcbiAgICBbdmVydGV4UHJvcGVydGllc1N0ciwgcGl4ZWxQcm9wZXJ0aWVzU3RyXSA9IGdsb2JhbERhdGFSZXBvc2l0b3J5Ll9hZGRQcm9wZXJ0aWVzU3RyKFxuICAgICAgdmVydGV4UHJvcGVydGllc1N0cixcbiAgICAgIHBpeGVsUHJvcGVydGllc1N0cixcbiAgICAgIHByb3BlcnR5U2V0dGVyT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeVxuICAgICk7XG4gICAgcmV0dXJuIHsgdmVydGV4UHJvcGVydGllc1N0ciwgcGl4ZWxQcm9wZXJ0aWVzU3RyIH07XG4gIH1cblxuICAvLyBzZXRNYXRlcmlhbE5vZGUobWF0ZXJpYWxOb2RlOiBBYnN0cmFjdE1hdGVyaWFsTm9kZSkge1xuICAvLyAgIHRoaXMuX19tYXRlcmlhbE5vZGUgPSBtYXRlcmlhbE5vZGU7XG4gIC8vIH1cblxuICAvLy9cbiAgLy8vIEdldHRlcnNcbiAgLy8vXG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgbWF0ZXJpYWwgaXMgaW4gYmxlbmQgbW9kZS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBhbHBoYSBtb2RlIGlzIEJsZW5kLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGlzQmxlbmQoKSB7XG4gICAgaWYgKHRoaXMuYWxwaGFNb2RlID09PSBBbHBoYU1vZGUuQmxlbmQpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgcmVuZGVyIHF1ZXVlIG9mIHRoaXMgbWF0ZXJpYWwgbWF5IHdyaXRlIGRlcHRoOiBhIGJsZW5kZWQgbWF0ZXJpYWwgd3JpdGVzIGRlcHRoIG9ubHkgd2l0aFxuICAgKiBgcmVuZGVyU3RhdGUuZGVwdGhXcml0ZVdoZW5CbGVuZGAuIFRoZSByZW5kZXIgcXVldWVzIGFwcGx5IGl0IGJ5IHRoZWlyIG9yZGVyOyBidWZmZXItbGVzcyBkcmF3cywgd2hpY2ggaGF2ZSBub1xuICAgKiBxdWV1ZSwgYXNrIHRoaXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2lzUXVldWVEZXB0aFdyaXRhYmxlKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLmFscGhhTW9kZSAhPT0gQWxwaGFNb2RlLkJsZW5kIHx8IHRoaXMucmVuZGVyU3RhdGUuZGVwdGhXcml0ZVdoZW5CbGVuZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIG1hdGVyaWFsIGlzIHRyYW5zbHVjZW50IGJ1dCBub3QgaW4gYmxlbmQgbW9kZS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBhbHBoYSBtb2RlIGlzIE9wYXF1ZSBvciBNYXNrIGFuZCB0aGUgbWF0ZXJpYWwgaXMgdHJhbnNsdWNlbnRcbiAgICovXG4gIGlzVHJhbnNsdWNlbnRPcGFxdWUoKSB7XG4gICAgaWYgKHRoaXMuYWxwaGFNb2RlICE9PSBBbHBoYU1vZGUuQmxlbmQgJiYgdGhpcy5pc1RyYW5zbHVjZW50KSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgbWF0ZXJpYWwgaXMgZWl0aGVyIGluIGJsZW5kIG1vZGUgb3IgdHJhbnNsdWNlbnQuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgaW4gYmxlbmQgbW9kZSBvciB0cmFuc2x1Y2VudCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBpc0JsZW5kT3JUcmFuc2x1Y2VudCgpIHtcbiAgICBpZiAodGhpcy5hbHBoYU1vZGUgPT09IEFscGhhTW9kZS5CbGVuZCB8fCB0aGlzLmlzVHJhbnNsdWNlbnQpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoZSBtYXRlcmlhbCBpcyBpbiBvcGFxdWUgbW9kZS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBhbHBoYSBtb2RlIGlzIE9wYXF1ZSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBpc09wYXF1ZSgpIHtcbiAgICByZXR1cm4gdGhpcy5hbHBoYU1vZGUgPT09IEFscGhhTW9kZS5PcGFxdWU7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoZSBtYXRlcmlhbCBpcyBpbiBtYXNrIG1vZGUuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYWxwaGEgbW9kZSBpcyBNYXNrLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGlzTWFzaygpIHtcbiAgICByZXR1cm4gdGhpcy5hbHBoYU1vZGUgPT09IEFscGhhTW9kZS5NYXNrO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1hdGVyaWFsIHR5cGUgSUQuXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCB0eXBlIElEXG4gICAqL1xuICBnZXQgbWF0ZXJpYWxUSUQoKTogTWF0ZXJpYWxUSUQge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxUaWQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbiBhcnJheSBvZiBhbGwgZmllbGQgaW5mb3JtYXRpb24gZm9yIHRoaXMgbWF0ZXJpYWwuXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIHNoYWRlciBzZW1hbnRpY3MgaW5mb3JtYXRpb25cbiAgICovXG4gIGdldCBmaWVsZHNJbmZvQXJyYXkoKSB7XG4gICAgcmV0dXJuIEFycmF5LmZyb20odGhpcy5fYWxsRmllbGRzSW5mby52YWx1ZXMoKSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBhbHBoYSBtb2RlIG9mIHRoZSBtYXRlcmlhbC5cbiAgICogQHJldHVybnMgVGhlIGFscGhhIG1vZGVcbiAgICovXG4gIGdldCBhbHBoYU1vZGUoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19hbHBoYU1vZGU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgYWxwaGEgbW9kZSBvZiB0aGUgbWF0ZXJpYWwuXG4gICAqIFRoaXMgd2lsbCBpbnZhbGlkYXRlIHNoYWRlcnMgYW5kIHVwZGF0ZSB0aGUgcmVuZGVyIHN0YXRlIGtleS5cbiAgICogQHBhcmFtIG1vZGUgLSBUaGUgYWxwaGEgbW9kZSB0byBzZXRcbiAgICovXG4gIHNldCBhbHBoYU1vZGUobW9kZTogQWxwaGFNb2RlRW51bSkge1xuICAgIGlmIChtb2RlID09PSB0aGlzLl9fYWxwaGFNb2RlKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19hbHBoYU1vZGUgPSBtb2RlO1xuICAgIHRoaXMuX29uUmVuZGVyU3RhdGVDaGFuZ2VkKCk7XG4gICAgLy8gVGhlIGFscGhhIG1vZGUgY2hvb3NlcyBzaGFkZXIgZGVmaW5lcyAoUk5fSVNfQUxQSEFfTU9ERV8qKS5cbiAgICB0aGlzLm1ha2VTaGFkZXJzSW52YWxpZGF0ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIG1hdGVyaWFsIGlzIHRyYW5zbHVjZW50IChgS0hSX21hdGVyaWFsc190cmFuc21pc3Npb25gKTogaXQgaXMgZHJhd24gYWZ0ZXIgdGhlIG9wYXF1ZSBtYXRlcmlhbHMgYW5kXG4gICAqIHJlYWRzIHRoZSBiYWNrIGJ1ZmZlci5cbiAgICovXG4gIGdldCBpc1RyYW5zbHVjZW50KCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9faXNUcmFuc2x1Y2VudDtcbiAgfVxuXG4gIHNldCBpc1RyYW5zbHVjZW50KHZhbHVlOiBib29sZWFuKSB7XG4gICAgaWYgKHZhbHVlICE9PSB0aGlzLl9faXNUcmFuc2x1Y2VudCkge1xuICAgICAgdGhpcy5fX2lzVHJhbnNsdWNlbnQgPSB2YWx1ZTtcbiAgICAgIHRoaXMuX29uUmVuZGVyU3RhdGVDaGFuZ2VkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVuaXF1ZSBtYXRlcmlhbCBJRC5cbiAgICogQHJldHVybnMgVGhlIG1hdGVyaWFsIFVJRFxuICAgKi9cbiAgZ2V0IG1hdGVyaWFsVUlEKCk6IE1hdGVyaWFsVUlEIHtcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsVWlkO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1hdGVyaWFsIHNlcmlhbCBJRCB3aXRoaW4gdGhlIG1hdGVyaWFsIHR5cGUuXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBTSURcbiAgICovXG4gIGdldCBtYXRlcmlhbFNJRCgpOiBNYXRlcmlhbFNJRCB7XG4gICAgcmV0dXJuIHRoaXMuX19tYXRlcmlhbFNpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtYXRlcmlhbCBzdXBwb3J0cyBza2lubmluZy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBza2lubmluZyBpcyBzdXBwb3J0ZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0IGlzU2tpbm5pbmcoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX21hdGVyaWFsQ29udGVudC5pc1NraW5uaW5nO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1hdGVyaWFsIHN1cHBvcnRzIG1vcnBoaW5nLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIG1vcnBoaW5nIGlzIHN1cHBvcnRlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBnZXQgaXNNb3JwaGluZygpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fbWF0ZXJpYWxDb250ZW50LmlzTW9ycGhpbmc7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoaXMgbWF0ZXJpYWwgc3VwcG9ydHMgbGlnaHRpbmcuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgbGlnaHRpbmcgaXMgc3VwcG9ydGVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc0xpZ2h0aW5nKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9tYXRlcmlhbENvbnRlbnQuaXNMaWdodGluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYXRlcmlhbCB0eXBlIG5hbWUuXG4gICAqIFRoaXMgaW5jbHVkZXMgdGhlIGZ1bGwgdHlwZSBuYW1lIHdpdGggdmFyaWF0aW9uIGlkZW50aWZpZXIgZm9yIGludGVybmFsIHVzZS5cbiAgICogQHJldHVybnMgVGhlIG1hdGVyaWFsIHR5cGUgbmFtZVxuICAgKi9cbiAgZ2V0IG1hdGVyaWFsVHlwZU5hbWUoKTogc3RyaW5nIHtcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsVHlwZU5hbWU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgYmFzZSBtYXRlcmlhbCBuYW1lIHdpdGhvdXQgdmFyaWF0aW9uIGlkZW50aWZpZXIuXG4gICAqIFRoaXMgaXMgdGhlIGh1bWFuLXJlYWRhYmxlIG1hdGVyaWFsIHR5cGUgbmFtZSAoZS5nLiwgXCJQYnJVYmVyXCIsIFwiQ2xhc3NpY1ViZXJcIikuXG4gICAqIEByZXR1cm5zIFRoZSBiYXNlIG1hdGVyaWFsIG5hbWVcbiAgICovXG4gIGdldCBiYXNlTWF0ZXJpYWxOYW1lKCk6IHN0cmluZyB7XG4gICAgcmV0dXJuIHRoaXMuX21hdGVyaWFsQ29udGVudC5nZXRCYXNlTWF0ZXJpYWxOYW1lKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF0ZXJpYWwgdmFyaWF0aW9uIGlkZW50aWZpZXIuXG4gICAqIFRoaXMgcmVwcmVzZW50cyB0aGUgcGFyYW1ldGVyIHZhcmlhdGlvbiBwYXJ0IG9mIHRoZSBtYXRlcmlhbCB0eXBlLlxuICAgKiBAcmV0dXJucyBUaGUgdmFyaWF0aW9uIGlkZW50aWZpZXIgc3RyaW5nXG4gICAqL1xuICBnZXQgbWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyKCk6IHN0cmluZyB7XG4gICAgcmV0dXJuIHRoaXMuX21hdGVyaWFsQ29udGVudC5nZXRNYXRlcmlhbFZhcmlhdGlvbklkZW50aWZpZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IHN0YXRlIHZlcnNpb24gb2YgdGhpcyBtYXRlcmlhbC5cbiAgICogVGhpcyBpcyBpbmNyZW1lbnRlZCB3aGVuZXZlciB0aGUgbWF0ZXJpYWwncyBzdGF0ZSBjaGFuZ2VzLlxuICAgKiBAcmV0dXJucyBUaGUgc3RhdGUgdmVyc2lvbiBudW1iZXJcbiAgICovXG4gIGdldCBzdGF0ZVZlcnNpb24oKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX3N0YXRlVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnZhbGlkYXRlcyBhbGwgc2hhZGVyIHByb2dyYW1zIGFzc29jaWF0ZWQgd2l0aCB0aGlzIG1hdGVyaWFsLlxuICAgKiBUaGlzIGZvcmNlcyBzaGFkZXIgcmVjb21waWxhdGlvbiBvbiB0aGUgbmV4dCByZW5kZXIuXG4gICAqL1xuICBtYWtlU2hhZGVyc0ludmFsaWRhdGUoKSB7XG4gICAgdGhpcy5fc2hhZGVyUHJvZ3JhbVVpZE1hcC5jbGVhcigpO1xuICAgIHRoaXMuX3NoYWRlclByb2dyYW1Db21wb25lbnRTdGF0ZVZlcnNpb25NYXAuY2xlYXIoKTtcbiAgICB0aGlzLl9fc3RhdGVWZXJzaW9uKys7XG4gICAgdGhpcy5fX2luY3JlbWVudFBpcGVsaW5lU3RhdGVWZXJzaW9uKCk7XG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2luY3JlbWVudFN0YXRlVmVyc2lvbigpO1xuICB9XG5cbiAgdXBkYXRlU3RhdGVWZXJzaW9uKCkge1xuICAgIHRoaXMuX19zdGF0ZVZlcnNpb24rKztcbiAgICAvLyBDYWxsZWQgd2hlbiB0aGUgc2hhZGVyIHByb2dyYW0gY2FjaGUgbWlzc2VzLCBzbyBhIG5ldyBHUFVTaGFkZXJNb2R1bGVcbiAgICAvLyB3aWxsIGJlIGNyZWF0ZWQuIFRoZSByZW5kZXIgcGlwZWxpbmUgZW1iZWRzIHRoZSBtb2R1bGUgYW5kIG11c3QgYmVcbiAgICAvLyByZWJ1aWx0IGFzIHdlbGwuXG4gICAgdGhpcy5fX2luY3JlbWVudFBpcGVsaW5lU3RhdGVWZXJzaW9uKCk7XG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2luY3JlbWVudFN0YXRlVmVyc2lvbigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnNpb24gdGhhdCBpcyBidW1wZWQgb25seSB3aGVuIHRoZSByZW5kZXIgcGlwZWxpbmVcbiAgICogY29uZmlndXJhdGlvbiBjaGFuZ2VzIChzaGFkZXIgcHJvZ3JhbSwgYmxlbmQgc3RhdGUsIGN1bGwgbW9kZSwgLi4uKS5cbiAgICogVW5pZm9ybSBwYXJhbWV0ZXIgdXBkYXRlcyBkbyBub3QgYWZmZWN0IHRoaXMgdmVyc2lvbi5cbiAgICogQHJldHVybnMgVGhlIHBpcGVsaW5lIHN0YXRlIHZlcnNpb24gbnVtYmVyXG4gICAqL1xuICBnZXQgcGlwZWxpbmVTdGF0ZVZlcnNpb24oKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX3BpcGVsaW5lU3RhdGVWZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnNpb24gdGhhdCBpcyBidW1wZWQgb25seSB3aGVuIHRleHR1cmUgb3Igc2FtcGxlciBiaW5kaW5nc1xuICAgKiBjaGFuZ2UuIFVzZWQgdG8gaW52YWxpZGF0ZSBXZWJHUFUgYmluZCBncm91cHMgYW5kIHJlbmRlciBidW5kbGVzLlxuICAgKiBAcmV0dXJucyBUaGUgdGV4dHVyZSBiaW5kaW5nIHN0YXRlIHZlcnNpb24gbnVtYmVyXG4gICAqL1xuICBnZXQgdGV4dHVyZVN0YXRlVmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZVN0YXRlVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgbm9kZSBKU09OIGRhdGEgZm9yIG5vZGUtYmFzZWQgbWF0ZXJpYWxzLlxuICAgKiBUaGlzIGlzIHVzZWQgYnkgUkhPRE9OSVRFX21hdGVyaWFsc19ub2RlIGV4dGVuc2lvbi5cbiAgICogQHJldHVybnMgVGhlIHNoYWRlciBub2RlIEpTT04gZGF0YSwgb3IgdW5kZWZpbmVkIGlmIG5vdCBhIG5vZGUtYmFzZWQgbWF0ZXJpYWxcbiAgICovXG4gIGdldCBzaGFkZXJOb2RlSnNvbigpOiB1bmtub3duIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlck5vZGVKc29uO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHNoYWRlciBub2RlIEpTT04gZGF0YSBmb3Igbm9kZS1iYXNlZCBtYXRlcmlhbHMuXG4gICAqIFRoaXMgbWFya3MgdGhlIG1hdGVyaWFsIGFzIGEgbm9kZS1iYXNlZCBjdXN0b20gc2hhZGVyIG1hdGVyaWFsLlxuICAgKiBAcGFyYW0ganNvbiAtIFRoZSBzaGFkZXIgbm9kZSBKU09OIGRhdGFcbiAgICovXG4gIHNldCBzaGFkZXJOb2RlSnNvbihqc29uOiB1bmtub3duIHwgdW5kZWZpbmVkKSB7XG4gICAgdGhpcy5fX3NoYWRlck5vZGVKc29uID0ganNvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB1bmlmb3JtIHZhbHVlcyBmb3Igbm9kZS1iYXNlZCBtYXRlcmlhbHMuXG4gICAqIEByZXR1cm5zIFRoZSB1bmlmb3JtIHZhbHVlcyBvYmplY3QsIG9yIHVuZGVmaW5lZCBpZiBub3Qgc2V0XG4gICAqL1xuICBnZXQgc2hhZGVyTm9kZVVuaWZvcm1zKCk6IHsgW25hbWU6IHN0cmluZ106IG51bWJlciB8IG51bWJlcltdIH0gfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyTm9kZVVuaWZvcm1zO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHVuaWZvcm0gdmFsdWVzIGZvciBub2RlLWJhc2VkIG1hdGVyaWFscy5cbiAgICogQHBhcmFtIHVuaWZvcm1zIC0gVGhlIHVuaWZvcm0gdmFsdWVzIG9iamVjdFxuICAgKi9cbiAgc2V0IHNoYWRlck5vZGVVbmlmb3Jtcyh1bmlmb3JtczogeyBbbmFtZTogc3RyaW5nXTogbnVtYmVyIHwgbnVtYmVyW10gfSB8IHVuZGVmaW5lZCkge1xuICAgIHRoaXMuX19zaGFkZXJOb2RlVW5pZm9ybXMgPSB1bmlmb3JtcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtYXRlcmlhbCBpcyBhIG5vZGUtYmFzZWQgY3VzdG9tIHNoYWRlciBtYXRlcmlhbC5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGlzIGlzIGEgbm9kZS1iYXNlZCBtYXRlcmlhbCAoaGFzIHNoYWRlck5vZGVKc29uIHNldClcbiAgICovXG4gIGdldCBpc05vZGVCYXNlZE1hdGVyaWFsKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyTm9kZUpzb24gIT0gbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgbm9kZSBmaWxlIG5hbWUgZm9yIGV4cG9ydC5cbiAgICogVGhpcyBpcyB1c2VkIHRvIHNwZWNpZnkgdGhlIC5ybW4gZmlsZSBuYW1lIGluIHRoZSBSSE9ET05JVEVfbWF0ZXJpYWxzX25vZGUgZXh0ZW5zaW9uLlxuICAgKiBAcmV0dXJucyBUaGUgc2hhZGVyIG5vZGUgZmlsZSBuYW1lLCBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0IHNoYWRlck5vZGVGaWxlTmFtZSgpOiBzdHJpbmcgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyTm9kZUZpbGVOYW1lO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHNoYWRlciBub2RlIGZpbGUgbmFtZSBmb3IgZXhwb3J0LlxuICAgKiBAcGFyYW0gZmlsZU5hbWUgLSBUaGUgLnJtbiBmaWxlIG5hbWUgdG8gdXNlIGluIHRoZSBSSE9ET05JVEVfbWF0ZXJpYWxzX25vZGUgZXh0ZW5zaW9uXG4gICAqL1xuICBzZXQgc2hhZGVyTm9kZUZpbGVOYW1lKGZpbGVOYW1lOiBzdHJpbmcgfCB1bmRlZmluZWQpIHtcbiAgICB0aGlzLl9fc2hhZGVyTm9kZUZpbGVOYW1lID0gZmlsZU5hbWU7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFRQSxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLGdCQUFnQjtBQUV6QixTQUFTLGlCQUFxQztBQUM5QyxTQUFTLHVCQUF1QjtBQU1oQyxTQUFTLGtCQUFrQjtBQUczQixTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLHNCQUFzQjtBQUMvQixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHVCQUF1QjtBQUVoQyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLGNBQWM7QUFNdkI7QUFBQSxFQUNFO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsT0FDSztBQUNQLFNBQVMsNkJBQXFEO0FBTTlELElBQU0scUJBQXFCLG9CQUFJLFFBQW1EO0FBTzNFLFNBQVMsb0JBQW9CLGtCQUFrQztBQUNwRSxTQUFPLEdBQUcsZ0JBQWdCO0FBQzVCO0FBT08sU0FBUyxtQkFBbUIsTUFBc0I7QUFDdkQsTUFBSSxLQUFLLFdBQVcsT0FBTyxHQUFHO0FBQzVCLFVBQU0sUUFBUSxLQUFLLFFBQVEsR0FBRztBQUM5QixVQUFNLFVBQVUsU0FBUyxJQUFJLEtBQUssTUFBTSxHQUFHLEtBQUssSUFBSSxNQUFNLE1BQU0sR0FBRyxFQUFFO0FBQ3JFLFdBQU8sR0FBRyxNQUFNO0FBQUEsRUFDbEI7QUFDQSxTQUFPO0FBQ1Q7QUFNQSxTQUFTLHVCQUNQLGtCQUNBLGdCQUNBLFVBQ0EsU0FDQTtBQUNBLE1BQUksV0FBVyxtQkFBbUIsSUFBSSxPQUFPO0FBQzdDLE1BQUksWUFBWSxNQUFNO0FBQ3BCLGVBQVcsb0JBQUksSUFBSTtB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aUJBQXNDO0FBQ3hDLFdBQU8sS0FBS2U7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsSUFBSSxlQUFlLE1BQTJCO0FBQzVDLFNBQUtBLEtBQW1CO0FBQUEsRUFDMUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxxQkFBd0U7QUFDMUUsV0FBTyxLQUFLQztBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxtQkFBbUIsVUFBNkQ7QUFDbEYsU0FBS0EsS0FBdUI7QUFBQSxFQUM5QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLHNCQUErQjtBQUNqQyxXQUFPLEtBQUtELE1BQW9CO0FBQUEsRUFDbEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxJQUFJLHFCQUF5QztBQUMzQyxXQUFPLEtBQUtFO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLG1CQUFtQixVQUE4QjtBQUNuRCxTQUFLQSxLQUF1QjtBQUFBLEVBQzlCO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fYmVsb25nUHJpbWl0aXZlcyIsICJfX21hdGVyaWFsVWlkIiwgIl9fbWF0ZXJpYWxTaWQiLCAiX19hbHBoYU1vZGUiLCAiX19pc1RyYW5zbHVjZW50IiwgIl9fcmVuZGVyU3RhdGUiLCAiX19yZW5kZXJTdGF0ZUtleSIsICJfX3N0ZW5jaWxLZXlJZCIsICJfX2lzRHJhd09yZGVySW5kZXBlbmRlbnQiLCAiX19jb2xvcldyaXRlTWFza0JpdHMiLCAiX19zdGF0ZVZlcnNpb24iLCAiX19waXBlbGluZVN0YXRlVmVyc2lvbiIsICJfX3RleHR1cmVTdGF0ZVZlcnNpb24iLCAiX19zaGFkZXJEZWZpbmVzIiwgIl9fcGFyYW1zIiwgIl9fdGV4dHVyZUJpbmRpbmdTaWduYXR1cmUiLCAiX190ZXh0dXJlQmluZGluZ1NpZ25hdHVyZVZlcnNpb24iLCAiX19zYW1wbGVyQXNzaWdubWVudCIsICJfX3NhbXBsZXJBc3NpZ25tZW50VmVyc2lvbiIsICJfX211bHRpRHJhd1N0YXRlS2V5IiwgIl9fbXVsdGlEcmF3U3RhdGVLZXlWZXJzaW9uIiwgIl9fZW5naW5lIiwgIl9fbWF0ZXJpYWxUaWQiLCAiX19tYXRlcmlhbFR5cGVOYW1lIiwgIl9faW5jcmVtZW50UGlwZWxpbmVTdGF0ZVZlcnNpb24iLCAiX19iaW5kQW5pbWF0ZWRWYWx1ZVRvIiwgIl9fdXBkYXRlU3JnYkZvcm1hdEZsYWciLCAiX19zaGFkZXJOb2RlSnNvbiIsICJfX3NoYWRlck5vZGVVbmlmb3JtcyIsICJfX3NoYWRlck5vZGVGaWxlTmFtZSJdCn0K
