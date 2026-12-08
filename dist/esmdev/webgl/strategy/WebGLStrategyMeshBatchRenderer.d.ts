import { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { PrimitiveUID } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import { type DeferredMultiDraw } from '../draw/MultiDraw';
/**
 * What `WebGLStrategyMeshBatchRenderer` needs from the strategy that owns it.
 */
export interface WebGLMeshBatchRendererResources {
    /** Draws one primitive (the strategy's __renderInner). */
    renderInner(primitiveUid: PrimitiveUID, glw: WebGLContextWrapper, renderPass: RenderPass, isVRMainPass: boolean, displayCount: number, deferred?: DeferredMultiDraw, primitive?: Primitive): boolean;
    /** Registers the shared shader program of a cross-material batch. */
    setupShaderProgram(material: Material, primitive: Primitive): void;
}
/**
 * Renders a bucket range of primitives: consecutive primitives that share a multi-draw group, material and
 * shader program are batched into one WEBGL_multi_draw call, the others are drawn individually.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls renderBucket from its render loop.
 */
export declare class WebGLStrategyMeshBatchRenderer {
    private __engine;
    private __resources;
    /** Reused numeric run plan of the current bucket (no per-frame allocation). */
    private __runPlan;
    constructor(engine: Engine, resources: WebGLMeshBatchRendererResources);
    /**
     * Renders a bucket range, batching consecutive primitives that share a multi-draw
     * group, material and shader program into one WEBGL_multi_draw call.
     */
    renderBucket(primitiveUids: PrimitiveUID[], primitives: Primitive[] | null, start: number, end: number, step: 1 | -1, glw: WebGLContextWrapper, renderPass: RenderPass, isVRMainPass: boolean, displayCount: number): boolean;
    /**
     * Draws a run of grouped primitives with one multi-draw call. The render state
     * (shader program, material, VAO, textures) is prepared by rendering the first
     * primitive with a deferred draw.
     */
    private __renderMultiDrawBatch;
}
