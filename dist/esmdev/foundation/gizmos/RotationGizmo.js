// src/foundation/gizmos/RotationGizmo.ts
import { CameraComponent } from "../components/Camera/CameraComponent.js";
import { createMeshEntity } from "../components/MeshRenderer/createMeshEntity.js";
import { createGroupEntity } from "../components/SceneGraph/createGroupEntity.js";
import { AlphaMode } from "../definitions/AlphaMode.js";
import { Mesh } from "../geometry/Mesh.js";
import { Ring } from "../geometry/shapes/Ring.js";
import { createClassicUberMaterial } from "../helpers/materials/createClassicUberMaterial.js";
import { setParamByName } from "../materials/schema/defineMaterialType.js";
import { Matrix33 } from "../math/Matrix33.js";
import { MutableMatrix44 } from "../math/MutableMatrix44.js";
import { MutableQuaternion } from "../math/MutableQuaternion.js";
import { MutableVector2 } from "../math/MutableVector2.js";
import { MutableVector3 } from "../math/MutableVector3.js";
import { MutableVector4 } from "../math/MutableVector4.js";
import { Quaternion } from "../math/Quaternion.js";
import { Vector3 } from "../math/Vector3.js";
import { Vector4 } from "../math/Vector4.js";
import { Is } from "../misc/Is.js";
import { assertExist } from "../misc/MiscUtil.js";
import { getEvent, INPUT_HANDLING_STATE_GIZMO_ROTATION, InputManager } from "../system/InputManager.js";
import { Gizmo } from "./Gizmo.js";
var _RotationGizmo = class _RotationGizmo extends Gizmo {
  constructor() {
    super(...arguments);
    this.dn = false;
    this.qn = Vector3.zero();
    this.kn = Quaternion.identity();
    this.fn = Quaternion.identity();
    this.Ln = this.Mn.bind(this);
    this.Nn = this.On.bind(this);
    this.wn = this.Pn.bind(this);
    this.ln = false;
    this.en = MutableVector2.zero();
    this.bn = MutableVector2.zero();
    this.mn = MutableVector3.zero();
    this.gn = 0;
    this.hn = 0;
  }
  /**
   * Gets the resources for a specific engine, or undefined if not initialized.
   */
  static cn(engine) {
    return _RotationGizmo.on.get(engine.objectUID);
  }
  ///
  ///
  /// Accessors
  ///
  ///
  get isSetup() {
    return Is.exist(this.jm);
  }
  /**
   * Sets the ring radius of the gizmo.
   * @param val - The ring radius value
   * @deprecated The gizmo size is now derived from the camera so that it stays
   * constant in screen space. This value only affects the geometry generated
   * before the gizmo resources are created.
   */
  set length(val) {
    _RotationGizmo.Sm = val;
  }
  /**
   * Gets the ring radius of the gizmo.
   * @returns The ring radius value
   * @deprecated The gizmo size is now derived from the camera so that it stays
   * constant in screen space. This value only affects the geometry generated
   * before the gizmo resources are created.
   */
  get length() {
    return _RotationGizmo.Sm;
  }
  /**
   * Sets the gizmo size as a fraction of the viewport height.
   * The unit ring radius is projected to this fraction of the viewport height.
   * @param val - The ratio of the viewport height (for example, 0.08 for 8%)
   */
  set screenSpaceRatio(val) {
    _RotationGizmo.Jm = val;
  }
  /**
   * Gets the gizmo size as a fraction of the viewport height.
   * @returns The ratio of the viewport height occupied by the gizmo's unit ring radius
   */
  get screenSpaceRatio() {
    return _RotationGizmo.Jm;
  }
  get isVisible() {
    return this.qm;
  }
  set isVisible(flg) {
    const resources = _RotationGizmo.cn(this.c);
    if (!resources) {
      return;
    }
    if (this.qm === false && flg === true) {
      let eventTargetDom = window;
      if (Is.exist(this.c.config.eventTargetDom)) {
        eventTargetDom = this.c.config.eventTargetDom;
      }
      InputManager.register(INPUT_HANDLING_STATE_GIZMO_ROTATION, [
        {
          eventName: getEvent("start"),
          handler: this.Ln,
          options: {},
          classInstance: this,
          eventTargetDom
        },
        {
          eventName: getEvent("move"),
          handler: this.Nn,
          options: {},
          classInstance: this,
          eventTargetDom
        },
        {
          eventName: getEvent("end"),
          handler: this.wn,
          options: {},
          classInstance: this,
          eventTargetDom
        },
        {
          eventName: "pointerleave",
          handler: this.wn,
          options: {},
          classInstance: this,
          eventTargetDom
        }
      ]);
      this.rn = this.km;
      this.xn();
      this.yn();
    }
    if (this.qm === true && flg === false) {
      InputManager.unregister(INPUT_HANDLING_STATE_GIZMO_ROTATION);
      this.dn = false;
      _RotationGizmo.an = "none";
    }
    InputManager.setActive(INPUT_HANDLING_STATE_GIZMO_ROTATION, flg);
    this.rm(flg);
  }
  setSpace(space) {
    _RotationGizmo.pn = space;
    if (this.qm) {
      this.yn();
    }
  }
  ///
  ///
  /// Public Methods
  ///
  ///
  _setup() {
    if (this.lm()) {
      return;
    }
    const targetSceneGraph = this.km.getSceneGraph();
    if (!targetSceneGraph) {
      return;
    }
    this.jm = createGroupEntity(this.c);
    this.jm.tryToSetUniqueName(`RotationGizmo_of_${this.km.uniqueName}`, true);
    this.jm.getSceneGraph().toMakeWorldMatrixTheSameAsLocalMatrix = true;
    targetSceneGraph._addGizmoChild(this.jm.getSceneGraph());
    let resources = _RotationGizmo.cn(this.c);
    if (!resources) {
      resources = this.Qn();
      _RotationGizmo.on.set(this.c.objectUID, resources);
    }
    this.xn();
    this.rn = this.km;
    this.setGizmoTag();
    this.jm.tryToSetTag({ tag: "Gizmo", value: "Rotation" });
    this._update();
  }
  /**
   * Creates all resources needed for the gizmo.
   */
  Qn() {
    const xRingEntity = createMeshEntity(this.c);
    xRingEntity.tryToSetUniqueName("RotationGizmo_xRing", true);
    const xRingMaterial = _RotationGizmo.sn(this.c, Vector4.fromCopyArray4([1, 0, 0, 0.85]));
    const xRingMesh = new Mesh(this.c);
    const xRingPrimitive = _RotationGizmo.tn(this.c, "x", xRingMaterial);
    xRingMesh.addPrimitive(xRingPrimitive);
    xRingEntity.getMesh().setMesh(xRingMesh);
    const yRingEntity = createMeshEntity(this.c);
    yRingEntity.tryToSetUniqueName("RotationGizmo_yRing", true);
    const yRingMaterial = _RotationGizmo.sn(this.c, Vector4.fromCopyArray4([0, 1, 0, 0.85]));
    const yRingMesh = new Mesh(this.c);
    const yRingPrimitive = _RotationGizmo.tn(this.c, "y", yRingMaterial);
    yRingMesh.addPrimitive(yRingPrimitive);
    yRingEntity.getMesh().setMesh(yRingMesh);
    const zRingEntity = createMeshEntity(this.c);
    zRingEntity.tryToSetUniqueName("RotationGizmo_zRing", true);
    const zRingMaterial = _RotationGizmo.sn(this.c, Vector4.fromCopyArray4([0, 0, 1, 0.85]));
    const zRingMesh = new Mesh(this.c);
    const zRingPrimitive = _RotationGizmo.tn(this.c, "z", zRingMaterial);
    zRingMesh.addPrimitive(zRingPrimitive);
    zRingEntity.getMesh().setMesh(zRingMesh);
    const groupEntity = createGroupEntity(this.c);
    return {
      groupEntity,
      xRingEntity,
      yRingEntity,
      zRingEntity,
      xRingMesh,
      yRingMesh,
      zRingMesh,
      xRingMaterial,
      yRingMaterial,
      zRingMaterial,
      xRingPrimitive,
      yRingPrimitive,
      zRingPrimitive
    };
  }
  _update() {
    if (!Is.exist(this.jm)) {
      return;
    }
    const sg = this.km.getSceneGraph();
    const aabb = sg.worldMergedAABBWithSkeletal;
    const worldPosition = aabb.isVanilla() ? sg.position : aabb.centerPoint;
    const transform = this.jm.getTransform();
    transform.localPosition = worldPosition;
    const uniform = Gizmo.tm(this.c, worldPosition, _RotationGizmo.Jm);
    transform.localScale = Vector3.fromCopy3(uniform, uniform, uniform);
    this.sm();
    if (this.dn && _RotationGizmo.an !== "none") {
      if (this.rn === this.km) {
        this.km.getTransform().localRotation = Quaternion.fromCopyQuaternion(this.kn);
      }
    }
  }
  _destroy() {
    this.mm();
  }
  ///
  ///
  /// Private helpers
  ///
  ///
  xn() {
    const resources = _RotationGizmo.cn(this.c);
    if (!Is.exist(this.jm) || !resources) {
      return;
    }
    const topSceneGraph = this.jm.getSceneGraph();
    const groupSceneGraph = resources.groupEntity.getSceneGraph();
    topSceneGraph.addChild(groupSceneGraph);
    groupSceneGraph.addChild(resources.xRingEntity.getSceneGraph());
    groupSceneGraph.addChild(resources.yRingEntity.getSceneGraph());
    groupSceneGraph.addChild(resources.zRingEntity.getSceneGraph());
  }
  yn() {
    const resources = _RotationGizmo.cn(this.c);
    if (!resources) {
      return;
    }
    if (_RotationGizmo.pn === "local") {
      const quaternion = _RotationGizmo.vn;
      const parent = this.km.getSceneGraph().parent;
      if (Is.exist(parent)) {
        parent.getQuaternionRecursivelyTo(quaternion);
      } else {
        quaternion.identity();
      }
      resources.groupEntity.getTransform().localRotation = quaternion;
    } else {
      resources.groupEntity.getTransform().localRotation = _RotationGizmo.vn.identity();
    }
  }
  Mn(evt) {
    this.dn = true;
    this.jn = void 0;
    this.en.setComponents(0, 0);
    this.bn.setComponents(0, 0);
    this.gn = 0;
    this.hn = 0;
    this.mn.setComponents(0, 0, 0);
    const { xResult, yResult, zResult } = _RotationGizmo.Rn(this.c, evt, true);
    _RotationGizmo.an = "none";
    const picked = _RotationGizmo.Sn([
      { axis: "x", result: xResult },
      { axis: "y", result: yResult },
      { axis: "z", result: zResult }
    ]);
    if (picked) {
      assertExist(picked.result.data);
      this.qn = Vector3.normalize(_RotationGizmo.Tn(picked.result.data.position, picked.axis));
      _RotationGizmo.an = picked.axis;
    }
    if (_RotationGizmo.an === "none") {
      this.dn = false;
      return;
    }
    evt.preventDefault();
    this.Un();
    this.fn = Quaternion.fromCopyQuaternion(this.km.getTransform().localRotation);
    this.kn = Quaternion.fromCopyQuaternion(this.fn);
    this.Vn(evt, _RotationGizmo.an);
  }
  On(evt) {
    evt.preventDefault();
    if (Is.false(this.dn)) {
      return;
    }
    const activeAxis = _RotationGizmo.an;
    if (activeAxis === "none") {
      return;
    }
    this.Wn(evt);
  }
  Pn(evt) {
    evt.preventDefault();
    this.dn = false;
    _RotationGizmo.an = "none";
    this.Xn();
    this.qn = Vector3.zero();
    this.fn = Quaternion.fromCopyQuaternion(this.km.getTransform().localRotation);
    this.kn = Quaternion.fromCopyQuaternion(this.fn);
    this.jn = void 0;
    this.en.setComponents(0, 0);
    this.bn.setComponents(0, 0);
    this.mn.setComponents(0, 0, 0);
    this.gn = 0;
    this.hn = 0;
  }
  Vn(evt, axis) {
    var _a;
    const resources = _RotationGizmo.cn(this.c);
    if (!resources) {
      return;
    }
    this.bn.setComponents(0, 0);
    const element = this.Yn(evt);
    let width = 1;
    let height = 1;
    let pointerX = 0;
    let pointerY = 0;
    if (element) {
      const rect = element.getBoundingClientRect();
      width = rect.width || element.clientWidth || 1;
      height = rect.height || element.clientHeight || 1;
      pointerX = evt.clientX - rect.left;
      pointerY = evt.clientY - rect.top;
      this.jn = element;
    } else {
      this.jn = void 0;
    }
    this.en.setComponents(pointerX, pointerY);
    this.gn = 2 * Math.PI / Math.max(width, height, 1);
    this.hn = 0;
    const axisForQuat = this.Zn(axis);
    Vector3.normalizeTo(axisForQuat, this.mn);
    const activeCamera = this.c.componentRepository.getComponent(
      CameraComponent,
      CameraComponent.getCurrent(this.c)
    );
    const groupSceneGraph = (_a = resources.groupEntity) == null ? void 0 : _a.getSceneGraph();
    if (!element || !activeCamera || !groupSceneGraph) {
      this.nn(axis);
      return;
    }
    const axisLocal = _RotationGizmo.un(axis);
    const tangentLocal = Vector3.crossTo(this.qn, axisLocal, _RotationGizmo.Jn);
    if (tangentLocal.lengthSquared() < 1e-10) {
      this._n(axis, tangentLocal);
    }
    Vector3.normalizeTo(tangentLocal, tangentLocal);
    const tangentWorld = this.zn(tangentLocal, _RotationGizmo.Kn);
    if (tangentWorld.lengthSquared() < 1e-10) {
      this.$n(axisLocal, activeCamera, tangentWorld);
    }
    if (tangentWorld.lengthSquared() < 1e-10) {
      this.nn(axis);
      return;
    }
    Vector3.normalizeTo(tangentWorld, tangentWorld);
    const centerWorld = groupSceneGraph.matrixInner.getTranslateTo(_RotationGizmo.In);
    const pvMatrix = MutableMatrix44.multiplyTo(
      activeCamera.projectionMatrix,
      activeCamera.viewMatrix,
      _RotationGizmo.Cn
    );
    const clipCenter = pvMatrix.multiplyVectorTo(
      _RotationGizmo.Dn.setComponents(centerWorld.x, centerWorld.y, centerWorld.z, 1),
      _RotationGizmo.Fn
    );
    const clipTangent = pvMatrix.multiplyVectorTo(
      _RotationGizmo.En.setComponents(
        centerWorld.x + tangentWorld.x,
        centerWorld.y + tangentWorld.y,
        centerWorld.z + tangentWorld.z,
        1
      ),
      _RotationGizmo.Gn
    );
    const w0 = clipCenter.w;
    const w1 = clipTangent.w;
    if (w0 === 0 || w1 === 0) {
      this.nn(axis);
      return;
    }
    const ndcCenterX = clipCenter.x / w0;
    const ndcCenterY = clipCenter.y / w0;
    const ndcTangentX = clipTangent.x / w1;
    const ndcTangentY = clipTangent.y / w1;
    const screenTangentX = (ndcTangentX - ndcCenterX) * width * 0.5;
    const screenTangentY = -(ndcTangentY - ndcCenterY) * height * 0.5;
    const length = Math.hypot(screenTangentX, screenTangentY);
    if (length < 1e-5) {
      this.nn(axis);
      return;
    }
    this.bn.setComponents(screenTangentX / length, screenTangentY / length);
  }
  nn(axis) {
    if (axis === "x") {
      this.bn.setComponents(0, -1);
    } else if (axis === "y") {
      this.bn.setComponents(1, 0);
    } else {
      this.bn.setComponents(1, 0);
    }
  }
  _n(axis, out) {
    if (axis === "x") {
      out.setComponents(0, 0, 1);
    } else if (axis === "y") {
      out.setComponents(0, 0, 1);
    } else {
      out.setComponents(0, 1, 0);
    }
  }
  $n(axisLocal, camera, out) {
    const axisWorld = this.zn(axisLocal, _RotationGizmo.Hn);
    if (axisWorld.lengthSquared() < 1e-10) {
      out.setComponents(1, 0, 0);
      return;
    }
    Vector3.normalizeTo(axisWorld, axisWorld);
    Vector3.crossTo(axisWorld, camera.directionInner, out);
    if (out.lengthSquared() < 1e-10) {
      Vector3.crossTo(camera.upInner, axisWorld, out);
    }
    if (out.lengthSquared() < 1e-10) {
      this.ao(axisWorld, out);
    }
  }
  ao(axis, out) {
    if (Math.abs(axis.x) < 0.9) {
      out.setComponents(0, -axis.z, axis.y);
    } else {
      out.setComponents(-axis.y, axis.x, 0);
    }
    if (out.lengthSquared() < 1e-10) {
      out.setComponents(1, 0, 0);
    }
  }
  Wn(evt) {
    const element = this.jn;
    if (!element || this.gn === 0) {
      return;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
    const currentX = evt.clientX - rect.left;
    const currentY = evt.clientY - rect.top;
    const deltaX = currentX - this.en.x;
    const deltaY = currentY - this.en.y;
    this.en.setComponents(currentX, currentY);
    if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) {
      return;
    }
    if (deltaX === 0 && deltaY === 0) {
      return;
    }
    const scalar = -deltaX * this.bn.x - deltaY * this.bn.y;
    if (scalar === 0) {
      return;
    }
    const deltaAngle = scalar * this.gn;
    if (!Number.isFinite(deltaAngle) || deltaAngle === 0) {
      return;
    }
    this.hn += deltaAngle;
    const deltaQuat = Quaternion.fromAxisAngle(this.mn, this.hn);
    this.kn = Quaternion.multiply(deltaQuat, this.fn);
    this._update();
  }
  zn(vec, out) {
    var _a;
    const resources = _RotationGizmo.cn(this.c);
    const groupSceneGraph = (_a = resources == null ? void 0 : resources.groupEntity) == null ? void 0 : _a.getSceneGraph();
    if (!groupSceneGraph) {
      return out.setComponents(vec.x, vec.y, vec.z);
    }
    const matrix = groupSceneGraph.matrixInner;
    const x = vec.x;
    const y = vec.y;
    const z = vec.z;
    const worldX = matrix.m00 * x + matrix.m01 * y + matrix.m02 * z;
    const worldY = matrix.m10 * x + matrix.m11 * y + matrix.m12 * z;
    const worldZ = matrix.m20 * x + matrix.m21 * y + matrix.m22 * z;
    return out.setComponents(worldX, worldY, worldZ);
  }
  Yn(evt) {
    var _a;
    let element = evt.target;
    if (!(element == null ? void 0 : element.getBoundingClientRect)) {
      element = (_a = this.c.config.eventTargetDom) != null ? _a : null;
    }
    if (!(element == null ? void 0 : element.getBoundingClientRect)) {
      return void 0;
    }
    return element;
  }
  Un() {
    if (this.ln) {
      return;
    }
    InputManager.disableCameraController();
    this.ln = true;
  }
  Xn() {
    if (!this.ln) {
      return;
    }
    InputManager.enableCameraController();
    this.ln = false;
  }
  static Tn(position, axis) {
    switch (axis) {
      case "x":
        return Vector3.fromCopy3(0, position.y, position.z);
      case "y":
        return Vector3.fromCopy3(position.x, 0, position.z);
      default:
        return Vector3.fromCopy3(position.x, position.y, 0);
    }
  }
  Zn(axis) {
    const parent = this.km.getSceneGraph().parent;
    if (_RotationGizmo.pn === "local" || Is.not.exist(parent)) {
      return _RotationGizmo.un(axis);
    }
    const worldMatrix = parent.matrixInner.getRotate();
    const rotMat = Matrix33.fromCopy9RowMajor(
      worldMatrix.m00,
      worldMatrix.m01,
      worldMatrix.m02,
      worldMatrix.m10,
      worldMatrix.m11,
      worldMatrix.m12,
      worldMatrix.m20,
      worldMatrix.m21,
      worldMatrix.m22
    );
    const invRot = Matrix33.transpose(rotMat);
    return invRot.multiplyVector(_RotationGizmo.un(axis));
  }
  static un(axis) {
    switch (axis) {
      case "x":
        return _RotationGizmo.An;
      case "y":
        return _RotationGizmo.wm;
      default:
        return _RotationGizmo.Bn;
    }
  }
  static Rn(engine, evt, local = false) {
    const resources = _RotationGizmo.cn(engine);
    const empty = { result: false };
    if (!resources) {
      return { xResult: empty, yResult: empty, zResult: empty };
    }
    const rect = evt.target.getBoundingClientRect();
    const width = evt.target.clientWidth;
    const height = evt.target.clientHeight;
    const x = evt.clientX - rect.left;
    const y = rect.height - (evt.clientY - rect.top);
    const viewport = Vector4.fromCopy4(0, 0, width, height);
    const activeCamera = engine.componentRepository.getComponent(CameraComponent, CameraComponent.getCurrent(engine));
    const caster = local ? _RotationGizmo.bo : _RotationGizmo.co;
    if (Is.not.exist(activeCamera)) {
      return { xResult: empty, yResult: empty, zResult: empty };
    }
    const xResult = caster(x, y, activeCamera, viewport, resources.xRingEntity);
    const yResult = caster(x, y, activeCamera, viewport, resources.yRingEntity);
    const zResult = caster(x, y, activeCamera, viewport, resources.zRingEntity);
    return { xResult, yResult, zResult };
  }
  static co(x, y, camera, viewport, ...entities) {
    var _a, _b, _c, _d;
    let closestResult = { result: false };
    for (const entity of entities) {
      if (Is.not.exist(entity)) {
        continue;
      }
      const result = entity.getMesh().castRayFromScreenInWorld(x, y, camera, viewport, 0);
      if (!result.result) {
        continue;
      }
      const currentDistance = (_b = (_a = result.data) == null ? void 0 : _a.t) != null ? _b : Number.POSITIVE_INFINITY;
      const closestDistance = (_d = (_c = closestResult.data) == null ? void 0 : _c.t) != null ? _d : Number.POSITIVE_INFINITY;
      if (!closestResult.result || currentDistance < closestDistance) {
        closestResult = result;
      }
    }
    return closestResult;
  }
  static bo(x, y, camera, viewport, ...entities) {
    var _a, _b, _c, _d;
    let closestResult = { result: false };
    for (const entity of entities) {
      if (Is.not.exist(entity)) {
        continue;
      }
      const result = entity.getMesh().castRayFromScreenInLocal(x, y, camera, viewport, 0);
      if (!result.result) {
        continue;
      }
      const currentDistance = (_b = (_a = result.data) == null ? void 0 : _a.t) != null ? _b : Number.POSITIVE_INFINITY;
      const closestDistance = (_d = (_c = closestResult.data) == null ? void 0 : _c.t) != null ? _d : Number.POSITIVE_INFINITY;
      if (!closestResult.result || currentDistance < closestDistance) {
        closestResult = result;
      }
    }
    return closestResult;
  }
  static tn(engine, axis, material) {
    const radius = _RotationGizmo.Sm;
    const ring = new Ring(engine);
    ring.generate({
      radius,
      thickness: radius * 0.1,
      segments: 64,
      axis,
      material
    });
    return ring;
  }
  static Sn(candidates) {
    var _a, _b, _c, _d;
    let closest;
    for (const candidate of candidates) {
      if (!candidate.result.result) {
        continue;
      }
      const distance = (_b = (_a = candidate.result.data) == null ? void 0 : _a.t) != null ? _b : Number.POSITIVE_INFINITY;
      if (!closest || distance < ((_d = (_c = closest.result.data) == null ? void 0 : _c.t) != null ? _d : Number.POSITIVE_INFINITY)) {
        closest = candidate;
      }
    }
    return closest;
  }
  static sn(engine, color) {
    const material = createClassicUberMaterial(engine);
    material.alphaMode = AlphaMode.Blend;
    material.renderState.cullMode = "none";
    setParamByName(material, "diffuseColorFactor", color);
    return material;
  }
  /**
   * Cleans up all static resources for a specific Engine.
   * This removes the resources associated with the engine from the map.
   * @internal Called from Engine.destroy()
   */
  static _cleanupForEngine(engine) {
    _RotationGizmo.on.delete(engine.objectUID);
    _RotationGizmo.an = "none";
  }
};
/** Resources managed per-Engine instance */
_RotationGizmo.on = /* @__PURE__ */ new Map();
_RotationGizmo.an = "none";
_RotationGizmo.pn = "world";
_RotationGizmo.Sm = 1;
/** Gizmo size as a fraction of the viewport height (ring radius). */
_RotationGizmo.Jm = 0.08;
_RotationGizmo.An = Vector3.fromCopy3(1, 0, 0);
_RotationGizmo.wm = Vector3.fromCopy3(0, 1, 0);
_RotationGizmo.Bn = Vector3.fromCopy3(0, 0, 1);
_RotationGizmo.zc = MutableMatrix44.zero();
_RotationGizmo.Ic = MutableMatrix44.zero();
_RotationGizmo.Cn = MutableMatrix44.zero();
_RotationGizmo.Dn = MutableVector4.zero();
_RotationGizmo.En = MutableVector4.zero();
_RotationGizmo.Fn = MutableVector4.zero();
_RotationGizmo.Gn = MutableVector4.zero();
_RotationGizmo.Hc = MutableVector3.zero();
_RotationGizmo.Dc = MutableVector3.zero();
_RotationGizmo.Ec = MutableVector3.zero();
_RotationGizmo.eo = MutableVector3.zero();
_RotationGizmo.fo = MutableVector3.zero();
_RotationGizmo.go = MutableVector3.zero();
_RotationGizmo.Hn = MutableVector3.zero();
_RotationGizmo.In = MutableVector3.zero();
_RotationGizmo.Jn = MutableVector3.zero();
_RotationGizmo.Kn = MutableVector3.zero();
/** Reusable quaternion for world-rotation calculations (avoids per-frame allocations) */
_RotationGizmo.vn = MutableQuaternion.identity();
var RotationGizmo = _RotationGizmo;
export {
  RotationGizmo
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2l6bW9zL1JvdGF0aW9uR2l6bW8udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBjcmVhdGVNZXNoRW50aXR5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvY3JlYXRlTWVzaEVudGl0eSc7XG5pbXBvcnQgeyBjcmVhdGVHcm91cEVudGl0eSB9IGZyb20gJy4uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9jcmVhdGVHcm91cEVudGl0eSc7XG5pbXBvcnQgeyBBbHBoYU1vZGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9BbHBoYU1vZGUnO1xuaW1wb3J0IHsgTWVzaCB9IGZyb20gJy4uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHsgUmluZyB9IGZyb20gJy4uL2dlb21ldHJ5L3NoYXBlcy9SaW5nJztcbmltcG9ydCB0eXBlIHsgUmF5Y2FzdFJlc3VsdEV4MSB9IGZyb20gJy4uL2dlb21ldHJ5L3R5cGVzL0dlb21ldHJ5VHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBJTWVzaEVudGl0eSwgSVNjZW5lR3JhcGhFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgeyBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsIH0gZnJvbSAnLi4vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgc2V0UGFyYW1CeU5hbWUgfSBmcm9tICcuLi9tYXRlcmlhbHMvc2NoZW1hL2RlZmluZU1hdGVyaWFsVHlwZSc7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE1hdHJpeDMzIH0gZnJvbSAnLi4vbWF0aC9NYXRyaXgzMyc7XG5pbXBvcnQgeyBNdXRhYmxlTWF0cml4NDQgfSBmcm9tICcuLi9tYXRoL011dGFibGVNYXRyaXg0NCc7XG5pbXBvcnQgeyBNdXRhYmxlUXVhdGVybmlvbiB9IGZyb20gJy4uL21hdGgvTXV0YWJsZVF1YXRlcm5pb24nO1xuaW1wb3J0IHsgTXV0YWJsZVZlY3RvcjIgfSBmcm9tICcuLi9tYXRoL011dGFibGVWZWN0b3IyJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlVmVjdG9yMyc7XG5pbXBvcnQgeyBNdXRhYmxlVmVjdG9yNCB9IGZyb20gJy4uL21hdGgvTXV0YWJsZVZlY3RvcjQnO1xuaW1wb3J0IHsgUXVhdGVybmlvbiB9IGZyb20gJy4uL21hdGgvUXVhdGVybmlvbic7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi9taXNjL0lzJztcbmltcG9ydCB7IGFzc2VydEV4aXN0IH0gZnJvbSAnLi4vbWlzYy9NaXNjVXRpbCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgZ2V0RXZlbnQsIElOUFVUX0hBTkRMSU5HX1NUQVRFX0dJWk1PX1JPVEFUSU9OLCBJbnB1dE1hbmFnZXIgfSBmcm9tICcuLi9zeXN0ZW0vSW5wdXRNYW5hZ2VyJztcbmltcG9ydCB7IEdpem1vIH0gZnJvbSAnLi9HaXptbyc7XG5cbmRlY2xhcmUgbGV0IHdpbmRvdzogYW55O1xuXG50eXBlIEF4aXMgPSAneCcgfCAneScgfCAneic7XG5cbi8qKlxuICogSW50ZXJuYWwgcmVzb3VyY2VzIGZvciBSb3RhdGlvbkdpem1vLCBtYW5hZ2VkIHBlci1FbmdpbmUuXG4gKiBAaW50ZXJuYWxcbiAqL1xuaW50ZXJmYWNlIFJvdGF0aW9uR2l6bW9SZXNvdXJjZXMge1xuICBncm91cEVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHk7XG4gIHhSaW5nRW50aXR5OiBJTWVzaEVudGl0eTtcbiAgeVJpbmdFbnRpdHk6IElNZXNoRW50aXR5O1xuICB6UmluZ0VudGl0eTogSU1lc2hFbnRpdHk7XG4gIHhSaW5nTWVzaDogTWVzaDtcbiAgeVJpbmdNZXNoOiBNZXNoO1xuICB6UmluZ01lc2g6IE1lc2g7XG4gIHhSaW5nTWF0ZXJpYWw6IE1hdGVyaWFsO1xuICB5UmluZ01hdGVyaWFsOiBNYXRlcmlhbDtcbiAgelJpbmdNYXRlcmlhbDogTWF0ZXJpYWw7XG4gIHhSaW5nUHJpbWl0aXZlOiBSaW5nO1xuICB5UmluZ1ByaW1pdGl2ZTogUmluZztcbiAgelJpbmdQcmltaXRpdmU6IFJpbmc7XG59XG5cbi8qKlxuICogUm90YXRpb25HaXptbyBwcm92aWRlcyBpbnRlcmFjdGl2ZSByb3RhdGlvbiByaW5ncyBmb3IgbWFuaXB1bGF0aW5nIGVudGl0eSBvcmllbnRhdGlvbi5cbiAqIEl0IG9mZmVycyB0aHJlZSBjb2xvci1jb2RlZCByaW5ncyAoWDogcmVkLCBZOiBncmVlbiwgWjogYmx1ZSkgdGhhdCByZXNwb25kIHRvIHBvaW50ZXJcbiAqIGRyYWcgb3BlcmF0aW9ucyBib3RoIGluIHdvcmxkIHNwYWNlIGFuZCBpbiBsb2NhbCBzcGFjZSBhbGlnbmVkIHRvIHRoZSB0YXJnZXQgaGllcmFyY2h5LlxuICovXG5leHBvcnQgY2xhc3MgUm90YXRpb25HaXptbyBleHRlbmRzIEdpem1vIHtcbiAgLyoqIFJlc291cmNlcyBtYW5hZ2VkIHBlci1FbmdpbmUgaW5zdGFuY2UgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19yZXNvdXJjZXNNYXA6IE1hcDxudW1iZXIsIFJvdGF0aW9uR2l6bW9SZXNvdXJjZXM+ID0gbmV3IE1hcCgpO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fYWN0aXZlQXhpczogQXhpcyB8ICdub25lJyA9ICdub25lJztcbiAgcHJpdmF0ZSBzdGF0aWMgX19zcGFjZTogJ2xvY2FsJyB8ICd3b3JsZCcgPSAnd29ybGQnO1xuICBwcml2YXRlIHN0YXRpYyBfX2xlbmd0aCA9IDE7XG4gIC8qKiBHaXptbyBzaXplIGFzIGEgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodCAocmluZyByYWRpdXMpLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3NjcmVlblNwYWNlUmF0aW8gPSAwLjA4O1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3VuaXRYID0gVmVjdG9yMy5mcm9tQ29weTMoMSwgMCwgMCk7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fdW5pdFkgPSBWZWN0b3IzLmZyb21Db3B5MygwLCAxLCAwKTtcbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX191bml0WiA9IFZlY3RvcjMuZnJvbUNvcHkzKDAsIDAsIDEpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcE1hdHJpeDQ0XzAgPSBNdXRhYmxlTWF0cml4NDQuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcE1hdHJpeDQ0XzEgPSBNdXRhYmxlTWF0cml4NDQuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcE1hdHJpeDQ0XzIgPSBNdXRhYmxlTWF0cml4NDQuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcFZlY3RvcjRfMCA9IE11dGFibGVWZWN0b3I0Lnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX190bXBWZWN0b3I0XzEgPSBNdXRhYmxlVmVjdG9yNC56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fdG1wVmVjdG9yNF8yID0gTXV0YWJsZVZlY3RvcjQuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcFZlY3RvcjRfMyA9IE11dGFibGVWZWN0b3I0Lnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX190bXBWZWN0b3IzXzAgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fdG1wVmVjdG9yM18xID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcFZlY3RvcjNfMiA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX190bXBWZWN0b3IzXzMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fdG1wVmVjdG9yM180ID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcFZlY3RvcjNfNSA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX190bXBWZWN0b3IzXzYgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fdG1wVmVjdG9yM183ID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcFZlY3RvcjNfOCA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX190bXBWZWN0b3IzXzkgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIC8qKiBSZXVzYWJsZSBxdWF0ZXJuaW9uIGZvciB3b3JsZC1yb3RhdGlvbiBjYWxjdWxhdGlvbnMgKGF2b2lkcyBwZXItZnJhbWUgYWxsb2NhdGlvbnMpICovXG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fdG1wUXVhdGVybmlvbl8wID0gTXV0YWJsZVF1YXRlcm5pb24uaWRlbnRpdHkoKTtcblxuICBwcml2YXRlIF9faXNQb2ludGVyRG93biA9IGZhbHNlO1xuICBwcml2YXRlIF9fc3RhcnRWZWN0b3IgPSBWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBfX2RlbHRhUXVhdGVybmlvbiA9IFF1YXRlcm5pb24uaWRlbnRpdHkoKTtcbiAgcHJpdmF0ZSBfX3RhcmdldFJvdGF0aW9uQmFja3VwID0gUXVhdGVybmlvbi5pZGVudGl0eSgpO1xuICBwcml2YXRlIF9fbGF0ZXN0VGFyZ2V0RW50aXR5PzogSVNjZW5lR3JhcGhFbnRpdHk7XG4gIHByaXZhdGUgX19vblBvaW50ZXJEb3duRnVuYyA9IHRoaXMuX19vblBvaW50ZXJEb3duLmJpbmQodGhpcyk7XG4gIHByaXZhdGUgX19vblBvaW50ZXJNb3ZlRnVuYyA9IHRoaXMuX19vblBvaW50ZXJNb3ZlLmJpbmQodGhpcyk7XG4gIHByaXZhdGUgX19vblBvaW50ZXJVcEZ1bmMgPSB0aGlzLl9fb25Qb2ludGVyVXAuYmluZCh0aGlzKTtcbiAgcHJpdmF0ZSBfX2lzQ2FtZXJhQ29udHJvbGxlckRpc2FibGVkID0gZmFsc2U7XG4gIHByaXZhdGUgX19wb2ludGVyUHJldiA9IE11dGFibGVWZWN0b3IyLnplcm8oKTtcbiAgcHJpdmF0ZSBfX2RyYWdTY3JlZW5EaXJlY3Rpb24gPSBNdXRhYmxlVmVjdG9yMi56ZXJvKCk7XG4gIHByaXZhdGUgX19yb3RhdGlvbkF4aXNGb3JRdWF0ZXJuaW9uID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIF9fZHJhZ1NjYWxlID0gMDtcbiAgcHJpdmF0ZSBfX2FjY3VtdWxhdGVkQW5nbGUgPSAwO1xuICBwcml2YXRlIF9fYWN0aXZlUG9pbnRlckVsZW1lbnQ/OiBIVE1MRWxlbWVudDtcblxuICAvKipcbiAgICogR2V0cyB0aGUgcmVzb3VyY2VzIGZvciBhIHNwZWNpZmljIGVuZ2luZSwgb3IgdW5kZWZpbmVkIGlmIG5vdCBpbml0aWFsaXplZC5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0UmVzb3VyY2VzKGVuZ2luZTogRW5naW5lKTogUm90YXRpb25HaXptb1Jlc291cmNlcyB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIFJvdGF0aW9uR2l6bW8uX19yZXNvdXJjZXNNYXAuZ2V0KGVuZ2luZS5vYmplY3RVSUQpO1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gQWNjZXNzb3JzXG4gIC8vL1xuICAvLy9cblxuICBnZXQgaXNTZXR1cCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gSXMuZXhpc3QodGhpcy5fX3RvcEVudGl0eSk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcmluZyByYWRpdXMgb2YgdGhlIGdpem1vLlxuICAgKiBAcGFyYW0gdmFsIC0gVGhlIHJpbmcgcmFkaXVzIHZhbHVlXG4gICAqIEBkZXByZWNhdGVkIFRoZSBnaXptbyBzaXplIGlzIG5vdyBkZXJpdmVkIGZyb20gdGhlIGNhbWVyYSBzbyB0aGF0IGl0IHN0YXlzXG4gICAqIGNvbnN0YW50IGluIHNjcmVlbiBzcGFjZS4gVGhpcyB2YWx1ZSBvbmx5IGFmZmVjdHMgdGhlIGdlb21ldHJ5IGdlbmVyYXRlZFxuICAgKiBiZWZvcmUgdGhlIGdpem1vIHJlc291cmNlcyBhcmUgY3JlYXRlZC5cbiAgICovXG4gIHNldCBsZW5ndGgodmFsOiBudW1iZXIpIHtcbiAgICBSb3RhdGlvbkdpem1vLl9fbGVuZ3RoID0gdmFsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHJpbmcgcmFkaXVzIG9mIHRoZSBnaXptby5cbiAgICogQHJldHVybnMgVGhlIHJpbmcgcmFkaXVzIHZhbHVlXG4gICAqIEBkZXByZWNhdGVkIFRoZSBnaXptbyBzaXplIGlzIG5vdyBkZXJpdmVkIGZyb20gdGhlIGNhbWVyYSBzbyB0aGF0IGl0IHN0YXlzXG4gICAqIGNvbnN0YW50IGluIHNjcmVlbiBzcGFjZS4gVGhpcyB2YWx1ZSBvbmx5IGFmZmVjdHMgdGhlIGdlb21ldHJ5IGdlbmVyYXRlZFxuICAgKiBiZWZvcmUgdGhlIGdpem1vIHJlc291cmNlcyBhcmUgY3JlYXRlZC5cbiAgICovXG4gIGdldCBsZW5ndGgoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gUm90YXRpb25HaXptby5fX2xlbmd0aDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBnaXptbyBzaXplIGFzIGEgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogVGhlIHVuaXQgcmluZyByYWRpdXMgaXMgcHJvamVjdGVkIHRvIHRoaXMgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogQHBhcmFtIHZhbCAtIFRoZSByYXRpbyBvZiB0aGUgdmlld3BvcnQgaGVpZ2h0IChmb3IgZXhhbXBsZSwgMC4wOCBmb3IgOCUpXG4gICAqL1xuICBzZXQgc2NyZWVuU3BhY2VSYXRpbyh2YWw6IG51bWJlcikge1xuICAgIFJvdGF0aW9uR2l6bW8uX19zY3JlZW5TcGFjZVJhdGlvID0gdmFsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGdpem1vIHNpemUgYXMgYSBmcmFjdGlvbiBvZiB0aGUgdmlld3BvcnQgaGVpZ2h0LlxuICAgKiBAcmV0dXJucyBUaGUgcmF0aW8gb2YgdGhlIHZpZXdwb3J0IGhlaWdodCBvY2N1cGllZCBieSB0aGUgZ2l6bW8ncyB1bml0IHJpbmcgcmFkaXVzXG4gICAqL1xuICBnZXQgc2NyZWVuU3BhY2VSYXRpbygpOiBudW1iZXIge1xuICAgIHJldHVybiBSb3RhdGlvbkdpem1vLl9fc2NyZWVuU3BhY2VSYXRpbztcbiAgfVxuXG4gIGdldCBpc1Zpc2libGUoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19pc1Zpc2libGU7XG4gIH1cblxuICBzZXQgaXNWaXNpYmxlKGZsZzogYm9vbGVhbikge1xuICAgIGNvbnN0IHJlc291cmNlcyA9IFJvdGF0aW9uR2l6bW8uX19nZXRSZXNvdXJjZXModGhpcy5fX2VuZ2luZSk7XG4gICAgaWYgKCFyZXNvdXJjZXMpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2lzVmlzaWJsZSA9PT0gZmFsc2UgJiYgZmxnID09PSB0cnVlKSB7XG4gICAgICBsZXQgZXZlbnRUYXJnZXREb20gPSB3aW5kb3c7XG4gICAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2VuZ2luZS5jb25maWcuZXZlbnRUYXJnZXREb20pKSB7XG4gICAgICAgIGV2ZW50VGFyZ2V0RG9tID0gdGhpcy5fX2VuZ2luZS5jb25maWcuZXZlbnRUYXJnZXREb207XG4gICAgICB9XG4gICAgICBJbnB1dE1hbmFnZXIucmVnaXN0ZXIoSU5QVVRfSEFORExJTkdfU1RBVEVfR0laTU9fUk9UQVRJT04sIFtcbiAgICAgICAge1xuICAgICAgICAgIGV2ZW50TmFtZTogZ2V0RXZlbnQoJ3N0YXJ0JyksXG4gICAgICAgICAgaGFuZGxlcjogdGhpcy5fX29uUG9pbnRlckRvd25GdW5jLFxuICAgICAgICAgIG9wdGlvbnM6IHt9LFxuICAgICAgICAgIGNsYXNzSW5zdGFuY2U6IHRoaXMsXG4gICAgICAgICAgZXZlbnRUYXJnZXREb20sXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBldmVudE5hbWU6IGdldEV2ZW50KCdtb3ZlJyksXG4gICAgICAgICAgaGFuZGxlcjogdGhpcy5fX29uUG9pbnRlck1vdmVGdW5jLFxuICAgICAgICAgIG9wdGlvbnM6IHt9LFxuICAgICAgICAgIGNsYXNzSW5zdGFuY2U6IHRoaXMsXG4gICAgICAgICAgZXZlbnRUYXJnZXREb20sXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBldmVudE5hbWU6IGdldEV2ZW50KCdlbmQnKSxcbiAgICAgICAgICBoYW5kbGVyOiB0aGlzLl9fb25Qb2ludGVyVXBGdW5jLFxuICAgICAgICAgIG9wdGlvbnM6IHt9LFxuICAgICAgICAgIGNsYXNzSW5zdGFuY2U6IHRoaXMsXG4gICAgICAgICAgZXZlbnRUYXJnZXREb20sXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBldmVudE5hbWU6ICdwb2ludGVybGVhdmUnLFxuICAgICAgICAgIGhhbmRsZXI6IHRoaXMuX19vblBvaW50ZXJVcEZ1bmMsXG4gICAgICAgICAgb3B0aW9uczoge30sXG4gICAgICAgICAgY2xhc3NJbnN0YW5jZTogdGhpcyxcbiAgICAgICAgICBldmVudFRhcmdldERvbSxcbiAgICAgICAgfSxcbiAgICAgIF0pO1xuXG4gICAgICB0aGlzLl9fbGF0ZXN0VGFyZ2V0RW50aXR5ID0gdGhpcy5fX3RhcmdldDtcbiAgICAgIHRoaXMuX19hdHRhY2hTaGFyZWRHcm91cCgpO1xuICAgICAgdGhpcy5fX2FwcGx5U3BhY2VUb0dyb3VwKCk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX19pc1Zpc2libGUgPT09IHRydWUgJiYgZmxnID09PSBmYWxzZSkge1xuICAgICAgSW5wdXRNYW5hZ2VyLnVucmVnaXN0ZXIoSU5QVVRfSEFORExJTkdfU1RBVEVfR0laTU9fUk9UQVRJT04pO1xuICAgICAgdGhpcy5fX2lzUG9pbnRlckRvd24gPSBmYWxzZTtcbiAgICAgIFJvdGF0aW9uR2l6bW8uX19hY3RpdmVBeGlzID0gJ25vbmUnO1xuICAgIH1cblxuICAgIElucHV0TWFuYWdlci5zZXRBY3RpdmUoSU5QVVRfSEFORExJTkdfU1RBVEVfR0laTU9fUk9UQVRJT04sIGZsZyk7XG4gICAgdGhpcy5fX3NldFZpc2libGUoZmxnKTtcbiAgfVxuXG4gIHNldFNwYWNlKHNwYWNlOiAnbG9jYWwnIHwgJ3dvcmxkJykge1xuICAgIFJvdGF0aW9uR2l6bW8uX19zcGFjZSA9IHNwYWNlO1xuICAgIGlmICh0aGlzLl9faXNWaXNpYmxlKSB7XG4gICAgICB0aGlzLl9fYXBwbHlTcGFjZVRvR3JvdXAoKTtcbiAgICB9XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBQdWJsaWMgTWV0aG9kc1xuICAvLy9cbiAgLy8vXG5cbiAgX3NldHVwKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9fdG9Ta2lwU2V0dXAoKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHRhcmdldFNjZW5lR3JhcGggPSB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKTtcbiAgICBpZiAoIXRhcmdldFNjZW5lR3JhcGgpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLl9fdG9wRW50aXR5ID0gY3JlYXRlR3JvdXBFbnRpdHkodGhpcy5fX2VuZ2luZSk7XG4gICAgdGhpcy5fX3RvcEVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoYFJvdGF0aW9uR2l6bW9fb2ZfJHt0aGlzLl9fdGFyZ2V0LnVuaXF1ZU5hbWV9YCwgdHJ1ZSk7XG4gICAgdGhpcy5fX3RvcEVudGl0eS5nZXRTY2VuZUdyYXBoKCkhLnRvTWFrZVdvcmxkTWF0cml4VGhlU2FtZUFzTG9jYWxNYXRyaXggPSB0cnVlO1xuICAgIHRhcmdldFNjZW5lR3JhcGguX2FkZEdpem1vQ2hpbGQodGhpcy5fX3RvcEVudGl0eS5nZXRTY2VuZUdyYXBoKCkhKTtcblxuICAgIC8vIENoZWNrIGlmIHJlc291cmNlcyBhbHJlYWR5IGV4aXN0IGZvciB0aGlzIGVuZ2luZVxuICAgIGxldCByZXNvdXJjZXMgPSBSb3RhdGlvbkdpem1vLl9fZ2V0UmVzb3VyY2VzKHRoaXMuX19lbmdpbmUpO1xuICAgIGlmICghcmVzb3VyY2VzKSB7XG4gICAgICAvLyBDcmVhdGUgcmVzb3VyY2VzIGZvciB0aGlzIGVuZ2luZVxuICAgICAgcmVzb3VyY2VzID0gdGhpcy5fX2NyZWF0ZVJlc291cmNlcygpO1xuICAgICAgUm90YXRpb25HaXptby5fX3Jlc291cmNlc01hcC5zZXQodGhpcy5fX2VuZ2luZS5vYmplY3RVSUQsIHJlc291cmNlcyk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2F0dGFjaFNoYXJlZEdyb3VwKCk7XG4gICAgdGhpcy5fX2xhdGVzdFRhcmdldEVudGl0eSA9IHRoaXMuX190YXJnZXQ7XG5cbiAgICB0aGlzLnNldEdpem1vVGFnKCk7XG4gICAgdGhpcy5fX3RvcEVudGl0eS50cnlUb1NldFRhZyh7IHRhZzogJ0dpem1vJywgdmFsdWU6ICdSb3RhdGlvbicgfSk7XG4gICAgdGhpcy5fdXBkYXRlKCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhbGwgcmVzb3VyY2VzIG5lZWRlZCBmb3IgdGhlIGdpem1vLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZVJlc291cmNlcygpOiBSb3RhdGlvbkdpem1vUmVzb3VyY2VzIHtcbiAgICAvLyBYIHJpbmdcbiAgICBjb25zdCB4UmluZ0VudGl0eSA9IGNyZWF0ZU1lc2hFbnRpdHkodGhpcy5fX2VuZ2luZSk7XG4gICAgeFJpbmdFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKCdSb3RhdGlvbkdpem1vX3hSaW5nJywgdHJ1ZSk7XG4gICAgY29uc3QgeFJpbmdNYXRlcmlhbCA9IFJvdGF0aW9uR2l6bW8uX19jcmVhdGVSaW5nTWF0ZXJpYWwodGhpcy5fX2VuZ2luZSwgVmVjdG9yNC5mcm9tQ29weUFycmF5NChbMSwgMCwgMCwgMC44NV0pKTtcbiAgICBjb25zdCB4UmluZ01lc2ggPSBuZXcgTWVzaCh0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCB4UmluZ1ByaW1pdGl2ZSA9IFJvdGF0aW9uR2l6bW8uX19jcmVhdGVSaW5nUHJpbWl0aXZlKHRoaXMuX19lbmdpbmUsICd4JywgeFJpbmdNYXRlcmlhbCk7XG4gICAgeFJpbmdNZXNoLmFkZFByaW1pdGl2ZSh4UmluZ1ByaW1pdGl2ZSk7XG4gICAgeFJpbmdFbnRpdHkuZ2V0TWVzaCgpLnNldE1lc2goeFJpbmdNZXNoKTtcblxuICAgIC8vIFkgcmluZ1xuICAgIGNvbnN0IHlSaW5nRW50aXR5ID0gY3JlYXRlTWVzaEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICB5UmluZ0VudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1JvdGF0aW9uR2l6bW9feVJpbmcnLCB0cnVlKTtcbiAgICBjb25zdCB5UmluZ01hdGVyaWFsID0gUm90YXRpb25HaXptby5fX2NyZWF0ZVJpbmdNYXRlcmlhbCh0aGlzLl9fZW5naW5lLCBWZWN0b3I0LmZyb21Db3B5QXJyYXk0KFswLCAxLCAwLCAwLjg1XSkpO1xuICAgIGNvbnN0IHlSaW5nTWVzaCA9IG5ldyBNZXNoKHRoaXMuX19lbmdpbmUpO1xuICAgIGNvbnN0IHlSaW5nUHJpbWl0aXZlID0gUm90YXRpb25HaXptby5fX2NyZWF0ZVJpbmdQcmltaXRpdmUodGhpcy5fX2VuZ2luZSwgJ3knLCB5UmluZ01hdGVyaWFsKTtcbiAgICB5UmluZ01lc2guYWRkUHJpbWl0aXZlKHlSaW5nUHJpbWl0aXZlKTtcbiAgICB5UmluZ0VudGl0eS5nZXRNZXNoKCkuc2V0TWVzaCh5UmluZ01lc2gpO1xuXG4gICAgLy8gWiByaW5nXG4gICAgY29uc3QgelJpbmdFbnRpdHkgPSBjcmVhdGVNZXNoRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuICAgIHpSaW5nRW50aXR5LnRyeVRvU2V0VW5pcXVlTmFtZSgnUm90YXRpb25HaXptb196UmluZycsIHRydWUpO1xuICAgIGNvbnN0IHpSaW5nTWF0ZXJpYWwgPSBSb3RhdGlvbkdpem1vLl9fY3JlYXRlUmluZ01hdGVyaWFsKHRoaXMuX19lbmdpbmUsIFZlY3RvcjQuZnJvbUNvcHlBcnJheTQoWzAsIDAsIDEsIDAuODVdKSk7XG4gICAgY29uc3QgelJpbmdNZXNoID0gbmV3IE1lc2godGhpcy5fX2VuZ2luZSk7XG4gICAgY29uc3QgelJpbmdQcmltaXRpdmUgPSBSb3RhdGlvbkdpem1vLl9fY3JlYXRlUmluZ1ByaW1pdGl2ZSh0aGlzLl9fZW5naW5lLCAneicsIHpSaW5nTWF0ZXJpYWwpO1xuICAgIHpSaW5nTWVzaC5hZGRQcmltaXRpdmUoelJpbmdQcmltaXRpdmUpO1xuICAgIHpSaW5nRW50aXR5LmdldE1lc2goKS5zZXRNZXNoKHpSaW5nTWVzaCk7XG5cbiAgICAvLyBHcm91cCBlbnRpdHlcbiAgICBjb25zdCBncm91cEVudGl0eSA9IGNyZWF0ZUdyb3VwRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGdyb3VwRW50aXR5LFxuICAgICAgeFJpbmdFbnRpdHksXG4gICAgICB5UmluZ0VudGl0eSxcbiAgICAgIHpSaW5nRW50aXR5LFxuICAgICAgeFJpbmdNZXNoLFxuICAgICAgeVJpbmdNZXNoLFxuICAgICAgelJpbmdNZXNoLFxuICAgICAgeFJpbmdNYXRlcmlhbCxcbiAgICAgIHlSaW5nTWF0ZXJpYWwsXG4gICAgICB6UmluZ01hdGVyaWFsLFxuICAgICAgeFJpbmdQcmltaXRpdmUsXG4gICAgICB5UmluZ1ByaW1pdGl2ZSxcbiAgICAgIHpSaW5nUHJpbWl0aXZlLFxuICAgIH07XG4gIH1cblxuICBfdXBkYXRlKCk6IHZvaWQge1xuICAgIGlmICghSXMuZXhpc3QodGhpcy5fX3RvcEVudGl0eSkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBzZyA9IHRoaXMuX190YXJnZXQuZ2V0U2NlbmVHcmFwaCgpITtcbiAgICBjb25zdCBhYWJiID0gc2cud29ybGRNZXJnZWRBQUJCV2l0aFNrZWxldGFsO1xuICAgIC8vIEdpem1vIGVudGl0aWVzIGFyZSBhdHRhY2hlZCB3aXRoIHRvTWFrZVdvcmxkTWF0cml4VGhlU2FtZUFzTG9jYWxNYXRyaXggPSB0cnVlLFxuICAgIC8vIHNvIGxvY2FsIHZhbHVlcyBhcmUgd29ybGQgdmFsdWVzIGhlcmUuXG4gICAgY29uc3Qgd29ybGRQb3NpdGlvbiA9IGFhYmIuaXNWYW5pbGxhKCkgPyBzZy5wb3NpdGlvbiA6IGFhYmIuY2VudGVyUG9pbnQ7XG4gICAgY29uc3QgdHJhbnNmb3JtID0gdGhpcy5fX3RvcEVudGl0eS5nZXRUcmFuc2Zvcm0oKSE7XG4gICAgdHJhbnNmb3JtLmxvY2FsUG9zaXRpb24gPSB3b3JsZFBvc2l0aW9uO1xuXG4gICAgLy8gS2VlcCB0aGUgZ2l6bW8gYXQgYSBjb25zdGFudCBzaXplIG9uIHNjcmVlbiByZWdhcmRsZXNzIG9mIHRoZSB0YXJnZXQgc2l6ZS5cbiAgICBjb25zdCB1bmlmb3JtID0gR2l6bW8uX19jYWxjU2NyZWVuU3BhY2VTY2FsZSh0aGlzLl9fZW5naW5lLCB3b3JsZFBvc2l0aW9uLCBSb3RhdGlvbkdpem1vLl9fc2NyZWVuU3BhY2VSYXRpbyk7XG4gICAgdHJhbnNmb3JtLmxvY2FsU2NhbGUgPSBWZWN0b3IzLmZyb21Db3B5Myh1bmlmb3JtLCB1bmlmb3JtLCB1bmlmb3JtKTtcbiAgICAvLyBSZWZsZWN0IHRoZSBuZXcgc2NhbGUgaW4gdGhlIHNhbWUgZnJhbWUuIFRoZSBSZW5kZXIgc3RhZ2UgdXBsb2FkcyB0aGUgaW5zdGFuY2UgZGF0YVxuICAgIC8vIGJlZm9yZSB0aGUgbWF0cmljZXMgd291bGQgYmUgcmVjYWxjdWxhdGVkIGxhemlseSwgc28gbWF0ZXJpYWxpemUgdGhlbSBub3cuXG4gICAgdGhpcy5fX3VwZGF0ZVdvcmxkTWF0cmljZXNPZlN1YnRyZWUoKTtcblxuICAgIGlmICh0aGlzLl9faXNQb2ludGVyRG93biAmJiBSb3RhdGlvbkdpem1vLl9fYWN0aXZlQXhpcyAhPT0gJ25vbmUnKSB7XG4gICAgICBpZiAodGhpcy5fX2xhdGVzdFRhcmdldEVudGl0eSA9PT0gdGhpcy5fX3RhcmdldCkge1xuICAgICAgICB0aGlzLl9fdGFyZ2V0LmdldFRyYW5zZm9ybSgpLmxvY2FsUm90YXRpb24gPSBRdWF0ZXJuaW9uLmZyb21Db3B5UXVhdGVybmlvbih0aGlzLl9fZGVsdGFRdWF0ZXJuaW9uKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBfZGVzdHJveSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fZGVzdHJveVRvcEVudGl0eSgpO1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gUHJpdmF0ZSBoZWxwZXJzXG4gIC8vL1xuICAvLy9cblxuICBwcml2YXRlIF9fYXR0YWNoU2hhcmVkR3JvdXAoKSB7XG4gICAgY29uc3QgcmVzb3VyY2VzID0gUm90YXRpb25HaXptby5fX2dldFJlc291cmNlcyh0aGlzLl9fZW5naW5lKTtcbiAgICBpZiAoIUlzLmV4aXN0KHRoaXMuX190b3BFbnRpdHkpIHx8ICFyZXNvdXJjZXMpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdG9wU2NlbmVHcmFwaCA9IHRoaXMuX190b3BFbnRpdHkhLmdldFNjZW5lR3JhcGgoKTtcbiAgICBjb25zdCBncm91cFNjZW5lR3JhcGggPSByZXNvdXJjZXMuZ3JvdXBFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpO1xuICAgIHRvcFNjZW5lR3JhcGguYWRkQ2hpbGQoZ3JvdXBTY2VuZUdyYXBoKTtcbiAgICBncm91cFNjZW5lR3JhcGguYWRkQ2hpbGQocmVzb3VyY2VzLnhSaW5nRW50aXR5LmdldFNjZW5lR3JhcGgoKSk7XG4gICAgZ3JvdXBTY2VuZUdyYXBoLmFkZENoaWxkKHJlc291cmNlcy55UmluZ0VudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuICAgIGdyb3VwU2NlbmVHcmFwaC5hZGRDaGlsZChyZXNvdXJjZXMuelJpbmdFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpKTtcbiAgfVxuXG4gIHByaXZhdGUgX19hcHBseVNwYWNlVG9Hcm91cCgpIHtcbiAgICBjb25zdCByZXNvdXJjZXMgPSBSb3RhdGlvbkdpem1vLl9fZ2V0UmVzb3VyY2VzKHRoaXMuX19lbmdpbmUpO1xuICAgIGlmICghcmVzb3VyY2VzKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKFJvdGF0aW9uR2l6bW8uX19zcGFjZSA9PT0gJ2xvY2FsJykge1xuICAgICAgY29uc3QgcXVhdGVybmlvbiA9IFJvdGF0aW9uR2l6bW8uX190bXBRdWF0ZXJuaW9uXzA7XG4gICAgICBjb25zdCBwYXJlbnQgPSB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKS5wYXJlbnQ7XG4gICAgICBpZiAoSXMuZXhpc3QocGFyZW50KSkge1xuICAgICAgICBwYXJlbnQuZ2V0UXVhdGVybmlvblJlY3Vyc2l2ZWx5VG8ocXVhdGVybmlvbik7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBxdWF0ZXJuaW9uLmlkZW50aXR5KCk7XG4gICAgICB9XG4gICAgICByZXNvdXJjZXMuZ3JvdXBFbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxSb3RhdGlvbiA9IHF1YXRlcm5pb247XG4gICAgfSBlbHNlIHtcbiAgICAgIHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFJvdGF0aW9uID0gUm90YXRpb25HaXptby5fX3RtcFF1YXRlcm5pb25fMC5pZGVudGl0eSgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19vblBvaW50ZXJEb3duKGV2dDogUG9pbnRlckV2ZW50KSB7XG4gICAgdGhpcy5fX2lzUG9pbnRlckRvd24gPSB0cnVlO1xuICAgIHRoaXMuX19hY3RpdmVQb2ludGVyRWxlbWVudCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcG9pbnRlclByZXYuc2V0Q29tcG9uZW50cygwLCAwKTtcbiAgICB0aGlzLl9fZHJhZ1NjcmVlbkRpcmVjdGlvbi5zZXRDb21wb25lbnRzKDAsIDApO1xuICAgIHRoaXMuX19kcmFnU2NhbGUgPSAwO1xuICAgIHRoaXMuX19hY2N1bXVsYXRlZEFuZ2xlID0gMDtcbiAgICB0aGlzLl9fcm90YXRpb25BeGlzRm9yUXVhdGVybmlvbi5zZXRDb21wb25lbnRzKDAsIDAsIDApO1xuXG4gICAgY29uc3QgeyB4UmVzdWx0LCB5UmVzdWx0LCB6UmVzdWx0IH0gPSBSb3RhdGlvbkdpem1vLl9fY2FzdFJheSh0aGlzLl9fZW5naW5lLCBldnQsIHRydWUpO1xuICAgIFJvdGF0aW9uR2l6bW8uX19hY3RpdmVBeGlzID0gJ25vbmUnO1xuXG4gICAgY29uc3QgcGlja2VkID0gUm90YXRpb25HaXptby5fX3NlbGVjdENsb3Nlc3RBeGlzKFtcbiAgICAgIHsgYXhpczogJ3gnLCByZXN1bHQ6IHhSZXN1bHQgfSxcbiAgICAgIHsgYXhpczogJ3knLCByZXN1bHQ6IHlSZXN1bHQgfSxcbiAgICAgIHsgYXhpczogJ3onLCByZXN1bHQ6IHpSZXN1bHQgfSxcbiAgICBdKTtcblxuICAgIGlmIChwaWNrZWQpIHtcbiAgICAgIGFzc2VydEV4aXN0KHBpY2tlZC5yZXN1bHQuZGF0YSk7XG4gICAgICB0aGlzLl9fc3RhcnRWZWN0b3IgPSBWZWN0b3IzLm5vcm1hbGl6ZShSb3RhdGlvbkdpem1vLl9fcHJvamVjdFRvUGxhbmUocGlja2VkLnJlc3VsdC5kYXRhLnBvc2l0aW9uLCBwaWNrZWQuYXhpcykpO1xuICAgICAgUm90YXRpb25HaXptby5fX2FjdGl2ZUF4aXMgPSBwaWNrZWQuYXhpcztcbiAgICB9XG5cbiAgICBpZiAoUm90YXRpb25HaXptby5fX2FjdGl2ZUF4aXMgPT09ICdub25lJykge1xuICAgICAgdGhpcy5fX2lzUG9pbnRlckRvd24gPSBmYWxzZTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBPbmx5IHByZXZlbnQgZGVmYXVsdCBhZnRlciBjb25maXJtaW5nIGFuIGF4aXMgd2FzIHBpY2tlZFxuICAgIC8vIFRoaXMgYWxsb3dzIGNhbWVyYSBjb250cm9sbGVyIHRvIGhhbmRsZSBldmVudHMgd2hlbiBnaXptbyBpcyBub3QgYmVpbmcgdXNlZFxuICAgIGV2dC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIHRoaXMuX19kaXNhYmxlQ2FtZXJhQ29udHJvbGxlcigpO1xuICAgIHRoaXMuX190YXJnZXRSb3RhdGlvbkJhY2t1cCA9IFF1YXRlcm5pb24uZnJvbUNvcHlRdWF0ZXJuaW9uKHRoaXMuX190YXJnZXQuZ2V0VHJhbnNmb3JtKCkubG9jYWxSb3RhdGlvbik7XG4gICAgdGhpcy5fX2RlbHRhUXVhdGVybmlvbiA9IFF1YXRlcm5pb24uZnJvbUNvcHlRdWF0ZXJuaW9uKHRoaXMuX190YXJnZXRSb3RhdGlvbkJhY2t1cCk7XG4gICAgdGhpcy5fX3ByZXBhcmVMaW5lYXJEcmFnTWFwcGluZyhldnQsIFJvdGF0aW9uR2l6bW8uX19hY3RpdmVBeGlzKTtcbiAgfVxuXG4gIHByaXZhdGUgX19vblBvaW50ZXJNb3ZlKGV2dDogUG9pbnRlckV2ZW50KSB7XG4gICAgZXZ0LnByZXZlbnREZWZhdWx0KCk7XG4gICAgaWYgKElzLmZhbHNlKHRoaXMuX19pc1BvaW50ZXJEb3duKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGFjdGl2ZUF4aXMgPSBSb3RhdGlvbkdpem1vLl9fYWN0aXZlQXhpcztcbiAgICBpZiAoYWN0aXZlQXhpcyA9PT0gJ25vbmUnKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5fX2hhbmRsZUxpbmVhckRyYWcoZXZ0KTtcbiAgfVxuXG4gIHByaXZhdGUgX19vblBvaW50ZXJVcChldnQ6IFBvaW50ZXJFdmVudCkge1xuICAgIGV2dC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIHRoaXMuX19pc1BvaW50ZXJEb3duID0gZmFsc2U7XG4gICAgUm90YXRpb25HaXptby5fX2FjdGl2ZUF4aXMgPSAnbm9uZSc7XG4gICAgdGhpcy5fX2VuYWJsZUNhbWVyYUNvbnRyb2xsZXJJZk5lZWRlZCgpO1xuICAgIHRoaXMuX19zdGFydFZlY3RvciA9IFZlY3RvcjMuemVybygpO1xuICAgIHRoaXMuX190YXJnZXRSb3RhdGlvbkJhY2t1cCA9IFF1YXRlcm5pb24uZnJvbUNvcHlRdWF0ZXJuaW9uKHRoaXMuX190YXJnZXQuZ2V0VHJhbnNmb3JtKCkubG9jYWxSb3RhdGlvbik7XG4gICAgdGhpcy5fX2RlbHRhUXVhdGVybmlvbiA9IFF1YXRlcm5pb24uZnJvbUNvcHlRdWF0ZXJuaW9uKHRoaXMuX190YXJnZXRSb3RhdGlvbkJhY2t1cCk7XG4gICAgdGhpcy5fX2FjdGl2ZVBvaW50ZXJFbGVtZW50ID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19wb2ludGVyUHJldi5zZXRDb21wb25lbnRzKDAsIDApO1xuICAgIHRoaXMuX19kcmFnU2NyZWVuRGlyZWN0aW9uLnNldENvbXBvbmVudHMoMCwgMCk7XG4gICAgdGhpcy5fX3JvdGF0aW9uQXhpc0ZvclF1YXRlcm5pb24uc2V0Q29tcG9uZW50cygwLCAwLCAwKTtcbiAgICB0aGlzLl9fZHJhZ1NjYWxlID0gMDtcbiAgICB0aGlzLl9fYWNjdW11bGF0ZWRBbmdsZSA9IDA7XG4gIH1cblxuICBwcml2YXRlIF9fcHJlcGFyZUxpbmVhckRyYWdNYXBwaW5nKGV2dDogUG9pbnRlckV2ZW50LCBheGlzOiBBeGlzKSB7XG4gICAgY29uc3QgcmVzb3VyY2VzID0gUm90YXRpb25HaXptby5fX2dldFJlc291cmNlcyh0aGlzLl9fZW5naW5lKTtcbiAgICBpZiAoIXJlc291cmNlcykge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX19kcmFnU2NyZWVuRGlyZWN0aW9uLnNldENvbXBvbmVudHMoMCwgMCk7XG5cbiAgICBjb25zdCBlbGVtZW50ID0gdGhpcy5fX3Jlc29sdmVQb2ludGVyRWxlbWVudChldnQpO1xuICAgIGxldCB3aWR0aCA9IDE7XG4gICAgbGV0IGhlaWdodCA9IDE7XG4gICAgbGV0IHBvaW50ZXJYID0gMDtcbiAgICBsZXQgcG9pbnRlclkgPSAwO1xuICAgIGlmIChlbGVtZW50KSB7XG4gICAgICBjb25zdCByZWN0ID0gZWxlbWVudC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICAgIHdpZHRoID0gcmVjdC53aWR0aCB8fCBlbGVtZW50LmNsaWVudFdpZHRoIHx8IDE7XG4gICAgICBoZWlnaHQgPSByZWN0LmhlaWdodCB8fCBlbGVtZW50LmNsaWVudEhlaWdodCB8fCAxO1xuICAgICAgcG9pbnRlclggPSBldnQuY2xpZW50WCAtIHJlY3QubGVmdDtcbiAgICAgIHBvaW50ZXJZID0gZXZ0LmNsaWVudFkgLSByZWN0LnRvcDtcbiAgICAgIHRoaXMuX19hY3RpdmVQb2ludGVyRWxlbWVudCA9IGVsZW1lbnQ7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX19hY3RpdmVQb2ludGVyRWxlbWVudCA9IHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICB0aGlzLl9fcG9pbnRlclByZXYuc2V0Q29tcG9uZW50cyhwb2ludGVyWCwgcG9pbnRlclkpO1xuICAgIHRoaXMuX19kcmFnU2NhbGUgPSAoMiAqIE1hdGguUEkpIC8gTWF0aC5tYXgod2lkdGgsIGhlaWdodCwgMSk7XG4gICAgdGhpcy5fX2FjY3VtdWxhdGVkQW5nbGUgPSAwO1xuXG4gICAgY29uc3QgYXhpc0ZvclF1YXQgPSB0aGlzLl9fZ2V0QXhpc0ZvclF1YXRlcm5pb24oYXhpcyk7XG4gICAgVmVjdG9yMy5ub3JtYWxpemVUbyhheGlzRm9yUXVhdCwgdGhpcy5fX3JvdGF0aW9uQXhpc0ZvclF1YXRlcm5pb24pO1xuXG4gICAgY29uc3QgYWN0aXZlQ2FtZXJhID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChcbiAgICAgIENhbWVyYUNvbXBvbmVudCxcbiAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KHRoaXMuX19lbmdpbmUpXG4gICAgKSBhcyBDYW1lcmFDb21wb25lbnQgfCB1bmRlZmluZWQ7XG4gICAgY29uc3QgZ3JvdXBTY2VuZUdyYXBoID0gcmVzb3VyY2VzLmdyb3VwRW50aXR5Py5nZXRTY2VuZUdyYXBoKCk7XG4gICAgaWYgKCFlbGVtZW50IHx8ICFhY3RpdmVDYW1lcmEgfHwgIWdyb3VwU2NlbmVHcmFwaCkge1xuICAgICAgdGhpcy5fX3NldERlZmF1bHREcmFnRGlyZWN0aW9uKGF4aXMpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGF4aXNMb2NhbCA9IFJvdGF0aW9uR2l6bW8uX19nZXRBeGlzVmVjdG9yKGF4aXMpO1xuICAgIGNvbnN0IHRhbmdlbnRMb2NhbCA9IFZlY3RvcjMuY3Jvc3NUbyh0aGlzLl9fc3RhcnRWZWN0b3IsIGF4aXNMb2NhbCwgUm90YXRpb25HaXptby5fX3RtcFZlY3RvcjNfOCk7XG4gICAgaWYgKHRhbmdlbnRMb2NhbC5sZW5ndGhTcXVhcmVkKCkgPCAxZS0xMCkge1xuICAgICAgdGhpcy5fX3NldEZhbGxiYWNrTG9jYWxUYW5nZW50KGF4aXMsIHRhbmdlbnRMb2NhbCk7XG4gICAgfVxuICAgIFZlY3RvcjMubm9ybWFsaXplVG8odGFuZ2VudExvY2FsLCB0YW5nZW50TG9jYWwpO1xuXG4gICAgY29uc3QgdGFuZ2VudFdvcmxkID0gdGhpcy5fX3RyYW5zZm9ybURpcmVjdGlvbkZyb21Hcm91cExvY2FsKHRhbmdlbnRMb2NhbCwgUm90YXRpb25HaXptby5fX3RtcFZlY3RvcjNfOSk7XG4gICAgaWYgKHRhbmdlbnRXb3JsZC5sZW5ndGhTcXVhcmVkKCkgPCAxZS0xMCkge1xuICAgICAgdGhpcy5fX3NldEZhbGxiYWNrV29ybGREaXJlY3Rpb24oYXhpc0xvY2FsLCBhY3RpdmVDYW1lcmEsIHRhbmdlbnRXb3JsZCk7XG4gICAgfVxuICAgIGlmICh0YW5nZW50V29ybGQubGVuZ3RoU3F1YXJlZCgpIDwgMWUtMTApIHtcbiAgICAgIHRoaXMuX19zZXREZWZhdWx0RHJhZ0RpcmVjdGlvbihheGlzKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgVmVjdG9yMy5ub3JtYWxpemVUbyh0YW5nZW50V29ybGQsIHRhbmdlbnRXb3JsZCk7XG5cbiAgICBjb25zdCBjZW50ZXJXb3JsZCA9IGdyb3VwU2NlbmVHcmFwaC5tYXRyaXhJbm5lci5nZXRUcmFuc2xhdGVUbyhSb3RhdGlvbkdpem1vLl9fdG1wVmVjdG9yM183KTtcbiAgICBjb25zdCBwdk1hdHJpeCA9IE11dGFibGVNYXRyaXg0NC5tdWx0aXBseVRvKFxuICAgICAgYWN0aXZlQ2FtZXJhLnByb2plY3Rpb25NYXRyaXgsXG4gICAgICBhY3RpdmVDYW1lcmEudmlld01hdHJpeCxcbiAgICAgIFJvdGF0aW9uR2l6bW8uX190bXBNYXRyaXg0NF8yXG4gICAgKTtcblxuICAgIGNvbnN0IGNsaXBDZW50ZXIgPSBwdk1hdHJpeC5tdWx0aXBseVZlY3RvclRvKFxuICAgICAgUm90YXRpb25HaXptby5fX3RtcFZlY3RvcjRfMC5zZXRDb21wb25lbnRzKGNlbnRlcldvcmxkLngsIGNlbnRlcldvcmxkLnksIGNlbnRlcldvcmxkLnosIDEpLFxuICAgICAgUm90YXRpb25HaXptby5fX3RtcFZlY3RvcjRfMlxuICAgICk7XG4gICAgY29uc3QgY2xpcFRhbmdlbnQgPSBwdk1hdHJpeC5tdWx0aXBseVZlY3RvclRvKFxuICAgICAgUm90YXRpb25HaXptby5fX3RtcFZlY3RvcjRfMS5zZXRDb21wb25lbnRzKFxuICAgICAgICBjZW50ZXJXb3JsZC54ICsgdGFuZ2VudFdvcmxkLngsXG4gICAgICAgIGNlbnRlcldvcmxkLnkgKyB0YW5nZW50V29ybGQueSxcbiAgICAgICAgY2VudGVyV29ybGQueiArIHRhbmdlbnRXb3JsZC56LFxuICAgICAgICAxXG4gICAgICApLFxuICAgICAgUm90YXRpb25HaXptby5fX3RtcFZlY3RvcjRfM1xuICAgICk7XG5cbiAgICBjb25zdCB3MCA9IGNsaXBDZW50ZXIudztcbiAgICBjb25zdCB3MSA9IGNsaXBUYW5nZW50Lnc7XG4gICAgaWYgKHcwID09PSAwIHx8IHcxID09PSAwKSB7XG4gICAgICB0aGlzLl9fc2V0RGVmYXVsdERyYWdEaXJlY3Rpb24oYXhpcyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgbmRjQ2VudGVyWCA9IGNsaXBDZW50ZXIueCAvIHcwO1xuICAgIGNvbnN0IG5kY0NlbnRlclkgPSBjbGlwQ2VudGVyLnkgLyB3MDtcbiAgICBjb25zdCBuZGNUYW5nZW50WCA9IGNsaXBUYW5nZW50LnggLyB3MTtcbiAgICBjb25zdCBuZGNUYW5nZW50WSA9IGNsaXBUYW5nZW50LnkgLyB3MTtcblxuICAgIGNvbnN0IHNjcmVlblRhbmdlbnRYID0gKG5kY1RhbmdlbnRYIC0gbmRjQ2VudGVyWCkgKiB3aWR0aCAqIDAuNTtcbiAgICBjb25zdCBzY3JlZW5UYW5nZW50WSA9IC0obmRjVGFuZ2VudFkgLSBuZGNDZW50ZXJZKSAqIGhlaWdodCAqIDAuNTtcbiAgICBjb25zdCBsZW5ndGggPSBNYXRoLmh5cG90KHNjcmVlblRhbmdlbnRYLCBzY3JlZW5UYW5nZW50WSk7XG4gICAgaWYgKGxlbmd0aCA8IDFlLTUpIHtcbiAgICAgIHRoaXMuX19zZXREZWZhdWx0RHJhZ0RpcmVjdGlvbihheGlzKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLl9fZHJhZ1NjcmVlbkRpcmVjdGlvbi5zZXRDb21wb25lbnRzKHNjcmVlblRhbmdlbnRYIC8gbGVuZ3RoLCBzY3JlZW5UYW5nZW50WSAvIGxlbmd0aCk7XG4gIH1cblxuICBwcml2YXRlIF9fc2V0RGVmYXVsdERyYWdEaXJlY3Rpb24oYXhpczogQXhpcykge1xuICAgIGlmIChheGlzID09PSAneCcpIHtcbiAgICAgIHRoaXMuX19kcmFnU2NyZWVuRGlyZWN0aW9uLnNldENvbXBvbmVudHMoMCwgLTEpO1xuICAgIH0gZWxzZSBpZiAoYXhpcyA9PT0gJ3knKSB7XG4gICAgICB0aGlzLl9fZHJhZ1NjcmVlbkRpcmVjdGlvbi5zZXRDb21wb25lbnRzKDEsIDApO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLl9fZHJhZ1NjcmVlbkRpcmVjdGlvbi5zZXRDb21wb25lbnRzKDEsIDApO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19zZXRGYWxsYmFja0xvY2FsVGFuZ2VudChheGlzOiBBeGlzLCBvdXQ6IE11dGFibGVWZWN0b3IzKSB7XG4gICAgaWYgKGF4aXMgPT09ICd4Jykge1xuICAgICAgb3V0LnNldENvbXBvbmVudHMoMCwgMCwgMSk7XG4gICAgfSBlbHNlIGlmIChheGlzID09PSAneScpIHtcbiAgICAgIG91dC5zZXRDb21wb25lbnRzKDAsIDAsIDEpO1xuICAgIH0gZWxzZSB7XG4gICAgICBvdXQuc2V0Q29tcG9uZW50cygwLCAxLCAwKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fc2V0RmFsbGJhY2tXb3JsZERpcmVjdGlvbihheGlzTG9jYWw6IFZlY3RvcjMsIGNhbWVyYTogQ2FtZXJhQ29tcG9uZW50LCBvdXQ6IE11dGFibGVWZWN0b3IzKSB7XG4gICAgY29uc3QgYXhpc1dvcmxkID0gdGhpcy5fX3RyYW5zZm9ybURpcmVjdGlvbkZyb21Hcm91cExvY2FsKGF4aXNMb2NhbCwgUm90YXRpb25HaXptby5fX3RtcFZlY3RvcjNfNik7XG4gICAgaWYgKGF4aXNXb3JsZC5sZW5ndGhTcXVhcmVkKCkgPCAxZS0xMCkge1xuICAgICAgb3V0LnNldENvbXBvbmVudHMoMSwgMCwgMCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIFZlY3RvcjMubm9ybWFsaXplVG8oYXhpc1dvcmxkLCBheGlzV29ybGQpO1xuXG4gICAgVmVjdG9yMy5jcm9zc1RvKGF4aXNXb3JsZCwgY2FtZXJhLmRpcmVjdGlvbklubmVyLCBvdXQpO1xuICAgIGlmIChvdXQubGVuZ3RoU3F1YXJlZCgpIDwgMWUtMTApIHtcbiAgICAgIFZlY3RvcjMuY3Jvc3NUbyhjYW1lcmEudXBJbm5lciwgYXhpc1dvcmxkLCBvdXQpO1xuICAgIH1cbiAgICBpZiAob3V0Lmxlbmd0aFNxdWFyZWQoKSA8IDFlLTEwKSB7XG4gICAgICB0aGlzLl9fY2hvb3NlQW55UGVycGVuZGljdWxhcihheGlzV29ybGQsIG91dCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2Nob29zZUFueVBlcnBlbmRpY3VsYXIoYXhpczogSVZlY3RvcjMsIG91dDogTXV0YWJsZVZlY3RvcjMpIHtcbiAgICBpZiAoTWF0aC5hYnMoYXhpcy54KSA8IDAuOSkge1xuICAgICAgb3V0LnNldENvbXBvbmVudHMoMCwgLWF4aXMueiwgYXhpcy55KTtcbiAgICB9IGVsc2Uge1xuICAgICAgb3V0LnNldENvbXBvbmVudHMoLWF4aXMueSwgYXhpcy54LCAwKTtcbiAgICB9XG4gICAgaWYgKG91dC5sZW5ndGhTcXVhcmVkKCkgPCAxZS0xMCkge1xuICAgICAgb3V0LnNldENvbXBvbmVudHMoMSwgMCwgMCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2hhbmRsZUxpbmVhckRyYWcoZXZ0OiBQb2ludGVyRXZlbnQpIHtcbiAgICBjb25zdCBlbGVtZW50ID0gdGhpcy5fX2FjdGl2ZVBvaW50ZXJFbGVtZW50O1xuICAgIGlmICghZWxlbWVudCB8fCB0aGlzLl9fZHJhZ1NjYWxlID09PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgcmVjdCA9IGVsZW1lbnQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgaWYgKHJlY3Qud2lkdGggPT09IDAgfHwgcmVjdC5oZWlnaHQgPT09IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBjdXJyZW50WCA9IGV2dC5jbGllbnRYIC0gcmVjdC5sZWZ0O1xuICAgIGNvbnN0IGN1cnJlbnRZID0gZXZ0LmNsaWVudFkgLSByZWN0LnRvcDtcbiAgICBjb25zdCBkZWx0YVggPSBjdXJyZW50WCAtIHRoaXMuX19wb2ludGVyUHJldi54O1xuICAgIGNvbnN0IGRlbHRhWSA9IGN1cnJlbnRZIC0gdGhpcy5fX3BvaW50ZXJQcmV2Lnk7XG4gICAgdGhpcy5fX3BvaW50ZXJQcmV2LnNldENvbXBvbmVudHMoY3VycmVudFgsIGN1cnJlbnRZKTtcbiAgICBpZiAoIU51bWJlci5pc0Zpbml0ZShkZWx0YVgpIHx8ICFOdW1iZXIuaXNGaW5pdGUoZGVsdGFZKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBpZiAoZGVsdGFYID09PSAwICYmIGRlbHRhWSA9PT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHNjYWxhciA9IC1kZWx0YVggKiB0aGlzLl9fZHJhZ1NjcmVlbkRpcmVjdGlvbi54IC0gZGVsdGFZICogdGhpcy5fX2RyYWdTY3JlZW5EaXJlY3Rpb24ueTtcbiAgICBpZiAoc2NhbGFyID09PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgZGVsdGFBbmdsZSA9IHNjYWxhciAqIHRoaXMuX19kcmFnU2NhbGU7XG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUoZGVsdGFBbmdsZSkgfHwgZGVsdGFBbmdsZSA9PT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX19hY2N1bXVsYXRlZEFuZ2xlICs9IGRlbHRhQW5nbGU7XG4gICAgY29uc3QgZGVsdGFRdWF0ID0gUXVhdGVybmlvbi5mcm9tQXhpc0FuZ2xlKHRoaXMuX19yb3RhdGlvbkF4aXNGb3JRdWF0ZXJuaW9uLCB0aGlzLl9fYWNjdW11bGF0ZWRBbmdsZSk7XG4gICAgdGhpcy5fX2RlbHRhUXVhdGVybmlvbiA9IFF1YXRlcm5pb24ubXVsdGlwbHkoZGVsdGFRdWF0LCB0aGlzLl9fdGFyZ2V0Um90YXRpb25CYWNrdXApO1xuICAgIHRoaXMuX3VwZGF0ZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3RyYW5zZm9ybURpcmVjdGlvbkZyb21Hcm91cExvY2FsKHZlYzogSVZlY3RvcjMsIG91dDogTXV0YWJsZVZlY3RvcjMpOiBNdXRhYmxlVmVjdG9yMyB7XG4gICAgY29uc3QgcmVzb3VyY2VzID0gUm90YXRpb25HaXptby5fX2dldFJlc291cmNlcyh0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCBncm91cFNjZW5lR3JhcGggPSByZXNvdXJjZXM/Lmdyb3VwRW50aXR5Py5nZXRTY2VuZUdyYXBoKCk7XG4gICAgaWYgKCFncm91cFNjZW5lR3JhcGgpIHtcbiAgICAgIHJldHVybiBvdXQuc2V0Q29tcG9uZW50cyh2ZWMueCwgdmVjLnksIHZlYy56KTtcbiAgICB9XG5cbiAgICBjb25zdCBtYXRyaXggPSBncm91cFNjZW5lR3JhcGgubWF0cml4SW5uZXI7XG4gICAgY29uc3QgeCA9IHZlYy54O1xuICAgIGNvbnN0IHkgPSB2ZWMueTtcbiAgICBjb25zdCB6ID0gdmVjLno7XG5cbiAgICBjb25zdCB3b3JsZFggPSBtYXRyaXgubTAwICogeCArIG1hdHJpeC5tMDEgKiB5ICsgbWF0cml4Lm0wMiAqIHo7XG4gICAgY29uc3Qgd29ybGRZID0gbWF0cml4Lm0xMCAqIHggKyBtYXRyaXgubTExICogeSArIG1hdHJpeC5tMTIgKiB6O1xuICAgIGNvbnN0IHdvcmxkWiA9IG1hdHJpeC5tMjAgKiB4ICsgbWF0cml4Lm0yMSAqIHkgKyBtYXRyaXgubTIyICogejtcblxuICAgIHJldHVybiBvdXQuc2V0Q29tcG9uZW50cyh3b3JsZFgsIHdvcmxkWSwgd29ybGRaKTtcbiAgfVxuXG4gIHByaXZhdGUgX19yZXNvbHZlUG9pbnRlckVsZW1lbnQoZXZ0OiBQb2ludGVyRXZlbnQpOiBIVE1MRWxlbWVudCB8IHVuZGVmaW5lZCB7XG4gICAgbGV0IGVsZW1lbnQgPSBldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50IHwgbnVsbDtcbiAgICBpZiAoIWVsZW1lbnQ/LmdldEJvdW5kaW5nQ2xpZW50UmVjdCkge1xuICAgICAgZWxlbWVudCA9IHRoaXMuX19lbmdpbmUuY29uZmlnLmV2ZW50VGFyZ2V0RG9tID8/IG51bGw7XG4gICAgfVxuICAgIGlmICghZWxlbWVudD8uZ2V0Qm91bmRpbmdDbGllbnRSZWN0KSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gZWxlbWVudDtcbiAgfVxuXG4gIHByaXZhdGUgX19kaXNhYmxlQ2FtZXJhQ29udHJvbGxlcigpIHtcbiAgICBpZiAodGhpcy5fX2lzQ2FtZXJhQ29udHJvbGxlckRpc2FibGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIElucHV0TWFuYWdlci5kaXNhYmxlQ2FtZXJhQ29udHJvbGxlcigpO1xuICAgIHRoaXMuX19pc0NhbWVyYUNvbnRyb2xsZXJEaXNhYmxlZCA9IHRydWU7XG4gIH1cblxuICBwcml2YXRlIF9fZW5hYmxlQ2FtZXJhQ29udHJvbGxlcklmTmVlZGVkKCkge1xuICAgIGlmICghdGhpcy5fX2lzQ2FtZXJhQ29udHJvbGxlckRpc2FibGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIElucHV0TWFuYWdlci5lbmFibGVDYW1lcmFDb250cm9sbGVyKCk7XG4gICAgdGhpcy5fX2lzQ2FtZXJhQ29udHJvbGxlckRpc2FibGVkID0gZmFsc2U7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3Byb2plY3RUb1BsYW5lKHBvc2l0aW9uOiBJVmVjdG9yMywgYXhpczogQXhpcyk6IFZlY3RvcjMge1xuICAgIHN3aXRjaCAoYXhpcykge1xuICAgICAgY2FzZSAneCc6XG4gICAgICAgIHJldHVybiBWZWN0b3IzLmZyb21Db3B5MygwLCBwb3NpdGlvbi55LCBwb3NpdGlvbi56KTtcbiAgICAgIGNhc2UgJ3knOlxuICAgICAgICByZXR1cm4gVmVjdG9yMy5mcm9tQ29weTMocG9zaXRpb24ueCwgMCwgcG9zaXRpb24ueik7XG4gICAgICBkZWZhdWx0OlxuICAgICAgICByZXR1cm4gVmVjdG9yMy5mcm9tQ29weTMocG9zaXRpb24ueCwgcG9zaXRpb24ueSwgMCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2dldEF4aXNGb3JRdWF0ZXJuaW9uKGF4aXM6IEF4aXMpOiBWZWN0b3IzIHtcbiAgICBjb25zdCBwYXJlbnQgPSB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKS5wYXJlbnQ7XG4gICAgaWYgKFJvdGF0aW9uR2l6bW8uX19zcGFjZSA9PT0gJ2xvY2FsJyB8fCBJcy5ub3QuZXhpc3QocGFyZW50KSkge1xuICAgICAgcmV0dXJuIFJvdGF0aW9uR2l6bW8uX19nZXRBeGlzVmVjdG9yKGF4aXMpO1xuICAgIH1cblxuICAgIGNvbnN0IHdvcmxkTWF0cml4ID0gcGFyZW50Lm1hdHJpeElubmVyLmdldFJvdGF0ZSgpO1xuICAgIGNvbnN0IHJvdE1hdCA9IE1hdHJpeDMzLmZyb21Db3B5OVJvd01ham9yKFxuICAgICAgd29ybGRNYXRyaXgubTAwLFxuICAgICAgd29ybGRNYXRyaXgubTAxLFxuICAgICAgd29ybGRNYXRyaXgubTAyLFxuICAgICAgd29ybGRNYXRyaXgubTEwLFxuICAgICAgd29ybGRNYXRyaXgubTExLFxuICAgICAgd29ybGRNYXRyaXgubTEyLFxuICAgICAgd29ybGRNYXRyaXgubTIwLFxuICAgICAgd29ybGRNYXRyaXgubTIxLFxuICAgICAgd29ybGRNYXRyaXgubTIyXG4gICAgKTtcbiAgICBjb25zdCBpbnZSb3QgPSBNYXRyaXgzMy50cmFuc3Bvc2Uocm90TWF0KSBhcyBNYXRyaXgzMztcbiAgICByZXR1cm4gaW52Um90Lm11bHRpcGx5VmVjdG9yKFJvdGF0aW9uR2l6bW8uX19nZXRBeGlzVmVjdG9yKGF4aXMpKTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0QXhpc1ZlY3RvcihheGlzOiBBeGlzKTogVmVjdG9yMyB7XG4gICAgc3dpdGNoIChheGlzKSB7XG4gICAgICBjYXNlICd4JzpcbiAgICAgICAgcmV0dXJuIFJvdGF0aW9uR2l6bW8uX191bml0WDtcbiAgICAgIGNhc2UgJ3knOlxuICAgICAgICByZXR1cm4gUm90YXRpb25HaXptby5fX3VuaXRZO1xuICAgICAgZGVmYXVsdDpcbiAgICAgICAgcmV0dXJuIFJvdGF0aW9uR2l6bW8uX191bml0WjtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2Nhc3RSYXkoZW5naW5lOiBFbmdpbmUsIGV2dDogUG9pbnRlckV2ZW50LCBsb2NhbCA9IGZhbHNlKSB7XG4gICAgY29uc3QgcmVzb3VyY2VzID0gUm90YXRpb25HaXptby5fX2dldFJlc291cmNlcyhlbmdpbmUpO1xuICAgIGNvbnN0IGVtcHR5OiBSYXljYXN0UmVzdWx0RXgxID0geyByZXN1bHQ6IGZhbHNlIH07XG4gICAgaWYgKCFyZXNvdXJjZXMpIHtcbiAgICAgIHJldHVybiB7IHhSZXN1bHQ6IGVtcHR5LCB5UmVzdWx0OiBlbXB0eSwgelJlc3VsdDogZW1wdHkgfTtcbiAgICB9XG5cbiAgICBjb25zdCByZWN0ID0gKGV2dC50YXJnZXQgYXMgSFRNTEVsZW1lbnQpLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGNvbnN0IHdpZHRoID0gKGV2dC50YXJnZXQgYXMgSFRNTEVsZW1lbnQpLmNsaWVudFdpZHRoO1xuICAgIGNvbnN0IGhlaWdodCA9IChldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5jbGllbnRIZWlnaHQ7XG4gICAgY29uc3QgeCA9IGV2dC5jbGllbnRYIC0gcmVjdC5sZWZ0O1xuICAgIGNvbnN0IHkgPSByZWN0LmhlaWdodCAtIChldnQuY2xpZW50WSAtIHJlY3QudG9wKTtcbiAgICBjb25zdCB2aWV3cG9ydCA9IFZlY3RvcjQuZnJvbUNvcHk0KDAsIDAsIHdpZHRoLCBoZWlnaHQpIGFzIFZlY3RvcjQ7XG4gICAgY29uc3QgYWN0aXZlQ2FtZXJhID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KENhbWVyYUNvbXBvbmVudCwgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQoZW5naW5lKSkgYXNcbiAgICAgIHwgQ2FtZXJhQ29tcG9uZW50XG4gICAgICB8IHVuZGVmaW5lZDtcblxuICAgIGNvbnN0IGNhc3RlciA9IGxvY2FsID8gUm90YXRpb25HaXptby5fX2Nhc3RGcm9tRW50aXRpZXNMb2NhbCA6IFJvdGF0aW9uR2l6bW8uX19jYXN0RnJvbUVudGl0aWVzO1xuICAgIGlmIChJcy5ub3QuZXhpc3QoYWN0aXZlQ2FtZXJhKSkge1xuICAgICAgcmV0dXJuIHsgeFJlc3VsdDogZW1wdHksIHlSZXN1bHQ6IGVtcHR5LCB6UmVzdWx0OiBlbXB0eSB9O1xuICAgIH1cblxuICAgIGNvbnN0IHhSZXN1bHQgPSBjYXN0ZXIoeCwgeSwgYWN0aXZlQ2FtZXJhLCB2aWV3cG9ydCwgcmVzb3VyY2VzLnhSaW5nRW50aXR5KTtcbiAgICBjb25zdCB5UmVzdWx0ID0gY2FzdGVyKHgsIHksIGFjdGl2ZUNhbWVyYSwgdmlld3BvcnQsIHJlc291cmNlcy55UmluZ0VudGl0eSk7XG4gICAgY29uc3QgelJlc3VsdCA9IGNhc3Rlcih4LCB5LCBhY3RpdmVDYW1lcmEsIHZpZXdwb3J0LCByZXNvdXJjZXMuelJpbmdFbnRpdHkpO1xuXG4gICAgcmV0dXJuIHsgeFJlc3VsdCwgeVJlc3VsdCwgelJlc3VsdCB9O1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19jYXN0RnJvbUVudGl0aWVzKFxuICAgIHg6IG51bWJlcixcbiAgICB5OiBudW1iZXIsXG4gICAgY2FtZXJhOiBDYW1lcmFDb21wb25lbnQsXG4gICAgdmlld3BvcnQ6IFZlY3RvcjQsXG4gICAgLi4uZW50aXRpZXM6IEFycmF5PElNZXNoRW50aXR5IHwgdW5kZWZpbmVkPlxuICApOiBSYXljYXN0UmVzdWx0RXgxIHtcbiAgICBsZXQgY2xvc2VzdFJlc3VsdDogUmF5Y2FzdFJlc3VsdEV4MSA9IHsgcmVzdWx0OiBmYWxzZSB9O1xuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIGVudGl0aWVzKSB7XG4gICAgICBpZiAoSXMubm90LmV4aXN0KGVudGl0eSkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCByZXN1bHQgPSBlbnRpdHkuZ2V0TWVzaCgpLmNhc3RSYXlGcm9tU2NyZWVuSW5Xb3JsZCh4LCB5LCBjYW1lcmEsIHZpZXdwb3J0LCAwLjApO1xuICAgICAgaWYgKCFyZXN1bHQucmVzdWx0KSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgY3VycmVudERpc3RhbmNlID0gcmVzdWx0LmRhdGE/LnQgPz8gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICAgICAgY29uc3QgY2xvc2VzdERpc3RhbmNlID0gY2xvc2VzdFJlc3VsdC5kYXRhPy50ID8/IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICAgIGlmICghY2xvc2VzdFJlc3VsdC5yZXN1bHQgfHwgY3VycmVudERpc3RhbmNlIDwgY2xvc2VzdERpc3RhbmNlKSB7XG4gICAgICAgIGNsb3Nlc3RSZXN1bHQgPSByZXN1bHQ7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBjbG9zZXN0UmVzdWx0O1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19jYXN0RnJvbUVudGl0aWVzTG9jYWwoXG4gICAgeDogbnVtYmVyLFxuICAgIHk6IG51bWJlcixcbiAgICBjYW1lcmE6IENhbWVyYUNvbXBvbmVudCxcbiAgICB2aWV3cG9ydDogVmVjdG9yNCxcbiAgICAuLi5lbnRpdGllczogQXJyYXk8SU1lc2hFbnRpdHkgfCB1bmRlZmluZWQ+XG4gICk6IFJheWNhc3RSZXN1bHRFeDEge1xuICAgIGxldCBjbG9zZXN0UmVzdWx0OiBSYXljYXN0UmVzdWx0RXgxID0geyByZXN1bHQ6IGZhbHNlIH07XG4gICAgZm9yIChjb25zdCBlbnRpdHkgb2YgZW50aXRpZXMpIHtcbiAgICAgIGlmIChJcy5ub3QuZXhpc3QoZW50aXR5KSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGVudGl0eS5nZXRNZXNoKCkuY2FzdFJheUZyb21TY3JlZW5JbkxvY2FsKHgsIHksIGNhbWVyYSwgdmlld3BvcnQsIDAuMCk7XG4gICAgICBpZiAoIXJlc3VsdC5yZXN1bHQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBjdXJyZW50RGlzdGFuY2UgPSByZXN1bHQuZGF0YT8udCA/PyBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgICBjb25zdCBjbG9zZXN0RGlzdGFuY2UgPSBjbG9zZXN0UmVzdWx0LmRhdGE/LnQgPz8gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICAgICAgaWYgKCFjbG9zZXN0UmVzdWx0LnJlc3VsdCB8fCBjdXJyZW50RGlzdGFuY2UgPCBjbG9zZXN0RGlzdGFuY2UpIHtcbiAgICAgICAgY2xvc2VzdFJlc3VsdCA9IHJlc3VsdDtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGNsb3Nlc3RSZXN1bHQ7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2NyZWF0ZVJpbmdQcmltaXRpdmUoZW5naW5lOiBFbmdpbmUsIGF4aXM6IEF4aXMsIG1hdGVyaWFsOiBNYXRlcmlhbCk6IFJpbmcge1xuICAgIGNvbnN0IHJhZGl1cyA9IFJvdGF0aW9uR2l6bW8uX19sZW5ndGg7XG4gICAgY29uc3QgcmluZyA9IG5ldyBSaW5nKGVuZ2luZSk7XG4gICAgcmluZy5nZW5lcmF0ZSh7XG4gICAgICByYWRpdXMsXG4gICAgICB0aGlja25lc3M6IHJhZGl1cyAqIDAuMSxcbiAgICAgIHNlZ21lbnRzOiA2NCxcbiAgICAgIGF4aXMsXG4gICAgICBtYXRlcmlhbCxcbiAgICB9KTtcbiAgICByZXR1cm4gcmluZztcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fc2VsZWN0Q2xvc2VzdEF4aXMoXG4gICAgY2FuZGlkYXRlczogQXJyYXk8eyBheGlzOiBBeGlzOyByZXN1bHQ6IFJheWNhc3RSZXN1bHRFeDEgfT5cbiAgKTogeyBheGlzOiBBeGlzOyByZXN1bHQ6IFJheWNhc3RSZXN1bHRFeDEgfSB8IHVuZGVmaW5lZCB7XG4gICAgbGV0IGNsb3Nlc3Q6IHsgYXhpczogQXhpczsgcmVzdWx0OiBSYXljYXN0UmVzdWx0RXgxIH0gfCB1bmRlZmluZWQ7XG4gICAgZm9yIChjb25zdCBjYW5kaWRhdGUgb2YgY2FuZGlkYXRlcykge1xuICAgICAgaWYgKCFjYW5kaWRhdGUucmVzdWx0LnJlc3VsdCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGRpc3RhbmNlID0gY2FuZGlkYXRlLnJlc3VsdC5kYXRhPy50ID8/IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICAgIGlmICghY2xvc2VzdCB8fCBkaXN0YW5jZSA8IChjbG9zZXN0LnJlc3VsdC5kYXRhPy50ID8/IE51bWJlci5QT1NJVElWRV9JTkZJTklUWSkpIHtcbiAgICAgICAgY2xvc2VzdCA9IGNhbmRpZGF0ZTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGNsb3Nlc3Q7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2NyZWF0ZVJpbmdNYXRlcmlhbChlbmdpbmU6IEVuZ2luZSwgY29sb3I6IFZlY3RvcjQpOiBNYXRlcmlhbCB7XG4gICAgY29uc3QgbWF0ZXJpYWwgPSBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsKGVuZ2luZSk7XG4gICAgbWF0ZXJpYWwuYWxwaGFNb2RlID0gQWxwaGFNb2RlLkJsZW5kO1xuICAgIG1hdGVyaWFsLnJlbmRlclN0YXRlLmN1bGxNb2RlID0gJ25vbmUnO1xuICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAnZGlmZnVzZUNvbG9yRmFjdG9yJywgY29sb3IpO1xuICAgIHJldHVybiBtYXRlcmlhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbnMgdXAgYWxsIHN0YXRpYyByZXNvdXJjZXMgZm9yIGEgc3BlY2lmaWMgRW5naW5lLlxuICAgKiBUaGlzIHJlbW92ZXMgdGhlIHJlc291cmNlcyBhc3NvY2lhdGVkIHdpdGggdGhlIGVuZ2luZSBmcm9tIHRoZSBtYXAuXG4gICAqIEBpbnRlcm5hbCBDYWxsZWQgZnJvbSBFbmdpbmUuZGVzdHJveSgpXG4gICAqL1xuICBzdGF0aWMgX2NsZWFudXBGb3JFbmdpbmUoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICBSb3RhdGlvbkdpem1vLl9fcmVzb3VyY2VzTWFwLmRlbGV0ZShlbmdpbmUub2JqZWN0VUlEKTtcbiAgICBSb3RhdGlvbkdpem1vLl9fYWN0aXZlQXhpcyA9ICdub25lJztcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMseUJBQXlCO0FBQ2xDLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMsWUFBWTtBQUNyQixTQUFTLFlBQVk7QUFHckIsU0FBUyxpQ0FBaUM7QUFFMUMsU0FBUyxzQkFBc0I7QUFFL0IsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxrQkFBa0I7QUFDM0IsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsZUFBZTtBQUN4QixTQUFTLFVBQVU7QUFDbkIsU0FBUyxtQkFBbUI7QUFFNUIsU0FBUyxVQUFVLHFDQUFxQyxvQkFBb0I7QUFDNUUsU0FBUyxhQUFhO0FBK0JmLElBQU0saUJBQU4sTUFBTSx1QkFBc0IsTUFBTTtBQUFBLEVBQWxDO0FBQUE7QUFnQ0wsU0FBUUEsS0FBa0I7QUFDMUIsU0FBUUMsS0FBZ0IsUUFBUSxLQUFLO0FBQ3JDLFNBQVFDLEtBQW9CLFdBQVcsU0FBUztBQUNoRCxTQUFRQyxLQUF5QixXQUFXLFNBQVM7QUFFckQsU0FBUUMsS0FBc0IsS0FBS0MsR0FBZ0IsS0FBSyxJQUFJO0FBQzVELFNBQVFDLEtBQXNCLEtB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QmEsZUFFSVYsS0FBc0Qsb0JBQUksSUFBSTtBQUZsRSxlQUlJVSxLQUE4QjtBQUpsQyxlQUtJRSxLQUE2QjtBQUxqQyxlQU1JVixLQUFXO0FBQUE7QUFOZixlQVFJQyxLQUFxQjtBQVJ6QixlQVNhMkMsS0FBVSxRQUFRLFVBQVUsR0FBRyxHQUFHLENBQUM7QUFUaEQsZUFVYUMsS0FBVSxRQUFRLFVBQVUsR0FBRyxHQUFHLENBQUM7QUFWaEQsZUFXYUMsS0FBVSxRQUFRLFVBQVUsR0FBRyxHQUFHLENBQUM7QUFYaEQsZUFZYUcsS0FBa0IsZ0JBQWdCLEtBQUs7QUFacEQsZUFhYUMsS0FBa0IsZ0JBQWdCLEtBQUs7QUFicEQsZUFjYWIsS0FBa0IsZ0JBQWdCLEtBQUs7QUFkcEQsZUFlYUMsS0FBaUIsZUFBZSxLQUFLO0FBZmxELGVBZ0JhRSxLQUFpQixlQUFlLEtBQUs7QUFoQmxELGVBaUJhRCxLQUFpQixlQUFlLEtBQUs7QUFqQmxELGVBa0JhRSxLQUFpQixlQUFlLEtBQUs7QUFsQmxELGVBbUJhVSxLQUFpQixlQUFlLEtBQUs7QUFuQmxELGVBb0JhQyxLQUFpQixlQUFlLEtBQUs7QUFwQmxELGVBcUJhQyxLQUFpQixlQUFlLEtBQUs7QUFyQmxELGVBc0JhQyxLQUFpQixlQUFlLEtBQUs7QUF0QmxELGVBdUJhQyxLQUFpQixlQUFlLEtBQUs7QUF2QmxELGVBd0JhQyxLQUFpQixlQUFlLEtBQUs7QUF4QmxELGVBeUJhZCxLQUFpQixlQUFlLEtBQUs7QUF6QmxELGVBMEJhTixLQUFpQixlQUFlLEtBQUs7QUExQmxELGVBMkJhTCxLQUFpQixlQUFlLEtBQUs7QUEzQmxELGVBNEJhRyxLQUFpQixlQUFlLEtBQUs7QUFBQTtBQTVCbEQsZUE4QmFoQixLQUFvQixrQkFBa0IsU0FBUztBQTlCbEUsSUFBTSxnQkFBTjsiLAogICJuYW1lcyI6IFsiX19pc1BvaW50ZXJEb3duIiwgIl9fc3RhcnRWZWN0b3IiLCAiX19kZWx0YVF1YXRlcm5pb24iLCAiX190YXJnZXRSb3RhdGlvbkJhY2t1cCIsICJfX29uUG9pbnRlckRvd25GdW5jIiwgIl9fb25Qb2ludGVyRG93biIsICJfX29uUG9pbnRlck1vdmVGdW5jIiwgIl9fb25Qb2ludGVyTW92ZSIsICJfX29uUG9pbnRlclVwRnVuYyIsICJfX29uUG9pbnRlclVwIiwgIl9faXNDYW1lcmFDb250cm9sbGVyRGlzYWJsZWQiLCAiX19wb2ludGVyUHJldiIsICJfX2RyYWdTY3JlZW5EaXJlY3Rpb24iLCAiX19yb3RhdGlvbkF4aXNGb3JRdWF0ZXJuaW9uIiwgIl9fZHJhZ1NjYWxlIiwgIl9fYWNjdW11bGF0ZWRBbmdsZSIsICJfX2dldFJlc291cmNlcyIsICJfX3Jlc291cmNlc01hcCIsICJfX3RvcEVudGl0eSIsICJfX2xlbmd0aCIsICJfX3NjcmVlblNwYWNlUmF0aW8iLCAiX19pc1Zpc2libGUiLCAiX19lbmdpbmUiLCAiX19sYXRlc3RUYXJnZXRFbnRpdHkiLCAiX190YXJnZXQiLCAiX19hdHRhY2hTaGFyZWRHcm91cCIsICJfX2FwcGx5U3BhY2VUb0dyb3VwIiwgIl9fYWN0aXZlQXhpcyIsICJfX3NldFZpc2libGUiLCAiX19zcGFjZSIsICJfX3RvU2tpcFNldHVwIiwgIl9fY3JlYXRlUmVzb3VyY2VzIiwgIl9fY3JlYXRlUmluZ01hdGVyaWFsIiwgIl9fY3JlYXRlUmluZ1ByaW1pdGl2ZSIsICJfX2NhbGNTY3JlZW5TcGFjZVNjYWxlIiwgIl9fdXBkYXRlV29ybGRNYXRyaWNlc09mU3VidHJlZSIsICJfX2Rlc3Ryb3lUb3BFbnRpdHkiLCAiX190bXBRdWF0ZXJuaW9uXzAiLCAiX19hY3RpdmVQb2ludGVyRWxlbWVudCIsICJfX2Nhc3RSYXkiLCAiX19zZWxlY3RDbG9zZXN0QXhpcyIsICJfX3Byb2plY3RUb1BsYW5lIiwgIl9fZGlzYWJsZUNhbWVyYUNvbnRyb2xsZXIiLCAiX19wcmVwYXJlTGluZWFyRHJhZ01hcHBpbmciLCAiX19oYW5kbGVMaW5lYXJEcmFnIiwgIl9fZW5hYmxlQ2FtZXJhQ29udHJvbGxlcklmTmVlZGVkIiwgIl9fcmVzb2x2ZVBvaW50ZXJFbGVtZW50IiwgIl9fZ2V0QXhpc0ZvclF1YXRlcm5pb24iLCAiX19zZXREZWZhdWx0RHJhZ0RpcmVjdGlvbiIsICJfX2dldEF4aXNWZWN0b3IiLCAiX190bXBWZWN0b3IzXzgiLCAiX19zZXRGYWxsYmFja0xvY2FsVGFuZ2VudCIsICJfX3RyYW5zZm9ybURpcmVjdGlvbkZyb21Hcm91cExvY2FsIiwgIl9fdG1wVmVjdG9yM185IiwgIl9fc2V0RmFsbGJhY2tXb3JsZERpcmVjdGlvbiIsICJfX3RtcFZlY3RvcjNfNyIsICJfX3RtcE1hdHJpeDQ0XzIiLCAiX190bXBWZWN0b3I0XzAiLCAiX190bXBWZWN0b3I0XzIiLCAiX190bXBWZWN0b3I0XzEiLCAiX190bXBWZWN0b3I0XzMiLCAiX190bXBWZWN0b3IzXzYiLCAiX19jaG9vc2VBbnlQZXJwZW5kaWN1bGFyIiwgIl9fdW5pdFgiLCAiX191bml0WSIsICJfX3VuaXRaIiwgIl9fY2FzdEZyb21FbnRpdGllc0xvY2FsIiwgIl9fY2FzdEZyb21FbnRpdGllcyIsICJfX3RtcE1hdHJpeDQ0XzAiLCAiX190bXBNYXRyaXg0NF8xIiwgIl9fdG1wVmVjdG9yM18wIiwgIl9fdG1wVmVjdG9yM18xIiwgIl9fdG1wVmVjdG9yM18yIiwgIl9fdG1wVmVjdG9yM18zIiwgIl9fdG1wVmVjdG9yM180IiwgIl9fdG1wVmVjdG9yM181Il0KfQo=
