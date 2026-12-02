// src/foundation/system/Engine.ts
import { VERSION } from "../../version.js";
import { CameraComponent } from "../components/Camera/CameraComponent.js";
import { createCameraEntity } from "../components/Camera/createCameraEntity.js";
import { LightComponent } from "../components/Light/LightComponent.js";
import { MeshComponent } from "../components/Mesh/MeshComponent.js";
import { MeshRendererComponent } from "../components/MeshRenderer/MeshRendererComponent.js";
import { SceneGraphComponent } from "../components/SceneGraph/SceneGraphComponent.js";
import { SkeletalComponent } from "../components/Skeletal/SkeletalComponent.js";
import { TransformComponent } from "../components/Transform/TransformComponent.js";
import { WellKnownComponentTIDs } from "../components/WellKnownComponentTIDs.js";
import { Component } from "../core/Component.js";
import { ComponentMemoryRegistry } from "../core/ComponentMemoryRegistry.js";
import { ComponentRepository } from "../core/ComponentRepository.js";
import { _getComponentRuntimeHooks } from "../core/ComponentRuntimeHooks.js";
import { Config } from "../core/Config.js";
import { EntityRepository } from "../core/EntityRepository.js";
import { GlobalDataRepository } from "../core/GlobalDataRepository.js";
import { MemoryManager } from "../core/MemoryManager.js";
import { CameraType } from "../definitions/CameraType.js";
import { ProcessApproach } from "../definitions/ProcessApproach.js";
import { ProcessStage } from "../definitions/ProcessStage.js";
import { Primitive } from "../geometry/Primitive.js";
import { DummyTextures } from "../materials/core/DummyTextures.js";
import { Vector3 } from "../math/Vector3.js";
import { Vector4 } from "../math/Vector4.js";
import { Is } from "../misc/Is.js";
import { Logger } from "../misc/Logger.js";
import { Time } from "../misc/Time.js";
import { _getPhysicsBackend } from "../physics/PhysicsBackend.js";
import { CGAPIResourceRepository } from "../renderer/CGAPIResourceRepository.js";
import { Expression } from "../renderer/Expression.js";
import { Frame } from "../renderer/Frame.js";
import { LightClusterSystemStub } from "../renderer/lightCluster/LightClusterSystemStub.js";
import { RenderPass } from "../renderer/RenderPass.js";
import { EngineState } from "./EngineState.js";
import { detectGpuIdentity, findComputeDeformationBrokenGpu } from "./GpuDriverWorkarounds.js";
import { ModuleManager } from "./ModuleManager.js";
import { WebGLGpuTimer } from "../../webgl/WebGLGpuTimer.js";
import { _cleanupWebGLStatesCacheForEngine } from "../../webgl/WebGLStrategyCommonMethod.js";
import { RnObject } from "../core/RnObject.js";
import { _cleanupGizmosForEngine } from "../gizmos/GizmoRegistry.js";
import { _cleanupRenderPassHelperForEngine } from "../helpers/RenderPassHelper.js";
import { AbstractMaterialContent } from "../materials/core/AbstractMaterialContent.js";
import { MaterialRepository } from "../materials/core/MaterialRepository.js";
var _Engine = class _Engine extends RnObject {
  constructor(processApproach, cgApiResourceRepository, maxGPUDataStorageSize, config, rnXRModule) {
    super();
    this.yB = ProcessApproach.None;
    this.CB = new EngineState();
    this.DB = 0;
    this.FB = -1;
    this.TB = [];
    this.HB = new LightClusterSystemStub();
    this.YB = false;
    this.g = false;
    this.KB = -1;
    this.Lc = -1;
    this.LB = -1;
    this.Mc = -1;
    this.ZB = 0;
    this._B = false;
    /** Shader program cache map for this engine instance. Maps shader text to program UIDs. */
    this.iC = /* @__PURE__ */ new Map();
    this.MB = false;
    this.bC = -1;
    this.IB = config != null ? config : new Config();
    this.XB = new Logger();
    this.XB.logLevel = this.IB.logLevel;
    this.bC = _Engine.aC;
    this.yB = processApproach;
    this.zB = cgApiResourceRepository;
    this.UB = new ComponentMemoryRegistry();
    this.GB = new ComponentRepository(this);
    this.Ze = new EntityRepository(this);
    this.VB = new MaterialRepository();
    this.Gi = MemoryManager.createInstanceIfNotCreated(this, maxGPUDataStorageSize);
    if (rnXRModule != null) {
      this.cC(rnXRModule);
    }
    this.QB = GlobalDataRepository.init(this);
    _Engine.aC++;
  }
  get engineUid() {
    return this.bC;
  }
  static getEngine(objectUid) {
    const engine = _Engine.$B.get(objectUid);
    if (Is.not.exist(engine)) {
      return void 0;
    }
    return engine;
  }
  /**
   * Destroys the engine and releases all associated resources.
   *
   * @remarks
   * This method performs a comprehensive cleanup of all engine resources including:
   * - Stopping the render loop
   * - Invalidating all shader caches in materials
   * - Deleting all entities and their components
   * - Destroying all textures (including dummy textures)
   * - Clearing material repository data
   * - Releasing GPU resources (WebGL/WebGPU)
   * - Clearing memory manager buffers
   *
   * After calling this method, the engine instance should not be used.
   *
   * @example
   * ```typescript
   * const engine = await Rn.Engine.init({ ... });
   * // ... use the engine ...
   * engine.destroy(); // Clean up all resources
   * ```
   */
  destroy() {
    this.stopRenderLoop();
    this.PB = void 0;
    this.TB = [];
    this.ZA();
  }
  /**
   * Internal method that performs the actual resource cleanup.
   * Called after the render loop has fully stopped.
   */
  ZA() {
    var _a, _b;
    this.g = true;
    this.VB._makeShaderInvalidateToAllMaterials();
    const entities = this.Ze._getEntities();
    for (const entity of entities) {
      this.Ze.deleteEntity(entity.entityUID);
    }
    if (Is.exist(this.JB)) {
      this.JB.destroy();
      this.JB = void 0;
    }
    if (Is.exist(this.AB)) {
      this.AB.clearCache();
      try {
        const deviceWrapper = this.AB.getWebGpuDeviceWrapper();
        if (deviceWrapper) {
          deviceWrapper.context.unconfigure();
        }
      } catch (_e) {
      }
    }
    if (Is.exist(this.Gi)) {
      this.Gi.destroy();
      this.Gi = void 0;
    }
    this.jC();
    TransformComponent._cleanupForEngine(this);
    SceneGraphComponent._cleanupForEngine(this);
    CameraComponent._cleanupForEngine(this);
    LightComponent._cleanupForEngine(this);
    MeshRendererComponent._cleanupForEngine(this);
    (_a = _getPhysicsBackend()) == null ? void 0 : _a.cleanupForEngine(this);
    _cleanupGizmosForEngine(this);
    AbstractMaterialContent._cleanupForEngine(this);
    _cleanupRenderPassHelperForEngine(this);
    _cleanupWebGLStatesCacheForEngine(this);
    (_b = this.EB) == null ? void 0 : _b.destroy();
    this.EB = void 0;
    this.UB.destroy();
    this.NB = void 0;
    this.OB = void 0;
    this.DB = 0;
    this.KB = -1;
    this.Lc = -1;
    this.LB = -1;
    _Engine.$B.delete(this.objectUID);
    this.unregister();
  }
  /**
   * Starts a render loop.
   *
   * @example
   * ```
   * engine.startRenderLoop((time, _myArg1, _myArg2) => {
   *   engine.process([expression]);
   * }, myArg1, myArg2);
   * ```
   *
   * @param renderLoopFunc - function to be called in each frame
   * @param args - arguments you want to be passed to renderLoopFunc
   */
  startRenderLoop(renderLoopFunc, ...args) {
    this.PB = renderLoopFunc;
    this.TB = args;
    if (this.FB !== -1) {
      this.stopRenderLoop();
    }
    const animationFrameObject = this.dC();
    this.SB = animationFrameObject;
    const requestAnimationFrame = animationFrameObject.requestAnimationFrame.bind(animationFrameObject);
    const webXRSystem = this.xB;
    const webARSystem = this.BB;
    const hasExtraArgs = args.length > 0;
    const callArgs = hasExtraArgs ? [0, ...args] : [];
    const invokeRenderLoopFunc = hasExtraArgs ? (time) => {
      callArgs[0] = time;
      renderLoopFunc.apply(renderLoopFunc, callArgs);
    } : (time) => {
      renderLoopFunc.call(renderLoopFunc, time);
    };
    const __renderLoopFunc = ((_time, xrFrame) => {
      if (webXRSystem == null ? void 0 : webXRSystem.isReadyForWebXR) {
        webXRSystem._preRender(_time, xrFrame);
        invokeRenderLoopFunc(_time);
        webXRSystem._postRender();
      } else if (webARSystem == null ? void 0 : webARSystem.isReadyForWebAR) {
        webARSystem._preRender(_time, xrFrame);
        invokeRenderLoopFunc(_time);
        webARSystem._postRender();
      } else {
        invokeRenderLoopFunc(_time);
      }
      this.FB = requestAnimationFrame(__renderLoopFunc);
    });
    this.FB = requestAnimationFrame(__renderLoopFunc);
  }
  dC() {
    let animationFrameObject = window;
    const webXRSystem = this.xB;
    const webARSystem = this.BB;
    if (webXRSystem == null ? void 0 : webXRSystem.requestedToEnterWebXR) {
      animationFrameObject = webXRSystem.xrSession;
    } else if (webARSystem == null ? void 0 : webARSystem.requestedToEnterWebAR) {
      animationFrameObject = webARSystem.arSession;
    }
    if (Is.not.exist(animationFrameObject)) {
      return window;
    }
    return animationFrameObject;
  }
  /**
   * Stops a existing render loop.
   */
  stopRenderLoop() {
    var _a;
    const animationFrameObject = (_a = this.SB) != null ? _a : this.dC();
    if (this.FB !== -1) {
      animationFrameObject.cancelAnimationFrame(this.FB);
    }
    this.FB = -1;
    this.SB = void 0;
  }
  /**
   * Restart a render loop.
   */
  restartRenderLoop() {
    if (this.PB != null) {
      this.startRenderLoop(this.PB, ...this.TB);
    }
  }
  /**
   * A Simple version of process method
   *
   * @remarks
   * No need to create expressions and renderPasses and to register entities, etc...
   * It's suitable for simple use cases like sample apps.
   *
   * @param clearColor - color to clear the canvas
   */
  processAuto(clearColor = Vector4.fromCopy4(0, 0, 0, 1)) {
    if (Is.not.exist(this.NB)) {
      const expression = new Expression();
      const renderPassInit = new RenderPass(this);
      renderPassInit.toClearColorBuffer = true;
      renderPassInit.toClearDepthBuffer = true;
      renderPassInit.clearColor = clearColor;
      const renderPassMain = new RenderPass(this);
      expression.addRenderPasses([renderPassInit, renderPassMain]);
      this.NB = expression;
      this.OB = renderPassMain;
    }
    this.OB.clearEntities();
    const entities = this.Ze._getEntities();
    this.OB.addEntities(entities);
    this.process([this.NB]);
  }
  process(value) {
    const gpuTimerEnabled = this.MB;
    if (gpuTimerEnabled) {
      this.kC();
    }
    Time._processBegin(this);
    this.lC();
    if (!this.YB && LightComponent.getUpdateCount(this) > 0) {
      this._requestLightClusterSystem();
    }
    let expressions = value;
    if (value instanceof Frame) {
      expressions = value.expressions;
    }
    if (CameraComponent.getCurrent(this) === Component.InvalidObjectUID) {
      _Engine.createCamera(this);
    }
    const time = this.QB.getValue("time", 0);
    time._v[0] = Time.timeFromSystemStart;
    if (this.processApproach === ProcessApproach.WebGPU) {
      this._processWebGPU(expressions);
    } else {
      this._processWebGL(expressions);
    }
    Time._processEnd();
    if (gpuTimerEnabled) {
      this.mC();
    }
  }
  /**
   * Whether the GPU time of each process() call is measured.
   *
   * @remarks
   * Disabled by default. Measuring uses GPU timer queries (EXT_disjoint_timer_query_webgl2 in WebGL2, the
   * `timestamp-query` feature in WebGPU), which add a small overhead. See {@link gpuTimeMilliseconds}.
   */
  get gpuTimerEnabled() {
    return this.MB;
  }
  set gpuTimerEnabled(flag) {
    this.MB = flag;
  }
  /**
   * Whether the GPU time can be measured in this environment.
   * Browsers may not expose GPU timer queries (e.g. for privacy reasons or on some platforms).
   */
  get isGpuTimerSupported() {
    var _a, _b;
    if (this.yB === ProcessApproach.WebGPU) {
      return this.webGpuResourceRepository._getGpuTimer().isSupported;
    }
    return (_b = (_a = this.eC()) == null ? void 0 : _a.isSupported) != null ? _b : false;
  }
  /**
   * The GPU time spent on the latest measured process() call, in milliseconds.
   *
   * @remarks
   * Undefined until a result is available, or when {@link gpuTimerEnabled} is false or the environment does
   * not support GPU timer queries. GPU results arrive asynchronously, so the value lags behind by a few
   * frames. In WebGPU it is the sum of the durations of the render passes and the compute passes (such as
   * the light cluster build); in WebGL2 it is the time the GPU spent on all the commands issued during
   * process().
   */
  get gpuTimeMilliseconds() {
    var _a, _b;
    if (!this.MB) {
      return void 0;
    }
    if (this.yB === ProcessApproach.WebGPU) {
      return (_a = this.AB) == null ? void 0 : _a._getGpuTimer().lastGpuTimeMilliseconds;
    }
    return (_b = this.EB) == null ? void 0 : _b.lastGpuTimeMilliseconds;
  }
  /**
   * The GPU time of each pass of the latest measured process() call, in milliseconds, keyed by the pass label.
   *
   * @remarks
   * WebGPU only. Undefined until a complete result is available, when {@link gpuTimerEnabled} is false, or
   * when the GPU timer is not supported. The labels are the labels of the GPU passes: the unique names of the
   * render passes, `DepthPrepass`, `LightClusterBuild`, and so on. Passes with the same label are summed.
   * Like {@link gpuTimeMilliseconds}, the value lags behind by a few frames.
   */
  get gpuPassTimesMilliseconds() {
    var _a;
    if (!this.MB || this.yB !== ProcessApproach.WebGPU) {
      return void 0;
    }
    return (_a = this.AB) == null ? void 0 : _a._getGpuTimer().lastPassGpuTimesMilliseconds;
  }
  eC() {
    var _a;
    if (this.EB == null) {
      const glw = (_a = this.RB) == null ? void 0 : _a.currentWebGLContextWrapper;
      if (glw == null) {
        return void 0;
      }
      this.EB = new WebGLGpuTimer(glw.getRawContextAsWebGL2());
    }
    return this.EB;
  }
  kC() {
    var _a, _b;
    if (this.yB === ProcessApproach.WebGPU) {
      (_a = this.AB) == null ? void 0 : _a._getGpuTimer().beginFrame();
    } else {
      (_b = this.eC()) == null ? void 0 : _b.begin();
    }
  }
  mC() {
    var _a, _b;
    if (this.yB === ProcessApproach.WebGPU) {
      (_a = this.AB) == null ? void 0 : _a._getGpuTimer().endFrame();
    } else {
      (_b = this.EB) == null ? void 0 : _b.end();
    }
  }
  nC({
    webGpuResourceRepository,
    renderPass,
    renderPassTickCount,
    primitiveUids,
    displayIdx,
    hasAnyEffekseerComponents,
    deferredEffekseerRenderJobs
  }) {
    renderPass.doPreRender();
    let effekseerComponents;
    if (hasAnyEffekseerComponents && renderPass.toRenderEffekseerEffects) {
      effekseerComponents = [];
      const entities = renderPass.entities;
      for (let i = 0; i < entities.length; i++) {
        const effekseerComponent = entities[i].tryToGetEffekseer();
        if (effekseerComponent != null) {
          effekseerComponents.push(effekseerComponent);
        }
      }
      if (effekseerComponents.length === 0) {
        effekseerComponents = void 0;
      }
    }
    const hasEffekseerEffects = effekseerComponents != null;
    const effekseerRenderPassOptions = hasEffekseerEffects ? webGpuResourceRepository.getEffekseerRenderPassOptions(this, renderPass, displayIdx) : void 0;
    const shouldRenderEffekseerEffects = renderPass.toRenderEffekseerEffects && hasEffekseerEffects;
    const shouldDeferEffekseerEffects = shouldRenderEffekseerEffects && renderPass.getResolveFramebuffer() != null && deferredEffekseerRenderJobs != null;
    if (shouldRenderEffekseerEffects && effekseerRenderPassOptions != null) {
      for (const effekseerComponent of effekseerComponents) {
        effekseerComponent.prepareWebGPURendering(effekseerRenderPassOptions);
      }
    }
    if (shouldDeferEffekseerEffects) {
      deferredEffekseerRenderJobs.push({
        renderPass,
        displayIdx,
        renderPassOptions: effekseerRenderPassOptions,
        effekseerComponents
      });
    }
    webGpuResourceRepository.clearFrameBuffer(this, renderPass, displayIdx);
    this.oC({
      webGpuResourceRepository,
      renderPass,
      renderPassTickCount,
      primitiveUids,
      displayIdx,
      shouldKeepRenderPassForEffekseer: shouldRenderEffekseerEffects && !shouldDeferEffekseerEffects
    });
    if (shouldRenderEffekseerEffects && !shouldDeferEffekseerEffects) {
      const renderPassEncoder = webGpuResourceRepository.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
        this,
        renderPass,
        displayIdx
      );
      if (renderPassEncoder != null) {
        for (const effekseerComponent of effekseerComponents) {
          effekseerComponent.$renderWebGPU(renderPassEncoder, effekseerRenderPassOptions, displayIdx);
        }
      }
      webGpuResourceRepository.endRenderPassEncoderForExternalRendering();
    }
    renderPass._copyResolve1ToResolve2WebGpu();
    renderPass.doPostRender();
    return shouldRenderEffekseerEffects;
  }
  pC({
    webGpuResourceRepository,
    currentRenderPass,
    deferredEffekseerRenderJobs,
    displayIdx
  }) {
    if (deferredEffekseerRenderJobs.length === 0) {
      return;
    }
    const currentResolveFramebuffer = currentRenderPass.getResolveFramebuffer();
    if (currentResolveFramebuffer == null) {
      return;
    }
    for (const job of deferredEffekseerRenderJobs) {
      if (job.displayIdx !== displayIdx || job.renderPass.getResolveFramebuffer() !== currentResolveFramebuffer) {
        continue;
      }
      const renderPassEncoder = webGpuResourceRepository.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
        this,
        job.renderPass,
        displayIdx
      );
      if (renderPassEncoder != null) {
        for (const effekseerComponent of job.effekseerComponents) {
          effekseerComponent.$renderWebGPU(renderPassEncoder, job.renderPassOptions, displayIdx);
        }
      }
      webGpuResourceRepository.endRenderPassEncoderForExternalRendering();
      job.renderPass._copyResolve1ToResolve2WebGpu();
    }
  }
  oC({
    webGpuResourceRepository,
    renderPass,
    renderPassTickCount,
    primitiveUids,
    displayIdx,
    shouldKeepRenderPassForEffekseer
  }) {
    var _a;
    let renderPassEncoderForEffekseer;
    let doRender = renderPass._renderedSomethingBefore;
    if (doRender) {
      if (shouldKeepRenderPassForEffekseer) {
        renderPassEncoderForEffekseer = webGpuResourceRepository.renderWithRenderBundleAndKeepRenderPass(
          this,
          renderPass,
          displayIdx
        );
        doRender = renderPassEncoderForEffekseer == null;
      } else {
        doRender = !webGpuResourceRepository.renderWithRenderBundle(this, renderPass, displayIdx);
      }
      (_a = this.CB).webgpuRenderBundleMode || (_a.webgpuRenderBundleMode = doRender);
    }
    if (!doRender) {
      return renderPassEncoderForEffekseer;
    }
    webGpuResourceRepository.createRenderBundleEncoder(this, renderPass, displayIdx);
    const renderedSomething = MeshRendererComponent.common_$render({
      renderPass,
      renderPassTickCount,
      primitiveUids,
      displayIdx,
      engine: this
    });
    renderPass._renderedSomethingBefore = renderedSomething;
    if (!renderedSomething) {
      return renderPassEncoderForEffekseer;
    }
    if (shouldKeepRenderPassForEffekseer) {
      return webGpuResourceRepository.finishRenderBundleEncoderAndKeepRenderPass(this, renderPass, displayIdx);
    }
    webGpuResourceRepository.finishRenderBundleEncoder(this, renderPass, displayIdx);
    return void 0;
  }
  _processWebGPU(expressions) {
    var _a, _b;
    const componentTids = this.GB.getComponentTIDs();
    const webGpuResourceRepository = this.webGpuResourceRepository;
    const webxrSystem = this.xB;
    for (const stage of Component._processStages) {
      if (stage === ProcessStage.Render) {
        this.HB.update(expressions);
        MeshRendererComponent.common_$prerender(this);
        const isWebXRMode = (_a = webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) != null ? _a : false;
        const isMultiView = (_b = webxrSystem == null ? void 0 : webxrSystem.isMultiView()) != null ? _b : false;
        const xrPose = this.CB.xrPoseWebGPU;
        const displayCount = isWebXRMode && !isMultiView && xrPose != null ? xrPose.views.length : 1;
        const hasAnyEffekseerComponents = this.GB.hasAnyComponent(
          WellKnownComponentTIDs.EffekseerComponentTID
        );
        const isMultiDisplay = displayCount > 1;
        const renderPassTickCountMap = isMultiDisplay ? /* @__PURE__ */ new Map() : void 0;
        const primitiveUidsMap = isMultiDisplay ? /* @__PURE__ */ new Map() : void 0;
        for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
          const deferredEffekseerRenderJobs = hasAnyEffekseerComponents ? [] : void 0;
          let renderedEffekseerEffectsInDisplay = false;
          for (const exp of expressions) {
            for (const renderPass of exp.renderPasses) {
              const renderPassUid = renderPass.renderPassUID;
              let renderPassTickCount = renderPassTickCountMap == null ? void 0 : renderPassTickCountMap.get(renderPassUid);
              let primitiveUids;
              if (renderPassTickCount === void 0) {
                renderPassTickCount = this.DB;
                renderPass._isChangedSortRenderResult = false;
                primitiveUids = MeshRendererComponent.sort_$render(this, renderPass);
                if (renderPassTickCountMap != null) {
                  renderPassTickCountMap.set(renderPassUid, renderPassTickCount);
                  primitiveUidsMap.set(renderPassUid, primitiveUids);
                }
              } else {
                primitiveUids = primitiveUidsMap.get(renderPassUid);
              }
              const renderedEffekseerEffects = this.nC({
                webGpuResourceRepository,
                renderPass,
                renderPassTickCount,
                primitiveUids,
                displayIdx,
                hasAnyEffekseerComponents,
                deferredEffekseerRenderJobs
              });
              renderedEffekseerEffectsInDisplay || (renderedEffekseerEffectsInDisplay = renderedEffekseerEffects);
              if (deferredEffekseerRenderJobs != null && deferredEffekseerRenderJobs.length > 0) {
                this.pC({
                  webGpuResourceRepository,
                  currentRenderPass: renderPass,
                  deferredEffekseerRenderJobs,
                  displayIdx
                });
              }
              if (displayIdx === displayCount - 1) {
                renderPassTickCountMap == null ? void 0 : renderPassTickCountMap.delete(renderPassUid);
                primitiveUidsMap == null ? void 0 : primitiveUidsMap.delete(renderPassUid);
                this.DB++;
              }
            }
          }
          if (displayIdx < displayCount - 1 && renderedEffekseerEffectsInDisplay) {
            webGpuResourceRepository.flush();
          }
        }
        webGpuResourceRepository.flush();
      } else {
        if (!this.CB.webgpuRenderBundleMode || MeshRendererComponent.hasPendingLoad || this.fC() || TransformComponent.getUpdateCount(this) !== this.Lc || CameraComponent.getCurrentCameraUpdateCount(this) !== this.KB || Primitive.getPrimitiveCount() !== this.LB || LightComponent.getUpdateCount(this) !== this.Mc) {
          const commonMethodName = `common_${stage.methodName}`;
          for (const componentTid of componentTids) {
            const componentClass = ComponentRepository.getComponentClass(componentTid);
            const componentClass_commonMethod = componentClass[commonMethodName];
            if (componentClass_commonMethod) {
              componentClass_commonMethod({
                processApproach: this.yB,
                renderPass: void 0,
                processStage: stage,
                renderPassTickCount: this.DB,
                displayIdx: 0,
                engine: this
              });
            }
            componentClass.process(this, componentClass, stage);
          }
        }
      }
      if (stage === ProcessStage.Logic) {
        SceneGraphComponent._updateTransformGizmosByCameraChange(this);
        LightComponent._updateLightGizmosByCameraChange(this);
      }
    }
    this.KB = CameraComponent.getCurrentCameraUpdateCount(this);
    this.gC();
    this.Lc = TransformComponent.getUpdateCount(this);
    this.LB = Primitive.getPrimitiveCount();
    this.Mc = LightComponent.getUpdateCount(this);
  }
  lC() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.beginFrame) == null ? void 0 : _a.call(hooks, this);
    }
  }
  fC() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      if (((_a = hooks.isDirty) == null ? void 0 : _a.call(hooks, this)) === true) {
        return true;
      }
    }
    return false;
  }
  gC() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.markUpdated) == null ? void 0 : _a.call(hooks, this);
    }
  }
  jC() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.cleanup) == null ? void 0 : _a.call(hooks, this);
    }
  }
  _processWebGL(expressions) {
    const repo = this.webglResourceRepository;
    const componentTids = this.GB.getComponentTIDs();
    const renderingComponentTids = this.GB.getRenderingComponentTIDs();
    for (const stage of Component._processStages) {
      const methodName = stage.methodName;
      const commonMethodName = `common_${methodName}`;
      if (stage === ProcessStage.Render) {
        repo.getMultiDrawRepository(this).rebuildDirtyGroups();
        this.HB.update(expressions);
        MeshRendererComponent.common_$prerender(this);
        for (const exp of expressions) {
          for (const componentTid of renderingComponentTids) {
            const componentClass = ComponentRepository.getComponentClass(componentTid);
            for (const renderPass of exp.renderPasses) {
              if (typeof spector !== "undefined") {
                spector.setMarker(`| ${exp.uniqueName}: ${renderPass.uniqueName}#`);
              }
              renderPass.doPreRender();
              repo.switchDepthTest(renderPass.isDepthTest);
              this.bindFramebufferWebGL(renderPass);
              this.setViewportForNormalRendering(renderPass);
              this.setScissorForNormalRendering(renderPass);
              if (componentTid === WellKnownComponentTIDs.MeshRendererComponentTID) {
                this.zB.clearFrameBuffer(this, renderPass);
              }
              renderPass._isChangedSortRenderResult = false;
              const primitiveUids = MeshRendererComponent.sort_$render(this, renderPass);
              let doRender = renderPass._renderedSomethingBefore;
              if (doRender) {
                const componentClass_commonMethod = componentClass[commonMethodName];
                if (componentClass_commonMethod) {
                  const renderedSomething = componentClass_commonMethod({
                    processApproach: this.yB,
                    renderPass,
                    processStage: stage,
                    renderPassTickCount: this.DB,
                    primitiveUids,
                    displayIdx: 0,
                    engine: this
                  });
                  renderPass._renderedSomethingBefore = renderedSomething;
                }
              }
              if (componentTid === WellKnownComponentTIDs.EffekseerComponentTID && renderPass.entities.length > 0) {
                const webGLResourceRepository = this.webglResourceRepository;
                const currentTexture2DBindings = webGLResourceRepository.getCurrentTexture2DBindingsForEffekseer();
                webGLResourceRepository.setWebGLStateToDefaultForEffekseer();
                for (const entity of renderPass.entities) {
                  const effekseerComponent = entity.tryToGetEffekseer();
                  if (effekseerComponent != null) {
                    effekseerComponent.$render();
                  }
                }
                webGLResourceRepository.restoreTexture2DBindingsForEffekseer(currentTexture2DBindings);
              }
              this.DB++;
              renderPass._copyFramebufferToResolveFramebuffersWebGL();
              renderPass.doPostRender();
            }
          }
        }
      } else {
        if (MeshRendererComponent.hasPendingLoad || this.fC() || TransformComponent.getUpdateCount(this) !== this.Lc || CameraComponent.getCurrentCameraUpdateCount(this) !== this.KB || Primitive.getPrimitiveCount() !== this.LB || LightComponent.getUpdateCount(this) !== this.Mc) {
          for (const componentTid of componentTids) {
            const componentClass = ComponentRepository.getComponentClass(componentTid);
            const componentClass_commonMethod = componentClass[commonMethodName];
            if (componentClass_commonMethod) {
              componentClass_commonMethod({
                processApproach: this.yB,
                renderPass: void 0,
                processStage: stage,
                renderPassTickCount: this.DB,
                displayIdx: 0,
                engine: this
              });
            }
            componentClass.process(this, componentClass, stage);
          }
        }
      }
      if (stage === ProcessStage.Logic) {
        SceneGraphComponent._updateTransformGizmosByCameraChange(this);
        LightComponent._updateLightGizmosByCameraChange(this);
      }
    }
    this.KB = CameraComponent.getCurrentCameraUpdateCount(this);
    this.gC();
    this.Lc = TransformComponent.getUpdateCount(this);
    this.LB = Primitive.getPrimitiveCount();
    this.Mc = LightComponent.getUpdateCount(this);
  }
  static get processTime() {
    return Time.lastTimeTimeIntervalInMilliseconds;
  }
  static get timeAtProcessBegin() {
    return Time.timeAtProcessBeginMilliseconds;
  }
  static get timeAtProcessEnd() {
    return Time.timeAtProcessEndMilliseconds;
  }
  static createCamera(engine) {
    const cameraEntity = createCameraEntity(engine, true);
    cameraEntity.getTransform().localPosition = Vector3.fromCopyArray([0, 0, 1]);
    cameraEntity.getCamera().type = CameraType.Orthographic;
    cameraEntity.getCamera().zNear = 0.1;
    cameraEntity.getCamera().zFar = 1e4;
    const webCGApiRepository = engine.cgApiResourceRepository;
    const [width, height] = webCGApiRepository.getCanvasSize();
    cameraEntity.getCamera().xMag = width / height;
    cameraEntity.getCamera().yMag = 1;
  }
  setViewportForNormalRendering(renderPass) {
    const webXRSystem = this.xB;
    const webARSystem = this.BB;
    if ((!(webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) || !renderPass.isVrRendering) && !(webARSystem == null ? void 0 : webARSystem.isWebARMode)) {
      this.zB.setViewport(this, renderPass.getViewport());
    }
  }
  /**
   * Applies the pass's scissor rectangle for normal (non-XR) rendering.
   *
   * The scissor is a culling hint; XR/AR passes use their own viewports, so they
   * run without one.
   */
  setScissorForNormalRendering(renderPass) {
    const webXRSystem = this.xB;
    const webARSystem = this.BB;
    const repository = this.zB;
    if ((!(webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) || !renderPass.isVrRendering) && !(webARSystem == null ? void 0 : webARSystem.isWebARMode)) {
      repository.setScissorRect(renderPass);
    } else {
      repository.setScissorRect(void 0);
    }
  }
  bindFramebufferWebGL(renderPass) {
    const webXRSystem = this.xB;
    const webARSystem = this.BB;
    if ((webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && renderPass.isOutputForVr) {
      const glw = this.zB.currentWebGLContextWrapper;
      const gl = glw.getRawContext();
      gl.bindFramebuffer(gl.FRAMEBUFFER, webXRSystem.framebuffer);
    } else if (webARSystem == null ? void 0 : webARSystem.isWebARMode) {
      const glw = this.zB.currentWebGLContextWrapper;
      const gl = glw.getRawContext();
      gl.bindFramebuffer(gl.FRAMEBUFFER, webARSystem.framebuffer);
    } else {
      this.zB.bindFramebuffer(renderPass.getFramebuffer());
      this.zB.setDrawTargets(renderPass);
    }
  }
  qC() {
    console.log(
      `%cRhodonite%cWeb3D Library%c %cversion%c${VERSION.version}%c %cbranch%c${VERSION.branch}%c %cmode%c${this.yB.str}`,
      "font-weight: bold; padding: 4px 8px; border-radius: 6px 0px 0px 6px; background: linear-gradient(to right, #ff0084 0%,#ff0022 100%);",
      "padding: 4px; border-radius: 0px 6px 6px 0px; background: linear-gradient(to right, #8400ff 0%,#4400ff 100%);",
      "",
      "background: #666; padding: 4px; border-radius: 6px 0px 0px 6px",
      "background: firebrick; padding: 4px; border-radius: 0px 6px 6px 0px",
      "",
      "background: #666; padding: 4px; border-radius: 6px 0px 0px 6px",
      "background: green; padding: 4px; border-radius: 0px 6px 6px 0px",
      "",
      "background: #666; padding: 4px; border-radius: 6px 0px 0px 6px",
      "background: blue; padding: 4px; border-radius: 0px 6px 6px 0px"
    );
  }
  /**
   * Initialize the Rhodonite system.
   *
   * @remarks
   * Don't forget `await` to use this method.
   *
   * @example
   * ```
   * const engine = await Rn.Engine.init({
   *   approach: Rn.ProcessApproach.WebGL2,
   *   canvas: document.getElementById('world') as HTMLCanvasElement,
   * });
   * ```
   *
   * @param desc
   * @returns
   */
  /**
   * Registers the component classes the engine itself processes every frame.
   *
   * @remarks
   * Other component classes are registered on first use by `EntityRepository.addComponentToEntity`.
   * The core classes are registered here because the render loop looks up the MeshRendererComponent class
   * by its ComponentTID, because SkeletalComponent's bone data members must be registered before any shader is
   * generated, and because entity helpers such as `createGroupEntity` and `createMeshEntity` add
   * them by ComponentTID: importing the classes there would create circular imports between the
   * components, the gizmos and the mesh helpers.
   */
  static rC() {
    ComponentRepository._ensureComponentClassRegistered(TransformComponent);
    ComponentRepository._ensureComponentClassRegistered(SceneGraphComponent);
    ComponentRepository._ensureComponentClassRegistered(MeshComponent);
    ComponentRepository._ensureComponentClassRegistered(MeshRendererComponent);
    ComponentRepository._ensureComponentClassRegistered(CameraComponent);
    ComponentRepository._ensureComponentClassRegistered(LightComponent);
    ComponentRepository._ensureComponentClassRegistered(SkeletalComponent);
  }
  static async init(desc) {
    var _a, _b, _c, _d, _e, _f;
    if (desc.approach !== ProcessApproach.None && desc.approach !== ProcessApproach.WebGL2 && desc.approach !== ProcessApproach.WebGPU) {
      const value = (_b = (_a = desc.approach) == null ? void 0 : _a.str) != null ? _b : String(desc.approach);
      throw new Error(
        `Unsupported process approach "${value}". The "Uniform" and "DataTexture" modes were removed. Use ProcessApproach.WebGL2 ("WebGL2") or ProcessApproach.WebGPU ("WebGPU").`
      );
    }
    if (desc.approach === ProcessApproach.WebGL2 && typeof __RN_WEBGL__ !== "undefined" && !__RN_WEBGL__) {
      throw new Error("ProcessApproach.WebGL2 is unavailable: this build was bundled with __RN_WEBGL__ = false.");
    }
    if (desc.approach === ProcessApproach.WebGPU && typeof __RN_WEBGPU__ !== "undefined" && !__RN_WEBGPU__) {
      throw new Error("ProcessApproach.WebGPU is unavailable: this build was bundled with __RN_WEBGPU__ = false.");
    }
    _Engine.rC();
    const rnXRModule = ((_c = desc.xr) != null ? _c : _Engine._loadXRByDefault) ? await ModuleManager.getInstance().loadModule("xr") : void 0;
    let maxGPUDataStorageSize = 0;
    let cgApiResourceRepository;
    let gpuIdentity;
    if (desc.approach === ProcessApproach.WebGPU) {
      let addFeature2 = function(feature) {
        if (adapter.features.has(feature)) {
          features.push(feature);
        }
      };
      var addFeature = addFeature2;
      await ModuleManager.getInstance().loadModule("webgpu");
      const webGpuResourceRepository = CGAPIResourceRepository.getWebGpuResourceRepository();
      const webgpuModule = ModuleManager.getInstance().getModule("webgpu");
      const WebGpuDeviceWrapperClass = webgpuModule.WebGpuDeviceWrapper;
      const adapter = await navigator.gpu.requestAdapter({ xrCompatible: true });
      gpuIdentity = ((_d = desc.config) == null ? void 0 : _d.isComputeSkinningWorkaroundEnabled) !== false ? detectGpuIdentity(adapter) : void 0;
      const { maxBufferSize, maxStorageBufferBindingSize } = adapter.limits;
      const features = [];
      addFeature2("float32-filterable");
      addFeature2("rg11b10ufloat-renderable");
      addFeature2("texture-compression-bc");
      addFeature2("texture-compression-etc2");
      addFeature2("texture-compression-astc");
      addFeature2("timestamp-query");
      const device = await adapter.requestDevice({
        requiredFeatures: features,
        requiredLimits: {
          maxStorageBufferBindingSize,
          maxBufferSize
        }
      });
      maxGPUDataStorageSize = maxStorageBufferBindingSize;
      const webGpuDeviceWrapper = new WebGpuDeviceWrapperClass(desc.canvas, adapter, device);
      webGpuResourceRepository.addWebGpuDeviceWrapper(webGpuDeviceWrapper);
      webGpuResourceRepository.recreateSystemDepthTexture();
      webGpuResourceRepository.createBindGroupLayoutForDrawParameters();
      cgApiResourceRepository = webGpuResourceRepository;
    } else if (desc.approach === ProcessApproach.WebGL2) {
      await ModuleManager.getInstance().loadModule("webgl");
      cgApiResourceRepository = CGAPIResourceRepository.getWebGLResourceRepository();
      cgApiResourceRepository.generateWebGLContext(
        (_e = desc.config) != null ? _e : new Config(),
        desc.canvas,
        true,
        desc.webglOption
      );
      cgApiResourceRepository.switchDepthTest(true);
      maxGPUDataStorageSize = cgApiResourceRepository.currentWebGLContextWrapper.getMaxTextureSize() ** 2 * 4 * 4;
    } else {
      maxGPUDataStorageSize = 1024 ** 2 * 4 * 4;
    }
    const engine = new _Engine(desc.approach, cgApiResourceRepository, maxGPUDataStorageSize, desc.config, rnXRModule);
    engine.CB.currentProcessApproach = desc.approach;
    engine.IB.eventTargetDom = (_f = engine.IB.eventTargetDom) != null ? _f : desc.canvas;
    if (desc.approach === ProcessApproach.WebGPU) {
      engine.AB = cgApiResourceRepository;
    }
    if (desc.approach === ProcessApproach.WebGL2) {
      engine.RB = cgApiResourceRepository;
    }
    engine.zB = cgApiResourceRepository;
    if (gpuIdentity !== void 0 && engine.config.isComputeSkinningWorkaroundEnabled) {
      const brokenGpu = findComputeDeformationBrokenGpu(gpuIdentity);
      if (brokenGpu !== void 0) {
        engine.config.isComputeSkinningEnabled = false;
        engine.engineState.computeSkinningWorkaroundGpu = brokenGpu;
        engine.logger.warn(
          `Rhodonite: compute skinning is disabled because this GPU (${brokenGpu}) is known to misrender it. Skinned and morphing meshes are deformed in the vertex shaders instead, and the other meshes keep the GPU culling. Set Config.isComputeSkinningWorkaroundEnabled = false to keep the compute skinning.`
        );
      }
    }
    if (desc.notToDisplayRnInfoAtInit !== true) {
      engine.qC();
    }
    const globalDataRepository = engine.QB;
    globalDataRepository.initialize(desc.approach);
    if (desc.canvas != null && desc.approach === ProcessApproach.WebGL2) {
      desc.canvas.addEventListener(
        "webglcontextlost",
        ((event) => {
          event.preventDefault();
          engine.stopRenderLoop();
          engine.logger.error("WebGL context lost occurred.");
        }).bind(this)
      );
      desc.canvas.addEventListener("webglcontextrestored", () => {
        engine.logger.error("WebGL context restored.");
        engine.restartRenderLoop();
      });
    }
    engine.JB = await DummyTextures.init(engine);
    engine.CB.viewportAspectRatio = desc.canvas != null ? desc.canvas.width / desc.canvas.height : 1;
    return engine;
  }
  get processApproach() {
    return this.yB;
  }
  resizeCanvas(width, height) {
    const repo = this.cgApiResourceRepository;
    repo.resizeCanvas(width, height);
    this.CB.viewportAspectRatio = width / height;
  }
  getCanvasSize() {
    const repo = this.cgApiResourceRepository;
    return repo.getCanvasSize();
  }
  getCurrentWebGLContextWrapper() {
    return this.zB.currentWebGLContextWrapper;
  }
  get entityRepository() {
    return this.Ze;
  }
  get componentRepository() {
    return this.GB;
  }
  get componentMemoryRegistry() {
    return this.UB;
  }
  /**
   * The WebXR (VR) system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webXRSystem() {
    if (this.xB == null) {
      throw new Error(_Engine.hC);
    }
    return this.xB;
  }
  /**
   * The WebAR system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webARSystem() {
    if (this.BB == null) {
      throw new Error(_Engine.hC);
    }
    return this.BB;
  }
  /** Whether the XR support (WebXR and WebAR systems) is enabled. */
  get isXREnabled() {
    return this.xB != null;
  }
  /**
   * The WebXR system, or undefined when the XR support is not enabled.
   * Internal code uses it so that rendering without XR never needs the XR module.
   * @internal
   */
  get _webXRSystemIfEnabled() {
    return this.xB;
  }
  /**
   * The WebAR system, or undefined when the XR support is not enabled.
   * @internal
   */
  get _webARSystemIfEnabled() {
    return this.BB;
  }
  /**
   * Enables the WebXR/WebAR support after initialization by loading the XR module.
   * Does nothing when it is already enabled (e.g. by `Engine.init({ xr: true })`).
   *
   * @returns The WebXR system
   *
   * @example
   * ```typescript
   * const webXRSystem = await engine.enableXR();
   * await webXRSystem.readyForWebXR(buttonElement, basePath);
   * ```
   */
  async enableXR() {
    if (this.xB == null) {
      const rnXRModule = await ModuleManager.getInstance().loadModule("xr");
      if (this.xB == null) {
        this.cC(rnXRModule);
      }
    }
    return this.xB;
  }
  cC(rnXRModule) {
    this.xB = rnXRModule.WebXRSystem.init(this);
    this.BB = rnXRModule.WebARSystem.init(this);
  }
  get memoryManager() {
    return this.Gi;
  }
  get globalDataRepository() {
    return this.QB;
  }
  /**
   * Starts loading the light cluster system. Called when the first light is added; applications without lights
   * never download it.
   * @internal
   */
  _requestLightClusterSystem() {
    if (this.g || this.WB != null) {
      return;
    }
    this.WB = import("../renderer/lightCluster/LightClusterSystem.js").then(({ LightClusterSystem }) => {
      if (this.g) {
        return;
      }
      this.HB = new LightClusterSystem(this);
      this.YB = true;
    }).catch((error) => {
      Logger.default.warn(`Failed to load the light cluster system: ${error}`);
    });
  }
  /**
   * Waits for the real light cluster system. Tests and applications that need it immediately call this.
   * @internal
   */
  async _ensureLightClusterSystem() {
    this._requestLightClusterSystem();
    await this.WB;
    return this.HB;
  }
  /**
   * The system that builds the light lists of Clustered Forward rendering.
   */
  get lightClusterSystem() {
    return this.HB;
  }
  get materialRepository() {
    return this.VB;
  }
  get webglResourceRepository() {
    return this.RB;
  }
  get cgApiResourceRepository() {
    return this.zB;
  }
  get webGpuResourceRepository() {
    return this.AB;
  }
  get dummyTextures() {
    return this.JB;
  }
  get engineState() {
    return this.CB;
  }
  get config() {
    return this.IB;
  }
  /**
   * A version that is incremented when the GPU instance data was written outside the component update
   * counts that the rendering strategies compare (e.g. the jitter of temporal anti-aliasing or the previous
   * world matrices it keeps). The strategies re-upload the GPU instance data when it changed.
   *
   * @internal
   */
  get _gpuInstanceDataVersion() {
    return this.ZB;
  }
  /**
   * Requests an upload of the GPU instance data in the next prerender stage. Unlike a component update, it does
   * not re-run the logic stage of the components.
   *
   * @internal
   */
  _markGpuInstanceDataDirty() {
    this.ZB++;
  }
  /**
   * Whether the morph weights uniform buffer also holds the blend shape weights of the previous frame (for the
   * motion vectors of temporal anti-aliasing). See `BlendShapeComponent._getMorphWeightsVec4Count`.
   *
   * @internal
   */
  get _isPreviousMorphWeightsEnabled() {
    return this._B;
  }
  /**
   * Makes the morph weights uniform buffer hold the blend shape weights of the previous frame as well.
   *
   * @remarks
   * This cannot be turned off again: the shaders compiled afterwards declare the larger buffer, and they must keep
   * working with it.
   *
   * @internal
   */
  _enablePreviousMorphWeights() {
    this._B = true;
  }
  get logger() {
    return this.XB;
  }
  /**
   * Gets the shader program cache for this engine instance.
   * This cache maps shader text to compiled shader program UIDs.
   * Each engine has its own cache to prevent cross-contamination between WebGL contexts.
   * @internal
   */
  get shaderProgramCache() {
    return this.iC;
  }
};
/**
 * Whether `Engine.init` loads the XR support when `EngineInitDescription.xr` is omitted.
 * The default `Rn` namespace export sets it to true for compatibility.
 * @internal
 */
_Engine._loadXRByDefault = false;
_Engine.$B = /* @__PURE__ */ new Map();
_Engine.aC = 0;
_Engine.hC = "The XR support is not enabled. Initialize the engine with Engine.init({ xr: true }) or call await engine.enableXR() first. The default Rn namespace export enables it automatically.";
var Engine = _Engine;
export {
  Engine
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBFZmZla3NlZXJDb21wb25lbnQgfSBmcm9tICcuLi8uLi9lZmZla3NlZXIvRWZmZWtzZWVyQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgQnl0ZSwgSW5kZXgsIE9iamVjdFVJRCwgUHJpbWl0aXZlVUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgVkVSU0lPTiB9IGZyb20gJy4uLy4uL3ZlcnNpb24nO1xuaW1wb3J0IHR5cGUgeyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uLy4uL3dlYmdsL1dlYkdMUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgV2ViR3B1RGV2aWNlV3JhcHBlciB9IGZyb20gJy4uLy4uL3dlYmdwdS9XZWJHcHVEZXZpY2VXcmFwcGVyJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vd2ViZ3B1L1dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IFJuWFIgfSBmcm9tICcuLi8uLi94ci9tYWluJztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBjcmVhdGVDYW1lcmFFbnRpdHkgfSBmcm9tICcuLi9jb21wb25lbnRzL0NhbWVyYS9jcmVhdGVDYW1lcmFFbnRpdHknO1xuaW1wb3J0IHsgTGlnaHRDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL0xpZ2h0L0xpZ2h0Q29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL01lc2gvTWVzaENvbXBvbmVudCc7XG5pbXBvcnQgeyBNZXNoUmVuZGVyZXJDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9NZXNoUmVuZGVyZXJDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB7IFNrZWxldGFsQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9Ta2VsZXRhbC9Ta2VsZXRhbENvbXBvbmVudCc7XG5pbXBvcnQgeyBUcmFuc2Zvcm1Db21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL1RyYW5zZm9ybS9UcmFuc2Zvcm1Db21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBDb21wb25lbnRNZW1vcnlSZWdpc3RyeSB9IGZyb20gJy4uL2NvcmUvQ29tcG9uZW50TWVtb3J5UmVnaXN0cnknO1xuaW1wb3J0IHsgQ29tcG9uZW50UmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvQ29tcG9uZW50UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzIH0gZnJvbSAnLi4vY29yZS9Db21wb25lbnRSdW50aW1lSG9va3MnO1xuaW1wb3J0IHsgQ29uZmlnIH0gZnJvbSAnLi4vY29yZS9Db25maWcnO1xuaW1wb3J0IHsgRW50aXR5UmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvRW50aXR5UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBHbG9iYWxEYXRhUmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvR2xvYmFsRGF0YVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgTWVtb3J5TWFuYWdlciB9IGZyb20gJy4uL2NvcmUvTWVtb3J5TWFuYWdlcic7XG5pbXBvcnQgeyBDYW1lcmFUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ2FtZXJhVHlwZSc7XG5pbXBvcnQgeyBQcm9jZXNzQXBwcm9hY2gsIHR5cGUgUHJvY2Vzc0FwcHJvYWNoRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1Byb2Nlc3NBcHByb2FjaCc7XG5pbXBvcnQgeyBQcm9jZXNzU3RhZ2UgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Qcm9jZXNzU3RhZ2UnO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB0eXBlIHsgSVNjZW5lR3JhcGhFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgeyBEdW1teVRleHR1cmVzIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvRHVtbXlUZXh0dXJlcyc7XG5pbXBvcnQgdHlwZSB7IFNjYWxhciB9IGZyb20gJy4uL21hdGgvU2NhbGFyJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjMnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uL21pc2MvSXMnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgVGltZSB9IGZyb20gJy4uL21pc2MvVGltZSc7XG5pbXBvcnQgeyBfZ2V0UGh5c2ljc0JhY2tlbmQgfSBmcm9tICcuLi9waHlzaWNzL1BoeXNpY3NCYWNrZW5kJztcbmltcG9ydCB7IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LCB0eXBlIElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB7IEV4cHJlc3Npb24gfSBmcm9tICcuLi9yZW5kZXJlci9FeHByZXNzaW9uJztcbmltcG9ydCB7IEZyYW1lIH0gZnJvbSAnLi4vcmVuZGVyZXIvRnJhbWUnO1xuaW1wb3J0IHR5cGUgeyBJTGlnaHRDbHVzdGVyU3lzdGVtIH0gZnJvbSAnLi4vcmVuZGVyZXIvbGlnaHRDbHVzdGVyL0xpZ2h0Q2x1c3RlclN5c3RlbVN0dWInO1xuaW1wb3J0IHsgTGlnaHRDbHVzdGVyU3lzdGVtU3R1YiB9IGZyb20gJy4uL3JlbmRlcmVyL2xpZ2h0Q2x1c3Rlci9MaWdodENsdXN0ZXJTeXN0ZW1TdHViJztcbmltcG9ydCB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB7IEVuZ2luZVN0YXRlIH0gZnJvbSAnLi9FbmdpbmVTdGF0ZSc7XG5pbXBvcnQgeyBkZXRlY3RHcHVJZGVudGl0eSwgZmluZENvbXB1dGVEZWZvcm1hdGlvbkJyb2tlbkdwdSwgdHlwZSBHcHVJZGVudGl0eSB9IGZyb20gJy4vR3B1RHJpdmVyV29ya2Fyb3VuZHMnO1xuaW1wb3J0IHsgTW9kdWxlTWFuYWdlciB9IGZyb20gJy4vTW9kdWxlTWFuYWdlcic7XG5cbmRlY2xhcmUgY29uc3Qgc3BlY3RvcjogYW55O1xuXG5pbXBvcnQgeyBXZWJHTEdwdVRpbWVyIH0gZnJvbSAnLi4vLi4vd2ViZ2wvV2ViR0xHcHVUaW1lcic7XG5pbXBvcnQgeyBfY2xlYW51cFdlYkdMU3RhdGVzQ2FjaGVGb3JFbmdpbmUgfSBmcm9tICcuLi8uLi93ZWJnbC9XZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kJztcbmltcG9ydCB0eXBlIHsgV2ViQVJTeXN0ZW0gfSBmcm9tICcuLi8uLi94ci9XZWJBUlN5c3RlbSc7XG5pbXBvcnQgdHlwZSB7IFdlYlhSU3lzdGVtIH0gZnJvbSAnLi4vLi4veHIvV2ViWFJTeXN0ZW0nO1xuaW1wb3J0IHsgUm5PYmplY3QgfSBmcm9tICcuLi9jb3JlL1JuT2JqZWN0JztcbmltcG9ydCB7IF9jbGVhbnVwR2l6bW9zRm9yRW5naW5lIH0gZnJvbSAnLi4vZ2l6bW9zL0dpem1vUmVnaXN0cnknO1xuaW1wb3J0IHsgX2NsZWFudXBSZW5kZXJQYXNzSGVscGVyRm9yRW5naW5lIH0gZnJvbSAnLi4vaGVscGVycy9SZW5kZXJQYXNzSGVscGVyJztcbmltcG9ydCB7IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50IH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQnO1xuaW1wb3J0IHsgTWF0ZXJpYWxSZXBvc2l0b3J5IH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWxSZXBvc2l0b3J5JztcblxudHlwZSBXZWJHUFVFeHRlcm5hbFJlbmRlclBhc3NPcHRpb25zID0geyBjb2xvckZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQ7IGRlcHRoRm9ybWF0PzogR1BVVGV4dHVyZUZvcm1hdCB9O1xuXG50eXBlIERlZmVycmVkRWZmZWtzZWVyV2ViR1BVUmVuZGVySm9iID0ge1xuICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzO1xuICBkaXNwbGF5SWR4OiBudW1iZXI7XG4gIHJlbmRlclBhc3NPcHRpb25zPzogV2ViR1BVRXh0ZXJuYWxSZW5kZXJQYXNzT3B0aW9ucztcbiAgZWZmZWtzZWVyQ29tcG9uZW50czogRWZmZWtzZWVyQ29tcG9uZW50W107XG59O1xuXG4vKipcbiAqIFRoZSBhcmd1bWVudCB0eXBlIGZvciBFbmdpbmUuaW5pdCgpIG1ldGhvZC5cbiAqL1xuaW50ZXJmYWNlIEVuZ2luZUluaXREZXNjcmlwdGlvbiB7XG4gIGFwcHJvYWNoOiBQcm9jZXNzQXBwcm9hY2hFbnVtO1xuICBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50O1xuICB3ZWJnbE9wdGlvbj86IFdlYkdMQ29udGV4dEF0dHJpYnV0ZXM7XG4gIG5vdFRvRGlzcGxheVJuSW5mb0F0SW5pdD86IGJvb2xlYW47XG4gIGNvbmZpZz86IENvbmZpZztcbiAgLyoqXG4gICAqIExvYWRzIHRoZSBXZWJYUi9XZWJBUiBzdXBwb3J0IChgZW5naW5lLndlYlhSU3lzdGVtYCwgYGVuZ2luZS53ZWJBUlN5c3RlbWApIGR1cmluZyBpbml0aWFsaXphdGlvbi5cbiAgICogRGVmYXVsdHMgdG8gZmFsc2UgZm9yIG5hbWVkIGltcG9ydHMsIGFuZCB0byB0cnVlIHdoZW4gdGhlIGRlZmF1bHQgYFJuYCBuYW1lc3BhY2UgZXhwb3J0IGlzIHVzZWQuXG4gICAqIEl0IGNhbiBhbHNvIGJlIGVuYWJsZWQgbGF0ZXIgd2l0aCBgYXdhaXQgZW5naW5lLmVuYWJsZVhSKClgLlxuICAgKi9cbiAgeHI/OiBib29sZWFuO1xufVxuXG4vKipcbiAqIFRoZSBlbmdpbmUgY2xhc3MgaXMgdGhlIGVudHJ5IHBvaW50IG9mIHRoZSBSaG9kb25pdGUgbGlicmFyeS5cbiAqXG4gKiBAZXhhbXBsZVxuICogYGBgXG4gKiBjb25zdCBlbmdpbmUgPSBhd2FpdCBSbi5FbmdpbmUuaW5pdCh7XG4gKiAgIGFwcHJvYWNoOiBSbi5Qcm9jZXNzQXBwcm9hY2guV2ViR0wyLFxuICogICBjYW52YXM6IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd3b3JsZCcpIGFzIEhUTUxDYW52YXNFbGVtZW50LFxuICogfSk7XG4gKlxuICogLi4uIChjcmVhdGUgc29tZXRoaW5nKSAuLi5cbiAqXG4gKiBlbmdpbmUuc3RhcnRSZW5kZXJMb29wKCh0aW1lLCBfbXlBcmcxLCBfbXlBcmcyKSA9PiB7XG4gKiAgIGVuZ2luZS5wcm9jZXNzKFtleHByZXNzaW9uXSk7XG4gKiB9LCBteUFyZzEsIG15QXJnMik7XG4gKiBgYGBcbiAqL1xuZXhwb3J0IGNsYXNzIEVuZ2luZSBleHRlbmRzIFJuT2JqZWN0IHtcbiAgcHJpdmF0ZSBfX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0bz86IEV4cHJlc3Npb247XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRm9yUHJvY2Vzc0F1dG8/OiBSZW5kZXJQYXNzO1xuICBwcml2YXRlIF9fcHJvY2Vzc0FwcHJvYWNoOiBQcm9jZXNzQXBwcm9hY2hFbnVtID0gUHJvY2Vzc0FwcHJvYWNoLk5vbmU7XG4gIHByaXZhdGUgX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTogSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk/OiBXZWJHTFJlc291cmNlUmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeT86IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX2VuZ2luZVN0YXRlID0gbmV3IEVuZ2luZVN0YXRlKCk7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzVGlja0NvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX2FuaW1hdGlvbkZyYW1lSWQgPSAtMTtcbiAgLyoqIFRoZSBvYmplY3QgKFdpbmRvdyBvciBYUlNlc3Npb24pIHRoYXQgb3ducyB0aGUgY3VycmVudCBhbmltYXRpb24gZnJhbWUgY2FsbGJhY2suICovXG4gIHByaXZhdGUgX19hbmltYXRpb25GcmFtZU9iamVjdD86IFdpbmRvdyB8IFhSU2Vzc2lvbjtcblxuICBwcml2YXRlIF9fcmVuZGVyTG9vcEZ1bmM/OiAodGltZTogbnVtYmVyLCAuLi5hcmdzOiBhbnlbXSkgPT4gdm9pZDtcbiAgcHJpdmF0ZSBfX2FyZ3M6IHVua25vd25bXSA9IFtdO1xuICBwcml2YXRlIF9fd2ViWFJTeXN0ZW0/OiBXZWJYUlN5c3RlbTtcbiAgcHJpdmF0ZSBfX3dlYkFSU3lzdGVtPzogV2ViQVJTeXN0ZW07XG4gIC8qKlxuICAgKiBXaGV0aGVyIGBFbmdpbmUuaW5pdGAgbG9hZHMgdGhlIFhSIHN1cHBvcnQgd2hlbiBgRW5naW5lSW5pdERlc2NyaXB0aW9uLnhyYCBpcyBvbWl0dGVkLlxuICAgKiBUaGUgZGVmYXVsdCBgUm5gIG5hbWVzcGFjZSBleHBvcnQgc2V0cyBpdCB0byB0cnVlIGZvciBjb21wYXRpYmlsaXR5LlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHN0YXRpYyBfbG9hZFhSQnlEZWZhdWx0ID0gZmFsc2U7XG4gIHByaXZhdGUgX19lbnRpdHlSZXBvc2l0b3J5OiBFbnRpdHlSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fY29tcG9uZW50UmVwb3NpdG9yeTogQ29tcG9uZW50UmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX2NvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5OiBDb21wb25lbnRNZW1vcnlSZWdpc3RyeTtcbiAgcHJpdmF0ZSBfX21lbW9yeU1hbmFnZXI/OiBNZW1vcnlNYW5hZ2VyO1xuICBwcml2YXRlIF9fbWF0ZXJpYWxSZXBvc2l0b3J5OiBNYXRlcmlhbFJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX19nbG9iYWxEYXRhUmVwb3NpdG9yeTogR2xvYmFsRGF0YVJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX19saWdodENsdXN0ZXJTeXN0ZW06IElMaWdodENsdXN0ZXJTeXN0ZW0gPSBuZXcgTGlnaHRDbHVzdGVyU3lzdGVtU3R1YigpO1xuICBwcml2YXRlIF9fbGlnaHRDbHVzdGVyU3lzdGVtUHJvbWlzZT86IFByb21pc2U8dm9pZD47XG4gIHByaXZhdGUgX19pc0xpZ2h0Q2x1c3RlclN5c3RlbUxvYWRlZCA9IGZhbHNlO1xuICBwcml2YXRlIF9faXNEZXN0cm95ZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2NvbmZpZzogQ29uZmlnO1xuICBwcml2YXRlIF9fbG9nZ2VyOiBMb2dnZXI7XG4gIHByaXZhdGUgX19kdW1teVRleHR1cmVzPzogRHVtbXlUZXh0dXJlcztcbiAgcHJpdmF0ZSBfX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RQcmltaXRpdmVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19ncHVJbnN0YW5jZURhdGFWZXJzaW9uID0gMDtcbiAgcHJpdmF0ZSBfX2lzUHJldmlvdXNNb3JwaFdlaWdodHNFbmFibGVkID0gZmFsc2U7XG4gIC8qKiBTaGFkZXIgcHJvZ3JhbSBjYWNoZSBtYXAgZm9yIHRoaXMgZW5naW5lIGluc3RhbmNlLiBNYXBzIHNoYWRlciB0ZXh0IHRvIHByb2dyYW0gVUlEcy4gKi9cbiAgcHJpdmF0ZSBfX3NoYWRlclByb2dyYW1DYWNoZTogTWFwPHN0cmluZywgbnVtYmVyPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX2dwdVRpbWVyRW5hYmxlZCA9IGZhbHNlO1xuICBwcml2YXRlIF9fd2ViZ2xHcHVUaW1lcj86IFdlYkdMR3B1VGltZXI7XG4gIHByaXZhdGUgc3RhdGljIF9fZW5naW5lczogTWFwPE9iamVjdFVJRCwgRW5naW5lPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19lbmdpbmVDb3VudCA9IDA7XG4gIHByaXZhdGUgX19lbmdpbmVVaWQ6IEluZGV4ID0gLTE7XG5cbiAgcHJpdmF0ZSBjb25zdHJ1Y3RvcihcbiAgICBwcm9jZXNzQXBwcm9hY2g6IFByb2Nlc3NBcHByb2FjaEVudW0sXG4gICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk6IElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSxcbiAgICBtYXhHUFVEYXRhU3RvcmFnZVNpemU6IEJ5dGUsXG4gICAgY29uZmlnPzogQ29uZmlnLFxuICAgIHJuWFJNb2R1bGU/OiBSblhSXG4gICkge1xuICAgIHN1cGVyKCk7XG4gICAgdGhpcy5fX2NvbmZpZyA9IGNvbmZpZyA/PyBuZXcgQ29uZmlnKCk7XG4gICAgdGhpcy5fX2xvZ2dlciA9IG5ldyBMb2dnZXIoKTtcbiAgICB0aGlzLl9fbG9nZ2VyLmxvZ0xldmVsID0gdGhpcy5fX2NvbmZpZy5sb2dMZXZlbDtcbiAgICB0aGlzLl9fZW5naW5lVWlkID0gRW5naW5lLl9fZW5naW5lQ291bnQ7XG4gICAgdGhpcy5fX3Byb2Nlc3NBcHByb2FjaCA9IHByb2Nlc3NBcHByb2FjaDtcbiAgICB0aGlzLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICB0aGlzLl9fY29tcG9uZW50TWVtb3J5UmVnaXN0cnkgPSBuZXcgQ29tcG9uZW50TWVtb3J5UmVnaXN0cnkoKTtcbiAgICB0aGlzLl9fY29tcG9uZW50UmVwb3NpdG9yeSA9IG5ldyBDb21wb25lbnRSZXBvc2l0b3J5KHRoaXMpO1xuICAgIHRoaXMuX19lbnRpdHlSZXBvc2l0b3J5ID0gbmV3IEVudGl0eVJlcG9zaXRvcnkodGhpcyk7XG4gICAgdGhpcy5fX21hdGVyaWFsUmVwb3NpdG9yeSA9IG5ldyBNYXRlcmlhbFJlcG9zaXRvcnkoKTtcbiAgICB0aGlzLl9fbWVtb3J5TWFuYWdlciA9IE1lbW9yeU1hbmFnZXIuY3JlYXRlSW5zdGFuY2VJZk5vdENyZWF0ZWQodGhpcywgbWF4R1BVRGF0YVN0b3JhZ2VTaXplKTtcbiAgICAvLyBUaGUgWFIgc3lzdGVtcyBjcmVhdGUgdGhlaXIgdmlld2VyIGFuZCBjYW1lcmEgZW50aXRpZXMsIHNvIHRoZXkgYXJlIGluaXRpYWxpemVkIGF0IHRoZSBzYW1lIHBvaW50IGFzXG4gICAgLy8gYmVmb3JlIHRoZSBYUiBzdXBwb3J0IGJlY2FtZSBvcHRpb25hbDsgZW50aXR5IGFuZCBjb21wb25lbnQgSURzIHN0YXkgdW5jaGFuZ2VkIHdoZW4gaXQgaXMgZW5hYmxlZC5cbiAgICBpZiAocm5YUk1vZHVsZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9faW5pdFhSU3lzdGVtcyhyblhSTW9kdWxlKTtcbiAgICB9XG4gICAgdGhpcy5fX2dsb2JhbERhdGFSZXBvc2l0b3J5ID0gR2xvYmFsRGF0YVJlcG9zaXRvcnkuaW5pdCh0aGlzKTtcbiAgICBFbmdpbmUuX19lbmdpbmVDb3VudCsrO1xuICB9XG5cbiAgcHVibGljIGdldCBlbmdpbmVVaWQoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmVVaWQ7XG4gIH1cblxuICBwdWJsaWMgc3RhdGljIGdldEVuZ2luZShvYmplY3RVaWQ6IE9iamVjdFVJRCkge1xuICAgIGNvbnN0IGVuZ2luZSA9IEVuZ2luZS5fX2VuZ2luZXMuZ2V0KG9iamVjdFVpZCk7XG4gICAgaWYgKElzLm5vdC5leGlzdChlbmdpbmUpKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gZW5naW5lO1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIHRoZSBlbmdpbmUgYW5kIHJlbGVhc2VzIGFsbCBhc3NvY2lhdGVkIHJlc291cmNlcy5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgYSBjb21wcmVoZW5zaXZlIGNsZWFudXAgb2YgYWxsIGVuZ2luZSByZXNvdXJjZXMgaW5jbHVkaW5nOlxuICAgKiAtIFN0b3BwaW5nIHRoZSByZW5kZXIgbG9vcFxuICAgKiAtIEludmFsaWRhdGluZyBhbGwgc2hhZGVyIGNhY2hlcyBpbiBtYXRlcmlhbHNcbiAgICogLSBEZWxldGluZyBhbGwgZW50aXRpZXMgYW5kIHRoZWlyIGNvbXBvbmVudHNcbiAgICogLSBEZXN0cm95aW5nIGFsbCB0ZXh0dXJlcyAoaW5jbHVkaW5nIGR1bW15IHRleHR1cmVzKVxuICAgKiAtIENsZWFyaW5nIG1hdGVyaWFsIHJlcG9zaXRvcnkgZGF0YVxuICAgKiAtIFJlbGVhc2luZyBHUFUgcmVzb3VyY2VzIChXZWJHTC9XZWJHUFUpXG4gICAqIC0gQ2xlYXJpbmcgbWVtb3J5IG1hbmFnZXIgYnVmZmVyc1xuICAgKlxuICAgKiBBZnRlciBjYWxsaW5nIHRoaXMgbWV0aG9kLCB0aGUgZW5naW5lIGluc3RhbmNlIHNob3VsZCBub3QgYmUgdXNlZC5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCBlbmdpbmUgPSBhd2FpdCBSbi5FbmdpbmUuaW5pdCh7IC4uLiB9KTtcbiAgICogLy8gLi4uIHVzZSB0aGUgZW5naW5lIC4uLlxuICAgKiBlbmdpbmUuZGVzdHJveSgpOyAvLyBDbGVhbiB1cCBhbGwgcmVzb3VyY2VzXG4gICAqIGBgYFxuICAgKi9cbiAgcHVibGljIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgdGhpcy5zdG9wUmVuZGVyTG9vcCgpO1xuICAgIHRoaXMuX19yZW5kZXJMb29wRnVuYyA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fYXJncyA9IFtdO1xuICAgIHRoaXMuX19kZXN0cm95UmVzb3VyY2VzKCk7XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgbWV0aG9kIHRoYXQgcGVyZm9ybXMgdGhlIGFjdHVhbCByZXNvdXJjZSBjbGVhbnVwLlxuICAgKiBDYWxsZWQgYWZ0ZXIgdGhlIHJlbmRlciBsb29wIGhhcyBmdWxseSBzdG9wcGVkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2Rlc3Ryb3lSZXNvdXJjZXMoKTogdm9pZCB7XG4gICAgdGhpcy5fX2lzRGVzdHJveWVkID0gdHJ1ZTtcblxuICAgIC8vIEludmFsaWRhdGUgYWxsIHNoYWRlciBjYWNoZXMgaW4gbWF0ZXJpYWxzIGJlZm9yZSBkZWxldGluZyBlbnRpdGllc1xuICAgIC8vIFRoaXMgZW5zdXJlcyBzaGFkZXJzIHdpbGwgYmUgcmVjb21waWxlZCB3aXRoIG5ldyBXZWJHTCByZXNvdXJjZXMgb24gbmV4dCBlbmdpbmUgaW5pdFxuICAgIHRoaXMuX19tYXRlcmlhbFJlcG9zaXRvcnkuX21ha2VTaGFkZXJJbnZhbGlkYXRlVG9BbGxNYXRlcmlhbHMoKTtcblxuICAgIC8vIERlbGV0ZSBhbGwgZW50aXRpZXMgKHRoaXMgYWxzbyBjbGVhbnMgdXAgYWxsIGNvbXBvbmVudHMpXG4gICAgY29uc3QgZW50aXRpZXMgPSB0aGlzLl9fZW50aXR5UmVwb3NpdG9yeS5fZ2V0RW50aXRpZXMoKTtcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiBlbnRpdGllcykge1xuICAgICAgdGhpcy5fX2VudGl0eVJlcG9zaXRvcnkuZGVsZXRlRW50aXR5KGVudGl0eS5lbnRpdHlVSUQpO1xuICAgIH1cblxuICAgIC8vIERlc3Ryb3kgZHVtbXkgdGV4dHVyZXNcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2R1bW15VGV4dHVyZXMpKSB7XG4gICAgICB0aGlzLl9fZHVtbXlUZXh0dXJlcy5kZXN0cm95KCk7XG4gICAgICB0aGlzLl9fZHVtbXlUZXh0dXJlcyA9IHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICAvLyBDbGVhciBXZWJHUFUgY2FjaGUgYW5kIHVuY29uZmlndXJlIGNvbnRleHQgaWYgdXNpbmcgV2ViR1BVXG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkpKSB7XG4gICAgICB0aGlzLl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmNsZWFyQ2FjaGUoKTtcbiAgICAgIC8vIFVuY29uZmlndXJlIHRoZSBXZWJHUFUgY2FudmFzIGNvbnRleHQgdG8gYWxsb3cgaXQgdG8gYmUgcmVjb25maWd1cmVkIG9uIG5leHQgaW5pdFxuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgZGV2aWNlV3JhcHBlciA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR3B1RGV2aWNlV3JhcHBlcigpO1xuICAgICAgICBpZiAoZGV2aWNlV3JhcHBlcikge1xuICAgICAgICAgIGRldmljZVdyYXBwZXIuY29udGV4dC51bmNvbmZpZ3VyZSgpO1xuICAgICAgICB9XG4gICAgICB9IGNhdGNoIChfZSkge1xuICAgICAgICAvLyBJZ25vcmUgZXJyb3JzIGlmIGRldmljZSB3cmFwcGVyIGlzIG5vdCBhdmFpbGFibGVcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBEZXN0cm95IG1lbW9yeSBtYW5hZ2VyIGFuZCByZWxlYXNlIGFsbG9jYXRlZCBidWZmZXJzXG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19tZW1vcnlNYW5hZ2VyKSkge1xuICAgICAgdGhpcy5fX21lbW9yeU1hbmFnZXIuZGVzdHJveSgpO1xuICAgICAgdGhpcy5fX21lbW9yeU1hbmFnZXIgPSB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgLy8gT3B0aW9uYWwgY29tcG9uZW50IG1vZHVsZXMgY2xlYW4gdXAgdGhlaXIgb3duIEVuZ2luZS1rZXllZCBzdGF0ZS5cbiAgICB0aGlzLl9fY2xlYW51cENvbXBvbmVudFJ1bnRpbWVIb29rcygpO1xuXG4gICAgLy8gQ2xlYW4gdXAgc3RhdGljIHJlc291cmNlcyBpbiBjb21wb25lbnRzIHRoYXQgdXNlIEVuZ2luZS1rZXllZCBtYXBzXG4gICAgVHJhbnNmb3JtQ29tcG9uZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuICAgIFNjZW5lR3JhcGhDb21wb25lbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG4gICAgQ2FtZXJhQ29tcG9uZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuICAgIExpZ2h0Q29tcG9uZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcbiAgICBfZ2V0UGh5c2ljc0JhY2tlbmQoKT8uY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcblxuICAgIC8vIENsZWFuIHVwIGdpem1vIHJlc291cmNlcyB0aGF0IGFyZSBtYW5hZ2VkIHBlci1FbmdpbmVcbiAgICBfY2xlYW51cEdpem1vc0ZvckVuZ2luZSh0aGlzKTtcblxuICAgIC8vIENsZWFuIHVwIG1hdGVyaWFsIGNvbnRlbnQgY2FjaGVzIGZvciB0aGlzIGVuZ2luZVxuICAgIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuXG4gICAgLy8gQ2xlYW4gdXAgUmVuZGVyUGFzc0hlbHBlciBzYW1wbGVyIGNhY2hlIGZvciB0aGlzIGVuZ2luZVxuICAgIF9jbGVhbnVwUmVuZGVyUGFzc0hlbHBlckZvckVuZ2luZSh0aGlzKTtcblxuICAgIC8vIENsZWFuIHVwIFdlYkdMIHN0YXRlIGNhY2hlIGZvciB0aGlzIGVuZ2luZSAoYmxlbmQgbW9kZXMsIGN1bGwgZmFjZSwgZXRjLilcbiAgICBfY2xlYW51cFdlYkdMU3RhdGVzQ2FjaGVGb3JFbmdpbmUodGhpcyk7XG5cbiAgICB0aGlzLl9fd2ViZ2xHcHVUaW1lcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX193ZWJnbEdwdVRpbWVyID0gdW5kZWZpbmVkO1xuXG4gICAgLy8gQ2xlYXIgY29tcG9uZW50IG1lbW9yeSByZWdpc3RyeVxuICAgIHRoaXMuX19jb21wb25lbnRNZW1vcnlSZWdpc3RyeS5kZXN0cm95KCk7XG5cbiAgICAvLyBDbGVhciBleHByZXNzaW9ucyBhbmQgcmVuZGVyIHBhc3NlcyB1c2VkIGZvciBwcm9jZXNzQXV0b1xuICAgIHRoaXMuX19leHByZXNzaW9uRm9yUHJvY2Vzc0F1dG8gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0byA9IHVuZGVmaW5lZDtcblxuICAgIC8vIFJlc2V0IGludGVybmFsIHN0YXRlXG4gICAgdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQgPSAwO1xuICAgIHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgICB0aGlzLl9fbGFzdFByaW1pdGl2ZUNvdW50ID0gLTE7XG5cbiAgICAvLyBSZW1vdmUgZnJvbSBzdGF0aWMgZW5naW5lcyBtYXAgYW5kIHVucmVnaXN0ZXJcbiAgICBFbmdpbmUuX19lbmdpbmVzLmRlbGV0ZSh0aGlzLm9iamVjdFVJRCk7XG4gICAgdGhpcy51bnJlZ2lzdGVyKCk7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnRzIGEgcmVuZGVyIGxvb3AuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYFxuICAgKiBlbmdpbmUuc3RhcnRSZW5kZXJMb29wKCh0aW1lLCBfbXlBcmcxLCBfbXlBcmcyKSA9PiB7XG4gICAqICAgZW5naW5lLnByb2Nlc3MoW2V4cHJlc3Npb25dKTtcbiAgICogfSwgbXlBcmcxLCBteUFyZzIpO1xuICAgKiBgYGBcbiAgICpcbiAgICogQHBhcmFtIHJlbmRlckxvb3BGdW5jIC0gZnVuY3Rpb24gdG8gYmUgY2FsbGVkIGluIGVhY2ggZnJhbWVcbiAgICogQHBhcmFtIGFyZ3MgLSBhcmd1bWVudHMgeW91IHdhbnQgdG8gYmUgcGFzc2VkIHRvIHJlbmRlckxvb3BGdW5jXG4gICAqL1xuICBwdWJsaWMgc3RhcnRSZW5kZXJMb29wKHJlbmRlckxvb3BGdW5jOiAodGltZTogbnVtYmVyLCAuLi5hcmdzOiBhbnlbXSkgPT4gdm9pZCwgLi4uYXJnczogYW55W10pIHtcbiAgICB0aGlzLl9fcmVuZGVyTG9vcEZ1bmMgPSByZW5kZXJMb29wRnVuYztcbiAgICB0aGlzLl9fYXJncyA9IGFyZ3M7XG5cbiAgICAvLyBDYW5jZWwgYSBzdGlsbCBwZW5kaW5nIGZyYW1lIGZpcnN0IHNvIHRoYXQgY2FsbGluZyBzdGFydFJlbmRlckxvb3AgdHdpY2VcbiAgICAvLyBuZXZlciBsZWF2ZXMgdHdvIGxvb3BzIHJ1bm5pbmcgaW4gcGFyYWxsZWwuXG4gICAgaWYgKHRoaXMuX19hbmltYXRpb25GcmFtZUlkICE9PSAtMSkge1xuICAgICAgdGhpcy5zdG9wUmVuZGVyTG9vcCgpO1xuICAgIH1cblxuICAgIGNvbnN0IGFuaW1hdGlvbkZyYW1lT2JqZWN0ID0gdGhpcy5fX2dldEFuaW1hdGlvbkZyYW1lT2JqZWN0KCk7XG4gICAgdGhpcy5fX2FuaW1hdGlvbkZyYW1lT2JqZWN0ID0gYW5pbWF0aW9uRnJhbWVPYmplY3Q7XG5cbiAgICAvLyBDYWNoZSBldmVyeXRoaW5nIHRoZSBob3QgcGF0aCBuZWVkcyBpbiBsb2NhbCB2YXJpYWJsZXMuIFJlc29sdmluZyB0aGVcbiAgICAvLyBgV2luZG93IHwgWFJTZXNzaW9uYCB1bmlvbiBhbmQgdGhlIGNsYXNzIGZpZWxkcyBvbiBldmVyeSBmcmFtZSBjb3N0cyBtb3JlXG4gICAgLy8gdGhhbiB0aGUgbG9vcCBib2R5IGl0c2VsZi5cbiAgICBjb25zdCByZXF1ZXN0QW5pbWF0aW9uRnJhbWUgPSBhbmltYXRpb25GcmFtZU9iamVjdC5yZXF1ZXN0QW5pbWF0aW9uRnJhbWUuYmluZChhbmltYXRpb25GcmFtZU9iamVjdCk7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fd2ViWFJTeXN0ZW07XG4gICAgY29uc3Qgd2ViQVJTeXN0ZW0gPSB0aGlzLl9fd2ViQVJTeXN0ZW07XG5cbiAgICAvLyBUaGUgZXh0cmEgYXJndW1lbnRzIGFyZSBpbW11dGFibGUgZm9yIHRoZSBsaWZldGltZSBvZiB0aGUgbG9vcCwgc28gdGhleVxuICAgIC8vIGFyZSBjb3BpZWQgb25jZS4gU2xvdCAwIGlzIHJlc2VydmVkIGZvciB0aGUgY3VycmVudCB0aW1lIGFuZCBvdmVyd3JpdHRlblxuICAgIC8vIGluIHBsYWNlLCB3aGljaCBrZWVwcyB0aGUgcGVyLWZyYW1lIHBhdGggZnJlZSBvZiBhcnJheSBhbGxvY2F0aW9ucyBhbmRcbiAgICAvLyBzcHJlYWQvYXBwbHkgb3ZlcmhlYWQgaW4gdGhlIGNvbW1vbiAobm8gZXh0cmEgYXJncykgY2FzZS5cbiAgICBjb25zdCBoYXNFeHRyYUFyZ3MgPSBhcmdzLmxlbmd0aCA+IDA7XG4gICAgY29uc3QgY2FsbEFyZ3M6IGFueVtdID0gaGFzRXh0cmFBcmdzID8gWzAsIC4uLmFyZ3NdIDogW107XG5cbiAgICBjb25zdCBpbnZva2VSZW5kZXJMb29wRnVuYyA9IGhhc0V4dHJhQXJnc1xuICAgICAgPyAodGltZTogbnVtYmVyKSA9PiB7XG4gICAgICAgICAgY2FsbEFyZ3NbMF0gPSB0aW1lO1xuICAgICAgICAgIHJlbmRlckxvb3BGdW5jLmFwcGx5KHJlbmRlckxvb3BGdW5jLCBjYWxsQXJncyBhcyBbbnVtYmVyLCAuLi5hbnlbXV0pO1xuICAgICAgICB9XG4gICAgICA6ICh0aW1lOiBudW1iZXIpID0+IHtcbiAgICAgICAgICByZW5kZXJMb29wRnVuYy5jYWxsKHJlbmRlckxvb3BGdW5jLCB0aW1lKTtcbiAgICAgICAgfTtcblxuICAgIGNvbnN0IF9fcmVuZGVyTG9vcEZ1bmMgPSAoKF90aW1lOiBudW1iZXIsIHhyRnJhbWU6IFhSRnJhbWUpID0+IHtcbiAgICAgIGlmICh3ZWJYUlN5c3RlbT8uaXNSZWFkeUZvcldlYlhSKSB7XG4gICAgICAgIHdlYlhSU3lzdGVtLl9wcmVSZW5kZXIoX3RpbWUsIHhyRnJhbWUpO1xuICAgICAgICBpbnZva2VSZW5kZXJMb29wRnVuYyhfdGltZSk7XG4gICAgICAgIHdlYlhSU3lzdGVtLl9wb3N0UmVuZGVyKCk7XG4gICAgICB9IGVsc2UgaWYgKHdlYkFSU3lzdGVtPy5pc1JlYWR5Rm9yV2ViQVIpIHtcbiAgICAgICAgd2ViQVJTeXN0ZW0uX3ByZVJlbmRlcihfdGltZSwgeHJGcmFtZSk7XG4gICAgICAgIGludm9rZVJlbmRlckxvb3BGdW5jKF90aW1lKTtcbiAgICAgICAgd2ViQVJTeXN0ZW0uX3Bvc3RSZW5kZXIoKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGludm9rZVJlbmRlckxvb3BGdW5jKF90aW1lKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19hbmltYXRpb25GcmFtZUlkID0gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKF9fcmVuZGVyTG9vcEZ1bmMpO1xuICAgIH0pIGFzIEZyYW1lUmVxdWVzdENhbGxiYWNrO1xuXG4gICAgdGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoX19yZW5kZXJMb29wRnVuYyk7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0QW5pbWF0aW9uRnJhbWVPYmplY3QoKTogV2luZG93IHwgWFJTZXNzaW9uIHtcbiAgICBsZXQgYW5pbWF0aW9uRnJhbWVPYmplY3Q6IFdpbmRvdyB8IFhSU2Vzc2lvbiB8IHVuZGVmaW5lZCA9IHdpbmRvdztcbiAgICBjb25zdCB3ZWJYUlN5c3RlbSA9IHRoaXMuX193ZWJYUlN5c3RlbTtcbiAgICBjb25zdCB3ZWJBUlN5c3RlbSA9IHRoaXMuX193ZWJBUlN5c3RlbTtcbiAgICBpZiAod2ViWFJTeXN0ZW0/LnJlcXVlc3RlZFRvRW50ZXJXZWJYUikge1xuICAgICAgYW5pbWF0aW9uRnJhbWVPYmplY3QgPSB3ZWJYUlN5c3RlbS54clNlc3Npb247XG4gICAgfSBlbHNlIGlmICh3ZWJBUlN5c3RlbT8ucmVxdWVzdGVkVG9FbnRlcldlYkFSKSB7XG4gICAgICBhbmltYXRpb25GcmFtZU9iamVjdCA9IHdlYkFSU3lzdGVtLmFyU2Vzc2lvbjtcbiAgICB9XG4gICAgaWYgKElzLm5vdC5leGlzdChhbmltYXRpb25GcmFtZU9iamVjdCkpIHtcbiAgICAgIHJldHVybiB3aW5kb3c7XG4gICAgfVxuICAgIHJldHVybiBhbmltYXRpb25GcmFtZU9iamVjdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdG9wcyBhIGV4aXN0aW5nIHJlbmRlciBsb29wLlxuICAgKi9cbiAgcHVibGljIHN0b3BSZW5kZXJMb29wKCkge1xuICAgIC8vIENhbmNlbCBvbiB0aGUgc2FtZSBvYmplY3QgdGhhdCB3YXMgdXNlZCB0byByZXF1ZXN0IHRoZSBmcmFtZS4gQXNraW5nXG4gICAgLy8gX19nZXRBbmltYXRpb25GcmFtZU9iamVjdCgpIGFnYWluIGNvdWxkIHJldHVybiBhIGRpZmZlcmVudCBvYmplY3QgKGUuZy5cbiAgICAvLyB3aGVuIGFuIFhSIHNlc3Npb24gaGFzIGp1c3QgZW5kZWQpIGFuZCB0aGUgb2xkIGxvb3Agd291bGQga2VlcCBydW5uaW5nLlxuICAgIGNvbnN0IGFuaW1hdGlvbkZyYW1lT2JqZWN0ID0gdGhpcy5fX2FuaW1hdGlvbkZyYW1lT2JqZWN0ID8/IHRoaXMuX19nZXRBbmltYXRpb25GcmFtZU9iamVjdCgpO1xuICAgIGlmICh0aGlzLl9fYW5pbWF0aW9uRnJhbWVJZCAhPT0gLTEpIHtcbiAgICAgIGFuaW1hdGlvbkZyYW1lT2JqZWN0LmNhbmNlbEFuaW1hdGlvbkZyYW1lKHRoaXMuX19hbmltYXRpb25GcmFtZUlkKTtcbiAgICB9XG4gICAgdGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQgPSAtMTtcbiAgICB0aGlzLl9fYW5pbWF0aW9uRnJhbWVPYmplY3QgPSB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogUmVzdGFydCBhIHJlbmRlciBsb29wLlxuICAgKi9cbiAgcHVibGljIHJlc3RhcnRSZW5kZXJMb29wKCkge1xuICAgIGlmICh0aGlzLl9fcmVuZGVyTG9vcEZ1bmMgIT0gbnVsbCkge1xuICAgICAgdGhpcy5zdGFydFJlbmRlckxvb3AodGhpcy5fX3JlbmRlckxvb3BGdW5jLCAuLi50aGlzLl9fYXJncyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEEgU2ltcGxlIHZlcnNpb24gb2YgcHJvY2VzcyBtZXRob2RcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogTm8gbmVlZCB0byBjcmVhdGUgZXhwcmVzc2lvbnMgYW5kIHJlbmRlclBhc3NlcyBhbmQgdG8gcmVnaXN0ZXIgZW50aXRpZXMsIGV0Yy4uLlxuICAgKiBJdCdzIHN1aXRhYmxlIGZvciBzaW1wbGUgdXNlIGNhc2VzIGxpa2Ugc2FtcGxlIGFwcHMuXG4gICAqXG4gICAqIEBwYXJhbSBjbGVhckNvbG9yIC0gY29sb3IgdG8gY2xlYXIgdGhlIGNhbnZhc1xuICAgKi9cbiAgcHVibGljIHByb2Nlc3NBdXRvKGNsZWFyQ29sb3IgPSBWZWN0b3I0LmZyb21Db3B5NCgwLCAwLCAwLCAxKSkge1xuICAgIGlmIChJcy5ub3QuZXhpc3QodGhpcy5fX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0bykpIHtcbiAgICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgICAgY29uc3QgcmVuZGVyUGFzc0luaXQgPSBuZXcgUmVuZGVyUGFzcyh0aGlzKTtcbiAgICAgIHJlbmRlclBhc3NJbml0LnRvQ2xlYXJDb2xvckJ1ZmZlciA9IHRydWU7XG4gICAgICByZW5kZXJQYXNzSW5pdC50b0NsZWFyRGVwdGhCdWZmZXIgPSB0cnVlO1xuICAgICAgcmVuZGVyUGFzc0luaXQuY2xlYXJDb2xvciA9IGNsZWFyQ29sb3I7XG4gICAgICBjb25zdCByZW5kZXJQYXNzTWFpbiA9IG5ldyBSZW5kZXJQYXNzKHRoaXMpO1xuICAgICAgZXhwcmVzc2lvbi5hZGRSZW5kZXJQYXNzZXMoW3JlbmRlclBhc3NJbml0LCByZW5kZXJQYXNzTWFpbl0pO1xuICAgICAgdGhpcy5fX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0byA9IGV4cHJlc3Npb247XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvID0gcmVuZGVyUGFzc01haW47XG4gICAgfVxuICAgIHRoaXMuX19yZW5kZXJQYXNzRm9yUHJvY2Vzc0F1dG8hLmNsZWFyRW50aXRpZXMoKTtcbiAgICBjb25zdCBlbnRpdGllcyA9IHRoaXMuX19lbnRpdHlSZXBvc2l0b3J5Ll9nZXRFbnRpdGllcygpO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRm9yUHJvY2Vzc0F1dG8hLmFkZEVudGl0aWVzKGVudGl0aWVzIGFzIHVua25vd24gYXMgSVNjZW5lR3JhcGhFbnRpdHlbXSk7XG4gICAgdGhpcy5wcm9jZXNzKFt0aGlzLl9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvXSk7XG4gIH1cblxuICAvKipcbiAgICogQSBwcm9jZXNzIG1ldGhvZCB0byByZW5kZXIgYSBzY2VuZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBZb3UgbmVlZCB0byBjYWxsIHRoaXMgbWV0aG9kIGZvciByZW5kZXJpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBmcmFtZS9leHByZXNzaW9uIC0gYSBmcmFtZS9leHByZXNzaW9uIG9iamVjdFxuICAgKi9cbiAgcHVibGljIHByb2Nlc3MoZnJhbWU6IEZyYW1lKTogdm9pZDtcbiAgcHVibGljIHByb2Nlc3MoZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSk6IHZvaWQ7XG4gIHB1YmxpYyBwcm9jZXNzKHZhbHVlOiBhbnkpIHtcbiAgICBjb25zdCBncHVUaW1lckVuYWJsZWQgPSB0aGlzLl9fZ3B1VGltZXJFbmFibGVkO1xuICAgIGlmIChncHVUaW1lckVuYWJsZWQpIHtcbiAgICAgIHRoaXMuX19iZWdpbkdwdVRpbWVyKCk7XG4gICAgfVxuICAgIFRpbWUuX3Byb2Nlc3NCZWdpbih0aGlzKTtcbiAgICB0aGlzLl9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc0JlZ2luRnJhbWUoKTtcbiAgICBpZiAoIXRoaXMuX19pc0xpZ2h0Q2x1c3RlclN5c3RlbUxvYWRlZCAmJiBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKSA+IDApIHtcbiAgICAgIHRoaXMuX3JlcXVlc3RMaWdodENsdXN0ZXJTeXN0ZW0oKTtcbiAgICB9XG4gICAgbGV0IGV4cHJlc3Npb25zOiBFeHByZXNzaW9uW10gPSB2YWx1ZTtcbiAgICBpZiAodmFsdWUgaW5zdGFuY2VvZiBGcmFtZSkge1xuICAgICAgZXhwcmVzc2lvbnMgPSB2YWx1ZS5leHByZXNzaW9ucztcbiAgICB9XG5cbiAgICBpZiAoQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQodGhpcykgPT09IENvbXBvbmVudC5JbnZhbGlkT2JqZWN0VUlEKSB7XG4gICAgICBFbmdpbmUuY3JlYXRlQ2FtZXJhKHRoaXMpO1xuICAgIH1cblxuICAgIGNvbnN0IHRpbWUgPSB0aGlzLl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ3RpbWUnLCAwKSBhcyBTY2FsYXI7XG4gICAgdGltZS5fdlswXSA9IFRpbWUudGltZUZyb21TeXN0ZW1TdGFydDtcblxuICAgIGlmICh0aGlzLnByb2Nlc3NBcHByb2FjaCA9PT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdQVSkge1xuICAgICAgdGhpcy5fcHJvY2Vzc1dlYkdQVShleHByZXNzaW9ucyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX3Byb2Nlc3NXZWJHTChleHByZXNzaW9ucyk7XG4gICAgfVxuXG4gICAgVGltZS5fcHJvY2Vzc0VuZCgpO1xuICAgIGlmIChncHVUaW1lckVuYWJsZWQpIHtcbiAgICAgIHRoaXMuX19lbmRHcHVUaW1lcigpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBHUFUgdGltZSBvZiBlYWNoIHByb2Nlc3MoKSBjYWxsIGlzIG1lYXN1cmVkLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBEaXNhYmxlZCBieSBkZWZhdWx0LiBNZWFzdXJpbmcgdXNlcyBHUFUgdGltZXIgcXVlcmllcyAoRVhUX2Rpc2pvaW50X3RpbWVyX3F1ZXJ5X3dlYmdsMiBpbiBXZWJHTDIsIHRoZVxuICAgKiBgdGltZXN0YW1wLXF1ZXJ5YCBmZWF0dXJlIGluIFdlYkdQVSksIHdoaWNoIGFkZCBhIHNtYWxsIG92ZXJoZWFkLiBTZWUge0BsaW5rIGdwdVRpbWVNaWxsaXNlY29uZHN9LlxuICAgKi9cbiAgcHVibGljIGdldCBncHVUaW1lckVuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19ncHVUaW1lckVuYWJsZWQ7XG4gIH1cblxuICBwdWJsaWMgc2V0IGdwdVRpbWVyRW5hYmxlZChmbGFnOiBib29sZWFuKSB7XG4gICAgdGhpcy5fX2dwdVRpbWVyRW5hYmxlZCA9IGZsYWc7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgR1BVIHRpbWUgY2FuIGJlIG1lYXN1cmVkIGluIHRoaXMgZW52aXJvbm1lbnQuXG4gICAqIEJyb3dzZXJzIG1heSBub3QgZXhwb3NlIEdQVSB0aW1lciBxdWVyaWVzIChlLmcuIGZvciBwcml2YWN5IHJlYXNvbnMgb3Igb24gc29tZSBwbGF0Zm9ybXMpLlxuICAgKi9cbiAgcHVibGljIGdldCBpc0dwdVRpbWVyU3VwcG9ydGVkKCk6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLl9fcHJvY2Vzc0FwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR1BVKSB7XG4gICAgICByZXR1cm4gdGhpcy53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX2dldEdwdVRpbWVyKCkuaXNTdXBwb3J0ZWQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZ2V0V2ViR0xHcHVUaW1lcigpPy5pc1N1cHBvcnRlZCA/PyBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgR1BVIHRpbWUgc3BlbnQgb24gdGhlIGxhdGVzdCBtZWFzdXJlZCBwcm9jZXNzKCkgY2FsbCwgaW4gbWlsbGlzZWNvbmRzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBVbmRlZmluZWQgdW50aWwgYSByZXN1bHQgaXMgYXZhaWxhYmxlLCBvciB3aGVuIHtAbGluayBncHVUaW1lckVuYWJsZWR9IGlzIGZhbHNlIG9yIHRoZSBlbnZpcm9ubWVudCBkb2VzXG4gICAqIG5vdCBzdXBwb3J0IEdQVSB0aW1lciBxdWVyaWVzLiBHUFUgcmVzdWx0cyBhcnJpdmUgYXN5bmNocm9ub3VzbHksIHNvIHRoZSB2YWx1ZSBsYWdzIGJlaGluZCBieSBhIGZld1xuICAgKiBmcmFtZXMuIEluIFdlYkdQVSBpdCBpcyB0aGUgc3VtIG9mIHRoZSBkdXJhdGlvbnMgb2YgdGhlIHJlbmRlciBwYXNzZXMgYW5kIHRoZSBjb21wdXRlIHBhc3NlcyAoc3VjaCBhc1xuICAgKiB0aGUgbGlnaHQgY2x1c3RlciBidWlsZCk7IGluIFdlYkdMMiBpdCBpcyB0aGUgdGltZSB0aGUgR1BVIHNwZW50IG9uIGFsbCB0aGUgY29tbWFuZHMgaXNzdWVkIGR1cmluZ1xuICAgKiBwcm9jZXNzKCkuXG4gICAqL1xuICBwdWJsaWMgZ2V0IGdwdVRpbWVNaWxsaXNlY29uZHMoKTogbnVtYmVyIHwgdW5kZWZpbmVkIHtcbiAgICBpZiAoIXRoaXMuX19ncHVUaW1lckVuYWJsZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fcHJvY2Vzc0FwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR1BVKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeT8uX2dldEdwdVRpbWVyKCkubGFzdEdwdVRpbWVNaWxsaXNlY29uZHM7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd2ViZ2xHcHVUaW1lcj8ubGFzdEdwdVRpbWVNaWxsaXNlY29uZHM7XG4gIH1cblxuICAvKipcbiAgICogVGhlIEdQVSB0aW1lIG9mIGVhY2ggcGFzcyBvZiB0aGUgbGF0ZXN0IG1lYXN1cmVkIHByb2Nlc3MoKSBjYWxsLCBpbiBtaWxsaXNlY29uZHMsIGtleWVkIGJ5IHRoZSBwYXNzIGxhYmVsLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBXZWJHUFUgb25seS4gVW5kZWZpbmVkIHVudGlsIGEgY29tcGxldGUgcmVzdWx0IGlzIGF2YWlsYWJsZSwgd2hlbiB7QGxpbmsgZ3B1VGltZXJFbmFibGVkfSBpcyBmYWxzZSwgb3JcbiAgICogd2hlbiB0aGUgR1BVIHRpbWVyIGlzIG5vdCBzdXBwb3J0ZWQuIFRoZSBsYWJlbHMgYXJlIHRoZSBsYWJlbHMgb2YgdGhlIEdQVSBwYXNzZXM6IHRoZSB1bmlxdWUgbmFtZXMgb2YgdGhlXG4gICAqIHJlbmRlciBwYXNzZXMsIGBEZXB0aFByZXBhc3NgLCBgTGlnaHRDbHVzdGVyQnVpbGRgLCBhbmQgc28gb24uIFBhc3NlcyB3aXRoIHRoZSBzYW1lIGxhYmVsIGFyZSBzdW1tZWQuXG4gICAqIExpa2Uge0BsaW5rIGdwdVRpbWVNaWxsaXNlY29uZHN9LCB0aGUgdmFsdWUgbGFncyBiZWhpbmQgYnkgYSBmZXcgZnJhbWVzLlxuICAgKi9cbiAgcHVibGljIGdldCBncHVQYXNzVGltZXNNaWxsaXNlY29uZHMoKTogUmVhZG9ubHlNYXA8c3RyaW5nLCBudW1iZXI+IHwgdW5kZWZpbmVkIHtcbiAgICBpZiAoIXRoaXMuX19ncHVUaW1lckVuYWJsZWQgfHwgdGhpcy5fX3Byb2Nlc3NBcHByb2FjaCAhPT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdQVSkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk/Ll9nZXRHcHVUaW1lcigpLmxhc3RQYXNzR3B1VGltZXNNaWxsaXNlY29uZHM7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0V2ViR0xHcHVUaW1lcigpOiBXZWJHTEdwdVRpbWVyIHwgdW5kZWZpbmVkIHtcbiAgICBpZiAodGhpcy5fX3dlYmdsR3B1VGltZXIgPT0gbnVsbCkge1xuICAgICAgY29uc3QgZ2x3ID0gdGhpcy5fX3dlYmdsUmVzb3VyY2VSZXBvc2l0b3J5Py5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICAgIGlmIChnbHcgPT0gbnVsbCkge1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgICAgdGhpcy5fX3dlYmdsR3B1VGltZXIgPSBuZXcgV2ViR0xHcHVUaW1lcihnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCkpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYmdsR3B1VGltZXI7XG4gIH1cblxuICBwcml2YXRlIF9fYmVnaW5HcHVUaW1lcigpIHtcbiAgICBpZiAodGhpcy5fX3Byb2Nlc3NBcHByb2FjaCA9PT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdQVSkge1xuICAgICAgdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeT8uX2dldEdwdVRpbWVyKCkuYmVnaW5GcmFtZSgpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLl9fZ2V0V2ViR0xHcHVUaW1lcigpPy5iZWdpbigpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19lbmRHcHVUaW1lcigpIHtcbiAgICBpZiAodGhpcy5fX3Byb2Nlc3NBcHByb2FjaCA9PT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdQVSkge1xuICAgICAgdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeT8uX2dldEdwdVRpbWVyKCkuZW5kRnJhbWUoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX3dlYmdsR3B1VGltZXI/LmVuZCgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19wcm9jZXNzUmVuZGVyUGFzc1dlYkdQVSh7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LFxuICAgIHJlbmRlclBhc3MsXG4gICAgcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICBwcmltaXRpdmVVaWRzLFxuICAgIGRpc3BsYXlJZHgsXG4gICAgaGFzQW55RWZmZWtzZWVyQ29tcG9uZW50cyxcbiAgICBkZWZlcnJlZEVmZmVrc2VlclJlbmRlckpvYnMsXG4gIH06IHtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk6IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzO1xuICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IG51bWJlcjtcbiAgICBwcmltaXRpdmVVaWRzOiBQcmltaXRpdmVVSURbXTtcbiAgICBkaXNwbGF5SWR4OiBudW1iZXI7XG4gICAgaGFzQW55RWZmZWtzZWVyQ29tcG9uZW50czogYm9vbGVhbjtcbiAgICBkZWZlcnJlZEVmZmVrc2VlclJlbmRlckpvYnM/OiBEZWZlcnJlZEVmZmVrc2VlcldlYkdQVVJlbmRlckpvYltdO1xuICB9KTogYm9vbGVhbiB7XG4gICAgLy8gUnVuIHByZS1yZW5kZXIgaG9vayBwZXItZXllIChlbnN1cmVzIHBlci12aWV3IGZyYW1lYnVmZmVyIGFkanVzdG1lbnRzKVxuICAgIHJlbmRlclBhc3MuZG9QcmVSZW5kZXIoKTtcblxuICAgIC8vIFNjYW5uaW5nIGV2ZXJ5IGVudGl0eSBmb3IgYW4gRWZmZWtzZWVyQ29tcG9uZW50IGNvc3RzIGEgY29tcG9uZW50IGxvb2t1cFxuICAgIC8vIHBlciBlbnRpdHkgcGx1cyB0d28gYXJyYXkgYWxsb2NhdGlvbnMgcGVyIHJlbmRlciBwYXNzIChhbmQgcGVyIGV5ZSkuIE9ubHlcbiAgICAvLyBkbyBpdCB3aGVuIHRoaXMgcGFzcyBhY3R1YWxseSByZW5kZXJzIEVmZmVrc2VlciBlZmZlY3RzIGFuZCBhdCBsZWFzdCBvbmVcbiAgICAvLyBFZmZla3NlZXJDb21wb25lbnQgZXhpc3RzIGluIHRoZSBlbmdpbmUuXG4gICAgbGV0IGVmZmVrc2VlckNvbXBvbmVudHM6IEVmZmVrc2VlckNvbXBvbmVudFtdIHwgdW5kZWZpbmVkO1xuICAgIGlmIChoYXNBbnlFZmZla3NlZXJDb21wb25lbnRzICYmIHJlbmRlclBhc3MudG9SZW5kZXJFZmZla3NlZXJFZmZlY3RzKSB7XG4gICAgICBlZmZla3NlZXJDb21wb25lbnRzID0gW107XG4gICAgICBjb25zdCBlbnRpdGllcyA9IHJlbmRlclBhc3MuZW50aXRpZXM7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGVudGl0aWVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IGVmZmVrc2VlckNvbXBvbmVudCA9IGVudGl0aWVzW2ldLnRyeVRvR2V0RWZmZWtzZWVyKCk7XG4gICAgICAgIGlmIChlZmZla3NlZXJDb21wb25lbnQgIT0gbnVsbCkge1xuICAgICAgICAgIGVmZmVrc2VlckNvbXBvbmVudHMucHVzaChlZmZla3NlZXJDb21wb25lbnQpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoZWZmZWtzZWVyQ29tcG9uZW50cy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgZWZmZWtzZWVyQ29tcG9uZW50cyA9IHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICB9XG4gICAgY29uc3QgaGFzRWZmZWtzZWVyRWZmZWN0cyA9IGVmZmVrc2VlckNvbXBvbmVudHMgIT0gbnVsbDtcbiAgICBjb25zdCBlZmZla3NlZXJSZW5kZXJQYXNzT3B0aW9ucyA9IGhhc0VmZmVrc2VlckVmZmVjdHNcbiAgICAgID8gd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmdldEVmZmVrc2VlclJlbmRlclBhc3NPcHRpb25zKHRoaXMsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpXG4gICAgICA6IHVuZGVmaW5lZDtcbiAgICBjb25zdCBzaG91bGRSZW5kZXJFZmZla3NlZXJFZmZlY3RzID0gcmVuZGVyUGFzcy50b1JlbmRlckVmZmVrc2VlckVmZmVjdHMgJiYgaGFzRWZmZWtzZWVyRWZmZWN0cztcbiAgICBjb25zdCBzaG91bGREZWZlckVmZmVrc2VlckVmZmVjdHMgPVxuICAgICAgc2hvdWxkUmVuZGVyRWZmZWtzZWVyRWZmZWN0cyAmJiByZW5kZXJQYXNzLmdldFJlc29sdmVGcmFtZWJ1ZmZlcigpICE9IG51bGwgJiYgZGVmZXJyZWRFZmZla3NlZXJSZW5kZXJKb2JzICE9IG51bGw7XG4gICAgaWYgKHNob3VsZFJlbmRlckVmZmVrc2VlckVmZmVjdHMgJiYgZWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMgIT0gbnVsbCkge1xuICAgICAgZm9yIChjb25zdCBlZmZla3NlZXJDb21wb25lbnQgb2YgZWZmZWtzZWVyQ29tcG9uZW50cyEpIHtcbiAgICAgICAgZWZmZWtzZWVyQ29tcG9uZW50LnByZXBhcmVXZWJHUFVSZW5kZXJpbmcoZWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMpO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoc2hvdWxkRGVmZXJFZmZla3NlZXJFZmZlY3RzKSB7XG4gICAgICBkZWZlcnJlZEVmZmVrc2VlclJlbmRlckpvYnMhLnB1c2goe1xuICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICBkaXNwbGF5SWR4LFxuICAgICAgICByZW5kZXJQYXNzT3B0aW9uczogZWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMsXG4gICAgICAgIGVmZmVrc2VlckNvbXBvbmVudHM6IGVmZmVrc2VlckNvbXBvbmVudHMhLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgLy8gY2xlYXIgRnJhbWVidWZmZXJcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuY2xlYXJGcmFtZUJ1ZmZlcih0aGlzLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcblxuICAgIHRoaXMuX19yZW5kZXJNZXNoZXNXZWJHUFUoe1xuICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LFxuICAgICAgcmVuZGVyUGFzcyxcbiAgICAgIHJlbmRlclBhc3NUaWNrQ291bnQsXG4gICAgICBwcmltaXRpdmVVaWRzLFxuICAgICAgZGlzcGxheUlkeCxcbiAgICAgIHNob3VsZEtlZXBSZW5kZXJQYXNzRm9yRWZmZWtzZWVyOiBzaG91bGRSZW5kZXJFZmZla3NlZXJFZmZlY3RzICYmICFzaG91bGREZWZlckVmZmVrc2VlckVmZmVjdHMsXG4gICAgfSk7XG5cbiAgICBpZiAoc2hvdWxkUmVuZGVyRWZmZWtzZWVyRWZmZWN0cyAmJiAhc2hvdWxkRGVmZXJFZmZla3NlZXJFZmZlY3RzKSB7XG4gICAgICBjb25zdCByZW5kZXJQYXNzRW5jb2RlciA9IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5nZXRPckNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyRXh0ZXJuYWxSZW5kZXJpbmcoXG4gICAgICAgIHRoaXMsXG4gICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgIGRpc3BsYXlJZHhcbiAgICAgICk7XG5cbiAgICAgIGlmIChyZW5kZXJQYXNzRW5jb2RlciAhPSBudWxsKSB7XG4gICAgICAgIGZvciAoY29uc3QgZWZmZWtzZWVyQ29tcG9uZW50IG9mIGVmZmVrc2VlckNvbXBvbmVudHMhKSB7XG4gICAgICAgICAgZWZmZWtzZWVyQ29tcG9uZW50LiRyZW5kZXJXZWJHUFUocmVuZGVyUGFzc0VuY29kZXIsIGVmZmVrc2VlclJlbmRlclBhc3NPcHRpb25zLCBkaXNwbGF5SWR4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmVuZFJlbmRlclBhc3NFbmNvZGVyRm9yRXh0ZXJuYWxSZW5kZXJpbmcoKTtcbiAgICB9XG5cbiAgICByZW5kZXJQYXNzLl9jb3B5UmVzb2x2ZTFUb1Jlc29sdmUyV2ViR3B1KCk7XG4gICAgcmVuZGVyUGFzcy5kb1Bvc3RSZW5kZXIoKTtcblxuICAgIHJldHVybiBzaG91bGRSZW5kZXJFZmZla3NlZXJFZmZlY3RzO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3JlbmRlckRlZmVycmVkRWZmZWtzZWVyRWZmZWN0c0FmdGVyUmVzb2x2ZVdlYkdQVSh7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LFxuICAgIGN1cnJlbnRSZW5kZXJQYXNzLFxuICAgIGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icyxcbiAgICBkaXNwbGF5SWR4LFxuICB9OiB7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5OiBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY3VycmVudFJlbmRlclBhc3M6IFJlbmRlclBhc3M7XG4gICAgZGVmZXJyZWRFZmZla3NlZXJSZW5kZXJKb2JzOiBEZWZlcnJlZEVmZmVrc2VlcldlYkdQVVJlbmRlckpvYltdO1xuICAgIGRpc3BsYXlJZHg6IG51bWJlcjtcbiAgfSkge1xuICAgIGlmIChkZWZlcnJlZEVmZmVrc2VlclJlbmRlckpvYnMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgY3VycmVudFJlc29sdmVGcmFtZWJ1ZmZlciA9IGN1cnJlbnRSZW5kZXJQYXNzLmdldFJlc29sdmVGcmFtZWJ1ZmZlcigpO1xuICAgIGlmIChjdXJyZW50UmVzb2x2ZUZyYW1lYnVmZmVyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBmb3IgKGNvbnN0IGpvYiBvZiBkZWZlcnJlZEVmZmVrc2VlclJlbmRlckpvYnMpIHtcbiAgICAgIGlmIChqb2IuZGlzcGxheUlkeCAhPT0gZGlzcGxheUlkeCB8fCBqb2IucmVuZGVyUGFzcy5nZXRSZXNvbHZlRnJhbWVidWZmZXIoKSAhPT0gY3VycmVudFJlc29sdmVGcmFtZWJ1ZmZlcikge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgcmVuZGVyUGFzc0VuY29kZXIgPSB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0T3JDcmVhdGVSZW5kZXJQYXNzRW5jb2RlckZvckVmZmVrc2VlckV4dGVybmFsUmVuZGVyaW5nKFxuICAgICAgICB0aGlzLFxuICAgICAgICBqb2IucmVuZGVyUGFzcyxcbiAgICAgICAgZGlzcGxheUlkeFxuICAgICAgKTtcblxuICAgICAgaWYgKHJlbmRlclBhc3NFbmNvZGVyICE9IG51bGwpIHtcbiAgICAgICAgZm9yIChjb25zdCBlZmZla3NlZXJDb21wb25lbnQgb2Ygam9iLmVmZmVrc2VlckNvbXBvbmVudHMpIHtcbiAgICAgICAgICBlZmZla3NlZXJDb21wb25lbnQuJHJlbmRlcldlYkdQVShyZW5kZXJQYXNzRW5jb2Rlciwgam9iLnJlbmRlclBhc3NPcHRpb25zLCBkaXNwbGF5SWR4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmVuZFJlbmRlclBhc3NFbmNvZGVyRm9yRXh0ZXJuYWxSZW5kZXJpbmcoKTtcbiAgICAgIGpvYi5yZW5kZXJQYXNzLl9jb3B5UmVzb2x2ZTFUb1Jlc29sdmUyV2ViR3B1KCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX3JlbmRlck1lc2hlc1dlYkdQVSh7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LFxuICAgIHJlbmRlclBhc3MsXG4gICAgcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICBwcmltaXRpdmVVaWRzLFxuICAgIGRpc3BsYXlJZHgsXG4gICAgc2hvdWxkS2VlcFJlbmRlclBhc3NGb3JFZmZla3NlZXIsXG4gIH06IHtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk6IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzO1xuICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IG51bWJlcjtcbiAgICBwcmltaXRpdmVVaWRzOiBQcmltaXRpdmVVSURbXTtcbiAgICBkaXNwbGF5SWR4OiBudW1iZXI7XG4gICAgc2hvdWxkS2VlcFJlbmRlclBhc3NGb3JFZmZla3NlZXI6IGJvb2xlYW47XG4gIH0pOiBHUFVSZW5kZXJQYXNzRW5jb2RlciB8IHVuZGVmaW5lZCB7XG4gICAgbGV0IHJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyOiBHUFVSZW5kZXJQYXNzRW5jb2RlciB8IHVuZGVmaW5lZDtcbiAgICBsZXQgZG9SZW5kZXIgPSByZW5kZXJQYXNzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZTtcbiAgICBpZiAoZG9SZW5kZXIpIHtcbiAgICAgIGlmIChzaG91bGRLZWVwUmVuZGVyUGFzc0ZvckVmZmVrc2Vlcikge1xuICAgICAgICByZW5kZXJQYXNzRW5jb2RlckZvckVmZmVrc2VlciA9IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5yZW5kZXJXaXRoUmVuZGVyQnVuZGxlQW5kS2VlcFJlbmRlclBhc3MoXG4gICAgICAgICAgdGhpcyxcbiAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgIGRpc3BsYXlJZHhcbiAgICAgICAgKTtcbiAgICAgICAgZG9SZW5kZXIgPSByZW5kZXJQYXNzRW5jb2RlckZvckVmZmVrc2VlciA9PSBudWxsO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZG9SZW5kZXIgPSAhd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LnJlbmRlcldpdGhSZW5kZXJCdW5kbGUodGhpcywgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gICAgICB9XG4gICAgICB0aGlzLl9fZW5naW5lU3RhdGUud2ViZ3B1UmVuZGVyQnVuZGxlTW9kZSB8fD0gZG9SZW5kZXI7XG4gICAgfVxuXG4gICAgaWYgKCFkb1JlbmRlcikge1xuICAgICAgcmV0dXJuIHJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyO1xuICAgIH1cblxuICAgIC8vIFRoZSByZW5kZXIgYnVuZGxlIGNvdWxkIG5vdCBiZSByZXVzZWQgKGZpcnN0IGZyYW1lLCBjYWNoZSBpbnZhbGlkYXRpb24sXG4gICAgLy8gb3IgY2hhbmdlZCBzb3J0IG9yZGVyKSwgc28gcmVjb3JkIGZyZXNoIGNvbW1hbmRzLiBDcmVhdGluZyB0aGUgYnVuZGxlXG4gICAgLy8gZW5jb2RlciBvbmx5IGhlcmUgYXZvaWRzIGRlc2NyaXB0b3IgY29tcHV0YXRpb24gYW5kIEdQVSBlbmNvZGVyXG4gICAgLy8gYWxsb2NhdGlvbiBvbiBldmVyeSBmcmFtZSB3aGVyZSBhIGNhY2hlZCBidW5kbGUgaXMgZXhlY3V0ZWQuXG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZVJlbmRlckJ1bmRsZUVuY29kZXIodGhpcywgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG5cbiAgICBjb25zdCByZW5kZXJlZFNvbWV0aGluZyA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5jb21tb25fJHJlbmRlcih7XG4gICAgICByZW5kZXJQYXNzOiByZW5kZXJQYXNzLFxuICAgICAgcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICBkaXNwbGF5SWR4LFxuICAgICAgZW5naW5lOiB0aGlzLFxuICAgIH0pO1xuICAgIHJlbmRlclBhc3MuX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlID0gcmVuZGVyZWRTb21ldGhpbmc7XG4gICAgaWYgKCFyZW5kZXJlZFNvbWV0aGluZykge1xuICAgICAgcmV0dXJuIHJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyO1xuICAgIH1cblxuICAgIGlmIChzaG91bGRLZWVwUmVuZGVyUGFzc0ZvckVmZmVrc2Vlcikge1xuICAgICAgcmV0dXJuIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5maW5pc2hSZW5kZXJCdW5kbGVFbmNvZGVyQW5kS2VlcFJlbmRlclBhc3ModGhpcywgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gICAgfVxuXG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmZpbmlzaFJlbmRlckJ1bmRsZUVuY29kZXIodGhpcywgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuXG4gIHByaXZhdGUgX3Byb2Nlc3NXZWJHUFUoZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSkge1xuICAgIGNvbnN0IGNvbXBvbmVudFRpZHMgPSB0aGlzLl9fY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRUSURzKCk7XG4gICAgY29uc3Qgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3Qgd2VieHJTeXN0ZW0gPSB0aGlzLl9fd2ViWFJTeXN0ZW07XG4gICAgZm9yIChjb25zdCBzdGFnZSBvZiBDb21wb25lbnQuX3Byb2Nlc3NTdGFnZXMpIHtcbiAgICAgIGlmIChzdGFnZSA9PT0gUHJvY2Vzc1N0YWdlLlJlbmRlcikge1xuICAgICAgICAvLyBUaGUgbGlnaHQgbGlzdHMgbXVzdCBiZSB3cml0dGVuIGJlZm9yZSB0aGUgc3RyYXRlZ3kgdXBsb2FkcyB0aGUgR1BVIGluc3RhbmNlIGRhdGEgaW4gcHJlcmVuZGVyLlxuICAgICAgICB0aGlzLl9fbGlnaHRDbHVzdGVyU3lzdGVtLnVwZGF0ZShleHByZXNzaW9ucyk7XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5jb21tb25fJHByZXJlbmRlcih0aGlzKTtcbiAgICAgICAgY29uc3QgaXNXZWJYUk1vZGUgPSB3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgPz8gZmFsc2U7XG4gICAgICAgIGNvbnN0IGlzTXVsdGlWaWV3ID0gd2VieHJTeXN0ZW0/LmlzTXVsdGlWaWV3KCkgPz8gZmFsc2U7XG4gICAgICAgIGNvbnN0IHhyUG9zZSA9IHRoaXMuX19lbmdpbmVTdGF0ZS54clBvc2VXZWJHUFU7XG4gICAgICAgIGNvbnN0IGRpc3BsYXlDb3VudCA9IGlzV2ViWFJNb2RlICYmICFpc011bHRpVmlldyAmJiB4clBvc2UgIT0gbnVsbCA/IHhyUG9zZS52aWV3cy5sZW5ndGggOiAxO1xuICAgICAgICAvLyBFZmZla3NlZXIgaXMgcmFyZWx5IHVzZWQuIERldGVjdCBpdCBvbmNlIHBlciBmcmFtZSBzbyB0aGUgcGVyLXBhc3NcbiAgICAgICAgLy8gY29kZSBjYW4gc2tpcCBlbnRpdHkgc2NhbnMsIGpvYiBhcnJheXMgYW5kIHRoZSBkZWZlcnJlZC1yZW5kZXIgY2FsbC5cbiAgICAgICAgY29uc3QgaGFzQW55RWZmZWtzZWVyQ29tcG9uZW50cyA9IHRoaXMuX19jb21wb25lbnRSZXBvc2l0b3J5Lmhhc0FueUNvbXBvbmVudChcbiAgICAgICAgICBXZWxsS25vd25Db21wb25lbnRUSURzLkVmZmVrc2VlckNvbXBvbmVudFRJRFxuICAgICAgICApO1xuICAgICAgICAvLyBUaGUgbWFwcyBvbmx5IGV4aXN0IHRvIHNoYXJlIHNvcnRpbmcgd29yayBiZXR3ZWVuIHRoZSBleWVzIGluIHN0ZXJlb1xuICAgICAgICAvLyByZW5kZXJpbmcuIEFsbG9jYXRpbmcgdGhlbSBmb3IgdGhlIGNvbW1vbiBzaW5nbGUtZGlzcGxheSBjYXNlIGNvc3RzXG4gICAgICAgIC8vIHR3byBNYXAgYWxsb2NhdGlvbnMgb24gZXZlcnkgZnJhbWUuXG4gICAgICAgIGNvbnN0IGlzTXVsdGlEaXNwbGF5ID0gZGlzcGxheUNvdW50ID4gMTtcbiAgICAgICAgY29uc3QgcmVuZGVyUGFzc1RpY2tDb3VudE1hcCA9IGlzTXVsdGlEaXNwbGF5ID8gbmV3IE1hcDxudW1iZXIsIG51bWJlcj4oKSA6IHVuZGVmaW5lZDtcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlVWlkc01hcCA9IGlzTXVsdGlEaXNwbGF5ID8gbmV3IE1hcDxudW1iZXIsIFByaW1pdGl2ZVVJRFtdPigpIDogdW5kZWZpbmVkO1xuXG4gICAgICAgIGZvciAobGV0IGRpc3BsYXlJZHggPSAwOyBkaXNwbGF5SWR4IDwgZGlzcGxheUNvdW50OyBkaXNwbGF5SWR4KyspIHtcbiAgICAgICAgICBjb25zdCBkZWZlcnJlZEVmZmVrc2VlclJlbmRlckpvYnM6IERlZmVycmVkRWZmZWtzZWVyV2ViR1BVUmVuZGVySm9iW10gfCB1bmRlZmluZWQgPSBoYXNBbnlFZmZla3NlZXJDb21wb25lbnRzXG4gICAgICAgICAgICA/IFtdXG4gICAgICAgICAgICA6IHVuZGVmaW5lZDtcbiAgICAgICAgICBsZXQgcmVuZGVyZWRFZmZla3NlZXJFZmZlY3RzSW5EaXNwbGF5ID0gZmFsc2U7XG4gICAgICAgICAgZm9yIChjb25zdCBleHAgb2YgZXhwcmVzc2lvbnMpIHtcbiAgICAgICAgICAgIGZvciAoY29uc3QgcmVuZGVyUGFzcyBvZiBleHAucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgICAgICAgIGNvbnN0IHJlbmRlclBhc3NVaWQgPSByZW5kZXJQYXNzLnJlbmRlclBhc3NVSUQ7XG4gICAgICAgICAgICAgIGxldCByZW5kZXJQYXNzVGlja0NvdW50ID0gcmVuZGVyUGFzc1RpY2tDb3VudE1hcD8uZ2V0KHJlbmRlclBhc3NVaWQpO1xuICAgICAgICAgICAgICBsZXQgcHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW107XG4gICAgICAgICAgICAgIGlmIChyZW5kZXJQYXNzVGlja0NvdW50ID09PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgICAgICByZW5kZXJQYXNzVGlja0NvdW50ID0gdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQ7XG4gICAgICAgICAgICAgICAgcmVuZGVyUGFzcy5faXNDaGFuZ2VkU29ydFJlbmRlclJlc3VsdCA9IGZhbHNlO1xuICAgICAgICAgICAgICAgIHByaW1pdGl2ZVVpZHMgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuc29ydF8kcmVuZGVyKHRoaXMsIHJlbmRlclBhc3MpO1xuICAgICAgICAgICAgICAgIGlmIChyZW5kZXJQYXNzVGlja0NvdW50TWFwICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgICAgIHJlbmRlclBhc3NUaWNrQ291bnRNYXAuc2V0KHJlbmRlclBhc3NVaWQsIHJlbmRlclBhc3NUaWNrQ291bnQpO1xuICAgICAgICAgICAgICAgICAgcHJpbWl0aXZlVWlkc01hcCEuc2V0KHJlbmRlclBhc3NVaWQsIHByaW1pdGl2ZVVpZHMpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBwcmltaXRpdmVVaWRzID0gcHJpbWl0aXZlVWlkc01hcCEuZ2V0KHJlbmRlclBhc3NVaWQpITtcbiAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgIGNvbnN0IHJlbmRlcmVkRWZmZWtzZWVyRWZmZWN0cyA9IHRoaXMuX19wcm9jZXNzUmVuZGVyUGFzc1dlYkdQVSh7XG4gICAgICAgICAgICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LFxuICAgICAgICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgICAgICAgcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICAgICAgICAgICAgICBwcmltaXRpdmVVaWRzLFxuICAgICAgICAgICAgICAgIGRpc3BsYXlJZHgsXG4gICAgICAgICAgICAgICAgaGFzQW55RWZmZWtzZWVyQ29tcG9uZW50cyxcbiAgICAgICAgICAgICAgICBkZWZlcnJlZEVmZmVrc2VlclJlbmRlckpvYnMsXG4gICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICByZW5kZXJlZEVmZmVrc2VlckVmZmVjdHNJbkRpc3BsYXkgfHw9IHJlbmRlcmVkRWZmZWtzZWVyRWZmZWN0cztcbiAgICAgICAgICAgICAgaWYgKGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icyAhPSBudWxsICYmIGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgdGhpcy5fX3JlbmRlckRlZmVycmVkRWZmZWtzZWVyRWZmZWN0c0FmdGVyUmVzb2x2ZVdlYkdQVSh7XG4gICAgICAgICAgICAgICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnksXG4gICAgICAgICAgICAgICAgICBjdXJyZW50UmVuZGVyUGFzczogcmVuZGVyUGFzcyxcbiAgICAgICAgICAgICAgICAgIGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icyxcbiAgICAgICAgICAgICAgICAgIGRpc3BsYXlJZHgsXG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAvLyBhZHZhbmNlIHRpY2sgY291bnQgb25seSBhZnRlciB0aGUgZmluYWwgZGlzcGxheSBoYXMgYmVlbiBwcm9jZXNzZWRcbiAgICAgICAgICAgICAgaWYgKGRpc3BsYXlJZHggPT09IGRpc3BsYXlDb3VudCAtIDEpIHtcbiAgICAgICAgICAgICAgICByZW5kZXJQYXNzVGlja0NvdW50TWFwPy5kZWxldGUocmVuZGVyUGFzc1VpZCk7XG4gICAgICAgICAgICAgICAgcHJpbWl0aXZlVWlkc01hcD8uZGVsZXRlKHJlbmRlclBhc3NVaWQpO1xuICAgICAgICAgICAgICAgIHRoaXMuX19yZW5kZXJQYXNzVGlja0NvdW50Kys7XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgICAgaWYgKGRpc3BsYXlJZHggPCBkaXNwbGF5Q291bnQgLSAxICYmIHJlbmRlcmVkRWZmZWtzZWVyRWZmZWN0c0luRGlzcGxheSkge1xuICAgICAgICAgICAgLy8gRWZmZWtzZWVyIFdlYkdQVSB1cGRhdGVzIGNhbWVyYSBtYXRyaWNlcyBpbiBiYWNrZW5kIEdQVSBzdGF0ZSB3aGlsZSBSaG9kb25pdGUgaXMgc3RpbGwgcmVjb3JkaW5nIGNvbW1hbmRzLlxuICAgICAgICAgICAgLy8gU3VibWl0dGluZyBwZXIgZXllIHByZXZlbnRzIHRoZSByaWdodC1leWUgdXBkYXRlIGZyb20gYmVpbmcgb2JzZXJ2ZWQgYnkgbGVmdC1leWUgZHJhdyBjb21tYW5kcy5cbiAgICAgICAgICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5mbHVzaCgpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZmx1c2goKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGlmIChcbiAgICAgICAgICAhdGhpcy5fX2VuZ2luZVN0YXRlLndlYmdwdVJlbmRlckJ1bmRsZU1vZGUgfHxcbiAgICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuaGFzUGVuZGluZ0xvYWQgfHxcbiAgICAgICAgICB0aGlzLl9faXNDb21wb25lbnRSdW50aW1lSG9va0RpcnR5KCkgfHxcbiAgICAgICAgICBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcykgIT09IHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzKSAhPT0gdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgICAgICBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnQoKSAhPT0gdGhpcy5fX2xhc3RQcmltaXRpdmVDb3VudCB8fFxuICAgICAgICAgIExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMpICE9PSB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50XG4gICAgICAgICkge1xuICAgICAgICAgIC8vIEJ1aWx0IG9ubHkgd2hlbiB0aGUgc3RhZ2UgYWN0dWFsbHkgcnVuczogYSBzdGF0aWMgc2NlbmUgc2tpcHMgaXQgb24gZXZlcnkgZnJhbWUuXG4gICAgICAgICAgY29uc3QgY29tbW9uTWV0aG9kTmFtZSA9IGBjb21tb25fJHtzdGFnZS5tZXRob2ROYW1lfWA7XG4gICAgICAgICAgZm9yIChjb25zdCBjb21wb25lbnRUaWQgb2YgY29tcG9uZW50VGlkcykge1xuICAgICAgICAgICAgY29uc3QgY29tcG9uZW50Q2xhc3M6IHR5cGVvZiBDb21wb25lbnQgPSBDb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudENsYXNzKGNvbXBvbmVudFRpZCkhO1xuXG4gICAgICAgICAgICBjb25zdCBjb21wb25lbnRDbGFzc19jb21tb25NZXRob2QgPSAoY29tcG9uZW50Q2xhc3MgYXMgYW55KVtjb21tb25NZXRob2ROYW1lXTtcbiAgICAgICAgICAgIGlmIChjb21wb25lbnRDbGFzc19jb21tb25NZXRob2QpIHtcbiAgICAgICAgICAgICAgY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kKHtcbiAgICAgICAgICAgICAgICBwcm9jZXNzQXBwcm9hY2g6IHRoaXMuX19wcm9jZXNzQXBwcm9hY2gsXG4gICAgICAgICAgICAgICAgcmVuZGVyUGFzczogdm9pZCAwLFxuICAgICAgICAgICAgICAgIHByb2Nlc3NTdGFnZTogc3RhZ2UsXG4gICAgICAgICAgICAgICAgcmVuZGVyUGFzc1RpY2tDb3VudDogdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQsXG4gICAgICAgICAgICAgICAgZGlzcGxheUlkeDogMCxcbiAgICAgICAgICAgICAgICBlbmdpbmU6IHRoaXMsXG4gICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICBjb21wb25lbnRDbGFzcy5wcm9jZXNzKHRoaXMsIGNvbXBvbmVudENsYXNzLCBzdGFnZSk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoc3RhZ2UgPT09IFByb2Nlc3NTdGFnZS5Mb2dpYykge1xuICAgICAgICAvLyBUaGUgZ2l6bW9zIHRoYXQga2VlcCBhIGNvbnN0YW50IG9uLXNjcmVlbiBzaXplIGhhdmUgdG8gYmUgcmVzY2FsZWQgYWZ0ZXIgdGhlXG4gICAgICAgIC8vIENhbWVyYUNvbXBvbmVudCAoVElEIDkpIGhhcyB1cGRhdGVkIGl0cyBtYXRyaWNlcy4gVGhpcyBydW5zIG91dHNpZGUgdGhlIGNoYW5nZVxuICAgICAgICAvLyBnYXRlIGFib3ZlIHNvIHRoYXQgYSBmcmFtZSB3aGljaCBza2lwcyB0aGUgTG9naWMgc3RhZ2Ugc3RpbGwgY29ycmVjdHMgdGhlbS5cbiAgICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5fdXBkYXRlVHJhbnNmb3JtR2l6bW9zQnlDYW1lcmFDaGFuZ2UodGhpcyk7XG4gICAgICAgIExpZ2h0Q29tcG9uZW50Ll91cGRhdGVMaWdodEdpem1vc0J5Q2FtZXJhQ2hhbmdlKHRoaXMpO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcyk7XG4gICAgdGhpcy5fX3Byb2Nlc3NDb21wb25lbnRSdW50aW1lSG9va3NNYXJrVXBkYXRlZCgpO1xuICAgIHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gVHJhbnNmb3JtQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMpO1xuICAgIHRoaXMuX19sYXN0UHJpbWl0aXZlQ291bnQgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnQoKTtcbiAgICB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50ID0gTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcyk7XG4gIH1cblxuICBwcml2YXRlIF9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc0JlZ2luRnJhbWUoKSB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGhvb2tzLmJlZ2luRnJhbWU/Lih0aGlzKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9faXNDb21wb25lbnRSdW50aW1lSG9va0RpcnR5KCk6IGJvb2xlYW4ge1xuICAgIGZvciAoY29uc3QgaG9va3Mgb2YgX2dldENvbXBvbmVudFJ1bnRpbWVIb29rcygpKSB7XG4gICAgICBpZiAoaG9va3MuaXNEaXJ0eT8uKHRoaXMpID09PSB0cnVlKSB7XG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICBwcml2YXRlIF9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc01hcmtVcGRhdGVkKCkge1xuICAgIGZvciAoY29uc3QgaG9va3Mgb2YgX2dldENvbXBvbmVudFJ1bnRpbWVIb29rcygpKSB7XG4gICAgICBob29rcy5tYXJrVXBkYXRlZD8uKHRoaXMpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19jbGVhbnVwQ29tcG9uZW50UnVudGltZUhvb2tzKCkge1xuICAgIGZvciAoY29uc3QgaG9va3Mgb2YgX2dldENvbXBvbmVudFJ1bnRpbWVIb29rcygpKSB7XG4gICAgICBob29rcy5jbGVhbnVwPy4odGhpcyk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfcHJvY2Vzc1dlYkdMKGV4cHJlc3Npb25zOiBFeHByZXNzaW9uW10pIHtcbiAgICAvLyBXZWJHTFxuICAgIGNvbnN0IHJlcG8gPSB0aGlzLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuXG4gICAgY29uc3QgY29tcG9uZW50VGlkcyA9IHRoaXMuX19jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudFRJRHMoKTtcbiAgICBjb25zdCByZW5kZXJpbmdDb21wb25lbnRUaWRzID0gdGhpcy5fX2NvbXBvbmVudFJlcG9zaXRvcnkuZ2V0UmVuZGVyaW5nQ29tcG9uZW50VElEcygpO1xuICAgIGZvciAoY29uc3Qgc3RhZ2Ugb2YgQ29tcG9uZW50Ll9wcm9jZXNzU3RhZ2VzKSB7XG4gICAgICBjb25zdCBtZXRob2ROYW1lID0gc3RhZ2UubWV0aG9kTmFtZTtcbiAgICAgIGNvbnN0IGNvbW1vbk1ldGhvZE5hbWUgPSBgY29tbW9uXyR7bWV0aG9kTmFtZX1gO1xuICAgICAgaWYgKHN0YWdlID09PSBQcm9jZXNzU3RhZ2UuUmVuZGVyKSB7XG4gICAgICAgIC8vIENvYWxlc2NlIHRoZSBHUFUgc2V0dXAgb2YgbWVzaGVzIGFkZGVkIHdoaWxlIGxvYWRpbmcgaW50byBvbmUgbXVsdGktZHJhdyByZWJ1aWxkLlxuICAgICAgICByZXBvLmdldE11bHRpRHJhd1JlcG9zaXRvcnkodGhpcykucmVidWlsZERpcnR5R3JvdXBzKCk7XG4gICAgICAgIC8vIFRoZSBsaWdodCBsaXN0cyBtdXN0IGJlIHdyaXR0ZW4gYmVmb3JlIHRoZSBzdHJhdGVneSB1cGxvYWRzIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBpbiBwcmVyZW5kZXIuXG4gICAgICAgIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW0udXBkYXRlKGV4cHJlc3Npb25zKTtcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50LmNvbW1vbl8kcHJlcmVuZGVyKHRoaXMpO1xuICAgICAgICBmb3IgKGNvbnN0IGV4cCBvZiBleHByZXNzaW9ucykge1xuICAgICAgICAgIGZvciAoY29uc3QgY29tcG9uZW50VGlkIG9mIHJlbmRlcmluZ0NvbXBvbmVudFRpZHMpIHtcbiAgICAgICAgICAgIGNvbnN0IGNvbXBvbmVudENsYXNzOiB0eXBlb2YgQ29tcG9uZW50ID0gQ29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRDbGFzcyhjb21wb25lbnRUaWQpITtcbiAgICAgICAgICAgIGZvciAoY29uc3QgcmVuZGVyUGFzcyBvZiBleHAucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgICAgICAgIGlmICh0eXBlb2Ygc3BlY3RvciAhPT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgICAgICBzcGVjdG9yLnNldE1hcmtlcihgfCAke2V4cC51bmlxdWVOYW1lfTogJHtyZW5kZXJQYXNzLnVuaXF1ZU5hbWV9I2ApO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIHJlbmRlclBhc3MuZG9QcmVSZW5kZXIoKTtcblxuICAgICAgICAgICAgICByZXBvLnN3aXRjaERlcHRoVGVzdChyZW5kZXJQYXNzLmlzRGVwdGhUZXN0KTtcblxuICAgICAgICAgICAgICAvLyBiaW5kIEZyYW1lYnVmZmVyXG4gICAgICAgICAgICAgIHRoaXMuYmluZEZyYW1lYnVmZmVyV2ViR0wocmVuZGVyUGFzcyk7XG5cbiAgICAgICAgICAgICAgLy8gc2V0IFZpZXdwb3J0IGZvciBOb3JtYWwgKE5vdCBXZWJYUilcbiAgICAgICAgICAgICAgdGhpcy5zZXRWaWV3cG9ydEZvck5vcm1hbFJlbmRlcmluZyhyZW5kZXJQYXNzKTtcbiAgICAgICAgICAgICAgLy8gc2Npc3NvciBoaW50cyAoZS5nLiB0aGUgc2NyZWVuIGJvdW5kcyBvZiBhbiBTREYgcGFzcykgZm9yIG5vcm1hbCByZW5kZXJpbmdcbiAgICAgICAgICAgICAgdGhpcy5zZXRTY2lzc29yRm9yTm9ybWFsUmVuZGVyaW5nKHJlbmRlclBhc3MpO1xuXG4gICAgICAgICAgICAgIGlmIChjb21wb25lbnRUaWQgPT09IFdlbGxLbm93bkNvbXBvbmVudFRJRHMuTWVzaFJlbmRlcmVyQ29tcG9uZW50VElEKSB7XG4gICAgICAgICAgICAgICAgLy8gY2xlYXIgRnJhbWVidWZmZXJcbiAgICAgICAgICAgICAgICB0aGlzLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuY2xlYXJGcmFtZUJ1ZmZlcih0aGlzLCByZW5kZXJQYXNzKTtcbiAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgIHJlbmRlclBhc3MuX2lzQ2hhbmdlZFNvcnRSZW5kZXJSZXN1bHQgPSBmYWxzZTtcbiAgICAgICAgICAgICAgY29uc3QgcHJpbWl0aXZlVWlkcyA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5zb3J0XyRyZW5kZXIodGhpcywgcmVuZGVyUGFzcyk7XG4gICAgICAgICAgICAgIGxldCBkb1JlbmRlciA9IHJlbmRlclBhc3MuX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlO1xuICAgICAgICAgICAgICBpZiAoZG9SZW5kZXIpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBjb21wb25lbnRDbGFzc19jb21tb25NZXRob2QgPSAoY29tcG9uZW50Q2xhc3MgYXMgYW55KVtjb21tb25NZXRob2ROYW1lXTtcbiAgICAgICAgICAgICAgICBpZiAoY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kKSB7XG4gICAgICAgICAgICAgICAgICBjb25zdCByZW5kZXJlZFNvbWV0aGluZyA9IGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCh7XG4gICAgICAgICAgICAgICAgICAgIHByb2Nlc3NBcHByb2FjaDogdGhpcy5fX3Byb2Nlc3NBcHByb2FjaCxcbiAgICAgICAgICAgICAgICAgICAgcmVuZGVyUGFzczogcmVuZGVyUGFzcyxcbiAgICAgICAgICAgICAgICAgICAgcHJvY2Vzc1N0YWdlOiBzdGFnZSxcbiAgICAgICAgICAgICAgICAgICAgcmVuZGVyUGFzc1RpY2tDb3VudDogdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQsXG4gICAgICAgICAgICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgICAgICAgICAgIGRpc3BsYXlJZHg6IDAsXG4gICAgICAgICAgICAgICAgICAgIGVuZ2luZTogdGhpcyxcbiAgICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgICAgcmVuZGVyUGFzcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSByZW5kZXJlZFNvbWV0aGluZztcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgaWYgKGNvbXBvbmVudFRpZCA9PT0gV2VsbEtub3duQ29tcG9uZW50VElEcy5FZmZla3NlZXJDb21wb25lbnRUSUQgJiYgcmVuZGVyUGFzcy5lbnRpdGllcy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgY29uc3Qgd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgICAgICAgICAgICAgIGNvbnN0IGN1cnJlbnRUZXh0dXJlMkRCaW5kaW5ncyA9IHdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5LmdldEN1cnJlbnRUZXh0dXJlMkRCaW5kaW5nc0ZvckVmZmVrc2VlcigpO1xuICAgICAgICAgICAgICAgIHdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5LnNldFdlYkdMU3RhdGVUb0RlZmF1bHRGb3JFZmZla3NlZXIoKTtcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiByZW5kZXJQYXNzLmVudGl0aWVzKSB7XG4gICAgICAgICAgICAgICAgICBjb25zdCBlZmZla3NlZXJDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRFZmZla3NlZXIoKTtcbiAgICAgICAgICAgICAgICAgIGlmIChlZmZla3NlZXJDb21wb25lbnQgIT0gbnVsbCkge1xuICAgICAgICAgICAgICAgICAgICBlZmZla3NlZXJDb21wb25lbnQuJHJlbmRlcigpO1xuICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB3ZWJHTFJlc291cmNlUmVwb3NpdG9yeS5yZXN0b3JlVGV4dHVyZTJEQmluZGluZ3NGb3JFZmZla3NlZXIoY3VycmVudFRleHR1cmUyREJpbmRpbmdzKTtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB0aGlzLl9fcmVuZGVyUGFzc1RpY2tDb3VudCsrO1xuXG4gICAgICAgICAgICAgIHJlbmRlclBhc3MuX2NvcHlGcmFtZWJ1ZmZlclRvUmVzb2x2ZUZyYW1lYnVmZmVyc1dlYkdMKCk7XG5cbiAgICAgICAgICAgICAgcmVuZGVyUGFzcy5kb1Bvc3RSZW5kZXIoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGlmIChcbiAgICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuaGFzUGVuZGluZ0xvYWQgfHxcbiAgICAgICAgICB0aGlzLl9faXNDb21wb25lbnRSdW50aW1lSG9va0RpcnR5KCkgfHxcbiAgICAgICAgICBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcykgIT09IHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzKSAhPT0gdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgICAgICBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnQoKSAhPT0gdGhpcy5fX2xhc3RQcmltaXRpdmVDb3VudCB8fFxuICAgICAgICAgIExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMpICE9PSB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50XG4gICAgICAgICkge1xuICAgICAgICAgIGZvciAoY29uc3QgY29tcG9uZW50VGlkIG9mIGNvbXBvbmVudFRpZHMpIHtcbiAgICAgICAgICAgIGNvbnN0IGNvbXBvbmVudENsYXNzOiB0eXBlb2YgQ29tcG9uZW50ID0gQ29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRDbGFzcyhjb21wb25lbnRUaWQpITtcblxuICAgICAgICAgICAgY29uc3QgY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kID0gKGNvbXBvbmVudENsYXNzIGFzIGFueSlbY29tbW9uTWV0aG9kTmFtZV07XG4gICAgICAgICAgICBpZiAoY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kKSB7XG4gICAgICAgICAgICAgIGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCh7XG4gICAgICAgICAgICAgICAgcHJvY2Vzc0FwcHJvYWNoOiB0aGlzLl9fcHJvY2Vzc0FwcHJvYWNoLFxuICAgICAgICAgICAgICAgIHJlbmRlclBhc3M6IHZvaWQgMCxcbiAgICAgICAgICAgICAgICBwcm9jZXNzU3RhZ2U6IHN0YWdlLFxuICAgICAgICAgICAgICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IHRoaXMuX19yZW5kZXJQYXNzVGlja0NvdW50LFxuICAgICAgICAgICAgICAgIGRpc3BsYXlJZHg6IDAsXG4gICAgICAgICAgICAgICAgZW5naW5lOiB0aGlzLFxuICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgY29tcG9uZW50Q2xhc3MucHJvY2Vzcyh0aGlzLCBjb21wb25lbnRDbGFzcywgc3RhZ2UpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKHN0YWdlID09PSBQcm9jZXNzU3RhZ2UuTG9naWMpIHtcbiAgICAgICAgLy8gVGhlIGdpem1vcyB0aGF0IGtlZXAgYSBjb25zdGFudCBvbi1zY3JlZW4gc2l6ZSBoYXZlIHRvIGJlIHJlc2NhbGVkIGFmdGVyIHRoZVxuICAgICAgICAvLyBDYW1lcmFDb21wb25lbnQgKFRJRCA5KSBoYXMgdXBkYXRlZCBpdHMgbWF0cmljZXMuIFRoaXMgcnVucyBvdXRzaWRlIHRoZSBjaGFuZ2VcbiAgICAgICAgLy8gZ2F0ZSBhYm92ZSBzbyB0aGF0IGEgZnJhbWUgd2hpY2ggc2tpcHMgdGhlIExvZ2ljIHN0YWdlIHN0aWxsIGNvcnJlY3RzIHRoZW0uXG4gICAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQuX3VwZGF0ZVRyYW5zZm9ybUdpem1vc0J5Q2FtZXJhQ2hhbmdlKHRoaXMpO1xuICAgICAgICBMaWdodENvbXBvbmVudC5fdXBkYXRlTGlnaHRHaXptb3NCeUNhbWVyYUNoYW5nZSh0aGlzKTtcbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudENhbWVyYVVwZGF0ZUNvdW50KHRoaXMpO1xuICAgIHRoaXMuX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzTWFya1VwZGF0ZWQoKTtcbiAgICB0aGlzLl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKTtcbiAgICB0aGlzLl9fbGFzdFByaW1pdGl2ZUNvdW50ID0gUHJpbWl0aXZlLmdldFByaW1pdGl2ZUNvdW50KCk7XG4gICAgdGhpcy5fX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9IExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMpO1xuICB9XG5cbiAgc3RhdGljIGdldCBwcm9jZXNzVGltZSgpIHtcbiAgICByZXR1cm4gVGltZS5sYXN0VGltZVRpbWVJbnRlcnZhbEluTWlsbGlzZWNvbmRzO1xuICB9XG5cbiAgc3RhdGljIGdldCB0aW1lQXRQcm9jZXNzQmVnaW4oKSB7XG4gICAgcmV0dXJuIFRpbWUudGltZUF0UHJvY2Vzc0JlZ2luTWlsbGlzZWNvbmRzO1xuICB9XG5cbiAgc3RhdGljIGdldCB0aW1lQXRQcm9jZXNzRW5kKCkge1xuICAgIHJldHVybiBUaW1lLnRpbWVBdFByb2Nlc3NFbmRNaWxsaXNlY29uZHM7XG4gIH1cblxuICBwdWJsaWMgc3RhdGljIGNyZWF0ZUNhbWVyYShlbmdpbmU6IEVuZ2luZSkge1xuICAgIGNvbnN0IGNhbWVyYUVudGl0eSA9IGNyZWF0ZUNhbWVyYUVudGl0eShlbmdpbmUsIHRydWUpO1xuICAgIGNhbWVyYUVudGl0eS5nZXRUcmFuc2Zvcm0oKSEubG9jYWxQb3NpdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMCwgMCwgMV0pO1xuICAgIGNhbWVyYUVudGl0eS5nZXRDYW1lcmEoKS50eXBlID0gQ2FtZXJhVHlwZS5PcnRob2dyYXBoaWM7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnpOZWFyID0gMC4xO1xuICAgIGNhbWVyYUVudGl0eS5nZXRDYW1lcmEoKS56RmFyID0gMTAwMDA7XG4gICAgY29uc3Qgd2ViQ0dBcGlSZXBvc2l0b3J5ID0gZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IFt3aWR0aCwgaGVpZ2h0XSA9IHdlYkNHQXBpUmVwb3NpdG9yeS5nZXRDYW52YXNTaXplKCk7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnhNYWcgPSB3aWR0aCAvIGhlaWdodDtcbiAgICBjYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkueU1hZyA9IDE7XG4gIH1cblxuICBwcml2YXRlIHNldFZpZXdwb3J0Rm9yTm9ybWFsUmVuZGVyaW5nKHJlbmRlclBhc3M6IFJlbmRlclBhc3MpIHtcbiAgICBjb25zdCB3ZWJYUlN5c3RlbSA9IHRoaXMuX193ZWJYUlN5c3RlbTtcbiAgICBjb25zdCB3ZWJBUlN5c3RlbSA9IHRoaXMuX193ZWJBUlN5c3RlbTtcbiAgICBpZiAoKCF3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgfHwgIXJlbmRlclBhc3MuaXNWclJlbmRlcmluZykgJiYgIXdlYkFSU3lzdGVtPy5pc1dlYkFSTW9kZSkge1xuICAgICAgKHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSkuc2V0Vmlld3BvcnQodGhpcywgcmVuZGVyUGFzcy5nZXRWaWV3cG9ydCgpKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXBwbGllcyB0aGUgcGFzcydzIHNjaXNzb3IgcmVjdGFuZ2xlIGZvciBub3JtYWwgKG5vbi1YUikgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBUaGUgc2Npc3NvciBpcyBhIGN1bGxpbmcgaGludDsgWFIvQVIgcGFzc2VzIHVzZSB0aGVpciBvd24gdmlld3BvcnRzLCBzbyB0aGV5XG4gICAqIHJ1biB3aXRob3V0IG9uZS5cbiAgICovXG4gIHByaXZhdGUgc2V0U2Npc3NvckZvck5vcm1hbFJlbmRlcmluZyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fd2ViWFJTeXN0ZW07XG4gICAgY29uc3Qgd2ViQVJTeXN0ZW0gPSB0aGlzLl9fd2ViQVJTeXN0ZW07XG4gICAgY29uc3QgcmVwb3NpdG9yeSA9IHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBpZiAoKCF3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgfHwgIXJlbmRlclBhc3MuaXNWclJlbmRlcmluZykgJiYgIXdlYkFSU3lzdGVtPy5pc1dlYkFSTW9kZSkge1xuICAgICAgcmVwb3NpdG9yeS5zZXRTY2lzc29yUmVjdChyZW5kZXJQYXNzKTtcbiAgICB9IGVsc2Uge1xuICAgICAgcmVwb3NpdG9yeS5zZXRTY2lzc29yUmVjdCh1bmRlZmluZWQpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYmluZEZyYW1lYnVmZmVyV2ViR0wocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICAgIGNvbnN0IHdlYkFSU3lzdGVtID0gdGhpcy5fX3dlYkFSU3lzdGVtO1xuICAgIGlmICh3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSB7XG4gICAgICBjb25zdCBnbHcgPSAodGhpcy5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciE7XG4gICAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0KCk7XG4gICAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIHdlYlhSU3lzdGVtLmZyYW1lYnVmZmVyISk7XG4gICAgfSBlbHNlIGlmICh3ZWJBUlN5c3RlbT8uaXNXZWJBUk1vZGUpIHtcbiAgICAgIGNvbnN0IGdsdyA9ICh0aGlzLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkpLmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyITtcbiAgICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHQoKTtcbiAgICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgd2ViQVJTeXN0ZW0uZnJhbWVidWZmZXIhKTtcbiAgICB9IGVsc2Uge1xuICAgICAgKHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSkuYmluZEZyYW1lYnVmZmVyKHJlbmRlclBhc3MuZ2V0RnJhbWVidWZmZXIoKSk7XG4gICAgICAodGhpcy5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5zZXREcmF3VGFyZ2V0cyhyZW5kZXJQYXNzKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fZGlzcGxheVJuSW5mbygpIHtcbiAgICBjb25zb2xlLmxvZyhcbiAgICAgIGAlY1Job2Rvbml0ZSVjV2ViM0QgTGlicmFyeSVjICVjdmVyc2lvbiVjJHtWRVJTSU9OLnZlcnNpb259JWMgJWNicmFuY2glYyR7VkVSU0lPTi5icmFuY2h9JWMgJWNtb2RlJWMke3RoaXMuX19wcm9jZXNzQXBwcm9hY2guc3RyfWAsXG4gICAgICAnZm9udC13ZWlnaHQ6IGJvbGQ7IHBhZGRpbmc6IDRweCA4cHg7IGJvcmRlci1yYWRpdXM6IDZweCAwcHggMHB4IDZweDsgYmFja2dyb3VuZDogbGluZWFyLWdyYWRpZW50KHRvIHJpZ2h0LCAjZmYwMDg0IDAlLCNmZjAwMjIgMTAwJSk7JyxcbiAgICAgICdwYWRkaW5nOiA0cHg7IGJvcmRlci1yYWRpdXM6IDBweCA2cHggNnB4IDBweDsgYmFja2dyb3VuZDogbGluZWFyLWdyYWRpZW50KHRvIHJpZ2h0LCAjODQwMGZmIDAlLCM0NDAwZmYgMTAwJSk7JyxcbiAgICAgICcnLFxuICAgICAgJ2JhY2tncm91bmQ6ICM2NjY7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogNnB4IDBweCAwcHggNnB4JyxcbiAgICAgICdiYWNrZ3JvdW5kOiBmaXJlYnJpY2s7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogMHB4IDZweCA2cHggMHB4JyxcbiAgICAgICcnLFxuICAgICAgJ2JhY2tncm91bmQ6ICM2NjY7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogNnB4IDBweCAwcHggNnB4JyxcbiAgICAgICdiYWNrZ3JvdW5kOiBncmVlbjsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiAwcHggNnB4IDZweCAwcHgnLFxuICAgICAgJycsXG4gICAgICAnYmFja2dyb3VuZDogIzY2NjsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiA2cHggMHB4IDBweCA2cHgnLFxuICAgICAgJ2JhY2tncm91bmQ6IGJsdWU7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogMHB4IDZweCA2cHggMHB4J1xuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhbGl6ZSB0aGUgUmhvZG9uaXRlIHN5c3RlbS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogRG9uJ3QgZm9yZ2V0IGBhd2FpdGAgdG8gdXNlIHRoaXMgbWV0aG9kLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGBcbiAgICogY29uc3QgZW5naW5lID0gYXdhaXQgUm4uRW5naW5lLmluaXQoe1xuICAgKiAgIGFwcHJvYWNoOiBSbi5Qcm9jZXNzQXBwcm9hY2guV2ViR0wyLFxuICAgKiAgIGNhbnZhczogZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3dvcmxkJykgYXMgSFRNTENhbnZhc0VsZW1lbnQsXG4gICAqIH0pO1xuICAgKiBgYGBcbiAgICpcbiAgICogQHBhcmFtIGRlc2NcbiAgICogQHJldHVybnNcbiAgICovXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgdGhlIGNvbXBvbmVudCBjbGFzc2VzIHRoZSBlbmdpbmUgaXRzZWxmIHByb2Nlc3NlcyBldmVyeSBmcmFtZS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogT3RoZXIgY29tcG9uZW50IGNsYXNzZXMgYXJlIHJlZ2lzdGVyZWQgb24gZmlyc3QgdXNlIGJ5IGBFbnRpdHlSZXBvc2l0b3J5LmFkZENvbXBvbmVudFRvRW50aXR5YC5cbiAgICogVGhlIGNvcmUgY2xhc3NlcyBhcmUgcmVnaXN0ZXJlZCBoZXJlIGJlY2F1c2UgdGhlIHJlbmRlciBsb29wIGxvb2tzIHVwIHRoZSBNZXNoUmVuZGVyZXJDb21wb25lbnQgY2xhc3NcbiAgICogYnkgaXRzIENvbXBvbmVudFRJRCwgYmVjYXVzZSBTa2VsZXRhbENvbXBvbmVudCdzIGJvbmUgZGF0YSBtZW1iZXJzIG11c3QgYmUgcmVnaXN0ZXJlZCBiZWZvcmUgYW55IHNoYWRlciBpc1xuICAgKiBnZW5lcmF0ZWQsIGFuZCBiZWNhdXNlIGVudGl0eSBoZWxwZXJzIHN1Y2ggYXMgYGNyZWF0ZUdyb3VwRW50aXR5YCBhbmQgYGNyZWF0ZU1lc2hFbnRpdHlgIGFkZFxuICAgKiB0aGVtIGJ5IENvbXBvbmVudFRJRDogaW1wb3J0aW5nIHRoZSBjbGFzc2VzIHRoZXJlIHdvdWxkIGNyZWF0ZSBjaXJjdWxhciBpbXBvcnRzIGJldHdlZW4gdGhlXG4gICAqIGNvbXBvbmVudHMsIHRoZSBnaXptb3MgYW5kIHRoZSBtZXNoIGhlbHBlcnMuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3JlZ2lzdGVyQ29yZUNvbXBvbmVudENsYXNzZXMoKSB7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKFRyYW5zZm9ybUNvbXBvbmVudCk7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKFNjZW5lR3JhcGhDb21wb25lbnQpO1xuICAgIENvbXBvbmVudFJlcG9zaXRvcnkuX2Vuc3VyZUNvbXBvbmVudENsYXNzUmVnaXN0ZXJlZChNZXNoQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoTWVzaFJlbmRlcmVyQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoQ2FtZXJhQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoTGlnaHRDb21wb25lbnQpO1xuICAgIC8vIEFuaW1hdGlvbkNvbXBvbmVudCBhbmQgQ2FtZXJhQ29udHJvbGxlckNvbXBvbmVudCByZWdpc3RlciB0aGVtc2VsdmVzIG9uIGZpcnN0IHVzZSBhbmQgcHJvdmlkZSB0aGVpciBvd25cbiAgICAvLyBydW50aW1lIGhvb2tzLCBzbyB0aGV5IHN0YXkgb3V0IG9mIHRoZSBjb3JlIHBhdGguXG4gICAgLy8gU2tlbGV0YWxDb21wb25lbnQgcmVnaXN0ZXJzIGl0cyBib25lIGRhdGEgbWVtYmVycyB3aGVuIGl0cyBtb2R1bGUgaXMgZXZhbHVhdGVkLCBhbmQgZXZlcnkgZ2VuZXJhdGVkXG4gICAgLy8gc2hhZGVyIGRlY2xhcmVzIHRoZSBib25lIGRhdGEgZ2V0dGVycyAoZ2V0X2JvbmVEYXRhIGV0Yy4pLCBzbyB0aGUgY2xhc3MgbXVzdCBiZSBwYXJ0IG9mIHRoZSBjb3JlXG4gICAgLy8gZXZlbiBpbiBhcHBsaWNhdGlvbnMgd2l0aG91dCBza2lubmVkIG1lc2hlcy5cbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoU2tlbGV0YWxDb21wb25lbnQpO1xuICB9XG5cbiAgcHVibGljIHN0YXRpYyBhc3luYyBpbml0KGRlc2M6IEVuZ2luZUluaXREZXNjcmlwdGlvbik6IFByb21pc2U8RW5naW5lPiB7XG4gICAgaWYgKFxuICAgICAgZGVzYy5hcHByb2FjaCAhPT0gUHJvY2Vzc0FwcHJvYWNoLk5vbmUgJiZcbiAgICAgIGRlc2MuYXBwcm9hY2ggIT09IFByb2Nlc3NBcHByb2FjaC5XZWJHTDIgJiZcbiAgICAgIGRlc2MuYXBwcm9hY2ggIT09IFByb2Nlc3NBcHByb2FjaC5XZWJHUFVcbiAgICApIHtcbiAgICAgIGNvbnN0IHZhbHVlID0gKGRlc2MuYXBwcm9hY2ggYXMgYW55KT8uc3RyID8/IFN0cmluZyhkZXNjLmFwcHJvYWNoKTtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcbiAgICAgICAgYFVuc3VwcG9ydGVkIHByb2Nlc3MgYXBwcm9hY2ggXCIke3ZhbHVlfVwiLiBUaGUgXCJVbmlmb3JtXCIgYW5kIFwiRGF0YVRleHR1cmVcIiBtb2RlcyB3ZXJlIHJlbW92ZWQuIFVzZSBQcm9jZXNzQXBwcm9hY2guV2ViR0wyIChcIldlYkdMMlwiKSBvciBQcm9jZXNzQXBwcm9hY2guV2ViR1BVIChcIldlYkdQVVwiKS5gXG4gICAgICApO1xuICAgIH1cblxuICAgIGlmIChkZXNjLmFwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR0wyICYmIHR5cGVvZiBfX1JOX1dFQkdMX18gIT09ICd1bmRlZmluZWQnICYmICFfX1JOX1dFQkdMX18pIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignUHJvY2Vzc0FwcHJvYWNoLldlYkdMMiBpcyB1bmF2YWlsYWJsZTogdGhpcyBidWlsZCB3YXMgYnVuZGxlZCB3aXRoIF9fUk5fV0VCR0xfXyA9IGZhbHNlLicpO1xuICAgIH1cbiAgICBpZiAoZGVzYy5hcHByb2FjaCA9PT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdQVSAmJiB0eXBlb2YgX19STl9XRUJHUFVfXyAhPT0gJ3VuZGVmaW5lZCcgJiYgIV9fUk5fV0VCR1BVX18pIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignUHJvY2Vzc0FwcHJvYWNoLldlYkdQVSBpcyB1bmF2YWlsYWJsZTogdGhpcyBidWlsZCB3YXMgYnVuZGxlZCB3aXRoIF9fUk5fV0VCR1BVX18gPSBmYWxzZS4nKTtcbiAgICB9XG5cbiAgICBFbmdpbmUuX19yZWdpc3RlckNvcmVDb21wb25lbnRDbGFzc2VzKCk7XG5cbiAgICAvLyBUaGUgUEJSIG1vZHVsZSAodGhlIHNoZWVuIExVVCBpbWFnZSkgaXMgbG9hZGVkIG9uIGRlbWFuZCBieSBEdW1teVRleHR1cmVzLnJlcXVlc3RTaGVlbkx1dFRleHR1cmUoKS5cbiAgICAvLyBUaGUgWFIgc3VwcG9ydCBwdWxscyBpbiB0aGUgZ2xURiBpbXBvcnRlciAoY29udHJvbGxlciBtb2RlbHMpLCBzbyBpdCBpcyBsb2FkZWQgb25seSB3aGVuIHJlcXVlc3RlZC5cbiAgICBjb25zdCByblhSTW9kdWxlID1cbiAgICAgIChkZXNjLnhyID8/IEVuZ2luZS5fbG9hZFhSQnlEZWZhdWx0KSA/ICgoYXdhaXQgTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpLmxvYWRNb2R1bGUoJ3hyJykpIGFzIFJuWFIpIDogdW5kZWZpbmVkO1xuXG4gICAgbGV0IG1heEdQVURhdGFTdG9yYWdlU2l6ZTogQnl0ZSA9IDA7XG4gICAgbGV0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5OiBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgfCB1bmRlZmluZWQ7XG4gICAgbGV0IGdwdUlkZW50aXR5OiBHcHVJZGVudGl0eSB8IHVuZGVmaW5lZDtcbiAgICBpZiAoZGVzYy5hcHByb2FjaCA9PT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdQVSkge1xuICAgICAgLy8gV2ViR1BVXG4gICAgICBhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgnd2ViZ3B1Jyk7XG5cbiAgICAgIGNvbnN0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9XG4gICAgICAgIENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSgpIGFzIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIGNvbnN0IHdlYmdwdU1vZHVsZSA9IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5nZXRNb2R1bGUoJ3dlYmdwdScpO1xuICAgICAgY29uc3QgV2ViR3B1RGV2aWNlV3JhcHBlckNsYXNzID0gd2ViZ3B1TW9kdWxlLldlYkdwdURldmljZVdyYXBwZXIgYXMgdHlwZW9mIFdlYkdwdURldmljZVdyYXBwZXI7XG4gICAgICBjb25zdCBhZGFwdGVyID0gYXdhaXQgbmF2aWdhdG9yLmdwdS5yZXF1ZXN0QWRhcHRlcih7IHhyQ29tcGF0aWJsZTogdHJ1ZSB9KTtcbiAgICAgIC8vIFRoZSBHUFUgaWRlbnRpdHkgZmVlZHMgdGhlIGRyaXZlciB3b3JrYXJvdW5kcyAoc2VlIEdwdURyaXZlcldvcmthcm91bmRzKS4gSXQgaXMgcHJvYmVkIG9ubHkgd2hlblxuICAgICAgLy8gYSB3b3JrYXJvdW5kIGNhbiBhcHBseSwgc2luY2UgdGhlIHByb2JlIGNyZWF0ZXMgYSB0aHJvd2F3YXkgV2ViR0wgY29udGV4dC5cbiAgICAgIGdwdUlkZW50aXR5ID0gZGVzYy5jb25maWc/LmlzQ29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEVuYWJsZWQgIT09IGZhbHNlID8gZGV0ZWN0R3B1SWRlbnRpdHkoYWRhcHRlcikgOiB1bmRlZmluZWQ7XG4gICAgICBjb25zdCB7IG1heEJ1ZmZlclNpemUsIG1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZSB9ID0gYWRhcHRlciEubGltaXRzO1xuICAgICAgY29uc3QgZmVhdHVyZXM6IEdQVUZlYXR1cmVOYW1lW10gPSBbXTtcbiAgICAgIGZ1bmN0aW9uIGFkZEZlYXR1cmUoZmVhdHVyZTogR1BVRmVhdHVyZU5hbWUpIHtcbiAgICAgICAgaWYgKGFkYXB0ZXIhLmZlYXR1cmVzLmhhcyhmZWF0dXJlKSkge1xuICAgICAgICAgIGZlYXR1cmVzLnB1c2goZmVhdHVyZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGFkZEZlYXR1cmUoJ2Zsb2F0MzItZmlsdGVyYWJsZScpO1xuICAgICAgYWRkRmVhdHVyZSgncmcxMWIxMHVmbG9hdC1yZW5kZXJhYmxlJyk7XG4gICAgICBhZGRGZWF0dXJlKCd0ZXh0dXJlLWNvbXByZXNzaW9uLWJjJyk7XG4gICAgICBhZGRGZWF0dXJlKCd0ZXh0dXJlLWNvbXByZXNzaW9uLWV0YzInKTtcbiAgICAgIGFkZEZlYXR1cmUoJ3RleHR1cmUtY29tcHJlc3Npb24tYXN0YycpO1xuICAgICAgLy8gVXNlZCBieSB0aGUgR1BVIHRpbWVyIChFbmdpbmUuZ3B1VGltZXJFbmFibGVkKS4gRW5hYmxpbmcgdGhlIGZlYXR1cmUgaGFzIG5vIGNvc3QgdW50aWwgaXQgaXMgdXNlZC5cbiAgICAgIGFkZEZlYXR1cmUoJ3RpbWVzdGFtcC1xdWVyeScpO1xuXG4gICAgICBjb25zdCBkZXZpY2UgPSBhd2FpdCBhZGFwdGVyIS5yZXF1ZXN0RGV2aWNlKHtcbiAgICAgICAgcmVxdWlyZWRGZWF0dXJlczogZmVhdHVyZXMsXG4gICAgICAgIHJlcXVpcmVkTGltaXRzOiB7XG4gICAgICAgICAgbWF4U3RvcmFnZUJ1ZmZlckJpbmRpbmdTaXplLFxuICAgICAgICAgIG1heEJ1ZmZlclNpemUsXG4gICAgICAgIH0sXG4gICAgICB9KTtcbiAgICAgIG1heEdQVURhdGFTdG9yYWdlU2l6ZSA9IG1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZTtcbiAgICAgIGNvbnN0IHdlYkdwdURldmljZVdyYXBwZXIgPSBuZXcgV2ViR3B1RGV2aWNlV3JhcHBlckNsYXNzKGRlc2MuY2FudmFzLCBhZGFwdGVyISwgZGV2aWNlKTtcbiAgICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5hZGRXZWJHcHVEZXZpY2VXcmFwcGVyKHdlYkdwdURldmljZVdyYXBwZXIpO1xuICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LnJlY3JlYXRlU3lzdGVtRGVwdGhUZXh0dXJlKCk7XG4gICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlQmluZEdyb3VwTGF5b3V0Rm9yRHJhd1BhcmFtZXRlcnMoKTtcbiAgICAgIGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIH0gZWxzZSBpZiAoZGVzYy5hcHByb2FjaCA9PT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdMMikge1xuICAgICAgLy8gV2ViR0xcbiAgICAgIGF3YWl0IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5sb2FkTW9kdWxlKCd3ZWJnbCcpO1xuXG4gICAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KCk7XG4gICAgICAoY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkpLmdlbmVyYXRlV2ViR0xDb250ZXh0KFxuICAgICAgICBkZXNjLmNvbmZpZyA/PyBuZXcgQ29uZmlnKCksXG4gICAgICAgIGRlc2MuY2FudmFzLFxuICAgICAgICB0cnVlLFxuICAgICAgICBkZXNjLndlYmdsT3B0aW9uXG4gICAgICApO1xuICAgICAgKGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5zd2l0Y2hEZXB0aFRlc3QodHJ1ZSk7XG4gICAgICBtYXhHUFVEYXRhU3RvcmFnZVNpemUgPVxuICAgICAgICAoY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkpLmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyIS5nZXRNYXhUZXh0dXJlU2l6ZSgpICoqIDIgKlxuICAgICAgICA0IC8qIHJnYmEgKi8gKlxuICAgICAgICA0IC8qIGJ5dGUgKi87XG4gICAgfSBlbHNlIHtcbiAgICAgIG1heEdQVURhdGFTdG9yYWdlU2l6ZSA9IDEwMjQgKiogMiAqIDQgLyogcmdiYSAqLyAqIDQgLyogYnl0ZSAqLztcbiAgICB9XG5cbiAgICBjb25zdCBlbmdpbmUgPSBuZXcgRW5naW5lKGRlc2MuYXBwcm9hY2gsIGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ISwgbWF4R1BVRGF0YVN0b3JhZ2VTaXplLCBkZXNjLmNvbmZpZywgcm5YUk1vZHVsZSk7XG4gICAgZW5naW5lLl9fZW5naW5lU3RhdGUuY3VycmVudFByb2Nlc3NBcHByb2FjaCA9IGRlc2MuYXBwcm9hY2g7XG4gICAgZW5naW5lLl9fY29uZmlnLmV2ZW50VGFyZ2V0RG9tID0gZW5naW5lLl9fY29uZmlnLmV2ZW50VGFyZ2V0RG9tID8/IGRlc2MuY2FudmFzO1xuICAgIGlmIChkZXNjLmFwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR1BVKSB7XG4gICAgICBlbmdpbmUuX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgfVxuICAgIGlmIChkZXNjLmFwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR0wyKSB7XG4gICAgICBlbmdpbmUuX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIH1cbiAgICBlbmdpbmUuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ITtcblxuICAgIC8vIEEgR1BVIHdob3NlIGRyaXZlciBpcyBrbm93biB0byBtaXNyZW5kZXIgdGhlIGNvbXB1dGUgZGVmb3JtYXRpb24gc3dpdGNoZXMgdGhlIHNraW5uZWQgYW5kIG1vcnBoaW5nXG4gICAgLy8gbWVzaGVzIGJhY2sgdG8gdGhlIENQVSBjdWxsaW5nIGFuZCB0aGUgdmVydGV4IHNoYWRlciBkZWZvcm1hdGlvbiAoc2VlIEdwdURyaXZlcldvcmthcm91bmRzKS5cbiAgICBpZiAoZ3B1SWRlbnRpdHkgIT09IHVuZGVmaW5lZCAmJiBlbmdpbmUuY29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEVuYWJsZWQpIHtcbiAgICAgIGNvbnN0IGJyb2tlbkdwdSA9IGZpbmRDb21wdXRlRGVmb3JtYXRpb25Ccm9rZW5HcHUoZ3B1SWRlbnRpdHkpO1xuICAgICAgaWYgKGJyb2tlbkdwdSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIGVuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkID0gZmFsc2U7XG4gICAgICAgIGVuZ2luZS5lbmdpbmVTdGF0ZS5jb21wdXRlU2tpbm5pbmdXb3JrYXJvdW5kR3B1ID0gYnJva2VuR3B1O1xuICAgICAgICBlbmdpbmUubG9nZ2VyLndhcm4oXG4gICAgICAgICAgYFJob2Rvbml0ZTogY29tcHV0ZSBza2lubmluZyBpcyBkaXNhYmxlZCBiZWNhdXNlIHRoaXMgR1BVICgke2Jyb2tlbkdwdX0pIGlzIGtub3duIHRvIG1pc3JlbmRlciBpdC4gYCArXG4gICAgICAgICAgICAnU2tpbm5lZCBhbmQgbW9ycGhpbmcgbWVzaGVzIGFyZSBkZWZvcm1lZCBpbiB0aGUgdmVydGV4IHNoYWRlcnMgaW5zdGVhZCwgYW5kIHRoZSBvdGhlciBtZXNoZXMga2VlcCB0aGUgR1BVIGN1bGxpbmcuICcgK1xuICAgICAgICAgICAgJ1NldCBDb25maWcuaXNDb21wdXRlU2tpbm5pbmdXb3JrYXJvdW5kRW5hYmxlZCA9IGZhbHNlIHRvIGtlZXAgdGhlIGNvbXB1dGUgc2tpbm5pbmcuJ1xuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChkZXNjLm5vdFRvRGlzcGxheVJuSW5mb0F0SW5pdCAhPT0gdHJ1ZSkge1xuICAgICAgZW5naW5lLl9fZGlzcGxheVJuSW5mbygpO1xuICAgIH1cblxuICAgIGNvbnN0IGdsb2JhbERhdGFSZXBvc2l0b3J5ID0gZW5naW5lLl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnk7XG4gICAgZ2xvYmFsRGF0YVJlcG9zaXRvcnkuaW5pdGlhbGl6ZShkZXNjLmFwcHJvYWNoKTtcblxuICAgIGlmIChkZXNjLmNhbnZhcyAhPSBudWxsICYmIGRlc2MuYXBwcm9hY2ggPT09IFByb2Nlc3NBcHByb2FjaC5XZWJHTDIpIHtcbiAgICAgIC8vIERlYWwgd2l0aCBXZWJHTCBjb250ZXh0IGxvc3QgYW5kIHJlc3RvcmVcbiAgICAgIGRlc2MuY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoXG4gICAgICAgICd3ZWJnbGNvbnRleHRsb3N0JyxcbiAgICAgICAgKChldmVudDogRXZlbnQpID0+IHtcbiAgICAgICAgICAvLyBDYWxsaW5nIHByZXZlbnREZWZhdWx0IHNpZ25hbHMgdG8gdGhlIHBhZ2UgdGhhdCB5b3UgaW50ZW50IHRvIGhhbmRsZSBjb250ZXh0IHJlc3RvcmF0aW9uLlxuICAgICAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgZW5naW5lLnN0b3BSZW5kZXJMb29wKCk7XG4gICAgICAgICAgZW5naW5lLmxvZ2dlci5lcnJvcignV2ViR0wgY29udGV4dCBsb3N0IG9jY3VycmVkLicpO1xuICAgICAgICB9KS5iaW5kKHRoaXMpXG4gICAgICApO1xuXG4gICAgICBkZXNjLmNhbnZhcy5hZGRFdmVudExpc3RlbmVyKCd3ZWJnbGNvbnRleHRyZXN0b3JlZCcsICgpID0+IHtcbiAgICAgICAgLy8gT25jZSB0aGlzIGZ1bmN0aW9uIGlzIGNhbGxlZCB0aGUgZ2wgY29udGV4dCB3aWxsIGJlIHJlc3RvcmVkIGJ1dCBhbnkgZ3JhcGhpY3MgcmVzb3VyY2VzXG4gICAgICAgIC8vIHRoYXQgd2VyZSBwcmV2aW91c2x5IGxvYWRlZCB3aWxsIGJlIGxvc3QsIHNvIHRoZSBzY2VuZSBzaG91bGQgYmUgcmVsb2FkZWQuXG4gICAgICAgIGVuZ2luZS5sb2dnZXIuZXJyb3IoJ1dlYkdMIGNvbnRleHQgcmVzdG9yZWQuJyk7XG4gICAgICAgIC8vIFRPRE86IEltcGxlbWVudCByZXN0b3JpbmcgdGhlIHByZXZpb3VzIGdyYXBoaWNzIHJlc291cmNlc1xuICAgICAgICAvLyBsb2FkU2NlbmVHcmFwaGljcyhnbCk7XG4gICAgICAgIGVuZ2luZS5yZXN0YXJ0UmVuZGVyTG9vcCgpO1xuICAgICAgfSk7XG4gICAgfVxuXG4gICAgZW5naW5lLl9fZHVtbXlUZXh0dXJlcyA9IGF3YWl0IER1bW15VGV4dHVyZXMuaW5pdChlbmdpbmUpO1xuXG4gICAgZW5naW5lLl9fZW5naW5lU3RhdGUudmlld3BvcnRBc3BlY3RSYXRpbyA9IGRlc2MuY2FudmFzICE9IG51bGwgPyBkZXNjLmNhbnZhcy53aWR0aCAvIGRlc2MuY2FudmFzLmhlaWdodCA6IDE7XG5cbiAgICByZXR1cm4gZW5naW5lO1xuICB9XG5cbiAgcHVibGljIGdldCBwcm9jZXNzQXBwcm9hY2goKSB7XG4gICAgcmV0dXJuIHRoaXMuX19wcm9jZXNzQXBwcm9hY2g7XG4gIH1cblxuICBwdWJsaWMgcmVzaXplQ2FudmFzKHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKSB7XG4gICAgY29uc3QgcmVwbyA9IHRoaXMuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgcmVwby5yZXNpemVDYW52YXMod2lkdGgsIGhlaWdodCk7XG4gICAgdGhpcy5fX2VuZ2luZVN0YXRlLnZpZXdwb3J0QXNwZWN0UmF0aW8gPSB3aWR0aCAvIGhlaWdodDtcbiAgfVxuXG4gIHB1YmxpYyBnZXRDYW52YXNTaXplKCkge1xuICAgIGNvbnN0IHJlcG8gPSB0aGlzLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIHJldHVybiByZXBvLmdldENhbnZhc1NpemUoKTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRDdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcigpIHtcbiAgICByZXR1cm4gKHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGVudGl0eVJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbnRpdHlSZXBvc2l0b3J5O1xuICB9XG5cbiAgcHVibGljIGdldCBjb21wb25lbnRSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fY29tcG9uZW50UmVwb3NpdG9yeTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgY29tcG9uZW50TWVtb3J5UmVnaXN0cnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jb21wb25lbnRNZW1vcnlSZWdpc3RyeTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgV2ViWFIgKFZSKSBzeXN0ZW0uXG4gICAqIEB0aHJvd3MgSWYgdGhlIFhSIHN1cHBvcnQgaXMgbm90IGVuYWJsZWQgKHNlZSB7QGxpbmsgZW5hYmxlWFJ9IGFuZCBgRW5naW5lSW5pdERlc2NyaXB0aW9uLnhyYClcbiAgICovXG4gIHB1YmxpYyBnZXQgd2ViWFJTeXN0ZW0oKTogV2ViWFJTeXN0ZW0ge1xuICAgIGlmICh0aGlzLl9fd2ViWFJTeXN0ZW0gPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKEVuZ2luZS5fX3hyTm90RW5hYmxlZE1lc3NhZ2UpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJBUiBzeXN0ZW0uXG4gICAqIEB0aHJvd3MgSWYgdGhlIFhSIHN1cHBvcnQgaXMgbm90IGVuYWJsZWQgKHNlZSB7QGxpbmsgZW5hYmxlWFJ9IGFuZCBgRW5naW5lSW5pdERlc2NyaXB0aW9uLnhyYClcbiAgICovXG4gIHB1YmxpYyBnZXQgd2ViQVJTeXN0ZW0oKTogV2ViQVJTeXN0ZW0ge1xuICAgIGlmICh0aGlzLl9fd2ViQVJTeXN0ZW0gPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKEVuZ2luZS5fX3hyTm90RW5hYmxlZE1lc3NhZ2UpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYkFSU3lzdGVtO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgdGhlIFhSIHN1cHBvcnQgKFdlYlhSIGFuZCBXZWJBUiBzeXN0ZW1zKSBpcyBlbmFibGVkLiAqL1xuICBwdWJsaWMgZ2V0IGlzWFJFbmFibGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fd2ViWFJTeXN0ZW0gIT0gbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgV2ViWFIgc3lzdGVtLCBvciB1bmRlZmluZWQgd2hlbiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZC5cbiAgICogSW50ZXJuYWwgY29kZSB1c2VzIGl0IHNvIHRoYXQgcmVuZGVyaW5nIHdpdGhvdXQgWFIgbmV2ZXIgbmVlZHMgdGhlIFhSIG1vZHVsZS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBwdWJsaWMgZ2V0IF93ZWJYUlN5c3RlbUlmRW5hYmxlZCgpOiBXZWJYUlN5c3RlbSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJYUlN5c3RlbTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgV2ViQVIgc3lzdGVtLCBvciB1bmRlZmluZWQgd2hlbiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBwdWJsaWMgZ2V0IF93ZWJBUlN5c3RlbUlmRW5hYmxlZCgpOiBXZWJBUlN5c3RlbSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJBUlN5c3RlbTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFbmFibGVzIHRoZSBXZWJYUi9XZWJBUiBzdXBwb3J0IGFmdGVyIGluaXRpYWxpemF0aW9uIGJ5IGxvYWRpbmcgdGhlIFhSIG1vZHVsZS5cbiAgICogRG9lcyBub3RoaW5nIHdoZW4gaXQgaXMgYWxyZWFkeSBlbmFibGVkIChlLmcuIGJ5IGBFbmdpbmUuaW5pdCh7IHhyOiB0cnVlIH0pYCkuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBXZWJYUiBzeXN0ZW1cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB3ZWJYUlN5c3RlbSA9IGF3YWl0IGVuZ2luZS5lbmFibGVYUigpO1xuICAgKiBhd2FpdCB3ZWJYUlN5c3RlbS5yZWFkeUZvcldlYlhSKGJ1dHRvbkVsZW1lbnQsIGJhc2VQYXRoKTtcbiAgICogYGBgXG4gICAqL1xuICBwdWJsaWMgYXN5bmMgZW5hYmxlWFIoKTogUHJvbWlzZTxXZWJYUlN5c3RlbT4ge1xuICAgIGlmICh0aGlzLl9fd2ViWFJTeXN0ZW0gPT0gbnVsbCkge1xuICAgICAgY29uc3Qgcm5YUk1vZHVsZSA9IChhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgneHInKSkgYXMgUm5YUjtcbiAgICAgIGlmICh0aGlzLl9fd2ViWFJTeXN0ZW0gPT0gbnVsbCkge1xuICAgICAgICB0aGlzLl9faW5pdFhSU3lzdGVtcyhyblhSTW9kdWxlKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX193ZWJYUlN5c3RlbSE7XG4gIH1cblxuICBwcml2YXRlIF9faW5pdFhSU3lzdGVtcyhyblhSTW9kdWxlOiBSblhSKSB7XG4gICAgdGhpcy5fX3dlYlhSU3lzdGVtID0gcm5YUk1vZHVsZS5XZWJYUlN5c3RlbS5pbml0KHRoaXMpO1xuICAgIHRoaXMuX193ZWJBUlN5c3RlbSA9IHJuWFJNb2R1bGUuV2ViQVJTeXN0ZW0uaW5pdCh0aGlzKTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9feHJOb3RFbmFibGVkTWVzc2FnZSA9XG4gICAgJ1RoZSBYUiBzdXBwb3J0IGlzIG5vdCBlbmFibGVkLiBJbml0aWFsaXplIHRoZSBlbmdpbmUgd2l0aCBFbmdpbmUuaW5pdCh7IHhyOiB0cnVlIH0pIG9yIGNhbGwgJyArXG4gICAgJ2F3YWl0IGVuZ2luZS5lbmFibGVYUigpIGZpcnN0LiBUaGUgZGVmYXVsdCBSbiBuYW1lc3BhY2UgZXhwb3J0IGVuYWJsZXMgaXQgYXV0b21hdGljYWxseS4nO1xuXG4gIHB1YmxpYyBnZXQgbWVtb3J5TWFuYWdlcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX21lbW9yeU1hbmFnZXIhO1xuICB9XG5cbiAgcHVibGljIGdldCBnbG9iYWxEYXRhUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2dsb2JhbERhdGFSZXBvc2l0b3J5O1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0cyBsb2FkaW5nIHRoZSBsaWdodCBjbHVzdGVyIHN5c3RlbS4gQ2FsbGVkIHdoZW4gdGhlIGZpcnN0IGxpZ2h0IGlzIGFkZGVkOyBhcHBsaWNhdGlvbnMgd2l0aG91dCBsaWdodHNcbiAgICogbmV2ZXIgZG93bmxvYWQgaXQuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3JlcXVlc3RMaWdodENsdXN0ZXJTeXN0ZW0oKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX19pc0Rlc3Ryb3llZCB8fCB0aGlzLl9fbGlnaHRDbHVzdGVyU3lzdGVtUHJvbWlzZSAhPSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW1Qcm9taXNlID0gaW1wb3J0KCcuLi9yZW5kZXJlci9saWdodENsdXN0ZXIvTGlnaHRDbHVzdGVyU3lzdGVtJylcbiAgICAgIC50aGVuKCh7IExpZ2h0Q2x1c3RlclN5c3RlbSB9KSA9PiB7XG4gICAgICAgIGlmICh0aGlzLl9faXNEZXN0cm95ZWQpIHtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbSA9IG5ldyBMaWdodENsdXN0ZXJTeXN0ZW0odGhpcyk7XG4gICAgICAgIHRoaXMuX19pc0xpZ2h0Q2x1c3RlclN5c3RlbUxvYWRlZCA9IHRydWU7XG4gICAgICB9KVxuICAgICAgLmNhdGNoKGVycm9yID0+IHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihgRmFpbGVkIHRvIGxvYWQgdGhlIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtOiAke2Vycm9yfWApO1xuICAgICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogV2FpdHMgZm9yIHRoZSByZWFsIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtLiBUZXN0cyBhbmQgYXBwbGljYXRpb25zIHRoYXQgbmVlZCBpdCBpbW1lZGlhdGVseSBjYWxsIHRoaXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgYXN5bmMgX2Vuc3VyZUxpZ2h0Q2x1c3RlclN5c3RlbSgpOiBQcm9taXNlPElMaWdodENsdXN0ZXJTeXN0ZW0+IHtcbiAgICB0aGlzLl9yZXF1ZXN0TGlnaHRDbHVzdGVyU3lzdGVtKCk7XG4gICAgYXdhaXQgdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbVByb21pc2U7XG4gICAgcmV0dXJuIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW07XG4gIH1cblxuICAvKipcbiAgICogVGhlIHN5c3RlbSB0aGF0IGJ1aWxkcyB0aGUgbGlnaHQgbGlzdHMgb2YgQ2x1c3RlcmVkIEZvcndhcmQgcmVuZGVyaW5nLlxuICAgKi9cbiAgcHVibGljIGdldCBsaWdodENsdXN0ZXJTeXN0ZW0oKTogSUxpZ2h0Q2x1c3RlclN5c3RlbSB7XG4gICAgcmV0dXJuIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW07XG4gIH1cblxuICBwdWJsaWMgZ2V0IG1hdGVyaWFsUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsUmVwb3NpdG9yeTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeSE7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gIH1cblxuICBwdWJsaWMgZ2V0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSE7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGR1bW15VGV4dHVyZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19kdW1teVRleHR1cmVzITtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgZW5naW5lU3RhdGUoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmVTdGF0ZTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgY29uZmlnKCkge1xuICAgIHJldHVybiB0aGlzLl9fY29uZmlnO1xuICB9XG5cbiAgLyoqXG4gICAqIEEgdmVyc2lvbiB0aGF0IGlzIGluY3JlbWVudGVkIHdoZW4gdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHdhcyB3cml0dGVuIG91dHNpZGUgdGhlIGNvbXBvbmVudCB1cGRhdGVcbiAgICogY291bnRzIHRoYXQgdGhlIHJlbmRlcmluZyBzdHJhdGVnaWVzIGNvbXBhcmUgKGUuZy4gdGhlIGppdHRlciBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nIG9yIHRoZSBwcmV2aW91c1xuICAgKiB3b3JsZCBtYXRyaWNlcyBpdCBrZWVwcykuIFRoZSBzdHJhdGVnaWVzIHJlLXVwbG9hZCB0aGUgR1BVIGluc3RhbmNlIGRhdGEgd2hlbiBpdCBjaGFuZ2VkLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXF1ZXN0cyBhbiB1cGxvYWQgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGluIHRoZSBuZXh0IHByZXJlbmRlciBzdGFnZS4gVW5saWtlIGEgY29tcG9uZW50IHVwZGF0ZSwgaXQgZG9lc1xuICAgKiBub3QgcmUtcnVuIHRoZSBsb2dpYyBzdGFnZSBvZiB0aGUgY29tcG9uZW50cy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfbWFya0dwdUluc3RhbmNlRGF0YURpcnR5KCk6IHZvaWQge1xuICAgIHRoaXMuX19ncHVJbnN0YW5jZURhdGFWZXJzaW9uKys7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgbW9ycGggd2VpZ2h0cyB1bmlmb3JtIGJ1ZmZlciBhbHNvIGhvbGRzIHRoZSBibGVuZCBzaGFwZSB3ZWlnaHRzIG9mIHRoZSBwcmV2aW91cyBmcmFtZSAoZm9yIHRoZVxuICAgKiBtb3Rpb24gdmVjdG9ycyBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nKS4gU2VlIGBCbGVuZFNoYXBlQ29tcG9uZW50Ll9nZXRNb3JwaFdlaWdodHNWZWM0Q291bnRgLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfaXNQcmV2aW91c01vcnBoV2VpZ2h0c0VuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYWtlcyB0aGUgbW9ycGggd2VpZ2h0cyB1bmlmb3JtIGJ1ZmZlciBob2xkIHRoZSBibGVuZCBzaGFwZSB3ZWlnaHRzIG9mIHRoZSBwcmV2aW91cyBmcmFtZSBhcyB3ZWxsLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIGNhbm5vdCBiZSB0dXJuZWQgb2ZmIGFnYWluOiB0aGUgc2hhZGVycyBjb21waWxlZCBhZnRlcndhcmRzIGRlY2xhcmUgdGhlIGxhcmdlciBidWZmZXIsIGFuZCB0aGV5IG11c3Qga2VlcFxuICAgKiB3b3JraW5nIHdpdGggaXQuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2VuYWJsZVByZXZpb3VzTW9ycGhXZWlnaHRzKCk6IHZvaWQge1xuICAgIHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZCA9IHRydWU7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGxvZ2dlcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2xvZ2dlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgcHJvZ3JhbSBjYWNoZSBmb3IgdGhpcyBlbmdpbmUgaW5zdGFuY2UuXG4gICAqIFRoaXMgY2FjaGUgbWFwcyBzaGFkZXIgdGV4dCB0byBjb21waWxlZCBzaGFkZXIgcHJvZ3JhbSBVSURzLlxuICAgKiBFYWNoIGVuZ2luZSBoYXMgaXRzIG93biBjYWNoZSB0byBwcmV2ZW50IGNyb3NzLWNvbnRhbWluYXRpb24gYmV0d2VlbiBXZWJHTCBjb250ZXh0cy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBwdWJsaWMgZ2V0IHNoYWRlclByb2dyYW1DYWNoZSgpOiBNYXA8c3RyaW5nLCBudW1iZXI+IHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlclByb2dyYW1DYWNoZTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUVBLFNBQVMsZUFBZTtBQUt4QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLHNCQUFzQjtBQUMvQixTQUFTLHFCQUFxQjtBQUM5QixTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLHlCQUF5QjtBQUNsQyxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLDhCQUE4QjtBQUN2QyxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLCtCQUErQjtBQUN4QyxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLGlDQUFpQztBQUMxQyxTQUFTLGNBQWM7QUFDdkIsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyw0QkFBNEI7QUFDckMsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyxrQkFBa0I7QUFDM0IsU0FBUyx1QkFBaUQ7QUFDMUQsU0FBUyxvQkFBb0I7QUFDN0IsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxxQkFBcUI7QUFFOUIsU0FBUyxlQUFlO0FBQ3hCLFNBQVMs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aW5lU3RhdGUiLCAiX19yZW5kZXJQYXNzVGlja0NvdW50IiwgIl9fYW5pbWF0aW9uRnJhbWVJZCIsICJfX2FyZ3MiLCAiX19saWdodENsdXN0ZXJTeXN0ZW0iLCAiX19pc0xpZ2h0Q2x1c3RlclN5c3RlbUxvYWRlZCIsICJfX2lzRGVzdHJveWVkIiwgIl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0UHJpbWl0aXZlQ291bnQiLCAiX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19ncHVJbnN0YW5jZURhdGFWZXJzaW9uIiwgIl9faXNQcmV2aW91c01vcnBoV2VpZ2h0c0VuYWJsZWQiLCAiX19zaGFkZXJQcm9ncmFtQ2FjaGUiLCAiX19ncHVUaW1lckVuYWJsZWQiLCAiX19lbmdpbmVVaWQiLCAiX19jb25maWciLCAiX19sb2dnZXIiLCAiX19lbmdpbmVDb3VudCIsICJfX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IiwgIl9fY29tcG9uZW50TWVtb3J5UmVnaXN0cnkiLCAiX19jb21wb25lbnRSZXBvc2l0b3J5IiwgIl9fZW50aXR5UmVwb3NpdG9yeSIsICJfX21hdGVyaWFsUmVwb3NpdG9yeSIsICJfX21lbW9yeU1hbmFnZXIiLCAiX19pbml0WFJTeXN0ZW1zIiwgIl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnkiLCAiX19lbmdpbmVzIiwgIl9fcmVuZGVyTG9vcEZ1bmMiLCAiX19kZXN0cm95UmVzb3VyY2VzIiwgIl9fZHVtbXlUZXh0dXJlcyIsICJfX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSIsICJfX2NsZWFudXBDb21wb25lbnRSdW50aW1lSG9va3MiLCAiX193ZWJnbEdwdVRpbWVyIiwgIl9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvIiwgIl9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvIiwgIl9fZ2V0QW5pbWF0aW9uRnJhbWVPYmplY3QiLCAiX19hbmltYXRpb25GcmFtZU9iamVjdCIsICJfX3dlYlhSU3lzdGVtIiwgIl9fd2ViQVJTeXN0ZW0iLCAiX19iZWdpbkdwdVRpbWVyIiwgIl9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc0JlZ2luRnJhbWUiLCAiX19lbmRHcHVUaW1lciIsICJfX2dldFdlYkdMR3B1VGltZXIiLCAiX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeSIsICJfX3Byb2Nlc3NSZW5kZXJQYXNzV2ViR1BVIiwgIl9fcmVuZGVyTWVzaGVzV2ViR1BVIiwgIl9fcmVuZGVyRGVmZXJyZWRFZmZla3NlZXJFZmZlY3RzQWZ0ZXJSZXNvbHZlV2ViR1BVIiwgIl9faXNDb21wb25lbnRSdW50aW1lSG9va0RpcnR5IiwgIl9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc01hcmtVcGRhdGVkIiwgIl9fZGlzcGxheVJuSW5mbyIsICJfX3JlZ2lzdGVyQ29yZUNvbXBvbmVudENsYXNzZXMiLCAiYWRkRmVhdHVyZSIsICJfX3hyTm90RW5hYmxlZE1lc3NhZ2UiLCAiX19saWdodENsdXN0ZXJTeXN0ZW1Qcm9taXNlIl0KfQo=
