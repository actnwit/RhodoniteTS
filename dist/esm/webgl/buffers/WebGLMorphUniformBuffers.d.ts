import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle } from '../../types/CommonTypes';
/**
 * The two uniform buffers with which the WebGL2 vertex shader applies morph targets (blend shapes):
 * the offsets of the morph target positions in the data texture, and the blend shape weights.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls `load` when meshes are loaded, `prerender` every frame after the data
 * texture is updated, and `destroy` when the engine is destroyed.
 */
export declare class WebGLMorphUniformBuffers {
    private __engine;
    private __morphOffsetsUniformBufferUid;
    private __morphWeightsUniformBufferUid;
    private __uniformMorphOffsetsTypedArray?;
    private __uniformMorphWeightsTypedArray?;
    private __isPreviousMorphWeightsSettled;
    private __lastBlendShapeComponentsUpdateCountForWeights;
    private __lastMorphMaxIndex;
    private __lastTotalSizeOfGPUShaderDataStorageExceptMorphData;
    private __lastMorphOffsetsUniformDataSize;
    private __lastMorphWeightsUniformDataSize;
    private __countOfBlendShapeComponents;
    constructor(engine: Engine);
    /** The uniform buffer of the offsets of the morph target positions in the data texture. */
    get morphOffsetsUniformBufferUid(): CGAPIResourceHandle;
    /** The uniform buffer of the blend shape weights. */
    get morphWeightsUniformBufferUid(): CGAPIResourceHandle;
    /**
     * The GLSL functions with which the vertex shader of a morphing material reads the morphed position
     * (`get_position`, and `get_previousMorphedPosition` for the motion vectors of temporal anti-aliasing), with the
     * tables of the morph targets and blend shape weights of the current primitives as constants.
     *
     * @param engine - The engine
     * @returns The GLSL code
     */
    static getMorphedPositionGetter(engine: Engine): string;
    /**
     * Creates the uniform buffers, or recreates the ones whose size changed (the number of morph targets or blend
     * shape weights grew), and binds them to the uniform blocks.
     */
    load(): void;
    /**
     * Updates the uniform buffers for this frame: uploads the blend shape weights when they changed (or settles the
     * weights of the previous frame once they stopped changing), and the morph target offsets when the morph targets
     * or the layout of the data texture changed.
     */
    prerender(): void;
    /**
     * Deletes the uniform buffers.
     */
    destroy(): void;
    private __bindMorphUniformBuffers;
    private __updateMorphOffsetsUniformBuffers;
    private __updateMorphOffsetsUniformBuffersInner;
    /**
     * Updates uniform buffers containing morph target weights for blend shape animation.
     * Copies weight values from blend shape components to GPU-accessible uniform buffers.
     */
    private __updateMorphWeightsUniformBuffer;
    private __uploadMorphWeights;
    /**
     * Makes the weights of the previous frame in the morph weights uniform buffer equal to the current weights once
     * the weights stopped changing (temporal anti-aliasing only).
     */
    private __settlePreviousMorphWeights;
}
