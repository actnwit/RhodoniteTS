import type { Engine } from '../../foundation/system/Engine';
/**
 * Uploads the per-frame storage buffers of the WebGPU strategy: the GPU instance data (with the light
 * clusters built on the GPU), the blend shape data and the morph target offsets and weights.
 *
 * Owned by `WebGpuStrategyBasic`, which calls it from common_$load, prerender and destroy.
 */
export declare class WebGpuStrategyStorage {
    private __engine;
    private __storageBufferUid;
    private __storageBlendShapeBufferUid;
    private __uniformMorphOffsetsTypedArray?;
    private __uniformMorphWeightsTypedArray?;
    private __isPreviousMorphWeightsSettled;
    private __lightClusterBuilder?;
    private __lastLightClusterBuildDataVersion;
    private __lastGpuInstanceDataBufferCount;
    private __lastMorphOffsetsUniformDataSize;
    private __lastMorphWeightsUniformDataSize;
    private __morphOffsetsUniformBufferUid;
    private __morphWeightsUniformBufferUid;
    private __storageBlendShapeBufferByteLength;
    constructor(engine: Engine);
    /**
     * Rebuilds the light clusters when their inputs changed, or after a new storage buffer was created
     * from the CPU data (which does not contain the clusters built on the GPU).
     */
    updateLightClusters(lightClusterDataVersion: number, wasStorageBufferRecreated: boolean): void;
    /**
     * Destroys the storage buffers and the light cluster builder.
     */
    destroy(): void;
    initMorphUniformBuffers(): void;
    /**
     * Creates or updates the main storage buffer containing all GPU instance data.
     * This buffer holds transform matrices, material properties, and other per-instance data
     * required for rendering all objects in the scene.
     */
    createAndUpdateStorageBuffer(): boolean;
    /**
     * Builds the Clustered Forward light cluster tables with compute shaders when the LightClusterSystem
     * builds them on the GPU. It must run after every upload of the GPU instance data, which overwrites the tables.
     */
    private __buildLightClustersOnGpu;
    /**
     * Creates or updates the storage buffer containing blend shape vertex data.
     * This buffer holds morph target positions and other vertex attributes needed for blend shape animation.
     */
    createOrUpdateStorageBlendShapeBuffer(): void;
    private __updateMorphOffsetsUniformBuffer;
    /**
     * Updates uniform buffers containing morph target weights for blend shape animation.
     * Copies weight values from blend shape components to GPU-accessible uniform buffers.
     */
    updateMorphWeightsUniformBuffer(isNewBuffer?: boolean): void;
    private __uploadMorphWeights;
    /**
     * Makes the weights of the previous frame in the morph weights uniform buffer equal to the current weights once
     * the weights stopped changing (temporal anti-aliasing only).
     */
    settlePreviousMorphWeights(): void;
}
