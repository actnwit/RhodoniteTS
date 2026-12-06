import { RenderBackend } from '../../foundation/definitions/RenderBackend';
import type { Mesh } from '../../foundation/geometry/Mesh';
import { Is } from '../../foundation/misc/Is';
import { Logger } from '../../foundation/misc/Logger';
import { CGAPIResourceRepository, type VertexHandles } from '../../foundation/renderer/CGAPIResourceRepository';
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
export class WebGLMeshResources {
  private readonly __engine: Engine;
  private readonly __mesh: Mesh;
  private __vaoUids: CGAPIResourceHandle[] = [];
  /** Indices of __vaoUids that refer to a MultiDrawRepository-owned group VAO. */
  private __multiDrawVaoIndices: Set<Index> = new Set();
  /** Mirror of the current content of the variation VBO. */
  private __variationVBOContent?: Uint32Array;
  /** Scratch buffer to pack the instance variation data of the visible instances. */
  private __packedVariationEntityInfo?: Uint32Array;
  /** Number of the instances packed at the front of the variation VBO. */
  private __variationVBOInstanceCount = 0;
  /** Culling state the variation VBO content was packed for; used to skip redundant packing. */
  private __variationVBOCulledEntityStamp?: Uint32Array;
  private __variationVBOCullTick = -1;
  /** Stable slot range in the engine-wide instance SID table (multi-draw). */
  private __instanceSidBase = -1;
  private __instanceSidCount = 0;
  /** Id of the last culling pass that visited this mesh in the per-pass instance prepass. */
  private __remapPrepassId = -1;

  constructor(engine: Engine, mesh: Mesh) {
    this.__engine = engine;
    this.__mesh = mesh;
  }

  /**
   * Whether the WebGL instance SID texture path (multi-draw) is active for this mesh.
   */
  isInstanceSidTextureMode(): boolean {
    if (!this.__engine.config.isMultiDrawEnabled) {
      return false;
    }
    if (this.__engine.engineState.currentRenderBackend !== RenderBackend.WebGL2) {
      return false;
    }
    const webglResourceRepository = this.__engine.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    return glw != null && glw.webgl2ExtMD != null && webglResourceRepository.instanceSidTable.isSupported;
  }

  /**
   * Marks the multi-draw groups of the mesh for a rebuild in multi-draw mode: its instances, primitives, or
   * primitive attributes changed.
   */
  markMultiDrawDirty(): void {
    if (this.isInstanceSidTextureMode()) {
      this.__engine.webglResourceRepository.getMultiDrawRepository(this.__engine).markDirtyForMesh(this.__mesh);
    }
  }

  /**
   * Resets the per-mesh state after the mesh rebuilt its instance variation data.
   *
   * @param entityInfo - The new instance variation data, or undefined in multi-draw mode, where the instance
   *                     identities live in the instance SID table instead of a per-mesh VBO
   * @param instanceNum - The number of instances
   */
  onVariationDataUpdated(entityInfo: Uint32Array | undefined, instanceNum: number): void {
    this.__variationVBOContent = entityInfo?.slice();
    this.__packedVariationEntityInfo = entityInfo != null ? new Uint32Array(entityInfo.length) : undefined;
    this.__variationVBOInstanceCount = instanceNum;
    this.__variationVBOCulledEntityStamp = undefined;
    this.__variationVBOCullTick = -1;
  }

  /**
   * Forgets the content of the variation VBO when the mesh deletes it.
   */
  onVariationVBODeleted(): void {
    this.__variationVBOContent = undefined;
    this.__packedVariationEntityInfo = undefined;
  }

  /**
   * Ensures that this mesh owns a contiguous range of stable instance slots in the
   * engine-wide instance SID table and writes the instance identity records.
   * @returns The first stable slot index (instanceBase).
   */
  ensureInstanceSidBase(): number {
    const belongToEntities = this.__mesh.meshEntitiesInner;
    const count = belongToEntities.length;
    const table = this.__engine.webglResourceRepository.instanceSidTable;

    let base = this.__instanceSidBase;
    if (base < 0 || this.__instanceSidCount !== count) {
      if (base >= 0) {
        table.free(base, this.__instanceSidCount);
      }
      base = table.allocate(count);
      this.__instanceSidBase = base;
      this.__instanceSidCount = count;
      table.writeIdentityRemap(base, count);
    }

    // Refresh the records every time: component SIDs can change even when the count is stable.
    const INVALID_ID = 0xffff_ffff;
    for (let i = 0; i < count; i++) {
      const entity = belongToEntities[i];
      const componentSID = entity.getSceneGraph().componentSID;
      const skeletal = entity.tryToGetSkeletal();
      const blendShape = entity.tryToGetBlendShape();
      table.setRecord(
        base + i,
        componentSID,
        skeletal != null ? skeletal.componentSID : INVALID_ID,
        blendShape != null ? blendShape.componentSID : INVALID_ID
      );
    }

    return base;
  }

  /**
   * Releases the instance SID slots when no entity uses the mesh any more.
   */
  freeUnusedInstanceSidSlots(): void {
    if (this.__instanceSidBase >= 0 && this.__mesh.meshEntitiesInner.length === 0) {
      this.__engine.webglResourceRepository.instanceSidTable.free(this.__instanceSidBase, this.__instanceSidCount);
      this.__instanceSidBase = -1;
      this.__instanceSidCount = 0;
    }
  }

  /**
   * Gets the first stable instance slot of this mesh (multi-draw).
   */
  get instanceSidBase(): number {
    return this.__instanceSidBase;
  }

  /**
   * Visit stamp of the per-pass instance prepass (multi-draw).
   */
  get remapPrepassId(): number {
    return this.__remapPrepassId;
  }
  set remapPrepassId(id: number) {
    this.__remapPrepassId = id;
  }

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
  packVisibleInstancesToVariationVBO(culledEntityStamp: Uint32Array | undefined, cullTick: number): number {
    if (this.isInstanceSidTextureMode()) {
      return this.packVisibleInstancesToInstanceRemap(culledEntityStamp, cullTick);
    }
    const mesh = this.__mesh;
    const entityInfo = mesh._variationEntityInfo;
    const entityUIDs = mesh._variationEntityUIDs;
    const vboContent = this.__variationVBOContent;
    const packed = this.__packedVariationEntityInfo;
    if (
      entityInfo === undefined ||
      entityUIDs === undefined ||
      vboContent === undefined ||
      packed === undefined ||
      mesh._variationVBOUid === CGAPIResourceRepository.InvalidCGAPIResourceUid
    ) {
      return mesh.meshEntitiesInner.length;
    }

    // All the primitives of this mesh share the variation VBO, so it is packed once per culling result.
    if (culledEntityStamp === this.__variationVBOCulledEntityStamp && cullTick === this.__variationVBOCullTick) {
      return this.__variationVBOInstanceCount;
    }
    this.__variationVBOCulledEntityStamp = culledEntityStamp;
    this.__variationVBOCullTick = cullTick;

    const instanceNum = entityUIDs.length;
    let count = 0;
    for (let i = 0; i < instanceNum; i++) {
      if (culledEntityStamp !== undefined) {
        const entityUID = entityUIDs[i];
        if (entityUID < culledEntityStamp.length && culledEntityStamp[entityUID] === cullTick) {
          continue;
        }
      }
      const src = 4 * i;
      const dst = 4 * count;
      packed[dst + 0] = entityInfo[src + 0];
      packed[dst + 1] = entityInfo[src + 1];
      packed[dst + 2] = entityInfo[src + 2];
      packed[dst + 3] = entityInfo[src + 3];
      count++;
    }

    const packedLength = 4 * count;
    let changed = false;
    for (let i = 0; i < packedLength; i++) {
      if (packed[i] !== vboContent[i]) {
        changed = true;
        break;
      }
    }
    if (changed) {
      const packedData = packed.subarray(0, packedLength);
      this.__engine.webglResourceRepository.updateVertexBufferWithTypedArray(mesh._variationVBOUid, packedData);
      vboContent.set(packedData);
    }
    this.__variationVBOInstanceCount = count;

    return count;
  }

  /**
   * Packs the visible instances into the engine-wide remap table so that the shader can
   * resolve `instanceBase + gl_InstanceID` to a stable SID slot. Multi-draw only.
   *
   * @param culledEntityStamp - Per-EntityUID stamps written by the render pass culling
   * @param cullTick - The stamp value of the latest culling of the render pass
   * @returns The number of visible instances
   */
  packVisibleInstancesToInstanceRemap(culledEntityStamp: Uint32Array | undefined, cullTick: number): number {
    const entityUIDs = this.__mesh._variationEntityUIDs;
    if (entityUIDs === undefined) {
      return this.__mesh.meshEntitiesInner.length;
    }
    if (this.__instanceSidBase < 0) {
      this.ensureInstanceSidBase();
    }
    if (culledEntityStamp === this.__variationVBOCulledEntityStamp && cullTick === this.__variationVBOCullTick) {
      return this.__variationVBOInstanceCount;
    }
    this.__variationVBOCulledEntityStamp = culledEntityStamp;
    this.__variationVBOCullTick = cullTick;

    const table = this.__engine.webglResourceRepository.instanceSidTable;
    const base = this.__instanceSidBase;
    const instanceNum = entityUIDs.length;
    let count = 0;
    for (let i = 0; i < instanceNum; i++) {
      if (culledEntityStamp !== undefined) {
        const entityUID = entityUIDs[i];
        if (entityUID < culledEntityStamp.length && culledEntityStamp[entityUID] === cullTick) {
          continue;
        }
      }
      table.setRemap(base + count, i);
      count++;
    }
    this.__variationVBOInstanceCount = count;

    return count;
  }

  /**
   * Gets the VAO of the primitive at the specified index.
   */
  getVaoUid(index: Index): CGAPIResourceHandle {
    return this.__vaoUids[index];
  }

  /**
   * Updates the VAO (Vertex Array Object) for all primitives in this mesh.
   */
  updateVAO(): void {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    const primitives = this.__mesh.primitives;

    // create and update VAO
    for (let i = 0; i < primitives.length; i++) {
      const primitive = primitives[i];
      const multiDrawGroup = primitive._multiDrawGroup;
      if (multiDrawGroup?.vertexHandles != null) {
        // All members of a multi-draw group share the group VAO.
        this.__vaoUids[i] = multiDrawGroup.vertexHandles.vaoHandle;
        this.__multiDrawVaoIndices.add(i);
        continue;
      }
      const vertexHandles = primitive.vertexHandles as VertexHandles;
      if (Is.undefined(vertexHandles)) {
        Logger.default.warn('Need to create 3DAPIVertexData before update VAO');
        continue;
      }

      if (
        Number.isNaN(this.__vaoUids[i]) ||
        this.__vaoUids[i] === CGAPIResourceRepository.InvalidCGAPIResourceUid ||
        vertexHandles.vaoHandle === CGAPIResourceRepository.InvalidCGAPIResourceUid
      ) {
        this.__vaoUids[i] = webglResourceRepository.createVertexArray()!;
        vertexHandles.vaoHandle = this.__vaoUids[i];
      }

      webglResourceRepository.setVertexDataToPipeline(vertexHandles, primitive, this.__mesh._variationVBOUid);
    }

    // remove useless VAO. Group VAOs are owned by the MultiDrawRepository and must not be deleted here.
    const multiDrawRepository = webglResourceRepository.getMultiDrawRepository(this.__engine);
    const removedHandles = new Set<CGAPIResourceHandle>();
    for (let i = primitives.length; i < this.__vaoUids.length; i++) {
      const vaoUid = this.__vaoUids[i];
      if (vaoUid && !multiDrawRepository.hasVaoHandle(vaoUid)) {
        if (!removedHandles.has(vaoUid)) {
          removedHandles.add(vaoUid);
          webglResourceRepository.deleteVertexArray(vaoUid);
        }
      }
      this.__vaoUids[i] = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }

  /**
   * Deletes all VAO (Vertex Array Object) resources for this mesh.
   * Group VAOs are owned by the MultiDrawRepository and are skipped.
   */
  deleteVAO(): void {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    const multiDrawRepository = webglResourceRepository.getMultiDrawRepository(this.__engine);
    const deletedHandles = new Set<CGAPIResourceHandle>();
    for (let i = 0; i < this.__vaoUids.length; i++) {
      const vaoUid = this.__vaoUids[i];
      if (vaoUid && !deletedHandles.has(vaoUid) && !multiDrawRepository.hasVaoHandle(vaoUid)) {
        deletedHandles.add(vaoUid);
        webglResourceRepository.deleteVertexArray(vaoUid);
      }
      this.__vaoUids[i] = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    this.__multiDrawVaoIndices.clear();
  }

  /**
   * Clears the VAO entries that point at multi-draw group VAOs. The groups own those
   * VAOs and delete them, so the mesh must forget them before the group is released.
   */
  clearMultiDrawVaoUids(): void {
    for (const index of this.__multiDrawVaoIndices) {
      if (index < this.__vaoUids.length) {
        this.__vaoUids[index] = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
    }
    this.__multiDrawVaoIndices.clear();
  }
}
