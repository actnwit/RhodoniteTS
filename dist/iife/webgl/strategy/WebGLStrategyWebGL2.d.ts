import { MeshComponent } from '../../foundation/components/Mesh/MeshComponent';
import type { Mesh } from '../../foundation/geometry/Mesh';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { CGAPIStrategy } from '../../foundation/renderer/CGAPIStrategy';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle, Count, Index, PrimitiveUID, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { ShaderSources, WebGLStrategy } from './WebGLStrategy';
/**
 * WebGL rendering strategy implementation that uses data textures for storing shader data.
 * This strategy stores uniform data in textures rather than traditional uniform variables,
 * enabling support for larger amounts of instance data and more efficient batch rendering.
 *
 * @remarks
 * This class implements both CGAPIStrategy and WebGLStrategy interfaces, providing
 * a complete rendering pipeline for WebGL with data texture optimization.
 * The strategy is particularly useful for rendering many instances with unique properties.
 */
export declare class WebGLStrategyWebGL2 implements CGAPIStrategy, WebGLStrategy {
    private __engine;
    private __uploader;
    private __batchRenderer;
    private __drawer;
    private __morphUniformBuffers;
    private __lastRenderPassTickCount;
    private __lightComponents?;
    _totalSizeOfGPUShaderDataStorageExceptMorphData: number;
    private __lastMaterialsUpdateCount;
    private __lastLightClusterDataVersion;
    private __lastLightComponentsUpdateCount;
    private __lastGpuInstanceDataVersion;
    private __lastTransformComponentsUpdateCount;
    private __lastSceneGraphComponentsUpdateCount;
    private __lastCameraComponentsUpdateCount;
    private __lastCameraControllerComponentsUpdateCount;
    /**
     * Private constructor to enforce singleton pattern.
     * Creates the data uploader, which initializes the current component SIDs from the engine's
     * GlobalDataRepository to avoid null reference errors during rendering.
     */
    private constructor();
    /**
     * Sets up a shader program for the specified material and primitive.
     * This method creates and configures the complete shader program including
     * uniform locations and data texture-specific shader definitions.
     *
     * @param material - The material that requires shader setup
     * @param primitive - The primitive geometry that will use this shader
     * @returns The resource handle of the created or retrieved shader program
     *
     * @remarks
     * This method handles:
     * - Creating the WebGL shader program with data texture method definitions
     * - Setting up basic uniform locations for the material
     * - Configuring material node uniform locations
     * - Setting up additional uniform locations for point sprites
     * - Configuring data texture-specific uniform locations
     */
    setupShaderForMaterial(material: Material, primitive: Primitive): CGAPIResourceHandle;
    /**
     * Re-establishes a shader program for a material using updated shader sources.
     * This method is typically called by debugging tools like Spector.js when
     * shader sources are modified at runtime for inspection or debugging.
     *
     * @param material - The material whose shader needs to be re-setup
     * @param primitive - The primitive geometry associated with the shader
     * @param updatedShaderSources - The modified shader source code
     * @param onError - Callback function to handle compilation or linking errors
     * @returns The resource handle of the updated shader program, or InvalidCGAPIResourceUid on failure
     *
     * @remarks
     * This method performs the same setup as setupShaderForMaterial but uses
     * externally provided shader sources instead of generating them. It's primarily
     * used for debugging workflows where shaders are modified at runtime.
     */
    _reSetupShaderForMaterialBySpector(material: Material, primitive: Primitive, updatedShaderSources: ShaderSources, onError: (message: string) => void): CGAPIResourceHandle;
    /**
     * Loads and prepares a mesh component for rendering with the data texture strategy.
     * This method validates the mesh, updates current component SIDs, and ensures
     * the mesh's VBO and VAO are properly set up.
     *
     * @param meshComponent - The mesh component to load and prepare for rendering
     * @returns true if the mesh was successfully loaded, false if there was an error
     *
     * @remarks
     * This method performs several important tasks:
     * - Validates that the mesh component has a valid mesh
     * - Updates the current component SIDs for data texture access
     * - Triggers VBO/VAO setup if the mesh hasn't been set up yet
     * - Recreates the data texture only when the setup added morph target data
     */
    $load(meshComponent: MeshComponent): boolean;
    common_$load(): void;
    /**
     * Deletes the current data texture and frees associated GPU resources.
     * This method should be called when the data texture needs to be recreated
     * or when cleaning up resources.
     *
     * @remarks
     * After calling this method, the data texture UID is reset to an invalid state,
     * and a new data texture will be created on the next rendering cycle.
     */
    deleteDataTexture(): void;
    /**
     * Prepares the rendering pipeline before actual rendering begins.
     * This method updates GPU storage (data texture and UBO) based on component
     * update states and manages light components for the current frame.
     *
     * @remarks
     * This method performs conditional updates based on what has changed:
     * - Full update: When animation, transforms, scene graph, or materials change
     * - Camera-only update: When only camera or camera controller data changes
     * - Also retrieves current light components for the rendering pass
     *
     * The method tracks update counts to avoid unnecessary GPU uploads and
     * provides optimal performance by updating only what has changed.
     */
    prerender(): void;
    /**
     * Attaches GPU data for a primitive (placeholder implementation).
     * This method is part of the CGAPIStrategy interface but is not used
     * in the data texture strategy since data is handled through textures.
     *
     * @param primitive - The primitive to attach GPU data for
     */
    attachGPUData(_primitive: Primitive): void;
    /**
     * Internal GPU data attachment (placeholder implementation).
     * This method is part of the interface but not actively used in data texture strategy.
     *
     * @param gl - The WebGL rendering context
     * @param shaderProgram - The shader program to attach data to
     */
    attachGPUDataInner(_gl: WebGLRenderingContext, _shaderProgram: WebGLProgram): void;
    /**
     * Attaches vertex data for a primitive (placeholder implementation).
     * This method is part of the interface but delegates to attachVertexDataInner.
     *
     * @param i - Index parameter (unused in this implementation)
     * @param primitive - The primitive to attach vertex data for
     * @param glw - The WebGL context wrapper
     * @param instanceIDBufferUid - The instance ID buffer resource handle
     */
    attachVertexData(_i: number, _primitive: Primitive, _glw: WebGLContextWrapper, _instanceIDBufferUid: WebGLResourceHandle): void;
    /**
     * Internal implementation for attaching vertex data to the rendering pipeline.
     * This method binds the appropriate Vertex Array Object (VAO) or sets up
     * vertex attribute pointers and element buffer bindings.
     *
     * @param mesh - The mesh containing the vertex data
     * @param primitive - The specific primitive within the mesh
     * @param primitiveIndex - Index of the primitive within the mesh
     * @param glw - The WebGL context wrapper for WebGL operations
     * @param instanceIDBufferUid - Resource handle for instance ID buffer
     *
     * @remarks
     * This method handles two scenarios:
     * - If a VAO exists, it simply binds the VAO (most efficient)
     * - If no VAO exists, it manually sets up vertex attributes and index buffer
     */
    attachVertexDataInner(mesh: Mesh, primitive: Primitive, primitiveIndex: Index, glw: WebGLContextWrapper, _instanceIDBufferUid: WebGLResourceHandle): void;
    /**
     * Detaches vertex data after rendering to keep VAO state isolated from external renderers.
     *
     * @param glw - The WebGL context wrapper for WebGL operations
     */
    dettachVertexData(glw: WebGLContextWrapper): void;
    /**
     * Gets the singleton instance of WebGLStrategyWebGL2.
     * Creates the instance if it doesn't exist and initializes the WebXR system reference.
     *
     * @returns The singleton instance of WebGLStrategyWebGL2
     *
     * @remarks
     * This method ensures only one instance of the strategy exists throughout the application
     * and properly initializes the WebXR system for VR/AR rendering capabilities.
     */
    static init(engine: Engine): WebGLStrategyWebGL2;
    /**
     * Main rendering method that processes all primitives in a render pass.
     * This method handles different primitive types (opaque, translucent, blend)
     * and manages VR/non-VR rendering modes.
     *
     * @param primitiveUids - Array of primitive UIDs to render
     * @param renderPass - The render pass configuration
     * @param renderPassTickCount - Current tick count for the render pass
     * @param displayIdx - The index of the display to render to
     * @returns true if any primitives were successfully rendered, false otherwise
     *
     * @remarks
     * This method processes primitives in the following order:
     * 1. Opaque primitives (back-to-front for depth optimization)
     * 2. Translucent primitives (front-to-back for proper blending)
     * 3. Blend primitives with Z-write enabled
     * 4. Blend primitives without Z-write
     *
     * The method also handles buffer-less rendering mode for special cases
     * and manages depth mask settings for different primitive types.
     */
    common_$render(primitiveUids: PrimitiveUID[], renderPass: RenderPass, renderPassTickCount: Count, _displayIdx: Index): boolean;
    /**
     * Destroys all GPU resources held by this strategy.
     * Should be called when the engine is being destroyed.
     */
    destroy(): void;
}
