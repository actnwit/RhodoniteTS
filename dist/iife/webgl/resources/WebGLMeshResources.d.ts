import type { Mesh } from '../../foundation/geometry/Mesh';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle, Index } from '../../types/CommonTypes';
/**
 * The WebGL2 resources and per-mesh state of a {@link Mesh}: the VAOs of its primitives, its slots in the
 * engine-wide instance SID table (multi-draw), and the variation VBO packing of the visible instances.
 *
 * @remarks
 * The mesh keeps what both backends use (the instance variation data and the variation VBO) and creates this
 * object only when the engine renders with WebGL2 (see `Mesh._webglResources`).
 *
 * @internal
 */
export declare class WebGLMeshResources {
    private readonly __engine;
    private readonly __mesh;
    private __vaoUids;
    /** Indices of __vaoUids that refer to a MultiDrawRepository-owned group VAO. */
    private __multiDrawVaoIndices;
    /** Mirror of the current content of the variation VBO. */
    private __variationVBOContent?;
    /** Scratch buffer to pack the instance variation data of the visible instances. */
    private __packedVariationEntityInfo?;
    /** Number of the instances packed at the front of the variation VBO. */
    private __variationVBOInstanceCount;
    /** Culling state the variation VBO content was packed for; used to skip redundant packing. */
    private __variationVBOCulledEntityStamp?;
    private __variationVBOCullTick;
    /** Stable slot range in the engine-wide instance SID table (multi-draw). */
    private __instanceSidBase;
    private __instanceSidCount;
    /** Id of the last culling pass that visited this mesh in the per-pass instance prepass. */
    private __remapPrepassId;
    constructor(engine: Engine, mesh: Mesh);
    /**
     * Whether the WebGL instance SID texture path (multi-draw) is active for this mesh.
     */
    isInstanceSidTextureMode(): boolean;
    /**
     * Marks the multi-draw groups of the mesh for a rebuild in multi-draw mode: its instances, primitives, or
     * primitive attributes changed.
     */
    markMultiDrawDirty(): void;
    /**
     * Resets the per-mesh state after the mesh rebuilt its instance variation data.
     *
     * @param entityInfo - The new instance variation data, or undefined in multi-draw mode, where the instance
     *                     identities live in the instance SID table instead of a per-mesh VBO
     * @param instanceNum - The number of instances
     */
    onVariationDataUpdated(entityInfo: Uint32Array | undefined, instanceNum: number): void;
    /**
     * Forgets the content of the variation VBO when the mesh deletes it.
     */
    onVariationVBODeleted(): void;
    /**
     * Ensures that this mesh owns a contiguous range of stable instance slots in the
     * engine-wide instance SID table and writes the instance identity records.
     * @returns The first stable slot index (instanceBase).
     */
    ensureInstanceSidBase(): number;
    /**
     * Releases the instance SID slots when no entity uses the mesh any more.
     */
    freeUnusedInstanceSidSlots(): void;
    /**
     * Gets the first stable instance slot of this mesh (multi-draw).
     */
    get instanceSidBase(): number;
    /**
     * Visit stamp of the per-pass instance prepass (multi-draw).
     */
    get remapPrepassId(): number;
    set remapPrepassId(id: number);
    /**
     * Packs the instance variation data of the instances that were not culled in a render pass
     * into the front of the variation VBO, so that an instanced draw call renders only them.
     * The VBO is rewritten only when its content changes.
     *
     * Instances whose entities are not handled by the render pass's culling keep being drawn.
     *
     * @param culledEntityStamp - Per-EntityUID stamps written by the culling of the render pass
     *                            (undefined: draw all the instances)
     * @param cullTick - The stamp value of the latest culling of the render pass
     * @returns The number of the instances to draw
     */
    packVisibleInstancesToVariationVBO(culledEntityStamp: Uint32Array | undefined, cullTick: number): number;
    /**
     * Packs the visible instances into the engine-wide remap table so that the shader can
     * resolve `instanceBase + gl_InstanceID` to a stable SID slot. Multi-draw only.
     *
     * @param culledEntityStamp - Per-EntityUID stamps written by the render pass culling
     * @param cullTick - The stamp value of the latest culling of the render pass
     * @returns The number of visible instances
     */
    packVisibleInstancesToInstanceRemap(culledEntityStamp: Uint32Array | undefined, cullTick: number): number;
    /**
     * Gets the VAO of the primitive at the specified index.
     */
    getVaoUid(index: Index): CGAPIResourceHandle;
    /**
     * Updates the VAO (Vertex Array Object) for all primitives in this mesh.
     */
    updateVAO(): void;
    /**
     * Deletes all VAO (Vertex Array Object) resources for this mesh.
     * Group VAOs are owned by the MultiDrawRepository and are skipped.
     */
    deleteVAO(): void;
    /**
     * Clears the VAO entries that point at multi-draw group VAOs. The groups own those
     * VAOs and delete them, so the mesh must forget them before the group is released.
     */
    clearMultiDrawVaoUids(): void;
}
