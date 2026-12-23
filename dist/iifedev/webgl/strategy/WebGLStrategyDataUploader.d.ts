import { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { PrimitiveUID } from '../../types/CommonTypes';
/**
 * Uploads the per-frame data of the WebGL strategy to the GPU: the data texture, the uniform buffer (when UBOs
 * are enabled), the instance SID / remap tables, the light cluster view and the current component SIDs.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls it from $load, prerender, the draw loop and destroy.
 */
export declare class WebGLStrategyDataUploader {
    private __engine;
    private __dataTexture;
    private __dataUBOUid;
    private __currentComponentSIDs?;
    private __lastComponentSIDsProgram?;
    private __lastUploadedComponentSIDs?;
    /**
     * 1 when every mesh drawn in the current pass shows all of its instances, which lets the
     * vertex shader skip the remap texture fetch and read the SID texel directly.
     */
    private __instanceRemapIdentity;
    constructor(engine: Engine, onDataTextureRecreated: () => void);
    /** Drops the data texture and the uniform buffer of the uploader. */
    destroy(): void;
    /** Deletes the data texture; a new one is created on the next frame. */
    deleteDataTexture(): void;
    /** Recreates the data texture after a mesh setup added morph target data. */
    recreateIfMorphDataGrew(): void;
    /** Recreates the data texture when the instance SID / remap rows no longer fit. */
    recreateIfInstanceSidCapacityExceeded(): void;
    /** Whether the data texture has to be recreated (none has been created yet). */
    isDataTextureInvalid(): boolean;
    /** Uploads the GPU instance data (and the dirty light cluster ranges) into the data texture. */
    updateDataTexture(): void;
    /** Re-binds the current component SIDs of the engine after GlobalDataRepository re-initialized them. */
    resetCurrentComponentSIDs(): void;
    /**
     * Packs the visible instances of every mesh drawn in this pass into the engine-wide
     * remap table and uploads the instance SID / remap textures once before drawing.
     * This must happen before any draw so that a multi-draw batch spanning several meshes
     * sees the remap entries of all its meshes.
     */
    uploadInstanceTables(primitiveUids: PrimitiveUID[], renderPass: RenderPass, primitives: Primitive[] | null): void;
    /**
     * Sets the current component SIDs for each display index in VR/non-VR rendering.
     * This method configures camera component SIDs based on the rendering mode
     * and display configuration, and the environment SID of the render pass.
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
    setCurrentComponentSIDsForEachDisplayIdx(renderPass: RenderPass, displayIdx: 0 | 1, isVRMainPass: boolean): void;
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
    setCurrentComponentSIDsForEachPrimitive(_gl: WebGLRenderingContext, material: Material, _shaderProgram: WebGLProgram): void;
    /**
     * Uploads the light cluster view of the camera of the draw (`u_lightClusterView`) when the program uses it and
     * the camera or the light cluster data changed since the last upload to the program.
     *
     * The 7 vec4 are [header (6 vec4)][(view vec4 index, 0, 0, 0)], or a view index of -1 when the camera has no
     * clusters. Uniform values persist in the program object, so consecutive draws of the same camera skip the
     * upload; the check keeps the per-draw cost to a comparison in the common case.
     */
    uploadLightClusterView(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram): void;
    /**
     * Uploads the currentComponentSIDs uniform unless the same values were already uploaded to the
     * same program by the previous upload. Uniform values persist in the program object, so
     * consecutive draws of the same material (e.g. a shadow pass) do not need to upload again.
     */
    uploadCurrentComponentSIDs(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram): void;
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
    bindDataTexture(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram): void;
    /**
     * Binds the engine-wide instance SID / remap textures used by multi-draw rendering.
     * The textures are declared in the common vertex shader include and are only used
     * when RN_USE_INSTANCE_SID_TEXTURE is defined.
     */
    bindInstanceSidTextures(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram): void;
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
    createAndUpdateUBO(): void;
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
    private __isUboUse;
    /**
     * Keeps the data-texture base indices of the instance tables in sync with the
     * current texture layout. The indices change when the data texture is recreated
     * (e.g. the instance slot capacity grew) while the same program stays bound.
     */
    setInstanceSidDataTextureIndices(gl: WebGL2RenderingContext, shaderProgram: WebGLProgram): void;
    /**
     * Keeps the remap-identity uniform in sync with the current render pass. The culling
     * state can change between passes while the same shader program stays bound, so this
     * is checked before every draw (a cheap property comparison when unchanged).
     */
    setInstanceRemapIdentity(gl: WebGL2RenderingContext, shaderProgram: WebGLProgram): void;
}
