import type { LightComponent } from '../../foundation/components/Light/LightComponent';
import type { Mesh } from '../../foundation/geometry/Mesh';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { Index, PrimitiveUID, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { DeferredMultiDraw } from '../draw/MultiDraw';
import type { WebGLStrategyDataUploader } from './WebGLStrategyDataUploader';
/**
 * What `WebGLStrategyMeshDrawer` needs from the strategy that owns it.
 */
export interface WebGLMeshDrawerResources {
    /** Registers the shader program of a material and primitive (the strategy's setupShaderForMaterial). */
    setupShaderProgram(material: Material, primitive: Primitive): void;
    /** Binds the VAO (or the attribute pointers) of a primitive. */
    attachVertexDataInner(mesh: Mesh, primitive: Primitive, primitiveIndex: Index, glw: WebGLContextWrapper, instanceIDBufferUid: WebGLResourceHandle): void;
    /** Unbinds the VAO and the buffers after a draw (the strategy's dettachVertexData). */
    dettachVertexData(glw: WebGLContextWrapper): void;
    /** The light components collected by the strategy's prerender(). */
    getLightComponents(): LightComponent[] | undefined;
}
/**
 * Draws single primitives for the WebGL strategy: the normal draw path (shader program and material caching,
 * per-display VR state, instanced draw calls) and the buffer-less draw path.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls renderInner from the batch renderer and renderWithoutBuffers
 * from common_$render.
 */
export declare class WebGLStrategyMeshDrawer {
    private __engine;
    private __uploader;
    private __resources;
    private __lastShader;
    private __lastMaterial?;
    private __lastMaterialStateVersion;
    private __shaderProgram?;
    /**
     * The environment whose IBL cube maps are bound to the texture units of the current program, with the binding
     * version of the environment table at that time (see __bindEnvironmentTextures).
     */
    private __boundEnvironmentKey;
    constructor(engine: Engine, uploader: WebGLStrategyDataUploader, resources: WebGLMeshDrawerResources);
    /** Drops the cached shader program so that the next draw binds it and the data texture again. */
    invalidateShaderCache(): void;
    /**
     * Binds the IBL cube maps of the render pass's environment to the program's environment texture units, unless
     * they are already bound. Texture units are context state, so they are bound again after a program change (the
     * units may hold the textures of another program), and when the environment or its cube maps changed.
     */
    private __bindEnvironmentTextures;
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
     *
     * @returns False when the material cannot be drawn (see `isSkipDrawing`), true when it was drawn
     */
    renderWithoutBuffers(gl: WebGL2RenderingContext, renderPass: RenderPass, isVRMainPass: boolean): boolean;
    /** Whether the per-vertex materialSID / instanceBase attribute path is active. */
    private __useMaterialSidAttribute;
    /**
     * Binds the VAO variant matching the effective material and sets the generic
     * materialSID when the per-vertex materialSID buffer must not be used
     * (non-grouped primitives and render-pass material overrides).
     */
    private __bindMultiDrawVertexDataForMaterial;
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
    renderInner(primitiveUid: PrimitiveUID, glw: WebGLContextWrapper, renderPass: RenderPass, isVRMainPass: boolean, displayCount: number, deferredDraw?: DeferredMultiDraw, primitiveArg?: Primitive): boolean;
}
