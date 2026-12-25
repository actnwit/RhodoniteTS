import type { ObjectUID } from '../../types/CommonTypes';
import { createMeshEntity } from '../components/MeshRenderer/createMeshEntity';
import { createGroupEntity } from '../components/SceneGraph/createGroupEntity';
import type { SceneGraphComponent } from '../components/SceneGraph/SceneGraphComponent';
import { Mesh } from '../geometry/Mesh';
import { Primitive } from '../geometry/Primitive';
import { Joint } from '../geometry/shapes/Joint';
import type { IMeshEntity, ISceneGraphEntity } from '../helpers/EntityHelper';
import { MutableQuaternion } from '../math/MutableQuaternion';
import { MutableVector3 } from '../math/MutableVector3';
import { Quaternion } from '../math/Quaternion';
import { Vector3 } from '../math/Vector3';
import { Is } from '../misc/Is';
import { Gizmo } from './Gizmo';

type JointVisual = {
  parent: SceneGraphComponent;
  child: SceneGraphComponent;
  entity: IMeshEntity;
  localPosition: MutableVector3;
  localScale: MutableVector3;
  localRotation: MutableQuaternion;
};

/**
 * JointGizmo renders skeleton joints and their connections for debugging purposes.
 * Each joint pair is visualized using the Joint primitive to highlight skeletal hierarchies.
 * Uses instanced rendering for efficient drawing of multiple joints.
 */
export class JointGizmo extends Gizmo {
  declare protected __topEntity?: ISceneGraphEntity;

  private __jointVisuals: JointVisual[] = [];

  /** Shared mesh per Engine for instanced rendering */
  private static __sharedMeshMap: Map<ObjectUID, Mesh> = new Map();

  private static readonly __unitY = Vector3.fromCopyArray3([0, 1, 0]);
  private static readonly __origin = Vector3.fromCopyArray3([0, 0, 0]);
  private static readonly __tmpJointPosition = MutableVector3.zero();
  private static readonly __tmpParentPosition = MutableVector3.zero();
  private static readonly __tmpDirection = MutableVector3.zero();
  private static readonly __tmpScale = MutableVector3.one();
  private static readonly __tmpQuaternion = MutableQuaternion.identity();

  get isSetup(): boolean {
    return Is.exist(this.__topEntity);
  }

  _setup(): void {
    if (this.__toSkipSetup()) {
      return;
    }

    const targetSceneGraph = this.__target.getSceneGraph();
    if (!targetSceneGraph) {
      return;
    }

    this.__topEntity = createGroupEntity(this.__engine);
    this.__topEntity.tryToSetUniqueName(`JointGizmo_of_${this.__target.uniqueName}`, true);
    this.__topEntity.getSceneGraph()!.toMakeWorldMatrixTheSameAsLocalMatrix = true;
    targetSceneGraph._addGizmoChild(this.__topEntity.getSceneGraph()!);

    const jointPairs = this.__collectJointPairs(targetSceneGraph);
    if (jointPairs.length === 0) {
      return;
    }

    // Get or create shared mesh for instanced rendering (per Engine)
    const sharedMesh = JointGizmo.__getOrCreateSharedMesh(this.__engine);

    for (const pair of jointPairs) {
      const visual = this.__createJointVisual(pair.parent, pair.child, sharedMesh);
      if (visual) {
        this.__jointVisuals.push(visual);
      }
    }

    this.setGizmoTag();
    this.__topEntity.tryToSetTag({ tag: 'Gizmo', value: 'Joint' });
    this._update();
  }

  _update(): void {
    if (!Is.exist(this.__topEntity) || this.__jointVisuals.length === 0) {
      return;
    }

    for (const visual of this.__jointVisuals) {
      const parent = visual.parent;
      const child = visual.child;
      if (!child.isJoint() || !parent.isJoint()) {
        visual.entity.getSceneGraph()!.isVisible = false;
        continue;
      }

      const childPos = child.getPositionTo(JointGizmo.__tmpJointPosition);
      const parentPos = parent.getPositionTo(JointGizmo.__tmpParentPosition);
      const direction = JointGizmo.__tmpDirection.copyComponents(parentPos).subtract(childPos);
      const length = direction.length();
      if (length < Number.EPSILON) {
        visual.entity.getSceneGraph()!.isVisible = false;
        continue;
      }
      visual.entity.getSceneGraph()!.isVisible = true;

      direction.divide(length);
      Quaternion.fromToRotationTo(JointGizmo.__unitY, direction, JointGizmo.__tmpQuaternion);

      const width = Math.max(length * 0.15, 0.002);
      const scale = JointGizmo.__tmpScale.setComponents(width, length, width);

      const transform = visual.entity.getTransform()!;
      const position = visual.localPosition.copyComponents(childPos);
      const rotation = visual.localRotation.copyComponents(JointGizmo.__tmpQuaternion);
      const scaled = visual.localScale.copyComponents(scale);
      transform.localPosition = position;
      transform.localRotation = rotation;
      transform.localScale = scaled;
    }
  }

  _destroy(): void {
    this.__destroyTopEntity();
    this.__jointVisuals = [];
  }

  private __collectJointPairs(
    sceneGraph: SceneGraphComponent
  ): Array<{ parent: SceneGraphComponent; child: SceneGraphComponent }> {
    const pairs: Array<{ parent: SceneGraphComponent; child: SceneGraphComponent }> = [];

    if (!sceneGraph.isJoint()) {
      return pairs;
    }

    for (const child of sceneGraph.children) {
      if (child.isJoint()) {
        pairs.push({ parent: sceneGraph, child });
      }
    }

    return pairs;
  }

  /**
   * Gets existing shared mesh for the engine or creates a new one.
   * This enables instanced rendering by sharing the same mesh across all JointGizmo instances.
   */
  private static __getOrCreateSharedMesh(engine: import('../system/Engine').Engine): Mesh {
    const engineUID = engine.objectUID;
    let sharedMesh = JointGizmo.__sharedMeshMap.get(engineUID);
    if (!sharedMesh) {
      sharedMesh = new Mesh(engine);
      const primitive = new Joint(engine);
      primitive.generate({});
      primitive.setWorldPositions(JointGizmo.__origin, JointGizmo.__unitY, 1);
      primitive.setRenderQueue(Primitive.maxRenderQueue);
      sharedMesh.addPrimitive(primitive);
      JointGizmo.__sharedMeshMap.set(engineUID, sharedMesh);
    }
    return sharedMesh;
  }

  private __createJointVisual(
    parent: SceneGraphComponent,
    child: SceneGraphComponent,
    sharedMesh: Mesh
  ): JointVisual | undefined {
    if (!Is.exist(this.__topEntity)) {
      return undefined;
    }

    const meshEntity = createMeshEntity(this.__engine);
    meshEntity.tryToSetUniqueName(`JointGizmo_segment_${parent.entity.uniqueName}_${child.entity.uniqueName}`, true);
    meshEntity.getSceneGraph()!.toMakeWorldMatrixTheSameAsLocalMatrix = true;

    const meshComponent = meshEntity.getMesh();
    // Use shared mesh for instanced rendering
    meshComponent.setMesh(sharedMesh);

    // Set 'Gizmo: Joint' tag to prevent being added to BasicGizmos RenderPass
    // (which would cause double rendering with JointAndColliderGizmos RenderPass)
    meshEntity.tryToSetTag({ tag: 'Gizmo', value: 'Joint' });

    this.__topEntity.getSceneGraph()!.addChild(meshEntity.getSceneGraph());

    return {
      entity: meshEntity,
      parent,
      child,
      localPosition: MutableVector3.zero(),
      localScale: MutableVector3.one(),
      localRotation: MutableQuaternion.identity(),
    };
  }
}
