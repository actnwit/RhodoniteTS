// src/foundation/components/SceneGraph/SceneGraphComponent.ts
import { Component } from "../../core/Component.js";
import { applyMixins } from "../../core/EntityRepository.js";
import { BufferUse } from "../../definitions/BufferUse.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { ProcessStage } from "../../definitions/ProcessStage.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { _getGizmoClass } from "../../gizmos/GizmoRegistry.js";
import { AABB } from "../../math/AABB.js";
import { Matrix44 } from "../../math/Matrix44.js";
import { MutableMatrix33 } from "../../math/MutableMatrix33.js";
import { MutableMatrix44 } from "../../math/MutableMatrix44.js";
import { MutableQuaternion } from "../../math/MutableQuaternion.js";
import { MutableScalar } from "../../math/MutableScalar.js";
import { MutableVector3 } from "../../math/MutableVector3.js";
import { Quaternion } from "../../math/Quaternion.js";
import { Vector3 } from "../../math/Vector3.js";
import { Is } from "../../misc/Is.js";
import { CameraComponent } from "../Camera/CameraComponent.js";
import { TransformComponent } from "../Transform/TransformComponent.js";
import { WellKnownComponentTIDs } from "../WellKnownComponentTIDs.js";
import { flattenHierarchy } from "./SceneGraphOps.js";
var _SceneGraphComponent = class _SceneGraphComponent extends Component {
  /**
   * Creates a new SceneGraphComponent instance.
   * @param engine - The engine instance
   * @param entityUid - The unique identifier of the entity this component belongs to
   * @param componentSid - The component instance identifier
   * @param entityRepository - The entity repository managing this component
   * @param isReUse - Whether this component is being reused
   */
  constructor(engine, entityUid, componentSid, entityRepository, isReUse) {
    super(engine, entityUid, componentSid, entityRepository, isReUse);
    this.Pf = [];
    this.dg = [];
    /** True while this node is attached to its parent as a gizmo child (see _addGizmoChild). */
    this.eg = false;
    this.Tf = 0;
    this._worldMatrix = MutableMatrix44.dummy();
    this._worldMatrixRest = MutableMatrix44.identity();
    this._normalMatrix = MutableMatrix33.dummy();
    // The world matrix of the previous frame. Written by the temporal anti-aliasing (TemporalAASystem) only;
    // the motion vector pass reads it from the GPU instance data.
    this._previousWorldMatrix = MutableMatrix44.dummy();
    this._worldRotation = MutableQuaternion.identity();
    this.Vf = false;
    /**
     * Monotonically increasing counter that advances whenever this node's world matrix is invalidated.
     * Consumers such as SkeletalComponent sum these counters to detect whether any input changed.
     */
    this.fg = 0;
    this.gg = false;
    this.hg = false;
    this.Zf = false;
    this.jg = new AABB();
    this.tg = new AABB();
    this.$f = true;
    /** Separate dirty flag: the skeletal and non-skeletal merged AABBs are cached independently. */
    this._f = true;
    /**
     * Epoch at which this node was last visited by {@link setWorldAABBDirtyParentRecursively}.
     * While it equals the static epoch, this node and all of its ancestors are known to be AABB-dirty,
     * so an upward propagation reaching this node can stop here.
     */
    this.Yf = 0;
    /**
     * Epoch at which this node was last visited by {@link setWorldAABBDirtyWithSkeletalParentRecursively}.
     * While it equals the static epoch, this node and all of its ancestors are known to have the skeletal
     * AABB dirty, so an upward propagation reaching this node can stop here.
     */
    this.Uf = 0;
    /** `__worldMatrixVersion` when logicForce last ran; while unchanged, $logic has nothing to update. */
    this.ug = -1;
    /** Component creation count when logicForce last ran (a mesh may have been attached since). */
    this.vg = -1;
    this._isVisible = MutableScalar.dummy();
    this._isBillboard = MutableScalar.dummy();
    /** True when any gizmo of this node has been set up: skips the per-frame gizmo checks of plain nodes. */
    this.Wf = false;
    this.kg = "world";
    this.Wd = 0;
    this.toMakeWorldMatrixTheSameAsLocalMatrix = false;
    // Skeletal
    this.isRootJoint = false;
    this.jointIndex = -1;
    this._isCulled = false;
    this.Lc = -1;
    _SceneGraphComponent.wg.push(new WeakRef(this));
    this.submitToAllocation(engine.config.scenegraphComponentCountPerBufferView, isReUse);
  }
  /**
   * Sets the visibility of this scene graph node.
   * @param flg - True to make visible, false to hide
   */
  set isVisible(flg) {
    this._isVisible.setValue(flg ? 1 : 0);
    _SceneGraphComponent.Hd(this.c);
  }
  /**
   * Gets the visibility state of this scene graph node.
   * @returns True if visible, false if hidden
   */
  get isVisible() {
    return this._isVisible.getValue() === 1;
  }
  /**
   * Gets the update counter for scene graph components of the specified engine.
   * @param engine - The engine instance to get the update count for
   * @returns The current update count for the specified engine
   */
  static getUpdateCount(engine) {
    var _a;
    return (_a = this.zd.get(engine)) != null ? _a : 0;
  }
  /**
   * Increments the update counter for the specified engine.
   * @param engine - The engine instance to increment the update count for
   * @internal
   */
  static Hd(engine) {
    var _a;
    const currentCount = (_a = this.zd.get(engine)) != null ? _a : 0;
    this.zd.set(engine, currentCount + 1);
  }
  /**
   * Sets the visibility of this node and all its children recursively.
   * @param flag - True to make visible, false to hide
   */
  setVisibilityRecursively(flag) {
    this.isVisible = flag;
    for (const child of this.Pf) {
      child.setVisibilityRecursively(flag);
    }
  }
  /**
   * Sets the billboard state of this scene graph node.
   * @param flg - True to enable billboard behavior, false to disable
   */
  set isBillboard(flg) {
    this._isBillboard.setValue(flg ? 1 : 0);
  }
  /**
   * Gets the billboard state of this scene graph node.
   * @returns True if billboard is enabled, false otherwise
   */
  get isBillboard() {
    return this._isBillboard.getValue() === 1;
  }
  /**
   * Sets the billboard state of this node and all its children recursively.
   * @param flg - True to enable billboard behavior, false to disable
   */
  setIsBillboardRecursively(flg) {
    this._isBillboard.setValue(flg ? 1 : 0);
    for (const child of this.Pf) {
      child.isBillboard = flg;
    }
  }
  /**
   * Sets the visibility of the AABB (Axis-Aligned Bounding Box) gizmo.
   * @param flg - True to show the AABB gizmo, false to hide it
   */
  set isAABBGizmoVisible(flg) {
    if (flg) {
      this.Wf = true;
      if (Is.not.defined(this.Qf)) {
        this.Qf = new (_getGizmoClass("aabb"))(this.entity.engine, this.entity);
        this.Qf._setup();
      }
      this.Qf.isVisible = true;
    } else {
      if (Is.exist(this.Qf)) {
        this.Qf.isVisible = false;
      }
    }
  }
  /**
   * Gets the visibility state of the AABB gizmo.
   * @returns True if the AABB gizmo is visible, false otherwise
   */
  get isAABBGizmoVisible() {
    if (Is.exist(this.Qf)) {
      return this.Qf.isVisible;
    }
    return false;
  }
  /**
   * Sets the visibility of the locator gizmo.
   * @param flg - True to show the locator gizmo, false to hide it
   */
  set isLocatorGizmoVisible(flg) {
    if (flg) {
      this.Wf = true;
      if (Is.not.defined(this.Rf)) {
        this.Rf = new (_getGizmoClass("locator"))(this.entity.engine, this.entity);
        this.Rf._setup();
      }
      this.Rf.isVisible = true;
    } else {
      if (Is.exist(this.Rf)) {
        this.Rf.isVisible = false;
      }
    }
  }
  /**
   * Gets the visibility state of the locator gizmo.
   * @returns True if the locator gizmo is visible, false otherwise
   */
  get isLocatorGizmoVisible() {
    if (Is.exist(this.Rf)) {
      return this.Rf.isVisible;
    }
    return false;
  }
  /**
   * Sets the visibility of the translation gizmo.
   * @param flg - True to show the translation gizmo, false to hide it
   */
  set isTranslationGizmoVisible(flg) {
    if (flg) {
      this.Wf = true;
      if (Is.not.defined(this.Nf)) {
        this.Nf = new (_getGizmoClass("translation"))(this.entity.engine, this.entity);
        this.Nf._setup();
      }
      this.Nf.isVisible = true;
      this.og();
      if (this.Nf.isSetup) {
        this.Nf._update();
      }
    } else {
      if (Is.exist(this.Nf)) {
        this.Nf.isVisible = false;
        this.pg();
      }
    }
  }
  /**
   * Gets the visibility state of the translation gizmo.
   * @returns True if the translation gizmo is visible, false otherwise
   */
  get isTranslationGizmoVisible() {
    if (Is.exist(this.Nf)) {
      return this.Nf.isVisible;
    }
    return false;
  }
  /**
   * Sets the visibility of the rotation gizmo.
   * @param flg - True to show the rotation gizmo, false to hide it
   */
  set isRotationGizmoVisible(flg) {
    if (flg) {
      this.Wf = true;
      if (Is.not.defined(this.Mf)) {
        this.Mf = new (_getGizmoClass("rotation"))(this.entity.engine, this.entity);
        this.Mf._setup();
        this.Mf.setSpace(this.kg);
      }
      this.Mf.isVisible = true;
      this.og();
      if (this.Mf.isSetup) {
        this.Mf._update();
      }
    } else if (Is.exist(this.Mf)) {
      this.Mf.isVisible = false;
      this.pg();
    }
  }
  /**
   * Gets the visibility state of the rotation gizmo.
   * @returns True if the rotation gizmo is visible, false otherwise
   */
  get isRotationGizmoVisible() {
    if (Is.exist(this.Mf)) {
      return this.Mf.isVisible;
    }
    return false;
  }
  /**
   * Sets the visibility of the scale gizmo.
   * @param flg - True to show the scale gizmo, false to hide it
   */
  set isScaleGizmoVisible(flg) {
    if (flg) {
      this.Wf = true;
      if (Is.not.defined(this.Of)) {
        this.Of = new (_getGizmoClass("scale"))(this.entity.engine, this.entity);
        this.Of._setup();
      }
      this.Of.isVisible = true;
      this.og();
      if (this.Of.isSetup) {
        this.Of._update();
      }
    } else {
      if (Is.exist(this.Of)) {
        this.Of.isVisible = false;
        this.pg();
      }
    }
  }
  /**
   * Gets the visibility state of the scale gizmo.
   * @returns True if the scale gizmo is visible, false otherwise
   */
  get isScaleGizmoVisible() {
    if (Is.exist(this.Of)) {
      return this.Of.isVisible;
    }
    return false;
  }
  /**
   * Sets the visibility of the joint gizmo that visualizes skeletal joints.
   * @param flg - True to show the joint gizmo, false to hide it
   */
  set isJointGizmoVisible(flg) {
    if (flg && this.isJoint()) {
      this.Wf = true;
      if (Is.not.defined(this.Sf)) {
        this.Sf = new (_getGizmoClass("joint"))(this.entity.engine, this.entity);
        this.Sf._setup();
      }
      this.Sf.isVisible = true;
    } else if (Is.exist(this.Sf)) {
      this.Sf.isVisible = false;
    }
  }
  /**
   * Gets the visibility state of the joint gizmo.
   * @returns True if the joint gizmo is visible, false otherwise
   */
  get isJointGizmoVisible() {
    if (Is.exist(this.Sf)) {
      return this.Sf.isVisible;
    }
    return false;
  }
  /**
   * Gets all top-level scene graph components (nodes without parents).
   * @returns An array of scene graph components that are at the root level
   */
  static getTopLevelComponents() {
    return _SceneGraphComponent.wg.map((sgRef) => sgRef.deref()).filter((sg) => {
      if (sg !== void 0) {
        return sg.isTopLevel;
      }
      return false;
    });
  }
  /**
   * Checks if this node represents a skeletal joint.
   * @returns True if this is a joint (has a valid joint index), false otherwise
   */
  isJoint() {
    if (this.jointIndex >= 0) {
      return true;
    }
    return false;
  }
  /**
   * Gets the component type identifier for SceneGraphComponent.
   * @returns The component type ID
   */
  /**
   * Gets the version counter of the scene graph hierarchy.
   * It changes whenever a parent-child relationship of any SceneGraphComponent may have changed.
   * @returns The hierarchy version counter
   */
  static get hierarchyVersion() {
    return _SceneGraphComponent.sg;
  }
  /**
   * Advances the hierarchy version after a parent-child relationship changed.
   */
  static bg() {
    _SceneGraphComponent.sg++;
    _SceneGraphComponent.Yf++;
    _SceneGraphComponent.Uf++;
  }
  static get componentTID() {
    return WellKnownComponentTIDs.SceneGraphComponentTID;
  }
  /**
   * Gets the component type identifier for this instance.
   * @returns The component type ID
   */
  get componentTID() {
    return WellKnownComponentTIDs.SceneGraphComponentTID;
  }
  /**
   * Marks the world matrix rest state as dirty and propagates to children.
   */
  setWorldMatrixRestDirty() {
    this.matrixRestInner;
    this.setWorldMatrixRestDirtyRecursively();
  }
  /**
   * Recursively marks the world matrix rest state as dirty for this node and all children.
   */
  setWorldMatrixRestDirtyRecursively() {
    this.gg = false;
    for (const child of this.children) {
      child.setWorldMatrixRestDirtyRecursively();
    }
  }
  /**
   * Gets the monotonically increasing world matrix version of this node.
   * The value changes whenever the node is marked dirty, so summing it over a set of nodes detects
   * whether any of them may need to be recomputed.
   * @returns The world matrix version
   */
  get worldMatrixVersion() {
    return this.fg;
  }
  /**
   * The world matrix of the previous frame, used by the motion vectors of temporal anti-aliasing.
   * It is part of the GPU instance data (`get_previousWorldMatrix` in the shaders) and is only kept up to date
   * while temporal anti-aliasing is enabled.
   *
   * @internal
   */
  get _previousWorldMatrixInner() {
    return this._previousWorldMatrix;
  }
  /**
   * The world matrix as it was last computed (the value in the GPU instance data), without recomputing a dirty
   * matrix.
   *
   * @internal
   */
  get _lastComputedWorldMatrixInner() {
    return this._worldMatrix;
  }
  /**
   * Marks the world matrix as dirty and propagates changes up the hierarchy.
   */
  setWorldMatrixDirty() {
    var _a;
    this.setWorldMatrixDirtyRecursively();
    if (!this.eg) {
      (_a = this.parent) == null ? void 0 : _a.setWorldAABBDirtyParentRecursively();
    }
  }
  /**
   * Marks the world matrix as dirty without checking if the AABB is dirty.
   */
  setWorldMatrixDirtyWithoutAABBDirty() {
    this.setWorldMatrixDirtyRecursively();
  }
  /**
   * Recursively marks the world matrix as dirty for this node and all children.
   */
  setWorldMatrixDirtyRecursively() {
    if (!this.Vf && !this.hg && !this.Zf && this.$f && this._f) {
      return;
    }
    this.fg++;
    this.Vf = false;
    this.hg = false;
    this.Zf = false;
    this.$f = true;
    this._f = true;
    for (const child of this.children) {
      child.setWorldMatrixDirtyRecursively();
    }
  }
  /**
   * Marks the world AABB of this node and all of its ancestors as dirty.
   *
   * The walk stops at the first node already marked in the current epoch: that node and all of its
   * ancestors are known to be dirty. Many nodes of the same subtree changing in one frame (e.g. every
   * joint of an animated skeleton) therefore cost O(number of distinct ancestors) in total instead of
   * O(changed nodes * depth).
   */
  setWorldAABBDirtyParentRecursively() {
    const epoch = _SceneGraphComponent.Yf;
    const epochWithSkeletal = _SceneGraphComponent.Uf;
    let node = this;
    while (node != null) {
      node.$f = true;
      node._f = true;
      node.Uf = epochWithSkeletal;
      if (node.Yf === epoch) {
        return;
      }
      node.Yf = epoch;
      node = node.Lf;
    }
  }
  /**
   * Marks only the world AABB with skeletal of this node and all of its ancestors as dirty.
   *
   * Used when the skeletal transforms change (the joint matrix of a `SkeletalComponent`): those move the
   * AABB with skeletal of the skinned mesh, while the non-skeletal AABB — which is built from the static
   * mesh transform — stays valid.
   *
   * The walk stops at the first node already marked in the current epoch, like
   * {@link setWorldAABBDirtyParentRecursively}.
   */
  setWorldAABBDirtyWithSkeletalParentRecursively() {
    const epoch = _SceneGraphComponent.Uf;
    let node = this;
    while (node != null) {
      node._f = true;
      if (node.Uf === epoch) {
        return;
      }
      node.Uf = epoch;
      node = node.Lf;
    }
  }
  /**
   * Adds a SceneGraph component as a child of this node.
   * @param sg - The SceneGraph component to add as a child
   * @param keepPoseInWorldSpace - Whether to keep the child's world pose
   */
  addChild(sg, keepPoseInWorldSpace = false) {
    let worldMatrixBeforeReparent;
    if (keepPoseInWorldSpace) {
      sg.logicForce();
      worldMatrixBeforeReparent = sg.matrix;
    }
    if (Is.exist(sg.Lf)) {
      sg.Lf.removeChild(sg);
    }
    sg.Lf = this;
    this.Pf.push(sg);
    _SceneGraphComponent.bg();
    this.cg(sg.Tf);
    if (keepPoseInWorldSpace) {
      if (Is.exist(worldMatrixBeforeReparent)) {
        sg.matrix = worldMatrixBeforeReparent;
      }
    }
    sg.setWorldMatrixDirtyRecursively();
    this.setWorldAABBDirtyParentRecursively();
  }
  /**
   * Removes a child SceneGraph component from this node.
   * @param sg - The SceneGraph component to remove
   */
  removeChild(sg) {
    const index = this.Pf.indexOf(sg);
    if (index >= 0) {
      this.cg(-sg.Tf);
      this.Pf.splice(index, 1);
    }
    const gizmoIndex = this.dg.indexOf(sg);
    if (gizmoIndex >= 0) {
      this.dg.splice(gizmoIndex, 1);
    }
    sg.Lf = void 0;
    sg.eg = false;
    _SceneGraphComponent.bg();
    sg.setWorldMatrixDirtyRecursively();
    if (index >= 0) {
      this.setWorldAABBDirtyParentRecursively();
    }
  }
  /**
   * Adds a SceneGraph component as a gizmo child (internal use only).
   * @param sg - The SceneGraph component of a gizmo to add
   */
  _addGizmoChild(sg) {
    sg.Lf = this;
    sg.eg = true;
    this.dg.push(sg);
    _SceneGraphComponent.bg();
  }
  /**
   * Checks if this node is at the top level (has no parent).
   * @returns True if this is a root node, false otherwise
   */
  get isTopLevel() {
    return this.Lf == null;
  }
  /**
   * Gets the child scene graph components of this node.
   * @returns An array of child scene graph components
   */
  get children() {
    return this.Pf;
  }
  /**
   * Gets the parent scene graph component of this node.
   * @returns The parent component, or undefined if this is a root node
   */
  get parent() {
    return this.Lf;
  }
  /**
   * Gets the internal world matrix (mutable reference).
   * @returns The internal world matrix
   */
  get matrixInner() {
    if (!this.Vf) {
      this.zg();
    }
    return this._worldMatrix;
  }
  /**
   * Gets a clone of the world matrix.
   * @returns A cloned copy of the world matrix
   */
  get matrix() {
    return this.matrixInner.clone();
  }
  setMatrixWithoutPhysics(matrix) {
    if (Is.not.exist(this.Lf)) {
      this.entity.getTransform().localMatrixWithoutPhysics = matrix;
    } else {
      const parent = this.Lf;
      const invMatrix = Matrix44.invertTo(parent.matrixInner, _SceneGraphComponent.Jg);
      this.entity.getTransform().localMatrixWithoutPhysics = Matrix44.multiplyTo(
        invMatrix,
        matrix,
        _SceneGraphComponent.ig
      ).clone();
    }
  }
  setMatrixToPhysics(matrix) {
    this.Ag(matrix, true, true, true);
    this.lg(true, true, true);
  }
  Ag(matrix, updatePosition, updateRotation, updateScale) {
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== void 0) {
      if (physicsComponent.strategy !== void 0) {
        const strategy = physicsComponent.strategy;
        if (updateRotation) {
          const worldRotation = this.getQuaternionRecursivelyTo(_SceneGraphComponent.Mg);
          if (strategy.setRotation != null) {
            strategy.setRotation(worldRotation);
          } else if (strategy.setEulerAngle != null) {
            strategy.setEulerAngle(worldRotation.toEulerAnglesTo(_SceneGraphComponent.yg));
          }
        }
        if (updatePosition && strategy.setPosition != null) {
          strategy.setPosition(matrix.getTranslateTo(_SceneGraphComponent.Sg));
        }
        if (updateScale && strategy.setScale != null) {
          strategy.setScale(this._getPhysicsWorldScale(matrix));
        }
      }
    }
  }
  lg(updatePosition, updateRotation, updateScale) {
    const ownPhysicsComponentCount = this.entity.tryToGetPhysics() === void 0 ? 0 : 1;
    if (this.Tf === ownPhysicsComponentCount) {
      return;
    }
    this.matrixInner;
    this.setWorldMatrixDirty();
    for (const child of this.Pf) {
      if (!child.toMakeWorldMatrixTheSameAsLocalMatrix && child.Tf > 0) {
        child.Bg(updatePosition, updateRotation, updateScale);
      }
    }
  }
  Bg(updatePosition, updateRotation, updateScale) {
    if (this.Tf === 0) {
      return;
    }
    this.Ag(this.matrixInner, updatePosition, updateRotation, updateScale);
    for (const child of this.Pf) {
      if (!child.toMakeWorldMatrixTheSameAsLocalMatrix && child.Tf > 0) {
        child.Bg(updatePosition, updateRotation, updateScale);
      }
    }
  }
  /**
   * Records that this entity acquired a PhysicsComponent.
   * @internal
   */
  _onPhysicsComponentAdded() {
    this.cg(1);
  }
  /**
   * Records that this entity lost its PhysicsComponent.
   * @internal
   */
  _onPhysicsComponentRemoved() {
    this.cg(-1);
  }
  /**
   * Returns whether this node or one of its descendants has a PhysicsComponent.
   * @internal
   */
  get _hasPhysicsComponentInSubtree() {
    return this.Tf > 0;
  }
  cg(delta) {
    this.Tf += delta;
    const parent = this.Lf;
    if (parent == null ? void 0 : parent.Pf.includes(this)) {
      parent.cg(delta);
    }
  }
  set matrix(matrix) {
    this.setMatrixWithoutPhysics(matrix);
    this.setMatrixToPhysics(matrix);
  }
  /**
   * Gets the internal world matrix in rest pose (mutable reference).
   * @returns The internal world matrix in rest pose
   */
  get matrixRestInner() {
    if (!this.gg) {
      this.Cg();
    }
    return this._worldMatrixRest;
  }
  /**
   * Gets a clone of the world matrix in rest pose.
   * @returns A cloned copy of the world matrix in rest pose
   */
  get matrixRest() {
    return this.matrixRestInner.clone();
  }
  /**
   * Gets the internal normal matrix (mutable reference).
   * @returns The internal normal matrix
   */
  get normalMatrixInner() {
    if (!this.hg) {
      Matrix44.invertTo(this.matrixInner, _SceneGraphComponent.invertedMatrix44);
      this._normalMatrix.copyComponents(_SceneGraphComponent.invertedMatrix44.transpose());
      this.hg = true;
    }
    return this._normalMatrix;
  }
  /**
   * Gets the entity world matrix with skeletal animation applied.
   * @returns A cloned copy of the entity world matrix with skeletal transformations
   */
  get entityWorldWithSkeletalMatrix() {
    return this.entityWorldMatrixWithSkeletalInner.clone();
  }
  /**
   * Gets the internal entity world matrix with skeletal animation applied.
   * @returns The internal entity world matrix with skeletal transformations
   */
  get entityWorldMatrixWithSkeletalInner() {
    const skeletalComponent = this.entity.tryToGetSkeletal();
    if (Is.exist(skeletalComponent) && skeletalComponent.isWorldMatrixUpdated) {
      return skeletalComponent.worldMatrixInner;
    }
    const sceneGraphComponent = this.entity.getSceneGraph();
    return sceneGraphComponent.matrixInner;
  }
  /**
   * Gets a clone of the normal matrix.
   * @returns A cloned copy of the normal matrix
   */
  get normalMatrix() {
    return this.normalMatrixInner.clone();
  }
  /**
   * Checks if the world matrix is up-to-date recursively up the hierarchy.
   * @returns True if the world matrix is up-to-date for this node and all its ancestors
   */
  isWorldMatrixUpToDateRecursively() {
    if (this.Vf) {
      if (this.Lf) {
        const result = this.Lf.isWorldMatrixUpToDateRecursively();
        return result;
      }
      return true;
    }
    return false;
  }
  /**
   * Recursively calculates the world matrix from this node up to the root.
   *
   * The result is memoized into `_worldMatrix` for every node visited by the recursion, not only the
   * node that was requested. Without the write-back, processing children before their parents would
   * recompute the same ancestor matrices once per descendant.
   *
   * @returns The cached world matrix of this node
   */
  zg() {
    if (this.Vf) {
      return this._worldMatrix;
    }
    const transform = this.entity.getTransform();
    if (this.Lf == null || this.toMakeWorldMatrixTheSameAsLocalMatrix) {
      transform.getLocalMatrixInnerTo(this._worldMatrix);
    } else {
      const matrixFromAncestorToParent = this.Lf.zg();
      transform.getLocalMatrixInnerTo(_SceneGraphComponent.ig);
      MutableMatrix44.multiplyTo(matrixFromAncestorToParent, _SceneGraphComponent.ig, this._worldMatrix);
    }
    this.Vf = true;
    return this._worldMatrix;
  }
  /**
   * Recursively calculates the world matrix in rest pose from this node up to the root.
   * @returns The calculated world matrix in rest pose
   */
  Cg() {
    if (this.gg) {
      return this._worldMatrixRest;
    }
    const transform = this.entity.getTransform();
    if (this.Lf == null || this.toMakeWorldMatrixTheSameAsLocalMatrix) {
      transform.getLocalMatrixInnerTo(this._worldMatrixRest);
    } else {
      const matrixFromAncestorToParent = this.Lf.Cg();
      transform.getLocalMatrixInnerTo(_SceneGraphComponent.ig);
      MutableMatrix44.multiplyTo(matrixFromAncestorToParent, _SceneGraphComponent.ig, this._worldMatrixRest);
    }
    this.gg = true;
    return this._worldMatrixRest;
  }
  /**
   * Gets the world rotation quaternion by recursively combining local rotations.
   * This allocates a new quaternion. Use {@link getQuaternionRecursivelyTo}
   * when a pre-allocated output quaternion is available (e.g. in hot per-frame paths).
   * @returns The world rotation quaternion
   */
  getQuaternionRecursively() {
    return Quaternion.fromCopyQuaternion(this.getQuaternionRecursivelyTo(_SceneGraphComponent.Kg));
  }
  /**
   * Gets the world rotation quaternion by recursively combining local rotations
   * and stores the result in the given output quaternion without allocating.
   * @param out - The output quaternion to store the result
   * @returns The output quaternion containing the world rotation
   */
  getQuaternionRecursivelyTo(out) {
    const localRotation = this.entity.getTransform().localRotationInner;
    if (this.Lf == null) {
      return out.copyComponents(localRotation);
    }
    this.Lf.getQuaternionRecursivelyTo(_SceneGraphComponent.xg);
    return Quaternion.multiplyTo(_SceneGraphComponent.xg, localRotation, out);
  }
  /**
   * Gets the world position of this node.
   * @returns The world position as a Vector3
   */
  get worldPosition() {
    const zeroVector = _SceneGraphComponent.Fg;
    this.matrixInner.multiplyVector3To(zeroVector, _SceneGraphComponent.returnVector3);
    return _SceneGraphComponent.returnVector3;
  }
  /**
   * Transforms a local position to world space.
   * @param localPosition - The position in local space
   * @returns The position in world space
   */
  getWorldPositionOf(localPosition) {
    return this.matrixInner.multiplyVector3(localPosition);
  }
  /**
   * Transforms a local position to world space and stores the result in the output vector.
   * @param localPosition - The position in local space
   * @param out - The output vector to store the result
   * @returns The output vector containing the world position
   */
  getWorldPositionOfTo(localPosition, out) {
    return this.matrixInner.multiplyVector3To(localPosition, out);
  }
  /**
   * Transforms a world position to local space.
   * @param worldPosition - The position in world space
   * @returns The position in local space
   */
  getLocalPositionOf(worldPosition) {
    return Matrix44.invert(this.matrixInner).multiplyVector3(worldPosition);
  }
  /**
   * Transforms a world position to local space and stores the result in the output vector.
   * @param worldPosition - The position in world space
   * @param out - The output vector to store the result
   * @returns The output vector containing the local position
   */
  getLocalPositionOfTo(worldPosition, out) {
    return Matrix44.invertTo(this.matrixInner, _SceneGraphComponent.mg).multiplyVector3To(worldPosition, out);
  }
  /**
   * Gets the world-space AABB (Axis-Aligned Bounding Box) of this node.
   * @returns The world AABB of this node
   */
  getWorldAABB() {
    const aabb = new AABB();
    const meshComponent = this.entity.tryToGetMesh();
    if (Is.exist(meshComponent) && Is.exist(meshComponent.mesh)) {
      aabb.mergeAABB(meshComponent.mesh.AABB);
      AABB.multiplyMatrixTo(this.entity.getSceneGraph().matrixInner, aabb, _SceneGraphComponent.Xf);
    } else {
      _SceneGraphComponent.Xf.initialize();
    }
    const raymarchingComponent = this.entity.tryToGetRaymarching();
    if (Is.exist(raymarchingComponent)) {
      const raymarchingAABB = raymarchingComponent.calcWorldAABB();
      if (raymarchingAABB != null) {
        _SceneGraphComponent.Xf.mergeAABB(raymarchingAABB);
      }
    }
    return _SceneGraphComponent.Xf;
  }
  /**
   * Calculates the merged world AABB including all children.
   * @returns The merged world AABB of this node and all its descendants
   */
  calcWorldMergedAABB() {
    const aabb = this.getWorldAABB().clone();
    for (const child of this.children) {
      const childAABB = child.calcWorldMergedAABB();
      aabb.mergeAABB(childAABB);
    }
    this.tg = aabb;
    return aabb;
  }
  /**
   * Gets the cached merged world AABB, recalculating if dirty.
   * @returns The merged world AABB of this node and all its descendants
   */
  get worldMergedAABB() {
    if (this.$f) {
      this.calcWorldMergedAABB();
      this.$f = false;
      _SceneGraphComponent.Yf++;
      _SceneGraphComponent.Uf++;
    }
    return this.tg;
  }
  /**
   * Gets the world-space AABB with skeletal animation applied.
   * @returns The world AABB with skeletal transformations
   */
  getWorldAABBWithSkeletal() {
    const aabb = new AABB();
    const meshComponent = this.entity.tryToGetMesh();
    if (Is.exist(meshComponent) && Is.exist(meshComponent.mesh)) {
      aabb.mergeAABB(meshComponent.mesh.AABB);
      AABB.multiplyMatrixTo(
        this.entity.getSceneGraph().entityWorldMatrixWithSkeletalInner,
        aabb,
        _SceneGraphComponent.Xf
      );
    } else {
      _SceneGraphComponent.Xf.initialize();
    }
    const raymarchingComponent = this.entity.tryToGetRaymarching();
    if (Is.exist(raymarchingComponent)) {
      const raymarchingAABB = raymarchingComponent.calcWorldAABB();
      if (raymarchingAABB != null) {
        _SceneGraphComponent.Xf.mergeAABB(raymarchingAABB);
      }
    }
    return _SceneGraphComponent.Xf;
  }
  /**
   * Calculates the merged world AABB with skeletal animation including all children.
   * @returns The merged world AABB with skeletal transformations
   */
  calcWorldMergedAABBWithSkeletal() {
    const aabb = this.getWorldAABBWithSkeletal().clone();
    for (const child of this.children) {
      const childAABB = child.calcWorldMergedAABBWithSkeletal();
      aabb.mergeAABB(childAABB);
    }
    this.jg = aabb;
    return aabb;
  }
  /**
   * Gets the cached merged world AABB with skeletal animation, recalculating if dirty.
   * @returns The merged world AABB with skeletal transformations
   */
  get worldMergedAABBWithSkeletal() {
    if (this._f) {
      this.calcWorldMergedAABBWithSkeletal();
      this._f = false;
      _SceneGraphComponent.Yf++;
      _SceneGraphComponent.Uf++;
    }
    return this.jg;
  }
  /**
   * Performs ray casting against all mesh and raymarching components in this hierarchy.
   *
   * @param srcPointInWorld - The ray origin point in world space
   * @param directionInWorld - The ray direction vector in world space (should be normalized)
   * @param dotThreshold - Threshold for triangle-ray intersection angle (default: 0)
   * @param ignoreMeshComponents - Array of mesh components to exclude from ray casting (default: [])
   * @returns Ray casting result containing intersection information
   */
  castRay(srcPointInWorld, directionInWorld, dotThreshold = 0, ignoreMeshComponents = []) {
    const collectedSgComponents = flattenHierarchy(this, false);
    const meshComponents = [];
    for (const sg of collectedSgComponents) {
      const mesh = sg.entity.tryToGetMesh();
      if (mesh) {
        meshComponents.push(mesh);
      }
    }
    let rayDistance = Number.MAX_VALUE;
    let intersectedPosition;
    let selectedMeshComponent;
    let selectedRaymarchingComponent;
    let u = 0;
    let v = 0;
    for (const meshComponent of meshComponents) {
      if (!meshComponent.entity.getSceneGraph().isVisible) {
        continue;
      }
      if (!meshComponent.isPickable) {
        continue;
      }
      if (ignoreMeshComponents.indexOf(meshComponent) !== -1) {
        continue;
      }
      const result = meshComponent.castRay(srcPointInWorld, directionInWorld, dotThreshold);
      if (Is.defined(result.data) && result.data.t < rayDistance) {
        rayDistance = result.data.t;
        intersectedPosition = result.data.position;
        selectedMeshComponent = meshComponent;
        selectedRaymarchingComponent = void 0;
        u = result.data.u;
        v = result.data.v;
      }
    }
    for (const sg of collectedSgComponents) {
      const raymarchingComponent = sg.entity.tryToGetRaymarching();
      if (raymarchingComponent == null || !raymarchingComponent.isPickable || !sg.isVisible) {
        continue;
      }
      const result = raymarchingComponent.castRay(srcPointInWorld, directionInWorld);
      if (result != null && result.t < rayDistance) {
        rayDistance = result.t;
        intersectedPosition = result.position;
        selectedMeshComponent = void 0;
        selectedRaymarchingComponent = raymarchingComponent;
        u = 0;
        v = 0;
      }
    }
    if ((Is.exist(selectedMeshComponent) || Is.exist(selectedRaymarchingComponent)) && Is.exist(intersectedPosition)) {
      return {
        result: true,
        data: {
          t: rayDistance,
          u,
          v,
          position: intersectedPosition,
          selectedMeshComponent,
          selectedRaymarchingComponent
        }
      };
    }
    return {
      result: false
    };
  }
  /**
   * Performs ray casting from screen coordinates against all mesh and raymarching components in this hierarchy.
   *
   * @param x - Screen x coordinate
   * @param y - Screen y coordinate
   * @param camera - The camera component to use for screen-to-world projection
   * @param viewport - Viewport rectangle as Vector4 (x, y, width, height)
   * @param dotThreshold - Threshold for triangle-ray intersection angle (default: 0)
   * @param ignoreMeshComponents - Array of mesh components to exclude from ray casting (default: [])
   * @returns Ray casting result containing intersection information in world space
   */
  castRayFromScreen(x, y, camera, viewport, dotThreshold = 0, ignoreMeshComponents = []) {
    const collectedSgComponents = flattenHierarchy(this, false);
    const meshComponents = [];
    for (const sg of collectedSgComponents) {
      const mesh = sg.entity.tryToGetMesh();
      if (mesh) {
        meshComponents.push(mesh);
      }
    }
    let rayDistance = Number.MAX_VALUE;
    let intersectedPosition;
    let selectedMeshComponent;
    let selectedRaymarchingComponent;
    let u = 0;
    let v = 0;
    for (const meshComponent of meshComponents) {
      if (!meshComponent.entity.getSceneGraph().isVisible) {
        continue;
      }
      if (!meshComponent.isPickable) {
        continue;
      }
      if (ignoreMeshComponents.indexOf(meshComponent) !== -1) {
        continue;
      }
      const result = meshComponent.castRayFromScreenInWorld(x, y, camera, viewport, dotThreshold);
      if (Is.defined(result.data) && result.data.t < rayDistance) {
        rayDistance = result.data.t;
        intersectedPosition = result.data.position;
        selectedMeshComponent = meshComponent;
        selectedRaymarchingComponent = void 0;
        u = result.data.u;
        v = result.data.v;
      }
    }
    for (const sg of collectedSgComponents) {
      const raymarchingComponent = sg.entity.tryToGetRaymarching();
      if (raymarchingComponent == null || !raymarchingComponent.isPickable || !sg.isVisible) {
        continue;
      }
      const result = raymarchingComponent.castRayFromScreen(x, y, camera, viewport);
      if (result.result && result.data != null && result.data.t < rayDistance) {
        rayDistance = result.data.t;
        intersectedPosition = result.data.position;
        selectedMeshComponent = void 0;
        selectedRaymarchingComponent = raymarchingComponent;
        u = 0;
        v = 0;
      }
    }
    if ((Is.exist(selectedMeshComponent) || Is.exist(selectedRaymarchingComponent)) && Is.exist(intersectedPosition)) {
      return {
        result: true,
        data: {
          t: rayDistance,
          u,
          v,
          position: intersectedPosition,
          selectedMeshComponent,
          selectedRaymarchingComponent
        }
      };
    }
    return {
      result: false
    };
  }
  /**
   * Loads the component and moves to the Logic stage.
   */
  $load() {
    this.moveStageTo(ProcessStage.Logic);
  }
  /**
   * Executes logic stage processing including matrix updates and gizmo updates.
   */
  $logic() {
    if (this.ug === this.fg && this.Vf && !this.Wf && this.vg === this.c.componentRepository._componentCreationCount) {
      return;
    }
    if (this.Lc === TransformComponent.getUpdateCount(this.c)) {
      return;
    }
    this.logicForce();
    this.Lc = TransformComponent.getUpdateCount(this.c);
  }
  logicForce() {
    this.matrixInner;
    if (this.entity.tryToGetMesh() != null) {
      this.normalMatrixInner;
    }
    this.Tg();
    this.ug = this.fg;
    this.vg = this.c.componentRepository._componentCreationCount;
  }
  /**
   * Updates all active gizmos for this scene graph node.
   */
  Tg() {
    if (!this.Wf) {
      return;
    }
    if (Is.exist(this.Qf) && this.Qf.isSetup && this.Qf.isVisible) {
      this.Qf._update();
    }
    if (Is.exist(this.Rf) && this.Rf.isSetup && this.Rf.isVisible) {
      this.Rf._update();
    }
    this.Dg();
    if (Is.exist(this.Sf) && this.Sf.isSetup && this.Sf.isVisible) {
      this.Sf._update();
    }
  }
  /**
   * Updates the translation, rotation and scale gizmos.
   * Their size depends on the camera, so this is also called when only the camera changed.
   */
  Dg() {
    if (Is.exist(this.Nf) && this.Nf.isSetup && this.Nf.isVisible) {
      this.Nf._update();
    }
    if (Is.exist(this.Mf) && this.Mf.isSetup && this.Mf.isVisible) {
      this.Mf._update();
    }
    if (Is.exist(this.Of) && this.Of.isSetup && this.Of.isVisible) {
      this.Of._update();
    }
  }
  /**
   * Checks whether any transform gizmo is set up and visible on this node.
   * @returns True if at least one of the translation/rotation/scale gizmos is visible
   */
  Ug() {
    return Is.exist(this.Nf) && this.Nf.isSetup && this.Nf.isVisible || Is.exist(this.Mf) && this.Mf.isSetup && this.Mf.isVisible || Is.exist(this.Of) && this.Of.isSetup && this.Of.isVisible;
  }
  /**
   * Registers this node as an owner of a visible transform gizmo so that the
   * gizmos can be rescaled when only the camera changed.
   */
  og() {
    const engineUid = this.c.objectUID;
    let owners = _SceneGraphComponent.ag.get(engineUid);
    if (owners == null) {
      owners = /* @__PURE__ */ new Set();
      _SceneGraphComponent.ag.set(engineUid, owners);
    }
    owners.add(this);
  }
  /**
   * Removes this node from the transform gizmo registry when no transform gizmo is visible.
   */
  pg() {
    var _a;
    if (!this.Ug()) {
      (_a = _SceneGraphComponent.ag.get(this.c.objectUID)) == null ? void 0 : _a.delete(this);
    }
  }
  /**
   * Re-applies the screen-space gizmo scale after the camera has been updated.
   *
   * The transform gizmos keep a constant on-screen size, so they must be rescaled whenever the
   * camera changes. SceneGraphComponent (TID 4) is processed before CameraComponent (TID 9) in
   * the Logic stage, so this is called by the Engine right after the Logic stage has finished,
   * which also covers frames in which the Engine skips the Logic stage entirely.
   *
   * @param engine - The engine whose current camera may have changed
   * @internal
   */
  static _updateTransformGizmosByCameraChange(engine) {
    const componentSID = CameraComponent.getCurrent(engine);
    const updateCount = CameraComponent.getCurrentCameraUpdateCount(engine);
    const engineUid = engine.objectUID;
    const lastCameraState = _SceneGraphComponent.ng.get(engineUid);
    if (lastCameraState != null && lastCameraState.componentSID === componentSID && lastCameraState.updateCount === updateCount) {
      return;
    }
    _SceneGraphComponent.ng.set(engineUid, { componentSID, updateCount });
    const owners = _SceneGraphComponent.ag.get(engineUid);
    if (owners == null) {
      return;
    }
    for (const sceneGraph of owners) {
      sceneGraph.Dg();
    }
  }
  /**
   * Sets the world position without updating physics simulation.
   * @param vec - The world position to set
   */
  setPositionWithoutPhysics(vec) {
    if (Is.not.exist(this.Lf)) {
      this.entity.getTransform().localPositionWithoutPhysics = vec;
    } else {
      MutableMatrix44.invertTo(this.Lf.entity.getSceneGraph().matrixInner, _SceneGraphComponent.mg);
      this.entity.getTransform().localPositionWithoutPhysics = _SceneGraphComponent.mg.multiplyVector3(vec);
    }
  }
  /**
   * Sets the world position and updates physics simulation if present.
   * @param vec - The world position to set
   */
  set position(vec) {
    this.setPositionWithoutPhysics(vec);
    this.setPositionToPhysics(vec);
  }
  /**
   * Updates the physics simulation with the new position.
   * @param vec - The world position to set in physics
   */
  setPositionToPhysics(vec) {
    var _a, _b;
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== void 0) {
      if (physicsComponent.strategy !== void 0) {
        (_b = (_a = physicsComponent.strategy).setPosition) == null ? void 0 : _b.call(_a, vec);
      }
    }
    this.lg(true, false, false);
  }
  /**
   * Gets the world position of this node.
   * @returns The world position
   */
  get position() {
    return this.matrixInner.getTranslate();
  }
  /**
   * Gets the world position and stores it in the output vector.
   * @param outVec - The output vector to store the position
   * @returns The output vector containing the world position
   */
  getPositionTo(outVec) {
    return this.matrixInner.getTranslateTo(outVec);
  }
  /**
   * Gets the world position in rest pose.
   * @returns The world position in rest pose
   */
  get positionRest() {
    return this.matrixRestInner.getTranslate();
  }
  /**
   * Gets the world position in rest pose and stores it in the output vector.
   * @param outVec - The output vector to store the position
   * @returns The output vector containing the world position in rest pose
   */
  getPositionRestTo(outVec) {
    return this.matrixRestInner.getTranslateTo(outVec);
  }
  /**
   * Sets the world rotation using Euler angles and updates physics simulation if present.
   * @param vec - The Euler angles (in radians) to set
   */
  set eulerAngles(vec) {
    if (Is.not.exist(this.Lf)) {
      this.entity.getTransform().localEulerAnglesWithoutPhysics = vec;
    } else {
      const quat = Quaternion.fromMatrix(this.Lf.entity.getSceneGraph().matrixInner);
      const invQuat = Quaternion.invert(quat);
      const rotation = Quaternion.fromMatrix(Matrix44.rotate(vec));
      const result = Quaternion.multiply(rotation, invQuat);
      this.entity.getTransform().localEulerAnglesWithoutPhysics = result.toEulerAngles();
    }
    this.setEulerAnglesToPhysics(vec);
  }
  /**
   * Updates the physics simulation with the new Euler angles.
   * @param vec - The Euler angles (in radians) to set in physics
   */
  setEulerAnglesToPhysics(vec) {
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== void 0) {
      if (physicsComponent.strategy !== void 0) {
        const strategy = physicsComponent.strategy;
        if (strategy.setEulerAngle != null) {
          strategy.setEulerAngle(vec);
        } else if (strategy.setRotation != null) {
          strategy.setRotation(Quaternion.fromMatrix(Matrix44.rotate(vec)));
        }
      }
    }
    this.Eg();
  }
  /**
   * Gets the world rotation as Euler angles.
   * @returns The world rotation as Euler angles (in radians)
   */
  get eulerAngles() {
    return this.matrixInner.toEulerAngles();
  }
  /**
   * Sets the world rotation without updating physics simulation.
   * @param quat - The quaternion rotation to set
   */
  setRotationWithoutPhysics(quat) {
    if (Is.not.exist(this.Lf)) {
      this.entity.getTransform().localRotationWithoutPhysics = quat;
    } else {
      const quatInner = this.Lf.entity.getSceneGraph().rotation;
      const invQuat = Quaternion.invert(quatInner);
      this.entity.getTransform().localRotationWithoutPhysics = Quaternion.multiply(quat, invQuat);
    }
  }
  /**
   * Sets the world rotation and updates physics simulation if present.
   * @param quat - The quaternion rotation to set
   */
  set rotation(quat) {
    this.setRotationWithoutPhysics(quat);
    this.setRotationToPhysics(quat);
  }
  /**
   * Updates the physics simulation with the new rotation.
   * @param quat - The quaternion rotation to set in physics
   */
  setRotationToPhysics(quat) {
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== void 0) {
      if (physicsComponent.strategy !== void 0) {
        const strategy = physicsComponent.strategy;
        if (strategy.setRotation != null) {
          strategy.setRotation(quat);
        } else if (strategy.setEulerAngle != null) {
          strategy.setEulerAngle(quat.toEulerAnglesTo(_SceneGraphComponent.yg));
        }
      }
    }
    this.Eg();
  }
  Eg() {
    var _a;
    const strategy = (_a = this.entity.tryToGetPhysics()) == null ? void 0 : _a.strategy;
    if ((strategy == null ? void 0 : strategy.setScale) != null) {
      this.matrixInner;
      this.setWorldMatrixDirty();
      strategy.setScale(this._getPhysicsWorldScale(this.matrixInner));
    }
    this.lg(true, true, true);
  }
  /**
   * Updates the cached world rotation if it is dirty.
   * This avoids repeated recursive traversal across the hierarchy.
   */
  qg() {
    const localRotation = this.entity.getTransform().localRotationInner;
    if (this.Lf == null || this.toMakeWorldMatrixTheSameAsLocalMatrix) {
      if (!this.Zf) {
        this._worldRotation.copyComponents(localRotation);
        this.Zf = true;
      }
      return this._worldRotation;
    }
    if (!this.Zf) {
      Quaternion.multiplyTo(this.Lf.qg(), localRotation, this._worldRotation);
      this.Zf = true;
    }
    return this._worldRotation;
  }
  /**
   * Gets the world rotation as a quaternion.
   * @returns The world rotation quaternion
   */
  get rotation() {
    return this.rotationInner.clone();
  }
  get rotationInner() {
    if (this.Lf == null || this.toMakeWorldMatrixTheSameAsLocalMatrix) {
      return this.entity.getTransform().localRotationInner;
    }
    return this.qg();
  }
  /**
   * Gets the world rotation and stores it in the output quaternion.
   * @param outQuat - The output quaternion to store the rotation
   * @returns The output quaternion containing the world rotation
   */
  getRotationTo(outQuat) {
    const worldRotation = this.qg();
    outQuat.setComponents(worldRotation._v[0], worldRotation._v[1], worldRotation._v[2], worldRotation._v[3]);
    return outQuat;
  }
  /**
   * Gets the world rotation in rest pose.
   * @returns The world rotation quaternion in rest pose
   */
  get rotationRest() {
    const parent = this.parent;
    if (parent != null) {
      return Quaternion.multiply(parent.rotationRest, this.entity.getTransform().localRotationRestInner);
    }
    return this.entity.getTransform().localRotationRestInner;
  }
  /**
   * Gets the world rotation in rest pose with conditional termination.
   * @param endFn - Function to determine if recursion should stop at this node
   * @returns The world rotation quaternion in rest pose
   */
  getRotationRest(endFn) {
    const parent = this.parent;
    if (parent != null && !endFn(this)) {
      return Quaternion.multiply(parent.getRotationRest(endFn), this.entity.getTransform().localRotationRestInner);
    }
    return Quaternion.identity();
  }
  /**
   * Sets the world scale and updates physics simulation if present.
   * @param vec - The scale vector to set
   */
  set scale(vec) {
    if (Is.not.exist(this.Lf)) {
      this.entity.getTransform().localScaleWithoutPhysics = vec;
    } else {
      const mat = this.Lf.entity.getSceneGraph().matrix;
      mat._v[12] = 0;
      mat._v[13] = 0;
      mat._v[14] = 0;
      const invMat = MutableMatrix44.invert(mat);
      this.entity.getTransform().localScaleWithoutPhysics = invMat.multiplyVector3(vec);
    }
    this.setScaleToPhysics(vec);
  }
  /**
   * Updates the physics simulation with the new scale.
   * @param vec - The scale vector to set in physics
   */
  setScaleToPhysics(vec) {
    var _a, _b;
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== void 0) {
      if (physicsComponent.strategy !== void 0) {
        (_b = (_a = physicsComponent.strategy).setScale) == null ? void 0 : _b.call(_a, vec);
      }
    }
    this.lg(true, true, true);
  }
  /**
   * Gets the world scale of this node.
   * @returns The world scale vector
   */
  get scale() {
    return this.matrixInner.getScale();
  }
  /**
   * Resolves world-scale magnitudes with signs relative to the entity's proper world rotation.
   * Physics bodies use that rotation separately, so reflected local offsets need these signs.
   *
   * The returned vector is a shared reusable instance, so callers must copy it
   * when they need to keep the values around.
   * @internal
   */
  _getPhysicsWorldScale(matrix = this.matrixInner) {
    const rotation = this.getQuaternionRecursivelyTo(_SceneGraphComponent.Lg);
    const axisX = rotation.transformVector3To(_SceneGraphComponent.Gg, _SceneGraphComponent.Ng);
    const axisY = rotation.transformVector3To(_SceneGraphComponent.Hg, _SceneGraphComponent.Og);
    const axisZ = rotation.transformVector3To(_SceneGraphComponent.Ig, _SceneGraphComponent.Pg);
    const scale = matrix.getScaleTo(_SceneGraphComponent.Qg);
    const projectionX = matrix.m00 * axisX.x + matrix.m10 * axisX.y + matrix.m20 * axisX.z;
    const projectionY = matrix.m01 * axisY.x + matrix.m11 * axisY.y + matrix.m21 * axisY.z;
    const projectionZ = matrix.m02 * axisZ.x + matrix.m12 * axisZ.y + matrix.m22 * axisZ.z;
    return _SceneGraphComponent.Rg.setComponents(
      projectionX < 0 ? -scale.x : scale.x,
      projectionY < 0 ? -scale.y : scale.y,
      projectionZ < 0 ? -scale.z : scale.z
    );
  }
  /**
   * Creates a shallow copy of a child scene graph component.
   * @param child - The child component to copy
   * @returns A new scene graph entity with copied component
   */
  Vg(child) {
    const newChild = child.entity.engine.entityRepository._shallowCopyEntityInner(child.entity);
    newChild.getSceneGraph().Lf = this;
    _SceneGraphComponent.bg();
    return newChild;
  }
  /**
   * Performs a shallow copy from another SceneGraphComponent.
   * @param component_ - The source component to copy from
   */
  _shallowCopyFrom(component_) {
    const component = component_;
    this.Lf = component.Lf;
    this.Pf = [];
    _SceneGraphComponent.bg();
    this.Tf = 0;
    for (let i = 0; i < component.Pf.length; i++) {
      const copyChild = this.Vg(component.Pf[i]).getSceneGraph();
      this.Pf.push(copyChild);
      this.cg(copyChild.Tf);
    }
    this.dg = component.dg.concat();
    this.eg = component.eg;
    this._worldMatrix.copyComponents(component._worldMatrix);
    this._previousWorldMatrix.copyComponents(component._previousWorldMatrix);
    this._worldMatrixRest.copyComponents(component._worldMatrixRest);
    this._normalMatrix.copyComponents(component._normalMatrix);
    this.Vf = false;
    this.gg = false;
    this.hg = false;
    this.Zf = false;
    this.fg++;
    this.jg = component.jg.clone();
    this.$f = true;
    this._f = true;
    this._isVisible.copyComponents(component._isVisible);
    this._isBillboard.copyComponents(component._isBillboard);
    this.kg = component.kg;
    this.Wd = component.Wd;
    this.toMakeWorldMatrixTheSameAsLocalMatrix = component.toMakeWorldMatrixTheSameAsLocalMatrix;
    this.isRootJoint = component.isRootJoint;
    this.jointIndex = component.jointIndex;
  }
  /**
   * Gets the entity which has this component.
   * @returns The entity which has this component
   */
  get entity() {
    return this.c.entityRepository.getEntity(this.Qb);
  }
  /**
   * Sets the coordinate space for transformation gizmos.
   * @param space - The coordinate space ('local' or 'world')
   */
  setTransformGizmoSpace(space) {
    var _a, _b, _c;
    this.kg = space;
    (_a = this.Nf) == null ? void 0 : _a.setSpace(space);
    (_b = this.Mf) == null ? void 0 : _b.setSpace(space);
    (_c = this.Of) == null ? void 0 : _c.setSpace(space);
  }
  /**
   * Destroys this component and cleans up resources.
   */
  _destroy() {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    super._destroy();
    _SceneGraphComponent.bg();
    (_a = _SceneGraphComponent.ag.get(this.c.objectUID)) == null ? void 0 : _a.delete(this);
    (_b = this.Qf) == null ? void 0 : _b._destroy();
    (_c = this.Rf) == null ? void 0 : _c._destroy();
    (_d = this.Nf) == null ? void 0 : _d._destroy();
    (_e = this.Mf) == null ? void 0 : _e._destroy();
    (_f = this.Of) == null ? void 0 : _f._destroy();
    (_g = this.Sf) == null ? void 0 : _g._destroy();
    (_h = this.parent) == null ? void 0 : _h.removeChild(this);
    this.children.forEach((child) => {
      var _a2;
      return (_a2 = child.parent) == null ? void 0 : _a2.removeChild(child);
    });
  }
  /**
   * Adds this component to an entity and extends it with SceneGraph functionality.
   * @param base - The target entity to extend
   * @param _componentClass - The component class being added (unused)
   * @returns The extended entity with SceneGraph methods
   */
  addThisComponentToEntity(base, _componentClass) {
    class SceneGraphEntity extends base.constructor {
      /**
       * Gets the scene graph component for this entity.
       * @returns The scene graph component instance
       */
      getSceneGraph() {
        if (this.rg === void 0) {
          this.rg = this.getComponentByComponentTID(
            WellKnownComponentTIDs.SceneGraphComponentTID
          );
        }
        return this.rg;
      }
      /**
       * Gets the parent scene graph component of this entity.
       * @returns The parent scene graph component, or undefined if this is a root entity
       */
      get parent() {
        return this.getSceneGraph().parent;
      }
      /**
       * Gets the world transformation matrix of this entity.
       * @returns The world transformation matrix
       */
      get matrix() {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.matrix;
      }
      /**
       * Gets the internal mutable world transformation matrix of this entity.
       * @returns The internal world transformation matrix
       */
      get matrixInner() {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.matrixInner;
      }
      /**
       * Gets the world position of this entity.
       * @returns The world position vector
       */
      get position() {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.position;
      }
      /**
       * Sets the world position of this entity.
       * @param vec - The new world position vector
       */
      set position(vec) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.position = vec;
      }
      /**
       * Gets the rest pose world position of this entity.
       * @returns The rest pose world position vector
       */
      get positionRest() {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.positionRest;
      }
      /**
       * Gets the world scale of this entity.
       * @returns The world scale vector
       */
      get scale() {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.scale;
      }
      /**
       * Sets the world scale of this entity.
       * @param vec - The new world scale vector
       */
      set scale(vec) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.scale = vec;
      }
      /**
       * Gets the world euler angles of this entity.
       * @returns The world euler angles vector
       */
      get eulerAngles() {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.eulerAngles;
      }
      /**
       * Sets the world euler angles of this entity.
       * @param vec - The new world euler angles vector
       */
      set eulerAngles(vec) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.eulerAngles = vec;
      }
      /**
       * Gets the world rotation quaternion of this entity.
       * @returns The world rotation quaternion
       */
      get rotation() {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.rotation;
      }
      /**
       * Sets the world rotation quaternion of this entity.
       * @param quat - The new world rotation quaternion
       */
      set rotation(quat) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.rotation = quat;
      }
      /**
       * Gets the rest pose world rotation quaternion of this entity.
       * @returns The rest pose world rotation quaternion
       */
      get rotationRest() {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.rotationRest;
      }
      /**
       * Adds a child scene graph component to this entity.
       * @param sg - The scene graph component to add as a child
       * @param keepPoseInWorldSpace - Whether to keep the child's world pose
       */
      addChild(sg, keepPoseInWorldSpace = false) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.addChild(sg, keepPoseInWorldSpace);
      }
      /**
       * Gets all child scene graph components of this entity.
       * @returns An array of child scene graph components
       */
      get children() {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.children;
      }
      /**
       * Removes a child scene graph component from this entity.
       * @param sg - The scene graph component to remove from children
       */
      removeChild(sg) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.removeChild(sg);
      }
    }
    applyMixins(base, SceneGraphEntity);
    return base;
  }
  /**
   * Cleans up static resources associated with the specified engine.
   * @param engine - The engine instance to clean up resources for
   * @internal
   */
  static _cleanupForEngine(engine) {
    _SceneGraphComponent.zd.delete(engine);
    _SceneGraphComponent.ag.delete(engine.objectUID);
    _SceneGraphComponent.ng.delete(engine.objectUID);
  }
};
_SceneGraphComponent.sg = 0;
/**
 * Validity epoch of the per-node `__aabbDirtyChainEpoch` marks. Advancing it invalidates all marks at
 * once; this is required whenever an AABB-dirty flag is cleared or a parent-child link changes, since
 * either can break the "this node and all ancestors are AABB-dirty" guarantee of a mark.
 */
_SceneGraphComponent.Yf = 1;
/**
 * Validity epoch of the per-node `__aabbDirtyChainEpochWithSkeletal` marks. Kept apart from
 * `__aabbDirtyChainEpoch` because a chain marked by {@link setWorldAABBDirtyWithSkeletalParentRecursively}
 * only guarantees the skeletal flag, not the non-skeletal one.
 */
_SceneGraphComponent.Uf = 1;
_SceneGraphComponent.Fg = Vector3.zero();
_SceneGraphComponent.Gg = Vector3.fromCopy3(1, 0, 0);
_SceneGraphComponent.Hg = Vector3.fromCopy3(0, 1, 0);
_SceneGraphComponent.Ig = Vector3.fromCopy3(0, 0, 1);
_SceneGraphComponent.returnVector3 = MutableVector3.zero();
_SceneGraphComponent.wg = [];
_SceneGraphComponent.invertedMatrix44 = MutableMatrix44.fromCopyArray16ColumnMajor([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0
]);
_SceneGraphComponent.mg = MutableMatrix44.identity();
_SceneGraphComponent.ig = MutableMatrix44.identity();
_SceneGraphComponent.Jg = MutableMatrix44.identity();
_SceneGraphComponent.xg = MutableQuaternion.identity();
_SceneGraphComponent.Kg = MutableQuaternion.identity();
_SceneGraphComponent.Lg = MutableQuaternion.identity();
_SceneGraphComponent.Mg = MutableQuaternion.identity();
_SceneGraphComponent.Ng = MutableVector3.zero();
_SceneGraphComponent.Og = MutableVector3.zero();
_SceneGraphComponent.Pg = MutableVector3.zero();
_SceneGraphComponent.Qg = MutableVector3.one();
_SceneGraphComponent.Rg = MutableVector3.one();
_SceneGraphComponent.yg = MutableVector3.zero();
_SceneGraphComponent.Sg = MutableVector3.zero();
/** Map to store update count per Engine instance for multi-engine support */
_SceneGraphComponent.zd = /* @__PURE__ */ new Map();
_SceneGraphComponent.Xf = new AABB();
/** Scene graphs that currently own a visible transform gizmo, keyed by engine.objectUID. */
_SceneGraphComponent.ag = /* @__PURE__ */ new Map();
/** Last camera identity and update count applied to the transform gizmos, keyed by engine.objectUID. */
_SceneGraphComponent.ng = /* @__PURE__ */ new Map();
var SceneGraphComponent = _SceneGraphComponent;
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "worldMatrix",
  dataClassType: MutableMatrix44,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Mat4,
  componentType: ComponentType.Float,
  initValues: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
});
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "normalMatrix",
  dataClassType: MutableMatrix33,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Mat3,
  componentType: ComponentType.Float,
  initValues: [1, 0, 0, 0, 1, 0, 0, 0, 1]
});
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "isVisible",
  dataClassType: MutableScalar,
  shaderType: ShaderType.VertexShader,
  compositionType: CompositionType.Scalar,
  componentType: ComponentType.Float,
  initValues: [1],
  convertToBool: true
});
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "isBillboard",
  dataClassType: MutableScalar,
  shaderType: ShaderType.VertexShader,
  compositionType: CompositionType.Scalar,
  componentType: ComponentType.Float,
  initValues: [0],
  convertToBool: true
});
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "previousWorldMatrix",
  dataClassType: MutableMatrix44,
  shaderType: ShaderType.VertexShader,
  compositionType: CompositionType.Mat4,
  componentType: ComponentType.Float,
  initValues: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
});
export {
  SceneGraphComponent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgQ29tcG9uZW50U0lELCBDb21wb25lbnRUSUQsIEVudGl0eVVJRCB9IGZyb20gJy4uLy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2NvcmUvQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgSUVudGl0eSB9IGZyb20gJy4uLy4uL2NvcmUvRW50aXR5JztcbmltcG9ydCB7IGFwcGx5TWl4aW5zLCB0eXBlIEVudGl0eVJlcG9zaXRvcnkgfSBmcm9tICcuLi8uLi9jb3JlL0VudGl0eVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgQnVmZmVyVXNlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQnVmZmVyVXNlJztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBQcm9jZXNzU3RhZ2UgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Qcm9jZXNzU3RhZ2UnO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclR5cGUnO1xuaW1wb3J0IHR5cGUgeyBSYXljYXN0UmVzdWx0RXgyIH0gZnJvbSAnLi4vLi4vZ2VvbWV0cnkvdHlwZXMvR2VvbWV0cnlUeXBlcyc7XG5pbXBvcnQgdHlwZSB7IEFBQkJHaXptbyB9IGZyb20gJy4uLy4uL2dpem1vcy9BQUJCR2l6bW8nO1xuaW1wb3J0IHsgX2dldEdpem1vQ2xhc3MgfSBmcm9tICcuLi8uLi9naXptb3MvR2l6bW9SZWdpc3RyeSc7XG5pbXBvcnQgdHlwZSB7IEpvaW50R2l6bW8gfSBmcm9tICcuLi8uLi9naXptb3MvSm9pbnRHaXptbyc7XG5pbXBvcnQgdHlwZSB7IExvY2F0b3JHaXptbyB9IGZyb20gJy4uLy4uL2dpem1vcy9Mb2NhdG9yR2l6bW8nO1xuaW1wb3J0IHR5cGUgeyBSb3RhdGlvbkdpem1vIH0gZnJvbSAnLi4vLi4vZ2l6bW9zL1JvdGF0aW9uR2l6bW8nO1xuaW1wb3J0IHR5cGUgeyBTY2FsZUdpem1vIH0gZnJvbSAnLi4vLi4vZ2l6bW9zL1NjYWxlR2l6bW8nO1xuaW1wb3J0IHR5cGUgeyBUcmFuc2xhdGlvbkdpem1vIH0gZnJvbSAnLi4vLi4vZ2l6bW9zL1RyYW5zbGF0aW9uR2l6bW8nO1xuaW1wb3J0IHR5cGUgeyBJU2NlbmVHcmFwaEVudGl0eSB9IGZyb20gJy4uLy4uL2hlbHBlcnMvRW50aXR5SGVscGVyJztcbmltcG9ydCB7IEFBQkIgfSBmcm9tICcuLi8uLi9tYXRoL0FBQkInO1xuaW1wb3J0IHR5cGUgeyBJTWF0cml4NDQgfSBmcm9tICcuLi8uLi9tYXRoL0lNYXRyaXgnO1xuaW1wb3J0IHR5cGUgeyBJTXV0YWJsZVF1YXRlcm5pb24sIElRdWF0ZXJuaW9uIH0gZnJvbSAnLi4vLi4vbWF0aC9JUXVhdGVybmlvbic7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3IzIH0gZnJvbSAnLi4vLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE1hdHJpeDQ0IH0gZnJvbSAnLi4vLi4vbWF0aC9NYXRyaXg0NCc7XG5pbXBvcnQgeyBNdXRhYmxlTWF0cml4MzMgfSBmcm9tICcuLi8uLi9tYXRoL011dGFibGVNYXRyaXgzMyc7XG5pbXBvcnQgeyBNdXRhYmxlTWF0cml4NDQgfSBmcm9tICcuLi8uLi9tYXRoL011dGFibGVNYXRyaXg0NCc7XG5pbXBvcnQgeyBNdXRhYmxlUXVhdGVybmlvbiB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZVF1YXRlcm5pb24nO1xuaW1wb3J0IHsgTXV0YWJsZVNjYWxhciB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZVNjYWxhcic7XG5pbXBvcnQgeyBNdXRhYmxlVmVjdG9yMyB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZVZlY3RvcjMnO1xuaW1wb3J0IHsgUXVhdGVybmlvbiB9IGZyb20gJy4uLy4uL21hdGgvUXVhdGVybmlvbic7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB0eXBlIHsgVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uLy4uL21pc2MvSXMnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHR5cGUgeyBDb21wb25lbnRUb0NvbXBvbmVudE1ldGhvZHMgfSBmcm9tICcuLi9Db21wb25lbnRUeXBlcyc7XG5pbXBvcnQgdHlwZSB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi9NZXNoL01lc2hDb21wb25lbnQnO1xuaW1wb3J0IHsgVHJhbnNmb3JtQ29tcG9uZW50IH0gZnJvbSAnLi4vVHJhbnNmb3JtL1RyYW5zZm9ybUNvbXBvbmVudCc7XG5pbXBvcnQgeyBXZWxsS25vd25Db21wb25lbnRUSURzIH0gZnJvbSAnLi4vV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBmbGF0dGVuSGllcmFyY2h5IH0gZnJvbSAnLi9TY2VuZUdyYXBoT3BzJztcblxuLyoqXG4gKiBTY2VuZUdyYXBoQ29tcG9uZW50IGlzIGEgY29tcG9uZW50IHRoYXQgcmVwcmVzZW50cyBhIG5vZGUgaW4gdGhlIHNjZW5lIGdyYXBoLlxuICogSXQgbWFuYWdlcyBoaWVyYXJjaGljYWwgcmVsYXRpb25zaGlwcyBiZXR3ZWVuIGVudGl0aWVzIGFuZCBoYW5kbGVzIHdvcmxkIG1hdHJpeCBjYWxjdWxhdGlvbnMuXG4gKi9cbmV4cG9ydCBjbGFzcyBTY2VuZUdyYXBoQ29tcG9uZW50IGV4dGVuZHMgQ29tcG9uZW50IHtcbiAgcHJpdmF0ZSBfX3BhcmVudD86IFNjZW5lR3JhcGhDb21wb25lbnQ7XG4gIHByaXZhdGUgX19jaGlsZHJlbjogU2NlbmVHcmFwaENvbXBvbmVudFtdID0gW107XG4gIHByaXZhdGUgX19naXptb0NoaWxkcmVuOiBTY2VuZUdyYXBoQ29tcG9uZW50W10gPSBbXTtcbiAgLyoqIFRydWUgd2hpbGUgdGhpcyBub2RlIGlzIGF0dGFjaGVkIHRvIGl0cyBwYXJlbnQgYXMgYSBnaXptbyBjaGlsZCAoc2VlIF9hZGRHaXptb0NoaWxkKS4gKi9cbiAgcHJpdmF0ZSBfX2lzR2l6bW9DaGlsZCA9IGZhbHNlO1xuICBwcml2YXRlIF9fcGh5c2ljc0NvbXBvbmVudENvdW50SW5TdWJ0cmVlID0gMDtcbiAgcHJpdmF0ZSBzdGF0aWMgX19oaWVyYXJjaHlWZXJzaW9uID0gMDtcbiAgLyoqXG4gICAqIFZhbGlkaXR5IGVwb2NoIG9mIHRoZSBwZXItbm9kZSBgX19hYWJiRGlydHlDaGFpbkVwb2NoYCBtYXJrcy4gQWR2YW5jaW5nIGl0IGludmFsaWRhdGVzIGFsbCBtYXJrcyBhdFxuICAgKiBvbmNlOyB0aGlzIGlzIHJlcXVpcmVkIHdoZW5ldmVyIGFuIEFBQkItZGlydHkgZmxhZyBpcyBjbGVhcmVkIG9yIGEgcGFyZW50LWNoaWxkIGxpbmsgY2hhbmdlcywgc2luY2VcbiAgICogZWl0aGVyIGNhbiBicmVhayB0aGUgXCJ0aGlzIG5vZGUgYW5kIGFsbCBhbmNlc3RvcnMgYXJlIEFBQkItZGlydHlcIiBndWFyYW50ZWUgb2YgYSBtYXJrLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19hYWJiRGlydHlDaGFpbkVwb2NoID0gMTtcbiAgLyoqXG4gICAqIFZhbGlkaXR5IGVwb2NoIG9mIHRoZSBwZXItbm9kZSBgX19hYWJiRGlydHlDaGFpbkVwb2NoV2l0aFNrZWxldGFsYCBtYXJrcy4gS2VwdCBhcGFydCBmcm9tXG4gICAqIGBfX2FhYmJEaXJ0eUNoYWluRXBvY2hgIGJlY2F1c2UgYSBjaGFpbiBtYXJrZWQgYnkge0BsaW5rIHNldFdvcmxkQUFCQkRpcnR5V2l0aFNrZWxldGFsUGFyZW50UmVjdXJzaXZlbHl9XG4gICAqIG9ubHkgZ3VhcmFudGVlcyB0aGUgc2tlbGV0YWwgZmxhZywgbm90IHRoZSBub24tc2tlbGV0YWwgb25lLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19hYWJiRGlydHlDaGFpbkVwb2NoV2l0aFNrZWxldGFsID0gMTtcbiAgcHJpdmF0ZSBfd29ybGRNYXRyaXg6IE11dGFibGVNYXRyaXg0NCA9IE11dGFibGVNYXRyaXg0NC5kdW1teSgpO1xuICBwcml2YXRlIF93b3JsZE1hdHJpeFJlc3Q6IE11dGFibGVNYXRyaXg0NCA9IE11dGFibGVNYXRyaXg0NC5pZGVudGl0eSgpO1xuICBwcml2YXRlIF9ub3JtYWxNYXRyaXg6IE11dGFibGVNYXRyaXgzMyA9IE11dGFibGVNYXRyaXgzMy5kdW1teSgpO1xuICAvLyBUaGUgd29ybGQgbWF0cml4IG9mIHRoZSBwcmV2aW91cyBmcmFtZS4gV3JpdHRlbiBieSB0aGUgdGVtcG9yYWwgYW50aS1hbGlhc2luZyAoVGVtcG9yYWxBQVN5c3RlbSkgb25seTtcbiAgLy8gdGhlIG1vdGlvbiB2ZWN0b3IgcGFzcyByZWFkcyBpdCBmcm9tIHRoZSBHUFUgaW5zdGFuY2UgZGF0YS5cbiAgcHJpdmF0ZSBfcHJldmlvdXNXb3JsZE1hdHJpeDogTXV0YWJsZU1hdHJpeDQ0ID0gTXV0YWJsZU1hdHJpeDQ0LmR1bW15KCk7XG4gIHByaXZhdGUgX3dvcmxkUm90YXRpb246IE11dGFibGVRdWF0ZXJuaW9uID0gTXV0YWJsZVF1YXRlcm5pb24uaWRlbnRpdHkoKTtcbiAgcHJpdmF0ZSBfX2lzV29ybGRNYXRyaXhVcFRvRGF0ZSA9IGZhbHNlO1xuICAvKipcbiAgICogTW9ub3RvbmljYWxseSBpbmNyZWFzaW5nIGNvdW50ZXIgdGhhdCBhZHZhbmNlcyB3aGVuZXZlciB0aGlzIG5vZGUncyB3b3JsZCBtYXRyaXggaXMgaW52YWxpZGF0ZWQuXG4gICAqIENvbnN1bWVycyBzdWNoIGFzIFNrZWxldGFsQ29tcG9uZW50IHN1bSB0aGVzZSBjb3VudGVycyB0byBkZXRlY3Qgd2hldGhlciBhbnkgaW5wdXQgY2hhbmdlZC5cbiAgICovXG4gIHByaXZhdGUgX193b3JsZE1hdHJpeFZlcnNpb24gPSAwO1xuICBwcml2YXRlIF9faXNXb3JsZE1hdHJpeFJlc3RVcFRvRGF0ZSA9IGZhbHNlO1xuICBwcml2YXRlIF9faXNOb3JtYWxNYXRyaXhVcFRvRGF0ZSA9IGZhbHNlO1xuICBwcml2YXRlIF9faXNXb3JsZFJvdGF0aW9uVXBUb0RhdGUgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX3dvcmxkTWVyZ2VkQUFCQldpdGhTa2VsZXRhbCA9IG5ldyBBQUJCKCk7XG4gIHByaXZhdGUgX193b3JsZE1lcmdlZEFBQkIgPSBuZXcgQUFCQigpO1xuICBwcml2YXRlIF9faXNXb3JsZEFBQkJEaXJ0eSA9IHRydWU7XG4gIC8qKiBTZXBhcmF0ZSBkaXJ0eSBmbGFnOiB0aGUgc2tlbGV0YWwgYW5kIG5vbi1za2VsZXRhbCBtZXJnZWQgQUFCQnMgYXJlIGNhY2hlZCBpbmRlcGVuZGVudGx5LiAqL1xuICBwcml2YXRlIF9faXNXb3JsZEFBQkJEaXJ0eVdpdGhTa2VsZXRhbCA9IHRydWU7XG4gIC8qKlxuICAgKiBFcG9jaCBhdCB3aGljaCB0aGlzIG5vZGUgd2FzIGxhc3QgdmlzaXRlZCBieSB7QGxpbmsgc2V0V29ybGRBQUJCRGlydHlQYXJlbnRSZWN1cnNpdmVseX0uXG4gICAqIFdoaWxlIGl0IGVxdWFscyB0aGUgc3RhdGljIGVwb2NoLCB0aGlzIG5vZGUgYW5kIGFsbCBvZiBpdHMgYW5jZXN0b3JzIGFyZSBrbm93biB0byBiZSBBQUJCLWRpcnR5LFxuICAgKiBzbyBhbiB1cHdhcmQgcHJvcGFnYXRpb24gcmVhY2hpbmcgdGhpcyBub2RlIGNhbiBzdG9wIGhlcmUuXG4gICAqL1xuICBwcml2YXRlIF9fYWFiYkRpcnR5Q2hhaW5FcG9jaCA9IDA7XG4gIC8qKlxuICAgKiBFcG9jaCBhdCB3aGljaCB0aGlzIG5vZGUgd2FzIGxhc3QgdmlzaXRlZCBieSB7QGxpbmsgc2V0V29ybGRBQUJCRGlydHlXaXRoU2tlbGV0YWxQYXJlbnRSZWN1cnNpdmVseX0uXG4gICAqIFdoaWxlIGl0IGVxdWFscyB0aGUgc3RhdGljIGVwb2NoLCB0aGlzIG5vZGUgYW5kIGFsbCBvZiBpdHMgYW5jZXN0b3JzIGFyZSBrbm93biB0byBoYXZlIHRoZSBza2VsZXRhbFxuICAgKiBBQUJCIGRpcnR5LCBzbyBhbiB1cHdhcmQgcHJvcGFnYXRpb24gcmVhY2hpbmcgdGhpcyBub2RlIGNhbiBzdG9wIGhlcmUuXG4gICAqL1xuICBwcml2YXRlIF9fYWFiYkRpcnR5Q2hhaW5FcG9jaFdpdGhTa2VsZXRhbCA9IDA7XG4gIC8qKiBgX193b3JsZE1hdHJpeFZlcnNpb25gIHdoZW4gbG9naWNGb3JjZSBsYXN0IHJhbjsgd2hpbGUgdW5jaGFuZ2VkLCAkbG9naWMgaGFzIG5vdGhpbmcgdG8gdXBkYXRlLiAqL1xuICBwcml2YXRlIF9fc2V0dGxlZFdvcmxkTWF0cml4VmVyc2lvbiA9IC0xO1xuICAvKiogQ29tcG9uZW50IGNyZWF0aW9uIGNvdW50IHdoZW4gbG9naWNGb3JjZSBsYXN0IHJhbiAoYSBtZXNoIG1heSBoYXZlIGJlZW4gYXR0YWNoZWQgc2luY2UpLiAqL1xuICBwcml2YXRlIF9fc2V0dGxlZENvbXBvbmVudENyZWF0aW9uQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfaXNWaXNpYmxlOiBNdXRhYmxlU2NhbGFyID0gTXV0YWJsZVNjYWxhci5kdW1teSgpO1xuICBwcml2YXRlIF9pc0JpbGxib2FyZDogTXV0YWJsZVNjYWxhciA9IE11dGFibGVTY2FsYXIuZHVtbXkoKTtcbiAgcHJpdmF0ZSBfX2FhYmJHaXptbz86IEFBQkJHaXptbztcbiAgcHJpdmF0ZSBfX2xvY2F0b3JHaXptbz86IExvY2F0b3JHaXptbztcbiAgcHJpdmF0ZSBfX3RyYW5zbGF0aW9uR2l6bW8/OiBUcmFuc2xhdGlvbkdpem1vO1xuICBwcml2YXRlIF9fcm90YXRpb25HaXptbz86IFJvdGF0aW9uR2l6bW87XG4gIHByaXZhdGUgX19zY2FsZUdpem1vPzogU2NhbGVHaXptbztcbiAgcHJpdmF0ZSBfX2pvaW50R2l6bW8/OiBKb2ludEdpem1vO1xuICAvKiogVHJ1ZSB3aGVuIGFueSBnaXptbyBvZiB0aGlzIG5vZGUgaGFzIGJlZW4gc2V0IHVwOiBza2lwcyB0aGUgcGVyLWZyYW1lIGdpem1vIGNoZWNrcyBvZiBwbGFpbiBub2Rlcy4gKi9cbiAgcHJpdmF0ZSBfX2hhc0dpem1vcyA9IGZhbHNlO1xuICBwcml2YXRlIF9fdHJhbnNmb3JtR2l6bW9TcGFjZTogJ2xvY2FsJyB8ICd3b3JsZCcgPSAnd29ybGQnO1xuICBwcml2YXRlIF9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSAwO1xuICBwdWJsaWMgdG9NYWtlV29ybGRNYXRyaXhUaGVTYW1lQXNMb2NhbE1hdHJpeCA9IGZhbHNlO1xuICAvLyBTa2VsZXRhbFxuICBwdWJsaWMgaXNSb290Sm9pbnQgPSBmYWxzZTtcbiAgcHVibGljIGpvaW50SW5kZXggPSAtMTtcbiAgX2lzQ3VsbGVkID0gZmFsc2U7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fb3JpZ2luVmVjdG9yMyA9IFZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX2F4aXNYID0gVmVjdG9yMy5mcm9tQ29weTMoMSwgMCwgMCk7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fYXhpc1kgPSBWZWN0b3IzLmZyb21Db3B5MygwLCAxLCAwKTtcbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX19heGlzWiA9IFZlY3RvcjMuZnJvbUNvcHkzKDAsIDAsIDEpO1xuICBwcml2YXRlIHN0YXRpYyByZXR1cm5WZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3NjZW5lR3JhcGhzOiBXZWFrUmVmPFNjZW5lR3JhcGhDb21wb25lbnQ+W10gPSBbXTtcbiAgcHJpdmF0ZSBzdGF0aWMgaW52ZXJ0ZWRNYXRyaXg0NCA9IE11dGFibGVNYXRyaXg0NC5mcm9tQ29weUFycmF5MTZDb2x1bW5NYWpvcihbXG4gICAgMCwgMCwgMCwgMCwgMCwgMCwgMCwgMCwgMCwgMCwgMCwgMCwgMCwgMCwgMCwgMCxcbiAgXSk7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBfbWF0NCA9IE11dGFibGVNYXRyaXg0NC5pZGVudGl0eSgpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcF9tYXQ0XzMgPSBNdXRhYmxlTWF0cml4NDQuaWRlbnRpdHkoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBfbWF0NF80ID0gTXV0YWJsZU1hdHJpeDQ0LmlkZW50aXR5KCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wX3F1YXRfMCA9IE11dGFibGVRdWF0ZXJuaW9uLmlkZW50aXR5KCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wX3F1YXRfMSA9IE11dGFibGVRdWF0ZXJuaW9uLmlkZW50aXR5KCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wX3F1YXRfMiA9IE11dGFibGVRdWF0ZXJuaW9uLmlkZW50aXR5KCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wX3F1YXRfMyA9IE11dGFibGVRdWF0ZXJuaW9uLmlkZW50aXR5KCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wX3ZlYzNfMCA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBfdmVjM18xID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcF92ZWMzXzIgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wX21hdHJpeFNjYWxlID0gTXV0YWJsZVZlY3RvcjMub25lKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wX3BoeXNpY3NXb3JsZFNjYWxlID0gTXV0YWJsZVZlY3RvcjMub25lKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wX2V1bGVyID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcF90cmFuc2xhdGUgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG5cbiAgLyoqIE1hcCB0byBzdG9yZSB1cGRhdGUgY291bnQgcGVyIEVuZ2luZSBpbnN0YW5jZSBmb3IgbXVsdGktZW5naW5lIHN1cHBvcnQgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX191cGRhdGVDb3VudE1hcDogTWFwPEVuZ2luZSwgbnVtYmVyPiA9IG5ldyBNYXAoKTtcblxuICBwcml2YXRlIHN0YXRpYyBfX3RtcEFBQkIgPSBuZXcgQUFCQigpO1xuXG4gIHByaXZhdGUgX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG5cbiAgLyoqIFNjZW5lIGdyYXBocyB0aGF0IGN1cnJlbnRseSBvd24gYSB2aXNpYmxlIHRyYW5zZm9ybSBnaXptbywga2V5ZWQgYnkgZW5naW5lLm9iamVjdFVJRC4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX190cmFuc2Zvcm1HaXptb093bmVyczogTWFwPG51bWJlciwgU2V0PFNjZW5lR3JhcGhDb21wb25lbnQ+PiA9IG5ldyBNYXAoKTtcbiAgLyoqIExhc3QgY2FtZXJhIGlkZW50aXR5IGFuZCB1cGRhdGUgY291bnQgYXBwbGllZCB0byB0aGUgdHJhbnNmb3JtIGdpem1vcywga2V5ZWQgYnkgZW5naW5lLm9iamVjdFVJRC4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19sYXN0Q2FtZXJhU3RhdGVNYXA6IE1hcDxudW1iZXIsIHsgY29tcG9uZW50U0lEOiBDb21wb25lbnRTSUQ7IHVwZGF0ZUNvdW50OiBudW1iZXIgfT4gPSBuZXcgTWFwKCk7XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgU2NlbmVHcmFwaENvbXBvbmVudCBpbnN0YW5jZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGVudGl0eVVpZCAtIFRoZSB1bmlxdWUgaWRlbnRpZmllciBvZiB0aGUgZW50aXR5IHRoaXMgY29tcG9uZW50IGJlbG9uZ3MgdG9cbiAgICogQHBhcmFtIGNvbXBvbmVudFNpZCAtIFRoZSBjb21wb25lbnQgaW5zdGFuY2UgaWRlbnRpZmllclxuICAgKiBAcGFyYW0gZW50aXR5UmVwb3NpdG9yeSAtIFRoZSBlbnRpdHkgcmVwb3NpdG9yeSBtYW5hZ2luZyB0aGlzIGNvbXBvbmVudFxuICAgKiBAcGFyYW0gaXNSZVVzZSAtIFdoZXRoZXIgdGhpcyBjb21wb25lbnQgaXMgYmVpbmcgcmV1c2VkXG4gICAqL1xuICBjb25zdHJ1Y3RvcihcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBlbnRpdHlVaWQ6IEVudGl0eVVJRCxcbiAgICBjb21wb25lbnRTaWQ6IENvbXBvbmVudFNJRCxcbiAgICBlbnRpdHlSZXBvc2l0b3J5OiBFbnRpdHlSZXBvc2l0b3J5LFxuICAgIGlzUmVVc2U6IGJvb2xlYW5cbiAgKSB7XG4gICAgc3VwZXIoZW5naW5lLCBlbnRpdHlVaWQsIGNvbXBvbmVudFNpZCwgZW50aXR5UmVwb3NpdG9yeSwgaXNSZVVzZSk7XG5cbiAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fc2NlbmVHcmFwaHMucHVzaChuZXcgV2Vha1JlZih0aGlzKSk7XG5cbiAgICB0aGlzLnN1Ym1pdFRvQWxsb2NhdGlvbihlbmdpbmUuY29uZmlnLnNjZW5lZ3JhcGhDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcsIGlzUmVVc2UpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZpc2liaWxpdHkgb2YgdGhpcyBzY2VuZSBncmFwaCBub2RlLlxuICAgKiBAcGFyYW0gZmxnIC0gVHJ1ZSB0byBtYWtlIHZpc2libGUsIGZhbHNlIHRvIGhpZGVcbiAgICovXG4gIHNldCBpc1Zpc2libGUoZmxnOiBib29sZWFuKSB7XG4gICAgdGhpcy5faXNWaXNpYmxlLnNldFZhbHVlKGZsZyA/IDEgOiAwKTtcbiAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9faW5jcmVtZW50VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmlzaWJpbGl0eSBzdGF0ZSBvZiB0aGlzIHNjZW5lIGdyYXBoIG5vZGUuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdmlzaWJsZSwgZmFsc2UgaWYgaGlkZGVuXG4gICAqL1xuICBnZXQgaXNWaXNpYmxlKCkge1xuICAgIHJldHVybiB0aGlzLl9pc1Zpc2libGUuZ2V0VmFsdWUoKSA9PT0gMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB1cGRhdGUgY291bnRlciBmb3Igc2NlbmUgZ3JhcGggY29tcG9uZW50cyBvZiB0aGUgc3BlY2lmaWVkIGVuZ2luZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2UgdG8gZ2V0IHRoZSB1cGRhdGUgY291bnQgZm9yXG4gICAqIEByZXR1cm5zIFRoZSBjdXJyZW50IHVwZGF0ZSBjb3VudCBmb3IgdGhlIHNwZWNpZmllZCBlbmdpbmVcbiAgICovXG4gIHN0YXRpYyBnZXRVcGRhdGVDb3VudChlbmdpbmU6IEVuZ2luZSk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX191cGRhdGVDb3VudE1hcC5nZXQoZW5naW5lKSA/PyAwO1xuICB9XG5cbiAgLyoqXG4gICAqIEluY3JlbWVudHMgdGhlIHVwZGF0ZSBjb3VudGVyIGZvciB0aGUgc3BlY2lmaWVkIGVuZ2luZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2UgdG8gaW5jcmVtZW50IHRoZSB1cGRhdGUgY291bnQgZm9yXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19pbmNyZW1lbnRVcGRhdGVDb3VudChlbmdpbmU6IEVuZ2luZSk6IHZvaWQge1xuICAgIGNvbnN0IGN1cnJlbnRDb3VudCA9IHRoaXMuX191cGRhdGVDb3VudE1hcC5nZXQoZW5naW5lKSA/PyAwO1xuICAgIHRoaXMuX191cGRhdGVDb3VudE1hcC5zZXQoZW5naW5lLCBjdXJyZW50Q291bnQgKyAxKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2aXNpYmlsaXR5IG9mIHRoaXMgbm9kZSBhbmQgYWxsIGl0cyBjaGlsZHJlbiByZWN1cnNpdmVseS5cbiAgICogQHBhcmFtIGZsYWcgLSBUcnVlIHRvIG1ha2UgdmlzaWJsZSwgZmFsc2UgdG8gaGlkZVxuICAgKi9cbiAgc2V0VmlzaWJpbGl0eVJlY3Vyc2l2ZWx5KGZsYWc6IGJvb2xlYW4pIHtcbiAgICB0aGlzLmlzVmlzaWJsZSA9IGZsYWc7XG4gICAgZm9yIChjb25zdCBjaGlsZCBvZiB0aGlzLl9fY2hpbGRyZW4pIHtcbiAgICAgIGNoaWxkLnNldFZpc2liaWxpdHlSZWN1cnNpdmVseShmbGFnKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgYmlsbGJvYXJkIHN0YXRlIG9mIHRoaXMgc2NlbmUgZ3JhcGggbm9kZS5cbiAgICogQHBhcmFtIGZsZyAtIFRydWUgdG8gZW5hYmxlIGJpbGxib2FyZCBiZWhhdmlvciwgZmFsc2UgdG8gZGlzYWJsZVxuICAgKi9cbiAgc2V0IGlzQmlsbGJvYXJkKGZsZzogYm9vbGVhbikge1xuICAgIHRoaXMuX2lzQmlsbGJvYXJkLnNldFZhbHVlKGZsZyA/IDEgOiAwKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBiaWxsYm9hcmQgc3RhdGUgb2YgdGhpcyBzY2VuZSBncmFwaCBub2RlLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIGJpbGxib2FyZCBpcyBlbmFibGVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc0JpbGxib2FyZCgpIHtcbiAgICByZXR1cm4gdGhpcy5faXNCaWxsYm9hcmQuZ2V0VmFsdWUoKSA9PT0gMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBiaWxsYm9hcmQgc3RhdGUgb2YgdGhpcyBub2RlIGFuZCBhbGwgaXRzIGNoaWxkcmVuIHJlY3Vyc2l2ZWx5LlxuICAgKiBAcGFyYW0gZmxnIC0gVHJ1ZSB0byBlbmFibGUgYmlsbGJvYXJkIGJlaGF2aW9yLCBmYWxzZSB0byBkaXNhYmxlXG4gICAqL1xuICBzZXRJc0JpbGxib2FyZFJlY3Vyc2l2ZWx5KGZsZzogYm9vbGVhbikge1xuICAgIHRoaXMuX2lzQmlsbGJvYXJkLnNldFZhbHVlKGZsZyA/IDEgOiAwKTtcbiAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIHRoaXMuX19jaGlsZHJlbikge1xuICAgICAgY2hpbGQuaXNCaWxsYm9hcmQgPSBmbGc7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZpc2liaWxpdHkgb2YgdGhlIEFBQkIgKEF4aXMtQWxpZ25lZCBCb3VuZGluZyBCb3gpIGdpem1vLlxuICAgKiBAcGFyYW0gZmxnIC0gVHJ1ZSB0byBzaG93IHRoZSBBQUJCIGdpem1vLCBmYWxzZSB0byBoaWRlIGl0XG4gICAqL1xuICBzZXQgaXNBQUJCR2l6bW9WaXNpYmxlKGZsZzogYm9vbGVhbikge1xuICAgIGlmIChmbGcpIHtcbiAgICAgIHRoaXMuX19oYXNHaXptb3MgPSB0cnVlO1xuICAgICAgaWYgKElzLm5vdC5kZWZpbmVkKHRoaXMuX19hYWJiR2l6bW8pKSB7XG4gICAgICAgIHRoaXMuX19hYWJiR2l6bW8gPSBuZXcgKF9nZXRHaXptb0NsYXNzKCdhYWJiJykpKHRoaXMuZW50aXR5LmVuZ2luZSwgdGhpcy5lbnRpdHkpO1xuICAgICAgICB0aGlzLl9fYWFiYkdpem1vLl9zZXR1cCgpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2FhYmJHaXptby5pc1Zpc2libGUgPSB0cnVlO1xuICAgIH0gZWxzZSB7XG4gICAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2FhYmJHaXptbykpIHtcbiAgICAgICAgdGhpcy5fX2FhYmJHaXptby5pc1Zpc2libGUgPSBmYWxzZTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmlzaWJpbGl0eSBzdGF0ZSBvZiB0aGUgQUFCQiBnaXptby5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgQUFCQiBnaXptbyBpcyB2aXNpYmxlLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc0FBQkJHaXptb1Zpc2libGUoKSB7XG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19hYWJiR2l6bW8pKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2FhYmJHaXptby5pc1Zpc2libGU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2aXNpYmlsaXR5IG9mIHRoZSBsb2NhdG9yIGdpem1vLlxuICAgKiBAcGFyYW0gZmxnIC0gVHJ1ZSB0byBzaG93IHRoZSBsb2NhdG9yIGdpem1vLCBmYWxzZSB0byBoaWRlIGl0XG4gICAqL1xuICBzZXQgaXNMb2NhdG9yR2l6bW9WaXNpYmxlKGZsZzogYm9vbGVhbikge1xuICAgIGlmIChmbGcpIHtcbiAgICAgIHRoaXMuX19oYXNHaXptb3MgPSB0cnVlO1xuICAgICAgaWYgKElzLm5vdC5kZWZpbmVkKHRoaXMuX19sb2NhdG9yR2l6bW8pKSB7XG4gICAgICAgIHRoaXMuX19sb2NhdG9yR2l6bW8gPSBuZXcgKF9nZXRHaXptb0NsYXNzKCdsb2NhdG9yJykpKHRoaXMuZW50aXR5LmVuZ2luZSwgdGhpcy5lbnRpdHkpO1xuICAgICAgICB0aGlzLl9fbG9jYXRvckdpem1vLl9zZXR1cCgpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2xvY2F0b3JHaXptby5pc1Zpc2libGUgPSB0cnVlO1xuICAgIH0gZWxzZSB7XG4gICAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2xvY2F0b3JHaXptbykpIHtcbiAgICAgICAgdGhpcy5fX2xvY2F0b3JHaXptby5pc1Zpc2libGUgPSBmYWxzZTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmlzaWJpbGl0eSBzdGF0ZSBvZiB0aGUgbG9jYXRvciBnaXptby5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgbG9jYXRvciBnaXptbyBpcyB2aXNpYmxlLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc0xvY2F0b3JHaXptb1Zpc2libGUoKSB7XG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19sb2NhdG9yR2l6bW8pKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2xvY2F0b3JHaXptby5pc1Zpc2libGU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2aXNpYmlsaXR5IG9mIHRoZSB0cmFuc2xhdGlvbiBnaXptby5cbiAgICogQHBhcmFtIGZsZyAtIFRydWUgdG8gc2hvdyB0aGUgdHJhbnNsYXRpb24gZ2l6bW8sIGZhbHNlIHRvIGhpZGUgaXRcbiAgICovXG4gIHNldCBpc1RyYW5zbGF0aW9uR2l6bW9WaXNpYmxlKGZsZzogYm9vbGVhbikge1xuICAgIGlmIChmbGcpIHtcbiAgICAgIHRoaXMuX19oYXNHaXptb3MgPSB0cnVlO1xuICAgICAgaWYgKElzLm5vdC5kZWZpbmVkKHRoaXMuX190cmFuc2xhdGlvbkdpem1vKSkge1xuICAgICAgICB0aGlzLl9fdHJhbnNsYXRpb25HaXptbyA9IG5ldyAoX2dldEdpem1vQ2xhc3MoJ3RyYW5zbGF0aW9uJykpKHRoaXMuZW50aXR5LmVuZ2luZSwgdGhpcy5lbnRpdHkpO1xuICAgICAgICB0aGlzLl9fdHJhbnNsYXRpb25HaXptby5fc2V0dXAoKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX190cmFuc2xhdGlvbkdpem1vLmlzVmlzaWJsZSA9IHRydWU7XG4gICAgICB0aGlzLl9fcmVnaXN0ZXJUcmFuc2Zvcm1HaXptb093bmVyKCk7XG4gICAgICBpZiAodGhpcy5fX3RyYW5zbGF0aW9uR2l6bW8uaXNTZXR1cCkge1xuICAgICAgICB0aGlzLl9fdHJhbnNsYXRpb25HaXptby5fdXBkYXRlKCk7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGlmIChJcy5leGlzdCh0aGlzLl9fdHJhbnNsYXRpb25HaXptbykpIHtcbiAgICAgICAgdGhpcy5fX3RyYW5zbGF0aW9uR2l6bW8uaXNWaXNpYmxlID0gZmFsc2U7XG4gICAgICAgIHRoaXMuX191bnJlZ2lzdGVyVHJhbnNmb3JtR2l6bW9Pd25lcklmTmVlZGVkKCk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZpc2liaWxpdHkgc3RhdGUgb2YgdGhlIHRyYW5zbGF0aW9uIGdpem1vLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSB0cmFuc2xhdGlvbiBnaXptbyBpcyB2aXNpYmxlLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc1RyYW5zbGF0aW9uR2l6bW9WaXNpYmxlKCkge1xuICAgIGlmIChJcy5leGlzdCh0aGlzLl9fdHJhbnNsYXRpb25HaXptbykpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fdHJhbnNsYXRpb25HaXptby5pc1Zpc2libGU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2aXNpYmlsaXR5IG9mIHRoZSByb3RhdGlvbiBnaXptby5cbiAgICogQHBhcmFtIGZsZyAtIFRydWUgdG8gc2hvdyB0aGUgcm90YXRpb24gZ2l6bW8sIGZhbHNlIHRvIGhpZGUgaXRcbiAgICovXG4gIHNldCBpc1JvdGF0aW9uR2l6bW9WaXNpYmxlKGZsZzogYm9vbGVhbikge1xuICAgIGlmIChmbGcpIHtcbiAgICAgIHRoaXMuX19oYXNHaXptb3MgPSB0cnVlO1xuICAgICAgaWYgKElzLm5vdC5kZWZpbmVkKHRoaXMuX19yb3RhdGlvbkdpem1vKSkge1xuICAgICAgICB0aGlzLl9fcm90YXRpb25HaXptbyA9IG5ldyAoX2dldEdpem1vQ2xhc3MoJ3JvdGF0aW9uJykpKHRoaXMuZW50aXR5LmVuZ2luZSwgdGhpcy5lbnRpdHkpO1xuICAgICAgICB0aGlzLl9fcm90YXRpb25HaXptby5fc2V0dXAoKTtcbiAgICAgICAgdGhpcy5fX3JvdGF0aW9uR2l6bW8uc2V0U3BhY2UodGhpcy5fX3RyYW5zZm9ybUdpem1vU3BhY2UpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX3JvdGF0aW9uR2l6bW8uaXNWaXNpYmxlID0gdHJ1ZTtcbiAgICAgIHRoaXMuX19yZWdpc3RlclRyYW5zZm9ybUdpem1vT3duZXIoKTtcbiAgICAgIGlmICh0aGlzLl9fcm90YXRpb25HaXptby5pc1NldHVwKSB7XG4gICAgICAgIHRoaXMuX19yb3RhdGlvbkdpem1vLl91cGRhdGUoKTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKElzLmV4aXN0KHRoaXMuX19yb3RhdGlvbkdpem1vKSkge1xuICAgICAgdGhpcy5fX3JvdGF0aW9uR2l6bW8uaXNWaXNpYmxlID0gZmFsc2U7XG4gICAgICB0aGlzLl9fdW5yZWdpc3RlclRyYW5zZm9ybUdpem1vT3duZXJJZk5lZWRlZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2aXNpYmlsaXR5IHN0YXRlIG9mIHRoZSByb3RhdGlvbiBnaXptby5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgcm90YXRpb24gZ2l6bW8gaXMgdmlzaWJsZSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBnZXQgaXNSb3RhdGlvbkdpem1vVmlzaWJsZSgpIHtcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX3JvdGF0aW9uR2l6bW8pKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX3JvdGF0aW9uR2l6bW8uaXNWaXNpYmxlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdmlzaWJpbGl0eSBvZiB0aGUgc2NhbGUgZ2l6bW8uXG4gICAqIEBwYXJhbSBmbGcgLSBUcnVlIHRvIHNob3cgdGhlIHNjYWxlIGdpem1vLCBmYWxzZSB0byBoaWRlIGl0XG4gICAqL1xuICBzZXQgaXNTY2FsZUdpem1vVmlzaWJsZShmbGc6IGJvb2xlYW4pIHtcbiAgICBpZiAoZmxnKSB7XG4gICAgICB0aGlzLl9faGFzR2l6bW9zID0gdHJ1ZTtcbiAgICAgIGlmIChJcy5ub3QuZGVmaW5lZCh0aGlzLl9fc2NhbGVHaXptbykpIHtcbiAgICAgICAgdGhpcy5fX3NjYWxlR2l6bW8gPSBuZXcgKF9nZXRHaXptb0NsYXNzKCdzY2FsZScpKSh0aGlzLmVudGl0eS5lbmdpbmUsIHRoaXMuZW50aXR5KTtcbiAgICAgICAgdGhpcy5fX3NjYWxlR2l6bW8uX3NldHVwKCk7XG4gICAgICB9XG4gICAgICB0aGlzLl9fc2NhbGVHaXptby5pc1Zpc2libGUgPSB0cnVlO1xuICAgICAgdGhpcy5fX3JlZ2lzdGVyVHJhbnNmb3JtR2l6bW9Pd25lcigpO1xuICAgICAgaWYgKHRoaXMuX19zY2FsZUdpem1vLmlzU2V0dXApIHtcbiAgICAgICAgdGhpcy5fX3NjYWxlR2l6bW8uX3VwZGF0ZSgpO1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICBpZiAoSXMuZXhpc3QodGhpcy5fX3NjYWxlR2l6bW8pKSB7XG4gICAgICAgIHRoaXMuX19zY2FsZUdpem1vLmlzVmlzaWJsZSA9IGZhbHNlO1xuICAgICAgICB0aGlzLl9fdW5yZWdpc3RlclRyYW5zZm9ybUdpem1vT3duZXJJZk5lZWRlZCgpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2aXNpYmlsaXR5IHN0YXRlIG9mIHRoZSBzY2FsZSBnaXptby5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgc2NhbGUgZ2l6bW8gaXMgdmlzaWJsZSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBnZXQgaXNTY2FsZUdpem1vVmlzaWJsZSgpIHtcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX3NjYWxlR2l6bW8pKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX3NjYWxlR2l6bW8uaXNWaXNpYmxlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdmlzaWJpbGl0eSBvZiB0aGUgam9pbnQgZ2l6bW8gdGhhdCB2aXN1YWxpemVzIHNrZWxldGFsIGpvaW50cy5cbiAgICogQHBhcmFtIGZsZyAtIFRydWUgdG8gc2hvdyB0aGUgam9pbnQgZ2l6bW8sIGZhbHNlIHRvIGhpZGUgaXRcbiAgICovXG4gIHNldCBpc0pvaW50R2l6bW9WaXNpYmxlKGZsZzogYm9vbGVhbikge1xuICAgIGlmIChmbGcgJiYgdGhpcy5pc0pvaW50KCkpIHtcbiAgICAgIHRoaXMuX19oYXNHaXptb3MgPSB0cnVlO1xuICAgICAgaWYgKElzLm5vdC5kZWZpbmVkKHRoaXMuX19qb2ludEdpem1vKSkge1xuICAgICAgICB0aGlzLl9fam9pbnRHaXptbyA9IG5ldyAoX2dldEdpem1vQ2xhc3MoJ2pvaW50JykpKHRoaXMuZW50aXR5LmVuZ2luZSwgdGhpcy5lbnRpdHkpO1xuICAgICAgICB0aGlzLl9fam9pbnRHaXptby5fc2V0dXAoKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19qb2ludEdpem1vLmlzVmlzaWJsZSA9IHRydWU7XG4gICAgfSBlbHNlIGlmIChJcy5leGlzdCh0aGlzLl9fam9pbnRHaXptbykpIHtcbiAgICAgIHRoaXMuX19qb2ludEdpem1vLmlzVmlzaWJsZSA9IGZhbHNlO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2aXNpYmlsaXR5IHN0YXRlIG9mIHRoZSBqb2ludCBnaXptby5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgam9pbnQgZ2l6bW8gaXMgdmlzaWJsZSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBnZXQgaXNKb2ludEdpem1vVmlzaWJsZSgpIHtcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2pvaW50R2l6bW8pKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2pvaW50R2l6bW8uaXNWaXNpYmxlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgdG9wLWxldmVsIHNjZW5lIGdyYXBoIGNvbXBvbmVudHMgKG5vZGVzIHdpdGhvdXQgcGFyZW50cykuXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIHNjZW5lIGdyYXBoIGNvbXBvbmVudHMgdGhhdCBhcmUgYXQgdGhlIHJvb3QgbGV2ZWxcbiAgICovXG4gIHN0YXRpYyBnZXRUb3BMZXZlbENvbXBvbmVudHMoKTogU2NlbmVHcmFwaENvbXBvbmVudFtdIHtcbiAgICByZXR1cm4gU2NlbmVHcmFwaENvbXBvbmVudC5fX3NjZW5lR3JhcGhzXG4gICAgICAubWFwKHNnUmVmID0+IHNnUmVmLmRlcmVmKCkpXG4gICAgICAuZmlsdGVyKChzZzogU2NlbmVHcmFwaENvbXBvbmVudCB8IHVuZGVmaW5lZCk6IHNnIGlzIFNjZW5lR3JhcGhDb21wb25lbnQgPT4ge1xuICAgICAgICBpZiAoc2cgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIHJldHVybiBzZy5pc1RvcExldmVsO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG5vZGUgcmVwcmVzZW50cyBhIHNrZWxldGFsIGpvaW50LlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoaXMgaXMgYSBqb2ludCAoaGFzIGEgdmFsaWQgam9pbnQgaW5kZXgpLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGlzSm9pbnQoKSB7XG4gICAgaWYgKHRoaXMuam9pbnRJbmRleCA+PSAwKSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbXBvbmVudCB0eXBlIGlkZW50aWZpZXIgZm9yIFNjZW5lR3JhcGhDb21wb25lbnQuXG4gICAqIEByZXR1cm5zIFRoZSBjb21wb25lbnQgdHlwZSBJRFxuICAgKi9cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnNpb24gY291bnRlciBvZiB0aGUgc2NlbmUgZ3JhcGggaGllcmFyY2h5LlxuICAgKiBJdCBjaGFuZ2VzIHdoZW5ldmVyIGEgcGFyZW50LWNoaWxkIHJlbGF0aW9uc2hpcCBvZiBhbnkgU2NlbmVHcmFwaENvbXBvbmVudCBtYXkgaGF2ZSBjaGFuZ2VkLlxuICAgKiBAcmV0dXJucyBUaGUgaGllcmFyY2h5IHZlcnNpb24gY291bnRlclxuICAgKi9cbiAgc3RhdGljIGdldCBoaWVyYXJjaHlWZXJzaW9uKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIFNjZW5lR3JhcGhDb21wb25lbnQuX19oaWVyYXJjaHlWZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkdmFuY2VzIHRoZSBoaWVyYXJjaHkgdmVyc2lvbiBhZnRlciBhIHBhcmVudC1jaGlsZCByZWxhdGlvbnNoaXAgY2hhbmdlZC5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fYnVtcEhpZXJhcmNoeVZlcnNpb24oKTogdm9pZCB7XG4gICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX2hpZXJhcmNoeVZlcnNpb24rKztcbiAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fYWFiYkRpcnR5Q2hhaW5FcG9jaCsrO1xuICAgIFNjZW5lR3JhcGhDb21wb25lbnQuX19hYWJiRGlydHlDaGFpbkVwb2NoV2l0aFNrZWxldGFsKys7XG4gIH1cblxuICBzdGF0aWMgZ2V0IGNvbXBvbmVudFRJRCgpIHtcbiAgICByZXR1cm4gV2VsbEtub3duQ29tcG9uZW50VElEcy5TY2VuZUdyYXBoQ29tcG9uZW50VElEO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbXBvbmVudCB0eXBlIGlkZW50aWZpZXIgZm9yIHRoaXMgaW5zdGFuY2UuXG4gICAqIEByZXR1cm5zIFRoZSBjb21wb25lbnQgdHlwZSBJRFxuICAgKi9cbiAgZ2V0IGNvbXBvbmVudFRJRCgpOiBDb21wb25lbnRUSUQge1xuICAgIHJldHVybiBXZWxsS25vd25Db21wb25lbnRUSURzLlNjZW5lR3JhcGhDb21wb25lbnRUSUQ7XG4gIH1cblxuICAvKipcbiAgICogTWFya3MgdGhlIHdvcmxkIG1hdHJpeCByZXN0IHN0YXRlIGFzIGRpcnR5IGFuZCBwcm9wYWdhdGVzIHRvIGNoaWxkcmVuLlxuICAgKi9cbiAgc2V0V29ybGRNYXRyaXhSZXN0RGlydHkoKSB7XG4gICAgdGhpcy5tYXRyaXhSZXN0SW5uZXI7XG4gICAgdGhpcy5zZXRXb3JsZE1hdHJpeFJlc3REaXJ0eVJlY3Vyc2l2ZWx5KCk7XG4gIH1cblxuICAvKipcbiAgICogUmVjdXJzaXZlbHkgbWFya3MgdGhlIHdvcmxkIG1hdHJpeCByZXN0IHN0YXRlIGFzIGRpcnR5IGZvciB0aGlzIG5vZGUgYW5kIGFsbCBjaGlsZHJlbi5cbiAgICovXG4gIHNldFdvcmxkTWF0cml4UmVzdERpcnR5UmVjdXJzaXZlbHkoKSB7XG4gICAgdGhpcy5fX2lzV29ybGRNYXRyaXhSZXN0VXBUb0RhdGUgPSBmYWxzZTtcbiAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIHRoaXMuY2hpbGRyZW4pIHtcbiAgICAgIGNoaWxkLnNldFdvcmxkTWF0cml4UmVzdERpcnR5UmVjdXJzaXZlbHkoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbW9ub3RvbmljYWxseSBpbmNyZWFzaW5nIHdvcmxkIG1hdHJpeCB2ZXJzaW9uIG9mIHRoaXMgbm9kZS5cbiAgICogVGhlIHZhbHVlIGNoYW5nZXMgd2hlbmV2ZXIgdGhlIG5vZGUgaXMgbWFya2VkIGRpcnR5LCBzbyBzdW1taW5nIGl0IG92ZXIgYSBzZXQgb2Ygbm9kZXMgZGV0ZWN0c1xuICAgKiB3aGV0aGVyIGFueSBvZiB0aGVtIG1heSBuZWVkIHRvIGJlIHJlY29tcHV0ZWQuXG4gICAqIEByZXR1cm5zIFRoZSB3b3JsZCBtYXRyaXggdmVyc2lvblxuICAgKi9cbiAgZ2V0IHdvcmxkTWF0cml4VmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fd29ybGRNYXRyaXhWZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSB3b3JsZCBtYXRyaXggb2YgdGhlIHByZXZpb3VzIGZyYW1lLCB1c2VkIGJ5IHRoZSBtb3Rpb24gdmVjdG9ycyBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nLlxuICAgKiBJdCBpcyBwYXJ0IG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSAoYGdldF9wcmV2aW91c1dvcmxkTWF0cml4YCBpbiB0aGUgc2hhZGVycykgYW5kIGlzIG9ubHkga2VwdCB1cCB0byBkYXRlXG4gICAqIHdoaWxlIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgaXMgZW5hYmxlZC5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX3ByZXZpb3VzV29ybGRNYXRyaXhJbm5lcigpOiBNdXRhYmxlTWF0cml4NDQge1xuICAgIHJldHVybiB0aGlzLl9wcmV2aW91c1dvcmxkTWF0cml4O1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSB3b3JsZCBtYXRyaXggYXMgaXQgd2FzIGxhc3QgY29tcHV0ZWQgKHRoZSB2YWx1ZSBpbiB0aGUgR1BVIGluc3RhbmNlIGRhdGEpLCB3aXRob3V0IHJlY29tcHV0aW5nIGEgZGlydHlcbiAgICogbWF0cml4LlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfbGFzdENvbXB1dGVkV29ybGRNYXRyaXhJbm5lcigpOiBNdXRhYmxlTWF0cml4NDQge1xuICAgIHJldHVybiB0aGlzLl93b3JsZE1hdHJpeDtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGUgd29ybGQgbWF0cml4IGFzIGRpcnR5IGFuZCBwcm9wYWdhdGVzIGNoYW5nZXMgdXAgdGhlIGhpZXJhcmNoeS5cbiAgICovXG4gIHNldFdvcmxkTWF0cml4RGlydHkoKSB7XG4gICAgdGhpcy5zZXRXb3JsZE1hdHJpeERpcnR5UmVjdXJzaXZlbHkoKTtcbiAgICAvLyBHaXptbyBjaGlsZHJlbiBhcmUgZXhjbHVkZWQgZnJvbSB0aGUgcGFyZW50J3MgbWVyZ2VkIEFBQkIsIHNvIG1vdmluZyB0aGVtIG11c3Qgbm90IGludmFsaWRhdGUgaXQuXG4gICAgLy8gT3RoZXJ3aXNlIHRoZSBBQUJCIGdpem1vIGludmFsaWRhdGVzIGl0cyB0YXJnZXQncyBBQUJCIGluIGl0cyBvd24gdXBkYXRlIGFuZCBmb3JjZXMgYSBmdWxsXG4gICAgLy8gcmVjb21wdXRhdGlvbiBvZiB0aGUgbWVyZ2VkIEFBQkIgb2YgdGhlIHdob2xlIHN1YnRyZWUgb24gZXZlcnkgZnJhbWUgdGhlIHNjZW5lIGlzIHVwZGF0ZWQuXG4gICAgaWYgKCF0aGlzLl9faXNHaXptb0NoaWxkKSB7XG4gICAgICB0aGlzLnBhcmVudD8uc2V0V29ybGRBQUJCRGlydHlQYXJlbnRSZWN1cnNpdmVseSgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGUgd29ybGQgbWF0cml4IGFzIGRpcnR5IHdpdGhvdXQgY2hlY2tpbmcgaWYgdGhlIEFBQkIgaXMgZGlydHkuXG4gICAqL1xuICBzZXRXb3JsZE1hdHJpeERpcnR5V2l0aG91dEFBQkJEaXJ0eSgpIHtcbiAgICB0aGlzLnNldFdvcmxkTWF0cml4RGlydHlSZWN1cnNpdmVseSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY3Vyc2l2ZWx5IG1hcmtzIHRoZSB3b3JsZCBtYXRyaXggYXMgZGlydHkgZm9yIHRoaXMgbm9kZSBhbmQgYWxsIGNoaWxkcmVuLlxuICAgKi9cbiAgc2V0V29ybGRNYXRyaXhEaXJ0eVJlY3Vyc2l2ZWx5KCkge1xuICAgIGlmIChcbiAgICAgICF0aGlzLl9faXNXb3JsZE1hdHJpeFVwVG9EYXRlICYmXG4gICAgICAhdGhpcy5fX2lzTm9ybWFsTWF0cml4VXBUb0RhdGUgJiZcbiAgICAgICF0aGlzLl9faXNXb3JsZFJvdGF0aW9uVXBUb0RhdGUgJiZcbiAgICAgIHRoaXMuX19pc1dvcmxkQUFCQkRpcnR5ICYmXG4gICAgICB0aGlzLl9faXNXb3JsZEFBQkJEaXJ0eVdpdGhTa2VsZXRhbFxuICAgICkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX193b3JsZE1hdHJpeFZlcnNpb24rKztcbiAgICB0aGlzLl9faXNXb3JsZE1hdHJpeFVwVG9EYXRlID0gZmFsc2U7XG4gICAgdGhpcy5fX2lzTm9ybWFsTWF0cml4VXBUb0RhdGUgPSBmYWxzZTtcbiAgICB0aGlzLl9faXNXb3JsZFJvdGF0aW9uVXBUb0RhdGUgPSBmYWxzZTtcbiAgICB0aGlzLl9faXNXb3JsZEFBQkJEaXJ0eSA9IHRydWU7XG4gICAgdGhpcy5fX2lzV29ybGRBQUJCRGlydHlXaXRoU2tlbGV0YWwgPSB0cnVlO1xuXG4gICAgZm9yIChjb25zdCBjaGlsZCBvZiB0aGlzLmNoaWxkcmVuKSB7XG4gICAgICBjaGlsZC5zZXRXb3JsZE1hdHJpeERpcnR5UmVjdXJzaXZlbHkoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTWFya3MgdGhlIHdvcmxkIEFBQkIgb2YgdGhpcyBub2RlIGFuZCBhbGwgb2YgaXRzIGFuY2VzdG9ycyBhcyBkaXJ0eS5cbiAgICpcbiAgICogVGhlIHdhbGsgc3RvcHMgYXQgdGhlIGZpcnN0IG5vZGUgYWxyZWFkeSBtYXJrZWQgaW4gdGhlIGN1cnJlbnQgZXBvY2g6IHRoYXQgbm9kZSBhbmQgYWxsIG9mIGl0c1xuICAgKiBhbmNlc3RvcnMgYXJlIGtub3duIHRvIGJlIGRpcnR5LiBNYW55IG5vZGVzIG9mIHRoZSBzYW1lIHN1YnRyZWUgY2hhbmdpbmcgaW4gb25lIGZyYW1lIChlLmcuIGV2ZXJ5XG4gICAqIGpvaW50IG9mIGFuIGFuaW1hdGVkIHNrZWxldG9uKSB0aGVyZWZvcmUgY29zdCBPKG51bWJlciBvZiBkaXN0aW5jdCBhbmNlc3RvcnMpIGluIHRvdGFsIGluc3RlYWQgb2ZcbiAgICogTyhjaGFuZ2VkIG5vZGVzICogZGVwdGgpLlxuICAgKi9cbiAgc2V0V29ybGRBQUJCRGlydHlQYXJlbnRSZWN1cnNpdmVseSgpIHtcbiAgICBjb25zdCBlcG9jaCA9IFNjZW5lR3JhcGhDb21wb25lbnQuX19hYWJiRGlydHlDaGFpbkVwb2NoO1xuICAgIGNvbnN0IGVwb2NoV2l0aFNrZWxldGFsID0gU2NlbmVHcmFwaENvbXBvbmVudC5fX2FhYmJEaXJ0eUNoYWluRXBvY2hXaXRoU2tlbGV0YWw7XG4gICAgbGV0IG5vZGU6IFNjZW5lR3JhcGhDb21wb25lbnQgfCB1bmRlZmluZWQgPSB0aGlzO1xuICAgIHdoaWxlIChub2RlICE9IG51bGwpIHtcbiAgICAgIG5vZGUuX19pc1dvcmxkQUFCQkRpcnR5ID0gdHJ1ZTtcbiAgICAgIG5vZGUuX19pc1dvcmxkQUFCQkRpcnR5V2l0aFNrZWxldGFsID0gdHJ1ZTtcbiAgICAgIG5vZGUuX19hYWJiRGlydHlDaGFpbkVwb2NoV2l0aFNrZWxldGFsID0gZXBvY2hXaXRoU2tlbGV0YWw7XG4gICAgICBpZiAobm9kZS5fX2FhYmJEaXJ0eUNoYWluRXBvY2ggPT09IGVwb2NoKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIG5vZGUuX19hYWJiRGlydHlDaGFpbkVwb2NoID0gZXBvY2g7XG4gICAgICBub2RlID0gbm9kZS5fX3BhcmVudDtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTWFya3Mgb25seSB0aGUgd29ybGQgQUFCQiB3aXRoIHNrZWxldGFsIG9mIHRoaXMgbm9kZSBhbmQgYWxsIG9mIGl0cyBhbmNlc3RvcnMgYXMgZGlydHkuXG4gICAqXG4gICAqIFVzZWQgd2hlbiB0aGUgc2tlbGV0YWwgdHJhbnNmb3JtcyBjaGFuZ2UgKHRoZSBqb2ludCBtYXRyaXggb2YgYSBgU2tlbGV0YWxDb21wb25lbnRgKTogdGhvc2UgbW92ZSB0aGVcbiAgICogQUFCQiB3aXRoIHNrZWxldGFsIG9mIHRoZSBza2lubmVkIG1lc2gsIHdoaWxlIHRoZSBub24tc2tlbGV0YWwgQUFCQiBcdTIwMTQgd2hpY2ggaXMgYnVpbHQgZnJvbSB0aGUgc3RhdGljXG4gICAqIG1lc2ggdHJhbnNmb3JtIFx1MjAxNCBzdGF5cyB2YWxpZC5cbiAgICpcbiAgICogVGhlIHdhbGsgc3RvcHMgYXQgdGhlIGZpcnN0IG5vZGUgYWxyZWFkeSBtYXJrZWQgaW4gdGhlIGN1cnJlbnQgZXBvY2gsIGxpa2VcbiAgICoge0BsaW5rIHNldFdvcmxkQUFCQkRpcnR5UGFyZW50UmVjdXJzaXZlbHl9LlxuICAgKi9cbiAgc2V0V29ybGRBQUJCRGlydHlXaXRoU2tlbGV0YWxQYXJlbnRSZWN1cnNpdmVseSgpIHtcbiAgICBjb25zdCBlcG9jaCA9IFNjZW5lR3JhcGhDb21wb25lbnQuX19hYWJiRGlydHlDaGFpbkVwb2NoV2l0aFNrZWxldGFsO1xuICAgIGxldCBub2RlOiBTY2VuZUdyYXBoQ29tcG9uZW50IHwgdW5kZWZpbmVkID0gdGhpcztcbiAgICB3aGlsZSAobm9kZSAhPSBudWxsKSB7XG4gICAgICBub2RlLl9faXNXb3JsZEFBQkJEaXJ0eVdpdGhTa2VsZXRhbCA9IHRydWU7XG4gICAgICBpZiAobm9kZS5fX2FhYmJEaXJ0eUNoYWluRXBvY2hXaXRoU2tlbGV0YWwgPT09IGVwb2NoKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIG5vZGUuX19hYWJiRGlydHlDaGFpbkVwb2NoV2l0aFNrZWxldGFsID0gZXBvY2g7XG4gICAgICBub2RlID0gbm9kZS5fX3BhcmVudDtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBhIFNjZW5lR3JhcGggY29tcG9uZW50IGFzIGEgY2hpbGQgb2YgdGhpcyBub2RlLlxuICAgKiBAcGFyYW0gc2cgLSBUaGUgU2NlbmVHcmFwaCBjb21wb25lbnQgdG8gYWRkIGFzIGEgY2hpbGRcbiAgICogQHBhcmFtIGtlZXBQb3NlSW5Xb3JsZFNwYWNlIC0gV2hldGhlciB0byBrZWVwIHRoZSBjaGlsZCdzIHdvcmxkIHBvc2VcbiAgICovXG4gIHB1YmxpYyBhZGRDaGlsZChzZzogU2NlbmVHcmFwaENvbXBvbmVudCwga2VlcFBvc2VJbldvcmxkU3BhY2UgPSBmYWxzZSk6IHZvaWQge1xuICAgIC8vIFdoZW4gd2UgbmVlZCB0byBrZWVwIHRoZSBjaGlsZCdzIHdvcmxkIHBvc2UsIGNhcHR1cmUgaXRzIHdvcmxkIHRyYW5zZm9ybSBiZWZvcmUgcmVwYXJlbnRpbmcuXG4gICAgbGV0IHdvcmxkTWF0cml4QmVmb3JlUmVwYXJlbnQ6IE11dGFibGVNYXRyaXg0NCB8IHVuZGVmaW5lZDtcblxuICAgIGlmIChrZWVwUG9zZUluV29ybGRTcGFjZSkge1xuICAgICAgc2cubG9naWNGb3JjZSgpO1xuICAgICAgd29ybGRNYXRyaXhCZWZvcmVSZXBhcmVudCA9IHNnLm1hdHJpeDtcbiAgICB9XG5cbiAgICBpZiAoSXMuZXhpc3Qoc2cuX19wYXJlbnQpKSB7XG4gICAgICBzZy5fX3BhcmVudC5yZW1vdmVDaGlsZChzZyk7XG4gICAgfVxuICAgIHNnLl9fcGFyZW50ID0gdGhpcztcbiAgICB0aGlzLl9fY2hpbGRyZW4ucHVzaChzZyk7XG4gICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX2J1bXBIaWVyYXJjaHlWZXJzaW9uKCk7XG4gICAgdGhpcy5fX2FkanVzdFBoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZShzZy5fX3BoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZSk7XG5cbiAgICBpZiAoa2VlcFBvc2VJbldvcmxkU3BhY2UpIHtcbiAgICAgIGlmIChJcy5leGlzdCh3b3JsZE1hdHJpeEJlZm9yZVJlcGFyZW50KSkge1xuICAgICAgICBzZy5tYXRyaXggPSB3b3JsZE1hdHJpeEJlZm9yZVJlcGFyZW50O1xuICAgICAgfVxuICAgIH1cblxuICAgIHNnLnNldFdvcmxkTWF0cml4RGlydHlSZWN1cnNpdmVseSgpO1xuICAgIC8vIFRoZSBuZXcgY2hpbGQgY29udHJpYnV0ZXMgdG8gdGhlIG1lcmdlZCBBQUJCIG9mIHRoaXMgbm9kZSBhbmQgaXRzIGFuY2VzdG9ycy5cbiAgICB0aGlzLnNldFdvcmxkQUFCQkRpcnR5UGFyZW50UmVjdXJzaXZlbHkoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmVzIGEgY2hpbGQgU2NlbmVHcmFwaCBjb21wb25lbnQgZnJvbSB0aGlzIG5vZGUuXG4gICAqIEBwYXJhbSBzZyAtIFRoZSBTY2VuZUdyYXBoIGNvbXBvbmVudCB0byByZW1vdmVcbiAgICovXG4gIHB1YmxpYyByZW1vdmVDaGlsZChzZzogU2NlbmVHcmFwaENvbXBvbmVudCk6IHZvaWQge1xuICAgIGNvbnN0IGluZGV4ID0gdGhpcy5fX2NoaWxkcmVuLmluZGV4T2Yoc2cpO1xuICAgIGlmIChpbmRleCA+PSAwKSB7XG4gICAgICB0aGlzLl9fYWRqdXN0UGh5c2ljc0NvbXBvbmVudENvdW50SW5TdWJ0cmVlKC1zZy5fX3BoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZSk7XG4gICAgICB0aGlzLl9fY2hpbGRyZW4uc3BsaWNlKGluZGV4LCAxKTtcbiAgICB9XG4gICAgY29uc3QgZ2l6bW9JbmRleCA9IHRoaXMuX19naXptb0NoaWxkcmVuLmluZGV4T2Yoc2cpO1xuICAgIGlmIChnaXptb0luZGV4ID49IDApIHtcbiAgICAgIHRoaXMuX19naXptb0NoaWxkcmVuLnNwbGljZShnaXptb0luZGV4LCAxKTtcbiAgICB9XG4gICAgc2cuX19wYXJlbnQgPSB1bmRlZmluZWQ7XG4gICAgc2cuX19pc0dpem1vQ2hpbGQgPSBmYWxzZTtcbiAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fYnVtcEhpZXJhcmNoeVZlcnNpb24oKTtcbiAgICAvLyBUaGUgZGV0YWNoZWQgc3VidHJlZSBubyBsb25nZXIgaW5oZXJpdHMgdGhpcyBub2RlJ3Mgd29ybGQgbWF0cml4LlxuICAgIHNnLnNldFdvcmxkTWF0cml4RGlydHlSZWN1cnNpdmVseSgpO1xuICAgIGlmIChpbmRleCA+PSAwKSB7XG4gICAgICAvLyBUaGUgcmVtb3ZlZCBjaGlsZCBubyBsb25nZXIgY29udHJpYnV0ZXMgdG8gdGhlIG1lcmdlZCBBQUJCIG9mIHRoaXMgbm9kZSBhbmQgaXRzIGFuY2VzdG9ycy5cbiAgICAgIHRoaXMuc2V0V29ybGRBQUJCRGlydHlQYXJlbnRSZWN1cnNpdmVseSgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBZGRzIGEgU2NlbmVHcmFwaCBjb21wb25lbnQgYXMgYSBnaXptbyBjaGlsZCAoaW50ZXJuYWwgdXNlIG9ubHkpLlxuICAgKiBAcGFyYW0gc2cgLSBUaGUgU2NlbmVHcmFwaCBjb21wb25lbnQgb2YgYSBnaXptbyB0byBhZGRcbiAgICovXG4gIF9hZGRHaXptb0NoaWxkKHNnOiBTY2VuZUdyYXBoQ29tcG9uZW50KTogdm9pZCB7XG4gICAgc2cuX19wYXJlbnQgPSB0aGlzO1xuICAgIHNnLl9faXNHaXptb0NoaWxkID0gdHJ1ZTtcbiAgICB0aGlzLl9fZ2l6bW9DaGlsZHJlbi5wdXNoKHNnKTtcbiAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fYnVtcEhpZXJhcmNoeVZlcnNpb24oKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBub2RlIGlzIGF0IHRoZSB0b3AgbGV2ZWwgKGhhcyBubyBwYXJlbnQpLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoaXMgaXMgYSByb290IG5vZGUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0IGlzVG9wTGV2ZWwoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19wYXJlbnQgPT0gbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjaGlsZCBzY2VuZSBncmFwaCBjb21wb25lbnRzIG9mIHRoaXMgbm9kZS5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2YgY2hpbGQgc2NlbmUgZ3JhcGggY29tcG9uZW50c1xuICAgKi9cbiAgZ2V0IGNoaWxkcmVuKCkge1xuICAgIHJldHVybiB0aGlzLl9fY2hpbGRyZW47XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcGFyZW50IHNjZW5lIGdyYXBoIGNvbXBvbmVudCBvZiB0aGlzIG5vZGUuXG4gICAqIEByZXR1cm5zIFRoZSBwYXJlbnQgY29tcG9uZW50LCBvciB1bmRlZmluZWQgaWYgdGhpcyBpcyBhIHJvb3Qgbm9kZVxuICAgKi9cbiAgZ2V0IHBhcmVudCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3BhcmVudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBpbnRlcm5hbCB3b3JsZCBtYXRyaXggKG11dGFibGUgcmVmZXJlbmNlKS5cbiAgICogQHJldHVybnMgVGhlIGludGVybmFsIHdvcmxkIG1hdHJpeFxuICAgKi9cbiAgZ2V0IG1hdHJpeElubmVyKCkge1xuICAgIGlmICghdGhpcy5fX2lzV29ybGRNYXRyaXhVcFRvRGF0ZSkge1xuICAgICAgdGhpcy5fX2NhbGNXb3JsZE1hdHJpeFJlY3Vyc2l2ZWx5KCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRoaXMuX3dvcmxkTWF0cml4O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYSBjbG9uZSBvZiB0aGUgd29ybGQgbWF0cml4LlxuICAgKiBAcmV0dXJucyBBIGNsb25lZCBjb3B5IG9mIHRoZSB3b3JsZCBtYXRyaXhcbiAgICovXG4gIGdldCBtYXRyaXgoKSB7XG4gICAgcmV0dXJuIHRoaXMubWF0cml4SW5uZXIuY2xvbmUoKTtcbiAgfVxuXG4gIHNldE1hdHJpeFdpdGhvdXRQaHlzaWNzKG1hdHJpeDogSU1hdHJpeDQ0KSB7XG4gICAgaWYgKElzLm5vdC5leGlzdCh0aGlzLl9fcGFyZW50KSkge1xuICAgICAgdGhpcy5lbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxNYXRyaXhXaXRob3V0UGh5c2ljcyA9IG1hdHJpeDtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgcGFyZW50ID0gdGhpcy5fX3BhcmVudDtcbiAgICAgIGNvbnN0IGludk1hdHJpeCA9IE1hdHJpeDQ0LmludmVydFRvKHBhcmVudC5tYXRyaXhJbm5lciwgU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcF9tYXQ0XzQpO1xuICAgICAgdGhpcy5lbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxNYXRyaXhXaXRob3V0UGh5c2ljcyA9IE1hdHJpeDQ0Lm11bHRpcGx5VG8oXG4gICAgICAgIGludk1hdHJpeCxcbiAgICAgICAgbWF0cml4LFxuICAgICAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX21hdDRfM1xuICAgICAgKS5jbG9uZSgpO1xuICAgIH1cbiAgfVxuXG4gIHNldE1hdHJpeFRvUGh5c2ljcyhtYXRyaXg6IElNYXRyaXg0NCkge1xuICAgIHRoaXMuX19zZXRNYXRyaXhUb093blBoeXNpY3MobWF0cml4LCB0cnVlLCB0cnVlLCB0cnVlKTtcbiAgICB0aGlzLl9fc3luY0Rlc2NlbmRhbnRQaHlzaWNzVHJhbnNmb3Jtcyh0cnVlLCB0cnVlLCB0cnVlKTtcbiAgfVxuXG4gIHByaXZhdGUgX19zZXRNYXRyaXhUb093blBoeXNpY3MoXG4gICAgbWF0cml4OiBJTWF0cml4NDQsXG4gICAgdXBkYXRlUG9zaXRpb246IGJvb2xlYW4sXG4gICAgdXBkYXRlUm90YXRpb246IGJvb2xlYW4sXG4gICAgdXBkYXRlU2NhbGU6IGJvb2xlYW5cbiAgKSB7XG4gICAgY29uc3QgcGh5c2ljc0NvbXBvbmVudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0UGh5c2ljcygpO1xuICAgIGlmIChwaHlzaWNzQ29tcG9uZW50ICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIGlmIChwaHlzaWNzQ29tcG9uZW50LnN0cmF0ZWd5ICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgY29uc3Qgc3RyYXRlZ3kgPSBwaHlzaWNzQ29tcG9uZW50LnN0cmF0ZWd5O1xuICAgICAgICBpZiAodXBkYXRlUm90YXRpb24pIHtcbiAgICAgICAgICBjb25zdCB3b3JsZFJvdGF0aW9uID0gdGhpcy5nZXRRdWF0ZXJuaW9uUmVjdXJzaXZlbHlUbyhTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX3F1YXRfMyk7XG4gICAgICAgICAgaWYgKHN0cmF0ZWd5LnNldFJvdGF0aW9uICE9IG51bGwpIHtcbiAgICAgICAgICAgIHN0cmF0ZWd5LnNldFJvdGF0aW9uKHdvcmxkUm90YXRpb24pO1xuICAgICAgICAgIH0gZWxzZSBpZiAoc3RyYXRlZ3kuc2V0RXVsZXJBbmdsZSAhPSBudWxsKSB7XG4gICAgICAgICAgICBzdHJhdGVneS5zZXRFdWxlckFuZ2xlKHdvcmxkUm90YXRpb24udG9FdWxlckFuZ2xlc1RvKFNjZW5lR3JhcGhDb21wb25lbnQuX190bXBfZXVsZXIpKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgaWYgKHVwZGF0ZVBvc2l0aW9uICYmIHN0cmF0ZWd5LnNldFBvc2l0aW9uICE9IG51bGwpIHtcbiAgICAgICAgICBzdHJhdGVneS5zZXRQb3NpdGlvbihtYXRyaXguZ2V0VHJhbnNsYXRlVG8oU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcF90cmFuc2xhdGUpKTtcbiAgICAgICAgfVxuICAgICAgICBpZiAodXBkYXRlU2NhbGUgJiYgc3RyYXRlZ3kuc2V0U2NhbGUgIT0gbnVsbCkge1xuICAgICAgICAgIHN0cmF0ZWd5LnNldFNjYWxlKHRoaXMuX2dldFBoeXNpY3NXb3JsZFNjYWxlKG1hdHJpeCkpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX3N5bmNEZXNjZW5kYW50UGh5c2ljc1RyYW5zZm9ybXModXBkYXRlUG9zaXRpb246IGJvb2xlYW4sIHVwZGF0ZVJvdGF0aW9uOiBib29sZWFuLCB1cGRhdGVTY2FsZTogYm9vbGVhbikge1xuICAgIGNvbnN0IG93blBoeXNpY3NDb21wb25lbnRDb3VudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0UGh5c2ljcygpID09PSB1bmRlZmluZWQgPyAwIDogMTtcbiAgICBpZiAodGhpcy5fX3BoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZSA9PT0gb3duUGh5c2ljc0NvbXBvbmVudENvdW50KSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgLy8gVHJhbnNmb3JtQ29tcG9uZW50IGRpcnRpZXMgbWF0cmljZXMgZHVyaW5nIGl0cyBsb2dpYyBzdGFnZS4gTWF0ZXJpYWxpemUgdGhlXG4gICAgLy8gY3VycmVudCBjYWNoZSBmaXJzdCBzbyBkaXJ0eSBwcm9wYWdhdGlvbiByZWFjaGVzIGV2ZXJ5IGRlc2NlbmRhbnQgbm93LlxuICAgIHRoaXMubWF0cml4SW5uZXI7XG4gICAgdGhpcy5zZXRXb3JsZE1hdHJpeERpcnR5KCk7XG4gICAgZm9yIChjb25zdCBjaGlsZCBvZiB0aGlzLl9fY2hpbGRyZW4pIHtcbiAgICAgIGlmICghY2hpbGQudG9NYWtlV29ybGRNYXRyaXhUaGVTYW1lQXNMb2NhbE1hdHJpeCAmJiBjaGlsZC5fX3BoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZSA+IDApIHtcbiAgICAgICAgY2hpbGQuX19zeW5jUGh5c2ljc1RyYW5zZm9ybVJlY3Vyc2l2ZWx5KHVwZGF0ZVBvc2l0aW9uLCB1cGRhdGVSb3RhdGlvbiwgdXBkYXRlU2NhbGUpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19zeW5jUGh5c2ljc1RyYW5zZm9ybVJlY3Vyc2l2ZWx5KHVwZGF0ZVBvc2l0aW9uOiBib29sZWFuLCB1cGRhdGVSb3RhdGlvbjogYm9vbGVhbiwgdXBkYXRlU2NhbGU6IGJvb2xlYW4pIHtcbiAgICBpZiAodGhpcy5fX3BoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZSA9PT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fc2V0TWF0cml4VG9Pd25QaHlzaWNzKHRoaXMubWF0cml4SW5uZXIsIHVwZGF0ZVBvc2l0aW9uLCB1cGRhdGVSb3RhdGlvbiwgdXBkYXRlU2NhbGUpO1xuICAgIGZvciAoY29uc3QgY2hpbGQgb2YgdGhpcy5fX2NoaWxkcmVuKSB7XG4gICAgICBpZiAoIWNoaWxkLnRvTWFrZVdvcmxkTWF0cml4VGhlU2FtZUFzTG9jYWxNYXRyaXggJiYgY2hpbGQuX19waHlzaWNzQ29tcG9uZW50Q291bnRJblN1YnRyZWUgPiAwKSB7XG4gICAgICAgIGNoaWxkLl9fc3luY1BoeXNpY3NUcmFuc2Zvcm1SZWN1cnNpdmVseSh1cGRhdGVQb3NpdGlvbiwgdXBkYXRlUm90YXRpb24sIHVwZGF0ZVNjYWxlKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkcyB0aGF0IHRoaXMgZW50aXR5IGFjcXVpcmVkIGEgUGh5c2ljc0NvbXBvbmVudC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfb25QaHlzaWNzQ29tcG9uZW50QWRkZWQoKTogdm9pZCB7XG4gICAgdGhpcy5fX2FkanVzdFBoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZSgxKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmRzIHRoYXQgdGhpcyBlbnRpdHkgbG9zdCBpdHMgUGh5c2ljc0NvbXBvbmVudC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfb25QaHlzaWNzQ29tcG9uZW50UmVtb3ZlZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fYWRqdXN0UGh5c2ljc0NvbXBvbmVudENvdW50SW5TdWJ0cmVlKC0xKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHdoZXRoZXIgdGhpcyBub2RlIG9yIG9uZSBvZiBpdHMgZGVzY2VuZGFudHMgaGFzIGEgUGh5c2ljc0NvbXBvbmVudC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX2hhc1BoeXNpY3NDb21wb25lbnRJblN1YnRyZWUoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19waHlzaWNzQ29tcG9uZW50Q291bnRJblN1YnRyZWUgPiAwO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2FkanVzdFBoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZShkZWx0YTogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5fX3BoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZSArPSBkZWx0YTtcblxuICAgIGNvbnN0IHBhcmVudCA9IHRoaXMuX19wYXJlbnQ7XG4gICAgaWYgKHBhcmVudD8uX19jaGlsZHJlbi5pbmNsdWRlcyh0aGlzKSkge1xuICAgICAgcGFyZW50Ll9fYWRqdXN0UGh5c2ljc0NvbXBvbmVudENvdW50SW5TdWJ0cmVlKGRlbHRhKTtcbiAgICB9XG4gIH1cblxuICBzZXQgbWF0cml4KG1hdHJpeDogTXV0YWJsZU1hdHJpeDQ0KSB7XG4gICAgdGhpcy5zZXRNYXRyaXhXaXRob3V0UGh5c2ljcyhtYXRyaXgpO1xuICAgIHRoaXMuc2V0TWF0cml4VG9QaHlzaWNzKG1hdHJpeCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW50ZXJuYWwgd29ybGQgbWF0cml4IGluIHJlc3QgcG9zZSAobXV0YWJsZSByZWZlcmVuY2UpLlxuICAgKiBAcmV0dXJucyBUaGUgaW50ZXJuYWwgd29ybGQgbWF0cml4IGluIHJlc3QgcG9zZVxuICAgKi9cbiAgZ2V0IG1hdHJpeFJlc3RJbm5lcigpIHtcbiAgICBpZiAoIXRoaXMuX19pc1dvcmxkTWF0cml4UmVzdFVwVG9EYXRlKSB7XG4gICAgICB0aGlzLl9fY2FsY1dvcmxkTWF0cml4UmVzdFJlY3Vyc2l2ZWx5KCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRoaXMuX3dvcmxkTWF0cml4UmVzdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGEgY2xvbmUgb2YgdGhlIHdvcmxkIG1hdHJpeCBpbiByZXN0IHBvc2UuXG4gICAqIEByZXR1cm5zIEEgY2xvbmVkIGNvcHkgb2YgdGhlIHdvcmxkIG1hdHJpeCBpbiByZXN0IHBvc2VcbiAgICovXG4gIGdldCBtYXRyaXhSZXN0KCkge1xuICAgIHJldHVybiB0aGlzLm1hdHJpeFJlc3RJbm5lci5jbG9uZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGludGVybmFsIG5vcm1hbCBtYXRyaXggKG11dGFibGUgcmVmZXJlbmNlKS5cbiAgICogQHJldHVybnMgVGhlIGludGVybmFsIG5vcm1hbCBtYXRyaXhcbiAgICovXG4gIGdldCBub3JtYWxNYXRyaXhJbm5lcigpIHtcbiAgICBpZiAoIXRoaXMuX19pc05vcm1hbE1hdHJpeFVwVG9EYXRlKSB7XG4gICAgICBNYXRyaXg0NC5pbnZlcnRUbyh0aGlzLm1hdHJpeElubmVyLCBTY2VuZUdyYXBoQ29tcG9uZW50LmludmVydGVkTWF0cml4NDQpO1xuICAgICAgdGhpcy5fbm9ybWFsTWF0cml4LmNvcHlDb21wb25lbnRzKFNjZW5lR3JhcGhDb21wb25lbnQuaW52ZXJ0ZWRNYXRyaXg0NC50cmFuc3Bvc2UoKSk7XG4gICAgICB0aGlzLl9faXNOb3JtYWxNYXRyaXhVcFRvRGF0ZSA9IHRydWU7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9ub3JtYWxNYXRyaXg7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZW50aXR5IHdvcmxkIG1hdHJpeCB3aXRoIHNrZWxldGFsIGFuaW1hdGlvbiBhcHBsaWVkLlxuICAgKiBAcmV0dXJucyBBIGNsb25lZCBjb3B5IG9mIHRoZSBlbnRpdHkgd29ybGQgbWF0cml4IHdpdGggc2tlbGV0YWwgdHJhbnNmb3JtYXRpb25zXG4gICAqL1xuICBnZXQgZW50aXR5V29ybGRXaXRoU2tlbGV0YWxNYXRyaXgoKTogTXV0YWJsZU1hdHJpeDQ0IHtcbiAgICByZXR1cm4gdGhpcy5lbnRpdHlXb3JsZE1hdHJpeFdpdGhTa2VsZXRhbElubmVyLmNsb25lKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW50ZXJuYWwgZW50aXR5IHdvcmxkIG1hdHJpeCB3aXRoIHNrZWxldGFsIGFuaW1hdGlvbiBhcHBsaWVkLlxuICAgKiBAcmV0dXJucyBUaGUgaW50ZXJuYWwgZW50aXR5IHdvcmxkIG1hdHJpeCB3aXRoIHNrZWxldGFsIHRyYW5zZm9ybWF0aW9uc1xuICAgKi9cbiAgZ2V0IGVudGl0eVdvcmxkTWF0cml4V2l0aFNrZWxldGFsSW5uZXIoKTogTXV0YWJsZU1hdHJpeDQ0IHtcbiAgICBjb25zdCBza2VsZXRhbENvbXBvbmVudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0U2tlbGV0YWwoKTtcbiAgICBpZiAoSXMuZXhpc3Qoc2tlbGV0YWxDb21wb25lbnQpICYmIHNrZWxldGFsQ29tcG9uZW50LmlzV29ybGRNYXRyaXhVcGRhdGVkKSB7XG4gICAgICByZXR1cm4gc2tlbGV0YWxDb21wb25lbnQud29ybGRNYXRyaXhJbm5lcjtcbiAgICB9XG4gICAgY29uc3Qgc2NlbmVHcmFwaENvbXBvbmVudCA9IHRoaXMuZW50aXR5LmdldFNjZW5lR3JhcGgoKTtcbiAgICByZXR1cm4gc2NlbmVHcmFwaENvbXBvbmVudC5tYXRyaXhJbm5lcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGEgY2xvbmUgb2YgdGhlIG5vcm1hbCBtYXRyaXguXG4gICAqIEByZXR1cm5zIEEgY2xvbmVkIGNvcHkgb2YgdGhlIG5vcm1hbCBtYXRyaXhcbiAgICovXG4gIGdldCBub3JtYWxNYXRyaXgoKSB7XG4gICAgcmV0dXJuIHRoaXMubm9ybWFsTWF0cml4SW5uZXIuY2xvbmUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIHdvcmxkIG1hdHJpeCBpcyB1cC10by1kYXRlIHJlY3Vyc2l2ZWx5IHVwIHRoZSBoaWVyYXJjaHkuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIHdvcmxkIG1hdHJpeCBpcyB1cC10by1kYXRlIGZvciB0aGlzIG5vZGUgYW5kIGFsbCBpdHMgYW5jZXN0b3JzXG4gICAqL1xuICBpc1dvcmxkTWF0cml4VXBUb0RhdGVSZWN1cnNpdmVseSgpOiBib29sZWFuIHtcbiAgICBpZiAodGhpcy5fX2lzV29ybGRNYXRyaXhVcFRvRGF0ZSkge1xuICAgICAgaWYgKHRoaXMuX19wYXJlbnQpIHtcbiAgICAgICAgY29uc3QgcmVzdWx0ID0gdGhpcy5fX3BhcmVudC5pc1dvcmxkTWF0cml4VXBUb0RhdGVSZWN1cnNpdmVseSgpO1xuICAgICAgICByZXR1cm4gcmVzdWx0O1xuICAgICAgfVxuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWN1cnNpdmVseSBjYWxjdWxhdGVzIHRoZSB3b3JsZCBtYXRyaXggZnJvbSB0aGlzIG5vZGUgdXAgdG8gdGhlIHJvb3QuXG4gICAqXG4gICAqIFRoZSByZXN1bHQgaXMgbWVtb2l6ZWQgaW50byBgX3dvcmxkTWF0cml4YCBmb3IgZXZlcnkgbm9kZSB2aXNpdGVkIGJ5IHRoZSByZWN1cnNpb24sIG5vdCBvbmx5IHRoZVxuICAgKiBub2RlIHRoYXQgd2FzIHJlcXVlc3RlZC4gV2l0aG91dCB0aGUgd3JpdGUtYmFjaywgcHJvY2Vzc2luZyBjaGlsZHJlbiBiZWZvcmUgdGhlaXIgcGFyZW50cyB3b3VsZFxuICAgKiByZWNvbXB1dGUgdGhlIHNhbWUgYW5jZXN0b3IgbWF0cmljZXMgb25jZSBwZXIgZGVzY2VuZGFudC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGNhY2hlZCB3b3JsZCBtYXRyaXggb2YgdGhpcyBub2RlXG4gICAqL1xuICBwcml2YXRlIF9fY2FsY1dvcmxkTWF0cml4UmVjdXJzaXZlbHkoKTogTXV0YWJsZU1hdHJpeDQ0IHtcbiAgICBpZiAodGhpcy5fX2lzV29ybGRNYXRyaXhVcFRvRGF0ZSkge1xuICAgICAgcmV0dXJuIHRoaXMuX3dvcmxkTWF0cml4O1xuICAgIH1cblxuICAgIGNvbnN0IHRyYW5zZm9ybSA9IHRoaXMuZW50aXR5LmdldFRyYW5zZm9ybSgpITtcblxuICAgIGlmICh0aGlzLl9fcGFyZW50ID09IG51bGwgfHwgdGhpcy50b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4KSB7XG4gICAgICB0cmFuc2Zvcm0uZ2V0TG9jYWxNYXRyaXhJbm5lclRvKHRoaXMuX3dvcmxkTWF0cml4KTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgbWF0cml4RnJvbUFuY2VzdG9yVG9QYXJlbnQgPSB0aGlzLl9fcGFyZW50Ll9fY2FsY1dvcmxkTWF0cml4UmVjdXJzaXZlbHkoKTtcbiAgICAgIHRyYW5zZm9ybS5nZXRMb2NhbE1hdHJpeElubmVyVG8oU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcF9tYXQ0XzMpO1xuICAgICAgTXV0YWJsZU1hdHJpeDQ0Lm11bHRpcGx5VG8obWF0cml4RnJvbUFuY2VzdG9yVG9QYXJlbnQsIFNjZW5lR3JhcGhDb21wb25lbnQuX190bXBfbWF0NF8zLCB0aGlzLl93b3JsZE1hdHJpeCk7XG4gICAgfVxuICAgIHRoaXMuX19pc1dvcmxkTWF0cml4VXBUb0RhdGUgPSB0cnVlO1xuICAgIHJldHVybiB0aGlzLl93b3JsZE1hdHJpeDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWN1cnNpdmVseSBjYWxjdWxhdGVzIHRoZSB3b3JsZCBtYXRyaXggaW4gcmVzdCBwb3NlIGZyb20gdGhpcyBub2RlIHVwIHRvIHRoZSByb290LlxuICAgKiBAcmV0dXJucyBUaGUgY2FsY3VsYXRlZCB3b3JsZCBtYXRyaXggaW4gcmVzdCBwb3NlXG4gICAqL1xuICBwcml2YXRlIF9fY2FsY1dvcmxkTWF0cml4UmVzdFJlY3Vyc2l2ZWx5KCk6IE11dGFibGVNYXRyaXg0NCB7XG4gICAgaWYgKHRoaXMuX19pc1dvcmxkTWF0cml4UmVzdFVwVG9EYXRlKSB7XG4gICAgICByZXR1cm4gdGhpcy5fd29ybGRNYXRyaXhSZXN0O1xuICAgIH1cblxuICAgIGNvbnN0IHRyYW5zZm9ybSA9IHRoaXMuZW50aXR5LmdldFRyYW5zZm9ybSgpITtcblxuICAgIGlmICh0aGlzLl9fcGFyZW50ID09IG51bGwgfHwgdGhpcy50b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4KSB7XG4gICAgICB0cmFuc2Zvcm0uZ2V0TG9jYWxNYXRyaXhJbm5lclRvKHRoaXMuX3dvcmxkTWF0cml4UmVzdCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IG1hdHJpeEZyb21BbmNlc3RvclRvUGFyZW50ID0gdGhpcy5fX3BhcmVudC5fX2NhbGNXb3JsZE1hdHJpeFJlc3RSZWN1cnNpdmVseSgpO1xuICAgICAgdHJhbnNmb3JtLmdldExvY2FsTWF0cml4SW5uZXJUbyhTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX21hdDRfMyk7XG4gICAgICBNdXRhYmxlTWF0cml4NDQubXVsdGlwbHlUbyhtYXRyaXhGcm9tQW5jZXN0b3JUb1BhcmVudCwgU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcF9tYXQ0XzMsIHRoaXMuX3dvcmxkTWF0cml4UmVzdCk7XG4gICAgfVxuICAgIHRoaXMuX19pc1dvcmxkTWF0cml4UmVzdFVwVG9EYXRlID0gdHJ1ZTtcbiAgICByZXR1cm4gdGhpcy5fd29ybGRNYXRyaXhSZXN0O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHJvdGF0aW9uIHF1YXRlcm5pb24gYnkgcmVjdXJzaXZlbHkgY29tYmluaW5nIGxvY2FsIHJvdGF0aW9ucy5cbiAgICogVGhpcyBhbGxvY2F0ZXMgYSBuZXcgcXVhdGVybmlvbi4gVXNlIHtAbGluayBnZXRRdWF0ZXJuaW9uUmVjdXJzaXZlbHlUb31cbiAgICogd2hlbiBhIHByZS1hbGxvY2F0ZWQgb3V0cHV0IHF1YXRlcm5pb24gaXMgYXZhaWxhYmxlIChlLmcuIGluIGhvdCBwZXItZnJhbWUgcGF0aHMpLlxuICAgKiBAcmV0dXJucyBUaGUgd29ybGQgcm90YXRpb24gcXVhdGVybmlvblxuICAgKi9cbiAgZ2V0UXVhdGVybmlvblJlY3Vyc2l2ZWx5KCk6IElRdWF0ZXJuaW9uIHtcbiAgICByZXR1cm4gUXVhdGVybmlvbi5mcm9tQ29weVF1YXRlcm5pb24odGhpcy5nZXRRdWF0ZXJuaW9uUmVjdXJzaXZlbHlUbyhTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX3F1YXRfMSkpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHJvdGF0aW9uIHF1YXRlcm5pb24gYnkgcmVjdXJzaXZlbHkgY29tYmluaW5nIGxvY2FsIHJvdGF0aW9uc1xuICAgKiBhbmQgc3RvcmVzIHRoZSByZXN1bHQgaW4gdGhlIGdpdmVuIG91dHB1dCBxdWF0ZXJuaW9uIHdpdGhvdXQgYWxsb2NhdGluZy5cbiAgICogQHBhcmFtIG91dCAtIFRoZSBvdXRwdXQgcXVhdGVybmlvbiB0byBzdG9yZSB0aGUgcmVzdWx0XG4gICAqIEByZXR1cm5zIFRoZSBvdXRwdXQgcXVhdGVybmlvbiBjb250YWluaW5nIHRoZSB3b3JsZCByb3RhdGlvblxuICAgKi9cbiAgZ2V0UXVhdGVybmlvblJlY3Vyc2l2ZWx5VG8ob3V0OiBJTXV0YWJsZVF1YXRlcm5pb24pOiBJTXV0YWJsZVF1YXRlcm5pb24ge1xuICAgIGNvbnN0IGxvY2FsUm90YXRpb24gPSB0aGlzLmVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFJvdGF0aW9uSW5uZXI7XG4gICAgaWYgKHRoaXMuX19wYXJlbnQgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIG91dC5jb3B5Q29tcG9uZW50cyhsb2NhbFJvdGF0aW9uKTtcbiAgICB9XG5cbiAgICAvLyBUaGUgcmVjdXJzaW9uIHJldXNlcyBhIHNpbmdsZSB0ZW1wb3JhcnkgcXVhdGVybmlvbjogUXVhdGVybmlvbi5tdWx0aXBseVRvXG4gICAgLy8gY29tcHV0ZXMgYWxsIGNvbXBvbmVudHMgYmVmb3JlIHdyaXRpbmcgdG8gdGhlIG91dHB1dCwgc28gdXNpbmcgdGhlIHNhbWVcbiAgICAvLyBpbnN0YW5jZSBhcyBib3RoIGFuIGlucHV0IGFuZCB0aGUgb3V0cHV0IGlzIHNhZmUuXG4gICAgdGhpcy5fX3BhcmVudC5nZXRRdWF0ZXJuaW9uUmVjdXJzaXZlbHlUbyhTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX3F1YXRfMCk7XG4gICAgcmV0dXJuIFF1YXRlcm5pb24ubXVsdGlwbHlUbyhTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX3F1YXRfMCwgbG9jYWxSb3RhdGlvbiwgb3V0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB3b3JsZCBwb3NpdGlvbiBvZiB0aGlzIG5vZGUuXG4gICAqIEByZXR1cm5zIFRoZSB3b3JsZCBwb3NpdGlvbiBhcyBhIFZlY3RvcjNcbiAgICovXG4gIGdldCB3b3JsZFBvc2l0aW9uKCk6IFZlY3RvcjMge1xuICAgIGNvbnN0IHplcm9WZWN0b3IgPSBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fb3JpZ2luVmVjdG9yMztcbiAgICB0aGlzLm1hdHJpeElubmVyLm11bHRpcGx5VmVjdG9yM1RvKHplcm9WZWN0b3IsIFNjZW5lR3JhcGhDb21wb25lbnQucmV0dXJuVmVjdG9yMyk7XG4gICAgcmV0dXJuIFNjZW5lR3JhcGhDb21wb25lbnQucmV0dXJuVmVjdG9yMyBhcyBWZWN0b3IzO1xuICB9XG5cbiAgLyoqXG4gICAqIFRyYW5zZm9ybXMgYSBsb2NhbCBwb3NpdGlvbiB0byB3b3JsZCBzcGFjZS5cbiAgICogQHBhcmFtIGxvY2FsUG9zaXRpb24gLSBUaGUgcG9zaXRpb24gaW4gbG9jYWwgc3BhY2VcbiAgICogQHJldHVybnMgVGhlIHBvc2l0aW9uIGluIHdvcmxkIHNwYWNlXG4gICAqL1xuICBnZXRXb3JsZFBvc2l0aW9uT2YobG9jYWxQb3NpdGlvbjogVmVjdG9yMykge1xuICAgIHJldHVybiB0aGlzLm1hdHJpeElubmVyLm11bHRpcGx5VmVjdG9yMyhsb2NhbFBvc2l0aW9uKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUcmFuc2Zvcm1zIGEgbG9jYWwgcG9zaXRpb24gdG8gd29ybGQgc3BhY2UgYW5kIHN0b3JlcyB0aGUgcmVzdWx0IGluIHRoZSBvdXRwdXQgdmVjdG9yLlxuICAgKiBAcGFyYW0gbG9jYWxQb3NpdGlvbiAtIFRoZSBwb3NpdGlvbiBpbiBsb2NhbCBzcGFjZVxuICAgKiBAcGFyYW0gb3V0IC0gVGhlIG91dHB1dCB2ZWN0b3IgdG8gc3RvcmUgdGhlIHJlc3VsdFxuICAgKiBAcmV0dXJucyBUaGUgb3V0cHV0IHZlY3RvciBjb250YWluaW5nIHRoZSB3b3JsZCBwb3NpdGlvblxuICAgKi9cbiAgZ2V0V29ybGRQb3NpdGlvbk9mVG8obG9jYWxQb3NpdGlvbjogVmVjdG9yMywgb3V0OiBNdXRhYmxlVmVjdG9yMykge1xuICAgIHJldHVybiB0aGlzLm1hdHJpeElubmVyLm11bHRpcGx5VmVjdG9yM1RvKGxvY2FsUG9zaXRpb24sIG91dCk7XG4gIH1cblxuICAvKipcbiAgICogVHJhbnNmb3JtcyBhIHdvcmxkIHBvc2l0aW9uIHRvIGxvY2FsIHNwYWNlLlxuICAgKiBAcGFyYW0gd29ybGRQb3NpdGlvbiAtIFRoZSBwb3NpdGlvbiBpbiB3b3JsZCBzcGFjZVxuICAgKiBAcmV0dXJucyBUaGUgcG9zaXRpb24gaW4gbG9jYWwgc3BhY2VcbiAgICovXG4gIGdldExvY2FsUG9zaXRpb25PZih3b3JsZFBvc2l0aW9uOiBWZWN0b3IzKTogVmVjdG9yMyB7XG4gICAgcmV0dXJuIE1hdHJpeDQ0LmludmVydCh0aGlzLm1hdHJpeElubmVyKS5tdWx0aXBseVZlY3RvcjMod29ybGRQb3NpdGlvbik7XG4gIH1cblxuICAvKipcbiAgICogVHJhbnNmb3JtcyBhIHdvcmxkIHBvc2l0aW9uIHRvIGxvY2FsIHNwYWNlIGFuZCBzdG9yZXMgdGhlIHJlc3VsdCBpbiB0aGUgb3V0cHV0IHZlY3Rvci5cbiAgICogQHBhcmFtIHdvcmxkUG9zaXRpb24gLSBUaGUgcG9zaXRpb24gaW4gd29ybGQgc3BhY2VcbiAgICogQHBhcmFtIG91dCAtIFRoZSBvdXRwdXQgdmVjdG9yIHRvIHN0b3JlIHRoZSByZXN1bHRcbiAgICogQHJldHVybnMgVGhlIG91dHB1dCB2ZWN0b3IgY29udGFpbmluZyB0aGUgbG9jYWwgcG9zaXRpb25cbiAgICovXG4gIGdldExvY2FsUG9zaXRpb25PZlRvKHdvcmxkUG9zaXRpb246IFZlY3RvcjMsIG91dDogTXV0YWJsZVZlY3RvcjMpOiBWZWN0b3IzIHtcbiAgICByZXR1cm4gTWF0cml4NDQuaW52ZXJ0VG8odGhpcy5tYXRyaXhJbm5lciwgU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcF9tYXQ0KS5tdWx0aXBseVZlY3RvcjNUbyh3b3JsZFBvc2l0aW9uLCBvdXQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkLXNwYWNlIEFBQkIgKEF4aXMtQWxpZ25lZCBCb3VuZGluZyBCb3gpIG9mIHRoaXMgbm9kZS5cbiAgICogQHJldHVybnMgVGhlIHdvcmxkIEFBQkIgb2YgdGhpcyBub2RlXG4gICAqL1xuICBnZXRXb3JsZEFBQkIoKSB7XG4gICAgY29uc3QgYWFiYiA9IG5ldyBBQUJCKCk7XG4gICAgY29uc3QgbWVzaENvbXBvbmVudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgIGlmIChJcy5leGlzdChtZXNoQ29tcG9uZW50KSAmJiBJcy5leGlzdChtZXNoQ29tcG9uZW50Lm1lc2gpKSB7XG4gICAgICBhYWJiLm1lcmdlQUFCQihtZXNoQ29tcG9uZW50Lm1lc2guQUFCQik7XG5cbiAgICAgIEFBQkIubXVsdGlwbHlNYXRyaXhUbyh0aGlzLmVudGl0eS5nZXRTY2VuZUdyYXBoKCkubWF0cml4SW5uZXIsIGFhYmIsIFNjZW5lR3JhcGhDb21wb25lbnQuX190bXBBQUJCKTtcbiAgICB9IGVsc2Uge1xuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcEFBQkIuaW5pdGlhbGl6ZSgpO1xuICAgIH1cblxuICAgIGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50ID0gdGhpcy5lbnRpdHkudHJ5VG9HZXRSYXltYXJjaGluZygpO1xuICAgIGlmIChJcy5leGlzdChyYXltYXJjaGluZ0NvbXBvbmVudCkpIHtcbiAgICAgIGNvbnN0IHJheW1hcmNoaW5nQUFCQiA9IHJheW1hcmNoaW5nQ29tcG9uZW50LmNhbGNXb3JsZEFBQkIoKTtcbiAgICAgIGlmIChyYXltYXJjaGluZ0FBQkIgIT0gbnVsbCkge1xuICAgICAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wQUFCQi5tZXJnZUFBQkIocmF5bWFyY2hpbmdBQUJCKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcEFBQkI7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyB0aGUgbWVyZ2VkIHdvcmxkIEFBQkIgaW5jbHVkaW5nIGFsbCBjaGlsZHJlbi5cbiAgICogQHJldHVybnMgVGhlIG1lcmdlZCB3b3JsZCBBQUJCIG9mIHRoaXMgbm9kZSBhbmQgYWxsIGl0cyBkZXNjZW5kYW50c1xuICAgKi9cbiAgY2FsY1dvcmxkTWVyZ2VkQUFCQigpIHtcbiAgICBjb25zdCBhYWJiID0gdGhpcy5nZXRXb3JsZEFBQkIoKS5jbG9uZSgpO1xuICAgIGZvciAoY29uc3QgY2hpbGQgb2YgdGhpcy5jaGlsZHJlbikge1xuICAgICAgY29uc3QgY2hpbGRBQUJCID0gY2hpbGQuY2FsY1dvcmxkTWVyZ2VkQUFCQigpO1xuICAgICAgYWFiYi5tZXJnZUFBQkIoY2hpbGRBQUJCKTtcbiAgICB9XG4gICAgdGhpcy5fX3dvcmxkTWVyZ2VkQUFCQiA9IGFhYmI7XG5cbiAgICByZXR1cm4gYWFiYjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjYWNoZWQgbWVyZ2VkIHdvcmxkIEFBQkIsIHJlY2FsY3VsYXRpbmcgaWYgZGlydHkuXG4gICAqIEByZXR1cm5zIFRoZSBtZXJnZWQgd29ybGQgQUFCQiBvZiB0aGlzIG5vZGUgYW5kIGFsbCBpdHMgZGVzY2VuZGFudHNcbiAgICovXG4gIGdldCB3b3JsZE1lcmdlZEFBQkIoKSB7XG4gICAgaWYgKHRoaXMuX19pc1dvcmxkQUFCQkRpcnR5KSB7XG4gICAgICB0aGlzLmNhbGNXb3JsZE1lcmdlZEFBQkIoKTtcbiAgICAgIHRoaXMuX19pc1dvcmxkQUFCQkRpcnR5ID0gZmFsc2U7XG4gICAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fYWFiYkRpcnR5Q2hhaW5FcG9jaCsrO1xuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX2FhYmJEaXJ0eUNoYWluRXBvY2hXaXRoU2tlbGV0YWwrKztcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX193b3JsZE1lcmdlZEFBQkI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgd29ybGQtc3BhY2UgQUFCQiB3aXRoIHNrZWxldGFsIGFuaW1hdGlvbiBhcHBsaWVkLlxuICAgKiBAcmV0dXJucyBUaGUgd29ybGQgQUFCQiB3aXRoIHNrZWxldGFsIHRyYW5zZm9ybWF0aW9uc1xuICAgKi9cbiAgZ2V0V29ybGRBQUJCV2l0aFNrZWxldGFsKCkge1xuICAgIGNvbnN0IGFhYmIgPSBuZXcgQUFCQigpO1xuICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSB0aGlzLmVudGl0eS50cnlUb0dldE1lc2goKTtcbiAgICBpZiAoSXMuZXhpc3QobWVzaENvbXBvbmVudCkgJiYgSXMuZXhpc3QobWVzaENvbXBvbmVudC5tZXNoKSkge1xuICAgICAgYWFiYi5tZXJnZUFBQkIobWVzaENvbXBvbmVudC5tZXNoLkFBQkIpO1xuXG4gICAgICBBQUJCLm11bHRpcGx5TWF0cml4VG8oXG4gICAgICAgIHRoaXMuZW50aXR5LmdldFNjZW5lR3JhcGgoKS5lbnRpdHlXb3JsZE1hdHJpeFdpdGhTa2VsZXRhbElubmVyLFxuICAgICAgICBhYWJiLFxuICAgICAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wQUFCQlxuICAgICAgKTtcbiAgICB9IGVsc2Uge1xuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcEFBQkIuaW5pdGlhbGl6ZSgpO1xuICAgIH1cblxuICAgIGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50ID0gdGhpcy5lbnRpdHkudHJ5VG9HZXRSYXltYXJjaGluZygpO1xuICAgIGlmIChJcy5leGlzdChyYXltYXJjaGluZ0NvbXBvbmVudCkpIHtcbiAgICAgIGNvbnN0IHJheW1hcmNoaW5nQUFCQiA9IHJheW1hcmNoaW5nQ29tcG9uZW50LmNhbGNXb3JsZEFBQkIoKTtcbiAgICAgIGlmIChyYXltYXJjaGluZ0FBQkIgIT0gbnVsbCkge1xuICAgICAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wQUFCQi5tZXJnZUFBQkIocmF5bWFyY2hpbmdBQUJCKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcEFBQkI7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyB0aGUgbWVyZ2VkIHdvcmxkIEFBQkIgd2l0aCBza2VsZXRhbCBhbmltYXRpb24gaW5jbHVkaW5nIGFsbCBjaGlsZHJlbi5cbiAgICogQHJldHVybnMgVGhlIG1lcmdlZCB3b3JsZCBBQUJCIHdpdGggc2tlbGV0YWwgdHJhbnNmb3JtYXRpb25zXG4gICAqL1xuICBjYWxjV29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsKCkge1xuICAgIGNvbnN0IGFhYmIgPSB0aGlzLmdldFdvcmxkQUFCQldpdGhTa2VsZXRhbCgpLmNsb25lKCk7XG4gICAgZm9yIChjb25zdCBjaGlsZCBvZiB0aGlzLmNoaWxkcmVuKSB7XG4gICAgICBjb25zdCBjaGlsZEFBQkIgPSBjaGlsZC5jYWxjV29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsKCk7XG4gICAgICBhYWJiLm1lcmdlQUFCQihjaGlsZEFBQkIpO1xuICAgIH1cbiAgICB0aGlzLl9fd29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsID0gYWFiYjtcblxuICAgIHJldHVybiBhYWJiO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhY2hlZCBtZXJnZWQgd29ybGQgQUFCQiB3aXRoIHNrZWxldGFsIGFuaW1hdGlvbiwgcmVjYWxjdWxhdGluZyBpZiBkaXJ0eS5cbiAgICogQHJldHVybnMgVGhlIG1lcmdlZCB3b3JsZCBBQUJCIHdpdGggc2tlbGV0YWwgdHJhbnNmb3JtYXRpb25zXG4gICAqL1xuICBnZXQgd29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsKCkge1xuICAgIGlmICh0aGlzLl9faXNXb3JsZEFBQkJEaXJ0eVdpdGhTa2VsZXRhbCkge1xuICAgICAgdGhpcy5jYWxjV29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsKCk7XG4gICAgICB0aGlzLl9faXNXb3JsZEFBQkJEaXJ0eVdpdGhTa2VsZXRhbCA9IGZhbHNlO1xuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX2FhYmJEaXJ0eUNoYWluRXBvY2grKztcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQuX19hYWJiRGlydHlDaGFpbkVwb2NoV2l0aFNrZWxldGFsKys7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIHJheSBjYXN0aW5nIGFnYWluc3QgYWxsIG1lc2ggYW5kIHJheW1hcmNoaW5nIGNvbXBvbmVudHMgaW4gdGhpcyBoaWVyYXJjaHkuXG4gICAqXG4gICAqIEBwYXJhbSBzcmNQb2ludEluV29ybGQgLSBUaGUgcmF5IG9yaWdpbiBwb2ludCBpbiB3b3JsZCBzcGFjZVxuICAgKiBAcGFyYW0gZGlyZWN0aW9uSW5Xb3JsZCAtIFRoZSByYXkgZGlyZWN0aW9uIHZlY3RvciBpbiB3b3JsZCBzcGFjZSAoc2hvdWxkIGJlIG5vcm1hbGl6ZWQpXG4gICAqIEBwYXJhbSBkb3RUaHJlc2hvbGQgLSBUaHJlc2hvbGQgZm9yIHRyaWFuZ2xlLXJheSBpbnRlcnNlY3Rpb24gYW5nbGUgKGRlZmF1bHQ6IDApXG4gICAqIEBwYXJhbSBpZ25vcmVNZXNoQ29tcG9uZW50cyAtIEFycmF5IG9mIG1lc2ggY29tcG9uZW50cyB0byBleGNsdWRlIGZyb20gcmF5IGNhc3RpbmcgKGRlZmF1bHQ6IFtdKVxuICAgKiBAcmV0dXJucyBSYXkgY2FzdGluZyByZXN1bHQgY29udGFpbmluZyBpbnRlcnNlY3Rpb24gaW5mb3JtYXRpb25cbiAgICovXG4gIHB1YmxpYyBjYXN0UmF5KFxuICAgIHNyY1BvaW50SW5Xb3JsZDogVmVjdG9yMyxcbiAgICBkaXJlY3Rpb25JbldvcmxkOiBWZWN0b3IzLFxuICAgIGRvdFRocmVzaG9sZCA9IDAsXG4gICAgaWdub3JlTWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSA9IFtdXG4gICk6IFJheWNhc3RSZXN1bHRFeDIge1xuICAgIGNvbnN0IGNvbGxlY3RlZFNnQ29tcG9uZW50cyA9IGZsYXR0ZW5IaWVyYXJjaHkodGhpcywgZmFsc2UpO1xuICAgIGNvbnN0IG1lc2hDb21wb25lbnRzOiBNZXNoQ29tcG9uZW50W10gPSBbXTtcbiAgICBmb3IgKGNvbnN0IHNnIG9mIGNvbGxlY3RlZFNnQ29tcG9uZW50cykge1xuICAgICAgY29uc3QgbWVzaCA9IHNnLmVudGl0eS50cnlUb0dldE1lc2goKTtcbiAgICAgIGlmIChtZXNoKSB7XG4gICAgICAgIG1lc2hDb21wb25lbnRzLnB1c2gobWVzaCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgbGV0IHJheURpc3RhbmNlID0gTnVtYmVyLk1BWF9WQUxVRTtcbiAgICBsZXQgaW50ZXJzZWN0ZWRQb3NpdGlvbjtcbiAgICBsZXQgc2VsZWN0ZWRNZXNoQ29tcG9uZW50O1xuICAgIGxldCBzZWxlY3RlZFJheW1hcmNoaW5nQ29tcG9uZW50O1xuICAgIGxldCB1ID0gMDtcbiAgICBsZXQgdiA9IDA7XG4gICAgZm9yIChjb25zdCBtZXNoQ29tcG9uZW50IG9mIG1lc2hDb21wb25lbnRzKSB7XG4gICAgICBpZiAoIW1lc2hDb21wb25lbnQuZW50aXR5LmdldFNjZW5lR3JhcGgoKSEuaXNWaXNpYmxlKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgaWYgKCFtZXNoQ29tcG9uZW50LmlzUGlja2FibGUpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBpZiAoaWdub3JlTWVzaENvbXBvbmVudHMuaW5kZXhPZihtZXNoQ29tcG9uZW50KSAhPT0gLTEpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCByZXN1bHQgPSBtZXNoQ29tcG9uZW50LmNhc3RSYXkoc3JjUG9pbnRJbldvcmxkLCBkaXJlY3Rpb25JbldvcmxkLCBkb3RUaHJlc2hvbGQpO1xuICAgICAgaWYgKElzLmRlZmluZWQocmVzdWx0LmRhdGEpICYmIHJlc3VsdC5kYXRhLnQgPCByYXlEaXN0YW5jZSkge1xuICAgICAgICByYXlEaXN0YW5jZSA9IHJlc3VsdC5kYXRhLnQ7XG4gICAgICAgIGludGVyc2VjdGVkUG9zaXRpb24gPSByZXN1bHQuZGF0YS5wb3NpdGlvbjtcbiAgICAgICAgc2VsZWN0ZWRNZXNoQ29tcG9uZW50ID0gbWVzaENvbXBvbmVudDtcbiAgICAgICAgc2VsZWN0ZWRSYXltYXJjaGluZ0NvbXBvbmVudCA9IHVuZGVmaW5lZDtcbiAgICAgICAgdSA9IHJlc3VsdC5kYXRhLnU7XG4gICAgICAgIHYgPSByZXN1bHQuZGF0YS52O1xuICAgICAgfVxuICAgIH1cblxuICAgIGZvciAoY29uc3Qgc2cgb2YgY29sbGVjdGVkU2dDb21wb25lbnRzKSB7XG4gICAgICBjb25zdCByYXltYXJjaGluZ0NvbXBvbmVudCA9IHNnLmVudGl0eS50cnlUb0dldFJheW1hcmNoaW5nKCk7XG4gICAgICBpZiAocmF5bWFyY2hpbmdDb21wb25lbnQgPT0gbnVsbCB8fCAhcmF5bWFyY2hpbmdDb21wb25lbnQuaXNQaWNrYWJsZSB8fCAhc2cuaXNWaXNpYmxlKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgcmVzdWx0ID0gcmF5bWFyY2hpbmdDb21wb25lbnQuY2FzdFJheShzcmNQb2ludEluV29ybGQsIGRpcmVjdGlvbkluV29ybGQpO1xuICAgICAgaWYgKHJlc3VsdCAhPSBudWxsICYmIHJlc3VsdC50IDwgcmF5RGlzdGFuY2UpIHtcbiAgICAgICAgcmF5RGlzdGFuY2UgPSByZXN1bHQudDtcbiAgICAgICAgaW50ZXJzZWN0ZWRQb3NpdGlvbiA9IHJlc3VsdC5wb3NpdGlvbjtcbiAgICAgICAgc2VsZWN0ZWRNZXNoQ29tcG9uZW50ID0gdW5kZWZpbmVkO1xuICAgICAgICBzZWxlY3RlZFJheW1hcmNoaW5nQ29tcG9uZW50ID0gcmF5bWFyY2hpbmdDb21wb25lbnQ7XG4gICAgICAgIHUgPSAwO1xuICAgICAgICB2ID0gMDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoKElzLmV4aXN0KHNlbGVjdGVkTWVzaENvbXBvbmVudCkgfHwgSXMuZXhpc3Qoc2VsZWN0ZWRSYXltYXJjaGluZ0NvbXBvbmVudCkpICYmIElzLmV4aXN0KGludGVyc2VjdGVkUG9zaXRpb24pKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByZXN1bHQ6IHRydWUsXG4gICAgICAgIGRhdGE6IHtcbiAgICAgICAgICB0OiByYXlEaXN0YW5jZSxcbiAgICAgICAgICB1LFxuICAgICAgICAgIHYsXG4gICAgICAgICAgcG9zaXRpb246IGludGVyc2VjdGVkUG9zaXRpb24sXG4gICAgICAgICAgc2VsZWN0ZWRNZXNoQ29tcG9uZW50LFxuICAgICAgICAgIHNlbGVjdGVkUmF5bWFyY2hpbmdDb21wb25lbnQsXG4gICAgICAgIH0sXG4gICAgICB9O1xuICAgIH1cbiAgICByZXR1cm4ge1xuICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIHJheSBjYXN0aW5nIGZyb20gc2NyZWVuIGNvb3JkaW5hdGVzIGFnYWluc3QgYWxsIG1lc2ggYW5kIHJheW1hcmNoaW5nIGNvbXBvbmVudHMgaW4gdGhpcyBoaWVyYXJjaHkuXG4gICAqXG4gICAqIEBwYXJhbSB4IC0gU2NyZWVuIHggY29vcmRpbmF0ZVxuICAgKiBAcGFyYW0geSAtIFNjcmVlbiB5IGNvb3JkaW5hdGVcbiAgICogQHBhcmFtIGNhbWVyYSAtIFRoZSBjYW1lcmEgY29tcG9uZW50IHRvIHVzZSBmb3Igc2NyZWVuLXRvLXdvcmxkIHByb2plY3Rpb25cbiAgICogQHBhcmFtIHZpZXdwb3J0IC0gVmlld3BvcnQgcmVjdGFuZ2xlIGFzIFZlY3RvcjQgKHgsIHksIHdpZHRoLCBoZWlnaHQpXG4gICAqIEBwYXJhbSBkb3RUaHJlc2hvbGQgLSBUaHJlc2hvbGQgZm9yIHRyaWFuZ2xlLXJheSBpbnRlcnNlY3Rpb24gYW5nbGUgKGRlZmF1bHQ6IDApXG4gICAqIEBwYXJhbSBpZ25vcmVNZXNoQ29tcG9uZW50cyAtIEFycmF5IG9mIG1lc2ggY29tcG9uZW50cyB0byBleGNsdWRlIGZyb20gcmF5IGNhc3RpbmcgKGRlZmF1bHQ6IFtdKVxuICAgKiBAcmV0dXJucyBSYXkgY2FzdGluZyByZXN1bHQgY29udGFpbmluZyBpbnRlcnNlY3Rpb24gaW5mb3JtYXRpb24gaW4gd29ybGQgc3BhY2VcbiAgICovXG4gIGNhc3RSYXlGcm9tU2NyZWVuKFxuICAgIHg6IG51bWJlcixcbiAgICB5OiBudW1iZXIsXG4gICAgY2FtZXJhOiBDYW1lcmFDb21wb25lbnQsXG4gICAgdmlld3BvcnQ6IFZlY3RvcjQsXG4gICAgZG90VGhyZXNob2xkID0gMCxcbiAgICBpZ25vcmVNZXNoQ29tcG9uZW50czogTWVzaENvbXBvbmVudFtdID0gW11cbiAgKTogUmF5Y2FzdFJlc3VsdEV4MiB7XG4gICAgY29uc3QgY29sbGVjdGVkU2dDb21wb25lbnRzID0gZmxhdHRlbkhpZXJhcmNoeSh0aGlzLCBmYWxzZSk7XG4gICAgY29uc3QgbWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSA9IFtdO1xuICAgIGZvciAoY29uc3Qgc2cgb2YgY29sbGVjdGVkU2dDb21wb25lbnRzKSB7XG4gICAgICBjb25zdCBtZXNoID0gc2cuZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgaWYgKG1lc2gpIHtcbiAgICAgICAgbWVzaENvbXBvbmVudHMucHVzaChtZXNoKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBsZXQgcmF5RGlzdGFuY2UgPSBOdW1iZXIuTUFYX1ZBTFVFO1xuICAgIGxldCBpbnRlcnNlY3RlZFBvc2l0aW9uO1xuICAgIGxldCBzZWxlY3RlZE1lc2hDb21wb25lbnQ7XG4gICAgbGV0IHNlbGVjdGVkUmF5bWFyY2hpbmdDb21wb25lbnQ7XG4gICAgbGV0IHUgPSAwO1xuICAgIGxldCB2ID0gMDtcbiAgICBmb3IgKGNvbnN0IG1lc2hDb21wb25lbnQgb2YgbWVzaENvbXBvbmVudHMpIHtcbiAgICAgIGlmICghbWVzaENvbXBvbmVudC5lbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGlmICghbWVzaENvbXBvbmVudC5pc1BpY2thYmxlKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgaWYgKGlnbm9yZU1lc2hDb21wb25lbnRzLmluZGV4T2YobWVzaENvbXBvbmVudCkgIT09IC0xKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgcmVzdWx0ID0gbWVzaENvbXBvbmVudC5jYXN0UmF5RnJvbVNjcmVlbkluV29ybGQoeCwgeSwgY2FtZXJhLCB2aWV3cG9ydCwgZG90VGhyZXNob2xkKTtcbiAgICAgIGlmIChJcy5kZWZpbmVkKHJlc3VsdC5kYXRhKSAmJiByZXN1bHQuZGF0YS50IDwgcmF5RGlzdGFuY2UpIHtcbiAgICAgICAgcmF5RGlzdGFuY2UgPSByZXN1bHQuZGF0YS50O1xuICAgICAgICBpbnRlcnNlY3RlZFBvc2l0aW9uID0gcmVzdWx0LmRhdGEucG9zaXRpb247XG4gICAgICAgIHNlbGVjdGVkTWVzaENvbXBvbmVudCA9IG1lc2hDb21wb25lbnQ7XG4gICAgICAgIHNlbGVjdGVkUmF5bWFyY2hpbmdDb21wb25lbnQgPSB1bmRlZmluZWQ7XG4gICAgICAgIHUgPSByZXN1bHQuZGF0YS51O1xuICAgICAgICB2ID0gcmVzdWx0LmRhdGEudjtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGNvbnN0IHNnIG9mIGNvbGxlY3RlZFNnQ29tcG9uZW50cykge1xuICAgICAgY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnQgPSBzZy5lbnRpdHkudHJ5VG9HZXRSYXltYXJjaGluZygpO1xuICAgICAgaWYgKHJheW1hcmNoaW5nQ29tcG9uZW50ID09IG51bGwgfHwgIXJheW1hcmNoaW5nQ29tcG9uZW50LmlzUGlja2FibGUgfHwgIXNnLmlzVmlzaWJsZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHJlc3VsdCA9IHJheW1hcmNoaW5nQ29tcG9uZW50LmNhc3RSYXlGcm9tU2NyZWVuKHgsIHksIGNhbWVyYSwgdmlld3BvcnQpO1xuICAgICAgaWYgKHJlc3VsdC5yZXN1bHQgJiYgcmVzdWx0LmRhdGEgIT0gbnVsbCAmJiByZXN1bHQuZGF0YS50IDwgcmF5RGlzdGFuY2UpIHtcbiAgICAgICAgcmF5RGlzdGFuY2UgPSByZXN1bHQuZGF0YS50O1xuICAgICAgICBpbnRlcnNlY3RlZFBvc2l0aW9uID0gcmVzdWx0LmRhdGEucG9zaXRpb247XG4gICAgICAgIHNlbGVjdGVkTWVzaENvbXBvbmVudCA9IHVuZGVmaW5lZDtcbiAgICAgICAgc2VsZWN0ZWRSYXltYXJjaGluZ0NvbXBvbmVudCA9IHJheW1hcmNoaW5nQ29tcG9uZW50O1xuICAgICAgICB1ID0gMDtcbiAgICAgICAgdiA9IDA7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKChJcy5leGlzdChzZWxlY3RlZE1lc2hDb21wb25lbnQpIHx8IElzLmV4aXN0KHNlbGVjdGVkUmF5bWFyY2hpbmdDb21wb25lbnQpKSAmJiBJcy5leGlzdChpbnRlcnNlY3RlZFBvc2l0aW9uKSkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgcmVzdWx0OiB0cnVlLFxuICAgICAgICBkYXRhOiB7XG4gICAgICAgICAgdDogcmF5RGlzdGFuY2UsXG4gICAgICAgICAgdSxcbiAgICAgICAgICB2LFxuICAgICAgICAgIHBvc2l0aW9uOiBpbnRlcnNlY3RlZFBvc2l0aW9uLFxuICAgICAgICAgIHNlbGVjdGVkTWVzaENvbXBvbmVudCxcbiAgICAgICAgICBzZWxlY3RlZFJheW1hcmNoaW5nQ29tcG9uZW50LFxuICAgICAgICB9LFxuICAgICAgfTtcbiAgICB9XG4gICAgcmV0dXJuIHtcbiAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2FkcyB0aGUgY29tcG9uZW50IGFuZCBtb3ZlcyB0byB0aGUgTG9naWMgc3RhZ2UuXG4gICAqL1xuICAkbG9hZCgpIHtcbiAgICB0aGlzLm1vdmVTdGFnZVRvKFByb2Nlc3NTdGFnZS5Mb2dpYyk7XG4gIH1cblxuICAvKipcbiAgICogRXhlY3V0ZXMgbG9naWMgc3RhZ2UgcHJvY2Vzc2luZyBpbmNsdWRpbmcgbWF0cml4IHVwZGF0ZXMgYW5kIGdpem1vIHVwZGF0ZXMuXG4gICAqL1xuICAkbG9naWMoKSB7XG4gICAgLy8gTm90aGluZyB0aGlzIG5vZGUgZGVyaXZlcyBoYXMgY2hhbmdlZCBzaW5jZSB0aGUgbGFzdCBsb2dpY0ZvcmNlLiBNb3N0IG5vZGVzIG9mIGEgbGFyZ2Ugc2NlbmUgYXJlXG4gICAgLy8gc3RhdGljLCBhbmQgdGhpcyBjaGVjayBhdm9pZHMgdGhlIGVudGl0eSBhbmQgbWVzaCBsb29rdXBzIG9mIGxvZ2ljRm9yY2UgZm9yIHRoZW0uXG4gICAgaWYgKFxuICAgICAgdGhpcy5fX3NldHRsZWRXb3JsZE1hdHJpeFZlcnNpb24gPT09IHRoaXMuX193b3JsZE1hdHJpeFZlcnNpb24gJiZcbiAgICAgIHRoaXMuX19pc1dvcmxkTWF0cml4VXBUb0RhdGUgJiZcbiAgICAgICF0aGlzLl9faGFzR2l6bW9zICYmXG4gICAgICB0aGlzLl9fc2V0dGxlZENvbXBvbmVudENyZWF0aW9uQ291bnQgPT09IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5fY29tcG9uZW50Q3JlYXRpb25Db3VudFxuICAgICkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPT09IFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMubG9naWNGb3JjZSgpO1xuXG4gICAgLy8gY29uc3QgbWVzaENvbXBvbmVudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgIC8vIGlmIChtZXNoQ29tcG9uZW50ICE9IG51bGwpIHtcbiAgICAvLyAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgLy8gICBpZiAobWVzaCAhPSBudWxsKSB7XG4gICAgLy8gICAgIGNvbnN0IHByaW1pdGl2ZU51bSA9IG1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCk7XG4gICAgLy8gICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlTnVtOyBpKyspIHtcbiAgICAvLyAgICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgIC8vICAgICAgIGlmIChwcmltaXRpdmUucG9zaXRpb25BY2Nlc3NvclZlcnNpb24gIT09IHRoaXMuX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbikge1xuICAgIC8vICAgICAgICAgdGhpcy5zZXRXb3JsZEFBQkJEaXJ0eVBhcmVudFJlY3Vyc2l2ZWx5KCk7XG4gICAgLy8gICAgICAgICB0aGlzLl9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSBwcmltaXRpdmUucG9zaXRpb25BY2Nlc3NvclZlcnNpb24hO1xuICAgIC8vICAgICAgICAgYnJlYWs7XG4gICAgLy8gICAgICAgfVxuICAgIC8vICAgICB9XG4gICAgLy8gICB9XG4gICAgLy8gfVxuXG4gICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gIH1cblxuICBsb2dpY0ZvcmNlKCkge1xuICAgIHRoaXMubWF0cml4SW5uZXI7XG4gICAgLy8gYG5vcm1hbE1hdHJpeGAgaXMgYSBHUFUgaW5zdGFuY2UgZGF0YSBtZW1iZXIsIHNvIGl0IG11c3QgYmUgdXAgdG8gZGF0ZSBiZWZvcmUgdGhlIGluc3RhbmNlXG4gICAgLy8gZGF0YSBidWZmZXIgaXMgdXBsb2FkZWQuIE9ubHkgZHJhd2FibGUgZW50aXRpZXMgbmVlZCBpdDsgc2tpcHBpbmcgYm9uZXMgYW5kIGdyb3VwIG5vZGVzXG4gICAgLy8gYXZvaWRzIGFuIGludmVyc2UtdHJhbnNwb3NlIHBlciBza2VsZXRvbiBub2RlLlxuICAgIGlmICh0aGlzLmVudGl0eS50cnlUb0dldE1lc2goKSAhPSBudWxsKSB7XG4gICAgICB0aGlzLm5vcm1hbE1hdHJpeElubmVyO1xuICAgIH1cbiAgICB0aGlzLl9fdXBkYXRlR2l6bW9zKCk7XG4gICAgdGhpcy5fX3NldHRsZWRXb3JsZE1hdHJpeFZlcnNpb24gPSB0aGlzLl9fd29ybGRNYXRyaXhWZXJzaW9uO1xuICAgIHRoaXMuX19zZXR0bGVkQ29tcG9uZW50Q3JlYXRpb25Db3VudCA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5fY29tcG9uZW50Q3JlYXRpb25Db3VudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIGFsbCBhY3RpdmUgZ2l6bW9zIGZvciB0aGlzIHNjZW5lIGdyYXBoIG5vZGUuXG4gICAqL1xuICBwcml2YXRlIF9fdXBkYXRlR2l6bW9zKCkge1xuICAgIGlmICghdGhpcy5fX2hhc0dpem1vcykge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2FhYmJHaXptbykgJiYgdGhpcy5fX2FhYmJHaXptby5pc1NldHVwICYmIHRoaXMuX19hYWJiR2l6bW8uaXNWaXNpYmxlKSB7XG4gICAgICB0aGlzLl9fYWFiYkdpem1vLl91cGRhdGUoKTtcbiAgICB9XG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19sb2NhdG9yR2l6bW8pICYmIHRoaXMuX19sb2NhdG9yR2l6bW8uaXNTZXR1cCAmJiB0aGlzLl9fbG9jYXRvckdpem1vLmlzVmlzaWJsZSkge1xuICAgICAgdGhpcy5fX2xvY2F0b3JHaXptby5fdXBkYXRlKCk7XG4gICAgfVxuICAgIHRoaXMuX191cGRhdGVUcmFuc2Zvcm1HaXptb3MoKTtcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2pvaW50R2l6bW8pICYmIHRoaXMuX19qb2ludEdpem1vLmlzU2V0dXAgJiYgdGhpcy5fX2pvaW50R2l6bW8uaXNWaXNpYmxlKSB7XG4gICAgICB0aGlzLl9fam9pbnRHaXptby5fdXBkYXRlKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIHRyYW5zbGF0aW9uLCByb3RhdGlvbiBhbmQgc2NhbGUgZ2l6bW9zLlxuICAgKiBUaGVpciBzaXplIGRlcGVuZHMgb24gdGhlIGNhbWVyYSwgc28gdGhpcyBpcyBhbHNvIGNhbGxlZCB3aGVuIG9ubHkgdGhlIGNhbWVyYSBjaGFuZ2VkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwZGF0ZVRyYW5zZm9ybUdpem1vcygpIHtcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX3RyYW5zbGF0aW9uR2l6bW8pICYmIHRoaXMuX190cmFuc2xhdGlvbkdpem1vLmlzU2V0dXAgJiYgdGhpcy5fX3RyYW5zbGF0aW9uR2l6bW8uaXNWaXNpYmxlKSB7XG4gICAgICB0aGlzLl9fdHJhbnNsYXRpb25HaXptby5fdXBkYXRlKCk7XG4gICAgfVxuICAgIGlmIChJcy5leGlzdCh0aGlzLl9fcm90YXRpb25HaXptbykgJiYgdGhpcy5fX3JvdGF0aW9uR2l6bW8uaXNTZXR1cCAmJiB0aGlzLl9fcm90YXRpb25HaXptby5pc1Zpc2libGUpIHtcbiAgICAgIHRoaXMuX19yb3RhdGlvbkdpem1vLl91cGRhdGUoKTtcbiAgICB9XG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19zY2FsZUdpem1vKSAmJiB0aGlzLl9fc2NhbGVHaXptby5pc1NldHVwICYmIHRoaXMuX19zY2FsZUdpem1vLmlzVmlzaWJsZSkge1xuICAgICAgdGhpcy5fX3NjYWxlR2l6bW8uX3VwZGF0ZSgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3Mgd2hldGhlciBhbnkgdHJhbnNmb3JtIGdpem1vIGlzIHNldCB1cCBhbmQgdmlzaWJsZSBvbiB0aGlzIG5vZGUuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYXQgbGVhc3Qgb25lIG9mIHRoZSB0cmFuc2xhdGlvbi9yb3RhdGlvbi9zY2FsZSBnaXptb3MgaXMgdmlzaWJsZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2hhc1Zpc2libGVUcmFuc2Zvcm1HaXptbygpOiBib29sZWFuIHtcbiAgICByZXR1cm4gKFxuICAgICAgKElzLmV4aXN0KHRoaXMuX190cmFuc2xhdGlvbkdpem1vKSAmJiB0aGlzLl9fdHJhbnNsYXRpb25HaXptby5pc1NldHVwICYmIHRoaXMuX190cmFuc2xhdGlvbkdpem1vLmlzVmlzaWJsZSkgfHxcbiAgICAgIChJcy5leGlzdCh0aGlzLl9fcm90YXRpb25HaXptbykgJiYgdGhpcy5fX3JvdGF0aW9uR2l6bW8uaXNTZXR1cCAmJiB0aGlzLl9fcm90YXRpb25HaXptby5pc1Zpc2libGUpIHx8XG4gICAgICAoSXMuZXhpc3QodGhpcy5fX3NjYWxlR2l6bW8pICYmIHRoaXMuX19zY2FsZUdpem1vLmlzU2V0dXAgJiYgdGhpcy5fX3NjYWxlR2l6bW8uaXNWaXNpYmxlKVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmVnaXN0ZXJzIHRoaXMgbm9kZSBhcyBhbiBvd25lciBvZiBhIHZpc2libGUgdHJhbnNmb3JtIGdpem1vIHNvIHRoYXQgdGhlXG4gICAqIGdpem1vcyBjYW4gYmUgcmVzY2FsZWQgd2hlbiBvbmx5IHRoZSBjYW1lcmEgY2hhbmdlZC5cbiAgICovXG4gIHByaXZhdGUgX19yZWdpc3RlclRyYW5zZm9ybUdpem1vT3duZXIoKTogdm9pZCB7XG4gICAgY29uc3QgZW5naW5lVWlkID0gdGhpcy5fX2VuZ2luZS5vYmplY3RVSUQ7XG4gICAgbGV0IG93bmVycyA9IFNjZW5lR3JhcGhDb21wb25lbnQuX190cmFuc2Zvcm1HaXptb093bmVycy5nZXQoZW5naW5lVWlkKTtcbiAgICBpZiAob3duZXJzID09IG51bGwpIHtcbiAgICAgIG93bmVycyA9IG5ldyBTZXQoKTtcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQuX190cmFuc2Zvcm1HaXptb093bmVycy5zZXQoZW5naW5lVWlkLCBvd25lcnMpO1xuICAgIH1cbiAgICBvd25lcnMuYWRkKHRoaXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgdGhpcyBub2RlIGZyb20gdGhlIHRyYW5zZm9ybSBnaXptbyByZWdpc3RyeSB3aGVuIG5vIHRyYW5zZm9ybSBnaXptbyBpcyB2aXNpYmxlLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VucmVnaXN0ZXJUcmFuc2Zvcm1HaXptb093bmVySWZOZWVkZWQoKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLl9faGFzVmlzaWJsZVRyYW5zZm9ybUdpem1vKCkpIHtcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQuX190cmFuc2Zvcm1HaXptb093bmVycy5nZXQodGhpcy5fX2VuZ2luZS5vYmplY3RVSUQpPy5kZWxldGUodGhpcyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlLWFwcGxpZXMgdGhlIHNjcmVlbi1zcGFjZSBnaXptbyBzY2FsZSBhZnRlciB0aGUgY2FtZXJhIGhhcyBiZWVuIHVwZGF0ZWQuXG4gICAqXG4gICAqIFRoZSB0cmFuc2Zvcm0gZ2l6bW9zIGtlZXAgYSBjb25zdGFudCBvbi1zY3JlZW4gc2l6ZSwgc28gdGhleSBtdXN0IGJlIHJlc2NhbGVkIHdoZW5ldmVyIHRoZVxuICAgKiBjYW1lcmEgY2hhbmdlcy4gU2NlbmVHcmFwaENvbXBvbmVudCAoVElEIDQpIGlzIHByb2Nlc3NlZCBiZWZvcmUgQ2FtZXJhQ29tcG9uZW50IChUSUQgOSkgaW5cbiAgICogdGhlIExvZ2ljIHN0YWdlLCBzbyB0aGlzIGlzIGNhbGxlZCBieSB0aGUgRW5naW5lIHJpZ2h0IGFmdGVyIHRoZSBMb2dpYyBzdGFnZSBoYXMgZmluaXNoZWQsXG4gICAqIHdoaWNoIGFsc28gY292ZXJzIGZyYW1lcyBpbiB3aGljaCB0aGUgRW5naW5lIHNraXBzIHRoZSBMb2dpYyBzdGFnZSBlbnRpcmVseS5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgd2hvc2UgY3VycmVudCBjYW1lcmEgbWF5IGhhdmUgY2hhbmdlZFxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHN0YXRpYyBfdXBkYXRlVHJhbnNmb3JtR2l6bW9zQnlDYW1lcmFDaGFuZ2UoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICBjb25zdCBjb21wb25lbnRTSUQgPSBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudChlbmdpbmUpO1xuICAgIGNvbnN0IHVwZGF0ZUNvdW50ID0gQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudChlbmdpbmUpO1xuICAgIGNvbnN0IGVuZ2luZVVpZCA9IGVuZ2luZS5vYmplY3RVSUQ7XG5cbiAgICBjb25zdCBsYXN0Q2FtZXJhU3RhdGUgPSBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fbGFzdENhbWVyYVN0YXRlTWFwLmdldChlbmdpbmVVaWQpO1xuICAgIGlmIChcbiAgICAgIGxhc3RDYW1lcmFTdGF0ZSAhPSBudWxsICYmXG4gICAgICBsYXN0Q2FtZXJhU3RhdGUuY29tcG9uZW50U0lEID09PSBjb21wb25lbnRTSUQgJiZcbiAgICAgIGxhc3RDYW1lcmFTdGF0ZS51cGRhdGVDb3VudCA9PT0gdXBkYXRlQ291bnRcbiAgICApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX2xhc3RDYW1lcmFTdGF0ZU1hcC5zZXQoZW5naW5lVWlkLCB7IGNvbXBvbmVudFNJRCwgdXBkYXRlQ291bnQgfSk7XG5cbiAgICBjb25zdCBvd25lcnMgPSBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdHJhbnNmb3JtR2l6bW9Pd25lcnMuZ2V0KGVuZ2luZVVpZCk7XG4gICAgaWYgKG93bmVycyA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGZvciAoY29uc3Qgc2NlbmVHcmFwaCBvZiBvd25lcnMpIHtcbiAgICAgIHNjZW5lR3JhcGguX191cGRhdGVUcmFuc2Zvcm1HaXptb3MoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgd29ybGQgcG9zaXRpb24gd2l0aG91dCB1cGRhdGluZyBwaHlzaWNzIHNpbXVsYXRpb24uXG4gICAqIEBwYXJhbSB2ZWMgLSBUaGUgd29ybGQgcG9zaXRpb24gdG8gc2V0XG4gICAqL1xuICBzZXRQb3NpdGlvbldpdGhvdXRQaHlzaWNzKHZlYzogSVZlY3RvcjMpIHtcbiAgICBpZiAoSXMubm90LmV4aXN0KHRoaXMuX19wYXJlbnQpKSB7XG4gICAgICB0aGlzLmVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFBvc2l0aW9uV2l0aG91dFBoeXNpY3MgPSB2ZWM7XG4gICAgfSBlbHNlIHtcbiAgICAgIE11dGFibGVNYXRyaXg0NC5pbnZlcnRUbyh0aGlzLl9fcGFyZW50LmVudGl0eS5nZXRTY2VuZUdyYXBoKCkubWF0cml4SW5uZXIsIFNjZW5lR3JhcGhDb21wb25lbnQuX190bXBfbWF0NCk7XG4gICAgICB0aGlzLmVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFBvc2l0aW9uV2l0aG91dFBoeXNpY3MgPSBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX21hdDQubXVsdGlwbHlWZWN0b3IzKHZlYyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHdvcmxkIHBvc2l0aW9uIGFuZCB1cGRhdGVzIHBoeXNpY3Mgc2ltdWxhdGlvbiBpZiBwcmVzZW50LlxuICAgKiBAcGFyYW0gdmVjIC0gVGhlIHdvcmxkIHBvc2l0aW9uIHRvIHNldFxuICAgKi9cbiAgc2V0IHBvc2l0aW9uKHZlYzogSVZlY3RvcjMpIHtcbiAgICB0aGlzLnNldFBvc2l0aW9uV2l0aG91dFBoeXNpY3ModmVjKTtcbiAgICB0aGlzLnNldFBvc2l0aW9uVG9QaHlzaWNzKHZlYyk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgcGh5c2ljcyBzaW11bGF0aW9uIHdpdGggdGhlIG5ldyBwb3NpdGlvbi5cbiAgICogQHBhcmFtIHZlYyAtIFRoZSB3b3JsZCBwb3NpdGlvbiB0byBzZXQgaW4gcGh5c2ljc1xuICAgKi9cbiAgc2V0UG9zaXRpb25Ub1BoeXNpY3ModmVjOiBJVmVjdG9yMykge1xuICAgIGNvbnN0IHBoeXNpY3NDb21wb25lbnQgPSB0aGlzLmVudGl0eS50cnlUb0dldFBoeXNpY3MoKTtcbiAgICBpZiAocGh5c2ljc0NvbXBvbmVudCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBpZiAocGh5c2ljc0NvbXBvbmVudC5zdHJhdGVneSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHBoeXNpY3NDb21wb25lbnQuc3RyYXRlZ3kuc2V0UG9zaXRpb24/Lih2ZWMpO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fc3luY0Rlc2NlbmRhbnRQaHlzaWNzVHJhbnNmb3Jtcyh0cnVlLCBmYWxzZSwgZmFsc2UpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHBvc2l0aW9uIG9mIHRoaXMgbm9kZS5cbiAgICogQHJldHVybnMgVGhlIHdvcmxkIHBvc2l0aW9uXG4gICAqL1xuICBnZXQgcG9zaXRpb24oKTogTXV0YWJsZVZlY3RvcjMge1xuICAgIHJldHVybiB0aGlzLm1hdHJpeElubmVyLmdldFRyYW5zbGF0ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHBvc2l0aW9uIGFuZCBzdG9yZXMgaXQgaW4gdGhlIG91dHB1dCB2ZWN0b3IuXG4gICAqIEBwYXJhbSBvdXRWZWMgLSBUaGUgb3V0cHV0IHZlY3RvciB0byBzdG9yZSB0aGUgcG9zaXRpb25cbiAgICogQHJldHVybnMgVGhlIG91dHB1dCB2ZWN0b3IgY29udGFpbmluZyB0aGUgd29ybGQgcG9zaXRpb25cbiAgICovXG4gIGdldFBvc2l0aW9uVG8ob3V0VmVjOiBNdXRhYmxlVmVjdG9yMyk6IE11dGFibGVWZWN0b3IzIHtcbiAgICByZXR1cm4gdGhpcy5tYXRyaXhJbm5lci5nZXRUcmFuc2xhdGVUbyhvdXRWZWMpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHBvc2l0aW9uIGluIHJlc3QgcG9zZS5cbiAgICogQHJldHVybnMgVGhlIHdvcmxkIHBvc2l0aW9uIGluIHJlc3QgcG9zZVxuICAgKi9cbiAgZ2V0IHBvc2l0aW9uUmVzdCgpOiBNdXRhYmxlVmVjdG9yMyB7XG4gICAgcmV0dXJuIHRoaXMubWF0cml4UmVzdElubmVyLmdldFRyYW5zbGF0ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHBvc2l0aW9uIGluIHJlc3QgcG9zZSBhbmQgc3RvcmVzIGl0IGluIHRoZSBvdXRwdXQgdmVjdG9yLlxuICAgKiBAcGFyYW0gb3V0VmVjIC0gVGhlIG91dHB1dCB2ZWN0b3IgdG8gc3RvcmUgdGhlIHBvc2l0aW9uXG4gICAqIEByZXR1cm5zIFRoZSBvdXRwdXQgdmVjdG9yIGNvbnRhaW5pbmcgdGhlIHdvcmxkIHBvc2l0aW9uIGluIHJlc3QgcG9zZVxuICAgKi9cbiAgZ2V0UG9zaXRpb25SZXN0VG8ob3V0VmVjOiBNdXRhYmxlVmVjdG9yMyk6IE11dGFibGVWZWN0b3IzIHtcbiAgICByZXR1cm4gdGhpcy5tYXRyaXhSZXN0SW5uZXIuZ2V0VHJhbnNsYXRlVG8ob3V0VmVjKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB3b3JsZCByb3RhdGlvbiB1c2luZyBFdWxlciBhbmdsZXMgYW5kIHVwZGF0ZXMgcGh5c2ljcyBzaW11bGF0aW9uIGlmIHByZXNlbnQuXG4gICAqIEBwYXJhbSB2ZWMgLSBUaGUgRXVsZXIgYW5nbGVzIChpbiByYWRpYW5zKSB0byBzZXRcbiAgICovXG4gIHNldCBldWxlckFuZ2xlcyh2ZWM6IElWZWN0b3IzKSB7XG4gICAgaWYgKElzLm5vdC5leGlzdCh0aGlzLl9fcGFyZW50KSkge1xuICAgICAgdGhpcy5lbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxFdWxlckFuZ2xlc1dpdGhvdXRQaHlzaWNzID0gdmVjO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBxdWF0ID0gUXVhdGVybmlvbi5mcm9tTWF0cml4KHRoaXMuX19wYXJlbnQuZW50aXR5LmdldFNjZW5lR3JhcGgoKS5tYXRyaXhJbm5lcik7XG4gICAgICBjb25zdCBpbnZRdWF0ID0gUXVhdGVybmlvbi5pbnZlcnQocXVhdCk7XG4gICAgICBjb25zdCByb3RhdGlvbiA9IFF1YXRlcm5pb24uZnJvbU1hdHJpeChNYXRyaXg0NC5yb3RhdGUodmVjKSk7XG4gICAgICBjb25zdCByZXN1bHQgPSBRdWF0ZXJuaW9uLm11bHRpcGx5KHJvdGF0aW9uLCBpbnZRdWF0KTtcbiAgICAgIHRoaXMuZW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsRXVsZXJBbmdsZXNXaXRob3V0UGh5c2ljcyA9IHJlc3VsdC50b0V1bGVyQW5nbGVzKCk7XG4gICAgfVxuICAgIHRoaXMuc2V0RXVsZXJBbmdsZXNUb1BoeXNpY3ModmVjKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBwaHlzaWNzIHNpbXVsYXRpb24gd2l0aCB0aGUgbmV3IEV1bGVyIGFuZ2xlcy5cbiAgICogQHBhcmFtIHZlYyAtIFRoZSBFdWxlciBhbmdsZXMgKGluIHJhZGlhbnMpIHRvIHNldCBpbiBwaHlzaWNzXG4gICAqL1xuICBzZXRFdWxlckFuZ2xlc1RvUGh5c2ljcyh2ZWM6IElWZWN0b3IzKSB7XG4gICAgY29uc3QgcGh5c2ljc0NvbXBvbmVudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0UGh5c2ljcygpO1xuICAgIGlmIChwaHlzaWNzQ29tcG9uZW50ICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIGlmIChwaHlzaWNzQ29tcG9uZW50LnN0cmF0ZWd5ICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgY29uc3Qgc3RyYXRlZ3kgPSBwaHlzaWNzQ29tcG9uZW50LnN0cmF0ZWd5O1xuICAgICAgICBpZiAoc3RyYXRlZ3kuc2V0RXVsZXJBbmdsZSAhPSBudWxsKSB7XG4gICAgICAgICAgc3RyYXRlZ3kuc2V0RXVsZXJBbmdsZSh2ZWMpO1xuICAgICAgICB9IGVsc2UgaWYgKHN0cmF0ZWd5LnNldFJvdGF0aW9uICE9IG51bGwpIHtcbiAgICAgICAgICBzdHJhdGVneS5zZXRSb3RhdGlvbihRdWF0ZXJuaW9uLmZyb21NYXRyaXgoTWF0cml4NDQucm90YXRlKHZlYykpKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fc3luY1BoeXNpY3NUcmFuc2Zvcm1zQWZ0ZXJSb3RhdGlvbigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHJvdGF0aW9uIGFzIEV1bGVyIGFuZ2xlcy5cbiAgICogQHJldHVybnMgVGhlIHdvcmxkIHJvdGF0aW9uIGFzIEV1bGVyIGFuZ2xlcyAoaW4gcmFkaWFucylcbiAgICovXG4gIGdldCBldWxlckFuZ2xlcygpOiBWZWN0b3IzIHtcbiAgICByZXR1cm4gdGhpcy5tYXRyaXhJbm5lci50b0V1bGVyQW5nbGVzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgd29ybGQgcm90YXRpb24gd2l0aG91dCB1cGRhdGluZyBwaHlzaWNzIHNpbXVsYXRpb24uXG4gICAqIEBwYXJhbSBxdWF0IC0gVGhlIHF1YXRlcm5pb24gcm90YXRpb24gdG8gc2V0XG4gICAqL1xuICBzZXRSb3RhdGlvbldpdGhvdXRQaHlzaWNzKHF1YXQ6IElRdWF0ZXJuaW9uKSB7XG4gICAgaWYgKElzLm5vdC5leGlzdCh0aGlzLl9fcGFyZW50KSkge1xuICAgICAgdGhpcy5lbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxSb3RhdGlvbldpdGhvdXRQaHlzaWNzID0gcXVhdDtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgcXVhdElubmVyID0gdGhpcy5fX3BhcmVudC5lbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLnJvdGF0aW9uO1xuICAgICAgY29uc3QgaW52UXVhdCA9IFF1YXRlcm5pb24uaW52ZXJ0KHF1YXRJbm5lcik7XG4gICAgICB0aGlzLmVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFJvdGF0aW9uV2l0aG91dFBoeXNpY3MgPSBRdWF0ZXJuaW9uLm11bHRpcGx5KHF1YXQsIGludlF1YXQpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB3b3JsZCByb3RhdGlvbiBhbmQgdXBkYXRlcyBwaHlzaWNzIHNpbXVsYXRpb24gaWYgcHJlc2VudC5cbiAgICogQHBhcmFtIHF1YXQgLSBUaGUgcXVhdGVybmlvbiByb3RhdGlvbiB0byBzZXRcbiAgICovXG4gIHNldCByb3RhdGlvbihxdWF0OiBJUXVhdGVybmlvbikge1xuICAgIHRoaXMuc2V0Um90YXRpb25XaXRob3V0UGh5c2ljcyhxdWF0KTtcbiAgICB0aGlzLnNldFJvdGF0aW9uVG9QaHlzaWNzKHF1YXQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIHBoeXNpY3Mgc2ltdWxhdGlvbiB3aXRoIHRoZSBuZXcgcm90YXRpb24uXG4gICAqIEBwYXJhbSBxdWF0IC0gVGhlIHF1YXRlcm5pb24gcm90YXRpb24gdG8gc2V0IGluIHBoeXNpY3NcbiAgICovXG4gIHNldFJvdGF0aW9uVG9QaHlzaWNzKHF1YXQ6IElRdWF0ZXJuaW9uKSB7XG4gICAgY29uc3QgcGh5c2ljc0NvbXBvbmVudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0UGh5c2ljcygpO1xuICAgIGlmIChwaHlzaWNzQ29tcG9uZW50ICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIGlmIChwaHlzaWNzQ29tcG9uZW50LnN0cmF0ZWd5ICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgY29uc3Qgc3RyYXRlZ3kgPSBwaHlzaWNzQ29tcG9uZW50LnN0cmF0ZWd5O1xuICAgICAgICBpZiAoc3RyYXRlZ3kuc2V0Um90YXRpb24gIT0gbnVsbCkge1xuICAgICAgICAgIHN0cmF0ZWd5LnNldFJvdGF0aW9uKHF1YXQpO1xuICAgICAgICB9IGVsc2UgaWYgKHN0cmF0ZWd5LnNldEV1bGVyQW5nbGUgIT0gbnVsbCkge1xuICAgICAgICAgIHN0cmF0ZWd5LnNldEV1bGVyQW5nbGUocXVhdC50b0V1bGVyQW5nbGVzVG8oU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcF9ldWxlcikpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19zeW5jUGh5c2ljc1RyYW5zZm9ybXNBZnRlclJvdGF0aW9uKCk7XG4gIH1cblxuICBwcml2YXRlIF9fc3luY1BoeXNpY3NUcmFuc2Zvcm1zQWZ0ZXJSb3RhdGlvbigpIHtcbiAgICBjb25zdCBzdHJhdGVneSA9IHRoaXMuZW50aXR5LnRyeVRvR2V0UGh5c2ljcygpPy5zdHJhdGVneTtcbiAgICBpZiAoc3RyYXRlZ3k/LnNldFNjYWxlICE9IG51bGwpIHtcbiAgICAgIC8vIFRyYW5zZm9ybSBzZXR0ZXJzIHVwZGF0ZSB0aGVpciBwb3NlIGJlZm9yZSB0aGlzIGNhbGwsIHdoaWxlIHRoZSBjYWNoZWRcbiAgICAgIC8vIHdvcmxkIG1hdHJpeCBpcyBkaXJ0aWVkIGxhdGVyIGluIHRoZSBsb2dpYyBzdGFnZS4gTWF0ZXJpYWxpemUgdGhlIG9sZFxuICAgICAgLy8gY2FjaGUgZmlyc3Qgc28gZGlydHkgcHJvcGFnYXRpb24gaXMgbm90IHNraXBwZWQsIHRoZW4gcmVzb2x2ZSB0aGUgbmV3IHNjYWxlLlxuICAgICAgdGhpcy5tYXRyaXhJbm5lcjtcbiAgICAgIHRoaXMuc2V0V29ybGRNYXRyaXhEaXJ0eSgpO1xuICAgICAgc3RyYXRlZ3kuc2V0U2NhbGUodGhpcy5fZ2V0UGh5c2ljc1dvcmxkU2NhbGUodGhpcy5tYXRyaXhJbm5lcikpO1xuICAgIH1cbiAgICB0aGlzLl9fc3luY0Rlc2NlbmRhbnRQaHlzaWNzVHJhbnNmb3Jtcyh0cnVlLCB0cnVlLCB0cnVlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBjYWNoZWQgd29ybGQgcm90YXRpb24gaWYgaXQgaXMgZGlydHkuXG4gICAqIFRoaXMgYXZvaWRzIHJlcGVhdGVkIHJlY3Vyc2l2ZSB0cmF2ZXJzYWwgYWNyb3NzIHRoZSBoaWVyYXJjaHkuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0V29ybGRSb3RhdGlvbklubmVyKCk6IE11dGFibGVRdWF0ZXJuaW9uIHtcbiAgICBjb25zdCBsb2NhbFJvdGF0aW9uID0gdGhpcy5lbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxSb3RhdGlvbklubmVyO1xuXG4gICAgaWYgKHRoaXMuX19wYXJlbnQgPT0gbnVsbCB8fCB0aGlzLnRvTWFrZVdvcmxkTWF0cml4VGhlU2FtZUFzTG9jYWxNYXRyaXgpIHtcbiAgICAgIGlmICghdGhpcy5fX2lzV29ybGRSb3RhdGlvblVwVG9EYXRlKSB7XG4gICAgICAgIHRoaXMuX3dvcmxkUm90YXRpb24uY29weUNvbXBvbmVudHMobG9jYWxSb3RhdGlvbik7XG4gICAgICAgIHRoaXMuX19pc1dvcmxkUm90YXRpb25VcFRvRGF0ZSA9IHRydWU7XG4gICAgICB9XG4gICAgICByZXR1cm4gdGhpcy5fd29ybGRSb3RhdGlvbjtcbiAgICB9XG5cbiAgICBpZiAoIXRoaXMuX19pc1dvcmxkUm90YXRpb25VcFRvRGF0ZSkge1xuICAgICAgUXVhdGVybmlvbi5tdWx0aXBseVRvKHRoaXMuX19wYXJlbnQuX19nZXRXb3JsZFJvdGF0aW9uSW5uZXIoKSwgbG9jYWxSb3RhdGlvbiwgdGhpcy5fd29ybGRSb3RhdGlvbik7XG4gICAgICB0aGlzLl9faXNXb3JsZFJvdGF0aW9uVXBUb0RhdGUgPSB0cnVlO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLl93b3JsZFJvdGF0aW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHJvdGF0aW9uIGFzIGEgcXVhdGVybmlvbi5cbiAgICogQHJldHVybnMgVGhlIHdvcmxkIHJvdGF0aW9uIHF1YXRlcm5pb25cbiAgICovXG4gIGdldCByb3RhdGlvbigpOiBRdWF0ZXJuaW9uIHtcbiAgICByZXR1cm4gdGhpcy5yb3RhdGlvbklubmVyLmNsb25lKCk7XG4gIH1cblxuICBnZXQgcm90YXRpb25Jbm5lcigpOiBRdWF0ZXJuaW9uIHtcbiAgICBpZiAodGhpcy5fX3BhcmVudCA9PSBudWxsIHx8IHRoaXMudG9NYWtlV29ybGRNYXRyaXhUaGVTYW1lQXNMb2NhbE1hdHJpeCkge1xuICAgICAgcmV0dXJuIHRoaXMuZW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsUm90YXRpb25Jbm5lcjtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5fX2dldFdvcmxkUm90YXRpb25Jbm5lcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHJvdGF0aW9uIGFuZCBzdG9yZXMgaXQgaW4gdGhlIG91dHB1dCBxdWF0ZXJuaW9uLlxuICAgKiBAcGFyYW0gb3V0UXVhdCAtIFRoZSBvdXRwdXQgcXVhdGVybmlvbiB0byBzdG9yZSB0aGUgcm90YXRpb25cbiAgICogQHJldHVybnMgVGhlIG91dHB1dCBxdWF0ZXJuaW9uIGNvbnRhaW5pbmcgdGhlIHdvcmxkIHJvdGF0aW9uXG4gICAqL1xuICBnZXRSb3RhdGlvblRvKG91dFF1YXQ6IE11dGFibGVRdWF0ZXJuaW9uKTogTXV0YWJsZVF1YXRlcm5pb24ge1xuICAgIGNvbnN0IHdvcmxkUm90YXRpb24gPSB0aGlzLl9fZ2V0V29ybGRSb3RhdGlvbklubmVyKCk7XG4gICAgb3V0UXVhdC5zZXRDb21wb25lbnRzKHdvcmxkUm90YXRpb24uX3ZbMF0sIHdvcmxkUm90YXRpb24uX3ZbMV0sIHdvcmxkUm90YXRpb24uX3ZbMl0sIHdvcmxkUm90YXRpb24uX3ZbM10pO1xuICAgIHJldHVybiBvdXRRdWF0O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHJvdGF0aW9uIGluIHJlc3QgcG9zZS5cbiAgICogQHJldHVybnMgVGhlIHdvcmxkIHJvdGF0aW9uIHF1YXRlcm5pb24gaW4gcmVzdCBwb3NlXG4gICAqL1xuICBnZXQgcm90YXRpb25SZXN0KCk6IFF1YXRlcm5pb24ge1xuICAgIGNvbnN0IHBhcmVudCA9IHRoaXMucGFyZW50O1xuICAgIGlmIChwYXJlbnQgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIFF1YXRlcm5pb24ubXVsdGlwbHkocGFyZW50LnJvdGF0aW9uUmVzdCwgdGhpcy5lbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxSb3RhdGlvblJlc3RJbm5lcik7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLmVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFJvdGF0aW9uUmVzdElubmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHdvcmxkIHJvdGF0aW9uIGluIHJlc3QgcG9zZSB3aXRoIGNvbmRpdGlvbmFsIHRlcm1pbmF0aW9uLlxuICAgKiBAcGFyYW0gZW5kRm4gLSBGdW5jdGlvbiB0byBkZXRlcm1pbmUgaWYgcmVjdXJzaW9uIHNob3VsZCBzdG9wIGF0IHRoaXMgbm9kZVxuICAgKiBAcmV0dXJucyBUaGUgd29ybGQgcm90YXRpb24gcXVhdGVybmlvbiBpbiByZXN0IHBvc2VcbiAgICovXG4gIGdldFJvdGF0aW9uUmVzdChlbmRGbjogKHNnOiBTY2VuZUdyYXBoQ29tcG9uZW50KSA9PiBib29sZWFuKTogUXVhdGVybmlvbiB7XG4gICAgY29uc3QgcGFyZW50ID0gdGhpcy5wYXJlbnQ7XG4gICAgaWYgKHBhcmVudCAhPSBudWxsICYmICFlbmRGbih0aGlzKSkge1xuICAgICAgcmV0dXJuIFF1YXRlcm5pb24ubXVsdGlwbHkocGFyZW50LmdldFJvdGF0aW9uUmVzdChlbmRGbiksIHRoaXMuZW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsUm90YXRpb25SZXN0SW5uZXIpO1xuICAgIH1cbiAgICByZXR1cm4gUXVhdGVybmlvbi5pZGVudGl0eSgpO1xuXG4gICAgLy8gcmV0dXJuIHRoaXMuZW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsUm90YXRpb25SZXN0SW5uZXI7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgd29ybGQgc2NhbGUgYW5kIHVwZGF0ZXMgcGh5c2ljcyBzaW11bGF0aW9uIGlmIHByZXNlbnQuXG4gICAqIEBwYXJhbSB2ZWMgLSBUaGUgc2NhbGUgdmVjdG9yIHRvIHNldFxuICAgKi9cbiAgc2V0IHNjYWxlKHZlYzogSVZlY3RvcjMpIHtcbiAgICBpZiAoSXMubm90LmV4aXN0KHRoaXMuX19wYXJlbnQpKSB7XG4gICAgICB0aGlzLmVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFNjYWxlV2l0aG91dFBoeXNpY3MgPSB2ZWM7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IG1hdCA9IHRoaXMuX19wYXJlbnQuZW50aXR5LmdldFNjZW5lR3JhcGgoKS5tYXRyaXg7XG4gICAgICBtYXQuX3ZbMTJdID0gMDtcbiAgICAgIG1hdC5fdlsxM10gPSAwO1xuICAgICAgbWF0Ll92WzE0XSA9IDA7XG4gICAgICBjb25zdCBpbnZNYXQgPSBNdXRhYmxlTWF0cml4NDQuaW52ZXJ0KG1hdCk7XG4gICAgICB0aGlzLmVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFNjYWxlV2l0aG91dFBoeXNpY3MgPSBpbnZNYXQubXVsdGlwbHlWZWN0b3IzKHZlYyk7XG4gICAgfVxuICAgIHRoaXMuc2V0U2NhbGVUb1BoeXNpY3ModmVjKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBwaHlzaWNzIHNpbXVsYXRpb24gd2l0aCB0aGUgbmV3IHNjYWxlLlxuICAgKiBAcGFyYW0gdmVjIC0gVGhlIHNjYWxlIHZlY3RvciB0byBzZXQgaW4gcGh5c2ljc1xuICAgKi9cbiAgc2V0U2NhbGVUb1BoeXNpY3ModmVjOiBJVmVjdG9yMykge1xuICAgIGNvbnN0IHBoeXNpY3NDb21wb25lbnQgPSB0aGlzLmVudGl0eS50cnlUb0dldFBoeXNpY3MoKTtcbiAgICBpZiAocGh5c2ljc0NvbXBvbmVudCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBpZiAocGh5c2ljc0NvbXBvbmVudC5zdHJhdGVneSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHBoeXNpY3NDb21wb25lbnQuc3RyYXRlZ3kuc2V0U2NhbGU/Lih2ZWMpO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fc3luY0Rlc2NlbmRhbnRQaHlzaWNzVHJhbnNmb3Jtcyh0cnVlLCB0cnVlLCB0cnVlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB3b3JsZCBzY2FsZSBvZiB0aGlzIG5vZGUuXG4gICAqIEByZXR1cm5zIFRoZSB3b3JsZCBzY2FsZSB2ZWN0b3JcbiAgICovXG4gIGdldCBzY2FsZSgpOiBNdXRhYmxlVmVjdG9yMyB7XG4gICAgcmV0dXJuIHRoaXMubWF0cml4SW5uZXIuZ2V0U2NhbGUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNvbHZlcyB3b3JsZC1zY2FsZSBtYWduaXR1ZGVzIHdpdGggc2lnbnMgcmVsYXRpdmUgdG8gdGhlIGVudGl0eSdzIHByb3BlciB3b3JsZCByb3RhdGlvbi5cbiAgICogUGh5c2ljcyBib2RpZXMgdXNlIHRoYXQgcm90YXRpb24gc2VwYXJhdGVseSwgc28gcmVmbGVjdGVkIGxvY2FsIG9mZnNldHMgbmVlZCB0aGVzZSBzaWducy5cbiAgICpcbiAgICogVGhlIHJldHVybmVkIHZlY3RvciBpcyBhIHNoYXJlZCByZXVzYWJsZSBpbnN0YW5jZSwgc28gY2FsbGVycyBtdXN0IGNvcHkgaXRcbiAgICogd2hlbiB0aGV5IG5lZWQgdG8ga2VlcCB0aGUgdmFsdWVzIGFyb3VuZC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0UGh5c2ljc1dvcmxkU2NhbGUobWF0cml4OiBJTWF0cml4NDQgPSB0aGlzLm1hdHJpeElubmVyKTogSVZlY3RvcjMge1xuICAgIGNvbnN0IHJvdGF0aW9uID0gdGhpcy5nZXRRdWF0ZXJuaW9uUmVjdXJzaXZlbHlUbyhTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX3F1YXRfMik7XG4gICAgY29uc3QgYXhpc1ggPSByb3RhdGlvbi50cmFuc2Zvcm1WZWN0b3IzVG8oU2NlbmVHcmFwaENvbXBvbmVudC5fX2F4aXNYLCBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX3ZlYzNfMCk7XG4gICAgY29uc3QgYXhpc1kgPSByb3RhdGlvbi50cmFuc2Zvcm1WZWN0b3IzVG8oU2NlbmVHcmFwaENvbXBvbmVudC5fX2F4aXNZLCBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX3ZlYzNfMSk7XG4gICAgY29uc3QgYXhpc1ogPSByb3RhdGlvbi50cmFuc2Zvcm1WZWN0b3IzVG8oU2NlbmVHcmFwaENvbXBvbmVudC5fX2F4aXNaLCBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX3ZlYzNfMik7XG4gICAgY29uc3Qgc2NhbGUgPSBtYXRyaXguZ2V0U2NhbGVUbyhTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdG1wX21hdHJpeFNjYWxlKTtcbiAgICBjb25zdCBwcm9qZWN0aW9uWCA9IG1hdHJpeC5tMDAgKiBheGlzWC54ICsgbWF0cml4Lm0xMCAqIGF4aXNYLnkgKyBtYXRyaXgubTIwICogYXhpc1guejtcbiAgICBjb25zdCBwcm9qZWN0aW9uWSA9IG1hdHJpeC5tMDEgKiBheGlzWS54ICsgbWF0cml4Lm0xMSAqIGF4aXNZLnkgKyBtYXRyaXgubTIxICogYXhpc1kuejtcbiAgICBjb25zdCBwcm9qZWN0aW9uWiA9IG1hdHJpeC5tMDIgKiBheGlzWi54ICsgbWF0cml4Lm0xMiAqIGF4aXNaLnkgKyBtYXRyaXgubTIyICogYXhpc1ouejtcbiAgICByZXR1cm4gU2NlbmVHcmFwaENvbXBvbmVudC5fX3RtcF9waHlzaWNzV29ybGRTY2FsZS5zZXRDb21wb25lbnRzKFxuICAgICAgcHJvamVjdGlvblggPCAwID8gLXNjYWxlLnggOiBzY2FsZS54LFxuICAgICAgcHJvamVjdGlvblkgPCAwID8gLXNjYWxlLnkgOiBzY2FsZS55LFxuICAgICAgcHJvamVjdGlvblogPCAwID8gLXNjYWxlLnogOiBzY2FsZS56XG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgc2hhbGxvdyBjb3B5IG9mIGEgY2hpbGQgc2NlbmUgZ3JhcGggY29tcG9uZW50LlxuICAgKiBAcGFyYW0gY2hpbGQgLSBUaGUgY2hpbGQgY29tcG9uZW50IHRvIGNvcHlcbiAgICogQHJldHVybnMgQSBuZXcgc2NlbmUgZ3JhcGggZW50aXR5IHdpdGggY29waWVkIGNvbXBvbmVudFxuICAgKi9cbiAgcHJpdmF0ZSBfX2NvcHlDaGlsZChjaGlsZDogU2NlbmVHcmFwaENvbXBvbmVudCk6IElTY2VuZUdyYXBoRW50aXR5IHtcbiAgICBjb25zdCBuZXdDaGlsZCA9IGNoaWxkLmVudGl0eS5lbmdpbmUuZW50aXR5UmVwb3NpdG9yeS5fc2hhbGxvd0NvcHlFbnRpdHlJbm5lcihjaGlsZC5lbnRpdHkpIGFzIElTY2VuZUdyYXBoRW50aXR5O1xuICAgIG5ld0NoaWxkLmdldFNjZW5lR3JhcGgoKS5fX3BhcmVudCA9IHRoaXM7XG4gICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX2J1bXBIaWVyYXJjaHlWZXJzaW9uKCk7XG4gICAgcmV0dXJuIG5ld0NoaWxkO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIGEgc2hhbGxvdyBjb3B5IGZyb20gYW5vdGhlciBTY2VuZUdyYXBoQ29tcG9uZW50LlxuICAgKiBAcGFyYW0gY29tcG9uZW50XyAtIFRoZSBzb3VyY2UgY29tcG9uZW50IHRvIGNvcHkgZnJvbVxuICAgKi9cbiAgX3NoYWxsb3dDb3B5RnJvbShjb21wb25lbnRfOiBDb21wb25lbnQpOiB2b2lkIHtcbiAgICBjb25zdCBjb21wb25lbnQgPSBjb21wb25lbnRfIGFzIFNjZW5lR3JhcGhDb21wb25lbnQ7XG5cbiAgICB0aGlzLl9fcGFyZW50ID0gY29tcG9uZW50Ll9fcGFyZW50O1xuICAgIHRoaXMuX19jaGlsZHJlbiA9IFtdO1xuICAgIFNjZW5lR3JhcGhDb21wb25lbnQuX19idW1wSGllcmFyY2h5VmVyc2lvbigpO1xuICAgIHRoaXMuX19waHlzaWNzQ29tcG9uZW50Q291bnRJblN1YnRyZWUgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgY29tcG9uZW50Ll9fY2hpbGRyZW4ubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGNvcHlDaGlsZCA9IHRoaXMuX19jb3B5Q2hpbGQoY29tcG9uZW50Ll9fY2hpbGRyZW5baV0pLmdldFNjZW5lR3JhcGgoKTtcbiAgICAgIHRoaXMuX19jaGlsZHJlbi5wdXNoKGNvcHlDaGlsZCk7XG4gICAgICB0aGlzLl9fYWRqdXN0UGh5c2ljc0NvbXBvbmVudENvdW50SW5TdWJ0cmVlKGNvcHlDaGlsZC5fX3BoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZSk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2dpem1vQ2hpbGRyZW4gPSBjb21wb25lbnQuX19naXptb0NoaWxkcmVuLmNvbmNhdCgpO1xuICAgIHRoaXMuX19pc0dpem1vQ2hpbGQgPSBjb21wb25lbnQuX19pc0dpem1vQ2hpbGQ7XG4gICAgdGhpcy5fd29ybGRNYXRyaXguY29weUNvbXBvbmVudHMoY29tcG9uZW50Ll93b3JsZE1hdHJpeCk7XG4gICAgdGhpcy5fcHJldmlvdXNXb3JsZE1hdHJpeC5jb3B5Q29tcG9uZW50cyhjb21wb25lbnQuX3ByZXZpb3VzV29ybGRNYXRyaXgpO1xuICAgIHRoaXMuX3dvcmxkTWF0cml4UmVzdC5jb3B5Q29tcG9uZW50cyhjb21wb25lbnQuX3dvcmxkTWF0cml4UmVzdCk7XG4gICAgdGhpcy5fbm9ybWFsTWF0cml4LmNvcHlDb21wb25lbnRzKGNvbXBvbmVudC5fbm9ybWFsTWF0cml4KTtcbiAgICB0aGlzLl9faXNXb3JsZE1hdHJpeFVwVG9EYXRlID0gZmFsc2U7XG4gICAgdGhpcy5fX2lzV29ybGRNYXRyaXhSZXN0VXBUb0RhdGUgPSBmYWxzZTtcbiAgICB0aGlzLl9faXNOb3JtYWxNYXRyaXhVcFRvRGF0ZSA9IGZhbHNlO1xuICAgIHRoaXMuX19pc1dvcmxkUm90YXRpb25VcFRvRGF0ZSA9IGZhbHNlO1xuICAgIHRoaXMuX193b3JsZE1hdHJpeFZlcnNpb24rKztcbiAgICB0aGlzLl9fd29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsID0gY29tcG9uZW50Ll9fd29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsLmNsb25lKCk7XG4gICAgdGhpcy5fX2lzV29ybGRBQUJCRGlydHkgPSB0cnVlO1xuICAgIHRoaXMuX19pc1dvcmxkQUFCQkRpcnR5V2l0aFNrZWxldGFsID0gdHJ1ZTtcbiAgICB0aGlzLl9pc1Zpc2libGUuY29weUNvbXBvbmVudHMoY29tcG9uZW50Ll9pc1Zpc2libGUpO1xuICAgIHRoaXMuX2lzQmlsbGJvYXJkLmNvcHlDb21wb25lbnRzKGNvbXBvbmVudC5faXNCaWxsYm9hcmQpO1xuICAgIC8vIHRoaXMuX19hYWJiR2l6bW8gPSBjb21wb25lbnQuX19hYWJiR2l6bW87XG4gICAgLy8gdGhpcy5fX2xvY2F0b3JHaXptbyA9IGNvbXBvbmVudC5fX2xvY2F0b3JHaXptbztcbiAgICAvLyB0aGlzLl9fdHJhbnNsYXRpb25HaXptbyA9IGNvbXBvbmVudC5fX3RyYW5zbGF0aW9uR2l6bW87XG4gICAgLy8gdGhpcy5fX3NjYWxlR2l6bW8gPSBjb21wb25lbnQuX19zY2FsZUdpem1vO1xuICAgIHRoaXMuX190cmFuc2Zvcm1HaXptb1NwYWNlID0gY29tcG9uZW50Ll9fdHJhbnNmb3JtR2l6bW9TcGFjZTtcbiAgICB0aGlzLl9fbGF0ZXN0UHJpbWl0aXZlUG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSBjb21wb25lbnQuX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbjtcbiAgICB0aGlzLnRvTWFrZVdvcmxkTWF0cml4VGhlU2FtZUFzTG9jYWxNYXRyaXggPSBjb21wb25lbnQudG9NYWtlV29ybGRNYXRyaXhUaGVTYW1lQXNMb2NhbE1hdHJpeDtcbiAgICB0aGlzLmlzUm9vdEpvaW50ID0gY29tcG9uZW50LmlzUm9vdEpvaW50O1xuICAgIHRoaXMuam9pbnRJbmRleCA9IGNvbXBvbmVudC5qb2ludEluZGV4O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGVudGl0eSB3aGljaCBoYXMgdGhpcyBjb21wb25lbnQuXG4gICAqIEByZXR1cm5zIFRoZSBlbnRpdHkgd2hpY2ggaGFzIHRoaXMgY29tcG9uZW50XG4gICAqL1xuICBnZXQgZW50aXR5KCk6IElTY2VuZUdyYXBoRW50aXR5IHtcbiAgICByZXR1cm4gdGhpcy5fX2VuZ2luZS5lbnRpdHlSZXBvc2l0b3J5LmdldEVudGl0eSh0aGlzLl9fZW50aXR5VWlkKSBhcyB1bmtub3duIGFzIElTY2VuZUdyYXBoRW50aXR5O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGNvb3JkaW5hdGUgc3BhY2UgZm9yIHRyYW5zZm9ybWF0aW9uIGdpem1vcy5cbiAgICogQHBhcmFtIHNwYWNlIC0gVGhlIGNvb3JkaW5hdGUgc3BhY2UgKCdsb2NhbCcgb3IgJ3dvcmxkJylcbiAgICovXG4gIHNldFRyYW5zZm9ybUdpem1vU3BhY2Uoc3BhY2U6ICdsb2NhbCcgfCAnd29ybGQnKSB7XG4gICAgdGhpcy5fX3RyYW5zZm9ybUdpem1vU3BhY2UgPSBzcGFjZTtcbiAgICB0aGlzLl9fdHJhbnNsYXRpb25HaXptbz8uc2V0U3BhY2Uoc3BhY2UpO1xuICAgIHRoaXMuX19yb3RhdGlvbkdpem1vPy5zZXRTcGFjZShzcGFjZSk7XG4gICAgdGhpcy5fX3NjYWxlR2l6bW8/LnNldFNwYWNlKHNwYWNlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGlzIGNvbXBvbmVudCBhbmQgY2xlYW5zIHVwIHJlc291cmNlcy5cbiAgICovXG4gIF9kZXN0cm95KCkge1xuICAgIHN1cGVyLl9kZXN0cm95KCk7XG4gICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX2J1bXBIaWVyYXJjaHlWZXJzaW9uKCk7XG4gICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX3RyYW5zZm9ybUdpem1vT3duZXJzLmdldCh0aGlzLl9fZW5naW5lLm9iamVjdFVJRCk/LmRlbGV0ZSh0aGlzKTtcbiAgICB0aGlzLl9fYWFiYkdpem1vPy5fZGVzdHJveSgpO1xuICAgIHRoaXMuX19sb2NhdG9yR2l6bW8/Ll9kZXN0cm95KCk7XG4gICAgdGhpcy5fX3RyYW5zbGF0aW9uR2l6bW8/Ll9kZXN0cm95KCk7XG4gICAgdGhpcy5fX3JvdGF0aW9uR2l6bW8/Ll9kZXN0cm95KCk7XG4gICAgdGhpcy5fX3NjYWxlR2l6bW8/Ll9kZXN0cm95KCk7XG4gICAgdGhpcy5fX2pvaW50R2l6bW8/Ll9kZXN0cm95KCk7XG4gICAgLy8gdGhpcy5fX2VudGl0eVJlcG9zaXRvcnkucmVtb3ZlRW50aXR5KHRoaXMuX19lbnRpdHlVaWQpO1xuICAgIHRoaXMucGFyZW50Py5yZW1vdmVDaGlsZCh0aGlzKTtcbiAgICB0aGlzLmNoaWxkcmVuLmZvckVhY2goY2hpbGQgPT4gY2hpbGQucGFyZW50Py5yZW1vdmVDaGlsZChjaGlsZCkpO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgdGhpcyBjb21wb25lbnQgdG8gYW4gZW50aXR5IGFuZCBleHRlbmRzIGl0IHdpdGggU2NlbmVHcmFwaCBmdW5jdGlvbmFsaXR5LlxuICAgKiBAcGFyYW0gYmFzZSAtIFRoZSB0YXJnZXQgZW50aXR5IHRvIGV4dGVuZFxuICAgKiBAcGFyYW0gX2NvbXBvbmVudENsYXNzIC0gVGhlIGNvbXBvbmVudCBjbGFzcyBiZWluZyBhZGRlZCAodW51c2VkKVxuICAgKiBAcmV0dXJucyBUaGUgZXh0ZW5kZWQgZW50aXR5IHdpdGggU2NlbmVHcmFwaCBtZXRob2RzXG4gICAqL1xuICBhZGRUaGlzQ29tcG9uZW50VG9FbnRpdHk8RW50aXR5QmFzZSBleHRlbmRzIElFbnRpdHksIFNvbWVDb21wb25lbnRDbGFzcyBleHRlbmRzIHR5cGVvZiBDb21wb25lbnQ+KFxuICAgIGJhc2U6IEVudGl0eUJhc2UsXG4gICAgX2NvbXBvbmVudENsYXNzOiBTb21lQ29tcG9uZW50Q2xhc3NcbiAgKSB7XG4gICAgY2xhc3MgU2NlbmVHcmFwaEVudGl0eSBleHRlbmRzIChiYXNlLmNvbnN0cnVjdG9yIGFzIGFueSkge1xuICAgICAgcHJpdmF0ZSBfX3NjZW5lR3JhcGhDb21wb25lbnQ/OiBTY2VuZUdyYXBoQ29tcG9uZW50O1xuXG4gICAgICAvKipcbiAgICAgICAqIEdldHMgdGhlIHNjZW5lIGdyYXBoIGNvbXBvbmVudCBmb3IgdGhpcyBlbnRpdHkuXG4gICAgICAgKiBAcmV0dXJucyBUaGUgc2NlbmUgZ3JhcGggY29tcG9uZW50IGluc3RhbmNlXG4gICAgICAgKi9cbiAgICAgIGdldFNjZW5lR3JhcGgoKTogU2NlbmVHcmFwaENvbXBvbmVudCB7XG4gICAgICAgIGlmICh0aGlzLl9fc2NlbmVHcmFwaENvbXBvbmVudCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgdGhpcy5fX3NjZW5lR3JhcGhDb21wb25lbnQgPSB0aGlzLmdldENvbXBvbmVudEJ5Q29tcG9uZW50VElEKFxuICAgICAgICAgICAgV2VsbEtub3duQ29tcG9uZW50VElEcy5TY2VuZUdyYXBoQ29tcG9uZW50VElEXG4gICAgICAgICAgKSBhcyBTY2VuZUdyYXBoQ29tcG9uZW50O1xuICAgICAgICB9XG4gICAgICAgIHJldHVybiB0aGlzLl9fc2NlbmVHcmFwaENvbXBvbmVudDtcbiAgICAgIH1cblxuICAgICAgLyoqXG4gICAgICAgKiBHZXRzIHRoZSBwYXJlbnQgc2NlbmUgZ3JhcGggY29tcG9uZW50IG9mIHRoaXMgZW50aXR5LlxuICAgICAgICogQHJldHVybnMgVGhlIHBhcmVudCBzY2VuZSBncmFwaCBjb21wb25lbnQsIG9yIHVuZGVmaW5lZCBpZiB0aGlzIGlzIGEgcm9vdCBlbnRpdHlcbiAgICAgICAqL1xuICAgICAgZ2V0IHBhcmVudCgpOiBTY2VuZUdyYXBoQ29tcG9uZW50IHwgdW5kZWZpbmVkIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuZ2V0U2NlbmVHcmFwaCgpLnBhcmVudDtcbiAgICAgIH1cblxuICAgICAgLyoqXG4gICAgICAgKiBHZXRzIHRoZSB3b3JsZCB0cmFuc2Zvcm1hdGlvbiBtYXRyaXggb2YgdGhpcyBlbnRpdHkuXG4gICAgICAgKiBAcmV0dXJucyBUaGUgd29ybGQgdHJhbnNmb3JtYXRpb24gbWF0cml4XG4gICAgICAgKi9cbiAgICAgIGdldCBtYXRyaXgoKTogSU1hdHJpeDQ0IHtcbiAgICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IHRoaXMuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgICByZXR1cm4gc2NlbmVHcmFwaC5tYXRyaXg7XG4gICAgICB9XG5cbiAgICAgIC8qKlxuICAgICAgICogR2V0cyB0aGUgaW50ZXJuYWwgbXV0YWJsZSB3b3JsZCB0cmFuc2Zvcm1hdGlvbiBtYXRyaXggb2YgdGhpcyBlbnRpdHkuXG4gICAgICAgKiBAcmV0dXJucyBUaGUgaW50ZXJuYWwgd29ybGQgdHJhbnNmb3JtYXRpb24gbWF0cml4XG4gICAgICAgKi9cbiAgICAgIGdldCBtYXRyaXhJbm5lcigpOiBJTWF0cml4NDQge1xuICAgICAgICBjb25zdCBzY2VuZUdyYXBoID0gdGhpcy5nZXRTY2VuZUdyYXBoKCk7XG4gICAgICAgIHJldHVybiBzY2VuZUdyYXBoLm1hdHJpeElubmVyO1xuICAgICAgfVxuXG4gICAgICAvKipcbiAgICAgICAqIEdldHMgdGhlIHdvcmxkIHBvc2l0aW9uIG9mIHRoaXMgZW50aXR5LlxuICAgICAgICogQHJldHVybnMgVGhlIHdvcmxkIHBvc2l0aW9uIHZlY3RvclxuICAgICAgICovXG4gICAgICBnZXQgcG9zaXRpb24oKTogTXV0YWJsZVZlY3RvcjMge1xuICAgICAgICBjb25zdCBzY2VuZUdyYXBoID0gdGhpcy5nZXRTY2VuZUdyYXBoKCk7XG4gICAgICAgIHJldHVybiBzY2VuZUdyYXBoLnBvc2l0aW9uO1xuICAgICAgfVxuXG4gICAgICAvKipcbiAgICAgICAqIFNldHMgdGhlIHdvcmxkIHBvc2l0aW9uIG9mIHRoaXMgZW50aXR5LlxuICAgICAgICogQHBhcmFtIHZlYyAtIFRoZSBuZXcgd29ybGQgcG9zaXRpb24gdmVjdG9yXG4gICAgICAgKi9cbiAgICAgIHNldCBwb3NpdGlvbih2ZWM6IElWZWN0b3IzKSB7XG4gICAgICAgIGNvbnN0IHNjZW5lR3JhcGggPSB0aGlzLmdldFNjZW5lR3JhcGgoKTtcbiAgICAgICAgc2NlbmVHcmFwaC5wb3NpdGlvbiA9IHZlYztcbiAgICAgIH1cblxuICAgICAgLyoqXG4gICAgICAgKiBHZXRzIHRoZSByZXN0IHBvc2Ugd29ybGQgcG9zaXRpb24gb2YgdGhpcyBlbnRpdHkuXG4gICAgICAgKiBAcmV0dXJucyBUaGUgcmVzdCBwb3NlIHdvcmxkIHBvc2l0aW9uIHZlY3RvclxuICAgICAgICovXG4gICAgICBnZXQgcG9zaXRpb25SZXN0KCk6IE11dGFibGVWZWN0b3IzIHtcbiAgICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IHRoaXMuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgICByZXR1cm4gc2NlbmVHcmFwaC5wb3NpdGlvblJlc3Q7XG4gICAgICB9XG5cbiAgICAgIC8qKlxuICAgICAgICogR2V0cyB0aGUgd29ybGQgc2NhbGUgb2YgdGhpcyBlbnRpdHkuXG4gICAgICAgKiBAcmV0dXJucyBUaGUgd29ybGQgc2NhbGUgdmVjdG9yXG4gICAgICAgKi9cbiAgICAgIGdldCBzY2FsZSgpOiBNdXRhYmxlVmVjdG9yMyB7XG4gICAgICAgIGNvbnN0IHNjZW5lR3JhcGggPSB0aGlzLmdldFNjZW5lR3JhcGgoKTtcbiAgICAgICAgcmV0dXJuIHNjZW5lR3JhcGguc2NhbGU7XG4gICAgICB9XG5cbiAgICAgIC8qKlxuICAgICAgICogU2V0cyB0aGUgd29ybGQgc2NhbGUgb2YgdGhpcyBlbnRpdHkuXG4gICAgICAgKiBAcGFyYW0gdmVjIC0gVGhlIG5ldyB3b3JsZCBzY2FsZSB2ZWN0b3JcbiAgICAgICAqL1xuICAgICAgc2V0IHNjYWxlKHZlYzogSVZlY3RvcjMpIHtcbiAgICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IHRoaXMuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgICBzY2VuZUdyYXBoLnNjYWxlID0gdmVjO1xuICAgICAgfVxuXG4gICAgICAvKipcbiAgICAgICAqIEdldHMgdGhlIHdvcmxkIGV1bGVyIGFuZ2xlcyBvZiB0aGlzIGVudGl0eS5cbiAgICAgICAqIEByZXR1cm5zIFRoZSB3b3JsZCBldWxlciBhbmdsZXMgdmVjdG9yXG4gICAgICAgKi9cbiAgICAgIGdldCBldWxlckFuZ2xlcygpOiBWZWN0b3IzIHtcbiAgICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IHRoaXMuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgICByZXR1cm4gc2NlbmVHcmFwaC5ldWxlckFuZ2xlcztcbiAgICAgIH1cblxuICAgICAgLyoqXG4gICAgICAgKiBTZXRzIHRoZSB3b3JsZCBldWxlciBhbmdsZXMgb2YgdGhpcyBlbnRpdHkuXG4gICAgICAgKiBAcGFyYW0gdmVjIC0gVGhlIG5ldyB3b3JsZCBldWxlciBhbmdsZXMgdmVjdG9yXG4gICAgICAgKi9cbiAgICAgIHNldCBldWxlckFuZ2xlcyh2ZWM6IElWZWN0b3IzKSB7XG4gICAgICAgIGNvbnN0IHNjZW5lR3JhcGggPSB0aGlzLmdldFNjZW5lR3JhcGgoKTtcbiAgICAgICAgc2NlbmVHcmFwaC5ldWxlckFuZ2xlcyA9IHZlYztcbiAgICAgIH1cblxuICAgICAgLyoqXG4gICAgICAgKiBHZXRzIHRoZSB3b3JsZCByb3RhdGlvbiBxdWF0ZXJuaW9uIG9mIHRoaXMgZW50aXR5LlxuICAgICAgICogQHJldHVybnMgVGhlIHdvcmxkIHJvdGF0aW9uIHF1YXRlcm5pb25cbiAgICAgICAqL1xuICAgICAgZ2V0IHJvdGF0aW9uKCk6IFF1YXRlcm5pb24ge1xuICAgICAgICBjb25zdCBzY2VuZUdyYXBoID0gdGhpcy5nZXRTY2VuZUdyYXBoKCk7XG4gICAgICAgIHJldHVybiBzY2VuZUdyYXBoLnJvdGF0aW9uO1xuICAgICAgfVxuXG4gICAgICAvKipcbiAgICAgICAqIFNldHMgdGhlIHdvcmxkIHJvdGF0aW9uIHF1YXRlcm5pb24gb2YgdGhpcyBlbnRpdHkuXG4gICAgICAgKiBAcGFyYW0gcXVhdCAtIFRoZSBuZXcgd29ybGQgcm90YXRpb24gcXVhdGVybmlvblxuICAgICAgICovXG4gICAgICBzZXQgcm90YXRpb24ocXVhdDogSVF1YXRlcm5pb24pIHtcbiAgICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IHRoaXMuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgICBzY2VuZUdyYXBoLnJvdGF0aW9uID0gcXVhdDtcbiAgICAgIH1cblxuICAgICAgLyoqXG4gICAgICAgKiBHZXRzIHRoZSByZXN0IHBvc2Ugd29ybGQgcm90YXRpb24gcXVhdGVybmlvbiBvZiB0aGlzIGVudGl0eS5cbiAgICAgICAqIEByZXR1cm5zIFRoZSByZXN0IHBvc2Ugd29ybGQgcm90YXRpb24gcXVhdGVybmlvblxuICAgICAgICovXG4gICAgICBnZXQgcm90YXRpb25SZXN0KCk6IFF1YXRlcm5pb24ge1xuICAgICAgICBjb25zdCBzY2VuZUdyYXBoID0gdGhpcy5nZXRTY2VuZUdyYXBoKCk7XG4gICAgICAgIHJldHVybiBzY2VuZUdyYXBoLnJvdGF0aW9uUmVzdDtcbiAgICAgIH1cblxuICAgICAgLyoqXG4gICAgICAgKiBBZGRzIGEgY2hpbGQgc2NlbmUgZ3JhcGggY29tcG9uZW50IHRvIHRoaXMgZW50aXR5LlxuICAgICAgICogQHBhcmFtIHNnIC0gVGhlIHNjZW5lIGdyYXBoIGNvbXBvbmVudCB0byBhZGQgYXMgYSBjaGlsZFxuICAgICAgICogQHBhcmFtIGtlZXBQb3NlSW5Xb3JsZFNwYWNlIC0gV2hldGhlciB0byBrZWVwIHRoZSBjaGlsZCdzIHdvcmxkIHBvc2VcbiAgICAgICAqL1xuICAgICAgYWRkQ2hpbGQoc2c6IFNjZW5lR3JhcGhDb21wb25lbnQsIGtlZXBQb3NlSW5Xb3JsZFNwYWNlID0gZmFsc2UpOiB2b2lkIHtcbiAgICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IHRoaXMuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgICBzY2VuZUdyYXBoLmFkZENoaWxkKHNnLCBrZWVwUG9zZUluV29ybGRTcGFjZSk7XG4gICAgICB9XG5cbiAgICAgIC8qKlxuICAgICAgICogR2V0cyBhbGwgY2hpbGQgc2NlbmUgZ3JhcGggY29tcG9uZW50cyBvZiB0aGlzIGVudGl0eS5cbiAgICAgICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIGNoaWxkIHNjZW5lIGdyYXBoIGNvbXBvbmVudHNcbiAgICAgICAqL1xuICAgICAgZ2V0IGNoaWxkcmVuKCk6IFNjZW5lR3JhcGhDb21wb25lbnRbXSB7XG4gICAgICAgIGNvbnN0IHNjZW5lR3JhcGggPSB0aGlzLmdldFNjZW5lR3JhcGgoKTtcbiAgICAgICAgcmV0dXJuIHNjZW5lR3JhcGguY2hpbGRyZW47XG4gICAgICB9XG5cbiAgICAgIC8qKlxuICAgICAgICogUmVtb3ZlcyBhIGNoaWxkIHNjZW5lIGdyYXBoIGNvbXBvbmVudCBmcm9tIHRoaXMgZW50aXR5LlxuICAgICAgICogQHBhcmFtIHNnIC0gVGhlIHNjZW5lIGdyYXBoIGNvbXBvbmVudCB0byByZW1vdmUgZnJvbSBjaGlsZHJlblxuICAgICAgICovXG4gICAgICByZW1vdmVDaGlsZChzZzogU2NlbmVHcmFwaENvbXBvbmVudCk6IHZvaWQge1xuICAgICAgICBjb25zdCBzY2VuZUdyYXBoID0gdGhpcy5nZXRTY2VuZUdyYXBoKCk7XG4gICAgICAgIHNjZW5lR3JhcGgucmVtb3ZlQ2hpbGQoc2cpO1xuICAgICAgfVxuICAgIH1cbiAgICBhcHBseU1peGlucyhiYXNlLCBTY2VuZUdyYXBoRW50aXR5KTtcbiAgICByZXR1cm4gYmFzZSBhcyB1bmtub3duIGFzIENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kczxTb21lQ29tcG9uZW50Q2xhc3M+ICYgRW50aXR5QmFzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbnMgdXAgc3RhdGljIHJlc291cmNlcyBhc3NvY2lhdGVkIHdpdGggdGhlIHNwZWNpZmllZCBlbmdpbmUuXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlIHRvIGNsZWFuIHVwIHJlc291cmNlcyBmb3JcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2NsZWFudXBGb3JFbmdpbmUoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fdXBkYXRlQ291bnRNYXAuZGVsZXRlKGVuZ2luZSk7XG4gICAgU2NlbmVHcmFwaENvbXBvbmVudC5fX3RyYW5zZm9ybUdpem1vT3duZXJzLmRlbGV0ZShlbmdpbmUub2JqZWN0VUlEKTtcbiAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9fbGFzdENhbWVyYVN0YXRlTWFwLmRlbGV0ZShlbmdpbmUub2JqZWN0VUlEKTtcbiAgfVxufVxuU2NlbmVHcmFwaENvbXBvbmVudC5yZWdpc3Rlck1lbWJlcih7XG4gIGJ1ZmZlclVzZTogQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSxcbiAgbWVtYmVyTmFtZTogJ3dvcmxkTWF0cml4JyxcbiAgZGF0YUNsYXNzVHlwZTogTXV0YWJsZU1hdHJpeDQ0LFxuICBzaGFkZXJUeXBlOiBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyLFxuICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5NYXQ0LFxuICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICBpbml0VmFsdWVzOiBbMSwgMCwgMCwgMCwgMCwgMSwgMCwgMCwgMCwgMCwgMSwgMCwgMCwgMCwgMCwgMV0sXG59KTtcblNjZW5lR3JhcGhDb21wb25lbnQucmVnaXN0ZXJNZW1iZXIoe1xuICBidWZmZXJVc2U6IEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsXG4gIG1lbWJlck5hbWU6ICdub3JtYWxNYXRyaXgnLFxuICBkYXRhQ2xhc3NUeXBlOiBNdXRhYmxlTWF0cml4MzMsXG4gIHNoYWRlclR5cGU6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLk1hdDMsXG4gIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gIGluaXRWYWx1ZXM6IFsxLCAwLCAwLCAwLCAxLCAwLCAwLCAwLCAxXSxcbn0pO1xuU2NlbmVHcmFwaENvbXBvbmVudC5yZWdpc3Rlck1lbWJlcih7XG4gIGJ1ZmZlclVzZTogQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSxcbiAgbWVtYmVyTmFtZTogJ2lzVmlzaWJsZScsXG4gIGRhdGFDbGFzc1R5cGU6IE11dGFibGVTY2FsYXIsXG4gIHNoYWRlclR5cGU6IFNoYWRlclR5cGUuVmVydGV4U2hhZGVyLFxuICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gIGluaXRWYWx1ZXM6IFsxXSxcbiAgY29udmVydFRvQm9vbDogdHJ1ZSxcbn0pO1xuU2NlbmVHcmFwaENvbXBvbmVudC5yZWdpc3Rlck1lbWJlcih7XG4gIGJ1ZmZlclVzZTogQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSxcbiAgbWVtYmVyTmFtZTogJ2lzQmlsbGJvYXJkJyxcbiAgZGF0YUNsYXNzVHlwZTogTXV0YWJsZVNjYWxhcixcbiAgc2hhZGVyVHlwZTogU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXIsXG4gIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgaW5pdFZhbHVlczogWzBdLFxuICBjb252ZXJ0VG9Cb29sOiB0cnVlLFxufSk7XG4vLyBSZWdpc3RlcmVkIGxhc3Qgc28gdGhhdCB0aGUgbGF5b3V0IG9mIHRoZSBvdGhlciBtZW1iZXJzIGRvZXMgbm90IGNoYW5nZS5cblNjZW5lR3JhcGhDb21wb25lbnQucmVnaXN0ZXJNZW1iZXIoe1xuICBidWZmZXJVc2U6IEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsXG4gIG1lbWJlck5hbWU6ICdwcmV2aW91c1dvcmxkTWF0cml4JyxcbiAgZGF0YUNsYXNzVHlwZTogTXV0YWJsZU1hdHJpeDQ0LFxuICBzaGFkZXJUeXBlOiBTaGFkZXJUeXBlLlZlcnRleFNoYWRlcixcbiAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuTWF0NCxcbiAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgaW5pdFZhbHVlczogWzEsIDAsIDAsIDAsIDAsIDEsIDAsIDAsIDAsIDAsIDEsIDAsIDAsIDAsIDAsIDFdLFxufSk7XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0EsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxtQkFBMEM7QUFDbkQsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxvQkFBb0I7QUFDN0IsU0FBUyxrQkFBa0I7QUFHM0IsU0FBUyxzQkFBc0I7QUFPL0IsU0FBUyxZQUFZO0FBSXJCLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMseUJBQXlCO0FBQ2xDLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsa0JBQWtCO0FBQzNCLFNBQVMsZUFBZTtBQUV4QixTQUFTLFVBQVU7QUFFbkIsU0FBUyx1QkFBdUI7QUFHaEMsU0FBUywwQkFBMEI7QUFDbkMsU0FBUyw4QkFBOEI7QUFDdkMsU0FBUyx3QkFBd0I7QUFNMUIsSUFBTSx1QkFBTixNQUFNLDZCQUE0QixVQUFVO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBdUhqRCxZQUNFLFFBQ0EsV0FDQSxjQUNBLGtCQUNBLFNBQ0E7QUFDQSxVQUFNLFFBQVEsV0FBVyxjQUFjLGtCQUFrQixPQUFPO0FBNUhsRSxTQUFRQSxLQUFvQyxDQUFDO0FBQzdDLFNBQVFDLEtBQXlDLENBQUM7QUFFbEQ7QUFBQSxTQUFRQyxLQUFpQjtBQUN6QixTQUFRQyxLQUFtQztBQWMzQyxTQUFRLGVBQWdDLGdCQUFnQixNQUFNO0FBQzlELFNBQVEsbUJBQW9DLGdCQUFnQixTQUFTO0FBQ3JFLFNBQVEsZ0JBQWlDLGdCQUFnQixNQUFNO0FBRy9EO0FBQUE7QUFBQSxTQUFRLHVCQUF3QyxnQkFBZ0IsTUFBTTtBQUN0RSxTQUFRLGlCQUFvQyxrQkFBa0IsU0FBUztBQUN2RSxTQUFRQyxLQUEwQjtBQUtsQztBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQVFDLEtBQXVCO0FBQy9CLFNBQVFDLEtBQThCO0FBQ3RDLFNBQVFDLEtBQTJCO0FBQ25DLFNBQVFDLEtBQTRCO0FBQ3BDLFNBQVFDLEtBQWdDLElBQUksS0FBSztBQUNqRCxTQUFRQyxLQUFvQixJQUFJLEtBQUs7QUFDckMsU0FBUUMsS0FBcUI7QUFFN0I7QUFBQSxTQUFRQyxLQUFpQztBQU16QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsU0FBUUMsS0FBd0I7QUFNaEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQVFDLEtBQW9DO0FBRTVDO0FBQUEsU0FBUUMsS0FBOEI7QUFFdEM7QUFBQSxTQUFRQyxLQUFrQztBQUMxQyxTQUFRLGFBQTRCLGNBQWMsTUFBTTtBQUN4RCxTQUFRLGVBQThCLGNBQWMsTUFBTTtBQVExRDtBQUFBLFNBQVFDLEtBQWM7QUFDdEIsU0FBUUMsS0FBMkM7QUFDbkQsU0FBUUMsS0FBMkM7QUFDbkQsU0FBTyx3Q0FBd0M7QUFFL0M7QUFBQSxTQUFPLGNBQWM7QUFDckIsU0FBTyxhQUFhO0FBQ3BCLHFCQUFZO0FBK0JaLFNBQVFDLEtBQXVDO0FBd0I3Qyx5QkFBb0JDLEdBQWMsS0FBSyxJQUFJLFFBQVEsSUFBSSxDQUFDO0FBRXhELFNBQUssbUJBQW1CLE9BQU8sT0FBTyx1Q0FBdUMsT0FBTztBQUFBLEVBQ3RGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksVUFBVSxLQUFjO0FBQzFCLFNBQUssV0FBVyxTQUFTLE1BQU0sSUFBSSxDQUFDO0FBQ3BDLHlCQUFvQkMsR0FBdUIsS0FBS0MsQ0FBUTtBQUFBLEVBQzFEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksWUFBWTtBQUNkLFdBQU8sS0FBSyxXQUFXLFNBQVMsTUFBTTtBQUFBLEVBQ3hDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsT0FBTyxlQUFlLFFBQXdCO0FBdk1oRDtBQXdNSSxZQUFPLFVBQUtDLEdBQWlCLElBQUksTUFBTSxNQUFoQyxZQUFxQztBQUFBLEVBQzlDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsT0FBZUYsR0FBdUIsUUFBc0I7QUFoTjlEO0FBaU5JLFVBQU0sZ0JBQWUsVUFBS0UsR0FBaUIsSUFBSSxNQUFNLE1BQWhDLFlBQXFDO0FBQzFELFNBQUtBLEdBQWlCLElBQUksUUFBUSxlQUFlLENBQUM7QUFBQSxFQUNwRDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSx5QkFBeUIsTUFBZTtBQUN0QyxTQUFLLFlBQVk7QUFDakIsZUFBVyxTQUFTLEtBQUt4QixJQUFZO0FBQ25DLFlBQU0seUJBQXlCLElBQUk7QUFBQSxJQUNyQztBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxZQUFZLEtBQWM7QUFDNUIsU0FBSyxhQUFhLFNBQVMsTUFBTSxJQUFJLENBQUM7QUFBQSxFQUN4QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLGNBQWM7QUFDaEIsV0FBTyxLQUFLLGFBQWEsU0FBUyxNQUFNO0FBQUEsRUFDMUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsMEJBQTBCLEtBQWM7QUFDdEMsU0FBSyxhQUFhLFNBQVMsTUFBTSxJQUFJLENBQUM7QUFDdEMsZUFBVyxTQUFTLEtBQUtBLElBQVk7QUFDbkMsWUFBTSxjQUFjO0FBQUEsSUFDdEI7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksbUJBQW1CLEtBQWM7QUFDbkMsUUFBSSxLQUFLO0FBQ1AsV0FBS2lCLEtBQWM7QUFDbkIsVUFBSSxHQUFHLElBQUksUUFBUSxLQUFLUSxFQUFXLEdBQUc7QUFDcEMsYUFBS0EsS0FBYyxLQUFLLGVBQWUsTUFBTSxHQUFHLEtBQUssT0FBTyxRQUFRLEtBQUssTUFBTTtBQUMvRSxhQUFLQSxHQUFZLE9BQU87QUFBQSxNQUMxQjtBQUNBLFdBQUtBLEdBQVksWUFBWTtBQUFBLElBQy9CLE9BQU87QUFDTCxVQUFJLEdBQUcsTUFBTSxLQUFLQSxFQUFXLEdBQUc7QUFDOUIsYUFBS0EsR0FBWSxZQUFZO0FBQUEsTUFDL0I7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLHFCQUFxQjtBQUN2QixRQUFJLEdBQUcsTUFBTSxLQUFLQSxFQUFXLEdBQUc7QUFDOUIsYUFBTyxLQUFLQSxHQUFZO0FBQUEsSUFDMUI7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLHNCQUFzQixLQUFjO0FBQ3RDLFFBQUksS0FBSztBQUNQLFdBQUtSLEtBQWM7QUFDbkIsVUFBSSxHQUFHLElBQUksUUFBUSxLQUFLUyxFQUFjLEdBQUc7QUFDdkMsYUFBS0EsS0FBaUIsS0FBSyxlQUFlLFNBQVMsR0FBRyxLQUFLLE9BQU8sUUFBUSxLQUFLLE1BQU07QUFDckYsYUFBS0EsR0FBZSxPQUFPO0FBQUEsTUFDN0I7QUFDQSxXQUFLQSxHQUFlLFlBQVk7QUFBQSxJQUNsQyxPQUFPO0FBQ0wsVUFBSSxHQUFHLE1BQU0sS0FBS0EsRUFBYyxHQUFHO0FBQ2pDLGFBQUtBLEdBQWUsWUFBWTtBQUFBLE1BQ2xDO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSx3QkFBd0I7QUFDMUIsUUFBSSxHQUFHLE1BQU0sS0FBS0EsRUFBYyxHQUFHO0FBQ2pDLGFBQU8sS0FBS0EsR0FBZTtBQUFBLElBQzdCO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSwwQkFBMEIsS0FBYztBQUMxQyxRQUFJLEtBQUs7QUFDUCxXQUFLVCxLQUFjO0FBQ25CLFVBQUksR0FBRyxJQUFJLFFBQVEsS0FBS1UsRUFBa0IsR0FBRztBQUMzQyxhQUFLQSxLQUFxQixLQUFLLGVBQWUsYUFBYSxHQUFHLEtBQUssT0FBTyxRQUFRLEtBQUssTUFBTTtBQUM3RixhQUFLQSxHQUFtQixPQUFPO0FBQUEsTUFDakM7QUFDQSxXQUFLQSxHQUFtQixZQUFZO0FBQ3BDLFdBQUtDLEdBQThCO0FBQ25DLFVBQUksS0FBS0QsR0FBbUIsU0FBUztBQUNuQyxhQUFLQSxHQUFtQixRQUFRO0FBQUEsTUFDbEM7QUFBQSxJQUNGLE9BQU87QUFDTCxVQUFJLEdBQUcsTUFBTSxLQUFLQSxFQUFrQixHQUFHO0FBQ3JDLGFBQUtBLEdBQW1CLFlBQVk7QUFDcEMsYUFBS0UsR0FBd0M7QUFBQSxNQUMvQztBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksNEJBQTRCO0FBQzlCLFFBQUksR0FBRyxNQUFNLEtBQUtGLEVBQWtCLEdBQUc7QUFDckMsYUFBTyxLQUFLQSxHQUFtQjtBQUFBLElBQ2pDO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSx1QkFBdUIsS0FBYztBQUN2QyxRQUFJLEtBQUs7QUFDUCxXQUFLVixLQUFjO0FBQ25CLFVBQUksR0FBRyxJQUFJLFFBQVEsS0FBS2EsRUFBZSxHQUFHO0FBQ3hDLGFBQUtBLEtBQWtCLEtBQUssZUFBZSxVQUFVLEdBQUcsS0FBSyxPQUFPLFFBQVEsS0FBSyxNQUFNO0FBQ3ZGLGFBQUtBLEdBQWdCLE9BQU87QUFDNUIsYUFBS0EsR0FBZ0IsU0FBUyxLQUFLWixFQUFxQjtBQUFBLE1BQzFEO0FBQ0EsV0FBS1ksR0FBZ0IsWUFBWTtBQUNqQyxXQUFLRixHQUE4QjtBQUNuQyxVQUFJLEtBQUtFLEdBQWdCLFNBQVM7QUFDaEMsYUFBS0EsR0FBZ0IsUUFBUTtBQUFBLE1BQy9CO0FBQUEsSUFDRixXQUFXLEdBQUcsTUFBTSxLQUFLQSxFQUFlLEdBQUc7QUFDekMsV0FBS0EsR0FBZ0IsWUFBWTtBQUNqQyxXQUFLRCxHQUF3QztBQUFBLElBQy9DO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLHlCQUF5QjtBQUMzQixRQUFJLEdBQUcsTUFBTSxLQUFLQyxFQUFlLEdBQUc7QUFDbEMsYUFBTyxLQUFLQSxHQUFnQjtBQUFBLElBQzlCO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxvQkFBb0IsS0FBYztBQUNwQyxRQUFJLEtBQUs7QUFDUCxXQUFLYixLQUFjO0FBQ25CLFVBQUksR0FBRyxJQUFJLFFBQVEsS0FBS2MsRUFBWSxHQUFHO0FBQ3JDLGFBQUtBLEtBQWUsS0FBSyxlQUFlLE9BQU8sR0FBRyxLQUFLLE9BQU8sUUFBUSxLQUFLLE1BQU07QUFDakYsYUFBS0EsR0FBYSxPQUFPO0FBQUEsTUFDM0I7QUFDQSxXQUFLQSxHQUFhLFlBQVk7QUFDOUIsV0FBS0gsR0FBOEI7QUFDbkMsVUFBSSxLQUFLRyxHQUFhLFNBQVM7QUFDN0IsYUFBS0EsR0FBYSxRQUFRO0FBQUEsTUFDNUI7QUFBQSxJQUNGLE9BQU87QUFDTCxVQUFJLEdBQUcsTUFBTSxLQUFLQSxFQUFZLEdBQUc7QUFDL0IsYUFBS0EsR0FBYSxZQUFZO0FBQzlCLGFBQUtGLEdBQXdDO0FBQUEsTUFDL0M7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLHNCQUFzQjtBQUN4QixRQUFJLEdBQUcsTUFBTSxLQUFLRSxFQUFZLEdBQUc7QUFDL0IsYUFBTyxLQUFLQSxHQUFhO0FBQUEsSUFDM0I7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLG9CQUFvQixLQUFjO0FBQ3BDLFFBQUksT0FBTyxLQUFLLFFBQVEsR0FBRztBQUN6QixXQUFLZCxLQUFjO0FBQ25CLFVBQUksR0FBRyxJQUFJLFFBQVEsS0FBS2UsRUFBWSxHQUFHO0FBQ3JDLGFBQUtBLEtBQWUsS0FBSyxlQUFlLE9BQU8sR0FBRyxLQUFLLE9BQU8sUUFBUSxLQUFLLE1BQU07QUFDakYsYUFBS0EsR0FBYSxPQUFPO0FBQUEsTUFDM0I7QUFDQSxXQUFLQSxHQUFhLFlBQVk7QUFBQSxJQUNoQyxXQUFXLEdBQUcsTUFBTSxLQUFLQSxFQUFZLEdBQUc7QUFDdEMsV0FBS0EsR0FBYSxZQUFZO0FBQUEsSUFDaEM7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksc0JBQXNCO0FBQ3hCLFFBQUksR0FBRyxNQUFNLEtBQUtBLEVBQVksR0FBRztBQUMvQixhQUFPLEtBQUtBLEdBQWE7QUFBQSxJQUMzQjtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLE9BQU8sd0JBQStDO0FBQ3BELFdBQU8scUJBQW9CWCxHQUN4QixJQUFJLFdBQVMsTUFBTSxNQUFNLENBQUMsRUFDMUIsT0FBTyxDQUFDLE9BQW1FO0FBQzFFLFVBQUksT0FBTyxRQUFXO0FBQ3BCLGVBQU8sR0FBRztBQUFBLE1BQ1o7QUFDQSxhQUFPO0FBQUEsSUFDVCxDQUFDO0FBQUEsRUFDTDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxVQUFVO0FBQ1IsUUFBSSxLQUFLLGNBQWMsR0FBRztBQUN4QixhQUFPO0FBQUEsSUFDVDtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFXQSxXQUFXLG1CQUEyQjtBQUNwQyxXQUFPLHFCQUFvQlk7QUFBQSxFQUM3QjtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS0EsT0FBZUMsS0FBK0I7QUFDNUMseUJBQW9CRDtBQUNwQix5QkFBb0JwQjtBQUNwQix5QkFBb0JDO0FBQUEsRUFDdEI7QUFBQSxFQUVBLFdBQVcsZUFBZTtBQUN4QixXQUFPLHVCQUF1QjtBQUFBLEVBQ2hDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksZUFBNkI7QUFDL0IsV0FBTyx1QkFBdUI7QUFBQSxFQUNoQztBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS0EsMEJBQTBCO0FBQ3hCLFNBQUs7QUFDTCxTQUFLLG1DQUFtQztBQUFBLEVBQzFDO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLQSxxQ0FBcUM7QUFDbkMsU0FBS1IsS0FBOEI7QUFDbkMsZUFBVyxTQUFTLEtBQUssVUFBVTtBQUNqQyxZQUFNLG1DQUFtQztBQUFBLElBQzNDO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsSUFBSSxxQkFBNkI7QUFDL0IsV0FBTyxLQUFLRDtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsSUFBSSw0QkFBNkM7QUFDL0MsV0FBTyxLQUFLO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsSUFBSSxnQ0FBaUQ7QUFDbkQsV0FBTyxLQUFLO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS0Esc0JBQXNCO0FBM2lCeEI7QUE0aUJJLFNBQUssK0JBQStCO0FBSXBDLFFBQUksQ0FBQyxLQUFLSCxJQUFnQjtBQUN4QixpQkFBSyxXQUFMLG1CQUFhO0FBQUEsSUFDZjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtBLHNDQUFzQztBQUNwQyxTQUFLLCtCQUErQjtBQUFBLEVBQ3RDO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLQSxpQ0FBaUM7QUFDL0IsUUFDRSxDQUFDLEtBQUtFLE1BQ04sQ0FBQyxLQUFLRyxNQUNOLENBQUMsS0FBS0MsTUFDTixLQUFLRyxNQUNMLEtBQUtDLElBQ0w7QUFDQTtBQUFBLElBQ0Y7QUFFQSxTQUFLUDtBQUNMLFNBQUtELEtBQTBCO0FBQy9CLFNBQUtHLEtBQTJCO0FBQ2hDLFNBQUtDLEtBQTRCO0FBQ2pDLFNBQUtHLEtBQXFCO0FBQzFCLFNBQUtDLEtBQWlDO0FBRXRDLGVBQVcsU0FBUyxLQUFLLFVBQVU7QUFDakMsWUFBTSwrQkFBK0I7QUFBQSxJQUN2QztBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVQSxxQ0FBcUM7QUFDbkMsVUFBTSxRQUFRLHFCQUFvQkM7QUFDbEMsVUFBTSxvQkFBb0IscUJBQW9CQztBQUM5QyxRQUFJLE9BQXdDO0FBQzVDLFdBQU8sUUFBUSxNQUFNO0FBQ25CLFdBQUtILEtBQXFCO0FBQzFCLFdBQUtDLEtBQWlDO0FBQ3RDLFdBQUtFLEtBQW9DO0FBQ3pDLFVBQUksS0FBS0QsT0FBMEIsT0FBTztBQUN4QztBQUFBLE1BQ0Y7QUFDQSxXQUFLQSxLQUF3QjtBQUM3QixhQUFPLEtBQUtzQjtBQUFBLElBQ2Q7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVlBLGlEQUFpRDtBQUMvQyxVQUFNLFFBQVEscUJBQW9CckI7QUFDbEMsUUFBSSxPQUF3QztBQUM1QyxXQUFPLFFBQVEsTUFBTTtBQUNuQixXQUFLRixLQUFpQztBQUN0QyxVQUFJLEtBQUtFLE9BQXNDLE9BQU87QUFDcEQ7QUFBQSxNQUNGO0FBQ0EsV0FBS0EsS0FBb0M7QUFDekMsYUFBTyxLQUFLcUI7QUFBQSxJQUNkO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9PLFNBQVMsSUFBeUIsdUJBQXVCLE9BQWE7QUFFM0UsUUFBSTtBQUVKLFFBQUksc0JBQXNCO0FBQ3hCLFNBQUcsV0FBVztBQUNkLGtDQUE0QixHQUFHO0FBQUEsSUFDakM7QUFFQSxRQUFJLEdBQUcsTUFBTSxHQUFHQSxFQUFRLEdBQUc7QUFDekIsU0FBR0EsR0FBUyxZQUFZLEVBQUU7QUFBQSxJQUM1QjtBQUNBLE9BQUdBLEtBQVc7QUFDZCxTQUFLbkMsR0FBVyxLQUFLLEVBQUU7QUFDdkIseUJBQW9Ca0MsR0FBdUI7QUFDM0MsU0FBS0UsR0FBdUMsR0FBR2pDLEVBQWdDO0FBRS9FLFFBQUksc0JBQXNCO0FBQ3hCLFVBQUksR0FBRyxNQUFNLHlCQUF5QixHQUFHO0FBQ3ZDLFdBQUcsU0FBUztBQUFBLE1BQ2Q7QUFBQSxJQUNGO0FBRUEsT0FBRywrQkFBK0I7QUFFbEMsU0FBSyxtQ0FBbUM7QUFBQSxFQUMxQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNTyxZQUFZLElBQStCO0FBQ2hELFVBQU0sUUFBUSxLQUFLSCxHQUFXLFFBQVEsRUFBRTtBQUN4QyxRQUFJLFNBQVMsR0FBRztBQUNkLFdBQUtvQyxHQUF1QyxDQUFDLEdBQUdqQyxFQUFnQztBQUNoRixXQUFLSCxHQUFXLE9BQU8sT0FBTyxDQUFDO0FBQUEsSUFDakM7QUFDQSxVQUFNLGFBQWEsS0FBS0MsR0FBZ0IsUUFBUSxFQUFFO0FBQ2xELFFBQUksY0FBYyxHQUFHO0FBQ25CLFdBQUtBLEdBQWdCLE9BQU8sWUFBWSxDQUFDO0FBQUEsSUFDM0M7QUFDQSxPQUFHa0MsS0FBVztBQUNkLE9BQUdqQyxLQUFpQjtBQUNwQix5QkFBb0JnQyxHQUF1QjtBQUUzQyxPQUFHLCtCQUErQjtBQUNsQyxRQUFJLFNBQVMsR0FBRztBQUVkLFdBQUssbUNBQW1DO0FBQUEsSUFDMUM7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLGVBQWUsSUFBK0I7QUFDNUMsT0FBR0MsS0FBVztBQUNkLE9BQUdqQyxLQUFpQjtBQUNwQixTQUFLRCxHQUFnQixLQUFLLEVBQUU7QUFDNUIseUJBQW9CaUMsR0FBdUI7QUFBQSxFQUM3QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLGFBQWE7QUFDZixXQUFPLEtBQUtDLE1BQVk7QUFBQSxFQUMxQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLFdBQVc7QUFDYixXQUFPLEtBQUtuQztBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxTQUFTO0FBQ1gsV0FBTyxLQUFLbUM7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksY0FBYztBQUNoQixRQUFJLENBQUMsS0FBSy9CLElBQXlCO0FBQ2pDLFdBQUtpQyxHQUE2QjtBQUFBLElBQ3BDO0FBRUEsV0FBTyxLQUFLO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLFNBQVM7QUFDWCxXQUFPLEtBQUssWUFBWSxNQUFNO0FBQUEsRUFDaEM7QUFBQSxFQUVBLHdCQUF3QixRQUFtQjtBQUN6QyxRQUFJLEdBQUcsSUFBSSxNQUFNLEtBQUtGLEVBQVEsR0FBRztBQUMvQixXQUFLLE9BQU8sYUFBYSxFQUFFLDRCQUE0QjtBQUFBLElBQ3pELE9BQU87QUFDTCxZQUFNLFNBQVMsS0FBS0E7QUFDcEIsWUFBTSxZQUFZLFNBQVMsU0FBUyxPQUFPLGFBQWEscUJBQW9CRyxFQUFZO0FBQ3hGLFdBQUssT0FBTyxhQUFhLEVBQUUsNEJBQTRCLFNBQVM7QUFBQSxRQUM5RDtBQUFBLFFBQ0E7QUFBQSxRQUNBLHFCQUFvQkM7QUFBQSxNQUN0QixFQUFFLE1BQU07QUFBQSxJQUNWO0FBQUEsRUFDRjtBQUFBLEVBRUEsbUJBQW1CLFFBQW1CO0FBQ3BDLFNBQUtDLEdBQXdCLFFBQVEsTUFBTSxNQUFNLElBQUk7QUFDckQsU0FBS0MsR0FBa0MsTUFBTSxNQUFNLElBQUk7QUFBQSxFQUN6RDtBQUFBLEVBRVFELEdBQ04sUUFDQSxnQkFDQSxnQkFDQSxhQUNBO0FBQ0EsVUFBTSxtQkFBbUIsS0FBSyxPQUFPLGdCQUFnQjtBQUNyRCxRQUFJLHFCQUFxQixRQUFXO0FBQ2xDLFVBQUksaUJBQWlCLGFBQWEsUUFBVztBQUMzQyxjQUFNLFdBQVcsaUJBQWlCO0FBQ2xDLFlBQUksZ0JBQWdCO0FBQ2xCLGdCQUFNLGdCQUFnQixLQUFLLDJCQUEyQixxQkFBb0JFLEVBQVk7QUFDdEYsY0FBSSxTQUFTLGVBQWUsTUFBTTtBQUNoQyxxQkFBUyxZQUFZLGFBQWE7QUFBQSxVQUNwQyxXQUFXLFNBQVMsaUJBQWlCLE1BQU07QUFDekMscUJBQVMsY0FBYyxjQUFjLGdCQUFnQixxQkFBb0JDLEVBQVcsQ0FBQztBQUFBLFVBQ3ZGO0FBQUEsUUFDRjtBQUNBLFlBQUksa0JBQWtCLFNBQVMsZUFBZSxNQUFNO0FBQ2xELG1CQUFTLFlBQVksT0FBTyxlQUFlLHFCQUFvQkMsRUFBZSxDQUFDO0FBQUEsUUFDakY7QUFDQSxZQUFJLGVBQWUsU0FBUyxZQUFZLE1BQU07QUFDNUMsbUJBQVMsU0FBUyxLQUFLLHNCQUFzQixNQUFNLENBQUM7QUFBQSxRQUN0RDtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBLEVBRVFILEdBQWtDLGdCQUF5QixnQkFBeUIsYUFBc0I7QUFDaEgsVUFBTSwyQkFBMkIsS0FBSyxPQUFPLGdCQUFnQixNQUFNLFNBQVksSUFBSTtBQUNuRixRQUFJLEtBQUt0QyxPQUFxQywwQkFBMEI7QUFDdEU7QUFBQSxJQUNGO0FBSUEsU0FBSztBQUNMLFNBQUssb0JBQW9CO0FBQ3pCLGVBQVcsU0FBUyxLQUFLSCxJQUFZO0FBQ25DLFVBQUksQ0FBQyxNQUFNLHlDQUF5QyxNQUFNRyxLQUFtQyxHQUFHO0FBQzlGLGNBQU0wQyxHQUFrQyxnQkFBZ0IsZ0JBQWdCLFdBQVc7QUFBQSxNQUNyRjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUEsRUFFUUEsR0FBa0MsZ0JBQXlCLGdCQUF5QixhQUFzQjtBQUNoSCxRQUFJLEtBQUsxQyxPQUFxQyxHQUFHO0FBQy9DO0FBQUEsSUFDRjtBQUNBLFNBQUtxQyxHQUF3QixLQUFLLGFBQWEsZ0JBQWdCLGdCQUFnQixXQUFXO0FBQzFGLGVBQVcsU0FBUyxLQUFLeEMsSUFBWTtBQUNuQyxVQUFJLENBQUMsTUFBTSx5Q0FBeUMsTUFBTUcsS0FBbUMsR0FBRztBQUM5RixjQUFNMEMsR0FBa0MsZ0JBQWdCLGdCQUFnQixXQUFXO0FBQUEsTUFDckY7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSwyQkFBaUM7QUFDL0IsU0FBS1QsR0FBdUMsQ0FBQztBQUFBLEVBQy9DO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLDZCQUFtQztBQUNqQyxTQUFLQSxHQUF1QyxFQUFFO0FBQUEsRUFDaEQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxnQ0FBeUM7QUFDM0MsV0FBTyxLQUFLakMsS0FBbUM7QUFBQSxFQUNqRDtBQUFBLEVBRVFpQyxHQUF1QyxPQUFxQjtBQUNsRSxTQUFLakMsTUFBb0M7QUFFekMsVUFBTSxTQUFTLEtBQUtnQztBQUNwQixRQUFJLGlDQUFRbkMsR0FBVyxTQUFTLE9BQU87QUFDckMsYUFBT29DLEdBQXVDLEtBQUs7QUFBQSxJQUNyRDtBQUFBLEVBQ0Y7QUFBQSxFQUVBLElBQUksT0FBTyxRQUF5QjtBQUNsQyxTQUFLLHdCQUF3QixNQUFNO0FBQ25DLFNBQUssbUJBQW1CLE1BQU07QUFBQSxFQUNoQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLGtCQUFrQjtBQUNwQixRQUFJLENBQUMsS0FBSzlCLElBQTZCO0FBQ3JDLFdBQUt3QyxHQUFpQztBQUFBLElBQ3hDO0FBRUEsV0FBTyxLQUFLO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLGFBQWE7QUFDZixXQUFPLEtBQUssZ0JBQWdCLE1BQU07QUFBQSxFQUNwQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLG9CQUFvQjtBQUN0QixRQUFJLENBQUMsS0FBS3ZDLElBQTBCO0FBQ2xDLGVBQVMsU0FBUyxLQUFLLGFBQWEscUJBQW9CLGdCQUFnQjtBQUN4RSxXQUFLLGNBQWMsZUFBZSxxQkFBb0IsaUJBQWlCLFVBQVUsQ0FBQztBQUNsRixXQUFLQSxLQUEyQjtBQUFBLElBQ2xDO0FBQ0EsV0FBTyxLQUFLO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLGdDQUFpRDtBQUNuRCxXQUFPLEtBQUssbUNBQW1DLE1BQU07QUFBQSxFQUN2RDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLHFDQUFzRDtBQUN4RCxVQUFNLG9CQUFvQixLQUFLLE9BQU8saUJBQWlCO0FBQ3ZELFFBQUksR0FBRyxNQUFNLGlCQUFpQixLQUFLLGtCQUFrQixzQkFBc0I7QUFDekUsYUFBTyxrQkFBa0I7QUFBQSxJQUMzQjtBQUNBLFVBQU0sc0JBQXNCLEtBQUssT0FBTyxjQUFjO0FBQ3RELFdBQU8sb0JBQW9CO0FBQUEsRUFDN0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxlQUFlO0FBQ2pCLFdBQU8sS0FBSyxrQkFBa0IsTUFBTTtBQUFBLEVBQ3RDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLG1DQUE0QztBQUMxQyxRQUFJLEtBQUtILElBQXlCO0FBQ2hDLFVBQUksS0FBSytCLElBQVU7QUFDakIsY0FBTSxTQUFTLEtBQUtBLEdBQVMsaUNBQWlDO0FBQzlELGVBQU87QUFBQSxNQUNUO0FBQ0EsYUFBTztBQUFBLElBQ1Q7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBV1FFLEtBQWdEO0FBQ3RELFFBQUksS0FBS2pDLElBQXlCO0FBQ2hDLGFBQU8sS0FBSztBQUFBLElBQ2Q7QUFFQSxVQUFNLFlBQVksS0FBSyxPQUFPLGFBQWE7QUFFM0MsUUFBSSxLQUFLK0IsTUFBWSxRQUFRLEtBQUssdUNBQXVDO0FBQ3ZFLGdCQUFVLHNCQUFzQixLQUFLLFlBQVk7QUFBQSxJQUNuRCxPQUFPO0FBQ0wsWUFBTSw2QkFBNkIsS0FBS0EsR0FBU0UsR0FBNkI7QUFDOUUsZ0JBQVUsc0JBQXNCLHFCQUFvQkUsRUFBWTtBQUNoRSxzQkFBZ0IsV0FBVyw0QkFBNEIscUJBQW9CQSxJQUFjLEtBQUssWUFBWTtBQUFBLElBQzVHO0FBQ0EsU0FBS25DLEtBQTBCO0FBQy9CLFdBQU8sS0FBSztBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTVEwQyxLQUFvRDtBQUMxRCxRQUFJLEtBQUt4QyxJQUE2QjtBQUNwQyxhQUFPLEtBQUs7QUFBQSxJQUNkO0FBRUEsVUFBTSxZQUFZLEtBQUssT0FBTyxhQUFhO0FBRTNDLFFBQUksS0FBSzZCLE1BQVksUUFBUSxLQUFLLHVDQUF1QztBQUN2RSxnQkFBVSxzQkFBc0IsS0FBSyxnQkFBZ0I7QUFBQSxJQUN2RCxPQUFPO0FBQ0wsWUFBTSw2QkFBNkIsS0FBS0EsR0FBU1csR0FBaUM7QUFDbEYsZ0JBQVUsc0JBQXNCLHFCQUFvQlAsRUFBWTtBQUNoRSxzQkFBZ0IsV0FBVyw0QkFBNEIscUJBQW9CQSxJQUFjLEtBQUssZ0JBQWdCO0FBQUEsSUFDaEg7QUFDQSxTQUFLakMsS0FBOEI7QUFDbkMsV0FBTyxLQUFLO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsMkJBQXdDO0FBQ3RDLFdBQU8sV0FBVyxtQkFBbUIsS0FBSywyQkFBMkIscUJBQW9CeUMsRUFBWSxDQUFDO0FBQUEsRUFDeEc7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLDJCQUEyQixLQUE2QztBQUN0RSxVQUFNLGdCQUFnQixLQUFLLE9BQU8sYUFBYSxFQUFFO0FBQ2pELFFBQUksS0FBS1osTUFBWSxNQUFNO0FBQ3pCLGFBQU8sSUFBSSxlQUFlLGFBQWE7QUFBQSxJQUN6QztBQUtBLFNBQUtBLEdBQVMsMkJBQTJCLHFCQUFvQmEsRUFBWTtBQUN6RSxXQUFPLFdBQVcsV0FBVyxxQkFBb0JBLElBQWMsZUFBZSxHQUFHO0FBQUEsRUFDbkY7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxnQkFBeUI7QUFDM0IsVUFBTSxhQUFhLHFCQUFvQkM7QUFDdkMsU0FBSyxZQUFZLGtCQUFrQixZQUFZLHFCQUFvQixhQUFhO0FBQ2hGLFdBQU8scUJBQW9CO0FBQUEsRUFDN0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxtQkFBbUIsZUFBd0I7QUFDekMsV0FBTyxLQUFLLFlBQVksZ0JBQWdCLGFBQWE7QUFBQSxFQUN2RDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEscUJBQXFCLGVBQXdCLEtBQXFCO0FBQ2hFLFdBQU8sS0FBSyxZQUFZLGtCQUFrQixlQUFlLEdBQUc7QUFBQSxFQUM5RDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLG1CQUFtQixlQUFpQztBQUNsRCxXQUFPLFNBQVMsT0FBTyxLQUFLLFdBQVcsRUFBRSxnQkFBZ0IsYUFBYTtBQUFBLEVBQ3hFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxxQkFBcUIsZUFBd0IsS0FBOEI7QUFDekUsV0FBTyxTQUFTLFNBQVMsS0FBSyxhQUFhLHFCQUFvQkMsRUFBVSxFQUFFLGtCQUFrQixlQUFlLEdBQUc7QUFBQSxFQUNqSDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxlQUFlO0FBQ2IsVUFBTSxPQUFPLElBQUksS0FBSztBQUN0QixVQUFNLGdCQUFnQixLQUFLLE9BQU8sYUFBYTtBQUMvQyxRQUFJLEdBQUcsTUFBTSxhQUFhLEtBQUssR0FBRyxNQUFNLGNBQWMsSUFBSSxHQUFHO0FBQzNELFdBQUssVUFBVSxjQUFjLEtBQUssSUFBSTtBQUV0QyxXQUFLLGlCQUFpQixLQUFLLE9BQU8sY0FBYyxFQUFFLGFBQWEsTUFBTSxxQkFBb0JDLEVBQVM7QUFBQSxJQUNwRyxPQUFPO0FBQ0wsMkJBQW9CQSxHQUFVLFdBQVc7QUFBQSxJQUMzQztBQUVBLFVBQU0sdUJBQXVCLEtBQUssT0FBTyxvQkFBb0I7QUFDN0QsUUFBSSxHQUFHLE1BQU0sb0JBQW9CLEdBQUc7QUFDbEMsWUFBTSxrQkFBa0IscUJBQXFCLGNBQWM7QUFDM0QsVUFBSSxtQkFBbUIsTUFBTTtBQUMzQiw2QkFBb0JBLEdBQVUsVUFBVSxlQUFlO0FBQUEsTUFDekQ7QUFBQSxJQUNGO0FBRUEsV0FBTyxxQkFBb0JBO0FBQUEsRUFDN0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsc0JBQXNCO0FBQ3BCLFVBQU0sT0FBTyxLQUFLLGFBQWEsRUFBRSxNQUFNO0FBQ3ZDLGVBQVcsU0FBUyxLQUFLLFVBQVU7QUFDakMsWUFBTSxZQUFZLE1BQU0sb0JBQW9CO0FBQzVDLFdBQUssVUFBVSxTQUFTO0FBQUEsSUFDMUI7QUFDQSxTQUFLekMsS0FBb0I7QUFFekIsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxrQkFBa0I7QUFDcEIsUUFBSSxLQUFLQyxJQUFvQjtBQUMzQixXQUFLLG9CQUFvQjtBQUN6QixXQUFLQSxLQUFxQjtBQUMxQiwyQkFBb0JFO0FBQ3BCLDJCQUFvQkM7QUFBQSxJQUN0QjtBQUNBLFdBQU8sS0FBS0o7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLDJCQUEyQjtBQUN6QixVQUFNLE9BQU8sSUFBSSxLQUFLO0FBQ3RCLFVBQU0sZ0JBQWdCLEtBQUssT0FBTyxhQUFhO0FBQy9DLFFBQUksR0FBRyxNQUFNLGFBQWEsS0FBSyxHQUFHLE1BQU0sY0FBYyxJQUFJLEdBQUc7QUFDM0QsV0FBSyxVQUFVLGNBQWMsS0FBSyxJQUFJO0FBRXRDLFdBQUs7QUFBQSxRQUNILEtBQUssT0FBTyxjQUFjLEVBQUU7QUFBQSxRQUM1QjtBQUFBLFFBQ0EscUJBQW9CeUM7QUFBQSxNQUN0QjtBQUFBLElBQ0YsT0FBTztBQUNMLDJCQUFvQkEsR0FBVSxXQUFXO0FBQUEsSUFDM0M7QUFFQSxVQUFNLHVCQUF1QixLQUFLLE9BQU8sb0JBQW9CO0FBQzdELFFBQUksR0FBRyxNQUFNLG9CQUFvQixHQUFHO0FBQ2xDLFlBQU0sa0JBQWtCLHFCQUFxQixjQUFjO0FBQzNELFVBQUksbUJBQW1CLE1BQU07QUFDM0IsNkJBQW9CQSxHQUFVLFVBQVUsZUFBZTtBQUFBLE1BQ3pEO0FBQUEsSUFDRjtBQUVBLFdBQU8scUJBQW9CQTtBQUFBLEVBQzdCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLGtDQUFrQztBQUNoQyxVQUFNLE9BQU8sS0FBSyx5QkFBeUIsRUFBRSxNQUFNO0FBQ25ELGVBQVcsU0FBUyxLQUFLLFVBQVU7QUFDakMsWUFBTSxZQUFZLE1BQU0sZ0NBQWdDO0FBQ3hELFdBQUssVUFBVSxTQUFTO0FBQUEsSUFDMUI7QUFDQSxTQUFLMUMsS0FBZ0M7QUFFckMsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSw4QkFBOEI7QUFDaEMsUUFBSSxLQUFLRyxJQUFnQztBQUN2QyxXQUFLLGdDQUFnQztBQUNyQyxXQUFLQSxLQUFpQztBQUN0QywyQkFBb0JDO0FBQ3BCLDJCQUFvQkM7QUFBQSxJQUN0QjtBQUNBLFdBQU8sS0FBS0w7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFXTyxRQUNMLGlCQUNBLGtCQUNBLGVBQWUsR0FDZix1QkFBd0MsQ0FBQyxHQUN2QjtBQUNsQixVQUFNLHdCQUF3QixpQkFBaUIsTUFBTSxLQUFLO0FBQzFELFVBQU0saUJBQWtDLENBQUM7QUFDekMsZUFBVyxNQUFNLHVCQUF1QjtBQUN0QyxZQUFNLE9BQU8sR0FBRyxPQUFPLGFBQWE7QUFDcEMsVUFBSSxNQUFNO0FBQ1IsdUJBQWUsS0FBSyxJQUFJO0FBQUEsTUFDMUI7QUFBQSxJQUNGO0FBRUEsUUFBSSxjQUFjLE9BQU87QUFDekIsUUFBSTtBQUNKLFFBQUk7QUFDSixRQUFJO0FBQ0osUUFBSSxJQUFJO0FBQ1IsUUFBSSxJQUFJO0FBQ1IsZUFBVyxpQkFBaUIsZ0JBQWdCO0FBQzFDLFVBQUksQ0FBQyxjQUFjLE9BQU8sY0FBYyxFQUFHLFdBQVc7QUFDcEQ7QUFBQSxNQUNGO0FBQ0EsVUFBSSxDQUFDLGNBQWMsWUFBWTtBQUM3QjtBQUFBLE1BQ0Y7QUFDQSxVQUFJLHFCQUFxQixRQUFRLGFBQWEsTUFBTSxJQUFJO0FBQ3REO0FBQUEsTUFDRjtBQUNBLFlBQU0sU0FBUyxjQUFjLFFBQVEsaUJBQWlCLGtCQUFrQixZQUFZO0FBQ3BGLFVBQUksR0FBRyxRQUFRLE9BQU8sSUFBSSxLQUFLLE9BQU8sS0FBSyxJQUFJLGFBQWE7QUFDMUQsc0JBQWMsT0FBTyxLQUFLO0FBQzFCLDhCQUFzQixPQUFPLEtBQUs7QUFDbEMsZ0NBQXdCO0FBQ3hCLHVDQUErQjtBQUMvQixZQUFJLE9BQU8sS0FBSztBQUNoQixZQUFJLE9BQU8sS0FBSztBQUFBLE1BQ2xCO0FBQUEsSUFDRjtBQUVBLGVBQVcsTUFBTSx1QkFBdUI7QUFDdEMsWUFBTSx1QkFBdUIsR0FBRyxPQUFPLG9CQUFvQjtBQUMzRCxVQUFJLHdCQUF3QixRQUFRLENBQUMscUJBQXFCLGNBQWMsQ0FBQyxHQUFHLFdBQVc7QUFDckY7QUFBQSxNQUNGO0FBQ0EsWUFBTSxTQUFTLHFCQUFxQixRQUFRLGlCQUFpQixnQkFBZ0I7QUFDN0UsVUFBSSxVQUFVLFFBQVEsT0FBTyxJQUFJLGFBQWE7QUFDNUMsc0JBQWMsT0FBTztBQUNyQiw4QkFBc0IsT0FBTztBQUM3QixnQ0FBd0I7QUFDeEIsdUNBQStCO0FBQy9CLFlBQUk7QUFDSixZQUFJO0FBQUEsTUFDTjtBQUFBLElBQ0Y7QUFFQSxTQUFLLEdBQUcsTUFBTSxxQkFBcUIsS0FBSyxHQUFHLE1BQU0sNEJBQTRCLE1BQU0sR0FBRyxNQUFNLG1CQUFtQixHQUFHO0FBQ2hILGFBQU87QUFBQSxRQUNMLFFBQVE7QUFBQSxRQUNSLE1BQU07QUFBQSxVQUNKLEdBQUc7QUFBQSxVQUNIO0FBQUEsVUFDQTtBQUFBLFVBQ0EsVUFBVTtBQUFBLFVBQ1Y7QUFBQSxVQUNBO0FBQUEsUUFDRjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQ0EsV0FBTztBQUFBLE1BQ0wsUUFBUTtBQUFBLElBQ1Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBYUEsa0JBQ0UsR0FDQSxHQUNBLFFBQ0EsVUFDQSxlQUFlLEdBQ2YsdUJBQXdDLENBQUMsR0FDdkI7QUFDbEIsVUFBTSx3QkFBd0IsaUJBQWlCLE1BQU0sS0FBSztBQUMxRCxVQUFNLGlCQUFrQyxDQUFDO0FBQ3pDLGVBQVcsTUFBTSx1QkFBdUI7QUFDdEMsWUFBTSxPQUFPLEdBQUcsT0FBTyxhQUFhO0FBQ3BDLFVBQUksTUFBTTtBQUNSLHVCQUFlLEtBQUssSUFBSTtBQUFBLE1BQzFCO0FBQUEsSUFDRjtBQUVBLFFBQUksY0FBYyxPQUFPO0FBQ3pCLFFBQUk7QUFDSixRQUFJO0FBQ0osUUFBSTtBQUNKLFFBQUksSUFBSTtBQUNSLFFBQUksSUFBSTtBQUNSLGVBQVcsaUJBQWlCLGdCQUFnQjtBQUMxQyxVQUFJLENBQUMsY0FBYyxPQUFPLGNBQWMsRUFBRSxXQUFXO0FBQ25EO0FBQUEsTUFDRjtBQUNBLFVBQUksQ0FBQyxjQUFjLFlBQVk7QUFDN0I7QUFBQSxNQUNGO0FBQ0EsVUFBSSxxQkFBcUIsUUFBUSxhQUFhLE1BQU0sSUFBSTtBQUN0RDtBQUFBLE1BQ0Y7QUFDQSxZQUFNLFNBQVMsY0FBYyx5QkFBeUIsR0FBRyxHQUFHLFFBQVEsVUFBVSxZQUFZO0FBQzFGLFVBQUksR0FBRyxRQUFRLE9BQU8sSUFBSSxLQUFLLE9BQU8sS0FBSyxJQUFJLGFBQWE7QUFDMUQsc0JBQWMsT0FBTyxLQUFLO0FBQzFCLDhCQUFzQixPQUFPLEtBQUs7QUFDbEMsZ0NBQXdCO0FBQ3hCLHVDQUErQjtBQUMvQixZQUFJLE9BQU8sS0FBSztBQUNoQixZQUFJLE9BQU8sS0FBSztBQUFBLE1BQ2xCO0FBQUEsSUFDRjtBQUVBLGVBQVcsTUFBTSx1QkFBdUI7QUFDdEMsWUFBTSx1QkFBdUIsR0FBRyxPQUFPLG9CQUFvQjtBQUMzRCxVQUFJLHdCQUF3QixRQUFRLENBQUMscUJBQXFCLGNBQWMsQ0FBQyxHQUFHLFdBQVc7QUFDckY7QUFBQSxNQUNGO0FBQ0EsWUFBTSxTQUFTLHFCQUFxQixrQkFBa0IsR0FBRyxHQUFHLFFBQVEsUUFBUTtBQUM1RSxVQUFJLE9BQU8sVUFBVSxPQUFPLFFBQVEsUUFBUSxPQUFPLEtBQUssSUFBSSxhQUFhO0FBQ3ZFLHNCQUFjLE9BQU8sS0FBSztBQUMxQiw4QkFBc0IsT0FBTyxLQUFLO0FBQ2xDLGdDQUF3QjtBQUN4Qix1Q0FBK0I7QUFDL0IsWUFBSTtBQUNKLFlBQUk7QUFBQSxNQUNOO0FBQUEsSUFDRjtBQUVBLFNBQUssR0FBRyxNQUFNLHFCQUFxQixLQUFLLEdBQUcsTUFBTSw0QkFBNEIsTUFBTSxHQUFHLE1BQU0sbUJBQW1CLEdBQUc7QUFDaEgsYUFBTztBQUFBLFFBQ0wsUUFBUTtBQUFBLFFBQ1IsTUFBTTtBQUFBLFVBQ0osR0FBRztBQUFBLFVBQ0g7QUFBQSxVQUNBO0FBQUEsVUFDQSxVQUFVO0FBQUEsVUFDVjtBQUFBLFVBQ0E7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFDQSxXQUFPO0FBQUEsTUFDTCxRQUFRO0FBQUEsSUFDVjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtBLFFBQVE7QUFDTixTQUFLLFlBQVksYUFBYSxLQUFLO0FBQUEsRUFDckM7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtBLFNBQVM7QUFHUCxRQUNFLEtBQUtNLE9BQWdDLEtBQUtWLE1BQzFDLEtBQUtELE1BQ0wsQ0FBQyxLQUFLYSxNQUNOLEtBQUtELE9BQW9DLEtBQUtPLEVBQVMsb0JBQW9CLHlCQUMzRTtBQUNBO0FBQUEsSUFDRjtBQUNBLFFBQUksS0FBS0gsT0FBeUMsbUJBQW1CLGVBQWUsS0FBS0csQ0FBUSxHQUFHO0FBQ2xHO0FBQUEsSUFDRjtBQUVBLFNBQUssV0FBVztBQWtCaEIsU0FBS0gsS0FBdUMsbUJBQW1CLGVBQWUsS0FBS0csQ0FBUTtBQUFBLEVBQzdGO0FBQUEsRUFFQSxhQUFhO0FBQ1gsU0FBSztBQUlMLFFBQUksS0FBSyxPQUFPLGFBQWEsS0FBSyxNQUFNO0FBQ3RDLFdBQUs7QUFBQSxJQUNQO0FBQ0EsU0FBSzZCLEdBQWU7QUFDcEIsU0FBS3JDLEtBQThCLEtBQUtWO0FBQ3hDLFNBQUtXLEtBQWtDLEtBQUtPLEVBQVMsb0JBQW9CO0FBQUEsRUFDM0U7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtRNkIsS0FBaUI7QUFDdkIsUUFBSSxDQUFDLEtBQUtuQyxJQUFhO0FBQ3JCO0FBQUEsSUFDRjtBQUNBLFFBQUksR0FBRyxNQUFNLEtBQUtRLEVBQVcsS0FBSyxLQUFLQSxHQUFZLFdBQVcsS0FBS0EsR0FBWSxXQUFXO0FBQ3hGLFdBQUtBLEdBQVksUUFBUTtBQUFBLElBQzNCO0FBQ0EsUUFBSSxHQUFHLE1BQU0sS0FBS0MsRUFBYyxLQUFLLEtBQUtBLEdBQWUsV0FBVyxLQUFLQSxHQUFlLFdBQVc7QUFDakcsV0FBS0EsR0FBZSxRQUFRO0FBQUEsSUFDOUI7QUFDQSxTQUFLMkIsR0FBd0I7QUFDN0IsUUFBSSxHQUFHLE1BQU0sS0FBS3JCLEVBQVksS0FBSyxLQUFLQSxHQUFhLFdBQVcsS0FBS0EsR0FBYSxXQUFXO0FBQzNGLFdBQUtBLEdBQWEsUUFBUTtBQUFBLElBQzVCO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNUXFCLEtBQTBCO0FBQ2hDLFFBQUksR0FBRyxNQUFNLEtBQUsxQixFQUFrQixLQUFLLEtBQUtBLEdBQW1CLFdBQVcsS0FBS0EsR0FBbUIsV0FBVztBQUM3RyxXQUFLQSxHQUFtQixRQUFRO0FBQUEsSUFDbEM7QUFDQSxRQUFJLEdBQUcsTUFBTSxLQUFLRyxFQUFlLEtBQUssS0FBS0EsR0FBZ0IsV0FBVyxLQUFLQSxHQUFnQixXQUFXO0FBQ3BHLFdBQUtBLEdBQWdCLFFBQVE7QUFBQSxJQUMvQjtBQUNBLFFBQUksR0FBRyxNQUFNLEtBQUtDLEVBQVksS0FBSyxLQUFLQSxHQUFhLFdBQVcsS0FBS0EsR0FBYSxXQUFXO0FBQzNGLFdBQUtBLEdBQWEsUUFBUTtBQUFBLElBQzVCO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNUXVCLEtBQXNDO0FBQzVDLFdBQ0csR0FBRyxNQUFNLEtBQUszQixFQUFrQixLQUFLLEtBQUtBLEdBQW1CLFdBQVcsS0FBS0EsR0FBbUIsYUFDaEcsR0FBRyxNQUFNLEtBQUtHLEVBQWUsS0FBSyxLQUFLQSxHQUFnQixXQUFXLEtBQUtBLEdBQWdCLGFBQ3ZGLEdBQUcsTUFBTSxLQUFLQyxFQUFZLEtBQUssS0FBS0EsR0FBYSxXQUFXLEtBQUtBLEdBQWE7QUFBQSxFQUVuRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNUUgsS0FBc0M7QUFDNUMsVUFBTSxZQUFZLEtBQUtMLEVBQVM7QUFDaEMsUUFBSSxTQUFTLHFCQUFvQmdDLEdBQXVCLElBQUksU0FBUztBQUNyRSxRQUFJLFVBQVUsTUFBTTtBQUNsQixlQUFTLG9CQUFJLElBQUk7QUFDakIsMkJBQW9CQSxHQUF1QixJQUFJLFdBQVcsTUFBTTtBQUFBLElBQ2xFO0FBQ0EsV0FBTyxJQUFJLElBQUk7QUFBQSxFQUNqQjtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS1ExQixLQUFnRDtBQTk4QzFEO0FBKzhDSSxRQUFJLENBQUMsS0FBS3lCLEdBQTJCLEdBQUc7QUFDdEMsaUNBQW9CQyxHQUF1QixJQUFJLEtBQUtoQyxFQUFTLFNBQVMsTUFBdEUsbUJBQXlFLE9BQU87QUFBQSxJQUNsRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSxPQUFPLHFDQUFxQyxRQUFzQjtBQUNoRSxVQUFNLGVBQWUsZ0JBQWdCLFdBQVcsTUFBTTtBQUN0RCxVQUFNLGNBQWMsZ0JBQWdCLDRCQUE0QixNQUFNO0FBQ3RFLFVBQU0sWUFBWSxPQUFPO0FBRXpCLFVBQU0sa0JBQWtCLHFCQUFvQmlDLEdBQXFCLElBQUksU0FBUztBQUM5RSxRQUNFLG1CQUFtQixRQUNuQixnQkFBZ0IsaUJBQWlCLGdCQUNqQyxnQkFBZ0IsZ0JBQWdCLGFBQ2hDO0FBQ0E7QUFBQSxJQUNGO0FBQ0EseUJBQW9CQSxHQUFxQixJQUFJLFdBQVcsRUFBRSxjQUFjLFlBQVksQ0FBQztBQUVyRixVQUFNLFNBQVMscUJBQW9CRCxHQUF1QixJQUFJLFNBQVM7QUFDdkUsUUFBSSxVQUFVLE1BQU07QUFDbEI7QUFBQSxJQUNGO0FBQ0EsZUFBVyxjQUFjLFFBQVE7QUFDL0IsaUJBQVdGLEdBQXdCO0FBQUEsSUFDckM7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLDBCQUEwQixLQUFlO0FBQ3ZDLFFBQUksR0FBRyxJQUFJLE1BQU0sS0FBS2xCLEVBQVEsR0FBRztBQUMvQixXQUFLLE9BQU8sYUFBYSxFQUFFLDhCQUE4QjtBQUFBLElBQzNELE9BQU87QUFDTCxzQkFBZ0IsU0FBUyxLQUFLQSxHQUFTLE9BQU8sY0FBYyxFQUFFLGFBQWEscUJBQW9CZSxFQUFVO0FBQ3pHLFdBQUssT0FBTyxhQUFhLEVBQUUsOEJBQThCLHFCQUFvQkEsR0FBVyxnQkFBZ0IsR0FBRztBQUFBLElBQzdHO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLFNBQVMsS0FBZTtBQUMxQixTQUFLLDBCQUEwQixHQUFHO0FBQ2xDLFNBQUsscUJBQXFCLEdBQUc7QUFBQSxFQUMvQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxxQkFBcUIsS0FBZTtBQWpoRHRDO0FBa2hESSxVQUFNLG1CQUFtQixLQUFLLE9BQU8sZ0JBQWdCO0FBQ3JELFFBQUkscUJBQXFCLFFBQVc7QUFDbEMsVUFBSSxpQkFBaUIsYUFBYSxRQUFXO0FBQzNDLHFDQUFpQixVQUFTLGdCQUExQiw0QkFBd0M7QUFBQSxNQUMxQztBQUFBLElBQ0Y7QUFDQSxTQUFLVCxHQUFrQyxNQUFNLE9BQU8sS0FBSztBQUFBLEVBQzNEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksV0FBMkI7QUFDN0IsV0FBTyxLQUFLLFlBQVksYUFBYTtBQUFBLEVBQ3ZDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsY0FBYyxRQUF3QztBQUNwRCxXQUFPLEtBQUssWUFBWSxlQUFlLE1BQU07QUFBQSxFQUMvQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLGVBQStCO0FBQ2pDLFdBQU8sS0FBSyxnQkFBZ0IsYUFBYTtBQUFBLEVBQzNDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0Esa0JBQWtCLFFBQXdDO0FBQ3hELFdBQU8sS0FBSyxnQkFBZ0IsZUFBZSxNQUFNO0FBQUEsRUFDbkQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxZQUFZLEtBQWU7QUFDN0IsUUFBSSxHQUFHLElBQUksTUFBTSxLQUFLTixFQUFRLEdBQUc7QUFDL0IsV0FBSyxPQUFPLGFBQWEsRUFBRSxpQ0FBaUM7QUFBQSxJQUM5RCxPQUFPO0FBQ0wsWUFBTSxPQUFPLFdBQVcsV0FBVyxLQUFLQSxHQUFTLE9BQU8sY0FBYyxFQUFFLFdBQVc7QUFDbkYsWUFBTSxVQUFVLFdBQVcsT0FBTyxJQUFJO0FBQ3RDLFlBQU0sV0FBVyxXQUFXLFdBQVcsU0FBUyxPQUFPLEdBQUcsQ0FBQztBQUMzRCxZQUFNLFNBQVMsV0FBVyxTQUFTLFVBQVUsT0FBTztBQUNwRCxXQUFLLE9BQU8sYUFBYSxFQUFFLGlDQUFpQyxPQUFPLGNBQWM7QUFBQSxJQUNuRjtBQUNBLFNBQUssd0JBQXdCLEdBQUc7QUFBQSxFQUNsQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSx3QkFBd0IsS0FBZTtBQUNyQyxVQUFNLG1CQUFtQixLQUFLLE9BQU8sZ0JBQWdCO0FBQ3JELFFBQUkscUJBQXFCLFFBQVc7QUFDbEMsVUFBSSxpQkFBaUIsYUFBYSxRQUFXO0FBQzNDLGNBQU0sV0FBVyxpQkFBaUI7QUFDbEMsWUFBSSxTQUFTLGlCQUFpQixNQUFNO0FBQ2xDLG1CQUFTLGNBQWMsR0FBRztBQUFBLFFBQzVCLFdBQVcsU0FBUyxlQUFlLE1BQU07QUFDdkMsbUJBQVMsWUFBWSxXQUFXLFdBQVcsU0FBUyxPQUFPLEdBQUcsQ0FBQyxDQUFDO0FBQUEsUUFDbEU7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUNBLFNBQUtzQixHQUFxQztBQUFBLEVBQzVDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksY0FBdUI7QUFDekIsV0FBTyxLQUFLLFlBQVksY0FBYztBQUFBLEVBQ3hDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLDBCQUEwQixNQUFtQjtBQUMzQyxRQUFJLEdBQUcsSUFBSSxNQUFNLEtBQUt0QixFQUFRLEdBQUc7QUFDL0IsV0FBSyxPQUFPLGFBQWEsRUFBRSw4QkFBOEI7QUFBQSxJQUMzRCxPQUFPO0FBQ0wsWUFBTSxZQUFZLEtBQUtBLEdBQVMsT0FBTyxjQUFjLEVBQUU7QUFDdkQsWUFBTSxVQUFVLFdBQVcsT0FBTyxTQUFTO0FBQzNDLFdBQUssT0FBTyxhQUFhLEVBQUUsOEJBQThCLFdBQVcsU0FBUyxNQUFNLE9BQU87QUFBQSxJQUM1RjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxTQUFTLE1BQW1CO0FBQzlCLFNBQUssMEJBQTBCLElBQUk7QUFDbkMsU0FBSyxxQkFBcUIsSUFBSTtBQUFBLEVBQ2hDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLHFCQUFxQixNQUFtQjtBQUN0QyxVQUFNLG1CQUFtQixLQUFLLE9BQU8sZ0JBQWdCO0FBQ3JELFFBQUkscUJBQXFCLFFBQVc7QUFDbEMsVUFBSSxpQkFBaUIsYUFBYSxRQUFXO0FBQzNDLGNBQU0sV0FBVyxpQkFBaUI7QUFDbEMsWUFBSSxTQUFTLGVBQWUsTUFBTTtBQUNoQyxtQkFBUyxZQUFZLElBQUk7QUFBQSxRQUMzQixXQUFXLFNBQVMsaUJBQWlCLE1BQU07QUFDekMsbUJBQVMsY0FBYyxLQUFLLGdCQUFnQixxQkFBb0JRLEVBQVcsQ0FBQztBQUFBLFFBQzlFO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFDQSxTQUFLYyxHQUFxQztBQUFBLEVBQzVDO0FBQUEsRUFFUUEsS0FBdUM7QUFucERqRDtBQW9wREksVUFBTSxZQUFXLFVBQUssT0FBTyxnQkFBZ0IsTUFBNUIsbUJBQStCO0FBQ2hELFNBQUkscUNBQVUsYUFBWSxNQUFNO0FBSTlCLFdBQUs7QUFDTCxXQUFLLG9CQUFvQjtBQUN6QixlQUFTLFNBQVMsS0FBSyxzQkFBc0IsS0FBSyxXQUFXLENBQUM7QUFBQSxJQUNoRTtBQUNBLFNBQUtoQixHQUFrQyxNQUFNLE1BQU0sSUFBSTtBQUFBLEVBQ3pEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1RaUIsS0FBNkM7QUFDbkQsVUFBTSxnQkFBZ0IsS0FBSyxPQUFPLGFBQWEsRUFBRTtBQUVqRCxRQUFJLEtBQUt2QixNQUFZLFFBQVEsS0FBSyx1Q0FBdUM7QUFDdkUsVUFBSSxDQUFDLEtBQUszQixJQUEyQjtBQUNuQyxhQUFLLGVBQWUsZUFBZSxhQUFhO0FBQ2hELGFBQUtBLEtBQTRCO0FBQUEsTUFDbkM7QUFDQSxhQUFPLEtBQUs7QUFBQSxJQUNkO0FBRUEsUUFBSSxDQUFDLEtBQUtBLElBQTJCO0FBQ25DLGlCQUFXLFdBQVcsS0FBSzJCLEdBQVN1QixHQUF3QixHQUFHLGVBQWUsS0FBSyxjQUFjO0FBQ2pHLFdBQUtsRCxLQUE0QjtBQUFBLElBQ25DO0FBRUEsV0FBTyxLQUFLO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLFdBQXVCO0FBQ3pCLFdBQU8sS0FBSyxjQUFjLE1BQU07QUFBQSxFQUNsQztBQUFBLEVBRUEsSUFBSSxnQkFBNEI7QUFDOUIsUUFBSSxLQUFLMkIsTUFBWSxRQUFRLEtBQUssdUNBQXVDO0FBQ3ZFLGFBQU8sS0FBSyxPQUFPLGFBQWEsRUFBRTtBQUFBLElBQ3BDO0FBRUEsV0FBTyxLQUFLdUIsR0FBd0I7QUFBQSxFQUN0QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLGNBQWMsU0FBK0M7QUFDM0QsVUFBTSxnQkFBZ0IsS0FBS0EsR0FBd0I7QUFDbkQsWUFBUSxjQUFjLGNBQWMsR0FBRyxDQUFDLEdBQUcsY0FBYyxHQUFHLENBQUMsR0FBRyxjQUFjLEdBQUcsQ0FBQyxHQUFHLGNBQWMsR0FBRyxDQUFDLENBQUM7QUFDeEcsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxlQUEyQjtBQUM3QixVQUFNLFNBQVMsS0FBSztBQUNwQixRQUFJLFVBQVUsTUFBTTtBQUNsQixhQUFPLFdBQVcsU0FBUyxPQUFPLGNBQWMsS0FBSyxPQUFPLGFBQWEsRUFBRSxzQkFBc0I7QUFBQSxJQUNuRztBQUNBLFdBQU8sS0FBSyxPQUFPLGFBQWEsRUFBRTtBQUFBLEVBQ3BDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsZ0JBQWdCLE9BQXlEO0FBQ3ZFLFVBQU0sU0FBUyxLQUFLO0FBQ3BCLFFBQUksVUFBVSxRQUFRLENBQUMsTUFBTSxJQUFJLEdBQUc7QUFDbEMsYUFBTyxXQUFXLFNBQVMsT0FBTyxnQkFBZ0IsS0FBSyxHQUFHLEtBQUssT0FBTyxhQUFhLEVBQUUsc0JBQXNCO0FBQUEsSUFDN0c7QUFDQSxXQUFPLFdBQVcsU0FBUztBQUFBLEVBRzdCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksTUFBTSxLQUFlO0FBQ3ZCLFFBQUksR0FBRyxJQUFJLE1BQU0sS0FBS3ZCLEVBQVEsR0FBRztBQUMvQixXQUFLLE9BQU8sYUFBYSxFQUFFLDJCQUEyQjtBQUFBLElBQ3hELE9BQU87QUFDTCxZQUFNLE1BQU0sS0FBS0EsR0FBUyxPQUFPLGNBQWMsRUFBRTtBQUNqRCxVQUFJLEdBQUcsRUFBRSxJQUFJO0FBQ2IsVUFBSSxHQUFHLEVBQUUsSUFBSTtBQUNiLFVBQUksR0FBRyxFQUFFLElBQUk7QUFDYixZQUFNLFNBQVMsZ0JBQWdCLE9BQU8sR0FBRztBQUN6QyxXQUFLLE9BQU8sYUFBYSxFQUFFLDJCQUEyQixPQUFPLGdCQUFnQixHQUFHO0FBQUEsSUFDbEY7QUFDQSxTQUFLLGtCQUFrQixHQUFHO0FBQUEsRUFDNUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsa0JBQWtCLEtBQWU7QUFud0RuQztBQW93REksVUFBTSxtQkFBbUIsS0FBSyxPQUFPLGdCQUFnQjtBQUNyRCxRQUFJLHFCQUFxQixRQUFXO0FBQ2xDLFVBQUksaUJBQWlCLGFBQWEsUUFBVztBQUMzQyxxQ0FBaUIsVUFBUyxhQUExQiw0QkFBcUM7QUFBQSxNQUN2QztBQUFBLElBQ0Y7QUFDQSxTQUFLTSxHQUFrQyxNQUFNLE1BQU0sSUFBSTtBQUFBLEVBQ3pEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksUUFBd0I7QUFDMUIsV0FBTyxLQUFLLFlBQVksU0FBUztBQUFBLEVBQ25DO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVUEsc0JBQXNCLFNBQW9CLEtBQUssYUFBdUI7QUFDcEUsVUFBTSxXQUFXLEtBQUssMkJBQTJCLHFCQUFvQmtCLEVBQVk7QUFDakYsVUFBTSxRQUFRLFNBQVMsbUJBQW1CLHFCQUFvQkMsSUFBUyxxQkFBb0JDLEVBQVk7QUFDdkcsVUFBTSxRQUFRLFNBQVMsbUJBQW1CLHFCQUFvQkMsSUFBUyxxQkFBb0JDLEVBQVk7QUFDdkcsVUFBTSxRQUFRLFNBQVMsbUJBQW1CLHFCQUFvQkMsSUFBUyxxQkFBb0JDLEVBQVk7QUFDdkcsVUFBTSxRQUFRLE9BQU8sV0FBVyxxQkFBb0JDLEVBQWlCO0FBQ3JFLFVBQU0sY0FBYyxPQUFPLE1BQU0sTUFBTSxJQUFJLE9BQU8sTUFBTSxNQUFNLElBQUksT0FBTyxNQUFNLE1BQU07QUFDckYsVUFBTSxjQUFjLE9BQU8sTUFBTSxNQUFNLElBQUksT0FBTyxNQUFNLE1BQU0sSUFBSSxPQUFPLE1BQU0sTUFBTTtBQUNyRixVQUFNLGNBQWMsT0FBTyxNQUFNLE1BQU0sSUFBSSxPQUFPLE1BQU0sTUFBTSxJQUFJLE9BQU8sTUFBTSxNQUFNO0FBQ3JGLFdBQU8scUJBQW9CQyxHQUF3QjtBQUFBLE1BQ2pELGNBQWMsSUFBSSxDQUFDLE1BQU0sSUFBSSxNQUFNO0FBQUEsTUFDbkMsY0FBYyxJQUFJLENBQUMsTUFBTSxJQUFJLE1BQU07QUFBQSxNQUNuQyxjQUFjLElBQUksQ0FBQyxNQUFNLElBQUksTUFBTTtBQUFBLElBQ3JDO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9RQyxHQUFZLE9BQStDO0FBQ2pFLFVBQU0sV0FBVyxNQUFNLE9BQU8sT0FBTyxpQkFBaUIsd0JBQXdCLE1BQU0sTUFBTTtBQUMxRixhQUFTLGNBQWMsRUFBRWpDLEtBQVc7QUFDcEMseUJBQW9CRCxHQUF1QjtBQUMzQyxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxpQkFBaUIsWUFBNkI7QUFDNUMsVUFBTSxZQUFZO0FBRWxCLFNBQUtDLEtBQVcsVUFBVUE7QUFDMUIsU0FBS25DLEtBQWEsQ0FBQztBQUNuQix5QkFBb0JrQyxHQUF1QjtBQUMzQyxTQUFLL0IsS0FBbUM7QUFDeEMsYUFBUyxJQUFJLEdBQUcsSUFBSSxVQUFVSCxHQUFXLFFBQVEsS0FBSztBQUNwRCxZQUFNLFlBQVksS0FBS29FLEdBQVksVUFBVXBFLEdBQVcsQ0FBQyxDQUFDLEVBQUUsY0FBYztBQUMxRSxXQUFLQSxHQUFXLEtBQUssU0FBUztBQUM5QixXQUFLb0MsR0FBdUMsVUFBVWpDLEVBQWdDO0FBQUEsSUFDeEY7QUFFQSxTQUFLRixLQUFrQixVQUFVQSxHQUFnQixPQUFPO0FBQ3hELFNBQUtDLEtBQWlCLFVBQVVBO0FBQ2hDLFNBQUssYUFBYSxlQUFlLFVBQVUsWUFBWTtBQUN2RCxTQUFLLHFCQUFxQixlQUFlLFVBQVUsb0JBQW9CO0FBQ3ZFLFNBQUssaUJBQWlCLGVBQWUsVUFBVSxnQkFBZ0I7QUFDL0QsU0FBSyxjQUFjLGVBQWUsVUFBVSxhQUFhO0FBQ3pELFNBQUtFLEtBQTBCO0FBQy9CLFNBQUtFLEtBQThCO0FBQ25DLFNBQUtDLEtBQTJCO0FBQ2hDLFNBQUtDLEtBQTRCO0FBQ2pDLFNBQUtIO0FBQ0wsU0FBS0ksS0FBZ0MsVUFBVUEsR0FBOEIsTUFBTTtBQUNuRixTQUFLRSxLQUFxQjtBQUMxQixTQUFLQyxLQUFpQztBQUN0QyxTQUFLLFdBQVcsZUFBZSxVQUFVLFVBQVU7QUFDbkQsU0FBSyxhQUFhLGVBQWUsVUFBVSxZQUFZO0FBS3ZELFNBQUtNLEtBQXdCLFVBQVVBO0FBQ3ZDLFNBQUtDLEtBQTJDLFVBQVVBO0FBQzFELFNBQUssd0NBQXdDLFVBQVU7QUFDdkQsU0FBSyxjQUFjLFVBQVU7QUFDN0IsU0FBSyxhQUFhLFVBQVU7QUFBQSxFQUM5QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLFNBQTRCO0FBQzlCLFdBQU8sS0FBS0ksRUFBUyxpQkFBaUIsVUFBVSxLQUFLOEMsRUFBVztBQUFBLEVBQ2xFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLHVCQUF1QixPQUEwQjtBQWozRG5EO0FBazNESSxTQUFLbkQsS0FBd0I7QUFDN0IsZUFBS1MsT0FBTCxtQkFBeUIsU0FBUztBQUNsQyxlQUFLRyxPQUFMLG1CQUFzQixTQUFTO0FBQy9CLGVBQUtDLE9BQUwsbUJBQW1CLFNBQVM7QUFBQSxFQUM5QjtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS0EsV0FBVztBQTMzRGI7QUE0M0RJLFVBQU0sU0FBUztBQUNmLHlCQUFvQkcsR0FBdUI7QUFDM0MsK0JBQW9CcUIsR0FBdUIsSUFBSSxLQUFLaEMsRUFBUyxTQUFTLE1BQXRFLG1CQUF5RSxPQUFPO0FBQ2hGLGVBQUtFLE9BQUwsbUJBQWtCO0FBQ2xCLGVBQUtDLE9BQUwsbUJBQXFCO0FBQ3JCLGVBQUtDLE9BQUwsbUJBQXlCO0FBQ3pCLGVBQUtHLE9BQUwsbUJBQXNCO0FBQ3RCLGVBQUtDLE9BQUwsbUJBQW1CO0FBQ25CLGVBQUtDLE9BQUwsbUJBQW1CO0FBRW5CLGVBQUssV0FBTCxtQkFBYSxZQUFZO0FBQ3pCLFNBQUssU0FBUyxRQUFRLFdBQU07QUF2NERoQyxVQUFBc0M7QUF1NERtQyxjQUFBQSxNQUFBLE1BQU0sV0FBTixnQkFBQUEsSUFBYyxZQUFZO0FBQUEsS0FBTTtBQUFBLEVBQ2pFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSx5QkFDRSxNQUNBLGlCQUNBO0FBQUEsSUFDQSxNQUFNLHlCQUEwQixLQUFLLFlBQW9CO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQU92RCxnQkFBcUM7QUFDbkMsWUFBSSxLQUFLQyxPQUEwQixRQUFXO0FBQzVDLGVBQUtBLEtBQXdCLEtBQUs7QUFBQSxZQUNoQyx1QkFBdUI7QUFBQSxVQUN6QjtBQUFBLFFBQ0Y7QUFDQSxlQUFPLEtBQUtBO0FBQUEsTUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsTUFNQSxJQUFJLFNBQTBDO0FBQzVDLGVBQU8sS0FBSyxjQUFjLEVBQUU7QUFBQSxNQUM5QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsTUFNQSxJQUFJLFNBQW9CO0FBQ3RCLGNBQU0sYUFBYSxLQUFLLGNBQWM7QUFDdEMsZUFBTyxXQUFXO0FBQUEsTUFDcEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BTUEsSUFBSSxjQUF5QjtBQUMzQixjQUFNLGFBQWEsS0FBSyxjQUFjO0FBQ3RDLGVBQU8sV0FBVztBQUFBLE1BQ3BCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQU1BLElBQUksV0FBMkI7QUFDN0IsY0FBTSxhQUFhLEtBQUssY0FBYztBQUN0QyxlQUFPLFdBQVc7QUFBQSxNQUNwQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsTUFNQSxJQUFJLFNBQVMsS0FBZTtBQUMxQixjQUFNLGFBQWEsS0FBSyxjQUFjO0FBQ3RDLG1CQUFXLFdBQVc7QUFBQSxNQUN4QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsTUFNQSxJQUFJLGVBQStCO0FBQ2pDLGNBQU0sYUFBYSxLQUFLLGNBQWM7QUFDdEMsZUFBTyxXQUFXO0FBQUEsTUFDcEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BTUEsSUFBSSxRQUF3QjtBQUMxQixjQUFNLGFBQWEsS0FBSyxjQUFjO0FBQ3RDLGVBQU8sV0FBVztBQUFBLE1BQ3BCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQU1BLElBQUksTUFBTSxLQUFlO0FBQ3ZCLGNBQU0sYUFBYSxLQUFLLGNBQWM7QUFDdEMsbUJBQVcsUUFBUTtBQUFBLE1BQ3JCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQU1BLElBQUksY0FBdUI7QUFDekIsY0FBTSxhQUFhLEtBQUssY0FBYztBQUN0QyxlQUFPLFdBQVc7QUFBQSxNQUNwQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsTUFNQSxJQUFJLFlBQVksS0FBZTtBQUM3QixjQUFNLGFBQWEsS0FBSyxjQUFjO0FBQ3RDLG1CQUFXLGNBQWM7QUFBQSxNQUMzQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsTUFNQSxJQUFJLFdBQXVCO0FBQ3pCLGNBQU0sYUFBYSxLQUFLLGNBQWM7QUFDdEMsZUFBTyxXQUFXO0FBQUEsTUFDcEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BTUEsSUFBSSxTQUFTLE1BQW1CO0FBQzlCLGNBQU0sYUFBYSxLQUFLLGNBQWM7QUFDdEMsbUJBQVcsV0FBVztBQUFBLE1BQ3hCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQU1BLElBQUksZUFBMkI7QUFDN0IsY0FBTSxhQUFhLEtBQUssY0FBYztBQUN0QyxlQUFPLFdBQVc7QUFBQSxNQUNwQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQU9BLFNBQVMsSUFBeUIsdUJBQXVCLE9BQWE7QUFDcEUsY0FBTSxhQUFhLEtBQUssY0FBYztBQUN0QyxtQkFBVyxTQUFTLElBQUksb0JBQW9CO0FBQUEsTUFDOUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BTUEsSUFBSSxXQUFrQztBQUNwQyxjQUFNLGFBQWEsS0FBSyxjQUFjO0FBQ3RDLGVBQU8sV0FBVztBQUFBLE1BQ3BCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQU1BLFlBQVksSUFBK0I7QUFDekMsY0FBTSxhQUFhLEtBQUssY0FBYztBQUN0QyxtQkFBVyxZQUFZLEVBQUU7QUFBQSxNQUMzQjtBQUFBLElBQ0Y7QUFDQSxnQkFBWSxNQUFNLGdCQUFnQjtBQUNsQyxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLE9BQU8sa0JBQWtCLFFBQXNCO0FBQzdDLHlCQUFvQi9DLEdBQWlCLE9BQU8sTUFBTTtBQUNsRCx5QkFBb0IrQixHQUF1QixPQUFPLE9BQU8sU0FBUztBQUNsRSx5QkFBb0JDLEdBQXFCLE9BQU8sT0FBTyxTQUFTO0FBQUEsRUFDbEU7QUFDRjtBQXRoRWEscUJBT0l2QixLQUFxQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFQekIscUJBYUlwQixLQUF3QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFiNUIscUJBbUJJQyxLQUFvQztBQW5CeEMscUJBMEVhbUMsS0FBa0IsUUFBUSxLQUFLO0FBMUU1QyxxQkEyRWFXLEtBQVUsUUFBUSxVQUFVLEdBQUcsR0FBRyxDQUFDO0FBM0VoRCxxQkE0RWFFLEtBQVUsUUFBUSxVQUFVLEdBQUcsR0FBRyxDQUFDO0FBNUVoRCxxQkE2RWFFLEtBQVUsUUFBUSxVQUFVLEdBQUcsR0FBRyxDQUFDO0FBN0VoRCxxQkE4RUksZ0JBQWdCLGVBQWUsS0FBSztBQTlFeEMscUJBK0VJM0MsS0FBZ0QsQ0FBQztBQS9FckQscUJBZ0ZJLG1CQUFtQixnQkFBZ0IsMkJBQTJCO0FBQUEsRUFDM0U7QUFBQSxFQUFHO0FBQUEsRUFBRztBQUFBLEVBQUc7QUFBQSxFQUFHO0FBQUEsRUFBRztBQUFBLEVBQUc7QUFBQSxFQUFHO0FBQUEsRUFBRztBQUFBLEVBQUc7QUFBQSxFQUFHO0FBQUEsRUFBRztBQUFBLEVBQUc7QUFBQSxFQUFHO0FBQUEsRUFBRztBQUFBLEVBQUc7QUFDL0MsQ0FBQztBQWxGVSxxQkFvRkk2QixLQUFhLGdCQUFnQixTQUFTO0FBcEYxQyxxQkFxRklYLEtBQWUsZ0JBQWdCLFNBQVM7QUFyRjVDLHFCQXNGSUQsS0FBZSxnQkFBZ0IsU0FBUztBQXRGNUMscUJBdUZJVSxLQUFlLGtCQUFrQixTQUFTO0FBdkY5QyxxQkF3RklELEtBQWUsa0JBQWtCLFNBQVM7QUF4RjlDLHFCQXlGSVksS0FBZSxrQkFBa0IsU0FBUztBQXpGOUMscUJBMEZJakIsS0FBZSxrQkFBa0IsU0FBUztBQTFGOUMscUJBMkZJbUIsS0FBZSxlQUFlLEtBQUs7QUEzRnZDLHFCQTRGSUUsS0FBZSxlQUFlLEtBQUs7QUE1RnZDLHFCQTZGSUUsS0FBZSxlQUFlLEtBQUs7QUE3RnZDLHFCQThGSUMsS0FBb0IsZUFBZSxJQUFJO0FBOUYzQyxxQkErRklDLEtBQTBCLGVBQWUsSUFBSTtBQS9GakQscUJBZ0dJeEIsS0FBYyxlQUFlLEtBQUs7QUFoR3RDLHFCQWlHSUMsS0FBa0IsZUFBZSxLQUFLO0FBQUE7QUFqRzFDLHFCQW9HSXBCLEtBQXdDLG9CQUFJLElBQUk7QUFwR3BELHFCQXNHSTJCLEtBQVksSUFBSSxLQUFLO0FBQUE7QUF0R3pCLHFCQTJHSUksS0FBZ0Usb0JBQUksSUFBSTtBQUFBO0FBM0c1RSxxQkE2R0lDLEtBQXlGLG9CQUFJLElBQUk7QUE3RzNHLElBQU0sc0JBQU47QUF1aEVQLG9CQUFvQixlQUFlO0FBQUEsRUFDakMsV0FBVyxVQUFVO0FBQUEsRUFDckIsWUFBWTtBQUFBLEVBQ1osZUFBZTtBQUFBLEVBQ2YsWUFBWSxXQUFXO0FBQUEsRUFDdkIsaUJBQWlCLGdCQUFnQjtBQUFBLEVBQ2pDLGVBQWUsY0FBYztBQUFBLEVBQzdCLFlBQVksQ0FBQyxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxDQUFDO0FBQzdELENBQUM7QUFDRCxvQkFBb0IsZUFBZTtBQUFBLEVBQ2pDLFdBQVcsVUFBVTtBQUFBLEVBQ3JCLFlBQVk7QUFBQSxFQUNaLGVBQWU7QUFBQSxFQUNmLFlBQVksV0FBVztBQUFBLEVBQ3ZCLGlCQUFpQixnQkFBZ0I7QUFBQSxFQUNqQyxlQUFlLGNBQWM7QUFBQSxFQUM3QixZQUFZLENBQUMsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLENBQUM7QUFDeEMsQ0FBQztBQUNELG9CQUFvQixlQUFlO0FBQUEsRUFDakMsV0FBVyxVQUFVO0FBQUEsRUFDckIsWUFBWTtBQUFBLEVBQ1osZUFBZTtBQUFBLEVBQ2YsWUFBWSxXQUFXO0FBQUEsRUFDdkIsaUJBQWlCLGdCQUFnQjtBQUFBLEVBQ2pDLGVBQWUsY0FBYztBQUFBLEVBQzdCLFlBQVksQ0FBQyxDQUFDO0FBQUEsRUFDZCxlQUFlO0FBQ2pCLENBQUM7QUFDRCxvQkFBb0IsZUFBZTtBQUFBLEVBQ2pDLFdBQVcsVUFBVTtBQUFBLEVBQ3JCLFlBQVk7QUFBQSxFQUNaLGVBQWU7QUFBQSxFQUNmLFlBQVksV0FBVztBQUFBLEVBQ3ZCLGlCQUFpQixnQkFBZ0I7QUFBQSxFQUNqQyxlQUFlLGNBQWM7QUFBQSxFQUM3QixZQUFZLENBQUMsQ0FBQztBQUFBLEVBQ2QsZUFBZTtBQUNqQixDQUFDO0FBRUQsb0JBQW9CLGVBQWU7QUFBQSxFQUNqQyxXQUFXLFVBQVU7QUFBQSxFQUNyQixZQUFZO0FBQUEsRUFDWixlQUFlO0FBQUEsRUFDZixZQUFZLFdBQVc7QUFBQSxFQUN2QixpQkFBaUIsZ0JBQWdCO0FBQUEsRUFDakMsZUFBZSxjQUFjO0FBQUEsRUFDN0IsWUFBWSxDQUFDLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLENBQUM7QUFDN0QsQ0FBQzsiLAogICJuYW1lcyI6IFsiX19jaGlsZHJlbiIsICJfX2dpem1vQ2hpbGRyZW4iLCAiX19pc0dpem1vQ2hpbGQiLCAiX19waHlzaWNzQ29tcG9uZW50Q291bnRJblN1YnRyZWUiLCAiX19pc1dvcmxkTWF0cml4VXBUb0RhdGUiLCAiX193b3JsZE1hdHJpeFZlcnNpb24iLCAiX19pc1dvcmxkTWF0cml4UmVzdFVwVG9EYXRlIiwgIl9faXNOb3JtYWxNYXRyaXhVcFRvRGF0ZSIsICJfX2lzV29ybGRSb3RhdGlvblVwVG9EYXRlIiwgIl9fd29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsIiwgIl9fd29ybGRNZXJnZWRBQUJCIiwgIl9faXNXb3JsZEFBQkJEaXJ0eSIsICJfX2lzV29ybGRBQUJCRGlydHlXaXRoU2tlbGV0YWwiLCAiX19hYWJiRGlydHlDaGFpbkVwb2NoIiwgIl9fYWFiYkRpcnR5Q2hhaW5FcG9jaFdpdGhTa2VsZXRhbCIsICJfX3NldHRsZWRXb3JsZE1hdHJpeFZlcnNpb24iLCAiX19zZXR0bGVkQ29tcG9uZW50Q3JlYXRpb25Db3VudCIsICJfX2hhc0dpem1vcyIsICJfX3RyYW5zZm9ybUdpem1vU3BhY2UiLCAiX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbiIsICJfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19zY2VuZUdyYXBocyIsICJfX2luY3JlbWVudFVwZGF0ZUNvdW50IiwgIl9fZW5naW5lIiwgIl9fdXBkYXRlQ291bnRNYXAiLCAiX19hYWJiR2l6bW8iLCAiX19sb2NhdG9yR2l6bW8iLCAiX190cmFuc2xhdGlvbkdpem1vIiwgIl9fcmVnaXN0ZXJUcmFuc2Zvcm1HaXptb093bmVyIiwgIl9fdW5yZWdpc3RlclRyYW5zZm9ybUdpem1vT3duZXJJZk5lZWRlZCIsICJfX3JvdGF0aW9uR2l6bW8iLCAiX19zY2FsZUdpem1vIiwgIl9fam9pbnRHaXptbyIsICJfX2hpZXJhcmNoeVZlcnNpb24iLCAiX19idW1wSGllcmFyY2h5VmVyc2lvbiIsICJfX3BhcmVudCIsICJfX2FkanVzdFBoeXNpY3NDb21wb25lbnRDb3VudEluU3VidHJlZSIsICJfX2NhbGNXb3JsZE1hdHJpeFJlY3Vyc2l2ZWx5IiwgIl9fdG1wX21hdDRfNCIsICJfX3RtcF9tYXQ0XzMiLCAiX19zZXRNYXRyaXhUb093blBoeXNpY3MiLCAiX19zeW5jRGVzY2VuZGFudFBoeXNpY3NUcmFuc2Zvcm1zIiwgIl9fdG1wX3F1YXRfMyIsICJfX3RtcF9ldWxlciIsICJfX3RtcF90cmFuc2xhdGUiLCAiX19zeW5jUGh5c2ljc1RyYW5zZm9ybVJlY3Vyc2l2ZWx5IiwgIl9fY2FsY1dvcmxkTWF0cml4UmVzdFJlY3Vyc2l2ZWx5IiwgIl9fdG1wX3F1YXRfMSIsICJfX3RtcF9xdWF0XzAiLCAiX19vcmlnaW5WZWN0b3IzIiwgIl9fdG1wX21hdDQiLCAiX190bXBBQUJCIiwgIl9fdXBkYXRlR2l6bW9zIiwgIl9fdXBkYXRlVHJhbnNmb3JtR2l6bW9zIiwgIl9faGFzVmlzaWJsZVRyYW5zZm9ybUdpem1vIiwgIl9fdHJhbnNmb3JtR2l6bW9Pd25lcnMiLCAiX19sYXN0Q2FtZXJhU3RhdGVNYXAiLCAiX19zeW5jUGh5c2ljc1RyYW5zZm9ybXNBZnRlclJvdGF0aW9uIiwgIl9fZ2V0V29ybGRSb3RhdGlvbklubmVyIiwgIl9fdG1wX3F1YXRfMiIsICJfX2F4aXNYIiwgIl9fdG1wX3ZlYzNfMCIsICJfX2F4aXNZIiwgIl9fdG1wX3ZlYzNfMSIsICJfX2F4aXNaIiwgIl9fdG1wX3ZlYzNfMiIsICJfX3RtcF9tYXRyaXhTY2FsZSIsICJfX3RtcF9waHlzaWNzV29ybGRTY2FsZSIsICJfX2NvcHlDaGlsZCIsICJfX2VudGl0eVVpZCIsICJfYSIsICJfX3NjZW5lR3JhcGhDb21wb25lbnQiXQp9Cg==
