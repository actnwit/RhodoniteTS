// src/foundation/geometry/Mesh.ts
import { BufferUse } from "../definitions/BufferUse.js";
import { ComponentType } from "../definitions/ComponentType.js";
import { CompositionType } from "../definitions/CompositionType.js";
import { PrimitiveMode } from "../definitions/PrimitiveMode.js";
import { ProcessApproach } from "../definitions/ProcessApproach.js";
import { VertexAttribute } from "../definitions/VertexAttribute.js";
import { AABB } from "../math/AABB.js";
import { MutableVector3 } from "../math/MutableVector3.js";
import { Vector3 } from "../math/Vector3.js";
import { Is } from "../misc/Is.js";
import { Logger } from "../misc/Logger.js";
import { CGAPIResourceRepository } from "../renderer/CGAPIResourceRepository.js";
import {
  isBlendWithoutZWrite,
  isBlendWithZWrite,
  isOpaque,
  isTranslucent
} from "./types/GeometryTypes.js";
var _Mesh = class _Mesh {
  /**
   * Constructor
   */
  constructor(engine) {
    this.Mk = [];
    this.dl = [];
    this.el = [];
    this.fl = [];
    this.gl = [];
    this.vl = [];
    this.al = new AABB();
    this.Ok = [];
    /** Indices of __vaoUids that refer to a MultiDrawRepository-owned group VAO. */
    this.Xk = /* @__PURE__ */ new Set();
    this.Pk = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    /** Whether the mesh has instances (see `_isGpuCullable`). */
    this.kl = false;
    /** Whether an instance has a skeletal component (see `_needsComputeDeformation`). */
    this.Zk = false;
    /** Whether an instance has a blend shape component (see `_needsComputeDeformation`). */
    this.ll = false;
    /** Cache of `_isComputeDeformable`, valid for the primitive count, position update count and skeletal flag below. */
    this.hl = false;
    this.ml = -1;
    this.nl = -1;
    this.ol = false;
    /** Number of the instances packed at the front of the variation VBO. */
    this.Uk = 0;
    this.Wk = -1;
    /** Stable slot range in the engine-wide instance SID table (WebGL multi-draw). */
    this.Qk = -1;
    this._k = 0;
    /** Id of the last culling pass that visited this mesh in the per-pass instance prepass. */
    this.pl = -1;
    this.ql = 0;
    this.rl = 0;
    this.Nk = [];
    /**
     * True when the set of entities that share this mesh changed. The variation data (the instance
     * identities written to the VBO, or the instance SID table in multi-draw mode) then has to be
     * rebuilt, otherwise a draw whose instance count follows `meshEntitiesInner` reads past the end
     * of the buffer. `isSetUpDone` reports false until the next Load stage rebuilds it.
     */
    this.$k = false;
    /**
     * Specification of when calculate the tangent of a vertex to apply Normal texture (for pbr/MToon shader)
     * 0: Not calculate tangent (not apply normal texture)
     * 1: (default) Use original tangent in a vertex, if a vertex has tangent attribute. If a vertex does not have it, calculate a tangent in a shader.
     * 2: Use original tangent in a vertex, if a vertex has tangent attribute. If a vertex does not have it, precalculate a tangent in the javascript.
     * 3: Calculate all tangent in a shader.
     * 4: Precalculate all tangent in the javascript
     */
    this.tangentCalculationMode = 1;
    this.sl = false;
    this.Rk = 0;
    this.c = engine;
    this.jl = ++_Mesh.ul;
  }
  /**
   * A version incremented whenever the primitive positions of any mesh are updated (see
   * `primitivePositionUpdateCount`), so that caches of the local bounding boxes can be revalidated cheaply.
   * @internal
   */
  static get _primitivePositionUpdateVersion() {
    return _Mesh.tl;
  }
  ///
  ///
  /// Public Members
  ///
  ///
  /**
   * Gets the VAO (Vertex Array Object) UID for the specified index.
   * @param index - The index of the primitive
   * @returns The VAO resource handle
   */
  getVaoUids(index) {
    return this.Ok[index];
  }
  /**
   * Gets the VAO (Vertex Array Object) UID for the specified primitive UID.
   * @param primitiveUid - The UID of the primitive
   * @returns The VAO resource handle
   */
  getVaoUidsByPrimitiveUid(primitiveUid) {
    const index = this.Mk.findIndex((primitive) => primitive.primitiveUid === primitiveUid);
    return this.Ok[index];
  }
  /**
   * Gets the inner mesh entities that belong to this mesh.
   * @returns Array of mesh entities
   */
  get meshEntitiesInner() {
    return this.Nk;
  }
  /**
   * The number of instances whose identities are in the variation data (the instance data the GPU
   * reads). A draw has to use this instead of `meshEntitiesInner.length`: an entity that joined
   * the mesh after the last Load stage is not in the variation data yet, so drawing it would read
   * past the end of the instance buffer.
   * @internal
   */
  get _variationInstanceCount() {
    if (this.Sk == null) {
      return this.Nk.length;
    }
    return this.Sk.length / 4;
  }
  /**
   * Registers this mesh as belonging to a mesh component.
   * @param meshComponent - The mesh component that owns this mesh
   * @internal
   */
  _belongToMeshComponent(meshComponent) {
    this.Nk.push(meshComponent.entity);
    this.$k = true;
    if (this.Tk()) {
      this.c.webglResourceRepository.getMultiDrawRepository(this.c).markDirtyForMesh(this);
    }
  }
  /**
   * Removes the association with a mesh component.
   * @param meshComponent - The mesh component to remove
   * @internal
   */
  _removeMeshComponent(meshComponent) {
    var _a;
    const entity = meshComponent.entity;
    this.Nk = this.Nk.filter((belongToEntity) => belongToEntity !== entity);
    this.$k = true;
    for (const belongToEntity of this.Nk) {
      (_a = belongToEntity.tryToGetMeshRenderer()) == null ? void 0 : _a.markNeedsLoad();
    }
    if (this.Tk()) {
      this.c.webglResourceRepository.getMultiDrawRepository(this.c).markDirtyForMesh(this);
    }
  }
  /**
   * Adds primitive.
   * @param primitive The primitive object.
   */
  addPrimitive(primitive) {
    primitive._belongToMesh(this);
    if (this.Tk()) {
      this.c.webglResourceRepository.getMultiDrawRepository(this.c).markDirtyForMesh(this);
    }
    if (isOpaque(primitive)) {
      this.dl.push(primitive);
    } else if (isTranslucent(primitive)) {
      this.el.push(primitive);
    } else if (isBlendWithZWrite(primitive)) {
      this.fl.push(primitive);
    } else if (isBlendWithoutZWrite(primitive)) {
      this.gl.push(primitive);
    }
    this.Il(
      this.dl.concat(this.el).concat(this.fl).concat(this.gl)
    );
  }
  /**
   * Sets the array of primitives for this mesh.
   * @param primitives - Array of primitives to set
   * @private
   */
  Il(primitives) {
    this.Mk = primitives;
  }
  /**
   * Checks if this mesh has opaque primitives.
   * @returns True if opaque primitives exist, false otherwise
   */
  isExistOpaque() {
    return this.dl.length > 0;
  }
  /**
   * Checks if this mesh has translucent primitives.
   * @returns True if translucent primitives exist, false otherwise
   */
  isExistTranslucent() {
    return this.el.length > 0;
  }
  /**
   * Checks if this mesh has blend-with-z-write primitives.
   * @returns True if blend-with-z-write primitives exist, false otherwise
   */
  isExistBlendWithZWrite() {
    return this.fl.length > 0;
  }
  /**
   * Checks if this mesh has blend-without-z-write primitives.
   * @returns True if blend-without-z-write primitives exist, false otherwise
   */
  isExistBlendWithoutZWrite() {
    return this.gl.length > 0;
  }
  /**
   * Gets the primitive at the specified index.
   * @param i - The index of the primitive to retrieve
   * @returns The primitive at the specified index
   */
  getPrimitiveAt(i) {
    return this.Mk[i];
  }
  /**
   * Gets the total number of primitives in this mesh.
   * @returns The number of primitives
   */
  getPrimitiveNumber() {
    return this.Mk.length;
  }
  /**
   * Whether the WebGL instance SID texture path (multi-draw) is active for this mesh.
   */
  Tk() {
    if (!this.c.config.isMultiDrawEnabled) {
      return false;
    }
    if (this.c.engineState.currentProcessApproach !== ProcessApproach.WebGL2) {
      return false;
    }
    const webglResourceRepository = this.c.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    return glw != null && glw.webgl2ExtMD != null && webglResourceRepository.instanceSidTable.isSupported;
  }
  /**
   * Ensures that this mesh owns a contiguous range of stable instance slots in the
   * engine-wide instance SID table and writes the instance identity records.
   * @returns The first stable slot index (instanceBase).
   * @internal
   */
  _ensureInstanceSidBase() {
    const count = this.Nk.length;
    const table = this.c.webglResourceRepository.instanceSidTable;
    let base = this.Qk;
    if (base < 0 || this._k !== count) {
      if (base >= 0) {
        table.free(base, this._k);
      }
      base = table.allocate(count);
      this.Qk = base;
      this._k = count;
      table.writeIdentityRemap(base, count);
    }
    const INVALID_ID = 4294967295;
    for (let i = 0; i < count; i++) {
      const entity = this.Nk[i];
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
   * Gets the first stable instance slot of this mesh (WebGL multi-draw).
   * @internal
   */
  get _instanceSidBase() {
    return this.Qk;
  }
  /**
   * Visit stamp of the per-pass instance prepass (WebGL multi-draw).
   * @internal
   */
  get _remapPrepassId() {
    return this.pl;
  }
  set _remapPrepassId(id) {
    this.pl = id;
  }
  /**
   * Updates the variation VBO (Vertex Buffer Object) for instancing.
   * @returns True if updated, false if not changed (not dirty)
   * @internal
   */
  updateVariationVBO() {
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    if (this.Pk !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      cgApiResourceRepository.deleteVertexBuffer(this.Pk);
    }
    const INVALID_ID = 4294967295;
    const instanceNum = this.Nk.length;
    const entityInfo = new Uint32Array(instanceNum * 4);
    const entityUIDs = new Int32Array(instanceNum);
    let hasSkeletalInstance = false;
    let hasBlendShapeInstance = false;
    for (let i = 0; i < instanceNum; i++) {
      entityUIDs[i] = this.Nk[i].entityUID;
      entityInfo[4 * i + 0] = this.Nk[i].getSceneGraph().componentSID;
      const skeletal = this.Nk[i].tryToGetSkeletal();
      if (skeletal != null) {
        entityInfo[4 * i + 1] = skeletal.componentSID;
      } else {
        entityInfo[4 * i + 1] = INVALID_ID;
      }
      const blendShape = this.Nk[i].tryToGetBlendShape();
      if (blendShape != null) {
        entityInfo[4 * i + 2] = blendShape.componentSID;
      } else {
        entityInfo[4 * i + 2] = INVALID_ID;
      }
      hasSkeletalInstance || (hasSkeletalInstance = skeletal != null);
      hasBlendShapeInstance || (hasBlendShapeInstance = blendShape != null);
    }
    this.kl = instanceNum > 0;
    this.Zk = hasSkeletalInstance;
    this.ll = hasBlendShapeInstance;
    if (this.Tk()) {
      this.Pk = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      this.Sk = entityInfo;
      this.Yk = entityUIDs;
      this.bl = void 0;
      this.cl = void 0;
      this.Uk = instanceNum;
      this.Vk = void 0;
      this.Wk = -1;
      this.$k = false;
      this._ensureInstanceSidBase();
      return true;
    }
    this.Pk = cgApiResourceRepository.createVertexBufferFromTypedArray(entityInfo);
    this.Sk = entityInfo;
    this.Yk = entityUIDs;
    this.bl = entityInfo.slice();
    this.cl = new Uint32Array(entityInfo.length);
    this.Uk = instanceNum;
    this.Vk = void 0;
    this.Wk = -1;
    this.$k = false;
    return true;
  }
  /**
   * Packs the instance variation data of the instances that were not culled in a render pass
   * into the front of the variation VBO, so that an instanced draw call renders only them.
   * The VBO is rewritten only when its content changes. WebGL only.
   *
   * Instances whose entities are not handled by the render pass's culling keep being drawn.
   *
   * @param culledEntityStamp - Per-EntityUID stamps written by the culling of the render pass
   *                            (undefined: draw all the instances)
   * @param cullTick - The stamp value of the latest culling of the render pass
   * @returns The number of the instances to draw
   * @internal
   */
  _packVisibleInstancesToVariationVBO(culledEntityStamp, cullTick) {
    if (this.Tk()) {
      return this._packVisibleInstancesToInstanceRemap(culledEntityStamp, cullTick);
    }
    const entityInfo = this.Sk;
    const entityUIDs = this.Yk;
    const vboContent = this.bl;
    const packed = this.cl;
    if (entityInfo === void 0 || entityUIDs === void 0 || vboContent === void 0 || packed === void 0 || this.Pk === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      return this.Nk.length;
    }
    if (culledEntityStamp === this.Vk && cullTick === this.Wk) {
      return this.Uk;
    }
    this.Vk = culledEntityStamp;
    this.Wk = cullTick;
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
      this.c.webglResourceRepository.updateVertexBufferWithTypedArray(this.Pk, packedData);
      vboContent.set(packedData);
    }
    this.Uk = count;
    return count;
  }
  /**
   * Packs the visible instances into the engine-wide remap table so that the shader can
   * resolve `instanceBase + gl_InstanceID` to a stable SID slot. WebGL multi-draw only.
   *
   * @param culledEntityStamp - Per-EntityUID stamps written by the render pass culling
   * @param cullTick - The stamp value of the latest culling of the render pass
   * @returns The number of visible instances
   * @internal
   */
  _packVisibleInstancesToInstanceRemap(culledEntityStamp, cullTick) {
    const entityUIDs = this.Yk;
    if (entityUIDs === void 0) {
      return this.Nk.length;
    }
    if (this.Qk < 0) {
      this._ensureInstanceSidBase();
    }
    if (culledEntityStamp === this.Vk && cullTick === this.Wk) {
      return this.Uk;
    }
    this.Vk = culledEntityStamp;
    this.Wk = cullTick;
    const table = this.c.webglResourceRepository.instanceSidTable;
    const base = this.Qk;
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
    this.Uk = count;
    return count;
  }
  ///
  /// Public WebGL-related Methods
  ///
  /**
   * Deletes the variation VBO (Vertex Buffer Object).
   * @returns True if updated, false if not changed (not dirty)
   * @internal
   */
  deleteVariationVBO() {
    const webglResourceRepository = this.c.webglResourceRepository;
    if (this.Pk !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteVertexBuffer(this.Pk);
      this.Pk = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      this.Sk = void 0;
      this.Yk = void 0;
      this.bl = void 0;
      this.cl = void 0;
      return true;
    }
    return false;
  }
  /**
   * Updates the VAO (Vertex Array Object) for all primitives in this mesh.
   */
  updateVAO() {
    const webglResourceRepository = this.c.webglResourceRepository;
    if (webglResourceRepository == null) {
      return;
    }
    for (let i = 0; i < this.Mk.length; i++) {
      const primitive = this.Mk[i];
      const multiDrawGroup = primitive._multiDrawGroup;
      if ((multiDrawGroup == null ? void 0 : multiDrawGroup.vertexHandles) != null) {
        this.Ok[i] = multiDrawGroup.vertexHandles.vaoHandle;
        this.Xk.add(i);
        continue;
      }
      const vertexHandles = primitive.vertexHandles;
      if (Is.undefined(vertexHandles)) {
        Logger.default.warn("Need to create 3DAPIVertexData before update VAO");
        continue;
      }
      if (Number.isNaN(this.Ok[i]) || this.Ok[i] === CGAPIResourceRepository.InvalidCGAPIResourceUid || vertexHandles.vaoHandle === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.Ok[i] = webglResourceRepository.createVertexArray();
        vertexHandles.vaoHandle = this.Ok[i];
      }
      webglResourceRepository.setVertexDataToPipeline(vertexHandles, primitive, this.Pk);
    }
    const multiDrawRepository = webglResourceRepository.getMultiDrawRepository(this.c);
    const removedHandles = /* @__PURE__ */ new Set();
    for (let i = this.Mk.length; i < this.Ok.length; i++) {
      const vaoUid = this.Ok[i];
      if (vaoUid && !multiDrawRepository.hasVaoHandle(vaoUid)) {
        if (!removedHandles.has(vaoUid)) {
          removedHandles.add(vaoUid);
          webglResourceRepository.deleteVertexArray(vaoUid);
        }
      }
      this.Ok[i] = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }
  /**
   * Deletes all VAO (Vertex Array Object) resources for this mesh.
   * Group VAOs are owned by the MultiDrawRepository and are skipped.
   */
  deleteVAO() {
    const webglResourceRepository = this.c.webglResourceRepository;
    if (webglResourceRepository == null) {
      this.Ok.length = 0;
      this.Xk.clear();
      return;
    }
    const multiDrawRepository = webglResourceRepository.getMultiDrawRepository(this.c);
    const deletedHandles = /* @__PURE__ */ new Set();
    for (let i = 0; i < this.Ok.length; i++) {
      const vaoUid = this.Ok[i];
      if (vaoUid && !deletedHandles.has(vaoUid) && !multiDrawRepository.hasVaoHandle(vaoUid)) {
        deletedHandles.add(vaoUid);
        webglResourceRepository.deleteVertexArray(vaoUid);
      }
      this.Ok[i] = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
    this.Xk.clear();
  }
  /**
   * Clears the VAO entries that point at multi-draw group VAOs. The groups own those
   * VAOs and delete them, so the mesh must forget them before the group is released.
   * @internal
   */
  _clearMultiDrawVaoUids() {
    for (const index of this.Xk) {
      if (index < this.Ok.length) {
        this.Ok[index] = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
    }
    this.Xk.clear();
  }
  /**
   * Performs ray casting against this mesh to find intersection points.
   * @param srcPointInLocal - The ray origin point in local space
   * @param directionInLocal - The ray direction in local space
   * @param dotThreshold - The dot product threshold for back-face culling (default: 0)
   * @returns Ray casting result with intersection information
   */
  castRay(srcPointInLocal, directionInLocal, dotThreshold = 0) {
    var _a;
    let finalShortestIntersectedPosVec3;
    let finalShortestT = Number.MAX_VALUE;
    let u = 0;
    let v = 0;
    for (const primitive of this.Mk) {
      const result = primitive.castRay(
        srcPointInLocal,
        directionInLocal,
        true,
        true,
        dotThreshold,
        this.sl
      );
      if (Is.defined(result.data) && ((_a = result.data) == null ? void 0 : _a.t) < finalShortestT) {
        finalShortestT = result.data.t;
        finalShortestIntersectedPosVec3 = result.data.position;
        u = result.data.u;
        v = result.data.v;
      }
    }
    if (Is.defined(finalShortestIntersectedPosVec3)) {
      return {
        result: true,
        data: {
          t: finalShortestT,
          u,
          v,
          position: finalShortestIntersectedPosVec3
        }
      };
    }
    return {
      result: false
    };
  }
  ///
  ///
  /// Accessors
  ///
  ///
  /**
   * Gets the array of primitives in this mesh.
   * @returns Array of primitives
   */
  get primitives() {
    return this.Mk;
  }
  /**
   * Gets the unique identifier for this mesh.
   * @returns The mesh UID
   */
  get meshUID() {
    return this.jl;
  }
  /**
   * Gets the variation VBO UID for internal use.
   * @returns The variation VBO resource handle
   * @internal
   */
  get _variationVBOUid() {
    return this.Pk;
  }
  /**
   * The instance variation data of the instances, as written to the variation VBO by `updateVariationVBO`:
   * `[sceneGraphSID, skeletalSID, blendShapeSID, 0]` per instance, in the order of `meshEntitiesInner`.
   * @internal
   */
  get _variationEntityInfo() {
    return this.Sk;
  }
  /**
   * Whether the instances of this mesh can be culled on the GPU (WebGPU GPU culling).
   * The bounding boxes of the deformed instances (skinning, blend shapes) depend on the deformation: they are culled on
   * the GPU only when their vertices are deformed by the compute shader (`Config.isComputeSkinningEnabled` and
   * `_isComputeDeformable`), which computes their bounding boxes. Otherwise they are culled on the CPU.
   * Updated by `updateVariationVBO`.
   * @internal
   */
  get _isGpuCullable() {
    if (!this.kl) {
      return false;
    }
    if (!this._needsComputeDeformation) {
      return true;
    }
    return this.c.config.isComputeSkinningEnabled && this._isComputeDeformable;
  }
  /**
   * Whether the vertices of the instances are deformed when drawn: an instance has a skeletal component, or a blend
   * shape component while a primitive has morph targets. Updated by `updateVariationVBO`.
   * @internal
   */
  get _needsComputeDeformation() {
    if (this.Zk) {
      return true;
    }
    if (!this.ll) {
      return false;
    }
    for (let i = 0; i < this.Mk.length; i++) {
      if (this.Mk[i].targets.length > 0) {
        return true;
      }
    }
    return false;
  }
  /**
   * Whether the compute shader of the WebGPU GPU culling can deform the vertices of this mesh like the vertex shaders
   * do (processGeometry): every primitive has a POSITION attribute, plus JOINTS_0 and WEIGHTS_0 when an instance is
   * skinned, and every morph target has a POSITION attribute.
   * @internal
   */
  get _isComputeDeformable() {
    if (this.ml === this.Mk.length && this.nl === this.Rk && this.ol === this.Zk) {
      return this.hl;
    }
    this.ml = this.Mk.length;
    this.nl = this.Rk;
    this.ol = this.Zk;
    this.hl = this.Jl();
    return this.hl;
  }
  Jl() {
    if (this.Mk.length === 0) {
      return false;
    }
    const hasAttribute = (semantics, name) => semantics.some((s) => s.split(".")[0] === name);
    for (const primitive of this.Mk) {
      const semantics = primitive.attributeSemantics;
      if (!hasAttribute(semantics, "POSITION")) {
        return false;
      }
      if (this.Zk && (!hasAttribute(semantics, "JOINTS_0") || !hasAttribute(semantics, "WEIGHTS_0"))) {
        return false;
      }
      for (const target of primitive.targets) {
        let hasPosition = false;
        for (const semantic of target.keys()) {
          if (semantic.split(".")[0] === "POSITION") {
            hasPosition = true;
          }
        }
        if (!hasPosition) {
          return false;
        }
      }
    }
    return true;
  }
  /**
   * Called when primitive position data is updated.
   * Updates the position update counter and moves related entities to Load stage.
   * @internal
   */
  _onPrimitivePositionUpdated() {
    this.Rk++;
    _Mesh.tl++;
    for (const entity of this.Nk) {
      entity.getMeshRenderer().markNeedsLoad();
    }
  }
  /**
   * Gets the primitive position update count.
   * @returns The number of times primitive positions have been updated
   */
  get primitivePositionUpdateCount() {
    return this.Rk;
  }
  /**
   * Gets AABB in local space.
   */
  get AABB() {
    if (this.Rk !== this.ql) {
      this.al.initialize();
      this.ql = this.Rk;
    }
    if (this.al.isVanilla()) {
      for (const primitive of this.Mk) {
        this.al.mergeAABB(primitive.AABB);
      }
    }
    return this.al;
  }
  ///
  ///
  // Friend Members
  ///
  ///
  ///
  ///
  /// Private Members
  ///
  ///
  /**
   * Calculates morph target primitives by blending vertex attributes.
   * @private
   */
  Nl() {
    for (let i = 0; i < this.Mk.length; i++) {
      const morphPrimitive = this.vl[i];
      const primitive = this.Mk[i];
      const target0Attributes = primitive.targets[0];
      target0Attributes.forEach((_accessor, semantic) => {
        const morphAccessor = morphPrimitive.getAttribute(semantic);
        const elementCount = morphAccessor.elementCount;
        for (let j = 0; j < elementCount; j++) {
          morphAccessor.setElementFromSameCompositionAccessor(j, primitive.getAttribute(semantic));
        }
      });
    }
  }
  /**
   * @internal
   */
  _calcTangents() {
    if (!this.Kl()) {
      return;
    }
    for (const primitive of this.Mk) {
      const tangentIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Tangent.XYZ);
      if (tangentIdx !== -1 && this.tangentCalculationMode === 2) {
        continue;
      }
      const texcoordIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Texcoord0.XY);
      const normalIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Normal.XYZ);
      if (texcoordIdx !== -1 && normalIdx !== -1) {
        const positionIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Position.XYZ);
        const positionAccessor = primitive.attributeAccessors[positionIdx];
        const texcoordAccessor = primitive.attributeAccessors[texcoordIdx];
        const normalAccessor = primitive.attributeAccessors[normalIdx];
        const indicesAccessor = primitive.indicesAccessor;
        let incrementNum = 3;
        if (primitive.primitiveMode === PrimitiveMode.TriangleStrip || primitive.primitiveMode === PrimitiveMode.TriangleFan) {
          incrementNum = 1;
        }
        const vertexNum = primitive.getVertexCountAsIndicesBased();
        const tangentAttributeByteSize = positionAccessor.byteLength * 4 / 3;
        const buffer = this.c.memoryManager.createBufferOnDemand(
          BufferUse.CPUGeneric,
          tangentAttributeByteSize,
          4
        );
        const tangentBufferView = buffer.takeBufferView({
          byteLengthToNeed: tangentAttributeByteSize,
          byteStride: 0
        }).unwrapForce();
        const tangentAccessor = tangentBufferView.takeAccessor({
          compositionType: CompositionType.Vec4,
          componentType: ComponentType.Float,
          count: positionAccessor.elementCount
        }).unwrapForce();
        for (let i = 0; i < vertexNum - 2; i += incrementNum) {
          const pos0 = positionAccessor.getVec3(i, { indicesAccessor });
          const pos1 = positionAccessor.getVec3(i + 1, { indicesAccessor });
          const pos2 = positionAccessor.getVec3(i + 2, { indicesAccessor });
          const uv0 = texcoordAccessor.getVec2(i, { indicesAccessor });
          const uv1 = texcoordAccessor.getVec2(i + 1, { indicesAccessor });
          const uv2 = texcoordAccessor.getVec2(i + 2, { indicesAccessor });
          const norm0 = normalAccessor.getVec3(i, { indicesAccessor });
          this.Ll(i, pos0, pos1, pos2, uv0, uv1, uv2, norm0, tangentAccessor, indicesAccessor);
        }
        primitive.setVertexAttribute(tangentAccessor, VertexAttribute.Tangent.XYZ);
      }
    }
  }
  /**
   * Calculates tangent vectors for a triangle consisting of 3 vertices.
   * @param i - The starting vertex index
   * @param pos0 - Position of the first vertex
   * @param pos1 - Position of the second vertex
   * @param pos2 - Position of the third vertex
   * @param uv0 - UV coordinates of the first vertex
   * @param uv1 - UV coordinates of the second vertex
   * @param uv2 - UV coordinates of the third vertex
   * @param norm0 - Normal vector of the first vertex
   * @param tangentAccessor - Accessor for writing tangent data
   * @param indicesAccessor - Optional indices accessor
   * @private
   * @internal
   */
  Ll(i, pos0, pos1, pos2, uv0, uv1, uv2, norm0, tangentAccessor, indicesAccessor) {
    const tan0Vec3 = this.il(pos0, pos1, pos2, uv0, uv1, uv2, norm0, _Mesh.Fl);
    const tan1Vec3 = this.il(pos1, pos2, pos0, uv1, uv2, uv0, norm0, _Mesh.Gl);
    const tan2Vec3 = this.il(pos2, pos0, pos1, uv2, uv0, uv1, norm0, _Mesh.Hl);
    tangentAccessor.setVec4(i, tan0Vec3.x, tan0Vec3.y, tan0Vec3.z, 1, {
      indicesAccessor
    });
    tangentAccessor.setVec4(i + 1, tan1Vec3.x, tan1Vec3.y, tan1Vec3.z, 1, {
      indicesAccessor
    });
    tangentAccessor.setVec4(i + 2, tan2Vec3.x, tan2Vec3.y, tan2Vec3.z, 1, {
      indicesAccessor
    });
  }
  /**
   * Calculates the tangent vector for a single vertex.
   * @param pos0Vec3 - Position of the target vertex
   * @param pos1Vec3 - Position of the second vertex
   * @param pos2Vec3 - Position of the third vertex
   * @param uv0Vec2 - UV coordinates of the target vertex
   * @param uv1Vec2 - UV coordinates of the second vertex
   * @param uv2Vec2 - UV coordinates of the third vertex
   * @param norm0Vec3 - Normal vector of the target vertex
   * @param returnVec3 - Mutable vector to store the result
   * @returns The calculated tangent vector
   * @private
   */
  il(pos0Vec3, pos1Vec3, pos2Vec3, uv0Vec2, uv1Vec2, uv2Vec2, norm0Vec3, returnVec3) {
    const cp0 = [
      _Mesh.ta.setComponents(pos0Vec3.x, uv0Vec2.x, uv0Vec2.y),
      _Mesh.ua.setComponents(pos0Vec3.y, uv0Vec2.x, uv0Vec2.y),
      _Mesh.pb.setComponents(pos0Vec3.z, uv0Vec2.x, uv0Vec2.y)
    ];
    const cp1 = [
      _Mesh.wl.setComponents(pos1Vec3.x, uv1Vec2.x, uv1Vec2.y),
      _Mesh.xl.setComponents(pos1Vec3.y, uv1Vec2.x, uv1Vec2.y),
      _Mesh.yl.setComponents(pos1Vec3.z, uv1Vec2.x, uv1Vec2.y)
    ];
    const cp2 = [
      _Mesh.zl.setComponents(pos2Vec3.x, uv2Vec2.x, uv2Vec2.y),
      _Mesh.Al.setComponents(pos2Vec3.y, uv2Vec2.x, uv2Vec2.y),
      _Mesh.Bl.setComponents(pos2Vec3.z, uv2Vec2.x, uv2Vec2.y)
    ];
    const u = [];
    const v = [];
    for (let i = 0; i < 3; i++) {
      const v1 = MutableVector3.subtractTo(cp1[i], cp0[i], _Mesh.Cl);
      const v2 = MutableVector3.subtractTo(cp2[i], cp1[i], _Mesh.Dl);
      const abc = MutableVector3.crossTo(v1, v2, _Mesh.El);
      const validate = Math.abs(abc.x) < Number.EPSILON;
      if (validate) {
        Logger.default.assert(validate, "Polygons or polygons on UV are degenerate!");
        return Vector3.fromCopyArray([0, 0, 0]);
      }
      u[i] = -abc.y / abc.x;
      v[i] = -abc.z / abc.x;
    }
    if (u[0] * u[0] + u[1] * u[1] + u[2] * u[2] < Number.EPSILON) {
      MutableVector3.crossTo(norm0Vec3, pos1Vec3, returnVec3);
      return returnVec3.normalize();
    }
    return returnVec3.setComponents(u[0], u[1], u[2]).normalize();
  }
  /**
   * Determines whether to use pre-calculated tangent vectors based on the tangent calculation mode.
   * @returns True if tangent vectors should be pre-calculated, false otherwise
   * @private
   */
  Kl() {
    if (this.tangentCalculationMode === 0 || this.tangentCalculationMode === 1 || this.tangentCalculationMode === 3) {
      return false;
    }
    return true;
  }
  /**
   * Calculates barycentric coordinates for all primitives in this mesh.
   * @internal
   */
  _calcBaryCentricCoord() {
    for (const primitive of this.Mk) {
      const baryCentricCoordAccessor = primitive.getAttribute(VertexAttribute.BaryCentricCoord.XYZ);
      if (baryCentricCoordAccessor != null) {
        const positionIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Position.XYZ);
        const positionAccessor = primitive.attributeAccessors[positionIdx];
        const vertexNum = positionAccessor.elementCount;
        const num = vertexNum;
        for (let ver_i = 0; ver_i < num; ver_i++) {
          const vec4 = baryCentricCoordAccessor.getVec4(ver_i, {});
          baryCentricCoordAccessor.setVec4(
            ver_i,
            ver_i % 3 === 0 ? 1 : 0,
            // 1 0 0  1 0 0  1 0 0,
            ver_i % 3 === 1 ? 1 : 0,
            // 0 1 0  0 1 0  0 1 0,
            ver_i % 3 === 2 ? 1 : 0,
            // 0 0 1  0 0 1  0 0 1,
            vec4.w,
            {}
          );
        }
      } else {
        const positionIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Position.XYZ);
        const positionAccessor = primitive.attributeAccessors[positionIdx];
        const vertexNum = positionAccessor.elementCount;
        const num = vertexNum;
        const baryCentricCoordAttributeByteSize = num * 4 * 4;
        const buffer = this.c.memoryManager.createBufferOnDemand(
          BufferUse.CPUGeneric,
          baryCentricCoordAttributeByteSize,
          4
        );
        const baryCentricCoordBufferView = buffer.takeBufferView({
          byteLengthToNeed: baryCentricCoordAttributeByteSize,
          byteStride: 0
        }).unwrapForce();
        const baryCentricCoordAccessor2 = baryCentricCoordBufferView.takeAccessor({
          compositionType: CompositionType.Vec4,
          componentType: ComponentType.Float,
          count: num
        }).unwrapForce();
        for (let ver_i = 0; ver_i < num; ver_i++) {
          baryCentricCoordAccessor2.setVec4(
            ver_i,
            ver_i % 3 === 0 ? 1 : 0,
            // 1 0 0  1 0 0  1 0 0,
            ver_i % 3 === 1 ? 1 : 0,
            // 0 1 0  0 1 0  0 1 0,
            ver_i % 3 === 2 ? 1 : 0,
            // 0 0 1  0 0 1  0 0 1,
            ver_i,
            {}
          );
        }
        primitive.setVertexAttribute(baryCentricCoordAccessor2, VertexAttribute.BaryCentricCoord.XYZ);
      }
    }
  }
  /**
   * Calculates face normals for primitives that don't have normal attributes.
   * @internal
   */
  _calcFaceNormalsIfNonNormal() {
    for (const primitive of this.Mk) {
      const normalIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Normal.XYZ);
      if (normalIdx !== -1) {
        return;
      }
      this.sl = true;
      const positionIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Position.XYZ);
      const positionAccessor = primitive.attributeAccessors[positionIdx];
      const indicesAccessor = primitive.indicesAccessor;
      let incrementNum = 3;
      if (primitive.primitiveMode === PrimitiveMode.TriangleStrip || primitive.primitiveMode === PrimitiveMode.TriangleFan) {
        incrementNum = 1;
      }
      const vertexNum = primitive.getVertexCountAsIndicesBased();
      const normalAttributeByteSize = positionAccessor.byteLength;
      const buffer = this.c.memoryManager.createBufferOnDemand(BufferUse.CPUGeneric, normalAttributeByteSize, 4);
      const normalBufferView = buffer.takeBufferView({
        byteLengthToNeed: normalAttributeByteSize,
        byteStride: 0
      }).unwrapForce();
      const normalAccessor = normalBufferView.takeAccessor({
        compositionType: CompositionType.Vec3,
        componentType: ComponentType.Float,
        count: positionAccessor.elementCount
      }).unwrapForce();
      for (let i = 0; i < vertexNum - 2; i += incrementNum) {
        const pos0 = positionAccessor.getVec3(i, { indicesAccessor });
        const pos1 = positionAccessor.getVec3(i + 1, { indicesAccessor });
        const pos2 = positionAccessor.getVec3(i + 2, { indicesAccessor });
        this.Ml(i, pos0, pos1, pos2, normalAccessor, indicesAccessor);
      }
      primitive.setVertexAttribute(normalAccessor, VertexAttribute.Normal.XYZ);
    }
  }
  /**
   * Calculates face normals for a triangle consisting of 3 vertices.
   * @param i - The starting vertex index
   * @param pos0 - Position of the first vertex
   * @param pos1 - Position of the second vertex
   * @param pos2 - Position of the third vertex
   * @param normalAccessor - Accessor for writing normal data
   * @param indicesAccessor - Optional indices accessor
   * @private
   */
  Ml(i, pos0, pos1, pos2, normalAccessor, indicesAccessor) {
    const ax = pos1.x - pos0.x;
    const ay = pos1.y - pos0.y;
    const az = pos1.z - pos0.z;
    const bx = pos2.x - pos0.x;
    const by = pos2.y - pos0.y;
    const bz = pos2.z - pos0.z;
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    let da = Math.hypot(nx, ny, nz);
    if (da <= 1e-6) {
      da = 1e-4;
    }
    da = 1 / da;
    nx *= da;
    ny *= da;
    nz *= da;
    normalAccessor.setVec3(i, nx, ny, nz, { indicesAccessor });
    normalAccessor.setVec3(i + 1, nx, ny, nz, { indicesAccessor });
    normalAccessor.setVec3(i + 2, nx, ny, nz, { indicesAccessor });
  }
  /**
   * Gets the index of a primitive within this mesh.
   * @param primitive - The primitive to find the index of
   * @returns The index of the primitive in the mesh
   */
  getPrimitiveIndexInMesh(primitive) {
    return this.primitives.indexOf(primitive);
  }
  /**
   * Apply a material variant to the mesh
   * @param variantName a variant name
   */
  applyMaterialVariant(variantName) {
    for (const primitive of this.primitives) {
      primitive.applyMaterialVariant(variantName);
    }
  }
  /**
   * Gets the current material variant name applied to this mesh.
   * Returns empty string if no variant is applied or if primitives have different variants.
   * @returns The current variant name or empty string
   */
  getCurrentVariantName() {
    function allEqual(arr) {
      return arr.every((val) => val === arr[0]);
    }
    const variantNames = this.primitives.map((primitive) => primitive.getCurrentVariantName());
    if (variantNames.length === 0) {
      return "";
    }
    if (allEqual(variantNames)) {
      return variantNames[0];
    }
    return "";
  }
  /**
   * Gets all available material variant names for this mesh.
   * @returns Array of variant names from all primitives
   */
  getVariantNames() {
    const variants = [];
    for (const primitive of this.primitives) {
      Array.prototype.push.apply(variants, primitive.getVariantNames());
    }
    return variants;
  }
  /**
   * Checks if this mesh setup is completed and ready for rendering.
   * @returns True if setup is done, false otherwise
   */
  isSetUpDone() {
    if (this.$k) {
      return false;
    }
    let vertexHandlesReady = true;
    for (const primitive of this.primitives) {
      if (primitive.vertexHandles == null) {
        vertexHandlesReady = false;
        break;
      }
    }
    if (!vertexHandlesReady) {
      return false;
    }
    if (this.rl !== this.Rk) {
      this.rl = this.Rk;
      return false;
    }
    return true;
  }
  /**
   * Updates VBO (Vertex Buffer Object) and VAO (Vertex Array Object) for all primitives.
   * @internal
   */
  /**
   * Marks this mesh's multi-draw groups (and the legacy setup) for a rebuild.
   * Called when a primitive's attributes or indices change.
   * @internal
   */
  _invalidateMultiDrawStructure() {
    if (this.Tk()) {
      this.c.webglResourceRepository.getMultiDrawRepository(this.c).markDirtyForMesh(this);
    }
  }
  _updateVBOAndVAO() {
    if (this.Tk()) {
      this.c.webglResourceRepository.getMultiDrawRepository(this.c).markDirtyForMesh(this);
      return;
    }
    const primitiveNum = this.getPrimitiveNumber();
    for (let i = 0; i < primitiveNum; i++) {
      const primitive = this.getPrimitiveAt(i);
      if (Is.exist(primitive.vertexHandles)) {
        primitive.update3DAPIVertexData();
      } else {
        primitive.create3DAPIVertexData();
      }
    }
    this.updateVariationVBO();
    if (this.c.engineState.currentProcessApproach !== ProcessApproach.WebGPU) {
      this.updateVAO();
    }
  }
  /**
   * Deletes all 3D API vertex data for this mesh.
   */
  delete3DAPIVertexData() {
    for (const primitive of this.Mk) {
      primitive.delete3DAPIVertexData();
    }
    if (this.Qk >= 0 && this.Nk.length === 0) {
      this.c.webglResourceRepository.instanceSidTable.free(this.Qk, this._k);
      this.Qk = -1;
      this._k = 0;
    }
  }
  // makeVerticesSeparated() {
  //   for (let primitive of this.__primitives) {
  //     if (primitive.hasIndices()) {
  //       const buffer = MemoryManager.getInstance().createOrGetBuffer(BufferUse.CPUGeneric);
  //       const vertexCount = primitive.getVertexCountAsIndicesBased();
  //       const indexAccessor = primitive.indicesAccessor;
  //       for (let i in primitive.attributeAccessors) {
  //         const attributeAccessor = primitive.attributeAccessors[i];
  //         const elementSizeInBytes = attributeAccessor.elementSizeInBytes;
  //         const bufferView = buffer.takeBufferView({ byteLengthToNeed: elementSizeInBytes * vertexCount, byteStride: 0, isAoS: false });
  //         const newAccessor = bufferView.takeAccessor({ compositionType: attributeAccessor.compositionType, componentType: attributeAccessor.componentType, count: vertexCount });
  //         for (let j = 0; j < vertexCount; j++) {
  //           const idx = indexAccessor!.getScalar(j, {});
  //           newAccessor.setElementFromSameCompositionAccessor(j, attributeAccessor, idx);
  //         }
  //         primitive.setVertexAttribute(newAccessor, primitive.attributeSemantics[i]);
  //       }
  //       const indicesAccessor = primitive.indicesAccessor!;
  //       const elementSizeInBytes = indicesAccessor.elementSizeInBytes;
  //       const bufferView = buffer.takeBufferView({ byteLengthToNeed: elementSizeInBytes * vertexCount, byteStride: 0, isAoS: false });
  //       const newAccessor = bufferView.takeAccessor({ compositionType: indicesAccessor.compositionType, componentType: indicesAccessor.componentType, count: vertexCount });
  //       for (let j = 0; j < vertexCount; j++) {
  //         //const idx = indexAccessor!.getScalar(j, {});
  //         newAccessor.setScalar(j, j, {});
  //       }
  //       primitive.setIndices(newAccessor);
  //     }
  //   }
  // }
  // __initMorphPrimitives() {
  //   if (this.weights.length === 0) {
  //     return;
  //   }
  //   const buffer = MemoryManager.getInstance().createOrGetBuffer(BufferUse.CPUGeneric);
  //   for (let i = 0; i < this.__primitives.length; i++) {
  //     const primitive = this.__primitives[i];
  //     if (this.__morphPrimitives[i] == null) {
  //       const target = primitive.targets[0];
  //       const map = new Map();
  //       target.forEach((accessor, semantic) => {
  //         const bufferView = buffer.takeBufferView({ byteLengthToNeed: accessor.byteLength, byteStride: 0, isAoS: false });
  //         const morphAccessor = bufferView.takeAccessor({ compositionType: accessor.compositionType, componentType: accessor.componentType, count: accessor.elementCount });
  //         map.set(semantic, morphAccessor);
  //       });
  //       const morphPrimitive = new Primitive();
  //       morphPrimitive.setData(map, primitive.primitiveMode, primitive.material, primitive.indicesAccessor);
  //       morphPrimitive.setTargets(primitive.targets);
  //       this.__morphPrimitives[i] = morphPrimitive;
  //     }
  //   }
  // }
};
_Mesh.invalidateMeshUID = -1;
_Mesh.ul = _Mesh.invalidateMeshUID;
_Mesh.ta = MutableVector3.zero();
_Mesh.ua = MutableVector3.zero();
_Mesh.pb = MutableVector3.zero();
_Mesh.wl = MutableVector3.zero();
_Mesh.xl = MutableVector3.zero();
_Mesh.yl = MutableVector3.zero();
_Mesh.zl = MutableVector3.zero();
_Mesh.Al = MutableVector3.zero();
_Mesh.Bl = MutableVector3.zero();
_Mesh.Cl = MutableVector3.zero();
_Mesh.Dl = MutableVector3.zero();
_Mesh.El = MutableVector3.zero();
_Mesh.Fl = MutableVector3.zero();
_Mesh.Gl = MutableVector3.zero();
_Mesh.Hl = MutableVector3.zero();
/** Incremented when the primitive positions of any mesh are updated. */
_Mesh.tl = 0;
var Mesh = _Mesh;
export {
  Mesh
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2VvbWV0cnkvTWVzaC50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDR0FQSVJlc291cmNlSGFuZGxlLCBJbmRleCwgTWVzaFVJRCB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB0eXBlIHsgVmVydGV4SGFuZGxlcyB9IGZyb20gJy4uLy4uL3dlYmdsL1dlYkdMUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IEJ1ZmZlclVzZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgUHJvY2Vzc0FwcHJvYWNoIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvUHJvY2Vzc0FwcHJvYWNoJztcbmltcG9ydCB7IFZlcnRleEF0dHJpYnV0ZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ZlcnRleEF0dHJpYnV0ZSc7XG5pbXBvcnQgdHlwZSB7IElNZXNoRW50aXR5IH0gZnJvbSAnLi4vaGVscGVycy9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgQUFCQiB9IGZyb20gJy4uL21hdGgvQUFCQic7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlVmVjdG9yMyc7XG5pbXBvcnQgdHlwZSB7IFZlY3RvcjIgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjInO1xuaW1wb3J0IHsgVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvVmVjdG9yMyc7XG5pbXBvcnQgdHlwZSB7IEFjY2Vzc29yIH0gZnJvbSAnLi4vbWVtb3J5L0FjY2Vzc29yJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vbWlzYy9Jcyc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IFByaW1pdGl2ZSB9IGZyb20gJy4vUHJpbWl0aXZlJztcbmltcG9ydCB7XG4gIHR5cGUgSU1lc2gsXG4gIGlzQmxlbmRXaXRob3V0WldyaXRlLFxuICBpc0JsZW5kV2l0aFpXcml0ZSxcbiAgaXNPcGFxdWUsXG4gIGlzVHJhbnNsdWNlbnQsXG4gIHR5cGUgUmF5Y2FzdFJlc3VsdEV4MSxcbn0gZnJvbSAnLi90eXBlcy9HZW9tZXRyeVR5cGVzJztcblxuLyoqXG4gKiBUaGUgTWVzaCBjbGFzcy5cbiAqIFRoaXMgbWVzaCBvYmplY3QgaGFzIHByaW1pdGl2ZXMgKGdlb21ldHJpZXMpIG9yIGEgcmVmZXJlbmNlIG9mICdvcmlnaW5hbCBtZXNoJy5cbiAqIElmIHRoZSBsYXR0ZXIsIHRoaXMgbWVzaCBvYmplY3QgaXMgYW4gJ2luc3RhbmNlZCBtZXNoJywgd2hpY2ggaGFzIG5vIHByaW1pdGl2ZXMuXG4gKiBJbnN0YW5jZWQgbWVzaGVzIHJlZmVyIG9yaWdpbmFsIG1lc2gncyBwcmltaXRpdmVzIHdoZW4gZHJhd2luZy5cbiAqL1xuZXhwb3J0IGNsYXNzIE1lc2ggaW1wbGVtZW50cyBJTWVzaCB7XG4gIHByaXZhdGUgcmVhZG9ubHkgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSByZWFkb25seSBfX21lc2hVSUQ6IE1lc2hVSUQ7XG4gIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgaW52YWxpZGF0ZU1lc2hVSUQgPSAtMTtcbiAgcHVibGljIHN0YXRpYyBfX21lc2hfdWlkX2NvdW50ID0gTWVzaC5pbnZhbGlkYXRlTWVzaFVJRDtcbiAgcHJpdmF0ZSBfX3ByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdID0gW107XG4gIHByaXZhdGUgX19vcGFxdWVQcmltaXRpdmVzOiBBcnJheTxQcmltaXRpdmU+ID0gW107XG4gIHByaXZhdGUgX190cmFuc2x1Y2VudFByaW1pdGl2ZXM6IEFycmF5PFByaW1pdGl2ZT4gPSBbXTtcbiAgcHJpdmF0ZSBfX2JsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXM6IEFycmF5PFByaW1pdGl2ZT4gPSBbXTtcbiAgcHJpdmF0ZSBfX2JsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXM6IEFycmF5PFByaW1pdGl2ZT4gPSBbXTtcbiAgcHJpdmF0ZSBfX21vcnBoUHJpbWl0aXZlczogQXJyYXk8UHJpbWl0aXZlPiA9IFtdO1xuICBwcml2YXRlIF9fbG9jYWxBQUJCID0gbmV3IEFBQkIoKTtcbiAgcHJpdmF0ZSBfX3Zhb1VpZHM6IENHQVBJUmVzb3VyY2VIYW5kbGVbXSA9IFtdO1xuICAvKiogSW5kaWNlcyBvZiBfX3Zhb1VpZHMgdGhhdCByZWZlciB0byBhIE11bHRpRHJhd1JlcG9zaXRvcnktb3duZWQgZ3JvdXAgVkFPLiAqL1xuICBwcml2YXRlIF9fbXVsdGlEcmF3VmFvSW5kaWNlczogU2V0PEluZGV4PiA9IG5ldyBTZXQoKTtcbiAgcHJpdmF0ZSBfX3ZhcmlhdGlvblZCT1VpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAvKiogSW5zdGFuY2UgdmFyaWF0aW9uIGRhdGEgb2YgYWxsIHRoZSBlbnRpdGllcywgaW4gdGhlIG9yZGVyIG9mIGBfX3ZhcmlhdGlvbkVudGl0eVVJRHNgLiAqL1xuICBwcml2YXRlIF9fdmFyaWF0aW9uRW50aXR5SW5mbz86IFVpbnQzMkFycmF5O1xuICAvKiogRW50aXR5VUlEcyBvZiB0aGUgaW5zdGFuY2VzIHN0b3JlZCBpbiBgX192YXJpYXRpb25FbnRpdHlJbmZvYC4gKi9cbiAgcHJpdmF0ZSBfX3ZhcmlhdGlvbkVudGl0eVVJRHM/OiBJbnQzMkFycmF5O1xuICAvKiogV2hldGhlciB0aGUgbWVzaCBoYXMgaW5zdGFuY2VzIChzZWUgYF9pc0dwdUN1bGxhYmxlYCkuICovXG4gIHByaXZhdGUgX19oYXNJbnN0YW5jZXMgPSBmYWxzZTtcbiAgLyoqIFdoZXRoZXIgYW4gaW5zdGFuY2UgaGFzIGEgc2tlbGV0YWwgY29tcG9uZW50IChzZWUgYF9uZWVkc0NvbXB1dGVEZWZvcm1hdGlvbmApLiAqL1xuICBwcml2YXRlIF9faGFzU2tlbGV0YWxJbnN0YW5jZSA9IGZhbHNlO1xuICAvKiogV2hldGhlciBhbiBpbnN0YW5jZSBoYXMgYSBibGVuZCBzaGFwZSBjb21wb25lbnQgKHNlZSBgX25lZWRzQ29tcHV0ZURlZm9ybWF0aW9uYCkuICovXG4gIHByaXZhdGUgX19oYXNCbGVuZFNoYXBlSW5zdGFuY2UgPSBmYWxzZTtcbiAgLyoqIENhY2hlIG9mIGBfaXNDb21wdXRlRGVmb3JtYWJsZWAsIHZhbGlkIGZvciB0aGUgcHJpbWl0aXZlIGNvdW50LCBwb3NpdGlvbiB1cGRhdGUgY291bnQgYW5kIHNrZWxldGFsIGZsYWcgYmVsb3cuICovXG4gIHByaXZhdGUgX19pc0NvbXB1dGVEZWZvcm1hYmxlID0gZmFsc2U7XG4gIHByaXZhdGUgX19jb21wdXRlRGVmb3JtYWJsZVByaW1pdGl2ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19jb21wdXRlRGVmb3JtYWJsZVBvc2l0aW9uVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2NvbXB1dGVEZWZvcm1hYmxlSGFzU2tlbGV0YWwgPSBmYWxzZTtcbiAgLyoqIE1pcnJvciBvZiB0aGUgY3VycmVudCBjb250ZW50IG9mIHRoZSB2YXJpYXRpb24gVkJPIChXZWJHTCkuICovXG4gIHByaXZhdGUgX192YXJpYXRpb25WQk9Db250ZW50PzogVWludDMyQXJyYXk7XG4gIC8qKiBTY3JhdGNoIGJ1ZmZlciB0byBwYWNrIHRoZSBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSBvZiB0aGUgdmlzaWJsZSBpbnN0YW5jZXMuICovXG4gIHByaXZhdGUgX19wYWNrZWRWYXJpYXRpb25FbnRpdHlJbmZvPzogVWludDMyQXJyYXk7XG4gIC8qKiBOdW1iZXIgb2YgdGhlIGluc3RhbmNlcyBwYWNrZWQgYXQgdGhlIGZyb250IG9mIHRoZSB2YXJpYXRpb24gVkJPLiAqL1xuICBwcml2YXRlIF9fdmFyaWF0aW9uVkJPSW5zdGFuY2VDb3VudCA9IDA7XG4gIC8qKiBDdWxsaW5nIHN0YXRlIHRoZSB2YXJpYXRpb24gVkJPIGNvbnRlbnQgd2FzIHBhY2tlZCBmb3I7IHVzZWQgdG8gc2tpcCByZWR1bmRhbnQgcGFja2luZy4gKi9cbiAgcHJpdmF0ZSBfX3ZhcmlhdGlvblZCT0N1bGxlZEVudGl0eVN0YW1wPzogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX192YXJpYXRpb25WQk9DdWxsVGljayA9IC0xO1xuICAvKiogU3RhYmxlIHNsb3QgcmFuZ2UgaW4gdGhlIGVuZ2luZS13aWRlIGluc3RhbmNlIFNJRCB0YWJsZSAoV2ViR0wgbXVsdGktZHJhdykuICovXG4gIHByaXZhdGUgX19pbnN0YW5jZVNpZEJhc2UgPSAtMTtcbiAgcHJpdmF0ZSBfX2luc3RhbmNlU2lkQ291bnQgPSAwO1xuICAvKiogSWQgb2YgdGhlIGxhc3QgY3VsbGluZyBwYXNzIHRoYXQgdmlzaXRlZCB0aGlzIG1lc2ggaW4gdGhlIHBlci1wYXNzIGluc3RhbmNlIHByZXBhc3MuICovXG4gIHByaXZhdGUgX19yZW1hcFByZXBhc3NJZCA9IC0xO1xuICBwcml2YXRlIF9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb25Gb3JBQUJCID0gMDtcbiAgcHJpdmF0ZSBfX2xhdGVzdFByaW1pdGl2ZVBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uRm9yU2V0VXBEb25lID0gMDtcbiAgcHJpdmF0ZSBfX2JlbG9uZ1RvRW50aXRpZXM6IElNZXNoRW50aXR5W10gPSBbXTtcbiAgLyoqXG4gICAqIFRydWUgd2hlbiB0aGUgc2V0IG9mIGVudGl0aWVzIHRoYXQgc2hhcmUgdGhpcyBtZXNoIGNoYW5nZWQuIFRoZSB2YXJpYXRpb24gZGF0YSAodGhlIGluc3RhbmNlXG4gICAqIGlkZW50aXRpZXMgd3JpdHRlbiB0byB0aGUgVkJPLCBvciB0aGUgaW5zdGFuY2UgU0lEIHRhYmxlIGluIG11bHRpLWRyYXcgbW9kZSkgdGhlbiBoYXMgdG8gYmVcbiAgICogcmVidWlsdCwgb3RoZXJ3aXNlIGEgZHJhdyB3aG9zZSBpbnN0YW5jZSBjb3VudCBmb2xsb3dzIGBtZXNoRW50aXRpZXNJbm5lcmAgcmVhZHMgcGFzdCB0aGUgZW5kXG4gICAqIG9mIHRoZSBidWZmZXIuIGBpc1NldFVwRG9uZWAgcmVwb3J0cyBmYWxzZSB1bnRpbCB0aGUgbmV4dCBMb2FkIHN0YWdlIHJlYnVpbGRzIGl0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzVmFyaWF0aW9uRGF0YURpcnR5ID0gZmFsc2U7XG5cbiAgLyoqXG4gICAqIFNwZWNpZmljYXRpb24gb2Ygd2hlbiBjYWxjdWxhdGUgdGhlIHRhbmdlbnQgb2YgYSB2ZXJ0ZXggdG8gYXBwbHkgTm9ybWFsIHRleHR1cmUgKGZvciBwYnIvTVRvb24gc2hhZGVyKVxuICAgKiAwOiBOb3QgY2FsY3VsYXRlIHRhbmdlbnQgKG5vdCBhcHBseSBub3JtYWwgdGV4dHVyZSlcbiAgICogMTogKGRlZmF1bHQpIFVzZSBvcmlnaW5hbCB0YW5nZW50IGluIGEgdmVydGV4LCBpZiBhIHZlcnRleCBoYXMgdGFuZ2VudCBhdHRyaWJ1dGUuIElmIGEgdmVydGV4IGRvZXMgbm90IGhhdmUgaXQsIGNhbGN1bGF0ZSBhIHRhbmdlbnQgaW4gYSBzaGFkZXIuXG4gICAqIDI6IFVzZSBvcmlnaW5hbCB0YW5nZW50IGluIGEgdmVydGV4LCBpZiBhIHZlcnRleCBoYXMgdGFuZ2VudCBhdHRyaWJ1dGUuIElmIGEgdmVydGV4IGRvZXMgbm90IGhhdmUgaXQsIHByZWNhbGN1bGF0ZSBhIHRhbmdlbnQgaW4gdGhlIGphdmFzY3JpcHQuXG4gICAqIDM6IENhbGN1bGF0ZSBhbGwgdGFuZ2VudCBpbiBhIHNoYWRlci5cbiAgICogNDogUHJlY2FsY3VsYXRlIGFsbCB0YW5nZW50IGluIHRoZSBqYXZhc2NyaXB0XG4gICAqL1xuICBwdWJsaWMgdGFuZ2VudENhbGN1bGF0aW9uTW9kZTogSW5kZXggPSAxO1xuXG4gIHByaXZhdGUgX19oYXNGYWNlTm9ybWFsID0gZmFsc2U7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzA6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfMTogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM18yOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzM6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfNDogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM181OiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzY6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfNzogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM184OiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzk6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfMTA6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfMTE6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fdG1wUmV0dXJuVmVjM18wOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBSZXR1cm5WZWMzXzE6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFJldHVyblZlYzNfMjogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG5cbiAgcHJpdmF0ZSBfX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQgPSAwO1xuICAvKiogSW5jcmVtZW50ZWQgd2hlbiB0aGUgcHJpbWl0aXZlIHBvc2l0aW9ucyBvZiBhbnkgbWVzaCBhcmUgdXBkYXRlZC4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZVZlcnNpb24gPSAwO1xuXG4gIC8qKlxuICAgKiBBIHZlcnNpb24gaW5jcmVtZW50ZWQgd2hlbmV2ZXIgdGhlIHByaW1pdGl2ZSBwb3NpdGlvbnMgb2YgYW55IG1lc2ggYXJlIHVwZGF0ZWQgKHNlZVxuICAgKiBgcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudGApLCBzbyB0aGF0IGNhY2hlcyBvZiB0aGUgbG9jYWwgYm91bmRpbmcgYm94ZXMgY2FuIGJlIHJldmFsaWRhdGVkIGNoZWFwbHkuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIGdldCBfcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIE1lc2guX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZVZlcnNpb247XG4gIH1cblxuICAvKipcbiAgICogQ29uc3RydWN0b3JcbiAgICovXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fbWVzaFVJRCA9ICsrTWVzaC5fX21lc2hfdWlkX2NvdW50O1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gUHVibGljIE1lbWJlcnNcbiAgLy8vXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBWQU8gKFZlcnRleCBBcnJheSBPYmplY3QpIFVJRCBmb3IgdGhlIHNwZWNpZmllZCBpbmRleC5cbiAgICogQHBhcmFtIGluZGV4IC0gVGhlIGluZGV4IG9mIHRoZSBwcmltaXRpdmVcbiAgICogQHJldHVybnMgVGhlIFZBTyByZXNvdXJjZSBoYW5kbGVcbiAgICovXG4gIHB1YmxpYyBnZXRWYW9VaWRzKGluZGV4OiBJbmRleCk6IENHQVBJUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdmFvVWlkc1tpbmRleF07XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgVkFPIChWZXJ0ZXggQXJyYXkgT2JqZWN0KSBVSUQgZm9yIHRoZSBzcGVjaWZpZWQgcHJpbWl0aXZlIFVJRC5cbiAgICogQHBhcmFtIHByaW1pdGl2ZVVpZCAtIFRoZSBVSUQgb2YgdGhlIHByaW1pdGl2ZVxuICAgKiBAcmV0dXJucyBUaGUgVkFPIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgcHVibGljIGdldFZhb1VpZHNCeVByaW1pdGl2ZVVpZChwcmltaXRpdmVVaWQ6IEluZGV4KTogQ0dBUElSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgaW5kZXggPSB0aGlzLl9fcHJpbWl0aXZlcy5maW5kSW5kZXgocHJpbWl0aXZlID0+IHByaW1pdGl2ZS5wcmltaXRpdmVVaWQgPT09IHByaW1pdGl2ZVVpZCk7XG5cbiAgICByZXR1cm4gdGhpcy5fX3Zhb1VpZHNbaW5kZXhdO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGlubmVyIG1lc2ggZW50aXRpZXMgdGhhdCBiZWxvbmcgdG8gdGhpcyBtZXNoLlxuICAgKiBAcmV0dXJucyBBcnJheSBvZiBtZXNoIGVudGl0aWVzXG4gICAqL1xuICBnZXQgbWVzaEVudGl0aWVzSW5uZXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19iZWxvbmdUb0VudGl0aWVzO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBudW1iZXIgb2YgaW5zdGFuY2VzIHdob3NlIGlkZW50aXRpZXMgYXJlIGluIHRoZSB2YXJpYXRpb24gZGF0YSAodGhlIGluc3RhbmNlIGRhdGEgdGhlIEdQVVxuICAgKiByZWFkcykuIEEgZHJhdyBoYXMgdG8gdXNlIHRoaXMgaW5zdGVhZCBvZiBgbWVzaEVudGl0aWVzSW5uZXIubGVuZ3RoYDogYW4gZW50aXR5IHRoYXQgam9pbmVkXG4gICAqIHRoZSBtZXNoIGFmdGVyIHRoZSBsYXN0IExvYWQgc3RhZ2UgaXMgbm90IGluIHRoZSB2YXJpYXRpb24gZGF0YSB5ZXQsIHNvIGRyYXdpbmcgaXQgd291bGQgcmVhZFxuICAgKiBwYXN0IHRoZSBlbmQgb2YgdGhlIGluc3RhbmNlIGJ1ZmZlci5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX3ZhcmlhdGlvbkluc3RhbmNlQ291bnQoKTogbnVtYmVyIHtcbiAgICBpZiAodGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm8gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHRoaXMuX19iZWxvbmdUb0VudGl0aWVzLmxlbmd0aDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX192YXJpYXRpb25FbnRpdHlJbmZvLmxlbmd0aCAvIDQ7XG4gIH1cblxuICAvKipcbiAgICogUmVnaXN0ZXJzIHRoaXMgbWVzaCBhcyBiZWxvbmdpbmcgdG8gYSBtZXNoIGNvbXBvbmVudC5cbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgdGhhdCBvd25zIHRoaXMgbWVzaFxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9iZWxvbmdUb01lc2hDb21wb25lbnQobWVzaENvbXBvbmVudDogTWVzaENvbXBvbmVudCkge1xuICAgIHRoaXMuX19iZWxvbmdUb0VudGl0aWVzLnB1c2gobWVzaENvbXBvbmVudC5lbnRpdHkpO1xuICAgIC8vIFRoZSBuZXcgaW5zdGFuY2UgaGFzIHRvIGJlIGFkZGVkIHRvIHRoZSB2YXJpYXRpb24gZGF0YSAoaXRzIHNjZW5lIGdyYXBoIFNJRCBhbmQgc28gb24pLlxuICAgIHRoaXMuX19pc1ZhcmlhdGlvbkRhdGFEaXJ0eSA9IHRydWU7XG4gICAgaWYgKHRoaXMuX19pc0luc3RhbmNlU2lkVGV4dHVyZU1vZGUoKSkge1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRNdWx0aURyYXdSZXBvc2l0b3J5KHRoaXMuX19lbmdpbmUpLm1hcmtEaXJ0eUZvck1lc2godGhpcyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgdGhlIGFzc29jaWF0aW9uIHdpdGggYSBtZXNoIGNvbXBvbmVudC5cbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgdG8gcmVtb3ZlXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3JlbW92ZU1lc2hDb21wb25lbnQobWVzaENvbXBvbmVudDogTWVzaENvbXBvbmVudCkge1xuICAgIGNvbnN0IGVudGl0eSA9IG1lc2hDb21wb25lbnQuZW50aXR5O1xuICAgIHRoaXMuX19iZWxvbmdUb0VudGl0aWVzID0gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMuZmlsdGVyKGJlbG9uZ1RvRW50aXR5ID0+IGJlbG9uZ1RvRW50aXR5ICE9PSBlbnRpdHkpO1xuICAgIC8vIFRoZSByZW1vdmVkIGluc3RhbmNlIGhhcyB0byBsZWF2ZSB0aGUgdmFyaWF0aW9uIGRhdGEsIGFuZCB0aGUgcmVtYWluaW5nIGluc3RhbmNlcyBnZXQgYVxuICAgIC8vIExvYWQgcGFzcyBzbyB0aGF0IHRoZSBkYXRhIGlzIHJlYnVpbHQgZXZlbiB3aGlsZSB0aGUgc2NlbmUgaXMgb3RoZXJ3aXNlIHN0YXRpYy5cbiAgICB0aGlzLl9faXNWYXJpYXRpb25EYXRhRGlydHkgPSB0cnVlO1xuICAgIGZvciAoY29uc3QgYmVsb25nVG9FbnRpdHkgb2YgdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMpIHtcbiAgICAgIGJlbG9uZ1RvRW50aXR5LnRyeVRvR2V0TWVzaFJlbmRlcmVyKCk/Lm1hcmtOZWVkc0xvYWQoKTtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19pc0luc3RhbmNlU2lkVGV4dHVyZU1vZGUoKSkge1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRNdWx0aURyYXdSZXBvc2l0b3J5KHRoaXMuX19lbmdpbmUpLm1hcmtEaXJ0eUZvck1lc2godGhpcyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgcHJpbWl0aXZlLlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIFRoZSBwcmltaXRpdmUgb2JqZWN0LlxuICAgKi9cbiAgcHVibGljIGFkZFByaW1pdGl2ZShwcmltaXRpdmU6IFByaW1pdGl2ZSk6IHZvaWQge1xuICAgIHByaW1pdGl2ZS5fYmVsb25nVG9NZXNoKHRoaXMpO1xuICAgIGlmICh0aGlzLl9faXNJbnN0YW5jZVNpZFRleHR1cmVNb2RlKCkpIHtcbiAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0TXVsdGlEcmF3UmVwb3NpdG9yeSh0aGlzLl9fZW5naW5lKS5tYXJrRGlydHlGb3JNZXNoKHRoaXMpO1xuICAgIH1cblxuICAgIGlmIChpc09wYXF1ZShwcmltaXRpdmUpKSB7XG4gICAgICB0aGlzLl9fb3BhcXVlUHJpbWl0aXZlcy5wdXNoKHByaW1pdGl2ZSk7XG4gICAgfSBlbHNlIGlmIChpc1RyYW5zbHVjZW50KHByaW1pdGl2ZSkpIHtcbiAgICAgIHRoaXMuX190cmFuc2x1Y2VudFByaW1pdGl2ZXMucHVzaChwcmltaXRpdmUpO1xuICAgIH0gZWxzZSBpZiAoaXNCbGVuZFdpdGhaV3JpdGUocHJpbWl0aXZlKSkge1xuICAgICAgdGhpcy5fX2JsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMucHVzaChwcmltaXRpdmUpO1xuICAgIH0gZWxzZSBpZiAoaXNCbGVuZFdpdGhvdXRaV3JpdGUocHJpbWl0aXZlKSkge1xuICAgICAgdGhpcy5fX2JsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMucHVzaChwcmltaXRpdmUpO1xuICAgIH1cbiAgICB0aGlzLl9fc2V0UHJpbWl0aXZlcyhcbiAgICAgIHRoaXMuX19vcGFxdWVQcmltaXRpdmVzXG4gICAgICAgIC5jb25jYXQodGhpcy5fX3RyYW5zbHVjZW50UHJpbWl0aXZlcylcbiAgICAgICAgLmNvbmNhdCh0aGlzLl9fYmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcylcbiAgICAgICAgLmNvbmNhdCh0aGlzLl9fYmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcylcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGFycmF5IG9mIHByaW1pdGl2ZXMgZm9yIHRoaXMgbWVzaC5cbiAgICogQHBhcmFtIHByaW1pdGl2ZXMgLSBBcnJheSBvZiBwcmltaXRpdmVzIHRvIHNldFxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFByaW1pdGl2ZXMocHJpbWl0aXZlczogUHJpbWl0aXZlW10pIHtcbiAgICB0aGlzLl9fcHJpbWl0aXZlcyA9IHByaW1pdGl2ZXM7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoaXMgbWVzaCBoYXMgb3BhcXVlIHByaW1pdGl2ZXMuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgb3BhcXVlIHByaW1pdGl2ZXMgZXhpc3QsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgcHVibGljIGlzRXhpc3RPcGFxdWUoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19vcGFxdWVQcmltaXRpdmVzLmxlbmd0aCA+IDA7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoaXMgbWVzaCBoYXMgdHJhbnNsdWNlbnQgcHJpbWl0aXZlcy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0cmFuc2x1Y2VudCBwcmltaXRpdmVzIGV4aXN0LCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHB1YmxpYyBpc0V4aXN0VHJhbnNsdWNlbnQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX190cmFuc2x1Y2VudFByaW1pdGl2ZXMubGVuZ3RoID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtZXNoIGhhcyBibGVuZC13aXRoLXotd3JpdGUgcHJpbWl0aXZlcy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBibGVuZC13aXRoLXotd3JpdGUgcHJpbWl0aXZlcyBleGlzdCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBwdWJsaWMgaXNFeGlzdEJsZW5kV2l0aFpXcml0ZSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2JsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMubGVuZ3RoID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtZXNoIGhhcyBibGVuZC13aXRob3V0LXotd3JpdGUgcHJpbWl0aXZlcy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBibGVuZC13aXRob3V0LXotd3JpdGUgcHJpbWl0aXZlcyBleGlzdCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBwdWJsaWMgaXNFeGlzdEJsZW5kV2l0aG91dFpXcml0ZSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2JsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMubGVuZ3RoID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwcmltaXRpdmUgYXQgdGhlIHNwZWNpZmllZCBpbmRleC5cbiAgICogQHBhcmFtIGkgLSBUaGUgaW5kZXggb2YgdGhlIHByaW1pdGl2ZSB0byByZXRyaWV2ZVxuICAgKiBAcmV0dXJucyBUaGUgcHJpbWl0aXZlIGF0IHRoZSBzcGVjaWZpZWQgaW5kZXhcbiAgICovXG4gIHB1YmxpYyBnZXRQcmltaXRpdmVBdChpOiBudW1iZXIpOiBQcmltaXRpdmUge1xuICAgIC8vIGlmICh0aGlzLndlaWdodHMubGVuZ3RoID4gMCkge1xuICAgIC8vIHJldHVybiB0aGlzLl9fbW9ycGhQcmltaXRpdmVzW2ldO1xuICAgIC8vIH0gZWxzZSB7XG4gICAgcmV0dXJuIHRoaXMuX19wcmltaXRpdmVzW2ldO1xuICAgIC8vIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB0b3RhbCBudW1iZXIgb2YgcHJpbWl0aXZlcyBpbiB0aGlzIG1lc2guXG4gICAqIEByZXR1cm5zIFRoZSBudW1iZXIgb2YgcHJpbWl0aXZlc1xuICAgKi9cbiAgcHVibGljIGdldFByaW1pdGl2ZU51bWJlcigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlcy5sZW5ndGg7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgV2ViR0wgaW5zdGFuY2UgU0lEIHRleHR1cmUgcGF0aCAobXVsdGktZHJhdykgaXMgYWN0aXZlIGZvciB0aGlzIG1lc2guXG4gICAqL1xuICBwcml2YXRlIF9faXNJbnN0YW5jZVNpZFRleHR1cmVNb2RlKCk6IGJvb2xlYW4ge1xuICAgIGlmICghdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRQcm9jZXNzQXBwcm9hY2ggIT09IFByb2Nlc3NBcHByb2FjaC5XZWJHTDIpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IGdsdyA9IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgIHJldHVybiBnbHcgIT0gbnVsbCAmJiBnbHcud2ViZ2wyRXh0TUQgIT0gbnVsbCAmJiB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlLmlzU3VwcG9ydGVkO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuc3VyZXMgdGhhdCB0aGlzIG1lc2ggb3ducyBhIGNvbnRpZ3VvdXMgcmFuZ2Ugb2Ygc3RhYmxlIGluc3RhbmNlIHNsb3RzIGluIHRoZVxuICAgKiBlbmdpbmUtd2lkZSBpbnN0YW5jZSBTSUQgdGFibGUgYW5kIHdyaXRlcyB0aGUgaW5zdGFuY2UgaWRlbnRpdHkgcmVjb3Jkcy5cbiAgICogQHJldHVybnMgVGhlIGZpcnN0IHN0YWJsZSBzbG90IGluZGV4IChpbnN0YW5jZUJhc2UpLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9lbnN1cmVJbnN0YW5jZVNpZEJhc2UoKTogbnVtYmVyIHtcbiAgICBjb25zdCBjb3VudCA9IHRoaXMuX19iZWxvbmdUb0VudGl0aWVzLmxlbmd0aDtcbiAgICBjb25zdCB0YWJsZSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZTtcblxuICAgIGxldCBiYXNlID0gdGhpcy5fX2luc3RhbmNlU2lkQmFzZTtcbiAgICBpZiAoYmFzZSA8IDAgfHwgdGhpcy5fX2luc3RhbmNlU2lkQ291bnQgIT09IGNvdW50KSB7XG4gICAgICBpZiAoYmFzZSA+PSAwKSB7XG4gICAgICAgIHRhYmxlLmZyZWUoYmFzZSwgdGhpcy5fX2luc3RhbmNlU2lkQ291bnQpO1xuICAgICAgfVxuICAgICAgYmFzZSA9IHRhYmxlLmFsbG9jYXRlKGNvdW50KTtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZEJhc2UgPSBiYXNlO1xuICAgICAgdGhpcy5fX2luc3RhbmNlU2lkQ291bnQgPSBjb3VudDtcbiAgICAgIHRhYmxlLndyaXRlSWRlbnRpdHlSZW1hcChiYXNlLCBjb3VudCk7XG4gICAgfVxuXG4gICAgLy8gUmVmcmVzaCB0aGUgcmVjb3JkcyBldmVyeSB0aW1lOiBjb21wb25lbnQgU0lEcyBjYW4gY2hhbmdlIGV2ZW4gd2hlbiB0aGUgY291bnQgaXMgc3RhYmxlLlxuICAgIGNvbnN0IElOVkFMSURfSUQgPSAweGZmZmZfZmZmZjtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IGVudGl0eSA9IHRoaXMuX19iZWxvbmdUb0VudGl0aWVzW2ldO1xuICAgICAgY29uc3QgY29tcG9uZW50U0lEID0gZW50aXR5LmdldFNjZW5lR3JhcGgoKS5jb21wb25lbnRTSUQ7XG4gICAgICBjb25zdCBza2VsZXRhbCA9IGVudGl0eS50cnlUb0dldFNrZWxldGFsKCk7XG4gICAgICBjb25zdCBibGVuZFNoYXBlID0gZW50aXR5LnRyeVRvR2V0QmxlbmRTaGFwZSgpO1xuICAgICAgdGFibGUuc2V0UmVjb3JkKFxuICAgICAgICBiYXNlICsgaSxcbiAgICAgICAgY29tcG9uZW50U0lELFxuICAgICAgICBza2VsZXRhbCAhPSBudWxsID8gc2tlbGV0YWwuY29tcG9uZW50U0lEIDogSU5WQUxJRF9JRCxcbiAgICAgICAgYmxlbmRTaGFwZSAhPSBudWxsID8gYmxlbmRTaGFwZS5jb21wb25lbnRTSUQgOiBJTlZBTElEX0lEXG4gICAgICApO1xuICAgIH1cblxuICAgIHJldHVybiBiYXNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGZpcnN0IHN0YWJsZSBpbnN0YW5jZSBzbG90IG9mIHRoaXMgbWVzaCAoV2ViR0wgbXVsdGktZHJhdykuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9pbnN0YW5jZVNpZEJhc2UoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX2luc3RhbmNlU2lkQmFzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWaXNpdCBzdGFtcCBvZiB0aGUgcGVyLXBhc3MgaW5zdGFuY2UgcHJlcGFzcyAoV2ViR0wgbXVsdGktZHJhdykuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9yZW1hcFByZXBhc3NJZCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fcmVtYXBQcmVwYXNzSWQ7XG4gIH1cbiAgc2V0IF9yZW1hcFByZXBhc3NJZChpZDogbnVtYmVyKSB7XG4gICAgdGhpcy5fX3JlbWFwUHJlcGFzc0lkID0gaWQ7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgdmFyaWF0aW9uIFZCTyAoVmVydGV4IEJ1ZmZlciBPYmplY3QpIGZvciBpbnN0YW5jaW5nLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHVwZGF0ZWQsIGZhbHNlIGlmIG5vdCBjaGFuZ2VkIChub3QgZGlydHkpXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgdXBkYXRlVmFyaWF0aW9uVkJPKCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcblxuICAgIGlmICh0aGlzLl9fdmFyaWF0aW9uVkJPVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVmVydGV4QnVmZmVyKHRoaXMuX192YXJpYXRpb25WQk9VaWQpO1xuICAgIH1cblxuICAgIGNvbnN0IElOVkFMSURfSUQgPSAweGZmZmZfZmZmZjtcbiAgICBjb25zdCBpbnN0YW5jZU51bSA9IHRoaXMuX19iZWxvbmdUb0VudGl0aWVzLmxlbmd0aDtcbiAgICAvLyBjb25zdCBlbnRpdHlJbmZvID0gbmV3IEZsb2F0MzJBcnJheShpbnN0YW5jZU51bSk7XG4gICAgY29uc3QgZW50aXR5SW5mbyA9IG5ldyBVaW50MzJBcnJheShpbnN0YW5jZU51bSAqIDQpO1xuICAgIGNvbnN0IGVudGl0eVVJRHMgPSBuZXcgSW50MzJBcnJheShpbnN0YW5jZU51bSk7XG4gICAgbGV0IGhhc1NrZWxldGFsSW5zdGFuY2UgPSBmYWxzZTtcbiAgICBsZXQgaGFzQmxlbmRTaGFwZUluc3RhbmNlID0gZmFsc2U7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbnN0YW5jZU51bTsgaSsrKSB7XG4gICAgICBlbnRpdHlVSURzW2ldID0gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXNbaV0uZW50aXR5VUlEO1xuICAgICAgZW50aXR5SW5mb1s0ICogaSArIDBdID0gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXNbaV0uZ2V0U2NlbmVHcmFwaCgpLmNvbXBvbmVudFNJRDtcbiAgICAgIGNvbnN0IHNrZWxldGFsID0gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXNbaV0udHJ5VG9HZXRTa2VsZXRhbCgpO1xuICAgICAgaWYgKHNrZWxldGFsICE9IG51bGwpIHtcbiAgICAgICAgZW50aXR5SW5mb1s0ICogaSArIDFdID0gc2tlbGV0YWwuY29tcG9uZW50U0lEO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZW50aXR5SW5mb1s0ICogaSArIDFdID0gSU5WQUxJRF9JRDtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGJsZW5kU2hhcGUgPSB0aGlzLl9fYmVsb25nVG9FbnRpdGllc1tpXS50cnlUb0dldEJsZW5kU2hhcGUoKTtcbiAgICAgIGlmIChibGVuZFNoYXBlICE9IG51bGwpIHtcbiAgICAgICAgZW50aXR5SW5mb1s0ICogaSArIDJdID0gYmxlbmRTaGFwZS5jb21wb25lbnRTSUQ7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBlbnRpdHlJbmZvWzQgKiBpICsgMl0gPSBJTlZBTElEX0lEO1xuICAgICAgfVxuICAgICAgaGFzU2tlbGV0YWxJbnN0YW5jZSB8fD0gc2tlbGV0YWwgIT0gbnVsbDtcbiAgICAgIGhhc0JsZW5kU2hhcGVJbnN0YW5jZSB8fD0gYmxlbmRTaGFwZSAhPSBudWxsO1xuICAgIH1cbiAgICB0aGlzLl9faGFzSW5zdGFuY2VzID0gaW5zdGFuY2VOdW0gPiAwO1xuICAgIHRoaXMuX19oYXNTa2VsZXRhbEluc3RhbmNlID0gaGFzU2tlbGV0YWxJbnN0YW5jZTtcbiAgICB0aGlzLl9faGFzQmxlbmRTaGFwZUluc3RhbmNlID0gaGFzQmxlbmRTaGFwZUluc3RhbmNlO1xuICAgIGlmICh0aGlzLl9faXNJbnN0YW5jZVNpZFRleHR1cmVNb2RlKCkpIHtcbiAgICAgIC8vIFRoZSBpbnN0YW5jZSBpZGVudGl0aWVzIGxpdmUgaW4gdGhlIGVuZ2luZS13aWRlIFNJRCB0YWJsZSBpbnN0ZWFkIG9mIGEgcGVyLW1lc2ggVkJPLlxuICAgICAgdGhpcy5fX3ZhcmlhdGlvblZCT1VpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgICAgdGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm8gPSBlbnRpdHlJbmZvO1xuICAgICAgdGhpcy5fX3ZhcmlhdGlvbkVudGl0eVVJRHMgPSBlbnRpdHlVSURzO1xuICAgICAgdGhpcy5fX3ZhcmlhdGlvblZCT0NvbnRlbnQgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fcGFja2VkVmFyaWF0aW9uRW50aXR5SW5mbyA9IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX192YXJpYXRpb25WQk9JbnN0YW5jZUNvdW50ID0gaW5zdGFuY2VOdW07XG4gICAgICB0aGlzLl9fdmFyaWF0aW9uVkJPQ3VsbGVkRW50aXR5U3RhbXAgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fdmFyaWF0aW9uVkJPQ3VsbFRpY2sgPSAtMTtcbiAgICAgIHRoaXMuX19pc1ZhcmlhdGlvbkRhdGFEaXJ0eSA9IGZhbHNlO1xuICAgICAgdGhpcy5fZW5zdXJlSW5zdGFuY2VTaWRCYXNlKCk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG5cbiAgICB0aGlzLl9fdmFyaWF0aW9uVkJPVWlkID0gY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVmVydGV4QnVmZmVyRnJvbVR5cGVkQXJyYXkoZW50aXR5SW5mbyk7XG4gICAgdGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm8gPSBlbnRpdHlJbmZvO1xuICAgIHRoaXMuX192YXJpYXRpb25FbnRpdHlVSURzID0gZW50aXR5VUlEcztcbiAgICB0aGlzLl9fdmFyaWF0aW9uVkJPQ29udGVudCA9IGVudGl0eUluZm8uc2xpY2UoKTtcbiAgICB0aGlzLl9fcGFja2VkVmFyaWF0aW9uRW50aXR5SW5mbyA9IG5ldyBVaW50MzJBcnJheShlbnRpdHlJbmZvLmxlbmd0aCk7XG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT0luc3RhbmNlQ291bnQgPSBpbnN0YW5jZU51bTtcbiAgICB0aGlzLl9fdmFyaWF0aW9uVkJPQ3VsbGVkRW50aXR5U3RhbXAgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxUaWNrID0gLTE7XG4gICAgdGhpcy5fX2lzVmFyaWF0aW9uRGF0YURpcnR5ID0gZmFsc2U7XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQYWNrcyB0aGUgaW5zdGFuY2UgdmFyaWF0aW9uIGRhdGEgb2YgdGhlIGluc3RhbmNlcyB0aGF0IHdlcmUgbm90IGN1bGxlZCBpbiBhIHJlbmRlciBwYXNzXG4gICAqIGludG8gdGhlIGZyb250IG9mIHRoZSB2YXJpYXRpb24gVkJPLCBzbyB0aGF0IGFuIGluc3RhbmNlZCBkcmF3IGNhbGwgcmVuZGVycyBvbmx5IHRoZW0uXG4gICAqIFRoZSBWQk8gaXMgcmV3cml0dGVuIG9ubHkgd2hlbiBpdHMgY29udGVudCBjaGFuZ2VzLiBXZWJHTCBvbmx5LlxuICAgKlxuICAgKiBJbnN0YW5jZXMgd2hvc2UgZW50aXRpZXMgYXJlIG5vdCBoYW5kbGVkIGJ5IHRoZSByZW5kZXIgcGFzcydzIGN1bGxpbmcga2VlcCBiZWluZyBkcmF3bi5cbiAgICpcbiAgICogQHBhcmFtIGN1bGxlZEVudGl0eVN0YW1wIC0gUGVyLUVudGl0eVVJRCBzdGFtcHMgd3JpdHRlbiBieSB0aGUgY3VsbGluZyBvZiB0aGUgcmVuZGVyIHBhc3NcbiAgICogICAgICAgICAgICAgICAgICAgICAgICAgICAgKHVuZGVmaW5lZDogZHJhdyBhbGwgdGhlIGluc3RhbmNlcylcbiAgICogQHBhcmFtIGN1bGxUaWNrIC0gVGhlIHN0YW1wIHZhbHVlIG9mIHRoZSBsYXRlc3QgY3VsbGluZyBvZiB0aGUgcmVuZGVyIHBhc3NcbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiB0aGUgaW5zdGFuY2VzIHRvIGRyYXdcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfcGFja1Zpc2libGVJbnN0YW5jZXNUb1ZhcmlhdGlvblZCTyhjdWxsZWRFbnRpdHlTdGFtcDogVWludDMyQXJyYXkgfCB1bmRlZmluZWQsIGN1bGxUaWNrOiBudW1iZXIpOiBudW1iZXIge1xuICAgIGlmICh0aGlzLl9faXNJbnN0YW5jZVNpZFRleHR1cmVNb2RlKCkpIHtcbiAgICAgIHJldHVybiB0aGlzLl9wYWNrVmlzaWJsZUluc3RhbmNlc1RvSW5zdGFuY2VSZW1hcChjdWxsZWRFbnRpdHlTdGFtcCwgY3VsbFRpY2spO1xuICAgIH1cbiAgICBjb25zdCBlbnRpdHlJbmZvID0gdGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm87XG4gICAgY29uc3QgZW50aXR5VUlEcyA9IHRoaXMuX192YXJpYXRpb25FbnRpdHlVSURzO1xuICAgIGNvbnN0IHZib0NvbnRlbnQgPSB0aGlzLl9fdmFyaWF0aW9uVkJPQ29udGVudDtcbiAgICBjb25zdCBwYWNrZWQgPSB0aGlzLl9fcGFja2VkVmFyaWF0aW9uRW50aXR5SW5mbztcbiAgICBpZiAoXG4gICAgICBlbnRpdHlJbmZvID09PSB1bmRlZmluZWQgfHxcbiAgICAgIGVudGl0eVVJRHMgPT09IHVuZGVmaW5lZCB8fFxuICAgICAgdmJvQ29udGVudCA9PT0gdW5kZWZpbmVkIHx8XG4gICAgICBwYWNrZWQgPT09IHVuZGVmaW5lZCB8fFxuICAgICAgdGhpcy5fX3ZhcmlhdGlvblZCT1VpZCA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWRcbiAgICApIHtcbiAgICAgIHJldHVybiB0aGlzLl9fYmVsb25nVG9FbnRpdGllcy5sZW5ndGg7XG4gICAgfVxuXG4gICAgLy8gQWxsIHRoZSBwcmltaXRpdmVzIG9mIHRoaXMgbWVzaCBzaGFyZSB0aGUgdmFyaWF0aW9uIFZCTywgc28gaXQgaXMgcGFja2VkIG9uY2UgcGVyIGN1bGxpbmcgcmVzdWx0LlxuICAgIGlmIChjdWxsZWRFbnRpdHlTdGFtcCA9PT0gdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxlZEVudGl0eVN0YW1wICYmIGN1bGxUaWNrID09PSB0aGlzLl9fdmFyaWF0aW9uVkJPQ3VsbFRpY2spIHtcbiAgICAgIHJldHVybiB0aGlzLl9fdmFyaWF0aW9uVkJPSW5zdGFuY2VDb3VudDtcbiAgICB9XG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxlZEVudGl0eVN0YW1wID0gY3VsbGVkRW50aXR5U3RhbXA7XG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxUaWNrID0gY3VsbFRpY2s7XG5cbiAgICBjb25zdCBpbnN0YW5jZU51bSA9IGVudGl0eVVJRHMubGVuZ3RoO1xuICAgIGxldCBjb3VudCA9IDA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbnN0YW5jZU51bTsgaSsrKSB7XG4gICAgICBpZiAoY3VsbGVkRW50aXR5U3RhbXAgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBjb25zdCBlbnRpdHlVSUQgPSBlbnRpdHlVSURzW2ldO1xuICAgICAgICBpZiAoZW50aXR5VUlEIDwgY3VsbGVkRW50aXR5U3RhbXAubGVuZ3RoICYmIGN1bGxlZEVudGl0eVN0YW1wW2VudGl0eVVJRF0gPT09IGN1bGxUaWNrKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGNvbnN0IHNyYyA9IDQgKiBpO1xuICAgICAgY29uc3QgZHN0ID0gNCAqIGNvdW50O1xuICAgICAgcGFja2VkW2RzdCArIDBdID0gZW50aXR5SW5mb1tzcmMgKyAwXTtcbiAgICAgIHBhY2tlZFtkc3QgKyAxXSA9IGVudGl0eUluZm9bc3JjICsgMV07XG4gICAgICBwYWNrZWRbZHN0ICsgMl0gPSBlbnRpdHlJbmZvW3NyYyArIDJdO1xuICAgICAgcGFja2VkW2RzdCArIDNdID0gZW50aXR5SW5mb1tzcmMgKyAzXTtcbiAgICAgIGNvdW50Kys7XG4gICAgfVxuXG4gICAgY29uc3QgcGFja2VkTGVuZ3RoID0gNCAqIGNvdW50O1xuICAgIGxldCBjaGFuZ2VkID0gZmFsc2U7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwYWNrZWRMZW5ndGg7IGkrKykge1xuICAgICAgaWYgKHBhY2tlZFtpXSAhPT0gdmJvQ29udGVudFtpXSkge1xuICAgICAgICBjaGFuZ2VkID0gdHJ1ZTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChjaGFuZ2VkKSB7XG4gICAgICBjb25zdCBwYWNrZWREYXRhID0gcGFja2VkLnN1YmFycmF5KDAsIHBhY2tlZExlbmd0aCk7XG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnVwZGF0ZVZlcnRleEJ1ZmZlcldpdGhUeXBlZEFycmF5KHRoaXMuX192YXJpYXRpb25WQk9VaWQsIHBhY2tlZERhdGEpO1xuICAgICAgdmJvQ29udGVudC5zZXQocGFja2VkRGF0YSk7XG4gICAgfVxuICAgIHRoaXMuX192YXJpYXRpb25WQk9JbnN0YW5jZUNvdW50ID0gY291bnQ7XG5cbiAgICByZXR1cm4gY291bnQ7XG4gIH1cblxuICAvKipcbiAgICogUGFja3MgdGhlIHZpc2libGUgaW5zdGFuY2VzIGludG8gdGhlIGVuZ2luZS13aWRlIHJlbWFwIHRhYmxlIHNvIHRoYXQgdGhlIHNoYWRlciBjYW5cbiAgICogcmVzb2x2ZSBgaW5zdGFuY2VCYXNlICsgZ2xfSW5zdGFuY2VJRGAgdG8gYSBzdGFibGUgU0lEIHNsb3QuIFdlYkdMIG11bHRpLWRyYXcgb25seS5cbiAgICpcbiAgICogQHBhcmFtIGN1bGxlZEVudGl0eVN0YW1wIC0gUGVyLUVudGl0eVVJRCBzdGFtcHMgd3JpdHRlbiBieSB0aGUgcmVuZGVyIHBhc3MgY3VsbGluZ1xuICAgKiBAcGFyYW0gY3VsbFRpY2sgLSBUaGUgc3RhbXAgdmFsdWUgb2YgdGhlIGxhdGVzdCBjdWxsaW5nIG9mIHRoZSByZW5kZXIgcGFzc1xuICAgKiBAcmV0dXJucyBUaGUgbnVtYmVyIG9mIHZpc2libGUgaW5zdGFuY2VzXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3BhY2tWaXNpYmxlSW5zdGFuY2VzVG9JbnN0YW5jZVJlbWFwKGN1bGxlZEVudGl0eVN0YW1wOiBVaW50MzJBcnJheSB8IHVuZGVmaW5lZCwgY3VsbFRpY2s6IG51bWJlcik6IG51bWJlciB7XG4gICAgY29uc3QgZW50aXR5VUlEcyA9IHRoaXMuX192YXJpYXRpb25FbnRpdHlVSURzO1xuICAgIGlmIChlbnRpdHlVSURzID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fYmVsb25nVG9FbnRpdGllcy5sZW5ndGg7XG4gICAgfVxuICAgIGlmICh0aGlzLl9faW5zdGFuY2VTaWRCYXNlIDwgMCkge1xuICAgICAgdGhpcy5fZW5zdXJlSW5zdGFuY2VTaWRCYXNlKCk7XG4gICAgfVxuICAgIGlmIChjdWxsZWRFbnRpdHlTdGFtcCA9PT0gdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxlZEVudGl0eVN0YW1wICYmIGN1bGxUaWNrID09PSB0aGlzLl9fdmFyaWF0aW9uVkJPQ3VsbFRpY2spIHtcbiAgICAgIHJldHVybiB0aGlzLl9fdmFyaWF0aW9uVkJPSW5zdGFuY2VDb3VudDtcbiAgICB9XG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxlZEVudGl0eVN0YW1wID0gY3VsbGVkRW50aXR5U3RhbXA7XG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT0N1bGxUaWNrID0gY3VsbFRpY2s7XG5cbiAgICBjb25zdCB0YWJsZSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZTtcbiAgICBjb25zdCBiYXNlID0gdGhpcy5fX2luc3RhbmNlU2lkQmFzZTtcbiAgICBjb25zdCBpbnN0YW5jZU51bSA9IGVudGl0eVVJRHMubGVuZ3RoO1xuICAgIGxldCBjb3VudCA9IDA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbnN0YW5jZU51bTsgaSsrKSB7XG4gICAgICBpZiAoY3VsbGVkRW50aXR5U3RhbXAgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBjb25zdCBlbnRpdHlVSUQgPSBlbnRpdHlVSURzW2ldO1xuICAgICAgICBpZiAoZW50aXR5VUlEIDwgY3VsbGVkRW50aXR5U3RhbXAubGVuZ3RoICYmIGN1bGxlZEVudGl0eVN0YW1wW2VudGl0eVVJRF0gPT09IGN1bGxUaWNrKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHRhYmxlLnNldFJlbWFwKGJhc2UgKyBjb3VudCwgaSk7XG4gICAgICBjb3VudCsrO1xuICAgIH1cbiAgICB0aGlzLl9fdmFyaWF0aW9uVkJPSW5zdGFuY2VDb3VudCA9IGNvdW50O1xuXG4gICAgcmV0dXJuIGNvdW50O1xuICB9XG5cbiAgLy8vXG4gIC8vLyBQdWJsaWMgV2ViR0wtcmVsYXRlZCBNZXRob2RzXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBEZWxldGVzIHRoZSB2YXJpYXRpb24gVkJPIChWZXJ0ZXggQnVmZmVyIE9iamVjdCkuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdXBkYXRlZCwgZmFsc2UgaWYgbm90IGNoYW5nZWQgKG5vdCBkaXJ0eSlcbiAgICogQGludGVybmFsXG4gICAqL1xuICBkZWxldGVWYXJpYXRpb25WQk8oKTogYm9vbGVhbiB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGlmICh0aGlzLl9fdmFyaWF0aW9uVkJPVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVmVydGV4QnVmZmVyKHRoaXMuX192YXJpYXRpb25WQk9VaWQpO1xuICAgICAgdGhpcy5fX3ZhcmlhdGlvblZCT1VpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgICAgdGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm8gPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fdmFyaWF0aW9uRW50aXR5VUlEcyA9IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX192YXJpYXRpb25WQk9Db250ZW50ID0gdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX3BhY2tlZFZhcmlhdGlvbkVudGl0eUluZm8gPSB1bmRlZmluZWQ7XG5cbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgVkFPIChWZXJ0ZXggQXJyYXkgT2JqZWN0KSBmb3IgYWxsIHByaW1pdGl2ZXMgaW4gdGhpcyBtZXNoLlxuICAgKi9cbiAgcHVibGljIHVwZGF0ZVZBTygpOiB2b2lkIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgaWYgKHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBjcmVhdGUgYW5kIHVwZGF0ZSBWQU9cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuX19wcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSB0aGlzLl9fcHJpbWl0aXZlc1tpXTtcbiAgICAgIGNvbnN0IG11bHRpRHJhd0dyb3VwID0gcHJpbWl0aXZlLl9tdWx0aURyYXdHcm91cDtcbiAgICAgIGlmIChtdWx0aURyYXdHcm91cD8udmVydGV4SGFuZGxlcyAhPSBudWxsKSB7XG4gICAgICAgIC8vIEFsbCBtZW1iZXJzIG9mIGEgbXVsdGktZHJhdyBncm91cCBzaGFyZSB0aGUgZ3JvdXAgVkFPLlxuICAgICAgICB0aGlzLl9fdmFvVWlkc1tpXSA9IG11bHRpRHJhd0dyb3VwLnZlcnRleEhhbmRsZXMudmFvSGFuZGxlO1xuICAgICAgICB0aGlzLl9fbXVsdGlEcmF3VmFvSW5kaWNlcy5hZGQoaSk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgdmVydGV4SGFuZGxlcyA9IHByaW1pdGl2ZS52ZXJ0ZXhIYW5kbGVzIGFzIFZlcnRleEhhbmRsZXM7XG4gICAgICBpZiAoSXMudW5kZWZpbmVkKHZlcnRleEhhbmRsZXMpKSB7XG4gICAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oJ05lZWQgdG8gY3JlYXRlIDNEQVBJVmVydGV4RGF0YSBiZWZvcmUgdXBkYXRlIFZBTycpO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgaWYgKFxuICAgICAgICBOdW1iZXIuaXNOYU4odGhpcy5fX3Zhb1VpZHNbaV0pIHx8XG4gICAgICAgIHRoaXMuX192YW9VaWRzW2ldID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCB8fFxuICAgICAgICB2ZXJ0ZXhIYW5kbGVzLnZhb0hhbmRsZSA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWRcbiAgICAgICkge1xuICAgICAgICB0aGlzLl9fdmFvVWlkc1tpXSA9IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZVZlcnRleEFycmF5KCkhO1xuICAgICAgICB2ZXJ0ZXhIYW5kbGVzLnZhb0hhbmRsZSA9IHRoaXMuX192YW9VaWRzW2ldO1xuICAgICAgfVxuXG4gICAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXRWZXJ0ZXhEYXRhVG9QaXBlbGluZSh2ZXJ0ZXhIYW5kbGVzLCBwcmltaXRpdmUsIHRoaXMuX192YXJpYXRpb25WQk9VaWQpO1xuICAgIH1cblxuICAgIC8vIHJlbW92ZSB1c2VsZXNzIFZBTy4gR3JvdXAgVkFPcyBhcmUgb3duZWQgYnkgdGhlIE11bHRpRHJhd1JlcG9zaXRvcnkgYW5kIG11c3Qgbm90IGJlIGRlbGV0ZWQgaGVyZS5cbiAgICBjb25zdCBtdWx0aURyYXdSZXBvc2l0b3J5ID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0TXVsdGlEcmF3UmVwb3NpdG9yeSh0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCByZW1vdmVkSGFuZGxlcyA9IG5ldyBTZXQ8Q0dBUElSZXNvdXJjZUhhbmRsZT4oKTtcbiAgICBmb3IgKGxldCBpID0gdGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoOyBpIDwgdGhpcy5fX3Zhb1VpZHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHZhb1VpZCA9IHRoaXMuX192YW9VaWRzW2ldO1xuICAgICAgaWYgKHZhb1VpZCAmJiAhbXVsdGlEcmF3UmVwb3NpdG9yeS5oYXNWYW9IYW5kbGUodmFvVWlkKSkge1xuICAgICAgICBpZiAoIXJlbW92ZWRIYW5kbGVzLmhhcyh2YW9VaWQpKSB7XG4gICAgICAgICAgcmVtb3ZlZEhhbmRsZXMuYWRkKHZhb1VpZCk7XG4gICAgICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVmVydGV4QXJyYXkodmFvVWlkKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgdGhpcy5fX3Zhb1VpZHNbaV0gPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlcyBhbGwgVkFPIChWZXJ0ZXggQXJyYXkgT2JqZWN0KSByZXNvdXJjZXMgZm9yIHRoaXMgbWVzaC5cbiAgICogR3JvdXAgVkFPcyBhcmUgb3duZWQgYnkgdGhlIE11bHRpRHJhd1JlcG9zaXRvcnkgYW5kIGFyZSBza2lwcGVkLlxuICAgKi9cbiAgcHVibGljIGRlbGV0ZVZBTygpIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgaWYgKHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID09IG51bGwpIHtcbiAgICAgIHRoaXMuX192YW9VaWRzLmxlbmd0aCA9IDA7XG4gICAgICB0aGlzLl9fbXVsdGlEcmF3VmFvSW5kaWNlcy5jbGVhcigpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBtdWx0aURyYXdSZXBvc2l0b3J5ID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0TXVsdGlEcmF3UmVwb3NpdG9yeSh0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCBkZWxldGVkSGFuZGxlcyA9IG5ldyBTZXQ8Q0dBUElSZXNvdXJjZUhhbmRsZT4oKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuX192YW9VaWRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCB2YW9VaWQgPSB0aGlzLl9fdmFvVWlkc1tpXTtcbiAgICAgIGlmICh2YW9VaWQgJiYgIWRlbGV0ZWRIYW5kbGVzLmhhcyh2YW9VaWQpICYmICFtdWx0aURyYXdSZXBvc2l0b3J5Lmhhc1Zhb0hhbmRsZSh2YW9VaWQpKSB7XG4gICAgICAgIGRlbGV0ZWRIYW5kbGVzLmFkZCh2YW9VaWQpO1xuICAgICAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVWZXJ0ZXhBcnJheSh2YW9VaWQpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX3Zhb1VpZHNbaV0gPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICB9XG4gICAgdGhpcy5fX211bHRpRHJhd1Zhb0luZGljZXMuY2xlYXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhcnMgdGhlIFZBTyBlbnRyaWVzIHRoYXQgcG9pbnQgYXQgbXVsdGktZHJhdyBncm91cCBWQU9zLiBUaGUgZ3JvdXBzIG93biB0aG9zZVxuICAgKiBWQU9zIGFuZCBkZWxldGUgdGhlbSwgc28gdGhlIG1lc2ggbXVzdCBmb3JnZXQgdGhlbSBiZWZvcmUgdGhlIGdyb3VwIGlzIHJlbGVhc2VkLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jbGVhck11bHRpRHJhd1Zhb1VpZHMoKTogdm9pZCB7XG4gICAgZm9yIChjb25zdCBpbmRleCBvZiB0aGlzLl9fbXVsdGlEcmF3VmFvSW5kaWNlcykge1xuICAgICAgaWYgKGluZGV4IDwgdGhpcy5fX3Zhb1VpZHMubGVuZ3RoKSB7XG4gICAgICAgIHRoaXMuX192YW9VaWRzW2luZGV4XSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fbXVsdGlEcmF3VmFvSW5kaWNlcy5jbGVhcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIHJheSBjYXN0aW5nIGFnYWluc3QgdGhpcyBtZXNoIHRvIGZpbmQgaW50ZXJzZWN0aW9uIHBvaW50cy5cbiAgICogQHBhcmFtIHNyY1BvaW50SW5Mb2NhbCAtIFRoZSByYXkgb3JpZ2luIHBvaW50IGluIGxvY2FsIHNwYWNlXG4gICAqIEBwYXJhbSBkaXJlY3Rpb25JbkxvY2FsIC0gVGhlIHJheSBkaXJlY3Rpb24gaW4gbG9jYWwgc3BhY2VcbiAgICogQHBhcmFtIGRvdFRocmVzaG9sZCAtIFRoZSBkb3QgcHJvZHVjdCB0aHJlc2hvbGQgZm9yIGJhY2stZmFjZSBjdWxsaW5nIChkZWZhdWx0OiAwKVxuICAgKiBAcmV0dXJucyBSYXkgY2FzdGluZyByZXN1bHQgd2l0aCBpbnRlcnNlY3Rpb24gaW5mb3JtYXRpb25cbiAgICovXG4gIHB1YmxpYyBjYXN0UmF5KHNyY1BvaW50SW5Mb2NhbDogSVZlY3RvcjMsIGRpcmVjdGlvbkluTG9jYWw6IElWZWN0b3IzLCBkb3RUaHJlc2hvbGQgPSAwKTogUmF5Y2FzdFJlc3VsdEV4MSB7XG4gICAgbGV0IGZpbmFsU2hvcnRlc3RJbnRlcnNlY3RlZFBvc1ZlYzM6IElWZWN0b3IzIHwgdW5kZWZpbmVkO1xuICAgIGxldCBmaW5hbFNob3J0ZXN0VCA9IE51bWJlci5NQVhfVkFMVUU7XG4gICAgbGV0IHUgPSAwO1xuICAgIGxldCB2ID0gMDtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLl9fcHJpbWl0aXZlcykge1xuICAgICAgY29uc3QgcmVzdWx0ID0gcHJpbWl0aXZlLmNhc3RSYXkoXG4gICAgICAgIHNyY1BvaW50SW5Mb2NhbCxcbiAgICAgICAgZGlyZWN0aW9uSW5Mb2NhbCxcbiAgICAgICAgdHJ1ZSxcbiAgICAgICAgdHJ1ZSxcbiAgICAgICAgZG90VGhyZXNob2xkLFxuICAgICAgICB0aGlzLl9faGFzRmFjZU5vcm1hbFxuICAgICAgKTtcbiAgICAgIGlmIChJcy5kZWZpbmVkKHJlc3VsdC5kYXRhKSAmJiByZXN1bHQuZGF0YT8udCA8IGZpbmFsU2hvcnRlc3RUKSB7XG4gICAgICAgIGZpbmFsU2hvcnRlc3RUID0gcmVzdWx0LmRhdGEudDtcbiAgICAgICAgZmluYWxTaG9ydGVzdEludGVyc2VjdGVkUG9zVmVjMyA9IHJlc3VsdC5kYXRhLnBvc2l0aW9uITtcbiAgICAgICAgdSA9IHJlc3VsdC5kYXRhLnU7XG4gICAgICAgIHYgPSByZXN1bHQuZGF0YS52O1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChJcy5kZWZpbmVkKGZpbmFsU2hvcnRlc3RJbnRlcnNlY3RlZFBvc1ZlYzMpKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByZXN1bHQ6IHRydWUsXG4gICAgICAgIGRhdGE6IHtcbiAgICAgICAgICB0OiBmaW5hbFNob3J0ZXN0VCxcbiAgICAgICAgICB1LFxuICAgICAgICAgIHYsXG4gICAgICAgICAgcG9zaXRpb246IGZpbmFsU2hvcnRlc3RJbnRlcnNlY3RlZFBvc1ZlYzMsXG4gICAgICAgIH0sXG4gICAgICB9O1xuICAgIH1cbiAgICByZXR1cm4ge1xuICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICB9O1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gQWNjZXNzb3JzXG4gIC8vL1xuICAvLy9cblxuICAvKipcbiAgICogR2V0cyB0aGUgYXJyYXkgb2YgcHJpbWl0aXZlcyBpbiB0aGlzIG1lc2guXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIHByaW1pdGl2ZXNcbiAgICovXG4gIGdldCBwcmltaXRpdmVzKCkge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB1bmlxdWUgaWRlbnRpZmllciBmb3IgdGhpcyBtZXNoLlxuICAgKiBAcmV0dXJucyBUaGUgbWVzaCBVSURcbiAgICovXG4gIGdldCBtZXNoVUlEKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWVzaFVJRDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2YXJpYXRpb24gVkJPIFVJRCBmb3IgaW50ZXJuYWwgdXNlLlxuICAgKiBAcmV0dXJucyBUaGUgdmFyaWF0aW9uIFZCTyByZXNvdXJjZSBoYW5kbGVcbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX3ZhcmlhdGlvblZCT1VpZCgpOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZhcmlhdGlvblZCT1VpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgaW5zdGFuY2UgdmFyaWF0aW9uIGRhdGEgb2YgdGhlIGluc3RhbmNlcywgYXMgd3JpdHRlbiB0byB0aGUgdmFyaWF0aW9uIFZCTyBieSBgdXBkYXRlVmFyaWF0aW9uVkJPYDpcbiAgICogYFtzY2VuZUdyYXBoU0lELCBza2VsZXRhbFNJRCwgYmxlbmRTaGFwZVNJRCwgMF1gIHBlciBpbnN0YW5jZSwgaW4gdGhlIG9yZGVyIG9mIGBtZXNoRW50aXRpZXNJbm5lcmAuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF92YXJpYXRpb25FbnRpdHlJbmZvKCk6IFVpbnQzMkFycmF5IHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm87XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgaW5zdGFuY2VzIG9mIHRoaXMgbWVzaCBjYW4gYmUgY3VsbGVkIG9uIHRoZSBHUFUgKFdlYkdQVSBHUFUgY3VsbGluZykuXG4gICAqIFRoZSBib3VuZGluZyBib3hlcyBvZiB0aGUgZGVmb3JtZWQgaW5zdGFuY2VzIChza2lubmluZywgYmxlbmQgc2hhcGVzKSBkZXBlbmQgb24gdGhlIGRlZm9ybWF0aW9uOiB0aGV5IGFyZSBjdWxsZWQgb25cbiAgICogdGhlIEdQVSBvbmx5IHdoZW4gdGhlaXIgdmVydGljZXMgYXJlIGRlZm9ybWVkIGJ5IHRoZSBjb21wdXRlIHNoYWRlciAoYENvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWRgIGFuZFxuICAgKiBgX2lzQ29tcHV0ZURlZm9ybWFibGVgKSwgd2hpY2ggY29tcHV0ZXMgdGhlaXIgYm91bmRpbmcgYm94ZXMuIE90aGVyd2lzZSB0aGV5IGFyZSBjdWxsZWQgb24gdGhlIENQVS5cbiAgICogVXBkYXRlZCBieSBgdXBkYXRlVmFyaWF0aW9uVkJPYC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX2lzR3B1Q3VsbGFibGUoKTogYm9vbGVhbiB7XG4gICAgaWYgKCF0aGlzLl9faGFzSW5zdGFuY2VzKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmICghdGhpcy5fbmVlZHNDb21wdXRlRGVmb3JtYXRpb24pIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2VuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkICYmIHRoaXMuX2lzQ29tcHV0ZURlZm9ybWFibGU7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgdmVydGljZXMgb2YgdGhlIGluc3RhbmNlcyBhcmUgZGVmb3JtZWQgd2hlbiBkcmF3bjogYW4gaW5zdGFuY2UgaGFzIGEgc2tlbGV0YWwgY29tcG9uZW50LCBvciBhIGJsZW5kXG4gICAqIHNoYXBlIGNvbXBvbmVudCB3aGlsZSBhIHByaW1pdGl2ZSBoYXMgbW9ycGggdGFyZ2V0cy4gVXBkYXRlZCBieSBgdXBkYXRlVmFyaWF0aW9uVkJPYC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX25lZWRzQ29tcHV0ZURlZm9ybWF0aW9uKCk6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLl9faGFzU2tlbGV0YWxJbnN0YW5jZSkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIGlmICghdGhpcy5fX2hhc0JsZW5kU2hhcGVJbnN0YW5jZSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuX19wcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBpZiAodGhpcy5fX3ByaW1pdGl2ZXNbaV0udGFyZ2V0cy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgY29tcHV0ZSBzaGFkZXIgb2YgdGhlIFdlYkdQVSBHUFUgY3VsbGluZyBjYW4gZGVmb3JtIHRoZSB2ZXJ0aWNlcyBvZiB0aGlzIG1lc2ggbGlrZSB0aGUgdmVydGV4IHNoYWRlcnNcbiAgICogZG8gKHByb2Nlc3NHZW9tZXRyeSk6IGV2ZXJ5IHByaW1pdGl2ZSBoYXMgYSBQT1NJVElPTiBhdHRyaWJ1dGUsIHBsdXMgSk9JTlRTXzAgYW5kIFdFSUdIVFNfMCB3aGVuIGFuIGluc3RhbmNlIGlzXG4gICAqIHNraW5uZWQsIGFuZCBldmVyeSBtb3JwaCB0YXJnZXQgaGFzIGEgUE9TSVRJT04gYXR0cmlidXRlLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfaXNDb21wdXRlRGVmb3JtYWJsZSgpOiBib29sZWFuIHtcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fY29tcHV0ZURlZm9ybWFibGVQcmltaXRpdmVDb3VudCA9PT0gdGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoICYmXG4gICAgICB0aGlzLl9fY29tcHV0ZURlZm9ybWFibGVQb3NpdGlvblVwZGF0ZUNvdW50ID09PSB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCAmJlxuICAgICAgdGhpcy5fX2NvbXB1dGVEZWZvcm1hYmxlSGFzU2tlbGV0YWwgPT09IHRoaXMuX19oYXNTa2VsZXRhbEluc3RhbmNlXG4gICAgKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2lzQ29tcHV0ZURlZm9ybWFibGU7XG4gICAgfVxuICAgIHRoaXMuX19jb21wdXRlRGVmb3JtYWJsZVByaW1pdGl2ZUNvdW50ID0gdGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoO1xuICAgIHRoaXMuX19jb21wdXRlRGVmb3JtYWJsZVBvc2l0aW9uVXBkYXRlQ291bnQgPSB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudDtcbiAgICB0aGlzLl9fY29tcHV0ZURlZm9ybWFibGVIYXNTa2VsZXRhbCA9IHRoaXMuX19oYXNTa2VsZXRhbEluc3RhbmNlO1xuICAgIHRoaXMuX19pc0NvbXB1dGVEZWZvcm1hYmxlID0gdGhpcy5fX2NoZWNrQ29tcHV0ZURlZm9ybWFibGUoKTtcbiAgICByZXR1cm4gdGhpcy5fX2lzQ29tcHV0ZURlZm9ybWFibGU7XG4gIH1cblxuICBwcml2YXRlIF9fY2hlY2tDb21wdXRlRGVmb3JtYWJsZSgpOiBib29sZWFuIHtcbiAgICBpZiAodGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IGhhc0F0dHJpYnV0ZSA9IChzZW1hbnRpY3M6IHN0cmluZ1tdLCBuYW1lOiBzdHJpbmcpID0+IHNlbWFudGljcy5zb21lKHMgPT4gcy5zcGxpdCgnLicpWzBdID09PSBuYW1lKTtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLl9fcHJpbWl0aXZlcykge1xuICAgICAgY29uc3Qgc2VtYW50aWNzID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcztcbiAgICAgIGlmICghaGFzQXR0cmlidXRlKHNlbWFudGljcywgJ1BPU0lUSU9OJykpIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgfVxuICAgICAgaWYgKFxuICAgICAgICB0aGlzLl9faGFzU2tlbGV0YWxJbnN0YW5jZSAmJlxuICAgICAgICAoIWhhc0F0dHJpYnV0ZShzZW1hbnRpY3MsICdKT0lOVFNfMCcpIHx8ICFoYXNBdHRyaWJ1dGUoc2VtYW50aWNzLCAnV0VJR0hUU18wJykpXG4gICAgICApIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgfVxuICAgICAgZm9yIChjb25zdCB0YXJnZXQgb2YgcHJpbWl0aXZlLnRhcmdldHMpIHtcbiAgICAgICAgbGV0IGhhc1Bvc2l0aW9uID0gZmFsc2U7XG4gICAgICAgIGZvciAoY29uc3Qgc2VtYW50aWMgb2YgdGFyZ2V0LmtleXMoKSkge1xuICAgICAgICAgIGlmIChzZW1hbnRpYy5zcGxpdCgnLicpWzBdID09PSAnUE9TSVRJT04nKSB7XG4gICAgICAgICAgICBoYXNQb3NpdGlvbiA9IHRydWU7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGlmICghaGFzUG9zaXRpb24pIHtcbiAgICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogQ2FsbGVkIHdoZW4gcHJpbWl0aXZlIHBvc2l0aW9uIGRhdGEgaXMgdXBkYXRlZC5cbiAgICogVXBkYXRlcyB0aGUgcG9zaXRpb24gdXBkYXRlIGNvdW50ZXIgYW5kIG1vdmVzIHJlbGF0ZWQgZW50aXRpZXMgdG8gTG9hZCBzdGFnZS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfb25QcmltaXRpdmVQb3NpdGlvblVwZGF0ZWQoKSB7XG4gICAgdGhpcy5fX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQrKztcbiAgICBNZXNoLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uKys7XG4gICAgZm9yIChjb25zdCBlbnRpdHkgb2YgdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMpIHtcbiAgICAgIC8vIFRoZSB2ZXJ0ZXggZGF0YSBoYXMgdG8gYmUgcmVjcmVhdGVkIGluIHRoZSBMb2FkIHN0YWdlLiBtYXJrTmVlZHNMb2FkIGFsc28ga2VlcHMgdGhlXG4gICAgICAvLyBzdGFnZSBydW5uaW5nIHdoaWxlIHRoZSBzY2VuZSBpcyBvdGhlcndpc2Ugc3RhdGljLlxuICAgICAgZW50aXR5LmdldE1lc2hSZW5kZXJlcigpLm1hcmtOZWVkc0xvYWQoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcHJpbWl0aXZlIHBvc2l0aW9uIHVwZGF0ZSBjb3VudC5cbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiB0aW1lcyBwcmltaXRpdmUgcG9zaXRpb25zIGhhdmUgYmVlbiB1cGRhdGVkXG4gICAqL1xuICBnZXQgcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBBQUJCIGluIGxvY2FsIHNwYWNlLlxuICAgKi9cbiAgZ2V0IEFBQkIoKTogQUFCQiB7XG4gICAgaWYgKHRoaXMuX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50ICE9PSB0aGlzLl9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb25Gb3JBQUJCKSB7XG4gICAgICB0aGlzLl9fbG9jYWxBQUJCLmluaXRpYWxpemUoKTtcbiAgICAgIHRoaXMuX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbkZvckFBQkIgPSB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudDtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2xvY2FsQUFCQi5pc1ZhbmlsbGEoKSkge1xuICAgICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgdGhpcy5fX3ByaW1pdGl2ZXMpIHtcbiAgICAgICAgdGhpcy5fX2xvY2FsQUFCQi5tZXJnZUFBQkIocHJpbWl0aXZlLkFBQkIpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB0aGlzLl9fbG9jYWxBQUJCO1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLyBGcmllbmQgTWVtYmVyc1xuICAvLy9cbiAgLy8vXG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gUHJpdmF0ZSBNZW1iZXJzXG4gIC8vL1xuICAvLy9cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyBtb3JwaCB0YXJnZXQgcHJpbWl0aXZlcyBieSBibGVuZGluZyB2ZXJ0ZXggYXR0cmlidXRlcy5cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jYWxjTW9ycGhQcmltaXRpdmVzKCkge1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG1vcnBoUHJpbWl0aXZlID0gdGhpcy5fX21vcnBoUHJpbWl0aXZlc1tpXTtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHRoaXMuX19wcmltaXRpdmVzW2ldO1xuICAgICAgY29uc3QgdGFyZ2V0MEF0dHJpYnV0ZXMgPSBwcmltaXRpdmUudGFyZ2V0c1swXTtcbiAgICAgIHRhcmdldDBBdHRyaWJ1dGVzLmZvckVhY2goKF9hY2Nlc3Nvciwgc2VtYW50aWMpID0+IHtcbiAgICAgICAgY29uc3QgbW9ycGhBY2Nlc3NvciA9IG1vcnBoUHJpbWl0aXZlLmdldEF0dHJpYnV0ZShzZW1hbnRpYykhO1xuICAgICAgICBjb25zdCBlbGVtZW50Q291bnQgPSBtb3JwaEFjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBlbGVtZW50Q291bnQ7IGorKykge1xuICAgICAgICAgIG1vcnBoQWNjZXNzb3Iuc2V0RWxlbWVudEZyb21TYW1lQ29tcG9zaXRpb25BY2Nlc3NvcihqLCBwcmltaXRpdmUuZ2V0QXR0cmlidXRlKHNlbWFudGljKSEpO1xuICAgICAgICB9XG4gICAgICB9KTtcblxuICAgICAgLy8gcHJpbWl0aXZlLnRhcmdldHMuZm9yRWFjaCgodGFyZ2V0QXR0cmlidXRlcywgayk9PntcbiAgICAgIC8vICAgdGFyZ2V0QXR0cmlidXRlcy5mb3JFYWNoKChhY2Nlc3Nvciwgc2VtYW50aWMpID0+IHtcbiAgICAgIC8vICAgICBjb25zdCBtb3JwaEFjY2Vzc29yID0gbW9ycGhQcmltaXRpdmUuZ2V0QXR0cmlidXRlKHNlbWFudGljKSE7XG4gICAgICAvLyAgICAgY29uc3QgZWxlbWVudENvdW50ID0gbW9ycGhBY2Nlc3Nvci5lbGVtZW50Q291bnQ7XG4gICAgICAvLyAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBlbGVtZW50Q291bnQ7IGorKykge1xuICAgICAgLy8gICAgICAgbW9ycGhBY2Nlc3Nvci5hZGRFbGVtZW50RnJvbVNhbWVDb21wb3NpdGlvbkFjY2Vzc29yKGosIGFjY2Vzc29yLCB0aGlzLndlaWdodHNba10pO1xuICAgICAgLy8gICAgIH1cbiAgICAgIC8vICAgfSk7XG4gICAgICAvLyB9KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfY2FsY1RhbmdlbnRzKCkge1xuICAgIGlmICghdGhpcy5fX3VzZVByZUNhbGN1bGF0ZWRUYW5nZW50KCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgdGhpcy5fX3ByaW1pdGl2ZXMpIHtcbiAgICAgIGNvbnN0IHRhbmdlbnRJZHggPSBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzLmluZGV4T2YoVmVydGV4QXR0cmlidXRlLlRhbmdlbnQuWFlaKTtcbiAgICAgIGlmICh0YW5nZW50SWR4ICE9PSAtMSAmJiB0aGlzLnRhbmdlbnRDYWxjdWxhdGlvbk1vZGUgPT09IDIpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCB0ZXhjb29yZElkeCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MuaW5kZXhPZihWZXJ0ZXhBdHRyaWJ1dGUuVGV4Y29vcmQwLlhZKTtcbiAgICAgIGNvbnN0IG5vcm1hbElkeCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MuaW5kZXhPZihWZXJ0ZXhBdHRyaWJ1dGUuTm9ybWFsLlhZWik7XG4gICAgICBpZiAodGV4Y29vcmRJZHggIT09IC0xICYmIG5vcm1hbElkeCAhPT0gLTEpIHtcbiAgICAgICAgY29uc3QgcG9zaXRpb25JZHggPSBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzLmluZGV4T2YoVmVydGV4QXR0cmlidXRlLlBvc2l0aW9uLlhZWik7XG5cbiAgICAgICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbcG9zaXRpb25JZHhdO1xuICAgICAgICBjb25zdCB0ZXhjb29yZEFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1t0ZXhjb29yZElkeF07XG4gICAgICAgIGNvbnN0IG5vcm1hbEFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1tub3JtYWxJZHhdO1xuICAgICAgICBjb25zdCBpbmRpY2VzQWNjZXNzb3IgPSBwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yO1xuXG4gICAgICAgIGxldCBpbmNyZW1lbnROdW0gPSAzOyAvLyBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlc1xuICAgICAgICBpZiAoXG4gICAgICAgICAgcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUgPT09IFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVTdHJpcCB8fFxuICAgICAgICAgIHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlID09PSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlRmFuXG4gICAgICAgICkge1xuICAgICAgICAgIGluY3JlbWVudE51bSA9IDE7XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCB2ZXJ0ZXhOdW0gPSBwcmltaXRpdmUuZ2V0VmVydGV4Q291bnRBc0luZGljZXNCYXNlZCgpO1xuICAgICAgICBjb25zdCB0YW5nZW50QXR0cmlidXRlQnl0ZVNpemUgPSAocG9zaXRpb25BY2Nlc3Nvci5ieXRlTGVuZ3RoICogNCkgLyAzO1xuICAgICAgICBjb25zdCBidWZmZXIgPSB0aGlzLl9fZW5naW5lLm1lbW9yeU1hbmFnZXIuY3JlYXRlQnVmZmVyT25EZW1hbmQoXG4gICAgICAgICAgQnVmZmVyVXNlLkNQVUdlbmVyaWMsXG4gICAgICAgICAgdGFuZ2VudEF0dHJpYnV0ZUJ5dGVTaXplLFxuICAgICAgICAgIDRcbiAgICAgICAgKTtcbiAgICAgICAgY29uc3QgdGFuZ2VudEJ1ZmZlclZpZXcgPSBidWZmZXJcbiAgICAgICAgICAudGFrZUJ1ZmZlclZpZXcoe1xuICAgICAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogdGFuZ2VudEF0dHJpYnV0ZUJ5dGVTaXplLFxuICAgICAgICAgICAgYnl0ZVN0cmlkZTogMCxcbiAgICAgICAgICB9KVxuICAgICAgICAgIC51bndyYXBGb3JjZSgpO1xuICAgICAgICBjb25zdCB0YW5nZW50QWNjZXNzb3IgPSB0YW5nZW50QnVmZmVyVmlld1xuICAgICAgICAgIC50YWtlQWNjZXNzb3Ioe1xuICAgICAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjNCxcbiAgICAgICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgICAgICBjb3VudDogcG9zaXRpb25BY2Nlc3Nvci5lbGVtZW50Q291bnQsXG4gICAgICAgICAgfSlcbiAgICAgICAgICAudW53cmFwRm9yY2UoKTtcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB2ZXJ0ZXhOdW0gLSAyOyBpICs9IGluY3JlbWVudE51bSkge1xuICAgICAgICAgIGNvbnN0IHBvczAgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMoaSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgICAgY29uc3QgcG9zMSA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhpICsgMSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgICAgY29uc3QgcG9zMiA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhpICsgMiwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgICAgY29uc3QgdXYwID0gdGV4Y29vcmRBY2Nlc3Nvci5nZXRWZWMyKGksIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgICAgICAgIGNvbnN0IHV2MSA9IHRleGNvb3JkQWNjZXNzb3IuZ2V0VmVjMihpICsgMSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgICAgY29uc3QgdXYyID0gdGV4Y29vcmRBY2Nlc3Nvci5nZXRWZWMyKGkgKyAyLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcbiAgICAgICAgICBjb25zdCBub3JtMCA9IG5vcm1hbEFjY2Vzc29yLmdldFZlYzMoaSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG5cbiAgICAgICAgICB0aGlzLl9fY2FsY1RhbmdlbnRGb3IzVmVydGljZXMoaSwgcG9zMCwgcG9zMSwgcG9zMiwgdXYwLCB1djEsIHV2Miwgbm9ybTAsIHRhbmdlbnRBY2Nlc3NvciwgaW5kaWNlc0FjY2Vzc29yKTtcbiAgICAgICAgfVxuICAgICAgICBwcmltaXRpdmUuc2V0VmVydGV4QXR0cmlidXRlKHRhbmdlbnRBY2Nlc3NvciwgVmVydGV4QXR0cmlidXRlLlRhbmdlbnQuWFlaKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyB0YW5nZW50IHZlY3RvcnMgZm9yIGEgdHJpYW5nbGUgY29uc2lzdGluZyBvZiAzIHZlcnRpY2VzLlxuICAgKiBAcGFyYW0gaSAtIFRoZSBzdGFydGluZyB2ZXJ0ZXggaW5kZXhcbiAgICogQHBhcmFtIHBvczAgLSBQb3NpdGlvbiBvZiB0aGUgZmlyc3QgdmVydGV4XG4gICAqIEBwYXJhbSBwb3MxIC0gUG9zaXRpb24gb2YgdGhlIHNlY29uZCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHBvczIgLSBQb3NpdGlvbiBvZiB0aGUgdGhpcmQgdmVydGV4XG4gICAqIEBwYXJhbSB1djAgLSBVViBjb29yZGluYXRlcyBvZiB0aGUgZmlyc3QgdmVydGV4XG4gICAqIEBwYXJhbSB1djEgLSBVViBjb29yZGluYXRlcyBvZiB0aGUgc2Vjb25kIHZlcnRleFxuICAgKiBAcGFyYW0gdXYyIC0gVVYgY29vcmRpbmF0ZXMgb2YgdGhlIHRoaXJkIHZlcnRleFxuICAgKiBAcGFyYW0gbm9ybTAgLSBOb3JtYWwgdmVjdG9yIG9mIHRoZSBmaXJzdCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHRhbmdlbnRBY2Nlc3NvciAtIEFjY2Vzc29yIGZvciB3cml0aW5nIHRhbmdlbnQgZGF0YVxuICAgKiBAcGFyYW0gaW5kaWNlc0FjY2Vzc29yIC0gT3B0aW9uYWwgaW5kaWNlcyBhY2Nlc3NvclxuICAgKiBAcHJpdmF0ZVxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19jYWxjVGFuZ2VudEZvcjNWZXJ0aWNlcyhcbiAgICBpOiBJbmRleCxcbiAgICBwb3MwOiBWZWN0b3IzLFxuICAgIHBvczE6IFZlY3RvcjMsXG4gICAgcG9zMjogVmVjdG9yMyxcbiAgICB1djA6IFZlY3RvcjIsXG4gICAgdXYxOiBWZWN0b3IyLFxuICAgIHV2MjogVmVjdG9yMixcbiAgICBub3JtMDogVmVjdG9yMyxcbiAgICB0YW5nZW50QWNjZXNzb3I6IEFjY2Vzc29yLFxuICAgIGluZGljZXNBY2Nlc3Nvcj86IEFjY2Vzc29yXG4gICkge1xuICAgIGNvbnN0IHRhbjBWZWMzID0gdGhpcy5fX2NhbGNUYW5nZW50UGVyVmVydGV4KHBvczAsIHBvczEsIHBvczIsIHV2MCwgdXYxLCB1djIsIG5vcm0wLCBNZXNoLl9fdG1wUmV0dXJuVmVjM18wKTtcbiAgICBjb25zdCB0YW4xVmVjMyA9IHRoaXMuX19jYWxjVGFuZ2VudFBlclZlcnRleChwb3MxLCBwb3MyLCBwb3MwLCB1djEsIHV2MiwgdXYwLCBub3JtMCwgTWVzaC5fX3RtcFJldHVyblZlYzNfMSk7XG4gICAgY29uc3QgdGFuMlZlYzMgPSB0aGlzLl9fY2FsY1RhbmdlbnRQZXJWZXJ0ZXgocG9zMiwgcG9zMCwgcG9zMSwgdXYyLCB1djAsIHV2MSwgbm9ybTAsIE1lc2guX190bXBSZXR1cm5WZWMzXzIpO1xuXG4gICAgdGFuZ2VudEFjY2Vzc29yLnNldFZlYzQoaSwgdGFuMFZlYzMueCwgdGFuMFZlYzMueSwgdGFuMFZlYzMueiwgMSwge1xuICAgICAgaW5kaWNlc0FjY2Vzc29yLFxuICAgIH0pO1xuICAgIHRhbmdlbnRBY2Nlc3Nvci5zZXRWZWM0KGkgKyAxLCB0YW4xVmVjMy54LCB0YW4xVmVjMy55LCB0YW4xVmVjMy56LCAxLCB7XG4gICAgICBpbmRpY2VzQWNjZXNzb3IsXG4gICAgfSk7XG4gICAgdGFuZ2VudEFjY2Vzc29yLnNldFZlYzQoaSArIDIsIHRhbjJWZWMzLngsIHRhbjJWZWMzLnksIHRhbjJWZWMzLnosIDEsIHtcbiAgICAgIGluZGljZXNBY2Nlc3NvcixcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIHRoZSB0YW5nZW50IHZlY3RvciBmb3IgYSBzaW5nbGUgdmVydGV4LlxuICAgKiBAcGFyYW0gcG9zMFZlYzMgLSBQb3NpdGlvbiBvZiB0aGUgdGFyZ2V0IHZlcnRleFxuICAgKiBAcGFyYW0gcG9zMVZlYzMgLSBQb3NpdGlvbiBvZiB0aGUgc2Vjb25kIHZlcnRleFxuICAgKiBAcGFyYW0gcG9zMlZlYzMgLSBQb3NpdGlvbiBvZiB0aGUgdGhpcmQgdmVydGV4XG4gICAqIEBwYXJhbSB1djBWZWMyIC0gVVYgY29vcmRpbmF0ZXMgb2YgdGhlIHRhcmdldCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHV2MVZlYzIgLSBVViBjb29yZGluYXRlcyBvZiB0aGUgc2Vjb25kIHZlcnRleFxuICAgKiBAcGFyYW0gdXYyVmVjMiAtIFVWIGNvb3JkaW5hdGVzIG9mIHRoZSB0aGlyZCB2ZXJ0ZXhcbiAgICogQHBhcmFtIG5vcm0wVmVjMyAtIE5vcm1hbCB2ZWN0b3Igb2YgdGhlIHRhcmdldCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHJldHVyblZlYzMgLSBNdXRhYmxlIHZlY3RvciB0byBzdG9yZSB0aGUgcmVzdWx0XG4gICAqIEByZXR1cm5zIFRoZSBjYWxjdWxhdGVkIHRhbmdlbnQgdmVjdG9yXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fY2FsY1RhbmdlbnRQZXJWZXJ0ZXgoXG4gICAgcG9zMFZlYzM6IFZlY3RvcjMsXG4gICAgcG9zMVZlYzM6IFZlY3RvcjMsXG4gICAgcG9zMlZlYzM6IFZlY3RvcjMsXG4gICAgdXYwVmVjMjogVmVjdG9yMixcbiAgICB1djFWZWMyOiBWZWN0b3IyLFxuICAgIHV2MlZlYzI6IFZlY3RvcjIsXG4gICAgbm9ybTBWZWMzOiBWZWN0b3IzLFxuICAgIHJldHVyblZlYzM6IE11dGFibGVWZWN0b3IzXG4gICkge1xuICAgIGNvbnN0IGNwMCA9IFtcbiAgICAgIE1lc2guX190bXBWZWMzXzAuc2V0Q29tcG9uZW50cyhwb3MwVmVjMy54LCB1djBWZWMyLngsIHV2MFZlYzIueSksXG4gICAgICBNZXNoLl9fdG1wVmVjM18xLnNldENvbXBvbmVudHMocG9zMFZlYzMueSwgdXYwVmVjMi54LCB1djBWZWMyLnkpLFxuICAgICAgTWVzaC5fX3RtcFZlYzNfMi5zZXRDb21wb25lbnRzKHBvczBWZWMzLnosIHV2MFZlYzIueCwgdXYwVmVjMi55KSxcbiAgICBdO1xuXG4gICAgY29uc3QgY3AxID0gW1xuICAgICAgTWVzaC5fX3RtcFZlYzNfMy5zZXRDb21wb25lbnRzKHBvczFWZWMzLngsIHV2MVZlYzIueCwgdXYxVmVjMi55KSxcbiAgICAgIE1lc2guX190bXBWZWMzXzQuc2V0Q29tcG9uZW50cyhwb3MxVmVjMy55LCB1djFWZWMyLngsIHV2MVZlYzIueSksXG4gICAgICBNZXNoLl9fdG1wVmVjM181LnNldENvbXBvbmVudHMocG9zMVZlYzMueiwgdXYxVmVjMi54LCB1djFWZWMyLnkpLFxuICAgIF07XG5cbiAgICBjb25zdCBjcDIgPSBbXG4gICAgICBNZXNoLl9fdG1wVmVjM182LnNldENvbXBvbmVudHMocG9zMlZlYzMueCwgdXYyVmVjMi54LCB1djJWZWMyLnkpLFxuICAgICAgTWVzaC5fX3RtcFZlYzNfNy5zZXRDb21wb25lbnRzKHBvczJWZWMzLnksIHV2MlZlYzIueCwgdXYyVmVjMi55KSxcbiAgICAgIE1lc2guX190bXBWZWMzXzguc2V0Q29tcG9uZW50cyhwb3MyVmVjMy56LCB1djJWZWMyLngsIHV2MlZlYzIueSksXG4gICAgXTtcblxuICAgIGNvbnN0IHUgPSBbXTtcbiAgICBjb25zdCB2ID0gW107XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IDM7IGkrKykge1xuICAgICAgY29uc3QgdjEgPSBNdXRhYmxlVmVjdG9yMy5zdWJ0cmFjdFRvKGNwMVtpXSwgY3AwW2ldLCBNZXNoLl9fdG1wVmVjM185KTtcbiAgICAgIGNvbnN0IHYyID0gTXV0YWJsZVZlY3RvcjMuc3VidHJhY3RUbyhjcDJbaV0sIGNwMVtpXSwgTWVzaC5fX3RtcFZlYzNfMTApO1xuICAgICAgY29uc3QgYWJjID0gTXV0YWJsZVZlY3RvcjMuY3Jvc3NUbyh2MSwgdjIsIE1lc2guX190bXBWZWMzXzExKTtcblxuICAgICAgY29uc3QgdmFsaWRhdGUgPSBNYXRoLmFicyhhYmMueCkgPCBOdW1iZXIuRVBTSUxPTjtcbiAgICAgIGlmICh2YWxpZGF0ZSkge1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC5hc3NlcnQodmFsaWRhdGUsICdQb2x5Z29ucyBvciBwb2x5Z29ucyBvbiBVViBhcmUgZGVnZW5lcmF0ZSEnKTtcbiAgICAgICAgcmV0dXJuIFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMCwgMCwgMF0pO1xuICAgICAgfVxuXG4gICAgICB1W2ldID0gLWFiYy55IC8gYWJjLng7XG4gICAgICB2W2ldID0gLWFiYy56IC8gYWJjLng7XG4gICAgfVxuXG4gICAgaWYgKHVbMF0gKiB1WzBdICsgdVsxXSAqIHVbMV0gKyB1WzJdICogdVsyXSA8IE51bWJlci5FUFNJTE9OKSB7XG4gICAgICBNdXRhYmxlVmVjdG9yMy5jcm9zc1RvKG5vcm0wVmVjMywgcG9zMVZlYzMsIHJldHVyblZlYzMpO1xuICAgICAgcmV0dXJuIHJldHVyblZlYzMubm9ybWFsaXplKCkgYXMgVmVjdG9yMztcbiAgICB9XG5cbiAgICByZXR1cm4gcmV0dXJuVmVjMy5zZXRDb21wb25lbnRzKHVbMF0sIHVbMV0sIHVbMl0pLm5vcm1hbGl6ZSgpIGFzIFZlY3RvcjM7XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB3aGV0aGVyIHRvIHVzZSBwcmUtY2FsY3VsYXRlZCB0YW5nZW50IHZlY3RvcnMgYmFzZWQgb24gdGhlIHRhbmdlbnQgY2FsY3VsYXRpb24gbW9kZS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0YW5nZW50IHZlY3RvcnMgc2hvdWxkIGJlIHByZS1jYWxjdWxhdGVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX191c2VQcmVDYWxjdWxhdGVkVGFuZ2VudCgpIHtcbiAgICBpZiAodGhpcy50YW5nZW50Q2FsY3VsYXRpb25Nb2RlID09PSAwIHx8IHRoaXMudGFuZ2VudENhbGN1bGF0aW9uTW9kZSA9PT0gMSB8fCB0aGlzLnRhbmdlbnRDYWxjdWxhdGlvbk1vZGUgPT09IDMpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyBiYXJ5Y2VudHJpYyBjb29yZGluYXRlcyBmb3IgYWxsIHByaW1pdGl2ZXMgaW4gdGhpcyBtZXNoLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jYWxjQmFyeUNlbnRyaWNDb29yZCgpIHtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLl9fcHJpbWl0aXZlcykge1xuICAgICAgY29uc3QgYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yID0gcHJpbWl0aXZlLmdldEF0dHJpYnV0ZShWZXJ0ZXhBdHRyaWJ1dGUuQmFyeUNlbnRyaWNDb29yZC5YWVopO1xuICAgICAgaWYgKGJhcnlDZW50cmljQ29vcmRBY2Nlc3NvciAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uSWR4ID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcy5pbmRleE9mKFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopO1xuICAgICAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1twb3NpdGlvbklkeF07XG4gICAgICAgIGNvbnN0IHZlcnRleE51bSA9IHBvc2l0aW9uQWNjZXNzb3IuZWxlbWVudENvdW50O1xuICAgICAgICBjb25zdCBudW0gPSB2ZXJ0ZXhOdW07XG4gICAgICAgIGZvciAobGV0IHZlcl9pID0gMDsgdmVyX2kgPCBudW07IHZlcl9pKyspIHtcbiAgICAgICAgICBjb25zdCB2ZWM0ID0gYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yLmdldFZlYzQodmVyX2ksIHt9KTtcbiAgICAgICAgICBiYXJ5Q2VudHJpY0Nvb3JkQWNjZXNzb3Iuc2V0VmVjNChcbiAgICAgICAgICAgIHZlcl9pLFxuICAgICAgICAgICAgdmVyX2kgJSAzID09PSAwID8gMSA6IDAsIC8vIDEgMCAwICAxIDAgMCAgMSAwIDAsXG4gICAgICAgICAgICB2ZXJfaSAlIDMgPT09IDEgPyAxIDogMCwgLy8gMCAxIDAgIDAgMSAwICAwIDEgMCxcbiAgICAgICAgICAgIHZlcl9pICUgMyA9PT0gMiA/IDEgOiAwLCAvLyAwIDAgMSAgMCAwIDEgIDAgMCAxLFxuICAgICAgICAgICAgdmVjNC53LFxuICAgICAgICAgICAge31cbiAgICAgICAgICApO1xuICAgICAgICB9XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCBwb3NpdGlvbklkeCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MuaW5kZXhPZihWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaKTtcbiAgICAgICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbcG9zaXRpb25JZHhdO1xuICAgICAgICBjb25zdCB2ZXJ0ZXhOdW0gPSBwb3NpdGlvbkFjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICAgICAgY29uc3QgbnVtID0gdmVydGV4TnVtO1xuXG4gICAgICAgIGNvbnN0IGJhcnlDZW50cmljQ29vcmRBdHRyaWJ1dGVCeXRlU2l6ZSA9IG51bSAqIDQgLyogdmVjNCAqLyAqIDQ7IC8qIGJ5dGVzICovXG4gICAgICAgIGNvbnN0IGJ1ZmZlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlci5jcmVhdGVCdWZmZXJPbkRlbWFuZChcbiAgICAgICAgICBCdWZmZXJVc2UuQ1BVR2VuZXJpYyxcbiAgICAgICAgICBiYXJ5Q2VudHJpY0Nvb3JkQXR0cmlidXRlQnl0ZVNpemUsXG4gICAgICAgICAgNFxuICAgICAgICApO1xuICAgICAgICBjb25zdCBiYXJ5Q2VudHJpY0Nvb3JkQnVmZmVyVmlldyA9IGJ1ZmZlclxuICAgICAgICAgIC50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgICAgICBieXRlTGVuZ3RoVG9OZWVkOiBiYXJ5Q2VudHJpY0Nvb3JkQXR0cmlidXRlQnl0ZVNpemUsXG4gICAgICAgICAgICBieXRlU3RyaWRlOiAwLFxuICAgICAgICAgIH0pXG4gICAgICAgICAgLnVud3JhcEZvcmNlKCk7XG4gICAgICAgIGNvbnN0IGJhcnlDZW50cmljQ29vcmRBY2Nlc3NvciA9IGJhcnlDZW50cmljQ29vcmRCdWZmZXJWaWV3XG4gICAgICAgICAgLnRha2VBY2Nlc3Nvcih7XG4gICAgICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWM0LFxuICAgICAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgICAgIGNvdW50OiBudW0sXG4gICAgICAgICAgfSlcbiAgICAgICAgICAudW53cmFwRm9yY2UoKTtcblxuICAgICAgICBmb3IgKGxldCB2ZXJfaSA9IDA7IHZlcl9pIDwgbnVtOyB2ZXJfaSsrKSB7XG4gICAgICAgICAgYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yLnNldFZlYzQoXG4gICAgICAgICAgICB2ZXJfaSxcbiAgICAgICAgICAgIHZlcl9pICUgMyA9PT0gMCA/IDEgOiAwLCAvLyAxIDAgMCAgMSAwIDAgIDEgMCAwLFxuICAgICAgICAgICAgdmVyX2kgJSAzID09PSAxID8gMSA6IDAsIC8vIDAgMSAwICAwIDEgMCAgMCAxIDAsXG4gICAgICAgICAgICB2ZXJfaSAlIDMgPT09IDIgPyAxIDogMCwgLy8gMCAwIDEgIDAgMCAxICAwIDAgMSxcbiAgICAgICAgICAgIHZlcl9pLFxuICAgICAgICAgICAge31cbiAgICAgICAgICApO1xuICAgICAgICB9XG4gICAgICAgIHByaW1pdGl2ZS5zZXRWZXJ0ZXhBdHRyaWJ1dGUoYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yLCBWZXJ0ZXhBdHRyaWJ1dGUuQmFyeUNlbnRyaWNDb29yZC5YWVopO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIGZhY2Ugbm9ybWFscyBmb3IgcHJpbWl0aXZlcyB0aGF0IGRvbid0IGhhdmUgbm9ybWFsIGF0dHJpYnV0ZXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2NhbGNGYWNlTm9ybWFsc0lmTm9uTm9ybWFsKCkge1xuICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIHRoaXMuX19wcmltaXRpdmVzKSB7XG4gICAgICBjb25zdCBub3JtYWxJZHggPSBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzLmluZGV4T2YoVmVydGV4QXR0cmlidXRlLk5vcm1hbC5YWVopO1xuICAgICAgaWYgKG5vcm1hbElkeCAhPT0gLTEpIHtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuXG4gICAgICB0aGlzLl9faGFzRmFjZU5vcm1hbCA9IHRydWU7XG5cbiAgICAgIGNvbnN0IHBvc2l0aW9uSWR4ID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcy5pbmRleE9mKFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopO1xuICAgICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbcG9zaXRpb25JZHhdO1xuICAgICAgY29uc3QgaW5kaWNlc0FjY2Vzc29yID0gcHJpbWl0aXZlLmluZGljZXNBY2Nlc3NvcjtcblxuICAgICAgbGV0IGluY3JlbWVudE51bSA9IDM7IC8vIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVzXG4gICAgICBpZiAoXG4gICAgICAgIHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlID09PSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlU3RyaXAgfHxcbiAgICAgICAgcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUgPT09IFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVGYW5cbiAgICAgICkge1xuICAgICAgICBpbmNyZW1lbnROdW0gPSAxO1xuICAgICAgfVxuXG4gICAgICBjb25zdCB2ZXJ0ZXhOdW0gPSBwcmltaXRpdmUuZ2V0VmVydGV4Q291bnRBc0luZGljZXNCYXNlZCgpO1xuXG4gICAgICBjb25zdCBub3JtYWxBdHRyaWJ1dGVCeXRlU2l6ZSA9IHBvc2l0aW9uQWNjZXNzb3IuYnl0ZUxlbmd0aDtcbiAgICAgIGNvbnN0IGJ1ZmZlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlci5jcmVhdGVCdWZmZXJPbkRlbWFuZChCdWZmZXJVc2UuQ1BVR2VuZXJpYywgbm9ybWFsQXR0cmlidXRlQnl0ZVNpemUsIDQpO1xuICAgICAgY29uc3Qgbm9ybWFsQnVmZmVyVmlldyA9IGJ1ZmZlclxuICAgICAgICAudGFrZUJ1ZmZlclZpZXcoe1xuICAgICAgICAgIGJ5dGVMZW5ndGhUb05lZWQ6IG5vcm1hbEF0dHJpYnV0ZUJ5dGVTaXplLFxuICAgICAgICAgIGJ5dGVTdHJpZGU6IDAsXG4gICAgICAgIH0pXG4gICAgICAgIC51bndyYXBGb3JjZSgpO1xuICAgICAgY29uc3Qgbm9ybWFsQWNjZXNzb3IgPSBub3JtYWxCdWZmZXJWaWV3XG4gICAgICAgIC50YWtlQWNjZXNzb3Ioe1xuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgICBjb3VudDogcG9zaXRpb25BY2Nlc3Nvci5lbGVtZW50Q291bnQsXG4gICAgICAgIH0pXG4gICAgICAgIC51bndyYXBGb3JjZSgpO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB2ZXJ0ZXhOdW0gLSAyOyBpICs9IGluY3JlbWVudE51bSkge1xuICAgICAgICBjb25zdCBwb3MwID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKGksIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgICAgICBjb25zdCBwb3MxID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKGkgKyAxLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcbiAgICAgICAgY29uc3QgcG9zMiA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhpICsgMiwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG5cbiAgICAgICAgdGhpcy5fX2NhbGNGYWNlTm9ybWFsRm9yM1ZlcnRpY2VzKGksIHBvczAsIHBvczEsIHBvczIsIG5vcm1hbEFjY2Vzc29yLCBpbmRpY2VzQWNjZXNzb3IpO1xuICAgICAgfVxuICAgICAgcHJpbWl0aXZlLnNldFZlcnRleEF0dHJpYnV0ZShub3JtYWxBY2Nlc3NvciwgVmVydGV4QXR0cmlidXRlLk5vcm1hbC5YWVopO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIGZhY2Ugbm9ybWFscyBmb3IgYSB0cmlhbmdsZSBjb25zaXN0aW5nIG9mIDMgdmVydGljZXMuXG4gICAqIEBwYXJhbSBpIC0gVGhlIHN0YXJ0aW5nIHZlcnRleCBpbmRleFxuICAgKiBAcGFyYW0gcG9zMCAtIFBvc2l0aW9uIG9mIHRoZSBmaXJzdCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHBvczEgLSBQb3NpdGlvbiBvZiB0aGUgc2Vjb25kIHZlcnRleFxuICAgKiBAcGFyYW0gcG9zMiAtIFBvc2l0aW9uIG9mIHRoZSB0aGlyZCB2ZXJ0ZXhcbiAgICogQHBhcmFtIG5vcm1hbEFjY2Vzc29yIC0gQWNjZXNzb3IgZm9yIHdyaXRpbmcgbm9ybWFsIGRhdGFcbiAgICogQHBhcmFtIGluZGljZXNBY2Nlc3NvciAtIE9wdGlvbmFsIGluZGljZXMgYWNjZXNzb3JcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jYWxjRmFjZU5vcm1hbEZvcjNWZXJ0aWNlcyhcbiAgICBpOiBJbmRleCxcbiAgICBwb3MwOiBWZWN0b3IzLFxuICAgIHBvczE6IFZlY3RvcjMsXG4gICAgcG9zMjogVmVjdG9yMyxcbiAgICBub3JtYWxBY2Nlc3NvcjogQWNjZXNzb3IsXG4gICAgaW5kaWNlc0FjY2Vzc29yPzogQWNjZXNzb3JcbiAgKSB7XG4gICAgLy8gQ2FsYyBub3JtYWxcbiAgICBjb25zdCBheCA9IHBvczEueCAtIHBvczAueDtcbiAgICBjb25zdCBheSA9IHBvczEueSAtIHBvczAueTtcbiAgICBjb25zdCBheiA9IHBvczEueiAtIHBvczAuejtcbiAgICBjb25zdCBieCA9IHBvczIueCAtIHBvczAueDtcbiAgICBjb25zdCBieSA9IHBvczIueSAtIHBvczAueTtcbiAgICBjb25zdCBieiA9IHBvczIueiAtIHBvczAuejtcblxuICAgIGxldCBueCA9IGF5ICogYnogLSBheiAqIGJ5OyAvLyBjcm9zcyBwcm9kdWN0XG4gICAgbGV0IG55ID0gYXogKiBieCAtIGF4ICogYno7XG4gICAgbGV0IG56ID0gYXggKiBieSAtIGF5ICogYng7XG5cbiAgICBsZXQgZGEgPSBNYXRoLmh5cG90KG54LCBueSwgbnopOyAvLyBub3JtYWxpemVcbiAgICBpZiAoZGEgPD0gMWUtNikge1xuICAgICAgZGEgPSAwLjAwMDE7XG4gICAgfVxuICAgIGRhID0gMS4wIC8gZGE7XG4gICAgbnggKj0gZGE7XG4gICAgbnkgKj0gZGE7XG4gICAgbnogKj0gZGE7XG5cbiAgICBub3JtYWxBY2Nlc3Nvci5zZXRWZWMzKGksIG54LCBueSwgbnosIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgIG5vcm1hbEFjY2Vzc29yLnNldFZlYzMoaSArIDEsIG54LCBueSwgbnosIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgIG5vcm1hbEFjY2Vzc29yLnNldFZlYzMoaSArIDIsIG54LCBueSwgbnosIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGluZGV4IG9mIGEgcHJpbWl0aXZlIHdpdGhpbiB0aGlzIG1lc2guXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGZpbmQgdGhlIGluZGV4IG9mXG4gICAqIEByZXR1cm5zIFRoZSBpbmRleCBvZiB0aGUgcHJpbWl0aXZlIGluIHRoZSBtZXNoXG4gICAqL1xuICBnZXRQcmltaXRpdmVJbmRleEluTWVzaChwcmltaXRpdmU6IFByaW1pdGl2ZSkge1xuICAgIHJldHVybiB0aGlzLnByaW1pdGl2ZXMuaW5kZXhPZihwcmltaXRpdmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEFwcGx5IGEgbWF0ZXJpYWwgdmFyaWFudCB0byB0aGUgbWVzaFxuICAgKiBAcGFyYW0gdmFyaWFudE5hbWUgYSB2YXJpYW50IG5hbWVcbiAgICovXG4gIGFwcGx5TWF0ZXJpYWxWYXJpYW50KHZhcmlhbnROYW1lOiBzdHJpbmcpIHtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLnByaW1pdGl2ZXMpIHtcbiAgICAgIHByaW1pdGl2ZS5hcHBseU1hdGVyaWFsVmFyaWFudCh2YXJpYW50TmFtZSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgbWF0ZXJpYWwgdmFyaWFudCBuYW1lIGFwcGxpZWQgdG8gdGhpcyBtZXNoLlxuICAgKiBSZXR1cm5zIGVtcHR5IHN0cmluZyBpZiBubyB2YXJpYW50IGlzIGFwcGxpZWQgb3IgaWYgcHJpbWl0aXZlcyBoYXZlIGRpZmZlcmVudCB2YXJpYW50cy5cbiAgICogQHJldHVybnMgVGhlIGN1cnJlbnQgdmFyaWFudCBuYW1lIG9yIGVtcHR5IHN0cmluZ1xuICAgKi9cbiAgZ2V0Q3VycmVudFZhcmlhbnROYW1lKCkge1xuICAgIGZ1bmN0aW9uIGFsbEVxdWFsKGFycjogc3RyaW5nW10pIHtcbiAgICAgIHJldHVybiBhcnIuZXZlcnkodmFsID0+IHZhbCA9PT0gYXJyWzBdKTtcbiAgICB9XG4gICAgY29uc3QgdmFyaWFudE5hbWVzID0gdGhpcy5wcmltaXRpdmVzLm1hcChwcmltaXRpdmUgPT4gcHJpbWl0aXZlLmdldEN1cnJlbnRWYXJpYW50TmFtZSgpKTtcbiAgICBpZiAodmFyaWFudE5hbWVzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgcmV0dXJuICcnO1xuICAgIH1cbiAgICBpZiAoYWxsRXF1YWwodmFyaWFudE5hbWVzKSkge1xuICAgICAgcmV0dXJuIHZhcmlhbnROYW1lc1swXTtcbiAgICB9XG5cbiAgICByZXR1cm4gJyc7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgYXZhaWxhYmxlIG1hdGVyaWFsIHZhcmlhbnQgbmFtZXMgZm9yIHRoaXMgbWVzaC5cbiAgICogQHJldHVybnMgQXJyYXkgb2YgdmFyaWFudCBuYW1lcyBmcm9tIGFsbCBwcmltaXRpdmVzXG4gICAqL1xuICBnZXRWYXJpYW50TmFtZXMoKSB7XG4gICAgY29uc3QgdmFyaWFudHM6IHN0cmluZ1tdID0gW107XG4gICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgdGhpcy5wcmltaXRpdmVzKSB7XG4gICAgICBBcnJheS5wcm90b3R5cGUucHVzaC5hcHBseSh2YXJpYW50cywgcHJpbWl0aXZlLmdldFZhcmlhbnROYW1lcygpKTtcbiAgICB9XG4gICAgcmV0dXJuIHZhcmlhbnRzO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1lc2ggc2V0dXAgaXMgY29tcGxldGVkIGFuZCByZWFkeSBmb3IgcmVuZGVyaW5nLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHNldHVwIGlzIGRvbmUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaXNTZXRVcERvbmUoKSB7XG4gICAgaWYgKHRoaXMuX19pc1ZhcmlhdGlvbkRhdGFEaXJ0eSkge1xuICAgICAgLy8gVGhlIGluc3RhbmNlIGlkZW50aXRpZXMgYXJlIHN0YWxlIChhbiBlbnRpdHkgam9pbmVkIG9yIGxlZnQgdGhlIG1lc2gpLCBzbyB0aGUgTG9hZFxuICAgICAgLy8gc3RhZ2UgaGFzIHRvIHJlYnVpbGQgdGhlbSBiZWZvcmUgdGhlIG1lc2ggY2FuIGJlIGRyYXduLlxuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBsZXQgdmVydGV4SGFuZGxlc1JlYWR5ID0gdHJ1ZTtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLnByaW1pdGl2ZXMpIHtcbiAgICAgIGlmIChwcmltaXRpdmUudmVydGV4SGFuZGxlcyA9PSBudWxsKSB7XG4gICAgICAgIHZlcnRleEhhbmRsZXNSZWFkeSA9IGZhbHNlO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKCF2ZXJ0ZXhIYW5kbGVzUmVhZHkpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2xhdGVzdFByaW1pdGl2ZVBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uRm9yU2V0VXBEb25lICE9PSB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCkge1xuICAgICAgdGhpcy5fX2xhdGVzdFByaW1pdGl2ZVBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uRm9yU2V0VXBEb25lID0gdGhpcy5fX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQ7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyBWQk8gKFZlcnRleCBCdWZmZXIgT2JqZWN0KSBhbmQgVkFPIChWZXJ0ZXggQXJyYXkgT2JqZWN0KSBmb3IgYWxsIHByaW1pdGl2ZXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgLyoqXG4gICAqIE1hcmtzIHRoaXMgbWVzaCdzIG11bHRpLWRyYXcgZ3JvdXBzIChhbmQgdGhlIGxlZ2FjeSBzZXR1cCkgZm9yIGEgcmVidWlsZC5cbiAgICogQ2FsbGVkIHdoZW4gYSBwcmltaXRpdmUncyBhdHRyaWJ1dGVzIG9yIGluZGljZXMgY2hhbmdlLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9pbnZhbGlkYXRlTXVsdGlEcmF3U3RydWN0dXJlKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9faXNJbnN0YW5jZVNpZFRleHR1cmVNb2RlKCkpIHtcbiAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0TXVsdGlEcmF3UmVwb3NpdG9yeSh0aGlzLl9fZW5naW5lKS5tYXJrRGlydHlGb3JNZXNoKHRoaXMpO1xuICAgIH1cbiAgfVxuXG4gIF91cGRhdGVWQk9BbmRWQU8oKSB7XG4gICAgaWYgKHRoaXMuX19pc0luc3RhbmNlU2lkVGV4dHVyZU1vZGUoKSkge1xuICAgICAgLy8gRGVmZXIgdGhlIEdQVSBzZXR1cCB0byB0aGUgTXVsdGlEcmF3UmVwb3NpdG9yeSwgd2hpY2ggcmVidWlsZHMgYWxsIGdyb3VwcyBvbmNlXG4gICAgICAvLyBhdCB0aGUgc3RhcnQgb2YgdGhlIG5leHQgZnJhbWUgKGNvYWxlc2NpbmcgdGhlIG1hbnkgbWVzaGVzIGFkZGVkIHdoaWxlIGxvYWRpbmcpLlxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRNdWx0aURyYXdSZXBvc2l0b3J5KHRoaXMuX19lbmdpbmUpLm1hcmtEaXJ0eUZvck1lc2godGhpcyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHByaW1pdGl2ZU51bSA9IHRoaXMuZ2V0UHJpbWl0aXZlTnVtYmVyKCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVOdW07IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gdGhpcy5nZXRQcmltaXRpdmVBdChpKTtcbiAgICAgIGlmIChJcy5leGlzdChwcmltaXRpdmUudmVydGV4SGFuZGxlcykpIHtcbiAgICAgICAgcHJpbWl0aXZlLnVwZGF0ZTNEQVBJVmVydGV4RGF0YSgpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgcHJpbWl0aXZlLmNyZWF0ZTNEQVBJVmVydGV4RGF0YSgpO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLnVwZGF0ZVZhcmlhdGlvblZCTygpO1xuXG4gICAgaWYgKHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFByb2Nlc3NBcHByb2FjaCAhPT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdQVSkge1xuICAgICAgdGhpcy51cGRhdGVWQU8oKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlcyBhbGwgM0QgQVBJIHZlcnRleCBkYXRhIGZvciB0aGlzIG1lc2guXG4gICAqL1xuICBkZWxldGUzREFQSVZlcnRleERhdGEoKSB7XG4gICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgdGhpcy5fX3ByaW1pdGl2ZXMpIHtcbiAgICAgIHByaW1pdGl2ZS5kZWxldGUzREFQSVZlcnRleERhdGEoKTtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19pbnN0YW5jZVNpZEJhc2UgPj0gMCAmJiB0aGlzLl9fYmVsb25nVG9FbnRpdGllcy5sZW5ndGggPT09IDApIHtcbiAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZS5mcmVlKHRoaXMuX19pbnN0YW5jZVNpZEJhc2UsIHRoaXMuX19pbnN0YW5jZVNpZENvdW50KTtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZEJhc2UgPSAtMTtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZENvdW50ID0gMDtcbiAgICB9XG4gIH1cblxuICAvLyBtYWtlVmVydGljZXNTZXBhcmF0ZWQoKSB7XG4gIC8vICAgZm9yIChsZXQgcHJpbWl0aXZlIG9mIHRoaXMuX19wcmltaXRpdmVzKSB7XG4gIC8vICAgICBpZiAocHJpbWl0aXZlLmhhc0luZGljZXMoKSkge1xuICAvLyAgICAgICBjb25zdCBidWZmZXIgPSBNZW1vcnlNYW5hZ2VyLmdldEluc3RhbmNlKCkuY3JlYXRlT3JHZXRCdWZmZXIoQnVmZmVyVXNlLkNQVUdlbmVyaWMpO1xuICAvLyAgICAgICBjb25zdCB2ZXJ0ZXhDb3VudCA9IHByaW1pdGl2ZS5nZXRWZXJ0ZXhDb3VudEFzSW5kaWNlc0Jhc2VkKCk7XG5cbiAgLy8gICAgICAgY29uc3QgaW5kZXhBY2Nlc3NvciA9IHByaW1pdGl2ZS5pbmRpY2VzQWNjZXNzb3I7XG4gIC8vICAgICAgIGZvciAobGV0IGkgaW4gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29ycykge1xuICAvLyAgICAgICAgIGNvbnN0IGF0dHJpYnV0ZUFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1tpXTtcbiAgLy8gICAgICAgICBjb25zdCBlbGVtZW50U2l6ZUluQnl0ZXMgPSBhdHRyaWJ1dGVBY2Nlc3Nvci5lbGVtZW50U2l6ZUluQnl0ZXM7XG4gIC8vICAgICAgICAgY29uc3QgYnVmZmVyVmlldyA9IGJ1ZmZlci50YWtlQnVmZmVyVmlldyh7IGJ5dGVMZW5ndGhUb05lZWQ6IGVsZW1lbnRTaXplSW5CeXRlcyAqIHZlcnRleENvdW50LCBieXRlU3RyaWRlOiAwLCBpc0FvUzogZmFsc2UgfSk7XG4gIC8vICAgICAgICAgY29uc3QgbmV3QWNjZXNzb3IgPSBidWZmZXJWaWV3LnRha2VBY2Nlc3Nvcih7IGNvbXBvc2l0aW9uVHlwZTogYXR0cmlidXRlQWNjZXNzb3IuY29tcG9zaXRpb25UeXBlLCBjb21wb25lbnRUeXBlOiBhdHRyaWJ1dGVBY2Nlc3Nvci5jb21wb25lbnRUeXBlLCBjb3VudDogdmVydGV4Q291bnQgfSk7XG5cbiAgLy8gICAgICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHZlcnRleENvdW50OyBqKyspIHtcbiAgLy8gICAgICAgICAgIGNvbnN0IGlkeCA9IGluZGV4QWNjZXNzb3IhLmdldFNjYWxhcihqLCB7fSk7XG4gIC8vICAgICAgICAgICBuZXdBY2Nlc3Nvci5zZXRFbGVtZW50RnJvbVNhbWVDb21wb3NpdGlvbkFjY2Vzc29yKGosIGF0dHJpYnV0ZUFjY2Vzc29yLCBpZHgpO1xuICAvLyAgICAgICAgIH1cblxuICAvLyAgICAgICAgIHByaW1pdGl2ZS5zZXRWZXJ0ZXhBdHRyaWJ1dGUobmV3QWNjZXNzb3IsIHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3NbaV0pO1xuICAvLyAgICAgICB9XG5cbiAgLy8gICAgICAgY29uc3QgaW5kaWNlc0FjY2Vzc29yID0gcHJpbWl0aXZlLmluZGljZXNBY2Nlc3NvciE7XG4gIC8vICAgICAgIGNvbnN0IGVsZW1lbnRTaXplSW5CeXRlcyA9IGluZGljZXNBY2Nlc3Nvci5lbGVtZW50U2l6ZUluQnl0ZXM7XG4gIC8vICAgICAgIGNvbnN0IGJ1ZmZlclZpZXcgPSBidWZmZXIudGFrZUJ1ZmZlclZpZXcoeyBieXRlTGVuZ3RoVG9OZWVkOiBlbGVtZW50U2l6ZUluQnl0ZXMgKiB2ZXJ0ZXhDb3VudCwgYnl0ZVN0cmlkZTogMCwgaXNBb1M6IGZhbHNlIH0pO1xuICAvLyAgICAgICBjb25zdCBuZXdBY2Nlc3NvciA9IGJ1ZmZlclZpZXcudGFrZUFjY2Vzc29yKHsgY29tcG9zaXRpb25UeXBlOiBpbmRpY2VzQWNjZXNzb3IuY29tcG9zaXRpb25UeXBlLCBjb21wb25lbnRUeXBlOiBpbmRpY2VzQWNjZXNzb3IuY29tcG9uZW50VHlwZSwgY291bnQ6IHZlcnRleENvdW50IH0pO1xuXG4gIC8vICAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgdmVydGV4Q291bnQ7IGorKykge1xuICAvLyAgICAgICAgIC8vY29uc3QgaWR4ID0gaW5kZXhBY2Nlc3NvciEuZ2V0U2NhbGFyKGosIHt9KTtcbiAgLy8gICAgICAgICBuZXdBY2Nlc3Nvci5zZXRTY2FsYXIoaiwgaiwge30pO1xuICAvLyAgICAgICB9XG5cbiAgLy8gICAgICAgcHJpbWl0aXZlLnNldEluZGljZXMobmV3QWNjZXNzb3IpO1xuICAvLyAgICAgfVxuICAvLyAgIH1cbiAgLy8gfVxuXG4gIC8vIF9faW5pdE1vcnBoUHJpbWl0aXZlcygpIHtcbiAgLy8gICBpZiAodGhpcy53ZWlnaHRzLmxlbmd0aCA9PT0gMCkge1xuICAvLyAgICAgcmV0dXJuO1xuICAvLyAgIH1cblxuICAvLyAgIGNvbnN0IGJ1ZmZlciA9IE1lbW9yeU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5jcmVhdGVPckdldEJ1ZmZlcihCdWZmZXJVc2UuQ1BVR2VuZXJpYyk7XG4gIC8vICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLl9fcHJpbWl0aXZlcy5sZW5ndGg7IGkrKykge1xuICAvLyAgICAgY29uc3QgcHJpbWl0aXZlID0gdGhpcy5fX3ByaW1pdGl2ZXNbaV07XG4gIC8vICAgICBpZiAodGhpcy5fX21vcnBoUHJpbWl0aXZlc1tpXSA9PSBudWxsKSB7XG4gIC8vICAgICAgIGNvbnN0IHRhcmdldCA9IHByaW1pdGl2ZS50YXJnZXRzWzBdO1xuICAvLyAgICAgICBjb25zdCBtYXAgPSBuZXcgTWFwKCk7XG4gIC8vICAgICAgIHRhcmdldC5mb3JFYWNoKChhY2Nlc3Nvciwgc2VtYW50aWMpID0+IHtcbiAgLy8gICAgICAgICBjb25zdCBidWZmZXJWaWV3ID0gYnVmZmVyLnRha2VCdWZmZXJWaWV3KHsgYnl0ZUxlbmd0aFRvTmVlZDogYWNjZXNzb3IuYnl0ZUxlbmd0aCwgYnl0ZVN0cmlkZTogMCwgaXNBb1M6IGZhbHNlIH0pO1xuICAvLyAgICAgICAgIGNvbnN0IG1vcnBoQWNjZXNzb3IgPSBidWZmZXJWaWV3LnRha2VBY2Nlc3Nvcih7IGNvbXBvc2l0aW9uVHlwZTogYWNjZXNzb3IuY29tcG9zaXRpb25UeXBlLCBjb21wb25lbnRUeXBlOiBhY2Nlc3Nvci5jb21wb25lbnRUeXBlLCBjb3VudDogYWNjZXNzb3IuZWxlbWVudENvdW50IH0pO1xuICAvLyAgICAgICAgIG1hcC5zZXQoc2VtYW50aWMsIG1vcnBoQWNjZXNzb3IpO1xuICAvLyAgICAgICB9KTtcbiAgLy8gICAgICAgY29uc3QgbW9ycGhQcmltaXRpdmUgPSBuZXcgUHJpbWl0aXZlKCk7XG4gIC8vICAgICAgIG1vcnBoUHJpbWl0aXZlLnNldERhdGEobWFwLCBwcmltaXRpdmUucHJpbWl0aXZlTW9kZSwgcHJpbWl0aXZlLm1hdGVyaWFsLCBwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yKTtcbiAgLy8gICAgICAgbW9ycGhQcmltaXRpdmUuc2V0VGFyZ2V0cyhwcmltaXRpdmUudGFyZ2V0cyk7XG4gIC8vICAgICAgIHRoaXMuX19tb3JwaFByaW1pdGl2ZXNbaV0gPSBtb3JwaFByaW1pdGl2ZTtcbiAgLy8gICAgIH1cbiAgLy8gICB9XG4gIC8vIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFHQSxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHVCQUF1QjtBQUVoQyxTQUFTLFlBQVk7QUFFckIsU0FBUyxzQkFBc0I7QUFFL0IsU0FBUyxlQUFlO0FBRXhCLFNBQVMsVUFBVTtBQUNuQixTQUFTLGNBQWM7QUFDdkIsU0FBUywrQkFBK0I7QUFHeEM7QUFBQSxFQUVFO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsT0FFSztBQVFBLElBQU0sUUFBTixNQUFNLE1BQXNCO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFxR2pDLFlBQVksUUFBZ0I7QUFoRzVCLFNBQVFBLEtBQTRCLENBQUM7QUFDckMsU0FBUUMsS0FBdUMsQ0FBQztBQUNoRCxTQUFRQyxLQUE0QyxDQUFDO0FBQ3JELFNBQVFDLEtBQWdELENBQUM7QUFDekQsU0FBUUMsS0FBbUQsQ0FBQztBQUM1RCxTQUFRQyxLQUFzQyxDQUFDO0FBQy9DLFNBQVFDLEtBQWMsSUFBSSxLQUFLO0FBQy9CLFNBQVFDLEtBQW1DLENBQUM7QUFFNUM7QUFBQSxTQUFRQyxLQUFvQyxvQkFBSSxJQUFJO0FBQ3BELFNBQVFDLEtBQXlDLHdCQUF3QjtBQU16RTtBQUFBLFNBQVFDLEtBQWlCO0FBRXpCO0FBQUEsU0FBUUMsS0FBd0I7QUFFaEM7QUFBQSxTQUFRQyxLQUEwQjtBQUVsQztBQUFBLFNBQVFDLEtBQXdCO0FBQ2hDLFNBQVFDLEtBQW9DO0FBQzVDLFNBQVFDLEtBQXlDO0FBQ2pELFNBQVFDLEtBQWlDO0FBTXpDO0FBQUEsU0FBUUMsS0FBOEI7QUFHdEMsU0FBUUMsS0FBeUI7QUFFakM7QUFBQSxTQUFRQyxLQUFvQjtBQUM1QixTQUFRQyxLQUFxQjtBQUU3QjtBQUFBLFNBQVFDLEtBQW1CO0FBQzNCLFNBQVFDLEtBQWtEO0FBQzFELFNBQVFDLEtBQXVEO0FBQy9ELFNBQVFDLEtBQW9DLENBQUM7QUFPN0M7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsU0FBUUMsS0FBeUI7QUFVakM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQU8seUJBQWdDO0FBRXZDLFNBQVFDLEtBQWtCO0FBbUIxQixTQUFRQyxLQUFpQztBQWlCdkMsU0FBS0MsSUFBVztBQUNoQixTQUFLQyxLQUFZLEVBQUUsTUFBS0M7QUFBQSxFQUMxQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVZBLFdBQVcsa0NBQTBDO0FBQ25ELFdBQU8sTUFBS0M7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQXFCTyxXQUFXLE9BQW1DO0FBQ25ELFdBQU8sS0FBS3hCLEdBQVUsS0FBSztBQUFBLEVBQzdCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT08seUJBQXlCLGNBQTBDO0FBQ3hFLFVBQU0sUUFBUSxLQUFLUCxHQUFhLFVBQVUsZUFBYSxVQUFVLGlCQUFpQixZQUFZO0FBRTlGLFdBQU8sS0FBS08sR0FBVSxLQUFLO0FBQUEsRUFDN0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxvQkFBb0I7QUFDdEIsV0FBTyxLQUFLaUI7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLElBQUksMEJBQWtDO0FBQ3BDLFFBQUksS0FBS1EsTUFBeUIsTUFBTTtBQUN0QyxhQUFPLEtBQUtSLEdBQW1CO0FBQUEsSUFDakM7QUFDQSxXQUFPLEtBQUtRLEdBQXNCLFNBQVM7QUFBQSxFQUM3QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLHVCQUF1QixlQUE4QjtBQUNuRCxTQUFLUixHQUFtQixLQUFLLGNBQWMsTUFBTTtBQUVqRCxTQUFLQyxLQUF5QjtBQUM5QixRQUFJLEtBQUtRLEdBQTJCLEdBQUc7QUFDckMsV0FBS0wsRUFBUyx3QkFBd0IsdUJBQXVCLEtBQUtBLENBQVEsRUFBRSxpQkFBaUIsSUFBSTtBQUFBLElBQ25HO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLHFCQUFxQixlQUE4QjtBQWpOckQ7QUFrTkksVUFBTSxTQUFTLGNBQWM7QUFDN0IsU0FBS0osS0FBcUIsS0FBS0EsR0FBbUIsT0FBTyxvQkFBa0IsbUJBQW1CLE1BQU07QUFHcEcsU0FBS0MsS0FBeUI7QUFDOUIsZUFBVyxrQkFBa0IsS0FBS0QsSUFBb0I7QUFDcEQsMkJBQWUscUJBQXFCLE1BQXBDLG1CQUF1QztBQUFBLElBQ3pDO0FBQ0EsUUFBSSxLQUFLUyxHQUEyQixHQUFHO0FBQ3JDLFdBQUtMLEVBQVMsd0JBQXdCLHVCQUF1QixLQUFLQSxDQUFRLEVBQUUsaUJBQWlCLElBQUk7QUFBQSxJQUNuRztBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTU8sYUFBYSxXQUE0QjtBQUM5QyxjQUFVLGNBQWMsSUFBSTtBQUM1QixRQUFJLEtBQUtLLEdBQTJCLEdBQUc7QUFDckMsV0FBS0wsRUFBUyx3QkFBd0IsdUJBQXVCLEtBQUtBLENBQVEsRUFBRSxpQkFBaUIsSUFBSTtBQUFBLElBQ25HO0FBRUEsUUFBSSxTQUFTLFNBQVMsR0FBRztBQUN2QixXQUFLM0IsR0FBbUIsS0FBSyxTQUFTO0FBQUEsSUFDeEMsV0FBVyxjQUFjLFNBQVMsR0FBRztBQUNuQyxXQUFLQyxHQUF3QixLQUFLLFNBQVM7QUFBQSxJQUM3QyxXQUFXLGtCQUFrQixTQUFTLEdBQUc7QUFDdkMsV0FBS0MsR0FBNEIsS0FBSyxTQUFTO0FBQUEsSUFDakQsV0FBVyxxQkFBcUIsU0FBUyxHQUFHO0FBQzFDLFdBQUtDLEdBQStCLEtBQUssU0FBUztBQUFBLElBQ3BEO0FBQ0EsU0FBSzhCO0FBQUEsTUFDSCxLQUFLakMsR0FDRixPQUFPLEtBQUtDLEVBQXVCLEVBQ25DLE9BQU8sS0FBS0MsRUFBMkIsRUFDdkMsT0FBTyxLQUFLQyxFQUE4QjtBQUFBLElBQy9DO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9ROEIsR0FBZ0IsWUFBeUI7QUFDL0MsU0FBS2xDLEtBQWU7QUFBQSxFQUN0QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNTyxnQkFBeUI7QUFDOUIsV0FBTyxLQUFLQyxHQUFtQixTQUFTO0FBQUEsRUFDMUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTU8scUJBQThCO0FBQ25DLFdBQU8sS0FBS0MsR0FBd0IsU0FBUztBQUFBLEVBQy9DO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1PLHlCQUFrQztBQUN2QyxXQUFPLEtBQUtDLEdBQTRCLFNBQVM7QUFBQSxFQUNuRDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNTyw0QkFBcUM7QUFDMUMsV0FBTyxLQUFLQyxHQUErQixTQUFTO0FBQUEsRUFDdEQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPTyxlQUFlLEdBQXNCO0FBSTFDLFdBQU8sS0FBS0osR0FBYSxDQUFDO0FBQUEsRUFFNUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTU8scUJBQTZCO0FBQ2xDLFdBQU8sS0FBS0EsR0FBYTtBQUFBLEVBQzNCO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLUWlDLEtBQXNDO0FBQzVDLFFBQUksQ0FBQyxLQUFLTCxFQUFTLE9BQU8sb0JBQW9CO0FBQzVDLGFBQU87QUFBQSxJQUNUO0FBQ0EsUUFBSSxLQUFLQSxFQUFTLFlBQVksMkJBQTJCLGdCQUFnQixRQUFRO0FBQy9FLGFBQU87QUFBQSxJQUNUO0FBQ0EsVUFBTSwwQkFBMEIsS0FBS0EsRUFBUztBQUM5QyxVQUFNLE1BQU0sd0JBQXdCO0FBQ3BDLFdBQU8sT0FBTyxRQUFRLElBQUksZUFBZSxRQUFRLHdCQUF3QixpQkFBaUI7QUFBQSxFQUM1RjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEseUJBQWlDO0FBQy9CLFVBQU0sUUFBUSxLQUFLSixHQUFtQjtBQUN0QyxVQUFNLFFBQVEsS0FBS0ksRUFBUyx3QkFBd0I7QUFFcEQsUUFBSSxPQUFPLEtBQUtUO0FBQ2hCLFFBQUksT0FBTyxLQUFLLEtBQUtDLE9BQXVCLE9BQU87QUFDakQsVUFBSSxRQUFRLEdBQUc7QUFDYixjQUFNLEtBQUssTUFBTSxLQUFLQSxFQUFrQjtBQUFBLE1BQzFDO0FBQ0EsYUFBTyxNQUFNLFNBQVMsS0FBSztBQUMzQixXQUFLRCxLQUFvQjtBQUN6QixXQUFLQyxLQUFxQjtBQUMxQixZQUFNLG1CQUFtQixNQUFNLEtBQUs7QUFBQSxJQUN0QztBQUdBLFVBQU0sYUFBYTtBQUNuQixhQUFTLElBQUksR0FBRyxJQUFJLE9BQU8sS0FBSztBQUM5QixZQUFNLFNBQVMsS0FBS0ksR0FBbUIsQ0FBQztBQUN4QyxZQUFNLGVBQWUsT0FBTyxjQUFjLEVBQUU7QUFDNUMsWUFBTSxXQUFXLE9BQU8saUJBQWlCO0FBQ3pDLFlBQU0sYUFBYSxPQUFPLG1CQUFtQjtBQUM3QyxZQUFNO0FBQUEsUUFDSixPQUFPO0FBQUEsUUFDUDtBQUFBLFFBQ0EsWUFBWSxPQUFPLFNBQVMsZUFBZTtBQUFBLFFBQzNDLGNBQWMsT0FBTyxXQUFXLGVBQWU7QUFBQSxNQUNqRDtBQUFBLElBQ0Y7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLG1CQUEyQjtBQUM3QixXQUFPLEtBQUtMO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLGtCQUEwQjtBQUM1QixXQUFPLEtBQUtFO0FBQUEsRUFDZDtBQUFBLEVBQ0EsSUFBSSxnQkFBZ0IsSUFBWTtBQUM5QixTQUFLQSxLQUFtQjtBQUFBLEVBQzFCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EscUJBQThCO0FBQzVCLFVBQU0sMEJBQTBCLEtBQUtPLEVBQVM7QUFFOUMsUUFBSSxLQUFLbkIsT0FBc0Isd0JBQXdCLHlCQUF5QjtBQUM5RSw4QkFBd0IsbUJBQW1CLEtBQUtBLEVBQWlCO0FBQUEsSUFDbkU7QUFFQSxVQUFNLGFBQWE7QUFDbkIsVUFBTSxjQUFjLEtBQUtlLEdBQW1CO0FBRTVDLFVBQU0sYUFBYSxJQUFJLFlBQVksY0FBYyxDQUFDO0FBQ2xELFVBQU0sYUFBYSxJQUFJLFdBQVcsV0FBVztBQUM3QyxRQUFJLHNCQUFzQjtBQUMxQixRQUFJLHdCQUF3QjtBQUM1QixhQUFTLElBQUksR0FBRyxJQUFJLGFBQWEsS0FBSztBQUNwQyxpQkFBVyxDQUFDLElBQUksS0FBS0EsR0FBbUIsQ0FBQyxFQUFFO0FBQzNDLGlCQUFXLElBQUksSUFBSSxDQUFDLElBQUksS0FBS0EsR0FBbUIsQ0FBQyxFQUFFLGNBQWMsRUFBRTtBQUNuRSxZQUFNLFdBQVcsS0FBS0EsR0FBbUIsQ0FBQyxFQUFFLGlCQUFpQjtBQUM3RCxVQUFJLFlBQVksTUFBTTtBQUNwQixtQkFBVyxJQUFJLElBQUksQ0FBQyxJQUFJLFNBQVM7QUFBQSxNQUNuQyxPQUFPO0FBQ0wsbUJBQVcsSUFBSSxJQUFJLENBQUMsSUFBSTtBQUFBLE1BQzFCO0FBQ0EsWUFBTSxhQUFhLEtBQUtBLEdBQW1CLENBQUMsRUFBRSxtQkFBbUI7QUFDakUsVUFBSSxjQUFjLE1BQU07QUFDdEIsbUJBQVcsSUFBSSxJQUFJLENBQUMsSUFBSSxXQUFXO0FBQUEsTUFDckMsT0FBTztBQUNMLG1CQUFXLElBQUksSUFBSSxDQUFDLElBQUk7QUFBQSxNQUMxQjtBQUNBLG9EQUF3QixZQUFZO0FBQ3BDLHdEQUEwQixjQUFjO0FBQUEsSUFDMUM7QUFDQSxTQUFLZCxLQUFpQixjQUFjO0FBQ3BDLFNBQUtDLEtBQXdCO0FBQzdCLFNBQUtDLEtBQTBCO0FBQy9CLFFBQUksS0FBS3FCLEdBQTJCLEdBQUc7QUFFckMsV0FBS3hCLEtBQW9CLHdCQUF3QjtBQUNqRCxXQUFLdUIsS0FBd0I7QUFDN0IsV0FBS0csS0FBd0I7QUFDN0IsV0FBS0MsS0FBd0I7QUFDN0IsV0FBS0MsS0FBOEI7QUFDbkMsV0FBS3BCLEtBQThCO0FBQ25DLFdBQUtxQixLQUFrQztBQUN2QyxXQUFLcEIsS0FBeUI7QUFDOUIsV0FBS08sS0FBeUI7QUFDOUIsV0FBSyx1QkFBdUI7QUFDNUIsYUFBTztBQUFBLElBQ1Q7QUFFQSxTQUFLaEIsS0FBb0Isd0JBQXdCLGlDQUFpQyxVQUFVO0FBQzVGLFNBQUt1QixLQUF3QjtBQUM3QixTQUFLRyxLQUF3QjtBQUM3QixTQUFLQyxLQUF3QixXQUFXLE1BQU07QUFDOUMsU0FBS0MsS0FBOEIsSUFBSSxZQUFZLFdBQVcsTUFBTTtBQUNwRSxTQUFLcEIsS0FBOEI7QUFDbkMsU0FBS3FCLEtBQWtDO0FBQ3ZDLFNBQUtwQixLQUF5QjtBQUM5QixTQUFLTyxLQUF5QjtBQUU5QixXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFlQSxvQ0FBb0MsbUJBQTRDLFVBQTBCO0FBQ3hHLFFBQUksS0FBS1EsR0FBMkIsR0FBRztBQUNyQyxhQUFPLEtBQUsscUNBQXFDLG1CQUFtQixRQUFRO0FBQUEsSUFDOUU7QUFDQSxVQUFNLGFBQWEsS0FBS0Q7QUFDeEIsVUFBTSxhQUFhLEtBQUtHO0FBQ3hCLFVBQU0sYUFBYSxLQUFLQztBQUN4QixVQUFNLFNBQVMsS0FBS0M7QUFDcEIsUUFDRSxlQUFlLFVBQ2YsZUFBZSxVQUNmLGVBQWUsVUFDZixXQUFXLFVBQ1gsS0FBSzVCLE9BQXNCLHdCQUF3Qix5QkFDbkQ7QUFDQSxhQUFPLEtBQUtlLEdBQW1CO0FBQUEsSUFDakM7QUFHQSxRQUFJLHNCQUFzQixLQUFLYyxNQUFtQyxhQUFhLEtBQUtwQixJQUF3QjtBQUMxRyxhQUFPLEtBQUtEO0FBQUEsSUFDZDtBQUNBLFNBQUtxQixLQUFrQztBQUN2QyxTQUFLcEIsS0FBeUI7QUFFOUIsVUFBTSxjQUFjLFdBQVc7QUFDL0IsUUFBSSxRQUFRO0FBQ1osYUFBUyxJQUFJLEdBQUcsSUFBSSxhQUFhLEtBQUs7QUFDcEMsVUFBSSxzQkFBc0IsUUFBVztBQUNuQyxjQUFNLFlBQVksV0FBVyxDQUFDO0FBQzlCLFlBQUksWUFBWSxrQkFBa0IsVUFBVSxrQkFBa0IsU0FBUyxNQUFNLFVBQVU7QUFDckY7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUNBLFlBQU0sTUFBTSxJQUFJO0FBQ2hCLFlBQU0sTUFBTSxJQUFJO0FBQ2hCLGFBQU8sTUFBTSxDQUFDLElBQUksV0FBVyxNQUFNLENBQUM7QUFDcEMsYUFBTyxNQUFNLENBQUMsSUFBSSxXQUFXLE1BQU0sQ0FBQztBQUNwQyxhQUFPLE1BQU0sQ0FBQyxJQUFJLFdBQVcsTUFBTSxDQUFDO0FBQ3BDLGFBQU8sTUFBTSxDQUFDLElBQUksV0FBVyxNQUFNLENBQUM7QUFDcEM7QUFBQSxJQUNGO0FBRUEsVUFBTSxlQUFlLElBQUk7QUFDekIsUUFBSSxVQUFVO0FBQ2QsYUFBUyxJQUFJLEdBQUcsSUFBSSxjQUFjLEtBQUs7QUFDckMsVUFBSSxPQUFPLENBQUMsTUFBTSxXQUFXLENBQUMsR0FBRztBQUMvQixrQkFBVTtBQUNWO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFDQSxRQUFJLFNBQVM7QUFDWCxZQUFNLGFBQWEsT0FBTyxTQUFTLEdBQUcsWUFBWTtBQUNsRCxXQUFLVSxFQUFTLHdCQUF3QixpQ0FBaUMsS0FBS25CLElBQW1CLFVBQVU7QUFDekcsaUJBQVcsSUFBSSxVQUFVO0FBQUEsSUFDM0I7QUFDQSxTQUFLUSxLQUE4QjtBQUVuQyxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBV0EscUNBQXFDLG1CQUE0QyxVQUEwQjtBQUN6RyxVQUFNLGFBQWEsS0FBS2tCO0FBQ3hCLFFBQUksZUFBZSxRQUFXO0FBQzVCLGFBQU8sS0FBS1gsR0FBbUI7QUFBQSxJQUNqQztBQUNBLFFBQUksS0FBS0wsS0FBb0IsR0FBRztBQUM5QixXQUFLLHVCQUF1QjtBQUFBLElBQzlCO0FBQ0EsUUFBSSxzQkFBc0IsS0FBS21CLE1BQW1DLGFBQWEsS0FBS3BCLElBQXdCO0FBQzFHLGFBQU8sS0FBS0Q7QUFBQSxJQUNkO0FBQ0EsU0FBS3FCLEtBQWtDO0FBQ3ZDLFNBQUtwQixLQUF5QjtBQUU5QixVQUFNLFFBQVEsS0FBS1UsRUFBUyx3QkFBd0I7QUFDcEQsVUFBTSxPQUFPLEtBQUtUO0FBQ2xCLFVBQU0sY0FBYyxXQUFXO0FBQy9CLFFBQUksUUFBUTtBQUNaLGFBQVMsSUFBSSxHQUFHLElBQUksYUFBYSxLQUFLO0FBQ3BDLFVBQUksc0JBQXNCLFFBQVc7QUFDbkMsY0FBTSxZQUFZLFdBQVcsQ0FBQztBQUM5QixZQUFJLFlBQVksa0JBQWtCLFVBQVUsa0JBQWtCLFNBQVMsTUFBTSxVQUFVO0FBQ3JGO0FBQUEsUUFDRjtBQUFBLE1BQ0Y7QUFDQSxZQUFNLFNBQVMsT0FBTyxPQUFPLENBQUM7QUFDOUI7QUFBQSxJQUNGO0FBQ0EsU0FBS0YsS0FBOEI7QUFFbkMsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFXQSxxQkFBOEI7QUFDNUIsVUFBTSwwQkFBMEIsS0FBS1csRUFBUztBQUM5QyxRQUFJLEtBQUtuQixPQUFzQix3QkFBd0IseUJBQXlCO0FBQzlFLDhCQUF3QixtQkFBbUIsS0FBS0EsRUFBaUI7QUFDakUsV0FBS0EsS0FBb0Isd0JBQXdCO0FBQ2pELFdBQUt1QixLQUF3QjtBQUM3QixXQUFLRyxLQUF3QjtBQUM3QixXQUFLQyxLQUF3QjtBQUM3QixXQUFLQyxLQUE4QjtBQUVuQyxhQUFPO0FBQUEsSUFDVDtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLTyxZQUFrQjtBQUN2QixVQUFNLDBCQUEwQixLQUFLVCxFQUFTO0FBQzlDLFFBQUksMkJBQTJCLE1BQU07QUFDbkM7QUFBQSxJQUNGO0FBR0EsYUFBUyxJQUFJLEdBQUcsSUFBSSxLQUFLNUIsR0FBYSxRQUFRLEtBQUs7QUFDakQsWUFBTSxZQUFZLEtBQUtBLEdBQWEsQ0FBQztBQUNyQyxZQUFNLGlCQUFpQixVQUFVO0FBQ2pDLFdBQUksaURBQWdCLGtCQUFpQixNQUFNO0FBRXpDLGFBQUtPLEdBQVUsQ0FBQyxJQUFJLGVBQWUsY0FBYztBQUNqRCxhQUFLQyxHQUFzQixJQUFJLENBQUM7QUFDaEM7QUFBQSxNQUNGO0FBQ0EsWUFBTSxnQkFBZ0IsVUFBVTtBQUNoQyxVQUFJLEdBQUcsVUFBVSxhQUFhLEdBQUc7QUFDL0IsZUFBTyxRQUFRLEtBQUssa0RBQWtEO0FBQ3RFO0FBQUEsTUFDRjtBQUVBLFVBQ0UsT0FBTyxNQUFNLEtBQUtELEdBQVUsQ0FBQyxDQUFDLEtBQzlCLEtBQUtBLEdBQVUsQ0FBQyxNQUFNLHdCQUF3QiwyQkFDOUMsY0FBYyxjQUFjLHdCQUF3Qix5QkFDcEQ7QUFDQSxhQUFLQSxHQUFVLENBQUMsSUFBSSx3QkFBd0Isa0JBQWtCO0FBQzlELHNCQUFjLFlBQVksS0FBS0EsR0FBVSxDQUFDO0FBQUEsTUFDNUM7QUFFQSw4QkFBd0Isd0JBQXdCLGVBQWUsV0FBVyxLQUFLRSxFQUFpQjtBQUFBLElBQ2xHO0FBR0EsVUFBTSxzQkFBc0Isd0JBQXdCLHVCQUF1QixLQUFLbUIsQ0FBUTtBQUN4RixVQUFNLGlCQUFpQixvQkFBSSxJQUF5QjtBQUNwRCxhQUFTLElBQUksS0FBSzVCLEdBQWEsUUFBUSxJQUFJLEtBQUtPLEdBQVUsUUFBUSxLQUFLO0FBQ3JFLFlBQU0sU0FBUyxLQUFLQSxHQUFVLENBQUM7QUFDL0IsVUFBSSxVQUFVLENBQUMsb0JBQW9CLGFBQWEsTUFBTSxHQUFHO0FBQ3ZELFlBQUksQ0FBQyxlQUFlLElBQUksTUFBTSxHQUFHO0FBQy9CLHlCQUFlLElBQUksTUFBTTtBQUN6QixrQ0FBd0Isa0JBQWtCLE1BQU07QUFBQSxRQUNsRDtBQUFBLE1BQ0Y7QUFDQSxXQUFLQSxHQUFVLENBQUMsSUFBSSx3QkFBd0I7QUFBQSxJQUM5QztBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTU8sWUFBWTtBQUNqQixVQUFNLDBCQUEwQixLQUFLcUIsRUFBUztBQUM5QyxRQUFJLDJCQUEyQixNQUFNO0FBQ25DLFdBQUtyQixHQUFVLFNBQVM7QUFDeEIsV0FBS0MsR0FBc0IsTUFBTTtBQUNqQztBQUFBLElBQ0Y7QUFDQSxVQUFNLHNCQUFzQix3QkFBd0IsdUJBQXVCLEtBQUtvQixDQUFRO0FBQ3hGLFVBQU0saUJBQWlCLG9CQUFJLElBQXlCO0FBQ3BELGFBQVMsSUFBSSxHQUFHLElBQUksS0FBS3JCLEdBQVUsUUFBUSxLQUFLO0FBQzlDLFlBQU0sU0FBUyxLQUFLQSxHQUFVLENBQUM7QUFDL0IsVUFBSSxVQUFVLENBQUMsZUFBZSxJQUFJLE1BQU0sS0FBSyxDQUFDLG9CQUFvQixhQUFhLE1BQU0sR0FBRztBQUN0Rix1QkFBZSxJQUFJLE1BQU07QUFDekIsZ0NBQXdCLGtCQUFrQixNQUFNO0FBQUEsTUFDbEQ7QUFDQSxXQUFLQSxHQUFVLENBQUMsSUFBSSx3QkFBd0I7QUFBQSxJQUM5QztBQUNBLFNBQUtDLEdBQXNCLE1BQU07QUFBQSxFQUNuQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLHlCQUErQjtBQUM3QixlQUFXLFNBQVMsS0FBS0EsSUFBdUI7QUFDOUMsVUFBSSxRQUFRLEtBQUtELEdBQVUsUUFBUTtBQUNqQyxhQUFLQSxHQUFVLEtBQUssSUFBSSx3QkFBd0I7QUFBQSxNQUNsRDtBQUFBLElBQ0Y7QUFDQSxTQUFLQyxHQUFzQixNQUFNO0FBQUEsRUFDbkM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU08sUUFBUSxpQkFBMkIsa0JBQTRCLGVBQWUsR0FBcUI7QUFsckI1RztBQW1yQkksUUFBSTtBQUNKLFFBQUksaUJBQWlCLE9BQU87QUFDNUIsUUFBSSxJQUFJO0FBQ1IsUUFBSSxJQUFJO0FBQ1IsZUFBVyxhQUFhLEtBQUtSLElBQWM7QUFDekMsWUFBTSxTQUFTLFVBQVU7QUFBQSxRQUN2QjtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsUUFDQTtBQUFBLFFBQ0E7QUFBQSxRQUNBLEtBQUswQjtBQUFBLE1BQ1A7QUFDQSxVQUFJLEdBQUcsUUFBUSxPQUFPLElBQUksT0FBSyxZQUFPLFNBQVAsbUJBQWEsS0FBSSxnQkFBZ0I7QUFDOUQseUJBQWlCLE9BQU8sS0FBSztBQUM3QiwwQ0FBa0MsT0FBTyxLQUFLO0FBQzlDLFlBQUksT0FBTyxLQUFLO0FBQ2hCLFlBQUksT0FBTyxLQUFLO0FBQUEsTUFDbEI7QUFBQSxJQUNGO0FBRUEsUUFBSSxHQUFHLFFBQVEsK0JBQStCLEdBQUc7QUFDL0MsYUFBTztBQUFBLFFBQ0wsUUFBUTtBQUFBLFFBQ1IsTUFBTTtBQUFBLFVBQ0osR0FBRztBQUFBLFVBQ0g7QUFBQSxVQUNBO0FBQUEsVUFDQSxVQUFVO0FBQUEsUUFDWjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQ0EsV0FBTztBQUFBLE1BQ0wsUUFBUTtBQUFBLElBQ1Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFZQSxJQUFJLGFBQWE7QUFDZixXQUFPLEtBQUsxQjtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxVQUFVO0FBQ1osV0FBTyxLQUFLNkI7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsSUFBSSxtQkFBd0M7QUFDMUMsV0FBTyxLQUFLcEI7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsSUFBSSx1QkFBZ0Q7QUFDbEQsV0FBTyxLQUFLdUI7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVUEsSUFBSSxpQkFBMEI7QUFDNUIsUUFBSSxDQUFDLEtBQUt0QixJQUFnQjtBQUN4QixhQUFPO0FBQUEsSUFDVDtBQUNBLFFBQUksQ0FBQyxLQUFLLDBCQUEwQjtBQUNsQyxhQUFPO0FBQUEsSUFDVDtBQUNBLFdBQU8sS0FBS2tCLEVBQVMsT0FBTyw0QkFBNEIsS0FBSztBQUFBLEVBQy9EO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsSUFBSSwyQkFBb0M7QUFDdEMsUUFBSSxLQUFLakIsSUFBdUI7QUFDOUIsYUFBTztBQUFBLElBQ1Q7QUFDQSxRQUFJLENBQUMsS0FBS0MsSUFBeUI7QUFDakMsYUFBTztBQUFBLElBQ1Q7QUFDQSxhQUFTLElBQUksR0FBRyxJQUFJLEtBQUtaLEdBQWEsUUFBUSxLQUFLO0FBQ2pELFVBQUksS0FBS0EsR0FBYSxDQUFDLEVBQUUsUUFBUSxTQUFTLEdBQUc7QUFDM0MsZUFBTztBQUFBLE1BQ1Q7QUFBQSxJQUNGO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLElBQUksdUJBQWdDO0FBQ2xDLFFBQ0UsS0FBS2MsT0FBc0MsS0FBS2QsR0FBYSxVQUM3RCxLQUFLZSxPQUEyQyxLQUFLWSxNQUNyRCxLQUFLWCxPQUFtQyxLQUFLTCxJQUM3QztBQUNBLGFBQU8sS0FBS0U7QUFBQSxJQUNkO0FBQ0EsU0FBS0MsS0FBb0MsS0FBS2QsR0FBYTtBQUMzRCxTQUFLZSxLQUF5QyxLQUFLWTtBQUNuRCxTQUFLWCxLQUFpQyxLQUFLTDtBQUMzQyxTQUFLRSxLQUF3QixLQUFLMEIsR0FBeUI7QUFDM0QsV0FBTyxLQUFLMUI7QUFBQSxFQUNkO0FBQUEsRUFFUTBCLEtBQW9DO0FBQzFDLFFBQUksS0FBS3ZDLEdBQWEsV0FBVyxHQUFHO0FBQ2xDLGFBQU87QUFBQSxJQUNUO0FBQ0EsVUFBTSxlQUFlLENBQUMsV0FBcUIsU0FBaUIsVUFBVSxLQUFLLE9BQUssRUFBRSxNQUFNLEdBQUcsRUFBRSxDQUFDLE1BQU0sSUFBSTtBQUN4RyxlQUFXLGFBQWEsS0FBS0EsSUFBYztBQUN6QyxZQUFNLFlBQVksVUFBVTtBQUM1QixVQUFJLENBQUMsYUFBYSxXQUFXLFVBQVUsR0FBRztBQUN4QyxlQUFPO0FBQUEsTUFDVDtBQUNBLFVBQ0UsS0FBS1csT0FDSixDQUFDLGFBQWEsV0FBVyxVQUFVLEtBQUssQ0FBQyxhQUFhLFdBQVcsV0FBVyxJQUM3RTtBQUNBLGVBQU87QUFBQSxNQUNUO0FBQ0EsaUJBQVcsVUFBVSxVQUFVLFNBQVM7QUFDdEMsWUFBSSxjQUFjO0FBQ2xCLG1CQUFXLFlBQVksT0FBTyxLQUFLLEdBQUc7QUFDcEMsY0FBSSxTQUFTLE1BQU0sR0FBRyxFQUFFLENBQUMsTUFBTSxZQUFZO0FBQ3pDLDBCQUFjO0FBQUEsVUFDaEI7QUFBQSxRQUNGO0FBQ0EsWUFBSSxDQUFDLGFBQWE7QUFDaEIsaUJBQU87QUFBQSxRQUNUO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLDhCQUE4QjtBQUM1QixTQUFLZ0I7QUFDTCxVQUFLSTtBQUNMLGVBQVcsVUFBVSxLQUFLUCxJQUFvQjtBQUc1QyxhQUFPLGdCQUFnQixFQUFFLGNBQWM7QUFBQSxJQUN6QztBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSwrQkFBK0I7QUFDakMsV0FBTyxLQUFLRztBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtBLElBQUksT0FBYTtBQUNmLFFBQUksS0FBS0EsT0FBbUMsS0FBS0wsSUFBaUQ7QUFDaEcsV0FBS2hCLEdBQVksV0FBVztBQUM1QixXQUFLZ0IsS0FBa0QsS0FBS0s7QUFBQSxJQUM5RDtBQUVBLFFBQUksS0FBS3JCLEdBQVksVUFBVSxHQUFHO0FBQ2hDLGlCQUFXLGFBQWEsS0FBS04sSUFBYztBQUN6QyxhQUFLTSxHQUFZLFVBQVUsVUFBVSxJQUFJO0FBQUEsTUFDM0M7QUFBQSxJQUNGO0FBRUEsV0FBTyxLQUFLQTtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFrQlFrQyxLQUF3QjtBQUM5QixhQUFTLElBQUksR0FBRyxJQUFJLEtBQUt4QyxHQUFhLFFBQVEsS0FBSztBQUNqRCxZQUFNLGlCQUFpQixLQUFLSyxHQUFrQixDQUFDO0FBQy9DLFlBQU0sWUFBWSxLQUFLTCxHQUFhLENBQUM7QUFDckMsWUFBTSxvQkFBb0IsVUFBVSxRQUFRLENBQUM7QUFDN0Msd0JBQWtCLFFBQVEsQ0FBQyxXQUFXLGFBQWE7QUFDakQsY0FBTSxnQkFBZ0IsZUFBZSxhQUFhLFFBQVE7QUFDMUQsY0FBTSxlQUFlLGNBQWM7QUFDbkMsaUJBQVMsSUFBSSxHQUFHLElBQUksY0FBYyxLQUFLO0FBQ3JDLHdCQUFjLHNDQUFzQyxHQUFHLFVBQVUsYUFBYSxRQUFRLENBQUU7QUFBQSxRQUMxRjtBQUFBLE1BQ0YsQ0FBQztBQUFBLElBV0g7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLQSxnQkFBZ0I7QUFDZCxRQUFJLENBQUMsS0FBS3lDLEdBQTBCLEdBQUc7QUFDckM7QUFBQSxJQUNGO0FBQ0EsZUFBVyxhQUFhLEtBQUt6QyxJQUFjO0FBQ3pDLFlBQU0sYUFBYSxVQUFVLG1CQUFtQixRQUFRLGdCQUFnQixRQUFRLEdBQUc7QUFDbkYsVUFBSSxlQUFlLE1BQU0sS0FBSywyQkFBMkIsR0FBRztBQUMxRDtBQUFBLE1BQ0Y7QUFDQSxZQUFNLGNBQWMsVUFBVSxtQkFBbUIsUUFBUSxnQkFBZ0IsVUFBVSxFQUFFO0FBQ3JGLFlBQU0sWUFBWSxVQUFVLG1CQUFtQixRQUFRLGdCQUFnQixPQUFPLEdBQUc7QUFDakYsVUFBSSxnQkFBZ0IsTUFBTSxjQUFjLElBQUk7QUFDMUMsY0FBTSxjQUFjLFVBQVUsbUJBQW1CLFFBQVEsZ0JBQWdCLFNBQVMsR0FBRztBQUVyRixjQUFNLG1CQUFtQixVQUFVLG1CQUFtQixXQUFXO0FBQ2pFLGNBQU0sbUJBQW1CLFVBQVUsbUJBQW1CLFdBQVc7QUFDakUsY0FBTSxpQkFBaUIsVUFBVSxtQkFBbUIsU0FBUztBQUM3RCxjQUFNLGtCQUFrQixVQUFVO0FBRWxDLFlBQUksZUFBZTtBQUNuQixZQUNFLFVBQVUsa0JBQWtCLGNBQWMsaUJBQzFDLFVBQVUsa0JBQWtCLGNBQWMsYUFDMUM7QUFDQSx5QkFBZTtBQUFBLFFBQ2pCO0FBRUEsY0FBTSxZQUFZLFVBQVUsNkJBQTZCO0FBQ3pELGNBQU0sMkJBQTRCLGlCQUFpQixhQUFhLElBQUs7QUFDckUsY0FBTSxTQUFTLEtBQUs0QixFQUFTLGNBQWM7QUFBQSxVQUN6QyxVQUFVO0FBQUEsVUFDVjtBQUFBLFVBQ0E7QUFBQSxRQUNGO0FBQ0EsY0FBTSxvQkFBb0IsT0FDdkIsZUFBZTtBQUFBLFVBQ2Qsa0JBQWtCO0FBQUEsVUFDbEIsWUFBWTtBQUFBLFFBQ2QsQ0FBQyxFQUNBLFlBQVk7QUFDZixjQUFNLGtCQUFrQixrQkFDckIsYUFBYTtBQUFBLFVBQ1osaUJBQWlCLGdCQUFnQjtBQUFBLFVBQ2pDLGVBQWUsY0FBYztBQUFBLFVBQzdCLE9BQU8saUJBQWlCO0FBQUEsUUFDMUIsQ0FBQyxFQUNBLFlBQVk7QUFDZixpQkFBUyxJQUFJLEdBQUcsSUFBSSxZQUFZLEdBQUcsS0FBSyxjQUFjO0FBQ3BELGdCQUFNLE9BQU8saUJBQWlCLFFBQVEsR0FBRyxFQUFFLGdCQUFnQixDQUFDO0FBQzVELGdCQUFNLE9BQU8saUJBQWlCLFFBQVEsSUFBSSxHQUFHLEVBQUUsZ0JBQWdCLENBQUM7QUFDaEUsZ0JBQU0sT0FBTyxpQkFBaUIsUUFBUSxJQUFJLEdBQUcsRUFBRSxnQkFBZ0IsQ0FBQztBQUNoRSxnQkFBTSxNQUFNLGlCQUFpQixRQUFRLEdBQUcsRUFBRSxnQkFBZ0IsQ0FBQztBQUMzRCxnQkFBTSxNQUFNLGlCQUFpQixRQUFRLElBQUksR0FBRyxFQUFFLGdCQUFnQixDQUFDO0FBQy9ELGdCQUFNLE1BQU0saUJBQWlCLFFBQVEsSUFBSSxHQUFHLEVBQUUsZ0JBQWdCLENBQUM7QUFDL0QsZ0JBQU0sUUFBUSxlQUFlLFFBQVEsR0FBRyxFQUFFLGdCQUFnQixDQUFDO0FBRTNELGVBQUtjLEdBQTBCLEdBQUcsTUFBTSxNQUFNLE1BQU0sS0FBSyxLQUFLLEtBQUssT0FBTyxpQkFBaUIsZUFBZTtBQUFBLFFBQzVHO0FBQ0Esa0JBQVUsbUJBQW1CLGlCQUFpQixnQkFBZ0IsUUFBUSxHQUFHO0FBQUEsTUFDM0U7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBaUJRQSxHQUNOLEdBQ0EsTUFDQSxNQUNBLE1BQ0EsS0FDQSxLQUNBLEtBQ0EsT0FDQSxpQkFDQSxpQkFDQTtBQUNBLFVBQU0sV0FBVyxLQUFLQyxHQUF1QixNQUFNLE1BQU0sTUFBTSxLQUFLLEtBQUssS0FBSyxPQUFPLE1BQUtDLEVBQWlCO0FBQzNHLFVBQU0sV0FBVyxLQUFLRCxHQUF1QixNQUFNLE1BQU0sTUFBTSxLQUFLLEtBQUssS0FBSyxPQUFPLE1BQUtFLEVBQWlCO0FBQzNHLFVBQU0sV0FBVyxLQUFLRixHQUF1QixNQUFNLE1BQU0sTUFBTSxLQUFLLEtBQUssS0FBSyxPQUFPLE1BQUtHLEVBQWlCO0FBRTNHLG9CQUFnQixRQUFRLEdBQUcsU0FBUyxHQUFHLFNBQVMsR0FBRyxTQUFTLEdBQUcsR0FBRztBQUFBLE1BQ2hFO0FBQUEsSUFDRixDQUFDO0FBQ0Qsb0JBQWdCLFFBQVEsSUFBSSxHQUFHLFNBQVMsR0FBRyxTQUFTLEdBQUcsU0FBUyxHQUFHLEdBQUc7QUFBQSxNQUNwRTtBQUFBLElBQ0YsQ0FBQztBQUNELG9CQUFnQixRQUFRLElBQUksR0FBRyxTQUFTLEdBQUcsU0FBUyxHQUFHLFNBQVMsR0FBRyxHQUFHO0FBQUEsTUFDcEU7QUFBQSxJQUNGLENBQUM7QUFBQSxFQUNIO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWVRSCxHQUNOLFVBQ0EsVUFDQSxVQUNBLFNBQ0EsU0FDQSxTQUNBLFdBQ0EsWUFDQTtBQUNBLFVBQU0sTUFBTTtBQUFBLE1BQ1YsTUFBS0ksR0FBWSxjQUFjLFNBQVMsR0FBRyxRQUFRLEdBQUcsUUFBUSxDQUFDO0FBQUEsTUFDL0QsTUFBS0MsR0FBWSxjQUFjLFNBQVMsR0FBRyxRQUFRLEdBQUcsUUFBUSxDQUFDO0FBQUEsTUFDL0QsTUFBS0MsR0FBWSxjQUFjLFNBQVMsR0FBRyxRQUFRLEdBQUcsUUFBUSxDQUFDO0FBQUEsSUFDakU7QUFFQSxVQUFNLE1BQU07QUFBQSxNQUNWLE1BQUtDLEdBQVksY0FBYyxTQUFTLEdBQUcsUUFBUSxHQUFHLFFBQVEsQ0FBQztBQUFBLE1BQy9ELE1BQUtDLEdBQVksY0FBYyxTQUFTLEdBQUcsUUFBUSxHQUFHLFFBQVEsQ0FBQztBQUFBLE1BQy9ELE1BQUtDLEdBQVksY0FBYyxTQUFTLEdBQUcsUUFBUSxHQUFHLFFBQVEsQ0FBQztBQUFBLElBQ2pFO0FBRUEsVUFBTSxNQUFNO0FBQUEsTUFDVixNQUFLQyxHQUFZLGNBQWMsU0FBUyxHQUFHLFFBQVEsR0FBRyxRQUFRLENBQUM7QUFBQSxNQUMvRCxNQUFLQyxHQUFZLGNBQWMsU0FBUyxHQUFHLFFBQVEsR0FBRyxRQUFRLENBQUM7QUFBQSxNQUMvRCxNQUFLQyxHQUFZLGNBQWMsU0FBUyxHQUFHLFFBQVEsR0FBRyxRQUFRLENBQUM7QUFBQSxJQUNqRTtBQUVBLFVBQU0sSUFBSSxDQUFDO0FBQ1gsVUFBTSxJQUFJLENBQUM7QUFFWCxhQUFTLElBQUksR0FBRyxJQUFJLEdBQUcsS0FBSztBQUMxQixZQUFNLEtBQUssZUFBZSxXQUFXLElBQUksQ0FBQyxHQUFHLElBQUksQ0FBQyxHQUFHLE1BQUtDLEVBQVc7QUFDckUsWUFBTSxLQUFLLGVBQWUsV0FBVyxJQUFJLENBQUMsR0FBRyxJQUFJLENBQUMsR0FBRyxNQUFLQyxFQUFZO0FBQ3RFLFlBQU0sTUFBTSxlQUFlLFFBQVEsSUFBSSxJQUFJLE1BQUtDLEVBQVk7QUFFNUQsWUFBTSxXQUFXLEtBQUssSUFBSSxJQUFJLENBQUMsSUFBSSxPQUFPO0FBQzFDLFVBQUksVUFBVTtBQUNaLGVBQU8sUUFBUSxPQUFPLFVBQVUsNENBQTRDO0FBQzVFLGVBQU8sUUFBUSxjQUFjLENBQUMsR0FBRyxHQUFHLENBQUMsQ0FBQztBQUFBLE1BQ3hDO0FBRUEsUUFBRSxDQUFDLElBQUksQ0FBQyxJQUFJLElBQUksSUFBSTtBQUNwQixRQUFFLENBQUMsSUFBSSxDQUFDLElBQUksSUFBSSxJQUFJO0FBQUEsSUFDdEI7QUFFQSxRQUFJLEVBQUUsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxJQUFJLE9BQU8sU0FBUztBQUM1RCxxQkFBZSxRQUFRLFdBQVcsVUFBVSxVQUFVO0FBQ3RELGFBQU8sV0FBVyxVQUFVO0FBQUEsSUFDOUI7QUFFQSxXQUFPLFdBQVcsY0FBYyxFQUFFLENBQUMsR0FBRyxFQUFFLENBQUMsR0FBRyxFQUFFLENBQUMsQ0FBQyxFQUFFLFVBQVU7QUFBQSxFQUM5RDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9RakIsS0FBNEI7QUFDbEMsUUFBSSxLQUFLLDJCQUEyQixLQUFLLEtBQUssMkJBQTJCLEtBQUssS0FBSywyQkFBMkIsR0FBRztBQUMvRyxhQUFPO0FBQUEsSUFDVDtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLHdCQUF3QjtBQUN0QixlQUFXLGFBQWEsS0FBS3pDLElBQWM7QUFDekMsWUFBTSwyQkFBMkIsVUFBVSxhQUFhLGdCQUFnQixpQkFBaUIsR0FBRztBQUM1RixVQUFJLDRCQUE0QixNQUFNO0FBQ3BDLGNBQU0sY0FBYyxVQUFVLG1CQUFtQixRQUFRLGdCQUFnQixTQUFTLEdBQUc7QUFDckYsY0FBTSxtQkFBbUIsVUFBVSxtQkFBbUIsV0FBVztBQUNqRSxjQUFNLFlBQVksaUJBQWlCO0FBQ25DLGNBQU0sTUFBTTtBQUNaLGlCQUFTLFFBQVEsR0FBRyxRQUFRLEtBQUssU0FBUztBQUN4QyxnQkFBTSxPQUFPLHlCQUF5QixRQUFRLE9BQU8sQ0FBQyxDQUFDO0FBQ3ZELG1DQUF5QjtBQUFBLFlBQ3ZCO0FBQUEsWUFDQSxRQUFRLE1BQU0sSUFBSSxJQUFJO0FBQUE7QUFBQSxZQUN0QixRQUFRLE1BQU0sSUFBSSxJQUFJO0FBQUE7QUFBQSxZQUN0QixRQUFRLE1BQU0sSUFBSSxJQUFJO0FBQUE7QUFBQSxZQUN0QixLQUFLO0FBQUEsWUFDTCxDQUFDO0FBQUEsVUFDSDtBQUFBLFFBQ0Y7QUFBQSxNQUNGLE9BQU87QUFDTCxjQUFNLGNBQWMsVUFBVSxtQkFBbUIsUUFBUSxnQkFBZ0IsU0FBUyxHQUFHO0FBQ3JGLGNBQU0sbUJBQW1CLFVBQVUsbUJBQW1CLFdBQVc7QUFDakUsY0FBTSxZQUFZLGlCQUFpQjtBQUNuQyxjQUFNLE1BQU07QUFFWixjQUFNLG9DQUFvQyxNQUFNLElBQWU7QUFDL0QsY0FBTSxTQUFTLEtBQUs0QixFQUFTLGNBQWM7QUFBQSxVQUN6QyxVQUFVO0FBQUEsVUFDVjtBQUFBLFVBQ0E7QUFBQSxRQUNGO0FBQ0EsY0FBTSw2QkFBNkIsT0FDaEMsZUFBZTtBQUFBLFVBQ2Qsa0JBQWtCO0FBQUEsVUFDbEIsWUFBWTtBQUFBLFFBQ2QsQ0FBQyxFQUNBLFlBQVk7QUFDZixjQUFNK0IsNEJBQTJCLDJCQUM5QixhQUFhO0FBQUEsVUFDWixpQkFBaUIsZ0JBQWdCO0FBQUEsVUFDakMsZUFBZSxjQUFjO0FBQUEsVUFDN0IsT0FBTztBQUFBLFFBQ1QsQ0FBQyxFQUNBLFlBQVk7QUFFZixpQkFBUyxRQUFRLEdBQUcsUUFBUSxLQUFLLFNBQVM7QUFDeEMsVUFBQUEsMEJBQXlCO0FBQUEsWUFDdkI7QUFBQSxZQUNBLFFBQVEsTUFBTSxJQUFJLElBQUk7QUFBQTtBQUFBLFlBQ3RCLFFBQVEsTUFBTSxJQUFJLElBQUk7QUFBQTtBQUFBLFlBQ3RCLFFBQVEsTUFBTSxJQUFJLElBQUk7QUFBQTtBQUFBLFlBQ3RCO0FBQUEsWUFDQSxDQUFDO0FBQUEsVUFDSDtBQUFBLFFBQ0Y7QUFDQSxrQkFBVSxtQkFBbUJBLDJCQUEwQixnQkFBZ0IsaUJBQWlCLEdBQUc7QUFBQSxNQUM3RjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLDhCQUE4QjtBQUM1QixlQUFXLGFBQWEsS0FBSzNELElBQWM7QUFDekMsWUFBTSxZQUFZLFVBQVUsbUJBQW1CLFFBQVEsZ0JBQWdCLE9BQU8sR0FBRztBQUNqRixVQUFJLGNBQWMsSUFBSTtBQUNwQjtBQUFBLE1BQ0Y7QUFFQSxXQUFLMEIsS0FBa0I7QUFFdkIsWUFBTSxjQUFjLFVBQVUsbUJBQW1CLFFBQVEsZ0JBQWdCLFNBQVMsR0FBRztBQUNyRixZQUFNLG1CQUFtQixVQUFVLG1CQUFtQixXQUFXO0FBQ2pFLFlBQU0sa0JBQWtCLFVBQVU7QUFFbEMsVUFBSSxlQUFlO0FBQ25CLFVBQ0UsVUFBVSxrQkFBa0IsY0FBYyxpQkFDMUMsVUFBVSxrQkFBa0IsY0FBYyxhQUMxQztBQUNBLHVCQUFlO0FBQUEsTUFDakI7QUFFQSxZQUFNLFlBQVksVUFBVSw2QkFBNkI7QUFFekQsWUFBTSwwQkFBMEIsaUJBQWlCO0FBQ2pELFlBQU0sU0FBUyxLQUFLRSxFQUFTLGNBQWMscUJBQXFCLFVBQVUsWUFBWSx5QkFBeUIsQ0FBQztBQUNoSCxZQUFNLG1CQUFtQixPQUN0QixlQUFlO0FBQUEsUUFDZCxrQkFBa0I7QUFBQSxRQUNsQixZQUFZO0FBQUEsTUFDZCxDQUFDLEVBQ0EsWUFBWTtBQUNmLFlBQU0saUJBQWlCLGlCQUNwQixhQUFhO0FBQUEsUUFDWixpQkFBaUIsZ0JBQWdCO0FBQUEsUUFDakMsZUFBZSxjQUFjO0FBQUEsUUFDN0IsT0FBTyxpQkFBaUI7QUFBQSxNQUMxQixDQUFDLEVBQ0EsWUFBWTtBQUNmLGVBQVMsSUFBSSxHQUFHLElBQUksWUFBWSxHQUFHLEtBQUssY0FBYztBQUNwRCxjQUFNLE9BQU8saUJBQWlCLFFBQVEsR0FBRyxFQUFFLGdCQUFnQixDQUFDO0FBQzVELGNBQU0sT0FBTyxpQkFBaUIsUUFBUSxJQUFJLEdBQUcsRUFBRSxnQkFBZ0IsQ0FBQztBQUNoRSxjQUFNLE9BQU8saUJBQWlCLFFBQVEsSUFBSSxHQUFHLEVBQUUsZ0JBQWdCLENBQUM7QUFFaEUsYUFBS2dDLEdBQTZCLEdBQUcsTUFBTSxNQUFNLE1BQU0sZ0JBQWdCLGVBQWU7QUFBQSxNQUN4RjtBQUNBLGdCQUFVLG1CQUFtQixnQkFBZ0IsZ0JBQWdCLE9BQU8sR0FBRztBQUFBLElBQ3pFO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFZUUEsR0FDTixHQUNBLE1BQ0EsTUFDQSxNQUNBLGdCQUNBLGlCQUNBO0FBRUEsVUFBTSxLQUFLLEtBQUssSUFBSSxLQUFLO0FBQ3pCLFVBQU0sS0FBSyxLQUFLLElBQUksS0FBSztBQUN6QixVQUFNLEtBQUssS0FBSyxJQUFJLEtBQUs7QUFDekIsVUFBTSxLQUFLLEtBQUssSUFBSSxLQUFLO0FBQ3pCLFVBQU0sS0FBSyxLQUFLLElBQUksS0FBSztBQUN6QixVQUFNLEtBQUssS0FBSyxJQUFJLEtBQUs7QUFFekIsUUFBSSxLQUFLLEtBQUssS0FBSyxLQUFLO0FBQ3hCLFFBQUksS0FBSyxLQUFLLEtBQUssS0FBSztBQUN4QixRQUFJLEtBQUssS0FBSyxLQUFLLEtBQUs7QUFFeEIsUUFBSSxLQUFLLEtBQUssTUFBTSxJQUFJLElBQUksRUFBRTtBQUM5QixRQUFJLE1BQU0sTUFBTTtBQUNkLFdBQUs7QUFBQSxJQUNQO0FBQ0EsU0FBSyxJQUFNO0FBQ1gsVUFBTTtBQUNOLFVBQU07QUFDTixVQUFNO0FBRU4sbUJBQWUsUUFBUSxHQUFHLElBQUksSUFBSSxJQUFJLEVBQUUsZ0JBQWdCLENBQUM7QUFDekQsbUJBQWUsUUFBUSxJQUFJLEdBQUcsSUFBSSxJQUFJLElBQUksRUFBRSxnQkFBZ0IsQ0FBQztBQUM3RCxtQkFBZSxRQUFRLElBQUksR0FBRyxJQUFJLElBQUksSUFBSSxFQUFFLGdCQUFnQixDQUFDO0FBQUEsRUFDL0Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSx3QkFBd0IsV0FBc0I7QUFDNUMsV0FBTyxLQUFLLFdBQVcsUUFBUSxTQUFTO0FBQUEsRUFDMUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEscUJBQXFCLGFBQXFCO0FBQ3hDLGVBQVcsYUFBYSxLQUFLLFlBQVk7QUFDdkMsZ0JBQVUscUJBQXFCLFdBQVc7QUFBQSxJQUM1QztBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSx3QkFBd0I7QUFDdEIsYUFBUyxTQUFTLEtBQWU7QUFDL0IsYUFBTyxJQUFJLE1BQU0sU0FBTyxRQUFRLElBQUksQ0FBQyxDQUFDO0FBQUEsSUFDeEM7QUFDQSxVQUFNLGVBQWUsS0FBSyxXQUFXLElBQUksZUFBYSxVQUFVLHNCQUFzQixDQUFDO0FBQ3ZGLFFBQUksYUFBYSxXQUFXLEdBQUc7QUFDN0IsYUFBTztBQUFBLElBQ1Q7QUFDQSxRQUFJLFNBQVMsWUFBWSxHQUFHO0FBQzFCLGFBQU8sYUFBYSxDQUFDO0FBQUEsSUFDdkI7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxrQkFBa0I7QUFDaEIsVUFBTSxXQUFxQixDQUFDO0FBQzVCLGVBQVcsYUFBYSxLQUFLLFlBQVk7QUFDdkMsWUFBTSxVQUFVLEtBQUssTUFBTSxVQUFVLFVBQVUsZ0JBQWdCLENBQUM7QUFBQSxJQUNsRTtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLGNBQWM7QUFDWixRQUFJLEtBQUtuQyxJQUF3QjtBQUcvQixhQUFPO0FBQUEsSUFDVDtBQUNBLFFBQUkscUJBQXFCO0FBQ3pCLGVBQVcsYUFBYSxLQUFLLFlBQVk7QUFDdkMsVUFBSSxVQUFVLGlCQUFpQixNQUFNO0FBQ25DLDZCQUFxQjtBQUNyQjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQ0EsUUFBSSxDQUFDLG9CQUFvQjtBQUN2QixhQUFPO0FBQUEsSUFDVDtBQUVBLFFBQUksS0FBS0YsT0FBeUQsS0FBS0ksSUFBZ0M7QUFDckcsV0FBS0osS0FBdUQsS0FBS0k7QUFDakUsYUFBTztBQUFBLElBQ1Q7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBV0EsZ0NBQXNDO0FBQ3BDLFFBQUksS0FBS00sR0FBMkIsR0FBRztBQUNyQyxXQUFLTCxFQUFTLHdCQUF3Qix1QkFBdUIsS0FBS0EsQ0FBUSxFQUFFLGlCQUFpQixJQUFJO0FBQUEsSUFDbkc7QUFBQSxFQUNGO0FBQUEsRUFFQSxtQkFBbUI7QUFDakIsUUFBSSxLQUFLSyxHQUEyQixHQUFHO0FBR3JDLFdBQUtMLEVBQVMsd0JBQXdCLHVCQUF1QixLQUFLQSxDQUFRLEVBQUUsaUJBQWlCLElBQUk7QUFDakc7QUFBQSxJQUNGO0FBQ0EsVUFBTSxlQUFlLEtBQUssbUJBQW1CO0FBQzdDLGFBQVMsSUFBSSxHQUFHLElBQUksY0FBYyxLQUFLO0FBQ3JDLFlBQU0sWUFBWSxLQUFLLGVBQWUsQ0FBQztBQUN2QyxVQUFJLEdBQUcsTUFBTSxVQUFVLGFBQWEsR0FBRztBQUNyQyxrQkFBVSxzQkFBc0I7QUFBQSxNQUNsQyxPQUFPO0FBQ0wsa0JBQVUsc0JBQXNCO0FBQUEsTUFDbEM7QUFBQSxJQUNGO0FBQ0EsU0FBSyxtQkFBbUI7QUFFeEIsUUFBSSxLQUFLQSxFQUFTLFlBQVksMkJBQTJCLGdCQUFnQixRQUFRO0FBQy9FLFdBQUssVUFBVTtBQUFBLElBQ2pCO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS0Esd0JBQXdCO0FBQ3RCLGVBQVcsYUFBYSxLQUFLNUIsSUFBYztBQUN6QyxnQkFBVSxzQkFBc0I7QUFBQSxJQUNsQztBQUNBLFFBQUksS0FBS21CLE1BQXFCLEtBQUssS0FBS0ssR0FBbUIsV0FBVyxHQUFHO0FBQ3ZFLFdBQUtJLEVBQVMsd0JBQXdCLGlCQUFpQixLQUFLLEtBQUtULElBQW1CLEtBQUtDLEVBQWtCO0FBQzNHLFdBQUtELEtBQW9CO0FBQ3pCLFdBQUtDLEtBQXFCO0FBQUEsSUFDNUI7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBNkRGO0FBbjZDYSxNQUdZLG9CQUFvQjtBQUhoQyxNQUlHVSxLQUFtQixNQUFLO0FBSjNCLE1Bb0VJaUIsS0FBOEIsZUFBZSxLQUFLO0FBcEV0RCxNQXFFSUMsS0FBOEIsZUFBZSxLQUFLO0FBckV0RCxNQXNFSUMsS0FBOEIsZUFBZSxLQUFLO0FBdEV0RCxNQXVFSUMsS0FBOEIsZUFBZSxLQUFLO0FBdkV0RCxNQXdFSUMsS0FBOEIsZUFBZSxLQUFLO0FBeEV0RCxNQXlFSUMsS0FBOEIsZUFBZSxLQUFLO0FBekV0RCxNQTBFSUMsS0FBOEIsZUFBZSxLQUFLO0FBMUV0RCxNQTJFSUMsS0FBOEIsZUFBZSxLQUFLO0FBM0V0RCxNQTRFSUMsS0FBOEIsZUFBZSxLQUFLO0FBNUV0RCxNQTZFSUMsS0FBOEIsZUFBZSxLQUFLO0FBN0V0RCxNQThFSUMsS0FBK0IsZUFBZSxLQUFLO0FBOUV2RCxNQStFSUMsS0FBK0IsZUFBZSxLQUFLO0FBL0V2RCxNQWlGSWQsS0FBb0MsZUFBZSxLQUFLO0FBakY1RCxNQWtGSUMsS0FBb0MsZUFBZSxLQUFLO0FBbEY1RCxNQW1GSUMsS0FBb0MsZUFBZSxLQUFLO0FBQUE7QUFuRjVELE1BdUZJZixLQUFtQztBQXZGN0MsSUFBTSxPQUFOOyIsCiAgIm5hbWVzIjogWyJfX3ByaW1pdGl2ZXMiLCAiX19vcGFxdWVQcmltaXRpdmVzIiwgIl9fdHJhbnNsdWNlbnRQcmltaXRpdmVzIiwgIl9fYmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcyIsICJfX2JsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMiLCAiX19tb3JwaFByaW1pdGl2ZXMiLCAiX19sb2NhbEFBQkIiLCAiX192YW9VaWRzIiwgIl9fbXVsdGlEcmF3VmFvSW5kaWNlcyIsICJfX3ZhcmlhdGlvblZCT1VpZCIsICJfX2hhc0luc3RhbmNlcyIsICJfX2hhc1NrZWxldGFsSW5zdGFuY2UiLCAiX19oYXNCbGVuZFNoYXBlSW5zdGFuY2UiLCAiX19pc0NvbXB1dGVEZWZvcm1hYmxlIiwgIl9fY29tcHV0ZURlZm9ybWFibGVQcmltaXRpdmVDb3VudCIsICJfX2NvbXB1dGVEZWZvcm1hYmxlUG9zaXRpb25VcGRhdGVDb3VudCIsICJfX2NvbXB1dGVEZWZvcm1hYmxlSGFzU2tlbGV0YWwiLCAiX192YXJpYXRpb25WQk9JbnN0YW5jZUNvdW50IiwgIl9fdmFyaWF0aW9uVkJPQ3VsbFRpY2siLCAiX19pbnN0YW5jZVNpZEJhc2UiLCAiX19pbnN0YW5jZVNpZENvdW50IiwgIl9fcmVtYXBQcmVwYXNzSWQiLCAiX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbkZvckFBQkIiLCAiX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbkZvclNldFVwRG9uZSIsICJfX2JlbG9uZ1RvRW50aXRpZXMiLCAiX19pc1ZhcmlhdGlvbkRhdGFEaXJ0eSIsICJfX2hhc0ZhY2VOb3JtYWwiLCAiX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50IiwgIl9fZW5naW5lIiwgIl9fbWVzaFVJRCIsICJfX21lc2hfdWlkX2NvdW50IiwgIl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uIiwgIl9fdmFyaWF0aW9uRW50aXR5SW5mbyIsICJfX2lzSW5zdGFuY2VTaWRUZXh0dXJlTW9kZSIsICJfX3NldFByaW1pdGl2ZXMiLCAiX192YXJpYXRpb25FbnRpdHlVSURzIiwgIl9fdmFyaWF0aW9uVkJPQ29udGVudCIsICJfX3BhY2tlZFZhcmlhdGlvbkVudGl0eUluZm8iLCAiX192YXJpYXRpb25WQk9DdWxsZWRFbnRpdHlTdGFtcCIsICJfX2NoZWNrQ29tcHV0ZURlZm9ybWFibGUiLCAiX19jYWxjTW9ycGhQcmltaXRpdmVzIiwgIl9fdXNlUHJlQ2FsY3VsYXRlZFRhbmdlbnQiLCAiX19jYWxjVGFuZ2VudEZvcjNWZXJ0aWNlcyIsICJfX2NhbGNUYW5nZW50UGVyVmVydGV4IiwgIl9fdG1wUmV0dXJuVmVjM18wIiwgIl9fdG1wUmV0dXJuVmVjM18xIiwgIl9fdG1wUmV0dXJuVmVjM18yIiwgIl9fdG1wVmVjM18wIiwgIl9fdG1wVmVjM18xIiwgIl9fdG1wVmVjM18yIiwgIl9fdG1wVmVjM18zIiwgIl9fdG1wVmVjM180IiwgIl9fdG1wVmVjM181IiwgIl9fdG1wVmVjM182IiwgIl9fdG1wVmVjM183IiwgIl9fdG1wVmVjM184IiwgIl9fdG1wVmVjM185IiwgIl9fdG1wVmVjM18xMCIsICJfX3RtcFZlYzNfMTEiLCAiYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yIiwgIl9fY2FsY0ZhY2VOb3JtYWxGb3IzVmVydGljZXMiXQp9Cg==
