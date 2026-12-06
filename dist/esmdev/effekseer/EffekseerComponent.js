// src/effekseer/EffekseerComponent.ts
import { CameraComponent } from "../foundation/components/Camera/CameraComponent.js";
import { WellKnownComponentTIDs } from "../foundation/components/WellKnownComponentTIDs.js";
import { Component } from "../foundation/core/Component.js";
import { applyMixins } from "../foundation/core/EntityRepository.js";
import { ProcessStage } from "../foundation/definitions/ProcessStage.js";
import { RenderBackend } from "../foundation/definitions/RenderBackend.js";
import { MutableMatrix44 } from "../foundation/math/MutableMatrix44.js";
import { Is } from "../foundation/misc/Is.js";
import { Logger } from "../foundation/misc/Logger.js";
var _EffekseerComponent = class _EffekseerComponent extends Component {
  constructor() {
    super(...arguments);
    this.type = "efk";
    this.playJustAfterLoaded = false;
    this.isLoop = false;
    this.isPause = false;
    this.randomSeed = -1;
    this.isImageLoadWithCredential = false;
    this.isSoundEnabled = false;
    this.autoResumeSoundByUserGesture = true;
    this.m = 1;
    this.o = false;
    this.g = false;
    this.u = false;
    this.p = -1;
    this.q = -1;
  }
  static get componentTID() {
    return WellKnownComponentTIDs.EffekseerComponentTID;
  }
  static B() {
    const global = globalThis;
    return global.effekseer;
  }
  static E(device) {
    if (device == null) {
      return -1;
    }
    let id = _EffekseerComponent.w.get(device);
    if (id == null) {
      id = ++_EffekseerComponent.D;
      _EffekseerComponent.w.set(device, id);
    }
    return id;
  }
  static F(backend) {
    var _a, _b, _c, _d;
    if (backend === "webgpu") {
      return {
        wasmPath: (_a = _EffekseerComponent.wasmModuleUriWebGPU) != null ? _a : _EffekseerComponent.wasmModuleUri,
        scriptPath: (_b = _EffekseerComponent.nativeScriptUriWebGPU) != null ? _b : _EffekseerComponent.nativeScriptUri
      };
    }
    return {
      wasmPath: (_c = _EffekseerComponent.wasmModuleUriWebGL) != null ? _c : _EffekseerComponent.wasmModuleUri,
      scriptPath: (_d = _EffekseerComponent.nativeScriptUriWebGL) != null ? _d : _EffekseerComponent.nativeScriptUri
    };
  }
  static async G(effekseerModule, backend, device) {
    const { wasmPath, scriptPath } = _EffekseerComponent.F(backend);
    const runtimeInitializationKey = `${backend}
${wasmPath != null ? wasmPath : ""}
${scriptPath != null ? scriptPath : ""}
${_EffekseerComponent.E(device)}`;
    if (_EffekseerComponent.j == null || _EffekseerComponent.v !== runtimeInitializationKey) {
      _EffekseerComponent.v = runtimeInitializationKey;
      _EffekseerComponent.j = effekseerModule.initRuntime(
        backend === "webgpu" ? {
          backend,
          device,
          wasmPath,
          scriptPath
        } : {
          backend,
          wasmPath,
          scriptPath
        }
      ).catch((error) => {
        _EffekseerComponent.j = void 0;
        throw error;
      });
    }
    await _EffekseerComponent.j;
  }
  static C(error) {
    if (error instanceof Error) {
      return error.message;
    }
    return String(error);
  }
  cancelLoop() {
    clearInterval(this.n);
  }
  isPlay() {
    if (Is.exist(this.b)) {
      if (this.b.exists) {
        return !this.isPause;
      }
      return false;
    }
    return false;
  }
  play() {
    var _a;
    if (Is.not.exist(this.a)) {
      Logger.default.warn("No Effekseer context yet");
      return false;
    }
    if (Is.not.exist(this.d)) {
      Logger.default.warn("No Effekseer effect yet");
      return false;
    }
    this.stop();
    this.isPause = false;
    this.b = (_a = this.a.play(this.d, 0, 0, 0)) != null ? _a : void 0;
    if (Is.exist(this.b) && this.randomSeed > 0) {
      this.b.setRandomSeed(this.randomSeed);
    }
    return Is.exist(this.b);
  }
  continue() {
    this.isPause = false;
  }
  pause() {
    if (Is.exist(this.b)) {
      this.isPause = true;
      clearInterval(this.n);
    }
  }
  stop() {
    if (Is.exist(this.b)) {
      this.b.stop();
      this.isPause = true;
      clearInterval(this.n);
    }
  }
  set playSpeed(val) {
    if (this.b) {
      this.b.setSpeed(val);
    }
    this.m = val;
  }
  get playSpeed() {
    return this.m;
  }
  setSoundVolume(volume) {
    var _a, _b;
    (_b = (_a = this.a) == null ? void 0 : _a.setSoundVolume) == null ? void 0 : _b.call(_a, volume);
  }
  async resumeSound() {
    var _a;
    this.isSoundEnabled = true;
    this.k();
    if (Is.not.exist((_a = this.a) == null ? void 0 : _a.resumeSound)) {
      return false;
    }
    await this.a.resumeSound();
    return true;
  }
  pauseSound() {
    var _a, _b;
    this.isSoundEnabled = false;
    this.k();
    (_b = (_a = this.a) == null ? void 0 : _a.pauseSound) == null ? void 0 : _b.call(_a);
  }
  H() {
    var _a;
    if (!this.autoResumeSoundByUserGesture || this.isSoundEnabled || Is.not.exist((_a = this.a) == null ? void 0 : _a.resumeSound) || Is.exist(this.e)) {
      return;
    }
    let eventTarget;
    if (this.h() === "webgpu") {
      eventTarget = this.c.webGpuResourceRepository.getWebGpuDeviceWrapper().canvas;
    } else {
      const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
      eventTarget = glw == null ? void 0 : glw.canvas;
    }
    eventTarget != null ? eventTarget : eventTarget = typeof window !== "undefined" ? window : void 0;
    if (Is.not.exist(eventTarget)) {
      return;
    }
    this.f = eventTarget;
    this.e = () => {
      void this.I();
    };
    eventTarget.addEventListener("pointerdown", this.e, { once: true });
    eventTarget.addEventListener("keydown", this.e, { once: true });
    eventTarget.addEventListener("touchstart", this.e, { once: true, passive: true });
  }
  k() {
    if (Is.not.exist(this.f) || Is.not.exist(this.e)) {
      return;
    }
    this.f.removeEventListener("pointerdown", this.e);
    this.f.removeEventListener("keydown", this.e);
    this.f.removeEventListener("touchstart", this.e);
    this.f = void 0;
    this.e = void 0;
  }
  async I() {
    this.k();
    if (this.g) {
      return;
    }
    const shouldReplay = this.playJustAfterLoaded && !this.isLoop;
    const resumed = await this.resumeSound();
    if (!resumed || this.g) {
      return;
    }
    if (shouldReplay) {
      this.stop();
      this.play();
    }
  }
  setTime(targetSec) {
    if (!this.play()) {
      return false;
    }
    if (Is.not.exist(this.a)) {
      return false;
    }
    let time = 0;
    const oneTime = 0.0166;
    time = oneTime;
    while (time <= targetSec) {
      this.a.update(time / oneTime);
      time += oneTime;
      if (targetSec < time) {
        const exceededSec = targetSec - time;
        const remainSec = oneTime - exceededSec;
        this.a.update(remainSec / oneTime);
        break;
      }
    }
    this.pause();
    return true;
  }
  set translate(vec) {
    if (this.b) {
      this.b.setLocation(vec.x, vec.y, vec.z);
    }
    this.entity.tryToGetTransform().localPosition = vec;
  }
  get translate() {
    return this.entity.tryToGetTransform().localPosition;
  }
  set rotate(vec) {
    if (this.b) {
      this.b.setRotation(vec.x, vec.y, vec.z);
    }
    this.entity.tryToGetTransform().localEulerAngles = vec;
  }
  get rotate() {
    return this.entity.tryToGetTransform().localEulerAngles;
  }
  set scale(vec) {
    if (this.b) {
      this.b.setScale(vec.x, vec.y, vec.z);
    }
    this.entity.tryToGetTransform().localScale = vec;
  }
  get scale() {
    return this.entity.tryToGetTransform().localScale;
  }
  h() {
    return RenderBackend.isWebGpuBackend(this.c.renderBackend) ? "webgpu" : "webgl";
  }
  J() {
    if (this.h() !== "webgpu") {
      return void 0;
    }
    return this.c.webGpuResourceRepository.getWebGpuDeviceWrapper().gpuDevice;
  }
  prepareWebGPURendering(options) {
    var _a;
    if (this.h() !== "webgpu" || Is.not.exist((_a = this.a) == null ? void 0 : _a.configureSurface)) {
      return;
    }
    const webGpuDeviceWrapper = this.c.webGpuResourceRepository.getWebGpuDeviceWrapper();
    const width = webGpuDeviceWrapper.canvas.width;
    const height = webGpuDeviceWrapper.canvas.height;
    if (this.p === width && this.q === height && this.r === (options == null ? void 0 : options.colorFormat) && this.s === (options == null ? void 0 : options.depthFormat)) {
      return;
    }
    this.a.configureSurface({
      width,
      height,
      colorFormat: options == null ? void 0 : options.colorFormat,
      depthFormat: options == null ? void 0 : options.depthFormat,
      enablePremultipliedAlpha: true
    });
    this.p = width;
    this.q = height;
    this.r = options == null ? void 0 : options.colorFormat;
    this.s = options == null ? void 0 : options.depthFormat;
  }
  async K(effekseerModule) {
    var _a, _b, _c, _d, _e;
    if (Is.not.exist(this.uri) && Is.not.exist(this.arrayBuffer)) {
      return false;
    }
    const backend = this.h();
    effekseerModule.setImageCrossOrigin(this.isImageLoadWithCredential ? "use-credentials" : "");
    if (backend === "webgpu") {
      const webGpuResourceRepository = this.c.webGpuResourceRepository;
      const webGpuDeviceWrapper = webGpuResourceRepository.getWebGpuDeviceWrapper();
      const { colorFormat, depthFormat } = webGpuResourceRepository.getEffekseerRenderPassOptions(this.c);
      const canvasContext = webGpuDeviceWrapper.context;
      const canvasSize = {
        width: webGpuDeviceWrapper.canvas.width,
        height: webGpuDeviceWrapper.canvas.height
      };
      const externalCanvasContext = {
        canvas: canvasSize,
        configure: (_configuration) => {
        },
        unconfigure: (_a = canvasContext.unconfigure) == null ? void 0 : _a.bind(canvasContext),
        getCurrentTexture: () => {
          return canvasContext.getCurrentTexture();
        }
      };
      this.a = await effekseerModule.createContext({
        backend,
        canvasContext: externalCanvasContext,
        device: webGpuDeviceWrapper.gpuDevice,
        colorFormat,
        depthFormat,
        width: webGpuDeviceWrapper.canvas.width,
        height: webGpuDeviceWrapper.canvas.height,
        enablePremultipliedAlpha: true
      });
    } else {
      const webGLResourceRepository = this.c.webglResourceRepository;
      const glw = webGLResourceRepository.currentWebGLContextWrapper;
      if (Is.not.exist(glw)) {
        Logger.default.error("WebGL context is not ready for Effekseer");
        return false;
      }
      const gl = glw.getRawContext();
      this.a = await effekseerModule.createContext({
        backend,
        graphicsContext: gl,
        enablePremultipliedAlpha: true
      });
    }
    (_c = (_b = this.a).setRestorationOfStatesFlag) == null ? void 0 : _c.call(_b, true);
    if (!this.isSoundEnabled) {
      (_e = (_d = this.a).pauseSound) == null ? void 0 : _e.call(_d);
      this.H();
    }
    const data = Is.exist(this.uri) ? this.uri : this.arrayBuffer;
    try {
      if (this.type === "efkpkg") {
        if (Is.not.exist(_EffekseerComponent.Unzip)) {
          Logger.default.error("Please Set an Unzip object to EffekseerComponent.Unzip");
          this.l(effekseerModule);
          return false;
        }
        this.d = await this.a.loadEffectPackage(data, _EffekseerComponent.Unzip, 1);
      } else {
        this.d = await this.a.loadEffect(data, 1);
      }
    } catch (error) {
      Logger.default.error(`Failed to load Effekseer effect: ${_EffekseerComponent.C(error)}`);
      this.l(effekseerModule);
      return false;
    }
    if (this.g) {
      this.l(effekseerModule);
      return false;
    }
    this.o = true;
    if (this.playJustAfterLoaded) {
      this.play();
    }
    return true;
  }
  $load() {
    if (this.o || this.i != null || this.g) {
      return;
    }
    if (Is.not.exist(this.a) && Is.not.exist(this.d)) {
      const effekseerModule = _EffekseerComponent.B();
      if (Is.not.exist(effekseerModule)) {
        if (!this.u) {
          Logger.default.error(
            "Effekseer module is not found. Import effekseer.js in HTML and assign it to globalThis.effekseer."
          );
          this.u = true;
        }
        return;
      }
      this.i = (async () => {
        await _EffekseerComponent.G(effekseerModule, this.h(), this.J());
        return this.K(effekseerModule);
      })();
      this.i.then((succeed) => {
        if (succeed) {
          this.moveStageTo(ProcessStage.Logic);
        }
      }).catch((error) => {
        Logger.default.error(`Failed to initialize Effekseer: ${_EffekseerComponent.C(error)}`);
      }).finally(() => {
        this.i = void 0;
      });
    }
  }
  $logic() {
    if (!this.isPause) {
      if (Is.exist(this.a) && Is.false(this.isPause)) {
        this.a.update();
      }
    }
    if (this.b != null) {
      const worldMatrix = _EffekseerComponent.t.copyComponents(
        this.entity.tryToGetSceneGraph().matrixInner
      );
      this.b.setMatrix(worldMatrix._v);
      this.b.setSpeed(this.m);
    }
    if (this.isPause) {
      this.moveStageTo(ProcessStage.Render);
      return;
    }
    if (this.isLoop) {
      if (!this.isPlay()) {
        this.play();
      }
    }
    this.moveStageTo(ProcessStage.Render);
  }
  _destroy() {
    super._destroy();
    this.g = true;
    const effekseerModule = _EffekseerComponent.B();
    this.l(effekseerModule);
  }
  l(effekseerModule) {
    var _a, _b;
    this.k();
    if (Is.exist(this.b)) {
      this.b.stop();
      this.b = void 0;
    }
    if (Is.exist(this.a)) {
      if (Is.exist(this.d)) {
        this.a.releaseEffect(this.d);
      }
      if (Is.exist(effekseerModule)) {
        effekseerModule.releaseContext(this.a);
      } else {
        (_b = (_a = this.a).release) == null ? void 0 : _b.call(_a);
      }
      this.a = void 0;
    }
    this.d = void 0;
    this.o = false;
    this.p = -1;
    this.q = -1;
    this.r = void 0;
    this.s = void 0;
  }
  L() {
    const cameraComponent = this.c.componentRepository.getComponent(
      CameraComponent,
      CameraComponent.getCurrent(this.c)
    );
    const viewMatrix = _EffekseerComponent.t;
    const projectionMatrix = _EffekseerComponent.A;
    if (cameraComponent) {
      viewMatrix.copyComponents(cameraComponent.viewMatrix);
      projectionMatrix.copyComponents(cameraComponent.projectionMatrix);
    } else {
      viewMatrix.identity();
      projectionMatrix.identity();
    }
    if (Is.exist(this.a)) {
      this.a.setProjectionMatrix(projectionMatrix._v);
      this.a.setCameraMatrix(viewMatrix._v);
      this.a.draw();
    }
  }
  M(renderPassEncoder, options, displayIdx = 0) {
    var _a, _b, _c;
    const cameraComponent = this.c.componentRepository.getComponent(
      CameraComponent,
      CameraComponent.getCurrent(this.c)
    );
    const viewMatrix = _EffekseerComponent.t;
    const projectionMatrix = _EffekseerComponent.A;
    if ((_a = this.c._webXRSystemIfEnabled) == null ? void 0 : _a.isWebXRMode) {
      const webXRProjectionMatrix = this.c._webXRSystemIfEnabled._getProjectMatrixAt(displayIdx);
      const webXRViewMatrix = this.c._webXRSystemIfEnabled._getViewMatrixAt(displayIdx);
      if (Is.exist(webXRProjectionMatrix) && Is.exist(webXRViewMatrix)) {
        viewMatrix.copyComponents(webXRViewMatrix);
        projectionMatrix.copyComponents(webXRProjectionMatrix);
      } else {
        viewMatrix.identity();
        projectionMatrix.identity();
      }
    } else if (cameraComponent) {
      viewMatrix.copyComponents(cameraComponent.viewMatrix);
      projectionMatrix.copyComponents(cameraComponent.projectionMatrix);
    } else {
      viewMatrix.identity();
      projectionMatrix.identity();
    }
    if (Is.exist(this.a) && Is.exist(this.a.drawToRenderPass)) {
      this.a.setProjectionMatrix(projectionMatrix._v);
      this.a.setCameraMatrix(viewMatrix._v);
      this.a.drawToRenderPass(renderPassEncoder, options);
      const webGpuError = (_c = (_b = this.a).getLastWebGPUError) == null ? void 0 : _c.call(_b);
      if (webGpuError) {
        Logger.default.error(webGpuError);
      }
    }
  }
  N() {
    const webXRSystem = this.c._webXRSystemIfEnabled;
    if (webXRSystem == null) {
      return;
    }
    for (let i = 0; i < 2; i++) {
      const projectionMatrix = webXRSystem._getProjectMatrixAt(i);
      const viewMatrix = webXRSystem._getViewMatrixAt(i);
      if (Is.exist(projectionMatrix) && Is.exist(viewMatrix) && Is.exist(this.a)) {
        const webGLResourceRepository = this.c.webglResourceRepository;
        webGLResourceRepository.setViewport(this.c, webXRSystem._getViewportAt(i));
        this.a.setProjectionMatrix(projectionMatrix._v);
        this.a.setCameraMatrix(viewMatrix._v);
        this.a.draw();
      }
    }
  }
  $render() {
    var _a;
    if (Is.not.exist(this.d)) {
      this.moveStageTo(ProcessStage.Load);
      return;
    }
    if ((_a = this.c._webXRSystemIfEnabled) == null ? void 0 : _a.isWebXRMode) {
      this.N();
    } else {
      this.L();
    }
    this.moveStageTo(ProcessStage.Logic);
  }
  $renderWebGPU(renderPassEncoder, options, displayIdx = 0) {
    if (Is.not.exist(this.d)) {
      this.moveStageTo(ProcessStage.Load);
      return;
    }
    this.M(renderPassEncoder, options, displayIdx);
    this.moveStageTo(ProcessStage.Logic);
  }
  static sort_$render(engine, renderPass) {
    if (Is.false(renderPass.toRenderEffekseerEffects)) {
      return [];
    }
    const components = engine.componentRepository.getComponentsWithType(_EffekseerComponent);
    return components.map((c) => c.componentSID);
  }
  /**
   * @override
   * Add this component to the entity
   * @param base the target entity
   * @param _componentClass the component class to add
   */
  addThisComponentToEntity(base, _componentClass) {
    class EffekseerEntity extends base.constructor {
      getEffekseer() {
        return this.getComponentByComponentTID(_EffekseerComponent.componentTID);
      }
    }
    applyMixins(base, EffekseerEntity);
    return base;
  }
};
_EffekseerComponent.ANIMATION_EVENT_PLAY = 0;
_EffekseerComponent.ANIMATION_EVENT_PAUSE = 1;
_EffekseerComponent.ANIMATION_EVENT_END = 2;
_EffekseerComponent.w = /* @__PURE__ */ new WeakMap();
_EffekseerComponent.D = 0;
_EffekseerComponent.t = MutableMatrix44.identity();
_EffekseerComponent.A = MutableMatrix44.identity();
var EffekseerComponent = _EffekseerComponent;
export {
  EffekseerComponent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL2VmZmVrc2Vlci9FZmZla3NlZXJDb21wb25lbnQudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgQ29tcG9uZW50VG9Db21wb25lbnRNZXRob2RzIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0NvbXBvbmVudFR5cGVzJztcbmltcG9ydCB7IFdlbGxLbm93bkNvbXBvbmVudFRJRHMgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvcmUvQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgSUVudGl0eSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29yZS9FbnRpdHknO1xuaW1wb3J0IHsgYXBwbHlNaXhpbnMgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvcmUvRW50aXR5UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBQcm9jZXNzU3RhZ2UgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1Byb2Nlc3NTdGFnZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB0eXBlIHsgSVZlY3RvcjMgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvSVZlY3Rvcic7XG5pbXBvcnQgeyBNdXRhYmxlTWF0cml4NDQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvTXV0YWJsZU1hdHJpeDQ0JztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQ29tcG9uZW50U0lELCBTZWNvbmQgfSBmcm9tICcuLi90eXBlcy9Db21tb25UeXBlcyc7XG5cbnR5cGUgRWZmZWtzZWVyRWZmZWN0ID0ge1xuICBpc0xvYWRlZDogYm9vbGVhbjtcbn07XG5cbnR5cGUgRWZmZWtzZWVySGFuZGxlID0ge1xuICByZWFkb25seSBleGlzdHM6IGJvb2xlYW47XG4gIHN0b3AoKTogdm9pZDtcbiAgc2V0TG9jYXRpb24oeDogbnVtYmVyLCB5OiBudW1iZXIsIHo6IG51bWJlcik6IHZvaWQ7XG4gIHNldFJvdGF0aW9uKHg6IG51bWJlciwgeTogbnVtYmVyLCB6OiBudW1iZXIpOiB2b2lkO1xuICBzZXRTY2FsZSh4OiBudW1iZXIsIHk6IG51bWJlciwgejogbnVtYmVyKTogdm9pZDtcbiAgc2V0TWF0cml4KG1hdHJpeEFycmF5OiBBcnJheUxpa2U8bnVtYmVyPik6IHZvaWQ7XG4gIHNldFNwZWVkKHNwZWVkOiBudW1iZXIpOiB2b2lkO1xuICBzZXRSYW5kb21TZWVkKHNlZWQ6IG51bWJlcik6IHZvaWQ7XG59O1xuXG50eXBlIEVmZmVrc2VlckNvbnRleHQgPSB7XG4gIHVwZGF0ZShkZWx0YUZyYW1lcz86IG51bWJlcik6IHZvaWQ7XG4gIHNldFByb2plY3Rpb25NYXRyaXgobWF0cml4QXJyYXk6IEFycmF5TGlrZTxudW1iZXI+KTogdm9pZDtcbiAgc2V0Q2FtZXJhTWF0cml4KG1hdHJpeEFycmF5OiBBcnJheUxpa2U8bnVtYmVyPik6IHZvaWQ7XG4gIGRyYXcoKTogdm9pZDtcbiAgY29uZmlndXJlU3VyZmFjZT86IChvcHRpb25zPzoge1xuICAgIHdpZHRoPzogbnVtYmVyO1xuICAgIGhlaWdodD86IG51bWJlcjtcbiAgICBjb2xvckZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQ7XG4gICAgZGVwdGhGb3JtYXQ/OiBHUFVUZXh0dXJlRm9ybWF0O1xuICAgIGFscGhhTW9kZT86IEdQVUNhbnZhc0FscGhhTW9kZTtcbiAgICBlbmFibGVQcmVtdWx0aXBsaWVkQWxwaGE/OiBib29sZWFuO1xuICB9KSA9PiB2b2lkO1xuICBkcmF3VG9SZW5kZXJQYXNzPzogKFxuICAgIHJlbmRlclBhc3NFbmNvZGVyOiBHUFVSZW5kZXJQYXNzRW5jb2RlcixcbiAgICBvcHRpb25zPzogeyBjb2xvckZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQ7IGRlcHRoRm9ybWF0PzogR1BVVGV4dHVyZUZvcm1hdCB9XG4gICkgPT4gdm9pZDtcbiAgbG9hZEVmZmVjdChkYXRhOiBzdHJpbmcgfCBBcnJheUJ1ZmZlciwgc2NhbGU/OiBudW1iZXIpOiBQcm9taXNlPEVmZmVrc2VlckVmZmVjdD47XG4gIGxvYWRFZmZlY3RQYWNrYWdlKGRhdGE6IHN0cmluZyB8IEFycmF5QnVmZmVyLCBVbnppcDogdW5rbm93biwgc2NhbGU/OiBudW1iZXIpOiBQcm9taXNlPEVmZmVrc2VlckVmZmVjdD47XG4gIHJlbGVhc2VFZmZlY3QoZWZmZWN0OiBFZmZla3NlZXJFZmZlY3QpOiB2b2lkO1xuICByZWxlYXNlPzogKCkgPT4gdm9pZDtcbiAgcGxheShlZmZlY3Q6IEVmZmVrc2VlckVmZmVjdCwgeD86IG51bWJlciwgeT86IG51bWJlciwgej86IG51bWJlcik6IEVmZmVrc2VlckhhbmRsZSB8IG51bGw7XG4gIHNldFNvdW5kVm9sdW1lPzogKHZvbHVtZTogbnVtYmVyKSA9PiB2b2lkO1xuICByZXN1bWVTb3VuZD86ICgpID0+IFByb21pc2U8dm9pZD47XG4gIHBhdXNlU291bmQ/OiAoKSA9PiB2b2lkO1xuICBzZXRSZXN0b3JhdGlvbk9mU3RhdGVzRmxhZz86IChmbGFnOiBib29sZWFuKSA9PiB2b2lkO1xuICBnZXRMYXN0V2ViR1BVRXJyb3I/OiAoKSA9PiBzdHJpbmcgfCB1bmRlZmluZWQ7XG59O1xuXG50eXBlIEVmZmVrc2Vlck1vZHVsZSA9IHtcbiAgaW5pdFJ1bnRpbWUoXG4gICAgb3B0aW9uczpcbiAgICAgIHwgeyBiYWNrZW5kOiAnd2ViZ2wnOyB3YXNtUGF0aD86IHN0cmluZzsgc2NyaXB0UGF0aD86IHN0cmluZyB9XG4gICAgICB8IHsgYmFja2VuZDogJ3dlYmdwdSc7IGRldmljZT86IEdQVURldmljZTsgd2FzbVBhdGg/OiBzdHJpbmc7IHNjcmlwdFBhdGg/OiBzdHJpbmcgfVxuICApOiBQcm9taXNlPHZvaWQ+O1xuICBjcmVhdGVDb250ZXh0KFxuICAgIG9wdGlvbnM6XG4gICAgICB8IHtcbiAgICAgICAgICBiYWNrZW5kOiAnd2ViZ2wnO1xuICAgICAgICAgIGdyYXBoaWNzQ29udGV4dDogV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dDtcbiAgICAgICAgICBlbmFibGVQcmVtdWx0aXBsaWVkQWxwaGE/OiBib29sZWFuO1xuICAgICAgICB9XG4gICAgICB8IHtcbiAgICAgICAgICBiYWNrZW5kOiAnd2ViZ3B1JztcbiAgICAgICAgICBjYW52YXM/OiBIVE1MQ2FudmFzRWxlbWVudCB8IE9mZnNjcmVlbkNhbnZhcztcbiAgICAgICAgICBjYW52YXNDb250ZXh0PzogR1BVQ2FudmFzQ29udGV4dDtcbiAgICAgICAgICBkZXZpY2U/OiBHUFVEZXZpY2U7XG4gICAgICAgICAgY29sb3JGb3JtYXQ/OiBHUFVUZXh0dXJlRm9ybWF0O1xuICAgICAgICAgIGRlcHRoRm9ybWF0PzogR1BVVGV4dHVyZUZvcm1hdDtcbiAgICAgICAgICB3aWR0aD86IG51bWJlcjtcbiAgICAgICAgICBoZWlnaHQ/OiBudW1iZXI7XG4gICAgICAgICAgZW5hYmxlUHJlbXVsdGlwbGllZEFscGhhPzogYm9vbGVhbjtcbiAgICAgICAgfVxuICApOiBQcm9taXNlPEVmZmVrc2VlckNvbnRleHQ+O1xuICByZWxlYXNlQ29udGV4dChjb250ZXh0OiBFZmZla3NlZXJDb250ZXh0KTogdm9pZDtcbiAgc2V0SW1hZ2VDcm9zc09yaWdpbihjcm9zc09yaWdpbjogc3RyaW5nKTogdm9pZDtcbn07XG5cbnR5cGUgRWZmZWtzZWVyQmFja2VuZCA9ICd3ZWJnbCcgfCAnd2ViZ3B1JztcbnR5cGUgV2ViR1BVRXh0ZXJuYWxSZW5kZXJQYXNzT3B0aW9ucyA9IHsgY29sb3JGb3JtYXQ/OiBHUFVUZXh0dXJlRm9ybWF0OyBkZXB0aEZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQgfTtcblxuZXhwb3J0IGNsYXNzIEVmZmVrc2VlckNvbXBvbmVudCBleHRlbmRzIENvbXBvbmVudCB7XG4gIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgQU5JTUFUSU9OX0VWRU5UX1BMQVkgPSAwO1xuICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IEFOSU1BVElPTl9FVkVOVF9QQVVTRSA9IDE7XG4gIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgQU5JTUFUSU9OX0VWRU5UX0VORCA9IDI7XG4gIHB1YmxpYyBzdGF0aWMgVW56aXA/OiBhbnk7XG4gIHB1YmxpYyBzdGF0aWMgd2FzbU1vZHVsZVVyaT86IHN0cmluZztcbiAgcHVibGljIHN0YXRpYyBuYXRpdmVTY3JpcHRVcmk/OiBzdHJpbmc7XG4gIHB1YmxpYyBzdGF0aWMgd2FzbU1vZHVsZVVyaVdlYkdMPzogc3RyaW5nO1xuICBwdWJsaWMgc3RhdGljIG5hdGl2ZVNjcmlwdFVyaVdlYkdMPzogc3RyaW5nO1xuICBwdWJsaWMgc3RhdGljIHdhc21Nb2R1bGVVcmlXZWJHUFU/OiBzdHJpbmc7XG4gIHB1YmxpYyBzdGF0aWMgbmF0aXZlU2NyaXB0VXJpV2ViR1BVPzogc3RyaW5nO1xuICBwdWJsaWMgdXJpPzogc3RyaW5nO1xuICBwdWJsaWMgYXJyYXlCdWZmZXI/OiBBcnJheUJ1ZmZlcjtcbiAgcHVibGljIHR5cGUgPSAnZWZrJztcbiAgcHVibGljIHBsYXlKdXN0QWZ0ZXJMb2FkZWQgPSBmYWxzZTtcbiAgcHVibGljIGlzTG9vcCA9IGZhbHNlO1xuICBwdWJsaWMgaXNQYXVzZSA9IGZhbHNlO1xuICBwdWJsaWMgcmFuZG9tU2VlZCA9IC0xO1xuICBwdWJsaWMgaXNJbWFnZUxvYWRXaXRoQ3JlZGVudGlhbCA9IGZhbHNlO1xuICBwdWJsaWMgaXNTb3VuZEVuYWJsZWQgPSBmYWxzZTtcbiAgcHVibGljIGF1dG9SZXN1bWVTb3VuZEJ5VXNlckdlc3R1cmUgPSB0cnVlO1xuXG4gIHByaXZhdGUgX19lZmZlY3Q/OiBFZmZla3NlZXJFZmZlY3Q7XG4gIHByaXZhdGUgX19jb250ZXh0PzogRWZmZWtzZWVyQ29udGV4dDtcbiAgcHJpdmF0ZSBfX2hhbmRsZT86IEVmZmVrc2VlckhhbmRsZTtcbiAgcHJpdmF0ZSBfX3NwZWVkID0gMTtcbiAgcHJpdmF0ZSBfX3RpbWVyPzogYW55O1xuICBwcml2YXRlIF9faXNJbml0aWFsaXplZCA9IGZhbHNlO1xuICBwcml2YXRlIF9faXNEZXN0cm95ZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2xvYWRQcm9taXNlPzogUHJvbWlzZTxib29sZWFuPjtcbiAgcHJpdmF0ZSBfX3JlcG9ydGVkTWlzc2luZ01vZHVsZSA9IGZhbHNlO1xuICBwcml2YXRlIF9fYXV0b1Jlc3VtZVNvdW5kRXZlbnRUYXJnZXQ/OiBFdmVudFRhcmdldDtcbiAgcHJpdmF0ZSBfX2F1dG9SZXN1bWVTb3VuZEV2ZW50SGFuZGxlcj86IEV2ZW50TGlzdGVuZXI7XG4gIHByaXZhdGUgX193ZWJHcHVTdXJmYWNlV2lkdGggPSAtMTtcbiAgcHJpdmF0ZSBfX3dlYkdwdVN1cmZhY2VIZWlnaHQgPSAtMTtcbiAgcHJpdmF0ZSBfX3dlYkdwdVN1cmZhY2VDb2xvckZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQ7XG4gIHByaXZhdGUgX193ZWJHcHVTdXJmYWNlRGVwdGhGb3JtYXQ/OiBHUFVUZXh0dXJlRm9ybWF0O1xuICBwcml2YXRlIHN0YXRpYyBfX3J1bnRpbWVJbml0aWFsaXphdGlvblByb21pc2U/OiBQcm9taXNlPHZvaWQ+O1xuICBwcml2YXRlIHN0YXRpYyBfX3J1bnRpbWVJbml0aWFsaXphdGlvbktleT86IHN0cmluZztcbiAgcHJpdmF0ZSBzdGF0aWMgX193ZWJHcHVEZXZpY2VJZHM6IFdlYWtNYXA8R1BVRGV2aWNlLCBudW1iZXI+ID0gbmV3IFdlYWtNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX193ZWJHcHVEZXZpY2VJZENvdW50ID0gMDtcbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBfaWRlbnRpdHlNYXRyaXhfMDogTXV0YWJsZU1hdHJpeDQ0ID0gTXV0YWJsZU1hdHJpeDQ0LmlkZW50aXR5KCk7XG4gIHByaXZhdGUgc3RhdGljIF9fdG1wX2lkZW50aXR5TWF0cml4XzE6IE11dGFibGVNYXRyaXg0NCA9IE11dGFibGVNYXRyaXg0NC5pZGVudGl0eSgpO1xuXG4gIHN0YXRpYyBnZXQgY29tcG9uZW50VElEKCkge1xuICAgIHJldHVybiBXZWxsS25vd25Db21wb25lbnRUSURzLkVmZmVrc2VlckNvbXBvbmVudFRJRDtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0RWZmZWtzZWVyTW9kdWxlKCk6IEVmZmVrc2Vlck1vZHVsZSB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgZ2xvYmFsID0gZ2xvYmFsVGhpcyBhcyB0eXBlb2YgZ2xvYmFsVGhpcyAmIHsgZWZmZWtzZWVyPzogRWZmZWtzZWVyTW9kdWxlIH07XG4gICAgcmV0dXJuIGdsb2JhbC5lZmZla3NlZXI7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2dldFdlYkdwdURldmljZUlkKGRldmljZT86IEdQVURldmljZSk6IG51bWJlciB7XG4gICAgaWYgKGRldmljZSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gLTE7XG4gICAgfVxuICAgIGxldCBpZCA9IEVmZmVrc2VlckNvbXBvbmVudC5fX3dlYkdwdURldmljZUlkcy5nZXQoZGV2aWNlKTtcbiAgICBpZiAoaWQgPT0gbnVsbCkge1xuICAgICAgaWQgPSArK0VmZmVrc2VlckNvbXBvbmVudC5fX3dlYkdwdURldmljZUlkQ291bnQ7XG4gICAgICBFZmZla3NlZXJDb21wb25lbnQuX193ZWJHcHVEZXZpY2VJZHMuc2V0KGRldmljZSwgaWQpO1xuICAgIH1cbiAgICByZXR1cm4gaWQ7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2dldFJ1bnRpbWVVcmlzKGJhY2tlbmQ6IEVmZmVrc2VlckJhY2tlbmQpOiB7IHdhc21QYXRoPzogc3RyaW5nOyBzY3JpcHRQYXRoPzogc3RyaW5nIH0ge1xuICAgIGlmIChiYWNrZW5kID09PSAnd2ViZ3B1Jykge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgd2FzbVBhdGg6IEVmZmVrc2VlckNvbXBvbmVudC53YXNtTW9kdWxlVXJpV2ViR1BVID8/IEVmZmVrc2VlckNvbXBvbmVudC53YXNtTW9kdWxlVXJpLFxuICAgICAgICBzY3JpcHRQYXRoOiBFZmZla3NlZXJDb21wb25lbnQubmF0aXZlU2NyaXB0VXJpV2ViR1BVID8/IEVmZmVrc2VlckNvbXBvbmVudC5uYXRpdmVTY3JpcHRVcmksXG4gICAgICB9O1xuICAgIH1cbiAgICByZXR1cm4ge1xuICAgICAgd2FzbVBhdGg6IEVmZmVrc2VlckNvbXBvbmVudC53YXNtTW9kdWxlVXJpV2ViR0wgPz8gRWZmZWtzZWVyQ29tcG9uZW50Lndhc21Nb2R1bGVVcmksXG4gICAgICBzY3JpcHRQYXRoOiBFZmZla3NlZXJDb21wb25lbnQubmF0aXZlU2NyaXB0VXJpV2ViR0wgPz8gRWZmZWtzZWVyQ29tcG9uZW50Lm5hdGl2ZVNjcmlwdFVyaSxcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgYXN5bmMgX19pbml0aWFsaXplUnVudGltZShcbiAgICBlZmZla3NlZXJNb2R1bGU6IEVmZmVrc2Vlck1vZHVsZSxcbiAgICBiYWNrZW5kOiBFZmZla3NlZXJCYWNrZW5kLFxuICAgIGRldmljZT86IEdQVURldmljZVxuICApOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCB7IHdhc21QYXRoLCBzY3JpcHRQYXRoIH0gPSBFZmZla3NlZXJDb21wb25lbnQuX19nZXRSdW50aW1lVXJpcyhiYWNrZW5kKTtcbiAgICBjb25zdCBydW50aW1lSW5pdGlhbGl6YXRpb25LZXkgPSBgJHtiYWNrZW5kfVxcbiR7d2FzbVBhdGggPz8gJyd9XFxuJHtzY3JpcHRQYXRoID8/ICcnfVxcbiR7RWZmZWtzZWVyQ29tcG9uZW50Ll9fZ2V0V2ViR3B1RGV2aWNlSWQoZGV2aWNlKX1gO1xuICAgIGlmIChcbiAgICAgIEVmZmVrc2VlckNvbXBvbmVudC5fX3J1bnRpbWVJbml0aWFsaXphdGlvblByb21pc2UgPT0gbnVsbCB8fFxuICAgICAgRWZmZWtzZWVyQ29tcG9uZW50Ll9fcnVudGltZUluaXRpYWxpemF0aW9uS2V5ICE9PSBydW50aW1lSW5pdGlhbGl6YXRpb25LZXlcbiAgICApIHtcbiAgICAgIEVmZmVrc2VlckNvbXBvbmVudC5fX3J1bnRpbWVJbml0aWFsaXphdGlvbktleSA9IHJ1bnRpbWVJbml0aWFsaXphdGlvbktleTtcbiAgICAgIEVmZmVrc2VlckNvbXBvbmVudC5fX3J1bnRpbWVJbml0aWFsaXphdGlvblByb21pc2UgPSBlZmZla3NlZXJNb2R1bGVcbiAgICAgICAgLmluaXRSdW50aW1lKFxuICAgICAgICAgIGJhY2tlbmQgPT09ICd3ZWJncHUnXG4gICAgICAgICAgICA/IHtcbiAgICAgICAgICAgICAgICBiYWNrZW5kLFxuICAgICAgICAgICAgICAgIGRldmljZSxcbiAgICAgICAgICAgICAgICB3YXNtUGF0aCxcbiAgICAgICAgICAgICAgICBzY3JpcHRQYXRoLFxuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICA6IHtcbiAgICAgICAgICAgICAgICBiYWNrZW5kLFxuICAgICAgICAgICAgICAgIHdhc21QYXRoLFxuICAgICAgICAgICAgICAgIHNjcmlwdFBhdGgsXG4gICAgICAgICAgICAgIH1cbiAgICAgICAgKVxuICAgICAgICAuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgICAgIEVmZmVrc2VlckNvbXBvbmVudC5fX3J1bnRpbWVJbml0aWFsaXphdGlvblByb21pc2UgPSB1bmRlZmluZWQ7XG4gICAgICAgICAgdGhyb3cgZXJyb3I7XG4gICAgICAgIH0pO1xuICAgIH1cbiAgICBhd2FpdCBFZmZla3NlZXJDb21wb25lbnQuX19ydW50aW1lSW5pdGlhbGl6YXRpb25Qcm9taXNlO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19mb3JtYXRFcnJvcihlcnJvcjogdW5rbm93bik6IHN0cmluZyB7XG4gICAgaWYgKGVycm9yIGluc3RhbmNlb2YgRXJyb3IpIHtcbiAgICAgIHJldHVybiBlcnJvci5tZXNzYWdlO1xuICAgIH1cbiAgICByZXR1cm4gU3RyaW5nKGVycm9yKTtcbiAgfVxuXG4gIGNhbmNlbExvb3AoKSB7XG4gICAgY2xlYXJJbnRlcnZhbCh0aGlzLl9fdGltZXIgYXMgbnVtYmVyKTtcbiAgfVxuXG4gIGlzUGxheSgpOiBib29sZWFuIHtcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2hhbmRsZSkpIHtcbiAgICAgIGlmICh0aGlzLl9faGFuZGxlLmV4aXN0cykge1xuICAgICAgICByZXR1cm4gIXRoaXMuaXNQYXVzZTtcbiAgICAgIH1cbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgcGxheSgpIHtcbiAgICBpZiAoSXMubm90LmV4aXN0KHRoaXMuX19jb250ZXh0KSkge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybignTm8gRWZmZWtzZWVyIGNvbnRleHQgeWV0Jyk7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmIChJcy5ub3QuZXhpc3QodGhpcy5fX2VmZmVjdCkpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oJ05vIEVmZmVrc2VlciBlZmZlY3QgeWV0Jyk7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgdGhpcy5zdG9wKCk7XG4gICAgdGhpcy5pc1BhdXNlID0gZmFsc2U7XG5cbiAgICB0aGlzLl9faGFuZGxlID0gdGhpcy5fX2NvbnRleHQucGxheSh0aGlzLl9fZWZmZWN0LCAwLCAwLCAwKSA/PyB1bmRlZmluZWQ7XG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19oYW5kbGUpICYmIHRoaXMucmFuZG9tU2VlZCA+IDApIHtcbiAgICAgIHRoaXMuX19oYW5kbGUuc2V0UmFuZG9tU2VlZCh0aGlzLnJhbmRvbVNlZWQpO1xuICAgIH1cblxuICAgIC8vIGlmICh0aGlzLmlzTG9vcCkge1xuICAgIC8vICAgdGhpcy5fX3RpbWVyID0gc2V0VGltZW91dCgoKSA9PiB7XG4gICAgLy8gICAgIHRoaXMucGxheSgpO1xuICAgIC8vICAgfSwgNTAwKTtcbiAgICAvLyB9XG4gICAgcmV0dXJuIElzLmV4aXN0KHRoaXMuX19oYW5kbGUpO1xuICB9XG5cbiAgY29udGludWUoKSB7XG4gICAgdGhpcy5pc1BhdXNlID0gZmFsc2U7XG4gIH1cblxuICBwYXVzZSgpIHtcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2hhbmRsZSkpIHtcbiAgICAgIHRoaXMuaXNQYXVzZSA9IHRydWU7XG4gICAgICBjbGVhckludGVydmFsKHRoaXMuX190aW1lciEpO1xuICAgIH1cbiAgfVxuXG4gIHN0b3AoKSB7XG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19oYW5kbGUpKSB7XG4gICAgICB0aGlzLl9faGFuZGxlLnN0b3AoKTtcbiAgICAgIHRoaXMuaXNQYXVzZSA9IHRydWU7XG4gICAgICBjbGVhckludGVydmFsKHRoaXMuX190aW1lciEpO1xuICAgIH1cbiAgfVxuXG4gIHNldCBwbGF5U3BlZWQodmFsKSB7XG4gICAgaWYgKHRoaXMuX19oYW5kbGUpIHtcbiAgICAgIHRoaXMuX19oYW5kbGUuc2V0U3BlZWQodmFsKTtcbiAgICB9XG4gICAgdGhpcy5fX3NwZWVkID0gdmFsO1xuICB9XG5cbiAgZ2V0IHBsYXlTcGVlZCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NwZWVkO1xuICB9XG5cbiAgc2V0U291bmRWb2x1bWUodm9sdW1lOiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLl9fY29udGV4dD8uc2V0U291bmRWb2x1bWU/Lih2b2x1bWUpO1xuICB9XG5cbiAgYXN5bmMgcmVzdW1lU291bmQoKTogUHJvbWlzZTxib29sZWFuPiB7XG4gICAgdGhpcy5pc1NvdW5kRW5hYmxlZCA9IHRydWU7XG4gICAgdGhpcy5fX3VucmVnaXN0ZXJBdXRvUmVzdW1lU291bmRCeVVzZXJHZXN0dXJlKCk7XG4gICAgaWYgKElzLm5vdC5leGlzdCh0aGlzLl9fY29udGV4dD8ucmVzdW1lU291bmQpKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGF3YWl0IHRoaXMuX19jb250ZXh0LnJlc3VtZVNvdW5kKCk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICBwYXVzZVNvdW5kKCk6IHZvaWQge1xuICAgIHRoaXMuaXNTb3VuZEVuYWJsZWQgPSBmYWxzZTtcbiAgICB0aGlzLl9fdW5yZWdpc3RlckF1dG9SZXN1bWVTb3VuZEJ5VXNlckdlc3R1cmUoKTtcbiAgICB0aGlzLl9fY29udGV4dD8ucGF1c2VTb3VuZD8uKCk7XG4gIH1cblxuICBwcml2YXRlIF9fcmVnaXN0ZXJBdXRvUmVzdW1lU291bmRCeVVzZXJHZXN0dXJlKCk6IHZvaWQge1xuICAgIGlmIChcbiAgICAgICF0aGlzLmF1dG9SZXN1bWVTb3VuZEJ5VXNlckdlc3R1cmUgfHxcbiAgICAgIHRoaXMuaXNTb3VuZEVuYWJsZWQgfHxcbiAgICAgIElzLm5vdC5leGlzdCh0aGlzLl9fY29udGV4dD8ucmVzdW1lU291bmQpIHx8XG4gICAgICBJcy5leGlzdCh0aGlzLl9fYXV0b1Jlc3VtZVNvdW5kRXZlbnRIYW5kbGVyKVxuICAgICkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGxldCBldmVudFRhcmdldDogRXZlbnRUYXJnZXQgfCB1bmRlZmluZWQ7XG4gICAgaWYgKHRoaXMuX19nZXRCYWNrZW5kKCkgPT09ICd3ZWJncHUnKSB7XG4gICAgICBldmVudFRhcmdldCA9IHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdwdURldmljZVdyYXBwZXIoKS5jYW52YXM7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IGdsdyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgICBldmVudFRhcmdldCA9IGdsdz8uY2FudmFzO1xuICAgIH1cbiAgICBldmVudFRhcmdldCA/Pz0gdHlwZW9mIHdpbmRvdyAhPT0gJ3VuZGVmaW5lZCcgPyB3aW5kb3cgOiB1bmRlZmluZWQ7XG4gICAgaWYgKElzLm5vdC5leGlzdChldmVudFRhcmdldCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLl9fYXV0b1Jlc3VtZVNvdW5kRXZlbnRUYXJnZXQgPSBldmVudFRhcmdldDtcbiAgICB0aGlzLl9fYXV0b1Jlc3VtZVNvdW5kRXZlbnRIYW5kbGVyID0gKCkgPT4ge1xuICAgICAgdm9pZCB0aGlzLl9fcmVzdW1lU291bmRCeVVzZXJHZXN0dXJlKCk7XG4gICAgfTtcblxuICAgIGV2ZW50VGFyZ2V0LmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgdGhpcy5fX2F1dG9SZXN1bWVTb3VuZEV2ZW50SGFuZGxlciwgeyBvbmNlOiB0cnVlIH0pO1xuICAgIGV2ZW50VGFyZ2V0LmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCB0aGlzLl9fYXV0b1Jlc3VtZVNvdW5kRXZlbnRIYW5kbGVyLCB7IG9uY2U6IHRydWUgfSk7XG4gICAgZXZlbnRUYXJnZXQuYWRkRXZlbnRMaXN0ZW5lcigndG91Y2hzdGFydCcsIHRoaXMuX19hdXRvUmVzdW1lU291bmRFdmVudEhhbmRsZXIsIHsgb25jZTogdHJ1ZSwgcGFzc2l2ZTogdHJ1ZSB9KTtcbiAgfVxuXG4gIHByaXZhdGUgX191bnJlZ2lzdGVyQXV0b1Jlc3VtZVNvdW5kQnlVc2VyR2VzdHVyZSgpOiB2b2lkIHtcbiAgICBpZiAoSXMubm90LmV4aXN0KHRoaXMuX19hdXRvUmVzdW1lU291bmRFdmVudFRhcmdldCkgfHwgSXMubm90LmV4aXN0KHRoaXMuX19hdXRvUmVzdW1lU291bmRFdmVudEhhbmRsZXIpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5fX2F1dG9SZXN1bWVTb3VuZEV2ZW50VGFyZ2V0LnJlbW92ZUV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgdGhpcy5fX2F1dG9SZXN1bWVTb3VuZEV2ZW50SGFuZGxlcik7XG4gICAgdGhpcy5fX2F1dG9SZXN1bWVTb3VuZEV2ZW50VGFyZ2V0LnJlbW92ZUV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCB0aGlzLl9fYXV0b1Jlc3VtZVNvdW5kRXZlbnRIYW5kbGVyKTtcbiAgICB0aGlzLl9fYXV0b1Jlc3VtZVNvdW5kRXZlbnRUYXJnZXQucmVtb3ZlRXZlbnRMaXN0ZW5lcigndG91Y2hzdGFydCcsIHRoaXMuX19hdXRvUmVzdW1lU291bmRFdmVudEhhbmRsZXIpO1xuICAgIHRoaXMuX19hdXRvUmVzdW1lU291bmRFdmVudFRhcmdldCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fYXV0b1Jlc3VtZVNvdW5kRXZlbnRIYW5kbGVyID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBfX3Jlc3VtZVNvdW5kQnlVc2VyR2VzdHVyZSgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLl9fdW5yZWdpc3RlckF1dG9SZXN1bWVTb3VuZEJ5VXNlckdlc3R1cmUoKTtcbiAgICBpZiAodGhpcy5fX2lzRGVzdHJveWVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgc2hvdWxkUmVwbGF5ID0gdGhpcy5wbGF5SnVzdEFmdGVyTG9hZGVkICYmICF0aGlzLmlzTG9vcDtcbiAgICBjb25zdCByZXN1bWVkID0gYXdhaXQgdGhpcy5yZXN1bWVTb3VuZCgpO1xuICAgIGlmICghcmVzdW1lZCB8fCB0aGlzLl9faXNEZXN0cm95ZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKHNob3VsZFJlcGxheSkge1xuICAgICAgdGhpcy5zdG9wKCk7XG4gICAgICB0aGlzLnBsYXkoKTtcbiAgICB9XG4gIH1cblxuICBzZXRUaW1lKHRhcmdldFNlYzogU2Vjb25kKSB7XG4gICAgaWYgKCF0aGlzLnBsYXkoKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBpZiAoSXMubm90LmV4aXN0KHRoaXMuX19jb250ZXh0KSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIGxldCB0aW1lID0gMDtcbiAgICBjb25zdCBvbmVUaW1lID0gMC4wMTY2O1xuICAgIHRpbWUgPSBvbmVUaW1lO1xuICAgIHdoaWxlICh0aW1lIDw9IHRhcmdldFNlYykge1xuICAgICAgdGhpcy5fX2NvbnRleHQudXBkYXRlKHRpbWUgLyBvbmVUaW1lKTtcbiAgICAgIHRpbWUgKz0gb25lVGltZTtcbiAgICAgIGlmICh0YXJnZXRTZWMgPCB0aW1lKSB7XG4gICAgICAgIGNvbnN0IGV4Y2VlZGVkU2VjID0gdGFyZ2V0U2VjIC0gdGltZTtcbiAgICAgICAgY29uc3QgcmVtYWluU2VjID0gb25lVGltZSAtIGV4Y2VlZGVkU2VjO1xuICAgICAgICB0aGlzLl9fY29udGV4dC51cGRhdGUocmVtYWluU2VjIC8gb25lVGltZSk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMucGF1c2UoKTtcblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgc2V0IHRyYW5zbGF0ZSh2ZWM6IElWZWN0b3IzKSB7XG4gICAgaWYgKHRoaXMuX19oYW5kbGUpIHtcbiAgICAgIHRoaXMuX19oYW5kbGUuc2V0TG9jYXRpb24odmVjLngsIHZlYy55LCB2ZWMueik7XG4gICAgfVxuICAgIHRoaXMuZW50aXR5LnRyeVRvR2V0VHJhbnNmb3JtKCkhLmxvY2FsUG9zaXRpb24gPSB2ZWM7XG4gIH1cblxuICBnZXQgdHJhbnNsYXRlKCkge1xuICAgIHJldHVybiB0aGlzLmVudGl0eS50cnlUb0dldFRyYW5zZm9ybSgpIS5sb2NhbFBvc2l0aW9uO1xuICB9XG5cbiAgc2V0IHJvdGF0ZSh2ZWM6IElWZWN0b3IzKSB7XG4gICAgaWYgKHRoaXMuX19oYW5kbGUpIHtcbiAgICAgIHRoaXMuX19oYW5kbGUuc2V0Um90YXRpb24odmVjLngsIHZlYy55LCB2ZWMueik7XG4gICAgfVxuICAgIHRoaXMuZW50aXR5LnRyeVRvR2V0VHJhbnNmb3JtKCkhLmxvY2FsRXVsZXJBbmdsZXMgPSB2ZWM7XG4gIH1cblxuICBnZXQgcm90YXRlKCkge1xuICAgIHJldHVybiB0aGlzLmVudGl0eS50cnlUb0dldFRyYW5zZm9ybSgpIS5sb2NhbEV1bGVyQW5nbGVzO1xuICB9XG5cbiAgc2V0IHNjYWxlKHZlYzogSVZlY3RvcjMpIHtcbiAgICBpZiAodGhpcy5fX2hhbmRsZSkge1xuICAgICAgdGhpcy5fX2hhbmRsZS5zZXRTY2FsZSh2ZWMueCwgdmVjLnksIHZlYy56KTtcbiAgICB9XG4gICAgdGhpcy5lbnRpdHkudHJ5VG9HZXRUcmFuc2Zvcm0oKSEubG9jYWxTY2FsZSA9IHZlYztcbiAgfVxuXG4gIGdldCBzY2FsZSgpIHtcbiAgICByZXR1cm4gdGhpcy5lbnRpdHkudHJ5VG9HZXRUcmFuc2Zvcm0oKSEubG9jYWxTY2FsZTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRCYWNrZW5kKCk6IEVmZmVrc2VlckJhY2tlbmQge1xuICAgIHJldHVybiBSZW5kZXJCYWNrZW5kLmlzV2ViR3B1QmFja2VuZCh0aGlzLl9fZW5naW5lLnJlbmRlckJhY2tlbmQpID8gJ3dlYmdwdScgOiAnd2ViZ2wnO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldFdlYkdwdURldmljZSgpOiBHUFVEZXZpY2UgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9fZ2V0QmFja2VuZCgpICE9PSAnd2ViZ3B1Jykge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdwdURldmljZVdyYXBwZXIoKS5ncHVEZXZpY2U7XG4gIH1cblxuICBwcmVwYXJlV2ViR1BVUmVuZGVyaW5nKG9wdGlvbnM/OiBXZWJHUFVFeHRlcm5hbFJlbmRlclBhc3NPcHRpb25zKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX19nZXRCYWNrZW5kKCkgIT09ICd3ZWJncHUnIHx8IElzLm5vdC5leGlzdCh0aGlzLl9fY29udGV4dD8uY29uZmlndXJlU3VyZmFjZSkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCB3ZWJHcHVEZXZpY2VXcmFwcGVyID0gdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR3B1RGV2aWNlV3JhcHBlcigpO1xuICAgIGNvbnN0IHdpZHRoID0gd2ViR3B1RGV2aWNlV3JhcHBlci5jYW52YXMud2lkdGg7XG4gICAgY29uc3QgaGVpZ2h0ID0gd2ViR3B1RGV2aWNlV3JhcHBlci5jYW52YXMuaGVpZ2h0O1xuICAgIGlmIChcbiAgICAgIHRoaXMuX193ZWJHcHVTdXJmYWNlV2lkdGggPT09IHdpZHRoICYmXG4gICAgICB0aGlzLl9fd2ViR3B1U3VyZmFjZUhlaWdodCA9PT0gaGVpZ2h0ICYmXG4gICAgICB0aGlzLl9fd2ViR3B1U3VyZmFjZUNvbG9yRm9ybWF0ID09PSBvcHRpb25zPy5jb2xvckZvcm1hdCAmJlxuICAgICAgdGhpcy5fX3dlYkdwdVN1cmZhY2VEZXB0aEZvcm1hdCA9PT0gb3B0aW9ucz8uZGVwdGhGb3JtYXRcbiAgICApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLl9fY29udGV4dC5jb25maWd1cmVTdXJmYWNlKHtcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgY29sb3JGb3JtYXQ6IG9wdGlvbnM/LmNvbG9yRm9ybWF0LFxuICAgICAgZGVwdGhGb3JtYXQ6IG9wdGlvbnM/LmRlcHRoRm9ybWF0LFxuICAgICAgZW5hYmxlUHJlbXVsdGlwbGllZEFscGhhOiB0cnVlLFxuICAgIH0pO1xuICAgIHRoaXMuX193ZWJHcHVTdXJmYWNlV2lkdGggPSB3aWR0aDtcbiAgICB0aGlzLl9fd2ViR3B1U3VyZmFjZUhlaWdodCA9IGhlaWdodDtcbiAgICB0aGlzLl9fd2ViR3B1U3VyZmFjZUNvbG9yRm9ybWF0ID0gb3B0aW9ucz8uY29sb3JGb3JtYXQ7XG4gICAgdGhpcy5fX3dlYkdwdVN1cmZhY2VEZXB0aEZvcm1hdCA9IG9wdGlvbnM/LmRlcHRoRm9ybWF0O1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBfX2NyZWF0ZUVmZmVrc2VlckNvbnRleHQoZWZmZWtzZWVyTW9kdWxlOiBFZmZla3NlZXJNb2R1bGUpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICBpZiAoSXMubm90LmV4aXN0KHRoaXMudXJpKSAmJiBJcy5ub3QuZXhpc3QodGhpcy5hcnJheUJ1ZmZlcikpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgYmFja2VuZCA9IHRoaXMuX19nZXRCYWNrZW5kKCk7XG4gICAgZWZmZWtzZWVyTW9kdWxlLnNldEltYWdlQ3Jvc3NPcmlnaW4odGhpcy5pc0ltYWdlTG9hZFdpdGhDcmVkZW50aWFsID8gJ3VzZS1jcmVkZW50aWFscycgOiAnJyk7XG5cbiAgICBpZiAoYmFja2VuZCA9PT0gJ3dlYmdwdScpIHtcbiAgICAgIGNvbnN0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgICAgY29uc3Qgd2ViR3B1RGV2aWNlV3JhcHBlciA9IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHcHVEZXZpY2VXcmFwcGVyKCk7XG4gICAgICBjb25zdCB7IGNvbG9yRm9ybWF0LCBkZXB0aEZvcm1hdCB9ID0gd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmdldEVmZmVrc2VlclJlbmRlclBhc3NPcHRpb25zKHRoaXMuX19lbmdpbmUpO1xuICAgICAgY29uc3QgY2FudmFzQ29udGV4dCA9IHdlYkdwdURldmljZVdyYXBwZXIuY29udGV4dDtcbiAgICAgIGNvbnN0IGNhbnZhc1NpemUgPSB7XG4gICAgICAgIHdpZHRoOiB3ZWJHcHVEZXZpY2VXcmFwcGVyLmNhbnZhcy53aWR0aCxcbiAgICAgICAgaGVpZ2h0OiB3ZWJHcHVEZXZpY2VXcmFwcGVyLmNhbnZhcy5oZWlnaHQsXG4gICAgICB9O1xuICAgICAgY29uc3QgZXh0ZXJuYWxDYW52YXNDb250ZXh0ID0ge1xuICAgICAgICBjYW52YXM6IGNhbnZhc1NpemUsXG4gICAgICAgIGNvbmZpZ3VyZTogKF9jb25maWd1cmF0aW9uOiBHUFVDYW52YXNDb25maWd1cmF0aW9uKSA9PiB7XG4gICAgICAgICAgLy8gUmhvZG9uaXRlIG93bnMgdGhlIHN3YXBjaGFpbiBjb25maWd1cmF0aW9uLlxuICAgICAgICB9LFxuICAgICAgICB1bmNvbmZpZ3VyZTogY2FudmFzQ29udGV4dC51bmNvbmZpZ3VyZT8uYmluZChjYW52YXNDb250ZXh0KSxcbiAgICAgICAgZ2V0Q3VycmVudFRleHR1cmU6ICgpID0+IHtcbiAgICAgICAgICByZXR1cm4gY2FudmFzQ29udGV4dC5nZXRDdXJyZW50VGV4dHVyZSgpO1xuICAgICAgICB9LFxuICAgICAgfSBhcyBHUFVDYW52YXNDb250ZXh0O1xuICAgICAgdGhpcy5fX2NvbnRleHQgPSBhd2FpdCBlZmZla3NlZXJNb2R1bGUuY3JlYXRlQ29udGV4dCh7XG4gICAgICAgIGJhY2tlbmQsXG4gICAgICAgIGNhbnZhc0NvbnRleHQ6IGV4dGVybmFsQ2FudmFzQ29udGV4dCxcbiAgICAgICAgZGV2aWNlOiB3ZWJHcHVEZXZpY2VXcmFwcGVyLmdwdURldmljZSxcbiAgICAgICAgY29sb3JGb3JtYXQsXG4gICAgICAgIGRlcHRoRm9ybWF0LFxuICAgICAgICB3aWR0aDogd2ViR3B1RGV2aWNlV3JhcHBlci5jYW52YXMud2lkdGgsXG4gICAgICAgIGhlaWdodDogd2ViR3B1RGV2aWNlV3JhcHBlci5jYW52YXMuaGVpZ2h0LFxuICAgICAgICBlbmFibGVQcmVtdWx0aXBsaWVkQWxwaGE6IHRydWUsXG4gICAgICB9KTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3Qgd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgICAgY29uc3QgZ2x3ID0gd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgICBpZiAoSXMubm90LmV4aXN0KGdsdykpIHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ1dlYkdMIGNvbnRleHQgaXMgbm90IHJlYWR5IGZvciBFZmZla3NlZXInKTtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0KCk7XG4gICAgICB0aGlzLl9fY29udGV4dCA9IGF3YWl0IGVmZmVrc2Vlck1vZHVsZS5jcmVhdGVDb250ZXh0KHtcbiAgICAgICAgYmFja2VuZCxcbiAgICAgICAgZ3JhcGhpY3NDb250ZXh0OiBnbCxcbiAgICAgICAgZW5hYmxlUHJlbXVsdGlwbGllZEFscGhhOiB0cnVlLFxuICAgICAgfSk7XG4gICAgfVxuICAgIHRoaXMuX19jb250ZXh0LnNldFJlc3RvcmF0aW9uT2ZTdGF0ZXNGbGFnPy4odHJ1ZSk7XG4gICAgaWYgKCF0aGlzLmlzU291bmRFbmFibGVkKSB7XG4gICAgICB0aGlzLl9fY29udGV4dC5wYXVzZVNvdW5kPy4oKTtcbiAgICAgIHRoaXMuX19yZWdpc3RlckF1dG9SZXN1bWVTb3VuZEJ5VXNlckdlc3R1cmUoKTtcbiAgICB9XG5cbiAgICBjb25zdCBkYXRhID0gSXMuZXhpc3QodGhpcy51cmkpID8gdGhpcy51cmkgOiB0aGlzLmFycmF5QnVmZmVyO1xuICAgIHRyeSB7XG4gICAgICBpZiAodGhpcy50eXBlID09PSAnZWZrcGtnJykge1xuICAgICAgICBpZiAoSXMubm90LmV4aXN0KEVmZmVrc2VlckNvbXBvbmVudC5VbnppcCkpIHtcbiAgICAgICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignUGxlYXNlIFNldCBhbiBVbnppcCBvYmplY3QgdG8gRWZmZWtzZWVyQ29tcG9uZW50LlVuemlwJyk7XG4gICAgICAgICAgdGhpcy5fX3JlbGVhc2VFZmZla3NlZXJSZXNvdXJjZXMoZWZmZWtzZWVyTW9kdWxlKTtcbiAgICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX2VmZmVjdCA9IGF3YWl0IHRoaXMuX19jb250ZXh0LmxvYWRFZmZlY3RQYWNrYWdlKGRhdGEgYXMgYW55LCBFZmZla3NlZXJDb21wb25lbnQuVW56aXAsIDEuMCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLl9fZWZmZWN0ID0gYXdhaXQgdGhpcy5fX2NvbnRleHQubG9hZEVmZmVjdChkYXRhIGFzIGFueSwgMS4wKTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoYEZhaWxlZCB0byBsb2FkIEVmZmVrc2VlciBlZmZlY3Q6ICR7RWZmZWtzZWVyQ29tcG9uZW50Ll9fZm9ybWF0RXJyb3IoZXJyb3IpfWApO1xuICAgICAgdGhpcy5fX3JlbGVhc2VFZmZla3NlZXJSZXNvdXJjZXMoZWZmZWtzZWVyTW9kdWxlKTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2lzRGVzdHJveWVkKSB7XG4gICAgICB0aGlzLl9fcmVsZWFzZUVmZmVrc2VlclJlc291cmNlcyhlZmZla3NlZXJNb2R1bGUpO1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIHRoaXMuX19pc0luaXRpYWxpemVkID0gdHJ1ZTtcbiAgICBpZiAodGhpcy5wbGF5SnVzdEFmdGVyTG9hZGVkKSB7XG4gICAgICB0aGlzLnBsYXkoKTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAkbG9hZCgpIHtcbiAgICBpZiAodGhpcy5fX2lzSW5pdGlhbGl6ZWQgfHwgdGhpcy5fX2xvYWRQcm9taXNlICE9IG51bGwgfHwgdGhpcy5fX2lzRGVzdHJveWVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGlmIChJcy5ub3QuZXhpc3QodGhpcy5fX2NvbnRleHQpICYmIElzLm5vdC5leGlzdCh0aGlzLl9fZWZmZWN0KSkge1xuICAgICAgY29uc3QgZWZmZWtzZWVyTW9kdWxlID0gRWZmZWtzZWVyQ29tcG9uZW50Ll9fZ2V0RWZmZWtzZWVyTW9kdWxlKCk7XG4gICAgICBpZiAoSXMubm90LmV4aXN0KGVmZmVrc2Vlck1vZHVsZSkpIHtcbiAgICAgICAgaWYgKCF0aGlzLl9fcmVwb3J0ZWRNaXNzaW5nTW9kdWxlKSB7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoXG4gICAgICAgICAgICAnRWZmZWtzZWVyIG1vZHVsZSBpcyBub3QgZm91bmQuIEltcG9ydCBlZmZla3NlZXIuanMgaW4gSFRNTCBhbmQgYXNzaWduIGl0IHRvIGdsb2JhbFRoaXMuZWZmZWtzZWVyLidcbiAgICAgICAgICApO1xuICAgICAgICAgIHRoaXMuX19yZXBvcnRlZE1pc3NpbmdNb2R1bGUgPSB0cnVlO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgdGhpcy5fX2xvYWRQcm9taXNlID0gKGFzeW5jICgpID0+IHtcbiAgICAgICAgYXdhaXQgRWZmZWtzZWVyQ29tcG9uZW50Ll9faW5pdGlhbGl6ZVJ1bnRpbWUoZWZmZWtzZWVyTW9kdWxlLCB0aGlzLl9fZ2V0QmFja2VuZCgpLCB0aGlzLl9fZ2V0V2ViR3B1RGV2aWNlKCkpO1xuICAgICAgICByZXR1cm4gdGhpcy5fX2NyZWF0ZUVmZmVrc2VlckNvbnRleHQoZWZmZWtzZWVyTW9kdWxlKTtcbiAgICAgIH0pKCk7XG4gICAgICB0aGlzLl9fbG9hZFByb21pc2VcbiAgICAgICAgLnRoZW4oc3VjY2VlZCA9PiB7XG4gICAgICAgICAgaWYgKHN1Y2NlZWQpIHtcbiAgICAgICAgICAgIHRoaXMubW92ZVN0YWdlVG8oUHJvY2Vzc1N0YWdlLkxvZ2ljKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0pXG4gICAgICAgIC5jYXRjaChlcnJvciA9PiB7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoYEZhaWxlZCB0byBpbml0aWFsaXplIEVmZmVrc2VlcjogJHtFZmZla3NlZXJDb21wb25lbnQuX19mb3JtYXRFcnJvcihlcnJvcil9YCk7XG4gICAgICAgIH0pXG4gICAgICAgIC5maW5hbGx5KCgpID0+IHtcbiAgICAgICAgICB0aGlzLl9fbG9hZFByb21pc2UgPSB1bmRlZmluZWQ7XG4gICAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gICRsb2dpYygpIHtcbiAgICBpZiAoIXRoaXMuaXNQYXVzZSkge1xuICAgICAgLy8gUGxheWluZyAuLi5cbiAgICAgIGlmIChJcy5leGlzdCh0aGlzLl9fY29udGV4dCkgJiYgSXMuZmFsc2UodGhpcy5pc1BhdXNlKSkge1xuICAgICAgICB0aGlzLl9fY29udGV4dC51cGRhdGUoKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2hhbmRsZSAhPSBudWxsKSB7XG4gICAgICBjb25zdCB3b3JsZE1hdHJpeCA9IEVmZmVrc2VlckNvbXBvbmVudC5fX3RtcF9pZGVudGl0eU1hdHJpeF8wLmNvcHlDb21wb25lbnRzKFxuICAgICAgICB0aGlzLmVudGl0eS50cnlUb0dldFNjZW5lR3JhcGgoKSEubWF0cml4SW5uZXJcbiAgICAgICk7XG4gICAgICB0aGlzLl9faGFuZGxlLnNldE1hdHJpeCh3b3JsZE1hdHJpeC5fdik7XG4gICAgICB0aGlzLl9faGFuZGxlLnNldFNwZWVkKHRoaXMuX19zcGVlZCk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuaXNQYXVzZSkge1xuICAgICAgLy8gSWYgUGF1c2UgbW9kZS4uLlxuICAgICAgdGhpcy5tb3ZlU3RhZ2VUbyhQcm9jZXNzU3RhZ2UuUmVuZGVyKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5pc0xvb3ApIHtcbiAgICAgIGlmICghdGhpcy5pc1BsYXkoKSkge1xuICAgICAgICB0aGlzLnBsYXkoKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLm1vdmVTdGFnZVRvKFByb2Nlc3NTdGFnZS5SZW5kZXIpO1xuICB9XG5cbiAgX2Rlc3Ryb3koKTogdm9pZCB7XG4gICAgc3VwZXIuX2Rlc3Ryb3koKTtcbiAgICB0aGlzLl9faXNEZXN0cm95ZWQgPSB0cnVlO1xuICAgIGNvbnN0IGVmZmVrc2Vlck1vZHVsZSA9IEVmZmVrc2VlckNvbXBvbmVudC5fX2dldEVmZmVrc2Vlck1vZHVsZSgpO1xuICAgIHRoaXMuX19yZWxlYXNlRWZmZWtzZWVyUmVzb3VyY2VzKGVmZmVrc2Vlck1vZHVsZSk7XG4gIH1cblxuICBwcml2YXRlIF9fcmVsZWFzZUVmZmVrc2VlclJlc291cmNlcyhlZmZla3NlZXJNb2R1bGU/OiBFZmZla3NlZXJNb2R1bGUpOiB2b2lkIHtcbiAgICB0aGlzLl9fdW5yZWdpc3RlckF1dG9SZXN1bWVTb3VuZEJ5VXNlckdlc3R1cmUoKTtcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2hhbmRsZSkpIHtcbiAgICAgIHRoaXMuX19oYW5kbGUuc3RvcCgpO1xuICAgICAgdGhpcy5fX2hhbmRsZSA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19jb250ZXh0KSkge1xuICAgICAgaWYgKElzLmV4aXN0KHRoaXMuX19lZmZlY3QpKSB7XG4gICAgICAgIHRoaXMuX19jb250ZXh0LnJlbGVhc2VFZmZlY3QodGhpcy5fX2VmZmVjdCk7XG4gICAgICB9XG4gICAgICBpZiAoSXMuZXhpc3QoZWZmZWtzZWVyTW9kdWxlKSkge1xuICAgICAgICBlZmZla3NlZXJNb2R1bGUucmVsZWFzZUNvbnRleHQodGhpcy5fX2NvbnRleHQpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5fX2NvbnRleHQucmVsZWFzZT8uKCk7XG4gICAgICB9XG4gICAgICB0aGlzLl9fY29udGV4dCA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgdGhpcy5fX2VmZmVjdCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9faXNJbml0aWFsaXplZCA9IGZhbHNlO1xuICAgIHRoaXMuX193ZWJHcHVTdXJmYWNlV2lkdGggPSAtMTtcbiAgICB0aGlzLl9fd2ViR3B1U3VyZmFjZUhlaWdodCA9IC0xO1xuICAgIHRoaXMuX193ZWJHcHVTdXJmYWNlQ29sb3JGb3JtYXQgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3dlYkdwdVN1cmZhY2VEZXB0aEZvcm1hdCA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIHByaXZhdGUgX19kcmF3RWZmZWtzZWVyRWZmZWN0Tm9ybWFsKCk6IHZvaWQge1xuICAgIGNvbnN0IGNhbWVyYUNvbXBvbmVudCA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoXG4gICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgIGNvbnN0IHZpZXdNYXRyaXggPSBFZmZla3NlZXJDb21wb25lbnQuX190bXBfaWRlbnRpdHlNYXRyaXhfMDtcbiAgICBjb25zdCBwcm9qZWN0aW9uTWF0cml4ID0gRWZmZWtzZWVyQ29tcG9uZW50Ll9fdG1wX2lkZW50aXR5TWF0cml4XzE7XG5cbiAgICBpZiAoY2FtZXJhQ29tcG9uZW50KSB7XG4gICAgICB2aWV3TWF0cml4LmNvcHlDb21wb25lbnRzKGNhbWVyYUNvbXBvbmVudC52aWV3TWF0cml4KTtcbiAgICAgIHByb2plY3Rpb25NYXRyaXguY29weUNvbXBvbmVudHMoY2FtZXJhQ29tcG9uZW50LnByb2plY3Rpb25NYXRyaXgpO1xuICAgIH0gZWxzZSB7XG4gICAgICB2aWV3TWF0cml4LmlkZW50aXR5KCk7XG4gICAgICBwcm9qZWN0aW9uTWF0cml4LmlkZW50aXR5KCk7XG4gICAgfVxuICAgIGlmIChJcy5leGlzdCh0aGlzLl9fY29udGV4dCkpIHtcbiAgICAgIHRoaXMuX19jb250ZXh0LnNldFByb2plY3Rpb25NYXRyaXgocHJvamVjdGlvbk1hdHJpeC5fdik7XG4gICAgICB0aGlzLl9fY29udGV4dC5zZXRDYW1lcmFNYXRyaXgodmlld01hdHJpeC5fdik7XG4gICAgICB0aGlzLl9fY29udGV4dC5kcmF3KCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2RyYXdFZmZla3NlZXJFZmZlY3RXZWJHUFUoXG4gICAgcmVuZGVyUGFzc0VuY29kZXI6IEdQVVJlbmRlclBhc3NFbmNvZGVyLFxuICAgIG9wdGlvbnM/OiBXZWJHUFVFeHRlcm5hbFJlbmRlclBhc3NPcHRpb25zLFxuICAgIGRpc3BsYXlJZHggPSAwXG4gICk6IHZvaWQge1xuICAgIGNvbnN0IGNhbWVyYUNvbXBvbmVudCA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoXG4gICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgIGNvbnN0IHZpZXdNYXRyaXggPSBFZmZla3NlZXJDb21wb25lbnQuX190bXBfaWRlbnRpdHlNYXRyaXhfMDtcbiAgICBjb25zdCBwcm9qZWN0aW9uTWF0cml4ID0gRWZmZWtzZWVyQ29tcG9uZW50Ll9fdG1wX2lkZW50aXR5TWF0cml4XzE7XG5cbiAgICBpZiAodGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ/LmlzV2ViWFJNb2RlKSB7XG4gICAgICBjb25zdCB3ZWJYUlByb2plY3Rpb25NYXRyaXggPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZC5fZ2V0UHJvamVjdE1hdHJpeEF0KGRpc3BsYXlJZHgpO1xuICAgICAgY29uc3Qgd2ViWFJWaWV3TWF0cml4ID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQuX2dldFZpZXdNYXRyaXhBdChkaXNwbGF5SWR4KTtcbiAgICAgIGlmIChJcy5leGlzdCh3ZWJYUlByb2plY3Rpb25NYXRyaXgpICYmIElzLmV4aXN0KHdlYlhSVmlld01hdHJpeCkpIHtcbiAgICAgICAgdmlld01hdHJpeC5jb3B5Q29tcG9uZW50cyh3ZWJYUlZpZXdNYXRyaXgpO1xuICAgICAgICBwcm9qZWN0aW9uTWF0cml4LmNvcHlDb21wb25lbnRzKHdlYlhSUHJvamVjdGlvbk1hdHJpeCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB2aWV3TWF0cml4LmlkZW50aXR5KCk7XG4gICAgICAgIHByb2plY3Rpb25NYXRyaXguaWRlbnRpdHkoKTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKGNhbWVyYUNvbXBvbmVudCkge1xuICAgICAgdmlld01hdHJpeC5jb3B5Q29tcG9uZW50cyhjYW1lcmFDb21wb25lbnQudmlld01hdHJpeCk7XG4gICAgICBwcm9qZWN0aW9uTWF0cml4LmNvcHlDb21wb25lbnRzKGNhbWVyYUNvbXBvbmVudC5wcm9qZWN0aW9uTWF0cml4KTtcbiAgICB9IGVsc2Uge1xuICAgICAgdmlld01hdHJpeC5pZGVudGl0eSgpO1xuICAgICAgcHJvamVjdGlvbk1hdHJpeC5pZGVudGl0eSgpO1xuICAgIH1cbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2NvbnRleHQpICYmIElzLmV4aXN0KHRoaXMuX19jb250ZXh0LmRyYXdUb1JlbmRlclBhc3MpKSB7XG4gICAgICB0aGlzLl9fY29udGV4dC5zZXRQcm9qZWN0aW9uTWF0cml4KHByb2plY3Rpb25NYXRyaXguX3YpO1xuICAgICAgdGhpcy5fX2NvbnRleHQuc2V0Q2FtZXJhTWF0cml4KHZpZXdNYXRyaXguX3YpO1xuICAgICAgdGhpcy5fX2NvbnRleHQuZHJhd1RvUmVuZGVyUGFzcyhyZW5kZXJQYXNzRW5jb2Rlciwgb3B0aW9ucyk7XG4gICAgICBjb25zdCB3ZWJHcHVFcnJvciA9IHRoaXMuX19jb250ZXh0LmdldExhc3RXZWJHUFVFcnJvcj8uKCk7XG4gICAgICBpZiAod2ViR3B1RXJyb3IpIHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3Iod2ViR3B1RXJyb3IpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19kcmF3RWZmZWtzZWVyRWZmZWN0V2ViWFIoKTogdm9pZCB7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBpZiAod2ViWFJTeXN0ZW0gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IDI7IGkrKykge1xuICAgICAgY29uc3QgcHJvamVjdGlvbk1hdHJpeCA9IHdlYlhSU3lzdGVtLl9nZXRQcm9qZWN0TWF0cml4QXQoaSk7XG4gICAgICBjb25zdCB2aWV3TWF0cml4ID0gd2ViWFJTeXN0ZW0uX2dldFZpZXdNYXRyaXhBdChpKTtcbiAgICAgIGlmIChJcy5leGlzdChwcm9qZWN0aW9uTWF0cml4KSAmJiBJcy5leGlzdCh2aWV3TWF0cml4KSAmJiBJcy5leGlzdCh0aGlzLl9fY29udGV4dCkpIHtcbiAgICAgICAgY29uc3Qgd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgICAgICB3ZWJHTFJlc291cmNlUmVwb3NpdG9yeS5zZXRWaWV3cG9ydCh0aGlzLl9fZW5naW5lLCB3ZWJYUlN5c3RlbS5fZ2V0Vmlld3BvcnRBdChpKSk7XG4gICAgICAgIHRoaXMuX19jb250ZXh0LnNldFByb2plY3Rpb25NYXRyaXgocHJvamVjdGlvbk1hdHJpeC5fdik7XG4gICAgICAgIHRoaXMuX19jb250ZXh0LnNldENhbWVyYU1hdHJpeCh2aWV3TWF0cml4Ll92KTtcbiAgICAgICAgdGhpcy5fX2NvbnRleHQuZHJhdygpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gICRyZW5kZXIoKSB7XG4gICAgaWYgKElzLm5vdC5leGlzdCh0aGlzLl9fZWZmZWN0KSkge1xuICAgICAgdGhpcy5tb3ZlU3RhZ2VUbyhQcm9jZXNzU3RhZ2UuTG9hZCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGlmICh0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZD8uaXNXZWJYUk1vZGUpIHtcbiAgICAgIHRoaXMuX19kcmF3RWZmZWtzZWVyRWZmZWN0V2ViWFIoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX2RyYXdFZmZla3NlZXJFZmZlY3ROb3JtYWwoKTtcbiAgICB9XG5cbiAgICB0aGlzLm1vdmVTdGFnZVRvKFByb2Nlc3NTdGFnZS5Mb2dpYyk7XG4gIH1cblxuICAkcmVuZGVyV2ViR1BVKHJlbmRlclBhc3NFbmNvZGVyOiBHUFVSZW5kZXJQYXNzRW5jb2Rlciwgb3B0aW9ucz86IFdlYkdQVUV4dGVybmFsUmVuZGVyUGFzc09wdGlvbnMsIGRpc3BsYXlJZHggPSAwKSB7XG4gICAgaWYgKElzLm5vdC5leGlzdCh0aGlzLl9fZWZmZWN0KSkge1xuICAgICAgdGhpcy5tb3ZlU3RhZ2VUbyhQcm9jZXNzU3RhZ2UuTG9hZCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19kcmF3RWZmZWtzZWVyRWZmZWN0V2ViR1BVKHJlbmRlclBhc3NFbmNvZGVyLCBvcHRpb25zLCBkaXNwbGF5SWR4KTtcbiAgICB0aGlzLm1vdmVTdGFnZVRvKFByb2Nlc3NTdGFnZS5Mb2dpYyk7XG4gIH1cblxuICBzdGF0aWMgc29ydF8kcmVuZGVyKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzKTogQ29tcG9uZW50U0lEW10ge1xuICAgIGlmIChJcy5mYWxzZShyZW5kZXJQYXNzLnRvUmVuZGVyRWZmZWtzZWVyRWZmZWN0cykpIHtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG4gICAgY29uc3QgY29tcG9uZW50cyA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVHlwZShFZmZla3NlZXJDb21wb25lbnQpO1xuICAgIHJldHVybiBjb21wb25lbnRzLm1hcChjID0+IGMuY29tcG9uZW50U0lEKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBAb3ZlcnJpZGVcbiAgICogQWRkIHRoaXMgY29tcG9uZW50IHRvIHRoZSBlbnRpdHlcbiAgICogQHBhcmFtIGJhc2UgdGhlIHRhcmdldCBlbnRpdHlcbiAgICogQHBhcmFtIF9jb21wb25lbnRDbGFzcyB0aGUgY29tcG9uZW50IGNsYXNzIHRvIGFkZFxuICAgKi9cbiAgYWRkVGhpc0NvbXBvbmVudFRvRW50aXR5PEVudGl0eUJhc2UgZXh0ZW5kcyBJRW50aXR5LCBTb21lQ29tcG9uZW50Q2xhc3MgZXh0ZW5kcyB0eXBlb2YgQ29tcG9uZW50PihcbiAgICBiYXNlOiBFbnRpdHlCYXNlLFxuICAgIF9jb21wb25lbnRDbGFzczogU29tZUNvbXBvbmVudENsYXNzXG4gICkge1xuICAgIGNsYXNzIEVmZmVrc2VlckVudGl0eSBleHRlbmRzIChiYXNlLmNvbnN0cnVjdG9yIGFzIGFueSkge1xuICAgICAgZ2V0RWZmZWtzZWVyKCkge1xuICAgICAgICByZXR1cm4gdGhpcy5nZXRDb21wb25lbnRCeUNvbXBvbmVudFRJRChFZmZla3NlZXJDb21wb25lbnQuY29tcG9uZW50VElEKSBhcyBFZmZla3NlZXJDb21wb25lbnQ7XG4gICAgICB9XG4gICAgfVxuICAgIGFwcGx5TWl4aW5zKGJhc2UsIEVmZmVrc2VlckVudGl0eSk7XG4gICAgcmV0dXJuIGJhc2UgYXMgdW5rbm93biBhcyBDb21wb25lbnRUb0NvbXBvbmVudE1ldGhvZHM8U29tZUNvbXBvbmVudENsYXNzPiAmIEVudGl0eUJhc2U7XG4gIH1cbn1cblxuZXhwb3J0IGludGVyZmFjZSBJRWZmZWtzZWVyRW50aXR5TWV0aG9kcyB7XG4gIGdldEVmZmVrc2VlcigpOiBFZmZla3NlZXJDb21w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Q0l1QixJQUEwQyxnQkFBZ0IsU0FBUztBQXpDdkUsb0JBMENJRSxJQUEwQyxnQkFBZ0IsU0FBUztBQTFDN0UsSUFBTSxxQkFBTjsiLAogICJuYW1lcyI6IFsiX19zcGVlZCIsICJfX2lzSW5pdGlhbGl6ZWQiLCAiX19pc0Rlc3Ryb3llZCIsICJfX3JlcG9ydGVkTWlzc2luZ01vZHVsZSIsICJfX3dlYkdwdVN1cmZhY2VXaWR0aCIsICJfX3dlYkdwdVN1cmZhY2VIZWlnaHQiLCAiX19nZXRFZmZla3NlZXJNb2R1bGUiLCAiX19nZXRXZWJHcHVEZXZpY2VJZCIsICJfX3dlYkdwdURldmljZUlkcyIsICJfX3dlYkdwdURldmljZUlkQ291bnQiLCAiX19nZXRSdW50aW1lVXJpcyIsICJfX2luaXRpYWxpemVSdW50aW1lIiwgIl9fcnVudGltZUluaXRpYWxpemF0aW9uUHJvbWlzZSIsICJfX3J1bnRpbWVJbml0aWFsaXphdGlvbktleSIsICJfX2Zvcm1hdEVycm9yIiwgIl9fdGltZXIiLCAiX19oYW5kbGUiLCAiX19jb250ZXh0IiwgIl9fZWZmZWN0IiwgIl9fdW5yZWdpc3RlckF1dG9SZXN1bWVTb3VuZEJ5VXNlckdlc3R1cmUiLCAiX19yZWdpc3RlckF1dG9SZXN1bWVTb3VuZEJ5VXNlckdlc3R1cmUiLCAiX19hdXRvUmVzdW1lU291bmRFdmVudEhhbmRsZXIiLCAiX19nZXRCYWNrZW5kIiwgIl9fZW5naW5lIiwgIl9fYXV0b1Jlc3VtZVNvdW5kRXZlbnRUYXJnZXQiLCAiX19yZXN1bWVTb3VuZEJ5VXNlckdlc3R1cmUiLCAiX19nZXRXZWJHcHVEZXZpY2UiLCAiX193ZWJHcHVTdXJmYWNlQ29sb3JGb3JtYXQiLCAiX193ZWJHcHVTdXJmYWNlRGVwdGhGb3JtYXQiLCAiX19jcmVhdGVFZmZla3NlZXJDb250ZXh0IiwgIl9fcmVsZWFzZUVmZmVrc2VlclJlc291cmNlcyIsICJfX2xvYWRQcm9taXNlIiwgIl9fdG1wX2lkZW50aXR5TWF0cml4XzAiLCAiX19kcmF3RWZmZWtzZWVyRWZmZWN0Tm9ybWFsIiwgIl9fdG1wX2lkZW50aXR5TWF0cml4XzEiLCAiX19kcmF3RWZmZWtzZWVyRWZmZWN0V2ViR1BVIiwgIl9fZHJhd0VmZmVrc2VlckVmZmVjdFdlYlhSIl0KfQo=
