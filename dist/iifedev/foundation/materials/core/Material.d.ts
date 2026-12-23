import type { CGAPIResourceHandle, Index, MaterialSID, MaterialTID, MaterialUID } from '../../../types/CommonTypes';
import { RnObject } from '../../core/RnObject';
import type { ShaderSemanticsInfo } from '../../definitions';
import { type AlphaModeEnum } from '../../definitions/AlphaMode';
import type { getShaderPropertyFuncOfGlobalDataRepository, getShaderPropertyFuncOfMaterial, ShaderSemanticsName } from '../../definitions/ShaderSemantics';
import type { Primitive } from '../../geometry/Primitive';
import type { IAnimatedValue } from '../../math/IAnimatedValue';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import type { Sampler } from '../../textures/Sampler';
import type { MaterialTypeSchema } from '../schema/defineMaterialType';
import type { AbstractMaterialContent } from './AbstractMaterialContent';
import { MaterialRenderState } from './MaterialRenderState';
import { type SamplerAssignment } from './MaterialSamplerAssignment';
import type { MaterialTypeName, ShaderVariable } from './MaterialTypes';
/**
 * Returns the name of the hidden flag parameter that records whether the texture bound to a texture parameter that
 * expects sRGB data is stored in an sRGB format, so that the shader decodes it only when it is not.
 * @internal
 */
export declare function _srgbFormatFlagName(textureParamName: string): string;
/**
 * Shortens a texture name for a log message. The glTF importer names a texture after its image URI, which for an
 * embedded image is a data URI holding the whole encoded image: only its media type is kept.
 * @internal Exported for tests
 */
export declare function _textureNameForLog(name: string): string;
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
    _getHandle(name: string): {
        readonly name: string;
        readonly kind: string;
        readonly index: number;
    } | undefined;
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
export declare class Material extends RnObject {
    private __engine;
    __materialTypeName: MaterialTypeName;
    _materialContent: AbstractMaterialContent;
    _allFieldVariables: Map<ShaderSemanticsName, ShaderVariable>;
    _autoFieldVariablesOnly: Map<ShaderSemanticsName, ShaderVariable>;
    _autoTextureFieldVariablesOnly: Map<ShaderSemanticsName, ShaderVariable>;
    _autoUniformFieldVariablesOnly: Map<ShaderSemanticsName, ShaderVariable>;
    _allFieldsInfo: Map<ShaderSemanticsName, ShaderSemanticsInfo>;
    private __belongPrimitives;
    private _shaderProgramUidMap;
    private _shaderProgramComponentStateVersionMap;
    __materialUid: MaterialUID;
    private __materialTid;
    __materialSid: MaterialSID;
    private __alphaMode;
    private __isTranslucent;
    private __renderState;
    private __renderStateKey;
    private __stencilKeyId;
    private __isDrawOrderIndependent;
    private __colorWriteMaskBits;
    private __stateVersion;
    private __pipelineStateVersion;
    private __textureStateVersion;
    private __shaderDefines;
    /**
     * The material type that created this material, when it was created from a material type schema
     * (see `defineMaterialType`). Undefined for the other materials.
     * @internal
     */
    _materialType: MaterialTypeRuntime | undefined;
    /**
     * Whether the material reads more textures in a shader stage than the device allows (see `defineMaterialType`).
     * Such a material is not drawn (see `isSkipDrawing`).
     * @internal
     */
    _isOverTextureLimit: boolean;
    private __params;
    private __shaderNodeJson?;
    private __shaderNodeUniforms?;
    private __shaderNodeFileName?;
    /**
     * Creates a new Material instance.
     * @param materialTid - The material type ID
     * @param materialUid - The unique material ID
     * @param materialSid - The material serial ID within the material type
     * @param materialTypeName - The name of the material type
     * @param materialNode - The abstract material content associated with this material
     */
    constructor(engine: Engine, materialTid: Index, materialUid: MaterialUID, materialSid: MaterialSID, materialTypeName: string, materialNode: AbstractMaterialContent);
    /**
     * Adds a shader define directive that will be included in shader compilation.
     * This will invalidate existing shaders and require recompilation.
     * @param define - The define directive to add (e.g., "USE_NORMAL_MAPPING")
     */
    addShaderDefine(define: string): void;
    /**
     * Removes a shader define directive from the material.
     * This will invalidate existing shaders and require recompilation.
     * @param define - The define directive to remove
     */
    removeShaderDefine(define: string): void;
    /**
     * Gets all shader define directives currently set on this material.
     * @returns A Set containing all shader defines
     */
    getShaderDefines(): Set<string>;
    /**
     * Checks if a specific shader define directive is set on this material.
     * @param define - The define directive to check for
     * @returns True if the define is set, false otherwise
     */
    isShaderDefine(define: string): boolean;
    /**
     * The fixed-function state the material draws with: culling, color write mask, blending, depth writes of blended
     * materials and alpha to coverage. See {@link MaterialRenderState}.
     */
    get renderState(): MaterialRenderState;
    /**
     * Updates the render state key after a change of the render state, the alpha mode or the translucency.
     * @internal Called by {@link MaterialRenderState}
     */
    _onRenderStateChanged(): void;
    /**
     * A number that identifies the render state of the material (its {@link renderState}, alpha mode and translucency)
     * except the stencil, which {@link _stencilKeyId} identifies: materials with the same keys and the same shader
     * program can share a render pipeline.
     * @internal For the renderers
     */
    get _renderStateKey(): number;
    /**
     * The id of the material's stencil state (`renderState.stencil`; 0 for the default state, which uses no stencil).
     * Equal ids are equal states.
     * @internal For the renderers
     */
    get _stencilKeyId(): number;
    private __incrementPipelineStateVersion;
    private __textureBindingSignature;
    private __textureBindingSignatureVersion;
    private __samplerAssignment;
    private __samplerAssignmentVersion;
    /**
     * The key of the sampler assignment ({@link Material._getSamplerAssignment}) that the WebGPU shader programs of this
     * material were built with. When the bound samplers change it, the programs are rebuilt.
     * @internal
     */
    _shaderSamplerAssignmentKey: string | undefined;
    /**
     * Returns the sampler bindings of the textures of this material (WebGPU bind group 2): textures whose bound
     * samplers sample identically share one, so that the material can read more textures in a shader stage than the
     * device allows samplers. The WGSL declarations and the bind groups both follow it.
     * @internal
     */
    _getSamplerAssignment(): SamplerAssignment;
    private __multiDrawStateKey;
    private __multiDrawStateKeyVersion;
    /**
     * Signature of the texture/sampler bindings and the true uniforms that are set per
     * material in WebGL2 mode. Materials with the same signature can share one
     * multi-draw batch (their per-draw state differs only in the data texture row).
     * @internal
     */
    _getTextureBindingSignature(): string;
    /**
     * Key of the material state that must be identical for a multi-draw batch:
     * material type, shader semantics variant, shader defines, render state key,
     * texture bindings and true-uniform values.
     * @internal
     */
    _getMultiDrawStateKey(): string;
    /**
     * Checks if a value is an animated value (implements IAnimatedValue).
     * @param value - The value to check
     * @returns True if the value is an animated value, false otherwise
     */
    _isAnimatedValue(value: any): value is IAnimatedValue;
    /**
     * Writes a parameter value by name, without type checks; nothing happens when the material does not have the
     * parameter.
     * @internal Called from `setParamByName` (for the materials without a schema)
     * @param shaderSemanticName - The parameter
     * @param value - The value (can be static or animated)
     */
    _setParameterValue(shaderSemanticName: ShaderSemanticsName, value: any): void;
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
    _bindAnimatedValue(shaderSemanticName: ShaderSemanticsName, value: IAnimatedValue): boolean;
    private __bindAnimatedValueTo;
    /**
     * Binds a texture and a sampler to a texture parameter. It does not change the alpha mode.
     * @internal Called from the typed parameter API (`setParam`, `setParamByName`)
     * @param shaderSemantic - The texture parameter
     * @param texture - The texture to bind
     * @param sampler - The sampler to bind; undefined binds none (WebGL2 then samples with the texture's own settings)
     * @returns Whether the binding changed (false when the parameter does not exist or the binding is the same)
     */
    _setTextureBinding(shaderSemantic: ShaderSemanticsName, texture: AbstractTexture, sampler: Sampler | undefined): boolean;
    /**
     * Sets the flag that tells the shader whether the texture bound to a parameter that expects sRGB data is stored in
     * an sRGB format (decoded by the sampler) or must be decoded by the shader. The flag is set again each time the
     * texture is uploaded (its first upload when it was bound before, or a later upload in another format).
     */
    private __updateSrgbFormatFlag;
    /**
     * Records that the value of a non-texture parameter was written in place (into the memory of its value object).
     * Values are not part of the render state, so the pipelines are kept.
     * @internal Called from the typed parameter API (`setParam`)
     */
    _notifyParameterValueChanged(): void;
    /**
     * Returns the shared variable of a solo datum parameter (one value for every material of the type).
     * @internal
     */
    _getSoloDatumVariable(shaderSemantic: ShaderSemanticsName): ShaderVariable | undefined;
    /**
     * Returns the engine the material belongs to.
     * @internal
     */
    _getEngine(): Engine;
    /**
     * The typed parameters of a material created from a material type schema (see `defineMaterialType`), or
     * undefined for the other materials. The material type's `create` returns the material with this property typed.
     */
    get params(): unknown;
    /**
     * Returns the binding of a texture parameter: `[slot, texture, sampler]`, or undefined when the material does not
     * have the parameter.
     * @internal For the renderers, which need the slot
     * @param shaderSemantic - The texture parameter
     */
    _getTextureBinding(shaderSemantic: ShaderSemanticsName): any;
    /**
     * Returns the value object of a parameter (a math object, or the animated value bound to it), or undefined when
     * the material does not have the parameter.
     * @internal For the engine code that needs the value object itself
     * @param shaderSemantic - The parameter
     */
    _getParameterValue(shaderSemantic: ShaderSemanticsName): any;
    /**
     * Checks if the shader program is ready for the given primitive.
     * @param primitive - The primitive to check shader readiness for
     * @returns True if the shader program is ready, false otherwise
     */
    isShaderProgramReady(primitive: Primitive): boolean;
    /**
     * Gets the shader program UID for the given primitive.
     * @param primitive - The primitive to get the shader program UID for
     * @returns The shader program UID or -1 if not found
     */
    getShaderProgramUid(primitive: Primitive): CGAPIResourceHandle;
    /**
     * Adds a primitive to the list of primitives that belong to this material.
     *
     * The primitive is held weakly: a material that stays reachable (for example a shared material) must not
     * keep the primitives assigned to it, and with them their CPU vertex data, alive after they are destroyed.
     * @internal Called from Primitive class only
     * @param primitive - The primitive to add
     */
    _addBelongPrimitive(primitive: Primitive): void;
    /**
     * Gets all primitives that belong to this material and are still alive.
     *
     * Entries whose primitive has been collected are pruned while resolving the map.
     * @returns A Map of primitive UIDs to the live Primitive objects
     */
    getBelongPrimitives(): Map<number, Primitive>;
    /**
     * Registers the shader program created for this material and the given primitive.
     * @internal Called from WebGLStrategyWebGL2 and WebGpuStrategyBasic, after the backend's shader program builder
     * (`webgl/WebGLShaderProgramBuilder`, `webgpu/WebGpuShaderProgramBuilder`) created or found the program
     * @param primitive - The primitive the program was created for
     * @param programUid - The shader program
     */
    _registerShaderProgram(primitive: Primitive, programUid: CGAPIResourceHandle): void;
    /**
     * Gets shader property strings for vertex and pixel shaders.
     * @internal
     * @param propertySetter - Function to set shader properties
     * @returns Object containing vertex and pixel property strings
     */
    _getProperties(engine: Engine, propertySetterOfGlobalDataRepository: getShaderPropertyFuncOfGlobalDataRepository, propertySetterOfMaterial: getShaderPropertyFuncOfMaterial): {
        vertexPropertiesStr: string;
        pixelPropertiesStr: string;
    };
    /**
     * Checks if the material is in blend mode.
     * @returns True if alpha mode is Blend, false otherwise
     */
    isBlend(): boolean;
    /**
     * Whether the render queue of this material may write depth: a blended material writes depth only with
     * `renderState.depthWriteWhenBlend`. The render queues apply it by their order; buffer-less draws, which have no
     * queue, ask this.
     * @internal
     */
    _isQueueDepthWritable(): boolean;
    /**
     * Checks if the material is translucent but not in blend mode.
     * @returns True if alpha mode is Opaque or Mask and the material is translucent
     */
    isTranslucentOpaque(): boolean;
    /**
     * Checks if the material is either in blend mode or translucent.
     * @returns True if in blend mode or translucent, false otherwise
     */
    isBlendOrTranslucent(): boolean;
    /**
     * Checks if the material is in opaque mode.
     * @returns True if alpha mode is Opaque, false otherwise
     */
    isOpaque(): boolean;
    /**
     * Checks if the material is in mask mode.
     * @returns True if alpha mode is Mask, false otherwise
     */
    isMask(): boolean;
    /**
     * Gets the material type ID.
     * @returns The material type ID
     */
    get materialTID(): MaterialTID;
    /**
     * Gets an array of all field information for this material.
     * @returns Array of shader semantics information
     */
    get fieldsInfoArray(): ShaderSemanticsInfo[];
    /**
     * Gets the current alpha mode of the material.
     * @returns The alpha mode
     */
    get alphaMode(): AlphaModeEnum;
    /**
     * Sets the alpha mode of the material.
     * This will invalidate shaders and update the render state key.
     * @param mode - The alpha mode to set
     */
    set alphaMode(mode: AlphaModeEnum);
    /**
     * Whether the material is translucent (`KHR_materials_transmission`): it is drawn after the opaque materials and
     * reads the back buffer.
     */
    get isTranslucent(): boolean;
    set isTranslucent(value: boolean);
    /**
     * Gets the unique material ID.
     * @returns The material UID
     */
    get materialUID(): MaterialUID;
    /**
     * Gets the material serial ID within the material type.
     * @returns The material SID
     */
    get materialSID(): MaterialSID;
    /**
     * Checks if this material supports skinning.
     * @returns True if skinning is supported, false otherwise
     */
    get isSkinning(): boolean;
    /**
     * Checks if this material supports morphing.
     * @returns True if morphing is supported, false otherwise
     */
    get isMorphing(): boolean;
    /**
     * Checks if this material supports lighting.
     * @returns True if lighting is supported, false otherwise
     */
    get isLighting(): boolean;
    /**
     * Gets the material type name.
     * This includes the full type name with variation identifier for internal use.
     * @returns The material type name
     */
    get materialTypeName(): string;
    /**
     * Gets the base material name without variation identifier.
     * This is the human-readable material type name (e.g., "PbrUber", "ClassicUber").
     * @returns The base material name
     */
    get baseMaterialName(): string;
    /**
     * Gets the material variation identifier.
     * This represents the parameter variation part of the material type.
     * @returns The variation identifier string
     */
    get materialVariationIdentifier(): string;
    /**
     * Gets the current state version of this material.
     * This is incremented whenever the material's state changes.
     * @returns The state version number
     */
    get stateVersion(): number;
    /**
     * Invalidates all shader programs associated with this material.
     * This forces shader recompilation on the next render.
     */
    makeShadersInvalidate(): void;
    updateStateVersion(): void;
    /**
     * Gets the version that is bumped only when the render pipeline
     * configuration changes (shader program, blend state, cull mode, ...).
     * Uniform parameter updates do not affect this version.
     * @returns The pipeline state version number
     */
    get pipelineStateVersion(): number;
    /**
     * Gets the version that is bumped only when texture or sampler bindings
     * change. Used to invalidate WebGPU bind groups and render bundles.
     * @returns The texture binding state version number
     */
    get textureStateVersion(): number;
    /**
     * Gets the shader node JSON data for node-based materials.
     * This is used by RHODONITE_materials_node extension.
     * @returns The shader node JSON data, or undefined if not a node-based material
     */
    get shaderNodeJson(): unknown | undefined;
    /**
     * Sets the shader node JSON data for node-based materials.
     * This marks the material as a node-based custom shader material.
     * @param json - The shader node JSON data
     */
    set shaderNodeJson(json: unknown | undefined);
    /**
     * Gets the uniform values for node-based materials.
     * @returns The uniform values object, or undefined if not set
     */
    get shaderNodeUniforms(): {
        [name: string]: number | number[];
    } | undefined;
    /**
     * Sets the uniform values for node-based materials.
     * @param uniforms - The uniform values object
     */
    set shaderNodeUniforms(uniforms: {
        [name: string]: number | number[];
    } | undefined);
    /**
     * Checks if this material is a node-based custom shader material.
     * @returns True if this is a node-based material (has shaderNodeJson set)
     */
    get isNodeBasedMaterial(): boolean;
    /**
     * Gets the shader node file name for export.
     * This is used to specify the .rmn file name in the RHODONITE_materials_node extension.
     * @returns The shader node file name, or undefined if not set
     */
    get shaderNodeFileName(): string | undefined;
    /**
     * Sets the shader node file name for export.
     * @param fileName - The .rmn file name to use in the RHODONITE_materials_node extension
     */
    set shaderNodeFileName(fileName: string | undefined);
}
