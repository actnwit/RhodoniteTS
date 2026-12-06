// src/foundation/system/Engine.ts
import { VERSION } from "../../version.js";
import { _cleanupWebGLStatesCacheForEngine } from "../../webgl/WebGLStrategyCommonMethod.js";
import { CameraComponent } from "../components/Camera/CameraComponent.js";
import { createCameraEntity } from "../components/Camera/createCameraEntity.js";
import { LightComponent } from "../components/Light/LightComponent.js";
import { MeshComponent } from "../components/Mesh/MeshComponent.js";
import { MeshRendererComponent } from "../components/MeshRenderer/MeshRendererComponent.js";
import { SceneGraphComponent } from "../components/SceneGraph/SceneGraphComponent.js";
import { SkeletalComponent } from "../components/Skeletal/SkeletalComponent.js";
import { TransformComponent } from "../components/Transform/TransformComponent.js";
import { Component } from "../core/Component.js";
import { ComponentMemoryRegistry } from "../core/ComponentMemoryRegistry.js";
import { ComponentRepository } from "../core/ComponentRepository.js";
import { _getComponentRuntimeHooks } from "../core/ComponentRuntimeHooks.js";
import { Config } from "../core/Config.js";
import { EntityRepository } from "../core/EntityRepository.js";
import { GlobalDataRepository } from "../core/GlobalDataRepository.js";
import { MemoryManager } from "../core/MemoryManager.js";
import { RnObject } from "../core/RnObject.js";
import { CameraType } from "../definitions/CameraType.js";
import { ProcessStage } from "../definitions/ProcessStage.js";
import { RenderBackend } from "../definitions/RenderBackend.js";
import { Primitive } from "../geometry/Primitive.js";
import { _cleanupGizmosForEngine } from "../gizmos/GizmoRegistry.js";
import { _cleanupRenderPassHelperForEngine } from "../helpers/RenderPassHelper.js";
import { AbstractMaterialContent } from "../materials/core/AbstractMaterialContent.js";
import { DummyTextures } from "../materials/core/DummyTextures.js";
import { MaterialRepository } from "../materials/core/MaterialRepository.js";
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
var _Engine = class _Engine extends RnObject {
  constructor(renderBackend, cgApiResourceRepository, maxGPUDataStorageSize, config, rnXRModule) {
    super();
    this.lB = RenderBackend.None;
    this.nB = new EngineState();
    this.oB = 0;
    this.dB = -1;
    this.sB = [];
    this.wB = new LightClusterSystemStub();
    this.CB = false;
    this.g = false;
    this.zB = -1;
    this.Lc = -1;
    this.AB = -1;
    this.Mc = -1;
    this.DB = 0;
    this.EB = false;
    /** Shader program cache map for this engine instance. Maps shader text to program UIDs. */
    this.LB = /* @__PURE__ */ new Map();
    this.iB = false;
    this.HB = -1;
    this.gB = config != null ? config : new Config();
    this.yB = new Logger();
    this.yB.logLevel = this.gB.logLevel;
    this.HB = _Engine.GB;
    this.lB = renderBackend;
    this.mB = cgApiResourceRepository;
    this.uB = new ComponentMemoryRegistry();
    this.tB = new ComponentRepository(this);
    this.Ze = new EntityRepository(this);
    this.vB = new MaterialRepository();
    this.Gi = MemoryManager.createInstanceIfNotCreated(this, maxGPUDataStorageSize);
    if (rnXRModule != null) {
      this.IB(rnXRModule);
    }
    this.qB = GlobalDataRepository.init(this);
    _Engine.GB++;
  }
  get engineUid() {
    return this.HB;
  }
  static getEngine(objectUid) {
    const engine = _Engine.FB.get(objectUid);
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
    this.pB = void 0;
    this.sB = [];
    this.rA();
  }
  /**
   * Internal method that performs the actual resource cleanup.
   * Called after the render loop has fully stopped.
   */
  rA() {
    var _a, _b;
    this.g = true;
    this.vB._makeShaderInvalidateToAllMaterials();
    const entities = this.Ze._getEntities();
    for (const entity of entities) {
      this.Ze.deleteEntity(entity.entityUID);
    }
    if (Is.exist(this.hB)) {
      this.hB.destroy();
      this.hB = void 0;
    }
    if (Is.exist(this.fB)) {
      this.fB.clearCache();
      try {
        const deviceWrapper = this.fB.getWebGpuDeviceWrapper();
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
    this.MB();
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
    (_b = this.cB) == null ? void 0 : _b.destroy();
    this.uB.destroy();
    this.jB = void 0;
    this.kB = void 0;
    this.oB = 0;
    this.zB = -1;
    this.Lc = -1;
    this.AB = -1;
    _Engine.FB.delete(this.objectUID);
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
    this.pB = renderLoopFunc;
    this.sB = args;
    if (this.dB !== -1) {
      this.stopRenderLoop();
    }
    const animationFrameObject = this.JB();
    this.rB = animationFrameObject;
    const requestAnimationFrame = animationFrameObject.requestAnimationFrame.bind(animationFrameObject);
    const webXRSystem = this.bB;
    const webARSystem = this.eB;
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
      this.dB = requestAnimationFrame(__renderLoopFunc);
    });
    this.dB = requestAnimationFrame(__renderLoopFunc);
  }
  JB() {
    let animationFrameObject = window;
    const webXRSystem = this.bB;
    const webARSystem = this.eB;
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
    const animationFrameObject = (_a = this.rB) != null ? _a : this.JB();
    if (this.dB !== -1) {
      animationFrameObject.cancelAnimationFrame(this.dB);
    }
    this.dB = -1;
    this.rB = void 0;
  }
  /**
   * Restart a render loop.
   */
  restartRenderLoop() {
    if (this.pB != null) {
      this.startRenderLoop(this.pB, ...this.sB);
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
    if (Is.not.exist(this.jB)) {
      const expression = new Expression();
      const renderPassInit = new RenderPass(this);
      renderPassInit.toClearColorBuffer = true;
      renderPassInit.toClearDepthBuffer = true;
      renderPassInit.clearColor = clearColor;
      const renderPassMain = new RenderPass(this);
      expression.addRenderPasses([renderPassInit, renderPassMain]);
      this.jB = expression;
      this.kB = renderPassMain;
    }
    this.kB.clearEntities();
    const entities = this.Ze._getEntities();
    this.kB.addEntities(entities);
    this.process([this.jB]);
  }
  process(value) {
    const frameRenderer = this.cB;
    const gpuTimerEnabled = this.iB;
    if (gpuTimerEnabled) {
      frameRenderer == null ? void 0 : frameRenderer.beginGpuTimer();
    }
    Time._processBegin(this);
    this.NB();
    if (!this.CB && LightComponent.getUpdateCount(this) > 0) {
      this._requestLightClusterSystem();
    }
    let expressions = value;
    if (value instanceof Frame) {
      expressions = value.expressions;
    }
    if (CameraComponent.getCurrent(this) === Component.InvalidObjectUID) {
      _Engine.createCamera(this);
    }
    const time = this.qB.getValue("time", 0);
    time._v[0] = Time.timeFromSystemStart;
    this.OB(expressions);
    Time._processEnd();
    if (gpuTimerEnabled) {
      frameRenderer == null ? void 0 : frameRenderer.endGpuTimer();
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
    return this.iB;
  }
  set gpuTimerEnabled(flag) {
    this.iB = flag;
  }
  /**
   * Whether the GPU time can be measured in this environment.
   * Browsers may not expose GPU timer queries (e.g. for privacy reasons or on some platforms).
   */
  get isGpuTimerSupported() {
    var _a, _b;
    return (_b = (_a = this.cB) == null ? void 0 : _a.isGpuTimerSupported) != null ? _b : false;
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
    var _a;
    if (!this.iB) {
      return void 0;
    }
    return (_a = this.cB) == null ? void 0 : _a.lastGpuTimeMilliseconds;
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
    if (!this.iB) {
      return void 0;
    }
    return (_a = this.cB) == null ? void 0 : _a.lastPassGpuTimesMilliseconds;
  }
  /**
   * Runs the process stages of the components. The frame renderer of the backend runs the Render stage; the
   * other stages run only when a component changed since the last frame, or when the frame renderer requires them.
   */
  OB(expressions) {
    const frameRenderer = this.cB;
    const componentTids = this.tB.getComponentTIDs();
    for (const stage of Component._processStages) {
      if (stage === ProcessStage.Render) {
        if (frameRenderer != null) {
          this.oB = frameRenderer.render(expressions, this.oB);
        }
      } else if ((frameRenderer == null ? void 0 : frameRenderer.requiresNonRenderStages) === true || MeshRendererComponent.hasPendingLoad || this.PB() || TransformComponent.getUpdateCount(this) !== this.Lc || CameraComponent.getCurrentCameraUpdateCount(this) !== this.zB || Primitive.getPrimitiveCount() !== this.AB || LightComponent.getUpdateCount(this) !== this.Mc) {
        const commonMethodName = `common_${stage.methodName}`;
        for (const componentTid of componentTids) {
          const componentClass = ComponentRepository.getComponentClass(componentTid);
          const componentClass_commonMethod = componentClass[commonMethodName];
          if (componentClass_commonMethod) {
            componentClass_commonMethod({
              renderBackend: this.lB,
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
      if (stage === ProcessStage.Logic) {
        SceneGraphComponent._updateTransformGizmosByCameraChange(this);
        LightComponent._updateLightGizmosByCameraChange(this);
      }
    }
    this.zB = CameraComponent.getCurrentCameraUpdateCount(this);
    this.QB();
    this.Lc = TransformComponent.getUpdateCount(this);
    this.AB = Primitive.getPrimitiveCount();
    this.Mc = LightComponent.getUpdateCount(this);
  }
  NB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.beginFrame) == null ? void 0 : _a.call(hooks, this);
    }
  }
  PB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      if (((_a = hooks.isDirty) == null ? void 0 : _a.call(hooks, this)) === true) {
        return true;
      }
    }
    return false;
  }
  QB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.markUpdated) == null ? void 0 : _a.call(hooks, this);
    }
  }
  MB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.cleanup) == null ? void 0 : _a.call(hooks, this);
    }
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
  RB() {
    console.log(
      `%cRhodonite%cWeb3D Library%c %cversion%c${VERSION.version}%c %cbranch%c${VERSION.branch}%c %cmode%c${this.lB.str}`,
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
   *   backend: Rn.RenderBackend.WebGL2,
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
  static SB() {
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
    if (desc.backend !== RenderBackend.None && desc.backend !== RenderBackend.WebGL2 && desc.backend !== RenderBackend.WebGPU) {
      const value = (_b = (_a = desc.backend) == null ? void 0 : _a.str) != null ? _b : String(desc.backend);
      throw new Error(
        `Unsupported render backend "${value}". The "Uniform" and "DataTexture" modes were removed. Use RenderBackend.WebGL2 ("WebGL2") or RenderBackend.WebGPU ("WebGPU").`
      );
    }
    if (desc.backend === RenderBackend.WebGL2 && typeof __RN_WEBGL__ !== "undefined" && !__RN_WEBGL__) {
      throw new Error("RenderBackend.WebGL2 is unavailable: this build was bundled with __RN_WEBGL__ = false.");
    }
    if (desc.backend === RenderBackend.WebGPU && typeof __RN_WEBGPU__ !== "undefined" && !__RN_WEBGPU__) {
      throw new Error("RenderBackend.WebGPU is unavailable: this build was bundled with __RN_WEBGPU__ = false.");
    }
    _Engine.SB();
    const rnXRModule = ((_c = desc.xr) != null ? _c : _Engine._loadXRByDefault) ? await ModuleManager.getInstance().loadModule("xr") : void 0;
    let maxGPUDataStorageSize = 0;
    let cgApiResourceRepository;
    let gpuIdentity;
    if (desc.backend === RenderBackend.WebGPU) {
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
    } else if (desc.backend === RenderBackend.WebGL2) {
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
    const engine = new _Engine(desc.backend, cgApiResourceRepository, maxGPUDataStorageSize, desc.config, rnXRModule);
    engine.nB.currentRenderBackend = desc.backend;
    engine.gB.eventTargetDom = (_f = engine.gB.eventTargetDom) != null ? _f : desc.canvas;
    if (desc.backend === RenderBackend.WebGPU) {
      engine.fB = cgApiResourceRepository;
      const webgpuModule = ModuleManager.getInstance().getModule("webgpu");
      engine.cB = new webgpuModule.WebGpuFrameRenderer(engine);
    }
    if (desc.backend === RenderBackend.WebGL2) {
      engine.BB = cgApiResourceRepository;
      const webglModule = ModuleManager.getInstance().getModule("webgl");
      engine.cB = new webglModule.WebGLFrameRenderer(engine);
    }
    engine.mB = cgApiResourceRepository;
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
      engine.RB();
    }
    const globalDataRepository = engine.qB;
    globalDataRepository.initialize(desc.backend);
    if (desc.canvas != null && desc.backend === RenderBackend.WebGL2) {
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
    engine.hB = await DummyTextures.init(engine);
    engine.nB.viewportAspectRatio = desc.canvas != null ? desc.canvas.width / desc.canvas.height : 1;
    return engine;
  }
  get renderBackend() {
    return this.lB;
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
    return this.mB.currentWebGLContextWrapper;
  }
  get entityRepository() {
    return this.Ze;
  }
  get componentRepository() {
    return this.tB;
  }
  get componentMemoryRegistry() {
    return this.uB;
  }
  /**
   * The WebXR (VR) system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webXRSystem() {
    if (this.bB == null) {
      throw new Error(_Engine.KB);
    }
    return this.bB;
  }
  /**
   * The WebAR system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webARSystem() {
    if (this.eB == null) {
      throw new Error(_Engine.KB);
    }
    return this.eB;
  }
  /** Whether the XR support (WebXR and WebAR systems) is enabled. */
  get isXREnabled() {
    return this.bB != null;
  }
  /**
   * The WebXR system, or undefined when the XR support is not enabled.
   * Internal code uses it so that rendering without XR never needs the XR module.
   * @internal
   */
  get _webXRSystemIfEnabled() {
    return this.bB;
  }
  /**
   * The WebAR system, or undefined when the XR support is not enabled.
   * @internal
   */
  get _webARSystemIfEnabled() {
    return this.eB;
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
    if (this.bB == null) {
      const rnXRModule = await ModuleManager.getInstance().loadModule("xr");
      if (this.bB == null) {
        this.IB(rnXRModule);
      }
    }
    return this.bB;
  }
  IB(rnXRModule) {
    this.bB = rnXRModule.WebXRSystem.init(this);
    this.eB = rnXRModule.WebARSystem.init(this);
  }
  get memoryManager() {
    return this.Gi;
  }
  get globalDataRepository() {
    return this.qB;
  }
  /**
   * Starts loading the light cluster system. Called when the first light is added; applications without lights
   * never download it.
   * @internal
   */
  _requestLightClusterSystem() {
    if (this.g || this.xB != null) {
      return;
    }
    this.xB = import("../renderer/lightCluster/LightClusterSystem.js").then(({ LightClusterSystem }) => {
      if (this.g) {
        return;
      }
      this.wB = new LightClusterSystem(this);
      this.CB = true;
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
    await this.xB;
    return this.wB;
  }
  /**
   * The system that builds the light lists of Clustered Forward rendering.
   */
  get lightClusterSystem() {
    return this.wB;
  }
  get materialRepository() {
    return this.vB;
  }
  get webglResourceRepository() {
    return this.BB;
  }
  get cgApiResourceRepository() {
    return this.mB;
  }
  get webGpuResourceRepository() {
    return this.fB;
  }
  get dummyTextures() {
    return this.hB;
  }
  get engineState() {
    return this.nB;
  }
  get config() {
    return this.gB;
  }
  /**
   * A version that is incremented when the GPU instance data was written outside the component update
   * counts that the rendering strategies compare (e.g. the jitter of temporal anti-aliasing or the previous
   * world matrices it keeps). The strategies re-upload the GPU instance data when it changed.
   *
   * @internal
   */
  get _gpuInstanceDataVersion() {
    return this.DB;
  }
  /**
   * Requests an upload of the GPU instance data in the next prerender stage. Unlike a component update, it does
   * not re-run the logic stage of the components.
   *
   * @internal
   */
  _markGpuInstanceDataDirty() {
    this.DB++;
  }
  /**
   * Whether the morph weights uniform buffer also holds the blend shape weights of the previous frame (for the
   * motion vectors of temporal anti-aliasing). See `BlendShapeComponent._getMorphWeightsVec4Count`.
   *
   * @internal
   */
  get _isPreviousMorphWeightsEnabled() {
    return this.EB;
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
    this.EB = true;
  }
  get logger() {
    return this.yB;
  }
  /**
   * Gets the shader program cache for this engine instance.
   * This cache maps shader text to compiled shader program UIDs.
   * Each engine has its own cache to prevent cross-contamination between WebGL contexts.
   * @internal
   */
  get shaderProgramCache() {
    return this.LB;
  }
};
/**
 * Whether `Engine.init` loads the XR support when `EngineInitDescription.xr` is omitted.
 * The default `Rn` namespace export sets it to true for compatibility.
 * @internal
 */
_Engine._loadXRByDefault = false;
_Engine.FB = /* @__PURE__ */ new Map();
_Engine.GB = 0;
_Engine.KB = "The XR support is not enabled. Initialize the engine with Engine.init({ xr: true }) or call await engine.enableXR() first. The default Rn namespace export enables it automatically.";
var Engine = _Engine;
export {
  Engine
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBCeXRlLCBJbmRleCwgT2JqZWN0VUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgVkVSU0lPTiB9IGZyb20gJy4uLy4uL3ZlcnNpb24nO1xuaW1wb3J0IHR5cGUgeyBSbldlYkdMIH0gZnJvbSAnLi4vLi4vd2ViZ2wvbWFpbic7XG5pbXBvcnQgdHlwZSB7IFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vd2ViZ2wvV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgX2NsZWFudXBXZWJHTFN0YXRlc0NhY2hlRm9yRW5naW5lIH0gZnJvbSAnLi4vLi4vd2ViZ2wvV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZCc7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR3B1IH0gZnJvbSAnLi4vLi4vd2ViZ3B1L21haW4nO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVEZXZpY2VXcmFwcGVyIH0gZnJvbSAnLi4vLi4vd2ViZ3B1L1dlYkdwdURldmljZVdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi8uLi93ZWJncHUvV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgUm5YUiB9IGZyb20gJy4uLy4uL3hyL21haW4nO1xuaW1wb3J0IHR5cGUgeyBXZWJBUlN5c3RlbSB9IGZyb20gJy4uLy4uL3hyL1dlYkFSU3lzdGVtJztcbmltcG9ydCB0eXBlIHsgV2ViWFJTeXN0ZW0gfSBmcm9tICcuLi8uLi94ci9XZWJYUlN5c3RlbSc7XG5pbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHsgY3JlYXRlQ2FtZXJhRW50aXR5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9DYW1lcmEvY3JlYXRlQ2FtZXJhRW50aXR5JztcbmltcG9ydCB7IExpZ2h0Q29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9MaWdodC9MaWdodENvbXBvbmVudCc7XG5pbXBvcnQgeyBNZXNoQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9NZXNoL01lc2hDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaFJlbmRlcmVyQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50JztcbmltcG9ydCB7IFNjZW5lR3JhcGhDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL1NjZW5lR3JhcGgvU2NlbmVHcmFwaENvbXBvbmVudCc7XG5pbXBvcnQgeyBTa2VsZXRhbENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvU2tlbGV0YWwvU2tlbGV0YWxDb21wb25lbnQnO1xuaW1wb3J0IHsgVHJhbnNmb3JtQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9UcmFuc2Zvcm0vVHJhbnNmb3JtQ29tcG9uZW50JztcbmltcG9ydCB7IENvbXBvbmVudCB9IGZyb20gJy4uL2NvcmUvQ29tcG9uZW50JztcbmltcG9ydCB7IENvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5IH0gZnJvbSAnLi4vY29yZS9Db21wb25lbnRNZW1vcnlSZWdpc3RyeSc7XG5pbXBvcnQgeyBDb21wb25lbnRSZXBvc2l0b3J5IH0gZnJvbSAnLi4vY29yZS9Db21wb25lbnRSZXBvc2l0b3J5JztcbmltcG9ydCB7IF9nZXRDb21wb25lbnRSdW50aW1lSG9va3MgfSBmcm9tICcuLi9jb3JlL0NvbXBvbmVudFJ1bnRpbWVIb29rcyc7XG5pbXBvcnQgeyBDb25maWcgfSBmcm9tICcuLi9jb3JlL0NvbmZpZyc7XG5pbXBvcnQgeyBFbnRpdHlSZXBvc2l0b3J5IH0gZnJvbSAnLi4vY29yZS9FbnRpdHlSZXBvc2l0b3J5JztcbmltcG9ydCB7IEdsb2JhbERhdGFSZXBvc2l0b3J5IH0gZnJvbSAnLi4vY29yZS9HbG9iYWxEYXRhUmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBNZW1vcnlNYW5hZ2VyIH0gZnJvbSAnLi4vY29yZS9NZW1vcnlNYW5hZ2VyJztcbmltcG9ydCB7IFJuT2JqZWN0IH0gZnJvbSAnLi4vY29yZS9Sbk9iamVjdCc7XG5pbXBvcnQgeyBDYW1lcmFUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ2FtZXJhVHlwZSc7XG5pbXBvcnQgeyBQcm9jZXNzU3RhZ2UgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Qcm9jZXNzU3RhZ2UnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCwgdHlwZSBSZW5kZXJCYWNrZW5kRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB7IF9jbGVhbnVwR2l6bW9zRm9yRW5naW5lIH0gZnJvbSAnLi4vZ2l6bW9zL0dpem1vUmVnaXN0cnknO1xuaW1wb3J0IHR5cGUgeyBJU2NlbmVHcmFwaEVudGl0eSB9IGZyb20gJy4uL2hlbHBlcnMvRW50aXR5SGVscGVyJztcbmltcG9ydCB7IF9jbGVhbnVwUmVuZGVyUGFzc0hlbHBlckZvckVuZ2luZSB9IGZyb20gJy4uL2hlbHBlcnMvUmVuZGVyUGFzc0hlbHBlcic7XG5pbXBvcnQgeyBBYnN0cmFjdE1hdGVyaWFsQ29udGVudCB9IGZyb20gJy4uL21hdGVyaWFscy9jb3JlL0Fic3RyYWN0TWF0ZXJpYWxDb250ZW50JztcbmltcG9ydCB7IER1bW15VGV4dHVyZXMgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9EdW1teVRleHR1cmVzJztcbmltcG9ydCB7IE1hdGVyaWFsUmVwb3NpdG9yeSB9IGZyb20gJy4uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IFNjYWxhciB9IGZyb20gJy4uL21hdGgvU2NhbGFyJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjMnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uL21pc2MvSXMnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgVGltZSB9IGZyb20gJy4uL21pc2MvVGltZSc7XG5pbXBvcnQgeyBfZ2V0UGh5c2ljc0JhY2tlbmQgfSBmcm9tICcuLi9waHlzaWNzL1BoeXNpY3NCYWNrZW5kJztcbmltcG9ydCB7IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LCB0eXBlIElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB7IEV4cHJlc3Npb24gfSBmcm9tICcuLi9yZW5kZXJlci9FeHByZXNzaW9uJztcbmltcG9ydCB7IEZyYW1lIH0gZnJvbSAnLi4vcmVuZGVyZXIvRnJhbWUnO1xuaW1wb3J0IHR5cGUgeyBGcmFtZVJlbmRlcmVyIH0gZnJvbSAnLi4vcmVuZGVyZXIvRnJhbWVSZW5kZXJlcic7XG5pbXBvcnQgdHlwZSB7IElMaWdodENsdXN0ZXJTeXN0ZW0gfSBmcm9tICcuLi9yZW5kZXJlci9saWdodENsdXN0ZXIvTGlnaHRDbHVzdGVyU3lzdGVtU3R1Yic7XG5pbXBvcnQgeyBMaWdodENsdXN0ZXJTeXN0ZW1TdHViIH0gZnJvbSAnLi4vcmVuZGVyZXIvbGlnaHRDbHVzdGVyL0xpZ2h0Q2x1c3RlclN5c3RlbVN0dWInO1xuaW1wb3J0IHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHsgRW5naW5lU3RhdGUgfSBmcm9tICcuL0VuZ2luZVN0YXRlJztcbmltcG9ydCB7IGRldGVjdEdwdUlkZW50aXR5LCBmaW5kQ29tcHV0ZURlZm9ybWF0aW9uQnJva2VuR3B1LCB0eXBlIEdwdUlkZW50aXR5IH0gZnJvbSAnLi9HcHVEcml2ZXJXb3JrYXJvdW5kcyc7XG5pbXBvcnQgeyBNb2R1bGVNYW5hZ2VyIH0gZnJvbSAnLi9Nb2R1bGVNYW5hZ2VyJztcblxuLyoqXG4gKiBUaGUgYXJndW1lbnQgdHlwZSBmb3IgRW5naW5lLmluaXQoKSBtZXRob2QuXG4gKi9cbmludGVyZmFjZSBFbmdpbmVJbml0RGVzY3JpcHRpb24ge1xuICBiYWNrZW5kOiBSZW5kZXJCYWNrZW5kRW51bTtcbiAgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudDtcbiAgd2ViZ2xPcHRpb24/OiBXZWJHTENvbnRleHRBdHRyaWJ1dGVzO1xuICBub3RUb0Rpc3BsYXlSbkluZm9BdEluaXQ/OiBib29sZWFuO1xuICBjb25maWc/OiBDb25maWc7XG4gIC8qKlxuICAgKiBMb2FkcyB0aGUgV2ViWFIvV2ViQVIgc3VwcG9ydCAoYGVuZ2luZS53ZWJYUlN5c3RlbWAsIGBlbmdpbmUud2ViQVJTeXN0ZW1gKSBkdXJpbmcgaW5pdGlhbGl6YXRpb24uXG4gICAqIERlZmF1bHRzIHRvIGZhbHNlIGZvciBuYW1lZCBpbXBvcnRzLCBhbmQgdG8gdHJ1ZSB3aGVuIHRoZSBkZWZhdWx0IGBSbmAgbmFtZXNwYWNlIGV4cG9ydCBpcyB1c2VkLlxuICAgKiBJdCBjYW4gYWxzbyBiZSBlbmFibGVkIGxhdGVyIHdpdGggYGF3YWl0IGVuZ2luZS5lbmFibGVYUigpYC5cbiAgICovXG4gIHhyPzogYm9vbGVhbjtcbn1cblxuLyoqXG4gKiBUaGUgZW5naW5lIGNsYXNzIGlzIHRoZSBlbnRyeSBwb2ludCBvZiB0aGUgUmhvZG9uaXRlIGxpYnJhcnkuXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYFxuICogY29uc3QgZW5naW5lID0gYXdhaXQgUm4uRW5naW5lLmluaXQoe1xuICogICBiYWNrZW5kOiBSbi5SZW5kZXJCYWNrZW5kLldlYkdMMixcbiAqICAgY2FudmFzOiBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnd29ybGQnKSBhcyBIVE1MQ2FudmFzRWxlbWVudCxcbiAqIH0pO1xuICpcbiAqIC4uLiAoY3JlYXRlIHNvbWV0aGluZykgLi4uXG4gKlxuICogZW5naW5lLnN0YXJ0UmVuZGVyTG9vcCgodGltZSwgX215QXJnMSwgX215QXJnMikgPT4ge1xuICogICBlbmdpbmUucHJvY2VzcyhbZXhwcmVzc2lvbl0pO1xuICogfSwgbXlBcmcxLCBteUFyZzIpO1xuICogYGBgXG4gKi9cbmV4cG9ydCBjbGFzcyBFbmdpbmUgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgX19leHByZXNzaW9uRm9yUHJvY2Vzc0F1dG8/OiBFeHByZXNzaW9uO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvPzogUmVuZGVyUGFzcztcbiAgcHJpdmF0ZSBfX3JlbmRlckJhY2tlbmQ6IFJlbmRlckJhY2tlbmRFbnVtID0gUmVuZGVyQmFja2VuZC5Ob25lO1xuICBwcml2YXRlIF9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk6IElDR0FQSVJlc291cmNlUmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX3dlYmdsUmVzb3VyY2VSZXBvc2l0b3J5PzogV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk/OiBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX19lbmdpbmVTdGF0ZSA9IG5ldyBFbmdpbmVTdGF0ZSgpO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc1RpY2tDb3VudCA9IDA7XG4gIHByaXZhdGUgX19hbmltYXRpb25GcmFtZUlkID0gLTE7XG4gIC8qKiBUaGUgb2JqZWN0IChXaW5kb3cgb3IgWFJTZXNzaW9uKSB0aGF0IG93bnMgdGhlIGN1cnJlbnQgYW5pbWF0aW9uIGZyYW1lIGNhbGxiYWNrLiAqL1xuICBwcml2YXRlIF9fYW5pbWF0aW9uRnJhbWVPYmplY3Q/OiBXaW5kb3cgfCBYUlNlc3Npb247XG5cbiAgcHJpdmF0ZSBfX3JlbmRlckxvb3BGdW5jPzogKHRpbWU6IG51bWJlciwgLi4uYXJnczogYW55W10pID0+IHZvaWQ7XG4gIHByaXZhdGUgX19hcmdzOiB1bmtub3duW10gPSBbXTtcbiAgcHJpdmF0ZSBfX3dlYlhSU3lzdGVtPzogV2ViWFJTeXN0ZW07XG4gIHByaXZhdGUgX193ZWJBUlN5c3RlbT86IFdlYkFSU3lzdGVtO1xuICAvKipcbiAgICogV2hldGhlciBgRW5naW5lLmluaXRgIGxvYWRzIHRoZSBYUiBzdXBwb3J0IHdoZW4gYEVuZ2luZUluaXREZXNjcmlwdGlvbi54cmAgaXMgb21pdHRlZC5cbiAgICogVGhlIGRlZmF1bHQgYFJuYCBuYW1lc3BhY2UgZXhwb3J0IHNldHMgaXQgdG8gdHJ1ZSBmb3IgY29tcGF0aWJpbGl0eS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2xvYWRYUkJ5RGVmYXVsdCA9IGZhbHNlO1xuICBwcml2YXRlIF9fZW50aXR5UmVwb3NpdG9yeTogRW50aXR5UmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX2NvbXBvbmVudFJlcG9zaXRvcnk6IENvbXBvbmVudFJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX19jb21wb25lbnRNZW1vcnlSZWdpc3RyeTogQ29tcG9uZW50TWVtb3J5UmVnaXN0cnk7XG4gIHByaXZhdGUgX19tZW1vcnlNYW5hZ2VyPzogTWVtb3J5TWFuYWdlcjtcbiAgcHJpdmF0ZSBfX21hdGVyaWFsUmVwb3NpdG9yeTogTWF0ZXJpYWxSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fZ2xvYmFsRGF0YVJlcG9zaXRvcnk6IEdsb2JhbERhdGFSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fbGlnaHRDbHVzdGVyU3lzdGVtOiBJTGlnaHRDbHVzdGVyU3lzdGVtID0gbmV3IExpZ2h0Q2x1c3RlclN5c3RlbVN0dWIoKTtcbiAgcHJpdmF0ZSBfX2xpZ2h0Q2x1c3RlclN5c3RlbVByb21pc2U/OiBQcm9taXNlPHZvaWQ+O1xuICBwcml2YXRlIF9faXNMaWdodENsdXN0ZXJTeXN0ZW1Mb2FkZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2lzRGVzdHJveWVkID0gZmFsc2U7XG4gIHByaXZhdGUgX19jb25maWc6IENvbmZpZztcbiAgcHJpdmF0ZSBfX2xvZ2dlcjogTG9nZ2VyO1xuICBwcml2YXRlIF9fZHVtbXlUZXh0dXJlcz86IER1bW15VGV4dHVyZXM7XG4gIHByaXZhdGUgX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0UHJpbWl0aXZlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbiA9IDA7XG4gIHByaXZhdGUgX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZCA9IGZhbHNlO1xuICAvKiogU2hhZGVyIHByb2dyYW0gY2FjaGUgbWFwIGZvciB0aGlzIGVuZ2luZSBpbnN0YW5jZS4gTWFwcyBzaGFkZXIgdGV4dCB0byBwcm9ncmFtIFVJRHMuICovXG4gIHByaXZhdGUgX19zaGFkZXJQcm9ncmFtQ2FjaGU6IE1hcDxzdHJpbmcsIG51bWJlcj4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19ncHVUaW1lckVuYWJsZWQgPSBmYWxzZTtcbiAgLyoqIFJ1bnMgdGhlIFJlbmRlciBzdGFnZTsgdW5kZWZpbmVkIGZvciBSZW5kZXJCYWNrZW5kLk5vbmUuICovXG4gIHByaXZhdGUgX19mcmFtZVJlbmRlcmVyPzogRnJhbWVSZW5kZXJlcjtcbiAgcHJpdmF0ZSBzdGF0aWMgX19lbmdpbmVzOiBNYXA8T2JqZWN0VUlELCBFbmdpbmU+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXRpYyBfX2VuZ2luZUNvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX2VuZ2luZVVpZDogSW5kZXggPSAtMTtcblxuICBwcml2YXRlIGNvbnN0cnVjdG9yKFxuICAgIHJlbmRlckJhY2tlbmQ6IFJlbmRlckJhY2tlbmRFbnVtLFxuICAgIGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5OiBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnksXG4gICAgbWF4R1BVRGF0YVN0b3JhZ2VTaXplOiBCeXRlLFxuICAgIGNvbmZpZz86IENvbmZpZyxcbiAgICByblhSTW9kdWxlPzogUm5YUlxuICApIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19jb25maWcgPSBjb25maWcgPz8gbmV3IENvbmZpZygpO1xuICAgIHRoaXMuX19sb2dnZXIgPSBuZXcgTG9nZ2VyKCk7XG4gICAgdGhpcy5fX2xvZ2dlci5sb2dMZXZlbCA9IHRoaXMuX19jb25maWcubG9nTGV2ZWw7XG4gICAgdGhpcy5fX2VuZ2luZVVpZCA9IEVuZ2luZS5fX2VuZ2luZUNvdW50O1xuICAgIHRoaXMuX19yZW5kZXJCYWNrZW5kID0gcmVuZGVyQmFja2VuZDtcbiAgICB0aGlzLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICB0aGlzLl9fY29tcG9uZW50TWVtb3J5UmVnaXN0cnkgPSBuZXcgQ29tcG9uZW50TWVtb3J5UmVnaXN0cnkoKTtcbiAgICB0aGlzLl9fY29tcG9uZW50UmVwb3NpdG9yeSA9IG5ldyBDb21wb25lbnRSZXBvc2l0b3J5KHRoaXMpO1xuICAgIHRoaXMuX19lbnRpdHlSZXBvc2l0b3J5ID0gbmV3IEVudGl0eVJlcG9zaXRvcnkodGhpcyk7XG4gICAgdGhpcy5fX21hdGVyaWFsUmVwb3NpdG9yeSA9IG5ldyBNYXRlcmlhbFJlcG9zaXRvcnkoKTtcbiAgICB0aGlzLl9fbWVtb3J5TWFuYWdlciA9IE1lbW9yeU1hbmFnZXIuY3JlYXRlSW5zdGFuY2VJZk5vdENyZWF0ZWQodGhpcywgbWF4R1BVRGF0YVN0b3JhZ2VTaXplKTtcbiAgICAvLyBUaGUgWFIgc3lzdGVtcyBjcmVhdGUgdGhlaXIgdmlld2VyIGFuZCBjYW1lcmEgZW50aXRpZXMsIHNvIHRoZXkgYXJlIGluaXRpYWxpemVkIGF0IHRoZSBzYW1lIHBvaW50IGFzXG4gICAgLy8gYmVmb3JlIHRoZSBYUiBzdXBwb3J0IGJlY2FtZSBvcHRpb25hbDsgZW50aXR5IGFuZCBjb21wb25lbnQgSURzIHN0YXkgdW5jaGFuZ2VkIHdoZW4gaXQgaXMgZW5hYmxlZC5cbiAgICBpZiAocm5YUk1vZHVsZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9faW5pdFhSU3lzdGVtcyhyblhSTW9kdWxlKTtcbiAgICB9XG4gICAgdGhpcy5fX2dsb2JhbERhdGFSZXBvc2l0b3J5ID0gR2xvYmFsRGF0YVJlcG9zaXRvcnkuaW5pdCh0aGlzKTtcbiAgICBFbmdpbmUuX19lbmdpbmVDb3VudCsrO1xuICB9XG5cbiAgcHVibGljIGdldCBlbmdpbmVVaWQoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmVVaWQ7XG4gIH1cblxuICBwdWJsaWMgc3RhdGljIGdldEVuZ2luZShvYmplY3RVaWQ6IE9iamVjdFVJRCkge1xuICAgIGNvbnN0IGVuZ2luZSA9IEVuZ2luZS5fX2VuZ2luZXMuZ2V0KG9iamVjdFVpZCk7XG4gICAgaWYgKElzLm5vdC5leGlzdChlbmdpbmUpKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gZW5naW5lO1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIHRoZSBlbmdpbmUgYW5kIHJlbGVhc2VzIGFsbCBhc3NvY2lhdGVkIHJlc291cmNlcy5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgYSBjb21wcmVoZW5zaXZlIGNsZWFudXAgb2YgYWxsIGVuZ2luZSByZXNvdXJjZXMgaW5jbHVkaW5nOlxuICAgKiAtIFN0b3BwaW5nIHRoZSByZW5kZXIgbG9vcFxuICAgKiAtIEludmFsaWRhdGluZyBhbGwgc2hhZGVyIGNhY2hlcyBpbiBtYXRlcmlhbHNcbiAgICogLSBEZWxldGluZyBhbGwgZW50aXRpZXMgYW5kIHRoZWlyIGNvbXBvbmVudHNcbiAgICogLSBEZXN0cm95aW5nIGFsbCB0ZXh0dXJlcyAoaW5jbHVkaW5nIGR1bW15IHRleHR1cmVzKVxuICAgKiAtIENsZWFyaW5nIG1hdGVyaWFsIHJlcG9zaXRvcnkgZGF0YVxuICAgKiAtIFJlbGVhc2luZyBHUFUgcmVzb3VyY2VzIChXZWJHTC9XZWJHUFUpXG4gICAqIC0gQ2xlYXJpbmcgbWVtb3J5IG1hbmFnZXIgYnVmZmVyc1xuICAgKlxuICAgKiBBZnRlciBjYWxsaW5nIHRoaXMgbWV0aG9kLCB0aGUgZW5naW5lIGluc3RhbmNlIHNob3VsZCBub3QgYmUgdXNlZC5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCBlbmdpbmUgPSBhd2FpdCBSbi5FbmdpbmUuaW5pdCh7IC4uLiB9KTtcbiAgICogLy8gLi4uIHVzZSB0aGUgZW5naW5lIC4uLlxuICAgKiBlbmdpbmUuZGVzdHJveSgpOyAvLyBDbGVhbiB1cCBhbGwgcmVzb3VyY2VzXG4gICAqIGBgYFxuICAgKi9cbiAgcHVibGljIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgdGhpcy5zdG9wUmVuZGVyTG9vcCgpO1xuICAgIHRoaXMuX19yZW5kZXJMb29wRnVuYyA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fYXJncyA9IFtdO1xuICAgIHRoaXMuX19kZXN0cm95UmVzb3VyY2VzKCk7XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgbWV0aG9kIHRoYXQgcGVyZm9ybXMgdGhlIGFjdHVhbCByZXNvdXJjZSBjbGVhbnVwLlxuICAgKiBDYWxsZWQgYWZ0ZXIgdGhlIHJlbmRlciBsb29wIGhhcyBmdWxseSBzdG9wcGVkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2Rlc3Ryb3lSZXNvdXJjZXMoKTogdm9pZCB7XG4gICAgdGhpcy5fX2lzRGVzdHJveWVkID0gdHJ1ZTtcblxuICAgIC8vIEludmFsaWRhdGUgYWxsIHNoYWRlciBjYWNoZXMgaW4gbWF0ZXJpYWxzIGJlZm9yZSBkZWxldGluZyBlbnRpdGllc1xuICAgIC8vIFRoaXMgZW5zdXJlcyBzaGFkZXJzIHdpbGwgYmUgcmVjb21waWxlZCB3aXRoIG5ldyBXZWJHTCByZXNvdXJjZXMgb24gbmV4dCBlbmdpbmUgaW5pdFxuICAgIHRoaXMuX19tYXRlcmlhbFJlcG9zaXRvcnkuX21ha2VTaGFkZXJJbnZhbGlkYXRlVG9BbGxNYXRlcmlhbHMoKTtcblxuICAgIC8vIERlbGV0ZSBhbGwgZW50aXRpZXMgKHRoaXMgYWxzbyBjbGVhbnMgdXAgYWxsIGNvbXBvbmVudHMpXG4gICAgY29uc3QgZW50aXRpZXMgPSB0aGlzLl9fZW50aXR5UmVwb3NpdG9yeS5fZ2V0RW50aXRpZXMoKTtcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiBlbnRpdGllcykge1xuICAgICAgdGhpcy5fX2VudGl0eVJlcG9zaXRvcnkuZGVsZXRlRW50aXR5KGVudGl0eS5lbnRpdHlVSUQpO1xuICAgIH1cblxuICAgIC8vIERlc3Ryb3kgZHVtbXkgdGV4dHVyZXNcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX2R1bW15VGV4dHVyZXMpKSB7XG4gICAgICB0aGlzLl9fZHVtbXlUZXh0dXJlcy5kZXN0cm95KCk7XG4gICAgICB0aGlzLl9fZHVtbXlUZXh0dXJlcyA9IHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICAvLyBDbGVhciBXZWJHUFUgY2FjaGUgYW5kIHVuY29uZmlndXJlIGNvbnRleHQgaWYgdXNpbmcgV2ViR1BVXG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkpKSB7XG4gICAgICB0aGlzLl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmNsZWFyQ2FjaGUoKTtcbiAgICAgIC8vIFVuY29uZmlndXJlIHRoZSBXZWJHUFUgY2FudmFzIGNvbnRleHQgdG8gYWxsb3cgaXQgdG8gYmUgcmVjb25maWd1cmVkIG9uIG5leHQgaW5pdFxuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgZGV2aWNlV3JhcHBlciA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR3B1RGV2aWNlV3JhcHBlcigpO1xuICAgICAgICBpZiAoZGV2aWNlV3JhcHBlcikge1xuICAgICAgICAgIGRldmljZVdyYXBwZXIuY29udGV4dC51bmNvbmZpZ3VyZSgpO1xuICAgICAgICB9XG4gICAgICB9IGNhdGNoIChfZSkge1xuICAgICAgICAvLyBJZ25vcmUgZXJyb3JzIGlmIGRldmljZSB3cmFwcGVyIGlzIG5vdCBhdmFpbGFibGVcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBEZXN0cm95IG1lbW9yeSBtYW5hZ2VyIGFuZCByZWxlYXNlIGFsbG9jYXRlZCBidWZmZXJzXG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19tZW1vcnlNYW5hZ2VyKSkge1xuICAgICAgdGhpcy5fX21lbW9yeU1hbmFnZXIuZGVzdHJveSgpO1xuICAgICAgdGhpcy5fX21lbW9yeU1hbmFnZXIgPSB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgLy8gT3B0aW9uYWwgY29tcG9uZW50IG1vZHVsZXMgY2xlYW4gdXAgdGhlaXIgb3duIEVuZ2luZS1rZXllZCBzdGF0ZS5cbiAgICB0aGlzLl9fY2xlYW51cENvbXBvbmVudFJ1bnRpbWVIb29rcygpO1xuXG4gICAgLy8gQ2xlYW4gdXAgc3RhdGljIHJlc291cmNlcyBpbiBjb21wb25lbnRzIHRoYXQgdXNlIEVuZ2luZS1rZXllZCBtYXBzXG4gICAgVHJhbnNmb3JtQ29tcG9uZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuICAgIFNjZW5lR3JhcGhDb21wb25lbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG4gICAgQ2FtZXJhQ29tcG9uZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuICAgIExpZ2h0Q29tcG9uZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcbiAgICBfZ2V0UGh5c2ljc0JhY2tlbmQoKT8uY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcblxuICAgIC8vIENsZWFuIHVwIGdpem1vIHJlc291cmNlcyB0aGF0IGFyZSBtYW5hZ2VkIHBlci1FbmdpbmVcbiAgICBfY2xlYW51cEdpem1vc0ZvckVuZ2luZSh0aGlzKTtcblxuICAgIC8vIENsZWFuIHVwIG1hdGVyaWFsIGNvbnRlbnQgY2FjaGVzIGZvciB0aGlzIGVuZ2luZVxuICAgIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuXG4gICAgLy8gQ2xlYW4gdXAgUmVuZGVyUGFzc0hlbHBlciBzYW1wbGVyIGNhY2hlIGZvciB0aGlzIGVuZ2luZVxuICAgIF9jbGVhbnVwUmVuZGVyUGFzc0hlbHBlckZvckVuZ2luZSh0aGlzKTtcblxuICAgIC8vIENsZWFuIHVwIFdlYkdMIHN0YXRlIGNhY2hlIGZvciB0aGlzIGVuZ2luZSAoYmxlbmQgbW9kZXMsIGN1bGwgZmFjZSwgZXRjLilcbiAgICBfY2xlYW51cFdlYkdMU3RhdGVzQ2FjaGVGb3JFbmdpbmUodGhpcyk7XG5cbiAgICB0aGlzLl9fZnJhbWVSZW5kZXJlcj8uZGVzdHJveSgpO1xuXG4gICAgLy8gQ2xlYXIgY29tcG9uZW50IG1lbW9yeSByZWdpc3RyeVxuICAgIHRoaXMuX19jb21wb25lbnRNZW1vcnlSZWdpc3RyeS5kZXN0cm95KCk7XG5cbiAgICAvLyBDbGVhciBleHByZXNzaW9ucyBhbmQgcmVuZGVyIHBhc3NlcyB1c2VkIGZvciBwcm9jZXNzQXV0b1xuICAgIHRoaXMuX19leHByZXNzaW9uRm9yUHJvY2Vzc0F1dG8gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0byA9IHVuZGVmaW5lZDtcblxuICAgIC8vIFJlc2V0IGludGVybmFsIHN0YXRlXG4gICAgdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQgPSAwO1xuICAgIHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgICB0aGlzLl9fbGFzdFByaW1pdGl2ZUNvdW50ID0gLTE7XG5cbiAgICAvLyBSZW1vdmUgZnJvbSBzdGF0aWMgZW5naW5lcyBtYXAgYW5kIHVucmVnaXN0ZXJcbiAgICBFbmdpbmUuX19lbmdpbmVzLmRlbGV0ZSh0aGlzLm9iamVjdFVJRCk7XG4gICAgdGhpcy51bnJlZ2lzdGVyKCk7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnRzIGEgcmVuZGVyIGxvb3AuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYFxuICAgKiBlbmdpbmUuc3RhcnRSZW5kZXJMb29wKCh0aW1lLCBfbXlBcmcxLCBfbXlBcmcyKSA9PiB7XG4gICAqICAgZW5naW5lLnByb2Nlc3MoW2V4cHJlc3Npb25dKTtcbiAgICogfSwgbXlBcmcxLCBteUFyZzIpO1xuICAgKiBgYGBcbiAgICpcbiAgICogQHBhcmFtIHJlbmRlckxvb3BGdW5jIC0gZnVuY3Rpb24gdG8gYmUgY2FsbGVkIGluIGVhY2ggZnJhbWVcbiAgICogQHBhcmFtIGFyZ3MgLSBhcmd1bWVudHMgeW91IHdhbnQgdG8gYmUgcGFzc2VkIHRvIHJlbmRlckxvb3BGdW5jXG4gICAqL1xuICBwdWJsaWMgc3RhcnRSZW5kZXJMb29wKHJlbmRlckxvb3BGdW5jOiAodGltZTogbnVtYmVyLCAuLi5hcmdzOiBhbnlbXSkgPT4gdm9pZCwgLi4uYXJnczogYW55W10pIHtcbiAgICB0aGlzLl9fcmVuZGVyTG9vcEZ1bmMgPSByZW5kZXJMb29wRnVuYztcbiAgICB0aGlzLl9fYXJncyA9IGFyZ3M7XG5cbiAgICAvLyBDYW5jZWwgYSBzdGlsbCBwZW5kaW5nIGZyYW1lIGZpcnN0IHNvIHRoYXQgY2FsbGluZyBzdGFydFJlbmRlckxvb3AgdHdpY2VcbiAgICAvLyBuZXZlciBsZWF2ZXMgdHdvIGxvb3BzIHJ1bm5pbmcgaW4gcGFyYWxsZWwuXG4gICAgaWYgKHRoaXMuX19hbmltYXRpb25GcmFtZUlkICE9PSAtMSkge1xuICAgICAgdGhpcy5zdG9wUmVuZGVyTG9vcCgpO1xuICAgIH1cblxuICAgIGNvbnN0IGFuaW1hdGlvbkZyYW1lT2JqZWN0ID0gdGhpcy5fX2dldEFuaW1hdGlvbkZyYW1lT2JqZWN0KCk7XG4gICAgdGhpcy5fX2FuaW1hdGlvbkZyYW1lT2JqZWN0ID0gYW5pbWF0aW9uRnJhbWVPYmplY3Q7XG5cbiAgICAvLyBDYWNoZSBldmVyeXRoaW5nIHRoZSBob3QgcGF0aCBuZWVkcyBpbiBsb2NhbCB2YXJpYWJsZXMuIFJlc29sdmluZyB0aGVcbiAgICAvLyBgV2luZG93IHwgWFJTZXNzaW9uYCB1bmlvbiBhbmQgdGhlIGNsYXNzIGZpZWxkcyBvbiBldmVyeSBmcmFtZSBjb3N0cyBtb3JlXG4gICAgLy8gdGhhbiB0aGUgbG9vcCBib2R5IGl0c2VsZi5cbiAgICBjb25zdCByZXF1ZXN0QW5pbWF0aW9uRnJhbWUgPSBhbmltYXRpb25GcmFtZU9iamVjdC5yZXF1ZXN0QW5pbWF0aW9uRnJhbWUuYmluZChhbmltYXRpb25GcmFtZU9iamVjdCk7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fd2ViWFJTeXN0ZW07XG4gICAgY29uc3Qgd2ViQVJTeXN0ZW0gPSB0aGlzLl9fd2ViQVJTeXN0ZW07XG5cbiAgICAvLyBUaGUgZXh0cmEgYXJndW1lbnRzIGFyZSBpbW11dGFibGUgZm9yIHRoZSBsaWZldGltZSBvZiB0aGUgbG9vcCwgc28gdGhleVxuICAgIC8vIGFyZSBjb3BpZWQgb25jZS4gU2xvdCAwIGlzIHJlc2VydmVkIGZvciB0aGUgY3VycmVudCB0aW1lIGFuZCBvdmVyd3JpdHRlblxuICAgIC8vIGluIHBsYWNlLCB3aGljaCBrZWVwcyB0aGUgcGVyLWZyYW1lIHBhdGggZnJlZSBvZiBhcnJheSBhbGxvY2F0aW9ucyBhbmRcbiAgICAvLyBzcHJlYWQvYXBwbHkgb3ZlcmhlYWQgaW4gdGhlIGNvbW1vbiAobm8gZXh0cmEgYXJncykgY2FzZS5cbiAgICBjb25zdCBoYXNFeHRyYUFyZ3MgPSBhcmdzLmxlbmd0aCA+IDA7XG4gICAgY29uc3QgY2FsbEFyZ3M6IGFueVtdID0gaGFzRXh0cmFBcmdzID8gWzAsIC4uLmFyZ3NdIDogW107XG5cbiAgICBjb25zdCBpbnZva2VSZW5kZXJMb29wRnVuYyA9IGhhc0V4dHJhQXJnc1xuICAgICAgPyAodGltZTogbnVtYmVyKSA9PiB7XG4gICAgICAgICAgY2FsbEFyZ3NbMF0gPSB0aW1lO1xuICAgICAgICAgIHJlbmRlckxvb3BGdW5jLmFwcGx5KHJlbmRlckxvb3BGdW5jLCBjYWxsQXJncyBhcyBbbnVtYmVyLCAuLi5hbnlbXV0pO1xuICAgICAgICB9XG4gICAgICA6ICh0aW1lOiBudW1iZXIpID0+IHtcbiAgICAgICAgICByZW5kZXJMb29wRnVuYy5jYWxsKHJlbmRlckxvb3BGdW5jLCB0aW1lKTtcbiAgICAgICAgfTtcblxuICAgIGNvbnN0IF9fcmVuZGVyTG9vcEZ1bmMgPSAoKF90aW1lOiBudW1iZXIsIHhyRnJhbWU6IFhSRnJhbWUpID0+IHtcbiAgICAgIGlmICh3ZWJYUlN5c3RlbT8uaXNSZWFkeUZvcldlYlhSKSB7XG4gICAgICAgIHdlYlhSU3lzdGVtLl9wcmVSZW5kZXIoX3RpbWUsIHhyRnJhbWUpO1xuICAgICAgICBpbnZva2VSZW5kZXJMb29wRnVuYyhfdGltZSk7XG4gICAgICAgIHdlYlhSU3lzdGVtLl9wb3N0UmVuZGVyKCk7XG4gICAgICB9IGVsc2UgaWYgKHdlYkFSU3lzdGVtPy5pc1JlYWR5Rm9yV2ViQVIpIHtcbiAgICAgICAgd2ViQVJTeXN0ZW0uX3ByZVJlbmRlcihfdGltZSwgeHJGcmFtZSk7XG4gICAgICAgIGludm9rZVJlbmRlckxvb3BGdW5jKF90aW1lKTtcbiAgICAgICAgd2ViQVJTeXN0ZW0uX3Bvc3RSZW5kZXIoKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGludm9rZVJlbmRlckxvb3BGdW5jKF90aW1lKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19hbmltYXRpb25GcmFtZUlkID0gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKF9fcmVuZGVyTG9vcEZ1bmMpO1xuICAgIH0pIGFzIEZyYW1lUmVxdWVzdENhbGxiYWNrO1xuXG4gICAgdGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoX19yZW5kZXJMb29wRnVuYyk7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0QW5pbWF0aW9uRnJhbWVPYmplY3QoKTogV2luZG93IHwgWFJTZXNzaW9uIHtcbiAgICBsZXQgYW5pbWF0aW9uRnJhbWVPYmplY3Q6IFdpbmRvdyB8IFhSU2Vzc2lvbiB8IHVuZGVmaW5lZCA9IHdpbmRvdztcbiAgICBjb25zdCB3ZWJYUlN5c3RlbSA9IHRoaXMuX193ZWJYUlN5c3RlbTtcbiAgICBjb25zdCB3ZWJBUlN5c3RlbSA9IHRoaXMuX193ZWJBUlN5c3RlbTtcbiAgICBpZiAod2ViWFJTeXN0ZW0/LnJlcXVlc3RlZFRvRW50ZXJXZWJYUikge1xuICAgICAgYW5pbWF0aW9uRnJhbWVPYmplY3QgPSB3ZWJYUlN5c3RlbS54clNlc3Npb247XG4gICAgfSBlbHNlIGlmICh3ZWJBUlN5c3RlbT8ucmVxdWVzdGVkVG9FbnRlcldlYkFSKSB7XG4gICAgICBhbmltYXRpb25GcmFtZU9iamVjdCA9IHdlYkFSU3lzdGVtLmFyU2Vzc2lvbjtcbiAgICB9XG4gICAgaWYgKElzLm5vdC5leGlzdChhbmltYXRpb25GcmFtZU9iamVjdCkpIHtcbiAgICAgIHJldHVybiB3aW5kb3c7XG4gICAgfVxuICAgIHJldHVybiBhbmltYXRpb25GcmFtZU9iamVjdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdG9wcyBhIGV4aXN0aW5nIHJlbmRlciBsb29wLlxuICAgKi9cbiAgcHVibGljIHN0b3BSZW5kZXJMb29wKCkge1xuICAgIC8vIENhbmNlbCBvbiB0aGUgc2FtZSBvYmplY3QgdGhhdCB3YXMgdXNlZCB0byByZXF1ZXN0IHRoZSBmcmFtZS4gQXNraW5nXG4gICAgLy8gX19nZXRBbmltYXRpb25GcmFtZU9iamVjdCgpIGFnYWluIGNvdWxkIHJldHVybiBhIGRpZmZlcmVudCBvYmplY3QgKGUuZy5cbiAgICAvLyB3aGVuIGFuIFhSIHNlc3Npb24gaGFzIGp1c3QgZW5kZWQpIGFuZCB0aGUgb2xkIGxvb3Agd291bGQga2VlcCBydW5uaW5nLlxuICAgIGNvbnN0IGFuaW1hdGlvbkZyYW1lT2JqZWN0ID0gdGhpcy5fX2FuaW1hdGlvbkZyYW1lT2JqZWN0ID8/IHRoaXMuX19nZXRBbmltYXRpb25GcmFtZU9iamVjdCgpO1xuICAgIGlmICh0aGlzLl9fYW5pbWF0aW9uRnJhbWVJZCAhPT0gLTEpIHtcbiAgICAgIGFuaW1hdGlvbkZyYW1lT2JqZWN0LmNhbmNlbEFuaW1hdGlvbkZyYW1lKHRoaXMuX19hbmltYXRpb25GcmFtZUlkKTtcbiAgICB9XG4gICAgdGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQgPSAtMTtcbiAgICB0aGlzLl9fYW5pbWF0aW9uRnJhbWVPYmplY3QgPSB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogUmVzdGFydCBhIHJlbmRlciBsb29wLlxuICAgKi9cbiAgcHVibGljIHJlc3RhcnRSZW5kZXJMb29wKCkge1xuICAgIGlmICh0aGlzLl9fcmVuZGVyTG9vcEZ1bmMgIT0gbnVsbCkge1xuICAgICAgdGhpcy5zdGFydFJlbmRlckxvb3AodGhpcy5fX3JlbmRlckxvb3BGdW5jLCAuLi50aGlzLl9fYXJncyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEEgU2ltcGxlIHZlcnNpb24gb2YgcHJvY2VzcyBtZXRob2RcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogTm8gbmVlZCB0byBjcmVhdGUgZXhwcmVzc2lvbnMgYW5kIHJlbmRlclBhc3NlcyBhbmQgdG8gcmVnaXN0ZXIgZW50aXRpZXMsIGV0Yy4uLlxuICAgKiBJdCdzIHN1aXRhYmxlIGZvciBzaW1wbGUgdXNlIGNhc2VzIGxpa2Ugc2FtcGxlIGFwcHMuXG4gICAqXG4gICAqIEBwYXJhbSBjbGVhckNvbG9yIC0gY29sb3IgdG8gY2xlYXIgdGhlIGNhbnZhc1xuICAgKi9cbiAgcHVibGljIHByb2Nlc3NBdXRvKGNsZWFyQ29sb3IgPSBWZWN0b3I0LmZyb21Db3B5NCgwLCAwLCAwLCAxKSkge1xuICAgIGlmIChJcy5ub3QuZXhpc3QodGhpcy5fX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0bykpIHtcbiAgICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgICAgY29uc3QgcmVuZGVyUGFzc0luaXQgPSBuZXcgUmVuZGVyUGFzcyh0aGlzKTtcbiAgICAgIHJlbmRlclBhc3NJbml0LnRvQ2xlYXJDb2xvckJ1ZmZlciA9IHRydWU7XG4gICAgICByZW5kZXJQYXNzSW5pdC50b0NsZWFyRGVwdGhCdWZmZXIgPSB0cnVlO1xuICAgICAgcmVuZGVyUGFzc0luaXQuY2xlYXJDb2xvciA9IGNsZWFyQ29sb3I7XG4gICAgICBjb25zdCByZW5kZXJQYXNzTWFpbiA9IG5ldyBSZW5kZXJQYXNzKHRoaXMpO1xuICAgICAgZXhwcmVzc2lvbi5hZGRSZW5kZXJQYXNzZXMoW3JlbmRlclBhc3NJbml0LCByZW5kZXJQYXNzTWFpbl0pO1xuICAgICAgdGhpcy5fX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0byA9IGV4cHJlc3Npb247XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvID0gcmVuZGVyUGFzc01haW47XG4gICAgfVxuICAgIHRoaXMuX19yZW5kZXJQYXNzRm9yUHJvY2Vzc0F1dG8hLmNsZWFyRW50aXRpZXMoKTtcbiAgICBjb25zdCBlbnRpdGllcyA9IHRoaXMuX19lbnRpdHlSZXBvc2l0b3J5Ll9nZXRFbnRpdGllcygpO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRm9yUHJvY2Vzc0F1dG8hLmFkZEVudGl0aWVzKGVudGl0aWVzIGFzIHVua25vd24gYXMgSVNjZW5lR3JhcGhFbnRpdHlbXSk7XG4gICAgdGhpcy5wcm9jZXNzKFt0aGlzLl9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvXSk7XG4gIH1cblxuICAvKipcbiAgICogQSBwcm9jZXNzIG1ldGhvZCB0byByZW5kZXIgYSBzY2VuZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBZb3UgbmVlZCB0byBjYWxsIHRoaXMgbWV0aG9kIGZvciByZW5kZXJpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBmcmFtZS9leHByZXNzaW9uIC0gYSBmcmFtZS9leHByZXNzaW9uIG9iamVjdFxuICAgKi9cbiAgcHVibGljIHByb2Nlc3MoZnJhbWU6IEZyYW1lKTogdm9pZDtcbiAgcHVibGljIHByb2Nlc3MoZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSk6IHZvaWQ7XG4gIHB1YmxpYyBwcm9jZXNzKHZhbHVlOiBhbnkpIHtcbiAgICBjb25zdCBmcmFtZVJlbmRlcmVyID0gdGhpcy5fX2ZyYW1lUmVuZGVyZXI7XG4gICAgY29uc3QgZ3B1VGltZXJFbmFibGVkID0gdGhpcy5fX2dwdVRpbWVyRW5hYmxlZDtcbiAgICBpZiAoZ3B1VGltZXJFbmFibGVkKSB7XG4gICAgICBmcmFtZVJlbmRlcmVyPy5iZWdpbkdwdVRpbWVyKCk7XG4gICAgfVxuICAgIFRpbWUuX3Byb2Nlc3NCZWdpbih0aGlzKTtcbiAgICB0aGlzLl9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc0JlZ2luRnJhbWUoKTtcbiAgICBpZiAoIXRoaXMuX19pc0xpZ2h0Q2x1c3RlclN5c3RlbUxvYWRlZCAmJiBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKSA+IDApIHtcbiAgICAgIHRoaXMuX3JlcXVlc3RMaWdodENsdXN0ZXJTeXN0ZW0oKTtcbiAgICB9XG4gICAgbGV0IGV4cHJlc3Npb25zOiBFeHByZXNzaW9uW10gPSB2YWx1ZTtcbiAgICBpZiAodmFsdWUgaW5zdGFuY2VvZiBGcmFtZSkge1xuICAgICAgZXhwcmVzc2lvbnMgPSB2YWx1ZS5leHByZXNzaW9ucztcbiAgICB9XG5cbiAgICBpZiAoQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQodGhpcykgPT09IENvbXBvbmVudC5JbnZhbGlkT2JqZWN0VUlEKSB7XG4gICAgICBFbmdpbmUuY3JlYXRlQ2FtZXJhKHRoaXMpO1xuICAgIH1cblxuICAgIGNvbnN0IHRpbWUgPSB0aGlzLl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ3RpbWUnLCAwKSBhcyBTY2FsYXI7XG4gICAgdGltZS5fdlswXSA9IFRpbWUudGltZUZyb21TeXN0ZW1TdGFydDtcblxuICAgIHRoaXMuX19wcm9jZXNzU3RhZ2VzKGV4cHJlc3Npb25zKTtcblxuICAgIFRpbWUuX3Byb2Nlc3NFbmQoKTtcbiAgICBpZiAoZ3B1VGltZXJFbmFibGVkKSB7XG4gICAgICBmcmFtZVJlbmRlcmVyPy5lbmRHcHVUaW1lcigpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBHUFUgdGltZSBvZiBlYWNoIHByb2Nlc3MoKSBjYWxsIGlzIG1lYXN1cmVkLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBEaXNhYmxlZCBieSBkZWZhdWx0LiBNZWFzdXJpbmcgdXNlcyBHUFUgdGltZXIgcXVlcmllcyAoRVhUX2Rpc2pvaW50X3RpbWVyX3F1ZXJ5X3dlYmdsMiBpbiBXZWJHTDIsIHRoZVxuICAgKiBgdGltZXN0YW1wLXF1ZXJ5YCBmZWF0dXJlIGluIFdlYkdQVSksIHdoaWNoIGFkZCBhIHNtYWxsIG92ZXJoZWFkLiBTZWUge0BsaW5rIGdwdVRpbWVNaWxsaXNlY29uZHN9LlxuICAgKi9cbiAgcHVibGljIGdldCBncHVUaW1lckVuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19ncHVUaW1lckVuYWJsZWQ7XG4gIH1cblxuICBwdWJsaWMgc2V0IGdwdVRpbWVyRW5hYmxlZChmbGFnOiBib29sZWFuKSB7XG4gICAgdGhpcy5fX2dwdVRpbWVyRW5hYmxlZCA9IGZsYWc7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgR1BVIHRpbWUgY2FuIGJlIG1lYXN1cmVkIGluIHRoaXMgZW52aXJvbm1lbnQuXG4gICAqIEJyb3dzZXJzIG1heSBub3QgZXhwb3NlIEdQVSB0aW1lciBxdWVyaWVzIChlLmcuIGZvciBwcml2YWN5IHJlYXNvbnMgb3Igb24gc29tZSBwbGF0Zm9ybXMpLlxuICAgKi9cbiAgcHVibGljIGdldCBpc0dwdVRpbWVyU3VwcG9ydGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fZnJhbWVSZW5kZXJlcj8uaXNHcHVUaW1lclN1cHBvcnRlZCA/PyBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgR1BVIHRpbWUgc3BlbnQgb24gdGhlIGxhdGVzdCBtZWFzdXJlZCBwcm9jZXNzKCkgY2FsbCwgaW4gbWlsbGlzZWNvbmRzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBVbmRlZmluZWQgdW50aWwgYSByZXN1bHQgaXMgYXZhaWxhYmxlLCBvciB3aGVuIHtAbGluayBncHVUaW1lckVuYWJsZWR9IGlzIGZhbHNlIG9yIHRoZSBlbnZpcm9ubWVudCBkb2VzXG4gICAqIG5vdCBzdXBwb3J0IEdQVSB0aW1lciBxdWVyaWVzLiBHUFUgcmVzdWx0cyBhcnJpdmUgYXN5bmNocm9ub3VzbHksIHNvIHRoZSB2YWx1ZSBsYWdzIGJlaGluZCBieSBhIGZld1xuICAgKiBmcmFtZXMuIEluIFdlYkdQVSBpdCBpcyB0aGUgc3VtIG9mIHRoZSBkdXJhdGlvbnMgb2YgdGhlIHJlbmRlciBwYXNzZXMgYW5kIHRoZSBjb21wdXRlIHBhc3NlcyAoc3VjaCBhc1xuICAgKiB0aGUgbGlnaHQgY2x1c3RlciBidWlsZCk7IGluIFdlYkdMMiBpdCBpcyB0aGUgdGltZSB0aGUgR1BVIHNwZW50IG9uIGFsbCB0aGUgY29tbWFuZHMgaXNzdWVkIGR1cmluZ1xuICAgKiBwcm9jZXNzKCkuXG4gICAqL1xuICBwdWJsaWMgZ2V0IGdwdVRpbWVNaWxsaXNlY29uZHMoKTogbnVtYmVyIHwgdW5kZWZpbmVkIHtcbiAgICBpZiAoIXRoaXMuX19ncHVUaW1lckVuYWJsZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZnJhbWVSZW5kZXJlcj8ubGFzdEdwdVRpbWVNaWxsaXNlY29uZHM7XG4gIH1cblxuICAvKipcbiAgICogVGhlIEdQVSB0aW1lIG9mIGVhY2ggcGFzcyBvZiB0aGUgbGF0ZXN0IG1lYXN1cmVkIHByb2Nlc3MoKSBjYWxsLCBpbiBtaWxsaXNlY29uZHMsIGtleWVkIGJ5IHRoZSBwYXNzIGxhYmVsLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBXZWJHUFUgb25seS4gVW5kZWZpbmVkIHVudGlsIGEgY29tcGxldGUgcmVzdWx0IGlzIGF2YWlsYWJsZSwgd2hlbiB7QGxpbmsgZ3B1VGltZXJFbmFibGVkfSBpcyBmYWxzZSwgb3JcbiAgICogd2hlbiB0aGUgR1BVIHRpbWVyIGlzIG5vdCBzdXBwb3J0ZWQuIFRoZSBsYWJlbHMgYXJlIHRoZSBsYWJlbHMgb2YgdGhlIEdQVSBwYXNzZXM6IHRoZSB1bmlxdWUgbmFtZXMgb2YgdGhlXG4gICAqIHJlbmRlciBwYXNzZXMsIGBEZXB0aFByZXBhc3NgLCBgTGlnaHRDbHVzdGVyQnVpbGRgLCBhbmQgc28gb24uIFBhc3NlcyB3aXRoIHRoZSBzYW1lIGxhYmVsIGFyZSBzdW1tZWQuXG4gICAqIExpa2Uge0BsaW5rIGdwdVRpbWVNaWxsaXNlY29uZHN9LCB0aGUgdmFsdWUgbGFncyBiZWhpbmQgYnkgYSBmZXcgZnJhbWVzLlxuICAgKi9cbiAgcHVibGljIGdldCBncHVQYXNzVGltZXNNaWxsaXNlY29uZHMoKTogUmVhZG9ubHlNYXA8c3RyaW5nLCBudW1iZXI+IHwgdW5kZWZpbmVkIHtcbiAgICBpZiAoIXRoaXMuX19ncHVUaW1lckVuYWJsZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZnJhbWVSZW5kZXJlcj8ubGFzdFBhc3NHcHVUaW1lc01pbGxpc2Vjb25kcztcbiAgfVxuXG4gIC8qKlxuICAgKiBSdW5zIHRoZSBwcm9jZXNzIHN0YWdlcyBvZiB0aGUgY29tcG9uZW50cy4gVGhlIGZyYW1lIHJlbmRlcmVyIG9mIHRoZSBiYWNrZW5kIHJ1bnMgdGhlIFJlbmRlciBzdGFnZTsgdGhlXG4gICAqIG90aGVyIHN0YWdlcyBydW4gb25seSB3aGVuIGEgY29tcG9uZW50IGNoYW5nZWQgc2luY2UgdGhlIGxhc3QgZnJhbWUsIG9yIHdoZW4gdGhlIGZyYW1lIHJlbmRlcmVyIHJlcXVpcmVzIHRoZW0uXG4gICAqL1xuICBwcml2YXRlIF9fcHJvY2Vzc1N0YWdlcyhleHByZXNzaW9uczogRXhwcmVzc2lvbltdKSB7XG4gICAgY29uc3QgZnJhbWVSZW5kZXJlciA9IHRoaXMuX19mcmFtZVJlbmRlcmVyO1xuICAgIGNvbnN0IGNvbXBvbmVudFRpZHMgPSB0aGlzLl9fY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRUSURzKCk7XG4gICAgZm9yIChjb25zdCBzdGFnZSBvZiBDb21wb25lbnQuX3Byb2Nlc3NTdGFnZXMpIHtcbiAgICAgIGlmIChzdGFnZSA9PT0gUHJvY2Vzc1N0YWdlLlJlbmRlcikge1xuICAgICAgICBpZiAoZnJhbWVSZW5kZXJlciAhPSBudWxsKSB7XG4gICAgICAgICAgdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQgPSBmcmFtZVJlbmRlcmVyLnJlbmRlcihleHByZXNzaW9ucywgdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQpO1xuICAgICAgICB9XG4gICAgICB9IGVsc2UgaWYgKFxuICAgICAgICBmcmFtZVJlbmRlcmVyPy5yZXF1aXJlc05vblJlbmRlclN0YWdlcyA9PT0gdHJ1ZSB8fFxuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuaGFzUGVuZGluZ0xvYWQgfHxcbiAgICAgICAgdGhpcy5fX2lzQ29tcG9uZW50UnVudGltZUhvb2tEaXJ0eSgpIHx8XG4gICAgICAgIFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKSAhPT0gdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzKSAhPT0gdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgICAgUHJpbWl0aXZlLmdldFByaW1pdGl2ZUNvdW50KCkgIT09IHRoaXMuX19sYXN0UHJpbWl0aXZlQ291bnQgfHxcbiAgICAgICAgTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcykgIT09IHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnRcbiAgICAgICkge1xuICAgICAgICAvLyBCdWlsdCBvbmx5IHdoZW4gdGhlIHN0YWdlIGFjdHVhbGx5IHJ1bnM6IGEgc3RhdGljIHNjZW5lIHNraXBzIGl0IG9uIGV2ZXJ5IGZyYW1lLlxuICAgICAgICBjb25zdCBjb21tb25NZXRob2ROYW1lID0gYGNvbW1vbl8ke3N0YWdlLm1ldGhvZE5hbWV9YDtcbiAgICAgICAgZm9yIChjb25zdCBjb21wb25lbnRUaWQgb2YgY29tcG9uZW50VGlkcykge1xuICAgICAgICAgIGNvbnN0IGNvbXBvbmVudENsYXNzOiB0eXBlb2YgQ29tcG9uZW50ID0gQ29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRDbGFzcyhjb21wb25lbnRUaWQpITtcblxuICAgICAgICAgIGNvbnN0IGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCA9IChjb21wb25lbnRDbGFzcyBhcyBhbnkpW2NvbW1vbk1ldGhvZE5hbWVdO1xuICAgICAgICAgIGlmIChjb21wb25lbnRDbGFzc19jb21tb25NZXRob2QpIHtcbiAgICAgICAgICAgIGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCh7XG4gICAgICAgICAgICAgIHJlbmRlckJhY2tlbmQ6IHRoaXMuX19yZW5kZXJCYWNrZW5kLFxuICAgICAgICAgICAgICByZW5kZXJQYXNzOiB2b2lkIDAsXG4gICAgICAgICAgICAgIHByb2Nlc3NTdGFnZTogc3RhZ2UsXG4gICAgICAgICAgICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IHRoaXMuX19yZW5kZXJQYXNzVGlja0NvdW50LFxuICAgICAgICAgICAgICBkaXNwbGF5SWR4OiAwLFxuICAgICAgICAgICAgICBlbmdpbmU6IHRoaXMsXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBjb21wb25lbnRDbGFzcy5wcm9jZXNzKHRoaXMsIGNvbXBvbmVudENsYXNzLCBzdGFnZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChzdGFnZSA9PT0gUHJvY2Vzc1N0YWdlLkxvZ2ljKSB7XG4gICAgICAgIC8vIFRoZSBnaXptb3MgdGhhdCBrZWVwIGEgY29uc3RhbnQgb24tc2NyZWVuIHNpemUgaGF2ZSB0byBiZSByZXNjYWxlZCBhZnRlciB0aGVcbiAgICAgICAgLy8gQ2FtZXJhQ29tcG9uZW50IChUSUQgOSkgaGFzIHVwZGF0ZWQgaXRzIG1hdHJpY2VzLiBUaGlzIHJ1bnMgb3V0c2lkZSB0aGUgY2hhbmdlXG4gICAgICAgIC8vIGdhdGUgYWJvdmUgc28gdGhhdCBhIGZyYW1lIHdoaWNoIHNraXBzIHRoZSBMb2dpYyBzdGFnZSBzdGlsbCBjb3JyZWN0cyB0aGVtLlxuICAgICAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll91cGRhdGVUcmFuc2Zvcm1HaXptb3NCeUNhbWVyYUNoYW5nZSh0aGlzKTtcbiAgICAgICAgTGlnaHRDb21wb25lbnQuX3VwZGF0ZUxpZ2h0R2l6bW9zQnlDYW1lcmFDaGFuZ2UodGhpcyk7XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzKTtcbiAgICB0aGlzLl9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc01hcmtVcGRhdGVkKCk7XG4gICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcyk7XG4gICAgdGhpcy5fX2xhc3RQcmltaXRpdmVDb3VudCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudCgpO1xuICAgIHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKTtcbiAgfVxuXG4gIHByaXZhdGUgX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzQmVnaW5GcmFtZSgpIHtcbiAgICBmb3IgKGNvbnN0IGhvb2tzIG9mIF9nZXRDb21wb25lbnRSdW50aW1lSG9va3MoKSkge1xuICAgICAgaG9va3MuYmVnaW5GcmFtZT8uKHRoaXMpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19pc0NvbXBvbmVudFJ1bnRpbWVIb29rRGlydHkoKTogYm9vbGVhbiB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGlmIChob29rcy5pc0RpcnR5Py4odGhpcykgPT09IHRydWUpIHtcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIHByaXZhdGUgX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzTWFya1VwZGF0ZWQoKSB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGhvb2tzLm1hcmtVcGRhdGVkPy4odGhpcyk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2NsZWFudXBDb21wb25lbnRSdW50aW1lSG9va3MoKSB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGhvb2tzLmNsZWFudXA/Lih0aGlzKTtcbiAgICB9XG4gIH1cblxuICBzdGF0aWMgZ2V0IHByb2Nlc3NUaW1lKCkge1xuICAgIHJldHVybiBUaW1lLmxhc3RUaW1lVGltZUludGVydmFsSW5NaWxsaXNlY29uZHM7XG4gIH1cblxuICBzdGF0aWMgZ2V0IHRpbWVBdFByb2Nlc3NCZWdpbigpIHtcbiAgICByZXR1cm4gVGltZS50aW1lQXRQcm9jZXNzQmVnaW5NaWxsaXNlY29uZHM7XG4gIH1cblxuICBzdGF0aWMgZ2V0IHRpbWVBdFByb2Nlc3NFbmQoKSB7XG4gICAgcmV0dXJuIFRpbWUudGltZUF0UHJvY2Vzc0VuZE1pbGxpc2Vjb25kcztcbiAgfVxuXG4gIHB1YmxpYyBzdGF0aWMgY3JlYXRlQ2FtZXJhKGVuZ2luZTogRW5naW5lKSB7XG4gICAgY29uc3QgY2FtZXJhRW50aXR5ID0gY3JlYXRlQ2FtZXJhRW50aXR5KGVuZ2luZSwgdHJ1ZSk7XG4gICAgY2FtZXJhRW50aXR5LmdldFRyYW5zZm9ybSgpIS5sb2NhbFBvc2l0aW9uID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFswLCAwLCAxXSk7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnR5cGUgPSBDYW1lcmFUeXBlLk9ydGhvZ3JhcGhpYztcbiAgICBjYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkuek5lYXIgPSAwLjE7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnpGYXIgPSAxMDAwMDtcbiAgICBjb25zdCB3ZWJDR0FwaVJlcG9zaXRvcnkgPSBlbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgW3dpZHRoLCBoZWlnaHRdID0gd2ViQ0dBcGlSZXBvc2l0b3J5LmdldENhbnZhc1NpemUoKTtcbiAgICBjYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkueE1hZyA9IHdpZHRoIC8gaGVpZ2h0O1xuICAgIGNhbWVyYUVudGl0eS5nZXRDYW1lcmEoKS55TWFnID0gMTtcbiAgfVxuXG4gIHByaXZhdGUgX19kaXNwbGF5Um5JbmZvKCkge1xuICAgIGNvbnNvbGUubG9nKFxuICAgICAgYCVjUmhvZG9uaXRlJWNXZWIzRCBMaWJyYXJ5JWMgJWN2ZXJzaW9uJWMke1ZFUlNJT04udmVyc2lvbn0lYyAlY2JyYW5jaCVjJHtWRVJTSU9OLmJyYW5jaH0lYyAlY21vZGUlYyR7dGhpcy5fX3JlbmRlckJhY2tlbmQuc3RyfWAsXG4gICAgICAnZm9udC13ZWlnaHQ6IGJvbGQ7IHBhZGRpbmc6IDRweCA4cHg7IGJvcmRlci1yYWRpdXM6IDZweCAwcHggMHB4IDZweDsgYmFja2dyb3VuZDogbGluZWFyLWdyYWRpZW50KHRvIHJpZ2h0LCAjZmYwMDg0IDAlLCNmZjAwMjIgMTAwJSk7JyxcbiAgICAgICdwYWRkaW5nOiA0cHg7IGJvcmRlci1yYWRpdXM6IDBweCA2cHggNnB4IDBweDsgYmFja2dyb3VuZDogbGluZWFyLWdyYWRpZW50KHRvIHJpZ2h0LCAjODQwMGZmIDAlLCM0NDAwZmYgMTAwJSk7JyxcbiAgICAgICcnLFxuICAgICAgJ2JhY2tncm91bmQ6ICM2NjY7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogNnB4IDBweCAwcHggNnB4JyxcbiAgICAgICdiYWNrZ3JvdW5kOiBmaXJlYnJpY2s7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogMHB4IDZweCA2cHggMHB4JyxcbiAgICAgICcnLFxuICAgICAgJ2JhY2tncm91bmQ6ICM2NjY7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogNnB4IDBweCAwcHggNnB4JyxcbiAgICAgICdiYWNrZ3JvdW5kOiBncmVlbjsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiAwcHggNnB4IDZweCAwcHgnLFxuICAgICAgJycsXG4gICAgICAnYmFja2dyb3VuZDogIzY2NjsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiA2cHggMHB4IDBweCA2cHgnLFxuICAgICAgJ2JhY2tncm91bmQ6IGJsdWU7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogMHB4IDZweCA2cHggMHB4J1xuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhbGl6ZSB0aGUgUmhvZG9uaXRlIHN5c3RlbS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogRG9uJ3QgZm9yZ2V0IGBhd2FpdGAgdG8gdXNlIHRoaXMgbWV0aG9kLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGBcbiAgICogY29uc3QgZW5naW5lID0gYXdhaXQgUm4uRW5naW5lLmluaXQoe1xuICAgKiAgIGJhY2tlbmQ6IFJuLlJlbmRlckJhY2tlbmQuV2ViR0wyLFxuICAgKiAgIGNhbnZhczogZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3dvcmxkJykgYXMgSFRNTENhbnZhc0VsZW1lbnQsXG4gICAqIH0pO1xuICAgKiBgYGBcbiAgICpcbiAgICogQHBhcmFtIGRlc2NcbiAgICogQHJldHVybnNcbiAgICovXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgdGhlIGNvbXBvbmVudCBjbGFzc2VzIHRoZSBlbmdpbmUgaXRzZWxmIHByb2Nlc3NlcyBldmVyeSBmcmFtZS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogT3RoZXIgY29tcG9uZW50IGNsYXNzZXMgYXJlIHJlZ2lzdGVyZWQgb24gZmlyc3QgdXNlIGJ5IGBFbnRpdHlSZXBvc2l0b3J5LmFkZENvbXBvbmVudFRvRW50aXR5YC5cbiAgICogVGhlIGNvcmUgY2xhc3NlcyBhcmUgcmVnaXN0ZXJlZCBoZXJlIGJlY2F1c2UgdGhlIHJlbmRlciBsb29wIGxvb2tzIHVwIHRoZSBNZXNoUmVuZGVyZXJDb21wb25lbnQgY2xhc3NcbiAgICogYnkgaXRzIENvbXBvbmVudFRJRCwgYmVjYXVzZSBTa2VsZXRhbENvbXBvbmVudCdzIGJvbmUgZGF0YSBtZW1iZXJzIG11c3QgYmUgcmVnaXN0ZXJlZCBiZWZvcmUgYW55IHNoYWRlciBpc1xuICAgKiBnZW5lcmF0ZWQsIGFuZCBiZWNhdXNlIGVudGl0eSBoZWxwZXJzIHN1Y2ggYXMgYGNyZWF0ZUdyb3VwRW50aXR5YCBhbmQgYGNyZWF0ZU1lc2hFbnRpdHlgIGFkZFxuICAgKiB0aGVtIGJ5IENvbXBvbmVudFRJRDogaW1wb3J0aW5nIHRoZSBjbGFzc2VzIHRoZXJlIHdvdWxkIGNyZWF0ZSBjaXJjdWxhciBpbXBvcnRzIGJldHdlZW4gdGhlXG4gICAqIGNvbXBvbmVudHMsIHRoZSBnaXptb3MgYW5kIHRoZSBtZXNoIGhlbHBlcnMuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3JlZ2lzdGVyQ29yZUNvbXBvbmVudENsYXNzZXMoKSB7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKFRyYW5zZm9ybUNvbXBvbmVudCk7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKFNjZW5lR3JhcGhDb21wb25lbnQpO1xuICAgIENvbXBvbmVudFJlcG9zaXRvcnkuX2Vuc3VyZUNvbXBvbmVudENsYXNzUmVnaXN0ZXJlZChNZXNoQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoTWVzaFJlbmRlcmVyQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoQ2FtZXJhQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoTGlnaHRDb21wb25lbnQpO1xuICAgIC8vIEFuaW1hdGlvbkNvbXBvbmVudCBhbmQgQ2FtZXJhQ29udHJvbGxlckNvbXBvbmVudCByZWdpc3RlciB0aGVtc2VsdmVzIG9uIGZpcnN0IHVzZSBhbmQgcHJvdmlkZSB0aGVpciBvd25cbiAgICAvLyBydW50aW1lIGhvb2tzLCBzbyB0aGV5IHN0YXkgb3V0IG9mIHRoZSBjb3JlIHBhdGguXG4gICAgLy8gU2tlbGV0YWxDb21wb25lbnQgcmVnaXN0ZXJzIGl0cyBib25lIGRhdGEgbWVtYmVycyB3aGVuIGl0cyBtb2R1bGUgaXMgZXZhbHVhdGVkLCBhbmQgZXZlcnkgZ2VuZXJhdGVkXG4gICAgLy8gc2hhZGVyIGRlY2xhcmVzIHRoZSBib25lIGRhdGEgZ2V0dGVycyAoZ2V0X2JvbmVEYXRhIGV0Yy4pLCBzbyB0aGUgY2xhc3MgbXVzdCBiZSBwYXJ0IG9mIHRoZSBjb3JlXG4gICAgLy8gZXZlbiBpbiBhcHBsaWNhdGlvbnMgd2l0aG91dCBza2lubmVkIG1lc2hlcy5cbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoU2tlbGV0YWxDb21wb25lbnQpO1xuICB9XG5cbiAgcHVibGljIHN0YXRpYyBhc3luYyBpbml0KGRlc2M6IEVuZ2luZUluaXREZXNjcmlwdGlvbik6IFByb21pc2U8RW5naW5lPiB7XG4gICAgaWYgKFxuICAgICAgZGVzYy5iYWNrZW5kICE9PSBSZW5kZXJCYWNrZW5kLk5vbmUgJiZcbiAgICAgIGRlc2MuYmFja2VuZCAhPT0gUmVuZGVyQmFja2VuZC5XZWJHTDIgJiZcbiAgICAgIGRlc2MuYmFja2VuZCAhPT0gUmVuZGVyQmFja2VuZC5XZWJHUFVcbiAgICApIHtcbiAgICAgIGNvbnN0IHZhbHVlID0gKGRlc2MuYmFja2VuZCBhcyBhbnkpPy5zdHIgPz8gU3RyaW5nKGRlc2MuYmFja2VuZCk7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoXG4gICAgICAgIGBVbnN1cHBvcnRlZCByZW5kZXIgYmFja2VuZCBcIiR7dmFsdWV9XCIuIFRoZSBcIlVuaWZvcm1cIiBhbmQgXCJEYXRhVGV4dHVyZVwiIG1vZGVzIHdlcmUgcmVtb3ZlZC4gVXNlIFJlbmRlckJhY2tlbmQuV2ViR0wyIChcIldlYkdMMlwiKSBvciBSZW5kZXJCYWNrZW5kLldlYkdQVSAoXCJXZWJHUFVcIikuYFxuICAgICAgKTtcbiAgICB9XG5cbiAgICBpZiAoZGVzYy5iYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdMMiAmJiB0eXBlb2YgX19STl9XRUJHTF9fICE9PSAndW5kZWZpbmVkJyAmJiAhX19STl9XRUJHTF9fKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ1JlbmRlckJhY2tlbmQuV2ViR0wyIGlzIHVuYXZhaWxhYmxlOiB0aGlzIGJ1aWxkIHdhcyBidW5kbGVkIHdpdGggX19STl9XRUJHTF9fID0gZmFsc2UuJyk7XG4gICAgfVxuICAgIGlmIChkZXNjLmJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVICYmIHR5cGVvZiBfX1JOX1dFQkdQVV9fICE9PSAndW5kZWZpbmVkJyAmJiAhX19STl9XRUJHUFVfXykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdSZW5kZXJCYWNrZW5kLldlYkdQVSBpcyB1bmF2YWlsYWJsZTogdGhpcyBidWlsZCB3YXMgYnVuZGxlZCB3aXRoIF9fUk5fV0VCR1BVX18gPSBmYWxzZS4nKTtcbiAgICB9XG5cbiAgICBFbmdpbmUuX19yZWdpc3RlckNvcmVDb21wb25lbnRDbGFzc2VzKCk7XG5cbiAgICAvLyBUaGUgUEJSIG1vZHVsZSAodGhlIHNoZWVuIExVVCBpbWFnZSkgaXMgbG9hZGVkIG9uIGRlbWFuZCBieSBEdW1teVRleHR1cmVzLnJlcXVlc3RTaGVlbkx1dFRleHR1cmUoKS5cbiAgICAvLyBUaGUgWFIgc3VwcG9ydCBwdWxscyBpbiB0aGUgZ2xURiBpbXBvcnRlciAoY29udHJvbGxlciBtb2RlbHMpLCBzbyBpdCBpcyBsb2FkZWQgb25seSB3aGVuIHJlcXVlc3RlZC5cbiAgICBjb25zdCByblhSTW9kdWxlID1cbiAgICAgIChkZXNjLnhyID8/IEVuZ2luZS5fbG9hZFhSQnlEZWZhdWx0KSA/ICgoYXdhaXQgTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpLmxvYWRNb2R1bGUoJ3hyJykpIGFzIFJuWFIpIDogdW5kZWZpbmVkO1xuXG4gICAgbGV0IG1heEdQVURhdGFTdG9yYWdlU2l6ZTogQnl0ZSA9IDA7XG4gICAgbGV0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5OiBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgfCB1bmRlZmluZWQ7XG4gICAgbGV0IGdwdUlkZW50aXR5OiBHcHVJZGVudGl0eSB8IHVuZGVmaW5lZDtcbiAgICBpZiAoZGVzYy5iYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgLy8gV2ViR1BVXG4gICAgICBhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgnd2ViZ3B1Jyk7XG5cbiAgICAgIGNvbnN0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9XG4gICAgICAgIENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSgpIGFzIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIGNvbnN0IHdlYmdwdU1vZHVsZSA9IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5nZXRNb2R1bGUoJ3dlYmdwdScpO1xuICAgICAgY29uc3QgV2ViR3B1RGV2aWNlV3JhcHBlckNsYXNzID0gd2ViZ3B1TW9kdWxlLldlYkdwdURldmljZVdyYXBwZXIgYXMgdHlwZW9mIFdlYkdwdURldmljZVdyYXBwZXI7XG4gICAgICBjb25zdCBhZGFwdGVyID0gYXdhaXQgbmF2aWdhdG9yLmdwdS5yZXF1ZXN0QWRhcHRlcih7IHhyQ29tcGF0aWJsZTogdHJ1ZSB9KTtcbiAgICAgIC8vIFRoZSBHUFUgaWRlbnRpdHkgZmVlZHMgdGhlIGRyaXZlciB3b3JrYXJvdW5kcyAoc2VlIEdwdURyaXZlcldvcmthcm91bmRzKS4gSXQgaXMgcHJvYmVkIG9ubHkgd2hlblxuICAgICAgLy8gYSB3b3JrYXJvdW5kIGNhbiBhcHBseSwgc2luY2UgdGhlIHByb2JlIGNyZWF0ZXMgYSB0aHJvd2F3YXkgV2ViR0wgY29udGV4dC5cbiAgICAgIGdwdUlkZW50aXR5ID0gZGVzYy5jb25maWc/LmlzQ29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEVuYWJsZWQgIT09IGZhbHNlID8gZGV0ZWN0R3B1SWRlbnRpdHkoYWRhcHRlcikgOiB1bmRlZmluZWQ7XG4gICAgICBjb25zdCB7IG1heEJ1ZmZlclNpemUsIG1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZSB9ID0gYWRhcHRlciEubGltaXRzO1xuICAgICAgY29uc3QgZmVhdHVyZXM6IEdQVUZlYXR1cmVOYW1lW10gPSBbXTtcbiAgICAgIGZ1bmN0aW9uIGFkZEZlYXR1cmUoZmVhdHVyZTogR1BVRmVhdHVyZU5hbWUpIHtcbiAgICAgICAgaWYgKGFkYXB0ZXIhLmZlYXR1cmVzLmhhcyhmZWF0dXJlKSkge1xuICAgICAgICAgIGZlYXR1cmVzLnB1c2goZmVhdHVyZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGFkZEZlYXR1cmUoJ2Zsb2F0MzItZmlsdGVyYWJsZScpO1xuICAgICAgYWRkRmVhdHVyZSgncmcxMWIxMHVmbG9hdC1yZW5kZXJhYmxlJyk7XG4gICAgICBhZGRGZWF0dXJlKCd0ZXh0dXJlLWNvbXByZXNzaW9uLWJjJyk7XG4gICAgICBhZGRGZWF0dXJlKCd0ZXh0dXJlLWNvbXByZXNzaW9uLWV0YzInKTtcbiAgICAgIGFkZEZlYXR1cmUoJ3RleHR1cmUtY29tcHJlc3Npb24tYXN0YycpO1xuICAgICAgLy8gVXNlZCBieSB0aGUgR1BVIHRpbWVyIChFbmdpbmUuZ3B1VGltZXJFbmFibGVkKS4gRW5hYmxpbmcgdGhlIGZlYXR1cmUgaGFzIG5vIGNvc3QgdW50aWwgaXQgaXMgdXNlZC5cbiAgICAgIGFkZEZlYXR1cmUoJ3RpbWVzdGFtcC1xdWVyeScpO1xuXG4gICAgICBjb25zdCBkZXZpY2UgPSBhd2FpdCBhZGFwdGVyIS5yZXF1ZXN0RGV2aWNlKHtcbiAgICAgICAgcmVxdWlyZWRGZWF0dXJlczogZmVhdHVyZXMsXG4gICAgICAgIHJlcXVpcmVkTGltaXRzOiB7XG4gICAgICAgICAgbWF4U3RvcmFnZUJ1ZmZlckJpbmRpbmdTaXplLFxuICAgICAgICAgIG1heEJ1ZmZlclNpemUsXG4gICAgICAgIH0sXG4gICAgICB9KTtcbiAgICAgIG1heEdQVURhdGFTdG9yYWdlU2l6ZSA9IG1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZTtcbiAgICAgIGNvbnN0IHdlYkdwdURldmljZVdyYXBwZXIgPSBuZXcgV2ViR3B1RGV2aWNlV3JhcHBlckNsYXNzKGRlc2MuY2FudmFzLCBhZGFwdGVyISwgZGV2aWNlKTtcbiAgICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5hZGRXZWJHcHVEZXZpY2VXcmFwcGVyKHdlYkdwdURldmljZVdyYXBwZXIpO1xuICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LnJlY3JlYXRlU3lzdGVtRGVwdGhUZXh0dXJlKCk7XG4gICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlQmluZEdyb3VwTGF5b3V0Rm9yRHJhd1BhcmFtZXRlcnMoKTtcbiAgICAgIGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIH0gZWxzZSBpZiAoZGVzYy5iYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdMMikge1xuICAgICAgLy8gV2ViR0xcbiAgICAgIGF3YWl0IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5sb2FkTW9kdWxlKCd3ZWJnbCcpO1xuXG4gICAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KCk7XG4gICAgICAoY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkpLmdlbmVyYXRlV2ViR0xDb250ZXh0KFxuICAgICAgICBkZXNjLmNvbmZpZyA/PyBuZXcgQ29uZmlnKCksXG4gICAgICAgIGRlc2MuY2FudmFzLFxuICAgICAgICB0cnVlLFxuICAgICAgICBkZXNjLndlYmdsT3B0aW9uXG4gICAgICApO1xuICAgICAgKGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5zd2l0Y2hEZXB0aFRlc3QodHJ1ZSk7XG4gICAgICBtYXhHUFVEYXRhU3RvcmFnZVNpemUgPVxuICAgICAgICAoY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkpLmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyIS5nZXRNYXhUZXh0dXJlU2l6ZSgpICoqIDIgKlxuICAgICAgICA0IC8qIHJnYmEgKi8gKlxuICAgICAgICA0IC8qIGJ5dGUgKi87XG4gICAgfSBlbHNlIHtcbiAgICAgIG1heEdQVURhdGFTdG9yYWdlU2l6ZSA9IDEwMjQgKiogMiAqIDQgLyogcmdiYSAqLyAqIDQgLyogYnl0ZSAqLztcbiAgICB9XG5cbiAgICBjb25zdCBlbmdpbmUgPSBuZXcgRW5naW5lKGRlc2MuYmFja2VuZCwgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkhLCBtYXhHUFVEYXRhU3RvcmFnZVNpemUsIGRlc2MuY29uZmlnLCByblhSTW9kdWxlKTtcbiAgICBlbmdpbmUuX19lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9IGRlc2MuYmFja2VuZDtcbiAgICBlbmdpbmUuX19jb25maWcuZXZlbnRUYXJnZXREb20gPSBlbmdpbmUuX19jb25maWcuZXZlbnRUYXJnZXREb20gPz8gZGVzYy5jYW52YXM7XG4gICAgaWYgKGRlc2MuYmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGVuZ2luZS5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIGNvbnN0IHdlYmdwdU1vZHVsZSA9IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5nZXRNb2R1bGUoJ3dlYmdwdScpIGFzIFJuV2ViR3B1O1xuICAgICAgZW5naW5lLl9fZnJhbWVSZW5kZXJlciA9IG5ldyB3ZWJncHVNb2R1bGUuV2ViR3B1RnJhbWVSZW5kZXJlcihlbmdpbmUpO1xuICAgIH1cbiAgICBpZiAoZGVzYy5iYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdMMikge1xuICAgICAgZW5naW5lLl9fd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIGNvbnN0IHdlYmdsTW9kdWxlID0gTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpLmdldE1vZHVsZSgnd2ViZ2wnKSBhcyBSbldlYkdMO1xuICAgICAgZW5naW5lLl9fZnJhbWVSZW5kZXJlciA9IG5ldyB3ZWJnbE1vZHVsZS5XZWJHTEZyYW1lUmVuZGVyZXIoZW5naW5lKTtcbiAgICB9XG4gICAgZW5naW5lLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSE7XG5cbiAgICAvLyBBIEdQVSB3aG9zZSBkcml2ZXIgaXMga25vd24gdG8gbWlzcmVuZGVyIHRoZSBjb21wdXRlIGRlZm9ybWF0aW9uIHN3aXRjaGVzIHRoZSBza2lubmVkIGFuZCBtb3JwaGluZ1xuICAgIC8vIG1lc2hlcyBiYWNrIHRvIHRoZSBDUFUgY3VsbGluZyBhbmQgdGhlIHZlcnRleCBzaGFkZXIgZGVmb3JtYXRpb24gKHNlZSBHcHVEcml2ZXJXb3JrYXJvdW5kcykuXG4gICAgaWYgKGdwdUlkZW50aXR5ICE9PSB1bmRlZmluZWQgJiYgZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ1dvcmthcm91bmRFbmFibGVkKSB7XG4gICAgICBjb25zdCBicm9rZW5HcHUgPSBmaW5kQ29tcHV0ZURlZm9ybWF0aW9uQnJva2VuR3B1KGdwdUlkZW50aXR5KTtcbiAgICAgIGlmIChicm9rZW5HcHUgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBlbmdpbmUuY29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCA9IGZhbHNlO1xuICAgICAgICBlbmdpbmUuZW5naW5lU3RhdGUuY29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEdwdSA9IGJyb2tlbkdwdTtcbiAgICAgICAgZW5naW5lLmxvZ2dlci53YXJuKFxuICAgICAgICAgIGBSaG9kb25pdGU6IGNvbXB1dGUgc2tpbm5pbmcgaXMgZGlzYWJsZWQgYmVjYXVzZSB0aGlzIEdQVSAoJHticm9rZW5HcHV9KSBpcyBrbm93biB0byBtaXNyZW5kZXIgaXQuIGAgK1xuICAgICAgICAgICAgJ1NraW5uZWQgYW5kIG1vcnBoaW5nIG1lc2hlcyBhcmUgZGVmb3JtZWQgaW4gdGhlIHZlcnRleCBzaGFkZXJzIGluc3RlYWQsIGFuZCB0aGUgb3RoZXIgbWVzaGVzIGtlZXAgdGhlIEdQVSBjdWxsaW5nLiAnICtcbiAgICAgICAgICAgICdTZXQgQ29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEVuYWJsZWQgPSBmYWxzZSB0byBrZWVwIHRoZSBjb21wdXRlIHNraW5uaW5nLidcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoZGVzYy5ub3RUb0Rpc3BsYXlSbkluZm9BdEluaXQgIT09IHRydWUpIHtcbiAgICAgIGVuZ2luZS5fX2Rpc3BsYXlSbkluZm8oKTtcbiAgICB9XG5cbiAgICBjb25zdCBnbG9iYWxEYXRhUmVwb3NpdG9yeSA9IGVuZ2luZS5fX2dsb2JhbERhdGFSZXBvc2l0b3J5O1xuICAgIGdsb2JhbERhdGFSZXBvc2l0b3J5LmluaXRpYWxpemUoZGVzYy5iYWNrZW5kKTtcblxuICAgIGlmIChkZXNjLmNhbnZhcyAhPSBudWxsICYmIGRlc2MuYmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHTDIpIHtcbiAgICAgIC8vIERlYWwgd2l0aCBXZWJHTCBjb250ZXh0IGxvc3QgYW5kIHJlc3RvcmVcbiAgICAgIGRlc2MuY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoXG4gICAgICAgICd3ZWJnbGNvbnRleHRsb3N0JyxcbiAgICAgICAgKChldmVudDogRXZlbnQpID0+IHtcbiAgICAgICAgICAvLyBDYWxsaW5nIHByZXZlbnREZWZhdWx0IHNpZ25hbHMgdG8gdGhlIHBhZ2UgdGhhdCB5b3UgaW50ZW50IHRvIGhhbmRsZSBjb250ZXh0IHJlc3RvcmF0aW9uLlxuICAgICAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgZW5naW5lLnN0b3BSZW5kZXJMb29wKCk7XG4gICAgICAgICAgZW5naW5lLmxvZ2dlci5lcnJvcignV2ViR0wgY29udGV4dCBsb3N0IG9jY3VycmVkLicpO1xuICAgICAgICB9KS5iaW5kKHRoaXMpXG4gICAgICApO1xuXG4gICAgICBkZXNjLmNhbnZhcy5hZGRFdmVudExpc3RlbmVyKCd3ZWJnbGNvbnRleHRyZXN0b3JlZCcsICgpID0+IHtcbiAgICAgICAgLy8gT25jZSB0aGlzIGZ1bmN0aW9uIGlzIGNhbGxlZCB0aGUgZ2wgY29udGV4dCB3aWxsIGJlIHJlc3RvcmVkIGJ1dCBhbnkgZ3JhcGhpY3MgcmVzb3VyY2VzXG4gICAgICAgIC8vIHRoYXQgd2VyZSBwcmV2aW91c2x5IGxvYWRlZCB3aWxsIGJlIGxvc3QsIHNvIHRoZSBzY2VuZSBzaG91bGQgYmUgcmVsb2FkZWQuXG4gICAgICAgIGVuZ2luZS5sb2dnZXIuZXJyb3IoJ1dlYkdMIGNvbnRleHQgcmVzdG9yZWQuJyk7XG4gICAgICAgIC8vIFRPRE86IEltcGxlbWVudCByZXN0b3JpbmcgdGhlIHByZXZpb3VzIGdyYXBoaWNzIHJlc291cmNlc1xuICAgICAgICAvLyBsb2FkU2NlbmVHcmFwaGljcyhnbCk7XG4gICAgICAgIGVuZ2luZS5yZXN0YXJ0UmVuZGVyTG9vcCgpO1xuICAgICAgfSk7XG4gICAgfVxuXG4gICAgZW5naW5lLl9fZHVtbXlUZXh0dXJlcyA9IGF3YWl0IER1bW15VGV4dHVyZXMuaW5pdChlbmdpbmUpO1xuXG4gICAgZW5naW5lLl9fZW5naW5lU3RhdGUudmlld3BvcnRBc3BlY3RSYXRpbyA9IGRlc2MuY2FudmFzICE9IG51bGwgPyBkZXNjLmNhbnZhcy53aWR0aCAvIGRlc2MuY2FudmFzLmhlaWdodCA6IDE7XG5cbiAgICByZXR1cm4gZW5naW5lO1xuICB9XG5cbiAgcHVibGljIGdldCByZW5kZXJCYWNrZW5kKCkge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyQmFja2VuZDtcbiAgfVxuXG4gIHB1YmxpYyByZXNpemVDYW52YXMod2lkdGg6IG51bWJlciwgaGVpZ2h0OiBudW1iZXIpIHtcbiAgICBjb25zdCByZXBvID0gdGhpcy5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICByZXBvLnJlc2l6ZUNhbnZhcyh3aWR0aCwgaGVpZ2h0KTtcbiAgICB0aGlzLl9fZW5naW5lU3RhdGUudmlld3BvcnRBc3BlY3RSYXRpbyA9IHdpZHRoIC8gaGVpZ2h0O1xuICB9XG5cbiAgcHVibGljIGdldENhbnZhc1NpemUoKSB7XG4gICAgY29uc3QgcmVwbyA9IHRoaXMuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgcmV0dXJuIHJlcG8uZ2V0Q2FudmFzU2l6ZSgpO1xuICB9XG5cbiAgcHVibGljIGdldEN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyKCkge1xuICAgIHJldHVybiAodGhpcy5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgZW50aXR5UmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2VudGl0eVJlcG9zaXRvcnk7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGNvbXBvbmVudFJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jb21wb25lbnRSZXBvc2l0b3J5O1xuICB9XG5cbiAgcHVibGljIGdldCBjb21wb25lbnRNZW1vcnlSZWdpc3RyeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2NvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5O1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJYUiAoVlIpIHN5c3RlbS5cbiAgICogQHRocm93cyBJZiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZCAoc2VlIHtAbGluayBlbmFibGVYUn0gYW5kIGBFbmdpbmVJbml0RGVzY3JpcHRpb24ueHJgKVxuICAgKi9cbiAgcHVibGljIGdldCB3ZWJYUlN5c3RlbSgpOiBXZWJYUlN5c3RlbSB7XG4gICAgaWYgKHRoaXMuX193ZWJYUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoRW5naW5lLl9feHJOb3RFbmFibGVkTWVzc2FnZSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd2ViWFJTeXN0ZW07XG4gIH1cblxuICAvKipcbiAgICogVGhlIFdlYkFSIHN5c3RlbS5cbiAgICogQHRocm93cyBJZiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZCAoc2VlIHtAbGluayBlbmFibGVYUn0gYW5kIGBFbmdpbmVJbml0RGVzY3JpcHRpb24ueHJgKVxuICAgKi9cbiAgcHVibGljIGdldCB3ZWJBUlN5c3RlbSgpOiBXZWJBUlN5c3RlbSB7XG4gICAgaWYgKHRoaXMuX193ZWJBUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoRW5naW5lLl9feHJOb3RFbmFibGVkTWVzc2FnZSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd2ViQVJTeXN0ZW07XG4gIH1cblxuICAvKiogV2hldGhlciB0aGUgWFIgc3VwcG9ydCAoV2ViWFIgYW5kIFdlYkFSIHN5c3RlbXMpIGlzIGVuYWJsZWQuICovXG4gIHB1YmxpYyBnZXQgaXNYUkVuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJYUlN5c3RlbSAhPSBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJYUiBzeXN0ZW0sIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBYUiBzdXBwb3J0IGlzIG5vdCBlbmFibGVkLlxuICAgKiBJbnRlcm5hbCBjb2RlIHVzZXMgaXQgc28gdGhhdCByZW5kZXJpbmcgd2l0aG91dCBYUiBuZXZlciBuZWVkcyB0aGUgWFIgbW9kdWxlLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHB1YmxpYyBnZXQgX3dlYlhSU3lzdGVtSWZFbmFibGVkKCk6IFdlYlhSU3lzdGVtIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJBUiBzeXN0ZW0sIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBYUiBzdXBwb3J0IGlzIG5vdCBlbmFibGVkLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHB1YmxpYyBnZXQgX3dlYkFSU3lzdGVtSWZFbmFibGVkKCk6IFdlYkFSU3lzdGVtIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYkFSU3lzdGVtO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuYWJsZXMgdGhlIFdlYlhSL1dlYkFSIHN1cHBvcnQgYWZ0ZXIgaW5pdGlhbGl6YXRpb24gYnkgbG9hZGluZyB0aGUgWFIgbW9kdWxlLlxuICAgKiBEb2VzIG5vdGhpbmcgd2hlbiBpdCBpcyBhbHJlYWR5IGVuYWJsZWQgKGUuZy4gYnkgYEVuZ2luZS5pbml0KHsgeHI6IHRydWUgfSlgKS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIFdlYlhSIHN5c3RlbVxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHdlYlhSU3lzdGVtID0gYXdhaXQgZW5naW5lLmVuYWJsZVhSKCk7XG4gICAqIGF3YWl0IHdlYlhSU3lzdGVtLnJlYWR5Rm9yV2ViWFIoYnV0dG9uRWxlbWVudCwgYmFzZVBhdGgpO1xuICAgKiBgYGBcbiAgICovXG4gIHB1YmxpYyBhc3luYyBlbmFibGVYUigpOiBQcm9taXNlPFdlYlhSU3lzdGVtPiB7XG4gICAgaWYgKHRoaXMuX193ZWJYUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICBjb25zdCByblhSTW9kdWxlID0gKGF3YWl0IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5sb2FkTW9kdWxlKCd4cicpKSBhcyBSblhSO1xuICAgICAgaWYgKHRoaXMuX193ZWJYUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICAgIHRoaXMuX19pbml0WFJTeXN0ZW1zKHJuWFJNb2R1bGUpO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYlhSU3lzdGVtITtcbiAgfVxuXG4gIHByaXZhdGUgX19pbml0WFJTeXN0ZW1zKHJuWFJNb2R1bGU6IFJuWFIpIHtcbiAgICB0aGlzLl9fd2ViWFJTeXN0ZW0gPSByblhSTW9kdWxlLldlYlhSU3lzdGVtLmluaXQodGhpcyk7XG4gICAgdGhpcy5fX3dlYkFSU3lzdGVtID0gcm5YUk1vZHVsZS5XZWJBUlN5c3RlbS5pbml0KHRoaXMpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX194ck5vdEVuYWJsZWRNZXNzYWdlID1cbiAgICAnVGhlIFhSIHN1cHBvcnQgaXMgbm90IGVuYWJsZWQuIEluaXRpYWxpemUgdGhlIGVuZ2luZSB3aXRoIEVuZ2luZS5pbml0KHsgeHI6IHRydWUgfSkgb3IgY2FsbCAnICtcbiAgICAnYXdhaXQgZW5naW5lLmVuYWJsZVhSKCkgZmlyc3QuIFRoZSBkZWZhdWx0IFJuIG5hbWVzcGFjZSBleHBvcnQgZW5hYmxlcyBpdCBhdXRvbWF0aWNhbGx5Lic7XG5cbiAgcHVibGljIGdldCBtZW1vcnlNYW5hZ2VyKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWVtb3J5TWFuYWdlciE7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGdsb2JhbERhdGFSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnk7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnRzIGxvYWRpbmcgdGhlIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtLiBDYWxsZWQgd2hlbiB0aGUgZmlyc3QgbGlnaHQgaXMgYWRkZWQ7IGFwcGxpY2F0aW9ucyB3aXRob3V0IGxpZ2h0c1xuICAgKiBuZXZlciBkb3dubG9hZCBpdC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfcmVxdWVzdExpZ2h0Q2x1c3RlclN5c3RlbSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5fX2lzRGVzdHJveWVkIHx8IHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW1Qcm9taXNlICE9IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbVByb21pc2UgPSBpbXBvcnQoJy4uL3JlbmRlcmVyL2xpZ2h0Q2x1c3Rlci9MaWdodENsdXN0ZXJTeXN0ZW0nKVxuICAgICAgLnRoZW4oKHsgTGlnaHRDbHVzdGVyU3lzdGVtIH0pID0+IHtcbiAgICAgICAgaWYgKHRoaXMuX19pc0Rlc3Ryb3llZCkge1xuICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fbGlnaHRDbHVzdGVyU3lzdGVtID0gbmV3IExpZ2h0Q2x1c3RlclN5c3RlbSh0aGlzKTtcbiAgICAgICAgdGhpcy5fX2lzTGlnaHRDbHVzdGVyU3lzdGVtTG9hZGVkID0gdHJ1ZTtcbiAgICAgIH0pXG4gICAgICAuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKGBGYWlsZWQgdG8gbG9hZCB0aGUgbGlnaHQgY2x1c3RlciBzeXN0ZW06ICR7ZXJyb3J9YCk7XG4gICAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXYWl0cyBmb3IgdGhlIHJlYWwgbGlnaHQgY2x1c3RlciBzeXN0ZW0uIFRlc3RzIGFuZCBhcHBsaWNhdGlvbnMgdGhhdCBuZWVkIGl0IGltbWVkaWF0ZWx5IGNhbGwgdGhpcy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBhc3luYyBfZW5zdXJlTGlnaHRDbHVzdGVyU3lzdGVtKCk6IFByb21pc2U8SUxpZ2h0Q2x1c3RlclN5c3RlbT4ge1xuICAgIHRoaXMuX3JlcXVlc3RMaWdodENsdXN0ZXJTeXN0ZW0oKTtcbiAgICBhd2FpdCB0aGlzLl9fbGlnaHRDbHVzdGVyU3lzdGVtUHJvbWlzZTtcbiAgICByZXR1cm4gdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgc3lzdGVtIHRoYXQgYnVpbGRzIHRoZSBsaWdodCBsaXN0cyBvZiBDbHVzdGVyZWQgRm9yd2FyZCByZW5kZXJpbmcuXG4gICAqL1xuICBwdWJsaWMgZ2V0IGxpZ2h0Q2x1c3RlclN5c3RlbSgpOiBJTGlnaHRDbHVzdGVyU3lzdGVtIHtcbiAgICByZXR1cm4gdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgbWF0ZXJpYWxSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxSZXBvc2l0b3J5O1xuICB9XG5cbiAgcHVibGljIGdldCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ITtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5ITtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgZHVtbXlUZXh0dXJlcygpIHtcbiAgICByZXR1cm4gdGhpcy5fX2R1bW15VGV4dHVyZXMhO1xuICB9XG5cbiAgcHVibGljIGdldCBlbmdpbmVTdGF0ZSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2VuZ2luZVN0YXRlO1xuICB9XG5cbiAgcHVibGljIGdldCBjb25maWcoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jb25maWc7XG4gIH1cblxuICAvKipcbiAgICogQSB2ZXJzaW9uIHRoYXQgaXMgaW5jcmVtZW50ZWQgd2hlbiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgd2FzIHdyaXR0ZW4gb3V0c2lkZSB0aGUgY29tcG9uZW50IHVwZGF0ZVxuICAgKiBjb3VudHMgdGhhdCB0aGUgcmVuZGVyaW5nIHN0cmF0ZWdpZXMgY29tcGFyZSAoZS5nLiB0aGUgaml0dGVyIG9mIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgb3IgdGhlIHByZXZpb3VzXG4gICAqIHdvcmxkIG1hdHJpY2VzIGl0IGtlZXBzKS4gVGhlIHN0cmF0ZWdpZXMgcmUtdXBsb2FkIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSB3aGVuIGl0IGNoYW5nZWQuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9ncHVJbnN0YW5jZURhdGFWZXJzaW9uKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19ncHVJbnN0YW5jZURhdGFWZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlcXVlc3RzIGFuIHVwbG9hZCBvZiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgaW4gdGhlIG5leHQgcHJlcmVuZGVyIHN0YWdlLiBVbmxpa2UgYSBjb21wb25lbnQgdXBkYXRlLCBpdCBkb2VzXG4gICAqIG5vdCByZS1ydW4gdGhlIGxvZ2ljIHN0YWdlIG9mIHRoZSBjb21wb25lbnRzLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9tYXJrR3B1SW5zdGFuY2VEYXRhRGlydHkoKTogdm9pZCB7XG4gICAgdGhpcy5fX2dwdUluc3RhbmNlRGF0YVZlcnNpb24rKztcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBtb3JwaCB3ZWlnaHRzIHVuaWZvcm0gYnVmZmVyIGFsc28gaG9sZHMgdGhlIGJsZW5kIHNoYXBlIHdlaWdodHMgb2YgdGhlIHByZXZpb3VzIGZyYW1lIChmb3IgdGhlXG4gICAqIG1vdGlvbiB2ZWN0b3JzIG9mIHRlbXBvcmFsIGFudGktYWxpYXNpbmcpLiBTZWUgYEJsZW5kU2hhcGVDb21wb25lbnQuX2dldE1vcnBoV2VpZ2h0c1ZlYzRDb3VudGAuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzUHJldmlvdXNNb3JwaFdlaWdodHNFbmFibGVkO1xuICB9XG5cbiAgLyoqXG4gICAqIE1ha2VzIHRoZSBtb3JwaCB3ZWlnaHRzIHVuaWZvcm0gYnVmZmVyIGhvbGQgdGhlIGJsZW5kIHNoYXBlIHdlaWdodHMgb2YgdGhlIHByZXZpb3VzIGZyYW1lIGFzIHdlbGwuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgY2Fubm90IGJlIHR1cm5lZCBvZmYgYWdhaW46IHRoZSBzaGFkZXJzIGNvbXBpbGVkIGFmdGVyd2FyZHMgZGVjbGFyZSB0aGUgbGFyZ2VyIGJ1ZmZlciwgYW5kIHRoZXkgbXVzdCBrZWVwXG4gICAqIHdvcmtpbmcgd2l0aCBpdC5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZW5hYmxlUHJldmlvdXNNb3JwaFdlaWdodHMoKTogdm9pZCB7XG4gICAgdGhpcy5fX2lzUHJldmlvdXNNb3JwaFdlaWdodHNFbmFibGVkID0gdHJ1ZTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgbG9nZ2VyKCkge1xuICAgIHJldHVybiB0aGlzLl9fbG9nZ2VyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNoYWRlciBwcm9ncmFtIGNhY2hlIGZvciB0aGlzIGVuZ2luZSBpbnN0YW5jZS5cbiAgICogVGhpcyBjYWNoZSBtYXBzIHNoYWRlciB0ZXh0IHRvIGNvbXBpbGVkIHNoYWRlciBwcm9ncmFtIFVJRHMuXG4gICAqIEVhY2ggZW5naW5lIGhhcyBpdHMgb3duIGNhY2hlIHRvIHByZXZlbnQgY3Jvc3MtY29udGFtaW5hdGlvbiBiZXR3ZWVuIFdlYkdMIGNvbnRleHRzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHB1YmxpYyBnZXQgc2hhZGVyUHJvZ3JhbUNhY2hlKCk6IE1hcDxzdHJpbmcsIG51bWJlcj4ge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyUHJvZ3JhbUNhY2hlO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0EsU0FBUyxlQUFlO0FBR3hCLFNBQVMseUNBQXlDO0FBT2xELFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMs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X19yZW5kZXJQYXNzVGlja0NvdW50IiwgIl9fYW5pbWF0aW9uRnJhbWVJZCIsICJfX2FyZ3MiLCAiX19saWdodENsdXN0ZXJTeXN0ZW0iLCAiX19pc0xpZ2h0Q2x1c3RlclN5c3RlbUxvYWRlZCIsICJfX2lzRGVzdHJveWVkIiwgIl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0UHJpbWl0aXZlQ291bnQiLCAiX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19ncHVJbnN0YW5jZURhdGFWZXJzaW9uIiwgIl9faXNQcmV2aW91c01vcnBoV2VpZ2h0c0VuYWJsZWQiLCAiX19zaGFkZXJQcm9ncmFtQ2FjaGUiLCAiX19ncHVUaW1lckVuYWJsZWQiLCAiX19lbmdpbmVVaWQiLCAiX19jb25maWciLCAiX19sb2dnZXIiLCAiX19lbmdpbmVDb3VudCIsICJfX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IiwgIl9fY29tcG9uZW50TWVtb3J5UmVnaXN0cnkiLCAiX19jb21wb25lbnRSZXBvc2l0b3J5IiwgIl9fZW50aXR5UmVwb3NpdG9yeSIsICJfX21hdGVyaWFsUmVwb3NpdG9yeSIsICJfX21lbW9yeU1hbmFnZXIiLCAiX19pbml0WFJTeXN0ZW1zIiwgIl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnkiLCAiX19lbmdpbmVzIiwgIl9fcmVuZGVyTG9vcEZ1bmMiLCAiX19kZXN0cm95UmVzb3VyY2VzIiwgIl9fZHVtbXlUZXh0dXJlcyIsICJfX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSIsICJfX2NsZWFudXBDb21wb25lbnRSdW50aW1lSG9va3MiLCAiX19mcmFtZVJlbmRlcmVyIiwgIl9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvIiwgIl9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvIiwgIl9fZ2V0QW5pbWF0aW9uRnJhbWVPYmplY3QiLCAiX19hbmltYXRpb25GcmFtZU9iamVjdCIsICJfX3dlYlhSU3lzdGVtIiwgIl9fd2ViQVJTeXN0ZW0iLCAiX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzQmVnaW5GcmFtZSIsICJfX3Byb2Nlc3NTdGFnZXMiLCAiX19pc0NvbXBvbmVudFJ1bnRpbWVIb29rRGlydHkiLCAiX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzTWFya1VwZGF0ZWQiLCAiX19kaXNwbGF5Um5JbmZvIiwgIl9fcmVnaXN0ZXJDb3JlQ29tcG9uZW50Q2xhc3NlcyIsICJhZGRGZWF0dXJlIiwgIl9fd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkiLCAiX194ck5vdEVuYWJsZWRNZXNzYWdlIiwgIl9fbGlnaHRDbHVzdGVyU3lzdGVtUHJvbWlzZSJdCn0K
