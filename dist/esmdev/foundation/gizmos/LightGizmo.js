// src/foundation/gizmos/LightGizmo.ts
import { createMeshEntity } from "../components/MeshRenderer/createMeshEntity.js";
import { createGroupEntity } from "../components/SceneGraph/createGroupEntity.js";
import { LightType } from "../definitions/LightType.js";
import { PrimitiveMode } from "../definitions/PrimitiveMode.js";
import { VertexAttribute } from "../definitions/VertexAttribute.js";
import { Mesh } from "../geometry/Mesh.js";
import { Primitive } from "../geometry/Primitive.js";
import { Vector3 } from "../math/Vector3.js";
import { Gizmo } from "./Gizmo.js";
var _LightGizmo = class _LightGizmo extends Gizmo {
  ///
  ///
  /// Accessors
  ///
  ///
  /**
   * Checks whether the gizmo has been properly initialized and set up.
   * @returns True if the gizmo's top entity exists and setup is complete, false otherwise
   */
  get isSetup() {
    if (this.rm != null) {
      return true;
    }
    return false;
  }
  /**
   * Sets the gizmo size as a fraction of the viewport height.
   * The unit gizmo length is projected to this fraction of the viewport height.
   * @param val - The ratio of the viewport height (for example, 0.12 for 12%)
   */
  set screenSpaceRatio(val) {
    _LightGizmo.Sm = val;
  }
  /**
   * Gets the gizmo size as a fraction of the viewport height.
   * @returns The ratio of the viewport height occupied by the unit gizmo length
   */
  get screenSpaceRatio() {
    return _LightGizmo.Sm;
  }
  ///
  ///
  /// Friends Members
  ///
  ///
  /**
   * Initializes the gizmo entities and visual representation if not already done.
   * Creates a group entity with one mesh entity per light shape and attaches it to the target.
   * @internal
   */
  _setup() {
    if (this.tm()) {
      return;
    }
    this.rm = createGroupEntity(this.c);
    this.rm.tryToSetUniqueName(`LightGizmo_of_${this.sm.uniqueName}`, true);
    this.rm.getSceneGraph().toMakeWorldMatrixTheSameAsLocalMatrix = true;
    this.sm.getSceneGraph()._addGizmoChild(this.rm.getSceneGraph());
    const meshes = _LightGizmo.bn(this.c);
    this.Tm = this.Qm("directional", meshes.directional);
    this.Um = this.Qm("point", meshes.point);
    this.Om = this.Qm("outerCone", meshes.cone);
    this.Nm = this.Qm("innerCone", meshes.cone);
    this.setGizmoTag();
    this.rm.tryToSetTag({ tag: "Gizmo", value: "Light" });
    this._update();
  }
  /**
   * Updates the transform properties (position, rotation, scale) of the gizmo to match the target entity.
   * The gizmo's position is set to either the target's position or the center of its bounding box.
   * Its scale is derived from the camera so that the gizmo keeps a constant on-screen size and
   * therefore follows the camera's focus distance instead of being fixed in world units.
   * @internal
   */
  _update() {
    if (this.rm == null) {
      return;
    }
    const sg = this.sm.getSceneGraph();
    const aabb = sg.worldMergedAABBWithSkeletal;
    const worldPosition = aabb.isVanilla() ? sg.position : aabb.centerPoint;
    const transform = this.rm.getTransform();
    transform.localPosition = worldPosition;
    transform.localRotation = sg.rotation;
    const scale = Gizmo.Bm(this.c, worldPosition, _LightGizmo.Sm);
    transform.localScale = Vector3.fromCopy3(scale, scale, scale);
    this.cn();
    this.Am();
  }
  /**
   * Destroys the gizmo and cleans up its resources.
   * @internal
   */
  _destroy() {
    this.um();
    this.Tm = void 0;
    this.Um = void 0;
    this.Om = void 0;
    this.Nm = void 0;
  }
  ///
  ///
  /// Private Members
  ///
  ///
  /**
   * Creates a mesh entity with a fixed mesh as a child of the top entity.
   * @param name - Name of the shape, used in the entity's unique name
   * @param mesh - The mesh the entity draws
   */
  Qm(name, mesh) {
    const entity = createMeshEntity(this.c);
    entity.tryToSetUniqueName(`LightGizmo_${name}_of_${this.sm.uniqueName}`, true);
    entity.getMesh().setMesh(mesh);
    this.rm.getSceneGraph().addChild(entity.getSceneGraph());
    return entity;
  }
  /**
   * Shows the shape that fits the current light type and applies the spot cone angles.
   */
  cn() {
    var _a;
    const light = this.sm.tryToGetLight();
    const lightType = (_a = light == null ? void 0 : light.type) != null ? _a : LightType.Directional;
    const isDirectional = lightType === LightType.Directional;
    const isSpot = lightType === LightType.Spot;
    this.Pm(this.Tm, isDirectional);
    this.Pm(this.Um, !isDirectional && !isSpot);
    this.Pm(this.Om, isSpot);
    if (!isSpot || light == null) {
      this.Rm(this.Om, 1);
      this.Rm(this.Nm, 0);
      this.Pm(this.Nm, false);
      return;
    }
    this.Rm(this.Om, _LightGizmo.Zm(light.outerConeAngle));
    const innerConeRadius = _LightGizmo.Zm(light.innerConeAngle);
    this.Rm(this.Nm, innerConeRadius);
    this.Pm(this.Nm, innerConeRadius > 0);
  }
  /**
   * Scales a cone-shaped entity radially. The z axis keeps the unit height of the cone.
   * A zero radius is clamped to a tiny positive value so that the world matrix stays invertible.
   * @param entity - The mesh entity to scale
   * @param radius - Radius of the cone base in gizmo space
   */
  Rm(entity, radius) {
    if (entity == null) {
      return;
    }
    const scale = Math.max(radius, 1e-4);
    entity.getTransform().localScale = Vector3.fromCopy3(scale, scale, 1);
  }
  /**
   * Shows or hides a shape entity. The state is compared first because setting the visibility
   * bumps the scene graph update count.
   * @param entity - The mesh entity to toggle
   * @param visible - True to show the entity
   */
  Pm(entity, visible) {
    const sceneGraph = entity == null ? void 0 : entity.getSceneGraph();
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
  static bn(engine) {
    const engineUID = engine.objectUID;
    let meshes = _LightGizmo.Ym.get(engineUID);
    if (meshes == null) {
      const directional = new Mesh(engine);
      directional.addPrimitive(_LightGizmo.dn(engine));
      const point = new Mesh(engine);
      point.addPrimitive(_LightGizmo.en(engine));
      const cone = new Mesh(engine);
      cone.addPrimitive(_LightGizmo.fn(engine));
      meshes = { directional, point, cone };
      _LightGizmo.Ym.set(engineUID, meshes);
    }
    return meshes;
  }
  /**
   * Converts a cone half angle to the base radius of a unit-height cone.
   * @param angle - The half angle in radian
   * @returns The base radius, or 0 for a non-positive or invalid angle
   */
  static Zm(angle) {
    if (!Number.isFinite(angle) || angle <= 0) {
      return 0;
    }
    return Math.tan(Math.min(angle, _LightGizmo.an));
  }
  /**
   * Creates a line primitive from raw position data.
   * @param engine - The engine that owns the primitive
   * @param positions - The vertex positions as xyz triples
   */
  static Vm(engine, positions) {
    return Primitive.createPrimitive(engine, {
      attributeSemantics: [VertexAttribute.Position.XYZ],
      attributes: [new Float32Array(positions)],
      primitiveMode: PrimitiveMode.Lines
    });
  }
  /**
   * Generates the directional light shape: a line with an arrow pointing along the local -Z axis.
   * @param engine - The engine that owns the primitive
   */
  static dn(engine) {
    const length = _LightGizmo._m;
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
      -length + 0.2
    ];
    return _LightGizmo.Vm(engine, positions);
  }
  /**
   * Generates the point light shape: three great circles of a wireframe sphere.
   * @param engine - The engine that owns the primitive
   */
  static en(engine) {
    const radius = _LightGizmo.$m;
    const segments = _LightGizmo.Wm;
    const positions = [];
    const addCircle = (plane) => {
      for (let i = 0; i < segments; i++) {
        const angle0 = i / segments * Math.PI * 2;
        const angle1 = (i + 1) / segments * Math.PI * 2;
        const c0 = Math.cos(angle0) * radius;
        const s0 = Math.sin(angle0) * radius;
        const c1 = Math.cos(angle1) * radius;
        const s1 = Math.sin(angle1) * radius;
        if (plane === "xy") {
          positions.push(c0, s0, 0, c1, s1, 0);
        } else if (plane === "yz") {
          positions.push(0, c0, s0, 0, c1, s1);
        } else {
          positions.push(c0, 0, s0, c1, 0, s1);
        }
      }
    };
    addCircle("xy");
    addCircle("yz");
    addCircle("zx");
    return _LightGizmo.Vm(engine, positions);
  }
  /**
   * Generates the spot light shape: a unit cone (height 1 along -Z, base radius 1).
   * The entity that draws it scales the base by tan(half angle).
   * @param engine - The engine that owns the primitive
   */
  static fn(engine) {
    const segments = _LightGizmo.Wm;
    const positions = [];
    for (let i = 0; i < segments; i++) {
      const angle0 = i / segments * Math.PI * 2;
      const angle1 = (i + 1) / segments * Math.PI * 2;
      positions.push(Math.cos(angle0), Math.sin(angle0), -1, Math.cos(angle1), Math.sin(angle1), -1);
    }
    for (let i = 0; i < _LightGizmo.Xm; i++) {
      const angle = i / _LightGizmo.Xm * Math.PI * 2;
      positions.push(0, 0, 0, Math.cos(angle), Math.sin(angle), -1);
    }
    return _LightGizmo.Vm(engine, positions);
  }
};
_LightGizmo._m = 1;
/** Radius of the point light sphere in gizmo space. */
_LightGizmo.$m = 0.2;
/** Segments per circle of the point light sphere and of the spot cone base. */
_LightGizmo.Wm = 32;
/** Number of lines drawn from the spot cone apex to its base circle. */
_LightGizmo.Xm = 8;
/** Largest half angle used for the spot cone, kept below 90 degrees so that tan() stays finite. */
_LightGizmo.an = Math.PI / 2 - 0.01;
/** Gizmo size as a fraction of the viewport height (unit gizmo length). */
_LightGizmo.Sm = 0.12;
/** Meshes shared by every light gizmo of the same engine. */
_LightGizmo.Ym = /* @__PURE__ */ new Map();
var LightGizmo = _LightGizmo;
export {
  LightGizmo
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2l6bW9zL0xpZ2h0R2l6bW8udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgT2JqZWN0VUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgY3JlYXRlTWVzaEVudGl0eSB9IGZyb20gJy4uL2NvbXBvbmVudHMvTWVzaFJlbmRlcmVyL2NyZWF0ZU1lc2hFbnRpdHknO1xuaW1wb3J0IHsgY3JlYXRlR3JvdXBFbnRpdHkgfSBmcm9tICcuLi9jb21wb25lbnRzL1NjZW5lR3JhcGgvY3JlYXRlR3JvdXBFbnRpdHknO1xuaW1wb3J0IHsgTGlnaHRUeXBlLCB0eXBlIExpZ2h0VHlwZUVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9MaWdodFR5cGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgVmVydGV4QXR0cmlidXRlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB7IE1lc2ggfSBmcm9tICcuLi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IElNZXNoRW50aXR5IH0gZnJvbSAnLi4vaGVscGVycy9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvVmVjdG9yMyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgR2l6bW8gfSBmcm9tICcuL0dpem1vJztcblxuLyoqIE1lc2hlcyBzaGFyZWQgYnkgZXZlcnkgbGlnaHQgZ2l6bW8gb2YgYW4gZW5naW5lLiAqL1xuaW50ZXJmYWNlIExpZ2h0R2l6bW9NZXNoZXMge1xuICAvKiogQXJyb3cgcG9pbnRpbmcgYWxvbmcgdGhlIGxvY2FsIC1aIGF4aXMgKGRpcmVjdGlvbmFsIGxpZ2h0cykuICovXG4gIGRpcmVjdGlvbmFsOiBNZXNoO1xuICAvKiogV2lyZWZyYW1lIHNwaGVyZSBvZiBgTGlnaHRHaXptby5fX3BvaW50UmFkaXVzYCAocG9pbnQgYW5kIGFtYmllbnQgbGlnaHRzKS4gKi9cbiAgcG9pbnQ6IE1lc2g7XG4gIC8qKiBVbml0IGNvbmUgd2l0aCBoZWlnaHQgMSBhbG9uZyAtWiBhbmQgcmFkaXVzIDEsIHNjYWxlZCBieSB0YW4oY29uZSBhbmdsZSkgKHNwb3QgbGlnaHRzKS4gKi9cbiAgY29uZTogTWVzaDtcbn1cblxuLyoqXG4gKiBHaXptbyB0aGF0IHNob3dzIHRoZSBwb3NpdGlvbiBhbmQgb3JpZW50YXRpb24gb2YgYSBsaWdodC5cbiAqXG4gKiBUaGUgc2hhcGUgZm9sbG93cyB0aGUgbGlnaHQgdHlwZTogYW4gYXJyb3cgZm9yIGRpcmVjdGlvbmFsIGxpZ2h0cywgYSB3aXJlZnJhbWUgc3BoZXJlIGZvclxuICogcG9pbnQgKGFuZCBhbWJpZW50KSBsaWdodHMsIGFuZCBhIGNvbmUgZm9yIHNwb3QgbGlnaHRzIHdob3NlIGhhbGYgYW5nbGUgZm9sbG93cyB0aGUgbGlnaHQnc1xuICogaW5uZXIvb3V0ZXIgY29uZSBhbmdsZXMuIFRoZSBnaXptbyBrZWVwcyBhIGNvbnN0YW50IG9uLXNjcmVlbiBzaXplLCBzbyBpdHMgd29ybGQgc2l6ZSBmb2xsb3dzXG4gKiB0aGUgY2FtZXJhJ3MgZm9jdXMgZGlzdGFuY2UuXG4gKlxuICogRXZlcnkgc2hhcGUgZW50aXR5IGlzIGNyZWF0ZWQgYW5kIGdpdmVuIGl0cyBtZXNoIGR1cmluZyBzZXR1cCwgYW5kIGEgbGlnaHQgdHlwZSBjaGFuZ2Ugb25seVxuICogdG9nZ2xlcyB0aGVpciB2aXNpYmlsaXR5LiBBIG1lc2ggYXNzaWduZWQgdG8gYSBtZXNoIGVudGl0eSBhZnRlciBpdHMgTWVzaFJlbmRlcmVyQ29tcG9uZW50IGhhc1xuICogYmVlbiBwcm9jZXNzZWQgYnkgdGhlIExvYWQgc3RhZ2Ugd291bGQgbmV2ZXIgZ2V0IGl0cyBHUFUgdmVydGV4IGRhdGEgKHRoZSBMb2FkIHN0YWdlIGlzIHNraXBwZWRcbiAqIHdoaWxlIHRoZSBzY2VuZSBpcyB1bmNoYW5nZWQpLCBzbyB0aGUgbWVzaGVzIG11c3Qgbm90IGJlIHN3YXBwZWQgYXQgcnVudGltZS5cbiAqL1xuZXhwb3J0IGNsYXNzIExpZ2h0R2l6bW8gZXh0ZW5kcyBHaXptbyB7XG4gIHByaXZhdGUgc3RhdGljIF9fbGVuZ3RoID0gMTtcbiAgLyoqIFJhZGl1cyBvZiB0aGUgcG9pbnQgbGlnaHQgc3BoZXJlIGluIGdpem1vIHNwYWNlLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3BvaW50UmFkaXVzID0gMC4yO1xuICAvKiogU2VnbWVudHMgcGVyIGNpcmNsZSBvZiB0aGUgcG9pbnQgbGlnaHQgc3BoZXJlIGFuZCBvZiB0aGUgc3BvdCBjb25lIGJhc2UuICovXG4gIHByaXZhdGUgc3RhdGljIF9fY2lyY2xlU2VnbWVudHMgPSAzMjtcbiAgLyoqIE51bWJlciBvZiBsaW5lcyBkcmF3biBmcm9tIHRoZSBzcG90IGNvbmUgYXBleCB0byBpdHMgYmFzZSBjaXJjbGUuICovXG4gIHByaXZhdGUgc3RhdGljIF9fY29uZVJhZGlhbExpbmVzID0gODtcbiAgLyoqIExhcmdlc3QgaGFsZiBhbmdsZSB1c2VkIGZvciB0aGUgc3BvdCBjb25lLCBrZXB0IGJlbG93IDkwIGRlZ3JlZXMgc28gdGhhdCB0YW4oKSBzdGF5cyBmaW5pdGUuICovXG4gIHByaXZhdGUgc3RhdGljIF9fbWF4Q29uZUFuZ2xlID0gTWF0aC5QSSAvIDIgLSAwLjAxO1xuICAvKiogR2l6bW8gc2l6ZSBhcyBhIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQgKHVuaXQgZ2l6bW8gbGVuZ3RoKS4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zY3JlZW5TcGFjZVJhdGlvID0gMC4xMjtcbiAgLyoqIE1lc2hlcyBzaGFyZWQgYnkgZXZlcnkgbGlnaHQgZ2l6bW8gb2YgdGhlIHNhbWUgZW5naW5lLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX21lc2hlc01hcDogTWFwPE9iamVjdFVJRCwgTGlnaHRHaXptb01lc2hlcz4gPSBuZXcgTWFwKCk7XG5cbiAgcHJpdmF0ZSBfX2RpcmVjdGlvbmFsRW50aXR5PzogSU1lc2hFbnRpdHk7XG4gIHByaXZhdGUgX19wb2ludEVudGl0eT86IElNZXNoRW50aXR5O1xuICBwcml2YXRlIF9fb3V0ZXJDb25lRW50aXR5PzogSU1lc2hFbnRpdHk7XG4gIHByaXZhdGUgX19pbm5lckNvbmVFbnRpdHk/OiBJTWVzaEVudGl0eTtcblxuICAvLy9cbiAgLy8vXG4gIC8vLyBBY2Nlc3NvcnNcbiAgLy8vXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBDaGVja3Mgd2hldGhlciB0aGUgZ2l6bW8gaGFzIGJlZW4gcHJvcGVybHkgaW5pdGlhbGl6ZWQgYW5kIHNldCB1cC5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgZ2l6bW8ncyB0b3AgZW50aXR5IGV4aXN0cyBhbmQgc2V0dXAgaXMgY29tcGxldGUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0IGlzU2V0dXAoKTogYm9vbGVhbiB7XG4gICAgaWYgKHRoaXMuX190b3BFbnRpdHkgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBnaXptbyBzaXplIGFzIGEgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogVGhlIHVuaXQgZ2l6bW8gbGVuZ3RoIGlzIHByb2plY3RlZCB0byB0aGlzIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQuXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgcmF0aW8gb2YgdGhlIHZpZXdwb3J0IGhlaWdodCAoZm9yIGV4YW1wbGUsIDAuMTIgZm9yIDEyJSlcbiAgICovXG4gIHNldCBzY3JlZW5TcGFjZVJhdGlvKHZhbDogbnVtYmVyKSB7XG4gICAgTGlnaHRHaXptby5fX3NjcmVlblNwYWNlUmF0aW8gPSB2YWw7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZ2l6bW8gc2l6ZSBhcyBhIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQuXG4gICAqIEByZXR1cm5zIFRoZSByYXRpbyBvZiB0aGUgdmlld3BvcnQgaGVpZ2h0IG9jY3VwaWVkIGJ5IHRoZSB1bml0IGdpem1vIGxlbmd0aFxuICAgKi9cbiAgZ2V0IHNjcmVlblNwYWNlUmF0aW8oKTogbnVtYmVyIHtcbiAgICByZXR1cm4gTGlnaHRHaXptby5fX3NjcmVlblNwYWNlUmF0aW87XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBGcmllbmRzIE1lbWJlcnNcbiAgLy8vXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplcyB0aGUgZ2l6bW8gZW50aXRpZXMgYW5kIHZpc3VhbCByZXByZXNlbnRhdGlvbiBpZiBub3QgYWxyZWFkeSBkb25lLlxuICAgKiBDcmVhdGVzIGEgZ3JvdXAgZW50aXR5IHdpdGggb25lIG1lc2ggZW50aXR5IHBlciBsaWdodCBzaGFwZSBhbmQgYXR0YWNoZXMgaXQgdG8gdGhlIHRhcmdldC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfc2V0dXAoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX190b1NraXBTZXR1cCgpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5fX3RvcEVudGl0eSA9IGNyZWF0ZUdyb3VwRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuICAgIHRoaXMuX190b3BFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKGBMaWdodEdpem1vX29mXyR7dGhpcy5fX3RhcmdldC51bmlxdWVOYW1lfWAsIHRydWUpO1xuICAgIHRoaXMuX190b3BFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpIS50b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4ID0gdHJ1ZTtcbiAgICB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKS5fYWRkR2l6bW9DaGlsZCh0aGlzLl9fdG9wRW50aXR5LmdldFNjZW5lR3JhcGgoKSEpO1xuXG4gICAgY29uc3QgbWVzaGVzID0gTGlnaHRHaXptby5fX2dldE1lc2hlcyh0aGlzLl9fZW5naW5lKTtcbiAgICB0aGlzLl9fZGlyZWN0aW9uYWxFbnRpdHkgPSB0aGlzLl9fY3JlYXRlVmlzdWFsRW50aXR5KCdkaXJlY3Rpb25hbCcsIG1lc2hlcy5kaXJlY3Rpb25hbCk7XG4gICAgdGhpcy5fX3BvaW50RW50aXR5ID0gdGhpcy5fX2NyZWF0ZVZpc3VhbEVudGl0eSgncG9pbnQnLCBtZXNoZXMucG9pbnQpO1xuICAgIHRoaXMuX19vdXRlckNvbmVFbnRpdHkgPSB0aGlzLl9fY3JlYXRlVmlzdWFsRW50aXR5KCdvdXRlckNvbmUnLCBtZXNoZXMuY29uZSk7XG4gICAgdGhpcy5fX2lubmVyQ29uZUVudGl0eSA9IHRoaXMuX19jcmVhdGVWaXN1YWxFbnRpdHkoJ2lubmVyQ29uZScsIG1lc2hlcy5jb25lKTtcblxuICAgIHRoaXMuc2V0R2l6bW9UYWcoKTtcbiAgICB0aGlzLl9fdG9wRW50aXR5LnRyeVRvU2V0VGFnKHsgdGFnOiAnR2l6bW8nLCB2YWx1ZTogJ0xpZ2h0JyB9KTtcblxuICAgIHRoaXMuX3VwZGF0ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIHRyYW5zZm9ybSBwcm9wZXJ0aWVzIChwb3NpdGlvbiwgcm90YXRpb24sIHNjYWxlKSBvZiB0aGUgZ2l6bW8gdG8gbWF0Y2ggdGhlIHRhcmdldCBlbnRpdHkuXG4gICAqIFRoZSBnaXptbydzIHBvc2l0aW9uIGlzIHNldCB0byBlaXRoZXIgdGhlIHRhcmdldCdzIHBvc2l0aW9uIG9yIHRoZSBjZW50ZXIgb2YgaXRzIGJvdW5kaW5nIGJveC5cbiAgICogSXRzIHNjYWxlIGlzIGRlcml2ZWQgZnJvbSB0aGUgY2FtZXJhIHNvIHRoYXQgdGhlIGdpem1vIGtlZXBzIGEgY29uc3RhbnQgb24tc2NyZWVuIHNpemUgYW5kXG4gICAqIHRoZXJlZm9yZSBmb2xsb3dzIHRoZSBjYW1lcmEncyBmb2N1cyBkaXN0YW5jZSBpbnN0ZWFkIG9mIGJlaW5nIGZpeGVkIGluIHdvcmxkIHVuaXRzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF91cGRhdGUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX190b3BFbnRpdHkgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHNnID0gdGhpcy5fX3RhcmdldC5nZXRTY2VuZUdyYXBoKCkhO1xuICAgIGNvbnN0IGFhYmIgPSBzZy53b3JsZE1lcmdlZEFBQkJXaXRoU2tlbGV0YWw7XG4gICAgLy8gR2l6bW8gZW50aXRpZXMgYXJlIGF0dGFjaGVkIHdpdGggdG9NYWtlV29ybGRNYXRyaXhUaGVTYW1lQXNMb2NhbE1hdHJpeCA9IHRydWUsXG4gICAgLy8gc28gbG9jYWwgdmFsdWVzIGFyZSB3b3JsZCB2YWx1ZXMgaGVyZS5cbiAgICBjb25zdCB3b3JsZFBvc2l0aW9uID0gYWFiYi5pc1ZhbmlsbGEoKSA/IHNnLnBvc2l0aW9uIDogYWFiYi5jZW50ZXJQb2ludDtcbiAgICBjb25zdCB0cmFuc2Zvcm0gPSB0aGlzLl9fdG9wRW50aXR5LmdldFRyYW5zZm9ybSgpITtcbiAgICB0cmFuc2Zvcm0ubG9jYWxQb3NpdGlvbiA9IHdvcmxkUG9zaXRpb247XG4gICAgdHJhbnNmb3JtLmxvY2FsUm90YXRpb24gPSBzZy5yb3RhdGlvbjtcblxuICAgIGNvbnN0IHNjYWxlID0gR2l6bW8uX19jYWxjU2NyZWVuU3BhY2VTY2FsZSh0aGlzLl9fZW5naW5lLCB3b3JsZFBvc2l0aW9uLCBMaWdodEdpem1vLl9fc2NyZWVuU3BhY2VSYXRpbyk7XG4gICAgdHJhbnNmb3JtLmxvY2FsU2NhbGUgPSBWZWN0b3IzLmZyb21Db3B5MyhzY2FsZSwgc2NhbGUsIHNjYWxlKTtcblxuICAgIHRoaXMuX191cGRhdGVTaGFwZSgpO1xuXG4gICAgLy8gUmVmbGVjdCB0aGUgbmV3IHNjYWxlIGluIHRoZSBzYW1lIGZyYW1lLiBUaGUgUmVuZGVyIHN0YWdlIHVwbG9hZHMgdGhlIGluc3RhbmNlIGRhdGFcbiAgICAvLyBiZWZvcmUgdGhlIG1hdHJpY2VzIHdvdWxkIGJlIHJlY2FsY3VsYXRlZCBsYXppbHksIHNvIG1hdGVyaWFsaXplIHRoZW0gbm93LlxuICAgIHRoaXMuX191cGRhdGVXb3JsZE1hdHJpY2VzT2ZTdWJ0cmVlKCk7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgdGhlIGdpem1vIGFuZCBjbGVhbnMgdXAgaXRzIHJlc291cmNlcy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZGVzdHJveSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fZGVzdHJveVRvcEVudGl0eSgpO1xuICAgIHRoaXMuX19kaXJlY3Rpb25hbEVudGl0eSA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcG9pbnRFbnRpdHkgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX291dGVyQ29uZUVudGl0eSA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9faW5uZXJDb25lRW50aXR5ID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gUHJpdmF0ZSBNZW1iZXJzXG4gIC8vL1xuICAvLy9cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG1lc2ggZW50aXR5IHdpdGggYSBmaXhlZCBtZXNoIGFzIGEgY2hpbGQgb2YgdGhlIHRvcCBlbnRpdHkuXG4gICAqIEBwYXJhbSBuYW1lIC0gTmFtZSBvZiB0aGUgc2hhcGUsIHVzZWQgaW4gdGhlIGVudGl0eSdzIHVuaXF1ZSBuYW1lXG4gICAqIEBwYXJhbSBtZXNoIC0gVGhlIG1lc2ggdGhlIGVudGl0eSBkcmF3c1xuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZVZpc3VhbEVudGl0eShuYW1lOiBzdHJpbmcsIG1lc2g6IE1lc2gpOiBJTWVzaEVudGl0eSB7XG4gICAgY29uc3QgZW50aXR5ID0gY3JlYXRlTWVzaEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICBlbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKGBMaWdodEdpem1vXyR7bmFtZX1fb2ZfJHt0aGlzLl9fdGFyZ2V0LnVuaXF1ZU5hbWV9YCwgdHJ1ZSk7XG4gICAgZW50aXR5LmdldE1lc2goKS5zZXRNZXNoKG1lc2gpO1xuICAgIHRoaXMuX190b3BFbnRpdHkhLmdldFNjZW5lR3JhcGgoKSEuYWRkQ2hpbGQoZW50aXR5LmdldFNjZW5lR3JhcGgoKSEpO1xuICAgIHJldHVybiBlbnRpdHk7XG4gIH1cblxuICAvKipcbiAgICogU2hvd3MgdGhlIHNoYXBlIHRoYXQgZml0cyB0aGUgY3VycmVudCBsaWdodCB0eXBlIGFuZCBhcHBsaWVzIHRoZSBzcG90IGNvbmUgYW5nbGVzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwZGF0ZVNoYXBlKCk6IHZvaWQge1xuICAgIGNvbnN0IGxpZ2h0ID0gdGhpcy5fX3RhcmdldC50cnlUb0dldExpZ2h0KCk7XG4gICAgY29uc3QgbGlnaHRUeXBlID0gbGlnaHQ/LnR5cGUgPz8gTGlnaHRUeXBlLkRpcmVjdGlvbmFsO1xuXG4gICAgY29uc3QgaXNEaXJlY3Rpb25hbCA9IGxpZ2h0VHlwZSA9PT0gTGlnaHRUeXBlLkRpcmVjdGlvbmFsO1xuICAgIGNvbnN0IGlzU3BvdCA9IGxpZ2h0VHlwZSA9PT0gTGlnaHRUeXBlLlNwb3Q7XG5cbiAgICB0aGlzLl9fc2V0RW50aXR5VmlzaWJsZSh0aGlzLl9fZGlyZWN0aW9uYWxFbnRpdHksIGlzRGlyZWN0aW9uYWwpO1xuICAgIC8vIFBvaW50IGFuZCBBbWJpZW50IGxpZ2h0cyBoYXZlIG5vIGRpcmVjdGlvbiwgc28gdGhleSBhcmUgbWFya2VkIHdpdGggYSBzcGhlcmUuXG4gICAgdGhpcy5fX3NldEVudGl0eVZpc2libGUodGhpcy5fX3BvaW50RW50aXR5LCAhaXNEaXJlY3Rpb25hbCAmJiAhaXNTcG90KTtcbiAgICB0aGlzLl9fc2V0RW50aXR5VmlzaWJsZSh0aGlzLl9fb3V0ZXJDb25lRW50aXR5LCBpc1Nwb3QpO1xuXG4gICAgaWYgKCFpc1Nwb3QgfHwgbGlnaHQgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3NldFNoYXBlUmFkaXVzKHRoaXMuX19vdXRlckNvbmVFbnRpdHksIDEpO1xuICAgICAgdGhpcy5fX3NldFNoYXBlUmFkaXVzKHRoaXMuX19pbm5lckNvbmVFbnRpdHksIDApO1xuICAgICAgdGhpcy5fX3NldEVudGl0eVZpc2libGUodGhpcy5fX2lubmVyQ29uZUVudGl0eSwgZmFsc2UpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX19zZXRTaGFwZVJhZGl1cyh0aGlzLl9fb3V0ZXJDb25lRW50aXR5LCBMaWdodEdpem1vLl9fY2FsY0NvbmVSYWRpdXMobGlnaHQub3V0ZXJDb25lQW5nbGUpKTtcbiAgICBjb25zdCBpbm5lckNvbmVSYWRpdXMgPSBMaWdodEdpem1vLl9fY2FsY0NvbmVSYWRpdXMobGlnaHQuaW5uZXJDb25lQW5nbGUpO1xuICAgIHRoaXMuX19zZXRTaGFwZVJhZGl1cyh0aGlzLl9faW5uZXJDb25lRW50aXR5LCBpbm5lckNvbmVSYWRpdXMpO1xuICAgIC8vIGlubmVyQ29uZUFuZ2xlID0gMCBkaXNhYmxlcyB0aGUgaW5uZXIgY29uZSwgc28gdGhlcmUgaXMgbm90aGluZyB0byBzaG93LlxuICAgIHRoaXMuX19zZXRFbnRpdHlWaXNpYmxlKHRoaXMuX19pbm5lckNvbmVFbnRpdHksIGlubmVyQ29uZVJhZGl1cyA+IDApO1xuICB9XG5cbiAgLyoqXG4gICAqIFNjYWxlcyBhIGNvbmUtc2hhcGVkIGVudGl0eSByYWRpYWxseS4gVGhlIHogYXhpcyBrZWVwcyB0aGUgdW5pdCBoZWlnaHQgb2YgdGhlIGNvbmUuXG4gICAqIEEgemVybyByYWRpdXMgaXMgY2xhbXBlZCB0byBhIHRpbnkgcG9zaXRpdmUgdmFsdWUgc28gdGhhdCB0aGUgd29ybGQgbWF0cml4IHN0YXlzIGludmVydGlibGUuXG4gICAqIEBwYXJhbSBlbnRpdHkgLSBUaGUgbWVzaCBlbnRpdHkgdG8gc2NhbGVcbiAgICogQHBhcmFtIHJhZGl1cyAtIFJhZGl1cyBvZiB0aGUgY29uZSBiYXNlIGluIGdpem1vIHNwYWNlXG4gICAqL1xuICBwcml2YXRlIF9fc2V0U2hhcGVSYWRpdXMoZW50aXR5OiBJTWVzaEVudGl0eSB8IHVuZGVmaW5lZCwgcmFkaXVzOiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoZW50aXR5ID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3Qgc2NhbGUgPSBNYXRoLm1heChyYWRpdXMsIDFlLTQpO1xuICAgIGVudGl0eS5nZXRUcmFuc2Zvcm0oKSEubG9jYWxTY2FsZSA9IFZlY3RvcjMuZnJvbUNvcHkzKHNjYWxlLCBzY2FsZSwgMSk7XG4gIH1cblxuICAvKipcbiAgICogU2hvd3Mgb3IgaGlkZXMgYSBzaGFwZSBlbnRpdHkuIFRoZSBzdGF0ZSBpcyBjb21wYXJlZCBmaXJzdCBiZWNhdXNlIHNldHRpbmcgdGhlIHZpc2liaWxpdHlcbiAgICogYnVtcHMgdGhlIHNjZW5lIGdyYXBoIHVwZGF0ZSBjb3VudC5cbiAgICogQHBhcmFtIGVudGl0eSAtIFRoZSBtZXNoIGVudGl0eSB0byB0b2dnbGVcbiAgICogQHBhcmFtIHZpc2libGUgLSBUcnVlIHRvIHNob3cgdGhlIGVudGl0eVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldEVudGl0eVZpc2libGUoZW50aXR5OiBJTWVzaEVudGl0eSB8IHVuZGVmaW5lZCwgdmlzaWJsZTogYm9vbGVhbik6IHZvaWQge1xuICAgIGNvbnN0IHNjZW5lR3JhcGggPSBlbnRpdHk/LmdldFNjZW5lR3JhcGgoKTtcbiAgICBpZiAoc2NlbmVHcmFwaCA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGlmIChzY2VuZUdyYXBoLmlzVmlzaWJsZSAhPT0gdmlzaWJsZSkge1xuICAgICAgc2NlbmVHcmFwaC5zZXRWaXNpYmlsaXR5UmVjdXJzaXZlbHkodmlzaWJsZSk7XG4gICAgfVxuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gUHJpdmF0ZSBTdGF0aWMgTWVtYmVyc1xuICAvLy9cbiAgLy8vXG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIHNoYXJlZCBtZXNoZXMgb2YgYW4gZW5naW5lLCBjcmVhdGluZyB0aGVtIG9uIGZpcnN0IHVzZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgdGhhdCBvd25zIHRoZSBtZXNoZXNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0TWVzaGVzKGVuZ2luZTogRW5naW5lKTogTGlnaHRHaXptb01lc2hlcyB7XG4gICAgY29uc3QgZW5naW5lVUlEID0gZW5naW5lLm9iamVjdFVJRDtcbiAgICBsZXQgbWVzaGVzID0gTGlnaHRHaXptby5fX21lc2hlc01hcC5nZXQoZW5naW5lVUlEKTtcbiAgICBpZiAobWVzaGVzID09IG51bGwpIHtcbiAgICAgIGNvbnN0IGRpcmVjdGlvbmFsID0gbmV3IE1lc2goZW5naW5lKTtcbiAgICAgIGRpcmVjdGlvbmFsLmFkZFByaW1pdGl2ZShMaWdodEdpem1vLl9fZ2VuZXJhdGVEaXJlY3Rpb25hbFByaW1pdGl2ZShlbmdpbmUpKTtcbiAgICAgIGNvbnN0IHBvaW50ID0gbmV3IE1lc2goZW5naW5lKTtcbiAgICAgIHBvaW50LmFkZFByaW1pdGl2ZShMaWdodEdpem1vLl9fZ2VuZXJhdGVQb2ludFByaW1pdGl2ZShlbmdpbmUpKTtcbiAgICAgIGNvbnN0IGNvbmUgPSBuZXcgTWVzaChlbmdpbmUpO1xuICAgICAgY29uZS5hZGRQcmltaXRpdmUoTGlnaHRHaXptby5fX2dlbmVyYXRlQ29uZVByaW1pdGl2ZShlbmdpbmUpKTtcbiAgICAgIG1lc2hlcyA9IHsgZGlyZWN0aW9uYWwsIHBvaW50LCBjb25lIH07XG4gICAgICBMaWdodEdpem1vLl9fbWVzaGVzTWFwLnNldChlbmdpbmVVSUQsIG1lc2hlcyk7XG4gICAgfVxuICAgIHJldHVybiBtZXNoZXM7XG4gIH1cblxuICAvKipcbiAgICogQ29udmVydHMgYSBjb25lIGhhbGYgYW5nbGUgdG8gdGhlIGJhc2UgcmFkaXVzIG9mIGEgdW5pdC1oZWlnaHQgY29uZS5cbiAgICogQHBhcmFtIGFuZ2xlIC0gVGhlIGhhbGYgYW5nbGUgaW4gcmFkaWFuXG4gICAqIEByZXR1cm5zIFRoZSBiYXNlIHJhZGl1cywgb3IgMCBmb3IgYSBub24tcG9zaXRpdmUgb3IgaW52YWxpZCBhbmdsZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jYWxjQ29uZVJhZGl1cyhhbmdsZTogbnVtYmVyKTogbnVtYmVyIHtcbiAgICBpZiAoIU51bWJlci5pc0Zpbml0ZShhbmdsZSkgfHwgYW5nbGUgPD0gMCkge1xuICAgICAgcmV0dXJuIDA7XG4gICAgfVxuICAgIHJldHVybiBNYXRoLnRhbihNYXRoLm1pbihhbmdsZSwgTGlnaHRHaXptby5fX21heENvbmVBbmdsZSkpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBsaW5lIHByaW1pdGl2ZSBmcm9tIHJhdyBwb3NpdGlvbiBkYXRhLlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSB0aGF0IG93bnMgdGhlIHByaW1pdGl2ZVxuICAgKiBAcGFyYW0gcG9zaXRpb25zIC0gVGhlIHZlcnRleCBwb3NpdGlvbnMgYXMgeHl6IHRyaXBsZXNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3JlYXRlTGluZVByaW1pdGl2ZShlbmdpbmU6IEVuZ2luZSwgcG9zaXRpb25zOiBudW1iZXJbXSk6IFByaW1pdGl2ZSB7XG4gICAgcmV0dXJuIFByaW1pdGl2ZS5jcmVhdGVQcmltaXRpdmUoZW5naW5lLCB7XG4gICAgICBhdHRyaWJ1dGVTZW1hbnRpY3M6IFtWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaXSxcbiAgICAgIGF0dHJpYnV0ZXM6IFtuZXcgRmxvYXQzMkFycmF5KHBvc2l0aW9ucyldLFxuICAgICAgcHJpbWl0aXZlTW9kZTogUHJpbWl0aXZlTW9kZS5MaW5lcyxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgdGhlIGRpcmVjdGlvbmFsIGxpZ2h0IHNoYXBlOiBhIGxpbmUgd2l0aCBhbiBhcnJvdyBwb2ludGluZyBhbG9uZyB0aGUgbG9jYWwgLVogYXhpcy5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgdGhhdCBvd25zIHRoZSBwcmltaXRpdmVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2VuZXJhdGVEaXJlY3Rpb25hbFByaW1pdGl2ZShlbmdpbmU6IEVuZ2luZSk6IFByaW1pdGl2ZSB7XG4gICAgY29uc3QgbGVuZ3RoID0gTGlnaHRHaXptby5fX2xlbmd0aDtcbiAgICBjb25zdCBwb3NpdGlvbnMgPSBbXG4gICAgICAvLyBaIGF4aXNcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgLWxlbmd0aCxcblxuICAgICAgLy8gQXJyb3dcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgLWxlbmd0aCxcbiAgICAgIC0wLjEsXG4gICAgICAwLFxuICAgICAgLWxlbmd0aCArIDAuMixcblxuICAgICAgLy8gQXJyb3cgZW5kXG4gICAgICAtMC4xLFxuICAgICAgMCxcbiAgICAgIC1sZW5ndGggKyAwLjIsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIC1sZW5ndGggKyAwLjIsXG4gICAgXTtcbiAgICByZXR1cm4gTGlnaHRHaXptby5fX2NyZWF0ZUxpbmVQcmltaXRpdmUoZW5naW5lLCBwb3NpdGlvbnMpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyB0aGUgcG9pbnQgbGlnaHQgc2hhcGU6IHRocmVlIGdyZWF0IGNpcmNsZXMgb2YgYSB3aXJlZnJhbWUgc3BoZXJlLlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSB0aGF0IG93bnMgdGhlIHByaW1pdGl2ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZW5lcmF0ZVBvaW50UHJpbWl0aXZlKGVuZ2luZTogRW5naW5lKTogUHJpbWl0aXZlIHtcbiAgICBjb25zdCByYWRpdXMgPSBMaWdodEdpem1vLl9fcG9pbnRSYWRpdXM7XG4gICAgY29uc3Qgc2VnbWVudHMgPSBMaWdodEdpem1vLl9fY2lyY2xlU2VnbWVudHM7XG4gICAgY29uc3QgcG9zaXRpb25zOiBudW1iZXJbXSA9IFtdO1xuXG4gICAgY29uc3QgYWRkQ2lyY2xlID0gKHBsYW5lOiAneHknIHwgJ3l6JyB8ICd6eCcpID0+IHtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc2VnbWVudHM7IGkrKykge1xuICAgICAgICBjb25zdCBhbmdsZTAgPSAoaSAvIHNlZ21lbnRzKSAqIE1hdGguUEkgKiAyO1xuICAgICAgICBjb25zdCBhbmdsZTEgPSAoKGkgKyAxKSAvIHNlZ21lbnRzKSAqIE1hdGguUEkgKiAyO1xuICAgICAgICBjb25zdCBjMCA9IE1hdGguY29zKGFuZ2xlMCkgKiByYWRpdXM7XG4gICAgICAgIGNvbnN0IHMwID0gTWF0aC5zaW4oYW5nbGUwKSAqIHJhZGl1cztcbiAgICAgICAgY29uc3QgYzEgPSBNYXRoLmNvcyhhbmdsZTEpICogcmFkaXVzO1xuICAgICAgICBjb25zdCBzMSA9IE1hdGguc2luKGFuZ2xlMSkgKiByYWRpdXM7XG4gICAgICAgIGlmIChwbGFuZSA9PT0gJ3h5Jykge1xuICAgICAgICAgIHBvc2l0aW9ucy5wdXNoKGMwLCBzMCwgMCwgYzEsIHMxLCAwKTtcbiAgICAgICAgfSBlbHNlIGlmIChwbGFuZSA9PT0gJ3l6Jykge1xuICAgICAgICAgIHBvc2l0aW9ucy5wdXNoKDAsIGMwLCBzMCwgMCwgYzEsIHMxKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBwb3NpdGlvbnMucHVzaChjMCwgMCwgczAsIGMxLCAwLCBzMSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9O1xuXG4gICAgYWRkQ2lyY2xlKCd4eScpO1xuICAgIGFkZENpcmNsZSgneXonKTtcbiAgICBhZGRDaXJjbGUoJ3p4Jyk7XG4gICAgcmV0dXJuIExpZ2h0R2l6bW8uX19jcmVhdGVMaW5lUHJpbWl0aXZlKGVuZ2luZSwgcG9zaXRpb25zKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgdGhlIHNwb3QgbGlnaHQgc2hhcGU6IGEgdW5pdCBjb25lIChoZWlnaHQgMSBhbG9uZyAtWiwgYmFzZSByYWRpdXMgMSkuXG4gICAqIFRoZSBlbnRpdHkgdGhhdCBkcmF3cyBpdCBzY2FsZXMgdGhlIGJhc2UgYnkgdGFuKGhhbGYgYW5nbGUpLlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSB0aGF0IG93bnMgdGhlIHByaW1pdGl2ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZW5lcmF0ZUNvbmVQcmltaXRpdmUoZW5naW5lOiBFbmdpbmUpOiBQcmltaXRpdmUge1xuICAgIGNvbnN0IHNlZ21lbnRzID0gTGlnaHRHaXptby5fX2NpcmNsZVNlZ21lbnRzO1xuICAgIGNvbnN0IHBvc2l0aW9uczogbnVtYmVyW10gPSBbXTtcblxuICAgIC8vIEJhc2UgY2lyY2xlXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzZWdtZW50czsgaSsrKSB7XG4gICAgICBjb25zdCBhbmdsZTAgPSAoaSAvIHNlZ21lbnRzKSAqIE1hdGguUEkgKiAyO1xuICAgICAgY29uc3QgYW5nbGUxID0gKChpICsgMSkgLyBzZWdtZW50cykgKiBNYXRoLlBJICogMjtcbiAgICAgIHBvc2l0aW9ucy5wdXNoKE1hdGguY29zKGFuZ2xlMCksIE1hdGguc2luKGFuZ2xlMCksIC0xLCBNYXRoLmNvcyhhbmdsZTEpLCBNYXRoLnNpbihhbmdsZTEpLCAtMSk7XG4gICAgfVxuXG4gICAgLy8gTGluZXMgZnJvbSB0aGUgYXBleCB0byB0aGUgYmFzZSBjaXJjbGVcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IExpZ2h0R2l6bW8uX19jb25lUmFkaWFsTGluZXM7IGkrKykge1xuICAgICAgY29uc3QgYW5nbGUgPSAoaSAvIExpZ2h0R2l6bW8uX19jb25lUmFkaWFsTGluZXMpICogTWF0aC5QSSAqIDI7XG4gICAgICBwb3NpdGlvbnMucHVzaCgwLCAwLCAwLCBNYXRoLmNvcyhhbmdsZSksIE1hdGguc2luKGFuZ2xlKSwgLTEpO1xuICAgIH1cblxuICAgIHJldHVybiBMaWdodEdpem1vLl9fY3JlYXRlTGluZVByaW1pdGl2ZShlbmdpbmUsIHBvc2l0aW9ucyk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFDQSxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLHlCQUF5QjtBQUNsQyxTQUFTLGlCQUFxQztBQUM5QyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLFlBQVk7QUFDckIsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxlQUFlO0FBRXhCLFNBQVMsYUFBYTtBQXlCZixJQUFNLGNBQU4sTUFBTSxvQkFBbUIsTUFBTTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBOEJwQyxJQUFJLFVBQW1CO0FBQ3JCLFFBQUksS0FBS0EsTUFBZSxNQUFNO0FBQzVCLGFBQU87QUFBQSxJQUNUO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxJQUFJLGlCQUFpQixLQUFhO0FBQ2hDLGdCQUFXQyxLQUFxQjtBQUFBLEVBQ2xDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksbUJBQTJCO0FBQzdCLFdBQU8sWUFBV0E7QUFBQSxFQUNwQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSxTQUFlO0FBQ2IsUUFBSSxLQUFLQyxHQUFjLEdBQUc7QUFDeEI7QUFBQSxJQUNGO0FBRUEsU0FBS0YsS0FBYyxrQkFBa0IsS0FBS0csQ0FBUTtBQUNsRCxTQUFLSCxHQUFZLG1CQUFtQixpQkFBaUIsS0FBS0ksR0FBUyxVQUFVLElBQUksSUFBSTtBQUNyRixTQUFLSixHQUFZLGNBQWMsRUFBRyx3Q0FBd0M7QUFDMUUsU0FBS0ksR0FBUyxjQUFjLEVBQUUsZUFBZSxLQUFLSixHQUFZLGNBQWMsQ0FBRTtBQUU5RSxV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LEdBQUcsR0FBRyxLQUFLLElBQUksS0FBSyxHQUFHLEtBQUssSUFBSSxLQUFLLEdBQUcsRUFBRTtBQUFBLElBQzlEO0FBRUEsV0FBTyxZQUFXSixHQUFzQixRQUFRLFNBQVM7QUFBQSxFQUMzRDtBQUNGO0FBOVZhLFlBQ0lDLEtBQVc7QUFBQTtBQURmLFlBR0lDLEtBQWdCO0FBQUE7QUFIcEIsWUFLSUMsS0FBbUI7QUFBQTtBQUx2QixZQU9JQyxLQUFvQjtBQUFBO0FBUHhCLFlBU0lMLEtBQWlCLEtBQUssS0FBSyxJQUFJO0FBQUE7QUFUbkMsWUFXSXJCLEtBQXFCO0FBQUE7QUFYekIsWUFhSWlCLEtBQWdELG9CQUFJLElBQUk7QUFibEUsSUFBTSxhQUFOOyIsCiAgIm5hbWVzIjogWyJfX3RvcEVudGl0eSIsICJfX3NjcmVlblNwYWNlUmF0aW8iLCAiX190b1NraXBTZXR1cCIsICJfX2VuZ2luZSIsICJfX3RhcmdldCIsICJfX2dldE1lc2hlcyIsICJfX2RpcmVjdGlvbmFsRW50aXR5IiwgIl9fY3JlYXRlVmlzdWFsRW50aXR5IiwgIl9fcG9pbnRFbnRpdHkiLCAiX19vdXRlckNvbmVFbnRpdHkiLCAiX19pbm5lckNvbmVFbnRpdHkiLCAiX19jYWxjU2NyZWVuU3BhY2VTY2FsZSIsICJfX3VwZGF0ZVNoYXBlIiwgIl9fdXBkYXRlV29ybGRNYXRyaWNlc09mU3VidHJlZSIsICJfX2Rlc3Ryb3lUb3BFbnRpdHkiLCAiX19zZXRFbnRpdHlWaXNpYmxlIiwgIl9fc2V0U2hhcGVSYWRpdXMiLCAiX19jYWxjQ29uZVJhZGl1cyIsICJfX21lc2hlc01hcCIsICJfX2dlbmVyYXRlRGlyZWN0aW9uYWxQcmltaXRpdmUiLCAiX19nZW5lcmF0ZVBvaW50UHJpbWl0aXZlIiwgIl9fZ2VuZXJhdGVDb25lUHJpbWl0aXZlIiwgIl9fbWF4Q29uZUFuZ2xlIiwgIl9fY3JlYXRlTGluZVByaW1pdGl2ZSIsICJfX2xlbmd0aCIsICJfX3BvaW50UmFkaXVzIiwgIl9fY2lyY2xlU2VnbWVudHMiLCAiX19jb25lUmFkaWFsTGluZXMiXQp9Cg==
