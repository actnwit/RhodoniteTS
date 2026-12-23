// src/foundation/gizmos/ScaleGizmo.ts
import { CameraComponent } from "../components/Camera/CameraComponent.js";
import { createMeshEntity } from "../components/MeshRenderer/createMeshEntity.js";
import { createGroupEntity } from "../components/SceneGraph/createGroupEntity.js";
import { AlphaMode } from "../definitions/AlphaMode.js";
import { PrimitiveMode } from "../definitions/PrimitiveMode.js";
import { VertexAttribute } from "../definitions/VertexAttribute.js";
import { Mesh } from "../geometry/Mesh.js";
import { Primitive } from "../geometry/Primitive.js";
import { Cube } from "../geometry/shapes/Cube.js";
import { Plane } from "../geometry/shapes/Plane.js";
import { createClassicUberMaterial } from "../helpers/materials/createClassicUberMaterial.js";
import { setParamByName } from "../materials/schema/defineMaterialType.js";
import { MathUtil } from "../math/MathUtil.js";
import { Matrix33 } from "../math/Matrix33.js";
import { MutableMatrix33 } from "../math/MutableMatrix33.js";
import { MutableQuaternion } from "../math/MutableQuaternion.js";
import { MutableVector3 } from "../math/MutableVector3.js";
import { Vector3 } from "../math/Vector3.js";
import { Vector4 } from "../math/Vector4.js";
import { Is } from "../misc/Is.js";
import { Logger } from "../misc/Logger.js";
import { assertExist } from "../misc/MiscUtil.js";
import { getEvent, INPUT_HANDLING_STATE_GIZMO_SCALE, InputManager } from "../system/InputManager.js";
import { Gizmo } from "./Gizmo.js";
var _ScaleGizmo = class _ScaleGizmo extends Gizmo {
  constructor() {
    super(...arguments);
    this.ho = Vector3.zero();
    this.jo = Vector3.one();
    this.io = Vector3.one();
    this.dn = false;
    this.ln = false;
    this.Ln = this.Mn.bind(this);
    this.Nn = this.On.bind(this);
    this.wn = this.Pn.bind(this);
  }
  /**
   * Gets the resources for a specific engine, or undefined if not initialized.
   */
  static cn(engine) {
    return _ScaleGizmo.on.get(engine.objectUID);
  }
  ///
  ///
  /// Accessors
  ///
  ///
  /**
   * Checks if the gizmo has been properly set up and initialized
   * @returns True if the gizmo is set up, false otherwise
   */
  get isSetup() {
    if (this.jm != null) {
      return true;
    }
    return false;
  }
  /**
   * Sets the length of the gizmo handles
   * @param val - The length value to set
   * @deprecated The gizmo size is now derived from the camera so that it stays
   * constant in screen space. This value no longer affects the visual size.
   */
  set length(val) {
    _ScaleGizmo.Sm = val;
  }
  /**
   * Gets the current length of the gizmo handles
   * @returns The current length value
   * @deprecated The gizmo size is now derived from the camera so that it stays
   * constant in screen space. This value no longer affects the visual size.
   */
  get length() {
    return _ScaleGizmo.Sm;
  }
  /**
   * Sets the gizmo size as a fraction of the viewport height.
   * The unit axis length is projected to this fraction of the viewport height.
   * @param val - The ratio of the viewport height (for example, 0.12 for 12%)
   */
  set screenSpaceRatio(val) {
    _ScaleGizmo.Jm = val;
  }
  /**
   * Gets the gizmo size as a fraction of the viewport height.
   * @returns The ratio of the viewport height occupied by the gizmo's unit axis length
   */
  get screenSpaceRatio() {
    return _ScaleGizmo.Jm;
  }
  /**
   * Sets the visibility of the gizmo and manages input event registration
   * @param flg - True to show the gizmo, false to hide it
   */
  set isVisible(flg) {
    const resources = _ScaleGizmo.cn(this.c);
    if (!resources) {
      return;
    }
    if (this.qm === false && flg === true) {
      let eventTargetDom = window;
      if (Is.exist(this.c.config.eventTargetDom)) {
        eventTargetDom = this.c.config.eventTargetDom;
      }
      InputManager.register(INPUT_HANDLING_STATE_GIZMO_SCALE, [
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
      this.jm.getSceneGraph().addChild(resources.groupEntity.getSceneGraph());
      _ScaleGizmo.rn = this.km;
      if (_ScaleGizmo.pn === "local") {
        const quaternion = _ScaleGizmo.vn;
        const parent = this.km.getSceneGraph();
        if (Is.exist(parent)) {
          parent.getQuaternionRecursivelyTo(quaternion);
        } else {
          quaternion.identity();
        }
        resources.groupEntity.getTransform().localRotation = quaternion;
      } else if (_ScaleGizmo.pn === "world") {
        resources.groupEntity.getTransform().localRotation = _ScaleGizmo.vn.identity();
      }
    }
    if (this.qm === true && flg === false) {
      InputManager.unregister(INPUT_HANDLING_STATE_GIZMO_SCALE);
      this.jo = this.km.getTransform().localScale;
      this.ho = Vector3.zero();
      this.dn = false;
      this.io = this.km.getTransform().localScale;
      _ScaleGizmo.an = "none";
    }
    InputManager.setActive(INPUT_HANDLING_STATE_GIZMO_SCALE, flg);
    this.rm(flg);
    resources.xyPlaneEntity.getSceneGraph().isVisible = false;
    resources.yzPlaneEntity.getSceneGraph().isVisible = false;
    resources.zxPlaneEntity.getSceneGraph().isVisible = false;
  }
  /**
   * Sets the coordinate space for gizmo operations
   * @param space - The coordinate space to use ('local' or 'world')
   */
  setSpace(space) {
    _ScaleGizmo.pn = space;
    if (this.qm) {
      this.isVisible = false;
      this.isVisible = true;
    }
  }
  /**
   * Gets the current visibility state of the gizmo
   * @returns True if the gizmo is visible, false otherwise
   */
  get isVisible() {
    return this.qm;
  }
  ///
  ///
  /// Friends Members
  ///
  ///
  /**
   * @internal
   * Sets up the gizmo entities and their visual components if not already done
   * Creates all necessary meshes, materials, and entity hierarchies for the scale gizmo
   */
  _setup() {
    if (this.lm()) {
      return;
    }
    this.jm = createGroupEntity(this.c);
    this.jm.tryToSetUniqueName(`ScaleGizmo_of_${this.km.uniqueName}`, true);
    this.jm.getSceneGraph().toMakeWorldMatrixTheSameAsLocalMatrix = true;
    this.km.getSceneGraph()._addGizmoChild(this.jm.getSceneGraph());
    let resources = _ScaleGizmo.cn(this.c);
    if (!resources) {
      resources = this.Qn();
      _ScaleGizmo.on.set(this.c.objectUID, resources);
    }
    this.jm.getSceneGraph().addChild(resources.groupEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.xCubeEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.yCubeEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.zCubeEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.xyPlaneEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.yzPlaneEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.zxPlaneEntity.getSceneGraph());
    _ScaleGizmo.rn = this.km;
    this.setGizmoTag();
    this.jm.tryToSetTag({ tag: "Gizmo", value: "Scale" });
  }
  /**
   * Creates all resources needed for the gizmo.
   */
  Qn() {
    const xCubeEntity = createMeshEntity(this.c);
    xCubeEntity.tryToSetUniqueName("ScaleGizmo_xCube", true);
    xCubeEntity.getTransform().localPosition = Vector3.fromCopy3(0.5, 0, 0);
    const xCubeMesh = new Mesh(this.c);
    const xCubeMaterial = createClassicUberMaterial(this.c);
    setParamByName(xCubeMaterial, "diffuseColorFactor", Vector4.fromCopyArray4([1, 0, 0, 1]));
    const xCubePrimitive = new Cube(this.c);
    xCubePrimitive.generate({
      widthVector: Vector3.fromCopy3(1, 0.05, 0.05),
      material: xCubeMaterial
    });
    xCubeMesh.addPrimitive(xCubePrimitive);
    xCubeEntity.getMesh().setMesh(xCubeMesh);
    const yCubeEntity = createMeshEntity(this.c);
    yCubeEntity.tryToSetUniqueName("ScaleGizmo_yCube", true);
    yCubeEntity.getTransform().localPosition = Vector3.fromCopy3(0, 0.5, 0);
    const yCubeMesh = new Mesh(this.c);
    const yCubeMaterial = createClassicUberMaterial(this.c);
    setParamByName(yCubeMaterial, "diffuseColorFactor", Vector4.fromCopyArray4([0, 1, 0, 1]));
    const yCubePrimitive = new Cube(this.c);
    yCubePrimitive.generate({
      widthVector: Vector3.fromCopy3(0.05, 1, 0.05),
      material: yCubeMaterial
    });
    yCubeMesh.addPrimitive(yCubePrimitive);
    yCubeEntity.getMesh().setMesh(yCubeMesh);
    const zCubeEntity = createMeshEntity(this.c);
    zCubeEntity.tryToSetUniqueName("ScaleGizmo_zCube", true);
    zCubeEntity.getTransform().localPosition = Vector3.fromCopy3(0, 0, 0.5);
    const zCubeMesh = new Mesh(this.c);
    const zCubeMaterial = createClassicUberMaterial(this.c);
    setParamByName(zCubeMaterial, "diffuseColorFactor", Vector4.fromCopyArray4([0, 0, 1, 1]));
    const zCubePrimitive = new Cube(this.c);
    zCubePrimitive.generate({
      widthVector: Vector3.fromCopy3(0.05, 0.05, 1),
      material: zCubeMaterial
    });
    zCubeMesh.addPrimitive(zCubePrimitive);
    zCubeEntity.getMesh().setMesh(zCubeMesh);
    const xEdgeCubeEntity = createMeshEntity(this.c);
    xEdgeCubeEntity.tryToSetUniqueName("ScaleGizmo_xEdgeCube", true);
    xEdgeCubeEntity.getTransform().localPosition = Vector3.fromCopy3(0.5, 0, 0);
    const xEdgeCubeMesh = new Mesh(this.c);
    const xEdgeCubePrimitive = new Cube(this.c);
    xEdgeCubePrimitive.generate({
      widthVector: Vector3.fromCopy3(0.15, 0.15, 0.15),
      material: xCubeMaterial
    });
    xEdgeCubeMesh.addPrimitive(xEdgeCubePrimitive);
    xEdgeCubeEntity.getMesh().setMesh(xEdgeCubeMesh);
    xCubeEntity.addChild(xEdgeCubeEntity.getSceneGraph());
    const yEdgeCubeEntity = createMeshEntity(this.c);
    yEdgeCubeEntity.tryToSetUniqueName("ScaleGizmo_yEdgeCube", true);
    yEdgeCubeEntity.getTransform().localPosition = Vector3.fromCopy3(0, 0.5, 0);
    const yEdgeCubeMesh = new Mesh(this.c);
    const yEdgeCubePrimitive = new Cube(this.c);
    yEdgeCubePrimitive.generate({
      widthVector: Vector3.fromCopy3(0.15, 0.15, 0.15),
      material: yCubeMaterial
    });
    yEdgeCubeMesh.addPrimitive(yEdgeCubePrimitive);
    yEdgeCubeEntity.getMesh().setMesh(yEdgeCubeMesh);
    yCubeEntity.addChild(yEdgeCubeEntity.getSceneGraph());
    const zEdgeCubeEntity = createMeshEntity(this.c);
    zEdgeCubeEntity.tryToSetUniqueName("ScaleGizmo_zEdgeCube", true);
    zEdgeCubeEntity.getTransform().localPosition = Vector3.fromCopy3(0, 0, 0.5);
    const zEdgeCubeMesh = new Mesh(this.c);
    const zEdgeCubePrimitive = new Cube(this.c);
    zEdgeCubePrimitive.generate({
      widthVector: Vector3.fromCopy3(0.15, 0.15, 0.15),
      material: zCubeMaterial
    });
    zEdgeCubeMesh.addPrimitive(zEdgeCubePrimitive);
    zEdgeCubeEntity.getMesh().setMesh(zEdgeCubeMesh);
    zCubeEntity.addChild(zEdgeCubeEntity.getSceneGraph());
    const xyPlaneEntity = createMeshEntity(this.c);
    xyPlaneEntity.tryToSetUniqueName("ScaleGizmo_xyPlane", true);
    xyPlaneEntity.getSceneGraph().isVisible = false;
    xyPlaneEntity.getTransform().localEulerAngles = Vector3.fromCopy3(MathUtil.degreeToRadian(90), 0, 0);
    const xyPlaneMaterial = createClassicUberMaterial(this.c);
    xyPlaneMaterial.alphaMode = AlphaMode.Blend;
    setParamByName(xyPlaneMaterial, "diffuseColorFactor", Vector4.fromCopyArray4([0, 0, 0.5, 0]));
    const xyPlaneMesh = new Mesh(this.c);
    const xyPlanePrimitive = new Plane(this.c);
    xyPlanePrimitive.generate({
      width: 1e5,
      height: 1e5,
      uSpan: 1,
      vSpan: 1,
      isUVRepeat: true,
      flipTextureCoordinateY: false,
      material: xyPlaneMaterial
    });
    xyPlaneMesh.addPrimitive(xyPlanePrimitive);
    xyPlaneEntity.getMesh().setMesh(xyPlaneMesh);
    const yzPlaneEntity = createMeshEntity(this.c);
    yzPlaneEntity.tryToSetUniqueName("ScaleGizmo_yzPlane", true);
    yzPlaneEntity.getSceneGraph().isVisible = false;
    yzPlaneEntity.getTransform().localEulerAngles = Vector3.fromCopy3(0, 0, MathUtil.degreeToRadian(90));
    const yzPlaneMaterial = createClassicUberMaterial(this.c);
    yzPlaneMaterial.alphaMode = AlphaMode.Blend;
    setParamByName(yzPlaneMaterial, "diffuseColorFactor", Vector4.fromCopyArray4([0.5, 0, 0, 0]));
    const yzPlaneMesh = new Mesh(this.c);
    const yzPlanePrimitive = new Plane(this.c);
    yzPlanePrimitive.generate({
      width: 1e5,
      height: 1e5,
      uSpan: 1,
      vSpan: 1,
      isUVRepeat: true,
      flipTextureCoordinateY: false,
      material: yzPlaneMaterial
    });
    yzPlaneMesh.addPrimitive(yzPlanePrimitive);
    yzPlaneEntity.getMesh().setMesh(yzPlaneMesh);
    const zxPlaneEntity = createMeshEntity(this.c);
    zxPlaneEntity.tryToSetUniqueName("ScaleGizmo_zxPlane", true);
    zxPlaneEntity.getSceneGraph().isVisible = false;
    const zxPlaneMaterial = createClassicUberMaterial(this.c);
    setParamByName(zxPlaneMaterial, "diffuseColorFactor", Vector4.fromCopyArray4([0, 0.5, 0, 0]));
    zxPlaneMaterial.alphaMode = AlphaMode.Blend;
    const zxPlaneMesh = new Mesh(this.c);
    const zxPlanePrimitive = new Plane(this.c);
    zxPlanePrimitive.generate({
      width: 1e5,
      height: 1e5,
      uSpan: 1,
      vSpan: 1,
      isUVRepeat: true,
      flipTextureCoordinateY: false,
      material: zxPlaneMaterial
    });
    zxPlaneMesh.addPrimitive(zxPlanePrimitive);
    zxPlaneEntity.getMesh().setMesh(zxPlaneMesh);
    const groupEntity = createGroupEntity(this.c);
    return {
      groupEntity,
      xCubeEntity,
      yCubeEntity,
      zCubeEntity,
      xCubeMesh,
      yCubeMesh,
      zCubeMesh,
      xCubePrimitive,
      yCubePrimitive,
      zCubePrimitive,
      xEdgeCubeEntity,
      yEdgeCubeEntity,
      zEdgeCubeEntity,
      xEdgeCubeMesh,
      yEdgeCubeMesh,
      zEdgeCubeMesh,
      xEdgeCubePrimitive,
      yEdgeCubePrimitive,
      zEdgeCubePrimitive,
      xCubeMaterial,
      yCubeMaterial,
      zCubeMaterial,
      xyPlaneEntity,
      yzPlaneEntity,
      zxPlaneEntity,
      xyPlaneMesh,
      yzPlaneMesh,
      zxPlaneMesh,
      xyPlanePrimitive,
      yzPlanePrimitive,
      zxPlanePrimitive,
      xyPlaneMaterial,
      yzPlaneMaterial,
      zxPlaneMaterial
    };
  }
  /**
   * @internal
   * Updates the gizmo's transform, scale, and position based on the target entity
   * Called each frame to maintain proper gizmo positioning and scaling behavior
   */
  _update() {
    if (this.jm == null) {
      return;
    }
    const sg = this.km.getSceneGraph();
    const aabb = sg.worldMergedAABBWithSkeletal;
    const worldPosition = aabb.isVanilla() ? sg.position : aabb.centerPoint;
    const transform = this.jm.getTransform();
    transform.localPosition = worldPosition;
    const scale = Gizmo.tm(this.c, worldPosition, _ScaleGizmo.Jm);
    transform.localScale = Vector3.fromCopy3(scale, scale, scale);
    this.sm();
    if (this.dn) {
      if (_ScaleGizmo.rn === this.km) {
        this.km.getTransform().localScale = this.jo;
      }
    }
  }
  ///
  ///
  /// Private Static Members
  ///
  ///
  /**
   * Generates a primitive for line-based gizmo visualization
   * @returns A primitive containing position and color data for axis lines
   * @private
   */
  static $m(engine) {
    const positions = new Float32Array([
      // X axis
      0,
      0,
      0,
      this.Sm,
      0,
      0,
      // Y axis
      0,
      0,
      0,
      0,
      this.Sm,
      0,
      // Z axis
      0,
      0,
      0,
      0,
      0,
      this.Sm
    ]);
    const color = new Float32Array([
      // X axis as Red
      1,
      0,
      0,
      1,
      0,
      0,
      // Y axis as Green
      0,
      1,
      0,
      0,
      1,
      0,
      // Z axis as Blue
      0,
      0,
      1,
      0,
      0,
      1
    ]);
    const primitive = Primitive.createPrimitive(engine, {
      attributeSemantics: [VertexAttribute.Position.XYZ, VertexAttribute.Color0.XYZ],
      attributes: [positions, color],
      primitiveMode: PrimitiveMode.Lines
    });
    return primitive;
  }
  /**
   * Handles pointer down events for initiating scaling operations
   * @param evt - The pointer event containing input information
   * @private
   */
  Mn(evt) {
    this.dn = true;
    _ScaleGizmo.an = "none";
    _ScaleGizmo.S = evt.clientX;
    _ScaleGizmo.T = evt.clientY;
    const worldMatrix = this.km.getSceneGraph().matrix.getRotate();
    const scaleVec = Vector3.one();
    let rotMat = Matrix33.fromCopy9RowMajor(
      scaleVec.x * worldMatrix.m00,
      scaleVec.x * worldMatrix.m01,
      scaleVec.x * worldMatrix.m02,
      scaleVec.y * worldMatrix.m10,
      scaleVec.y * worldMatrix.m11,
      scaleVec.y * worldMatrix.m12,
      scaleVec.z * worldMatrix.m20,
      scaleVec.z * worldMatrix.m21,
      scaleVec.z * worldMatrix.m22
    );
    if (_ScaleGizmo.pn === "local") {
      rotMat = Matrix33.transpose(rotMat);
    } else if (_ScaleGizmo.pn === "world") {
      rotMat = MutableMatrix33.identity();
    }
    const { xResult, yResult, zResult } = _ScaleGizmo.castRay(this.c, evt);
    let axisPicked = false;
    if (xResult.result) {
      assertExist(xResult.data);
      this.ho = rotMat.multiplyVector(xResult.data.position.clone());
      Logger.default.debug(`Down:${this.ho.toStringApproximately()}`);
      _ScaleGizmo.an = "x";
      axisPicked = true;
    }
    if (yResult.result) {
      assertExist(yResult.data);
      this.ho = rotMat.multiplyVector(yResult.data.position.clone());
      Logger.default.debug(`Down:${this.ho.toStringApproximately()}`);
      _ScaleGizmo.an = "y";
      axisPicked = true;
    }
    if (zResult.result) {
      assertExist(zResult.data);
      this.ho = rotMat.multiplyVector(zResult.data.position.clone());
      Logger.default.debug(`Down:${this.ho.toStringApproximately()}`);
      _ScaleGizmo.an = "z";
      axisPicked = true;
    }
    if (_ScaleGizmo.an === "none" || axisPicked === false) {
      this.dn = false;
      return;
    }
    evt.preventDefault();
    this.Un();
    if (_ScaleGizmo.rn === this.km) {
      this.io = this.km.getTransform().localScale;
    }
  }
  /**
   * Handles pointer move events for performing real-time scaling
   * @param evt - The pointer event containing current pointer position
   * @private
   */
  On(evt) {
    evt.preventDefault();
    if (Is.false(this.dn)) {
      return;
    }
    const resources = _ScaleGizmo.cn(this.c);
    if (!resources) {
      return;
    }
    const rect = evt.target.getBoundingClientRect();
    const width = evt.target.clientWidth;
    const height = evt.target.clientHeight;
    const x = evt.clientX - rect.left;
    const y = rect.height - (evt.clientY - rect.top);
    const viewport = Vector4.fromCopy4(0, 0, width, height);
    const activeCamera = this.c.componentRepository.getComponent(
      CameraComponent,
      CameraComponent.getCurrent(this.c)
    );
    const worldMatrix = this.km.getSceneGraph().matrix.getRotate();
    const scaleVec = Vector3.one();
    let rotMat = Matrix33.fromCopy9RowMajor(
      scaleVec.x * worldMatrix.m00,
      scaleVec.x * worldMatrix.m01,
      scaleVec.x * worldMatrix.m02,
      scaleVec.y * worldMatrix.m10,
      scaleVec.y * worldMatrix.m11,
      scaleVec.y * worldMatrix.m12,
      scaleVec.z * worldMatrix.m20,
      scaleVec.z * worldMatrix.m21,
      scaleVec.z * worldMatrix.m22
    );
    if (_ScaleGizmo.pn === "local") {
      rotMat = Matrix33.transpose(rotMat);
    } else if (_ScaleGizmo.pn === "world") {
      rotMat = MutableMatrix33.identity();
    }
    let pickInMovingPoint = this.ho.clone();
    if (_ScaleGizmo.an === "x") {
      const xResult = resources.xyPlaneEntity.getMesh().castRayFromScreenInWorld(x, y, activeCamera, viewport, 0);
      if (xResult.result) {
        assertExist(xResult.data);
        const position = rotMat.multiplyVector(xResult.data.position);
        pickInMovingPoint = Vector3.fromCopy3(position.x, pickInMovingPoint.y, pickInMovingPoint.z);
        Logger.default.debug(`Move:${xResult.data.position.toStringApproximately()}`);
      }
    }
    if (_ScaleGizmo.an === "y") {
      const yResult = resources.xyPlaneEntity.getMesh().castRayFromScreenInWorld(x, y, activeCamera, viewport, 0);
      if (yResult.result) {
        assertExist(yResult.data);
        const position = rotMat.multiplyVector(yResult.data.position);
        pickInMovingPoint = Vector3.fromCopy3(pickInMovingPoint.x, position.y, pickInMovingPoint.z);
        Logger.default.debug(`Move:${yResult.data.position.toStringApproximately()}`);
      }
    }
    if (_ScaleGizmo.an === "z") {
      const zResult = resources.yzPlaneEntity.getMesh().castRayFromScreenInWorld(x, y, activeCamera, viewport, 0);
      if (zResult.result) {
        assertExist(zResult.data);
        const position = rotMat.multiplyVector(zResult.data.position);
        pickInMovingPoint = Vector3.fromCopy3(pickInMovingPoint.x, pickInMovingPoint.y, position.z);
        Logger.default.debug(`Move:${zResult.data.position.toStringApproximately()}`);
      }
    }
    const sg = this.km.getSceneGraph();
    const aabb = sg.worldMergedAABBWithSkeletal;
    const deltaVector3 = Vector3.multiplyTo(
      Vector3.subtractTo(pickInMovingPoint, this.ho, _ScaleGizmo.Hc),
      1 / aabb.lengthCenterToCorner,
      _ScaleGizmo.Dc
    );
    Logger.default.debug(`${this.km.uniqueName}: ${deltaVector3.toStringApproximately()}`);
    if (_ScaleGizmo.pn === "local") {
      this.jo = _ScaleGizmo.Ec.setComponents(
        Math.max(this.io.x + deltaVector3.x, 0.01),
        Math.max(this.io.y + deltaVector3.y, 0.01),
        Math.max(this.io.z + deltaVector3.z, 0.01)
      );
    } else if (_ScaleGizmo.pn === "world") {
      const worldQuaternion = this.km.getSceneGraph().getQuaternionRecursivelyTo(_ScaleGizmo.vn);
      const worldRotation = Matrix33.fromCopyQuaternion(worldQuaternion);
      const inverseWorldRotation = Matrix33.transpose(worldRotation);
      const deltaLocal = inverseWorldRotation.multiplyVectorTo(deltaVector3, _ScaleGizmo.Ec);
      this.jo = _ScaleGizmo.eo.setComponents(
        Math.max(this.io.x + deltaLocal.x, 0.01),
        Math.max(this.io.y + deltaLocal.y, 0.01),
        Math.max(this.io.z + deltaLocal.z, 0.01)
      );
    }
    this._update();
  }
  /**
   * Handles pointer up events for finalizing scaling operations
   * @param evt - The pointer event indicating the end of interaction
   * @private
   */
  Pn(evt) {
    evt.preventDefault();
    this.dn = false;
    _ScaleGizmo.an = "none";
    this.Xn();
    if (_ScaleGizmo.rn === this.km) {
      this.io = this.km.getTransform().localScale;
    }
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
  /**
   * Performs ray casting against the entire gizmo group entity
   * @param evt - The pointer event containing screen coordinates
   * @returns Ray casting result for the group entity
   * @private
   */
  static castRay2(engine, evt) {
    const resources = _ScaleGizmo.cn(engine);
    if (!resources) {
      return { result: false };
    }
    const rect = evt.target.getBoundingClientRect();
    const width = evt.target.clientWidth;
    const height = evt.target.clientHeight;
    const x = evt.clientX - rect.left;
    const y = rect.height - (evt.clientY - rect.top);
    const viewport = Vector4.fromCopy4(0, 0, width, height);
    const activeCamera = engine.componentRepository.getComponent(CameraComponent, CameraComponent.getCurrent(engine));
    const result = resources.groupEntity.getSceneGraph().castRayFromScreen(x, y, activeCamera, viewport, 0, []);
    return result;
  }
  /**
   * Performs ray casting against individual axis entities to determine interaction
   * @param evt - The pointer event containing screen coordinates
   * @returns Object containing ray casting results for X, Y, and Z axes
   * @private
   */
  static castRay(engine, evt) {
    const resources = _ScaleGizmo.cn(engine);
    const emptyResult = { result: false };
    if (!resources) {
      return { xResult: emptyResult, yResult: emptyResult, zResult: emptyResult };
    }
    const rect = evt.target.getBoundingClientRect();
    const width = evt.target.clientWidth;
    const height = evt.target.clientHeight;
    const x = evt.clientX - rect.left;
    const y = rect.height - (evt.clientY - rect.top);
    const viewport = Vector4.fromCopy4(0, 0, width, height);
    const activeCamera = engine.componentRepository.getComponent(CameraComponent, CameraComponent.getCurrent(engine));
    const xResult = resources.xCubeEntity.getSceneGraph().castRayFromScreen(x, y, activeCamera, viewport, 0);
    const yResult = resources.yCubeEntity.getSceneGraph().castRayFromScreen(x, y, activeCamera, viewport, 0);
    const zResult = resources.zCubeEntity.getSceneGraph().castRayFromScreen(x, y, activeCamera, viewport, 0);
    return { xResult, yResult, zResult };
  }
  /**
   * Destroys the gizmo and cleans up associated resources
   * @internal
   */
  _destroy() {
    this.mm();
  }
  /**
   * Cleans up all static resources for a specific Engine.
   * This removes the resources associated with the engine from the map.
   * @internal Called from Engine.destroy()
   */
  static _cleanupForEngine(engine) {
    _ScaleGizmo.on.delete(engine.objectUID);
    _ScaleGizmo.an = "none";
  }
};
/** Resources managed per-Engine instance */
_ScaleGizmo.on = /* @__PURE__ */ new Map();
_ScaleGizmo.S = 0;
_ScaleGizmo.T = 0;
_ScaleGizmo.an = "none";
_ScaleGizmo.pn = "world";
_ScaleGizmo.Sm = 1;
/** Gizmo size as a fraction of the viewport height (unit axis length). */
_ScaleGizmo.Jm = 0.12;
/** Reusable quaternion for world-rotation calculations (avoids per-frame allocations) */
_ScaleGizmo.vn = MutableQuaternion.identity();
/** Reusable vectors for drag calculations (avoids per-frame allocations) */
_ScaleGizmo.Hc = MutableVector3.zero();
_ScaleGizmo.Dc = MutableVector3.zero();
_ScaleGizmo.Ec = MutableVector3.zero();
_ScaleGizmo.eo = MutableVector3.zero();
var ScaleGizmo = _ScaleGizmo;
export {
  ScaleGizmo
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2l6bW9zL1NjYWxlR2l6bW8udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBjcmVhdGVNZXNoRW50aXR5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvY3JlYXRlTWVzaEVudGl0eSc7XG5pbXBvcnQgeyBjcmVhdGVHcm91cEVudGl0eSB9IGZyb20gJy4uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9jcmVhdGVHcm91cEVudGl0eSc7XG5pbXBvcnQgeyBBbHBoYU1vZGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9BbHBoYU1vZGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgVmVydGV4QXR0cmlidXRlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB7IE1lc2ggfSBmcm9tICcuLi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgeyBDdWJlIH0gZnJvbSAnLi4vZ2VvbWV0cnkvc2hhcGVzL0N1YmUnO1xuaW1wb3J0IHsgUGxhbmUgfSBmcm9tICcuLi9nZW9tZXRyeS9zaGFwZXMvUGxhbmUnO1xuaW1wb3J0IHR5cGUgeyBJTWVzaEVudGl0eSwgSVNjZW5lR3JhcGhFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgeyBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsIH0gZnJvbSAnLi4vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgc2V0UGFyYW1CeU5hbWUgfSBmcm9tICcuLi9tYXRlcmlhbHMvc2NoZW1hL2RlZmluZU1hdGVyaWFsVHlwZSc7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE1hdGhVdGlsIH0gZnJvbSAnLi4vbWF0aC9NYXRoVXRpbCc7XG5pbXBvcnQgeyBNYXRyaXgzMyB9IGZyb20gJy4uL21hdGgvTWF0cml4MzMnO1xuaW1wb3J0IHsgTXV0YWJsZU1hdHJpeDMzIH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlTWF0cml4MzMnO1xuaW1wb3J0IHsgTXV0YWJsZVF1YXRlcm5pb24gfSBmcm9tICcuLi9tYXRoL011dGFibGVRdWF0ZXJuaW9uJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlVmVjdG9yMyc7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IGFzc2VydEV4aXN0IH0gZnJvbSAnLi4vbWlzYy9NaXNjVXRpbCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgZ2V0RXZlbnQsIElOUFVUX0hBTkRMSU5HX1NUQVRFX0dJWk1PX1NDQUxFLCBJbnB1dE1hbmFnZXIgfSBmcm9tICcuLi9zeXN0ZW0vSW5wdXRNYW5hZ2VyJztcbmltcG9ydCB7IEdpem1vIH0gZnJvbSAnLi9HaXptbyc7XG5cbmRlY2xhcmUgbGV0IHdpbmRvdzogYW55O1xuXG4vKipcbiAqIEludGVybmFsIHJlc291cmNlcyBmb3IgU2NhbGVHaXptbywgbWFuYWdlZCBwZXItRW5naW5lLlxuICogQGludGVybmFsXG4gKi9cbmludGVyZmFjZSBTY2FsZUdpem1vUmVzb3VyY2VzIHtcbiAgZ3JvdXBFbnRpdHk6IElTY2VuZUdyYXBoRW50aXR5O1xuICB4Q3ViZUVudGl0eTogSU1lc2hFbnRpdHk7XG4gIHlDdWJlRW50aXR5OiBJTWVzaEVudGl0eTtcbiAgekN1YmVFbnRpdHk6IElNZXNoRW50aXR5O1xuICB4Q3ViZU1lc2g6IE1lc2g7XG4gIHlDdWJlTWVzaDogTWVzaDtcbiAgekN1YmVNZXNoOiBNZXNoO1xuICB4Q3ViZVByaW1pdGl2ZTogQ3ViZTtcbiAgeUN1YmVQcmltaXRpdmU6IEN1YmU7XG4gIHpDdWJlUHJpbWl0aXZlOiBDdWJlO1xuICB4RWRnZUN1YmVFbnRpdHk6IElNZXNoRW50aXR5O1xuICB5RWRnZUN1YmVFbnRpdHk6IElNZXNoRW50aXR5O1xuICB6RWRnZUN1YmVFbnRpdHk6IElNZXNoRW50aXR5O1xuICB4RWRnZUN1YmVNZXNoOiBNZXNoO1xuICB5RWRnZUN1YmVNZXNoOiBNZXNoO1xuICB6RWRnZUN1YmVNZXNoOiBNZXNoO1xuICB4RWRnZUN1YmVQcmltaXRpdmU6IEN1YmU7XG4gIHlFZGdlQ3ViZVByaW1pdGl2ZTogQ3ViZTtcbiAgekVkZ2VDdWJlUHJpbWl0aXZlOiBDdWJlO1xuICB4Q3ViZU1hdGVyaWFsOiBNYXRlcmlhbDtcbiAgeUN1YmVNYXRlcmlhbDogTWF0ZXJpYWw7XG4gIHpDdWJlTWF0ZXJpYWw6IE1hdGVyaWFsO1xuICB4eVBsYW5lRW50aXR5OiBJTWVzaEVudGl0eTtcbiAgeXpQbGFuZUVudGl0eTogSU1lc2hFbnRpdHk7XG4gIHp4UGxhbmVFbnRpdHk6IElNZXNoRW50aXR5O1xuICB4eVBsYW5lTWVzaDogTWVzaDtcbiAgeXpQbGFuZU1lc2g6IE1lc2g7XG4gIHp4UGxhbmVNZXNoOiBNZXNoO1xuICB4eVBsYW5lUHJpbWl0aXZlOiBQbGFuZTtcbiAgeXpQbGFuZVByaW1pdGl2ZTogUGxhbmU7XG4gIHp4UGxhbmVQcmltaXRpdmU6IFBsYW5lO1xuICB4eVBsYW5lTWF0ZXJpYWw6IE1hdGVyaWFsO1xuICB5elBsYW5lTWF0ZXJpYWw6IE1hdGVyaWFsO1xuICB6eFBsYW5lTWF0ZXJpYWw6IE1hdGVyaWFsO1xufVxuXG4vKipcbiAqIFNjYWxlIEdpem1vIGNsYXNzIGZvciBoYW5kbGluZyBvYmplY3Qgc2NhbGluZyBvcGVyYXRpb25zIGluIDNEIHNwYWNlXG4gKiBQcm92aWRlcyBpbnRlcmFjdGl2ZSBoYW5kbGVzIGZvciBzY2FsaW5nIG9iamVjdHMgYWxvbmcgaW5kaXZpZHVhbCBheGVzIChYLCBZLCBaKVxuICogb3Igd2l0aGluIHNwZWNpZmljIHBsYW5lcyAoWFksIFlaLCBaWCkgaW4gYm90aCBsb2NhbCBhbmQgd29ybGQgY29vcmRpbmF0ZSBzcGFjZXNcbiAqL1xuZXhwb3J0IGNsYXNzIFNjYWxlR2l6bW8gZXh0ZW5kcyBHaXptbyB7XG4gIC8qKiBSZXNvdXJjZXMgbWFuYWdlZCBwZXItRW5naW5lIGluc3RhbmNlICovXG4gIHByaXZhdGUgc3RhdGljIF9fcmVzb3VyY2VzTWFwOiBNYXA8bnVtYmVyLCBTY2FsZUdpem1vUmVzb3VyY2VzPiA9IG5ldyBNYXAoKTtcblxuICBwcml2YXRlIHN0YXRpYyBfX29yaWdpbmFsWCA9IDA7XG4gIHByaXZhdGUgc3RhdGljIF9fb3JpZ2luYWxZID0gMDtcbiAgcHJpdmF0ZSBfX3BpY2tTdGF0ZWRQb2ludCA9IFZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIF9fZGVsdGFQb2ludDogSVZlY3RvcjMgPSBWZWN0b3IzLm9uZSgpO1xuICBwcml2YXRlIF9fdGFyZ2V0U2NhbGVCYWNrdXAgPSBWZWN0b3IzLm9uZSgpO1xuICBwcml2YXRlIF9faXNQb2ludGVyRG93biA9IGZhbHNlO1xuICBwcml2YXRlIF9faXNDYW1lcmFDb250cm9sbGVyRGlzYWJsZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19hY3RpdmVBeGlzOiAnbm9uZScgfCAneCcgfCAneScgfCAneicgPSAnbm9uZSc7XG4gIHByaXZhdGUgc3RhdGljIF9fc3BhY2U6ICdsb2NhbCcgfCAnd29ybGQnID0gJ3dvcmxkJztcbiAgcHJpdmF0ZSBzdGF0aWMgX19sYXRlc3RUYXJnZXRFbnRpdHk/OiBJU2NlbmVHcmFwaEVudGl0eTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19sZW5ndGggPSAxO1xuICAvKiogR2l6bW8gc2l6ZSBhcyBhIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQgKHVuaXQgYXhpcyBsZW5ndGgpLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3NjcmVlblNwYWNlUmF0aW8gPSAwLjEyO1xuICBwcml2YXRlIF9fb25Qb2ludGVyRG93bkZ1bmMgPSB0aGlzLl9fb25Qb2ludGVyRG93bi5iaW5kKHRoaXMpO1xuICBwcml2YXRlIF9fb25Qb2ludGVyTW92ZUZ1bmMgPSB0aGlzLl9fb25Qb2ludGVyTW92ZS5iaW5kKHRoaXMpO1xuICBwcml2YXRlIF9fb25Qb2ludGVyVXBGdW5jID0gdGhpcy5fX29uUG9pbnRlclVwLmJpbmQodGhpcyk7XG5cbiAgLyoqIFJldXNhYmxlIHF1YXRlcm5pb24gZm9yIHdvcmxkLXJvdGF0aW9uIGNhbGN1bGF0aW9ucyAoYXZvaWRzIHBlci1mcmFtZSBhbGxvY2F0aW9ucykgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX190bXBRdWF0ZXJuaW9uXzAgPSBNdXRhYmxlUXVhdGVybmlvbi5pZGVudGl0eSgpO1xuICAvKiogUmV1c2FibGUgdmVjdG9ycyBmb3IgZHJhZyBjYWxjdWxhdGlvbnMgKGF2b2lkcyBwZXItZnJhbWUgYWxsb2NhdGlvbnMpICovXG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fdG1wVmVjdG9yM18wID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcFZlY3RvcjNfMSA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX190bXBWZWN0b3IzXzIgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fdG1wVmVjdG9yM18zID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSByZXNvdXJjZXMgZm9yIGEgc3BlY2lmaWMgZW5naW5lLCBvciB1bmRlZmluZWQgaWYgbm90IGluaXRpYWxpemVkLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRSZXNvdXJjZXMoZW5naW5lOiBFbmdpbmUpOiBTY2FsZUdpem1vUmVzb3VyY2VzIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gU2NhbGVHaXptby5fX3Jlc291cmNlc01hcC5nZXQoZW5naW5lLm9iamVjdFVJRCk7XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBBY2Nlc3NvcnNcbiAgLy8vXG4gIC8vL1xuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIGdpem1vIGhhcyBiZWVuIHByb3Blcmx5IHNldCB1cCBhbmQgaW5pdGlhbGl6ZWRcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgZ2l6bW8gaXMgc2V0IHVwLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc1NldHVwKCk6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLl9fdG9wRW50aXR5ICE9IG51bGwpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgbGVuZ3RoIG9mIHRoZSBnaXptbyBoYW5kbGVzXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgbGVuZ3RoIHZhbHVlIHRvIHNldFxuICAgKiBAZGVwcmVjYXRlZCBUaGUgZ2l6bW8gc2l6ZSBpcyBub3cgZGVyaXZlZCBmcm9tIHRoZSBjYW1lcmEgc28gdGhhdCBpdCBzdGF5c1xuICAgKiBjb25zdGFudCBpbiBzY3JlZW4gc3BhY2UuIFRoaXMgdmFsdWUgbm8gbG9uZ2VyIGFmZmVjdHMgdGhlIHZpc3VhbCBzaXplLlxuICAgKi9cbiAgc2V0IGxlbmd0aCh2YWw6IG51bWJlcikge1xuICAgIFNjYWxlR2l6bW8uX19sZW5ndGggPSB2YWw7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBsZW5ndGggb2YgdGhlIGdpem1vIGhhbmRsZXNcbiAgICogQHJldHVybnMgVGhlIGN1cnJlbnQgbGVuZ3RoIHZhbHVlXG4gICAqIEBkZXByZWNhdGVkIFRoZSBnaXptbyBzaXplIGlzIG5vdyBkZXJpdmVkIGZyb20gdGhlIGNhbWVyYSBzbyB0aGF0IGl0IHN0YXlzXG4gICAqIGNvbnN0YW50IGluIHNjcmVlbiBzcGFjZS4gVGhpcyB2YWx1ZSBubyBsb25nZXIgYWZmZWN0cyB0aGUgdmlzdWFsIHNpemUuXG4gICAqL1xuICBnZXQgbGVuZ3RoKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIFNjYWxlR2l6bW8uX19sZW5ndGg7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgZ2l6bW8gc2l6ZSBhcyBhIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQuXG4gICAqIFRoZSB1bml0IGF4aXMgbGVuZ3RoIGlzIHByb2plY3RlZCB0byB0aGlzIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQuXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgcmF0aW8gb2YgdGhlIHZpZXdwb3J0IGhlaWdodCAoZm9yIGV4YW1wbGUsIDAuMTIgZm9yIDEyJSlcbiAgICovXG4gIHNldCBzY3JlZW5TcGFjZVJhdGlvKHZhbDogbnVtYmVyKSB7XG4gICAgU2NhbGVHaXptby5fX3NjcmVlblNwYWNlUmF0aW8gPSB2YWw7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZ2l6bW8gc2l6ZSBhcyBhIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQuXG4gICAqIEByZXR1cm5zIFRoZSByYXRpbyBvZiB0aGUgdmlld3BvcnQgaGVpZ2h0IG9jY3VwaWVkIGJ5IHRoZSBnaXptbydzIHVuaXQgYXhpcyBsZW5ndGhcbiAgICovXG4gIGdldCBzY3JlZW5TcGFjZVJhdGlvKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIFNjYWxlR2l6bW8uX19zY3JlZW5TcGFjZVJhdGlvO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZpc2liaWxpdHkgb2YgdGhlIGdpem1vIGFuZCBtYW5hZ2VzIGlucHV0IGV2ZW50IHJlZ2lzdHJhdGlvblxuICAgKiBAcGFyYW0gZmxnIC0gVHJ1ZSB0byBzaG93IHRoZSBnaXptbywgZmFsc2UgdG8gaGlkZSBpdFxuICAgKi9cbiAgc2V0IGlzVmlzaWJsZShmbGc6IGJvb2xlYW4pIHtcbiAgICBjb25zdCByZXNvdXJjZXMgPSBTY2FsZUdpem1vLl9fZ2V0UmVzb3VyY2VzKHRoaXMuX19lbmdpbmUpO1xuICAgIGlmICghcmVzb3VyY2VzKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX19pc1Zpc2libGUgPT09IGZhbHNlICYmIGZsZyA9PT0gdHJ1ZSkge1xuICAgICAgbGV0IGV2ZW50VGFyZ2V0RG9tID0gd2luZG93O1xuICAgICAgaWYgKElzLmV4aXN0KHRoaXMuX19lbmdpbmUuY29uZmlnLmV2ZW50VGFyZ2V0RG9tKSkge1xuICAgICAgICBldmVudFRhcmdldERvbSA9IHRoaXMuX19lbmdpbmUuY29uZmlnLmV2ZW50VGFyZ2V0RG9tO1xuICAgICAgfVxuICAgICAgSW5wdXRNYW5hZ2VyLnJlZ2lzdGVyKElOUFVUX0hBTkRMSU5HX1NUQVRFX0dJWk1PX1NDQUxFLCBbXG4gICAgICAgIHtcbiAgICAgICAgICBldmVudE5hbWU6IGdldEV2ZW50KCdzdGFydCcpLFxuICAgICAgICAgIGhhbmRsZXI6IHRoaXMuX19vblBvaW50ZXJEb3duRnVuYyxcbiAgICAgICAgICBvcHRpb25zOiB7fSxcbiAgICAgICAgICBjbGFzc0luc3RhbmNlOiB0aGlzLFxuICAgICAgICAgIGV2ZW50VGFyZ2V0RG9tOiBldmVudFRhcmdldERvbSxcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIGV2ZW50TmFtZTogZ2V0RXZlbnQoJ21vdmUnKSxcbiAgICAgICAgICBoYW5kbGVyOiB0aGlzLl9fb25Qb2ludGVyTW92ZUZ1bmMsXG4gICAgICAgICAgb3B0aW9uczoge30sXG4gICAgICAgICAgY2xhc3NJbnN0YW5jZTogdGhpcyxcbiAgICAgICAgICBldmVudFRhcmdldERvbTogZXZlbnRUYXJnZXREb20sXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBldmVudE5hbWU6IGdldEV2ZW50KCdlbmQnKSxcbiAgICAgICAgICBoYW5kbGVyOiB0aGlzLl9fb25Qb2ludGVyVXBGdW5jLFxuICAgICAgICAgIG9wdGlvbnM6IHt9LFxuICAgICAgICAgIGNsYXNzSW5zdGFuY2U6IHRoaXMsXG4gICAgICAgICAgZXZlbnRUYXJnZXREb206IGV2ZW50VGFyZ2V0RG9tLFxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgZXZlbnROYW1lOiAncG9pbnRlcmxlYXZlJyxcbiAgICAgICAgICBoYW5kbGVyOiB0aGlzLl9fb25Qb2ludGVyVXBGdW5jLFxuICAgICAgICAgIG9wdGlvbnM6IHt9LFxuICAgICAgICAgIGNsYXNzSW5zdGFuY2U6IHRoaXMsXG4gICAgICAgICAgZXZlbnRUYXJnZXREb206IGV2ZW50VGFyZ2V0RG9tLFxuICAgICAgICB9LFxuICAgICAgXSk7XG4gICAgICB0aGlzLl9fdG9wRW50aXR5IS5nZXRTY2VuZUdyYXBoKCkuYWRkQ2hpbGQocmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFNjZW5lR3JhcGgoKSk7XG4gICAgICBTY2FsZUdpem1vLl9fbGF0ZXN0VGFyZ2V0RW50aXR5ID0gdGhpcy5fX3RhcmdldDtcbiAgICAgIGlmIChTY2FsZUdpem1vLl9fc3BhY2UgPT09ICdsb2NhbCcpIHtcbiAgICAgICAgY29uc3QgcXVhdGVybmlvbiA9IFNjYWxlR2l6bW8uX190bXBRdWF0ZXJuaW9uXzA7XG4gICAgICAgIGNvbnN0IHBhcmVudCA9IHRoaXMuX190YXJnZXQuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgICBpZiAoSXMuZXhpc3QocGFyZW50KSkge1xuICAgICAgICAgIHBhcmVudC5nZXRRdWF0ZXJuaW9uUmVjdXJzaXZlbHlUbyhxdWF0ZXJuaW9uKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBxdWF0ZXJuaW9uLmlkZW50aXR5KCk7XG4gICAgICAgIH1cbiAgICAgICAgcmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsUm90YXRpb24gPSBxdWF0ZXJuaW9uO1xuICAgICAgfSBlbHNlIGlmIChTY2FsZUdpem1vLl9fc3BhY2UgPT09ICd3b3JsZCcpIHtcbiAgICAgICAgcmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsUm90YXRpb24gPSBTY2FsZUdpem1vLl9fdG1wUXVhdGVybmlvbl8wLmlkZW50aXR5KCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX19pc1Zpc2libGUgPT09IHRydWUgJiYgZmxnID09PSBmYWxzZSkge1xuICAgICAgSW5wdXRNYW5hZ2VyLnVucmVnaXN0ZXIoSU5QVVRfSEFORExJTkdfU1RBVEVfR0laTU9fU0NBTEUpO1xuICAgICAgdGhpcy5fX2RlbHRhUG9pbnQgPSB0aGlzLl9fdGFyZ2V0LmdldFRyYW5zZm9ybSgpLmxvY2FsU2NhbGU7XG4gICAgICB0aGlzLl9fcGlja1N0YXRlZFBvaW50ID0gVmVjdG9yMy56ZXJvKCk7XG4gICAgICB0aGlzLl9faXNQb2ludGVyRG93biA9IGZhbHNlO1xuICAgICAgdGhpcy5fX3RhcmdldFNjYWxlQmFja3VwID0gdGhpcy5fX3RhcmdldC5nZXRUcmFuc2Zvcm0oKS5sb2NhbFNjYWxlO1xuICAgICAgU2NhbGVHaXptby5fX2FjdGl2ZUF4aXMgPSAnbm9uZSc7XG4gICAgfVxuXG4gICAgSW5wdXRNYW5hZ2VyLnNldEFjdGl2ZShJTlBVVF9IQU5ETElOR19TVEFURV9HSVpNT19TQ0FMRSwgZmxnKTtcblxuICAgIHRoaXMuX19zZXRWaXNpYmxlKGZsZyk7XG4gICAgcmVzb3VyY2VzLnh5UGxhbmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZSA9IGZhbHNlO1xuICAgIHJlc291cmNlcy55elBsYW5lRW50aXR5LmdldFNjZW5lR3JhcGgoKS5pc1Zpc2libGUgPSBmYWxzZTtcbiAgICByZXNvdXJjZXMuenhQbGFuZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkuaXNWaXNpYmxlID0gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY29vcmRpbmF0ZSBzcGFjZSBmb3IgZ2l6bW8gb3BlcmF0aW9uc1xuICAgKiBAcGFyYW0gc3BhY2UgLSBUaGUgY29vcmRpbmF0ZSBzcGFjZSB0byB1c2UgKCdsb2NhbCcgb3IgJ3dvcmxkJylcbiAgICovXG4gIHNldFNwYWNlKHNwYWNlOiAnbG9jYWwnIHwgJ3dvcmxkJykge1xuICAgIFNjYWxlR2l6bW8uX19zcGFjZSA9IHNwYWNlO1xuICAgIGlmICh0aGlzLl9faXNWaXNpYmxlKSB7XG4gICAgICB0aGlzLmlzVmlzaWJsZSA9IGZhbHNlO1xuICAgICAgdGhpcy5pc1Zpc2libGUgPSB0cnVlO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IHZpc2liaWxpdHkgc3RhdGUgb2YgdGhlIGdpem1vXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGdpem1vIGlzIHZpc2libGUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0IGlzVmlzaWJsZSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzVmlzaWJsZTtcbiAgfVxuXG4gIC8vL1xuICAvLy9cbiAgLy8vIEZyaWVuZHMgTWVtYmVyc1xuICAvLy9cbiAgLy8vXG5cbiAgLyoqXG4gICAqIEBpbnRlcm5hbFxuICAgKiBTZXRzIHVwIHRoZSBnaXptbyBlbnRpdGllcyBhbmQgdGhlaXIgdmlzdWFsIGNvbXBvbmVudHMgaWYgbm90IGFscmVhZHkgZG9uZVxuICAgKiBDcmVhdGVzIGFsbCBuZWNlc3NhcnkgbWVzaGVzLCBtYXRlcmlhbHMsIGFuZCBlbnRpdHkgaGllcmFyY2hpZXMgZm9yIHRoZSBzY2FsZSBnaXptb1xuICAgKi9cbiAgX3NldHVwKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9fdG9Ta2lwU2V0dXAoKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX190b3BFbnRpdHkgPSBjcmVhdGVHcm91cEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICB0aGlzLl9fdG9wRW50aXR5IS50cnlUb1NldFVuaXF1ZU5hbWUoYFNjYWxlR2l6bW9fb2ZfJHt0aGlzLl9fdGFyZ2V0LnVuaXF1ZU5hbWV9YCwgdHJ1ZSk7XG4gICAgdGhpcy5fX3RvcEVudGl0eSEuZ2V0U2NlbmVHcmFwaCgpIS50b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4ID0gdHJ1ZTtcblxuICAgIC8vIGFkZCB0aGlzIHRvcEVudGl0eSB0byB0aGUgdGFyZ2V0IGFzIGdpem1vXG4gICAgdGhpcy5fX3RhcmdldC5nZXRTY2VuZUdyYXBoKCkuX2FkZEdpem1vQ2hpbGQodGhpcy5fX3RvcEVudGl0eSEuZ2V0U2NlbmVHcmFwaCgpKTtcblxuICAgIC8vIENoZWNrIGlmIHJlc291cmNlcyBhbHJlYWR5IGV4aXN0IGZvciB0aGlzIGVuZ2luZVxuICAgIGxldCByZXNvdXJjZXMgPSBTY2FsZUdpem1vLl9fZ2V0UmVzb3VyY2VzKHRoaXMuX19lbmdpbmUpO1xuICAgIGlmICghcmVzb3VyY2VzKSB7XG4gICAgICAvLyBDcmVhdGUgcmVzb3VyY2VzIGZvciB0aGlzIGVuZ2luZVxuICAgICAgcmVzb3VyY2VzID0gdGhpcy5fX2NyZWF0ZVJlc291cmNlcygpO1xuICAgICAgU2NhbGVHaXptby5fX3Jlc291cmNlc01hcC5zZXQodGhpcy5fX2VuZ2luZS5vYmplY3RVSUQsIHJlc291cmNlcyk7XG4gICAgfVxuXG4gICAgdGhpcy5fX3RvcEVudGl0eSEuZ2V0U2NlbmVHcmFwaCgpLmFkZENoaWxkKHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuXG4gICAgcmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFNjZW5lR3JhcGgoKS5hZGRDaGlsZChyZXNvdXJjZXMueEN1YmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpKTtcbiAgICByZXNvdXJjZXMuZ3JvdXBFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmFkZENoaWxkKHJlc291cmNlcy55Q3ViZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuICAgIHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRTY2VuZUdyYXBoKCkuYWRkQ2hpbGQocmVzb3VyY2VzLnpDdWJlRW50aXR5LmdldFNjZW5lR3JhcGgoKSk7XG4gICAgcmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFNjZW5lR3JhcGgoKS5hZGRDaGlsZChyZXNvdXJjZXMueHlQbGFuZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuICAgIHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRTY2VuZUdyYXBoKCkuYWRkQ2hpbGQocmVzb3VyY2VzLnl6UGxhbmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpKTtcbiAgICByZXNvdXJjZXMuZ3JvdXBFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmFkZENoaWxkKHJlc291cmNlcy56eFBsYW5lRW50aXR5LmdldFNjZW5lR3JhcGgoKSk7XG5cbiAgICBTY2FsZUdpem1vLl9fbGF0ZXN0VGFyZ2V0RW50aXR5ID0gdGhpcy5fX3RhcmdldDtcblxuICAgIHRoaXMuc2V0R2l6bW9UYWcoKTtcbiAgICB0aGlzLl9fdG9wRW50aXR5LnRyeVRvU2V0VGFnKHsgdGFnOiAnR2l6bW8nLCB2YWx1ZTogJ1NjYWxlJyB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFsbCByZXNvdXJjZXMgbmVlZGVkIGZvciB0aGUgZ2l6bW8uXG4gICAqL1xuICBwcml2YXRlIF9fY3JlYXRlUmVzb3VyY2VzKCk6IFNjYWxlR2l6bW9SZXNvdXJjZXMge1xuICAgIC8vIFggY3ViZVxuICAgIGNvbnN0IHhDdWJlRW50aXR5ID0gY3JlYXRlTWVzaEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICB4Q3ViZUVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1NjYWxlR2l6bW9feEN1YmUnLCB0cnVlKTtcbiAgICB4Q3ViZUVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFBvc2l0aW9uID0gVmVjdG9yMy5mcm9tQ29weTMoMC41LCAwLCAwKTtcbiAgICBjb25zdCB4Q3ViZU1lc2ggPSBuZXcgTWVzaCh0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCB4Q3ViZU1hdGVyaWFsID0gY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCh0aGlzLl9fZW5naW5lKTtcbiAgICBzZXRQYXJhbUJ5TmFtZSh4Q3ViZU1hdGVyaWFsLCAnZGlmZnVzZUNvbG9yRmFjdG9yJywgVmVjdG9yNC5mcm9tQ29weUFycmF5NChbMSwgMCwgMCwgMV0pKTtcbiAgICBjb25zdCB4Q3ViZVByaW1pdGl2ZSA9IG5ldyBDdWJlKHRoaXMuX19lbmdpbmUpO1xuICAgIHhDdWJlUHJpbWl0aXZlLmdlbmVyYXRlKHtcbiAgICAgIHdpZHRoVmVjdG9yOiBWZWN0b3IzLmZyb21Db3B5MygxLCAwLjA1LCAwLjA1KSxcbiAgICAgIG1hdGVyaWFsOiB4Q3ViZU1hdGVyaWFsLFxuICAgIH0pO1xuICAgIHhDdWJlTWVzaC5hZGRQcmltaXRpdmUoeEN1YmVQcmltaXRpdmUpO1xuICAgIHhDdWJlRW50aXR5LmdldE1lc2goKS5zZXRNZXNoKHhDdWJlTWVzaCk7XG5cbiAgICAvLyBZIGN1YmVcbiAgICBjb25zdCB5Q3ViZUVudGl0eSA9IGNyZWF0ZU1lc2hFbnRpdHkodGhpcy5fX2VuZ2luZSk7XG4gICAgeUN1YmVFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKCdTY2FsZUdpem1vX3lDdWJlJywgdHJ1ZSk7XG4gICAgeUN1YmVFbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxQb3NpdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHkzKDAsIDAuNSwgMCk7XG4gICAgY29uc3QgeUN1YmVNZXNoID0gbmV3IE1lc2godGhpcy5fX2VuZ2luZSk7XG4gICAgY29uc3QgeUN1YmVNYXRlcmlhbCA9IGNyZWF0ZUNsYXNzaWNVYmVyTWF0ZXJpYWwodGhpcy5fX2VuZ2luZSk7XG4gICAgc2V0UGFyYW1CeU5hbWUoeUN1YmVNYXRlcmlhbCwgJ2RpZmZ1c2VDb2xvckZhY3RvcicsIFZlY3RvcjQuZnJvbUNvcHlBcnJheTQoWzAsIDEsIDAsIDFdKSk7XG4gICAgY29uc3QgeUN1YmVQcmltaXRpdmUgPSBuZXcgQ3ViZSh0aGlzLl9fZW5naW5lKTtcbiAgICB5Q3ViZVByaW1pdGl2ZS5nZW5lcmF0ZSh7XG4gICAgICB3aWR0aFZlY3RvcjogVmVjdG9yMy5mcm9tQ29weTMoMC4wNSwgMSwgMC4wNSksXG4gICAgICBtYXRlcmlhbDogeUN1YmVNYXRlcmlhbCxcbiAgICB9KTtcbiAgICB5Q3ViZU1lc2guYWRkUHJpbWl0aXZlKHlDdWJlUHJpbWl0aXZlKTtcbiAgICB5Q3ViZUVudGl0eS5nZXRNZXNoKCkuc2V0TWVzaCh5Q3ViZU1lc2gpO1xuXG4gICAgLy8gWiBjdWJlXG4gICAgY29uc3QgekN1YmVFbnRpdHkgPSBjcmVhdGVNZXNoRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuICAgIHpDdWJlRW50aXR5LnRyeVRvU2V0VW5pcXVlTmFtZSgnU2NhbGVHaXptb196Q3ViZScsIHRydWUpO1xuICAgIHpDdWJlRW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsUG9zaXRpb24gPSBWZWN0b3IzLmZyb21Db3B5MygwLCAwLCAwLjUpO1xuICAgIGNvbnN0IHpDdWJlTWVzaCA9IG5ldyBNZXNoKHRoaXMuX19lbmdpbmUpO1xuICAgIGNvbnN0IHpDdWJlTWF0ZXJpYWwgPSBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsKHRoaXMuX19lbmdpbmUpO1xuICAgIHNldFBhcmFtQnlOYW1lKHpDdWJlTWF0ZXJpYWwsICdkaWZmdXNlQ29sb3JGYWN0b3InLCBWZWN0b3I0LmZyb21Db3B5QXJyYXk0KFswLCAwLCAxLCAxXSkpO1xuICAgIGNvbnN0IHpDdWJlUHJpbWl0aXZlID0gbmV3IEN1YmUodGhpcy5fX2VuZ2luZSk7XG4gICAgekN1YmVQcmltaXRpdmUuZ2VuZXJhdGUoe1xuICAgICAgd2lkdGhWZWN0b3I6IFZlY3RvcjMuZnJvbUNvcHkzKDAuMDUsIDAuMDUsIDEpLFxuICAgICAgbWF0ZXJpYWw6IHpDdWJlTWF0ZXJpYWwsXG4gICAgfSk7XG4gICAgekN1YmVNZXNoLmFkZFByaW1pdGl2ZSh6Q3ViZVByaW1pdGl2ZSk7XG4gICAgekN1YmVFbnRpdHkuZ2V0TWVzaCgpLnNldE1lc2goekN1YmVNZXNoKTtcblxuICAgIC8vIFggZWRnZSBjdWJlXG4gICAgY29uc3QgeEVkZ2VDdWJlRW50aXR5ID0gY3JlYXRlTWVzaEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICB4RWRnZUN1YmVFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKCdTY2FsZUdpem1vX3hFZGdlQ3ViZScsIHRydWUpO1xuICAgIHhFZGdlQ3ViZUVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFBvc2l0aW9uID0gVmVjdG9yMy5mcm9tQ29weTMoMC41LCAwLCAwKTtcbiAgICBjb25zdCB4RWRnZUN1YmVNZXNoID0gbmV3IE1lc2godGhpcy5fX2VuZ2luZSk7XG4gICAgY29uc3QgeEVkZ2VDdWJlUHJpbWl0aXZlID0gbmV3IEN1YmUodGhpcy5fX2VuZ2luZSk7XG4gICAgeEVkZ2VDdWJlUHJpbWl0aXZlLmdlbmVyYXRlKHtcbiAgICAgIHdpZHRoVmVjdG9yOiBWZWN0b3IzLmZyb21Db3B5MygwLjE1LCAwLjE1LCAwLjE1KSxcbiAgICAgIG1hdGVyaWFsOiB4Q3ViZU1hdGVyaWFsLFxuICAgIH0pO1xuICAgIHhFZGdlQ3ViZU1lc2guYWRkUHJpbWl0aXZlKHhFZGdlQ3ViZVByaW1pdGl2ZSk7XG4gICAgeEVkZ2VDdWJlRW50aXR5LmdldE1lc2goKS5zZXRNZXNoKHhFZGdlQ3ViZU1lc2gpO1xuICAgIHhDdWJlRW50aXR5LmFkZENoaWxkKHhFZGdlQ3ViZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuXG4gICAgLy8gWSBlZGdlIGN1YmVcbiAgICBjb25zdCB5RWRnZUN1YmVFbnRpdHkgPSBjcmVhdGVNZXNoRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuICAgIHlFZGdlQ3ViZUVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1NjYWxlR2l6bW9feUVkZ2VDdWJlJywgdHJ1ZSk7XG4gICAgeUVkZ2VDdWJlRW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsUG9zaXRpb24gPSBWZWN0b3IzLmZyb21Db3B5MygwLCAwLjUsIDApO1xuICAgIGNvbnN0IHlFZGdlQ3ViZU1lc2ggPSBuZXcgTWVzaCh0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCB5RWRnZUN1YmVQcmltaXRpdmUgPSBuZXcgQ3ViZSh0aGlzLl9fZW5naW5lKTtcbiAgICB5RWRnZUN1YmVQcmltaXRpdmUuZ2VuZXJhdGUoe1xuICAgICAgd2lkdGhWZWN0b3I6IFZlY3RvcjMuZnJvbUNvcHkzKDAuMTUsIDAuMTUsIDAuMTUpLFxuICAgICAgbWF0ZXJpYWw6IHlDdWJlTWF0ZXJpYWwsXG4gICAgfSk7XG4gICAgeUVkZ2VDdWJlTWVzaC5hZGRQcmltaXRpdmUoeUVkZ2VDdWJlUHJpbWl0aXZlKTtcbiAgICB5RWRnZUN1YmVFbnRpdHkuZ2V0TWVzaCgpLnNldE1lc2goeUVkZ2VDdWJlTWVzaCk7XG4gICAgeUN1YmVFbnRpdHkuYWRkQ2hpbGQoeUVkZ2VDdWJlRW50aXR5LmdldFNjZW5lR3JhcGgoKSk7XG5cbiAgICAvLyBaIGVkZ2UgY3ViZVxuICAgIGNvbnN0IHpFZGdlQ3ViZUVudGl0eSA9IGNyZWF0ZU1lc2hFbnRpdHkodGhpcy5fX2VuZ2luZSk7XG4gICAgekVkZ2VDdWJlRW50aXR5LnRyeVRvU2V0VW5pcXVlTmFtZSgnU2NhbGVHaXptb196RWRnZUN1YmUnLCB0cnVlKTtcbiAgICB6RWRnZUN1YmVFbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxQb3NpdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHkzKDAsIDAsIDAuNSk7XG4gICAgY29uc3QgekVkZ2VDdWJlTWVzaCA9IG5ldyBNZXNoKHRoaXMuX19lbmdpbmUpO1xuICAgIGNvbnN0IHpFZGdlQ3ViZVByaW1pdGl2ZSA9IG5ldyBDdWJlKHRoaXMuX19lbmdpbmUpO1xuICAgIHpFZGdlQ3ViZVByaW1pdGl2ZS5nZW5lcmF0ZSh7XG4gICAgICB3aWR0aFZlY3RvcjogVmVjdG9yMy5mcm9tQ29weTMoMC4xNSwgMC4xNSwgMC4xNSksXG4gICAgICBtYXRlcmlhbDogekN1YmVNYXRlcmlhbCxcbiAgICB9KTtcbiAgICB6RWRnZUN1YmVNZXNoLmFkZFByaW1pdGl2ZSh6RWRnZUN1YmVQcmltaXRpdmUpO1xuICAgIHpFZGdlQ3ViZUVudGl0eS5nZXRNZXNoKCkuc2V0TWVzaCh6RWRnZUN1YmVNZXNoKTtcbiAgICB6Q3ViZUVudGl0eS5hZGRDaGlsZCh6RWRnZUN1YmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpKTtcblxuICAgIC8vIFhZIHBsYW5lXG4gICAgY29uc3QgeHlQbGFuZUVudGl0eSA9IGNyZWF0ZU1lc2hFbnRpdHkodGhpcy5fX2VuZ2luZSk7XG4gICAgeHlQbGFuZUVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1NjYWxlR2l6bW9feHlQbGFuZScsIHRydWUpO1xuICAgIHh5UGxhbmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZSA9IGZhbHNlO1xuICAgIHh5UGxhbmVFbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxFdWxlckFuZ2xlcyA9IFZlY3RvcjMuZnJvbUNvcHkzKE1hdGhVdGlsLmRlZ3JlZVRvUmFkaWFuKDkwKSwgMCwgMCk7XG4gICAgY29uc3QgeHlQbGFuZU1hdGVyaWFsID0gY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCh0aGlzLl9fZW5naW5lKTtcbiAgICB4eVBsYW5lTWF0ZXJpYWwuYWxwaGFNb2RlID0gQWxwaGFNb2RlLkJsZW5kO1xuICAgIHNldFBhcmFtQnlOYW1lKHh5UGxhbmVNYXRlcmlhbCwgJ2RpZmZ1c2VDb2xvckZhY3RvcicsIFZlY3RvcjQuZnJvbUNvcHlBcnJheTQoWzAsIDAsIDAuNSwgMF0pKTtcbiAgICBjb25zdCB4eVBsYW5lTWVzaCA9IG5ldyBNZXNoKHRoaXMuX19lbmdpbmUpO1xuICAgIGNvbnN0IHh5UGxhbmVQcmltaXRpdmUgPSBuZXcgUGxhbmUodGhpcy5fX2VuZ2luZSk7XG4gICAgeHlQbGFuZVByaW1pdGl2ZS5nZW5lcmF0ZSh7XG4gICAgICB3aWR0aDogMTAwMDAwLFxuICAgICAgaGVpZ2h0OiAxMDAwMDAsXG4gICAgICB1U3BhbjogMSxcbiAgICAgIHZTcGFuOiAxLFxuICAgICAgaXNVVlJlcGVhdDogdHJ1ZSxcbiAgICAgIGZsaXBUZXh0dXJlQ29vcmRpbmF0ZVk6IGZhbHNlLFxuICAgICAgbWF0ZXJpYWw6IHh5UGxhbmVNYXRlcmlhbCxcbiAgICB9KTtcbiAgICB4eVBsYW5lTWVzaC5hZGRQcmltaXRpdmUoeHlQbGFuZVByaW1pdGl2ZSk7XG4gICAgeHlQbGFuZUVudGl0eS5nZXRNZXNoKCkuc2V0TWVzaCh4eVBsYW5lTWVzaCk7XG5cbiAgICAvLyBZWiBwbGFuZVxuICAgIGNvbnN0IHl6UGxhbmVFbnRpdHkgPSBjcmVhdGVNZXNoRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuICAgIHl6UGxhbmVFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKCdTY2FsZUdpem1vX3l6UGxhbmUnLCB0cnVlKTtcbiAgICB5elBsYW5lRW50aXR5LmdldFNjZW5lR3JhcGgoKS5pc1Zpc2libGUgPSBmYWxzZTtcbiAgICB5elBsYW5lRW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsRXVsZXJBbmdsZXMgPSBWZWN0b3IzLmZyb21Db3B5MygwLCAwLCBNYXRoVXRpbC5kZWdyZWVUb1JhZGlhbig5MCkpO1xuICAgIGNvbnN0IHl6UGxhbmVNYXRlcmlhbCA9IGNyZWF0ZUNsYXNzaWNVYmVyTWF0ZXJpYWwodGhpcy5fX2VuZ2luZSk7XG4gICAgeXpQbGFuZU1hdGVyaWFsLmFscGhhTW9kZSA9IEFscGhhTW9kZS5CbGVuZDtcbiAgICBzZXRQYXJhbUJ5TmFtZSh5elBsYW5lTWF0ZXJpYWwsICdkaWZmdXNlQ29sb3JGYWN0b3InLCBWZWN0b3I0LmZyb21Db3B5QXJyYXk0KFswLjUsIDAsIDAsIDBdKSk7XG4gICAgY29uc3QgeXpQbGFuZU1lc2ggPSBuZXcgTWVzaCh0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCB5elBsYW5lUHJpbWl0aXZlID0gbmV3IFBsYW5lKHRoaXMuX19lbmdpbmUpO1xuICAgIHl6UGxhbmVQcmltaXRpdmUuZ2VuZXJhdGUoe1xuICAgICAgd2lkdGg6IDEwMDAwMCxcbiAgICAgIGhlaWdodDogMTAwMDAwLFxuICAgICAgdVNwYW46IDEsXG4gICAgICB2U3BhbjogMSxcbiAgICAgIGlzVVZSZXBlYXQ6IHRydWUsXG4gICAgICBmbGlwVGV4dHVyZUNvb3JkaW5hdGVZOiBmYWxzZSxcbiAgICAgIG1hdGVyaWFsOiB5elBsYW5lTWF0ZXJpYWwsXG4gICAgfSk7XG4gICAgeXpQbGFuZU1lc2guYWRkUHJpbWl0aXZlKHl6UGxhbmVQcmltaXRpdmUpO1xuICAgIHl6UGxhbmVFbnRpdHkuZ2V0TWVzaCgpLnNldE1lc2goeXpQbGFuZU1lc2gpO1xuXG4gICAgLy8gWlggcGxhbmVcbiAgICBjb25zdCB6eFBsYW5lRW50aXR5ID0gY3JlYXRlTWVzaEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICB6eFBsYW5lRW50aXR5LnRyeVRvU2V0VW5pcXVlTmFtZSgnU2NhbGVHaXptb196eFBsYW5lJywgdHJ1ZSk7XG4gICAgenhQbGFuZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkuaXNWaXNpYmxlID0gZmFsc2U7XG4gICAgY29uc3QgenhQbGFuZU1hdGVyaWFsID0gY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCh0aGlzLl9fZW5naW5lKTtcbiAgICBzZXRQYXJhbUJ5TmFtZSh6eFBsYW5lTWF0ZXJpYWwsICdkaWZmdXNlQ29sb3JGYWN0b3InLCBWZWN0b3I0LmZyb21Db3B5QXJyYXk0KFswLCAwLjUsIDAsIDBdKSk7XG4gICAgenhQbGFuZU1hdGVyaWFsLmFscGhhTW9kZSA9IEFscGhhTW9kZS5CbGVuZDtcbiAgICBjb25zdCB6eFBsYW5lTWVzaCA9IG5ldyBNZXNoKHRoaXMuX19lbmdpbmUpO1xuICAgIGNvbnN0IHp4UGxhbmVQcmltaXRpdmUgPSBuZXcgUGxhbmUodGhpcy5fX2VuZ2luZSk7XG4gICAgenhQbGFuZVByaW1pdGl2ZS5nZW5lcmF0ZSh7XG4gICAgICB3aWR0aDogMTAwMDAwLFxuICAgICAgaGVpZ2h0OiAxMDAwMDAsXG4gICAgICB1U3BhbjogMSxcbiAgICAgIHZTcGFuOiAxLFxuICAgICAgaXNVVlJlcGVhdDogdHJ1ZSxcbiAgICAgIGZsaXBUZXh0dXJlQ29vcmRpbmF0ZVk6IGZhbHNlLFxuICAgICAgbWF0ZXJpYWw6IHp4UGxhbmVNYXRlcmlhbCxcbiAgICB9KTtcbiAgICB6eFBsYW5lTWVzaC5hZGRQcmltaXRpdmUoenhQbGFuZVByaW1pdGl2ZSk7XG4gICAgenhQbGFuZUVudGl0eS5nZXRNZXNoKCkuc2V0TWVzaCh6eFBsYW5lTWVzaCk7XG5cbiAgICAvLyBHcm91cCBlbnRpdHlcbiAgICBjb25zdCBncm91cEVudGl0eSA9IGNyZWF0ZUdyb3VwRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGdyb3VwRW50aXR5LFxuICAgICAgeEN1YmVFbnRpdHksXG4gICAgICB5Q3ViZUVudGl0eSxcbiAgICAgIHpDdWJlRW50aXR5LFxuICAgICAgeEN1YmVNZXNoLFxuICAgICAgeUN1YmVNZXNoLFxuICAgICAgekN1YmVNZXNoLFxuICAgICAgeEN1YmVQcmltaXRpdmUsXG4gICAgICB5Q3ViZVByaW1pdGl2ZSxcbiAgICAgIHpDdWJlUHJpbWl0aXZlLFxuICAgICAgeEVkZ2VDdWJlRW50aXR5LFxuICAgICAgeUVkZ2VDdWJlRW50aXR5LFxuICAgICAgekVkZ2VDdWJlRW50aXR5LFxuICAgICAgeEVkZ2VDdWJlTWVzaCxcbiAgICAgIHlFZGdlQ3ViZU1lc2gsXG4gICAgICB6RWRnZUN1YmVNZXNoLFxuICAgICAgeEVkZ2VDdWJlUHJpbWl0aXZlLFxuICAgICAgeUVkZ2VDdWJlUHJpbWl0aXZlLFxuICAgICAgekVkZ2VDdWJlUHJpbWl0aXZlLFxuICAgICAgeEN1YmVNYXRlcmlhbCxcbiAgICAgIHlDdWJlTWF0ZXJpYWwsXG4gICAgICB6Q3ViZU1hdGVyaWFsLFxuICAgICAgeHlQbGFuZUVudGl0eSxcbiAgICAgIHl6UGxhbmVFbnRpdHksXG4gICAgICB6eFBsYW5lRW50aXR5LFxuICAgICAgeHlQbGFuZU1lc2gsXG4gICAgICB5elBsYW5lTWVzaCxcbiAgICAgIHp4UGxhbmVNZXNoLFxuICAgICAgeHlQbGFuZVByaW1pdGl2ZSxcbiAgICAgIHl6UGxhbmVQcmltaXRpdmUsXG4gICAgICB6eFBsYW5lUHJpbWl0aXZlLFxuICAgICAgeHlQbGFuZU1hdGVyaWFsLFxuICAgICAgeXpQbGFuZU1hdGVyaWFsLFxuICAgICAgenhQbGFuZU1hdGVyaWFsLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogQGludGVybmFsXG4gICAqIFVwZGF0ZXMgdGhlIGdpem1vJ3MgdHJhbnNmb3JtLCBzY2FsZSwgYW5kIHBvc2l0aW9uIGJhc2VkIG9uIHRoZSB0YXJnZXQgZW50aXR5XG4gICAqIENhbGxlZCBlYWNoIGZyYW1lIHRvIG1haW50YWluIHByb3BlciBnaXptbyBwb3NpdGlvbmluZyBhbmQgc2NhbGluZyBiZWhhdmlvclxuICAgKi9cbiAgX3VwZGF0ZSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5fX3RvcEVudGl0eSA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHNnID0gdGhpcy5fX3RhcmdldC5nZXRTY2VuZUdyYXBoKCkhO1xuICAgIGNvbnN0IGFhYmIgPSBzZy53b3JsZE1lcmdlZEFBQkJXaXRoU2tlbGV0YWw7XG4gICAgLy8gR2l6bW8gZW50aXRpZXMgYXJlIGF0dGFjaGVkIHdpdGggdG9NYWtlV29ybGRNYXRyaXhUaGVTYW1lQXNMb2NhbE1hdHJpeCA9IHRydWUsXG4gICAgLy8gc28gbG9jYWwgdmFsdWVzIGFyZSB3b3JsZCB2YWx1ZXMgaGVyZS5cbiAgICBjb25zdCB3b3JsZFBvc2l0aW9uID0gYWFiYi5pc1ZhbmlsbGEoKSA/IHNnLnBvc2l0aW9uIDogYWFiYi5jZW50ZXJQb2ludDtcbiAgICBjb25zdCB0cmFuc2Zvcm0gPSB0aGlzLl9fdG9wRW50aXR5LmdldFRyYW5zZm9ybSgpITtcbiAgICB0cmFuc2Zvcm0ubG9jYWxQb3NpdGlvbiA9IHdvcmxkUG9zaXRpb247XG5cbiAgICAvLyBLZWVwIHRoZSBnaXptbyBhdCBhIGNvbnN0YW50IHNpemUgb24gc2NyZWVuIHJlZ2FyZGxlc3Mgb2YgdGhlIHRhcmdldCBzaXplLlxuICAgIGNvbnN0IHNjYWxlID0gR2l6bW8uX19jYWxjU2NyZWVuU3BhY2VTY2FsZSh0aGlzLl9fZW5naW5lLCB3b3JsZFBvc2l0aW9uLCBTY2FsZUdpem1vLl9fc2NyZWVuU3BhY2VSYXRpbyk7XG4gICAgdHJhbnNmb3JtLmxvY2FsU2NhbGUgPSBWZWN0b3IzLmZyb21Db3B5MyhzY2FsZSwgc2NhbGUsIHNjYWxlKTtcbiAgICAvLyBSZWZsZWN0IHRoZSBuZXcgc2NhbGUgaW4gdGhlIHNhbWUgZnJhbWUuIFRoZSBSZW5kZXIgc3RhZ2UgdXBsb2FkcyB0aGUgaW5zdGFuY2UgZGF0YVxuICAgIC8vIGJlZm9yZSB0aGUgbWF0cmljZXMgd291bGQgYmUgcmVjYWxjdWxhdGVkIGxhemlseSwgc28gbWF0ZXJpYWxpemUgdGhlbSBub3cuXG4gICAgdGhpcy5fX3VwZGF0ZVdvcmxkTWF0cmljZXNPZlN1YnRyZWUoKTtcblxuICAgIGlmICh0aGlzLl9faXNQb2ludGVyRG93bikge1xuICAgICAgaWYgKFNjYWxlR2l6bW8uX19sYXRlc3RUYXJnZXRFbnRpdHkgPT09IHRoaXMuX190YXJnZXQpIHtcbiAgICAgICAgdGhpcy5fX3RhcmdldC5nZXRUcmFuc2Zvcm0oKS5sb2NhbFNjYWxlID0gdGhpcy5fX2RlbHRhUG9pbnQ7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gUHJpdmF0ZSBTdGF0aWMgTWVtYmVyc1xuICAvLy9cbiAgLy8vXG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIHByaW1pdGl2ZSBmb3IgbGluZS1iYXNlZCBnaXptbyB2aXN1YWxpemF0aW9uXG4gICAqIEByZXR1cm5zIEEgcHJpbWl0aXZlIGNvbnRhaW5pbmcgcG9zaXRpb24gYW5kIGNvbG9yIGRhdGEgZm9yIGF4aXMgbGluZXNcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2VuZXJhdGVQcmltaXRpdmUoZW5naW5lOiBFbmdpbmUpOiBQcmltaXRpdmUge1xuICAgIGNvbnN0IHBvc2l0aW9ucyA9IG5ldyBGbG9hdDMyQXJyYXkoW1xuICAgICAgLy8gWCBheGlzXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICB0aGlzLl9fbGVuZ3RoLFxuICAgICAgMCxcbiAgICAgIDAsXG5cbiAgICAgIC8vIFkgYXhpc1xuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIHRoaXMuX19sZW5ndGgsXG4gICAgICAwLFxuXG4gICAgICAvLyBaIGF4aXNcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgdGhpcy5fX2xlbmd0aCxcbiAgICBdKTtcblxuICAgIGNvbnN0IGNvbG9yID0gbmV3IEZsb2F0MzJBcnJheShbXG4gICAgICAvLyBYIGF4aXMgYXMgUmVkXG4gICAgICAxLCAwLCAwLCAxLCAwLCAwLFxuXG4gICAgICAvLyBZIGF4aXMgYXMgR3JlZW5cbiAgICAgIDAsIDEsIDAsIDAsIDEsIDAsXG5cbiAgICAgIC8vIFogYXhpcyBhcyBCbHVlXG4gICAgICAwLCAwLCAxLCAwLCAwLCAxLFxuICAgIF0pO1xuXG4gICAgY29uc3QgcHJpbWl0aXZlID0gUHJpbWl0aXZlLmNyZWF0ZVByaW1pdGl2ZShlbmdpbmUsIHtcbiAgICAgIGF0dHJpYnV0ZVNlbWFudGljczogW1ZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVosIFZlcnRleEF0dHJpYnV0ZS5Db2xvcjAuWFlaXSxcbiAgICAgIGF0dHJpYnV0ZXM6IFtwb3NpdGlvbnMsIGNvbG9yXSxcbiAgICAgIHByaW1pdGl2ZU1vZGU6IFByaW1pdGl2ZU1vZGUuTGluZXMsXG4gICAgfSk7XG5cbiAgICByZXR1cm4gcHJpbWl0aXZlO1xuICB9XG5cbiAgLyoqXG4gICAqIEhhbmRsZXMgcG9pbnRlciBkb3duIGV2ZW50cyBmb3IgaW5pdGlhdGluZyBzY2FsaW5nIG9wZXJhdGlvbnNcbiAgICogQHBhcmFtIGV2dCAtIFRoZSBwb2ludGVyIGV2ZW50IGNvbnRhaW5pbmcgaW5wdXQgaW5mb3JtYXRpb25cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19vblBvaW50ZXJEb3duKGV2dDogUG9pbnRlckV2ZW50KSB7XG4gICAgdGhpcy5fX2lzUG9pbnRlckRvd24gPSB0cnVlO1xuICAgIFNjYWxlR2l6bW8uX19hY3RpdmVBeGlzID0gJ25vbmUnO1xuICAgIFNjYWxlR2l6bW8uX19vcmlnaW5hbFggPSBldnQuY2xpZW50WDtcbiAgICBTY2FsZUdpem1vLl9fb3JpZ2luYWxZID0gZXZ0LmNsaWVudFk7XG5cbiAgICBjb25zdCB3b3JsZE1hdHJpeCA9IHRoaXMuX190YXJnZXQuZ2V0U2NlbmVHcmFwaCgpLm1hdHJpeC5nZXRSb3RhdGUoKTtcbiAgICBjb25zdCBzY2FsZVZlYyA9IFZlY3RvcjMub25lKCk7XG4gICAgbGV0IHJvdE1hdCA9IE1hdHJpeDMzLmZyb21Db3B5OVJvd01ham9yKFxuICAgICAgc2NhbGVWZWMueCAqIHdvcmxkTWF0cml4Lm0wMCxcbiAgICAgIHNjYWxlVmVjLnggKiB3b3JsZE1hdHJpeC5tMDEsXG4gICAgICBzY2FsZVZlYy54ICogd29ybGRNYXRyaXgubTAyLFxuICAgICAgc2NhbGVWZWMueSAqIHdvcmxkTWF0cml4Lm0xMCxcbiAgICAgIHNjYWxlVmVjLnkgKiB3b3JsZE1hdHJpeC5tMTEsXG4gICAgICBzY2FsZVZlYy55ICogd29ybGRNYXRyaXgubTEyLFxuICAgICAgc2NhbGVWZWMueiAqIHdvcmxkTWF0cml4Lm0yMCxcbiAgICAgIHNjYWxlVmVjLnogKiB3b3JsZE1hdHJpeC5tMjEsXG4gICAgICBzY2FsZVZlYy56ICogd29ybGRNYXRyaXgubTIyXG4gICAgKTtcblxuICAgIGlmIChTY2FsZUdpem1vLl9fc3BhY2UgPT09ICdsb2NhbCcpIHtcbiAgICAgIHJvdE1hdCA9IE1hdHJpeDMzLnRyYW5zcG9zZShyb3RNYXQpIGFzIE1hdHJpeDMzO1xuICAgIH0gZWxzZSBpZiAoU2NhbGVHaXptby5fX3NwYWNlID09PSAnd29ybGQnKSB7XG4gICAgICByb3RNYXQgPSBNdXRhYmxlTWF0cml4MzMuaWRlbnRpdHkoKTtcbiAgICB9XG5cbiAgICBjb25zdCB7IHhSZXN1bHQsIHlSZXN1bHQsIHpSZXN1bHQgfSA9IFNjYWxlR2l6bW8uY2FzdFJheSh0aGlzLl9fZW5naW5lLCBldnQpO1xuICAgIGxldCBheGlzUGlja2VkID0gZmFsc2U7XG4gICAgaWYgKHhSZXN1bHQucmVzdWx0KSB7XG4gICAgICBhc3NlcnRFeGlzdCh4UmVzdWx0LmRhdGEpO1xuICAgICAgdGhpcy5fX3BpY2tTdGF0ZWRQb2ludCA9IHJvdE1hdC5tdWx0aXBseVZlY3Rvcih4UmVzdWx0LmRhdGEucG9zaXRpb24uY2xvbmUoKSk7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5kZWJ1ZyhgRG93bjoke3RoaXMuX19waWNrU3RhdGVkUG9pbnQudG9TdHJpbmdBcHByb3hpbWF0ZWx5KCl9YCk7XG4gICAgICBTY2FsZUdpem1vLl9fYWN0aXZlQXhpcyA9ICd4JztcbiAgICAgIGF4aXNQaWNrZWQgPSB0cnVlO1xuICAgIH1cbiAgICBpZiAoeVJlc3VsdC5yZXN1bHQpIHtcbiAgICAgIGFzc2VydEV4aXN0KHlSZXN1bHQuZGF0YSk7XG4gICAgICB0aGlzLl9fcGlja1N0YXRlZFBvaW50ID0gcm90TWF0Lm11bHRpcGx5VmVjdG9yKHlSZXN1bHQuZGF0YS5wb3NpdGlvbi5jbG9uZSgpKTtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmRlYnVnKGBEb3duOiR7dGhpcy5fX3BpY2tTdGF0ZWRQb2ludC50b1N0cmluZ0FwcHJveGltYXRlbHkoKX1gKTtcbiAgICAgIFNjYWxlR2l6bW8uX19hY3RpdmVBeGlzID0gJ3knO1xuICAgICAgYXhpc1BpY2tlZCA9IHRydWU7XG4gICAgfVxuICAgIGlmICh6UmVzdWx0LnJlc3VsdCkge1xuICAgICAgYXNzZXJ0RXhpc3QoelJlc3VsdC5kYXRhKTtcbiAgICAgIHRoaXMuX19waWNrU3RhdGVkUG9pbnQgPSByb3RNYXQubXVsdGlwbHlWZWN0b3IoelJlc3VsdC5kYXRhLnBvc2l0aW9uLmNsb25lKCkpO1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZGVidWcoYERvd246JHt0aGlzLl9fcGlja1N0YXRlZFBvaW50LnRvU3RyaW5nQXBwcm94aW1hdGVseSgpfWApO1xuICAgICAgU2NhbGVHaXptby5fX2FjdGl2ZUF4aXMgPSAneic7XG4gICAgICBheGlzUGlja2VkID0gdHJ1ZTtcbiAgICB9XG5cbiAgICBpZiAoU2NhbGVHaXptby5fX2FjdGl2ZUF4aXMgPT09ICdub25lJyB8fCBheGlzUGlja2VkID09PSBmYWxzZSkge1xuICAgICAgdGhpcy5fX2lzUG9pbnRlckRvd24gPSBmYWxzZTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBPbmx5IHByZXZlbnQgZGVmYXVsdCBhZnRlciBjb25maXJtaW5nIGFuIGF4aXMgd2FzIHBpY2tlZFxuICAgIC8vIFRoaXMgYWxsb3dzIGNhbWVyYSBjb250cm9sbGVyIHRvIGhhbmRsZSBldmVudHMgd2hlbiBnaXptbyBpcyBub3QgYmVpbmcgdXNlZFxuICAgIGV2dC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIHRoaXMuX19kaXNhYmxlQ2FtZXJhQ29udHJvbGxlcigpO1xuXG4gICAgaWYgKFNjYWxlR2l6bW8uX19sYXRlc3RUYXJnZXRFbnRpdHkgPT09IHRoaXMuX190YXJnZXQpIHtcbiAgICAgIHRoaXMuX190YXJnZXRTY2FsZUJhY2t1cCA9IHRoaXMuX190YXJnZXQuZ2V0VHJhbnNmb3JtKCkubG9jYWxTY2FsZTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlcyBwb2ludGVyIG1vdmUgZXZlbnRzIGZvciBwZXJmb3JtaW5nIHJlYWwtdGltZSBzY2FsaW5nXG4gICAqIEBwYXJhbSBldnQgLSBUaGUgcG9pbnRlciBldmVudCBjb250YWluaW5nIGN1cnJlbnQgcG9pbnRlciBwb3NpdGlvblxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX29uUG9pbnRlck1vdmUoZXZ0OiBQb2ludGVyRXZlbnQpIHtcbiAgICBldnQucHJldmVudERlZmF1bHQoKTtcbiAgICBpZiAoSXMuZmFsc2UodGhpcy5fX2lzUG9pbnRlckRvd24pKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgcmVzb3VyY2VzID0gU2NhbGVHaXptby5fX2dldFJlc291cmNlcyh0aGlzLl9fZW5naW5lKTtcbiAgICBpZiAoIXJlc291cmNlcykge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHJlY3QgPSAoZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudCkuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgY29uc3Qgd2lkdGggPSAoZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudCkuY2xpZW50V2lkdGg7XG4gICAgY29uc3QgaGVpZ2h0ID0gKGV2dC50YXJnZXQgYXMgSFRNTEVsZW1lbnQpLmNsaWVudEhlaWdodDtcbiAgICBjb25zdCB4ID0gZXZ0LmNsaWVudFggLSByZWN0LmxlZnQ7XG4gICAgY29uc3QgeSA9IHJlY3QuaGVpZ2h0IC0gKGV2dC5jbGllbnRZIC0gcmVjdC50b3ApO1xuICAgIGNvbnN0IHZpZXdwb3J0ID0gVmVjdG9yNC5mcm9tQ29weTQoMCwgMCwgd2lkdGgsIGhlaWdodCkgYXMgVmVjdG9yNDtcbiAgICBjb25zdCBhY3RpdmVDYW1lcmEgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFxuICAgICAgQ2FtZXJhQ29tcG9uZW50LFxuICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQodGhpcy5fX2VuZ2luZSlcbiAgICApIGFzIENhbWVyYUNvbXBvbmVudCB8IHVuZGVmaW5lZDtcblxuICAgIGNvbnN0IHdvcmxkTWF0cml4ID0gdGhpcy5fX3RhcmdldC5nZXRTY2VuZUdyYXBoKCkubWF0cml4LmdldFJvdGF0ZSgpO1xuICAgIGNvbnN0IHNjYWxlVmVjID0gVmVjdG9yMy5vbmUoKTtcbiAgICBsZXQgcm90TWF0ID0gTWF0cml4MzMuZnJvbUNvcHk5Um93TWFqb3IoXG4gICAgICBzY2FsZVZlYy54ICogd29ybGRNYXRyaXgubTAwLFxuICAgICAgc2NhbGVWZWMueCAqIHdvcmxkTWF0cml4Lm0wMSxcbiAgICAgIHNjYWxlVmVjLnggKiB3b3JsZE1hdHJpeC5tMDIsXG4gICAgICBzY2FsZVZlYy55ICogd29ybGRNYXRyaXgubTEwLFxuICAgICAgc2NhbGVWZWMueSAqIHdvcmxkTWF0cml4Lm0xMSxcbiAgICAgIHNjYWxlVmVjLnkgKiB3b3JsZE1hdHJpeC5tMTIsXG4gICAgICBzY2FsZVZlYy56ICogd29ybGRNYXRyaXgubTIwLFxuICAgICAgc2NhbGVWZWMueiAqIHdvcmxkTWF0cml4Lm0yMSxcbiAgICAgIHNjYWxlVmVjLnogKiB3b3JsZE1hdHJpeC5tMjJcbiAgICApO1xuICAgIGlmIChTY2FsZUdpem1vLl9fc3BhY2UgPT09ICdsb2NhbCcpIHtcbiAgICAgIHJvdE1hdCA9IE1hdHJpeDMzLnRyYW5zcG9zZShyb3RNYXQpIGFzIE1hdHJpeDMzO1xuICAgIH0gZWxzZSBpZiAoU2NhbGVHaXptby5fX3NwYWNlID09PSAnd29ybGQnKSB7XG4gICAgICByb3RNYXQgPSBNdXRhYmxlTWF0cml4MzMuaWRlbnRpdHkoKTtcbiAgICB9XG4gICAgbGV0IHBpY2tJbk1vdmluZ1BvaW50OiBWZWN0b3IzID0gdGhpcy5fX3BpY2tTdGF0ZWRQb2ludC5jbG9uZSgpO1xuICAgIGlmIChTY2FsZUdpem1vLl9fYWN0aXZlQXhpcyA9PT0gJ3gnKSB7XG4gICAgICBjb25zdCB4UmVzdWx0ID0gcmVzb3VyY2VzLnh5UGxhbmVFbnRpdHkuZ2V0TWVzaCgpLmNhc3RSYXlGcm9tU2NyZWVuSW5Xb3JsZCh4LCB5LCBhY3RpdmVDYW1lcmEhLCB2aWV3cG9ydCwgMC4wKTtcbiAgICAgIGlmICh4UmVzdWx0LnJlc3VsdCkge1xuICAgICAgICBhc3NlcnRFeGlzdCh4UmVzdWx0LmRhdGEpO1xuICAgICAgICBjb25zdCBwb3NpdGlvbiA9IHJvdE1hdC5tdWx0aXBseVZlY3Rvcih4UmVzdWx0LmRhdGEucG9zaXRpb24pO1xuICAgICAgICBwaWNrSW5Nb3ZpbmdQb2ludCA9IFZlY3RvcjMuZnJvbUNvcHkzKHBvc2l0aW9uLngsIHBpY2tJbk1vdmluZ1BvaW50LnksIHBpY2tJbk1vdmluZ1BvaW50LnopO1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC5kZWJ1ZyhgTW92ZToke3hSZXN1bHQuZGF0YS5wb3NpdGlvbi50b1N0cmluZ0FwcHJveGltYXRlbHkoKX1gKTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKFNjYWxlR2l6bW8uX19hY3RpdmVBeGlzID09PSAneScpIHtcbiAgICAgIGNvbnN0IHlSZXN1bHQgPSByZXNvdXJjZXMueHlQbGFuZUVudGl0eS5nZXRNZXNoKCkuY2FzdFJheUZyb21TY3JlZW5JbldvcmxkKHgsIHksIGFjdGl2ZUNhbWVyYSEsIHZpZXdwb3J0LCAwLjApO1xuICAgICAgaWYgKHlSZXN1bHQucmVzdWx0KSB7XG4gICAgICAgIGFzc2VydEV4aXN0KHlSZXN1bHQuZGF0YSk7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uID0gcm90TWF0Lm11bHRpcGx5VmVjdG9yKHlSZXN1bHQuZGF0YS5wb3NpdGlvbik7XG4gICAgICAgIHBpY2tJbk1vdmluZ1BvaW50ID0gVmVjdG9yMy5mcm9tQ29weTMocGlja0luTW92aW5nUG9pbnQueCwgcG9zaXRpb24ueSwgcGlja0luTW92aW5nUG9pbnQueik7XG4gICAgICAgIExvZ2dlci5kZWZhdWx0LmRlYnVnKGBNb3ZlOiR7eVJlc3VsdC5kYXRhLnBvc2l0aW9uLnRvU3RyaW5nQXBwcm94aW1hdGVseSgpfWApO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoU2NhbGVHaXptby5fX2FjdGl2ZUF4aXMgPT09ICd6Jykge1xuICAgICAgY29uc3QgelJlc3VsdCA9IHJlc291cmNlcy55elBsYW5lRW50aXR5LmdldE1lc2goKS5jYXN0UmF5RnJvbVNjcmVlbkluV29ybGQoeCwgeSwgYWN0aXZlQ2FtZXJhISwgdmlld3BvcnQsIDAuMCk7XG4gICAgICBpZiAoelJlc3VsdC5yZXN1bHQpIHtcbiAgICAgICAgYXNzZXJ0RXhpc3QoelJlc3VsdC5kYXRhKTtcbiAgICAgICAgY29uc3QgcG9zaXRpb24gPSByb3RNYXQubXVsdGlwbHlWZWN0b3IoelJlc3VsdC5kYXRhLnBvc2l0aW9uKTtcbiAgICAgICAgcGlja0luTW92aW5nUG9pbnQgPSBWZWN0b3IzLmZyb21Db3B5MyhwaWNrSW5Nb3ZpbmdQb2ludC54LCBwaWNrSW5Nb3ZpbmdQb2ludC55LCBwb3NpdGlvbi56KTtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZGVidWcoYE1vdmU6JHt6UmVzdWx0LmRhdGEucG9zaXRpb24udG9TdHJpbmdBcHByb3hpbWF0ZWx5KCl9YCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3Qgc2cgPSB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKSE7XG4gICAgY29uc3QgYWFiYiA9IHNnLndvcmxkTWVyZ2VkQUFCQldpdGhTa2VsZXRhbDtcbiAgICBjb25zdCBkZWx0YVZlY3RvcjMgPSBWZWN0b3IzLm11bHRpcGx5VG8oXG4gICAgICBWZWN0b3IzLnN1YnRyYWN0VG8ocGlja0luTW92aW5nUG9pbnQsIHRoaXMuX19waWNrU3RhdGVkUG9pbnQsIFNjYWxlR2l6bW8uX190bXBWZWN0b3IzXzApLFxuICAgICAgMSAvIGFhYmIubGVuZ3RoQ2VudGVyVG9Db3JuZXIsXG4gICAgICBTY2FsZUdpem1vLl9fdG1wVmVjdG9yM18xXG4gICAgKTtcblxuICAgIExvZ2dlci5kZWZhdWx0LmRlYnVnKGAke3RoaXMuX190YXJnZXQudW5pcXVlTmFtZX06ICR7ZGVsdGFWZWN0b3IzLnRvU3RyaW5nQXBwcm94aW1hdGVseSgpfWApO1xuXG4gICAgaWYgKFNjYWxlR2l6bW8uX19zcGFjZSA9PT0gJ2xvY2FsJykge1xuICAgICAgdGhpcy5fX2RlbHRhUG9pbnQgPSBTY2FsZUdpem1vLl9fdG1wVmVjdG9yM18yLnNldENvbXBvbmVudHMoXG4gICAgICAgIE1hdGgubWF4KHRoaXMuX190YXJnZXRTY2FsZUJhY2t1cC54ICsgZGVsdGFWZWN0b3IzLngsIDAuMDEpLFxuICAgICAgICBNYXRoLm1heCh0aGlzLl9fdGFyZ2V0U2NhbGVCYWNrdXAueSArIGRlbHRhVmVjdG9yMy55LCAwLjAxKSxcbiAgICAgICAgTWF0aC5tYXgodGhpcy5fX3RhcmdldFNjYWxlQmFja3VwLnogKyBkZWx0YVZlY3RvcjMueiwgMC4wMSlcbiAgICAgICk7XG4gICAgfSBlbHNlIGlmIChTY2FsZUdpem1vLl9fc3BhY2UgPT09ICd3b3JsZCcpIHtcbiAgICAgIGNvbnN0IHdvcmxkUXVhdGVybmlvbiA9IHRoaXMuX190YXJnZXQuZ2V0U2NlbmVHcmFwaCgpLmdldFF1YXRlcm5pb25SZWN1cnNpdmVseVRvKFNjYWxlR2l6bW8uX190bXBRdWF0ZXJuaW9uXzApO1xuICAgICAgY29uc3Qgd29ybGRSb3RhdGlvbiA9IE1hdHJpeDMzLmZyb21Db3B5UXVhdGVybmlvbih3b3JsZFF1YXRlcm5pb24pO1xuICAgICAgY29uc3QgaW52ZXJzZVdvcmxkUm90YXRpb24gPSBNYXRyaXgzMy50cmFuc3Bvc2Uod29ybGRSb3RhdGlvbikgYXMgTWF0cml4MzM7XG4gICAgICBjb25zdCBkZWx0YUxvY2FsID0gaW52ZXJzZVdvcmxkUm90YXRpb24ubXVsdGlwbHlWZWN0b3JUbyhkZWx0YVZlY3RvcjMsIFNjYWxlR2l6bW8uX190bXBWZWN0b3IzXzIpO1xuICAgICAgdGhpcy5fX2RlbHRhUG9pbnQgPSBTY2FsZUdpem1vLl9fdG1wVmVjdG9yM18zLnNldENvbXBvbmVudHMoXG4gICAgICAgIE1hdGgubWF4KHRoaXMuX190YXJnZXRTY2FsZUJhY2t1cC54ICsgZGVsdGFMb2NhbC54LCAwLjAxKSxcbiAgICAgICAgTWF0aC5tYXgodGhpcy5fX3RhcmdldFNjYWxlQmFja3VwLnkgKyBkZWx0YUxvY2FsLnksIDAuMDEpLFxuICAgICAgICBNYXRoLm1heCh0aGlzLl9fdGFyZ2V0U2NhbGVCYWNrdXAueiArIGRlbHRhTG9jYWwueiwgMC4wMSlcbiAgICAgICk7XG4gICAgfVxuXG4gICAgdGhpcy5fdXBkYXRlKCk7XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlcyBwb2ludGVyIHVwIGV2ZW50cyBmb3IgZmluYWxpemluZyBzY2FsaW5nIG9wZXJhdGlvbnNcbiAgICogQHBhcmFtIGV2dCAtIFRoZSBwb2ludGVyIGV2ZW50IGluZGljYXRpbmcgdGhlIGVuZCBvZiBpbnRlcmFjdGlvblxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX29uUG9pbnRlclVwKGV2dDogUG9pbnRlckV2ZW50KSB7XG4gICAgZXZ0LnByZXZlbnREZWZhdWx0KCk7XG4gICAgdGhpcy5fX2lzUG9pbnRlckRvd24gPSBmYWxzZTtcbiAgICBTY2FsZUdpem1vLl9fYWN0aXZlQXhpcyA9ICdub25lJztcbiAgICB0aGlzLl9fZW5hYmxlQ2FtZXJhQ29udHJvbGxlcklmTmVlZGVkKCk7XG5cbiAgICBpZiAoU2NhbGVHaXptby5fX2xhdGVzdFRhcmdldEVudGl0eSA9PT0gdGhpcy5fX3RhcmdldCkge1xuICAgICAgdGhpcy5fX3RhcmdldFNjYWxlQmFja3VwID0gdGhpcy5fX3RhcmdldC5nZXRUcmFuc2Zvcm0oKS5sb2NhbFNjYWxlO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19kaXNhYmxlQ2FtZXJhQ29udHJvbGxlcigpIHtcbiAgICBpZiAodGhpcy5fX2lzQ2FtZXJhQ29udHJvbGxlckRpc2FibGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIElucHV0TWFuYWdlci5kaXNhYmxlQ2FtZXJhQ29udHJvbGxlcigpO1xuICAgIHRoaXMuX19pc0NhbWVyYUNvbnRyb2xsZXJEaXNhYmxlZCA9IHRydWU7XG4gIH1cblxuICBwcml2YXRlIF9fZW5hYmxlQ2FtZXJhQ29udHJvbGxlcklmTmVlZGVkKCkge1xuICAgIGlmICghdGhpcy5fX2lzQ2FtZXJhQ29udHJvbGxlckRpc2FibGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIElucHV0TWFuYWdlci5lbmFibGVDYW1lcmFDb250cm9sbGVyKCk7XG4gICAgdGhpcy5fX2lzQ2FtZXJhQ29udHJvbGxlckRpc2FibGVkID0gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybXMgcmF5IGNhc3RpbmcgYWdhaW5zdCB0aGUgZW50aXJlIGdpem1vIGdyb3VwIGVudGl0eVxuICAgKiBAcGFyYW0gZXZ0IC0gVGhlIHBvaW50ZXIgZXZlbnQgY29udGFpbmluZyBzY3JlZW4gY29vcmRpbmF0ZXNcbiAgICogQHJldHVybnMgUmF5IGNhc3RpbmcgcmVzdWx0IGZvciB0aGUgZ3JvdXAgZW50aXR5XG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBjYXN0UmF5MihlbmdpbmU6IEVuZ2luZSwgZXZ0OiBQb2ludGVyRXZlbnQpIHtcbiAgICBjb25zdCByZXNvdXJjZXMgPSBTY2FsZUdpem1vLl9fZ2V0UmVzb3VyY2VzKGVuZ2luZSk7XG4gICAgaWYgKCFyZXNvdXJjZXMpIHtcbiAgICAgIHJldHVybiB7IHJlc3VsdDogZmFsc2UgfTtcbiAgICB9XG4gICAgY29uc3QgcmVjdCA9IChldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCB3aWR0aCA9IChldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5jbGllbnRXaWR0aDtcbiAgICBjb25zdCBoZWlnaHQgPSAoZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudCkuY2xpZW50SGVpZ2h0O1xuICAgIGNvbnN0IHggPSBldnQuY2xpZW50WCAtIHJlY3QubGVmdDtcbiAgICBjb25zdCB5ID0gcmVjdC5oZWlnaHQgLSAoZXZ0LmNsaWVudFkgLSByZWN0LnRvcCk7XG4gICAgY29uc3Qgdmlld3BvcnQgPSBWZWN0b3I0LmZyb21Db3B5NCgwLCAwLCB3aWR0aCwgaGVpZ2h0KSBhcyBWZWN0b3I0O1xuICAgIGNvbnN0IGFjdGl2ZUNhbWVyYSA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChDYW1lcmFDb21wb25lbnQsIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KGVuZ2luZSkpIGFzXG4gICAgICB8IENhbWVyYUNvbXBvbmVudFxuICAgICAgfCB1bmRlZmluZWQ7XG4gICAgY29uc3QgcmVzdWx0ID0gcmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFNjZW5lR3JhcGgoKS5jYXN0UmF5RnJvbVNjcmVlbih4LCB5LCBhY3RpdmVDYW1lcmEhLCB2aWV3cG9ydCwgMC4wLCBbXSk7XG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyByYXkgY2FzdGluZyBhZ2FpbnN0IGluZGl2aWR1YWwgYXhpcyBlbnRpdGllcyB0byBkZXRlcm1pbmUgaW50ZXJhY3Rpb25cbiAgICogQHBhcmFtIGV2dCAtIFRoZSBwb2ludGVyIGV2ZW50IGNvbnRhaW5pbmcgc2NyZWVuIGNvb3JkaW5hdGVzXG4gICAqIEByZXR1cm5zIE9iamVjdCBjb250YWluaW5nIHJheSBjYXN0aW5nIHJlc3VsdHMgZm9yIFgsIFksIGFuZCBaIGF4ZXNcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIGNhc3RSYXkoZW5naW5lOiBFbmdpbmUsIGV2dDogUG9pbnRlckV2ZW50KSB7XG4gICAgY29uc3QgcmVzb3VyY2VzID0gU2NhbGVHaXptby5fX2dldFJlc291cmNlcyhlbmdpbmUpO1xuICAgIGNvbnN0IGVtcHR5UmVzdWx0ID0geyByZXN1bHQ6IGZhbHNlIGFzIGNvbnN0IH07XG4gICAgaWYgKCFyZXNvdXJjZXMpIHtcbiAgICAgIHJldHVybiB7IHhSZXN1bHQ6IGVtcHR5UmVzdWx0LCB5UmVzdWx0OiBlbXB0eVJlc3VsdCwgelJlc3VsdDogZW1wdHlSZXN1bHQgfTtcbiAgICB9XG4gICAgY29uc3QgcmVjdCA9IChldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCB3aWR0aCA9IChldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5jbGllbnRXaWR0aDtcbiAgICBjb25zdCBoZWlnaHQgPSAoZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudCkuY2xpZW50SGVpZ2h0O1xuICAgIGNvbnN0IHggPSBldnQuY2xpZW50WCAtIHJlY3QubGVmdDtcbiAgICBjb25zdCB5ID0gcmVjdC5oZWlnaHQgLSAoZXZ0LmNsaWVudFkgLSByZWN0LnRvcCk7XG4gICAgY29uc3Qgdmlld3BvcnQgPSBWZWN0b3I0LmZyb21Db3B5NCgwLCAwLCB3aWR0aCwgaGVpZ2h0KSBhcyBWZWN0b3I0O1xuICAgIGNvbnN0IGFjdGl2ZUNhbWVyYSA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChDYW1lcmFDb21wb25lbnQsIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KGVuZ2luZSkpIGFzXG4gICAgICB8IENhbWVyYUNvbXBvbmVudFxuICAgICAgfCB1bmRlZmluZWQ7XG4gICAgY29uc3QgeFJlc3VsdCA9IHJlc291cmNlcy54Q3ViZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkuY2FzdFJheUZyb21TY3JlZW4oeCwgeSwgYWN0aXZlQ2FtZXJhISwgdmlld3BvcnQsIDAuMCk7XG4gICAgY29uc3QgeVJlc3VsdCA9IHJlc291cmNlcy55Q3ViZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkuY2FzdFJheUZyb21TY3JlZW4oeCwgeSwgYWN0aXZlQ2FtZXJhISwgdmlld3BvcnQsIDAuMCk7XG4gICAgY29uc3QgelJlc3VsdCA9IHJlc291cmNlcy56Q3ViZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkuY2FzdFJheUZyb21TY3JlZW4oeCwgeSwgYWN0aXZlQ2FtZXJhISwgdmlld3BvcnQsIDAuMCk7XG4gICAgcmV0dXJuIHsgeFJlc3VsdCwgeVJlc3VsdCwgelJlc3VsdCB9O1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIHRoZSBnaXptbyBhbmQgY2xlYW5zIHVwIGFzc29jaWF0ZWQgcmVzb3VyY2VzXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2Rlc3Ryb3koKTogdm9pZCB7XG4gICAgdGhpcy5fX2Rlc3Ryb3lUb3BFbnRpdHkoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbnMgdXAgYWxsIHN0YXRpYyByZXNvdXJjZXMgZm9yIGEgc3BlY2lmaWMgRW5naW5lLlxuICAgKiBUaGlzIHJlbW92ZXMgdGhlIHJlc291cmNlcyBhc3NvY2lhdGVkIHdpdGggdGhlIGVuZ2luZSBmcm9tIHRoZSBtYXAuXG4gICAqIEBpbnRlcm5hbCBDYWxsZWQgZnJvbSBFbmdpbmUuZGVzdHJveSgpXG4gICAqL1xuICBzdGF0aWMgX2NsZWFudXBGb3JFbmdpbmUoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICBTY2FsZUdpem1vLl9fcmVzb3VyY2VzTWFwLmRlbGV0ZShlbmdpbmUub2JqZWN0VUlEKTtcbiAgICBTY2FsZUdpem1vLl9fYWN0aXZlQXhpcyA9ICdub25lJztcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMseUJBQXlCO0FBQ2xDLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsWUFBWTtBQUNyQixTQUFTLGlCQUFpQjtBQUMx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VSxZQUFZLGNBQWMsRUFBRSxrQkFBa0IsR0FBRyxHQUFHLGNBQWUsVUFBVSxDQUFHO0FBQzFHLFdBQU8sRUFBRSxTQUFTLFNBQVMsUUFBUTtBQUFBLEVBQ3JDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLFdBQWlCO0FBQ2YsU0FBSzBCLEdBQW1CO0FBQUEsRUFDMUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxPQUFPLGtCQUFrQixRQUFzQjtBQUM3QyxnQkFBV3pCLEdBQWUsT0FBTyxPQUFPLFNBQVM7QUFDakQsZ0JBQVdVLEtBQWU7QUFBQSxFQUM1QjtBQUNGO0FBQUE7QUEzeEJhLFlBRUlWLEtBQW1ELG9CQUFJLElBQUk7QUFGL0QsWUFJSWlCLElBQWM7QUFKbEIsWUFLSUMsSUFBYztBQUxsQixZQVdJUixLQUF5QztBQVg3QyxZQVlJRixLQUE2QjtBQVpqQyxZQWNJTixLQUFXO0FBQUE7QUFkZixZQWdCSUMsS0FBcUI7QUFBQTtBQWhCekIsWUFzQmFNLEtBQW9CLGtCQUFrQixTQUFTO0FBQUE7QUF0QjVELFlBd0JhVyxLQUFpQixlQUFlLEtBQUs7QUF4QmxELFlBeUJhQyxLQUFpQixlQUFlLEtBQUs7QUF6QmxELFlBMEJhQyxLQUFpQixlQUFlLEtBQUs7QUExQmxELFlBMkJhQyxLQUFpQixlQUFlLEtBQUs7QUEzQnhELElBQU0sYUFBTjsiLAogICJuYW1lcyI6IFsiX19waWNrU3RhdGVkUG9pbnQiLCAiX19kZWx0YVBvaW50IiwgIl9fdGFyZ2V0U2NhbGVCYWNrdXAiLCAiX19pc1BvaW50ZXJEb3duIiwgIl9faXNDYW1lcmFDb250cm9sbGVyRGlzYWJsZWQiLCAiX19vblBvaW50ZXJEb3duRnVuYyIsICJfX29uUG9pbnRlckRvd24iLCAiX19vblBvaW50ZXJNb3ZlRnVuYyIsICJfX29uUG9pbnRlck1vdmUiLCAiX19vblBvaW50ZXJVcEZ1bmMiLCAiX19vblBvaW50ZXJVcCIsICJfX2dldFJlc291cmNlcyIsICJfX3Jlc291cmNlc01hcCIsICJfX3RvcEVudGl0eSIsICJfX2xlbmd0aCIsICJfX3NjcmVlblNwYWNlUmF0aW8iLCAiX19lbmdpbmUiLCAiX19pc1Zpc2libGUiLCAiX19sYXRlc3RUYXJnZXRFbnRpdHkiLCAiX190YXJnZXQiLCAiX19zcGFjZSIsICJfX3RtcFF1YXRlcm5pb25fMCIsICJfX2FjdGl2ZUF4aXMiLCAiX19zZXRWaXNpYmxlIiwgIl9fdG9Ta2lwU2V0dXAiLCAiX19jcmVhdGVSZXNvdXJjZXMiLCAiX19jYWxjU2NyZWVuU3BhY2VTY2FsZSIsICJfX3VwZGF0ZVdvcmxkTWF0cmljZXNPZlN1YnRyZWUiLCAiX19nZW5lcmF0ZVByaW1pdGl2ZSIsICJfX29yaWdpbmFsWCIsICJfX29yaWdpbmFsWSIsICJfX2Rpc2FibGVDYW1lcmFDb250cm9sbGVyIiwgIl9fdG1wVmVjdG9yM18wIiwgIl9fdG1wVmVjdG9yM18xIiwgIl9fdG1wVmVjdG9yM18yIiwgIl9fdG1wVmVjdG9yM18zIiwgIl9fZW5hYmxlQ2FtZXJhQ29udHJvbGxlcklmTmVlZGVkIiwgIl9fZGVzdHJveVRvcEVudGl0eSJdCn0K
