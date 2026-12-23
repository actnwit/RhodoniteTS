import type {
  CGAPIResourceHandle,
  Index,
  MaterialSID,
  MaterialTID,
  MaterialUID,
  PrimitiveUID,
} from '../../../types/CommonTypes';
import { Component } from '../../core/Component';
import { RnObject } from '../../core/RnObject';
import type { ShaderSemanticsInfo } from '../../definitions';
import { AlphaMode, type AlphaModeEnum } from '../../definitions/AlphaMode';
import { CompositionType } from '../../definitions/CompositionType';
import type {
  getShaderPropertyFuncOfGlobalDataRepository,
  getShaderPropertyFuncOfMaterial,
  ShaderSemanticsName,
} from '../../definitions/ShaderSemantics';
import { ShaderType } from '../../definitions/ShaderType';
import type { TextureColorSpace } from '../../definitions/TextureColorSpace';
import type { Primitive } from '../../geometry/Primitive';
import { AnimatedQuaternion } from '../../math/AnimatedQuaternion';
import { AnimatedScalar } from '../../math/AnimatedScalar';
import { AnimatedVector2 } from '../../math/AnimatedVector2';
import { AnimatedVector3 } from '../../math/AnimatedVector3';
import { AnimatedVector4 } from '../../math/AnimatedVector4';
import { AnimatedVectorN } from '../../math/AnimatedVectorN';
import type { IAnimatedValue } from '../../math/IAnimatedValue';
import { MathClassUtil } from '../../math/MathClassUtil';
import { Logger } from '../../misc/Logger';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import type { Sampler } from '../../textures/Sampler';
import type { MaterialTypeSchema } from '../schema/defineMaterialType';
import type { AbstractMaterialContent } from './AbstractMaterialContent';
import {
  _getDefaultRenderStateBits,
  _isDrawOrderIndependent,
  MaterialRenderState,
  RENDER_STATE_KEY_BITS,
} from './MaterialRenderState';
import { assignSamplerBindings, type SamplerAssignment } from './MaterialSamplerAssignment';
import type { MaterialTypeName, ShaderVariable } from './MaterialTypes';

type PrimitiveFingerPrint = string;

/** The texture parameters each texture has been reported for, so that a mismatch is reported once. */
const colorSpaceWarnings = new WeakMap<AbstractTexture, Set<ShaderSemanticsName>>();

/**
 * Returns the name of the hidden flag parameter that records whether the texture bound to a texture parameter that
 * expects sRGB data is stored in an sRGB format, so that the shader decodes it only when it is not.
 * @internal
 */
export function _srgbFormatFlagName(textureParamName: string): string {
  return `${textureParamName}IsSrgbFormat`;
}

/**
 * Shortens a texture name for a log message. The glTF importer names a texture after its image URI, which for an
 * embedded image is a data URI holding the whole encoded image: only its media type is kept.
 * @internal Exported for tests
 */
export function _textureNameForLog(name: string): string {
  if (name.startsWith('data:')) {
    const comma = name.indexOf(',');
    const header = (comma >= 0 ? name.slice(0, comma) : name).slice(0, 64);
    return `${header},...`;
  }
  return name;
}

/**
 * Warns that a texture stored in one color space is bound to a texture parameter whose shader expects the other one.
 * Reported once per texture and parameter name, since a model usually binds the same texture to many materials.
 */
function warnColorSpaceMismatch(
  materialTypeName: MaterialTypeName,
  shaderSemantic: ShaderSemanticsName,
  expected: TextureColorSpace,
  texture: AbstractTexture
) {
  let reported = colorSpaceWarnings.get(texture);
  if (reported == null) {
    reported = new Set();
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

/**
 * What a material keeps of the material type schema that created it (see `defineMaterialType`).
 * @internal
 */
export interface MaterialTypeRuntime {
  /** The name of the material type. */
  readonly name: string;
  /** The declaration of the material type (e.g. for its glTF bindings). */
  readonly schema: MaterialTypeSchema;
  /** Creates the typed parameter object (`material.params`) of a material of this type. */
  _createParams(material: Material): object;
  /** Returns the handle of an application-set parameter of this type by its name. */
  _getHandle(name: string): { readonly name: string; readonly kind: string; readonly index: number } | undefined;
  /** Returns the parameters of a texture's glTF `textureInfo`, or undefined when the texture declares none. */
  _getTextureInfo(name: string): TextureInfoParamNames | undefined;
}

/** The parameters that hold a texture's glTF `textureInfo` (see `textureInfo` in `TextureParamOptions`). */
export type TextureInfoParamNames = {
  readonly texture: string;
  readonly texCoord: string;
  readonly scale: string;
  readonly offset: string;
  readonly rotation: string;
};

/**
 * The Material class represents a material definition for 3D rendering in the Rhodonite engine.
 *
 * A material defines how a 3D object's surface appears when rendered, including:
 * - Shader programs and their parameters
 * - Texture bindings and sampling configurations
 * - Blending and transparency settings
 * - Rendering state configuration (culling, depth testing, etc.)
 *
 * ## Key Features:
 * - **Shader Management**: Automatically compiles and caches shader programs per primitive
 * - **Parameter Binding**: Supports both static and animated shader parameters
 * - **Texture Handling**: Manages texture bindings with customizable samplers
 * - **Blending Control**: Fine-grained control over alpha blending operations
 * - **Multi-API Support**: Compatible with both WebGL and WebGPU rendering backends
 * - **Performance Optimization**: A numeric render state key and state versioning
 *
 * ## Material Types:
 * Materials are categorized by type (e.g., PBR, Phong, Custom) and can support:
 * - Skinning animations for skeletal meshes
 * - Morphing animations for vertex-based deformations
 * - Lighting calculations with various models
 *
 * ## Usage Examples:
 * ```typescript
 * // Set a parameter of a typed material (e.g. created by `PbrUber.create` or `createPbrUberMaterial`)
 * material.params.baseColorFactor = [1.0, 0.5, 0.0, 1.0];
 *
 * // Set a parameter of a material of an unknown type, by name
 * setParamByName(material, 'baseColorFactor', [1.0, 0.5, 0.0, 1.0]);
 *
 * // Assign a texture with a custom sampler (binding a texture never changes the alpha mode)
 * const sampler = new Sampler(engine, { magFilter: TextureParameter.Linear, minFilter: TextureParameter.Linear });
 * setParamByName(material, 'baseColorTexture', { texture, sampler });
 *
 * // Configure blending for transparency, and draw both faces
 * material.alphaMode = AlphaMode.Blend;
 * material.renderState.blendColor = { srcFactor: Blend.SrcAlpha, dstFactor: Blend.OneMinusSrcAlpha };
 * material.renderState.cullMode = 'none';
 * ```
 *
 * ## State Management:
 * The material maintains internal state versioning for efficient change detection
 * and shader program invalidation when parameters change.
 *
 * @see {@link AbstractMaterialContent} for material-specific implementations
 * @see {@link AlphaMode} for transparency configuration options
 * @see {@link Primitive} for geometry that uses materials
 */
export class Material extends RnObject {
  private __engine: Engine;
  // Internal Resources
  __materialTypeName: MaterialTypeName;
  _materialContent: AbstractMaterialContent;
  _allFieldVariables: Map<ShaderSemanticsName, ShaderVariable> = new Map();
  _autoFieldVariablesOnly: Map<ShaderSemanticsName, ShaderVariable> = new Map();
  _autoTextureFieldVariablesOnly: Map<ShaderSemanticsName, ShaderVariable> = new Map();
  _autoUniformFieldVariablesOnly: Map<ShaderSemanticsName, ShaderVariable> = new Map();
  _allFieldsInfo: Map<ShaderSemanticsName, ShaderSemanticsInfo> = new Map();
  private __belongPrimitives: Map<PrimitiveUID, WeakRef<Primitive>> = new Map();

  // Ids
  private _shaderProgramUidMap: Map<PrimitiveFingerPrint, CGAPIResourceHandle> = new Map();
  // Tracks component buffer layout version per primitive to invalidate shaders when new BufferViews are added
  private _shaderProgramComponentStateVersionMap: Map<PrimitiveFingerPrint, number> = new Map();
  __materialUid: MaterialUID = -1;
  private __materialTid: MaterialTID;
  __materialSid: MaterialSID = -1; // material serial Id in the material type

  // Common Rendering States
  private __alphaMode = AlphaMode.Opaque;
  private __isTranslucent = false;
  private __renderState: MaterialRenderState | undefined = undefined;
  // The key of the default state (the alpha mode Opaque has index 0).
  private __renderStateKey = _getDefaultRenderStateBits();
  // The interned id of the stencil state (0 without stencil). Kept out of the numeric key, which it would make inexact
  // above 2^53: the ids grow with the distinct stencil states created.
  private __stencilKeyId = 0;
  // Whether the draws of the material may be reordered (the default state: depth writes, 'less', no stencil).
  private __isDrawOrderIndependent = true;
  // The channels the material writes (bit 0 red to bit 3 alpha), which the draw order also depends on: the multi-draw
  // reorder compares the color write masks of the draws (see _isColorWriteMaskFull).
  private __colorWriteMaskBits = 0b1111;

  private __stateVersion = 0;
  // Incremented only when the render pipeline configuration changes (shader
  // program, blend state, cull mode, ...). Uniform value updates do not need a
  // new pipeline, so they must not bump this version.
  private __pipelineStateVersion = 0;
  // Incremented only when texture/sampler bindings change. WebGPU bind groups
  // must be recreated for these changes, while uniform updates are written to
  // the storage buffer and leave the bind groups untouched.
  private __textureStateVersion = 0;

  private __shaderDefines: Set<string> = new Set();

  /**
   * The material type that created this material, when it was created from a material type schema
   * (see `defineMaterialType`). Undefined for the other materials.
   * @internal
   */
  _materialType: MaterialTypeRuntime | undefined = undefined;
  /**
   * Whether the material reads more textures in a shader stage than the device allows (see `defineMaterialType`).
   * Such a material is not drawn (see `isSkipDrawing`).
   * @internal
   */
  _isOverTextureLimit = false;
  private __params: object | undefined = undefined;

  // Node-based shader material properties (for RHODONITE_materials_node extension)
  private __shaderNodeJson?: unknown;
  private __shaderNodeUniforms?: { [name: string]: number | number[] };
  private __shaderNodeFileName?: string;

  /**
   * Creates a new Material instance.
   * @param materialTid - The material type ID
   * @param materialUid - The unique material ID
   * @param materialSid - The material serial ID within the material type
   * @param materialTypeName - The name of the material type
   * @param materialNode - The abstract material content associated with this material
   */
  constructor(
    engine: Engine,
    materialTid: Index,
    materialUid: MaterialUID,
    materialSid: MaterialSID,
    materialTypeName: string,
    materialNode: AbstractMaterialContent
  ) {
    super();
    this.__engine = engine;
    this._materialContent = materialNode;
    this.__materialTid = materialTid;
    this.__materialUid = materialUid;
    this.__materialSid = materialSid;
    this.__materialTypeName = materialTypeName;
  }

  /**
   * Adds a shader define directive that will be included in shader compilation.
   * This will invalidate existing shaders and require recompilation.
   * @param define - The define directive to add (e.g., "USE_NORMAL_MAPPING")
   */
  addShaderDefine(define: string) {
    this.__shaderDefines.add(define);
    this.makeShadersInvalidate();
  }

  /**
   * Removes a shader define directive from the material.
   * This will invalidate existing shaders and require recompilation.
   * @param define - The define directive to remove
   */
  removeShaderDefine(define: string) {
    this.__shaderDefines.delete(define);
    this.makeShadersInvalidate();
  }

  /**
   * Gets all shader define directives currently set on this material.
   * @returns A Set containing all shader defines
   */
  getShaderDefines() {
    return this.__shaderDefines;
  }

  /**
   * Checks if a specific shader define directive is set on this material.
   * @param define - The define directive to check for
   * @returns True if the define is set, false otherwise
   */
  isShaderDefine(define: string): boolean {
    return this.__shaderDefines.has(define);
  }

  /**
   * The fixed-function state the material draws with: culling, color write mask, blending, depth writes of blended
   * materials and alpha to coverage. See {@link MaterialRenderState}.
   */
  get renderState(): MaterialRenderState {
    // Created on first access, so that materials that keep the defaults do not hold one.
    this.__renderState ??= new MaterialRenderState(this);
    return this.__renderState;
  }

  /**
   * Updates the render state key after a change of the render state, the alpha mode or the translucency.
   * @internal Called by {@link MaterialRenderState}
   */
  _onRenderStateChanged(): void {
    // Added arithmetically: the key has more bits than the 32 of the bitwise operators.
    const key =
      (this.__renderState?._pack() ?? _getDefaultRenderStateBits()) +
      this.__alphaMode.index * 2 ** RENDER_STATE_KEY_BITS +
      (this.__isTranslucent ? 1 : 0) * 2 ** (RENDER_STATE_KEY_BITS + 2);
    const stencilKeyId = this.__renderState?._stencilKeyId ?? 0;
    if (key !== this.__renderStateKey || stencilKeyId !== this.__stencilKeyId) {
      this.__renderStateKey = key;
      this.__stencilKeyId = stencilKeyId;
      this.__stateVersion++;
      this.__engine.materialRepository._incrementStateVersion();
      this.__incrementPipelineStateVersion();
      const isDrawOrderIndependent = this.__renderState == null || _isDrawOrderIndependent(this.__renderState);
      const mask = this.__renderState?.colorWriteMask;
      const colorWriteMaskBits =
        mask == null ? 0b1111 : (mask[0] ? 1 : 0) + (mask[1] ? 2 : 0) + (mask[2] ? 4 : 0) + (mask[3] ? 8 : 0);
      if (
        isDrawOrderIndependent !== this.__isDrawOrderIndependent ||
        colorWriteMaskBits !== this.__colorWriteMaskBits
      ) {
        this.__isDrawOrderIndependent = isDrawOrderIndependent;
        this.__colorWriteMaskBits = colorWriteMaskBits;
        // The sorted draw order of the render passes (the multi-draw reorder) depends on it.
        this.__engine.materialRepository._incrementDrawOrderVersion();
      }
    }
  }

  /**
   * A number that identifies the render state of the material (its {@link renderState}, alpha mode and translucency)
   * except the stencil, which {@link _stencilKeyId} identifies: materials with the same keys and the same shader
   * program can share a render pipeline.
   * @internal For the renderers
   */
  get _renderStateKey(): number {
    return this.__renderStateKey;
  }

  /**
   * The id of the material's stencil state (`renderState.stencil`; 0 for the default state, which uses no stencil).
   * Equal ids are equal states.
   * @internal For the renderers
   */
  get _stencilKeyId(): number {
    return this.__stencilKeyId;
  }

  private __incrementPipelineStateVersion() {
    this.__pipelineStateVersion++;
    this.__engine.materialRepository._incrementBindingStateVersion();
  }

  private __textureBindingSignature = '';
  private __textureBindingSignatureVersion = -1;
  private __samplerAssignment: SamplerAssignment | undefined = undefined;
  private __samplerAssignmentVersion = -1;

  /**
   * The key of the sampler assignment ({@link Material._getSamplerAssignment}) that the WebGPU shader programs of this
   * material were built with. When the bound samplers change it, the programs are rebuilt.
   * @internal
   */
  _shaderSamplerAssignmentKey: string | undefined = undefined;

  /**
   * Returns the sampler bindings of the textures of this material (WebGPU bind group 2): textures whose bound
   * samplers sample identically share one, so that the material can read more textures in a shader stage than the
   * device allows samplers. The WGSL declarations and the bind groups both follow it.
   * @internal
   */
  _getSamplerAssignment(): SamplerAssignment {
    if (this.__samplerAssignment != null && this.__samplerAssignmentVersion === this.__textureStateVersion) {
      return this.__samplerAssignment;
    }
    const textures: { semantic: ShaderSemanticsName; sampler: Sampler | undefined }[] = [];
    for (const [semantic, info] of this._allFieldsInfo) {
      if (CompositionType.isTexture(info.compositionType)) {
        const sampler = this._allFieldVariables.get(semantic)?.value[2] as Sampler | undefined;
        textures.push({ semantic, sampler });
      }
    }
    this.__samplerAssignment = assignSamplerBindings(textures);
    this.__samplerAssignmentVersion = this.__textureStateVersion;
    return this.__samplerAssignment;
  }
  private __multiDrawStateKey = '';
  private __multiDrawStateKeyVersion = -1;

  /**
   * Signature of the texture/sampler bindings and the true uniforms that are set per
   * material in WebGL2 mode. Materials with the same signature can share one
   * multi-draw batch (their per-draw state differs only in the data texture row).
   * @internal
   */
  _getTextureBindingSignature(): string {
    if (this.__textureBindingSignatureVersion === this.__stateVersion) {
      return this.__textureBindingSignature;
    }
    let str = '';
    for (const [semantic, field] of this._autoTextureFieldVariablesOnly) {
      const value = field.value;
      str += `${semantic}:${value[0]}:${value[1]?._textureResourceUid ?? -1}:${value[2]?._samplerResourceUid ?? -1};`;
    }
    for (const [semantic, field] of this._autoUniformFieldVariablesOnly) {
      const value = field.value;
      const raw = value?._v ?? value;
      str += `${semantic}:${Array.isArray(raw) || ArrayBuffer.isView(raw) ? Array.from(raw as any).join(',') : String(raw)};`;
    }
    this.__textureBindingSignature = str;
    this.__textureBindingSignatureVersion = this.__stateVersion;
    return str;
  }

  /**
   * Key of the material state that must be identical for a multi-draw batch:
   * material type, shader semantics variant, shader defines, render state key,
   * texture bindings and true-uniform values.
   * @internal
   */
  _getMultiDrawStateKey(): string {
    if (this.__multiDrawStateKeyVersion === this.__stateVersion) {
      return this.__multiDrawStateKey;
    }
    this.__multiDrawStateKey = `${this.__materialTypeName}|${this._materialContent.getMaterialSemanticsVariantName()}|${[
      ...this.__shaderDefines,
    ]
      .sort()
      .join(',')}|${this.__renderStateKey}|${this.__stencilKeyId}|${this._getTextureBindingSignature()}`;
    this.__multiDrawStateKeyVersion = this.__stateVersion;
    return this.__multiDrawStateKey;
  }

  ///
  /// Parameter Setters
  ///

  /**
   * Checks if a value is an animated value (implements IAnimatedValue).
   * @param value - The value to check
   * @returns True if the value is an animated value, false otherwise
   */
  public _isAnimatedValue(value: any): value is IAnimatedValue {
    return (
      value instanceof AnimatedScalar ||
      value instanceof AnimatedVector2 ||
      value instanceof AnimatedVector3 ||
      value instanceof AnimatedVector4 ||
      value instanceof AnimatedQuaternion ||
      value instanceof AnimatedVectorN
    );
  }

  /**
   * Writes a parameter value by name, without type checks; nothing happens when the material does not have the
   * parameter.
   * @internal Called from `setParamByName` (for the materials without a schema)
   * @param shaderSemanticName - The parameter
   * @param value - The value (can be static or animated)
   */
  _setParameterValue(shaderSemanticName: ShaderSemanticsName, value: any): void {
    const info = this._allFieldsInfo.get(shaderSemanticName);
    if (info != null) {
      let valueObj: ShaderVariable | undefined;
      if (info.soloDatum) {
        valueObj = this.__engine.materialRepository._soloDatumFields
          .get(this.__materialTypeName)!
          .get(shaderSemanticName);
      } else {
        valueObj = this._allFieldVariables.get(shaderSemanticName);
      }
      if (this._isAnimatedValue(value)) {
        this.__bindAnimatedValueTo(valueObj!, value);
      } else {
        const updated = MathClassUtil._setForce(valueObj!.value, value);
        if (updated) {
          this.__stateVersion++;
          this.__engine.materialRepository._incrementStateVersion();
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
  _bindAnimatedValue(shaderSemanticName: ShaderSemanticsName, value: IAnimatedValue): boolean {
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
    const valueObj = info.soloDatum
      ? this._getSoloDatumVariable(shaderSemanticName)
      : this._allFieldVariables.get(shaderSemanticName);
    if (valueObj == null) {
      return false;
    }
    this.__bindAnimatedValueTo(valueObj, value);
    return true;
  }

  private __bindAnimatedValueTo(valueObj: ShaderVariable, value: IAnimatedValue) {
    value.setFloat32Array(valueObj.value._v);
    valueObj.value = value;
    this.__stateVersion++;
    this.__engine.materialRepository._incrementStateVersion();
  }

  /**
   * Binds a texture and a sampler to a texture parameter. It does not change the alpha mode.
   * @internal Called from the typed parameter API (`setParam`, `setParamByName`)
   * @param shaderSemantic - The texture parameter
   * @param texture - The texture to bind
   * @param sampler - The sampler to bind; undefined binds none (WebGL2 then samples with the texture's own settings)
   * @returns Whether the binding changed (false when the parameter does not exist or the binding is the same)
   */
  _setTextureBinding(
    shaderSemantic: ShaderSemanticsName,
    texture: AbstractTexture,
    sampler: Sampler | undefined
  ): boolean {
    if (sampler != null && !sampler.created) {
      sampler.create();
    }
    const array = this._allFieldVariables.get(shaderSemantic);
    if (array == null) {
      return false;
    }
    // Checked before the identical-binding return, so that binding a texture again after its color space was set
    // reports a mismatch too.
    if (array.info.colorSpace != null && texture.colorSpace != null && texture.colorSpace !== array.info.colorSpace) {
      warnColorSpaceMismatch(this.__materialTypeName, shaderSemantic, array.info.colorSpace, texture);
    }
    // Renderers call this every frame with the same texture/sampler (for
    // example IBL environment maps). Reassigning identical bindings must not
    // invalidate pipelines or bind groups, otherwise WebGPU recreates them
    // every frame and render bundles can never be reused.
    if (array.value[1] === texture && array.value[2] === sampler) {
      return false;
    }
    const previousTexture = array.value[1] as AbstractTexture | undefined;
    const shaderVariable = {
      value: [array.value[0], texture, sampler],
      info: array.info,
    };
    this._allFieldVariables.set(shaderSemantic, shaderVariable);
    if (!array.info.isInternalSetting) {
      this._autoFieldVariablesOnly.set(shaderSemantic, shaderVariable);
      if (CompositionType.isTexture(array.info.compositionType)) {
        this._autoTextureFieldVariablesOnly.set(shaderSemantic, shaderVariable);
      }
    }
    this.__stateVersion++;
    this.__textureStateVersion++;
    this.__engine.materialRepository._incrementStateVersion();
    this.__engine.materialRepository._incrementBindingStateVersion();
    if (array.info.colorSpace === 'srgb') {
      this.__updateSrgbFormatFlag(shaderSemantic, texture, previousTexture);
    }
    return true;
  }

  /**
   * Sets the flag that tells the shader whether the texture bound to a parameter that expects sRGB data is stored in
   * an sRGB format (decoded by the sampler) or must be decoded by the shader. The flag is set again each time the
   * texture is uploaded (its first upload when it was bound before, or a later upload in another format).
   */
  private __updateSrgbFormatFlag(
    shaderSemantic: ShaderSemanticsName,
    texture: AbstractTexture,
    previousTexture: AbstractTexture | undefined
  ) {
    const flagName = _srgbFormatFlagName(shaderSemantic);
    if (!this._allFieldVariables.has(flagName)) {
      return;
    }
    const key = `${this.__materialUid}:${shaderSemantic}`;
    if (previousTexture != null && previousTexture !== texture) {
      previousTexture._removeSrgbFormatListener(key);
    }
    this._setParameterValue(flagName, texture.isSrgbFormat ? 1 : 0);
    // The material is held weakly, so that a texture that outlives the material does not keep it alive.
    const materialRef = new WeakRef<Material>(this);
    texture._addSrgbFormatListener(key, () => {
      const material = materialRef.deref();
      if (material == null || material._allFieldVariables.get(shaderSemantic)?.value[1] !== texture) {
        texture._removeSrgbFormatListener(key);
        return;
      }
      material._setParameterValue(flagName, texture.isSrgbFormat ? 1 : 0);
      // The upload replaced the texture's view: WebGPU must rebuild the bind groups and re-record the render bundles
      // that bind the former one, so that the view and the flag change together.
      material.__textureStateVersion++;
      material.__engine.materialRepository._incrementBindingStateVersion();
    });
  }

  /**
   * Records that the value of a non-texture parameter was written in place (into the memory of its value object).
   * Values are not part of the render state, so the pipelines are kept.
   * @internal Called from the typed parameter API (`setParam`)
   */
  _notifyParameterValueChanged(): void {
    this.__stateVersion++;
    this.__engine.materialRepository._incrementStateVersion();
  }

  /**
   * Returns the shared variable of a solo datum parameter (one value for every material of the type).
   * @internal
   */
  _getSoloDatumVariable(shaderSemantic: ShaderSemanticsName): ShaderVariable | undefined {
    return this.__engine.materialRepository._soloDatumFields.get(this.__materialTypeName)?.get(shaderSemantic);
  }

  /**
   * Returns the engine the material belongs to.
   * @internal
   */
  _getEngine(): Engine {
    return this.__engine;
  }

  /**
   * The typed parameters of a material created from a material type schema (see `defineMaterialType`), or
   * undefined for the other materials. The material type's `create` returns the material with this property typed.
   */
  get params(): unknown {
    if (this.__params === undefined && this._materialType !== undefined) {
      this.__params = this._materialType._createParams(this);
    }
    return this.__params;
  }

  /**
   * Returns the binding of a texture parameter: `[slot, texture, sampler]`, or undefined when the material does not
   * have the parameter.
   * @internal For the renderers, which need the slot
   * @param shaderSemantic - The texture parameter
   */
  _getTextureBinding(shaderSemantic: ShaderSemanticsName) {
    if (this._allFieldsInfo.has(shaderSemantic)) {
      const array = this._allFieldVariables.get(shaderSemantic)!;
      return array.value;
    }
    return undefined;
  }

  /**
   * Returns the value object of a parameter (a math object, or the animated value bound to it), or undefined when
   * the material does not have the parameter.
   * @internal For the engine code that needs the value object itself
   * @param shaderSemantic - The parameter
   */
  _getParameterValue(shaderSemantic: ShaderSemanticsName): any {
    const info = this._allFieldsInfo.get(shaderSemantic);
    if (info != null) {
      if (info.soloDatum) {
        return this.__engine.materialRepository._soloDatumFields.get(this.__materialTypeName)!.get(shaderSemantic)
          ?.value;
      }
      return this._allFieldVariables.get(shaderSemantic)?.value;
    }

    return void 0;
  }

  /**
   * Checks if the shader program is ready for the given primitive.
   * @param primitive - The primitive to check shader readiness for
   * @returns True if the shader program is ready, false otherwise
   */
  public isShaderProgramReady(primitive: Primitive): boolean {
    const primitiveFingerPrint = primitive._getFingerPrint();
    const componentStateVersion = this._shaderProgramComponentStateVersionMap.get(primitiveFingerPrint);
    if (componentStateVersion !== Component.getStateVersion(this.__engine)) {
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
  getShaderProgramUid(primitive: Primitive): CGAPIResourceHandle {
    const primitiveFingerPrint = primitive._getFingerPrint();
    return this._shaderProgramUidMap.get(primitiveFingerPrint) ?? -1;
  }

  /**
   * Adds a primitive to the list of primitives that belong to this material.
   *
   * The primitive is held weakly: a material that stays reachable (for example a shared material) must not
   * keep the primitives assigned to it, and with them their CPU vertex data, alive after they are destroyed.
   * @internal Called from Primitive class only
   * @param primitive - The primitive to add
   */
  _addBelongPrimitive(primitive: Primitive) {
    this.__belongPrimitives.set(primitive.primitiveUid, new WeakRef(primitive));
  }

  /**
   * Gets all primitives that belong to this material and are still alive.
   *
   * Entries whose primitive has been collected are pruned while resolving the map.
   * @returns A Map of primitive UIDs to the live Primitive objects
   */
  getBelongPrimitives() {
    const belongPrimitives: Map<PrimitiveUID, Primitive> = new Map();
    for (const [primitiveUid, primitiveRef] of this.__belongPrimitives) {
      const primitive = primitiveRef.deref();
      if (primitive != null) {
        belongPrimitives.set(primitiveUid, primitive);
      } else {
        this.__belongPrimitives.delete(primitiveUid);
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
  _registerShaderProgram(primitive: Primitive, programUid: CGAPIResourceHandle) {
    const primitiveFingerPrint = primitive._getFingerPrint();
    this._shaderProgramUidMap.set(primitiveFingerPrint, programUid);
    this._shaderProgramComponentStateVersionMap.set(primitiveFingerPrint, Component.getStateVersion(this.__engine));
    this.__engine.materialRepository._incrementStateVersion();
  }

  /**
   * Gets shader property strings for vertex and pixel shaders.
   * @internal
   * @param propertySetter - Function to set shader properties
   * @returns Object containing vertex and pixel property strings
   */
  _getProperties(
    engine: Engine,
    propertySetterOfGlobalDataRepository: getShaderPropertyFuncOfGlobalDataRepository,
    propertySetterOfMaterial: getShaderPropertyFuncOfMaterial
  ) {
    let vertexPropertiesStr = '';
    let pixelPropertiesStr = '';
    this._allFieldsInfo.forEach(info => {
      if (info!.stage === ShaderType.VertexShader || info!.stage === ShaderType.VertexAndPixelShader) {
        vertexPropertiesStr += propertySetterOfMaterial(engine, this.__materialTypeName, info!);
      }
      if (info!.stage === ShaderType.PixelShader || info!.stage === ShaderType.VertexAndPixelShader) {
        pixelPropertiesStr += propertySetterOfMaterial(engine, this.__materialTypeName, info!);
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
  _isQueueDepthWritable(): boolean {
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
  get materialTID(): MaterialTID {
    return this.__materialTid;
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
    return this.__alphaMode;
  }

  /**
   * Sets the alpha mode of the material.
   * This will invalidate shaders and update the render state key.
   * @param mode - The alpha mode to set
   */
  set alphaMode(mode: AlphaModeEnum) {
    if (mode === this.__alphaMode) {
      return;
    }
    this.__alphaMode = mode;
    this._onRenderStateChanged();
    // The alpha mode chooses shader defines (RN_IS_ALPHA_MODE_*).
    this.makeShadersInvalidate();
  }

  /**
   * Whether the material is translucent (`KHR_materials_transmission`): it is drawn after the opaque materials and
   * reads the back buffer.
   */
  get isTranslucent(): boolean {
    return this.__isTranslucent;
  }

  set isTranslucent(value: boolean) {
    if (value !== this.__isTranslucent) {
      this.__isTranslucent = value;
      this._onRenderStateChanged();
    }
  }

  /**
   * Gets the unique material ID.
   * @returns The material UID
   */
  get materialUID(): MaterialUID {
    return this.__materialUid;
  }

  /**
   * Gets the material serial ID within the material type.
   * @returns The material SID
   */
  get materialSID(): MaterialSID {
    return this.__materialSid;
  }

  /**
   * Checks if this material supports skinning.
   * @returns True if skinning is supported, false otherwise
   */
  get isSkinning(): boolean {
    return this._materialContent.isSkinning;
  }

  /**
   * Checks if this material supports morphing.
   * @returns True if morphing is supported, false otherwise
   */
  get isMorphing(): boolean {
    return this._materialContent.isMorphing;
  }

  /**
   * Checks if this material supports lighting.
   * @returns True if lighting is supported, false otherwise
   */
  get isLighting(): boolean {
    return this._materialContent.isLighting;
  }

  /**
   * Gets the material type name.
   * This includes the full type name with variation identifier for internal use.
   * @returns The material type name
   */
  get materialTypeName(): string {
    return this.__materialTypeName;
  }

  /**
   * Gets the base material name without variation identifier.
   * This is the human-readable material type name (e.g., "PbrUber", "ClassicUber").
   * @returns The base material name
   */
  get baseMaterialName(): string {
    return this._materialContent.getBaseMaterialName();
  }

  /**
   * Gets the material variation identifier.
   * This represents the parameter variation part of the material type.
   * @returns The variation identifier string
   */
  get materialVariationIdentifier(): string {
    return this._materialContent.getMaterialVariationIdentifier();
  }

  /**
   * Gets the current state version of this material.
   * This is incremented whenever the material's state changes.
   * @returns The state version number
   */
  get stateVersion(): number {
    return this.__stateVersion;
  }

  /**
   * Invalidates all shader programs associated with this material.
   * This forces shader recompilation on the next render.
   */
  makeShadersInvalidate() {
    this._shaderProgramUidMap.clear();
    this._shaderProgramComponentStateVersionMap.clear();
    this.__stateVersion++;
    this.__incrementPipelineStateVersion();
    this.__engine.materialRepository._incrementStateVersion();
  }

  updateStateVersion() {
    this.__stateVersion++;
    // Called when the shader program cache misses, so a new GPUShaderModule
    // will be created. The render pipeline embeds the module and must be
    // rebuilt as well.
    this.__incrementPipelineStateVersion();
    this.__engine.materialRepository._incrementStateVersion();
  }

  /**
   * Gets the version that is bumped only when the render pipeline
   * configuration changes (shader program, blend state, cull mode, ...).
   * Uniform parameter updates do not affect this version.
   * @returns The pipeline state version number
   */
  get pipelineStateVersion(): number {
    return this.__pipelineStateVersion;
  }

  /**
   * Gets the version that is bumped only when texture or sampler bindings
   * change. Used to invalidate WebGPU bind groups and render bundles.
   * @returns The texture binding state version number
   */
  get textureStateVersion(): number {
    return this.__textureStateVersion;
  }

  /**
   * Gets the shader node JSON data for node-based materials.
   * This is used by RHODONITE_materials_node extension.
   * @returns The shader node JSON data, or undefined if not a node-based material
   */
  get shaderNodeJson(): unknown | undefined {
    return this.__shaderNodeJson;
  }

  /**
   * Sets the shader node JSON data for node-based materials.
   * This marks the material as a node-based custom shader material.
   * @param json - The shader node JSON data
   */
  set shaderNodeJson(json: unknown | undefined) {
    this.__shaderNodeJson = json;
  }

  /**
   * Gets the uniform values for node-based materials.
   * @returns The uniform values object, or undefined if not set
   */
  get shaderNodeUniforms(): { [name: string]: number | number[] } | undefined {
    return this.__shaderNodeUniforms;
  }

  /**
   * Sets the uniform values for node-based materials.
   * @param uniforms - The uniform values object
   */
  set shaderNodeUniforms(uniforms: { [name: string]: number | number[] } | undefined) {
    this.__shaderNodeUniforms = uniforms;
  }

  /**
   * Checks if this material is a node-based custom shader material.
   * @returns True if this is a node-based material (has shaderNodeJson set)
   */
  get isNodeBasedMaterial(): boolean {
    return this.__shaderNodeJson != null;
  }

  /**
   * Gets the shader node file name for export.
   * This is used to specify the .rmn file name in the RHODONITE_materials_node extension.
   * @returns The shader node file name, or undefined if not set
   */
  get shaderNodeFileName(): string | undefined {
    return this.__shaderNodeFileName;
  }

  /**
   * Sets the shader node file name for export.
   * @param fileName - The .rmn file name to use in the RHODONITE_materials_node extension
   */
  set shaderNodeFileName(fileName: string | undefined) {
    this.__shaderNodeFileName = fileName;
  }
}
