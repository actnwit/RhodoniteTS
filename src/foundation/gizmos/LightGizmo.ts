import { createMeshEntity } from '../components/MeshRenderer/createMeshEntity';
import { PrimitiveMode } from '../definitions/PrimitiveMode';
import { VertexAttribute } from '../definitions/VertexAttribute';
import { Mesh } from '../geometry/Mesh';
import { Primitive } from '../geometry/Primitive';
import { Vector3 } from '../math/Vector3';
import type { Engine } from '../system/Engine';
import { Gizmo } from './Gizmo';

export class LightGizmo extends Gizmo {
  private static __mesh: Mesh;
  private static __length = 1;
  /** Gizmo size as a fraction of the viewport height (unit direction length). */
  private static __screenSpaceRatio = 0.12;

  ///
  ///
  /// Accessors
  ///
  ///

  /**
   * Checks whether the gizmo has been properly initialized and set up.
   * @returns True if the gizmo's top entity exists and setup is complete, false otherwise
   */
  get isSetup(): boolean {
    if (this.__topEntity != null) {
      return true;
    }
    return false;
  }

  /**
   * Sets the gizmo size as a fraction of the viewport height.
   * The unit direction length is projected to this fraction of the viewport height.
   * @param val - The ratio of the viewport height (for example, 0.12 for 12%)
   */
  set screenSpaceRatio(val: number) {
    LightGizmo.__screenSpaceRatio = val;
  }

  /**
   * Gets the gizmo size as a fraction of the viewport height.
   * @returns The ratio of the viewport height occupied by the unit direction length
   */
  get screenSpaceRatio(): number {
    return LightGizmo.__screenSpaceRatio;
  }

  ///
  ///
  /// Friends Members
  ///
  ///

  /**
   * Initializes the gizmo entities and visual representation if not already done.
   * Creates a mesh entity with a light gizmo primitive and attaches it to the target entity.
   * @internal
   */
  _setup(): void {
    if (this.__toSkipSetup()) {
      return;
    }

    this.__topEntity = createMeshEntity(this.__engine);
    this.__topEntity.tryToSetUniqueName(`LightGizmo_of_${this.__target.uniqueName}`, true);
    this.__topEntity.getSceneGraph()!.toMakeWorldMatrixTheSameAsLocalMatrix = true;
    this.__target.getSceneGraph()._addGizmoChild(this.__topEntity!.getSceneGraph());

    const meshComponent = this.__topEntity!.tryToGetMesh()!;
    LightGizmo.__mesh = new Mesh(this.__engine);
    LightGizmo.__mesh.addPrimitive(LightGizmo.__generatePrimitive(this.__engine));
    meshComponent.setMesh(LightGizmo.__mesh);

    this.setGizmoTag();
    this.__topEntity.tryToSetTag({ tag: 'Gizmo', value: 'Light' });
  }

  /**
   * Updates the transform properties (position, rotation, scale) of the gizmo to match the target entity.
   * The gizmo's position is set to either the target's position or the center of its bounding box.
   * Its scale is derived from the camera so that the gizmo keeps a constant on-screen size and
   * therefore follows the camera's focus distance instead of being fixed in world units.
   * @internal
   */
  _update(): void {
    if (this.__topEntity == null) {
      return;
    }

    const sg = this.__target.getSceneGraph()!;
    const aabb = sg.worldMergedAABBWithSkeletal;
    // Gizmo entities are attached with toMakeWorldMatrixTheSameAsLocalMatrix = true,
    // so local values are world values here.
    const worldPosition = aabb.isVanilla() ? sg.position : aabb.centerPoint;
    const transform = this.__topEntity.getTransform()!;
    transform.localPosition = worldPosition;
    transform.localRotation = sg.rotation;

    // The gizmo is not an interactive transform handle, so only the camera defines its size.
    const scale = Gizmo.__calcScreenSpaceScale(this.__engine, worldPosition, LightGizmo.__screenSpaceRatio);
    transform.localScale = Vector3.fromCopy3(scale, scale, scale);

    // Reflect the new scale in the same frame. The Render stage uploads the instance data
    // before the matrices would be recalculated lazily, so materialize them now.
    this.__updateWorldMatricesOfSubtree();
  }

  /**
   * Destroys the gizmo and cleans up its resources.
   * @internal
   */
  _destroy(): void {
    this.__destroyTopEntity();
  }

  ///
  ///
  /// Private Static Members
  ///
  ///

  /**
   * Generates the primitive geometry for the light gizmo visualization.
   * Creates a line-based representation showing a directional arrow pointing in the negative Z direction,
   * which is commonly used to represent light direction in 3D graphics.
   * @returns A primitive object containing the line geometry for the light gizmo
   * @private
   */
  private static __generatePrimitive(engine: Engine): Primitive {
    const positions = new Float32Array([
      // Z axis
      0,
      0,
      0,
      0,
      0,
      -this.__length,

      // Arrow
      0,
      0,
      -this.__length,
      -0.1,
      0,
      -this.__length + 0.2,

      // Arrow end
      -0.1,
      0,
      -this.__length + 0.2,
      0,
      0,
      -this.__length + 0.2,
    ]);

    const primitive = Primitive.createPrimitive(engine, {
      attributeSemantics: [VertexAttribute.Position.XYZ],
      attributes: [positions],
      primitiveMode: PrimitiveMode.Lines,
    });

    return primitive;
  }
}
