import type { ObjectUID } from '../../types/CommonTypes';
import type { WebGLResourceRepository } from '../../webgl/resources/WebGLResourceRepository';
import type { WebGpuResourceRepository } from '../../webgpu/resources/WebGpuResourceRepository';
import type { WebARSystem } from '../../xr/WebARSystem';
import type { WebXRSystem } from '../../xr/WebXRSystem';
import { ComponentMemoryRegistry } from '../core/ComponentMemoryRegistry';
import { ComponentRepository } from '../core/ComponentRepository';
import { Config } from '../core/Config';
import { EntityRepository } from '../core/EntityRepository';
import { GlobalDataRepository } from '../core/GlobalDataRepository';
import { MemoryManager } from '../core/MemoryManager';
import { RnObject } from '../core/RnObject';
import { type RenderBackendEnum } from '../definitions/RenderBackend';
import { DummyTextures } from '../materials/core/DummyTextures';
import { MaterialRepository } from '../materials/core/MaterialRepository';
import { Vector4 } from '../math/Vector4';
import { Logger } from '../misc/Logger';
import { type ICGAPIResourceRepository } from '../renderer/CGAPIResourceRepository';
import { EnvironmentRepository } from '../renderer/EnvironmentRepository';
import { Expression } from '../renderer/Expression';
import { Frame } from '../renderer/Frame';
import type { ILightClusterSystem } from '../renderer/lightCluster/LightClusterSystemStub';
import { EngineState } from './EngineState';
/**
 * The argument type for Engine.init() method.
 */
interface EngineInitDescription {
    backend: RenderBackendEnum;
    canvas: HTMLCanvasElement;
    webglOption?: WebGLContextAttributes;
    notToDisplayRnInfoAtInit?: boolean;
    config?: Config;
    /**
     * Loads the WebXR/WebAR support (`engine.webXRSystem`, `engine.webARSystem`) during initialization.
     * Defaults to false for named imports, and to true when the default `Rn` namespace export is used.
     * It can also be enabled later with `await engine.enableXR()`.
     */
    xr?: boolean;
    /**
     * Gives the canvas a stencil buffer, which the materials' `renderState.stencil` uses. Defaults to false. On WebGPU
     * the canvas depth buffer becomes `'depth32float-stencil8'` (or `'depth24plus-stencil8'` where the adapter lacks the
     * `depth32float-stencil8` feature); on WebGL2 the context is created with `stencil: true`. Framebuffers get a stencil
     * buffer with a depth-stencil attachment (`TextureFormat.Depth24Stencil8` / `Depth32FStencil8`) instead, whatever
     * this option is; on WebGPU, `Depth32FStencil8` needs an adapter with the `depth32float-stencil8` feature (requested
     * whenever the adapter has it), while `Depth24Stencil8` works on every adapter.
     */
    stencil?: boolean;
}
/**
 * The engine class is the entry point of the Rhodonite library.
 *
 * @example
 * ```
 * const engine = await Rn.Engine.init({
 *   backend: Rn.RenderBackend.WebGL2,
 *   canvas: document.getElementById('world') as HTMLCanvasElement,
 * });
 *
 * ... (create something) ...
 *
 * engine.startRenderLoop((time, _myArg1, _myArg2) => {
 *   engine.process([expression]);
 * }, myArg1, myArg2);
 * ```
 */
export declare class Engine extends RnObject {
    private __expressionForProcessAuto?;
    private __renderPassForProcessAuto?;
    private __renderBackend;
    private __cgApiResourceRepository;
    private __webglResourceRepository?;
    private __webGpuResourceRepository?;
    private __engineState;
    private __renderPassTickCount;
    private __animationFrameId;
    /** The object (Window or XRSession) that owns the current animation frame callback. */
    private __animationFrameObject?;
    private __renderLoopFunc?;
    private __args;
    private __webXRSystem?;
    private __webARSystem?;
    /**
     * Whether `Engine.init` loads the XR support when `EngineInitDescription.xr` is omitted.
     * The default `Rn` namespace export sets it to true for compatibility.
     * @internal
     */
    static _loadXRByDefault: boolean;
    private __entityRepository;
    private __componentRepository;
    private __componentMemoryRegistry;
    private __memoryManager?;
    private __materialRepository;
    private __globalDataRepository;
    private __environmentRepository;
    private __lightClusterSystem;
    private __lightClusterSystemPromise?;
    private __isLightClusterSystemLoaded;
    private __isDestroyed;
    private __config;
    private __logger;
    private __dummyTextures?;
    private __lastCameraComponentsUpdateCount;
    private __lastTransformComponentsUpdateCount;
    private __lastPrimitiveCount;
    private __lastLightComponentsUpdateCount;
    private __gpuInstanceDataVersion;
    private __isPreviousMorphWeightsEnabled;
    /** Shader program cache map for this engine instance. Maps shader text to program UIDs. */
    private __shaderProgramCache;
    private __gpuTimerEnabled;
    /** Runs the Render stage; undefined for RenderBackend.None. */
    private __frameRenderer?;
    private static __engines;
    private static __engineCount;
    private __engineUid;
    private constructor();
    get engineUid(): number;
    static getEngine(objectUid: ObjectUID): Engine | undefined;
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
    destroy(): void;
    /**
     * Internal method that performs the actual resource cleanup.
     * Called after the render loop has fully stopped.
     */
    private __destroyResources;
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
    startRenderLoop(renderLoopFunc: (time: number, ...args: any[]) => void, ...args: any[]): void;
    private __getAnimationFrameObject;
    /**
     * Stops a existing render loop.
     */
    stopRenderLoop(): void;
    /**
     * Restart a render loop.
     */
    restartRenderLoop(): void;
    /**
     * A Simple version of process method
     *
     * @remarks
     * No need to create expressions and renderPasses and to register entities, etc...
     * It's suitable for simple use cases like sample apps.
     *
     * @param clearColor - color to clear the canvas
     */
    processAuto(clearColor?: Vector4): void;
    /**
     * A process method to render a scene
     *
     * @remarks
     * You need to call this method for rendering.
     *
     * @param frame/expression - a frame/expression object
     */
    process(frame: Frame): void;
    process(expressions: Expression[]): void;
    /**
     * Whether the GPU time of each process() call is measured.
     *
     * @remarks
     * Disabled by default. Measuring uses GPU timer queries (EXT_disjoint_timer_query_webgl2 in WebGL2, the
     * `timestamp-query` feature in WebGPU), which add a small overhead. See {@link gpuTimeMilliseconds}.
     */
    get gpuTimerEnabled(): boolean;
    set gpuTimerEnabled(flag: boolean);
    /**
     * Whether the GPU time can be measured in this environment.
     * Browsers may not expose GPU timer queries (e.g. for privacy reasons or on some platforms).
     */
    get isGpuTimerSupported(): boolean;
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
    get gpuTimeMilliseconds(): number | undefined;
    /**
     * The GPU time of each pass of the latest measured process() call, in milliseconds, keyed by the pass label.
     *
     * @remarks
     * WebGPU only. Undefined until a complete result is available, when {@link gpuTimerEnabled} is false, or
     * when the GPU timer is not supported. The labels are the labels of the GPU passes: the unique names of the
     * render passes, `DepthPrepass`, `LightClusterBuild`, and so on. Passes with the same label are summed.
     * Like {@link gpuTimeMilliseconds}, the value lags behind by a few frames.
     */
    get gpuPassTimesMilliseconds(): ReadonlyMap<string, number> | undefined;
    /**
     * Runs the process stages of the components. The frame renderer of the backend runs the Render stage; the
     * other stages run only when a component changed since the last frame, or when the frame renderer requires them.
     */
    private __processStages;
    private __processComponentRuntimeHooksBeginFrame;
    private __isComponentRuntimeHookDirty;
    private __processComponentRuntimeHooksMarkUpdated;
    private __cleanupComponentRuntimeHooks;
    static get processTime(): number;
    static get timeAtProcessBegin(): number;
    static get timeAtProcessEnd(): number;
    static createCamera(engine: Engine): void;
    private __displayRnInfo;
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
    private static __registerCoreComponentClasses;
    static init(desc: EngineInitDescription): Promise<Engine>;
    get renderBackend(): import("..").RenderBackendClass;
    resizeCanvas(width: number, height: number): void;
    getCanvasSize(): [number, number];
    getCurrentWebGLContextWrapper(): import("../..").WebGLContextWrapper | undefined;
    get entityRepository(): EntityRepository;
    get componentRepository(): ComponentRepository;
    get componentMemoryRegistry(): ComponentMemoryRegistry;
    /**
     * The WebXR (VR) system.
     * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
     */
    get webXRSystem(): WebXRSystem;
    /**
     * The WebAR system.
     * @throws If the XR support is not enabled (see {@link enableXR} and `EngineInitDescription.xr`)
     */
    get webARSystem(): WebARSystem;
    /** Whether the XR support (WebXR and WebAR systems) is enabled. */
    get isXREnabled(): boolean;
    /**
     * The WebXR system, or undefined when the XR support is not enabled.
     * Internal code uses it so that rendering without XR never needs the XR module.
     * @internal
     */
    get _webXRSystemIfEnabled(): WebXRSystem | undefined;
    /**
     * The WebAR system, or undefined when the XR support is not enabled.
     * @internal
     */
    get _webARSystemIfEnabled(): WebARSystem | undefined;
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
    enableXR(): Promise<WebXRSystem>;
    private __initXRSystems;
    private static readonly __xrNotEnabledMessage;
    get memoryManager(): MemoryManager;
    get globalDataRepository(): GlobalDataRepository;
    /**
     * The environment table: the image-based lighting environments of the render passes (see {@link Environment}).
     */
    get environmentRepository(): EnvironmentRepository;
    /**
     * Starts loading the light cluster system. Called when the first light is added; applications without lights
     * never download it.
     * @internal
     */
    _requestLightClusterSystem(): void;
    /**
     * Waits for the real light cluster system. Tests and applications that need it immediately call this.
     * @internal
     */
    _ensureLightClusterSystem(): Promise<ILightClusterSystem>;
    /**
     * The system that builds the light lists of Clustered Forward rendering.
     */
    get lightClusterSystem(): ILightClusterSystem;
    get materialRepository(): MaterialRepository;
    get webglResourceRepository(): WebGLResourceRepository;
    get cgApiResourceRepository(): ICGAPIResourceRepository;
    get webGpuResourceRepository(): WebGpuResourceRepository;
    get dummyTextures(): DummyTextures;
    get engineState(): EngineState;
    get config(): Config;
    /**
     * A version that is incremented when the GPU instance data was written outside the component update
     * counts that the rendering strategies compare (e.g. the jitter of temporal anti-aliasing or the previous
     * world matrices it keeps). The strategies re-upload the GPU instance data when it changed.
     *
     * @internal
     */
    get _gpuInstanceDataVersion(): number;
    /**
     * Requests an upload of the GPU instance data in the next prerender stage. Unlike a component update, it does
     * not re-run the logic stage of the components.
     *
     * @internal
     */
    _markGpuInstanceDataDirty(): void;
    /**
     * Whether the morph weights uniform buffer also holds the blend shape weights of the previous frame (for the
     * motion vectors of temporal anti-aliasing). See `BlendShapeComponent._getMorphWeightsVec4Count`.
     *
     * @internal
     */
    get _isPreviousMorphWeightsEnabled(): boolean;
    /**
     * Makes the morph weights uniform buffer hold the blend shape weights of the previous frame as well.
     *
     * @remarks
     * This cannot be turned off again: the shaders compiled afterwards declare the larger buffer, and they must keep
     * working with it.
     *
     * @internal
     */
    _enablePreviousMorphWeights(): void;
    get logger(): Logger;
    /**
     * Gets the shader program cache for this engine instance.
     * This cache maps shader text to compiled shader program UIDs.
     * Each engine has its own cache to prevent cross-contamination between WebGL contexts.
     * @internal
     */
    get shaderProgramCache(): Map<string, number>;
}
export {};
