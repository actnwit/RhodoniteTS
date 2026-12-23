// src/foundation/gizmos/TranslationGizmo.ts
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
import { MeshHelper } from "../helpers/MeshHelperObject.js";
import { createClassicUberMaterial } from "../helpers/materials/createClassicUberMaterial.js";
import { setParamByName } from "../materials/schema/defineMaterialType.js";
import { MathUtil } from "../math/MathUtil.js";
import { Matrix33 } from "../math/Matrix33.js";
import { Matrix44 } from "../math/Matrix44.js";
import { MutableMatrix33 } from "../math/MutableMatrix33.js";
import { MutableQuaternion } from "../math/MutableQuaternion.js";
import { MutableVector3 } from "../math/MutableVector3.js";
import { Quaternion } from "../math/Quaternion.js";
import { Vector3 } from "../math/Vector3.js";
import { Vector4 } from "../math/Vector4.js";
import { Is } from "../misc/Is.js";
import { Logger } from "../misc/Logger.js";
import { assertExist } from "../misc/MiscUtil.js";
import { getEvent, INPUT_HANDLING_STATE_GIZMO_TRANSLATION, InputManager } from "../system/InputManager.js";
import { Gizmo } from "./Gizmo.js";
var _TranslationGizmo = class _TranslationGizmo extends Gizmo {
  constructor() {
    super(...arguments);
    this.ho = Vector3.zero();
    this.jo = Vector3.zero();
    this.ro = Vector3.zero();
    this.dn = false;
    this.Ln = this.Mn.bind(this);
    this.Nn = this.On.bind(this);
    this.wn = this.Pn.bind(this);
    this.ln = false;
  }
  /**
   * Gets the resources for a specific engine, or undefined if not initialized.
   */
  static cn(engine) {
    return _TranslationGizmo.on.get(engine.objectUID);
  }
  ///
  ///
  /// Accessors
  ///
  ///
  /**
   * Indicates whether the gizmo has been properly set up and initialized.
   * @returns True if the gizmo is set up and ready to use, false otherwise
   */
  get isSetup() {
    if (this.jm != null) {
      return true;
    }
    return false;
  }
  /**
   * Sets the length/scale of the gizmo axes.
   * @param val - The length value for the gizmo axes
   * @deprecated The gizmo size is now derived from the camera so that it stays
   * constant in screen space. This value no longer affects the visual size.
   */
  set length(val) {
    _TranslationGizmo.Sm = val;
  }
  /**
   * Gets the current length/scale of the gizmo axes.
   * @returns The current length value of the gizmo axes
   * @deprecated The gizmo size is now derived from the camera so that it stays
   * constant in screen space. This value no longer affects the visual size.
   */
  get length() {
    return _TranslationGizmo.Sm;
  }
  /**
   * Sets the gizmo size as a fraction of the viewport height.
   * The unit axis length is projected to this fraction of the viewport height.
   * @param val - The ratio of the viewport height (for example, 0.12 for 12%)
   */
  set screenSpaceRatio(val) {
    _TranslationGizmo.Jm = val;
  }
  /**
   * Gets the gizmo size as a fraction of the viewport height.
   * @returns The ratio of the viewport height occupied by the gizmo's unit axis length
   */
  get screenSpaceRatio() {
    return _TranslationGizmo.Jm;
  }
  /**
   * Sets the visibility of the gizmo and manages input event registration.
   * When set to visible, registers pointer event handlers and adds the gizmo to the scene.
   * When set to invisible, unregisters events and resets gizmo state.
   * @param flg - True to show the gizmo, false to hide it
   */
  set isVisible(flg) {
    const resources = _TranslationGizmo.cn(this.c);
    if (!resources) {
      return;
    }
    if (this.qm === false && flg === true) {
      let eventTargetDom = window;
      if (Is.exist(this.c.config.eventTargetDom)) {
        eventTargetDom = this.c.config.eventTargetDom;
      }
      InputManager.register(INPUT_HANDLING_STATE_GIZMO_TRANSLATION, [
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
      this.rn = this.km;
      if (_TranslationGizmo.pn === "local") {
        const quaternion = _TranslationGizmo.vn;
        const parent = this.km.getSceneGraph().parent;
        if (Is.exist(parent)) {
          parent.getQuaternionRecursivelyTo(quaternion);
        } else {
          quaternion.identity();
        }
        resources.groupEntity.getTransform().localRotation = quaternion;
      } else if (_TranslationGizmo.pn === "world") {
        resources.groupEntity.getTransform().localRotation = _TranslationGizmo.vn.identity();
      }
    }
    if (this.qm === true && flg === false) {
      InputManager.unregister(INPUT_HANDLING_STATE_GIZMO_TRANSLATION);
      this.jo = this.km.getTransform().localPosition;
      this.ho = Vector3.zero();
      this.dn = false;
      this.ro = this.km.getTransform().localPosition;
      _TranslationGizmo.an = "none";
    }
    InputManager.setActive(INPUT_HANDLING_STATE_GIZMO_TRANSLATION, flg);
    this.rm(flg);
    resources.xyPlaneEntity.getSceneGraph().isVisible = false;
    resources.yzPlaneEntity.getSceneGraph().isVisible = false;
    resources.zxPlaneEntity.getSceneGraph().isVisible = false;
  }
  /**
   * Sets the coordinate space for gizmo operations.
   * @param space - Either 'local' for object-relative coordinates or 'world' for global coordinates
   */
  setSpace(space) {
    _TranslationGizmo.pn = space;
    if (this.qm) {
      this.isVisible = false;
      this.isVisible = true;
    }
  }
  /**
   * Gets the current visibility state of the gizmo.
   * @returns True if the gizmo is currently visible, false otherwise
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
   * Sets up the gizmo entities and geometry if not already initialized.
   * Creates the visual components (cubes for axes, planes for multi-axis movement)
   * and configures their materials, positioning, and hierarchy.
   * @internal
   */
  _setup() {
    if (this.lm()) {
      return;
    }
    this.jm = createGroupEntity(this.c);
    this.jm.tryToSetUniqueName(`TranslationGizmo_of_${this.km.uniqueName}`, true);
    this.jm.getSceneGraph().toMakeWorldMatrixTheSameAsLocalMatrix = true;
    this.km.getSceneGraph()._addGizmoChild(this.jm.getSceneGraph());
    let resources = _TranslationGizmo.cn(this.c);
    if (!resources) {
      resources = this.Qn();
      _TranslationGizmo.on.set(this.c.objectUID, resources);
    }
    this.jm.getSceneGraph().addChild(resources.groupEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.xCubeEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.yCubeEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.zCubeEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.xConeEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.yConeEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.zConeEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.xyPlaneEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.yzPlaneEntity.getSceneGraph());
    resources.groupEntity.getSceneGraph().addChild(resources.zxPlaneEntity.getSceneGraph());
    this.rn = this.km;
    this.setGizmoTag();
    this.jm.tryToSetTag({ tag: "Gizmo", value: "Translation" });
  }
  /**
   * Creates all resources needed for the gizmo.
   */
  Qn() {
    const coneRadius = 0.08;
    const coneHeight = 0.3;
    const coneSegments = 16;
    const xCubeEntity = createMeshEntity(this.c);
    xCubeEntity.tryToSetUniqueName("TranslationGizmo_xCube", true);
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
    yCubeEntity.tryToSetUniqueName("TranslationGizmo_yCube", true);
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
    zCubeEntity.tryToSetUniqueName("TranslationGizmo_zCube", true);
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
    const xConeEntity = MeshHelper.createCone(this.c, {
      radius: coneRadius,
      height: coneHeight,
      radialSegments: coneSegments,
      material: xCubeMaterial
    });
    xConeEntity.tryToSetUniqueName("TranslationGizmo_xCone", true);
    xConeEntity.getTransform().localPosition = Vector3.fromCopy3(1, 0, 0);
    xConeEntity.getTransform().localEulerAngles = Vector3.fromCopy3(0, 0, -MathUtil.degreeToRadian(90));
    const yConeEntity = MeshHelper.createCone(this.c, {
      radius: coneRadius,
      height: coneHeight,
      radialSegments: coneSegments,
      material: yCubeMaterial
    });
    yConeEntity.tryToSetUniqueName("TranslationGizmo_yCone", true);
    yConeEntity.getTransform().localPosition = Vector3.fromCopy3(0, 1, 0);
    const zConeEntity = MeshHelper.createCone(this.c, {
      radius: coneRadius,
      height: coneHeight,
      radialSegments: coneSegments,
      material: zCubeMaterial
    });
    zConeEntity.tryToSetUniqueName("TranslationGizmo_zCone", true);
    zConeEntity.getTransform().localPosition = Vector3.fromCopy3(0, 0, 1);
    zConeEntity.getTransform().localEulerAngles = Vector3.fromCopy3(MathUtil.degreeToRadian(90), 0, 0);
    const xyPlaneEntity = createMeshEntity(this.c);
    xyPlaneEntity.tryToSetUniqueName("TranslationGizmo_xyPlane", true);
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
    yzPlaneEntity.tryToSetUniqueName("TranslationGizmo_yzPlane", true);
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
    zxPlaneEntity.tryToSetUniqueName("TranslationGizmo_zxPlane", true);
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
      xCubeMaterial,
      yCubeMaterial,
      zCubeMaterial,
      xConeEntity,
      yConeEntity,
      zConeEntity,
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
   * Updates the gizmo's transform and visual state each frame.
   * Positions the gizmo at the target's location, scales it appropriately,
   * and applies any ongoing translation operations.
   * @internal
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
    const scale = Gizmo.tm(this.c, worldPosition, _TranslationGizmo.Jm);
    transform.localScale = Vector3.fromCopy3(scale, scale, scale);
    this.sm();
    if (this.dn) {
      if (this.rn === this.km) {
        this.km.getTransform().localPosition = this.jo;
      }
    }
  }
  ///
  ///
  /// Private Static Members
  ///
  ///
  /**
   * Generates a primitive for line-based gizmo visualization.
   * Creates geometry for X, Y, and Z axis lines with appropriate colors.
   * @returns A primitive containing the line geometry for the gizmo axes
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
   * Handles pointer down events for starting gizmo interaction.
   * Determines which axis was clicked, sets up the initial state for dragging,
   * and configures the coordinate space transformation matrices.
   * @param evt - The pointer event containing click information
   */
  Mn(evt) {
    this.dn = true;
    _TranslationGizmo.an = "none";
    _TranslationGizmo.S = evt.clientX;
    _TranslationGizmo.T = evt.clientY;
    const parent = this.km.getSceneGraph().parent;
    let worldMatrix = Matrix44.identity();
    if (Is.exist(parent)) {
      worldMatrix = parent.matrixInner.getRotate();
    }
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
    if (_TranslationGizmo.pn === "local") {
      rotMat = Matrix33.transpose(rotMat);
    } else if (_TranslationGizmo.pn === "world") {
      rotMat = MutableMatrix33.identity();
    }
    const { xResult, yResult, zResult } = _TranslationGizmo.castRay(this.c, evt);
    let axisPicked = false;
    if (xResult.result) {
      assertExist(xResult.data);
      this.ho = rotMat.multiplyVector(xResult.data.position.clone());
      Logger.default.debug(`Down:${this.ho.toStringApproximately()}`);
      _TranslationGizmo.an = "x";
      axisPicked = true;
    }
    if (yResult.result) {
      assertExist(yResult.data);
      this.ho = rotMat.multiplyVector(yResult.data.position.clone());
      Logger.default.debug(`Down:${this.ho.toStringApproximately()}`);
      _TranslationGizmo.an = "y";
      axisPicked = true;
    }
    if (zResult.result) {
      assertExist(zResult.data);
      this.ho = rotMat.multiplyVector(zResult.data.position.clone());
      Logger.default.debug(`Down:${this.ho.toStringApproximately()}`);
      _TranslationGizmo.an = "z";
      axisPicked = true;
    }
    if (_TranslationGizmo.an === "none" || axisPicked === false) {
      this.dn = false;
      return;
    }
    evt.preventDefault();
    this.Un();
    if (this.rn === this.km) {
      this.ro = this.km.getTransform().localPosition;
    }
  }
  /**
   * Handles pointer move events during gizmo interaction.
   * Calculates the translation delta based on mouse movement and the active axis,
   * performs coordinate space transformations, and updates the target object's position.
   * @param evt - The pointer event containing movement information
   */
  On(evt) {
    evt.preventDefault();
    if (Is.false(this.dn)) {
      return;
    }
    const resources = _TranslationGizmo.cn(this.c);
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
    const parent = this.km.getSceneGraph().parent;
    let worldMatrix = Matrix44.identity();
    if (Is.exist(parent)) {
      worldMatrix = parent.matrixInner.getRotate();
    }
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
    if (_TranslationGizmo.pn === "local") {
      rotMat = Matrix33.transpose(rotMat);
    } else if (_TranslationGizmo.pn === "world") {
      rotMat = MutableMatrix33.identity();
    }
    let pickInMovingPoint = this.ho.clone();
    if (_TranslationGizmo.an === "x") {
      const xResult = resources.xyPlaneEntity.getMesh().castRayFromScreenInWorld(x, y, activeCamera, viewport, 0);
      if (xResult.result) {
        assertExist(xResult.data);
        const position = rotMat.multiplyVector(xResult.data.position);
        pickInMovingPoint = Vector3.fromCopy3(position.x, pickInMovingPoint.y, pickInMovingPoint.z);
      }
    }
    if (_TranslationGizmo.an === "y") {
      const yResult = resources.xyPlaneEntity.getMesh().castRayFromScreenInWorld(x, y, activeCamera, viewport, 0);
      if (yResult.result) {
        assertExist(yResult.data);
        const position = rotMat.multiplyVector(yResult.data.position);
        pickInMovingPoint = Vector3.fromCopy3(pickInMovingPoint.x, position.y, pickInMovingPoint.z);
      }
    }
    if (_TranslationGizmo.an === "z") {
      const zResult = resources.yzPlaneEntity.getMesh().castRayFromScreenInWorld(x, y, activeCamera, viewport, 0);
      if (zResult.result) {
        assertExist(zResult.data);
        const position = rotMat.multiplyVector(zResult.data.position);
        pickInMovingPoint = Vector3.fromCopy3(pickInMovingPoint.x, pickInMovingPoint.y, position.z);
      }
    }
    const deltaVector3 = Vector3.subtractTo(pickInMovingPoint, this.ho, _TranslationGizmo.Hc);
    if (deltaVector3.length() === 0) {
      return;
    }
    Logger.default.debug(`${this.km.uniqueName}: ${deltaVector3.toStringApproximately()}`);
    if (_TranslationGizmo.pn === "local") {
      this.jo = Vector3.addTo(deltaVector3, this.ro, _TranslationGizmo.Dc);
    } else if (_TranslationGizmo.pn === "world") {
      const parent2 = this.km.getSceneGraph().parent;
      let deltaInLocal = deltaVector3;
      if (Is.exist(parent2)) {
        const parentRotation = parent2.getQuaternionRecursivelyTo(_TranslationGizmo.vn);
        const inverseParentRotation = Quaternion.invertTo(parentRotation, _TranslationGizmo.so);
        deltaInLocal = inverseParentRotation.transformVector3To(deltaVector3, _TranslationGizmo.Ec);
      }
      this.jo = Vector3.addTo(this.ro, deltaInLocal, _TranslationGizmo.Dc);
    }
    this._update();
  }
  /**
   * Handles pointer up events to end gizmo interaction.
   * Resets the gizmo state, re-enables camera controls, and finalizes
   * the translation operation.
   * @param evt - The pointer event containing release information
   */
  Pn(evt) {
    evt.preventDefault();
    this.dn = false;
    _TranslationGizmo.an = "none";
    this.Xn();
    if (this.rn === this.km) {
      this.ro = this.km.getTransform().localPosition;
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
   * Performs ray casting against the entire gizmo group entity.
   * Used for general intersection testing with the gizmo.
   * @param evt - The pointer event to cast a ray from
   * @returns Ray casting result containing intersection information
   */
  static castRay2(engine, evt) {
    const resources = _TranslationGizmo.cn(engine);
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
  /**
   * Performs ray casting against individual gizmo axis entities.
   * Tests intersection with X, Y, and Z axis cubes separately to determine
   * which axis was clicked for translation.
   * @param evt - The pointer event to cast a ray from
   * @returns Object containing ray casting results for each axis (xResult, yResult, zResult)
   */
  static castRay(engine, evt) {
    const resources = _TranslationGizmo.cn(engine);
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
    const xResult = _TranslationGizmo.co(
      x,
      y,
      activeCamera,
      viewport,
      resources.xCubeEntity,
      resources.xConeEntity
    );
    const yResult = _TranslationGizmo.co(
      x,
      y,
      activeCamera,
      viewport,
      resources.yCubeEntity,
      resources.yConeEntity
    );
    const zResult = _TranslationGizmo.co(
      x,
      y,
      activeCamera,
      viewport,
      resources.zCubeEntity,
      resources.zConeEntity
    );
    return { xResult, yResult, zResult };
  }
  /**
   * Destroys the gizmo and cleans up its resources.
   * Removes the gizmo from the scene and frees associated memory.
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
    _TranslationGizmo.on.delete(engine.objectUID);
    _TranslationGizmo.an = "none";
  }
};
/** Resources managed per-Engine instance */
_TranslationGizmo.on = /* @__PURE__ */ new Map();
_TranslationGizmo.S = 0;
_TranslationGizmo.T = 0;
_TranslationGizmo.an = "none";
_TranslationGizmo.pn = "world";
_TranslationGizmo.Sm = 1;
/** Gizmo size as a fraction of the viewport height (unit axis length). */
_TranslationGizmo.Jm = 0.12;
/** Reusable quaternions for world-rotation calculations (avoids per-frame allocations) */
_TranslationGizmo.vn = MutableQuaternion.identity();
_TranslationGizmo.so = MutableQuaternion.identity();
/** Reusable vectors for drag calculations (avoids per-frame allocations) */
_TranslationGizmo.Hc = MutableVector3.zero();
_TranslationGizmo.Dc = MutableVector3.zero();
_TranslationGizmo.Ec = MutableVector3.zero();
var TranslationGizmo = _TranslationGizmo;
export {
  TranslationGizmo
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2l6bW9zL1RyYW5zbGF0aW9uR2l6bW8udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBjcmVhdGVNZXNoRW50aXR5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvY3JlYXRlTWVzaEVudGl0eSc7XG5pbXBvcnQgeyBjcmVhdGVHcm91cEVudGl0eSB9IGZyb20gJy4uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9jcmVhdGVHcm91cEVudGl0eSc7XG5pbXBvcnQgeyBBbHBoYU1vZGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9BbHBoYU1vZGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgVmVydGV4QXR0cmlidXRlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB7IE1lc2ggfSBmcm9tICcuLi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgeyBDdWJlIH0gZnJvbSAnLi4vZ2VvbWV0cnkvc2hhcGVzL0N1YmUnO1xuaW1wb3J0IHsgUGxhbmUgfSBmcm9tICcuLi9nZW9tZXRyeS9zaGFwZXMvUGxhbmUnO1xuaW1wb3J0IHR5cGUgeyBSYXljYXN0UmVzdWx0RXgxIH0gZnJvbSAnLi4vZ2VvbWV0cnkvdHlwZXMvR2VvbWV0cnlUeXBlcyc7XG5pbXBvcnQgdHlwZSB7IElNZXNoRW50aXR5LCBJU2NlbmVHcmFwaEVudGl0eSB9IGZyb20gJy4uL2hlbHBlcnMvRW50aXR5SGVscGVyJztcbmltcG9ydCB7IE1lc2hIZWxwZXIgfSBmcm9tICcuLi9oZWxwZXJzL01lc2hIZWxwZXJPYmplY3QnO1xuaW1wb3J0IHsgY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCB9IGZyb20gJy4uL2hlbHBlcnMvbWF0ZXJpYWxzL2NyZWF0ZUNsYXNzaWNVYmVyTWF0ZXJpYWwnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IHNldFBhcmFtQnlOYW1lIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL3NjaGVtYS9kZWZpbmVNYXRlcmlhbFR5cGUnO1xuaW1wb3J0IHR5cGUgeyBJTWF0cml4NDQgfSBmcm9tICcuLi9tYXRoL0lNYXRyaXgnO1xuaW1wb3J0IHR5cGUgeyBJVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvSVZlY3Rvcic7XG5pbXBvcnQgeyBNYXRoVXRpbCB9IGZyb20gJy4uL21hdGgvTWF0aFV0aWwnO1xuaW1wb3J0IHsgTWF0cml4MzMgfSBmcm9tICcuLi9tYXRoL01hdHJpeDMzJztcbmltcG9ydCB7IE1hdHJpeDQ0IH0gZnJvbSAnLi4vbWF0aC9NYXRyaXg0NCc7XG5pbXBvcnQgeyBNdXRhYmxlTWF0cml4MzMgfSBmcm9tICcuLi9tYXRoL011dGFibGVNYXRyaXgzMyc7XG5pbXBvcnQgeyBNdXRhYmxlUXVhdGVybmlvbiB9IGZyb20gJy4uL21hdGgvTXV0YWJsZVF1YXRlcm5pb24nO1xuaW1wb3J0IHsgTXV0YWJsZVZlY3RvcjMgfSBmcm9tICcuLi9tYXRoL011dGFibGVWZWN0b3IzJztcbmltcG9ydCB7IFF1YXRlcm5pb24gfSBmcm9tICcuLi9tYXRoL1F1YXRlcm5pb24nO1xuaW1wb3J0IHsgVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvVmVjdG9yMyc7XG5pbXBvcnQgeyBWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9WZWN0b3I0JztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vbWlzYy9Jcyc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgeyBhc3NlcnRFeGlzdCB9IGZyb20gJy4uL21pc2MvTWlzY1V0aWwnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IGdldEV2ZW50LCBJTlBVVF9IQU5ETElOR19TVEFURV9HSVpNT19UUkFOU0xBVElPTiwgSW5wdXRNYW5hZ2VyIH0gZnJvbSAnLi4vc3lzdGVtL0lucHV0TWFuYWdlcic7XG5pbXBvcnQgeyBHaXptbyB9IGZyb20gJy4vR2l6bW8nO1xuXG5kZWNsYXJlIGxldCB3aW5kb3c6IGFueTtcblxuLyoqXG4gKiBJbnRlcm5hbCByZXNvdXJjZXMgZm9yIFRyYW5zbGF0aW9uR2l6bW8sIG1hbmFnZWQgcGVyLUVuZ2luZS5cbiAqIEBpbnRlcm5hbFxuICovXG5pbnRlcmZhY2UgVHJhbnNsYXRpb25HaXptb1Jlc291cmNlcyB7XG4gIGdyb3VwRW50aXR5OiBJU2NlbmVHcmFwaEVudGl0eTtcbiAgeEN1YmVFbnRpdHk6IElNZXNoRW50aXR5O1xuICB5Q3ViZUVudGl0eTogSU1lc2hFbnRpdHk7XG4gIHpDdWJlRW50aXR5OiBJTWVzaEVudGl0eTtcbiAgeEN1YmVNZXNoOiBNZXNoO1xuICB5Q3ViZU1lc2g6IE1lc2g7XG4gIHpDdWJlTWVzaDogTWVzaDtcbiAgeEN1YmVQcmltaXRpdmU6IEN1YmU7XG4gIHlDdWJlUHJpbWl0aXZlOiBDdWJlO1xuICB6Q3ViZVByaW1pdGl2ZTogQ3ViZTtcbiAgeEN1YmVNYXRlcmlhbDogTWF0ZXJpYWw7XG4gIHlDdWJlTWF0ZXJpYWw6IE1hdGVyaWFsO1xuICB6Q3ViZU1hdGVyaWFsOiBNYXRlcmlhbDtcbiAgeENvbmVFbnRpdHk6IElNZXNoRW50aXR5O1xuICB5Q29uZUVudGl0eTogSU1lc2hFbnRpdHk7XG4gIHpDb25lRW50aXR5OiBJTWVzaEVudGl0eTtcbiAgeHlQbGFuZUVudGl0eTogSU1lc2hFbnRpdHk7XG4gIHl6UGxhbmVFbnRpdHk6IElNZXNoRW50aXR5O1xuICB6eFBsYW5lRW50aXR5OiBJTWVzaEVudGl0eTtcbiAgeHlQbGFuZU1lc2g6IE1lc2g7XG4gIHl6UGxhbmVNZXNoOiBNZXNoO1xuICB6eFBsYW5lTWVzaDogTWVzaDtcbiAgeHlQbGFuZVByaW1pdGl2ZTogUGxhbmU7XG4gIHl6UGxhbmVQcmltaXRpdmU6IFBsYW5lO1xuICB6eFBsYW5lUHJpbWl0aXZlOiBQbGFuZTtcbiAgeHlQbGFuZU1hdGVyaWFsOiBNYXRlcmlhbDtcbiAgeXpQbGFuZU1hdGVyaWFsOiBNYXRlcmlhbDtcbiAgenhQbGFuZU1hdGVyaWFsOiBNYXRlcmlhbDtcbn1cblxuLyoqXG4gKiBUcmFuc2xhdGlvbiBHaXptbyBjbGFzc1xuICogUHJvdmlkZXMgYW4gaW50ZXJhY3RpdmUgM0QgdHJhbnNsYXRpb24gZ2l6bW8gZm9yIG1hbmlwdWxhdGluZyBvYmplY3QgcG9zaXRpb25zIGluIDNEIHNwYWNlLlxuICogVGhlIGdpem1vIGRpc3BsYXlzIGNvbG9yZWQgYXhlcyAocmVkIGZvciBYLCBncmVlbiBmb3IgWSwgYmx1ZSBmb3IgWikgdGhhdCBjYW4gYmUgZHJhZ2dlZFxuICogdG8gdHJhbnNsYXRlIG9iamVjdHMgYWxvbmcgc3BlY2lmaWMgYXhlcyBvciBwbGFuZXMuXG4gKi9cbmV4cG9ydCBjbGFzcyBUcmFuc2xhdGlvbkdpem1vIGV4dGVuZHMgR2l6bW8ge1xuICAvKiogUmVzb3VyY2VzIG1hbmFnZWQgcGVyLUVuZ2luZSBpbnN0YW5jZSAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3Jlc291cmNlc01hcDogTWFwPG51bWJlciwgVHJhbnNsYXRpb25HaXptb1Jlc291cmNlcz4gPSBuZXcgTWFwKCk7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19vcmlnaW5hbFggPSAwO1xuICBwcml2YXRlIHN0YXRpYyBfX29yaWdpbmFsWSA9IDA7XG4gIHByaXZhdGUgX19waWNrU3RhdGVkUG9pbnQgPSBWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBfX2RlbHRhUG9pbnQ6IElWZWN0b3IzID0gVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgX190YXJnZXRQb2ludEJhY2t1cCA9IFZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIF9faXNQb2ludGVyRG93biA9IGZhbHNlO1xuICBwcml2YXRlIHN0YXRpYyBfX2FjdGl2ZUF4aXM6ICdub25lJyB8ICd4JyB8ICd5JyB8ICd6JyA9ICdub25lJztcbiAgcHJpdmF0ZSBzdGF0aWMgX19zcGFjZTogJ2xvY2FsJyB8ICd3b3JsZCcgPSAnd29ybGQnO1xuICBwcml2YXRlIF9fbGF0ZXN0VGFyZ2V0RW50aXR5PzogSVNjZW5lR3JhcGhFbnRpdHk7XG4gIHByaXZhdGUgX19vblBvaW50ZXJEb3duRnVuYyA9IHRoaXMuX19vblBvaW50ZXJEb3duLmJpbmQodGhpcyk7XG4gIHByaXZhdGUgX19vblBvaW50ZXJNb3ZlRnVuYyA9IHRoaXMuX19vblBvaW50ZXJNb3ZlLmJpbmQodGhpcyk7XG4gIHByaXZhdGUgX19vblBvaW50ZXJVcEZ1bmMgPSB0aGlzLl9fb25Qb2ludGVyVXAuYmluZCh0aGlzKTtcbiAgcHJpdmF0ZSBfX2lzQ2FtZXJhQ29udHJvbGxlckRpc2FibGVkID0gZmFsc2U7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19sZW5ndGggPSAxO1xuICAvKiogR2l6bW8gc2l6ZSBhcyBhIGZyYWN0aW9uIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQgKHVuaXQgYXhpcyBsZW5ndGgpLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3NjcmVlblNwYWNlUmF0aW8gPSAwLjEyO1xuICAvKiogUmV1c2FibGUgcXVhdGVybmlvbnMgZm9yIHdvcmxkLXJvdGF0aW9uIGNhbGN1bGF0aW9ucyAoYXZvaWRzIHBlci1mcmFtZSBhbGxvY2F0aW9ucykgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX190bXBRdWF0ZXJuaW9uXzAgPSBNdXRhYmxlUXVhdGVybmlvbi5pZGVudGl0eSgpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcFF1YXRlcm5pb25fMSA9IE11dGFibGVRdWF0ZXJuaW9uLmlkZW50aXR5KCk7XG4gIC8qKiBSZXVzYWJsZSB2ZWN0b3JzIGZvciBkcmFnIGNhbGN1bGF0aW9ucyAoYXZvaWRzIHBlci1mcmFtZSBhbGxvY2F0aW9ucykgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX190bXBWZWN0b3IzXzAgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fdG1wVmVjdG9yM18xID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX3RtcFZlY3RvcjNfMiA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcblxuICAvKipcbiAgICogR2V0cyB0aGUgcmVzb3VyY2VzIGZvciBhIHNwZWNpZmljIGVuZ2luZSwgb3IgdW5kZWZpbmVkIGlmIG5vdCBpbml0aWFsaXplZC5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0UmVzb3VyY2VzKGVuZ2luZTogRW5naW5lKTogVHJhbnNsYXRpb25HaXptb1Jlc291cmNlcyB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIFRyYW5zbGF0aW9uR2l6bW8uX19yZXNvdXJjZXNNYXAuZ2V0KGVuZ2luZS5vYmplY3RVSUQpO1xuICB9XG5cbiAgLy8vXG4gIC8vL1xuICAvLy8gQWNjZXNzb3JzXG4gIC8vL1xuICAvLy9cblxuICAvKipcbiAgICogSW5kaWNhdGVzIHdoZXRoZXIgdGhlIGdpem1vIGhhcyBiZWVuIHByb3Blcmx5IHNldCB1cCBhbmQgaW5pdGlhbGl6ZWQuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGdpem1vIGlzIHNldCB1cCBhbmQgcmVhZHkgdG8gdXNlLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc1NldHVwKCk6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLl9fdG9wRW50aXR5ICE9IG51bGwpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgbGVuZ3RoL3NjYWxlIG9mIHRoZSBnaXptbyBheGVzLlxuICAgKiBAcGFyYW0gdmFsIC0gVGhlIGxlbmd0aCB2YWx1ZSBmb3IgdGhlIGdpem1vIGF4ZXNcbiAgICogQGRlcHJlY2F0ZWQgVGhlIGdpem1vIHNpemUgaXMgbm93IGRlcml2ZWQgZnJvbSB0aGUgY2FtZXJhIHNvIHRoYXQgaXQgc3RheXNcbiAgICogY29uc3RhbnQgaW4gc2NyZWVuIHNwYWNlLiBUaGlzIHZhbHVlIG5vIGxvbmdlciBhZmZlY3RzIHRoZSB2aXN1YWwgc2l6ZS5cbiAgICovXG4gIHNldCBsZW5ndGgodmFsOiBudW1iZXIpIHtcbiAgICBUcmFuc2xhdGlvbkdpem1vLl9fbGVuZ3RoID0gdmFsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgbGVuZ3RoL3NjYWxlIG9mIHRoZSBnaXptbyBheGVzLlxuICAgKiBAcmV0dXJucyBUaGUgY3VycmVudCBsZW5ndGggdmFsdWUgb2YgdGhlIGdpem1vIGF4ZXNcbiAgICogQGRlcHJlY2F0ZWQgVGhlIGdpem1vIHNpemUgaXMgbm93IGRlcml2ZWQgZnJvbSB0aGUgY2FtZXJhIHNvIHRoYXQgaXQgc3RheXNcbiAgICogY29uc3RhbnQgaW4gc2NyZWVuIHNwYWNlLiBUaGlzIHZhbHVlIG5vIGxvbmdlciBhZmZlY3RzIHRoZSB2aXN1YWwgc2l6ZS5cbiAgICovXG4gIGdldCBsZW5ndGgoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gVHJhbnNsYXRpb25HaXptby5fX2xlbmd0aDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBnaXptbyBzaXplIGFzIGEgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogVGhlIHVuaXQgYXhpcyBsZW5ndGggaXMgcHJvamVjdGVkIHRvIHRoaXMgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogQHBhcmFtIHZhbCAtIFRoZSByYXRpbyBvZiB0aGUgdmlld3BvcnQgaGVpZ2h0IChmb3IgZXhhbXBsZSwgMC4xMiBmb3IgMTIlKVxuICAgKi9cbiAgc2V0IHNjcmVlblNwYWNlUmF0aW8odmFsOiBudW1iZXIpIHtcbiAgICBUcmFuc2xhdGlvbkdpem1vLl9fc2NyZWVuU3BhY2VSYXRpbyA9IHZhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBnaXptbyBzaXplIGFzIGEgZnJhY3Rpb24gb2YgdGhlIHZpZXdwb3J0IGhlaWdodC5cbiAgICogQHJldHVybnMgVGhlIHJhdGlvIG9mIHRoZSB2aWV3cG9ydCBoZWlnaHQgb2NjdXBpZWQgYnkgdGhlIGdpem1vJ3MgdW5pdCBheGlzIGxlbmd0aFxuICAgKi9cbiAgZ2V0IHNjcmVlblNwYWNlUmF0aW8oKTogbnVtYmVyIHtcbiAgICByZXR1cm4gVHJhbnNsYXRpb25HaXptby5fX3NjcmVlblNwYWNlUmF0aW87XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdmlzaWJpbGl0eSBvZiB0aGUgZ2l6bW8gYW5kIG1hbmFnZXMgaW5wdXQgZXZlbnQgcmVnaXN0cmF0aW9uLlxuICAgKiBXaGVuIHNldCB0byB2aXNpYmxlLCByZWdpc3RlcnMgcG9pbnRlciBldmVudCBoYW5kbGVycyBhbmQgYWRkcyB0aGUgZ2l6bW8gdG8gdGhlIHNjZW5lLlxuICAgKiBXaGVuIHNldCB0byBpbnZpc2libGUsIHVucmVnaXN0ZXJzIGV2ZW50cyBhbmQgcmVzZXRzIGdpem1vIHN0YXRlLlxuICAgKiBAcGFyYW0gZmxnIC0gVHJ1ZSB0byBzaG93IHRoZSBnaXptbywgZmFsc2UgdG8gaGlkZSBpdFxuICAgKi9cbiAgc2V0IGlzVmlzaWJsZShmbGc6IGJvb2xlYW4pIHtcbiAgICBjb25zdCByZXNvdXJjZXMgPSBUcmFuc2xhdGlvbkdpem1vLl9fZ2V0UmVzb3VyY2VzKHRoaXMuX19lbmdpbmUpO1xuICAgIGlmICghcmVzb3VyY2VzKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX19pc1Zpc2libGUgPT09IGZhbHNlICYmIGZsZyA9PT0gdHJ1ZSkge1xuICAgICAgbGV0IGV2ZW50VGFyZ2V0RG9tID0gd2luZG93O1xuICAgICAgaWYgKElzLmV4aXN0KHRoaXMuX19lbmdpbmUuY29uZmlnLmV2ZW50VGFyZ2V0RG9tKSkge1xuICAgICAgICBldmVudFRhcmdldERvbSA9IHRoaXMuX19lbmdpbmUuY29uZmlnLmV2ZW50VGFyZ2V0RG9tO1xuICAgICAgfVxuICAgICAgSW5wdXRNYW5hZ2VyLnJlZ2lzdGVyKElOUFVUX0hBTkRMSU5HX1NUQVRFX0dJWk1PX1RSQU5TTEFUSU9OLCBbXG4gICAgICAgIHtcbiAgICAgICAgICBldmVudE5hbWU6IGdldEV2ZW50KCdzdGFydCcpLFxuICAgICAgICAgIGhhbmRsZXI6IHRoaXMuX19vblBvaW50ZXJEb3duRnVuYyxcbiAgICAgICAgICBvcHRpb25zOiB7fSxcbiAgICAgICAgICBjbGFzc0luc3RhbmNlOiB0aGlzLFxuICAgICAgICAgIGV2ZW50VGFyZ2V0RG9tOiBldmVudFRhcmdldERvbSxcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIGV2ZW50TmFtZTogZ2V0RXZlbnQoJ21vdmUnKSxcbiAgICAgICAgICBoYW5kbGVyOiB0aGlzLl9fb25Qb2ludGVyTW92ZUZ1bmMsXG4gICAgICAgICAgb3B0aW9uczoge30sXG4gICAgICAgICAgY2xhc3NJbnN0YW5jZTogdGhpcyxcbiAgICAgICAgICBldmVudFRhcmdldERvbTogZXZlbnRUYXJnZXREb20sXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBldmVudE5hbWU6IGdldEV2ZW50KCdlbmQnKSxcbiAgICAgICAgICBoYW5kbGVyOiB0aGlzLl9fb25Qb2ludGVyVXBGdW5jLFxuICAgICAgICAgIG9wdGlvbnM6IHt9LFxuICAgICAgICAgIGNsYXNzSW5zdGFuY2U6IHRoaXMsXG4gICAgICAgICAgZXZlbnRUYXJnZXREb206IGV2ZW50VGFyZ2V0RG9tLFxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgZXZlbnROYW1lOiAncG9pbnRlcmxlYXZlJyxcbiAgICAgICAgICBoYW5kbGVyOiB0aGlzLl9fb25Qb2ludGVyVXBGdW5jLFxuICAgICAgICAgIG9wdGlvbnM6IHt9LFxuICAgICAgICAgIGNsYXNzSW5zdGFuY2U6IHRoaXMsXG4gICAgICAgICAgZXZlbnRUYXJnZXREb206IGV2ZW50VGFyZ2V0RG9tLFxuICAgICAgICB9LFxuICAgICAgXSk7XG4gICAgICB0aGlzLl9fdG9wRW50aXR5IS5nZXRTY2VuZUdyYXBoKCkuYWRkQ2hpbGQocmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFNjZW5lR3JhcGgoKSk7XG4gICAgICB0aGlzLl9fbGF0ZXN0VGFyZ2V0RW50aXR5ID0gdGhpcy5fX3RhcmdldDtcbiAgICAgIGlmIChUcmFuc2xhdGlvbkdpem1vLl9fc3BhY2UgPT09ICdsb2NhbCcpIHtcbiAgICAgICAgY29uc3QgcXVhdGVybmlvbiA9IFRyYW5zbGF0aW9uR2l6bW8uX190bXBRdWF0ZXJuaW9uXzA7XG4gICAgICAgIGNvbnN0IHBhcmVudCA9IHRoaXMuX190YXJnZXQuZ2V0U2NlbmVHcmFwaCgpLnBhcmVudDtcbiAgICAgICAgaWYgKElzLmV4aXN0KHBhcmVudCkpIHtcbiAgICAgICAgICBwYXJlbnQuZ2V0UXVhdGVybmlvblJlY3Vyc2l2ZWx5VG8ocXVhdGVybmlvbik7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgcXVhdGVybmlvbi5pZGVudGl0eSgpO1xuICAgICAgICB9XG4gICAgICAgIHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFJvdGF0aW9uID0gcXVhdGVybmlvbjtcbiAgICAgIH0gZWxzZSBpZiAoVHJhbnNsYXRpb25HaXptby5fX3NwYWNlID09PSAnd29ybGQnKSB7XG4gICAgICAgIHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFJvdGF0aW9uID0gVHJhbnNsYXRpb25HaXptby5fX3RtcFF1YXRlcm5pb25fMC5pZGVudGl0eSgpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmICh0aGlzLl9faXNWaXNpYmxlID09PSB0cnVlICYmIGZsZyA9PT0gZmFsc2UpIHtcbiAgICAgIElucHV0TWFuYWdlci51bnJlZ2lzdGVyKElOUFVUX0hBTkRMSU5HX1NUQVRFX0dJWk1PX1RSQU5TTEFUSU9OKTtcbiAgICAgIHRoaXMuX19kZWx0YVBvaW50ID0gdGhpcy5fX3RhcmdldC5nZXRUcmFuc2Zvcm0oKS5sb2NhbFBvc2l0aW9uO1xuICAgICAgdGhpcy5fX3BpY2tTdGF0ZWRQb2ludCA9IFZlY3RvcjMuemVybygpO1xuICAgICAgdGhpcy5fX2lzUG9pbnRlckRvd24gPSBmYWxzZTtcbiAgICAgIHRoaXMuX190YXJnZXRQb2ludEJhY2t1cCA9IHRoaXMuX190YXJnZXQuZ2V0VHJhbnNmb3JtKCkubG9jYWxQb3NpdGlvbjtcbiAgICAgIFRyYW5zbGF0aW9uR2l6bW8uX19hY3RpdmVBeGlzID0gJ25vbmUnO1xuICAgIH1cblxuICAgIElucHV0TWFuYWdlci5zZXRBY3RpdmUoSU5QVVRfSEFORExJTkdfU1RBVEVfR0laTU9fVFJBTlNMQVRJT04sIGZsZyk7XG5cbiAgICB0aGlzLl9fc2V0VmlzaWJsZShmbGcpO1xuICAgIHJlc291cmNlcy54eVBsYW5lRW50aXR5LmdldFNjZW5lR3JhcGgoKS5pc1Zpc2libGUgPSBmYWxzZTtcbiAgICByZXNvdXJjZXMueXpQbGFuZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkuaXNWaXNpYmxlID0gZmFsc2U7XG4gICAgcmVzb3VyY2VzLnp4UGxhbmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZSA9IGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGNvb3JkaW5hdGUgc3BhY2UgZm9yIGdpem1vIG9wZXJhdGlvbnMuXG4gICAqIEBwYXJhbSBzcGFjZSAtIEVpdGhlciAnbG9jYWwnIGZvciBvYmplY3QtcmVsYXRpdmUgY29vcmRpbmF0ZXMgb3IgJ3dvcmxkJyBmb3IgZ2xvYmFsIGNvb3JkaW5hdGVzXG4gICAqL1xuICBzZXRTcGFjZShzcGFjZTogJ2xvY2FsJyB8ICd3b3JsZCcpIHtcbiAgICBUcmFuc2xhdGlvbkdpem1vLl9fc3BhY2UgPSBzcGFjZTtcbiAgICBpZiAodGhpcy5fX2lzVmlzaWJsZSkge1xuICAgICAgdGhpcy5pc1Zpc2libGUgPSBmYWxzZTtcbiAgICAgIHRoaXMuaXNWaXNpYmxlID0gdHJ1ZTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCB2aXNpYmlsaXR5IHN0YXRlIG9mIHRoZSBnaXptby5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgZ2l6bW8gaXMgY3VycmVudGx5IHZpc2libGUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0IGlzVmlzaWJsZSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzVmlzaWJsZTtcbiAgfVxuXG4gIC8vL1xuICAvLy9cbiAgLy8vIEZyaWVuZHMgTWVtYmVyc1xuICAvLy9cbiAgLy8vXG5cbiAgLyoqXG4gICAqIFNldHMgdXAgdGhlIGdpem1vIGVudGl0aWVzIGFuZCBnZW9tZXRyeSBpZiBub3QgYWxyZWFkeSBpbml0aWFsaXplZC5cbiAgICogQ3JlYXRlcyB0aGUgdmlzdWFsIGNvbXBvbmVudHMgKGN1YmVzIGZvciBheGVzLCBwbGFuZXMgZm9yIG11bHRpLWF4aXMgbW92ZW1lbnQpXG4gICAqIGFuZCBjb25maWd1cmVzIHRoZWlyIG1hdGVyaWFscywgcG9zaXRpb25pbmcsIGFuZCBoaWVyYXJjaHkuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3NldHVwKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9fdG9Ta2lwU2V0dXAoKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX190b3BFbnRpdHkgPSBjcmVhdGVHcm91cEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICB0aGlzLl9fdG9wRW50aXR5IS50cnlUb1NldFVuaXF1ZU5hbWUoYFRyYW5zbGF0aW9uR2l6bW9fb2ZfJHt0aGlzLl9fdGFyZ2V0LnVuaXF1ZU5hbWV9YCwgdHJ1ZSk7XG4gICAgdGhpcy5fX3RvcEVudGl0eSEuZ2V0U2NlbmVHcmFwaCgpIS50b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4ID0gdHJ1ZTtcblxuICAgIC8vIGFkZCB0aGlzIHRvcEVudGl0eSB0byB0aGUgdGFyZ2V0IGFzIGdpem1vXG4gICAgdGhpcy5fX3RhcmdldC5nZXRTY2VuZUdyYXBoKCkuX2FkZEdpem1vQ2hpbGQodGhpcy5fX3RvcEVudGl0eSEuZ2V0U2NlbmVHcmFwaCgpKTtcblxuICAgIC8vIENoZWNrIGlmIHJlc291cmNlcyBhbHJlYWR5IGV4aXN0IGZvciB0aGlzIGVuZ2luZVxuICAgIGxldCByZXNvdXJjZXMgPSBUcmFuc2xhdGlvbkdpem1vLl9fZ2V0UmVzb3VyY2VzKHRoaXMuX19lbmdpbmUpO1xuICAgIGlmICghcmVzb3VyY2VzKSB7XG4gICAgICAvLyBDcmVhdGUgcmVzb3VyY2VzIGZvciB0aGlzIGVuZ2luZVxuICAgICAgcmVzb3VyY2VzID0gdGhpcy5fX2NyZWF0ZVJlc291cmNlcygpO1xuICAgICAgVHJhbnNsYXRpb25HaXptby5fX3Jlc291cmNlc01hcC5zZXQodGhpcy5fX2VuZ2luZS5vYmplY3RVSUQsIHJlc291cmNlcyk7XG4gICAgfVxuXG4gICAgdGhpcy5fX3RvcEVudGl0eSEuZ2V0U2NlbmVHcmFwaCgpLmFkZENoaWxkKHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuXG4gICAgcmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFNjZW5lR3JhcGgoKS5hZGRDaGlsZChyZXNvdXJjZXMueEN1YmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpKTtcbiAgICByZXNvdXJjZXMuZ3JvdXBFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmFkZENoaWxkKHJlc291cmNlcy55Q3ViZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuICAgIHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRTY2VuZUdyYXBoKCkuYWRkQ2hpbGQocmVzb3VyY2VzLnpDdWJlRW50aXR5LmdldFNjZW5lR3JhcGgoKSk7XG4gICAgcmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFNjZW5lR3JhcGgoKS5hZGRDaGlsZChyZXNvdXJjZXMueENvbmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpKTtcbiAgICByZXNvdXJjZXMuZ3JvdXBFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmFkZENoaWxkKHJlc291cmNlcy55Q29uZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuICAgIHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRTY2VuZUdyYXBoKCkuYWRkQ2hpbGQocmVzb3VyY2VzLnpDb25lRW50aXR5LmdldFNjZW5lR3JhcGgoKSk7XG4gICAgcmVzb3VyY2VzLmdyb3VwRW50aXR5LmdldFNjZW5lR3JhcGgoKS5hZGRDaGlsZChyZXNvdXJjZXMueHlQbGFuZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuICAgIHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRTY2VuZUdyYXBoKCkuYWRkQ2hpbGQocmVzb3VyY2VzLnl6UGxhbmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpKTtcbiAgICByZXNvdXJjZXMuZ3JvdXBFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmFkZENoaWxkKHJlc291cmNlcy56eFBsYW5lRW50aXR5LmdldFNjZW5lR3JhcGgoKSk7XG5cbiAgICB0aGlzLl9fbGF0ZXN0VGFyZ2V0RW50aXR5ID0gdGhpcy5fX3RhcmdldDtcblxuICAgIHRoaXMuc2V0R2l6bW9UYWcoKTtcbiAgICB0aGlzLl9fdG9wRW50aXR5LnRyeVRvU2V0VGFnKHsgdGFnOiAnR2l6bW8nLCB2YWx1ZTogJ1RyYW5zbGF0aW9uJyB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFsbCByZXNvdXJjZXMgbmVlZGVkIGZvciB0aGUgZ2l6bW8uXG4gICAqL1xuICBwcml2YXRlIF9fY3JlYXRlUmVzb3VyY2VzKCk6IFRyYW5zbGF0aW9uR2l6bW9SZXNvdXJjZXMge1xuICAgIGNvbnN0IGNvbmVSYWRpdXMgPSAwLjA4O1xuICAgIGNvbnN0IGNvbmVIZWlnaHQgPSAwLjM7XG4gICAgY29uc3QgY29uZVNlZ21lbnRzID0gMTY7XG5cbiAgICAvLyBYIGN1YmVcbiAgICBjb25zdCB4Q3ViZUVudGl0eSA9IGNyZWF0ZU1lc2hFbnRpdHkodGhpcy5fX2VuZ2luZSk7XG4gICAgeEN1YmVFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKCdUcmFuc2xhdGlvbkdpem1vX3hDdWJlJywgdHJ1ZSk7XG4gICAgeEN1YmVFbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxQb3NpdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHkzKDAuNSwgMCwgMCk7XG4gICAgY29uc3QgeEN1YmVNZXNoID0gbmV3IE1lc2godGhpcy5fX2VuZ2luZSk7XG4gICAgY29uc3QgeEN1YmVNYXRlcmlhbCA9IGNyZWF0ZUNsYXNzaWNVYmVyTWF0ZXJpYWwodGhpcy5fX2VuZ2luZSk7XG4gICAgc2V0UGFyYW1CeU5hbWUoeEN1YmVNYXRlcmlhbCwgJ2RpZmZ1c2VDb2xvckZhY3RvcicsIFZlY3RvcjQuZnJvbUNvcHlBcnJheTQoWzEsIDAsIDAsIDFdKSk7XG4gICAgY29uc3QgeEN1YmVQcmltaXRpdmUgPSBuZXcgQ3ViZSh0aGlzLl9fZW5naW5lKTtcbiAgICB4Q3ViZVByaW1pdGl2ZS5nZW5lcmF0ZSh7XG4gICAgICB3aWR0aFZlY3RvcjogVmVjdG9yMy5mcm9tQ29weTMoMSwgMC4wNSwgMC4wNSksXG4gICAgICBtYXRlcmlhbDogeEN1YmVNYXRlcmlhbCxcbiAgICB9KTtcbiAgICB4Q3ViZU1lc2guYWRkUHJpbWl0aXZlKHhDdWJlUHJpbWl0aXZlKTtcbiAgICB4Q3ViZUVudGl0eS5nZXRNZXNoKCkuc2V0TWVzaCh4Q3ViZU1lc2gpO1xuXG4gICAgLy8gWSBjdWJlXG4gICAgY29uc3QgeUN1YmVFbnRpdHkgPSBjcmVhdGVNZXNoRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuICAgIHlDdWJlRW50aXR5LnRyeVRvU2V0VW5pcXVlTmFtZSgnVHJhbnNsYXRpb25HaXptb195Q3ViZScsIHRydWUpO1xuICAgIHlDdWJlRW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsUG9zaXRpb24gPSBWZWN0b3IzLmZyb21Db3B5MygwLCAwLjUsIDApO1xuICAgIGNvbnN0IHlDdWJlTWVzaCA9IG5ldyBNZXNoKHRoaXMuX19lbmdpbmUpO1xuICAgIGNvbnN0IHlDdWJlTWF0ZXJpYWwgPSBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsKHRoaXMuX19lbmdpbmUpO1xuICAgIHNldFBhcmFtQnlOYW1lKHlDdWJlTWF0ZXJpYWwsICdkaWZmdXNlQ29sb3JGYWN0b3InLCBWZWN0b3I0LmZyb21Db3B5QXJyYXk0KFswLCAxLCAwLCAxXSkpO1xuICAgIGNvbnN0IHlDdWJlUHJpbWl0aXZlID0gbmV3IEN1YmUodGhpcy5fX2VuZ2luZSk7XG4gICAgeUN1YmVQcmltaXRpdmUuZ2VuZXJhdGUoe1xuICAgICAgd2lkdGhWZWN0b3I6IFZlY3RvcjMuZnJvbUNvcHkzKDAuMDUsIDEsIDAuMDUpLFxuICAgICAgbWF0ZXJpYWw6IHlDdWJlTWF0ZXJpYWwsXG4gICAgfSk7XG4gICAgeUN1YmVNZXNoLmFkZFByaW1pdGl2ZSh5Q3ViZVByaW1pdGl2ZSk7XG4gICAgeUN1YmVFbnRpdHkuZ2V0TWVzaCgpLnNldE1lc2goeUN1YmVNZXNoKTtcblxuICAgIC8vIFogY3ViZVxuICAgIGNvbnN0IHpDdWJlRW50aXR5ID0gY3JlYXRlTWVzaEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICB6Q3ViZUVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1RyYW5zbGF0aW9uR2l6bW9fekN1YmUnLCB0cnVlKTtcbiAgICB6Q3ViZUVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFBvc2l0aW9uID0gVmVjdG9yMy5mcm9tQ29weTMoMCwgMCwgMC41KTtcbiAgICBjb25zdCB6Q3ViZU1lc2ggPSBuZXcgTWVzaCh0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCB6Q3ViZU1hdGVyaWFsID0gY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCh0aGlzLl9fZW5naW5lKTtcbiAgICBzZXRQYXJhbUJ5TmFtZSh6Q3ViZU1hdGVyaWFsLCAnZGlmZnVzZUNvbG9yRmFjdG9yJywgVmVjdG9yNC5mcm9tQ29weUFycmF5NChbMCwgMCwgMSwgMV0pKTtcbiAgICBjb25zdCB6Q3ViZVByaW1pdGl2ZSA9IG5ldyBDdWJlKHRoaXMuX19lbmdpbmUpO1xuICAgIHpDdWJlUHJpbWl0aXZlLmdlbmVyYXRlKHtcbiAgICAgIHdpZHRoVmVjdG9yOiBWZWN0b3IzLmZyb21Db3B5MygwLjA1LCAwLjA1LCAxKSxcbiAgICAgIG1hdGVyaWFsOiB6Q3ViZU1hdGVyaWFsLFxuICAgIH0pO1xuICAgIHpDdWJlTWVzaC5hZGRQcmltaXRpdmUoekN1YmVQcmltaXRpdmUpO1xuICAgIHpDdWJlRW50aXR5LmdldE1lc2goKS5zZXRNZXNoKHpDdWJlTWVzaCk7XG5cbiAgICAvLyBYIGNvbmVcbiAgICBjb25zdCB4Q29uZUVudGl0eSA9IE1lc2hIZWxwZXIuY3JlYXRlQ29uZSh0aGlzLl9fZW5naW5lLCB7XG4gICAgICByYWRpdXM6IGNvbmVSYWRpdXMsXG4gICAgICBoZWlnaHQ6IGNvbmVIZWlnaHQsXG4gICAgICByYWRpYWxTZWdtZW50czogY29uZVNlZ21lbnRzLFxuICAgICAgbWF0ZXJpYWw6IHhDdWJlTWF0ZXJpYWwsXG4gICAgfSk7XG4gICAgeENvbmVFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKCdUcmFuc2xhdGlvbkdpem1vX3hDb25lJywgdHJ1ZSk7XG4gICAgeENvbmVFbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxQb3NpdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHkzKDEsIDAsIDApO1xuICAgIHhDb25lRW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsRXVsZXJBbmdsZXMgPSBWZWN0b3IzLmZyb21Db3B5MygwLCAwLCAtTWF0aFV0aWwuZGVncmVlVG9SYWRpYW4oOTApKTtcblxuICAgIC8vIFkgY29uZVxuICAgIGNvbnN0IHlDb25lRW50aXR5ID0gTWVzaEhlbHBlci5jcmVhdGVDb25lKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgIHJhZGl1czogY29uZVJhZGl1cyxcbiAgICAgIGhlaWdodDogY29uZUhlaWdodCxcbiAgICAgIHJhZGlhbFNlZ21lbnRzOiBjb25lU2VnbWVudHMsXG4gICAgICBtYXRlcmlhbDogeUN1YmVNYXRlcmlhbCxcbiAgICB9KTtcbiAgICB5Q29uZUVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1RyYW5zbGF0aW9uR2l6bW9feUNvbmUnLCB0cnVlKTtcbiAgICB5Q29uZUVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbFBvc2l0aW9uID0gVmVjdG9yMy5mcm9tQ29weTMoMCwgMSwgMCk7XG5cbiAgICAvLyBaIGNvbmVcbiAgICBjb25zdCB6Q29uZUVudGl0eSA9IE1lc2hIZWxwZXIuY3JlYXRlQ29uZSh0aGlzLl9fZW5naW5lLCB7XG4gICAgICByYWRpdXM6IGNvbmVSYWRpdXMsXG4gICAgICBoZWlnaHQ6IGNvbmVIZWlnaHQsXG4gICAgICByYWRpYWxTZWdtZW50czogY29uZVNlZ21lbnRzLFxuICAgICAgbWF0ZXJpYWw6IHpDdWJlTWF0ZXJpYWwsXG4gICAgfSk7XG4gICAgekNvbmVFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKCdUcmFuc2xhdGlvbkdpem1vX3pDb25lJywgdHJ1ZSk7XG4gICAgekNvbmVFbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxQb3NpdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHkzKDAsIDAsIDEpO1xuICAgIHpDb25lRW50aXR5LmdldFRyYW5zZm9ybSgpLmxvY2FsRXVsZXJBbmdsZXMgPSBWZWN0b3IzLmZyb21Db3B5MyhNYXRoVXRpbC5kZWdyZWVUb1JhZGlhbig5MCksIDAsIDApO1xuXG4gICAgLy8gWFkgcGxhbmVcbiAgICBjb25zdCB4eVBsYW5lRW50aXR5ID0gY3JlYXRlTWVzaEVudGl0eSh0aGlzLl9fZW5naW5lKTtcbiAgICB4eVBsYW5lRW50aXR5LnRyeVRvU2V0VW5pcXVlTmFtZSgnVHJhbnNsYXRpb25HaXptb194eVBsYW5lJywgdHJ1ZSk7XG4gICAgeHlQbGFuZUVudGl0eS5nZXRTY2VuZUdyYXBoKCkuaXNWaXNpYmxlID0gZmFsc2U7XG4gICAgeHlQbGFuZUVudGl0eS5nZXRUcmFuc2Zvcm0oKS5sb2NhbEV1bGVyQW5nbGVzID0gVmVjdG9yMy5mcm9tQ29weTMoTWF0aFV0aWwuZGVncmVlVG9SYWRpYW4oOTApLCAwLCAwKTtcbiAgICBjb25zdCB4eVBsYW5lTWF0ZXJpYWwgPSBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsKHRoaXMuX19lbmdpbmUpO1xuICAgIHh5UGxhbmVNYXRlcmlhbC5hbHBoYU1vZGUgPSBBbHBoYU1vZGUuQmxlbmQ7XG4gICAgc2V0UGFyYW1CeU5hbWUoeHlQbGFuZU1hdGVyaWFsLCAnZGlmZnVzZUNvbG9yRmFjdG9yJywgVmVjdG9yNC5mcm9tQ29weUFycmF5NChbMCwgMCwgMC41LCAwXSkpO1xuICAgIGNvbnN0IHh5UGxhbmVNZXNoID0gbmV3IE1lc2godGhpcy5fX2VuZ2luZSk7XG4gICAgY29uc3QgeHlQbGFuZVByaW1pdGl2ZSA9IG5ldyBQbGFuZSh0aGlzLl9fZW5naW5lKTtcbiAgICB4eVBsYW5lUHJpbWl0aXZlLmdlbmVyYXRlKHtcbiAgICAgIHdpZHRoOiAxMDAwMDAsXG4gICAgICBoZWlnaHQ6IDEwMDAwMCxcbiAgICAgIHVTcGFuOiAxLFxuICAgICAgdlNwYW46IDEsXG4gICAgICBpc1VWUmVwZWF0OiB0cnVlLFxuICAgICAgZmxpcFRleHR1cmVDb29yZGluYXRlWTogZmFsc2UsXG4gICAgICBtYXRlcmlhbDogeHlQbGFuZU1hdGVyaWFsLFxuICAgIH0pO1xuICAgIHh5UGxhbmVNZXNoLmFkZFByaW1pdGl2ZSh4eVBsYW5lUHJpbWl0aXZlKTtcbiAgICB4eVBsYW5lRW50aXR5LmdldE1lc2goKS5zZXRNZXNoKHh5UGxhbmVNZXNoKTtcblxuICAgIC8vIFlaIHBsYW5lXG4gICAgY29uc3QgeXpQbGFuZUVudGl0eSA9IGNyZWF0ZU1lc2hFbnRpdHkodGhpcy5fX2VuZ2luZSk7XG4gICAgeXpQbGFuZUVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1RyYW5zbGF0aW9uR2l6bW9feXpQbGFuZScsIHRydWUpO1xuICAgIHl6UGxhbmVFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZSA9IGZhbHNlO1xuICAgIHl6UGxhbmVFbnRpdHkuZ2V0VHJhbnNmb3JtKCkubG9jYWxFdWxlckFuZ2xlcyA9IFZlY3RvcjMuZnJvbUNvcHkzKDAsIDAsIE1hdGhVdGlsLmRlZ3JlZVRvUmFkaWFuKDkwKSk7XG4gICAgY29uc3QgeXpQbGFuZU1hdGVyaWFsID0gY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCh0aGlzLl9fZW5naW5lKTtcbiAgICB5elBsYW5lTWF0ZXJpYWwuYWxwaGFNb2RlID0gQWxwaGFNb2RlLkJsZW5kO1xuICAgIHNldFBhcmFtQnlOYW1lKHl6UGxhbmVNYXRlcmlhbCwgJ2RpZmZ1c2VDb2xvckZhY3RvcicsIFZlY3RvcjQuZnJvbUNvcHlBcnJheTQoWzAuNSwgMCwgMCwgMF0pKTtcbiAgICBjb25zdCB5elBsYW5lTWVzaCA9IG5ldyBNZXNoKHRoaXMuX19lbmdpbmUpO1xuICAgIGNvbnN0IHl6UGxhbmVQcmltaXRpdmUgPSBuZXcgUGxhbmUodGhpcy5fX2VuZ2luZSk7XG4gICAgeXpQbGFuZVByaW1pdGl2ZS5nZW5lcmF0ZSh7XG4gICAgICB3aWR0aDogMTAwMDAwLFxuICAgICAgaGVpZ2h0OiAxMDAwMDAsXG4gICAgICB1U3BhbjogMSxcbiAgICAgIHZTcGFuOiAxLFxuICAgICAgaXNVVlJlcGVhdDogdHJ1ZSxcbiAgICAgIGZsaXBUZXh0dXJlQ29vcmRpbmF0ZVk6IGZhbHNlLFxuICAgICAgbWF0ZXJpYWw6IHl6UGxhbmVNYXRlcmlhbCxcbiAgICB9KTtcbiAgICB5elBsYW5lTWVzaC5hZGRQcmltaXRpdmUoeXpQbGFuZVByaW1pdGl2ZSk7XG4gICAgeXpQbGFuZUVudGl0eS5nZXRNZXNoKCkuc2V0TWVzaCh5elBsYW5lTWVzaCk7XG5cbiAgICAvLyBaWCBwbGFuZVxuICAgIGNvbnN0IHp4UGxhbmVFbnRpdHkgPSBjcmVhdGVNZXNoRW50aXR5KHRoaXMuX19lbmdpbmUpO1xuICAgIHp4UGxhbmVFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKCdUcmFuc2xhdGlvbkdpem1vX3p4UGxhbmUnLCB0cnVlKTtcbiAgICB6eFBsYW5lRW50aXR5LmdldFNjZW5lR3JhcGgoKS5pc1Zpc2libGUgPSBmYWxzZTtcbiAgICBjb25zdCB6eFBsYW5lTWF0ZXJpYWwgPSBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsKHRoaXMuX19lbmdpbmUpO1xuICAgIHNldFBhcmFtQnlOYW1lKHp4UGxhbmVNYXRlcmlhbCwgJ2RpZmZ1c2VDb2xvckZhY3RvcicsIFZlY3RvcjQuZnJvbUNvcHlBcnJheTQoWzAsIDAuNSwgMCwgMF0pKTtcbiAgICB6eFBsYW5lTWF0ZXJpYWwuYWxwaGFNb2RlID0gQWxwaGFNb2RlLkJsZW5kO1xuICAgIGNvbnN0IHp4UGxhbmVNZXNoID0gbmV3IE1lc2godGhpcy5fX2VuZ2luZSk7XG4gICAgY29uc3QgenhQbGFuZVByaW1pdGl2ZSA9IG5ldyBQbGFuZSh0aGlzLl9fZW5naW5lKTtcbiAgICB6eFBsYW5lUHJpbWl0aXZlLmdlbmVyYXRlKHtcbiAgICAgIHdpZHRoOiAxMDAwMDAsXG4gICAgICBoZWlnaHQ6IDEwMDAwMCxcbiAgICAgIHVTcGFuOiAxLFxuICAgICAgdlNwYW46IDEsXG4gICAgICBpc1VWUmVwZWF0OiB0cnVlLFxuICAgICAgZmxpcFRleHR1cmVDb29yZGluYXRlWTogZmFsc2UsXG4gICAgICBtYXRlcmlhbDogenhQbGFuZU1hdGVyaWFsLFxuICAgIH0pO1xuICAgIHp4UGxhbmVNZXNoLmFkZFByaW1pdGl2ZSh6eFBsYW5lUHJpbWl0aXZlKTtcbiAgICB6eFBsYW5lRW50aXR5LmdldE1lc2goKS5zZXRNZXNoKHp4UGxhbmVNZXNoKTtcblxuICAgIC8vIEdyb3VwIGVudGl0eVxuICAgIGNvbnN0IGdyb3VwRW50aXR5ID0gY3JlYXRlR3JvdXBFbnRpdHkodGhpcy5fX2VuZ2luZSk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgZ3JvdXBFbnRpdHksXG4gICAgICB4Q3ViZUVudGl0eSxcbiAgICAgIHlDdWJlRW50aXR5LFxuICAgICAgekN1YmVFbnRpdHksXG4gICAgICB4Q3ViZU1lc2gsXG4gICAgICB5Q3ViZU1lc2gsXG4gICAgICB6Q3ViZU1lc2gsXG4gICAgICB4Q3ViZVByaW1pdGl2ZSxcbiAgICAgIHlDdWJlUHJpbWl0aXZlLFxuICAgICAgekN1YmVQcmltaXRpdmUsXG4gICAgICB4Q3ViZU1hdGVyaWFsLFxuICAgICAgeUN1YmVNYXRlcmlhbCxcbiAgICAgIHpDdWJlTWF0ZXJpYWwsXG4gICAgICB4Q29uZUVudGl0eSxcbiAgICAgIHlDb25lRW50aXR5LFxuICAgICAgekNvbmVFbnRpdHksXG4gICAgICB4eVBsYW5lRW50aXR5LFxuICAgICAgeXpQbGFuZUVudGl0eSxcbiAgICAgIHp4UGxhbmVFbnRpdHksXG4gICAgICB4eVBsYW5lTWVzaCxcbiAgICAgIHl6UGxhbmVNZXNoLFxuICAgICAgenhQbGFuZU1lc2gsXG4gICAgICB4eVBsYW5lUHJpbWl0aXZlLFxuICAgICAgeXpQbGFuZVByaW1pdGl2ZSxcbiAgICAgIHp4UGxhbmVQcmltaXRpdmUsXG4gICAgICB4eVBsYW5lTWF0ZXJpYWwsXG4gICAgICB5elBsYW5lTWF0ZXJpYWwsXG4gICAgICB6eFBsYW5lTWF0ZXJpYWwsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBnaXptbydzIHRyYW5zZm9ybSBhbmQgdmlzdWFsIHN0YXRlIGVhY2ggZnJhbWUuXG4gICAqIFBvc2l0aW9ucyB0aGUgZ2l6bW8gYXQgdGhlIHRhcmdldCdzIGxvY2F0aW9uLCBzY2FsZXMgaXQgYXBwcm9wcmlhdGVseSxcbiAgICogYW5kIGFwcGxpZXMgYW55IG9uZ29pbmcgdHJhbnNsYXRpb24gb3BlcmF0aW9ucy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfdXBkYXRlKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9fdG9wRW50aXR5ID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3Qgc2cgPSB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKSE7XG4gICAgY29uc3QgYWFiYiA9IHNnLndvcmxkTWVyZ2VkQUFCQldpdGhTa2VsZXRhbDtcbiAgICAvLyBHaXptbyBlbnRpdGllcyBhcmUgYXR0YWNoZWQgd2l0aCB0b01ha2VXb3JsZE1hdHJpeFRoZVNhbWVBc0xvY2FsTWF0cml4ID0gdHJ1ZSxcbiAgICAvLyBzbyBsb2NhbCB2YWx1ZXMgYXJlIHdvcmxkIHZhbHVlcyBoZXJlLlxuICAgIGNvbnN0IHdvcmxkUG9zaXRpb24gPSBhYWJiLmlzVmFuaWxsYSgpID8gc2cucG9zaXRpb24gOiBhYWJiLmNlbnRlclBvaW50O1xuICAgIGNvbnN0IHRyYW5zZm9ybSA9IHRoaXMuX190b3BFbnRpdHkuZ2V0VHJhbnNmb3JtKCkhO1xuICAgIHRyYW5zZm9ybS5sb2NhbFBvc2l0aW9uID0gd29ybGRQb3NpdGlvbjtcblxuICAgIC8vIEtlZXAgdGhlIGdpem1vIGF0IGEgY29uc3RhbnQgc2l6ZSBvbiBzY3JlZW4gcmVnYXJkbGVzcyBvZiB0aGUgdGFyZ2V0IHNpemUuXG4gICAgY29uc3Qgc2NhbGUgPSBHaXptby5fX2NhbGNTY3JlZW5TcGFjZVNjYWxlKHRoaXMuX19lbmdpbmUsIHdvcmxkUG9zaXRpb24sIFRyYW5zbGF0aW9uR2l6bW8uX19zY3JlZW5TcGFjZVJhdGlvKTtcbiAgICB0cmFuc2Zvcm0ubG9jYWxTY2FsZSA9IFZlY3RvcjMuZnJvbUNvcHkzKHNjYWxlLCBzY2FsZSwgc2NhbGUpO1xuICAgIC8vIFJlZmxlY3QgdGhlIG5ldyBzY2FsZSBpbiB0aGUgc2FtZSBmcmFtZS4gVGhlIFJlbmRlciBzdGFnZSB1cGxvYWRzIHRoZSBpbnN0YW5jZSBkYXRhXG4gICAgLy8gYmVmb3JlIHRoZSBtYXRyaWNlcyB3b3VsZCBiZSByZWNhbGN1bGF0ZWQgbGF6aWx5LCBzbyBtYXRlcmlhbGl6ZSB0aGVtIG5vdy5cbiAgICB0aGlzLl9fdXBkYXRlV29ybGRNYXRyaWNlc09mU3VidHJlZSgpO1xuXG4gICAgaWYgKHRoaXMuX19pc1BvaW50ZXJEb3duKSB7XG4gICAgICBpZiAodGhpcy5fX2xhdGVzdFRhcmdldEVudGl0eSA9PT0gdGhpcy5fX3RhcmdldCkge1xuICAgICAgICB0aGlzLl9fdGFyZ2V0LmdldFRyYW5zZm9ybSgpLmxvY2FsUG9zaXRpb24gPSB0aGlzLl9fZGVsdGFQb2ludDtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvLy9cbiAgLy8vXG4gIC8vLyBQcml2YXRlIFN0YXRpYyBNZW1iZXJzXG4gIC8vL1xuICAvLy9cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgcHJpbWl0aXZlIGZvciBsaW5lLWJhc2VkIGdpem1vIHZpc3VhbGl6YXRpb24uXG4gICAqIENyZWF0ZXMgZ2VvbWV0cnkgZm9yIFgsIFksIGFuZCBaIGF4aXMgbGluZXMgd2l0aCBhcHByb3ByaWF0ZSBjb2xvcnMuXG4gICAqIEByZXR1cm5zIEEgcHJpbWl0aXZlIGNvbnRhaW5pbmcgdGhlIGxpbmUgZ2VvbWV0cnkgZm9yIHRoZSBnaXptbyBheGVzXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dlbmVyYXRlUHJpbWl0aXZlKGVuZ2luZTogRW5naW5lKTogUHJpbWl0aXZlIHtcbiAgICBjb25zdCBwb3NpdGlvbnMgPSBuZXcgRmxvYXQzMkFycmF5KFtcbiAgICAgIC8vIFggYXhpc1xuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgdGhpcy5fX2xlbmd0aCxcbiAgICAgIDAsXG4gICAgICAwLFxuXG4gICAgICAvLyBZIGF4aXNcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICB0aGlzLl9fbGVuZ3RoLFxuICAgICAgMCxcblxuICAgICAgLy8gWiBheGlzXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIHRoaXMuX19sZW5ndGgsXG4gICAgXSk7XG5cbiAgICBjb25zdCBjb2xvciA9IG5ldyBGbG9hdDMyQXJyYXkoW1xuICAgICAgLy8gWCBheGlzIGFzIFJlZFxuICAgICAgMSwgMCwgMCwgMSwgMCwgMCxcblxuICAgICAgLy8gWSBheGlzIGFzIEdyZWVuXG4gICAgICAwLCAxLCAwLCAwLCAxLCAwLFxuXG4gICAgICAvLyBaIGF4aXMgYXMgQmx1ZVxuICAgICAgMCwgMCwgMSwgMCwgMCwgMSxcbiAgICBdKTtcblxuICAgIGNvbnN0IHByaW1pdGl2ZSA9IFByaW1pdGl2ZS5jcmVhdGVQcmltaXRpdmUoZW5naW5lLCB7XG4gICAgICBhdHRyaWJ1dGVTZW1hbnRpY3M6IFtWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaLCBWZXJ0ZXhBdHRyaWJ1dGUuQ29sb3IwLlhZWl0sXG4gICAgICBhdHRyaWJ1dGVzOiBbcG9zaXRpb25zLCBjb2xvcl0sXG4gICAgICBwcmltaXRpdmVNb2RlOiBQcmltaXRpdmVNb2RlLkxpbmVzLFxuICAgIH0pO1xuXG4gICAgcmV0dXJuIHByaW1pdGl2ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGVzIHBvaW50ZXIgZG93biBldmVudHMgZm9yIHN0YXJ0aW5nIGdpem1vIGludGVyYWN0aW9uLlxuICAgKiBEZXRlcm1pbmVzIHdoaWNoIGF4aXMgd2FzIGNsaWNrZWQsIHNldHMgdXAgdGhlIGluaXRpYWwgc3RhdGUgZm9yIGRyYWdnaW5nLFxuICAgKiBhbmQgY29uZmlndXJlcyB0aGUgY29vcmRpbmF0ZSBzcGFjZSB0cmFuc2Zvcm1hdGlvbiBtYXRyaWNlcy5cbiAgICogQHBhcmFtIGV2dCAtIFRoZSBwb2ludGVyIGV2ZW50IGNvbnRhaW5pbmcgY2xpY2sgaW5mb3JtYXRpb25cbiAgICovXG4gIHByaXZhdGUgX19vblBvaW50ZXJEb3duKGV2dDogUG9pbnRlckV2ZW50KSB7XG4gICAgdGhpcy5fX2lzUG9pbnRlckRvd24gPSB0cnVlO1xuICAgIFRyYW5zbGF0aW9uR2l6bW8uX19hY3RpdmVBeGlzID0gJ25vbmUnO1xuICAgIFRyYW5zbGF0aW9uR2l6bW8uX19vcmlnaW5hbFggPSBldnQuY2xpZW50WDtcbiAgICBUcmFuc2xhdGlvbkdpem1vLl9fb3JpZ2luYWxZID0gZXZ0LmNsaWVudFk7XG5cbiAgICBjb25zdCBwYXJlbnQgPSB0aGlzLl9fdGFyZ2V0LmdldFNjZW5lR3JhcGgoKS5wYXJlbnQ7XG4gICAgbGV0IHdvcmxkTWF0cml4OiBJTWF0cml4NDQgPSBNYXRyaXg0NC5pZGVudGl0eSgpO1xuICAgIGlmIChJcy5leGlzdChwYXJlbnQpKSB7XG4gICAgICB3b3JsZE1hdHJpeCA9IHBhcmVudC5tYXRyaXhJbm5lci5nZXRSb3RhdGUoKTtcbiAgICB9XG4gICAgY29uc3Qgc2NhbGVWZWMgPSBWZWN0b3IzLm9uZSgpOyAvL3RoaXMuX190YXJnZXQuZ2V0U2NlbmVHcmFwaCgpLndvcmxkTWF0cml4LmdldFNjYWxlKCk7XG4gICAgbGV0IHJvdE1hdCA9IE1hdHJpeDMzLmZyb21Db3B5OVJvd01ham9yKFxuICAgICAgc2NhbGVWZWMueCAqIHdvcmxkTWF0cml4Lm0wMCxcbiAgICAgIHNjYWxlVmVjLnggKiB3b3JsZE1hdHJpeC5tMDEsXG4gICAgICBzY2FsZVZlYy54ICogd29ybGRNYXRyaXgubTAyLFxuICAgICAgc2NhbGVWZWMueSAqIHdvcmxkTWF0cml4Lm0xMCxcbiAgICAgIHNjYWxlVmVjLnkgKiB3b3JsZE1hdHJpeC5tMTEsXG4gICAgICBzY2FsZVZlYy55ICogd29ybGRNYXRyaXgubTEyLFxuICAgICAgc2NhbGVWZWMueiAqIHdvcmxkTWF0cml4Lm0yMCxcbiAgICAgIHNjYWxlVmVjLnogKiB3b3JsZE1hdHJpeC5tMjEsXG4gICAgICBzY2FsZVZlYy56ICogd29ybGRNYXRyaXgubTIyXG4gICAgKTtcblxuICAgIGlmIChUcmFuc2xhdGlvbkdpem1vLl9fc3BhY2UgPT09ICdsb2NhbCcpIHtcbiAgICAgIHJvdE1hdCA9IE1hdHJpeDMzLnRyYW5zcG9zZShyb3RNYXQpIGFzIE1hdHJpeDMzO1xuICAgIH0gZWxzZSBpZiAoVHJhbnNsYXRpb25HaXptby5fX3NwYWNlID09PSAnd29ybGQnKSB7XG4gICAgICByb3RNYXQgPSBNdXRhYmxlTWF0cml4MzMuaWRlbnRpdHkoKTtcbiAgICB9XG5cbiAgICBjb25zdCB7IHhSZXN1bHQsIHlSZXN1bHQsIHpSZXN1bHQgfSA9IFRyYW5zbGF0aW9uR2l6bW8uY2FzdFJheSh0aGlzLl9fZW5naW5lLCBldnQpO1xuICAgIGxldCBheGlzUGlja2VkID0gZmFsc2U7XG4gICAgaWYgKHhSZXN1bHQucmVzdWx0KSB7XG4gICAgICBhc3NlcnRFeGlzdCh4UmVzdWx0LmRhdGEpO1xuICAgICAgdGhpcy5fX3BpY2tTdGF0ZWRQb2ludCA9IHJvdE1hdC5tdWx0aXBseVZlY3Rvcih4UmVzdWx0LmRhdGEucG9zaXRpb24uY2xvbmUoKSk7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5kZWJ1ZyhgRG93bjoke3RoaXMuX19waWNrU3RhdGVkUG9pbnQudG9TdHJpbmdBcHByb3hpbWF0ZWx5KCl9YCk7XG4gICAgICBUcmFuc2xhdGlvbkdpem1vLl9fYWN0aXZlQXhpcyA9ICd4JztcbiAgICAgIGF4aXNQaWNrZWQgPSB0cnVlO1xuICAgIH1cbiAgICBpZiAoeVJlc3VsdC5yZXN1bHQpIHtcbiAgICAgIGFzc2VydEV4aXN0KHlSZXN1bHQuZGF0YSk7XG4gICAgICB0aGlzLl9fcGlja1N0YXRlZFBvaW50ID0gcm90TWF0Lm11bHRpcGx5VmVjdG9yKHlSZXN1bHQuZGF0YS5wb3NpdGlvbi5jbG9uZSgpKTtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmRlYnVnKGBEb3duOiR7dGhpcy5fX3BpY2tTdGF0ZWRQb2ludC50b1N0cmluZ0FwcHJveGltYXRlbHkoKX1gKTtcbiAgICAgIFRyYW5zbGF0aW9uR2l6bW8uX19hY3RpdmVBeGlzID0gJ3knO1xuICAgICAgYXhpc1BpY2tlZCA9IHRydWU7XG4gICAgfVxuICAgIGlmICh6UmVzdWx0LnJlc3VsdCkge1xuICAgICAgYXNzZXJ0RXhpc3QoelJlc3VsdC5kYXRhKTtcbiAgICAgIHRoaXMuX19waWNrU3RhdGVkUG9pbnQgPSByb3RNYXQubXVsdGlwbHlWZWN0b3IoelJlc3VsdC5kYXRhLnBvc2l0aW9uLmNsb25lKCkpO1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZGVidWcoYERvd246JHt0aGlzLl9fcGlja1N0YXRlZFBvaW50LnRvU3RyaW5nQXBwcm94aW1hdGVseSgpfWApO1xuICAgICAgVHJhbnNsYXRpb25HaXptby5fX2FjdGl2ZUF4aXMgPSAneic7XG4gICAgICBheGlzUGlja2VkID0gdHJ1ZTtcbiAgICB9XG5cbiAgICBpZiAoVHJhbnNsYXRpb25HaXptby5fX2FjdGl2ZUF4aXMgPT09ICdub25lJyB8fCBheGlzUGlja2VkID09PSBmYWxzZSkge1xuICAgICAgdGhpcy5fX2lzUG9pbnRlckRvd24gPSBmYWxzZTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBPbmx5IHByZXZlbnQgZGVmYXVsdCBhZnRlciBjb25maXJtaW5nIGFuIGF4aXMgd2FzIHBpY2tlZFxuICAgIC8vIFRoaXMgYWxsb3dzIGNhbWVyYSBjb250cm9sbGVyIHRvIGhhbmRsZSBldmVudHMgd2hlbiBnaXptbyBpcyBub3QgYmVpbmcgdXNlZFxuICAgIGV2dC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIHRoaXMuX19kaXNhYmxlQ2FtZXJhQ29udHJvbGxlcigpO1xuXG4gICAgaWYgKHRoaXMuX19sYXRlc3RUYXJnZXRFbnRpdHkgPT09IHRoaXMuX190YXJnZXQpIHtcbiAgICAgIHRoaXMuX190YXJnZXRQb2ludEJhY2t1cCA9IHRoaXMuX190YXJnZXQuZ2V0VHJhbnNmb3JtKCkubG9jYWxQb3NpdGlvbjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlcyBwb2ludGVyIG1vdmUgZXZlbnRzIGR1cmluZyBnaXptbyBpbnRlcmFjdGlvbi5cbiAgICogQ2FsY3VsYXRlcyB0aGUgdHJhbnNsYXRpb24gZGVsdGEgYmFzZWQgb24gbW91c2UgbW92ZW1lbnQgYW5kIHRoZSBhY3RpdmUgYXhpcyxcbiAgICogcGVyZm9ybXMgY29vcmRpbmF0ZSBzcGFjZSB0cmFuc2Zvcm1hdGlvbnMsIGFuZCB1cGRhdGVzIHRoZSB0YXJnZXQgb2JqZWN0J3MgcG9zaXRpb24uXG4gICAqIEBwYXJhbSBldnQgLSBUaGUgcG9pbnRlciBldmVudCBjb250YWluaW5nIG1vdmVtZW50IGluZm9ybWF0aW9uXG4gICAqL1xuICBwcml2YXRlIF9fb25Qb2ludGVyTW92ZShldnQ6IFBvaW50ZXJFdmVudCkge1xuICAgIGV2dC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIGlmIChJcy5mYWxzZSh0aGlzLl9faXNQb2ludGVyRG93bikpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCByZXNvdXJjZXMgPSBUcmFuc2xhdGlvbkdpem1vLl9fZ2V0UmVzb3VyY2VzKHRoaXMuX19lbmdpbmUpO1xuICAgIGlmICghcmVzb3VyY2VzKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgcmVjdCA9IChldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCB3aWR0aCA9IChldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5jbGllbnRXaWR0aDtcbiAgICBjb25zdCBoZWlnaHQgPSAoZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudCkuY2xpZW50SGVpZ2h0O1xuICAgIGNvbnN0IHggPSBldnQuY2xpZW50WCAtIHJlY3QubGVmdDtcbiAgICBjb25zdCB5ID0gcmVjdC5oZWlnaHQgLSAoZXZ0LmNsaWVudFkgLSByZWN0LnRvcCk7XG4gICAgY29uc3Qgdmlld3BvcnQgPSBWZWN0b3I0LmZyb21Db3B5NCgwLCAwLCB3aWR0aCwgaGVpZ2h0KSBhcyBWZWN0b3I0O1xuICAgIGNvbnN0IGFjdGl2ZUNhbWVyYSA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoXG4gICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50IHwgdW5kZWZpbmVkO1xuXG4gICAgY29uc3QgcGFyZW50ID0gdGhpcy5fX3RhcmdldC5nZXRTY2VuZUdyYXBoKCkucGFyZW50O1xuICAgIGxldCB3b3JsZE1hdHJpeDogSU1hdHJpeDQ0ID0gTWF0cml4NDQuaWRlbnRpdHkoKTtcbiAgICBpZiAoSXMuZXhpc3QocGFyZW50KSkge1xuICAgICAgd29ybGRNYXRyaXggPSBwYXJlbnQubWF0cml4SW5uZXIuZ2V0Um90YXRlKCk7XG4gICAgfVxuICAgIGNvbnN0IHNjYWxlVmVjID0gVmVjdG9yMy5vbmUoKTtcbiAgICBsZXQgcm90TWF0ID0gTWF0cml4MzMuZnJvbUNvcHk5Um93TWFqb3IoXG4gICAgICBzY2FsZVZlYy54ICogd29ybGRNYXRyaXgubTAwLFxuICAgICAgc2NhbGVWZWMueCAqIHdvcmxkTWF0cml4Lm0wMSxcbiAgICAgIHNjYWxlVmVjLnggKiB3b3JsZE1hdHJpeC5tMDIsXG4gICAgICBzY2FsZVZlYy55ICogd29ybGRNYXRyaXgubTEwLFxuICAgICAgc2NhbGVWZWMueSAqIHdvcmxkTWF0cml4Lm0xMSxcbiAgICAgIHNjYWxlVmVjLnkgKiB3b3JsZE1hdHJpeC5tMTIsXG4gICAgICBzY2FsZVZlYy56ICogd29ybGRNYXRyaXgubTIwLFxuICAgICAgc2NhbGVWZWMueiAqIHdvcmxkTWF0cml4Lm0yMSxcbiAgICAgIHNjYWxlVmVjLnogKiB3b3JsZE1hdHJpeC5tMjJcbiAgICApO1xuICAgIGlmIChUcmFuc2xhdGlvbkdpem1vLl9fc3BhY2UgPT09ICdsb2NhbCcpIHtcbiAgICAgIHJvdE1hdCA9IE1hdHJpeDMzLnRyYW5zcG9zZShyb3RNYXQpIGFzIE1hdHJpeDMzO1xuICAgIH0gZWxzZSBpZiAoVHJhbnNsYXRpb25HaXptby5fX3NwYWNlID09PSAnd29ybGQnKSB7XG4gICAgICByb3RNYXQgPSBNdXRhYmxlTWF0cml4MzMuaWRlbnRpdHkoKTtcbiAgICB9XG4gICAgbGV0IHBpY2tJbk1vdmluZ1BvaW50OiBWZWN0b3IzID0gdGhpcy5fX3BpY2tTdGF0ZWRQb2ludC5jbG9uZSgpO1xuICAgIGlmIChUcmFuc2xhdGlvbkdpem1vLl9fYWN0aXZlQXhpcyA9PT0gJ3gnKSB7XG4gICAgICBjb25zdCB4UmVzdWx0ID0gcmVzb3VyY2VzLnh5UGxhbmVFbnRpdHkuZ2V0TWVzaCgpLmNhc3RSYXlGcm9tU2NyZWVuSW5Xb3JsZCh4LCB5LCBhY3RpdmVDYW1lcmEhLCB2aWV3cG9ydCwgMC4wKTtcbiAgICAgIGlmICh4UmVzdWx0LnJlc3VsdCkge1xuICAgICAgICBhc3NlcnRFeGlzdCh4UmVzdWx0LmRhdGEpO1xuICAgICAgICBjb25zdCBwb3NpdGlvbiA9IHJvdE1hdC5tdWx0aXBseVZlY3Rvcih4UmVzdWx0LmRhdGEucG9zaXRpb24pO1xuICAgICAgICBwaWNrSW5Nb3ZpbmdQb2ludCA9IFZlY3RvcjMuZnJvbUNvcHkzKHBvc2l0aW9uLngsIHBpY2tJbk1vdmluZ1BvaW50LnksIHBpY2tJbk1vdmluZ1BvaW50LnopO1xuICAgICAgICAvLyBjb25zb2xlLmxvZygnTW92ZTonICsgeFJlc3VsdC5kYXRhLnBvc2l0aW9uLnRvU3RyaW5nQXBwcm94aW1hdGVseSgpKTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKFRyYW5zbGF0aW9uR2l6bW8uX19hY3RpdmVBeGlzID09PSAneScpIHtcbiAgICAgIGNvbnN0IHlSZXN1bHQgPSByZXNvdXJjZXMueHlQbGFuZUVudGl0eS5nZXRNZXNoKCkuY2FzdFJheUZyb21TY3JlZW5JbldvcmxkKHgsIHksIGFjdGl2ZUNhbWVyYSEsIHZpZXdwb3J0LCAwLjApO1xuICAgICAgaWYgKHlSZXN1bHQucmVzdWx0KSB7XG4gICAgICAgIGFzc2VydEV4aXN0KHlSZXN1bHQuZGF0YSk7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uID0gcm90TWF0Lm11bHRpcGx5VmVjdG9yKHlSZXN1bHQuZGF0YS5wb3NpdGlvbik7XG4gICAgICAgIHBpY2tJbk1vdmluZ1BvaW50ID0gVmVjdG9yMy5mcm9tQ29weTMocGlja0luTW92aW5nUG9pbnQueCwgcG9zaXRpb24ueSwgcGlja0luTW92aW5nUG9pbnQueik7XG4gICAgICAgIC8vIGNvbnNvbGUubG9nKCdNb3ZlOicgKyB5UmVzdWx0LmRhdGEucG9zaXRpb24udG9TdHJpbmdBcHByb3hpbWF0ZWx5KCkpO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoVHJhbnNsYXRpb25HaXptby5fX2FjdGl2ZUF4aXMgPT09ICd6Jykge1xuICAgICAgY29uc3QgelJlc3VsdCA9IHJlc291cmNlcy55elBsYW5lRW50aXR5LmdldE1lc2goKS5jYXN0UmF5RnJvbVNjcmVlbkluV29ybGQoeCwgeSwgYWN0aXZlQ2FtZXJhISwgdmlld3BvcnQsIDAuMCk7XG4gICAgICBpZiAoelJlc3VsdC5yZXN1bHQpIHtcbiAgICAgICAgYXNzZXJ0RXhpc3QoelJlc3VsdC5kYXRhKTtcbiAgICAgICAgY29uc3QgcG9zaXRpb24gPSByb3RNYXQubXVsdGlwbHlWZWN0b3IoelJlc3VsdC5kYXRhLnBvc2l0aW9uKTtcbiAgICAgICAgcGlja0luTW92aW5nUG9pbnQgPSBWZWN0b3IzLmZyb21Db3B5MyhwaWNrSW5Nb3ZpbmdQb2ludC54LCBwaWNrSW5Nb3ZpbmdQb2ludC55LCBwb3NpdGlvbi56KTtcbiAgICAgICAgLy8gY29uc29sZS5sb2coJ01vdmU6JyArIHpSZXN1bHQuZGF0YS5wb3NpdGlvbi50b1N0cmluZ0FwcHJveGltYXRlbHkoKSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgZGVsdGFWZWN0b3IzID0gVmVjdG9yMy5zdWJ0cmFjdFRvKHBpY2tJbk1vdmluZ1BvaW50LCB0aGlzLl9fcGlja1N0YXRlZFBvaW50LCBUcmFuc2xhdGlvbkdpem1vLl9fdG1wVmVjdG9yM18wKTtcblxuICAgIGlmIChkZWx0YVZlY3RvcjMubGVuZ3RoKCkgPT09IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBMb2dnZXIuZGVmYXVsdC5kZWJ1ZyhgJHt0aGlzLl9fdGFyZ2V0LnVuaXF1ZU5hbWV9OiAke2RlbHRhVmVjdG9yMy50b1N0cmluZ0FwcHJveGltYXRlbHkoKX1gKTtcblxuICAgIGlmIChUcmFuc2xhdGlvbkdpem1vLl9fc3BhY2UgPT09ICdsb2NhbCcpIHtcbiAgICAgIHRoaXMuX19kZWx0YVBvaW50ID0gVmVjdG9yMy5hZGRUbyhkZWx0YVZlY3RvcjMsIHRoaXMuX190YXJnZXRQb2ludEJhY2t1cCwgVHJhbnNsYXRpb25HaXptby5fX3RtcFZlY3RvcjNfMSk7XG4gICAgfSBlbHNlIGlmIChUcmFuc2xhdGlvbkdpem1vLl9fc3BhY2UgPT09ICd3b3JsZCcpIHtcbiAgICAgIGNvbnN0IHBhcmVudCA9IHRoaXMuX190YXJnZXQuZ2V0U2NlbmVHcmFwaCgpLnBhcmVudDtcbiAgICAgIGxldCBkZWx0YUluTG9jYWw6IElWZWN0b3IzID0gZGVsdGFWZWN0b3IzO1xuICAgICAgaWYgKElzLmV4aXN0KHBhcmVudCkpIHtcbiAgICAgICAgY29uc3QgcGFyZW50Um90YXRpb24gPSBwYXJlbnQuZ2V0UXVhdGVybmlvblJlY3Vyc2l2ZWx5VG8oVHJhbnNsYXRpb25HaXptby5fX3RtcFF1YXRlcm5pb25fMCk7XG4gICAgICAgIGNvbnN0IGludmVyc2VQYXJlbnRSb3RhdGlvbiA9IFF1YXRlcm5pb24uaW52ZXJ0VG8ocGFyZW50Um90YXRpb24sIFRyYW5zbGF0aW9uR2l6bW8uX190bXBRdWF0ZXJuaW9uXzEpO1xuICAgICAgICBkZWx0YUluTG9jYWwgPSBpbnZlcnNlUGFyZW50Um90YXRpb24udHJhbnNmb3JtVmVjdG9yM1RvKGRlbHRhVmVjdG9yMywgVHJhbnNsYXRpb25HaXptby5fX3RtcFZlY3RvcjNfMik7XG4gICAgICB9XG4gICAgICB0aGlzLl9fZGVsdGFQb2ludCA9IFZlY3RvcjMuYWRkVG8odGhpcy5fX3RhcmdldFBvaW50QmFja3VwLCBkZWx0YUluTG9jYWwsIFRyYW5zbGF0aW9uR2l6bW8uX190bXBWZWN0b3IzXzEpO1xuICAgIH1cblxuICAgIHRoaXMuX3VwZGF0ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEhhbmRsZXMgcG9pbnRlciB1cCBldmVudHMgdG8gZW5kIGdpem1vIGludGVyYWN0aW9uLlxuICAgKiBSZXNldHMgdGhlIGdpem1vIHN0YXRlLCByZS1lbmFibGVzIGNhbWVyYSBjb250cm9scywgYW5kIGZpbmFsaXplc1xuICAgKiB0aGUgdHJhbnNsYXRpb24gb3BlcmF0aW9uLlxuICAgKiBAcGFyYW0gZXZ0IC0gVGhlIHBvaW50ZXIgZXZlbnQgY29udGFpbmluZyByZWxlYXNlIGluZm9ybWF0aW9uXG4gICAqL1xuICBwcml2YXRlIF9fb25Qb2ludGVyVXAoZXZ0OiBQb2ludGVyRXZlbnQpIHtcbiAgICBldnQucHJldmVudERlZmF1bHQoKTtcbiAgICB0aGlzLl9faXNQb2ludGVyRG93biA9IGZhbHNlO1xuICAgIFRyYW5zbGF0aW9uR2l6bW8uX19hY3RpdmVBeGlzID0gJ25vbmUnO1xuICAgIHRoaXMuX19lbmFibGVDYW1lcmFDb250cm9sbGVySWZOZWVkZWQoKTtcblxuICAgIGlmICh0aGlzLl9fbGF0ZXN0VGFyZ2V0RW50aXR5ID09PSB0aGlzLl9fdGFyZ2V0KSB7XG4gICAgICB0aGlzLl9fdGFyZ2V0UG9pbnRCYWNrdXAgPSB0aGlzLl9fdGFyZ2V0LmdldFRyYW5zZm9ybSgpLmxvY2FsUG9zaXRpb247XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2Rpc2FibGVDYW1lcmFDb250cm9sbGVyKCkge1xuICAgIGlmICh0aGlzLl9faXNDYW1lcmFDb250cm9sbGVyRGlzYWJsZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgSW5wdXRNYW5hZ2VyLmRpc2FibGVDYW1lcmFDb250cm9sbGVyKCk7XG4gICAgdGhpcy5fX2lzQ2FtZXJhQ29udHJvbGxlckRpc2FibGVkID0gdHJ1ZTtcbiAgfVxuXG4gIHByaXZhdGUgX19lbmFibGVDYW1lcmFDb250cm9sbGVySWZOZWVkZWQoKSB7XG4gICAgaWYgKCF0aGlzLl9faXNDYW1lcmFDb250cm9sbGVyRGlzYWJsZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgSW5wdXRNYW5hZ2VyLmVuYWJsZUNhbWVyYUNvbnRyb2xsZXIoKTtcbiAgICB0aGlzLl9faXNDYW1lcmFDb250cm9sbGVyRGlzYWJsZWQgPSBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyByYXkgY2FzdGluZyBhZ2FpbnN0IHRoZSBlbnRpcmUgZ2l6bW8gZ3JvdXAgZW50aXR5LlxuICAgKiBVc2VkIGZvciBnZW5lcmFsIGludGVyc2VjdGlvbiB0ZXN0aW5nIHdpdGggdGhlIGdpem1vLlxuICAgKiBAcGFyYW0gZXZ0IC0gVGhlIHBvaW50ZXIgZXZlbnQgdG8gY2FzdCBhIHJheSBmcm9tXG4gICAqIEByZXR1cm5zIFJheSBjYXN0aW5nIHJlc3VsdCBjb250YWluaW5nIGludGVyc2VjdGlvbiBpbmZvcm1hdGlvblxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgY2FzdFJheTIoZW5naW5lOiBFbmdpbmUsIGV2dDogUG9pbnRlckV2ZW50KSB7XG4gICAgY29uc3QgcmVzb3VyY2VzID0gVHJhbnNsYXRpb25HaXptby5fX2dldFJlc291cmNlcyhlbmdpbmUpO1xuICAgIGlmICghcmVzb3VyY2VzKSB7XG4gICAgICByZXR1cm4geyByZXN1bHQ6IGZhbHNlIH07XG4gICAgfVxuICAgIGNvbnN0IHJlY3QgPSAoZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudCkuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgY29uc3Qgd2lkdGggPSAoZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudCkuY2xpZW50V2lkdGg7XG4gICAgY29uc3QgaGVpZ2h0ID0gKGV2dC50YXJnZXQgYXMgSFRNTEVsZW1lbnQpLmNsaWVudEhlaWdodDtcbiAgICBjb25zdCB4ID0gZXZ0LmNsaWVudFggLSByZWN0LmxlZnQ7XG4gICAgY29uc3QgeSA9IHJlY3QuaGVpZ2h0IC0gKGV2dC5jbGllbnRZIC0gcmVjdC50b3ApO1xuICAgIGNvbnN0IHZpZXdwb3J0ID0gVmVjdG9yNC5mcm9tQ29weTQoMCwgMCwgd2lkdGgsIGhlaWdodCkgYXMgVmVjdG9yNDtcbiAgICBjb25zdCBhY3RpdmVDYW1lcmEgPSBlbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoQ2FtZXJhQ29tcG9uZW50LCBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudChlbmdpbmUpKSBhc1xuICAgICAgfCBDYW1lcmFDb21wb25lbnRcbiAgICAgIHwgdW5kZWZpbmVkO1xuICAgIGNvbnN0IHJlc3VsdCA9IHJlc291cmNlcy5ncm91cEVudGl0eS5nZXRTY2VuZUdyYXBoKCkuY2FzdFJheUZyb21TY3JlZW4oeCwgeSwgYWN0aXZlQ2FtZXJhISwgdmlld3BvcnQsIDAuMCwgW10pO1xuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2Nhc3RGcm9tRW50aXRpZXMoXG4gICAgeDogbnVtYmVyLFxuICAgIHk6IG51bWJlcixcbiAgICBjYW1lcmE6IENhbWVyYUNvbXBvbmVudCxcbiAgICB2aWV3cG9ydDogVmVjdG9yNCxcbiAgICAuLi5lbnRpdGllczogQXJyYXk8SU1lc2hFbnRpdHkgfCB1bmRlZmluZWQ+XG4gICk6IFJheWNhc3RSZXN1bHRFeDEge1xuICAgIGxldCBjbG9zZXN0UmVzdWx0OiBSYXljYXN0UmVzdWx0RXgxID0geyByZXN1bHQ6IGZhbHNlIH07XG4gICAgZm9yIChjb25zdCBlbnRpdHkgb2YgZW50aXRpZXMpIHtcbiAgICAgIGlmIChJcy5ub3QuZXhpc3QoZW50aXR5KSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGVudGl0eS5nZXRNZXNoKCkuY2FzdFJheUZyb21TY3JlZW5JbldvcmxkKHgsIHksIGNhbWVyYSwgdmlld3BvcnQsIDAuMCk7XG4gICAgICBpZiAoIXJlc3VsdC5yZXN1bHQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBjdXJyZW50RGlzdGFuY2UgPSByZXN1bHQuZGF0YT8udCA/PyBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgICBjb25zdCBjbG9zZXN0RGlzdGFuY2UgPSBjbG9zZXN0UmVzdWx0LmRhdGE/LnQgPz8gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICAgICAgaWYgKCFjbG9zZXN0UmVzdWx0LnJlc3VsdCB8fCBjdXJyZW50RGlzdGFuY2UgPCBjbG9zZXN0RGlzdGFuY2UpIHtcbiAgICAgICAgY2xvc2VzdFJlc3VsdCA9IHJlc3VsdDtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGNsb3Nlc3RSZXN1bHQ7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybXMgcmF5IGNhc3RpbmcgYWdhaW5zdCBpbmRpdmlkdWFsIGdpem1vIGF4aXMgZW50aXRpZXMuXG4gICAqIFRlc3RzIGludGVyc2VjdGlvbiB3aXRoIFgsIFksIGFuZCBaIGF4aXMgY3ViZXMgc2VwYXJhdGVseSB0byBkZXRlcm1pbmVcbiAgICogd2hpY2ggYXhpcyB3YXMgY2xpY2tlZCBmb3IgdHJhbnNsYXRpb24uXG4gICAqIEBwYXJhbSBldnQgLSBUaGUgcG9pbnRlciBldmVudCB0byBjYXN0IGEgcmF5IGZyb21cbiAgICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgcmF5IGNhc3RpbmcgcmVzdWx0cyBmb3IgZWFjaCBheGlzICh4UmVzdWx0LCB5UmVzdWx0LCB6UmVzdWx0KVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgY2FzdFJheShlbmdpbmU6IEVuZ2luZSwgZXZ0OiBQb2ludGVyRXZlbnQpIHtcbiAgICBjb25zdCByZXNvdXJjZXMgPSBUcmFuc2xhdGlvbkdpem1vLl9fZ2V0UmVzb3VyY2VzKGVuZ2luZSk7XG4gICAgY29uc3QgZW1wdHlSZXN1bHQ6IFJheWNhc3RSZXN1bHRFeDEgPSB7IHJlc3VsdDogZmFsc2UgfTtcbiAgICBpZiAoIXJlc291cmNlcykge1xuICAgICAgcmV0dXJuIHsgeFJlc3VsdDogZW1wdHlSZXN1bHQsIHlSZXN1bHQ6IGVtcHR5UmVzdWx0LCB6UmVzdWx0OiBlbXB0eVJlc3VsdCB9O1xuICAgIH1cbiAgICBjb25zdCByZWN0ID0gKGV2dC50YXJnZXQgYXMgSFRNTEVsZW1lbnQpLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGNvbnN0IHdpZHRoID0gKGV2dC50YXJnZXQgYXMgSFRNTEVsZW1lbnQpLmNsaWVudFdpZHRoO1xuICAgIGNvbnN0IGhlaWdodCA9IChldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5jbGllbnRIZWlnaHQ7XG4gICAgY29uc3QgeCA9IGV2dC5jbGllbnRYIC0gcmVjdC5sZWZ0O1xuICAgIGNvbnN0IHkgPSByZWN0LmhlaWdodCAtIChldnQuY2xpZW50WSAtIHJlY3QudG9wKTtcbiAgICBjb25zdCB2aWV3cG9ydCA9IFZlY3RvcjQuZnJvbUNvcHk0KDAsIDAsIHdpZHRoLCBoZWlnaHQpIGFzIFZlY3RvcjQ7XG4gICAgY29uc3QgYWN0aXZlQ2FtZXJhID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KENhbWVyYUNvbXBvbmVudCwgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQoZW5naW5lKSkgYXNcbiAgICAgIHwgQ2FtZXJhQ29tcG9uZW50XG4gICAgICB8IHVuZGVmaW5lZDtcbiAgICBjb25zdCB4UmVzdWx0ID0gVHJhbnNsYXRpb25HaXptby5fX2Nhc3RGcm9tRW50aXRpZXMoXG4gICAgICB4LFxuICAgICAgeSxcbiAgICAgIGFjdGl2ZUNhbWVyYSEsXG4gICAgICB2aWV3cG9ydCxcbiAgICAgIHJlc291cmNlcy54Q3ViZUVudGl0eSxcbiAgICAgIHJlc291cmNlcy54Q29uZUVudGl0eVxuICAgICk7XG4gICAgY29uc3QgeVJlc3VsdCA9IFRyYW5zbGF0aW9uR2l6bW8uX19jYXN0RnJvbUVudGl0aWVzKFxuICAgICAgeCxcbiAgICAgIHksXG4gICAgICBhY3RpdmVDYW1lcmEhLFxuICAgICAgdmlld3BvcnQsXG4gICAgICByZXNvdXJjZXMueUN1YmVFbnRpdHksXG4gICAgICByZXNvdXJjZXMueUNvbmVFbnRpdHlcbiAgICApO1xuICAgIGNvbnN0IHpSZXN1bHQgPSBUcmFuc2xhdGlvbkdpem1vLl9fY2FzdEZyb21FbnRpdGllcyhcbiAgICAgIHgsXG4gICAgICB5LFxuICAgICAgYWN0aXZlQ2FtZXJhISxcbiAgICAgIHZpZXdwb3J0LFxuICAgICAgcmVzb3VyY2VzLnpDdWJlRW50aXR5LFxuICAgICAgcmVzb3VyY2VzLnpDb25lRW50aXR5XG4gICAgKTtcbiAgICByZXR1cm4geyB4UmVzdWx0LCB5UmVzdWx0LCB6UmVzdWx0IH07XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgdGhlIGdpem1vIGFuZCBjbGVhbnMgdXAgaXRzIHJlc291cmNlcy5cbiAgICogUmVtb3ZlcyB0aGUgZ2l6bW8gZnJvbSB0aGUgc2NlbmUgYW5kIGZyZWVzIGFzc29jaWF0ZWQgbWVtb3J5LlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9kZXN0cm95KCk6IHZvaWQge1xuICAgIHRoaXMuX19kZXN0cm95VG9wRW50aXR5KCk7XG4gIH1cblxuICAvKipcbiAgICogQ2xlYW5zIHVwIGFsbCBzdGF0aWMgcmVzb3VyY2VzIGZvciBhIHNwZWNpZmljIEVuZ2luZS5cbiAgICogVGhpcyByZW1vdmVzIHRoZSByZXNvdXJjZXMgYXNzb2NpYXRlZCB3aXRoIHRoZSBlbmdpbmUgZnJvbSB0aGUgbWFwLlxuICAgKiBAaW50ZXJuYWwgQ2FsbGVkIGZyb20gRW5naW5lLmRlc3Ryb3koKVxuICAgKi9cbiAgc3RhdGljIF9jbGVhbnVwRm9yRW5naW5lKGVuZ2luZTogRW5naW5lKTogdm9pZCB7XG4gICAgVHJhbnNsYXRpb25HaXptby5fX3Jlc291cmNlc01hcC5kZWxldGUoZW5naW5lLm9iamVjdFVJRCk7XG4gICAgVHJhbnNsYXRpb25HaXptby5fX2FjdGl2ZUF4aXMgPSAnbm9uZSc7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLHlCQUF5QjtBQUNsQyxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLFlBQVk7QUFDckIsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxZQUFZO0FBQ3JCLFNBQVMsYUFBYTtBQUd0QixTQUFTLGtCQUFrQjtBQUMzQixTQUFTLGlDQUFpQztBQUUxQyxTQUFTLHNCQUFzQjtBQUcvQixTQUFTLGdCQUFnQjtBQUN6QixTQUFTLGdCQUFnQjtBQUN6QixTQUFTLGdCQUFnQjtBQUN6QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHlCQUF5QjtBQUNsQyxTQUFTLHNCQUFzQjtBQUMvQixTQUFTLGtCQUFrQjtBQUMzQixTQUFTLGVBQWU7QUFDeEIsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsVUFBVTtBQUNuQixTQUFTLGNBQWM7QUFDdkIsU0FBUyxtQkFBbUI7QUFFNUIsU0FBUyxVQUFVLHdDQUF3QyxvQkFBb0I7QUFDL0UsU0FBUyxhQUFhO0FBNkNmLElBQU0sb0JBQU4sTUFBTSwwQkFBeUIsTUFBTTtBQUFBLEVBQXJDO0FBQUE7QUFNTCxTQUFRQSxLQUFvQixRQUFRLEtBQUs7QUFDekMsU0FBUUMsS0FBeUIsUUFBUSxLQUFLO0FBQzlDLFNBQVFDLEtBQXNCLFFBQVEsS0FBSztBQUMzQyxTQUFRQyxLQUFrQjtBQUkxQixTQUFRQyxLQUFzQixLQUFLQyxHQUFnQixLQUFLLElBQUk7QUFDNUQsU0FBUUMsS0FBc0IsS0FBS0MsR0FBZ0IsS0FBSyxJQUFJO0FBQzVELFNBQVFDLEtBQW9CLEtBQUtDLEdBQWMsS0FBSyxJQUFJO0FBQ3hELFNBQVFDLEtBQStCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWdCdkMsT0FBZUMsR0FBZSxRQUF1RDtBQUNuRixXQUFPLGtCQUFpQkMsR0FBZSxJQUFJLE9BQU8sU0FBUztBQUFBLEVBQzdEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFZQSxJQUFJLFVBQW1CO0FBQ3JCLFFBQUksS0FBS0MsTUFBZSxNQUFNO0FBQzVCLGFBQU87QUFBQSxJQUNUO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLElBQUksT0FBTyxLQUFhO0FBQ3RCLHNCQUFpQkMsS0FBVztBQUFBLEVBQzlCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLFNBQWlCO0FBQ25CLFdBQU8sa0JBQWlCQTtBQUFBLEVBQzFCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsSUFBSSxpQkFBaUIsS0FBYTtBQUNoQyxzQkFBaUJDLEtBQXFCO0FBQUEsRUFDeEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxtQkFBMkI7QUFDN0IsV0FBTyxrQkFBaUJBO0FBQUEsRUFDMUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLElBQUksVUFBVSxLQUFjO0FBQzFCLFVBQU0sWUFBWSxrQkFBaUJKLEdBQWUsS0FBS0ssQ0FBUTtBQUMvRCxRQUFJLENBQUMsV0FBVztBQUNkO0FBQUEsSUFDRjtBQUVBLFFBQUksS0FBS0MsT0FBZ0IsU0FBUyxRQUFRLE1BQU07QUFDOUMsVUFBSSxpQkFBaUI7QUFDckIsVUFBSSxHQUFHLE1BQU0sS0FBS0QsRUFBUyxPQUFPLGNBQWMsR0FBRztBQUNqRCx5QkFBaUIsS0FBS0EsRUFBUyxPQUFPO0FBQUEsTUFDeEM7QUFDQSxtQkFBYSxTQUFTLHdDQUF3QztBQUFBLFFBQzVEO0FBQUEsVUFDRSxXQUFXLFNBQVMsT0FBTztBQUFBLFVBQzNCLFNBQVMsS0FBS1o7QUFBQSxVQUNkLFNBQVMsQ0FBQztBQUFBLFVBQ1YsZUFBZTtBQUFBLFVBQ2Y7QUFBQSxRQUNGO0FBQUEsUUFDQTtBQUFBLFVBQ0UsV0FBVyxTQUFTLE1BQU07QUFBQSxVQUMxQixTQUFTLEtBQUtFO0FBQUEsVUFDZCxTQUFTLENBQUM7QUFBQSxVQUNWLGVBQWU7QUFBQSxVQUNmO0FBQUEsUUFDRjtBQUFBLFFBQ0E7QUFBQSxVQUNFLFdBQVcsU0FBUyxLQUFLO0FBQUEsVUFDekIsU0FBUyxLQUFLRTtBQUFBLFVBQ2QsU0FBUyxDQUFDO0FBQUEsVUFDVixlQUFlO0FBQUEsVUFDZjtBQUFBLFFBQ0Y7QUFBQSxRQUNBO0FBQUEsVUFDRSxXQUFXO0FBQUEsVUFDWCxTQUFTLEtBQUtBO0FBQUEsVUFDZCxTQUFTLENBQUM7QUFBQSxVQUNWLGVBQWU7QUFBQSxVQUNmO0FBQUEsUUFDRjtBQUFBLE1BQ0YsQ0FBQztBQUNELFdBQUtLLEdBQWEsY0FBYyxFQUFFLFNBQVMsVUFBVSxZQUFZLGNBQWMsQ0FBQztBQUNoRixXQUFLSyxLQUF1QixLQUFLQztBQUNqQyxVQUFJLGtCQUFpQkMsT0FBWSxTQUFTO0FBQ3hDLGNBQU0sYUFBYSxrQkFBaUJDO0FBQ3BDLGNBQU0sU0FBUyxLQUFLRixHQUFTLGNBQWMsRUFBRTtBQUM3QyxZQUFJLEdBQUcsTUFBTSxNQUFNLEdBQUc7QUFDcEIsaUJBQU8sMkJBQTJCLFVBQVU7QUFBQSxRQUM5QyxPQUFPO0FBQ0wscUJBQVcsU0FBUztBQUFBLFFBQ3RCO0FBQ0Esa0JBQVUsWUFBWSxhQUFhLEVBQUUsZ0JBQWdCO0FBQUEsTUFDdkQsV0FBVyxrQkFBaUJDLE9BQVksU0FBUztBQUMvQyxrQkFBVSxZQUFZLGFBQWEsRUFBRSxnQkFBZ0Isa0JBQWlCQyxHQUFrQixTQUFTO0FBQUEsTUFDbkc7QUFBQSxJQUNGO0FBRUEsUUFBSSxLQUFLSixPQUFnQixRQUFRLFFBQVEsT0FBTztBQUM5QyxtQkFBYSxXQUFXLHNDQUFzQztBQUM5RCxXQUFLaEIsS0FBZSxLQUFLa0IsR0FBUyxhQUFhLEVBQUU7QUFDakQsV0FBS25CLEtBQW9CLFFBQVEsS0FBSztBQUN0QyxXQUFLRyxLQUFrQjtBQUN2QixXQUFLRCxLQUFzQixLQUFLaUIsR0FBUyxhQUFhLEVBQUU7QUFDeEQsd0JBQWlCRyxLQUFlO0FBQUEsSUFDbEM7QUFFQSxpQkFBYSxVQUFVLHdDQUF3QyxHQUFHO0FBRWxFLFNBQUtDLEdBQWEsR0FBRztBQUNyQixjQUFVLGNBQWMsY0FBYyxFQUFFLFlBQVk7QUFDcEQsY0FBVSxjQUFjLGNBQWMsRUFBRSxZQUFZO0FBQ3BELGNBQVUsY0FBYyxjQUFjLEVBQUUsWUFBWTtBQUFBLEVBQ3REO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLFNBQVMsT0FBMEI7QUFDakMsc0JBQWlCSCxLQUFVO0FBQzNCLFFBQUksS0FBS0gsSUFBYTtBQUNwQixXQUFLLFlBQVk7QUFDakIsV0FBSyxZQUFZO0FBQUEsSUFDbkI7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksWUFBcUI7QUFDdkIsV0FBTyxLQUFLQTtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFjQSxTQUFlO0FBQ2IsUUFBSSxLQUFLTyxHQUFjLEdBQUc7QUFDeEI7QUFBQSxJQUNGO0FBRUEsU0FBS1gsS0FBYyxrQkFBa0IsS0FBS0csQ0FBUTtBQUNsRCxTQUFLSCxHQUFhLG1CQUFtQix1QkFBdUIsS0FBS00sR0FBUyxVQUFVLElBQUksSUFBSTtBQUM1RixTQUFLTixHQUFhLGNBQWMsRUFBRyx3Q0FBd0M7QUFHM0UsU0FBS00sR0FBUyxjQUFjLEVBQUUsZUFBZSxLQUFLTixHQUFhLGNBQWMsQ0FBQztBQUc5RSxRQUFJLFlBQVksa0JBQWlCRixHQUFlLEtBQUtLLENBQVE7QUFDN0QsUUFBSSxDQUFDLFdBQVc7QUFFZCxrQkFBWSxLQUFLUyxHQUFrQjtBQUNuQyx3QkFBaUJiLEdBQWUsSUFBSSxLQUFLSSxFQUFTLFdBQVcsU0FBUztBQUFBLElBQ3hFO0FBRUEsU0FBS0gsR0FBYSxjQUFjLEVBQUUsU0FBUyxVQUFVLFlBQVksY0FBYyxDQUFDO0FBRWhGLGNBQVUsWUFBWSxjQUFjLEVBQUUsU0FBUyxVQUFVLFlBQVksY0FBYyxDQUFDO0FBQ3BGLGNBQVUsWUFBWSxjQUFjLEVBQUUsU0FBUyxVQUFVLFlBQVksY0FBYyxDQUFDO0FBQ3BGLGNBQVUsWUFBWSxjQUFjLEVBQUUsU0FBUyxVQUFVLFlBQVksY0FBYyxDQUFDO0FBQ3BGLGNBQVUsWUFBWSxjQUFjLEVBQUUsU0FBUyxVQUFVLFlBQVksY0FBYyxDQUFDO0FBQ3BGLGNBQVUsWUFBWSxjQUFjLEVBQUUsU0FBUyxVQUFVLFlBQVksY0FBYyxDQUFDO0FBQ3BGLGNBQVUsWUFBWSxjQUFjLEVBQUUsU0FBUyxVQUFVLFlBQVksY0FBYyxDQUFDO0FBQ3BGLGNBQVUsWUFBWSxjQUFjLEVBQUUsU0FBUyxVQUFVLGNBQWMsY0FBYyxDQUFDO0FBQ3RGLGNBQVUsWUFBWSxjQUFjLEVBQUUsU0FBUyxVQUFVLGNBQWMsY0FBYyxDQUFDO0FBQ3RGLGNBQVUsWUFBWSxjQUFjLEVBQUUsU0FBUyxVQUFVLGNBQWMsY0FBYyxDQUFDO0FBRXRGLFNBQUtLLEtBQXVCLEtBQUtDO0FBRWpDLFNBQUssWUFBWTtBQUNqQixTQUFLTixHQUFZLFlBQVksRUFBRSxLQUFLLFNBQVMsT0FBTyxjQUFjLENBQUM7QUFBQSxFQUNyRTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS1FZLEtBQStDO0FBQ3JELFVBQU0sYUFBYTtBQUNuQixVQUFNLGFBQWE7QUFDbkIsVUFBTSxlQUFlO0FBR3JCLFVBQU0sY0FBYyxpQkFBaUIsS0FBS1QsQ0FBUTtBQUNsRCxnQkFBWSxtQkFBbUIsMEJBQTBCLElBQUk7QUFDN0QsZ0JBQVksYUFBYSxFQUFFLGdCQUFnQixRQUFRLFVBQVUsS0FBSyxHQUFHLENBQUM7QUFDdEUsVUFBTSxZQUFZLElBQUksS0FBSyxLQUFLQSxDQUFRO0FBQ3hDLFVBQU0sZ0JBQWdCLDBCQUEwQixLQUFLQSxDQUFRO0FBQzdELG1CQUFlLGVBQWUsc0JBQXNCLFFBQVEsZUFBZSxDQUFDLEdBQUcsR0FBRyxHQUFHLENBQUMsQ0FBQyxDQUFDO0FBQ3hGLFVBQU0saUJBQWlCLElBQUksS0FBSyxLQUFLQSxDQUFRO0FBQzdDLG1CQUFlLFNBQVM7QUFBQSxNQUN0QixhQUFhLFFBQVEsVUFBVSxHQUFHLE1BQU0sSUFBSTtBQUFBLE1BQzVDLFVBQVU7QUFBQSxJQUNaLENBQUM7QUFDRCxjQUFVLGFBQWEsY0FBYztBQUNyQyxnQkFBWSxRQUFRLEVBQUUsUUFBUSxTQUFTO0FBR3ZDLFVBQU0sY0FBYyxpQkFBaUIsS0FBS0EsQ0FBUTtBQUNsRCxnQkFBWSxtQkFBbUIsMEJBQTBCLElBQUk7QUFDN0QsZ0JBQVksYUFBYSxFQUFFLGdCQUFnQixRQUFRLFVBQVUsR0FBRyxLQUFLLENBQUM7QUFDdEUsVUFBTSxZQUFZLElBQUksS0FBSyxLQUFLQSxDQUFRO0FBQ3hDLFVBQU0sZ0JBQWdCLDBCQUEwQixLQUFLQSxDQUFRO0FBQzdELG1CQUFlLGVBQWUsc0JBQXNCLFFBQVEsZUFBZSxDQUFDLEdBQUcsR0FBRyxHQUFHLENBQUMsQ0FBQyxDQUFDO0FBQ3hGLFVBQU0saUJBQWlCLElBQUksS0FBSyxLQUFLQSxDQUFRO0FBQzdDLG1CQUFlLFNBQVM7QUFBQSxNQUN0QixhQUFhLFFBQVEsVUFBVSxNQUFNLEdBQUcsSUFBSTtBQUFBLE1BQzVDLFVBQVU7QUFBQSxJQUNaLENBQUM7QUFDRCxjQUFVLGFBQWEsY0FBYztBQUNyQyxnQkFBWSxRQUFRLEVBQUUsUUFBUSxTQUFTO0FBR3ZDLFVBQU0sY0FBYyxpQkFBaUIsS0FBS0EsQ0FBUTtBQUNsRCxnQkFBWSxtQkFBbUIsMEJBQTBCLElBQUk7QUFDN0QsZ0JBQVksYUFBYSxFQUFFLGdCQUFnQixRQUFRLFVBQVUsR0FBRyxHQUFHLEdBQUc7QUFDdEUsVUFBTSxZQUFZLElBQUksS0FBSyxLQUFLQSxDQUFRO0FBQ3hDLFVBQU0sZ0JBQWdCLDBCQUEwQixLQUFLQSxDQUFRO0FBQzdELG1CQUFlLGVBQWUsc0JBQXNCLFFBQVEsZUFBZSxDQUFDLEdBQUcsR0FBRyxHQUFHLENBQUMsQ0FBQyxDQUFDO0FBQ3hGLFVBQU0saUJBQWlCLElBQUksS0FBSyxLQUFLQSxDQUFRO0FBQzdDLG1CQUFlLFNBQVM7QUFBQSxNQUN0QixhQUFhLFFBQVEsVUFBVSxNQUFNLE1BQU0sQ0FBQztBQUFBLE1BQzVDLFVBQVU7QUFBQSxJQUNaLENBQUM7QUFDRCxjQUFVLGFBQWEsY0FBYztBQUNyQyxnQkFBWSxRQUFRLEVBQUUsUUFBUSxTQUFTO0FBR3ZDLFVBQU0sY0FBYyxXQUFXLFdBQVcsS0FBS0EsR0FBVTtBQUFBLE1BQ3ZELFFBQVE7QUFBQSxNQUNSLFFBQVE7QUFBQSxNQUNSLGdCQUFnQjtBQUFBLE1BQ2hCLFVBQVU7QUFBQSxJQUNaLENBQUM7QUFDRCxnQkFBWSxtQkFBbUIsMEJBQTBCLElBQUk7QUFDN0QsZ0JBQVksYUFBYSxFQUFFLGdCQUFnQixRQUFRLFVBQVUsR0FBRyxHQUFHLENBQUM7QUFDcEUsZ0JBQVksYUFBYSxFQUFFLG1CQUFtQixRQUFRLFVBQVUsR0FBRyxHQUFHLENBQUMsU0FBUyxlQUFlLEVBQUUsQ0FBQztBQUdsRyxVQUFNLGNBQWMsV0FBVyxXQUFXLEtBQUtBLEdBQVU7QUFBQSxNQUN2RCxRQUFRO0FBQUEsTUFDUixRQUFRO0FBQUEsTUFDUixnQkFBZ0I7QUFBQSxNQUNoQixVQUFVO0FBQUEsSUFDWixDQUFDO0FBQ0QsZ0JBQVksbUJBQW1CLDBCQUEwQixJQUFJO0FBQzdELGdCQUFZLGFBQWEsRUFBRSxnQkFBZ0IsUUFBUSxVQUFVLEdBQUcsR0FBRyxDQUFDO0FBR3BFLFVBQU0sY0FBYyxXQUFXLFdBQVcsS0FBS0EsR0FBVTtBQUFBLE1BQ3ZELFFBQVE7QUFBQSxNQUNSLFFBQVE7QUFBQSxNQUNSLGdCQUFnQjtBQUFBLE1BQ2hCLFVBQVU7QUFBQSxJQUNaLENBQUM7QUFDRCxnQkFBWSxtQkFBbUIsMEJBQTBCLElBQUk7QUFDN0QsZ0JBQVksYUFBYSxFQUFFLGdCQUFnQixRQUFRLFVBQVUsR0FBRyxHQUFHLENBQUM7QUFDcEUsZ0JBQVksYUFBYSxFQUFFLG1CQUFtQixRQUFRLFVBQVUsU0FBUyxlQUFlLEVBQUUsR0FBRyxHQUFHLENBQUM7QUFHakcsVUFBTSxnQkFBZ0IsaUJBQWlCLEtBQUtBLENBQVE7QUFDcEQsa0JBQWMsbUJBQW1CLDRCQUE0QixJQUFJO0FBQ2pFLGtCQUFjLGNBQWMsRUFBRSxZQUFZO0FBQzFDLGtCQUFjLGFBQWEsRUFBRSxtQkFBbUIsUUFBUSxVQUFVLFNBQVMsZUFBZSxFQUFFLEdBQUcsR0FBRyxDQUFDO0FBQ25HLFVBQU0sa0JBQWtCLDBCQUEwQixLQUFLQSxDQUFRO0FBQy9ELG9CQUFnQixZQUFZLFVBQVU7QUFDdEMsbUJBQWUsaUJBQWlCLHNCQUFzQixRQUFRLGVBQWUsQ0FBQyxHQUFHLEdBQUcsS0FBSyxDQUFDLENBQUMsQ0FBQztBQUM1RixVQUFNLGNBQWMsSUFBSSxLQUFLLEtBQUtBLENBQVE7QUFDMUMsVUFBTSxtQkFBbUIsSUFBSSxNQUFNLEtBQUtBLENBQVE7QUFDaEQscUJBQWlCLFNBQVM7QUFBQSxNQUN4QixPQUFPO0FBQUEsTUFDUCxRQUFRO0FBQUEsTUFDUixPQUFPO0FBQUEsTUFDUCxPQUFPO0FBQUEsTUFDUCxZQUFZO0FBQUEsTUFDWix3QkFBd0I7QUFBQSxNQUN4QixVQUFVO0FBQUEsSUFDWixDQUFDO0FBQ0QsZ0JBQVksYUFBYSxnQkFBZ0I7QUFDekMsa0JBQWMsUUFBUSxFQUFFLFFBQVEsV0FBVztBQUczQyxVQUFNLGdCQUFnQixpQkFBaUIsS0FBS0EsQ0FBUTtBQUNwRCxrQkFBYyxtQkFBbUIsNEJBQTRCLElBQUk7QUFDakUsa0JBQWMsY0FBYyxFQUFFLFlBQVk7QUFDMUMsa0JBQWMsYUFBYSxFQUFFLG1CQUFtQixRQUFRLFVBQVUsR0FBRyxHQUFHLFNBQVMsZUFBZSxFQUFFLENBQUM7QUFDbkcsVUFBTSxrQkFBa0IsMEJBQTBCLEtBQUtBLENBQVE7QUFDL0Qsb0JBQWdCLFlBQVksVUFBVTtBQUN0QyxtQkFBZSxpQkFBaUIsc0JBQXNCLFFBQVEsZUFBZSxDQUFDLEtBQUssR0FBRyxHQUFHLENBQUMsQ0FBQyxDQUFDO0FBQzVGLFVBQU0sY0FBYyxJQUFJLEtBQUssS0FBS0EsQ0FBUTtBQUMxQyxVQUFNLG1CQUFtQixJQUFJLE1BQU0sS0FBS0EsQ0FBUTtBQUNoRCxxQkFBaUIsU0FBUztBQUFBLE1BQ3hCLE9BQU87QUFBQSxNQUNQLFFBQVE7QUFBQSxNQUNSLE9BQU87QUFBQSxNQUNQLE9BQU87QUFBQSxNQUNQLFlBQVk7QUFBQSxNQUNaLHdCQUF3QjtBQUFBLE1BQ3hCLFVBQVU7QUFBQSxJQUNaLENBQUM7QUFDRCxnQkFBWSxhQUFhLGdCQUFnQjtBQUN6QyxrQkFBYyxRQUFRLEVBQUUsUUFBUSxXQUFXO0FBRzNDLFVBQU0sZ0JBQWdCLGlCQUFpQixLQUFLQSxDQUFRO0FBQ3BELGtCQUFjLG1CQUFtQiw0QkFBNEIsSUFBSTtBQUNqRSxrQkFBYyxjQUFjLEVBQUUsWUFBWTtBQUMxQyxVQUFNLGtCQUFrQiwwQkFBMEIsS0FBS0EsQ0FBUTtBQUMvRCxtQkFBZSxpQkFBaUIsc0JBQXNCLFFBQVEsZUFBZSxDQUFDLEdBQUcsS0FBSyxHQUFHLENBQUMsQ0FBQyxDQUFDO0FBQzVGLG9CQUFnQixZQUFZLFVBQVU7QUFDdEMsVUFBTSxjQUFjLElBQUksS0FBSyxLQUFLQSxDQUFRO0FBQzFDLFVBQU0sbUJBQW1CLElBQUksTUFBTSxLQUFLQSxDQUFRO0FBQ2hELHFCQUFpQixTQUFTO0FBQUEsTUFDeEIsT0FBTztBQUFBLE1BQ1AsUUFBUTtBQUFBLE1BQ1IsT0FBTztBQUFBLE1BQ1AsT0FBTztBQUFBLE1BQ1AsWUFBWTtBQUFBLE1BQ1osd0JBQXdCO0FBQUEsTUFDeEIsVUFBVTtBQUFBLElBQ1osQ0FBQztBQUNELGdCQUFZLGFBQWEsZ0JBQWdCO0FBQ3pDLGtCQUFjLFFBQVEsRUFBRSxRQUFRLFdBQVc7QUFHM0MsVUFBTSxjQUFjLGtCQUFrQixLQUFLQSxDQUFRO0FBRW5ELFdBQU87QUFBQSxNQUNMO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLFVBQWdCO0FBQ2QsUUFBSSxLQUFLSCxNQUFlLE1BQU07QUFDNUI7QUFBQSxJQUNGO0FBQ0EsVUFBTSxLQUFLLEtBQUtNLEdBQVMsY0FBYztBQUN2QyxVQUFNLE9BQU8sR0FBRztBQUdoQixVQUFNLGdCQUFnQixLQUFLLFVBQVUsSUFBSSxHQUFHLFdBQVcsS0FBSztBQUM1RCxVQUFNLFlBQVksS0FBS04sR0FBWSxhQUFhO0FBQ2hELGNBQVUsZ0JBQWdCO0FBRzFCLFVBQU0sUUFBUSxNQUFNYSxHQUF1QixLQUFLVixHQUFVLGVBQWUsa0JBQWlCRCxFQUFrQjtBQUM1RyxjQUFVLGFBQWEsUUFBUSxVQUFVLE9BQU8sT0FBTyxLQUFLO0FBRzVELFNBQUtZLEdBQStCO0FBRXBDLFFBQUksS0FBS3hCLElBQWlCO0FBQ3hCLFVBQUksS0FBS2UsT0FBeUIsS0FBS0MsSUFBVTtBQUMvQyxhQUFLQSxHQUFTLGFBQWEsRUFBRSxnQkFBZ0IsS0FBS2xCO0FBQUEsTUFDcEQ7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSxPQUFlMkIsR0FBb0IsUUFBMkI7QUFDNUQsVUFBTSxZQUFZLElBQUksYUFBYTtBQUFBO0FBQUEsTUFFakM7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0EsS0FBS2Q7QUFBQSxNQUNMO0FBQUEsTUFDQTtBQUFBO0FBQUEsTUFHQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0EsS0FBS0E7QUFBQSxNQUNMO0FBQUE7QUFBQSxNQUdBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0EsS0FBS0E7QUFBQSxJQUNQLENBQUM7QUFFRCxVQUFNLFFBQVEsSUFBSSxhQUFhO0FBQUE7QUFBQSxNQUU3QjtBQUFBLE1BQUc7QUFBQSxNQUFHO0FBQUEsTUFBRztBQUFBLE1BQUc7QUFBQSxNQUFHO0FBQUE7QUFBQSxNQUdmO0FBQUEsTUFBRztBQUFBLE1BQUc7QUFBQSxNQUFHO0FBQUEsTUFBRztBQUFBLE1BQUc7QUFBQTtBQUFBLE1BR2Y7QUFBQSxNQUFHO0FBQUEsTUFBRztBQUFBLE1BQUc7QUFBQSxNQUFHO0FBQUEsTUFBRztBQUFBLElBQ2pCLENBQUM7QUFFRCxVQUFNLFlBQVksVUFBVSxnQkFBZ0IsUUFBUTtBQUFBLE1BQ2xELG9CQUFvQixDQUFDLGdCQUFnQixTQUFTLEtBQUssZ0JBQWdCLE9BQU8sR0FBRztBQUFBLE1BQzdFLFlBQVksQ0FBQyxXQUFXLEtBQUs7QUFBQSxNQUM3QixlQUFlLGNBQWM7QUFBQSxJQUMvQixDQUFDO0FBRUQsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFRVCxHQUFnQixLQUFtQjtBQUN6QyxTQUFLRixLQUFrQjtBQUN2QixzQkFBaUJtQixLQUFlO0FBQ2hDLHNCQUFpQk8sSUFBYyxJQUFJO0FBQ25DLHNCQUFpQkMsSUFBYyxJQUFJO0FBRW5DLFVBQU0sU0FBUyxLQUFLWCxHQUFTLGNBQWMsRUFBRTtBQUM3QyxRQUFJLGNBQXlCLFNBQVMsU0FBUztBQUMvQyxRQUFJLEdBQUcsTUFBTSxNQUFNLEdBQUc7QUFDcEIsb0JBQWMsT0FBTyxZQUFZLFVBQVU7QUFBQSxJQUM3QztBQUNBLFVBQU0sV0FBVyxRQUFRLElBQUk7QUFDN0IsUUFBSSxTQUFTLFNBQVM7QUFBQSxNQUNwQixTQUFTLElBQUksWUFBWTtBQUFBLE1BQ3pCLFNBQVMsSUFBSSxZQUFZO0FBQUEsTUFDekIsU0FBUyxJQUFJLFlBQVk7QUFBQSxNQUN6QixTQUFTLElBQUksWUFBWTtBQUFBLE1BQ3pCLFNBQVMsSUFBSSxZQUFZO0FBQUEsTUFDekIsU0FBUyxJQUFJLFlBQVk7QUFBQSxNQUN6QixTQUFTLElBQUksWUFBWTtBQUFBLE1BQ3pCLFNBQVMsSUFBSSxZQUFZO0FBQUEsTUFDekIsU0FBUyxJQUFJLFlBQVk7QUFBQSxJQUMzQjtBQUVBLFFBQUksa0JBQWlCQyxPQUFZLFNBQVM7QUFDeEMsZUFBUyxTQUFTLFVBQVUsTUFBTTtBQUFBLElBQ3BDLFdBQVcsa0JBQWlCQSxPQUFZLFNBQVM7QUFDL0MsZUFBUyxnQkFBZ0IsU0FBUztBQUFBLElBQ3BDO0FBRUEsVUFBTSxFQUFFLFNBQVMsU0FBUyxRQUFRLElBQUksa0JBQWlCLFFBQVEsS0FBS0osR0FBVSxHQUFHO0FBQ2pGLFFBQUksYUFBYTtBQUNqQixRQUFJLFFBQVEsUUFBUTtBQUNsQixrQkFBWSxRQUFRLElBQUk7QUFDeEIsV0FBS2hCLEtBQW9CLE9BQU8sZUFBZSxRQUFRLEtBQUssU0FBUyxNQUFNLENBQUM7QUFDNUUsYUFBTyxRQUFRLE1BQU0sUUFBUSxLQUFLQSxHQUFrQixzQkFBc0IsQ0FBQyxFQUFFO0FBQzdFLHdCQUFpQnNCLEtBQWU7QUFDaEMsbUJBQWE7QUFBQSxJQUNmO0FBQ0EsUUFBSSxRQUFRLFFBQVE7QUFDbEIsa0JBQVksUUFBUSxJQUFJO0FBQ3hCLFdBQUt0QixLQUFvQixPQUFPLGVBQWUsUUFBUSxLQUFLLFNBQVMsTUFBTSxDQUFDO0FBQzVFLGFBQU8sUUFBUSxNQUFNLFFBQVEsS0FBS0EsR0FBa0Isc0JBQXNCLENBQUMsRUFBRTtBQUM3RSx3QkFBaUJzQixLQUFlO0FBQ2hDLG1CQUFhO0FBQUEsSUFDZjtBQUNBLFFBQUksUUFBUSxRQUFRO0FBQ2xCLGtCQUFZLFFBQVEsSUFBSTtBQUN4QixXQUFLdEIsS0FBb0IsT0FBTyxlQUFlLFFBQVEsS0FBSyxTQUFTLE1BQU0sQ0FBQztBQUM1RSxhQUFPLFFBQVEsTUFBTSxRQUFRLEtBQUtBLEdBQWtCLHNCQUFzQixDQUFDLEVBQUU7QUFDN0Usd0JBQWlCc0IsS0FBZTtBQUNoQyxtQkFBYTtBQUFBLElBQ2Y7QUFFQSxRQUFJLGtCQUFpQkEsT0FBaUIsVUFBVSxlQUFlLE9BQU87QUFDcEUsV0FBS25CLEtBQWtCO0FBQ3ZCO0FBQUEsSUFDRjtBQUlBLFFBQUksZUFBZTtBQUNuQixTQUFLNEIsR0FBMEI7QUFFL0IsUUFBSSxLQUFLYixPQUF5QixLQUFLQyxJQUFVO0FBQy9DLFdBQUtqQixLQUFzQixLQUFLaUIsR0FBUyxhQUFhLEVBQUU7QUFBQSxJQUMxRDtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFRWixHQUFnQixLQUFtQjtBQUN6QyxRQUFJLGVBQWU7QUFDbkIsUUFBSSxHQUFHLE1BQU0sS0FBS0osRUFBZSxHQUFHO0FBQ2xDO0FBQUEsSUFDRjtBQUVBLFVBQU0sWUFBWSxrQkFBaUJRLEdBQWUsS0FBS0ssQ0FBUTtBQUMvRCxRQUFJLENBQUMsV0FBVztBQUNkO0FBQUEsSUFDRjtBQUVBLFVBQU0sT0FBUSxJQUFJLE9BQXVCLHNCQUFzQjtBQUMvRCxVQUFNLFFBQVMsSUFBSSxPQUF1QjtBQUMxQyxVQUFNLFNBQVUsSUFBSSxPQUF1QjtBQUMzQyxVQUFNLElBQUksSUFBSSxVQUFVLEtBQUs7QUFDN0IsVUFBTSxJQUFJLEtBQUssVUFBVSxJQUFJLFVBQVUsS0FBSztBQUM1QyxVQUFNLFdBQVcsUUFBUSxVQUFVLEdBQUcsR0FBRyxPQUFPLE1BQU07QUFDdEQsVUFBTSxlQUFlLEtBQUtBLEVBQVMsb0JBQW9CO0FBQUEsTUFDckQ7QUFBQSxNQUNBLGdCQUFnQixXQUFXLEtBQUtBLENBQVE7QUFBQSxJQUMxQztBQUVBLFVBQU0sU0FBUyxLQUFLRyxHQUFTLGNBQWMsRUFBRTtBQUM3QyxRQUFJLGNBQXlCLFNBQVMsU0FBUztBQUMvQyxRQUFJLEdBQUcsTUFBTSxNQUFNLEdBQUc7QUFDcEIsb0JBQWMsT0FBTyxZQUFZLFVBQVU7QUFBQSxJQUM3QztBQUNBLFVBQU0sV0FBVyxRQUFRLElBQUk7QUFDN0IsUUFBSSxTQUFTLFNBQVM7QUFBQSxNQUNwQixTQUFTLElBQUksWUFBWTtBQUFBLE1BQ3pCLFNBQVMsSUFBSSxZQUFZO0FBQUEsTUFDekIsU0FBUyxJQUFJLFlBQVk7QUFBQSxNQUN6QixTQUFTLElBQUksWUFBWTtBQUFBLE1BQ3pCLFNBQVMsSUFBSSxZQUFZO0FBQUEsTUFDekIsU0FBUyxJQUFJLFlBQVk7QUFBQSxNQUN6QixTQUFTLElBQUksWUFBWTtBQUFBLE1BQ3pCLFNBQVMsSUFBSSxZQUFZO0FBQUEsTUFDekIsU0FBUyxJQUFJLFlBQVk7QUFBQSxJQUMzQjtBQUNBLFFBQUksa0JBQWlCQyxPQUFZLFNBQVM7QUFDeEMsZUFBUyxTQUFTLFVBQVUsTUFBTTtBQUFBLElBQ3BDLFdBQVcsa0JBQWlCQSxPQUFZLFNBQVM7QUFDL0MsZUFBUyxnQkFBZ0IsU0FBUztBQUFBLElBQ3BDO0FBQ0EsUUFBSSxvQkFBNkIsS0FBS3BCLEdBQWtCLE1BQU07QUFDOUQsUUFBSSxrQkFBaUJzQixPQUFpQixLQUFLO0FBQ3pDLFlBQU0sVUFBVSxVQUFVLGNBQWMsUUFBUSxFQUFFLHlCQUF5QixHQUFHLEdBQUcsY0FBZSxVQUFVLENBQUc7QUFDN0csVUFBSSxRQUFRLFFBQVE7QUFDbEIsb0JBQVksUUFBUSxJQUFJO0FBQ3hCLGNBQU0sV0FBVyxPQUFPLGVBQWUsUUFBUSxLQUFLLFFBQVE7QUFDNUQsNEJBQW9CLFFBQVEsVUFBVSxTQUFTLEdBQUcsa0JBQWtCLEdBQUcsa0JBQWtCLENBQUM7QUFBQSxNQUU1RjtBQUFBLElBQ0Y7QUFDQSxRQUFJLGtCQUFpQkEsT0FBaUIsS0FBSztBQUN6QyxZQUFNLFVBQVUsVUFBVSxjQUFjLFFBQVEsRUFBRSx5QkFBeUIsR0FBRyxHQUFHLGNBQWUsVUFBVSxDQUFHO0FBQzdHLFVBQUksUUFBUSxRQUFRO0FBQ2xCLG9CQUFZLFFBQVEsSUFBSTtBQUN4QixjQUFNLFdBQVcsT0FBTyxlQUFlLFFBQVEsS0FBSyxRQUFRO0FBQzVELDRCQUFvQixRQUFRLFVBQVUsa0JBQWtCLEdBQUcsU0FBUyxHQUFHLGtCQUFrQixDQUFDO0FBQUEsTUFFNUY7QUFBQSxJQUNGO0FBQ0EsUUFBSSxrQkFBaUJBLE9BQWlCLEtBQUs7QUFDekMsWUFBTSxVQUFVLFVBQVUsY0FBYyxRQUFRLEVBQUUseUJBQXlCLEdBQUcsR0FBRyxjQUFlLFVBQVUsQ0FBRztBQUM3RyxVQUFJLFFBQVEsUUFBUTtBQUNsQixvQkFBWSxRQUFRLElBQUk7QUFDeEIsY0FBTSxXQUFXLE9BQU8sZUFBZSxRQUFRLEtBQUssUUFBUTtBQUM1RCw0QkFBb0IsUUFBUSxVQUFVLGtCQUFrQixHQUFHLGtCQUFrQixHQUFHLFNBQVMsQ0FBQztBQUFBLE1BRTVGO0FBQUEsSUFDRjtBQUVBLFVBQU0sZUFBZSxRQUFRLFdBQVcsbUJBQW1CLEtBQUt0QixJQUFtQixrQkFBaUJnQyxFQUFjO0FBRWxILFFBQUksYUFBYSxPQUFPLE1BQU0sR0FBRztBQUMvQjtBQUFBLElBQ0Y7QUFFQSxXQUFPLFFBQVEsTUFBTSxHQUFHLEtBQUtiLEdBQVMsVUFBVSxLQUFLLGFBQWEsc0JBQXNCLENBQUMsRUFBRTtBQUUzRixRQUFJLGtCQUFpQkMsT0FBWSxTQUFTO0FBQ3hDLFdBQUtuQixLQUFlLFFBQVEsTUFBTSxjQUFjLEtBQUtDLElBQXFCLGtCQUFpQitCLEVBQWM7QUFBQSxJQUMzRyxXQUFXLGtCQUFpQmIsT0FBWSxTQUFTO0FBQy9DLFlBQU1jLFVBQVMsS0FBS2YsR0FBUyxjQUFjLEVBQUU7QUFDN0MsVUFBSSxlQUF5QjtBQUM3QixVQUFJLEdBQUcsTUFBTWUsT0FBTSxHQUFHO0FBQ3BCLGNBQU0saUJBQWlCQSxRQUFPLDJCQUEyQixrQkFBaUJiLEVBQWlCO0FBQzNGLGNBQU0sd0JBQXdCLFdBQVcsU0FBUyxnQkFBZ0Isa0JBQWlCYyxFQUFpQjtBQUNwRyx1QkFBZSxzQkFBc0IsbUJBQW1CLGNBQWMsa0JBQWlCQyxFQUFjO0FBQUEsTUFDdkc7QUFDQSxXQUFLbkMsS0FBZSxRQUFRLE1BQU0sS0FBS0MsSUFBcUIsY0FBYyxrQkFBaUIrQixFQUFjO0FBQUEsSUFDM0c7QUFFQSxTQUFLLFFBQVE7QUFBQSxFQUNmO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRUXhCLEdBQWMsS0FBbUI7QUFDdkMsUUFBSSxlQUFlO0FBQ25CLFNBQUtOLEtBQWtCO0FBQ3ZCLHNCQUFpQm1CLEtBQWU7QUFDaEMsU0FBS2UsR0FBaUM7QUFFdEMsUUFBSSxLQUFLbkIsT0FBeUIsS0FBS0MsSUFBVTtBQUMvQyxXQUFLakIsS0FBc0IsS0FBS2lCLEdBQVMsYUFBYSxFQUFFO0FBQUEsSUFDMUQ7QUFBQSxFQUNGO0FBQUEsRUFFUVksS0FBNEI7QUFDbEMsUUFBSSxLQUFLckIsSUFBOEI7QUFDckM7QUFBQSxJQUNGO0FBQ0EsaUJBQWEsd0JBQXdCO0FBQ3JDLFNBQUtBLEtBQStCO0FBQUEsRUFDdEM7QUFBQSxFQUVRMkIsS0FBbUM7QUFDekMsUUFBSSxDQUFDLEtBQUszQixJQUE4QjtBQUN0QztBQUFBLElBQ0Y7QUFDQSxpQkFBYSx1QkFBdUI7QUFDcEMsU0FBS0EsS0FBK0I7QUFBQSxFQUN0QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsT0FBZSxTQUFTLFFBQWdCLEtBQW1CO0FBQ3pELFVBQU0sWUFBWSxrQkFBaUJDLEdBQWUsTUFBTTtBQUN4RCxRQUFJLENBQUMsV0FBVztBQUNkLGFBQU8sRUFBRSxRQUFRLE1BQU07QUFBQSxJQUN6QjtBQUNBLFVBQU0sT0FBUSxJQUFJLE9BQXVCLHNCQUFzQjtBQUMvRCxVQUFNLFFBQVMsSUFBSSxPQUF1QjtBQUMxQyxVQUFNLFNBQVUsSUFBSSxPQUF1QjtBQUMzQyxVQUFNLElBQUksSUFBSSxVQUFVLEtBQUs7QUFDN0IsVUFBTSxJQUFJLEtBQUssVUFBVSxJQUFJLFVBQVUsS0FBSztBQUM1QyxVQUFNLFdBQVcsUUFBUSxVQUFVLEdBQUcsR0FBRyxPQUFPLE1BQU07QUFDdEQsVUFBTSxlQUFlLE9BQU8sb0JBQW9CLGFBQWEsaUJBQWlCLGdCQUFnQixXQUFXLE1BQU0sQ0FBQztBQUdoSCxVQUFNLFNBQVMsVUFBVSxZQUFZLGNBQWMsRUFBRSxrQkFBa0IsR0FBRyxHQUFHLGNBQWUsVUFBVSxHQUFLLENBQUMsQ0FBQztBQUM3RyxXQUFPO0FBQUEsRUFDVDtBQUFBLEVBRUEsT0FBZTJCLEdBQ2IsR0FDQSxHQUNBLFFBQ0EsYUFDRyxVQUNlO0FBajBCdEI7QUFrMEJJLFFBQUksZ0JBQWtDLEVBQUUsUUFBUSxNQUFNO0FBQ3RELGVBQVcsVUFBVSxVQUFVO0FBQzdCLFVBQUksR0FBRyxJQUFJLE1BQU0sTUFBTSxHQUFHO0FBQ3hCO0FBQUEsTUFDRjtBQUNBLFlBQU0sU0FBUyxPQUFPLFFBQVEsRUFBRSx5QkFBeUIsR0FBRyxHQUFHLFFBQVEsVUFBVSxDQUFHO0FBQ3BGLFVBQUksQ0FBQyxPQUFPLFFBQVE7QUFDbEI7QUFBQSxNQUNGO0FBQ0EsWUFBTSxtQkFBa0Isa0JBQU8sU0FBUCxtQkFBYSxNQUFiLFlBQWtCLE9BQU87QUFDakQsWUFBTSxtQkFBa0IseUJBQWMsU0FBZCxtQkFBb0IsTUFBcEIsWUFBeUIsT0FBTztBQUN4RCxVQUFJLENBQUMsY0FBYyxVQUFVLGtCQUFrQixpQkFBaUI7QUFDOUQsd0JBQWdCO0FBQUEsTUFDbEI7QUFBQSxJQUNGO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsT0FBZSxRQUFRLFFBQWdCLEtBQW1CO0FBQ3hELFVBQU0sWUFBWSxrQkFBaUIzQixHQUFlLE1BQU07QUFDeEQsVUFBTSxjQUFnQyxFQUFFLFFBQVEsTUFBTTtBQUN0RCxRQUFJLENBQUMsV0FBVztBQUNkLGFBQU8sRUFBRSxTQUFTLGFBQWEsU0FBUyxhQUFhLFNBQVMsWUFBWTtBQUFBLElBQzVFO0FBQ0EsVUFBTSxPQUFRLElBQUksT0FBdUIsc0JBQXNCO0FBQy9ELFVBQU0sUUFBUyxJQUFJLE9BQXVCO0FBQzFDLFVBQU0sU0FBVSxJQUFJLE9BQXVCO0FBQzNDLFVBQU0sSUFBSSxJQUFJLFVBQVUsS0FBSztBQUM3QixVQUFNLElBQUksS0FBSyxVQUFVLElBQUksVUFBVSxLQUFLO0FBQzVDLFVBQU0sV0FBVyxRQUFRLFVBQVUsR0FBRyxHQUFHLE9BQU8sTUFBTTtBQUN0RCxVQUFNLGVBQWUsT0FBTyxvQkFBb0IsYUFBYSxpQkFBaUIsZ0JBQWdCLFdBQVcsTUFBTSxDQUFDO0FBR2hILFVBQU0sVUFBVSxrQkFBaUIyQjtBQUFBLE1BQy9CO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQSxVQUFVO0FBQUEsTUFDVixVQUFVO0FBQUEsSUFDWjtBQUNBLFVBQU0sVUFBVSxrQkFBaUJBO0FBQUEsTUFDL0I7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBLFVBQVU7QUFBQSxNQUNWLFVBQVU7QUFBQSxJQUNaO0FBQ0EsVUFBTSxVQUFVLGtCQUFpQkE7QUFBQSxNQUMvQjtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0EsVUFBVTtBQUFBLE1BQ1YsVUFBVTtBQUFBLElBQ1o7QUFDQSxXQUFPLEVBQUUsU0FBUyxTQUFTLFFBQVE7QUFBQSxFQUNyQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLFdBQWlCO0FBQ2YsU0FBS0MsR0FBbUI7QUFBQSxFQUMxQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLE9BQU8sa0JBQWtCLFFBQXNCO0FBQzdDLHNCQUFpQjNCLEdBQWUsT0FBTyxPQUFPLFNBQVM7QUFDdkQsc0JBQWlCVSxLQUFlO0FBQUEsRUFDbEM7QUFDRjtBQUFBO0FBMTBCYSxrQkFFSVYsS0FBeUQsb0JBQUksSUFBSTtBQUZyRSxrQkFJSWlCLElBQWM7QUFKbEIsa0JBS0lDLElBQWM7QUFMbEIsa0JBVUlSLEtBQXlDO0FBVjdDLGtCQVdJRixLQUE2QjtBQVhqQyxrQkFrQklOLEtBQVc7QUFBQTtBQWxCZixrQkFvQklDLEtBQXFCO0FBQUE7QUFwQnpCLGtCQXNCYU0sS0FBb0Isa0JBQWtCLFNBQVM7QUF0QjVELGtCQXVCYWMsS0FBb0Isa0JBQWtCLFNBQVM7QUFBQTtBQXZCNUQsa0JBeUJhSCxLQUFpQixlQUFlLEtBQUs7QUF6QmxELGtCQTBCYUMsS0FBaUIsZUFBZSxLQUFLO0FBMUJsRCxrQkEyQmFHLEtBQWlCLGVBQWUsS0FBSztBQTNCeEQsSUFBTSxtQkFBTjsiLAogICJuYW1lcyI6IFsiX19waWNrU3RhdGVkUG9pbnQiLCAiX19kZWx0YVBvaW50IiwgIl9fdGFyZ2V0UG9pbnRCYWNrdXAiLCAiX19pc1BvaW50ZXJEb3duIiwgIl9fb25Qb2ludGVyRG93bkZ1bmMiLCAiX19vblBvaW50ZXJEb3duIiwgIl9fb25Qb2ludGVyTW92ZUZ1bmMiLCAiX19vblBvaW50ZXJNb3ZlIiwgIl9fb25Qb2ludGVyVXBGdW5jIiwgIl9fb25Qb2ludGVyVXAiLCAiX19pc0NhbWVyYUNvbnRyb2xsZXJEaXNhYmxlZCIsICJfX2dldFJlc291cmNlcyIsICJfX3Jlc291cmNlc01hcCIsICJfX3RvcEVudGl0eSIsICJfX2xlbmd0aCIsICJfX3NjcmVlblNwYWNlUmF0aW8iLCAiX19lbmdpbmUiLCAiX19pc1Zpc2libGUiLCAiX19sYXRlc3RUYXJnZXRFbnRpdHkiLCAiX190YXJnZXQiLCAiX19zcGFjZSIsICJfX3RtcFF1YXRlcm5pb25fMCIsICJfX2FjdGl2ZUF4aXMiLCAiX19zZXRWaXNpYmxlIiwgIl9fdG9Ta2lwU2V0dXAiLCAiX19jcmVhdGVSZXNvdXJjZXMiLCAiX19jYWxjU2NyZWVuU3BhY2VTY2FsZSIsICJfX3VwZGF0ZVdvcmxkTWF0cmljZXNPZlN1YnRyZWUiLCAiX19nZW5lcmF0ZVByaW1pdGl2ZSIsICJfX29yaWdpbmFsWCIsICJfX29yaWdpbmFsWSIsICJfX2Rpc2FibGVDYW1lcmFDb250cm9sbGVyIiwgIl9fdG1wVmVjdG9yM18wIiwgIl9fdG1wVmVjdG9yM18xIiwgInBhcmVudCIsICJfX3RtcFF1YXRlcm5pb25fMSIsICJfX3RtcFZlY3RvcjNfMiIsICJfX2VuYWJsZUNhbWVyYUNvbnRyb2xsZXJJZk5lZWRlZCIsICJfX2Nhc3RGcm9tRW50aXRpZXMiLCAiX19kZXN0cm95VG9wRW50aXR5Il0KfQo=
