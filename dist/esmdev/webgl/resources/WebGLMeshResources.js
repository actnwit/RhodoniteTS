// src/webgl/resources/WebGLMeshResources.ts
import { RenderBackend } from "../../foundation/definitions/RenderBackend.js";
import { Is } from "../../foundation/misc/Is.js";
import { Logger } from "../../foundation/misc/Logger.js";
import { CGAPIResourceRepository } from "../../foundation/renderer/CGAPIResourceRepository.js";
var WebGLMeshResources = class {
  constructor(engine, mesh) {
    this.NE = [];
    /** Indices of __vaoUids that refer to a MultiDrawRepository-owned group VAO. */
    this.TE = /* @__PURE__ */ new Set();
    /** Number of the instances packed at the front of the variation VBO. */
    this.PE = 0;
    this.RE = -1;
    /** Stable slot range in the engine-wide instance SID table (multi-draw). */
    this.OE = -1;
    this.SE = 0;
    /** Id of the last culling pass that visited this mesh in the per-pass instance prepass. */
    this.WE = -1;
    this.c = engine;
    this.Sd = mesh;
  }
  /**
   * Whether the WebGL instance SID texture path (multi-draw) is active for this mesh.
   */
  isInstanceSidTextureMode() {
    if (!this.c.config.isMultiDrawEnabled) {
      return false;
    }
    if (this.c.engineState.currentRenderBackend !== RenderBackend.WebGL2) {
      return false;
    }
    const webglResourceRepository = this.c.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    return glw != null && glw.webgl2ExtMD != null && webglResourceRepository.instanceSidTable.isSupported;
  }
  /**
   * Marks the multi-draw groups of the mesh for a rebuild in multi-draw mode: its instances, primitives, or
   * primitive attributes changed.
   */
  markMultiDrawDirty() {
    if (this.isInstanceSidTextureMode()) {
      this.c.webglResourceRepository.getMultiDrawRepository(this.c).markDirtyForMesh(this.Sd);
    }
  }
  /**
   * Resets the per-mesh state after the mesh rebuilt its instance variation data.
   *
   * @param entityInfo - The new instance variation data, or undefined in multi-draw mode, where the instance
   *                     identities live in the instance SID table instead of a per-mesh VBO
   * @param instanceNum - The number of instances
   */
  onVariationDataUpdated(entityInfo, instanceNum) {
    this.UE = entityInfo == null ? void 0 : entityInfo.slice();
    this.VE = entityInfo != null ? new Uint32Array(entityInfo.length) : void 0;
    this.PE = instanceNum;
    this.QE = void 0;
    this.RE = -1;
  }
  /**
   * Forgets the content of the variation VBO when the mesh deletes it.
   */
  onVariationVBODeleted() {
    this.UE = void 0;
    this.VE = void 0;
  }
  /**
   * Ensures that this mesh owns a contiguous range of stable instance slots in the
   * engine-wide instance SID table and writes the instance identity records.
   * @returns The first stable slot index (instanceBase).
   */
  ensureInstanceSidBase() {
    const belongToEntities = this.Sd.meshEntitiesInner;
    const count = belongToEntities.length;
    const table = this.c.webglResourceRepository.instanceSidTable;
    let base = this.OE;
    if (base < 0 || this.SE !== count) {
      if (base >= 0) {
        table.free(base, this.SE);
      }
      base = table.allocate(count);
      this.OE = base;
      this.SE = count;
      table.writeIdentityRemap(base, count);
    }
    const INVALID_ID = 4294967295;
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
  freeUnusedInstanceSidSlots() {
    if (this.OE >= 0 && this.Sd.meshEntitiesInner.length === 0) {
      this.c.webglResourceRepository.instanceSidTable.free(this.OE, this.SE);
      this.OE = -1;
      this.SE = 0;
    }
  }
  /**
   * Gets the first stable instance slot of this mesh (multi-draw).
   */
  get instanceSidBase() {
    return this.OE;
  }
  /**
   * Visit stamp of the per-pass instance prepass (multi-draw).
   */
  get remapPrepassId() {
    return this.WE;
  }
  set remapPrepassId(id) {
    this.WE = id;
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
  packVisibleInstancesToVariationVBO(culledEntityStamp, cullTick) {
    if (this.isInstanceSidTextureMode()) {
      return this.packVisibleInstancesToInstanceRemap(culledEntityStamp, cullTick);
    }
    const mesh = this.Sd;
    const entityInfo = mesh._variationEntityInfo;
    const entityUIDs = mesh._variationEntityUIDs;
    const vboContent = this.UE;
    const packed = this.VE;
    if (entityInfo === void 0 || entityUIDs === void 0 || vboContent === void 0 || packed === void 0 || mesh._variationVBOUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      return mesh.meshEntitiesInner.length;
    }
    if (culledEntityStamp === this.QE && cullTick === this.RE) {
      return this.PE;
    }
    this.QE = culledEntityStamp;
    this.RE = cullTick;
    const instanceNum = entityUIDs.length;
    let count = 0;
    for (let i = 0; i < instanceNum; i++) {
      if (culledEntityStamp !== void 0) {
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
      this.c.webglResourceRepository.updateVertexBufferWithTypedArray(mesh._variationVBOUid, packedData);
      vboContent.set(packedData);
    }
    this.PE = count;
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
  packVisibleInstancesToInstanceRemap(culledEntityStamp, cullTick) {
    const entityUIDs = this.Sd._variationEntityUIDs;
    if (entityUIDs === void 0) {
      return this.Sd.meshEntitiesInner.length;
    }
    if (this.OE < 0) {
      this.ensureInstanceSidBase();
    }
    if (culledEntityStamp === this.QE && cullTick === this.RE) {
      return this.PE;
    }
    this.QE = culledEntityStamp;
    this.RE = cullTick;
    const table = this.c.webglResourceRepository.instanceSidTable;
    const base = this.OE;
    const instanceNum = entityUIDs.length;
    let count = 0;
    for (let i = 0; i < instanceNum; i++) {
      if (culledEntityStamp !== void 0) {
        const entityUID = entityUIDs[i];
        if (entityUID < culledEntityStamp.length && culledEntityStamp[entityUID] === cullTick) {
          continue;
        }
      }
      table.setRemap(base + count, i);
      count++;
    }
    this.PE = count;
    return count;
  }
  /**
   * Gets the VAO of the primitive at the specified index.
   */
  getVaoUid(index) {
    return this.NE[index];
  }
  /**
   * Updates the VAO (Vertex Array Object) for all primitives in this mesh.
   */
  updateVAO() {
    const webglResourceRepository = this.c.webglResourceRepository;
    const primitives = this.Sd.primitives;
    for (let i = 0; i < primitives.length; i++) {
      const primitive = primitives[i];
      const multiDrawGroup = primitive._multiDrawGroup;
      if ((multiDrawGroup == null ? void 0 : multiDrawGroup.vertexHandles) != null) {
        this.NE[i] = multiDrawGroup.vertexHandles.vaoHandle;
        this.TE.add(i);
        continue;
      }
      const vertexHandles = primitive.vertexHandles;
      if (Is.undefined(vertexHandles)) {
        Logger.default.warn("Need to create 3DAPIVertexData before update VAO");
        continue;
      }
      if (Number.isNaN(this.NE[i]) || this.NE[i] === CGAPIResourceRepository.InvalidCGAPIResourceUid || vertexHandles.vaoHandle === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.NE[i] = webglResourceRepository.createVertexArray();
        vertexHandles.vaoHandle = this.NE[i];
      }
      webglResourceRepository.setVertexDataToPipeline(vertexHandles, primitive, this.Sd._variationVBOUid);
    }
    const multiDrawRepository = webglResourceRepository.getMultiDrawRepository(this.c);
    const removedHandles = /* @__PURE__ */ new Set();
    for (let i = primitives.length; i < this.NE.length; i++) {
      const vaoUid = this.NE[i];
      if (vaoUid && !multiDrawRepository.hasVaoHandle(vaoUid)) {
        if (!removedHandles.has(vaoUid)) {
          removedHandles.add(vaoUid);
          webglResourceRepository.deleteVertexArray(vaoUid);
        }
      }
      this.NE[i] = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }
  /**
   * Deletes all VAO (Vertex Array Object) resources for this mesh.
   * Group VAOs are owned by the MultiDrawRepository and are skipped.
   */
  deleteVAO() {
    const webglResourceRepository = this.c.webglResourceRepository;
    const multiDrawRepository = webglResourceRepository.getMultiDrawRepository(this.c);
    const deletedHandles = /* @__PURE__ */ new Set();
    for (let i = 0; i < this.NE.length; i++) {
      const vaoUid = this.NE[i];
      if (vaoUid && !deletedHandles.has(vaoUid) && !multiDrawRepository.hasVaoHandle(vaoUid)) {
        deletedHandles.add(vaoUid);
        webglResourceRepository.deleteVertexArray(vaoUid);
      }
      this.NE[i] = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    this.TE.clear();
  }
  /**
   * Clears the VAO entries that point at multi-draw group VAOs. The groups own those
   * VAOs and delete them, so the mesh must forget them before the group is released.
   */
  clearMultiDrawVaoUids() {
    for (const index of this.TE) {
      if (index < this.NE.length) {
        this.NE[index] = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
    }
    this.TE.clear();
  }
};
export {
  WebGLMeshResources
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3Jlc291cmNlcy9XZWJHTE1lc2hSZXNvdXJjZXMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IFJlbmRlckJhY2tlbmQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHR5cGUgeyBNZXNoIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnksIHR5cGUgVmVydGV4SGFuZGxlcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBDR0FQSVJlc291cmNlSGFuZGxlLCBJbmRleCB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcblxuLyoqXG4gKiBUaGUgV2ViR0wyIHJlc291cmNlcyBhbmQgcGVyLW1lc2ggc3RhdGUgb2YgYSB7QGxpbmsgTWVzaH06IHRoZSBWQU9zIG9mIGl0cyBwcmltaXRpdmVzLCBpdHMgc2xvdHMgaW4gdGhlXG4gKiBlbmdpbmUtd2lkZSBpbnN0YW5jZSBTSUQgdGFibGUgKG11bHRpLWRyYXcpLCBhbmQgdGhlIHZhcmlhdGlvbiBWQk8gcGFja2luZyBvZiB0aGUgdmlzaWJsZSBpbnN0YW5jZXMuXG4gKlxuICogQHJlbWFya3NcbiAqIFRoZSBtZXNoIGtlZXBzIHdoYXQgYm90aCBiYWNrZW5kcyB1c2UgKHRoZSBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSBhbmQgdGhlIHZhcmlhdGlvbiBWQk8pIGFuZCBjcmVhdGVzIHRoaXNcbiAqIG9iamVjdCBvbmx5IHdoZW4gdGhlIGVuZ2luZSByZW5kZXJzIHdpdGggV2ViR0wyIChzZWUgYE1lc2guX3dlYmdsUmVzb3VyY2VzYCkuXG4gKlxuICogQGludGVybmFsXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHTE1lc2hSZXNvdXJjZXMge1xuICBwcml2YXRlIHJlYWRvbmx5IF9fZW5naW5lOiBFbmdpbmU7XG4gIHByaXZhdGUgcmVhZG9ubHkgX19tZXNoOiBNZXNoO1xuICBwcml2YXRlIF9fdmFvVWlkczogQ0dBUElSZXNvdXJjZUhhbmRsZVtdID0gW107XG4gIC8qKiBJbmRpY2VzIG9mIF9fdmFvVWlkcyB0aGF0IHJlZmVyIHRvIGEgTXVsdGlEcmF3UmVwb3NpdG9yeS1vd25lZCBncm91cCBWQU8uICovXG4gIHByaXZhdGUgX19tdWx0aURyYXdWYW9JbmRpY2VzOiBTZXQ8SW5kZXg+ID0gbmV3IFNldCgpO1xuICAvKiogTWlycm9yIG9mIHRoZSBjdXJyZW50IGNvbnRlbnQgb2YgdGhlIHZhcmlhdGlvbiBWQk8uICovXG4gIHByaXZhdGUgX192YXJpYXRpb25WQk9Db250ZW50PzogVWludDMyQXJyYXk7XG4gIC8qKiBTY3JhdGNoIGJ1ZmZlciB0byBwYWNrIHRoZSBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSBvZiB0aGUgdmlzaWJsZSBpbnN0YW5jZXMuICovXG4gIHByaXZhdGUgX19wYWNrZWRWYXJpYXRpb25FbnRpdHlJbmZvPzogVWludDMyQXJyYXk7XG4gIC8qKiBOdW1iZXIgb2YgdGhlIGluc3RhbmNlcyBwYWNrZWQgYXQgdGhlIGZyb250IG9mIHRoZSB2YXJpYXRpb24gVkJPLiAqL1xuICBwcml2YXRlIF9fdmFyaWF0aW9uVkJPSW5zdGFuY2VDb3VudCA9IDA7XG4gIC8qKiBDdWxsaW5nIHN0YXRlIHRoZSB2YXJpYXRpb24gVkJPIGNvbnRlbnQgd2FzIHBhY2tlZCBmb3I7IHVzZWQgdG8gc2tpcCByZWR1bmRhbnQgcGFja2luZy4gKi9cbiAgcHJpdmF0ZSBfX3ZhcmlhdGlvblZCT0N1bGxlZEVudGl0eVN0YW1wPzogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX192YXJpYXRpb25WQk9DdWxsVGljayA9IC0xO1xuICAvKiogU3RhYmxlIHNsb3QgcmFuZ2UgaW4gdGhlIGVuZ2luZS13aWRlIGluc3RhbmNlIFNJRCB0YWJsZSAobXVsdGktZHJhdykuICovXG4gIHByaXZhdGUgX19pbnN0YW5jZVNpZEJhc2UgPSAtMTtcbiAgcHJpdmF0ZSBfX2luc3RhbmNlU2lkQ291bnQgPSAwO1xuICAvKiogSWQgb2YgdGhlIGxhc3QgY3VsbGluZyBwYXNzIHRoYXQgdmlzaXRlZCB0aGlzIG1lc2ggaW4gdGhlIHBlci1wYXNzIGluc3RhbmNlIHByZXBhc3MuICovXG4gIHByaXZhdGUgX19yZW1hcFByZXBhc3NJZCA9IC0xO1xuXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lLCBtZXNoOiBNZXNoKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fbWVzaCA9IG1lc2g7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgV2ViR0wgaW5zdGFuY2UgU0lEIHRleHR1cmUgcGF0aCAobXVsdGktZHJhdykgaXMgYWN0aXZlIGZvciB0aGlzIG1lc2guXG4gICAqL1xuICBpc0luc3RhbmNlU2lkVGV4dHVyZU1vZGUoKTogYm9vbGVhbiB7XG4gICAgaWYgKCF0aGlzLl9fZW5naW5lLmNvbmZpZy5pc011bHRpRHJhd0VuYWJsZWQpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgIT09IFJlbmRlckJhY2tlbmQuV2ViR0wyKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBnbHcgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICByZXR1cm4gZ2x3ICE9IG51bGwgJiYgZ2x3LndlYmdsMkV4dE1EICE9IG51bGwgJiYgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZS5pc1N1cHBvcnRlZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGUgbXVsdGktZHJhdyBncm91cHMgb2YgdGhlIG1lc2ggZm9yIGEgcmVidWlsZCBpbiBtdWx0aS1kcmF3IG1vZGU6IGl0cyBpbnN0YW5jZXMsIHByaW1pdGl2ZXMsIG9yXG4gICAqIHByaW1pdGl2ZSBhdHRyaWJ1dGVzIGNoYW5nZWQuXG4gICAqL1xuICBtYXJrTXVsdGlEcmF3RGlydHkoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuaXNJbnN0YW5jZVNpZFRleHR1cmVNb2RlKCkpIHtcbiAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0TXVsdGlEcmF3UmVwb3NpdG9yeSh0aGlzLl9fZW5naW5lKS5tYXJrRGlydHlGb3JNZXNoKHRoaXMuX19tZXNoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVzZXRzIHRoZSBwZXItbWVzaCBzdGF0ZSBhZnRlciB0aGUgbWVzaCByZWJ1aWx0IGl0cyBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIGVudGl0eUluZm8gLSBUaGUgbmV3IGluc3RhbmNlIHZhcmlhdGlvbiBkYXRhLCBvciB1bmRlZmluZWQgaW4gbXVsdGktZHJhdyBtb2RlLCB3aGVyZSB0aGUgaW5zdGFuY2VcbiAgICogICAgICAgICAgICAgICAgICAgICBpZGVudGl0aWVzIGxpdmUgaW4gdGhlIGluc3RhbmNlIFNJRCB0YWJsZSBpbnN0ZWFkIG9mIGEgcGVyLW1lc2ggVkJPXG4gICAqIEBwYXJhbSBpbnN0YW5jZU51bSAtIFRoZSBudW1iZXIgb2YgaW5zdGFuY2VzXG4gICAqL1xuICBvblZhcmlhdGlvbkRhdGFVcGRhdGVkKGVudGl0eUluZm86IFVpbnQzMkFycmF5IHwgdW5kZWZpbmVkLCBpbnN0YW5jZU51bTogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT0NvbnRlbnQgPSBlbnRpdHlJbmZvPy5zbGljZSgpO1xuICAgIHRoaXMuX19wYWNrZWRWYXJpYXRpb25FbnRpdHlJbmZvID0gZW50aXR5SW5mbyAhPSBudWxsID8gbmV3IFVpbnQzMkFycmF5KGVudGl0eUluZm8ubGVuZ3RoKSA6IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fdmFyaWF0aW9uVkJPSW5zdGFuY2VDb3VudCA9IGluc3RhbmNlTnVtO1xuICAgIHRoaXMuX192YXJpYXRpb25WQk9DdWxsZWRFbnRpdHlTdGFtcCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fdmFyaWF0aW9uVkJPQ3VsbFRpY2sgPSAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBGb3JnZXRzIHRoZSBjb250ZW50IG9mIHRoZSB2YXJpYXRpb24gVkJPIHdoZW4gdGhlIG1lc2ggZGVsZXRlcyBpdC5cbiAgICovXG4gIG9uVmFyaWF0aW9uVkJPRGVsZXRlZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fdmFyaWF0aW9uVkJPQ29udGVudCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcGFja2VkVmFyaWF0aW9uRW50aXR5SW5mbyA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBFbnN1cmVzIHRoYXQgdGhpcyBtZXNoIG93bnMgYSBjb250aWd1b3VzIHJhbmdlIG9mIHN0YWJsZSBpbnN0YW5jZSBzbG90cyBpbiB0aGVcbiAgICogZW5naW5lLXdpZGUgaW5zdGFuY2UgU0lEIHRhYmxlIGFuZCB3cml0ZXMgdGhlIGluc3RhbmNlIGlkZW50aXR5IHJlY29yZHMuXG4gICAqIEByZXR1cm5zIFRoZSBmaXJzdCBzdGFibGUgc2xvdCBpbmRleCAoaW5zdGFuY2VCYXNlKS5cbiAgICovXG4gIGVuc3VyZUluc3RhbmNlU2lkQmFzZSgpOiBudW1iZXIge1xuICAgIGNvbnN0IGJlbG9uZ1RvRW50aXRpZXMgPSB0aGlzLl9fbWVzaC5tZXNoRW50aXRpZXNJbm5lcjtcbiAgICBjb25zdCBjb3VudCA9IGJlbG9uZ1RvRW50aXRpZXMubGVuZ3RoO1xuICAgIGNvbnN0IHRhYmxlID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuXG4gICAgbGV0IGJhc2UgPSB0aGlzLl9faW5zdGFuY2VTaWRCYXNlO1xuICAgIGlmIChiYXNlIDwgMCB8fCB0aGlzLl9faW5zdGFuY2VTaWRDb3VudCAhPT0gY291bnQpIHtcbiAgICAgIGlmIChiYXNlID49IDApIHtcbiAgICAgICAgdGFibGUuZnJlZShiYXNlLCB0aGlzLl9faW5zdGFuY2VTaWRDb3VudCk7XG4gICAgICB9XG4gICAgICBiYXNlID0gdGFibGUuYWxsb2NhdGUoY291bnQpO1xuICAgICAgdGhpcy5fX2luc3RhbmNlU2lkQmFzZSA9IGJhc2U7XG4gICAgICB0aGlzLl9faW5zdGFuY2VTaWRDb3VudCA9IGNvdW50O1xuICAgICAgdGFibGUud3JpdGVJZGVudGl0eVJlbWFwKGJhc2UsIGNvdW50KTtcbiAgICB9XG5cbiAgICAvLyBSZWZyZXNoIHRoZSByZWNvcmRzIGV2ZXJ5IHRpbWU6IGNvbXBvbmVudCBTSURzIGNhbiBjaGFuZ2UgZXZlbiB3aGVuIHRoZSBjb3VudCBpcyBzdGFibGUuXG4gICAgY29uc3QgSU5WQUxJRF9JRCA9IDB4ZmZmZl9mZmZmO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgY291bnQ7IGkrKykge1xuICAgICAgY29uc3QgZW50aXR5ID0gYmVsb25nVG9FbnRpdGllc1tpXTtcbiAgICAgIGNvbnN0IGNvbXBvbmVudFNJRCA9IGVudGl0eS5nZXRTY2VuZUdyYXBoKCkuY29tcG9uZW50U0lEO1xuICAgICAgY29uc3Qgc2tlbGV0YWwgPSBlbnRpdHkudHJ5VG9HZXRTa2VsZXRhbCgpO1xuICAgICAgY29uc3QgYmxlbmRTaGFwZSA9IGVudGl0eS50cnlUb0dldEJsZW5kU2hhcGUoKTtcbiAgICAgIHRhYmxlLnNldFJlY29yZChcbiAgICAgICAgYmFzZSArIGksXG4gICAgICAgIGNvbXBvbmVudFNJRCxcbiAgICAgICAgc2tlbGV0YWwgIT0gbnVsbCA/IHNrZWxldGFsLmNvbXBvbmVudFNJRCA6IElOVkFMSURfSUQsXG4gICAgICAgIGJsZW5kU2hhcGUgIT0gbnVsbCA/IGJsZW5kU2hhcGUuY29tcG9uZW50U0lEIDogSU5WQUxJRF9JRFxuICAgICAgKTtcbiAgICB9XG5cbiAgICByZXR1cm4gYmFzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWxlYXNlcyB0aGUgaW5zdGFuY2UgU0lEIHNsb3RzIHdoZW4gbm8gZW50aXR5IHVzZXMgdGhlIG1lc2ggYW55IG1vcmUuXG4gICAqL1xuICBmcmVlVW51c2VkSW5zdGFuY2VTaWRTbG90cygpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5fX2luc3RhbmNlU2lkQmFzZSA+PSAwICYmIHRoaXMuX19tZXNoLm1lc2hFbnRpdGllc0lubmVyLmxlbmd0aCA9PT0gMCkge1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlLmZyZWUodGhpcy5fX2luc3RhbmNlU2lkQmFzZSwgdGhpcy5fX2luc3RhbmNlU2lkQ291bnQpO1xuICAgICAgdGhpcy5fX2luc3RhbmNlU2lkQmFzZSA9IC0xO1xuICAgICAgdGhpcy5fX2luc3RhbmNlU2lkQ291bnQgPSAwO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBmaXJzdCBzdGFibGUgaW5zdGFuY2Ugc2xvdCBvZiB0aGlzIG1lc2ggKG11bHRpLWRyYXcpLlxuICAgKi9cbiAgZ2V0IGluc3RhbmNlU2lkQmFzZSgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9faW5zdGFuY2VTaWRCYXNlO1xuICB9XG5cbiAgLyoqXG4gICAqIFZpc2l0IHN0YW1wIG9mIHRoZSBwZXItcGFzcyBpbnN0YW5jZSBwcmVwYXNzIChtdWx0aS1kcmF3KS5cbiAgICovXG4gIGdldCByZW1hcFByZXBhc3NJZCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fcmVtYXBQcmVwYXNzSWQ7XG4gIH1cbiAgc2V0IHJlbWFwUHJlcGFzc0lkKGlkOiBudW1iZXIpIHtcbiAgICB0aGlzLl9fcmVtYXBQcmVwYXNzSWQgPSBpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBQYWNrcyB0aGUgaW5zdGFuY2UgdmFyaWF0aW9uIGRhdGEgb2YgdGhlIGluc3RhbmNlcyB0aGF0IHdlcmUgbm90IGN1bGxlZCBpbiBhIHJlbmRlciBwYXNzXG4gICAqIGludG8gdGhlIGZyb250IG9mIHRoZSB2YXJpYXRpb24gVkJPLCBzbyB0aGF0IGFuIGluc3RhbmNlZCBkcmF3IGNhbGwgcmVuZGVycyBvbmx5IHRoZW0uXG4gICAqIFRoZSBWQk8gaXMgcmV3cml0dGVuIG9ubHkgd2hlbiBpdHMgY29udGVudCBjaGFuZ2VzLlxuICAgKlxuICAgKiBJbnN0YW5jZXMgd2hvc2UgZW50aXRpZXMgYXJlIG5vdCBoYW5kbGVkIGJ5IHRoZSByZW5kZXIgcGFzcydzIGN1bGxpbmcga2VlcCBiZWluZyBkcmF3bi5cbiAgICpcbiAgICogQHBhcmFtIGN1bGxlZEVudGl0eVN0YW1wIC0gUGVyLUVudGl0eVVJRCBzdGFtcHMgd3JpdHRlbiBieSB0aGUgY3VsbGluZyBvZiB0aGUgcmVuZGVyIHBhc3NcbiAgICogICAgICAgICAgICAgICAgICAgICAgICAgICAgKHVuZGVmaW5lZDogZHJhdyBhbGwgdGhlIGluc3RhbmNlcylcbiAgICogQHBhcmFtIGN1bGxUaWNrIC0gVGhlIHN0YW1wIHZhbHVlIG9mIHRoZSBsYXRlc3QgY3VsbGluZyBvZiB0aGUgcmVuZGVyIHBhc3NcbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiB0aGUgaW5zdGFuY2VzIHRvIGRyYXdcbiAgICovXG4gIHBhY2tWaXNpYmxlSW5zdGFuY2VzVG9WYXJpYXRpb25WQk8oY3VsbGVkRW50aXR5U3RhbXA6IFVpbnQzMkFycmF5IHwgdW5kZWZpbmVkLCBjdWxsVGljazogbnVtYmVyKTogbnVtYmVyIHtcbiAgICBpZiAodGhpcy5pc0luc3RhbmNlU2lkVGV4dHVyZU1vZGUoKSkge1xuICAgICAgcmV0dXJuIHRoaXMucGFja1Zpc2libGVJbnN0YW5jZXNUb0luc3RhbmNlUmVtYXAoY3VsbGVkRW50aXR5U3RhbXAsIGN1bGxUaWNrKTtcbiAgICB9XG4gICAgY29uc3QgbWVzaCA9IHRoaXMuX19tZXNoO1xuICAgIGNvbnN0IGVudGl0eUluZm8gPSBtZXNoLl92YXJpYXRpb25FbnRpdHlJbmZvO1xuICAgIGNvbnN0IGVudGl0eVVJRHMgPSBtZXNoLl92YXJpYXRpb25FbnRpdHlVSURzO1xuICAgIGNvbnN0IHZib0NvbnRlbnQgPSB0aGlzLl9fdmFyaWF0aW9uVkJPQ29udGVudDtcbiAgICBjb25zdCBwYWNrZWQgPSB0aGlzLl9fcGFja2VkVmFyaWF0aW9uRW50aXR5SW5mbztcbiAgICBpZiAoXG4gICAgICBlbnRpdHlJbmZvID09PSB1bmRlZmluZWQgfHxcbiAgICAgIGVudGl0eVVJRHMgPT09IHVuZGVmaW5lZCB8fFxuICAgICAgdmJvQ29udGVudCA9PT0gdW5kZWZpbmVkIHx8XG4gICAgICBwYWNrZWQgPT09IHVuZGVmaW5lZCB8fFxuICAgICAgbWVzaC5fdmFyaWF0aW9uVkJPVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZFxuICAgICkge1xuICAgICAgcmV0dXJuIG1lc2gubWVzaEVudGl0aWVzSW5uZXIubGVuZ3RoO1xuICAgIH1cblxuICAgIC8vIEFsbCB0aGUgcHJpbWl0aXZlcyBvZiB0aGlzIG1lc2ggc2hhcmUgdGhlIHZhcmlhdGlvbiBWQk8sIHNvIGl0IGlzIHBhY2tlZCBvbmNlIHBlciBjdWxsaW5nIHJlc3VsdC5cbiAgICBpZiAoY3VsbGVkRW50aXR5U3RhbXAgPT09IHRoaXMuX192YXJpYXRpb25WQk9DdWxsZWRFbnRpdHlTdGFtcCAmJiBjdWxsVGljayA9PT0gdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxUaWNrKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX3ZhcmlhdGlvblZCT0luc3RhbmNlQ291bnQ7XG4gICAgfVxuICAgIHRoaXMuX192YXJpYXRpb25WQk9DdWxsZWRFbnRpdHlTdGFtcCA9IGN1bGxlZEVudGl0eVN0YW1wO1xuICAgIHRoaXMuX192YXJpYXRpb25WQk9DdWxsVGljayA9IGN1bGxUaWNrO1xuXG4gICAgY29uc3QgaW5zdGFuY2VOdW0gPSBlbnRpdHlVSURzLmxlbmd0aDtcbiAgICBsZXQgY291bnQgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgaW5zdGFuY2VOdW07IGkrKykge1xuICAgICAgaWYgKGN1bGxlZEVudGl0eVN0YW1wICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgY29uc3QgZW50aXR5VUlEID0gZW50aXR5VUlEc1tpXTtcbiAgICAgICAgaWYgKGVudGl0eVVJRCA8IGN1bGxlZEVudGl0eVN0YW1wLmxlbmd0aCAmJiBjdWxsZWRFbnRpdHlTdGFtcFtlbnRpdHlVSURdID09PSBjdWxsVGljaykge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBjb25zdCBzcmMgPSA0ICogaTtcbiAgICAgIGNvbnN0IGRzdCA9IDQgKiBjb3VudDtcbiAgICAgIHBhY2tlZFtkc3QgKyAwXSA9IGVudGl0eUluZm9bc3JjICsgMF07XG4gICAgICBwYWNrZWRbZHN0ICsgMV0gPSBlbnRpdHlJbmZvW3NyYyArIDFdO1xuICAgICAgcGFja2VkW2RzdCArIDJdID0gZW50aXR5SW5mb1tzcmMgKyAyXTtcbiAgICAgIHBhY2tlZFtkc3QgKyAzXSA9IGVudGl0eUluZm9bc3JjICsgM107XG4gICAgICBjb3VudCsrO1xuICAgIH1cblxuICAgIGNvbnN0IHBhY2tlZExlbmd0aCA9IDQgKiBjb3VudDtcbiAgICBsZXQgY2hhbmdlZCA9IGZhbHNlO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcGFja2VkTGVuZ3RoOyBpKyspIHtcbiAgICAgIGlmIChwYWNrZWRbaV0gIT09IHZib0NvbnRlbnRbaV0pIHtcbiAgICAgICAgY2hhbmdlZCA9IHRydWU7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoY2hhbmdlZCkge1xuICAgICAgY29uc3QgcGFja2VkRGF0YSA9IHBhY2tlZC5zdWJhcnJheSgwLCBwYWNrZWRMZW5ndGgpO1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS51cGRhdGVWZXJ0ZXhCdWZmZXJXaXRoVHlwZWRBcnJheShtZXNoLl92YXJpYXRpb25WQk9VaWQsIHBhY2tlZERhdGEpO1xuICAgICAgdmJvQ29udGVudC5zZXQocGFja2VkRGF0YSk7XG4gICAgfVxuICAgIHRoaXMuX192YXJpYXRpb25WQk9JbnN0YW5jZUNvdW50ID0gY291bnQ7XG5cbiAgICByZXR1cm4gY291bnQ7XG4gIH1cblxuICAvKipcbiAgICogUGFja3MgdGhlIHZpc2libGUgaW5zdGFuY2VzIGludG8gdGhlIGVuZ2luZS13aWRlIHJlbWFwIHRhYmxlIHNvIHRoYXQgdGhlIHNoYWRlciBjYW5cbiAgICogcmVzb2x2ZSBgaW5zdGFuY2VCYXNlICsgZ2xfSW5zdGFuY2VJRGAgdG8gYSBzdGFibGUgU0lEIHNsb3QuIE11bHRpLWRyYXcgb25seS5cbiAgICpcbiAgICogQHBhcmFtIGN1bGxlZEVudGl0eVN0YW1wIC0gUGVyLUVudGl0eVVJRCBzdGFtcHMgd3JpdHRlbiBieSB0aGUgcmVuZGVyIHBhc3MgY3VsbGluZ1xuICAgKiBAcGFyYW0gY3VsbFRpY2sgLSBUaGUgc3RhbXAgdmFsdWUgb2YgdGhlIGxhdGVzdCBjdWxsaW5nIG9mIHRoZSByZW5kZXIgcGFzc1xuICAgKiBAcmV0dXJucyBUaGUgbnVtYmVyIG9mIHZpc2libGUgaW5zdGFuY2VzXG4gICAqL1xuICBwYWNrVmlzaWJsZUluc3RhbmNlc1RvSW5zdGFuY2VSZW1hcChjdWxsZWRFbnRpdHlTdGFtcDogVWludDMyQXJyYXkgfCB1bmRlZmluZWQsIGN1bGxUaWNrOiBudW1iZXIpOiBudW1iZXIge1xuICAgIGNvbnN0IGVudGl0eVVJRHMgPSB0aGlzLl9fbWVzaC5fdmFyaWF0aW9uRW50aXR5VUlEcztcbiAgICBpZiAoZW50aXR5VUlEcyA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX21lc2gubWVzaEVudGl0aWVzSW5uZXIubGVuZ3RoO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2luc3RhbmNlU2lkQmFzZSA8IDApIHtcbiAgICAgIHRoaXMuZW5zdXJlSW5zdGFuY2VTaWRCYXNlKCk7XG4gICAgfVxuICAgIGlmIChjdWxsZWRFbnRpdHlTdGFtcCA9PT0gdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxlZEVudGl0eVN0YW1wICYmIGN1bGxUaWNrID09PSB0aGlzLl9fdmFyaWF0aW9uVkJPQ3VsbFRpY2spIHtcbiAgICAgIHJldHVybiB0aGlzLl9fdmFyaWF0aW9uVkJPSW5zdGFuY2VDb3VudDtcbiAgICB9XG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxlZEVudGl0eVN0YW1wID0gY3VsbGVkRW50aXR5U3RhbXA7XG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxUaWNrID0gY3VsbFRpY2s7XG5cbiAgICBjb25zdCB0YWJsZSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZTtcbiAgICBjb25zdCBiYXNlID0gdGhpcy5fX2luc3RhbmNlU2lkQmFzZTtcbiAgICBjb25zdCBpbnN0YW5jZU51bSA9IGVudGl0eVVJRHMubGVuZ3RoO1xuICAgIGxldCBjb3VudCA9IDA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbnN0YW5jZU51bTsgaSsrKSB7XG4gICAgICBpZiAoY3VsbGVkRW50aXR5U3RhbXAgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBjb25zdCBlbnRpdHlVSUQgPSBlbnRpdHlVSURzW2ldO1xuICAgICAgICBpZiAoZW50aXR5VUlEIDwgY3VsbGVkRW50aXR5U3RhbXAubGVuZ3RoICYmIGN1bGxlZEVudGl0eVN0YW1wW2VudGl0eVVJRF0gPT09IGN1bGxUaWNrKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHRhYmxlLnNldFJlbWFwKGJhc2UgKyBjb3VudCwgaSk7XG4gICAgICBjb3VudCsrO1xuICAgIH1cbiAgICB0aGlzLl9fdmFyaWF0aW9uVkJPSW5zdGFuY2VDb3VudCA9IGNvdW50O1xuXG4gICAgcmV0dXJuIGNvdW50O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIFZBTyBvZiB0aGUgcHJpbWl0aXZlIGF0IHRoZSBzcGVjaWZpZWQgaW5kZXguXG4gICAqL1xuICBnZXRWYW9VaWQoaW5kZXg6IEluZGV4KTogQ0dBUElSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX192YW9VaWRzW2luZGV4XTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBWQU8gKFZlcnRleCBBcnJheSBPYmplY3QpIGZvciBhbGwgcHJpbWl0aXZlcyBpbiB0aGlzIG1lc2guXG4gICAqL1xuICB1cGRhdGVWQU8oKTogdm9pZCB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHByaW1pdGl2ZXMgPSB0aGlzLl9fbWVzaC5wcmltaXRpdmVzO1xuXG4gICAgLy8gY3JlYXRlIGFuZCB1cGRhdGUgVkFPXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzW2ldO1xuICAgICAgY29uc3QgbXVsdGlEcmF3R3JvdXAgPSBwcmltaXRpdmUuX211bHRpRHJhd0dyb3VwO1xuICAgICAgaWYgKG11bHRpRHJhd0dyb3VwPy52ZXJ0ZXhIYW5kbGVzICE9IG51bGwpIHtcbiAgICAgICAgLy8gQWxsIG1lbWJlcnMgb2YgYSBtdWx0aS1kcmF3IGdyb3VwIHNoYXJlIHRoZSBncm91cCBWQU8uXG4gICAgICAgIHRoaXMuX192YW9VaWRzW2ldID0gbXVsdGlEcmF3R3JvdXAudmVydGV4SGFuZGxlcy52YW9IYW5kbGU7XG4gICAgICAgIHRoaXMuX19tdWx0aURyYXdWYW9JbmRpY2VzLmFkZChpKTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCB2ZXJ0ZXhIYW5kbGVzID0gcHJpbWl0aXZlLnZlcnRleEhhbmRsZXMgYXMgVmVydGV4SGFuZGxlcztcbiAgICAgIGlmIChJcy51bmRlZmluZWQodmVydGV4SGFuZGxlcykpIHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybignTmVlZCB0byBjcmVhdGUgM0RBUElWZXJ0ZXhEYXRhIGJlZm9yZSB1cGRhdGUgVkFPJyk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAoXG4gICAgICAgIE51bWJlci5pc05hTih0aGlzLl9fdmFvVWlkc1tpXSkgfHxcbiAgICAgICAgdGhpcy5fX3Zhb1VpZHNbaV0gPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkIHx8XG4gICAgICAgIHZlcnRleEhhbmRsZXMudmFvSGFuZGxlID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZFxuICAgICAgKSB7XG4gICAgICAgIHRoaXMuX192YW9VaWRzW2ldID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVmVydGV4QXJyYXkoKSE7XG4gICAgICAgIHZlcnRleEhhbmRsZXMudmFvSGFuZGxlID0gdGhpcy5fX3Zhb1VpZHNbaV07XG4gICAgICB9XG5cbiAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFZlcnRleERhdGFUb1BpcGVsaW5lKHZlcnRleEhhbmRsZXMsIHByaW1pdGl2ZSwgdGhpcy5fX21lc2guX3ZhcmlhdGlvblZCT1VpZCk7XG4gICAgfVxuXG4gICAgLy8gcmVtb3ZlIHVzZWxlc3MgVkFPLiBHcm91cCBWQU9zIGFyZSBvd25lZCBieSB0aGUgTXVsdGlEcmF3UmVwb3NpdG9yeSBhbmQgbXVzdCBub3QgYmUgZGVsZXRlZCBoZXJlLlxuICAgIGNvbnN0IG11bHRpRHJhd1JlcG9zaXRvcnkgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRNdWx0aURyYXdSZXBvc2l0b3J5KHRoaXMuX19lbmdpbmUpO1xuICAgIGNvbnN0IHJlbW92ZWRIYW5kbGVzID0gbmV3IFNldDxDR0FQSVJlc291cmNlSGFuZGxlPigpO1xuICAgIGZvciAobGV0IGkgPSBwcmltaXRpdmVzLmxlbmd0aDsgaSA8IHRoaXMuX192YW9VaWRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCB2YW9VaWQgPSB0aGlzLl9fdmFvVWlkc1tpXTtcbiAgICAgIGlmICh2YW9VaWQgJiYgIW11bHRpRHJhd1JlcG9zaXRvcnkuaGFzVmFvSGFuZGxlKHZhb1VpZCkpIHtcbiAgICAgICAgaWYgKCFyZW1vdmVkSGFuZGxlcy5oYXModmFvVWlkKSkge1xuICAgICAgICAgIHJlbW92ZWRIYW5kbGVzLmFkZCh2YW9VaWQpO1xuICAgICAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmRlbGV0ZVZlcnRleEFycmF5KHZhb1VpZCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHRoaXMuX192YW9VaWRzW2ldID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgYWxsIFZBTyAoVmVydGV4IEFycmF5IE9iamVjdCkgcmVzb3VyY2VzIGZvciB0aGlzIG1lc2guXG4gICAqIEdyb3VwIFZBT3MgYXJlIG93bmVkIGJ5IHRoZSBNdWx0aURyYXdSZXBvc2l0b3J5IGFuZCBhcmUgc2tpcHBlZC5cbiAgICovXG4gIGRlbGV0ZVZBTygpOiB2b2lkIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgbXVsdGlEcmF3UmVwb3NpdG9yeSA9IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldE11bHRpRHJhd1JlcG9zaXRvcnkodGhpcy5fX2VuZ2luZSk7XG4gICAgY29uc3QgZGVsZXRlZEhhbmRsZXMgPSBuZXcgU2V0PENHQVBJUmVzb3VyY2VIYW5kbGU+KCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLl9fdmFvVWlkcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgdmFvVWlkID0gdGhpcy5fX3Zhb1VpZHNbaV07XG4gICAgICBpZiAodmFvVWlkICYmICFkZWxldGVkSGFuZGxlcy5oYXModmFvVWlkKSAmJiAhbXVsdGlEcmF3UmVwb3NpdG9yeS5oYXNWYW9IYW5kbGUodmFvVWlkKSkge1xuICAgICAgICBkZWxldGVkSGFuZGxlcy5hZGQodmFvVWlkKTtcbiAgICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVmVydGV4QXJyYXkodmFvVWlkKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX192YW9VaWRzW2ldID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgfVxuICAgIHRoaXMuX19tdWx0aURyYXdWYW9JbmRpY2VzLmNsZWFyKCk7XG4gIH1cblxuICAvKipcbiAgICogQ2xlYXJzIHRoZSBWQU8gZW50cmllcyB0aGF0IHBvaW50IGF0IG11bHRpLWRyYXcgZ3JvdXAgVkFPcy4gVGhlIGdyb3VwcyBvd24gdGhvc2VcbiAgICogVkFPcyBhbmQgZGVsZXRlIHRoZW0sIHNvIHRoZSBtZXNoIG11c3QgZm9yZ2V0IHRoZW0gYmVmb3JlIHRoZSBncm91cCBpcyByZWxlYXNlZC5cbiAgICovXG4gIGNsZWFyTXVsdGlEcmF3VmFvVWlkcygpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IGluZGV4IG9mIHRoaXMuX19tdWx0aURyYXdWYW9JbmRpY2VzKSB7XG4gICAgICBpZiAoaW5kZXggPCB0aGlzLl9fdmFvVWlkcy5sZW5ndGgpIHtcbiAgICAgICAgdGhpcy5fX3Zhb1VpZHNbaW5kZXhdID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19tdWx0aURyYXdWYW9JbmRpY2VzLmNsZWFyKCk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHFCQUFxQjtBQUU5QixTQUFTLFVBQVU7QUFDbkIsU0FBUyxjQUFjO0FBQ3ZCLFNBQVMsK0JBQW1EO0FBY3JELElBQU0scUJBQU4sTUFBeUI7QUFBQSxFQXFCOUIsWUFBWSxRQUFnQixNQUFZO0FBbEJ4QyxTQUFRQSxLQUFtQyxDQUFDO0FBRTVDO0FBQUEsU0FBUUMsS0FBb0Msb0JBQUksSUFBSTtBQU1wRDtBQUFBLFNBQVFDLEtBQThCO0FBR3RDLFNBQVFDLEtBQXlCO0FBRWpDO0FBQUEsU0FBUUMsS0FBb0I7QUFDNUIsU0FBUUMsS0FBcUI7QUFFN0I7QUFBQSxTQUFRQyxLQUFtQjtBQUd6QixTQUFLQyxJQUFXO0FBQ2hCLFNBQUtDLEtBQVM7QUFBQSxFQUNoQjtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS0EsMkJBQW9DO0FBQ2xDLFFBQUksQ0FBQyxLQUFLRCxFQUFTLE9BQU8sb0JBQW9CO0FBQzVDLGFBQU87QUFBQSxJQUNUO0FBQ0EsUUFBSSxLQUFLQSxFQUFTLFlBQVkseUJBQXlCLGNBQWMsUUFBUTtBQUMzRSxhQUFPO0FBQUEsSUFDVDtBQUNBLFVBQU0sMEJBQTBCLEtBQUtBLEVBQVM7QUFDOUMsVUFBTSxNQUFNLHdCQUF3QjtBQUNwQyxXQUFPLE9BQU8sUUFBUSxJQUFJLGVBQWUsUUFBUSx3QkFBd0IsaUJBQWlCO0FBQUEsRUFDNUY7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEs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Q0FBUTtBQUN4RixVQUFNLGlCQUFpQixvQkFBSSxJQUF5QjtBQUNwRCxhQUFTLElBQUksR0FBRyxJQUFJLEtBQUtQLEdBQVUsUUFBUSxLQUFLO0FBQzlDLFlBQU0sU0FBUyxLQUFLQSxHQUFVLENBQUM7QUFDL0IsVUFBSSxVQUFVLENBQUMsZUFBZSxJQUFJLE1BQU0sS0FBSyxDQUFDLG9CQUFvQixhQUFhLE1BQU0sR0FBRztBQUN0Rix1QkFBZSxJQUFJLE1BQU07QUFDekIsZ0NBQXdCLGtCQUFrQixNQUFNO0FBQUEsTUFDbEQ7QUFDQSxXQUFLQSxHQUFVLENBQUMsSUFBSSx3QkFBd0I7QUFBQSxJQUM5QztBQUNBLFNBQUtDLEdBQXNCLE1BQU07QUFBQSxFQUNuQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSx3QkFBOEI7QUFDNUIsZUFBVyxTQUFTLEtBQUtBLElBQXVCO0FBQzlDLFVBQUksUUFBUSxLQUFLRCxHQUFVLFFBQVE7QUFDakMsYUFBS0EsR0FBVSxLQUFLLElBQUksd0JBQXdCO0FBQUEsTUFDbEQ7QUFBQSxJQUNGO0FBQ0EsU0FBS0MsR0FBc0IsTUFBTTtBQUFBLEVBQ25DO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fdmFvVWlkcyIsICJfX211bHRpRHJhd1Zhb0luZGljZXMiLCAiX192YXJpYXRpb25WQk9JbnN0YW5jZUNvdW50IiwgIl9fdmFyaWF0aW9uVkJPQ3VsbFRpY2siLCAiX19pbnN0YW5jZVNpZEJhc2UiLCAiX19pbnN0YW5jZVNpZENvdW50IiwgIl9fcmVtYXBQcmVwYXNzSWQiLCAiX19lbmdpbmUiLCAiX19tZXNoIiwgIl9fdmFyaWF0aW9uVkJPQ29udGVudCIsICJfX3BhY2tlZFZhcmlhdGlvbkVudGl0eUluZm8iLCAiX192YXJpYXRpb25WQk9DdWxsZWRFbnRpdHlTdGFtcCJdCn0K
