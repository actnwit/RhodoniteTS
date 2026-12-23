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
import { EnvironmentRepository } from "../renderer/EnvironmentRepository.js";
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
    this.DB = RenderBackend.None;
    this.FB = new EngineState();
    this.GB = 0;
    this.vB = -1;
    this.LB = [];
    this.PB = new LightClusterSystemStub();
    this.VB = false;
    this.g = false;
    this.SB = -1;
    this.Lc = -1;
    this.TB = -1;
    this.Mc = -1;
    this.WB = 0;
    this.XB = false;
    /** Shader program cache map for this engine instance. Maps shader text to program UIDs. */
    this.cC = /* @__PURE__ */ new Map();
    this.AB = false;
    this._B = -1;
    this.yB = config != null ? config : new Config();
    this.RB = new Logger();
    this.RB.logLevel = this.yB.logLevel;
    this._B = _Engine.ZB;
    this.DB = renderBackend;
    this.EB = cgApiResourceRepository;
    this.NB = new ComponentMemoryRegistry();
    this.MB = new ComponentRepository(this);
    this.Pe = new EntityRepository(this);
    this.OB = new MaterialRepository();
    this.Ai = MemoryManager.createInstanceIfNotCreated(this, maxGPUDataStorageSize);
    if (rnXRModule != null) {
      this.$B(rnXRModule);
    }
    this.IB = GlobalDataRepository.init(this);
    this.JB = new EnvironmentRepository(this);
    _Engine.ZB++;
  }
  get engineUid() {
    return this._B;
  }
  static getEngine(objectUid) {
    const engine = _Engine.YB.get(objectUid);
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
    this.HB = void 0;
    this.LB = [];
    this.LA();
  }
  /**
   * Internal method that performs the actual resource cleanup.
   * Called after the render loop has fully stopped.
   */
  LA() {
    var _a, _b;
    this.g = true;
    this.OB._makeShaderInvalidateToAllMaterials();
    const entities = this.Pe._getEntities();
    for (const entity of entities) {
      this.Pe.deleteEntity(entity.entityUID);
    }
    if (Is.exist(this.zB)) {
      this.zB.destroy();
      this.zB = void 0;
    }
    if (Is.exist(this.xB)) {
      this.xB.clearCache();
      try {
        const deviceWrapper = this.xB.getWebGpuDeviceWrapper();
        if (deviceWrapper) {
          deviceWrapper.context.unconfigure();
        }
      } catch (_e) {
      }
    }
    if (Is.exist(this.Ai)) {
      this.Ai.destroy();
      this.Ai = void 0;
    }
    this.dC();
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
    (_b = this.uB) == null ? void 0 : _b.destroy();
    this.NB.destroy();
    this.BB = void 0;
    this.CB = void 0;
    this.GB = 0;
    this.SB = -1;
    this.Lc = -1;
    this.TB = -1;
    _Engine.YB.delete(this.objectUID);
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
    this.HB = renderLoopFunc;
    this.LB = args;
    if (this.vB !== -1) {
      this.stopRenderLoop();
    }
    const animationFrameObject = this.aC();
    this.KB = animationFrameObject;
    const requestAnimationFrame = animationFrameObject.requestAnimationFrame.bind(animationFrameObject);
    const webXRSystem = this.tB;
    const webARSystem = this.wB;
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
      this.vB = requestAnimationFrame(__renderLoopFunc);
    });
    this.vB = requestAnimationFrame(__renderLoopFunc);
  }
  aC() {
    let animationFrameObject = window;
    const webXRSystem = this.tB;
    const webARSystem = this.wB;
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
    const animationFrameObject = (_a = this.KB) != null ? _a : this.aC();
    if (this.vB !== -1) {
      animationFrameObject.cancelAnimationFrame(this.vB);
    }
    this.vB = -1;
    this.KB = void 0;
  }
  /**
   * Restart a render loop.
   */
  restartRenderLoop() {
    if (this.HB != null) {
      this.startRenderLoop(this.HB, ...this.LB);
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
    if (Is.not.exist(this.BB)) {
      const expression = new Expression();
      const renderPassInit = new RenderPass(this);
      renderPassInit.toClearColorBuffer = true;
      renderPassInit.toClearDepthBuffer = true;
      renderPassInit.clearColor = clearColor;
      const renderPassMain = new RenderPass(this);
      expression.addRenderPasses([renderPassInit, renderPassMain]);
      this.BB = expression;
      this.CB = renderPassMain;
    }
    this.CB.clearEntities();
    const entities = this.Pe._getEntities();
    this.CB.addEntities(entities);
    this.process([this.BB]);
  }
  process(value) {
    const frameRenderer = this.uB;
    const gpuTimerEnabled = this.AB;
    if (gpuTimerEnabled) {
      frameRenderer == null ? void 0 : frameRenderer.beginGpuTimer();
    }
    Time._processBegin(this);
    this.eC();
    if (!this.VB && LightComponent.getUpdateCount(this) > 0) {
      this._requestLightClusterSystem();
    }
    let expressions = value;
    if (value instanceof Frame) {
      expressions = value.expressions;
    }
    if (CameraComponent.getCurrent(this) === Component.InvalidObjectUID) {
      _Engine.createCamera(this);
    }
    const time = this.IB.getValue("time", 0);
    time._v[0] = Time.timeFromSystemStart;
    this.JB._update();
    this.fC(expressions);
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
    return this.AB;
  }
  set gpuTimerEnabled(flag) {
    this.AB = flag;
  }
  /**
   * Whether the GPU time can be measured in this environment.
   * Browsers may not expose GPU timer queries (e.g. for privacy reasons or on some platforms).
   */
  get isGpuTimerSupported() {
    var _a, _b;
    return (_b = (_a = this.uB) == null ? void 0 : _a.isGpuTimerSupported) != null ? _b : false;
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
    if (!this.AB) {
      return void 0;
    }
    return (_a = this.uB) == null ? void 0 : _a.lastGpuTimeMilliseconds;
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
    if (!this.AB) {
      return void 0;
    }
    return (_a = this.uB) == null ? void 0 : _a.lastPassGpuTimesMilliseconds;
  }
  /**
   * Runs the process stages of the components. The frame renderer of the backend runs the Render stage; the
   * other stages run only when a component changed since the last frame, or when the frame renderer requires them.
   */
  fC(expressions) {
    const frameRenderer = this.uB;
    const componentTids = this.MB.getComponentTIDs();
    for (const stage of Component._processStages) {
      if (stage === ProcessStage.Render) {
        if (frameRenderer != null) {
          this.GB = frameRenderer.render(expressions, this.GB);
        }
      } else if ((frameRenderer == null ? void 0 : frameRenderer.requiresNonRenderStages) === true || MeshRendererComponent.hasPendingLoad || this.gC() || TransformComponent.getUpdateCount(this) !== this.Lc || CameraComponent.getCurrentCameraUpdateCount(this) !== this.SB || Primitive.getPrimitiveCount() !== this.TB || LightComponent.getUpdateCount(this) !== this.Mc) {
        const commonMethodName = `common_${stage.methodName}`;
        for (const componentTid of componentTids) {
          const componentClass = ComponentRepository.getComponentClass(componentTid);
          const componentClass_commonMethod = componentClass[commonMethodName];
          if (componentClass_commonMethod) {
            componentClass_commonMethod({
              renderBackend: this.DB,
              renderPass: void 0,
              processStage: stage,
              renderPassTickCount: this.GB,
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
    this.SB = CameraComponent.getCurrentCameraUpdateCount(this);
    this.hC();
    this.Lc = TransformComponent.getUpdateCount(this);
    this.TB = Primitive.getPrimitiveCount();
    this.Mc = LightComponent.getUpdateCount(this);
  }
  eC() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.beginFrame) == null ? void 0 : _a.call(hooks, this);
    }
  }
  gC() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      if (((_a = hooks.isDirty) == null ? void 0 : _a.call(hooks, this)) === true) {
        return true;
      }
    }
    return false;
  }
  hC() {
    var _a;
    for (const hooks of _getComponentRuntimeHooks()) {
      (_a = hooks.markUpdated) == null ? void 0 : _a.call(hooks, this);
    }
  }
  dC() {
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
  iC() {
    console.log(
      `%cRhodonite%cWeb3D Library%c %cversion%c${VERSION.version}%c %cbranch%c${VERSION.branch}%c %cmode%c${this.DB.str}`,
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
  static jC() {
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
    _Engine.jC();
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
      const {
        maxBufferSize,
        maxStorageBufferBindingSize,
        maxSampledTexturesPerShaderStage,
        maxSamplersPerShaderStage
      } = adapter.limits;
      const features = [];
      addFeature2("float32-filterable");
      addFeature2("rg11b10ufloat-renderable");
      addFeature2("texture-compression-bc");
      addFeature2("texture-compression-etc2");
      addFeature2("texture-compression-astc");
      addFeature2("timestamp-query");
      addFeature2("depth32float-stencil8");
      let systemDepthFormat = "depth32float";
      if (desc.stencil) {
        if (adapter.features.has("depth32float-stencil8")) {
          systemDepthFormat = "depth32float-stencil8";
        } else {
          systemDepthFormat = "depth24plus-stencil8";
        }
      }
      const device = await adapter.requestDevice({
        requiredFeatures: features,
        requiredLimits: {
          maxStorageBufferBindingSize,
          maxBufferSize,
          // The default (16) is less than the textures of a PbrUber material with several glTF extensions.
          maxSampledTexturesPerShaderStage,
          maxSamplersPerShaderStage
        }
      });
      maxGPUDataStorageSize = maxStorageBufferBindingSize;
      const webGpuDeviceWrapper = new WebGpuDeviceWrapperClass(desc.canvas, adapter, device, systemDepthFormat);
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
        desc.stencil ? { ...desc.webglOption, stencil: true } : desc.webglOption
      );
      cgApiResourceRepository.switchDepthTest(true);
      maxGPUDataStorageSize = cgApiResourceRepository.currentWebGLContextWrapper.getMaxTextureSize() ** 2 * 4 * 4;
    } else {
      maxGPUDataStorageSize = 1024 ** 2 * 4 * 4;
    }
    const engine = new _Engine(desc.backend, cgApiResourceRepository, maxGPUDataStorageSize, desc.config, rnXRModule);
    engine.FB.currentRenderBackend = desc.backend;
    engine.yB.eventTargetDom = (_f = engine.yB.eventTargetDom) != null ? _f : desc.canvas;
    if (desc.backend === RenderBackend.WebGPU) {
      engine.xB = cgApiResourceRepository;
      const webgpuModule = ModuleManager.getInstance().getModule("webgpu");
      engine.uB = new webgpuModule.WebGpuFrameRenderer(engine);
    }
    if (desc.backend === RenderBackend.WebGL2) {
      engine.UB = cgApiResourceRepository;
      const webglModule = ModuleManager.getInstance().getModule("webgl");
      engine.uB = new webglModule.WebGLFrameRenderer(engine);
    }
    engine.EB = cgApiResourceRepository;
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
      engine.iC();
    }
    const globalDataRepository = engine.IB;
    globalDataRepository.initialize(desc.backend);
    engine.JB._initialize();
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
    engine.zB = await DummyTextures.init(engine);
    engine.FB.viewportAspectRatio = desc.canvas != null ? desc.canvas.width / desc.canvas.height : 1;
    return engine;
  }
  get renderBackend() {
    return this.DB;
  }
  resizeCanvas(width, height) {
    const repo = this.cgApiResourceRepository;
    repo.resizeCanvas(width, height);
    this.FB.viewportAspectRatio = width / height;
  }
  getCanvasSize() {
    const repo = this.cgApiResourceRepository;
    return repo.getCanvasSize();
  }
  getCurrentWebGLContextWrapper() {
    return this.EB.currentWebGLContextWrapper;
  }
  get entityRepository() {
    return this.Pe;
  }
  get componentRepository() {
    return this.MB;
  }
  get componentMemoryRegistry() {
    return this.NB;
  }
  /**
   * The WebXR (VR) system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webXRSystem() {
    if (this.tB == null) {
      throw new Error(_Engine.bC);
    }
    return this.tB;
  }
  /**
   * The WebAR system.
   * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
   */
  get webARSystem() {
    if (this.wB == null) {
      throw new Error(_Engine.bC);
    }
    return this.wB;
  }
  /** Whether the XR support (WebXR and WebAR systems) is enabled. */
  get isXREnabled() {
    return this.tB != null;
  }
  /**
   * The WebXR system, or undefined when the XR support is not enabled.
   * Internal code uses it so that rendering without XR never needs the XR module.
   * @internal
   */
  get _webXRSystemIfEnabled() {
    return this.tB;
  }
  /**
   * The WebAR system, or undefined when the XR support is not enabled.
   * @internal
   */
  get _webARSystemIfEnabled() {
    return this.wB;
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
    if (this.tB == null) {
      const rnXRModule = await ModuleManager.getInstance().loadModule("xr");
      if (this.tB == null) {
        this.$B(rnXRModule);
      }
    }
    return this.tB;
  }
  $B(rnXRModule) {
    this.tB = rnXRModule.WebXRSystem.init(this);
    this.wB = rnXRModule.WebARSystem.init(this);
  }
  get memoryManager() {
    return this.Ai;
  }
  get globalDataRepository() {
    return this.IB;
  }
  /**
   * The environment table: the image-based lighting environments of the render passes (see {@link Environment}).
   */
  get environmentRepository() {
    return this.JB;
  }
  /**
   * Starts loading the light cluster system. Called when the first light is added; applications without lights
   * never download it.
   * @internal
   */
  _requestLightClusterSystem() {
    if (this.g || this.QB != null) {
      return;
    }
    this.QB = import("../renderer/lightCluster/LightClusterSystem.js").then(({ LightClusterSystem }) => {
      if (this.g) {
        return;
      }
      this.PB = new LightClusterSystem(this);
      this.VB = true;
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
    await this.QB;
    return this.PB;
  }
  /**
   * The system that builds the light lists of Clustered Forward rendering.
   */
  get lightClusterSystem() {
    return this.PB;
  }
  get materialRepository() {
    return this.OB;
  }
  get webglResourceRepository() {
    return this.UB;
  }
  get cgApiResourceRepository() {
    return this.EB;
  }
  get webGpuResourceRepository() {
    return this.xB;
  }
  get dummyTextures() {
    return this.zB;
  }
  get engineState() {
    return this.FB;
  }
  get config() {
    return this.yB;
  }
  /**
   * A version that is incremented when the GPU instance data was written outside the component update
   * counts that the rendering strategies compare (e.g. the jitter of temporal anti-aliasing or the previous
   * world matrices it keeps). The strategies re-upload the GPU instance data when it changed.
   *
   * @internal
   */
  get _gpuInstanceDataVersion() {
    return this.WB;
  }
  /**
   * Requests an upload of the GPU instance data in the next prerender stage. Unlike a component update, it does
   * not re-run the logic stage of the components.
   *
   * @internal
   */
  _markGpuInstanceDataDirty() {
    this.WB++;
  }
  /**
   * Whether the morph weights uniform buffer also holds the blend shape weights of the previous frame (for the
   * motion vectors of temporal anti-aliasing). See `BlendShapeComponent._getMorphWeightsVec4Count`.
   *
   * @internal
   */
  get _isPreviousMorphWeightsEnabled() {
    return this.XB;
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
    this.XB = true;
  }
  get logger() {
    return this.RB;
  }
  /**
   * Gets the shader program cache for this engine instance.
   * This cache maps shader text to compiled shader program UIDs.
   * Each engine has its own cache to prevent cross-contamination between WebGL contexts.
   * @internal
   */
  get shaderProgramCache() {
    return this.cC;
  }
};
/**
 * Whether `Engine.init` loads the XR support when `EngineInitDescription.xr` is omitted.
 * The default `Rn` namespace export sets it to true for compatibility.
 * @internal
 */
_Engine._loadXRByDefault = false;
_Engine.YB = /* @__PURE__ */ new Map();
_Engine.ZB = 0;
_Engine.bC = "The XR support is not enabled. Initialize the engine with Engine.init({ xr: true }) or call await engine.enableXR() first. The default Rn namespace export enables it automatically.";
var Engine = _Engine;
export {
  Engine
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBCeXRlLCBJbmRleCwgT2JqZWN0VUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgVkVSU0lPTiB9IGZyb20gJy4uLy4uL3ZlcnNpb24nO1xuaW1wb3J0IHR5cGUgeyBSbldlYkdMIH0gZnJvbSAnLi4vLi4vd2ViZ2wvbWFpbic7XG5pbXBvcnQgdHlwZSB7IFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vd2ViZ2wvcmVzb3VyY2VzL1dlYkdMUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB7IF9jbGVhbnVwV2ViR0xTdGF0ZXNDYWNoZUZvckVuZ2luZSB9IGZyb20gJy4uLy4uL3dlYmdsL3N0cmF0ZWd5L1dlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVEZXZpY2VXcmFwcGVyIH0gZnJvbSAnLi4vLi4vd2ViZ3B1L2NvbnRleHQvV2ViR3B1RGV2aWNlV3JhcHBlcic7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR3B1IH0gZnJvbSAnLi4vLi4vd2ViZ3B1L21haW4nO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi8uLi93ZWJncHUvcmVzb3VyY2VzL1dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IFJuWFIgfSBmcm9tICcuLi8uLi94ci9tYWluJztcbmltcG9ydCB0eXBlIHsgV2ViQVJTeXN0ZW0gfSBmcm9tICcuLi8uLi94ci9XZWJBUlN5c3RlbSc7XG5pbXBvcnQgdHlwZSB7IFdlYlhSU3lzdGVtIH0gZnJvbSAnLi4vLi4veHIvV2ViWFJTeXN0ZW0nO1xuaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IGNyZWF0ZUNhbWVyYUVudGl0eSB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL2NyZWF0ZUNhbWVyYUVudGl0eSc7XG5pbXBvcnQgeyBMaWdodENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hSZW5kZXJlckNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTWVzaFJlbmRlcmVyL01lc2hSZW5kZXJlckNvbXBvbmVudCc7XG5pbXBvcnQgeyBTY2VuZUdyYXBoQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgU2tlbGV0YWxDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL1NrZWxldGFsL1NrZWxldGFsQ29tcG9uZW50JztcbmltcG9ydCB7IFRyYW5zZm9ybUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvVHJhbnNmb3JtL1RyYW5zZm9ybUNvbXBvbmVudCc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBDb21wb25lbnRNZW1vcnlSZWdpc3RyeSB9IGZyb20gJy4uL2NvcmUvQ29tcG9uZW50TWVtb3J5UmVnaXN0cnknO1xuaW1wb3J0IHsgQ29tcG9uZW50UmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvQ29tcG9uZW50UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzIH0gZnJvbSAnLi4vY29yZS9Db21wb25lbnRSdW50aW1lSG9va3MnO1xuaW1wb3J0IHsgQ29uZmlnIH0gZnJvbSAnLi4vY29yZS9Db25maWcnO1xuaW1wb3J0IHsgRW50aXR5UmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvRW50aXR5UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBHbG9iYWxEYXRhUmVwb3NpdG9yeSB9IGZyb20gJy4uL2NvcmUvR2xvYmFsRGF0YVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgTWVtb3J5TWFuYWdlciB9IGZyb20gJy4uL2NvcmUvTWVtb3J5TWFuYWdlcic7XG5pbXBvcnQgeyBSbk9iamVjdCB9IGZyb20gJy4uL2NvcmUvUm5PYmplY3QnO1xuaW1wb3J0IHsgQ2FtZXJhVHlwZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0NhbWVyYVR5cGUnO1xuaW1wb3J0IHsgUHJvY2Vzc1N0YWdlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvUHJvY2Vzc1N0YWdlJztcbmltcG9ydCB7IFJlbmRlckJhY2tlbmQsIHR5cGUgUmVuZGVyQmFja2VuZEVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgeyBfY2xlYW51cEdpem1vc0ZvckVuZ2luZSB9IGZyb20gJy4uL2dpem1vcy9HaXptb1JlZ2lzdHJ5JztcbmltcG9ydCB0eXBlIHsgSVNjZW5lR3JhcGhFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgeyBfY2xlYW51cFJlbmRlclBhc3NIZWxwZXJGb3JFbmdpbmUgfSBmcm9tICcuLi9oZWxwZXJzL1JlbmRlclBhc3NIZWxwZXInO1xuaW1wb3J0IHsgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9BYnN0cmFjdE1hdGVyaWFsQ29udGVudCc7XG5pbXBvcnQgeyBEdW1teVRleHR1cmVzIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvRHVtbXlUZXh0dXJlcyc7XG5pbXBvcnQgeyBNYXRlcmlhbFJlcG9zaXRvcnkgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbFJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBTY2FsYXIgfSBmcm9tICcuLi9tYXRoL1NjYWxhcic7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IFRpbWUgfSBmcm9tICcuLi9taXNjL1RpbWUnO1xuaW1wb3J0IHsgX2dldFBoeXNpY3NCYWNrZW5kIH0gZnJvbSAnLi4vcGh5c2ljcy9QaHlzaWNzQmFja2VuZCc7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSwgdHlwZSBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBFbnZpcm9ubWVudFJlcG9zaXRvcnkgfSBmcm9tICcuLi9yZW5kZXJlci9FbnZpcm9ubWVudFJlcG9zaXRvcnknO1xuaW1wb3J0IHsgRXhwcmVzc2lvbiB9IGZyb20gJy4uL3JlbmRlcmVyL0V4cHJlc3Npb24nO1xuaW1wb3J0IHsgRnJhbWUgfSBmcm9tICcuLi9yZW5kZXJlci9GcmFtZSc7XG5pbXBvcnQgdHlwZSB7IEZyYW1lUmVuZGVyZXIgfSBmcm9tICcuLi9yZW5kZXJlci9GcmFtZVJlbmRlcmVyJztcbmltcG9ydCB0eXBlIHsgSUxpZ2h0Q2x1c3RlclN5c3RlbSB9IGZyb20gJy4uL3JlbmRlcmVyL2xpZ2h0Q2x1c3Rlci9MaWdodENsdXN0ZXJTeXN0ZW1TdHViJztcbmltcG9ydCB7IExpZ2h0Q2x1c3RlclN5c3RlbVN0dWIgfSBmcm9tICcuLi9yZW5kZXJlci9saWdodENsdXN0ZXIvTGlnaHRDbHVzdGVyU3lzdGVtU3R1Yic7XG5pbXBvcnQgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgeyBFbmdpbmVTdGF0ZSB9IGZyb20gJy4vRW5naW5lU3RhdGUnO1xuaW1wb3J0IHsgZGV0ZWN0R3B1SWRlbnRpdHksIGZpbmRDb21wdXRlRGVmb3JtYXRpb25Ccm9rZW5HcHUsIHR5cGUgR3B1SWRlbnRpdHkgfSBmcm9tICcuL0dwdURyaXZlcldvcmthcm91bmRzJztcbmltcG9ydCB7IE1vZHVsZU1hbmFnZXIgfSBmcm9tICcuL01vZHVsZU1hbmFnZXInO1xuXG4vKipcbiAqIFRoZSBhcmd1bWVudCB0eXBlIGZvciBFbmdpbmUuaW5pdCgpIG1ldGhvZC5cbiAqL1xuaW50ZXJmYWNlIEVuZ2luZUluaXREZXNjcmlwdGlvbiB7XG4gIGJhY2tlbmQ6IFJlbmRlckJhY2tlbmRFbnVtO1xuICBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50O1xuICB3ZWJnbE9wdGlvbj86IFdlYkdMQ29udGV4dEF0dHJpYnV0ZXM7XG4gIG5vdFRvRGlzcGxheVJuSW5mb0F0SW5pdD86IGJvb2xlYW47XG4gIGNvbmZpZz86IENvbmZpZztcbiAgLyoqXG4gICAqIExvYWRzIHRoZSBXZWJYUi9XZWJBUiBzdXBwb3J0IChgZW5naW5lLndlYlhSU3lzdGVtYCwgYGVuZ2luZS53ZWJBUlN5c3RlbWApIGR1cmluZyBpbml0aWFsaXphdGlvbi5cbiAgICogRGVmYXVsdHMgdG8gZmFsc2UgZm9yIG5hbWVkIGltcG9ydHMsIGFuZCB0byB0cnVlIHdoZW4gdGhlIGRlZmF1bHQgYFJuYCBuYW1lc3BhY2UgZXhwb3J0IGlzIHVzZWQuXG4gICAqIEl0IGNhbiBhbHNvIGJlIGVuYWJsZWQgbGF0ZXIgd2l0aCBgYXdhaXQgZW5naW5lLmVuYWJsZVhSKClgLlxuICAgKi9cbiAgeHI/OiBib29sZWFuO1xuICAvKipcbiAgICogR2l2ZXMgdGhlIGNhbnZhcyBhIHN0ZW5jaWwgYnVmZmVyLCB3aGljaCB0aGUgbWF0ZXJpYWxzJyBgcmVuZGVyU3RhdGUuc3RlbmNpbGAgdXNlcy4gRGVmYXVsdHMgdG8gZmFsc2UuIE9uIFdlYkdQVVxuICAgKiB0aGUgY2FudmFzIGRlcHRoIGJ1ZmZlciBiZWNvbWVzIGAnZGVwdGgzMmZsb2F0LXN0ZW5jaWw4J2AgKG9yIGAnZGVwdGgyNHBsdXMtc3RlbmNpbDgnYCB3aGVyZSB0aGUgYWRhcHRlciBsYWNrcyB0aGVcbiAgICogYGRlcHRoMzJmbG9hdC1zdGVuY2lsOGAgZmVhdHVyZSk7IG9uIFdlYkdMMiB0aGUgY29udGV4dCBpcyBjcmVhdGVkIHdpdGggYHN0ZW5jaWw6IHRydWVgLiBGcmFtZWJ1ZmZlcnMgZ2V0IGEgc3RlbmNpbFxuICAgKiBidWZmZXIgd2l0aCBhIGRlcHRoLXN0ZW5jaWwgYXR0YWNobWVudCAoYFRleHR1cmVGb3JtYXQuRGVwdGgyNFN0ZW5jaWw4YCAvIGBEZXB0aDMyRlN0ZW5jaWw4YCkgaW5zdGVhZCwgd2hhdGV2ZXJcbiAgICogdGhpcyBvcHRpb24gaXM7IG9uIFdlYkdQVSwgYERlcHRoMzJGU3RlbmNpbDhgIG5lZWRzIGFuIGFkYXB0ZXIgd2l0aCB0aGUgYGRlcHRoMzJmbG9hdC1zdGVuY2lsOGAgZmVhdHVyZSAocmVxdWVzdGVkXG4gICAqIHdoZW5ldmVyIHRoZSBhZGFwdGVyIGhhcyBpdCksIHdoaWxlIGBEZXB0aDI0U3RlbmNpbDhgIHdvcmtzIG9uIGV2ZXJ5IGFkYXB0ZXIuXG4gICAqL1xuICBzdGVuY2lsPzogYm9vbGVhbjtcbn1cblxuLyoqXG4gKiBUaGUgZW5naW5lIGNsYXNzIGlzIHRoZSBlbnRyeSBwb2ludCBvZiB0aGUgUmhvZG9uaXRlIGxpYnJhcnkuXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYFxuICogY29uc3QgZW5naW5lID0gYXdhaXQgUm4uRW5naW5lLmluaXQoe1xuICogICBiYWNrZW5kOiBSbi5SZW5kZXJCYWNrZW5kLldlYkdMMixcbiAqICAgY2FudmFzOiBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnd29ybGQnKSBhcyBIVE1MQ2FudmFzRWxlbWVudCxcbiAqIH0pO1xuICpcbiAqIC4uLiAoY3JlYXRlIHNvbWV0aGluZykgLi4uXG4gKlxuICogZW5naW5lLnN0YXJ0UmVuZGVyTG9vcCgodGltZSwgX215QXJnMSwgX215QXJnMikgPT4ge1xuICogICBlbmdpbmUucHJvY2VzcyhbZXhwcmVzc2lvbl0pO1xuICogfSwgbXlBcmcxLCBteUFyZzIpO1xuICogYGBgXG4gKi9cbmV4cG9ydCBjbGFzcyBFbmdpbmUgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgX19leHByZXNzaW9uRm9yUHJvY2Vzc0F1dG8/OiBFeHByZXNzaW9uO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvPzogUmVuZGVyUGFzcztcbiAgcHJpdmF0ZSBfX3JlbmRlckJhY2tlbmQ6IFJlbmRlckJhY2tlbmRFbnVtID0gUmVuZGVyQmFja2VuZC5Ob25lO1xuICBwcml2YXRlIF9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk6IElDR0FQSVJlc291cmNlUmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX3dlYmdsUmVzb3VyY2VSZXBvc2l0b3J5PzogV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk/OiBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX19lbmdpbmVTdGF0ZSA9IG5ldyBFbmdpbmVTdGF0ZSgpO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc1RpY2tDb3VudCA9IDA7XG4gIHByaXZhdGUgX19hbmltYXRpb25GcmFtZUlkID0gLTE7XG4gIC8qKiBUaGUgb2JqZWN0IChXaW5kb3cgb3IgWFJTZXNzaW9uKSB0aGF0IG93bnMgdGhlIGN1cnJlbnQgYW5pbWF0aW9uIGZyYW1lIGNhbGxiYWNrLiAqL1xuICBwcml2YXRlIF9fYW5pbWF0aW9uRnJhbWVPYmplY3Q/OiBXaW5kb3cgfCBYUlNlc3Npb247XG5cbiAgcHJpdmF0ZSBfX3JlbmRlckxvb3BGdW5jPzogKHRpbWU6IG51bWJlciwgLi4uYXJnczogYW55W10pID0+IHZvaWQ7XG4gIHByaXZhdGUgX19hcmdzOiB1bmtub3duW10gPSBbXTtcbiAgcHJpdmF0ZSBfX3dlYlhSU3lzdGVtPzogV2ViWFJTeXN0ZW07XG4gIHByaXZhdGUgX193ZWJBUlN5c3RlbT86IFdlYkFSU3lzdGVtO1xuICAvKipcbiAgICogV2hldGhlciBgRW5naW5lLmluaXRgIGxvYWRzIHRoZSBYUiBzdXBwb3J0IHdoZW4gYEVuZ2luZUluaXREZXNjcmlwdGlvbi54cmAgaXMgb21pdHRlZC5cbiAgICogVGhlIGRlZmF1bHQgYFJuYCBuYW1lc3BhY2UgZXhwb3J0IHNldHMgaXQgdG8gdHJ1ZSBmb3IgY29tcGF0aWJpbGl0eS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2xvYWRYUkJ5RGVmYXVsdCA9IGZhbHNlO1xuICBwcml2YXRlIF9fZW50aXR5UmVwb3NpdG9yeTogRW50aXR5UmVwb3NpdG9yeTtcbiAgcHJpdmF0ZSBfX2NvbXBvbmVudFJlcG9zaXRvcnk6IENvbXBvbmVudFJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX19jb21wb25lbnRNZW1vcnlSZWdpc3RyeTogQ29tcG9uZW50TWVtb3J5UmVnaXN0cnk7XG4gIHByaXZhdGUgX19tZW1vcnlNYW5hZ2VyPzogTWVtb3J5TWFuYWdlcjtcbiAgcHJpdmF0ZSBfX21hdGVyaWFsUmVwb3NpdG9yeTogTWF0ZXJpYWxSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fZ2xvYmFsRGF0YVJlcG9zaXRvcnk6IEdsb2JhbERhdGFSZXBvc2l0b3J5O1xuICBwcml2YXRlIF9fZW52aXJvbm1lbnRSZXBvc2l0b3J5OiBFbnZpcm9ubWVudFJlcG9zaXRvcnk7XG4gIHByaXZhdGUgX19saWdodENsdXN0ZXJTeXN0ZW06IElMaWdodENsdXN0ZXJTeXN0ZW0gPSBuZXcgTGlnaHRDbHVzdGVyU3lzdGVtU3R1YigpO1xuICBwcml2YXRlIF9fbGlnaHRDbHVzdGVyU3lzdGVtUHJvbWlzZT86IFByb21pc2U8dm9pZD47XG4gIHByaXZhdGUgX19pc0xpZ2h0Q2x1c3RlclN5c3RlbUxvYWRlZCA9IGZhbHNlO1xuICBwcml2YXRlIF9faXNEZXN0cm95ZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2NvbmZpZzogQ29uZmlnO1xuICBwcml2YXRlIF9fbG9nZ2VyOiBMb2dnZXI7XG4gIHByaXZhdGUgX19kdW1teVRleHR1cmVzPzogRHVtbXlUZXh0dXJlcztcbiAgcHJpdmF0ZSBfX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RQcmltaXRpdmVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19ncHVJbnN0YW5jZURhdGFWZXJzaW9uID0gMDtcbiAgcHJpdmF0ZSBfX2lzUHJldmlvdXNNb3JwaFdlaWdodHNFbmFibGVkID0gZmFsc2U7XG4gIC8qKiBTaGFkZXIgcHJvZ3JhbSBjYWNoZSBtYXAgZm9yIHRoaXMgZW5naW5lIGluc3RhbmNlLiBNYXBzIHNoYWRlciB0ZXh0IHRvIHByb2dyYW0gVUlEcy4gKi9cbiAgcHJpdmF0ZSBfX3NoYWRlclByb2dyYW1DYWNoZTogTWFwPHN0cmluZywgbnVtYmVyPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX2dwdVRpbWVyRW5hYmxlZCA9IGZhbHNlO1xuICAvKiogUnVucyB0aGUgUmVuZGVyIHN0YWdlOyB1bmRlZmluZWQgZm9yIFJlbmRlckJhY2tlbmQuTm9uZS4gKi9cbiAgcHJpdmF0ZSBfX2ZyYW1lUmVuZGVyZXI/OiBGcmFtZVJlbmRlcmVyO1xuICBwcml2YXRlIHN0YXRpYyBfX2VuZ2luZXM6IE1hcDxPYmplY3RVSUQsIEVuZ2luZT4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fZW5naW5lQ291bnQgPSAwO1xuICBwcml2YXRlIF9fZW5naW5lVWlkOiBJbmRleCA9IC0xO1xuXG4gIHByaXZhdGUgY29uc3RydWN0b3IoXG4gICAgcmVuZGVyQmFja2VuZDogUmVuZGVyQmFja2VuZEVudW0sXG4gICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk6IElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSxcbiAgICBtYXhHUFVEYXRhU3RvcmFnZVNpemU6IEJ5dGUsXG4gICAgY29uZmlnPzogQ29uZmlnLFxuICAgIHJuWFJNb2R1bGU/OiBSblhSXG4gICkge1xuICAgIHN1cGVyKCk7XG4gICAgdGhpcy5fX2NvbmZpZyA9IGNvbmZpZyA/PyBuZXcgQ29uZmlnKCk7XG4gICAgdGhpcy5fX2xvZ2dlciA9IG5ldyBMb2dnZXIoKTtcbiAgICB0aGlzLl9fbG9nZ2VyLmxvZ0xldmVsID0gdGhpcy5fX2NvbmZpZy5sb2dMZXZlbDtcbiAgICB0aGlzLl9fZW5naW5lVWlkID0gRW5naW5lLl9fZW5naW5lQ291bnQ7XG4gICAgdGhpcy5fX3JlbmRlckJhY2tlbmQgPSByZW5kZXJCYWNrZW5kO1xuICAgIHRoaXMuX19jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIHRoaXMuX19jb21wb25lbnRNZW1vcnlSZWdpc3RyeSA9IG5ldyBDb21wb25lbnRNZW1vcnlSZWdpc3RyeSgpO1xuICAgIHRoaXMuX19jb21wb25lbnRSZXBvc2l0b3J5ID0gbmV3IENvbXBvbmVudFJlcG9zaXRvcnkodGhpcyk7XG4gICAgdGhpcy5fX2VudGl0eVJlcG9zaXRvcnkgPSBuZXcgRW50aXR5UmVwb3NpdG9yeSh0aGlzKTtcbiAgICB0aGlzLl9fbWF0ZXJpYWxSZXBvc2l0b3J5ID0gbmV3IE1hdGVyaWFsUmVwb3NpdG9yeSgpO1xuICAgIHRoaXMuX19tZW1vcnlNYW5hZ2VyID0gTWVtb3J5TWFuYWdlci5jcmVhdGVJbnN0YW5jZUlmTm90Q3JlYXRlZCh0aGlzLCBtYXhHUFVEYXRhU3RvcmFnZVNpemUpO1xuICAgIC8vIFRoZSBYUiBzeXN0ZW1zIGNyZWF0ZSB0aGVpciB2aWV3ZXIgYW5kIGNhbWVyYSBlbnRpdGllcywgc28gdGhleSBhcmUgaW5pdGlhbGl6ZWQgYXQgdGhlIHNhbWUgcG9pbnQgYXNcbiAgICAvLyBiZWZvcmUgdGhlIFhSIHN1cHBvcnQgYmVjYW1lIG9wdGlvbmFsOyBlbnRpdHkgYW5kIGNvbXBvbmVudCBJRHMgc3RheSB1bmNoYW5nZWQgd2hlbiBpdCBpcyBlbmFibGVkLlxuICAgIGlmIChyblhSTW9kdWxlICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19pbml0WFJTeXN0ZW1zKHJuWFJNb2R1bGUpO1xuICAgIH1cbiAgICB0aGlzLl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnkgPSBHbG9iYWxEYXRhUmVwb3NpdG9yeS5pbml0KHRoaXMpO1xuICAgIHRoaXMuX19lbnZpcm9ubWVudFJlcG9zaXRvcnkgPSBuZXcgRW52aXJvbm1lbnRSZXBvc2l0b3J5KHRoaXMpO1xuICAgIEVuZ2luZS5fX2VuZ2luZUNvdW50Kys7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGVuZ2luZVVpZCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2VuZ2luZVVpZDtcbiAgfVxuXG4gIHB1YmxpYyBzdGF0aWMgZ2V0RW5naW5lKG9iamVjdFVpZDogT2JqZWN0VUlEKSB7XG4gICAgY29uc3QgZW5naW5lID0gRW5naW5lLl9fZW5naW5lcy5nZXQob2JqZWN0VWlkKTtcbiAgICBpZiAoSXMubm90LmV4aXN0KGVuZ2luZSkpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiBlbmdpbmU7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgdGhlIGVuZ2luZSBhbmQgcmVsZWFzZXMgYWxsIGFzc29jaWF0ZWQgcmVzb3VyY2VzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyBhIGNvbXByZWhlbnNpdmUgY2xlYW51cCBvZiBhbGwgZW5naW5lIHJlc291cmNlcyBpbmNsdWRpbmc6XG4gICAqIC0gU3RvcHBpbmcgdGhlIHJlbmRlciBsb29wXG4gICAqIC0gSW52YWxpZGF0aW5nIGFsbCBzaGFkZXIgY2FjaGVzIGluIG1hdGVyaWFsc1xuICAgKiAtIERlbGV0aW5nIGFsbCBlbnRpdGllcyBhbmQgdGhlaXIgY29tcG9uZW50c1xuICAgKiAtIERlc3Ryb3lpbmcgYWxsIHRleHR1cmVzIChpbmNsdWRpbmcgZHVtbXkgdGV4dHVyZXMpXG4gICAqIC0gQ2xlYXJpbmcgbWF0ZXJpYWwgcmVwb3NpdG9yeSBkYXRhXG4gICAqIC0gUmVsZWFzaW5nIEdQVSByZXNvdXJjZXMgKFdlYkdML1dlYkdQVSlcbiAgICogLSBDbGVhcmluZyBtZW1vcnkgbWFuYWdlciBidWZmZXJzXG4gICAqXG4gICAqIEFmdGVyIGNhbGxpbmcgdGhpcyBtZXRob2QsIHRoZSBlbmdpbmUgaW5zdGFuY2Ugc2hvdWxkIG5vdCBiZSB1c2VkLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IGVuZ2luZSA9IGF3YWl0IFJuLkVuZ2luZS5pbml0KHsgLi4uIH0pO1xuICAgKiAvLyAuLi4gdXNlIHRoZSBlbmdpbmUgLi4uXG4gICAqIGVuZ2luZS5kZXN0cm95KCk7IC8vIENsZWFuIHVwIGFsbCByZXNvdXJjZXNcbiAgICogYGBgXG4gICAqL1xuICBwdWJsaWMgZGVzdHJveSgpOiB2b2lkIHtcbiAgICB0aGlzLnN0b3BSZW5kZXJMb29wKCk7XG4gICAgdGhpcy5fX3JlbmRlckxvb3BGdW5jID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19hcmdzID0gW107XG4gICAgdGhpcy5fX2Rlc3Ryb3lSZXNvdXJjZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdGhhdCBwZXJmb3JtcyB0aGUgYWN0dWFsIHJlc291cmNlIGNsZWFudXAuXG4gICAqIENhbGxlZCBhZnRlciB0aGUgcmVuZGVyIGxvb3AgaGFzIGZ1bGx5IHN0b3BwZWQuXG4gICAqL1xuICBwcml2YXRlIF9fZGVzdHJveVJlc291cmNlcygpOiB2b2lkIHtcbiAgICB0aGlzLl9faXNEZXN0cm95ZWQgPSB0cnVlO1xuXG4gICAgLy8gSW52YWxpZGF0ZSBhbGwgc2hhZGVyIGNhY2hlcyBpbiBtYXRlcmlhbHMgYmVmb3JlIGRlbGV0aW5nIGVudGl0aWVzXG4gICAgLy8gVGhpcyBlbnN1cmVzIHNoYWRlcnMgd2lsbCBiZSByZWNvbXBpbGVkIHdpdGggbmV3IFdlYkdMIHJlc291cmNlcyBvbiBuZXh0IGVuZ2luZSBpbml0XG4gICAgdGhpcy5fX21hdGVyaWFsUmVwb3NpdG9yeS5fbWFrZVNoYWRlckludmFsaWRhdGVUb0FsbE1hdGVyaWFscygpO1xuXG4gICAgLy8gRGVsZXRlIGFsbCBlbnRpdGllcyAodGhpcyBhbHNvIGNsZWFucyB1cCBhbGwgY29tcG9uZW50cylcbiAgICBjb25zdCBlbnRpdGllcyA9IHRoaXMuX19lbnRpdHlSZXBvc2l0b3J5Ll9nZXRFbnRpdGllcygpO1xuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIGVudGl0aWVzKSB7XG4gICAgICB0aGlzLl9fZW50aXR5UmVwb3NpdG9yeS5kZWxldGVFbnRpdHkoZW50aXR5LmVudGl0eVVJRCk7XG4gICAgfVxuXG4gICAgLy8gRGVzdHJveSBkdW1teSB0ZXh0dXJlc1xuICAgIGlmIChJcy5leGlzdCh0aGlzLl9fZHVtbXlUZXh0dXJlcykpIHtcbiAgICAgIHRoaXMuX19kdW1teVRleHR1cmVzLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuX19kdW1teVRleHR1cmVzID0gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIC8vIENsZWFyIFdlYkdQVSBjYWNoZSBhbmQgdW5jb25maWd1cmUgY29udGV4dCBpZiB1c2luZyBXZWJHUFVcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSkpIHtcbiAgICAgIHRoaXMuX193ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuY2xlYXJDYWNoZSgpO1xuICAgICAgLy8gVW5jb25maWd1cmUgdGhlIFdlYkdQVSBjYW52YXMgY29udGV4dCB0byBhbGxvdyBpdCB0byBiZSByZWNvbmZpZ3VyZWQgb24gbmV4dCBpbml0XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBkZXZpY2VXcmFwcGVyID0gdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHcHVEZXZpY2VXcmFwcGVyKCk7XG4gICAgICAgIGlmIChkZXZpY2VXcmFwcGVyKSB7XG4gICAgICAgICAgZGV2aWNlV3JhcHBlci5jb250ZXh0LnVuY29uZmlndXJlKCk7XG4gICAgICAgIH1cbiAgICAgIH0gY2F0Y2ggKF9lKSB7XG4gICAgICAgIC8vIElnbm9yZSBlcnJvcnMgaWYgZGV2aWNlIHdyYXBwZXIgaXMgbm90IGF2YWlsYWJsZVxuICAgICAgfVxuICAgIH1cblxuICAgIC8vIERlc3Ryb3kgbWVtb3J5IG1hbmFnZXIgYW5kIHJlbGVhc2UgYWxsb2NhdGVkIGJ1ZmZlcnNcbiAgICBpZiAoSXMuZXhpc3QodGhpcy5fX21lbW9yeU1hbmFnZXIpKSB7XG4gICAgICB0aGlzLl9fbWVtb3J5TWFuYWdlci5kZXN0cm95KCk7XG4gICAgICB0aGlzLl9fbWVtb3J5TWFuYWdlciA9IHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICAvLyBPcHRpb25hbCBjb21wb25lbnQgbW9kdWxlcyBjbGVhbiB1cCB0aGVpciBvd24gRW5naW5lLWtleWVkIHN0YXRlLlxuICAgIHRoaXMuX19jbGVhbnVwQ29tcG9uZW50UnVudGltZUhvb2tzKCk7XG5cbiAgICAvLyBDbGVhbiB1cCBzdGF0aWMgcmVzb3VyY2VzIGluIGNvbXBvbmVudHMgdGhhdCB1c2UgRW5naW5lLWtleWVkIG1hcHNcbiAgICBUcmFuc2Zvcm1Db21wb25lbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG4gICAgU2NlbmVHcmFwaENvbXBvbmVudC5fY2xlYW51cEZvckVuZ2luZSh0aGlzKTtcbiAgICBDYW1lcmFDb21wb25lbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG4gICAgTGlnaHRDb21wb25lbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuICAgIF9nZXRQaHlzaWNzQmFja2VuZCgpPy5jbGVhbnVwRm9yRW5naW5lKHRoaXMpO1xuXG4gICAgLy8gQ2xlYW4gdXAgZ2l6bW8gcmVzb3VyY2VzIHRoYXQgYXJlIG1hbmFnZWQgcGVyLUVuZ2luZVxuICAgIF9jbGVhbnVwR2l6bW9zRm9yRW5naW5lKHRoaXMpO1xuXG4gICAgLy8gQ2xlYW4gdXAgbWF0ZXJpYWwgY29udGVudCBjYWNoZXMgZm9yIHRoaXMgZW5naW5lXG4gICAgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX2NsZWFudXBGb3JFbmdpbmUodGhpcyk7XG5cbiAgICAvLyBDbGVhbiB1cCBSZW5kZXJQYXNzSGVscGVyIHNhbXBsZXIgY2FjaGUgZm9yIHRoaXMgZW5naW5lXG4gICAgX2NsZWFudXBSZW5kZXJQYXNzSGVscGVyRm9yRW5naW5lKHRoaXMpO1xuXG4gICAgLy8gQ2xlYW4gdXAgV2ViR0wgc3RhdGUgY2FjaGUgZm9yIHRoaXMgZW5naW5lIChibGVuZCBtb2RlcywgY3VsbCBmYWNlLCBldGMuKVxuICAgIF9jbGVhbnVwV2ViR0xTdGF0ZXNDYWNoZUZvckVuZ2luZSh0aGlzKTtcblxuICAgIHRoaXMuX19mcmFtZVJlbmRlcmVyPy5kZXN0cm95KCk7XG5cbiAgICAvLyBDbGVhciBjb21wb25lbnQgbWVtb3J5IHJlZ2lzdHJ5XG4gICAgdGhpcy5fX2NvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5LmRlc3Ryb3koKTtcblxuICAgIC8vIENsZWFyIGV4cHJlc3Npb25zIGFuZCByZW5kZXIgcGFzc2VzIHVzZWQgZm9yIHByb2Nlc3NBdXRvXG4gICAgdGhpcy5fX2V4cHJlc3Npb25Gb3JQcm9jZXNzQXV0byA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0ZvclByb2Nlc3NBdXRvID0gdW5kZWZpbmVkO1xuXG4gICAgLy8gUmVzZXQgaW50ZXJuYWwgc3RhdGVcbiAgICB0aGlzLl9fcmVuZGVyUGFzc1RpY2tDb3VudCA9IDA7XG4gICAgdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgICB0aGlzLl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICAgIHRoaXMuX19sYXN0UHJpbWl0aXZlQ291bnQgPSAtMTtcblxuICAgIC8vIFJlbW92ZSBmcm9tIHN0YXRpYyBlbmdpbmVzIG1hcCBhbmQgdW5yZWdpc3RlclxuICAgIEVuZ2luZS5fX2VuZ2luZXMuZGVsZXRlKHRoaXMub2JqZWN0VUlEKTtcbiAgICB0aGlzLnVucmVnaXN0ZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdGFydHMgYSByZW5kZXIgbG9vcC5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgXG4gICAqIGVuZ2luZS5zdGFydFJlbmRlckxvb3AoKHRpbWUsIF9teUFyZzEsIF9teUFyZzIpID0+IHtcbiAgICogICBlbmdpbmUucHJvY2VzcyhbZXhwcmVzc2lvbl0pO1xuICAgKiB9LCBteUFyZzEsIG15QXJnMik7XG4gICAqIGBgYFxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyTG9vcEZ1bmMgLSBmdW5jdGlvbiB0byBiZSBjYWxsZWQgaW4gZWFjaCBmcmFtZVxuICAgKiBAcGFyYW0gYXJncyAtIGFyZ3VtZW50cyB5b3Ugd2FudCB0byBiZSBwYXNzZWQgdG8gcmVuZGVyTG9vcEZ1bmNcbiAgICovXG4gIHB1YmxpYyBzdGFydFJlbmRlckxvb3AocmVuZGVyTG9vcEZ1bmM6ICh0aW1lOiBudW1iZXIsIC4uLmFyZ3M6IGFueVtdKSA9PiB2b2lkLCAuLi5hcmdzOiBhbnlbXSkge1xuICAgIHRoaXMuX19yZW5kZXJMb29wRnVuYyA9IHJlbmRlckxvb3BGdW5jO1xuICAgIHRoaXMuX19hcmdzID0gYXJncztcblxuICAgIC8vIENhbmNlbCBhIHN0aWxsIHBlbmRpbmcgZnJhbWUgZmlyc3Qgc28gdGhhdCBjYWxsaW5nIHN0YXJ0UmVuZGVyTG9vcCB0d2ljZVxuICAgIC8vIG5ldmVyIGxlYXZlcyB0d28gbG9vcHMgcnVubmluZyBpbiBwYXJhbGxlbC5cbiAgICBpZiAodGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQgIT09IC0xKSB7XG4gICAgICB0aGlzLnN0b3BSZW5kZXJMb29wKCk7XG4gICAgfVxuXG4gICAgY29uc3QgYW5pbWF0aW9uRnJhbWVPYmplY3QgPSB0aGlzLl9fZ2V0QW5pbWF0aW9uRnJhbWVPYmplY3QoKTtcbiAgICB0aGlzLl9fYW5pbWF0aW9uRnJhbWVPYmplY3QgPSBhbmltYXRpb25GcmFtZU9iamVjdDtcblxuICAgIC8vIENhY2hlIGV2ZXJ5dGhpbmcgdGhlIGhvdCBwYXRoIG5lZWRzIGluIGxvY2FsIHZhcmlhYmxlcy4gUmVzb2x2aW5nIHRoZVxuICAgIC8vIGBXaW5kb3cgfCBYUlNlc3Npb25gIHVuaW9uIGFuZCB0aGUgY2xhc3MgZmllbGRzIG9uIGV2ZXJ5IGZyYW1lIGNvc3RzIG1vcmVcbiAgICAvLyB0aGFuIHRoZSBsb29wIGJvZHkgaXRzZWxmLlxuICAgIGNvbnN0IHJlcXVlc3RBbmltYXRpb25GcmFtZSA9IGFuaW1hdGlvbkZyYW1lT2JqZWN0LnJlcXVlc3RBbmltYXRpb25GcmFtZS5iaW5kKGFuaW1hdGlvbkZyYW1lT2JqZWN0KTtcbiAgICBjb25zdCB3ZWJYUlN5c3RlbSA9IHRoaXMuX193ZWJYUlN5c3RlbTtcbiAgICBjb25zdCB3ZWJBUlN5c3RlbSA9IHRoaXMuX193ZWJBUlN5c3RlbTtcblxuICAgIC8vIFRoZSBleHRyYSBhcmd1bWVudHMgYXJlIGltbXV0YWJsZSBmb3IgdGhlIGxpZmV0aW1lIG9mIHRoZSBsb29wLCBzbyB0aGV5XG4gICAgLy8gYXJlIGNvcGllZCBvbmNlLiBTbG90IDAgaXMgcmVzZXJ2ZWQgZm9yIHRoZSBjdXJyZW50IHRpbWUgYW5kIG92ZXJ3cml0dGVuXG4gICAgLy8gaW4gcGxhY2UsIHdoaWNoIGtlZXBzIHRoZSBwZXItZnJhbWUgcGF0aCBmcmVlIG9mIGFycmF5IGFsbG9jYXRpb25zIGFuZFxuICAgIC8vIHNwcmVhZC9hcHBseSBvdmVyaGVhZCBpbiB0aGUgY29tbW9uIChubyBleHRyYSBhcmdzKSBjYXNlLlxuICAgIGNvbnN0IGhhc0V4dHJhQXJncyA9IGFyZ3MubGVuZ3RoID4gMDtcbiAgICBjb25zdCBjYWxsQXJnczogYW55W10gPSBoYXNFeHRyYUFyZ3MgPyBbMCwgLi4uYXJnc10gOiBbXTtcblxuICAgIGNvbnN0IGludm9rZVJlbmRlckxvb3BGdW5jID0gaGFzRXh0cmFBcmdzXG4gICAgICA/ICh0aW1lOiBudW1iZXIpID0+IHtcbiAgICAgICAgICBjYWxsQXJnc1swXSA9IHRpbWU7XG4gICAgICAgICAgcmVuZGVyTG9vcEZ1bmMuYXBwbHkocmVuZGVyTG9vcEZ1bmMsIGNhbGxBcmdzIGFzIFtudW1iZXIsIC4uLmFueVtdXSk7XG4gICAgICAgIH1cbiAgICAgIDogKHRpbWU6IG51bWJlcikgPT4ge1xuICAgICAgICAgIHJlbmRlckxvb3BGdW5jLmNhbGwocmVuZGVyTG9vcEZ1bmMsIHRpbWUpO1xuICAgICAgICB9O1xuXG4gICAgY29uc3QgX19yZW5kZXJMb29wRnVuYyA9ICgoX3RpbWU6IG51bWJlciwgeHJGcmFtZTogWFJGcmFtZSkgPT4ge1xuICAgICAgaWYgKHdlYlhSU3lzdGVtPy5pc1JlYWR5Rm9yV2ViWFIpIHtcbiAgICAgICAgd2ViWFJTeXN0ZW0uX3ByZVJlbmRlcihfdGltZSwgeHJGcmFtZSk7XG4gICAgICAgIGludm9rZVJlbmRlckxvb3BGdW5jKF90aW1lKTtcbiAgICAgICAgd2ViWFJTeXN0ZW0uX3Bvc3RSZW5kZXIoKTtcbiAgICAgIH0gZWxzZSBpZiAod2ViQVJTeXN0ZW0/LmlzUmVhZHlGb3JXZWJBUikge1xuICAgICAgICB3ZWJBUlN5c3RlbS5fcHJlUmVuZGVyKF90aW1lLCB4ckZyYW1lKTtcbiAgICAgICAgaW52b2tlUmVuZGVyTG9vcEZ1bmMoX3RpbWUpO1xuICAgICAgICB3ZWJBUlN5c3RlbS5fcG9zdFJlbmRlcigpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgaW52b2tlUmVuZGVyTG9vcEZ1bmMoX3RpbWUpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoX19yZW5kZXJMb29wRnVuYyk7XG4gICAgfSkgYXMgRnJhbWVSZXF1ZXN0Q2FsbGJhY2s7XG5cbiAgICB0aGlzLl9fYW5pbWF0aW9uRnJhbWVJZCA9IHJlcXVlc3RBbmltYXRpb25GcmFtZShfX3JlbmRlckxvb3BGdW5jKTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRBbmltYXRpb25GcmFtZU9iamVjdCgpOiBXaW5kb3cgfCBYUlNlc3Npb24ge1xuICAgIGxldCBhbmltYXRpb25GcmFtZU9iamVjdDogV2luZG93IHwgWFJTZXNzaW9uIHwgdW5kZWZpbmVkID0gd2luZG93O1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICAgIGNvbnN0IHdlYkFSU3lzdGVtID0gdGhpcy5fX3dlYkFSU3lzdGVtO1xuICAgIGlmICh3ZWJYUlN5c3RlbT8ucmVxdWVzdGVkVG9FbnRlcldlYlhSKSB7XG4gICAgICBhbmltYXRpb25GcmFtZU9iamVjdCA9IHdlYlhSU3lzdGVtLnhyU2Vzc2lvbjtcbiAgICB9IGVsc2UgaWYgKHdlYkFSU3lzdGVtPy5yZXF1ZXN0ZWRUb0VudGVyV2ViQVIpIHtcbiAgICAgIGFuaW1hdGlvbkZyYW1lT2JqZWN0ID0gd2ViQVJTeXN0ZW0uYXJTZXNzaW9uO1xuICAgIH1cbiAgICBpZiAoSXMubm90LmV4aXN0KGFuaW1hdGlvbkZyYW1lT2JqZWN0KSkge1xuICAgICAgcmV0dXJuIHdpbmRvdztcbiAgICB9XG4gICAgcmV0dXJuIGFuaW1hdGlvbkZyYW1lT2JqZWN0O1xuICB9XG5cbiAgLyoqXG4gICAqIFN0b3BzIGEgZXhpc3RpbmcgcmVuZGVyIGxvb3AuXG4gICAqL1xuICBwdWJsaWMgc3RvcFJlbmRlckxvb3AoKSB7XG4gICAgLy8gQ2FuY2VsIG9uIHRoZSBzYW1lIG9iamVjdCB0aGF0IHdhcyB1c2VkIHRvIHJlcXVlc3QgdGhlIGZyYW1lLiBBc2tpbmdcbiAgICAvLyBfX2dldEFuaW1hdGlvbkZyYW1lT2JqZWN0KCkgYWdhaW4gY291bGQgcmV0dXJuIGEgZGlmZmVyZW50IG9iamVjdCAoZS5nLlxuICAgIC8vIHdoZW4gYW4gWFIgc2Vzc2lvbiBoYXMganVzdCBlbmRlZCkgYW5kIHRoZSBvbGQgbG9vcCB3b3VsZCBrZWVwIHJ1bm5pbmcuXG4gICAgY29uc3QgYW5pbWF0aW9uRnJhbWVPYmplY3QgPSB0aGlzLl9fYW5pbWF0aW9uRnJhbWVPYmplY3QgPz8gdGhpcy5fX2dldEFuaW1hdGlvbkZyYW1lT2JqZWN0KCk7XG4gICAgaWYgKHRoaXMuX19hbmltYXRpb25GcmFtZUlkICE9PSAtMSkge1xuICAgICAgYW5pbWF0aW9uRnJhbWVPYmplY3QuY2FuY2VsQW5pbWF0aW9uRnJhbWUodGhpcy5fX2FuaW1hdGlvbkZyYW1lSWQpO1xuICAgIH1cbiAgICB0aGlzLl9fYW5pbWF0aW9uRnJhbWVJZCA9IC0xO1xuICAgIHRoaXMuX19hbmltYXRpb25GcmFtZU9iamVjdCA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXN0YXJ0IGEgcmVuZGVyIGxvb3AuXG4gICAqL1xuICBwdWJsaWMgcmVzdGFydFJlbmRlckxvb3AoKSB7XG4gICAgaWYgKHRoaXMuX19yZW5kZXJMb29wRnVuYyAhPSBudWxsKSB7XG4gICAgICB0aGlzLnN0YXJ0UmVuZGVyTG9vcCh0aGlzLl9fcmVuZGVyTG9vcEZ1bmMsIC4uLnRoaXMuX19hcmdzKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQSBTaW1wbGUgdmVyc2lvbiBvZiBwcm9jZXNzIG1ldGhvZFxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBObyBuZWVkIHRvIGNyZWF0ZSBleHByZXNzaW9ucyBhbmQgcmVuZGVyUGFzc2VzIGFuZCB0byByZWdpc3RlciBlbnRpdGllcywgZXRjLi4uXG4gICAqIEl0J3Mgc3VpdGFibGUgZm9yIHNpbXBsZSB1c2UgY2FzZXMgbGlrZSBzYW1wbGUgYXBwcy5cbiAgICpcbiAgICogQHBhcmFtIGNsZWFyQ29sb3IgLSBjb2xvciB0byBjbGVhciB0aGUgY2FudmFzXG4gICAqL1xuICBwdWJsaWMgcHJvY2Vzc0F1dG8oY2xlYXJDb2xvciA9IFZlY3RvcjQuZnJvbUNvcHk0KDAsIDAsIDAsIDEpKSB7XG4gICAgaWYgKElzLm5vdC5leGlzdCh0aGlzLl9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvKSkge1xuICAgICAgY29uc3QgZXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgICBjb25zdCByZW5kZXJQYXNzSW5pdCA9IG5ldyBSZW5kZXJQYXNzKHRoaXMpO1xuICAgICAgcmVuZGVyUGFzc0luaXQudG9DbGVhckNvbG9yQnVmZmVyID0gdHJ1ZTtcbiAgICAgIHJlbmRlclBhc3NJbml0LnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IHRydWU7XG4gICAgICByZW5kZXJQYXNzSW5pdC5jbGVhckNvbG9yID0gY2xlYXJDb2xvcjtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NNYWluID0gbmV3IFJlbmRlclBhc3ModGhpcyk7XG4gICAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc0luaXQsIHJlbmRlclBhc3NNYWluXSk7XG4gICAgICB0aGlzLl9fZXhwcmVzc2lvbkZvclByb2Nlc3NBdXRvID0gZXhwcmVzc2lvbjtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRm9yUHJvY2Vzc0F1dG8gPSByZW5kZXJQYXNzTWFpbjtcbiAgICB9XG4gICAgdGhpcy5fX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0byEuY2xlYXJFbnRpdGllcygpO1xuICAgIGNvbnN0IGVudGl0aWVzID0gdGhpcy5fX2VudGl0eVJlcG9zaXRvcnkuX2dldEVudGl0aWVzKCk7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NGb3JQcm9jZXNzQXV0byEuYWRkRW50aXRpZXMoZW50aXRpZXMgYXMgdW5rbm93biBhcyBJU2NlbmVHcmFwaEVudGl0eVtdKTtcbiAgICB0aGlzLnByb2Nlc3MoW3RoaXMuX19leHByZXNzaW9uRm9yUHJvY2Vzc0F1dG9dKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBIHByb2Nlc3MgbWV0aG9kIHRvIHJlbmRlciBhIHNjZW5lXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFlvdSBuZWVkIHRvIGNhbGwgdGhpcyBtZXRob2QgZm9yIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHBhcmFtIGZyYW1lL2V4cHJlc3Npb24gLSBhIGZyYW1lL2V4cHJlc3Npb24gb2JqZWN0XG4gICAqL1xuICBwdWJsaWMgcHJvY2VzcyhmcmFtZTogRnJhbWUpOiB2b2lkO1xuICBwdWJsaWMgcHJvY2VzcyhleHByZXNzaW9uczogRXhwcmVzc2lvbltdKTogdm9pZDtcbiAgcHVibGljIHByb2Nlc3ModmFsdWU6IGFueSkge1xuICAgIGNvbnN0IGZyYW1lUmVuZGVyZXIgPSB0aGlzLl9fZnJhbWVSZW5kZXJlcjtcbiAgICBjb25zdCBncHVUaW1lckVuYWJsZWQgPSB0aGlzLl9fZ3B1VGltZXJFbmFibGVkO1xuICAgIGlmIChncHVUaW1lckVuYWJsZWQpIHtcbiAgICAgIGZyYW1lUmVuZGVyZXI/LmJlZ2luR3B1VGltZXIoKTtcbiAgICB9XG4gICAgVGltZS5fcHJvY2Vzc0JlZ2luKHRoaXMpO1xuICAgIHRoaXMuX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzQmVnaW5GcmFtZSgpO1xuICAgIGlmICghdGhpcy5fX2lzTGlnaHRDbHVzdGVyU3lzdGVtTG9hZGVkICYmIExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMpID4gMCkge1xuICAgICAgdGhpcy5fcmVxdWVzdExpZ2h0Q2x1c3RlclN5c3RlbSgpO1xuICAgIH1cbiAgICBsZXQgZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSA9IHZhbHVlO1xuICAgIGlmICh2YWx1ZSBpbnN0YW5jZW9mIEZyYW1lKSB7XG4gICAgICBleHByZXNzaW9ucyA9IHZhbHVlLmV4cHJlc3Npb25zO1xuICAgIH1cblxuICAgIGlmIChDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzKSA9PT0gQ29tcG9uZW50LkludmFsaWRPYmplY3RVSUQpIHtcbiAgICAgIEVuZ2luZS5jcmVhdGVDYW1lcmEodGhpcyk7XG4gICAgfVxuXG4gICAgY29uc3QgdGltZSA9IHRoaXMuX19nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRWYWx1ZSgndGltZScsIDApIGFzIFNjYWxhcjtcbiAgICB0aW1lLl92WzBdID0gVGltZS50aW1lRnJvbVN5c3RlbVN0YXJ0O1xuXG4gICAgLy8gV3JpdGVzIHRoZSBJQkwgdmFsdWVzIG9mIHRoZSBlbnZpcm9ubWVudHMgKHdoaWNoIGFsc28gZGVwZW5kIG9uIHRoZWlyIGN1YmUgdGV4dHVyZXMsIHdoaWNoIG1heSBmaW5pc2hcbiAgICAvLyBsb2FkaW5nIGF0IGFueSB0aW1lKSBpbnRvIHRoZSBlbnZpcm9ubWVudCB0YWJsZSBiZWZvcmUgdGhlIHJlbmRlciBzdGFnZSB1cGxvYWRzIHRoZSBHUFUgZGF0YS5cbiAgICB0aGlzLl9fZW52aXJvbm1lbnRSZXBvc2l0b3J5Ll91cGRhdGUoKTtcblxuICAgIHRoaXMuX19wcm9jZXNzU3RhZ2VzKGV4cHJlc3Npb25zKTtcblxuICAgIFRpbWUuX3Byb2Nlc3NFbmQoKTtcbiAgICBpZiAoZ3B1VGltZXJFbmFibGVkKSB7XG4gICAgICBmcmFtZVJlbmRlcmVyPy5lbmRHcHVUaW1lcigpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBHUFUgdGltZSBvZiBlYWNoIHByb2Nlc3MoKSBjYWxsIGlzIG1lYXN1cmVkLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBEaXNhYmxlZCBieSBkZWZhdWx0LiBNZWFzdXJpbmcgdXNlcyBHUFUgdGltZXIgcXVlcmllcyAoRVhUX2Rpc2pvaW50X3RpbWVyX3F1ZXJ5X3dlYmdsMiBpbiBXZWJHTDIsIHRoZVxuICAgKiBgdGltZXN0YW1wLXF1ZXJ5YCBmZWF0dXJlIGluIFdlYkdQVSksIHdoaWNoIGFkZCBhIHNtYWxsIG92ZXJoZWFkLiBTZWUge0BsaW5rIGdwdVRpbWVNaWxsaXNlY29uZHN9LlxuICAgKi9cbiAgcHVibGljIGdldCBncHVUaW1lckVuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19ncHVUaW1lckVuYWJsZWQ7XG4gIH1cblxuICBwdWJsaWMgc2V0IGdwdVRpbWVyRW5hYmxlZChmbGFnOiBib29sZWFuKSB7XG4gICAgdGhpcy5fX2dwdVRpbWVyRW5hYmxlZCA9IGZsYWc7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgR1BVIHRpbWUgY2FuIGJlIG1lYXN1cmVkIGluIHRoaXMgZW52aXJvbm1lbnQuXG4gICAqIEJyb3dzZXJzIG1heSBub3QgZXhwb3NlIEdQVSB0aW1lciBxdWVyaWVzIChlLmcuIGZvciBwcml2YWN5IHJlYXNvbnMgb3Igb24gc29tZSBwbGF0Zm9ybXMpLlxuICAgKi9cbiAgcHVibGljIGdldCBpc0dwdVRpbWVyU3VwcG9ydGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fZnJhbWVSZW5kZXJlcj8uaXNHcHVUaW1lclN1cHBvcnRlZCA/PyBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgR1BVIHRpbWUgc3BlbnQgb24gdGhlIGxhdGVzdCBtZWFzdXJlZCBwcm9jZXNzKCkgY2FsbCwgaW4gbWlsbGlzZWNvbmRzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBVbmRlZmluZWQgdW50aWwgYSByZXN1bHQgaXMgYXZhaWxhYmxlLCBvciB3aGVuIHtAbGluayBncHVUaW1lckVuYWJsZWR9IGlzIGZhbHNlIG9yIHRoZSBlbnZpcm9ubWVudCBkb2VzXG4gICAqIG5vdCBzdXBwb3J0IEdQVSB0aW1lciBxdWVyaWVzLiBHUFUgcmVzdWx0cyBhcnJpdmUgYXN5bmNocm9ub3VzbHksIHNvIHRoZSB2YWx1ZSBsYWdzIGJlaGluZCBieSBhIGZld1xuICAgKiBmcmFtZXMuIEluIFdlYkdQVSBpdCBpcyB0aGUgc3VtIG9mIHRoZSBkdXJhdGlvbnMgb2YgdGhlIHJlbmRlciBwYXNzZXMgYW5kIHRoZSBjb21wdXRlIHBhc3NlcyAoc3VjaCBhc1xuICAgKiB0aGUgbGlnaHQgY2x1c3RlciBidWlsZCk7IGluIFdlYkdMMiBpdCBpcyB0aGUgdGltZSB0aGUgR1BVIHNwZW50IG9uIGFsbCB0aGUgY29tbWFuZHMgaXNzdWVkIGR1cmluZ1xuICAgKiBwcm9jZXNzKCkuXG4gICAqL1xuICBwdWJsaWMgZ2V0IGdwdVRpbWVNaWxsaXNlY29uZHMoKTogbnVtYmVyIHwgdW5kZWZpbmVkIHtcbiAgICBpZiAoIXRoaXMuX19ncHVUaW1lckVuYWJsZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZnJhbWVSZW5kZXJlcj8ubGFzdEdwdVRpbWVNaWxsaXNlY29uZHM7XG4gIH1cblxuICAvKipcbiAgICogVGhlIEdQVSB0aW1lIG9mIGVhY2ggcGFzcyBvZiB0aGUgbGF0ZXN0IG1lYXN1cmVkIHByb2Nlc3MoKSBjYWxsLCBpbiBtaWxsaXNlY29uZHMsIGtleWVkIGJ5IHRoZSBwYXNzIGxhYmVsLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBXZWJHUFUgb25seS4gVW5kZWZpbmVkIHVudGlsIGEgY29tcGxldGUgcmVzdWx0IGlzIGF2YWlsYWJsZSwgd2hlbiB7QGxpbmsgZ3B1VGltZXJFbmFibGVkfSBpcyBmYWxzZSwgb3JcbiAgICogd2hlbiB0aGUgR1BVIHRpbWVyIGlzIG5vdCBzdXBwb3J0ZWQuIFRoZSBsYWJlbHMgYXJlIHRoZSBsYWJlbHMgb2YgdGhlIEdQVSBwYXNzZXM6IHRoZSB1bmlxdWUgbmFtZXMgb2YgdGhlXG4gICAqIHJlbmRlciBwYXNzZXMsIGBEZXB0aFByZXBhc3NgLCBgTGlnaHRDbHVzdGVyQnVpbGRgLCBhbmQgc28gb24uIFBhc3NlcyB3aXRoIHRoZSBzYW1lIGxhYmVsIGFyZSBzdW1tZWQuXG4gICAqIExpa2Uge0BsaW5rIGdwdVRpbWVNaWxsaXNlY29uZHN9LCB0aGUgdmFsdWUgbGFncyBiZWhpbmQgYnkgYSBmZXcgZnJhbWVzLlxuICAgKi9cbiAgcHVibGljIGdldCBncHVQYXNzVGltZXNNaWxsaXNlY29uZHMoKTogUmVhZG9ubHlNYXA8c3RyaW5nLCBudW1iZXI+IHwgdW5kZWZpbmVkIHtcbiAgICBpZiAoIXRoaXMuX19ncHVUaW1lckVuYWJsZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZnJhbWVSZW5kZXJlcj8ubGFzdFBhc3NHcHVUaW1lc01pbGxpc2Vjb25kcztcbiAgfVxuXG4gIC8qKlxuICAgKiBSdW5zIHRoZSBwcm9jZXNzIHN0YWdlcyBvZiB0aGUgY29tcG9uZW50cy4gVGhlIGZyYW1lIHJlbmRlcmVyIG9mIHRoZSBiYWNrZW5kIHJ1bnMgdGhlIFJlbmRlciBzdGFnZTsgdGhlXG4gICAqIG90aGVyIHN0YWdlcyBydW4gb25seSB3aGVuIGEgY29tcG9uZW50IGNoYW5nZWQgc2luY2UgdGhlIGxhc3QgZnJhbWUsIG9yIHdoZW4gdGhlIGZyYW1lIHJlbmRlcmVyIHJlcXVpcmVzIHRoZW0uXG4gICAqL1xuICBwcml2YXRlIF9fcHJvY2Vzc1N0YWdlcyhleHByZXNzaW9uczogRXhwcmVzc2lvbltdKSB7XG4gICAgY29uc3QgZnJhbWVSZW5kZXJlciA9IHRoaXMuX19mcmFtZVJlbmRlcmVyO1xuICAgIGNvbnN0IGNvbXBvbmVudFRpZHMgPSB0aGlzLl9fY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRUSURzKCk7XG4gICAgZm9yIChjb25zdCBzdGFnZSBvZiBDb21wb25lbnQuX3Byb2Nlc3NTdGFnZXMpIHtcbiAgICAgIGlmIChzdGFnZSA9PT0gUHJvY2Vzc1N0YWdlLlJlbmRlcikge1xuICAgICAgICBpZiAoZnJhbWVSZW5kZXJlciAhPSBudWxsKSB7XG4gICAgICAgICAgdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQgPSBmcmFtZVJlbmRlcmVyLnJlbmRlcihleHByZXNzaW9ucywgdGhpcy5fX3JlbmRlclBhc3NUaWNrQ291bnQpO1xuICAgICAgICB9XG4gICAgICB9IGVsc2UgaWYgKFxuICAgICAgICBmcmFtZVJlbmRlcmVyPy5yZXF1aXJlc05vblJlbmRlclN0YWdlcyA9PT0gdHJ1ZSB8fFxuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuaGFzUGVuZGluZ0xvYWQgfHxcbiAgICAgICAgdGhpcy5fX2lzQ29tcG9uZW50UnVudGltZUhvb2tEaXJ0eSgpIHx8XG4gICAgICAgIFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKSAhPT0gdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzKSAhPT0gdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgICAgUHJpbWl0aXZlLmdldFByaW1pdGl2ZUNvdW50KCkgIT09IHRoaXMuX19sYXN0UHJpbWl0aXZlQ291bnQgfHxcbiAgICAgICAgTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcykgIT09IHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnRcbiAgICAgICkge1xuICAgICAgICAvLyBCdWlsdCBvbmx5IHdoZW4gdGhlIHN0YWdlIGFjdHVhbGx5IHJ1bnM6IGEgc3RhdGljIHNjZW5lIHNraXBzIGl0IG9uIGV2ZXJ5IGZyYW1lLlxuICAgICAgICBjb25zdCBjb21tb25NZXRob2ROYW1lID0gYGNvbW1vbl8ke3N0YWdlLm1ldGhvZE5hbWV9YDtcbiAgICAgICAgZm9yIChjb25zdCBjb21wb25lbnRUaWQgb2YgY29tcG9uZW50VGlkcykge1xuICAgICAgICAgIGNvbnN0IGNvbXBvbmVudENsYXNzOiB0eXBlb2YgQ29tcG9uZW50ID0gQ29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRDbGFzcyhjb21wb25lbnRUaWQpITtcblxuICAgICAgICAgIGNvbnN0IGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCA9IChjb21wb25lbnRDbGFzcyBhcyBhbnkpW2NvbW1vbk1ldGhvZE5hbWVdO1xuICAgICAgICAgIGlmIChjb21wb25lbnRDbGFzc19jb21tb25NZXRob2QpIHtcbiAgICAgICAgICAgIGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCh7XG4gICAgICAgICAgICAgIHJlbmRlckJhY2tlbmQ6IHRoaXMuX19yZW5kZXJCYWNrZW5kLFxuICAgICAgICAgICAgICByZW5kZXJQYXNzOiB2b2lkIDAsXG4gICAgICAgICAgICAgIHByb2Nlc3NTdGFnZTogc3RhZ2UsXG4gICAgICAgICAgICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IHRoaXMuX19yZW5kZXJQYXNzVGlja0NvdW50LFxuICAgICAgICAgICAgICBkaXNwbGF5SWR4OiAwLFxuICAgICAgICAgICAgICBlbmdpbmU6IHRoaXMsXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBjb21wb25lbnRDbGFzcy5wcm9jZXNzKHRoaXMsIGNvbXBvbmVudENsYXNzLCBzdGFnZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChzdGFnZSA9PT0gUHJvY2Vzc1N0YWdlLkxvZ2ljKSB7XG4gICAgICAgIC8vIFRoZSBnaXptb3MgdGhhdCBrZWVwIGEgY29uc3RhbnQgb24tc2NyZWVuIHNpemUgaGF2ZSB0byBiZSByZXNjYWxlZCBhZnRlciB0aGVcbiAgICAgICAgLy8gQ2FtZXJhQ29tcG9uZW50IChUSUQgOSkgaGFzIHVwZGF0ZWQgaXRzIG1hdHJpY2VzLiBUaGlzIHJ1bnMgb3V0c2lkZSB0aGUgY2hhbmdlXG4gICAgICAgIC8vIGdhdGUgYWJvdmUgc28gdGhhdCBhIGZyYW1lIHdoaWNoIHNraXBzIHRoZSBMb2dpYyBzdGFnZSBzdGlsbCBjb3JyZWN0cyB0aGVtLlxuICAgICAgICBTY2VuZUdyYXBoQ29tcG9uZW50Ll91cGRhdGVUcmFuc2Zvcm1HaXptb3NCeUNhbWVyYUNoYW5nZSh0aGlzKTtcbiAgICAgICAgTGlnaHRDb21wb25lbnQuX3VwZGF0ZUxpZ2h0R2l6bW9zQnlDYW1lcmFDaGFuZ2UodGhpcyk7XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzKTtcbiAgICB0aGlzLl9fcHJvY2Vzc0NvbXBvbmVudFJ1bnRpbWVIb29rc01hcmtVcGRhdGVkKCk7XG4gICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcyk7XG4gICAgdGhpcy5fX2xhc3RQcmltaXRpdmVDb3VudCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudCgpO1xuICAgIHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzKTtcbiAgfVxuXG4gIHByaXZhdGUgX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzQmVnaW5GcmFtZSgpIHtcbiAgICBmb3IgKGNvbnN0IGhvb2tzIG9mIF9nZXRDb21wb25lbnRSdW50aW1lSG9va3MoKSkge1xuICAgICAgaG9va3MuYmVnaW5GcmFtZT8uKHRoaXMpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19pc0NvbXBvbmVudFJ1bnRpbWVIb29rRGlydHkoKTogYm9vbGVhbiB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGlmIChob29rcy5pc0RpcnR5Py4odGhpcykgPT09IHRydWUpIHtcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIHByaXZhdGUgX19wcm9jZXNzQ29tcG9uZW50UnVudGltZUhvb2tzTWFya1VwZGF0ZWQoKSB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGhvb2tzLm1hcmtVcGRhdGVkPy4odGhpcyk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2NsZWFudXBDb21wb25lbnRSdW50aW1lSG9va3MoKSB7XG4gICAgZm9yIChjb25zdCBob29rcyBvZiBfZ2V0Q29tcG9uZW50UnVudGltZUhvb2tzKCkpIHtcbiAgICAgIGhvb2tzLmNsZWFudXA/Lih0aGlzKTtcbiAgICB9XG4gIH1cblxuICBzdGF0aWMgZ2V0IHByb2Nlc3NUaW1lKCkge1xuICAgIHJldHVybiBUaW1lLmxhc3RUaW1lVGltZUludGVydmFsSW5NaWxsaXNlY29uZHM7XG4gIH1cblxuICBzdGF0aWMgZ2V0IHRpbWVBdFByb2Nlc3NCZWdpbigpIHtcbiAgICByZXR1cm4gVGltZS50aW1lQXRQcm9jZXNzQmVnaW5NaWxsaXNlY29uZHM7XG4gIH1cblxuICBzdGF0aWMgZ2V0IHRpbWVBdFByb2Nlc3NFbmQoKSB7XG4gICAgcmV0dXJuIFRpbWUudGltZUF0UHJvY2Vzc0VuZE1pbGxpc2Vjb25kcztcbiAgfVxuXG4gIHB1YmxpYyBzdGF0aWMgY3JlYXRlQ2FtZXJhKGVuZ2luZTogRW5naW5lKSB7XG4gICAgY29uc3QgY2FtZXJhRW50aXR5ID0gY3JlYXRlQ2FtZXJhRW50aXR5KGVuZ2luZSwgdHJ1ZSk7XG4gICAgY2FtZXJhRW50aXR5LmdldFRyYW5zZm9ybSgpIS5sb2NhbFBvc2l0aW9uID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFswLCAwLCAxXSk7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnR5cGUgPSBDYW1lcmFUeXBlLk9ydGhvZ3JhcGhpYztcbiAgICBjYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkuek5lYXIgPSAwLjE7XG4gICAgY2FtZXJhRW50aXR5LmdldENhbWVyYSgpLnpGYXIgPSAxMDAwMDtcbiAgICBjb25zdCB3ZWJDR0FwaVJlcG9zaXRvcnkgPSBlbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgW3dpZHRoLCBoZWlnaHRdID0gd2ViQ0dBcGlSZXBvc2l0b3J5LmdldENhbnZhc1NpemUoKTtcbiAgICBjYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCkueE1hZyA9IHdpZHRoIC8gaGVpZ2h0O1xuICAgIGNhbWVyYUVudGl0eS5nZXRDYW1lcmEoKS55TWFnID0gMTtcbiAgfVxuXG4gIHByaXZhdGUgX19kaXNwbGF5Um5JbmZvKCkge1xuICAgIGNvbnNvbGUubG9nKFxuICAgICAgYCVjUmhvZG9uaXRlJWNXZWIzRCBMaWJyYXJ5JWMgJWN2ZXJzaW9uJWMke1ZFUlNJT04udmVyc2lvbn0lYyAlY2JyYW5jaCVjJHtWRVJTSU9OLmJyYW5jaH0lYyAlY21vZGUlYyR7dGhpcy5fX3JlbmRlckJhY2tlbmQuc3RyfWAsXG4gICAgICAnZm9udC13ZWlnaHQ6IGJvbGQ7IHBhZGRpbmc6IDRweCA4cHg7IGJvcmRlci1yYWRpdXM6IDZweCAwcHggMHB4IDZweDsgYmFja2dyb3VuZDogbGluZWFyLWdyYWRpZW50KHRvIHJpZ2h0LCAjZmYwMDg0IDAlLCNmZjAwMjIgMTAwJSk7JyxcbiAgICAgICdwYWRkaW5nOiA0cHg7IGJvcmRlci1yYWRpdXM6IDBweCA2cHggNnB4IDBweDsgYmFja2dyb3VuZDogbGluZWFyLWdyYWRpZW50KHRvIHJpZ2h0LCAjODQwMGZmIDAlLCM0NDAwZmYgMTAwJSk7JyxcbiAgICAgICcnLFxuICAgICAgJ2JhY2tncm91bmQ6ICM2NjY7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogNnB4IDBweCAwcHggNnB4JyxcbiAgICAgICdiYWNrZ3JvdW5kOiBmaXJlYnJpY2s7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogMHB4IDZweCA2cHggMHB4JyxcbiAgICAgICcnLFxuICAgICAgJ2JhY2tncm91bmQ6ICM2NjY7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogNnB4IDBweCAwcHggNnB4JyxcbiAgICAgICdiYWNrZ3JvdW5kOiBncmVlbjsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiAwcHggNnB4IDZweCAwcHgnLFxuICAgICAgJycsXG4gICAgICAnYmFja2dyb3VuZDogIzY2NjsgcGFkZGluZzogNHB4OyBib3JkZXItcmFkaXVzOiA2cHggMHB4IDBweCA2cHgnLFxuICAgICAgJ2JhY2tncm91bmQ6IGJsdWU7IHBhZGRpbmc6IDRweDsgYm9yZGVyLXJhZGl1czogMHB4IDZweCA2cHggMHB4J1xuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhbGl6ZSB0aGUgUmhvZG9uaXRlIHN5c3RlbS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogRG9uJ3QgZm9yZ2V0IGBhd2FpdGAgdG8gdXNlIHRoaXMgbWV0aG9kLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGBcbiAgICogY29uc3QgZW5naW5lID0gYXdhaXQgUm4uRW5naW5lLmluaXQoe1xuICAgKiAgIGJhY2tlbmQ6IFJuLlJlbmRlckJhY2tlbmQuV2ViR0wyLFxuICAgKiAgIGNhbnZhczogZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3dvcmxkJykgYXMgSFRNTENhbnZhc0VsZW1lbnQsXG4gICAqIH0pO1xuICAgKiBgYGBcbiAgICpcbiAgICogQHBhcmFtIGRlc2NcbiAgICogQHJldHVybnNcbiAgICovXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgdGhlIGNvbXBvbmVudCBjbGFzc2VzIHRoZSBlbmdpbmUgaXRzZWxmIHByb2Nlc3NlcyBldmVyeSBmcmFtZS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogT3RoZXIgY29tcG9uZW50IGNsYXNzZXMgYXJlIHJlZ2lzdGVyZWQgb24gZmlyc3QgdXNlIGJ5IGBFbnRpdHlSZXBvc2l0b3J5LmFkZENvbXBvbmVudFRvRW50aXR5YC5cbiAgICogVGhlIGNvcmUgY2xhc3NlcyBhcmUgcmVnaXN0ZXJlZCBoZXJlIGJlY2F1c2UgdGhlIHJlbmRlciBsb29wIGxvb2tzIHVwIHRoZSBNZXNoUmVuZGVyZXJDb21wb25lbnQgY2xhc3NcbiAgICogYnkgaXRzIENvbXBvbmVudFRJRCwgYmVjYXVzZSBTa2VsZXRhbENvbXBvbmVudCdzIGJvbmUgZGF0YSBtZW1iZXJzIG11c3QgYmUgcmVnaXN0ZXJlZCBiZWZvcmUgYW55IHNoYWRlciBpc1xuICAgKiBnZW5lcmF0ZWQsIGFuZCBiZWNhdXNlIGVudGl0eSBoZWxwZXJzIHN1Y2ggYXMgYGNyZWF0ZUdyb3VwRW50aXR5YCBhbmQgYGNyZWF0ZU1lc2hFbnRpdHlgIGFkZFxuICAgKiB0aGVtIGJ5IENvbXBvbmVudFRJRDogaW1wb3J0aW5nIHRoZSBjbGFzc2VzIHRoZXJlIHdvdWxkIGNyZWF0ZSBjaXJjdWxhciBpbXBvcnRzIGJldHdlZW4gdGhlXG4gICAqIGNvbXBvbmVudHMsIHRoZSBnaXptb3MgYW5kIHRoZSBtZXNoIGhlbHBlcnMuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3JlZ2lzdGVyQ29yZUNvbXBvbmVudENsYXNzZXMoKSB7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKFRyYW5zZm9ybUNvbXBvbmVudCk7XG4gICAgQ29tcG9uZW50UmVwb3NpdG9yeS5fZW5zdXJlQ29tcG9uZW50Q2xhc3NSZWdpc3RlcmVkKFNjZW5lR3JhcGhDb21wb25lbnQpO1xuICAgIENvbXBvbmVudFJlcG9zaXRvcnkuX2Vuc3VyZUNvbXBvbmVudENsYXNzUmVnaXN0ZXJlZChNZXNoQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoTWVzaFJlbmRlcmVyQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoQ2FtZXJhQ29tcG9uZW50KTtcbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoTGlnaHRDb21wb25lbnQpO1xuICAgIC8vIEFuaW1hdGlvbkNvbXBvbmVudCBhbmQgQ2FtZXJhQ29udHJvbGxlckNvbXBvbmVudCByZWdpc3RlciB0aGVtc2VsdmVzIG9uIGZpcnN0IHVzZSBhbmQgcHJvdmlkZSB0aGVpciBvd25cbiAgICAvLyBydW50aW1lIGhvb2tzLCBzbyB0aGV5IHN0YXkgb3V0IG9mIHRoZSBjb3JlIHBhdGguXG4gICAgLy8gU2tlbGV0YWxDb21wb25lbnQgcmVnaXN0ZXJzIGl0cyBib25lIGRhdGEgbWVtYmVycyB3aGVuIGl0cyBtb2R1bGUgaXMgZXZhbHVhdGVkLCBhbmQgZXZlcnkgZ2VuZXJhdGVkXG4gICAgLy8gc2hhZGVyIGRlY2xhcmVzIHRoZSBib25lIGRhdGEgZ2V0dGVycyAoZ2V0X2JvbmVEYXRhIGV0Yy4pLCBzbyB0aGUgY2xhc3MgbXVzdCBiZSBwYXJ0IG9mIHRoZSBjb3JlXG4gICAgLy8gZXZlbiBpbiBhcHBsaWNhdGlvbnMgd2l0aG91dCBza2lubmVkIG1lc2hlcy5cbiAgICBDb21wb25lbnRSZXBvc2l0b3J5Ll9lbnN1cmVDb21wb25lbnRDbGFzc1JlZ2lzdGVyZWQoU2tlbGV0YWxDb21wb25lbnQpO1xuICB9XG5cbiAgcHVibGljIHN0YXRpYyBhc3luYyBpbml0KGRlc2M6IEVuZ2luZUluaXREZXNjcmlwdGlvbik6IFByb21pc2U8RW5naW5lPiB7XG4gICAgaWYgKFxuICAgICAgZGVzYy5iYWNrZW5kICE9PSBSZW5kZXJCYWNrZW5kLk5vbmUgJiZcbiAgICAgIGRlc2MuYmFja2VuZCAhPT0gUmVuZGVyQmFja2VuZC5XZWJHTDIgJiZcbiAgICAgIGRlc2MuYmFja2VuZCAhPT0gUmVuZGVyQmFja2VuZC5XZWJHUFVcbiAgICApIHtcbiAgICAgIGNvbnN0IHZhbHVlID0gKGRlc2MuYmFja2VuZCBhcyBhbnkpPy5zdHIgPz8gU3RyaW5nKGRlc2MuYmFja2VuZCk7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoXG4gICAgICAgIGBVbnN1cHBvcnRlZCByZW5kZXIgYmFja2VuZCBcIiR7dmFsdWV9XCIuIFRoZSBcIlVuaWZvcm1cIiBhbmQgXCJEYXRhVGV4dHVyZVwiIG1vZGVzIHdlcmUgcmVtb3ZlZC4gVXNlIFJlbmRlckJhY2tlbmQuV2ViR0wyIChcIldlYkdMMlwiKSBvciBSZW5kZXJCYWNrZW5kLldlYkdQVSAoXCJXZWJHUFVcIikuYFxuICAgICAgKTtcbiAgICB9XG5cbiAgICBpZiAoZGVzYy5iYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdMMiAmJiB0eXBlb2YgX19STl9XRUJHTF9fICE9PSAndW5kZWZpbmVkJyAmJiAhX19STl9XRUJHTF9fKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ1JlbmRlckJhY2tlbmQuV2ViR0wyIGlzIHVuYXZhaWxhYmxlOiB0aGlzIGJ1aWxkIHdhcyBidW5kbGVkIHdpdGggX19STl9XRUJHTF9fID0gZmFsc2UuJyk7XG4gICAgfVxuICAgIGlmIChkZXNjLmJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVICYmIHR5cGVvZiBfX1JOX1dFQkdQVV9fICE9PSAndW5kZWZpbmVkJyAmJiAhX19STl9XRUJHUFVfXykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdSZW5kZXJCYWNrZW5kLldlYkdQVSBpcyB1bmF2YWlsYWJsZTogdGhpcyBidWlsZCB3YXMgYnVuZGxlZCB3aXRoIF9fUk5fV0VCR1BVX18gPSBmYWxzZS4nKTtcbiAgICB9XG5cbiAgICBFbmdpbmUuX19yZWdpc3RlckNvcmVDb21wb25lbnRDbGFzc2VzKCk7XG5cbiAgICAvLyBUaGUgUEJSIG1vZHVsZSAodGhlIHNoZWVuIExVVCBpbWFnZSkgaXMgbG9hZGVkIG9uIGRlbWFuZCBieSBEdW1teVRleHR1cmVzLnJlcXVlc3RTaGVlbkx1dFRleHR1cmUoKS5cbiAgICAvLyBUaGUgWFIgc3VwcG9ydCBwdWxscyBpbiB0aGUgZ2xURiBpbXBvcnRlciAoY29udHJvbGxlciBtb2RlbHMpLCBzbyBpdCBpcyBsb2FkZWQgb25seSB3aGVuIHJlcXVlc3RlZC5cbiAgICBjb25zdCByblhSTW9kdWxlID1cbiAgICAgIChkZXNjLnhyID8/IEVuZ2luZS5fbG9hZFhSQnlEZWZhdWx0KSA/ICgoYXdhaXQgTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpLmxvYWRNb2R1bGUoJ3hyJykpIGFzIFJuWFIpIDogdW5kZWZpbmVkO1xuXG4gICAgbGV0IG1heEdQVURhdGFTdG9yYWdlU2l6ZTogQnl0ZSA9IDA7XG4gICAgbGV0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5OiBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgfCB1bmRlZmluZWQ7XG4gICAgbGV0IGdwdUlkZW50aXR5OiBHcHVJZGVudGl0eSB8IHVuZGVmaW5lZDtcbiAgICBpZiAoZGVzYy5iYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgLy8gV2ViR1BVXG4gICAgICBhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgnd2ViZ3B1Jyk7XG5cbiAgICAgIGNvbnN0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9XG4gICAgICAgIENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSgpIGFzIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIGNvbnN0IHdlYmdwdU1vZHVsZSA9IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5nZXRNb2R1bGUoJ3dlYmdwdScpO1xuICAgICAgY29uc3QgV2ViR3B1RGV2aWNlV3JhcHBlckNsYXNzID0gd2ViZ3B1TW9kdWxlLldlYkdwdURldmljZVdyYXBwZXIgYXMgdHlwZW9mIFdlYkdwdURldmljZVdyYXBwZXI7XG4gICAgICBjb25zdCBhZGFwdGVyID0gYXdhaXQgbmF2aWdhdG9yLmdwdS5yZXF1ZXN0QWRhcHRlcih7IHhyQ29tcGF0aWJsZTogdHJ1ZSB9KTtcbiAgICAgIC8vIFRoZSBHUFUgaWRlbnRpdHkgZmVlZHMgdGhlIGRyaXZlciB3b3JrYXJvdW5kcyAoc2VlIEdwdURyaXZlcldvcmthcm91bmRzKS4gSXQgaXMgcHJvYmVkIG9ubHkgd2hlblxuICAgICAgLy8gYSB3b3JrYXJvdW5kIGNhbiBhcHBseSwgc2luY2UgdGhlIHByb2JlIGNyZWF0ZXMgYSB0aHJvd2F3YXkgV2ViR0wgY29udGV4dC5cbiAgICAgIGdwdUlkZW50aXR5ID0gZGVzYy5jb25maWc/LmlzQ29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEVuYWJsZWQgIT09IGZhbHNlID8gZGV0ZWN0R3B1SWRlbnRpdHkoYWRhcHRlcikgOiB1bmRlZmluZWQ7XG4gICAgICBjb25zdCB7XG4gICAgICAgIG1heEJ1ZmZlclNpemUsXG4gICAgICAgIG1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZSxcbiAgICAgICAgbWF4U2FtcGxlZFRleHR1cmVzUGVyU2hhZGVyU3RhZ2UsXG4gICAgICAgIG1heFNhbXBsZXJzUGVyU2hhZGVyU3RhZ2UsXG4gICAgICB9ID0gYWRhcHRlciEubGltaXRzO1xuICAgICAgY29uc3QgZmVhdHVyZXM6IEdQVUZlYXR1cmVOYW1lW10gPSBbXTtcbiAgICAgIGZ1bmN0aW9uIGFkZEZlYXR1cmUoZmVhdHVyZTogR1BVRmVhdHVyZU5hbWUpIHtcbiAgICAgICAgaWYgKGFkYXB0ZXIhLmZlYXR1cmVzLmhhcyhmZWF0dXJlKSkge1xuICAgICAgICAgIGZlYXR1cmVzLnB1c2goZmVhdHVyZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGFkZEZlYXR1cmUoJ2Zsb2F0MzItZmlsdGVyYWJsZScpO1xuICAgICAgYWRkRmVhdHVyZSgncmcxMWIxMHVmbG9hdC1yZW5kZXJhYmxlJyk7XG4gICAgICBhZGRGZWF0dXJlKCd0ZXh0dXJlLWNvbXByZXNzaW9uLWJjJyk7XG4gICAgICBhZGRGZWF0dXJlKCd0ZXh0dXJlLWNvbXByZXNzaW9uLWV0YzInKTtcbiAgICAgIGFkZEZlYXR1cmUoJ3RleHR1cmUtY29tcHJlc3Npb24tYXN0YycpO1xuICAgICAgLy8gVXNlZCBieSB0aGUgR1BVIHRpbWVyIChFbmdpbmUuZ3B1VGltZXJFbmFibGVkKS4gRW5hYmxpbmcgdGhlIGZlYXR1cmUgaGFzIG5vIGNvc3QgdW50aWwgaXQgaXMgdXNlZC5cbiAgICAgIGFkZEZlYXR1cmUoJ3RpbWVzdGFtcC1xdWVyeScpO1xuICAgICAgLy8gTGV0cyBmcmFtZWJ1ZmZlcnMgdXNlIFRleHR1cmVGb3JtYXQuRGVwdGgzMkZTdGVuY2lsOCwgYWxzbyB3aXRob3V0IHRoZSBjYW52YXMgc3RlbmNpbC4gRW5hYmxpbmcgdGhlIGZlYXR1cmUgaGFzXG4gICAgICAvLyBubyBjb3N0IHVudGlsIGl0IGlzIHVzZWQuXG4gICAgICBhZGRGZWF0dXJlKCdkZXB0aDMyZmxvYXQtc3RlbmNpbDgnKTtcbiAgICAgIGxldCBzeXN0ZW1EZXB0aEZvcm1hdDogR1BVVGV4dHVyZUZvcm1hdCA9ICdkZXB0aDMyZmxvYXQnO1xuICAgICAgaWYgKGRlc2Muc3RlbmNpbCkge1xuICAgICAgICAvLyBLZWVwcyB0aGUgMzItYml0IGZsb2F0IGRlcHRoIG9mIHRoZSBkZWZhdWx0IHdoZXJlIHRoZSBhZGFwdGVyIGNhbi5cbiAgICAgICAgaWYgKGFkYXB0ZXIhLmZlYXR1cmVzLmhhcygnZGVwdGgzMmZsb2F0LXN0ZW5jaWw4JykpIHtcbiAgICAgICAgICBzeXN0ZW1EZXB0aEZvcm1hdCA9ICdkZXB0aDMyZmxvYXQtc3RlbmNpbDgnO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIHN5c3RlbURlcHRoRm9ybWF0ID0gJ2RlcHRoMjRwbHVzLXN0ZW5jaWw4JztcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBjb25zdCBkZXZpY2UgPSBhd2FpdCBhZGFwdGVyIS5yZXF1ZXN0RGV2aWNlKHtcbiAgICAgICAgcmVxdWlyZWRGZWF0dXJlczogZmVhdHVyZXMsXG4gICAgICAgIHJlcXVpcmVkTGltaXRzOiB7XG4gICAgICAgICAgbWF4U3RvcmFnZUJ1ZmZlckJpbmRpbmdTaXplLFxuICAgICAgICAgIG1heEJ1ZmZlclNpemUsXG4gICAgICAgICAgLy8gVGhlIGRlZmF1bHQgKDE2KSBpcyBsZXNzIHRoYW4gdGhlIHRleHR1cmVzIG9mIGEgUGJyVWJlciBtYXRlcmlhbCB3aXRoIHNldmVyYWwgZ2xURiBleHRlbnNpb25zLlxuICAgICAgICAgIG1heFNhbXBsZWRUZXh0dXJlc1BlclNoYWRlclN0YWdlLFxuICAgICAgICAgIG1heFNhbXBsZXJzUGVyU2hhZGVyU3RhZ2UsXG4gICAgICAgIH0sXG4gICAgICB9KTtcbiAgICAgIG1heEdQVURhdGFTdG9yYWdlU2l6ZSA9IG1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZTtcbiAgICAgIGNvbnN0IHdlYkdwdURldmljZVdyYXBwZXIgPSBuZXcgV2ViR3B1RGV2aWNlV3JhcHBlckNsYXNzKGRlc2MuY2FudmFzLCBhZGFwdGVyISwgZGV2aWNlLCBzeXN0ZW1EZXB0aEZvcm1hdCk7XG4gICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuYWRkV2ViR3B1RGV2aWNlV3JhcHBlcih3ZWJHcHVEZXZpY2VXcmFwcGVyKTtcbiAgICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5yZWNyZWF0ZVN5c3RlbURlcHRoVGV4dHVyZSgpO1xuICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZUJpbmRHcm91cExheW91dEZvckRyYXdQYXJhbWV0ZXJzKCk7XG4gICAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICB9IGVsc2UgaWYgKGRlc2MuYmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHTDIpIHtcbiAgICAgIC8vIFdlYkdMXG4gICAgICBhd2FpdCBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCkubG9hZE1vZHVsZSgnd2ViZ2wnKTtcblxuICAgICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHTFJlc291cmNlUmVwb3NpdG9yeSgpO1xuICAgICAgKGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5nZW5lcmF0ZVdlYkdMQ29udGV4dChcbiAgICAgICAgZGVzYy5jb25maWcgPz8gbmV3IENvbmZpZygpLFxuICAgICAgICBkZXNjLmNhbnZhcyxcbiAgICAgICAgdHJ1ZSxcbiAgICAgICAgZGVzYy5zdGVuY2lsID8geyAuLi5kZXNjLndlYmdsT3B0aW9uLCBzdGVuY2lsOiB0cnVlIH0gOiBkZXNjLndlYmdsT3B0aW9uXG4gICAgICApO1xuICAgICAgKGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5zd2l0Y2hEZXB0aFRlc3QodHJ1ZSk7XG4gICAgICBtYXhHUFVEYXRhU3RvcmFnZVNpemUgPVxuICAgICAgICAoY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgYXMgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkpLmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyIS5nZXRNYXhUZXh0dXJlU2l6ZSgpICoqIDIgKlxuICAgICAgICA0IC8qIHJnYmEgKi8gKlxuICAgICAgICA0IC8qIGJ5dGUgKi87XG4gICAgfSBlbHNlIHtcbiAgICAgIG1heEdQVURhdGFTdG9yYWdlU2l6ZSA9IDEwMjQgKiogMiAqIDQgLyogcmdiYSAqLyAqIDQgLyogYnl0ZSAqLztcbiAgICB9XG5cbiAgICBjb25zdCBlbmdpbmUgPSBuZXcgRW5naW5lKGRlc2MuYmFja2VuZCwgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkhLCBtYXhHUFVEYXRhU3RvcmFnZVNpemUsIGRlc2MuY29uZmlnLCByblhSTW9kdWxlKTtcbiAgICBlbmdpbmUuX19lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9IGRlc2MuYmFja2VuZDtcbiAgICBlbmdpbmUuX19jb25maWcuZXZlbnRUYXJnZXREb20gPSBlbmdpbmUuX19jb25maWcuZXZlbnRUYXJnZXREb20gPz8gZGVzYy5jYW52YXM7XG4gICAgaWYgKGRlc2MuYmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGVuZ2luZS5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIGNvbnN0IHdlYmdwdU1vZHVsZSA9IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5nZXRNb2R1bGUoJ3dlYmdwdScpIGFzIFJuV2ViR3B1O1xuICAgICAgZW5naW5lLl9fZnJhbWVSZW5kZXJlciA9IG5ldyB3ZWJncHVNb2R1bGUuV2ViR3B1RnJhbWVSZW5kZXJlcihlbmdpbmUpO1xuICAgIH1cbiAgICBpZiAoZGVzYy5iYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdMMikge1xuICAgICAgZW5naW5lLl9fd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICAgIGNvbnN0IHdlYmdsTW9kdWxlID0gTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpLmdldE1vZHVsZSgnd2ViZ2wnKSBhcyBSbldlYkdMO1xuICAgICAgZW5naW5lLl9fZnJhbWVSZW5kZXJlciA9IG5ldyB3ZWJnbE1vZHVsZS5XZWJHTEZyYW1lUmVuZGVyZXIoZW5naW5lKTtcbiAgICB9XG4gICAgZW5naW5lLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSE7XG5cbiAgICAvLyBBIEdQVSB3aG9zZSBkcml2ZXIgaXMga25vd24gdG8gbWlzcmVuZGVyIHRoZSBjb21wdXRlIGRlZm9ybWF0aW9uIHN3aXRjaGVzIHRoZSBza2lubmVkIGFuZCBtb3JwaGluZ1xuICAgIC8vIG1lc2hlcyBiYWNrIHRvIHRoZSBDUFUgY3VsbGluZyBhbmQgdGhlIHZlcnRleCBzaGFkZXIgZGVmb3JtYXRpb24gKHNlZSBHcHVEcml2ZXJXb3JrYXJvdW5kcykuXG4gICAgaWYgKGdwdUlkZW50aXR5ICE9PSB1bmRlZmluZWQgJiYgZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ1dvcmthcm91bmRFbmFibGVkKSB7XG4gICAgICBjb25zdCBicm9rZW5HcHUgPSBmaW5kQ29tcHV0ZURlZm9ybWF0aW9uQnJva2VuR3B1KGdwdUlkZW50aXR5KTtcbiAgICAgIGlmIChicm9rZW5HcHUgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBlbmdpbmUuY29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCA9IGZhbHNlO1xuICAgICAgICBlbmdpbmUuZW5naW5lU3RhdGUuY29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEdwdSA9IGJyb2tlbkdwdTtcbiAgICAgICAgZW5naW5lLmxvZ2dlci53YXJuKFxuICAgICAgICAgIGBSaG9kb25pdGU6IGNvbXB1dGUgc2tpbm5pbmcgaXMgZGlzYWJsZWQgYmVjYXVzZSB0aGlzIEdQVSAoJHticm9rZW5HcHV9KSBpcyBrbm93biB0byBtaXNyZW5kZXIgaXQuIGAgK1xuICAgICAgICAgICAgJ1NraW5uZWQgYW5kIG1vcnBoaW5nIG1lc2hlcyBhcmUgZGVmb3JtZWQgaW4gdGhlIHZlcnRleCBzaGFkZXJzIGluc3RlYWQsIGFuZCB0aGUgb3RoZXIgbWVzaGVzIGtlZXAgdGhlIEdQVSBjdWxsaW5nLiAnICtcbiAgICAgICAgICAgICdTZXQgQ29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEVuYWJsZWQgPSBmYWxzZSB0byBrZWVwIHRoZSBjb21wdXRlIHNraW5uaW5nLidcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoZGVzYy5ub3RUb0Rpc3BsYXlSbkluZm9BdEluaXQgIT09IHRydWUpIHtcbiAgICAgIGVuZ2luZS5fX2Rpc3BsYXlSbkluZm8oKTtcbiAgICB9XG5cbiAgICBjb25zdCBnbG9iYWxEYXRhUmVwb3NpdG9yeSA9IGVuZ2luZS5fX2dsb2JhbERhdGFSZXBvc2l0b3J5O1xuICAgIGdsb2JhbERhdGFSZXBvc2l0b3J5LmluaXRpYWxpemUoZGVzYy5iYWNrZW5kKTtcbiAgICBlbmdpbmUuX19lbnZpcm9ubWVudFJlcG9zaXRvcnkuX2luaXRpYWxpemUoKTtcblxuICAgIGlmIChkZXNjLmNhbnZhcyAhPSBudWxsICYmIGRlc2MuYmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHTDIpIHtcbiAgICAgIC8vIERlYWwgd2l0aCBXZWJHTCBjb250ZXh0IGxvc3QgYW5kIHJlc3RvcmVcbiAgICAgIGRlc2MuY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoXG4gICAgICAgICd3ZWJnbGNvbnRleHRsb3N0JyxcbiAgICAgICAgKChldmVudDogRXZlbnQpID0+IHtcbiAgICAgICAgICAvLyBDYWxsaW5nIHByZXZlbnREZWZhdWx0IHNpZ25hbHMgdG8gdGhlIHBhZ2UgdGhhdCB5b3UgaW50ZW50IHRvIGhhbmRsZSBjb250ZXh0IHJlc3RvcmF0aW9uLlxuICAgICAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgZW5naW5lLnN0b3BSZW5kZXJMb29wKCk7XG4gICAgICAgICAgZW5naW5lLmxvZ2dlci5lcnJvcignV2ViR0wgY29udGV4dCBsb3N0IG9jY3VycmVkLicpO1xuICAgICAgICB9KS5iaW5kKHRoaXMpXG4gICAgICApO1xuXG4gICAgICBkZXNjLmNhbnZhcy5hZGRFdmVudExpc3RlbmVyKCd3ZWJnbGNvbnRleHRyZXN0b3JlZCcsICgpID0+IHtcbiAgICAgICAgLy8gT25jZSB0aGlzIGZ1bmN0aW9uIGlzIGNhbGxlZCB0aGUgZ2wgY29udGV4dCB3aWxsIGJlIHJlc3RvcmVkIGJ1dCBhbnkgZ3JhcGhpY3MgcmVzb3VyY2VzXG4gICAgICAgIC8vIHRoYXQgd2VyZSBwcmV2aW91c2x5IGxvYWRlZCB3aWxsIGJlIGxvc3QsIHNvIHRoZSBzY2VuZSBzaG91bGQgYmUgcmVsb2FkZWQuXG4gICAgICAgIGVuZ2luZS5sb2dnZXIuZXJyb3IoJ1dlYkdMIGNvbnRleHQgcmVzdG9yZWQuJyk7XG4gICAgICAgIC8vIFRPRE86IEltcGxlbWVudCByZXN0b3JpbmcgdGhlIHByZXZpb3VzIGdyYXBoaWNzIHJlc291cmNlc1xuICAgICAgICAvLyBsb2FkU2NlbmVHcmFwaGljcyhnbCk7XG4gICAgICAgIGVuZ2luZS5yZXN0YXJ0UmVuZGVyTG9vcCgpO1xuICAgICAgfSk7XG4gICAgfVxuXG4gICAgZW5naW5lLl9fZHVtbXlUZXh0dXJlcyA9IGF3YWl0IER1bW15VGV4dHVyZXMuaW5pdChlbmdpbmUpO1xuXG4gICAgZW5naW5lLl9fZW5naW5lU3RhdGUudmlld3BvcnRBc3BlY3RSYXRpbyA9IGRlc2MuY2FudmFzICE9IG51bGwgPyBkZXNjLmNhbnZhcy53aWR0aCAvIGRlc2MuY2FudmFzLmhlaWdodCA6IDE7XG5cbiAgICByZXR1cm4gZW5naW5lO1xuICB9XG5cbiAgcHVibGljIGdldCByZW5kZXJCYWNrZW5kKCkge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyQmFja2VuZDtcbiAgfVxuXG4gIHB1YmxpYyByZXNpemVDYW52YXMod2lkdGg6IG51bWJlciwgaGVpZ2h0OiBudW1iZXIpIHtcbiAgICBjb25zdCByZXBvID0gdGhpcy5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICByZXBvLnJlc2l6ZUNhbnZhcyh3aWR0aCwgaGVpZ2h0KTtcbiAgICB0aGlzLl9fZW5naW5lU3RhdGUudmlld3BvcnRBc3BlY3RSYXRpbyA9IHdpZHRoIC8gaGVpZ2h0O1xuICB9XG5cbiAgcHVibGljIGdldENhbnZhc1NpemUoKSB7XG4gICAgY29uc3QgcmVwbyA9IHRoaXMuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgcmV0dXJuIHJlcG8uZ2V0Q2FudmFzU2l6ZSgpO1xuICB9XG5cbiAgcHVibGljIGdldEN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyKCkge1xuICAgIHJldHVybiAodGhpcy5fX2NnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IGFzIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgZW50aXR5UmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2VudGl0eVJlcG9zaXRvcnk7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGNvbXBvbmVudFJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jb21wb25lbnRSZXBvc2l0b3J5O1xuICB9XG5cbiAgcHVibGljIGdldCBjb21wb25lbnRNZW1vcnlSZWdpc3RyeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2NvbXBvbmVudE1lbW9yeVJlZ2lzdHJ5O1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJYUiAoVlIpIHN5c3RlbS5cbiAgICogQHRocm93cyBJZiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZCAoc2VlIHtAbGluayBlbmFibGVYUn0gYW5kIGBFbmdpbmVJbml0RGVzY3JpcHRpb24ueHJgKVxuICAgKi9cbiAgcHVibGljIGdldCB3ZWJYUlN5c3RlbSgpOiBXZWJYUlN5c3RlbSB7XG4gICAgaWYgKHRoaXMuX193ZWJYUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoRW5naW5lLl9feHJOb3RFbmFibGVkTWVzc2FnZSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd2ViWFJTeXN0ZW07XG4gIH1cblxuICAvKipcbiAgICogVGhlIFdlYkFSIHN5c3RlbS5cbiAgICogQHRocm93cyBJZiB0aGUgWFIgc3VwcG9ydCBpcyBub3QgZW5hYmxlZCAoc2VlIHtAbGluayBlbmFibGVYUn0gYW5kIGBFbmdpbmVJbml0RGVzY3JpcHRpb24ueHJgKVxuICAgKi9cbiAgcHVibGljIGdldCB3ZWJBUlN5c3RlbSgpOiBXZWJBUlN5c3RlbSB7XG4gICAgaWYgKHRoaXMuX193ZWJBUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoRW5naW5lLl9feHJOb3RFbmFibGVkTWVzc2FnZSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fd2ViQVJTeXN0ZW07XG4gIH1cblxuICAvKiogV2hldGhlciB0aGUgWFIgc3VwcG9ydCAoV2ViWFIgYW5kIFdlYkFSIHN5c3RlbXMpIGlzIGVuYWJsZWQuICovXG4gIHB1YmxpYyBnZXQgaXNYUkVuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJYUlN5c3RlbSAhPSBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJYUiBzeXN0ZW0sIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBYUiBzdXBwb3J0IGlzIG5vdCBlbmFibGVkLlxuICAgKiBJbnRlcm5hbCBjb2RlIHVzZXMgaXQgc28gdGhhdCByZW5kZXJpbmcgd2l0aG91dCBYUiBuZXZlciBuZWVkcyB0aGUgWFIgbW9kdWxlLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHB1YmxpYyBnZXQgX3dlYlhSU3lzdGVtSWZFbmFibGVkKCk6IFdlYlhSU3lzdGVtIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYlhSU3lzdGVtO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJBUiBzeXN0ZW0sIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBYUiBzdXBwb3J0IGlzIG5vdCBlbmFibGVkLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHB1YmxpYyBnZXQgX3dlYkFSU3lzdGVtSWZFbmFibGVkKCk6IFdlYkFSU3lzdGVtIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYkFSU3lzdGVtO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuYWJsZXMgdGhlIFdlYlhSL1dlYkFSIHN1cHBvcnQgYWZ0ZXIgaW5pdGlhbGl6YXRpb24gYnkgbG9hZGluZyB0aGUgWFIgbW9kdWxlLlxuICAgKiBEb2VzIG5vdGhpbmcgd2hlbiBpdCBpcyBhbHJlYWR5IGVuYWJsZWQgKGUuZy4gYnkgYEVuZ2luZS5pbml0KHsgeHI6IHRydWUgfSlgKS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIFdlYlhSIHN5c3RlbVxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHdlYlhSU3lzdGVtID0gYXdhaXQgZW5naW5lLmVuYWJsZVhSKCk7XG4gICAqIGF3YWl0IHdlYlhSU3lzdGVtLnJlYWR5Rm9yV2ViWFIoYnV0dG9uRWxlbWVudCwgYmFzZVBhdGgpO1xuICAgKiBgYGBcbiAgICovXG4gIHB1YmxpYyBhc3luYyBlbmFibGVYUigpOiBQcm9taXNlPFdlYlhSU3lzdGVtPiB7XG4gICAgaWYgKHRoaXMuX193ZWJYUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICBjb25zdCByblhSTW9kdWxlID0gKGF3YWl0IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKS5sb2FkTW9kdWxlKCd4cicpKSBhcyBSblhSO1xuICAgICAgaWYgKHRoaXMuX193ZWJYUlN5c3RlbSA9PSBudWxsKSB7XG4gICAgICAgIHRoaXMuX19pbml0WFJTeXN0ZW1zKHJuWFJNb2R1bGUpO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3dlYlhSU3lzdGVtITtcbiAgfVxuXG4gIHByaXZhdGUgX19pbml0WFJTeXN0ZW1zKHJuWFJNb2R1bGU6IFJuWFIpIHtcbiAgICB0aGlzLl9fd2ViWFJTeXN0ZW0gPSByblhSTW9kdWxlLldlYlhSU3lzdGVtLmluaXQodGhpcyk7XG4gICAgdGhpcy5fX3dlYkFSU3lzdGVtID0gcm5YUk1vZHVsZS5XZWJBUlN5c3RlbS5pbml0KHRoaXMpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX194ck5vdEVuYWJsZWRNZXNzYWdlID1cbiAgICAnVGhlIFhSIHN1cHBvcnQgaXMgbm90IGVuYWJsZWQuIEluaXRpYWxpemUgdGhlIGVuZ2luZSB3aXRoIEVuZ2luZS5pbml0KHsgeHI6IHRydWUgfSkgb3IgY2FsbCAnICtcbiAgICAnYXdhaXQgZW5naW5lLmVuYWJsZVhSKCkgZmlyc3QuIFRoZSBkZWZhdWx0IFJuIG5hbWVzcGFjZSBleHBvcnQgZW5hYmxlcyBpdCBhdXRvbWF0aWNhbGx5Lic7XG5cbiAgcHVibGljIGdldCBtZW1vcnlNYW5hZ2VyKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWVtb3J5TWFuYWdlciE7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGdsb2JhbERhdGFSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fZ2xvYmFsRGF0YVJlcG9zaXRvcnk7XG4gIH1cblxuICAvKipcbiAgICogVGhlIGVudmlyb25tZW50IHRhYmxlOiB0aGUgaW1hZ2UtYmFzZWQgbGlnaHRpbmcgZW52aXJvbm1lbnRzIG9mIHRoZSByZW5kZXIgcGFzc2VzIChzZWUge0BsaW5rIEVudmlyb25tZW50fSkuXG4gICAqL1xuICBwdWJsaWMgZ2V0IGVudmlyb25tZW50UmVwb3NpdG9yeSgpOiBFbnZpcm9ubWVudFJlcG9zaXRvcnkge1xuICAgIHJldHVybiB0aGlzLl9fZW52aXJvbm1lbnRSZXBvc2l0b3J5O1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0cyBsb2FkaW5nIHRoZSBsaWdodCBjbHVzdGVyIHN5c3RlbS4gQ2FsbGVkIHdoZW4gdGhlIGZpcnN0IGxpZ2h0IGlzIGFkZGVkOyBhcHBsaWNhdGlvbnMgd2l0aG91dCBsaWdodHNcbiAgICogbmV2ZXIgZG93bmxvYWQgaXQuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3JlcXVlc3RMaWdodENsdXN0ZXJTeXN0ZW0oKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX19pc0Rlc3Ryb3llZCB8fCB0aGlzLl9fbGlnaHRDbHVzdGVyU3lzdGVtUHJvbWlzZSAhPSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW1Qcm9taXNlID0gaW1wb3J0KCcuLi9yZW5kZXJlci9saWdodENsdXN0ZXIvTGlnaHRDbHVzdGVyU3lzdGVtJylcbiAgICAgIC50aGVuKCh7IExpZ2h0Q2x1c3RlclN5c3RlbSB9KSA9PiB7XG4gICAgICAgIGlmICh0aGlzLl9faXNEZXN0cm95ZWQpIHtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbSA9IG5ldyBMaWdodENsdXN0ZXJTeXN0ZW0odGhpcyk7XG4gICAgICAgIHRoaXMuX19pc0xpZ2h0Q2x1c3RlclN5c3RlbUxvYWRlZCA9IHRydWU7XG4gICAgICB9KVxuICAgICAgLmNhdGNoKGVycm9yID0+IHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihgRmFpbGVkIHRvIGxvYWQgdGhlIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtOiAke2Vycm9yfWApO1xuICAgICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogV2FpdHMgZm9yIHRoZSByZWFsIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtLiBUZXN0cyBhbmQgYXBwbGljYXRpb25zIHRoYXQgbmVlZCBpdCBpbW1lZGlhdGVseSBjYWxsIHRoaXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgYXN5bmMgX2Vuc3VyZUxpZ2h0Q2x1c3RlclN5c3RlbSgpOiBQcm9taXNlPElMaWdodENsdXN0ZXJTeXN0ZW0+IHtcbiAgICB0aGlzLl9yZXF1ZXN0TGlnaHRDbHVzdGVyU3lzdGVtKCk7XG4gICAgYXdhaXQgdGhpcy5fX2xpZ2h0Q2x1c3RlclN5c3RlbVByb21pc2U7XG4gICAgcmV0dXJuIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW07XG4gIH1cblxuICAvKipcbiAgICogVGhlIHN5c3RlbSB0aGF0IGJ1aWxkcyB0aGUgbGlnaHQgbGlzdHMgb2YgQ2x1c3RlcmVkIEZvcndhcmQgcmVuZGVyaW5nLlxuICAgKi9cbiAgcHVibGljIGdldCBsaWdodENsdXN0ZXJTeXN0ZW0oKTogSUxpZ2h0Q2x1c3RlclN5c3RlbSB7XG4gICAgcmV0dXJuIHRoaXMuX19saWdodENsdXN0ZXJTeXN0ZW07XG4gIH1cblxuICBwdWJsaWMgZ2V0IG1hdGVyaWFsUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsUmVwb3NpdG9yeTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeSE7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5KCkge1xuICAgIHJldHVybiB0aGlzLl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gIH1cblxuICBwdWJsaWMgZ2V0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSE7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGR1bW15VGV4dHVyZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19kdW1teVRleHR1cmVzITtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgZW5naW5lU3RhdGUoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmVTdGF0ZTtcbiAgfVxuXG4gIHB1YmxpYyBnZXQgY29uZmlnKCkge1xuICAgIHJldHVybiB0aGlzLl9fY29uZmlnO1xuICB9XG5cbiAgLyoqXG4gICAqIEEgdmVyc2lvbiB0aGF0IGlzIGluY3JlbWVudGVkIHdoZW4gdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHdhcyB3cml0dGVuIG91dHNpZGUgdGhlIGNvbXBvbmVudCB1cGRhdGVcbiAgICogY291bnRzIHRoYXQgdGhlIHJlbmRlcmluZyBzdHJhdGVnaWVzIGNvbXBhcmUgKGUuZy4gdGhlIGppdHRlciBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nIG9yIHRoZSBwcmV2aW91c1xuICAgKiB3b3JsZCBtYXRyaWNlcyBpdCBrZWVwcykuIFRoZSBzdHJhdGVnaWVzIHJlLXVwbG9hZCB0aGUgR1BVIGluc3RhbmNlIGRhdGEgd2hlbiBpdCBjaGFuZ2VkLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXF1ZXN0cyBhbiB1cGxvYWQgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGluIHRoZSBuZXh0IHByZXJlbmRlciBzdGFnZS4gVW5saWtlIGEgY29tcG9uZW50IHVwZGF0ZSwgaXQgZG9lc1xuICAgKiBub3QgcmUtcnVuIHRoZSBsb2dpYyBzdGFnZSBvZiB0aGUgY29tcG9uZW50cy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfbWFya0dwdUluc3RhbmNlRGF0YURpcnR5KCk6IHZvaWQge1xuICAgIHRoaXMuX19ncHVJbnN0YW5jZURhdGFWZXJzaW9uKys7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgbW9ycGggd2VpZ2h0cyB1bmlmb3JtIGJ1ZmZlciBhbHNvIGhvbGRzIHRoZSBibGVuZCBzaGFwZSB3ZWlnaHRzIG9mIHRoZSBwcmV2aW91cyBmcmFtZSAoZm9yIHRoZVxuICAgKiBtb3Rpb24gdmVjdG9ycyBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nKS4gU2VlIGBCbGVuZFNoYXBlQ29tcG9uZW50Ll9nZXRNb3JwaFdlaWdodHNWZWM0Q291bnRgLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfaXNQcmV2aW91c01vcnBoV2VpZ2h0c0VuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYWtlcyB0aGUgbW9ycGggd2VpZ2h0cyB1bmlmb3JtIGJ1ZmZlciBob2xkIHRoZSBibGVuZCBzaGFwZSB3ZWlnaHRzIG9mIHRoZSBwcmV2aW91cyBmcmFtZSBhcyB3ZWxsLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIGNhbm5vdCBiZSB0dXJuZWQgb2ZmIGFnYWluOiB0aGUgc2hhZGVycyBjb21waWxlZCBhZnRlcndhcmRzIGRlY2xhcmUgdGhlIGxhcmdlciBidWZmZXIsIGFuZCB0aGV5IG11c3Qga2VlcFxuICAgKiB3b3JraW5nIHdpdGggaXQuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2VuYWJsZVByZXZpb3VzTW9ycGhXZWlnaHRzKCk6IHZvaWQge1xuICAgIHRoaXMuX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZCA9IHRydWU7XG4gIH1cblxuICBwdWJsaWMgZ2V0IGxvZ2dlcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2xvZ2dlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgcHJvZ3JhbSBjYWNoZSBmb3IgdGhpcyBlbmdpbmUgaW5zdGFuY2UuXG4gICAqIFRoaXMgY2FjaGUgbWFwcyBzaGFkZXIgdGV4dCB0byBjb21waWxlZCBzaGFkZXIgcHJvZ3JhbSBVSURzLlxuICAgKiBFYWNoIGVuZ2luZSBoYXMgaXRzIG93biBjYWNoZSB0byBwcmV2ZW50IGNyb3NzLWNvbnRhbWluYXRpb24gYmV0d2VlbiBXZWJHTCBjb250ZXh0cy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBwdWJsaWMgZ2V0IHNoYWRlclByb2dyYW1DYWNoZSgpOiBNYXA8c3RyaW5nLCBudW1iZXI+IHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlclByb2dyYW1DYWNoZTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBLFNBQVMsZUFBZTtBQUd4QixTQUFTLHlDQUF5QztBQU9sRCxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLHNCQUFzQjtBQUMvQixTQUFTLHFCQUFxQjtBQUM5QixTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLHlCQUF5QjtBQUNsQyxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLCtCQUErQjtBQUN4QyxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLGlDQUFpQztBQUMxQyxTQUFTLGNBQWM7QUFDdkIsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyw0QkFBNEI7QUFDckMsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyxnQkFBZ0I7QUFDekIsU0FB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V0FBTyxLQUFLSjtBQUFBLEVBQ2Q7QUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUF0Z0NhLFFBc0JKLG1CQUFtQjtBQXRCZixRQWdESWUsS0FBb0Msb0JBQUksSUFBSTtBQWhEaEQsUUFpRElWLEtBQWdCO0FBakRwQixRQXUzQmErQixLQUN0QjtBQXgzQkcsSUFBTSxTQUFOOyIsCiAgIm5hbWVzIjogWyJfX3JlbmRlckJhY2tlbmQiLCAiX19lbmdpbmVTdGF0ZSIsICJfX3JlbmRlclBhc3NUaWNrQ291bnQiLCAiX19hbmltYXRpb25GcmFtZUlkIiwgIl9fYXJncyIsICJfX2xpZ2h0Q2x1c3RlclN5c3RlbSIsICJfX2lzTGlnaHRDbHVzdGVyU3lzdGVtTG9hZGVkIiwgIl9faXNEZXN0cm95ZWQiLCAiX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RQcmltaXRpdmVDb3VudCIsICJfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2dwdUluc3RhbmNlRGF0YVZlcnNpb24iLCAiX19pc1ByZXZpb3VzTW9ycGhXZWlnaHRzRW5hYmxlZCIsICJfX3NoYWRlclByb2dyYW1DYWNoZSIsICJfX2dwdVRpbWVyRW5hYmxlZCIsICJfX2VuZ2luZVVpZCIsICJfX2NvbmZpZyIsICJfX2xvZ2dlciIsICJfX2VuZ2luZUNvdW50IiwgIl9fY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkiLCAiX19jb21wb25lbnRNZW1vcnlSZWdpc3RyeSIsICJfX2NvbXBvbmVudFJlcG9zaXRvcnkiLCAiX19lbnRpdHlSZXBvc2l0b3J5IiwgIl9fbWF0ZXJpYWxSZXBvc2l0b3J5IiwgIl9fbWVtb3J5TWFuYWdlciIsICJfX2luaXRYUlN5c3RlbXMiLCAiX19nbG9iYWxEYXRhUmVwb3NpdG9yeSIsICJfX2Vudmlyb25tZW50UmVwb3NpdG9yeSIsICJfX2VuZ2luZXMiLCAiX19yZW5kZXJMb29wRnVuYyIsICJfX2Rlc3Ryb3lSZXNvdXJjZXMiLCAiX19kdW1teVRleHR1cmVzIiwgIl9fd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5IiwgIl9fY2xlYW51cENvbXBvbmVudFJ1bnRpbWVIb29rcyIsICJfX2ZyYW1lUmVuZGVyZXIiLCAiX19leHByZXNzaW9uRm9yUHJvY2Vzc0F1dG8iLCAiX19yZW5kZXJQYXNzRm9yUHJvY2Vzc0F1dG8iLCAiX19nZXRBbmltYXRpb25GcmFtZU9iamVjdCIsICJfX2FuaW1hdGlvbkZyYW1lT2JqZWN0IiwgIl9fd2ViWFJTeXN0ZW0iLCAiX193ZWJBUlN5c3RlbSIsICJfX3Byb2Nlc3NDb21wb25lbnRSdW50aW1lSG9va3NCZWdpbkZyYW1lIiwgIl9fcHJvY2Vzc1N0YWdlcyIsICJfX2lzQ29tcG9uZW50UnVudGltZUhvb2tEaXJ0eSIsICJfX3Byb2Nlc3NDb21wb25lbnRSdW50aW1lSG9va3NNYXJrVXBkYXRlZCIsICJfX2Rpc3BsYXlSbkluZm8iLCAiX19yZWdpc3RlckNvcmVDb21wb25lbnRDbGFzc2VzIiwgImFkZEZlYXR1cmUiLCAiX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeSIsICJfX3hyTm90RW5hYmxlZE1lc3NhZ2UiLCAiX19saWdodENsdXN0ZXJTeXN0ZW1Qcm9taXNlIl0KfQo=
