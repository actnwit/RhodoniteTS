import type { ComponentSID, ComponentTID, EntityUID } from '../../../types/CommonTypes';
import { Component } from '../../core/Component';
import type { IEntity } from '../../core/Entity';
import { applyMixins, type EntityRepository } from '../../core/EntityRepository';
import { BufferUse } from '../../definitions/BufferUse';
import { ComponentType } from '../../definitions/ComponentType';
import { CompositionType } from '../../definitions/CompositionType';
import { ProcessStage } from '../../definitions/ProcessStage';
import { ShaderType } from '../../definitions/ShaderType';
import type { RaycastResultEx2 } from '../../geometry/types/GeometryTypes';
import type { AABBGizmo } from '../../gizmos/AABBGizmo';
import { _getGizmoClass } from '../../gizmos/GizmoRegistry';
import type { JointGizmo } from '../../gizmos/JointGizmo';
import type { LocatorGizmo } from '../../gizmos/LocatorGizmo';
import type { RotationGizmo } from '../../gizmos/RotationGizmo';
import type { ScaleGizmo } from '../../gizmos/ScaleGizmo';
import type { TranslationGizmo } from '../../gizmos/TranslationGizmo';
import type { ISceneGraphEntity } from '../../helpers/EntityHelper';
import { AABB } from '../../math/AABB';
import type { IMatrix44 } from '../../math/IMatrix';
import type { IMutableQuaternion, IQuaternion } from '../../math/IQuaternion';
import type { IVector3 } from '../../math/IVector';
import { Matrix44 } from '../../math/Matrix44';
import { MutableMatrix33 } from '../../math/MutableMatrix33';
import { MutableMatrix44 } from '../../math/MutableMatrix44';
import { MutableQuaternion } from '../../math/MutableQuaternion';
import { MutableScalar } from '../../math/MutableScalar';
import { MutableVector3 } from '../../math/MutableVector3';
import { Quaternion } from '../../math/Quaternion';
import { Vector3 } from '../../math/Vector3';
import type { Vector4 } from '../../math/Vector4';
import { Is } from '../../misc/Is';
import type { Engine } from '../../system/Engine';
import { CameraComponent } from '../Camera/CameraComponent';
import type { ComponentToComponentMethods } from '../ComponentTypes';
import type { MeshComponent } from '../Mesh/MeshComponent';
import { TransformComponent } from '../Transform/TransformComponent';
import { WellKnownComponentTIDs } from '../WellKnownComponentTIDs';
import { flattenHierarchy } from './SceneGraphOps';

/**
 * SceneGraphComponent is a component that represents a node in the scene graph.
 * It manages hierarchical relationships between entities and handles world matrix calculations.
 */
export class SceneGraphComponent extends Component {
  private __parent?: SceneGraphComponent;
  private __children: SceneGraphComponent[] = [];
  private __gizmoChildren: SceneGraphComponent[] = [];
  /** True while this node is attached to its parent as a gizmo child (see _addGizmoChild). */
  private __isGizmoChild = false;
  private __physicsComponentCountInSubtree = 0;
  private static __hierarchyVersion = 0;
  /**
   * Validity epoch of the per-node `__aabbDirtyChainEpoch` marks. Advancing it invalidates all marks at
   * once; this is required whenever an AABB-dirty flag is cleared or a parent-child link changes, since
   * either can break the "this node and all ancestors are AABB-dirty" guarantee of a mark.
   */
  private static __aabbDirtyChainEpoch = 1;
  /**
   * Validity epoch of the per-node `__aabbDirtyChainEpochWithSkeletal` marks. Kept apart from
   * `__aabbDirtyChainEpoch` because a chain marked by {@link setWorldAABBDirtyWithSkeletalParentRecursively}
   * only guarantees the skeletal flag, not the non-skeletal one.
   */
  private static __aabbDirtyChainEpochWithSkeletal = 1;
  private _worldMatrix: MutableMatrix44 = MutableMatrix44.dummy();
  private _worldMatrixRest: MutableMatrix44 = MutableMatrix44.identity();
  private _normalMatrix: MutableMatrix33 = MutableMatrix33.dummy();
  // The world matrix of the previous frame. Written by the temporal anti-aliasing (TemporalAASystem) only;
  // the motion vector pass reads it from the GPU instance data.
  private _previousWorldMatrix: MutableMatrix44 = MutableMatrix44.dummy();
  private _worldRotation: MutableQuaternion = MutableQuaternion.identity();
  private __isWorldMatrixUpToDate = false;
  /**
   * Monotonically increasing counter that advances whenever this node's world matrix is invalidated.
   * Consumers such as SkeletalComponent sum these counters to detect whether any input changed.
   */
  private __worldMatrixVersion = 0;
  private __isWorldMatrixRestUpToDate = false;
  private __isNormalMatrixUpToDate = false;
  private __isWorldRotationUpToDate = false;
  private __worldMergedAABBWithSkeletal = new AABB();
  private __worldMergedAABB = new AABB();
  private __isWorldAABBDirty = true;
  /** Separate dirty flag: the skeletal and non-skeletal merged AABBs are cached independently. */
  private __isWorldAABBDirtyWithSkeletal = true;
  /**
   * Epoch at which this node was last visited by {@link setWorldAABBDirtyParentRecursively}.
   * While it equals the static epoch, this node and all of its ancestors are known to be AABB-dirty,
   * so an upward propagation reaching this node can stop here.
   */
  private __aabbDirtyChainEpoch = 0;
  /**
   * Epoch at which this node was last visited by {@link setWorldAABBDirtyWithSkeletalParentRecursively}.
   * While it equals the static epoch, this node and all of its ancestors are known to have the skeletal
   * AABB dirty, so an upward propagation reaching this node can stop here.
   */
  private __aabbDirtyChainEpochWithSkeletal = 0;
  /** `__worldMatrixVersion` when logicForce last ran; while unchanged, $logic has nothing to update. */
  private __settledWorldMatrixVersion = -1;
  /** Component creation count when logicForce last ran (a mesh may have been attached since). */
  private __settledComponentCreationCount = -1;
  private _isVisible: MutableScalar = MutableScalar.dummy();
  private _isBillboard: MutableScalar = MutableScalar.dummy();
  private __aabbGizmo?: AABBGizmo;
  private __locatorGizmo?: LocatorGizmo;
  private __translationGizmo?: TranslationGizmo;
  private __rotationGizmo?: RotationGizmo;
  private __scaleGizmo?: ScaleGizmo;
  private __jointGizmo?: JointGizmo;
  /** True when any gizmo of this node has been set up: skips the per-frame gizmo checks of plain nodes. */
  private __hasGizmos = false;
  private __transformGizmoSpace: 'local' | 'world' = 'world';
  private __latestPrimitivePositionAccessorVersion = 0;
  public toMakeWorldMatrixTheSameAsLocalMatrix = false;
  // Skeletal
  public isRootJoint = false;
  public jointIndex = -1;
  _isCulled = false;
  private static readonly __originVector3 = Vector3.zero();
  private static readonly __axisX = Vector3.fromCopy3(1, 0, 0);
  private static readonly __axisY = Vector3.fromCopy3(0, 1, 0);
  private static readonly __axisZ = Vector3.fromCopy3(0, 0, 1);
  private static returnVector3 = MutableVector3.zero();
  private static __sceneGraphs: WeakRef<SceneGraphComponent>[] = [];
  private static invertedMatrix44 = MutableMatrix44.fromCopyArray16ColumnMajor([
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);

  private static __tmp_mat4 = MutableMatrix44.identity();
  private static __tmp_mat4_3 = MutableMatrix44.identity();
  private static __tmp_mat4_4 = MutableMatrix44.identity();
  private static __tmp_quat_0 = MutableQuaternion.identity();
  private static __tmp_quat_1 = MutableQuaternion.identity();
  private static __tmp_quat_2 = MutableQuaternion.identity();
  private static __tmp_quat_3 = MutableQuaternion.identity();
  private static __tmp_vec3_0 = MutableVector3.zero();
  private static __tmp_vec3_1 = MutableVector3.zero();
  private static __tmp_vec3_2 = MutableVector3.zero();
  private static __tmp_matrixScale = MutableVector3.one();
  private static __tmp_physicsWorldScale = MutableVector3.one();
  private static __tmp_euler = MutableVector3.zero();
  private static __tmp_translate = MutableVector3.zero();

  /** Map to store update count per Engine instance for multi-engine support */
  private static __updateCountMap: Map<Engine, number> = new Map();

  private static __tmpAABB = new AABB();

  private __lastTransformComponentsUpdateCount = -1;

  /** Scene graphs that currently own a visible transform gizmo, keyed by engine.objectUID. */
  private static __transformGizmoOwners: Map<number, Set<SceneGraphComponent>> = new Map();
  /** Last camera identity and update count applied to the transform gizmos, keyed by engine.objectUID. */
  private static __lastCameraStateMap: Map<number, { componentSID: ComponentSID; updateCount: number }> = new Map();

  /**
   * Creates a new SceneGraphComponent instance.
   * @param engine - The engine instance
   * @param entityUid - The unique identifier of the entity this component belongs to
   * @param componentSid - The component instance identifier
   * @param entityRepository - The entity repository managing this component
   * @param isReUse - Whether this component is being reused
   */
  constructor(
    engine: Engine,
    entityUid: EntityUID,
    componentSid: ComponentSID,
    entityRepository: EntityRepository,
    isReUse: boolean
  ) {
    super(engine, entityUid, componentSid, entityRepository, isReUse);

    SceneGraphComponent.__sceneGraphs.push(new WeakRef(this));

    this.submitToAllocation(engine.config.scenegraphComponentCountPerBufferView, isReUse);
  }

  /**
   * Sets the visibility of this scene graph node.
   * @param flg - True to make visible, false to hide
   */
  set isVisible(flg: boolean) {
    this._isVisible.setValue(flg ? 1 : 0);
    SceneGraphComponent.__incrementUpdateCount(this.__engine);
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
  static getUpdateCount(engine: Engine): number {
    return this.__updateCountMap.get(engine) ?? 0;
  }

  /**
   * Increments the update counter for the specified engine.
   * @param engine - The engine instance to increment the update count for
   * @internal
   */
  private static __incrementUpdateCount(engine: Engine): void {
    const currentCount = this.__updateCountMap.get(engine) ?? 0;
    this.__updateCountMap.set(engine, currentCount + 1);
  }

  /**
   * Sets the visibility of this node and all its children recursively.
   * @param flag - True to make visible, false to hide
   */
  setVisibilityRecursively(flag: boolean) {
    this.isVisible = flag;
    for (const child of this.__children) {
      child.setVisibilityRecursively(flag);
    }
  }

  /**
   * Sets the billboard state of this scene graph node.
   * @param flg - True to enable billboard behavior, false to disable
   */
  set isBillboard(flg: boolean) {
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
  setIsBillboardRecursively(flg: boolean) {
    this._isBillboard.setValue(flg ? 1 : 0);
    for (const child of this.__children) {
      child.isBillboard = flg;
    }
  }

  /**
   * Sets the visibility of the AABB (Axis-Aligned Bounding Box) gizmo.
   * @param flg - True to show the AABB gizmo, false to hide it
   */
  set isAABBGizmoVisible(flg: boolean) {
    if (flg) {
      this.__hasGizmos = true;
      if (Is.not.defined(this.__aabbGizmo)) {
        this.__aabbGizmo = new (_getGizmoClass('aabb'))(this.entity.engine, this.entity);
        this.__aabbGizmo._setup();
      }
      this.__aabbGizmo.isVisible = true;
    } else {
      if (Is.exist(this.__aabbGizmo)) {
        this.__aabbGizmo.isVisible = false;
      }
    }
  }

  /**
   * Gets the visibility state of the AABB gizmo.
   * @returns True if the AABB gizmo is visible, false otherwise
   */
  get isAABBGizmoVisible() {
    if (Is.exist(this.__aabbGizmo)) {
      return this.__aabbGizmo.isVisible;
    }
    return false;
  }

  /**
   * Sets the visibility of the locator gizmo.
   * @param flg - True to show the locator gizmo, false to hide it
   */
  set isLocatorGizmoVisible(flg: boolean) {
    if (flg) {
      this.__hasGizmos = true;
      if (Is.not.defined(this.__locatorGizmo)) {
        this.__locatorGizmo = new (_getGizmoClass('locator'))(this.entity.engine, this.entity);
        this.__locatorGizmo._setup();
      }
      this.__locatorGizmo.isVisible = true;
    } else {
      if (Is.exist(this.__locatorGizmo)) {
        this.__locatorGizmo.isVisible = false;
      }
    }
  }

  /**
   * Gets the visibility state of the locator gizmo.
   * @returns True if the locator gizmo is visible, false otherwise
   */
  get isLocatorGizmoVisible() {
    if (Is.exist(this.__locatorGizmo)) {
      return this.__locatorGizmo.isVisible;
    }
    return false;
  }

  /**
   * Sets the visibility of the translation gizmo.
   * @param flg - True to show the translation gizmo, false to hide it
   */
  set isTranslationGizmoVisible(flg: boolean) {
    if (flg) {
      this.__hasGizmos = true;
      if (Is.not.defined(this.__translationGizmo)) {
        this.__translationGizmo = new (_getGizmoClass('translation'))(this.entity.engine, this.entity);
        this.__translationGizmo._setup();
      }
      this.__translationGizmo.isVisible = true;
      this.__registerTransformGizmoOwner();
      if (this.__translationGizmo.isSetup) {
        this.__translationGizmo._update();
      }
    } else {
      if (Is.exist(this.__translationGizmo)) {
        this.__translationGizmo.isVisible = false;
        this.__unregisterTransformGizmoOwnerIfNeeded();
      }
    }
  }

  /**
   * Gets the visibility state of the translation gizmo.
   * @returns True if the translation gizmo is visible, false otherwise
   */
  get isTranslationGizmoVisible() {
    if (Is.exist(this.__translationGizmo)) {
      return this.__translationGizmo.isVisible;
    }
    return false;
  }

  /**
   * Sets the visibility of the rotation gizmo.
   * @param flg - True to show the rotation gizmo, false to hide it
   */
  set isRotationGizmoVisible(flg: boolean) {
    if (flg) {
      this.__hasGizmos = true;
      if (Is.not.defined(this.__rotationGizmo)) {
        this.__rotationGizmo = new (_getGizmoClass('rotation'))(this.entity.engine, this.entity);
        this.__rotationGizmo._setup();
        this.__rotationGizmo.setSpace(this.__transformGizmoSpace);
      }
      this.__rotationGizmo.isVisible = true;
      this.__registerTransformGizmoOwner();
      if (this.__rotationGizmo.isSetup) {
        this.__rotationGizmo._update();
      }
    } else if (Is.exist(this.__rotationGizmo)) {
      this.__rotationGizmo.isVisible = false;
      this.__unregisterTransformGizmoOwnerIfNeeded();
    }
  }

  /**
   * Gets the visibility state of the rotation gizmo.
   * @returns True if the rotation gizmo is visible, false otherwise
   */
  get isRotationGizmoVisible() {
    if (Is.exist(this.__rotationGizmo)) {
      return this.__rotationGizmo.isVisible;
    }
    return false;
  }

  /**
   * Sets the visibility of the scale gizmo.
   * @param flg - True to show the scale gizmo, false to hide it
   */
  set isScaleGizmoVisible(flg: boolean) {
    if (flg) {
      this.__hasGizmos = true;
      if (Is.not.defined(this.__scaleGizmo)) {
        this.__scaleGizmo = new (_getGizmoClass('scale'))(this.entity.engine, this.entity);
        this.__scaleGizmo._setup();
      }
      this.__scaleGizmo.isVisible = true;
      this.__registerTransformGizmoOwner();
      if (this.__scaleGizmo.isSetup) {
        this.__scaleGizmo._update();
      }
    } else {
      if (Is.exist(this.__scaleGizmo)) {
        this.__scaleGizmo.isVisible = false;
        this.__unregisterTransformGizmoOwnerIfNeeded();
      }
    }
  }

  /**
   * Gets the visibility state of the scale gizmo.
   * @returns True if the scale gizmo is visible, false otherwise
   */
  get isScaleGizmoVisible() {
    if (Is.exist(this.__scaleGizmo)) {
      return this.__scaleGizmo.isVisible;
    }
    return false;
  }

  /**
   * Sets the visibility of the joint gizmo that visualizes skeletal joints.
   * @param flg - True to show the joint gizmo, false to hide it
   */
  set isJointGizmoVisible(flg: boolean) {
    if (flg && this.isJoint()) {
      this.__hasGizmos = true;
      if (Is.not.defined(this.__jointGizmo)) {
        this.__jointGizmo = new (_getGizmoClass('joint'))(this.entity.engine, this.entity);
        this.__jointGizmo._setup();
      }
      this.__jointGizmo.isVisible = true;
    } else if (Is.exist(this.__jointGizmo)) {
      this.__jointGizmo.isVisible = false;
    }
  }

  /**
   * Gets the visibility state of the joint gizmo.
   * @returns True if the joint gizmo is visible, false otherwise
   */
  get isJointGizmoVisible() {
    if (Is.exist(this.__jointGizmo)) {
      return this.__jointGizmo.isVisible;
    }
    return false;
  }

  /**
   * Gets all top-level scene graph components (nodes without parents).
   * @returns An array of scene graph components that are at the root level
   */
  static getTopLevelComponents(): SceneGraphComponent[] {
    return SceneGraphComponent.__sceneGraphs
      .map(sgRef => sgRef.deref())
      .filter((sg: SceneGraphComponent | undefined): sg is SceneGraphComponent => {
        if (sg !== undefined) {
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
  static get hierarchyVersion(): number {
    return SceneGraphComponent.__hierarchyVersion;
  }

  /**
   * Advances the hierarchy version after a parent-child relationship changed.
   */
  private static __bumpHierarchyVersion(): void {
    SceneGraphComponent.__hierarchyVersion++;
    SceneGraphComponent.__aabbDirtyChainEpoch++;
    SceneGraphComponent.__aabbDirtyChainEpochWithSkeletal++;
  }

  static get componentTID() {
    return WellKnownComponentTIDs.SceneGraphComponentTID;
  }

  /**
   * Gets the component type identifier for this instance.
   * @returns The component type ID
   */
  get componentTID(): ComponentTID {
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
    this.__isWorldMatrixRestUpToDate = false;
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
  get worldMatrixVersion(): number {
    return this.__worldMatrixVersion;
  }

  /**
   * The world matrix of the previous frame, used by the motion vectors of temporal anti-aliasing.
   * It is part of the GPU instance data (`get_previousWorldMatrix` in the shaders) and is only kept up to date
   * while temporal anti-aliasing is enabled.
   *
   * @internal
   */
  get _previousWorldMatrixInner(): MutableMatrix44 {
    return this._previousWorldMatrix;
  }

  /**
   * The world matrix as it was last computed (the value in the GPU instance data), without recomputing a dirty
   * matrix.
   *
   * @internal
   */
  get _lastComputedWorldMatrixInner(): MutableMatrix44 {
    return this._worldMatrix;
  }

  /**
   * Marks the world matrix as dirty and propagates changes up the hierarchy.
   */
  setWorldMatrixDirty() {
    this.setWorldMatrixDirtyRecursively();
    // Gizmo children are excluded from the parent's merged AABB, so moving them must not invalidate it.
    // Otherwise the AABB gizmo invalidates its target's AABB in its own update and forces a full
    // recomputation of the merged AABB of the whole subtree on every frame the scene is updated.
    if (!this.__isGizmoChild) {
      this.parent?.setWorldAABBDirtyParentRecursively();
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
    if (
      !this.__isWorldMatrixUpToDate &&
      !this.__isNormalMatrixUpToDate &&
      !this.__isWorldRotationUpToDate &&
      this.__isWorldAABBDirty &&
      this.__isWorldAABBDirtyWithSkeletal
    ) {
      return;
    }

    this.__worldMatrixVersion++;
    this.__isWorldMatrixUpToDate = false;
    this.__isNormalMatrixUpToDate = false;
    this.__isWorldRotationUpToDate = false;
    this.__isWorldAABBDirty = true;
    this.__isWorldAABBDirtyWithSkeletal = true;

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
    const epoch = SceneGraphComponent.__aabbDirtyChainEpoch;
    const epochWithSkeletal = SceneGraphComponent.__aabbDirtyChainEpochWithSkeletal;
    let node: SceneGraphComponent | undefined = this;
    while (node != null) {
      node.__isWorldAABBDirty = true;
      node.__isWorldAABBDirtyWithSkeletal = true;
      node.__aabbDirtyChainEpochWithSkeletal = epochWithSkeletal;
      if (node.__aabbDirtyChainEpoch === epoch) {
        return;
      }
      node.__aabbDirtyChainEpoch = epoch;
      node = node.__parent;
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
    const epoch = SceneGraphComponent.__aabbDirtyChainEpochWithSkeletal;
    let node: SceneGraphComponent | undefined = this;
    while (node != null) {
      node.__isWorldAABBDirtyWithSkeletal = true;
      if (node.__aabbDirtyChainEpochWithSkeletal === epoch) {
        return;
      }
      node.__aabbDirtyChainEpochWithSkeletal = epoch;
      node = node.__parent;
    }
  }

  /**
   * Adds a SceneGraph component as a child of this node.
   * @param sg - The SceneGraph component to add as a child
   * @param keepPoseInWorldSpace - Whether to keep the child's world pose
   */
  public addChild(sg: SceneGraphComponent, keepPoseInWorldSpace = false): void {
    // When we need to keep the child's world pose, capture its world transform before reparenting.
    let worldMatrixBeforeReparent: MutableMatrix44 | undefined;

    if (keepPoseInWorldSpace) {
      sg.logicForce();
      worldMatrixBeforeReparent = sg.matrix;
    }

    if (Is.exist(sg.__parent)) {
      sg.__parent.removeChild(sg);
    }
    sg.__parent = this;
    this.__children.push(sg);
    SceneGraphComponent.__bumpHierarchyVersion();
    this.__adjustPhysicsComponentCountInSubtree(sg.__physicsComponentCountInSubtree);

    if (keepPoseInWorldSpace) {
      if (Is.exist(worldMatrixBeforeReparent)) {
        sg.matrix = worldMatrixBeforeReparent;
      }
    }

    sg.setWorldMatrixDirtyRecursively();
    // The new child contributes to the merged AABB of this node and its ancestors.
    this.setWorldAABBDirtyParentRecursively();
  }

  /**
   * Removes a child SceneGraph component from this node.
   * @param sg - The SceneGraph component to remove
   */
  public removeChild(sg: SceneGraphComponent): void {
    const index = this.__children.indexOf(sg);
    if (index >= 0) {
      this.__adjustPhysicsComponentCountInSubtree(-sg.__physicsComponentCountInSubtree);
      this.__children.splice(index, 1);
    }
    const gizmoIndex = this.__gizmoChildren.indexOf(sg);
    if (gizmoIndex >= 0) {
      this.__gizmoChildren.splice(gizmoIndex, 1);
    }
    sg.__parent = undefined;
    sg.__isGizmoChild = false;
    SceneGraphComponent.__bumpHierarchyVersion();
    // The detached subtree no longer inherits this node's world matrix.
    sg.setWorldMatrixDirtyRecursively();
    if (index >= 0) {
      // The removed child no longer contributes to the merged AABB of this node and its ancestors.
      this.setWorldAABBDirtyParentRecursively();
    }
  }

  /**
   * Adds a SceneGraph component as a gizmo child (internal use only).
   * @param sg - The SceneGraph component of a gizmo to add
   */
  _addGizmoChild(sg: SceneGraphComponent): void {
    sg.__parent = this;
    sg.__isGizmoChild = true;
    this.__gizmoChildren.push(sg);
    SceneGraphComponent.__bumpHierarchyVersion();
  }

  /**
   * Checks if this node is at the top level (has no parent).
   * @returns True if this is a root node, false otherwise
   */
  get isTopLevel() {
    return this.__parent == null;
  }

  /**
   * Gets the child scene graph components of this node.
   * @returns An array of child scene graph components
   */
  get children() {
    return this.__children;
  }

  /**
   * Gets the parent scene graph component of this node.
   * @returns The parent component, or undefined if this is a root node
   */
  get parent() {
    return this.__parent;
  }

  /**
   * Gets the internal world matrix (mutable reference).
   * @returns The internal world matrix
   */
  get matrixInner() {
    if (!this.__isWorldMatrixUpToDate) {
      this.__calcWorldMatrixRecursively();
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

  setMatrixWithoutPhysics(matrix: IMatrix44) {
    if (Is.not.exist(this.__parent)) {
      this.entity.getTransform().localMatrixWithoutPhysics = matrix;
    } else {
      const parent = this.__parent;
      const invMatrix = Matrix44.invertTo(parent.matrixInner, SceneGraphComponent.__tmp_mat4_4);
      this.entity.getTransform().localMatrixWithoutPhysics = Matrix44.multiplyTo(
        invMatrix,
        matrix,
        SceneGraphComponent.__tmp_mat4_3
      ).clone();
    }
  }

  setMatrixToPhysics(matrix: IMatrix44) {
    this.__setMatrixToOwnPhysics(matrix, true, true, true);
    this.__syncDescendantPhysicsTransforms(true, true, true);
  }

  private __setMatrixToOwnPhysics(
    matrix: IMatrix44,
    updatePosition: boolean,
    updateRotation: boolean,
    updateScale: boolean
  ) {
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== undefined) {
      if (physicsComponent.strategy !== undefined) {
        const strategy = physicsComponent.strategy;
        if (updateRotation) {
          const worldRotation = this.getQuaternionRecursivelyTo(SceneGraphComponent.__tmp_quat_3);
          if (strategy.setRotation != null) {
            strategy.setRotation(worldRotation);
          } else if (strategy.setEulerAngle != null) {
            strategy.setEulerAngle(worldRotation.toEulerAnglesTo(SceneGraphComponent.__tmp_euler));
          }
        }
        if (updatePosition && strategy.setPosition != null) {
          strategy.setPosition(matrix.getTranslateTo(SceneGraphComponent.__tmp_translate));
        }
        if (updateScale && strategy.setScale != null) {
          strategy.setScale(this._getPhysicsWorldScale(matrix));
        }
      }
    }
  }

  private __syncDescendantPhysicsTransforms(updatePosition: boolean, updateRotation: boolean, updateScale: boolean) {
    const ownPhysicsComponentCount = this.entity.tryToGetPhysics() === undefined ? 0 : 1;
    if (this.__physicsComponentCountInSubtree === ownPhysicsComponentCount) {
      return;
    }

    // TransformComponent dirties matrices during its logic stage. Materialize the
    // current cache first so dirty propagation reaches every descendant now.
    this.matrixInner;
    this.setWorldMatrixDirty();
    for (const child of this.__children) {
      if (!child.toMakeWorldMatrixTheSameAsLocalMatrix && child.__physicsComponentCountInSubtree > 0) {
        child.__syncPhysicsTransformRecursively(updatePosition, updateRotation, updateScale);
      }
    }
  }

  private __syncPhysicsTransformRecursively(updatePosition: boolean, updateRotation: boolean, updateScale: boolean) {
    if (this.__physicsComponentCountInSubtree === 0) {
      return;
    }
    this.__setMatrixToOwnPhysics(this.matrixInner, updatePosition, updateRotation, updateScale);
    for (const child of this.__children) {
      if (!child.toMakeWorldMatrixTheSameAsLocalMatrix && child.__physicsComponentCountInSubtree > 0) {
        child.__syncPhysicsTransformRecursively(updatePosition, updateRotation, updateScale);
      }
    }
  }

  /**
   * Records that this entity acquired a PhysicsComponent.
   * @internal
   */
  _onPhysicsComponentAdded(): void {
    this.__adjustPhysicsComponentCountInSubtree(1);
  }

  /**
   * Records that this entity lost its PhysicsComponent.
   * @internal
   */
  _onPhysicsComponentRemoved(): void {
    this.__adjustPhysicsComponentCountInSubtree(-1);
  }

  /**
   * Returns whether this node or one of its descendants has a PhysicsComponent.
   * @internal
   */
  get _hasPhysicsComponentInSubtree(): boolean {
    return this.__physicsComponentCountInSubtree > 0;
  }

  private __adjustPhysicsComponentCountInSubtree(delta: number): void {
    this.__physicsComponentCountInSubtree += delta;

    const parent = this.__parent;
    if (parent?.__children.includes(this)) {
      parent.__adjustPhysicsComponentCountInSubtree(delta);
    }
  }

  set matrix(matrix: MutableMatrix44) {
    this.setMatrixWithoutPhysics(matrix);
    this.setMatrixToPhysics(matrix);
  }

  /**
   * Gets the internal world matrix in rest pose (mutable reference).
   * @returns The internal world matrix in rest pose
   */
  get matrixRestInner() {
    if (!this.__isWorldMatrixRestUpToDate) {
      this.__calcWorldMatrixRestRecursively();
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
    if (!this.__isNormalMatrixUpToDate) {
      Matrix44.invertTo(this.matrixInner, SceneGraphComponent.invertedMatrix44);
      this._normalMatrix.copyComponents(SceneGraphComponent.invertedMatrix44.transpose());
      this.__isNormalMatrixUpToDate = true;
    }
    return this._normalMatrix;
  }

  /**
   * Gets the entity world matrix with skeletal animation applied.
   * @returns A cloned copy of the entity world matrix with skeletal transformations
   */
  get entityWorldWithSkeletalMatrix(): MutableMatrix44 {
    return this.entityWorldMatrixWithSkeletalInner.clone();
  }

  /**
   * Gets the internal entity world matrix with skeletal animation applied.
   * @returns The internal entity world matrix with skeletal transformations
   */
  get entityWorldMatrixWithSkeletalInner(): MutableMatrix44 {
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
  isWorldMatrixUpToDateRecursively(): boolean {
    if (this.__isWorldMatrixUpToDate) {
      if (this.__parent) {
        const result = this.__parent.isWorldMatrixUpToDateRecursively();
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
  private __calcWorldMatrixRecursively(): MutableMatrix44 {
    if (this.__isWorldMatrixUpToDate) {
      return this._worldMatrix;
    }

    const transform = this.entity.getTransform()!;

    if (this.__parent == null || this.toMakeWorldMatrixTheSameAsLocalMatrix) {
      transform.getLocalMatrixInnerTo(this._worldMatrix);
    } else {
      const matrixFromAncestorToParent = this.__parent.__calcWorldMatrixRecursively();
      transform.getLocalMatrixInnerTo(SceneGraphComponent.__tmp_mat4_3);
      MutableMatrix44.multiplyTo(matrixFromAncestorToParent, SceneGraphComponent.__tmp_mat4_3, this._worldMatrix);
    }
    this.__isWorldMatrixUpToDate = true;
    return this._worldMatrix;
  }

  /**
   * Recursively calculates the world matrix in rest pose from this node up to the root.
   * @returns The calculated world matrix in rest pose
   */
  private __calcWorldMatrixRestRecursively(): MutableMatrix44 {
    if (this.__isWorldMatrixRestUpToDate) {
      return this._worldMatrixRest;
    }

    const transform = this.entity.getTransform()!;

    if (this.__parent == null || this.toMakeWorldMatrixTheSameAsLocalMatrix) {
      transform.getLocalMatrixInnerTo(this._worldMatrixRest);
    } else {
      const matrixFromAncestorToParent = this.__parent.__calcWorldMatrixRestRecursively();
      transform.getLocalMatrixInnerTo(SceneGraphComponent.__tmp_mat4_3);
      MutableMatrix44.multiplyTo(matrixFromAncestorToParent, SceneGraphComponent.__tmp_mat4_3, this._worldMatrixRest);
    }
    this.__isWorldMatrixRestUpToDate = true;
    return this._worldMatrixRest;
  }

  /**
   * Gets the world rotation quaternion by recursively combining local rotations.
   * This allocates a new quaternion. Use {@link getQuaternionRecursivelyTo}
   * when a pre-allocated output quaternion is available (e.g. in hot per-frame paths).
   * @returns The world rotation quaternion
   */
  getQuaternionRecursively(): IQuaternion {
    return Quaternion.fromCopyQuaternion(this.getQuaternionRecursivelyTo(SceneGraphComponent.__tmp_quat_1));
  }

  /**
   * Gets the world rotation quaternion by recursively combining local rotations
   * and stores the result in the given output quaternion without allocating.
   * @param out - The output quaternion to store the result
   * @returns The output quaternion containing the world rotation
   */
  getQuaternionRecursivelyTo(out: IMutableQuaternion): IMutableQuaternion {
    const localRotation = this.entity.getTransform().localRotationInner;
    if (this.__parent == null) {
      return out.copyComponents(localRotation);
    }

    // The recursion reuses a single temporary quaternion: Quaternion.multiplyTo
    // computes all components before writing to the output, so using the same
    // instance as both an input and the output is safe.
    this.__parent.getQuaternionRecursivelyTo(SceneGraphComponent.__tmp_quat_0);
    return Quaternion.multiplyTo(SceneGraphComponent.__tmp_quat_0, localRotation, out);
  }

  /**
   * Gets the world position of this node.
   * @returns The world position as a Vector3
   */
  get worldPosition(): Vector3 {
    const zeroVector = SceneGraphComponent.__originVector3;
    this.matrixInner.multiplyVector3To(zeroVector, SceneGraphComponent.returnVector3);
    return SceneGraphComponent.returnVector3 as Vector3;
  }

  /**
   * Transforms a local position to world space.
   * @param localPosition - The position in local space
   * @returns The position in world space
   */
  getWorldPositionOf(localPosition: Vector3) {
    return this.matrixInner.multiplyVector3(localPosition);
  }

  /**
   * Transforms a local position to world space and stores the result in the output vector.
   * @param localPosition - The position in local space
   * @param out - The output vector to store the result
   * @returns The output vector containing the world position
   */
  getWorldPositionOfTo(localPosition: Vector3, out: MutableVector3) {
    return this.matrixInner.multiplyVector3To(localPosition, out);
  }

  /**
   * Transforms a world position to local space.
   * @param worldPosition - The position in world space
   * @returns The position in local space
   */
  getLocalPositionOf(worldPosition: Vector3): Vector3 {
    return Matrix44.invert(this.matrixInner).multiplyVector3(worldPosition);
  }

  /**
   * Transforms a world position to local space and stores the result in the output vector.
   * @param worldPosition - The position in world space
   * @param out - The output vector to store the result
   * @returns The output vector containing the local position
   */
  getLocalPositionOfTo(worldPosition: Vector3, out: MutableVector3): Vector3 {
    return Matrix44.invertTo(this.matrixInner, SceneGraphComponent.__tmp_mat4).multiplyVector3To(worldPosition, out);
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

      AABB.multiplyMatrixTo(this.entity.getSceneGraph().matrixInner, aabb, SceneGraphComponent.__tmpAABB);
    } else {
      SceneGraphComponent.__tmpAABB.initialize();
    }

    const raymarchingComponent = this.entity.tryToGetRaymarching();
    if (Is.exist(raymarchingComponent)) {
      const raymarchingAABB = raymarchingComponent.calcWorldAABB();
      if (raymarchingAABB != null) {
        SceneGraphComponent.__tmpAABB.mergeAABB(raymarchingAABB);
      }
    }

    return SceneGraphComponent.__tmpAABB;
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
    this.__worldMergedAABB = aabb;

    return aabb;
  }

  /**
   * Gets the cached merged world AABB, recalculating if dirty.
   * @returns The merged world AABB of this node and all its descendants
   */
  get worldMergedAABB() {
    if (this.__isWorldAABBDirty) {
      this.calcWorldMergedAABB();
      this.__isWorldAABBDirty = false;
      SceneGraphComponent.__aabbDirtyChainEpoch++;
      SceneGraphComponent.__aabbDirtyChainEpochWithSkeletal++;
    }
    return this.__worldMergedAABB;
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
        SceneGraphComponent.__tmpAABB
      );
    } else {
      SceneGraphComponent.__tmpAABB.initialize();
    }

    const raymarchingComponent = this.entity.tryToGetRaymarching();
    if (Is.exist(raymarchingComponent)) {
      const raymarchingAABB = raymarchingComponent.calcWorldAABB();
      if (raymarchingAABB != null) {
        SceneGraphComponent.__tmpAABB.mergeAABB(raymarchingAABB);
      }
    }

    return SceneGraphComponent.__tmpAABB;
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
    this.__worldMergedAABBWithSkeletal = aabb;

    return aabb;
  }

  /**
   * Gets the cached merged world AABB with skeletal animation, recalculating if dirty.
   * @returns The merged world AABB with skeletal transformations
   */
  get worldMergedAABBWithSkeletal() {
    if (this.__isWorldAABBDirtyWithSkeletal) {
      this.calcWorldMergedAABBWithSkeletal();
      this.__isWorldAABBDirtyWithSkeletal = false;
      SceneGraphComponent.__aabbDirtyChainEpoch++;
      SceneGraphComponent.__aabbDirtyChainEpochWithSkeletal++;
    }
    return this.__worldMergedAABBWithSkeletal;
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
  public castRay(
    srcPointInWorld: Vector3,
    directionInWorld: Vector3,
    dotThreshold = 0,
    ignoreMeshComponents: MeshComponent[] = []
  ): RaycastResultEx2 {
    const collectedSgComponents = flattenHierarchy(this, false);
    const meshComponents: MeshComponent[] = [];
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
      if (!meshComponent.entity.getSceneGraph()!.isVisible) {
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
        selectedRaymarchingComponent = undefined;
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
        selectedMeshComponent = undefined;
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
          selectedRaymarchingComponent,
        },
      };
    }
    return {
      result: false,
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
  castRayFromScreen(
    x: number,
    y: number,
    camera: CameraComponent,
    viewport: Vector4,
    dotThreshold = 0,
    ignoreMeshComponents: MeshComponent[] = []
  ): RaycastResultEx2 {
    const collectedSgComponents = flattenHierarchy(this, false);
    const meshComponents: MeshComponent[] = [];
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
        selectedRaymarchingComponent = undefined;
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
        selectedMeshComponent = undefined;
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
          selectedRaymarchingComponent,
        },
      };
    }
    return {
      result: false,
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
    // Nothing this node derives has changed since the last logicForce. Most nodes of a large scene are
    // static, and this check avoids the entity and mesh lookups of logicForce for them.
    if (
      this.__settledWorldMatrixVersion === this.__worldMatrixVersion &&
      this.__isWorldMatrixUpToDate &&
      !this.__hasGizmos &&
      this.__settledComponentCreationCount === this.__engine.componentRepository._componentCreationCount
    ) {
      return;
    }
    if (this.__lastTransformComponentsUpdateCount === TransformComponent.getUpdateCount(this.__engine)) {
      return;
    }

    this.logicForce();

    // const meshComponent = this.entity.tryToGetMesh();
    // if (meshComponent != null) {
    //   const mesh = meshComponent.mesh;
    //   if (mesh != null) {
    //     const primitiveNum = mesh.getPrimitiveNumber();
    //     for (let i = 0; i < primitiveNum; i++) {
    //       const primitive = mesh.getPrimitiveAt(i);
    //       if (primitive.positionAccessorVersion !== this.__latestPrimitivePositionAccessorVersion) {
    //         this.setWorldAABBDirtyParentRecursively();
    //         this.__latestPrimitivePositionAccessorVersion = primitive.positionAccessorVersion!;
    //         break;
    //       }
    //     }
    //   }
    // }

    this.__lastTransformComponentsUpdateCount = TransformComponent.getUpdateCount(this.__engine);
  }

  logicForce() {
    this.matrixInner;
    // `normalMatrix` is a GPU instance data member, so it must be up to date before the instance
    // data buffer is uploaded. Only drawable entities need it; skipping bones and group nodes
    // avoids an inverse-transpose per skeleton node.
    if (this.entity.tryToGetMesh() != null) {
      this.normalMatrixInner;
    }
    this.__updateGizmos();
    this.__settledWorldMatrixVersion = this.__worldMatrixVersion;
    this.__settledComponentCreationCount = this.__engine.componentRepository._componentCreationCount;
  }

  /**
   * Updates all active gizmos for this scene graph node.
   */
  private __updateGizmos() {
    if (!this.__hasGizmos) {
      return;
    }
    if (Is.exist(this.__aabbGizmo) && this.__aabbGizmo.isSetup && this.__aabbGizmo.isVisible) {
      this.__aabbGizmo._update();
    }
    if (Is.exist(this.__locatorGizmo) && this.__locatorGizmo.isSetup && this.__locatorGizmo.isVisible) {
      this.__locatorGizmo._update();
    }
    this.__updateTransformGizmos();
    if (Is.exist(this.__jointGizmo) && this.__jointGizmo.isSetup && this.__jointGizmo.isVisible) {
      this.__jointGizmo._update();
    }
  }

  /**
   * Updates the translation, rotation and scale gizmos.
   * Their size depends on the camera, so this is also called when only the camera changed.
   */
  private __updateTransformGizmos() {
    if (Is.exist(this.__translationGizmo) && this.__translationGizmo.isSetup && this.__translationGizmo.isVisible) {
      this.__translationGizmo._update();
    }
    if (Is.exist(this.__rotationGizmo) && this.__rotationGizmo.isSetup && this.__rotationGizmo.isVisible) {
      this.__rotationGizmo._update();
    }
    if (Is.exist(this.__scaleGizmo) && this.__scaleGizmo.isSetup && this.__scaleGizmo.isVisible) {
      this.__scaleGizmo._update();
    }
  }

  /**
   * Checks whether any transform gizmo is set up and visible on this node.
   * @returns True if at least one of the translation/rotation/scale gizmos is visible
   */
  private __hasVisibleTransformGizmo(): boolean {
    return (
      (Is.exist(this.__translationGizmo) && this.__translationGizmo.isSetup && this.__translationGizmo.isVisible) ||
      (Is.exist(this.__rotationGizmo) && this.__rotationGizmo.isSetup && this.__rotationGizmo.isVisible) ||
      (Is.exist(this.__scaleGizmo) && this.__scaleGizmo.isSetup && this.__scaleGizmo.isVisible)
    );
  }

  /**
   * Registers this node as an owner of a visible transform gizmo so that the
   * gizmos can be rescaled when only the camera changed.
   */
  private __registerTransformGizmoOwner(): void {
    const engineUid = this.__engine.objectUID;
    let owners = SceneGraphComponent.__transformGizmoOwners.get(engineUid);
    if (owners == null) {
      owners = new Set();
      SceneGraphComponent.__transformGizmoOwners.set(engineUid, owners);
    }
    owners.add(this);
  }

  /**
   * Removes this node from the transform gizmo registry when no transform gizmo is visible.
   */
  private __unregisterTransformGizmoOwnerIfNeeded(): void {
    if (!this.__hasVisibleTransformGizmo()) {
      SceneGraphComponent.__transformGizmoOwners.get(this.__engine.objectUID)?.delete(this);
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
  static _updateTransformGizmosByCameraChange(engine: Engine): void {
    const componentSID = CameraComponent.getCurrent(engine);
    const updateCount = CameraComponent.getCurrentCameraUpdateCount(engine);
    const engineUid = engine.objectUID;

    const lastCameraState = SceneGraphComponent.__lastCameraStateMap.get(engineUid);
    if (
      lastCameraState != null &&
      lastCameraState.componentSID === componentSID &&
      lastCameraState.updateCount === updateCount
    ) {
      return;
    }
    SceneGraphComponent.__lastCameraStateMap.set(engineUid, { componentSID, updateCount });

    const owners = SceneGraphComponent.__transformGizmoOwners.get(engineUid);
    if (owners == null) {
      return;
    }
    for (const sceneGraph of owners) {
      sceneGraph.__updateTransformGizmos();
    }
  }

  /**
   * Sets the world position without updating physics simulation.
   * @param vec - The world position to set
   */
  setPositionWithoutPhysics(vec: IVector3) {
    if (Is.not.exist(this.__parent)) {
      this.entity.getTransform().localPositionWithoutPhysics = vec;
    } else {
      MutableMatrix44.invertTo(this.__parent.entity.getSceneGraph().matrixInner, SceneGraphComponent.__tmp_mat4);
      this.entity.getTransform().localPositionWithoutPhysics = SceneGraphComponent.__tmp_mat4.multiplyVector3(vec);
    }
  }

  /**
   * Sets the world position and updates physics simulation if present.
   * @param vec - The world position to set
   */
  set position(vec: IVector3) {
    this.setPositionWithoutPhysics(vec);
    this.setPositionToPhysics(vec);
  }

  /**
   * Updates the physics simulation with the new position.
   * @param vec - The world position to set in physics
   */
  setPositionToPhysics(vec: IVector3) {
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== undefined) {
      if (physicsComponent.strategy !== undefined) {
        physicsComponent.strategy.setPosition?.(vec);
      }
    }
    this.__syncDescendantPhysicsTransforms(true, false, false);
  }

  /**
   * Gets the world position of this node.
   * @returns The world position
   */
  get position(): MutableVector3 {
    return this.matrixInner.getTranslate();
  }

  /**
   * Gets the world position and stores it in the output vector.
   * @param outVec - The output vector to store the position
   * @returns The output vector containing the world position
   */
  getPositionTo(outVec: MutableVector3): MutableVector3 {
    return this.matrixInner.getTranslateTo(outVec);
  }

  /**
   * Gets the world position in rest pose.
   * @returns The world position in rest pose
   */
  get positionRest(): MutableVector3 {
    return this.matrixRestInner.getTranslate();
  }

  /**
   * Gets the world position in rest pose and stores it in the output vector.
   * @param outVec - The output vector to store the position
   * @returns The output vector containing the world position in rest pose
   */
  getPositionRestTo(outVec: MutableVector3): MutableVector3 {
    return this.matrixRestInner.getTranslateTo(outVec);
  }

  /**
   * Sets the world rotation using Euler angles and updates physics simulation if present.
   * @param vec - The Euler angles (in radians) to set
   */
  set eulerAngles(vec: IVector3) {
    if (Is.not.exist(this.__parent)) {
      this.entity.getTransform().localEulerAnglesWithoutPhysics = vec;
    } else {
      const quat = Quaternion.fromMatrix(this.__parent.entity.getSceneGraph().matrixInner);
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
  setEulerAnglesToPhysics(vec: IVector3) {
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== undefined) {
      if (physicsComponent.strategy !== undefined) {
        const strategy = physicsComponent.strategy;
        if (strategy.setEulerAngle != null) {
          strategy.setEulerAngle(vec);
        } else if (strategy.setRotation != null) {
          strategy.setRotation(Quaternion.fromMatrix(Matrix44.rotate(vec)));
        }
      }
    }
    this.__syncPhysicsTransformsAfterRotation();
  }

  /**
   * Gets the world rotation as Euler angles.
   * @returns The world rotation as Euler angles (in radians)
   */
  get eulerAngles(): Vector3 {
    return this.matrixInner.toEulerAngles();
  }

  /**
   * Sets the world rotation without updating physics simulation.
   * @param quat - The quaternion rotation to set
   */
  setRotationWithoutPhysics(quat: IQuaternion) {
    if (Is.not.exist(this.__parent)) {
      this.entity.getTransform().localRotationWithoutPhysics = quat;
    } else {
      const quatInner = this.__parent.entity.getSceneGraph().rotation;
      const invQuat = Quaternion.invert(quatInner);
      this.entity.getTransform().localRotationWithoutPhysics = Quaternion.multiply(quat, invQuat);
    }
  }

  /**
   * Sets the world rotation and updates physics simulation if present.
   * @param quat - The quaternion rotation to set
   */
  set rotation(quat: IQuaternion) {
    this.setRotationWithoutPhysics(quat);
    this.setRotationToPhysics(quat);
  }

  /**
   * Updates the physics simulation with the new rotation.
   * @param quat - The quaternion rotation to set in physics
   */
  setRotationToPhysics(quat: IQuaternion) {
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== undefined) {
      if (physicsComponent.strategy !== undefined) {
        const strategy = physicsComponent.strategy;
        if (strategy.setRotation != null) {
          strategy.setRotation(quat);
        } else if (strategy.setEulerAngle != null) {
          strategy.setEulerAngle(quat.toEulerAnglesTo(SceneGraphComponent.__tmp_euler));
        }
      }
    }
    this.__syncPhysicsTransformsAfterRotation();
  }

  private __syncPhysicsTransformsAfterRotation() {
    const strategy = this.entity.tryToGetPhysics()?.strategy;
    if (strategy?.setScale != null) {
      // Transform setters update their pose before this call, while the cached
      // world matrix is dirtied later in the logic stage. Materialize the old
      // cache first so dirty propagation is not skipped, then resolve the new scale.
      this.matrixInner;
      this.setWorldMatrixDirty();
      strategy.setScale(this._getPhysicsWorldScale(this.matrixInner));
    }
    this.__syncDescendantPhysicsTransforms(true, true, true);
  }

  /**
   * Updates the cached world rotation if it is dirty.
   * This avoids repeated recursive traversal across the hierarchy.
   */
  private __getWorldRotationInner(): MutableQuaternion {
    const localRotation = this.entity.getTransform().localRotationInner;

    if (this.__parent == null || this.toMakeWorldMatrixTheSameAsLocalMatrix) {
      if (!this.__isWorldRotationUpToDate) {
        this._worldRotation.copyComponents(localRotation);
        this.__isWorldRotationUpToDate = true;
      }
      return this._worldRotation;
    }

    if (!this.__isWorldRotationUpToDate) {
      Quaternion.multiplyTo(this.__parent.__getWorldRotationInner(), localRotation, this._worldRotation);
      this.__isWorldRotationUpToDate = true;
    }

    return this._worldRotation;
  }

  /**
   * Gets the world rotation as a quaternion.
   * @returns The world rotation quaternion
   */
  get rotation(): Quaternion {
    return this.rotationInner.clone();
  }

  get rotationInner(): Quaternion {
    if (this.__parent == null || this.toMakeWorldMatrixTheSameAsLocalMatrix) {
      return this.entity.getTransform().localRotationInner;
    }

    return this.__getWorldRotationInner();
  }

  /**
   * Gets the world rotation and stores it in the output quaternion.
   * @param outQuat - The output quaternion to store the rotation
   * @returns The output quaternion containing the world rotation
   */
  getRotationTo(outQuat: MutableQuaternion): MutableQuaternion {
    const worldRotation = this.__getWorldRotationInner();
    outQuat.setComponents(worldRotation._v[0], worldRotation._v[1], worldRotation._v[2], worldRotation._v[3]);
    return outQuat;
  }

  /**
   * Gets the world rotation in rest pose.
   * @returns The world rotation quaternion in rest pose
   */
  get rotationRest(): Quaternion {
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
  getRotationRest(endFn: (sg: SceneGraphComponent) => boolean): Quaternion {
    const parent = this.parent;
    if (parent != null && !endFn(this)) {
      return Quaternion.multiply(parent.getRotationRest(endFn), this.entity.getTransform().localRotationRestInner);
    }
    return Quaternion.identity();

    // return this.entity.getTransform().localRotationRestInner;
  }

  /**
   * Sets the world scale and updates physics simulation if present.
   * @param vec - The scale vector to set
   */
  set scale(vec: IVector3) {
    if (Is.not.exist(this.__parent)) {
      this.entity.getTransform().localScaleWithoutPhysics = vec;
    } else {
      const mat = this.__parent.entity.getSceneGraph().matrix;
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
  setScaleToPhysics(vec: IVector3) {
    const physicsComponent = this.entity.tryToGetPhysics();
    if (physicsComponent !== undefined) {
      if (physicsComponent.strategy !== undefined) {
        physicsComponent.strategy.setScale?.(vec);
      }
    }
    this.__syncDescendantPhysicsTransforms(true, true, true);
  }

  /**
   * Gets the world scale of this node.
   * @returns The world scale vector
   */
  get scale(): MutableVector3 {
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
  _getPhysicsWorldScale(matrix: IMatrix44 = this.matrixInner): IVector3 {
    const rotation = this.getQuaternionRecursivelyTo(SceneGraphComponent.__tmp_quat_2);
    const axisX = rotation.transformVector3To(SceneGraphComponent.__axisX, SceneGraphComponent.__tmp_vec3_0);
    const axisY = rotation.transformVector3To(SceneGraphComponent.__axisY, SceneGraphComponent.__tmp_vec3_1);
    const axisZ = rotation.transformVector3To(SceneGraphComponent.__axisZ, SceneGraphComponent.__tmp_vec3_2);
    const scale = matrix.getScaleTo(SceneGraphComponent.__tmp_matrixScale);
    const projectionX = matrix.m00 * axisX.x + matrix.m10 * axisX.y + matrix.m20 * axisX.z;
    const projectionY = matrix.m01 * axisY.x + matrix.m11 * axisY.y + matrix.m21 * axisY.z;
    const projectionZ = matrix.m02 * axisZ.x + matrix.m12 * axisZ.y + matrix.m22 * axisZ.z;
    return SceneGraphComponent.__tmp_physicsWorldScale.setComponents(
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
  private __copyChild(child: SceneGraphComponent): ISceneGraphEntity {
    const newChild = child.entity.engine.entityRepository._shallowCopyEntityInner(child.entity) as ISceneGraphEntity;
    newChild.getSceneGraph().__parent = this;
    SceneGraphComponent.__bumpHierarchyVersion();
    return newChild;
  }

  /**
   * Performs a shallow copy from another SceneGraphComponent.
   * @param component_ - The source component to copy from
   */
  _shallowCopyFrom(component_: Component): void {
    const component = component_ as SceneGraphComponent;

    this.__parent = component.__parent;
    this.__children = [];
    SceneGraphComponent.__bumpHierarchyVersion();
    this.__physicsComponentCountInSubtree = 0;
    for (let i = 0; i < component.__children.length; i++) {
      const copyChild = this.__copyChild(component.__children[i]).getSceneGraph();
      this.__children.push(copyChild);
      this.__adjustPhysicsComponentCountInSubtree(copyChild.__physicsComponentCountInSubtree);
    }

    this.__gizmoChildren = component.__gizmoChildren.concat();
    this.__isGizmoChild = component.__isGizmoChild;
    this._worldMatrix.copyComponents(component._worldMatrix);
    this._previousWorldMatrix.copyComponents(component._previousWorldMatrix);
    this._worldMatrixRest.copyComponents(component._worldMatrixRest);
    this._normalMatrix.copyComponents(component._normalMatrix);
    this.__isWorldMatrixUpToDate = false;
    this.__isWorldMatrixRestUpToDate = false;
    this.__isNormalMatrixUpToDate = false;
    this.__isWorldRotationUpToDate = false;
    this.__worldMatrixVersion++;
    this.__worldMergedAABBWithSkeletal = component.__worldMergedAABBWithSkeletal.clone();
    this.__isWorldAABBDirty = true;
    this.__isWorldAABBDirtyWithSkeletal = true;
    this._isVisible.copyComponents(component._isVisible);
    this._isBillboard.copyComponents(component._isBillboard);
    // this.__aabbGizmo = component.__aabbGizmo;
    // this.__locatorGizmo = component.__locatorGizmo;
    // this.__translationGizmo = component.__translationGizmo;
    // this.__scaleGizmo = component.__scaleGizmo;
    this.__transformGizmoSpace = component.__transformGizmoSpace;
    this.__latestPrimitivePositionAccessorVersion = component.__latestPrimitivePositionAccessorVersion;
    this.toMakeWorldMatrixTheSameAsLocalMatrix = component.toMakeWorldMatrixTheSameAsLocalMatrix;
    this.isRootJoint = component.isRootJoint;
    this.jointIndex = component.jointIndex;
  }

  /**
   * Gets the entity which has this component.
   * @returns The entity which has this component
   */
  get entity(): ISceneGraphEntity {
    return this.__engine.entityRepository.getEntity(this.__entityUid) as unknown as ISceneGraphEntity;
  }

  /**
   * Sets the coordinate space for transformation gizmos.
   * @param space - The coordinate space ('local' or 'world')
   */
  setTransformGizmoSpace(space: 'local' | 'world') {
    this.__transformGizmoSpace = space;
    this.__translationGizmo?.setSpace(space);
    this.__rotationGizmo?.setSpace(space);
    this.__scaleGizmo?.setSpace(space);
  }

  /**
   * Destroys this component and cleans up resources.
   */
  _destroy() {
    super._destroy();
    SceneGraphComponent.__bumpHierarchyVersion();
    SceneGraphComponent.__transformGizmoOwners.get(this.__engine.objectUID)?.delete(this);
    this.__aabbGizmo?._destroy();
    this.__locatorGizmo?._destroy();
    this.__translationGizmo?._destroy();
    this.__rotationGizmo?._destroy();
    this.__scaleGizmo?._destroy();
    this.__jointGizmo?._destroy();
    // this.__entityRepository.removeEntity(this.__entityUid);
    this.parent?.removeChild(this);
    this.children.forEach(child => child.parent?.removeChild(child));
  }

  /**
   * Adds this component to an entity and extends it with SceneGraph functionality.
   * @param base - The target entity to extend
   * @param _componentClass - The component class being added (unused)
   * @returns The extended entity with SceneGraph methods
   */
  addThisComponentToEntity<EntityBase extends IEntity, SomeComponentClass extends typeof Component>(
    base: EntityBase,
    _componentClass: SomeComponentClass
  ) {
    class SceneGraphEntity extends (base.constructor as any) {
      private __sceneGraphComponent?: SceneGraphComponent;

      /**
       * Gets the scene graph component for this entity.
       * @returns The scene graph component instance
       */
      getSceneGraph(): SceneGraphComponent {
        if (this.__sceneGraphComponent === undefined) {
          this.__sceneGraphComponent = this.getComponentByComponentTID(
            WellKnownComponentTIDs.SceneGraphComponentTID
          ) as SceneGraphComponent;
        }
        return this.__sceneGraphComponent;
      }

      /**
       * Gets the parent scene graph component of this entity.
       * @returns The parent scene graph component, or undefined if this is a root entity
       */
      get parent(): SceneGraphComponent | undefined {
        return this.getSceneGraph().parent;
      }

      /**
       * Gets the world transformation matrix of this entity.
       * @returns The world transformation matrix
       */
      get matrix(): IMatrix44 {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.matrix;
      }

      /**
       * Gets the internal mutable world transformation matrix of this entity.
       * @returns The internal world transformation matrix
       */
      get matrixInner(): IMatrix44 {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.matrixInner;
      }

      /**
       * Gets the world position of this entity.
       * @returns The world position vector
       */
      get position(): MutableVector3 {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.position;
      }

      /**
       * Sets the world position of this entity.
       * @param vec - The new world position vector
       */
      set position(vec: IVector3) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.position = vec;
      }

      /**
       * Gets the rest pose world position of this entity.
       * @returns The rest pose world position vector
       */
      get positionRest(): MutableVector3 {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.positionRest;
      }

      /**
       * Gets the world scale of this entity.
       * @returns The world scale vector
       */
      get scale(): MutableVector3 {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.scale;
      }

      /**
       * Sets the world scale of this entity.
       * @param vec - The new world scale vector
       */
      set scale(vec: IVector3) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.scale = vec;
      }

      /**
       * Gets the world euler angles of this entity.
       * @returns The world euler angles vector
       */
      get eulerAngles(): Vector3 {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.eulerAngles;
      }

      /**
       * Sets the world euler angles of this entity.
       * @param vec - The new world euler angles vector
       */
      set eulerAngles(vec: IVector3) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.eulerAngles = vec;
      }

      /**
       * Gets the world rotation quaternion of this entity.
       * @returns The world rotation quaternion
       */
      get rotation(): Quaternion {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.rotation;
      }

      /**
       * Sets the world rotation quaternion of this entity.
       * @param quat - The new world rotation quaternion
       */
      set rotation(quat: IQuaternion) {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.rotation = quat;
      }

      /**
       * Gets the rest pose world rotation quaternion of this entity.
       * @returns The rest pose world rotation quaternion
       */
      get rotationRest(): Quaternion {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.rotationRest;
      }

      /**
       * Adds a child scene graph component to this entity.
       * @param sg - The scene graph component to add as a child
       * @param keepPoseInWorldSpace - Whether to keep the child's world pose
       */
      addChild(sg: SceneGraphComponent, keepPoseInWorldSpace = false): void {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.addChild(sg, keepPoseInWorldSpace);
      }

      /**
       * Gets all child scene graph components of this entity.
       * @returns An array of child scene graph components
       */
      get children(): SceneGraphComponent[] {
        const sceneGraph = this.getSceneGraph();
        return sceneGraph.children;
      }

      /**
       * Removes a child scene graph component from this entity.
       * @param sg - The scene graph component to remove from children
       */
      removeChild(sg: SceneGraphComponent): void {
        const sceneGraph = this.getSceneGraph();
        sceneGraph.removeChild(sg);
      }
    }
    applyMixins(base, SceneGraphEntity);
    return base as unknown as ComponentToComponentMethods<SomeComponentClass> & EntityBase;
  }

  /**
   * Cleans up static resources associated with the specified engine.
   * @param engine - The engine instance to clean up resources for
   * @internal
   */
  static _cleanupForEngine(engine: Engine): void {
    SceneGraphComponent.__updateCountMap.delete(engine);
    SceneGraphComponent.__transformGizmoOwners.delete(engine.objectUID);
    SceneGraphComponent.__lastCameraStateMap.delete(engine.objectUID);
  }
}
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: 'worldMatrix',
  dataClassType: MutableMatrix44,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Mat4,
  componentType: ComponentType.Float,
  initValues: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
});
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: 'normalMatrix',
  dataClassType: MutableMatrix33,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Mat3,
  componentType: ComponentType.Float,
  initValues: [1, 0, 0, 0, 1, 0, 0, 0, 1],
});
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: 'isVisible',
  dataClassType: MutableScalar,
  shaderType: ShaderType.VertexShader,
  compositionType: CompositionType.Scalar,
  componentType: ComponentType.Float,
  initValues: [1],
  convertToBool: true,
});
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: 'isBillboard',
  dataClassType: MutableScalar,
  shaderType: ShaderType.VertexShader,
  compositionType: CompositionType.Scalar,
  componentType: ComponentType.Float,
  initValues: [0],
  convertToBool: true,
});
// Registered last so that the layout of the other members does not change.
SceneGraphComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: 'previousWorldMatrix',
  dataClassType: MutableMatrix44,
  shaderType: ShaderType.VertexShader,
  compositionType: CompositionType.Mat4,
  componentType: ComponentType.Float,
  initValues: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
});
