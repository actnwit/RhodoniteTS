// src/foundation/materials/core/Material.ts
import { Component } from "../../core/Component.js";
import { RnObject } from "../../core/RnObject.js";
import { TextureParameter } from "../../definitions/index.js";
import { AlphaMode } from "../../definitions/AlphaMode.js";
import { Blend } from "../../definitions/Blend.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { AnimatedQuaternion } from "../../math/AnimatedQuaternion.js";
import { AnimatedScalar } from "../../math/AnimatedScalar.js";
import { AnimatedVector2 } from "../../math/AnimatedVector2.js";
import { AnimatedVector3 } from "../../math/AnimatedVector3.js";
import { AnimatedVector4 } from "../../math/AnimatedVector4.js";
import { AnimatedVectorN } from "../../math/AnimatedVectorN.js";
import { MathClassUtil } from "../../math/MathClassUtil.js";
import { Is } from "../../misc/Is.js";
import { Logger } from "../../misc/Logger.js";
import { Sampler } from "../../textures/Sampler.js";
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
    this.ts = /* @__PURE__ */ new Map();
    // Ids
    this._shaderProgramUidMap = /* @__PURE__ */ new Map();
    // Tracks component buffer layout version per primitive to invalidate shaders when new BufferViews are added
    this._shaderProgramComponentStateVersionMap = /* @__PURE__ */ new Map();
    this.zs = -1;
    this.Bs = -1;
    // material serial Id in the material type
    // Common Rendering States
    this.Cs = AlphaMode.Opaque;
    this.zWriteWhenBlend = false;
    this.colorWriteMask = [true, true, true, true];
    this.isTranslucent = false;
    this.cullFace = true;
    // If true, enable gl.CULL_FACE
    this.cullFrontFaceCCW = true;
    this.cullFaceBack = true;
    // if true, cull back face. if false, cull front face
    this.Ds = false;
    this.ns = Blend.EquationFuncAdd;
    // gl.FUNC_ADD
    this.os = Blend.EquationFuncAdd;
    // gl.FUNC_ADD
    this.ps = Blend.One;
    // Not SrcAlpha. Because In Rhodonite, premultiplied alpha is used
    this.qs = Blend.OneMinusSrcAlpha;
    // gl.ONE_MINUS_SRC_ALPHA
    this.rs = Blend.One;
    // gl.ONE
    this.ss = Blend.OneMinusSrcAlpha;
    // gl.ONE_MINUS_SRC_ALPHA
    this.Ti = 0;
    // Incremented only when the render pipeline configuration changes (shader
    // program, blend state, cull mode, ...). Uniform value updates do not need a
    // new pipeline, so they must not bump this version.
    this.Es = 0;
    // Incremented only when texture/sampler bindings change. WebGPU bind groups
    // must be recreated for these changes, while uniform updates are written to
    // the storage buffer and leave the bind groups untouched.
    this.us = 0;
    this.ae = "";
    this.ms = /* @__PURE__ */ new Set();
    this.Hs = "";
    this.Is = -1;
    this.xs = "";
    this.Js = -1;
    this.c = engine;
    this._materialContent = materialNode;
    this.As = materialTid;
    this.zs = materialUid;
    this.Bs = materialSid;
    this.ls = materialTypeName;
  }
  /**
   * Adds a shader define directive that will be included in shader compilation.
   * This will invalidate existing shaders and require recompilation.
   * @param define - The define directive to add (e.g., "USE_NORMAL_MAPPING")
   */
  addShaderDefine(define) {
    this.ms.add(define);
    this.makeShadersInvalidate();
  }
  /**
   * Removes a shader define directive from the material.
   * This will invalidate existing shaders and require recompilation.
   * @param define - The define directive to remove
   */
  removeShaderDefine(define) {
    this.ms.delete(define);
    this.makeShadersInvalidate();
  }
  /**
   * Gets all shader define directives currently set on this material.
   * @returns A Set containing all shader defines
   */
  getShaderDefines() {
    return this.ms;
  }
  /**
   * Checks if a specific shader define directive is set on this material.
   * @param define - The define directive to check for
   * @returns True if the define is set, false otherwise
   */
  isShaderDefine(define) {
    return this.ms.has(define);
  }
  /**
   * Calculates and updates the material's fingerprint based on current state.
   * The fingerprint is used for shader program caching and state comparison.
   * @internal
   */
  calcFingerPrint() {
    let str = "";
    str += this.alphaMode.index;
    str += this.blendFuncSrcFactor.webgpu;
    str += this.blendFuncDstFactor.webgpu;
    str += this.blendFuncAlphaSrcFactor.webgpu;
    str += this.blendFuncAlphaDstFactor.webgpu;
    str += this.blendEquationMode.webgpu;
    str += this.blendEquationModeAlpha.webgpu;
    str += this.cullFace ? "1" : "0";
    str += this.cullFrontFaceCCW ? "1" : "0";
    str += this.cullFaceBack ? "1" : "0";
    if (str !== this.ae) {
      this.ae = str;
      this.ws();
    }
  }
  ws() {
    this.Es++;
    this.c.materialRepository._incrementBindingStateVersion();
  }
  /**
   * Gets the current fingerprint of the material.
   * @returns The material's fingerprint string
   * @internal
   */
  _getFingerPrint() {
    return this.ae;
  }
  /**
   * Signature of the texture/sampler bindings and the true uniforms that are set per
   * material in WebGL2 mode. Materials with the same signature can share one
   * multi-draw batch (their per-draw state differs only in the data texture row).
   * @internal
   */
  _getTextureBindingSignature() {
    var _a, _b, _c, _d, _e;
    if (this.Is === this.Ti) {
      return this.Hs;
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
    this.Hs = str;
    this.Is = this.Ti;
    return str;
  }
  /**
   * Key of the material state that must be identical for a multi-draw batch:
   * material type, shader semantics variant, shader defines, pipeline fingerprint,
   * texture bindings and true-uniform values.
   * @internal
   */
  _getMultiDrawStateKey() {
    if (this.Js === this.Ti) {
      return this.xs;
    }
    this.xs = `${this.ls}|${this._materialContent.getMaterialSemanticsVariantName()}|${[
      ...this.ms
    ].sort().join(",")}|${this.ae}|${this._getTextureBindingSignature()}`;
    this.Js = this.Ti;
    return this.xs;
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
   * Sets a parameter value for the specified shader semantic.
   * The parameter can be a static value or an animated value.
   * @param shaderSemanticName - The shader semantic name to set the parameter for
   * @param value - The value to set (can be static or animated)
   */
  setParameter(shaderSemanticName, value) {
    const info = this._allFieldsInfo.get(shaderSemanticName);
    if (info != null) {
      let valueObj;
      if (info.soloDatum) {
        valueObj = this.c.materialRepository._soloDatumFields.get(this.ls).get(shaderSemanticName);
      } else {
        valueObj = this._allFieldVariables.get(shaderSemanticName);
      }
      if (this._isAnimatedValue(value)) {
        value.setFloat32Array(valueObj.value._v);
        valueObj.value = value;
        this.Ti++;
        this.c.materialRepository._incrementStateVersion();
        this.calcFingerPrint();
      } else {
        const updated = MathClassUtil._setForce(valueObj.value, value);
        if (updated) {
          this.Ti++;
          this.c.materialRepository._incrementStateVersion();
          this.calcFingerPrint();
        }
      }
    }
  }
  /**
   * Sets a texture parameter for the specified shader semantic.
   * If the texture has transparency, the material's alpha mode may be automatically set to Blend.
   * @param shaderSemantic - The shader semantic name for the texture
   * @param texture - The texture to assign
   * @param sampler - Optional sampler to use with the texture. If not provided, uses default sampler
   */
  setTextureParameter(shaderSemantic, texture, sampler) {
    if (Is.not.exist(sampler)) {
      const defaultSampler = new Sampler(this.c, {
        magFilter: TextureParameter.Linear,
        minFilter: TextureParameter.Linear,
        wrapS: TextureParameter.Repeat,
        wrapT: TextureParameter.Repeat
      });
      sampler = defaultSampler;
    }
    if (!sampler.created) {
      sampler.create();
    }
    if (this._allFieldsInfo.has(shaderSemantic)) {
      const array = this._allFieldVariables.get(shaderSemantic);
      if (array.value[1] === texture && array.value[2] === sampler) {
        return;
      }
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
      if (shaderSemantic === "diffuseColorTexture" || shaderSemantic === "baseColorTexture") {
        if (texture.isTransparent) {
          this.alphaMode = AlphaMode.Blend;
        }
      }
      this.Ti++;
      this.us++;
      this.c.materialRepository._incrementStateVersion();
      this.c.materialRepository._incrementBindingStateVersion();
      this.calcFingerPrint();
    }
  }
  /**
   * Gets the texture parameter for the specified shader semantic.
   * @param shaderSemantic - The shader semantic name to get the texture for
   * @returns The texture parameter array or undefined if not found
   */
  getTextureParameter(shaderSemantic) {
    if (this._allFieldsInfo.has(shaderSemantic)) {
      const array = this._allFieldVariables.get(shaderSemantic);
      return array.value;
    }
    return void 0;
  }
  /**
   * Sets a texture parameter from a Promise that resolves to a texture.
   * This is useful for asynchronous texture loading.
   * @param shaderSemantic - The shader semantic name for the texture
   * @param promise - A Promise that resolves to the texture
   */
  setTextureParameterAsPromise(shaderSemantic, promise) {
    promise.then((texture) => {
      if (this._allFieldsInfo.has(shaderSemantic)) {
        const array = this._allFieldVariables.get(shaderSemantic);
        if (array.value[1] === texture) {
          return;
        }
        const shaderVariable = {
          value: [array.value[0], texture],
          info: array.info
        };
        this._allFieldVariables.set(shaderSemantic, shaderVariable);
        if (!array.info.isInternalSetting) {
          this._autoFieldVariablesOnly.set(shaderSemantic, shaderVariable);
          if (CompositionType.isTexture(array.info.compositionType)) {
            this._autoTextureFieldVariablesOnly.set(shaderSemantic, shaderVariable);
          }
        }
        if (shaderSemantic === "diffuseColorTexture" || shaderSemantic === "baseColorTexture") {
          if (texture.isTransparent) {
            this.alphaMode = AlphaMode.Blend;
          }
        }
      }
      this.Ti++;
      this.us++;
      this.c.materialRepository._incrementStateVersion();
      this.c.materialRepository._incrementBindingStateVersion();
      this.calcFingerPrint();
    });
  }
  /**
   * Gets the parameter value for the specified shader semantic.
   * @param shaderSemantic - The shader semantic name to get the parameter for
   * @returns The parameter value or undefined if not found
   */
  getParameter(shaderSemantic) {
    var _a, _b;
    const info = this._allFieldsInfo.get(shaderSemantic);
    if (info != null) {
      if (info.soloDatum) {
        return (_a = this.c.materialRepository._soloDatumFields.get(this.ls).get(shaderSemantic)) == null ? void 0 : _a.value;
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
    this.ts.set(primitive.primitiveUid, new WeakRef(primitive));
  }
  /**
   * Gets all primitives that belong to this material and are still alive.
   *
   * Entries whose primitive has been collected are pruned while resolving the map.
   * @returns A Map of primitive UIDs to the live Primitive objects
   */
  getBelongPrimitives() {
    const belongPrimitives = /* @__PURE__ */ new Map();
    for (const [primitiveUid, primitiveRef] of this.ts) {
      const primitive = primitiveRef.deref();
      if (primitive != null) {
        belongPrimitives.set(primitiveUid, primitive);
      } else {
        this.ts.delete(primitiveUid);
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
        vertexPropertiesStr += propertySetterOfMaterial(engine, this.ls, info);
      }
      if (info.stage === ShaderType.PixelShader || info.stage === ShaderType.VertexAndPixelShader) {
        pixelPropertiesStr += propertySetterOfMaterial(engine, this.ls, info);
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
  /**
   * Sets the blend equation mode for blending operations.
   * This method only works if the alpha mode is set to blend.
   * @param blendEquationMode - The blend equation mode (e.g., gl.FUNC_ADD)
   * @param blendEquationModeAlpha - Optional separate blend equation mode for alpha channel
   */
  setBlendEquationMode(blendEquationMode, blendEquationModeAlpha) {
    this.ns = blendEquationMode;
    this.os = blendEquationModeAlpha != null ? blendEquationModeAlpha : blendEquationMode;
    this.ys();
    this.Ti++;
    this.c.materialRepository._incrementStateVersion();
    this.calcFingerPrint();
  }
  /**
   * Handles special cases for Min/Max blend equations due to WebGPU limitations.
   * @private
   */
  ys() {
    if (this.ns === Blend.Min || this.ns === Blend.Max) {
      this.qs = Blend.One;
      this.ps = Blend.One;
    }
    if (this.os === Blend.Min || this.os === Blend.Max) {
      this.ss = Blend.One;
      this.rs = Blend.One;
    }
  }
  /**
   * Sets separate blend function factors for RGB and alpha channels.
   * This method only works if the alpha mode is set to blend.
   * @param blendFuncSrcFactor - Source blend factor for RGB
   * @param blendFuncDstFactor - Destination blend factor for RGB
   * @param blendFuncAlphaSrcFactor - Source blend factor for alpha
   * @param blendFuncAlphaDstFactor - Destination blend factor for alpha
   */
  setBlendFuncSeparateFactor(blendFuncSrcFactor, blendFuncDstFactor, blendFuncAlphaSrcFactor, blendFuncAlphaDstFactor) {
    this.ps = blendFuncSrcFactor;
    this.qs = blendFuncDstFactor;
    this.rs = blendFuncAlphaSrcFactor;
    this.ss = blendFuncAlphaDstFactor;
    this.ys();
    this.Ti++;
    this.c.materialRepository._incrementStateVersion();
    this.calcFingerPrint();
  }
  /**
   * Sets blend function factors for both RGB and alpha channels.
   * This method only works if the alpha mode is set to blend.
   * @param blendFuncSrcFactor - Source blend factor
   * @param blendFuncDstFactor - Destination blend factor
   */
  setBlendFuncFactor(blendFuncSrcFactor, blendFuncDstFactor) {
    this.ps = blendFuncSrcFactor;
    this.qs = blendFuncDstFactor;
    this.rs = blendFuncSrcFactor;
    this.ss = blendFuncDstFactor;
    this.ys();
    this.Ti++;
    this.c.materialRepository._incrementStateVersion();
    this.calcFingerPrint();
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
   * Sets whether alpha-to-coverage is enabled for this material.
   * NOTE: To apply alpha-to-coverage, the output alpha value must not be fixed to a constant value.
   * However, some shaders in Rhodonite fix the output alpha value to 1 by setAlphaIfNotInAlphaBlendMode.
   * The shader needs to be improved to properly use alpha-to-coverage.
   * @param alphaToCoverage - Whether to apply alpha-to-coverage to this material
   */
  set alphaToCoverage(alphaToCoverage) {
    if (alphaToCoverage && this.alphaMode === AlphaMode.Blend) {
      Logger.default.warn(
        "If you set alphaToCoverage = true on a material whose AlphaMode is Translucent, you may get drawing problems."
      );
    }
    this.Ds = alphaToCoverage;
    this.makeShadersInvalidate();
    this.calcFingerPrint();
  }
  /**
   * Gets whether alpha-to-coverage is enabled for this material.
   * @returns True if alpha-to-coverage is enabled, false otherwise
   */
  get alphaToCoverage() {
    return this.Ds;
  }
  /**
   * Gets the material type ID.
   * @returns The material type ID
   */
  get materialTID() {
    return this.As;
  }
  /**
   * Gets an array of all field information for this material.
   * @returns Array of shader semantics information
   */
  get fieldsInfoArray() {
    return Array.from(this._allFieldsInfo.values());
  }
  /**
   * Gets the blend equation mode for RGB channels.
   * @returns The blend equation mode
   */
  get blendEquationMode() {
    return this.ns;
  }
  /**
   * Gets the blend equation mode for the alpha channel.
   * @returns The alpha blend equation mode
   */
  get blendEquationModeAlpha() {
    return this.os;
  }
  /**
   * Gets the source blend factor for RGB channels.
   * @returns The source blend factor
   */
  get blendFuncSrcFactor() {
    return this.ps;
  }
  /**
   * Gets the destination blend factor for RGB channels.
   * @returns The destination blend factor
   */
  get blendFuncDstFactor() {
    return this.qs;
  }
  /**
   * Gets the source blend factor for the alpha channel.
   * @returns The alpha source blend factor
   */
  get blendFuncAlphaSrcFactor() {
    return this.rs;
  }
  /**
   * Gets the destination blend factor for the alpha channel.
   * @returns The alpha destination blend factor
   */
  get blendFuncAlphaDstFactor() {
    return this.ss;
  }
  /**
   * Gets the current alpha mode of the material.
   * @returns The alpha mode
   */
  get alphaMode() {
    return this.Cs;
  }
  /**
   * Sets the alpha mode of the material.
   * This will invalidate shaders and recalculate the fingerprint.
   * @param mode - The alpha mode to set
   */
  set alphaMode(mode) {
    this.Cs = mode;
    this.calcFingerPrint();
    this.makeShadersInvalidate();
  }
  /**
   * Gets the unique material ID.
   * @returns The material UID
   */
  get materialUID() {
    return this.zs;
  }
  /**
   * Gets the material serial ID within the material type.
   * @returns The material SID
   */
  get materialSID() {
    return this.Bs;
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
    return this.ls;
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
    return this.Ti;
  }
  /**
   * Invalidates all shader programs associated with this material.
   * This forces shader recompilation on the next render.
   */
  makeShadersInvalidate() {
    this._shaderProgramUidMap.clear();
    this._shaderProgramComponentStateVersionMap.clear();
    this.Ti++;
    this.ws();
    this.c.materialRepository._incrementStateVersion();
  }
  updateStateVersion() {
    this.Ti++;
    this.ws();
    this.c.materialRepository._incrementStateVersion();
  }
  /**
   * Gets the version that is bumped only when the render pipeline
   * configuration changes (shader program, blend state, cull mode, ...).
   * Uniform parameter updates do not affect this version.
   * @returns The pipeline state version number
   */
  get pipelineStateVersion() {
    return this.Es;
  }
  /**
   * Gets the version that is bumped only when texture or sampler bindings
   * change. Used to invalidate WebGPU bind groups and render bundles.
   * @returns The texture binding state version number
   */
  get textureStateVersion() {
    return this.us;
  }
  /**
   * Gets the shader node JSON data for node-based materials.
   * This is used by RHODONITE_materials_node extension.
   * @returns The shader node JSON data, or undefined if not a node-based material
   */
  get shaderNodeJson() {
    return this.vs;
  }
  /**
   * Sets the shader node JSON data for node-based materials.
   * This marks the material as a node-based custom shader material.
   * @param json - The shader node JSON data
   */
  set shaderNodeJson(json) {
    this.vs = json;
  }
  /**
   * Gets the uniform values for node-based materials.
   * @returns The uniform values object, or undefined if not set
   */
  get shaderNodeUniforms() {
    return this.Fs;
  }
  /**
   * Sets the uniform values for node-based materials.
   * @param uniforms - The uniform values object
   */
  set shaderNodeUniforms(uniforms) {
    this.Fs = uniforms;
  }
  /**
   * Checks if this material is a node-based custom shader material.
   * @returns True if this is a node-based material (has shaderNodeJson set)
   */
  get isNodeBasedMaterial() {
    return this.vs != null;
  }
  /**
   * Gets the shader node file name for export.
   * This is used to specify the .rmn file name in the RHODONITE_materials_node extension.
   * @returns The shader node file name, or undefined if not set
   */
  get shaderNodeFileName() {
    return this.Gs;
  }
  /**
   * Sets the shader node file name for export.
   * @param fileName - The .rmn file name to use in the RHODONITE_materials_node extension
   */
  set shaderNodeFileName(fileName) {
    this.Gs = fileName;
  }
};
export {
  Material
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHtcbiAgQ0dBUElSZXNvdXJjZUhhbmRsZSxcbiAgSW5kZXgsXG4gIE1hdGVyaWFsU0lELFxuICBNYXRlcmlhbFRJRCxcbiAgTWF0ZXJpYWxVSUQsXG4gIFByaW1pdGl2ZVVJRCxcbn0gZnJvbSAnLi4vLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29yZS9Db21wb25lbnQnO1xuaW1wb3J0IHsgUm5PYmplY3QgfSBmcm9tICcuLi8uLi9jb3JlL1JuT2JqZWN0JztcbmltcG9ydCB7IHR5cGUgU2hhZGVyU2VtYW50aWNzSW5mbywgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zJztcbmltcG9ydCB7IEFscGhhTW9kZSwgdHlwZSBBbHBoYU1vZGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQWxwaGFNb2RlJztcbmltcG9ydCB7IEJsZW5kLCB0eXBlIEJsZW5kRW51bSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0JsZW5kJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgdHlwZSB7XG4gIGdldFNoYWRlclByb3BlcnR5RnVuY09mR2xvYmFsRGF0YVJlcG9zaXRvcnksXG4gIGdldFNoYWRlclByb3BlcnR5RnVuY09mTWF0ZXJpYWwsXG4gIFNoYWRlclNlbWFudGljc05hbWUsXG59IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljcyc7XG5pbXBvcnQgeyBTaGFkZXJUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgdHlwZSB7IFByaW1pdGl2ZSB9IGZyb20gJy4uLy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgeyBBbmltYXRlZFF1YXRlcm5pb24gfSBmcm9tICcuLi8uLi9tYXRoL0FuaW1hdGVkUXVhdGVybmlvbic7XG5pbXBvcnQgeyBBbmltYXRlZFNjYWxhciB9IGZyb20gJy4uLy4uL21hdGgvQW5pbWF0ZWRTY2FsYXInO1xuaW1wb3J0IHsgQW5pbWF0ZWRWZWN0b3IyIH0gZnJvbSAnLi4vLi4vbWF0aC9BbmltYXRlZFZlY3RvcjInO1xuaW1wb3J0IHsgQW5pbWF0ZWRWZWN0b3IzIH0gZnJvbSAnLi4vLi4vbWF0aC9BbmltYXRlZFZlY3RvcjMnO1xuaW1wb3J0IHsgQW5pbWF0ZWRWZWN0b3I0IH0gZnJvbSAnLi4vLi4vbWF0aC9BbmltYXRlZFZlY3RvcjQnO1xuaW1wb3J0IHsgQW5pbWF0ZWRWZWN0b3JOIH0gZnJvbSAnLi4vLi4vbWF0aC9BbmltYXRlZFZlY3Rvck4nO1xuaW1wb3J0IHR5cGUgeyBJQW5pbWF0ZWRWYWx1ZSB9IGZyb20gJy4uLy4uL21hdGgvSUFuaW1hdGVkVmFsdWUnO1xuaW1wb3J0IHsgTWF0aENsYXNzVXRpbCB9IGZyb20gJy4uLy4uL21hdGgvTWF0aENsYXNzVXRpbCc7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uLy4uL21pc2MvSXMnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvQWJzdHJhY3RUZXh0dXJlJztcbmltcG9ydCB7IFNhbXBsZXIgfSBmcm9tICcuLi8uLi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQgfSBmcm9tICcuL0Fic3RyYWN0TWF0ZXJpYWxDb250ZW50JztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWxUeXBlTmFtZSwgU2hhZGVyVmFyaWFibGUgfSBmcm9tICcuL01hdGVyaWFsVHlwZXMnO1xuXG50eXBlIFByaW1pdGl2ZUZpbmdlclByaW50ID0gc3RyaW5nO1xuXG4vKipcbiAqIFRoZSBNYXRlcmlhbCBjbGFzcyByZXByZXNlbnRzIGEgbWF0ZXJpYWwgZGVmaW5pdGlvbiBmb3IgM0QgcmVuZGVyaW5nIGluIHRoZSBSaG9kb25pdGUgZW5naW5lLlxuICpcbiAqIEEgbWF0ZXJpYWwgZGVmaW5lcyBob3cgYSAzRCBvYmplY3QncyBzdXJmYWNlIGFwcGVhcnMgd2hlbiByZW5kZXJlZCwgaW5jbHVkaW5nOlxuICogLSBTaGFkZXIgcHJvZ3JhbXMgYW5kIHRoZWlyIHBhcmFtZXRlcnNcbiAqIC0gVGV4dHVyZSBiaW5kaW5ncyBhbmQgc2FtcGxpbmcgY29uZmlndXJhdGlvbnNcbiAqIC0gQmxlbmRpbmcgYW5kIHRyYW5zcGFyZW5jeSBzZXR0aW5nc1xuICogLSBSZW5kZXJpbmcgc3RhdGUgY29uZmlndXJhdGlvbiAoY3VsbGluZywgZGVwdGggdGVzdGluZywgZXRjLilcbiAqXG4gKiAjIyBLZXkgRmVhdHVyZXM6XG4gKiAtICoqU2hhZGVyIE1hbmFnZW1lbnQqKjogQXV0b21hdGljYWxseSBjb21waWxlcyBhbmQgY2FjaGVzIHNoYWRlciBwcm9ncmFtcyBwZXIgcHJpbWl0aXZlXG4gKiAtICoqUGFyYW1ldGVyIEJpbmRpbmcqKjogU3VwcG9ydHMgYm90aCBzdGF0aWMgYW5kIGFuaW1hdGVkIHNoYWRlciBwYXJhbWV0ZXJzXG4gKiAtICoqVGV4dHVyZSBIYW5kbGluZyoqOiBNYW5hZ2VzIHRleHR1cmUgYmluZGluZ3Mgd2l0aCBjdXN0b21pemFibGUgc2FtcGxlcnNcbiAqIC0gKipCbGVuZGluZyBDb250cm9sKio6IEZpbmUtZ3JhaW5lZCBjb250cm9sIG92ZXIgYWxwaGEgYmxlbmRpbmcgb3BlcmF0aW9uc1xuICogLSAqKk11bHRpLUFQSSBTdXBwb3J0Kio6IENvbXBhdGlibGUgd2l0aCBib3RoIFdlYkdMIGFuZCBXZWJHUFUgcmVuZGVyaW5nIGJhY2tlbmRzXG4gKiAtICoqUGVyZm9ybWFuY2UgT3B0aW1pemF0aW9uKio6IEZpbmdlcnByaW50LWJhc2VkIGNhY2hpbmcgYW5kIHN0YXRlIHZlcnNpb25pbmdcbiAqXG4gKiAjIyBNYXRlcmlhbCBUeXBlczpcbiAqIE1hdGVyaWFscyBhcmUgY2F0ZWdvcml6ZWQgYnkgdHlwZSAoZS5nLiwgUEJSLCBQaG9uZywgQ3VzdG9tKSBhbmQgY2FuIHN1cHBvcnQ6XG4gKiAtIFNraW5uaW5nIGFuaW1hdGlvbnMgZm9yIHNrZWxldGFsIG1lc2hlc1xuICogLSBNb3JwaGluZyBhbmltYXRpb25zIGZvciB2ZXJ0ZXgtYmFzZWQgZGVmb3JtYXRpb25zXG4gKiAtIExpZ2h0aW5nIGNhbGN1bGF0aW9ucyB3aXRoIHZhcmlvdXMgbW9kZWxzXG4gKlxuICogIyMgVXNhZ2UgRXhhbXBsZXM6XG4gKiBgYGB0eXBlc2NyaXB0XG4gKiAvLyBTZXQgYSBiYXNpYyBwYXJhbWV0ZXJcbiAqIG1hdGVyaWFsLnNldFBhcmFtZXRlcignYmFzZUNvbG9yRmFjdG9yJywgWzEuMCwgMC41LCAwLjAsIDEuMF0pO1xuICpcbiAqIC8vIEFzc2lnbiBhIHRleHR1cmUgd2l0aCBjdXN0b20gc2FtcGxlclxuICogY29uc3Qgc2FtcGxlciA9IG5ldyBTYW1wbGVyKHsgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhciB9KTtcbiAqIG1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoJ2Jhc2VDb2xvclRleHR1cmUnLCB0ZXh0dXJlLCBzYW1wbGVyKTtcbiAqXG4gKiAvLyBDb25maWd1cmUgYmxlbmRpbmcgZm9yIHRyYW5zcGFyZW5jeVxuICogbWF0ZXJpYWwuYWxwaGFNb2RlID0gQWxwaGFNb2RlLkJsZW5kO1xuICogbWF0ZXJpYWwuc2V0QmxlbmRGdW5jRmFjdG9yKEJsZW5kLlNyY0FscGhhLCBCbGVuZC5PbmVNaW51c1NyY0FscGhhKTtcbiAqIGBgYFxuICpcbiAqICMjIFN0YXRlIE1hbmFnZW1lbnQ6XG4gKiBUaGUgbWF0ZXJpYWwgbWFpbnRhaW5zIGludGVybmFsIHN0YXRlIHZlcnNpb25pbmcgZm9yIGVmZmljaWVudCBjaGFuZ2UgZGV0ZWN0aW9uXG4gKiBhbmQgc2hhZGVyIHByb2dyYW0gaW52YWxpZGF0aW9uIHdoZW4gcGFyYW1ldGVycyBjaGFuZ2UuXG4gKlxuICogQHNlZSB7QGxpbmsgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnR9IGZvciBtYXRlcmlhbC1zcGVjaWZpYyBpbXBsZW1lbnRhdGlvbnNcbiAqIEBzZWUge0BsaW5rIEFscGhhTW9kZX0gZm9yIHRyYW5zcGFyZW5jeSBjb25maWd1cmF0aW9uIG9wdGlvbnNcbiAqIEBzZWUge0BsaW5rIFByaW1pdGl2ZX0gZm9yIGdlb21ldHJ5IHRoYXQgdXNlcyBtYXRlcmlhbHNcbiAqL1xuZXhwb3J0IGNsYXNzIE1hdGVyaWFsIGV4dGVuZHMgUm5PYmplY3Qge1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG4gIC8vIEludGVybmFsIFJlc291cmNlc1xuICBfX21hdGVyaWFsVHlwZU5hbWU6IE1hdGVyaWFsVHlwZU5hbWU7XG4gIF9tYXRlcmlhbENvbnRlbnQ6IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50O1xuICBfYWxsRmllbGRWYXJpYWJsZXM6IE1hcDxTaGFkZXJTZW1hbnRpY3NOYW1lLCBTaGFkZXJWYXJpYWJsZT4gPSBuZXcgTWFwKCk7XG4gIF9hdXRvRmllbGRWYXJpYWJsZXNPbmx5OiBNYXA8U2hhZGVyU2VtYW50aWNzTmFtZSwgU2hhZGVyVmFyaWFibGU+ID0gbmV3IE1hcCgpO1xuICBfYXV0b1RleHR1cmVGaWVsZFZhcmlhYmxlc09ubHk6IE1hcDxTaGFkZXJTZW1hbnRpY3NOYW1lLCBTaGFkZXJWYXJpYWJsZT4gPSBuZXcgTWFwKCk7XG4gIF9hdXRvVW5pZm9ybUZpZWxkVmFyaWFibGVzT25seTogTWFwPFNoYWRlclNlbWFudGljc05hbWUsIFNoYWRlclZhcmlhYmxlPiA9IG5ldyBNYXAoKTtcbiAgX2FsbEZpZWxkc0luZm86IE1hcDxTaGFkZXJTZW1hbnRpY3NOYW1lLCBTaGFkZXJTZW1hbnRpY3NJbmZvPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX2JlbG9uZ1ByaW1pdGl2ZXM6IE1hcDxQcmltaXRpdmVVSUQsIFdlYWtSZWY8UHJpbWl0aXZlPj4gPSBuZXcgTWFwKCk7XG5cbiAgLy8gSWRzXG4gIHByaXZhdGUgX3NoYWRlclByb2dyYW1VaWRNYXA6IE1hcDxQcmltaXRpdmVGaW5nZXJQcmludCwgQ0dBUElSZXNvdXJjZUhhbmRsZT4gPSBuZXcgTWFwKCk7XG4gIC8vIFRyYWNrcyBjb21wb25lbnQgYnVmZmVyIGxheW91dCB2ZXJzaW9uIHBlciBwcmltaXRpdmUgdG8gaW52YWxpZGF0ZSBzaGFkZXJzIHdoZW4gbmV3IEJ1ZmZlclZpZXdzIGFyZSBhZGRlZFxuICBwcml2YXRlIF9zaGFkZXJQcm9ncmFtQ29tcG9uZW50U3RhdGVWZXJzaW9uTWFwOiBNYXA8UHJpbWl0aXZlRmluZ2VyUHJpbnQsIG51bWJlcj4gPSBuZXcgTWFwKCk7XG4gIF9fbWF0ZXJpYWxVaWQ6IE1hdGVyaWFsVUlEID0gLTE7XG4gIHByaXZhdGUgX19tYXRlcmlhbFRpZDogTWF0ZXJpYWxUSUQ7XG4gIF9fbWF0ZXJpYWxTaWQ6IE1hdGVyaWFsU0lEID0gLTE7IC8vIG1hdGVyaWFsIHNlcmlhbCBJZCBpbiB0aGUgbWF0ZXJpYWwgdHlwZVxuXG4gIC8vIENvbW1vbiBSZW5kZXJpbmcgU3RhdGVzXG4gIHByaXZhdGUgX19hbHBoYU1vZGUgPSBBbHBoYU1vZGUuT3BhcXVlO1xuICBwdWJsaWMgeldyaXRlV2hlbkJsZW5kID0gZmFsc2U7XG4gIHB1YmxpYyBjb2xvcldyaXRlTWFzayA9IFt0cnVlLCB0cnVlLCB0cnVlLCB0cnVlXTtcbiAgcHVibGljIGlzVHJhbnNsdWNlbnQgPSBmYWxzZTtcbiAgcHVibGljIGN1bGxGYWNlID0gdHJ1ZTsgLy8gSWYgdHJ1ZSwgZW5hYmxlIGdsLkNVTExfRkFDRVxuICBwdWJsaWMgY3VsbEZyb250RmFjZUNDVyA9IHRydWU7XG4gIHB1YmxpYyBjdWxsRmFjZUJhY2sgPSB0cnVlOyAvLyBpZiB0cnVlLCBjdWxsIGJhY2sgZmFjZS4gaWYgZmFsc2UsIGN1bGwgZnJvbnQgZmFjZVxuICBwcml2YXRlIF9fYWxwaGFUb0NvdmVyYWdlID0gZmFsc2U7XG4gIHByaXZhdGUgX19ibGVuZEVxdWF0aW9uTW9kZSA9IEJsZW5kLkVxdWF0aW9uRnVuY0FkZDsgLy8gZ2wuRlVOQ19BRERcbiAgcHJpdmF0ZSBfX2JsZW5kRXF1YXRpb25Nb2RlQWxwaGEgPSBCbGVuZC5FcXVhdGlvbkZ1bmNBZGQ7IC8vIGdsLkZVTkNfQUREXG4gIHByaXZhdGUgX19ibGVuZEZ1bmNTcmNGYWN0b3IgPSBCbGVuZC5PbmU7IC8vIE5vdCBTcmNBbHBoYS4gQmVjYXVzZSBJbiBSaG9kb25pdGUsIHByZW11bHRpcGxpZWQgYWxwaGEgaXMgdXNlZFxuICBwcml2YXRlIF9fYmxlbmRGdW5jRHN0RmFjdG9yID0gQmxlbmQuT25lTWludXNTcmNBbHBoYTsgLy8gZ2wuT05FX01JTlVTX1NSQ19BTFBIQVxuICBwcml2YXRlIF9fYmxlbmRGdW5jQWxwaGFTcmNGYWN0b3IgPSBCbGVuZC5PbmU7IC8vIGdsLk9ORVxuICBwcml2YXRlIF9fYmxlbmRGdW5jQWxwaGFEc3RGYWN0b3IgPSBCbGVuZC5PbmVNaW51c1NyY0FscGhhOyAvLyBnbC5PTkVfTUlOVVNfU1JDX0FMUEhBXG5cbiAgcHJpdmF0ZSBfX3N0YXRlVmVyc2lvbiA9IDA7XG4gIC8vIEluY3JlbWVudGVkIG9ubHkgd2hlbiB0aGUgcmVuZGVyIHBpcGVsaW5lIGNvbmZpZ3VyYXRpb24gY2hhbmdlcyAoc2hhZGVyXG4gIC8vIHByb2dyYW0sIGJsZW5kIHN0YXRlLCBjdWxsIG1vZGUsIC4uLikuIFVuaWZvcm0gdmFsdWUgdXBkYXRlcyBkbyBub3QgbmVlZCBhXG4gIC8vIG5ldyBwaXBlbGluZSwgc28gdGhleSBtdXN0IG5vdCBidW1wIHRoaXMgdmVyc2lvbi5cbiAgcHJpdmF0ZSBfX3BpcGVsaW5lU3RhdGVWZXJzaW9uID0gMDtcbiAgLy8gSW5jcmVtZW50ZWQgb25seSB3aGVuIHRleHR1cmUvc2FtcGxlciBiaW5kaW5ncyBjaGFuZ2UuIFdlYkdQVSBiaW5kIGdyb3Vwc1xuICAvLyBtdXN0IGJlIHJlY3JlYXRlZCBmb3IgdGhlc2UgY2hhbmdlcywgd2hpbGUgdW5pZm9ybSB1cGRhdGVzIGFyZSB3cml0dGVuIHRvXG4gIC8vIHRoZSBzdG9yYWdlIGJ1ZmZlciBhbmQgbGVhdmUgdGhlIGJpbmQgZ3JvdXBzIHVudG91Y2hlZC5cbiAgcHJpdmF0ZSBfX3RleHR1cmVTdGF0ZVZlcnNpb24gPSAwO1xuICBwcml2YXRlIF9fZmluZ2VyUHJpbnQgPSAnJztcblxuICBwcml2YXRlIF9fc2hhZGVyRGVmaW5lczogU2V0PHN0cmluZz4gPSBuZXcgU2V0KCk7XG5cbiAgLy8gTm9kZS1iYXNlZCBzaGFkZXIgbWF0ZXJpYWwgcHJvcGVydGllcyAoZm9yIFJIT0RPTklURV9tYXRlcmlhbHNfbm9kZSBleHRlbnNpb24pXG4gIHByaXZhdGUgX19zaGFkZXJOb2RlSnNvbj86IHVua25vd247XG4gIHByaXZhdGUgX19zaGFkZXJOb2RlVW5pZm9ybXM/OiB7IFtuYW1lOiBzdHJpbmddOiBudW1iZXIgfCBudW1iZXJbXSB9O1xuICBwcml2YXRlIF9fc2hhZGVyTm9kZUZpbGVOYW1lPzogc3RyaW5nO1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IE1hdGVyaWFsIGluc3RhbmNlLlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxUaWQgLSBUaGUgbWF0ZXJpYWwgdHlwZSBJRFxuICAgKiBAcGFyYW0gbWF0ZXJpYWxVaWQgLSBUaGUgdW5pcXVlIG1hdGVyaWFsIElEXG4gICAqIEBwYXJhbSBtYXRlcmlhbFNpZCAtIFRoZSBtYXRlcmlhbCBzZXJpYWwgSUQgd2l0aGluIHRoZSBtYXRlcmlhbCB0eXBlXG4gICAqIEBwYXJhbSBtYXRlcmlhbFR5cGVOYW1lIC0gVGhlIG5hbWUgb2YgdGhlIG1hdGVyaWFsIHR5cGVcbiAgICogQHBhcmFtIG1hdGVyaWFsTm9kZSAtIFRoZSBhYnN0cmFjdCBtYXRlcmlhbCBjb250ZW50IGFzc29jaWF0ZWQgd2l0aCB0aGlzIG1hdGVyaWFsXG4gICAqL1xuICBjb25zdHJ1Y3RvcihcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtYXRlcmlhbFRpZDogSW5kZXgsXG4gICAgbWF0ZXJpYWxVaWQ6IE1hdGVyaWFsVUlELFxuICAgIG1hdGVyaWFsU2lkOiBNYXRlcmlhbFNJRCxcbiAgICBtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcsXG4gICAgbWF0ZXJpYWxOb2RlOiBBYnN0cmFjdE1hdGVyaWFsQ29udGVudFxuICApIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fbWF0ZXJpYWxDb250ZW50ID0gbWF0ZXJpYWxOb2RlO1xuICAgIHRoaXMuX19tYXRlcmlhbFRpZCA9IG1hdGVyaWFsVGlkO1xuICAgIHRoaXMuX19tYXRlcmlhbFVpZCA9IG1hdGVyaWFsVWlkO1xuICAgIHRoaXMuX19tYXRlcmlhbFNpZCA9IG1hdGVyaWFsU2lkO1xuICAgIHRoaXMuX19tYXRlcmlhbFR5cGVOYW1lID0gbWF0ZXJpYWxUeXBlTmFtZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBZGRzIGEgc2hhZGVyIGRlZmluZSBkaXJlY3RpdmUgdGhhdCB3aWxsIGJlIGluY2x1ZGVkIGluIHNoYWRlciBjb21waWxhdGlvbi5cbiAgICogVGhpcyB3aWxsIGludmFsaWRhdGUgZXhpc3Rpbmcgc2hhZGVycyBhbmQgcmVxdWlyZSByZWNvbXBpbGF0aW9uLlxuICAgKiBAcGFyYW0gZGVmaW5lIC0gVGhlIGRlZmluZSBkaXJlY3RpdmUgdG8gYWRkIChlLmcuLCBcIlVTRV9OT1JNQUxfTUFQUElOR1wiKVxuICAgKi9cbiAgYWRkU2hhZGVyRGVmaW5lKGRlZmluZTogc3RyaW5nKSB7XG4gICAgdGhpcy5fX3NoYWRlckRlZmluZXMuYWRkKGRlZmluZSk7XG4gICAgdGhpcy5tYWtlU2hhZGVyc0ludmFsaWRhdGUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmVzIGEgc2hhZGVyIGRlZmluZSBkaXJlY3RpdmUgZnJvbSB0aGUgbWF0ZXJpYWwuXG4gICAqIFRoaXMgd2lsbCBpbnZhbGlkYXRlIGV4aXN0aW5nIHNoYWRlcnMgYW5kIHJlcXVpcmUgcmVjb21waWxhdGlvbi5cbiAgICogQHBhcmFtIGRlZmluZSAtIFRoZSBkZWZpbmUgZGlyZWN0aXZlIHRvIHJlbW92ZVxuICAgKi9cbiAgcmVtb3ZlU2hhZGVyRGVmaW5lKGRlZmluZTogc3RyaW5nKSB7XG4gICAgdGhpcy5fX3NoYWRlckRlZmluZXMuZGVsZXRlKGRlZmluZSk7XG4gICAgdGhpcy5tYWtlU2hhZGVyc0ludmFsaWRhdGUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCBzaGFkZXIgZGVmaW5lIGRpcmVjdGl2ZXMgY3VycmVudGx5IHNldCBvbiB0aGlzIG1hdGVyaWFsLlxuICAgKiBAcmV0dXJucyBBIFNldCBjb250YWluaW5nIGFsbCBzaGFkZXIgZGVmaW5lc1xuICAgKi9cbiAgZ2V0U2hhZGVyRGVmaW5lcygpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlckRlZmluZXM7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIGEgc3BlY2lmaWMgc2hhZGVyIGRlZmluZSBkaXJlY3RpdmUgaXMgc2V0IG9uIHRoaXMgbWF0ZXJpYWwuXG4gICAqIEBwYXJhbSBkZWZpbmUgLSBUaGUgZGVmaW5lIGRpcmVjdGl2ZSB0byBjaGVjayBmb3JcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgZGVmaW5lIGlzIHNldCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBpc1NoYWRlckRlZmluZShkZWZpbmU6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyRGVmaW5lcy5oYXMoZGVmaW5lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIGFuZCB1cGRhdGVzIHRoZSBtYXRlcmlhbCdzIGZpbmdlcnByaW50IGJhc2VkIG9uIGN1cnJlbnQgc3RhdGUuXG4gICAqIFRoZSBmaW5nZXJwcmludCBpcyB1c2VkIGZvciBzaGFkZXIgcHJvZ3JhbSBjYWNoaW5nIGFuZCBzdGF0ZSBjb21wYXJpc29uLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGNhbGNGaW5nZXJQcmludCgpIHtcbiAgICBsZXQgc3RyID0gJyc7XG4gICAgc3RyICs9IHRoaXMuYWxwaGFNb2RlLmluZGV4O1xuICAgIHN0ciArPSB0aGlzLmJsZW5kRnVuY1NyY0ZhY3Rvci53ZWJncHU7XG4gICAgc3RyICs9IHRoaXMuYmxlbmRGdW5jRHN0RmFjdG9yLndlYmdwdTtcbiAgICBzdHIgKz0gdGhpcy5ibGVuZEZ1bmNBbHBoYVNyY0ZhY3Rvci53ZWJncHU7XG4gICAgc3RyICs9IHRoaXMuYmxlbmRGdW5jQWxwaGFEc3RGYWN0b3Iud2ViZ3B1O1xuICAgIHN0ciArPSB0aGlzLmJsZW5kRXF1YXRpb25Nb2RlLndlYmdwdTtcbiAgICBzdHIgKz0gdGhpcy5ibGVuZEVxdWF0aW9uTW9kZUFscGhhLndlYmdwdTtcbiAgICBzdHIgKz0gdGhpcy5jdWxsRmFjZSA/ICcxJyA6ICcwJztcbiAgICBzdHIgKz0gdGhpcy5jdWxsRnJvbnRGYWNlQ0NXID8gJzEnIDogJzAnO1xuICAgIHN0ciArPSB0aGlzLmN1bGxGYWNlQmFjayA/ICcxJyA6ICcwJztcblxuICAgIC8vIGZvciAoY29uc3QgW2tleSwgdmFsdWVdIG9mIHRoaXMuX2F1dG9GaWVsZFZhcmlhYmxlc09ubHkpIHtcbiAgICAvLyAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKHZhbHVlLmluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgIC8vICAgICBzdHIgKz0gdmFsdWUuaW5mby5zZW1hbnRpYy5zdHI7XG4gICAgLy8gICAgIHN0ciArPSB2YWx1ZS52YWx1ZVswXTtcbiAgICAvLyAgICAgc3RyICs9IHZhbHVlLnZhbHVlWzFdO1xuICAgIC8vICAgICBzdHIgKz0gdmFsdWUudmFsdWVbMl07XG4gICAgLy8gICB9XG4gICAgLy8gfVxuXG4gICAgaWYgKHN0ciAhPT0gdGhpcy5fX2ZpbmdlclByaW50KSB7XG4gICAgICB0aGlzLl9fZmluZ2VyUHJpbnQgPSBzdHI7XG4gICAgICB0aGlzLl9faW5jcmVtZW50UGlwZWxpbmVTdGF0ZVZlcnNpb24oKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9faW5jcmVtZW50UGlwZWxpbmVTdGF0ZVZlcnNpb24oKSB7XG4gICAgdGhpcy5fX3BpcGVsaW5lU3RhdGVWZXJzaW9uKys7XG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2luY3JlbWVudEJpbmRpbmdTdGF0ZVZlcnNpb24oKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IGZpbmdlcnByaW50IG9mIHRoZSBtYXRlcmlhbC5cbiAgICogQHJldHVybnMgVGhlIG1hdGVyaWFsJ3MgZmluZ2VycHJpbnQgc3RyaW5nXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldEZpbmdlclByaW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fZmluZ2VyUHJpbnQ7XG4gIH1cblxuICBwcml2YXRlIF9fdGV4dHVyZUJpbmRpbmdTaWduYXR1cmUgPSAnJztcbiAgcHJpdmF0ZSBfX3RleHR1cmVCaW5kaW5nU2lnbmF0dXJlVmVyc2lvbiA9IC0xO1xuICBwcml2YXRlIF9fbXVsdGlEcmF3U3RhdGVLZXkgPSAnJztcbiAgcHJpdmF0ZSBfX211bHRpRHJhd1N0YXRlS2V5VmVyc2lvbiA9IC0xO1xuXG4gIC8qKlxuICAgKiBTaWduYXR1cmUgb2YgdGhlIHRleHR1cmUvc2FtcGxlciBiaW5kaW5ncyBhbmQgdGhlIHRydWUgdW5pZm9ybXMgdGhhdCBhcmUgc2V0IHBlclxuICAgKiBtYXRlcmlhbCBpbiBXZWJHTDIgbW9kZS4gTWF0ZXJpYWxzIHdpdGggdGhlIHNhbWUgc2lnbmF0dXJlIGNhbiBzaGFyZSBvbmVcbiAgICogbXVsdGktZHJhdyBiYXRjaCAodGhlaXIgcGVyLWRyYXcgc3RhdGUgZGlmZmVycyBvbmx5IGluIHRoZSBkYXRhIHRleHR1cmUgcm93KS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0VGV4dHVyZUJpbmRpbmdTaWduYXR1cmUoKTogc3RyaW5nIHtcbiAgICBpZiAodGhpcy5fX3RleHR1cmVCaW5kaW5nU2lnbmF0dXJlVmVyc2lvbiA9PT0gdGhpcy5fX3N0YXRlVmVyc2lvbikge1xuICAgICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlQmluZGluZ1NpZ25hdHVyZTtcbiAgICB9XG4gICAgbGV0IHN0ciA9ICcnO1xuICAgIGZvciAoY29uc3QgW3NlbWFudGljLCBmaWVsZF0gb2YgdGhpcy5fYXV0b1RleHR1cmVGaWVsZFZhcmlhYmxlc09ubHkpIHtcbiAgICAgIGNvbnN0IHZhbHVlID0gZmllbGQudmFsdWU7XG4gICAgICBzdHIgKz0gYCR7c2VtYW50aWN9OiR7dmFsdWVbMF19OiR7dmFsdWVbMV0/Ll90ZXh0dXJlUmVzb3VyY2VVaWQgPz8gLTF9OiR7dmFsdWVbMl0/Ll9zYW1wbGVyUmVzb3VyY2VVaWQgPz8gLTF9O2A7XG4gICAgfVxuICAgIGZvciAoY29uc3QgW3NlbWFudGljLCBmaWVsZF0gb2YgdGhpcy5fYXV0b1VuaWZvcm1GaWVsZFZhcmlhYmxlc09ubHkpIHtcbiAgICAgIGNvbnN0IHZhbHVlID0gZmllbGQudmFsdWU7XG4gICAgICBjb25zdCByYXcgPSB2YWx1ZT8uX3YgPz8gdmFsdWU7XG4gICAgICBzdHIgKz0gYCR7c2VtYW50aWN9OiR7QXJyYXkuaXNBcnJheShyYXcpIHx8IEFycmF5QnVmZmVyLmlzVmlldyhyYXcpID8gQXJyYXkuZnJvbShyYXcgYXMgYW55KS5qb2luKCcsJykgOiBTdHJpbmcocmF3KX07YDtcbiAgICB9XG4gICAgdGhpcy5fX3RleHR1cmVCaW5kaW5nU2lnbmF0dXJlID0gc3RyO1xuICAgIHRoaXMuX190ZXh0dXJlQmluZGluZ1NpZ25hdHVyZVZlcnNpb24gPSB0aGlzLl9fc3RhdGVWZXJzaW9uO1xuICAgIHJldHVybiBzdHI7XG4gIH1cblxuICAvKipcbiAgICogS2V5IG9mIHRoZSBtYXRlcmlhbCBzdGF0ZSB0aGF0IG11c3QgYmUgaWRlbnRpY2FsIGZvciBhIG11bHRpLWRyYXcgYmF0Y2g6XG4gICAqIG1hdGVyaWFsIHR5cGUsIHNoYWRlciBzZW1hbnRpY3MgdmFyaWFudCwgc2hhZGVyIGRlZmluZXMsIHBpcGVsaW5lIGZpbmdlcnByaW50LFxuICAgKiB0ZXh0dXJlIGJpbmRpbmdzIGFuZCB0cnVlLXVuaWZvcm0gdmFsdWVzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9nZXRNdWx0aURyYXdTdGF0ZUtleSgpOiBzdHJpbmcge1xuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3U3RhdGVLZXlWZXJzaW9uID09PSB0aGlzLl9fc3RhdGVWZXJzaW9uKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX211bHRpRHJhd1N0YXRlS2V5O1xuICAgIH1cbiAgICB0aGlzLl9fbXVsdGlEcmF3U3RhdGVLZXkgPSBgJHt0aGlzLl9fbWF0ZXJpYWxUeXBlTmFtZX18JHt0aGlzLl9tYXRlcmlhbENvbnRlbnQuZ2V0TWF0ZXJpYWxTZW1hbnRpY3NWYXJpYW50TmFtZSgpfXwke1tcbiAgICAgIC4uLnRoaXMuX19zaGFkZXJEZWZpbmVzLFxuICAgIF1cbiAgICAgIC5zb3J0KClcbiAgICAgIC5qb2luKCcsJyl9fCR7dGhpcy5fX2ZpbmdlclByaW50fXwke3RoaXMuX2dldFRleHR1cmVCaW5kaW5nU2lnbmF0dXJlKCl9YDtcbiAgICB0aGlzLl9fbXVsdGlEcmF3U3RhdGVLZXlWZXJzaW9uID0gdGhpcy5fX3N0YXRlVmVyc2lvbjtcbiAgICByZXR1cm4gdGhpcy5fX211bHRpRHJhd1N0YXRlS2V5O1xuICB9XG5cbiAgLy8vXG4gIC8vLyBQYXJhbWV0ZXIgU2V0dGVyc1xuICAvLy9cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIGEgdmFsdWUgaXMgYW4gYW5pbWF0ZWQgdmFsdWUgKGltcGxlbWVudHMgSUFuaW1hdGVkVmFsdWUpLlxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgdmFsdWUgdG8gY2hlY2tcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgdmFsdWUgaXMgYW4gYW5pbWF0ZWQgdmFsdWUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgcHVibGljIF9pc0FuaW1hdGVkVmFsdWUodmFsdWU6IGFueSk6IHZhbHVlIGlzIElBbmltYXRlZFZhbHVlIHtcbiAgICByZXR1cm4gKFxuICAgICAgdmFsdWUgaW5zdGFuY2VvZiBBbmltYXRlZFNjYWxhciB8fFxuICAgICAgdmFsdWUgaW5zdGFuY2VvZiBBbmltYXRlZFZlY3RvcjIgfHxcbiAgICAgIHZhbHVlIGluc3RhbmNlb2YgQW5pbWF0ZWRWZWN0b3IzIHx8XG4gICAgICB2YWx1ZSBpbnN0YW5jZW9mIEFuaW1hdGVkVmVjdG9yNCB8fFxuICAgICAgdmFsdWUgaW5zdGFuY2VvZiBBbmltYXRlZFF1YXRlcm5pb24gfHxcbiAgICAgIHZhbHVlIGluc3RhbmNlb2YgQW5pbWF0ZWRWZWN0b3JOXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGEgcGFyYW1ldGVyIHZhbHVlIGZvciB0aGUgc3BlY2lmaWVkIHNoYWRlciBzZW1hbnRpYy5cbiAgICogVGhlIHBhcmFtZXRlciBjYW4gYmUgYSBzdGF0aWMgdmFsdWUgb3IgYW4gYW5pbWF0ZWQgdmFsdWUuXG4gICAqIEBwYXJhbSBzaGFkZXJTZW1hbnRpY05hbWUgLSBUaGUgc2hhZGVyIHNlbWFudGljIG5hbWUgdG8gc2V0IHRoZSBwYXJhbWV0ZXIgZm9yXG4gICAqIEBwYXJhbSB2YWx1ZSAtIFRoZSB2YWx1ZSB0byBzZXQgKGNhbiBiZSBzdGF0aWMgb3IgYW5pbWF0ZWQpXG4gICAqL1xuICBwdWJsaWMgc2V0UGFyYW1ldGVyKHNoYWRlclNlbWFudGljTmFtZTogU2hhZGVyU2VtYW50aWNzTmFtZSwgdmFsdWU6IGFueSkge1xuICAgIGNvbnN0IGluZm8gPSB0aGlzLl9hbGxGaWVsZHNJbmZvLmdldChzaGFkZXJTZW1hbnRpY05hbWUpO1xuICAgIGlmIChpbmZvICE9IG51bGwpIHtcbiAgICAgIGxldCB2YWx1ZU9iajogU2hhZGVyVmFyaWFibGUgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAoaW5mby5zb2xvRGF0dW0pIHtcbiAgICAgICAgdmFsdWVPYmogPSB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5fc29sb0RhdHVtRmllbGRzXG4gICAgICAgICAgLmdldCh0aGlzLl9fbWF0ZXJpYWxUeXBlTmFtZSkhXG4gICAgICAgICAgLmdldChzaGFkZXJTZW1hbnRpY05hbWUpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdmFsdWVPYmogPSB0aGlzLl9hbGxGaWVsZFZhcmlhYmxlcy5nZXQoc2hhZGVyU2VtYW50aWNOYW1lKTtcbiAgICAgIH1cbiAgICAgIGlmICh0aGlzLl9pc0FuaW1hdGVkVmFsdWUodmFsdWUpKSB7XG4gICAgICAgIHZhbHVlLnNldEZsb2F0MzJBcnJheSh2YWx1ZU9iaiEudmFsdWUuX3YpO1xuICAgICAgICB2YWx1ZU9iaiEudmFsdWUgPSB2YWx1ZTtcbiAgICAgICAgdGhpcy5fX3N0YXRlVmVyc2lvbisrO1xuICAgICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50U3RhdGVWZXJzaW9uKCk7XG4gICAgICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCB1cGRhdGVkID0gTWF0aENsYXNzVXRpbC5fc2V0Rm9yY2UodmFsdWVPYmohLnZhbHVlLCB2YWx1ZSk7XG4gICAgICAgIGlmICh1cGRhdGVkKSB7XG4gICAgICAgICAgdGhpcy5fX3N0YXRlVmVyc2lvbisrO1xuICAgICAgICAgIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5Ll9pbmNyZW1lbnRTdGF0ZVZlcnNpb24oKTtcbiAgICAgICAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgYSB0ZXh0dXJlIHBhcmFtZXRlciBmb3IgdGhlIHNwZWNpZmllZCBzaGFkZXIgc2VtYW50aWMuXG4gICAqIElmIHRoZSB0ZXh0dXJlIGhhcyB0cmFuc3BhcmVuY3ksIHRoZSBtYXRlcmlhbCdzIGFscGhhIG1vZGUgbWF5IGJlIGF1dG9tYXRpY2FsbHkgc2V0IHRvIEJsZW5kLlxuICAgKiBAcGFyYW0gc2hhZGVyU2VtYW50aWMgLSBUaGUgc2hhZGVyIHNlbWFudGljIG5hbWUgZm9yIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSB0ZXh0dXJlIC0gVGhlIHRleHR1cmUgdG8gYXNzaWduXG4gICAqIEBwYXJhbSBzYW1wbGVyIC0gT3B0aW9uYWwgc2FtcGxlciB0byB1c2Ugd2l0aCB0aGUgdGV4dHVyZS4gSWYgbm90IHByb3ZpZGVkLCB1c2VzIGRlZmF1bHQgc2FtcGxlclxuICAgKi9cbiAgcHVibGljIHNldFRleHR1cmVQYXJhbWV0ZXIoc2hhZGVyU2VtYW50aWM6IFNoYWRlclNlbWFudGljc05hbWUsIHRleHR1cmU6IEFic3RyYWN0VGV4dHVyZSwgc2FtcGxlcj86IFNhbXBsZXIpOiB2b2lkIHtcbiAgICBpZiAoSXMubm90LmV4aXN0KHNhbXBsZXIpKSB7XG4gICAgICBjb25zdCBkZWZhdWx0U2FtcGxlciA9IG5ldyBTYW1wbGVyKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0LFxuICAgICAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICB9KTtcbiAgICAgIHNhbXBsZXIgPSBkZWZhdWx0U2FtcGxlcjtcbiAgICB9XG4gICAgaWYgKCFzYW1wbGVyLmNyZWF0ZWQpIHtcbiAgICAgIHNhbXBsZXIuY3JlYXRlKCk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX2FsbEZpZWxkc0luZm8uaGFzKHNoYWRlclNlbWFudGljKSkge1xuICAgICAgY29uc3QgYXJyYXkgPSB0aGlzLl9hbGxGaWVsZFZhcmlhYmxlcy5nZXQoc2hhZGVyU2VtYW50aWMpITtcbiAgICAgIC8vIFJlbmRlcmVycyBjYWxsIHRoaXMgZXZlcnkgZnJhbWUgd2l0aCB0aGUgc2FtZSB0ZXh0dXJlL3NhbXBsZXIgKGZvclxuICAgICAgLy8gZXhhbXBsZSBJQkwgZW52aXJvbm1lbnQgbWFwcykuIFJlYXNzaWduaW5nIGlkZW50aWNhbCBiaW5kaW5ncyBtdXN0IG5vdFxuICAgICAgLy8gaW52YWxpZGF0ZSBwaXBlbGluZXMgb3IgYmluZCBncm91cHMsIG90aGVyd2lzZSBXZWJHUFUgcmVjcmVhdGVzIHRoZW1cbiAgICAgIC8vIGV2ZXJ5IGZyYW1lIGFuZCByZW5kZXIgYnVuZGxlcyBjYW4gbmV2ZXIgYmUgcmV1c2VkLlxuICAgICAgaWYgKGFycmF5LnZhbHVlWzFdID09PSB0ZXh0dXJlICYmIGFycmF5LnZhbHVlWzJdID09PSBzYW1wbGVyKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHNoYWRlclZhcmlhYmxlID0ge1xuICAgICAgICB2YWx1ZTogW2FycmF5LnZhbHVlWzBdLCB0ZXh0dXJlLCBzYW1wbGVyXSxcbiAgICAgICAgaW5mbzogYXJyYXkuaW5mbyxcbiAgICAgIH07XG4gICAgICB0aGlzLl9hbGxGaWVsZFZhcmlhYmxlcy5zZXQoc2hhZGVyU2VtYW50aWMsIHNoYWRlclZhcmlhYmxlKTtcbiAgICAgIGlmICghYXJyYXkuaW5mby5pc0ludGVybmFsU2V0dGluZykge1xuICAgICAgICB0aGlzLl9hdXRvRmllbGRWYXJpYWJsZXNPbmx5LnNldChzaGFkZXJTZW1hbnRpYywgc2hhZGVyVmFyaWFibGUpO1xuICAgICAgICBpZiAoQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShhcnJheS5pbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgICB0aGlzLl9hdXRvVGV4dHVyZUZpZWxkVmFyaWFibGVzT25seS5zZXQoc2hhZGVyU2VtYW50aWMsIHNoYWRlclZhcmlhYmxlKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKHNoYWRlclNlbWFudGljID09PSAnZGlmZnVzZUNvbG9yVGV4dHVyZScgfHwgc2hhZGVyU2VtYW50aWMgPT09ICdiYXNlQ29sb3JUZXh0dXJlJykge1xuICAgICAgICBpZiAodGV4dHVyZS5pc1RyYW5zcGFyZW50KSB7XG4gICAgICAgICAgdGhpcy5hbHBoYU1vZGUgPSBBbHBoYU1vZGUuQmxlbmQ7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHRoaXMuX19zdGF0ZVZlcnNpb24rKztcbiAgICAgIHRoaXMuX190ZXh0dXJlU3RhdGVWZXJzaW9uKys7XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50U3RhdGVWZXJzaW9uKCk7XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50QmluZGluZ1N0YXRlVmVyc2lvbigpO1xuICAgICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdGV4dHVyZSBwYXJhbWV0ZXIgZm9yIHRoZSBzcGVjaWZpZWQgc2hhZGVyIHNlbWFudGljLlxuICAgKiBAcGFyYW0gc2hhZGVyU2VtYW50aWMgLSBUaGUgc2hhZGVyIHNlbWFudGljIG5hbWUgdG8gZ2V0IHRoZSB0ZXh0dXJlIGZvclxuICAgKiBAcmV0dXJucyBUaGUgdGV4dHVyZSBwYXJhbWV0ZXIgYXJyYXkgb3IgdW5kZWZpbmVkIGlmIG5vdCBmb3VuZFxuICAgKi9cbiAgcHVibGljIGdldFRleHR1cmVQYXJhbWV0ZXIoc2hhZGVyU2VtYW50aWM6IFNoYWRlclNlbWFudGljc05hbWUpIHtcbiAgICBpZiAodGhpcy5fYWxsRmllbGRzSW5mby5oYXMoc2hhZGVyU2VtYW50aWMpKSB7XG4gICAgICBjb25zdCBhcnJheSA9IHRoaXMuX2FsbEZpZWxkVmFyaWFibGVzLmdldChzaGFkZXJTZW1hbnRpYykhO1xuICAgICAgcmV0dXJuIGFycmF5LnZhbHVlO1xuICAgIH1cbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgYSB0ZXh0dXJlIHBhcmFtZXRlciBmcm9tIGEgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIGEgdGV4dHVyZS5cbiAgICogVGhpcyBpcyB1c2VmdWwgZm9yIGFzeW5jaHJvbm91cyB0ZXh0dXJlIGxvYWRpbmcuXG4gICAqIEBwYXJhbSBzaGFkZXJTZW1hbnRpYyAtIFRoZSBzaGFkZXIgc2VtYW50aWMgbmFtZSBmb3IgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHByb21pc2UgLSBBIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgdGV4dHVyZVxuICAgKi9cbiAgcHVibGljIHNldFRleHR1cmVQYXJhbWV0ZXJBc1Byb21pc2Uoc2hhZGVyU2VtYW50aWM6IFNoYWRlclNlbWFudGljc05hbWUsIHByb21pc2U6IFByb21pc2U8QWJzdHJhY3RUZXh0dXJlPik6IHZvaWQge1xuICAgIHByb21pc2UudGhlbih0ZXh0dXJlID0+IHtcbiAgICAgIGlmICh0aGlzLl9hbGxGaWVsZHNJbmZvLmhhcyhzaGFkZXJTZW1hbnRpYykpIHtcbiAgICAgICAgY29uc3QgYXJyYXkgPSB0aGlzLl9hbGxGaWVsZFZhcmlhYmxlcy5nZXQoc2hhZGVyU2VtYW50aWMpITtcbiAgICAgICAgaWYgKGFycmF5LnZhbHVlWzFdID09PSB0ZXh0dXJlKSB7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHNoYWRlclZhcmlhYmxlID0ge1xuICAgICAgICAgIHZhbHVlOiBbYXJyYXkudmFsdWVbMF0sIHRleHR1cmVdLFxuICAgICAgICAgIGluZm86IGFycmF5LmluZm8sXG4gICAgICAgIH07XG4gICAgICAgIHRoaXMuX2FsbEZpZWxkVmFyaWFibGVzLnNldChzaGFkZXJTZW1hbnRpYywgc2hhZGVyVmFyaWFibGUpO1xuICAgICAgICBpZiAoIWFycmF5LmluZm8uaXNJbnRlcm5hbFNldHRpbmcpIHtcbiAgICAgICAgICB0aGlzLl9hdXRvRmllbGRWYXJpYWJsZXNPbmx5LnNldChzaGFkZXJTZW1hbnRpYywgc2hhZGVyVmFyaWFibGUpO1xuICAgICAgICAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGFycmF5LmluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgICAgICAgdGhpcy5fYXV0b1RleHR1cmVGaWVsZFZhcmlhYmxlc09ubHkuc2V0KHNoYWRlclNlbWFudGljLCBzaGFkZXJWYXJpYWJsZSk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGlmIChzaGFkZXJTZW1hbnRpYyA9PT0gJ2RpZmZ1c2VDb2xvclRleHR1cmUnIHx8IHNoYWRlclNlbWFudGljID09PSAnYmFzZUNvbG9yVGV4dHVyZScpIHtcbiAgICAgICAgICBpZiAodGV4dHVyZS5pc1RyYW5zcGFyZW50KSB7XG4gICAgICAgICAgICB0aGlzLmFscGhhTW9kZSA9IEFscGhhTW9kZS5CbGVuZDtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHRoaXMuX19zdGF0ZVZlcnNpb24rKztcbiAgICAgIHRoaXMuX190ZXh0dXJlU3RhdGVWZXJzaW9uKys7XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50U3RhdGVWZXJzaW9uKCk7XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50QmluZGluZ1N0YXRlVmVyc2lvbigpO1xuICAgICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwYXJhbWV0ZXIgdmFsdWUgZm9yIHRoZSBzcGVjaWZpZWQgc2hhZGVyIHNlbWFudGljLlxuICAgKiBAcGFyYW0gc2hhZGVyU2VtYW50aWMgLSBUaGUgc2hhZGVyIHNlbWFudGljIG5hbWUgdG8gZ2V0IHRoZSBwYXJhbWV0ZXIgZm9yXG4gICAqIEByZXR1cm5zIFRoZSBwYXJhbWV0ZXIgdmFsdWUgb3IgdW5kZWZpbmVkIGlmIG5vdCBmb3VuZFxuICAgKi9cbiAgcHVibGljIGdldFBhcmFtZXRlcihzaGFkZXJTZW1hbnRpYzogU2hhZGVyU2VtYW50aWNzTmFtZSk6IGFueSB7XG4gICAgY29uc3QgaW5mbyA9IHRoaXMuX2FsbEZpZWxkc0luZm8uZ2V0KHNoYWRlclNlbWFudGljKTtcbiAgICBpZiAoaW5mbyAhPSBudWxsKSB7XG4gICAgICBpZiAoaW5mby5zb2xvRGF0dW0pIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5Ll9zb2xvRGF0dW1GaWVsZHMuZ2V0KHRoaXMuX19tYXRlcmlhbFR5cGVOYW1lKSEuZ2V0KHNoYWRlclNlbWFudGljKVxuICAgICAgICAgID8udmFsdWU7XG4gICAgICB9XG4gICAgICByZXR1cm4gdGhpcy5fYWxsRmllbGRWYXJpYWJsZXMuZ2V0KHNoYWRlclNlbWFudGljKT8udmFsdWU7XG4gICAgfVxuXG4gICAgcmV0dXJuIHZvaWQgMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIHNoYWRlciBwcm9ncmFtIGlzIHJlYWR5IGZvciB0aGUgZ2l2ZW4gcHJpbWl0aXZlLlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0byBjaGVjayBzaGFkZXIgcmVhZGluZXNzIGZvclxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSBzaGFkZXIgcHJvZ3JhbSBpcyByZWFkeSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBwdWJsaWMgaXNTaGFkZXJQcm9ncmFtUmVhZHkocHJpbWl0aXZlOiBQcmltaXRpdmUpOiBib29sZWFuIHtcbiAgICBjb25zdCBwcmltaXRpdmVGaW5nZXJQcmludCA9IHByaW1pdGl2ZS5fZ2V0RmluZ2VyUHJpbnQoKTtcbiAgICBjb25zdCBjb21wb25lbnRTdGF0ZVZlcnNpb24gPSB0aGlzLl9zaGFkZXJQcm9ncmFtQ29tcG9uZW50U3RhdGVWZXJzaW9uTWFwLmdldChwcmltaXRpdmVGaW5nZXJQcmludCk7XG4gICAgaWYgKGNvbXBvbmVudFN0YXRlVmVyc2lvbiAhPT0gQ29tcG9uZW50LmdldFN0YXRlVmVyc2lvbih0aGlzLl9fZW5naW5lKSkge1xuICAgICAgdGhpcy5fc2hhZGVyUHJvZ3JhbVVpZE1hcC5kZWxldGUocHJpbWl0aXZlRmluZ2VyUHJpbnQpO1xuICAgICAgdGhpcy5fc2hhZGVyUHJvZ3JhbUNvbXBvbmVudFN0YXRlVmVyc2lvbk1hcC5kZWxldGUocHJpbWl0aXZlRmluZ2VyUHJpbnQpO1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLl9zaGFkZXJQcm9ncmFtVWlkTWFwLmhhcyhwcmltaXRpdmVGaW5nZXJQcmludCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc2hhZGVyIHByb2dyYW0gVUlEIGZvciB0aGUgZ2l2ZW4gcHJpbWl0aXZlLlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0byBnZXQgdGhlIHNoYWRlciBwcm9ncmFtIFVJRCBmb3JcbiAgICogQHJldHVybnMgVGhlIHNoYWRlciBwcm9ncmFtIFVJRCBvciAtMSBpZiBub3QgZm91bmRcbiAgICovXG4gIGdldFNoYWRlclByb2dyYW1VaWQocHJpbWl0aXZlOiBQcmltaXRpdmUpOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBwcmltaXRpdmVGaW5nZXJQcmludCA9IHByaW1pdGl2ZS5fZ2V0RmluZ2VyUHJpbnQoKTtcbiAgICByZXR1cm4gdGhpcy5fc2hhZGVyUHJvZ3JhbVVpZE1hcC5nZXQocHJpbWl0aXZlRmluZ2VyUHJpbnQpID8/IC0xO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgYSBwcmltaXRpdmUgdG8gdGhlIGxpc3Qgb2YgcHJpbWl0aXZlcyB0aGF0IGJlbG9uZyB0byB0aGlzIG1hdGVyaWFsLlxuICAgKlxuICAgKiBUaGUgcHJpbWl0aXZlIGlzIGhlbGQgd2Vha2x5OiBhIG1hdGVyaWFsIHRoYXQgc3RheXMgcmVhY2hhYmxlIChmb3IgZXhhbXBsZSBhIHNoYXJlZCBtYXRlcmlhbCkgbXVzdCBub3RcbiAgICoga2VlcCB0aGUgcHJpbWl0aXZlcyBhc3NpZ25lZCB0byBpdCwgYW5kIHdpdGggdGhlbSB0aGVpciBDUFUgdmVydGV4IGRhdGEsIGFsaXZlIGFmdGVyIHRoZXkgYXJlIGRlc3Ryb3llZC5cbiAgICogQGludGVybmFsIENhbGxlZCBmcm9tIFByaW1pdGl2ZSBjbGFzcyBvbmx5XG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGFkZFxuICAgKi9cbiAgX2FkZEJlbG9uZ1ByaW1pdGl2ZShwcmltaXRpdmU6IFByaW1pdGl2ZSkge1xuICAgIHRoaXMuX19iZWxvbmdQcmltaXRpdmVzLnNldChwcmltaXRpdmUucHJpbWl0aXZlVWlkLCBuZXcgV2Vha1JlZihwcmltaXRpdmUpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCBwcmltaXRpdmVzIHRoYXQgYmVsb25nIHRvIHRoaXMgbWF0ZXJpYWwgYW5kIGFyZSBzdGlsbCBhbGl2ZS5cbiAgICpcbiAgICogRW50cmllcyB3aG9zZSBwcmltaXRpdmUgaGFzIGJlZW4gY29sbGVjdGVkIGFyZSBwcnVuZWQgd2hpbGUgcmVzb2x2aW5nIHRoZSBtYXAuXG4gICAqIEByZXR1cm5zIEEgTWFwIG9mIHByaW1pdGl2ZSBVSURzIHRvIHRoZSBsaXZlIFByaW1pdGl2ZSBvYmplY3RzXG4gICAqL1xuICBnZXRCZWxvbmdQcmltaXRpdmVzKCkge1xuICAgIGNvbnN0IGJlbG9uZ1ByaW1pdGl2ZXM6IE1hcDxQcmltaXRpdmVVSUQsIFByaW1pdGl2ZT4gPSBuZXcgTWFwKCk7XG4gICAgZm9yIChjb25zdCBbcHJpbWl0aXZlVWlkLCBwcmltaXRpdmVSZWZdIG9mIHRoaXMuX19iZWxvbmdQcmltaXRpdmVzKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVSZWYuZGVyZWYoKTtcbiAgICAgIGlmIChwcmltaXRpdmUgIT0gbnVsbCkge1xuICAgICAgICBiZWxvbmdQcmltaXRpdmVzLnNldChwcmltaXRpdmVVaWQsIHByaW1pdGl2ZSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLl9fYmVsb25nUHJpbWl0aXZlcy5kZWxldGUocHJpbWl0aXZlVWlkKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGJlbG9uZ1ByaW1pdGl2ZXM7XG4gIH1cblxuICAvKipcbiAgICogUmVnaXN0ZXJzIHRoZSBzaGFkZXIgcHJvZ3JhbSBjcmVhdGVkIGZvciB0aGlzIG1hdGVyaWFsIGFuZCB0aGUgZ2l2ZW4gcHJpbWl0aXZlLlxuICAgKiBAaW50ZXJuYWwgQ2FsbGVkIGZyb20gV2ViR0xTdHJhdGVneVdlYkdMMiBhbmQgV2ViR3B1U3RyYXRlZ3lCYXNpYywgYWZ0ZXIgdGhlIGJhY2tlbmQncyBzaGFkZXIgcHJvZ3JhbSBidWlsZGVyXG4gICAqIChgd2ViZ2wvV2ViR0xTaGFkZXJQcm9ncmFtQnVpbGRlcmAsIGB3ZWJncHUvV2ViR3B1U2hhZGVyUHJvZ3JhbUJ1aWxkZXJgKSBjcmVhdGVkIG9yIGZvdW5kIHRoZSBwcm9ncmFtXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRoZSBwcm9ncmFtIHdhcyBjcmVhdGVkIGZvclxuICAgKiBAcGFyYW0gcHJvZ3JhbVVpZCAtIFRoZSBzaGFkZXIgcHJvZ3JhbVxuICAgKi9cbiAgX3JlZ2lzdGVyU2hhZGVyUHJvZ3JhbShwcmltaXRpdmU6IFByaW1pdGl2ZSwgcHJvZ3JhbVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IHByaW1pdGl2ZUZpbmdlclByaW50ID0gcHJpbWl0aXZlLl9nZXRGaW5nZXJQcmludCgpO1xuICAgIHRoaXMuX3NoYWRlclByb2dyYW1VaWRNYXAuc2V0KHByaW1pdGl2ZUZpbmdlclByaW50LCBwcm9ncmFtVWlkKTtcbiAgICB0aGlzLl9zaGFkZXJQcm9ncmFtQ29tcG9uZW50U3RhdGVWZXJzaW9uTWFwLnNldChwcmltaXRpdmVGaW5nZXJQcmludCwgQ29tcG9uZW50LmdldFN0YXRlVmVyc2lvbih0aGlzLl9fZW5naW5lKSk7XG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2luY3JlbWVudFN0YXRlVmVyc2lvbigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgc2hhZGVyIHByb3BlcnR5IHN0cmluZ3MgZm9yIHZlcnRleCBhbmQgcGl4ZWwgc2hhZGVycy5cbiAgICogQGludGVybmFsXG4gICAqIEBwYXJhbSBwcm9wZXJ0eVNldHRlciAtIEZ1bmN0aW9uIHRvIHNldCBzaGFkZXIgcHJvcGVydGllc1xuICAgKiBAcmV0dXJucyBPYmplY3QgY29udGFpbmluZyB2ZXJ0ZXggYW5kIHBpeGVsIHByb3BlcnR5IHN0cmluZ3NcbiAgICovXG4gIF9nZXRQcm9wZXJ0aWVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHByb3BlcnR5U2V0dGVyT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeTogZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeSxcbiAgICBwcm9wZXJ0eVNldHRlck9mTWF0ZXJpYWw6IGdldFNoYWRlclByb3BlcnR5RnVuY09mTWF0ZXJpYWxcbiAgKSB7XG4gICAgbGV0IHZlcnRleFByb3BlcnRpZXNTdHIgPSAnJztcbiAgICBsZXQgcGl4ZWxQcm9wZXJ0aWVzU3RyID0gJyc7XG4gICAgdGhpcy5fYWxsRmllbGRzSW5mby5mb3JFYWNoKGluZm8gPT4ge1xuICAgICAgaWYgKGluZm8hLnN0YWdlID09PSBTaGFkZXJUeXBlLlZlcnRleFNoYWRlciB8fCBpbmZvIS5zdGFnZSA9PT0gU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcikge1xuICAgICAgICB2ZXJ0ZXhQcm9wZXJ0aWVzU3RyICs9IHByb3BlcnR5U2V0dGVyT2ZNYXRlcmlhbChlbmdpbmUsIHRoaXMuX19tYXRlcmlhbFR5cGVOYW1lLCBpbmZvISk7XG4gICAgICB9XG4gICAgICBpZiAoaW5mbyEuc3RhZ2UgPT09IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIgfHwgaW5mbyEuc3RhZ2UgPT09IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIpIHtcbiAgICAgICAgcGl4ZWxQcm9wZXJ0aWVzU3RyICs9IHByb3BlcnR5U2V0dGVyT2ZNYXRlcmlhbChlbmdpbmUsIHRoaXMuX19tYXRlcmlhbFR5cGVOYW1lLCBpbmZvISk7XG4gICAgICB9XG4gICAgfSk7XG4gICAgY29uc3QgZ2xvYmFsRGF0YVJlcG9zaXRvcnkgPSBlbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnk7XG4gICAgW3ZlcnRleFByb3BlcnRpZXNTdHIsIHBpeGVsUHJvcGVydGllc1N0cl0gPSBnbG9iYWxEYXRhUmVwb3NpdG9yeS5fYWRkUHJvcGVydGllc1N0cihcbiAgICAgIHZlcnRleFByb3BlcnRpZXNTdHIsXG4gICAgICBwaXhlbFByb3BlcnRpZXNTdHIsXG4gICAgICBwcm9wZXJ0eVNldHRlck9mR2xvYmFsRGF0YVJlcG9zaXRvcnlcbiAgICApO1xuICAgIHJldHVybiB7IHZlcnRleFByb3BlcnRpZXNTdHIsIHBpeGVsUHJvcGVydGllc1N0ciB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGJsZW5kIGVxdWF0aW9uIG1vZGUgZm9yIGJsZW5kaW5nIG9wZXJhdGlvbnMuXG4gICAqIFRoaXMgbWV0aG9kIG9ubHkgd29ya3MgaWYgdGhlIGFscGhhIG1vZGUgaXMgc2V0IHRvIGJsZW5kLlxuICAgKiBAcGFyYW0gYmxlbmRFcXVhdGlvbk1vZGUgLSBUaGUgYmxlbmQgZXF1YXRpb24gbW9kZSAoZS5nLiwgZ2wuRlVOQ19BREQpXG4gICAqIEBwYXJhbSBibGVuZEVxdWF0aW9uTW9kZUFscGhhIC0gT3B0aW9uYWwgc2VwYXJhdGUgYmxlbmQgZXF1YXRpb24gbW9kZSBmb3IgYWxwaGEgY2hhbm5lbFxuICAgKi9cbiAgcHVibGljIHNldEJsZW5kRXF1YXRpb25Nb2RlKGJsZW5kRXF1YXRpb25Nb2RlOiBCbGVuZEVudW0sIGJsZW5kRXF1YXRpb25Nb2RlQWxwaGE/OiBCbGVuZEVudW0pIHtcbiAgICB0aGlzLl9fYmxlbmRFcXVhdGlvbk1vZGUgPSBibGVuZEVxdWF0aW9uTW9kZTtcbiAgICB0aGlzLl9fYmxlbmRFcXVhdGlvbk1vZGVBbHBoYSA9IGJsZW5kRXF1YXRpb25Nb2RlQWxwaGEgPz8gYmxlbmRFcXVhdGlvbk1vZGU7XG5cbiAgICB0aGlzLl9fdHJlYXRGb3JNaW5NYXgoKTtcblxuICAgIHRoaXMuX19zdGF0ZVZlcnNpb24rKztcbiAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50U3RhdGVWZXJzaW9uKCk7XG4gICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGVzIHNwZWNpYWwgY2FzZXMgZm9yIE1pbi9NYXggYmxlbmQgZXF1YXRpb25zIGR1ZSB0byBXZWJHUFUgbGltaXRhdGlvbnMuXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fdHJlYXRGb3JNaW5NYXgoKSB7XG4gICAgLy8gZHVlIHRvIHRoZSBsaW1pdGF0aW9uIG9mIFdlYkdQVSwgU2VlIHRoZSBsYXN0IHBhcnQgb2YgaHR0cHM6Ly93d3cudzMub3JnL1RSL3dlYmdwdS8jZnJhZ21lbnQtc3RhdGVcbiAgICBpZiAodGhpcy5fX2JsZW5kRXF1YXRpb25Nb2RlID09PSBCbGVuZC5NaW4gfHwgdGhpcy5fX2JsZW5kRXF1YXRpb25Nb2RlID09PSBCbGVuZC5NYXgpIHtcbiAgICAgIHRoaXMuX19ibGVuZEZ1bmNEc3RGYWN0b3IgPSBCbGVuZC5PbmU7XG4gICAgICB0aGlzLl9fYmxlbmRGdW5jU3JjRmFjdG9yID0gQmxlbmQuT25lO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2JsZW5kRXF1YXRpb25Nb2RlQWxwaGEgPT09IEJsZW5kLk1pbiB8fCB0aGlzLl9fYmxlbmRFcXVhdGlvbk1vZGVBbHBoYSA9PT0gQmxlbmQuTWF4KSB7XG4gICAgICB0aGlzLl9fYmxlbmRGdW5jQWxwaGFEc3RGYWN0b3IgPSBCbGVuZC5PbmU7XG4gICAgICB0aGlzLl9fYmxlbmRGdW5jQWxwaGFTcmNGYWN0b3IgPSBCbGVuZC5PbmU7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgc2VwYXJhdGUgYmxlbmQgZnVuY3Rpb24gZmFjdG9ycyBmb3IgUkdCIGFuZCBhbHBoYSBjaGFubmVscy5cbiAgICogVGhpcyBtZXRob2Qgb25seSB3b3JrcyBpZiB0aGUgYWxwaGEgbW9kZSBpcyBzZXQgdG8gYmxlbmQuXG4gICAqIEBwYXJhbSBibGVuZEZ1bmNTcmNGYWN0b3IgLSBTb3VyY2UgYmxlbmQgZmFjdG9yIGZvciBSR0JcbiAgICogQHBhcmFtIGJsZW5kRnVuY0RzdEZhY3RvciAtIERlc3RpbmF0aW9uIGJsZW5kIGZhY3RvciBmb3IgUkdCXG4gICAqIEBwYXJhbSBibGVuZEZ1bmNBbHBoYVNyY0ZhY3RvciAtIFNvdXJjZSBibGVuZCBmYWN0b3IgZm9yIGFscGhhXG4gICAqIEBwYXJhbSBibGVuZEZ1bmNBbHBoYURzdEZhY3RvciAtIERlc3RpbmF0aW9uIGJsZW5kIGZhY3RvciBmb3IgYWxwaGFcbiAgICovXG4gIHB1YmxpYyBzZXRCbGVuZEZ1bmNTZXBhcmF0ZUZhY3RvcihcbiAgICBibGVuZEZ1bmNTcmNGYWN0b3I6IEJsZW5kRW51bSxcbiAgICBibGVuZEZ1bmNEc3RGYWN0b3I6IEJsZW5kRW51bSxcbiAgICBibGVuZEZ1bmNBbHBoYVNyY0ZhY3RvcjogQmxlbmRFbnVtLFxuICAgIGJsZW5kRnVuY0FscGhhRHN0RmFjdG9yOiBCbGVuZEVudW1cbiAgKSB7XG4gICAgdGhpcy5fX2JsZW5kRnVuY1NyY0ZhY3RvciA9IGJsZW5kRnVuY1NyY0ZhY3RvcjtcbiAgICB0aGlzLl9fYmxlbmRGdW5jRHN0RmFjdG9yID0gYmxlbmRGdW5jRHN0RmFjdG9yO1xuICAgIHRoaXMuX19ibGVuZEZ1bmNBbHBoYVNyY0ZhY3RvciA9IGJsZW5kRnVuY0FscGhhU3JjRmFjdG9yO1xuICAgIHRoaXMuX19ibGVuZEZ1bmNBbHBoYURzdEZhY3RvciA9IGJsZW5kRnVuY0FscGhhRHN0RmFjdG9yO1xuXG4gICAgdGhpcy5fX3RyZWF0Rm9yTWluTWF4KCk7XG5cbiAgICB0aGlzLl9fc3RhdGVWZXJzaW9uKys7XG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2luY3JlbWVudFN0YXRlVmVyc2lvbigpO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBibGVuZCBmdW5jdGlvbiBmYWN0b3JzIGZvciBib3RoIFJHQiBhbmQgYWxwaGEgY2hhbm5lbHMuXG4gICAqIFRoaXMgbWV0aG9kIG9ubHkgd29ya3MgaWYgdGhlIGFscGhhIG1vZGUgaXMgc2V0IHRvIGJsZW5kLlxuICAgKiBAcGFyYW0gYmxlbmRGdW5jU3JjRmFjdG9yIC0gU291cmNlIGJsZW5kIGZhY3RvclxuICAgKiBAcGFyYW0gYmxlbmRGdW5jRHN0RmFjdG9yIC0gRGVzdGluYXRpb24gYmxlbmQgZmFjdG9yXG4gICAqL1xuICBwdWJsaWMgc2V0QmxlbmRGdW5jRmFjdG9yKGJsZW5kRnVuY1NyY0ZhY3RvcjogQmxlbmRFbnVtLCBibGVuZEZ1bmNEc3RGYWN0b3I6IEJsZW5kRW51bSkge1xuICAgIHRoaXMuX19ibGVuZEZ1bmNTcmNGYWN0b3IgPSBibGVuZEZ1bmNTcmNGYWN0b3I7XG4gICAgdGhpcy5fX2JsZW5kRnVuY0RzdEZhY3RvciA9IGJsZW5kRnVuY0RzdEZhY3RvcjtcbiAgICB0aGlzLl9fYmxlbmRGdW5jQWxwaGFTcmNGYWN0b3IgPSBibGVuZEZ1bmNTcmNGYWN0b3I7XG4gICAgdGhpcy5fX2JsZW5kRnVuY0FscGhhRHN0RmFjdG9yID0gYmxlbmRGdW5jRHN0RmFjdG9yO1xuXG4gICAgdGhpcy5fX3RyZWF0Rm9yTWluTWF4KCk7XG5cbiAgICB0aGlzLl9fc3RhdGVWZXJzaW9uKys7XG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2luY3JlbWVudFN0YXRlVmVyc2lvbigpO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gIH1cblxuICAvLyBzZXRNYXRlcmlhbE5vZGUobWF0ZXJpYWxOb2RlOiBBYnN0cmFjdE1hdGVyaWFsTm9kZSkge1xuICAvLyAgIHRoaXMuX19tYXRlcmlhbE5vZGUgPSBtYXRlcmlhbE5vZGU7XG4gIC8vIH1cblxuICAvLy9cbiAgLy8vIEdldHRlcnNcbiAgLy8vXG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgbWF0ZXJpYWwgaXMgaW4gYmxlbmQgbW9kZS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBhbHBoYSBtb2RlIGlzIEJsZW5kLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGlzQmxlbmQoKSB7XG4gICAgaWYgKHRoaXMuYWxwaGFNb2RlID09PSBBbHBoYU1vZGUuQmxlbmQpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoZSBtYXRlcmlhbCBpcyB0cmFuc2x1Y2VudCBidXQgbm90IGluIGJsZW5kIG1vZGUuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYWxwaGEgbW9kZSBpcyBPcGFxdWUgb3IgTWFzayBhbmQgdGhlIG1hdGVyaWFsIGlzIHRyYW5zbHVjZW50XG4gICAqL1xuICBpc1RyYW5zbHVjZW50T3BhcXVlKCkge1xuICAgIGlmICh0aGlzLmFscGhhTW9kZSAhPT0gQWxwaGFNb2RlLkJsZW5kICYmIHRoaXMuaXNUcmFuc2x1Y2VudCkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIG1hdGVyaWFsIGlzIGVpdGhlciBpbiBibGVuZCBtb2RlIG9yIHRyYW5zbHVjZW50LlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIGluIGJsZW5kIG1vZGUgb3IgdHJhbnNsdWNlbnQsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaXNCbGVuZE9yVHJhbnNsdWNlbnQoKSB7XG4gICAgaWYgKHRoaXMuYWxwaGFNb2RlID09PSBBbHBoYU1vZGUuQmxlbmQgfHwgdGhpcy5pc1RyYW5zbHVjZW50KSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgbWF0ZXJpYWwgaXMgaW4gb3BhcXVlIG1vZGUuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYWxwaGEgbW9kZSBpcyBPcGFxdWUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaXNPcGFxdWUoKSB7XG4gICAgcmV0dXJuIHRoaXMuYWxwaGFNb2RlID09PSBBbHBoYU1vZGUuT3BhcXVlO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgbWF0ZXJpYWwgaXMgaW4gbWFzayBtb2RlLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIGFscGhhIG1vZGUgaXMgTWFzaywgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBpc01hc2soKSB7XG4gICAgcmV0dXJuIHRoaXMuYWxwaGFNb2RlID09PSBBbHBoYU1vZGUuTWFzaztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHdoZXRoZXIgYWxwaGEtdG8tY292ZXJhZ2UgaXMgZW5hYmxlZCBmb3IgdGhpcyBtYXRlcmlhbC5cbiAgICogTk9URTogVG8gYXBwbHkgYWxwaGEtdG8tY292ZXJhZ2UsIHRoZSBvdXRwdXQgYWxwaGEgdmFsdWUgbXVzdCBub3QgYmUgZml4ZWQgdG8gYSBjb25zdGFudCB2YWx1ZS5cbiAgICogSG93ZXZlciwgc29tZSBzaGFkZXJzIGluIFJob2Rvbml0ZSBmaXggdGhlIG91dHB1dCBhbHBoYSB2YWx1ZSB0byAxIGJ5IHNldEFscGhhSWZOb3RJbkFscGhhQmxlbmRNb2RlLlxuICAgKiBUaGUgc2hhZGVyIG5lZWRzIHRvIGJlIGltcHJvdmVkIHRvIHByb3Blcmx5IHVzZSBhbHBoYS10by1jb3ZlcmFnZS5cbiAgICogQHBhcmFtIGFscGhhVG9Db3ZlcmFnZSAtIFdoZXRoZXIgdG8gYXBwbHkgYWxwaGEtdG8tY292ZXJhZ2UgdG8gdGhpcyBtYXRlcmlhbFxuICAgKi9cbiAgc2V0IGFscGhhVG9Db3ZlcmFnZShhbHBoYVRvQ292ZXJhZ2U6IGJvb2xlYW4pIHtcbiAgICBpZiAoYWxwaGFUb0NvdmVyYWdlICYmIHRoaXMuYWxwaGFNb2RlID09PSBBbHBoYU1vZGUuQmxlbmQpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgICdJZiB5b3Ugc2V0IGFscGhhVG9Db3ZlcmFnZSA9IHRydWUgb24gYSBtYXRlcmlhbCB3aG9zZSBBbHBoYU1vZGUgaXMgVHJhbnNsdWNlbnQsIHlvdSBtYXkgZ2V0IGRyYXdpbmcgcHJvYmxlbXMuJ1xuICAgICAgKTtcbiAgICB9XG4gICAgdGhpcy5fX2FscGhhVG9Db3ZlcmFnZSA9IGFscGhhVG9Db3ZlcmFnZTtcbiAgICB0aGlzLm1ha2VTaGFkZXJzSW52YWxpZGF0ZSgpO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB3aGV0aGVyIGFscGhhLXRvLWNvdmVyYWdlIGlzIGVuYWJsZWQgZm9yIHRoaXMgbWF0ZXJpYWwuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYWxwaGEtdG8tY292ZXJhZ2UgaXMgZW5hYmxlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBnZXQgYWxwaGFUb0NvdmVyYWdlKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fYWxwaGFUb0NvdmVyYWdlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1hdGVyaWFsIHR5cGUgSUQuXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCB0eXBlIElEXG4gICAqL1xuICBnZXQgbWF0ZXJpYWxUSUQoKTogTWF0ZXJpYWxUSUQge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxUaWQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbiBhcnJheSBvZiBhbGwgZmllbGQgaW5mb3JtYXRpb24gZm9yIHRoaXMgbWF0ZXJpYWwuXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIHNoYWRlciBzZW1hbnRpY3MgaW5mb3JtYXRpb25cbiAgICovXG4gIGdldCBmaWVsZHNJbmZvQXJyYXkoKSB7XG4gICAgcmV0dXJuIEFycmF5LmZyb20odGhpcy5fYWxsRmllbGRzSW5mby52YWx1ZXMoKSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgYmxlbmQgZXF1YXRpb24gbW9kZSBmb3IgUkdCIGNoYW5uZWxzLlxuICAgKiBAcmV0dXJucyBUaGUgYmxlbmQgZXF1YXRpb24gbW9kZVxuICAgKi9cbiAgZ2V0IGJsZW5kRXF1YXRpb25Nb2RlKCkge1xuICAgIHJldHVybiB0aGlzLl9fYmxlbmRFcXVhdGlvbk1vZGU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgYmxlbmQgZXF1YXRpb24gbW9kZSBmb3IgdGhlIGFscGhhIGNoYW5uZWwuXG4gICAqIEByZXR1cm5zIFRoZSBhbHBoYSBibGVuZCBlcXVhdGlvbiBtb2RlXG4gICAqL1xuICBnZXQgYmxlbmRFcXVhdGlvbk1vZGVBbHBoYSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2JsZW5kRXF1YXRpb25Nb2RlQWxwaGE7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc291cmNlIGJsZW5kIGZhY3RvciBmb3IgUkdCIGNoYW5uZWxzLlxuICAgKiBAcmV0dXJucyBUaGUgc291cmNlIGJsZW5kIGZhY3RvclxuICAgKi9cbiAgZ2V0IGJsZW5kRnVuY1NyY0ZhY3RvcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2JsZW5kRnVuY1NyY0ZhY3RvcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBkZXN0aW5hdGlvbiBibGVuZCBmYWN0b3IgZm9yIFJHQiBjaGFubmVscy5cbiAgICogQHJldHVybnMgVGhlIGRlc3RpbmF0aW9uIGJsZW5kIGZhY3RvclxuICAgKi9cbiAgZ2V0IGJsZW5kRnVuY0RzdEZhY3RvcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2JsZW5kRnVuY0RzdEZhY3RvcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzb3VyY2UgYmxlbmQgZmFjdG9yIGZvciB0aGUgYWxwaGEgY2hhbm5lbC5cbiAgICogQHJldHVybnMgVGhlIGFscGhhIHNvdXJjZSBibGVuZCBmYWN0b3JcbiAgICovXG4gIGdldCBibGVuZEZ1bmNBbHBoYVNyY0ZhY3RvcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2JsZW5kRnVuY0FscGhhU3JjRmFjdG9yO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGRlc3RpbmF0aW9uIGJsZW5kIGZhY3RvciBmb3IgdGhlIGFscGhhIGNoYW5uZWwuXG4gICAqIEByZXR1cm5zIFRoZSBhbHBoYSBkZXN0aW5hdGlvbiBibGVuZCBmYWN0b3JcbiAgICovXG4gIGdldCBibGVuZEZ1bmNBbHBoYURzdEZhY3RvcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2JsZW5kRnVuY0FscGhhRHN0RmFjdG9yO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgYWxwaGEgbW9kZSBvZiB0aGUgbWF0ZXJpYWwuXG4gICAqIEByZXR1cm5zIFRoZSBhbHBoYSBtb2RlXG4gICAqL1xuICBnZXQgYWxwaGFNb2RlKCkge1xuICAgIHJldHVybiB0aGlzLl9fYWxwaGFNb2RlO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGFscGhhIG1vZGUgb2YgdGhlIG1hdGVyaWFsLlxuICAgKiBUaGlzIHdpbGwgaW52YWxpZGF0ZSBzaGFkZXJzIGFuZCByZWNhbGN1bGF0ZSB0aGUgZmluZ2VycHJpbnQuXG4gICAqIEBwYXJhbSBtb2RlIC0gVGhlIGFscGhhIG1vZGUgdG8gc2V0XG4gICAqL1xuICBzZXQgYWxwaGFNb2RlKG1vZGU6IEFscGhhTW9kZUVudW0pIHtcbiAgICB0aGlzLl9fYWxwaGFNb2RlID0gbW9kZTtcbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICAgIHRoaXMubWFrZVNoYWRlcnNJbnZhbGlkYXRlKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdW5pcXVlIG1hdGVyaWFsIElELlxuICAgKiBAcmV0dXJucyBUaGUgbWF0ZXJpYWwgVUlEXG4gICAqL1xuICBnZXQgbWF0ZXJpYWxVSUQoKTogTWF0ZXJpYWxVSUQge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxVaWQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF0ZXJpYWwgc2VyaWFsIElEIHdpdGhpbiB0aGUgbWF0ZXJpYWwgdHlwZS5cbiAgICogQHJldHVybnMgVGhlIG1hdGVyaWFsIFNJRFxuICAgKi9cbiAgZ2V0IG1hdGVyaWFsU0lEKCk6IE1hdGVyaWFsU0lEIHtcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsU2lkO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1hdGVyaWFsIHN1cHBvcnRzIHNraW5uaW5nLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHNraW5uaW5nIGlzIHN1cHBvcnRlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBnZXQgaXNTa2lubmluZygpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fbWF0ZXJpYWxDb250ZW50LmlzU2tpbm5pbmc7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoaXMgbWF0ZXJpYWwgc3VwcG9ydHMgbW9ycGhpbmcuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgbW9ycGhpbmcgaXMgc3VwcG9ydGVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc01vcnBoaW5nKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9tYXRlcmlhbENvbnRlbnQuaXNNb3JwaGluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtYXRlcmlhbCBzdXBwb3J0cyBsaWdodGluZy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBsaWdodGluZyBpcyBzdXBwb3J0ZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0IGlzTGlnaHRpbmcoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX21hdGVyaWFsQ29udGVudC5pc0xpZ2h0aW5nO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1hdGVyaWFsIHR5cGUgbmFtZS5cbiAgICogVGhpcyBpbmNsdWRlcyB0aGUgZnVsbCB0eXBlIG5hbWUgd2l0aCB2YXJpYXRpb24gaWRlbnRpZmllciBmb3IgaW50ZXJuYWwgdXNlLlxuICAgKiBAcmV0dXJucyBUaGUgbWF0ZXJpYWwgdHlwZSBuYW1lXG4gICAqL1xuICBnZXQgbWF0ZXJpYWxUeXBlTmFtZSgpOiBzdHJpbmcge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxUeXBlTmFtZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBiYXNlIG1hdGVyaWFsIG5hbWUgd2l0aG91dCB2YXJpYXRpb24gaWRlbnRpZmllci5cbiAgICogVGhpcyBpcyB0aGUgaHVtYW4tcmVhZGFibGUgbWF0ZXJpYWwgdHlwZSBuYW1lIChlLmcuLCBcIlBiclViZXJcIiwgXCJDbGFzc2ljVWJlclwiKS5cbiAgICogQHJldHVybnMgVGhlIGJhc2UgbWF0ZXJpYWwgbmFtZVxuICAgKi9cbiAgZ2V0IGJhc2VNYXRlcmlhbE5hbWUoKTogc3RyaW5nIHtcbiAgICByZXR1cm4gdGhpcy5fbWF0ZXJpYWxDb250ZW50LmdldEJhc2VNYXRlcmlhbE5hbWUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYXRlcmlhbCB2YXJpYXRpb24gaWRlbnRpZmllci5cbiAgICogVGhpcyByZXByZXNlbnRzIHRoZSBwYXJhbWV0ZXIgdmFyaWF0aW9uIHBhcnQgb2YgdGhlIG1hdGVyaWFsIHR5cGUuXG4gICAqIEByZXR1cm5zIFRoZSB2YXJpYXRpb24gaWRlbnRpZmllciBzdHJpbmdcbiAgICovXG4gIGdldCBtYXRlcmlhbFZhcmlhdGlvbklkZW50aWZpZXIoKTogc3RyaW5nIHtcbiAgICByZXR1cm4gdGhpcy5fbWF0ZXJpYWxDb250ZW50LmdldE1hdGVyaWFsVmFyaWF0aW9uSWRlbnRpZmllcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgc3RhdGUgdmVyc2lvbiBvZiB0aGlzIG1hdGVyaWFsLlxuICAgKiBUaGlzIGlzIGluY3JlbWVudGVkIHdoZW5ldmVyIHRoZSBtYXRlcmlhbCdzIHN0YXRlIGNoYW5nZXMuXG4gICAqIEByZXR1cm5zIFRoZSBzdGF0ZSB2ZXJzaW9uIG51bWJlclxuICAgKi9cbiAgZ2V0IHN0YXRlVmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fc3RhdGVWZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIEludmFsaWRhdGVzIGFsbCBzaGFkZXIgcHJvZ3JhbXMgYXNzb2NpYXRlZCB3aXRoIHRoaXMgbWF0ZXJpYWwuXG4gICAqIFRoaXMgZm9yY2VzIHNoYWRlciByZWNvbXBpbGF0aW9uIG9uIHRoZSBuZXh0IHJlbmRlci5cbiAgICovXG4gIG1ha2VTaGFkZXJzSW52YWxpZGF0ZSgpIHtcbiAgICB0aGlzLl9zaGFkZXJQcm9ncmFtVWlkTWFwLmNsZWFyKCk7XG4gICAgdGhpcy5fc2hhZGVyUHJvZ3JhbUNvbXBvbmVudFN0YXRlVmVyc2lvbk1hcC5jbGVhcigpO1xuICAgIHRoaXMuX19zdGF0ZVZlcnNpb24rKztcbiAgICB0aGlzLl9faW5jcmVtZW50UGlwZWxpbmVTdGF0ZVZlcnNpb24oKTtcbiAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50U3RhdGVWZXJzaW9uKCk7XG4gIH1cblxuICB1cGRhdGVTdGF0ZVZlcnNpb24oKSB7XG4gICAgdGhpcy5fX3N0YXRlVmVyc2lvbisrO1xuICAgIC8vIENhbGxlZCB3aGVuIHRoZSBzaGFkZXIgcHJvZ3JhbSBjYWNoZSBtaXNzZXMsIHNvIGEgbmV3IEdQVVNoYWRlck1vZHVsZVxuICAgIC8vIHdpbGwgYmUgY3JlYXRlZC4gVGhlIHJlbmRlciBwaXBlbGluZSBlbWJlZHMgdGhlIG1vZHVsZSBhbmQgbXVzdCBiZVxuICAgIC8vIHJlYnVpbHQgYXMgd2VsbC5cbiAgICB0aGlzLl9faW5jcmVtZW50UGlwZWxpbmVTdGF0ZVZlcnNpb24oKTtcbiAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50U3RhdGVWZXJzaW9uKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmVyc2lvbiB0aGF0IGlzIGJ1bXBlZCBvbmx5IHdoZW4gdGhlIHJlbmRlciBwaXBlbGluZVxuICAgKiBjb25maWd1cmF0aW9uIGNoYW5nZXMgKHNoYWRlciBwcm9ncmFtLCBibGVuZCBzdGF0ZSwgY3VsbCBtb2RlLCAuLi4pLlxuICAgKiBVbmlmb3JtIHBhcmFtZXRlciB1cGRhdGVzIGRvIG5vdCBhZmZlY3QgdGhpcyB2ZXJzaW9uLlxuICAgKiBAcmV0dXJucyBUaGUgcGlwZWxpbmUgc3RhdGUgdmVyc2lvbiBudW1iZXJcbiAgICovXG4gIGdldCBwaXBlbGluZVN0YXRlVmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fcGlwZWxpbmVTdGF0ZVZlcnNpb247XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmVyc2lvbiB0aGF0IGlzIGJ1bXBlZCBvbmx5IHdoZW4gdGV4dHVyZSBvciBzYW1wbGVyIGJpbmRpbmdzXG4gICAqIGNoYW5nZS4gVXNlZCB0byBpbnZhbGlkYXRlIFdlYkdQVSBiaW5kIGdyb3VwcyBhbmQgcmVuZGVyIGJ1bmRsZXMuXG4gICAqIEByZXR1cm5zIFRoZSB0ZXh0dXJlIGJpbmRpbmcgc3RhdGUgdmVyc2lvbiBudW1iZXJcbiAgICovXG4gIGdldCB0ZXh0dXJlU3RhdGVWZXJzaW9uKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlU3RhdGVWZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNoYWRlciBub2RlIEpTT04gZGF0YSBmb3Igbm9kZS1iYXNlZCBtYXRlcmlhbHMuXG4gICAqIFRoaXMgaXMgdXNlZCBieSBSSE9ET05JVEVfbWF0ZXJpYWxzX25vZGUgZXh0ZW5zaW9uLlxuICAgKiBAcmV0dXJucyBUaGUgc2hhZGVyIG5vZGUgSlNPTiBkYXRhLCBvciB1bmRlZmluZWQgaWYgbm90IGEgbm9kZS1iYXNlZCBtYXRlcmlhbFxuICAgKi9cbiAgZ2V0IHNoYWRlck5vZGVKc29uKCk6IHVua25vd24gfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyTm9kZUpzb247XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgc2hhZGVyIG5vZGUgSlNPTiBkYXRhIGZvciBub2RlLWJhc2VkIG1hdGVyaWFscy5cbiAgICogVGhpcyBtYXJrcyB0aGUgbWF0ZXJpYWwgYXMgYSBub2RlLWJhc2VkIGN1c3RvbSBzaGFkZXIgbWF0ZXJpYWwuXG4gICAqIEBwYXJhbSBqc29uIC0gVGhlIHNoYWRlciBub2RlIEpTT04gZGF0YVxuICAgKi9cbiAgc2V0IHNoYWRlck5vZGVKc29uKGpzb246IHVua25vd24gfCB1bmRlZmluZWQpIHtcbiAgICB0aGlzLl9fc2hhZGVyTm9kZUpzb24gPSBqc29uO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVuaWZvcm0gdmFsdWVzIGZvciBub2RlLWJhc2VkIG1hdGVyaWFscy5cbiAgICogQHJldHVybnMgVGhlIHVuaWZvcm0gdmFsdWVzIG9iamVjdCwgb3IgdW5kZWZpbmVkIGlmIG5vdCBzZXRcbiAgICovXG4gIGdldCBzaGFkZXJOb2RlVW5pZm9ybXMoKTogeyBbbmFtZTogc3RyaW5nXTogbnVtYmVyIHwgbnVtYmVyW10gfSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19zaGFkZXJOb2RlVW5pZm9ybXM7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdW5pZm9ybSB2YWx1ZXMgZm9yIG5vZGUtYmFzZWQgbWF0ZXJpYWxzLlxuICAgKiBAcGFyYW0gdW5pZm9ybXMgLSBUaGUgdW5pZm9ybSB2YWx1ZXMgb2JqZWN0XG4gICAqL1xuICBzZXQgc2hhZGVyTm9kZVVuaWZvcm1zKHVuaWZvcm1zOiB7IFtuYW1lOiBzdHJpbmddOiBudW1iZXIgfCBudW1iZXJbXSB9IHwgdW5kZWZpbmVkKSB7XG4gICAgdGhpcy5fX3NoYWRlck5vZGVVbmlmb3JtcyA9IHVuaWZvcm1zO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1hdGVyaWFsIGlzIGEgbm9kZS1iYXNlZCBjdXN0b20gc2hhZGVyIG1hdGVyaWFsLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoaXMgaXMgYSBub2RlLWJhc2VkIG1hdGVyaWFsIChoYXMgc2hhZGVyTm9kZUpzb24gc2V0KVxuICAgKi9cbiAgZ2V0IGlzTm9kZUJhc2VkTWF0ZXJpYWwoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19zaGFkZXJOb2RlSnNvbiAhPSBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNoYWRlciBub2RlIGZpbGUgbmFtZSBmb3IgZXhwb3J0LlxuICAgKiBUaGlzIGlzIHVzZWQgdG8gc3BlY2lmeSB0aGUgLnJtbiBmaWxlIG5hbWUgaW4gdGhlIFJIT0RPTklURV9tYXRlcmlhbHNfbm9kZSBleHRlbnNpb24uXG4gICAqIEByZXR1cm5zIFRoZSBzaGFkZXIgbm9kZSBmaWxlIG5hbWUsIG9yIHVuZGVmaW5lZCBpZiBub3Qgc2V0XG4gICAqL1xuICBnZXQgc2hhZGVyTm9kZUZpbGVOYW1lKCk6IHN0cmluZyB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19zaGFkZXJOb2RlRmlsZU5hbWU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgc2hhZGVyIG5vZGUgZmlsZSBuYW1lIGZvciBleHBvcnQuXG4gICAqIEBwYXJhbSBmaWxlTmFtZSAtIFRoZSAucm1uIGZpbGUgbmFtZSB0byB1c2UgaW4gdGhlIFJIT0RPTklURV9tYXRlcmlhbHNfbm9kZSBleHRlbnNpb25cbiAgICovXG4gIHNldCBzaGFkZXJOb2RlRmlsZU5hbWUoZmlsZU5hbWU6IHN0cmluZyB8IHVuZGVmaW5lZCkge1xuICAgIHRoaXMuX19zaGFkZXJOb2RlRmlsZU5hbWUgPSBmaWxlTmFtZTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQVFBLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQW1DLHdCQUF3QjtBQUMzRCxTQUFTLGlCQUFxQztBQUM5QyxTQUFTLGFBQTZCO0FBQ3RDLFNBQVMsdUJBQXVCO0FBTWhDLFNBQVMsa0JBQWtCO0FBRTNCLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsVUFBVTtBQUNuQixTQUFTLGNBQWM7QUFHdkIsU0FBUyxlQUFlO0FBbURqQixJQUFNLFdBQU4sY0FBdUIsU0FBUztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQThEckMsWUFDRSxRQUNBLGFBQ0EsYUFDQSxhQUNBLGtCQUNBLGNBQ0E7QUFDQSxVQUFNO0FBakVSLDhCQUErRCxvQkFBSSxJQUFJO0FBQ3ZFLG1DQUFvRSxvQkFBSSxJQUFJO0FBQzVFLDBDQUEyRSxvQkFBSSxJQUFJO0FBQ25GLDBDQUEyRSxvQkFBSSxJQUFJO0FBQ25GLDBCQUFnRSxvQkFBSSxJQUFJO0FBQ3hFLFNBQVFBLEtBQTRELG9CQUFJLElBQUk7QUFHNUU7QUFBQSxTQUFRLHVCQUF1RSxvQkFBSSxJQUFJO0FBRXZGO0FBQUEsU0FBUSx5Q0FBNEUsb0JBQUksSUFBSTtBQUM1RixTQUFBQyxLQUE2QjtBQUU3QixTQUFBQyxLQUE2QjtBQUc3QjtBQUFBO0FBQUEsU0FBUUMsS0FBYyxVQUFVO0FBQ2hDLFNBQU8sa0JBQWtCO0FBQ3pCLFNBQU8saUJBQWlCLENBQUMsTUFBTSxNQUFNLE1BQU0sSUFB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dUI7QUFBQSxFQUM5QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLHNCQUErQjtBQUNqQyxXQUFPLEtBQUtELE1BQW9CO0FBQUEsRUFDbEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxJQUFJLHFCQUF5QztBQUMzQyxXQUFPLEtBQUtFO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLG1CQUFtQixVQUE4QjtBQUNuRCxTQUFLQSxLQUF1QjtBQUFBLEVBQzlCO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fYmVsb25nUHJpbWl0aXZlcyIsICJfX21hdGVyaWFsVWlkIiwgIl9fbWF0ZXJpYWxTaWQiLCAiX19hbHBoYU1vZGUiLCAiX19hbHBoYVRvQ292ZXJhZ2UiLCAiX19ibGVuZEVxdWF0aW9uTW9kZSIsICJfX2JsZW5kRXF1YXRpb25Nb2RlQWxwaGEiLCAiX19ibGVuZEZ1bmNTcmNGYWN0b3IiLCAiX19ibGVuZEZ1bmNEc3RGYWN0b3IiLCAiX19ibGVuZEZ1bmNBbHBoYVNyY0ZhY3RvciIsICJfX2JsZW5kRnVuY0FscGhhRHN0RmFjdG9yIiwgIl9fc3RhdGVWZXJzaW9uIiwgIl9fcGlwZWxpbmVTdGF0ZVZlcnNpb24iLCAiX190ZXh0dXJlU3RhdGVWZXJzaW9uIiwgIl9fZmluZ2VyUHJpbnQiLCAiX19zaGFkZXJEZWZpbmVzIiwgIl9fdGV4dHVyZUJpbmRpbmdTaWduYXR1cmUiLCAiX190ZXh0dXJlQmluZGluZ1NpZ25hdHVyZVZlcnNpb24iLCAiX19tdWx0aURyYXdTdGF0ZUtleSIsICJfX211bHRpRHJhd1N0YXRlS2V5VmVyc2lvbiIsICJfX2VuZ2luZSIsICJfX21hdGVyaWFsVGlkIiwgIl9fbWF0ZXJpYWxUeXBlTmFtZSIsICJfX2luY3JlbWVudFBpcGVsaW5lU3RhdGVWZXJzaW9uIiwgIl9fdHJlYXRGb3JNaW5NYXgiLCAiX19zaGFkZXJOb2RlSnNvbiIsICJfX3NoYWRlck5vZGVVbmlmb3JtcyIsICJfX3NoYWRlck5vZGVGaWxlTmFtZSJdCn0K
