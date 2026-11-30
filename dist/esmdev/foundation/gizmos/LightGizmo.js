// src/foundation/gizmos/LightGizmo.ts
import { createMeshEntity } from "../components/MeshRenderer/createMeshEntity.js";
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
   * The unit direction length is projected to this fraction of the viewport height.
   * @param val - The ratio of the viewport height (for example, 0.12 for 12%)
   */
  set screenSpaceRatio(val) {
    _LightGizmo.Om = val;
  }
  /**
   * Gets the gizmo size as a fraction of the viewport height.
   * @returns The ratio of the viewport height occupied by the unit direction length
   */
  get screenSpaceRatio() {
    return _LightGizmo.Om;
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
  _setup() {
    if (this.tm()) {
      return;
    }
    this.rm = createMeshEntity(this.c);
    this.rm.tryToSetUniqueName(`LightGizmo_of_${this.sm.uniqueName}`, true);
    this.rm.getSceneGraph().toMakeWorldMatrixTheSameAsLocalMatrix = true;
    this.sm.getSceneGraph()._addGizmoChild(this.rm.getSceneGraph());
    const meshComponent = this.rm.tryToGetMesh();
    _LightGizmo.Sd = new Mesh(this.c);
    _LightGizmo.Sd.addPrimitive(_LightGizmo.Pm(this.c));
    meshComponent.setMesh(_LightGizmo.Sd);
    this.setGizmoTag();
    this.rm.tryToSetTag({ tag: "Gizmo", value: "Light" });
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
    const scale = Gizmo.Bm(this.c, worldPosition, _LightGizmo.Om);
    transform.localScale = Vector3.fromCopy3(scale, scale, scale);
    this.Am();
  }
  /**
   * Destroys the gizmo and cleans up its resources.
   * @internal
   */
  _destroy() {
    this.um();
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
  static Pm(engine) {
    const positions = new Float32Array([
      // Z axis
      0,
      0,
      0,
      0,
      0,
      -this.Nm,
      // Arrow
      0,
      0,
      -this.Nm,
      -0.1,
      0,
      -this.Nm + 0.2,
      // Arrow end
      -0.1,
      0,
      -this.Nm + 0.2,
      0,
      0,
      -this.Nm + 0.2
    ]);
    const primitive = Primitive.createPrimitive(engine, {
      attributeSemantics: [VertexAttribute.Position.XYZ],
      attributes: [positions],
      primitiveMode: PrimitiveMode.Lines
    });
    return primitive;
  }
};
_LightGizmo.Nm = 1;
/** Gizmo size as a fraction of the viewport height (unit direction length). */
_LightGizmo.Om = 0.12;
var LightGizmo = _LightGizmo;
export {
  LightGizmo
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2l6bW9zL0xpZ2h0R2l6bW8udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IGNyZWF0ZU1lc2hFbnRpdHkgfSBmcm9tICcuLi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9jcmVhdGVNZXNoRW50aXR5JztcbmltcG9ydCB7IFByaW1pdGl2ZU1vZGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9QcmltaXRpdmVNb2RlJztcbmltcG9ydCB7IFZlcnRleEF0dHJpYnV0ZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ZlcnRleEF0dHJpYnV0ZSc7XG5pbXBvcnQgeyBNZXNoIH0gZnJvbSAnLi4vZ2VvbWV0cnkvTWVzaCc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHsgVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvVmVjdG9yMyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgR2l6bW8gfSBmcm9tICcuL0dpem1vJztcblxuZXhwb3J0IGNsYXNzIExpZ2h0R2l6bW8gZXh0ZW5kcyBHaXptbyB7XG4gIHByaXZhdGUgc3RhdGljIF9fbWVzaDogTWVzaDtcbiAgcHJpdmF0ZSBzdGF0aWMgX19sZW5ndGggPSAxO1xuICAvKiogR2l6bW8gc2l6ZSBhcyBhIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQgKHVuaXQgZGlyZWN0aW9uIGxlbmd0aCkuICovXG4gIHByaXZhdGUgc3RhdGljIF9fc2NyZWVuU3BhY2VSYXRpbyA9IDAuMTI7XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gQWNjZXNzb3JzXG4gIC8vL1xuICAvLy9cblxuICAvKipcbiAgICogQ2hlY2tzIHdoZXRoZXIgdGhlIGdpem1vIGhhcyBiZWVuIHByb3Blcmx5IGluaXRpYWxpemVkIGFuZCBzZXQgdXAuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGdpem1vJ3MgdG9wIGVudGl0eSBleGlzdHMgYW5kIHNldHVwIGlzIGNvbXBsZXRlLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc1NldHVwKCk6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLl9fdG9wRW50aXR5ICE9IG51bGwpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgZ2l6bW8gc2l6ZSBhcyBhIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQuXG4gICAqIFRoZSB1bml0IGRpcmVjdGlvbiBsZW5ndGggaXMgcHJvamVjdGVkIHRvIHRoaXMgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogQHBhcmFtIHZhbCAtIFRoZSByYXRpbyBvZiB0aGUgdmlld3BvcnQgaGVpZ2h0IChmb3IgZXhhbXBsZSwgMC4xMiBmb3IgMTIlKVxuICAgKi9cbiAgc2V0IHNjcmVlblNwYWNlUmF0aW8odmFsOiBudW1iZXIpIHtcbiAgICBMaWdodEdpem1vLl9fc2NyZWVuU3BhY2VSYXRpbyA9IHZhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBnaXptbyBzaXplIGFzIGEgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogQHJldHVybnMgVGhlIHJhdGlvIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQgb2NjdXBpZWQgYnkgdGhlIHVuaXQgZGlyZWN0aW9uIGxlbmd0aFxuICAgKi9cbiAgZ2V0IHNjcmVlblNwYWNlUmF0aW8oKTogbnVtYmVyIHtcbiAgICByZXR1cm4gTGlnaHRHaXptby5fX3NjcmVlblNwYWNlUmF0aW87XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBGcmllbmRzIE1lbWJlcnNcbiAgLy8vXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplcyB0aGUgZ2l6bW8gZW50aXRpZXMgYW5kIHZpc3VhbCByZXByZXNlbnRhdGlvbiBpZiBub3QgYWxyZWFkeSBkb25lLlxuICAgKiBDcmVhdGVzIGEgbWVzaCBlbnRpdHkgd2l0aCBhIGxpZ2h0IGdpem1vIHByaW1pdGl2ZSBhbmQgYXR0YWNoZXMgaXQgdG8gdGhlIHRhcmdldCBlbnRpdHkuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3NldHVwKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9fdG9Ta2lwU2V0dXAoKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX190b3BFbnRpdHkgPSBjcmVhdGVNZXNoRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuICAgIHRoaXMuX190b3BFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKGBMaWdodEdpem1vX29mXyR7dGhpcy5fX3RhcmdldC51bmlxdWVOYW1lfWAsIHRydWUpO1xuICAgIHRoaXMuX190b3BFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpIS50b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4ID0gdHJ1ZTtcbiAgICB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKS5fYWRkR2l6bW9DaGlsZCh0aGlzLl9fdG9wRW50aXR5IS5nZXRTY2VuZUdyYXBoKCkpO1xuXG4gICAgY29uc3QgbWVzaENvbXBvbmVudCA9IHRoaXMuX190b3BFbnRpdHkhLnRyeVRvR2V0TWVzaCgpITtcbiAgICBMaWdodEdpem1vLl9fbWVzaCA9IG5ldyBNZXNoKHRoaXMuX19lbmdpbmUpO1xuICAgIExpZ2h0R2l6bW8uX19tZXNoLmFkZFByaW1pdGl2ZShMaWdodEdpem1vLl9fZ2VuZXJhdGVQcmltaXRpdmUodGhpcy5fX2VuZ2luZSkpO1xuICAgIG1lc2hDb21wb25lbnQuc2V0TWVzaChMaWdodEdpem1vLl9fbWVzaCk7XG5cbiAgICB0aGlzLnNldEdpem1vVGFnKCk7XG4gICAgdGhpcy5fX3RvcEVudGl0eS50cnlUb1NldFRhZyh7IHRhZzogJ0dpem1vJywgdmFsdWU6ICdMaWdodCcgfSk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgdHJhbnNmb3JtIHByb3BlcnRpZXMgKHBvc2l0aW9uLCByb3RhdGlvbiwgc2NhbGUpIG9mIHRoZSBnaXptbyB0byBtYXRjaCB0aGUgdGFyZ2V0IGVudGl0eS5cbiAgICogVGhlIGdpem1vJ3MgcG9zaXRpb24gaXMgc2V0IHRvIGVpdGhlciB0aGUgdGFyZ2V0J3MgcG9zaXRpb24gb3IgdGhlIGNlbnRlciBvZiBpdHMgYm91bmRpbmcgYm94LlxuICAgKiBJdHMgc2NhbGUgaXMgZGVyaXZlZCBmcm9tIHRoZSBjYW1lcmEgc28gdGhhdCB0aGUgZ2l6bW8ga2VlcHMgYSBjb25zdGFudCBvbi1zY3JlZW4gc2l6ZSBhbmRcbiAgICogdGhlcmVmb3JlIGZvbGxvd3MgdGhlIGNhbWVyYSdzIGZvY3VzIGRpc3RhbmNlIGluc3RlYWQgb2YgYmVpbmcgZml4ZWQgaW4gd29ybGQgdW5pdHMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3VwZGF0ZSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5fX3RvcEVudGl0eSA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgc2cgPSB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKSE7XG4gICAgY29uc3QgYWFiYiA9IHNnLndvcmxkTWVyZ2VkQUFCQldpdGhTa2VsZXRhbDtcbiAgICAvLyBHaXptbyBlbnRpdGllcyBhcmUgYXR0YWNoZWQgd2l0aCB0b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4ID0gdHJ1ZSxcbiAgICAvLyBzbyBsb2NhbCB2YWx1ZXMgYXJlIHdvcmxkIHZhbHVlcyBoZXJlLlxuICAgIGNvbnN0IHdvcmxkUG9zaXRpb24gPSBhYWJiLmlzVmFuaWxsYSgpID8gc2cucG9zaXRpb24gOiBhYWJiLmNlbnRlclBvaW50O1xuICAgIGNvbnN0IHRyYW5zZm9ybSA9IHRoaXMuX190b3BFbnRpdHkuZ2V0VHJhbnNmb3JtKCkhO1xuICAgIHRyYW5zZm9ybS5sb2NhbFBvc2l0aW9uID0gd29ybGRQb3NpdGlvbjtcbiAgICB0cmFuc2Zvcm0ubG9jYWxSb3RhdGlvbiA9IHNnLnJvdGF0aW9uO1xuXG4gICAgLy8gVGhlIGdpem1vIGlzIG5vdCBhbiBpbnRlcmFjdGl2ZSB0cmFuc2Zvcm0gaGFuZGxlLCBzbyBvbmx5IHRoZSBjYW1lcmEgZGVmaW5lcyBpdHMgc2l6ZS5cbiAgICBjb25zdCBzY2FsZSA9IEdpem1vLl9fY2FsY1NjcmVlblNwYWNlU2NhbGUodGhpcy5fX2VuZ2luZSwgd29ybGRQb3NpdGlvbiwgTGlnaHRHaXptby5fX3NjcmVlblNwYWNlUmF0aW8pO1xuICAgIHRyYW5zZm9ybS5sb2NhbFNjYWxlID0gVmVjdG9yMy5mcm9tQ29weTMoc2NhbGUsIHNjYWxlLCBzY2FsZSk7XG5cbiAgICAvLyBSZWZsZWN0IHRoZSBuZXcgc2NhbGUgaW4gdGhlIHNhbWUgZnJhbWUuIFRoZSBSZW5kZXIgc3RhZ2UgdXBsb2FkcyB0aGUgaW5zdGFuY2UgZGF0YVxuICAgIC8vIGJlZm9yZSB0aGUgbWF0cmljZXMgd291bGQgYmUgcmVjYWxjdWxhdGVkIGxhemlseSwgc28gbWF0ZXJpYWxpemUgdGhlbSBub3cuXG4gICAgdGhpcy5fX3VwZGF0ZVdvcmxkTWF0cmljZXNPZlN1YnRyZWUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGUgZ2l6bW8gYW5kIGNsZWFucyB1cCBpdHMgcmVzb3VyY2VzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9kZXN0cm95KCk6IHZvaWQge1xuICAgIHRoaXMuX19kZXN0cm95VG9wRW50aXR5KCk7XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBQcml2YXRlIFN0YXRpYyBNZW1iZXJzXG4gIC8vL1xuICAvLy9cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHRoZSBwcmltaXRpdmUgZ2VvbWV0cnkgZm9yIHRoZSBsaWdodCBnaXptbyB2aXN1YWxpemF0aW9uLlxuICAgKiBDcmVhdGVzIGEgbGluZS1iYXNlZCByZXByZXNlbnRhdGlvbiBzaG93aW5nIGEgZGlyZWN0aW9uYWwgYXJyb3cgcG9pbnRpbmcgaW4gdGhlIG5lZ2F0aXZlIFogZGlyZWN0aW9uLFxuICAgKiB3aGljaCBpcyBjb21tb25seSB1c2VkIHRvIHJlcHJlc2VudCBsaWdodCBkaXJlY3Rpb24gaW4gM0QgZ3JhcGhpY3MuXG4gICAqIEByZXR1cm5zIEEgcHJpbWl0aXZlIG9iamVjdCBjb250YWluaW5nIHRoZSBsaW5lIGdlb21ldHJ5IGZvciB0aGUgbGlnaHQgZ2l6bW9cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2VuZXJhdGVQcmltaXRpdmUoZW5naW5lOiBFbmdpbmUpOiBQcmltaXRpdmUge1xuICAgIGNvbnN0IHBvc2l0aW9ucyA9IG5ldyBGbG9hdDMyQXJyYXkoW1xuICAgICAgLy8gWiBheGlzXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIC10aGlzLl9fbGVuZ3RoLFxuXG4gICAgICAvLyBBcnJvd1xuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAtdGhpcy5fX2xlbmd0aCxcbiAgICAgIC0wLjEsXG4gICAgICAwLFxuICAgICAgLXRoaXMuX19sZW5ndGggKyAwLjIsXG5cbiAgICAgIC8vIEFycm93IGVuZFxuICAgICAgLTAuMSxcbiAgICAgIDAsXG4gICAgICAtdGhpcy5fX2xlbmd0aCArIDAuMixcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgLXRoaXMuX19sZW5ndGggKyAwLjIsXG4gICAgXSk7XG5cbiAgICBjb25zdCBwcmltaXRpdmUgPSBQcmltaXRpdmUuY3JlYXRlUHJpbWl0aXZlKGVuZ2luZSwge1xuICAgICAgYXR0cmlidXRlU2VtYW50aWNzOiBbVmVydGV4QXR0cmlidXRlLlBvc2l0aW9uLlhZWl0sXG4gICAgICBhdHRyaWJ1dGVzOiBbcG9zaXRpb25zXSxcbiAgICAgIHByaW1pdGl2ZU1vZGU6IFByaW1pdGl2ZU1vZGUuTGluZXMsXG4gICAgfSk7XG5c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QUEsTUFDakI7QUFBQSxNQUNBO0FBQUEsTUFDQSxDQUFDLEtBQUtBLEtBQVc7QUFBQSxJQUNuQixDQUFDO0FBRUQsVUFBTSxZQUFZLFVBQVUsZ0JBQWdCLFFBQVE7QUFBQSxNQUNsRCxvQkFBb0IsQ0FBQyxnQkFBZ0IsU0FBUyxHQUFHO0FBQUEsTUFDakQsWUFBWSxDQUFDLFNBQVM7QUFBQSxNQUN0QixlQUFlLGNBQWM7QUFBQSxJQUMvQixDQUFDO0FBRUQsV0FBTztBQUFBLEVBQ1Q7QUFDRjtBQTVKYSxZQUVJQSxLQUFXO0FBQUE7QUFGZixZQUlJVCxLQUFxQjtBQUovQixJQUFNLGFBQU47IiwKICAibmFtZXMiOiBbIl9fdG9wRW50aXR5IiwgIl9fc2NyZWVuU3BhY2VSYXRpbyIsICJfX3RvU2tpcFNldHVwIiwgIl9fZW5naW5lIiwgIl9fdGFyZ2V0IiwgIl9fbWVzaCIsICJfX2dlbmVyYXRlUHJpbWl0aXZlIiwgIl9fY2FsY1NjcmVlblNwYWNlU2NhbGUiLCAiX191cGRhdGVXb3JsZE1hdHJpY2VzT2ZTdWJ0cmVlIiwgIl9fZGVzdHJveVRvcEVudGl0eSIsICJfX2xlbmd0aCJdCn0K
