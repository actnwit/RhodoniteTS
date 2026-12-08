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
    this.Rk = [];
    this.al = [];
    this.bl = [];
    this.cl = [];
    this.dl = [];
    this.rl = [];
    this._k = new AABB();
    this.Uk = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    /** Whether the mesh has instances (see `_isGpuCullable`). */
    this.hl = false;
    /** Whether an instance has a skeletal component (see `_needsComputeDeformation`). */
    this.Yk = false;
    /** Whether an instance has a blend shape component (see `_needsComputeDeformation`). */
    this.il = false;
    /** Cache of `_isComputeDeformable`, valid for the primitive count, position update count and skeletal flag below. */
    this.el = false;
    this.jl = -1;
    this.kl = -1;
    this.ll = false;
    this.ml = 0;
    this.nl = 0;
    this.Sk = [];
    /**
     * True when the set of entities that share this mesh changed. The variation data (the instance
     * identities written to the VBO, or the instance SID table in multi-draw mode) then has to be
     * rebuilt, otherwise a draw whose instance count follows `meshEntitiesInner` reads past the end
     * of the buffer. `isSetUpDone` reports false until the next Load stage rebuilds it.
     */
    this.Zk = false;
    /**
     * Specification of when calculate the tangent of a vertex to apply Normal texture (for pbr/MToon shader)
     * 0: Not calculate tangent (not apply normal texture)
     * 1: (default) Use original tangent in a vertex, if a vertex has tangent attribute. If a vertex does not have it, calculate a tangent in a shader.
     * 2: Use original tangent in a vertex, if a vertex has tangent attribute. If a vertex does not have it, precalculate a tangent in the javascript.
     * 3: Calculate all tangent in a shader.
     * 4: Precalculate all tangent in the javascript
     */
    this.tangentCalculationMode = 1;
    this.ol = false;
    this.Vk = 0;
    this.c = engine;
    this.gl = ++_Mesh.ql;
  }
  /**
   * A version incremented whenever the primitive positions of any mesh are updated (see
   * `primitivePositionUpdateCount`), so that caches of the local bounding boxes can be revalidated cheaply.
   * @internal
   */
  static get _primitivePositionUpdateVersion() {
    return _Mesh.pl;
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
    return (_b = (_a = this.Tk()) == null ? void 0 : _a.getVaoUid(index)) != null ? _b : CGAPIResourceRepository.InvalidCGAPIResourceUid;
  }
  /**
   * Gets the VAO (Vertex Array Object) UID for the specified primitive UID.
   * @param primitiveUid - The UID of the primitive
   * @returns The VAO resource handle
   */
  getVaoUidsByPrimitiveUid(primitiveUid) {
    const index = this.Rk.findIndex((primitive) => primitive.primitiveUid === primitiveUid);
    return this.getVaoUids(index);
  }
  /**
   * Gets the inner mesh entities that belong to this mesh.
   * @returns Array of mesh entities
   */
  get meshEntitiesInner() {
    return this.Sk;
  }
  /**
   * The number of instances whose identities are in the variation data (the instance data the GPU
   * reads). A draw has to use this instead of `meshEntitiesInner.length`: an entity that joined
   * the mesh after the last Load stage is not in the variation data yet, so drawing it would read
   * past the end of the instance buffer.
   * @internal
   */
  get _variationInstanceCount() {
    if (this.Wk == null) {
      return this.Sk.length;
    }
    return this.Wk.length / 4;
  }
  /**
   * Registers this mesh as belonging to a mesh component.
   * @param meshComponent - The mesh component that owns this mesh
   * @internal
   */
  _belongToMeshComponent(meshComponent) {
    var _a;
    this.Sk.push(meshComponent.entity);
    this.Zk = true;
    (_a = this.Tk()) == null ? void 0 : _a.markMultiDrawDirty();
  }
  /**
   * Removes the association with a mesh component.
   * @param meshComponent - The mesh component to remove
   * @internal
   */
  _removeMeshComponent(meshComponent) {
    var _a, _b;
    const entity = meshComponent.entity;
    this.Sk = this.Sk.filter((belongToEntity) => belongToEntity !== entity);
    this.Zk = true;
    for (const belongToEntity of this.Sk) {
      (_a = belongToEntity.tryToGetMeshRenderer()) == null ? void 0 : _a.markNeedsLoad();
    }
    (_b = this.Tk()) == null ? void 0 : _b.markMultiDrawDirty();
  }
  /**
   * Adds primitive.
   * @param primitive The primitive object.
   */
  addPrimitive(primitive) {
    var _a;
    primitive._belongToMesh(this);
    (_a = this.Tk()) == null ? void 0 : _a.markMultiDrawDirty();
    if (isOpaque(primitive)) {
      this.al.push(primitive);
    } else if (isTranslucent(primitive)) {
      this.bl.push(primitive);
    } else if (isBlendWithZWrite(primitive)) {
      this.cl.push(primitive);
    } else if (isBlendWithoutZWrite(primitive)) {
      this.dl.push(primitive);
    }
    this.El(
      this.al.concat(this.bl).concat(this.cl).concat(this.dl)
    );
  }
  /**
   * Sets the array of primitives for this mesh.
   * @param primitives - Array of primitives to set
   * @private
   */
  El(primitives) {
    this.Rk = primitives;
  }
  /**
   * Checks if this mesh has opaque primitives.
   * @returns True if opaque primitives exist, false otherwise
   */
  isExistOpaque() {
    return this.al.length > 0;
  }
  /**
   * Checks if this mesh has translucent primitives.
   * @returns True if translucent primitives exist, false otherwise
   */
  isExistTranslucent() {
    return this.bl.length > 0;
  }
  /**
   * Checks if this mesh has blend-with-z-write primitives.
   * @returns True if blend-with-z-write primitives exist, false otherwise
   */
  isExistBlendWithZWrite() {
    return this.cl.length > 0;
  }
  /**
   * Checks if this mesh has blend-without-z-write primitives.
   * @returns True if blend-without-z-write primitives exist, false otherwise
   */
  isExistBlendWithoutZWrite() {
    return this.dl.length > 0;
  }
  /**
   * Gets the primitive at the specified index.
   * @param i - The index of the primitive to retrieve
   * @returns The primitive at the specified index
   */
  getPrimitiveAt(i) {
    return this.Rk[i];
  }
  /**
   * Gets the total number of primitives in this mesh.
   * @returns The number of primitives
   */
  getPrimitiveNumber() {
    return this.Rk.length;
  }
  /**
   * Returns the WebGL2 resources of this mesh, creating them on first use. Undefined unless the engine renders
   * with WebGL2.
   */
  Tk() {
    if (this.Xk === void 0 && this.c.engineState.currentRenderBackend === RenderBackend.WebGL2) {
      const webglModule = ModuleManager.getInstance().getModule("webgl");
      this.Xk = new webglModule.WebGLMeshResources(this.c, this);
    }
    return this.Xk;
  }
  /**
   * The WebGL2 resources of this mesh: the VAOs, the multi-draw instance slots and the packing of the visible
   * instances. Only for the WebGL2 backend.
   * @internal
   */
  get _webglResources() {
    return this.Tk();
  }
  /**
   * Updates the variation VBO (Vertex Buffer Object) for instancing.
   * @returns True if updated, false if not changed (not dirty)
   * @internal
   */
  updateVariationVBO() {
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    if (this.Uk !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      cgApiResourceRepository.deleteVertexBuffer(this.Uk);
    }
    const INVALID_ID = 4294967295;
    const instanceNum = this.Sk.length;
    const entityInfo = new Uint32Array(instanceNum * 4);
    const entityUIDs = new Int32Array(instanceNum);
    let hasSkeletalInstance = false;
    let hasBlendShapeInstance = false;
    for (let i = 0; i < instanceNum; i++) {
      entityUIDs[i] = this.Sk[i].entityUID;
      entityInfo[4 * i + 0] = this.Sk[i].getSceneGraph().componentSID;
      const skeletal = this.Sk[i].tryToGetSkeletal();
      if (skeletal != null) {
        entityInfo[4 * i + 1] = skeletal.componentSID;
      } else {
        entityInfo[4 * i + 1] = INVALID_ID;
      }
      const blendShape = this.Sk[i].tryToGetBlendShape();
      if (blendShape != null) {
        entityInfo[4 * i + 2] = blendShape.componentSID;
      } else {
        entityInfo[4 * i + 2] = INVALID_ID;
      }
      hasSkeletalInstance || (hasSkeletalInstance = skeletal != null);
      hasBlendShapeInstance || (hasBlendShapeInstance = blendShape != null);
    }
    this.hl = instanceNum > 0;
    this.Yk = hasSkeletalInstance;
    this.il = hasBlendShapeInstance;
    const webglResources = this.Tk();
    if (webglResources == null ? void 0 : webglResources.isInstanceSidTextureMode()) {
      this.Uk = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      this.Wk = entityInfo;
      this.$k = entityUIDs;
      webglResources.onVariationDataUpdated(void 0, instanceNum);
      this.Zk = false;
      webglResources.ensureInstanceSidBase();
      return true;
    }
    this.Uk = cgApiResourceRepository.createVertexBufferFromTypedArray(entityInfo);
    this.Wk = entityInfo;
    this.$k = entityUIDs;
    webglResources == null ? void 0 : webglResources.onVariationDataUpdated(entityInfo, instanceNum);
    this.Zk = false;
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
    if (this.Uk !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteVertexBuffer(this.Uk);
      this.Uk = CGAPIResourceRepository.InvalidCGAPIResourceUid;
      this.Wk = void 0;
      this.$k = void 0;
      (_a = this.Xk) == null ? void 0 : _a.onVariationVBODeleted();
      return true;
    }
    return false;
  }
  /**
   * Updates the VAO (Vertex Array Object) for all primitives in this mesh.
   */
  updateVAO() {
    var _a;
    (_a = this.Tk()) == null ? void 0 : _a.updateVAO();
  }
  /**
   * Deletes all VAO (Vertex Array Object) resources for this mesh.
   * Group VAOs are owned by the MultiDrawRepository and are skipped.
   */
  deleteVAO() {
    var _a;
    (_a = this.Xk) == null ? void 0 : _a.deleteVAO();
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
    for (const primitive of this.Rk) {
      const result = primitive.castRay(
        srcPointInLocal,
        directionInLocal,
        true,
        true,
        dotThreshold,
        this.ol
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
    return this.Rk;
  }
  /**
   * Gets the unique identifier for this mesh.
   * @returns The mesh UID
   */
  get meshUID() {
    return this.gl;
  }
  /**
   * Gets the variation VBO UID for internal use.
   * @returns The variation VBO resource handle
   * @internal
   */
  get _variationVBOUid() {
    return this.Uk;
  }
  /**
   * The instance variation data of the instances, as written to the variation VBO by `updateVariationVBO`:
   * `[sceneGraphSID, skeletalSID, blendShapeSID, 0]` per instance, in the order of `meshEntitiesInner`.
   * @internal
   */
  get _variationEntityInfo() {
    return this.Wk;
  }
  /**
   * EntityUIDs of the instances in `_variationEntityInfo`, in the same order.
   * @internal
   */
  get _variationEntityUIDs() {
    return this.$k;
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
    if (!this.hl) {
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
    if (this.Yk) {
      return true;
    }
    if (!this.il) {
      return false;
    }
    for (let i = 0; i < this.Rk.length; i++) {
      if (this.Rk[i].targets.length > 0) {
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
    if (this.jl === this.Rk.length && this.kl === this.Vk && this.ll === this.Yk) {
      return this.el;
    }
    this.jl = this.Rk.length;
    this.kl = this.Vk;
    this.ll = this.Yk;
    this.el = this.Fl();
    return this.el;
  }
  Fl() {
    if (this.Rk.length === 0) {
      return false;
    }
    const hasAttribute = (semantics, name) => semantics.some((s) => s.split(".")[0] === name);
    for (const primitive of this.Rk) {
      const semantics = primitive.attributeSemantics;
      if (!hasAttribute(semantics, "POSITION")) {
        return false;
      }
      if (this.Yk && (!hasAttribute(semantics, "JOINTS_0") || !hasAttribute(semantics, "WEIGHTS_0"))) {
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
    this.Vk++;
    _Mesh.pl++;
    for (const entity of this.Sk) {
      entity.getMeshRenderer().markNeedsLoad();
    }
  }
  /**
   * Gets the primitive position update count.
   * @returns The number of times primitive positions have been updated
   */
  get primitivePositionUpdateCount() {
    return this.Vk;
  }
  /**
   * Gets AABB in local space.
   */
  get AABB() {
    if (this.Vk !== this.ml) {
      this._k.initialize();
      this.ml = this.Vk;
    }
    if (this._k.isVanilla()) {
      for (const primitive of this.Rk) {
        this._k.mergeAABB(primitive.AABB);
      }
    }
    return this._k;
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
  Jl() {
    for (let i = 0; i < this.Rk.length; i++) {
      const morphPrimitive = this.rl[i];
      const primitive = this.Rk[i];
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
    if (!this.Gl()) {
      return;
    }
    for (const primitive of this.Rk) {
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
          this.Hl(i, pos0, pos1, pos2, uv0, uv1, uv2, norm0, tangentAccessor, indicesAccessor);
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
  Hl(i, pos0, pos1, pos2, uv0, uv1, uv2, norm0, tangentAccessor, indicesAccessor) {
    const tan0Vec3 = this.fl(pos0, pos1, pos2, uv0, uv1, uv2, norm0, _Mesh.Bl);
    const tan1Vec3 = this.fl(pos1, pos2, pos0, uv1, uv2, uv0, norm0, _Mesh.Cl);
    const tan2Vec3 = this.fl(pos2, pos0, pos1, uv2, uv0, uv1, norm0, _Mesh.Dl);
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
  fl(pos0Vec3, pos1Vec3, pos2Vec3, uv0Vec2, uv1Vec2, uv2Vec2, norm0Vec3, returnVec3) {
    const cp0 = [
      _Mesh.ta.setComponents(pos0Vec3.x, uv0Vec2.x, uv0Vec2.y),
      _Mesh.ua.setComponents(pos0Vec3.y, uv0Vec2.x, uv0Vec2.y),
      _Mesh.pb.setComponents(pos0Vec3.z, uv0Vec2.x, uv0Vec2.y)
    ];
    const cp1 = [
      _Mesh.sl.setComponents(pos1Vec3.x, uv1Vec2.x, uv1Vec2.y),
      _Mesh.tl.setComponents(pos1Vec3.y, uv1Vec2.x, uv1Vec2.y),
      _Mesh.ul.setComponents(pos1Vec3.z, uv1Vec2.x, uv1Vec2.y)
    ];
    const cp2 = [
      _Mesh.vl.setComponents(pos2Vec3.x, uv2Vec2.x, uv2Vec2.y),
      _Mesh.wl.setComponents(pos2Vec3.y, uv2Vec2.x, uv2Vec2.y),
      _Mesh.xl.setComponents(pos2Vec3.z, uv2Vec2.x, uv2Vec2.y)
    ];
    const u = [];
    const v = [];
    for (let i = 0; i < 3; i++) {
      const v1 = MutableVector3.subtractTo(cp1[i], cp0[i], _Mesh.yl);
      const v2 = MutableVector3.subtractTo(cp2[i], cp1[i], _Mesh.zl);
      const abc = MutableVector3.crossTo(v1, v2, _Mesh.Al);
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
  Gl() {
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
    for (const primitive of this.Rk) {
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
    for (const primitive of this.Rk) {
      const normalIdx = primitive.attributeSemantics.indexOf(VertexAttribute.Normal.XYZ);
      if (normalIdx !== -1) {
        return;
      }
      this.ol = true;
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
        this.Il(i, pos0, pos1, pos2, normalAccessor, indicesAccessor);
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
  Il(i, pos0, pos1, pos2, normalAccessor, indicesAccessor) {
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
    if (this.Zk) {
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
    if (this.nl !== this.Vk) {
      this.nl = this.Vk;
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
    (_a = this.Tk()) == null ? void 0 : _a.markMultiDrawDirty();
  }
  /**
   * Updates VBO (Vertex Buffer Object) and VAO (Vertex Array Object) for all primitives.
   * @internal
   */
  _updateVBOAndVAO() {
    const webglResources = this.Tk();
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
    for (const primitive of this.Rk) {
      primitive.delete3DAPIVertexData();
    }
    (_a = this.Xk) == null ? void 0 : _a.freeUnusedInstanceSidSlots();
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
_Mesh.ql = _Mesh.invalidateMeshUID;
_Mesh.ta = MutableVector3.zero();
_Mesh.ua = MutableVector3.zero();
_Mesh.pb = MutableVector3.zero();
_Mesh.sl = MutableVector3.zero();
_Mesh.tl = MutableVector3.zero();
_Mesh.ul = MutableVector3.zero();
_Mesh.vl = MutableVector3.zero();
_Mesh.wl = MutableVector3.zero();
_Mesh.xl = MutableVector3.zero();
_Mesh.yl = MutableVector3.zero();
_Mesh.zl = MutableVector3.zero();
_Mesh.Al = MutableVector3.zero();
_Mesh.Bl = MutableVector3.zero();
_Mesh.Cl = MutableVector3.zero();
_Mesh.Dl = MutableVector3.zero();
/** Incremented when the primitive positions of any mesh are updated. */
_Mesh.pl = 0;
var Mesh = _Mesh;
export {
  Mesh
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2VvbWV0cnkvTWVzaC50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDR0FQSVJlc291cmNlSGFuZGxlLCBJbmRleCwgTWVzaFVJRCB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB0eXBlIHsgUm5XZWJHTCB9IGZyb20gJy4uLy4uL3dlYmdsL21haW4nO1xuaW1wb3J0IHR5cGUgeyBXZWJHTE1lc2hSZXNvdXJjZXMgfSBmcm9tICcuLi8uLi93ZWJnbC9yZXNvdXJjZXMvV2ViR0xNZXNoUmVzb3VyY2VzJztcbmltcG9ydCB0eXBlIHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IEJ1ZmZlclVzZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCB9IGZyb20gJy4uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHsgVmVydGV4QXR0cmlidXRlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB0eXBlIHsgSU1lc2hFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgeyBBQUJCIH0gZnJvbSAnLi4vbWF0aC9BQUJCJztcbmltcG9ydCB0eXBlIHsgSVZlY3RvcjMgfSBmcm9tICcuLi9tYXRoL0lWZWN0b3InO1xuaW1wb3J0IHsgTXV0YWJsZVZlY3RvcjMgfSBmcm9tICcuLi9tYXRoL011dGFibGVWZWN0b3IzJztcbmltcG9ydCB0eXBlIHsgVmVjdG9yMiB9IGZyb20gJy4uL21hdGgvVmVjdG9yMic7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB0eXBlIHsgQWNjZXNzb3IgfSBmcm9tICcuLi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5IH0gZnJvbSAnLi4vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IE1vZHVsZU1hbmFnZXIgfSBmcm9tICcuLi9zeXN0ZW0vTW9kdWxlTWFuYWdlcic7XG5pbXBvcnQgdHlwZSB7IFByaW1pdGl2ZSB9IGZyb20gJy4vUHJpbWl0aXZlJztcbmltcG9ydCB7XG4gIHR5cGUgSU1lc2gsXG4gIGlzQmxlbmRXaXRob3V0WldyaXRlLFxuICBpc0JsZW5kV2l0aFpXcml0ZSxcbiAgaXNPcGFxdWUsXG4gIGlzVHJhbnNsdWNlbnQsXG4gIHR5cGUgUmF5Y2FzdFJlc3VsdEV4MSxcbn0gZnJvbSAnLi90eXBlcy9HZW9tZXRyeVR5cGVzJztcblxuLyoqXG4gKiBUaGUgTWVzaCBjbGFzcy5cbiAqIFRoaXMgbWVzaCBvYmplY3QgaGFzIHByaW1pdGl2ZXMgKGdlb21ldHJpZXMpIG9yIGEgcmVmZXJlbmNlIG9mICdvcmlnaW5hbCBtZXNoJy5cbiAqIElmIHRoZSBsYXR0ZXIsIHRoaXMgbWVzaCBvYmplY3QgaXMgYW4gJ2luc3RhbmNlZCBtZXNoJywgd2hpY2ggaGFzIG5vIHByaW1pdGl2ZXMuXG4gKiBJbnN0YW5jZWQgbWVzaGVzIHJlZmVyIG9yaWdpbmFsIG1lc2gncyBwcmltaXRpdmVzIHdoZW4gZHJhd2luZy5cbiAqL1xuZXhwb3J0IGNsYXNzIE1lc2ggaW1wbGVtZW50cyBJTWVzaCB7XG4gIHByaXZhdGUgcmVhZG9ubHkgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSByZWFkb25seSBfX21lc2hVSUQ6IE1lc2hVSUQ7XG4gIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgaW52YWxpZGF0ZU1lc2hVSUQgPSAtMTtcbiAgcHVibGljIHN0YXRpYyBfX21lc2hfdWlkX2NvdW50ID0gTWVzaC5pbnZhbGlkYXRlTWVzaFVJRDtcbiAgcHJpdmF0ZSBfX3ByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdID0gW107XG4gIHByaXZhdGUgX19vcGFxdWVQcmltaXRpdmVzOiBBcnJheTxQcmltaXRpdmU+ID0gW107XG4gIHByaXZhdGUgX190cmFuc2x1Y2VudFByaW1pdGl2ZXM6IEFycmF5PFByaW1pdGl2ZT4gPSBbXTtcbiAgcHJpdmF0ZSBfX2JsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXM6IEFycmF5PFByaW1pdGl2ZT4gPSBbXTtcbiAgcHJpdmF0ZSBfX2JsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXM6IEFycmF5PFByaW1pdGl2ZT4gPSBbXTtcbiAgcHJpdmF0ZSBfX21vcnBoUHJpbWl0aXZlczogQXJyYXk8UHJpbWl0aXZlPiA9IFtdO1xuICBwcml2YXRlIF9fbG9jYWxBQUJCID0gbmV3IEFBQkIoKTtcbiAgcHJpdmF0ZSBfX3ZhcmlhdGlvblZCT1VpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAvKiogSW5zdGFuY2UgdmFyaWF0aW9uIGRhdGEgb2YgYWxsIHRoZSBlbnRpdGllcywgaW4gdGhlIG9yZGVyIG9mIGBfX3ZhcmlhdGlvbkVudGl0eVVJRHNgLiAqL1xuICBwcml2YXRlIF9fdmFyaWF0aW9uRW50aXR5SW5mbz86IFVpbnQzMkFycmF5O1xuICAvKiogRW50aXR5VUlEcyBvZiB0aGUgaW5zdGFuY2VzIHN0b3JlZCBpbiBgX192YXJpYXRpb25FbnRpdHlJbmZvYC4gKi9cbiAgcHJpdmF0ZSBfX3ZhcmlhdGlvbkVudGl0eVVJRHM/OiBJbnQzMkFycmF5O1xuICAvKiogV2hldGhlciB0aGUgbWVzaCBoYXMgaW5zdGFuY2VzIChzZWUgYF9pc0dwdUN1bGxhYmxlYCkuICovXG4gIHByaXZhdGUgX19oYXNJbnN0YW5jZXMgPSBmYWxzZTtcbiAgLyoqIFdoZXRoZXIgYW4gaW5zdGFuY2UgaGFzIGEgc2tlbGV0YWwgY29tcG9uZW50IChzZWUgYF9uZWVkc0NvbXB1dGVEZWZvcm1hdGlvbmApLiAqL1xuICBwcml2YXRlIF9faGFzU2tlbGV0YWxJbnN0YW5jZSA9IGZhbHNlO1xuICAvKiogV2hldGhlciBhbiBpbnN0YW5jZSBoYXMgYSBibGVuZCBzaGFwZSBjb21wb25lbnQgKHNlZSBgX25lZWRzQ29tcHV0ZURlZm9ybWF0aW9uYCkuICovXG4gIHByaXZhdGUgX19oYXNCbGVuZFNoYXBlSW5zdGFuY2UgPSBmYWxzZTtcbiAgLyoqIENhY2hlIG9mIGBfaXNDb21wdXRlRGVmb3JtYWJsZWAsIHZhbGlkIGZvciB0aGUgcHJpbWl0aXZlIGNvdW50LCBwb3NpdGlvbiB1cGRhdGUgY291bnQgYW5kIHNrZWxldGFsIGZsYWcgYmVsb3cuICovXG4gIHByaXZhdGUgX19pc0NvbXB1dGVEZWZvcm1hYmxlID0gZmFsc2U7XG4gIHByaXZhdGUgX19jb21wdXRlRGVmb3JtYWJsZVByaW1pdGl2ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19jb21wdXRlRGVmb3JtYWJsZVBvc2l0aW9uVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2NvbXB1dGVEZWZvcm1hYmxlSGFzU2tlbGV0YWwgPSBmYWxzZTtcbiAgLyoqIFRoZSBXZWJHTDIgcmVzb3VyY2VzOyBjcmVhdGVkIG9uIGZpcnN0IHVzZSB3aGVuIHRoZSBlbmdpbmUgcmVuZGVycyB3aXRoIFdlYkdMMiAoc2VlIGBfd2ViZ2xSZXNvdXJjZXNgKS4gKi9cbiAgcHJpdmF0ZSBfX3dlYmdsUmVzb3VyY2VzPzogV2ViR0xNZXNoUmVzb3VyY2VzO1xuICBwcml2YXRlIF9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb25Gb3JBQUJCID0gMDtcbiAgcHJpdmF0ZSBfX2xhdGVzdFByaW1pdGl2ZVBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uRm9yU2V0VXBEb25lID0gMDtcbiAgcHJpdmF0ZSBfX2JlbG9uZ1RvRW50aXRpZXM6IElNZXNoRW50aXR5W10gPSBbXTtcbiAgLyoqXG4gICAqIFRydWUgd2hlbiB0aGUgc2V0IG9mIGVudGl0aWVzIHRoYXQgc2hhcmUgdGhpcyBtZXNoIGNoYW5nZWQuIFRoZSB2YXJpYXRpb24gZGF0YSAodGhlIGluc3RhbmNlXG4gICAqIGlkZW50aXRpZXMgd3JpdHRlbiB0byB0aGUgVkJPLCBvciB0aGUgaW5zdGFuY2UgU0lEIHRhYmxlIGluIG11bHRpLWRyYXcgbW9kZSkgdGhlbiBoYXMgdG8gYmVcbiAgICogcmVidWlsdCwgb3RoZXJ3aXNlIGEgZHJhdyB3aG9zZSBpbnN0YW5jZSBjb3VudCBmb2xsb3dzIGBtZXNoRW50aXRpZXNJbm5lcmAgcmVhZHMgcGFzdCB0aGUgZW5kXG4gICAqIG9mIHRoZSBidWZmZXIuIGBpc1NldFVwRG9uZWAgcmVwb3J0cyBmYWxzZSB1bnRpbCB0aGUgbmV4dCBMb2FkIHN0YWdlIHJlYnVpbGRzIGl0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzVmFyaWF0aW9uRGF0YURpcnR5ID0gZmFsc2U7XG5cbiAgLyoqXG4gICAqIFNwZWNpZmljYXRpb24gb2Ygd2hlbiBjYWxjdWxhdGUgdGhlIHRhbmdlbnQgb2YgYSB2ZXJ0ZXggdG8gYXBwbHkgTm9ybWFsIHRleHR1cmUgKGZvciBwYnIvTVRvb24gc2hhZGVyKVxuICAgKiAwOiBOb3QgY2FsY3VsYXRlIHRhbmdlbnQgKG5vdCBhcHBseSBub3JtYWwgdGV4dHVyZSlcbiAgICogMTogKGRlZmF1bHQpIFVzZSBvcmlnaW5hbCB0YW5nZW50IGluIGEgdmVydGV4LCBpZiBhIHZlcnRleCBoYXMgdGFuZ2VudCBhdHRyaWJ1dGUuIElmIGEgdmVydGV4IGRvZXMgbm90IGhhdmUgaXQsIGNhbGN1bGF0ZSBhIHRhbmdlbnQgaW4gYSBzaGFkZXIuXG4gICAqIDI6IFVzZSBvcmlnaW5hbCB0YW5nZW50IGluIGEgdmVydGV4LCBpZiBhIHZlcnRleCBoYXMgdGFuZ2VudCBhdHRyaWJ1dGUuIElmIGEgdmVydGV4IGRvZXMgbm90IGhhdmUgaXQsIHByZWNhbGN1bGF0ZSBhIHRhbmdlbnQgaW4gdGhlIGphdmFzY3JpcHQuXG4gICAqIDM6IENhbGN1bGF0ZSBhbGwgdGFuZ2VudCBpbiBhIHNoYWRlci5cbiAgICogNDogUHJlY2FsY3VsYXRlIGFsbCB0YW5nZW50IGluIHRoZSBqYXZhc2NyaXB0XG4gICAqL1xuICBwdWJsaWMgdGFuZ2VudENhbGN1bGF0aW9uTW9kZTogSW5kZXggPSAxO1xuXG4gIHByaXZhdGUgX19oYXNGYWNlTm9ybWFsID0gZmFsc2U7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzA6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfMTogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM18yOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzM6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfNDogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM181OiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzY6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfNzogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM184OiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWMzXzk6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfMTA6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlYzNfMTE6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fdG1wUmV0dXJuVmVjM18wOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBSZXR1cm5WZWMzXzE6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFJldHVyblZlYzNfMjogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG5cbiAgcHJpdmF0ZSBfX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQgPSAwO1xuICAvKiogSW5jcmVtZW50ZWQgd2hlbiB0aGUgcHJpbWl0aXZlIHBvc2l0aW9ucyBvZiBhbnkgbWVzaCBhcmUgdXBkYXRlZC4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZVZlcnNpb24gPSAwO1xuXG4gIC8qKlxuICAgKiBBIHZlcnNpb24gaW5jcmVtZW50ZWQgd2hlbmV2ZXIgdGhlIHByaW1pdGl2ZSBwb3NpdGlvbnMgb2YgYW55IG1lc2ggYXJlIHVwZGF0ZWQgKHNlZVxuICAgKiBgcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudGApLCBzbyB0aGF0IGNhY2hlcyBvZiB0aGUgbG9jYWwgYm91bmRpbmcgYm94ZXMgY2FuIGJlIHJldmFsaWRhdGVkIGNoZWFwbHkuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIGdldCBfcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIE1lc2guX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZVZlcnNpb247XG4gIH1cblxuICAvKipcbiAgICogQ29uc3RydWN0b3JcbiAgICovXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fbWVzaFVJRCA9ICsrTWVzaC5fX21lc2hfdWlkX2NvdW50O1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gUHVibGljIE1lbWJlcnNcbiAgLy8vXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBWQU8gKFZlcnRleCBBcnJheSBPYmplY3QpIFVJRCBmb3IgdGhlIHNwZWNpZmllZCBpbmRleC5cbiAgICogQHBhcmFtIGluZGV4IC0gVGhlIGluZGV4IG9mIHRoZSBwcmltaXRpdmVcbiAgICogQHJldHVybnMgVGhlIFZBTyByZXNvdXJjZSBoYW5kbGVcbiAgICovXG4gIHB1YmxpYyBnZXRWYW9VaWRzKGluZGV4OiBJbmRleCk6IENHQVBJUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fZ2V0V2ViR0xSZXNvdXJjZXMoKT8uZ2V0VmFvVWlkKGluZGV4KSA/PyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBWQU8gKFZlcnRleCBBcnJheSBPYmplY3QpIFVJRCBmb3IgdGhlIHNwZWNpZmllZCBwcmltaXRpdmUgVUlELlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlVWlkIC0gVGhlIFVJRCBvZiB0aGUgcHJpbWl0aXZlXG4gICAqIEByZXR1cm5zIFRoZSBWQU8gcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBwdWJsaWMgZ2V0VmFvVWlkc0J5UHJpbWl0aXZlVWlkKHByaW1pdGl2ZVVpZDogSW5kZXgpOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBpbmRleCA9IHRoaXMuX19wcmltaXRpdmVzLmZpbmRJbmRleChwcmltaXRpdmUgPT4gcHJpbWl0aXZlLnByaW1pdGl2ZVVpZCA9PT0gcHJpbWl0aXZlVWlkKTtcblxuICAgIHJldHVybiB0aGlzLmdldFZhb1VpZHMoaW5kZXgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGlubmVyIG1lc2ggZW50aXRpZXMgdGhhdCBiZWxvbmcgdG8gdGhpcyBtZXNoLlxuICAgKiBAcmV0dXJucyBBcnJheSBvZiBtZXNoIGVudGl0aWVzXG4gICAqL1xuICBnZXQgbWVzaEVudGl0aWVzSW5uZXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19iZWxvbmdUb0VudGl0aWVzO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBudW1iZXIgb2YgaW5zdGFuY2VzIHdob3NlIGlkZW50aXRpZXMgYXJlIGluIHRoZSB2YXJpYXRpb24gZGF0YSAodGhlIGluc3RhbmNlIGRhdGEgdGhlIEdQVVxuICAgKiByZWFkcykuIEEgZHJhdyBoYXMgdG8gdXNlIHRoaXMgaW5zdGVhZCBvZiBgbWVzaEVudGl0aWVzSW5uZXIubGVuZ3RoYDogYW4gZW50aXR5IHRoYXQgam9pbmVkXG4gICAqIHRoZSBtZXNoIGFmdGVyIHRoZSBsYXN0IExvYWQgc3RhZ2UgaXMgbm90IGluIHRoZSB2YXJpYXRpb24gZGF0YSB5ZXQsIHNvIGRyYXdpbmcgaXQgd291bGQgcmVhZFxuICAgKiBwYXN0IHRoZSBlbmQgb2YgdGhlIGluc3RhbmNlIGJ1ZmZlci5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX3ZhcmlhdGlvbkluc3RhbmNlQ291bnQoKTogbnVtYmVyIHtcbiAgICBpZiAodGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm8gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHRoaXMuX19iZWxvbmdUb0VudGl0aWVzLmxlbmd0aDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX192YXJpYXRpb25FbnRpdHlJbmZvLmxlbmd0aCAvIDQ7XG4gIH1cblxuICAvKipcbiAgICogUmVnaXN0ZXJzIHRoaXMgbWVzaCBhcyBiZWxvbmdpbmcgdG8gYSBtZXNoIGNvbXBvbmVudC5cbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgdGhhdCBvd25zIHRoaXMgbWVzaFxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9iZWxvbmdUb01lc2hDb21wb25lbnQobWVzaENvbXBvbmVudDogTWVzaENvbXBvbmVudCkge1xuICAgIHRoaXMuX19iZWxvbmdUb0VudGl0aWVzLnB1c2gobWVzaENvbXBvbmVudC5lbnRpdHkpO1xuICAgIC8vIFRoZSBuZXcgaW5zdGFuY2UgaGFzIHRvIGJlIGFkZGVkIHRvIHRoZSB2YXJpYXRpb24gZGF0YSAoaXRzIHNjZW5lIGdyYXBoIFNJRCBhbmQgc28gb24pLlxuICAgIHRoaXMuX19pc1ZhcmlhdGlvbkRhdGFEaXJ0eSA9IHRydWU7XG4gICAgdGhpcy5fX2dldFdlYkdMUmVzb3VyY2VzKCk/Lm1hcmtNdWx0aURyYXdEaXJ0eSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgdGhlIGFzc29jaWF0aW9uIHdpdGggYSBtZXNoIGNvbXBvbmVudC5cbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgdG8gcmVtb3ZlXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3JlbW92ZU1lc2hDb21wb25lbnQobWVzaENvbXBvbmVudDogTWVzaENvbXBvbmVudCkge1xuICAgIGNvbnN0IGVudGl0eSA9IG1lc2hDb21wb25lbnQuZW50aXR5O1xuICAgIHRoaXMuX19iZWxvbmdUb0VudGl0aWVzID0gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMuZmlsdGVyKGJlbG9uZ1RvRW50aXR5ID0+IGJlbG9uZ1RvRW50aXR5ICE9PSBlbnRpdHkpO1xuICAgIC8vIFRoZSByZW1vdmVkIGluc3RhbmNlIGhhcyB0byBsZWF2ZSB0aGUgdmFyaWF0aW9uIGRhdGEsIGFuZCB0aGUgcmVtYWluaW5nIGluc3RhbmNlcyBnZXQgYVxuICAgIC8vIExvYWQgcGFzcyBzbyB0aGF0IHRoZSBkYXRhIGlzIHJlYnVpbHQgZXZlbiB3aGlsZSB0aGUgc2NlbmUgaXMgb3RoZXJ3aXNlIHN0YXRpYy5cbiAgICB0aGlzLl9faXNWYXJpYXRpb25EYXRhRGlydHkgPSB0cnVlO1xuICAgIGZvciAoY29uc3QgYmVsb25nVG9FbnRpdHkgb2YgdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMpIHtcbiAgICAgIGJlbG9uZ1RvRW50aXR5LnRyeVRvR2V0TWVzaFJlbmRlcmVyKCk/Lm1hcmtOZWVkc0xvYWQoKTtcbiAgICB9XG4gICAgdGhpcy5fX2dldFdlYkdMUmVzb3VyY2VzKCk/Lm1hcmtNdWx0aURyYXdEaXJ0eSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgcHJpbWl0aXZlLlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIFRoZSBwcmltaXRpdmUgb2JqZWN0LlxuICAgKi9cbiAgcHVibGljIGFkZFByaW1pdGl2ZShwcmltaXRpdmU6IFByaW1pdGl2ZSk6IHZvaWQge1xuICAgIHByaW1pdGl2ZS5fYmVsb25nVG9NZXNoKHRoaXMpO1xuICAgIHRoaXMuX19nZXRXZWJHTFJlc291cmNlcygpPy5tYXJrTXVsdGlEcmF3RGlydHkoKTtcblxuICAgIGlmIChpc09wYXF1ZShwcmltaXRpdmUpKSB7XG4gICAgICB0aGlzLl9fb3BhcXVlUHJpbWl0aXZlcy5wdXNoKHByaW1pdGl2ZSk7XG4gICAgfSBlbHNlIGlmIChpc1RyYW5zbHVjZW50KHByaW1pdGl2ZSkpIHtcbiAgICAgIHRoaXMuX190cmFuc2x1Y2VudFByaW1pdGl2ZXMucHVzaChwcmltaXRpdmUpO1xuICAgIH0gZWxzZSBpZiAoaXNCbGVuZFdpdGhaV3JpdGUocHJpbWl0aXZlKSkge1xuICAgICAgdGhpcy5fX2JsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMucHVzaChwcmltaXRpdmUpO1xuICAgIH0gZWxzZSBpZiAoaXNCbGVuZFdpdGhvdXRaV3JpdGUocHJpbWl0aXZlKSkge1xuICAgICAgdGhpcy5fX2JsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMucHVzaChwcmltaXRpdmUpO1xuICAgIH1cbiAgICB0aGlzLl9fc2V0UHJpbWl0aXZlcyhcbiAgICAgIHRoaXMuX19vcGFxdWVQcmltaXRpdmVzXG4gICAgICAgIC5jb25jYXQodGhpcy5fX3RyYW5zbHVjZW50UHJpbWl0aXZlcylcbiAgICAgICAgLmNvbmNhdCh0aGlzLl9fYmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcylcbiAgICAgICAgLmNvbmNhdCh0aGlzLl9fYmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcylcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGFycmF5IG9mIHByaW1pdGl2ZXMgZm9yIHRoaXMgbWVzaC5cbiAgICogQHBhcmFtIHByaW1pdGl2ZXMgLSBBcnJheSBvZiBwcmltaXRpdmVzIHRvIHNldFxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFByaW1pdGl2ZXMocHJpbWl0aXZlczogUHJpbWl0aXZlW10pIHtcbiAgICB0aGlzLl9fcHJpbWl0aXZlcyA9IHByaW1pdGl2ZXM7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoaXMgbWVzaCBoYXMgb3BhcXVlIHByaW1pdGl2ZXMuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgb3BhcXVlIHByaW1pdGl2ZXMgZXhpc3QsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgcHVibGljIGlzRXhpc3RPcGFxdWUoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19vcGFxdWVQcmltaXRpdmVzLmxlbmd0aCA+IDA7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoaXMgbWVzaCBoYXMgdHJhbnNsdWNlbnQgcHJpbWl0aXZlcy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0cmFuc2x1Y2VudCBwcmltaXRpdmVzIGV4aXN0LCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHB1YmxpYyBpc0V4aXN0VHJhbnNsdWNlbnQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX190cmFuc2x1Y2VudFByaW1pdGl2ZXMubGVuZ3RoID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtZXNoIGhhcyBibGVuZC13aXRoLXotd3JpdGUgcHJpbWl0aXZlcy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBibGVuZC13aXRoLXotd3JpdGUgcHJpbWl0aXZlcyBleGlzdCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBwdWJsaWMgaXNFeGlzdEJsZW5kV2l0aFpXcml0ZSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2JsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMubGVuZ3RoID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtZXNoIGhhcyBibGVuZC13aXRob3V0LXotd3JpdGUgcHJpbWl0aXZlcy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBibGVuZC13aXRob3V0LXotd3JpdGUgcHJpbWl0aXZlcyBleGlzdCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBwdWJsaWMgaXNFeGlzdEJsZW5kV2l0aG91dFpXcml0ZSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2JsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMubGVuZ3RoID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwcmltaXRpdmUgYXQgdGhlIHNwZWNpZmllZCBpbmRleC5cbiAgICogQHBhcmFtIGkgLSBUaGUgaW5kZXggb2YgdGhlIHByaW1pdGl2ZSB0byByZXRyaWV2ZVxuICAgKiBAcmV0dXJucyBUaGUgcHJpbWl0aXZlIGF0IHRoZSBzcGVjaWZpZWQgaW5kZXhcbiAgICovXG4gIHB1YmxpYyBnZXRQcmltaXRpdmVBdChpOiBudW1iZXIpOiBQcmltaXRpdmUge1xuICAgIC8vIGlmICh0aGlzLndlaWdodHMubGVuZ3RoID4gMCkge1xuICAgIC8vIHJldHVybiB0aGlzLl9fbW9ycGhQcmltaXRpdmVzW2ldO1xuICAgIC8vIH0gZWxzZSB7XG4gICAgcmV0dXJuIHRoaXMuX19wcmltaXRpdmVzW2ldO1xuICAgIC8vIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB0b3RhbCBudW1iZXIgb2YgcHJpbWl0aXZlcyBpbiB0aGlzIG1lc2guXG4gICAqIEByZXR1cm5zIFRoZSBudW1iZXIgb2YgcHJpbWl0aXZlc1xuICAgKi9cbiAgcHVibGljIGdldFByaW1pdGl2ZU51bWJlcigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlcy5sZW5ndGg7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgV2ViR0wyIHJlc291cmNlcyBvZiB0aGlzIG1lc2gsIGNyZWF0aW5nIHRoZW0gb24gZmlyc3QgdXNlLiBVbmRlZmluZWQgdW5sZXNzIHRoZSBlbmdpbmUgcmVuZGVyc1xuICAgKiB3aXRoIFdlYkdMMi5cbiAgICovXG4gIHByaXZhdGUgX19nZXRXZWJHTFJlc291cmNlcygpOiBXZWJHTE1lc2hSZXNvdXJjZXMgfCB1bmRlZmluZWQge1xuICAgIGlmIChcbiAgICAgIHRoaXMuX193ZWJnbFJlc291cmNlcyA9PT0gdW5kZWZpbmVkICYmXG4gICAgICB0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdMMlxuICAgICkge1xuICAgICAgY29uc3Qgd2ViZ2xNb2R1bGUgPSBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkuZ2V0TW9kdWxlKCd3ZWJnbCcpIGFzIFJuV2ViR0w7XG4gICAgICB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMgPSBuZXcgd2ViZ2xNb2R1bGUuV2ViR0xNZXNoUmVzb3VyY2VzKHRoaXMuX19lbmdpbmUsIHRoaXMpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYmdsUmVzb3VyY2VzO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJHTDIgcmVzb3VyY2VzIG9mIHRoaXMgbWVzaDogdGhlIFZBT3MsIHRoZSBtdWx0aS1kcmF3IGluc3RhbmNlIHNsb3RzIGFuZCB0aGUgcGFja2luZyBvZiB0aGUgdmlzaWJsZVxuICAgKiBpbnN0YW5jZXMuIE9ubHkgZm9yIHRoZSBXZWJHTDIgYmFja2VuZC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX3dlYmdsUmVzb3VyY2VzKCk6IFdlYkdMTWVzaFJlc291cmNlcyB7XG4gICAgcmV0dXJuIHRoaXMuX19nZXRXZWJHTFJlc291cmNlcygpITtcbiAgfVxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgdmFyaWF0aW9uIFZCTyAoVmVydGV4IEJ1ZmZlciBPYmplY3QpIGZvciBpbnN0YW5jaW5nLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHVwZGF0ZWQsIGZhbHNlIGlmIG5vdCBjaGFuZ2VkIChub3QgZGlydHkpXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgdXBkYXRlVmFyaWF0aW9uVkJPKCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcblxuICAgIGlmICh0aGlzLl9fdmFyaWF0aW9uVkJPVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVmVydGV4QnVmZmVyKHRoaXMuX192YXJpYXRpb25WQk9VaWQpO1xuICAgIH1cblxuICAgIGNvbnN0IElOVkFMSURfSUQgPSAweGZmZmZfZmZmZjtcbiAgICBjb25zdCBpbnN0YW5jZU51bSA9IHRoaXMuX19iZWxvbmdUb0VudGl0aWVzLmxlbmd0aDtcbiAgICAvLyBjb25zdCBlbnRpdHlJbmZvID0gbmV3IEZsb2F0MzJBcnJheShpbnN0YW5jZU51bSk7XG4gICAgY29uc3QgZW50aXR5SW5mbyA9IG5ldyBVaW50MzJBcnJheShpbnN0YW5jZU51bSAqIDQpO1xuICAgIGNvbnN0IGVudGl0eVVJRHMgPSBuZXcgSW50MzJBcnJheShpbnN0YW5jZU51bSk7XG4gICAgbGV0IGhhc1NrZWxldGFsSW5zdGFuY2UgPSBmYWxzZTtcbiAgICBsZXQgaGFzQmxlbmRTaGFwZUluc3RhbmNlID0gZmFsc2U7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbnN0YW5jZU51bTsgaSsrKSB7XG4gICAgICBlbnRpdHlVSURzW2ldID0gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXNbaV0uZW50aXR5VUlEO1xuICAgICAgZW50aXR5SW5mb1s0ICogaSArIDBdID0gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXNbaV0uZ2V0U2NlbmVHcmFwaCgpLmNvbXBvbmVudFNJRDtcbiAgICAgIGNvbnN0IHNrZWxldGFsID0gdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXNbaV0udHJ5VG9HZXRTa2VsZXRhbCgpO1xuICAgICAgaWYgKHNrZWxldGFsICE9IG51bGwpIHtcbiAgICAgICAgZW50aXR5SW5mb1s0ICogaSArIDFdID0gc2tlbGV0YWwuY29tcG9uZW50U0lEO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZW50aXR5SW5mb1s0ICogaSArIDFdID0gSU5WQUxJRF9JRDtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGJsZW5kU2hhcGUgPSB0aGlzLl9fYmVsb25nVG9FbnRpdGllc1tpXS50cnlUb0dldEJsZW5kU2hhcGUoKTtcbiAgICAgIGlmIChibGVuZFNoYXBlICE9IG51bGwpIHtcbiAgICAgICAgZW50aXR5SW5mb1s0ICogaSArIDJdID0gYmxlbmRTaGFwZS5jb21wb25lbnRTSUQ7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBlbnRpdHlJbmZvWzQgKiBpICsgMl0gPSBJTlZBTElEX0lEO1xuICAgICAgfVxuICAgICAgaGFzU2tlbGV0YWxJbnN0YW5jZSB8fD0gc2tlbGV0YWwgIT0gbnVsbDtcbiAgICAgIGhhc0JsZW5kU2hhcGVJbnN0YW5jZSB8fD0gYmxlbmRTaGFwZSAhPSBudWxsO1xuICAgIH1cbiAgICB0aGlzLl9faGFzSW5zdGFuY2VzID0gaW5zdGFuY2VOdW0gPiAwO1xuICAgIHRoaXMuX19oYXNTa2VsZXRhbEluc3RhbmNlID0gaGFzU2tlbGV0YWxJbnN0YW5jZTtcbiAgICB0aGlzLl9faGFzQmxlbmRTaGFwZUluc3RhbmNlID0gaGFzQmxlbmRTaGFwZUluc3RhbmNlO1xuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VzID0gdGhpcy5fX2dldFdlYkdMUmVzb3VyY2VzKCk7XG4gICAgaWYgKHdlYmdsUmVzb3VyY2VzPy5pc0luc3RhbmNlU2lkVGV4dHVyZU1vZGUoKSkge1xuICAgICAgLy8gVGhlIGluc3RhbmNlIGlkZW50aXRpZXMgbGl2ZSBpbiB0aGUgZW5naW5lLXdpZGUgU0lEIHRhYmxlIGluc3RlYWQgb2YgYSBwZXItbWVzaCBWQk8uXG4gICAgICB0aGlzLl9fdmFyaWF0aW9uVkJPVWlkID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgICB0aGlzLl9fdmFyaWF0aW9uRW50aXR5SW5mbyA9IGVudGl0eUluZm87XG4gICAgICB0aGlzLl9fdmFyaWF0aW9uRW50aXR5VUlEcyA9IGVudGl0eVVJRHM7XG4gICAgICB3ZWJnbFJlc291cmNlcy5vblZhcmlhdGlvbkRhdGFVcGRhdGVkKHVuZGVmaW5lZCwgaW5zdGFuY2VOdW0pO1xuICAgICAgdGhpcy5fX2lzVmFyaWF0aW9uRGF0YURpcnR5ID0gZmFsc2U7XG4gICAgICB3ZWJnbFJlc291cmNlcy5lbnN1cmVJbnN0YW5jZVNpZEJhc2UoKTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cblxuICAgIHRoaXMuX192YXJpYXRpb25WQk9VaWQgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVWZXJ0ZXhCdWZmZXJGcm9tVHlwZWRBcnJheShlbnRpdHlJbmZvKTtcbiAgICB0aGlzLl9fdmFyaWF0aW9uRW50aXR5SW5mbyA9IGVudGl0eUluZm87XG4gICAgdGhpcy5fX3ZhcmlhdGlvbkVudGl0eVVJRHMgPSBlbnRpdHlVSURzO1xuICAgIHdlYmdsUmVzb3VyY2VzPy5vblZhcmlhdGlvbkRhdGFVcGRhdGVkKGVudGl0eUluZm8sIGluc3RhbmNlTnVtKTtcbiAgICB0aGlzLl9faXNWYXJpYXRpb25EYXRhRGlydHkgPSBmYWxzZTtcblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLy8vXG4gIC8vLyBQdWJsaWMgV2ViR0wtcmVsYXRlZCBNZXRob2RzXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBEZWxldGVzIHRoZSB2YXJpYXRpb24gVkJPIChWZXJ0ZXggQnVmZmVyIE9iamVjdCkuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdXBkYXRlZCwgZmFsc2UgaWYgbm90IGNoYW5nZWQgKG5vdCBkaXJ0eSlcbiAgICogQGludGVybmFsXG4gICAqL1xuICBkZWxldGVWYXJpYXRpb25WQk8oKTogYm9vbGVhbiB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGlmICh0aGlzLl9fdmFyaWF0aW9uVkJPVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVmVydGV4QnVmZmVyKHRoaXMuX192YXJpYXRpb25WQk9VaWQpO1xuICAgICAgdGhpcy5fX3ZhcmlhdGlvblZCT1VpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgICAgdGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm8gPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fdmFyaWF0aW9uRW50aXR5VUlEcyA9IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX193ZWJnbFJlc291cmNlcz8ub25WYXJpYXRpb25WQk9EZWxldGVkKCk7XG5cbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgVkFPIChWZXJ0ZXggQXJyYXkgT2JqZWN0KSBmb3IgYWxsIHByaW1pdGl2ZXMgaW4gdGhpcyBtZXNoLlxuICAgKi9cbiAgcHVibGljIHVwZGF0ZVZBTygpOiB2b2lkIHtcbiAgICB0aGlzLl9fZ2V0V2ViR0xSZXNvdXJjZXMoKT8udXBkYXRlVkFPKCk7XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlcyBhbGwgVkFPIChWZXJ0ZXggQXJyYXkgT2JqZWN0KSByZXNvdXJjZXMgZm9yIHRoaXMgbWVzaC5cbiAgICogR3JvdXAgVkFPcyBhcmUgb3duZWQgYnkgdGhlIE11bHRpRHJhd1JlcG9zaXRvcnkgYW5kIGFyZSBza2lwcGVkLlxuICAgKi9cbiAgcHVibGljIGRlbGV0ZVZBTygpIHtcbiAgICB0aGlzLl9fd2ViZ2xSZXNvdXJjZXM/LmRlbGV0ZVZBTygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIHJheSBjYXN0aW5nIGFnYWluc3QgdGhpcyBtZXNoIHRvIGZpbmQgaW50ZXJzZWN0aW9uIHBvaW50cy5cbiAgICogQHBhcmFtIHNyY1BvaW50SW5Mb2NhbCAtIFRoZSByYXkgb3JpZ2luIHBvaW50IGluIGxvY2FsIHNwYWNlXG4gICAqIEBwYXJhbSBkaXJlY3Rpb25JbkxvY2FsIC0gVGhlIHJheSBkaXJlY3Rpb24gaW4gbG9jYWwgc3BhY2VcbiAgICogQHBhcmFtIGRvdFRocmVzaG9sZCAtIFRoZSBkb3QgcHJvZHVjdCB0aHJlc2hvbGQgZm9yIGJhY2stZmFjZSBjdWxsaW5nIChkZWZhdWx0OiAwKVxuICAgKiBAcmV0dXJucyBSYXkgY2FzdGluZyByZXN1bHQgd2l0aCBpbnRlcnNlY3Rpb24gaW5mb3JtYXRpb25cbiAgICovXG4gIHB1YmxpYyBjYXN0UmF5KHNyY1BvaW50SW5Mb2NhbDogSVZlY3RvcjMsIGRpcmVjdGlvbkluTG9jYWw6IElWZWN0b3IzLCBkb3RUaHJlc2hvbGQgPSAwKTogUmF5Y2FzdFJlc3VsdEV4MSB7XG4gICAgbGV0IGZpbmFsU2hvcnRlc3RJbnRlcnNlY3RlZFBvc1ZlYzM6IElWZWN0b3IzIHwgdW5kZWZpbmVkO1xuICAgIGxldCBmaW5hbFNob3J0ZXN0VCA9IE51bWJlci5NQVhfVkFMVUU7XG4gICAgbGV0IHUgPSAwO1xuICAgIGxldCB2ID0gMDtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLl9fcHJpbWl0aXZlcykge1xuICAgICAgY29uc3QgcmVzdWx0ID0gcHJpbWl0aXZlLmNhc3RSYXkoXG4gICAgICAgIHNyY1BvaW50SW5Mb2NhbCxcbiAgICAgICAgZGlyZWN0aW9uSW5Mb2NhbCxcbiAgICAgICAgdHJ1ZSxcbiAgICAgICAgdHJ1ZSxcbiAgICAgICAgZG90VGhyZXNob2xkLFxuICAgICAgICB0aGlzLl9faGFzRmFjZU5vcm1hbFxuICAgICAgKTtcbiAgICAgIGlmIChJcy5kZWZpbmVkKHJlc3VsdC5kYXRhKSAmJiByZXN1bHQuZGF0YT8udCA8IGZpbmFsU2hvcnRlc3RUKSB7XG4gICAgICAgIGZpbmFsU2hvcnRlc3RUID0gcmVzdWx0LmRhdGEudDtcbiAgICAgICAgZmluYWxTaG9ydGVzdEludGVyc2VjdGVkUG9zVmVjMyA9IHJlc3VsdC5kYXRhLnBvc2l0aW9uITtcbiAgICAgICAgdSA9IHJlc3VsdC5kYXRhLnU7XG4gICAgICAgIHYgPSByZXN1bHQuZGF0YS52O1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChJcy5kZWZpbmVkKGZpbmFsU2hvcnRlc3RJbnRlcnNlY3RlZFBvc1ZlYzMpKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByZXN1bHQ6IHRydWUsXG4gICAgICAgIGRhdGE6IHtcbiAgICAgICAgICB0OiBmaW5hbFNob3J0ZXN0VCxcbiAgICAgICAgICB1LFxuICAgICAgICAgIHYsXG4gICAgICAgICAgcG9zaXRpb246IGZpbmFsU2hvcnRlc3RJbnRlcnNlY3RlZFBvc1ZlYzMsXG4gICAgICAgIH0sXG4gICAgICB9O1xuICAgIH1cbiAgICByZXR1cm4ge1xuICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICB9O1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gQWNjZXNzb3JzXG4gIC8vL1xuICAvLy9cblxuICAvKipcbiAgICogR2V0cyB0aGUgYXJyYXkgb2YgcHJpbWl0aXZlcyBpbiB0aGlzIG1lc2guXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIHByaW1pdGl2ZXNcbiAgICovXG4gIGdldCBwcmltaXRpdmVzKCkge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB1bmlxdWUgaWRlbnRpZmllciBmb3IgdGhpcyBtZXNoLlxuICAgKiBAcmV0dXJucyBUaGUgbWVzaCBVSURcbiAgICovXG4gIGdldCBtZXNoVUlEKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWVzaFVJRDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2YXJpYXRpb24gVkJPIFVJRCBmb3IgaW50ZXJuYWwgdXNlLlxuICAgKiBAcmV0dXJucyBUaGUgdmFyaWF0aW9uIFZCTyByZXNvdXJjZSBoYW5kbGVcbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX3ZhcmlhdGlvblZCT1VpZCgpOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZhcmlhdGlvblZCT1VpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgaW5zdGFuY2UgdmFyaWF0aW9uIGRhdGEgb2YgdGhlIGluc3RhbmNlcywgYXMgd3JpdHRlbiB0byB0aGUgdmFyaWF0aW9uIFZCTyBieSBgdXBkYXRlVmFyaWF0aW9uVkJPYDpcbiAgICogYFtzY2VuZUdyYXBoU0lELCBza2VsZXRhbFNJRCwgYmxlbmRTaGFwZVNJRCwgMF1gIHBlciBpbnN0YW5jZSwgaW4gdGhlIG9yZGVyIG9mIGBtZXNoRW50aXRpZXNJbm5lcmAuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF92YXJpYXRpb25FbnRpdHlJbmZvKCk6IFVpbnQzMkFycmF5IHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZhcmlhdGlvbkVudGl0eUluZm87XG4gIH1cblxuICAvKipcbiAgICogRW50aXR5VUlEcyBvZiB0aGUgaW5zdGFuY2VzIGluIGBfdmFyaWF0aW9uRW50aXR5SW5mb2AsIGluIHRoZSBzYW1lIG9yZGVyLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfdmFyaWF0aW9uRW50aXR5VUlEcygpOiBJbnQzMkFycmF5IHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZhcmlhdGlvbkVudGl0eVVJRHM7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgaW5zdGFuY2VzIG9mIHRoaXMgbWVzaCBjYW4gYmUgY3VsbGVkIG9uIHRoZSBHUFUgKFdlYkdQVSBHUFUgY3VsbGluZykuXG4gICAqIFRoZSBib3VuZGluZyBib3hlcyBvZiB0aGUgZGVmb3JtZWQgaW5zdGFuY2VzIChza2lubmluZywgYmxlbmQgc2hhcGVzKSBkZXBlbmQgb24gdGhlIGRlZm9ybWF0aW9uOiB0aGV5IGFyZSBjdWxsZWQgb25cbiAgICogdGhlIEdQVSBvbmx5IHdoZW4gdGhlaXIgdmVydGljZXMgYXJlIGRlZm9ybWVkIGJ5IHRoZSBjb21wdXRlIHNoYWRlciAoYENvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWRgIGFuZFxuICAgKiBgX2lzQ29tcHV0ZURlZm9ybWFibGVgKSwgd2hpY2ggY29tcHV0ZXMgdGhlaXIgYm91bmRpbmcgYm94ZXMuIE90aGVyd2lzZSB0aGV5IGFyZSBjdWxsZWQgb24gdGhlIENQVS5cbiAgICogVXBkYXRlZCBieSBgdXBkYXRlVmFyaWF0aW9uVkJPYC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX2lzR3B1Q3VsbGFibGUoKTogYm9vbGVhbiB7XG4gICAgaWYgKCF0aGlzLl9faGFzSW5zdGFuY2VzKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmICghdGhpcy5fbmVlZHNDb21wdXRlRGVmb3JtYXRpb24pIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2VuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkICYmIHRoaXMuX2lzQ29tcHV0ZURlZm9ybWFibGU7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgdmVydGljZXMgb2YgdGhlIGluc3RhbmNlcyBhcmUgZGVmb3JtZWQgd2hlbiBkcmF3bjogYW4gaW5zdGFuY2UgaGFzIGEgc2tlbGV0YWwgY29tcG9uZW50LCBvciBhIGJsZW5kXG4gICAqIHNoYXBlIGNvbXBvbmVudCB3aGlsZSBhIHByaW1pdGl2ZSBoYXMgbW9ycGggdGFyZ2V0cy4gVXBkYXRlZCBieSBgdXBkYXRlVmFyaWF0aW9uVkJPYC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX25lZWRzQ29tcHV0ZURlZm9ybWF0aW9uKCk6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLl9faGFzU2tlbGV0YWxJbnN0YW5jZSkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIGlmICghdGhpcy5fX2hhc0JsZW5kU2hhcGVJbnN0YW5jZSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuX19wcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBpZiAodGhpcy5fX3ByaW1pdGl2ZXNbaV0udGFyZ2V0cy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgY29tcHV0ZSBzaGFkZXIgb2YgdGhlIFdlYkdQVSBHUFUgY3VsbGluZyBjYW4gZGVmb3JtIHRoZSB2ZXJ0aWNlcyBvZiB0aGlzIG1lc2ggbGlrZSB0aGUgdmVydGV4IHNoYWRlcnNcbiAgICogZG8gKHByb2Nlc3NHZW9tZXRyeSk6IGV2ZXJ5IHByaW1pdGl2ZSBoYXMgYSBQT1NJVElPTiBhdHRyaWJ1dGUsIHBsdXMgSk9JTlRTXzAgYW5kIFdFSUdIVFNfMCB3aGVuIGFuIGluc3RhbmNlIGlzXG4gICAqIHNraW5uZWQsIGFuZCBldmVyeSBtb3JwaCB0YXJnZXQgaGFzIGEgUE9TSVRJT04gYXR0cmlidXRlLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfaXNDb21wdXRlRGVmb3JtYWJsZSgpOiBib29sZWFuIHtcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fY29tcHV0ZURlZm9ybWFibGVQcmltaXRpdmVDb3VudCA9PT0gdGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoICYmXG4gICAgICB0aGlzLl9fY29tcHV0ZURlZm9ybWFibGVQb3NpdGlvblVwZGF0ZUNvdW50ID09PSB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCAmJlxuICAgICAgdGhpcy5fX2NvbXB1dGVEZWZvcm1hYmxlSGFzU2tlbGV0YWwgPT09IHRoaXMuX19oYXNTa2VsZXRhbEluc3RhbmNlXG4gICAgKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2lzQ29tcHV0ZURlZm9ybWFibGU7XG4gICAgfVxuICAgIHRoaXMuX19jb21wdXRlRGVmb3JtYWJsZVByaW1pdGl2ZUNvdW50ID0gdGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoO1xuICAgIHRoaXMuX19jb21wdXRlRGVmb3JtYWJsZVBvc2l0aW9uVXBkYXRlQ291bnQgPSB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudDtcbiAgICB0aGlzLl9fY29tcHV0ZURlZm9ybWFibGVIYXNTa2VsZXRhbCA9IHRoaXMuX19oYXNTa2VsZXRhbEluc3RhbmNlO1xuICAgIHRoaXMuX19pc0NvbXB1dGVEZWZvcm1hYmxlID0gdGhpcy5fX2NoZWNrQ29tcHV0ZURlZm9ybWFibGUoKTtcbiAgICByZXR1cm4gdGhpcy5fX2lzQ29tcHV0ZURlZm9ybWFibGU7XG4gIH1cblxuICBwcml2YXRlIF9fY2hlY2tDb21wdXRlRGVmb3JtYWJsZSgpOiBib29sZWFuIHtcbiAgICBpZiAodGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IGhhc0F0dHJpYnV0ZSA9IChzZW1hbnRpY3M6IHN0cmluZ1tdLCBuYW1lOiBzdHJpbmcpID0+IHNlbWFudGljcy5zb21lKHMgPT4gcy5zcGxpdCgnLicpWzBdID09PSBuYW1lKTtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLl9fcHJpbWl0aXZlcykge1xuICAgICAgY29uc3Qgc2VtYW50aWNzID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcztcbiAgICAgIGlmICghaGFzQXR0cmlidXRlKHNlbWFudGljcywgJ1BPU0lUSU9OJykpIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgfVxuICAgICAgaWYgKFxuICAgICAgICB0aGlzLl9faGFzU2tlbGV0YWxJbnN0YW5jZSAmJlxuICAgICAgICAoIWhhc0F0dHJpYnV0ZShzZW1hbnRpY3MsICdKT0lOVFNfMCcpIHx8ICFoYXNBdHRyaWJ1dGUoc2VtYW50aWNzLCAnV0VJR0hUU18wJykpXG4gICAgICApIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgfVxuICAgICAgZm9yIChjb25zdCB0YXJnZXQgb2YgcHJpbWl0aXZlLnRhcmdldHMpIHtcbiAgICAgICAgbGV0IGhhc1Bvc2l0aW9uID0gZmFsc2U7XG4gICAgICAgIGZvciAoY29uc3Qgc2VtYW50aWMgb2YgdGFyZ2V0LmtleXMoKSkge1xuICAgICAgICAgIGlmIChzZW1hbnRpYy5zcGxpdCgnLicpWzBdID09PSAnUE9TSVRJT04nKSB7XG4gICAgICAgICAgICBoYXNQb3NpdGlvbiA9IHRydWU7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGlmICghaGFzUG9zaXRpb24pIHtcbiAgICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogQ2FsbGVkIHdoZW4gcHJpbWl0aXZlIHBvc2l0aW9uIGRhdGEgaXMgdXBkYXRlZC5cbiAgICogVXBkYXRlcyB0aGUgcG9zaXRpb24gdXBkYXRlIGNvdW50ZXIgYW5kIG1vdmVzIHJlbGF0ZWQgZW50aXRpZXMgdG8gTG9hZCBzdGFnZS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfb25QcmltaXRpdmVQb3NpdGlvblVwZGF0ZWQoKSB7XG4gICAgdGhpcy5fX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQrKztcbiAgICBNZXNoLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uKys7XG4gICAgZm9yIChjb25zdCBlbnRpdHkgb2YgdGhpcy5fX2JlbG9uZ1RvRW50aXRpZXMpIHtcbiAgICAgIC8vIFRoZSB2ZXJ0ZXggZGF0YSBoYXMgdG8gYmUgcmVjcmVhdGVkIGluIHRoZSBMb2FkIHN0YWdlLiBtYXJrTmVlZHNMb2FkIGFsc28ga2VlcHMgdGhlXG4gICAgICAvLyBzdGFnZSBydW5uaW5nIHdoaWxlIHRoZSBzY2VuZSBpcyBvdGhlcndpc2Ugc3RhdGljLlxuICAgICAgZW50aXR5LmdldE1lc2hSZW5kZXJlcigpLm1hcmtOZWVkc0xvYWQoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcHJpbWl0aXZlIHBvc2l0aW9uIHVwZGF0ZSBjb3VudC5cbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiB0aW1lcyBwcmltaXRpdmUgcG9zaXRpb25zIGhhdmUgYmVlbiB1cGRhdGVkXG4gICAqL1xuICBnZXQgcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBBQUJCIGluIGxvY2FsIHNwYWNlLlxuICAgKi9cbiAgZ2V0IEFBQkIoKTogQUFCQiB7XG4gICAgaWYgKHRoaXMuX19wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50ICE9PSB0aGlzLl9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb25Gb3JBQUJCKSB7XG4gICAgICB0aGlzLl9fbG9jYWxBQUJCLmluaXRpYWxpemUoKTtcbiAgICAgIHRoaXMuX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbkZvckFBQkIgPSB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudDtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2xvY2FsQUFCQi5pc1ZhbmlsbGEoKSkge1xuICAgICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgdGhpcy5fX3ByaW1pdGl2ZXMpIHtcbiAgICAgICAgdGhpcy5fX2xvY2FsQUFCQi5tZXJnZUFBQkIocHJpbWl0aXZlLkFBQkIpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB0aGlzLl9fbG9jYWxBQUJCO1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLyBGcmllbmQgTWVtYmVyc1xuICAvLy9cbiAgLy8vXG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gUHJpdmF0ZSBNZW1iZXJzXG4gIC8vL1xuICAvLy9cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyBtb3JwaCB0YXJnZXQgcHJpbWl0aXZlcyBieSBibGVuZGluZyB2ZXJ0ZXggYXR0cmlidXRlcy5cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jYWxjTW9ycGhQcmltaXRpdmVzKCkge1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5fX3ByaW1pdGl2ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG1vcnBoUHJpbWl0aXZlID0gdGhpcy5fX21vcnBoUHJpbWl0aXZlc1tpXTtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHRoaXMuX19wcmltaXRpdmVzW2ldO1xuICAgICAgY29uc3QgdGFyZ2V0MEF0dHJpYnV0ZXMgPSBwcmltaXRpdmUudGFyZ2V0c1swXTtcbiAgICAgIHRhcmdldDBBdHRyaWJ1dGVzLmZvckVhY2goKF9hY2Nlc3Nvciwgc2VtYW50aWMpID0+IHtcbiAgICAgICAgY29uc3QgbW9ycGhBY2Nlc3NvciA9IG1vcnBoUHJpbWl0aXZlLmdldEF0dHJpYnV0ZShzZW1hbnRpYykhO1xuICAgICAgICBjb25zdCBlbGVtZW50Q291bnQgPSBtb3JwaEFjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBlbGVtZW50Q291bnQ7IGorKykge1xuICAgICAgICAgIG1vcnBoQWNjZXNzb3Iuc2V0RWxlbWVudEZyb21TYW1lQ29tcG9zaXRpb25BY2Nlc3NvcihqLCBwcmltaXRpdmUuZ2V0QXR0cmlidXRlKHNlbWFudGljKSEpO1xuICAgICAgICB9XG4gICAgICB9KTtcblxuICAgICAgLy8gcHJpbWl0aXZlLnRhcmdldHMuZm9yRWFjaCgodGFyZ2V0QXR0cmlidXRlcywgayk9PntcbiAgICAgIC8vICAgdGFyZ2V0QXR0cmlidXRlcy5mb3JFYWNoKChhY2Nlc3Nvciwgc2VtYW50aWMpID0+IHtcbiAgICAgIC8vICAgICBjb25zdCBtb3JwaEFjY2Vzc29yID0gbW9ycGhQcmltaXRpdmUuZ2V0QXR0cmlidXRlKHNlbWFudGljKSE7XG4gICAgICAvLyAgICAgY29uc3QgZWxlbWVudENvdW50ID0gbW9ycGhBY2Nlc3Nvci5lbGVtZW50Q291bnQ7XG4gICAgICAvLyAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBlbGVtZW50Q291bnQ7IGorKykge1xuICAgICAgLy8gICAgICAgbW9ycGhBY2Nlc3Nvci5hZGRFbGVtZW50RnJvbVNhbWVDb21wb3NpdGlvbkFjY2Vzc29yKGosIGFjY2Vzc29yLCB0aGlzLndlaWdodHNba10pO1xuICAgICAgLy8gICAgIH1cbiAgICAgIC8vICAgfSk7XG4gICAgICAvLyB9KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfY2FsY1RhbmdlbnRzKCkge1xuICAgIGlmICghdGhpcy5fX3VzZVByZUNhbGN1bGF0ZWRUYW5nZW50KCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgdGhpcy5fX3ByaW1pdGl2ZXMpIHtcbiAgICAgIGNvbnN0IHRhbmdlbnRJZHggPSBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzLmluZGV4T2YoVmVydGV4QXR0cmlidXRlLlRhbmdlbnQuWFlaKTtcbiAgICAgIGlmICh0YW5nZW50SWR4ICE9PSAtMSAmJiB0aGlzLnRhbmdlbnRDYWxjdWxhdGlvbk1vZGUgPT09IDIpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCB0ZXhjb29yZElkeCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MuaW5kZXhPZihWZXJ0ZXhBdHRyaWJ1dGUuVGV4Y29vcmQwLlhZKTtcbiAgICAgIGNvbnN0IG5vcm1hbElkeCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MuaW5kZXhPZihWZXJ0ZXhBdHRyaWJ1dGUuTm9ybWFsLlhZWik7XG4gICAgICBpZiAodGV4Y29vcmRJZHggIT09IC0xICYmIG5vcm1hbElkeCAhPT0gLTEpIHtcbiAgICAgICAgY29uc3QgcG9zaXRpb25JZHggPSBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzLmluZGV4T2YoVmVydGV4QXR0cmlidXRlLlBvc2l0aW9uLlhZWik7XG5cbiAgICAgICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbcG9zaXRpb25JZHhdO1xuICAgICAgICBjb25zdCB0ZXhjb29yZEFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1t0ZXhjb29yZElkeF07XG4gICAgICAgIGNvbnN0IG5vcm1hbEFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1tub3JtYWxJZHhdO1xuICAgICAgICBjb25zdCBpbmRpY2VzQWNjZXNzb3IgPSBwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yO1xuXG4gICAgICAgIGxldCBpbmNyZW1lbnROdW0gPSAzOyAvLyBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlc1xuICAgICAgICBpZiAoXG4gICAgICAgICAgcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUgPT09IFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVTdHJpcCB8fFxuICAgICAgICAgIHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlID09PSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlRmFuXG4gICAgICAgICkge1xuICAgICAgICAgIGluY3JlbWVudE51bSA9IDE7XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCB2ZXJ0ZXhOdW0gPSBwcmltaXRpdmUuZ2V0VmVydGV4Q291bnRBc0luZGljZXNCYXNlZCgpO1xuICAgICAgICBjb25zdCB0YW5nZW50QXR0cmlidXRlQnl0ZVNpemUgPSAocG9zaXRpb25BY2Nlc3Nvci5ieXRlTGVuZ3RoICogNCkgLyAzO1xuICAgICAgICBjb25zdCBidWZmZXIgPSB0aGlzLl9fZW5naW5lLm1lbW9yeU1hbmFnZXIuY3JlYXRlQnVmZmVyT25EZW1hbmQoXG4gICAgICAgICAgQnVmZmVyVXNlLkNQVUdlbmVyaWMsXG4gICAgICAgICAgdGFuZ2VudEF0dHJpYnV0ZUJ5dGVTaXplLFxuICAgICAgICAgIDRcbiAgICAgICAgKTtcbiAgICAgICAgY29uc3QgdGFuZ2VudEJ1ZmZlclZpZXcgPSBidWZmZXJcbiAgICAgICAgICAudGFrZUJ1ZmZlclZpZXcoe1xuICAgICAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogdGFuZ2VudEF0dHJpYnV0ZUJ5dGVTaXplLFxuICAgICAgICAgICAgYnl0ZVN0cmlkZTogMCxcbiAgICAgICAgICB9KVxuICAgICAgICAgIC51bndyYXBGb3JjZSgpO1xuICAgICAgICBjb25zdCB0YW5nZW50QWNjZXNzb3IgPSB0YW5nZW50QnVmZmVyVmlld1xuICAgICAgICAgIC50YWtlQWNjZXNzb3Ioe1xuICAgICAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjNCxcbiAgICAgICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgICAgICBjb3VudDogcG9zaXRpb25BY2Nlc3Nvci5lbGVtZW50Q291bnQsXG4gICAgICAgICAgfSlcbiAgICAgICAgICAudW53cmFwRm9yY2UoKTtcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB2ZXJ0ZXhOdW0gLSAyOyBpICs9IGluY3JlbWVudE51bSkge1xuICAgICAgICAgIGNvbnN0IHBvczAgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMoaSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgICAgY29uc3QgcG9zMSA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhpICsgMSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgICAgY29uc3QgcG9zMiA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhpICsgMiwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgICAgY29uc3QgdXYwID0gdGV4Y29vcmRBY2Nlc3Nvci5nZXRWZWMyKGksIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgICAgICAgIGNvbnN0IHV2MSA9IHRleGNvb3JkQWNjZXNzb3IuZ2V0VmVjMihpICsgMSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG4gICAgICAgICAgY29uc3QgdXYyID0gdGV4Y29vcmRBY2Nlc3Nvci5nZXRWZWMyKGkgKyAyLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcbiAgICAgICAgICBjb25zdCBub3JtMCA9IG5vcm1hbEFjY2Vzc29yLmdldFZlYzMoaSwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG5cbiAgICAgICAgICB0aGlzLl9fY2FsY1RhbmdlbnRGb3IzVmVydGljZXMoaSwgcG9zMCwgcG9zMSwgcG9zMiwgdXYwLCB1djEsIHV2Miwgbm9ybTAsIHRhbmdlbnRBY2Nlc3NvciwgaW5kaWNlc0FjY2Vzc29yKTtcbiAgICAgICAgfVxuICAgICAgICBwcmltaXRpdmUuc2V0VmVydGV4QXR0cmlidXRlKHRhbmdlbnRBY2Nlc3NvciwgVmVydGV4QXR0cmlidXRlLlRhbmdlbnQuWFlaKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyB0YW5nZW50IHZlY3RvcnMgZm9yIGEgdHJpYW5nbGUgY29uc2lzdGluZyBvZiAzIHZlcnRpY2VzLlxuICAgKiBAcGFyYW0gaSAtIFRoZSBzdGFydGluZyB2ZXJ0ZXggaW5kZXhcbiAgICogQHBhcmFtIHBvczAgLSBQb3NpdGlvbiBvZiB0aGUgZmlyc3QgdmVydGV4XG4gICAqIEBwYXJhbSBwb3MxIC0gUG9zaXRpb24gb2YgdGhlIHNlY29uZCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHBvczIgLSBQb3NpdGlvbiBvZiB0aGUgdGhpcmQgdmVydGV4XG4gICAqIEBwYXJhbSB1djAgLSBVViBjb29yZGluYXRlcyBvZiB0aGUgZmlyc3QgdmVydGV4XG4gICAqIEBwYXJhbSB1djEgLSBVViBjb29yZGluYXRlcyBvZiB0aGUgc2Vjb25kIHZlcnRleFxuICAgKiBAcGFyYW0gdXYyIC0gVVYgY29vcmRpbmF0ZXMgb2YgdGhlIHRoaXJkIHZlcnRleFxuICAgKiBAcGFyYW0gbm9ybTAgLSBOb3JtYWwgdmVjdG9yIG9mIHRoZSBmaXJzdCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHRhbmdlbnRBY2Nlc3NvciAtIEFjY2Vzc29yIGZvciB3cml0aW5nIHRhbmdlbnQgZGF0YVxuICAgKiBAcGFyYW0gaW5kaWNlc0FjY2Vzc29yIC0gT3B0aW9uYWwgaW5kaWNlcyBhY2Nlc3NvclxuICAgKiBAcHJpdmF0ZVxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19jYWxjVGFuZ2VudEZvcjNWZXJ0aWNlcyhcbiAgICBpOiBJbmRleCxcbiAgICBwb3MwOiBWZWN0b3IzLFxuICAgIHBvczE6IFZlY3RvcjMsXG4gICAgcG9zMjogVmVjdG9yMyxcbiAgICB1djA6IFZlY3RvcjIsXG4gICAgdXYxOiBWZWN0b3IyLFxuICAgIHV2MjogVmVjdG9yMixcbiAgICBub3JtMDogVmVjdG9yMyxcbiAgICB0YW5nZW50QWNjZXNzb3I6IEFjY2Vzc29yLFxuICAgIGluZGljZXNBY2Nlc3Nvcj86IEFjY2Vzc29yXG4gICkge1xuICAgIGNvbnN0IHRhbjBWZWMzID0gdGhpcy5fX2NhbGNUYW5nZW50UGVyVmVydGV4KHBvczAsIHBvczEsIHBvczIsIHV2MCwgdXYxLCB1djIsIG5vcm0wLCBNZXNoLl9fdG1wUmV0dXJuVmVjM18wKTtcbiAgICBjb25zdCB0YW4xVmVjMyA9IHRoaXMuX19jYWxjVGFuZ2VudFBlclZlcnRleChwb3MxLCBwb3MyLCBwb3MwLCB1djEsIHV2MiwgdXYwLCBub3JtMCwgTWVzaC5fX3RtcFJldHVyblZlYzNfMSk7XG4gICAgY29uc3QgdGFuMlZlYzMgPSB0aGlzLl9fY2FsY1RhbmdlbnRQZXJWZXJ0ZXgocG9zMiwgcG9zMCwgcG9zMSwgdXYyLCB1djAsIHV2MSwgbm9ybTAsIE1lc2guX190bXBSZXR1cm5WZWMzXzIpO1xuXG4gICAgdGFuZ2VudEFjY2Vzc29yLnNldFZlYzQoaSwgdGFuMFZlYzMueCwgdGFuMFZlYzMueSwgdGFuMFZlYzMueiwgMSwge1xuICAgICAgaW5kaWNlc0FjY2Vzc29yLFxuICAgIH0pO1xuICAgIHRhbmdlbnRBY2Nlc3Nvci5zZXRWZWM0KGkgKyAxLCB0YW4xVmVjMy54LCB0YW4xVmVjMy55LCB0YW4xVmVjMy56LCAxLCB7XG4gICAgICBpbmRpY2VzQWNjZXNzb3IsXG4gICAgfSk7XG4gICAgdGFuZ2VudEFjY2Vzc29yLnNldFZlYzQoaSArIDIsIHRhbjJWZWMzLngsIHRhbjJWZWMzLnksIHRhbjJWZWMzLnosIDEsIHtcbiAgICAgIGluZGljZXNBY2Nlc3NvcixcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIHRoZSB0YW5nZW50IHZlY3RvciBmb3IgYSBzaW5nbGUgdmVydGV4LlxuICAgKiBAcGFyYW0gcG9zMFZlYzMgLSBQb3NpdGlvbiBvZiB0aGUgdGFyZ2V0IHZlcnRleFxuICAgKiBAcGFyYW0gcG9zMVZlYzMgLSBQb3NpdGlvbiBvZiB0aGUgc2Vjb25kIHZlcnRleFxuICAgKiBAcGFyYW0gcG9zMlZlYzMgLSBQb3NpdGlvbiBvZiB0aGUgdGhpcmQgdmVydGV4XG4gICAqIEBwYXJhbSB1djBWZWMyIC0gVVYgY29vcmRpbmF0ZXMgb2YgdGhlIHRhcmdldCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHV2MVZlYzIgLSBVViBjb29yZGluYXRlcyBvZiB0aGUgc2Vjb25kIHZlcnRleFxuICAgKiBAcGFyYW0gdXYyVmVjMiAtIFVWIGNvb3JkaW5hdGVzIG9mIHRoZSB0aGlyZCB2ZXJ0ZXhcbiAgICogQHBhcmFtIG5vcm0wVmVjMyAtIE5vcm1hbCB2ZWN0b3Igb2YgdGhlIHRhcmdldCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHJldHVyblZlYzMgLSBNdXRhYmxlIHZlY3RvciB0byBzdG9yZSB0aGUgcmVzdWx0XG4gICAqIEByZXR1cm5zIFRoZSBjYWxjdWxhdGVkIHRhbmdlbnQgdmVjdG9yXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fY2FsY1RhbmdlbnRQZXJWZXJ0ZXgoXG4gICAgcG9zMFZlYzM6IFZlY3RvcjMsXG4gICAgcG9zMVZlYzM6IFZlY3RvcjMsXG4gICAgcG9zMlZlYzM6IFZlY3RvcjMsXG4gICAgdXYwVmVjMjogVmVjdG9yMixcbiAgICB1djFWZWMyOiBWZWN0b3IyLFxuICAgIHV2MlZlYzI6IFZlY3RvcjIsXG4gICAgbm9ybTBWZWMzOiBWZWN0b3IzLFxuICAgIHJldHVyblZlYzM6IE11dGFibGVWZWN0b3IzXG4gICkge1xuICAgIGNvbnN0IGNwMCA9IFtcbiAgICAgIE1lc2guX190bXBWZWMzXzAuc2V0Q29tcG9uZW50cyhwb3MwVmVjMy54LCB1djBWZWMyLngsIHV2MFZlYzIueSksXG4gICAgICBNZXNoLl9fdG1wVmVjM18xLnNldENvbXBvbmVudHMocG9zMFZlYzMueSwgdXYwVmVjMi54LCB1djBWZWMyLnkpLFxuICAgICAgTWVzaC5fX3RtcFZlYzNfMi5zZXRDb21wb25lbnRzKHBvczBWZWMzLnosIHV2MFZlYzIueCwgdXYwVmVjMi55KSxcbiAgICBdO1xuXG4gICAgY29uc3QgY3AxID0gW1xuICAgICAgTWVzaC5fX3RtcFZlYzNfMy5zZXRDb21wb25lbnRzKHBvczFWZWMzLngsIHV2MVZlYzIueCwgdXYxVmVjMi55KSxcbiAgICAgIE1lc2guX190bXBWZWMzXzQuc2V0Q29tcG9uZW50cyhwb3MxVmVjMy55LCB1djFWZWMyLngsIHV2MVZlYzIueSksXG4gICAgICBNZXNoLl9fdG1wVmVjM181LnNldENvbXBvbmVudHMocG9zMVZlYzMueiwgdXYxVmVjMi54LCB1djFWZWMyLnkpLFxuICAgIF07XG5cbiAgICBjb25zdCBjcDIgPSBbXG4gICAgICBNZXNoLl9fdG1wVmVjM182LnNldENvbXBvbmVudHMocG9zMlZlYzMueCwgdXYyVmVjMi54LCB1djJWZWMyLnkpLFxuICAgICAgTWVzaC5fX3RtcFZlYzNfNy5zZXRDb21wb25lbnRzKHBvczJWZWMzLnksIHV2MlZlYzIueCwgdXYyVmVjMi55KSxcbiAgICAgIE1lc2guX190bXBWZWMzXzguc2V0Q29tcG9uZW50cyhwb3MyVmVjMy56LCB1djJWZWMyLngsIHV2MlZlYzIueSksXG4gICAgXTtcblxuICAgIGNvbnN0IHUgPSBbXTtcbiAgICBjb25zdCB2ID0gW107XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IDM7IGkrKykge1xuICAgICAgY29uc3QgdjEgPSBNdXRhYmxlVmVjdG9yMy5zdWJ0cmFjdFRvKGNwMVtpXSwgY3AwW2ldLCBNZXNoLl9fdG1wVmVjM185KTtcbiAgICAgIGNvbnN0IHYyID0gTXV0YWJsZVZlY3RvcjMuc3VidHJhY3RUbyhjcDJbaV0sIGNwMVtpXSwgTWVzaC5fX3RtcFZlYzNfMTApO1xuICAgICAgY29uc3QgYWJjID0gTXV0YWJsZVZlY3RvcjMuY3Jvc3NUbyh2MSwgdjIsIE1lc2guX190bXBWZWMzXzExKTtcblxuICAgICAgY29uc3QgdmFsaWRhdGUgPSBNYXRoLmFicyhhYmMueCkgPCBOdW1iZXIuRVBTSUxPTjtcbiAgICAgIGlmICh2YWxpZGF0ZSkge1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC5hc3NlcnQodmFsaWRhdGUsICdQb2x5Z29ucyBvciBwb2x5Z29ucyBvbiBVViBhcmUgZGVnZW5lcmF0ZSEnKTtcbiAgICAgICAgcmV0dXJuIFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMCwgMCwgMF0pO1xuICAgICAgfVxuXG4gICAgICB1W2ldID0gLWFiYy55IC8gYWJjLng7XG4gICAgICB2W2ldID0gLWFiYy56IC8gYWJjLng7XG4gICAgfVxuXG4gICAgaWYgKHVbMF0gKiB1WzBdICsgdVsxXSAqIHVbMV0gKyB1WzJdICogdVsyXSA8IE51bWJlci5FUFNJTE9OKSB7XG4gICAgICBNdXRhYmxlVmVjdG9yMy5jcm9zc1RvKG5vcm0wVmVjMywgcG9zMVZlYzMsIHJldHVyblZlYzMpO1xuICAgICAgcmV0dXJuIHJldHVyblZlYzMubm9ybWFsaXplKCkgYXMgVmVjdG9yMztcbiAgICB9XG5cbiAgICByZXR1cm4gcmV0dXJuVmVjMy5zZXRDb21wb25lbnRzKHVbMF0sIHVbMV0sIHVbMl0pLm5vcm1hbGl6ZSgpIGFzIFZlY3RvcjM7XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB3aGV0aGVyIHRvIHVzZSBwcmUtY2FsY3VsYXRlZCB0YW5nZW50IHZlY3RvcnMgYmFzZWQgb24gdGhlIHRhbmdlbnQgY2FsY3VsYXRpb24gbW9kZS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0YW5nZW50IHZlY3RvcnMgc2hvdWxkIGJlIHByZS1jYWxjdWxhdGVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX191c2VQcmVDYWxjdWxhdGVkVGFuZ2VudCgpIHtcbiAgICBpZiAodGhpcy50YW5nZW50Q2FsY3VsYXRpb25Nb2RlID09PSAwIHx8IHRoaXMudGFuZ2VudENhbGN1bGF0aW9uTW9kZSA9PT0gMSB8fCB0aGlzLnRhbmdlbnRDYWxjdWxhdGlvbk1vZGUgPT09IDMpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyBiYXJ5Y2VudHJpYyBjb29yZGluYXRlcyBmb3IgYWxsIHByaW1pdGl2ZXMgaW4gdGhpcyBtZXNoLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jYWxjQmFyeUNlbnRyaWNDb29yZCgpIHtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLl9fcHJpbWl0aXZlcykge1xuICAgICAgY29uc3QgYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yID0gcHJpbWl0aXZlLmdldEF0dHJpYnV0ZShWZXJ0ZXhBdHRyaWJ1dGUuQmFyeUNlbnRyaWNDb29yZC5YWVopO1xuICAgICAgaWYgKGJhcnlDZW50cmljQ29vcmRBY2Nlc3NvciAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uSWR4ID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcy5pbmRleE9mKFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopO1xuICAgICAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1twb3NpdGlvbklkeF07XG4gICAgICAgIGNvbnN0IHZlcnRleE51bSA9IHBvc2l0aW9uQWNjZXNzb3IuZWxlbWVudENvdW50O1xuICAgICAgICBjb25zdCBudW0gPSB2ZXJ0ZXhOdW07XG4gICAgICAgIGZvciAobGV0IHZlcl9pID0gMDsgdmVyX2kgPCBudW07IHZlcl9pKyspIHtcbiAgICAgICAgICBjb25zdCB2ZWM0ID0gYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yLmdldFZlYzQodmVyX2ksIHt9KTtcbiAgICAgICAgICBiYXJ5Q2VudHJpY0Nvb3JkQWNjZXNzb3Iuc2V0VmVjNChcbiAgICAgICAgICAgIHZlcl9pLFxuICAgICAgICAgICAgdmVyX2kgJSAzID09PSAwID8gMSA6IDAsIC8vIDEgMCAwICAxIDAgMCAgMSAwIDAsXG4gICAgICAgICAgICB2ZXJfaSAlIDMgPT09IDEgPyAxIDogMCwgLy8gMCAxIDAgIDAgMSAwICAwIDEgMCxcbiAgICAgICAgICAgIHZlcl9pICUgMyA9PT0gMiA/IDEgOiAwLCAvLyAwIDAgMSAgMCAwIDEgIDAgMCAxLFxuICAgICAgICAgICAgdmVjNC53LFxuICAgICAgICAgICAge31cbiAgICAgICAgICApO1xuICAgICAgICB9XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCBwb3NpdGlvbklkeCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MuaW5kZXhPZihWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaKTtcbiAgICAgICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbcG9zaXRpb25JZHhdO1xuICAgICAgICBjb25zdCB2ZXJ0ZXhOdW0gPSBwb3NpdGlvbkFjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICAgICAgY29uc3QgbnVtID0gdmVydGV4TnVtO1xuXG4gICAgICAgIGNvbnN0IGJhcnlDZW50cmljQ29vcmRBdHRyaWJ1dGVCeXRlU2l6ZSA9IG51bSAqIDQgLyogdmVjNCAqLyAqIDQ7IC8qIGJ5dGVzICovXG4gICAgICAgIGNvbnN0IGJ1ZmZlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlci5jcmVhdGVCdWZmZXJPbkRlbWFuZChcbiAgICAgICAgICBCdWZmZXJVc2UuQ1BVR2VuZXJpYyxcbiAgICAgICAgICBiYXJ5Q2VudHJpY0Nvb3JkQXR0cmlidXRlQnl0ZVNpemUsXG4gICAgICAgICAgNFxuICAgICAgICApO1xuICAgICAgICBjb25zdCBiYXJ5Q2VudHJpY0Nvb3JkQnVmZmVyVmlldyA9IGJ1ZmZlclxuICAgICAgICAgIC50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgICAgICBieXRlTGVuZ3RoVG9OZWVkOiBiYXJ5Q2VudHJpY0Nvb3JkQXR0cmlidXRlQnl0ZVNpemUsXG4gICAgICAgICAgICBieXRlU3RyaWRlOiAwLFxuICAgICAgICAgIH0pXG4gICAgICAgICAgLnVud3JhcEZvcmNlKCk7XG4gICAgICAgIGNvbnN0IGJhcnlDZW50cmljQ29vcmRBY2Nlc3NvciA9IGJhcnlDZW50cmljQ29vcmRCdWZmZXJWaWV3XG4gICAgICAgICAgLnRha2VBY2Nlc3Nvcih7XG4gICAgICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWM0LFxuICAgICAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgICAgIGNvdW50OiBudW0sXG4gICAgICAgICAgfSlcbiAgICAgICAgICAudW53cmFwRm9yY2UoKTtcblxuICAgICAgICBmb3IgKGxldCB2ZXJfaSA9IDA7IHZlcl9pIDwgbnVtOyB2ZXJfaSsrKSB7XG4gICAgICAgICAgYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yLnNldFZlYzQoXG4gICAgICAgICAgICB2ZXJfaSxcbiAgICAgICAgICAgIHZlcl9pICUgMyA9PT0gMCA/IDEgOiAwLCAvLyAxIDAgMCAgMSAwIDAgIDEgMCAwLFxuICAgICAgICAgICAgdmVyX2kgJSAzID09PSAxID8gMSA6IDAsIC8vIDAgMSAwICAwIDEgMCAgMCAxIDAsXG4gICAgICAgICAgICB2ZXJfaSAlIDMgPT09IDIgPyAxIDogMCwgLy8gMCAwIDEgIDAgMCAxICAwIDAgMSxcbiAgICAgICAgICAgIHZlcl9pLFxuICAgICAgICAgICAge31cbiAgICAgICAgICApO1xuICAgICAgICB9XG4gICAgICAgIHByaW1pdGl2ZS5zZXRWZXJ0ZXhBdHRyaWJ1dGUoYmFyeUNlbnRyaWNDb29yZEFjY2Vzc29yLCBWZXJ0ZXhBdHRyaWJ1dGUuQmFyeUNlbnRyaWNDb29yZC5YWVopO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIGZhY2Ugbm9ybWFscyBmb3IgcHJpbWl0aXZlcyB0aGF0IGRvbid0IGhhdmUgbm9ybWFsIGF0dHJpYnV0ZXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2NhbGNGYWNlTm9ybWFsc0lmTm9uTm9ybWFsKCkge1xuICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIHRoaXMuX19wcmltaXRpdmVzKSB7XG4gICAgICBjb25zdCBub3JtYWxJZHggPSBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzLmluZGV4T2YoVmVydGV4QXR0cmlidXRlLk5vcm1hbC5YWVopO1xuICAgICAgaWYgKG5vcm1hbElkeCAhPT0gLTEpIHtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuXG4gICAgICB0aGlzLl9faGFzRmFjZU5vcm1hbCA9IHRydWU7XG5cbiAgICAgIGNvbnN0IHBvc2l0aW9uSWR4ID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcy5pbmRleE9mKFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopO1xuICAgICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbcG9zaXRpb25JZHhdO1xuICAgICAgY29uc3QgaW5kaWNlc0FjY2Vzc29yID0gcHJpbWl0aXZlLmluZGljZXNBY2Nlc3NvcjtcblxuICAgICAgbGV0IGluY3JlbWVudE51bSA9IDM7IC8vIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVzXG4gICAgICBpZiAoXG4gICAgICAgIHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlID09PSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlU3RyaXAgfHxcbiAgICAgICAgcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUgPT09IFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVGYW5cbiAgICAgICkge1xuICAgICAgICBpbmNyZW1lbnROdW0gPSAxO1xuICAgICAgfVxuXG4gICAgICBjb25zdCB2ZXJ0ZXhOdW0gPSBwcmltaXRpdmUuZ2V0VmVydGV4Q291bnRBc0luZGljZXNCYXNlZCgpO1xuXG4gICAgICBjb25zdCBub3JtYWxBdHRyaWJ1dGVCeXRlU2l6ZSA9IHBvc2l0aW9uQWNjZXNzb3IuYnl0ZUxlbmd0aDtcbiAgICAgIGNvbnN0IGJ1ZmZlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlci5jcmVhdGVCdWZmZXJPbkRlbWFuZChCdWZmZXJVc2UuQ1BVR2VuZXJpYywgbm9ybWFsQXR0cmlidXRlQnl0ZVNpemUsIDQpO1xuICAgICAgY29uc3Qgbm9ybWFsQnVmZmVyVmlldyA9IGJ1ZmZlclxuICAgICAgICAudGFrZUJ1ZmZlclZpZXcoe1xuICAgICAgICAgIGJ5dGVMZW5ndGhUb05lZWQ6IG5vcm1hbEF0dHJpYnV0ZUJ5dGVTaXplLFxuICAgICAgICAgIGJ5dGVTdHJpZGU6IDAsXG4gICAgICAgIH0pXG4gICAgICAgIC51bndyYXBGb3JjZSgpO1xuICAgICAgY29uc3Qgbm9ybWFsQWNjZXNzb3IgPSBub3JtYWxCdWZmZXJWaWV3XG4gICAgICAgIC50YWtlQWNjZXNzb3Ioe1xuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgICBjb3VudDogcG9zaXRpb25BY2Nlc3Nvci5lbGVtZW50Q291bnQsXG4gICAgICAgIH0pXG4gICAgICAgIC51bndyYXBGb3JjZSgpO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB2ZXJ0ZXhOdW0gLSAyOyBpICs9IGluY3JlbWVudE51bSkge1xuICAgICAgICBjb25zdCBwb3MwID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKGksIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgICAgICBjb25zdCBwb3MxID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKGkgKyAxLCB7IGluZGljZXNBY2Nlc3NvciB9KTtcbiAgICAgICAgY29uc3QgcG9zMiA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhpICsgMiwgeyBpbmRpY2VzQWNjZXNzb3IgfSk7XG5cbiAgICAgICAgdGhpcy5fX2NhbGNGYWNlTm9ybWFsRm9yM1ZlcnRpY2VzKGksIHBvczAsIHBvczEsIHBvczIsIG5vcm1hbEFjY2Vzc29yLCBpbmRpY2VzQWNjZXNzb3IpO1xuICAgICAgfVxuICAgICAgcHJpbWl0aXZlLnNldFZlcnRleEF0dHJpYnV0ZShub3JtYWxBY2Nlc3NvciwgVmVydGV4QXR0cmlidXRlLk5vcm1hbC5YWVopO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIGZhY2Ugbm9ybWFscyBmb3IgYSB0cmlhbmdsZSBjb25zaXN0aW5nIG9mIDMgdmVydGljZXMuXG4gICAqIEBwYXJhbSBpIC0gVGhlIHN0YXJ0aW5nIHZlcnRleCBpbmRleFxuICAgKiBAcGFyYW0gcG9zMCAtIFBvc2l0aW9uIG9mIHRoZSBmaXJzdCB2ZXJ0ZXhcbiAgICogQHBhcmFtIHBvczEgLSBQb3NpdGlvbiBvZiB0aGUgc2Vjb25kIHZlcnRleFxuICAgKiBAcGFyYW0gcG9zMiAtIFBvc2l0aW9uIG9mIHRoZSB0aGlyZCB2ZXJ0ZXhcbiAgICogQHBhcmFtIG5vcm1hbEFjY2Vzc29yIC0gQWNjZXNzb3IgZm9yIHdyaXRpbmcgbm9ybWFsIGRhdGFcbiAgICogQHBhcmFtIGluZGljZXNBY2Nlc3NvciAtIE9wdGlvbmFsIGluZGljZXMgYWNjZXNzb3JcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jYWxjRmFjZU5vcm1hbEZvcjNWZXJ0aWNlcyhcbiAgICBpOiBJbmRleCxcbiAgICBwb3MwOiBWZWN0b3IzLFxuICAgIHBvczE6IFZlY3RvcjMsXG4gICAgcG9zMjogVmVjdG9yMyxcbiAgICBub3JtYWxBY2Nlc3NvcjogQWNjZXNzb3IsXG4gICAgaW5kaWNlc0FjY2Vzc29yPzogQWNjZXNzb3JcbiAgKSB7XG4gICAgLy8gQ2FsYyBub3JtYWxcbiAgICBjb25zdCBheCA9IHBvczEueCAtIHBvczAueDtcbiAgICBjb25zdCBheSA9IHBvczEueSAtIHBvczAueTtcbiAgICBjb25zdCBheiA9IHBvczEueiAtIHBvczAuejtcbiAgICBjb25zdCBieCA9IHBvczIueCAtIHBvczAueDtcbiAgICBjb25zdCBieSA9IHBvczIueSAtIHBvczAueTtcbiAgICBjb25zdCBieiA9IHBvczIueiAtIHBvczAuejtcblxuICAgIGxldCBueCA9IGF5ICogYnogLSBheiAqIGJ5OyAvLyBjcm9zcyBwcm9kdWN0XG4gICAgbGV0IG55ID0gYXogKiBieCAtIGF4ICogYno7XG4gICAgbGV0IG56ID0gYXggKiBieSAtIGF5ICogYng7XG5cbiAgICBsZXQgZGEgPSBNYXRoLmh5cG90KG54LCBueSwgbnopOyAvLyBub3JtYWxpemVcbiAgICBpZiAoZGEgPD0gMWUtNikge1xuICAgICAgZGEgPSAwLjAwMDE7XG4gICAgfVxuICAgIGRhID0gMS4wIC8gZGE7XG4gICAgbnggKj0gZGE7XG4gICAgbnkgKj0gZGE7XG4gICAgbnogKj0gZGE7XG5cbiAgICBub3JtYWxBY2Nlc3Nvci5zZXRWZWMzKGksIG54LCBueSwgbnosIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgIG5vcm1hbEFjY2Vzc29yLnNldFZlYzMoaSArIDEsIG54LCBueSwgbnosIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICAgIG5vcm1hbEFjY2Vzc29yLnNldFZlYzMoaSArIDIsIG54LCBueSwgbnosIHsgaW5kaWNlc0FjY2Vzc29yIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGluZGV4IG9mIGEgcHJpbWl0aXZlIHdpdGhpbiB0aGlzIG1lc2guXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGZpbmQgdGhlIGluZGV4IG9mXG4gICAqIEByZXR1cm5zIFRoZSBpbmRleCBvZiB0aGUgcHJpbWl0aXZlIGluIHRoZSBtZXNoXG4gICAqL1xuICBnZXRQcmltaXRpdmVJbmRleEluTWVzaChwcmltaXRpdmU6IFByaW1pdGl2ZSkge1xuICAgIHJldHVybiB0aGlzLnByaW1pdGl2ZXMuaW5kZXhPZihwcmltaXRpdmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEFwcGx5IGEgbWF0ZXJpYWwgdmFyaWFudCB0byB0aGUgbWVzaFxuICAgKiBAcGFyYW0gdmFyaWFudE5hbWUgYSB2YXJpYW50IG5hbWVcbiAgICovXG4gIGFwcGx5TWF0ZXJpYWxWYXJpYW50KHZhcmlhbnROYW1lOiBzdHJpbmcpIHtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLnByaW1pdGl2ZXMpIHtcbiAgICAgIHByaW1pdGl2ZS5hcHBseU1hdGVyaWFsVmFyaWFudCh2YXJpYW50TmFtZSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgbWF0ZXJpYWwgdmFyaWFudCBuYW1lIGFwcGxpZWQgdG8gdGhpcyBtZXNoLlxuICAgKiBSZXR1cm5zIGVtcHR5IHN0cmluZyBpZiBubyB2YXJpYW50IGlzIGFwcGxpZWQgb3IgaWYgcHJpbWl0aXZlcyBoYXZlIGRpZmZlcmVudCB2YXJpYW50cy5cbiAgICogQHJldHVybnMgVGhlIGN1cnJlbnQgdmFyaWFudCBuYW1lIG9yIGVtcHR5IHN0cmluZ1xuICAgKi9cbiAgZ2V0Q3VycmVudFZhcmlhbnROYW1lKCkge1xuICAgIGZ1bmN0aW9uIGFsbEVxdWFsKGFycjogc3RyaW5nW10pIHtcbiAgICAgIHJldHVybiBhcnIuZXZlcnkodmFsID0+IHZhbCA9PT0gYXJyWzBdKTtcbiAgICB9XG4gICAgY29uc3QgdmFyaWFudE5hbWVzID0gdGhpcy5wcmltaXRpdmVzLm1hcChwcmltaXRpdmUgPT4gcHJpbWl0aXZlLmdldEN1cnJlbnRWYXJpYW50TmFtZSgpKTtcbiAgICBpZiAodmFyaWFudE5hbWVzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgcmV0dXJuICcnO1xuICAgIH1cbiAgICBpZiAoYWxsRXF1YWwodmFyaWFudE5hbWVzKSkge1xuICAgICAgcmV0dXJuIHZhcmlhbnROYW1lc1swXTtcbiAgICB9XG5cbiAgICByZXR1cm4gJyc7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgYXZhaWxhYmxlIG1hdGVyaWFsIHZhcmlhbnQgbmFtZXMgZm9yIHRoaXMgbWVzaC5cbiAgICogQHJldHVybnMgQXJyYXkgb2YgdmFyaWFudCBuYW1lcyBmcm9tIGFsbCBwcmltaXRpdmVzXG4gICAqL1xuICBnZXRWYXJpYW50TmFtZXMoKSB7XG4gICAgY29uc3QgdmFyaWFudHM6IHN0cmluZ1tdID0gW107XG4gICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgdGhpcy5wcmltaXRpdmVzKSB7XG4gICAgICBBcnJheS5wcm90b3R5cGUucHVzaC5hcHBseSh2YXJpYW50cywgcHJpbWl0aXZlLmdldFZhcmlhbnROYW1lcygpKTtcbiAgICB9XG4gICAgcmV0dXJuIHZhcmlhbnRzO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1lc2ggc2V0dXAgaXMgY29tcGxldGVkIGFuZCByZWFkeSBmb3IgcmVuZGVyaW5nLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHNldHVwIGlzIGRvbmUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaXNTZXRVcERvbmUoKSB7XG4gICAgaWYgKHRoaXMuX19pc1ZhcmlhdGlvbkRhdGFEaXJ0eSkge1xuICAgICAgLy8gVGhlIGluc3RhbmNlIGlkZW50aXRpZXMgYXJlIHN0YWxlIChhbiBlbnRpdHkgam9pbmVkIG9yIGxlZnQgdGhlIG1lc2gpLCBzbyB0aGUgTG9hZFxuICAgICAgLy8gc3RhZ2UgaGFzIHRvIHJlYnVpbGQgdGhlbSBiZWZvcmUgdGhlIG1lc2ggY2FuIGJlIGRyYXduLlxuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBsZXQgdmVydGV4SGFuZGxlc1JlYWR5ID0gdHJ1ZTtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLnByaW1pdGl2ZXMpIHtcbiAgICAgIGlmIChwcmltaXRpdmUudmVydGV4SGFuZGxlcyA9PSBudWxsKSB7XG4gICAgICAgIHZlcnRleEhhbmRsZXNSZWFkeSA9IGZhbHNlO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKCF2ZXJ0ZXhIYW5kbGVzUmVhZHkpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2xhdGVzdFByaW1pdGl2ZVBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uRm9yU2V0VXBEb25lICE9PSB0aGlzLl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCkge1xuICAgICAgdGhpcy5fX2xhdGVzdFByaW1pdGl2ZVBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uRm9yU2V0VXBEb25lID0gdGhpcy5fX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQ7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogTWFya3MgdGhpcyBtZXNoJ3MgbXVsdGktZHJhdyBncm91cHMgKGFuZCB0aGUgbGVnYWN5IHNldHVwKSBmb3IgYSByZWJ1aWxkLlxuICAgKiBDYWxsZWQgd2hlbiBhIHByaW1pdGl2ZSdzIGF0dHJpYnV0ZXMgb3IgaW5kaWNlcyBjaGFuZ2UuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2ludmFsaWRhdGVNdWx0aURyYXdTdHJ1Y3R1cmUoKTogdm9pZCB7XG4gICAgdGhpcy5fX2dldFdlYkdMUmVzb3VyY2VzKCk/Lm1hcmtNdWx0aURyYXdEaXJ0eSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgVkJPIChWZXJ0ZXggQnVmZmVyIE9iamVjdCkgYW5kIFZBTyAoVmVydGV4IEFycmF5IE9iamVjdCkgZm9yIGFsbCBwcmltaXRpdmVzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF91cGRhdGVWQk9BbmRWQU8oKSB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZXMgPSB0aGlzLl9fZ2V0V2ViR0xSZXNvdXJjZXMoKTtcbiAgICBpZiAod2ViZ2xSZXNvdXJjZXM/LmlzSW5zdGFuY2VTaWRUZXh0dXJlTW9kZSgpKSB7XG4gICAgICAvLyBEZWZlciB0aGUgR1BVIHNldHVwIHRvIHRoZSBNdWx0aURyYXdSZXBvc2l0b3J5LCB3aGljaCByZWJ1aWxkcyBhbGwgZ3JvdXBzIG9uY2VcbiAgICAgIC8vIGF0IHRoZSBzdGFydCBvZiB0aGUgbmV4dCBmcmFtZSAoY29hbGVzY2luZyB0aGUgbWFueSBtZXNoZXMgYWRkZWQgd2hpbGUgbG9hZGluZykuXG4gICAgICB3ZWJnbFJlc291cmNlcy5tYXJrTXVsdGlEcmF3RGlydHkoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgcHJpbWl0aXZlTnVtID0gdGhpcy5nZXRQcmltaXRpdmVOdW1iZXIoKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZU51bTsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSB0aGlzLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgaWYgKElzLmV4aXN0KHByaW1pdGl2ZS52ZXJ0ZXhIYW5kbGVzKSkge1xuICAgICAgICBwcmltaXRpdmUudXBkYXRlM0RBUElWZXJ0ZXhEYXRhKCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBwcmltaXRpdmUuY3JlYXRlM0RBUElWZXJ0ZXhEYXRhKCk7XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMudXBkYXRlVmFyaWF0aW9uVkJPKCk7XG5cbiAgICBpZiAodGhpcy5fX2VuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCAhPT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIHRoaXMudXBkYXRlVkFPKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgYWxsIDNEIEFQSSB2ZXJ0ZXggZGF0YSBmb3IgdGhpcyBtZXNoLlxuICAgKi9cbiAgZGVsZXRlM0RBUElWZXJ0ZXhEYXRhKCkge1xuICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIHRoaXMuX19wcmltaXRpdmVzKSB7XG4gICAgICBwcmltaXRpdmUuZGVsZXRlM0RBUElWZXJ0ZXhEYXRhKCk7XG4gICAgfVxuICAgIHRoaXMuX193ZWJnbFJlc291cmNlcz8uZnJlZVVudXNlZEluc3RhbmNlU2lkU2xvdHMoKTtcbiAgfVxuXG4gIC8vIG1ha2VWZXJ0aWNlc1NlcGFyYXRlZCgpIHtcbiAgLy8gICBmb3IgKGxldCBwcmltaXRpdmUgb2YgdGhpcy5fX3ByaW1pdGl2ZXMpIHtcbiAgLy8gICAgIGlmIChwcmltaXRpdmUuaGFzSW5kaWNlcygpKSB7XG4gIC8vICAgICAgIGNvbnN0IGJ1ZmZlciA9IE1lbW9yeU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5jcmVhdGVPckdldEJ1ZmZlcihCdWZmZXJVc2UuQ1BVR2VuZXJpYyk7XG4gIC8vICAgICAgIGNvbnN0IHZlcnRleENvdW50ID0gcHJpbWl0aXZlLmdldFZlcnRleENvdW50QXNJbmRpY2VzQmFzZWQoKTtcblxuICAvLyAgICAgICBjb25zdCBpbmRleEFjY2Vzc29yID0gcHJpbWl0aXZlLmluZGljZXNBY2Nlc3NvcjtcbiAgLy8gICAgICAgZm9yIChsZXQgaSBpbiBwcmltaXRpdmUuYXR0cmlidXRlQWNjZXNzb3JzKSB7XG4gIC8vICAgICAgICAgY29uc3QgYXR0cmlidXRlQWNjZXNzb3IgPSBwcmltaXRpdmUuYXR0cmlidXRlQWNjZXNzb3JzW2ldO1xuICAvLyAgICAgICAgIGNvbnN0IGVsZW1lbnRTaXplSW5CeXRlcyA9IGF0dHJpYnV0ZUFjY2Vzc29yLmVsZW1lbnRTaXplSW5CeXRlcztcbiAgLy8gICAgICAgICBjb25zdCBidWZmZXJWaWV3ID0gYnVmZmVyLnRha2VCdWZmZXJWaWV3KHsgYnl0ZUxlbmd0aFRvTmVlZDogZWxlbWVudFNpemVJbkJ5dGVzICogdmVydGV4Q291bnQsIGJ5dGVTdHJpZGU6IDAsIGlzQW9TOiBmYWxzZSB9KTtcbiAgLy8gICAgICAgICBjb25zdCBuZXdBY2Nlc3NvciA9IGJ1ZmZlclZpZXcudGFrZUFjY2Vzc29yKHsgY29tcG9zaXRpb25UeXBlOiBhdHRyaWJ1dGVBY2Nlc3Nvci5jb21wb3NpdGlvblR5cGUsIGNvbXBvbmVudFR5cGU6IGF0dHJpYnV0ZUFjY2Vzc29yLmNvbXBvbmVudFR5cGUsIGNvdW50OiB2ZXJ0ZXhDb3VudCB9KTtcblxuICAvLyAgICAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgdmVydGV4Q291bnQ7IGorKykge1xuICAvLyAgICAgICAgICAgY29uc3QgaWR4ID0gaW5kZXhBY2Nlc3NvciEuZ2V0U2NhbGFyKGosIHt9KTtcbiAgLy8gICAgICAgICAgIG5ld0FjY2Vzc29yLnNldEVsZW1lbnRGcm9tU2FtZUNvbXBvc2l0aW9uQWNjZXNzb3IoaiwgYXR0cmlidXRlQWNjZXNzb3IsIGlkeCk7XG4gIC8vICAgICAgICAgfVxuXG4gIC8vICAgICAgICAgcHJpbWl0aXZlLnNldFZlcnRleEF0dHJpYnV0ZShuZXdBY2Nlc3NvciwgcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljc1tpXSk7XG4gIC8vICAgICAgIH1cblxuICAvLyAgICAgICBjb25zdCBpbmRpY2VzQWNjZXNzb3IgPSBwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yITtcbiAgLy8gICAgICAgY29uc3QgZWxlbWVudFNpemVJbkJ5dGVzID0gaW5kaWNlc0FjY2Vzc29yLmVsZW1lbnRTaXplSW5CeXRlcztcbiAgLy8gICAgICAgY29uc3QgYnVmZmVyVmlldyA9IGJ1ZmZlci50YWtlQnVmZmVyVmlldyh7IGJ5dGVMZW5ndGhUb05lZWQ6IGVsZW1lbnRTaXplSW5CeXRlcyAqIHZlcnRleENvdW50LCBieXRlU3RyaWRlOiAwLCBpc0FvUzogZmFsc2UgfSk7XG4gIC8vICAgICAgIGNvbnN0IG5ld0FjY2Vzc29yID0gYnVmZmVyVmlldy50YWtlQWNjZXNzb3IoeyBjb21wb3NpdGlvblR5cGU6IGluZGljZXNBY2Nlc3Nvci5jb21wb3NpdGlvblR5cGUsIGNvbXBvbmVudFR5cGU6IGluZGljZXNBY2Nlc3Nvci5jb21wb25lbnRUeXBlLCBjb3VudDogdmVydGV4Q291bnQgfSk7XG5cbiAgLy8gICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCB2ZXJ0ZXhDb3VudDsgaisrKSB7XG4gIC8vICAgICAgICAgLy9jb25zdCBpZHggPSBpbmRleEFjY2Vzc29yIS5nZXRTY2FsYXIoaiwge30pO1xuICAvLyAgICAgICAgIG5ld0FjY2Vzc29yLnNldFNjYWxhcihqLCBqLCB7fSk7XG4gIC8vICAgICAgIH1cblxuICAvLyAgICAgICBwcmltaXRpdmUuc2V0SW5kaWNlcyhuZXdBY2Nlc3Nvcik7XG4gIC8vICAgICB9XG4gIC8vICAgfVxuICAvLyB9XG5cbiAgLy8gX19pbml0TW9ycGhQcmltaXRpdmVzKCkge1xuICAvLyAgIGlmICh0aGlzLndlaWdodHMubGVuZ3RoID09PSAwKSB7XG4gIC8vICAgICByZXR1cm47XG4gIC8vICAgfVxuXG4gIC8vICAgY29uc3QgYnVmZmVyID0gTWVtb3J5TWFuYWdlci5nZXRJbnN0YW5jZSgpLmNyZWF0ZU9yR2V0QnVmZmVyKEJ1ZmZlclVzZS5DUFVHZW5lcmljKTtcbiAgLy8gICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuX19wcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gIC8vICAgICBjb25zdCBwcmltaXRpdmUgPSB0aGlzLl9fcHJpbWl0aXZlc1tpXTtcbiAgLy8gICAgIGlmICh0aGlzLl9fbW9ycGhQcmltaXRpdmVzW2ldID09IG51bGwpIHtcbiAgLy8gICAgICAgY29uc3QgdGFyZ2V0ID0gcHJpbWl0aXZlLnRhcmdldHNbMF07XG4gIC8vICAgICAgIGNvbnN0IG1hcCA9IG5ldyBNYXAoKTtcbiAgLy8gICAgICAgdGFyZ2V0LmZvckVhY2goKGFjY2Vzc29yLCBzZW1hbnRpYykgPT4ge1xuICAvLyAgICAgICAgIGNvbnN0IGJ1ZmZlclZpZXcgPSBidWZmZXIudGFrZUJ1ZmZlclZpZXcoeyBieXRlTGVuZ3RoVG9OZWVkOiBhY2Nlc3Nvci5ieXRlTGVuZ3RoLCBieXRlU3RyaWRlOiAwLCBpc0FvUzogZmFsc2UgfSk7XG4gIC8vICAgICAgICAgY29uc3QgbW9ycGhBY2Nlc3NvciA9IGJ1ZmZlclZpZXcudGFrZUFjY2Vzc29yKHsgY29tcG9zaXRpb25UeXBlOiBhY2Nlc3Nvci5jb21wb3NpdGlvblR5cGUsIGNvbXBvbmVudFR5cGU6IGFjY2Vzc29yLmNvbXBvbmVudFR5cGUsIGNvdW50OiBhY2Nlc3Nvci5lbGVtZW50Q291bnQgfSk7XG4gIC8vICAgICAgICAgbWFwLnNldChzZW1hbnRpYywgbW9ycGhBY2Nlc3Nvcik7XG4gIC8vICAgICAgIH0pO1xuICAvLyAgICAgICBjb25zdCBtb3JwaFByaW1pdGl2ZSA9IG5ldyBQcmltaXRpdmUoKTtcbiAgLy8gICAgICAgbW9ycGhQcmltaXRpdmUuc2V0RGF0YShtYXAsIHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlLCBwcmltaXRpdmUubWF0ZXJpYWwsIHByaW1pdGl2ZS5pbmRpY2VzQWNjZXNzb3IpO1xuICAvLyAgICAgICBtb3JwaFByaW1pdGl2ZS5zZXRUYXJnZXRzKHByaW1pdGl2ZS50YXJnZXRzKTtcbiAgLy8gICAgICAgdGhpcy5fX21vcnBoUHJpbWl0aXZlc1tpXSA9IG1vcnBoUHJpbWl0aXZlO1xuICAvLyAgICAgfVxuICAvLyAgIH1cbiAgLy8gfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUlBLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsWUFBWTtBQUVyQixTQUFTLHNCQUFzQjtBQUUvQixTQUFTLGVBQWU7QUFFeEIsU0FBUyxVQUFVO0FBQ25CLFNBQVMsY0FBYztBQUN2QixTQUFTLCtCQUErQjtBQUV4QyxTQUFTLHFCQUFxQjtBQUU5QjtBQUFBLEVBRUU7QUFBQSxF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bEU1RCxNQW1FSUMsS0FBb0MsZUFBZSxLQUFLO0FBbkU1RCxNQW9FSUMsS0FBb0MsZUFBZSxLQUFLO0FBQUE7QUFwRTVELE1Bd0VJYixLQUFtQztBQXhFN0MsSUFBTSxPQUFOOyIsCiAgIm5hbWVzIjogWyJfX3ByaW1pdGl2ZXMiLCAiX19vcGFxdWVQcmltaXRpdmVzIiwgIl9fdHJhbnNsdWNlbnRQcmltaXRpdmVzIiwgIl9fYmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcyIsICJfX2JsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMiLCAiX19tb3JwaFByaW1pdGl2ZXMiLCAiX19sb2NhbEFBQkIiLCAiX192YXJpYXRpb25WQk9VaWQiLCAiX19oYXNJbnN0YW5jZXMiLCAiX19oYXNTa2VsZXRhbEluc3RhbmNlIiwgIl9faGFzQmxlbmRTaGFwZUluc3RhbmNlIiwgIl9faXNDb21wdXRlRGVmb3JtYWJsZSIsICJfX2NvbXB1dGVEZWZvcm1hYmxlUHJpbWl0aXZlQ291bnQiLCAiX19jb21wdXRlRGVmb3JtYWJsZVBvc2l0aW9uVXBkYXRlQ291bnQiLCAiX19jb21wdXRlRGVmb3JtYWJsZUhhc1NrZWxldGFsIiwgIl9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb25Gb3JBQUJCIiwgIl9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb25Gb3JTZXRVcERvbmUiLCAiX19iZWxvbmdUb0VudGl0aWVzIiwgIl9faXNWYXJpYXRpb25EYXRhRGlydHkiLCAiX19oYXNGYWNlTm9ybWFsIiwgIl9fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCIsICJfX2VuZ2luZSIsICJfX21lc2hVSUQiLCAiX19tZXNoX3VpZF9jb3VudCIsICJfX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlVmVyc2lvbiIsICJfX2dldFdlYkdMUmVzb3VyY2VzIiwgIl9fdmFyaWF0aW9uRW50aXR5SW5mbyIsICJfX3NldFByaW1pdGl2ZXMiLCAiX193ZWJnbFJlc291cmNlcyIsICJfX3ZhcmlhdGlvbkVudGl0eVVJRHMiLCAiX19jaGVja0NvbXB1dGVEZWZvcm1hYmxlIiwgIl9fY2FsY01vcnBoUHJpbWl0aXZlcyIsICJfX3VzZVByZUNhbGN1bGF0ZWRUYW5nZW50IiwgIl9fY2FsY1RhbmdlbnRGb3IzVmVydGljZXMiLCAiX19jYWxjVGFuZ2VudFBlclZlcnRleCIsICJfX3RtcFJldHVyblZlYzNfMCIsICJfX3RtcFJldHVyblZlYzNfMSIsICJfX3RtcFJldHVyblZlYzNfMiIsICJfX3RtcFZlYzNfMCIsICJfX3RtcFZlYzNfMSIsICJfX3RtcFZlYzNfMiIsICJfX3RtcFZlYzNfMyIsICJfX3RtcFZlYzNfNCIsICJfX3RtcFZlYzNfNSIsICJfX3RtcFZlYzNfNiIsICJfX3RtcFZlYzNfNyIsICJfX3RtcFZlYzNfOCIsICJfX3RtcFZlYzNfOSIsICJfX3RtcFZlYzNfMTAiLCAiX190bXBWZWMzXzExIiwgImJhcnlDZW50cmljQ29vcmRBY2Nlc3NvciIsICJfX2NhbGNGYWNlTm9ybWFsRm9yM1ZlcnRpY2VzIl0KfQo=
