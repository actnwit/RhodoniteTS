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
    _LightGizmo.Rm = val;
  }
  /**
   * Gets the gizmo size as a fraction of the viewport height.
   * @returns The ratio of the viewport height occupied by the unit gizmo length
   */
  get screenSpaceRatio() {
    return _LightGizmo.Rm;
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
  _setup() {
    if (this.tm()) {
      return;
    }
    this.rm = createGroupEntity(this.c);
    this.rm.tryToSetUniqueName(`LightGizmo_of_${this.sm.uniqueName}`, true);
    this.rm.getSceneGraph().toMakeWorldMatrixTheSameAsLocalMatrix = true;
    this.sm.getSceneGraph()._addGizmoChild(this.rm.getSceneGraph());
    this.Pm = _LightGizmo.bn(this.c);
    this.Nm = this.Xm("main");
    this.Om = this.Xm("innerCone", this.Pm.cone);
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
    if (this.rm == null || this.Nm == null) {
      return;
    }
    const sg = this.sm.getSceneGraph();
    const aabb = sg.worldMergedAABBWithSkeletal;
    const worldPosition = aabb.isVanilla() ? sg.position : aabb.centerPoint;
    const transform = this.rm.getTransform();
    transform.localPosition = worldPosition;
    transform.localRotation = sg.rotation;
    const scale = Gizmo.Bm(this.c, worldPosition, _LightGizmo.Rm);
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
    this.Pm = void 0;
    this.Nm = void 0;
    this.Om = void 0;
    this.Sm = void 0;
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
  Xm(name, mesh) {
    const entity = createMeshEntity(this.c);
    entity.tryToSetUniqueName(`LightGizmo_${name}_of_${this.sm.uniqueName}`, true);
    if (mesh != null) {
      entity.getMesh().setMesh(mesh);
    }
    this.rm.getSceneGraph().addChild(entity.getSceneGraph());
    return entity;
  }
  /**
   * Applies the mesh and the cone scales that fit the current light type.
   */
  cn() {
    var _a;
    const light = this.sm.tryToGetLight();
    const lightType = (_a = light == null ? void 0 : light.type) != null ? _a : LightType.Directional;
    if (lightType !== this.Sm) {
      this.Sm = lightType;
      this.Nm.getMesh().setMesh(_LightGizmo.dn(this.Pm, lightType));
    }
    if (lightType !== LightType.Spot || light == null) {
      this.Qm(this.Nm, 1);
      this.Qm(this.Om, 0);
      this.Ym(this.Om, false);
      return;
    }
    this.Qm(this.Nm, _LightGizmo.Zm(light.outerConeAngle));
    const innerConeRadius = _LightGizmo.Zm(light.innerConeAngle);
    this.Qm(this.Om, innerConeRadius);
    this.Ym(this.Om, innerConeRadius > 0);
  }
  /**
   * Scales a cone-shaped entity radially. The z axis keeps the unit height of the cone.
   * A zero radius is clamped to a tiny positive value so that the world matrix stays invertible.
   * @param entity - The mesh entity to scale
   * @param radius - Radius of the cone base in gizmo space
   */
  Qm(entity, radius) {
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
  Ym(entity, visible) {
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
    let meshes = _LightGizmo.Wm.get(engineUID);
    if (meshes == null) {
      const directional = new Mesh(engine);
      directional.addPrimitive(_LightGizmo.en(engine));
      const point = new Mesh(engine);
      point.addPrimitive(_LightGizmo.fn(engine));
      const cone = new Mesh(engine);
      cone.addPrimitive(_LightGizmo.gn(engine));
      meshes = { directional, point, cone };
      _LightGizmo.Wm.set(engineUID, meshes);
    }
    return meshes;
  }
  /**
   * Returns the mesh of the main shape for a light type.
   * @param meshes - The shared meshes of the engine
   * @param lightType - The light type to draw
   */
  static dn(meshes, lightType) {
    if (lightType === LightType.Directional) {
      return meshes.directional;
    }
    if (lightType === LightType.Spot) {
      return meshes.cone;
    }
    return meshes.point;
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
  static Tm(engine, positions) {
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
  static en(engine) {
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
    return _LightGizmo.Tm(engine, positions);
  }
  /**
   * Generates the point light shape: three great circles of a wireframe sphere.
   * @param engine - The engine that owns the primitive
   */
  static fn(engine) {
    const radius = _LightGizmo.$m;
    const segments = _LightGizmo.Um;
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
    return _LightGizmo.Tm(engine, positions);
  }
  /**
   * Generates the spot light shape: a unit cone (height 1 along -Z, base radius 1).
   * The entity that draws it scales the base by tan(half angle).
   * @param engine - The engine that owns the primitive
   */
  static gn(engine) {
    const segments = _LightGizmo.Um;
    const positions = [];
    for (let i = 0; i < segments; i++) {
      const angle0 = i / segments * Math.PI * 2;
      const angle1 = (i + 1) / segments * Math.PI * 2;
      positions.push(Math.cos(angle0), Math.sin(angle0), -1, Math.cos(angle1), Math.sin(angle1), -1);
    }
    for (let i = 0; i < _LightGizmo.Vm; i++) {
      const angle = i / _LightGizmo.Vm * Math.PI * 2;
      positions.push(0, 0, 0, Math.cos(angle), Math.sin(angle), -1);
    }
    return _LightGizmo.Tm(engine, positions);
  }
};
_LightGizmo._m = 1;
/** Radius of the point light sphere in gizmo space. */
_LightGizmo.$m = 0.2;
/** Segments per circle of the point light sphere and of the spot cone base. */
_LightGizmo.Um = 32;
/** Number of lines drawn from the spot cone apex to its base circle. */
_LightGizmo.Vm = 8;
/** Largest half angle used for the spot cone, kept below 90 degrees so that tan() stays finite. */
_LightGizmo.an = Math.PI / 2 - 0.01;
/** Gizmo size as a fraction of the viewport height (unit gizmo length). */
_LightGizmo.Rm = 0.12;
/** Meshes shared by every light gizmo of the same engine. */
_LightGizmo.Wm = /* @__PURE__ */ new Map();
var LightGizmo = _LightGizmo;
export {
  LightGizmo
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2l6bW9zL0xpZ2h0R2l6bW8udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgT2JqZWN0VUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgY3JlYXRlTWVzaEVudGl0eSB9IGZyb20gJy4uL2NvbXBvbmVudHMvTWVzaFJlbmRlcmVyL2NyZWF0ZU1lc2hFbnRpdHknO1xuaW1wb3J0IHsgY3JlYXRlR3JvdXBFbnRpdHkgfSBmcm9tICcuLi9jb21wb25lbnRzL1NjZW5lR3JhcGgvY3JlYXRlR3JvdXBFbnRpdHknO1xuaW1wb3J0IHsgTGlnaHRUeXBlLCB0eXBlIExpZ2h0VHlwZUVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9MaWdodFR5cGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgVmVydGV4QXR0cmlidXRlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB7IE1lc2ggfSBmcm9tICcuLi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IElNZXNoRW50aXR5IH0gZnJvbSAnLi4vaGVscGVycy9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvVmVjdG9yMyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgR2l6bW8gfSBmcm9tICcuL0dpem1vJztcblxuLyoqIE1lc2hlcyBzaGFyZWQgYnkgZXZlcnkgbGlnaHQgZ2l6bW8gb2YgYW4gZW5naW5lLiAqL1xuaW50ZXJmYWNlIExpZ2h0R2l6bW9NZXNoZXMge1xuICAvKiogQXJyb3cgcG9pbnRpbmcgYWxvbmcgdGhlIGxvY2FsIC1aIGF4aXMgKGRpcmVjdGlvbmFsIGxpZ2h0cykuICovXG4gIGRpcmVjdGlvbmFsOiBNZXNoO1xuICAvKiogV2lyZWZyYW1lIHNwaGVyZSBvZiBgTGlnaHRHaXptby5fX3BvaW50UmFkaXVzYCAocG9pbnQgYW5kIGFtYmllbnQgbGlnaHRzKS4gKi9cbiAgcG9pbnQ6IE1lc2g7XG4gIC8qKiBVbml0IGNvbmUgd2l0aCBoZWlnaHQgMSBhbG9uZyAtWiBhbmQgcmFkaXVzIDEsIHNjYWxlZCBieSB0YW4oY29uZSBhbmdsZSkgKHNwb3QgbGlnaHRzKS4gKi9cbiAgY29uZTogTWVzaDtcbn1cblxuLyoqXG4gKiBHaXptbyB0aGF0IHNob3dzIHRoZSBwb3NpdGlvbiBhbmQgb3JpZW50YXRpb24gb2YgYSBsaWdodC5cbiAqXG4gKiBUaGUgc2hhcGUgZm9sbG93cyB0aGUgbGlnaHQgdHlwZTogYW4gYXJyb3cgZm9yIGRpcmVjdGlvbmFsIGxpZ2h0cywgYSB3aXJlZnJhbWUgc3BoZXJlIGZvclxuICogcG9pbnQgKGFuZCBhbWJpZW50KSBsaWdodHMsIGFuZCBhIGNvbmUgZm9yIHNwb3QgbGlnaHRzIHdob3NlIGhhbGYgYW5nbGUgZm9sbG93cyB0aGUgbGlnaHQnc1xuICogaW5uZXIvb3V0ZXIgY29uZSBhbmdsZXMuIFRoZSBnaXptbyBrZWVwcyBhIGNvbnN0YW50IG9uLXNjcmVlbiBzaXplLCBzbyBpdHMgd29ybGQgc2l6ZSBmb2xsb3dzXG4gKiB0aGUgY2FtZXJhJ3MgZm9jdXMgZGlzdGFuY2UuXG4gKlxuICogQSBsaWdodCB0eXBlIGNoYW5nZSBzd2FwcyB0aGUgbWFpbiBzaGFwZSdzIG1lc2guIE1lc2hDb21wb25lbnQuc2V0TWVzaCBtYXJrcyB0aGUgcmVuZGVyZXIgZm9yXG4gKiB0aGUgTG9hZCBzdGFnZSBhbmQgdGhlIEVuZ2luZSBrZWVwcyB0aGF0IHN0YWdlIHJ1bm5pbmcgdW50aWwgdGhlIHJlbmRlcmVyIGlzIGxvYWRlZCwgc28gdGhlXG4gKiBuZXcgbWVzaCBnZXRzIGl0cyBHUFUgdmVydGV4IGRhdGEgZXZlbiB3aGlsZSB0aGUgc2NlbmUgaXMgb3RoZXJ3aXNlIHN0YXRpYy5cbiAqL1xuZXhwb3J0IGNsYXNzIExpZ2h0R2l6bW8gZXh0ZW5kcyBHaXptbyB7XG4gIHByaXZhdGUgc3RhdGljIF9fbGVuZ3RoID0gMTtcbiAgLyoqIFJhZGl1cyBvZiB0aGUgcG9pbnQgbGlnaHQgc3BoZXJlIGluIGdpem1vIHNwYWNlLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3BvaW50UmFkaXVzID0gMC4yO1xuICAvKiogU2VnbWVudHMgcGVyIGNpcmNsZSBvZiB0aGUgcG9pbnQgbGlnaHQgc3BoZXJlIGFuZCBvZiB0aGUgc3BvdCBjb25lIGJhc2UuICovXG4gIHByaXZhdGUgc3RhdGljIF9fY2lyY2xlU2VnbWVudHMgPSAzMjtcbiAgLyoqIE51bWJlciBvZiBsaW5lcyBkcmF3biBmcm9tIHRoZSBzcG90IGNvbmUgYXBleCB0byBpdHMgYmFzZSBjaXJjbGUuICovXG4gIHByaXZhdGUgc3RhdGljIF9fY29uZVJhZGlhbExpbmVzID0gODtcbiAgLyoqIExhcmdlc3QgaGFsZiBhbmdsZSB1c2VkIGZvciB0aGUgc3BvdCBjb25lLCBrZXB0IGJlbG93IDkwIGRlZ3JlZXMgc28gdGhhdCB0YW4oKSBzdGF5cyBmaW5pdGUuICovXG4gIHByaXZhdGUgc3RhdGljIF9fbWF4Q29uZUFuZ2xlID0gTWF0aC5QSSAvIDIgLSAwLjAxO1xuICAvKiogR2l6bW8gc2l6ZSBhcyBhIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQgKHVuaXQgZ2l6bW8gbGVuZ3RoKS4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zY3JlZW5TcGFjZVJhdGlvID0gMC4xMjtcbiAgLyoqIE1lc2hlcyBzaGFyZWQgYnkgZXZlcnkgbGlnaHQgZ2l6bW8gb2YgdGhlIHNhbWUgZW5naW5lLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX21lc2hlc01hcDogTWFwPE9iamVjdFVJRCwgTGlnaHRHaXptb01lc2hlcz4gPSBuZXcgTWFwKCk7XG5cbiAgcHJpdmF0ZSBfX21lc2hlcz86IExpZ2h0R2l6bW9NZXNoZXM7XG4gIC8qKiBNZXNoIGVudGl0eSB3aG9zZSBtZXNoIGlzIHN3YXBwZWQgd2hlbiB0aGUgbGlnaHQgdHlwZSBjaGFuZ2VzLiAqL1xuICBwcml2YXRlIF9fbWFpbkVudGl0eT86IElNZXNoRW50aXR5O1xuICAvKiogTWVzaCBlbnRpdHkgdGhhdCBzaG93cyB0aGUgaW5uZXIgY29uZSBvZiBhIHNwb3QgbGlnaHQuICovXG4gIHByaXZhdGUgX19pbm5lckNvbmVFbnRpdHk/OiBJTWVzaEVudGl0eTtcbiAgLyoqIExpZ2h0IHR5cGUgdGhlIG1haW4gc2hhcGUncyBtZXNoIHdhcyBidWlsdCBmb3IuICovXG4gIHByaXZhdGUgX19saWdodFR5cGU/OiBMaWdodFR5cGVFbnVtO1xuXG4gIC8vL1xuICAvLy9cbiAgLy8vIEFjY2Vzc29yc1xuICAvLy9cbiAgLy8vXG5cbiAgLyoqXG4gICAqIENoZWNrcyB3aGV0aGVyIHRoZSBnaXptbyBoYXMgYmVlbiBwcm9wZXJseSBpbml0aWFsaXplZCBhbmQgc2V0IHVwLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSBnaXptbydzIHRvcCBlbnRpdHkgZXhpc3RzIGFuZCBzZXR1cCBpcyBjb21wbGV0ZSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBnZXQgaXNTZXR1cCgpOiBib29sZWFuIHtcbiAgICBpZiAodGhpcy5fX3RvcEVudGl0eSAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGdpem1vIHNpemUgYXMgYSBmcmFjdGlvbiBvZiB0aGUgdmlld3BvcnQgaGVpZ2h0LlxuICAgKiBUaGUgdW5pdCBnaXptbyBsZW5ndGggaXMgcHJvamVjdGVkIHRvIHRoaXMgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogQHBhcmFtIHZhbCAtIFRoZSByYXRpbyBvZiB0aGUgdmlld3BvcnQgaGVpZ2h0IChmb3IgZXhhbXBsZSwgMC4xMiBmb3IgMTIlKVxuICAgKi9cbiAgc2V0IHNjcmVlblNwYWNlUmF0aW8odmFsOiBudW1iZXIpIHtcbiAgICBMaWdodEdpem1vLl9fc2NyZWVuU3BhY2VSYXRpbyA9IHZhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBnaXptbyBzaXplIGFzIGEgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogQHJldHVybnMgVGhlIHJhdGlvIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQgb2NjdXBpZWQgYnkgdGhlIHVuaXQgZ2l6bW8gbGVuZ3RoXG4gICAqL1xuICBnZXQgc2NyZWVuU3BhY2VSYXRpbygpOiBudW1iZXIge1xuICAgIHJldHVybiBMaWdodEdpem1vLl9fc2NyZWVuU3BhY2VSYXRpbztcbiAgfVxuXG4gIC8vL1xuICAvLy9cbiAgLy8vIEZyaWVuZHMgTWVtYmVyc1xuICAvLy9cbiAgLy8vXG5cbiAgLyoqXG4gICAqIEluaXRpYWxpemVzIHRoZSBnaXptbyBlbnRpdGllcyBhbmQgdmlzdWFsIHJlcHJlc2VudGF0aW9uIGlmIG5vdCBhbHJlYWR5IGRvbmUuXG4gICAqIENyZWF0ZXMgYSBncm91cCBlbnRpdHkgd2l0aCBvbmUgbWVzaCBlbnRpdHkgZm9yIHRoZSBsaWdodCBzaGFwZSBhbmQgb25lIGZvciB0aGVcbiAgICogaW5uZXIgY29uZSBvZiBhIHNwb3QgbGlnaHQsIGFuZCBhdHRhY2hlcyBpdCB0byB0aGUgdGFyZ2V0IGVudGl0eS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfc2V0dXAoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX190b1NraXBTZXR1cCgpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5fX3RvcEVudGl0eSA9IGNyZWF0ZUdyb3VwRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuICAgIHRoaXMuX190b3BFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKGBMaWdodEdpem1vX29mXyR7dGhpcy5fX3RhcmdldC51bmlxdWVOYW1lfWAsIHRydWUpO1xuICAgIHRoaXMuX190b3BFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpIS50b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4ID0gdHJ1ZTtcbiAgICB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKS5fYWRkR2l6bW9DaGlsZCh0aGlzLl9fdG9wRW50aXR5LmdldFNjZW5lR3JhcGgoKSEpO1xuXG4gICAgdGhpcy5fX21lc2hlcyA9IExpZ2h0R2l6bW8uX19nZXRNZXNoZXModGhpcy5fX2VuZ2luZSk7XG4gICAgdGhpcy5fX21haW5FbnRpdHkgPSB0aGlzLl9fY3JlYXRlVmlzdWFsRW50aXR5KCdtYWluJyk7XG4gICAgLy8gVGhlIGlubmVyIGNvbmUgYWx3YXlzIGRyYXdzIHRoZSBzYW1lIG1lc2g7IG9ubHkgaXRzIHNjYWxlIGFuZCB2aXNpYmlsaXR5IGNoYW5nZS5cbiAgICB0aGlzLl9faW5uZXJDb25lRW50aXR5ID0gdGhpcy5fX2NyZWF0ZVZpc3VhbEVudGl0eSgnaW5uZXJDb25lJywgdGhpcy5fX21lc2hlcy5jb25lKTtcblxuICAgIHRoaXMuc2V0R2l6bW9UYWcoKTtcbiAgICB0aGlzLl9fdG9wRW50aXR5LnRyeVRvU2V0VGFnKHsgdGFnOiAnR2l6bW8nLCB2YWx1ZTogJ0xpZ2h0JyB9KTtcblxuICAgIHRoaXMuX3VwZGF0ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIHRyYW5zZm9ybSBwcm9wZXJ0aWVzIChwb3NpdGlvbiwgcm90YXRpb24sIHNjYWxlKSBvZiB0aGUgZ2l6bW8gdG8gbWF0Y2ggdGhlIHRhcmdldCBlbnRpdHkuXG4gICAqIFRoZSBnaXptbydzIHBvc2l0aW9uIGlzIHNldCB0byBlaXRoZXIgdGhlIHRhcmdldCdzIHBvc2l0aW9uIG9yIHRoZSBjZW50ZXIgb2YgaXRzIGJvdW5kaW5nIGJveC5cbiAgICogSXRzIHNjYWxlIGlzIGRlcml2ZWQgZnJvbSB0aGUgY2FtZXJhIHNvIHRoYXQgdGhlIGdpem1vIGtlZXBzIGEgY29uc3RhbnQgb24tc2NyZWVuIHNpemUgYW5kXG4gICAqIHRoZXJlZm9yZSBmb2xsb3dzIHRoZSBjYW1lcmEncyBmb2N1cyBkaXN0YW5jZSBpbnN0ZWFkIG9mIGJlaW5nIGZpeGVkIGluIHdvcmxkIHVuaXRzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF91cGRhdGUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX190b3BFbnRpdHkgPT0gbnVsbCB8fCB0aGlzLl9fbWFpbkVudGl0eSA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgc2cgPSB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKSE7XG4gICAgY29uc3QgYWFiYiA9IHNnLndvcmxkTWVyZ2VkQUFCQldpdGhTa2VsZXRhbDtcbiAgICAvLyBHaXptbyBlbnRpdGllcyBhcmUgYXR0YWNoZWQgd2l0aCB0b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4ID0gdHJ1ZSxcbiAgICAvLyBzbyBsb2NhbCB2YWx1ZXMgYXJlIHdvcmxkIHZhbHVlcyBoZXJlLlxuICAgIGNvbnN0IHdvcmxkUG9zaXRpb24gPSBhYWJiLmlzVmFuaWxsYSgpID8gc2cucG9zaXRpb24gOiBhYWJiLmNlbnRlclBvaW50O1xuICAgIGNvbnN0IHRyYW5zZm9ybSA9IHRoaXMuX190b3BFbnRpdHkuZ2V0VHJhbnNmb3JtKCkhO1xuICAgIHRyYW5zZm9ybS5sb2NhbFBvc2l0aW9uID0gd29ybGRQb3NpdGlvbjtcbiAgICB0cmFuc2Zvcm0ubG9jYWxSb3RhdGlvbiA9IHNnLnJvdGF0aW9uO1xuXG4gICAgY29uc3Qgc2NhbGUgPSBHaXptby5fX2NhbGNTY3JlZW5TcGFjZVNjYWxlKHRoaXMuX19lbmdpbmUsIHdvcmxkUG9zaXRpb24sIExpZ2h0R2l6bW8uX19zY3JlZW5TcGFjZVJhdGlvKTtcbiAgICB0cmFuc2Zvcm0ubG9jYWxTY2FsZSA9IFZlY3RvcjMuZnJvbUNvcHkzKHNjYWxlLCBzY2FsZSwgc2NhbGUpO1xuXG4gICAgdGhpcy5fX3VwZGF0ZVNoYXBlKCk7XG5cbiAgICAvLyBSZWZsZWN0IHRoZSBuZXcgc2NhbGUgaW4gdGhlIHNhbWUgZnJhbWUuIFRoZSBSZW5kZXIgc3RhZ2UgdXBsb2FkcyB0aGUgaW5zdGFuY2UgZGF0YVxuICAgIC8vIGJlZm9yZSB0aGUgbWF0cmljZXMgd291bGQgYmUgcmVjYWxjdWxhdGVkIGxhemlseSwgc28gbWF0ZXJpYWxpemUgdGhlbSBub3cuXG4gICAgdGhpcy5fX3VwZGF0ZVdvcmxkTWF0cmljZXNPZlN1YnRyZWUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGUgZ2l6bW8gYW5kIGNsZWFucyB1cCBpdHMgcmVzb3VyY2VzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9kZXN0cm95KCk6IHZvaWQge1xuICAgIHRoaXMuX19kZXN0cm95VG9wRW50aXR5KCk7XG4gICAgdGhpcy5fX21lc2hlcyA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fbWFpbkVudGl0eSA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9faW5uZXJDb25lRW50aXR5ID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19saWdodFR5cGUgPSB1bmRlZmluZWQ7XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBQcml2YXRlIE1lbWJlcnNcbiAgLy8vXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbWVzaCBlbnRpdHkgYXMgYSBjaGlsZCBvZiB0aGUgdG9wIGVudGl0eS5cbiAgICogQHBhcmFtIG5hbWUgLSBOYW1lIG9mIHRoZSBzaGFwZSwgdXNlZCBpbiB0aGUgZW50aXR5J3MgdW5pcXVlIG5hbWVcbiAgICogQHBhcmFtIG1lc2ggLSBUaGUgbWVzaCB0byBhc3NpZ24sIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBtZXNoIGlzIGFzc2lnbmVkIGxhdGVyXG4gICAqL1xuICBwcml2YXRlIF9fY3JlYXRlVmlzdWFsRW50aXR5KG5hbWU6IHN0cmluZywgbWVzaD86IE1lc2gpOiBJTWVzaEVudGl0eSB7XG4gICAgY29uc3QgZW50aXR5ID0gY3JlYXRlTWVzaEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICBlbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKGBMaWdodEdpem1vXyR7bmFtZX1fb2ZfJHt0aGlzLl9fdGFyZ2V0LnVuaXF1ZU5hbWV9YCwgdHJ1ZSk7XG4gICAgaWYgKG1lc2ggIT0gbnVsbCkge1xuICAgICAgZW50aXR5LmdldE1lc2goKS5zZXRNZXNoKG1lc2gpO1xuICAgIH1cbiAgICB0aGlzLl9fdG9wRW50aXR5IS5nZXRTY2VuZUdyYXBoKCkhLmFkZENoaWxkKGVudGl0eS5nZXRTY2VuZUdyYXBoKCkhKTtcbiAgICByZXR1cm4gZW50aXR5O1xuICB9XG5cbiAgLyoqXG4gICAqIEFwcGxpZXMgdGhlIG1lc2ggYW5kIHRoZSBjb25lIHNjYWxlcyB0aGF0IGZpdCB0aGUgY3VycmVudCBsaWdodCB0eXBlLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwZGF0ZVNoYXBlKCk6IHZvaWQge1xuICAgIGNvbnN0IGxpZ2h0ID0gdGhpcy5fX3RhcmdldC50cnlUb0dldExpZ2h0KCk7XG4gICAgY29uc3QgbGlnaHRUeXBlID0gbGlnaHQ/LnR5cGUgPz8gTGlnaHRUeXBlLkRpcmVjdGlvbmFsO1xuXG4gICAgaWYgKGxpZ2h0VHlwZSAhPT0gdGhpcy5fX2xpZ2h0VHlwZSkge1xuICAgICAgdGhpcy5fX2xpZ2h0VHlwZSA9IGxpZ2h0VHlwZTtcbiAgICAgIHRoaXMuX19tYWluRW50aXR5IS5nZXRNZXNoKCkuc2V0TWVzaChMaWdodEdpem1vLl9fbWVzaEZvclR5cGUodGhpcy5fX21lc2hlcyEsIGxpZ2h0VHlwZSkpO1xuICAgIH1cblxuICAgIGlmIChsaWdodFR5cGUgIT09IExpZ2h0VHlwZS5TcG90IHx8IGxpZ2h0ID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19zZXRTaGFwZVJhZGl1cyh0aGlzLl9fbWFpbkVudGl0eSwgMSk7XG4gICAgICB0aGlzLl9fc2V0U2hhcGVSYWRpdXModGhpcy5fX2lubmVyQ29uZUVudGl0eSwgMCk7XG4gICAgICB0aGlzLl9fc2V0RW50aXR5VmlzaWJsZSh0aGlzLl9faW5uZXJDb25lRW50aXR5LCBmYWxzZSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5fX3NldFNoYXBlUmFkaXVzKHRoaXMuX19tYWluRW50aXR5LCBMaWdodEdpem1vLl9fY2FsY0NvbmVSYWRpdXMobGlnaHQub3V0ZXJDb25lQW5nbGUpKTtcbiAgICBjb25zdCBpbm5lckNvbmVSYWRpdXMgPSBMaWdodEdpem1vLl9fY2FsY0NvbmVSYWRpdXMobGlnaHQuaW5uZXJDb25lQW5nbGUpO1xuICAgIHRoaXMuX19zZXRTaGFwZVJhZGl1cyh0aGlzLl9faW5uZXJDb25lRW50aXR5LCBpbm5lckNvbmVSYWRpdXMpO1xuICAgIC8vIGlubmVyQ29uZUFuZ2xlID0gMCBkaXNhYmxlcyB0aGUgaW5uZXIgY29uZSwgc28gdGhlcmUgaXMgbm90aGluZyB0byBzaG93LlxuICAgIHRoaXMuX19zZXRFbnRpdHlWaXNpYmxlKHRoaXMuX19pbm5lckNvbmVFbnRpdHksIGlubmVyQ29uZVJhZGl1cyA+IDApO1xuICB9XG5cbiAgLyoqXG4gICAqIFNjYWxlcyBhIGNvbmUtc2hhcGVkIGVudGl0eSByYWRpYWxseS4gVGhlIHogYXhpcyBrZWVwcyB0aGUgdW5pdCBoZWlnaHQgb2YgdGhlIGNvbmUuXG4gICAqIEEgemVybyByYWRpdXMgaXMgY2xhbXBlZCB0byBhIHRpbnkgcG9zaXRpdmUgdmFsdWUgc28gdGhhdCB0aGUgd29ybGQgbWF0cml4IHN0YXlzIGludmVydGlibGUuXG4gICAqIEBwYXJhbSBlbnRpdHkgLSBUaGUgbWVzaCBlbnRpdHkgdG8gc2NhbGVcbiAgICogQHBhcmFtIHJhZGl1cyAtIFJhZGl1cyBvZiB0aGUgY29uZSBiYXNlIGluIGdpem1vIHNwYWNlXG4gICAqL1xuICBwcml2YXRlIF9fc2V0U2hhcGVSYWRpdXMoZW50aXR5OiBJTWVzaEVudGl0eSB8IHVuZGVmaW5lZCwgcmFkaXVzOiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoZW50aXR5ID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3Qgc2NhbGUgPSBNYXRoLm1heChyYWRpdXMsIDFlLTQpO1xuICAgIGVudGl0eS5nZXRUcmFuc2Zvcm0oKSEubG9jYWxTY2FsZSA9IFZlY3RvcjMuZnJvbUNvcHkzKHNjYWxlLCBzY2FsZSwgMSk7XG4gIH1cblxuICAvKipcbiAgICogU2hvd3Mgb3IgaGlkZXMgYSBzaGFwZSBlbnRpdHkuIFRoZSBzdGF0ZSBpcyBjb21wYXJlZCBmaXJzdCBiZWNhdXNlIHNldHRpbmcgdGhlIHZpc2liaWxpdHlcbiAgICogYnVtcHMgdGhlIHNjZW5lIGdyYXBoIHVwZGF0ZSBjb3VudC5cbiAgICogQHBhcmFtIGVudGl0eSAtIFRoZSBtZXNoIGVudGl0eSB0byB0b2dnbGVcbiAgICogQHBhcmFtIHZpc2libGUgLSBUcnVlIHRvIHNob3cgdGhlIGVudGl0eVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldEVudGl0eVZpc2libGUoZW50aXR5OiBJTWVzaEVudGl0eSB8IHVuZGVmaW5lZCwgdmlzaWJsZTogYm9vbGVhbik6IHZvaWQge1xuICAgIGNvbnN0IHNjZW5lR3JhcGggPSBlbnRpdHk/LmdldFNjZW5lR3JhcGgoKTtcbiAgICBpZiAoc2NlbmVHcmFwaCA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGlmIChzY2VuZUdyYXBoLmlzVmlzaWJsZSAhPT0gdmlzaWJsZSkge1xuICAgICAgc2NlbmVHcmFwaC5zZXRWaXNpYmlsaXR5UmVjdXJzaXZlbHkodmlzaWJsZSk7XG4gICAgfVxuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gUHJpdmF0ZSBTdGF0aWMgTWVtYmVyc1xuICAvLy9cbiAgLy8vXG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIHNoYXJlZCBtZXNoZXMgb2YgYW4gZW5naW5lLCBjcmVhdGluZyB0aGVtIG9uIGZpcnN0IHVzZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgdGhhdCBvd25zIHRoZSBtZXNoZXNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0TWVzaGVzKGVuZ2luZTogRW5naW5lKTogTGlnaHRHaXptb01lc2hlcyB7XG4gICAgY29uc3QgZW5naW5lVUlEID0gZW5naW5lLm9iamVjdFVJRDtcbiAgICBsZXQgbWVzaGVzID0gTGlnaHRHaXptby5fX21lc2hlc01hcC5nZXQoZW5naW5lVUlEKTtcbiAgICBpZiAobWVzaGVzID09IG51bGwpIHtcbiAgICAgIGNvbnN0IGRpcmVjdGlvbmFsID0gbmV3IE1lc2goZW5naW5lKTtcbiAgICAgIGRpcmVjdGlvbmFsLmFkZFByaW1pdGl2ZShMaWdodEdpem1vLl9fZ2VuZXJhdGVEaXJlY3Rpb25hbFByaW1pdGl2ZShlbmdpbmUpKTtcbiAgICAgIGNvbnN0IHBvaW50ID0gbmV3IE1lc2goZW5naW5lKTtcbiAgICAgIHBvaW50LmFkZFByaW1pdGl2ZShMaWdodEdpem1vLl9fZ2VuZXJhdGVQb2ludFByaW1pdGl2ZShlbmdpbmUpKTtcbiAgICAgIGNvbnN0IGNvbmUgPSBuZXcgTWVzaChlbmdpbmUpO1xuICAgICAgY29uZS5hZGRQcmltaXRpdmUoTGlnaHRHaXptby5fX2dlbmVyYXRlQ29uZVByaW1pdGl2ZShlbmdpbmUpKTtcbiAgICAgIG1lc2hlcyA9IHsgZGlyZWN0aW9uYWwsIHBvaW50LCBjb25lIH07XG4gICAgICBMaWdodEdpem1vLl9fbWVzaGVzTWFwLnNldChlbmdpbmVVSUQsIG1lc2hlcyk7XG4gICAgfVxuICAgIHJldHVybiBtZXNoZXM7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgbWVzaCBvZiB0aGUgbWFpbiBzaGFwZSBmb3IgYSBsaWdodCB0eXBlLlxuICAgKiBAcGFyYW0gbWVzaGVzIC0gVGhlIHNoYXJlZCBtZXNoZXMgb2YgdGhlIGVuZ2luZVxuICAgKiBAcGFyYW0gbGlnaHRUeXBlIC0gVGhlIGxpZ2h0IHR5cGUgdG8gZHJhd1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19tZXNoRm9yVHlwZShtZXNoZXM6IExpZ2h0R2l6bW9NZXNoZXMsIGxpZ2h0VHlwZTogTGlnaHRUeXBlRW51bSk6IE1lc2gge1xuICAgIGlmIChsaWdodFR5cGUgPT09IExpZ2h0VHlwZS5EaXJlY3Rpb25hbCkge1xuICAgICAgcmV0dXJuIG1lc2hlcy5kaXJlY3Rpb25hbDtcbiAgICB9XG4gICAgaWYgKGxpZ2h0VHlwZSA9PT0gTGlnaHRUeXBlLlNwb3QpIHtcbiAgICAgIHJldHVybiBtZXNoZXMuY29uZTtcbiAgICB9XG4gICAgLy8gUG9pbnQgYW5kIEFtYmllbnQgbGlnaHRzIGhhdmUgbm8gZGlyZWN0aW9uLCBzbyB0aGV5IGFyZSBtYXJrZWQgd2l0aCBhIHNwaGVyZS5cbiAgICByZXR1cm4gbWVzaGVzLnBvaW50O1xuICB9XG5cbiAgLyoqXG4gICAqIENvbnZlcnRzIGEgY29uZSBoYWxmIGFuZ2xlIHRvIHRoZSBiYXNlIHJhZGl1cyBvZiBhIHVuaXQtaGVpZ2h0IGNvbmUuXG4gICAqIEBwYXJhbSBhbmdsZSAtIFRoZSBoYWxmIGFuZ2xlIGluIHJhZGlhblxuICAgKiBAcmV0dXJucyBUaGUgYmFzZSByYWRpdXMsIG9yIDAgZm9yIGEgbm9uLXBvc2l0aXZlIG9yIGludmFsaWQgYW5nbGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY2FsY0NvbmVSYWRpdXMoYW5nbGU6IG51bWJlcik6IG51bWJlciB7XG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUoYW5nbGUpIHx8IGFuZ2xlIDw9IDApIHtcbiAgICAgIHJldHVybiAwO1xuICAgIH1cbiAgICByZXR1cm4gTWF0aC50YW4oTWF0aC5taW4oYW5nbGUsIExpZ2h0R2l6bW8uX19tYXhDb25lQW5nbGUpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbGluZSBwcmltaXRpdmUgZnJvbSByYXcgcG9zaXRpb24gZGF0YS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgdGhhdCBvd25zIHRoZSBwcmltaXRpdmVcbiAgICogQHBhcmFtIHBvc2l0aW9ucyAtIFRoZSB2ZXJ0ZXggcG9zaXRpb25zIGFzIHh5eiB0cmlwbGVzXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NyZWF0ZUxpbmVQcmltaXRpdmUoZW5naW5lOiBFbmdpbmUsIHBvc2l0aW9uczogbnVtYmVyW10pOiBQcmltaXRpdmUge1xuICAgIHJldHVybiBQcmltaXRpdmUuY3JlYXRlUHJpbWl0aXZlKGVuZ2luZSwge1xuICAgICAgYXR0cmlidXRlU2VtYW50aWNzOiBbVmVydGV4QXR0cmlidXRlLlBvc2l0aW9uLlhZWl0sXG4gICAgICBhdHRyaWJ1dGVzOiBbbmV3IEZsb2F0MzJBcnJheShwb3NpdGlvbnMpXSxcbiAgICAgIHByaW1pdGl2ZU1vZGU6IFByaW1pdGl2ZU1vZGUuTGluZXMsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHRoZSBkaXJlY3Rpb25hbCBsaWdodCBzaGFwZTogYSBsaW5lIHdpdGggYW4gYXJyb3cgcG9pbnRpbmcgYWxvbmcgdGhlIGxvY2FsIC1aIGF4aXMuXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIHRoYXQgb3ducyB0aGUgcHJpbWl0aXZlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dlbmVyYXRlRGlyZWN0aW9uYWxQcmltaXRpdmUoZW5naW5lOiBFbmdpbmUpOiBQcmltaXRpdmUge1xuICAgIGNvbnN0IGxlbmd0aCA9IExpZ2h0R2l6bW8uX19sZW5ndGg7XG4gICAgY29uc3QgcG9zaXRpb25zID0gW1xuICAgICAgLy8gWiBheGlzXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIC1sZW5ndGgsXG5cbiAgICAgIC8vIEFycm93XG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIC1sZW5ndGgsXG4gICAgICAtMC4xLFxuICAgICAgMCxcbiAgICAgIC1sZW5ndGggKyAwLjIsXG5cbiAgICAgIC8vIEFycm93IGVuZFxuICAgICAgLTAuMSxcbiAgICAgIDAsXG4gICAgICAtbGVuZ3RoICsgMC4yLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAtbGVuZ3RoICsgMC4yLFxuICAgIF07XG4gICAgcmV0dXJuIExpZ2h0R2l6bW8uX19jcmVhdGVMaW5lUHJpbWl0aXZlKGVuZ2luZSwgcG9zaXRpb25zKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgdGhlIHBvaW50IGxpZ2h0IHNoYXBlOiB0aHJlZSBncmVhdCBjaXJjbGVzIG9mIGEgd2lyZWZyYW1lIHNwaGVyZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgdGhhdCBvd25zIHRoZSBwcmltaXRpdmVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2VuZXJhdGVQb2ludFByaW1pdGl2ZShlbmdpbmU6IEVuZ2luZSk6IFByaW1pdGl2ZSB7XG4gICAgY29uc3QgcmFkaXVzID0gTGlnaHRHaXptby5fX3BvaW50UmFkaXVzO1xuICAgIGNvbnN0IHNlZ21lbnRzID0gTGlnaHRHaXptby5fX2NpcmNsZVNlZ21lbnRzO1xuICAgIGNvbnN0IHBvc2l0aW9uczogbnVtYmVyW10gPSBbXTtcblxuICAgIGNvbnN0IGFkZENpcmNsZSA9IChwbGFuZTogJ3h5JyB8ICd5eicgfCAnengnKSA9PiB7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNlZ21lbnRzOyBpKyspIHtcbiAgICAgICAgY29uc3QgYW5nbGUwID0gKGkgLyBzZWdtZW50cykgKiBNYXRoLlBJICogMjtcbiAgICAgICAgY29uc3QgYW5nbGUxID0gKChpICsgMSkgLyBzZWdtZW50cykgKiBNYXRoLlBJICogMjtcbiAgICAgICAgY29uc3QgYzAgPSBNYXRoLmNvcyhhbmdsZTApICogcmFkaXVzO1xuICAgICAgICBjb25zdCBzMCA9IE1hdGguc2luKGFuZ2xlMCkgKiByYWRpdXM7XG4gICAgICAgIGNvbnN0IGMxID0gTWF0aC5jb3MoYW5nbGUxKSAqIHJhZGl1cztcbiAgICAgICAgY29uc3QgczEgPSBNYXRoLnNpbihhbmdsZTEpICogcmFkaXVzO1xuICAgICAgICBpZiAocGxhbmUgPT09ICd4eScpIHtcbiAgICAgICAgICBwb3NpdGlvbnMucHVzaChjMCwgczAsIDAsIGMxLCBzMSwgMCk7XG4gICAgICAgIH0gZWxzZSBpZiAocGxhbmUgPT09ICd5eicpIHtcbiAgICAgICAgICBwb3NpdGlvbnMucHVzaCgwLCBjMCwgczAsIDAsIGMxLCBzMSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgcG9zaXRpb25zLnB1c2goYzAsIDAsIHMwLCBjMSwgMCwgczEpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfTtcblxuICAgIGFkZENpcmNsZSgneHknKTtcbiAgICBhZGRDaXJjbGUoJ3l6Jyk7XG4gICAgYWRkQ2lyY2xlKCd6eCcpO1xuICAgIHJldHVybiBMaWdodEdpem1vLl9fY3JlYXRlTGluZVByaW1pdGl2ZShlbmdpbmUsIHBvc2l0aW9ucyk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHRoZSBzcG90IGxpZ2h0IHNoYXBlOiBhIHVuaXQgY29uZSAoaGVpZ2h0IDEgYWxvbmcgLVosIGJhc2UgcmFkaXVzIDEpLlxuICAgKiBUaGUgZW50aXR5IHRoYXQgZHJhd3MgaXQgc2NhbGVzIHRoZSBiYXNlIGJ5IHRhbihoYWxmIGFuZ2xlKS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgdGhhdCBvd25zIHRoZSBwcmltaXRpdmVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2VuZXJhdGVDb25lUHJpbWl0aXZlKGVuZ2luZTogRW5naW5lKTogUHJpbWl0aXZlIHtcbiAgICBjb25zdCBzZWdtZW50cyA9IExpZ2h0R2l6bW8uX19jaXJjbGVTZWdtZW50cztcbiAgICBjb25zdCBwb3NpdGlvbnM6IG51bWJlcltdID0gW107XG5cbiAgICAvLyBCYXNlIGNpcmNsZVxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc2VnbWVudHM7IGkrKykge1xuICAgICAgY29uc3QgYW5nbGUwID0gKGkgLyBzZWdtZW50cykgKiBNYXRoLlBJICogMjtcbiAgICAgIGNvbnN0IGFuZ2xlMSA9ICgoaSArIDEpIC8gc2VnbWVudHMpICogTWF0aC5QSSAqIDI7XG4gICAgICBwb3NpdGlvbnMucHVzaChNYXRoLmNvcyhhbmdsZTApLCBNYXRoLnNpbihhbmdsZTApLCAtMSwgTWF0aC5jb3MoYW5nbGUxKSwgTWF0aC5zaW4oYW5nbGUxKSwgLTEpO1xuICAgIH1cblxuICAgIC8vIExpbmVzIGZyb20gdGhlIGFwZXggdG8gdGhlIGJhc2UgY2lyY2xlXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBMaWdodEdpem1vLl9fY29uZVJhZGlhbExpbmVzOyBpKyspIHtcbiAgICAgIGNvbnN0IGFuZ2xlID0gKGkgLyBMaWdodEdpem1vLl9fY29uZVJhZGlhbExpbmVzKSAqIE1hdGguUEkgKiAyO1xuICAgICAgcG9zaXRpb25zLnB1c2goMCwgMCwgMCwgTWF0aC5jb3MoYW5nbGUpLCBNYXRoLnNpbihhbmdsZSksIC0xKTtcbiAgICB9XG5cbiAgICByZXR1cm4gTGlnaHRHaXptby5fX2NyZWF0ZUxpbmVQcmltaXRpdmUoZW5naW5lLCBwb3NpdGlvbnMpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0EsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyxpQkFBcUM7QUFDOUMsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxZQUFZO0FBQ3JCLFNBQVMsaUJBQWlCO0FBRTFCLFNBQVMsZUFBZTtBQUV4QixTQUFTLGFBQWE7QUF3QmYsSUFBTSxjQUFOLE1BQU0sb0JBQW1CLE1BQU07QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWlDcEMsSUFBSSxVQUFtQjtBQUNyQixRQUFJLEtBQUtBLE1BQWUsTUFBTTtBQUM1QixhQUFPO0FBQUEsSUFDVDtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsSUFBSSxpQkFBaUIsS0FBYTtBQUNoQyxnQkFBV0MsS0FBcUI7QUFBQSxFQUNsQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLG1CQUEyQjtBQUM3QixXQUFPLFlBQVdBO0FBQUEsRUFDcEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFjQSxTQUFlO0FBQ2IsUUFBSSxLQUFLQyxHQUFjLEdBQUc7QUFDeEI7QUFBQSxJQUNGO0FBRUEsU0FBS0YsS0FBYyxrQkFBa0IsS0FBS0csQ0FBUTtBQUNsRCxTQUFLSCxHQUFZLG1CQUFtQixpQkFBaUIsS0FBS0ksR0FBUyxVQUFVLElBQUksSUFBSTtBQUNyRixTQUFLSixHQUFZLGNBQWMsRUFBRyx3Q0FBd0M7QUFDMUUsU0FBS0ksR0FBUyxjQUFjLEVBQUUsZUFBZSxLQUFLSixHQUFZLGNBQWMsQ0FBRTtBQUU5RSxTQUFLSyxLQUFXLFlBQVdDLEdBQVksS0FBS0gsQ0FBUTtBQUNwRCxTQUFLSSxLQUFlLEtBQUtDLEdBQXFCLE1BQU07QUFFcEQsU0FBS0MsS0FBb0IsS0FBS0QsR0FBcUIsYUFBYSxLQUFLSCxHQUFTLElBQUk7QUFFbEYsU0FBSyxZQUFZO0FBQ2pCLFNBQUtMLEdBQVksWUFBWSxFQUFFLEtBQUssU0FBUyxPQUFPLFFBQVEsQ0FBQztBQUU3RCxTQUFLLFFBQVE7QUFBQSxFQUNmO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLFVBQWdCO0FBQ2QsUUFBSSxLQUFLQSxNQUFlLFFBQVEsS0FBS08sTUFBZ0IsTUFBTTtBQUN6RDtBQUFBLElBQ0Y7QUFFQSxVQUFNLEtBQUssS0FBS0gsR0FBUyxjQUFjO0FBQ3ZDLFVBQU0sT0FBTyxHQUFHO0FBR2hCLFVBQU0sZ0JBQWdCLEtBQUssVUFBVSxJQUFJLEdBQUcsV0FBVyxLQUFLO0FBQzVELFVBQU0sWUFBWSxLQUFLSixHQUFZLGFBQWE7QUFDaEQsY0FBVSxnQkFBZ0I7QUFDMUIsY0FBVSxnQkFBZ0IsR0FBRztBQUU3QixVQUFNLFFBQVEsTUFBTVUsR0FBdUIsS0FBS1AsR0FBVSxlQUFlLFlBQVdGLEVBQWtCO0FBQ3RHLGNBQVUsYUFBYSxRQUFRLFVBQVUsT0FBTyxPQUFPLEtBQUs7QUFFNUQsU0FBS1UsR0FBYztBQUluQixTQUFLQyxHQUErQjtBQUFBLEVBQ3RDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLFdBQWlCO0FBQ2YsU0FBS0MsR0FBbUI7QUFDeEIsU0FBS1IsS0FBVztBQUNoQixTQUFLRSxLQUFlO0FBQ3BCLFNBQUtFLEtBQW9CO0FBQ3pCLFNBQUtLLEtBQWM7QUFBQSxFQUNyQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhUU4sR0FBcUIsTUFBYyxNQUEwQjtBQUNuRSxVQUFNLFNBQVMsaUJBQWlCLEtBQUtMLENBQVE7QUFDN0MsV0FBTyxtQkFBbUIsY0FBYyxJQUFJLE9BQU8sS0FBS0MsR0FBUyxVQUFVLElBQUksSUFBSTtBQUNuRixRQUFJLFFBQVEsTUFBTTtBQUNoQixhQUFPLFFBQVEsRUFBRSxRQUFRLElBQUk7QUFBQSxJQUMvQjtBQUNBLFNBQUtKLEdBQWEsY0FBYyxFQUFHLFNBQVMsT0FBTyxjQUFjLENBQUU7QUFDbkUsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtRVyxLQUFzQjtBQWhNaEM7QUFpTUksVUFBTSxRQUFRLEtBQUtQLEdBQVMsY0FBYztBQUMxQyxVQUFNLGFBQVksb0NBQU8sU0FBUCxZQUFlLFVBQVU7QUFFM0MsUUFBSSxjQUFjLEtBQUtVLElBQWE7QUFDbEMsV0FBS0EsS0FBYztBQUNuQixXQUFLUCxHQUFjLFFBQVEsRUFBRSxRQUFRLFlBQVdRLEdBQWMsS0FBS1YsSUFBVyxTQUFTLENBQUM7QUFBQSxJQUMxRjtBQUVBLFFBQUksY0FBYyxVQUFVLFFBQVEsU0FBUyxNQUFNO0FBQ2pELFdBQUtXLEdBQWlCLEtBQUtULElBQWMsQ0FBQztBQUMxQyxXQUFLUyxHQUFpQixLQUFLUCxJQUFtQixDQUFDO0FBQy9DLFdBQUtRLEdBQW1CLEtBQUtSLElBQW1CLEtBQUs7QUFDckQ7QUFBQSxJQUNGO0FBRUEsU0FBS08sR0FBaUIsS0FBS1QsSUFBYyxZQUFXVyxHQUFpQixNQUFNLGNBQWMsQ0FBQztBQUMxRixVQUFNLGtCQUFrQixZQUFXQSxHQUFpQixNQUFNLGNBQWM7QUFDeEUsU0FBS0YsR0FBaUIsS0FBS1AsSUFBbUIsZUFBZTtBQUU3RCxTQUFLUSxHQUFtQixLQUFLUixJQUFtQixrQkFBa0IsQ0FBQztBQUFBLEVBQ3JFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRUU8sR0FBaUIsUUFBaUMsUUFBc0I7QUFDOUUsUUFBSSxVQUFVLE1BQU07QUFDbEI7QUFBQSxJQUNGO0FBQ0EsVUFBTSxRQUFRLEtBQUssSUFBSSxRQUFRLElBQUk7QUFDbkMsV0FBTyxhQUFhLEVBQUcsYUFBYSxRQUFRLFVBQVUsT0FBTyxPQUFPLENBQUM7QUFBQSxFQUN2RTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUVFDLEdBQW1CLFFBQWlDLFNBQXdCO0FBQ2xGLFVBQU0sYUFBYSxpQ0FBUTtBQUMzQixRQUFJLGNBQWMsTUFBTTtBQUN0QjtBQUFBLElBQ0Y7QUFDQSxRQUFJLFdBQVcsY0FBYyxTQUFTO0FBQ3BDLGlCQUFXLHlCQUF5QixPQUFPO0FBQUEsSUFDN0M7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFZQSxPQUFlWCxHQUFZLFFBQWtDO0FBQzNELFVBQU0sWUFBWSxPQUFPO0FBQ3pCLFFBQUksU0FBUyxZQUFXYSxHQUFZLElBQUksU0FBUztBQUNqRCxRQUFJLFVBQVUsTUFBTTtBQUNsQixZQUFNLGNBQWMsSUFBSSxLQUFLLE1BQU07QUFDbkMsa0JBQVksYUFBYSxZQUFXQyxHQUErQixNQUFNLENBQUM7QUFDMUUsWUFBTSxRQUFRLElBQUksS0FBSyxNQUFNO0FBQzdCLFlBQU0sYUFBYSxZQUFXQyxHQUF5QixNQUFNLENBQUM7QUFDOUQsWUFBTSxPQUFPLElBQUksS0FBSyxNQUFNO0FBQzVCLFdBQUssYUFBYSxZQUFXQyxHQUF3QixNQUFNLENBQUM7QUFDNUQsZUFBUyxFQUFFLGFBQWEsT0FBTyxLQUFLO0FBQ3BDLGtCQUFXSCxHQUFZLElBQUksV0FBVyxNQUFNO0FBQUEsSUFDOUM7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLE9BQWVKLEdBQWMsUUFBMEIsV0FBZ0M7QUFDckYsUUFBSSxjQUFjLFVBQVUsYUFBYTtBQUN2QyxhQUFPLE9BQU87QUFBQSxJQUNoQjtBQUNBLFFBQUksY0FBYyxVQUFVLE1BQU07QUFDaEMsYUFBTyxPQUFPO0FBQUEsSUFDaEI7QUFFQSxXQUFPLE9BQU87QUFBQSxFQUNoQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLE9BQWVHLEdBQWlCLE9BQXVCO0FBQ3JELFFBQUksQ0FBQyxPQUFPLFNBQVMsS0FBSyxLQUFLLFNBQVMsR0FBRztBQUN6QyxhQUFPO0FBQUEsSUFDVDtBQUNBLFdBQU8sS0FBSyxJQUFJLEtBQUssSUFBSSxPQUFPLFlBQVdLLEVBQWMsQ0FBQztBQUFBLEVBQzVEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsT0FBZUMsR0FBc0IsUUFBZ0IsV0FBZ0M7QUFDbkYsV0FBTyxVQUFVLGdCQUFnQixRQUFRO0FBQUEsTUFDdkMsb0JBQW9CLENBQUMsZ0JBQWdCLFNBQVMsR0FBRztBQUFBLE1BQ2pELFlBQVksQ0FBQyxJQUFJLGFBQWEsU0FBUyxDQUFDO0FBQUEsTUFDeEMsZUFBZSxjQUFjO0FBQUEsSUFDL0IsQ0FBQztBQUFBLEVBQ0g7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBZUosR0FBK0IsUUFBMkI7QUFDdkUsVUFBTSxTQUFTLFlBQVdLO0FBQzFCLFVBQU0sWUFBWTtBQUFBO0FBQUEsTUFFaEI7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQSxDQUFDO0FBQUE7QUFBQSxNQUdEO0FBQUEsTUFDQTtBQUFBLE1BQ0EsQ0FBQztBQUFBLE1BQ0Q7QUFBQSxNQUNBO0FBQUEsTUFDQSxDQUFDLFNBQVM7QUFBQTtBQUFBLE1BR1Y7QUFBQSxNQUNBO0FBQUEsTUFDQSxDQUFDLFNBQVM7QUFBQSxNQUNWO0FBQUEsTUFDQTtBQUFBLE1BQ0EsQ0FBQyxTQUFTO0FBQUEsSUFDWjtBQUNBLFdBQU8sWUFBV0QsR0FBc0IsUUFBUSxTQUFTO0FBQUEsRUFDM0Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBZUgsR0FBeUIsUUFBMkI7QUFDakUsVUFBTSxTQUFTLFlBQVdLO0FBQzFCLFVBQU0sV0FBVyxZQUFXQztBQUM1QixVQUFNLFlBQXNCLENBQUM7QUFFN0IsVUFBTSxZQUFZLENBQUMsVUFBOEI7QUFDL0MsZUFBUyxJQUFJLEdBQUcsSUFBSSxVQUFVLEtBQUs7QUFDakMsY0FBTSxTQUFVLElBQUksV0FBWSxLQUFLLEtBQUs7QUFDMUMsY0FBTSxVQUFXLElBQUksS0FBSyxXQUFZLEtBQUssS0FBSztBQUNoRCxjQUFNLEtBQUssS0FBSyxJQUFJLE1BQU0sSUFBSTtBQUM5QixjQUFNLEtBQUssS0FBSyxJQUFJLE1BQU0sSUFBSTtBQUM5QixjQUFNLEtBQUssS0FBSyxJQUFJLE1BQU0sSUFBSTtBQUM5QixjQUFNLEtBQUssS0FBSyxJQUFJLE1BQU0sSUFBSTtBQUM5QixZQUFJLFVBQVUsTUFBTTtBQUNsQixvQkFBVSxLQUFLLElBQUksSUFBSSxHQUFHLElBQUksSUFBSSxDQUFDO0FBQUEsUUFDckMsV0FBVyxVQUFVLE1BQU07QUFDekIsb0JBQVUsS0FBSyxHQUFHLElBQUksSUFBSSxHQUFHLElBQUksRUFBRTtBQUFBLFFBQ3JDLE9BQU87QUFDTCxvQkFBVSxLQUFLLElBQUksR0FBRyxJQUFJLElBQUksR0FBRyxFQUFFO0FBQUEsUUFDckM7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUVBLGNBQVUsSUFBSTtBQUNkLGNBQVUsSUFBSTtBQUNkLGNBQVUsSUFBSTtBQUNkLFdBQU8sWUFBV0gsR0FBc0IsUUFBUSxTQUFTO0FBQUEsRUFDM0Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxPQUFlRixHQUF3QixRQUEyQjtBQUNoRSxVQUFNLFdBQVcsWUFBV0s7QUFDNUIsVUFBTSxZQUFzQixDQUFDO0FBRzdCLGFBQVMsSUFBSSxHQUFHLElBQUksVUFBVSxLQUFLO0FBQ2pDLFlBQU0sU0FBVSxJQUFJLFdBQVksS0FBSyxLQUFLO0FBQzFDLFlBQU0sVUFBVyxJQUFJLEtBQUssV0FBWSxLQUFLLEtBQUs7QUFDaEQsZ0JBQVUsS0FBSyxLQUFLLElBQUksTUFBTSxHQUFHLEtBQUssSUFBSSxNQUFNLEdBQUcsSUFBSSxLQUFLLElBQUksTUFBTSxHQUFHLEtBQUssSUFBSSxNQUFNLEdBQUcsRUFBRTtBQUFBLElBQy9GO0FBR0EsYUFBUyxJQUFJLEdBQUcsSUFBSSxZQUFXQyxJQUFtQixLQUFLO0FBQ3JELFlBQU0sUUFBUyxJQUFJLFlBQVdBLEtBQXFCLEtBQUssS0FBSztBQUM3RCxnQkFBVSxLQUFLLEdBQUcsR0FBRyxHQUFHLEtBQUssSUFBSSxLQUFLLEdBQUcsS0FBSyxJQUFJLEtBQUssR0FBRyxFQUFFO0FBQUEsSUFDOUQ7QUFFQSxXQUFPLFlBQVdKLEdBQXNCLFFBQVEsU0FBUztBQUFBLEVBQzNEO0FBQ0Y7QUFoWGEsWUFDSUMsS0FBVztBQUFBO0FBRGYsWUFHSUMsS0FBZ0I7QUFBQTtBQUhwQixZQUtJQyxLQUFtQjtBQUFBO0FBTHZCLFlBT0lDLEtBQW9CO0FBQUE7QUFQeEIsWUFTSUwsS0FBaUIsS0FBSyxLQUFLLElBQUk7QUFBQTtBQVRuQyxZQVdJdEIsS0FBcUI7QUFBQTtBQVh6QixZQWFJa0IsS0FBZ0Qsb0JBQUksSUFBSTtBQWJsRSxJQUFNLGFBQU47IiwKICAibmFtZXMiOiBbIl9fdG9wRW50aXR5IiwgIl9fc2NyZWVuU3BhY2VSYXRpbyIsICJfX3RvU2tpcFNldHVwIiwgIl9fZW5naW5lIiwgIl9fdGFyZ2V0IiwgIl9fbWVzaGVzIiwgIl9fZ2V0TWVzaGVzIiwgIl9fbWFpbkVudGl0eSIsICJfX2NyZWF0ZVZpc3VhbEVudGl0eSIsICJfX2lubmVyQ29uZUVudGl0eSIsICJfX2NhbGNTY3JlZW5TcGFjZVNjYWxlIiwgIl9fdXBkYXRlU2hhcGUiLCAiX191cGRhdGVXb3JsZE1hdHJpY2VzT2ZTdWJ0cmVlIiwgIl9fZGVzdHJveVRvcEVudGl0eSIsICJfX2xpZ2h0VHlwZSIsICJfX21lc2hGb3JUeXBlIiwgIl9fc2V0U2hhcGVSYWRpdXMiLCAiX19zZXRFbnRpdHlWaXNpYmxlIiwgIl9fY2FsY0NvbmVSYWRpdXMiLCAiX19tZXNoZXNNYXAiLCAiX19nZW5lcmF0ZURpcmVjdGlvbmFsUHJpbWl0aXZlIiwgIl9fZ2VuZXJhdGVQb2ludFByaW1pdGl2ZSIsICJfX2dlbmVyYXRlQ29uZVByaW1pdGl2ZSIsICJfX21heENvbmVBbmdsZSIsICJfX2NyZWF0ZUxpbmVQcmltaXRpdmUiLCAiX19sZW5ndGgiLCAiX19wb2ludFJhZGl1cyIsICJfX2NpcmNsZVNlZ21lbnRzIiwgIl9fY29uZVJhZGlhbExpbmVzIl0KfQo=
