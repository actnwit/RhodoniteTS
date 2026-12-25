import { MeshComponent } from '../../foundation/components/Mesh/MeshComponent';
import type { getShaderPropertyFuncOfGlobalDataRepository, getShaderPropertyFuncOfMaterial } from '../../foundation/definitions/ShaderSemantics';
import { type ShaderTypeEnum } from '../../foundation/definitions/ShaderType';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { type MaterialRenderState } from '../../foundation/materials/core/MaterialRenderState';
import type { CGAPIStrategy } from '../../foundation/renderer/CGAPIStrategy';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { RenderPassPart } from '../../foundation/renderer/RenderPassPart';
import type { Engine } from '../../foundation/system/Engine';
import type { Count, Index, PrimitiveUID } from '../../types/CommonTypes';
/**
 * Basic WebGPU rendering strategy implementation that handles mesh rendering,
 * storage buffer management, and shader program setup for WebGPU-based rendering pipeline.
 *
 * This class provides a complete rendering solution using WebGPU API, including:
 * - Storage buffer management for efficient GPU data transfer
 * - Shader program compilation and setup
 * - Morph target and blend shape handling
 * - Camera and transform matrix updates
 * - Render pass execution with proper primitive sorting
 *
 * @example
 * ```typescript
 * const strategy = WebGpuStrategyBasic.getInstance();
 * strategy.prerender();
 * strategy.common_$render(primitiveUids, renderPass, tickCount);
 * ```
 */
/**
 * Whether a material's state is one the depth prepass draws: it writes depth, compares with `'less'` or
 * `'less-equal'`, uses no stencil (the prepass would write depth where the stencil test fails), and writes every color
 * channel. A render pass with an opaque draw that uses the stencil or does not write every channel runs no prepass at
 * all (`__hasOpaqueOrderDependentDraw`).
 *
 * The other opaque draws (other depth compares, no depth writes, discards) keep their own depth state in the color
 * pass and see the prepass depth of the draws after them too, so they may pass or fail differently than without the
 * prepass. As every opaque draw of the pass writes every channel, that changes no color: wherever the prepass depth of
 * a later draw decides, that draw is nearer and writes every channel over them later (the opaque queue does not blend).
 * @internal Exported for the tests
 */
export declare function _isDepthPrepassCompatible(renderState: MaterialRenderState): boolean;
/**
 * Whether a material is drawn in the depth prepass. Masked, alpha-to-coverage and wireframe materials discard
 * fragments (or apply a per-sample coverage), which the prepass cannot, and materials whose depth state is not the
 * prepass's keep their own. Only these materials compare with `'less-equal'` in the color pass after the prepass.
 * @internal Exported for the tests
 */
export declare function _isDrawnInDepthPrepass(material: Material): boolean;
export declare class WebGpuStrategyBasic implements CGAPIStrategy {
    private __engine;
    private __lastMaterialsUpdateCount;
    private __lastLightClusterDataVersion;
    private __lastLightComponentsUpdateCount;
    private __lastGpuInstanceDataVersion;
    private __lastTransformComponentsUpdateCount;
    private __lastSceneGraphComponentsUpdateCount;
    private __lastCameraComponentsUpdateCount;
    private __lastCameraControllerComponentsUpdateCount;
    private __lastBlendShapeComponentsUpdateCountForWeights;
    private __lastMorphMaxIndex;
    private __countOfBlendShapeComponents;
    private __storage;
    /** The materials (type and sampler assignment) whose sampler count over the device limit was reported. */
    private __reportedSamplerLimitMaterials;
    /**
     * Whether a material of the pass being recorded was skipped for its sampler count. Binding fewer distinct samplers
     * makes it drawable again, so such a pass stays armed even when it drew nothing.
     */
    private __isSamplerLimitSkipInPass;
    private constructor();
    /**
     * Gets the singleton instance of WebGpuStrategyBasic.
     * Creates a new instance if none exists.
     *
     * @returns The singleton instance of WebGpuStrategyBasic
     */
    static init(engine: Engine): WebGpuStrategyBasic;
    /**
     * Generates vertex shader method definitions for storage buffer access.
     * These methods provide standardized access to transform matrices, visibility flags,
     * and morphing functionality in vertex shaders.
     *
     * @returns WGSL shader code containing helper functions for storage buffer access
     */
    static getVertexShaderMethodDefinitions_storageBuffer(engine: Engine, shaderType: ShaderTypeEnum): string;
    /**
     * Loads and prepares a mesh component for rendering.
     * Sets up vertex buffer objects (VBO) and vertex array objects (VAO) if not already done.
     *
     * @param meshComponent - The mesh component to load
     * @returns True if the mesh was successfully loaded, false if the mesh is null
     */
    $load(meshComponent: MeshComponent): boolean;
    /**
     * Performs common loading operations required for the WebGPU strategy.
     * Initializes morph target arrays and updates blend shape storage buffers when needed.
     */
    common_$load(): void;
    /**
     * Sets up shader programs for all primitives in the given mesh component.
     * Iterates through all primitives and ensures their materials have proper shader programs.
     *
     * @param meshComponent - The mesh component containing primitives to setup
     */
    private __setupShaderProgramForMeshComponent;
    /**
     * Sets up a shader program for a specific material and primitive combination.
     * Handles shader compilation errors by falling back to backup materials when necessary.
     *
     * @param material - The material to setup the shader for
     * @param primitive - The primitive that will use this material
     */
    private _setupShaderProgram;
    /**
     * Returns whether the shader program of the material must be set up for the primitive: it has none, or the bound
     * samplers changed which textures share a sampler binding (the WGSL declares them), unless the material binds more
     * samplers than the device allows. No program is then set up, so the material is not drawn (`isSkipDrawing`).
     * @internal
     */
    _needsShaderProgramSetup(material: Material, primitive: Primitive): boolean;
    /**
     * Returns whether the material binds more distinct samplers than a shader stage can read, and logs an error, once
     * per material type and sampler assignment, when it does. Its bind group layout would be invalid, which invalidates
     * the command buffer that draws it.
     */
    private __isOverSamplerLimit;
    /**
     * Sets up shader programs for materials using the WebGPU rendering strategy.
     * This method orchestrates the shader compilation process by providing the necessary
     * method definitions and property setters.
     *
     * @param material - The material to create shader programs for
     * @param primitive - The primitive geometry that will use this material
     * @param vertexShaderMethodDefinitionsForVertexShader - WGSL code containing vertex shader helper methods
     * @param vertexShaderMethodDefinitionsForPixelShader - WGSL code containing pixel shader helper methods
     * @param propertySetter - Function to generate property accessor methods
     */
    setupShaderForMaterial(material: Material, primitive: Primitive, vertexShaderMethodDefinitionsForVertexShader: string, vertexShaderMethodDefinitionsForPixelShader: string, propertySetterOfGlobalDataRepository: getShaderPropertyFuncOfGlobalDataRepository, propertySetterOfMaterial: getShaderPropertyFuncOfMaterial, morphedPositionGetter: string): void;
    /**
     * Performs pre-rendering operations required before drawing.
     * Updates storage buffers when components have been modified and handles morph target updates.
     * This method should be called once per frame before any rendering operations.
     */
    prerender(): void;
    /**
     * Main rendering method that draws all primitives in the specified render pass.
     * Handles different primitive types (opaque, translucent, blend) with appropriate depth writing settings.
     *
     * @param primitiveUids - Array of primitive UIDs to render, sorted by rendering order
     * @param renderPass - The render pass configuration containing rendering settings
     * @param renderPassTickCount - Current tick count for animation and timing purposes
     * @param displayIdx - The index of the display to render to
     * @param part - The part of the render pass to render. When omitted, the whole pass is rendered
     * @returns True if any primitives were successfully rendered
     */
    common_$render(primitiveUids: PrimitiveUID[], renderPass: RenderPass, _renderPassTickCount: Count, displayIdx: Index, part?: RenderPassPart): boolean;
    /**
     * Renders primitives without using vertex/index buffers.
     * This is used for special rendering modes like full-screen effects or procedural geometry.
     *
     * @param renderPass - The render pass containing the material and rendering configuration
     * @param displayIdx - The index of the display to render to (the eye in stereo VR)
     * @returns False when the material cannot be drawn (see `isSkipDrawing`) and no draw was recorded
     */
    private __renderWithoutBuffers;
    /**
     * Whether the depth prepass can run for the render pass: it must be enabled, draw the scene itself (render passes
     * with a material override such as shadow maps and post effects are excluded), write depth, and draw no opaque
     * primitive that uses the stencil or does not write every color channel.
     */
    private __isDepthPrepassAvailable;
    /**
     * Whether an opaque primitive of the render pass uses the stencil or does not write every color channel. The
     * prepass writes the depth of every other opaque draw first, which would change what such a draw leaves:
     * - Its stencil ops depend on the depth of the draws before it (a depth-fail op, or a pass op that runs only where
     *   the depth test passes).
     * - The channels it does not write keep the color of a farther draw before it only where that draw passed, which
     *   the prepass depth of a draw after it, between the two, would prevent.
     *
     * The translucent and blended draws come after every opaque one anyway.
     */
    private __hasOpaqueOrderDependentDraw;
    /**
     * Renders a single primitive with the specified material and render settings.
     * Handles shader setup, uniform buffer updates, and the actual draw call.
     *
     * @param primitiveUid - Unique identifier of the primitive to render
     * @param renderPass - Render pass containing rendering configuration
     * @param zWrite - Whether to enable depth buffer writing
     * @param displayIdx - The index of the display to render to
     * @returns True if the primitive was successfully rendered
     */
    renderInner(primitiveUid: PrimitiveUID, renderPass: RenderPass, zWrite: boolean, displayIdx: Index, options?: {
        depthOnly?: boolean;
        allowEqualDepth?: boolean;
    }): boolean;
    /**
     * Determines the appropriate camera component SID for the current rendering context.
     * Handles both VR and non-VR rendering scenarios, including multi-view stereo rendering.
     *
     * @param renderPass - The current render pass
     * @param displayIdx - Display index for stereo rendering (0 for left eye, 1 for right eye)
     * @param isVRMainPass - Whether this is a VR main rendering pass
     * @returns The component SID of the appropriate camera, or -1 if no camera is available
     */
    private __getAppropriateCameraComponentSID;
    /**
     * Destroys all GPU resources held by this strategy.
     * Should be called when the engine is being destroyed.
     */
    destroy(): void;
}
