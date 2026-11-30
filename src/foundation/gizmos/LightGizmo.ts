import type { ObjectUID } from '../../types/CommonTypes';
import { createMeshEntity } from '../components/MeshRenderer/createMeshEntity';
import { createGroupEntity } from '../components/SceneGraph/createGroupEntity';
import { LightType, type LightTypeEnum } from '../definitions/LightType';
import { PrimitiveMode } from '../definitions/PrimitiveMode';
import { VertexAttribute } from '../definitions/VertexAttribute';
import { Mesh } from '../geometry/Mesh';
import { Primitive } from '../geometry/Primitive';
import type { IMeshEntity } from '../helpers/EntityHelper';
import { Vector3 } from '../math/Vector3';
import type { Engine } from '../system/Engine';
import { Gizmo } from './Gizmo';

/** Meshes shared by every light gizmo of an engine. */
interface LightGizmoMeshes {
  /** Arrow pointing along the local -Z axis (directional lights). */
  directional: Mesh;
  /** Wireframe sphere of `LightGizmo.__pointRadius` (point and ambient lights). */
  point: Mesh;
  /** Unit cone with height 1 along -Z and radius 1, scaled by tan(cone angle) (spot lights). */
  cone: Mesh;
}

/**
 * Gizmo that shows the position and orientation of a light.
 *
 * The shape follows the light type: an arrow for directional lights, a wireframe sphere for
 * point (and ambient) lights, and a cone for spot lights whose half angle follows the light's
 * inner/outer cone angles. The gizmo keeps a constant on-screen size, so its world size follows
 * the camera's focus distance.
 *
 * A light type change swaps the main shape's mesh. MeshComponent.setMesh marks the renderer for
 * the Load stage and the Engine keeps that stage running until the renderer is loaded, so the
 * new mesh gets its GPU vertex data even while the scene is otherwise static.
 */
export class LightGizmo extends Gizmo {
  private static __length = 1;
  /** Radius of the point light sphere in gizmo space. */
  private static __pointRadius = 0.2;
  /** Segments per circle of the point light sphere and of the spot cone base. */
  private static __circleSegments = 32;
  /** Number of lines drawn from the spot cone apex to its base circle. */
  private static __coneRadialLines = 8;
  /** Largest half angle used for the spot cone, kept below 90 degrees so that tan() stays finite. */
  private static __maxConeAngle = Math.PI / 2 - 0.01;
  /** Gizmo size as a fraction of the viewport height (unit gizmo length). */
  private static __screenSpaceRatio = 0.12;
  /** Meshes shared by every light gizmo of the same engine. */
  private static __meshesMap: Map<ObjectUID, LightGizmoMeshes> = new Map();

  private __meshes?: LightGizmoMeshes;
  /** Mesh entity whose mesh is swapped when the light type changes. */
  private __mainEntity?: IMeshEntity;
  /** Mesh entity that shows the inner cone of a spot light. */
  private __innerConeEntity?: IMeshEntity;
  /** Light type the main shape's mesh was built for. */
  private __lightType?: LightTypeEnum;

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
   * The unit gizmo length is projected to this fraction of the viewport height.
   * @param val - The ratio of the viewport height (for example, 0.12 for 12%)
   */
  set screenSpaceRatio(val: number) {
    LightGizmo.__screenSpaceRatio = val;
  }

  /**
   * Gets the gizmo size as a fraction of the viewport height.
   * @returns The ratio of the viewport height occupied by the unit gizmo length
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
   * Creates a group entity with one mesh entity for the light shape and one for the
   * inner cone of a spot light, and attaches it to the target entity.
   * @internal
   */
  _setup(): void {
    if (this.__toSkipSetup()) {
      return;
    }

    this.__topEntity = createGroupEntity(this.__engine);
    this.__topEntity.tryToSetUniqueName(`LightGizmo_of_${this.__target.uniqueName}`, true);
    this.__topEntity.getSceneGraph()!.toMakeWorldMatrixTheSameAsLocalMatrix = true;
    this.__target.getSceneGraph()._addGizmoChild(this.__topEntity.getSceneGraph()!);

    this.__meshes = LightGizmo.__getMeshes(this.__engine);
    this.__mainEntity = this.__createVisualEntity('main');
    // The inner cone always draws the same mesh; only its scale and visibility change.
    this.__innerConeEntity = this.__createVisualEntity('innerCone', this.__meshes.cone);

    this.setGizmoTag();
    this.__topEntity.tryToSetTag({ tag: 'Gizmo', value: 'Light' });

    this._update();
  }

  /**
   * Updates the transform properties (position, rotation, scale) of the gizmo to match the target entity.
   * The gizmo's position is set to either the target's position or the center of its bounding box.
   * Its scale is derived from the camera so that the gizmo keeps a constant on-screen size and
   * therefore follows the camera's focus distance instead of being fixed in world units.
   * @internal
   */
  _update(): void {
    if (this.__topEntity == null || this.__mainEntity == null) {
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

    const scale = Gizmo.__calcScreenSpaceScale(this.__engine, worldPosition, LightGizmo.__screenSpaceRatio);
    transform.localScale = Vector3.fromCopy3(scale, scale, scale);

    this.__updateShape();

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
    this.__meshes = undefined;
    this.__mainEntity = undefined;
    this.__innerConeEntity = undefined;
    this.__lightType = undefined;
  }

  ///
  ///
  /// Private Members
  ///
  ///

  /**
   * Creates a mesh entity as a child of the top entity.
   * @param name - Name of the shape, used in the entity's unique name
   * @param mesh - The mesh to assign, or undefined when the mesh is assigned later
   */
  private __createVisualEntity(name: string, mesh?: Mesh): IMeshEntity {
    const entity = createMeshEntity(this.__engine);
    entity.tryToSetUniqueName(`LightGizmo_${name}_of_${this.__target.uniqueName}`, true);
    if (mesh != null) {
      entity.getMesh().setMesh(mesh);
    }
    this.__topEntity!.getSceneGraph()!.addChild(entity.getSceneGraph()!);
    return entity;
  }

  /**
   * Applies the mesh and the cone scales that fit the current light type.
   */
  private __updateShape(): void {
    const light = this.__target.tryToGetLight();
    const lightType = light?.type ?? LightType.Directional;

    if (lightType !== this.__lightType) {
      this.__lightType = lightType;
      this.__mainEntity!.getMesh().setMesh(LightGizmo.__meshForType(this.__meshes!, lightType));
    }

    if (lightType !== LightType.Spot || light == null) {
      this.__setShapeRadius(this.__mainEntity, 1);
      this.__setShapeRadius(this.__innerConeEntity, 0);
      this.__setEntityVisible(this.__innerConeEntity, false);
      return;
    }

    this.__setShapeRadius(this.__mainEntity, LightGizmo.__calcConeRadius(light.outerConeAngle));
    const innerConeRadius = LightGizmo.__calcConeRadius(light.innerConeAngle);
    this.__setShapeRadius(this.__innerConeEntity, innerConeRadius);
    // innerConeAngle = 0 disables the inner cone, so there is nothing to show.
    this.__setEntityVisible(this.__innerConeEntity, innerConeRadius > 0);
  }

  /**
   * Scales a cone-shaped entity radially. The z axis keeps the unit height of the cone.
   * A zero radius is clamped to a tiny positive value so that the world matrix stays invertible.
   * @param entity - The mesh entity to scale
   * @param radius - Radius of the cone base in gizmo space
   */
  private __setShapeRadius(entity: IMeshEntity | undefined, radius: number): void {
    if (entity == null) {
      return;
    }
    const scale = Math.max(radius, 1e-4);
    entity.getTransform()!.localScale = Vector3.fromCopy3(scale, scale, 1);
  }

  /**
   * Shows or hides a shape entity. The state is compared first because setting the visibility
   * bumps the scene graph update count.
   * @param entity - The mesh entity to toggle
   * @param visible - True to show the entity
   */
  private __setEntityVisible(entity: IMeshEntity | undefined, visible: boolean): void {
    const sceneGraph = entity?.getSceneGraph();
    if (sceneGraph == null) {
      return;
    }
    if (sceneGraph.isVisible !== visible) {
      sceneGraph.setVisibilityRecursively(visible);
    }
  }

  ///
  ///
  /// Private Static Members
  ///
  ///

  /**
   * Returns the shared meshes of an engine, creating them on first use.
   * @param engine - The engine that owns the meshes
   */
  private static __getMeshes(engine: Engine): LightGizmoMeshes {
    const engineUID = engine.objectUID;
    let meshes = LightGizmo.__meshesMap.get(engineUID);
    if (meshes == null) {
      const directional = new Mesh(engine);
      directional.addPrimitive(LightGizmo.__generateDirectionalPrimitive(engine));
      const point = new Mesh(engine);
      point.addPrimitive(LightGizmo.__generatePointPrimitive(engine));
      const cone = new Mesh(engine);
      cone.addPrimitive(LightGizmo.__generateConePrimitive(engine));
      meshes = { directional, point, cone };
      LightGizmo.__meshesMap.set(engineUID, meshes);
    }
    return meshes;
  }

  /**
   * Returns the mesh of the main shape for a light type.
   * @param meshes - The shared meshes of the engine
   * @param lightType - The light type to draw
   */
  private static __meshForType(meshes: LightGizmoMeshes, lightType: LightTypeEnum): Mesh {
    if (lightType === LightType.Directional) {
      return meshes.directional;
    }
    if (lightType === LightType.Spot) {
      return meshes.cone;
    }
    // Point and Ambient lights have no direction, so they are marked with a sphere.
    return meshes.point;
  }

  /**
   * Converts a cone half angle to the base radius of a unit-height cone.
   * @param angle - The half angle in radian
   * @returns The base radius, or 0 for a non-positive or invalid angle
   */
  private static __calcConeRadius(angle: number): number {
    if (!Number.isFinite(angle) || angle <= 0) {
      return 0;
    }
    return Math.tan(Math.min(angle, LightGizmo.__maxConeAngle));
  }

  /**
   * Creates a line primitive from raw position data.
   * @param engine - The engine that owns the primitive
   * @param positions - The vertex positions as xyz triples
   */
  private static __createLinePrimitive(engine: Engine, positions: number[]): Primitive {
    return Primitive.createPrimitive(engine, {
      attributeSemantics: [VertexAttribute.Position.XYZ],
      attributes: [new Float32Array(positions)],
      primitiveMode: PrimitiveMode.Lines,
    });
  }

  /**
   * Generates the directional light shape: a line with an arrow pointing along the local -Z axis.
   * @param engine - The engine that owns the primitive
   */
  private static __generateDirectionalPrimitive(engine: Engine): Primitive {
    const length = LightGizmo.__length;
    const positions = [
      // Z axis
      0,
      0,
      0,
      0,
      0,
      -length,

      // Arrow
      0,
      0,
      -length,
      -0.1,
      0,
      -length + 0.2,

      // Arrow end
      -0.1,
      0,
      -length + 0.2,
      0,
      0,
      -length + 0.2,
    ];
    return LightGizmo.__createLinePrimitive(engine, positions);
  }

  /**
   * Generates the point light shape: three great circles of a wireframe sphere.
   * @param engine - The engine that owns the primitive
   */
  private static __generatePointPrimitive(engine: Engine): Primitive {
    const radius = LightGizmo.__pointRadius;
    const segments = LightGizmo.__circleSegments;
    const positions: number[] = [];

    const addCircle = (plane: 'xy' | 'yz' | 'zx') => {
      for (let i = 0; i < segments; i++) {
        const angle0 = (i / segments) * Math.PI * 2;
        const angle1 = ((i + 1) / segments) * Math.PI * 2;
        const c0 = Math.cos(angle0) * radius;
        const s0 = Math.sin(angle0) * radius;
        const c1 = Math.cos(angle1) * radius;
        const s1 = Math.sin(angle1) * radius;
        if (plane === 'xy') {
          positions.push(c0, s0, 0, c1, s1, 0);
        } else if (plane === 'yz') {
          positions.push(0, c0, s0, 0, c1, s1);
        } else {
          positions.push(c0, 0, s0, c1, 0, s1);
        }
      }
    };

    addCircle('xy');
    addCircle('yz');
    addCircle('zx');
    return LightGizmo.__createLinePrimitive(engine, positions);
  }

  /**
   * Generates the spot light shape: a unit cone (height 1 along -Z, base radius 1).
   * The entity that draws it scales the base by tan(half angle).
   * @param engine - The engine that owns the primitive
   */
  private static __generateConePrimitive(engine: Engine): Primitive {
    const segments = LightGizmo.__circleSegments;
    const positions: number[] = [];

    // Base circle
    for (let i = 0; i < segments; i++) {
      const angle0 = (i / segments) * Math.PI * 2;
      const angle1 = ((i + 1) / segments) * Math.PI * 2;
      positions.push(Math.cos(angle0), Math.sin(angle0), -1, Math.cos(angle1), Math.sin(angle1), -1);
    }

    // Lines from the apex to the base circle
    for (let i = 0; i < LightGizmo.__coneRadialLines; i++) {
      const angle = (i / LightGizmo.__coneRadialLines) * Math.PI * 2;
      positions.push(0, 0, 0, Math.cos(angle), Math.sin(angle), -1);
    }

    return LightGizmo.__createLinePrimitive(engine, positions);
  }
}
