// src/foundation/components/Mesh/MeshComponent.ts
import { Component } from "../../core/Component.js";
import { applyMixins } from "../../core/EntityRepository.js";
import { ProcessStage } from "../../definitions/ProcessStage.js";
import { MathClassUtil } from "../../math/MathClassUtil.js";
import { Matrix44 } from "../../math/Matrix44.js";
import { MutableMatrix44 } from "../../math/MutableMatrix44.js";
import { MutableVector3 } from "../../math/MutableVector3.js";
import { Vector3 } from "../../math/Vector3.js";
import { Vector4 } from "../../math/Vector4.js";
import { Is } from "../../misc/Is.js";
import { Logger } from "../../misc/Logger.js";
import { assertExist } from "../../misc/MiscUtil.js";
import { WellKnownComponentTIDs } from "../WellKnownComponentTIDs.js";
var _MeshComponent = class _MeshComponent extends Component {
  constructor() {
    super(...arguments);
    this.Td = -Number.MAX_VALUE;
    this.isPickable = true;
  }
  /**
   * Gets the component type identifier for MeshComponent.
   * @returns The component type ID for mesh components
   */
  static get componentTID() {
    return WellKnownComponentTIDs.MeshComponentTID;
  }
  /**
   * Gets the component type identifier for this instance.
   * @returns The component type ID for mesh components
   */
  get componentTID() {
    return WellKnownComponentTIDs.MeshComponentTID;
  }
  /**
   * Associates a mesh with this component.
   * @param mesh - The mesh to be assigned to this component
   */
  setMesh(mesh) {
    var _a, _b;
    if (this.Sd === mesh) {
      return;
    }
    if (this.Sd) {
      this.Sd._removeMeshComponent(this);
    }
    this.Sd = mesh;
    mesh._belongToMeshComponent(this);
    (_a = this.entity.tryToGetSceneGraph()) == null ? void 0 : _a.setWorldAABBDirtyParentRecursively();
    (_b = this.entity.tryToGetMeshRenderer()) == null ? void 0 : _b.markNeedsLoad();
  }
  /**
   * Removes the mesh association from this component.
   * @returns True if a mesh was successfully unset, false if no mesh was set
   */
  unsetMesh() {
    var _a, _b;
    if (this.Sd == null) {
      return false;
    }
    this.Sd._removeMeshComponent(this);
    this.Sd = void 0;
    (_a = this.entity.tryToGetSceneGraph()) == null ? void 0 : _a.setWorldAABBDirtyParentRecursively();
    (_b = this.entity.tryToGetMeshRenderer()) == null ? void 0 : _b.markNeedsLoad();
    return true;
  }
  /**
   * Gets the mesh associated with this component.
   * @returns The mesh instance, or undefined if no mesh is set
   */
  get mesh() {
    return this.Sd;
  }
  /**
   * Calculates the view depth of the mesh center from the given camera's perspective.
   * This is used for depth sorting and rendering order determination.
   * @param cameraComponent - The camera component to calculate depth from
   * @returns The depth value in view space (negative Z value), or Number.MAX_VALUE if no mesh is set
   */
  calcViewDepth(cameraComponent) {
    if (Is.not.exist(this.Sd)) {
      return Number.MAX_VALUE;
    }
    const centerPosition_inLocal = this.Sd.AABB.centerPoint;
    const skeletal = this.entity.tryToGetSkeletal();
    if (Is.exist(skeletal) && Is.exist(skeletal._bindShapeMatrix)) {
      skeletal._bindShapeMatrix.multiplyVector3To(this.Sd.AABB.centerPoint, centerPosition_inLocal);
    }
    const worldMatrixInner = this.entity.getSceneGraph().matrixInner;
    const centerPosition_inWorld = worldMatrixInner.multiplyVector3To(
      centerPosition_inLocal,
      _MeshComponent.Hc
    );
    const viewMatrix = cameraComponent.viewMatrix;
    const centerPosition_inView = viewMatrix.multiplyVector3To(centerPosition_inWorld, _MeshComponent.Dc);
    this.Td = centerPosition_inView.z;
    return this.Td;
  }
  /**
   * Gets the cached view depth value.
   * @returns The current view depth value
   */
  get viewDepth() {
    return this.Td;
  }
  /**
   * Logs a debug message when no mesh is set on a MeshComponent.
   * @param meshComponent - The mesh component instance to log about
   */
  static alertNoMeshSet(meshComponent) {
    Logger.default.debug(`No mesh is set on this MeshComponent:${meshComponent.componentSID}`);
  }
  /**
   * Performs ray casting against the mesh geometry in world space.
   * @param srcPointInWorld - The ray origin point in world coordinates
   * @param directionInWorld - The ray direction vector in world coordinates
   * @param dotThreshold - The dot product threshold for face culling (default: 0)
   * @returns Ray casting result with intersection information
   */
  castRay(srcPointInWorld, directionInWorld, dotThreshold = 0) {
    if (this.Sd) {
      let srcPointInLocal = srcPointInWorld;
      let directionInLocal = directionInWorld;
      const sceneGraphComponent = this.entity.tryToGetSceneGraph();
      if (sceneGraphComponent != null) {
        const invWorldMatrix = Matrix44.invert(sceneGraphComponent.matrixInner);
        srcPointInLocal = Vector3.fromCopyVector4(
          invWorldMatrix.multiplyVector(Vector4.fromCopyVector3(srcPointInWorld))
        );
        const distVecInWorld = Vector3.add(srcPointInWorld, directionInWorld);
        const distVecInLocal = Vector3.fromCopyVector4(
          invWorldMatrix.multiplyVector(Vector4.fromCopyVector3(distVecInWorld))
        );
        directionInLocal = Vector3.normalize(Vector3.subtract(distVecInLocal, srcPointInLocal));
        const result = this.Sd.castRay(srcPointInLocal, directionInLocal, dotThreshold);
        let intersectPositionInWorld = null;
        if (Is.defined(result.data) && result.data.t >= 0) {
          intersectPositionInWorld = Vector3.fromCopyVector4(
            sceneGraphComponent.matrixInner.multiplyVector(Vector4.fromCopyVector3(result.data.position))
          );
          return {
            result: true,
            data: {
              t: result.data.t,
              u: result.data.u,
              v: result.data.v,
              position: intersectPositionInWorld
            }
          };
        }
      }
    }
    return {
      result: false
    };
  }
  /**
   * Performs ray casting from screen coordinates against the mesh in local space.
   * @param x - The X coordinate in screen space
   * @param y - The Y coordinate in screen space
   * @param camera - The camera component for projection calculations
   * @param viewport - The viewport dimensions as Vector4 (x, y, width, height)
   * @param dotThreshold - The dot product threshold for face culling (default: 0)
   * @returns Ray casting result with intersection information in local space
   */
  castRayFromScreenInLocal(x, y, camera, viewport, dotThreshold = 0) {
    if (this.Sd) {
      const sceneGraphComponent = this.entity.tryToGetSceneGraph();
      if (sceneGraphComponent != null) {
        const invPVW = MutableMatrix44.multiplyTo(
          camera.projectionMatrix,
          camera.viewMatrix,
          _MeshComponent.zc
        ).multiply(sceneGraphComponent.matrixInner).invert();
        const srcPointInLocal = MathClassUtil.unProjectTo(x, y, 0, invPVW, viewport, _MeshComponent.Hc);
        const distVecInLocal = MathClassUtil.unProjectTo(x, y, 1, invPVW, viewport, _MeshComponent.Dc);
        const directionInLocal = MutableVector3.subtractTo(
          distVecInLocal,
          srcPointInLocal,
          _MeshComponent.Ec
        ).normalize();
        const result = this.Sd.castRay(srcPointInLocal, directionInLocal, dotThreshold);
        if (Is.defined(result.data) && result.data.t >= 0) {
          return {
            result: true,
            data: {
              t: result.data.t,
              u: result.data.u,
              v: result.data.v,
              position: result.data.position
            }
          };
        }
      }
    }
    return {
      result: false
    };
  }
  /**
   * Performs ray casting from screen coordinates against the mesh in world space.
   * @param x - The X coordinate in screen space
   * @param y - The Y coordinate in screen space
   * @param camera - The camera component for projection calculations
   * @param viewport - The viewport dimensions as Vector4 (x, y, width, height)
   * @param dotThreshold - The dot product threshold for face culling (default: 0)
   * @returns Ray casting result with intersection information in world space
   */
  castRayFromScreenInWorld(x, y, camera, viewport, dotThreshold = 0) {
    const result = this.castRayFromScreenInLocal(x, y, camera, viewport, dotThreshold);
    const sceneGraphComponent = this.entity.tryToGetSceneGraph();
    if (this.Sd && sceneGraphComponent != null && result.result) {
      assertExist(result.data);
      const intersectedPositionInWorld = sceneGraphComponent.matrixInner.multiplyVector3To(
        result.data.position,
        _MeshComponent.Ud
      );
      return {
        result: true,
        data: {
          t: result.data.t,
          u: result.data.u,
          v: result.data.v,
          position: intersectedPositionInWorld
        }
      };
    }
    return result;
  }
  /**
   * Loads and initializes the mesh data, performing necessary calculations.
   * This method calculates tangents, face normals, and barycentric coordinates
   * if blend shapes are present, then moves to the Logic processing stage.
   */
  $load() {
    if (this.Sd == null) {
      return;
    }
    this.Sd._calcTangents();
    this.Sd._calcFaceNormalsIfNonNormal();
    const blendShapeComponent = this.entity.tryToGetBlendShape();
    if (blendShapeComponent != null && blendShapeComponent.weights.length > 0) {
      this.Sd._calcBaryCentricCoord();
    }
    this.moveStageTo(ProcessStage.Logic);
  }
  /**
   * Updates the 3D API vertex data by recreating VBO and VAO.
   * This is called internally when vertex data needs to be refreshed.
   * @private
   */
  Vd() {
    if (this.Sd != null) {
      this.Sd.delete3DAPIVertexData();
      this.Sd._updateVBOAndVAO();
    }
  }
  /**
   * Calculates barycentric coordinates for all mesh primitives.
   * This converts indexed geometry to unindexed geometry and updates
   * the 3D API vertex data afterwards.
   */
  calcBaryCentricCoord() {
    if (this.Sd != null) {
      for (const primitive of this.Sd.primitives) {
        primitive.convertToUnindexedGeometry();
      }
      this.Sd._calcBaryCentricCoord();
    }
    this.Vd();
  }
  /**
   * Logic processing stage method. Currently empty but can be overridden
   * for custom logic processing during the component's lifecycle.
   */
  $logic() {
  }
  /**
   * Performs a shallow copy of data from another MeshComponent.
   * @param component_ - The source component to copy from
   * @protected
   */
  _shallowCopyFrom(component_) {
    const component = component_;
    this.Td = component.Td;
    if (Is.exist(component.Sd)) {
      this.setMesh(component.Sd);
    }
    this.isPickable = component.isPickable;
  }
  /**
   * Destroys the component and cleans up resources.
   * Properly releases GPU resources to prevent memory leaks and display corruption.
   * @protected
   */
  _destroy() {
    super._destroy();
    if (this.Sd) {
      const mesh = this.Sd;
      mesh._removeMeshComponent(this);
      const isShared = mesh.meshEntitiesInner.length > 0;
      if (!isShared) {
        mesh.delete3DAPIVertexData();
        mesh.deleteVAO();
      }
      this.Sd = void 0;
    }
  }
  /**
   * Gets the entity which has this component with proper typing.
   * @returns The entity which has this component as an IMeshEntity
   */
  get entity() {
    return this.c.entityRepository.getEntity(this.Qb);
  }
  /**
   * Adds this component to an entity by extending the entity class with mesh-specific methods.
   * This method applies mixins to add getMesh() method to the target entity.
   * @param base - The target entity to extend
   * @param _componentClass - The component class to add (not used but required by interface)
   * @returns The extended entity with mesh component methods
   * @template EntityBase - The base entity type
   * @template SomeComponentClass - The component class type
   */
  addThisComponentToEntity(base, _componentClass) {
    class MeshEntity extends base.constructor {
      getMesh() {
        return this.getComponentByComponentTID(WellKnownComponentTIDs.MeshComponentTID);
      }
    }
    applyMixins(base, MeshEntity);
    return base;
  }
};
_MeshComponent.Hc = MutableVector3.zero();
_MeshComponent.Dc = MutableVector3.zero();
_MeshComponent.Ec = MutableVector3.zero();
_MeshComponent.Ud = MutableVector3.zero();
_MeshComponent.zc = MutableMatrix44.zero();
_MeshComponent.Wd = 0;
var MeshComponent = _MeshComponent;
export {
  MeshComponent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoL01lc2hDb21wb25lbnQudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgQ29tcG9uZW50VElEIH0gZnJvbSAnLi4vLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29yZS9Db21wb25lbnQnO1xuaW1wb3J0IHR5cGUgeyBJRW50aXR5IH0gZnJvbSAnLi4vLi4vY29yZS9FbnRpdHknO1xuaW1wb3J0IHsgYXBwbHlNaXhpbnMgfSBmcm9tICcuLi8uLi9jb3JlL0VudGl0eVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgUHJvY2Vzc1N0YWdlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUHJvY2Vzc1N0YWdlJztcbmltcG9ydCB0eXBlIHsgTWVzaCB9IGZyb20gJy4uLy4uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHR5cGUgeyBSYXljYXN0UmVzdWx0RXgxIH0gZnJvbSAnLi4vLi4vZ2VvbWV0cnkvdHlwZXMvR2VvbWV0cnlUeXBlcyc7XG5pbXBvcnQgdHlwZSB7IElNZXNoRW50aXR5IH0gZnJvbSAnLi4vLi4vaGVscGVycy9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgTWF0aENsYXNzVXRpbCB9IGZyb20gJy4uLy4uL21hdGgvTWF0aENsYXNzVXRpbCc7XG5pbXBvcnQgeyBNYXRyaXg0NCB9IGZyb20gJy4uLy4uL21hdGgvTWF0cml4NDQnO1xuaW1wb3J0IHsgTXV0YWJsZU1hdHJpeDQ0IH0gZnJvbSAnLi4vLi4vbWF0aC9NdXRhYmxlTWF0cml4NDQnO1xuaW1wb3J0IHsgTXV0YWJsZVZlY3RvcjMgfSBmcm9tICcuLi8uLi9tYXRoL011dGFibGVWZWN0b3IzJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjMnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uLy4uL21pc2MvSXMnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgYXNzZXJ0RXhpc3QgfSBmcm9tICcuLi8uLi9taXNjL01pc2NVdGlsJztcbmltcG9ydCB0eXBlIHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kcyB9IGZyb20gJy4uL0NvbXBvbmVudFR5cGVzJztcbmltcG9ydCB7IFdlbGxLbm93bkNvbXBvbmVudFRJRHMgfSBmcm9tICcuLi9XZWxsS25vd25Db21wb25lbnRUSURzJztcblxuLyoqXG4gKiBNZXNoQ29tcG9uZW50IGlzIGEgY29tcG9uZW50IHRoYXQgbWFuYWdlcyBhIG1lc2ggZ2VvbWV0cnkgZm9yIGFuIGVudGl0eS5cbiAqIEl0IHByb3ZpZGVzIGZ1bmN0aW9uYWxpdHkgZm9yIG1lc2ggbWFuYWdlbWVudCwgcmF5IGNhc3RpbmcsIGRlcHRoIGNhbGN1bGF0aW9uLFxuICogYW5kIHZlcnRleCBkYXRhIHVwZGF0ZXMgZm9yIDNEIHJlbmRlcmluZy5cbiAqL1xuZXhwb3J0IGNsYXNzIE1lc2hDb21wb25lbnQgZXh0ZW5kcyBDb21wb25lbnQge1xuICBwcml2YXRlIF9fdmlld0RlcHRoID0gLU51bWJlci5NQVhfVkFMVUU7XG4gIHByaXZhdGUgX19tZXNoPzogTWVzaDtcbiAgcHVibGljIGlzUGlja2FibGUgPSB0cnVlO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjdG9yM18wOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWN0b3IzXzE6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlY3RvcjNfMjogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fcmV0dXJuVmVjdG9yMzogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBNYXRyaXg0NF8wOiBNdXRhYmxlTWF0cml4NDQgPSBNdXRhYmxlTWF0cml4NDQuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX2xhdGVzdFByaW1pdGl2ZVBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uID0gMDtcblxuICAvKipcbiAgICogR2V0cyB0aGUgY29tcG9uZW50IHR5cGUgaWRlbnRpZmllciBmb3IgTWVzaENvbXBvbmVudC5cbiAgICogQHJldHVybnMgVGhlIGNvbXBvbmVudCB0eXBlIElEIGZvciBtZXNoIGNvbXBvbmVudHNcbiAgICovXG4gIHN0YXRpYyBnZXQgY29tcG9uZW50VElEKCkge1xuICAgIHJldHVybiBXZWxsS25vd25Db21wb25lbnRUSURzLk1lc2hDb21wb25lbnRUSUQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29tcG9uZW50IHR5cGUgaWRlbnRpZmllciBmb3IgdGhpcyBpbnN0YW5jZS5cbiAgICogQHJldHVybnMgVGhlIGNvbXBvbmVudCB0eXBlIElEIGZvciBtZXNoIGNvbXBvbmVudHNcbiAgICovXG4gIGdldCBjb21wb25lbnRUSUQoKTogQ29tcG9uZW50VElEIHtcbiAgICByZXR1cm4gV2VsbEtub3duQ29tcG9uZW50VElEcy5NZXNoQ29tcG9uZW50VElEO1xuICB9XG5cbiAgLyoqXG4gICAqIEFzc29jaWF0ZXMgYSBtZXNoIHdpdGggdGhpcyBjb21wb25lbnQuXG4gICAqIEBwYXJhbSBtZXNoIC0gVGhlIG1lc2ggdG8gYmUgYXNzaWduZWQgdG8gdGhpcyBjb21wb25lbnRcbiAgICovXG4gIHNldE1lc2gobWVzaDogTWVzaCkge1xuICAgIGlmICh0aGlzLl9fbWVzaCA9PT0gbWVzaCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX21lc2gpIHtcbiAgICAgIHRoaXMuX19tZXNoLl9yZW1vdmVNZXNoQ29tcG9uZW50KHRoaXMpO1xuICAgIH1cbiAgICB0aGlzLl9fbWVzaCA9IG1lc2g7XG4gICAgbWVzaC5fYmVsb25nVG9NZXNoQ29tcG9uZW50KHRoaXMpO1xuICAgIC8vIFRoZSBtZXNoIGNvbnRyaWJ1dGVzIHRvIHRoZSBtZXJnZWQgd29ybGQgQUFCQiBvZiB0aGlzIGVudGl0eSBhbmQgaXRzIGFuY2VzdG9ycy4gVGhlXG4gICAgLy8gbWVyZ2VkIEFBQkIgbWF5IGhhdmUgYmVlbiBjb21wdXRlZCBiZWZvcmUgdGhlIG1lc2ggd2FzIGF0dGFjaGVkIChmb3IgZXhhbXBsZSBkdXJpbmdcbiAgICAvLyBlbnRpdHkgY3JlYXRpb24pLCBzbyBpdCBoYXMgdG8gYmUgcmVjb21wdXRlZCBub3cuXG4gICAgdGhpcy5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk/LnNldFdvcmxkQUFCQkRpcnR5UGFyZW50UmVjdXJzaXZlbHkoKTtcbiAgICAvLyBUaGUgbmV3IG1lc2ggaGFzIG5vIEdQVSB2ZXJ0ZXggZGF0YSB5ZXQuIFRoZSByZW5kZXJlciBtYXkgYWxyZWFkeSBoYXZlIHBhc3NlZCB0aGUgTG9hZFxuICAgIC8vIHN0YWdlLCBzbyBpdCBoYXMgdG8gdmlzaXQgaXQgYWdhaW4gKHRoZSBFbmdpbmUga2VlcHMgdGhlIHN0YWdlIHJ1bm5pbmcgd2hpbGUgYSByZW5kZXJlclxuICAgIC8vIGlzIHBlbmRpbmcsIGV2ZW4gd2hlbiB0aGUgc2NlbmUgaXMgb3RoZXJ3aXNlIHN0YXRpYykuXG4gICAgdGhpcy5lbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXIoKT8ubWFya05lZWRzTG9hZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgdGhlIG1lc2ggYXNzb2NpYXRpb24gZnJvbSB0aGlzIGNvbXBvbmVudC5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBhIG1lc2ggd2FzIHN1Y2Nlc3NmdWxseSB1bnNldCwgZmFsc2UgaWYgbm8gbWVzaCB3YXMgc2V0XG4gICAqL1xuICB1bnNldE1lc2goKSB7XG4gICAgaWYgKHRoaXMuX19tZXNoID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgdGhpcy5fX21lc2guX3JlbW92ZU1lc2hDb21wb25lbnQodGhpcyk7XG4gICAgdGhpcy5fX21lc2ggPSB2b2lkIDA7XG4gICAgdGhpcy5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk/LnNldFdvcmxkQUFCQkRpcnR5UGFyZW50UmVjdXJzaXZlbHkoKTtcbiAgICAvLyBSZW5kZXIgYnVuZGxlcyBtYXkgc3RpbGwgcmVmZXJlbmNlIHRoZSByZW1vdmVkIG1lc2guIFRoZSByZW5kZXJlciBpcyBtYXJrZWQgYXMgcGVuZGluZyBzb1xuICAgIC8vIHRoYXQgdGhlIG5leHQgTG9hZCBwYXNzIHNlZXMgdGhlIGVtcHR5IG1lc2ggY29tcG9uZW50IGFuZCB0aGUgYnVuZGxlcyBhcmUgcmVjb3JkZWQgYWdhaW4uXG4gICAgdGhpcy5lbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXIoKT8ubWFya05lZWRzTG9hZCgpO1xuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWVzaCBhc3NvY2lhdGVkIHdpdGggdGhpcyBjb21wb25lbnQuXG4gICAqIEByZXR1cm5zIFRoZSBtZXNoIGluc3RhbmNlLCBvciB1bmRlZmluZWQgaWYgbm8gbWVzaCBpcyBzZXRcbiAgICovXG4gIGdldCBtZXNoKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWVzaDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIHRoZSB2aWV3IGRlcHRoIG9mIHRoZSBtZXNoIGNlbnRlciBmcm9tIHRoZSBnaXZlbiBjYW1lcmEncyBwZXJzcGVjdGl2ZS5cbiAgICogVGhpcyBpcyB1c2VkIGZvciBkZXB0aCBzb3J0aW5nIGFuZCByZW5kZXJpbmcgb3JkZXIgZGV0ZXJtaW5hdGlvbi5cbiAgICogQHBhcmFtIGNhbWVyYUNvbXBvbmVudCAtIFRoZSBjYW1lcmEgY29tcG9uZW50IHRvIGNhbGN1bGF0ZSBkZXB0aCBmcm9tXG4gICAqIEByZXR1cm5zIFRoZSBkZXB0aCB2YWx1ZSBpbiB2aWV3IHNwYWNlIChuZWdhdGl2ZSBaIHZhbHVlKSwgb3IgTnVtYmVyLk1BWF9WQUxVRSBpZiBubyBtZXNoIGlzIHNldFxuICAgKi9cbiAgY2FsY1ZpZXdEZXB0aChjYW1lcmFDb21wb25lbnQ6IENhbWVyYUNvbXBvbmVudCkge1xuICAgIGlmIChJcy5ub3QuZXhpc3QodGhpcy5fX21lc2gpKSB7XG4gICAgICByZXR1cm4gTnVtYmVyLk1BWF9WQUxVRTtcbiAgICB9XG5cbiAgICBjb25zdCBjZW50ZXJQb3NpdGlvbl9pbkxvY2FsID0gdGhpcy5fX21lc2guQUFCQi5jZW50ZXJQb2ludDtcbiAgICBjb25zdCBza2VsZXRhbCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0U2tlbGV0YWwoKTtcbiAgICBpZiAoSXMuZXhpc3Qoc2tlbGV0YWwpICYmIElzLmV4aXN0KHNrZWxldGFsLl9iaW5kU2hhcGVNYXRyaXgpKSB7XG4gICAgICBza2VsZXRhbC5fYmluZFNoYXBlTWF0cml4Lm11bHRpcGx5VmVjdG9yM1RvKHRoaXMuX19tZXNoLkFBQkIuY2VudGVyUG9pbnQsIGNlbnRlclBvc2l0aW9uX2luTG9jYWwpO1xuICAgIH1cblxuICAgIGNvbnN0IHdvcmxkTWF0cml4SW5uZXIgPSB0aGlzLmVudGl0eS5nZXRTY2VuZUdyYXBoKCkubWF0cml4SW5uZXI7XG4gICAgY29uc3QgY2VudGVyUG9zaXRpb25faW5Xb3JsZCA9IHdvcmxkTWF0cml4SW5uZXIubXVsdGlwbHlWZWN0b3IzVG8oXG4gICAgICBjZW50ZXJQb3NpdGlvbl9pbkxvY2FsLFxuICAgICAgTWVzaENvbXBvbmVudC5fX3RtcFZlY3RvcjNfMFxuICAgICk7XG5cbiAgICBjb25zdCB2aWV3TWF0cml4ID0gY2FtZXJhQ29tcG9uZW50LnZpZXdNYXRyaXg7XG4gICAgY29uc3QgY2VudGVyUG9zaXRpb25faW5WaWV3ID0gdmlld01hdHJpeC5tdWx0aXBseVZlY3RvcjNUbyhjZW50ZXJQb3NpdGlvbl9pbldvcmxkLCBNZXNoQ29tcG9uZW50Ll9fdG1wVmVjdG9yM18xKTtcbiAgICB0aGlzLl9fdmlld0RlcHRoID0gY2VudGVyUG9zaXRpb25faW5WaWV3Lno7XG5cbiAgICByZXR1cm4gdGhpcy5fX3ZpZXdEZXB0aDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjYWNoZWQgdmlldyBkZXB0aCB2YWx1ZS5cbiAgICogQHJldHVybnMgVGhlIGN1cnJlbnQgdmlldyBkZXB0aCB2YWx1ZVxuICAgKi9cbiAgZ2V0IHZpZXdEZXB0aCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZpZXdEZXB0aDtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2dzIGEgZGVidWcgbWVzc2FnZSB3aGVuIG5vIG1lc2ggaXMgc2V0IG9uIGEgTWVzaENvbXBvbmVudC5cbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgaW5zdGFuY2UgdG8gbG9nIGFib3V0XG4gICAqL1xuICBzdGF0aWMgYWxlcnROb01lc2hTZXQobWVzaENvbXBvbmVudDogTWVzaENvbXBvbmVudCkge1xuICAgIExvZ2dlci5kZWZhdWx0LmRlYnVnKGBObyBtZXNoIGlzIHNldCBvbiB0aGlzIE1lc2hDb21wb25lbnQ6JHttZXNoQ29tcG9uZW50LmNvbXBvbmVudFNJRH1gKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyByYXkgY2FzdGluZyBhZ2FpbnN0IHRoZSBtZXNoIGdlb21ldHJ5IGluIHdvcmxkIHNwYWNlLlxuICAgKiBAcGFyYW0gc3JjUG9pbnRJbldvcmxkIC0gVGhlIHJheSBvcmlnaW4gcG9pbnQgaW4gd29ybGQgY29vcmRpbmF0ZXNcbiAgICogQHBhcmFtIGRpcmVjdGlvbkluV29ybGQgLSBUaGUgcmF5IGRpcmVjdGlvbiB2ZWN0b3IgaW4gd29ybGQgY29vcmRpbmF0ZXNcbiAgICogQHBhcmFtIGRvdFRocmVzaG9sZCAtIFRoZSBkb3QgcHJvZHVjdCB0aHJlc2hvbGQgZm9yIGZhY2UgY3VsbGluZyAoZGVmYXVsdDogMClcbiAgICogQHJldHVybnMgUmF5IGNhc3RpbmcgcmVzdWx0IHdpdGggaW50ZXJzZWN0aW9uIGluZm9ybWF0aW9uXG4gICAqL1xuICBjYXN0UmF5KHNyY1BvaW50SW5Xb3JsZDogVmVjdG9yMywgZGlyZWN0aW9uSW5Xb3JsZDogVmVjdG9yMywgZG90VGhyZXNob2xkID0gMCk6IFJheWNhc3RSZXN1bHRFeDEge1xuICAgIGlmICh0aGlzLl9fbWVzaCkge1xuICAgICAgbGV0IHNyY1BvaW50SW5Mb2NhbCA9IHNyY1BvaW50SW5Xb3JsZDtcbiAgICAgIGxldCBkaXJlY3Rpb25JbkxvY2FsID0gZGlyZWN0aW9uSW5Xb3JsZDtcbiAgICAgIGNvbnN0IHNjZW5lR3JhcGhDb21wb25lbnQgPSB0aGlzLmVudGl0eS50cnlUb0dldFNjZW5lR3JhcGgoKTtcbiAgICAgIGlmIChzY2VuZUdyYXBoQ29tcG9uZW50ICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgaW52V29ybGRNYXRyaXggPSBNYXRyaXg0NC5pbnZlcnQoc2NlbmVHcmFwaENvbXBvbmVudC5tYXRyaXhJbm5lcik7XG4gICAgICAgIHNyY1BvaW50SW5Mb2NhbCA9IFZlY3RvcjMuZnJvbUNvcHlWZWN0b3I0KFxuICAgICAgICAgIGludldvcmxkTWF0cml4Lm11bHRpcGx5VmVjdG9yKFZlY3RvcjQuZnJvbUNvcHlWZWN0b3IzKHNyY1BvaW50SW5Xb3JsZCkpXG4gICAgICAgICk7XG4gICAgICAgIGNvbnN0IGRpc3RWZWNJbldvcmxkID0gVmVjdG9yMy5hZGQoc3JjUG9pbnRJbldvcmxkLCBkaXJlY3Rpb25JbldvcmxkKTtcbiAgICAgICAgY29uc3QgZGlzdFZlY0luTG9jYWwgPSBWZWN0b3IzLmZyb21Db3B5VmVjdG9yNChcbiAgICAgICAgICBpbnZXb3JsZE1hdHJpeC5tdWx0aXBseVZlY3RvcihWZWN0b3I0LmZyb21Db3B5VmVjdG9yMyhkaXN0VmVjSW5Xb3JsZCkpXG4gICAgICAgICk7XG4gICAgICAgIGRpcmVjdGlvbkluTG9jYWwgPSBWZWN0b3IzLm5vcm1hbGl6ZShWZWN0b3IzLnN1YnRyYWN0KGRpc3RWZWNJbkxvY2FsLCBzcmNQb2ludEluTG9jYWwpKTtcblxuICAgICAgICBjb25zdCByZXN1bHQgPSB0aGlzLl9fbWVzaC5jYXN0UmF5KHNyY1BvaW50SW5Mb2NhbCwgZGlyZWN0aW9uSW5Mb2NhbCwgZG90VGhyZXNob2xkKTtcbiAgICAgICAgbGV0IGludGVyc2VjdFBvc2l0aW9uSW5Xb3JsZCA9IG51bGw7XG4gICAgICAgIGlmIChJcy5kZWZpbmVkKHJlc3VsdC5kYXRhKSAmJiByZXN1bHQuZGF0YS50ID49IDApIHtcbiAgICAgICAgICBpbnRlcnNlY3RQb3NpdGlvbkluV29ybGQgPSBWZWN0b3IzLmZyb21Db3B5VmVjdG9yNChcbiAgICAgICAgICAgIHNjZW5lR3JhcGhDb21wb25lbnQubWF0cml4SW5uZXIubXVsdGlwbHlWZWN0b3IoVmVjdG9yNC5mcm9tQ29weVZlY3RvcjMocmVzdWx0LmRhdGEucG9zaXRpb24pKVxuICAgICAgICAgICk7XG5cbiAgICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgcmVzdWx0OiB0cnVlLFxuICAgICAgICAgICAgZGF0YToge1xuICAgICAgICAgICAgICB0OiByZXN1bHQuZGF0YS50LFxuICAgICAgICAgICAgICB1OiByZXN1bHQuZGF0YS51LFxuICAgICAgICAgICAgICB2OiByZXN1bHQuZGF0YS52LFxuICAgICAgICAgICAgICBwb3NpdGlvbjogaW50ZXJzZWN0UG9zaXRpb25JbldvcmxkLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICB9O1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyByYXkgY2FzdGluZyBmcm9tIHNjcmVlbiBjb29yZGluYXRlcyBhZ2FpbnN0IHRoZSBtZXNoIGluIGxvY2FsIHNwYWNlLlxuICAgKiBAcGFyYW0geCAtIFRoZSBYIGNvb3JkaW5hdGUgaW4gc2NyZWVuIHNwYWNlXG4gICAqIEBwYXJhbSB5IC0gVGhlIFkgY29vcmRpbmF0ZSBpbiBzY3JlZW4gc3BhY2VcbiAgICogQHBhcmFtIGNhbWVyYSAtIFRoZSBjYW1lcmEgY29tcG9uZW50IGZvciBwcm9qZWN0aW9uIGNhbGN1bGF0aW9uc1xuICAgKiBAcGFyYW0gdmlld3BvcnQgLSBUaGUgdmlld3BvcnQgZGltZW5zaW9ucyBhcyBWZWN0b3I0ICh4LCB5LCB3aWR0aCwgaGVpZ2h0KVxuICAgKiBAcGFyYW0gZG90VGhyZXNob2xkIC0gVGhlIGRvdCBwcm9kdWN0IHRocmVzaG9sZCBmb3IgZmFjZSBjdWxsaW5nIChkZWZhdWx0OiAwKVxuICAgKiBAcmV0dXJucyBSYXkgY2FzdGluZyByZXN1bHQgd2l0aCBpbnRlcnNlY3Rpb24gaW5mb3JtYXRpb24gaW4gbG9jYWwgc3BhY2VcbiAgICovXG4gIGNhc3RSYXlGcm9tU2NyZWVuSW5Mb2NhbChcbiAgICB4OiBudW1iZXIsXG4gICAgeTogbnVtYmVyLFxuICAgIGNhbWVyYTogQ2FtZXJhQ29tcG9uZW50LFxuICAgIHZpZXdwb3J0OiBWZWN0b3I0LFxuICAgIGRvdFRocmVzaG9sZCA9IDBcbiAgKTogUmF5Y2FzdFJlc3VsdEV4MSB7XG4gICAgaWYgKHRoaXMuX19tZXNoKSB7XG4gICAgICBjb25zdCBzY2VuZUdyYXBoQ29tcG9uZW50ID0gdGhpcy5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk7XG4gICAgICBpZiAoc2NlbmVHcmFwaENvbXBvbmVudCAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGludlBWVyA9IE11dGFibGVNYXRyaXg0NC5tdWx0aXBseVRvKFxuICAgICAgICAgIGNhbWVyYS5wcm9qZWN0aW9uTWF0cml4LFxuICAgICAgICAgIGNhbWVyYS52aWV3TWF0cml4LFxuICAgICAgICAgIE1lc2hDb21wb25lbnQuX190bXBNYXRyaXg0NF8wXG4gICAgICAgIClcbiAgICAgICAgICAubXVsdGlwbHkoc2NlbmVHcmFwaENvbXBvbmVudC5tYXRyaXhJbm5lcilcbiAgICAgICAgICAuaW52ZXJ0KCk7XG5cbiAgICAgICAgY29uc3Qgc3JjUG9pbnRJbkxvY2FsID0gTWF0aENsYXNzVXRpbC51blByb2plY3RUbyh4LCB5LCAwLCBpbnZQVlcsIHZpZXdwb3J0LCBNZXNoQ29tcG9uZW50Ll9fdG1wVmVjdG9yM18wKTtcbiAgICAgICAgY29uc3QgZGlzdFZlY0luTG9jYWwgPSBNYXRoQ2xhc3NVdGlsLnVuUHJvamVjdFRvKHgsIHksIDEsIGludlBWVywgdmlld3BvcnQsIE1lc2hDb21wb25lbnQuX190bXBWZWN0b3IzXzEpO1xuXG4gICAgICAgIGNvbnN0IGRpcmVjdGlvbkluTG9jYWwgPSBNdXRhYmxlVmVjdG9yMy5zdWJ0cmFjdFRvKFxuICAgICAgICAgIGRpc3RWZWNJbkxvY2FsLFxuICAgICAgICAgIHNyY1BvaW50SW5Mb2NhbCxcbiAgICAgICAgICBNZXNoQ29tcG9uZW50Ll9fdG1wVmVjdG9yM18yXG4gICAgICAgICkubm9ybWFsaXplKCk7XG5cbiAgICAgICAgY29uc3QgcmVzdWx0ID0gdGhpcy5fX21lc2guY2FzdFJheShzcmNQb2ludEluTG9jYWwsIGRpcmVjdGlvbkluTG9jYWwsIGRvdFRocmVzaG9sZCk7XG4gICAgICAgIGlmIChJcy5kZWZpbmVkKHJlc3VsdC5kYXRhKSAmJiByZXN1bHQuZGF0YS50ID49IDApIHtcbiAgICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgcmVzdWx0OiB0cnVlLFxuICAgICAgICAgICAgZGF0YToge1xuICAgICAgICAgICAgICB0OiByZXN1bHQuZGF0YS50LFxuICAgICAgICAgICAgICB1OiByZXN1bHQuZGF0YS51LFxuICAgICAgICAgICAgICB2OiByZXN1bHQuZGF0YS52LFxuICAgICAgICAgICAgICBwb3NpdGlvbjogcmVzdWx0LmRhdGEucG9zaXRpb24sXG4gICAgICAgICAgICB9LFxuICAgICAgICAgIH07XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIHJheSBjYXN0aW5nIGZyb20gc2NyZWVuIGNvb3JkaW5hdGVzIGFnYWluc3QgdGhlIG1lc2ggaW4gd29ybGQgc3BhY2UuXG4gICAqIEBwYXJhbSB4IC0gVGhlIFggY29vcmRpbmF0ZSBpbiBzY3JlZW4gc3BhY2VcbiAgICogQHBhcmFtIHkgLSBUaGUgWSBjb29yZGluYXRlIGluIHNjcmVlbiBzcGFjZVxuICAgKiBAcGFyYW0gY2FtZXJhIC0gVGhlIGNhbWVyYSBjb21wb25lbnQgZm9yIHByb2plY3Rpb24gY2FsY3VsYXRpb25zXG4gICAqIEBwYXJhbSB2aWV3cG9ydCAtIFRoZSB2aWV3cG9ydCBkaW1lbnNpb25zIGFzIFZlY3RvcjQgKHgsIHksIHdpZHRoLCBoZWlnaHQpXG4gICAqIEBwYXJhbSBkb3RUaHJlc2hvbGQgLSBUaGUgZG90IHByb2R1Y3QgdGhyZXNob2xkIGZvciBmYWNlIGN1bGxpbmcgKGRlZmF1bHQ6IDApXG4gICAqIEByZXR1cm5zIFJheSBjYXN0aW5nIHJlc3VsdCB3aXRoIGludGVyc2VjdGlvbiBpbmZvcm1hdGlvbiBpbiB3b3JsZCBzcGFjZVxuICAgKi9cbiAgY2FzdFJheUZyb21TY3JlZW5JbldvcmxkKFxuICAgIHg6IG51bWJlcixcbiAgICB5OiBudW1iZXIsXG4gICAgY2FtZXJhOiBDYW1lcmFDb21wb25lbnQsXG4gICAgdmlld3BvcnQ6IFZlY3RvcjQsXG4gICAgZG90VGhyZXNob2xkID0gMFxuICApOiBSYXljYXN0UmVzdWx0RXgxIHtcbiAgICBjb25zdCByZXN1bHQgPSB0aGlzLmNhc3RSYXlGcm9tU2NyZWVuSW5Mb2NhbCh4LCB5LCBjYW1lcmEsIHZpZXdwb3J0LCBkb3RUaHJlc2hvbGQpO1xuICAgIGNvbnN0IHNjZW5lR3JhcGhDb21wb25lbnQgPSB0aGlzLmVudGl0eS50cnlUb0dldFNjZW5lR3JhcGgoKTtcbiAgICBpZiAodGhpcy5fX21lc2ggJiYgc2NlbmVHcmFwaENvbXBvbmVudCAhPSBudWxsICYmIHJlc3VsdC5yZXN1bHQpIHtcbiAgICAgIGFzc2VydEV4aXN0KHJlc3VsdC5kYXRhKTtcblxuICAgICAgLy8gY29udmVydCB0byBXb3JsZCBzcGFjZVxuICAgICAgY29uc3QgaW50ZXJzZWN0ZWRQb3NpdGlvbkluV29ybGQgPSBzY2VuZUdyYXBoQ29tcG9uZW50Lm1hdHJpeElubmVyLm11bHRpcGx5VmVjdG9yM1RvKFxuICAgICAgICByZXN1bHQuZGF0YS5wb3NpdGlvbixcbiAgICAgICAgTWVzaENvbXBvbmVudC5fX3JldHVyblZlY3RvcjNcbiAgICAgICk7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByZXN1bHQ6IHRydWUsXG4gICAgICAgIGRhdGE6IHtcbiAgICAgICAgICB0OiByZXN1bHQuZGF0YS50LFxuICAgICAgICAgIHU6IHJlc3VsdC5kYXRhLnUsXG4gICAgICAgICAgdjogcmVzdWx0LmRhdGEudixcbiAgICAgICAgICBwb3NpdGlvbjogaW50ZXJzZWN0ZWRQb3NpdGlvbkluV29ybGQsXG4gICAgICAgIH0sXG4gICAgICB9O1xuICAgIH1cbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGFuZCBpbml0aWFsaXplcyB0aGUgbWVzaCBkYXRhLCBwZXJmb3JtaW5nIG5lY2Vzc2FyeSBjYWxjdWxhdGlvbnMuXG4gICAqIFRoaXMgbWV0aG9kIGNhbGN1bGF0ZXMgdGFuZ2VudHMsIGZhY2Ugbm9ybWFscywgYW5kIGJhcnljZW50cmljIGNvb3JkaW5hdGVzXG4gICAqIGlmIGJsZW5kIHNoYXBlcyBhcmUgcHJlc2VudCwgdGhlbiBtb3ZlcyB0byB0aGUgTG9naWMgcHJvY2Vzc2luZyBzdGFnZS5cbiAgICovXG4gICRsb2FkKCkge1xuICAgIGlmICh0aGlzLl9fbWVzaCA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIC8vICAgIHRoaXMuX19tZXNoIS5tYWtlVmVydGljZXNTZXBhcmF0ZWQoKTtcbiAgICB0aGlzLl9fbWVzaC5fY2FsY1RhbmdlbnRzKCk7XG4gICAgLy8gdGhpcy5fX21lc2guX19pbml0TW9ycGhQcmltaXRpdmVzKCk7XG4gICAgdGhpcy5fX21lc2ghLl9jYWxjRmFjZU5vcm1hbHNJZk5vbk5vcm1hbCgpO1xuICAgIGNvbnN0IGJsZW5kU2hhcGVDb21wb25lbnQgPSB0aGlzLmVudGl0eS50cnlUb0dldEJsZW5kU2hhcGUoKTtcbiAgICBpZiAoYmxlbmRTaGFwZUNvbXBvbmVudCAhPSBudWxsICYmIGJsZW5kU2hhcGVDb21wb25lbnQud2VpZ2h0cy5sZW5ndGggPiAwKSB7XG4gICAgICB0aGlzLl9fbWVzaCEuX2NhbGNCYXJ5Q2VudHJpY0Nvb3JkKCk7XG4gICAgfVxuICAgIHRoaXMubW92ZVN0YWdlVG8oUHJvY2Vzc1N0YWdlLkxvZ2ljKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSAzRCBBUEkgdmVydGV4IGRhdGEgYnkgcmVjcmVhdGluZyBWQk8gYW5kIFZBTy5cbiAgICogVGhpcyBpcyBjYWxsZWQgaW50ZXJuYWxseSB3aGVuIHZlcnRleCBkYXRhIG5lZWRzIHRvIGJlIHJlZnJlc2hlZC5cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX191cGRhdGUzREFQSVZlcnRleERhdGEoKSB7XG4gICAgaWYgKHRoaXMuX19tZXNoICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19tZXNoLmRlbGV0ZTNEQVBJVmVydGV4RGF0YSgpO1xuICAgICAgdGhpcy5fX21lc2guX3VwZGF0ZVZCT0FuZFZBTygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIGJhcnljZW50cmljIGNvb3JkaW5hdGVzIGZvciBhbGwgbWVzaCBwcmltaXRpdmVzLlxuICAgKiBUaGlzIGNvbnZlcnRzIGluZGV4ZWQgZ2VvbWV0cnkgdG8gdW5pbmRleGVkIGdlb21ldHJ5IGFuZCB1cGRhdGVzXG4gICAqIHRoZSAzRCBBUEkgdmVydGV4IGRhdGEgYWZ0ZXJ3YXJkcy5cbiAgICovXG4gIGNhbGNCYXJ5Q2VudHJpY0Nvb3JkKCkge1xuICAgIGlmICh0aGlzLl9fbWVzaCAhPSBudWxsKSB7XG4gICAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiB0aGlzLl9fbWVzaC5wcmltaXRpdmVzKSB7XG4gICAgICAgIHByaW1pdGl2ZS5jb252ZXJ0VG9VbmluZGV4ZWRHZW9tZXRyeSgpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX21lc2guX2NhbGNCYXJ5Q2VudHJpY0Nvb3JkKCk7XG4gICAgfVxuICAgIHRoaXMuX191cGRhdGUzREFQSVZlcnRleERhdGEoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2dpYyBwcm9jZXNzaW5nIHN0YWdlIG1ldGhvZC4gQ3VycmVudGx5IGVtcHR5IGJ1dCBjYW4gYmUgb3ZlcnJpZGRlblxuICAgKiBmb3IgY3VzdG9tIGxvZ2ljIHByb2Nlc3NpbmcgZHVyaW5nIHRoZSBjb21wb25lbnQncyBsaWZlY3ljbGUuXG4gICAqL1xuICAkbG9naWMoKSB7fVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBhIHNoYWxsb3cgY29weSBvZiBkYXRhIGZyb20gYW5vdGhlciBNZXNoQ29tcG9uZW50LlxuICAgKiBAcGFyYW0gY29tcG9uZW50XyAtIFRoZSBzb3VyY2UgY29tcG9uZW50IHRvIGNvcHkgZnJvbVxuICAgKiBAcHJvdGVjdGVkXG4gICAqL1xuICBfc2hhbGxvd0NvcHlGcm9tKGNvbXBvbmVudF86IENvbXBvbmVudCk6IHZvaWQge1xuICAgIGNvbnN0IGNvbXBvbmVudCA9IGNvbXBvbmVudF8gYXMgTWVzaENvbXBvbmVudDtcbiAgICB0aGlzLl9fdmlld0RlcHRoID0gY29tcG9uZW50Ll9fdmlld0RlcHRoO1xuICAgIGlmIChJcy5leGlzdChjb21wb25lbnQuX19tZXNoKSkge1xuICAgICAgdGhpcy5zZXRNZXNoKGNvbXBvbmVudC5fX21lc2gpO1xuICAgIH1cbiAgICB0aGlzLmlzUGlja2FibGUgPSBjb21wb25lbnQuaXNQaWNrYWJsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGUgY29tcG9uZW50IGFuZCBjbGVhbnMgdXAgcmVzb3VyY2VzLlxuICAgKiBQcm9wZXJseSByZWxlYXNlcyBHUFUgcmVzb3VyY2VzIHRvIHByZXZlbnQgbWVtb3J5IGxlYWtzIGFuZCBkaXNwbGF5IGNvcnJ1cHRpb24uXG4gICAqIEBwcm90ZWN0ZWRcbiAgICovXG4gIF9kZXN0cm95KCk6IHZvaWQge1xuICAgIHN1cGVyLl9kZXN0cm95KCk7XG4gICAgaWYgKHRoaXMuX19tZXNoKSB7XG4gICAgICBjb25zdCBtZXNoID0gdGhpcy5fX21lc2g7XG4gICAgICBtZXNoLl9yZW1vdmVNZXNoQ29tcG9uZW50KHRoaXMpO1xuICAgICAgY29uc3QgaXNTaGFyZWQgPSBtZXNoLm1lc2hFbnRpdGllc0lubmVyLmxlbmd0aCA+IDA7XG4gICAgICBpZiAoIWlzU2hhcmVkKSB7XG4gICAgICAgIC8vIERlbGV0ZSBHUFUgdmVydGV4IGRhdGEgKFZCTywgVkFPLCBza2VsZXRhbCBhdHRyaWJ1dGVzKSBvbmx5IHdoZW4gbm8gb3RoZXIgY29tcG9uZW50IHVzZXMgdGhpcyBtZXNoXG4gICAgICAgIG1lc2guZGVsZXRlM0RBUElWZXJ0ZXhEYXRhKCk7XG4gICAgICAgIG1lc2guZGVsZXRlVkFPKCk7XG4gICAgICB9XG4gICAgICB0aGlzLl9fbWVzaCA9IHVuZGVmaW5lZDtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZW50aXR5IHdoaWNoIGhhcyB0aGlzIGNvbXBvbmVudCB3aXRoIHByb3BlciB0eXBpbmcuXG4gICAqIEByZXR1cm5zIFRoZSBlbnRpdHkgd2hpY2ggaGFzIHRoaXMgY29tcG9uZW50IGFzIGFuIElNZXNoRW50aXR5XG4gICAqL1xuICBnZXQgZW50aXR5KCk6IElNZXNoRW50aXR5IHtcbiAgICByZXR1cm4gdGhpcy5fX2VuZ2luZS5lbnRpdHlSZXBvc2l0b3J5LmdldEVudGl0eSh0aGlzLl9fZW50aXR5VWlkKSBhcyB1bmtub3duIGFzIElNZXNoRW50aXR5O1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgdGhpcyBjb21wb25lbnQgdG8gYW4gZW50aXR5IGJ5IGV4dGVuZGluZyB0aGUgZW50aXR5IGNsYXNzIHdpdGggbWVzaC1zcGVjaWZpYyBtZXRob2RzLlxuICAgKiBUaGlzIG1ldGhvZCBhcHBsaWVzIG1peGlucyB0byBhZGQgZ2V0TWVzaCgpIG1ldGhvZCB0byB0aGUgdGFyZ2V0IGVudGl0eS5cbiAgICogQHBhcmFtIGJhc2UgLSBUaGUgdGFyZ2V0IGVudGl0eSB0byBleHRlbmRcbiAgICogQHBhcmFtIF9jb21wb25lbnRDbGFzcyAtIFRoZSBjb21wb25lbnQgY2xhc3MgdG8gYWRkIChub3QgdXNlZCBidXQgcmVxdWlyZWQgYnkgaW50ZXJmYWNlKVxuICAgKiBAcmV0dXJucyBUaGUgZXh0ZW5kZWQgZW50aXR5IHdpdGggbWVzaCBjb21wb25lbnQgbWV0aG9kc1xuICAgKiBAdGVtcGxhdGUgRW50aXR5QmFzZSAtIFRoZSBiYXNlIGVudGl0eSB0eXBlXG4gICAqIEB0ZW1wbGF0ZSBTb21lQ29tcG9uZW50Q2xhc3MgLSBUaGUgY29tcG9uZW50IGNsYXNzIHR5cGVcbiAgICovXG4gIGFkZFRoaXNDb21wb25lbnRUb0VudGl0eTxFbnRpdHlCYXNlIGV4dGVuZHMgSUVudGl0eSwgU29tZUNvbXBvbmVudENsYXNzIGV4dGVuZHMgdHlwZW9mIENvbXBvbmVudD4oXG4gICAgYmFzZTogRW50aXR5QmFzZSxcbiAgICBfY29tcG9uZW50Q2xhc3M6IFNvbWVDb21wb25lbnRDbGFzc1xuICApIHtcbiAgICBjbGFzcyBNZXNoRW50aXR5IGV4dGVuZHMgKGJhc2UuY29uc3RydWN0b3IgYXMgYW55KSB7XG4gICAgICBnZXRNZXNoKCkge1xuICAgICAgICByZXR1cm4gdGhpcy5nZXRDb21wb25lbnRCeUNvbXBvbmVudFRJRChXZWxsS25vd25Db21wb25lbnRUSURzLk1lc2hDb21wb25lbnRUSUQpIGFzIE1lc2hDb21wb25lbnQ7XG4gICAgICB9XG4gICAgfVxuICAgIGFwcGx5TWl4aW5zKGJhc2UsIE1lc2hFbnRpdHkpO1xuICAgIHJldHVybiBiYXNlIGFzIHVua25vd24gYXMgQ29tcG9uZW50VG9Db21wb25lbnRNZXRob2RzPFNvbWVDb21wb25lbnRDbGFzcz4gJiBFbnRpdHlCYXNlO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0EsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxtQkFBbUI7QUFDNUIsU0FBUyxvQkFBb0I7QUFJN0IsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsZUFBZTtBQUN4QixTQUFTLFVBQVU7QUFDbkIsU0FBUyxjQUFjO0FBQ3ZCLFNBQVMsbUJBQW1CO0FBRzVCLFNBQVMsOEJBQThCO0FBT2hDLElBQU0saUJBQU4sTUFBTSx1QkFBc0IsVUFBVTtBQUFBLEVBQXRDO0FBQUE7QUFDTCxTQUFRQSxLQUFjLENBQUMsT0FBTztBQUU5QixTQUFPLGFBQWE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFjcEIsV0FBVyxlQUFlO0FBQ3hCLFdBQU8sdUJBQXVCO0FBQUEsRUFDaEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxlQUE2QjtBQUMvQixXQUFPLHVCQUF1QjtBQUFBLEVBQ2hDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLFFBQVEsTUFBWTtBQTNEdEI7QUE0REksUUFBSSxLQUFLQyxPQUFXLE1BQU07QUFDeEI7QUFBQSxJQUNGO0FBQ0EsUUFBSSxLQUFLQSxJQUFRO0FBQ2YsV0FBS0EsR0FBTyxxQkFBcUIsSUFBSTtBQUFBLElBQ3ZDO0FBQ0EsU0FBS0EsS0FBUztBQUNkLFNBQUssdUJBQXVCLElBQUk7QUFJaEMsZUFBSyxPQUFPLG1CQUFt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QUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBV0EseUJBQ0UsTUFDQSxpQkFDQTtBQUFBLElBQ0EsTUFBTSxtQkFBb0IsS0FBSyxZQUFvQjtBQUFBLE1BQ2pELFVBQVU7QUFDUixlQUFPLEtBQUssMkJBQTJCLHVCQUF1QixnQkFBZ0I7QUFBQSxNQUNoRjtBQUFBLElBQ0Y7QUFDQSxnQkFBWSxNQUFNLFVBQVU7QUFDNUIsV0FBTztBQUFBLEVBQ1Q7QUFDRjtBQS9YYSxlQUtJUCxLQUFpQyxlQUFlLEtBQUs7QUFMekQsZUFNSUMsS0FBaUMsZUFBZSxLQUFLO0FBTnpELGVBT0lFLEtBQWlDLGVBQWUsS0FBSztBQVB6RCxlQVFJQyxLQUFrQyxlQUFlLEtBQUs7QUFSMUQsZUFVSUYsS0FBbUMsZ0JBQWdCLEtBQUs7QUFWNUQsZUFXSU0sS0FBMkM7QUFYckQsSUFBTSxnQkFBTjsiLAogICJuYW1lcyI6IFsiX192aWV3RGVwdGgiLCAiX19tZXNoIiwgIl9fdG1wVmVjdG9yM18wIiwgIl9fdG1wVmVjdG9yM18xIiwgIl9fdG1wTWF0cml4NDRfMCIsICJfX3RtcFZlY3RvcjNfMiIsICJfX3JldHVyblZlY3RvcjMiLCAiX191cGRhdGUzREFQSVZlcnRleERhdGEiLCAiX19lbmdpbmUiLCAiX19lbnRpdHlVaWQiLCAiX19sYXRlc3RQcmltaXRpdmVQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbiJdCn0K
