// src/foundation/geometry/Mesh.ts
import { BufferUse } from "../definitions/BufferUse.js";
import { ComponentType } from "../definitions/ComponentType.js";
import { CompositionType } from "../definitions/CompositionType.js";
import { PrimitiveMode } from "../definitions/PrimitiveMode.js";
import { RenderBackend } from "../definitions/RenderBackend.js";
import { VertexAttribute } from "../definitions/VertexAttribute.js";
import { AABB } from "../math/AABB.js";
import { MutableVector3 } from "../math/MutableVector3.js";
import { Vector3 } from "../math/Vector3.js";
import { Is } from "../misc/Is.js";
import { Logger } from "../misc/Logger.js";
import { CGAPIResourceRepository } from "../renderer/CGAPIResourceRepository.js";
import { ModuleManager } from "../system/ModuleManager.js";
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
    this.Nk = [];
    this.Yk = [];
    this.Zk = [];
    this._k = [];
    this.$k = [];
    this.nl = [];
    this.Wk = new AABB();
    this.Qk = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    /** Whether the mesh has instances (see `_isGpuCullable`). */
    this.dl = false;
    /** Whether an instance has a skeletal component (see `_needsComputeDeformation`). */
    this.Uk = false;
    /** Whether an instance has a blend shape component (see `_needsComputeDeformation`). */
    this.el = false;
    /** Cache of `_isComputeDeformable`, valid for the primitive count, position update count and skeletal flag below. */
    this.al = false;
    this.fl = -1;
    this.gl = -1;
    this.hl = false;
    this.il = 0;
    this.jl = 0;
    this.Ok = [];
    /**
     * True when the set of entities that share this mesh changed. The variation data (the instance
     * identities written to the VBO, or the instance SID table in multi-draw mode) then has to be
     * rebuilt, otherwise a draw whose instance count follows `meshEntitiesInner` reads past the end
     * of the buffer. `isSetUpDone` reports false until the next Load stage rebuilds it.
     */
    this.Vk = false;
    /**
     * Specification of when calculate the tangent of a vertex to apply Normal texture (for pbr/MToon shader)
     * 0: Not calculate tangent (not apply normal texture)
     * 1: (default) Use original tangent in a vertex, if a vertex has tangent attribute. If a vertex does not have it, calculate a tangent in a shader.
     * 2: Use original tangent in a vertex, if a vertex has tangent attribute. If a vertex does not have it, precalculate a tangent in the javascript.
     * 3: Calculate all tangent in a shader.
     * 4: Precalculate all tangent in the javascript
     */
    this.tangentCalculationMode = 1;
    this.kl = false;
    this.Rk = 0;
    this.c = engine;
    this.cl = ++_Mesh.ml;
  }
  /**
   * A version incremented whenever the primitive positions of any mesh are updated (see
   * `primitivePositionUpdateCount`), so that caches of the local bounding boxes can be revalidated cheaply.
   * @internal
   */
  static get _primitivePositionUpdateVersion() {
    return _Mesh.ll;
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
    var _a, _b;
    return (_b = (_a = this.Pk()) == null ? void 0 : _a.getVaoUid(index)) != null ? _b : CGAPIResourceRepository.InvalidCGAPIResourceUid;
  }
  /**
   * Gets the VAO (Vertex Array Object) UID for the specified primitive UID.
   * @param primitiveUid - The UID of the primitive
   * @returns The VAO resource handle
   */
  getVaoUidsByPrimitiveUid(primitiveUid) {
    const index = this.Nk.findIndex((primitive) => primitive.primitiveUid === primitiveUid);
    return this.getVaoUids(index);
  }
  /**
   * Gets the inner mesh entities that belong to this mesh.
   * @returns Array of mesh entities
   */
  get meshEntitiesInner() {
    return this.Ok;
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
      return this.Ok.length;
    }
    return this.Sk.length / 4;
  }
  /**
   * Registers this mesh as belonging to a mesh component.
   * @param meshComponent - The mesh component that owns this mesh
   * @internal
   */
  _belongToMeshComponent(meshComponent) {
    var _a;
    this.Ok.push(meshComponent.entity);
    this.Vk = true;
    (_a = this.Pk()) == null ? void 0 : _a.markMultiDrawDirty();
  }
  /**
   * Removes the association with a mesh component.
   * @param meshComponent - The mesh component to remove
   * @internal
   */
  _removeMeshComponent(meshComponent) {
    var _a, _b;
    const entity = meshComponent.entity;
    this.Ok = this.Ok.filter((belongToEntity) => belongToEntity !== entity);
    this.Vk = true;
    for (const belongToEntity of this.Ok) {
      (_a = belongToEntity.tryToGetMeshRenderer()) == null ? void 0 : _a.markNeedsLoad();
    }
    (_b = this.Pk()) == null ? void 0 : _b.markMultiDrawDirty();
  }
  /**
   * Adds primitive.
   * @param primitive The primitive object.
   */
  addPrimitive(primitive) {
    var _a;
    primitive._belongToMesh(this);
    (_a = this.Pk()) == null ? void 0 : _a.markMultiDrawDirty();
    if (isOpaque(primitive)) {
      this.Yk.push(primitive);
    } else if (isTranslucent(primitive)) {
      this.Zk.push(primitive);
    } else if (isBlendWithZWrite(primitive)) {
      this._k.push(primitive);
    } else if (isBlendWithoutZWrite(primitive)) {
      this.$k.push(primitive);
    }
    this.Al(
      this.Yk.concat(this.Zk).concat(this._k).concat(this.$k)
    );
  }
  /**
   * Sets the array of primitives for this mesh.
   * @param primitives - Array of primitives to set
   * @private
   */
  Al(primitives) {
    this.Nk = primitives;
  }
  /**
   * Checks if this mesh has opaque primitives.
   * @returns True if opaque primitives exist, false otherwise
   */
  isExistOpaque() {
    return this.Yk.length > 0;
  }
  /**
   * Checks if this mesh has translucent primitives.
   * @returns True if translucent primitives exist, false otherwise
   */
  isExistTranslucent() {
    return this.Zk.length > 0;
  }
  /**
   * Checks if this mesh has blend-with-z-write primitives.
   * @returns True if blend-with-z-write primitives exist, false otherwise
   */
  isExistBlendWithZWrite() {
    return this._k.length > 0;
  }
  /**
   * Checks if this mesh has blend-without-z-write primitives.
   * @returns True if blend-without-z-write primitives exist, false otherwise
   */
  isExistBlendWithoutZWrite() {
    return this.$k.length > 0;
  }
  /**
   * Gets the primitive at the specified index.
   * @param i - The index of the primitive to retrieve
   * @returns The primitive at the specified index
   */
  getPrimitiveAt(i) {
    return this.Nk[i];
  }
  /**
   * Gets the total number of primitives in this mesh.
   * @returns The number of primitives
   */
  getPrimitiveNumber() {
    return this.Nk.length;
  }
  /**
   * Returns the WebGL2 resources of this mesh, creating them on first use. Undefined unless the engine renders
   * with WebGL2.
   */
  Pk() {
    if (this.Tk === void 0 && this.c.engineState.currentRenderBackend === RenderBackend.WebGL2) {
      const webglModule = ModuleManager.getInstance().getModule("webgl");
      this.Tk = new webglModule.WebGLMeshResources(this.c, this);
    }
    return this.Tk;
  }
  /**
   * The WebGL2 resources of this mesh: the VAOs, the multi-draw instance slots and the packing of the visible
   * instances. Only for the WebGL2 backend.
   * @internal
   */
  get _webglResources() {
    return this.Pk();
  }
  /**
   * Updates the variation VBO (Vertex Buffer Object) for instancing.
   * @returns True if updated, false if not changed (not dirty)
   * @internal
   */
  updateVariationVBO() {
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    if (this.Qk !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      cgApiResourceRepository.deleteVertexBuffer(this.Qk);
    }
    const INVALID_ID = 4294967295;
    const instanceNum = this.Ok.length;
    const entityInfo = new Uint32Array(instanceNum * 4);
    const entityUIDs = new Int32Array(instanceNum);
    let hasSkeletalInstance = false;
    let hasBlendShapeInstance = false;
    for (let i = 0; i < instanceNum; i++) {
      entityUIDs[i] = this.Ok[i].entityUID;
      entityInfo[4 * i + 0] = this.Ok[i].getSceneGraph().componentSID;
      const skeletal = this.Ok[i].tryToGetSkeletal();
      if (skeletal != null) {
        entityInfo[4 * i + 1] = skeletal.componentSID;
      } else {
        entityInfo[4 * i + 1] = INVALID_ID;
      }
      const blendShape = this.Ok[i].tryToGetBlendShape();
      if (blendShape != null) {
        entityInfo[4 * i + 2] = blendShape.componentSID;
      } else {
        entityInfo[4 * i + 2] = INVALID_ID;
      }
      hasSkeletalInstance || (hasSkeletalInstance = skeletal != null);
      hasBlendShapeInstance || (hasBlendShapeInstance = blendShape != null);
    }
    this.dl = instanceNum > 0;
    this.Uk = hasSkeletalInstance;
    this.el = hasBlendShapeInstance;
    const webglResources = this.Pk();
    if (webglResources == null ? void 0 : webglResources.isInstanceSidTextureMode()) {
      this.Qk = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      this.Sk = entityInfo;
      this.Xk = entityUIDs;
      webglResources.onVariationDataUpdated(void 0, instanceNum);
      this.Vk = false;
      webglResources.ensureInstanceSidBase();
      return true;
    }
    this.Qk = cgApiResourceRepository.createVertexBufferFromTypedArray(entityInfo);
    this.Sk = entityInfo;
    this.Xk = entityUIDs;
    webglResources == null ? void 0 : webglResources.onVariationDataUpdated(entityInfo, instanceNum);
    this.Vk = false;
    return true;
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
    var _a;
    const webglResourceRepository = this.c.webglResourceRepository;
    if (this.Qk !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteVertexBuffer(this.Qk);
      this.Qk = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      this.Sk = void 0;
      this.Xk = void 0;
      (_a = this.Tk) == null ? void 0 : _a.onVariationVBODeleted();
      return true;
    }
    return false;
  }
  /**
   * Updates the VAO (Vertex Array Object) for all primitives in this mesh.
   */
  updateVAO() {
    var _a;
    (_a = this.Pk()) == null ? void 0 : _a.updateVAO();
  }
  /**
   * Deletes all VAO (Vertex Array Object) resources for this mesh.
   * Group VAOs are owned by the MultiDrawRepository and are skipped.
   */
  deleteVAO() {
    var _a;
    (_a = this.Tk) == null ? void 0 : _a.deleteVAO();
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
    for (const primitive of this.Nk) {
      const result = primitive.castRay(
        srcPointInLocal,
        directionInLocal,
        true,
        true,
        dotThreshold,
        this.kl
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
    return this.Nk;
  }
  /**
   * Gets the unique identifier for this mesh.
   * @returns The mesh UID
   */
  get meshUID() {
    return this.cl;
  }
  /**
   * Gets the variation VBO UID for internal use.
   * @returns The variation VBO resource handle
   * @internal
   */
  get _variationVBOUid() {
    return this.Qk;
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
   * EntityUIDs of the instances in `_variationEntityInfo`, in the same order.
   * @internal
   */
  get _variationEntityUIDs() {
    return this.Xk;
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
    if (!this.dl) {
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
    if (this.Uk) {
      return true;
    }
    if (!this.el) {
      return false;
    }
    for (let i = 0; i < this.Nk.length; i++) {
      if (this.Nk[i].targets.length > 0) {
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
    if (this.fl === this.Nk.length && this.gl === this.Rk && this.hl === this.Uk) {
      return this.al;
    }
    this.fl = this.Nk.length;
    this.gl = this.Rk;
    this.hl = this.Uk;
    this.al = this.Bl();
    return this.al;
  }
  Bl() {
    if (this.Nk.length === 0) {
      return false;
    }
    const hasAttribute = (semantics, name) => semantics.some((s) => s.split(".")[0] === name);
    for (const primitive of this.Nk) {
      const semantics = primitive.attributeSemantics;
      if (!hasAttribute(semantics, "POSITION")) {
        return false;
      }
      if (this.Uk && (!hasAttribute(semantics, "JOINTS_0") || !hasAttribute(semantics, "WEIGHTS_0"))) {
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
    _Mesh.ll++;
    for (const entity of this.Ok) {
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
    if (this.Rk !== this.il) {
      this.Wk.initialize();
      this.il = this.Rk;
    }
    if (this.Wk.isVanilla()) {
      for (const primitive of this.Nk) {
        this.Wk.mergeAABB(primitive.AABB);
      }
    }
    return this.Wk;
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
  Fl() {
    for (let i = 0; i < this.Nk.length; i++) {
      const morphPrimitive = this.nl[i];
      const primitive = this.Nk[i];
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
    if (!this.Cl()) {
      return;
    }
    for (const primitive of this.Nk) {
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
          this.Dl(i, pos0, pos1, pos2, uv0, uv1, uv2, norm0, tangentAccessor, indicesAccessor);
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
  Dl(i, pos0, pos1, pos2, uv0, uv1, uv2, norm0, tangentAccessor, indicesAccessor) {
    const tan0Vec3 = this.bl(pos0, pos1, pos2, uv0, uv1, uv2, norm0, _Mesh.xl);
    const tan1Vec3 = this.bl(pos1, pos2, pos0, uv1, uv2, uv0, norm0, _Mesh.yl);
    const tan2Vec3 = this.bl(pos2, pos0, pos1, uv2, uv0, uv1, norm0, _Mesh.zl);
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
  bl(pos0Vec3, pos1Vec3, pos2Vec3, uv0Vec2, uv1Vec2, uv2Vec2, norm0Vec3, returnVec3) {
    const cp0 = [
      _Mesh.ta.setComponents(pos0Vec3.x, uv0Vec2.x, uv0Vec2.y),
      _Mesh.ua.setComponents(pos0Vec3.y, uv0Vec2.x, uv0Vec2.y),
      _Mesh.pb.setComponents(pos0Vec3.z, uv0Vec2.x, uv0Vec2.y)
    ];
    const cp1 = [
      _Mesh.ol.setComponents(pos1Vec3.x, uv1Vec2.x, uv1Vec2.y),
      _Mesh.pl.setComponents(pos1Vec3.y, uv1Vec2.x, uv1Vec2.y),
      _Mesh.ql.setComponents(pos1Vec3.z, uv1Vec2.x, uv1Vec2.y)
    ];
    const cp2 = [
      _Mesh.rl.setComponents(pos2Vec3.x, uv2Vec2.x, uv2Vec2.y),
      _Mesh.sl.setComponents(pos2Vec3.y, uv2Vec2.x, uv2Vec2.y),
      _Mesh.tl.setComponents(pos2Vec3.z, uv2Vec2.x, uv2Vec2.y)
    ];
    const u = [];
    const v = [];
    for (let i = 0; i < 3; i++) {
      const v1 = MutableVector3.subtractTo(cp1[i], cp0[i], _Mesh.ul);
      const v2 = MutableVector3.subtractTo(cp2[i], cp1[i], _Mesh.vl);
      const abc = MutableVector3.crossTo(v1, v2, _Mesh.wl);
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
  Cl() {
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
    for (const primitive of this.Nk) {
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
    for (const primitive of this.Nk) {
      const normalIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Normal.XYZ);
      if (normalIdx !== -1) {
        return;
      }
      this.kl = true;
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
        this.El(i, pos0, pos1, pos2, normalAccessor, indicesAccessor);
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
  El(i, pos0, pos1, pos2, normalAccessor, indicesAccessor) {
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
    if (this.Vk) {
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
    if (this.jl !== this.Rk) {
      this.jl = this.Rk;
      return false;
    }
    return true;
  }
  /**
   * Marks this mesh's multi-draw groups (and the legacy setup) for a rebuild.
   * Called when a primitive's attributes or indices change.
   * @internal
   */
  _invalidateMultiDrawStructure() {
    var _a;
    (_a = this.Pk()) == null ? void 0 : _a.markMultiDrawDirty();
  }
  /**
   * Updates VBO (Vertex Buffer Object) and VAO (Vertex Array Object) for all primitives.
   * @internal
   */
  _updateVBOAndVAO() {
    const webglResources = this.Pk();
    if (webglResources == null ? void 0 : webglResources.isInstanceSidTextureMode()) {
      webglResources.markMultiDrawDirty();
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
    if (this.c.engineState.currentRenderBackend !== RenderBackend.WebGPU) {
      this.updateVAO();
    }
  }
  /**
   * Deletes all 3D API vertex data for this mesh.
   */
  delete3DAPIVertexData() {
    var _a;
    for (const primitive of this.Nk) {
      primitive.delete3DAPIVertexData();
    }
    (_a = this.Tk) == null ? void 0 : _a.freeUnusedInstanceSidSlots();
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
_Mesh.ml = _Mesh.invalidateMeshUID;
_Mesh.ta = MutableVector3.zero();
_Mesh.ua = MutableVector3.zero();
_Mesh.pb = MutableVector3.zero();
_Mesh.ol = MutableVector3.zero();
_Mesh.pl = MutableVector3.zero();
_Mesh.ql = MutableVector3.zero();
_Mesh.rl = MutableVector3.zero();
_Mesh.sl = MutableVector3.zero();
_Mesh.tl = MutableVector3.zero();
_Mesh.ul = MutableVector3.zero();
_Mesh.vl = MutableVector3.zero();
_Mesh.wl = MutableVector3.zero();
_Mesh.xl = MutableVector3.zero();
_Mesh.yl = MutableVector3.zero();
_Mesh.zl = MutableVector3.zero();
/** Incremented when the primitive positions of any mesh are updated. */
_Mesh.ll = 0;
var Mesh = _Mesh;
export {
  Mesh
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2VvbWV0cnkvTWVzaC50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDR0FQSVJlc291cmNlSGFuZGxlLCBJbmRleCwgTWVzaFVJRCB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB0eXBlIHsgUm5XZWJHTCB9IGZyb20gJy4uLy4uL3dlYmdsL21haW4nO1xuaW1wb3J0IHR5cGUgeyBXZWJHTE1lc2hSZXNvdXJjZXMgfSBmcm9tICcuLi8uLi93ZWJnbC9XZWJHTE1lc2hSZXNvdXJjZXMnO1xuaW1wb3J0IHR5cGUgeyBNZXNoQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9NZXNoL01lc2hDb21wb25lbnQnO1xuaW1wb3J0IHsgQnVmZmVyVXNlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQnVmZmVyVXNlJztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBQcmltaXRpdmVNb2RlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvUHJpbWl0aXZlTW9kZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgeyBWZXJ0ZXhBdHRyaWJ1dGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9WZXJ0ZXhBdHRyaWJ1dGUnO1xuaW1wb3J0IHR5cGUgeyBJTWVzaEVudGl0eSB9IGZyb20gJy4uL2hlbHBlcnMvRW50aXR5SGVscGVyJztcbmltcG9ydCB7IEFBQkIgfSBmcm9tICcuLi9tYXRoL0FBQkInO1xuaW1wb3J0IHR5cGUgeyBJVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvSVZlY3Rvcic7XG5pbXBvcnQgeyBNdXRhYmxlVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvTXV0YWJsZVZlY3RvcjMnO1xuaW1wb3J0IHR5cGUgeyBWZWN0b3IyIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IyJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjMnO1xuaW1wb3J0IHR5cGUgeyBBY2Nlc3NvciB9IGZyb20gJy4uL21lbW9yeS9BY2Nlc3Nvcic7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uL21pc2MvSXMnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgTW9kdWxlTWFuYWdlciB9IGZyb20gJy4uL3N5c3RlbS9Nb2R1bGVNYW5hZ2VyJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi9QcmltaXRpdmUnO1xuaW1wb3J0IHtcbiAgdHlwZSBJTWVzaCxcbiAgaXNCbGVuZFdpdGhvdXRaV3JpdGUsXG4gIGlzQmxlbmRXaXRoWldyaXRlLFxuICBpc09wYXF1ZSxcbiAgaXNUcmFuc2x1Y2VudCxcbiAgdHlwZSBSYXljYXN0UmVzdWx0RXgxLFxufSBmcm9tICcuL3R5cGVzL0dlb21ldHJ5VHlwZXMnO1xuXG4vKipcbiAqIFRoZSBNZXNoIGNsYXNzLlxuICogVGhpcyBtZXNoIG9iamVjdCBoYXMgcHJpbWl0aXZlcyAoZ2VvbWV0cmllcykgb3IgYSByZWZlcmVuY2Ugb2YgJ29yaWdpbmFsIG1lc2gnLlxuICogSWYgdGhlIGxhdHRlciwgdGhpcyBtZXNoIG9iamVjdCBpcyBhbiAnaW5zdGFuY2VkIG1lc2gnLCB3aGljaCBoYXMgbm8gcHJpbWl0aXZlcy5cbiAqIEluc3RhbmNlZCBtZXNoZXMgcmVmZXIgb3JpZ2luYWwgbWVzaCdzIHByaW1pdGl2ZXMgd2hlbiBkcmF3aW5nLlxuICovXG5leHBvcnQgY2xhc3MgTWVzaCBpbXBsZW1lbnRzIElNZXNoIHtcbiAgcHJpdmF0ZSByZWFkb25seSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIHJlYWRvbmx5IF9fbWVzaFVJRDogTWVzaFVJRDtcbiAgcHVibGljIHN0YXRpYyByZWFkb25seSBpbnZhbGlkYXRlTWVzaFVJRCA9IC0xO1xuICBwdWJsaWMgc3RhdGljIF9fbWVzaF91aWRfY291bnQgPSBNZXNoLmludmFsaWRhdGVNZXNoVUlEO1xuICBwcml2YXRlIF9fcHJpbWl0aXZlczogUHJpbWl0aXZlW10gPSBbXTtcbiAgcHJpdmF0ZSBfX29wYXF1ZVByaW1pdGl2ZXM6IEFycmF5PFByaW1pdGl2ZT4gPSBbXTtcbiAgcHJpdmF0ZSBfX3RyYW5zbHVjZW50UHJpbWl0aXZlczogQXJyYXk8UHJpbWl0aXZlPiA9IFtdO1xuICBwcml2YXRlIF9fYmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlczogQXJyYXk8UHJpbWl0aXZlPiA9IFtdO1xuICBwcml2YXRlIF9fYmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlczogQXJyYXk8UHJpbWl0aXZlPiA9IFtdO1xuICBwcml2YXRlIF9fbW9ycGhQcmltaXRpdmVzOiBBcnJheTxQcmltaXRpdmU+ID0gW107XG4gIHByaXZhdGUgX19sb2NhbEFBQkIgPSBuZXcgQUFCQigpO1xuICBwcml2YXRlIF9fdmFyaWF0aW9uVkJPVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIC8qKiBJbnN0YW5jZSB2YXJpYXRpb24gZGF0YSBvZiBhbGwgdGhlIGVudGl0aWVzLCBpbiB0aGUgb3JkZXIgb2YgYF9fdmFyaWF0aW9uRW50aXR5VUlEc2AuICovXG4gIHByaXZhdGUgX192YXJpYXRpb25FbnRpdHlJbmZvPzogVWludDMyQXJyYXk7XG4gIC8qKiBFbnRpdHlVSURzIG9mIHRoZSBpbnN0YW5jZXMgc3RvcmVkIGluIGBfX3ZhcmlhdGlvbkVudGl0eUluZm9gLiAqL1xuICBwcml2YXRlIF9fdmFyaWF0aW9uRW50aXR5VUlEcz86IEludDMyQXJyYXk7XG4gIC8qKiBXaGV0aGVyIHRoZSBtZXNoIGhhcyBpbnN0YW5jZXMgKHNlZSBgX2lzR3B1Q3VsbGFibGVgKS4gKi9cbiAgcHJpdmF0ZSBfX2hhc0luc3RhbmNlcyA9IGZhbHNlO1xuICAvKiogV2hldGhlciBhbiBpbnN0YW5jZSBoYXMgYSBza2VsZXRhbCBjb21wb25lbnQgKHNlZSBgX25lZWRzQ29tcHV0ZURlZm9ybWF0aW9uYCkuICovXG4gIHByaXZhdGUgX19oYXNTa2VsZXRhbEluc3RhbmNlID0gZmFsc2U7XG4gIC8qKiBXaGV0aGVyIGFuIGluc3RhbmNlIGhhcyBhIGJsZW5kIHNoYXBlIGNvbXBvbmVudCAoc2VlIGBfbmVlZHNDb21wdXRlRGVmb3JtYXRpb25gKS4gKi9cbiAgcHJpdmF0ZSBfX2hhc0JsZW5kU2hhcGVJbnN0YW5jZSA9IGZhbHNlO1xuICAvKiogQ2FjaGUgb2YgYF9pc0NvbXB1dGVEZWZvcm1hYmxlYCwgdmFsaWQgZm9yIHRoZSBwcmltaXRpdmUgY291bnQsIHBvc2l0aW9uIHVwZGF0ZSBjb3VudCBhbmQgc2tlbGV0YWwgZmxhZyBiZWxvdy4gKi9cbiAgcHJpdmF0ZSBfX2lzQ29tcHV0ZURlZm9ybWFibGUgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2NvbXB1dGVEZWZvcm1hYmxlUHJpbWl0aXZlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2NvbXB1dGVEZWZvcm1hYmxlUG9zaXRpb25VcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fY29tcHV0ZURlZm9ybWFibGVIYXNTa2VsZXRhbCA9IGZhbHNlO1xuICAvKiogVGhlIFdlYkdMMiByZXNvdXJjZXM7IGNyZWF0ZWQgb24gZmlyc3QgdXNlIHdoZW4gdGhlIGVuZ2luZSByZW5kZXJzIHdpdGggV2ViR0wyIChzZWUgYF93ZWJnbFJlc291cmNlc2ApLiAqL1xuICBwcml2YXRlIF9fd2ViZ2xSZXNvdXJjZXM/OiBXZWJHTE1lc2hSZXNvdXJjZXM7XG4gIHByaXZhdGUgX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbkZvckFBQkIgPSAwO1xuICBwcml2YXRlIF9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb25Gb3JTZXRVcERvbmUgPSAwO1xuICBwcml2YXRlIF9fYmVsb25nVG9FbnRpdGllczogSU1lc2hFbnRpdHlbXSA9IFtdO1xuICAvKipcbiAgICogVHJ1ZSB3aGVuIHRoZSBzZXQgb2YgZW50aXRpZXMgdGhhdCBzaGFyZSB0aGlzIG1lc2ggY2hhbmdlZC4gVGhlIHZhcmlhdGlvbiBkYXRhICh0aGUgaW5zdGFuY2VcbiAgICogaWRlbnRpdGllcyB3cml0dGVuIHRvIHRoZSBWQk8sIG9yIHRoZSBpbnN0YW5jZSBTSUQgdGFibGUgaW4gbXVsdGktZHJhdyBtb2RlKSB0aGVuIGhhcyB0byBiZVxuICAgKiByZWJ1aWx0LCBvdGhlcndpc2UgYSBkcmF3IHdob3NlIGluc3RhbmNlIGNvdW50IGZvbGxvd3MgYG1lc2hFbnRpdGllc0lubmVyYCByZWFkcyBwYXN0IHRoZSBlbmRcbiAgICogb2YgdGhlIGJ1ZmZlci4gYGlzU2V0VXBEb25lYCByZXBvcnRzIGZhbHNlIHVudGlsIHRoZSBuZXh0IExvYWQgc3RhZ2UgcmVidWlsZHMgaXQuXG4gICAqL1xuICBwcml2YXRlIF9faXNWYXJpYXRpb25EYXRhRGlydHkgPSBmYWxzZTtcblxuICAvKipcbiAgICogU3BlY2lmaWNhdGlvbiBvZiB3aGVuIGNhbGN1bGF0ZSB0aGUgdGFuZ2VudCBvZiBhIHZlcnRleCB0byBhcHBseSBOb3JtYWwgdGV4dHVyZSAoZm9yIHBici9NVG9vbiBzaGFkZXIpXG4gICAqIDA6IE5vdCBjYWxjdWxhdGUgdGFuZ2VudCAobm90IGFwcGx5IG5vcm1hbCB0ZXh0dXJlKVxuICAgKiAxOiAoZGVmYXVsdCkgVXNlIG9yaWdpbmFsIHRhbmdlbnQgaW4gYSB2ZXJ0ZXgsIGlmIGEgdmVydGV4IGhhcyB0YW5nZW50IGF0dHJpYnV0ZS4gSWYgYSB2ZXJ0ZXggZG9lcyBub3QgaGF2ZSBpdCwgY2FsY3VsYXRlIGEgdGFuZ2VudCBpbiBhIHNoYWRlci5cbiAgICogMjogVXNlIG9yaWdpbmFsIHRhbmdlbnQgaW4gYSB2ZXJ0ZXgsIGlmIGEgdmVydGV4IGhhcyB0YW5nZW50IGF0dHJpYnV0ZS4gSWYgYSB2ZXJ0ZXggZG9lcyBub3QgaGF2ZSBpdCwgcHJlY2FsY3VsYXRlIGEgdGFuZ2VudCBpbiB0aGUgamF2YXNjcmlwdC5cbiAgICogMzogQ2FsY3VsYXRlIGFsbCB0YW5nZW50IGluIGEgc2hhZGVyLlxuICAgKiA0OiBQcmVjYWxjdWxhdGUgYWxsIHRhbmdlbnQgaW4gdGhlIGphdmFzY3JpcHRcbiAgICovXG4gIHB1YmxpYyB0YW5nZW50Q2FsY3VsYXRpb25Nb2RlOiBJbmRleCA9IDE7XG5cbiAgcHJpdmF0ZSBfX2hhc0ZhY2VOb3JtYWwgPSBmYWxzZTtcblxuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfMDogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM18xOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzI6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfMzogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM180OiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzU6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfNjogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM183OiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzg6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfOTogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM18xMDogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM18xMTogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBSZXR1cm5WZWMzXzA6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFJldHVyblZlYzNfMTogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wUmV0dXJuVmVjM18yOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcblxuICBwcml2YXRlIF9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCA9IDA7XG4gIC8qKiBJbmNyZW1lbnRlZCB3aGVuIHRoZSBwcmltaXRpdmUgcG9zaXRpb25zIG9mIGFueSBtZXNoIGFyZSB1cGRhdGVkLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlVmVyc2lvbiA9IDA7XG5cbiAgLyoqXG4gICAqIEEgdmVyc2lvbiBpbmNyZW1lbnRlZCB3aGVuZXZlciB0aGUgcHJpbWl0aXZlIHBvc2l0aW9ucyBvZiBhbnkgbWVzaCBhcmUgdXBkYXRlZCAoc2VlXG4gICAqIGBwcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50YCksIHNvIHRoYXQgY2FjaGVzIG9mIHRoZSBsb2NhbCBib3VuZGluZyBib3hlcyBjYW4gYmUgcmV2YWxpZGF0ZWQgY2hlYXBseS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgZ2V0IF9wcmltaXRpdmVQb3NpdGlvblVwZGF0ZVZlcnNpb24oKTogbnVtYmVyIHtcbiAgICByZXR1cm4gTWVzaC5fX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25zdHJ1Y3RvclxuICAgKi9cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX19tZXNoVUlEID0gKytNZXNoLl9fbWVzaF91aWRfY291bnQ7XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBQdWJsaWMgTWVtYmVyc1xuICAvLy9cbiAgLy8vXG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIFZBTyAoVmVydGV4IEFycmF5IE9iamVjdCkgVUlEIGZvciB0aGUgc3BlY2lmaWVkIGluZGV4LlxuICAgKiBAcGFyYW0gaW5kZXggLSBUaGUgaW5kZXggb2YgdGhlIHByaW1pdGl2ZVxuICAgKiBAcmV0dXJucyBUaGUgVkFPIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgcHVibGljIGdldFZhb1VpZHMoaW5kZXg6IEluZGV4KTogQ0dBUElSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX19nZXRXZWJHTFJlc291cmNlcygpPy5nZXRWYW9VaWQoaW5kZXgpID8/IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIFZBTyAoVmVydGV4IEFycmF5IE9iamVjdCkgVUlEIGZvciB0aGUgc3BlY2lmaWVkIHByaW1pdGl2ZSBVSUQuXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWQgLSBUaGUgVUlEIG9mIHRoZSBwcmltaXRpdmVcbiAgICogQHJldHVybnMgVGhlIFZBTyByZXNvdXJjZSBoYW5kbGVcbiAgICovXG4gIHB1YmxpYyBnZXRWYW9VaWRzQnlQcmltaXRpdmVVaWQocHJpbWl0aXZlVWlkOiBJbmRleCk6IENHQVBJUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IGluZGV4ID0gdGhpcy5fX3ByaW1pdGl2ZXMuZmluZEluZGV4KHByaW1pdGl2ZSA9PiBwcmltaXRpdmUucHJpbWl0aXZlVWlkID09PSBwcmltaXRpdmVVaWQpO1xuXG4gICAgcmV0dXJuIHRoaXMuZ2V0VmFvVWlkcyhpbmRleCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5uZXIgbWVzaCBlbnRpdGllcyB0aGF0IGJlbG9uZyB0byB0aGlzIG1lc2guXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIG1lc2ggZW50aXRpZXNcbiAgICovXG4gIGdldCBtZXNoRW50aXRpZXNJbm5lcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXM7XG4gIH1cblxuICAvKipcbiAgICogVGhlIG51bWJlciBvZiBpbnN0YW5jZXMgd2hvc2UgaWRlbnRpdGllcyBhcmUgaW4gdGhlIHZhcmlhdGlvbiBkYXRhICh0aGUgaW5zdGFuY2UgZGF0YSB0aGUgR1BVXG4gICAqIHJlYWRzKS4gQSBkcmF3IGhhcyB0byB1c2UgdGhpcyBpbnN0ZWFkIG9mIGBtZXNoRW50aXRpZXNJbm5lci5sZW5ndGhgOiBhbiBlbnRpdHkgdGhhdCBqb2luZWRcbiAgICogdGhlIG1lc2ggYWZ0ZXIgdGhlIGxhc3QgTG9hZCBzdGFnZSBpcyBub3QgaW4gdGhlIHZhcmlhdGlvbiBkYXRhIHlldCwgc28gZHJhd2luZyBpdCB3b3VsZCByZWFkXG4gICAqIHBhc3QgdGhlIGVuZCBvZiB0aGUgaW5zdGFuY2UgYnVmZmVyLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfdmFyaWF0aW9uSW5zdGFuY2VDb3VudCgpOiBudW1iZXIge1xuICAgIGlmICh0aGlzLl9fdmFyaWF0aW9uRW50aXR5SW5mbyA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMubGVuZ3RoO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm8ubGVuZ3RoIC8gNDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgdGhpcyBtZXNoIGFzIGJlbG9uZ2luZyB0byBhIG1lc2ggY29tcG9uZW50LlxuICAgKiBAcGFyYW0gbWVzaENvbXBvbmVudCAtIFRoZSBtZXNoIGNvbXBvbmVudCB0aGF0IG93bnMgdGhpcyBtZXNoXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2JlbG9uZ1RvTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50KSB7XG4gICAgdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMucHVzaChtZXNoQ29tcG9uZW50LmVudGl0eSk7XG4gICAgLy8gVGhlIG5ldyBpbnN0YW5jZSBoYXMgdG8gYmUgYWRkZWQgdG8gdGhlIHZhcmlhdGlvbiBkYXRhIChpdHMgc2NlbmUgZ3JhcGggU0lEIGFuZCBzbyBvbikuXG4gICAgdGhpcy5fX2lzVmFyaWF0aW9uRGF0YURpcnR5ID0gdHJ1ZTtcbiAgICB0aGlzLl9fZ2V0V2ViR0xSZXNvdXJjZXMoKT8ubWFya011bHRpRHJhd0RpcnR5KCk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGUgYXNzb2NpYXRpb24gd2l0aCBhIG1lc2ggY29tcG9uZW50LlxuICAgKiBAcGFyYW0gbWVzaENvbXBvbmVudCAtIFRoZSBtZXNoIGNvbXBvbmVudCB0byByZW1vdmVcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfcmVtb3ZlTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50KSB7XG4gICAgY29uc3QgZW50aXR5ID0gbWVzaENvbXBvbmVudC5lbnRpdHk7XG4gICAgdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMgPSB0aGlzLl9fYmVsb25nVG9FbnRpdGllcy5maWx0ZXIoYmVsb25nVG9FbnRpdHkgPT4gYmVsb25nVG9FbnRpdHkgIT09IGVudGl0eSk7XG4gICAgLy8gVGhlIHJlbW92ZWQgaW5zdGFuY2UgaGFzIHRvIGxlYXZlIHRoZSB2YXJpYXRpb24gZGF0YSwgYW5kIHRoZSByZW1haW5pbmcgaW5zdGFuY2VzIGdldCBhXG4gICAgLy8gTG9hZCBwYXNzIHNvIHRoYXQgdGhlIGRhdGEgaXMgcmVidWlsdCBldmVuIHdoaWxlIHRoZSBzY2VuZSBpcyBvdGhlcndpc2Ugc3RhdGljLlxuICAgIHRoaXMuX19pc1ZhcmlhdGlvbkRhdGFEaXJ0eSA9IHRydWU7XG4gICAgZm9yIChjb25zdCBiZWxvbmdUb0VudGl0eSBvZiB0aGlzLl9fYmVsb25nVG9FbnRpdGllcykge1xuICAgICAgYmVsb25nVG9FbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXIoKT8ubWFya05lZWRzTG9hZCgpO1xuICAgIH1cbiAgICB0aGlzLl9fZ2V0V2ViR0xSZXNvdXJjZXMoKT8ubWFya011bHRpRHJhd0RpcnR5KCk7XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBwcmltaXRpdmUuXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgVGhlIHByaW1pdGl2ZSBvYmplY3QuXG4gICAqL1xuICBwdWJsaWMgYWRkUHJpbWl0aXZlKHByaW1pdGl2ZTogUHJpbWl0aXZlKTogdm9pZCB7XG4gICAgcHJpbWl0aXZlLl9iZWxvbmdUb01lc2godGhpcyk7XG4gICAgdGhpcy5fX2dldFdlYkdMUmVzb3VyY2VzKCk/Lm1hcmtNdWx0aURyYXdEaXJ0eSgpO1xuXG4gICAgaWYgKGlzT3BhcXVlKHByaW1pdGl2ZSkpIHtcbiAgICAgIHRoaXMuX19vcGFxdWVQcmltaXRpdmVzLnB1c2gocHJpbWl0aXZlKTtcbiAgICB9IGVsc2UgaWYgKGlzVHJhbnNsdWNlbnQocHJpbWl0aXZlKSkge1xuICAgICAgdGhpcy5fX3RyYW5zbHVjZW50UHJpbWl0aXZlcy5wdXNoKHByaW1pdGl2ZSk7XG4gICAgfSBlbHNlIGlmIChpc0JsZW5kV2l0aFpXcml0ZShwcmltaXRpdmUpKSB7XG4gICAgICB0aGlzLl9fYmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcy5wdXNoKHByaW1pdGl2ZSk7XG4gICAgfSBlbHNlIGlmIChpc0JsZW5kV2l0aG91dFpXcml0ZShwcmltaXRpdmUpKSB7XG4gICAgICB0aGlzLl9fYmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcy5wdXNoKHByaW1pdGl2ZSk7XG4gICAgfVxuICAgIHRoaXMuX19zZXRQcmltaXRpdmVzKFxuICAgICAgdGhpcy5fX29wYXF1ZVByaW1pdGl2ZXNcbiAgICAgICAgLmNvbmNhdCh0aGlzLl9fdHJhbnNsdWNlbnRQcmltaXRpdmVzKVxuICAgICAgICAuY29uY2F0KHRoaXMuX19ibGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzKVxuICAgICAgICAuY29uY2F0KHRoaXMuX19ibGVuZFdpdGhvdXRaV3JpdGVQcmltaXRpdmVzKVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgYXJyYXkgb2YgcHJpbWl0aXZlcyBmb3IgdGhpcyBtZXNoLlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlcyAtIEFycmF5IG9mIHByaW1pdGl2ZXMgdG8gc2V0XG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fc2V0UHJpbWl0aXZlcyhwcmltaXRpdmVzOiBQcmltaXRpdmVbXSkge1xuICAgIHRoaXMuX19wcmltaXRpdmVzID0gcHJpbWl0aXZlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtZXNoIGhhcyBvcGFxdWUgcHJpbWl0aXZlcy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBvcGFxdWUgcHJpbWl0aXZlcyBleGlzdCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBwdWJsaWMgaXNFeGlzdE9wYXF1ZSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX29wYXF1ZVByaW1pdGl2ZXMubGVuZ3RoID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtZXNoIGhhcyB0cmFuc2x1Y2VudCBwcmltaXRpdmVzLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRyYW5zbHVjZW50IHByaW1pdGl2ZXMgZXhpc3QsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgcHVibGljIGlzRXhpc3RUcmFuc2x1Y2VudCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX3RyYW5zbHVjZW50UHJpbWl0aXZlcy5sZW5ndGggPiAwO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1lc2ggaGFzIGJsZW5kLXdpdGgtei13cml0ZSBwcmltaXRpdmVzLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIGJsZW5kLXdpdGgtei13cml0ZSBwcmltaXRpdmVzIGV4aXN0LCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHB1YmxpYyBpc0V4aXN0QmxlbmRXaXRoWldyaXRlKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fYmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcy5sZW5ndGggPiAwO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1lc2ggaGFzIGJsZW5kLXdpdGhvdXQtei13cml0ZSBwcmltaXRpdmVzLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIGJsZW5kLXdpdGhvdXQtei13cml0ZSBwcmltaXRpdmVzIGV4aXN0LCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHB1YmxpYyBpc0V4aXN0QmxlbmRXaXRob3V0WldyaXRlKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fYmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcy5sZW5ndGggPiAwO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHByaW1pdGl2ZSBhdCB0aGUgc3BlY2lmaWVkIGluZGV4LlxuICAgKiBAcGFyYW0gaSAtIFRoZSBpbmRleCBvZiB0aGUgcHJpbWl0aXZlIHRvIHJldHJpZXZlXG4gICAqIEByZXR1cm5zIFRoZSBwcmltaXRpdmUgYXQgdGhlIHNwZWNpZmllZCBpbmRleFxuICAgKi9cbiAgcHVibGljIGdldFByaW1pdGl2ZUF0KGk6IG51bWJlcik6IFByaW1pdGl2ZSB7XG4gICAgLy8gaWYgKHRoaXMud2VpZ2h0cy5sZW5ndGggPiAwKSB7XG4gICAgLy8gcmV0dXJuIHRoaXMuX19tb3JwaFByaW1pdGl2ZXNbaV07XG4gICAgLy8gfSBlbHNlIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZXNbaV07XG4gICAgLy8gfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHRvdGFsIG51bWJlciBvZiBwcmltaXRpdmVzIGluIHRoaXMgbWVzaC5cbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiBwcmltaXRpdmVzXG4gICAqL1xuICBwdWJsaWMgZ2V0UHJpbWl0aXZlTnVtYmVyKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19wcmltaXRpdmVzLmxlbmd0aDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBXZWJHTDIgcmVzb3VyY2VzIG9mIHRoaXMgbWVzaCwgY3JlYXRpbmcgdGhlbSBvbiBmaXJzdCB1c2UuIFVuZGVmaW5lZCB1bmxlc3MgdGhlIGVuZ2luZSByZW5kZXJzXG4gICAqIHdpdGggV2ViR0wyLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFdlYkdMUmVzb3VyY2VzKCk6IFdlYkdMTWVzaFJlc291cmNlcyB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKFxuICAgICAgdGhpcy5fX3dlYmdsUmVzb3VyY2VzID09PSB1bmRlZmluZWQgJiZcbiAgICAgIHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR0wyXG4gICAgKSB7XG4gICAgICBjb25zdCB3ZWJnbE1vZHVsZSA9IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5nZXRNb2R1bGUoJ3dlYmdsJykgYXMgUm5XZWJHTDtcbiAgICAgIHRoaXMuX193ZWJnbFJlc291cmNlcyA9IG5ldyB3ZWJnbE1vZHVsZS5XZWJHTE1lc2hSZXNvdXJjZXModGhpcy5fX2VuZ2luZSwgdGhpcyk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd2ViZ2xSZXNvdXJjZXM7XG4gIH1cblxuICAvKipcbiAgICogVGhlIFdlYkdMMiByZXNvdXJjZXMgb2YgdGhpcyBtZXNoOiB0aGUgVkFPcywgdGhlIG11bHRpLWRyYXcgaW5zdGFuY2Ugc2xvdHMgYW5kIHRoZSBwYWNraW5nIG9mIHRoZSB2aXNpYmxlXG4gICAqIGluc3RhbmNlcy4gT25seSBmb3IgdGhlIFdlYkdMMiBiYWNrZW5kLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfd2ViZ2xSZXNvdXJjZXMoKTogV2ViR0xNZXNoUmVzb3VyY2VzIHtcbiAgICByZXR1cm4gdGhpcy5fX2dldFdlYkdMUmVzb3VyY2VzKCkhO1xuICB9XG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSB2YXJpYXRpb24gVkJPIChWZXJ0ZXggQnVmZmVyIE9iamVjdCkgZm9yIGluc3RhbmNpbmcuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdXBkYXRlZCwgZmFsc2UgaWYgbm90IGNoYW5nZWQgKG5vdCBkaXJ0eSlcbiAgICogQGludGVybmFsXG4gICAqL1xuICB1cGRhdGVWYXJpYXRpb25WQk8oKTogYm9vbGVhbiB7XG4gICAgY29uc3QgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuXG4gICAgaWYgKHRoaXMuX192YXJpYXRpb25WQk9VaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVWZXJ0ZXhCdWZmZXIodGhpcy5fX3ZhcmlhdGlvblZCT1VpZCk7XG4gICAgfVxuXG4gICAgY29uc3QgSU5WQUxJRF9JRCA9IDB4ZmZmZl9mZmZmO1xuICAgIGNvbnN0IGluc3RhbmNlTnVtID0gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMubGVuZ3RoO1xuICAgIC8vIGNvbnN0IGVudGl0eUluZm8gPSBuZXcgRmxvYXQzMkFycmF5KGluc3RhbmNlTnVtKTtcbiAgICBjb25zdCBlbnRpdHlJbmZvID0gbmV3IFVpbnQzMkFycmF5KGluc3RhbmNlTnVtICogNCk7XG4gICAgY29uc3QgZW50aXR5VUlEcyA9IG5ldyBJbnQzMkFycmF5KGluc3RhbmNlTnVtKTtcbiAgICBsZXQgaGFzU2tlbGV0YWxJbnN0YW5jZSA9IGZhbHNlO1xuICAgIGxldCBoYXNCbGVuZFNoYXBlSW5zdGFuY2UgPSBmYWxzZTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGluc3RhbmNlTnVtOyBpKyspIHtcbiAgICAgIGVudGl0eVVJRHNbaV0gPSB0aGlzLl9fYmVsb25nVG9FbnRpdGllc1tpXS5lbnRpdHlVSUQ7XG4gICAgICBlbnRpdHlJbmZvWzQgKiBpICsgMF0gPSB0aGlzLl9fYmVsb25nVG9FbnRpdGllc1tpXS5nZXRTY2VuZUdyYXBoKCkuY29tcG9uZW50U0lEO1xuICAgICAgY29uc3Qgc2tlbGV0YWwgPSB0aGlzLl9fYmVsb25nVG9FbnRpdGllc1tpXS50cnlUb0dldFNrZWxldGFsKCk7XG4gICAgICBpZiAoc2tlbGV0YWwgIT0gbnVsbCkge1xuICAgICAgICBlbnRpdHlJbmZvWzQgKiBpICsgMV0gPSBza2VsZXRhbC5jb21wb25lbnRTSUQ7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBlbnRpdHlJbmZvWzQgKiBpICsgMV0gPSBJTlZBTElEX0lEO1xuICAgICAgfVxuICAgICAgY29uc3QgYmxlbmRTaGFwZSA9IHRoaXMuX19iZWxvbmdUb0VudGl0aWVzW2ldLnRyeVRvR2V0QmxlbmRTaGFwZSgpO1xuICAgICAgaWYgKGJsZW5kU2hhcGUgIT0gbnVsbCkge1xuICAgICAgICBlbnRpdHlJbmZvWzQgKiBpICsgMl0gPSBibGVuZFNoYXBlLmNvbXBvbmVudFNJRDtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGVudGl0eUluZm9bNCAqIGkgKyAyXSA9IElOVkFMSURfSUQ7XG4gICAgICB9XG4gICAgICBoYXNTa2VsZXRhbEluc3RhbmNlIHx8PSBza2VsZXRhbCAhPSBudWxsO1xuICAgICAgaGFzQmxlbmRTaGFwZUluc3RhbmNlIHx8PSBibGVuZFNoYXBlICE9IG51bGw7XG4gICAgfVxuICAgIHRoaXMuX19oYXNJbnN0YW5jZXMgPSBpbnN0YW5jZU51bSA+IDA7XG4gICAgdGhpcy5fX2hhc1NrZWxldGFsSW5zdGFuY2UgPSBoYXNTa2VsZXRhbEluc3RhbmNlO1xuICAgIHRoaXMuX19oYXNCbGVuZFNoYXBlSW5zdGFuY2UgPSBoYXNCbGVuZFNoYXBlSW5zdGFuY2U7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZXMgPSB0aGlzLl9fZ2V0V2ViR0xSZXNvdXJjZXMoKTtcbiAgICBpZiAod2ViZ2xSZXNvdXJjZXM/LmlzSW5zdGFuY2VTaWRUZXh0dXJlTW9kZSgpKSB7XG4gICAgICAvLyBUaGUgaW5zdGFuY2UgaWRlbnRpdGllcyBsaXZlIGluIHRoZSBlbmdpbmUtd2lkZSBTSUQgdGFibGUgaW5zdGVhZCBvZiBhIHBlci1tZXNoIFZCTy5cbiAgICAgIHRoaXMuX192YXJpYXRpb25WQk9VaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICAgIHRoaXMuX192YXJpYXRpb25FbnRpdHlJbmZvID0gZW50aXR5SW5mbztcbiAgICAgIHRoaXMuX192YXJpYXRpb25FbnRpdHlVSURzID0gZW50aXR5VUlEcztcbiAgICAgIHdlYmdsUmVzb3VyY2VzLm9uVmFyaWF0aW9uRGF0YVVwZGF0ZWQodW5kZWZpbmVkLCBpbnN0YW5jZU51bSk7XG4gICAgICB0aGlzLl9faXNWYXJpYXRpb25EYXRhRGlydHkgPSBmYWxzZTtcbiAgICAgIHdlYmdsUmVzb3VyY2VzLmVuc3VyZUluc3RhbmNlU2lkQmFzZSgpO1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuXG4gICAgdGhpcy5fX3ZhcmlhdGlvblZCT1VpZCA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZVZlcnRleEJ1ZmZlckZyb21UeXBlZEFycmF5KGVudGl0eUluZm8pO1xuICAgIHRoaXMuX192YXJpYXRpb25FbnRpdHlJbmZvID0gZW50aXR5SW5mbztcbiAgICB0aGlzLl9fdmFyaWF0aW9uRW50aXR5VUlEcyA9IGVudGl0eVVJRHM7XG4gICAgd2ViZ2xSZXNvdXJjZXM/Lm9uVmFyaWF0aW9uRGF0YVVwZGF0ZWQoZW50aXR5SW5mbywgaW5zdGFuY2VOdW0pO1xuICAgIHRoaXMuX19pc1ZhcmlhdGlvbkRhdGFEaXJ0eSA9IGZhbHNlO1xuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvLy9cbiAgLy8vIFB1YmxpYyBXZWJHTC1yZWxhdGVkIE1ldGhvZHNcbiAgLy8vXG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgdGhlIHZhcmlhdGlvbiBWQk8gKFZlcnRleCBCdWZmZXIgT2JqZWN0KS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB1cGRhdGVkLCBmYWxzZSBpZiBub3QgY2hhbmdlZCAobm90IGRpcnR5KVxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGRlbGV0ZVZhcmlhdGlvblZCTygpOiBib29sZWFuIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgaWYgKHRoaXMuX192YXJpYXRpb25WQk9VaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVWZXJ0ZXhCdWZmZXIodGhpcy5fX3ZhcmlhdGlvblZCT1VpZCk7XG4gICAgICB0aGlzLl9fdmFyaWF0aW9uVkJPVWlkID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgICB0aGlzLl9fdmFyaWF0aW9uRW50aXR5SW5mbyA9IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX192YXJpYXRpb25FbnRpdHlVSURzID0gdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX3dlYmdsUmVzb3VyY2VzPy5vblZhcmlhdGlvblZCT0RlbGV0ZWQoKTtcblxuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBWQU8gKFZlcnRleCBBcnJheSBPYmplY3QpIGZvciBhbGwgcHJpbWl0aXZlcyBpbiB0aGlzIG1lc2guXG4gICAqL1xuICBwdWJsaWMgdXBkYXRlVkFPKCk6IHZvaWQge1xuICAgIHRoaXMuX19nZXRXZWJHTFJlc291cmNlcygpPy51cGRhdGVWQU8oKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIGFsbCBWQU8gKFZlcnRleCBBcnJheSBPYmplY3QpIHJlc291cmNlcyBmb3IgdGhpcyBtZXNoLlxuICAgKiBHcm91cCBWQU9zIGFyZSBvd25lZCBieSB0aGUgTXVsdGlEcmF3UmVwb3NpdG9yeSBhbmQgYXJlIHNraXBwZWQuXG4gICAqL1xuICBwdWJsaWMgZGVsZXRlVkFPKCkge1xuICAgIHRoaXMuX193ZWJnbFJlc291cmNlcz8uZGVsZXRlVkFPKCk7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybXMgcmF5IGNhc3RpbmcgYWdhaW5zdCB0aGlzIG1lc2ggdG8gZmluZCBpbnRlcnNlY3Rpb24gcG9pbnRzLlxuICAgKiBAcGFyYW0gc3JjUG9pbnRJbkxvY2FsIC0gVGhlIHJheSBvcmlnaW4gcG9pbnQgaW4gbG9jYWwgc3BhY2VcbiAgICogQHBhcmFtIGRpcmVjdGlvbkluTG9jYWwgLSBUaGUgcmF5IGRpcmVjdGlvbiBpbiBsb2NhbCBzcGFjZVxuICAgKiBAcGFyYW0gZG90VGhyZXNob2xkIC0gVGhlIGRvdCBwcm9kdWN0IHRocmVzaG9sZCBmb3IgYmFjay1mYWNlIGN1bGxpbmcgKGRlZmF1bHQ6IDApXG4gICAqIEByZXR1cm5zIFJheSBjYXN0aW5nIHJlc3VsdCB3aXRoIGludGVyc2VjdGlvbiBpbmZvcm1hdGlvblxuICAgKi9cbiAgcHVibGljIGNhc3RSYXkoc3JjUG9pbnRJbkxvY2FsOiBJVmVjdG9yMywgZGlyZWN0aW9uSW5Mb2NhbDogSVZlY3RvcjMsIGRvdFRocmVzaG9sZCA9IDApOiBSYXljYXN0UmVzdWx0RXgxIHtcbiAgICBsZXQgZmluYWxTaG9ydGVzdEludGVyc2VjdGVkUG9zVmVjMzogSVZlY3RvcjMgfCB1bmRlZmluZWQ7XG4gICAgbGV0IGZpbmFsU2hvcnRlc3RUID0gTnVtYmVyLk1BWF9WQUxVRTtcbiAgICBsZXQgdSA9IDA7XG4gICAgbGV0IHYgPSAwO1xuICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIHRoaXMuX19wcmltaXRpdmVzKSB7XG4gICAgICBjb25zdCByZXN1bHQgPSBwcmltaXRpdmUuY2FzdFJheShcbiAgICAgICAgc3JjUG9pbnRJbkxvY2FsLFxuICAgICAgICBkaXJlY3Rpb25JbkxvY2FsLFxuICAgICAgICB0cnVlLFxuICAgICAgICB0cnVlLFxuICAgICAgICBkb3RUaHJlc2hvbGQsXG4gICAgICAgIHRoaXMuX19oYXNGYWNlTm9ybWFsXG4gICAgICApO1xuICAgICAgaWYgKElzLmRlZmluZWQocmVzdWx0LmRhdGEpICYmIHJlc3VsdC5kYXRhPy50IDwgZmluYWxTaG9ydGVzdFQpIHtcbiAgICAgICAgZmluYWxTaG9ydGVzdFQgPSByZXN1bHQuZGF0YS50O1xuICAgICAgICBmaW5hbFNob3J0ZXN0SW50ZXJzZWN0ZWRQb3NWZWMzID0gcmVzdWx0LmRhdGEucG9zaXRpb24hO1xuICAgICAgICB1ID0gcmVzdWx0LmRhdGEudTtcbiAgICAgICAgdiA9IHJlc3VsdC5kYXRhLnY7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKElzLmRlZmluZWQoZmluYWxTaG9ydGVzdEludGVyc2VjdGVkUG9zVmVjMykpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHJlc3VsdDogdHJ1ZSxcbiAgICAgICAgZGF0YToge1xuICAgICAgICAgIHQ6IGZpbmFsU2hvcnRlc3RULFxuICAgICAgICAgIHUsXG4gICAgICAgICAgdixcbiAgICAgICAgICBwb3NpdGlvbjogZmluYWxTaG9ydGVzdEludGVyc2VjdGVkUG9zVmVjMyxcbiAgICAgICAgfSxcbiAgICAgIH07XG4gICAgfVxuICAgIHJldHVybiB7XG4gICAgICByZXN1bHQ6IGZhbHNlLFxuICAgIH07XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBBY2Nlc3NvcnNcbiAgLy8vXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBhcnJheSBvZiBwcmltaXRpdmVzIGluIHRoaXMgbWVzaC5cbiAgICogQHJldHVybnMgQXJyYXkgb2YgcHJpbWl0aXZlc1xuICAgKi9cbiAgZ2V0IHByaW1pdGl2ZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19wcmltaXRpdmVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVuaXF1ZSBpZGVudGlmaWVyIGZvciB0aGlzIG1lc2guXG4gICAqIEByZXR1cm5zIFRoZSBtZXNoIFVJRFxuICAgKi9cbiAgZ2V0IG1lc2hVSUQoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19tZXNoVUlEO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZhcmlhdGlvbiBWQk8gVUlEIGZvciBpbnRlcm5hbCB1c2UuXG4gICAqIEByZXR1cm5zIFRoZSB2YXJpYXRpb24gVkJPIHJlc291cmNlIGhhbmRsZVxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfdmFyaWF0aW9uVkJPVWlkKCk6IENHQVBJUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdmFyaWF0aW9uVkJPVWlkO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSBvZiB0aGUgaW5zdGFuY2VzLCBhcyB3cml0dGVuIHRvIHRoZSB2YXJpYXRpb24gVkJPIGJ5IGB1cGRhdGVWYXJpYXRpb25WQk9gOlxuICAgKiBgW3NjZW5lR3JhcGhTSUQsIHNrZWxldGFsU0lELCBibGVuZFNoYXBlU0lELCAwXWAgcGVyIGluc3RhbmNlLCBpbiB0aGUgb3JkZXIgb2YgYG1lc2hFbnRpdGllc0lubmVyYC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX3ZhcmlhdGlvbkVudGl0eUluZm8oKTogVWludDMyQXJyYXkgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fdmFyaWF0aW9uRW50aXR5SW5mbztcbiAgfVxuXG4gIC8qKlxuICAgKiBFbnRpdHlVSURzIG9mIHRoZSBpbnN0YW5jZXMgaW4gYF92YXJpYXRpb25FbnRpdHlJbmZvYCwgaW4gdGhlIHNhbWUgb3JkZXIuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF92YXJpYXRpb25FbnRpdHlVSURzKCk6IEludDMyQXJyYXkgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fdmFyaWF0aW9uRW50aXR5VUlEcztcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBpbnN0YW5jZXMgb2YgdGhpcyBtZXNoIGNhbiBiZSBjdWxsZWQgb24gdGhlIEdQVSAoV2ViR1BVIEdQVSBjdWxsaW5nKS5cbiAgICogVGhlIGJvdW5kaW5nIGJveGVzIG9mIHRoZSBkZWZvcm1lZCBpbnN0YW5jZXMgKHNraW5uaW5nLCBibGVuZCBzaGFwZXMpIGRlcGVuZCBvbiB0aGUgZGVmb3JtYXRpb246IHRoZXkgYXJlIGN1bGxlZCBvblxuICAgKiB0aGUgR1BVIG9ubHkgd2hlbiB0aGVpciB2ZXJ0aWNlcyBhcmUgZGVmb3JtZWQgYnkgdGhlIGNvbXB1dGUgc2hhZGVyIChgQ29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZGAgYW5kXG4gICAqIGBfaXNDb21wdXRlRGVmb3JtYWJsZWApLCB3aGljaCBjb21wdXRlcyB0aGVpciBib3VuZGluZyBib3hlcy4gT3RoZXJ3aXNlIHRoZXkgYXJlIGN1bGxlZCBvbiB0aGUgQ1BVLlxuICAgKiBVcGRhdGVkIGJ5IGB1cGRhdGVWYXJpYXRpb25WQk9gLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfaXNHcHVDdWxsYWJsZSgpOiBib29sZWFuIHtcbiAgICBpZiAoIXRoaXMuX19oYXNJbnN0YW5jZXMpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgaWYgKCF0aGlzLl9uZWVkc0NvbXB1dGVEZWZvcm1hdGlvbikge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQgJiYgdGhpcy5faXNDb21wdXRlRGVmb3JtYWJsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSB2ZXJ0aWNlcyBvZiB0aGUgaW5zdGFuY2VzIGFyZSBkZWZvcm1lZCB3aGVuIGRyYXduOiBhbiBpbnN0YW5jZSBoYXMgYSBza2VsZXRhbCBjb21wb25lbnQsIG9yIGEgYmxlbmRcbiAgICogc2hhcGUgY29tcG9uZW50IHdoaWxlIGEgcHJpbWl0aXZlIGhhcyBtb3JwaCB0YXJnZXRzLiBVcGRhdGVkIGJ5IGB1cGRhdGVWYXJpYXRpb25WQk9gLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfbmVlZHNDb21wdXRlRGVmb3JtYXRpb24oKTogYm9vbGVhbiB7XG4gICAgaWYgKHRoaXMuX19oYXNTa2VsZXRhbEluc3RhbmNlKSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgaWYgKCF0aGlzLl9faGFzQmxlbmRTaGFwZUluc3RhbmNlKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGlmICh0aGlzLl9fcHJpbWl0aXZlc1tpXS50YXJnZXRzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBjb21wdXRlIHNoYWRlciBvZiB0aGUgV2ViR1BVIEdQVSBjdWxsaW5nIGNhbiBkZWZvcm0gdGhlIHZlcnRpY2VzIG9mIHRoaXMgbWVzaCBsaWtlIHRoZSB2ZXJ0ZXggc2hhZGVyc1xuICAgKiBkbyAocHJvY2Vzc0dlb21ldHJ5KTogZXZlcnkgcHJpbWl0aXZlIGhhcyBhIFBPU0lUSU9OIGF0dHJpYnV0ZSwgcGx1cyBKT0lOVFNfMCBhbmQgV0VJR0hUU18wIHdoZW4gYW4gaW5zdGFuY2UgaXNcbiAgICogc2tpbm5lZCwgYW5kIGV2ZXJ5IG1vcnBoIHRhcmdldCBoYXMgYSBQT1NJVElPTiBhdHRyaWJ1dGUuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9pc0NvbXB1dGVEZWZvcm1hYmxlKCk6IGJvb2xlYW4ge1xuICAgIGlmIChcbiAgICAgIHRoaXMuX19jb21wdXRlRGVmb3JtYWJsZVByaW1pdGl2ZUNvdW50ID09PSB0aGlzLl9fcHJpbWl0aXZlcy5sZW5ndGggJiZcbiAgICAgIHRoaXMuX19jb21wdXRlRGVmb3JtYWJsZVBvc2l0aW9uVXBkYXRlQ291bnQgPT09IHRoaXMuX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50ICYmXG4gICAgICB0aGlzLl9fY29tcHV0ZURlZm9ybWFibGVIYXNTa2VsZXRhbCA9PT0gdGhpcy5fX2hhc1NrZWxldGFsSW5zdGFuY2VcbiAgICApIHtcbiAgICAgIHJldHVybiB0aGlzLl9faXNDb21wdXRlRGVmb3JtYWJsZTtcbiAgICB9XG4gICAgdGhpcy5fX2NvbXB1dGVEZWZvcm1hYmxlUHJpbWl0aXZlQ291bnQgPSB0aGlzLl9fcHJpbWl0aXZlcy5sZW5ndGg7XG4gICAgdGhpcy5fX2NvbXB1dGVEZWZvcm1hYmxlUG9zaXRpb25VcGRhdGVDb3VudCA9IHRoaXMuX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50O1xuICAgIHRoaXMuX19jb21wdXRlRGVmb3JtYWJsZUhhc1NrZWxldGFsID0gdGhpcy5fX2hhc1NrZWxldGFsSW5zdGFuY2U7XG4gICAgdGhpcy5fX2lzQ29tcHV0ZURlZm9ybWFibGUgPSB0aGlzLl9fY2hlY2tDb21wdXRlRGVmb3JtYWJsZSgpO1xuICAgIHJldHVybiB0aGlzLl9faXNDb21wdXRlRGVmb3JtYWJsZTtcbiAgfVxuXG4gIHByaXZhdGUgX19jaGVja0NvbXB1dGVEZWZvcm1hYmxlKCk6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLl9fcHJpbWl0aXZlcy5sZW5ndGggPT09IDApIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgaGFzQXR0cmlidXRlID0gKHNlbWFudGljczogc3RyaW5nW10sIG5hbWU6IHN0cmluZykgPT4gc2VtYW50aWNzLnNvbWUocyA9PiBzLnNwbGl0KCcuJylbMF0gPT09IG5hbWUpO1xuICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIHRoaXMuX19wcmltaXRpdmVzKSB7XG4gICAgICBjb25zdCBzZW1hbnRpY3MgPSBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzO1xuICAgICAgaWYgKCFoYXNBdHRyaWJ1dGUoc2VtYW50aWNzLCAnUE9TSVRJT04nKSkge1xuICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICB9XG4gICAgICBpZiAoXG4gICAgICAgIHRoaXMuX19oYXNTa2VsZXRhbEluc3RhbmNlICYmXG4gICAgICAgICghaGFzQXR0cmlidXRlKHNlbWFudGljcywgJ0pPSU5UU18wJykgfHwgIWhhc0F0dHJpYnV0ZShzZW1hbnRpY3MsICdXRUlHSFRTXzAnKSlcbiAgICAgICkge1xuICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICB9XG4gICAgICBmb3IgKGNvbnN0IHRhcmdldCBvZiBwcmltaXRpdmUudGFyZ2V0cykge1xuICAgICAgICBsZXQgaGFzUG9zaXRpb24gPSBmYWxzZTtcbiAgICAgICAgZm9yIChjb25zdCBzZW1hbnRpYyBvZiB0YXJnZXQua2V5cygpKSB7XG4gICAgICAgICAgaWYgKHNlbWFudGljLnNwbGl0KCcuJylbMF0gPT09ICdQT1NJVElPTicpIHtcbiAgICAgICAgICAgIGhhc1Bvc2l0aW9uID0gdHJ1ZTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgaWYgKCFoYXNQb3NpdGlvbikge1xuICAgICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxsZWQgd2hlbiBwcmltaXRpdmUgcG9zaXRpb24gZGF0YSBpcyB1cGRhdGVkLlxuICAgKiBVcGRhdGVzIHRoZSBwb3NpdGlvbiB1cGRhdGUgY291bnRlciBhbmQgbW92ZXMgcmVsYXRlZCBlbnRpdGllcyB0byBMb2FkIHN0YWdlLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9vblByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlZCgpIHtcbiAgICB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCsrO1xuICAgIE1lc2guX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZVZlcnNpb24rKztcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiB0aGlzLl9fYmVsb25nVG9FbnRpdGllcykge1xuICAgICAgLy8gVGhlIHZlcnRleCBkYXRhIGhhcyB0byBiZSByZWNyZWF0ZWQgaW4gdGhlIExvYWQgc3RhZ2UuIG1hcmtOZWVkc0xvYWQgYWxzbyBrZWVwcyB0aGVcbiAgICAgIC8vIHN0YWdlIHJ1bm5pbmcgd2hpbGUgdGhlIHNjZW5lIGlzIG90aGVyd2lzZSBzdGF0aWMuXG4gICAgICBlbnRpdHkuZ2V0TWVzaFJlbmRlcmVyKCkubWFya05lZWRzTG9hZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwcmltaXRpdmUgcG9zaXRpb24gdXBkYXRlIGNvdW50LlxuICAgKiBAcmV0dXJucyBUaGUgbnVtYmVyIG9mIHRpbWVzIHByaW1pdGl2ZSBwb3NpdGlvbnMgaGF2ZSBiZWVuIHVwZGF0ZWRcbiAgICovXG4gIGdldCBwcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIEFBQkIgaW4gbG9jYWwgc3BhY2UuXG4gICAqL1xuICBnZXQgQUFCQigpOiBBQUJCIHtcbiAgICBpZiAodGhpcy5fX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQgIT09IHRoaXMuX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbkZvckFBQkIpIHtcbiAgICAgIHRoaXMuX19sb2NhbEFBQkIuaW5pdGlhbGl6ZSgpO1xuICAgICAgdGhpcy5fX2xhdGVzdFByaW1pdGl2ZVBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uRm9yQUFCQiA9IHRoaXMuX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50O1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9fbG9jYWxBQUJCLmlzVmFuaWxsYSgpKSB7XG4gICAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLl9fcHJpbWl0aXZlcykge1xuICAgICAgICB0aGlzLl9fbG9jYWxBQUJCLm1lcmdlQUFCQihwcmltaXRpdmUuQUFCQik7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHRoaXMuX19sb2NhbEFBQkI7XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vIEZyaWVuZCBNZW1iZXJzXG4gIC8vL1xuICAvLy9cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBQcml2YXRlIE1lbWJlcnNcbiAgLy8vXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIG1vcnBoIHRhcmdldCBwcmltaXRpdmVzIGJ5IGJsZW5kaW5nIHZlcnRleCBhdHRyaWJ1dGVzLlxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NhbGNNb3JwaFByaW1pdGl2ZXMoKSB7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLl9fcHJpbWl0aXZlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgbW9ycGhQcmltaXRpdmUgPSB0aGlzLl9fbW9ycGhQcmltaXRpdmVzW2ldO1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gdGhpcy5fX3ByaW1pdGl2ZXNbaV07XG4gICAgICBjb25zdCB0YXJnZXQwQXR0cmlidXRlcyA9IHByaW1pdGl2ZS50YXJnZXRzWzBdO1xuICAgICAgdGFyZ2V0MEF0dHJpYnV0ZXMuZm9yRWFjaCgoX2FjY2Vzc29yLCBzZW1hbnRpYykgPT4ge1xuICAgICAgICBjb25zdCBtb3JwaEFjY2Vzc29yID0gbW9ycGhQcmltaXRpdmUuZ2V0QXR0cmlidXRlKHNlbWFudGljKSE7XG4gICAgICAgIGNvbnN0IGVsZW1lbnRDb3VudCA9IG1vcnBoQWNjZXNzb3IuZWxlbWVudENvdW50O1xuICAgICAgICBmb3IgKGxldCBqID0gMDsgaiA8IGVsZW1lbnRDb3VudDsgaisrKSB7XG4gICAgICAgICAgbW9ycGhBY2Nlc3Nvci5zZXRFbGVtZW50RnJvbVNhbWVDb21wb3NpdGlvbkFjY2Vzc29yKGosIHByaW1pdGl2ZS5nZXRBdHRyaWJ1dGUoc2VtYW50aWMpISk7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuXG4gICAgICAvLyBwcmltaXRpdmUudGFyZ2V0cy5mb3JFYWNoKCh0YXJnZXRBdHRyaWJ1dGVzLCBrKT0+e1xuICAgICAgLy8gICB0YXJnZXRBdHRyaWJ1dGVzLmZvckVhY2goKGFjY2Vzc29yLCBzZW1hbnRpYykgPT4ge1xuICAgICAgLy8gICAgIGNvbnN0IG1vcnBoQWNjZXNzb3IgPSBtb3JwaFByaW1pdGl2ZS5nZXRBdHRyaWJ1dGUoc2VtYW50aWMpITtcbiAgICAgIC8vICAgICBjb25zdCBlbGVtZW50Q291bnQgPSBtb3JwaEFjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICAgIC8vICAgICBmb3IgKGxldCBqID0gMDsgaiA8IGVsZW1lbnRDb3VudDsgaisrKSB7XG4gICAgICAvLyAgICAgICBtb3JwaEFjY2Vzc29yLmFkZEVsZW1lbnRGcm9tU2FtZUNvbXBvc2l0aW9uQWNjZXNzb3IoaiwgYWNjZXNzb3IsIHRoaXMud2VpZ2h0c1trXSk7XG4gICAgICAvLyAgICAgfVxuICAgICAgLy8gICB9KTtcbiAgICAgIC8vIH0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jYWxjVGFuZ2VudHMoKSB7XG4gICAgaWYgKCF0aGlzLl9fdXNlUHJlQ2FsY3VsYXRlZFRhbmdlbnQoKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLl9fcHJpbWl0aXZlcykge1xuICAgICAgY29uc3QgdGFuZ2VudElkeCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MuaW5kZXhPZihWZXJ0ZXhBdHRyaWJ1dGUuVGFuZ2VudC5YWVopO1xuICAgICAgaWYgKHRhbmdlbnRJZHggIT09IC0xICYmIHRoaXMudGFuZ2VudENhbGN1bGF0aW9uTW9kZSA9PT0gMikge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHRleGNvb3JkSWR4ID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcy5pbmRleE9mKFZlcnRleEF0dHJpYnV0ZS5UZXhjb29yZDAuWFkpO1xuICAgICAgY29uc3Qgbm9ybWFsSWR4ID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcy5pbmRleE9mKFZlcnRleEF0dHJpYnV0ZS5Ob3JtYWwuWFlaKTtcbiAgICAgIGlmICh0ZXhjb29yZElkeCAhPT0gLTEgJiYgbm9ybWFsSWR4ICE9PSAtMSkge1xuICAgICAgICBjb25zdCBwb3NpdGlvbklkeCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MuaW5kZXhPZihWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaKTtcblxuICAgICAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1twb3NpdGlvbklkeF07XG4gICAgICAgIGNvbnN0IHRleGNvb3JkQWNjZXNzb3IgPSBwcmltaXRpdmUuYXR0cmlidXRlQWNjZXNzb3JzW3RleGNvb3JkSWR4XTtcbiAgICAgICAgY29uc3Qgbm9ybWFsQWNjZXNzb3IgPSBwcmltaXRpdmUuYXR0cmlidXRlQWNjZXNzb3JzW25vcm1hbElkeF07XG4gICAgICAgIGNvbnN0IGluZGljZXNBY2Nlc3NvciA9IHByaW1pdGl2ZS5pbmRpY2VzQWNjZXNzb3I7XG5cbiAgICAgICAgbGV0IGluY3JlbWVudE51bSA9IDM7IC8vIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVzXG4gICAgICAgIGlmIChcbiAgICAgICAgICBwcmltaXRpdmUucHJpbWl0aXZlTW9kZSA9PT0gUHJpbWl0aXZlTW9kZS5UcmlhbmdsZVN0cmlwIHx8XG4gICAgICAgICAgcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUgPT09IFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVGYW5cbiAgICAgICAgKSB7XG4gICAgICAgICAgaW5jcmVtZW50TnVtID0gMTtcbiAgICAgICAgfVxuXG4gICAgICAgIGNvbnN0IHZlcnRleE51bSA9IHByaW1pdGl2ZS5nZXRWZXJ0ZXhDb3VudEFzSW5kaWNlc0Jhc2VkKCk7XG4gICAgICAgIGNvbnN0IHRhbmdlbnRBdHRyaWJ1dGVCeXRlU2l6ZSA9IChwb3NpdGlvbkFjY2Vzc29yLmJ5dGVMZW5ndGggKiA0KSAvIDM7XG4gICAgICAgIGNvbnN0IGJ1ZmZlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlci5jcmVhdGVCdWZmZXJPbkRlbWFuZChcbiAgICAgICAgICBCdWZmZXJVc2UuQ1BVR2VuZXJpYyxcbiAgICAgICAgICB0YW5nZW50QXR0cmlidXRlQnl0ZVNpemUsXG4gICAgICAgICAgNFxuICAgICAgICApO1xuICAgICAgICBjb25zdCB0YW5nZW50QnVmZmVyVmlldyA9IGJ1ZmZlclxuICAgICAgICAgIC50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgICAgICBieXRlTGVuZ3RoVG9OZWVkOiB0YW5nZW50QXR0cmlidXRlQnl0ZVNpemUsXG4gICAgICAgICAgICBieXRlU3RyaWRlOiAwLFxuICAgICAgICAgIH0pXG4gICAgICAgICAgLnVud3JhcEZvcmNlKCk7XG4gICAgICAgIGNvbnN0IHRhbmdlbnRBY2Nlc3NvciA9IHRhbmdlbnRCdWZmZXJWaWV3XG4gICAgICAgICAgLnRha2VBY2Nlc3Nvcih7XG4gICAgICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWM0LFxuICAgICAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgICAgIGNvdW50OiBwb3NpdGlvbkFjY2Vzc29yLmVsZW1lbnRDb3VudCxcbiAgICAgICAgICB9KVxuICAgICAgICAgIC51bndyYXBGb3JjZSgpO1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHZlcnRleE51bSAtIDI7IGkgKz0gaW5jcmVtZW50TnVtKSB7XG4gICAgICAgICAgY29uc3QgcG9zMCA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhpLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcbiAgICAgICAgICBjb25zdCBwb3MxID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKGkgKyAxLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcbiAgICAgICAgICBjb25zdCBwb3MyID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKGkgKyAyLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcbiAgICAgICAgICBjb25zdCB1djAgPSB0ZXhjb29yZEFjY2Vzc29yLmdldFZlYzIoaSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgICAgY29uc3QgdXYxID0gdGV4Y29vcmRBY2Nlc3Nvci5nZXRWZWMyKGkgKyAxLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcbiAgICAgICAgICBjb25zdCB1djIgPSB0ZXhjb29yZEFjY2Vzc29yLmdldFZlYzIoaSArIDIsIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgICAgICAgIGNvbnN0IG5vcm0wID0gbm9ybWFsQWNjZXNzb3IuZ2V0VmVjMyhpLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcblxuICAgICAgICAgIHRoaXMuX19jYWxjVGFuZ2VudEZvcjNWZXJ0aWNlcyhpLCBwb3MwLCBwb3MxLCBwb3MyLCB1djAsIHV2MSwgdXYyLCBub3JtMCwgdGFuZ2VudEFjY2Vzc29yLCBpbmRpY2VzQWNjZXNzb3IpO1xuICAgICAgICB9XG4gICAgICAgIHByaW1pdGl2ZS5zZXRWZXJ0ZXhBdHRyaWJ1dGUodGFuZ2VudEFjY2Vzc29yLCBWZXJ0ZXhBdHRyaWJ1dGUuVGFuZ2VudC5YWVopO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIHRhbmdlbnQgdmVjdG9ycyBmb3IgYSB0cmlhbmdsZSBjb25zaXN0aW5nIG9mIDMgdmVydGljZXMuXG4gICAqIEBwYXJhbSBpIC0gVGhlIHN0YXJ0aW5nIHZlcnRleCBpbmRleFxuICAgKiBAcGFyYW0gcG9zMCAtIFBvc2l0aW9uIG9mIHRoZSBmaXJzdCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHBvczEgLSBQb3NpdGlvbiBvZiB0aGUgc2Vjb25kIHZlcnRleFxuICAgKiBAcGFyYW0gcG9zMiAtIFBvc2l0aW9uIG9mIHRoZSB0aGlyZCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHV2MCAtIFVWIGNvb3JkaW5hdGVzIG9mIHRoZSBmaXJzdCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHV2MSAtIFVWIGNvb3JkaW5hdGVzIG9mIHRoZSBzZWNvbmQgdmVydGV4XG4gICAqIEBwYXJhbSB1djIgLSBVViBjb29yZGluYXRlcyBvZiB0aGUgdGhpcmQgdmVydGV4XG4gICAqIEBwYXJhbSBub3JtMCAtIE5vcm1hbCB2ZWN0b3Igb2YgdGhlIGZpcnN0IHZlcnRleFxuICAgKiBAcGFyYW0gdGFuZ2VudEFjY2Vzc29yIC0gQWNjZXNzb3IgZm9yIHdyaXRpbmcgdGFuZ2VudCBkYXRhXG4gICAqIEBwYXJhbSBpbmRpY2VzQWNjZXNzb3IgLSBPcHRpb25hbCBpbmRpY2VzIGFjY2Vzc29yXG4gICAqIEBwcml2YXRlXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX2NhbGNUYW5nZW50Rm9yM1ZlcnRpY2VzKFxuICAgIGk6IEluZGV4LFxuICAgIHBvczA6IFZlY3RvcjMsXG4gICAgcG9zMTogVmVjdG9yMyxcbiAgICBwb3MyOiBWZWN0b3IzLFxuICAgIHV2MDogVmVjdG9yMixcbiAgICB1djE6IFZlY3RvcjIsXG4gICAgdXYyOiBWZWN0b3IyLFxuICAgIG5vcm0wOiBWZWN0b3IzLFxuICAgIHRhbmdlbnRBY2Nlc3NvcjogQWNjZXNzb3IsXG4gICAgaW5kaWNlc0FjY2Vzc29yPzogQWNjZXNzb3JcbiAgKSB7XG4gICAgY29uc3QgdGFuMFZlYzMgPSB0aGlzLl9fY2FsY1RhbmdlbnRQZXJWZXJ0ZXgocG9zMCwgcG9zMSwgcG9zMiwgdXYwLCB1djEsIHV2Miwgbm9ybTAsIE1lc2guX190bXBSZXR1cm5WZWMzXzApO1xuICAgIGNvbnN0IHRhbjFWZWMzID0gdGhpcy5fX2NhbGNUYW5nZW50UGVyVmVydGV4KHBvczEsIHBvczIsIHBvczAsIHV2MSwgdXYyLCB1djAsIG5vcm0wLCBNZXNoLl9fdG1wUmV0dXJuVmVjM18xKTtcbiAgICBjb25zdCB0YW4yVmVjMyA9IHRoaXMuX19jYWxjVGFuZ2VudFBlclZlcnRleChwb3MyLCBwb3MwLCBwb3MxLCB1djIsIHV2MCwgdXYxLCBub3JtMCwgTWVzaC5fX3RtcFJldHVyblZlYzNfMik7XG5cbiAgICB0YW5nZW50QWNjZXNzb3Iuc2V0VmVjNChpLCB0YW4wVmVjMy54LCB0YW4wVmVjMy55LCB0YW4wVmVjMy56LCAxLCB7XG4gICAgICBpbmRpY2VzQWNjZXNzb3IsXG4gICAgfSk7XG4gICAgdGFuZ2VudEFjY2Vzc29yLnNldFZlYzQoaSArIDEsIHRhbjFWZWMzLngsIHRhbjFWZWMzLnksIHRhbjFWZWMzLnosIDEsIHtcbiAgICAgIGluZGljZXNBY2Nlc3NvcixcbiAgICB9KTtcbiAgICB0YW5nZW50QWNjZXNzb3Iuc2V0VmVjNChpICsgMiwgdGFuMlZlYzMueCwgdGFuMlZlYzMueSwgdGFuMlZlYzMueiwgMSwge1xuICAgICAgaW5kaWNlc0FjY2Vzc29yLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgdGhlIHRhbmdlbnQgdmVjdG9yIGZvciBhIHNpbmdsZSB2ZXJ0ZXguXG4gICAqIEBwYXJhbSBwb3MwVmVjMyAtIFBvc2l0aW9uIG9mIHRoZSB0YXJnZXQgdmVydGV4XG4gICAqIEBwYXJhbSBwb3MxVmVjMyAtIFBvc2l0aW9uIG9mIHRoZSBzZWNvbmQgdmVydGV4XG4gICAqIEBwYXJhbSBwb3MyVmVjMyAtIFBvc2l0aW9uIG9mIHRoZSB0aGlyZCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHV2MFZlYzIgLSBVViBjb29yZGluYXRlcyBvZiB0aGUgdGFyZ2V0IHZlcnRleFxuICAgKiBAcGFyYW0gdXYxVmVjMiAtIFVWIGNvb3JkaW5hdGVzIG9mIHRoZSBzZWNvbmQgdmVydGV4XG4gICAqIEBwYXJhbSB1djJWZWMyIC0gVVYgY29vcmRpbmF0ZXMgb2YgdGhlIHRoaXJkIHZlcnRleFxuICAgKiBAcGFyYW0gbm9ybTBWZWMzIC0gTm9ybWFsIHZlY3RvciBvZiB0aGUgdGFyZ2V0IHZlcnRleFxuICAgKiBAcGFyYW0gcmV0dXJuVmVjMyAtIE11dGFibGUgdmVjdG9yIHRvIHN0b3JlIHRoZSByZXN1bHRcbiAgICogQHJldHVybnMgVGhlIGNhbGN1bGF0ZWQgdGFuZ2VudCB2ZWN0b3JcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jYWxjVGFuZ2VudFBlclZlcnRleChcbiAgICBwb3MwVmVjMzogVmVjdG9yMyxcbiAgICBwb3MxVmVjMzogVmVjdG9yMyxcbiAgICBwb3MyVmVjMzogVmVjdG9yMyxcbiAgICB1djBWZWMyOiBWZWN0b3IyLFxuICAgIHV2MVZlYzI6IFZlY3RvcjIsXG4gICAgdXYyVmVjMjogVmVjdG9yMixcbiAgICBub3JtMFZlYzM6IFZlY3RvcjMsXG4gICAgcmV0dXJuVmVjMzogTXV0YWJsZVZlY3RvcjNcbiAgKSB7XG4gICAgY29uc3QgY3AwID0gW1xuICAgICAgTWVzaC5fX3RtcFZlYzNfMC5zZXRDb21wb25lbnRzKHBvczBWZWMzLngsIHV2MFZlYzIueCwgdXYwVmVjMi55KSxcbiAgICAgIE1lc2guX190bXBWZWMzXzEuc2V0Q29tcG9uZW50cyhwb3MwVmVjMy55LCB1djBWZWMyLngsIHV2MFZlYzIueSksXG4gICAgICBNZXNoLl9fdG1wVmVjM18yLnNldENvbXBvbmVudHMocG9zMFZlYzMueiwgdXYwVmVjMi54LCB1djBWZWMyLnkpLFxuICAgIF07XG5cbiAgICBjb25zdCBjcDEgPSBbXG4gICAgICBNZXNoLl9fdG1wVmVjM18zLnNldENvbXBvbmVudHMocG9zMVZlYzMueCwgdXYxVmVjMi54LCB1djFWZWMyLnkpLFxuICAgICAgTWVzaC5fX3RtcFZlYzNfNC5zZXRDb21wb25lbnRzKHBvczFWZWMzLnksIHV2MVZlYzIueCwgdXYxVmVjMi55KSxcbiAgICAgIE1lc2guX190bXBWZWMzXzUuc2V0Q29tcG9uZW50cyhwb3MxVmVjMy56LCB1djFWZWMyLngsIHV2MVZlYzIueSksXG4gICAgXTtcblxuICAgIGNvbnN0IGNwMiA9IFtcbiAgICAgIE1lc2guX190bXBWZWMzXzYuc2V0Q29tcG9uZW50cyhwb3MyVmVjMy54LCB1djJWZWMyLngsIHV2MlZlYzIueSksXG4gICAgICBNZXNoLl9fdG1wVmVjM183LnNldENvbXBvbmVudHMocG9zMlZlYzMueSwgdXYyVmVjMi54LCB1djJWZWMyLnkpLFxuICAgICAgTWVzaC5fX3RtcFZlYzNfOC5zZXRDb21wb25lbnRzKHBvczJWZWMzLnosIHV2MlZlYzIueCwgdXYyVmVjMi55KSxcbiAgICBdO1xuXG4gICAgY29uc3QgdSA9IFtdO1xuICAgIGNvbnN0IHYgPSBbXTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMzsgaSsrKSB7XG4gICAgICBjb25zdCB2MSA9IE11dGFibGVWZWN0b3IzLnN1YnRyYWN0VG8oY3AxW2ldLCBjcDBbaV0sIE1lc2guX190bXBWZWMzXzkpO1xuICAgICAgY29uc3QgdjIgPSBNdXRhYmxlVmVjdG9yMy5zdWJ0cmFjdFRvKGNwMltpXSwgY3AxW2ldLCBNZXNoLl9fdG1wVmVjM18xMCk7XG4gICAgICBjb25zdCBhYmMgPSBNdXRhYmxlVmVjdG9yMy5jcm9zc1RvKHYxLCB2MiwgTWVzaC5fX3RtcFZlYzNfMTEpO1xuXG4gICAgICBjb25zdCB2YWxpZGF0ZSA9IE1hdGguYWJzKGFiYy54KSA8IE51bWJlci5FUFNJTE9OO1xuICAgICAgaWYgKHZhbGlkYXRlKSB7XG4gICAgICAgIExvZ2dlci5kZWZhdWx0LmFzc2VydCh2YWxpZGF0ZSwgJ1BvbHlnb25zIG9yIHBvbHlnb25zIG9uIFVWIGFyZSBkZWdlbmVyYXRlIScpO1xuICAgICAgICByZXR1cm4gVmVjdG9yMy5mcm9tQ29weUFycmF5KFswLCAwLCAwXSk7XG4gICAgICB9XG5cbiAgICAgIHVbaV0gPSAtYWJjLnkgLyBhYmMueDtcbiAgICAgIHZbaV0gPSAtYWJjLnogLyBhYmMueDtcbiAgICB9XG5cbiAgICBpZiAodVswXSAqIHVbMF0gKyB1WzFdICogdVsxXSArIHVbMl0gKiB1WzJdIDwgTnVtYmVyLkVQU0lMT04pIHtcbiAgICAgIE11dGFibGVWZWN0b3IzLmNyb3NzVG8obm9ybTBWZWMzLCBwb3MxVmVjMywgcmV0dXJuVmVjMyk7XG4gICAgICByZXR1cm4gcmV0dXJuVmVjMy5ub3JtYWxpemUoKSBhcyBWZWN0b3IzO1xuICAgIH1cblxuICAgIHJldHVybiByZXR1cm5WZWMzLnNldENvbXBvbmVudHModVswXSwgdVsxXSwgdVsyXSkubm9ybWFsaXplKCkgYXMgVmVjdG9yMztcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRlcm1pbmVzIHdoZXRoZXIgdG8gdXNlIHByZS1jYWxjdWxhdGVkIHRhbmdlbnQgdmVjdG9ycyBiYXNlZCBvbiB0aGUgdGFuZ2VudCBjYWxjdWxhdGlvbiBtb2RlLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRhbmdlbnQgdmVjdG9ycyBzaG91bGQgYmUgcHJlLWNhbGN1bGF0ZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3VzZVByZUNhbGN1bGF0ZWRUYW5nZW50KCkge1xuICAgIGlmICh0aGlzLnRhbmdlbnRDYWxjdWxhdGlvbk1vZGUgPT09IDAgfHwgdGhpcy50YW5nZW50Q2FsY3VsYXRpb25Nb2RlID09PSAxIHx8IHRoaXMudGFuZ2VudENhbGN1bGF0aW9uTW9kZSA9PT0gMykge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIGJhcnljZW50cmljIGNvb3JkaW5hdGVzIGZvciBhbGwgcHJpbWl0aXZlcyBpbiB0aGlzIG1lc2guXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2NhbGNCYXJ5Q2VudHJpY0Nvb3JkKCkge1xuICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIHRoaXMuX19wcmltaXRpdmVzKSB7XG4gICAgICBjb25zdCBiYXJ5Q2VudHJpY0Nvb3JkQWNjZXNzb3IgPSBwcmltaXRpdmUuZ2V0QXR0cmlidXRlKFZlcnRleEF0dHJpYnV0ZS5CYXJ5Q2VudHJpY0Nvb3JkLlhZWik7XG4gICAgICBpZiAoYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgcG9zaXRpb25JZHggPSBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzLmluZGV4T2YoVmVydGV4QXR0cmlidXRlLlBvc2l0aW9uLlhZWik7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uQWNjZXNzb3IgPSBwcmltaXRpdmUuYXR0cmlidXRlQWNjZXNzb3JzW3Bvc2l0aW9uSWR4XTtcbiAgICAgICAgY29uc3QgdmVydGV4TnVtID0gcG9zaXRpb25BY2Nlc3Nvci5lbGVtZW50Q291bnQ7XG4gICAgICAgIGNvbnN0IG51bSA9IHZlcnRleE51bTtcbiAgICAgICAgZm9yIChsZXQgdmVyX2kgPSAwOyB2ZXJfaSA8IG51bTsgdmVyX2krKykge1xuICAgICAgICAgIGNvbnN0IHZlYzQgPSBiYXJ5Q2VudHJpY0Nvb3JkQWNjZXNzb3IuZ2V0VmVjNCh2ZXJfaSwge30pO1xuICAgICAgICAgIGJhcnlDZW50cmljQ29vcmRBY2Nlc3Nvci5zZXRWZWM0KFxuICAgICAgICAgICAgdmVyX2ksXG4gICAgICAgICAgICB2ZXJfaSAlIDMgPT09IDAgPyAxIDogMCwgLy8gMSAwIDAgIDEgMCAwICAxIDAgMCxcbiAgICAgICAgICAgIHZlcl9pICUgMyA9PT0gMSA/IDEgOiAwLCAvLyAwIDEgMCAgMCAxIDAgIDAgMSAwLFxuICAgICAgICAgICAgdmVyX2kgJSAzID09PSAyID8gMSA6IDAsIC8vIDAgMCAxICAwIDAgMSAgMCAwIDEsXG4gICAgICAgICAgICB2ZWM0LncsXG4gICAgICAgICAgICB7fVxuICAgICAgICAgICk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uSWR4ID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcy5pbmRleE9mKFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopO1xuICAgICAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1twb3NpdGlvbklkeF07XG4gICAgICAgIGNvbnN0IHZlcnRleE51bSA9IHBvc2l0aW9uQWNjZXNzb3IuZWxlbWVudENvdW50O1xuICAgICAgICBjb25zdCBudW0gPSB2ZXJ0ZXhOdW07XG5cbiAgICAgICAgY29uc3QgYmFyeUNlbnRyaWNDb29yZEF0dHJpYnV0ZUJ5dGVTaXplID0gbnVtICogNCAvKiB2ZWM0ICovICogNDsgLyogYnl0ZXMgKi9cbiAgICAgICAgY29uc3QgYnVmZmVyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyLmNyZWF0ZUJ1ZmZlck9uRGVtYW5kKFxuICAgICAgICAgIEJ1ZmZlclVzZS5DUFVHZW5lcmljLFxuICAgICAgICAgIGJhcnlDZW50cmljQ29vcmRBdHRyaWJ1dGVCeXRlU2l6ZSxcbiAgICAgICAgICA0XG4gICAgICAgICk7XG4gICAgICAgIGNvbnN0IGJhcnlDZW50cmljQ29vcmRCdWZmZXJWaWV3ID0gYnVmZmVyXG4gICAgICAgICAgLnRha2VCdWZmZXJWaWV3KHtcbiAgICAgICAgICAgIGJ5dGVMZW5ndGhUb05lZWQ6IGJhcnlDZW50cmljQ29vcmRBdHRyaWJ1dGVCeXRlU2l6ZSxcbiAgICAgICAgICAgIGJ5dGVTdHJpZGU6IDAsXG4gICAgICAgICAgfSlcbiAgICAgICAgICAudW53cmFwRm9yY2UoKTtcbiAgICAgICAgY29uc3QgYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yID0gYmFyeUNlbnRyaWNDb29yZEJ1ZmZlclZpZXdcbiAgICAgICAgICAudGFrZUFjY2Vzc29yKHtcbiAgICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzQsXG4gICAgICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICAgICAgY291bnQ6IG51bSxcbiAgICAgICAgICB9KVxuICAgICAgICAgIC51bndyYXBGb3JjZSgpO1xuXG4gICAgICAgIGZvciAobGV0IHZlcl9pID0gMDsgdmVyX2kgPCBudW07IHZlcl9pKyspIHtcbiAgICAgICAgICBiYXJ5Q2VudHJpY0Nvb3JkQWNjZXNzb3Iuc2V0VmVjNChcbiAgICAgICAgICAgIHZlcl9pLFxuICAgICAgICAgICAgdmVyX2kgJSAzID09PSAwID8gMSA6IDAsIC8vIDEgMCAwICAxIDAgMCAgMSAwIDAsXG4gICAgICAgICAgICB2ZXJfaSAlIDMgPT09IDEgPyAxIDogMCwgLy8gMCAxIDAgIDAgMSAwICAwIDEgMCxcbiAgICAgICAgICAgIHZlcl9pICUgMyA9PT0gMiA/IDEgOiAwLCAvLyAwIDAgMSAgMCAwIDEgIDAgMCAxLFxuICAgICAgICAgICAgdmVyX2ksXG4gICAgICAgICAgICB7fVxuICAgICAgICAgICk7XG4gICAgICAgIH1cbiAgICAgICAgcHJpbWl0aXZlLnNldFZlcnRleEF0dHJpYnV0ZShiYXJ5Q2VudHJpY0Nvb3JkQWNjZXNzb3IsIFZlcnRleEF0dHJpYnV0ZS5CYXJ5Q2VudHJpY0Nvb3JkLlhZWik7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgZmFjZSBub3JtYWxzIGZvciBwcmltaXRpdmVzIHRoYXQgZG9uJ3QgaGF2ZSBub3JtYWwgYXR0cmlidXRlcy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfY2FsY0ZhY2VOb3JtYWxzSWZOb25Ob3JtYWwoKSB7XG4gICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgdGhpcy5fX3ByaW1pdGl2ZXMpIHtcbiAgICAgIGNvbnN0IG5vcm1hbElkeCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MuaW5kZXhPZihWZXJ0ZXhBdHRyaWJ1dGUuTm9ybWFsLlhZWik7XG4gICAgICBpZiAobm9ybWFsSWR4ICE9PSAtMSkge1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIHRoaXMuX19oYXNGYWNlTm9ybWFsID0gdHJ1ZTtcblxuICAgICAgY29uc3QgcG9zaXRpb25JZHggPSBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzLmluZGV4T2YoVmVydGV4QXR0cmlidXRlLlBvc2l0aW9uLlhZWik7XG4gICAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1twb3NpdGlvbklkeF07XG4gICAgICBjb25zdCBpbmRpY2VzQWNjZXNzb3IgPSBwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yO1xuXG4gICAgICBsZXQgaW5jcmVtZW50TnVtID0gMzsgLy8gUHJpbWl0aXZlTW9kZS5UcmlhbmdsZXNcbiAgICAgIGlmIChcbiAgICAgICAgcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUgPT09IFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVTdHJpcCB8fFxuICAgICAgICBwcmltaXRpdmUucHJpbWl0aXZlTW9kZSA9PT0gUHJpbWl0aXZlTW9kZS5UcmlhbmdsZUZhblxuICAgICAgKSB7XG4gICAgICAgIGluY3JlbWVudE51bSA9IDE7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHZlcnRleE51bSA9IHByaW1pdGl2ZS5nZXRWZXJ0ZXhDb3VudEFzSW5kaWNlc0Jhc2VkKCk7XG5cbiAgICAgIGNvbnN0IG5vcm1hbEF0dHJpYnV0ZUJ5dGVTaXplID0gcG9zaXRpb25BY2Nlc3Nvci5ieXRlTGVuZ3RoO1xuICAgICAgY29uc3QgYnVmZmVyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyLmNyZWF0ZUJ1ZmZlck9uRGVtYW5kKEJ1ZmZlclVzZS5DUFVHZW5lcmljLCBub3JtYWxBdHRyaWJ1dGVCeXRlU2l6ZSwgNCk7XG4gICAgICBjb25zdCBub3JtYWxCdWZmZXJWaWV3ID0gYnVmZmVyXG4gICAgICAgIC50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogbm9ybWFsQXR0cmlidXRlQnl0ZVNpemUsXG4gICAgICAgICAgYnl0ZVN0cmlkZTogMCxcbiAgICAgICAgfSlcbiAgICAgICAgLnVud3JhcEZvcmNlKCk7XG4gICAgICBjb25zdCBub3JtYWxBY2Nlc3NvciA9IG5vcm1hbEJ1ZmZlclZpZXdcbiAgICAgICAgLnRha2VBY2Nlc3Nvcih7XG4gICAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMyxcbiAgICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICAgIGNvdW50OiBwb3NpdGlvbkFjY2Vzc29yLmVsZW1lbnRDb3VudCxcbiAgICAgICAgfSlcbiAgICAgICAgLnVud3JhcEZvcmNlKCk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHZlcnRleE51bSAtIDI7IGkgKz0gaW5jcmVtZW50TnVtKSB7XG4gICAgICAgIGNvbnN0IHBvczAgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMoaSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgIGNvbnN0IHBvczEgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMoaSArIDEsIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgICAgICBjb25zdCBwb3MyID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKGkgKyAyLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcblxuICAgICAgICB0aGlzLl9fY2FsY0ZhY2VOb3JtYWxGb3IzVmVydGljZXMoaSwgcG9zMCwgcG9zMSwgcG9zMiwgbm9ybWFsQWNjZXNzb3IsIGluZGljZXNBY2Nlc3Nvcik7XG4gICAgICB9XG4gICAgICBwcmltaXRpdmUuc2V0VmVydGV4QXR0cmlidXRlKG5vcm1hbEFjY2Vzc29yLCBWZXJ0ZXhBdHRyaWJ1dGUuTm9ybWFsLlhZWik7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgZmFjZSBub3JtYWxzIGZvciBhIHRyaWFuZ2xlIGNvbnNpc3Rpbmcgb2YgMyB2ZXJ0aWNlcy5cbiAgICogQHBhcmFtIGkgLSBUaGUgc3RhcnRpbmcgdmVydGV4IGluZGV4XG4gICAqIEBwYXJhbSBwb3MwIC0gUG9zaXRpb24gb2YgdGhlIGZpcnN0IHZlcnRleFxuICAgKiBAcGFyYW0gcG9zMSAtIFBvc2l0aW9uIG9mIHRoZSBzZWNvbmQgdmVydGV4XG4gICAqIEBwYXJhbSBwb3MyIC0gUG9zaXRpb24gb2YgdGhlIHRoaXJkIHZlcnRleFxuICAgKiBAcGFyYW0gbm9ybWFsQWNjZXNzb3IgLSBBY2Nlc3NvciBmb3Igd3JpdGluZyBub3JtYWwgZGF0YVxuICAgKiBAcGFyYW0gaW5kaWNlc0FjY2Vzc29yIC0gT3B0aW9uYWwgaW5kaWNlcyBhY2Nlc3NvclxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NhbGNGYWNlTm9ybWFsRm9yM1ZlcnRpY2VzKFxuICAgIGk6IEluZGV4LFxuICAgIHBvczA6IFZlY3RvcjMsXG4gICAgcG9zMTogVmVjdG9yMyxcbiAgICBwb3MyOiBWZWN0b3IzLFxuICAgIG5vcm1hbEFjY2Vzc29yOiBBY2Nlc3NvcixcbiAgICBpbmRpY2VzQWNjZXNzb3I/OiBBY2Nlc3NvclxuICApIHtcbiAgICAvLyBDYWxjIG5vcm1hbFxuICAgIGNvbnN0IGF4ID0gcG9zMS54IC0gcG9zMC54O1xuICAgIGNvbnN0IGF5ID0gcG9zMS55IC0gcG9zMC55O1xuICAgIGNvbnN0IGF6ID0gcG9zMS56IC0gcG9zMC56O1xuICAgIGNvbnN0IGJ4ID0gcG9zMi54IC0gcG9zMC54O1xuICAgIGNvbnN0IGJ5ID0gcG9zMi55IC0gcG9zMC55O1xuICAgIGNvbnN0IGJ6ID0gcG9zMi56IC0gcG9zMC56O1xuXG4gICAgbGV0IG54ID0gYXkgKiBieiAtIGF6ICogYnk7IC8vIGNyb3NzIHByb2R1Y3RcbiAgICBsZXQgbnkgPSBheiAqIGJ4IC0gYXggKiBiejtcbiAgICBsZXQgbnogPSBheCAqIGJ5IC0gYXkgKiBieDtcblxuICAgIGxldCBkYSA9IE1hdGguaHlwb3QobngsIG55LCBueik7IC8vIG5vcm1hbGl6ZVxuICAgIGlmIChkYSA8PSAxZS02KSB7XG4gICAgICBkYSA9IDAuMDAwMTtcbiAgICB9XG4gICAgZGEgPSAxLjAgLyBkYTtcbiAgICBueCAqPSBkYTtcbiAgICBueSAqPSBkYTtcbiAgICBueiAqPSBkYTtcblxuICAgIG5vcm1hbEFjY2Vzc29yLnNldFZlYzMoaSwgbngsIG55LCBueiwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgbm9ybWFsQWNjZXNzb3Iuc2V0VmVjMyhpICsgMSwgbngsIG55LCBueiwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgbm9ybWFsQWNjZXNzb3Iuc2V0VmVjMyhpICsgMiwgbngsIG55LCBueiwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5kZXggb2YgYSBwcmltaXRpdmUgd2l0aGluIHRoaXMgbWVzaC5cbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdG8gZmluZCB0aGUgaW5kZXggb2ZcbiAgICogQHJldHVybnMgVGhlIGluZGV4IG9mIHRoZSBwcmltaXRpdmUgaW4gdGhlIG1lc2hcbiAgICovXG4gIGdldFByaW1pdGl2ZUluZGV4SW5NZXNoKHByaW1pdGl2ZTogUHJpbWl0aXZlKSB7XG4gICAgcmV0dXJuIHRoaXMucHJpbWl0aXZlcy5pbmRleE9mKHByaW1pdGl2ZSk7XG4gIH1cblxuICAvKipcbiAgICogQXBwbHkgYSBtYXRlcmlhbCB2YXJpYW50IHRvIHRoZSBtZXNoXG4gICAqIEBwYXJhbSB2YXJpYW50TmFtZSBhIHZhcmlhbnQgbmFtZVxuICAgKi9cbiAgYXBwbHlNYXRlcmlhbFZhcmlhbnQodmFyaWFudE5hbWU6IHN0cmluZykge1xuICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIHRoaXMucHJpbWl0aXZlcykge1xuICAgICAgcHJpbWl0aXZlLmFwcGx5TWF0ZXJpYWxWYXJpYW50KHZhcmlhbnROYW1lKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBtYXRlcmlhbCB2YXJpYW50IG5hbWUgYXBwbGllZCB0byB0aGlzIG1lc2guXG4gICAqIFJldHVybnMgZW1wdHkgc3RyaW5nIGlmIG5vIHZhcmlhbnQgaXMgYXBwbGllZCBvciBpZiBwcmltaXRpdmVzIGhhdmUgZGlmZmVyZW50IHZhcmlhbnRzLlxuICAgKiBAcmV0dXJucyBUaGUgY3VycmVudCB2YXJpYW50IG5hbWUgb3IgZW1wdHkgc3RyaW5nXG4gICAqL1xuICBnZXRDdXJyZW50VmFyaWFudE5hbWUoKSB7XG4gICAgZnVuY3Rpb24gYWxsRXF1YWwoYXJyOiBzdHJpbmdbXSkge1xuICAgICAgcmV0dXJuIGFyci5ldmVyeSh2YWwgPT4gdmFsID09PSBhcnJbMF0pO1xuICAgIH1cbiAgICBjb25zdCB2YXJpYW50TmFtZXMgPSB0aGlzLnByaW1pdGl2ZXMubWFwKHByaW1pdGl2ZSA9PiBwcmltaXRpdmUuZ2V0Q3VycmVudFZhcmlhbnROYW1lKCkpO1xuICAgIGlmICh2YXJpYW50TmFtZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4gJyc7XG4gICAgfVxuICAgIGlmIChhbGxFcXVhbCh2YXJpYW50TmFtZXMpKSB7XG4gICAgICByZXR1cm4gdmFyaWFudE5hbWVzWzBdO1xuICAgIH1cblxuICAgIHJldHVybiAnJztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCBhdmFpbGFibGUgbWF0ZXJpYWwgdmFyaWFudCBuYW1lcyBmb3IgdGhpcyBtZXNoLlxuICAgKiBAcmV0dXJucyBBcnJheSBvZiB2YXJpYW50IG5hbWVzIGZyb20gYWxsIHByaW1pdGl2ZXNcbiAgICovXG4gIGdldFZhcmlhbnROYW1lcygpIHtcbiAgICBjb25zdCB2YXJpYW50czogc3RyaW5nW10gPSBbXTtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLnByaW1pdGl2ZXMpIHtcbiAgICAgIEFycmF5LnByb3RvdHlwZS5wdXNoLmFwcGx5KHZhcmlhbnRzLCBwcmltaXRpdmUuZ2V0VmFyaWFudE5hbWVzKCkpO1xuICAgIH1cbiAgICByZXR1cm4gdmFyaWFudHM7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoaXMgbWVzaCBzZXR1cCBpcyBjb21wbGV0ZWQgYW5kIHJlYWR5IGZvciByZW5kZXJpbmcuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgc2V0dXAgaXMgZG9uZSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBpc1NldFVwRG9uZSgpIHtcbiAgICBpZiAodGhpcy5fX2lzVmFyaWF0aW9uRGF0YURpcnR5KSB7XG4gICAgICAvLyBUaGUgaW5zdGFuY2UgaWRlbnRpdGllcyBhcmUgc3RhbGUgKGFuIGVudGl0eSBqb2luZWQgb3IgbGVmdCB0aGUgbWVzaCksIHNvIHRoZSBMb2FkXG4gICAgICAvLyBzdGFnZSBoYXMgdG8gcmVidWlsZCB0aGVtIGJlZm9yZSB0aGUgbWVzaCBjYW4gYmUgZHJhd24uXG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGxldCB2ZXJ0ZXhIYW5kbGVzUmVhZHkgPSB0cnVlO1xuICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIHRoaXMucHJpbWl0aXZlcykge1xuICAgICAgaWYgKHByaW1pdGl2ZS52ZXJ0ZXhIYW5kbGVzID09IG51bGwpIHtcbiAgICAgICAgdmVydGV4SGFuZGxlc1JlYWR5ID0gZmFsc2U7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoIXZlcnRleEhhbmRsZXNSZWFkeSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb25Gb3JTZXRVcERvbmUgIT09IHRoaXMuX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50KSB7XG4gICAgICB0aGlzLl9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb25Gb3JTZXRVcERvbmUgPSB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudDtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGlzIG1lc2gncyBtdWx0aS1kcmF3IGdyb3VwcyAoYW5kIHRoZSBsZWdhY3kgc2V0dXApIGZvciBhIHJlYnVpbGQuXG4gICAqIENhbGxlZCB3aGVuIGEgcHJpbWl0aXZlJ3MgYXR0cmlidXRlcyBvciBpbmRpY2VzIGNoYW5nZS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfaW52YWxpZGF0ZU11bHRpRHJhd1N0cnVjdHVyZSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fZ2V0V2ViR0xSZXNvdXJjZXMoKT8ubWFya011bHRpRHJhd0RpcnR5KCk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyBWQk8gKFZlcnRleCBCdWZmZXIgT2JqZWN0KSBhbmQgVkFPIChWZXJ0ZXggQXJyYXkgT2JqZWN0KSBmb3IgYWxsIHByaW1pdGl2ZXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3VwZGF0ZVZCT0FuZFZBTygpIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlcyA9IHRoaXMuX19nZXRXZWJHTFJlc291cmNlcygpO1xuICAgIGlmICh3ZWJnbFJlc291cmNlcz8uaXNJbnN0YW5jZVNpZFRleHR1cmVNb2RlKCkpIHtcbiAgICAgIC8vIERlZmVyIHRoZSBHUFUgc2V0dXAgdG8gdGhlIE11bHRpRHJhd1JlcG9zaXRvcnksIHdoaWNoIHJlYnVpbGRzIGFsbCBncm91cHMgb25jZVxuICAgICAgLy8gYXQgdGhlIHN0YXJ0IG9mIHRoZSBuZXh0IGZyYW1lIChjb2FsZXNjaW5nIHRoZSBtYW55IG1lc2hlcyBhZGRlZCB3aGlsZSBsb2FkaW5nKS5cbiAgICAgIHdlYmdsUmVzb3VyY2VzLm1hcmtNdWx0aURyYXdEaXJ0eSgpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBwcmltaXRpdmVOdW0gPSB0aGlzLmdldFByaW1pdGl2ZU51bWJlcigpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlTnVtOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHRoaXMuZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICBpZiAoSXMuZXhpc3QocHJpbWl0aXZlLnZlcnRleEhhbmRsZXMpKSB7XG4gICAgICAgIHByaW1pdGl2ZS51cGRhdGUzREFQSVZlcnRleERhdGEoKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHByaW1pdGl2ZS5jcmVhdGUzREFQSVZlcnRleERhdGEoKTtcbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy51cGRhdGVWYXJpYXRpb25WQk8oKTtcblxuICAgIGlmICh0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kICE9PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgdGhpcy51cGRhdGVWQU8oKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlcyBhbGwgM0QgQVBJIHZlcnRleCBkYXRhIGZvciB0aGlzIG1lc2guXG4gICAqL1xuICBkZWxldGUzREFQSVZlcnRleERhdGEoKSB7XG4gICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgdGhpcy5fX3ByaW1pdGl2ZXMpIHtcbiAgICAgIHByaW1pdGl2ZS5kZWxldGUzREFQSVZlcnRleERhdGEoKTtcbiAgICB9XG4gICAgdGhpcy5fX3dlYmdsUmVzb3VyY2VzPy5mcmVlVW51c2VkSW5zdGFuY2VTaWRTbG90cygpO1xuICB9XG5cbiAgLy8gbWFrZVZlcnRpY2VzU2VwYXJhdGVkKCkge1xuICAvLyAgIGZvciAobGV0IHByaW1pdGl2ZSBvZiB0aGlzLl9fcHJpbWl0aXZlcykge1xuICAvLyAgICAgaWYgKHByaW1pdGl2ZS5oYXNJbmRpY2VzKCkpIHtcbiAgLy8gICAgICAgY29uc3QgYnVmZmVyID0gTWVtb3J5TWFuYWdlci5nZXRJbnN0YW5jZSgpLmNyZWF0ZU9yR2V0QnVmZmVyKEJ1ZmZlclVzZS5DUFVHZW5lcmljKTtcbiAgLy8gICAgICAgY29uc3QgdmVydGV4Q291bnQgPSBwcmltaXRpdmUuZ2V0VmVydGV4Q291bnRBc0luZGljZXNCYXNlZCgpO1xuXG4gIC8vICAgICAgIGNvbnN0IGluZGV4QWNjZXNzb3IgPSBwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yO1xuICAvLyAgICAgICBmb3IgKGxldCBpIGluIHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnMpIHtcbiAgLy8gICAgICAgICBjb25zdCBhdHRyaWJ1dGVBY2Nlc3NvciA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbaV07XG4gIC8vICAgICAgICAgY29uc3QgZWxlbWVudFNpemVJbkJ5dGVzID0gYXR0cmlidXRlQWNjZXNzb3IuZWxlbWVudFNpemVJbkJ5dGVzO1xuICAvLyAgICAgICAgIGNvbnN0IGJ1ZmZlclZpZXcgPSBidWZmZXIudGFrZUJ1ZmZlclZpZXcoeyBieXRlTGVuZ3RoVG9OZWVkOiBlbGVtZW50U2l6ZUluQnl0ZXMgKiB2ZXJ0ZXhDb3VudCwgYnl0ZVN0cmlkZTogMCwgaXNBb1M6IGZhbHNlIH0pO1xuICAvLyAgICAgICAgIGNvbnN0IG5ld0FjY2Vzc29yID0gYnVmZmVyVmlldy50YWtlQWNjZXNzb3IoeyBjb21wb3NpdGlvblR5cGU6IGF0dHJpYnV0ZUFjY2Vzc29yLmNvbXBvc2l0aW9uVHlwZSwgY29tcG9uZW50VHlwZTogYXR0cmlidXRlQWNjZXNzb3IuY29tcG9uZW50VHlwZSwgY291bnQ6IHZlcnRleENvdW50IH0pO1xuXG4gIC8vICAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCB2ZXJ0ZXhDb3VudDsgaisrKSB7XG4gIC8vICAgICAgICAgICBjb25zdCBpZHggPSBpbmRleEFjY2Vzc29yIS5nZXRTY2FsYXIoaiwge30pO1xuICAvLyAgICAgICAgICAgbmV3QWNjZXNzb3Iuc2V0RWxlbWVudEZyb21TYW1lQ29tcG9zaXRpb25BY2Nlc3NvcihqLCBhdHRyaWJ1dGVBY2Nlc3NvciwgaWR4KTtcbiAgLy8gICAgICAgICB9XG5cbiAgLy8gICAgICAgICBwcmltaXRpdmUuc2V0VmVydGV4QXR0cmlidXRlKG5ld0FjY2Vzc29yLCBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzW2ldKTtcbiAgLy8gICAgICAgfVxuXG4gIC8vICAgICAgIGNvbnN0IGluZGljZXNBY2Nlc3NvciA9IHByaW1pdGl2ZS5pbmRpY2VzQWNjZXNzb3IhO1xuICAvLyAgICAgICBjb25zdCBlbGVtZW50U2l6ZUluQnl0ZXMgPSBpbmRpY2VzQWNjZXNzb3IuZWxlbWVudFNpemVJbkJ5dGVzO1xuICAvLyAgICAgICBjb25zdCBidWZmZXJWaWV3ID0gYnVmZmVyLnRha2VCdWZmZXJWaWV3KHsgYnl0ZUxlbmd0aFRvTmVlZDogZWxlbWVudFNpemVJbkJ5dGVzICogdmVydGV4Q291bnQsIGJ5dGVTdHJpZGU6IDAsIGlzQW9TOiBmYWxzZSB9KTtcbiAgLy8gICAgICAgY29uc3QgbmV3QWNjZXNzb3IgPSBidWZmZXJWaWV3LnRha2VBY2Nlc3Nvcih7IGNvbXBvc2l0aW9uVHlwZTogaW5kaWNlc0FjY2Vzc29yLmNvbXBvc2l0aW9uVHlwZSwgY29tcG9uZW50VHlwZTogaW5kaWNlc0FjY2Vzc29yLmNvbXBvbmVudFR5cGUsIGNvdW50OiB2ZXJ0ZXhDb3VudCB9KTtcblxuICAvLyAgICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHZlcnRleENvdW50OyBqKyspIHtcbiAgLy8gICAgICAgICAvL2NvbnN0IGlkeCA9IGluZGV4QWNjZXNzb3IhLmdldFNjYWxhcihqLCB7fSk7XG4gIC8vICAgICAgICAgbmV3QWNjZXNzb3Iuc2V0U2NhbGFyKGosIGosIHt9KTtcbiAgLy8gICAgICAgfVxuXG4gIC8vICAgICAgIHByaW1pdGl2ZS5zZXRJbmRpY2VzKG5ld0FjY2Vzc29yKTtcbiAgLy8gICAgIH1cbiAgLy8gICB9XG4gIC8vIH1cblxuICAvLyBfX2luaXRNb3JwaFByaW1pdGl2ZXMoKSB7XG4gIC8vICAgaWYgKHRoaXMud2VpZ2h0cy5sZW5ndGggPT09IDApIHtcbiAgLy8gICAgIHJldHVybjtcbiAgLy8gICB9XG5cbiAgLy8gICBjb25zdCBidWZmZXIgPSBNZW1vcnlNYW5hZ2VyLmdldEluc3RhbmNlKCkuY3JlYXRlT3JHZXRCdWZmZXIoQnVmZmVyVXNlLkNQVUdlbmVyaWMpO1xuICAvLyAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoOyBpKyspIHtcbiAgLy8gICAgIGNvbnN0IHByaW1pdGl2ZSA9IHRoaXMuX19wcmltaXRpdmVzW2ldO1xuICAvLyAgICAgaWYgKHRoaXMuX19tb3JwaFByaW1pdGl2ZXNbaV0gPT0gbnVsbCkge1xuICAvLyAgICAgICBjb25zdCB0YXJnZXQgPSBwcmltaXRpdmUudGFyZ2V0c1swXTtcbiAgLy8gICAgICAgY29uc3QgbWFwID0gbmV3IE1hcCgpO1xuICAvLyAgICAgICB0YXJnZXQuZm9yRWFjaCgoYWNjZXNzb3IsIHNlbWFudGljKSA9PiB7XG4gIC8vICAgICAgICAgY29uc3QgYnVmZmVyVmlldyA9IGJ1ZmZlci50YWtlQnVmZmVyVmlldyh7IGJ5dGVMZW5ndGhUb05lZWQ6IGFjY2Vzc29yLmJ5dGVMZW5ndGgsIGJ5dGVTdHJpZGU6IDAsIGlzQW9TOiBmYWxzZSB9KTtcbiAgLy8gICAgICAgICBjb25zdCBtb3JwaEFjY2Vzc29yID0gYnVmZmVyVmlldy50YWtlQWNjZXNzb3IoeyBjb21wb3NpdGlvblR5cGU6IGFjY2Vzc29yLmNvbXBvc2l0aW9uVHlwZSwgY29tcG9uZW50VHlwZTogYWNjZXNzb3IuY29tcG9uZW50VHlwZSwgY291bnQ6IGFjY2Vzc29yLmVsZW1lbnRDb3VudCB9KTtcbiAgLy8gICAgICAgICBtYXAuc2V0KHNlbWFudGljLCBtb3JwaEFjY2Vzc29yKTtcbiAgLy8gICAgICAgfSk7XG4gIC8vICAgICAgIGNvbnN0IG1vcnBoUHJpbWl0aXZlID0gbmV3IFByaW1pdGl2ZSgpO1xuICAvLyAgICAgICBtb3JwaFByaW1pdGl2ZS5zZXREYXRhKG1hcCwgcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUsIHByaW1pdGl2ZS5tYXRlcmlhbCwgcHJpbWl0aXZlLmluZGljZXNBY2Nlc3Nvcik7XG4gIC8vICAgICAgIG1vcnBoUHJpbWl0aXZlLnNldFRhcmdldHMocHJpbWl0aXZlLnRhcmdldHMpO1xuICAvLyAgICAgICB0aGlzLl9fbW9ycGhQcmltaXRpdmVzW2ldID0gbW9ycGhQcmltaXRpdmU7XG4gIC8vICAgICB9XG4gIC8vICAgfVxuICAvLyB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBSUEsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx1QkFBdUI7QUFFaEMsU0FBUyxZQUFZO0FBRXJCLFNBQVMsc0JBQXNCO0FBRS9CLFNBQVMsZUFBZTtBQUV4QixTQUFTLFVBQVU7QUFDbkIsU0FBUyxjQUFjO0FBQ3ZCLFNBQVMsK0JBQStCO0FBRXhDLFNBQVMscUJBQXFCO0FBRTlCO0FBQUEsRUFFRTtBQUFBLEVBQ0E7QUFBQSxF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QyxLQUFvQyxlQUFlLEtBQUs7QUFuRTVELE1Bb0VJQyxLQUFvQyxlQUFlLEtBQUs7QUFBQTtBQXBFNUQsTUF3RUliLEtBQW1DO0FBeEU3QyxJQUFNLE9BQU47IiwKICAibmFtZXMiOiBbIl9fcHJpbWl0aXZlcyIsICJfX29wYXF1ZVByaW1pdGl2ZXMiLCAiX190cmFuc2x1Y2VudFByaW1pdGl2ZXMiLCAiX19ibGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzIiwgIl9fYmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcyIsICJfX21vcnBoUHJpbWl0aXZlcyIsICJfX2xvY2FsQUFCQiIsICJfX3ZhcmlhdGlvblZCT1VpZCIsICJfX2hhc0luc3RhbmNlcyIsICJfX2hhc1NrZWxldGFsSW5zdGFuY2UiLCAiX19oYXNCbGVuZFNoYXBlSW5zdGFuY2UiLCAiX19pc0NvbXB1dGVEZWZvcm1hYmxlIiwgIl9fY29tcHV0ZURlZm9ybWFibGVQcmltaXRpdmVDb3VudCIsICJfX2NvbXB1dGVEZWZvcm1hYmxlUG9zaXRpb25VcGRhdGVDb3VudCIsICJfX2NvbXB1dGVEZWZvcm1hYmxlSGFzU2tlbGV0YWwiLCAiX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbkZvckFBQkIiLCAiX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbkZvclNldFVwRG9uZSIsICJfX2JlbG9uZ1RvRW50aXRpZXMiLCAiX19pc1ZhcmlhdGlvbkRhdGFEaXJ0eSIsICJfX2hhc0ZhY2VOb3JtYWwiLCAiX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50IiwgIl9fZW5naW5lIiwgIl9fbWVzaFVJRCIsICJfX21lc2hfdWlkX2NvdW50IiwgIl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uIiwgIl9fZ2V0V2ViR0xSZXNvdXJjZXMiLCAiX192YXJpYXRpb25FbnRpdHlJbmZvIiwgIl9fc2V0UHJpbWl0aXZlcyIsICJfX3dlYmdsUmVzb3VyY2VzIiwgIl9fdmFyaWF0aW9uRW50aXR5VUlEcyIsICJfX2NoZWNrQ29tcHV0ZURlZm9ybWFibGUiLCAiX19jYWxjTW9ycGhQcmltaXRpdmVzIiwgIl9fdXNlUHJlQ2FsY3VsYXRlZFRhbmdlbnQiLCAiX19jYWxjVGFuZ2VudEZvcjNWZXJ0aWNlcyIsICJfX2NhbGNUYW5nZW50UGVyVmVydGV4IiwgIl9fdG1wUmV0dXJuVmVjM18wIiwgIl9fdG1wUmV0dXJuVmVjM18xIiwgIl9fdG1wUmV0dXJuVmVjM18yIiwgIl9fdG1wVmVjM18wIiwgIl9fdG1wVmVjM18xIiwgIl9fdG1wVmVjM18yIiwgIl9fdG1wVmVjM18zIiwgIl9fdG1wVmVjM180IiwgIl9fdG1wVmVjM181IiwgIl9fdG1wVmVjM182IiwgIl9fdG1wVmVjM183IiwgIl9fdG1wVmVjM184IiwgIl9fdG1wVmVjM185IiwgIl9fdG1wVmVjM18xMCIsICJfX3RtcFZlYzNfMTEiLCAiYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yIiwgIl9fY2FsY0ZhY2VOb3JtYWxGb3IzVmVydGljZXMiXQp9Cg==
