// src/xr/WebXRSystem.ts
import { createCameraEntity } from "../foundation/components/Camera/createCameraEntity.js";
import { createGroupEntity } from "../foundation/components/SceneGraph/createGroupEntity.js";
import { RenderBackend } from "../foundation/definitions/RenderBackend.js";
import { MutableMatrix44 } from "../foundation/math/MutableMatrix44.js";
import { MutableQuaternion } from "../foundation/math/MutableQuaternion.js";
import { MutableScalar } from "../foundation/math/MutableScalar.js";
import { MutableVector3 } from "../foundation/math/MutableVector3.js";
import { Vector3 } from "../foundation/math/Vector3.js";
import { Vector4 } from "../foundation/math/Vector4.js";
import { Is } from "../foundation/misc/Is.js";
import { Logger } from "../foundation/misc/Logger.js";
import { ModuleManager } from "../foundation/system/ModuleManager.js";
import { createMotionController, getMotionController, updateGamePad, updateMotionControllerModel } from "./WebXRInput.js";
var defaultUserPositionInVR = Vector3.fromCopyArray([0, 1.1, 0]);
var WebXRSystem = class _WebXRSystem {
  /**
   * Private constructor for singleton pattern.
   * Initializes the viewer entity and left/right camera entities for stereo rendering.
   * Sets up the scene graph hierarchy with cameras as children of the viewer entity.
   */
  constructor(engine) {
    this.bN = false;
    this.GM = "local";
    this.UM = false;
    this.WM = false;
    this.yM = defaultUserPositionInVR;
    this.NM = 0;
    this.OM = 0;
    this.XM = [];
    this.YM = [];
    this.HM = MutableVector3.zero();
    this.IM = MutableScalar.zero();
    this.BM = MutableQuaternion.identity();
    this.JM = MutableVector3.one();
    this.c = engine;
    this.SM = createGroupEntity(engine);
    this.SM.tryToSetUniqueName("WebXR Viewer", true);
    this.SM.tryToSetTag({
      tag: "type",
      value: "background-assets"
    });
    this.PM = createCameraEntity(engine, false);
    this.PM.tryToSetUniqueName("WebXR Left Camera", true);
    this.PM.tryToSetTag({
      tag: "type",
      value: "background-assets"
    });
    this.PM.getCamera()._xrLeft = true;
    this.QM = createCameraEntity(engine, false);
    this.QM.tryToSetUniqueName("WebXR Right Camera", true);
    this.QM.tryToSetTag({
      tag: "type",
      value: "background-assets"
    });
    this.QM.getCamera()._xrRight = true;
    this.SM.getSceneGraph().addChild(this.PM.getSceneGraph());
    this.SM.getSceneGraph().addChild(this.QM.getSceneGraph());
  }
  /// Public Methods
  /**
   * Prepares the WebXR system for VR session initialization.
   * Checks for WebXR support, loads required modules, and sets up the entry point.
   *
   * @param requestButtonDom - HTML element to serve as the VR entry button. If null, creates a default button.
   * @param basePath - Base path for loading controller models and assets.
   * @returns Promise that resolves to an empty array on success.
   * @throws {Error} When not running in a browser environment or WebXR is not supported.
   *
   * @example
   * ```typescript
   * const enterButton = document.getElementById('enter-vr-button');
   * await webXRSystem.readyForWebXR(enterButton, '/assets/controllers/');
   * ```
   */
  async readyForWebXR(requestButtonDom, basePath) {
    if (typeof window === "undefined") {
      throw new Error("This method works in Browser environment");
    }
    this.cN = basePath;
    await ModuleManager.getInstance().loadModule("xr");
    const isWebGPU = this.c.engineState.currentRenderBackend === RenderBackend.WebGPU;
    if (isWebGPU) {
      const webgpuDeviceWrapper = this.c.webGpuResourceRepository.getWebGpuDeviceWrapper();
      if (webgpuDeviceWrapper == null) {
        Logger.default.error("WebGPU Device Wrapper is not ready yet.");
        return [];
      }
    } else {
      const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
      if (glw == null) {
        Logger.default.error("WebGL Context is not ready yet.");
        return [];
      }
      this.kD = glw;
    }
    const supported = await navigator.xr.isSessionSupported("immersive-vr");
    if (supported) {
      if (requestButtonDom) {
        requestButtonDom.style.display = "block";
      } else {
        const paragraph = document.createElement("p");
        const anchor = document.createElement("a");
        anchor.setAttribute("id", "enter-vr");
        const enterVr = document.createTextNode("Enter VR");
        anchor.appendChild(enterVr);
        paragraph.appendChild(anchor);
        if (isWebGPU) {
          const canvas = this.c.webGpuResourceRepository.getWebGpuDeviceWrapper().canvas;
          canvas.parentNode.insertBefore(paragraph, canvas);
          window.addEventListener("click", this.enterWebXR.bind(this));
        } else {
          const canvas = this.kD.canvas;
          canvas.parentNode.insertBefore(paragraph, canvas);
          window.addEventListener("click", this.enterWebXR.bind(this));
        }
      }
      this.WM = true;
    } else {
      throw new Error("WebXR is not supported in this environment.");
    }
    return [];
  }
  /**
   * Initiates a WebXR VR session with specified configuration.
   * Requests an immersive VR session, sets up reference space, WebGL layer, and input handling.
   *
   * @param options - Configuration object for WebXR session.
   * @param options.initialUserPosition - Initial position of the user in world space. Defaults to [0, 1.1, 0].
   * @param options.callbackOnXrSessionStart - Callback function executed when the XR session starts.
   * @param options.callbackOnXrSessionEnd - Callback function executed when the XR session ends.
   * @param options.profilePriorities - Array of controller profile names in priority order for input mapping.
   * @returns Promise that resolves to an array of controller entities, or undefined on failure.
   *
   * @example
   * ```typescript
   * const controllers = await webXRSystem.enterWebXR({
   *   initialUserPosition: Vector3.fromCopyArray([0, 1.6, 2]),
   *   callbackOnXrSessionStart: () => {
   *     console.log('VR session started');
   *     // Initialize VR-specific UI or game logic
   *   },
   *   callbackOnXrSessionEnd: () => {
   *     console.log('VR session ended');
   *     // Clean up VR-specific resources
   *   },
   *   profilePriorities: ['oculus-touch-v2', 'oculus-touch', 'generic-trigger']
   * });
   * ```
   */
  async enterWebXR({
    initialUserPosition,
    callbackOnXrSessionStart = () => {
    },
    callbackOnXrSessionEnd = () => {
    },
    profilePriorities = []
  }) {
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    if (cgApiResourceRepository != null && this.WM) {
      let referenceSpace;
      const isWebGPU = this.c.engineState.currentRenderBackend === RenderBackend.WebGPU;
      const requiredFeatures = isWebGPU ? ["webgpu"] : [];
      const xrSession = await navigator.xr.requestSession("immersive-vr", { requiredFeatures });
      xrSession.addEventListener("end", () => {
        if (!isWebGPU) {
          const glw = cgApiResourceRepository.currentWebGLContextWrapper;
          glw.HD.bindFramebuffer(glw.HD.FRAMEBUFFER, null);
        }
        this.TM = void 0;
        this.ZM = void 0;
        this.RM = void 0;
        this.VM = void 0;
        this.GM = "local";
        this.WM = false;
        this.UM = false;
        this.YM.length = 0;
        this.aN(false);
        this.c.materialRepository._makeShaderInvalidateToAllMaterials();
        this.yM = defaultUserPositionInVR;
        Logger.default.info("XRSession ends.");
        this.c.stopRenderLoop();
        this.c.restartRenderLoop();
        callbackOnXrSessionEnd();
      });
      const promiseFn = (resolve) => {
        xrSession.addEventListener("inputsourceschange", (e) => {
          this.dN(e, resolve, profilePriorities);
        });
      };
      const promise = new Promise(promiseFn);
      referenceSpace = await xrSession.requestReferenceSpace("local");
      this.GM = "local";
      this.yM = initialUserPosition != null ? initialUserPosition : defaultUserPositionInVR;
      this.VM = referenceSpace;
      this.TM = xrSession;
      this.c.stopRenderLoop();
      if (isWebGPU) {
        const webgpuResourceRepository = this.c.webGpuResourceRepository;
        const webgpuDeviceWrapper = webgpuResourceRepository.getWebGpuDeviceWrapper();
        const webgpuDevice = webgpuDeviceWrapper.gpuDevice;
        const xrGpuBinding = new window.XRGPUBinding(xrSession, webgpuDevice);
        this._M = xrGpuBinding;
        const projectionLayer = xrGpuBinding.createProjectionLayer({
          colorFormat: xrGpuBinding.getPreferredColorFormat(),
          // The format of the canvas depth buffer, which the render pipelines of the passes without a framebuffer use.
          depthStencilFormat: webgpuDeviceWrapper.systemDepthFormat
        });
        this.$M = projectionLayer;
        await this.eN(xrSession, projectionLayer, callbackOnXrSessionStart);
      } else {
        await this.KM(xrSession, callbackOnXrSessionStart);
      }
      this.UM = true;
      this.c.restartRenderLoop();
      Logger.default.warn("End of enterWebXR.");
      return promise;
    }
    Logger.default.error("WebGL/WebGPU context or WebXRSession is not ready yet.");
    return void 0;
  }
  /**
   * Exits the current WebXR session and returns to normal rendering mode.
   * Gracefully terminates the XR session, triggering cleanup callbacks.
   *
   * @example
   * ```typescript
   * // Exit VR mode when user clicks a button
   * exitButton.addEventListener('click', async () => {
   *   await webXRSystem.exitWebXR();
   * });
   * ```
   */
  async exitWebXR() {
    if (this.TM != null) {
      await this.TM.end();
    }
  }
  /// Getter Methods
  /**
   * Gets the canvas width configured for VR rendering.
   *
   * @returns The width of the VR canvas in pixels.
   */
  getCanvasWidthForVr() {
    return this.NM;
  }
  /**
   * Gets the canvas height configured for VR rendering.
   *
   * @returns The height of the VR canvas in pixels.
   */
  getCanvasHeightForVr() {
    return this.OM;
  }
  /**
   * Gets all currently tracked controller entities.
   *
   * @returns Array of scene graph entities representing VR controllers.
   */
  getControllerEntities() {
    return this.XM;
  }
  /// Accessors
  /**
   * Gets the view matrix for the left eye camera.
   *
   * @returns The view matrix for left eye rendering.
   */
  get leftViewMatrix() {
    return this.PM.getCamera().viewMatrix;
  }
  /**
   * Gets the view matrix for the right eye camera.
   *
   * @returns The view matrix for right eye rendering.
   */
  get rightViewMatrix() {
    return this.QM.getCamera().viewMatrix;
  }
  /**
   * Gets the projection matrix for the left eye.
   * Derived from the XR system's view information.
   *
   * @returns The projection matrix for left eye rendering.
   */
  get leftProjectionMatrix() {
    var _a;
    const xrViewLeft = (_a = this.RM) == null ? void 0 : _a.views[0];
    return MutableMatrix44.fromCopyFloat32ArrayColumnMajor(
      Is.exist(xrViewLeft) ? xrViewLeft.projectionMatrix : MutableMatrix44.identity()._v
    );
  }
  /**
   * Gets the projection matrix for the right eye.
   * Derived from the XR system's view information.
   *
   * @returns The projection matrix for right eye rendering.
   */
  get rightProjectionMatrix() {
    var _a;
    const xrViewRight = (_a = this.RM) == null ? void 0 : _a.views[1];
    return MutableMatrix44.fromCopyFloat32ArrayColumnMajor(
      Is.exist(xrViewRight) ? xrViewRight.projectionMatrix : MutableMatrix44.identity()._v
    );
  }
  /**
   * Gets the WebXR framebuffer for rendering.
   *
   * @returns The WebGL framebuffer provided by the XR system, or undefined if not available.
   */
  get framebuffer() {
    var _a, _b;
    return (_b = (_a = this.TM) == null ? void 0 : _a.renderState.baseLayer) == null ? void 0 : _b.framebuffer;
  }
  /**
   * Checks if multiview rendering is supported and enabled.
   *
   * @returns True if multiview VR rendering is supported.
   */
  isMultiView() {
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    return cgApiResourceRepository.isSupportMultiViewVRRendering(this.c);
  }
  /**
   * Checks if a WebXR session has been requested.
   *
   * @returns True if WebXR session entry has been requested.
   */
  get requestedToEnterWebXR() {
    return this.UM;
  }
  /**
   * Gets the current XR session object.
   *
   * @returns The active XRSession, or undefined if no session is active.
   */
  get xrSession() {
    return this.TM;
  }
  /**
   * Legacy property for backward compatibility.
   *
   * @deprecated Use requestedToEnterWebXR instead.
   * @returns True if WebXR session entry has been requested.
   */
  get requestedToEnterWebVR() {
    return this.UM;
  }
  /**
   * Checks if currently in WebXR rendering mode.
   *
   * @returns True if WebXR mode is active.
   */
  get isWebXRMode() {
    return this.bN;
  }
  /**
   * Sets the WebXR mode state for this system and the WebGL context.
   *
   * @param mode - Whether WebXR mode should be enabled.
   */
  aN(mode) {
    this.bN = mode;
    if (this.kD != null) {
      this.kD._isWebXRMode = mode;
    }
  }
  /**
   * Checks if the system is ready to enter WebXR.
   *
   * @returns True if WebXR initialization is complete and ready for session start.
   */
  get isReadyForWebXR() {
    return this.WM;
  }
  /// Public Static Methods
  /**
   * Gets the singleton instance of WebXRSystem.
   * Creates a new instance if one doesn't exist.
   *
   * @returns The singleton WebXRSystem instance.
   */
  static init(engine) {
    return new _WebXRSystem(engine);
  }
  /// Friend methods
  /**
   * Gets the view matrix for the specified eye.
   *
   * @internal
   * @param index - Eye index (0: left, 1: right).
   * @returns The view matrix for the specified eye.
   */
  _getViewMatrixAt(index) {
    if (index === 0) {
      return this.leftViewMatrix;
    }
    return this.rightViewMatrix;
  }
  /**
   * Gets the projection matrix for the specified eye.
   *
   * @internal
   * @param index - Eye index (0: left, 1: right).
   * @returns The projection matrix for the specified eye.
   */
  _getProjectMatrixAt(index) {
    if (index === 0) {
      return this.leftProjectionMatrix;
    }
    return this.rightProjectionMatrix;
  }
  /**
   * Gets the viewport configuration for the specified eye.
   *
   * @internal
   * @param index - Eye index (0: left, 1: right).
   * @returns The viewport vector (x, y, width, height) for the specified eye.
   */
  _getViewportAt(index) {
    if (index === 0) {
      return this._getLeftViewport();
    }
    return this._getRightViewport();
  }
  /**
   * Gets the viewport configuration for the left eye.
   *
   * @internal
   * @returns The viewport vector (x, y, width, height) for the left eye.
   */
  _getLeftViewport() {
    return Vector4.fromCopyArray([0, 0, this.NM / 2, this.OM]);
  }
  /**
   * Gets the viewport configuration for the right eye.
   * Accounts for multiview rendering mode differences.
   *
   * @internal
   * @returns The viewport vector (x, y, width, height) for the right eye.
   */
  _getRightViewport() {
    if (this.isMultiView()) {
      return Vector4.fromCopyArray([0, 0, this.NM / 2, this.OM]);
    }
    return Vector4.fromCopyArray([
      this.NM / 2,
      0,
      this.NM / 2,
      this.OM
    ]);
  }
  /**
   * Gets the world position of the specified VR camera.
   * Combines XR pose data with user position offset and viewer transformations.
   *
   * @internal
   * @param displayIdx - Eye index (0: left, 1: right).
   * @returns The world position of the VR camera.
   */
  _getCameraWorldPositionAt(displayIdx) {
    var _a;
    const xrView = (_a = this.RM) == null ? void 0 : _a.views[displayIdx];
    if (Is.exist(xrView)) {
      const pos = xrView.transform.position;
      const def = this.yM;
      const translate = this.HM;
      const viewerHeadPos = Vector3.add(Vector3.fromCopyArray([pos.x, pos.y, pos.z]), def);
      return Vector3.fromCopyArray([
        (viewerHeadPos.x + translate.x) * this.JM.x,
        (viewerHeadPos.y + translate.y) * this.JM.y,
        (viewerHeadPos.z + translate.z) * this.JM.z
      ]);
    }
    return this.yM;
  }
  /**
   * Gets the component SID (System ID) for the specified camera.
   *
   * @internal
   * @param index - Eye index (0: left, 1: right).
   * @returns The SID of the CameraComponent for the specified eye.
   */
  _getCameraComponentSIDAt(index) {
    if (index === 0) {
      return this.PM.getCamera().componentSID;
    }
    return this.QM.getCamera().componentSID;
  }
  /**
   * Gets the camera component for the specified eye.
   *
   * @internal
   * @param index - Eye index (0: left, 1: right).
   * @returns The CameraComponent for the specified eye.
   */
  _getCameraComponentAt(index) {
    if (index === 0) {
      return this.PM.getCamera();
    }
    return this.QM.getCamera();
  }
  /**
   * Performs pre-rendering updates for WebXR.
   * Updates view matrices, input sources, and gamepad states.
   * Called once per frame before rendering begins.
   *
   * @internal
   * @param time - Current time in milliseconds.
   * @param xrFrame - The XRFrame object for this rendering frame.
   */
  _preRender(time, xrFrame) {
    if (this.isWebXRMode && this.UM && xrFrame != null) {
      this.LM(xrFrame);
      this.fN(xrFrame);
      updateGamePad(time, xrFrame, {
        viewerTranslate: this.HM,
        viewerScale: this.JM,
        viewerOrientation: this.BM,
        viewerAzimuthAngle: this.IM
      });
    }
  }
  /**
   * Resets all viewer transformation parameters to their default values.
   * Useful for resetting user position and orientation to origin.
   */
  resetViewerTransform() {
    this.HM = MutableVector3.zero();
    this.IM = MutableScalar.zero();
    this.BM = MutableQuaternion.identity();
    this.JM = MutableVector3.one();
  }
  /**
   * Performs post-rendering cleanup for WebXR.
   * Called once per frame after rendering is complete.
   *
   * @internal
   */
  _postRender() {
  }
  /// Private Methods
  /**
   * Handles changes in XR input sources (controllers).
   * Creates motion controller entities for newly added input sources.
   *
   * @private
   * @param event - XRInputSourceChangeEvent containing added/removed input sources.
   * @param resolve - Promise resolve function to return controller entities.
   * @param profilePriorities - Array of controller profile names in priority order.
   */
  async dN(event, resolve, profilePriorities) {
    this.YM.length = 0;
    for (const xrInputSource of event.added) {
      this.YM.push(xrInputSource);
      const controller = await createMotionController(
        this.c,
        xrInputSource,
        this.cN,
        profilePriorities
      );
      if (Is.exist(controller)) {
        this.XM.push(controller);
        this.SM.getSceneGraph().addChild(controller.getSceneGraph());
      }
    }
    resolve(this.XM);
  }
  /**
   * Updates camera information from XR viewer pose data.
   * Calculates and applies transformations for left and right eye cameras based on XR pose.
   *
   * @private
   * @param xrViewerPose - The XRViewerPose containing view and transform data.
   */
  MM(xrViewerPose) {
    if (Is.not.exist(xrViewerPose)) {
      Logger.default.warn("xrViewerPose not exist");
      return;
    }
    const xrViewLeft = xrViewerPose.views[0];
    const xrViewRight = xrViewerPose.views[1];
    if (Is.not.exist(xrViewLeft) || Is.not.exist(xrViewRight)) {
      return;
    }
    const orientation = xrViewerPose.transform.orientation;
    this.BM.x = orientation.x;
    this.BM.y = orientation.y;
    this.BM.z = orientation.z;
    this.BM.w = orientation.w;
    const lm = MutableMatrix44.fromCopyFloat32ArrayColumnMajor(xrViewLeft == null ? void 0 : xrViewLeft.transform.matrix);
    const rm = MutableMatrix44.fromCopyFloat32ArrayColumnMajor(xrViewRight == null ? void 0 : xrViewRight.transform.matrix);
    const rotateMatLeft = lm;
    const rotateMatRight = rm;
    const scale = this.JM.x;
    const posLeft = xrViewLeft.transform.position;
    const posRight = xrViewRight.transform.position;
    const translateLeftScaled = MutableVector3.add(this.yM, this.HM);
    const translateRightScaled = MutableVector3.add(this.yM, this.HM);
    const xrViewerPosLeft = Vector3.fromCopyArray([posLeft.x, posLeft.y, posLeft.z]);
    const xrViewerPosRight = Vector3.fromCopyArray([posRight.x, posRight.y, posRight.z]);
    const translateLeft = MutableVector3.add(this.yM, this.HM).add(
      xrViewerPosLeft
    );
    const translateRight = MutableVector3.add(this.yM, this.HM).add(
      xrViewerPosRight
    );
    const viewerTranslateScaledX = (translateLeftScaled.x + translateRightScaled.x) / 2;
    const viewerTranslateScaledZ = (translateLeftScaled.z + translateRightScaled.z) / 2;
    const viewerTranslateX = (translateLeft.x + translateRight.x) / 2;
    const viewerTranslateZ = (translateLeft.z + translateRight.z) / 2;
    const viewerTransform = this.SM.getTransform();
    viewerTransform.localPosition = Vector3.fromCopyArray([viewerTranslateScaledX, 0, viewerTranslateScaledZ]);
    viewerTransform.localScale = Vector3.fromCopyArray([scale, scale, scale]);
    viewerTransform.localEulerAngles = Vector3.fromCopyArray([0, this.IM.x, 0]);
    rotateMatLeft.translateY = translateLeft.y;
    rotateMatLeft.translateX = translateLeft.x - viewerTranslateX;
    rotateMatLeft.translateZ = translateLeft.z - viewerTranslateZ;
    rotateMatLeft.translateY += xrViewerPosLeft.y;
    rotateMatLeft.translateX += xrViewerPosLeft.x;
    rotateMatLeft.translateZ += xrViewerPosLeft.z;
    rotateMatRight.translateY = translateRight.y;
    rotateMatRight.translateX = translateRight.x - viewerTranslateX;
    rotateMatRight.translateZ = translateRight.z - viewerTranslateZ;
    rotateMatRight.translateY += xrViewerPosRight.y;
    rotateMatRight.translateX += xrViewerPosRight.x;
    rotateMatRight.translateZ += xrViewerPosRight.z;
    this.PM.getTransform().localMatrix = rotateMatLeft;
    this.QM.getTransform().localMatrix = rotateMatRight;
  }
  /**
   * Sets up the WebGL layer for XR rendering.
   * Makes the WebGL context XR-compatible and configures the XR session's base layer.
   *
   * @private
   * @param xrSession - The XRSession to configure.
   * @param callbackOnXrSessionStart - Callback to execute when setup is complete.
   */
  async KM(xrSession, callbackOnXrSessionStart) {
    var _a;
    const gl = (_a = this.kD) == null ? void 0 : _a.getRawContextAsWebGL2();
    if (gl != null) {
      await gl.makeXRCompatible();
      if (typeof window === "undefined") {
        throw new Error("This method works in Browser environment");
      }
      this.ZM = new window.XRWebGLLayer(xrSession, gl);
      const webglLayer = this.ZM;
      xrSession.updateRenderState({
        baseLayer: webglLayer,
        depthNear: 0.01,
        depthFar: 1e3
      });
      const webglResourceRepository = this.c.webglResourceRepository;
      this.NM = webglLayer.framebufferWidth;
      this.OM = webglLayer.framebufferHeight;
      Logger.default.info(this.NM.toString());
      Logger.default.info(this.OM.toString());
      this.c.materialRepository._makeShaderInvalidateToAllMaterials();
      webglResourceRepository.resizeCanvas(this.NM, this.OM);
      this.aN(true);
      callbackOnXrSessionStart();
    } else {
      Logger.default.error("WebGL context is not ready for WebXR.");
    }
  }
  async eN(xrSession, projectionLayer, callbackOnXrSessionStart) {
    var _a, _b;
    xrSession.updateRenderState({ layers: [projectionLayer] });
    const webgpuResourceRepository = this.c.webGpuResourceRepository;
    const webgpuDeviceWrapper = webgpuResourceRepository.getWebGpuDeviceWrapper();
    const canvas = webgpuDeviceWrapper.canvas;
    const projectionLayerTyped = projectionLayer;
    let resolvedWidth = (_a = projectionLayerTyped == null ? void 0 : projectionLayerTyped.textureWidth) != null ? _a : 0;
    let resolvedHeight = (_b = projectionLayerTyped == null ? void 0 : projectionLayerTyped.textureHeight) != null ? _b : 0;
    if (resolvedWidth <= 0 || resolvedHeight <= 0) {
      const [currentWidth, currentHeight] = this.c.getCanvasSize();
      resolvedWidth = currentWidth;
      resolvedHeight = currentHeight;
    }
    if (resolvedWidth <= 0 || resolvedHeight <= 0) {
      resolvedWidth = canvas.width;
      resolvedHeight = canvas.height;
    }
    if (resolvedWidth > 0 && resolvedHeight > 0) {
      this.NM = resolvedWidth;
      this.OM = resolvedHeight;
      webgpuResourceRepository.resizeCanvas(resolvedWidth, resolvedHeight);
    } else {
      Logger.default.warn(
        "Unable to resolve XR canvas size during WebGPU layer setup. Deferring resize until first frame."
      );
    }
    this.c.materialRepository._makeShaderInvalidateToAllMaterials();
    this.aN(true);
    callbackOnXrSessionStart();
  }
  /**
   * Updates the viewer pose from the current XR frame.
   * Retrieves the current viewer pose and updates camera transformations.
   *
   * @private
   * @param xrFrame - The current XRFrame containing pose data.
   */
  LM(xrFrame) {
    var _a, _b, _c, _d;
    this.RM = xrFrame.getViewerPose(this.VM);
    this.MM(this.RM);
    const isWebGPU = this.c.engineState.currentRenderBackend === RenderBackend.WebGPU;
    if (isWebGPU) {
      const view = this.RM.views[0];
      const subImage = this._M.getViewSubImage(this.$M, view);
      const vp = subImage.viewport;
      const resolvedWidth = (_b = (_a = subImage.textureWidth) != null ? _a : vp == null ? void 0 : vp.width) != null ? _b : 0;
      const resolvedHeight = (_d = (_c = subImage.textureHeight) != null ? _c : vp == null ? void 0 : vp.height) != null ? _d : 0;
      if (resolvedWidth > 0 && resolvedHeight > 0) {
        this.NM = resolvedWidth;
        this.OM = resolvedHeight;
        const webgpuResourceRepository = this.c.webGpuResourceRepository;
        webgpuResourceRepository.resizeCanvas(this.NM, this.OM);
      } else {
        Logger.default.warn("XRWebGPU subImage returned zero-sized extent. Skipping canvas resize for this frame.");
      }
      this.c.engineState.xrPoseWebGPU = this.RM;
      this.c.engineState.xrGpuBinding = this._M;
      this.c.engineState.xrProjectionLayerWebGPU = this.$M;
    }
  }
  /**
   * Updates the transforms and states of XR input sources (controllers).
   * Applies XR pose data to controller entities and updates their visual models.
   *
   * @private
   * @param xrFrame - The current XRFrame containing input source pose data.
   */
  fN(xrFrame) {
    this.YM.forEach((input, i) => {
      if (Is.exist(input.gripSpace)) {
        const xrPose = xrFrame.getPose(input.gripSpace, this.VM);
        if (Is.exist(xrPose)) {
          const hand = this.XM[i];
          if (Is.exist(hand)) {
            const handWorldMatrix = MutableMatrix44.fromCopyFloat32ArrayColumnMajor(xrPose.transform.matrix);
            const rotateMat = MutableMatrix44.fromCopyMatrix44(handWorldMatrix);
            rotateMat.translateY += this.yM.y;
            rotateMat.translateY += this.HM.y;
            hand.getTransform().localMatrix = rotateMat;
            const motionController = getMotionController(input);
            if (Is.exist(motionController)) {
              updateMotionControllerModel(hand, motionController);
            } else {
              Logger.default.warn("motionController not found");
            }
          }
        }
      }
    });
  }
};
export {
  WebXRSystem
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3hyL1dlYlhSU3lzdGVtLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyIvLy8gPHJlZmVyZW5jZSB0eXBlcz1cIndlYnhyXCIgLz5cbmltcG9ydCB7IGNyZWF0ZUNhbWVyYUVudGl0eSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvY3JlYXRlQ2FtZXJhRW50aXR5JztcbmltcG9ydCB7IGNyZWF0ZUdyb3VwRW50aXR5IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL1NjZW5lR3JhcGgvY3JlYXRlR3JvdXBFbnRpdHknO1xuaW1wb3J0IHR5cGUgeyBJRW50aXR5IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb3JlL0VudGl0eSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB0eXBlIHsgSUNhbWVyYUVudGl0eSwgSVNjZW5lR3JhcGhFbnRpdHkgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2hlbHBlcnMvRW50aXR5SGVscGVyJztcbmltcG9ydCB7IE11dGFibGVNYXRyaXg0NCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWF0aC9NdXRhYmxlTWF0cml4NDQnO1xuaW1wb3J0IHsgTXV0YWJsZVF1YXRlcm5pb24gfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvTXV0YWJsZVF1YXRlcm5pb24nO1xuaW1wb3J0IHsgTXV0YWJsZVNjYWxhciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWF0aC9NdXRhYmxlU2NhbGFyJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IzIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRoL011dGFibGVWZWN0b3IzJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvVmVjdG9yMyc7XG5pbXBvcnQgeyBWZWN0b3I0IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21pc2MvSXMnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgeyBNb2R1bGVNYW5hZ2VyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9zeXN0ZW0vTW9kdWxlTWFuYWdlcic7XG5pbXBvcnQgdHlwZSB7IEluZGV4IH0gZnJvbSAnLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHTENvbnRleHRXcmFwcGVyIH0gZnJvbSAnLi4vd2ViZ2wvY29udGV4dC9XZWJHTENvbnRleHRXcmFwcGVyJztcbmltcG9ydCB0eXBlIHsgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi93ZWJnbC9yZXNvdXJjZXMvV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgY3JlYXRlTW90aW9uQ29udHJvbGxlciwgZ2V0TW90aW9uQ29udHJvbGxlciwgdXBkYXRlR2FtZVBhZCwgdXBkYXRlTW90aW9uQ29udHJvbGxlck1vZGVsIH0gZnJvbSAnLi9XZWJYUklucHV0JztcblxuZGVjbGFyZSBjb25zdCB3aW5kb3c6IGFueTtcbmNvbnN0IGRlZmF1bHRVc2VyUG9zaXRpb25JblZSID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFswLjAsIDEuMSwgMF0pO1xuXG4vKipcbiAqIFdlYlhSU3lzdGVtIGNsYXNzIG1hbmFnZXMgV2ViWFIgc2Vzc2lvbiBhbmQgcmVuZGVyaW5nIGZvciB2aXJ0dWFsIHJlYWxpdHkgZXhwZXJpZW5jZXMuXG4gKiBUaGlzIHNpbmdsZXRvbiBjbGFzcyBoYW5kbGVzIFdlYlhSIHNlc3Npb24gbGlmZWN5Y2xlLCBjYW1lcmEgc2V0dXAgZm9yIHN0ZXJlbyByZW5kZXJpbmcsXG4gKiBpbnB1dCBzb3VyY2UgbWFuYWdlbWVudCwgYW5kIGNvb3JkaW5hdGUgc3BhY2UgdHJhbnNmb3JtYXRpb25zIGZvciBWUiBhcHBsaWNhdGlvbnMuXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IHdlYlhSU3lzdGVtID0gV2ViWFJTeXN0ZW0uZ2V0SW5zdGFuY2UoKTtcbiAqIGF3YWl0IHdlYlhSU3lzdGVtLnJlYWR5Rm9yV2ViWFIocmVxdWVzdEJ1dHRvbiwgJy9hc3NldHMvJyk7XG4gKiBjb25zdCBjb250cm9sbGVycyA9IGF3YWl0IHdlYlhSU3lzdGVtLmVudGVyV2ViWFIoe1xuICogICBpbml0aWFsVXNlclBvc2l0aW9uOiBWZWN0b3IzLmZyb21Db3B5QXJyYXkoWzAsIDEuNiwgMF0pLFxuICogICBjYWxsYmFja09uWHJTZXNzaW9uU3RhcnQ6ICgpID0+IGNvbnNvbGUubG9nKCdWUiBzdGFydGVkJyksXG4gKiAgIGNhbGxiYWNrT25YclNlc3Npb25FbmQ6ICgpID0+IGNvbnNvbGUubG9nKCdWUiBlbmRlZCcpLFxuICogICBwcm9maWxlUHJpb3JpdGllczogWydvY3VsdXMtdG91Y2gnLCAnZ2VuZXJpYy10cmlnZ2VyJ11cbiAqIH0pO1xuICogYGBgXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJYUlN5c3RlbSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX3hyU2Vzc2lvbj86IFhSU2Vzc2lvbjtcbiAgcHJpdmF0ZSBfX3hyUmVmZXJlbmNlU3BhY2U/OiBYUlJlZmVyZW5jZVNwYWNlO1xuICBwcml2YXRlIF9fd2ViZ2xMYXllcj86IFhSV2ViR0xMYXllcjtcbiAgcHJpdmF0ZSBfX2dsdz86IFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gIHByaXZhdGUgX194clZpZXdlclBvc2U/OiBYUlZpZXdlclBvc2UgfCBudWxsO1xuICBwcml2YXRlIF9faXNXZWJYUk1vZGUgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX3NwYWNlVHlwZTogWFJSZWZlcmVuY2VTcGFjZVR5cGUgPSAnbG9jYWwnO1xuICBwcml2YXRlIF9fcmVxdWVzdGVkVG9FbnRlcldlYlhSID0gZmFsc2U7XG4gIHByaXZhdGUgX19pc1JlYWR5Rm9yV2ViWFIgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2RlZmF1bHRQb3NpdGlvbkluTG9jYWxTcGFjZU1vZGUgPSBkZWZhdWx0VXNlclBvc2l0aW9uSW5WUjtcbiAgcHJpdmF0ZSBfX2NhbnZhc1dpZHRoRm9yVlIgPSAwO1xuICBwcml2YXRlIF9fY2FudmFzSGVpZ2h0Rm9yVlIgPSAwO1xuICBwcml2YXRlIF9fdmlld2VyRW50aXR5OiBJU2NlbmVHcmFwaEVudGl0eTtcbiAgcHJpdmF0ZSBfX2xlZnRDYW1lcmFFbnRpdHk6IElDYW1lcmFFbnRpdHk7XG4gIHByaXZhdGUgX19yaWdodENhbWVyYUVudGl0eTogSUNhbWVyYUVudGl0eTtcbiAgcHJpdmF0ZSBfX2Jhc2VQYXRoPzogc3RyaW5nO1xuICBwcml2YXRlIF9fY29udHJvbGxlckVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdID0gW107XG4gIHByaXZhdGUgX194cklucHV0U291cmNlczogWFJJbnB1dFNvdXJjZVtdID0gW107XG4gIHByaXZhdGUgX192aWV3ZXJUcmFuc2xhdGUgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gIHByaXZhdGUgX192aWV3ZXJBemltdXRoQW5nbGUgPSBNdXRhYmxlU2NhbGFyLnplcm8oKTtcbiAgcHJpdmF0ZSBfX3ZpZXdlck9yaWVudGF0aW9uID0gTXV0YWJsZVF1YXRlcm5pb24uaWRlbnRpdHkoKTtcbiAgcHJpdmF0ZSBfX3ZpZXdlclNjYWxlID0gTXV0YWJsZVZlY3RvcjMub25lKCk7XG4gIHByaXZhdGUgX194ckdwdUJpbmRpbmc/OiBhbnk7XG4gIHByaXZhdGUgX194clByb2plY3Rpb25MYXllcldlYkdQVT86IFhSTGF5ZXI7XG4gIC8qKlxuICAgKiBQcml2YXRlIGNvbnN0cnVjdG9yIGZvciBzaW5nbGV0b24gcGF0dGVybi5cbiAgICogSW5pdGlhbGl6ZXMgdGhlIHZpZXdlciBlbnRpdHkgYW5kIGxlZnQvcmlnaHQgY2FtZXJhIGVudGl0aWVzIGZvciBzdGVyZW8gcmVuZGVyaW5nLlxuICAgKiBTZXRzIHVwIHRoZSBzY2VuZSBncmFwaCBoaWVyYXJjaHkgd2l0aCBjYW1lcmFzIGFzIGNoaWxkcmVuIG9mIHRoZSB2aWV3ZXIgZW50aXR5LlxuICAgKi9cbiAgcHJpdmF0ZSBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fX3ZpZXdlckVudGl0eSA9IGNyZWF0ZUdyb3VwRW50aXR5KGVuZ2luZSk7XG4gICAgdGhpcy5fX3ZpZXdlckVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1dlYlhSIFZpZXdlcicsIHRydWUpO1xuICAgIHRoaXMuX192aWV3ZXJFbnRpdHkudHJ5VG9TZXRUYWcoe1xuICAgICAgdGFnOiAndHlwZScsXG4gICAgICB2YWx1ZTogJ2JhY2tncm91bmQtYXNzZXRzJyxcbiAgICB9KTtcblxuICAgIHRoaXMuX19sZWZ0Q2FtZXJhRW50aXR5ID0gY3JlYXRlQ2FtZXJhRW50aXR5KGVuZ2luZSwgZmFsc2UpO1xuICAgIHRoaXMuX19sZWZ0Q2FtZXJhRW50aXR5LnRyeVRvU2V0VW5pcXVlTmFtZSgnV2ViWFIgTGVmdCBDYW1lcmEnLCB0cnVlKTtcbiAgICB0aGlzLl9fbGVmdENhbWVyYUVudGl0eS50cnlUb1NldFRhZyh7XG4gICAgICB0YWc6ICd0eXBlJyxcbiAgICAgIHZhbHVlOiAnYmFja2dyb3VuZC1hc3NldHMnLFxuICAgIH0pO1xuICAgIHRoaXMuX19sZWZ0Q2FtZXJhRW50aXR5LmdldENhbWVyYSgpLl94ckxlZnQgPSB0cnVlO1xuXG4gICAgdGhpcy5fX3JpZ2h0Q2FtZXJhRW50aXR5ID0gY3JlYXRlQ2FtZXJhRW50aXR5KGVuZ2luZSwgZmFsc2UpO1xuICAgIHRoaXMuX19yaWdodENhbWVyYUVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1dlYlhSIFJpZ2h0IENhbWVyYScsIHRydWUpO1xuICAgIHRoaXMuX19yaWdodENhbWVyYUVudGl0eS50cnlUb1NldFRhZyh7XG4gICAgICB0YWc6ICd0eXBlJyxcbiAgICAgIHZhbHVlOiAnYmFja2dyb3VuZC1hc3NldHMnLFxuICAgIH0pO1xuICAgIHRoaXMuX19yaWdodENhbWVyYUVudGl0eS5nZXRDYW1lcmEoKS5feHJSaWdodCA9IHRydWU7XG5cbiAgICB0aGlzLl9fdmlld2VyRW50aXR5LmdldFNjZW5lR3JhcGgoKS5hZGRDaGlsZCh0aGlzLl9fbGVmdENhbWVyYUVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuICAgIHRoaXMuX192aWV3ZXJFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmFkZENoaWxkKHRoaXMuX19yaWdodENhbWVyYUVudGl0eS5nZXRTY2VuZUdyYXBoKCkpO1xuICB9XG5cbiAgLy8vIFB1YmxpYyBNZXRob2RzXG5cbiAgLyoqXG4gICAqIFByZXBhcmVzIHRoZSBXZWJYUiBzeXN0ZW0gZm9yIFZSIHNlc3Npb24gaW5pdGlhbGl6YXRpb24uXG4gICAqIENoZWNrcyBmb3IgV2ViWFIgc3VwcG9ydCwgbG9hZHMgcmVxdWlyZWQgbW9kdWxlcywgYW5kIHNldHMgdXAgdGhlIGVudHJ5IHBvaW50LlxuICAgKlxuICAgKiBAcGFyYW0gcmVxdWVzdEJ1dHRvbkRvbSAtIEhUTUwgZWxlbWVudCB0byBzZXJ2ZSBhcyB0aGUgVlIgZW50cnkgYnV0dG9uLiBJZiBudWxsLCBjcmVhdGVzIGEgZGVmYXVsdCBidXR0b24uXG4gICAqIEBwYXJhbSBiYXNlUGF0aCAtIEJhc2UgcGF0aCBmb3IgbG9hZGluZyBjb250cm9sbGVyIG1vZGVscyBhbmQgYXNzZXRzLlxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gYW4gZW1wdHkgYXJyYXkgb24gc3VjY2Vzcy5cbiAgICogQHRocm93cyB7RXJyb3J9IFdoZW4gbm90IHJ1bm5pbmcgaW4gYSBicm93c2VyIGVudmlyb25tZW50IG9yIFdlYlhSIGlzIG5vdCBzdXBwb3J0ZWQuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgZW50ZXJCdXR0b24gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZW50ZXItdnItYnV0dG9uJyk7XG4gICAqIGF3YWl0IHdlYlhSU3lzdGVtLnJlYWR5Rm9yV2ViWFIoZW50ZXJCdXR0b24sICcvYXNzZXRzL2NvbnRyb2xsZXJzLycpO1xuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIHJlYWR5Rm9yV2ViWFIocmVxdWVzdEJ1dHRvbkRvbTogSFRNTEVsZW1lbnQsIGJhc2VQYXRoOiBzdHJpbmcpIHtcbiAgICBpZiAodHlwZW9mIHdpbmRvdyA9PT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignVGhpcyBtZXRob2Qgd29ya3MgaW4gQnJvd3NlciBlbnZpcm9ubWVudCcpO1xuICAgIH1cbiAgICB0aGlzLl9fYmFzZVBhdGggPSBiYXNlUGF0aDtcbiAgICBhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgneHInKTtcblxuICAgIGNvbnN0IGlzV2ViR1BVID0gdGhpcy5fX2VuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFU7XG4gICAgaWYgKGlzV2ViR1BVKSB7XG4gICAgICBjb25zdCB3ZWJncHVEZXZpY2VXcmFwcGVyID0gdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR3B1RGV2aWNlV3JhcHBlcigpO1xuICAgICAgaWYgKHdlYmdwdURldmljZVdyYXBwZXIgPT0gbnVsbCkge1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignV2ViR1BVIERldmljZSBXcmFwcGVyIGlzIG5vdCByZWFkeSB5ZXQuJyk7XG4gICAgICAgIHJldHVybiBbXTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgZ2x3ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICAgIGlmIChnbHcgPT0gbnVsbCkge1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignV2ViR0wgQ29udGV4dCBpcyBub3QgcmVhZHkgeWV0LicpO1xuICAgICAgICByZXR1cm4gW107XG4gICAgICB9XG4gICAgICB0aGlzLl9fZ2x3ID0gZ2x3O1xuICAgIH1cbiAgICBjb25zdCBzdXBwb3J0ZWQgPSBhd2FpdCBuYXZpZ2F0b3IueHIhLmlzU2Vzc2lvblN1cHBvcnRlZCgnaW1tZXJzaXZlLXZyJyk7XG4gICAgaWYgKHN1cHBvcnRlZCkge1xuICAgICAgaWYgKHJlcXVlc3RCdXR0b25Eb20pIHtcbiAgICAgICAgcmVxdWVzdEJ1dHRvbkRvbS5zdHlsZS5kaXNwbGF5ID0gJ2Jsb2NrJztcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IHBhcmFncmFwaCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3AnKTtcbiAgICAgICAgY29uc3QgYW5jaG9yID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYScpO1xuICAgICAgICBhbmNob3Iuc2V0QXR0cmlidXRlKCdpZCcsICdlbnRlci12cicpO1xuICAgICAgICBjb25zdCBlbnRlclZyID0gZG9jdW1lbnQuY3JlYXRlVGV4dE5vZGUoJ0VudGVyIFZSJyk7XG5cbiAgICAgICAgYW5jaG9yLmFwcGVuZENoaWxkKGVudGVyVnIpO1xuICAgICAgICBwYXJhZ3JhcGguYXBwZW5kQ2hpbGQoYW5jaG9yKTtcblxuICAgICAgICBpZiAoaXNXZWJHUFUpIHtcbiAgICAgICAgICBjb25zdCBjYW52YXMgPSB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHcHVEZXZpY2VXcmFwcGVyKCkuY2FudmFzO1xuICAgICAgICAgIGNhbnZhcy5wYXJlbnROb2RlIS5pbnNlcnRCZWZvcmUocGFyYWdyYXBoLCBjYW52YXMpO1xuICAgICAgICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIHRoaXMuZW50ZXJXZWJYUi5iaW5kKHRoaXMpIGFzIGFueSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgY29uc3QgY2FudmFzID0gdGhpcy5fX2dsdyEuY2FudmFzO1xuICAgICAgICAgIGNhbnZhcy5wYXJlbnROb2RlIS5pbnNlcnRCZWZvcmUocGFyYWdyYXBoLCBjYW52YXMpO1xuICAgICAgICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIHRoaXMuZW50ZXJXZWJYUi5iaW5kKHRoaXMpIGFzIGFueSk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgdGhpcy5fX2lzUmVhZHlGb3JXZWJYUiA9IHRydWU7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignV2ViWFIgaXMgbm90IHN1cHBvcnRlZCBpbiB0aGlzIGVudmlyb25tZW50LicpO1xuICAgIH1cbiAgICByZXR1cm4gW107XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhdGVzIGEgV2ViWFIgVlIgc2Vzc2lvbiB3aXRoIHNwZWNpZmllZCBjb25maWd1cmF0aW9uLlxuICAgKiBSZXF1ZXN0cyBhbiBpbW1lcnNpdmUgVlIgc2Vzc2lvbiwgc2V0cyB1cCByZWZlcmVuY2Ugc3BhY2UsIFdlYkdMIGxheWVyLCBhbmQgaW5wdXQgaGFuZGxpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIFdlYlhSIHNlc3Npb24uXG4gICAqIEBwYXJhbSBvcHRpb25zLmluaXRpYWxVc2VyUG9zaXRpb24gLSBJbml0aWFsIHBvc2l0aW9uIG9mIHRoZSB1c2VyIGluIHdvcmxkIHNwYWNlLiBEZWZhdWx0cyB0byBbMCwgMS4xLCAwXS5cbiAgICogQHBhcmFtIG9wdGlvbnMuY2FsbGJhY2tPblhyU2Vzc2lvblN0YXJ0IC0gQ2FsbGJhY2sgZnVuY3Rpb24gZXhlY3V0ZWQgd2hlbiB0aGUgWFIgc2Vzc2lvbiBzdGFydHMuXG4gICAqIEBwYXJhbSBvcHRpb25zLmNhbGxiYWNrT25YclNlc3Npb25FbmQgLSBDYWxsYmFjayBmdW5jdGlvbiBleGVjdXRlZCB3aGVuIHRoZSBYUiBzZXNzaW9uIGVuZHMuXG4gICAqIEBwYXJhbSBvcHRpb25zLnByb2ZpbGVQcmlvcml0aWVzIC0gQXJyYXkgb2YgY29udHJvbGxlciBwcm9maWxlIG5hbWVzIGluIHByaW9yaXR5IG9yZGVyIGZvciBpbnB1dCBtYXBwaW5nLlxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gYW4gYXJyYXkgb2YgY29udHJvbGxlciBlbnRpdGllcywgb3IgdW5kZWZpbmVkIG9uIGZhaWx1cmUuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgY29udHJvbGxlcnMgPSBhd2FpdCB3ZWJYUlN5c3RlbS5lbnRlcldlYlhSKHtcbiAgICogICBpbml0aWFsVXNlclBvc2l0aW9uOiBWZWN0b3IzLmZyb21Db3B5QXJyYXkoWzAsIDEuNiwgMl0pLFxuICAgKiAgIGNhbGxiYWNrT25YclNlc3Npb25TdGFydDogKCkgPT4ge1xuICAgKiAgICAgY29uc29sZS5sb2coJ1ZSIHNlc3Npb24gc3RhcnRlZCcpO1xuICAgKiAgICAgLy8gSW5pdGlhbGl6ZSBWUi1zcGVjaWZpYyBVSSBvciBnYW1lIGxvZ2ljXG4gICAqICAgfSxcbiAgICogICBjYWxsYmFja09uWHJTZXNzaW9uRW5kOiAoKSA9PiB7XG4gICAqICAgICBjb25zb2xlLmxvZygnVlIgc2Vzc2lvbiBlbmRlZCcpO1xuICAgKiAgICAgLy8gQ2xlYW4gdXAgVlItc3BlY2lmaWMgcmVzb3VyY2VzXG4gICAqICAgfSxcbiAgICogICBwcm9maWxlUHJpb3JpdGllczogWydvY3VsdXMtdG91Y2gtdjInLCAnb2N1bHVzLXRvdWNoJywgJ2dlbmVyaWMtdHJpZ2dlciddXG4gICAqIH0pO1xuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIGVudGVyV2ViWFIoe1xuICAgIGluaXRpYWxVc2VyUG9zaXRpb24sXG4gICAgY2FsbGJhY2tPblhyU2Vzc2lvblN0YXJ0ID0gKCkgPT4ge30sXG4gICAgY2FsbGJhY2tPblhyU2Vzc2lvbkVuZCA9ICgpID0+IHt9LFxuICAgIHByb2ZpbGVQcmlvcml0aWVzID0gW10sXG4gIH06IHtcbiAgICBpbml0aWFsVXNlclBvc2l0aW9uPzogVmVjdG9yMztcbiAgICBjYWxsYmFja09uWHJTZXNzaW9uU3RhcnQ6ICgpID0+IHZvaWQ7XG4gICAgY2FsbGJhY2tPblhyU2Vzc2lvbkVuZDogKCkgPT4gdm9pZDtcbiAgICBwcm9maWxlUHJpb3JpdGllczogc3RyaW5nW107XG4gIH0pIHtcbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG5cbiAgICBpZiAoY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgIT0gbnVsbCAmJiB0aGlzLl9faXNSZWFkeUZvcldlYlhSKSB7XG4gICAgICBsZXQgcmVmZXJlbmNlU3BhY2U6IFhSUmVmZXJlbmNlU3BhY2U7XG4gICAgICBjb25zdCBpc1dlYkdQVSA9IHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVO1xuICAgICAgY29uc3QgcmVxdWlyZWRGZWF0dXJlczogc3RyaW5nW10gPSBpc1dlYkdQVSA/IFsnd2ViZ3B1J10gOiBbXTtcbiAgICAgIGNvbnN0IHhyU2Vzc2lvbiA9IChhd2FpdCBuYXZpZ2F0b3IueHIhLnJlcXVlc3RTZXNzaW9uKCdpbW1lcnNpdmUtdnInLCB7IHJlcXVpcmVkRmVhdHVyZXMgfSkpIGFzIFhSU2Vzc2lvbjtcblxuICAgICAgeHJTZXNzaW9uLmFkZEV2ZW50TGlzdGVuZXIoJ2VuZCcsICgpID0+IHtcbiAgICAgICAgaWYgKCFpc1dlYkdQVSkge1xuICAgICAgICAgIGNvbnN0IGdsdyA9IChjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIhO1xuICAgICAgICAgIGdsdy5fX2dsLmJpbmRGcmFtZWJ1ZmZlcihnbHcuX19nbC5GUkFNRUJVRkZFUiwgbnVsbCk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX3hyU2Vzc2lvbiA9IHVuZGVmaW5lZDtcbiAgICAgICAgdGhpcy5fX3dlYmdsTGF5ZXIgPSB1bmRlZmluZWQ7XG4gICAgICAgIHRoaXMuX194clZpZXdlclBvc2UgPSB1bmRlZmluZWQ7XG4gICAgICAgIHRoaXMuX194clJlZmVyZW5jZVNwYWNlID0gdW5kZWZpbmVkO1xuICAgICAgICB0aGlzLl9fc3BhY2VUeXBlID0gJ2xvY2FsJztcbiAgICAgICAgdGhpcy5fX2lzUmVhZHlGb3JXZWJYUiA9IGZhbHNlO1xuICAgICAgICB0aGlzLl9fcmVxdWVzdGVkVG9FbnRlcldlYlhSID0gZmFsc2U7XG4gICAgICAgIHRoaXMuX194cklucHV0U291cmNlcy5sZW5ndGggPSAwO1xuICAgICAgICB0aGlzLl9fc2V0V2ViWFJNb2RlKGZhbHNlKTtcbiAgICAgICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX21ha2VTaGFkZXJJbnZhbGlkYXRlVG9BbGxNYXRlcmlhbHMoKTtcbiAgICAgICAgdGhpcy5fX2RlZmF1bHRQb3NpdGlvbkluTG9jYWxTcGFjZU1vZGUgPSBkZWZhdWx0VXNlclBvc2l0aW9uSW5WUjtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQuaW5mbygnWFJTZXNzaW9uIGVuZHMuJyk7XG4gICAgICAgIHRoaXMuX19lbmdpbmUuc3RvcFJlbmRlckxvb3AoKTtcbiAgICAgICAgdGhpcy5fX2VuZ2luZS5yZXN0YXJ0UmVuZGVyTG9vcCgpO1xuICAgICAgICBjYWxsYmFja09uWHJTZXNzaW9uRW5kKCk7XG4gICAgICB9KTtcblxuICAgICAgY29uc3QgcHJvbWlzZUZuID0gKHJlc29sdmU6IChlbnRpdGllczogSUVudGl0eVtdKSA9PiB2b2lkKSA9PiB7XG4gICAgICAgIHhyU2Vzc2lvbi5hZGRFdmVudExpc3RlbmVyKCdpbnB1dHNvdXJjZXNjaGFuZ2UnLCAoZTogYW55KSA9PiB7XG4gICAgICAgICAgdGhpcy5fX29uSW5wdXRTb3VyY2VzQ2hhbmdlKGUsIHJlc29sdmUsIHByb2ZpbGVQcmlvcml0aWVzKTtcbiAgICAgICAgfSk7XG4gICAgICB9O1xuICAgICAgY29uc3QgcHJvbWlzZSA9IG5ldyBQcm9taXNlKHByb21pc2VGbik7XG5cbiAgICAgIC8vIHRyeSB7XG4gICAgICAvLyAgIHJlZmVyZW5jZVNwYWNlID0gYXdhaXQgc2Vzc2lvbi5yZXF1ZXN0UmVmZXJlbmNlU3BhY2UoJ2xvY2FsLWZsb29yJyk7XG4gICAgICAvLyAgIHRoaXMuX19zcGFjZVR5cGUgPSAnbG9jYWwtZmxvb3InO1xuICAgICAgLy8gICB0aGlzLl9fZGVmYXVsdFBvc2l0aW9uSW5Mb2NhbFNwYWNlTW9kZSA9XG4gICAgICAvLyAgICAgaW5pdGlhbFVzZXJQb3NpdGlvbiA/PyBWZWN0b3IzLnplcm8oKTtcbiAgICAgIC8vIH0gY2F0Y2ggKGVycikge1xuICAgICAgLy8gTG9nZ2VyLmRlZmF1bHQuZXJyb3IoYEZhaWxlZCB0byBzdGFydCBYUlNlc3Npb246ICR7ZXJyfWApO1xuICAgICAgLy8gZXNsaW50LWRpc2FibGUtbmV4dC1saW5lIHByZWZlci1jb25zdFxuICAgICAgcmVmZXJlbmNlU3BhY2UgPSBhd2FpdCB4clNlc3Npb24ucmVxdWVzdFJlZmVyZW5jZVNwYWNlKCdsb2NhbCcpO1xuICAgICAgdGhpcy5fX3NwYWNlVHlwZSA9ICdsb2NhbCc7XG4gICAgICB0aGlzLl9fZGVmYXVsdFBvc2l0aW9uSW5Mb2NhbFNwYWNlTW9kZSA9IGluaXRpYWxVc2VyUG9zaXRpb24gPz8gZGVmYXVsdFVzZXJQb3NpdGlvbkluVlI7XG4gICAgICB0aGlzLl9feHJSZWZlcmVuY2VTcGFjZSA9IHJlZmVyZW5jZVNwYWNlO1xuXG4gICAgICB0aGlzLl9feHJTZXNzaW9uID0geHJTZXNzaW9uO1xuICAgICAgdGhpcy5fX2VuZ2luZS5zdG9wUmVuZGVyTG9vcCgpO1xuICAgICAgaWYgKGlzV2ViR1BVKSB7XG4gICAgICAgIGNvbnN0IHdlYmdwdVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgICAgICBjb25zdCB3ZWJncHVEZXZpY2VXcmFwcGVyID0gd2ViZ3B1UmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdwdURldmljZVdyYXBwZXIoKTtcbiAgICAgICAgY29uc3Qgd2ViZ3B1RGV2aWNlID0gd2ViZ3B1RGV2aWNlV3JhcHBlci5ncHVEZXZpY2U7XG4gICAgICAgIGNvbnN0IHhyR3B1QmluZGluZyA9IG5ldyB3aW5kb3cuWFJHUFVCaW5kaW5nKHhyU2Vzc2lvbiwgd2ViZ3B1RGV2aWNlKTtcbiAgICAgICAgdGhpcy5fX3hyR3B1QmluZGluZyA9IHhyR3B1QmluZGluZztcbiAgICAgICAgY29uc3QgcHJvamVjdGlvbkxheWVyID0geHJHcHVCaW5kaW5nLmNyZWF0ZVByb2plY3Rpb25MYXllcih7XG4gICAgICAgICAgY29sb3JGb3JtYXQ6IHhyR3B1QmluZGluZy5nZXRQcmVmZXJyZWRDb2xvckZvcm1hdCgpLFxuICAgICAgICAgIC8vIFRoZSBmb3JtYXQgb2YgdGhlIGNhbnZhcyBkZXB0aCBidWZmZXIsIHdoaWNoIHRoZSByZW5kZXIgcGlwZWxpbmVzIG9mIHRoZSBwYXNzZXMgd2l0aG91dCBhIGZyYW1lYnVmZmVyIHVzZS5cbiAgICAgICAgICBkZXB0aFN0ZW5jaWxGb3JtYXQ6IHdlYmdwdURldmljZVdyYXBwZXIuc3lzdGVtRGVwdGhGb3JtYXQsXG4gICAgICAgIH0pO1xuICAgICAgICB0aGlzLl9feHJQcm9qZWN0aW9uTGF5ZXJXZWJHUFUgPSBwcm9qZWN0aW9uTGF5ZXI7XG4gICAgICAgIGF3YWl0IHRoaXMuX19zZXR1cFdlYkdQVUxheWVyKHhyU2Vzc2lvbiwgcHJvamVjdGlvbkxheWVyLCBjYWxsYmFja09uWHJTZXNzaW9uU3RhcnQpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgYXdhaXQgdGhpcy5fX3NldHVwV2ViR0xMYXllcih4clNlc3Npb24sIGNhbGxiYWNrT25YclNlc3Npb25TdGFydCk7XG4gICAgICB9XG4gICAgICB0aGlzLl9fcmVxdWVzdGVkVG9FbnRlcldlYlhSID0gdHJ1ZTtcbiAgICAgIHRoaXMuX19lbmdpbmUucmVzdGFydFJlbmRlckxvb3AoKTtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oJ0VuZCBvZiBlbnRlcldlYlhSLicpO1xuICAgICAgcmV0dXJuIHByb21pc2U7XG4gICAgfVxuICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKCdXZWJHTC9XZWJHUFUgY29udGV4dCBvciBXZWJYUlNlc3Npb24gaXMgbm90IHJlYWR5IHlldC4nKTtcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4aXRzIHRoZSBjdXJyZW50IFdlYlhSIHNlc3Npb24gYW5kIHJldHVybnMgdG8gbm9ybWFsIHJlbmRlcmluZyBtb2RlLlxuICAgKiBHcmFjZWZ1bGx5IHRlcm1pbmF0ZXMgdGhlIFhSIHNlc3Npb24sIHRyaWdnZXJpbmcgY2xlYW51cCBjYWxsYmFja3MuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogLy8gRXhpdCBWUiBtb2RlIHdoZW4gdXNlciBjbGlja3MgYSBidXR0b25cbiAgICogZXhpdEJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGFzeW5jICgpID0+IHtcbiAgICogICBhd2FpdCB3ZWJYUlN5c3RlbS5leGl0V2ViWFIoKTtcbiAgICogfSk7XG4gICAqIGBgYFxuICAgKi9cbiAgYXN5bmMgZXhpdFdlYlhSKCkge1xuICAgIGlmICh0aGlzLl9feHJTZXNzaW9uICE9IG51bGwpIHtcbiAgICAgIC8vIEVuZCB0aGUgWFIgc2Vzc2lvbiBub3cuXG4gICAgICBhd2FpdCB0aGlzLl9feHJTZXNzaW9uLmVuZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8vLyBHZXR0ZXIgTWV0aG9kc1xuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjYW52YXMgd2lkdGggY29uZmlndXJlZCBmb3IgVlIgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgd2lkdGggb2YgdGhlIFZSIGNhbnZhcyBpbiBwaXhlbHMuXG4gICAqL1xuICBnZXRDYW52YXNXaWR0aEZvclZyKCkge1xuICAgIHJldHVybiB0aGlzLl9fY2FudmFzV2lkdGhGb3JWUjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjYW52YXMgaGVpZ2h0IGNvbmZpZ3VyZWQgZm9yIFZSIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGhlaWdodCBvZiB0aGUgVlIgY2FudmFzIGluIHBpeGVscy5cbiAgICovXG4gIGdldENhbnZhc0hlaWdodEZvclZyKCkge1xuICAgIHJldHVybiB0aGlzLl9fY2FudmFzSGVpZ2h0Rm9yVlI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgY3VycmVudGx5IHRyYWNrZWQgY29udHJvbGxlciBlbnRpdGllcy5cbiAgICpcbiAgICogQHJldHVybnMgQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgcmVwcmVzZW50aW5nIFZSIGNvbnRyb2xsZXJzLlxuICAgKi9cbiAgZ2V0Q29udHJvbGxlckVudGl0aWVzKCkge1xuICAgIHJldHVybiB0aGlzLl9fY29udHJvbGxlckVudGl0aWVzO1xuICB9XG5cbiAgLy8vIEFjY2Vzc29yc1xuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2aWV3IG1hdHJpeCBmb3IgdGhlIGxlZnQgZXllIGNhbWVyYS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHZpZXcgbWF0cml4IGZvciBsZWZ0IGV5ZSByZW5kZXJpbmcuXG4gICAqL1xuICBnZXQgbGVmdFZpZXdNYXRyaXgoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19sZWZ0Q2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnZpZXdNYXRyaXg7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmlldyBtYXRyaXggZm9yIHRoZSByaWdodCBleWUgY2FtZXJhLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgdmlldyBtYXRyaXggZm9yIHJpZ2h0IGV5ZSByZW5kZXJpbmcuXG4gICAqL1xuICBnZXQgcmlnaHRWaWV3TWF0cml4KCkge1xuICAgIHJldHVybiB0aGlzLl9fcmlnaHRDYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkudmlld01hdHJpeDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwcm9qZWN0aW9uIG1hdHJpeCBmb3IgdGhlIGxlZnQgZXllLlxuICAgKiBEZXJpdmVkIGZyb20gdGhlIFhSIHN5c3RlbSdzIHZpZXcgaW5mb3JtYXRpb24uXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBwcm9qZWN0aW9uIG1hdHJpeCBmb3IgbGVmdCBleWUgcmVuZGVyaW5nLlxuICAgKi9cbiAgZ2V0IGxlZnRQcm9qZWN0aW9uTWF0cml4KCkge1xuICAgIGNvbnN0IHhyVmlld0xlZnQgPSB0aGlzLl9feHJWaWV3ZXJQb3NlPy52aWV3c1swXTtcbiAgICByZXR1cm4gTXV0YWJsZU1hdHJpeDQ0LmZyb21Db3B5RmxvYXQzMkFycmF5Q29sdW1uTWFqb3IoXG4gICAgICBJcy5leGlzdCh4clZpZXdMZWZ0KSA/IHhyVmlld0xlZnQucHJvamVjdGlvbk1hdHJpeCA6IChNdXRhYmxlTWF0cml4NDQuaWRlbnRpdHkoKS5fdiBhcyBGbG9hdDMyQXJyYXkpXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwcm9qZWN0aW9uIG1hdHJpeCBmb3IgdGhlIHJpZ2h0IGV5ZS5cbiAgICogRGVyaXZlZCBmcm9tIHRoZSBYUiBzeXN0ZW0ncyB2aWV3IGluZm9ybWF0aW9uLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgcHJvamVjdGlvbiBtYXRyaXggZm9yIHJpZ2h0IGV5ZSByZW5kZXJpbmcuXG4gICAqL1xuICBnZXQgcmlnaHRQcm9qZWN0aW9uTWF0cml4KCkge1xuICAgIGNvbnN0IHhyVmlld1JpZ2h0ID0gdGhpcy5fX3hyVmlld2VyUG9zZT8udmlld3NbMV07XG4gICAgcmV0dXJuIE11dGFibGVNYXRyaXg0NC5mcm9tQ29weUZsb2F0MzJBcnJheUNvbHVtbk1ham9yKFxuICAgICAgSXMuZXhpc3QoeHJWaWV3UmlnaHQpID8geHJWaWV3UmlnaHQucHJvamVjdGlvbk1hdHJpeCA6IChNdXRhYmxlTWF0cml4NDQuaWRlbnRpdHkoKS5fdiBhcyBGbG9hdDMyQXJyYXkpXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBXZWJYUiBmcmFtZWJ1ZmZlciBmb3IgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgV2ViR0wgZnJhbWVidWZmZXIgcHJvdmlkZWQgYnkgdGhlIFhSIHN5c3RlbSwgb3IgdW5kZWZpbmVkIGlmIG5vdCBhdmFpbGFibGUuXG4gICAqL1xuICBnZXQgZnJhbWVidWZmZXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX194clNlc3Npb24/LnJlbmRlclN0YXRlLmJhc2VMYXllcj8uZnJhbWVidWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIG11bHRpdmlldyByZW5kZXJpbmcgaXMgc3VwcG9ydGVkIGFuZCBlbmFibGVkLlxuICAgKlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIG11bHRpdmlldyBWUiByZW5kZXJpbmcgaXMgc3VwcG9ydGVkLlxuICAgKi9cbiAgaXNNdWx0aVZpZXcoKSB7XG4gICAgY29uc3QgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIHJldHVybiBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5pc1N1cHBvcnRNdWx0aVZpZXdWUlJlbmRlcmluZyh0aGlzLl9fZW5naW5lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgYSBXZWJYUiBzZXNzaW9uIGhhcyBiZWVuIHJlcXVlc3RlZC5cbiAgICpcbiAgICogQHJldHVybnMgVHJ1ZSBpZiBXZWJYUiBzZXNzaW9uIGVudHJ5IGhhcyBiZWVuIHJlcXVlc3RlZC5cbiAgICovXG4gIGdldCByZXF1ZXN0ZWRUb0VudGVyV2ViWFIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXF1ZXN0ZWRUb0VudGVyV2ViWFI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBYUiBzZXNzaW9uIG9iamVjdC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGFjdGl2ZSBYUlNlc3Npb24sIG9yIHVuZGVmaW5lZCBpZiBubyBzZXNzaW9uIGlzIGFjdGl2ZS5cbiAgICovXG4gIGdldCB4clNlc3Npb24oKSB7XG4gICAgcmV0dXJuIHRoaXMuX194clNlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogTGVnYWN5IHByb3BlcnR5IGZvciBiYWNrd2FyZCBjb21wYXRpYmlsaXR5LlxuICAgKlxuICAgKiBAZGVwcmVjYXRlZCBVc2UgcmVxdWVzdGVkVG9FbnRlcldlYlhSIGluc3RlYWQuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgV2ViWFIgc2Vzc2lvbiBlbnRyeSBoYXMgYmVlbiByZXF1ZXN0ZWQuXG4gICAqL1xuICBnZXQgcmVxdWVzdGVkVG9FbnRlcldlYlZSKCkge1xuICAgIHJldHVybiB0aGlzLl9fcmVxdWVzdGVkVG9FbnRlcldlYlhSO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBjdXJyZW50bHkgaW4gV2ViWFIgcmVuZGVyaW5nIG1vZGUuXG4gICAqXG4gICAqIEByZXR1cm5zIFRydWUgaWYgV2ViWFIgbW9kZSBpcyBhY3RpdmUuXG4gICAqL1xuICBnZXQgaXNXZWJYUk1vZGUoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19pc1dlYlhSTW9kZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBXZWJYUiBtb2RlIHN0YXRlIGZvciB0aGlzIHN5c3RlbSBhbmQgdGhlIFdlYkdMIGNvbnRleHQuXG4gICAqXG4gICAqIEBwYXJhbSBtb2RlIC0gV2hldGhlciBXZWJYUiBtb2RlIHNob3VsZCBiZSBlbmFibGVkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFdlYlhSTW9kZShtb2RlOiBib29sZWFuKSB7XG4gICAgdGhpcy5fX2lzV2ViWFJNb2RlID0gbW9kZTtcbiAgICBpZiAodGhpcy5fX2dsdyAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fZ2x3Ll9pc1dlYlhSTW9kZSA9IG1vZGU7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgc3lzdGVtIGlzIHJlYWR5IHRvIGVudGVyIFdlYlhSLlxuICAgKlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIFdlYlhSIGluaXRpYWxpemF0aW9uIGlzIGNvbXBsZXRlIGFuZCByZWFkeSBmb3Igc2Vzc2lvbiBzdGFydC5cbiAgICovXG4gIGdldCBpc1JlYWR5Rm9yV2ViWFIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19pc1JlYWR5Rm9yV2ViWFI7XG4gIH1cblxuICAvLy8gUHVibGljIFN0YXRpYyBNZXRob2RzXG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJYUlN5c3RlbS5cbiAgICogQ3JlYXRlcyBhIG5ldyBpbnN0YW5jZSBpZiBvbmUgZG9lc24ndCBleGlzdC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBXZWJYUlN5c3RlbSBpbnN0YW5jZS5cbiAgICovXG4gIHN0YXRpYyBpbml0KGVuZ2luZTogRW5naW5lKTogV2ViWFJTeXN0ZW0ge1xuICAgIHJldHVybiBuZXcgV2ViWFJTeXN0ZW0oZW5naW5lKTtcbiAgfVxuXG4gIC8vLyBGcmllbmQgbWV0aG9kc1xuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2aWV3IG1hdHJpeCBmb3IgdGhlIHNwZWNpZmllZCBleWUuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKiBAcGFyYW0gaW5kZXggLSBFeWUgaW5kZXggKDA6IGxlZnQsIDE6IHJpZ2h0KS5cbiAgICogQHJldHVybnMgVGhlIHZpZXcgbWF0cml4IGZvciB0aGUgc3BlY2lmaWVkIGV5ZS5cbiAgICovXG4gIF9nZXRWaWV3TWF0cml4QXQoaW5kZXg6IEluZGV4KSB7XG4gICAgaWYgKGluZGV4ID09PSAwKSB7XG4gICAgICByZXR1cm4gdGhpcy5sZWZ0Vmlld01hdHJpeDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMucmlnaHRWaWV3TWF0cml4O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHByb2plY3Rpb24gbWF0cml4IGZvciB0aGUgc3BlY2lmaWVkIGV5ZS5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqIEBwYXJhbSBpbmRleCAtIEV5ZSBpbmRleCAoMDogbGVmdCwgMTogcmlnaHQpLlxuICAgKiBAcmV0dXJucyBUaGUgcHJvamVjdGlvbiBtYXRyaXggZm9yIHRoZSBzcGVjaWZpZWQgZXllLlxuICAgKi9cbiAgX2dldFByb2plY3RNYXRyaXhBdChpbmRleDogSW5kZXgpIHtcbiAgICBpZiAoaW5kZXggPT09IDApIHtcbiAgICAgIHJldHVybiB0aGlzLmxlZnRQcm9qZWN0aW9uTWF0cml4O1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5yaWdodFByb2plY3Rpb25NYXRyaXg7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmlld3BvcnQgY29uZmlndXJhdGlvbiBmb3IgdGhlIHNwZWNpZmllZCBleWUuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKiBAcGFyYW0gaW5kZXggLSBFeWUgaW5kZXggKDA6IGxlZnQsIDE6IHJpZ2h0KS5cbiAgICogQHJldHVybnMgVGhlIHZpZXdwb3J0IHZlY3RvciAoeCwgeSwgd2lkdGgsIGhlaWdodCkgZm9yIHRoZSBzcGVjaWZpZWQgZXllLlxuICAgKi9cbiAgX2dldFZpZXdwb3J0QXQoaW5kZXg6IEluZGV4KSB7XG4gICAgaWYgKGluZGV4ID09PSAwKSB7XG4gICAgICByZXR1cm4gdGhpcy5fZ2V0TGVmdFZpZXdwb3J0KCk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9nZXRSaWdodFZpZXdwb3J0KCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmlld3BvcnQgY29uZmlndXJhdGlvbiBmb3IgdGhlIGxlZnQgZXllLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICogQHJldHVybnMgVGhlIHZpZXdwb3J0IHZlY3RvciAoeCwgeSwgd2lkdGgsIGhlaWdodCkgZm9yIHRoZSBsZWZ0IGV5ZS5cbiAgICovXG4gIF9nZXRMZWZ0Vmlld3BvcnQoKSB7XG4gICAgcmV0dXJuIFZlY3RvcjQuZnJvbUNvcHlBcnJheShbMCwgMCwgdGhpcy5fX2NhbnZhc1dpZHRoRm9yVlIgLyAyLCB0aGlzLl9fY2FudmFzSGVpZ2h0Rm9yVlJdKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2aWV3cG9ydCBjb25maWd1cmF0aW9uIGZvciB0aGUgcmlnaHQgZXllLlxuICAgKiBBY2NvdW50cyBmb3IgbXVsdGl2aWV3IHJlbmRlcmluZyBtb2RlIGRpZmZlcmVuY2VzLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICogQHJldHVybnMgVGhlIHZpZXdwb3J0IHZlY3RvciAoeCwgeSwgd2lkdGgsIGhlaWdodCkgZm9yIHRoZSByaWdodCBleWUuXG4gICAqL1xuICBfZ2V0UmlnaHRWaWV3cG9ydCgpIHtcbiAgICBpZiAodGhpcy5pc011bHRpVmlldygpKSB7XG4gICAgICByZXR1cm4gVmVjdG9yNC5mcm9tQ29weUFycmF5KFswLCAwLCB0aGlzLl9fY2FudmFzV2lkdGhGb3JWUiAvIDIsIHRoaXMuX19jYW52YXNIZWlnaHRGb3JWUl0pO1xuICAgIH1cbiAgICByZXR1cm4gVmVjdG9yNC5mcm9tQ29weUFycmF5KFtcbiAgICAgIHRoaXMuX19jYW52YXNXaWR0aEZvclZSIC8gMixcbiAgICAgIDAsXG4gICAgICB0aGlzLl9fY2FudmFzV2lkdGhGb3JWUiAvIDIsXG4gICAgICB0aGlzLl9fY2FudmFzSGVpZ2h0Rm9yVlIsXG4gICAgXSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgd29ybGQgcG9zaXRpb24gb2YgdGhlIHNwZWNpZmllZCBWUiBjYW1lcmEuXG4gICAqIENvbWJpbmVzIFhSIHBvc2UgZGF0YSB3aXRoIHVzZXIgcG9zaXRpb24gb2Zmc2V0IGFuZCB2aWV3ZXIgdHJhbnNmb3JtYXRpb25zLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBFeWUgaW5kZXggKDA6IGxlZnQsIDE6IHJpZ2h0KS5cbiAgICogQHJldHVybnMgVGhlIHdvcmxkIHBvc2l0aW9uIG9mIHRoZSBWUiBjYW1lcmEuXG4gICAqL1xuICBfZ2V0Q2FtZXJhV29ybGRQb3NpdGlvbkF0KGRpc3BsYXlJZHg6IEluZGV4KSB7XG4gICAgY29uc3QgeHJWaWV3ID0gdGhpcy5fX3hyVmlld2VyUG9zZT8udmlld3NbZGlzcGxheUlkeF07XG4gICAgaWYgKElzLmV4aXN0KHhyVmlldykpIHtcbiAgICAgIGNvbnN0IHBvcyA9IHhyVmlldy50cmFuc2Zvcm0ucG9zaXRpb247XG4gICAgICBjb25zdCBkZWYgPSB0aGlzLl9fZGVmYXVsdFBvc2l0aW9uSW5Mb2NhbFNwYWNlTW9kZTtcbiAgICAgIGNvbnN0IHRyYW5zbGF0ZSA9IHRoaXMuX192aWV3ZXJUcmFuc2xhdGU7XG4gICAgICBjb25zdCB2aWV3ZXJIZWFkUG9zID0gVmVjdG9yMy5hZGQoVmVjdG9yMy5mcm9tQ29weUFycmF5KFtwb3MueCwgcG9zLnksIHBvcy56XSksIGRlZik7XG4gICAgICByZXR1cm4gVmVjdG9yMy5mcm9tQ29weUFycmF5KFtcbiAgICAgICAgKHZpZXdlckhlYWRQb3MueCArIHRyYW5zbGF0ZS54KSAqIHRoaXMuX192aWV3ZXJTY2FsZS54LFxuICAgICAgICAodmlld2VySGVhZFBvcy55ICsgdHJhbnNsYXRlLnkpICogdGhpcy5fX3ZpZXdlclNjYWxlLnksXG4gICAgICAgICh2aWV3ZXJIZWFkUG9zLnogKyB0cmFuc2xhdGUueikgKiB0aGlzLl9fdmlld2VyU2NhbGUueixcbiAgICAgIF0pO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2RlZmF1bHRQb3NpdGlvbkluTG9jYWxTcGFjZU1vZGU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29tcG9uZW50IFNJRCAoU3lzdGVtIElEKSBmb3IgdGhlIHNwZWNpZmllZCBjYW1lcmEuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKiBAcGFyYW0gaW5kZXggLSBFeWUgaW5kZXggKDA6IGxlZnQsIDE6IHJpZ2h0KS5cbiAgICogQHJldHVybnMgVGhlIFNJRCBvZiB0aGUgQ2FtZXJhQ29tcG9uZW50IGZvciB0aGUgc3BlY2lmaWVkIGV5ZS5cbiAgICovXG4gIF9nZXRDYW1lcmFDb21wb25lbnRTSURBdChpbmRleDogSW5kZXgpIHtcbiAgICBpZiAoaW5kZXggPT09IDApIHtcbiAgICAgIHJldHVybiB0aGlzLl9fbGVmdENhbWVyYUVudGl0eS5nZXRDYW1lcmEoKS5jb21wb25lbnRTSUQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fcmlnaHRDYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkuY29tcG9uZW50U0lEO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhbWVyYSBjb21wb25lbnQgZm9yIHRoZSBzcGVjaWZpZWQgZXllLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICogQHBhcmFtIGluZGV4IC0gRXllIGluZGV4ICgwOiBsZWZ0LCAxOiByaWdodCkuXG4gICAqIEByZXR1cm5zIFRoZSBDYW1lcmFDb21wb25lbnQgZm9yIHRoZSBzcGVjaWZpZWQgZXllLlxuICAgKi9cbiAgX2dldENhbWVyYUNvbXBvbmVudEF0KGluZGV4OiBJbmRleCkge1xuICAgIGlmIChpbmRleCA9PT0gMCkge1xuICAgICAgcmV0dXJuIHRoaXMuX19sZWZ0Q2FtZXJhRW50aXR5LmdldENhbWVyYSgpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3JpZ2h0Q2FtZXJhRW50aXR5LmdldENhbWVyYSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIHByZS1yZW5kZXJpbmcgdXBkYXRlcyBmb3IgV2ViWFIuXG4gICAqIFVwZGF0ZXMgdmlldyBtYXRyaWNlcywgaW5wdXQgc291cmNlcywgYW5kIGdhbWVwYWQgc3RhdGVzLlxuICAgKiBDYWxsZWQgb25jZSBwZXIgZnJhbWUgYmVmb3JlIHJlbmRlcmluZyBiZWdpbnMuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKiBAcGFyYW0gdGltZSAtIEN1cnJlbnQgdGltZSBpbiBtaWxsaXNlY29uZHMuXG4gICAqIEBwYXJhbSB4ckZyYW1lIC0gVGhlIFhSRnJhbWUgb2JqZWN0IGZvciB0aGlzIHJlbmRlcmluZyBmcmFtZS5cbiAgICovXG4gIF9wcmVSZW5kZXIodGltZTogbnVtYmVyLCB4ckZyYW1lOiBYUkZyYW1lKSB7XG4gICAgaWYgKHRoaXMuaXNXZWJYUk1vZGUgJiYgdGhpcy5fX3JlcXVlc3RlZFRvRW50ZXJXZWJYUiAmJiB4ckZyYW1lICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX191cGRhdGVWaWV3KHhyRnJhbWUpO1xuICAgICAgdGhpcy5fX3VwZGF0ZUlucHV0U291cmNlcyh4ckZyYW1lKTtcbiAgICAgIHVwZGF0ZUdhbWVQYWQodGltZSwgeHJGcmFtZSwge1xuICAgICAgICB2aWV3ZXJUcmFuc2xhdGU6IHRoaXMuX192aWV3ZXJUcmFuc2xhdGUsXG4gICAgICAgIHZpZXdlclNjYWxlOiB0aGlzLl9fdmlld2VyU2NhbGUsXG4gICAgICAgIHZpZXdlck9yaWVudGF0aW9uOiB0aGlzLl9fdmlld2VyT3JpZW50YXRpb24sXG4gICAgICAgIHZpZXdlckF6aW11dGhBbmdsZTogdGhpcy5fX3ZpZXdlckF6aW11dGhBbmdsZSxcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNldHMgYWxsIHZpZXdlciB0cmFuc2Zvcm1hdGlvbiBwYXJhbWV0ZXJzIHRvIHRoZWlyIGRlZmF1bHQgdmFsdWVzLlxuICAgKiBVc2VmdWwgZm9yIHJlc2V0dGluZyB1c2VyIHBvc2l0aW9uIGFuZCBvcmllbnRhdGlvbiB0byBvcmlnaW4uXG4gICAqL1xuICByZXNldFZpZXdlclRyYW5zZm9ybSgpIHtcbiAgICB0aGlzLl9fdmlld2VyVHJhbnNsYXRlID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICAgIHRoaXMuX192aWV3ZXJBemltdXRoQW5nbGUgPSBNdXRhYmxlU2NhbGFyLnplcm8oKTtcbiAgICB0aGlzLl9fdmlld2VyT3JpZW50YXRpb24gPSBNdXRhYmxlUXVhdGVybmlvbi5pZGVudGl0eSgpO1xuICAgIHRoaXMuX192aWV3ZXJTY2FsZSA9IE11dGFibGVWZWN0b3IzLm9uZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIHBvc3QtcmVuZGVyaW5nIGNsZWFudXAgZm9yIFdlYlhSLlxuICAgKiBDYWxsZWQgb25jZSBwZXIgZnJhbWUgYWZ0ZXIgcmVuZGVyaW5nIGlzIGNvbXBsZXRlLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9wb3N0UmVuZGVyKCkge1xuICAgIC8vIE5vdGhpbmcgdG8gZG86IHRoZSBtdWx0aXZpZXcgcmVuZGVyIHRhcmdldHMgYXJlIGJsaXR0ZWQgYnkgdGhlIHJlbmRlciBwaXBlbGluZS5cbiAgfVxuXG4gIC8vLyBQcml2YXRlIE1ldGhvZHNcblxuICAvKipcbiAgICogSGFuZGxlcyBjaGFuZ2VzIGluIFhSIGlucHV0IHNvdXJjZXMgKGNvbnRyb2xsZXJzKS5cbiAgICogQ3JlYXRlcyBtb3Rpb24gY29udHJvbGxlciBlbnRpdGllcyBmb3IgbmV3bHkgYWRkZWQgaW5wdXQgc291cmNlcy5cbiAgICpcbiAgICogQHByaXZhdGVcbiAgICogQHBhcmFtIGV2ZW50IC0gWFJJbnB1dFNvdXJjZUNoYW5nZUV2ZW50IGNvbnRhaW5pbmcgYWRkZWQvcmVtb3ZlZCBpbnB1dCBzb3VyY2VzLlxuICAgKiBAcGFyYW0gcmVzb2x2ZSAtIFByb21pc2UgcmVzb2x2ZSBmdW5jdGlvbiB0byByZXR1cm4gY29udHJvbGxlciBlbnRpdGllcy5cbiAgICogQHBhcmFtIHByb2ZpbGVQcmlvcml0aWVzIC0gQXJyYXkgb2YgY29udHJvbGxlciBwcm9maWxlIG5hbWVzIGluIHByaW9yaXR5IG9yZGVyLlxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBfX29uSW5wdXRTb3VyY2VzQ2hhbmdlKFxuICAgIGV2ZW50OiBYUklucHV0U291cmNlc0NoYW5nZUV2ZW50LFxuICAgIHJlc29sdmU6IChlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSkgPT4gdm9pZCxcbiAgICBwcm9maWxlUHJpb3JpdGllczogc3RyaW5nW11cbiAgKSB7XG4gICAgdGhpcy5fX3hySW5wdXRTb3VyY2VzLmxlbmd0aCA9IDA7XG4gICAgZm9yIChjb25zdCB4cklucHV0U291cmNlIG9mIGV2ZW50LmFkZGVkKSB7XG4gICAgICB0aGlzLl9feHJJbnB1dFNvdXJjZXMucHVzaCh4cklucHV0U291cmNlKTtcbiAgICAgIGNvbnN0IGNvbnRyb2xsZXIgPSBhd2FpdCBjcmVhdGVNb3Rpb25Db250cm9sbGVyKFxuICAgICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgICB4cklucHV0U291cmNlLFxuICAgICAgICB0aGlzLl9fYmFzZVBhdGggYXMgc3RyaW5nLFxuICAgICAgICBwcm9maWxlUHJpb3JpdGllc1xuICAgICAgKTtcbiAgICAgIGlmIChJcy5leGlzdChjb250cm9sbGVyKSkge1xuICAgICAgICB0aGlzLl9fY29udHJvbGxlckVudGl0aWVzLnB1c2goY29udHJvbGxlcik7XG4gICAgICAgIHRoaXMuX192aWV3ZXJFbnRpdHkuZ2V0U2NlbmVHcmFwaCgpIS5hZGRDaGlsZChjb250cm9sbGVyLmdldFNjZW5lR3JhcGgoKSEpO1xuICAgICAgfVxuICAgIH1cbiAgICByZXNvbHZlKHRoaXMuX19jb250cm9sbGVyRW50aXRpZXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgY2FtZXJhIGluZm9ybWF0aW9uIGZyb20gWFIgdmlld2VyIHBvc2UgZGF0YS5cbiAgICogQ2FsY3VsYXRlcyBhbmQgYXBwbGllcyB0cmFuc2Zvcm1hdGlvbnMgZm9yIGxlZnQgYW5kIHJpZ2h0IGV5ZSBjYW1lcmFzIGJhc2VkIG9uIFhSIHBvc2UuXG4gICAqXG4gICAqIEBwcml2YXRlXG4gICAqIEBwYXJhbSB4clZpZXdlclBvc2UgLSBUaGUgWFJWaWV3ZXJQb3NlIGNvbnRhaW5pbmcgdmlldyBhbmQgdHJhbnNmb3JtIGRhdGEuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0Q2FtZXJhSW5mb0Zyb21YUlZpZXdzKHhyVmlld2VyUG9zZTogWFJWaWV3ZXJQb3NlKSB7XG4gICAgaWYgKElzLm5vdC5leGlzdCh4clZpZXdlclBvc2UpKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKCd4clZpZXdlclBvc2Ugbm90IGV4aXN0Jyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHhyVmlld0xlZnQgPSB4clZpZXdlclBvc2Uudmlld3NbMF07XG4gICAgY29uc3QgeHJWaWV3UmlnaHQgPSB4clZpZXdlclBvc2Uudmlld3NbMV07XG4gICAgaWYgKElzLm5vdC5leGlzdCh4clZpZXdMZWZ0KSB8fCBJcy5ub3QuZXhpc3QoeHJWaWV3UmlnaHQpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgb3JpZW50YXRpb24gPSB4clZpZXdlclBvc2UudHJhbnNmb3JtLm9yaWVudGF0aW9uO1xuICAgIHRoaXMuX192aWV3ZXJPcmllbnRhdGlvbi54ID0gb3JpZW50YXRpb24ueDtcbiAgICB0aGlzLl9fdmlld2VyT3JpZW50YXRpb24ueSA9IG9yaWVudGF0aW9uLnk7XG4gICAgdGhpcy5fX3ZpZXdlck9yaWVudGF0aW9uLnogPSBvcmllbnRhdGlvbi56O1xuICAgIHRoaXMuX192aWV3ZXJPcmllbnRhdGlvbi53ID0gb3JpZW50YXRpb24udztcblxuICAgIGNvbnN0IGxtID0gTXV0YWJsZU1hdHJpeDQ0LmZyb21Db3B5RmxvYXQzMkFycmF5Q29sdW1uTWFqb3IoeHJWaWV3TGVmdD8udHJhbnNmb3JtLm1hdHJpeCBhcyBGbG9hdDMyQXJyYXkpO1xuICAgIGNvbnN0IHJtID0gTXV0YWJsZU1hdHJpeDQ0LmZyb21Db3B5RmxvYXQzMkFycmF5Q29sdW1uTWFqb3IoeHJWaWV3UmlnaHQ/LnRyYW5zZm9ybS5tYXRyaXggYXMgRmxvYXQzMkFycmF5KTtcblxuICAgIGNvbnN0IHJvdGF0ZU1hdExlZnQgPSBsbTtcbiAgICBjb25zdCByb3RhdGVNYXRSaWdodCA9IHJtO1xuXG4gICAgY29uc3Qgc2NhbGUgPSB0aGlzLl9fdmlld2VyU2NhbGUueDtcbiAgICBjb25zdCBwb3NMZWZ0ID0geHJWaWV3TGVmdC50cmFuc2Zvcm0ucG9zaXRpb247XG4gICAgY29uc3QgcG9zUmlnaHQgPSB4clZpZXdSaWdodC50cmFuc2Zvcm0ucG9zaXRpb247XG4gICAgY29uc3QgdHJhbnNsYXRlTGVmdFNjYWxlZCA9IE11dGFibGVWZWN0b3IzLmFkZCh0aGlzLl9fZGVmYXVsdFBvc2l0aW9uSW5Mb2NhbFNwYWNlTW9kZSwgdGhpcy5fX3ZpZXdlclRyYW5zbGF0ZSk7XG4gICAgY29uc3QgdHJhbnNsYXRlUmlnaHRTY2FsZWQgPSBNdXRhYmxlVmVjdG9yMy5hZGQodGhpcy5fX2RlZmF1bHRQb3NpdGlvbkluTG9jYWxTcGFjZU1vZGUsIHRoaXMuX192aWV3ZXJUcmFuc2xhdGUpO1xuICAgIGNvbnN0IHhyVmlld2VyUG9zTGVmdCA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbcG9zTGVmdC54LCBwb3NMZWZ0LnksIHBvc0xlZnQuel0pO1xuICAgIGNvbnN0IHhyVmlld2VyUG9zUmlnaHQgPSBWZWN0b3IzLmZyb21Db3B5QXJyYXkoW3Bvc1JpZ2h0LngsIHBvc1JpZ2h0LnksIHBvc1JpZ2h0LnpdKTtcbiAgICBjb25zdCB0cmFuc2xhdGVMZWZ0ID0gTXV0YWJsZVZlY3RvcjMuYWRkKHRoaXMuX19kZWZhdWx0UG9zaXRpb25JbkxvY2FsU3BhY2VNb2RlLCB0aGlzLl9fdmlld2VyVHJhbnNsYXRlKS5hZGQoXG4gICAgICB4clZpZXdlclBvc0xlZnRcbiAgICApO1xuICAgIGNvbnN0IHRyYW5zbGF0ZVJpZ2h0ID0gTXV0YWJsZVZlY3RvcjMuYWRkKHRoaXMuX19kZWZhdWx0UG9zaXRpb25JbkxvY2FsU3BhY2VNb2RlLCB0aGlzLl9fdmlld2VyVHJhbnNsYXRlKS5hZGQoXG4gICAgICB4clZpZXdlclBvc1JpZ2h0XG4gICAgKTtcbiAgICBjb25zdCB2aWV3ZXJUcmFuc2xhdGVTY2FsZWRYID0gKHRyYW5zbGF0ZUxlZnRTY2FsZWQueCArIHRyYW5zbGF0ZVJpZ2h0U2NhbGVkLngpIC8gMjtcbiAgICBjb25zdCB2aWV3ZXJUcmFuc2xhdGVTY2FsZWRaID0gKHRyYW5zbGF0ZUxlZnRTY2FsZWQueiArIHRyYW5zbGF0ZVJpZ2h0U2NhbGVkLnopIC8gMjtcbiAgICBjb25zdCB2aWV3ZXJUcmFuc2xhdGVYID0gKHRyYW5zbGF0ZUxlZnQueCArIHRyYW5zbGF0ZVJpZ2h0LngpIC8gMjtcbiAgICBjb25zdCB2aWV3ZXJUcmFuc2xhdGVaID0gKHRyYW5zbGF0ZUxlZnQueiArIHRyYW5zbGF0ZVJpZ2h0LnopIC8gMjtcbiAgICBjb25zdCB2aWV3ZXJUcmFuc2Zvcm0gPSB0aGlzLl9fdmlld2VyRW50aXR5LmdldFRyYW5zZm9ybSgpITtcbiAgICB2aWV3ZXJUcmFuc2Zvcm0ubG9jYWxQb3NpdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbdmlld2VyVHJhbnNsYXRlU2NhbGVkWCwgMCwgdmlld2VyVHJhbnNsYXRlU2NhbGVkWl0pO1xuICAgIHZpZXdlclRyYW5zZm9ybS5sb2NhbFNjYWxlID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFtzY2FsZSwgc2NhbGUsIHNjYWxlXSk7XG4gICAgdmlld2VyVHJhbnNmb3JtLmxvY2FsRXVsZXJBbmdsZXMgPSBWZWN0b3IzLmZyb21Db3B5QXJyYXkoWzAsIHRoaXMuX192aWV3ZXJBemltdXRoQW5nbGUueCwgMF0pO1xuXG4gICAgcm90YXRlTWF0TGVmdC50cmFuc2xhdGVZID0gdHJhbnNsYXRlTGVmdC55O1xuICAgIHJvdGF0ZU1hdExlZnQudHJhbnNsYXRlWCA9IHRyYW5zbGF0ZUxlZnQueCAtIHZpZXdlclRyYW5zbGF0ZVg7XG4gICAgcm90YXRlTWF0TGVmdC50cmFuc2xhdGVaID0gdHJhbnNsYXRlTGVmdC56IC0gdmlld2VyVHJhbnNsYXRlWjtcbiAgICByb3RhdGVNYXRMZWZ0LnRyYW5zbGF0ZVkgKz0geHJWaWV3ZXJQb3NMZWZ0Lnk7XG4gICAgcm90YXRlTWF0TGVmdC50cmFuc2xhdGVYICs9IHhyVmlld2VyUG9zTGVmdC54O1xuICAgIHJvdGF0ZU1hdExlZnQudHJhbnNsYXRlWiArPSB4clZpZXdlclBvc0xlZnQuejtcbiAgICByb3RhdGVNYXRSaWdodC50cmFuc2xhdGVZID0gdHJhbnNsYXRlUmlnaHQueTtcbiAgICByb3RhdGVNYXRSaWdodC50cmFuc2xhdGVYID0gdHJhbnNsYXRlUmlnaHQueCAtIHZpZXdlclRyYW5zbGF0ZVg7XG4gICAgcm90YXRlTWF0UmlnaHQudHJhbnNsYXRlWiA9IHRyYW5zbGF0ZVJpZ2h0LnogLSB2aWV3ZXJUcmFuc2xhdGVaO1xuICAgIHJvdGF0ZU1hdFJpZ2h0LnRyYW5zbGF0ZVkgKz0geHJWaWV3ZXJQb3NSaWdodC55O1xuICAgIHJvdGF0ZU1hdFJpZ2h0LnRyYW5zbGF0ZVggKz0geHJWaWV3ZXJQb3NSaWdodC54O1xuICAgIHJvdGF0ZU1hdFJpZ2h0LnRyYW5zbGF0ZVogKz0geHJWaWV3ZXJQb3NSaWdodC56O1xuXG4gICAgdGhpcy5fX2xlZnRDYW1lcmFFbnRpdHkuZ2V0VHJhbnNmb3JtKCkhLmxvY2FsTWF0cml4ID0gcm90YXRlTWF0TGVmdDtcbiAgICB0aGlzLl9fcmlnaHRDYW1lcmFFbnRpdHkuZ2V0VHJhbnNmb3JtKCkhLmxvY2FsTWF0cml4ID0gcm90YXRlTWF0UmlnaHQ7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCB0aGUgV2ViR0wgbGF5ZXIgZm9yIFhSIHJlbmRlcmluZy5cbiAgICogTWFrZXMgdGhlIFdlYkdMIGNvbnRleHQgWFItY29tcGF0aWJsZSBhbmQgY29uZmlndXJlcyB0aGUgWFIgc2Vzc2lvbidzIGJhc2UgbGF5ZXIuXG4gICAqXG4gICAqIEBwcml2YXRlXG4gICAqIEBwYXJhbSB4clNlc3Npb24gLSBUaGUgWFJTZXNzaW9uIHRvIGNvbmZpZ3VyZS5cbiAgICogQHBhcmFtIGNhbGxiYWNrT25YclNlc3Npb25TdGFydCAtIENhbGxiYWNrIHRvIGV4ZWN1dGUgd2hlbiBzZXR1cCBpcyBjb21wbGV0ZS5cbiAgICovXG4gIHByaXZhdGUgYXN5bmMgX19zZXR1cFdlYkdMTGF5ZXIoeHJTZXNzaW9uOiBYUlNlc3Npb24sIGNhbGxiYWNrT25YclNlc3Npb25TdGFydDogKCkgPT4gdm9pZCkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdz8uZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICBpZiAoZ2wgIT0gbnVsbCkge1xuICAgICAgLy8gTWFrZSBzdXJlIHRoZSBjYW52YXMgY29udGV4dCB3ZSB3YW50IHRvIHVzZSBpcyBjb21wYXRpYmxlIHdpdGggdGhlIGN1cnJlbnQgeHIgZGV2aWNlLlxuICAgICAgYXdhaXQgKGdsIGFzIGFueSkubWFrZVhSQ29tcGF0aWJsZSgpO1xuICAgICAgLy8gVGhlIGNvbnRlbnQgdGhhdCB3aWxsIGJlIHNob3duIG9uIHRoZSBkZXZpY2UgaXMgZGVmaW5lZCBieSB0aGUgc2Vzc2lvbidzXG4gICAgICAvLyBiYXNlTGF5ZXIuXG5cbiAgICAgIGlmICh0eXBlb2Ygd2luZG93ID09PSAndW5kZWZpbmVkJykge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoJ1RoaXMgbWV0aG9kIHdvcmtzIGluIEJyb3dzZXIgZW52aXJvbm1lbnQnKTtcbiAgICAgIH1cblxuICAgICAgdGhpcy5fX3dlYmdsTGF5ZXIgPSBuZXcgd2luZG93LlhSV2ViR0xMYXllcih4clNlc3Npb24sIGdsKSBhcyBYUldlYkdMTGF5ZXI7XG4gICAgICBjb25zdCB3ZWJnbExheWVyID0gdGhpcy5fX3dlYmdsTGF5ZXI7XG4gICAgICB4clNlc3Npb24udXBkYXRlUmVuZGVyU3RhdGUoe1xuICAgICAgICBiYXNlTGF5ZXI6IHdlYmdsTGF5ZXIsXG4gICAgICAgIGRlcHRoTmVhcjogMC4wMSxcbiAgICAgICAgZGVwdGhGYXI6IDEwMDAsXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIHRoaXMuX19jYW52YXNXaWR0aEZvclZSID0gd2ViZ2xMYXllci5mcmFtZWJ1ZmZlcldpZHRoO1xuICAgICAgdGhpcy5fX2NhbnZhc0hlaWdodEZvclZSID0gd2ViZ2xMYXllci5mcmFtZWJ1ZmZlckhlaWdodDtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8odGhpcy5fX2NhbnZhc1dpZHRoRm9yVlIudG9TdHJpbmcoKSk7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5pbmZvKHRoaXMuX19jYW52YXNIZWlnaHRGb3JWUi50b1N0cmluZygpKTtcblxuICAgICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX21ha2VTaGFkZXJJbnZhbGlkYXRlVG9BbGxNYXRlcmlhbHMoKTtcblxuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkucmVzaXplQ2FudmFzKHRoaXMuX19jYW52YXNXaWR0aEZvclZSLCB0aGlzLl9fY2FudmFzSGVpZ2h0Rm9yVlIpO1xuICAgICAgdGhpcy5fX3NldFdlYlhSTW9kZSh0cnVlKTtcbiAgICAgIGNhbGxiYWNrT25YclNlc3Npb25TdGFydCgpO1xuICAgIH0gZWxzZSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignV2ViR0wgY29udGV4dCBpcyBub3QgcmVhZHkgZm9yIFdlYlhSLicpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgX19zZXR1cFdlYkdQVUxheWVyKFxuICAgIHhyU2Vzc2lvbjogWFJTZXNzaW9uLFxuICAgIHByb2plY3Rpb25MYXllcjogWFJMYXllcixcbiAgICBjYWxsYmFja09uWHJTZXNzaW9uU3RhcnQ6ICgpID0+IHZvaWRcbiAgKSB7XG4gICAgeHJTZXNzaW9uLnVwZGF0ZVJlbmRlclN0YXRlKHsgbGF5ZXJzOiBbcHJvamVjdGlvbkxheWVyXSB9KTtcblxuICAgIGNvbnN0IHdlYmdwdVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHdlYmdwdURldmljZVdyYXBwZXIgPSB3ZWJncHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR3B1RGV2aWNlV3JhcHBlcigpO1xuICAgIGNvbnN0IGNhbnZhcyA9IHdlYmdwdURldmljZVdyYXBwZXIuY2FudmFzO1xuICAgIGNvbnN0IHByb2plY3Rpb25MYXllclR5cGVkID0gcHJvamVjdGlvbkxheWVyIGFzIFhSUHJvamVjdGlvbkxheWVyO1xuXG4gICAgbGV0IHJlc29sdmVkV2lkdGggPSBwcm9qZWN0aW9uTGF5ZXJUeXBlZD8udGV4dHVyZVdpZHRoID8/IDA7XG4gICAgbGV0IHJlc29sdmVkSGVpZ2h0ID0gcHJvamVjdGlvbkxheWVyVHlwZWQ/LnRleHR1cmVIZWlnaHQgPz8gMDtcblxuICAgIGlmIChyZXNvbHZlZFdpZHRoIDw9IDAgfHwgcmVzb2x2ZWRIZWlnaHQgPD0gMCkge1xuICAgICAgY29uc3QgW2N1cnJlbnRXaWR0aCwgY3VycmVudEhlaWdodF0gPSB0aGlzLl9fZW5naW5lLmdldENhbnZhc1NpemUoKTtcbiAgICAgIHJlc29sdmVkV2lkdGggPSBjdXJyZW50V2lkdGg7XG4gICAgICByZXNvbHZlZEhlaWdodCA9IGN1cnJlbnRIZWlnaHQ7XG4gICAgfVxuXG4gICAgaWYgKHJlc29sdmVkV2lkdGggPD0gMCB8fCByZXNvbHZlZEhlaWdodCA8PSAwKSB7XG4gICAgICByZXNvbHZlZFdpZHRoID0gY2FudmFzLndpZHRoO1xuICAgICAgcmVzb2x2ZWRIZWlnaHQgPSBjYW52YXMuaGVpZ2h0O1xuICAgIH1cblxuICAgIGlmIChyZXNvbHZlZFdpZHRoID4gMCAmJiByZXNvbHZlZEhlaWdodCA+IDApIHtcbiAgICAgIHRoaXMuX19jYW52YXNXaWR0aEZvclZSID0gcmVzb2x2ZWRXaWR0aDtcbiAgICAgIHRoaXMuX19jYW52YXNIZWlnaHRGb3JWUiA9IHJlc29sdmVkSGVpZ2h0O1xuICAgICAgd2ViZ3B1UmVzb3VyY2VSZXBvc2l0b3J5LnJlc2l6ZUNhbnZhcyhyZXNvbHZlZFdpZHRoLCByZXNvbHZlZEhlaWdodCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgICdVbmFibGUgdG8gcmVzb2x2ZSBYUiBjYW52YXMgc2l6ZSBkdXJpbmcgV2ViR1BVIGxheWVyIHNldHVwLiBEZWZlcnJpbmcgcmVzaXplIHVudGlsIGZpcnN0IGZyYW1lLidcbiAgICAgICk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX21ha2VTaGFkZXJJbnZhbGlkYXRlVG9BbGxNYXRlcmlhbHMoKTtcbiAgICB0aGlzLl9fc2V0V2ViWFJNb2RlKHRydWUpO1xuICAgIGNhbGxiYWNrT25YclNlc3Npb25TdGFydCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIHZpZXdlciBwb3NlIGZyb20gdGhlIGN1cnJlbnQgWFIgZnJhbWUuXG4gICAqIFJldHJpZXZlcyB0aGUgY3VycmVudCB2aWV3ZXIgcG9zZSBhbmQgdXBkYXRlcyBjYW1lcmEgdHJhbnNmb3JtYXRpb25zLlxuICAgKlxuICAgKiBAcHJpdmF0ZVxuICAgKiBAcGFyYW0geHJGcmFtZSAtIFRoZSBjdXJyZW50IFhSRnJhbWUgY29udGFpbmluZyBwb3NlIGRhdGEuXG4gICAqL1xuICBwcml2YXRlIF9fdXBkYXRlVmlldyh4ckZyYW1lOiBYUkZyYW1lKSB7XG4gICAgdGhpcy5fX3hyVmlld2VyUG9zZSA9IHhyRnJhbWUuZ2V0Vmlld2VyUG9zZSh0aGlzLl9feHJSZWZlcmVuY2VTcGFjZSEpO1xuICAgIHRoaXMuX19zZXRDYW1lcmFJbmZvRnJvbVhSVmlld3ModGhpcy5fX3hyVmlld2VyUG9zZSEpO1xuICAgIGNvbnN0IGlzV2ViR1BVID0gdGhpcy5fX2VuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFU7XG4gICAgaWYgKGlzV2ViR1BVKSB7XG4gICAgICBjb25zdCB2aWV3ID0gdGhpcy5fX3hyVmlld2VyUG9zZSEudmlld3NbMF07XG4gICAgICBjb25zdCBzdWJJbWFnZSA9IHRoaXMuX194ckdwdUJpbmRpbmchLmdldFZpZXdTdWJJbWFnZSh0aGlzLl9feHJQcm9qZWN0aW9uTGF5ZXJXZWJHUFUhLCB2aWV3KTtcbiAgICAgIGNvbnN0IHZwID0gc3ViSW1hZ2Uudmlld3BvcnQ7XG4gICAgICBjb25zdCByZXNvbHZlZFdpZHRoID0gc3ViSW1hZ2UudGV4dHVyZVdpZHRoID8/IHZwPy53aWR0aCA/PyAwO1xuICAgICAgY29uc3QgcmVzb2x2ZWRIZWlnaHQgPSBzdWJJbWFnZS50ZXh0dXJlSGVpZ2h0ID8/IHZwPy5oZWlnaHQgPz8gMDtcbiAgICAgIGlmIChyZXNvbHZlZFdpZHRoID4gMCAmJiByZXNvbHZlZEhlaWdodCA+IDApIHtcbiAgICAgICAgdGhpcy5fX2NhbnZhc1dpZHRoRm9yVlIgPSByZXNvbHZlZFdpZHRoO1xuICAgICAgICB0aGlzLl9fY2FudmFzSGVpZ2h0Rm9yVlIgPSByZXNvbHZlZEhlaWdodDtcbiAgICAgICAgY29uc3Qgd2ViZ3B1UmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgICAgIHdlYmdwdVJlc291cmNlUmVwb3NpdG9yeS5yZXNpemVDYW52YXModGhpcy5fX2NhbnZhc1dpZHRoRm9yVlIsIHRoaXMuX19jYW52YXNIZWlnaHRGb3JWUik7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKCdYUldlYkdQVSBzdWJJbWFnZSByZXR1cm5lZCB6ZXJvLXNpemVkIGV4dGVudC4gU2tpcHBpbmcgY2FudmFzIHJlc2l6ZSBmb3IgdGhpcyBmcmFtZS4nKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUueHJQb3NlV2ViR1BVID0gdGhpcy5fX3hyVmlld2VyUG9zZTtcbiAgICAgIHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUueHJHcHVCaW5kaW5nID0gdGhpcy5fX3hyR3B1QmluZGluZztcbiAgICAgIHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUueHJQcm9qZWN0aW9uTGF5ZXJXZWJHUFUgPSB0aGlzLl9feHJQcm9qZWN0aW9uTGF5ZXJXZWJHUFU7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIHRyYW5zZm9ybXMgYW5kIHN0YXRlcyBvZiBYUiBpbnB1dCBzb3VyY2VzIChjb250cm9sbGVycykuXG4gICAqIEFwcGxpZXMgWFIgcG9zZSBkYXRhIHRvIGNvbnRyb2xsZXIgZW50aXRpZXMgYW5kIHVwZGF0ZXMgdGhlaXIgdmlzdWFsIG1vZGVscy5cbiAgICpcbiAgICogQHByaXZhdGVcbiAgICogQHBhcmFtIHhyRnJhbWUgLSBUaGUgY3VycmVudCBYUkZyYW1lIGNvbnRhaW5pbmcgaW5wdXQgc291cmNlIHBvc2UgZGF0YS5cbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVJbnB1dFNvdXJjZXMoeHJGcmFtZTogWFJGcmFtZSkge1xuICAgIHRoaXMuX194cklucHV0U291cmNlcy5mb3JFYWNoKChpbnB1dCwgaSkgPT4ge1xuICAgICAgaWYgKElzLmV4aXN0KGlucHV0LmdyaXBTcGFjZSkpIHtcbiAgICAgICAgY29uc3QgeHJQb3NlID0geHJGcmFtZS5nZXRQb3NlKGlucHV0LmdyaXBTcGFjZSwgdGhpcy5fX3hyUmVmZXJlbmNlU3BhY2UhKTtcbiAgICAgICAgaWYgKElzLmV4aXN0KHhyUG9zZSkpIHtcbiAgICAgICAgICBjb25zdCBoYW5kID0gdGhpcy5fX2NvbnRyb2xsZXJFbnRpdGllc1tpXTtcbiAgICAgICAgICBpZiAoSXMuZXhpc3QoaGFuZCkpIHtcbiAgICAgICAgICAgIC8vIHVwZGF0ZSB0aGUgdHJhbnNmb3JtIG9mIHRoZSBjb250cm9sbGVyIGl0c2VsZlxuICAgICAgICAgICAgY29uc3QgaGFuZFdvcmxkTWF0cml4ID0gTXV0YWJsZU1hdHJpeDQ0LmZyb21Db3B5RmxvYXQzMkFycmF5Q29sdW1uTWFqb3IoeHJQb3NlLnRyYW5zZm9ybS5tYXRyaXgpO1xuICAgICAgICAgICAgY29uc3Qgcm90YXRlTWF0ID0gTXV0YWJsZU1hdHJpeDQ0LmZyb21Db3B5TWF0cml4NDQoaGFuZFdvcmxkTWF0cml4KTtcbiAgICAgICAgICAgIHJvdGF0ZU1hdC50cmFuc2xhdGVZICs9IHRoaXMuX19kZWZhdWx0UG9zaXRpb25JbkxvY2FsU3BhY2VNb2RlLnk7XG4gICAgICAgICAgICByb3RhdGVNYXQudHJhbnNsYXRlWSArPSB0aGlzLl9fdmlld2VyVHJhbnNsYXRlLnk7XG4gICAgICAgICAgICBoYW5kLmdldFRyYW5zZm9ybSgpIS5sb2NhbE1hdHJpeCA9IHJvdGF0ZU1hdDtcblxuICAgICAgICAgICAgLy8gdXBkYXRlIHRoZSBjb21wb25lbnRzIChidXR0b25zLCBldGMuLi4pIG9mIHRoZSBjb250cm9sbGVyXG4gICAgICAgICAgICBjb25zdCBtb3Rpb25Db250cm9sbGVyID0gZ2V0TW90aW9uQ29udHJvbGxlcihpbnB1dCk7XG4gICAgICAgICAgICBpZiAoSXMuZXhpc3QobW90aW9uQ29udHJvbGxlcikpIHtcbiAgICAgICAgICAgICAgdXBkYXRlTW90aW9uQ29udHJvbGxlck1vZGVsKGhhbmQsIG1vdGlvbkNvbnRyb2xsZXIpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybignbW90aW9uQ29udHJvbGxlciBub3QgZm91bmQnKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9KTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBLFNBQVMsMEJBQTBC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UyxHQUFHO0FBQzdCLGNBQU0sU0FBUyxRQUFRLFFBQVEsTUFBTSxXQUFXLEtBQUtlLEVBQW1CO0FBQ3hFLFlBQUksR0FBRyxNQUFNLE1BQU0sR0FBRztBQUNwQixnQkFBTSxPQUFPLEtBQUtoQixHQUFxQixDQUFDO0FBQ3hDLGNBQUksR0FBRyxNQUFNLElBQUksR0FBRztBQUVsQixrQkFBTSxrQkFBa0IsZ0JBQWdCLGdDQUFnQyxPQUFPLFVBQVUsTUFBTTtBQUMvRixrQkFBTSxZQUFZLGdCQUFnQixpQkFBaUIsZUFBZTtBQUNsRSxzQkFBVSxjQUFjLEtBQUtILEdBQWtDO0FBQy9ELHNCQUFVLGNBQWMsS0FBS0ssR0FBa0I7QUFDL0MsaUJBQUssYUFBYSxFQUFHLGNBQWM7QUFHbkMsa0JBQU0sbUJBQW1CLG9CQUFvQixLQUFLO0FBQ2xELGdCQUFJLEdBQUcsTUFBTSxnQkFBZ0IsR0FBRztBQUM5QiwwQ0FBNEIsTUFBTSxnQkFBZ0I7QUFBQSxZQUNwRCxPQUFPO0FBQ0wscUJBQU8sUUFBUSxLQUFLLDRCQUE0QjtBQUFBLFlBQ2xEO0FBQUEsVUFDRjtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRixDQUFDO0FBQUEsRUFDSDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2lzV2ViWFJNb2RlIiwgIl9fc3BhY2VUeXBlIiwgIl9fcmVxdWVzdGVkVG9FbnRlcldlYlhSIiwgIl9faXNSZWFkeUZvcldlYlhSIiwgIl9fZGVmYXVsdFBvc2l0aW9uSW5Mb2NhbFNwYWNlTW9kZSIsICJfX2NhbnZhc1dpZHRoRm9yVlIiLCAiX19jYW52YXNIZWlnaHRGb3JWUiIsICJfX2NvbnRyb2xsZXJFbnRpdGllcyIsICJfX3hySW5wdXRTb3VyY2VzIiwgIl9fdmlld2VyVHJhbnNsYXRlIiwgIl9fdmlld2VyQXppbXV0aEFuZ2xlIiwgIl9fdmlld2VyT3JpZW50YXRpb24iLCAiX192aWV3ZXJTY2FsZSIsICJfX2VuZ2luZSIsICJfX3ZpZXdlckVudGl0eSIsICJfX2xlZnRDYW1lcmFFbnRpdHkiLCAiX19yaWdodENhbWVyYUVudGl0eSIsICJfX2Jhc2VQYXRoIiwgIl9fZ2x3IiwgIl9fZ2wiLCAiX194clNlc3Npb24iLCAiX193ZWJnbExheWVyIiwgIl9feHJWaWV3ZXJQb3NlIiwgIl9feHJSZWZlcmVuY2VTcGFjZSIsICJfX3NldFdlYlhSTW9kZSIsICJfX29uSW5wdXRTb3VyY2VzQ2hhbmdlIiwgIl9feHJHcHVCaW5kaW5nIiwgIl9feHJQcm9qZWN0aW9uTGF5ZXJXZWJHUFUiLCAiX19zZXR1cFdlYkdQVUxheWVyIiwgIl9fc2V0dXBXZWJHTExheWVyIiwgIl9fdXBkYXRlVmlldyIsICJfX3VwZGF0ZUlucHV0U291cmNlcyIsICJfX3NldENhbWVyYUluZm9Gcm9tWFJWaWV3cyJdCn0K
