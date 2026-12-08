// src/foundation/system/Engine.ts
import { VERSION } from "../../version.js";
import { _cleanupWebGLStatesCacheForEngine } from "../../webgl/strategy/WebGLStrategyCommonMethod.js";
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
    this.qB = RenderBackend.None;
    this.sB = new EngineState();
    this.tB = 0;
    this.iB = -1;
    this.xB = [];
    this.BB = new LightClusterSystemStub();
    this.HB = false;
    this.g = false;
    this.EB = -1;
    this.Lc = -1;
    this.FB = -1;
    this.Mc = -1;
    this.IB = 0;
    this.JB = false;
    /** Shader program cache map for this engine instance. Maps shader text to program UIDs. */
    this.QB = /* @__PURE__ */ new Map();
    this.nB = false;
    this.MB = -1;
    this.lB = config != null ? config : new Config();
    this.DB = new Logger();
    this.DB.logLevel = this.lB.logLevel;
    this.MB = _Engine.LB;
    this.qB = renderBackend;
    this.rB = cgApiResourceRepository;
    this.zB = new ComponentMemoryRegistry();
    this.yB = new ComponentRepository(this);
    this.Ze = new EntityRepository(this);
    this.AB = new MaterialRepository();
    this.Ki = MemoryManager.createInstanceIfNotCreated(this, maxGPUDataStorageSize);
    if (rnXRModule != null) {
      this.NB(rnXRModule);
    }
    this.vB = GlobalDataRepository.init(this);
    _Engine.LB++;
  }
  get engineUid() {
    return this.MB;
  }
  static getEngine(objectUid) {
    const engine = _Engine.KB.get(objectUid);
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
    this.uB = void 0;
    this.xB = [];
    this.wA();
  }
  /**
   * Internal method that performs the actual resource cleanup.
   * Called after the render loop has fully stopped.
   */
  wA() {
    var _a, _b;
    this.g = true;
    this.AB._makeShaderInvalidateToAllMaterials();
    const entities = this.Ze._getEntities();
    for (const entity of entities) {
      this.Ze.deleteEntity(entity.entityUID);
    }
    if (Is.exist(this.mB)) {
      this.mB.destroy();
      this.mB = void 0;
    }
    if (Is.exist(this.kB)) {
      this.kB.clearCache();
      try {
        const deviceWrapper = this.kB.getWebGpuDeviceWrapper();
        if (deviceWrapper) {
          deviceWrapper.context.unconfigure();
        }
      } catch (_e) {
      }
    }
    if (Is.exist(this.Ki)) {
      this.Ki.destroy();
      this.Ki = void 0;
    }
    this.RB();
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
    (_b = this.hB) == null ? void 0 : _b.destroy();
    this.zB.destroy();
    this.oB = void 0;
    this.pB = void 0;
    this.tB = 0;
    this.EB = -1;
    this.Lc = -1;
    this.FB = -1;
    _Engine.KB.delete(this.objectUID);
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
    this.uB = renderLoopFunc;
    this.xB = args;
    if (this.iB !== -1) {
      this.stopRenderLoop();
    }
    const animationFrameObject = this.OB();
    this.wB = animationFrameObject;
    const requestAnimationFrame = animationFrameObject.requestAnimationFrame.bind(animationFrameObject);
    const webXRSystem = this.gB;
    const webARSystem = this.jB;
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
      this.iB = requestAnimationFrame(__renderLoopFunc);
    });
    this.iB = requestAnimationFrame(__renderLoopFunc);
  }
  OB() {
    let animationFrameObject = window;
    const webXRSystem = this.gB;
    const webARSystem = this.jB;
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
    const animationFrameObject = (_a = this.wB) != null ? _a : this.OB();
    if (this.iB !== -1) {
      animationFrameObject.cancelAnimationFrame(this.iB);
    }
    this.iB = -1;
    this.wB = void 0;
  }
  /**
   * Restart a render loop.
   */
  restartRenderLoop() {
    if (this.uB != null) {
      this.startRenderLoop(this.uB, ...this.xB);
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
    if (Is.not.exist(this.oB)) {
      const expression = new Expression();
      const renderPassInit = new RenderPass(this);
      renderPassInit.toClearColorBuffer = true;
      renderPassInit.toClearDepthBuffer = true;
      renderPassInit.clearColor = clearColor;
      const renderPassMain = new RenderPass(this);
      expression.addRenderPasses([renderPassInit, renderPassMain]);
      this.oB = expression;
      this.pB = renderPassMain;
    }
    this.pB.clearEntities();
    const entities = this.Ze._getEntities();
    this.pB.addEntities(entities);
    this.process([this.oB]);
  }
  process(value) {
    const frameRenderer = this.hB;
    const gpuTimerEnabled = this.nB;
    if (gpuTimerEnabled) {
      frameRenderer == null ? void 0 : frameRenderer.beginGpuTimer();
    }
    Time._processBegin(this);
    this.SB();
    if (!this.HB && LightComponent.getUpdateCount(this) > 0) {
      this._requestLightClusterSystem();
    }
    let expressions = value;
    if (value instanceof Frame) {
      expressions = value.expressions;
    }
    if (CameraComponent.getCurrent(this) === Component.InvalidObjectUID) {
      _Engine.createCamera(this);
    }
    const time = this.vB.getValue("time", 0);
    time._v[0] = Time.timeFromSystemStart;
    this.TB(expressions);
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
    return this.nB;
  }
  set gpuTimerEnabled(flag) {
    this.nB = flag;
  }
  /**
   * Whether the GPU time can be measured in this environment.
   * Browsers may not expose GPU timer queries (e.g. for privacy reasons or on some platforms).
   */
  get isGpuTimerSupported() {
    var _a, _b;
    return (_b = (_a = this.hB) == null ? void 0 : _a.isGpuTimerSupported) != null ? _b : false;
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
    if (!this.nB) {
      return void 0;
    }
    return (_a = this.hB) == null ? void 0 : _a.lastGpuTimeMilliseconds;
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
    if (!this.nB) {
      return void 0;
    }
    return (_a = this.hB) == null ? void 0 : _a.lastPassGpuTimesMilliseconds;
  }
  /**
   * Runs the process stages of the components. The frame renderer of the backend runs the Render stage; the
   * other stages run only when a component changed since the last frame, or when the frame renderer requires them.
   */
  TB(expressions) {
    const frameRenderer = this.hB;
    const componentTids = this.yB.getComponentTIDs();
    for (const stage of Component._processStages) {
      if (stage === ProcessStage.Render) {
        if (frameRenderer != null) {
          this.tB = frameRenderer.render(expressions, this.tB);
        }
      } else if ((frameRenderer == null ? void 0 : frameRenderer.requiresNonRenderStages) === true || MeshRendererComponent.hasPendingLoad || this.UB() || TransformComponent.getUpdateCount(this) !== this.Lc || CameraComponent.getCurrentCameraUpdateCount(this) !== this.EB || Primitive.getPrimitiveCount() !== this.FB || LightComponent.getUpdateCount(this) !== this.Mc) {
        const commonMethodName = `common_${stage.methodName}`;
        for (const componentTid of componentTids) {
          const componentClass = ComponentRepository.getComponentClass(componentTid);
          const componentClass_commonMethod = componentClass[commonMethodName];
          if (componentClass_commonMethod) {
            componentClass_commonMethod({
              renderBackend: this.qB,
              renderPass: void 0,
              processStage: stage,
              renderPassTickCount: this.tB,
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
    this.EB = CameraComponent.getCurrentCameraUpdateCount(this);
    this.VB();
    this.Lc = TransformComponent.getUpdateCount(this);
    this.FB = Primitive.getPrimitiveCount();
    this.Mc = LightComponent.getUpdateCount(this);
  }
  SB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.beginFrame) == null ? void 0 : _a.call(hooks, this);
    }
  }
  UB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      if (((_a = hooks.isDirty) == null ? void 0 : _a.call(hooks, this)) === true) {
        return true;
      }
    }
    return false;
  }
  VB() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.markUpdated) == null ? void 0 : _a.call(hooks, this);
    }
  }
  RB() {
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
  WB() {
    console.log(
      `%cRhodonite%cWeb3D Library%c %cversion%c${VERSION.version}%c %cbranch%c${VERSION.branch}%c %cmode%c${this.qB.str}`,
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
  static XB() {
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
    _Engine.XB();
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
    engine.sB.currentRenderBackend = desc.backend;
    engine.lB.eventTargetDom = (_f = engine.lB.eventTargetDom) != null ? _f : desc.canvas;
    if (desc.backend === RenderBackend.WebGPU) {
      engine.kB = cgApiResourceRepository;
      const webgpuModule = ModuleManager.getInstance().getModule("webgpu");
      engine.hB = new webgpuModule.WebGpuFrameRenderer(engine);
    }
    if (desc.backend === RenderBackend.WebGL2) {
      engine.GB = cgApiResourceRepository;
      const webglModule = ModuleManager.getInstance().getModule("webgl");
      engine.hB = new webglModule.WebGLFrameRenderer(engine);
    }
    engine.rB = cgApiResourceRepository;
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
      engine.WB();
    }
    const globalDataRepository = engine.vB;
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
    engine.mB = await DummyTextures.init(engine);
    engine.sB.viewportAspectRatio = desc.canvas != null ? desc.canvas.width / desc.canvas.height : 1;
    return engine;
  }
  get renderBackend() {
    return this.qB;
  }
  resizeCanvas(width, height) {
    const repo = this.cgApiResourceRepository;
    repo.resizeCanvas(width, height);
    this.sB.viewportAspectRatio = width / height;
  }
  getCanvasSize() {
    const repo = this.cgApiResourceRepository;
    return repo.getCanvasSize();
  }
  getCurrentWebGLContextWrapper() {
    return this.rB.currentWebGLContextWrapper;
  }
  get entityRepository() {
    return this.Ze;
  }
  get componentRepository() {
    return this.yB;
  }
  get componentMemoryRegistry() {
    return this.zB;
  }
  /**
   * The WebXR (VR) system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webXRSystem() {
    if (this.gB == null) {
      throw new Error(_Engine.PB);
    }
    return this.gB;
  }
  /**
   * The WebAR system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webARSystem() {
    if (this.jB == null) {
      throw new Error(_Engine.PB);
    }
    return this.jB;
  }
  /** Whether the XR support (WebXR and WebAR systems) is enabled. */
  get isXREnabled() {
    return this.gB != null;
  }
  /**
   * The WebXR system, or undefined when the XR support is not enabled.
   * Internal code uses it so that rendering without XR never needs the XR module.
   * @internal
   */
  get _webXRSystemIfEnabled() {
    return this.gB;
  }
  /**
   * The WebAR system, or undefined when the XR support is not enabled.
   * @internal
   */
  get _webARSystemIfEnabled() {
    return this.jB;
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
    if (this.gB == null) {
      const rnXRModule = await ModuleManager.getInstance().loadModule("xr");
      if (this.gB == null) {
        this.NB(rnXRModule);
      }
    }
    return this.gB;
  }
  NB(rnXRModule) {
    this.gB = rnXRModule.WebXRSystem.init(this);
    this.jB = rnXRModule.WebARSystem.init(this);
  }
  get memoryManager() {
    return this.Ki;
  }
  get globalDataRepository() {
    return this.vB;
  }
  /**
   * Starts loading the light cluster system. Called when the first light is added; applications without lights
   * never download it.
   * @internal
   */
  _requestLightClusterSystem() {
    if (this.g || this.CB != null) {
      return;
    }
    this.CB = import("../renderer/lightCluster/LightClusterSystem.js").then(({ LightClusterSystem }) => {
      if (this.g) {
        return;
      }
      this.BB = new LightClusterSystem(this);
      this.HB = true;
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
    await this.CB;
    return this.BB;
  }
  /**
   * The system that builds the light lists of Clustered Forward rendering.
   */
  get lightClusterSystem() {
    return this.BB;
  }
  get materialRepository() {
    return this.AB;
  }
  get webglResourceRepository() {
    return this.GB;
  }
  get cgApiResourceRepository() {
    return this.rB;
  }
  get webGpuResourceRepository() {
    return this.kB;
  }
  get dummyTextures() {
    return this.mB;
  }
  get engineState() {
    return this.sB;
  }
  get config() {
    return this.lB;
  }
  /**
   * A version that is incremented when the GPU instance data was written outside the component update
   * counts that the rendering strategies compare (e.g. the jitter of temporal anti-aliasing or the previous
   * world matrices it keeps). The strategies re-upload the GPU instance data when it changed.
   *
   * @internal
   */
  get _gpuInstanceDataVersion() {
    return this.IB;
  }
  /**
   * Requests an upload of the GPU instance data in the next prerender stage. Unlike a component update, it does
   * not re-run the logic stage of the components.
   *
   * @internal
   */
  _markGpuInstanceDataDirty() {
    this.IB++;
  }
  /**
   * Whether the morph weights uniform buffer also holds the blend shape weights of the previous frame (for the
   * motion vectors of temporal anti-aliasing). See `BlendShapeComponent._getMorphWeightsVec4Count`.
   *
   * @internal
   */
  get _isPreviousMorphWeightsEnabled() {
    return this.JB;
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
    this.JB = true;
  }
  get logger() {
    return this.DB;
  }
  /**
   * Gets the shader program cache for this engine instance.
   * This cache maps shader text to compiled shader program UIDs.
   * Each engine has its own cache to prevent cross-contamination between WebGL contexts.
   * @internal
   */
  get shaderProgramCache() {
    return this.QB;
  }
};
/**
 * Whether `Engine.init` loads the XR support when `EngineInitDescription.xr` is omitted.
 * The default `Rn` namespace export sets it to true for compatibility.
 * @internal
 */
_Engine._loadXRByDefault = false;
_Engine.KB = /* @__PURE__ */ new Map();
_Engine.LB = 0;
_Engine.PB = "The XR support is not enabled. Initialize the engine with Engine.init({ xr: true }) or call await engine.enableXR() first. The default Rn namespace export enables it automatically.";
var Engine = _Engine;
export {
  Engine
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBCeXRlLCBJbmRleCwgT2JqZWN0VUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgVkVSU0lPTiB9IGZyb20gJy4uLy4uL3ZlcnNpb24nO1xuaW1wb3J0IHR5cGUgeyBSbldlYkdMIH0gZnJvbSAnLi4vLi4vd2ViZ2wvbWFpbic7XG5pbXBvcnQgdHlwZSB7IFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vd2ViZ2wvcmVzb3VyY2VzL1dlYkdMUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB7IF9jbGVhbnVwV2ViR0xTdGF0ZXNDYWNoZUZvckVuZ2luZSB9IGZyb20gJy4uLy4uL3dlYmdsL3N0cmF0ZWd5L1dlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVEZXZpY2VXcmFwcGVyIH0gZnJvbSAnLi4vLi4vd2ViZ3B1L2NvbnRleHQvV2ViR3B1RGV2aWNlV3JhcHBlcic7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR3B1IH0gZnJvbSAnLi4vLi4vd2ViZ3B1L21haW4nO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi8uLi93ZWJncHUvcmVzb3VyY2VzL1dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IFJuWFIgfSBmcm9tICcuLi8uLi94ci9tYWluJztcbmltcG9ydCB0eXBlIHsgV2ViQVJTeXN0ZW0gfSBmcm9tICcuLi8uLi94ci9XZWJBUlN5c3RlbSc7XG5pbXBvcnQgdHlwZSB7IFdlYlhSU3lzdGVtIH0gZnJvbSAnLi4vLi4veHIvV2ViWFJTeXN0ZW0nO1xuaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IGNyZWF0ZUNhbWVyYUVudGl0eSB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL2NyZWF0ZUNhbWVyYUVudGl0eSc7XG5pbXBvcnQgeyBMaWdodENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hSZW5kZXJlckNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTWVzaFJlbmRlcmVyL01lc2hSZW5kZXJlckNvbXBvbmVudCc7XG5pbXBvcnQgeyBTY2VuZUdyYXBoQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgU2tlbGV0YWxDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL1NrZWxldGFsL1NrZWxldGFsQ29tcG9uZW50JztcbmltcG9ydCB7IFRyYW5zZm9ybUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvVHJhbnNmb3JtL1RyYW5zZm9ybUNvbXBvbmVudCc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBDb21wb25lbnRNZW1vcnlSZWdpc3RyeSB9IGZyb20gJy4uL2NvcmUvQ29tcG9uZW50TWVtb3J5UmVnaXN0cnknO1xuaW1wb3J0IHsgQ29tcG9uZW50UmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvQ29tcG9uZW50UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzIH0gZnJvbSAnLi4vY29yZS9Db21wb25lbnRSdW50aW1lSG9va3MnO1xuaW1wb3J0IHsgQ29uZmlnIH0gZnJvbSAnLi4vY29yZS9Db25maWcnO1xuaW1wb3J0IHsgRW50aXR5UmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvRW50aXR5UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBHbG9iYWxEYXRhUmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvR2xvYmFsRGF0YVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgTWVtb3J5TWFuYWdlciB9IGZyb20gJy4uL2NvcmUvTWVtb3J5TWFuYWdlcic7XG5pbXBvcnQgeyBSbk9iamVjdCB9IGZyb20gJy4uL2NvcmUvUm5PYmplY3QnO1xuaW1wb3J0IHsgQ2FtZXJhVHlwZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0NhbWVyYVR5cGUnO1xuaW1wb3J0IHsgUHJvY2Vzc1N0YWdlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvUHJvY2Vzc1N0YWdlJztcbmltcG9ydCB7IFJlbmRlckJhY2tlbmQsIHR5cGUgUmVuZGVyQmFja2VuZEVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgeyBfY2xlYW51cEdpem1vc0ZvckVuZ2luZSB9IGZyb20gJy4uL2dpem1vcy9HaXptb1JlZ2lzdHJ5JztcbmltcG9ydCB0eXBlIHsgSVNjZW5lR3JhcGhFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgeyBfY2xlYW51cFJlbmRlclBhc3NIZWxwZXJGb3JFbmdpbmUgfSBmcm9tICcuLi9oZWxwZXJzL1JlbmRlclBhc3NIZWxwZXInO1xuaW1wb3J0IHsgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9BYnN0cmFjdE1hdGVyaWFsQ29udGVudCc7XG5pbXBvcnQgeyBEdW1teVRleHR1cmVzIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvRHVtbXlUZXh0dXJlcyc7XG5pbXBvcnQgeyBNYXRlcmlhbFJlcG9zaXRvcnkgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbFJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBTY2FsYXIgfSBmcm9tICcuLi9tYXRoL1NjYWxhcic7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IFRpbWUgfSBmcm9tICcuLi9taXNjL1RpbWUnO1xuaW1wb3J0IHsgX2dldFBoeXNpY3NCYWNrZW5kIH0gZnJvbSAnLi4vcGh5c2ljcy9QaHlzaWNzQmFja2VuZCc7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSwgdHlwZSBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBFeHByZXNzaW9uIH0gZnJvbSAnLi4vcmVuZGVyZXIvRXhwcmVzc2lvbic7XG5pbXBvcnQgeyBGcmFtZSB9IGZyb20gJy4uL3JlbmRlcmVyL0ZyYW1lJztcbmltcG9ydCB0eXBlIHsgRnJhbWVSZW5kZXJlciB9IGZyb20gJy4uL3JlbmRlcmVyL0ZyYW1lUmVuZGVyZXInO1xuaW1wb3J0IHR5cGUgeyBJTGlnaHRDbHVzdGVyU3lzdGVtIH0gZnJvbSAnLi4vcmVuZGVyZXIvbGlnaHRDbHVzdGVyL0xpZ2h0Q2x1c3RlclN5c3RlbVN0dWInO1xuaW1wb3J0IHsgTGlnaHRDbHVzdGVyU3lzdGVtU3R1YiB9IGZyb20gJy4uL3JlbmRlcmVyL2xpZ2h0Q2x1c3Rlci9MaWdodENsdXN0ZXJTeXN0ZW1TdHViJztcbmltcG9ydCB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB7IEVuZ2luZVN0YXRlIH0gZnJvbSAnLi9FbmdpbmVTdGF0ZSc7XG5pbXBvcnQgeyBkZXRlY3RHcHVJZGVudGl0eSwgZmluZENvbXB1dGVEZWZvcm1hdGlvbkJyb2tlbkdwdSwgdHlwZSBHcHVJZGVudGl0eSB9IGZyb20gJy4vR3B1RHJpdmVyV29ya2Fyb3VuZHMnO1xuaW1wb3J0IHsgTW9kdWxlTWFuYWdlciB9IGZyb20gJy4vTW9kdWxlTWFuYWdlcic7XG5cbi8qKlxuICogVGhlIGFyZ3VtZW50IHR5cGUgZm9yIEVuZ2luZS5pbml0KCkgbWV0aG9kLlxuICovXG5pbnRlcmZhY2UgRW5naW5lSW5pdERlc2NyaXB0aW9uIHtcbiAgYmFja2VuZDogUmVuZGVyQmFja2VuZEVudW07XG4gIGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQ7XG4gIHdlYmdsT3B0aW9uPzogV2ViR0xDb250ZXh0QXR0cmlidXRlcztcbiAgbm90VG9EaXNwbGF5Um5JbmZvQXRJbml0PzogYm9vbGVhbjtcbiAgY29uZmlnPzogQ29uZmlnO1xuICAvKipcbiAgICogTG9hZHMgdGhlIFdlYlhSL1dlYkFSIHN1cHBvcnQgKGBlbmdpbmUud2ViWFJTeXN0ZW1gLCBgZW5naW5lLndlYkFSU3lzdGVtYCkgZHVyaW5nIGluaXRpYWxpemF0aW9uLlxuICAgKiBEZWZhdWx0cyB0byBmYWxzZSBmb3IgbmFtZWQgaW1wb3J0cywgYW5kIHRvIHRydWUgd2hlbiB0aGUgZGVmYXVsdCBgUm5gIG5hbWVzcGFjZSBleHBvcnQgaXMgdXNlZC5cbiAgICogSXQgY2FuIGFsc28gYmUgZW5hYmxlZCBsYXRlciB3aXRoIGBhd2FpdCBlbmdpbmUuZW5hYmxlWFIoKWAuXG4gICAqL1xuICB4cj86IGJvb2xlYW47XG59XG5cbi8qKlxuICogVGhlIGVuZ2luZSBjbGFzcyBpcyB0aGUgZW50cnkgcG9pbnQgb2YgdGhlIFJob2Rvbml0ZSBsaWJyYXJ5LlxuICpcbiAqIEBleGFtcGxlXG4gKiBgYGBcbiAqIGNvbnN0IGVuZ2luZSA9IGF3YWl0IFJuLkVuZ2luZS5pbml0KHtcbiAqICAgYmFja2VuZDogUm4uUmVuZGVyQmFja2VuZC5XZWJHTDIsXG4gKiAgIGNhbnZhczogZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3dvcmxkJykgYXMgSFRNTENhbnZhc0VsZW1lbnQsXG4gKiB9KTtcbiAqXG4gKiAuLi4gKGNyZWF0ZSBzb21ldGhpbmcpIC4uLlxuICpcbiAqIGVuZ2luZS5zdGFydFJlbmRlckxvb3AoKHRpbWUsIF9teUFyZzEsIF9teUFyZzIpID0+IHtcbiAqICAgZW5naW5lLnByb2Nlc3MoW2V4cHJlc3Npb25dKTtcbiAqIH0sIG15QXJnMSwgbXlBcmcyKTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgRW5naW5lIGV4dGVuZHMgUm5PYmplY3Qge1xuICBwcml2YXRlIF9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvPzogRXhwcmVzc2lvbjtcbiAgcHJpdmF0ZSBfX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0bz86IFJlbmRlclBhc3M7XG4gIHByaXZhdGUgX19yZW5kZXJCYWNrZW5kOiBSZW5kZXJCYWNrZW5kRW51bSA9IFJlbmRlckJhY2tlbmQuTm9uZTtcbiAgcHJpdmF0ZSBfX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5OiBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeT86IFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5PzogV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fZW5naW5lU3RhdGUgPSBuZXcgRW5naW5lU3RhdGUoKTtcbiAgcHJpdmF0ZSBfX3JlbmRlclBhc3NUaWNrQ291bnQgPSAwO1xuICBwcml2YXRlIF9fYW5pbWF0aW9uRnJhbWVJZCA9IC0xO1xuICAvKiogVGhlIG9iamVjdCAoV2luZG93IG9yIFhSU2Vzc2lvbikgdGhhdCBvd25zIHRoZSBjdXJyZW50IGFuaW1hdGlvbiBmcmFtZSBjYWxsYmFjay4gKi9cbiAgcHJpdmF0ZSBfX2FuaW1hdGlvbkZyYW1lT2JqZWN0PzogV2luZG93IHwgWFJTZXNzaW9uO1xuXG4gIHByaXZhdGUgX19yZW5kZXJMb29wRnVuYz86ICh0aW1lOiBudW1iZXIsIC4uLmFyZ3M6IGFueVtdKSA9PiB2b2lkO1xuICBwcml2YXRlIF9fYXJnczogdW5rbm93bltdID0gW107XG4gIHByaXZhdGUgX193ZWJYUlN5c3RlbT86IFdlYlhSU3lzdGVtO1xuICBwcml2YXRlIF9fd2ViQVJTeXN0ZW0/OiBXZWJBUlN5c3RlbTtcbiAgLyoqXG4gICAqIFdoZXRoZXIgYEVuZ2luZS5pbml0YCBsb2FkcyB0aGUgWFIgc3VwcG9ydCB3aGVuIGBFbmdpbmVJbml0RGVzY3JpcHRpb24ueHJgIGlzIG9taXR0ZWQuXG4gICAqIFRoZSBkZWZhdWx0IGBSbmAgbmFtZXNwYWNlIGV4cG9ydCBzZXRzIGl0IHRvIHRydWUgZm9yIGNvbXBhdGliaWxpdHkuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9sb2FkWFJCeURlZmF1bHQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2VudGl0eVJlcG9zaXRvcnk6IEVudGl0eVJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX19jb21wb25lbnRSZXBvc2l0b3J5OiBDb21wb25lbnRSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fY29tcG9uZW50TWVtb3J5UmVnaXN0cnk6IENvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5O1xuICBwcml2YXRlIF9fbWVtb3J5TWFuYWdlcj86IE1lbW9yeU1hbmFnZXI7XG4gIHByaXZhdGUgX19tYXRlcmlhbFJlcG9zaXRvcnk6IE1hdGVyaWFsUmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX2dsb2JhbERhdGFSZXBvc2l0b3J5OiBHbG9iYWxEYXRhUmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX2xpZ2h0Q2x1c3RlclN5c3RlbTogSUxpZ2h0Q2x1c3RlclN5c3RlbSA9IG5ldyBMaWdodENsdXN0ZXJTeXN0ZW1TdHViKCk7XG4gIHByaXZhdGUgX19saWdodENsdXN0ZXJTeXN0ZW1Qcm9taXNlPzogUHJvbWlzZTx2b2lkPjtcbiAgcHJpdmF0ZSBfX2lzTGlnaHRDbHVzdGVyU3lzdGVtTG9hZGVkID0gZmFsc2U7XG4gIHByaXZhdGUgX19pc0Rlc3Ryb3llZCA9IGZhbHNlO1xuICBwcml2YXRlIF9fY29uZmlnOiBDb25maWc7XG4gIHByaXZhdGUgX19sb2dnZXI6IExvZ2dlcjtcbiAgcHJpdmF0ZSBfX2R1bW15VGV4dHVyZXM/OiBEdW1teVRleHR1cmVzO1xuICBwcml2YXRlIF9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFByaW1pdGl2ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2dwdUluc3RhbmNlRGF0YVZlcnNpb24gPSAwO1xuICBwcml2YXRlIF9faXNQcmV2aW91c01vcnBoV2VpZ2h0c0VuYWJsZWQgPSBmYWxzZTtcbiAgLyoqIFNoYWRlciBwcm9ncmFtIGNhY2hlIG1hcCBmb3IgdGhpcyBlbmdpbmUgaW5zdGFuY2UuIE1hcHMgc2hhZGVyIHRleHQgdG8gcHJvZ3JhbSBVSURzLiAqL1xuICBwcml2YXRlIF9fc2hhZGVyUHJvZ3JhbUNhY2hlOiBNYXA8c3RyaW5nLCBudW1iZXI+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fZ3B1VGltZXJFbmFibGVkID0gZmFsc2U7XG4gIC8qKiBSdW5zIHRoZSBSZW5kZXIgc3RhZ2U7IHVuZGVmaW5lZCBmb3IgUmVuZGVyQmFja2VuZC5Ob25lLiAqL1xuICBwcml2YXRlIF9fZnJhbWVSZW5kZXJlcj86IEZyYW1lUmVuZGVyZXI7XG4gIHByaXZhdGUgc3RhdGljIF9fZW5naW5lczogTWFwPE9iamVjdFVJRCwgRW5naW5lPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19lbmdpbmVDb3VudCA9IDA7XG4gIHByaXZhdGUgX19lbmdpbmVVaWQ6IEluZGV4ID0gLTE7XG5cbiAgcHJpdmF0ZSBjb25zdHJ1Y3RvcihcbiAgICByZW5kZXJCYWNrZW5kOiBSZW5kZXJCYWNrZW5kRW51bSxcbiAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeTogSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LFxuICAgIG1heEdQVURhdGFTdG9yYWdlU2l6ZTogQnl0ZSxcbiAgICBjb25maWc/OiBDb25maWcsXG4gICAgcm5YUk1vZHVsZT86IFJuWFJcbiAgKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLl9fY29uZmlnID0gY29uZmlnID8/IG5ldyBDb25maWcoKTtcbiAgICB0aGlzLl9fbG9nZ2VyID0gbmV3IExvZ2dlcigpO1xuICAgIHRoaXMuX19sb2dnZXIubG9nTGV2ZWwgPSB0aGlzLl9fY29uZmlnLmxvZ0xldmVsO1xuICAgIHRoaXMuX19lbmdpbmVVaWQgPSBFbmdpbmUuX19lbmdpbmVDb3VudDtcbiAgICB0aGlzLl9fcmVuZGVyQmFja2VuZCA9IHJlbmRlckJhY2tlbmQ7XG4gICAgdGhpcy5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgdGhpcy5fX2NvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5ID0gbmV3IENvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5KCk7XG4gICAgdGhpcy5fX2NvbXBvbmVudFJlcG9zaXRvcnkgPSBuZXcgQ29tcG9uZW50UmVwb3NpdG9yeSh0aGlzKTtcbiAgICB0aGlzLl9fZW50aXR5UmVwb3NpdG9yeSA9IG5ldyBFbnRpdHlSZXBvc2l0b3J5KHRoaXMpO1xuICAgIHRoaXMuX19tYXRlcmlhbFJlcG9zaXRvcnkgPSBuZXcgTWF0ZXJpYWxSZXBvc2l0b3J5KCk7XG4gICAgdGhpcy5fX21lbW9yeU1hbmFnZXIgPSBNZW1vcnlNYW5hZ2VyLmNyZWF0ZUluc3RhbmNlSWZOb3RDcmVhdGVkKHRoaXMsIG1heEdQVURhdGFTdG9yYWdlU2l6ZSk7XG4gICAgLy8gVGhlIFhSIHN5c3RlbXMgY3JlYXRlIHRoZWlyIHZpZXdlciBhbmQgY2FtZXJhIGVudGl0aWVzLCBzbyB0aGV5IGFyZSBpbml0aWFsaXplZCBhdCB0aGUgc2FtZSBwb2ludCBhc1xuICAgIC8vIGJlZm9yZSB0aGUgWFIgc3VwcG9ydCBiZWNhbWUgb3B0aW9uYWw7IGVudGl0eSBhbmQgY29tcG9uZW50IElEcyBzdGF5IHVuY2hhbmdlZCB3aGVuIGl0IGlzIGVuYWJsZWQuXG4gICAgaWYgKHJuWFJNb2R1bGUgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2luaXRYUlN5c3RlbXMocm5YUk1vZHVsZSk7XG4gICAgfVxuICAgIHRoaXMuX19nbG9iYWxEYXRhUmVwb3NpdG9yeSA9IEdsb2JhbERhdGFSZXBvc2l0b3J5LmluaXQodGhpcyk7XG4gICAgRW5naW5lLl9fZW5naW5lQ291bnQrKztcbiAgfVxuXG4gIHB1YmxpYyBnZXQgZW5naW5lVWlkKCkge1xuICAgIHJldHVybiB0aGlzLl9fZW5naW5lVWlkO1xuICB9XG5cbiAgcHVibGljIHN0YXRpYyBnZXRFbmdpbmUob2JqZWN0VWlkOiBPYmplY3RVSUQpIHtcbiAgICBjb25zdCBlbmdpbmUgPSBFbmdpbmUuX19lbmdpbmVzLmdldChvYmplY3RVaWQpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QoZW5naW5lKSkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIGVuZ2luZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGUgZW5naW5lIGFuZCByZWxlYXNlcyBhbGwgYXNzb2NpYXRlZCByZXNvdXJjZXMuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIHBlcmZvcm1zIGEgY29tcHJlaGVuc2l2ZSBjbGVhbnVwIG9mIGFsbCBlbmdpbmUgcmVzb3VyY2VzIGluY2x1ZGluZzpcbiAgICogLSBTdG9wcGluZyB0aGUgcmVuZGVyIGxvb3BcbiAgICogLSBJbnZhbGlkYXRpbmcgYWxsIHNoYWRlciBjYWNoZXMgaW4gbWF0ZXJpYWxzXG4gICAqIC0gRGVsZXRpbmcgYWxsIGVudGl0aWVzIGFuZCB0aGVpciBjb21wb25lbnRzXG4gICAqIC0gRGVzdHJveWluZyBhbGwgdGV4dHVyZXMgKGluY2x1ZGluZyBkdW1teSB0ZXh0dXJlcylcbiAgICogLSBDbGVhcmluZyBtYXRlcmlhbCByZXBvc2l0b3J5IGRhdGFcbiAgICogLSBSZWxlYXNpbmcgR1BVIHJlc291cmNlcyAoV2ViR0wvV2ViR1BVKVxuICAgKiAtIENsZWFyaW5nIG1lbW9yeSBtYW5hZ2VyIGJ1ZmZlcnNcbiAgICpcbiAgICogQWZ0ZXIgY2FsbGluZyB0aGlzIG1ldGhvZCwgdGhlIGVuZ2luZSBpbnN0YW5jZSBzaG91bGQgbm90IGJlIHVzZWQuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgZW5naW5lID0gYXdhaXQgUm4uRW5naW5lLmluaXQoeyAuLi4gfSk7XG4gICAqIC8vIC4uLiB1c2UgdGhlIGVuZ2luZSAuLi5cbiAgICogZW5naW5lLmRlc3Ryb3koKTsgLy8gQ2xlYW4gdXAgYWxsIHJlc291cmNlc1xuICAgKiBgYGBcbiAgICovXG4gIHB1YmxpYyBkZXN0cm95KCk6IHZvaWQge1xuICAgIHRoaXMuc3RvcFJlbmRlckxvb3AoKTtcbiAgICB0aGlzLl9fcmVuZGVyTG9vcEZ1bmMgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX2FyZ3MgPSBbXTtcbiAgICB0aGlzLl9fZGVzdHJveVJlc291cmNlcygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCB0aGF0IHBlcmZvcm1zIHRoZSBhY3R1YWwgcmVzb3VyY2UgY2xlYW51cC5cbiAgICogQ2FsbGVkIGFmdGVyIHRoZSByZW5kZXIgbG9vcCBoYXMgZnVsbHkgc3RvcHBlZC5cbiAgICovXG4gIHByaXZhdGUgX19kZXN0cm95UmVzb3VyY2VzKCk6IHZvaWQge1xuICAgIHRoaXMuX19pc0Rlc3Ryb3llZCA9IHRydWU7XG5cbiAgICAvLyBJbnZhbGlkYXRlIGFsbCBzaGFkZXIgY2FjaGVzIGluIG1hdGVyaWFscyBiZWZvcmUgZGVsZXRpbmcgZW50aXRpZXNcbiAgICAvLyBUaGlzIGVuc3VyZXMgc2hhZGVycyB3aWxsIGJlIHJlY29tcGlsZWQgd2l0aCBuZXcgV2ViR0wgcmVzb3VyY2VzIG9uIG5leHQgZW5naW5lIGluaXRcbiAgICB0aGlzLl9fbWF0ZXJpYWxSZXBvc2l0b3J5Ll9tYWtlU2hhZGVySW52YWxpZGF0ZVRvQWxsTWF0ZXJpYWxzKCk7XG5cbiAgICAvLyBEZWxldGUgYWxsIGVudGl0aWVzICh0aGlzIGFsc28gY2xlYW5zIHVwIGFsbCBjb21wb25lbnRzKVxuICAgIGNvbnN0IGVudGl0aWVzID0gdGhpcy5fX2VudGl0eVJlcG9zaXRvcnkuX2dldEVudGl0aWVzKCk7XG4gICAgZm9yIChjb25zdCBlbnRpdHkgb2YgZW50aXRpZXMpIHtcbiAgICAgIHRoaXMuX19lbnRpdHlSZXBvc2l0b3J5LmRlbGV0ZUVudGl0eShlbnRpdHkuZW50aXR5VUlEKTtcbiAgICB9XG5cbiAgICAvLyBEZXN0cm95IGR1bW15IHRleHR1cmVzXG4gICAgaWYgKElzLmV4aXN0KHRoaXMuX19kdW1teVRleHR1cmVzKSkge1xuICAgICAgdGhpcy5fX2R1bW15VGV4dHVyZXMuZGVzdHJveSgpO1xuICAgICAgdGhpcy5fX2R1bW15VGV4dHVyZXMgPSB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgLy8gQ2xlYXIgV2ViR1BVIGNhY2hlIGFuZCB1bmNvbmZpZ3VyZSBjb250ZXh0IGlmIHVzaW5nIFdlYkdQVVxuICAgIGlmIChJcy5leGlzdCh0aGlzLl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5KSkge1xuICAgICAgdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5jbGVhckNhY2hlKCk7XG4gICAgICAvLyBVbmNvbmZpZ3VyZSB0aGUgV2ViR1BVIGNhbnZhcyBjb250ZXh0IHRvIGFsbG93IGl0IHRvIGJlIHJlY29uZmlndXJlZCBvbiBuZXh0IGluaXRcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IGRldmljZVdyYXBwZXIgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdwdURldmljZVdyYXBwZXIoKTtcbiAgICAgICAgaWYgKGRldmljZVdyYXBwZXIpIHtcbiAgICAgICAgICBkZXZpY2VXcmFwcGVyLmNvbnRleHQudW5jb25maWd1cmUoKTtcbiAgICAgICAgfVxuICAgICAgfSBjYXRjaCAoX2UpIHtcbiAgICAgICAgLy8gSWdub3JlIGVycm9ycyBpZiBkZXZpY2Ugd3JhcHBlciBpcyBub3QgYXZhaWxhYmxlXG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gRGVzdHJveSBtZW1vcnkgbWFuYWdlciBhbmQgcmVsZWFzZSBhbGxvY2F0ZWQgYnVmZmVyc1xuICAgIGlmIChJcy5leGlzdCh0aGlzLl9fbWVtb3J5TWFuYWdlcikpIHtcbiAgICAgIHRoaXMuX19tZW1vcnlNYW5hZ2VyLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuX19tZW1vcnlNYW5hZ2VyID0gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIC8vIE9wdGlvbmFsIGNvbXBvbmVudCBtb2R1bGVzIGNsZWFuIHVwIHRoZWlyIG93biBFbmdpbmUta2V5ZWQgc3RhdGUuXG4gICAgdGhpcy5fX2NsZWFudXBDb21wb25lbnRSdW50aW1lSG9va3MoKTtcblxuICAgIC8vIENsZWFuIHVwIHN0YXRpYyByZXNvdXJjZXMgaW4gY29tcG9uZW50cyB0aGF0IHVzZSBFbmdpbmUta2V5ZWQgbWFwc1xuICAgIFRyYW5zZm9ybUNvbXBvbmVudC5fY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcbiAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuICAgIENhbWVyYUNvbXBvbmVudC5fY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcbiAgICBMaWdodENvbXBvbmVudC5fY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG4gICAgX2dldFBoeXNpY3NCYWNrZW5kKCk/LmNsZWFudXBGb3JFbmdpbmUodGhpcyk7XG5cbiAgICAvLyBDbGVhbiB1cCBnaXptbyByZXNvdXJjZXMgdGhhdCBhcmUgbWFuYWdlZCBwZXItRW5naW5lXG4gICAgX2NsZWFudXBHaXptb3NGb3JFbmdpbmUodGhpcyk7XG5cbiAgICAvLyBDbGVhbiB1cCBtYXRlcmlhbCBjb250ZW50IGNhY2hlcyBmb3IgdGhpcyBlbmdpbmVcbiAgICBBYnN0cmFjdE1hdGVyaWFsQ29udGVudC5fY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcblxuICAgIC8vIENsZWFuIHVwIFJlbmRlclBhc3NIZWxwZXIgc2FtcGxlciBjYWNoZSBmb3IgdGhpcyBlbmdpbmVcbiAgICBfY2xlYW51cFJlbmRlclBhc3NIZWxwZXJGb3JFbmdpbmUodGhpcyk7XG5cbiAgICAvLyBDbGVhbiB1cCBXZWJHTCBzdGF0ZSBjYWNoZSBmb3IgdGhpcyBlbmdpbmUgKGJsZW5kIG1vZGVzLCBjdWxsIGZhY2UsIGV0Yy4pXG4gICAgX2NsZWFudXBXZWJHTFN0YXRlc0NhY2hlRm9yRW5naW5lKHRoaXMpO1xuXG4gICAgdGhpcy5fX2ZyYW1lUmVuZGVyZXI/LmRlc3Ryb3koKTtcblxuICAgIC8vIENsZWFyIGNvbXBvbmVudCBtZW1vcnkgcmVnaXN0cnlcbiAgICB0aGlzLl9fY29tcG9uZW50TWVtb3J5UmVnaXN0cnkuZGVzdHJveSgpO1xuXG4gICAgLy8gQ2xlYXIgZXhwcmVzc2lvbnMgYW5kIHJlbmRlciBwYXNzZXMgdXNlZCBmb3IgcHJvY2Vzc0F1dG9cbiAgICB0aGlzLl9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRm9yUHJvY2Vzc0F1dG8gPSB1bmRlZmluZWQ7XG5cbiAgICAvLyBSZXNldCBpbnRlcm5hbCBzdGF0ZVxuICAgIHRoaXMuX19yZW5kZXJQYXNzVGlja0NvdW50ID0gMDtcbiAgICB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICAgIHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gICAgdGhpcy5fX2xhc3RQcmltaXRpdmVDb3VudCA9IC0xO1xuXG4gICAgLy8gUmVtb3ZlIGZyb20gc3RhdGljIGVuZ2luZXMgbWFwIGFuZCB1bnJlZ2lzdGVyXG4gICAgRW5naW5lLl9fZW5naW5lcy5kZWxldGUodGhpcy5vYmplY3RVSUQpO1xuICAgIHRoaXMudW5yZWdpc3RlcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0cyBhIHJlbmRlciBsb29wLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGBcbiAgICogZW5naW5lLnN0YXJ0UmVuZGVyTG9vcCgodGltZSwgX215QXJnMSwgX215QXJnMikgPT4ge1xuICAgKiAgIGVuZ2luZS5wcm9jZXNzKFtleHByZXNzaW9uXSk7XG4gICAqIH0sIG15QXJnMSwgbXlBcmcyKTtcbiAgICogYGBgXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJMb29wRnVuYyAtIGZ1bmN0aW9uIHRvIGJlIGNhbGxlZCBpbiBlYWNoIGZyYW1lXG4gICAqIEBwYXJhbSBhcmdzIC0gYXJndW1lbnRzIHlvdSB3YW50IHRvIGJlIHBhc3NlZCB0byByZW5kZXJMb29wRnVuY1xuICAgKi9cbiAgcHVibGljIHN0YXJ0UmVuZGVyTG9vcChyZW5kZXJMb29wRnVuYzogKHRpbWU6IG51bWJlciwgLi4uYXJnczogYW55W10pID0+IHZvaWQsIC4uLmFyZ3M6IGFueVtdKSB7XG4gICAgdGhpcy5fX3JlbmRlckxvb3BGdW5jID0gcmVuZGVyTG9vcEZ1bmM7XG4gICAgdGhpcy5fX2FyZ3MgPSBhcmdzO1xuXG4gICAgLy8gQ2FuY2VsIGEgc3RpbGwgcGVuZGluZyBmcmFtZSBmaXJzdCBzbyB0aGF0IGNhbGxpbmcgc3RhcnRSZW5kZXJMb29wIHR3aWNlXG4gICAgLy8gbmV2ZXIgbGVhdmVzIHR3byBsb29wcyBydW5uaW5nIGluIHBhcmFsbGVsLlxuICAgIGlmICh0aGlzLl9fYW5pbWF0aW9uRnJhbWVJZCAhPT0gLTEpIHtcbiAgICAgIHRoaXMuc3RvcFJlbmRlckxvb3AoKTtcbiAgICB9XG5cbiAgICBjb25zdCBhbmltYXRpb25GcmFtZU9iamVjdCA9IHRoaXMuX19nZXRBbmltYXRpb25GcmFtZU9iamVjdCgpO1xuICAgIHRoaXMuX19hbmltYXRpb25GcmFtZU9iamVjdCA9IGFuaW1hdGlvbkZyYW1lT2JqZWN0O1xuXG4gICAgLy8gQ2FjaGUgZXZlcnl0aGluZyB0aGUgaG90IHBhdGggbmVlZHMgaW4gbG9jYWwgdmFyaWFibGVzLiBSZXNvbHZpbmcgdGhlXG4gICAgLy8gYFdpbmRvdyB8IFhSU2Vzc2lvbmAgdW5pb24gYW5kIHRoZSBjbGFzcyBmaWVsZHMgb24gZXZlcnkgZnJhbWUgY29zdHMgbW9yZVxuICAgIC8vIHRoYW4gdGhlIGxvb3AgYm9keSBpdHNlbGYuXG4gICAgY29uc3QgcmVxdWVzdEFuaW1hdGlvbkZyYW1lID0gYW5pbWF0aW9uRnJhbWVPYmplY3QucmVxdWVzdEFuaW1hdGlvbkZyYW1lLmJpbmQoYW5pbWF0aW9uRnJhbWVPYmplY3QpO1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICAgIGNvbnN0IHdlYkFSU3lzdGVtID0gdGhpcy5fX3dlYkFSU3lzdGVtO1xuXG4gICAgLy8gVGhlIGV4dHJhIGFyZ3VtZW50cyBhcmUgaW1tdXRhYmxlIGZvciB0aGUgbGlmZXRpbWUgb2YgdGhlIGxvb3AsIHNvIHRoZXlcbiAgICAvLyBhcmUgY29waWVkIG9uY2UuIFNsb3QgMCBpcyByZXNlcnZlZCBmb3IgdGhlIGN1cnJlbnQgdGltZSBhbmQgb3ZlcndyaXR0ZW5cbiAgICAvLyBpbiBwbGFjZSwgd2hpY2gga2VlcHMgdGhlIHBlci1mcmFtZSBwYXRoIGZyZWUgb2YgYXJyYXkgYWxsb2NhdGlvbnMgYW5kXG4gICAgLy8gc3ByZWFkL2FwcGx5IG92ZXJoZWFkIGluIHRoZSBjb21tb24gKG5vIGV4dHJhIGFyZ3MpIGNhc2UuXG4gICAgY29uc3QgaGFzRXh0cmFBcmdzID0gYXJncy5sZW5ndGggPiAwO1xuICAgIGNvbnN0IGNhbGxBcmdzOiBhbnlbXSA9IGhhc0V4dHJhQXJncyA/IFswLCAuLi5hcmdzXSA6IFtdO1xuXG4gICAgY29uc3QgaW52b2tlUmVuZGVyTG9vcEZ1bmMgPSBoYXNFeHRyYUFyZ3NcbiAgICAgID8gKHRpbWU6IG51bWJlcikgPT4ge1xuICAgICAgICAgIGNhbGxBcmdzWzBdID0gdGltZTtcbiAgICAgICAgICByZW5kZXJMb29wRnVuYy5hcHBseShyZW5kZXJMb29wRnVuYywgY2FsbEFyZ3MgYXMgW251bWJlciwgLi4uYW55W11dKTtcbiAgICAgICAgfVxuICAgICAgOiAodGltZTogbnVtYmVyKSA9PiB7XG4gICAgICAgICAgcmVuZGVyTG9vcEZ1bmMuY2FsbChyZW5kZXJMb29wRnVuYywgdGltZSk7XG4gICAgICAgIH07XG5cbiAgICBjb25zdCBfX3JlbmRlckxvb3BGdW5jID0gKChfdGltZTogbnVtYmVyLCB4ckZyYW1lOiBYUkZyYW1lKSA9PiB7XG4gICAgICBpZiAod2ViWFJTeXN0ZW0/LmlzUmVhZHlGb3JXZWJYUikge1xuICAgICAgICB3ZWJYUlN5c3RlbS5fcHJlUmVuZGVyKF90aW1lLCB4ckZyYW1lKTtcbiAgICAgICAgaW52b2tlUmVuZGVyTG9vcEZ1bmMoX3RpbWUpO1xuICAgICAgICB3ZWJYUlN5c3RlbS5fcG9zdFJlbmRlcigpO1xuICAgICAgfSBlbHNlIGlmICh3ZWJBUlN5c3RlbT8uaXNSZWFkeUZvcldlYkFSKSB7XG4gICAgICAgIHdlYkFSU3lzdGVtLl9wcmVSZW5kZXIoX3RpbWUsIHhyRnJhbWUpO1xuICAgICAgICBpbnZva2VSZW5kZXJMb29wRnVuYyhfdGltZSk7XG4gICAgICAgIHdlYkFSU3lzdGVtLl9wb3N0UmVuZGVyKCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBpbnZva2VSZW5kZXJMb29wRnVuYyhfdGltZSk7XG4gICAgICB9XG4gICAgICB0aGlzLl9fYW5pbWF0aW9uRnJhbWVJZCA9IHJlcXVlc3RBbmltYXRpb25GcmFtZShfX3JlbmRlckxvb3BGdW5jKTtcbiAgICB9KSBhcyBGcmFtZVJlcXVlc3RDYWxsYmFjaztcblxuICAgIHRoaXMuX19hbmltYXRpb25GcmFtZUlkID0gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKF9fcmVuZGVyTG9vcEZ1bmMpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldEFuaW1hdGlvbkZyYW1lT2JqZWN0KCk6IFdpbmRvdyB8IFhSU2Vzc2lvbiB7XG4gICAgbGV0IGFuaW1hdGlvbkZyYW1lT2JqZWN0OiBXaW5kb3cgfCBYUlNlc3Npb24gfCB1bmRlZmluZWQgPSB3aW5kb3c7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fd2ViWFJTeXN0ZW07XG4gICAgY29uc3Qgd2ViQVJTeXN0ZW0gPSB0aGlzLl9fd2ViQVJTeXN0ZW07XG4gICAgaWYgKHdlYlhSU3lzdGVtPy5yZXF1ZXN0ZWRUb0VudGVyV2ViWFIpIHtcbiAgICAgIGFuaW1hdGlvbkZyYW1lT2JqZWN0ID0gd2ViWFJTeXN0ZW0ueHJTZXNzaW9uO1xuICAgIH0gZWxzZSBpZiAod2ViQVJTeXN0ZW0/LnJlcXVlc3RlZFRvRW50ZXJXZWJBUikge1xuICAgICAgYW5pbWF0aW9uRnJhbWVPYmplY3QgPSB3ZWJBUlN5c3RlbS5hclNlc3Npb247XG4gICAgfVxuICAgIGlmIChJcy5ub3QuZXhpc3QoYW5pbWF0aW9uRnJhbWVPYmplY3QpKSB7XG4gICAgICByZXR1cm4gd2luZG93O1xuICAgIH1cbiAgICByZXR1cm4gYW5pbWF0aW9uRnJhbWVPYmplY3Q7XG4gIH1cblxuICAvKipcbiAgICogU3RvcHMgYSBleGlzdGluZyByZW5kZXIgbG9vcC5cbiAgICovXG4gIHB1YmxpYyBzdG9wUmVuZGVyTG9vcCgpIHtcbiAgICAvLyBDYW5jZWwgb24gdGhlIHNhbWUgb2JqZWN0IHRoYXQgd2FzIHVzZWQgdG8gcmVxdWVzdCB0aGUgZnJhbWUuIEFza2luZ1xuICAgIC8vIF9fZ2V0QW5pbWF0aW9uRnJhbWVPYmplY3QoKSBhZ2FpbiBjb3VsZCByZXR1cm4gYSBkaWZmZXJlbnQgb2JqZWN0IChlLmcuXG4gICAgLy8gd2hlbiBhbiBYUiBzZXNzaW9uIGhhcyBqdXN0IGVuZGVkKSBhbmQgdGhlIG9sZCBsb29wIHdvdWxkIGtlZXAgcnVubmluZy5cbiAgICBjb25zdCBhbmltYXRpb25GcmFtZU9iamVjdCA9IHRoaXMuX19hbmltYXRpb25GcmFtZU9iamVjdCA/PyB0aGlzLl9fZ2V0QW5pbWF0aW9uRnJhbWVPYmplY3QoKTtcbiAgICBpZiAodGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQgIT09IC0xKSB7XG4gICAgICBhbmltYXRpb25GcmFtZU9iamVjdC5jYW5jZWxBbmltYXRpb25GcmFtZSh0aGlzLl9fYW5pbWF0aW9uRnJhbWVJZCk7XG4gICAgfVxuICAgIHRoaXMuX19hbmltYXRpb25GcmFtZUlkID0gLTE7XG4gICAgdGhpcy5fX2FuaW1hdGlvbkZyYW1lT2JqZWN0ID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlc3RhcnQgYSByZW5kZXIgbG9vcC5cbiAgICovXG4gIHB1YmxpYyByZXN0YXJ0UmVuZGVyTG9vcCgpIHtcbiAgICBpZiAodGhpcy5fX3JlbmRlckxvb3BGdW5jICE9IG51bGwpIHtcbiAgICAgIHRoaXMuc3RhcnRSZW5kZXJMb29wKHRoaXMuX19yZW5kZXJMb29wRnVuYywgLi4udGhpcy5fX2FyZ3MpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBIFNpbXBsZSB2ZXJzaW9uIG9mIHByb2Nlc3MgbWV0aG9kXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIE5vIG5lZWQgdG8gY3JlYXRlIGV4cHJlc3Npb25zIGFuZCByZW5kZXJQYXNzZXMgYW5kIHRvIHJlZ2lzdGVyIGVudGl0aWVzLCBldGMuLi5cbiAgICogSXQncyBzdWl0YWJsZSBmb3Igc2ltcGxlIHVzZSBjYXNlcyBsaWtlIHNhbXBsZSBhcHBzLlxuICAgKlxuICAgKiBAcGFyYW0gY2xlYXJDb2xvciAtIGNvbG9yIHRvIGNsZWFyIHRoZSBjYW52YXNcbiAgICovXG4gIHB1YmxpYyBwcm9jZXNzQXV0byhjbGVhckNvbG9yID0gVmVjdG9yNC5mcm9tQ29weTQoMCwgMCwgMCwgMSkpIHtcbiAgICBpZiAoSXMubm90LmV4aXN0KHRoaXMuX19leHByZXNzaW9uRm9yUHJvY2Vzc0F1dG8pKSB7XG4gICAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NJbml0ID0gbmV3IFJlbmRlclBhc3ModGhpcyk7XG4gICAgICByZW5kZXJQYXNzSW5pdC50b0NsZWFyQ29sb3JCdWZmZXIgPSB0cnVlO1xuICAgICAgcmVuZGVyUGFzc0luaXQudG9DbGVhckRlcHRoQnVmZmVyID0gdHJ1ZTtcbiAgICAgIHJlbmRlclBhc3NJbml0LmNsZWFyQ29sb3IgPSBjbGVhckNvbG9yO1xuICAgICAgY29uc3QgcmVuZGVyUGFzc01haW4gPSBuZXcgUmVuZGVyUGFzcyh0aGlzKTtcbiAgICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtyZW5kZXJQYXNzSW5pdCwgcmVuZGVyUGFzc01haW5dKTtcbiAgICAgIHRoaXMuX19leHByZXNzaW9uRm9yUHJvY2Vzc0F1dG8gPSBleHByZXNzaW9uO1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0byA9IHJlbmRlclBhc3NNYWluO1xuICAgIH1cbiAgICB0aGlzLl9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvIS5jbGVhckVudGl0aWVzKCk7XG4gICAgY29uc3QgZW50aXRpZXMgPSB0aGlzLl9fZW50aXR5UmVwb3NpdG9yeS5fZ2V0RW50aXRpZXMoKTtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvIS5hZGRFbnRpdGllcyhlbnRpdGllcyBhcyB1bmtub3duIGFzIElTY2VuZUdyYXBoRW50aXR5W10pO1xuICAgIHRoaXMucHJvY2VzcyhbdGhpcy5fX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0b10pO1xuICB9XG5cbiAgLyoqXG4gICAqIEEgcHJvY2VzcyBtZXRob2QgdG8gcmVuZGVyIGEgc2NlbmVcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogWW91IG5lZWQgdG8gY2FsbCB0aGlzIG1ldGhvZCBmb3IgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWUvZXhwcmVzc2lvbiAtIGEgZnJhbWUvZXhwcmVzc2lvbiBvYmplY3RcbiAgICovXG4gIHB1YmxpYyBwcm9jZXNzKGZyYW1lOiBGcmFtZSk6IHZvaWQ7XG4gIHB1YmxpYyBwcm9jZXNzKGV4cHJlc3Npb25zOiBFeHByZXNzaW9uW10pOiB2b2lkO1xuICBwdWJsaWMgcHJvY2Vzcyh2YWx1ZTogYW55KSB7XG4gICAgY29uc3QgZnJhbWVSZW5kZXJlciA9IHRoaXMuX19mcmFtZVJlbmRlcmVyO1xuICAgIGNvbnN0IGdwdVRpbWVyRW5hYmxlZCA9IHRoaXMuX19ncHVUaW1lckVuYWJsZWQ7XG4gICAgaWYgKGdwdVRpbWVyRW5hYmxlZCkge1xuICAgICAgZnJhbWVSZW5kZXJlcj8uYmVnaW5HcHVUaW1lcigpO1xuICAgIH1cbiAgICBUaW1lLl9wcm9jZXNzQmVnaW4odGhpcyk7XG4gICAgdGhpcy5fX3Byb2Nlc3NDb21wb25lbnRSdW50aW1lSG9va3NCZWdpbkZyYW1lKCk7XG4gICAgaWYgKCF0aGlzLl9faXNMaWdodENsdXN0ZXJTeXN0ZW1Mb2FkZWQgJiYgTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcykgPiAwKSB7XG4gICAgICB0aGlzLl9yZXF1ZXN0TGlnaHRDbHVzdGVyU3lzdGVtKCk7XG4gICAgfVxuICAgIGxldCBleHByZXNzaW9uczogRXhwcmVzc2lvbltdID0gdmFsdWU7XG4gICAgaWYgKHZhbHVlIGluc3RhbmNlb2YgRnJhbWUpIHtcbiAgICAgIGV4cHJlc3Npb25zID0gdmFsdWUuZXhwcmVzc2lvbnM7XG4gICAgfVxuXG4gICAgaWYgKENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KHRoaXMpID09PSBDb21wb25lbnQuSW52YWxpZE9iamVjdFVJRCkge1xuICAgICAgRW5naW5lLmNyZWF0ZUNhbWVyYSh0aGlzKTtcbiAgICB9XG5cbiAgICBjb25zdCB0aW1lID0gdGhpcy5fX2dsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCd0aW1lJywgMCkgYXMgU2NhbGFyO1xuICAgIHRpbWUuX3ZbMF0gPSBUaW1lLnRpbWVGcm9tU3lzdGVtU3RhcnQ7XG5cbiAgICB0aGlzLl9fcHJvY2Vzc1N0YWdlcyhleHByZXNzaW9ucyk7XG5cbiAgICBUaW1lLl9wcm9jZXNzRW5kKCk7XG4gICAgaWYgKGdwdVRpbWVyRW5hYmxlZCkge1xuICAgICAgZnJhbWVSZW5kZXJlcj8uZW5kR3B1VGltZXIoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgR1BVIHRpbWUgb2YgZWFjaCBwcm9jZXNzKCkgY2FsbCBpcyBtZWFzdXJlZC5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogRGlzYWJsZWQgYnkgZGVmYXVsdC4gTWVhc3VyaW5nIHVzZXMgR1BVIHRpbWVyIHF1ZXJpZXMgKEVYVF9kaXNqb2ludF90aW1lcl9xdWVyeV93ZWJnbDIgaW4gV2ViR0wyLCB0aGVcbiAgICogYHRpbWVzdGFtcC1xdWVyeWAgZmVhdHVyZSBpbiBXZWJHUFUpLCB3aGljaCBhZGQgYSBzbWFsbCBvdmVyaGVhZC4gU2VlIHtAbGluayBncHVUaW1lTWlsbGlzZWNvbmRzfS5cbiAgICovXG4gIHB1YmxpYyBnZXQgZ3B1VGltZXJFbmFibGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fZ3B1VGltZXJFbmFibGVkO1xuICB9XG5cbiAgcHVibGljIHNldCBncHVUaW1lckVuYWJsZWQoZmxhZzogYm9vbGVhbikge1xuICAgIHRoaXMuX19ncHVUaW1lckVuYWJsZWQgPSBmbGFnO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIEdQVSB0aW1lIGNhbiBiZSBtZWFzdXJlZCBpbiB0aGlzIGVudmlyb25tZW50LlxuICAgKiBCcm93c2VycyBtYXkgbm90IGV4cG9zZSBHUFUgdGltZXIgcXVlcmllcyAoZS5nLiBmb3IgcHJpdmFjeSByZWFzb25zIG9yIG9uIHNvbWUgcGxhdGZvcm1zKS5cbiAgICovXG4gIHB1YmxpYyBnZXQgaXNHcHVUaW1lclN1cHBvcnRlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lUmVuZGVyZXI/LmlzR3B1VGltZXJTdXBwb3J0ZWQgPz8gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogVGhlIEdQVSB0aW1lIHNwZW50IG9uIHRoZSBsYXRlc3QgbWVhc3VyZWQgcHJvY2VzcygpIGNhbGwsIGluIG1pbGxpc2Vjb25kcy5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVW5kZWZpbmVkIHVudGlsIGEgcmVzdWx0IGlzIGF2YWlsYWJsZSwgb3Igd2hlbiB7QGxpbmsgZ3B1VGltZXJFbmFibGVkfSBpcyBmYWxzZSBvciB0aGUgZW52aXJvbm1lbnQgZG9lc1xuICAgKiBub3Qgc3VwcG9ydCBHUFUgdGltZXIgcXVlcmllcy4gR1BVIHJlc3VsdHMgYXJyaXZlIGFzeW5jaHJvbm91c2x5LCBzbyB0aGUgdmFsdWUgbGFncyBiZWhpbmQgYnkgYSBmZXdcbiAgICogZnJhbWVzLiBJbiBXZWJHUFUgaXQgaXMgdGhlIHN1bSBvZiB0aGUgZHVyYXRpb25zIG9mIHRoZSByZW5kZXIgcGFzc2VzIGFuZCB0aGUgY29tcHV0ZSBwYXNzZXMgKHN1Y2ggYXNcbiAgICogdGhlIGxpZ2h0IGNsdXN0ZXIgYnVpbGQpOyBpbiBXZWJHTDIgaXQgaXMgdGhlIHRpbWUgdGhlIEdQVSBzcGVudCBvbiBhbGwgdGhlIGNvbW1hbmRzIGlzc3VlZCBkdXJpbmdcbiAgICogcHJvY2VzcygpLlxuICAgKi9cbiAgcHVibGljIGdldCBncHVUaW1lTWlsbGlzZWNvbmRzKCk6IG51bWJlciB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKCF0aGlzLl9fZ3B1VGltZXJFbmFibGVkKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lUmVuZGVyZXI/Lmxhc3RHcHVUaW1lTWlsbGlzZWNvbmRzO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBHUFUgdGltZSBvZiBlYWNoIHBhc3Mgb2YgdGhlIGxhdGVzdCBtZWFzdXJlZCBwcm9jZXNzKCkgY2FsbCwgaW4gbWlsbGlzZWNvbmRzLCBrZXllZCBieSB0aGUgcGFzcyBsYWJlbC5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogV2ViR1BVIG9ubHkuIFVuZGVmaW5lZCB1bnRpbCBhIGNvbXBsZXRlIHJlc3VsdCBpcyBhdmFpbGFibGUsIHdoZW4ge0BsaW5rIGdwdVRpbWVyRW5hYmxlZH0gaXMgZmFsc2UsIG9yXG4gICAqIHdoZW4gdGhlIEdQVSB0aW1lciBpcyBub3Qgc3VwcG9ydGVkLiBUaGUgbGFiZWxzIGFyZSB0aGUgbGFiZWxzIG9mIHRoZSBHUFUgcGFzc2VzOiB0aGUgdW5pcXVlIG5hbWVzIG9mIHRoZVxuICAgKiByZW5kZXIgcGFzc2VzLCBgRGVwdGhQcmVwYXNzYCwgYExpZ2h0Q2x1c3RlckJ1aWxkYCwgYW5kIHNvIG9uLiBQYXNzZXMgd2l0aCB0aGUgc2FtZSBsYWJlbCBhcmUgc3VtbWVkLlxuICAgKiBMaWtlIHtAbGluayBncHVUaW1lTWlsbGlzZWNvbmRzfSwgdGhlIHZhbHVlIGxhZ3MgYmVoaW5kIGJ5IGEgZmV3IGZyYW1lcy5cbiAgICovXG4gIHB1YmxpYyBnZXQgZ3B1UGFzc1RpbWVzTWlsbGlzZWNvbmRzKCk6IFJlYWRvbmx5TWFwPHN0cmluZywgbnVtYmVyPiB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKCF0aGlzLl9fZ3B1VGltZXJFbmFibGVkKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lUmVuZGVyZXI/Lmxhc3RQYXNzR3B1VGltZXNNaWxsaXNlY29uZHM7XG4gIH1cblxuICAvKipcbiAgICogUnVucyB0aGUgcHJvY2VzcyBzdGFnZXMgb2YgdGhlIGNvbXBvbmVudHMuIFRoZSBmcmFtZSByZW5kZXJlciBvZiB0aGUgYmFja2VuZCBydW5zIHRoZSBSZW5kZXIgc3RhZ2U7IHRoZVxuICAgKiBvdGhlciBzdGFnZXMgcnVuIG9ubHkgd2hlbiBhIGNvbXBvbmVudCBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IGZyYW1lLCBvciB3aGVuIHRoZSBmcmFtZSByZW5kZXJlciByZXF1aXJlcyB0aGVtLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3Byb2Nlc3NTdGFnZXMoZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSkge1xuICAgIGNvbnN0IGZyYW1lUmVuZGVyZXIgPSB0aGlzLl9fZnJhbWVSZW5kZXJlcjtcbiAgICBjb25zdCBjb21wb25lbnRUaWRzID0gdGhpcy5fX2NvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50VElEcygpO1xuICAgIGZvciAoY29uc3Qgc3RhZ2Ugb2YgQ29tcG9uZW50Ll9wcm9jZXNzU3RhZ2VzKSB7XG4gICAgICBpZiAoc3RhZ2UgPT09IFByb2Nlc3NTdGFnZS5SZW5kZXIpIHtcbiAgICAgICAgaWYgKGZyYW1lUmVuZGVyZXIgIT0gbnVsbCkge1xuICAgICAgICAgIHRoaXMuX19yZW5kZXJQYXNzVGlja0NvdW50ID0gZnJhbWVSZW5kZXJlci5yZW5kZXIoZXhwcmVzc2lvbnMsIHRoaXMuX19yZW5kZXJQYXNzVGlja0NvdW50KTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIGlmIChcbiAgICAgICAgZnJhbWVSZW5kZXJlcj8ucmVxdWlyZXNOb25SZW5kZXJTdGFnZXMgPT09IHRydWUgfHxcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Lmhhc1BlbmRpbmdMb2FkIHx8XG4gICAgICAgIHRoaXMuX19pc0NvbXBvbmVudFJ1bnRpbWVIb29rRGlydHkoKSB8fFxuICAgICAgICBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcykgIT09IHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcykgIT09IHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICAgIFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudCgpICE9PSB0aGlzLl9fbGFzdFByaW1pdGl2ZUNvdW50IHx8XG4gICAgICAgIExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMpICE9PSB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50XG4gICAgICApIHtcbiAgICAgICAgLy8gQnVpbHQgb25seSB3aGVuIHRoZSBzdGFnZSBhY3R1YWxseSBydW5zOiBhIHN0YXRpYyBzY2VuZSBza2lwcyBpdCBvbiBldmVyeSBmcmFtZS5cbiAgICAgICAgY29uc3QgY29tbW9uTWV0aG9kTmFtZSA9IGBjb21tb25fJHtzdGFnZS5tZXRob2ROYW1lfWA7XG4gICAgICAgIGZvciAoY29uc3QgY29tcG9uZW50VGlkIG9mIGNvbXBvbmVudFRpZHMpIHtcbiAgICAgICAgICBjb25zdCBjb21wb25lbnRDbGFzczogdHlwZW9mIENvbXBvbmVudCA9IENvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50Q2xhc3MoY29tcG9uZW50VGlkKSE7XG5cbiAgICAgICAgICBjb25zdCBjb21wb25lbnRDbGFzc19jb21tb25NZXRob2QgPSAoY29tcG9uZW50Q2xhc3MgYXMgYW55KVtjb21tb25NZXRob2ROYW1lXTtcbiAgICAgICAgICBpZiAoY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kKSB7XG4gICAgICAgICAgICBjb21wb25lbnRDbGFzc19jb21tb25NZXRob2Qoe1xuICAgICAgICAgICAgICByZW5kZXJCYWNrZW5kOiB0aGlzLl9fcmVuZGVyQmFja2VuZCxcbiAgICAgICAgICAgICAgcmVuZGVyUGFzczogdm9pZCAwLFxuICAgICAgICAgICAgICBwcm9jZXNzU3RhZ2U6IHN0YWdlLFxuICAgICAgICAgICAgICByZW5kZXJQYXNzVGlja0NvdW50OiB0aGlzLl9fcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICAgICAgICAgICAgZGlzcGxheUlkeDogMCxcbiAgICAgICAgICAgICAgZW5naW5lOiB0aGlzLFxuICAgICAgICAgICAgfSk7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgY29tcG9uZW50Q2xhc3MucHJvY2Vzcyh0aGlzLCBjb21wb25lbnRDbGFzcywgc3RhZ2UpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoc3RhZ2UgPT09IFByb2Nlc3NTdGFnZS5Mb2dpYykge1xuICAgICAgICAvLyBUaGUgZ2l6bW9zIHRoYXQga2VlcCBhIGNvbnN0YW50IG9uLXNjcmVlbiBzaXplIGhhdmUgdG8gYmUgcmVzY2FsZWQgYWZ0ZXIgdGhlXG4gICAgICAgIC8vIENhbWVyYUNvbXBvbmVudCAoVElEIDkpIGhhcyB1cGRhdGVkIGl0cyBtYXRyaWNlcy4gVGhpcyBydW5zIG91dHNpZGUgdGhlIGNoYW5nZVxuICAgICAgICAvLyBnYXRlIGFib3ZlIHNvIHRoYXQgYSBmcmFtZSB3aGljaCBza2lwcyB0aGUgTG9naWMgc3RhZ2Ugc3RpbGwgY29ycmVjdHMgdGhlbS5cbiAgICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5fdXBkYXRlVHJhbnNmb3JtR2l6bW9zQnlDYW1lcmFDaGFuZ2UodGhpcyk7XG4gICAgICAgIExpZ2h0Q29tcG9uZW50Ll91cGRhdGVMaWdodEdpem1vc0J5Q2FtZXJhQ2hhbmdlKHRoaXMpO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcyk7XG4gICAgdGhpcy5fX3Byb2Nlc3NDb21wb25lbnRSdW50aW1lSG9va3NNYXJrVXBkYXRlZCgpO1xuICAgIHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gVHJhbnNmb3JtQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMpO1xuICAgIHRoaXMuX19sYXN0UHJpbWl0aXZlQ291bnQgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnQoKTtcbiAgICB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50ID0gTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcyk7XG4gIH1cblxuICBwcml2YXRlIF9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc0JlZ2luRnJhbWUoKSB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGhvb2tzLmJlZ2luRnJhbWU/Lih0aGlzKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9faXNDb21wb25lbnRSdW50aW1lSG9va0RpcnR5KCk6IGJvb2xlYW4ge1xuICAgIGZvciAoY29uc3QgaG9va3Mgb2YgX2dldENvbXBvbmVudFJ1bnRpbWVIb29rcygpKSB7XG4gICAgICBpZiAoaG9va3MuaXNEaXJ0eT8uKHRoaXMpID09PSB0cnVlKSB7XG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICBwcml2YXRlIF9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc01hcmtVcGRhdGVkKCkge1xuICAgIGZvciAoY29uc3QgaG9va3Mgb2YgX2dldENvbXBvbmVudFJ1bnRpbWVIb29rcygpKSB7XG4gICAgICBob29rcy5tYXJrVXBkYXRlZD8uKHRoaXMpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19jbGVhbnVwQ29tcG9uZW50UnVudGltZUhvb2tzKCkge1xuICAgIGZvciAoY29uc3QgaG9va3Mgb2YgX2dldENvbXBvbmVudFJ1bnRpbWVIb29rcygpKSB7XG4gICAgICBob29rcy5jbGVhbnVwPy4odGhpcyk7XG4gICAgfVxuICB9XG5cbiAgc3RhdGljIGdldCBwcm9jZXNzVGltZSgpIHtcbiAgICByZXR1cm4gVGltZS5sYXN0VGltZVRpbWVJbnRlcnZhbEluTWlsbGlzZWNvbmRzO1xuICB9XG5cbiAgc3RhdGljIGdldCB0aW1lQXRQcm9jZXNzQmVnaW4oKSB7XG4gICAgcmV0dXJuIFRpbWUudGltZUF0UHJvY2Vzc0JlZ2luTWlsbGlzZWNvbmRzO1xuICB9XG5cbiAgc3RhdGljIGdldCB0aW1lQXRQcm9jZXNzRW5kKCkge1xuICAgIHJldHVybiBUaW1lLnRpbWVBdFByb2Nlc3NFbmRNaWxsaXNlY29uZHM7XG4gIH1cblxuICBwdWJsaWMgc3RhdGljIGNyZWF0ZUNhbWVyYShlbmdpbmU6IEVuZ2luZSkge1xuICAgIGNvbnN0IGNhbWVyYUVudGl0eSA9IGNyZWF0ZUNhbWVyYUVudGl0eShlbmdpbmUsIHRydWUpO1xuICAgIGNhbWVyYUVudGl0eS5nZXRUcmFuc2Zvcm0oKSEubG9jYWxQb3NpdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMCwgMCwgMV0pO1xuICAgIGNhbWVyYUVudGl0eS5nZXRDYW1lcmEoKS50eXBlID0gQ2FtZXJhVHlwZS5PcnRob2dyYXBoaWM7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnpOZWFyID0gMC4xO1xuICAgIGNhbWVyYUVudGl0eS5nZXRDYW1lcmEoKS56RmFyID0gMTAwMDA7XG4gICAgY29uc3Qgd2ViQ0dBcGlSZXBvc2l0b3J5ID0gZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IFt3aWR0aCwgaGVpZ2h0XSA9IHdlYkNHQXBpUmVwb3NpdG9yeS5nZXRDYW52YXNTaXplKCk7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnhNYWcgPSB3aWR0aCAvIGhlaWdodDtcbiAgICBjYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkueU1hZyA9IDE7XG4gIH1cblxuICBwcml2YXRlIF9fZGlzcGxheVJuSW5mbygpIHtcbiAgICBjb25zb2xlLmxvZyhcbiAgICAgIGAlY1Job2Rvbml0ZSVjV2ViM0QgTGlicmFyeSVjICVjdmVyc2lvbiVjJHtWRVJTSU9OLnZlcnNpb259JWMgJWNicmFuY2glYyR7VkVSU0lPTi5icmFuY2h9JWMgJWNtb2RlJWMke3RoaXMuX19yZW5kZXJCYWNrZW5kLnN0cn1gLFxuICAgICAgJ2ZvbnQtd2VpZ2h0OiBib2xkOyBwYWRkaW5nOiA0cHggOHB4OyBib3JkZXItcmFkaXVzOiA2cHggMHB4IDBweCA2cHg7IGJhY2tncm91bmQ6IGxpbmVhci1ncmFkaWVudCh0byByaWdodCwgI2ZmMDA4NCAwJSwjZmYwMDIyIDEwMCUpOycsXG4gICAgICAncGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiAwcHggNnB4IDZweCAwcHg7IGJhY2tncm91bmQ6IGxpbmVhci1ncmFkaWVudCh0byByaWdodCwgIzg0MDBmZiAwJSwjNDQwMGZmIDEwMCUpOycsXG4gICAgICAnJyxcbiAgICAgICdiYWNrZ3JvdW5kOiAjNjY2OyBwYWRkaW5nOiA0cHg7IGJvcmRlci1yYWRpdXM6IDZweCAwcHggMHB4IDZweCcsXG4gICAgICAnYmFja2dyb3VuZDogZmlyZWJyaWNrOyBwYWRkaW5nOiA0cHg7IGJvcmRlci1yYWRpdXM6IDBweCA2cHggNnB4IDBweCcsXG4gICAgICAnJyxcbiAgICAgICdiYWNrZ3JvdW5kOiAjNjY2OyBwYWRkaW5nOiA0cHg7IGJvcmRlci1yYWRpdXM6IDZweCAwcHggMHB4IDZweCcsXG4gICAgICAnYmFja2dyb3VuZDogZ3JlZW47IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogMHB4IDZweCA2cHggMHB4JyxcbiAgICAgICcnLFxuICAgICAgJ2JhY2tncm91bmQ6ICM2NjY7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogNnB4IDBweCAwcHggNnB4JyxcbiAgICAgICdiYWNrZ3JvdW5kOiBibHVlOyBwYWRkaW5nOiA0cHg7IGJvcmRlci1yYWRpdXM6IDBweCA2cHggNnB4IDBweCdcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIEluaXRpYWxpemUgdGhlIFJob2Rvbml0ZSBzeXN0ZW0uXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIERvbid0IGZvcmdldCBgYXdhaXRgIHRvIHVzZSB0aGlzIG1ldGhvZC5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgXG4gICAqIGNvbnN0IGVuZ2luZSA9IGF3YWl0IFJuLkVuZ2luZS5pbml0KHtcbiAgICogICBiYWNrZW5kOiBSbi5SZW5kZXJCYWNrZW5kLldlYkdMMixcbiAgICogICBjYW52YXM6IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd3b3JsZCcpIGFzIEhUTUxDYW52YXNFbGVtZW50LFxuICAgKiB9KTtcbiAgICogYGBgXG4gICAqXG4gICAqIEBwYXJhbSBkZXNjXG4gICAqIEByZXR1cm5zXG4gICAqL1xuICAvKipcbiAgICogUmVnaXN0ZXJzIHRoZSBjb21wb25lbnQgY2xhc3NlcyB0aGUgZW5naW5lIGl0c2VsZiBwcm9jZXNzZXMgZXZlcnkgZnJhbWUuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIE90aGVyIGNvbXBvbmVudCBjbGFzc2VzIGFyZSByZWdpc3RlcmVkIG9uIGZpcnN0IHVzZSBieSBgRW50aXR5UmVwb3NpdG9yeS5hZGRDb21wb25lbnRUb0VudGl0eWAuXG4gICAqIFRoZSBjb3JlIGNsYXNzZXMgYXJlIHJlZ2lzdGVyZWQgaGVyZSBiZWNhdXNlIHRoZSByZW5kZXIgbG9vcCBsb29rcyB1cCB0aGUgTWVzaFJlbmRlcmVyQ29tcG9uZW50IGNsYXNzXG4gICAqIGJ5IGl0cyBDb21wb25lbnRUSUQsIGJlY2F1c2UgU2tlbGV0YWxDb21wb25lbnQncyBib25lIGRhdGEgbWVtYmVycyBtdXN0IGJlIHJlZ2lzdGVyZWQgYmVmb3JlIGFueSBzaGFkZXIgaXNcbiAgICogZ2VuZXJhdGVkLCBhbmQgYmVjYXVzZSBlbnRpdHkgaGVscGVycyBzdWNoIGFzIGBjcmVhdGVHcm91cEVudGl0eWAgYW5kIGBjcmVhdGVNZXNoRW50aXR5YCBhZGRcbiAgICogdGhlbSBieSBDb21wb25lbnRUSUQ6IGltcG9ydGluZyB0aGUgY2xhc3NlcyB0aGVyZSB3b3VsZCBjcmVhdGUgY2lyY3VsYXIgaW1wb3J0cyBiZXR3ZWVuIHRoZVxuICAgKiBjb21wb25lbnRzLCB0aGUgZ2l6bW9zIGFuZCB0aGUgbWVzaCBoZWxwZXJzLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19yZWdpc3RlckNvcmVDb21wb25lbnRDbGFzc2VzKCkge1xuICAgIENvbXBvbmVudFJlcG9zaXRvcnkuX2Vuc3VyZUNvbXBvbmVudENsYXNzUmVnaXN0ZXJlZChUcmFuc2Zvcm1Db21wb25lbnQpO1xuICAgIENvbXBvbmVudFJlcG9zaXRvcnkuX2Vuc3VyZUNvbXBvbmVudENsYXNzUmVnaXN0ZXJlZChTY2VuZUdyYXBoQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoTWVzaENvbXBvbmVudCk7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKE1lc2hSZW5kZXJlckNvbXBvbmVudCk7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKENhbWVyYUNvbXBvbmVudCk7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKExpZ2h0Q29tcG9uZW50KTtcbiAgICAvLyBBbmltYXRpb25Db21wb25lbnQgYW5kIENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnQgcmVnaXN0ZXIgdGhlbXNlbHZlcyBvbiBmaXJzdCB1c2UgYW5kIHByb3ZpZGUgdGhlaXIgb3duXG4gICAgLy8gcnVudGltZSBob29rcywgc28gdGhleSBzdGF5IG91dCBvZiB0aGUgY29yZSBwYXRoLlxuICAgIC8vIFNrZWxldGFsQ29tcG9uZW50IHJlZ2lzdGVycyBpdHMgYm9uZSBkYXRhIG1lbWJlcnMgd2hlbiBpdHMgbW9kdWxlIGlzIGV2YWx1YXRlZCwgYW5kIGV2ZXJ5IGdlbmVyYXRlZFxuICAgIC8vIHNoYWRlciBkZWNsYXJlcyB0aGUgYm9uZSBkYXRhIGdldHRlcnMgKGdldF9ib25lRGF0YSBldGMuKSwgc28gdGhlIGNsYXNzIG11c3QgYmUgcGFydCBvZiB0aGUgY29yZVxuICAgIC8vIGV2ZW4gaW4gYXBwbGljYXRpb25zIHdpdGhvdXQgc2tpbm5lZCBtZXNoZXMuXG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKFNrZWxldGFsQ29tcG9uZW50KTtcbiAgfVxuXG4gIHB1YmxpYyBzdGF0aWMgYXN5bmMgaW5pdChkZXNjOiBFbmdpbmVJbml0RGVzY3JpcHRpb24pOiBQcm9taXNlPEVuZ2luZT4ge1xuICAgIGlmIChcbiAgICAgIGRlc2MuYmFja2VuZCAhPT0gUmVuZGVyQmFja2VuZC5Ob25lICYmXG4gICAgICBkZXNjLmJhY2tlbmQgIT09IFJlbmRlckJhY2tlbmQuV2ViR0wyICYmXG4gICAgICBkZXNjLmJhY2tlbmQgIT09IFJlbmRlckJhY2tlbmQuV2ViR1BVXG4gICAgKSB7XG4gICAgICBjb25zdCB2YWx1ZSA9IChkZXNjLmJhY2tlbmQgYXMgYW55KT8uc3RyID8/IFN0cmluZyhkZXNjLmJhY2tlbmQpO1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFxuICAgICAgICBgVW5zdXBwb3J0ZWQgcmVuZGVyIGJhY2tlbmQgXCIke3ZhbHVlfVwiLiBUaGUgXCJVbmlmb3JtXCIgYW5kIFwiRGF0YVRleHR1cmVcIiBtb2RlcyB3ZXJlIHJlbW92ZWQuIFVzZSBSZW5kZXJCYWNrZW5kLldlYkdMMiAoXCJXZWJHTDJcIikgb3IgUmVuZGVyQmFja2VuZC5XZWJHUFUgKFwiV2ViR1BVXCIpLmBcbiAgICAgICk7XG4gICAgfVxuXG4gICAgaWYgKGRlc2MuYmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHTDIgJiYgdHlwZW9mIF9fUk5fV0VCR0xfXyAhPT0gJ3VuZGVmaW5lZCcgJiYgIV9fUk5fV0VCR0xfXykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdSZW5kZXJCYWNrZW5kLldlYkdMMiBpcyB1bmF2YWlsYWJsZTogdGhpcyBidWlsZCB3YXMgYnVuZGxlZCB3aXRoIF9fUk5fV0VCR0xfXyA9IGZhbHNlLicpO1xuICAgIH1cbiAgICBpZiAoZGVzYy5iYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSAmJiB0eXBlb2YgX19STl9XRUJHUFVfXyAhPT0gJ3VuZGVmaW5lZCcgJiYgIV9fUk5fV0VCR1BVX18pIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignUmVuZGVyQmFja2VuZC5XZWJHUFUgaXMgdW5hdmFpbGFibGU6IHRoaXMgYnVpbGQgd2FzIGJ1bmRsZWQgd2l0aCBfX1JOX1dFQkdQVV9fID0gZmFsc2UuJyk7XG4gICAgfVxuXG4gICAgRW5naW5lLl9fcmVnaXN0ZXJDb3JlQ29tcG9uZW50Q2xhc3NlcygpO1xuXG4gICAgLy8gVGhlIFBCUiBtb2R1bGUgKHRoZSBzaGVlbiBMVVQgaW1hZ2UpIGlzIGxvYWRlZCBvbiBkZW1hbmQgYnkgRHVtbXlUZXh0dXJlcy5yZXF1ZXN0U2hlZW5MdXRUZXh0dXJlKCkuXG4gICAgLy8gVGhlIFhSIHN1cHBvcnQgcHVsbHMgaW4gdGhlIGdsVEYgaW1wb3J0ZXIgKGNvbnRyb2xsZXIgbW9kZWxzKSwgc28gaXQgaXMgbG9hZGVkIG9ubHkgd2hlbiByZXF1ZXN0ZWQuXG4gICAgY29uc3Qgcm5YUk1vZHVsZSA9XG4gICAgICAoZGVzYy54ciA/PyBFbmdpbmUuX2xvYWRYUkJ5RGVmYXVsdCkgPyAoKGF3YWl0IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5sb2FkTW9kdWxlKCd4cicpKSBhcyBSblhSKSA6IHVuZGVmaW5lZDtcblxuICAgIGxldCBtYXhHUFVEYXRhU3RvcmFnZVNpemU6IEJ5dGUgPSAwO1xuICAgIGxldCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeTogSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5IHwgdW5kZWZpbmVkO1xuICAgIGxldCBncHVJZGVudGl0eTogR3B1SWRlbnRpdHkgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGRlc2MuYmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIC8vIFdlYkdQVVxuICAgICAgYXdhaXQgTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpLmxvYWRNb2R1bGUoJ3dlYmdwdScpO1xuXG4gICAgICBjb25zdCB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgPVxuICAgICAgICBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkoKSBhcyBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgICBjb25zdCB3ZWJncHVNb2R1bGUgPSBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkuZ2V0TW9kdWxlKCd3ZWJncHUnKTtcbiAgICAgIGNvbnN0IFdlYkdwdURldmljZVdyYXBwZXJDbGFzcyA9IHdlYmdwdU1vZHVsZS5XZWJHcHVEZXZpY2VXcmFwcGVyIGFzIHR5cGVvZiBXZWJHcHVEZXZpY2VXcmFwcGVyO1xuICAgICAgY29uc3QgYWRhcHRlciA9IGF3YWl0IG5hdmlnYXRvci5ncHUucmVxdWVzdEFkYXB0ZXIoeyB4ckNvbXBhdGlibGU6IHRydWUgfSk7XG4gICAgICAvLyBUaGUgR1BVIGlkZW50aXR5IGZlZWRzIHRoZSBkcml2ZXIgd29ya2Fyb3VuZHMgKHNlZSBHcHVEcml2ZXJXb3JrYXJvdW5kcykuIEl0IGlzIHByb2JlZCBvbmx5IHdoZW5cbiAgICAgIC8vIGEgd29ya2Fyb3VuZCBjYW4gYXBwbHksIHNpbmNlIHRoZSBwcm9iZSBjcmVhdGVzIGEgdGhyb3dhd2F5IFdlYkdMIGNvbnRleHQuXG4gICAgICBncHVJZGVudGl0eSA9IGRlc2MuY29uZmlnPy5pc0NvbXB1dGVTa2lubmluZ1dvcmthcm91bmRFbmFibGVkICE9PSBmYWxzZSA/IGRldGVjdEdwdUlkZW50aXR5KGFkYXB0ZXIpIDogdW5kZWZpbmVkO1xuICAgICAgY29uc3QgeyBtYXhCdWZmZXJTaXplLCBtYXhTdG9yYWdlQnVmZmVyQmluZGluZ1NpemUgfSA9IGFkYXB0ZXIhLmxpbWl0cztcbiAgICAgIGNvbnN0IGZlYXR1cmVzOiBHUFVGZWF0dXJlTmFtZVtdID0gW107XG4gICAgICBmdW5jdGlvbiBhZGRGZWF0dXJlKGZlYXR1cmU6IEdQVUZlYXR1cmVOYW1lKSB7XG4gICAgICAgIGlmIChhZGFwdGVyIS5mZWF0dXJlcy5oYXMoZmVhdHVyZSkpIHtcbiAgICAgICAgICBmZWF0dXJlcy5wdXNoKGZlYXR1cmUpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBhZGRGZWF0dXJlKCdmbG9hdDMyLWZpbHRlcmFibGUnKTtcbiAgICAgIGFkZEZlYXR1cmUoJ3JnMTFiMTB1ZmxvYXQtcmVuZGVyYWJsZScpO1xuICAgICAgYWRkRmVhdHVyZSgndGV4dHVyZS1jb21wcmVzc2lvbi1iYycpO1xuICAgICAgYWRkRmVhdHVyZSgndGV4dHVyZS1jb21wcmVzc2lvbi1ldGMyJyk7XG4gICAgICBhZGRGZWF0dXJlKCd0ZXh0dXJlLWNvbXByZXNzaW9uLWFzdGMnKTtcbiAgICAgIC8vIFVzZWQgYnkgdGhlIEdQVSB0aW1lciAoRW5naW5lLmdwdVRpbWVyRW5hYmxlZCkuIEVuYWJsaW5nIHRoZSBmZWF0dXJlIGhhcyBubyBjb3N0IHVudGlsIGl0IGlzIHVzZWQuXG4gICAgICBhZGRGZWF0dXJlKCd0aW1lc3RhbXAtcXVlcnknKTtcblxuICAgICAgY29uc3QgZGV2aWNlID0gYXdhaXQgYWRhcHRlciEucmVxdWVzdERldmljZSh7XG4gICAgICAgIHJlcXVpcmVkRmVhdHVyZXM6IGZlYXR1cmVzLFxuICAgICAgICByZXF1aXJlZExpbWl0czoge1xuICAgICAgICAgIG1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZSxcbiAgICAgICAgICBtYXhCdWZmZXJTaXplLFxuICAgICAgICB9LFxuICAgICAgfSk7XG4gICAgICBtYXhHUFVEYXRhU3RvcmFnZVNpemUgPSBtYXhTdG9yYWdlQnVmZmVyQmluZGluZ1NpemU7XG4gICAgICBjb25zdCB3ZWJHcHVEZXZpY2VXcmFwcGVyID0gbmV3IFdlYkdwdURldmljZVdyYXBwZXJDbGFzcyhkZXNjLmNhbnZhcywgYWRhcHRlciEsIGRldmljZSk7XG4gICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuYWRkV2ViR3B1RGV2aWNlV3JhcHBlcih3ZWJHcHVEZXZpY2VXcmFwcGVyKTtcbiAgICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5yZWNyZWF0ZVN5c3RlbURlcHRoVGV4dHVyZSgpO1xuICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZUJpbmRHcm91cExheW91dEZvckRyYXdQYXJhbWV0ZXJzKCk7XG4gICAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICB9IGVsc2UgaWYgKGRlc2MuYmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHTDIpIHtcbiAgICAgIC8vIFdlYkdMXG4gICAgICBhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgnd2ViZ2wnKTtcblxuICAgICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHTFJlc291cmNlUmVwb3NpdG9yeSgpO1xuICAgICAgKGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5nZW5lcmF0ZVdlYkdMQ29udGV4dChcbiAgICAgICAgZGVzYy5jb25maWcgPz8gbmV3IENvbmZpZygpLFxuICAgICAgICBkZXNjLmNhbnZhcyxcbiAgICAgICAgdHJ1ZSxcbiAgICAgICAgZGVzYy53ZWJnbE9wdGlvblxuICAgICAgKTtcbiAgICAgIChjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSkuc3dpdGNoRGVwdGhUZXN0KHRydWUpO1xuICAgICAgbWF4R1BVRGF0YVN0b3JhZ2VTaXplID1cbiAgICAgICAgKGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciEuZ2V0TWF4VGV4dHVyZVNpemUoKSAqKiAyICpcbiAgICAgICAgNCAvKiByZ2JhICovICpcbiAgICAgICAgNCAvKiBieXRlICovO1xuICAgIH0gZWxzZSB7XG4gICAgICBtYXhHUFVEYXRhU3RvcmFnZVNpemUgPSAxMDI0ICoqIDIgKiA0IC8qIHJnYmEgKi8gKiA0IC8qIGJ5dGUgKi87XG4gICAgfVxuXG4gICAgY29uc3QgZW5naW5lID0gbmV3IEVuZ2luZShkZXNjLmJhY2tlbmQsIGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ISwgbWF4R1BVRGF0YVN0b3JhZ2VTaXplLCBkZXNjLmNvbmZpZywgcm5YUk1vZHVsZSk7XG4gICAgZW5naW5lLl9fZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPSBkZXNjLmJhY2tlbmQ7XG4gICAgZW5naW5lLl9fY29uZmlnLmV2ZW50VGFyZ2V0RG9tID0gZW5naW5lLl9fY29uZmlnLmV2ZW50VGFyZ2V0RG9tID8/IGRlc2MuY2FudmFzO1xuICAgIGlmIChkZXNjLmJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBlbmdpbmUuX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgICBjb25zdCB3ZWJncHVNb2R1bGUgPSBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkuZ2V0TW9kdWxlKCd3ZWJncHUnKSBhcyBSbldlYkdwdTtcbiAgICAgIGVuZ2luZS5fX2ZyYW1lUmVuZGVyZXIgPSBuZXcgd2ViZ3B1TW9kdWxlLldlYkdwdUZyYW1lUmVuZGVyZXIoZW5naW5lKTtcbiAgICB9XG4gICAgaWYgKGRlc2MuYmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHTDIpIHtcbiAgICAgIGVuZ2luZS5fX3dlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgICBjb25zdCB3ZWJnbE1vZHVsZSA9IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5nZXRNb2R1bGUoJ3dlYmdsJykgYXMgUm5XZWJHTDtcbiAgICAgIGVuZ2luZS5fX2ZyYW1lUmVuZGVyZXIgPSBuZXcgd2ViZ2xNb2R1bGUuV2ViR0xGcmFtZVJlbmRlcmVyKGVuZ2luZSk7XG4gICAgfVxuICAgIGVuZ2luZS5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkhO1xuXG4gICAgLy8gQSBHUFUgd2hvc2UgZHJpdmVyIGlzIGtub3duIHRvIG1pc3JlbmRlciB0aGUgY29tcHV0ZSBkZWZvcm1hdGlvbiBzd2l0Y2hlcyB0aGUgc2tpbm5lZCBhbmQgbW9ycGhpbmdcbiAgICAvLyBtZXNoZXMgYmFjayB0byB0aGUgQ1BVIGN1bGxpbmcgYW5kIHRoZSB2ZXJ0ZXggc2hhZGVyIGRlZm9ybWF0aW9uIChzZWUgR3B1RHJpdmVyV29ya2Fyb3VuZHMpLlxuICAgIGlmIChncHVJZGVudGl0eSAhPT0gdW5kZWZpbmVkICYmIGVuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdXb3JrYXJvdW5kRW5hYmxlZCkge1xuICAgICAgY29uc3QgYnJva2VuR3B1ID0gZmluZENvbXB1dGVEZWZvcm1hdGlvbkJyb2tlbkdwdShncHVJZGVudGl0eSk7XG4gICAgICBpZiAoYnJva2VuR3B1ICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQgPSBmYWxzZTtcbiAgICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLmNvbXB1dGVTa2lubmluZ1dvcmthcm91bmRHcHUgPSBicm9rZW5HcHU7XG4gICAgICAgIGVuZ2luZS5sb2dnZXIud2FybihcbiAgICAgICAgICBgUmhvZG9uaXRlOiBjb21wdXRlIHNraW5uaW5nIGlzIGRpc2FibGVkIGJlY2F1c2UgdGhpcyBHUFUgKCR7YnJva2VuR3B1fSkgaXMga25vd24gdG8gbWlzcmVuZGVyIGl0LiBgICtcbiAgICAgICAgICAgICdTa2lubmVkIGFuZCBtb3JwaGluZyBtZXNoZXMgYXJlIGRlZm9ybWVkIGluIHRoZSB2ZXJ0ZXggc2hhZGVycyBpbnN0ZWFkLCBhbmQgdGhlIG90aGVyIG1lc2hlcyBrZWVwIHRoZSBHUFUgY3VsbGluZy4gJyArXG4gICAgICAgICAgICAnU2V0IENvbmZpZy5pc0NvbXB1dGVTa2lubmluZ1dvcmthcm91bmRFbmFibGVkID0gZmFsc2UgdG8ga2VlcCB0aGUgY29tcHV0ZSBza2lubmluZy4nXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKGRlc2Mubm90VG9EaXNwbGF5Um5JbmZvQXRJbml0ICE9PSB0cnVlKSB7XG4gICAgICBlbmdpbmUuX19kaXNwbGF5Um5JbmZvKCk7XG4gICAgfVxuXG4gICAgY29uc3QgZ2xvYmFsRGF0YVJlcG9zaXRvcnkgPSBlbmdpbmUuX19nbG9iYWxEYXRhUmVwb3NpdG9yeTtcbiAgICBnbG9iYWxEYXRhUmVwb3NpdG9yeS5pbml0aWFsaXplKGRlc2MuYmFja2VuZCk7XG5cbiAgICBpZiAoZGVzYy5jYW52YXMgIT0gbnVsbCAmJiBkZXNjLmJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR0wyKSB7XG4gICAgICAvLyBEZWFsIHdpdGggV2ViR0wgY29udGV4dCBsb3N0IGFuZCByZXN0b3JlXG4gICAgICBkZXNjLmNhbnZhcy5hZGRFdmVudExpc3RlbmVyKFxuICAgICAgICAnd2ViZ2xjb250ZXh0bG9zdCcsXG4gICAgICAgICgoZXZlbnQ6IEV2ZW50KSA9PiB7XG4gICAgICAgICAgLy8gQ2FsbGluZyBwcmV2ZW50RGVmYXVsdCBzaWduYWxzIHRvIHRoZSBwYWdlIHRoYXQgeW91IGludGVudCB0byBoYW5kbGUgY29udGV4dCByZXN0b3JhdGlvbi5cbiAgICAgICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgIGVuZ2luZS5zdG9wUmVuZGVyTG9vcCgpO1xuICAgICAgICAgIGVuZ2luZS5sb2dnZXIuZXJyb3IoJ1dlYkdMIGNvbnRleHQgbG9zdCBvY2N1cnJlZC4nKTtcbiAgICAgICAgfSkuYmluZCh0aGlzKVxuICAgICAgKTtcblxuICAgICAgZGVzYy5jYW52YXMuYWRkRXZlbnRMaXN0ZW5lcignd2ViZ2xjb250ZXh0cmVzdG9yZWQnLCAoKSA9PiB7XG4gICAgICAgIC8vIE9uY2UgdGhpcyBmdW5jdGlvbiBpcyBjYWxsZWQgdGhlIGdsIGNvbnRleHQgd2lsbCBiZSByZXN0b3JlZCBidXQgYW55IGdyYXBoaWNzIHJlc291cmNlc1xuICAgICAgICAvLyB0aGF0IHdlcmUgcHJldmlvdXNseSBsb2FkZWQgd2lsbCBiZSBsb3N0LCBzbyB0aGUgc2NlbmUgc2hvdWxkIGJlIHJlbG9hZGVkLlxuICAgICAgICBlbmdpbmUubG9nZ2VyLmVycm9yKCdXZWJHTCBjb250ZXh0IHJlc3RvcmVkLicpO1xuICAgICAgICAvLyBUT0RPOiBJbXBsZW1lbnQgcmVzdG9yaW5nIHRoZSBwcmV2aW91cyBncmFwaGljcyByZXNvdXJjZXNcbiAgICAgICAgLy8gbG9hZFNjZW5lR3JhcGhpY3MoZ2wpO1xuICAgICAgICBlbmdpbmUucmVzdGFydFJlbmRlckxvb3AoKTtcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGVuZ2luZS5fX2R1bW15VGV4dHVyZXMgPSBhd2FpdCBEdW1teVRleHR1cmVzLmluaXQoZW5naW5lKTtcblxuICAgIGVuZ2luZS5fX2VuZ2luZVN0YXRlLnZpZXdwb3J0QXNwZWN0UmF0aW8gPSBkZXNjLmNhbnZhcyAhPSBudWxsID8gZGVzYy5jYW52YXMud2lkdGggLyBkZXNjLmNhbnZhcy5oZWlnaHQgOiAxO1xuXG4gICAgcmV0dXJuIGVuZ2luZTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgcmVuZGVyQmFja2VuZCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlckJhY2tlbmQ7XG4gIH1cblxuICBwdWJsaWMgcmVzaXplQ2FudmFzKHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKSB7XG4gICAgY29uc3QgcmVwbyA9IHRoaXMuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgcmVwby5yZXNpemVDYW52YXMod2lkdGgsIGhlaWdodCk7XG4gICAgdGhpcy5fX2VuZ2luZVN0YXRlLnZpZXdwb3J0QXNwZWN0UmF0aW8gPSB3aWR0aCAvIGhlaWdodDtcbiAgfVxuXG4gIHB1YmxpYyBnZXRDYW52YXNTaXplKCkge1xuICAgIGNvbnN0IHJlcG8gPSB0aGlzLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIHJldHVybiByZXBvLmdldENhbnZhc1NpemUoKTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRDdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcigpIHtcbiAgICByZXR1cm4gKHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGVudGl0eVJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbnRpdHlSZXBvc2l0b3J5O1xuICB9XG5cbiAgcHVibGljIGdldCBjb21wb25lbnRSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fY29tcG9uZW50UmVwb3NpdG9yeTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgY29tcG9uZW50TWVtb3J5UmVnaXN0cnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jb21wb25lbnRNZW1vcnlSZWdpc3RyeTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgV2ViWFIgKFZSKSBzeXN0ZW0uXG4gICAqIEB0aHJvd3MgSWYgdGhlIFhSIHN1cHBvcnQgaXMgbm90IGVuYWJsZWQgKHNlZSB7QGxpbmsgZW5hYmxlWFJ9IGFuZCBgRW5naW5lSW5pdERlc2NyaXB0aW9uLnhyYClcbiAgICovXG4gIHB1YmxpYyBnZXQgd2ViWFJTeXN0ZW0oKTogV2ViWFJTeXN0ZW0ge1xuICAgIGlmICh0aGlzLl9fd2ViWFJTeXN0ZW0gPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKEVuZ2luZS5fX3hyTm90RW5hYmxlZE1lc3NhZ2UpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJBUiBzeXN0ZW0uXG4gICAqIEB0aHJvd3MgSWYgdGhlIFhSIHN1cHBvcnQgaXMgbm90IGVuYWJsZWQgKHNlZSB7QGxpbmsgZW5hYmxlWFJ9IGFuZCBgRW5naW5lSW5pdERlc2NyaXB0aW9uLnhyYClcbiAgICovXG4gIHB1YmxpYyBnZXQgd2ViQVJTeXN0ZW0oKTogV2ViQVJTeXN0ZW0ge1xuICAgIGlmICh0aGlzLl9fd2ViQVJTeXN0ZW0gPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKEVuZ2luZS5fX3hyTm90RW5hYmxlZE1lc3NhZ2UpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYkFSU3lzdGVtO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgdGhlIFhSIHN1cHBvcnQgKFdlYlhSIGFuZCBXZWJBUiBzeXN0ZW1zKSBpcyBlbmFibGVkLiAqL1xuICBwdWJsaWMgZ2V0IGlzWFJFbmFibGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fd2ViWFJTeXN0ZW0gIT0gbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgV2ViWFIgc3lzdGVtLCBvciB1bmRlZmluZWQgd2hlbiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZC5cbiAgICogSW50ZXJuYWwgY29kZSB1c2VzIGl0IHNvIHRoYXQgcmVuZGVyaW5nIHdpdGhvdXQgWFIgbmV2ZXIgbmVlZHMgdGhlIFhSIG1vZHVsZS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBwdWJsaWMgZ2V0IF93ZWJYUlN5c3RlbUlmRW5hYmxlZCgpOiBXZWJYUlN5c3RlbSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJYUlN5c3RlbTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgV2ViQVIgc3lzdGVtLCBvciB1bmRlZmluZWQgd2hlbiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZC5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBwdWJsaWMgZ2V0IF93ZWJBUlN5c3RlbUlmRW5hYmxlZCgpOiBXZWJBUlN5c3RlbSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJBUlN5c3RlbTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFbmFibGVzIHRoZSBXZWJYUi9XZWJBUiBzdXBwb3J0IGFmdGVyIGluaXRpYWxpemF0aW9uIGJ5IGxvYWRpbmcgdGhlIFhSIG1vZHVsZS5cbiAgICogRG9lcyBub3RoaW5nIHdoZW4gaXQgaXMgYWxyZWFkeSBlbmFibGVkIChlLmcuIGJ5IGBFbmdpbmUuaW5pdCh7IHhyOiB0cnVlIH0pYCkuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBXZWJYUiBzeXN0ZW1cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB3ZWJYUlN5c3RlbSA9IGF3YWl0IGVuZ2luZS5lbmFibGVYUigpO1xuICAgKiBhd2FpdCB3ZWJYUlN5c3RlbS5yZWFkeUZvcldlYlhSKGJ1dHRvbkVsZW1lbnQsIGJhc2VQYXRoKTtcbiAgICogYGBgXG4gICAqL1xuICBwdWJsaWMgYXN5bmMgZW5hYmxlWFIoKTogUHJvbWlzZTxXZWJYUlN5c3RlbT4ge1xuICAgIGlmICh0aGlzLl9fd2ViWFJTeXN0ZW0gPT0gbnVsbCkge1xuICAgICAgY29uc3Qgcm5YUk1vZHVsZSA9IChhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgneHInKSkgYXMgUm5YUjtcbiAgICAgIGlmICh0aGlzLl9fd2ViWFJTeXN0ZW0gPT0gbnVsbCkge1xuICAgICAgICB0aGlzLl9faW5pdFhSU3lzdGVtcyhyblhSTW9kdWxlKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX193ZWJYUlN5c3RlbSE7XG4gIH1cblxuICBwcml2YXRlIF9faW5pdFhSU3lzdGVtcyhyblhSTW9kdWxlOiBSblhSKSB7XG4gICAgdGhpcy5fX3dlYlhSU3lzdGVtID0gcm5YUk1vZHVsZS5XZWJYUlN5c3RlbS5pbml0KHRoaXMpO1xuICAgIHRoaXMuX193ZWJBUlN5c3RlbSA9IHJuWFJNb2R1bGUuV2ViQVJTeXN0ZW0uaW5pdCh0aGlzKTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9feHJOb3RFbmFibGVkTWVzc2FnZSA9XG4gICAgJ1RoZSBYUiBzdXBwb3J0IGlzIG5vdCBlbmFibGVkLiBJbml0aWFsaXplIHRoZSBlbmdpbmUgd2l0aCBFbmdpbmUuaW5pdCh7IHhyOiB0cnVlIH0pIG9yIGNhbGwgJyArXG4gICAgJ2F3YWl0IGVuZ2luZS5lbmFibGVYUigpIGZpcnN0LiBUaGUgZGVmYXVsdCBSbiBuYW1lc3BhY2UgZXhwb3J0IGVuYWJsZXMgaXQgYXV0b21hdGljYWxseS4nO1xuXG4gIHB1YmxpYyBnZXQgbWVtb3J5TWFuYWdlcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX21lbW9yeU1hbmFnZXIhO1xuICB9XG5cbiAgcHVibGljIGdldCBnbG9iYWxEYXRhUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2dsb2JhbERhdGFSZXBvc2l0b3J5O1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0cyBsb2FkaW5nIHRoZSBsaWdodCBjbHVzdGVyIHN5c3RlbS4gQ2FsbGVkIHdoZW4gdGhlIGZpcnN0IGxpZ2h0IGlzIGFkZGVkOyBhcHBsaWNhdGlvbnMgd2l0aG91dCBsaWdodHNcbiAgICogbmV2ZXIgZG93bmxvYWQgaXQuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3JlcXVlc3RMaWdodENsdXN0ZXJTeXN0ZW0oKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX19pc0Rlc3Ryb3llZCB8fCB0aGlzLl9fbGlnaHRDbHVzdGVyU3lzdGVtUHJvbWlzZSAhPSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW1Qcm9taXNlID0gaW1wb3J0KCcuLi9yZW5kZXJlci9saWdodENsdXN0ZXIvTGlnaHRDbHVzdGVyU3lzdGVtJylcbiAgICAgIC50aGVuKCh7IExpZ2h0Q2x1c3RlclN5c3RlbSB9KSA9PiB7XG4gICAgICAgIGlmICh0aGlzLl9faXNEZXN0cm95ZWQpIHtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbSA9IG5ldyBMaWdodENsdXN0ZXJTeXN0ZW0odGhpcyk7XG4gICAgICAgIHRoaXMuX19pc0xpZ2h0Q2x1c3RlclN5c3RlbUxvYWRlZCA9IHRydWU7XG4gICAgICB9KVxuICAgICAgLmNhdGNoKGVycm9yID0+IHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihgRmFpbGVkIHRvIGxvYWQgdGhlIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtOiAke2Vycm9yfWApO1xuICAgICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogV2FpdHMgZm9yIHRoZSByZWFsIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtLiBUZXN0cyBhbmQgYXBwbGljYXRpb25zIHRoYXQgbmVlZCBpdCBpbW1lZGlhdGVseSBjYWxsIHRoaXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgYXN5bmMgX2Vuc3VyZUxpZ2h0Q2x1c3RlclN5c3RlbSgpOiBQcm9taXNlPElMaWdodENsdXN0ZXJTeXN0ZW0+IHtcbiAgICB0aGlzLl9yZXF1ZXN0TGlnaHRDbHVzdGVyU3lzdGVtKCk7XG4gICAgYXdhaXQgdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbVByb21pc2U7XG4gICAgcmV0dXJuIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW07XG4gIH1cblxuICAvKipcbiAgICogVGhlIHN5c3RlbSB0aGF0IGJ1aWxkcyB0aGUgbGlnaHQgbGlzdHMgb2YgQ2x1c3RlcmVkIEZvcndhcmQgcmVuZGVyaW5nLlxuICAgKi9cbiAgcHVibGljIGdldCBsaWdodENsdXN0ZXJTeXN0ZW0oKTogSUxpZ2h0Q2x1c3RlclN5c3RlbSB7XG4gICAgcmV0dXJuIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW07XG4gIH1cblxuICBwdWJsaWMgZ2V0IG1hdGVyaWFsUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsUmVwb3NpdG9yeTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeSE7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gIH1cblxuICBwdWJsaWMgZ2V0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSE7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGR1bW15VGV4dHVyZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19kdW1teVRleHR1cmVzITtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgZW5naW5lU3RhdGUoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmVTdGF0ZTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgY29uZmlnKCkge1xuICAgIHJldHVybiB0aGlzLl9fY29uZmlnO1xuICB9XG5cbiAgLyoqXG4gICAqIEEgdmVyc2lvbiB0aGF0IGlzIGluY3JlbWVudGVkIHdoZW4gdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHdhcyB3cml0dGVuIG91dHNpZGUgdGhlIGNvbXBvbmVudCB1cGRhdGVcbiAgICogY291bnRzIHRoYXQgdGhlIHJlbmRlcmluZyBzdHJhdGVnaWVzIGNvbXBhcmUgKGUuZy4gdGhlIGppdHRlciBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nIG9yIHRoZSBwcmV2aW91c1xuICAgKiB3b3JsZCBtYXRyaWNlcyBpdCBrZWVwcykuIFRoZSBzdHJhdGVnaWVzIHJlLXVwbG9hZCB0aGUgR1BVIGluc3RhbmNlIGRhdGEgd2hlbiBpdCBjaGFuZ2VkLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXF1ZXN0cyBhbiB1cGxvYWQgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGluIHRoZSBuZXh0IHByZXJlbmRlciBzdGFnZS4gVW5saWtlIGEgY29tcG9uZW50IHVwZGF0ZSwgaXQgZG9lc1xuICAgKiBub3QgcmUtcnVuIHRoZSBsb2dpYyBzdGFnZSBvZiB0aGUgY29tcG9uZW50cy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfbWFya0dwdUluc3RhbmNlRGF0YURpcnR5KCk6IHZvaWQge1xuICAgIHRoaXMuX19ncHVJbnN0YW5jZURhdGFWZXJzaW9uKys7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgbW9ycGggd2VpZ2h0cyB1bmlmb3JtIGJ1ZmZlciBhbHNvIGhvbGRzIHRoZSBibGVuZCBzaGFwZSB3ZWlnaHRzIG9mIHRoZSBwcmV2aW91cyBmcmFtZSAoZm9yIHRoZVxuICAgKiBtb3Rpb24gdmVjdG9ycyBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nKS4gU2VlIGBCbGVuZFNoYXBlQ29tcG9uZW50Ll9nZXRNb3JwaFdlaWdodHNWZWM0Q291bnRgLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfaXNQcmV2aW91c01vcnBoV2VpZ2h0c0VuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYWtlcyB0aGUgbW9ycGggd2VpZ2h0cyB1bmlmb3JtIGJ1ZmZlciBob2xkIHRoZSBibGVuZCBzaGFwZSB3ZWlnaHRzIG9mIHRoZSBwcmV2aW91cyBmcmFtZSBhcyB3ZWxsLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIGNhbm5vdCBiZSB0dXJuZWQgb2ZmIGFnYWluOiB0aGUgc2hhZGVycyBjb21waWxlZCBhZnRlcndhcmRzIGRlY2xhcmUgdGhlIGxhcmdlciBidWZmZXIsIGFuZCB0aGV5IG11c3Qga2VlcFxuICAgKiB3b3JraW5nIHdpdGggaXQuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2VuYWJsZVByZXZpb3VzTW9ycGhXZWlnaHRzKCk6IHZvaWQge1xuICAgIHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZCA9IHRydWU7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGxvZ2dlcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2xvZ2dlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgcHJvZ3JhbSBjYWNoZSBmb3IgdGhpcyBlbmdpbmUgaW5zdGFuY2UuXG4gICAqIFRoaXMgY2FjaGUgbWFwcyBzaGFkZXIgdGV4dCB0byBjb21waWxlZCBzaGFkZXIgcHJvZ3JhbSBVSURzLlxuICAgKiBFYWNoIGVuZ2luZSBoYXMgaXRzIG93biBjYWNoZSB0byBwcmV2ZW50IGNyb3NzLWNvbnRhbWluYXRpb24gYmV0d2VlbiBXZWJHTCBjb250ZXh0cy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBwdWJsaWMgZ2V0IHNoYWRlclByb2dyYW1DYWNoZSgpOiBNYXA8c3RyaW5nLCBudW1iZXI+IHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlclByb2dyYW1DYWNoZTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBLFNBQVMsZUFBZTtBQUd4QixTQUFTLHlDQUF5QztBQU9sRCxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLDBCQUEwQjtBQUNuQyxTQUFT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Il9fcmVuZGVyQmFja2VuZCIsICJfX2VuZ2luZVN0YXRlIiwgIl9fcmVuZGVyUGFzc1RpY2tDb3VudCIsICJfX2FuaW1hdGlvbkZyYW1lSWQiLCAiX19hcmdzIiwgIl9fbGlnaHRDbHVzdGVyU3lzdGVtIiwgIl9faXNMaWdodENsdXN0ZXJTeXN0ZW1Mb2FkZWQiLCAiX19pc0Rlc3Ryb3llZCIsICJfX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdFByaW1pdGl2ZUNvdW50IiwgIl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbiIsICJfX2lzUHJldmlvdXNNb3JwaFdlaWdodHNFbmFibGVkIiwgIl9fc2hhZGVyUHJvZ3JhbUNhY2hlIiwgIl9fZ3B1VGltZXJFbmFibGVkIiwgIl9fZW5naW5lVWlkIiwgIl9fY29uZmlnIiwgIl9fbG9nZ2VyIiwgIl9fZW5naW5lQ291bnQiLCAiX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSIsICJfX2NvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5IiwgIl9fY29tcG9uZW50UmVwb3NpdG9yeSIsICJfX2VudGl0eVJlcG9zaXRvcnkiLCAiX19tYXRlcmlhbFJlcG9zaXRvcnkiLCAiX19tZW1vcnlNYW5hZ2VyIiwgIl9faW5pdFhSU3lzdGVtcyIsICJfX2dsb2JhbERhdGFSZXBvc2l0b3J5IiwgIl9fZW5naW5lcyIsICJfX3JlbmRlckxvb3BGdW5jIiwgIl9fZGVzdHJveVJlc291cmNlcyIsICJfX2R1bW15VGV4dHVyZXMiLCAiX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkiLCAiX19jbGVhbnVwQ29tcG9uZW50UnVudGltZUhvb2tzIiwgIl9fZnJhbWVSZW5kZXJlciIsICJfX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0byIsICJfX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0byIsICJfX2dldEFuaW1hdGlvbkZyYW1lT2JqZWN0IiwgIl9fYW5pbWF0aW9uRnJhbWVPYmplY3QiLCAiX193ZWJYUlN5c3RlbSIsICJfX3dlYkFSU3lzdGVtIiwgIl9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc0JlZ2luRnJhbWUiLCAiX19wcm9jZXNzU3RhZ2VzIiwgIl9faXNDb21wb25lbnRSdW50aW1lSG9va0RpcnR5IiwgIl9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc01hcmtVcGRhdGVkIiwgIl9fZGlzcGxheVJuSW5mbyIsICJfX3JlZ2lzdGVyQ29yZUNvbXBvbmVudENsYXNzZXMiLCAiYWRkRmVhdHVyZSIsICJfX3dlYmdsUmVzb3VyY2VSZXBvc2l0b3J5IiwgIl9feHJOb3RFbmFibGVkTWVzc2FnZSIsICJfX2xpZ2h0Q2x1c3RlclN5c3RlbVByb21pc2UiXQp9Cg==
