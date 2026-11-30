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
    this.jB = ProcessApproach.None;
    this.nB = new EngineState();
    this.oB = 0;
    this.qB = -1;
    this.EB = [];
    this.sB = new LightClusterSystemStub();
    this.JB = false;
    this.g = false;
    this.vB = -1;
    this.Lc = -1;
    this.wB = -1;
    this.Mc = -1;
    this.KB = 0;
    this.LB = false;
    /** Shader program cache map for this engine instance. Maps shader text to program UIDs. */
    this.VB = /* @__PURE__ */ new Map();
    this.xB = false;
    this.OB = -1;
    this.tB = config != null ? config : new Config();
    this.IB = new Logger();
    this.IB.logLevel = this.tB.logLevel;
    this.OB = _Engine.NB;
    this.jB = processApproach;
    this.kB = cgApiResourceRepository;
    this.FB = new ComponentMemoryRegistry();
    this.rB = new ComponentRepository(this);
    this.Ze = new EntityRepository(this);
    this.GB = new MaterialRepository();
    this.Gi = MemoryManager.createInstanceIfNotCreated(this, maxGPUDataStorageSize);
    if (rnXRModule != null) {
      this.PB(rnXRModule);
    }
    this.BB = GlobalDataRepository.init(this);
    _Engine.NB++;
  }
  get engineUid() {
    return this.OB;
  }
  static getEngine(objectUid) {
    const engine = _Engine.MB.get(objectUid);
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
   */
  destroy() {
    this.stopRenderLoop();
    this.AB = void 0;
    this.EB = [];
    this.LA();
  }
  /**
   * Internal method that performs the actual resource cleanup.
   * Called after the render loop has fully stopped.
   */
  LA() {
    var _a, _b;
    this.g = true;
    this.GB._makeShaderInvalidateToAllMaterials();
    const entities = this.Ze._getEntities();
    for (const entity of entities) {
      this.Ze.deleteEntity(entity.entityUID);
    }
    if (Is.exist(this.uB)) {
      this.uB.destroy();
      this.uB = void 0;
    }
    if (Is.exist(this.lB)) {
      this.lB.clearCache();
      try {
        const deviceWrapper = this.lB.getWebGpuDeviceWrapper();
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
    this.WB();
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
    (_b = this.pB) == null ? void 0 : _b.destroy();
    this.pB = void 0;
    this.FB.destroy();
    this.yB = void 0;
    this.zB = void 0;
    this.oB = 0;
    this.vB = -1;
    this.Lc = -1;
    this.wB = -1;
    _Engine.MB.delete(this.objectUID);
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
    this.AB = renderLoopFunc;
    this.EB = args;
    if (this.qB !== -1) {
      this.stopRenderLoop();
    }
    const animationFrameObject = this.QB();
    this.DB = animationFrameObject;
    const requestAnimationFrame = animationFrameObject.requestAnimationFrame.bind(animationFrameObject);
    const webXRSystem = this.iB;
    const webARSystem = this.mB;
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
      this.qB = requestAnimationFrame(__renderLoopFunc);
    });
    this.qB = requestAnimationFrame(__renderLoopFunc);
  }
  QB() {
    let animationFrameObject = window;
    const webXRSystem = this.iB;
    const webARSystem = this.mB;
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
    const animationFrameObject = (_a = this.DB) != null ? _a : this.QB();
    if (this.qB !== -1) {
      animationFrameObject.cancelAnimationFrame(this.qB);
    }
    this.qB = -1;
    this.DB = void 0;
  }
  /**
   * Restart a render loop.
   */
  restartRenderLoop() {
    if (this.AB != null) {
      this.startRenderLoop(this.AB, ...this.EB);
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
    if (Is.not.exist(this.yB)) {
      const expression = new Expression();
      const renderPassInit = new RenderPass(this);
      renderPassInit.toClearColorBuffer = true;
      renderPassInit.toClearDepthBuffer = true;
      renderPassInit.clearColor = clearColor;
      const renderPassMain = new RenderPass(this);
      expression.addRenderPasses([renderPassInit, renderPassMain]);
      this.yB = expression;
      this.zB = renderPassMain;
    }
    this.zB.clearEntities();
    const entities = this.Ze._getEntities();
    this.zB.addEntities(entities);
    this.process([this.yB]);
  }
  process(value) {
    const gpuTimerEnabled = this.xB;
    if (gpuTimerEnabled) {
      this.XB();
    }
    Time._processBegin(this);
    this.YB();
    if (!this.JB && LightComponent.getUpdateCount(this) > 0) {
      this._requestLightClusterSystem();
    }
    let expressions = value;
    if (value instanceof Frame) {
      expressions = value.expressions;
    }
    if (CameraComponent.getCurrent(this) === Component.InvalidObjectUID) {
      _Engine.createCamera(this);
    }
    const time = this.BB.getValue("time", 0);
    time._v[0] = Time.timeFromSystemStart;
    if (this.processApproach === ProcessApproach.WebGPU) {
      this._processWebGPU(expressions);
    } else {
      this._processWebGL(expressions);
    }
    Time._processEnd();
    if (gpuTimerEnabled) {
      this.ZB();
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
    return this.xB;
  }
  set gpuTimerEnabled(flag) {
    this.xB = flag;
  }
  /**
   * Whether the GPU time can be measured in this environment.
   * Browsers may not expose GPU timer queries (e.g. for privacy reasons or on some platforms).
   */
  get isGpuTimerSupported() {
    var _a, _b;
    if (this.jB === ProcessApproach.WebGPU) {
      return this.webGpuResourceRepository._getGpuTimer().isSupported;
    }
    return (_b = (_a = this.RB()) == null ? void 0 : _a.isSupported) != null ? _b : false;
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
    if (!this.xB) {
      return void 0;
    }
    if (this.jB === ProcessApproach.WebGPU) {
      return (_a = this.lB) == null ? void 0 : _a._getGpuTimer().lastGpuTimeMilliseconds;
    }
    return (_b = this.pB) == null ? void 0 : _b.lastGpuTimeMilliseconds;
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
    if (!this.xB || this.jB !== ProcessApproach.WebGPU) {
      return void 0;
    }
    return (_a = this.lB) == null ? void 0 : _a._getGpuTimer().lastPassGpuTimesMilliseconds;
  }
  RB() {
    var _a;
    if (this.pB == null) {
      const glw = (_a = this.CB) == null ? void 0 : _a.currentWebGLContextWrapper;
      if (glw == null) {
        return void 0;
      }
      this.pB = new WebGLGpuTimer(glw.getRawContextAsWebGL2());
    }
    return this.pB;
  }
  XB() {
    var _a, _b;
    if (this.jB === ProcessApproach.WebGPU) {
      (_a = this.lB) == null ? void 0 : _a._getGpuTimer().beginFrame();
    } else {
      (_b = this.RB()) == null ? void 0 : _b.begin();
    }
  }
  ZB() {
    var _a, _b;
    if (this.jB === ProcessApproach.WebGPU) {
      (_a = this.lB) == null ? void 0 : _a._getGpuTimer().endFrame();
    } else {
      (_b = this.pB) == null ? void 0 : _b.end();
    }
  }
  _B({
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
    this.$B({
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
  aC({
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
  $B({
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
      (_a = this.nB).webgpuRenderBundleMode || (_a.webgpuRenderBundleMode = doRender);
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
    const componentTids = this.rB.getComponentTIDs();
    const webGpuResourceRepository = this.webGpuResourceRepository;
    const webxrSystem = this.iB;
    for (const stage of Component._processStages) {
      if (stage === ProcessStage.Render) {
        this.sB.update(expressions);
        MeshRendererComponent.common_$prerender(this);
        const isWebXRMode = (_a = webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) != null ? _a : false;
        const isMultiView = (_b = webxrSystem == null ? void 0 : webxrSystem.isMultiView()) != null ? _b : false;
        const xrPose = this.nB.xrPoseWebGPU;
        const displayCount = isWebXRMode && !isMultiView && xrPose != null ? xrPose.views.length : 1;
        const hasAnyEffekseerComponents = this.rB.hasAnyComponent(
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
                renderPassTickCount = this.oB;
                renderPass._isChangedSortRenderResult = false;
                primitiveUids = MeshRendererComponent.sort_$render(this, renderPass);
                if (renderPassTickCountMap != null) {
                  renderPassTickCountMap.set(renderPassUid, renderPassTickCount);
                  primitiveUidsMap.set(renderPassUid, primitiveUids);
                }
              } else {
                primitiveUids = primitiveUidsMap.get(renderPassUid);
              }
              const renderedEffekseerEffects = this._B({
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
                this.aC({
                  webGpuResourceRepository,
                  currentRenderPass: renderPass,
                  deferredEffekseerRenderJobs,
                  displayIdx
                });
              }
              if (displayIdx === displayCount - 1) {
                renderPassTickCountMap == null ? void 0 : renderPassTickCountMap.delete(renderPassUid);
                primitiveUidsMap == null ? void 0 : primitiveUidsMap.delete(renderPassUid);
                this.oB++;
              }
            }
          }
          if (displayIdx < displayCount - 1 && renderedEffekseerEffectsInDisplay) {
            webGpuResourceRepository.flush();
          }
        }
        webGpuResourceRepository.flush();
      } else {
        if (!this.nB.webgpuRenderBundleMode || MeshRendererComponent.hasPendingLoad || this.SB() || TransformComponent.getUpdateCount(this) !== this.Lc || CameraComponent.getCurrentCameraUpdateCount(this) !== this.vB || Primitive.getPrimitiveCount() !== this.wB || LightComponent.getUpdateCount(this) !== this.Mc) {
          const commonMethodName = `common_${stage.methodName}`;
          for (const componentTid of componentTids) {
            const componentClass = ComponentRepository.getComponentClass(componentTid);
            const componentClass_commonMethod = componentClass[commonMethodName];
            if (componentClass_commonMethod) {
              componentClass_commonMethod({
                processApproach: this.jB,
                renderPass: void 0,
                processStage: stage,
                renderPassTickCount: this.oB,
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
    this.vB = CameraComponent.getCurrentCameraUpdateCount(this);
    this.TB();
    this.Lc = TransformComponent.getUpdateCount(this);
    this.wB = Primitive.getPrimitiveCount();
    this.Mc = LightComponent.getUpdateCount(this);
  }
  YB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.beginFrame) == null ? void 0 : _a.call(hooks, this);
    }
  }
  SB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      if (((_a = hooks.isDirty) == null ? void 0 : _a.call(hooks, this)) === true) {
        return true;
      }
    }
    return false;
  }
  TB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.markUpdated) == null ? void 0 : _a.call(hooks, this);
    }
  }
  WB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.cleanup) == null ? void 0 : _a.call(hooks, this);
    }
  }
  _processWebGL(expressions) {
    const repo = this.webglResourceRepository;
    const componentTids = this.rB.getComponentTIDs();
    const renderingComponentTids = this.rB.getRenderingComponentTIDs();
    for (const stage of Component._processStages) {
      const methodName = stage.methodName;
      const commonMethodName = `common_${methodName}`;
      if (stage === ProcessStage.Render) {
        repo.getMultiDrawRepository(this).rebuildDirtyGroups();
        this.sB.update(expressions);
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
                this.kB.clearFrameBuffer(this, renderPass);
              }
              renderPass._isChangedSortRenderResult = false;
              const primitiveUids = MeshRendererComponent.sort_$render(this, renderPass);
              let doRender = renderPass._renderedSomethingBefore;
              if (doRender) {
                const componentClass_commonMethod = componentClass[commonMethodName];
                if (componentClass_commonMethod) {
                  const renderedSomething = componentClass_commonMethod({
                    processApproach: this.jB,
                    renderPass,
                    processStage: stage,
                    renderPassTickCount: this.oB,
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
              this.oB++;
              renderPass._copyFramebufferToResolveFramebuffersWebGL();
              renderPass.doPostRender();
            }
          }
        }
      } else {
        if (MeshRendererComponent.hasPendingLoad || this.SB() || TransformComponent.getUpdateCount(this) !== this.Lc || CameraComponent.getCurrentCameraUpdateCount(this) !== this.vB || Primitive.getPrimitiveCount() !== this.wB || LightComponent.getUpdateCount(this) !== this.Mc) {
          for (const componentTid of componentTids) {
            const componentClass = ComponentRepository.getComponentClass(componentTid);
            const componentClass_commonMethod = componentClass[commonMethodName];
            if (componentClass_commonMethod) {
              componentClass_commonMethod({
                processApproach: this.jB,
                renderPass: void 0,
                processStage: stage,
                renderPassTickCount: this.oB,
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
    this.vB = CameraComponent.getCurrentCameraUpdateCount(this);
    this.TB();
    this.Lc = TransformComponent.getUpdateCount(this);
    this.wB = Primitive.getPrimitiveCount();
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
    const webXRSystem = this.iB;
    const webARSystem = this.mB;
    if ((!(webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) || !renderPass.isVrRendering) && !(webARSystem == null ? void 0 : webARSystem.isWebARMode)) {
      this.kB.setViewport(this, renderPass.getViewport());
    }
  }
  /**
   * Applies the pass's scissor rectangle for normal (non-XR) rendering.
   *
   * The scissor is a culling hint; XR/AR passes use their own viewports, so they
   * run without one.
   */
  setScissorForNormalRendering(renderPass) {
    const webXRSystem = this.iB;
    const webARSystem = this.mB;
    const repository = this.kB;
    if ((!(webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) || !renderPass.isVrRendering) && !(webARSystem == null ? void 0 : webARSystem.isWebARMode)) {
      repository.setScissorRect(renderPass);
    } else {
      repository.setScissorRect(void 0);
    }
  }
  bindFramebufferWebGL(renderPass) {
    const webXRSystem = this.iB;
    const webARSystem = this.mB;
    if ((webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && renderPass.isOutputForVr) {
      const glw = this.kB.currentWebGLContextWrapper;
      const gl = glw.getRawContext();
      gl.bindFramebuffer(gl.FRAMEBUFFER, webXRSystem.framebuffer);
    } else if (webARSystem == null ? void 0 : webARSystem.isWebARMode) {
      const glw = this.kB.currentWebGLContextWrapper;
      const gl = glw.getRawContext();
      gl.bindFramebuffer(gl.FRAMEBUFFER, webARSystem.framebuffer);
    } else {
      this.kB.bindFramebuffer(renderPass.getFramebuffer());
      this.kB.setDrawTargets(renderPass);
    }
  }
  bC() {
    console.log(
      `%cRhodonite%cWeb3D Library%c %cversion%c${VERSION.version}%c %cbranch%c${VERSION.branch}%c %cmode%c${this.jB.str}`,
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
  static cC() {
    ComponentRepository._ensureComponentClassRegistered(TransformComponent);
    ComponentRepository._ensureComponentClassRegistered(SceneGraphComponent);
    ComponentRepository._ensureComponentClassRegistered(MeshComponent);
    ComponentRepository._ensureComponentClassRegistered(MeshRendererComponent);
    ComponentRepository._ensureComponentClassRegistered(CameraComponent);
    ComponentRepository._ensureComponentClassRegistered(LightComponent);
    ComponentRepository._ensureComponentClassRegistered(SkeletalComponent);
  }
  static async init(desc) {
    var _a, _b, _c, _d, _e;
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
    _Engine.cC();
    const rnXRModule = ((_c = desc.xr) != null ? _c : _Engine._loadXRByDefault) ? await ModuleManager.getInstance().loadModule("xr") : void 0;
    let maxGPUDataStorageSize = 0;
    let cgApiResourceRepository;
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
        (_d = desc.config) != null ? _d : new Config(),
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
    engine.nB.currentProcessApproach = desc.approach;
    engine.tB.eventTargetDom = (_e = engine.tB.eventTargetDom) != null ? _e : desc.canvas;
    if (desc.approach === ProcessApproach.WebGPU) {
      engine.lB = cgApiResourceRepository;
    }
    if (desc.approach === ProcessApproach.WebGL2) {
      engine.CB = cgApiResourceRepository;
    }
    engine.kB = cgApiResourceRepository;
    if (desc.notToDisplayRnInfoAtInit !== true) {
      engine.bC();
    }
    const globalDataRepository = engine.BB;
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
    engine.uB = await DummyTextures.init(engine);
    engine.nB.viewportAspectRatio = desc.canvas != null ? desc.canvas.width / desc.canvas.height : 1;
    return engine;
  }
  get processApproach() {
    return this.jB;
  }
  resizeCanvas(width, height) {
    const repo = this.cgApiResourceRepository;
    repo.resizeCanvas(width, height);
    this.nB.viewportAspectRatio = width / height;
  }
  getCanvasSize() {
    const repo = this.cgApiResourceRepository;
    return repo.getCanvasSize();
  }
  getCurrentWebGLContextWrapper() {
    return this.kB.currentWebGLContextWrapper;
  }
  get entityRepository() {
    return this.Ze;
  }
  get componentRepository() {
    return this.rB;
  }
  get componentMemoryRegistry() {
    return this.FB;
  }
  /**
   * The WebXR (VR) system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webXRSystem() {
    if (this.iB == null) {
      throw new Error(_Engine.UB);
    }
    return this.iB;
  }
  /**
   * The WebAR system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webARSystem() {
    if (this.mB == null) {
      throw new Error(_Engine.UB);
    }
    return this.mB;
  }
  /** Whether the XR support (WebXR and WebAR systems) is enabled. */
  get isXREnabled() {
    return this.iB != null;
  }
  /**
   * The WebXR system, or undefined when the XR support is not enabled.
   * Internal code uses it so that rendering without XR never needs the XR module.
   * @internal
   */
  get _webXRSystemIfEnabled() {
    return this.iB;
  }
  /**
   * The WebAR system, or undefined when the XR support is not enabled.
   * @internal
   */
  get _webARSystemIfEnabled() {
    return this.mB;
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
    if (this.iB == null) {
      const rnXRModule = await ModuleManager.getInstance().loadModule("xr");
      if (this.iB == null) {
        this.PB(rnXRModule);
      }
    }
    return this.iB;
  }
  PB(rnXRModule) {
    this.iB = rnXRModule.WebXRSystem.init(this);
    this.mB = rnXRModule.WebARSystem.init(this);
  }
  get memoryManager() {
    return this.Gi;
  }
  get globalDataRepository() {
    return this.BB;
  }
  /**
   * Starts loading the light cluster system. Called when the first light is added; applications without lights
   * never download it.
   * @internal
   */
  _requestLightClusterSystem() {
    if (this.g || this.HB != null) {
      return;
    }
    this.HB = import("../renderer/lightCluster/LightClusterSystem.js").then(({ LightClusterSystem }) => {
      if (this.g) {
        return;
      }
      this.sB = new LightClusterSystem(this);
      this.JB = true;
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
    await this.HB;
    return this.sB;
  }
  /**
   * The system that builds the light lists of Clustered Forward rendering.
   */
  get lightClusterSystem() {
    return this.sB;
  }
  get materialRepository() {
    return this.GB;
  }
  get webglResourceRepository() {
    return this.CB;
  }
  get cgApiResourceRepository() {
    return this.kB;
  }
  get webGpuResourceRepository() {
    return this.lB;
  }
  get dummyTextures() {
    return this.uB;
  }
  get engineState() {
    return this.nB;
  }
  get config() {
    return this.tB;
  }
  /**
   * A version that is incremented when the GPU instance data was written outside the component update
   * counts that the rendering strategies compare (e.g. the jitter of temporal anti-aliasing or the previous
   * world matrices it keeps). The strategies re-upload the GPU instance data when it changed.
   *
   * @internal
   */
  get _gpuInstanceDataVersion() {
    return this.KB;
  }
  /**
   * Requests an upload of the GPU instance data in the next prerender stage. Unlike a component update, it does
   * not re-run the logic stage of the components.
   *
   * @internal
   */
  _markGpuInstanceDataDirty() {
    this.KB++;
  }
  /**
   * Whether the morph weights uniform buffer also holds the blend shape weights of the previous frame (for the
   * motion vectors of temporal anti-aliasing). See `BlendShapeComponent._getMorphWeightsVec4Count`.
   *
   * @internal
   */
  get _isPreviousMorphWeightsEnabled() {
    return this.LB;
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
    this.LB = true;
  }
  get logger() {
    return this.IB;
  }
  /**
   * Gets the shader program cache for this engine instance.
   * This cache maps shader text to compiled shader program UIDs.
   * Each engine has its own cache to prevent cross-contamination between WebGL contexts.
   * @internal
   */
  get shaderProgramCache() {
    return this.VB;
  }
};
/**
 * Whether `Engine.init` loads the XR support when `EngineInitDescription.xr` is omitted.
 * The default `Rn` namespace export sets it to true for compatibility.
 * @internal
 */
_Engine._loadXRByDefault = false;
_Engine.MB = /* @__PURE__ */ new Map();
_Engine.NB = 0;
_Engine.UB = "The XR support is not enabled. Initialize the engine with Engine.init({ xr: true }) or call await engine.enableXR() first. The default Rn namespace export enables it automatically.";
var Engine = _Engine;
export {
  Engine
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBFZmZla3NlZXJDb21wb25lbnQgfSBmcm9tICcuLi8uLi9lZmZla3NlZXIvRWZmZWtzZWVyQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgQnl0ZSwgSW5kZXgsIE9iamVjdFVJRCwgUHJpbWl0aXZlVUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgVkVSU0lPTiB9IGZyb20gJy4uLy4uL3ZlcnNpb24nO1xuaW1wb3J0IHR5cGUgeyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uLy4uL3dlYmdsL1dlYkdMUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgV2ViR3B1RGV2aWNlV3JhcHBlciB9IGZyb20gJy4uLy4uL3dlYmdwdS9XZWJHcHVEZXZpY2VXcmFwcGVyJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vd2ViZ3B1L1dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IFJuWFIgfSBmcm9tICcuLi8uLi94ci9tYWluJztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBjcmVhdGVDYW1lcmFFbnRpdHkgfSBmcm9tICcuLi9jb21wb25lbnRzL0NhbWVyYS9jcmVhdGVDYW1lcmFFbnRpdHknO1xuaW1wb3J0IHsgTGlnaHRDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL0xpZ2h0L0xpZ2h0Q29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL01lc2gvTWVzaENvbXBvbmVudCc7XG5pbXBvcnQgeyBNZXNoUmVuZGVyZXJDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9NZXNoUmVuZGVyZXJDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB7IFNrZWxldGFsQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9Ta2VsZXRhbC9Ta2VsZXRhbENvbXBvbmVudCc7XG5pbXBvcnQgeyBUcmFuc2Zvcm1Db21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL1RyYW5zZm9ybS9UcmFuc2Zvcm1Db21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBDb21wb25lbnRNZW1vcnlSZWdpc3RyeSB9IGZyb20gJy4uL2NvcmUvQ29tcG9uZW50TWVtb3J5UmVnaXN0cnknO1xuaW1wb3J0IHsgQ29tcG9uZW50UmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvQ29tcG9uZW50UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzIH0gZnJvbSAnLi4vY29yZS9Db21wb25lbnRSdW50aW1lSG9va3MnO1xuaW1wb3J0IHsgQ29uZmlnIH0gZnJvbSAnLi4vY29yZS9Db25maWcnO1xuaW1wb3J0IHsgRW50aXR5UmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvRW50aXR5UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBHbG9iYWxEYXRhUmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvR2xvYmFsRGF0YVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgTWVtb3J5TWFuYWdlciB9IGZyb20gJy4uL2NvcmUvTWVtb3J5TWFuYWdlcic7XG5pbXBvcnQgeyBDYW1lcmFUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ2FtZXJhVHlwZSc7XG5pbXBvcnQgeyBQcm9jZXNzQXBwcm9hY2gsIHR5cGUgUHJvY2Vzc0FwcHJvYWNoRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1Byb2Nlc3NBcHByb2FjaCc7XG5pbXBvcnQgeyBQcm9jZXNzU3RhZ2UgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Qcm9jZXNzU3RhZ2UnO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB0eXBlIHsgSVNjZW5lR3JhcGhFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgeyBEdW1teVRleHR1cmVzIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvRHVtbXlUZXh0dXJlcyc7XG5pbXBvcnQgdHlwZSB7IFNjYWxhciB9IGZyb20gJy4uL21hdGgvU2NhbGFyJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjMnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uL21pc2MvSXMnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgVGltZSB9IGZyb20gJy4uL21pc2MvVGltZSc7XG5pbXBvcnQgeyBfZ2V0UGh5c2ljc0JhY2tlbmQgfSBmcm9tICcuLi9waHlzaWNzL1BoeXNpY3NCYWNrZW5kJztcbmltcG9ydCB7IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LCB0eXBlIElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB7IEV4cHJlc3Npb24gfSBmcm9tICcuLi9yZW5kZXJlci9FeHByZXNzaW9uJztcbmltcG9ydCB7IEZyYW1lIH0gZnJvbSAnLi4vcmVuZGVyZXIvRnJhbWUnO1xuaW1wb3J0IHR5cGUgeyBJTGlnaHRDbHVzdGVyU3lzdGVtIH0gZnJvbSAnLi4vcmVuZGVyZXIvbGlnaHRDbHVzdGVyL0xpZ2h0Q2x1c3RlclN5c3RlbVN0dWInO1xuaW1wb3J0IHsgTGlnaHRDbHVzdGVyU3lzdGVtU3R1YiB9IGZyb20gJy4uL3JlbmRlcmVyL2xpZ2h0Q2x1c3Rlci9MaWdodENsdXN0ZXJTeXN0ZW1TdHViJztcbmltcG9ydCB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB7IEVuZ2luZVN0YXRlIH0gZnJvbSAnLi9FbmdpbmVTdGF0ZSc7XG5pbXBvcnQgeyBNb2R1bGVNYW5hZ2VyIH0gZnJvbSAnLi9Nb2R1bGVNYW5hZ2VyJztcblxuZGVjbGFyZSBjb25zdCBzcGVjdG9yOiBhbnk7XG5cbmltcG9ydCB7IFdlYkdMR3B1VGltZXIgfSBmcm9tICcuLi8uLi93ZWJnbC9XZWJHTEdwdVRpbWVyJztcbmltcG9ydCB7IF9jbGVhbnVwV2ViR0xTdGF0ZXNDYWNoZUZvckVuZ2luZSB9IGZyb20gJy4uLy4uL3dlYmdsL1dlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QnO1xuaW1wb3J0IHR5cGUgeyBXZWJBUlN5c3RlbSB9IGZyb20gJy4uLy4uL3hyL1dlYkFSU3lzdGVtJztcbmltcG9ydCB0eXBlIHsgV2ViWFJTeXN0ZW0gfSBmcm9tICcuLi8uLi94ci9XZWJYUlN5c3RlbSc7XG5pbXBvcnQgeyBSbk9iamVjdCB9IGZyb20gJy4uL2NvcmUvUm5PYmplY3QnO1xuaW1wb3J0IHsgX2NsZWFudXBHaXptb3NGb3JFbmdpbmUgfSBmcm9tICcuLi9naXptb3MvR2l6bW9SZWdpc3RyeSc7XG5pbXBvcnQgeyBfY2xlYW51cFJlbmRlclBhc3NIZWxwZXJGb3JFbmdpbmUgfSBmcm9tICcuLi9oZWxwZXJzL1JlbmRlclBhc3NIZWxwZXInO1xuaW1wb3J0IHsgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9BYnN0cmFjdE1hdGVyaWFsQ29udGVudCc7XG5pbXBvcnQgeyBNYXRlcmlhbFJlcG9zaXRvcnkgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbFJlcG9zaXRvcnknO1xuXG50eXBlIFdlYkdQVUV4dGVybmFsUmVuZGVyUGFzc09wdGlvbnMgPSB7IGNvbG9yRm9ybWF0PzogR1BVVGV4dHVyZUZvcm1hdDsgZGVwdGhGb3JtYXQ/OiBHUFVUZXh0dXJlRm9ybWF0IH07XG5cbnR5cGUgRGVmZXJyZWRFZmZla3NlZXJXZWJHUFVSZW5kZXJKb2IgPSB7XG4gIHJlbmRlclBhc3M6IFJlbmRlclBhc3M7XG4gIGRpc3BsYXlJZHg6IG51bWJlcjtcbiAgcmVuZGVyUGFzc09wdGlvbnM/OiBXZWJHUFVFeHRlcm5hbFJlbmRlclBhc3NPcHRpb25zO1xuICBlZmZla3NlZXJDb21wb25lbnRzOiBFZmZla3NlZXJDb21wb25lbnRbXTtcbn07XG5cbi8qKlxuICogVGhlIGFyZ3VtZW50IHR5cGUgZm9yIEVuZ2luZS5pbml0KCkgbWV0aG9kLlxuICovXG5pbnRlcmZhY2UgRW5naW5lSW5pdERlc2NyaXB0aW9uIHtcbiAgYXBwcm9hY2g6IFByb2Nlc3NBcHByb2FjaEVudW07XG4gIGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQ7XG4gIHdlYmdsT3B0aW9uPzogV2ViR0xDb250ZXh0QXR0cmlidXRlcztcbiAgbm90VG9EaXNwbGF5Um5JbmZvQXRJbml0PzogYm9vbGVhbjtcbiAgY29uZmlnPzogQ29uZmlnO1xuICAvKipcbiAgICogTG9hZHMgdGhlIFdlYlhSL1dlYkFSIHN1cHBvcnQgKGBlbmdpbmUud2ViWFJTeXN0ZW1gLCBgZW5naW5lLndlYkFSU3lzdGVtYCkgZHVyaW5nIGluaXRpYWxpemF0aW9uLlxuICAgKiBEZWZhdWx0cyB0byBmYWxzZSBmb3IgbmFtZWQgaW1wb3J0cywgYW5kIHRvIHRydWUgd2hlbiB0aGUgZGVmYXVsdCBgUm5gIG5hbWVzcGFjZSBleHBvcnQgaXMgdXNlZC5cbiAgICogSXQgY2FuIGFsc28gYmUgZW5hYmxlZCBsYXRlciB3aXRoIGBhd2FpdCBlbmdpbmUuZW5hYmxlWFIoKWAuXG4gICAqL1xuICB4cj86IGJvb2xlYW47XG59XG5cbi8qKlxuICogVGhlIHN5c3RlbSBjbGFzcyBpcyB0aGUgZW50cnkgcG9pbnQgb2YgdGhlIFJob2Rvbml0ZSBsaWJyYXJ5LlxuICpcbiAqIEBleGFtcGxlXG4gKiBgYGBcbiAqIGNvbnN0IGVuZ2luZSA9IGF3YWl0IFJuLkVuZ2luZS5pbml0KHtcbiAqICAgYXBwcm9hY2g6IFJuLlByb2Nlc3NBcHByb2FjaC5XZWJHTDIsXG4gKiAgIGNhbnZhczogZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3dvcmxkJykgYXMgSFRNTENhbnZhc0VsZW1lbnQsXG4gKiB9KTtcbiAqXG4gKiAuLi4gKGNyZWF0ZSBzb21ldGhpbmcpIC4uLlxuICpcbiAqIGVuZ2luZS5zdGFydFJlbmRlckxvb3AoKHRpbWUsIF9teUFyZzEsIF9teUFyZzIpID0+IHtcbiAqICAgZW5naW5lLnByb2Nlc3MoW2V4cHJlc3Npb25dKTtcbiAqIH0sIG15QXJnMSwgbXlBcmcyKTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgRW5naW5lIGV4dGVuZHMgUm5PYmplY3Qge1xuICBwcml2YXRlIF9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvPzogRXhwcmVzc2lvbjtcbiAgcHJpdmF0ZSBfX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0bz86IFJlbmRlclBhc3M7XG4gIHByaXZhdGUgX19wcm9jZXNzQXBwcm9hY2g6IFByb2Nlc3NBcHByb2FjaEVudW0gPSBQcm9jZXNzQXBwcm9hY2guTm9uZTtcbiAgcHJpdmF0ZSBfX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5OiBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeT86IFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5PzogV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fZW5naW5lU3RhdGUgPSBuZXcgRW5naW5lU3RhdGUoKTtcbiAgcHJpdmF0ZSBfX3JlbmRlclBhc3NUaWNrQ291bnQgPSAwO1xuICBwcml2YXRlIF9fYW5pbWF0aW9uRnJhbWVJZCA9IC0xO1xuICAvKiogVGhlIG9iamVjdCAoV2luZG93IG9yIFhSU2Vzc2lvbikgdGhhdCBvd25zIHRoZSBjdXJyZW50IGFuaW1hdGlvbiBmcmFtZSBjYWxsYmFjay4gKi9cbiAgcHJpdmF0ZSBfX2FuaW1hdGlvbkZyYW1lT2JqZWN0PzogV2luZG93IHwgWFJTZXNzaW9uO1xuXG4gIHByaXZhdGUgX19yZW5kZXJMb29wRnVuYz86ICh0aW1lOiBudW1iZXIsIC4uLmFyZ3M6IGFueVtdKSA9PiB2b2lkO1xuICBwcml2YXRlIF9fYXJnczogdW5rbm93bltdID0gW107XG4gIHByaXZhdGUgX193ZWJYUlN5c3RlbT86IFdlYlhSU3lzdGVtO1xuICBwcml2YXRlIF9fd2ViQVJTeXN0ZW0/OiBXZWJBUlN5c3RlbTtcbiAgLyoqXG4gICAqIFdoZXRoZXIgYEVuZ2luZS5pbml0YCBsb2FkcyB0aGUgWFIgc3VwcG9ydCB3aGVuIGBFbmdpbmVJbml0RGVzY3JpcHRpb24ueHJgIGlzIG9taXR0ZWQuXG4gICAqIFRoZSBkZWZhdWx0IGBSbmAgbmFtZXNwYWNlIGV4cG9ydCBzZXRzIGl0IHRvIHRydWUgZm9yIGNvbXBhdGliaWxpdHkuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9sb2FkWFJCeURlZmF1bHQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2VudGl0eVJlcG9zaXRvcnk6IEVudGl0eVJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX19jb21wb25lbnRSZXBvc2l0b3J5OiBDb21wb25lbnRSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fY29tcG9uZW50TWVtb3J5UmVnaXN0cnk6IENvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5O1xuICBwcml2YXRlIF9fbWVtb3J5TWFuYWdlcj86IE1lbW9yeU1hbmFnZXI7XG4gIHByaXZhdGUgX19tYXRlcmlhbFJlcG9zaXRvcnk6IE1hdGVyaWFsUmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX2dsb2JhbERhdGFSZXBvc2l0b3J5OiBHbG9iYWxEYXRhUmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX2xpZ2h0Q2x1c3RlclN5c3RlbTogSUxpZ2h0Q2x1c3RlclN5c3RlbSA9IG5ldyBMaWdodENsdXN0ZXJTeXN0ZW1TdHViKCk7XG4gIHByaXZhdGUgX19saWdodENsdXN0ZXJTeXN0ZW1Qcm9taXNlPzogUHJvbWlzZTx2b2lkPjtcbiAgcHJpdmF0ZSBfX2lzTGlnaHRDbHVzdGVyU3lzdGVtTG9hZGVkID0gZmFsc2U7XG4gIHByaXZhdGUgX19pc0Rlc3Ryb3llZCA9IGZhbHNlO1xuICBwcml2YXRlIF9fY29uZmlnOiBDb25maWc7XG4gIHByaXZhdGUgX19sb2dnZXI6IExvZ2dlcjtcbiAgcHJpdmF0ZSBfX2R1bW15VGV4dHVyZXM/OiBEdW1teVRleHR1cmVzO1xuICBwcml2YXRlIF9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFByaW1pdGl2ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2dwdUluc3RhbmNlRGF0YVZlcnNpb24gPSAwO1xuICBwcml2YXRlIF9faXNQcmV2aW91c01vcnBoV2VpZ2h0c0VuYWJsZWQgPSBmYWxzZTtcbiAgLyoqIFNoYWRlciBwcm9ncmFtIGNhY2hlIG1hcCBmb3IgdGhpcyBlbmdpbmUgaW5zdGFuY2UuIE1hcHMgc2hhZGVyIHRleHQgdG8gcHJvZ3JhbSBVSURzLiAqL1xuICBwcml2YXRlIF9fc2hhZGVyUHJvZ3JhbUNhY2hlOiBNYXA8c3RyaW5nLCBudW1iZXI+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fZ3B1VGltZXJFbmFibGVkID0gZmFsc2U7XG4gIHByaXZhdGUgX193ZWJnbEdwdVRpbWVyPzogV2ViR0xHcHVUaW1lcjtcbiAgcHJpdmF0ZSBzdGF0aWMgX19lbmdpbmVzOiBNYXA8T2JqZWN0VUlELCBFbmdpbmU+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXRpYyBfX2VuZ2luZUNvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX2VuZ2luZVVpZDogSW5kZXggPSAtMTtcblxuICBwcml2YXRlIGNvbnN0cnVjdG9yKFxuICAgIHByb2Nlc3NBcHByb2FjaDogUHJvY2Vzc0FwcHJvYWNoRW51bSxcbiAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeTogSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LFxuICAgIG1heEdQVURhdGFTdG9yYWdlU2l6ZTogQnl0ZSxcbiAgICBjb25maWc/OiBDb25maWcsXG4gICAgcm5YUk1vZHVsZT86IFJuWFJcbiAgKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLl9fY29uZmlnID0gY29uZmlnID8/IG5ldyBDb25maWcoKTtcbiAgICB0aGlzLl9fbG9nZ2VyID0gbmV3IExvZ2dlcigpO1xuICAgIHRoaXMuX19sb2dnZXIubG9nTGV2ZWwgPSB0aGlzLl9fY29uZmlnLmxvZ0xldmVsO1xuICAgIHRoaXMuX19lbmdpbmVVaWQgPSBFbmdpbmUuX19lbmdpbmVDb3VudDtcbiAgICB0aGlzLl9fcHJvY2Vzc0FwcHJvYWNoID0gcHJvY2Vzc0FwcHJvYWNoO1xuICAgIHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIHRoaXMuX19jb21wb25lbnRNZW1vcnlSZWdpc3RyeSA9IG5ldyBDb21wb25lbnRNZW1vcnlSZWdpc3RyeSgpO1xuICAgIHRoaXMuX19jb21wb25lbnRSZXBvc2l0b3J5ID0gbmV3IENvbXBvbmVudFJlcG9zaXRvcnkodGhpcyk7XG4gICAgdGhpcy5fX2VudGl0eVJlcG9zaXRvcnkgPSBuZXcgRW50aXR5UmVwb3NpdG9yeSh0aGlzKTtcbiAgICB0aGlzLl9fbWF0ZXJpYWxSZXBvc2l0b3J5ID0gbmV3IE1hdGVyaWFsUmVwb3NpdG9yeSgpO1xuICAgIHRoaXMuX19tZW1vcnlNYW5hZ2VyID0gTWVtb3J5TWFuYWdlci5jcmVhdGVJbnN0YW5jZUlmTm90Q3JlYXRlZCh0aGlzLCBtYXhHUFVEYXRhU3RvcmFnZVNpemUpO1xuICAgIC8vIFRoZSBYUiBzeXN0ZW1zIGNyZWF0ZSB0aGVpciB2aWV3ZXIgYW5kIGNhbWVyYSBlbnRpdGllcywgc28gdGhleSBhcmUgaW5pdGlhbGl6ZWQgYXQgdGhlIHNhbWUgcG9pbnQgYXNcbiAgICAvLyBiZWZvcmUgdGhlIFhSIHN1cHBvcnQgYmVjYW1lIG9wdGlvbmFsOyBlbnRpdHkgYW5kIGNvbXBvbmVudCBJRHMgc3RheSB1bmNoYW5nZWQgd2hlbiBpdCBpcyBlbmFibGVkLlxuICAgIGlmIChyblhSTW9kdWxlICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19pbml0WFJTeXN0ZW1zKHJuWFJNb2R1bGUpO1xuICAgIH1cbiAgICB0aGlzLl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnkgPSBHbG9iYWxEYXRhUmVwb3NpdG9yeS5pbml0KHRoaXMpO1xuICAgIEVuZ2luZS5fX2VuZ2luZUNvdW50Kys7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGVuZ2luZVVpZCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2VuZ2luZVVpZDtcbiAgfVxuXG4gIHB1YmxpYyBzdGF0aWMgZ2V0RW5naW5lKG9iamVjdFVpZDogT2JqZWN0VUlEKSB7XG4gICAgY29uc3QgZW5naW5lID0gRW5naW5lLl9fZW5naW5lcy5nZXQob2JqZWN0VWlkKTtcbiAgICBpZiAoSXMubm90LmV4aXN0KGVuZ2luZSkpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiBlbmdpbmU7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgdGhlIGVuZ2luZSBhbmQgcmVsZWFzZXMgYWxsIGFzc29jaWF0ZWQgcmVzb3VyY2VzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyBhIGNvbXByZWhlbnNpdmUgY2xlYW51cCBvZiBhbGwgZW5naW5lIHJlc291cmNlcyBpbmNsdWRpbmc6XG4gICAqIC0gU3RvcHBpbmcgdGhlIHJlbmRlciBsb29wXG4gICAqIC0gRGVsZXRpbmcgYWxsIGVudGl0aWVzIGFuZCB0aGVpciBjb21wb25lbnRzXG4gICAqIC0gRGVzdHJveWluZyBhbGwgdGV4dHVyZXMgKGluY2x1ZGluZyBkdW1teSB0ZXh0dXJlcylcbiAgICogLSBDbGVhcmluZyBtYXRlcmlhbCByZXBvc2l0b3J5IGRhdGFcbiAgICogLSBSZWxlYXNpbmcgR1BVIHJlc291cmNlcyAoV2ViR0wvV2ViR1BVKVxuICAgKiAtIENsZWFyaW5nIG1lbW9yeSBtYW5hZ2VyIGJ1ZmZlcnNcbiAgICpcbiAgICogQWZ0ZXIgY2FsbGluZyB0aGlzIG1ldGhvZCwgdGhlIGVuZ2luZSBpbnN0YW5jZSBzaG91bGQgbm90IGJlIHVzZWQuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgZW5naW5lID0gYXdhaXQgUm4uRW5naW5lLmluaXQoeyAuLi4gfSk7XG4gICAqIC8vIC4uLiB1c2UgdGhlIGVuZ2luZSAuLi5cbiAgICogZW5naW5lLmRlc3Ryb3koKTsgLy8gQ2xlYW4gdXAgYWxsIHJlc291cmNlc1xuICAgKiBgYGBcbiAgICovXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGUgZW5naW5lIGFuZCByZWxlYXNlcyBhbGwgYXNzb2NpYXRlZCByZXNvdXJjZXMuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIHBlcmZvcm1zIGEgY29tcHJlaGVuc2l2ZSBjbGVhbnVwIG9mIGFsbCBlbmdpbmUgcmVzb3VyY2VzIGluY2x1ZGluZzpcbiAgICogLSBTdG9wcGluZyB0aGUgcmVuZGVyIGxvb3BcbiAgICogLSBJbnZhbGlkYXRpbmcgYWxsIHNoYWRlciBjYWNoZXMgaW4gbWF0ZXJpYWxzXG4gICAqIC0gRGVsZXRpbmcgYWxsIGVudGl0aWVzIGFuZCB0aGVpciBjb21wb25lbnRzXG4gICAqIC0gRGVzdHJveWluZyBhbGwgdGV4dHVyZXMgKGluY2x1ZGluZyBkdW1teSB0ZXh0dXJlcylcbiAgICogLSBDbGVhcmluZyBtYXRlcmlhbCByZXBvc2l0b3J5IGRhdGFcbiAgICogLSBSZWxlYXNpbmcgR1BVIHJlc291cmNlcyAoV2ViR0wvV2ViR1BVKVxuICAgKiAtIENsZWFyaW5nIG1lbW9yeSBtYW5hZ2VyIGJ1ZmZlcnNcbiAgICpcbiAgICogQWZ0ZXIgY2FsbGluZyB0aGlzIG1ldGhvZCwgdGhlIGVuZ2luZSBpbnN0YW5jZSBzaG91bGQgbm90IGJlIHVzZWQuXG4gICAqL1xuICBwdWJsaWMgZGVzdHJveSgpOiB2b2lkIHtcbiAgICB0aGlzLnN0b3BSZW5kZXJMb29wKCk7XG4gICAgdGhpcy5fX3JlbmRlckxvb3BGdW5jID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19hcmdzID0gW107XG4gICAgdGhpcy5fX2Rlc3Ryb3lSZXNvdXJjZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdGhhdCBwZXJmb3JtcyB0aGUgYWN0dWFsIHJlc291cmNlIGNsZWFudXAuXG4gICAqIENhbGxlZCBhZnRlciB0aGUgcmVuZGVyIGxvb3AgaGFzIGZ1bGx5IHN0b3BwZWQuXG4gICAqL1xuICBwcml2YXRlIF9fZGVzdHJveVJlc291cmNlcygpOiB2b2lkIHtcbiAgICB0aGlzLl9faXNEZXN0cm95ZWQgPSB0cnVlO1xuXG4gICAgLy8gSW52YWxpZGF0ZSBhbGwgc2hhZGVyIGNhY2hlcyBpbiBtYXRlcmlhbHMgYmVmb3JlIGRlbGV0aW5nIGVudGl0aWVzXG4gICAgLy8gVGhpcyBlbnN1cmVzIHNoYWRlcnMgd2lsbCBiZSByZWNvbXBpbGVkIHdpdGggbmV3IFdlYkdMIHJlc291cmNlcyBvbiBuZXh0IGVuZ2luZSBpbml0XG4gICAgdGhpcy5fX21hdGVyaWFsUmVwb3NpdG9yeS5fbWFrZVNoYWRlckludmFsaWRhdGVUb0FsbE1hdGVyaWFscygpO1xuXG4gICAgLy8gRGVsZXRlIGFsbCBlbnRpdGllcyAodGhpcyBhbHNvIGNsZWFucyB1cCBhbGwgY29tcG9uZW50cylcbiAgICBjb25zdCBlbnRpdGllcyA9IHRoaXMuX19lbnRpdHlSZXBvc2l0b3J5Ll9nZXRFbnRpdGllcygpO1xuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIGVudGl0aWVzKSB7XG4gICAgICB0aGlzLl9fZW50aXR5UmVwb3NpdG9yeS5kZWxldGVFbnRpdHkoZW50aXR5LmVudGl0eVVJRCk7XG4gICAgfVxuXG4gICAgLy8gRGVzdHJveSBkdW1teSB0ZXh0dXJlc1xuICAgIGlmIChJcy5leGlzdCh0aGlzLl9fZHVtbXlUZXh0dXJlcykpIHtcbiAgICAgIHRoaXMuX19kdW1teVRleHR1cmVzLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuX19kdW1teVRleHR1cmVzID0gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIC8vIENsZWFyIFdlYkdQVSBjYWNoZSBhbmQgdW5jb25maWd1cmUgY29udGV4dCBpZiB1c2luZyBXZWJHUFVcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSkpIHtcbiAgICAgIHRoaXMuX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuY2xlYXJDYWNoZSgpO1xuICAgICAgLy8gVW5jb25maWd1cmUgdGhlIFdlYkdQVSBjYW52YXMgY29udGV4dCB0byBhbGxvdyBpdCB0byBiZSByZWNvbmZpZ3VyZWQgb24gbmV4dCBpbml0XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBkZXZpY2VXcmFwcGVyID0gdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHcHVEZXZpY2VXcmFwcGVyKCk7XG4gICAgICAgIGlmIChkZXZpY2VXcmFwcGVyKSB7XG4gICAgICAgICAgZGV2aWNlV3JhcHBlci5jb250ZXh0LnVuY29uZmlndXJlKCk7XG4gICAgICAgIH1cbiAgICAgIH0gY2F0Y2ggKF9lKSB7XG4gICAgICAgIC8vIElnbm9yZSBlcnJvcnMgaWYgZGV2aWNlIHdyYXBwZXIgaXMgbm90IGF2YWlsYWJsZVxuICAgICAgfVxuICAgIH1cblxuICAgIC8vIERlc3Ryb3kgbWVtb3J5IG1hbmFnZXIgYW5kIHJlbGVhc2UgYWxsb2NhdGVkIGJ1ZmZlcnNcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX21lbW9yeU1hbmFnZXIpKSB7XG4gICAgICB0aGlzLl9fbWVtb3J5TWFuYWdlci5kZXN0cm95KCk7XG4gICAgICB0aGlzLl9fbWVtb3J5TWFuYWdlciA9IHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICAvLyBPcHRpb25hbCBjb21wb25lbnQgbW9kdWxlcyBjbGVhbiB1cCB0aGVpciBvd24gRW5naW5lLWtleWVkIHN0YXRlLlxuICAgIHRoaXMuX19jbGVhbnVwQ29tcG9uZW50UnVudGltZUhvb2tzKCk7XG5cbiAgICAvLyBDbGVhbiB1cCBzdGF0aWMgcmVzb3VyY2VzIGluIGNvbXBvbmVudHMgdGhhdCB1c2UgRW5naW5lLWtleWVkIG1hcHNcbiAgICBUcmFuc2Zvcm1Db21wb25lbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG4gICAgU2NlbmVHcmFwaENvbXBvbmVudC5fY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcbiAgICBDYW1lcmFDb21wb25lbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG4gICAgTGlnaHRDb21wb25lbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuICAgIF9nZXRQaHlzaWNzQmFja2VuZCgpPy5jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuXG4gICAgLy8gQ2xlYW4gdXAgZ2l6bW8gcmVzb3VyY2VzIHRoYXQgYXJlIG1hbmFnZWQgcGVyLUVuZ2luZVxuICAgIF9jbGVhbnVwR2l6bW9zRm9yRW5naW5lKHRoaXMpO1xuXG4gICAgLy8gQ2xlYW4gdXAgbWF0ZXJpYWwgY29udGVudCBjYWNoZXMgZm9yIHRoaXMgZW5naW5lXG4gICAgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG5cbiAgICAvLyBDbGVhbiB1cCBSZW5kZXJQYXNzSGVscGVyIHNhbXBsZXIgY2FjaGUgZm9yIHRoaXMgZW5naW5lXG4gICAgX2NsZWFudXBSZW5kZXJQYXNzSGVscGVyRm9yRW5naW5lKHRoaXMpO1xuXG4gICAgLy8gQ2xlYW4gdXAgV2ViR0wgc3RhdGUgY2FjaGUgZm9yIHRoaXMgZW5naW5lIChibGVuZCBtb2RlcywgY3VsbCBmYWNlLCBldGMuKVxuICAgIF9jbGVhbnVwV2ViR0xTdGF0ZXNDYWNoZUZvckVuZ2luZSh0aGlzKTtcblxuICAgIHRoaXMuX193ZWJnbEdwdVRpbWVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX3dlYmdsR3B1VGltZXIgPSB1bmRlZmluZWQ7XG5cbiAgICAvLyBDbGVhciBjb21wb25lbnQgbWVtb3J5IHJlZ2lzdHJ5XG4gICAgdGhpcy5fX2NvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5LmRlc3Ryb3koKTtcblxuICAgIC8vIENsZWFyIGV4cHJlc3Npb25zIGFuZCByZW5kZXIgcGFzc2VzIHVzZWQgZm9yIHByb2Nlc3NBdXRvXG4gICAgdGhpcy5fX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0byA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvID0gdW5kZWZpbmVkO1xuXG4gICAgLy8gUmVzZXQgaW50ZXJuYWwgc3RhdGVcbiAgICB0aGlzLl9fcmVuZGVyUGFzc1RpY2tDb3VudCA9IDA7XG4gICAgdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgICB0aGlzLl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICAgIHRoaXMuX19sYXN0UHJpbWl0aXZlQ291bnQgPSAtMTtcblxuICAgIC8vIFJlbW92ZSBmcm9tIHN0YXRpYyBlbmdpbmVzIG1hcCBhbmQgdW5yZWdpc3RlclxuICAgIEVuZ2luZS5fX2VuZ2luZXMuZGVsZXRlKHRoaXMub2JqZWN0VUlEKTtcbiAgICB0aGlzLnVucmVnaXN0ZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdGFydHMgYSByZW5kZXIgbG9vcC5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgXG4gICAqIGVuZ2luZS5zdGFydFJlbmRlckxvb3AoKHRpbWUsIF9teUFyZzEsIF9teUFyZzIpID0+IHtcbiAgICogICBlbmdpbmUucHJvY2VzcyhbZXhwcmVzc2lvbl0pO1xuICAgKiB9LCBteUFyZzEsIG15QXJnMik7XG4gICAqIGBgYFxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyTG9vcEZ1bmMgLSBmdW5jdGlvbiB0byBiZSBjYWxsZWQgaW4gZWFjaCBmcmFtZVxuICAgKiBAcGFyYW0gYXJncyAtIGFyZ3VtZW50cyB5b3Ugd2FudCB0byBiZSBwYXNzZWQgdG8gcmVuZGVyTG9vcEZ1bmNcbiAgICovXG4gIHB1YmxpYyBzdGFydFJlbmRlckxvb3AocmVuZGVyTG9vcEZ1bmM6ICh0aW1lOiBudW1iZXIsIC4uLmFyZ3M6IGFueVtdKSA9PiB2b2lkLCAuLi5hcmdzOiBhbnlbXSkge1xuICAgIHRoaXMuX19yZW5kZXJMb29wRnVuYyA9IHJlbmRlckxvb3BGdW5jO1xuICAgIHRoaXMuX19hcmdzID0gYXJncztcblxuICAgIC8vIENhbmNlbCBhIHN0aWxsIHBlbmRpbmcgZnJhbWUgZmlyc3Qgc28gdGhhdCBjYWxsaW5nIHN0YXJ0UmVuZGVyTG9vcCB0d2ljZVxuICAgIC8vIG5ldmVyIGxlYXZlcyB0d28gbG9vcHMgcnVubmluZyBpbiBwYXJhbGxlbC5cbiAgICBpZiAodGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQgIT09IC0xKSB7XG4gICAgICB0aGlzLnN0b3BSZW5kZXJMb29wKCk7XG4gICAgfVxuXG4gICAgY29uc3QgYW5pbWF0aW9uRnJhbWVPYmplY3QgPSB0aGlzLl9fZ2V0QW5pbWF0aW9uRnJhbWVPYmplY3QoKTtcbiAgICB0aGlzLl9fYW5pbWF0aW9uRnJhbWVPYmplY3QgPSBhbmltYXRpb25GcmFtZU9iamVjdDtcblxuICAgIC8vIENhY2hlIGV2ZXJ5dGhpbmcgdGhlIGhvdCBwYXRoIG5lZWRzIGluIGxvY2FsIHZhcmlhYmxlcy4gUmVzb2x2aW5nIHRoZVxuICAgIC8vIGBXaW5kb3cgfCBYUlNlc3Npb25gIHVuaW9uIGFuZCB0aGUgY2xhc3MgZmllbGRzIG9uIGV2ZXJ5IGZyYW1lIGNvc3RzIG1vcmVcbiAgICAvLyB0aGFuIHRoZSBsb29wIGJvZHkgaXRzZWxmLlxuICAgIGNvbnN0IHJlcXVlc3RBbmltYXRpb25GcmFtZSA9IGFuaW1hdGlvbkZyYW1lT2JqZWN0LnJlcXVlc3RBbmltYXRpb25GcmFtZS5iaW5kKGFuaW1hdGlvbkZyYW1lT2JqZWN0KTtcbiAgICBjb25zdCB3ZWJYUlN5c3RlbSA9IHRoaXMuX193ZWJYUlN5c3RlbTtcbiAgICBjb25zdCB3ZWJBUlN5c3RlbSA9IHRoaXMuX193ZWJBUlN5c3RlbTtcblxuICAgIC8vIFRoZSBleHRyYSBhcmd1bWVudHMgYXJlIGltbXV0YWJsZSBmb3IgdGhlIGxpZmV0aW1lIG9mIHRoZSBsb29wLCBzbyB0aGV5XG4gICAgLy8gYXJlIGNvcGllZCBvbmNlLiBTbG90IDAgaXMgcmVzZXJ2ZWQgZm9yIHRoZSBjdXJyZW50IHRpbWUgYW5kIG92ZXJ3cml0dGVuXG4gICAgLy8gaW4gcGxhY2UsIHdoaWNoIGtlZXBzIHRoZSBwZXItZnJhbWUgcGF0aCBmcmVlIG9mIGFycmF5IGFsbG9jYXRpb25zIGFuZFxuICAgIC8vIHNwcmVhZC9hcHBseSBvdmVyaGVhZCBpbiB0aGUgY29tbW9uIChubyBleHRyYSBhcmdzKSBjYXNlLlxuICAgIGNvbnN0IGhhc0V4dHJhQXJncyA9IGFyZ3MubGVuZ3RoID4gMDtcbiAgICBjb25zdCBjYWxsQXJnczogYW55W10gPSBoYXNFeHRyYUFyZ3MgPyBbMCwgLi4uYXJnc10gOiBbXTtcblxuICAgIGNvbnN0IGludm9rZVJlbmRlckxvb3BGdW5jID0gaGFzRXh0cmFBcmdzXG4gICAgICA/ICh0aW1lOiBudW1iZXIpID0+IHtcbiAgICAgICAgICBjYWxsQXJnc1swXSA9IHRpbWU7XG4gICAgICAgICAgcmVuZGVyTG9vcEZ1bmMuYXBwbHkocmVuZGVyTG9vcEZ1bmMsIGNhbGxBcmdzIGFzIFtudW1iZXIsIC4uLmFueVtdXSk7XG4gICAgICAgIH1cbiAgICAgIDogKHRpbWU6IG51bWJlcikgPT4ge1xuICAgICAgICAgIHJlbmRlckxvb3BGdW5jLmNhbGwocmVuZGVyTG9vcEZ1bmMsIHRpbWUpO1xuICAgICAgICB9O1xuXG4gICAgY29uc3QgX19yZW5kZXJMb29wRnVuYyA9ICgoX3RpbWU6IG51bWJlciwgeHJGcmFtZTogWFJGcmFtZSkgPT4ge1xuICAgICAgaWYgKHdlYlhSU3lzdGVtPy5pc1JlYWR5Rm9yV2ViWFIpIHtcbiAgICAgICAgd2ViWFJTeXN0ZW0uX3ByZVJlbmRlcihfdGltZSwgeHJGcmFtZSk7XG4gICAgICAgIGludm9rZVJlbmRlckxvb3BGdW5jKF90aW1lKTtcbiAgICAgICAgd2ViWFJTeXN0ZW0uX3Bvc3RSZW5kZXIoKTtcbiAgICAgIH0gZWxzZSBpZiAod2ViQVJTeXN0ZW0/LmlzUmVhZHlGb3JXZWJBUikge1xuICAgICAgICB3ZWJBUlN5c3RlbS5fcHJlUmVuZGVyKF90aW1lLCB4ckZyYW1lKTtcbiAgICAgICAgaW52b2tlUmVuZGVyTG9vcEZ1bmMoX3RpbWUpO1xuICAgICAgICB3ZWJBUlN5c3RlbS5fcG9zdFJlbmRlcigpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgaW52b2tlUmVuZGVyTG9vcEZ1bmMoX3RpbWUpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoX19yZW5kZXJMb29wRnVuYyk7XG4gICAgfSkgYXMgRnJhbWVSZXF1ZXN0Q2FsbGJhY2s7XG5cbiAgICB0aGlzLl9fYW5pbWF0aW9uRnJhbWVJZCA9IHJlcXVlc3RBbmltYXRpb25GcmFtZShfX3JlbmRlckxvb3BGdW5jKTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRBbmltYXRpb25GcmFtZU9iamVjdCgpOiBXaW5kb3cgfCBYUlNlc3Npb24ge1xuICAgIGxldCBhbmltYXRpb25GcmFtZU9iamVjdDogV2luZG93IHwgWFJTZXNzaW9uIHwgdW5kZWZpbmVkID0gd2luZG93O1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICAgIGNvbnN0IHdlYkFSU3lzdGVtID0gdGhpcy5fX3dlYkFSU3lzdGVtO1xuICAgIGlmICh3ZWJYUlN5c3RlbT8ucmVxdWVzdGVkVG9FbnRlcldlYlhSKSB7XG4gICAgICBhbmltYXRpb25GcmFtZU9iamVjdCA9IHdlYlhSU3lzdGVtLnhyU2Vzc2lvbjtcbiAgICB9IGVsc2UgaWYgKHdlYkFSU3lzdGVtPy5yZXF1ZXN0ZWRUb0VudGVyV2ViQVIpIHtcbiAgICAgIGFuaW1hdGlvbkZyYW1lT2JqZWN0ID0gd2ViQVJTeXN0ZW0uYXJTZXNzaW9uO1xuICAgIH1cbiAgICBpZiAoSXMubm90LmV4aXN0KGFuaW1hdGlvbkZyYW1lT2JqZWN0KSkge1xuICAgICAgcmV0dXJuIHdpbmRvdztcbiAgICB9XG4gICAgcmV0dXJuIGFuaW1hdGlvbkZyYW1lT2JqZWN0O1xuICB9XG5cbiAgLyoqXG4gICAqIFN0b3BzIGEgZXhpc3RpbmcgcmVuZGVyIGxvb3AuXG4gICAqL1xuICBwdWJsaWMgc3RvcFJlbmRlckxvb3AoKSB7XG4gICAgLy8gQ2FuY2VsIG9uIHRoZSBzYW1lIG9iamVjdCB0aGF0IHdhcyB1c2VkIHRvIHJlcXVlc3QgdGhlIGZyYW1lLiBBc2tpbmdcbiAgICAvLyBfX2dldEFuaW1hdGlvbkZyYW1lT2JqZWN0KCkgYWdhaW4gY291bGQgcmV0dXJuIGEgZGlmZmVyZW50IG9iamVjdCAoZS5nLlxuICAgIC8vIHdoZW4gYW4gWFIgc2Vzc2lvbiBoYXMganVzdCBlbmRlZCkgYW5kIHRoZSBvbGQgbG9vcCB3b3VsZCBrZWVwIHJ1bm5pbmcuXG4gICAgY29uc3QgYW5pbWF0aW9uRnJhbWVPYmplY3QgPSB0aGlzLl9fYW5pbWF0aW9uRnJhbWVPYmplY3QgPz8gdGhpcy5fX2dldEFuaW1hdGlvbkZyYW1lT2JqZWN0KCk7XG4gICAgaWYgKHRoaXMuX19hbmltYXRpb25GcmFtZUlkICE9PSAtMSkge1xuICAgICAgYW5pbWF0aW9uRnJhbWVPYmplY3QuY2FuY2VsQW5pbWF0aW9uRnJhbWUodGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQpO1xuICAgIH1cbiAgICB0aGlzLl9fYW5pbWF0aW9uRnJhbWVJZCA9IC0xO1xuICAgIHRoaXMuX19hbmltYXRpb25GcmFtZU9iamVjdCA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXN0YXJ0IGEgcmVuZGVyIGxvb3AuXG4gICAqL1xuICBwdWJsaWMgcmVzdGFydFJlbmRlckxvb3AoKSB7XG4gICAgaWYgKHRoaXMuX19yZW5kZXJMb29wRnVuYyAhPSBudWxsKSB7XG4gICAgICB0aGlzLnN0YXJ0UmVuZGVyTG9vcCh0aGlzLl9fcmVuZGVyTG9vcEZ1bmMsIC4uLnRoaXMuX19hcmdzKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQSBTaW1wbGUgdmVyc2lvbiBvZiBwcm9jZXNzIG1ldGhvZFxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBObyBuZWVkIHRvIGNyZWF0ZSBleHByZXNzaW9ucyBhbmQgcmVuZGVyUGFzc2VzIGFuZCB0byByZWdpc3RlciBlbnRpdGllcywgZXRjLi4uXG4gICAqIEl0J3Mgc3VpdGFibGUgZm9yIHNpbXBsZSB1c2UgY2FzZXMgbGlrZSBzYW1wbGUgYXBwcy5cbiAgICpcbiAgICogQHBhcmFtIGNsZWFyQ29sb3IgLSBjb2xvciB0byBjbGVhciB0aGUgY2FudmFzXG4gICAqL1xuICBwdWJsaWMgcHJvY2Vzc0F1dG8oY2xlYXJDb2xvciA9IFZlY3RvcjQuZnJvbUNvcHk0KDAsIDAsIDAsIDEpKSB7XG4gICAgaWYgKElzLm5vdC5leGlzdCh0aGlzLl9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvKSkge1xuICAgICAgY29uc3QgZXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgICBjb25zdCByZW5kZXJQYXNzSW5pdCA9IG5ldyBSZW5kZXJQYXNzKHRoaXMpO1xuICAgICAgcmVuZGVyUGFzc0luaXQudG9DbGVhckNvbG9yQnVmZmVyID0gdHJ1ZTtcbiAgICAgIHJlbmRlclBhc3NJbml0LnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IHRydWU7XG4gICAgICByZW5kZXJQYXNzSW5pdC5jbGVhckNvbG9yID0gY2xlYXJDb2xvcjtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NNYWluID0gbmV3IFJlbmRlclBhc3ModGhpcyk7XG4gICAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc0luaXQsIHJlbmRlclBhc3NNYWluXSk7XG4gICAgICB0aGlzLl9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvID0gZXhwcmVzc2lvbjtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRm9yUHJvY2Vzc0F1dG8gPSByZW5kZXJQYXNzTWFpbjtcbiAgICB9XG4gICAgdGhpcy5fX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0byEuY2xlYXJFbnRpdGllcygpO1xuICAgIGNvbnN0IGVudGl0aWVzID0gdGhpcy5fX2VudGl0eVJlcG9zaXRvcnkuX2dldEVudGl0aWVzKCk7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0byEuYWRkRW50aXRpZXMoZW50aXRpZXMgYXMgdW5rbm93biBhcyBJU2NlbmVHcmFwaEVudGl0eVtdKTtcbiAgICB0aGlzLnByb2Nlc3MoW3RoaXMuX19leHByZXNzaW9uRm9yUHJvY2Vzc0F1dG9dKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBIHByb2Nlc3MgbWV0aG9kIHRvIHJlbmRlciBhIHNjZW5lXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFlvdSBuZWVkIHRvIGNhbGwgdGhpcyBtZXRob2QgZm9yIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHBhcmFtIGZyYW1lL2V4cHJlc3Npb24gLSBhIGZyYW1lL2V4cHJlc3Npb24gb2JqZWN0XG4gICAqL1xuICBwdWJsaWMgcHJvY2VzcyhmcmFtZTogRnJhbWUpOiB2b2lkO1xuICBwdWJsaWMgcHJvY2VzcyhleHByZXNzaW9uczogRXhwcmVzc2lvbltdKTogdm9pZDtcbiAgcHVibGljIHByb2Nlc3ModmFsdWU6IGFueSkge1xuICAgIGNvbnN0IGdwdVRpbWVyRW5hYmxlZCA9IHRoaXMuX19ncHVUaW1lckVuYWJsZWQ7XG4gICAgaWYgKGdwdVRpbWVyRW5hYmxlZCkge1xuICAgICAgdGhpcy5fX2JlZ2luR3B1VGltZXIoKTtcbiAgICB9XG4gICAgVGltZS5fcHJvY2Vzc0JlZ2luKHRoaXMpO1xuICAgIHRoaXMuX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzQmVnaW5GcmFtZSgpO1xuICAgIGlmICghdGhpcy5fX2lzTGlnaHRDbHVzdGVyU3lzdGVtTG9hZGVkICYmIExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMpID4gMCkge1xuICAgICAgdGhpcy5fcmVxdWVzdExpZ2h0Q2x1c3RlclN5c3RlbSgpO1xuICAgIH1cbiAgICBsZXQgZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSA9IHZhbHVlO1xuICAgIGlmICh2YWx1ZSBpbnN0YW5jZW9mIEZyYW1lKSB7XG4gICAgICBleHByZXNzaW9ucyA9IHZhbHVlLmV4cHJlc3Npb25zO1xuICAgIH1cblxuICAgIGlmIChDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzKSA9PT0gQ29tcG9uZW50LkludmFsaWRPYmplY3RVSUQpIHtcbiAgICAgIEVuZ2luZS5jcmVhdGVDYW1lcmEodGhpcyk7XG4gICAgfVxuXG4gICAgY29uc3QgdGltZSA9IHRoaXMuX19nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRWYWx1ZSgndGltZScsIDApIGFzIFNjYWxhcjtcbiAgICB0aW1lLl92WzBdID0gVGltZS50aW1lRnJvbVN5c3RlbVN0YXJ0O1xuXG4gICAgaWYgKHRoaXMucHJvY2Vzc0FwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR1BVKSB7XG4gICAgICB0aGlzLl9wcm9jZXNzV2ViR1BVKGV4cHJlc3Npb25zKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fcHJvY2Vzc1dlYkdMKGV4cHJlc3Npb25zKTtcbiAgICB9XG5cbiAgICBUaW1lLl9wcm9jZXNzRW5kKCk7XG4gICAgaWYgKGdwdVRpbWVyRW5hYmxlZCkge1xuICAgICAgdGhpcy5fX2VuZEdwdVRpbWVyKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIEdQVSB0aW1lIG9mIGVhY2ggcHJvY2VzcygpIGNhbGwgaXMgbWVhc3VyZWQuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIERpc2FibGVkIGJ5IGRlZmF1bHQuIE1lYXN1cmluZyB1c2VzIEdQVSB0aW1lciBxdWVyaWVzIChFWFRfZGlzam9pbnRfdGltZXJfcXVlcnlfd2ViZ2wyIGluIFdlYkdMMiwgdGhlXG4gICAqIGB0aW1lc3RhbXAtcXVlcnlgIGZlYXR1cmUgaW4gV2ViR1BVKSwgd2hpY2ggYWRkIGEgc21hbGwgb3ZlcmhlYWQuIFNlZSB7QGxpbmsgZ3B1VGltZU1pbGxpc2Vjb25kc30uXG4gICAqL1xuICBwdWJsaWMgZ2V0IGdwdVRpbWVyRW5hYmxlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2dwdVRpbWVyRW5hYmxlZDtcbiAgfVxuXG4gIHB1YmxpYyBzZXQgZ3B1VGltZXJFbmFibGVkKGZsYWc6IGJvb2xlYW4pIHtcbiAgICB0aGlzLl9fZ3B1VGltZXJFbmFibGVkID0gZmxhZztcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBHUFUgdGltZSBjYW4gYmUgbWVhc3VyZWQgaW4gdGhpcyBlbnZpcm9ubWVudC5cbiAgICogQnJvd3NlcnMgbWF5IG5vdCBleHBvc2UgR1BVIHRpbWVyIHF1ZXJpZXMgKGUuZy4gZm9yIHByaXZhY3kgcmVhc29ucyBvciBvbiBzb21lIHBsYXRmb3JtcykuXG4gICAqL1xuICBwdWJsaWMgZ2V0IGlzR3B1VGltZXJTdXBwb3J0ZWQoKTogYm9vbGVhbiB7XG4gICAgaWYgKHRoaXMuX19wcm9jZXNzQXBwcm9hY2ggPT09IFByb2Nlc3NBcHByb2FjaC5XZWJHUFUpIHtcbiAgICAgIHJldHVybiB0aGlzLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fZ2V0R3B1VGltZXIoKS5pc1N1cHBvcnRlZDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19nZXRXZWJHTEdwdVRpbWVyKCk/LmlzU3VwcG9ydGVkID8/IGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBHUFUgdGltZSBzcGVudCBvbiB0aGUgbGF0ZXN0IG1lYXN1cmVkIHByb2Nlc3MoKSBjYWxsLCBpbiBtaWxsaXNlY29uZHMuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFVuZGVmaW5lZCB1bnRpbCBhIHJlc3VsdCBpcyBhdmFpbGFibGUsIG9yIHdoZW4ge0BsaW5rIGdwdVRpbWVyRW5hYmxlZH0gaXMgZmFsc2Ugb3IgdGhlIGVudmlyb25tZW50IGRvZXNcbiAgICogbm90IHN1cHBvcnQgR1BVIHRpbWVyIHF1ZXJpZXMuIEdQVSByZXN1bHRzIGFycml2ZSBhc3luY2hyb25vdXNseSwgc28gdGhlIHZhbHVlIGxhZ3MgYmVoaW5kIGJ5IGEgZmV3XG4gICAqIGZyYW1lcy4gSW4gV2ViR1BVIGl0IGlzIHRoZSBzdW0gb2YgdGhlIGR1cmF0aW9ucyBvZiB0aGUgcmVuZGVyIHBhc3NlcyBhbmQgdGhlIGNvbXB1dGUgcGFzc2VzIChzdWNoIGFzXG4gICAqIHRoZSBsaWdodCBjbHVzdGVyIGJ1aWxkKTsgaW4gV2ViR0wyIGl0IGlzIHRoZSB0aW1lIHRoZSBHUFUgc3BlbnQgb24gYWxsIHRoZSBjb21tYW5kcyBpc3N1ZWQgZHVyaW5nXG4gICAqIHByb2Nlc3MoKS5cbiAgICovXG4gIHB1YmxpYyBnZXQgZ3B1VGltZU1pbGxpc2Vjb25kcygpOiBudW1iZXIgfCB1bmRlZmluZWQge1xuICAgIGlmICghdGhpcy5fX2dwdVRpbWVyRW5hYmxlZCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19wcm9jZXNzQXBwcm9hY2ggPT09IFByb2Nlc3NBcHByb2FjaC5XZWJHUFUpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Py5fZ2V0R3B1VGltZXIoKS5sYXN0R3B1VGltZU1pbGxpc2Vjb25kcztcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX193ZWJnbEdwdVRpbWVyPy5sYXN0R3B1VGltZU1pbGxpc2Vjb25kcztcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgR1BVIHRpbWUgb2YgZWFjaCBwYXNzIG9mIHRoZSBsYXRlc3QgbWVhc3VyZWQgcHJvY2VzcygpIGNhbGwsIGluIG1pbGxpc2Vjb25kcywga2V5ZWQgYnkgdGhlIHBhc3MgbGFiZWwuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFdlYkdQVSBvbmx5LiBVbmRlZmluZWQgdW50aWwgYSBjb21wbGV0ZSByZXN1bHQgaXMgYXZhaWxhYmxlLCB3aGVuIHtAbGluayBncHVUaW1lckVuYWJsZWR9IGlzIGZhbHNlLCBvclxuICAgKiB3aGVuIHRoZSBHUFUgdGltZXIgaXMgbm90IHN1cHBvcnRlZC4gVGhlIGxhYmVscyBhcmUgdGhlIGxhYmVscyBvZiB0aGUgR1BVIHBhc3NlczogdGhlIHVuaXF1ZSBuYW1lcyBvZiB0aGVcbiAgICogcmVuZGVyIHBhc3NlcywgYERlcHRoUHJlcGFzc2AsIGBMaWdodENsdXN0ZXJCdWlsZGAsIGFuZCBzbyBvbi4gUGFzc2VzIHdpdGggdGhlIHNhbWUgbGFiZWwgYXJlIHN1bW1lZC5cbiAgICogTGlrZSB7QGxpbmsgZ3B1VGltZU1pbGxpc2Vjb25kc30sIHRoZSB2YWx1ZSBsYWdzIGJlaGluZCBieSBhIGZldyBmcmFtZXMuXG4gICAqL1xuICBwdWJsaWMgZ2V0IGdwdVBhc3NUaW1lc01pbGxpc2Vjb25kcygpOiBSZWFkb25seU1hcDxzdHJpbmcsIG51bWJlcj4gfCB1bmRlZmluZWQge1xuICAgIGlmICghdGhpcy5fX2dwdVRpbWVyRW5hYmxlZCB8fCB0aGlzLl9fcHJvY2Vzc0FwcHJvYWNoICE9PSBQcm9jZXNzQXBwcm9hY2guV2ViR1BVKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeT8uX2dldEdwdVRpbWVyKCkubGFzdFBhc3NHcHVUaW1lc01pbGxpc2Vjb25kcztcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRXZWJHTEdwdVRpbWVyKCk6IFdlYkdMR3B1VGltZXIgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9fd2ViZ2xHcHVUaW1lciA9PSBudWxsKSB7XG4gICAgICBjb25zdCBnbHcgPSB0aGlzLl9fd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk/LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgICAgaWYgKGdsdyA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICB0aGlzLl9fd2ViZ2xHcHVUaW1lciA9IG5ldyBXZWJHTEdwdVRpbWVyKGdsdy5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd2ViZ2xHcHVUaW1lcjtcbiAgfVxuXG4gIHByaXZhdGUgX19iZWdpbkdwdVRpbWVyKCkge1xuICAgIGlmICh0aGlzLl9fcHJvY2Vzc0FwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR1BVKSB7XG4gICAgICB0aGlzLl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Py5fZ2V0R3B1VGltZXIoKS5iZWdpbkZyYW1lKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX19nZXRXZWJHTEdwdVRpbWVyKCk/LmJlZ2luKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2VuZEdwdVRpbWVyKCkge1xuICAgIGlmICh0aGlzLl9fcHJvY2Vzc0FwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR1BVKSB7XG4gICAgICB0aGlzLl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Py5fZ2V0R3B1VGltZXIoKS5lbmRGcmFtZSgpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLl9fd2ViZ2xHcHVUaW1lcj8uZW5kKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX3Byb2Nlc3NSZW5kZXJQYXNzV2ViR1BVKHtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnksXG4gICAgcmVuZGVyUGFzcyxcbiAgICByZW5kZXJQYXNzVGlja0NvdW50LFxuICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgZGlzcGxheUlkeCxcbiAgICBoYXNBbnlFZmZla3NlZXJDb21wb25lbnRzLFxuICAgIGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icyxcbiAgfToge1xuICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTogV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3M7XG4gICAgcmVuZGVyUGFzc1RpY2tDb3VudDogbnVtYmVyO1xuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdO1xuICAgIGRpc3BsYXlJZHg6IG51bWJlcjtcbiAgICBoYXNBbnlFZmZla3NlZXJDb21wb25lbnRzOiBib29sZWFuO1xuICAgIGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icz86IERlZmVycmVkRWZmZWtzZWVyV2ViR1BVUmVuZGVySm9iW107XG4gIH0pOiBib29sZWFuIHtcbiAgICAvLyBSdW4gcHJlLXJlbmRlciBob29rIHBlci1leWUgKGVuc3VyZXMgcGVyLXZpZXcgZnJhbWVidWZmZXIgYWRqdXN0bWVudHMpXG4gICAgcmVuZGVyUGFzcy5kb1ByZVJlbmRlcigpO1xuXG4gICAgLy8gU2Nhbm5pbmcgZXZlcnkgZW50aXR5IGZvciBhbiBFZmZla3NlZXJDb21wb25lbnQgY29zdHMgYSBjb21wb25lbnQgbG9va3VwXG4gICAgLy8gcGVyIGVudGl0eSBwbHVzIHR3byBhcnJheSBhbGxvY2F0aW9ucyBwZXIgcmVuZGVyIHBhc3MgKGFuZCBwZXIgZXllKS4gT25seVxuICAgIC8vIGRvIGl0IHdoZW4gdGhpcyBwYXNzIGFjdHVhbGx5IHJlbmRlcnMgRWZmZWtzZWVyIGVmZmVjdHMgYW5kIGF0IGxlYXN0IG9uZVxuICAgIC8vIEVmZmVrc2VlckNvbXBvbmVudCBleGlzdHMgaW4gdGhlIGVuZ2luZS5cbiAgICBsZXQgZWZmZWtzZWVyQ29tcG9uZW50czogRWZmZWtzZWVyQ29tcG9uZW50W10gfCB1bmRlZmluZWQ7XG4gICAgaWYgKGhhc0FueUVmZmVrc2VlckNvbXBvbmVudHMgJiYgcmVuZGVyUGFzcy50b1JlbmRlckVmZmVrc2VlckVmZmVjdHMpIHtcbiAgICAgIGVmZmVrc2VlckNvbXBvbmVudHMgPSBbXTtcbiAgICAgIGNvbnN0IGVudGl0aWVzID0gcmVuZGVyUGFzcy5lbnRpdGllcztcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZW50aXRpZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgZWZmZWtzZWVyQ29tcG9uZW50ID0gZW50aXRpZXNbaV0udHJ5VG9HZXRFZmZla3NlZXIoKTtcbiAgICAgICAgaWYgKGVmZmVrc2VlckNvbXBvbmVudCAhPSBudWxsKSB7XG4gICAgICAgICAgZWZmZWtzZWVyQ29tcG9uZW50cy5wdXNoKGVmZmVrc2VlckNvbXBvbmVudCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChlZmZla3NlZXJDb21wb25lbnRzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICBlZmZla3NlZXJDb21wb25lbnRzID0gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCBoYXNFZmZla3NlZXJFZmZlY3RzID0gZWZmZWtzZWVyQ29tcG9uZW50cyAhPSBudWxsO1xuICAgIGNvbnN0IGVmZmVrc2VlclJlbmRlclBhc3NPcHRpb25zID0gaGFzRWZmZWtzZWVyRWZmZWN0c1xuICAgICAgPyB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0RWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnModGhpcywgcmVuZGVyUGFzcywgZGlzcGxheUlkeClcbiAgICAgIDogdW5kZWZpbmVkO1xuICAgIGNvbnN0IHNob3VsZFJlbmRlckVmZmVrc2VlckVmZmVjdHMgPSByZW5kZXJQYXNzLnRvUmVuZGVyRWZmZWtzZWVyRWZmZWN0cyAmJiBoYXNFZmZla3NlZXJFZmZlY3RzO1xuICAgIGNvbnN0IHNob3VsZERlZmVyRWZmZWtzZWVyRWZmZWN0cyA9XG4gICAgICBzaG91bGRSZW5kZXJFZmZla3NlZXJFZmZlY3RzICYmIHJlbmRlclBhc3MuZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyKCkgIT0gbnVsbCAmJiBkZWZlcnJlZEVmZmVrc2VlclJlbmRlckpvYnMgIT0gbnVsbDtcbiAgICBpZiAoc2hvdWxkUmVuZGVyRWZmZWtzZWVyRWZmZWN0cyAmJiBlZmZla3NlZXJSZW5kZXJQYXNzT3B0aW9ucyAhPSBudWxsKSB7XG4gICAgICBmb3IgKGNvbnN0IGVmZmVrc2VlckNvbXBvbmVudCBvZiBlZmZla3NlZXJDb21wb25lbnRzISkge1xuICAgICAgICBlZmZla3NlZXJDb21wb25lbnQucHJlcGFyZVdlYkdQVVJlbmRlcmluZyhlZmZla3NlZXJSZW5kZXJQYXNzT3B0aW9ucyk7XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChzaG91bGREZWZlckVmZmVrc2VlckVmZmVjdHMpIHtcbiAgICAgIGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icyEucHVzaCh7XG4gICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgIGRpc3BsYXlJZHgsXG4gICAgICAgIHJlbmRlclBhc3NPcHRpb25zOiBlZmZla3NlZXJSZW5kZXJQYXNzT3B0aW9ucyxcbiAgICAgICAgZWZmZWtzZWVyQ29tcG9uZW50czogZWZmZWtzZWVyQ29tcG9uZW50cyEsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICAvLyBjbGVhciBGcmFtZWJ1ZmZlclxuICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5jbGVhckZyYW1lQnVmZmVyKHRoaXMsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuXG4gICAgdGhpcy5fX3JlbmRlck1lc2hlc1dlYkdQVSh7XG4gICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnksXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICBkaXNwbGF5SWR4LFxuICAgICAgc2hvdWxkS2VlcFJlbmRlclBhc3NGb3JFZmZla3NlZXI6IHNob3VsZFJlbmRlckVmZmVrc2VlckVmZmVjdHMgJiYgIXNob3VsZERlZmVyRWZmZWtzZWVyRWZmZWN0cyxcbiAgICB9KTtcblxuICAgIGlmIChzaG91bGRSZW5kZXJFZmZla3NlZXJFZmZlY3RzICYmICFzaG91bGREZWZlckVmZmVrc2VlckVmZmVjdHMpIHtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NFbmNvZGVyID0gd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmdldE9yQ3JlYXRlUmVuZGVyUGFzc0VuY29kZXJGb3JFZmZla3NlZXJFeHRlcm5hbFJlbmRlcmluZyhcbiAgICAgICAgdGhpcyxcbiAgICAgICAgcmVuZGVyUGFzcyxcbiAgICAgICAgZGlzcGxheUlkeFxuICAgICAgKTtcblxuICAgICAgaWYgKHJlbmRlclBhc3NFbmNvZGVyICE9IG51bGwpIHtcbiAgICAgICAgZm9yIChjb25zdCBlZmZla3NlZXJDb21wb25lbnQgb2YgZWZmZWtzZWVyQ29tcG9uZW50cyEpIHtcbiAgICAgICAgICBlZmZla3NlZXJDb21wb25lbnQuJHJlbmRlcldlYkdQVShyZW5kZXJQYXNzRW5jb2RlciwgZWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMsIGRpc3BsYXlJZHgpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZW5kUmVuZGVyUGFzc0VuY29kZXJGb3JFeHRlcm5hbFJlbmRlcmluZygpO1xuICAgIH1cblxuICAgIHJlbmRlclBhc3MuX2NvcHlSZXNvbHZlMVRvUmVzb2x2ZTJXZWJHcHUoKTtcbiAgICByZW5kZXJQYXNzLmRvUG9zdFJlbmRlcigpO1xuXG4gICAgcmV0dXJuIHNob3VsZFJlbmRlckVmZmVrc2VlckVmZmVjdHM7XG4gIH1cblxuICBwcml2YXRlIF9fcmVuZGVyRGVmZXJyZWRFZmZla3NlZXJFZmZlY3RzQWZ0ZXJSZXNvbHZlV2ViR1BVKHtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnksXG4gICAgY3VycmVudFJlbmRlclBhc3MsXG4gICAgZGVmZXJyZWRFZmZla3NlZXJSZW5kZXJKb2JzLFxuICAgIGRpc3BsYXlJZHgsXG4gIH06IHtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk6IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjdXJyZW50UmVuZGVyUGFzczogUmVuZGVyUGFzcztcbiAgICBkZWZlcnJlZEVmZmVrc2VlclJlbmRlckpvYnM6IERlZmVycmVkRWZmZWtzZWVyV2ViR1BVUmVuZGVySm9iW107XG4gICAgZGlzcGxheUlkeDogbnVtYmVyO1xuICB9KSB7XG4gICAgaWYgKGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icy5sZW5ndGggPT09IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBjdXJyZW50UmVzb2x2ZUZyYW1lYnVmZmVyID0gY3VycmVudFJlbmRlclBhc3MuZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyKCk7XG4gICAgaWYgKGN1cnJlbnRSZXNvbHZlRnJhbWVidWZmZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGZvciAoY29uc3Qgam9iIG9mIGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icykge1xuICAgICAgaWYgKGpvYi5kaXNwbGF5SWR4ICE9PSBkaXNwbGF5SWR4IHx8IGpvYi5yZW5kZXJQYXNzLmdldFJlc29sdmVGcmFtZWJ1ZmZlcigpICE9PSBjdXJyZW50UmVzb2x2ZUZyYW1lYnVmZmVyKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBjb25zdCByZW5kZXJQYXNzRW5jb2RlciA9IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5nZXRPckNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyRXh0ZXJuYWxSZW5kZXJpbmcoXG4gICAgICAgIHRoaXMsXG4gICAgICAgIGpvYi5yZW5kZXJQYXNzLFxuICAgICAgICBkaXNwbGF5SWR4XG4gICAgICApO1xuXG4gICAgICBpZiAocmVuZGVyUGFzc0VuY29kZXIgIT0gbnVsbCkge1xuICAgICAgICBmb3IgKGNvbnN0IGVmZmVrc2VlckNvbXBvbmVudCBvZiBqb2IuZWZmZWtzZWVyQ29tcG9uZW50cykge1xuICAgICAgICAgIGVmZmVrc2VlckNvbXBvbmVudC4kcmVuZGVyV2ViR1BVKHJlbmRlclBhc3NFbmNvZGVyLCBqb2IucmVuZGVyUGFzc09wdGlvbnMsIGRpc3BsYXlJZHgpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZW5kUmVuZGVyUGFzc0VuY29kZXJGb3JFeHRlcm5hbFJlbmRlcmluZygpO1xuICAgICAgam9iLnJlbmRlclBhc3MuX2NvcHlSZXNvbHZlMVRvUmVzb2x2ZTJXZWJHcHUoKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fcmVuZGVyTWVzaGVzV2ViR1BVKHtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnksXG4gICAgcmVuZGVyUGFzcyxcbiAgICByZW5kZXJQYXNzVGlja0NvdW50LFxuICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgZGlzcGxheUlkeCxcbiAgICBzaG91bGRLZWVwUmVuZGVyUGFzc0ZvckVmZmVrc2VlcixcbiAgfToge1xuICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTogV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3M7XG4gICAgcmVuZGVyUGFzc1RpY2tDb3VudDogbnVtYmVyO1xuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdO1xuICAgIGRpc3BsYXlJZHg6IG51bWJlcjtcbiAgICBzaG91bGRLZWVwUmVuZGVyUGFzc0ZvckVmZmVrc2VlcjogYm9vbGVhbjtcbiAgfSk6IEdQVVJlbmRlclBhc3NFbmNvZGVyIHwgdW5kZWZpbmVkIHtcbiAgICBsZXQgcmVuZGVyUGFzc0VuY29kZXJGb3JFZmZla3NlZXI6IEdQVVJlbmRlclBhc3NFbmNvZGVyIHwgdW5kZWZpbmVkO1xuICAgIGxldCBkb1JlbmRlciA9IHJlbmRlclBhc3MuX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlO1xuICAgIGlmIChkb1JlbmRlcikge1xuICAgICAgaWYgKHNob3VsZEtlZXBSZW5kZXJQYXNzRm9yRWZmZWtzZWVyKSB7XG4gICAgICAgIHJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyID0gd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LnJlbmRlcldpdGhSZW5kZXJCdW5kbGVBbmRLZWVwUmVuZGVyUGFzcyhcbiAgICAgICAgICB0aGlzLFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgZGlzcGxheUlkeFxuICAgICAgICApO1xuICAgICAgICBkb1JlbmRlciA9IHJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyID09IG51bGw7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBkb1JlbmRlciA9ICF3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkucmVuZGVyV2l0aFJlbmRlckJ1bmRsZSh0aGlzLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19lbmdpbmVTdGF0ZS53ZWJncHVSZW5kZXJCdW5kbGVNb2RlIHx8PSBkb1JlbmRlcjtcbiAgICB9XG5cbiAgICBpZiAoIWRvUmVuZGVyKSB7XG4gICAgICByZXR1cm4gcmVuZGVyUGFzc0VuY29kZXJGb3JFZmZla3NlZXI7XG4gICAgfVxuXG4gICAgLy8gVGhlIHJlbmRlciBidW5kbGUgY291bGQgbm90IGJlIHJldXNlZCAoZmlyc3QgZnJhbWUsIGNhY2hlIGludmFsaWRhdGlvbixcbiAgICAvLyBvciBjaGFuZ2VkIHNvcnQgb3JkZXIpLCBzbyByZWNvcmQgZnJlc2ggY29tbWFuZHMuIENyZWF0aW5nIHRoZSBidW5kbGVcbiAgICAvLyBlbmNvZGVyIG9ubHkgaGVyZSBhdm9pZHMgZGVzY3JpcHRvciBjb21wdXRhdGlvbiBhbmQgR1BVIGVuY29kZXJcbiAgICAvLyBhbGxvY2F0aW9uIG9uIGV2ZXJ5IGZyYW1lIHdoZXJlIGEgY2FjaGVkIGJ1bmRsZSBpcyBleGVjdXRlZC5cbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlUmVuZGVyQnVuZGxlRW5jb2Rlcih0aGlzLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcblxuICAgIGNvbnN0IHJlbmRlcmVkU29tZXRoaW5nID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50LmNvbW1vbl8kcmVuZGVyKHtcbiAgICAgIHJlbmRlclBhc3M6IHJlbmRlclBhc3MsXG4gICAgICByZW5kZXJQYXNzVGlja0NvdW50LFxuICAgICAgcHJpbWl0aXZlVWlkcyxcbiAgICAgIGRpc3BsYXlJZHgsXG4gICAgICBlbmdpbmU6IHRoaXMsXG4gICAgfSk7XG4gICAgcmVuZGVyUGFzcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSByZW5kZXJlZFNvbWV0aGluZztcbiAgICBpZiAoIXJlbmRlcmVkU29tZXRoaW5nKSB7XG4gICAgICByZXR1cm4gcmVuZGVyUGFzc0VuY29kZXJGb3JFZmZla3NlZXI7XG4gICAgfVxuXG4gICAgaWYgKHNob3VsZEtlZXBSZW5kZXJQYXNzRm9yRWZmZWtzZWVyKSB7XG4gICAgICByZXR1cm4gd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmZpbmlzaFJlbmRlckJ1bmRsZUVuY29kZXJBbmRLZWVwUmVuZGVyUGFzcyh0aGlzLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgICB9XG5cbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZmluaXNoUmVuZGVyQnVuZGxlRW5jb2Rlcih0aGlzLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgcHJpdmF0ZSBfcHJvY2Vzc1dlYkdQVShleHByZXNzaW9uczogRXhwcmVzc2lvbltdKSB7XG4gICAgY29uc3QgY29tcG9uZW50VGlkcyA9IHRoaXMuX19jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudFRJRHMoKTtcbiAgICBjb25zdCB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IHRoaXMuX193ZWJYUlN5c3RlbTtcbiAgICBmb3IgKGNvbnN0IHN0YWdlIG9mIENvbXBvbmVudC5fcHJvY2Vzc1N0YWdlcykge1xuICAgICAgaWYgKHN0YWdlID09PSBQcm9jZXNzU3RhZ2UuUmVuZGVyKSB7XG4gICAgICAgIC8vIFRoZSBsaWdodCBsaXN0cyBtdXN0IGJlIHdyaXR0ZW4gYmVmb3JlIHRoZSBzdHJhdGVneSB1cGxvYWRzIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBpbiBwcmVyZW5kZXIuXG4gICAgICAgIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW0udXBkYXRlKGV4cHJlc3Npb25zKTtcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50LmNvbW1vbl8kcHJlcmVuZGVyKHRoaXMpO1xuICAgICAgICBjb25zdCBpc1dlYlhSTW9kZSA9IHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSA/PyBmYWxzZTtcbiAgICAgICAgY29uc3QgaXNNdWx0aVZpZXcgPSB3ZWJ4clN5c3RlbT8uaXNNdWx0aVZpZXcoKSA/PyBmYWxzZTtcbiAgICAgICAgY29uc3QgeHJQb3NlID0gdGhpcy5fX2VuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVTtcbiAgICAgICAgY29uc3QgZGlzcGxheUNvdW50ID0gaXNXZWJYUk1vZGUgJiYgIWlzTXVsdGlWaWV3ICYmIHhyUG9zZSAhPSBudWxsID8geHJQb3NlLnZpZXdzLmxlbmd0aCA6IDE7XG4gICAgICAgIC8vIEVmZmVrc2VlciBpcyByYXJlbHkgdXNlZC4gRGV0ZWN0IGl0IG9uY2UgcGVyIGZyYW1lIHNvIHRoZSBwZXItcGFzc1xuICAgICAgICAvLyBjb2RlIGNhbiBza2lwIGVudGl0eSBzY2Fucywgam9iIGFycmF5cyBhbmQgdGhlIGRlZmVycmVkLXJlbmRlciBjYWxsLlxuICAgICAgICBjb25zdCBoYXNBbnlFZmZla3NlZXJDb21wb25lbnRzID0gdGhpcy5fX2NvbXBvbmVudFJlcG9zaXRvcnkuaGFzQW55Q29tcG9uZW50KFxuICAgICAgICAgIFdlbGxLbm93bkNvbXBvbmVudFRJRHMuRWZmZWtzZWVyQ29tcG9uZW50VElEXG4gICAgICAgICk7XG4gICAgICAgIC8vIFRoZSBtYXBzIG9ubHkgZXhpc3QgdG8gc2hhcmUgc29ydGluZyB3b3JrIGJldHdlZW4gdGhlIGV5ZXMgaW4gc3RlcmVvXG4gICAgICAgIC8vIHJlbmRlcmluZy4gQWxsb2NhdGluZyB0aGVtIGZvciB0aGUgY29tbW9uIHNpbmdsZS1kaXNwbGF5IGNhc2UgY29zdHNcbiAgICAgICAgLy8gdHdvIE1hcCBhbGxvY2F0aW9ucyBvbiBldmVyeSBmcmFtZS5cbiAgICAgICAgY29uc3QgaXNNdWx0aURpc3BsYXkgPSBkaXNwbGF5Q291bnQgPiAxO1xuICAgICAgICBjb25zdCByZW5kZXJQYXNzVGlja0NvdW50TWFwID0gaXNNdWx0aURpc3BsYXkgPyBuZXcgTWFwPG51bWJlciwgbnVtYmVyPigpIDogdW5kZWZpbmVkO1xuICAgICAgICBjb25zdCBwcmltaXRpdmVVaWRzTWFwID0gaXNNdWx0aURpc3BsYXkgPyBuZXcgTWFwPG51bWJlciwgUHJpbWl0aXZlVUlEW10+KCkgOiB1bmRlZmluZWQ7XG5cbiAgICAgICAgZm9yIChsZXQgZGlzcGxheUlkeCA9IDA7IGRpc3BsYXlJZHggPCBkaXNwbGF5Q291bnQ7IGRpc3BsYXlJZHgrKykge1xuICAgICAgICAgIGNvbnN0IGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9iczogRGVmZXJyZWRFZmZla3NlZXJXZWJHUFVSZW5kZXJKb2JbXSB8IHVuZGVmaW5lZCA9IGhhc0FueUVmZmVrc2VlckNvbXBvbmVudHNcbiAgICAgICAgICAgID8gW11cbiAgICAgICAgICAgIDogdW5kZWZpbmVkO1xuICAgICAgICAgIGxldCByZW5kZXJlZEVmZmVrc2VlckVmZmVjdHNJbkRpc3BsYXkgPSBmYWxzZTtcbiAgICAgICAgICBmb3IgKGNvbnN0IGV4cCBvZiBleHByZXNzaW9ucykge1xuICAgICAgICAgICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIGV4cC5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgICAgICAgY29uc3QgcmVuZGVyUGFzc1VpZCA9IHJlbmRlclBhc3MucmVuZGVyUGFzc1VJRDtcbiAgICAgICAgICAgICAgbGV0IHJlbmRlclBhc3NUaWNrQ291bnQgPSByZW5kZXJQYXNzVGlja0NvdW50TWFwPy5nZXQocmVuZGVyUGFzc1VpZCk7XG4gICAgICAgICAgICAgIGxldCBwcmltaXRpdmVVaWRzOiBQcmltaXRpdmVVSURbXTtcbiAgICAgICAgICAgICAgaWYgKHJlbmRlclBhc3NUaWNrQ291bnQgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgICAgICAgIHJlbmRlclBhc3NUaWNrQ291bnQgPSB0aGlzLl9fcmVuZGVyUGFzc1RpY2tDb3VudDtcbiAgICAgICAgICAgICAgICByZW5kZXJQYXNzLl9pc0NoYW5nZWRTb3J0UmVuZGVyUmVzdWx0ID0gZmFsc2U7XG4gICAgICAgICAgICAgICAgcHJpbWl0aXZlVWlkcyA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5zb3J0XyRyZW5kZXIodGhpcywgcmVuZGVyUGFzcyk7XG4gICAgICAgICAgICAgICAgaWYgKHJlbmRlclBhc3NUaWNrQ291bnRNYXAgIT0gbnVsbCkge1xuICAgICAgICAgICAgICAgICAgcmVuZGVyUGFzc1RpY2tDb3VudE1hcC5zZXQocmVuZGVyUGFzc1VpZCwgcmVuZGVyUGFzc1RpY2tDb3VudCk7XG4gICAgICAgICAgICAgICAgICBwcmltaXRpdmVVaWRzTWFwIS5zZXQocmVuZGVyUGFzc1VpZCwgcHJpbWl0aXZlVWlkcyk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIHByaW1pdGl2ZVVpZHMgPSBwcmltaXRpdmVVaWRzTWFwIS5nZXQocmVuZGVyUGFzc1VpZCkhO1xuICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgY29uc3QgcmVuZGVyZWRFZmZla3NlZXJFZmZlY3RzID0gdGhpcy5fX3Byb2Nlc3NSZW5kZXJQYXNzV2ViR1BVKHtcbiAgICAgICAgICAgICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnksXG4gICAgICAgICAgICAgICAgcmVuZGVyUGFzcyxcbiAgICAgICAgICAgICAgICByZW5kZXJQYXNzVGlja0NvdW50LFxuICAgICAgICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgICAgICAgZGlzcGxheUlkeCxcbiAgICAgICAgICAgICAgICBoYXNBbnlFZmZla3NlZXJDb21wb25lbnRzLFxuICAgICAgICAgICAgICAgIGRlZmVycmVkRWZmZWtzZWVyUmVuZGVySm9icyxcbiAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgIHJlbmRlcmVkRWZmZWtzZWVyRWZmZWN0c0luRGlzcGxheSB8fD0gcmVuZGVyZWRFZmZla3NlZXJFZmZlY3RzO1xuICAgICAgICAgICAgICBpZiAoZGVmZXJyZWRFZmZla3NlZXJSZW5kZXJKb2JzICE9IG51bGwgJiYgZGVmZXJyZWRFZmZla3NlZXJSZW5kZXJKb2JzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgICAgICB0aGlzLl9fcmVuZGVyRGVmZXJyZWRFZmZla3NlZXJFZmZlY3RzQWZ0ZXJSZXNvbHZlV2ViR1BVKHtcbiAgICAgICAgICAgICAgICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSxcbiAgICAgICAgICAgICAgICAgIGN1cnJlbnRSZW5kZXJQYXNzOiByZW5kZXJQYXNzLFxuICAgICAgICAgICAgICAgICAgZGVmZXJyZWRFZmZla3NlZXJSZW5kZXJKb2JzLFxuICAgICAgICAgICAgICAgICAgZGlzcGxheUlkeCxcbiAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgIC8vIGFkdmFuY2UgdGljayBjb3VudCBvbmx5IGFmdGVyIHRoZSBmaW5hbCBkaXNwbGF5IGhhcyBiZWVuIHByb2Nlc3NlZFxuICAgICAgICAgICAgICBpZiAoZGlzcGxheUlkeCA9PT0gZGlzcGxheUNvdW50IC0gMSkge1xuICAgICAgICAgICAgICAgIHJlbmRlclBhc3NUaWNrQ291bnRNYXA/LmRlbGV0ZShyZW5kZXJQYXNzVWlkKTtcbiAgICAgICAgICAgICAgICBwcmltaXRpdmVVaWRzTWFwPy5kZWxldGUocmVuZGVyUGFzc1VpZCk7XG4gICAgICAgICAgICAgICAgdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQrKztcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgICBpZiAoZGlzcGxheUlkeCA8IGRpc3BsYXlDb3VudCAtIDEgJiYgcmVuZGVyZWRFZmZla3NlZXJFZmZlY3RzSW5EaXNwbGF5KSB7XG4gICAgICAgICAgICAvLyBFZmZla3NlZXIgV2ViR1BVIHVwZGF0ZXMgY2FtZXJhIG1hdHJpY2VzIGluIGJhY2tlbmQgR1BVIHN0YXRlIHdoaWxlIFJob2Rvbml0ZSBpcyBzdGlsbCByZWNvcmRpbmcgY29tbWFuZHMuXG4gICAgICAgICAgICAvLyBTdWJtaXR0aW5nIHBlciBleWUgcHJldmVudHMgdGhlIHJpZ2h0LWV5ZSB1cGRhdGUgZnJvbSBiZWluZyBvYnNlcnZlZCBieSBsZWZ0LWV5ZSBkcmF3IGNvbW1hbmRzLlxuICAgICAgICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmZsdXNoKCk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5mbHVzaCgpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgaWYgKFxuICAgICAgICAgICF0aGlzLl9fZW5naW5lU3RhdGUud2ViZ3B1UmVuZGVyQnVuZGxlTW9kZSB8fFxuICAgICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5oYXNQZW5kaW5nTG9hZCB8fFxuICAgICAgICAgIHRoaXMuX19pc0NvbXBvbmVudFJ1bnRpbWVIb29rRGlydHkoKSB8fFxuICAgICAgICAgIFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKSAhPT0gdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudENhbWVyYVVwZGF0ZUNvdW50KHRoaXMpICE9PSB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgICAgIFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudCgpICE9PSB0aGlzLl9fbGFzdFByaW1pdGl2ZUNvdW50IHx8XG4gICAgICAgICAgTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcykgIT09IHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnRcbiAgICAgICAgKSB7XG4gICAgICAgICAgLy8gQnVpbHQgb25seSB3aGVuIHRoZSBzdGFnZSBhY3R1YWxseSBydW5zOiBhIHN0YXRpYyBzY2VuZSBza2lwcyBpdCBvbiBldmVyeSBmcmFtZS5cbiAgICAgICAgICBjb25zdCBjb21tb25NZXRob2ROYW1lID0gYGNvbW1vbl8ke3N0YWdlLm1ldGhvZE5hbWV9YDtcbiAgICAgICAgICBmb3IgKGNvbnN0IGNvbXBvbmVudFRpZCBvZiBjb21wb25lbnRUaWRzKSB7XG4gICAgICAgICAgICBjb25zdCBjb21wb25lbnRDbGFzczogdHlwZW9mIENvbXBvbmVudCA9IENvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50Q2xhc3MoY29tcG9uZW50VGlkKSE7XG5cbiAgICAgICAgICAgIGNvbnN0IGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCA9IChjb21wb25lbnRDbGFzcyBhcyBhbnkpW2NvbW1vbk1ldGhvZE5hbWVdO1xuICAgICAgICAgICAgaWYgKGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCkge1xuICAgICAgICAgICAgICBjb21wb25lbnRDbGFzc19jb21tb25NZXRob2Qoe1xuICAgICAgICAgICAgICAgIHByb2Nlc3NBcHByb2FjaDogdGhpcy5fX3Byb2Nlc3NBcHByb2FjaCxcbiAgICAgICAgICAgICAgICByZW5kZXJQYXNzOiB2b2lkIDAsXG4gICAgICAgICAgICAgICAgcHJvY2Vzc1N0YWdlOiBzdGFnZSxcbiAgICAgICAgICAgICAgICByZW5kZXJQYXNzVGlja0NvdW50OiB0aGlzLl9fcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICAgICAgICAgICAgICBkaXNwbGF5SWR4OiAwLFxuICAgICAgICAgICAgICAgIGVuZ2luZTogdGhpcyxcbiAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIGNvbXBvbmVudENsYXNzLnByb2Nlc3ModGhpcywgY29tcG9uZW50Q2xhc3MsIHN0YWdlKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChzdGFnZSA9PT0gUHJvY2Vzc1N0YWdlLkxvZ2ljKSB7XG4gICAgICAgIC8vIFRoZSBnaXptb3MgdGhhdCBrZWVwIGEgY29uc3RhbnQgb24tc2NyZWVuIHNpemUgaGF2ZSB0byBiZSByZXNjYWxlZCBhZnRlciB0aGVcbiAgICAgICAgLy8gQ2FtZXJhQ29tcG9uZW50IChUSUQgOSkgaGFzIHVwZGF0ZWQgaXRzIG1hdHJpY2VzLiBUaGlzIHJ1bnMgb3V0c2lkZSB0aGUgY2hhbmdlXG4gICAgICAgIC8vIGdhdGUgYWJvdmUgc28gdGhhdCBhIGZyYW1lIHdoaWNoIHNraXBzIHRoZSBMb2dpYyBzdGFnZSBzdGlsbCBjb3JyZWN0cyB0aGVtLlxuICAgICAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll91cGRhdGVUcmFuc2Zvcm1HaXptb3NCeUNhbWVyYUNoYW5nZSh0aGlzKTtcbiAgICAgICAgTGlnaHRDb21wb25lbnQuX3VwZGF0ZUxpZ2h0R2l6bW9zQnlDYW1lcmFDaGFuZ2UodGhpcyk7XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzKTtcbiAgICB0aGlzLl9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc01hcmtVcGRhdGVkKCk7XG4gICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcyk7XG4gICAgdGhpcy5fX2xhc3RQcmltaXRpdmVDb3VudCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudCgpO1xuICAgIHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKTtcbiAgfVxuXG4gIHByaXZhdGUgX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzQmVnaW5GcmFtZSgpIHtcbiAgICBmb3IgKGNvbnN0IGhvb2tzIG9mIF9nZXRDb21wb25lbnRSdW50aW1lSG9va3MoKSkge1xuICAgICAgaG9va3MuYmVnaW5GcmFtZT8uKHRoaXMpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19pc0NvbXBvbmVudFJ1bnRpbWVIb29rRGlydHkoKTogYm9vbGVhbiB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGlmIChob29rcy5pc0RpcnR5Py4odGhpcykgPT09IHRydWUpIHtcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIHByaXZhdGUgX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzTWFya1VwZGF0ZWQoKSB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGhvb2tzLm1hcmtVcGRhdGVkPy4odGhpcyk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2NsZWFudXBDb21wb25lbnRSdW50aW1lSG9va3MoKSB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGhvb2tzLmNsZWFudXA/Lih0aGlzKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9wcm9jZXNzV2ViR0woZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSkge1xuICAgIC8vIFdlYkdMXG4gICAgY29uc3QgcmVwbyA9IHRoaXMud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG5cbiAgICBjb25zdCBjb21wb25lbnRUaWRzID0gdGhpcy5fX2NvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50VElEcygpO1xuICAgIGNvbnN0IHJlbmRlcmluZ0NvbXBvbmVudFRpZHMgPSB0aGlzLl9fY29tcG9uZW50UmVwb3NpdG9yeS5nZXRSZW5kZXJpbmdDb21wb25lbnRUSURzKCk7XG4gICAgZm9yIChjb25zdCBzdGFnZSBvZiBDb21wb25lbnQuX3Byb2Nlc3NTdGFnZXMpIHtcbiAgICAgIGNvbnN0IG1ldGhvZE5hbWUgPSBzdGFnZS5tZXRob2ROYW1lO1xuICAgICAgY29uc3QgY29tbW9uTWV0aG9kTmFtZSA9IGBjb21tb25fJHttZXRob2ROYW1lfWA7XG4gICAgICBpZiAoc3RhZ2UgPT09IFByb2Nlc3NTdGFnZS5SZW5kZXIpIHtcbiAgICAgICAgLy8gQ29hbGVzY2UgdGhlIEdQVSBzZXR1cCBvZiBtZXNoZXMgYWRkZWQgd2hpbGUgbG9hZGluZyBpbnRvIG9uZSBtdWx0aS1kcmF3IHJlYnVpbGQuXG4gICAgICAgIHJlcG8uZ2V0TXVsdGlEcmF3UmVwb3NpdG9yeSh0aGlzKS5yZWJ1aWxkRGlydHlHcm91cHMoKTtcbiAgICAgICAgLy8gVGhlIGxpZ2h0IGxpc3RzIG11c3QgYmUgd3JpdHRlbiBiZWZvcmUgdGhlIHN0cmF0ZWd5IHVwbG9hZHMgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGluIHByZXJlbmRlci5cbiAgICAgICAgdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbS51cGRhdGUoZXhwcmVzc2lvbnMpO1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuY29tbW9uXyRwcmVyZW5kZXIodGhpcyk7XG4gICAgICAgIGZvciAoY29uc3QgZXhwIG9mIGV4cHJlc3Npb25zKSB7XG4gICAgICAgICAgZm9yIChjb25zdCBjb21wb25lbnRUaWQgb2YgcmVuZGVyaW5nQ29tcG9uZW50VGlkcykge1xuICAgICAgICAgICAgY29uc3QgY29tcG9uZW50Q2xhc3M6IHR5cGVvZiBDb21wb25lbnQgPSBDb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudENsYXNzKGNvbXBvbmVudFRpZCkhO1xuICAgICAgICAgICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIGV4cC5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgICAgICAgaWYgKHR5cGVvZiBzcGVjdG9yICE9PSAndW5kZWZpbmVkJykge1xuICAgICAgICAgICAgICAgIHNwZWN0b3Iuc2V0TWFya2VyKGB8ICR7ZXhwLnVuaXF1ZU5hbWV9OiAke3JlbmRlclBhc3MudW5pcXVlTmFtZX0jYCk7XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgcmVuZGVyUGFzcy5kb1ByZVJlbmRlcigpO1xuXG4gICAgICAgICAgICAgIHJlcG8uc3dpdGNoRGVwdGhUZXN0KHJlbmRlclBhc3MuaXNEZXB0aFRlc3QpO1xuXG4gICAgICAgICAgICAgIC8vIGJpbmQgRnJhbWVidWZmZXJcbiAgICAgICAgICAgICAgdGhpcy5iaW5kRnJhbWVidWZmZXJXZWJHTChyZW5kZXJQYXNzKTtcblxuICAgICAgICAgICAgICAvLyBzZXQgVmlld3BvcnQgZm9yIE5vcm1hbCAoTm90IFdlYlhSKVxuICAgICAgICAgICAgICB0aGlzLnNldFZpZXdwb3J0Rm9yTm9ybWFsUmVuZGVyaW5nKHJlbmRlclBhc3MpO1xuICAgICAgICAgICAgICAvLyBzY2lzc29yIGhpbnRzIChlLmcuIHRoZSBzY3JlZW4gYm91bmRzIG9mIGFuIFNERiBwYXNzKSBmb3Igbm9ybWFsIHJlbmRlcmluZ1xuICAgICAgICAgICAgICB0aGlzLnNldFNjaXNzb3JGb3JOb3JtYWxSZW5kZXJpbmcocmVuZGVyUGFzcyk7XG5cbiAgICAgICAgICAgICAgaWYgKGNvbXBvbmVudFRpZCA9PT0gV2VsbEtub3duQ29tcG9uZW50VElEcy5NZXNoUmVuZGVyZXJDb21wb25lbnRUSUQpIHtcbiAgICAgICAgICAgICAgICAvLyBjbGVhciBGcmFtZWJ1ZmZlclxuICAgICAgICAgICAgICAgIHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5jbGVhckZyYW1lQnVmZmVyKHRoaXMsIHJlbmRlclBhc3MpO1xuICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgcmVuZGVyUGFzcy5faXNDaGFuZ2VkU29ydFJlbmRlclJlc3VsdCA9IGZhbHNlO1xuICAgICAgICAgICAgICBjb25zdCBwcmltaXRpdmVVaWRzID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50LnNvcnRfJHJlbmRlcih0aGlzLCByZW5kZXJQYXNzKTtcbiAgICAgICAgICAgICAgbGV0IGRvUmVuZGVyID0gcmVuZGVyUGFzcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmU7XG4gICAgICAgICAgICAgIGlmIChkb1JlbmRlcikge1xuICAgICAgICAgICAgICAgIGNvbnN0IGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCA9IChjb21wb25lbnRDbGFzcyBhcyBhbnkpW2NvbW1vbk1ldGhvZE5hbWVdO1xuICAgICAgICAgICAgICAgIGlmIChjb21wb25lbnRDbGFzc19jb21tb25NZXRob2QpIHtcbiAgICAgICAgICAgICAgICAgIGNvbnN0IHJlbmRlcmVkU29tZXRoaW5nID0gY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kKHtcbiAgICAgICAgICAgICAgICAgICAgcHJvY2Vzc0FwcHJvYWNoOiB0aGlzLl9fcHJvY2Vzc0FwcHJvYWNoLFxuICAgICAgICAgICAgICAgICAgICByZW5kZXJQYXNzOiByZW5kZXJQYXNzLFxuICAgICAgICAgICAgICAgICAgICBwcm9jZXNzU3RhZ2U6IHN0YWdlLFxuICAgICAgICAgICAgICAgICAgICByZW5kZXJQYXNzVGlja0NvdW50OiB0aGlzLl9fcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICAgICAgICAgICAgICAgICAgcHJpbWl0aXZlVWlkcyxcbiAgICAgICAgICAgICAgICAgICAgZGlzcGxheUlkeDogMCxcbiAgICAgICAgICAgICAgICAgICAgZW5naW5lOiB0aGlzLFxuICAgICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgICByZW5kZXJQYXNzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZSA9IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICBpZiAoY29tcG9uZW50VGlkID09PSBXZWxsS25vd25Db21wb25lbnRUSURzLkVmZmVrc2VlckNvbXBvbmVudFRJRCAmJiByZW5kZXJQYXNzLmVudGl0aWVzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgICAgICBjb25zdCB3ZWJHTFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgICAgICAgICAgICAgY29uc3QgY3VycmVudFRleHR1cmUyREJpbmRpbmdzID0gd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0Q3VycmVudFRleHR1cmUyREJpbmRpbmdzRm9yRWZmZWtzZWVyKCk7XG4gICAgICAgICAgICAgICAgd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkuc2V0V2ViR0xTdGF0ZVRvRGVmYXVsdEZvckVmZmVrc2VlcigpO1xuICAgICAgICAgICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJlbmRlclBhc3MuZW50aXRpZXMpIHtcbiAgICAgICAgICAgICAgICAgIGNvbnN0IGVmZmVrc2VlckNvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldEVmZmVrc2VlcigpO1xuICAgICAgICAgICAgICAgICAgaWYgKGVmZmVrc2VlckNvbXBvbmVudCAhPSBudWxsKSB7XG4gICAgICAgICAgICAgICAgICAgIGVmZmVrc2VlckNvbXBvbmVudC4kcmVuZGVyKCk7XG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIHdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5LnJlc3RvcmVUZXh0dXJlMkRCaW5kaW5nc0ZvckVmZmVrc2VlcihjdXJyZW50VGV4dHVyZTJEQmluZGluZ3MpO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIHRoaXMuX19yZW5kZXJQYXNzVGlja0NvdW50Kys7XG5cbiAgICAgICAgICAgICAgcmVuZGVyUGFzcy5fY29weUZyYW1lYnVmZmVyVG9SZXNvbHZlRnJhbWVidWZmZXJzV2ViR0woKTtcblxuICAgICAgICAgICAgICByZW5kZXJQYXNzLmRvUG9zdFJlbmRlcigpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgaWYgKFxuICAgICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5oYXNQZW5kaW5nTG9hZCB8fFxuICAgICAgICAgIHRoaXMuX19pc0NvbXBvbmVudFJ1bnRpbWVIb29rRGlydHkoKSB8fFxuICAgICAgICAgIFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKSAhPT0gdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudENhbWVyYVVwZGF0ZUNvdW50KHRoaXMpICE9PSB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgICAgIFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudCgpICE9PSB0aGlzLl9fbGFzdFByaW1pdGl2ZUNvdW50IHx8XG4gICAgICAgICAgTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcykgIT09IHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnRcbiAgICAgICAgKSB7XG4gICAgICAgICAgZm9yIChjb25zdCBjb21wb25lbnRUaWQgb2YgY29tcG9uZW50VGlkcykge1xuICAgICAgICAgICAgY29uc3QgY29tcG9uZW50Q2xhc3M6IHR5cGVvZiBDb21wb25lbnQgPSBDb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudENsYXNzKGNvbXBvbmVudFRpZCkhO1xuXG4gICAgICAgICAgICBjb25zdCBjb21wb25lbnRDbGFzc19jb21tb25NZXRob2QgPSAoY29tcG9uZW50Q2xhc3MgYXMgYW55KVtjb21tb25NZXRob2ROYW1lXTtcbiAgICAgICAgICAgIGlmIChjb21wb25lbnRDbGFzc19jb21tb25NZXRob2QpIHtcbiAgICAgICAgICAgICAgY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kKHtcbiAgICAgICAgICAgICAgICBwcm9jZXNzQXBwcm9hY2g6IHRoaXMuX19wcm9jZXNzQXBwcm9hY2gsXG4gICAgICAgICAgICAgICAgcmVuZGVyUGFzczogdm9pZCAwLFxuICAgICAgICAgICAgICAgIHByb2Nlc3NTdGFnZTogc3RhZ2UsXG4gICAgICAgICAgICAgICAgcmVuZGVyUGFzc1RpY2tDb3VudDogdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQsXG4gICAgICAgICAgICAgICAgZGlzcGxheUlkeDogMCxcbiAgICAgICAgICAgICAgICBlbmdpbmU6IHRoaXMsXG4gICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICBjb21wb25lbnRDbGFzcy5wcm9jZXNzKHRoaXMsIGNvbXBvbmVudENsYXNzLCBzdGFnZSk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoc3RhZ2UgPT09IFByb2Nlc3NTdGFnZS5Mb2dpYykge1xuICAgICAgICAvLyBUaGUgZ2l6bW9zIHRoYXQga2VlcCBhIGNvbnN0YW50IG9uLXNjcmVlbiBzaXplIGhhdmUgdG8gYmUgcmVzY2FsZWQgYWZ0ZXIgdGhlXG4gICAgICAgIC8vIENhbWVyYUNvbXBvbmVudCAoVElEIDkpIGhhcyB1cGRhdGVkIGl0cyBtYXRyaWNlcy4gVGhpcyBydW5zIG91dHNpZGUgdGhlIGNoYW5nZVxuICAgICAgICAvLyBnYXRlIGFib3ZlIHNvIHRoYXQgYSBmcmFtZSB3aGljaCBza2lwcyB0aGUgTG9naWMgc3RhZ2Ugc3RpbGwgY29ycmVjdHMgdGhlbS5cbiAgICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5fdXBkYXRlVHJhbnNmb3JtR2l6bW9zQnlDYW1lcmFDaGFuZ2UodGhpcyk7XG4gICAgICAgIExpZ2h0Q29tcG9uZW50Ll91cGRhdGVMaWdodEdpem1vc0J5Q2FtZXJhQ2hhbmdlKHRoaXMpO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcyk7XG4gICAgdGhpcy5fX3Byb2Nlc3NDb21wb25lbnRSdW50aW1lSG9va3NNYXJrVXBkYXRlZCgpO1xuICAgIHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gVHJhbnNmb3JtQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMpO1xuICAgIHRoaXMuX19sYXN0UHJpbWl0aXZlQ291bnQgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnQoKTtcbiAgICB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50ID0gTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcyk7XG4gIH1cblxuICBzdGF0aWMgZ2V0IHByb2Nlc3NUaW1lKCkge1xuICAgIHJldHVybiBUaW1lLmxhc3RUaW1lVGltZUludGVydmFsSW5NaWxsaXNlY29uZHM7XG4gIH1cblxuICBzdGF0aWMgZ2V0IHRpbWVBdFByb2Nlc3NCZWdpbigpIHtcbiAgICByZXR1cm4gVGltZS50aW1lQXRQcm9jZXNzQmVnaW5NaWxsaXNlY29uZHM7XG4gIH1cblxuICBzdGF0aWMgZ2V0IHRpbWVBdFByb2Nlc3NFbmQoKSB7XG4gICAgcmV0dXJuIFRpbWUudGltZUF0UHJvY2Vzc0VuZE1pbGxpc2Vjb25kcztcbiAgfVxuXG4gIHB1YmxpYyBzdGF0aWMgY3JlYXRlQ2FtZXJhKGVuZ2luZTogRW5naW5lKSB7XG4gICAgY29uc3QgY2FtZXJhRW50aXR5ID0gY3JlYXRlQ2FtZXJhRW50aXR5KGVuZ2luZSwgdHJ1ZSk7XG4gICAgY2FtZXJhRW50aXR5LmdldFRyYW5zZm9ybSgpIS5sb2NhbFBvc2l0aW9uID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFswLCAwLCAxXSk7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnR5cGUgPSBDYW1lcmFUeXBlLk9ydGhvZ3JhcGhpYztcbiAgICBjYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkuek5lYXIgPSAwLjE7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnpGYXIgPSAxMDAwMDtcbiAgICBjb25zdCB3ZWJDR0FwaVJlcG9zaXRvcnkgPSBlbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgW3dpZHRoLCBoZWlnaHRdID0gd2ViQ0dBcGlSZXBvc2l0b3J5LmdldENhbnZhc1NpemUoKTtcbiAgICBjYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkueE1hZyA9IHdpZHRoIC8gaGVpZ2h0O1xuICAgIGNhbWVyYUVudGl0eS5nZXRDYW1lcmEoKS55TWFnID0gMTtcbiAgfVxuXG4gIHByaXZhdGUgc2V0Vmlld3BvcnRGb3JOb3JtYWxSZW5kZXJpbmcocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICAgIGNvbnN0IHdlYkFSU3lzdGVtID0gdGhpcy5fX3dlYkFSU3lzdGVtO1xuICAgIGlmICgoIXdlYlhSU3lzdGVtPy5pc1dlYlhSTW9kZSB8fCAhcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nKSAmJiAhd2ViQVJTeXN0ZW0/LmlzV2ViQVJNb2RlKSB7XG4gICAgICAodGhpcy5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5zZXRWaWV3cG9ydCh0aGlzLCByZW5kZXJQYXNzLmdldFZpZXdwb3J0KCkpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBsaWVzIHRoZSBwYXNzJ3Mgc2Npc3NvciByZWN0YW5nbGUgZm9yIG5vcm1hbCAobm9uLVhSKSByZW5kZXJpbmcuXG4gICAqXG4gICAqIFRoZSBzY2lzc29yIGlzIGEgY3VsbGluZyBoaW50OyBYUi9BUiBwYXNzZXMgdXNlIHRoZWlyIG93biB2aWV3cG9ydHMsIHNvIHRoZXlcbiAgICogcnVuIHdpdGhvdXQgb25lLlxuICAgKi9cbiAgcHJpdmF0ZSBzZXRTY2lzc29yRm9yTm9ybWFsUmVuZGVyaW5nKHJlbmRlclBhc3M6IFJlbmRlclBhc3MpIHtcbiAgICBjb25zdCB3ZWJYUlN5c3RlbSA9IHRoaXMuX193ZWJYUlN5c3RlbTtcbiAgICBjb25zdCB3ZWJBUlN5c3RlbSA9IHRoaXMuX193ZWJBUlN5c3RlbTtcbiAgICBjb25zdCByZXBvc2l0b3J5ID0gdGhpcy5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGlmICgoIXdlYlhSU3lzdGVtPy5pc1dlYlhSTW9kZSB8fCAhcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nKSAmJiAhd2ViQVJTeXN0ZW0/LmlzV2ViQVJNb2RlKSB7XG4gICAgICByZXBvc2l0b3J5LnNldFNjaXNzb3JSZWN0KHJlbmRlclBhc3MpO1xuICAgIH0gZWxzZSB7XG4gICAgICByZXBvc2l0b3J5LnNldFNjaXNzb3JSZWN0KHVuZGVmaW5lZCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBiaW5kRnJhbWVidWZmZXJXZWJHTChyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fd2ViWFJTeXN0ZW07XG4gICAgY29uc3Qgd2ViQVJTeXN0ZW0gPSB0aGlzLl9fd2ViQVJTeXN0ZW07XG4gICAgaWYgKHdlYlhSU3lzdGVtPy5pc1dlYlhSTW9kZSAmJiByZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIpIHtcbiAgICAgIGNvbnN0IGdsdyA9ICh0aGlzLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkpLmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyITtcbiAgICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHQoKTtcbiAgICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgd2ViWFJTeXN0ZW0uZnJhbWVidWZmZXIhKTtcbiAgICB9IGVsc2UgaWYgKHdlYkFSU3lzdGVtPy5pc1dlYkFSTW9kZSkge1xuICAgICAgY29uc3QgZ2x3ID0gKHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIhO1xuICAgICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCB3ZWJBUlN5c3RlbS5mcmFtZWJ1ZmZlciEpO1xuICAgIH0gZWxzZSB7XG4gICAgICAodGhpcy5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5iaW5kRnJhbWVidWZmZXIocmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpKTtcbiAgICAgICh0aGlzLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkpLnNldERyYXdUYXJnZXRzKHJlbmRlclBhc3MpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19kaXNwbGF5Um5JbmZvKCkge1xuICAgIGNvbnNvbGUubG9nKFxuICAgICAgYCVjUmhvZG9uaXRlJWNXZWIzRCBMaWJyYXJ5JWMgJWN2ZXJzaW9uJWMke1ZFUlNJT04udmVyc2lvbn0lYyAlY2JyYW5jaCVjJHtWRVJTSU9OLmJyYW5jaH0lYyAlY21vZGUlYyR7dGhpcy5fX3Byb2Nlc3NBcHByb2FjaC5zdHJ9YCxcbiAgICAgICdmb250LXdlaWdodDogYm9sZDsgcGFkZGluZzogNHB4IDhweDsgYm9yZGVyLXJhZGl1czogNnB4IDBweCAwcHggNnB4OyBiYWNrZ3JvdW5kOiBsaW5lYXItZ3JhZGllbnQodG8gcmlnaHQsICNmZjAwODQgMCUsI2ZmMDAyMiAxMDAlKTsnLFxuICAgICAgJ3BhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogMHB4IDZweCA2cHggMHB4OyBiYWNrZ3JvdW5kOiBsaW5lYXItZ3JhZGllbnQodG8gcmlnaHQsICM4NDAwZmYgMCUsIzQ0MDBmZiAxMDAlKTsnLFxuICAgICAgJycsXG4gICAgICAnYmFja2dyb3VuZDogIzY2NjsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiA2cHggMHB4IDBweCA2cHgnLFxuICAgICAgJ2JhY2tncm91bmQ6IGZpcmVicmljazsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiAwcHggNnB4IDZweCAwcHgnLFxuICAgICAgJycsXG4gICAgICAnYmFja2dyb3VuZDogIzY2NjsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiA2cHggMHB4IDBweCA2cHgnLFxuICAgICAgJ2JhY2tncm91bmQ6IGdyZWVuOyBwYWRkaW5nOiA0cHg7IGJvcmRlci1yYWRpdXM6IDBweCA2cHggNnB4IDBweCcsXG4gICAgICAnJyxcbiAgICAgICdiYWNrZ3JvdW5kOiAjNjY2OyBwYWRkaW5nOiA0cHg7IGJvcmRlci1yYWRpdXM6IDZweCAwcHggMHB4IDZweCcsXG4gICAgICAnYmFja2dyb3VuZDogYmx1ZTsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiAwcHggNnB4IDZweCAwcHgnXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplIHRoZSBSaG9kb25pdGUgc3lzdGVtLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBEb24ndCBmb3JnZXQgYGF3YWl0YCB0byB1c2UgdGhpcyBtZXRob2QuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYFxuICAgKiBjb25zdCBlbmdpbmUgPSBhd2FpdCBSbi5FbmdpbmUuaW5pdCh7XG4gICAqICAgYXBwcm9hY2g6IFJuLlByb2Nlc3NBcHByb2FjaC5XZWJHTDIsXG4gICAqICAgY2FudmFzOiBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnd29ybGQnKSBhcyBIVE1MQ2FudmFzRWxlbWVudCxcbiAgICogfSk7XG4gICAqIGBgYFxuICAgKlxuICAgKiBAcGFyYW0gZGVzY1xuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgLyoqXG4gICAqIFJlZ2lzdGVycyB0aGUgY29tcG9uZW50IGNsYXNzZXMgdGhlIGVuZ2luZSBpdHNlbGYgcHJvY2Vzc2VzIGV2ZXJ5IGZyYW1lLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBPdGhlciBjb21wb25lbnQgY2xhc3NlcyBhcmUgcmVnaXN0ZXJlZCBvbiBmaXJzdCB1c2UgYnkgYEVudGl0eVJlcG9zaXRvcnkuYWRkQ29tcG9uZW50VG9FbnRpdHlgLlxuICAgKiBUaGUgY29yZSBjbGFzc2VzIGFyZSByZWdpc3RlcmVkIGhlcmUgYmVjYXVzZSB0aGUgcmVuZGVyIGxvb3AgbG9va3MgdXAgdGhlIE1lc2hSZW5kZXJlckNvbXBvbmVudCBjbGFzc1xuICAgKiBieSBpdHMgQ29tcG9uZW50VElELCBiZWNhdXNlIFNrZWxldGFsQ29tcG9uZW50J3MgYm9uZSBkYXRhIG1lbWJlcnMgbXVzdCBiZSByZWdpc3RlcmVkIGJlZm9yZSBhbnkgc2hhZGVyIGlzXG4gICAqIGdlbmVyYXRlZCwgYW5kIGJlY2F1c2UgZW50aXR5IGhlbHBlcnMgc3VjaCBhcyBgY3JlYXRlR3JvdXBFbnRpdHlgIGFuZCBgY3JlYXRlTWVzaEVudGl0eWAgYWRkXG4gICAqIHRoZW0gYnkgQ29tcG9uZW50VElEOiBpbXBvcnRpbmcgdGhlIGNsYXNzZXMgdGhlcmUgd291bGQgY3JlYXRlIGNpcmN1bGFyIGltcG9ydHMgYmV0d2VlbiB0aGVcbiAgICogY29tcG9uZW50cywgdGhlIGdpem1vcyBhbmQgdGhlIG1lc2ggaGVscGVycy5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fcmVnaXN0ZXJDb3JlQ29tcG9uZW50Q2xhc3NlcygpIHtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoVHJhbnNmb3JtQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoU2NlbmVHcmFwaENvbXBvbmVudCk7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKE1lc2hDb21wb25lbnQpO1xuICAgIENvbXBvbmVudFJlcG9zaXRvcnkuX2Vuc3VyZUNvbXBvbmVudENsYXNzUmVnaXN0ZXJlZChNZXNoUmVuZGVyZXJDb21wb25lbnQpO1xuICAgIENvbXBvbmVudFJlcG9zaXRvcnkuX2Vuc3VyZUNvbXBvbmVudENsYXNzUmVnaXN0ZXJlZChDYW1lcmFDb21wb25lbnQpO1xuICAgIENvbXBvbmVudFJlcG9zaXRvcnkuX2Vuc3VyZUNvbXBvbmVudENsYXNzUmVnaXN0ZXJlZChMaWdodENvbXBvbmVudCk7XG4gICAgLy8gQW5pbWF0aW9uQ29tcG9uZW50IGFuZCBDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50IHJlZ2lzdGVyIHRoZW1zZWx2ZXMgb24gZmlyc3QgdXNlIGFuZCBwcm92aWRlIHRoZWlyIG93blxuICAgIC8vIHJ1bnRpbWUgaG9va3MsIHNvIHRoZXkgc3RheSBvdXQgb2YgdGhlIGNvcmUgcGF0aC5cbiAgICAvLyBTa2VsZXRhbENvbXBvbmVudCByZWdpc3RlcnMgaXRzIGJvbmUgZGF0YSBtZW1iZXJzIHdoZW4gaXRzIG1vZHVsZSBpcyBldmFsdWF0ZWQsIGFuZCBldmVyeSBnZW5lcmF0ZWRcbiAgICAvLyBzaGFkZXIgZGVjbGFyZXMgdGhlIGJvbmUgZGF0YSBnZXR0ZXJzIChnZXRfYm9uZURhdGEgZXRjLiksIHNvIHRoZSBjbGFzcyBtdXN0IGJlIHBhcnQgb2YgdGhlIGNvcmVcbiAgICAvLyBldmVuIGluIGFwcGxpY2F0aW9ucyB3aXRob3V0IHNraW5uZWQgbWVzaGVzLlxuICAgIENvbXBvbmVudFJlcG9zaXRvcnkuX2Vuc3VyZUNvbXBvbmVudENsYXNzUmVnaXN0ZXJlZChTa2VsZXRhbENvbXBvbmVudCk7XG4gIH1cblxuICBwdWJsaWMgc3RhdGljIGFzeW5jIGluaXQoZGVzYzogRW5naW5lSW5pdERlc2NyaXB0aW9uKTogUHJvbWlzZTxFbmdpbmU+IHtcbiAgICBpZiAoXG4gICAgICBkZXNjLmFwcHJvYWNoICE9PSBQcm9jZXNzQXBwcm9hY2guTm9uZSAmJlxuICAgICAgZGVzYy5hcHByb2FjaCAhPT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdMMiAmJlxuICAgICAgZGVzYy5hcHByb2FjaCAhPT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdQVVxuICAgICkge1xuICAgICAgY29uc3QgdmFsdWUgPSAoZGVzYy5hcHByb2FjaCBhcyBhbnkpPy5zdHIgPz8gU3RyaW5nKGRlc2MuYXBwcm9hY2gpO1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFxuICAgICAgICBgVW5zdXBwb3J0ZWQgcHJvY2VzcyBhcHByb2FjaCBcIiR7dmFsdWV9XCIuIFRoZSBcIlVuaWZvcm1cIiBhbmQgXCJEYXRhVGV4dHVyZVwiIG1vZGVzIHdlcmUgcmVtb3ZlZC4gVXNlIFByb2Nlc3NBcHByb2FjaC5XZWJHTDIgKFwiV2ViR0wyXCIpIG9yIFByb2Nlc3NBcHByb2FjaC5XZWJHUFUgKFwiV2ViR1BVXCIpLmBcbiAgICAgICk7XG4gICAgfVxuXG4gICAgaWYgKGRlc2MuYXBwcm9hY2ggPT09IFByb2Nlc3NBcHByb2FjaC5XZWJHTDIgJiYgdHlwZW9mIF9fUk5fV0VCR0xfXyAhPT0gJ3VuZGVmaW5lZCcgJiYgIV9fUk5fV0VCR0xfXykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdQcm9jZXNzQXBwcm9hY2guV2ViR0wyIGlzIHVuYXZhaWxhYmxlOiB0aGlzIGJ1aWxkIHdhcyBidW5kbGVkIHdpdGggX19STl9XRUJHTF9fID0gZmFsc2UuJyk7XG4gICAgfVxuICAgIGlmIChkZXNjLmFwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR1BVICYmIHR5cGVvZiBfX1JOX1dFQkdQVV9fICE9PSAndW5kZWZpbmVkJyAmJiAhX19STl9XRUJHUFVfXykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdQcm9jZXNzQXBwcm9hY2guV2ViR1BVIGlzIHVuYXZhaWxhYmxlOiB0aGlzIGJ1aWxkIHdhcyBidW5kbGVkIHdpdGggX19STl9XRUJHUFVfXyA9IGZhbHNlLicpO1xuICAgIH1cblxuICAgIEVuZ2luZS5fX3JlZ2lzdGVyQ29yZUNvbXBvbmVudENsYXNzZXMoKTtcblxuICAgIC8vIFRoZSBQQlIgbW9kdWxlICh0aGUgc2hlZW4gTFVUIGltYWdlKSBpcyBsb2FkZWQgb24gZGVtYW5kIGJ5IER1bW15VGV4dHVyZXMucmVxdWVzdFNoZWVuTHV0VGV4dHVyZSgpLlxuICAgIC8vIFRoZSBYUiBzdXBwb3J0IHB1bGxzIGluIHRoZSBnbFRGIGltcG9ydGVyIChjb250cm9sbGVyIG1vZGVscyksIHNvIGl0IGlzIGxvYWRlZCBvbmx5IHdoZW4gcmVxdWVzdGVkLlxuICAgIGNvbnN0IHJuWFJNb2R1bGUgPVxuICAgICAgKGRlc2MueHIgPz8gRW5naW5lLl9sb2FkWFJCeURlZmF1bHQpID8gKChhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgneHInKSkgYXMgUm5YUikgOiB1bmRlZmluZWQ7XG5cbiAgICBsZXQgbWF4R1BVRGF0YVN0b3JhZ2VTaXplOiBCeXRlID0gMDtcbiAgICBsZXQgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk6IElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB8IHVuZGVmaW5lZDtcbiAgICBpZiAoZGVzYy5hcHByb2FjaCA9PT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdQVSkge1xuICAgICAgLy8gV2ViR1BVXG4gICAgICBhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgnd2ViZ3B1Jyk7XG5cbiAgICAgIGNvbnN0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9XG4gICAgICAgIENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSgpIGFzIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIGNvbnN0IHdlYmdwdU1vZHVsZSA9IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5nZXRNb2R1bGUoJ3dlYmdwdScpO1xuICAgICAgY29uc3QgV2ViR3B1RGV2aWNlV3JhcHBlckNsYXNzID0gd2ViZ3B1TW9kdWxlLldlYkdwdURldmljZVdyYXBwZXIgYXMgdHlwZW9mIFdlYkdwdURldmljZVdyYXBwZXI7XG4gICAgICBjb25zdCBhZGFwdGVyID0gYXdhaXQgbmF2aWdhdG9yLmdwdS5yZXF1ZXN0QWRhcHRlcih7IHhyQ29tcGF0aWJsZTogdHJ1ZSB9KTtcbiAgICAgIGNvbnN0IHsgbWF4QnVmZmVyU2l6ZSwgbWF4U3RvcmFnZUJ1ZmZlckJpbmRpbmdTaXplIH0gPSBhZGFwdGVyIS5saW1pdHM7XG4gICAgICBjb25zdCBmZWF0dXJlczogR1BVRmVhdHVyZU5hbWVbXSA9IFtdO1xuICAgICAgZnVuY3Rpb24gYWRkRmVhdHVyZShmZWF0dXJlOiBHUFVGZWF0dXJlTmFtZSkge1xuICAgICAgICBpZiAoYWRhcHRlciEuZmVhdHVyZXMuaGFzKGZlYXR1cmUpKSB7XG4gICAgICAgICAgZmVhdHVyZXMucHVzaChmZWF0dXJlKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgYWRkRmVhdHVyZSgnZmxvYXQzMi1maWx0ZXJhYmxlJyk7XG4gICAgICBhZGRGZWF0dXJlKCdyZzExYjEwdWZsb2F0LXJlbmRlcmFibGUnKTtcbiAgICAgIGFkZEZlYXR1cmUoJ3RleHR1cmUtY29tcHJlc3Npb24tYmMnKTtcbiAgICAgIGFkZEZlYXR1cmUoJ3RleHR1cmUtY29tcHJlc3Npb24tZXRjMicpO1xuICAgICAgYWRkRmVhdHVyZSgndGV4dHVyZS1jb21wcmVzc2lvbi1hc3RjJyk7XG4gICAgICAvLyBVc2VkIGJ5IHRoZSBHUFUgdGltZXIgKEVuZ2luZS5ncHVUaW1lckVuYWJsZWQpLiBFbmFibGluZyB0aGUgZmVhdHVyZSBoYXMgbm8gY29zdCB1bnRpbCBpdCBpcyB1c2VkLlxuICAgICAgYWRkRmVhdHVyZSgndGltZXN0YW1wLXF1ZXJ5Jyk7XG5cbiAgICAgIGNvbnN0IGRldmljZSA9IGF3YWl0IGFkYXB0ZXIhLnJlcXVlc3REZXZpY2Uoe1xuICAgICAgICByZXF1aXJlZEZlYXR1cmVzOiBmZWF0dXJlcyxcbiAgICAgICAgcmVxdWlyZWRMaW1pdHM6IHtcbiAgICAgICAgICBtYXhTdG9yYWdlQnVmZmVyQmluZGluZ1NpemUsXG4gICAgICAgICAgbWF4QnVmZmVyU2l6ZSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuICAgICAgbWF4R1BVRGF0YVN0b3JhZ2VTaXplID0gbWF4U3RvcmFnZUJ1ZmZlckJpbmRpbmdTaXplO1xuICAgICAgY29uc3Qgd2ViR3B1RGV2aWNlV3JhcHBlciA9IG5ldyBXZWJHcHVEZXZpY2VXcmFwcGVyQ2xhc3MoZGVzYy5jYW52YXMsIGFkYXB0ZXIhLCBkZXZpY2UpO1xuICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmFkZFdlYkdwdURldmljZVdyYXBwZXIod2ViR3B1RGV2aWNlV3JhcHBlcik7XG4gICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkucmVjcmVhdGVTeXN0ZW1EZXB0aFRleHR1cmUoKTtcbiAgICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVCaW5kR3JvdXBMYXlvdXRGb3JEcmF3UGFyYW1ldGVycygpO1xuICAgICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgfSBlbHNlIGlmIChkZXNjLmFwcHJvYWNoID09PSBQcm9jZXNzQXBwcm9hY2guV2ViR0wyKSB7XG4gICAgICAvLyBXZWJHTFxuICAgICAgYXdhaXQgTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpLmxvYWRNb2R1bGUoJ3dlYmdsJyk7XG5cbiAgICAgIGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkoKTtcbiAgICAgIChjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSkuZ2VuZXJhdGVXZWJHTENvbnRleHQoXG4gICAgICAgIGRlc2MuY29uZmlnID8/IG5ldyBDb25maWcoKSxcbiAgICAgICAgZGVzYy5jYW52YXMsXG4gICAgICAgIHRydWUsXG4gICAgICAgIGRlc2Mud2ViZ2xPcHRpb25cbiAgICAgICk7XG4gICAgICAoY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkpLnN3aXRjaERlcHRoVGVzdCh0cnVlKTtcbiAgICAgIG1heEdQVURhdGFTdG9yYWdlU2l6ZSA9XG4gICAgICAgIChjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIhLmdldE1heFRleHR1cmVTaXplKCkgKiogMiAqXG4gICAgICAgIDQgLyogcmdiYSAqLyAqXG4gICAgICAgIDQgLyogYnl0ZSAqLztcbiAgICB9IGVsc2Uge1xuICAgICAgbWF4R1BVRGF0YVN0b3JhZ2VTaXplID0gMTAyNCAqKiAyICogNCAvKiByZ2JhICovICogNCAvKiBieXRlICovO1xuICAgIH1cblxuICAgIGNvbnN0IGVuZ2luZSA9IG5ldyBFbmdpbmUoZGVzYy5hcHByb2FjaCwgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkhLCBtYXhHUFVEYXRhU3RvcmFnZVNpemUsIGRlc2MuY29uZmlnLCByblhSTW9kdWxlKTtcbiAgICBlbmdpbmUuX19lbmdpbmVTdGF0ZS5jdXJyZW50UHJvY2Vzc0FwcHJvYWNoID0gZGVzYy5hcHByb2FjaDtcbiAgICBlbmdpbmUuX19jb25maWcuZXZlbnRUYXJnZXREb20gPSBlbmdpbmUuX19jb25maWcuZXZlbnRUYXJnZXREb20gPz8gZGVzYy5jYW52YXM7XG4gICAgaWYgKGRlc2MuYXBwcm9hY2ggPT09IFByb2Nlc3NBcHByb2FjaC5XZWJHUFUpIHtcbiAgICAgIGVuZ2luZS5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICB9XG4gICAgaWYgKGRlc2MuYXBwcm9hY2ggPT09IFByb2Nlc3NBcHByb2FjaC5XZWJHTDIpIHtcbiAgICAgIGVuZ2luZS5fX3dlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgfVxuICAgIGVuZ2luZS5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkhO1xuXG4gICAgaWYgKGRlc2Mubm90VG9EaXNwbGF5Um5JbmZvQXRJbml0ICE9PSB0cnVlKSB7XG4gICAgICBlbmdpbmUuX19kaXNwbGF5Um5JbmZvKCk7XG4gICAgfVxuXG4gICAgY29uc3QgZ2xvYmFsRGF0YVJlcG9zaXRvcnkgPSBlbmdpbmUuX19nbG9iYWxEYXRhUmVwb3NpdG9yeTtcbiAgICBnbG9iYWxEYXRhUmVwb3NpdG9yeS5pbml0aWFsaXplKGRlc2MuYXBwcm9hY2gpO1xuXG4gICAgaWYgKGRlc2MuY2FudmFzICE9IG51bGwgJiYgZGVzYy5hcHByb2FjaCA9PT0gUHJvY2Vzc0FwcHJvYWNoLldlYkdMMikge1xuICAgICAgLy8gRGVhbCB3aXRoIFdlYkdMIGNvbnRleHQgbG9zdCBhbmQgcmVzdG9yZVxuICAgICAgZGVzYy5jYW52YXMuYWRkRXZlbnRMaXN0ZW5lcihcbiAgICAgICAgJ3dlYmdsY29udGV4dGxvc3QnLFxuICAgICAgICAoKGV2ZW50OiBFdmVudCkgPT4ge1xuICAgICAgICAgIC8vIENhbGxpbmcgcHJldmVudERlZmF1bHQgc2lnbmFscyB0byB0aGUgcGFnZSB0aGF0IHlvdSBpbnRlbnQgdG8gaGFuZGxlIGNvbnRleHQgcmVzdG9yYXRpb24uXG4gICAgICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgICBlbmdpbmUuc3RvcFJlbmRlckxvb3AoKTtcbiAgICAgICAgICBlbmdpbmUubG9nZ2VyLmVycm9yKCdXZWJHTCBjb250ZXh0IGxvc3Qgb2NjdXJyZWQuJyk7XG4gICAgICAgIH0pLmJpbmQodGhpcylcbiAgICAgICk7XG5cbiAgICAgIGRlc2MuY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoJ3dlYmdsY29udGV4dHJlc3RvcmVkJywgKCkgPT4ge1xuICAgICAgICAvLyBPbmNlIHRoaXMgZnVuY3Rpb24gaXMgY2FsbGVkIHRoZSBnbCBjb250ZXh0IHdpbGwgYmUgcmVzdG9yZWQgYnV0IGFueSBncmFwaGljcyByZXNvdXJjZXNcbiAgICAgICAgLy8gdGhhdCB3ZXJlIHByZXZpb3VzbHkgbG9hZGVkIHdpbGwgYmUgbG9zdCwgc28gdGhlIHNjZW5lIHNob3VsZCBiZSByZWxvYWRlZC5cbiAgICAgICAgZW5naW5lLmxvZ2dlci5lcnJvcignV2ViR0wgY29udGV4dCByZXN0b3JlZC4nKTtcbiAgICAgICAgLy8gVE9ETzogSW1wbGVtZW50IHJlc3RvcmluZyB0aGUgcHJldmlvdXMgZ3JhcGhpY3MgcmVzb3VyY2VzXG4gICAgICAgIC8vIGxvYWRTY2VuZUdyYXBoaWNzKGdsKTtcbiAgICAgICAgZW5naW5lLnJlc3RhcnRSZW5kZXJMb29wKCk7XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBlbmdpbmUuX19kdW1teVRleHR1cmVzID0gYXdhaXQgRHVtbXlUZXh0dXJlcy5pbml0KGVuZ2luZSk7XG5cbiAgICBlbmdpbmUuX19lbmdpbmVTdGF0ZS52aWV3cG9ydEFzcGVjdFJhdGlvID0gZGVzYy5jYW52YXMgIT0gbnVsbCA/IGRlc2MuY2FudmFzLndpZHRoIC8gZGVzYy5jYW52YXMuaGVpZ2h0IDogMTtcblxuICAgIHJldHVybiBlbmdpbmU7XG4gIH1cblxuICBwdWJsaWMgZ2V0IHByb2Nlc3NBcHByb2FjaCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3Byb2Nlc3NBcHByb2FjaDtcbiAgfVxuXG4gIHB1YmxpYyByZXNpemVDYW52YXMod2lkdGg6IG51bWJlciwgaGVpZ2h0OiBudW1iZXIpIHtcbiAgICBjb25zdCByZXBvID0gdGhpcy5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICByZXBvLnJlc2l6ZUNhbnZhcyh3aWR0aCwgaGVpZ2h0KTtcbiAgICB0aGlzLl9fZW5naW5lU3RhdGUudmlld3BvcnRBc3BlY3RSYXRpbyA9IHdpZHRoIC8gaGVpZ2h0O1xuICB9XG5cbiAgcHVibGljIGdldENhbnZhc1NpemUoKSB7XG4gICAgY29uc3QgcmVwbyA9IHRoaXMuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgcmV0dXJuIHJlcG8uZ2V0Q2FudmFzU2l6ZSgpO1xuICB9XG5cbiAgcHVibGljIGdldEN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyKCkge1xuICAgIHJldHVybiAodGhpcy5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgZW50aXR5UmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2VudGl0eVJlcG9zaXRvcnk7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGNvbXBvbmVudFJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jb21wb25lbnRSZXBvc2l0b3J5O1xuICB9XG5cbiAgcHVibGljIGdldCBjb21wb25lbnRNZW1vcnlSZWdpc3RyeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2NvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5O1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJYUiAoVlIpIHN5c3RlbS5cbiAgICogQHRocm93cyBJZiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZCAoc2VlIHtAbGluayBlbmFibGVYUn0gYW5kIGBFbmdpbmVJbml0RGVzY3JpcHRpb24ueHJgKVxuICAgKi9cbiAgcHVibGljIGdldCB3ZWJYUlN5c3RlbSgpOiBXZWJYUlN5c3RlbSB7XG4gICAgaWYgKHRoaXMuX193ZWJYUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoRW5naW5lLl9feHJOb3RFbmFibGVkTWVzc2FnZSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd2ViWFJTeXN0ZW07XG4gIH1cblxuICAvKipcbiAgICogVGhlIFdlYkFSIHN5c3RlbS5cbiAgICogQHRocm93cyBJZiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZCAoc2VlIHtAbGluayBlbmFibGVYUn0gYW5kIGBFbmdpbmVJbml0RGVzY3JpcHRpb24ueHJgKVxuICAgKi9cbiAgcHVibGljIGdldCB3ZWJBUlN5c3RlbSgpOiBXZWJBUlN5c3RlbSB7XG4gICAgaWYgKHRoaXMuX193ZWJBUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoRW5naW5lLl9feHJOb3RFbmFibGVkTWVzc2FnZSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd2ViQVJTeXN0ZW07XG4gIH1cblxuICAvKiogV2hldGhlciB0aGUgWFIgc3VwcG9ydCAoV2ViWFIgYW5kIFdlYkFSIHN5c3RlbXMpIGlzIGVuYWJsZWQuICovXG4gIHB1YmxpYyBnZXQgaXNYUkVuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJYUlN5c3RlbSAhPSBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJYUiBzeXN0ZW0sIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBYUiBzdXBwb3J0IGlzIG5vdCBlbmFibGVkLlxuICAgKiBJbnRlcm5hbCBjb2RlIHVzZXMgaXQgc28gdGhhdCByZW5kZXJpbmcgd2l0aG91dCBYUiBuZXZlciBuZWVkcyB0aGUgWFIgbW9kdWxlLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHB1YmxpYyBnZXQgX3dlYlhSU3lzdGVtSWZFbmFibGVkKCk6IFdlYlhSU3lzdGVtIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJBUiBzeXN0ZW0sIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBYUiBzdXBwb3J0IGlzIG5vdCBlbmFibGVkLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHB1YmxpYyBnZXQgX3dlYkFSU3lzdGVtSWZFbmFibGVkKCk6IFdlYkFSU3lzdGVtIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYkFSU3lzdGVtO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuYWJsZXMgdGhlIFdlYlhSL1dlYkFSIHN1cHBvcnQgYWZ0ZXIgaW5pdGlhbGl6YXRpb24gYnkgbG9hZGluZyB0aGUgWFIgbW9kdWxlLlxuICAgKiBEb2VzIG5vdGhpbmcgd2hlbiBpdCBpcyBhbHJlYWR5IGVuYWJsZWQgKGUuZy4gYnkgYEVuZ2luZS5pbml0KHsgeHI6IHRydWUgfSlgKS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIFdlYlhSIHN5c3RlbVxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHdlYlhSU3lzdGVtID0gYXdhaXQgZW5naW5lLmVuYWJsZVhSKCk7XG4gICAqIGF3YWl0IHdlYlhSU3lzdGVtLnJlYWR5Rm9yV2ViWFIoYnV0dG9uRWxlbWVudCwgYmFzZVBhdGgpO1xuICAgKiBgYGBcbiAgICovXG4gIHB1YmxpYyBhc3luYyBlbmFibGVYUigpOiBQcm9taXNlPFdlYlhSU3lzdGVtPiB7XG4gICAgaWYgKHRoaXMuX193ZWJYUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICBjb25zdCByblhSTW9kdWxlID0gKGF3YWl0IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5sb2FkTW9kdWxlKCd4cicpKSBhcyBSblhSO1xuICAgICAgaWYgKHRoaXMuX193ZWJYUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICAgIHRoaXMuX19pbml0WFJTeXN0ZW1zKHJuWFJNb2R1bGUpO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYlhSU3lzdGVtITtcbiAgfVxuXG4gIHByaXZhdGUgX19pbml0WFJTeXN0ZW1zKHJuWFJNb2R1bGU6IFJuWFIpIHtcbiAgICB0aGlzLl9fd2ViWFJTeXN0ZW0gPSByblhSTW9kdWxlLldlYlhSU3lzdGVtLmluaXQodGhpcyk7XG4gICAgdGhpcy5fX3dlYkFSU3lzdGVtID0gcm5YUk1vZHVsZS5XZWJBUlN5c3RlbS5pbml0KHRoaXMpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX194ck5vdEVuYWJsZWRNZXNzYWdlID1cbiAgICAnVGhlIFhSIHN1cHBvcnQgaXMgbm90IGVuYWJsZWQuIEluaXRpYWxpemUgdGhlIGVuZ2luZSB3aXRoIEVuZ2luZS5pbml0KHsgeHI6IHRydWUgfSkgb3IgY2FsbCAnICtcbiAgICAnYXdhaXQgZW5naW5lLmVuYWJsZVhSKCkgZmlyc3QuIFRoZSBkZWZhdWx0IFJuIG5hbWVzcGFjZSBleHBvcnQgZW5hYmxlcyBpdCBhdXRvbWF0aWNhbGx5Lic7XG5cbiAgcHVibGljIGdldCBtZW1vcnlNYW5hZ2VyKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWVtb3J5TWFuYWdlciE7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGdsb2JhbERhdGFSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnk7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnRzIGxvYWRpbmcgdGhlIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtLiBDYWxsZWQgd2hlbiB0aGUgZmlyc3QgbGlnaHQgaXMgYWRkZWQ7IGFwcGxpY2F0aW9ucyB3aXRob3V0IGxpZ2h0c1xuICAgKiBuZXZlciBkb3dubG9hZCBpdC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfcmVxdWVzdExpZ2h0Q2x1c3RlclN5c3RlbSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5fX2lzRGVzdHJveWVkIHx8IHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW1Qcm9taXNlICE9IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbVByb21pc2UgPSBpbXBvcnQoJy4uL3JlbmRlcmVyL2xpZ2h0Q2x1c3Rlci9MaWdodENsdXN0ZXJTeXN0ZW0nKVxuICAgICAgLnRoZW4oKHsgTGlnaHRDbHVzdGVyU3lzdGVtIH0pID0+IHtcbiAgICAgICAgaWYgKHRoaXMuX19pc0Rlc3Ryb3llZCkge1xuICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fbGlnaHRDbHVzdGVyU3lzdGVtID0gbmV3IExpZ2h0Q2x1c3RlclN5c3RlbSh0aGlzKTtcbiAgICAgICAgdGhpcy5fX2lzTGlnaHRDbHVzdGVyU3lzdGVtTG9hZGVkID0gdHJ1ZTtcbiAgICAgIH0pXG4gICAgICAuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKGBGYWlsZWQgdG8gbG9hZCB0aGUgbGlnaHQgY2x1c3RlciBzeXN0ZW06ICR7ZXJyb3J9YCk7XG4gICAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXYWl0cyBmb3IgdGhlIHJlYWwgbGlnaHQgY2x1c3RlciBzeXN0ZW0uIFRlc3RzIGFuZCBhcHBsaWNhdGlvbnMgdGhhdCBuZWVkIGl0IGltbWVkaWF0ZWx5IGNhbGwgdGhpcy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBhc3luYyBfZW5zdXJlTGlnaHRDbHVzdGVyU3lzdGVtKCk6IFByb21pc2U8SUxpZ2h0Q2x1c3RlclN5c3RlbT4ge1xuICAgIHRoaXMuX3JlcXVlc3RMaWdodENsdXN0ZXJTeXN0ZW0oKTtcbiAgICBhd2FpdCB0aGlzLl9fbGlnaHRDbHVzdGVyU3lzdGVtUHJvbWlzZTtcbiAgICByZXR1cm4gdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgc3lzdGVtIHRoYXQgYnVpbGRzIHRoZSBsaWdodCBsaXN0cyBvZiBDbHVzdGVyZWQgRm9yd2FyZCByZW5kZXJpbmcuXG4gICAqL1xuICBwdWJsaWMgZ2V0IGxpZ2h0Q2x1c3RlclN5c3RlbSgpOiBJTGlnaHRDbHVzdGVyU3lzdGVtIHtcbiAgICByZXR1cm4gdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgbWF0ZXJpYWxSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxSZXBvc2l0b3J5O1xuICB9XG5cbiAgcHVibGljIGdldCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ITtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5ITtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgZHVtbXlUZXh0dXJlcygpIHtcbiAgICByZXR1cm4gdGhpcy5fX2R1bW15VGV4dHVyZXMhO1xuICB9XG5cbiAgcHVibGljIGdldCBlbmdpbmVTdGF0ZSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2VuZ2luZVN0YXRlO1xuICB9XG5cbiAgcHVibGljIGdldCBjb25maWcoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jb25maWc7XG4gIH1cblxuICAvKipcbiAgICogQSB2ZXJzaW9uIHRoYXQgaXMgaW5jcmVtZW50ZWQgd2hlbiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgd2FzIHdyaXR0ZW4gb3V0c2lkZSB0aGUgY29tcG9uZW50IHVwZGF0ZVxuICAgKiBjb3VudHMgdGhhdCB0aGUgcmVuZGVyaW5nIHN0cmF0ZWdpZXMgY29tcGFyZSAoZS5nLiB0aGUgaml0dGVyIG9mIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgb3IgdGhlIHByZXZpb3VzXG4gICAqIHdvcmxkIG1hdHJpY2VzIGl0IGtlZXBzKS4gVGhlIHN0cmF0ZWdpZXMgcmUtdXBsb2FkIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSB3aGVuIGl0IGNoYW5nZWQuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9ncHVJbnN0YW5jZURhdGFWZXJzaW9uKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19ncHVJbnN0YW5jZURhdGFWZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlcXVlc3RzIGFuIHVwbG9hZCBvZiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgaW4gdGhlIG5leHQgcHJlcmVuZGVyIHN0YWdlLiBVbmxpa2UgYSBjb21wb25lbnQgdXBkYXRlLCBpdCBkb2VzXG4gICAqIG5vdCByZS1ydW4gdGhlIGxvZ2ljIHN0YWdlIG9mIHRoZSBjb21wb25lbnRzLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9tYXJrR3B1SW5zdGFuY2VEYXRhRGlydHkoKTogdm9pZCB7XG4gICAgdGhpcy5fX2dwdUluc3RhbmNlRGF0YVZlcnNpb24rKztcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBtb3JwaCB3ZWlnaHRzIHVuaWZvcm0gYnVmZmVyIGFsc28gaG9sZHMgdGhlIGJsZW5kIHNoYXBlIHdlaWdodHMgb2YgdGhlIHByZXZpb3VzIGZyYW1lIChmb3IgdGhlXG4gICAqIG1vdGlvbiB2ZWN0b3JzIG9mIHRlbXBvcmFsIGFudGktYWxpYXNpbmcpLiBTZWUgYEJsZW5kU2hhcGVDb21wb25lbnQuX2dldE1vcnBoV2VpZ2h0c1ZlYzRDb3VudGAuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzUHJldmlvdXNNb3JwaFdlaWdodHNFbmFibGVkO1xuICB9XG5cbiAgLyoqXG4gICAqIE1ha2VzIHRoZSBtb3JwaCB3ZWlnaHRzIHVuaWZvcm0gYnVmZmVyIGhvbGQgdGhlIGJsZW5kIHNoYXBlIHdlaWdodHMgb2YgdGhlIHByZXZpb3VzIGZyYW1lIGFzIHdlbGwuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgY2Fubm90IGJlIHR1cm5lZCBvZmYgYWdhaW46IHRoZSBzaGFkZXJzIGNvbXBpbGVkIGFmdGVyd2FyZHMgZGVjbGFyZSB0aGUgbGFyZ2VyIGJ1ZmZlciwgYW5kIHRoZXkgbXVzdCBrZWVwXG4gICAqIHdvcmtpbmcgd2l0aCBpdC5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZW5hYmxlUHJldmlvdXNNb3JwaFdlaWdodHMoKTogdm9pZCB7XG4gICAgdGhpcy5fX2lzUHJldmlvdXNNb3JwaFdlaWdodHNFbmFibGVkID0gdHJ1ZTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgbG9nZ2VyKCkge1xuICAgIHJldHVybiB0aGlzLl9fbG9nZ2VyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNoYWRlciBwcm9ncmFtIGNhY2hlIGZvciB0aGlzIGVuZ2luZSBpbnN0YW5jZS5cbiAgICogVGhpcyBjYWNoZSBtYXBzIHNoYWRlciB0ZXh0IHRvIGNvbXBpbGVkIHNoYWRlciBwcm9ncmFtIFVJRHMuXG4gICAqIEVhY2ggZW5naW5lIGhhcyBpdHMgb3duIGNhY2hlIHRvIHByZXZlbnQgY3Jvc3MtY29udGFtaW5hdGlvbiBiZXR3ZWVuIFdlYkdMIGNvbnRleHRzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHB1YmxpYyBnZXQgc2hhZGVyUHJvZ3JhbUNhY2hlKCk6IE1hcDxzdHJpbmcsIG51bWJlcj4ge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyUHJvZ3JhbUNhY2hlO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBRUEsU0FBUyxlQUFlO0FBS3hCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsNkJBQTZCO0FBQ3RDLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMseUJBQXlCO0FBQ2xDLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsOEJBQThCO0FBQ3ZDLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMsK0JBQStCO0FBQ3hDLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsaUNBQWlDO0FBQzFDLFNBQVMsY0FBYztBQUN2QixTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLDRCQUE0QjtBQUNyQyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLGtCQUFrQjtBQUMzQixTQUFTLHVCQUFpRDtBQUMxRCxTQUFTLG9CQUFvQjtBQUM3QixTQUFTLGlCQUFpQjtBQUUxQixTQUFTLHFCQUFxQjtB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dkIsV0FBTyxLQUFLOUI7QUFBQSxFQUNkO0FBQUEsRUFFQSxJQUFXLFNBQVM7QUFDbEIsV0FBTyxLQUFLZ0I7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLElBQUksMEJBQWtDO0FBQ3BDLFdBQU8sS0FBS0w7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSw0QkFBa0M7QUFDaEMsU0FBS0E7QUFBQSxFQUNQO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLGlDQUEwQztBQUM1QyxXQUFPLEtBQUtDO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBV0EsOEJBQW9DO0FBQ2xDLFNBQUtBLEtBQWtDO0FBQUEsRUFDekM7QUFBQSxFQUVBLElBQVcsU0FBUztBQUNsQixXQUFPLEtBQUtLO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsSUFBVyxxQkFBMEM7QUFDbkQsV0FBTyxLQUFLSjtBQUFBLEVBQ2Q7QUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUExNkNhLFFBc0JKLG1CQUFtQjtBQXRCZixRQThDSWMsS0FBb0Msb0JBQUksSUFBSTtBQTlDaEQsUUErQ0lULEtBQWdCO0FBL0NwQixRQWt5Q2FtQyxLQUN0QjtBQW55Q0csSUFBTSxTQUFOOyIsCiAgIm5hbWVzIjogWyJfX3Byb2Nlc3NBcHByb2FjaCIsICJfX2VuZ2luZVN0YXRlIiwgIl9fcmVuZGVyUGFzc1RpY2tDb3VudCIsICJfX2FuaW1hdGlvbkZyYW1lSWQiLCAiX19hcmdzIiwgIl9fbGlnaHRDbHVzdGVyU3lzdGVtIiwgIl9faXNMaWdodENsdXN0ZXJTeXN0ZW1Mb2FkZWQiLCAiX19pc0Rlc3Ryb3llZCIsICJfX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdFByaW1pdGl2ZUNvdW50IiwgIl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbiIsICJfX2lzUHJldmlvdXNNb3JwaFdlaWdodHNFbmFibGVkIiwgIl9fc2hhZGVyUHJvZ3JhbUNhY2hlIiwgIl9fZ3B1VGltZXJFbmFibGVkIiwgIl9fZW5naW5lVWlkIiwgIl9fY29uZmlnIiwgIl9fbG9nZ2VyIiwgIl9fZW5naW5lQ291bnQiLCAiX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSIsICJfX2NvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5IiwgIl9fY29tcG9uZW50UmVwb3NpdG9yeSIsICJfX2VudGl0eVJlcG9zaXRvcnkiLCAiX19tYXRlcmlhbFJlcG9zaXRvcnkiLCAiX19tZW1vcnlNYW5hZ2VyIiwgIl9faW5pdFhSU3lzdGVtcyIsICJfX2dsb2JhbERhdGFSZXBvc2l0b3J5IiwgIl9fZW5naW5lcyIsICJfX3JlbmRlckxvb3BGdW5jIiwgIl9fZGVzdHJveVJlc291cmNlcyIsICJfX2R1bW15VGV4dHVyZXMiLCAiX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkiLCAiX19jbGVhbnVwQ29tcG9uZW50UnVudGltZUhvb2tzIiwgIl9fd2ViZ2xHcHVUaW1lciIsICJfX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0byIsICJfX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0byIsICJfX2dldEFuaW1hdGlvbkZyYW1lT2JqZWN0IiwgIl9fYW5pbWF0aW9uRnJhbWVPYmplY3QiLCAiX193ZWJYUlN5c3RlbSIsICJfX3dlYkFSU3lzdGVtIiwgIl9fYmVnaW5HcHVUaW1lciIsICJfX3Byb2Nlc3NDb21wb25lbnRSdW50aW1lSG9va3NCZWdpbkZyYW1lIiwgIl9fZW5kR3B1VGltZXIiLCAiX19nZXRXZWJHTEdwdVRpbWVyIiwgIl9fd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkiLCAiX19wcm9jZXNzUmVuZGVyUGFzc1dlYkdQVSIsICJfX3JlbmRlck1lc2hlc1dlYkdQVSIsICJfX3JlbmRlckRlZmVycmVkRWZmZWtzZWVyRWZmZWN0c0FmdGVyUmVzb2x2ZVdlYkdQVSIsICJfX2lzQ29tcG9uZW50UnVudGltZUhvb2tEaXJ0eSIsICJfX3Byb2Nlc3NDb21wb25lbnRSdW50aW1lSG9va3NNYXJrVXBkYXRlZCIsICJfX2Rpc3BsYXlSbkluZm8iLCAiX19yZWdpc3RlckNvcmVDb21wb25lbnRDbGFzc2VzIiwgImFkZEZlYXR1cmUiLCAiX194ck5vdEVuYWJsZWRNZXNzYWdlIiwgIl9fbGlnaHRDbHVzdGVyU3lzdGVtUHJvbWlzZSJdCn0K
