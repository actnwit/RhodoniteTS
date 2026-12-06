// src/foundation/components/Camera/CameraComponent.ts
import { Component } from "../../core/Component.js";
import { applyMixins } from "../../core/EntityRepository.js";
import { BufferUse } from "../../definitions/BufferUse.js";
import { CameraType } from "../../definitions/CameraType.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { LightType } from "../../definitions/LightType.js";
import { ProcessStage } from "../../definitions/ProcessStage.js";
import { RenderBackend } from "../../definitions/RenderBackend.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { Frustum } from "../../geometry/Frustum.js";
import { MathUtil } from "../../math/MathUtil.js";
import { Matrix44 } from "../../math/Matrix44.js";
import { MutableMatrix44 } from "../../math/MutableMatrix44.js";
import { MutableVector2 } from "../../math/MutableVector2.js";
import { MutableVector3 } from "../../math/MutableVector3.js";
import { MutableVector4 } from "../../math/MutableVector4.js";
import { Vector3 } from "../../math/Vector3.js";
import { Vector4 } from "../../math/Vector4.js";
import { Is } from "../../misc/Is.js";
import { _getCameraControllerUpdateCount } from "../CameraController/CameraControllerUpdateCount.js";
import { TransformComponent } from "../Transform/TransformComponent.js";
import { WellKnownComponentTIDs } from "../WellKnownComponentTIDs.js";
var _CameraComponent = class _CameraComponent extends Component {
  /**
   * Creates a new CameraComponent instance.
   *
   * @param engine - The engine instance
   * @param entityUid - The unique identifier of the entity this component belongs to
   * @param componentSid - The component system identifier
   * @param entityRepository - The entity repository instance
   * @param isReUse - Whether this component is being reused from a pool
   */
  constructor(engine, entityUid, componentSid, entityRepository, isReUse) {
    super(engine, entityUid, componentSid, entityRepository, isReUse);
    this._eyeInner = MutableVector3.zero();
    this._direction = MutableVector3.fromCopy3(0, 0, -1);
    this._directionInner = MutableVector3.fromCopy3(0, 0, -1);
    this._up = MutableVector3.fromCopy3(0, 1, 0);
    this._upInner = MutableVector3.fromCopy3(0, 1, 0);
    this._filmWidth = 36;
    // mili meter
    this._filmHeight = 24;
    // mili meter
    this._focalLength = 20;
    this.primitiveMode = false;
    // x: left, y:right, z:top, w: bottom
    this._corner = MutableVector4.fromCopy4(-1, 1, 1, -1);
    this._cornerInner = MutableVector4.fromCopy4(-1, 1, 1, -1);
    // x: zNear, y: zFar,
    // if perspective, z: fovy, w: aspect
    // if ortho, z: xmag, w: ymag
    this._parameters = MutableVector4.fromCopy4(0.1, 1e4, 90, 1);
    this._parametersInner = MutableVector4.fromCopy4(0.1, 1e4, 90, 1);
    this.Gc = CameraType.Perspective;
    this._projectionMatrix = MutableMatrix44.dummy();
    // The projection matrix before the temporal anti-aliasing jitter is applied (not uploaded to the GPU).
    this.Ac = MutableMatrix44.identity();
    this.Bc = false;
    // NDC offset of the temporal anti-aliasing jitter.
    this.yc = MutableVector2.zero();
    this._viewMatrix = MutableMatrix44.dummy();
    this._viewPosition = MutableVector3.dummy();
    // x: the vec4 index of the light cluster view region of this camera in the GPU data (-1: none). Written by
    // LightClusterSystem every frame (see LightClusterSystem.__assignViews). The shaders read it as the base of the
    // view header, the cluster table and the light index list (WebGL2: through the u_lightClusterView uniform,
    // WebGPU: from the GPU instance data).
    this._lightClusterViewInfo = MutableVector4.dummy();
    this._xrLeft = false;
    this._xrRight = false;
    this.isSyncToLight = false;
    this.Jc = new Frustum();
    this.ia = 0;
    this.Kc = -1;
    this.Lc = -1;
    this.Mc = -1;
    this.Nc = -1;
    this.setFovyAndChangeFocalLength(90);
    if (_CameraComponent.getCurrent(engine) === -1) {
      _CameraComponent.setCurrent(engine, componentSid);
    }
    this.submitToAllocation(engine.config.cameraComponentCountPerBufferView, isReUse);
  }
  /**
   * Gets the current active camera component ID for a specific engine.
   *
   * @param engine - The engine instance
   * @returns The component system identifier of the current active camera for the engine
   */
  static getCurrent(engine) {
    var _a;
    return (_a = this.Cc.get(engine.engineUid)) != null ? _a : -1;
  }
  /**
   * Sets the current active camera component for a specific engine.
   *
   * @param engine - The engine instance
   * @param componentSID - The component system identifier of the camera to set as current
   */
  static setCurrent(engine, componentSID) {
    this.Cc.set(engine.engineUid, componentSID);
  }
  /**
   * Gets the update count for this camera component.
   *
   * @returns The number of times this camera has been updated
   */
  get updateCount() {
    return this.ia;
  }
  /**
   * Gets the update count of the current active camera.
   *
   * @param engine - The engine instance
   * @returns The update count of the current camera, or 0 if no camera is active
   */
  static getCurrentCameraUpdateCount(engine) {
    var _a;
    const currentCameraComponent = engine.componentRepository.getComponent(
      _CameraComponent,
      _CameraComponent.getCurrent(engine)
    );
    return (_a = currentCameraComponent == null ? void 0 : currentCameraComponent.updateCount) != null ? _a : 0;
  }
  /**
   * Sets the camera type (perspective, orthographic, or frustum).
   *
   * @param type - The camera type to set
   */
  set type(type) {
    this.Gc = type;
    if (type === CameraType.Orthographic) {
      this._parameters.z = 1;
      this._parameters.w = 1;
      this._parametersInner.z = 1;
      this._parametersInner.w = 1;
    } else {
      this.setFovyAndChangeFocalLength(90);
      this._parameters.w = 1;
      this._parametersInner.z = 90;
      this._parametersInner.w = 1;
    }
    this.ia++;
  }
  /**
   * Gets the camera type.
   *
   * @returns The current camera type
   */
  get type() {
    return this.Gc;
  }
  /**
   * Gets the camera eye position (always (0,0,0) in Rhodonite).
   *
   * @returns The eye position vector (always zero)
   */
  get eye() {
    return _CameraComponent._eye;
  }
  /**
   * Attempts to set the eye position (throws error as this is not supported).
   *
   * @param noUseVec - The vector to set (not used)
   * @throws Always throws an error as eye positioning should use TransformComponent
   */
  set eye(_noUseVec) {
    throw Error("In Rhodonite, eye is always (0,0,0). Use TransformComponent for Camera positioning.");
  }
  /**
   * Gets the internal eye position.
   *
   * @returns The internal eye position vector
   */
  get eyeInner() {
    return this._eyeInner;
  }
  /**
   * Sets the internal eye position.
   *
   * @param vec - The vector to set as the internal eye position
   * @internal
   */
  set eyeInner(vec) {
    this._eyeInner.copyComponents(vec);
    this.ia++;
  }
  /**
   * Sets the internal up vector.
   *
   * @param vec - The vector to set as the internal up direction
   */
  set upInner(vec) {
    this._upInner.copyComponents(vec);
    this.ia++;
  }
  /**
   * Sets the up vector of the camera.
   *
   * @param vec - The vector to set as the up direction
   */
  set up(vec) {
    this._up.copyComponents(vec);
    this.ia++;
  }
  /**
   * Gets the up vector of the camera.
   *
   * @returns A copy of the up vector
   */
  get up() {
    return this._up.clone();
  }
  /**
   * Gets the internal up vector.
   *
   * @returns The internal up vector
   */
  get upInner() {
    return this._upInner;
  }
  /**
   * Sets the direction vector of the camera and automatically adjusts the up vector to remain orthogonal.
   *
   * @param vec - The new direction vector for the camera
   */
  set direction(vec) {
    const oldDirection = this._direction;
    const newDirection = vec;
    const oldUp = this._up;
    const orthogonalVectorNewDirectionAndOldUp = MutableVector3.crossTo(
      newDirection,
      oldUp,
      _CameraComponent.Hc
    );
    const isOrthogonalNewDirectionAndOldUp = orthogonalVectorNewDirectionAndOldUp.length() === 0;
    let newUpNonNormalize;
    if (isOrthogonalNewDirectionAndOldUp) {
      const relativeXaxis = MutableVector3.crossTo(oldDirection, oldUp, _CameraComponent.Dc);
      newUpNonNormalize = MutableVector3.crossTo(relativeXaxis, newDirection, _CameraComponent.Ec);
    } else {
      const newDirectionComponentInOldUp = MutableVector3.multiplyTo(
        newDirection,
        newDirection.dot(oldUp),
        _CameraComponent.Dc
      );
      newUpNonNormalize = MutableVector3.subtractTo(
        oldUp,
        newDirectionComponentInOldUp,
        _CameraComponent.Ec
      );
    }
    this._up.copyComponents(newUpNonNormalize).normalize();
    this._direction.copyComponents(newDirection);
    this.ia++;
  }
  /**
   * Sets the internal direction vector.
   *
   * @param vec - The vector to set as the internal direction
   */
  set directionInner(vec) {
    this._directionInner.copyComponents(vec);
    this.ia++;
  }
  /**
   * Gets the direction vector of the camera.
   *
   * @returns A copy of the direction vector
   */
  get direction() {
    return this._direction.clone();
  }
  /**
   * Gets the internal direction vector.
   *
   * @returns The internal direction vector
   */
  get directionInner() {
    return this._directionInner;
  }
  /**
   * Sets the corner parameters (left, right, top, bottom) for frustum camera.
   *
   * @param vec - The corner vector (x: left, y: right, z: top, w: bottom)
   */
  set corner(vec) {
    this._corner.copyComponents(vec);
    this.ia++;
  }
  /**
   * Gets the corner parameters.
   *
   * @returns A copy of the corner vector
   */
  get corner() {
    return this._corner.clone();
  }
  /**
   * Sets the left clipping plane position.
   *
   * @param value - The left clipping plane position
   */
  set left(value) {
    this._corner.x = value;
    this.ia++;
  }
  /**
   * Sets the internal left clipping plane position.
   *
   * @param value - The internal left clipping plane position
   */
  set leftInner(value) {
    this._cornerInner.x = value;
    this.ia++;
  }
  /**
   * Gets the left clipping plane position.
   *
   * @returns The left clipping plane position
   */
  get left() {
    return this._corner.x;
  }
  /**
   * Sets the right clipping plane position.
   *
   * @param value - The right clipping plane position
   */
  set right(value) {
    this._corner.y = value;
    this.ia++;
  }
  /**
   * Sets the internal right clipping plane position.
   *
   * @param value - The internal right clipping plane position
   */
  set rightInner(value) {
    this._cornerInner.y = value;
    this.ia++;
  }
  /**
   * Gets the right clipping plane position.
   *
   * @returns The right clipping plane position
   */
  get right() {
    return this._corner.y;
  }
  /**
   * Sets the top clipping plane position.
   *
   * @param value - The top clipping plane position
   */
  set top(value) {
    this._corner.z = value;
    this.ia++;
  }
  /**
   * Sets the internal top clipping plane position.
   *
   * @param value - The internal top clipping plane position
   */
  set topInner(value) {
    this._cornerInner.z = value;
    this.ia++;
  }
  /**
   * Gets the top clipping plane position.
   *
   * @returns The top clipping plane position
   */
  get top() {
    return this._corner.z;
  }
  /**
   * Sets the bottom clipping plane position.
   *
   * @param value - The bottom clipping plane position
   */
  set bottom(value) {
    this._corner.w = value;
    this.ia++;
  }
  /**
   * Sets the internal bottom clipping plane position.
   *
   * @param value - The internal bottom clipping plane position
   */
  set bottomInner(value) {
    this._cornerInner.w = value;
    this.ia++;
  }
  /**
   * Gets the bottom clipping plane position.
   *
   * @returns The bottom clipping plane position
   */
  get bottom() {
    return this._corner.w;
  }
  /**
   * Sets the internal corner parameters.
   *
   * @param vec - The internal corner vector
   */
  set cornerInner(vec) {
    this._cornerInner.copyComponents(vec);
    this.ia++;
  }
  /**
   * Gets the internal corner parameters.
   *
   * @returns The internal corner vector
   */
  get cornerInner() {
    return this._cornerInner;
  }
  /**
   * Sets the internal camera parameters.
   *
   * @param vec - The internal parameters vector
   */
  set parametersInner(vec) {
    this._parametersInner.copyComponents(vec);
    this.ia++;
  }
  /**
   * Gets the internal camera parameters.
   *
   * @returns The internal parameters vector
   */
  get parametersInner() {
    return this._parametersInner;
  }
  /**
   * Gets the camera parameters.
   *
   * @returns A copy of the parameters vector
   */
  get parameters() {
    return this._parameters.clone();
  }
  /**
   * Sets the near clipping plane distance.
   *
   * @param val - The near clipping plane distance
   */
  set zNear(val) {
    this._parameters.x = val;
    this.ia++;
  }
  /**
   * Sets the internal near clipping plane distance.
   *
   * @param val - The internal near clipping plane distance
   */
  set zNearInner(val) {
    this._parametersInner.x = val;
    this.ia++;
  }
  /**
   * Gets the internal near clipping plane distance.
   *
   * @returns The internal near clipping plane distance
   */
  get zNearInner() {
    return this._parametersInner.x;
  }
  /**
   * Gets the near clipping plane distance.
   *
   * @returns The near clipping plane distance
   */
  get zNear() {
    return this._parameters.x;
  }
  /**
   * Sets the focal length and automatically calculates the field of view.
   *
   * @param val - The focal length in millimeters
   */
  set focalLength(val) {
    this._focalLength = val;
    this._parameters.z = 2 * MathUtil.radianToDegree(Math.atan(this._filmHeight / (val * 2)));
    this.ia++;
  }
  /**
   * Gets the focal length.
   *
   * @returns The focal length in millimeters
   */
  get focalLength() {
    return this._focalLength;
  }
  /**
   * Sets the internal focal length and calculates the field of view.
   *
   * @param val - The internal focal length
   */
  set focalLengthInner(val) {
    this._parametersInner.z = 2 * MathUtil.radianToDegree(Math.atan(this._filmHeight / (val * 2)));
    this.ia++;
  }
  /**
   * Gets the internal focal length.
   *
   * @returns The internal focal length
   */
  get focalLengthInner() {
    return this._parametersInner.z;
  }
  /**
   * Sets the far clipping plane distance.
   *
   * @param val - The far clipping plane distance
   */
  set zFar(val) {
    this._parameters.y = val;
    this.ia++;
  }
  /**
   * Sets the internal far clipping plane distance.
   *
   * @param val - The internal far clipping plane distance
   */
  set zFarInner(val) {
    this._parametersInner.y = val;
    this.ia++;
  }
  /**
   * Gets the internal far clipping plane distance.
   *
   * @returns The internal far clipping plane distance
   */
  get zFarInner() {
    return this._parametersInner.y;
  }
  /**
   * Gets the far clipping plane distance.
   *
   * @returns The far clipping plane distance
   */
  get zFar() {
    return this._parameters.y;
  }
  /**
   * Sets the field of view and adjusts the film size accordingly.
   *
   * @param degree - The field of view in degrees
   */
  setFovyAndChangeFilmSize(degree) {
    this._parameters.z = degree;
    this._filmHeight = 2 * this.focalLength * Math.tan(MathUtil.degreeToRadian(degree) / 2);
    this._filmWidth = this._filmHeight * this.aspect;
    this.ia++;
  }
  /**
   * Sets the field of view and adjusts the focal length accordingly.
   *
   * @param degree - The field of view in degrees
   */
  setFovyAndChangeFocalLength(degree) {
    this._parameters.z = degree;
    this._focalLength = this._filmHeight / 2 / Math.tan(MathUtil.degreeToRadian(degree) / 2);
    this.ia++;
  }
  /**
   * Gets the field of view.
   *
   * @returns The field of view in degrees
   */
  get fovy() {
    return this._parameters.z;
  }
  /**
   * Sets the internal field of view.
   *
   * @param val - The internal field of view in degrees
   */
  set fovyInner(val) {
    this._parametersInner.z = val;
    this.ia++;
  }
  /**
   * Sets the aspect ratio and adjusts the film width accordingly.
   *
   * @param val - The aspect ratio (width/height)
   */
  set aspect(val) {
    this._parameters.w = val;
    this._filmWidth = this._filmHeight * val;
    this.ia++;
  }
  /**
   * Sets the internal aspect ratio.
   *
   * @param val - The internal aspect ratio
   */
  set aspectInner(val) {
    this._parametersInner.w = val;
    this.ia++;
  }
  /**
   * Gets the internal aspect ratio.
   *
   * @returns The internal aspect ratio
   */
  get aspectInner() {
    return this._parametersInner.w;
  }
  /**
   * Gets the aspect ratio.
   *
   * @returns The aspect ratio
   */
  get aspect() {
    return this._parameters.w;
  }
  /**
   * Sets the X magnification for orthographic projection.
   *
   * @param val - The X magnification value
   */
  set xMag(val) {
    this._parameters.z = val;
    this.ia++;
  }
  /**
   * Gets the X magnification for orthographic projection.
   *
   * @returns The X magnification value
   */
  get xMag() {
    return this._parameters.z;
  }
  /**
   * Sets the Y magnification for orthographic projection.
   *
   * @param val - The Y magnification value
   */
  set yMag(val) {
    this._parameters.w = val;
  }
  /**
   * Gets the Y magnification for orthographic projection.
   *
   * @returns The Y magnification value
   */
  get yMag() {
    return this._parameters.w;
  }
  /**
   * Gets the component type identifier for camera components.
   *
   * @returns The camera component type identifier
   */
  static get componentTID() {
    return WellKnownComponentTIDs.CameraComponentTID;
  }
  /**
   * Gets the component type identifier for this camera component.
   *
   * @returns The camera component type identifier
   */
  get componentTID() {
    return WellKnownComponentTIDs.CameraComponentTID;
  }
  /**
   * Calculates and returns the projection matrix based on camera parameters.
   *
   * @returns The calculated projection matrix
   */
  calcProjectionMatrix() {
    const zNear = this._parametersInner.x;
    const zFar = this._parametersInner.y;
    if (this.c.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      if (this.type === CameraType.Perspective) {
        const fovy = this._parametersInner.z;
        let aspect = this._parametersInner.w;
        if (aspect < 0) {
          aspect = this.c.engineState.viewportAspectRatio;
        }
        const yscale = 1 / Math.tan(0.5 * fovy * Math.PI / 180);
        const xscale = yscale / aspect;
        this._projectionMatrix.m00 = xscale;
        this._projectionMatrix.m01 = 0;
        this._projectionMatrix.m02 = 0;
        this._projectionMatrix.m03 = 0;
        this._projectionMatrix.m10 = 0;
        this._projectionMatrix.m11 = yscale;
        this._projectionMatrix.m12 = 0;
        this._projectionMatrix.m13 = 0;
        this._projectionMatrix.m20 = 0;
        this._projectionMatrix.m21 = 0;
        if (zFar === Number.POSITIVE_INFINITY) {
          this._projectionMatrix.m22 = -1;
          this._projectionMatrix.m23 = -zNear;
        } else {
          const nf = 1 / (zNear - zFar);
          this._projectionMatrix.m22 = zFar * nf;
          this._projectionMatrix.m23 = zFar * zNear * nf;
        }
        this._projectionMatrix.m30 = 0;
        this._projectionMatrix.m31 = 0;
        this._projectionMatrix.m32 = -1;
        this._projectionMatrix.m33 = 0;
      } else if (this.type === CameraType.Orthographic) {
        const xmag = this._parametersInner.z;
        const ymag = this._parametersInner.w;
        this._projectionMatrix.setComponents(
          1 / xmag,
          0,
          0,
          0,
          0,
          1 / ymag,
          0,
          0,
          0,
          0,
          -1 / (zFar - zNear),
          -zNear / (zFar - zNear),
          0,
          0,
          0,
          1
        );
      } else {
        const left = this._cornerInner.x;
        const right = this._cornerInner.y;
        const top = this._cornerInner.z;
        const bottom = this._cornerInner.w;
        const nf = 1 / (zNear - zFar);
        this._projectionMatrix.setComponents(
          2 * zNear / (right - left),
          0,
          (right + left) / (right - left),
          0,
          0,
          2 * zNear / (top - bottom),
          (top + bottom) / (top - bottom),
          0,
          0,
          0,
          zFar * nf,
          zFar * zNear * nf,
          0,
          0,
          -1,
          0
        );
      }
    } else {
      if (this.type === CameraType.Perspective) {
        const fovy = this._parametersInner.z;
        let aspect = this._parametersInner.w;
        if (aspect < 0) {
          aspect = this.c.engineState.viewportAspectRatio;
        }
        const yscale = 1 / Math.tan(0.5 * fovy * Math.PI / 180);
        const xscale = yscale / aspect;
        this._projectionMatrix.m00 = xscale;
        this._projectionMatrix.m01 = 0;
        this._projectionMatrix.m02 = 0;
        this._projectionMatrix.m03 = 0;
        this._projectionMatrix.m10 = 0;
        this._projectionMatrix.m11 = yscale;
        this._projectionMatrix.m12 = 0;
        this._projectionMatrix.m13 = 0;
        this._projectionMatrix.m20 = 0;
        this._projectionMatrix.m21 = 0;
        if (zFar === Number.POSITIVE_INFINITY) {
          this._projectionMatrix.m22 = -1;
          this._projectionMatrix.m23 = -2 * zNear;
        } else {
          const nf = 1 / (zNear - zFar);
          this._projectionMatrix.m22 = (zFar + zNear) * nf;
          this._projectionMatrix.m23 = 2 * zFar * zNear * nf;
        }
        this._projectionMatrix.m30 = 0;
        this._projectionMatrix.m31 = 0;
        this._projectionMatrix.m32 = -1;
        this._projectionMatrix.m33 = 0;
      } else if (this.type === CameraType.Orthographic) {
        const xmag = this._parametersInner.z;
        const ymag = this._parametersInner.w;
        this._projectionMatrix.setComponents(
          1 / xmag,
          0,
          0,
          0,
          0,
          1 / ymag,
          0,
          0,
          0,
          0,
          -2 / (zFar - zNear),
          -(zFar + zNear) / (zFar - zNear),
          0,
          0,
          0,
          1
        );
      } else {
        const left = this._cornerInner.x;
        const right = this._cornerInner.y;
        const top = this._cornerInner.z;
        const bottom = this._cornerInner.w;
        const nf = 1 / (zNear - zFar);
        this._projectionMatrix.setComponents(
          2 * zNear / (right - left),
          0,
          (right + left) / (right - left),
          0,
          0,
          2 * zNear / (top - bottom),
          (top + bottom) / (top - bottom),
          0,
          0,
          0,
          (zFar + zNear) * nf,
          2 * zFar * zNear * nf,
          0,
          0,
          -1,
          0
        );
      }
    }
    this.Ac.copyComponents(this._projectionMatrix);
    this.Bc = true;
    this.Fc();
    return this._projectionMatrix;
  }
  /**
   * Writes the jittered projection matrix (`__projectionMatrixWithoutJitter` offset by `__jitterOffset`)
   * into `_projectionMatrix`.
   *
   * @remarks
   * Offsetting the NDC position by (jx, jy) is the clip space translation `x' = x + jx * w`, so the
   * w row (row 3) is added, scaled, to the x and y rows. This works for every projection type.
   */
  Fc() {
    const jx = this.yc.x;
    const jy = this.yc.y;
    const src = this.Ac;
    const dst = this._projectionMatrix;
    if (jx === 0 && jy === 0) {
      dst.copyComponents(src);
      return;
    }
    dst.copyComponents(src);
    dst.m00 = src.m00 + jx * src.m30;
    dst.m01 = src.m01 + jx * src.m31;
    dst.m02 = src.m02 + jx * src.m32;
    dst.m03 = src.m03 + jx * src.m33;
    dst.m10 = src.m10 + jy * src.m30;
    dst.m11 = src.m11 + jy * src.m31;
    dst.m12 = src.m12 + jy * src.m32;
    dst.m13 = src.m13 + jy * src.m33;
  }
  /**
   * The sub-pixel offset added to the projected position, in NDC units (2 / width is one pixel).
   *
   * @remarks
   * Used by temporal anti-aliasing. The offset is applied to the projection matrix uploaded to the GPU
   * and to {@link CameraComponent.projectionMatrix}; {@link CameraComponent.projectionMatrixWithoutJitter}
   * keeps the matrix without it. Setting the offset does not count as a camera update (it does not
   * re-run the logic stage of the components); it rewrites the projection matrix in place and requests
   * an upload of the GPU instance data. It is not applied to WebXR eye cameras.
   */
  get jitterOffset() {
    return this.yc;
  }
  set jitterOffset(offset) {
    if (this.yc.x === offset.x && this.yc.y === offset.y) {
      return;
    }
    this.yc.setComponents(offset.x, offset.y);
    if (this._xrLeft || this._xrRight || !this.Bc) {
      return;
    }
    this.Fc();
    this.c._markGpuInstanceDataDirty();
  }
  /**
   * The projection matrix without the jitter offset of temporal anti-aliasing.
   *
   * @remarks
   * Equal to {@link CameraComponent.projectionMatrix} when the jitter offset is zero.
   * Not defined for WebXR eye cameras.
   */
  get projectionMatrixWithoutJitter() {
    return this.Ac;
  }
  /**
   * Calculates and returns the view matrix based on camera position and orientation.
   *
   * @returns The calculated view matrix
   */
  calcViewMatrix() {
    const eye = this.eyeInner;
    const f = MutableVector3.subtractTo(this._directionInner, eye, _CameraComponent.Hc).normalize();
    const s = MutableVector3.crossTo(f, this._upInner, _CameraComponent.Dc).normalize();
    const u = MutableVector3.crossTo(s, f, _CameraComponent.Ec);
    this._viewMatrix.setComponents(
      s.x,
      s.y,
      s.z,
      -Vector3.dot(s, eye),
      u.x,
      u.y,
      u.z,
      -Vector3.dot(u, eye),
      -f.x,
      -f.y,
      -f.z,
      Vector3.dot(f, eye),
      0,
      0,
      0,
      1
    );
    if (!this.primitiveMode) {
      const invertWorldMatrix = MutableMatrix44.invertTo(
        this.entity.getSceneGraph().matrixInner,
        _CameraComponent.zc
      );
      this._viewMatrix.multiply(invertWorldMatrix);
    }
    return this._viewMatrix;
  }
  /**
   * Gets the view matrix.
   *
   * @returns The view matrix
   */
  get viewMatrix() {
    return this._viewMatrix;
  }
  /**
   * Sets the view matrix.
   *
   * @param viewMatrix - The view matrix to set
   */
  set viewMatrix(viewMatrix) {
    this._viewMatrix.copyComponents(viewMatrix);
    this.ia++;
  }
  /**
   * Gets the projection matrix, considering XR mode if applicable.
   *
   * @returns The projection matrix (may be XR-specific matrix if in XR mode)
   */
  get projectionMatrix() {
    if (this._xrLeft || this._xrRight) {
      const webXRSystem = this.c._webXRSystemIfEnabled;
      if (webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) {
        if (this._xrLeft) {
          return webXRSystem.leftProjectionMatrix;
        }
        if (this._xrRight) {
          return webXRSystem.rightProjectionMatrix;
        }
      }
    }
    return this._projectionMatrix;
  }
  /**
   * Sets the projection matrix.
   *
   * @param projectionMatrix - The projection matrix to set
   */
  set projectionMatrix(projectionMatrix) {
    this.Ac.copyComponents(projectionMatrix);
    this.Bc = true;
    this.Fc();
    this.ia++;
  }
  /**
   * The projection matrix that is uploaded to the GPU (in XR mode, the matrix of the eye copied in $logic).
   *
   * @internal
   */
  get _projectionMatrixForGpu() {
    return this._projectionMatrix;
  }
  /**
   * The light cluster view info uploaded to the GPU.
   * x: the vec4 index of the light cluster view region of this camera (-1: none).
   *
   * @internal
   */
  get _lightClusterViewInfoForGpu() {
    return this._lightClusterViewInfo;
  }
  /**
   * Gets the combined view-projection matrix.
   *
   * @returns The view-projection matrix
   */
  get viewProjectionMatrix() {
    return MutableMatrix44.multiplyTo(this._projectionMatrix, this._viewMatrix, _CameraComponent.zc);
  }
  /**
   * Gets the bias view-projection matrix for shadow mapping.
   *
   * @returns The bias view-projection matrix adjusted for the current graphics API
   */
  get biasViewProjectionMatrix() {
    MutableMatrix44.multiplyTo(this._projectionMatrix, this._viewMatrix, _CameraComponent.zc);
    if (this.c.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return MutableMatrix44.multiplyTo(
        _CameraComponent.Pc,
        _CameraComponent.zc,
        _CameraComponent.Ic
      );
    }
    return MutableMatrix44.multiplyTo(
      _CameraComponent.Oc,
      _CameraComponent.zc,
      _CameraComponent.Ic
    );
  }
  /**
   * Sets camera values (position) to the viewPosition member.
   */
  Qc() {
    this._viewPosition.copyComponents(this.worldPosition);
  }
  /**
   * Gets the world position of the camera.
   *
   * @returns The world position vector
   */
  get worldPosition() {
    this.entity.getSceneGraph().matrixInner.multiplyVector3To(this.eyeInner, _CameraComponent.returnVector3);
    return _CameraComponent.returnVector3;
  }
  /**
   * Updates the camera frustum based on current view and projection matrices.
   */
  updateFrustum() {
    this.Jc.update(this.viewMatrix, this.projectionMatrix);
  }
  /**
   * Gets the camera frustum for culling operations.
   *
   * @returns The camera frustum
   */
  get frustum() {
    return this.Jc;
  }
  /**
   * Loads the camera component and moves it to the logic stage.
   *
   * @internal
   */
  $load() {
    this.moveStageTo(ProcessStage.Logic);
  }
  /**
   * Executes the logic update for the camera component.
   * Updates view and projection matrices, handles light synchronization, and manages XR mode.
   *
   * @internal
   */
  $logic() {
    const lightComponent = this.entity.tryToGetLight();
    let lightComponentUpdateCount = lightComponent != null ? lightComponent.updateCount : -1;
    if (this.Kc === this.ia && this.Lc === TransformComponent.getUpdateCount(this.c) && this.Mc === lightComponentUpdateCount && this.Nc === _getCameraControllerUpdateCount(this.c)) {
      return;
    }
    if (this.isSyncToLight && Is.exist(lightComponent)) {
      this._eyeInner.copyComponents(_CameraComponent._eye);
      this._directionInner.copyComponents(this._direction);
      this._upInner.copyComponents(this._up);
      if (lightComponent.type === LightType.Spot) {
        this.type = CameraType.Perspective;
        this.setFovyAndChangeFilmSize(MathUtil.radianToDegree(lightComponent.outerConeAngle * 2));
        this._cornerInner.copyComponents(this._corner);
        this.aspect = 1;
        this.zNear = lightComponent.shadowZNearForSpotLight;
        this.zFar = lightComponent.range !== -1 ? lightComponent.range : 100;
        this._parametersInner.copyComponents(this._parameters);
      } else if (lightComponent.type === LightType.Directional) {
        this.type = CameraType.Orthographic;
        const areaSize = lightComponent.shadowAreaSizeForDirectionalLight;
        this._cornerInner.copyComponents(Vector4.fromCopy4(-areaSize, areaSize, areaSize, -areaSize));
        this.aspect = 1;
        this.zNear = lightComponent.shadowZNearForDirectionalLight;
        this.zFar = lightComponent.range !== -1 ? lightComponent.range : 100;
        this._parametersInner.x = this.zNear;
        this._parametersInner.y = this.zFar;
        this._parametersInner.z = areaSize;
        this._parametersInner.w = areaSize;
      }
    } else {
      const cameraControllerComponent = this.entity.tryToGetCameraController();
      if (Is.exist(cameraControllerComponent)) {
        this._parametersInner.w = this._parameters.w;
      } else {
        if (!this.primitiveMode) {
          this._eyeInner.copyComponents(_CameraComponent._eye);
          this._directionInner.copyComponents(this._direction);
          this._upInner.copyComponents(this._up);
          this._cornerInner.copyComponents(this._corner);
          this._parametersInner.copyComponents(this._parameters);
        }
      }
    }
    this.calcViewMatrix();
    if (this._xrLeft || this._xrRight) {
      const webXRSystem = this.c._webXRSystemIfEnabled;
      if (webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) {
        if (this._xrLeft) {
          this._projectionMatrix.copyComponents(webXRSystem.leftProjectionMatrix);
        } else if (this._xrRight) {
          this._projectionMatrix.copyComponents(webXRSystem.rightProjectionMatrix);
        }
      }
    } else {
      this.calcProjectionMatrix();
    }
    this.Qc();
    this.Kc = this.ia;
    this.Lc = TransformComponent.getUpdateCount(this.c);
    this.Mc = lightComponentUpdateCount;
    this.Nc = _getCameraControllerUpdateCount(this.c);
  }
  /**
   * Gets the entity which has this camera component.
   *
   * @returns The entity which has this component
   */
  get entity() {
    return this.c.entityRepository.getEntity(this.Qb);
  }
  /**
   * Adds this camera component to an entity, extending it with camera-specific methods.
   *
   * @param base - The target entity
   * @param _componentClass - The component class to add
   * @returns The entity extended with camera component methods
   * @override
   */
  addThisComponentToEntity(base, _componentClass) {
    class CameraEntity extends base.constructor {
      /**
       * Gets the camera component of this entity.
       *
       * @returns The camera component
       */
      getCamera() {
        return this.getComponentByComponentTID(WellKnownComponentTIDs.CameraComponentTID);
      }
    }
    applyMixins(base, CameraEntity);
    return base;
  }
  /**
   * Cleans up static resources associated with the specified engine.
   * @param engine - The engine instance to clean up resources for
   * @internal
   */
  static _cleanupForEngine(engine) {
    _CameraComponent.Cc.delete(engine.engineUid);
  }
};
_CameraComponent._eye = Vector3.zero();
_CameraComponent.Cc = /* @__PURE__ */ new Map();
_CameraComponent.returnVector3 = MutableVector3.zero();
_CameraComponent.Hc = MutableVector3.zero();
_CameraComponent.Dc = MutableVector3.zero();
_CameraComponent.Ec = MutableVector3.zero();
_CameraComponent.zc = MutableMatrix44.zero();
_CameraComponent.Ic = MutableMatrix44.zero();
_CameraComponent.Oc = Matrix44.fromCopy16ColumnMajor(
  0.5,
  0,
  0,
  0,
  0,
  0.5,
  0,
  0,
  0,
  0,
  0.5,
  0,
  0.5,
  0.5,
  0.5,
  1
);
_CameraComponent.Pc = Matrix44.fromCopy16ColumnMajor(
  0.5,
  0,
  0,
  0,
  0,
  -0.5,
  0,
  0,
  0,
  0,
  1,
  0,
  0.5,
  0.5,
  0,
  1
);
var CameraComponent = _CameraComponent;
CameraComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "viewMatrix",
  dataClassType: MutableMatrix44,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Mat4,
  componentType: ComponentType.Float,
  initValues: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
});
CameraComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "projectionMatrix",
  dataClassType: MutableMatrix44,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Mat4,
  componentType: ComponentType.Float,
  initValues: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
});
CameraComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "viewPosition",
  dataClassType: MutableVector3,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Vec3,
  componentType: ComponentType.Float,
  initValues: [0, 0, 0]
});
CameraComponent.registerMember({
  bufferUse: BufferUse.GPUInstanceData,
  memberName: "lightClusterViewInfo",
  dataClassType: MutableVector4,
  shaderType: ShaderType.VertexAndPixelShader,
  compositionType: CompositionType.Vec4,
  componentType: ComponentType.Float,
  initValues: [-1, 0, 0, 0]
});
export {
  CameraComponent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IENvbXBvbmVudFNJRCwgQ29tcG9uZW50VElELCBFbnRpdHlVSUQgfSBmcm9tICcuLi8uLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IElFbnRpdHkgfSBmcm9tICcuLi8uLi9jb3JlL0VudGl0eSc7XG5pbXBvcnQgeyBhcHBseU1peGlucywgdHlwZSBFbnRpdHlSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vY29yZS9FbnRpdHlSZXBvc2l0b3J5JztcbmltcG9ydCB7IEJ1ZmZlclVzZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgeyBDYW1lcmFUeXBlLCB0eXBlIENhbWVyYVR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ2FtZXJhVHlwZSc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgTGlnaHRUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvTGlnaHRUeXBlJztcbmltcG9ydCB7IFByb2Nlc3NTdGFnZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1Byb2Nlc3NTdGFnZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgeyBTaGFkZXJUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBGcnVzdHVtIH0gZnJvbSAnLi4vLi4vZ2VvbWV0cnkvRnJ1c3R1bSc7XG5pbXBvcnQgdHlwZSB7IElDYW1lcmFFbnRpdHkgfSBmcm9tICcuLi8uLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3IyIH0gZnJvbSAnLi4vLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE1hdGhVdGlsIH0gZnJvbSAnLi4vLi4vbWF0aC9NYXRoVXRpbCc7XG5pbXBvcnQgeyBNYXRyaXg0NCB9IGZyb20gJy4uLy4uL21hdGgvTWF0cml4NDQnO1xuaW1wb3J0IHsgTXV0YWJsZU1hdHJpeDQ0IH0gZnJvbSAnLi4vLi4vbWF0aC9NdXRhYmxlTWF0cml4NDQnO1xuaW1wb3J0IHsgTXV0YWJsZVZlY3RvcjIgfSBmcm9tICcuLi8uLi9tYXRoL011dGFibGVWZWN0b3IyJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IzIH0gZnJvbSAnLi4vLi4vbWF0aC9NdXRhYmxlVmVjdG9yMyc7XG5pbXBvcnQgeyBNdXRhYmxlVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZVZlY3RvcjQnO1xuaW1wb3J0IHR5cGUgeyBWZWN0b3IyIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3IyJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjMnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uLy4uL21pc2MvSXMnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQgfSBmcm9tICcuLi9DYW1lcmFDb250cm9sbGVyL0NhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCc7XG5pbXBvcnQgdHlwZSB7IENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kcyB9IGZyb20gJy4uL0NvbXBvbmVudFR5cGVzJztcbmltcG9ydCB7IFRyYW5zZm9ybUNvbXBvbmVudCB9IGZyb20gJy4uL1RyYW5zZm9ybS9UcmFuc2Zvcm1Db21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL1dlbGxLbm93bkNvbXBvbmVudFRJRHMnO1xuXG4vKipcbiAqIFRoZSBDb21wb25lbnQgdGhhdCByZXByZXNlbnRzIGEgY2FtZXJhLlxuICpcbiAqIEByZW1hcmtzXG4gKiBUaGUgY2FtZXJhIGlzIGRlZmluZWQgc3VjaCB0aGF0IHRoZSBsb2NhbCArWCBheGlzIGlzIHRvIHRoZSByaWdodCxcbiAqIHRoZSBcImxlbnNcIiBsb29rcyB0b3dhcmRzIHRoZSBsb2NhbCAtWiBheGlzLFxuICogYW5kIHRoZSB0b3Agb2YgdGhlIGNhbWVyYSBpcyBhbGlnbmVkIHdpdGggdGhlIGxvY2FsICtZIGF4aXMuXG4gKi9cbmV4cG9ydCBjbGFzcyBDYW1lcmFDb21wb25lbnQgZXh0ZW5kcyBDb21wb25lbnQge1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfZXllOiBWZWN0b3IzID0gVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgX2V5ZUlubmVyOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBfZGlyZWN0aW9uOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLmZyb21Db3B5MygwLCAwLCAtMSk7XG4gIHByaXZhdGUgX2RpcmVjdGlvbklubmVyOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLmZyb21Db3B5MygwLCAwLCAtMSk7XG4gIHByaXZhdGUgX3VwOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLmZyb21Db3B5MygwLCAxLCAwKTtcbiAgcHJpdmF0ZSBfdXBJbm5lcjogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy5mcm9tQ29weTMoMCwgMSwgMCk7XG4gIHByaXZhdGUgX2ZpbG1XaWR0aCA9IDM2OyAvLyBtaWxpIG1ldGVyXG4gIHByaXZhdGUgX2ZpbG1IZWlnaHQgPSAyNDsgLy8gbWlsaSBtZXRlclxuICBwcml2YXRlIF9mb2NhbExlbmd0aCA9IDIwO1xuICBwcml2YXRlIHByaW1pdGl2ZU1vZGUgPSBmYWxzZTtcbiAgLy8geDogbGVmdCwgeTpyaWdodCwgejp0b3AsIHc6IGJvdHRvbVxuICBwcml2YXRlIF9jb3JuZXI6IE11dGFibGVWZWN0b3I0ID0gTXV0YWJsZVZlY3RvcjQuZnJvbUNvcHk0KC0xLCAxLCAxLCAtMSk7XG4gIHByaXZhdGUgX2Nvcm5lcklubmVyOiBNdXRhYmxlVmVjdG9yNCA9IE11dGFibGVWZWN0b3I0LmZyb21Db3B5NCgtMSwgMSwgMSwgLTEpO1xuXG4gIC8vIHg6IHpOZWFyLCB5OiB6RmFyLFxuICAvLyBpZiBwZXJzcGVjdGl2ZSwgejogZm92eSwgdzogYXNwZWN0XG4gIC8vIGlmIG9ydGhvLCB6OiB4bWFnLCB3OiB5bWFnXG4gIHByaXZhdGUgX3BhcmFtZXRlcnM6IE11dGFibGVWZWN0b3I0ID0gTXV0YWJsZVZlY3RvcjQuZnJvbUNvcHk0KDAuMSwgMTAwMDAsIDkwLCAxKTtcbiAgcHJpdmF0ZSBfcGFyYW1ldGVyc0lubmVyOiBNdXRhYmxlVmVjdG9yNCA9IE11dGFibGVWZWN0b3I0LmZyb21Db3B5NCgwLjEsIDEwMDAwLCA5MCwgMSk7XG4gIHByaXZhdGUgX190eXBlOiBDYW1lcmFUeXBlRW51bSA9IENhbWVyYVR5cGUuUGVyc3BlY3RpdmU7XG5cbiAgcHJpdmF0ZSBfcHJvamVjdGlvbk1hdHJpeDogTXV0YWJsZU1hdHJpeDQ0ID0gTXV0YWJsZU1hdHJpeDQ0LmR1bW15KCk7XG4gIC8vIFRoZSBwcm9qZWN0aW9uIG1hdHJpeCBiZWZvcmUgdGhlIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgaml0dGVyIGlzIGFwcGxpZWQgKG5vdCB1cGxvYWRlZCB0byB0aGUgR1BVKS5cbiAgcHJpdmF0ZSBfX3Byb2plY3Rpb25NYXRyaXhXaXRob3V0Sml0dGVyOiBNdXRhYmxlTWF0cml4NDQgPSBNdXRhYmxlTWF0cml4NDQuaWRlbnRpdHkoKTtcbiAgcHJpdmF0ZSBfX2hhc1Byb2plY3Rpb25NYXRyaXhXaXRob3V0Sml0dGVyID0gZmFsc2U7XG4gIC8vIE5EQyBvZmZzZXQgb2YgdGhlIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgaml0dGVyLlxuICBwcml2YXRlIF9faml0dGVyT2Zmc2V0OiBNdXRhYmxlVmVjdG9yMiA9IE11dGFibGVWZWN0b3IyLnplcm8oKTtcbiAgcHJpdmF0ZSBfdmlld01hdHJpeDogTXV0YWJsZU1hdHJpeDQ0ID0gTXV0YWJsZU1hdHJpeDQ0LmR1bW15KCk7XG4gIHByaXZhdGUgX3ZpZXdQb3NpdGlvbjogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy5kdW1teSgpO1xuICAvLyB4OiB0aGUgdmVjNCBpbmRleCBvZiB0aGUgbGlnaHQgY2x1c3RlciB2aWV3IHJlZ2lvbiBvZiB0aGlzIGNhbWVyYSBpbiB0aGUgR1BVIGRhdGEgKC0xOiBub25lKS4gV3JpdHRlbiBieVxuICAvLyBMaWdodENsdXN0ZXJTeXN0ZW0gZXZlcnkgZnJhbWUgKHNlZSBMaWdodENsdXN0ZXJTeXN0ZW0uX19hc3NpZ25WaWV3cykuIFRoZSBzaGFkZXJzIHJlYWQgaXQgYXMgdGhlIGJhc2Ugb2YgdGhlXG4gIC8vIHZpZXcgaGVhZGVyLCB0aGUgY2x1c3RlciB0YWJsZSBhbmQgdGhlIGxpZ2h0IGluZGV4IGxpc3QgKFdlYkdMMjogdGhyb3VnaCB0aGUgdV9saWdodENsdXN0ZXJWaWV3IHVuaWZvcm0sXG4gIC8vIFdlYkdQVTogZnJvbSB0aGUgR1BVIGluc3RhbmNlIGRhdGEpLlxuICBwcml2YXRlIF9saWdodENsdXN0ZXJWaWV3SW5mbzogTXV0YWJsZVZlY3RvcjQgPSBNdXRhYmxlVmVjdG9yNC5kdW1teSgpO1xuICBwcml2YXRlIHN0YXRpYyBfX2N1cnJlbnRNYXA6IE1hcDxudW1iZXIsIENvbXBvbmVudFNJRD4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgc3RhdGljIHJldHVyblZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjdG9yM18wOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBWZWN0b3IzXzE6IE11dGFibGVWZWN0b3IzID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcFZlY3RvcjNfMjogTXV0YWJsZVZlY3RvcjMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wTWF0cml4NDRfMCA9IE11dGFibGVNYXRyaXg0NC56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wTWF0cml4NDRfMSA9IE11dGFibGVNYXRyaXg0NC56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fYmlhc01hdHJpeFdlYkdMID0gTWF0cml4NDQuZnJvbUNvcHkxNkNvbHVtbk1ham9yKFxuICAgIDAuNSxcbiAgICAwLjAsXG4gICAgMC4wLFxuICAgIDAuMCxcbiAgICAwLjAsXG4gICAgMC41LFxuICAgIDAuMCxcbiAgICAwLjAsXG4gICAgMC4wLFxuICAgIDAuMCxcbiAgICAwLjUsXG4gICAgMC4wLFxuICAgIDAuNSxcbiAgICAwLjUsXG4gICAgMC41LFxuICAgIDEuMFxuICApO1xuICBwcml2YXRlIHN0YXRpYyBfX2JpYXNNYXRyaXhXZWJHUFUgPSBNYXRyaXg0NC5mcm9tQ29weTE2Q29sdW1uTWFqb3IoXG4gICAgMC41LFxuICAgIDAuMCxcbiAgICAwLjAsXG4gICAgMC4wLFxuICAgIDAuMCxcbiAgICAtMC41LFxuICAgIDAuMCxcbiAgICAwLjAsXG4gICAgMC4wLFxuICAgIDAuMCxcbiAgICAxLjAsXG4gICAgMC4wLFxuICAgIDAuNSxcbiAgICAwLjUsXG4gICAgMC4wLFxuICAgIDEuMFxuICApO1xuICBfeHJMZWZ0ID0gZmFsc2U7XG4gIF94clJpZ2h0ID0gZmFsc2U7XG4gIHB1YmxpYyBpc1N5bmNUb0xpZ2h0ID0gZmFsc2U7XG5cbiAgcHJpdmF0ZSBfX2ZydXN0dW0gPSBuZXcgRnJ1c3R1bSgpO1xuXG4gIHByaXZhdGUgX191cGRhdGVDb3VudCA9IDA7XG4gIHByaXZhdGUgX19sYXN0VXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyBDYW1lcmFDb21wb25lbnQgaW5zdGFuY2UuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBlbnRpdHlVaWQgLSBUaGUgdW5pcXVlIGlkZW50aWZpZXIgb2YgdGhlIGVudGl0eSB0aGlzIGNvbXBvbmVudCBiZWxvbmdzIHRvXG4gICAqIEBwYXJhbSBjb21wb25lbnRTaWQgLSBUaGUgY29tcG9uZW50IHN5c3RlbSBpZGVudGlmaWVyXG4gICAqIEBwYXJhbSBlbnRpdHlSZXBvc2l0b3J5IC0gVGhlIGVudGl0eSByZXBvc2l0b3J5IGluc3RhbmNlXG4gICAqIEBwYXJhbSBpc1JlVXNlIC0gV2hldGhlciB0aGlzIGNvbXBvbmVudCBpcyBiZWluZyByZXVzZWQgZnJvbSBhIHBvb2xcbiAgICovXG4gIGNvbnN0cnVjdG9yKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGVudGl0eVVpZDogRW50aXR5VUlELFxuICAgIGNvbXBvbmVudFNpZDogQ29tcG9uZW50U0lELFxuICAgIGVudGl0eVJlcG9zaXRvcnk6IEVudGl0eVJlcG9zaXRvcnksXG4gICAgaXNSZVVzZTogYm9vbGVhblxuICApIHtcbiAgICBzdXBlcihlbmdpbmUsIGVudGl0eVVpZCwgY29tcG9uZW50U2lkLCBlbnRpdHlSZXBvc2l0b3J5LCBpc1JlVXNlKTtcblxuICAgIHRoaXMuc2V0Rm92eUFuZENoYW5nZUZvY2FsTGVuZ3RoKDkwKTtcblxuICAgIGlmIChDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudChlbmdpbmUpID09PSAtMSkge1xuICAgICAgQ2FtZXJhQ29tcG9uZW50LnNldEN1cnJlbnQoZW5naW5lLCBjb21wb25lbnRTaWQpO1xuICAgIH1cblxuICAgIHRoaXMuc3VibWl0VG9BbGxvY2F0aW9uKGVuZ2luZS5jb25maWcuY2FtZXJhQ29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3LCBpc1JlVXNlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IGFjdGl2ZSBjYW1lcmEgY29tcG9uZW50IElEIGZvciBhIHNwZWNpZmljIGVuZ2luZS5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHJldHVybnMgVGhlIGNvbXBvbmVudCBzeXN0ZW0gaWRlbnRpZmllciBvZiB0aGUgY3VycmVudCBhY3RpdmUgY2FtZXJhIGZvciB0aGUgZW5naW5lXG4gICAqL1xuICBzdGF0aWMgZ2V0Q3VycmVudChlbmdpbmU6IEVuZ2luZSk6IENvbXBvbmVudFNJRCB7XG4gICAgcmV0dXJuIHRoaXMuX19jdXJyZW50TWFwLmdldChlbmdpbmUuZW5naW5lVWlkKSA/PyAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjdXJyZW50IGFjdGl2ZSBjYW1lcmEgY29tcG9uZW50IGZvciBhIHNwZWNpZmljIGVuZ2luZS5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGNvbXBvbmVudFNJRCAtIFRoZSBjb21wb25lbnQgc3lzdGVtIGlkZW50aWZpZXIgb2YgdGhlIGNhbWVyYSB0byBzZXQgYXMgY3VycmVudFxuICAgKi9cbiAgc3RhdGljIHNldEN1cnJlbnQoZW5naW5lOiBFbmdpbmUsIGNvbXBvbmVudFNJRDogQ29tcG9uZW50U0lEKTogdm9pZCB7XG4gICAgdGhpcy5fX2N1cnJlbnRNYXAuc2V0KGVuZ2luZS5lbmdpbmVVaWQsIGNvbXBvbmVudFNJRCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdXBkYXRlIGNvdW50IGZvciB0aGlzIGNhbWVyYSBjb21wb25lbnQuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBudW1iZXIgb2YgdGltZXMgdGhpcyBjYW1lcmEgaGFzIGJlZW4gdXBkYXRlZFxuICAgKi9cbiAgZ2V0IHVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fdXBkYXRlQ291bnQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdXBkYXRlIGNvdW50IG9mIHRoZSBjdXJyZW50IGFjdGl2ZSBjYW1lcmEuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEByZXR1cm5zIFRoZSB1cGRhdGUgY291bnQgb2YgdGhlIGN1cnJlbnQgY2FtZXJhLCBvciAwIGlmIG5vIGNhbWVyYSBpcyBhY3RpdmVcbiAgICovXG4gIHN0YXRpYyBnZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBjb25zdCBjdXJyZW50Q2FtZXJhQ29tcG9uZW50ID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFxuICAgICAgQ2FtZXJhQ29tcG9uZW50LFxuICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQoZW5naW5lKVxuICAgICkgYXMgdW5rbm93biBhcyBDYW1lcmFDb21wb25lbnQ7XG4gICAgcmV0dXJuIGN1cnJlbnRDYW1lcmFDb21wb25lbnQ/LnVwZGF0ZUNvdW50ID8/IDA7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY2FtZXJhIHR5cGUgKHBlcnNwZWN0aXZlLCBvcnRob2dyYXBoaWMsIG9yIGZydXN0dW0pLlxuICAgKlxuICAgKiBAcGFyYW0gdHlwZSAtIFRoZSBjYW1lcmEgdHlwZSB0byBzZXRcbiAgICovXG4gIHNldCB0eXBlKHR5cGU6IENhbWVyYVR5cGVFbnVtKSB7XG4gICAgdGhpcy5fX3R5cGUgPSB0eXBlO1xuICAgIGlmICh0eXBlID09PSBDYW1lcmFUeXBlLk9ydGhvZ3JhcGhpYykge1xuICAgICAgdGhpcy5fcGFyYW1ldGVycy56ID0gMTtcbiAgICAgIHRoaXMuX3BhcmFtZXRlcnMudyA9IDE7XG4gICAgICB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIueiA9IDE7XG4gICAgICB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIudyA9IDE7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuc2V0Rm92eUFuZENoYW5nZUZvY2FsTGVuZ3RoKDkwKTtcbiAgICAgIHRoaXMuX3BhcmFtZXRlcnMudyA9IDE7XG4gICAgICB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIueiA9IDkwO1xuICAgICAgdGhpcy5fcGFyYW1ldGVyc0lubmVyLncgPSAxO1xuICAgIH1cblxuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhbWVyYSB0eXBlLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgY3VycmVudCBjYW1lcmEgdHlwZVxuICAgKi9cbiAgZ2V0IHR5cGUoKSB7XG4gICAgcmV0dXJuIHRoaXMuX190eXBlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhbWVyYSBleWUgcG9zaXRpb24gKGFsd2F5cyAoMCwwLDApIGluIFJob2Rvbml0ZSkuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBleWUgcG9zaXRpb24gdmVjdG9yIChhbHdheXMgemVybylcbiAgICovXG4gIGdldCBleWUoKSB7XG4gICAgLy8gSW4gUmhvZG9uaXRlLCBleWUgaXMgYWx3YXlzICgwLDAsMCkuIFVzZSBUcmFuc2Zvcm1Db21wb25lbnQgZm9yIENhbWVyYSBwb3NpdGlvbmluZ1xuICAgIHJldHVybiBDYW1lcmFDb21wb25lbnQuX2V5ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBdHRlbXB0cyB0byBzZXQgdGhlIGV5ZSBwb3NpdGlvbiAodGhyb3dzIGVycm9yIGFzIHRoaXMgaXMgbm90IHN1cHBvcnRlZCkuXG4gICAqXG4gICAqIEBwYXJhbSBub1VzZVZlYyAtIFRoZSB2ZWN0b3IgdG8gc2V0IChub3QgdXNlZClcbiAgICogQHRocm93cyBBbHdheXMgdGhyb3dzIGFuIGVycm9yIGFzIGV5ZSBwb3NpdGlvbmluZyBzaG91bGQgdXNlIFRyYW5zZm9ybUNvbXBvbmVudFxuICAgKi9cbiAgc2V0IGV5ZShfbm9Vc2VWZWM6IFZlY3RvcjMpIHtcbiAgICB0aHJvdyBFcnJvcignSW4gUmhvZG9uaXRlLCBleWUgaXMgYWx3YXlzICgwLDAsMCkuIFVzZSBUcmFuc2Zvcm1Db21wb25lbnQgZm9yIENhbWVyYSBwb3NpdGlvbmluZy4nKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBpbnRlcm5hbCBleWUgcG9zaXRpb24uXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBpbnRlcm5hbCBleWUgcG9zaXRpb24gdmVjdG9yXG4gICAqL1xuICBnZXQgZXllSW5uZXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX2V5ZUlubmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGludGVybmFsIGV5ZSBwb3NpdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIHZlYyAtIFRoZSB2ZWN0b3IgdG8gc2V0IGFzIHRoZSBpbnRlcm5hbCBleWUgcG9zaXRpb25cbiAgICogQGludGVybmFsXG4gICAqL1xuICBzZXQgZXllSW5uZXIodmVjOiBWZWN0b3IzKSB7XG4gICAgdGhpcy5fZXllSW5uZXIuY29weUNvbXBvbmVudHModmVjKTtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBpbnRlcm5hbCB1cCB2ZWN0b3IuXG4gICAqXG4gICAqIEBwYXJhbSB2ZWMgLSBUaGUgdmVjdG9yIHRvIHNldCBhcyB0aGUgaW50ZXJuYWwgdXAgZGlyZWN0aW9uXG4gICAqL1xuICBzZXQgdXBJbm5lcih2ZWM6IFZlY3RvcjMpIHtcbiAgICB0aGlzLl91cElubmVyLmNvcHlDb21wb25lbnRzKHZlYyk7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdXAgdmVjdG9yIG9mIHRoZSBjYW1lcmEuXG4gICAqXG4gICAqIEBwYXJhbSB2ZWMgLSBUaGUgdmVjdG9yIHRvIHNldCBhcyB0aGUgdXAgZGlyZWN0aW9uXG4gICAqL1xuICBzZXQgdXAodmVjOiBWZWN0b3IzKSB7XG4gICAgdGhpcy5fdXAuY29weUNvbXBvbmVudHModmVjKTtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB1cCB2ZWN0b3Igb2YgdGhlIGNhbWVyYS5cbiAgICpcbiAgICogQHJldHVybnMgQSBjb3B5IG9mIHRoZSB1cCB2ZWN0b3JcbiAgICovXG4gIGdldCB1cCgpIHtcbiAgICByZXR1cm4gdGhpcy5fdXAuY2xvbmUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBpbnRlcm5hbCB1cCB2ZWN0b3IuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBpbnRlcm5hbCB1cCB2ZWN0b3JcbiAgICovXG4gIGdldCB1cElubmVyKCkge1xuICAgIHJldHVybiB0aGlzLl91cElubmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGRpcmVjdGlvbiB2ZWN0b3Igb2YgdGhlIGNhbWVyYSBhbmQgYXV0b21hdGljYWxseSBhZGp1c3RzIHRoZSB1cCB2ZWN0b3IgdG8gcmVtYWluIG9ydGhvZ29uYWwuXG4gICAqXG4gICAqIEBwYXJhbSB2ZWMgLSBUaGUgbmV3IGRpcmVjdGlvbiB2ZWN0b3IgZm9yIHRoZSBjYW1lcmFcbiAgICovXG4gIHNldCBkaXJlY3Rpb24odmVjOiBWZWN0b3IzKSB7XG4gICAgY29uc3Qgb2xkRGlyZWN0aW9uID0gdGhpcy5fZGlyZWN0aW9uO1xuICAgIGNvbnN0IG5ld0RpcmVjdGlvbiA9IHZlYztcbiAgICBjb25zdCBvbGRVcCA9IHRoaXMuX3VwO1xuXG4gICAgY29uc3Qgb3J0aG9nb25hbFZlY3Rvck5ld0RpcmVjdGlvbkFuZE9sZFVwID0gTXV0YWJsZVZlY3RvcjMuY3Jvc3NUbyhcbiAgICAgIG5ld0RpcmVjdGlvbixcbiAgICAgIG9sZFVwLFxuICAgICAgQ2FtZXJhQ29tcG9uZW50Ll9fdG1wVmVjdG9yM18wXG4gICAgKTtcbiAgICBjb25zdCBpc09ydGhvZ29uYWxOZXdEaXJlY3Rpb25BbmRPbGRVcCA9IG9ydGhvZ29uYWxWZWN0b3JOZXdEaXJlY3Rpb25BbmRPbGRVcC5sZW5ndGgoKSA9PT0gMC4wO1xuXG4gICAgbGV0IG5ld1VwTm9uTm9ybWFsaXplOiBNdXRhYmxlVmVjdG9yMztcbiAgICBpZiAoaXNPcnRob2dvbmFsTmV3RGlyZWN0aW9uQW5kT2xkVXApIHtcbiAgICAgIGNvbnN0IHJlbGF0aXZlWGF4aXMgPSBNdXRhYmxlVmVjdG9yMy5jcm9zc1RvKG9sZERpcmVjdGlvbiwgb2xkVXAsIENhbWVyYUNvbXBvbmVudC5fX3RtcFZlY3RvcjNfMSk7XG4gICAgICBuZXdVcE5vbk5vcm1hbGl6ZSA9IE11dGFibGVWZWN0b3IzLmNyb3NzVG8ocmVsYXRpdmVYYXhpcywgbmV3RGlyZWN0aW9uLCBDYW1lcmFDb21wb25lbnQuX190bXBWZWN0b3IzXzIpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBuZXdEaXJlY3Rpb25Db21wb25lbnRJbk9sZFVwID0gTXV0YWJsZVZlY3RvcjMubXVsdGlwbHlUbyhcbiAgICAgICAgbmV3RGlyZWN0aW9uLFxuICAgICAgICBuZXdEaXJlY3Rpb24uZG90KG9sZFVwKSxcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50Ll9fdG1wVmVjdG9yM18xXG4gICAgICApO1xuICAgICAgbmV3VXBOb25Ob3JtYWxpemUgPSBNdXRhYmxlVmVjdG9yMy5zdWJ0cmFjdFRvKFxuICAgICAgICBvbGRVcCxcbiAgICAgICAgbmV3RGlyZWN0aW9uQ29tcG9uZW50SW5PbGRVcCxcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50Ll9fdG1wVmVjdG9yM18yXG4gICAgICApO1xuICAgIH1cblxuICAgIHRoaXMuX3VwLmNvcHlDb21wb25lbnRzKG5ld1VwTm9uTm9ybWFsaXplKS5ub3JtYWxpemUoKTtcbiAgICB0aGlzLl9kaXJlY3Rpb24uY29weUNvbXBvbmVudHMobmV3RGlyZWN0aW9uKTtcblxuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGludGVybmFsIGRpcmVjdGlvbiB2ZWN0b3IuXG4gICAqXG4gICAqIEBwYXJhbSB2ZWMgLSBUaGUgdmVjdG9yIHRvIHNldCBhcyB0aGUgaW50ZXJuYWwgZGlyZWN0aW9uXG4gICAqL1xuICBzZXQgZGlyZWN0aW9uSW5uZXIodmVjOiBWZWN0b3IzKSB7XG4gICAgdGhpcy5fZGlyZWN0aW9uSW5uZXIuY29weUNvbXBvbmVudHModmVjKTtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBkaXJlY3Rpb24gdmVjdG9yIG9mIHRoZSBjYW1lcmEuXG4gICAqXG4gICAqIEByZXR1cm5zIEEgY29weSBvZiB0aGUgZGlyZWN0aW9uIHZlY3RvclxuICAgKi9cbiAgZ2V0IGRpcmVjdGlvbigpIHtcbiAgICByZXR1cm4gdGhpcy5fZGlyZWN0aW9uLmNsb25lKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW50ZXJuYWwgZGlyZWN0aW9uIHZlY3Rvci5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGludGVybmFsIGRpcmVjdGlvbiB2ZWN0b3JcbiAgICovXG4gIGdldCBkaXJlY3Rpb25Jbm5lcigpIHtcbiAgICByZXR1cm4gdGhpcy5fZGlyZWN0aW9uSW5uZXI7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY29ybmVyIHBhcmFtZXRlcnMgKGxlZnQsIHJpZ2h0LCB0b3AsIGJvdHRvbSkgZm9yIGZydXN0dW0gY2FtZXJhLlxuICAgKlxuICAgKiBAcGFyYW0gdmVjIC0gVGhlIGNvcm5lciB2ZWN0b3IgKHg6IGxlZnQsIHk6IHJpZ2h0LCB6OiB0b3AsIHc6IGJvdHRvbSlcbiAgICovXG4gIHNldCBjb3JuZXIodmVjOiBWZWN0b3I0KSB7XG4gICAgdGhpcy5fY29ybmVyLmNvcHlDb21wb25lbnRzKHZlYyk7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29ybmVyIHBhcmFtZXRlcnMuXG4gICAqXG4gICAqIEByZXR1cm5zIEEgY29weSBvZiB0aGUgY29ybmVyIHZlY3RvclxuICAgKi9cbiAgZ2V0IGNvcm5lcigpOiBWZWN0b3I0IHtcbiAgICByZXR1cm4gdGhpcy5fY29ybmVyLmNsb25lKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgbGVmdCBjbGlwcGluZyBwbGFuZSBwb3NpdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIGxlZnQgY2xpcHBpbmcgcGxhbmUgcG9zaXRpb25cbiAgICovXG4gIHNldCBsZWZ0KHZhbHVlOiBudW1iZXIpIHtcbiAgICB0aGlzLl9jb3JuZXIueCA9IHZhbHVlO1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGludGVybmFsIGxlZnQgY2xpcHBpbmcgcGxhbmUgcG9zaXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSB2YWx1ZSAtIFRoZSBpbnRlcm5hbCBsZWZ0IGNsaXBwaW5nIHBsYW5lIHBvc2l0aW9uXG4gICAqL1xuICBzZXQgbGVmdElubmVyKHZhbHVlOiBudW1iZXIpIHtcbiAgICB0aGlzLl9jb3JuZXJJbm5lci54ID0gdmFsdWU7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbGVmdCBjbGlwcGluZyBwbGFuZSBwb3NpdGlvbi5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGxlZnQgY2xpcHBpbmcgcGxhbmUgcG9zaXRpb25cbiAgICovXG4gIGdldCBsZWZ0KCkge1xuICAgIHJldHVybiB0aGlzLl9jb3JuZXIueDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSByaWdodCBjbGlwcGluZyBwbGFuZSBwb3NpdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIHJpZ2h0IGNsaXBwaW5nIHBsYW5lIHBvc2l0aW9uXG4gICAqL1xuICBzZXQgcmlnaHQodmFsdWU6IG51bWJlcikge1xuICAgIHRoaXMuX2Nvcm5lci55ID0gdmFsdWU7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgaW50ZXJuYWwgcmlnaHQgY2xpcHBpbmcgcGxhbmUgcG9zaXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSB2YWx1ZSAtIFRoZSBpbnRlcm5hbCByaWdodCBjbGlwcGluZyBwbGFuZSBwb3NpdGlvblxuICAgKi9cbiAgc2V0IHJpZ2h0SW5uZXIodmFsdWU6IG51bWJlcikge1xuICAgIHRoaXMuX2Nvcm5lcklubmVyLnkgPSB2YWx1ZTtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSByaWdodCBjbGlwcGluZyBwbGFuZSBwb3NpdGlvbi5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHJpZ2h0IGNsaXBwaW5nIHBsYW5lIHBvc2l0aW9uXG4gICAqL1xuICBnZXQgcmlnaHQoKSB7XG4gICAgcmV0dXJuIHRoaXMuX2Nvcm5lci55O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHRvcCBjbGlwcGluZyBwbGFuZSBwb3NpdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIHRvcCBjbGlwcGluZyBwbGFuZSBwb3NpdGlvblxuICAgKi9cbiAgc2V0IHRvcCh2YWx1ZTogbnVtYmVyKSB7XG4gICAgdGhpcy5fY29ybmVyLnogPSB2YWx1ZTtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBpbnRlcm5hbCB0b3AgY2xpcHBpbmcgcGxhbmUgcG9zaXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSB2YWx1ZSAtIFRoZSBpbnRlcm5hbCB0b3AgY2xpcHBpbmcgcGxhbmUgcG9zaXRpb25cbiAgICovXG4gIHNldCB0b3BJbm5lcih2YWx1ZTogbnVtYmVyKSB7XG4gICAgdGhpcy5fY29ybmVySW5uZXIueiA9IHZhbHVlO1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHRvcCBjbGlwcGluZyBwbGFuZSBwb3NpdGlvbi5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHRvcCBjbGlwcGluZyBwbGFuZSBwb3NpdGlvblxuICAgKi9cbiAgZ2V0IHRvcCgpIHtcbiAgICByZXR1cm4gdGhpcy5fY29ybmVyLno7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgYm90dG9tIGNsaXBwaW5nIHBsYW5lIHBvc2l0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgYm90dG9tIGNsaXBwaW5nIHBsYW5lIHBvc2l0aW9uXG4gICAqL1xuICBzZXQgYm90dG9tKHZhbHVlOiBudW1iZXIpIHtcbiAgICB0aGlzLl9jb3JuZXIudyA9IHZhbHVlO1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGludGVybmFsIGJvdHRvbSBjbGlwcGluZyBwbGFuZSBwb3NpdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIGludGVybmFsIGJvdHRvbSBjbGlwcGluZyBwbGFuZSBwb3NpdGlvblxuICAgKi9cbiAgc2V0IGJvdHRvbUlubmVyKHZhbHVlOiBudW1iZXIpIHtcbiAgICB0aGlzLl9jb3JuZXJJbm5lci53ID0gdmFsdWU7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgYm90dG9tIGNsaXBwaW5nIHBsYW5lIHBvc2l0aW9uLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgYm90dG9tIGNsaXBwaW5nIHBsYW5lIHBvc2l0aW9uXG4gICAqL1xuICBnZXQgYm90dG9tKCkge1xuICAgIHJldHVybiB0aGlzLl9jb3JuZXIudztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBpbnRlcm5hbCBjb3JuZXIgcGFyYW1ldGVycy5cbiAgICpcbiAgICogQHBhcmFtIHZlYyAtIFRoZSBpbnRlcm5hbCBjb3JuZXIgdmVjdG9yXG4gICAqL1xuICBzZXQgY29ybmVySW5uZXIodmVjOiBWZWN0b3I0KSB7XG4gICAgdGhpcy5fY29ybmVySW5uZXIuY29weUNvbXBvbmVudHModmVjKTtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBpbnRlcm5hbCBjb3JuZXIgcGFyYW1ldGVycy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGludGVybmFsIGNvcm5lciB2ZWN0b3JcbiAgICovXG4gIGdldCBjb3JuZXJJbm5lcigpIHtcbiAgICByZXR1cm4gdGhpcy5fY29ybmVySW5uZXI7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgaW50ZXJuYWwgY2FtZXJhIHBhcmFtZXRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSB2ZWMgLSBUaGUgaW50ZXJuYWwgcGFyYW1ldGVycyB2ZWN0b3JcbiAgICovXG4gIHNldCBwYXJhbWV0ZXJzSW5uZXIodmVjOiBWZWN0b3I0KSB7XG4gICAgdGhpcy5fcGFyYW1ldGVyc0lubmVyLmNvcHlDb21wb25lbnRzKHZlYyk7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW50ZXJuYWwgY2FtZXJhIHBhcmFtZXRlcnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBpbnRlcm5hbCBwYXJhbWV0ZXJzIHZlY3RvclxuICAgKi9cbiAgZ2V0IHBhcmFtZXRlcnNJbm5lcigpIHtcbiAgICByZXR1cm4gdGhpcy5fcGFyYW1ldGVyc0lubmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhbWVyYSBwYXJhbWV0ZXJzLlxuICAgKlxuICAgKiBAcmV0dXJucyBBIGNvcHkgb2YgdGhlIHBhcmFtZXRlcnMgdmVjdG9yXG4gICAqL1xuICBnZXQgcGFyYW1ldGVycygpOiBWZWN0b3I0IHtcbiAgICByZXR1cm4gdGhpcy5fcGFyYW1ldGVycy5jbG9uZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIG5lYXIgY2xpcHBpbmcgcGxhbmUgZGlzdGFuY2UuXG4gICAqXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgbmVhciBjbGlwcGluZyBwbGFuZSBkaXN0YW5jZVxuICAgKi9cbiAgc2V0IHpOZWFyKHZhbDogbnVtYmVyKSB7XG4gICAgdGhpcy5fcGFyYW1ldGVycy54ID0gdmFsO1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGludGVybmFsIG5lYXIgY2xpcHBpbmcgcGxhbmUgZGlzdGFuY2UuXG4gICAqXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgaW50ZXJuYWwgbmVhciBjbGlwcGluZyBwbGFuZSBkaXN0YW5jZVxuICAgKi9cbiAgc2V0IHpOZWFySW5uZXIodmFsOiBudW1iZXIpIHtcbiAgICB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIueCA9IHZhbDtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBpbnRlcm5hbCBuZWFyIGNsaXBwaW5nIHBsYW5lIGRpc3RhbmNlLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaW50ZXJuYWwgbmVhciBjbGlwcGluZyBwbGFuZSBkaXN0YW5jZVxuICAgKi9cbiAgZ2V0IHpOZWFySW5uZXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX3BhcmFtZXRlcnNJbm5lci54O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG5lYXIgY2xpcHBpbmcgcGxhbmUgZGlzdGFuY2UuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBuZWFyIGNsaXBwaW5nIHBsYW5lIGRpc3RhbmNlXG4gICAqL1xuICBnZXQgek5lYXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX3BhcmFtZXRlcnMueDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBmb2NhbCBsZW5ndGggYW5kIGF1dG9tYXRpY2FsbHkgY2FsY3VsYXRlcyB0aGUgZmllbGQgb2Ygdmlldy5cbiAgICpcbiAgICogQHBhcmFtIHZhbCAtIFRoZSBmb2NhbCBsZW5ndGggaW4gbWlsbGltZXRlcnNcbiAgICovXG4gIHNldCBmb2NhbExlbmd0aCh2YWw6IG51bWJlcikge1xuICAgIHRoaXMuX2ZvY2FsTGVuZ3RoID0gdmFsO1xuICAgIHRoaXMuX3BhcmFtZXRlcnMueiA9IDIgKiBNYXRoVXRpbC5yYWRpYW5Ub0RlZ3JlZShNYXRoLmF0YW4odGhpcy5fZmlsbUhlaWdodCAvICh2YWwgKiAyKSkpO1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGZvY2FsIGxlbmd0aC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGZvY2FsIGxlbmd0aCBpbiBtaWxsaW1ldGVyc1xuICAgKi9cbiAgZ2V0IGZvY2FsTGVuZ3RoKCkge1xuICAgIHJldHVybiB0aGlzLl9mb2NhbExlbmd0aDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBpbnRlcm5hbCBmb2NhbCBsZW5ndGggYW5kIGNhbGN1bGF0ZXMgdGhlIGZpZWxkIG9mIHZpZXcuXG4gICAqXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgaW50ZXJuYWwgZm9jYWwgbGVuZ3RoXG4gICAqL1xuICBzZXQgZm9jYWxMZW5ndGhJbm5lcih2YWw6IG51bWJlcikge1xuICAgIHRoaXMuX3BhcmFtZXRlcnNJbm5lci56ID0gMiAqIE1hdGhVdGlsLnJhZGlhblRvRGVncmVlKE1hdGguYXRhbih0aGlzLl9maWxtSGVpZ2h0IC8gKHZhbCAqIDIpKSk7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW50ZXJuYWwgZm9jYWwgbGVuZ3RoLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaW50ZXJuYWwgZm9jYWwgbGVuZ3RoXG4gICAqL1xuICBnZXQgZm9jYWxMZW5ndGhJbm5lcigpIHtcbiAgICByZXR1cm4gdGhpcy5fcGFyYW1ldGVyc0lubmVyLno7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgZmFyIGNsaXBwaW5nIHBsYW5lIGRpc3RhbmNlLlxuICAgKlxuICAgKiBAcGFyYW0gdmFsIC0gVGhlIGZhciBjbGlwcGluZyBwbGFuZSBkaXN0YW5jZVxuICAgKi9cbiAgc2V0IHpGYXIodmFsOiBudW1iZXIpIHtcbiAgICB0aGlzLl9wYXJhbWV0ZXJzLnkgPSB2YWw7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgaW50ZXJuYWwgZmFyIGNsaXBwaW5nIHBsYW5lIGRpc3RhbmNlLlxuICAgKlxuICAgKiBAcGFyYW0gdmFsIC0gVGhlIGludGVybmFsIGZhciBjbGlwcGluZyBwbGFuZSBkaXN0YW5jZVxuICAgKi9cbiAgc2V0IHpGYXJJbm5lcih2YWw6IG51bWJlcikge1xuICAgIHRoaXMuX3BhcmFtZXRlcnNJbm5lci55ID0gdmFsO1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGludGVybmFsIGZhciBjbGlwcGluZyBwbGFuZSBkaXN0YW5jZS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGludGVybmFsIGZhciBjbGlwcGluZyBwbGFuZSBkaXN0YW5jZVxuICAgKi9cbiAgZ2V0IHpGYXJJbm5lcigpIHtcbiAgICByZXR1cm4gdGhpcy5fcGFyYW1ldGVyc0lubmVyLnk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZmFyIGNsaXBwaW5nIHBsYW5lIGRpc3RhbmNlLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgZmFyIGNsaXBwaW5nIHBsYW5lIGRpc3RhbmNlXG4gICAqL1xuICBnZXQgekZhcigpIHtcbiAgICByZXR1cm4gdGhpcy5fcGFyYW1ldGVycy55O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGZpZWxkIG9mIHZpZXcgYW5kIGFkanVzdHMgdGhlIGZpbG0gc2l6ZSBhY2NvcmRpbmdseS5cbiAgICpcbiAgICogQHBhcmFtIGRlZ3JlZSAtIFRoZSBmaWVsZCBvZiB2aWV3IGluIGRlZ3JlZXNcbiAgICovXG4gIHNldEZvdnlBbmRDaGFuZ2VGaWxtU2l6ZShkZWdyZWU6IG51bWJlcikge1xuICAgIHRoaXMuX3BhcmFtZXRlcnMueiA9IGRlZ3JlZTtcbiAgICB0aGlzLl9maWxtSGVpZ2h0ID0gMiAqIHRoaXMuZm9jYWxMZW5ndGggKiBNYXRoLnRhbihNYXRoVXRpbC5kZWdyZWVUb1JhZGlhbihkZWdyZWUpIC8gMik7XG4gICAgdGhpcy5fZmlsbVdpZHRoID0gdGhpcy5fZmlsbUhlaWdodCAqIHRoaXMuYXNwZWN0O1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGZpZWxkIG9mIHZpZXcgYW5kIGFkanVzdHMgdGhlIGZvY2FsIGxlbmd0aCBhY2NvcmRpbmdseS5cbiAgICpcbiAgICogQHBhcmFtIGRlZ3JlZSAtIFRoZSBmaWVsZCBvZiB2aWV3IGluIGRlZ3JlZXNcbiAgICovXG4gIHNldEZvdnlBbmRDaGFuZ2VGb2NhbExlbmd0aChkZWdyZWU6IG51bWJlcikge1xuICAgIHRoaXMuX3BhcmFtZXRlcnMueiA9IGRlZ3JlZTtcbiAgICB0aGlzLl9mb2NhbExlbmd0aCA9IHRoaXMuX2ZpbG1IZWlnaHQgLyAyIC8gTWF0aC50YW4oTWF0aFV0aWwuZGVncmVlVG9SYWRpYW4oZGVncmVlKSAvIDIpO1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGZpZWxkIG9mIHZpZXcuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBmaWVsZCBvZiB2aWV3IGluIGRlZ3JlZXNcbiAgICovXG4gIGdldCBmb3Z5KCkge1xuICAgIHJldHVybiB0aGlzLl9wYXJhbWV0ZXJzLno7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgaW50ZXJuYWwgZmllbGQgb2Ygdmlldy5cbiAgICpcbiAgICogQHBhcmFtIHZhbCAtIFRoZSBpbnRlcm5hbCBmaWVsZCBvZiB2aWV3IGluIGRlZ3JlZXNcbiAgICovXG4gIHNldCBmb3Z5SW5uZXIodmFsOiBudW1iZXIpIHtcbiAgICB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIueiA9IHZhbDtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBhc3BlY3QgcmF0aW8gYW5kIGFkanVzdHMgdGhlIGZpbG0gd2lkdGggYWNjb3JkaW5nbHkuXG4gICAqXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgYXNwZWN0IHJhdGlvICh3aWR0aC9oZWlnaHQpXG4gICAqL1xuICBzZXQgYXNwZWN0KHZhbDogbnVtYmVyKSB7XG4gICAgdGhpcy5fcGFyYW1ldGVycy53ID0gdmFsO1xuICAgIHRoaXMuX2ZpbG1XaWR0aCA9IHRoaXMuX2ZpbG1IZWlnaHQgKiB2YWw7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgaW50ZXJuYWwgYXNwZWN0IHJhdGlvLlxuICAgKlxuICAgKiBAcGFyYW0gdmFsIC0gVGhlIGludGVybmFsIGFzcGVjdCByYXRpb1xuICAgKi9cbiAgc2V0IGFzcGVjdElubmVyKHZhbDogbnVtYmVyKSB7XG4gICAgdGhpcy5fcGFyYW1ldGVyc0lubmVyLncgPSB2YWw7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW50ZXJuYWwgYXNwZWN0IHJhdGlvLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaW50ZXJuYWwgYXNwZWN0IHJhdGlvXG4gICAqL1xuICBnZXQgYXNwZWN0SW5uZXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX3BhcmFtZXRlcnNJbm5lci53O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGFzcGVjdCByYXRpby5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGFzcGVjdCByYXRpb1xuICAgKi9cbiAgZ2V0IGFzcGVjdCgpIHtcbiAgICByZXR1cm4gdGhpcy5fcGFyYW1ldGVycy53O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIFggbWFnbmlmaWNhdGlvbiBmb3Igb3J0aG9ncmFwaGljIHByb2plY3Rpb24uXG4gICAqXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgWCBtYWduaWZpY2F0aW9uIHZhbHVlXG4gICAqL1xuICBzZXQgeE1hZyh2YWw6IG51bWJlcikge1xuICAgIHRoaXMuX3BhcmFtZXRlcnMueiA9IHZhbDtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBYIG1hZ25pZmljYXRpb24gZm9yIG9ydGhvZ3JhcGhpYyBwcm9qZWN0aW9uLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgWCBtYWduaWZpY2F0aW9uIHZhbHVlXG4gICAqL1xuICBnZXQgeE1hZygpIHtcbiAgICByZXR1cm4gdGhpcy5fcGFyYW1ldGVycy56O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIFkgbWFnbmlmaWNhdGlvbiBmb3Igb3J0aG9ncmFwaGljIHByb2plY3Rpb24uXG4gICAqXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgWSBtYWduaWZpY2F0aW9uIHZhbHVlXG4gICAqL1xuICBzZXQgeU1hZyh2YWw6IG51bWJlcikge1xuICAgIHRoaXMuX3BhcmFtZXRlcnMudyA9IHZhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBZIG1hZ25pZmljYXRpb24gZm9yIG9ydGhvZ3JhcGhpYyBwcm9qZWN0aW9uLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgWSBtYWduaWZpY2F0aW9uIHZhbHVlXG4gICAqL1xuICBnZXQgeU1hZygpIHtcbiAgICByZXR1cm4gdGhpcy5fcGFyYW1ldGVycy53O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbXBvbmVudCB0eXBlIGlkZW50aWZpZXIgZm9yIGNhbWVyYSBjb21wb25lbnRzLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgY2FtZXJhIGNvbXBvbmVudCB0eXBlIGlkZW50aWZpZXJcbiAgICovXG4gIHN0YXRpYyBnZXQgY29tcG9uZW50VElEKCkge1xuICAgIHJldHVybiBXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb21wb25lbnQgdHlwZSBpZGVudGlmaWVyIGZvciB0aGlzIGNhbWVyYSBjb21wb25lbnQuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBjYW1lcmEgY29tcG9uZW50IHR5cGUgaWRlbnRpZmllclxuICAgKi9cbiAgZ2V0IGNvbXBvbmVudFRJRCgpOiBDb21wb25lbnRUSUQge1xuICAgIHJldHVybiBXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIGFuZCByZXR1cm5zIHRoZSBwcm9qZWN0aW9uIG1hdHJpeCBiYXNlZCBvbiBjYW1lcmEgcGFyYW1ldGVycy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGNhbGN1bGF0ZWQgcHJvamVjdGlvbiBtYXRyaXhcbiAgICovXG4gIGNhbGNQcm9qZWN0aW9uTWF0cml4KCkge1xuICAgIGNvbnN0IHpOZWFyID0gdGhpcy5fcGFyYW1ldGVyc0lubmVyLng7XG4gICAgY29uc3QgekZhciA9IHRoaXMuX3BhcmFtZXRlcnNJbm5lci55O1xuXG4gICAgaWYgKHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBpZiAodGhpcy50eXBlID09PSBDYW1lcmFUeXBlLlBlcnNwZWN0aXZlKSB7XG4gICAgICAgIGNvbnN0IGZvdnkgPSB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIuejtcbiAgICAgICAgbGV0IGFzcGVjdCA9IHRoaXMuX3BhcmFtZXRlcnNJbm5lci53O1xuICAgICAgICBpZiAoYXNwZWN0IDwgMCkge1xuICAgICAgICAgIGFzcGVjdCA9IHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUudmlld3BvcnRBc3BlY3RSYXRpbztcbiAgICAgICAgfVxuICAgICAgICBjb25zdCB5c2NhbGUgPSAxLjAgLyBNYXRoLnRhbigoMC41ICogZm92eSAqIE1hdGguUEkpIC8gMTgwKTtcbiAgICAgICAgY29uc3QgeHNjYWxlID0geXNjYWxlIC8gYXNwZWN0O1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0wMCA9IHhzY2FsZTtcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMDEgPSAwO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0wMiA9IDA7XG4gICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXgubTAzID0gMDtcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMTAgPSAwO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0xMSA9IHlzY2FsZTtcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMTIgPSAwO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0xMyA9IDA7XG4gICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXgubTIwID0gMDtcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMjEgPSAwO1xuICAgICAgICBpZiAoekZhciA9PT0gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZKSB7XG4gICAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMjIgPSAtMTtcbiAgICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0yMyA9IC16TmVhcjtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb25zdCBuZiA9IDEgLyAoek5lYXIgLSB6RmFyKTtcbiAgICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0yMiA9IHpGYXIgKiBuZjtcbiAgICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0yMyA9IHpGYXIgKiB6TmVhciAqIG5mO1xuICAgICAgICB9XG4gICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXgubTMwID0gMDtcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMzEgPSAwO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0zMiA9IC0xO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0zMyA9IDA7XG4gICAgICB9IGVsc2UgaWYgKHRoaXMudHlwZSA9PT0gQ2FtZXJhVHlwZS5PcnRob2dyYXBoaWMpIHtcbiAgICAgICAgY29uc3QgeG1hZyA9IHRoaXMuX3BhcmFtZXRlcnNJbm5lci56O1xuICAgICAgICBjb25zdCB5bWFnID0gdGhpcy5fcGFyYW1ldGVyc0lubmVyLnc7XG4gICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXguc2V0Q29tcG9uZW50cyhcbiAgICAgICAgICAxIC8geG1hZyxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgIDAsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgIDEgLyB5bWFnLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAwLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgLTEgLyAoekZhciAtIHpOZWFyKSxcbiAgICAgICAgICAtek5lYXIgLyAoekZhciAtIHpOZWFyKSxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAxLjBcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IGxlZnQgPSB0aGlzLl9jb3JuZXJJbm5lci54O1xuICAgICAgICBjb25zdCByaWdodCA9IHRoaXMuX2Nvcm5lcklubmVyLnk7XG4gICAgICAgIGNvbnN0IHRvcCA9IHRoaXMuX2Nvcm5lcklubmVyLno7XG4gICAgICAgIGNvbnN0IGJvdHRvbSA9IHRoaXMuX2Nvcm5lcklubmVyLnc7XG4gICAgICAgIGNvbnN0IG5mID0gMSAvICh6TmVhciAtIHpGYXIpO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4LnNldENvbXBvbmVudHMoXG4gICAgICAgICAgKDIgKiB6TmVhcikgLyAocmlnaHQgLSBsZWZ0KSxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgKHJpZ2h0ICsgbGVmdCkgLyAocmlnaHQgLSBsZWZ0KSxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgICgyICogek5lYXIpIC8gKHRvcCAtIGJvdHRvbSksXG4gICAgICAgICAgKHRvcCArIGJvdHRvbSkgLyAodG9wIC0gYm90dG9tKSxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICB6RmFyICogbmYsXG4gICAgICAgICAgekZhciAqIHpOZWFyICogbmYsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAtMS4wLFxuICAgICAgICAgIDAuMFxuICAgICAgICApO1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICBpZiAodGhpcy50eXBlID09PSBDYW1lcmFUeXBlLlBlcnNwZWN0aXZlKSB7XG4gICAgICAgIGNvbnN0IGZvdnkgPSB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIuejtcbiAgICAgICAgbGV0IGFzcGVjdCA9IHRoaXMuX3BhcmFtZXRlcnNJbm5lci53O1xuICAgICAgICBpZiAoYXNwZWN0IDwgMCkge1xuICAgICAgICAgIGFzcGVjdCA9IHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUudmlld3BvcnRBc3BlY3RSYXRpbztcbiAgICAgICAgfVxuICAgICAgICBjb25zdCB5c2NhbGUgPSAxLjAgLyBNYXRoLnRhbigoMC41ICogZm92eSAqIE1hdGguUEkpIC8gMTgwKTtcbiAgICAgICAgY29uc3QgeHNjYWxlID0geXNjYWxlIC8gYXNwZWN0O1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0wMCA9IHhzY2FsZTtcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMDEgPSAwO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0wMiA9IDA7XG4gICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXgubTAzID0gMDtcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMTAgPSAwO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0xMSA9IHlzY2FsZTtcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMTIgPSAwO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0xMyA9IDA7XG4gICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXgubTIwID0gMDtcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMjEgPSAwO1xuICAgICAgICBpZiAoekZhciA9PT0gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZKSB7XG4gICAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMjIgPSAtMTtcbiAgICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0yMyA9IC0yICogek5lYXI7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgY29uc3QgbmYgPSAxIC8gKHpOZWFyIC0gekZhcik7XG4gICAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMjIgPSAoekZhciArIHpOZWFyKSAqIG5mO1xuICAgICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXgubTIzID0gMi4wICogekZhciAqIHpOZWFyICogbmY7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5tMzAgPSAwO1xuICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4Lm0zMSA9IDA7XG4gICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXgubTMyID0gLTE7XG4gICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXgubTMzID0gMDtcbiAgICAgIH0gZWxzZSBpZiAodGhpcy50eXBlID09PSBDYW1lcmFUeXBlLk9ydGhvZ3JhcGhpYykge1xuICAgICAgICBjb25zdCB4bWFnID0gdGhpcy5fcGFyYW1ldGVyc0lubmVyLno7XG4gICAgICAgIGNvbnN0IHltYWcgPSB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIudztcbiAgICAgICAgdGhpcy5fcHJvamVjdGlvbk1hdHJpeC5zZXRDb21wb25lbnRzKFxuICAgICAgICAgIDEgLyB4bWFnLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgMCxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgMSAvIHltYWcsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgIDAsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAtMiAvICh6RmFyIC0gek5lYXIpLFxuICAgICAgICAgIC0oekZhciArIHpOZWFyKSAvICh6RmFyIC0gek5lYXIpLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgIDEuMFxuICAgICAgICApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc3QgbGVmdCA9IHRoaXMuX2Nvcm5lcklubmVyLng7XG4gICAgICAgIGNvbnN0IHJpZ2h0ID0gdGhpcy5fY29ybmVySW5uZXIueTtcbiAgICAgICAgY29uc3QgdG9wID0gdGhpcy5fY29ybmVySW5uZXIuejtcbiAgICAgICAgY29uc3QgYm90dG9tID0gdGhpcy5fY29ybmVySW5uZXIudztcbiAgICAgICAgY29uc3QgbmYgPSAxIC8gKHpOZWFyIC0gekZhcik7XG4gICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXguc2V0Q29tcG9uZW50cyhcbiAgICAgICAgICAoMiAqIHpOZWFyKSAvIChyaWdodCAtIGxlZnQpLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAocmlnaHQgKyBsZWZ0KSAvIChyaWdodCAtIGxlZnQpLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgKDIgKiB6TmVhcikgLyAodG9wIC0gYm90dG9tKSxcbiAgICAgICAgICAodG9wICsgYm90dG9tKSAvICh0b3AgLSBib3R0b20pLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgMC4wLFxuICAgICAgICAgICh6RmFyICsgek5lYXIpICogbmYsXG4gICAgICAgICAgMiAqIHpGYXIgKiB6TmVhciAqIG5mLFxuICAgICAgICAgIDAuMCxcbiAgICAgICAgICAwLjAsXG4gICAgICAgICAgLTEuMCxcbiAgICAgICAgICAwLjBcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLl9fcHJvamVjdGlvbk1hdHJpeFdpdGhvdXRKaXR0ZXIuY29weUNvbXBvbmVudHModGhpcy5fcHJvamVjdGlvbk1hdHJpeCk7XG4gICAgdGhpcy5fX2hhc1Byb2plY3Rpb25NYXRyaXhXaXRob3V0Sml0dGVyID0gdHJ1ZTtcbiAgICB0aGlzLl9fYXBwbHlKaXR0ZXJUb1Byb2plY3Rpb25NYXRyaXgoKTtcblxuICAgIHJldHVybiB0aGlzLl9wcm9qZWN0aW9uTWF0cml4O1xuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyB0aGUgaml0dGVyZWQgcHJvamVjdGlvbiBtYXRyaXggKGBfX3Byb2plY3Rpb25NYXRyaXhXaXRob3V0Sml0dGVyYCBvZmZzZXQgYnkgYF9faml0dGVyT2Zmc2V0YClcbiAgICogaW50byBgX3Byb2plY3Rpb25NYXRyaXhgLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBPZmZzZXR0aW5nIHRoZSBOREMgcG9zaXRpb24gYnkgKGp4LCBqeSkgaXMgdGhlIGNsaXAgc3BhY2UgdHJhbnNsYXRpb24gYHgnID0geCArIGp4ICogd2AsIHNvIHRoZVxuICAgKiB3IHJvdyAocm93IDMpIGlzIGFkZGVkLCBzY2FsZWQsIHRvIHRoZSB4IGFuZCB5IHJvd3MuIFRoaXMgd29ya3MgZm9yIGV2ZXJ5IHByb2plY3Rpb24gdHlwZS5cbiAgICovXG4gIHByaXZhdGUgX19hcHBseUppdHRlclRvUHJvamVjdGlvbk1hdHJpeCgpIHtcbiAgICBjb25zdCBqeCA9IHRoaXMuX19qaXR0ZXJPZmZzZXQueDtcbiAgICBjb25zdCBqeSA9IHRoaXMuX19qaXR0ZXJPZmZzZXQueTtcbiAgICBjb25zdCBzcmMgPSB0aGlzLl9fcHJvamVjdGlvbk1hdHJpeFdpdGhvdXRKaXR0ZXI7XG4gICAgY29uc3QgZHN0ID0gdGhpcy5fcHJvamVjdGlvbk1hdHJpeDtcbiAgICBpZiAoanggPT09IDAgJiYgankgPT09IDApIHtcbiAgICAgIGRzdC5jb3B5Q29tcG9uZW50cyhzcmMpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBkc3QuY29weUNvbXBvbmVudHMoc3JjKTtcbiAgICBkc3QubTAwID0gc3JjLm0wMCArIGp4ICogc3JjLm0zMDtcbiAgICBkc3QubTAxID0gc3JjLm0wMSArIGp4ICogc3JjLm0zMTtcbiAgICBkc3QubTAyID0gc3JjLm0wMiArIGp4ICogc3JjLm0zMjtcbiAgICBkc3QubTAzID0gc3JjLm0wMyArIGp4ICogc3JjLm0zMztcbiAgICBkc3QubTEwID0gc3JjLm0xMCArIGp5ICogc3JjLm0zMDtcbiAgICBkc3QubTExID0gc3JjLm0xMSArIGp5ICogc3JjLm0zMTtcbiAgICBkc3QubTEyID0gc3JjLm0xMiArIGp5ICogc3JjLm0zMjtcbiAgICBkc3QubTEzID0gc3JjLm0xMyArIGp5ICogc3JjLm0zMztcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgc3ViLXBpeGVsIG9mZnNldCBhZGRlZCB0byB0aGUgcHJvamVjdGVkIHBvc2l0aW9uLCBpbiBOREMgdW5pdHMgKDIgLyB3aWR0aCBpcyBvbmUgcGl4ZWwpLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBVc2VkIGJ5IHRlbXBvcmFsIGFudGktYWxpYXNpbmcuIFRoZSBvZmZzZXQgaXMgYXBwbGllZCB0byB0aGUgcHJvamVjdGlvbiBtYXRyaXggdXBsb2FkZWQgdG8gdGhlIEdQVVxuICAgKiBhbmQgdG8ge0BsaW5rIENhbWVyYUNvbXBvbmVudC5wcm9qZWN0aW9uTWF0cml4fTsge0BsaW5rIENhbWVyYUNvbXBvbmVudC5wcm9qZWN0aW9uTWF0cml4V2l0aG91dEppdHRlcn1cbiAgICoga2VlcHMgdGhlIG1hdHJpeCB3aXRob3V0IGl0LiBTZXR0aW5nIHRoZSBvZmZzZXQgZG9lcyBub3QgY291bnQgYXMgYSBjYW1lcmEgdXBkYXRlIChpdCBkb2VzIG5vdFxuICAgKiByZS1ydW4gdGhlIGxvZ2ljIHN0YWdlIG9mIHRoZSBjb21wb25lbnRzKTsgaXQgcmV3cml0ZXMgdGhlIHByb2plY3Rpb24gbWF0cml4IGluIHBsYWNlIGFuZCByZXF1ZXN0c1xuICAgKiBhbiB1cGxvYWQgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhLiBJdCBpcyBub3QgYXBwbGllZCB0byBXZWJYUiBleWUgY2FtZXJhcy5cbiAgICovXG4gIGdldCBqaXR0ZXJPZmZzZXQoKTogVmVjdG9yMiB7XG4gICAgcmV0dXJuIHRoaXMuX19qaXR0ZXJPZmZzZXQ7XG4gIH1cblxuICBzZXQgaml0dGVyT2Zmc2V0KG9mZnNldDogSVZlY3RvcjIpIHtcbiAgICBpZiAodGhpcy5fX2ppdHRlck9mZnNldC54ID09PSBvZmZzZXQueCAmJiB0aGlzLl9faml0dGVyT2Zmc2V0LnkgPT09IG9mZnNldC55KSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19qaXR0ZXJPZmZzZXQuc2V0Q29tcG9uZW50cyhvZmZzZXQueCwgb2Zmc2V0LnkpO1xuICAgIGlmICh0aGlzLl94ckxlZnQgfHwgdGhpcy5feHJSaWdodCB8fCAhdGhpcy5fX2hhc1Byb2plY3Rpb25NYXRyaXhXaXRob3V0Sml0dGVyKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19hcHBseUppdHRlclRvUHJvamVjdGlvbk1hdHJpeCgpO1xuICAgIHRoaXMuX19lbmdpbmUuX21hcmtHcHVJbnN0YW5jZURhdGFEaXJ0eSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBwcm9qZWN0aW9uIG1hdHJpeCB3aXRob3V0IHRoZSBqaXR0ZXIgb2Zmc2V0IG9mIHRlbXBvcmFsIGFudGktYWxpYXNpbmcuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIEVxdWFsIHRvIHtAbGluayBDYW1lcmFDb21wb25lbnQucHJvamVjdGlvbk1hdHJpeH0gd2hlbiB0aGUgaml0dGVyIG9mZnNldCBpcyB6ZXJvLlxuICAgKiBOb3QgZGVmaW5lZCBmb3IgV2ViWFIgZXllIGNhbWVyYXMuXG4gICAqL1xuICBnZXQgcHJvamVjdGlvbk1hdHJpeFdpdGhvdXRKaXR0ZXIoKTogTWF0cml4NDQge1xuICAgIHJldHVybiB0aGlzLl9fcHJvamVjdGlvbk1hdHJpeFdpdGhvdXRKaXR0ZXI7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyBhbmQgcmV0dXJucyB0aGUgdmlldyBtYXRyaXggYmFzZWQgb24gY2FtZXJhIHBvc2l0aW9uIGFuZCBvcmllbnRhdGlvbi5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGNhbGN1bGF0ZWQgdmlldyBtYXRyaXhcbiAgICovXG4gIGNhbGNWaWV3TWF0cml4KCkge1xuICAgIGNvbnN0IGV5ZSA9IHRoaXMuZXllSW5uZXI7XG4gICAgY29uc3QgZiA9IE11dGFibGVWZWN0b3IzLnN1YnRyYWN0VG8odGhpcy5fZGlyZWN0aW9uSW5uZXIsIGV5ZSwgQ2FtZXJhQ29tcG9uZW50Ll9fdG1wVmVjdG9yM18wKS5ub3JtYWxpemUoKTtcbiAgICBjb25zdCBzID0gTXV0YWJsZVZlY3RvcjMuY3Jvc3NUbyhmLCB0aGlzLl91cElubmVyLCBDYW1lcmFDb21wb25lbnQuX190bXBWZWN0b3IzXzEpLm5vcm1hbGl6ZSgpO1xuICAgIGNvbnN0IHUgPSBNdXRhYmxlVmVjdG9yMy5jcm9zc1RvKHMsIGYsIENhbWVyYUNvbXBvbmVudC5fX3RtcFZlY3RvcjNfMik7XG5cbiAgICB0aGlzLl92aWV3TWF0cml4LnNldENvbXBvbmVudHMoXG4gICAgICBzLngsXG4gICAgICBzLnksXG4gICAgICBzLnosXG4gICAgICAtVmVjdG9yMy5kb3QocywgZXllKSxcbiAgICAgIHUueCxcbiAgICAgIHUueSxcbiAgICAgIHUueixcbiAgICAgIC1WZWN0b3IzLmRvdCh1LCBleWUpLFxuICAgICAgLWYueCxcbiAgICAgIC1mLnksXG4gICAgICAtZi56LFxuICAgICAgVmVjdG9yMy5kb3QoZiwgZXllKSxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDFcbiAgICApO1xuXG4gICAgaWYgKCF0aGlzLnByaW1pdGl2ZU1vZGUpIHtcbiAgICAgIGNvbnN0IGludmVydFdvcmxkTWF0cml4ID0gTXV0YWJsZU1hdHJpeDQ0LmludmVydFRvKFxuICAgICAgICB0aGlzLmVudGl0eS5nZXRTY2VuZUdyYXBoKCkubWF0cml4SW5uZXIsXG4gICAgICAgIENhbWVyYUNvbXBvbmVudC5fX3RtcE1hdHJpeDQ0XzBcbiAgICAgICk7XG5cbiAgICAgIHRoaXMuX3ZpZXdNYXRyaXgubXVsdGlwbHkoaW52ZXJ0V29ybGRNYXRyaXgpO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLl92aWV3TWF0cml4O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZpZXcgbWF0cml4LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgdmlldyBtYXRyaXhcbiAgICovXG4gIGdldCB2aWV3TWF0cml4KCkge1xuICAgIHJldHVybiB0aGlzLl92aWV3TWF0cml4O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZpZXcgbWF0cml4LlxuICAgKlxuICAgKiBAcGFyYW0gdmlld01hdHJpeCAtIFRoZSB2aWV3IG1hdHJpeCB0byBzZXRcbiAgICovXG4gIHNldCB2aWV3TWF0cml4KHZpZXdNYXRyaXg6IE1hdHJpeDQ0KSB7XG4gICAgdGhpcy5fdmlld01hdHJpeC5jb3B5Q29tcG9uZW50cyh2aWV3TWF0cml4KTtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwcm9qZWN0aW9uIG1hdHJpeCwgY29uc2lkZXJpbmcgWFIgbW9kZSBpZiBhcHBsaWNhYmxlLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgcHJvamVjdGlvbiBtYXRyaXggKG1heSBiZSBYUi1zcGVjaWZpYyBtYXRyaXggaWYgaW4gWFIgbW9kZSlcbiAgICovXG4gIGdldCBwcm9qZWN0aW9uTWF0cml4KCkge1xuICAgIGlmICh0aGlzLl94ckxlZnQgfHwgdGhpcy5feHJSaWdodCkge1xuICAgICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICAgIGlmICh3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUpIHtcbiAgICAgICAgaWYgKHRoaXMuX3hyTGVmdCkge1xuICAgICAgICAgIHJldHVybiB3ZWJYUlN5c3RlbS5sZWZ0UHJvamVjdGlvbk1hdHJpeDtcbiAgICAgICAgfVxuICAgICAgICBpZiAodGhpcy5feHJSaWdodCkge1xuICAgICAgICAgIHJldHVybiB3ZWJYUlN5c3RlbS5yaWdodFByb2plY3Rpb25NYXRyaXg7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX3Byb2plY3Rpb25NYXRyaXg7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcHJvamVjdGlvbiBtYXRyaXguXG4gICAqXG4gICAqIEBwYXJhbSBwcm9qZWN0aW9uTWF0cml4IC0gVGhlIHByb2plY3Rpb24gbWF0cml4IHRvIHNldFxuICAgKi9cbiAgc2V0IHByb2plY3Rpb25NYXRyaXgocHJvamVjdGlvbk1hdHJpeDogTWF0cml4NDQpIHtcbiAgICB0aGlzLl9fcHJvamVjdGlvbk1hdHJpeFdpdGhvdXRKaXR0ZXIuY29weUNvbXBvbmVudHMocHJvamVjdGlvbk1hdHJpeCk7XG4gICAgdGhpcy5fX2hhc1Byb2plY3Rpb25NYXRyaXhXaXRob3V0Sml0dGVyID0gdHJ1ZTtcbiAgICB0aGlzLl9fYXBwbHlKaXR0ZXJUb1Byb2plY3Rpb25NYXRyaXgoKTtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgcHJvamVjdGlvbiBtYXRyaXggdGhhdCBpcyB1cGxvYWRlZCB0byB0aGUgR1BVIChpbiBYUiBtb2RlLCB0aGUgbWF0cml4IG9mIHRoZSBleWUgY29waWVkIGluICRsb2dpYykuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9wcm9qZWN0aW9uTWF0cml4Rm9yR3B1KCk6IE1hdHJpeDQ0IHtcbiAgICByZXR1cm4gdGhpcy5fcHJvamVjdGlvbk1hdHJpeDtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgbGlnaHQgY2x1c3RlciB2aWV3IGluZm8gdXBsb2FkZWQgdG8gdGhlIEdQVS5cbiAgICogeDogdGhlIHZlYzQgaW5kZXggb2YgdGhlIGxpZ2h0IGNsdXN0ZXIgdmlldyByZWdpb24gb2YgdGhpcyBjYW1lcmEgKC0xOiBub25lKS5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX2xpZ2h0Q2x1c3RlclZpZXdJbmZvRm9yR3B1KCk6IE11dGFibGVWZWN0b3I0IHtcbiAgICByZXR1cm4gdGhpcy5fbGlnaHRDbHVzdGVyVmlld0luZm87XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29tYmluZWQgdmlldy1wcm9qZWN0aW9uIG1hdHJpeC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHZpZXctcHJvamVjdGlvbiBtYXRyaXhcbiAgICovXG4gIGdldCB2aWV3UHJvamVjdGlvbk1hdHJpeCgpIHtcbiAgICByZXR1cm4gTXV0YWJsZU1hdHJpeDQ0Lm11bHRpcGx5VG8odGhpcy5fcHJvamVjdGlvbk1hdHJpeCwgdGhpcy5fdmlld01hdHJpeCwgQ2FtZXJhQ29tcG9uZW50Ll9fdG1wTWF0cml4NDRfMCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgYmlhcyB2aWV3LXByb2plY3Rpb24gbWF0cml4IGZvciBzaGFkb3cgbWFwcGluZy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGJpYXMgdmlldy1wcm9qZWN0aW9uIG1hdHJpeCBhZGp1c3RlZCBmb3IgdGhlIGN1cnJlbnQgZ3JhcGhpY3MgQVBJXG4gICAqL1xuICBnZXQgYmlhc1ZpZXdQcm9qZWN0aW9uTWF0cml4KCkge1xuICAgIE11dGFibGVNYXRyaXg0NC5tdWx0aXBseVRvKHRoaXMuX3Byb2plY3Rpb25NYXRyaXgsIHRoaXMuX3ZpZXdNYXRyaXgsIENhbWVyYUNvbXBvbmVudC5fX3RtcE1hdHJpeDQ0XzApO1xuICAgIGlmICh0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgcmV0dXJuIE11dGFibGVNYXRyaXg0NC5tdWx0aXBseVRvKFxuICAgICAgICBDYW1lcmFDb21wb25lbnQuX19iaWFzTWF0cml4V2ViR1BVLFxuICAgICAgICBDYW1lcmFDb21wb25lbnQuX190bXBNYXRyaXg0NF8wLFxuICAgICAgICBDYW1lcmFDb21wb25lbnQuX190bXBNYXRyaXg0NF8xXG4gICAgICApO1xuICAgIH1cbiAgICByZXR1cm4gTXV0YWJsZU1hdHJpeDQ0Lm11bHRpcGx5VG8oXG4gICAgICBDYW1lcmFDb21wb25lbnQuX19iaWFzTWF0cml4V2ViR0wsXG4gICAgICBDYW1lcmFDb21wb25lbnQuX190bXBNYXRyaXg0NF8wLFxuICAgICAgQ2FtZXJhQ29tcG9uZW50Ll9fdG1wTWF0cml4NDRfMVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBjYW1lcmEgdmFsdWVzIChwb3NpdGlvbikgdG8gdGhlIHZpZXdQb3NpdGlvbiBtZW1iZXIuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0VmFsdWVzVG9WaWV3UG9zaXRpb24oKSB7XG4gICAgdGhpcy5fdmlld1Bvc2l0aW9uLmNvcHlDb21wb25lbnRzKHRoaXMud29ybGRQb3NpdGlvbik7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgd29ybGQgcG9zaXRpb24gb2YgdGhlIGNhbWVyYS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHdvcmxkIHBvc2l0aW9uIHZlY3RvclxuICAgKi9cbiAgZ2V0IHdvcmxkUG9zaXRpb24oKSB7XG4gICAgdGhpcy5lbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLm1hdHJpeElubmVyLm11bHRpcGx5VmVjdG9yM1RvKHRoaXMuZXllSW5uZXIsIENhbWVyYUNvbXBvbmVudC5yZXR1cm5WZWN0b3IzKTtcbiAgICByZXR1cm4gQ2FtZXJhQ29tcG9uZW50LnJldHVyblZlY3RvcjM7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgY2FtZXJhIGZydXN0dW0gYmFzZWQgb24gY3VycmVudCB2aWV3IGFuZCBwcm9qZWN0aW9uIG1hdHJpY2VzLlxuICAgKi9cbiAgdXBkYXRlRnJ1c3R1bSgpIHtcbiAgICB0aGlzLl9fZnJ1c3R1bS51cGRhdGUodGhpcy52aWV3TWF0cml4LCB0aGlzLnByb2plY3Rpb25NYXRyaXgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhbWVyYSBmcnVzdHVtIGZvciBjdWxsaW5nIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBjYW1lcmEgZnJ1c3R1bVxuICAgKi9cbiAgZ2V0IGZydXN0dW0oKSB7XG4gICAgcmV0dXJuIHRoaXMuX19mcnVzdHVtO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIHRoZSBjYW1lcmEgY29tcG9uZW50IGFuZCBtb3ZlcyBpdCB0byB0aGUgbG9naWMgc3RhZ2UuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgJGxvYWQoKSB7XG4gICAgdGhpcy5tb3ZlU3RhZ2VUbyhQcm9jZXNzU3RhZ2UuTG9naWMpO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGVzIHRoZSBsb2dpYyB1cGRhdGUgZm9yIHRoZSBjYW1lcmEgY29tcG9uZW50LlxuICAgKiBVcGRhdGVzIHZpZXcgYW5kIHByb2plY3Rpb24gbWF0cmljZXMsIGhhbmRsZXMgbGlnaHQgc3luY2hyb25pemF0aW9uLCBhbmQgbWFuYWdlcyBYUiBtb2RlLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gICRsb2dpYygpIHtcbiAgICBjb25zdCBsaWdodENvbXBvbmVudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0TGlnaHQoKTtcbiAgICBsZXQgbGlnaHRDb21wb25lbnRVcGRhdGVDb3VudCA9IGxpZ2h0Q29tcG9uZW50ICE9IG51bGwgPyBsaWdodENvbXBvbmVudC51cGRhdGVDb3VudCA6IC0xO1xuICAgIGlmIChcbiAgICAgIHRoaXMuX19sYXN0VXBkYXRlQ291bnQgPT09IHRoaXMuX191cGRhdGVDb3VudCAmJlxuICAgICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPT09IFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAmJlxuICAgICAgdGhpcy5fX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9PT0gbGlnaHRDb21wb25lbnRVcGRhdGVDb3VudCAmJlxuICAgICAgdGhpcy5fX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID09PSBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpXG4gICAgKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuaXNTeW5jVG9MaWdodCAmJiBJcy5leGlzdChsaWdodENvbXBvbmVudCkpIHtcbiAgICAgIC8vIGZvciBTaGFkb3cgTWFwcGluZ1xuICAgICAgLy8gSU1QT1JUQU5UOlxuICAgICAgLy8gZXllSW5uZXIgLyBkaXJlY3Rpb25Jbm5lciAvIHVwSW5uZXIgYXJlIGRlZmluZWQgaW4gdGhlIGNhbWVyYSdzICpsb2NhbCogc3BhY2UuXG4gICAgICAvLyBjYWxjVmlld01hdHJpeCgpIGxhdGVyIG11bHRpcGxpZXMgYnkgaW52ZXJzZShlbnRpdHkud29ybGRNYXRyaXgpIHdoZW4gcHJpbWl0aXZlTW9kZSBpcyBmYWxzZS5cbiAgICAgIC8vXG4gICAgICAvLyBTZXR0aW5nIHdvcmxkLXNwYWNlIHZhbHVlcyBoZXJlIGNhdXNlcyB0aGUgZW50aXR5IHRyYW5zZm9ybSB0byBiZSBhcHBsaWVkIHR3aWNlLFxuICAgICAgLy8gd2hpY2ggbWFrZXMgdGhlIHNoYWRvdyBwcm9qZWN0aW9uIG1vdmUgcm91Z2hseSAyeCBhcyBtdWNoIGFzIHRoZSBsaWdodCB0cmFuc2xhdGlvbi5cbiAgICAgIC8vXG4gICAgICAvLyBUaGUgbGlnaHQgZGlyZWN0aW9uIGlzIGRlcml2ZWQgZnJvbSB0aGUgZW50aXR5IHRyYW5zZm9ybSAoTGlnaHRDb21wb25lbnQgdXNlcyBsb2NhbCAtWiksXG4gICAgICAvLyBzbyBrZWVwaW5nIHRoZSBjYW1lcmEgaW4gaXRzIGNhbm9uaWNhbCBsb2NhbCBvcmllbnRhdGlvbiBpcyBzdWZmaWNpZW50LlxuICAgICAgdGhpcy5fZXllSW5uZXIuY29weUNvbXBvbmVudHMoQ2FtZXJhQ29tcG9uZW50Ll9leWUpOyAvLyBsb2NhbCBvcmlnaW5cbiAgICAgIHRoaXMuX2RpcmVjdGlvbklubmVyLmNvcHlDb21wb25lbnRzKHRoaXMuX2RpcmVjdGlvbik7IC8vIGxvY2FsIGxvb2stYXQgdGFyZ2V0ICh0b3dhcmRzIC1aKVxuICAgICAgdGhpcy5fdXBJbm5lci5jb3B5Q29tcG9uZW50cyh0aGlzLl91cCk7IC8vIGxvY2FsICtZXG5cbiAgICAgIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuU3BvdCkge1xuICAgICAgICB0aGlzLnR5cGUgPSBDYW1lcmFUeXBlLlBlcnNwZWN0aXZlO1xuICAgICAgICAvLyBvdXRlckNvbmVBbmdsZSBpcyBhIGhhbGYtYW5nbGUsIHNvIG11bHRpcGx5IGJ5IDIgdG8gZ2V0IHRoZSBmdWxsIEZPVlxuICAgICAgICB0aGlzLnNldEZvdnlBbmRDaGFuZ2VGaWxtU2l6ZShNYXRoVXRpbC5yYWRpYW5Ub0RlZ3JlZShsaWdodENvbXBvbmVudC5vdXRlckNvbmVBbmdsZSAqIDIuMCkpO1xuICAgICAgICB0aGlzLl9jb3JuZXJJbm5lci5jb3B5Q29tcG9uZW50cyh0aGlzLl9jb3JuZXIpO1xuICAgICAgICB0aGlzLmFzcGVjdCA9IDE7XG4gICAgICAgIHRoaXMuek5lYXIgPSBsaWdodENvbXBvbmVudC5zaGFkb3daTmVhckZvclNwb3RMaWdodDtcbiAgICAgICAgLy8gVXNlIGEgcmVhc29uYWJsZSBkZWZhdWx0IHpGYXIgZm9yIHNoYWRvdyBtYXBwaW5nIHRvIG1haW50YWluIGRlcHRoIHByZWNpc2lvblxuICAgICAgICB0aGlzLnpGYXIgPSBsaWdodENvbXBvbmVudC5yYW5nZSAhPT0gLTEgPyBsaWdodENvbXBvbmVudC5yYW5nZSA6IDEwMDtcbiAgICAgICAgdGhpcy5fcGFyYW1ldGVyc0lubmVyLmNvcHlDb21wb25lbnRzKHRoaXMuX3BhcmFtZXRlcnMpO1xuICAgICAgfSBlbHNlIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwpIHtcbiAgICAgICAgdGhpcy50eXBlID0gQ2FtZXJhVHlwZS5PcnRob2dyYXBoaWM7XG4gICAgICAgIGNvbnN0IGFyZWFTaXplID0gbGlnaHRDb21wb25lbnQuc2hhZG93QXJlYVNpemVGb3JEaXJlY3Rpb25hbExpZ2h0O1xuICAgICAgICB0aGlzLl9jb3JuZXJJbm5lci5jb3B5Q29tcG9uZW50cyhWZWN0b3I0LmZyb21Db3B5NCgtYXJlYVNpemUsIGFyZWFTaXplLCBhcmVhU2l6ZSwgLWFyZWFTaXplKSk7XG4gICAgICAgIHRoaXMuYXNwZWN0ID0gMTtcbiAgICAgICAgdGhpcy56TmVhciA9IGxpZ2h0Q29tcG9uZW50LnNoYWRvd1pOZWFyRm9yRGlyZWN0aW9uYWxMaWdodDtcbiAgICAgICAgdGhpcy56RmFyID0gbGlnaHRDb21wb25lbnQucmFuZ2UgIT09IC0xID8gbGlnaHRDb21wb25lbnQucmFuZ2UgOiAxMDA7XG4gICAgICAgIC8vIEZvciBPcnRob2dyYXBoaWMgcHJvamVjdGlvbiwgX3BhcmFtZXRlcnNJbm5lci56IGlzIHhtYWcgYW5kIF9wYXJhbWV0ZXJzSW5uZXIudyBpcyB5bWFnXG4gICAgICAgIC8vIFRoZXNlIGFyZSB0aGUgaGFsZi13aWR0aHMgdXNlZCBpbiBjYWxjUHJvamVjdGlvbk1hdHJpeCBmb3Igb3J0aG9ncmFwaGljIGNhbWVyYXNcbiAgICAgICAgdGhpcy5fcGFyYW1ldGVyc0lubmVyLnggPSB0aGlzLnpOZWFyO1xuICAgICAgICB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIueSA9IHRoaXMuekZhcjtcbiAgICAgICAgdGhpcy5fcGFyYW1ldGVyc0lubmVyLnogPSBhcmVhU2l6ZTsgLy8geG1hZyAoaGFsZi13aWR0aClcbiAgICAgICAgdGhpcy5fcGFyYW1ldGVyc0lubmVyLncgPSBhcmVhU2l6ZTsgLy8geW1hZyAoaGFsZi1oZWlnaHQpXG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IGNhbWVyYUNvbnRyb2xsZXJDb21wb25lbnQgPSB0aGlzLmVudGl0eS50cnlUb0dldENhbWVyYUNvbnRyb2xsZXIoKTtcbiAgICAgIGlmIChJcy5leGlzdChjYW1lcmFDb250cm9sbGVyQ29tcG9uZW50KSkge1xuICAgICAgICB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIudyA9IHRoaXMuX3BhcmFtZXRlcnMudztcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGlmICghdGhpcy5wcmltaXRpdmVNb2RlKSB7XG4gICAgICAgICAgdGhpcy5fZXllSW5uZXIuY29weUNvbXBvbmVudHMoQ2FtZXJhQ29tcG9uZW50Ll9leWUpO1xuICAgICAgICAgIHRoaXMuX2RpcmVjdGlvbklubmVyLmNvcHlDb21wb25lbnRzKHRoaXMuX2RpcmVjdGlvbik7XG4gICAgICAgICAgdGhpcy5fdXBJbm5lci5jb3B5Q29tcG9uZW50cyh0aGlzLl91cCk7XG4gICAgICAgICAgdGhpcy5fY29ybmVySW5uZXIuY29weUNvbXBvbmVudHModGhpcy5fY29ybmVyKTtcbiAgICAgICAgICB0aGlzLl9wYXJhbWV0ZXJzSW5uZXIuY29weUNvbXBvbmVudHModGhpcy5fcGFyYW1ldGVycyk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLmNhbGNWaWV3TWF0cml4KCk7XG5cbiAgICBpZiAodGhpcy5feHJMZWZ0IHx8IHRoaXMuX3hyUmlnaHQpIHtcbiAgICAgIC8vIEluIFhSIG1vZGUsIGdldCB0aGUgcHJvamVjdGlvbiBtYXRyaXggZnJvbSBXZWJYUlN5c3RlbVxuICAgICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICAgIGlmICh3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUpIHtcbiAgICAgICAgaWYgKHRoaXMuX3hyTGVmdCkge1xuICAgICAgICAgIHRoaXMuX3Byb2plY3Rpb25NYXRyaXguY29weUNvbXBvbmVudHMod2ViWFJTeXN0ZW0ubGVmdFByb2plY3Rpb25NYXRyaXgpO1xuICAgICAgICB9IGVsc2UgaWYgKHRoaXMuX3hyUmlnaHQpIHtcbiAgICAgICAgICB0aGlzLl9wcm9qZWN0aW9uTWF0cml4LmNvcHlDb21wb25lbnRzKHdlYlhSU3lzdGVtLnJpZ2h0UHJvamVjdGlvbk1hdHJpeCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5jYWxjUHJvamVjdGlvbk1hdHJpeCgpO1xuICAgIH1cbiAgICB0aGlzLl9fc2V0VmFsdWVzVG9WaWV3UG9zaXRpb24oKTtcblxuICAgIHRoaXMuX19sYXN0VXBkYXRlQ291bnQgPSB0aGlzLl9fdXBkYXRlQ291bnQ7XG4gICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgdGhpcy5fX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9IGxpZ2h0Q29tcG9uZW50VXBkYXRlQ291bnQ7XG4gICAgdGhpcy5fX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gX2dldENhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBlbnRpdHkgd2hpY2ggaGFzIHRoaXMgY2FtZXJhIGNvbXBvbmVudC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGVudGl0eSB3aGljaCBoYXMgdGhpcyBjb21wb25lbnRcbiAgICovXG4gIGdldCBlbnRpdHkoKTogSUNhbWVyYUVudGl0eSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmUuZW50aXR5UmVwb3NpdG9yeS5nZXRFbnRpdHkodGhpcy5fX2VudGl0eVVpZCkgYXMgdW5rbm93biBhcyBJQ2FtZXJhRW50aXR5O1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgdGhpcyBjYW1lcmEgY29tcG9uZW50IHRvIGFuIGVudGl0eSwgZXh0ZW5kaW5nIGl0IHdpdGggY2FtZXJhLXNwZWNpZmljIG1ldGhvZHMuXG4gICAqXG4gICAqIEBwYXJhbSBiYXNlIC0gVGhlIHRhcmdldCBlbnRpdHlcbiAgICogQHBhcmFtIF9jb21wb25lbnRDbGFzcyAtIFRoZSBjb21wb25lbnQgY2xhc3MgdG8gYWRkXG4gICAqIEByZXR1cm5zIFRoZSBlbnRpdHkgZXh0ZW5kZWQgd2l0aCBjYW1lcmEgY29tcG9uZW50IG1ldGhvZHNcbiAgICogQG92ZXJyaWRlXG4gICAqL1xuICBhZGRUaGlzQ29tcG9uZW50VG9FbnRpdHk8RW50aXR5QmFzZUNsYXNzIGV4dGVuZHMgSUVudGl0eSwgU29tZUNvbXBvbmVudENsYXNzIGV4dGVuZHMgdHlwZW9mIENvbXBvbmVudD4oXG4gICAgYmFzZTogRW50aXR5QmFzZUNsYXNzLFxuICAgIF9jb21wb25lbnRDbGFzczogU29tZUNvbXBvbmVudENsYXNzXG4gICkge1xuICAgIGNsYXNzIENhbWVyYUVudGl0eSBleHRlbmRzIChiYXNlLmNvbnN0cnVjdG9yIGFzIGFueSkge1xuICAgICAgLyoqXG4gICAgICAgKiBHZXRzIHRoZSBjYW1lcmEgY29tcG9uZW50IG9mIHRoaXMgZW50aXR5LlxuICAgICAgICpcbiAgICAgICAqIEByZXR1cm5zIFRoZSBjYW1lcmEgY29tcG9uZW50XG4gICAgICAgKi9cbiAgICAgIGdldENhbWVyYSgpIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuZ2V0Q29tcG9uZW50QnlDb21wb25lbnRUSUQoV2VsbEtub3duQ29tcG9uZW50VElEcy5DYW1lcmFDb21wb25lbnRUSUQpIGFzIENhbWVyYUNvbXBvbmVudDtcbiAgICAgIH1cbiAgICB9XG4gICAgYXBwbHlNaXhpbnMoYmFzZSwgQ2FtZXJhRW50aXR5KTtcbiAgICByZXR1cm4gYmFzZSBhcyB1bmtub3duIGFzIENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kczxTb21lQ29tcG9uZW50Q2xhc3M+ICYgRW50aXR5QmFzZUNsYXNzO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFucyB1cCBzdGF0aWMgcmVzb3VyY2VzIGFzc29jaWF0ZWQgd2l0aCB0aGUgc3BlY2lmaWVkIGVuZ2luZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2UgdG8gY2xlYW4gdXAgcmVzb3VyY2VzIGZvclxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHN0YXRpYyBfY2xlYW51cEZvckVuZ2luZShlbmdpbmU6IEVuZ2luZSk6IHZvaWQge1xuICAgIENhbWVyYUNvbXBvbmVudC5fX2N1cnJlbnRNYXAuZGVsZXRlKGVuZ2luZS5lbmdpbmVVaWQpO1xuICB9XG59XG5cbkNhbWVyYUNvbXBvbmVudC5yZWdpc3Rlck1lbWJlcih7XG4gIGJ1ZmZlclVzZTogQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSxcbiAgbWVtYmVyTmFtZTogJ3ZpZXdNYXRyaXgnLFxuICBkYXRhQ2xhc3NUeXBlOiBNdXRhYmxlTWF0cml4NDQsXG4gIHNoYWRlclR5cGU6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLk1hdDQsXG4gIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gIGluaXRWYWx1ZXM6IFsxLCAwLCAwLCAwLCAwLCAxLCAwLCAwLCAwLCAwLCAxLCAwLCAwLCAwLCAwLCAxXSxcbn0pO1xuQ2FtZXJhQ29tcG9uZW50LnJlZ2lzdGVyTWVtYmVyKHtcbiAgYnVmZmVyVXNlOiBCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhLFxuICBtZW1iZXJOYW1lOiAncHJvamVjdGlvbk1hdHJpeCcsXG4gIGRhdGFDbGFzc1R5cGU6IE11dGFibGVNYXRyaXg0NCxcbiAgc2hhZGVyVHlwZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuTWF0NCxcbiAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgaW5pdFZhbHVlczogWzEsIDAsIDAsIDAsIDAsIDEsIDAsIDAsIDAsIDAsIDEsIDAsIDAsIDAsIDAsIDFdLFxufSk7XG5DYW1lcmFDb21wb25lbnQucmVnaXN0ZXJNZW1iZXIoe1xuICBidWZmZXJVc2U6IEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsXG4gIG1lbWJlck5hbWU6ICd2aWV3UG9zaXRpb24nLFxuICBkYXRhQ2xhc3NUeXBlOiBNdXRhYmxlVmVjdG9yMyxcbiAgc2hhZGVyVHlwZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMyxcbiAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgaW5pdFZhbHVlczogWzAsIDAsIDBdLFxufSk7XG5DYW1lcmFDb21wb25lbnQucmVnaXN0ZXJNZW1iZXIoe1xuICBidWZmZXJVc2U6IEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsXG4gIG1lbWJlck5hbWU6ICdsaWdodENsdXN0ZXJWaWV3SW5mbycsXG4gIGRhdGFDbGFzc1R5cGU6IE11dGFibGVWZWN0b3I0LFxuICBzaGFkZXJUeXBlOiBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyLFxuICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWM0LFxuICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICBpbml0VmFsdWVzOiBbLTEsIDAsIDAsIDBdLFxufSk7XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0EsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxtQkFBMEM7QUFDbkQsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxrQkFBdUM7QUFDaEQsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxvQkFBb0I7QUFDN0IsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyxrQkFBa0I7QUFDM0IsU0FBUyxlQUFlO0FBR3hCLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsc0JBQXNCO0FBRS9CLFNBQVMsZUFBZTtBQUN4QixTQUFTLGVBQWU7QUFDeEIsU0FBUyxVQUFVO0FBRW5CLFNBQVMsdUNBQXVDO0FBRWhELFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsOEJBQThCO0FBVWhDLElBQU0sbUJBQU4sTUFBTSx5QkFBd0IsVUFBVTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtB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IjogWyJfX3R5cGUiLCAiX19wcm9qZWN0aW9uTWF0cml4V2l0aG91dEppdHRlciIsICJfX2hhc1Byb2plY3Rpb25NYXRyaXhXaXRob3V0Sml0dGVyIiwgIl9faml0dGVyT2Zmc2V0IiwgIl9fZnJ1c3R1bSIsICJfX3VwZGF0ZUNvdW50IiwgIl9fbGFzdFVwZGF0ZUNvdW50IiwgIl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fY3VycmVudE1hcCIsICJfX3RtcFZlY3RvcjNfMCIsICJfX3RtcFZlY3RvcjNfMSIsICJfX3RtcFZlY3RvcjNfMiIsICJfX2VuZ2luZSIsICJfX2FwcGx5Sml0dGVyVG9Qcm9qZWN0aW9uTWF0cml4IiwgIl9fdG1wTWF0cml4NDRfMCIsICJfX2JpYXNNYXRyaXhXZWJHUFUiLCAiX190bXBNYXRyaXg0NF8xIiwgIl9fYmlhc01hdHJpeFdlYkdMIiwgIl9fc2V0VmFsdWVzVG9WaWV3UG9zaXRpb24iLCAiX19lbnRpdHlVaWQiXQp9Cg==
