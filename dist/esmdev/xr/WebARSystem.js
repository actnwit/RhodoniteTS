// src/xr/WebARSystem.ts
import { createCameraEntity } from "../foundation/components/Camera/createCameraEntity.js";
import { MutableMatrix44 } from "../foundation/math/MutableMatrix44.js";
import { MutableQuaternion } from "../foundation/math/MutableQuaternion.js";
import { MutableScalar } from "../foundation/math/MutableScalar.js";
import { MutableVector3 } from "../foundation/math/MutableVector3.js";
import { Vector3 } from "../foundation/math/Vector3.js";
import { Is } from "../foundation/misc/Is.js";
import { Logger } from "../foundation/misc/Logger.js";
import { None, Some } from "../foundation/misc/Option.js";
import { ModuleManager } from "../foundation/system/ModuleManager.js";
var defaultUserPositionInVR = Vector3.fromCopyArray([0, 1.1, 0]);
var WebARSystem = class _WebARSystem {
  /**
   * Creates a new WebARSystem instance.
   * Initializes the camera entity with default settings for WebAR operations.
   *
   * @private Use getInstance() to get the singleton instance instead.
   */
  constructor(engine) {
    this.QL = new None();
    this.GL = false;
    this.FL = new None();
    this.NL = new None();
    this.RL = "local";
    this.OL = false;
    this.HL = false;
    this.IL = new None();
    this.PL = new None();
    this.JL = defaultUserPositionInVR;
    this.KL = 0;
    this.LL = 0;
    this.SL = MutableVector3.zero();
    this.TL = MutableScalar.zero();
    this.ML = MutableQuaternion.identity();
    this.UL = MutableVector3.one();
    this.c = engine;
    this._cameraEntity = createCameraEntity(engine, false);
    this._cameraEntity.tryToSetUniqueName("WebAR Viewer", true);
    this._cameraEntity.tryToSetTag({
      tag: "type",
      value: "background-assets"
    });
  }
  /**
   * Gets the singleton instance of WebARSystem.
   * Creates a new instance if one doesn't exist.
   *
   * @returns The singleton WebARSystem instance
   */
  static init(engine) {
    return new _WebARSystem(engine);
  }
  /**
   * Prepares the system for WebAR by checking device support and setting up the UI.
   * This method must be called before entering WebAR mode.
   *
   * @param requestButtonDom - The HTML element to use as the AR entry button.
   *                          If null, a default button will be created.
   * @returns Promise that resolves to an empty array on success
   * @throws Error if not in browser environment, WebGL context is not ready, or WebAR is not supported
   *
   * @example
   * ```typescript
   * const button = document.getElementById('ar-button');
   * await arSystem.readyForWebAR(button);
   * ```
   */
  async readyForWebAR(requestButtonDom) {
    if (typeof window === "undefined") {
      throw new Error("This method works in Browser environment");
    }
    await ModuleManager.getInstance().loadModule("xr");
    const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null) {
      throw new Error("WebGL Context is not ready yet.");
    }
    this.QL = new Some(glw);
    const supported = await navigator.xr.isSessionSupported("immersive-ar");
    if (supported) {
      Logger.default.info("WebAR is supported.");
      if (requestButtonDom) {
        requestButtonDom.style.display = "block";
      } else {
        const paragraph = document.createElement("p");
        const anchor = document.createElement("a");
        anchor.setAttribute("id", "enter-ar");
        const enterVr = document.createTextNode("Enter AR");
        anchor.appendChild(enterVr);
        paragraph.appendChild(anchor);
        const canvas = glw.canvas;
        canvas.parentNode.insertBefore(paragraph, canvas);
        window.addEventListener("click", this.enterWebAR.bind(this));
      }
      this.GL = true;
    } else {
      throw new Error("WebAR is not supported in this environment.");
    }
    return [];
  }
  /**
   * Enters WebAR mode by creating an XR session and setting up the AR environment.
   * This method handles session initialization, reference space setup, and render loop management.
   *
   * @param params - Configuration object for AR session
   * @param params.initialUserPosition - Initial position of the user in world space coordinates
   * @param params.callbackOnXrSessionStart - Callback function executed when AR session starts
   * @param params.callbackOnXrSessionEnd - Callback function executed when AR session ends
   * @returns Promise that resolves when AR session is successfully started
   * @throws Error if WebGL context or WebAR readiness is not satisfied
   *
   * @example
   * ```typescript
   * await arSystem.enterWebAR({
   *   initialUserPosition: Vector3.fromCopyArray([0, 0, 0]),
   *   callbackOnXrSessionStart: () => console.log('AR session started'),
   *   callbackOnXrSessionEnd: () => console.log('AR session ended')
   * });
   * ```
   */
  async enterWebAR({
    initialUserPosition,
    callbackOnXrSessionStart = () => {
    },
    callbackOnXrSessionEnd = () => {
    }
  }) {
    const webglResourceRepository = this.c.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    if (glw != null && this.GL) {
      const session = await navigator.xr.requestSession("immersive-vr");
      this.FL = new Some(session);
      session.addEventListener("end", () => {
        glw.pD.bindFramebuffer(glw.pD.FRAMEBUFFER, null);
        this.FL = new None();
        this.NL = new None();
        this.IL = new None();
        this.PL = new None();
        this.RL = "local";
        this.GL = false;
        this.HL = false;
        this.OL = false;
        this.JL = defaultUserPositionInVR;
        Logger.default.info("XRSession ends.");
        this._cameraEntity.engine.stopRenderLoop();
        this._cameraEntity.engine.restartRenderLoop();
        callbackOnXrSessionEnd();
      });
      const referenceSpace = await session.requestReferenceSpace("local");
      this.RL = "local";
      this.JL = initialUserPosition != null ? initialUserPosition : defaultUserPositionInVR;
      this.PL = new Some(referenceSpace);
      this._cameraEntity.engine.stopRenderLoop();
      await this.VL(session, callbackOnXrSessionStart);
      this.HL = true;
      this._cameraEntity.engine.restartRenderLoop();
      Logger.default.warn("End of enterWebXR.");
      return;
    }
    Logger.default.error("WebGL context or WebXRSession is not ready yet.");
    return;
  }
  /**
   * Sets up the WebGL layer for the XR session.
   * Configures the rendering context, creates the XR WebGL layer, and updates render state.
   *
   * @private
   * @param xrSession - The active XR session
   * @param callbackOnXrSessionStart - Callback to execute when setup is complete
   * @throws Error if not in browser environment or WebGL context is not ready
   */
  async VL(xrSession, callbackOnXrSessionStart) {
    const gl = this.QL.unwrapForce().getRawContext();
    if (gl != null) {
      await gl.makeXRCompatible();
      if (typeof window === "undefined") {
        throw new Error("This method works in Browser Environment");
      }
      this.NL = new Some(window.XRWebGLLayer(xrSession, gl));
      const webglLayer = this.NL.unwrapForce();
      xrSession.updateRenderState({
        baseLayer: webglLayer,
        depthNear: 0.1,
        depthFar: 1e4
      });
      const webglResourceRepository = this.c.webglResourceRepository;
      this.KL = webglLayer.framebufferWidth;
      this.LL = webglLayer.framebufferHeight;
      Logger.default.info(this.KL.toString());
      Logger.default.info(this.LL.toString());
      webglResourceRepository.resizeCanvas(this.KL, this.LL);
      this.OL = true;
      callbackOnXrSessionStart();
    } else {
      Logger.default.error("WebGL context is not ready for WebXR.");
    }
  }
  /**
   * Exits WebAR mode by ending the current XR session.
   * This will trigger the session end event handlers and cleanup.
   *
   * @returns Promise that resolves when the session is successfully ended
   *
   * @example
   * ```typescript
   * await arSystem.exitWebAR();
   * ```
   */
  async exitWebAR() {
    if (this.FL.has()) {
      await this.FL.get().end();
    }
  }
  /// Getter Methods
  /**
   * Gets the canvas width configured for AR rendering.
   *
   * @returns The width of the AR canvas in pixels
   */
  getCanvasWidthForVr() {
    return this.KL;
  }
  /**
   * Gets the canvas height configured for AR rendering.
   *
   * @returns The height of the AR canvas in pixels
   */
  getCanvasHeightForVr() {
    return this.LL;
  }
  /**
   * Gets the current view matrix from the camera entity.
   *
   * @returns The current view matrix for rendering
   */
  get viewMatrix() {
    return this._cameraEntity.getCamera().viewMatrix;
  }
  /**
   * Updates the viewer pose and camera information from the XR frame.
   *
   * @private
   * @param xrFrame - The current XR frame containing pose information
   */
  WL(xrFrame) {
    this.IL = new Some(xrFrame.getViewerPose(this.PL.unwrapForce()));
    this.XL(this.IL.unwrapForce());
  }
  /**
   * Updates camera transform information based on XR viewer pose data.
   * Applies position, orientation, and scale transformations to the camera entity.
   *
   * @private
   * @param xrViewerPose - The XR viewer pose containing transform data
   */
  XL(xrViewerPose) {
    if (Is.not.exist(xrViewerPose)) {
      Logger.default.warn("xrViewerPose not exist");
      return;
    }
    const xrView = xrViewerPose.views[0];
    if (Is.not.exist(xrView)) {
      return;
    }
    const orientation = xrViewerPose.transform.orientation;
    this.ML.x = orientation.x;
    this.ML.y = orientation.y;
    this.ML.z = orientation.z;
    this.ML.w = orientation.w;
    const m = MutableMatrix44.fromCopyFloat32ArrayColumnMajor(xrView == null ? void 0 : xrView.transform.matrix);
    const rotateMat = m;
    const scale = this.UL.x;
    const pos = xrView.transform.position;
    const translateScaled = MutableVector3.add(this.JL, this.SL);
    const xrViewerPos = Vector3.fromCopyArray([pos.x, pos.y, pos.z]);
    const translate = MutableVector3.add(this.JL, this.SL).add(
      xrViewerPos
    );
    const viewerTranslateScaledX = translateScaled.x;
    const viewerTranslateScaledZ = translateScaled.z;
    const viewerTranslateX = translate.x;
    const viewerTranslateZ = translate.z;
    const viewerTransform = this._cameraEntity.getTransform();
    viewerTransform.localPosition = Vector3.fromCopyArray([viewerTranslateScaledX, 0, viewerTranslateScaledZ]);
    viewerTransform.localScale = Vector3.fromCopyArray([scale, scale, scale]);
    viewerTransform.localEulerAngles = Vector3.fromCopyArray([0, this.TL.x, 0]);
    rotateMat.translateY = translate.y;
    rotateMat.translateX = translate.x - viewerTranslateX;
    rotateMat.translateZ = translate.z - viewerTranslateZ;
    rotateMat.translateY += xrViewerPos.y;
    rotateMat.translateX += xrViewerPos.x;
    rotateMat.translateZ += xrViewerPos.z;
    this._cameraEntity.getTransform().localMatrix = rotateMat;
  }
  /**
   * Gets the current projection matrix from the XR view.
   *
   * @returns The projection matrix for the current AR view, or identity matrix if no view exists
   */
  get projectionMatrix() {
    const xrView = this.IL.unwrapForce().views[0];
    return MutableMatrix44.fromCopyFloat32ArrayColumnMajor(
      Is.exist(xrView) ? xrView.projectionMatrix : MutableMatrix44.identity()._v
    );
  }
  /**
   * Pre-render processing for AR frames.
   * Updates view information if in AR mode and frame data is available.
   *
   * @internal
   * @param time - The current time timestamp
   * @param xrFrame - The XR frame object containing pose and view data
   */
  _preRender(_time, xrFrame) {
    if (this.isWebARMode && this.HL && xrFrame != null) {
      this.WL(xrFrame);
    }
  }
  /**
   * Post-render processing for AR frames.
   * Handles framebuffer operations and state management after rendering.
   *
   * @internal
   */
  _postRender() {
    if (this.isWebARMode) {
    }
    if (this.requestedToEnterWebAR) {
    }
  }
  /**
   * Indicates whether the system is currently in WebAR mode.
   *
   * @returns True if currently in AR mode, false otherwise
   */
  get isWebARMode() {
    return this.OL;
  }
  /**
   * Indicates whether the system is ready for WebAR operations.
   *
   * @returns True if ready for AR, false otherwise
   */
  get isReadyForWebAR() {
    return this.GL;
  }
  /**
   * Indicates whether a request to enter WebAR has been made.
   *
   * @returns True if AR entry was requested, false otherwise
   */
  get requestedToEnterWebAR() {
    return this.HL;
  }
  /**
   * Gets the current AR session instance.
   *
   * @returns The active XR session or undefined if no session exists
   */
  get arSession() {
    return this.FL.unwrapOrUndefined();
  }
  /**
   * Gets the current framebuffer for AR rendering.
   *
   * @returns The framebuffer from the base layer, or undefined if not available
   */
  get framebuffer() {
    var _a, _b;
    return (_b = (_a = this.FL.unwrapOrUndefined()) == null ? void 0 : _a.renderState.baseLayer) == null ? void 0 : _b.framebuffer;
  }
};
export {
  WebARSystem
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3hyL1dlYkFSU3lzdGVtLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyIvKiBlc2xpbnQtZGlzYWJsZSBAdHlwZXNjcmlwdC1lc2xpbnQvbm8tZW1wdHktZnVuY3Rpb24gKi9cbmltcG9ydCB7IGNyZWF0ZUNhbWVyYUVudGl0eSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvY3JlYXRlQ2FtZXJhRW50aXR5JztcbmltcG9ydCB0eXBlIHsgSUNhbWVyYUVudGl0eSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vaGVscGVycy9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgTXV0YWJsZU1hdHJpeDQ0IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRoL011dGFibGVNYXRyaXg0NCc7XG5pbXBvcnQgeyBNdXRhYmxlUXVhdGVybmlvbiB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWF0aC9NdXRhYmxlUXVhdGVybmlvbic7XG5pbXBvcnQgeyBNdXRhYmxlU2NhbGFyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRoL011dGFibGVTY2FsYXInO1xuaW1wb3J0IHsgTXV0YWJsZVZlY3RvcjMgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvTXV0YWJsZVZlY3RvcjMnO1xuaW1wb3J0IHsgVmVjdG9yMyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgTm9uZSwgdHlwZSBPcHRpb24sIFNvbWUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21pc2MvT3B0aW9uJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IE1vZHVsZU1hbmFnZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3N5c3RlbS9Nb2R1bGVNYW5hZ2VyJztcbmltcG9ydCB0eXBlIHsgV2ViR0xDb250ZXh0V3JhcHBlciB9IGZyb20gJy4uL3dlYmdsL2NvbnRleHQvV2ViR0xDb250ZXh0V3JhcHBlcic7XG5cbmNvbnN0IGRlZmF1bHRVc2VyUG9zaXRpb25JblZSID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFswLjAsIDEuMSwgMF0pO1xuZGVjbGFyZSBjb25zdCB3aW5kb3c6IGFueTtcblxuLyoqXG4gKiBXZWJBUiAoQXVnbWVudGVkIFJlYWxpdHkpIHN5c3RlbSBmb3IgbWFuYWdpbmcgV2ViWFIgQVIgc2Vzc2lvbnMgYW5kIGNhbWVyYSBvcGVyYXRpb25zLlxuICogVGhpcyBzaW5nbGV0b24gY2xhc3MgcHJvdmlkZXMgZnVuY3Rpb25hbGl0eSB0byBpbml0aWFsaXplLCBlbnRlciwgYW5kIG1hbmFnZSBXZWJBUiBzZXNzaW9ucyxcbiAqIGhhbmRsaW5nIGNhbWVyYSBwb3NpdGlvbmluZywgdmlldyBtYXRyaWNlcywgYW5kIHJlbmRlcmluZyBvcGVyYXRpb25zIGZvciBBUiBleHBlcmllbmNlcy5cbiAqXG4gKiBAZXhhbXBsZVxuICogYGBgdHlwZXNjcmlwdFxuICogY29uc3QgYXJTeXN0ZW0gPSBXZWJBUlN5c3RlbS5nZXRJbnN0YW5jZSgpO1xuICogYXdhaXQgYXJTeXN0ZW0ucmVhZHlGb3JXZWJBUihidXR0b25FbGVtZW50KTtcbiAqIGF3YWl0IGFyU3lzdGVtLmVudGVyV2ViQVIoe1xuICogICBjYWxsYmFja09uWHJTZXNzaW9uU3RhcnQ6ICgpID0+IGNvbnNvbGUubG9nKCdBUiBzdGFydGVkJyksXG4gKiAgIGNhbGxiYWNrT25YclNlc3Npb25FbmQ6ICgpID0+IGNvbnNvbGUubG9nKCdBUiBlbmRlZCcpXG4gKiB9KTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgV2ViQVJTeXN0ZW0ge1xuICBwcml2YXRlIHN0YXRpYyBfX2luc3RhbmNlOiBXZWJBUlN5c3RlbTtcbiAgcHJpdmF0ZSBfX29HbHc6IE9wdGlvbjxXZWJHTENvbnRleHRXcmFwcGVyPiA9IG5ldyBOb25lKCk7XG4gIHByaXZhdGUgX19pc1JlYWR5Rm9yV2ViQVIgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX29BclNlc3Npb246IE9wdGlvbjxYUlNlc3Npb24+ID0gbmV3IE5vbmUoKTtcbiAgcHJpdmF0ZSBfX29XZWJnbExheWVyOiBPcHRpb248WFJXZWJHTExheWVyPiA9IG5ldyBOb25lKCk7XG4gIHByaXZhdGUgX19zcGFjZVR5cGU6ICdsb2NhbCcgfCAnbG9jYWwtZmxvb3InID0gJ2xvY2FsJztcbiAgcHJpdmF0ZSBfX2lzV2ViQVJNb2RlID0gZmFsc2U7XG4gIHByaXZhdGUgX19yZXF1ZXN0ZWRUb0VudGVyV2ViQVIgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX29BclZpZXdlclBvc2U6IE9wdGlvbjxYUlZpZXdlclBvc2U+ID0gbmV3IE5vbmUoKTtcbiAgcHJpdmF0ZSBfX29BclJlZmVyZW5jZVNwYWNlOiBPcHRpb248WFJSZWZlcmVuY2VTcGFjZT4gPSBuZXcgTm9uZSgpO1xuICBwcml2YXRlIF9fZGVmYXVsdFBvc2l0aW9uSW5Mb2NhbFNwYWNlTW9kZSA9IGRlZmF1bHRVc2VyUG9zaXRpb25JblZSO1xuICBwcml2YXRlIF9fY2FudmFzV2lkdGhGb3JBUiA9IDA7XG4gIHByaXZhdGUgX19jYW52YXNIZWlnaHRGb3JBUiA9IDA7XG4gIHByaXZhdGUgX2NhbWVyYUVudGl0eTogSUNhbWVyYUVudGl0eTtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fdmlld2VyVHJhbnNsYXRlID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICBwcml2YXRlIF9fdmlld2VyQXppbXV0aEFuZ2xlID0gTXV0YWJsZVNjYWxhci56ZXJvKCk7XG4gIHByaXZhdGUgX192aWV3ZXJPcmllbnRhdGlvbiA9IE11dGFibGVRdWF0ZXJuaW9uLmlkZW50aXR5KCk7XG4gIHByaXZhdGUgX192aWV3ZXJTY2FsZSA9IE11dGFibGVWZWN0b3IzLm9uZSgpO1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IFdlYkFSU3lzdGVtIGluc3RhbmNlLlxuICAgKiBJbml0aWFsaXplcyB0aGUgY2FtZXJhIGVudGl0eSB3aXRoIGRlZmF1bHQgc2V0dGluZ3MgZm9yIFdlYkFSIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEBwcml2YXRlIFVzZSBnZXRJbnN0YW5jZSgpIHRvIGdldCB0aGUgc2luZ2xldG9uIGluc3RhbmNlIGluc3RlYWQuXG4gICAqL1xuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fY2FtZXJhRW50aXR5ID0gY3JlYXRlQ2FtZXJhRW50aXR5KGVuZ2luZSwgZmFsc2UpO1xuICAgIHRoaXMuX2NhbWVyYUVudGl0eS50cnlUb1NldFVuaXF1ZU5hbWUoJ1dlYkFSIFZpZXdlcicsIHRydWUpO1xuICAgIHRoaXMuX2NhbWVyYUVudGl0eS50cnlUb1NldFRhZyh7XG4gICAgICB0YWc6ICd0eXBlJyxcbiAgICAgIHZhbHVlOiAnYmFja2dyb3VuZC1hc3NldHMnLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJBUlN5c3RlbS5cbiAgICogQ3JlYXRlcyBhIG5ldyBpbnN0YW5jZSBpZiBvbmUgZG9lc24ndCBleGlzdC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBXZWJBUlN5c3RlbSBpbnN0YW5jZVxuICAgKi9cbiAgc3RhdGljIGluaXQoZW5naW5lOiBFbmdpbmUpOiBXZWJBUlN5c3RlbSB7XG4gICAgcmV0dXJuIG5ldyBXZWJBUlN5c3RlbShlbmdpbmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFByZXBhcmVzIHRoZSBzeXN0ZW0gZm9yIFdlYkFSIGJ5IGNoZWNraW5nIGRldmljZSBzdXBwb3J0IGFuZCBzZXR0aW5nIHVwIHRoZSBVSS5cbiAgICogVGhpcyBtZXRob2QgbXVzdCBiZSBjYWxsZWQgYmVmb3JlIGVudGVyaW5nIFdlYkFSIG1vZGUuXG4gICAqXG4gICAqIEBwYXJhbSByZXF1ZXN0QnV0dG9uRG9tIC0gVGhlIEhUTUwgZWxlbWVudCB0byB1c2UgYXMgdGhlIEFSIGVudHJ5IGJ1dHRvbi5cbiAgICogICAgICAgICAgICAgICAgICAgICAgICAgIElmIG51bGwsIGEgZGVmYXVsdCBidXR0b24gd2lsbCBiZSBjcmVhdGVkLlxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gYW4gZW1wdHkgYXJyYXkgb24gc3VjY2Vzc1xuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vdCBpbiBicm93c2VyIGVudmlyb25tZW50LCBXZWJHTCBjb250ZXh0IGlzIG5vdCByZWFkeSwgb3IgV2ViQVIgaXMgbm90IHN1cHBvcnRlZFxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IGJ1dHRvbiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdhci1idXR0b24nKTtcbiAgICogYXdhaXQgYXJTeXN0ZW0ucmVhZHlGb3JXZWJBUihidXR0b24pO1xuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIHJlYWR5Rm9yV2ViQVIocmVxdWVzdEJ1dHRvbkRvbTogSFRNTEVsZW1lbnQpIHtcbiAgICBpZiAodHlwZW9mIHdpbmRvdyA9PT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignVGhpcyBtZXRob2Qgd29ya3MgaW4gQnJvd3NlciBlbnZpcm9ubWVudCcpO1xuICAgIH1cblxuICAgIGF3YWl0IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5sb2FkTW9kdWxlKCd4cicpO1xuXG4gICAgY29uc3QgZ2x3ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICBpZiAoZ2x3ID09IG51bGwpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignV2ViR0wgQ29udGV4dCBpcyBub3QgcmVhZHkgeWV0LicpO1xuICAgIH1cbiAgICB0aGlzLl9fb0dsdyA9IG5ldyBTb21lKGdsdyk7XG4gICAgY29uc3Qgc3VwcG9ydGVkID0gYXdhaXQgbmF2aWdhdG9yLnhyIS5pc1Nlc3Npb25TdXBwb3J0ZWQoJ2ltbWVyc2l2ZS1hcicpO1xuICAgIGlmIChzdXBwb3J0ZWQpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8oJ1dlYkFSIGlzIHN1cHBvcnRlZC4nKTtcbiAgICAgIGlmIChyZXF1ZXN0QnV0dG9uRG9tKSB7XG4gICAgICAgIHJlcXVlc3RCdXR0b25Eb20uc3R5bGUuZGlzcGxheSA9ICdibG9jayc7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCBwYXJhZ3JhcGggPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdwJyk7XG4gICAgICAgIGNvbnN0IGFuY2hvciA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2EnKTtcbiAgICAgICAgYW5jaG9yLnNldEF0dHJpYnV0ZSgnaWQnLCAnZW50ZXItYXInKTtcbiAgICAgICAgY29uc3QgZW50ZXJWciA9IGRvY3VtZW50LmNyZWF0ZVRleHROb2RlKCdFbnRlciBBUicpO1xuXG4gICAgICAgIGFuY2hvci5hcHBlbmRDaGlsZChlbnRlclZyKTtcbiAgICAgICAgcGFyYWdyYXBoLmFwcGVuZENoaWxkKGFuY2hvcik7XG5cbiAgICAgICAgY29uc3QgY2FudmFzID0gZ2x3LmNhbnZhcztcbiAgICAgICAgY2FudmFzLnBhcmVudE5vZGUhLmluc2VydEJlZm9yZShwYXJhZ3JhcGgsIGNhbnZhcyk7XG4gICAgICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIHRoaXMuZW50ZXJXZWJBUi5iaW5kKHRoaXMpIGFzIGFueSk7XG4gICAgICB9XG5cbiAgICAgIHRoaXMuX19pc1JlYWR5Rm9yV2ViQVIgPSB0cnVlO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ1dlYkFSIGlzIG5vdCBzdXBwb3J0ZWQgaW4gdGhpcyBlbnZpcm9ubWVudC4nKTtcbiAgICB9XG4gICAgcmV0dXJuIFtdO1xuICB9XG5cbiAgLyoqXG4gICAqIEVudGVycyBXZWJBUiBtb2RlIGJ5IGNyZWF0aW5nIGFuIFhSIHNlc3Npb24gYW5kIHNldHRpbmcgdXAgdGhlIEFSIGVudmlyb25tZW50LlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHNlc3Npb24gaW5pdGlhbGl6YXRpb24sIHJlZmVyZW5jZSBzcGFjZSBzZXR1cCwgYW5kIHJlbmRlciBsb29wIG1hbmFnZW1lbnQuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgQVIgc2Vzc2lvblxuICAgKiBAcGFyYW0gcGFyYW1zLmluaXRpYWxVc2VyUG9zaXRpb24gLSBJbml0aWFsIHBvc2l0aW9uIG9mIHRoZSB1c2VyIGluIHdvcmxkIHNwYWNlIGNvb3JkaW5hdGVzXG4gICAqIEBwYXJhbSBwYXJhbXMuY2FsbGJhY2tPblhyU2Vzc2lvblN0YXJ0IC0gQ2FsbGJhY2sgZnVuY3Rpb24gZXhlY3V0ZWQgd2hlbiBBUiBzZXNzaW9uIHN0YXJ0c1xuICAgKiBAcGFyYW0gcGFyYW1zLmNhbGxiYWNrT25YclNlc3Npb25FbmQgLSBDYWxsYmFjayBmdW5jdGlvbiBleGVjdXRlZCB3aGVuIEFSIHNlc3Npb24gZW5kc1xuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiBBUiBzZXNzaW9uIGlzIHN1Y2Nlc3NmdWxseSBzdGFydGVkXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgV2ViR0wgY29udGV4dCBvciBXZWJBUiByZWFkaW5lc3MgaXMgbm90IHNhdGlzZmllZFxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGF3YWl0IGFyU3lzdGVtLmVudGVyV2ViQVIoe1xuICAgKiAgIGluaXRpYWxVc2VyUG9zaXRpb246IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMCwgMCwgMF0pLFxuICAgKiAgIGNhbGxiYWNrT25YclNlc3Npb25TdGFydDogKCkgPT4gY29uc29sZS5sb2coJ0FSIHNlc3Npb24gc3RhcnRlZCcpLFxuICAgKiAgIGNhbGxiYWNrT25YclNlc3Npb25FbmQ6ICgpID0+IGNvbnNvbGUubG9nKCdBUiBzZXNzaW9uIGVuZGVkJylcbiAgICogfSk7XG4gICAqIGBgYFxuICAgKi9cbiAgYXN5bmMgZW50ZXJXZWJBUih7XG4gICAgaW5pdGlhbFVzZXJQb3NpdGlvbixcbiAgICBjYWxsYmFja09uWHJTZXNzaW9uU3RhcnQgPSAoKSA9PiB7fSxcbiAgICBjYWxsYmFja09uWHJTZXNzaW9uRW5kID0gKCkgPT4ge30sXG4gIH06IHtcbiAgICBpbml0aWFsVXNlclBvc2l0aW9uPzogVmVjdG9yMztcbiAgICBjYWxsYmFja09uWHJTZXNzaW9uU3RhcnQ6ICgpID0+IHZvaWQ7XG4gICAgY2FsbGJhY2tPblhyU2Vzc2lvbkVuZDogKCkgPT4gdm9pZDtcbiAgfSkge1xuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBnbHcgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcblxuICAgIGlmIChnbHcgIT0gbnVsbCAmJiB0aGlzLl9faXNSZWFkeUZvcldlYkFSKSB7XG4gICAgICBjb25zdCBzZXNzaW9uID0gKGF3YWl0IG5hdmlnYXRvci54ciEucmVxdWVzdFNlc3Npb24oJ2ltbWVyc2l2ZS12cicpKSBhcyBYUlNlc3Npb247XG4gICAgICB0aGlzLl9fb0FyU2Vzc2lvbiA9IG5ldyBTb21lKHNlc3Npb24pO1xuXG4gICAgICBzZXNzaW9uLmFkZEV2ZW50TGlzdGVuZXIoJ2VuZCcsICgpID0+IHtcbiAgICAgICAgZ2x3Ll9fZ2wuYmluZEZyYW1lYnVmZmVyKGdsdy5fX2dsLkZSQU1FQlVGRkVSLCBudWxsKTtcbiAgICAgICAgdGhpcy5fX29BclNlc3Npb24gPSBuZXcgTm9uZSgpO1xuICAgICAgICB0aGlzLl9fb1dlYmdsTGF5ZXIgPSBuZXcgTm9uZSgpO1xuICAgICAgICB0aGlzLl9fb0FyVmlld2VyUG9zZSA9IG5ldyBOb25lKCk7XG4gICAgICAgIHRoaXMuX19vQXJSZWZlcmVuY2VTcGFjZSA9IG5ldyBOb25lKCk7XG4gICAgICAgIHRoaXMuX19zcGFjZVR5cGUgPSAnbG9jYWwnO1xuICAgICAgICB0aGlzLl9faXNSZWFkeUZvcldlYkFSID0gZmFsc2U7XG4gICAgICAgIHRoaXMuX19yZXF1ZXN0ZWRUb0VudGVyV2ViQVIgPSBmYWxzZTtcbiAgICAgICAgdGhpcy5fX2lzV2ViQVJNb2RlID0gZmFsc2U7XG4gICAgICAgIHRoaXMuX19kZWZhdWx0UG9zaXRpb25JbkxvY2FsU3BhY2VNb2RlID0gZGVmYXVsdFVzZXJQb3NpdGlvbkluVlI7XG4gICAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8oJ1hSU2Vzc2lvbiBlbmRzLicpO1xuICAgICAgICB0aGlzLl9jYW1lcmFFbnRpdHkuZW5naW5lLnN0b3BSZW5kZXJMb29wKCk7XG4gICAgICAgIHRoaXMuX2NhbWVyYUVudGl0eS5lbmdpbmUucmVzdGFydFJlbmRlckxvb3AoKTtcbiAgICAgICAgY2FsbGJhY2tPblhyU2Vzc2lvbkVuZCgpO1xuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHJlZmVyZW5jZVNwYWNlID0gYXdhaXQgc2Vzc2lvbi5yZXF1ZXN0UmVmZXJlbmNlU3BhY2UoJ2xvY2FsJyk7XG4gICAgICB0aGlzLl9fc3BhY2VUeXBlID0gJ2xvY2FsJztcbiAgICAgIHRoaXMuX19kZWZhdWx0UG9zaXRpb25JbkxvY2FsU3BhY2VNb2RlID0gaW5pdGlhbFVzZXJQb3NpdGlvbiA/PyBkZWZhdWx0VXNlclBvc2l0aW9uSW5WUjtcbiAgICAgIHRoaXMuX19vQXJSZWZlcmVuY2VTcGFjZSA9IG5ldyBTb21lKHJlZmVyZW5jZVNwYWNlKTtcbiAgICAgIHRoaXMuX2NhbWVyYUVudGl0eS5lbmdpbmUuc3RvcFJlbmRlckxvb3AoKTtcbiAgICAgIGF3YWl0IHRoaXMuX19zZXR1cFdlYkdMTGF5ZXIoc2Vzc2lvbiwgY2FsbGJhY2tPblhyU2Vzc2lvblN0YXJ0KTtcbiAgICAgIHRoaXMuX19yZXF1ZXN0ZWRUb0VudGVyV2ViQVIgPSB0cnVlO1xuICAgICAgdGhpcy5fY2FtZXJhRW50aXR5LmVuZ2luZS5yZXN0YXJ0UmVuZGVyTG9vcCgpO1xuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybignRW5kIG9mIGVudGVyV2ViWFIuJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKCdXZWJHTCBjb250ZXh0IG9yIFdlYlhSU2Vzc2lvbiBpcyBub3QgcmVhZHkgeWV0LicpO1xuICAgIHJldHVybjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIHRoZSBXZWJHTCBsYXllciBmb3IgdGhlIFhSIHNlc3Npb24uXG4gICAqIENvbmZpZ3VyZXMgdGhlIHJlbmRlcmluZyBjb250ZXh0LCBjcmVhdGVzIHRoZSBYUiBXZWJHTCBsYXllciwgYW5kIHVwZGF0ZXMgcmVuZGVyIHN0YXRlLlxuICAgKlxuICAgKiBAcHJpdmF0ZVxuICAgKiBAcGFyYW0geHJTZXNzaW9uIC0gVGhlIGFjdGl2ZSBYUiBzZXNzaW9uXG4gICAqIEBwYXJhbSBjYWxsYmFja09uWHJTZXNzaW9uU3RhcnQgLSBDYWxsYmFjayB0byBleGVjdXRlIHdoZW4gc2V0dXAgaXMgY29tcGxldGVcbiAgICogQHRocm93cyBFcnJvciBpZiBub3QgaW4gYnJvd3NlciBlbnZpcm9ubWVudCBvciBXZWJHTCBjb250ZXh0IGlzIG5vdCByZWFkeVxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBfX3NldHVwV2ViR0xMYXllcih4clNlc3Npb246IFhSU2Vzc2lvbiwgY2FsbGJhY2tPblhyU2Vzc2lvblN0YXJ0OiAoKSA9PiB2b2lkKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fb0dsdy51bndyYXBGb3JjZSgpLmdldFJhd0NvbnRleHQoKTtcblxuICAgIGlmIChnbCAhPSBudWxsKSB7XG4gICAgICAvLyBNYWtlIHN1cmUgdGhlIGNhbnZhcyBjb250ZXh0IHdlIHdhbnQgdG8gdXNlIGlzIGNvbXBhdGlibGUgd2l0aCB0aGUgY3VycmVudCB4ciBkZXZpY2UuXG4gICAgICBhd2FpdCAoZ2wgYXMgYW55KS5tYWtlWFJDb21wYXRpYmxlKCk7XG4gICAgICAvLyBUaGUgY29udGVudCB0aGF0IHdpbGwgYmUgc2hvd24gb24gdGhlIGRldmljZSBpcyBkZWZpbmVkIGJ5IHRoZSBzZXNzaW9uJ3NcbiAgICAgIC8vIGJhc2VMYXllci5cblxuICAgICAgaWYgKHR5cGVvZiB3aW5kb3cgPT09ICd1bmRlZmluZWQnKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcignVGhpcyBtZXRob2Qgd29ya3MgaW4gQnJvd3NlciBFbnZpcm9ubWVudCcpO1xuICAgICAgfVxuXG4gICAgICB0aGlzLl9fb1dlYmdsTGF5ZXIgPSBuZXcgU29tZSh3aW5kb3cuWFJXZWJHTExheWVyKHhyU2Vzc2lvbiwgZ2wpIGFzIFhSV2ViR0xMYXllcik7XG4gICAgICBjb25zdCB3ZWJnbExheWVyID0gdGhpcy5fX29XZWJnbExheWVyLnVud3JhcEZvcmNlKCk7XG4gICAgICB4clNlc3Npb24udXBkYXRlUmVuZGVyU3RhdGUoe1xuICAgICAgICBiYXNlTGF5ZXI6IHdlYmdsTGF5ZXIsXG4gICAgICAgIGRlcHRoTmVhcjogMC4xLFxuICAgICAgICBkZXB0aEZhcjogMTAwMDAsXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIHRoaXMuX19jYW52YXNXaWR0aEZvckFSID0gd2ViZ2xMYXllci5mcmFtZWJ1ZmZlcldpZHRoO1xuICAgICAgdGhpcy5fX2NhbnZhc0hlaWdodEZvckFSID0gd2ViZ2xMYXllci5mcmFtZWJ1ZmZlckhlaWdodDtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8odGhpcy5fX2NhbnZhc1dpZHRoRm9yQVIudG9TdHJpbmcoKSk7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5pbmZvKHRoaXMuX19jYW52YXNIZWlnaHRGb3JBUi50b1N0cmluZygpKTtcbiAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnJlc2l6ZUNhbnZhcyh0aGlzLl9fY2FudmFzV2lkdGhGb3JBUiwgdGhpcy5fX2NhbnZhc0hlaWdodEZvckFSKTtcbiAgICAgIHRoaXMuX19pc1dlYkFSTW9kZSA9IHRydWU7XG4gICAgICBjYWxsYmFja09uWHJTZXNzaW9uU3RhcnQoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ1dlYkdMIGNvbnRleHQgaXMgbm90IHJlYWR5IGZvciBXZWJYUi4nKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRXhpdHMgV2ViQVIgbW9kZSBieSBlbmRpbmcgdGhlIGN1cnJlbnQgWFIgc2Vzc2lvbi5cbiAgICogVGhpcyB3aWxsIHRyaWdnZXIgdGhlIHNlc3Npb24gZW5kIGV2ZW50IGhhbmRsZXJzIGFuZCBjbGVhbnVwLlxuICAgKlxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiB0aGUgc2Vzc2lvbiBpcyBzdWNjZXNzZnVsbHkgZW5kZWRcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBhd2FpdCBhclN5c3RlbS5leGl0V2ViQVIoKTtcbiAgICogYGBgXG4gICAqL1xuICBhc3luYyBleGl0V2ViQVIoKSB7XG4gICAgaWYgKHRoaXMuX19vQXJTZXNzaW9uLmhhcygpKSB7XG4gICAgICAvLyBFbmQgdGhlIFhSIHNlc3Npb24gbm93LlxuICAgICAgYXdhaXQgdGhpcy5fX29BclNlc3Npb24uZ2V0KCkuZW5kKCk7XG4gICAgfVxuICB9XG5cbiAgLy8vIEdldHRlciBNZXRob2RzXG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhbnZhcyB3aWR0aCBjb25maWd1cmVkIGZvciBBUiByZW5kZXJpbmcuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSB3aWR0aCBvZiB0aGUgQVIgY2FudmFzIGluIHBpeGVsc1xuICAgKi9cbiAgZ2V0Q2FudmFzV2lkdGhGb3JWcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2NhbnZhc1dpZHRoRm9yQVI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY2FudmFzIGhlaWdodCBjb25maWd1cmVkIGZvciBBUiByZW5kZXJpbmcuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBoZWlnaHQgb2YgdGhlIEFSIGNhbnZhcyBpbiBwaXhlbHNcbiAgICovXG4gIGdldENhbnZhc0hlaWdodEZvclZyKCkge1xuICAgIHJldHVybiB0aGlzLl9fY2FudmFzSGVpZ2h0Rm9yQVI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCB2aWV3IG1hdHJpeCBmcm9tIHRoZSBjYW1lcmEgZW50aXR5LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgY3VycmVudCB2aWV3IG1hdHJpeCBmb3IgcmVuZGVyaW5nXG4gICAqL1xuICBnZXQgdmlld01hdHJpeCgpIHtcbiAgICByZXR1cm4gdGhpcy5fY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnZpZXdNYXRyaXg7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgdmlld2VyIHBvc2UgYW5kIGNhbWVyYSBpbmZvcm1hdGlvbiBmcm9tIHRoZSBYUiBmcmFtZS5cbiAgICpcbiAgICogQHByaXZhdGVcbiAgICogQHBhcmFtIHhyRnJhbWUgLSBUaGUgY3VycmVudCBYUiBmcmFtZSBjb250YWluaW5nIHBvc2UgaW5mb3JtYXRpb25cbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVWaWV3KHhyRnJhbWU6IFhSRnJhbWUpIHtcbiAgICB0aGlzLl9fb0FyVmlld2VyUG9zZSA9IG5ldyBTb21lKHhyRnJhbWUuZ2V0Vmlld2VyUG9zZSh0aGlzLl9fb0FyUmVmZXJlbmNlU3BhY2UudW53cmFwRm9yY2UoKSkhKTtcbiAgICB0aGlzLl9fc2V0Q2FtZXJhSW5mb0Zyb21YUlZpZXdzKHRoaXMuX19vQXJWaWV3ZXJQb3NlLnVud3JhcEZvcmNlKCkpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgY2FtZXJhIHRyYW5zZm9ybSBpbmZvcm1hdGlvbiBiYXNlZCBvbiBYUiB2aWV3ZXIgcG9zZSBkYXRhLlxuICAgKiBBcHBsaWVzIHBvc2l0aW9uLCBvcmllbnRhdGlvbiwgYW5kIHNjYWxlIHRyYW5zZm9ybWF0aW9ucyB0byB0aGUgY2FtZXJhIGVudGl0eS5cbiAgICpcbiAgICogQHByaXZhdGVcbiAgICogQHBhcmFtIHhyVmlld2VyUG9zZSAtIFRoZSBYUiB2aWV3ZXIgcG9zZSBjb250YWluaW5nIHRyYW5zZm9ybSBkYXRhXG4gICAqL1xuICBwcml2YXRlIF9fc2V0Q2FtZXJhSW5mb0Zyb21YUlZpZXdzKHhyVmlld2VyUG9zZTogWFJWaWV3ZXJQb3NlKSB7XG4gICAgaWYgKElzLm5vdC5leGlzdCh4clZpZXdlclBvc2UpKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKCd4clZpZXdlclBvc2Ugbm90IGV4aXN0Jyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHhyVmlldyA9IHhyVmlld2VyUG9zZS52aWV3c1swXTtcbiAgICBpZiAoSXMubm90LmV4aXN0KHhyVmlldykpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBvcmllbnRhdGlvbiA9IHhyVmlld2VyUG9zZS50cmFuc2Zvcm0ub3JpZW50YXRpb247XG4gICAgdGhpcy5fX3ZpZXdlck9yaWVudGF0aW9uLnggPSBvcmllbnRhdGlvbi54O1xuICAgIHRoaXMuX192aWV3ZXJPcmllbnRhdGlvbi55ID0gb3JpZW50YXRpb24ueTtcbiAgICB0aGlzLl9fdmlld2VyT3JpZW50YXRpb24ueiA9IG9yaWVudGF0aW9uLno7XG4gICAgdGhpcy5fX3ZpZXdlck9yaWVudGF0aW9uLncgPSBvcmllbnRhdGlvbi53O1xuXG4gICAgY29uc3QgbSA9IE11dGFibGVNYXRyaXg0NC5mcm9tQ29weUZsb2F0MzJBcnJheUNvbHVtbk1ham9yKHhyVmlldz8udHJhbnNmb3JtLm1hdHJpeCBhcyBGbG9hdDMyQXJyYXkpO1xuXG4gICAgY29uc3Qgcm90YXRlTWF0ID0gbTtcblxuICAgIGNvbnN0IHNjYWxlID0gdGhpcy5fX3ZpZXdlclNjYWxlLng7XG4gICAgY29uc3QgcG9zID0geHJWaWV3LnRyYW5zZm9ybS5wb3NpdGlvbjtcbiAgICBjb25zdCB0cmFuc2xhdGVTY2FsZWQgPSBNdXRhYmxlVmVjdG9yMy5hZGQodGhpcy5fX2RlZmF1bHRQb3NpdGlvbkluTG9jYWxTcGFjZU1vZGUsIHRoaXMuX192aWV3ZXJUcmFuc2xhdGUpO1xuICAgIGNvbnN0IHhyVmlld2VyUG9zID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFtwb3MueCwgcG9zLnksIHBvcy56XSk7XG4gICAgY29uc3QgdHJhbnNsYXRlID0gTXV0YWJsZVZlY3RvcjMuYWRkKHRoaXMuX19kZWZhdWx0UG9zaXRpb25JbkxvY2FsU3BhY2VNb2RlLCB0aGlzLl9fdmlld2VyVHJhbnNsYXRlKS5hZGQoXG4gICAgICB4clZpZXdlclBvc1xuICAgICk7XG4gICAgY29uc3Qgdmlld2VyVHJhbnNsYXRlU2NhbGVkWCA9IHRyYW5zbGF0ZVNjYWxlZC54O1xuICAgIGNvbnN0IHZpZXdlclRyYW5zbGF0ZVNjYWxlZFogPSB0cmFuc2xhdGVTY2FsZWQuejtcbiAgICBjb25zdCB2aWV3ZXJUcmFuc2xhdGVYID0gdHJhbnNsYXRlLng7XG4gICAgY29uc3Qgdmlld2VyVHJhbnNsYXRlWiA9IHRyYW5zbGF0ZS56O1xuICAgIGNvbnN0IHZpZXdlclRyYW5zZm9ybSA9IHRoaXMuX2NhbWVyYUVudGl0eS5nZXRUcmFuc2Zvcm0oKSE7XG4gICAgdmlld2VyVHJhbnNmb3JtLmxvY2FsUG9zaXRpb24gPSBWZWN0b3IzLmZyb21Db3B5QXJyYXkoW3ZpZXdlclRyYW5zbGF0ZVNjYWxlZFgsIDAsIHZpZXdlclRyYW5zbGF0ZVNjYWxlZFpdKTtcbiAgICB2aWV3ZXJUcmFuc2Zvcm0ubG9jYWxTY2FsZSA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbc2NhbGUsIHNjYWxlLCBzY2FsZV0pO1xuICAgIHZpZXdlclRyYW5zZm9ybS5sb2NhbEV1bGVyQW5nbGVzID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFswLCB0aGlzLl9fdmlld2VyQXppbXV0aEFuZ2xlLngsIDBdKTtcblxuICAgIHJvdGF0ZU1hdC50cmFuc2xhdGVZID0gdHJhbnNsYXRlLnk7XG4gICAgcm90YXRlTWF0LnRyYW5zbGF0ZVggPSB0cmFuc2xhdGUueCAtIHZpZXdlclRyYW5zbGF0ZVg7XG4gICAgcm90YXRlTWF0LnRyYW5zbGF0ZVogPSB0cmFuc2xhdGUueiAtIHZpZXdlclRyYW5zbGF0ZVo7XG4gICAgcm90YXRlTWF0LnRyYW5zbGF0ZVkgKz0geHJWaWV3ZXJQb3MueTtcbiAgICByb3RhdGVNYXQudHJhbnNsYXRlWCArPSB4clZpZXdlclBvcy54O1xuICAgIHJvdGF0ZU1hdC50cmFuc2xhdGVaICs9IHhyVmlld2VyUG9zLno7XG5cbiAgICB0aGlzLl9jYW1lcmFFbnRpdHkuZ2V0VHJhbnNmb3JtKCkhLmxvY2FsTWF0cml4ID0gcm90YXRlTWF0O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgcHJvamVjdGlvbiBtYXRyaXggZnJvbSB0aGUgWFIgdmlldy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHByb2plY3Rpb24gbWF0cml4IGZvciB0aGUgY3VycmVudCBBUiB2aWV3LCBvciBpZGVudGl0eSBtYXRyaXggaWYgbm8gdmlldyBleGlzdHNcbiAgICovXG4gIGdldCBwcm9qZWN0aW9uTWF0cml4KCkge1xuICAgIGNvbnN0IHhyVmlldyA9IHRoaXMuX19vQXJWaWV3ZXJQb3NlLnVud3JhcEZvcmNlKCkudmlld3NbMF07XG4gICAgcmV0dXJuIE11dGFibGVNYXRyaXg0NC5mcm9tQ29weUZsb2F0MzJBcnJheUNvbHVtbk1ham9yKFxuICAgICAgSXMuZXhpc3QoeHJWaWV3KSA/IHhyVmlldy5wcm9qZWN0aW9uTWF0cml4IDogKE11dGFibGVNYXRyaXg0NC5pZGVudGl0eSgpLl92IGFzIEZsb2F0MzJBcnJheSlcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFByZS1yZW5kZXIgcHJvY2Vzc2luZyBmb3IgQVIgZnJhbWVzLlxuICAgKiBVcGRhdGVzIHZpZXcgaW5mb3JtYXRpb24gaWYgaW4gQVIgbW9kZSBhbmQgZnJhbWUgZGF0YSBpcyBhdmFpbGFibGUuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKiBAcGFyYW0gdGltZSAtIFRoZSBjdXJyZW50IHRpbWUgdGltZXN0YW1wXG4gICAqIEBwYXJhbSB4ckZyYW1lIC0gVGhlIFhSIGZyYW1lIG9iamVjdCBjb250YWluaW5nIHBvc2UgYW5kIHZpZXcgZGF0YVxuICAgKi9cbiAgX3ByZVJlbmRlcihfdGltZTogbnVtYmVyLCB4ckZyYW1lOiBYUkZyYW1lKSB7XG4gICAgaWYgKHRoaXMuaXNXZWJBUk1vZGUgJiYgdGhpcy5fX3JlcXVlc3RlZFRvRW50ZXJXZWJBUiAmJiB4ckZyYW1lICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX191cGRhdGVWaWV3KHhyRnJhbWUpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBQb3N0LXJlbmRlciBwcm9jZXNzaW5nIGZvciBBUiBmcmFtZXMuXG4gICAqIEhhbmRsZXMgZnJhbWVidWZmZXIgb3BlcmF0aW9ucyBhbmQgc3RhdGUgbWFuYWdlbWVudCBhZnRlciByZW5kZXJpbmcuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3Bvc3RSZW5kZXIoKSB7XG4gICAgaWYgKHRoaXMuaXNXZWJBUk1vZGUpIHtcbiAgICAgIC8vIGdsPy5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIG51bGwpO1xuICAgIH1cbiAgICBpZiAodGhpcy5yZXF1ZXN0ZWRUb0VudGVyV2ViQVIpIHtcbiAgICAgIC8vIHRoaXMuX19pc1dlYlhSTW9kZSA9IHRydWU7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEluZGljYXRlcyB3aGV0aGVyIHRoZSBzeXN0ZW0gaXMgY3VycmVudGx5IGluIFdlYkFSIG1vZGUuXG4gICAqXG4gICAqIEByZXR1cm5zIFRydWUgaWYgY3VycmVudGx5IGluIEFSIG1vZGUsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0IGlzV2ViQVJNb2RlKCkge1xuICAgIHJldHVybiB0aGlzLl9faXNXZWJBUk1vZGU7XG4gIH1cblxuICAvKipcbiAgICogSW5kaWNhdGVzIHdoZXRoZXIgdGhlIHN5c3RlbSBpcyByZWFkeSBmb3IgV2ViQVIgb3BlcmF0aW9ucy5cbiAgICpcbiAgICogQHJldHVybnMgVHJ1ZSBpZiByZWFkeSBmb3IgQVIsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0IGlzUmVhZHlGb3JXZWJBUigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzUmVhZHlGb3JXZWJBUjtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbmRpY2F0ZXMgd2hldGhlciBhIHJlcXVlc3QgdG8gZW50ZXIgV2ViQVIgaGFzIGJlZW4gbWFkZS5cbiAgICpcbiAgICogQHJldHVybnMgVHJ1ZSBpZiBBUiBlbnRyeSB3YXMgcmVxdWVzdGVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCByZXF1ZXN0ZWRUb0VudGVyV2ViQVIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXF1ZXN0ZWRUb0VudGVyV2ViQVI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBBUiBzZXNzaW9uIGluc3RhbmNlLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgYWN0aXZlIFhSIHNlc3Npb24gb3IgdW5kZWZpbmVkIGlmIG5vIHNlc3Npb24gZXhpc3RzXG4gICAqL1xuICBnZXQgYXJTZXNzaW9uKCkge1xuICAgIHJldHVybiB0aGlzLl9fb0FyU2Vzc2lvbi51bndyYXBPclVuZGVmaW5lZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgZnJhbWVidWZmZXIgZm9yIEFSIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGZyYW1lYnVmZmVyIGZyb20gdGhlIGJhc2UgbGF5ZXIsIG9yIHVuZGVmaW5lZCBpZiBub3QgYXZhaWxhYmxlXG4gICAqL1xuICBnZXQgZnJhbWVidWZmZXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19vQXJTZXNzaW9uLnVud3JhcE9yVW5kZWZpbmVkKCk/LnJlbmRlclN0YXRlLmJhc2VMYXllcj8uZnJhbWVidWZmZXI7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFDQSxTQUFTLDBCQUEwQjtBQUVuQyxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHlCQUF5QjtBQUNsQyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHNCQUFzQjtBQUMvQixTQUFTLGVBQWU7QUFDeEIsU0FBUyxVQUFVO0FBQ25CLFNBQVMsY0FBYztBQUN2QixTQUFTLE1BQW1CLFlBQVk7QUFFeEMsU0FBUyxxQkFBcUI7QUFHOUIsSUFBTSwwQkFBMEIsUUFBUSxjQUFjLENBQUMsR0FBSyxLQUFLLENBQUMsQ0FBQztBQWtCNUQsSUFBTSxjQUFOLE1BQU0sYUFBWTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBMkJ2QixZQUFZLFFBQWdCO0FBekI1QixTQUFRQSxLQUFzQyxJQUFJLEtBQUs7QUFDdkQsU0FBUUMsS0FBb0I7QUFDNUIsU0FBUUMsS0FBa0MsSUFBSSxLQUFLO0FBQ25ELFNBQVFDLEtBQXNDLElBQUksS0FBSztBQUN2RCxTQUFRQyxLQUF1QztBQUMvQyxTQUFRQyxLQUFnQjtBQUN4QixTQUFRQyxLQUEwQjtBQUNsQyxTQUFRQyxLQUF3QyxJQUFJLEtBQUs7QUFDekQsU0FBUUMsS0FBZ0QsSUFBSSxLQUFLO0FBQ2pFLFNBQVFDLEtBQW9DO0FBQzVDLFNBQVFDLEtBQXFCO0FBQzdCLFNBQVFDLEtBQXNCO0FBRzlCLFNBQVFDLEtBQW9CLGVBQWUsS0FBSztBQUNoRCxTQUFRQyxLQUF1QixjQUFjLEtBQUs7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O0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxJQUFJLGNBQWM7QUFwYnBCO0FBcWJJLFlBQU8sZ0JBQUtBLEdBQWEsa0JBQWtCLE1BQXBDLG1CQUF1QyxZQUFZLGNBQW5ELG1CQUE4RDtBQUFBLEVBQ3ZFO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fb0dsdyIsICJfX2lzUmVhZHlGb3JXZWJBUiIsICJfX29BclNlc3Npb24iLCAiX19vV2ViZ2xMYXllciIsICJfX3NwYWNlVHlwZSIsICJfX2lzV2ViQVJNb2RlIiwgIl9fcmVxdWVzdGVkVG9FbnRlcldlYkFSIiwgIl9fb0FyVmlld2VyUG9zZSIsICJfX29BclJlZmVyZW5jZVNwYWNlIiwgIl9fZGVmYXVsdFBvc2l0aW9uSW5Mb2NhbFNwYWNlTW9kZSIsICJfX2NhbnZhc1dpZHRoRm9yQVIiLCAiX19jYW52YXNIZWlnaHRGb3JBUiIsICJfX3ZpZXdlclRyYW5zbGF0ZSIsICJfX3ZpZXdlckF6aW11dGhBbmdsZSIsICJfX3ZpZXdlck9yaWVudGF0aW9uIiwgIl9fdmlld2VyU2NhbGUiLCAiX19lbmdpbmUiLCAiX19nbCIsICJfX3NldHVwV2ViR0xMYXllciIsICJfX3VwZGF0ZVZpZXciLCAiX19zZXRDYW1lcmFJbmZvRnJvbVhSVmlld3MiXQp9Cg==
