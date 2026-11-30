// src/foundation/components/Light/LightComponent.ts
import { Component } from "../../core/Component.js";
import { applyMixins } from "../../core/EntityRepository.js";
import { BufferUse } from "../../definitions/BufferUse.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { LightType } from "../../definitions/LightType.js";
import { ProcessStage } from "../../definitions/ProcessStage.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { _getGizmoClass } from "../../gizmos/GizmoRegistry.js";
import { MutableVector3 } from "../../math/index.js";
import { MutableVector4 } from "../../math/MutableVector4.js";
import { Scalar } from "../../math/Scalar.js";
import { Vector3 } from "../../math/Vector3.js";
import { Is } from "../../misc/Is.js";
import { CameraComponent } from "../Camera/CameraComponent.js";
import { TransformComponent } from "../Transform/TransformComponent.js";
import { WellKnownComponentTIDs } from "../WellKnownComponentTIDs.js";
var _LightComponent = class _LightComponent extends Component {
  /**
   * Creates a new LightComponent instance.
   *
   * @param engine - The engine instance
   * @param entityUid - The unique identifier of the entity this component belongs to
   * @param componentSid - The component system identifier
   * @param entityRepository - The entity repository instance
   * @param isReUse - Whether this component is being reused from a pool
   */
  constructor(engine, entityUid, componentSid, entityRepository, isReUse) {
    super(engine, entityUid, componentSid, entityRepository, isReUse);
    this.Gc = LightType.Point;
    this.td = Vector3.fromCopyArray([1, 1, 1]);
    /** The components of the color at the last change, to detect changes of a mutated color object. */
    this.Od = [1, 1, 1];
    this.ud = 1;
    this.Pd = Vector3.fromCopyArray([0, 0, -1]);
    this.vd = Vector3.fromCopyArray([0, 0, -1]);
    this.Ad = 0;
    this.Bd = Math.PI / 4;
    // in radian
    this.wd = -1;
    this.Cd = true;
    this.Dd = 10;
    this.Ed = 0.1;
    this.xd = 0.1;
    this.yd = true;
    this.Fd = -1;
    this.Id = Vector3.zero();
    this.castShadow = false;
    this._lightPosition = MutableVector4.dummy();
    this._lightDirection = MutableVector4.dummy();
    this._lightIntensity = MutableVector4.dummy();
    this._lightProperty = MutableVector4.dummy();
    /** The shadow slot assigned by a ShadowSystem. `undefined` means the default slot (see `_shadowSlot`). */
    this.Gd = void 0;
    this.ia = 0;
    this.Kc = -1;
    this.Kd = -1;
    this.Ld = -1;
    this.submitToAllocation(engine.config.lightComponentCountPerBufferView, isReUse);
    _LightComponent.Hd(engine);
    engine._requestLightClusterSystem();
  }
  /**
   * Gets the number of changes of all light components of the engine (creation, destruction and property changes).
   * The engine and the rendering strategies use it to process and upload the light data only when it changed.
   *
   * @param engine - The engine instance
   * @returns The update count
   */
  static getUpdateCount(engine) {
    var _a;
    return (_a = this.zd.get(engine)) != null ? _a : 0;
  }
  static Hd(engine) {
    var _a;
    this.zd.set(engine, ((_a = this.zd.get(engine)) != null ? _a : 0) + 1);
  }
  /**
   * Cleans up the static data of the engine.
   * @internal
   */
  static _cleanupForEngine(engine) {
    this.zd.delete(engine);
  }
  /**
   * Records a change of a property, so that the light data is recomputed and uploaded.
   */
  rd() {
    this.ia++;
    _LightComponent.Hd(this.c);
  }
  /**
   * Gets the type of the light.
   */
  get type() {
    return this.Gc;
  }
  /**
   * Sets the type of the light.
   */
  set type(value) {
    if (this.Gc !== value) {
      this.Gc = value;
      this.rd();
    }
  }
  /**
   * Gets whether the light is enabled.
   */
  get enable() {
    return this.Cd;
  }
  /**
   * Sets whether the light is enabled. A disabled light does not light anything.
   */
  set enable(value) {
    if (this.Cd !== value) {
      this.Cd = value;
      this.rd();
    }
  }
  /**
   * Gets the inner cone angle of the spot light (in radian).
   */
  get innerConeAngle() {
    return this.Ad;
  }
  /**
   * Sets the inner cone angle of the spot light (in radian).
   */
  set innerConeAngle(value) {
    if (this.Ad !== value) {
      this.Ad = value;
      this.rd();
    }
  }
  /**
   * Gets the outer cone angle of the spot light (in radian).
   */
  get outerConeAngle() {
    return this.Bd;
  }
  /**
   * Sets the outer cone angle of the spot light (in radian).
   */
  set outerConeAngle(value) {
    if (this.Bd !== value) {
      this.Bd = value;
      this.rd();
    }
  }
  /**
   * Gets the component type identifier for LightComponent.
   *
   * @returns The component type identifier
   */
  static get componentTID() {
    return WellKnownComponentTIDs.LightComponentTID;
  }
  /**
   * Gets the component type identifier for this instance.
   *
   * @returns The component type identifier
   */
  get componentTID() {
    return WellKnownComponentTIDs.LightComponentTID;
  }
  /**
   * Gets the current update count of this light component.
   * The update count is incremented whenever the light properties change.
   *
   * @returns The current update count
   */
  get updateCount() {
    return this.ia;
  }
  /**
   * Gets the current direction vector of the light.
   * This direction is calculated based on the transform component's rotation.
   *
   * @returns The normalized direction vector
   */
  get direction() {
    return this.vd;
  }
  /**
   * Sets the intensity of the light.
   *
   * @param value - The intensity value (typically 0.0 to 1.0, but can be higher for HDR)
   */
  set intensity(value) {
    if (this.ud !== value) {
      this.ud = value;
      this.rd();
    }
  }
  /**
   * Gets the intensity of the light.
   *
   * @returns The current intensity value
   */
  get intensity() {
    return this.ud;
  }
  /**
   * Sets the effective range of the light.
   *
   * @remarks
   * This value is used for:
   * - SpotLight shadow camera zFar (when shadow mapping is enabled)
   * - DirectionalLight shadow camera zFar fallback (when range !== -1)
   * - Shading attenuation / light property uniforms
   *
   * Updating this property increments updateCount so dependent systems can react.
   */
  set range(value) {
    if (this.wd !== value) {
      this.wd = value;
      this.rd();
    }
  }
  /**
   * Gets the effective range of the light.
   */
  get range() {
    return this.wd;
  }
  /**
   * Sets the orthographic half-size used for DirectionalLight shadow camera.
   *
   * @remarks
   * CameraComponent syncs to light each frame and uses this to set orthographic extents.
   * Updating this property increments updateCount so camera sync is refreshed.
   */
  set shadowAreaSizeForDirectionalLight(value) {
    if (this.Dd !== value) {
      this.Dd = value;
      this.rd();
    }
  }
  /**
   * Gets the orthographic half-size used for DirectionalLight shadow camera.
   */
  get shadowAreaSizeForDirectionalLight() {
    return this.Dd;
  }
  /**
   * Sets the zNear value used for DirectionalLight shadow camera.
   *
   * @remarks
   * CameraComponent syncs to light each frame and uses this to set zNear.
   * Updating this property increments updateCount so camera sync is refreshed.
   */
  set shadowZNearForDirectionalLight(value) {
    if (this.Ed !== value) {
      this.Ed = value;
      this.rd();
    }
  }
  /**
   * Gets the zNear value used for DirectionalLight shadow camera.
   */
  get shadowZNearForDirectionalLight() {
    return this.Ed;
  }
  /**
   * Sets the zNear value of the SpotLight shadow camera.
   *
   * @remarks
   * A larger zNear makes the perspective depth of the shadow map more linear, which
   * improves the contrast of variance shadow maps. It must stay below the distance
   * from the light to the nearest shadow caster, or that caster is clipped.
   * Setting this property disables the automatic fitting of `ShadowSystem`
   * (`isShadowZNearForSpotLightAuto` becomes false).
   * Updating this property increments updateCount so the camera sync is refreshed.
   */
  set shadowZNearForSpotLight(value) {
    if (this.xd !== value || this.yd) {
      this.xd = value;
      this.yd = false;
      this.rd();
    }
  }
  /**
   * Gets the zNear value used for SpotLight shadow camera.
   */
  get shadowZNearForSpotLight() {
    return this.xd;
  }
  /**
   * Sets the far plane of the paraboloid shadow map of this PointLight.
   *
   * @remarks
   * The far plane normalizes the stored depth. A smaller value keeps the blurred
   * background out of the shadow moments, but receivers farther than the far plane
   * cannot be shaded correctly. -1 (the default) fits it automatically: the light's
   * effective range when available, otherwise the farthest shadow receiver in the scene.
   * Updating this property increments updateCount.
   */
  set pointLightShadowFarPlane(value) {
    if (this.Fd !== value) {
      this.Fd = value;
      this.rd();
    }
  }
  /**
   * Gets the explicit far plane of the PointLight shadow map (-1: automatic).
   */
  get pointLightShadowFarPlane() {
    return this.Fd;
  }
  /**
   * Whether the SpotLight shadow camera zNear is fitted automatically from the
   * distance to the nearest shadow caster.
   */
  get isShadowZNearForSpotLightAuto() {
    return this.yd;
  }
  /**
   * Sets the automatically fitted zNear value. Does nothing when the user set
   * `shadowZNearForSpotLight` explicitly.
   * @internal
   */
  _setShadowZNearForSpotLightAuto(value) {
    if (!this.yd) {
      return;
    }
    if (this.xd !== value) {
      this.xd = value;
      this.rd();
    }
  }
  /**
   * Sets the shadow camera offset for DirectionalLight.
   * This offset is applied to position the shadow camera at the scene center.
   */
  set shadowCameraOffsetForDirectionalLight(value) {
    this.Id = value;
    this.rd();
  }
  /**
   * Gets the shadow camera offset for DirectionalLight.
   */
  get shadowCameraOffsetForDirectionalLight() {
    return this.Id;
  }
  /**
   * Sets the color of the light.
   *
   * @param value - The RGB color vector (values typically 0.0 to 1.0)
   */
  set color(value) {
    this.td = value;
    const last = this.Od;
    if (last[0] !== value.x || last[1] !== value.y || last[2] !== value.z) {
      last[0] = value.x;
      last[1] = value.y;
      last[2] = value.z;
      this.rd();
    }
  }
  /**
   * Gets the color of the light.
   *
   * @returns The RGB color vector
   */
  get color() {
    return this.td;
  }
  /**
   * The index of the shadow data of this light in the per-material shadow arrays
   * (`depthTextureIndexList` and `depthBiasPV`), or -1 when the light has no shadow data.
   *
   * @remarks
   * A ShadowSystem assigns the slots of the lights it manages. Otherwise the slot is the component SID
   * when it is below `Config.maxLightNumber`, which is the convention of manual shadow map setups.
   *
   * @internal
   */
  get _shadowSlot() {
    if (this.Gd !== void 0) {
      return this.Gd;
    }
    return this.componentSID < this.c.config.maxLightNumber ? this.componentSID : -1;
  }
  /**
   * Sets the shadow slot of this light. `undefined` restores the default slot.
   *
   * @internal
   */
  set _shadowSlot(slot) {
    this.Gd = slot;
  }
  /**
   * The world position of the light as uploaded to the GPU (updated in $logic).
   *
   * @internal
   */
  get _lightPositionForGpu() {
    return this._lightPosition;
  }
  /**
   * The world direction of the light as uploaded to the GPU (updated in $logic).
   *
   * @internal
   */
  get _lightDirectionForGpu() {
    return this._lightDirection;
  }
  /**
   * The light property (type, effective range, cos of the inner and outer cone angles) as uploaded to the GPU
   * (updated in $logic).
   *
   * @internal
   */
  get _lightPropertyForGpu() {
    return this._lightProperty;
  }
  /**
   * The intensity of the light (color * intensity) as uploaded to the GPU (updated in $logic).
   *
   * @internal
   */
  get _lightIntensityForGpu() {
    return this._lightIntensity;
  }
  /**
   * Gets the up vector for the light in local space.
   * This is used for light orientation calculations.
   *
   * @returns The up vector (0, 1, 0)
   */
  get _up() {
    return Vector3.fromCopy3(0, 1, 0);
  }
  /**
   * Sets the visibility of the light gizmo in the editor.
   * When enabled, creates and shows a visual representation of the light.
   *
   * @param flg - True to show the gizmo, false to hide it
   */
  set isLightGizmoVisible(flg) {
    if (flg) {
      if (Is.not.defined(this.sd)) {
        this.sd = new (_getGizmoClass("light"))(this.entity.engine, this.entity);
        this.sd._setup();
      }
      this.sd.isVisible = true;
    } else {
      if (Is.defined(this.sd)) {
        this.sd.isVisible = false;
      }
    }
    this.rd();
  }
  /**
   * Gets the visibility state of the light gizmo.
   *
   * @returns True if the gizmo is visible, false otherwise
   */
  get isLightGizmoVisible() {
    if (Is.defined(this.sd)) {
      return this.sd.isVisible;
    }
    return false;
  }
  /**
   * Initializes the light component by loading global data repositories.
   * This method is called during the component loading phase.
   */
  $load() {
    _LightComponent.Jd = this.entity.engine.globalDataRepository.getValue("lightNumber", 0);
    this.moveStageTo(ProcessStage.Logic);
  }
  /**
   * Updates the light gizmo if it exists and is visible.
   * This is called internally during the logic update phase.
   *
   * @private
   */
  Nd() {
    if (Is.defined(this.sd) && this.sd.isSetup && this.isLightGizmoVisible) {
      this.sd._update();
    }
  }
  /**
   * Common logic update method that runs once per frame for all light components.
   * Updates the global light count for the shader system.
   *
   * @static
   */
  static common_$logic({ engine }) {
    const lightComponents = engine.componentRepository.getComponentsWithType(_LightComponent);
    _LightComponent.Jd._v[0] = lightComponents.length;
  }
  /**
   * Re-applies the screen-space scale of the light gizmos after the camera has been updated.
   *
   * The light gizmos keep a constant on-screen size, so they have to be rescaled whenever the
   * camera changes. LightComponent (TID 7) is processed before CameraComponent (TID 9) in the
   * Logic stage, so this is called by the Engine right after the Logic stage has finished,
   * which also covers frames in which the Engine skips the Logic stage entirely.
   *
   * @param engine - The engine whose current camera may have changed
   * @internal
   */
  static _updateLightGizmosByCameraChange(engine) {
    const componentSID = CameraComponent.getCurrent(engine);
    const updateCount = CameraComponent.getCurrentCameraUpdateCount(engine);
    const lastCameraState = _LightComponent.Md.get(engine);
    if (lastCameraState != null && lastCameraState.componentSID === componentSID && lastCameraState.updateCount === updateCount) {
      return;
    }
    _LightComponent.Md.set(engine, { componentSID, updateCount });
    const lightComponents = engine.componentRepository.getComponentsWithType(_LightComponent);
    for (const lightComponent of lightComponents) {
      lightComponent.Nd();
    }
  }
  /**
   * Updates the light component's state and uploads data to the GPU.
   * This method calculates the light direction, position, and properties,
   * then stores them in global data arrays for shader access.
   *
   * @remarks
   * This method implements performance optimization by checking update counts
   * to avoid unnecessary recalculations when nothing has changed.
   */
  $logic() {
    const rangeScale = this.c.config.lightRangeScale;
    if (TransformComponent.getUpdateCount(this.c) === this.Kd && this.Kc === this.ia && this.Ld === rangeScale) {
      return;
    }
    const sceneGraphComponent = this.entity.getSceneGraph();
    if (this.type === LightType.Spot || this.type === LightType.Directional) {
      this.vd = sceneGraphComponent.normalMatrixInner.multiplyVector(this.Pd);
      this._lightDirection._v[0] = this.vd.x;
      this._lightDirection._v[1] = this.vd.y;
      this._lightDirection._v[2] = this.vd.z;
    }
    const innerConeCos = Math.cos(this.innerConeAngle);
    const outerConeCos = Math.cos(this.outerConeAngle);
    const lightPosition = sceneGraphComponent.worldPosition;
    this._lightPosition._v[0] = lightPosition.x;
    this._lightPosition._v[1] = lightPosition.y;
    this._lightPosition._v[2] = lightPosition.z;
    const effectiveRange = this.Qd();
    const isRangedLocalLight = (this.type === LightType.Point || this.type === LightType.Spot) && effectiveRange > 0;
    const intensityScale = isRangedLocalLight ? _LightComponent.Rd(rangeScale) : 1;
    const appliedRangeScale = isRangedLocalLight ? rangeScale : 1;
    this._lightIntensity._v[0] = this.td.x * this.ud * intensityScale;
    this._lightIntensity._v[1] = this.td.y * this.ud * intensityScale;
    this._lightIntensity._v[2] = this.td.z * this.ud * intensityScale;
    this._lightProperty._v[0] = this.enable ? this.type.index : -1;
    this._lightProperty._v[1] = effectiveRange * appliedRangeScale;
    this._lightProperty._v[2] = innerConeCos;
    this._lightProperty._v[3] = outerConeCos;
    this.Nd();
    this.Kd = TransformComponent.getUpdateCount(this.c);
    this.Kc = this.ia;
    this.Ld = rangeScale;
  }
  /**
   * Returns the intensity factor that compensates the shortened range. The factors are the measured brightness
   * balance of the Sponza scene: 0.9 -> 1.16 and 0.8 -> 1.35. Values in between interpolate; below 0.8 the last
   * slope continues. A constant factor compensates the range window approximately, not exactly.
   */
  static Rd(rangeScale) {
    if (rangeScale >= 1) {
      return 1;
    }
    if (rangeScale >= 0.9) {
      return 1 + (1 - rangeScale) * 1.6;
    }
    if (rangeScale >= 0.8) {
      return 1.16 + (0.9 - rangeScale) * 1.9;
    }
    return 1.35 + (0.8 - rangeScale) * 1.9;
  }
  /**
   * Returns the range used for shading. Point and spot lights without a range get an automatic range
   * when `Config.lightAutoRangeThreshold` is greater than 0.
   */
  Qd() {
    const threshold = this.c.config.lightAutoRangeThreshold;
    if (this.wd > 0 || !(threshold > 0) || this.type !== LightType.Point && this.type !== LightType.Spot) {
      return this.wd;
    }
    const maxIntensity = Math.max(this.td.x, this.td.y, this.td.z) * this.ud;
    return Math.max(Math.sqrt(Math.max(maxIntensity, 0) / threshold), 1e-6);
  }
  /**
   * Cleans up the light component when it's being destroyed.
   * Destroys the light gizmo so that it does not stay in the scene after the light
   * entity (or only its LightComponent) is removed, and resets the light intensity
   * values in the global data arrays.
   *
   * @override
   */
  _destroy() {
    var _a;
    (_a = this.sd) == null ? void 0 : _a._destroy();
    this.sd = void 0;
    super._destroy();
    _LightComponent.Hd(this.c);
  }
  /**
   * Gets the entity that owns this light component.
   *
   * @returns The light entity instance with light-specific methods
   */
  get entity() {
    return this.c.entityRepository.getEntity(this.Qb);
  }
  /**
   * Adds light-specific methods to an entity class through mixin composition.
   * This method extends the base entity with light component functionality.
   *
   * @template EntityBase - The base entity type
   * @template SomeComponentClass - The component class type
   * @param base - The base entity instance to extend
   * @param _componentClass - The component class (unused but required for type compatibility)
   * @returns The extended entity with light component methods
   */
  addThisComponentToEntity(base, _componentClass) {
    class LightEntity extends base.constructor {
      getLight() {
        return this.getComponentByComponentTID(WellKnownComponentTIDs.LightComponentTID);
      }
    }
    applyMixins(base, LightEntity);
    return base;
  }
};
_LightComponent.Jd = Scalar.zero();
/** The number of changes of all light components, per engine. */
_LightComponent.zd = /* @__PURE__ */ new Map();
/** The camera component SID and update count last applied to the light gizmos, per engine. */
_LightComponent.Md = /* @__PURE__ */ new Map();
var LightComponent = _LightComponent;
LightComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "lightPosition",
  dataClassType: MutableVector3,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Vec3,
  componentType: ComponentType.Float,
  initValues: [0, 0, 0]
});
LightComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "lightDirection",
  dataClassType: MutableVector3,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Vec3,
  componentType: ComponentType.Float,
  initValues: [0, 0, 0]
});
LightComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "lightIntensity",
  dataClassType: MutableVector3,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Vec3,
  componentType: ComponentType.Float,
  initValues: [0, 0, 0]
});
LightComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "lightProperty",
  dataClassType: MutableVector4,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Vec4,
  componentType: ComponentType.Float,
  initValues: [-1, 0, 0, 0]
});
export {
  LightComponent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29tcG9uZW50cy9MaWdodC9MaWdodENvbXBvbmVudC50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDb21wb25lbnRTSUQsIENvbXBvbmVudFRJRCwgRW50aXR5VUlEIH0gZnJvbSAnLi4vLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29yZS9Db21wb25lbnQnO1xuaW1wb3J0IHR5cGUgeyBJRW50aXR5IH0gZnJvbSAnLi4vLi4vY29yZS9FbnRpdHknO1xuaW1wb3J0IHsgYXBwbHlNaXhpbnMsIHR5cGUgRW50aXR5UmVwb3NpdG9yeSB9IGZyb20gJy4uLy4uL2NvcmUvRW50aXR5UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9CdWZmZXJVc2UnO1xuaW1wb3J0IHsgQ29tcG9uZW50VHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IExpZ2h0VHlwZSwgdHlwZSBMaWdodFR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvTGlnaHRUeXBlJztcbmltcG9ydCB7IFByb2Nlc3NTdGFnZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1Byb2Nlc3NTdGFnZSc7XG5pbXBvcnQgeyBTaGFkZXJUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBfZ2V0R2l6bW9DbGFzcyB9IGZyb20gJy4uLy4uL2dpem1vcy9HaXptb1JlZ2lzdHJ5JztcbmltcG9ydCB0eXBlIHsgTGlnaHRHaXptbyB9IGZyb20gJy4uLy4uL2dpem1vcy9MaWdodEdpem1vJztcbmltcG9ydCB0eXBlIHsgSUxpZ2h0RW50aXR5IH0gZnJvbSAnLi4vLi4vaGVscGVycy9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgTXV0YWJsZVZlY3RvcjMgfSBmcm9tICcuLi8uLi9tYXRoJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3I0IH0gZnJvbSAnLi4vLi4vbWF0aC9NdXRhYmxlVmVjdG9yNCc7XG5pbXBvcnQgeyBTY2FsYXIgfSBmcm9tICcuLi8uLi9tYXRoL1NjYWxhcic7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vLi4vbWlzYy9Jcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kcyB9IGZyb20gJy4uL0NvbXBvbmVudFR5cGVzJztcbmltcG9ydCB7IFRyYW5zZm9ybUNvbXBvbmVudCB9IGZyb20gJy4uL1RyYW5zZm9ybS9UcmFuc2Zvcm1Db21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL1dlbGxLbm93bkNvbXBvbmVudFRJRHMnO1xuXG4vKipcbiAqIFRoZSBDb21wb25lbnQgdGhhdCByZXByZXNlbnRzIGEgbGlnaHQuXG4gKlxuICogQHJlbWFya3NcbiAqIHRoZSBsaWdodCBsb29rcyB0b3dhcmRzIHRoZSBsb2NhbCAtWiBheGlzIGluIHJpZ2h0IGhhbmQgY29vcmRpbmF0ZSBzeXN0ZW0uXG4gKi9cbmV4cG9ydCBjbGFzcyBMaWdodENvbXBvbmVudCBleHRlbmRzIENvbXBvbmVudCB7XG4gIHByaXZhdGUgX190eXBlID0gTGlnaHRUeXBlLlBvaW50O1xuICBwcml2YXRlIF9fY29sb3IgPSBWZWN0b3IzLmZyb21Db3B5QXJyYXkoWzEsIDEsIDFdKTtcbiAgLyoqIFRoZSBjb21wb25lbnRzIG9mIHRoZSBjb2xvciBhdCB0aGUgbGFzdCBjaGFuZ2UsIHRvIGRldGVjdCBjaGFuZ2VzIG9mIGEgbXV0YXRlZCBjb2xvciBvYmplY3QuICovXG4gIHByaXZhdGUgX19sYXN0Q29sb3IgPSBbMSwgMSwgMV07XG4gIHByaXZhdGUgX19pbnRlbnNpdHkgPSAxO1xuICBwcml2YXRlIHJlYWRvbmx5IF9faW5pdGlhbERpcmVjdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMCwgMCwgLTFdKTtcbiAgcHJpdmF0ZSBfX2RpcmVjdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMCwgMCwgLTFdKTtcbiAgcHJpdmF0ZSBfX2lubmVyQ29uZUFuZ2xlID0gMC4wO1xuICBwcml2YXRlIF9fb3V0ZXJDb25lQW5nbGUgPSBNYXRoLlBJIC8gNC4wOyAvLyBpbiByYWRpYW5cbiAgcHJpdmF0ZSBfX3JhbmdlID0gLTE7XG4gIHByaXZhdGUgX19lbmFibGUgPSB0cnVlO1xuICBwcml2YXRlIF9fc2hhZG93QXJlYVNpemVGb3JEaXJlY3Rpb25hbExpZ2h0ID0gMTA7XG4gIHByaXZhdGUgX19zaGFkb3daTmVhckZvckRpcmVjdGlvbmFsTGlnaHQgPSAwLjE7XG4gIHByaXZhdGUgX19zaGFkb3daTmVhckZvclNwb3RMaWdodCA9IDAuMTtcbiAgcHJpdmF0ZSBfX2lzU2hhZG93Wk5lYXJGb3JTcG90TGlnaHRBdXRvID0gdHJ1ZTtcbiAgcHJpdmF0ZSBfX3BvaW50TGlnaHRTaGFkb3dGYXJQbGFuZSA9IC0xO1xuICBwcml2YXRlIF9fc2hhZG93Q2FtZXJhT2Zmc2V0Rm9yRGlyZWN0aW9uYWxMaWdodCA9IFZlY3RvcjMuemVybygpO1xuICBwdWJsaWMgY2FzdFNoYWRvdyA9IGZhbHNlO1xuICBwcml2YXRlIF9saWdodFBvc2l0aW9uID0gTXV0YWJsZVZlY3RvcjQuZHVtbXkoKTtcbiAgcHJpdmF0ZSBfbGlnaHREaXJlY3Rpb24gPSBNdXRhYmxlVmVjdG9yNC5kdW1teSgpO1xuICBwcml2YXRlIF9saWdodEludGVuc2l0eSA9IE11dGFibGVWZWN0b3I0LmR1bW15KCk7XG4gIHByaXZhdGUgX2xpZ2h0UHJvcGVydHkgPSBNdXRhYmxlVmVjdG9yNC5kdW1teSgpO1xuICBwcml2YXRlIHN0YXRpYyBfX2xpZ2h0TnVtYmVyID0gU2NhbGFyLnplcm8oKTtcbiAgcHJpdmF0ZSBfX2xpZ2h0R2l6bW8/OiBMaWdodEdpem1vO1xuICAvKiogVGhlIHNoYWRvdyBzbG90IGFzc2lnbmVkIGJ5IGEgU2hhZG93U3lzdGVtLiBgdW5kZWZpbmVkYCBtZWFucyB0aGUgZGVmYXVsdCBzbG90IChzZWUgYF9zaGFkb3dTbG90YCkuICovXG4gIHByaXZhdGUgX19zaGFkb3dTbG90OiBudW1iZXIgfCB1bmRlZmluZWQgPSB1bmRlZmluZWQ7XG5cbiAgcHJpdmF0ZSBfX3VwZGF0ZUNvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX2xhc3RVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFRyYW5zZm9ybVVwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0UmFuZ2VTY2FsZSA9IC0xO1xuICAvKiogVGhlIG51bWJlciBvZiBjaGFuZ2VzIG9mIGFsbCBsaWdodCBjb21wb25lbnRzLCBwZXIgZW5naW5lLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3VwZGF0ZUNvdW50TWFwOiBNYXA8RW5naW5lLCBudW1iZXI+ID0gbmV3IE1hcCgpO1xuICAvKiogVGhlIGNhbWVyYSBjb21wb25lbnQgU0lEIGFuZCB1cGRhdGUgY291bnQgbGFzdCBhcHBsaWVkIHRvIHRoZSBsaWdodCBnaXptb3MsIHBlciBlbmdpbmUuICovXG4gIHByaXZhdGUgc3RhdGljIF9fbGFzdEdpem1vQ2FtZXJhU3RhdGVNYXA6IE1hcDxFbmdpbmUsIHsgY29tcG9uZW50U0lEOiBDb21wb25lbnRTSUQ7IHVwZGF0ZUNvdW50OiBudW1iZXIgfT4gPVxuICAgIG5ldyBNYXAoKTtcblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyBMaWdodENvbXBvbmVudCBpbnN0YW5jZS5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGVudGl0eVVpZCAtIFRoZSB1bmlxdWUgaWRlbnRpZmllciBvZiB0aGUgZW50aXR5IHRoaXMgY29tcG9uZW50IGJlbG9uZ3MgdG9cbiAgICogQHBhcmFtIGNvbXBvbmVudFNpZCAtIFRoZSBjb21wb25lbnQgc3lzdGVtIGlkZW50aWZpZXJcbiAgICogQHBhcmFtIGVudGl0eVJlcG9zaXRvcnkgLSBUaGUgZW50aXR5IHJlcG9zaXRvcnkgaW5zdGFuY2VcbiAgICogQHBhcmFtIGlzUmVVc2UgLSBXaGV0aGVyIHRoaXMgY29tcG9uZW50IGlzIGJlaW5nIHJldXNlZCBmcm9tIGEgcG9vbFxuICAgKi9cbiAgY29uc3RydWN0b3IoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgZW50aXR5VWlkOiBFbnRpdHlVSUQsXG4gICAgY29tcG9uZW50U2lkOiBDb21wb25lbnRTSUQsXG4gICAgZW50aXR5UmVwb3NpdG9yeTogRW50aXR5UmVwb3NpdG9yeSxcbiAgICBpc1JlVXNlOiBib29sZWFuXG4gICkge1xuICAgIHN1cGVyKGVuZ2luZSwgZW50aXR5VWlkLCBjb21wb25lbnRTaWQsIGVudGl0eVJlcG9zaXRvcnksIGlzUmVVc2UpO1xuXG4gICAgdGhpcy5zdWJtaXRUb0FsbG9jYXRpb24oZW5naW5lLmNvbmZpZy5saWdodENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldywgaXNSZVVzZSk7XG4gICAgTGlnaHRDb21wb25lbnQuX19pbmNyZW1lbnRVcGRhdGVDb3VudChlbmdpbmUpO1xuICAgIC8vIFRoZSBsaWdodCBjbHVzdGVyIHN5c3RlbSBpcyBuZWVkZWQgb25seSB3aGVuIHRoZSBzY2VuZSBoYXMgbGlnaHRzOyBsb2FkIGl0IGJlZm9yZSB0aGUgcmVuZGVyIGxvb3Agc3RhcnRzLlxuICAgIGVuZ2luZS5fcmVxdWVzdExpZ2h0Q2x1c3RlclN5c3RlbSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG51bWJlciBvZiBjaGFuZ2VzIG9mIGFsbCBsaWdodCBjb21wb25lbnRzIG9mIHRoZSBlbmdpbmUgKGNyZWF0aW9uLCBkZXN0cnVjdGlvbiBhbmQgcHJvcGVydHkgY2hhbmdlcykuXG4gICAqIFRoZSBlbmdpbmUgYW5kIHRoZSByZW5kZXJpbmcgc3RyYXRlZ2llcyB1c2UgaXQgdG8gcHJvY2VzcyBhbmQgdXBsb2FkIHRoZSBsaWdodCBkYXRhIG9ubHkgd2hlbiBpdCBjaGFuZ2VkLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcmV0dXJucyBUaGUgdXBkYXRlIGNvdW50XG4gICAqL1xuICBzdGF0aWMgZ2V0VXBkYXRlQ291bnQoZW5naW5lOiBFbmdpbmUpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fdXBkYXRlQ291bnRNYXAuZ2V0KGVuZ2luZSkgPz8gMDtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9faW5jcmVtZW50VXBkYXRlQ291bnQoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnRNYXAuc2V0KGVuZ2luZSwgKHRoaXMuX191cGRhdGVDb3VudE1hcC5nZXQoZW5naW5lKSA/PyAwKSArIDEpO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFucyB1cCB0aGUgc3RhdGljIGRhdGEgb2YgdGhlIGVuZ2luZS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2NsZWFudXBGb3JFbmdpbmUoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnRNYXAuZGVsZXRlKGVuZ2luZSk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkcyBhIGNoYW5nZSBvZiBhIHByb3BlcnR5LCBzbyB0aGF0IHRoZSBsaWdodCBkYXRhIGlzIHJlY29tcHV0ZWQgYW5kIHVwbG9hZGVkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX21hcmtVcGRhdGVkKCkge1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICAgIExpZ2h0Q29tcG9uZW50Ll9faW5jcmVtZW50VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdHlwZSBvZiB0aGUgbGlnaHQuXG4gICAqL1xuICBnZXQgdHlwZSgpOiBMaWdodFR5cGVFbnVtIHtcbiAgICByZXR1cm4gdGhpcy5fX3R5cGU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdHlwZSBvZiB0aGUgbGlnaHQuXG4gICAqL1xuICBzZXQgdHlwZSh2YWx1ZTogTGlnaHRUeXBlRW51bSkge1xuICAgIGlmICh0aGlzLl9fdHlwZSAhPT0gdmFsdWUpIHtcbiAgICAgIHRoaXMuX190eXBlID0gdmFsdWU7XG4gICAgICB0aGlzLl9fbWFya1VwZGF0ZWQoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB3aGV0aGVyIHRoZSBsaWdodCBpcyBlbmFibGVkLlxuICAgKi9cbiAgZ2V0IGVuYWJsZSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2VuYWJsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHdoZXRoZXIgdGhlIGxpZ2h0IGlzIGVuYWJsZWQuIEEgZGlzYWJsZWQgbGlnaHQgZG9lcyBub3QgbGlnaHQgYW55dGhpbmcuXG4gICAqL1xuICBzZXQgZW5hYmxlKHZhbHVlOiBib29sZWFuKSB7XG4gICAgaWYgKHRoaXMuX19lbmFibGUgIT09IHZhbHVlKSB7XG4gICAgICB0aGlzLl9fZW5hYmxlID0gdmFsdWU7XG4gICAgICB0aGlzLl9fbWFya1VwZGF0ZWQoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5uZXIgY29uZSBhbmdsZSBvZiB0aGUgc3BvdCBsaWdodCAoaW4gcmFkaWFuKS5cbiAgICovXG4gIGdldCBpbm5lckNvbmVBbmdsZSgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9faW5uZXJDb25lQW5nbGU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgaW5uZXIgY29uZSBhbmdsZSBvZiB0aGUgc3BvdCBsaWdodCAoaW4gcmFkaWFuKS5cbiAgICovXG4gIHNldCBpbm5lckNvbmVBbmdsZSh2YWx1ZTogbnVtYmVyKSB7XG4gICAgaWYgKHRoaXMuX19pbm5lckNvbmVBbmdsZSAhPT0gdmFsdWUpIHtcbiAgICAgIHRoaXMuX19pbm5lckNvbmVBbmdsZSA9IHZhbHVlO1xuICAgICAgdGhpcy5fX21hcmtVcGRhdGVkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG91dGVyIGNvbmUgYW5nbGUgb2YgdGhlIHNwb3QgbGlnaHQgKGluIHJhZGlhbikuXG4gICAqL1xuICBnZXQgb3V0ZXJDb25lQW5nbGUoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX291dGVyQ29uZUFuZ2xlO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIG91dGVyIGNvbmUgYW5nbGUgb2YgdGhlIHNwb3QgbGlnaHQgKGluIHJhZGlhbikuXG4gICAqL1xuICBzZXQgb3V0ZXJDb25lQW5nbGUodmFsdWU6IG51bWJlcikge1xuICAgIGlmICh0aGlzLl9fb3V0ZXJDb25lQW5nbGUgIT09IHZhbHVlKSB7XG4gICAgICB0aGlzLl9fb3V0ZXJDb25lQW5nbGUgPSB2YWx1ZTtcbiAgICAgIHRoaXMuX19tYXJrVXBkYXRlZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb21wb25lbnQgdHlwZSBpZGVudGlmaWVyIGZvciBMaWdodENvbXBvbmVudC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGNvbXBvbmVudCB0eXBlIGlkZW50aWZpZXJcbiAgICovXG4gIHN0YXRpYyBnZXQgY29tcG9uZW50VElEKCkge1xuICAgIHJldHVybiBXZWxsS25vd25Db21wb25lbnRUSURzLkxpZ2h0Q29tcG9uZW50VElEO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbXBvbmVudCB0eXBlIGlkZW50aWZpZXIgZm9yIHRoaXMgaW5zdGFuY2UuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBjb21wb25lbnQgdHlwZSBpZGVudGlmaWVyXG4gICAqL1xuICBnZXQgY29tcG9uZW50VElEKCk6IENvbXBvbmVudFRJRCB7XG4gICAgcmV0dXJuIFdlbGxLbm93bkNvbXBvbmVudFRJRHMuTGlnaHRDb21wb25lbnRUSUQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCB1cGRhdGUgY291bnQgb2YgdGhpcyBsaWdodCBjb21wb25lbnQuXG4gICAqIFRoZSB1cGRhdGUgY291bnQgaXMgaW5jcmVtZW50ZWQgd2hlbmV2ZXIgdGhlIGxpZ2h0IHByb3BlcnRpZXMgY2hhbmdlLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgY3VycmVudCB1cGRhdGUgY291bnRcbiAgICovXG4gIGdldCB1cGRhdGVDb3VudCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3VwZGF0ZUNvdW50O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgZGlyZWN0aW9uIHZlY3RvciBvZiB0aGUgbGlnaHQuXG4gICAqIFRoaXMgZGlyZWN0aW9uIGlzIGNhbGN1bGF0ZWQgYmFzZWQgb24gdGhlIHRyYW5zZm9ybSBjb21wb25lbnQncyByb3RhdGlvbi5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIG5vcm1hbGl6ZWQgZGlyZWN0aW9uIHZlY3RvclxuICAgKi9cbiAgZ2V0IGRpcmVjdGlvbigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2RpcmVjdGlvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBpbnRlbnNpdHkgb2YgdGhlIGxpZ2h0LlxuICAgKlxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgaW50ZW5zaXR5IHZhbHVlICh0eXBpY2FsbHkgMC4wIHRvIDEuMCwgYnV0IGNhbiBiZSBoaWdoZXIgZm9yIEhEUilcbiAgICovXG4gIHNldCBpbnRlbnNpdHkodmFsdWU6IG51bWJlcikge1xuICAgIGlmICh0aGlzLl9faW50ZW5zaXR5ICE9PSB2YWx1ZSkge1xuICAgICAgdGhpcy5fX2ludGVuc2l0eSA9IHZhbHVlO1xuICAgICAgdGhpcy5fX21hcmtVcGRhdGVkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGludGVuc2l0eSBvZiB0aGUgbGlnaHQuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBjdXJyZW50IGludGVuc2l0eSB2YWx1ZVxuICAgKi9cbiAgZ2V0IGludGVuc2l0eSgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9faW50ZW5zaXR5O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGVmZmVjdGl2ZSByYW5nZSBvZiB0aGUgbGlnaHQuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgdmFsdWUgaXMgdXNlZCBmb3I6XG4gICAqIC0gU3BvdExpZ2h0IHNoYWRvdyBjYW1lcmEgekZhciAod2hlbiBzaGFkb3cgbWFwcGluZyBpcyBlbmFibGVkKVxuICAgKiAtIERpcmVjdGlvbmFsTGlnaHQgc2hhZG93IGNhbWVyYSB6RmFyIGZhbGxiYWNrICh3aGVuIHJhbmdlICE9PSAtMSlcbiAgICogLSBTaGFkaW5nIGF0dGVudWF0aW9uIC8gbGlnaHQgcHJvcGVydHkgdW5pZm9ybXNcbiAgICpcbiAgICogVXBkYXRpbmcgdGhpcyBwcm9wZXJ0eSBpbmNyZW1lbnRzIHVwZGF0ZUNvdW50IHNvIGRlcGVuZGVudCBzeXN0ZW1zIGNhbiByZWFjdC5cbiAgICovXG4gIHNldCByYW5nZSh2YWx1ZTogbnVtYmVyKSB7XG4gICAgaWYgKHRoaXMuX19yYW5nZSAhPT0gdmFsdWUpIHtcbiAgICAgIHRoaXMuX19yYW5nZSA9IHZhbHVlO1xuICAgICAgdGhpcy5fX21hcmtVcGRhdGVkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGVmZmVjdGl2ZSByYW5nZSBvZiB0aGUgbGlnaHQuXG4gICAqL1xuICBnZXQgcmFuZ2UoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX3JhbmdlO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIG9ydGhvZ3JhcGhpYyBoYWxmLXNpemUgdXNlZCBmb3IgRGlyZWN0aW9uYWxMaWdodCBzaGFkb3cgY2FtZXJhLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBDYW1lcmFDb21wb25lbnQgc3luY3MgdG8gbGlnaHQgZWFjaCBmcmFtZSBhbmQgdXNlcyB0aGlzIHRvIHNldCBvcnRob2dyYXBoaWMgZXh0ZW50cy5cbiAgICogVXBkYXRpbmcgdGhpcyBwcm9wZXJ0eSBpbmNyZW1lbnRzIHVwZGF0ZUNvdW50IHNvIGNhbWVyYSBzeW5jIGlzIHJlZnJlc2hlZC5cbiAgICovXG4gIHNldCBzaGFkb3dBcmVhU2l6ZUZvckRpcmVjdGlvbmFsTGlnaHQodmFsdWU6IG51bWJlcikge1xuICAgIGlmICh0aGlzLl9fc2hhZG93QXJlYVNpemVGb3JEaXJlY3Rpb25hbExpZ2h0ICE9PSB2YWx1ZSkge1xuICAgICAgdGhpcy5fX3NoYWRvd0FyZWFTaXplRm9yRGlyZWN0aW9uYWxMaWdodCA9IHZhbHVlO1xuICAgICAgdGhpcy5fX21hcmtVcGRhdGVkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG9ydGhvZ3JhcGhpYyBoYWxmLXNpemUgdXNlZCBmb3IgRGlyZWN0aW9uYWxMaWdodCBzaGFkb3cgY2FtZXJhLlxuICAgKi9cbiAgZ2V0IHNoYWRvd0FyZWFTaXplRm9yRGlyZWN0aW9uYWxMaWdodCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZG93QXJlYVNpemVGb3JEaXJlY3Rpb25hbExpZ2h0O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHpOZWFyIHZhbHVlIHVzZWQgZm9yIERpcmVjdGlvbmFsTGlnaHQgc2hhZG93IGNhbWVyYS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogQ2FtZXJhQ29tcG9uZW50IHN5bmNzIHRvIGxpZ2h0IGVhY2ggZnJhbWUgYW5kIHVzZXMgdGhpcyB0byBzZXQgek5lYXIuXG4gICAqIFVwZGF0aW5nIHRoaXMgcHJvcGVydHkgaW5jcmVtZW50cyB1cGRhdGVDb3VudCBzbyBjYW1lcmEgc3luYyBpcyByZWZyZXNoZWQuXG4gICAqL1xuICBzZXQgc2hhZG93Wk5lYXJGb3JEaXJlY3Rpb25hbExpZ2h0KHZhbHVlOiBudW1iZXIpIHtcbiAgICBpZiAodGhpcy5fX3NoYWRvd1pOZWFyRm9yRGlyZWN0aW9uYWxMaWdodCAhPT0gdmFsdWUpIHtcbiAgICAgIHRoaXMuX19zaGFkb3daTmVhckZvckRpcmVjdGlvbmFsTGlnaHQgPSB2YWx1ZTtcbiAgICAgIHRoaXMuX19tYXJrVXBkYXRlZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB6TmVhciB2YWx1ZSB1c2VkIGZvciBEaXJlY3Rpb25hbExpZ2h0IHNoYWRvdyBjYW1lcmEuXG4gICAqL1xuICBnZXQgc2hhZG93Wk5lYXJGb3JEaXJlY3Rpb25hbExpZ2h0KCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19zaGFkb3daTmVhckZvckRpcmVjdGlvbmFsTGlnaHQ7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgek5lYXIgdmFsdWUgb2YgdGhlIFNwb3RMaWdodCBzaGFkb3cgY2FtZXJhLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBBIGxhcmdlciB6TmVhciBtYWtlcyB0aGUgcGVyc3BlY3RpdmUgZGVwdGggb2YgdGhlIHNoYWRvdyBtYXAgbW9yZSBsaW5lYXIsIHdoaWNoXG4gICAqIGltcHJvdmVzIHRoZSBjb250cmFzdCBvZiB2YXJpYW5jZSBzaGFkb3cgbWFwcy4gSXQgbXVzdCBzdGF5IGJlbG93IHRoZSBkaXN0YW5jZVxuICAgKiBmcm9tIHRoZSBsaWdodCB0byB0aGUgbmVhcmVzdCBzaGFkb3cgY2FzdGVyLCBvciB0aGF0IGNhc3RlciBpcyBjbGlwcGVkLlxuICAgKiBTZXR0aW5nIHRoaXMgcHJvcGVydHkgZGlzYWJsZXMgdGhlIGF1dG9tYXRpYyBmaXR0aW5nIG9mIGBTaGFkb3dTeXN0ZW1gXG4gICAqIChgaXNTaGFkb3daTmVhckZvclNwb3RMaWdodEF1dG9gIGJlY29tZXMgZmFsc2UpLlxuICAgKiBVcGRhdGluZyB0aGlzIHByb3BlcnR5IGluY3JlbWVudHMgdXBkYXRlQ291bnQgc28gdGhlIGNhbWVyYSBzeW5jIGlzIHJlZnJlc2hlZC5cbiAgICovXG4gIHNldCBzaGFkb3daTmVhckZvclNwb3RMaWdodCh2YWx1ZTogbnVtYmVyKSB7XG4gICAgaWYgKHRoaXMuX19zaGFkb3daTmVhckZvclNwb3RMaWdodCAhPT0gdmFsdWUgfHwgdGhpcy5fX2lzU2hhZG93Wk5lYXJGb3JTcG90TGlnaHRBdXRvKSB7XG4gICAgICB0aGlzLl9fc2hhZG93Wk5lYXJGb3JTcG90TGlnaHQgPSB2YWx1ZTtcbiAgICAgIHRoaXMuX19pc1NoYWRvd1pOZWFyRm9yU3BvdExpZ2h0QXV0byA9IGZhbHNlO1xuICAgICAgdGhpcy5fX21hcmtVcGRhdGVkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHpOZWFyIHZhbHVlIHVzZWQgZm9yIFNwb3RMaWdodCBzaGFkb3cgY2FtZXJhLlxuICAgKi9cbiAgZ2V0IHNoYWRvd1pOZWFyRm9yU3BvdExpZ2h0KCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19zaGFkb3daTmVhckZvclNwb3RMaWdodDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBmYXIgcGxhbmUgb2YgdGhlIHBhcmFib2xvaWQgc2hhZG93IG1hcCBvZiB0aGlzIFBvaW50TGlnaHQuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoZSBmYXIgcGxhbmUgbm9ybWFsaXplcyB0aGUgc3RvcmVkIGRlcHRoLiBBIHNtYWxsZXIgdmFsdWUga2VlcHMgdGhlIGJsdXJyZWRcbiAgICogYmFja2dyb3VuZCBvdXQgb2YgdGhlIHNoYWRvdyBtb21lbnRzLCBidXQgcmVjZWl2ZXJzIGZhcnRoZXIgdGhhbiB0aGUgZmFyIHBsYW5lXG4gICAqIGNhbm5vdCBiZSBzaGFkZWQgY29ycmVjdGx5LiAtMSAodGhlIGRlZmF1bHQpIGZpdHMgaXQgYXV0b21hdGljYWxseTogdGhlIGxpZ2h0J3NcbiAgICogZWZmZWN0aXZlIHJhbmdlIHdoZW4gYXZhaWxhYmxlLCBvdGhlcndpc2UgdGhlIGZhcnRoZXN0IHNoYWRvdyByZWNlaXZlciBpbiB0aGUgc2NlbmUuXG4gICAqIFVwZGF0aW5nIHRoaXMgcHJvcGVydHkgaW5jcmVtZW50cyB1cGRhdGVDb3VudC5cbiAgICovXG4gIHNldCBwb2ludExpZ2h0U2hhZG93RmFyUGxhbmUodmFsdWU6IG51bWJlcikge1xuICAgIGlmICh0aGlzLl9fcG9pbnRMaWdodFNoYWRvd0ZhclBsYW5lICE9PSB2YWx1ZSkge1xuICAgICAgdGhpcy5fX3BvaW50TGlnaHRTaGFkb3dGYXJQbGFuZSA9IHZhbHVlO1xuICAgICAgdGhpcy5fX21hcmtVcGRhdGVkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGV4cGxpY2l0IGZhciBwbGFuZSBvZiB0aGUgUG9pbnRMaWdodCBzaGFkb3cgbWFwICgtMTogYXV0b21hdGljKS5cbiAgICovXG4gIGdldCBwb2ludExpZ2h0U2hhZG93RmFyUGxhbmUoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX3BvaW50TGlnaHRTaGFkb3dGYXJQbGFuZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBTcG90TGlnaHQgc2hhZG93IGNhbWVyYSB6TmVhciBpcyBmaXR0ZWQgYXV0b21hdGljYWxseSBmcm9tIHRoZVxuICAgKiBkaXN0YW5jZSB0byB0aGUgbmVhcmVzdCBzaGFkb3cgY2FzdGVyLlxuICAgKi9cbiAgZ2V0IGlzU2hhZG93Wk5lYXJGb3JTcG90TGlnaHRBdXRvKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9faXNTaGFkb3daTmVhckZvclNwb3RMaWdodEF1dG87XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgYXV0b21hdGljYWxseSBmaXR0ZWQgek5lYXIgdmFsdWUuIERvZXMgbm90aGluZyB3aGVuIHRoZSB1c2VyIHNldFxuICAgKiBgc2hhZG93Wk5lYXJGb3JTcG90TGlnaHRgIGV4cGxpY2l0bHkuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3NldFNoYWRvd1pOZWFyRm9yU3BvdExpZ2h0QXV0byh2YWx1ZTogbnVtYmVyKSB7XG4gICAgaWYgKCF0aGlzLl9faXNTaGFkb3daTmVhckZvclNwb3RMaWdodEF1dG8pIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19zaGFkb3daTmVhckZvclNwb3RMaWdodCAhPT0gdmFsdWUpIHtcbiAgICAgIHRoaXMuX19zaGFkb3daTmVhckZvclNwb3RMaWdodCA9IHZhbHVlO1xuICAgICAgdGhpcy5fX21hcmtVcGRhdGVkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHNoYWRvdyBjYW1lcmEgb2Zmc2V0IGZvciBEaXJlY3Rpb25hbExpZ2h0LlxuICAgKiBUaGlzIG9mZnNldCBpcyBhcHBsaWVkIHRvIHBvc2l0aW9uIHRoZSBzaGFkb3cgY2FtZXJhIGF0IHRoZSBzY2VuZSBjZW50ZXIuXG4gICAqL1xuICBzZXQgc2hhZG93Q2FtZXJhT2Zmc2V0Rm9yRGlyZWN0aW9uYWxMaWdodCh2YWx1ZTogVmVjdG9yMykge1xuICAgIHRoaXMuX19zaGFkb3dDYW1lcmFPZmZzZXRGb3JEaXJlY3Rpb25hbExpZ2h0ID0gdmFsdWU7XG4gICAgdGhpcy5fX21hcmtVcGRhdGVkKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc2hhZG93IGNhbWVyYSBvZmZzZXQgZm9yIERpcmVjdGlvbmFsTGlnaHQuXG4gICAqL1xuICBnZXQgc2hhZG93Q2FtZXJhT2Zmc2V0Rm9yRGlyZWN0aW9uYWxMaWdodCgpOiBWZWN0b3IzIHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRvd0NhbWVyYU9mZnNldEZvckRpcmVjdGlvbmFsTGlnaHQ7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY29sb3Igb2YgdGhlIGxpZ2h0LlxuICAgKlxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgUkdCIGNvbG9yIHZlY3RvciAodmFsdWVzIHR5cGljYWxseSAwLjAgdG8gMS4wKVxuICAgKi9cbiAgc2V0IGNvbG9yKHZhbHVlOiBWZWN0b3IzKSB7XG4gICAgdGhpcy5fX2NvbG9yID0gdmFsdWU7XG4gICAgLy8gVGhlIHNhbWUgKG11dGF0ZWQpIG9iamVjdCBtYXkgYmUgc2V0IGFnYWluLCBzbyB0aGUgdmFsdWVzIGFyZSBjb21wYXJlZCB3aXRoIHRoZSBsYXN0IHZhbHVlcy5cbiAgICBjb25zdCBsYXN0ID0gdGhpcy5fX2xhc3RDb2xvcjtcbiAgICBpZiAobGFzdFswXSAhPT0gdmFsdWUueCB8fCBsYXN0WzFdICE9PSB2YWx1ZS55IHx8IGxhc3RbMl0gIT09IHZhbHVlLnopIHtcbiAgICAgIGxhc3RbMF0gPSB2YWx1ZS54O1xuICAgICAgbGFzdFsxXSA9IHZhbHVlLnk7XG4gICAgICBsYXN0WzJdID0gdmFsdWUuejtcbiAgICAgIHRoaXMuX19tYXJrVXBkYXRlZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb2xvciBvZiB0aGUgbGlnaHQuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBSR0IgY29sb3IgdmVjdG9yXG4gICAqL1xuICBnZXQgY29sb3IoKTogVmVjdG9yMyB7XG4gICAgcmV0dXJuIHRoaXMuX19jb2xvcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgaW5kZXggb2YgdGhlIHNoYWRvdyBkYXRhIG9mIHRoaXMgbGlnaHQgaW4gdGhlIHBlci1tYXRlcmlhbCBzaGFkb3cgYXJyYXlzXG4gICAqIChgZGVwdGhUZXh0dXJlSW5kZXhMaXN0YCBhbmQgYGRlcHRoQmlhc1BWYCksIG9yIC0xIHdoZW4gdGhlIGxpZ2h0IGhhcyBubyBzaGFkb3cgZGF0YS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogQSBTaGFkb3dTeXN0ZW0gYXNzaWducyB0aGUgc2xvdHMgb2YgdGhlIGxpZ2h0cyBpdCBtYW5hZ2VzLiBPdGhlcndpc2UgdGhlIHNsb3QgaXMgdGhlIGNvbXBvbmVudCBTSURcbiAgICogd2hlbiBpdCBpcyBiZWxvdyBgQ29uZmlnLm1heExpZ2h0TnVtYmVyYCwgd2hpY2ggaXMgdGhlIGNvbnZlbnRpb24gb2YgbWFudWFsIHNoYWRvdyBtYXAgc2V0dXBzLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfc2hhZG93U2xvdCgpOiBudW1iZXIge1xuICAgIGlmICh0aGlzLl9fc2hhZG93U2xvdCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX3NoYWRvd1Nsb3Q7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLmNvbXBvbmVudFNJRCA8IHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyID8gdGhpcy5jb21wb25lbnRTSUQgOiAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBzaGFkb3cgc2xvdCBvZiB0aGlzIGxpZ2h0LiBgdW5kZWZpbmVkYCByZXN0b3JlcyB0aGUgZGVmYXVsdCBzbG90LlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHNldCBfc2hhZG93U2xvdChzbG90OiBudW1iZXIgfCB1bmRlZmluZWQpIHtcbiAgICB0aGlzLl9fc2hhZG93U2xvdCA9IHNsb3Q7XG4gIH1cblxuICAvKipcbiAgICogVGhlIHdvcmxkIHBvc2l0aW9uIG9mIHRoZSBsaWdodCBhcyB1cGxvYWRlZCB0byB0aGUgR1BVICh1cGRhdGVkIGluICRsb2dpYykuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9saWdodFBvc2l0aW9uRm9yR3B1KCk6IE11dGFibGVWZWN0b3I0IHtcbiAgICByZXR1cm4gdGhpcy5fbGlnaHRQb3NpdGlvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgd29ybGQgZGlyZWN0aW9uIG9mIHRoZSBsaWdodCBhcyB1cGxvYWRlZCB0byB0aGUgR1BVICh1cGRhdGVkIGluICRsb2dpYykuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9saWdodERpcmVjdGlvbkZvckdwdSgpOiBNdXRhYmxlVmVjdG9yNCB7XG4gICAgcmV0dXJuIHRoaXMuX2xpZ2h0RGlyZWN0aW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBsaWdodCBwcm9wZXJ0eSAodHlwZSwgZWZmZWN0aXZlIHJhbmdlLCBjb3Mgb2YgdGhlIGlubmVyIGFuZCBvdXRlciBjb25lIGFuZ2xlcykgYXMgdXBsb2FkZWQgdG8gdGhlIEdQVVxuICAgKiAodXBkYXRlZCBpbiAkbG9naWMpLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfbGlnaHRQcm9wZXJ0eUZvckdwdSgpOiBNdXRhYmxlVmVjdG9yNCB7XG4gICAgcmV0dXJuIHRoaXMuX2xpZ2h0UHJvcGVydHk7XG4gIH1cblxuICAvKipcbiAgICogVGhlIGludGVuc2l0eSBvZiB0aGUgbGlnaHQgKGNvbG9yICogaW50ZW5zaXR5KSBhcyB1cGxvYWRlZCB0byB0aGUgR1BVICh1cGRhdGVkIGluICRsb2dpYykuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9saWdodEludGVuc2l0eUZvckdwdSgpOiBNdXRhYmxlVmVjdG9yNCB7XG4gICAgcmV0dXJuIHRoaXMuX2xpZ2h0SW50ZW5zaXR5O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVwIHZlY3RvciBmb3IgdGhlIGxpZ2h0IGluIGxvY2FsIHNwYWNlLlxuICAgKiBUaGlzIGlzIHVzZWQgZm9yIGxpZ2h0IG9yaWVudGF0aW9uIGNhbGN1bGF0aW9ucy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHVwIHZlY3RvciAoMCwgMSwgMClcbiAgICovXG4gIGdldCBfdXAoKSB7XG4gICAgcmV0dXJuIFZlY3RvcjMuZnJvbUNvcHkzKDAsIDEsIDApO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZpc2liaWxpdHkgb2YgdGhlIGxpZ2h0IGdpem1vIGluIHRoZSBlZGl0b3IuXG4gICAqIFdoZW4gZW5hYmxlZCwgY3JlYXRlcyBhbmQgc2hvd3MgYSB2aXN1YWwgcmVwcmVzZW50YXRpb24gb2YgdGhlIGxpZ2h0LlxuICAgKlxuICAgKiBAcGFyYW0gZmxnIC0gVHJ1ZSB0byBzaG93IHRoZSBnaXptbywgZmFsc2UgdG8gaGlkZSBpdFxuICAgKi9cbiAgc2V0IGlzTGlnaHRHaXptb1Zpc2libGUoZmxnOiBib29sZWFuKSB7XG4gICAgaWYgKGZsZykge1xuICAgICAgaWYgKElzLm5vdC5kZWZpbmVkKHRoaXMuX19saWdodEdpem1vKSkge1xuICAgICAgICB0aGlzLl9fbGlnaHRHaXptbyA9IG5ldyAoX2dldEdpem1vQ2xhc3MoJ2xpZ2h0JykpKHRoaXMuZW50aXR5LmVuZ2luZSwgdGhpcy5lbnRpdHkpO1xuICAgICAgICB0aGlzLl9fbGlnaHRHaXptby5fc2V0dXAoKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19saWdodEdpem1vLmlzVmlzaWJsZSA9IHRydWU7XG4gICAgfSBlbHNlIHtcbiAgICAgIGlmIChJcy5kZWZpbmVkKHRoaXMuX19saWdodEdpem1vKSkge1xuICAgICAgICB0aGlzLl9fbGlnaHRHaXptby5pc1Zpc2libGUgPSBmYWxzZTtcbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5fX21hcmtVcGRhdGVkKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmlzaWJpbGl0eSBzdGF0ZSBvZiB0aGUgbGlnaHQgZ2l6bW8uXG4gICAqXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGdpem1vIGlzIHZpc2libGUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0IGlzTGlnaHRHaXptb1Zpc2libGUoKSB7XG4gICAgaWYgKElzLmRlZmluZWQodGhpcy5fX2xpZ2h0R2l6bW8pKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2xpZ2h0R2l6bW8uaXNWaXNpYmxlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhbGl6ZXMgdGhlIGxpZ2h0IGNvbXBvbmVudCBieSBsb2FkaW5nIGdsb2JhbCBkYXRhIHJlcG9zaXRvcmllcy5cbiAgICogVGhpcyBtZXRob2QgaXMgY2FsbGVkIGR1cmluZyB0aGUgY29tcG9uZW50IGxvYWRpbmcgcGhhc2UuXG4gICAqL1xuICAkbG9hZCgpIHtcbiAgICBMaWdodENvbXBvbmVudC5fX2xpZ2h0TnVtYmVyID0gdGhpcy5lbnRpdHkuZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCdsaWdodE51bWJlcicsIDApO1xuXG4gICAgdGhpcy5tb3ZlU3RhZ2VUbyhQcm9jZXNzU3RhZ2UuTG9naWMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIGxpZ2h0IGdpem1vIGlmIGl0IGV4aXN0cyBhbmQgaXMgdmlzaWJsZS5cbiAgICogVGhpcyBpcyBjYWxsZWQgaW50ZXJuYWxseSBkdXJpbmcgdGhlIGxvZ2ljIHVwZGF0ZSBwaGFzZS5cbiAgICpcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVHaXptbygpIHtcbiAgICBpZiAoSXMuZGVmaW5lZCh0aGlzLl9fbGlnaHRHaXptbykgJiYgdGhpcy5fX2xpZ2h0R2l6bW8uaXNTZXR1cCAmJiB0aGlzLmlzTGlnaHRHaXptb1Zpc2libGUpIHtcbiAgICAgIHRoaXMuX19saWdodEdpem1vLl91cGRhdGUoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ29tbW9uIGxvZ2ljIHVwZGF0ZSBtZXRob2QgdGhhdCBydW5zIG9uY2UgcGVyIGZyYW1lIGZvciBhbGwgbGlnaHQgY29tcG9uZW50cy5cbiAgICogVXBkYXRlcyB0aGUgZ2xvYmFsIGxpZ2h0IGNvdW50IGZvciB0aGUgc2hhZGVyIHN5c3RlbS5cbiAgICpcbiAgICogQHN0YXRpY1xuICAgKi9cbiAgc3RhdGljIGNvbW1vbl8kbG9naWMoeyBlbmdpbmUgfTogeyBlbmdpbmU6IEVuZ2luZSB9KSB7XG4gICAgY29uc3QgbGlnaHRDb21wb25lbnRzID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKExpZ2h0Q29tcG9uZW50KSBhcyBMaWdodENvbXBvbmVudFtdO1xuICAgIExpZ2h0Q29tcG9uZW50Ll9fbGlnaHROdW1iZXIuX3ZbMF0gPSBsaWdodENvbXBvbmVudHMubGVuZ3RoO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlLWFwcGxpZXMgdGhlIHNjcmVlbi1zcGFjZSBzY2FsZSBvZiB0aGUgbGlnaHQgZ2l6bW9zIGFmdGVyIHRoZSBjYW1lcmEgaGFzIGJlZW4gdXBkYXRlZC5cbiAgICpcbiAgICogVGhlIGxpZ2h0IGdpem1vcyBrZWVwIGEgY29uc3RhbnQgb24tc2NyZWVuIHNpemUsIHNvIHRoZXkgaGF2ZSB0byBiZSByZXNjYWxlZCB3aGVuZXZlciB0aGVcbiAgICogY2FtZXJhIGNoYW5nZXMuIExpZ2h0Q29tcG9uZW50IChUSUQgNykgaXMgcHJvY2Vzc2VkIGJlZm9yZSBDYW1lcmFDb21wb25lbnQgKFRJRCA5KSBpbiB0aGVcbiAgICogTG9naWMgc3RhZ2UsIHNvIHRoaXMgaXMgY2FsbGVkIGJ5IHRoZSBFbmdpbmUgcmlnaHQgYWZ0ZXIgdGhlIExvZ2ljIHN0YWdlIGhhcyBmaW5pc2hlZCxcbiAgICogd2hpY2ggYWxzbyBjb3ZlcnMgZnJhbWVzIGluIHdoaWNoIHRoZSBFbmdpbmUgc2tpcHMgdGhlIExvZ2ljIHN0YWdlIGVudGlyZWx5LlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSB3aG9zZSBjdXJyZW50IGNhbWVyYSBtYXkgaGF2ZSBjaGFuZ2VkXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF91cGRhdGVMaWdodEdpem1vc0J5Q2FtZXJhQ2hhbmdlKGVuZ2luZTogRW5naW5lKTogdm9pZCB7XG4gICAgY29uc3QgY29tcG9uZW50U0lEID0gQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQoZW5naW5lKTtcbiAgICBjb25zdCB1cGRhdGVDb3VudCA9IENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQoZW5naW5lKTtcblxuICAgIGNvbnN0IGxhc3RDYW1lcmFTdGF0ZSA9IExpZ2h0Q29tcG9uZW50Ll9fbGFzdEdpem1vQ2FtZXJhU3RhdGVNYXAuZ2V0KGVuZ2luZSk7XG4gICAgaWYgKFxuICAgICAgbGFzdENhbWVyYVN0YXRlICE9IG51bGwgJiZcbiAgICAgIGxhc3RDYW1lcmFTdGF0ZS5jb21wb25lbnRTSUQgPT09IGNvbXBvbmVudFNJRCAmJlxuICAgICAgbGFzdENhbWVyYVN0YXRlLnVwZGF0ZUNvdW50ID09PSB1cGRhdGVDb3VudFxuICAgICkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBMaWdodENvbXBvbmVudC5fX2xhc3RHaXptb0NhbWVyYVN0YXRlTWFwLnNldChlbmdpbmUsIHsgY29tcG9uZW50U0lELCB1cGRhdGVDb3VudCB9KTtcblxuICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50cyA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVHlwZShMaWdodENvbXBvbmVudCkgYXMgTGlnaHRDb21wb25lbnRbXTtcbiAgICBmb3IgKGNvbnN0IGxpZ2h0Q29tcG9uZW50IG9mIGxpZ2h0Q29tcG9uZW50cykge1xuICAgICAgbGlnaHRDb21wb25lbnQuX191cGRhdGVHaXptbygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBsaWdodCBjb21wb25lbnQncyBzdGF0ZSBhbmQgdXBsb2FkcyBkYXRhIHRvIHRoZSBHUFUuXG4gICAqIFRoaXMgbWV0aG9kIGNhbGN1bGF0ZXMgdGhlIGxpZ2h0IGRpcmVjdGlvbiwgcG9zaXRpb24sIGFuZCBwcm9wZXJ0aWVzLFxuICAgKiB0aGVuIHN0b3JlcyB0aGVtIGluIGdsb2JhbCBkYXRhIGFycmF5cyBmb3Igc2hhZGVyIGFjY2Vzcy5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgaW1wbGVtZW50cyBwZXJmb3JtYW5jZSBvcHRpbWl6YXRpb24gYnkgY2hlY2tpbmcgdXBkYXRlIGNvdW50c1xuICAgKiB0byBhdm9pZCB1bm5lY2Vzc2FyeSByZWNhbGN1bGF0aW9ucyB3aGVuIG5vdGhpbmcgaGFzIGNoYW5nZWQuXG4gICAqL1xuICAkbG9naWMoKSB7XG4gICAgY29uc3QgcmFuZ2VTY2FsZSA9IHRoaXMuX19lbmdpbmUuY29uZmlnLmxpZ2h0UmFuZ2VTY2FsZTtcbiAgICBpZiAoXG4gICAgICBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgPT09IHRoaXMuX19sYXN0VHJhbnNmb3JtVXBkYXRlQ291bnQgJiZcbiAgICAgIHRoaXMuX19sYXN0VXBkYXRlQ291bnQgPT09IHRoaXMuX191cGRhdGVDb3VudCAmJlxuICAgICAgdGhpcy5fX2xhc3RSYW5nZVNjYWxlID09PSByYW5nZVNjYWxlXG4gICAgKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgc2NlbmVHcmFwaENvbXBvbmVudCA9IHRoaXMuZW50aXR5LmdldFNjZW5lR3JhcGgoKTtcblxuICAgIC8vIE9ubHkgc3BvdCBhbmQgZGlyZWN0aW9uYWwgbGlnaHRzIHVzZSB0aGVpciBkaXJlY3Rpb24gaW4gdGhlIHNoYWRlcnMuIFBvaW50IGxpZ2h0cyBza2lwIHRoZSBub3JtYWwgbWF0cml4XG4gICAgLy8gY29tcHV0YXRpb24sIHdoaWNoIG1hdHRlcnMgd2hlbiBtYW55IHBvaW50IGxpZ2h0cyBhcmUgYW5pbWF0ZWQuXG4gICAgaWYgKHRoaXMudHlwZSA9PT0gTGlnaHRUeXBlLlNwb3QgfHwgdGhpcy50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwpIHtcbiAgICAgIHRoaXMuX19kaXJlY3Rpb24gPSBzY2VuZUdyYXBoQ29tcG9uZW50Lm5vcm1hbE1hdHJpeElubmVyLm11bHRpcGx5VmVjdG9yKHRoaXMuX19pbml0aWFsRGlyZWN0aW9uKTtcbiAgICAgIHRoaXMuX2xpZ2h0RGlyZWN0aW9uLl92WzBdID0gdGhpcy5fX2RpcmVjdGlvbi54O1xuICAgICAgdGhpcy5fbGlnaHREaXJlY3Rpb24uX3ZbMV0gPSB0aGlzLl9fZGlyZWN0aW9uLnk7XG4gICAgICB0aGlzLl9saWdodERpcmVjdGlvbi5fdlsyXSA9IHRoaXMuX19kaXJlY3Rpb24uejtcbiAgICB9XG5cbiAgICBjb25zdCBpbm5lckNvbmVDb3MgPSBNYXRoLmNvcyh0aGlzLmlubmVyQ29uZUFuZ2xlKTtcbiAgICBjb25zdCBvdXRlckNvbmVDb3MgPSBNYXRoLmNvcyh0aGlzLm91dGVyQ29uZUFuZ2xlKTtcblxuICAgIGNvbnN0IGxpZ2h0UG9zaXRpb24gPSBzY2VuZUdyYXBoQ29tcG9uZW50LndvcmxkUG9zaXRpb247XG4gICAgdGhpcy5fbGlnaHRQb3NpdGlvbi5fdlswXSA9IGxpZ2h0UG9zaXRpb24ueDtcbiAgICB0aGlzLl9saWdodFBvc2l0aW9uLl92WzFdID0gbGlnaHRQb3NpdGlvbi55O1xuICAgIHRoaXMuX2xpZ2h0UG9zaXRpb24uX3ZbMl0gPSBsaWdodFBvc2l0aW9uLno7XG5cbiAgICBjb25zdCBlZmZlY3RpdmVSYW5nZSA9IHRoaXMuX19nZXRFZmZlY3RpdmVSYW5nZSgpO1xuICAgIGNvbnN0IGlzUmFuZ2VkTG9jYWxMaWdodCA9ICh0aGlzLnR5cGUgPT09IExpZ2h0VHlwZS5Qb2ludCB8fCB0aGlzLnR5cGUgPT09IExpZ2h0VHlwZS5TcG90KSAmJiBlZmZlY3RpdmVSYW5nZSA+IDA7XG4gICAgY29uc3QgaW50ZW5zaXR5U2NhbGUgPSBpc1JhbmdlZExvY2FsTGlnaHQgPyBMaWdodENvbXBvbmVudC5fX2dldEludGVuc2l0eVNjYWxlKHJhbmdlU2NhbGUpIDogMTtcbiAgICBjb25zdCBhcHBsaWVkUmFuZ2VTY2FsZSA9IGlzUmFuZ2VkTG9jYWxMaWdodCA/IHJhbmdlU2NhbGUgOiAxO1xuXG4gICAgdGhpcy5fbGlnaHRJbnRlbnNpdHkuX3ZbMF0gPSB0aGlzLl9fY29sb3IueCAqIHRoaXMuX19pbnRlbnNpdHkgKiBpbnRlbnNpdHlTY2FsZTtcbiAgICB0aGlzLl9saWdodEludGVuc2l0eS5fdlsxXSA9IHRoaXMuX19jb2xvci55ICogdGhpcy5fX2ludGVuc2l0eSAqIGludGVuc2l0eVNjYWxlO1xuICAgIHRoaXMuX2xpZ2h0SW50ZW5zaXR5Ll92WzJdID0gdGhpcy5fX2NvbG9yLnogKiB0aGlzLl9faW50ZW5zaXR5ICogaW50ZW5zaXR5U2NhbGU7XG5cbiAgICB0aGlzLl9saWdodFByb3BlcnR5Ll92WzBdID0gdGhpcy5lbmFibGUgPyB0aGlzLnR5cGUuaW5kZXggOiAtMTtcbiAgICB0aGlzLl9saWdodFByb3BlcnR5Ll92WzFdID0gZWZmZWN0aXZlUmFuZ2UgKiBhcHBsaWVkUmFuZ2VTY2FsZTtcbiAgICB0aGlzLl9saWdodFByb3BlcnR5Ll92WzJdID0gaW5uZXJDb25lQ29zO1xuICAgIHRoaXMuX2xpZ2h0UHJvcGVydHkuX3ZbM10gPSBvdXRlckNvbmVDb3M7XG5cbiAgICB0aGlzLl9fdXBkYXRlR2l6bW8oKTtcblxuICAgIHRoaXMuX19sYXN0VHJhbnNmb3JtVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgdGhpcy5fX2xhc3RVcGRhdGVDb3VudCA9IHRoaXMuX191cGRhdGVDb3VudDtcbiAgICB0aGlzLl9fbGFzdFJhbmdlU2NhbGUgPSByYW5nZVNjYWxlO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGludGVuc2l0eSBmYWN0b3IgdGhhdCBjb21wZW5zYXRlcyB0aGUgc2hvcnRlbmVkIHJhbmdlLiBUaGUgZmFjdG9ycyBhcmUgdGhlIG1lYXN1cmVkIGJyaWdodG5lc3NcbiAgICogYmFsYW5jZSBvZiB0aGUgU3BvbnphIHNjZW5lOiAwLjkgLT4gMS4xNiBhbmQgMC44IC0+IDEuMzUuIFZhbHVlcyBpbiBiZXR3ZWVuIGludGVycG9sYXRlOyBiZWxvdyAwLjggdGhlIGxhc3RcbiAgICogc2xvcGUgY29udGludWVzLiBBIGNvbnN0YW50IGZhY3RvciBjb21wZW5zYXRlcyB0aGUgcmFuZ2Ugd2luZG93IGFwcHJveGltYXRlbHksIG5vdCBleGFjdGx5LlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRJbnRlbnNpdHlTY2FsZShyYW5nZVNjYWxlOiBudW1iZXIpOiBudW1iZXIge1xuICAgIGlmIChyYW5nZVNjYWxlID49IDEpIHtcbiAgICAgIHJldHVybiAxO1xuICAgIH1cbiAgICBpZiAocmFuZ2VTY2FsZSA+PSAwLjkpIHtcbiAgICAgIHJldHVybiAxICsgKDEgLSByYW5nZVNjYWxlKSAqIDEuNjtcbiAgICB9XG4gICAgaWYgKHJhbmdlU2NhbGUgPj0gMC44KSB7XG4gICAgICByZXR1cm4gMS4xNiArICgwLjkgLSByYW5nZVNjYWxlKSAqIDEuOTtcbiAgICB9XG4gICAgcmV0dXJuIDEuMzUgKyAoMC44IC0gcmFuZ2VTY2FsZSkgKiAxLjk7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgcmFuZ2UgdXNlZCBmb3Igc2hhZGluZy4gUG9pbnQgYW5kIHNwb3QgbGlnaHRzIHdpdGhvdXQgYSByYW5nZSBnZXQgYW4gYXV0b21hdGljIHJhbmdlXG4gICAqIHdoZW4gYENvbmZpZy5saWdodEF1dG9SYW5nZVRocmVzaG9sZGAgaXMgZ3JlYXRlciB0aGFuIDAuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0RWZmZWN0aXZlUmFuZ2UoKSB7XG4gICAgY29uc3QgdGhyZXNob2xkID0gdGhpcy5fX2VuZ2luZS5jb25maWcubGlnaHRBdXRvUmFuZ2VUaHJlc2hvbGQ7XG4gICAgaWYgKHRoaXMuX19yYW5nZSA+IDAgfHwgISh0aHJlc2hvbGQgPiAwKSB8fCAodGhpcy50eXBlICE9PSBMaWdodFR5cGUuUG9pbnQgJiYgdGhpcy50eXBlICE9PSBMaWdodFR5cGUuU3BvdCkpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fcmFuZ2U7XG4gICAgfVxuICAgIC8vIFRoZSBkaXN0YW5jZSB3aGVyZSAoY29sb3IgKiBpbnRlbnNpdHkpIC8gZGlzdGFuY2VeMiBmYWxscyB0byB0aGUgdGhyZXNob2xkLlxuICAgIC8vIEEgbGlnaHQgd2l0aG91dCBpbnRlbnNpdHkgZ2V0cyBhIHRpbnkgcG9zaXRpdmUgcmFuZ2Ugc28gdGhhdCBpdCBpcyBjdWxsZWQgaW5zdGVhZCBvZiBiZWluZyB1bmxpbWl0ZWQuXG4gICAgY29uc3QgbWF4SW50ZW5zaXR5ID0gTWF0aC5tYXgodGhpcy5fX2NvbG9yLngsIHRoaXMuX19jb2xvci55LCB0aGlzLl9fY29sb3IueikgKiB0aGlzLl9faW50ZW5zaXR5O1xuICAgIHJldHVybiBNYXRoLm1heChNYXRoLnNxcnQoTWF0aC5tYXgobWF4SW50ZW5zaXR5LCAwKSAvIHRocmVzaG9sZCksIDFlLTYpO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFucyB1cCB0aGUgbGlnaHQgY29tcG9uZW50IHdoZW4gaXQncyBiZWluZyBkZXN0cm95ZWQuXG4gICAqIERlc3Ryb3lzIHRoZSBsaWdodCBnaXptbyBzbyB0aGF0IGl0IGRvZXMgbm90IHN0YXkgaW4gdGhlIHNjZW5lIGFmdGVyIHRoZSBsaWdodFxuICAgKiBlbnRpdHkgKG9yIG9ubHkgaXRzIExpZ2h0Q29tcG9uZW50KSBpcyByZW1vdmVkLCBhbmQgcmVzZXRzIHRoZSBsaWdodCBpbnRlbnNpdHlcbiAgICogdmFsdWVzIGluIHRoZSBnbG9iYWwgZGF0YSBhcnJheXMuXG4gICAqXG4gICAqIEBvdmVycmlkZVxuICAgKi9cbiAgX2Rlc3Ryb3koKSB7XG4gICAgdGhpcy5fX2xpZ2h0R2l6bW8/Ll9kZXN0cm95KCk7XG4gICAgdGhpcy5fX2xpZ2h0R2l6bW8gPSB1bmRlZmluZWQ7XG4gICAgc3VwZXIuX2Rlc3Ryb3koKTtcbiAgICBMaWdodENvbXBvbmVudC5fX2luY3JlbWVudFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGVudGl0eSB0aGF0IG93bnMgdGhpcyBsaWdodCBjb21wb25lbnQuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBsaWdodCBlbnRpdHkgaW5zdGFuY2Ugd2l0aCBsaWdodC1zcGVjaWZpYyBtZXRob2RzXG4gICAqL1xuICBnZXQgZW50aXR5KCk6IElMaWdodEVudGl0eSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmUuZW50aXR5UmVwb3NpdG9yeS5nZXRFbnRpdHkodGhpcy5fX2VudGl0eVVpZCkgYXMgdW5rbm93biBhcyBJTGlnaHRFbnRpdHk7XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBsaWdodC1zcGVjaWZpYyBtZXRob2RzIHRvIGFuIGVudGl0eSBjbGFzcyB0aHJvdWdoIG1peGluIGNvbXBvc2l0aW9uLlxuICAgKiBUaGlzIG1ldGhvZCBleHRlbmRzIHRoZSBiYXNlIGVudGl0eSB3aXRoIGxpZ2h0IGNvbXBvbmVudCBmdW5jdGlvbmFsaXR5LlxuICAgKlxuICAgKiBAdGVtcGxhdGUgRW50aXR5QmFzZSAtIFRoZSBiYXNlIGVudGl0eSB0eXBlXG4gICAqIEB0ZW1wbGF0ZSBTb21lQ29tcG9uZW50Q2xhc3MgLSBUaGUgY29tcG9uZW50IGNsYXNzIHR5cGVcbiAgICogQHBhcmFtIGJhc2UgLSBUaGUgYmFzZSBlbnRpdHkgaW5zdGFuY2UgdG8gZXh0ZW5kXG4gICAqIEBwYXJhbSBfY29tcG9uZW50Q2xhc3MgLSBUaGUgY29tcG9uZW50IGNsYXNzICh1bnVzZWQgYnV0IHJlcXVpcmVkIGZvciB0eXBlIGNvbXBhdGliaWxpdHkpXG4gICAqIEByZXR1cm5zIFRoZSBleHRlbmRlZCBlbnRpdHkgd2l0aCBsaWdodCBjb21wb25lbnQgbWV0aG9kc1xuICAgKi9cbiAgYWRkVGhpc0NvbXBvbmVudFRvRW50aXR5PEVudGl0eUJhc2UgZXh0ZW5kcyBJRW50aXR5LCBTb21lQ29tcG9uZW50Q2xhc3MgZXh0ZW5kcyB0eXBlb2YgQ29tcG9uZW50PihcbiAgICBiYXNlOiBFbnRpdHlCYXNlLFxuICAgIF9jb21wb25lbnRDbGFzczogU29tZUNvbXBvbmVudENsYXNzXG4gICkge1xuICAgIGNsYXNzIExpZ2h0RW50aXR5IGV4dGVuZHMgKGJhc2UuY29uc3RydWN0b3IgYXMgYW55KSB7XG4gICAgICBnZXRMaWdodCgpIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuZ2V0Q29tcG9uZW50QnlDb21wb25lbnRUSUQoV2VsbEtub3duQ29tcG9uZW50VElEcy5MaWdodENvbXBvbmVudFRJRCkgYXMgTGlnaHRDb21wb25lbnQ7XG4gICAgICB9XG4gICAgfVxuICAgIGFwcGx5TWl4aW5zKGJhc2UsIExpZ2h0RW50aXR5KTtcbiAgICByZXR1cm4gYmFzZSBhcyB1bmtub3duIGFzIENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kczxTb21lQ29tcG9uZW50Q2xhc3M+ICYgRW50aXR5QmFzZTtcbiAgfVxufVxuTGlnaHRDb21wb25lbnQucmVnaXN0ZXJNZW1iZXIoe1xuICBidWZmZXJVc2U6IEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsXG4gIG1lbWJlck5hbWU6ICdsaWdodFBvc2l0aW9uJyxcbiAgZGF0YUNsYXNzVHlwZTogTXV0YWJsZVZlY3RvcjMsXG4gIHNoYWRlclR5cGU6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gIGluaXRWYWx1ZXM6IFswLCAwLCAwXSxcbn0pO1xuTGlnaHRDb21wb25lbnQucmVnaXN0ZXJNZW1iZXIoe1xuICBidWZmZXJVc2U6IEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsXG4gIG1lbWJlck5hbWU6ICdsaWdodERpcmVjdGlvbicsXG4gIGRhdGFDbGFzc1R5cGU6IE11dGFibGVWZWN0b3IzLFxuICBzaGFkZXJUeXBlOiBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyLFxuICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMzLFxuICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICBpbml0VmFsdWVzOiBbMCwgMCwgMF0sXG59KTtcbkxpZ2h0Q29tcG9uZW50LnJlZ2lzdGVyTWVtYmVyKHtcbiAgYnVmZmVyVXNlOiBCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhLFxuICBtZW1iZXJOYW1lOiAnbGlnaHRJbnRlbnNpdHknLFxuICBkYXRhQ2xhc3NUeXBlOiBNdXRhYmxlVmVjdG9yMyxcbiAgc2hhZGVyVHlwZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMyxcbiAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgaW5pdFZhbHVlczogWzAsIDAsIDBdLFxufSk7XG5MaWdodENvbXBvbmVudC5yZWdpc3Rlck1lbWJlcih7XG4gIGJ1ZmZlclVzZTogQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSxcbiAgbWVtYmVyTmFtZTogJ2xpZ2h0UHJvcGVydHknLFxuICBkYXRhQ2xhc3NUeXBlOiBNdXRhYmxlVmVjdG9yNCxcbiAgc2hhZGVyVHlwZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjNCxcbiAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgaW5pdFZhbHVlczogWy0xLCAwLCAwLCAwXSxcbn0pO1xuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBLFNBQVMsaUJBQWlCO0FBRTFCLFNBQVMsbUJBQTBDO0FBQ25ELFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsaUJBQXFDO0FBQzlDLFNBQVMsb0JBQW9CO0FBQzdCLFNBQVMsa0JBQWtCO0FBQzNCLFNBQVMsc0JBQXNCO0FBRy9CLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsY0FBYztBQUN2QixTQUFTLGVBQWU7QUFDeEIsU0FBUyxVQUFVO0FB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LG9CQUFJLElBQUk7QUFBQTtBQWpDcEQsZ0JBbUNJTSxLQUNiLG9CQUFJLElBQUk7QUFwQ0wsSUFBTSxpQkFBTjtBQXVzQlAsZUFBZSxlQUFlO0FBQUEsRUFDNUIsV0FBVyxVQUFVO0FBQUEsRUFDckIsWUFBWTtBQUFBLEVBQ1osZUFBZTtBQUFBLEVBQ2YsWUFBWSxXQUFXO0FBQUEsRUFDdkIsaUJBQWlCLGdCQUFnQjtBQUFBLEVBQ2pDLGVBQWUsY0FBYztBQUFBLEVBQzdCLFlBQVksQ0FBQyxHQUFHLEdBQUcsQ0FBQztBQUN0QixDQUFDO0FBQ0QsZUFBZSxlQUFlO0FBQUEsRUFDNUIsV0FBVyxVQUFVO0FBQUEsRUFDckIsWUFBWTtBQUFBLEVBQ1osZUFBZTtBQUFBLEVBQ2YsWUFBWSxXQUFXO0FBQUEsRUFDdkIsaUJBQWlCLGdCQUFnQjtBQUFBLEVBQ2pDLGVBQWUsY0FBYztBQUFBLEVBQzdCLFlBQVksQ0FBQyxHQUFHLEdBQUcsQ0FBQztBQUN0QixDQUFDO0FBQ0QsZUFBZSxlQUFlO0FBQUEsRUFDNUIsV0FBVyxVQUFVO0FBQUEsRUFDckIsWUFBWTtBQUFBLEVBQ1osZUFBZTtBQUFBLEVBQ2YsWUFBWSxXQUFXO0FBQUEsRUFDdkIsaUJBQWlCLGdCQUFnQjtBQUFBLEVBQ2pDLGVBQWUsY0FBYztBQUFBLEVBQzdCLFlBQVksQ0FBQyxHQUFHLEdBQUcsQ0FBQztBQUN0QixDQUFDO0FBQ0QsZUFBZSxlQUFlO0FBQUEsRUFDNUIsV0FBVyxVQUFVO0FBQUEsRUFDckIsWUFBWTtBQUFBLEVBQ1osZUFBZTtBQUFBLEVBQ2YsWUFBWSxXQUFXO0FBQUEsRUFDdkIsaUJBQWlCLGdCQUFnQjtBQUFBLEVBQ2pDLGVBQWUsY0FBYztBQUFBLEVBQzdCLFlBQVksQ0FBQyxJQUFJLEdBQUcsR0FBRyxDQUFDO0FBQzFCLENBQUM7IiwKICAibmFtZXMiOiBbIl9fdHlwZSIsICJfX2NvbG9yIiwgIl9fbGFzdENvbG9yIiwgIl9faW50ZW5zaXR5IiwgIl9faW5pdGlhbERpcmVjdGlvbiIsICJfX2RpcmVjdGlvbiIsICJfX2lubmVyQ29uZUFuZ2xlIiwgIl9fb3V0ZXJDb25lQW5nbGUiLCAiX19yYW5nZSIsICJfX2VuYWJsZSIsICJfX3NoYWRvd0FyZWFTaXplRm9yRGlyZWN0aW9uYWxMaWdodCIsICJfX3NoYWRvd1pOZWFyRm9yRGlyZWN0aW9uYWxMaWdodCIsICJfX3NoYWRvd1pOZWFyRm9yU3BvdExpZ2h0IiwgIl9faXNTaGFkb3daTmVhckZvclNwb3RMaWdodEF1dG8iLCAiX19wb2ludExpZ2h0U2hhZG93RmFyUGxhbmUiLCAiX19zaGFkb3dDYW1lcmFPZmZzZXRGb3JEaXJlY3Rpb25hbExpZ2h0IiwgIl9fc2hhZG93U2xvdCIsICJfX3VwZGF0ZUNvdW50IiwgIl9fbGFzdFVwZGF0ZUNvdW50IiwgIl9fbGFzdFRyYW5zZm9ybVVwZGF0ZUNvdW50IiwgIl9fbGFzdFJhbmdlU2NhbGUiLCAiX19pbmNyZW1lbnRVcGRhdGVDb3VudCIsICJfX3VwZGF0ZUNvdW50TWFwIiwgIl9fbWFya1VwZGF0ZWQiLCAiX19lbmdpbmUiLCAiX19saWdodEdpem1vIiwgIl9fbGlnaHROdW1iZXIiLCAiX191cGRhdGVHaXptbyIsICJfX2xhc3RHaXptb0NhbWVyYVN0YXRlTWFwIiwgIl9fZ2V0RWZmZWN0aXZlUmFuZ2UiLCAiX19nZXRJbnRlbnNpdHlTY2FsZSIsICJfX2VudGl0eVVpZCJdCn0K
