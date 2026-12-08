import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGpuVertexBuffers } from '../buffers/WebGpuVertexBuffers';
import type { WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import type { WebGpuRenderPipelines } from '../pipelines/WebGpuRenderPipelines';
import type { WebGpuBindGroups } from './WebGpuBindGroups';
import type { WebGpuDrawParameters } from './WebGpuDrawParameters';
import type { WebGpuRenderBundles } from './WebGpuRenderBundles';
/**
 * What `WebGpuDraw` needs from the resource repository that owns it.
 */
export interface WebGpuDrawResources {
    /** The bind groups of the draw. */
    getBindGroups(): WebGpuBindGroups;
    /** The pipelines of the draw. */
    getRenderPipelines(): WebGpuRenderPipelines;
    /** The render bundle that records the draw commands. */
    getRenderBundles(): WebGpuRenderBundles;
    /** The draw parameters (group 3) of the draw. */
    getDrawParameters(): WebGpuDrawParameters;
    /** The vertex and index buffers of the primitives. */
    getVertexBuffers(): WebGpuVertexBuffers;
    /** The GPU frustum culling of the instances, when it was created. */
    getGpuCulling(): WebGpuGpuCulling | undefined;
}
/**
 * Records the draw of a primitive: the bind groups, the pipeline and the vertex and index buffers of
 * the primitive, and the draw command itself (direct, indexed, or indirect for the GPU-culled draws).
 *
 * Owned by `WebGpuResourceRepository`, which exposes draw through its public methods.
 */
export declare class WebGpuDraw {
    private __resources;
    constructor(resources: WebGpuDrawResources);
    /**
     * Executes a draw call for rendering a primitive with the specified material and render pass.
     * This is the core rendering method that sets up the render pipeline, bind groups,
     * and executes the actual GPU draw commands.
     *
     * @param primitive - The geometric primitive to render (vertices, indices, attributes)
     * @param material - The material containing shaders and rendering properties
     * @param renderPass - The render pass defining render targets and clear operations
     * @param cameraId - Identifier for the camera used for rendering
     * @param zWrite - Whether to enable depth writing during rendering
     * @param options - `depthOnly` draws the primitive with a depth-only pipeline (the depth prepass);
     * `allowEqualDepth` lets the color pass pass the depth written by the prepass
     */
    draw(engine: Engine, primitive: Primitive, material: Material, renderPass: RenderPass, cameraId: number, zWrite: boolean, _displayIdx: number, options?: {
        depthOnly?: boolean;
        allowEqualDepth?: boolean;
    }): void;
    /**
     * Registers the draw of a primitive for GPU culling when it applies, so that it is recorded as an indirect draw.
     * The condition must match the one of the CPU culling (MeshRendererComponent.__cullingWithViewFrustum), which
     * keeps the primitives of such meshes in the render list regardless of their visibility.
     *
     * @returns The indirect draw, or undefined to draw every instance directly (GPU culling disabled, not applicable,
     *   or its tables are full for this frame)
     */
    private __registerGpuCulledDraw;
}
