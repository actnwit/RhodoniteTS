// src/foundation/renderer/pipelines/ForwardRenderPipeline.ts
import { CameraComponent } from "../../components/Camera/CameraComponent.js";
import { RaymarchingComponent } from "../../components/Raymarching/RaymarchingComponent.js";
import { RnObject } from "../../core/RnObject.js";
import {
  ComponentType,
  CompositionType,
  PixelFormat,
  ToneMappingType
} from "../../definitions/index.js";
import { ShaderSemantics } from "../../definitions/ShaderSemantics.js";
import { TextureFormat } from "../../definitions/TextureFormat.js";
import { TextureParameter } from "../../definitions/TextureParameter.js";
import { Bloom } from "../../helpers/BloomHelper.js";
import {
  collectRrnJson,
  createNodeBasedRaymarchingComponentShadowMaterial,
  createNodeBasedRaymarchingShadowMaterial,
  RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC
} from "../../helpers/materials/createNodeBasedRaymarchingMaterials.js";
import { createToneMappingMaterial } from "../../helpers/materials/createToneMappingMaterial.js";
import { RenderableHelper } from "../../helpers/RenderableHelper.js";
import { RenderPassHelper } from "../../helpers/RenderPassHelper.js";
import {
  ShadowSystem
} from "../../helpers/Shadow/ShadowSystem.js";
import { Scalar } from "../../math/Scalar.js";
import { Vector2 } from "../../math/Vector2.js";
import { Vector3 } from "../../math/Vector3.js";
import { Vector4 } from "../../math/Vector4.js";
import { MiscUtil } from "../../misc/index.js";
import { Is } from "../../misc/Is.js";
import { Logger } from "../../misc/Logger.js";
import { Err, Ok } from "../../misc/Result.js";
import { Sampler } from "../../textures/Sampler.js";
import { Expression } from "../Expression.js";
import { Frame } from "../Frame.js";
import { RenderPass } from "../RenderPass.js";
import { _getTemporalAACamera, TemporalAASystem } from "../TemporalAA/TemporalAASystem.js";
var RAYMARCHING_UNBOUNDED_AABB_MIN = Object.freeze(Vector3.fromCopy3(-1e20, -1e20, -1e20));
var RAYMARCHING_UNBOUNDED_AABB_MAX = Object.freeze(Vector3.fromCopy3(1e20, 1e20, 1e20));
var ForwardRenderPipeline = class extends RnObject {
  constructor(engine) {
    super();
    this.qm = 0;
    this.Ly = 0;
    this.IA = false;
    this.Nz = false;
    this.Iz = false;
    this.wA = false;
    this.JA = 1024;
    /**
     * The WebXR multiview mode the render targets were built for (`Config.multiViewForWebVR`).
     * The targets and the compiled shaders depend on it, so a change during a session rebuilds
     * them (see `__updateRenderTargetsForMultiViewModeChange`).
     */
    this.yA = false;
    /** main expressions */
    this.qi = [];
    this.jA = new Expression();
    this.Zz = [];
    this.AA = 0;
    this.BA = 1;
    this.CA = 1;
    this.DA = /* @__PURE__ */ new Map();
    /** Per-component raymarching materials and their buffer-less full-screen passes. */
    this.Jz = /* @__PURE__ */ new Map();
    this._z = /* @__PURE__ */ new Map();
    /** SID of the first per-component pass (it applies the per-frame shared material setup). */
    this.EA = -1;
    /** Cached world AABBs of the SDFs, used for ray interval clipping and scissors. */
    this.qA = /* @__PURE__ */ new Map();
    this.MA = ToneMappingType.GT_ToneMap;
    this.GA = [];
    this.NA = [];
    /** Point light paraboloid shadow materials, one front/back pair per shadow slot. */
    this.bA = /* @__PURE__ */ new Map();
    /** Whether the SDF shadow casters are split per component (mirrors the visible materials). */
    this.cA = false;
    /** Per-component regular (spot / directional) SDF shadow caster materials. */
    this.Uz = /* @__PURE__ */ new Map();
    /** Per shadow slot, per component paraboloid front/back SDF shadow caster materials. */
    this.dA = /* @__PURE__ */ new Map();
    this.c = engine;
    this.FA = new Bloom(engine);
  }
  /**
   * Destroys all allocated 3D API resources including frame buffers and textures.
   *
   * @remarks
   * This method is called internally during resize operations and cleanup.
   * It ensures proper resource management by releasing GPU memory.
   *
   * @internal
   */
  ZA() {
    if (this.Lz != null) {
      this.Lz.destroy3DAPIResources();
      this.Lz = void 0;
    }
    if (this.Tz != null) {
      this.Tz.destroy3DAPIResources();
      this.Tz = void 0;
    }
    if (this.Pz != null) {
      this.Pz.destroy3DAPIResources();
      this.Pz = void 0;
    }
    if (this.Oz != null) {
      this.Oz.destroy3DAPIResources();
      this.Oz = void 0;
    }
    if (this.Mz != null) {
      this.Mz.destroy3DAPIResources();
      this.Mz = void 0;
    }
    this.FA.destroy3DAPIResources();
    if (this.Hz != null) {
      this.Hz.destroy3DAPIResources();
      this.Hz = void 0;
    }
    this.Kz = void 0;
    this.kA = void 0;
    this.lA = void 0;
    this.mA = void 0;
    this.gA = void 0;
    this.iA = void 0;
    this.fA = void 0;
    this.Xz = void 0;
    this.aA = void 0;
    this.Sz = void 0;
    this.bA.clear();
    this.cA = false;
    this.Uz.clear();
    this.dA.clear();
    this._z.clear();
    this.qA.clear();
    this.DA.clear();
  }
  /**
   * Initializes the rendering pipeline with the specified configuration.
   *
   * @param canvasWidth - The width of the rendering canvas in pixels
   * @param canvasHeight - The height of the rendering canvas in pixels
   * @param options - Configuration options for the pipeline
   * @param options.isShadow - Whether to enable shadow mapping (default: false)
   * @param options.isBloom - Whether to enable bloom post-processing effect (default: false)
   * @param options.shadowMapSize - Size of the shadow map texture in pixels (default: 1024)
   * @param options.isSimple - Whether to use simplified rendering without post-processing (default: false)
   * @param options.isTemporalAA - Whether to enable temporal anti-aliasing (default: false). It replaces the 4x MSAA
   *   of the main render target: the camera projection is jittered by a sub-pixel offset every frame, and the frames
   *   are accumulated with motion vectors. Ignored in the simple mode and for WebXR multi-view rendering.
   *
   * @returns A Result indicating success or failure of the setup operation
   *
   * @remarks
   * This method must be called before using any other pipeline methods. It creates all necessary
   * frame buffers, render targets, and expressions based on the provided configuration.
   *
   * The method automatically detects WebXR capabilities and configures multi-view rendering
   * when appropriate for VR applications.
   *
   * @example
   * ```typescript
   * const result = await pipeline.setup(1920, 1080, {
   *   isShadow: true,
   *   isBloom: true,
   *   shadowMapSize: 2048
   * });
   *
   * if (result.isErr()) {
   *   console.error('Pipeline setup failed:', result.getErr());
   * }
   * ```
   */
  async setup(canvasWidth, canvasHeight, { isShadow = false, isBloom = false, shadowMapSize = 1024, isSimple = false, isTemporalAA = false } = {}) {
    this.qm = canvasWidth;
    this.Ly = canvasHeight;
    this.Nz = isBloom;
    this.IA = isShadow;
    this.Iz = isSimple;
    this.wA = isTemporalAA;
    this.JA = shadowMapSize;
    if (this.Kz != null) {
      return new Err({
        message: "Already setup",
        error: void 0
      });
    }
    const frame = new Frame();
    this.Kz = frame;
    if (!this.Iz) {
      const samplerForBackBuffer = new Sampler(this.c, {
        wrapS: TextureParameter.Repeat,
        wrapT: TextureParameter.Repeat,
        minFilter: TextureParameter.LinearMipmapLinear,
        magFilter: TextureParameter.Linear
      });
      samplerForBackBuffer.create();
      this.pA = samplerForBackBuffer;
      this._A(canvasWidth, canvasHeight);
      if (isShadow) {
        this.Qz = new ShadowSystem(this.c, shadowMapSize);
      }
      if (this.Mz != null && !MiscUtil.isMobile()) {
        this.kA = this.$A(this.Mz);
      }
      if (this.Lz != null) {
        this.zA = this.aB(
          this.Lz
        );
        this.lA = this.bB(this.Lz);
      }
      const mainFrameBufferResolve = this.cB();
      let toneMappingTargetRenderTargetTexture = mainFrameBufferResolve.getColorAttachedRenderTargetTexture(0);
      if (this.OA()) {
        this.Hz = new TemporalAASystem(
          this.c,
          canvasWidth,
          canvasHeight,
          mainFrameBufferResolve.getColorAttachedRenderTargetTexture(0)
        );
        toneMappingTargetRenderTargetTexture = this.Hz.outputTexture;
      }
      if (isBloom) {
        const textureToBloom = toneMappingTargetRenderTargetTexture;
        const { bloomExpression, bloomedRenderTarget } = this.FA.createBloomExpression({
          textureToBloom,
          parameters: {}
        });
        this.mA = bloomExpression;
        toneMappingTargetRenderTargetTexture = bloomedRenderTarget;
      }
      const toneMappingExpression = this.dB(toneMappingTargetRenderTargetTexture);
      this.gA = toneMappingExpression;
    }
    this.xA = this.eB();
    if (this.qi.length > 0) {
      this.setExpressions(this.qi);
    }
    const [raymarchingExpression, raymarchingRenderPass] = this.fB();
    this.Xz = raymarchingExpression;
    this.$z = raymarchingRenderPass;
    this.iA = this.gB();
    if (this.Yz != null) {
      this.fA.setBufferLessFullScreenRendering(this.Yz);
    }
    this.Rz();
    this.yA = this.PA();
    return new Ok();
  }
  /**
   * Whether WebXR is rendering with multiview (one multiview draw writes both eye layers).
   */
  PA() {
    var _a;
    const webXRSystem = this.c._webXRSystemIfEnabled;
    return ((_a = webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) != null ? _a : false) && webXRSystem.isMultiView();
  }
  /**
   * Rebuilds the render targets and invalidates the shaders when the WebXR multiview mode
   * changes during a session.
   *
   * The pipeline picks the multiview targets and the `WEBGL2_MULTI_VIEW` shader definitions
   * when it is set up. Without this rebuild, flipping `Config.multiViewForWebVR` while a
   * session is running keeps the single-display camera path: the scene is drawn once with
   * one eye's camera and both eyes show the same image.
   */
  QA() {
    const isMultiViewMode = this.PA();
    if (this.yA === isMultiViewMode) {
      return;
    }
    this.yA = isMultiViewMode;
    this.c.materialRepository._makeShaderInvalidateToAllMaterials();
    this.resize(this.qm, this.Ly);
  }
  /**
   * Gets the main frame buffer used for back buffer operations.
   *
   * @returns The frame buffer for back buffer operations, or undefined if not available
   *
   * @internal
   */
  HA() {
    if (this.Lz != null) {
      return this.eA;
    }
    return this.Mz;
  }
  /**
   * Gets the main frame buffer used for resolve operations.
   *
   * @returns The frame buffer for resolve operations, or undefined if not available
   *
   * @internal
   */
  cB() {
    if (this.Lz != null) {
      return this.Tz;
    }
    return this.Oz;
  }
  /**
   * Gets the main frame buffer used for rendering operations.
   *
   * @returns The main frame buffer, or undefined if not available
   *
   * @internal
   */
  hA() {
    var _a;
    if (this.Lz != null) {
      return this.Lz;
    }
    return (_a = this.Pz) != null ? _a : this.Oz;
  }
  /**
   * Whether temporal anti-aliasing is used: requested in setup, not in the simple mode, and not in WebXR mode
   * (the eye cameras are not jittered, and stereo rendering keeps MSAA).
   */
  OA() {
    var _a;
    if (!this.wA || this.Iz) {
      return false;
    }
    return !((_a = this.c._webXRSystemIfEnabled) == null ? void 0 : _a.isWebXRMode);
  }
  /**
   * Sets the expressions to be rendered by the pipeline.
   *
   * @param expressions - Array of expressions containing render passes and entities to render
   * @param options - Configuration options for expression setup
   * @param options.isTransmission - Whether to enable transmission rendering for transparent objects (default: true)
   *
   * @remarks
   * This method configures the expressions for both opaque and transparent rendering.
   * When transmission is enabled, transparent objects are rendered in a separate pass
   * to support advanced material effects like glass and water.
   *
   * The method automatically clones expressions for transparent rendering and configures
   * shadow expressions if shadow mapping is enabled.
   *
   * @example
   * ```typescript
   * const expressions = [sceneExpression, uiExpression];
   * pipeline.setExpressions(expressions, { isTransmission: true });
   * ```
   */
  setExpressions(expressions, options = {
    isTransmission: true
  }) {
    const expressionsTranslucent = expressions.map((expression) => expression.clone());
    this.hB(expressions, {
      isTransmission: options.isTransmission
    });
    if (options.isTransmission) {
      this.iB(expressionsTranslucent);
    }
    if (this.Qz != null) {
      const entities = this.qi.flatMap(
        (expression) => expression.renderPasses.flatMap((renderPass) => renderPass.entities)
      );
      this.GA = this.Qz.getExpressions(
        entities,
        this.RA(),
        this.SA()
      );
    }
    this.Rz();
  }
  setGizmoExpression(expression) {
    this.jA = expression;
  }
  /**
   * Starts the main rendering loop with the provided draw function.
   *
   * @param func - Function to be called each frame for rendering operations
   * @returns A Result indicating success or failure of starting the render loop
   *
   * @remarks
   * This method begins the continuous rendering loop using the system's render loop mechanism.
   * The provided function will be called every frame with the current frame object.
   *
   * The method automatically handles shadow system updates, expression management,
   * and frame processing.
   *
   * @example
   * ```typescript
   * const result = pipeline.startRenderLoop((frame) => {
   *   // Update scene
   *   engine.process(frame);
   *
   *   // Custom per-frame logic
   *   updateAnimations();
   *   handleInput();
   * });
   *
   * if (result.isErr()) {
   *   console.error('Failed to start render loop:', result.getRnError());
   * }
   * ```
   */
  startRenderLoop(func) {
    if (this.Kz == null) {
      return new Err({
        message: "not initialized.",
        error: void 0
      });
    }
    this.LA = func;
    this.Rz();
    this.c.startRenderLoop(() => {
      this.QA();
      const shadowSystem = this.Qz;
      if (shadowSystem != null) {
        const entities = this.NA;
        const additionalMaterials = this.RA();
        if (shadowSystem.isLightChanged()) {
          this.GA = shadowSystem.getExpressions(
            entities,
            additionalMaterials,
            this.SA()
          );
          this.Rz();
        }
        shadowSystem.setDepthBiasPV(entities, additionalMaterials);
      }
      this.jB();
      this.TA();
      func(this.Kz);
    });
    return new Ok();
  }
  /**
   * Executes a single frame render using the draw function provided to startRenderLoop.
   *
   * @remarks
   * This method allows manual control over frame rendering instead of using the automatic
   * render loop. It calls the draw function that was provided to startRenderLoop.
   *
   * @example
   * ```typescript
   * // Manual frame rendering
   * pipeline.draw();
   * ```
   */
  draw() {
    this.QA();
    this.TA();
    this.LA(this.Kz);
  }
  /**
   * Whether temporal anti-aliasing is enabled (requested in setup and supported by the current render targets).
   */
  get isTemporalAA() {
    return this.Hz != null;
  }
  /**
   * Discards the accumulated history of temporal anti-aliasing, so that the next frame does not blend with the
   * previous frames. Call it when the view changes discontinuously (e.g. a camera cut).
   */
  resetTemporalAAHistory() {
    var _a;
    (_a = this.Hz) == null ? void 0 : _a.resetHistory();
  }
  /**
   * The weight of the current frame in the temporal anti-aliasing blend for pixels that move by a pixel per frame
   * or more (0-1, default 0.1). Larger values react faster to changes and smooth less.
   */
  set temporalAACurrentFrameWeight(weight) {
    if (this.Hz != null) {
      this.Hz.currentFrameWeight = weight;
    }
  }
  get temporalAACurrentFrameWeight() {
    var _a, _b;
    return (_b = (_a = this.Hz) == null ? void 0 : _a.currentFrameWeight) != null ? _b : 0.1;
  }
  /**
   * The weight of the current frame in the temporal anti-aliasing blend for pixels that do not move (0-1, default
   * 0.04). Smaller values average more frames of the jitter sequence, which steadies the edges of still images;
   * slower pixels interpolate between this weight and {@link ForwardRenderPipeline.temporalAACurrentFrameWeight}.
   */
  set temporalAAStaticFrameWeight(weight) {
    if (this.Hz != null) {
      this.Hz.staticFrameWeight = weight;
    }
  }
  get temporalAAStaticFrameWeight() {
    var _a, _b;
    return (_b = (_a = this.Hz) == null ? void 0 : _a.staticFrameWeight) != null ? _b : 0.04;
  }
  /**
   * Sets the size of the variance clipping box of the temporal anti-aliasing history in standard deviations
   * (default 1). A large value effectively disables the clipping, which makes wrong motion vectors visible as
   * trails. For debugging.
   *
   * @internal
   */
  _setTemporalAAVarianceClipGamma(gamma) {
    if (this.Hz != null) {
      this.Hz.varianceClipGamma = gamma;
    }
  }
  /**
   * Jitters the camera and keeps the previous frame state for temporal anti-aliasing. Runs before Engine.process.
   */
  TA() {
    if (this.Hz == null) {
      return;
    }
    const renderPasses = this.qi.flatMap((expression) => expression.renderPasses);
    this.Hz.prepareFrame(_getTemporalAACamera(this.c, renderPasses));
  }
  /**
   * Requests a refresh of the shadow map expressions on the next frame.
   * This is useful when materials with shadow support have been changed or added
   * (e.g., applying a shader with ClassicShader node).
   *
   * @remarks
   * When a new material with shadow support is applied, this method should be called
   * to ensure the shadow textures are properly set on the new material.
   *
   * @example
   * ```typescript
   * // After changing a material to one with shadow support
   * pipeline.setNeedsShadowMapRefresh();
   * ```
   */
  setNeedsShadowMapRefresh() {
    var _a;
    (_a = this.Qz) == null ? void 0 : _a.setNeedsRefresh();
  }
  /**
   * Resizes the rendering pipeline to match new canvas dimensions.
   *
   * @param width - New width of the rendering canvas
   * @param height - New height of the rendering canvas
   * @returns A Result indicating success or failure of the resize operation
   *
   * @remarks
   * This method handles canvas resizing by destroying existing resources and recreating
   * them with the new dimensions. It automatically handles WebXR canvas sizing when
   * in VR mode.
   *
   * The method preserves all current pipeline settings (shadow, bloom, etc.) during resize.
   *
   * @example
   * ```typescript
   * window.addEventListener('resize', () => {
   *   const result = pipeline.resize(window.innerWidth, window.innerHeight);
   *   if (result.isErr()) {
   *     console.error('Resize failed:', result.getErr());
   *   }
   * });
   * ```
   */
  resize(width, height) {
    if (this.Kz == null) {
      return new Err({
        message: "not initialized.",
        error: void 0
      });
    }
    const webXRSystem = this.c._webXRSystemIfEnabled;
    if (Is.exist(webXRSystem) && (webXRSystem == null ? void 0 : webXRSystem.isWebXRMode)) {
      width = webXRSystem.getCanvasWidthForVr();
      height = webXRSystem.getCanvasHeightForVr();
    }
    if (width <= 0 || height <= 0) {
      let fallbackWidth = this.qm;
      let fallbackHeight = this.Ly;
      if (fallbackWidth <= 0 || fallbackHeight <= 0) {
        const [currentWidth, currentHeight] = this.c.getCanvasSize();
        fallbackWidth = currentWidth;
        fallbackHeight = currentHeight;
      }
      if (fallbackWidth <= 0 || fallbackHeight <= 0) {
        fallbackWidth = 1;
        fallbackHeight = 1;
      }
      Logger.default.warn(
        `ForwardRenderPipeline.resize received non-positive dimensions (${width}x${height}). Falling back to ${fallbackWidth}x${fallbackHeight}.`
      );
      width = fallbackWidth;
      height = fallbackHeight;
    }
    const savedRaymarchingMaterial = this.getRaymarchingMaterial();
    this.c.resizeCanvas(width, height);
    this.ZA();
    this.setup(width, height, {
      isShadow: this.IA,
      isBloom: this.Nz,
      shadowMapSize: this.JA,
      isSimple: this.Iz,
      isTemporalAA: this.wA
    });
    if (savedRaymarchingMaterial != null) {
      this.setRaymarchingMaterial(savedRaymarchingMaterial);
    }
    return new Ok();
  }
  /**
   * Sets the IBL (Image-Based Lighting) cube textures for realistic lighting.
   *
   * @param diffuse - Diffuse IBL cube texture for ambient lighting
   * @param specular - Specular IBL cube texture for reflections
   * @param sheen - Optional sheen IBL cube texture for fabric-like materials
   *
   * @remarks
   * IBL textures provide realistic lighting by using pre-computed environment maps.
   * The diffuse texture provides ambient lighting, while the specular texture provides
   * reflections and specular highlights.
   *
   * The sheen texture is optional and used for materials with fabric-like properties. Omitting it clears
   * a previously set sheen texture, so switching to an IBL without sheen falls back to the specular cube.
   *
   * @example
   * ```typescript
   * const diffuseCube = new Rn.CubeTexture();
   * diffuseCube.baseUriToLoad = './assets/ibl/diffuse/diffuse';
   * diffuseCube.hdriFormat = Rn.HdriFormat.RGBE_PNG;
   *
   * const specularCube = new Rn.CubeTexture();
   * specularCube.baseUriToLoad = './assets/ibl/specular/specular';
   * specularCube.hdriFormat = Rn.HdriFormat.RGBE_PNG;
   * specularCube.mipmapLevelNumber = 10;
   *
   * pipeline.setIBLTextures(diffuseCube, specularCube);
   * ```
   */
  setIBLTextures(diffuse, specular, sheen) {
    this.nA = diffuse;
    this.oA = specular;
    this.Wz = sheen;
    this.UA();
    this.VA();
    this.Vz();
    this.Rz();
  }
  /**
   * Gets the initial expression used for buffer clearing and setup.
   *
   * @returns The initial expression, or undefined if not available
   *
   * @remarks
   * The initial expression is automatically created during setup and handles
   * clearing of color and depth buffers before main rendering begins.
   */
  getInitialExpression() {
    return this.xA;
  }
  /**
   * Sets the material used to draw the screen-space background.
   *
   * The material is rendered by a buffer-less full-screen pass (typically created with
   * `createEnvConstantScreenSpaceMaterial`) before the shadow, raymarching and opaque
   * expressions. The pass has depth test and depth write disabled, so the background
   * never occludes scene objects and does not depend on the camera's near / far planes,
   * frustum culling or any mesh scale.
   *
   * The material can be set before or after `setup()`. Call {@link removeBackgroundMaterial}
   * to stop drawing the background.
   *
   * @param material - The background material
   *
   * @example
   * ```ts
   * const backgroundMaterial = Rn.MaterialHelper.createEnvConstantScreenSpaceMaterial(engine);
   * backgroundMaterial.setTextureParameter('colorEnvTexture', environmentCubeTexture, sampler);
   * pipeline.setBackgroundMaterial(backgroundMaterial);
   * ```
   */
  setBackgroundMaterial(material) {
    var _a;
    this.Yz = material;
    (_a = this.fA) == null ? void 0 : _a.setBufferLessFullScreenRendering(material);
    if (this.Kz != null) {
      this.Rz();
    }
  }
  /**
   * Gets the material used to draw the screen-space background.
   *
   * @returns The background material, or undefined when no background is drawn
   */
  getBackgroundMaterial() {
    return this.Yz;
  }
  /**
   * Stops drawing the screen-space background.
   *
   * The material itself is not destroyed; the caller keeps ownership of it.
   */
  removeBackgroundMaterial() {
    this.Yz = void 0;
    if (this.Kz != null) {
      this.Rz();
    }
  }
  /**
   * Gets the tone mapping expression used for HDR to LDR conversion.
   *
   * @returns The tone mapping expression, or undefined if not available
   *
   * @remarks
   * The tone mapping expression is created during setup when not in simple mode.
   * It handles the conversion from high dynamic range rendering to low dynamic range
   * output suitable for display devices.
   */
  getToneMappingExpression() {
    return this.gA;
  }
  /**
   * Sets the contribution factor for diffuse IBL lighting.
   *
   * @param value - Contribution factor (0.0 to 1.0 or higher for over-exposure effects)
   *
   * @remarks
   * This method controls how much the diffuse IBL texture contributes to the final lighting.
   * A value of 0.0 disables diffuse IBL, while 1.0 provides full contribution.
   * Values greater than 1.0 can be used for artistic over-exposure effects.
   *
   * @example
   * ```typescript
   * // Reduce ambient lighting
   * pipeline.setDiffuseIBLContribution(0.5);
   *
   * // Disable diffuse IBL
   * pipeline.setDiffuseIBLContribution(0.0);
   *
   * // Over-expose for artistic effect
   * pipeline.setDiffuseIBLContribution(2.0);
   * ```
   */
  setDiffuseIBLContribution(value) {
    this.BA = value;
    this.Vz();
    for (const expression of this.qi) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.diffuseCubeMapContribution = value;
          }
        }
      }
    }
    for (const expression of this.Zz) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.diffuseCubeMapContribution = value;
          }
        }
      }
    }
  }
  /**
   * Sets the contribution factor for specular IBL reflections.
   *
   * @param value - Contribution factor (0.0 to 1.0 or higher for over-exposure effects)
   *
   * @remarks
   * This method controls how much the specular IBL texture contributes to reflections
   * and specular highlights. A value of 0.0 disables specular IBL, while 1.0 provides
   * full contribution. Values greater than 1.0 can create over-exposed reflections.
   *
   * @example
   * ```typescript
   * // Subtle reflections
   * pipeline.setSpecularIBLContribution(0.3);
   *
   * // No reflections
   * pipeline.setSpecularIBLContribution(0.0);
   *
   * // Enhanced reflections
   * pipeline.setSpecularIBLContribution(1.5);
   * ```
   */
  setSpecularIBLContribution(value) {
    this.CA = value;
    this.Vz();
    for (const expression of this.qi) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.specularCubeMapContribution = value;
          }
        }
      }
    }
    for (const expression of this.Zz) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.specularCubeMapContribution = value;
          }
        }
      }
    }
  }
  /**
   * Sets the rotation of the IBL environment in radians.
   *
   * @param radian - Rotation angle in radians
   *
   * @remarks
   * This method allows rotating the IBL environment to match the desired lighting
   * direction. This is useful when the IBL doesn't align with the scene's lighting
   * requirements or for artistic control over the environment lighting.
   *
   * @example
   * ```typescript
   * // Rotate IBL by 90 degrees
   * pipeline.setIBLRotation(Math.PI / 2);
   *
   * // Rotate IBL by 180 degrees
   * pipeline.setIBLRotation(Math.PI);
   *
   * // Animate IBL rotation
   * let rotation = 0;
   * setInterval(() => {
   *   rotation += 0.01;
   *   pipeline.setIBLRotation(rotation);
   * }, 16);
   * ```
   */
  setIBLRotation(radian) {
    this.AA = radian;
    this.Vz();
    for (const expression of this.qi) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.rotationOfCubeMap = radian;
          }
        }
      }
    }
  }
  /**
   * Internal method to configure expressions for opaque and blended rendering.
   *
   * @param expressions - Array of expressions to configure
   * @param options - Configuration options
   * @param options.isTransmission - Whether transmission rendering is enabled
   *
   * @internal
   */
  hB(expressions, options = {
    isTransmission: true
  }) {
    for (const expression of expressions) {
      for (const rp of expression.renderPasses) {
        rp.setToRenderOpaquePrimitives(true);
        rp.setToRenderBlendWithZWritePrimitives(true);
        rp.setToRenderBlendWithoutZWritePrimitives(true);
        if (options.isTransmission) {
          rp.setToRenderTranslucentPrimitives(false);
        } else {
          rp.setToRenderTranslucentPrimitives(true);
        }
        rp.toClearDepthBuffer = false;
        if (!this.Iz) {
          const mainFrameBuffer = this.hA();
          if (mainFrameBuffer != null) {
            rp.setFramebuffer(mainFrameBuffer);
            if (this.Pz != null) {
              rp.setResolveFramebuffer(this.Oz);
              rp.setResolveFramebuffer2(this.Mz);
            } else if (this.Lz == null) {
              rp.setResolveFramebuffer(void 0);
              rp.setResolveFramebuffer2(this.Mz);
            }
          }
        }
      }
    }
    this.qi = expressions;
    this.UA();
  }
  /**
   * Internal method to configure expressions specifically for transparent object transmission.
   *
   * @param expressions - Array of expressions to configure for transmission
   *
   * @remarks
   * This method sets up expressions for rendering transparent objects with transmission
   * effects like glass and water. It configures back buffer access for refraction effects.
   *
   * @internal
   */
  iB(expressions) {
    for (const expression of expressions) {
      expression.tryToSetUniqueName("modelTransparentForTransmission", true);
      for (const rp of expression.renderPasses) {
        rp.setToRenderOpaquePrimitives(false);
        rp.setToRenderTranslucentPrimitives(true);
        rp.setToRenderBlendWithZWritePrimitives(false);
        rp.setToRenderBlendWithoutZWritePrimitives(false);
        rp.toClearDepthBuffer = false;
        rp.toClearColorBuffer = false;
        if (!this.Iz) {
          rp.setFramebuffer(this.hA());
          if (this.Pz != null) {
            rp.setResolveFramebuffer(this.Oz);
          } else {
            rp.setResolveFramebuffer(void 0);
          }
          for (const entity of rp.entities) {
            const meshComponent = entity.tryToGetMesh();
            if (Is.exist(meshComponent)) {
              const mesh = meshComponent.mesh;
              if (Is.exist(mesh)) {
                for (let i = 0; i < mesh.getPrimitiveNumber(); i++) {
                  const primitive = mesh.getPrimitiveAt(i);
                  primitive.material.setTextureParameter(
                    "backBufferTexture",
                    this.HA().getColorAttachedRenderTargetTexture(0),
                    this.pA
                  );
                }
              }
            }
          }
        }
      }
    }
    this.Zz = expressions;
    this.VA();
  }
  /**
   * Refreshes the back buffer texture on all transparent materials.
   * This is useful when materials are dynamically changed and need to have
   * the back buffer texture re-applied for transmission rendering.
   *
   * Call this method after changing materials on entities that use transmission
   * to ensure the back buffer texture is properly set.
   */
  refreshBackBufferTextureOnTransparentMaterials() {
    var _a;
    if (this.Iz) {
      return;
    }
    const backBufferTexture = (_a = this.HA()) == null ? void 0 : _a.getColorAttachedRenderTargetTexture(0);
    const sampler = this.pA;
    if (backBufferTexture == null || sampler == null) {
      return;
    }
    for (const expression of this.Zz) {
      for (const rp of expression.renderPasses) {
        for (const entity of rp.entities) {
          const meshComponent = entity.tryToGetMesh();
          if (Is.exist(meshComponent)) {
            const mesh = meshComponent.mesh;
            if (Is.exist(mesh)) {
              for (let i = 0; i < mesh.getPrimitiveNumber(); i++) {
                const primitive = mesh.getPrimitiveAt(i);
                primitive.material.setTextureParameter("backBufferTexture", backBufferTexture, sampler);
              }
            }
          }
        }
      }
    }
  }
  /**
   * Creates and configures the initial expression for buffer clearing.
   *
   * @returns The configured initial expression
   *
   * @internal
   */
  eB() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Initial", true);
    const initialRenderPass = new RenderPass(this.c);
    initialRenderPass.clearColor = Vector4.fromCopyArray4([0, 0, 0, 0]);
    initialRenderPass.toClearColorBuffer = true;
    initialRenderPass.toClearDepthBuffer = true;
    initialRenderPass.isOutputForVr = true;
    initialRenderPass.tryToSetUniqueName("InitialRenderPass", true);
    expression.addRenderPasses([initialRenderPass]);
    if (!this.Iz) {
      const initialRenderPassForFrameBuffer = new RenderPass(this.c);
      initialRenderPassForFrameBuffer.clearColor = Vector4.fromCopyArray4([0, 0, 0, 0]);
      initialRenderPassForFrameBuffer.toClearColorBuffer = true;
      initialRenderPassForFrameBuffer.toClearDepthBuffer = true;
      initialRenderPassForFrameBuffer.setFramebuffer(this.hA());
      initialRenderPassForFrameBuffer.tryToSetUniqueName("InitialRenderPassForFrameBuffer", true);
      expression.addRenderPasses([initialRenderPassForFrameBuffer]);
    }
    return expression;
  }
  /**
   * Creates render targets and frame buffers based on canvas dimensions and WebXR support.
   *
   * @param canvasWidth - Width of the canvas
   * @param canvasHeight - Height of the canvas
   *
   * @remarks
   * This method automatically detects WebXR multi-view support and creates appropriate
   * render targets. For VR, it creates texture arrays for multi-view rendering.
   * For regular rendering, it creates MSAA frame buffers with resolve targets.
   *
   * @internal
   */
  _A(canvasWidth, canvasHeight) {
    const webXRSystem = this.c._webXRSystemIfEnabled;
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    if (Is.exist(webXRSystem) && (webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && cgApiResourceRepository.isSupportMultiViewVRRendering(this.c)) {
      const framebufferMultiView = RenderableHelper.createFrameBufferTextureArrayForMultiView(this.c, {
        width: canvasWidth / 2,
        height: canvasHeight,
        arrayLength: 2,
        level: 0,
        internalFormat: this.Nz ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8,
        format: this.Nz ? PixelFormat.RGB : PixelFormat.RGBA,
        type: this.Nz ? ComponentType.Float : ComponentType.UnsignedByte
      });
      framebufferMultiView.tryToSetUniqueName("FramebufferTargetOfToneMappingMultiView", true);
      const framebufferMultiViewBlit = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.Nz ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      framebufferMultiViewBlit.tryToSetUniqueName("FramebufferTargetOfToneMappingMultiViewBlit", true);
      const framebufferMultiViewBlitBackBuffer = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.Nz ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      framebufferMultiViewBlitBackBuffer.tryToSetUniqueName(
        "FramebufferTargetOfToneMappingMultiViewBlitBackBuffer",
        true
      );
      this.Lz = framebufferMultiView;
      this.Tz = framebufferMultiViewBlit;
      this.eA = framebufferMultiViewBlitBackBuffer;
      this.Pz = void 0;
      this.Oz = void 0;
      this.Mz = void 0;
    } else {
      console.log(`canvasWidth: ${canvasWidth}, canvasHeight: ${canvasHeight}`);
      let framebufferMsaa;
      if (!this.OA()) {
        framebufferMsaa = RenderableHelper.createFrameBufferMSAA(this.c, {
          width: canvasWidth,
          height: canvasHeight,
          colorBufferNum: 1,
          colorFormats: [this.Nz ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
          sampleCountMSAA: 4,
          depthBufferFormat: TextureFormat.Depth32F
        });
        framebufferMsaa.tryToSetUniqueName("FramebufferTargetOfToneMappingMsaa", true);
      }
      const framebufferResolve = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.Nz ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: true,
        depthTextureFormat: TextureFormat.Depth32F
      });
      framebufferResolve.tryToSetUniqueName("FramebufferTargetOfToneMappingResolve", true);
      const framebufferResolveForReference = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.Nz ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      framebufferResolveForReference.tryToSetUniqueName("FramebufferTargetOfToneMappingResolveForReference", true);
      this.Lz = void 0;
      this.Tz = void 0;
      this.eA = void 0;
      this.Pz = framebufferMsaa;
      this.Oz = framebufferResolve;
      this.Mz = framebufferResolveForReference;
    }
  }
  /**
   * Sets up an expression for generating mipmaps on resolve frame buffers.
   *
   * @param resolveFramebuffer2 - The frame buffer to generate mipmaps for
   * @returns The configured mipmap generation expression
   *
   * @internal
   */
  $A(resolveFramebuffer2) {
    const expression = new Expression();
    expression.tryToSetUniqueName("GenerateMipmaps", true);
    const renderPass = new RenderPass(this.c);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("GenerateMipmaps", true);
    renderPass.toClearDepthBuffer = false;
    renderPass.setPostRenderFunction(function() {
      const renderTargetTexture = resolveFramebuffer2.getColorAttachedRenderTargetTexture(0);
      renderTargetTexture.generateMipmaps();
    });
    return expression;
  }
  /**
   * Sets up an expression for blitting multi-view rendering to back buffer.
   *
   * @param multiViewFrameBuffer - The multi-view frame buffer to blit from
   * @returns The configured blit expression
   *
   * @internal
   */
  aB(multiViewFrameBuffer) {
    const expression = new Expression();
    expression.tryToSetUniqueName("MultiViewBlitBackBuffer", true);
    const renderPass = new RenderPass(this.c);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("MultiViewBlitBackBuffer", true);
    renderPass.toClearDepthBuffer = false;
    renderPass.setPostRenderFunction(() => {
      if (this.eA != null && !MiscUtil.isMobile()) {
        const texture = this.eA.colorAttachments[0];
        multiViewFrameBuffer.colorAttachments[0].blitToTexture2dFromTexture2dArrayFake(
          texture
        );
        texture.generateMipmaps();
      }
    });
    return expression;
  }
  /**
   * Sets up an expression for blitting multi-view rendering results.
   *
   * @param multiViewFrameBuffer - The multi-view frame buffer to blit from
   * @returns The configured blit expression
   *
   * @internal
   */
  bB(multiViewFrameBuffer) {
    const expression = new Expression();
    expression.tryToSetUniqueName("MultiViewBlit", true);
    const renderPass = new RenderPass(this.c);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("MultiViewBlit", true);
    renderPass.toClearDepthBuffer = false;
    renderPass.setPostRenderFunction(() => {
      if (this.Tz != null) {
        const texture = this.Tz.colorAttachments[0];
        multiViewFrameBuffer.colorAttachments[0].blitToTexture2dFromTexture2dArrayFake(
          texture
        );
      }
    });
    return expression;
  }
  /**
   * Sets up the tone mapping expression for HDR to LDR conversion.
   *
   * @param toneMappingTargetRenderTargetTexture - The render target texture to apply tone mapping to
   * @returns The configured tone mapping expression
   *
   * @remarks
   * This method creates both regular and VR-specific tone mapping render passes.
   * The tone mapping converts high dynamic range rendering results to low dynamic range
   * output suitable for display devices.
   *
   * @internal
   */
  dB(toneMappingTargetRenderTargetTexture) {
    const expressionToneMappingEffect = new Expression();
    const materialToneMapping = createToneMappingMaterial(this.c);
    this.KA = materialToneMapping;
    this.setToneMappingType(this.MA);
    const renderPassToneMapping = RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
      this.c,
      materialToneMapping,
      toneMappingTargetRenderTargetTexture
    );
    renderPassToneMapping.tryToSetUniqueName("renderPassToneMapping", true);
    renderPassToneMapping.toClearColorBuffer = false;
    renderPassToneMapping.toClearDepthBuffer = false;
    renderPassToneMapping.isDepthTest = false;
    renderPassToneMapping.clearColor = Vector4.fromCopyArray4([0, 0, 0, 0]);
    renderPassToneMapping.isVrRendering = false;
    renderPassToneMapping.isOutputForVr = false;
    const renderPassToneMappingVr = RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
      this.c,
      materialToneMapping,
      toneMappingTargetRenderTargetTexture
    );
    renderPassToneMappingVr.tryToSetUniqueName("renderPassToneMappingVr", true);
    renderPassToneMappingVr.toClearColorBuffer = false;
    renderPassToneMappingVr.toClearDepthBuffer = false;
    renderPassToneMappingVr.isDepthTest = false;
    renderPassToneMappingVr.clearColor = Vector4.fromCopyArray4([0, 0, 0, 0]);
    renderPassToneMappingVr.isVrRendering = false;
    renderPassToneMappingVr.isOutputForVr = true;
    expressionToneMappingEffect.addRenderPasses([renderPassToneMapping, renderPassToneMappingVr]);
    return expressionToneMappingEffect;
  }
  /**
   * Creates a frame buffer for depth moment shadow mapping.
   *
   * @param shadowMapSize - Size of the shadow map in pixels
   * @returns The configured depth moment frame buffer
   *
   * @internal
   */
  wB(shadowMapSize) {
    return RenderableHelper.createFrameBuffer(this.c, {
      width: shadowMapSize,
      height: shadowMapSize,
      textureNum: 1,
      textureFormats: [TextureFormat.RG32F],
      createDepthBuffer: true,
      depthTextureFormat: TextureFormat.Depth32F
    });
  }
  /**
   * Internal method to apply IBL textures to all expressions.
   *
   * @internal
   */
  UA() {
    for (const expression of this.qi) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.setIBLCubeMap(
              this.nA,
              this.oA,
              this.Wz
            );
          }
        }
      }
    }
  }
  /**
   * Internal method to apply IBL textures to transparent-only expressions.
   *
   * @internal
   */
  VA() {
    for (const expression of this.Zz) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.setIBLCubeMap(
              this.nA,
              this.oA,
              this.Wz
            );
          }
        }
      }
    }
  }
  /**
   * Sets the tone mapping algorithm used for HDR to LDR conversion.
   *
   * @param type - The tone mapping algorithm to use
   *
   * @remarks
   * Tone mapping is essential for converting high dynamic range rendering results
   * to low dynamic range output that can be displayed on standard monitors.
   *
   * Available tone mapping algorithms:
   * - KhronosPbrNeutral: Khronos PBR neutral tone mapping
   * - Reinhard: Classic Reinhard tone mapping
   * - GT_ToneMap: GT tone mapping (default)
   * - ACES_Narkowicz: ACES tone mapping by Narkowicz
   * - ACES_Hill: ACES tone mapping by Hill
   * - ACES_Hill_Exposure_Boost: ACES Hill with exposure boost
   *
   * @example
   * ```typescript
   * // Use ACES tone mapping for cinematic look
   * pipeline.setToneMappingType(Rn.ToneMappingType.ACES_Hill);
   *
   * // Use Reinhard for classic look
   * pipeline.setToneMappingType(Rn.ToneMappingType.Reinhard);
   *
   * // Use Khronos PBR neutral for accurate colors
   * pipeline.setToneMappingType(Rn.ToneMappingType.KhronosPbrNeutral);
   * ```
   */
  setToneMappingType(type) {
    const toneMappingMaterial = this.KA;
    if (toneMappingMaterial == null) {
      return;
    }
    this.MA = type;
    toneMappingMaterial.removeShaderDefine("RN_USE_KHRONOS_PBR_NEUTRAL");
    toneMappingMaterial.removeShaderDefine("RN_USE_REINHARD");
    toneMappingMaterial.removeShaderDefine("RN_USE_GT_TONEMAP");
    toneMappingMaterial.removeShaderDefine("RN_USE_ACES_NARKOWICZ");
    toneMappingMaterial.removeShaderDefine("RN_USE_ACES_HILL");
    toneMappingMaterial.removeShaderDefine("RN_USE_ACES_HILL_EXPOSURE_BOOST");
    if (type === ToneMappingType.KhronosPbrNeutral) {
      toneMappingMaterial.addShaderDefine("RN_USE_KHRONOS_PBR_NEUTRAL");
    } else if (type === ToneMappingType.Reinhard) {
      toneMappingMaterial.addShaderDefine("RN_USE_REINHARD");
    } else if (type === ToneMappingType.GT_ToneMap) {
      toneMappingMaterial.addShaderDefine("RN_USE_GT_TONEMAP");
    } else if (type === ToneMappingType.ACES_Narkowicz) {
      toneMappingMaterial.addShaderDefine("RN_USE_ACES_NARKOWICZ");
    } else if (type === ToneMappingType.ACES_Hill) {
      toneMappingMaterial.addShaderDefine("RN_USE_ACES_HILL");
    } else if (type === ToneMappingType.ACES_Hill_Exposure_Boost) {
      toneMappingMaterial.addShaderDefine("RN_USE_ACES_HILL_EXPOSURE_BOOST");
    }
  }
  fB() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Raymarching", true);
    const renderPass = new RenderPass(this.c);
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = true;
    this.WA(renderPass);
    renderPass.setPreRenderFunction(() => this.kB(renderPass));
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("Raymarching", true);
    return [expression, renderPass];
  }
  /**
   * Creates the screen-space background expression.
   *
   * The background is drawn by a buffer-less full-screen pass before the shadow,
   * raymarching and opaque expressions, with depth test and depth write disabled.
   * It therefore has no depth: scene geometry and SDFs always composite over it,
   * regardless of their distance from the camera.
   */
  gB() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Background", true);
    const renderPass = new RenderPass(this.c);
    renderPass.tryToSetUniqueName("Background", true);
    renderPass.toClearColorBuffer = false;
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = false;
    renderPass.depthWriteMask = false;
    renderPass.isVrRendering = true;
    this.XA(renderPass);
    this.fA = renderPass;
    expression.addRenderPasses([renderPass]);
    return expression;
  }
  /**
   * Points a buffer-less full-screen pass at the pipeline's main render targets, including
   * the MSAA resolve targets the transmission pass and mipmap generation read.
   */
  XA(renderPass) {
    var _a;
    const mainFrameBuffer = this.hA();
    renderPass.setFramebuffer(mainFrameBuffer);
    if (mainFrameBuffer != null && this.Pz != null) {
      renderPass.setResolveFramebuffer(this.Oz);
      renderPass.setResolveFramebuffer2((_a = this.Mz) != null ? _a : void 0);
    } else {
      renderPass.setResolveFramebuffer(void 0);
      renderPass.setResolveFramebuffer2(mainFrameBuffer != null ? this.Mz : void 0);
    }
  }
  /**
   * Points a buffer-less raymarching pass at the pipeline's render targets, including
   * the MSAA resolve targets the transmission pass and mipmap generation read.
   */
  WA(renderPass) {
    this.XA(renderPass);
  }
  /**
   * Per-frame setup of the legacy merged raymarching pass.
   *
   * The merged material evaluates every component's graph in one distance function,
   * so the object id and world matrix uniforms are postfixed with the component SID,
   * and the march is clipped to the union of all component AABBs.
   *
   * @param renderPass - The legacy raymarching pass
   */
  kB(renderPass) {
    this.Vz();
    this.rA();
    const material = renderPass.material;
    if (material == null) {
      return;
    }
    const raymarchingComponents = this.c.componentRepository.getComponentsWithType(
      RaymarchingComponent
    );
    let unionMinX = Number.POSITIVE_INFINITY;
    let unionMinY = Number.POSITIVE_INFINITY;
    let unionMinZ = Number.POSITIVE_INFINITY;
    let unionMaxX = Number.NEGATIVE_INFINITY;
    let unionMaxY = Number.NEGATIVE_INFINITY;
    let unionMaxZ = Number.NEGATIVE_INFINITY;
    let unionable = raymarchingComponents.length > 0;
    for (const raymarchingComponent of raymarchingComponents) {
      const sceneGraph = raymarchingComponent.entity.tryToGetSceneGraph();
      if (sceneGraph != null) {
        material.setParameter(`worldMatrix_${raymarchingComponent.componentSID}`, sceneGraph.matrixInner);
        material.setParameter(
          `raymarchObjectId_${raymarchingComponent.componentSID}`,
          Scalar.fromCopyNumber(raymarchingComponent.componentSID)
        );
      }
      const aabb = this.sA(raymarchingComponent);
      if (aabb == null) {
        unionable = false;
        continue;
      }
      unionMinX = Math.min(unionMinX, aabb.min.x);
      unionMinY = Math.min(unionMinY, aabb.min.y);
      unionMinZ = Math.min(unionMinZ, aabb.min.z);
      unionMaxX = Math.max(unionMaxX, aabb.max.x);
      unionMaxY = Math.max(unionMaxY, aabb.max.y);
      unionMaxZ = Math.max(unionMaxZ, aabb.max.z);
    }
    if (unionable) {
      material.setParameter("raymarchAabbMin", Vector3.fromCopy3(unionMinX, unionMinY, unionMinZ));
      material.setParameter("raymarchAabbMax", Vector3.fromCopy3(unionMaxX, unionMaxY, unionMaxZ));
    } else {
      material.setParameter("raymarchAabbMin", RAYMARCHING_UNBOUNDED_AABB_MIN);
      material.setParameter("raymarchAabbMax", RAYMARCHING_UNBOUNDED_AABB_MAX);
    }
  }
  /**
   * Assigns the raymarching material of a single component.
   *
   * The pipeline renders one buffer-less full-screen pass per materialized component
   * (in component SID order) with depth test and depth write enabled, so the nearest
   * SDF wins per pixel. Each material only contains that component's graph: uniforms
   * and textures are not shared or postfixed, and the texture-slot limit applies per
   * component instead of to the merged graph of every component.
   *
   * When at least one component material is assigned, the legacy merged raymarching
   * material ({@link setRaymarchingMaterial}) is ignored.
   *
   * The pass clips its march to the component's world AABB. Call
   * `component.invalidateAABB()` when the SDF's size changes through material uniform
   * values (the editor does this for its uniform controls) so the cached bounds, the
   * ray interval and the scissor rectangle stay current.
   *
   * @param component - The component the material belongs to
   * @param material - The material, typically from
   * `createNodeBasedRaymarchingComponentMaterial`
   */
  setRaymarchingComponentMaterial(component, material) {
    var _a;
    this.Jz.set(component.componentSID, material);
    this.Vz();
    this.rA();
    (_a = this.Qz) == null ? void 0 : _a.applyShadowParametersToMaterials([material]);
    this.refreshRaymarchingShadowMaterial();
    if (this.Kz != null) {
      this.Rz();
    }
  }
  /**
   * Gets the raymarching material assigned to a component.
   * @param component - The component whose material is requested
   */
  getRaymarchingComponentMaterial(component) {
    return this.Jz.get(component.componentSID);
  }
  /**
   * Removes the raymarching material of a component so it stops rendering.
   * @param component - The component whose material is removed
   */
  removeRaymarchingComponentMaterial(component) {
    if (this.Jz.delete(component.componentSID)) {
      this.refreshRaymarchingShadowMaterial();
      if (this.Kz != null) {
        this.Rz();
      }
    }
  }
  /**
   * Legacy single-material API: renders all components with one merged material.
   *
   * Ignored while per-component materials are assigned ({@link setRaymarchingComponentMaterial}).
   *
   * @param material - The material built from `collectRrnJson`
   */
  setRaymarchingMaterial(material) {
    var _a, _b;
    (_a = this.$z) == null ? void 0 : _a.setBufferLessFullScreenRendering(material);
    this.Vz();
    this.rA();
    (_b = this.Qz) == null ? void 0 : _b.applyShadowParametersToMaterials([material]);
    this.refreshRaymarchingShadowMaterial();
    if (this.Kz != null) {
      this.Rz();
    }
  }
  /**
   * Creates or updates the buffer-less render pass of each component that owns a
   * raymarching material, in component SID order. Components without a material are
   * skipped, and stale passes are dropped.
   */
  lB() {
    const passes = [];
    const existingComponentSids = /* @__PURE__ */ new Set();
    this.EA = -1;
    if (this.Jz.size > 0) {
      for (const component of this.tA()) {
        const componentSID = component.componentSID;
        const material = this.Jz.get(componentSID);
        if (material == null) {
          continue;
        }
        existingComponentSids.add(componentSID);
        let renderPass = this._z.get(componentSID);
        if (renderPass == null) {
          renderPass = new RenderPass(this.c);
          renderPass.toClearDepthBuffer = false;
          renderPass.isDepthTest = true;
          renderPass.setPreRenderFunction(() => this.mB(componentSID));
          renderPass.tryToSetUniqueName(`Raymarching_${componentSID}`, true);
          this._z.set(componentSID, renderPass);
        }
        renderPass.setBufferLessFullScreenRendering(material);
        this.WA(renderPass);
        if (passes.length === 0) {
          this.EA = componentSID;
        }
        passes.push(renderPass);
      }
    }
    for (const componentSID of [...this._z.keys()]) {
      if (!existingComponentSids.has(componentSID)) {
        this._z.delete(componentSID);
      }
    }
    for (const componentSID of [...this.Jz.keys()]) {
      if (!existingComponentSids.has(componentSID) && this.c.componentRepository.getComponent(RaymarchingComponent, componentSID) == null) {
        this.Jz.delete(componentSID);
      }
    }
    return passes;
  }
  /**
   * Per-frame setup of one component's raymarching pass: its world matrix, the world
   * AABB used for ray interval clipping, and the scissor rectangle on the screen.
   *
   * The world matrix and the AABB are sampled together so the clip interval matches
   * the transform the shader uses, including on backends that upload material values
   * one frame later.
   *
   * @param componentSID - The SID of the component rendered by the pass
   */
  mB(componentSID) {
    var _a, _b, _c;
    if (componentSID === this.EA) {
      this.Vz();
      this.rA();
    }
    const material = this.Jz.get(componentSID);
    const component = this.c.componentRepository.getComponent(RaymarchingComponent, componentSID);
    const sceneGraph = component == null ? void 0 : component.entity.tryToGetSceneGraph();
    if (material == null || component == null || sceneGraph == null) {
      return;
    }
    material.setParameter(RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC, sceneGraph.matrixInner);
    const aabb = this.sA(component);
    material.setParameter("raymarchAabbMin", (_a = aabb == null ? void 0 : aabb.min) != null ? _a : RAYMARCHING_UNBOUNDED_AABB_MIN);
    material.setParameter("raymarchAabbMax", (_b = aabb == null ? void 0 : aabb.max) != null ? _b : RAYMARCHING_UNBOUNDED_AABB_MAX);
    (_c = this._z.get(componentSID)) == null ? void 0 : _c.setScissorRect(this.nB(aabb));
  }
  /**
   * Returns the conservative world AABB of a component's SDF, caching it until the
   * component's AABB version or world matrix changes.
   *
   * @param component - The SDF component
   */
  sA(component) {
    const sceneGraph = component.entity.tryToGetSceneGraph();
    if (sceneGraph == null) {
      return null;
    }
    const matrix = sceneGraph.matrixInner;
    const elements = [
      matrix.m00,
      matrix.m01,
      matrix.m02,
      matrix.m03,
      matrix.m10,
      matrix.m11,
      matrix.m12,
      matrix.m13,
      matrix.m20,
      matrix.m21,
      matrix.m22,
      matrix.m23,
      matrix.m30,
      matrix.m31,
      matrix.m32,
      matrix.m33
    ];
    const aabbVersion = RaymarchingComponent.getAABBVersion(this.c);
    const cacheKey = component.componentSID;
    const cached = this.qA.get(cacheKey);
    if (cached != null && cached.aabbVersion === aabbVersion && cached.matrix.length === elements.length && cached.matrix.every((value, index) => value === elements[index])) {
      return cached.aabb;
    }
    const aabb = component.calcWorldAABB();
    if (aabb == null) {
      this.qA.delete(cacheKey);
      return null;
    }
    const result = {
      min: Vector3.fromCopy3(aabb.minPoint.x, aabb.minPoint.y, aabb.minPoint.z),
      max: Vector3.fromCopy3(aabb.maxPoint.x, aabb.maxPoint.y, aabb.maxPoint.z)
    };
    this.qA.set(cacheKey, { aabbVersion, matrix: elements, aabb: result });
    return result;
  }
  /**
   * Projects a world AABB to a screen-space scissor rectangle.
   *
   * Returns undefined (render the whole target) when the bounds are unbounded or
   * when any corner is behind the camera, where a naive projection is invalid.
   *
   * @param aabb - The world AABB of the SDF
   */
  nB(aabb) {
    if (aabb == null || this.qm <= 0 || this.Ly <= 0) {
      return void 0;
    }
    const camera = this.c.componentRepository.getComponent(
      CameraComponent,
      CameraComponent.getCurrent(this.c)
    );
    if (camera == null) {
      return void 0;
    }
    const viewProjection = camera.viewProjectionMatrix;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (let corner = 0; corner < 8; corner++) {
      const x2 = (corner & 1) === 0 ? aabb.min.x : aabb.max.x;
      const y2 = (corner & 2) === 0 ? aabb.min.y : aabb.max.y;
      const z = (corner & 4) === 0 ? aabb.min.z : aabb.max.z;
      const clip = viewProjection.multiplyVector(Vector4.fromCopy4(x2, y2, z, 1));
      if (clip.w <= 0) {
        return void 0;
      }
      const ndcX = clip.x / clip.w;
      const ndcY = clip.y / clip.w;
      const pixelX = (ndcX * 0.5 + 0.5) * this.qm;
      const pixelY = (-ndcY * 0.5 + 0.5) * this.Ly;
      minX = Math.min(minX, pixelX);
      minY = Math.min(minY, pixelY);
      maxX = Math.max(maxX, pixelX);
      maxY = Math.max(maxY, pixelY);
    }
    const margin = 2;
    const x = Math.max(0, Math.floor(minX) - margin);
    const y = Math.max(0, Math.floor(minY) - margin);
    const right = Math.min(this.qm, Math.ceil(maxX) + margin);
    const bottom = Math.min(this.Ly, Math.ceil(maxY) + margin);
    const width = right - x;
    const height = bottom - y;
    if (width <= 0 || height <= 0) {
      return { x: 0, y: 0, width: 1, height: 1 };
    }
    if (x === 0 && y === 0 && width === this.qm && height === this.Ly) {
      return void 0;
    }
    return { x, y, width, height };
  }
  /** All raymarching materials the pipeline manages (legacy or per component). */
  uA() {
    const materials = [];
    for (const material of this.Jz.values()) {
      materials.push(material);
    }
    const legacyMaterial = this.getRaymarchingMaterial();
    if (legacyMaterial != null) {
      materials.push(legacyMaterial);
    }
    return materials;
  }
  /**
   * Builds the raymarching expression from the current materials.
   *
   * With per-component materials, the expression contains one buffer-less pass per
   * component (component SID order), composited by the depth test. Otherwise the
   * legacy merged pass is used. The expression is empty while no raymarching material
   * is assigned.
   */
  oB() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Raymarching", true);
    const componentPasses = this.lB();
    if (componentPasses.length > 0) {
      expression.addRenderPasses(componentPasses);
    } else if (this.$z != null && this.$z.material != null) {
      expression.addRenderPasses([this.$z]);
    }
    return expression;
  }
  /**
   * Rebuilds the shadow caster materials from the current raymarching components
   * (only the ones with `castShadow`) and requests a shadow map refresh, so the SDF
   * objects appear in / disappear from the shadow maps.
   *
   * With per-component visible materials, the shadow casters are split per component
   * as well (their textures and uniforms are then independent in the shadow maps).
   * Otherwise the legacy merged caster materials are rebuilt from `collectRrnJson`.
   *
   * Call this when a raymarching graph or a component's `castShadow` flag changes.
   */
  refreshRaymarchingShadowMaterial() {
    const previousRegular = this.Sz;
    const previousComponentRegular = new Map(this.Uz);
    this.aA = void 0;
    this.Sz = void 0;
    this.bA.clear();
    this.Uz.clear();
    this.dA.clear();
    this.cA = this.Jz.size > 0;
    if (this.Qz == null || this.c.config.maxLightNumber <= 0) {
      return;
    }
    if (this.cA) {
      for (const component of this.tA()) {
        const componentSID = component.componentSID;
        if (!component.castShadow || !this.Jz.has(componentSID)) {
          continue;
        }
        const material = createNodeBasedRaymarchingComponentShadowMaterial(
          this.c,
          component,
          "regular",
          previousComponentRegular.get(componentSID)
        );
        if (material != null) {
          this.Uz.set(componentSID, material);
        }
      }
    } else {
      const castShadowJson = collectRrnJson(this.c, { castShadowOnly: true });
      if (castShadowJson.nodes.length > 0) {
        const json = castShadowJson;
        this.aA = json;
        this.Sz = createNodeBasedRaymarchingShadowMaterial(
          this.c,
          json,
          "regular",
          previousRegular
        );
      }
    }
    this.Qz.invalidateShadowVolumeFitting();
    this.Qz.setNeedsRefresh();
  }
  /**
   * The raymarching components in a deterministic (component SID) order.
   */
  tA() {
    const components = this.c.componentRepository.getComponentsWithType(RaymarchingComponent).slice();
    components.sort((a, b) => a.componentSID - b.componentSID);
    return components;
  }
  /** The regular (spot / directional) SDF shadow caster material (for tests/debugging). */
  getRaymarchingShadowMaterial() {
    return this.Sz;
  }
  /** The regular SDF shadow caster material of one component (for tests/debugging). */
  getRaymarchingComponentShadowMaterial(component) {
    return this.Uz.get(component.componentSID);
  }
  /**
   * Provider of the SDF shadow caster passes handed to the ShadowSystem.
   */
  SA() {
    return {
      hasCaster: () => this.cA ? this.Uz.size > 0 : this.aA != null && this.Sz != null,
      createPasses: (params) => this.pB(params),
      updatePointLightFarPlane: (shadowSlot, farPlane) => this.qB(shadowSlot, farPlane)
    };
  }
  /**
   * Returns the paraboloid shadow caster material pair for a shadow slot, creating it on
   * first use. A pair per slot is needed because the light index and the far plane are
   * material parameters, which WebGPU uploads once per frame.
   */
  rB(shadowSlot, lightComponentSID, farPlane) {
    let pair = this.bA.get(shadowSlot);
    if (pair == null) {
      const json = this.aA;
      if (json == null) {
        return void 0;
      }
      const front = createNodeBasedRaymarchingShadowMaterial(this.c, json, "paraboloidFront");
      const back = createNodeBasedRaymarchingShadowMaterial(this.c, json, "paraboloidBack");
      if (front == null || back == null) {
        return void 0;
      }
      pair = { front, back };
      this.bA.set(shadowSlot, pair);
    }
    const lightIndex = Scalar.fromCopyNumber(lightComponentSID);
    pair.front.setParameter("lightIndex", lightIndex);
    pair.back.setParameter("lightIndex", lightIndex);
    this.vA(pair, farPlane);
    return pair;
  }
  vA(pair, farPlane) {
    const value = Scalar.fromCopyNumber(farPlane);
    pair.front.setParameter("shadowFarPlane", value);
    pair.back.setParameter("shadowFarPlane", value);
  }
  /**
   * Returns the paraboloid caster material pair of one component for a shadow slot,
   * creating it on first use.
   *
   * @param shadowSlot - The shadow slot of the point light
   * @param lightComponentSID - The light component SID stored as `lightIndex`
   * @param farPlane - The far plane of the point light shadow
   * @param component - The SDF component rendered into the shadow map
   */
  sB(shadowSlot, lightComponentSID, farPlane, component) {
    let slotPairs = this.dA.get(shadowSlot);
    if (slotPairs == null) {
      slotPairs = /* @__PURE__ */ new Map();
      this.dA.set(shadowSlot, slotPairs);
    }
    let pair = slotPairs.get(component.componentSID);
    if (pair == null) {
      const front = createNodeBasedRaymarchingComponentShadowMaterial(this.c, component, "paraboloidFront");
      const back = createNodeBasedRaymarchingComponentShadowMaterial(this.c, component, "paraboloidBack");
      if (front == null || back == null) {
        return void 0;
      }
      pair = { front, back };
      slotPairs.set(component.componentSID, pair);
    }
    const lightIndex = Scalar.fromCopyNumber(lightComponentSID);
    pair.front.setParameter("lightIndex", lightIndex);
    pair.back.setParameter("lightIndex", lightIndex);
    this.vA(pair, farPlane);
    return pair;
  }
  qB(shadowSlot, farPlane) {
    const pair = this.bA.get(shadowSlot);
    if (pair != null) {
      this.vA(pair, farPlane);
    }
    const componentPairs = this.dA.get(shadowSlot);
    if (componentPairs != null) {
      for (const componentPair of componentPairs.values()) {
        this.vA(componentPair, farPlane);
      }
    }
  }
  pB(params) {
    const { lightComponent, kind, shadowSlot, farPlane } = params;
    if (this.cA) {
      const passes = [];
      for (const component of this.tA()) {
        const componentSID = component.componentSID;
        if (!component.castShadow || !this.Jz.has(componentSID)) {
          continue;
        }
        let material2;
        if (kind === "regular") {
          material2 = this.Uz.get(componentSID);
        } else {
          const pair = this.sB(
            shadowSlot,
            lightComponent.componentSID,
            farPlane != null ? farPlane : 1e3,
            component
          );
          material2 = kind === "paraboloidFront" ? pair == null ? void 0 : pair.front : pair == null ? void 0 : pair.back;
        }
        if (material2 == null) {
          continue;
        }
        passes.push(this.YA(material2, params));
      }
      return passes;
    }
    let material;
    if (kind === "regular") {
      material = this.Sz;
    } else {
      const pair = this.rB(shadowSlot, lightComponent.componentSID, farPlane != null ? farPlane : 1e3);
      material = kind === "paraboloidFront" ? pair == null ? void 0 : pair.front : pair == null ? void 0 : pair.back;
    }
    if (material == null) {
      return [];
    }
    return [this.YA(material, params)];
  }
  /**
   * Creates one buffer-less SDF shadow caster pass with the given material.
   *
   * @param material - The component's (or merged) shadow caster material
   * @param params - The shadow map variant request
   */
  YA(material, { lightEntity, framebuffer, kind }) {
    const renderPass = new RenderPass(this.c);
    renderPass.isVrRendering = false;
    renderPass.setBufferLessFullScreenRendering(material);
    renderPass.setFramebuffer(framebuffer);
    renderPass.toClearColorBuffer = false;
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = true;
    renderPass.depthWriteMask = true;
    if (kind === "regular") {
      renderPass.cameraComponent = lightEntity.getCamera();
    }
    renderPass.tryToSetUniqueName(`RaymarchingShadow_${kind}`, true);
    return renderPass;
  }
  /**
   * Copies the graph parameters (uniform values, textures) and the current transforms
   * from the visible raymarching materials to the SDF shadow caster materials.
   *
   * With per-component visible materials, each component's caster materials are its
   * own (same semantic names, no postfixing): their uniforms/textures are copied from
   * that component's visible material and the component's world matrix is set on them.
   * Otherwise the legacy merged casters are fed from the merged visible material.
   *
   * This runs once per frame BEFORE Engine.process: WebGPU uploads material values in the
   * prerender stage, so updating them only in a render pass hook would leave the shadow
   * passes one frame behind. setParameter / setTextureParameter return early for identical
   * values, so the copy is cheap.
   */
  jB() {
    if (this.cA) {
      this.tB();
      return;
    }
    if (this.aA == null) {
      return;
    }
    const materials = [];
    if (this.Sz != null) {
      materials.push(this.Sz);
    }
    for (const pair of this.bA.values()) {
      materials.push(pair.front, pair.back);
    }
    const componentMaterials = this.Jz;
    const legacyMaterial = this.getRaymarchingMaterial();
    const firstMaterial = componentMaterials.size > 0 ? componentMaterials.values().next().value : legacyMaterial;
    const copySharedParameter = (material, semantic, info) => {
      if (firstMaterial == null) {
        return;
      }
      if (CompositionType.isTexture(info.compositionType)) {
        const textureParameter = firstMaterial.getTextureParameter(semantic);
        if (textureParameter != null) {
          material.setTextureParameter(semantic, textureParameter[1], textureParameter[2]);
        }
      } else {
        const value = firstMaterial.getParameter(semantic);
        if (value != null) {
          material.setParameter(semantic, value);
        }
      }
    };
    const raymarchingComponents = this.c.componentRepository.getComponentsWithType(
      RaymarchingComponent
    );
    let unionMinX = Number.POSITIVE_INFINITY;
    let unionMinY = Number.POSITIVE_INFINITY;
    let unionMinZ = Number.POSITIVE_INFINITY;
    let unionMaxX = Number.NEGATIVE_INFINITY;
    let unionMaxY = Number.NEGATIVE_INFINITY;
    let unionMaxZ = Number.NEGATIVE_INFINITY;
    let unionable = false;
    for (const raymarchingComponent of raymarchingComponents) {
      if (!raymarchingComponent.castShadow) {
        continue;
      }
      unionable = true;
      const aabb = this.sA(raymarchingComponent);
      if (aabb == null) {
        unionable = false;
        break;
      }
      unionMinX = Math.min(unionMinX, aabb.min.x);
      unionMinY = Math.min(unionMinY, aabb.min.y);
      unionMinZ = Math.min(unionMinZ, aabb.min.z);
      unionMaxX = Math.max(unionMaxX, aabb.max.x);
      unionMaxY = Math.max(unionMaxY, aabb.max.y);
      unionMaxZ = Math.max(unionMaxZ, aabb.max.z);
    }
    const shadowAabbMin = unionable ? Vector3.fromCopy3(unionMinX, unionMinY, unionMinZ) : RAYMARCHING_UNBOUNDED_AABB_MIN;
    const shadowAabbMax = unionable ? Vector3.fromCopy3(unionMaxX, unionMaxY, unionMaxZ) : RAYMARCHING_UNBOUNDED_AABB_MAX;
    for (const material of materials) {
      material.setParameter("raymarchAabbMin", shadowAabbMin);
      material.setParameter("raymarchAabbMax", shadowAabbMax);
      for (const info of material.fieldsInfoArray) {
        const semantic = info.semantic;
        if (semantic.startsWith("worldMatrix_") || semantic.startsWith("raymarchObjectId_") || semantic === "raymarchAabbMin" || semantic === "raymarchAabbMax" || semantic === "lightIndex" || semantic === "shadowFarPlane") {
          continue;
        }
        const suffixed = /^(.*)_(\d+)$/.exec(semantic);
        const componentMaterial = suffixed != null ? componentMaterials.get(Number(suffixed[2])) : void 0;
        if (componentMaterial != null) {
          const baseSemantic = suffixed[1];
          if (CompositionType.isTexture(info.compositionType)) {
            const textureParameter = componentMaterial.getTextureParameter(baseSemantic);
            if (textureParameter != null) {
              material.setTextureParameter(semantic, textureParameter[1], textureParameter[2]);
            }
          } else {
            const value = componentMaterial.getParameter(baseSemantic);
            if (value != null) {
              material.setParameter(semantic, value);
            }
          }
        } else {
          copySharedParameter(material, semantic, info);
        }
      }
      for (const raymarchingComponent of raymarchingComponents) {
        if (!raymarchingComponent.castShadow) {
          continue;
        }
        const sceneGraph = raymarchingComponent.entity.tryToGetSceneGraph();
        if (sceneGraph != null) {
          material.setParameter(`worldMatrix_${raymarchingComponent.componentSID}`, sceneGraph.matrixInner);
        }
        material.setParameter(
          `raymarchObjectId_${raymarchingComponent.componentSID}`,
          Scalar.fromCopyNumber(raymarchingComponent.componentSID)
        );
      }
    }
  }
  /**
   * Per-component variant of the shadow caster parameter sync: copies each component's
   * visible uniforms/textures to its own caster materials (their names match) and sets
   * the component's world matrix and world AABB, which the shadow shader uses for the
   * distance scale and the ray interval.
   */
  tB() {
    var _a, _b;
    for (const component of this.tA()) {
      const componentSID = component.componentSID;
      if (!component.castShadow) {
        continue;
      }
      const visibleMaterial = this.Jz.get(componentSID);
      if (visibleMaterial == null) {
        continue;
      }
      const shadowMaterials = [];
      const regular = this.Uz.get(componentSID);
      if (regular != null) {
        shadowMaterials.push(regular);
      }
      for (const slotPairs of this.dA.values()) {
        const pair = slotPairs.get(componentSID);
        if (pair != null) {
          shadowMaterials.push(pair.front, pair.back);
        }
      }
      if (shadowMaterials.length === 0) {
        continue;
      }
      const sceneGraph = component.entity.tryToGetSceneGraph();
      const worldMatrix = sceneGraph == null ? void 0 : sceneGraph.matrixInner;
      const aabb = this.sA(component);
      const aabbMin = (_a = aabb == null ? void 0 : aabb.min) != null ? _a : RAYMARCHING_UNBOUNDED_AABB_MIN;
      const aabbMax = (_b = aabb == null ? void 0 : aabb.max) != null ? _b : RAYMARCHING_UNBOUNDED_AABB_MAX;
      for (const shadowMaterial of shadowMaterials) {
        if (worldMatrix != null) {
          shadowMaterial.setParameter(RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC, worldMatrix);
        }
        shadowMaterial.setParameter("raymarchAabbMin", aabbMin);
        shadowMaterial.setParameter("raymarchAabbMax", aabbMax);
        for (const info of shadowMaterial.fieldsInfoArray) {
          const semantic = info.semantic;
          if (semantic === RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC || semantic === "raymarchAabbMin" || semantic === "raymarchAabbMax" || semantic === "lightIndex" || semantic === "shadowFarPlane") {
            continue;
          }
          if (CompositionType.isTexture(info.compositionType)) {
            const textureParameter = visibleMaterial.getTextureParameter(semantic);
            if (textureParameter != null) {
              shadowMaterial.setTextureParameter(semantic, textureParameter[1], textureParameter[2]);
            }
          } else {
            const value = visibleMaterial.getParameter(semantic);
            if (value != null) {
              shadowMaterial.setParameter(semantic, value);
            }
          }
        }
      }
    }
  }
  /** Materials outside mesh primitives that still receive shadows (the raymarching materials). */
  RA() {
    return this.uA();
  }
  getRaymarchingMaterial() {
    var _a;
    return (_a = this.$z) == null ? void 0 : _a.material;
  }
  /**
   * Applies the pipeline's IBL environment to every raymarching PBR material.
   *
   * The raymarching draw is buffer-less and has no mesh renderer component, so
   * the IBL parameters that material contents normally read from the mesh
   * renderer are set on the material here instead.
   */
  Vz() {
    for (const material of this.uA()) {
      this.uB(material);
    }
  }
  /**
   * Applies the pipeline's IBL environment to one raymarching material.
   * @param material - The raymarching material
   */
  uB(material) {
    var _a, _b, _c, _d, _e, _f;
    const diffuseEnvValue = material.getTextureParameter(ShaderSemantics.DiffuseEnvTexture.str);
    const specularEnvValue = material.getTextureParameter(ShaderSemantics.SpecularEnvTexture.str);
    if (diffuseEnvValue == null || specularEnvValue == null) {
      return;
    }
    const sheenEnvValue = material.getTextureParameter(ShaderSemantics.SheenEnvTexture.str);
    const diffuse = this.nA;
    const specular = this.oA;
    if (diffuse == null || specular == null) {
      return;
    }
    const state = `${diffuse.objectUID}:${diffuse.isTextureReady}:${specular.objectUID}:${specular.isTextureReady}:${(_b = (_a = this.Wz) == null ? void 0 : _a.objectUID) != null ? _b : -1}:${(_d = (_c = this.Wz) == null ? void 0 : _c.isTextureReady) != null ? _d : false}:${this.AA}:${this.BA}:${this.CA}:${specular.iblMipLevelSkip}`;
    if (state === this.DA.get(material.objectUID)) {
      return;
    }
    this.DA.set(material.objectUID, state);
    const sampler = diffuseEnvValue[2];
    if (diffuse.isTextureReady) {
      material.setTextureParameter(ShaderSemantics.DiffuseEnvTexture.str, diffuse, sampler);
    }
    if (specular.isTextureReady) {
      material.setTextureParameter(ShaderSemantics.SpecularEnvTexture.str, specular, sampler);
      if (sheenEnvValue != null) {
        const sheen = ((_e = this.Wz) == null ? void 0 : _e.isTextureReady) ? this.Wz : specular;
        const sheenSampler = (_f = sheenEnvValue[2]) != null ? _f : sampler;
        material.setTextureParameter(ShaderSemantics.SheenEnvTexture.str, sheen, sheenSampler);
      }
    }
    material.setParameter(
      "iblParameter",
      Vector4.fromCopy4(
        specular.mipmapLevelNumber,
        this.BA,
        this.CA,
        this.AA
      )
    );
    material.setParameter("iblMipLevelSkip", specular.iblMipLevelSkip);
    material.setParameter("hdriFormat", Vector2.fromCopy2(diffuse.hdriFormat.index, specular.hdriFormat.index));
  }
  /**
   * Whether a raymarching material shades with transmission, which means it
   * samples the scene color behind the SDF.
   *
   * Only then does the raymarching expression have to run after the opaque
   * expressions. Without transmission it keeps its legacy position before them,
   * so blended meshes that are drawn in the opaque expression (the pipeline may be
   * configured with isTransmission: false) keep blending over the SDF.
   */
  vB() {
    return this.uA().some((material) => material.isShaderDefine("RN_USE_TRANSMISSION"));
  }
  /**
   * Binds the resolved scene color to every raymarching material for transmission.
   *
   * This is the same reference texture the transmission materials of the transparent
   * pass sample. The raymarching expression is rendered after the opaque expressions,
   * so the texture holds the current frame. Materials without the semantic ignore the
   * call, and an identical binding is a no-op, so this is safe to run every frame.
   */
  rA() {
    var _a;
    if (this.Iz) {
      return;
    }
    const backBufferTexture = (_a = this.HA()) == null ? void 0 : _a.getColorAttachedRenderTargetTexture(0);
    const sampler = this.pA;
    if (backBufferTexture == null || sampler == null) {
      return;
    }
    for (const material of this.uA()) {
      material.setTextureParameter(ShaderSemantics.BackBufferTexture.str, backBufferTexture, sampler);
    }
  }
  /**
   * Internal method to set up the frame with all configured expressions.
   *
   * @remarks
   * This method is called automatically during the render loop to configure
   * the frame with all necessary expressions in the correct order:
   * 1. Initial expression (buffer clearing)
   * 2. Background expression (screen-space environment, no depth)
   * 3. Shadow expressions
   * 4. Main expressions (opaque rendering)
   * 5. Mipmap generation
   * 6. Multi-view blitting
   * 7. Raymarching expression for transmission materials (samples the scene color;
   *    without transmission the raymarching expression is drawn before step 4)
   * 8. Transparent expressions
   * 9. Bloom effect
   * 10. Tone mapping
   *
   * @internal
   */
  Rz() {
    const frame = this.Kz;
    if (frame == null) {
      console.log("Frame is not set.");
      return;
    }
    frame.clearExpressions();
    frame.addExpression(this.xA);
    if (this.Yz != null && this.iA != null) {
      this.fA.isOutputForVr = this.Iz;
      frame.addExpression(this.iA);
    }
    this.Xz = this.oB();
    if (!this.Iz) {
      for (const exp of this.GA) {
        frame.addExpression(exp);
      }
    }
    const raymarchingUsesTransmission = this.vB();
    if (!raymarchingUsesTransmission && this.Xz != null) {
      frame.addExpression(this.Xz);
    }
    for (const exp of this.qi) {
      if (this.Iz) {
        exp.renderPasses.forEach((renderPass) => {
          renderPass.isOutputForVr = true;
        });
      } else {
        exp.renderPasses.forEach((renderPass) => {
          renderPass.isOutputForVr = false;
        });
      }
      frame.addExpression(exp);
    }
    if (!this.Iz && this.kA != null && !MiscUtil.isMobile()) {
      frame.addExpression(this.kA);
    }
    if (!this.Iz && this.zA != null) {
      frame.addExpression(this.zA);
    }
    if (raymarchingUsesTransmission && this.Xz != null) {
      frame.addExpression(this.Xz);
    }
    for (const exp of this.Zz) {
      if (this.Iz) {
        exp.renderPasses.forEach((renderPass) => {
          renderPass.isOutputForVr = true;
        });
      } else {
        exp.renderPasses.forEach((renderPass) => {
          renderPass.isOutputForVr = false;
        });
      }
      frame.addExpression(exp);
    }
    if (this.jA.renderPasses.length > 0) {
      if (!this.Iz) {
        const mainFrameBuffer = this.hA();
        if (mainFrameBuffer != null) {
          for (const rp of this.jA.renderPasses) {
            rp.setFramebuffer(mainFrameBuffer);
            if (this.Pz != null) {
              rp.setResolveFramebuffer(this.Oz);
            }
          }
        }
      }
      frame.addExpression(this.jA);
    }
    const entities = this.qi.flatMap(
      (expression) => expression.renderPasses.flatMap((renderPass) => renderPass.entities)
    );
    this.NA = entities;
    if (this.Hz != null) {
      this.Hz.setEntities(entities);
      frame.addExpression(this.Hz.expression);
    }
    if (!this.Iz && this.lA != null) {
      frame.addExpression(this.lA);
    }
    if (!this.Iz && this.Nz && this.mA != null) {
      frame.addExpression(this.mA);
    }
    if (!this.Iz && this.gA != null) {
      frame.addExpression(this.gA);
    }
  }
};
export {
  ForwardRenderPipeline
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvcGlwZWxpbmVzL0ZvcndhcmRSZW5kZXJQaXBlbGluZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBTaXplIH0gZnJvbSAnLi4vLi4vLi4vdHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBTaGFkZXJOb2RlSnNvbiB9IGZyb20gJy4uLy4uLy4uL3R5cGVzL1NoYWRlck5vZGVKc29uJztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBSYXltYXJjaGluZ0NvbXBvbmVudCB9IGZyb20gJy4uLy4uL2NvbXBvbmVudHMvUmF5bWFyY2hpbmcvUmF5bWFyY2hpbmdDb21wb25lbnQnO1xuaW1wb3J0IHsgUm5PYmplY3QgfSBmcm9tICcuLi8uLi9jb3JlL1JuT2JqZWN0JztcbmltcG9ydCB7XG4gIENvbXBvbmVudFR5cGUsXG4gIENvbXBvc2l0aW9uVHlwZSxcbiAgUGl4ZWxGb3JtYXQsXG4gIFRvbmVNYXBwaW5nVHlwZSxcbiAgdHlwZSBUb25lTWFwcGluZ1R5cGVFbnVtLFxufSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucyc7XG5pbXBvcnQgeyBTaGFkZXJTZW1hbnRpY3MgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3MnO1xuaW1wb3J0IHR5cGUgeyBTaGFkZXJTZW1hbnRpY3NJbmZvIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzSW5mbyc7XG5pbXBvcnQgeyBUZXh0dXJlRm9ybWF0IH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvVGV4dHVyZUZvcm1hdCc7XG5pbXBvcnQgeyBUZXh0dXJlUGFyYW1ldGVyIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgeyBCbG9vbSB9IGZyb20gJy4uLy4uL2hlbHBlcnMvQmxvb21IZWxwZXInO1xuaW1wb3J0IHR5cGUgeyBJU2NlbmVHcmFwaEVudGl0eSB9IGZyb20gJy4uLy4uL2hlbHBlcnMvRW50aXR5SGVscGVyJztcbmltcG9ydCB7XG4gIGNvbGxlY3RScm5Kc29uLFxuICBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01hdGVyaWFsLFxuICBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsLFxuICBSQVlNQVJDSElOR19DT01QT05FTlRfV09STERfTUFUUklYX1NFTUFOVElDLFxufSBmcm9tICcuLi8uLi9oZWxwZXJzL21hdGVyaWFscy9jcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ01hdGVyaWFscyc7XG5pbXBvcnQgeyBjcmVhdGVUb25lTWFwcGluZ01hdGVyaWFsIH0gZnJvbSAnLi4vLi4vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlVG9uZU1hcHBpbmdNYXRlcmlhbCc7XG5pbXBvcnQgeyBSZW5kZXJhYmxlSGVscGVyIH0gZnJvbSAnLi4vLi4vaGVscGVycy9SZW5kZXJhYmxlSGVscGVyJztcbmltcG9ydCB7IFJlbmRlclBhc3NIZWxwZXIgfSBmcm9tICcuLi8uLi9oZWxwZXJzL1JlbmRlclBhc3NIZWxwZXInO1xuaW1wb3J0IHtcbiAgdHlwZSBSYXltYXJjaGluZ1NoYWRvd1Bhc3NQYXJhbXMsXG4gIHR5cGUgUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXIsXG4gIFNoYWRvd1N5c3RlbSxcbn0gZnJvbSAnLi4vLi4vaGVscGVycy9TaGFkb3cvU2hhZG93U3lzdGVtJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBTY2FsYXIgfSBmcm9tICcuLi8uLi9tYXRoL1NjYWxhcic7XG5pbXBvcnQgeyBWZWN0b3IyIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3IyJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjMnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBNaXNjVXRpbCB9IGZyb20gJy4uLy4uL21pc2MnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi8uLi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IEVyciwgT2sgfSBmcm9tICcuLi8uLi9taXNjL1Jlc3VsdCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBDdWJlVGV4dHVyZSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL0N1YmVUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyVGFyZ2V0VGV4dHVyZSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1JlbmRlclRhcmdldFRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJUYXJnZXRUZXh0dXJlMkRBcnJheSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1JlbmRlclRhcmdldFRleHR1cmUyREFycmF5JztcbmltcG9ydCB7IFNhbXBsZXIgfSBmcm9tICcuLi8uLi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB7IEV4cHJlc3Npb24gfSBmcm9tICcuLi9FeHByZXNzaW9uJztcbmltcG9ydCB7IEZyYW1lIH0gZnJvbSAnLi4vRnJhbWUnO1xuaW1wb3J0IHR5cGUgeyBGcmFtZUJ1ZmZlciB9IGZyb20gJy4uL0ZyYW1lQnVmZmVyJztcbmltcG9ydCB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi9SZW5kZXJQYXNzJztcbmltcG9ydCB7IF9nZXRUZW1wb3JhbEFBQ2FtZXJhLCBUZW1wb3JhbEFBU3lzdGVtIH0gZnJvbSAnLi4vVGVtcG9yYWxBQS9UZW1wb3JhbEFBU3lzdGVtJztcblxudHlwZSBEcmF3RnVuYyA9IChmcmFtZTogRnJhbWUpID0+IHZvaWQ7XG5cbi8qKiBCb3VuZHMgdGhhdCBkbyBub3QgY2xpcCBhIHJheTogdXNlZCB3aGVuIGFuIFNERiBoYXMgbm8gZmluaXRlIHdvcmxkIEFBQkIuICovXG5jb25zdCBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NSU4gPSBPYmplY3QuZnJlZXplKFZlY3RvcjMuZnJvbUNvcHkzKC0xZTIwLCAtMWUyMCwgLTFlMjApKTtcbmNvbnN0IFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01BWCA9IE9iamVjdC5mcmVlemUoVmVjdG9yMy5mcm9tQ29weTMoMWUyMCwgMWUyMCwgMWUyMCkpO1xuXG4vKiogQ2FjaGVkIHdvcmxkIEFBQkIgb2Ygb25lIFNERiBjb21wb25lbnQgKGludmFsaWRhdGVkIGJ5IHZlcnNpb24gb3Igd29ybGQgbWF0cml4KS4gKi9cbnR5cGUgUmF5bWFyY2hpbmdBYWJiID0ge1xuICBtaW46IFZlY3RvcjM7XG4gIG1heDogVmVjdG9yMztcbn07XG5cbi8qKlxuICogQSBmb3J3YXJkIHJlbmRlcmluZyBwaXBlbGluZSB0aGF0IHByb3ZpZGVzIGFkdmFuY2VkIHJlbmRlcmluZyBmZWF0dXJlcyBpbmNsdWRpbmcgc2hhZG93cywgYmxvb20sIHRvbmUgbWFwcGluZywgYW5kIElCTC5cbiAqXG4gKiBAcmVtYXJrc1xuICogRm9yd2FyZFJlbmRlclBpcGVsaW5lIGlzIGEgY29tcHJlaGVuc2l2ZSByZW5kZXJpbmcgc29sdXRpb24gdGhhdCBoYW5kbGVzIG11bHRpLXBhc3MgcmVuZGVyaW5nIHNldHVwc1xuICogd2l0aCBmZWF0dXJlcyBsaWtlIE1TQUEsIHNoYWRvdyBtYXBwaW5nLCBibG9vbSBlZmZlY3RzLCBhbmQgdG9uZSBtYXBwaW5nLiBJdCBzdXBwb3J0cyBib3RoIHJlZ3VsYXJcbiAqIHJlbmRlcmluZyBhbmQgV2ViWFIgbXVsdGktdmlldyByZW5kZXJpbmcgZm9yIFZSIGFwcGxpY2F0aW9ucy5cbiAqXG4gKiBUaGUgcGlwZWxpbmUgYXV0b21hdGljYWxseSBtYW5hZ2VzIGZyYW1lIGJ1ZmZlcnMsIHJlbmRlciB0YXJnZXRzLCBhbmQgZXhwcmVzc2lvbiBjaGFpbnMgdG8gcHJvdmlkZVxuICogYSBjb21wbGV0ZSByZW5kZXJpbmcgc29sdXRpb24gc2ltaWxhciB0byBVbml0eSdzIFVuaXZlcnNhbCBSZW5kZXIgUGlwZWxpbmUgKFVSUCkuXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IGV4cHJlc3Npb25zID0gWy4uLl07XG4gKlxuICogLy8gQ3JlYXRlIGFuZCBzZXR1cCB0aGUgcmVuZGVyIHBpcGVsaW5lXG4gKiBjb25zdCBmb3J3YXJkUmVuZGVyUGlwZWxpbmUgPSBuZXcgUm4uRm9yd2FyZFJlbmRlclBpcGVsaW5lKGVuZ2luZSk7XG4gKiBhd2FpdCBmb3J3YXJkUmVuZGVyUGlwZWxpbmUuc2V0dXAoMTAyNCwgMTAyNCwge2lzU2hhZG93OiB0cnVlLCBpc0Jsb29tOiB0cnVlfSk7XG4gKlxuICogLy8gQ29uZmlndXJlIGV4cHJlc3Npb25zIGFuZCBJQkxcbiAqIGZvcndhcmRSZW5kZXJQaXBlbGluZS5zZXRFeHByZXNzaW9ucyhleHByZXNzaW9ucyk7XG4gKlxuICogY29uc3QgZGlmZnVzZUN1YmVUZXh0dXJlID0gYXdhaXQgUm4uQ3ViZVRleHR1cmUubG9hZEZyb21VcmwoZW5naW5lLCB7XG4gKiAgIGJhc2VVcmw6ICcuLy4uLy4uLy4uL2Fzc2V0cy9pYmwvcGFwZXJtaWxsL2RpZmZ1c2UvZGlmZnVzZScsXG4gKiAgIG1pcG1hcExldmVsTnVtYmVyOiAxLFxuICogICBpc05hbWVQb3NOZWc6IHRydWUsXG4gKiAgIGhkcmlGb3JtYXQ6IFJuLkhkcmlGb3JtYXQuUkdCRV9QTkcsXG4gKiB9KTtcbiAqXG4gKiBjb25zdCBzcGVjdWxhckN1YmVUZXh0dXJlID0gYXdhaXQgUm4uQ3ViZVRleHR1cmUubG9hZEZyb21VcmwoZW5naW5lLCB7XG4gKiAgIGJhc2VVcmw6ICcuLy4uLy4uLy4uL2Fzc2V0cy9pYmwvcGFwZXJtaWxsL3NwZWN1bGFyL3NwZWN1bGFyJyxcbiAqICAgbWlwbWFwTGV2ZWxOdW1iZXI6IDEwLFxuICogICBpc05hbWVQb3NOZWc6IHRydWUsXG4gKiAgIGhkcmlGb3JtYXQ6IFJuLkhkcmlGb3JtYXQuUkdCRV9QTkcsXG4gKiB9KTtcbiAqXG4gKiBmb3J3YXJkUmVuZGVyUGlwZWxpbmUuc2V0SUJMVGV4dHVyZXMoZGlmZnVzZUN1YmVUZXh0dXJlLCBzcGVjdWxhckN1YmVUZXh0dXJlKTtcbiAqXG4gKiAvLyBTdGFydCB0aGUgcmVuZGVyIGxvb3BcbiAqIGZvcndhcmRSZW5kZXJQaXBlbGluZS5zdGFydFJlbmRlckxvb3AoKGZyYW1lKSA9PiB7XG4gKiAgIGVuZ2luZS5wcm9jZXNzKGZyYW1lKTtcbiAqIH0pO1xuICogYGBgXG4gKi9cbmV4cG9ydCBjbGFzcyBGb3J3YXJkUmVuZGVyUGlwZWxpbmUgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgX193aWR0aCA9IDA7XG4gIHByaXZhdGUgX19oZWlnaHQgPSAwO1xuICBwcml2YXRlIF9faXNTaGFkb3cgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2lzQmxvb20gPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2lzU2ltcGxlID0gZmFsc2U7XG4gIHByaXZhdGUgX19pc1RlbXBvcmFsQUEgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX3RlbXBvcmFsQUE/OiBUZW1wb3JhbEFBU3lzdGVtO1xuICBwcml2YXRlIF9fc2hhZG93TWFwU2l6ZSA9IDEwMjQ7XG4gIHByaXZhdGUgX19mcmFtZT86IEZyYW1lO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXJNdWx0aVZpZXc/OiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdD86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0QmFja0J1ZmZlcj86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXJNc2FhPzogRnJhbWVCdWZmZXI7XG4gIHByaXZhdGUgX19mcmFtZUJ1ZmZlclJlc29sdmU/OiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZT86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9faW5pdGlhbEV4cHJlc3Npb24/OiBFeHByZXNzaW9uO1xuXG4gIC8qKlxuICAgKiBUaGUgV2ViWFIgbXVsdGl2aWV3IG1vZGUgdGhlIHJlbmRlciB0YXJnZXRzIHdlcmUgYnVpbHQgZm9yIChgQ29uZmlnLm11bHRpVmlld0ZvcldlYlZSYCkuXG4gICAqIFRoZSB0YXJnZXRzIGFuZCB0aGUgY29tcGlsZWQgc2hhZGVycyBkZXBlbmQgb24gaXQsIHNvIGEgY2hhbmdlIGR1cmluZyBhIHNlc3Npb24gcmVidWlsZHNcbiAgICogdGhlbSAoc2VlIGBfX3VwZGF0ZVJlbmRlclRhcmdldHNGb3JNdWx0aVZpZXdNb2RlQ2hhbmdlYCkuXG4gICAqL1xuICBwcml2YXRlIF9fbGFzdE11bHRpVmlld01vZGUgPSBmYWxzZTtcblxuICAvKiogU2NyZWVuLXNwYWNlIGJhY2tncm91bmQgbWF0ZXJpYWwgYW5kIGl0cyBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzLiAqL1xuICBwcml2YXRlIF9fYmFja2dyb3VuZE1hdGVyaWFsPzogTWF0ZXJpYWw7XG4gIHByaXZhdGUgX19iYWNrZ3JvdW5kRXhwcmVzc2lvbj86IEV4cHJlc3Npb247XG4gIHByaXZhdGUgX19iYWNrZ3JvdW5kUmVuZGVyUGFzcz86IFJlbmRlclBhc3M7XG5cbiAgLyoqIG1haW4gZXhwcmVzc2lvbnMgKi9cbiAgcHJpdmF0ZSBfX2V4cHJlc3Npb25zOiBFeHByZXNzaW9uW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2dpem1vRXhwcmVzc2lvbjogRXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG5cbiAgcHJpdmF0ZSBfX2dlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24/OiBFeHByZXNzaW9uO1xuICBwcml2YXRlIF9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uPzogRXhwcmVzc2lvbjtcbiAgcHJpdmF0ZSBfX211bHRpVmlld0JsaXRFeHByZXNzaW9uPzogRXhwcmVzc2lvbjtcbiAgcHJpdmF0ZSBfX2Jsb29tRXhwcmVzc2lvbj86IEV4cHJlc3Npb247XG4gIHByaXZhdGUgX190b25lTWFwcGluZ0V4cHJlc3Npb24/OiBFeHByZXNzaW9uO1xuICBwcml2YXRlIF9fdG9uZU1hcHBpbmdNYXRlcmlhbD86IE1hdGVyaWFsO1xuICBwcml2YXRlIF9fdHJhbnNwYXJlbnRPbmx5RXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSA9IFtdO1xuICBwcml2YXRlIF9fZHJhd0Z1bmM/OiBEcmF3RnVuYztcbiAgcHJpdmF0ZSBfX2RpZmZ1c2VDdWJlVGV4dHVyZT86IEN1YmVUZXh0dXJlO1xuICBwcml2YXRlIF9fc3BlY3VsYXJDdWJlVGV4dHVyZT86IEN1YmVUZXh0dXJlO1xuICBwcml2YXRlIF9fc2hlZW5DdWJlVGV4dHVyZT86IEN1YmVUZXh0dXJlO1xuICBwcml2YXRlIF9faWJsUm90YXRpb24gPSAwO1xuICBwcml2YXRlIF9fZGlmZnVzZUlibENvbnRyaWJ1dGlvbiA9IDEuMDtcbiAgcHJpdmF0ZSBfX3NwZWN1bGFySWJsQ29udHJpYnV0aW9uID0gMS4wO1xuICBwcml2YXRlIF9fcmF5bWFyY2hpbmdJYmxTdGF0ZXMgPSBuZXcgTWFwPG51bWJlciwgc3RyaW5nPigpO1xuICBwcml2YXRlIF9fc2FtcGxlckZvckJhY2tCdWZmZXI/OiBTYW1wbGVyO1xuICAvKiogUGVyLWNvbXBvbmVudCByYXltYXJjaGluZyBtYXRlcmlhbHMgYW5kIHRoZWlyIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3Nlcy4gKi9cbiAgcHJpdmF0ZSBfX3JheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxzID0gbmV3IE1hcDxudW1iZXIsIE1hdGVyaWFsPigpO1xuICBwcml2YXRlIF9fcmF5bWFyY2hpbmdDb21wb25lbnRQYXNzZXMgPSBuZXcgTWFwPG51bWJlciwgUmVuZGVyUGFzcz4oKTtcbiAgLyoqIFNJRCBvZiB0aGUgZmlyc3QgcGVyLWNvbXBvbmVudCBwYXNzIChpdCBhcHBsaWVzIHRoZSBwZXItZnJhbWUgc2hhcmVkIG1hdGVyaWFsIHNldHVwKS4gKi9cbiAgcHJpdmF0ZSBfX3JheW1hcmNoaW5nRmlyc3RDb21wb25lbnRQYXNzU0lEID0gLTE7XG4gIC8qKiBDYWNoZWQgd29ybGQgQUFCQnMgb2YgdGhlIFNERnMsIHVzZWQgZm9yIHJheSBpbnRlcnZhbCBjbGlwcGluZyBhbmQgc2Npc3NvcnMuICovXG4gIHByaXZhdGUgX19yYXltYXJjaGluZ0FhYmJDYWNoZSA9IG5ldyBNYXA8bnVtYmVyLCB7IGFhYmJWZXJzaW9uOiBudW1iZXI7IG1hdHJpeDogbnVtYmVyW107IGFhYmI6IFJheW1hcmNoaW5nQWFiYiB9PigpO1xuICBwcml2YXRlIF9fdG9uZU1hcHBpbmdUeXBlID0gVG9uZU1hcHBpbmdUeXBlLkdUX1RvbmVNYXA7XG4gIHByaXZhdGUgX19ibG9vbUhlbHBlcjogQmxvb207XG4gIHByaXZhdGUgX19zaGFkb3dTeXN0ZW0/OiBTaGFkb3dTeXN0ZW07XG4gIHByaXZhdGUgX19zaGFkb3dFeHByZXNzaW9uczogRXhwcmVzc2lvbltdID0gW107XG4gIHByaXZhdGUgX19lbnRpdGllc0ZvclNoYWRvdzogSVNjZW5lR3JhcGhFbnRpdHlbXSA9IFtdO1xuICBwcml2YXRlIF9fcmF5bWFyY2hpbmdFeHByZXNzaW9uPzogRXhwcmVzc2lvbjtcbiAgcHJpdmF0ZSBfX3JheW1hcmNoaW5nUmVuZGVyUGFzcz86IFJlbmRlclBhc3M7XG4gIC8qKiBUaGUgbWVyZ2VkIFNERiBncmFwaCBvZiB0aGUgc2hhZG93LWNhc3RpbmcgY29tcG9uZW50cy4gKi9cbiAgcHJpdmF0ZSBfX3JheW1hcmNoaW5nU2hhZG93SnNvbj86IFNoYWRlck5vZGVKc29uO1xuICBwcml2YXRlIF9fcmF5bWFyY2hpbmdTaGFkb3dSZWd1bGFyTWF0ZXJpYWw/OiBNYXRlcmlhbDtcbiAgLyoqIFBvaW50IGxpZ2h0IHBhcmFib2xvaWQgc2hhZG93IG1hdGVyaWFscywgb25lIGZyb250L2JhY2sgcGFpciBwZXIgc2hhZG93IHNsb3QuICovXG4gIHByaXZhdGUgX19yYXltYXJjaGluZ1NoYWRvd1BvaW50U2xvdHMgPSBuZXcgTWFwPG51bWJlciwgeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0+KCk7XG4gIC8qKiBXaGV0aGVyIHRoZSBTREYgc2hhZG93IGNhc3RlcnMgYXJlIHNwbGl0IHBlciBjb21wb25lbnQgKG1pcnJvcnMgdGhlIHZpc2libGUgbWF0ZXJpYWxzKS4gKi9cbiAgcHJpdmF0ZSBfX2lzUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNb2RlID0gZmFsc2U7XG4gIC8qKiBQZXItY29tcG9uZW50IHJlZ3VsYXIgKHNwb3QgLyBkaXJlY3Rpb25hbCkgU0RGIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWxzLiAqL1xuICBwcml2YXRlIF9fcmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dSZWd1bGFyTWF0ZXJpYWxzID0gbmV3IE1hcDxudW1iZXIsIE1hdGVyaWFsPigpO1xuICAvKiogUGVyIHNoYWRvdyBzbG90LCBwZXIgY29tcG9uZW50IHBhcmFib2xvaWQgZnJvbnQvYmFjayBTREYgc2hhZG93IGNhc3RlciBtYXRlcmlhbHMuICovXG4gIHByaXZhdGUgX19yYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd1BvaW50U2xvdHMgPSBuZXcgTWFwPG51bWJlciwgTWFwPG51bWJlciwgeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0+PigpO1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG5cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fX2Jsb29tSGVscGVyID0gbmV3IEJsb29tKGVuZ2luZSk7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgYWxsIGFsbG9jYXRlZCAzRCBBUEkgcmVzb3VyY2VzIGluY2x1ZGluZyBmcmFtZSBidWZmZXJzIGFuZCB0ZXh0dXJlcy5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgaXMgY2FsbGVkIGludGVybmFsbHkgZHVyaW5nIHJlc2l6ZSBvcGVyYXRpb25zIGFuZCBjbGVhbnVwLlxuICAgKiBJdCBlbnN1cmVzIHByb3BlciByZXNvdXJjZSBtYW5hZ2VtZW50IGJ5IHJlbGVhc2luZyBHUFUgbWVtb3J5LlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19kZXN0cm95UmVzb3VyY2VzKCkge1xuICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3LmRlc3Ryb3kzREFQSVJlc291cmNlcygpO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3ID0gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdCAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0LmRlc3Ryb3kzREFQSVJlc291cmNlcygpO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdCA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXNhYS5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgPSB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmUuZGVzdHJveTNEQVBJUmVzb3VyY2VzKCk7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlID0gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlLmRlc3Ryb3kzREFQSVJlc291cmNlcygpO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgdGhpcy5fX2Jsb29tSGVscGVyLmRlc3Ryb3kzREFQSVJlc291cmNlcygpO1xuICAgIGlmICh0aGlzLl9fdGVtcG9yYWxBQSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fdGVtcG9yYWxBQS5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICAgIHRoaXMuX190ZW1wb3JhbEFBID0gdW5kZWZpbmVkO1xuICAgIH1cbiAgICB0aGlzLl9fZnJhbWUgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX2dlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX211bHRpVmlld0JsaXRFeHByZXNzaW9uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19ibG9vbUV4cHJlc3Npb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3RvbmVNYXBwaW5nRXhwcmVzc2lvbiA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fYmFja2dyb3VuZEV4cHJlc3Npb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX2JhY2tncm91bmRSZW5kZXJQYXNzID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19yYXltYXJjaGluZ0V4cHJlc3Npb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nU2hhZG93SnNvbiA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmdTaGFkb3dSZWd1bGFyTWF0ZXJpYWwgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nU2hhZG93UG9pbnRTbG90cy5jbGVhcigpO1xuICAgIHRoaXMuX19pc1JheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93TW9kZSA9IGZhbHNlO1xuICAgIHRoaXMuX19yYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMuY2xlYXIoKTtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLmNsZWFyKCk7XG4gICAgLy8gVGhlIHBhc3NlcyByZWZlcmVuY2UgdGhlIGRlc3Ryb3llZCBmcmFtZSBidWZmZXJzOyB0aGV5IGFyZSByZWNyZWF0ZWQgb24gc2V0dXAuXG4gICAgdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50UGFzc2VzLmNsZWFyKCk7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nQWFiYkNhY2hlLmNsZWFyKCk7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nSWJsU3RhdGVzLmNsZWFyKCk7XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhbGl6ZXMgdGhlIHJlbmRlcmluZyBwaXBlbGluZSB3aXRoIHRoZSBzcGVjaWZpZWQgY29uZmlndXJhdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIGNhbnZhc1dpZHRoIC0gVGhlIHdpZHRoIG9mIHRoZSByZW5kZXJpbmcgY2FudmFzIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gY2FudmFzSGVpZ2h0IC0gVGhlIGhlaWdodCBvZiB0aGUgcmVuZGVyaW5nIGNhbnZhcyBpbiBwaXhlbHNcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9wdGlvbnMgZm9yIHRoZSBwaXBlbGluZVxuICAgKiBAcGFyYW0gb3B0aW9ucy5pc1NoYWRvdyAtIFdoZXRoZXIgdG8gZW5hYmxlIHNoYWRvdyBtYXBwaW5nIChkZWZhdWx0OiBmYWxzZSlcbiAgICogQHBhcmFtIG9wdGlvbnMuaXNCbG9vbSAtIFdoZXRoZXIgdG8gZW5hYmxlIGJsb29tIHBvc3QtcHJvY2Vzc2luZyBlZmZlY3QgKGRlZmF1bHQ6IGZhbHNlKVxuICAgKiBAcGFyYW0gb3B0aW9ucy5zaGFkb3dNYXBTaXplIC0gU2l6ZSBvZiB0aGUgc2hhZG93IG1hcCB0ZXh0dXJlIGluIHBpeGVscyAoZGVmYXVsdDogMTAyNClcbiAgICogQHBhcmFtIG9wdGlvbnMuaXNTaW1wbGUgLSBXaGV0aGVyIHRvIHVzZSBzaW1wbGlmaWVkIHJlbmRlcmluZyB3aXRob3V0IHBvc3QtcHJvY2Vzc2luZyAoZGVmYXVsdDogZmFsc2UpXG4gICAqIEBwYXJhbSBvcHRpb25zLmlzVGVtcG9yYWxBQSAtIFdoZXRoZXIgdG8gZW5hYmxlIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgKGRlZmF1bHQ6IGZhbHNlKS4gSXQgcmVwbGFjZXMgdGhlIDR4IE1TQUFcbiAgICogICBvZiB0aGUgbWFpbiByZW5kZXIgdGFyZ2V0OiB0aGUgY2FtZXJhIHByb2plY3Rpb24gaXMgaml0dGVyZWQgYnkgYSBzdWItcGl4ZWwgb2Zmc2V0IGV2ZXJ5IGZyYW1lLCBhbmQgdGhlIGZyYW1lc1xuICAgKiAgIGFyZSBhY2N1bXVsYXRlZCB3aXRoIG1vdGlvbiB2ZWN0b3JzLiBJZ25vcmVkIGluIHRoZSBzaW1wbGUgbW9kZSBhbmQgZm9yIFdlYlhSIG11bHRpLXZpZXcgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAcmV0dXJucyBBIFJlc3VsdCBpbmRpY2F0aW5nIHN1Y2Nlc3Mgb3IgZmFpbHVyZSBvZiB0aGUgc2V0dXAgb3BlcmF0aW9uXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIG11c3QgYmUgY2FsbGVkIGJlZm9yZSB1c2luZyBhbnkgb3RoZXIgcGlwZWxpbmUgbWV0aG9kcy4gSXQgY3JlYXRlcyBhbGwgbmVjZXNzYXJ5XG4gICAqIGZyYW1lIGJ1ZmZlcnMsIHJlbmRlciB0YXJnZXRzLCBhbmQgZXhwcmVzc2lvbnMgYmFzZWQgb24gdGhlIHByb3ZpZGVkIGNvbmZpZ3VyYXRpb24uXG4gICAqXG4gICAqIFRoZSBtZXRob2QgYXV0b21hdGljYWxseSBkZXRlY3RzIFdlYlhSIGNhcGFiaWxpdGllcyBhbmQgY29uZmlndXJlcyBtdWx0aS12aWV3IHJlbmRlcmluZ1xuICAgKiB3aGVuIGFwcHJvcHJpYXRlIGZvciBWUiBhcHBsaWNhdGlvbnMuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgcmVzdWx0ID0gYXdhaXQgcGlwZWxpbmUuc2V0dXAoMTkyMCwgMTA4MCwge1xuICAgKiAgIGlzU2hhZG93OiB0cnVlLFxuICAgKiAgIGlzQmxvb206IHRydWUsXG4gICAqICAgc2hhZG93TWFwU2l6ZTogMjA0OFxuICAgKiB9KTtcbiAgICpcbiAgICogaWYgKHJlc3VsdC5pc0VycigpKSB7XG4gICAqICAgY29uc29sZS5lcnJvcignUGlwZWxpbmUgc2V0dXAgZmFpbGVkOicsIHJlc3VsdC5nZXRFcnIoKSk7XG4gICAqIH1cbiAgICogYGBgXG4gICAqL1xuICBhc3luYyBzZXR1cChcbiAgICBjYW52YXNXaWR0aDogbnVtYmVyLFxuICAgIGNhbnZhc0hlaWdodDogbnVtYmVyLFxuICAgIHsgaXNTaGFkb3cgPSBmYWxzZSwgaXNCbG9vbSA9IGZhbHNlLCBzaGFkb3dNYXBTaXplID0gMTAyNCwgaXNTaW1wbGUgPSBmYWxzZSwgaXNUZW1wb3JhbEFBID0gZmFsc2UgfSA9IHt9XG4gICkge1xuICAgIHRoaXMuX193aWR0aCA9IGNhbnZhc1dpZHRoO1xuICAgIHRoaXMuX19oZWlnaHQgPSBjYW52YXNIZWlnaHQ7XG4gICAgdGhpcy5fX2lzQmxvb20gPSBpc0Jsb29tO1xuICAgIHRoaXMuX19pc1NoYWRvdyA9IGlzU2hhZG93O1xuICAgIHRoaXMuX19pc1NpbXBsZSA9IGlzU2ltcGxlO1xuICAgIHRoaXMuX19pc1RlbXBvcmFsQUEgPSBpc1RlbXBvcmFsQUE7XG4gICAgdGhpcy5fX3NoYWRvd01hcFNpemUgPSBzaGFkb3dNYXBTaXplO1xuICAgIGlmICh0aGlzLl9fZnJhbWUgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIG5ldyBFcnIoe1xuICAgICAgICBtZXNzYWdlOiAnQWxyZWFkeSBzZXR1cCcsXG4gICAgICAgIGVycm9yOiB1bmRlZmluZWQsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBjb25zdCBmcmFtZSA9IG5ldyBGcmFtZSgpO1xuICAgIHRoaXMuX19mcmFtZSA9IGZyYW1lO1xuXG4gICAgaWYgKCF0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgIGNvbnN0IHNhbXBsZXJGb3JCYWNrQnVmZmVyID0gbmV3IFNhbXBsZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICAgIHdyYXBUOiBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICAgICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhck1pcG1hcExpbmVhcixcbiAgICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIH0pO1xuICAgICAgc2FtcGxlckZvckJhY2tCdWZmZXIuY3JlYXRlKCk7XG4gICAgICB0aGlzLl9fc2FtcGxlckZvckJhY2tCdWZmZXIgPSBzYW1wbGVyRm9yQmFja0J1ZmZlcjtcbiAgICAgIC8vIGNyZWF0ZSBGcmFtZSBCdWZmZXJzXG4gICAgICB0aGlzLl9fY3JlYXRlUmVuZGVyVGFyZ2V0cyhjYW52YXNXaWR0aCwgY2FudmFzSGVpZ2h0KTtcblxuICAgICAgLy8gZGVwdGggbW9tZW50IEZyYW1lQnVmZmVyXG4gICAgICBpZiAoaXNTaGFkb3cpIHtcbiAgICAgICAgdGhpcy5fX3NoYWRvd1N5c3RlbSA9IG5ldyBTaGFkb3dTeXN0ZW0odGhpcy5fX2VuZ2luZSwgc2hhZG93TWFwU2l6ZSk7XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlICE9IG51bGwgJiYgIU1pc2NVdGlsLmlzTW9iaWxlKCkpIHtcbiAgICAgICAgLy8gZ2VuZXJhdGUgbWlwbWFwcyBmb3IgcHJvY2VzcyBLSFJfbWF0ZXJpYWxzX3RyYW5zbWl0dGFuY2VcbiAgICAgICAgdGhpcy5fX2dlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24gPSB0aGlzLl9fc2V0dXBHZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UpO1xuICAgICAgfVxuXG4gICAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3ICE9IG51bGwpIHtcbiAgICAgICAgLy8gTWFrZSBCbGl0IEV4cHJlc3Npb24gaWYgVlIgTXVsdGlWaWV3IGlzIGVuYWJsZWRcbiAgICAgICAgdGhpcy5fX211bHRpVmlld0JsaXRCYWNrQnVmZmVyRXhwcmVzc2lvbiA9IHRoaXMuX19zZXR1cE11bHRpVmlld0JsaXRCYWNrQnVmZmVyRXhwcmVzc2lvbihcbiAgICAgICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdcbiAgICAgICAgKTtcbiAgICAgICAgdGhpcy5fX211bHRpVmlld0JsaXRFeHByZXNzaW9uID0gdGhpcy5fX3NldHVwTXVsdGlWaWV3QmxpdEV4cHJlc3Npb24odGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3KTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgbWFpbkZyYW1lQnVmZmVyUmVzb2x2ZSA9IHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXJSZXNvbHZlKCkhO1xuICAgICAgbGV0IHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZTogUmVuZGVyVGFyZ2V0VGV4dHVyZSA9XG4gICAgICAgIG1haW5GcmFtZUJ1ZmZlclJlc29sdmUuZ2V0Q29sb3JBdHRhY2hlZFJlbmRlclRhcmdldFRleHR1cmUoMCkhO1xuXG4gICAgICAvLyBUZW1wb3JhbCBhbnRpLWFsaWFzaW5nIChub3QgZm9yIG11bHRpLXZpZXcgcmVuZGVyaW5nLCB3aG9zZSB0YXJnZXRzIGFyZSB0ZXh0dXJlIGFycmF5cylcbiAgICAgIGlmICh0aGlzLl9faXNUZW1wb3JhbEFBQWN0aXZlKCkpIHtcbiAgICAgICAgdGhpcy5fX3RlbXBvcmFsQUEgPSBuZXcgVGVtcG9yYWxBQVN5c3RlbShcbiAgICAgICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgICAgIGNhbnZhc1dpZHRoLFxuICAgICAgICAgIGNhbnZhc0hlaWdodCxcbiAgICAgICAgICBtYWluRnJhbWVCdWZmZXJSZXNvbHZlLmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApIVxuICAgICAgICApO1xuICAgICAgICB0b25lTWFwcGluZ1RhcmdldFJlbmRlclRhcmdldFRleHR1cmUgPSB0aGlzLl9fdGVtcG9yYWxBQS5vdXRwdXRUZXh0dXJlO1xuICAgICAgfVxuXG4gICAgICAvLyBCbG9vbSBFeHByZXNzaW9uXG4gICAgICBpZiAoaXNCbG9vbSkge1xuICAgICAgICBjb25zdCB0ZXh0dXJlVG9CbG9vbSA9IHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZTtcbiAgICAgICAgY29uc3QgeyBibG9vbUV4cHJlc3Npb24sIGJsb29tZWRSZW5kZXJUYXJnZXQgfSA9IHRoaXMuX19ibG9vbUhlbHBlci5jcmVhdGVCbG9vbUV4cHJlc3Npb24oe1xuICAgICAgICAgIHRleHR1cmVUb0Jsb29tLFxuICAgICAgICAgIHBhcmFtZXRlcnM6IHt9LFxuICAgICAgICB9KTtcbiAgICAgICAgdGhpcy5fX2Jsb29tRXhwcmVzc2lvbiA9IGJsb29tRXhwcmVzc2lvbjtcbiAgICAgICAgdG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlID0gYmxvb21lZFJlbmRlclRhcmdldDtcbiAgICAgIH1cblxuICAgICAgLy8gVG9uZU1hcHBpbmcgRXhwcmVzc2lvblxuICAgICAgY29uc3QgdG9uZU1hcHBpbmdFeHByZXNzaW9uID0gdGhpcy5fX3NldHVwVG9uZU1hcHBpbmdFeHByZXNzaW9uKHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZSk7XG4gICAgICB0aGlzLl9fdG9uZU1hcHBpbmdFeHByZXNzaW9uID0gdG9uZU1hcHBpbmdFeHByZXNzaW9uO1xuICAgIH1cblxuICAgIC8vIEluaXRpYWwgRXhwcmVzc2lvblxuICAgIHRoaXMuX19pbml0aWFsRXhwcmVzc2lvbiA9IHRoaXMuX19zZXR1cEluaXRpYWxFeHByZXNzaW9uKCk7XG5cbiAgICBpZiAodGhpcy5fX2V4cHJlc3Npb25zLmxlbmd0aCA+IDApIHtcbiAgICAgIHRoaXMuc2V0RXhwcmVzc2lvbnModGhpcy5fX2V4cHJlc3Npb25zKTtcbiAgICB9XG5cbiAgICBjb25zdCBbcmF5bWFyY2hpbmdFeHByZXNzaW9uLCByYXltYXJjaGluZ1JlbmRlclBhc3NdID0gdGhpcy5fX3NldHVwUmF5bWFyY2hpbmdFeHByZXNzaW9uKCk7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nRXhwcmVzc2lvbiA9IHJheW1hcmNoaW5nRXhwcmVzc2lvbjtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmdSZW5kZXJQYXNzID0gcmF5bWFyY2hpbmdSZW5kZXJQYXNzO1xuXG4gICAgdGhpcy5fX2JhY2tncm91bmRFeHByZXNzaW9uID0gdGhpcy5fX3NldHVwQmFja2dyb3VuZEV4cHJlc3Npb24oKTtcbiAgICBpZiAodGhpcy5fX2JhY2tncm91bmRNYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fYmFja2dyb3VuZFJlbmRlclBhc3MhLnNldEJ1ZmZlckxlc3NGdWxsU2NyZWVuUmVuZGVyaW5nKHRoaXMuX19iYWNrZ3JvdW5kTWF0ZXJpYWwpO1xuICAgIH1cblxuICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG5cbiAgICAvLyBUaGUgcmVuZGVyIHRhcmdldHMgYW5kIHRoZSBzaGFkZXIgZGVmaW5pdGlvbnMgd2VyZSBjaG9zZW4gZm9yIHRoaXMgbXVsdGl2aWV3IG1vZGUuXG4gICAgdGhpcy5fX2xhc3RNdWx0aVZpZXdNb2RlID0gdGhpcy5fX2lzTXVsdGlWaWV3TW9kZSgpO1xuXG4gICAgcmV0dXJuIG5ldyBPaygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgV2ViWFIgaXMgcmVuZGVyaW5nIHdpdGggbXVsdGl2aWV3IChvbmUgbXVsdGl2aWV3IGRyYXcgd3JpdGVzIGJvdGggZXllIGxheWVycykuXG4gICAqL1xuICBwcml2YXRlIF9faXNNdWx0aVZpZXdNb2RlKCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgcmV0dXJuICh3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgPz8gZmFsc2UpICYmIHdlYlhSU3lzdGVtIS5pc011bHRpVmlldygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYnVpbGRzIHRoZSByZW5kZXIgdGFyZ2V0cyBhbmQgaW52YWxpZGF0ZXMgdGhlIHNoYWRlcnMgd2hlbiB0aGUgV2ViWFIgbXVsdGl2aWV3IG1vZGVcbiAgICogY2hhbmdlcyBkdXJpbmcgYSBzZXNzaW9uLlxuICAgKlxuICAgKiBUaGUgcGlwZWxpbmUgcGlja3MgdGhlIG11bHRpdmlldyB0YXJnZXRzIGFuZCB0aGUgYFdFQkdMMl9NVUxUSV9WSUVXYCBzaGFkZXIgZGVmaW5pdGlvbnNcbiAgICogd2hlbiBpdCBpcyBzZXQgdXAuIFdpdGhvdXQgdGhpcyByZWJ1aWxkLCBmbGlwcGluZyBgQ29uZmlnLm11bHRpVmlld0ZvcldlYlZSYCB3aGlsZSBhXG4gICAqIHNlc3Npb24gaXMgcnVubmluZyBrZWVwcyB0aGUgc2luZ2xlLWRpc3BsYXkgY2FtZXJhIHBhdGg6IHRoZSBzY2VuZSBpcyBkcmF3biBvbmNlIHdpdGhcbiAgICogb25lIGV5ZSdzIGNhbWVyYSBhbmQgYm90aCBleWVzIHNob3cgdGhlIHNhbWUgaW1hZ2UuXG4gICAqL1xuICBwcml2YXRlIF9fdXBkYXRlUmVuZGVyVGFyZ2V0c0Zvck11bHRpVmlld01vZGVDaGFuZ2UoKSB7XG4gICAgY29uc3QgaXNNdWx0aVZpZXdNb2RlID0gdGhpcy5fX2lzTXVsdGlWaWV3TW9kZSgpO1xuICAgIGlmICh0aGlzLl9fbGFzdE11bHRpVmlld01vZGUgPT09IGlzTXVsdGlWaWV3TW9kZSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fbGFzdE11bHRpVmlld01vZGUgPSBpc011bHRpVmlld01vZGU7XG4gICAgLy8gVGhlIHByb2dyYW1zIGNvbXBpbGVkIGZvciB0aGUgb3RoZXIgbW9kZSBoYXZlIChvciBsYWNrKSB0aGUgbXVsdGl2aWV3IGxheW91dC5cbiAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5fbWFrZVNoYWRlckludmFsaWRhdGVUb0FsbE1hdGVyaWFscygpO1xuICAgIHRoaXMucmVzaXplKHRoaXMuX193aWR0aCwgdGhpcy5fX2hlaWdodCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWFpbiBmcmFtZSBidWZmZXIgdXNlZCBmb3IgYmFjayBidWZmZXIgb3BlcmF0aW9ucy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGZyYW1lIGJ1ZmZlciBmb3IgYmFjayBidWZmZXIgb3BlcmF0aW9ucywgb3IgdW5kZWZpbmVkIGlmIG5vdCBhdmFpbGFibGVcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0TWFpbkZyYW1lQnVmZmVyQmFja0J1ZmZlcigpOiBGcmFtZUJ1ZmZlciB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldyAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXI7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1haW4gZnJhbWUgYnVmZmVyIHVzZWQgZm9yIHJlc29sdmUgb3BlcmF0aW9ucy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGZyYW1lIGJ1ZmZlciBmb3IgcmVzb2x2ZSBvcGVyYXRpb25zLCBvciB1bmRlZmluZWQgaWYgbm90IGF2YWlsYWJsZVxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19nZXRNYWluRnJhbWVCdWZmZXJSZXNvbHZlKCk6IEZyYW1lQnVmZmVyIHwgdW5kZWZpbmVkIHtcbiAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3ICE9IG51bGwpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0O1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYWluIGZyYW1lIGJ1ZmZlciB1c2VkIGZvciByZW5kZXJpbmcgb3BlcmF0aW9ucy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIG1haW4gZnJhbWUgYnVmZmVyLCBvciB1bmRlZmluZWQgaWYgbm90IGF2YWlsYWJsZVxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19nZXRNYWluRnJhbWVCdWZmZXIoKTogRnJhbWVCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldztcbiAgICB9XG4gICAgLy8gV2l0aG91dCBNU0FBICh0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nKSwgdGhlIHNjZW5lIGlzIHJlbmRlcmVkIGludG8gdGhlIHJlc29sdmUgdGFyZ2V0IGRpcmVjdGx5LlxuICAgIHJldHVybiB0aGlzLl9fZnJhbWVCdWZmZXJNc2FhID8/IHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmU7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nIGlzIHVzZWQ6IHJlcXVlc3RlZCBpbiBzZXR1cCwgbm90IGluIHRoZSBzaW1wbGUgbW9kZSwgYW5kIG5vdCBpbiBXZWJYUiBtb2RlXG4gICAqICh0aGUgZXllIGNhbWVyYXMgYXJlIG5vdCBqaXR0ZXJlZCwgYW5kIHN0ZXJlbyByZW5kZXJpbmcga2VlcHMgTVNBQSkuXG4gICAqL1xuICBwcml2YXRlIF9faXNUZW1wb3JhbEFBQWN0aXZlKCk6IGJvb2xlYW4ge1xuICAgIGlmICghdGhpcy5fX2lzVGVtcG9yYWxBQSB8fCB0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgLy8gUmVhZCBvbiB1c2U6IHRoZSBYUiBzdXBwb3J0IG1heSBiZSBlbmFibGVkIGFmdGVyIHRoZSBwaXBlbGluZSB3YXMgc2V0IHVwIChyZXNpemUoKSBydW5zIHNldHVwIGFnYWluKS5cbiAgICByZXR1cm4gIXRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkPy5pc1dlYlhSTW9kZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBleHByZXNzaW9ucyB0byBiZSByZW5kZXJlZCBieSB0aGUgcGlwZWxpbmUuXG4gICAqXG4gICAqIEBwYXJhbSBleHByZXNzaW9ucyAtIEFycmF5IG9mIGV4cHJlc3Npb25zIGNvbnRhaW5pbmcgcmVuZGVyIHBhc3NlcyBhbmQgZW50aXRpZXMgdG8gcmVuZGVyXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gQ29uZmlndXJhdGlvbiBvcHRpb25zIGZvciBleHByZXNzaW9uIHNldHVwXG4gICAqIEBwYXJhbSBvcHRpb25zLmlzVHJhbnNtaXNzaW9uIC0gV2hldGhlciB0byBlbmFibGUgdHJhbnNtaXNzaW9uIHJlbmRlcmluZyBmb3IgdHJhbnNwYXJlbnQgb2JqZWN0cyAoZGVmYXVsdDogdHJ1ZSlcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgY29uZmlndXJlcyB0aGUgZXhwcmVzc2lvbnMgZm9yIGJvdGggb3BhcXVlIGFuZCB0cmFuc3BhcmVudCByZW5kZXJpbmcuXG4gICAqIFdoZW4gdHJhbnNtaXNzaW9uIGlzIGVuYWJsZWQsIHRyYW5zcGFyZW50IG9iamVjdHMgYXJlIHJlbmRlcmVkIGluIGEgc2VwYXJhdGUgcGFzc1xuICAgKiB0byBzdXBwb3J0IGFkdmFuY2VkIG1hdGVyaWFsIGVmZmVjdHMgbGlrZSBnbGFzcyBhbmQgd2F0ZXIuXG4gICAqXG4gICAqIFRoZSBtZXRob2QgYXV0b21hdGljYWxseSBjbG9uZXMgZXhwcmVzc2lvbnMgZm9yIHRyYW5zcGFyZW50IHJlbmRlcmluZyBhbmQgY29uZmlndXJlc1xuICAgKiBzaGFkb3cgZXhwcmVzc2lvbnMgaWYgc2hhZG93IG1hcHBpbmcgaXMgZW5hYmxlZC5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCBleHByZXNzaW9ucyA9IFtzY2VuZUV4cHJlc3Npb24sIHVpRXhwcmVzc2lvbl07XG4gICAqIHBpcGVsaW5lLnNldEV4cHJlc3Npb25zKGV4cHJlc3Npb25zLCB7IGlzVHJhbnNtaXNzaW9uOiB0cnVlIH0pO1xuICAgKiBgYGBcbiAgICovXG4gIHB1YmxpYyBzZXRFeHByZXNzaW9ucyhcbiAgICBleHByZXNzaW9uczogRXhwcmVzc2lvbltdLFxuICAgIG9wdGlvbnM6IHtcbiAgICAgIGlzVHJhbnNtaXNzaW9uOiBib29sZWFuO1xuICAgIH0gPSB7XG4gICAgICBpc1RyYW5zbWlzc2lvbjogdHJ1ZSxcbiAgICB9XG4gICkge1xuICAgIC8vIGNvbnN0IGV4cHJlc3Npb25zT3BhcXVlID0gZXhwcmVzc2lvbnMubWFwKChleHByZXNzaW9uKSA9PiBleHByZXNzaW9uLmNsb25lKCkpO1xuICAgIGNvbnN0IGV4cHJlc3Npb25zVHJhbnNsdWNlbnQgPSBleHByZXNzaW9ucy5tYXAoZXhwcmVzc2lvbiA9PiBleHByZXNzaW9uLmNsb25lKCkpO1xuICAgIHRoaXMuX19zZXRFeHByZXNzaW9uc0lubmVyKGV4cHJlc3Npb25zLCB7XG4gICAgICBpc1RyYW5zbWlzc2lvbjogb3B0aW9ucy5pc1RyYW5zbWlzc2lvbixcbiAgICB9KTtcbiAgICBpZiAob3B0aW9ucy5pc1RyYW5zbWlzc2lvbikge1xuICAgICAgdGhpcy5fX3NldFRyYW5zcGFyZW50RXhwcmVzc2lvbnNGb3JUcmFuc21pc3Npb24oZXhwcmVzc2lvbnNUcmFuc2x1Y2VudCk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX19zaGFkb3dTeXN0ZW0gIT0gbnVsbCkge1xuICAgICAgY29uc3QgZW50aXRpZXMgPSB0aGlzLl9fZXhwcmVzc2lvbnMuZmxhdE1hcChleHByZXNzaW9uID0+XG4gICAgICAgIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzLmZsYXRNYXAocmVuZGVyUGFzcyA9PiByZW5kZXJQYXNzLmVudGl0aWVzKVxuICAgICAgKSBhcyBJU2NlbmVHcmFwaEVudGl0eVtdO1xuICAgICAgdGhpcy5fX3NoYWRvd0V4cHJlc3Npb25zID0gdGhpcy5fX3NoYWRvd1N5c3RlbS5nZXRFeHByZXNzaW9ucyhcbiAgICAgICAgZW50aXRpZXMsXG4gICAgICAgIHRoaXMuX19nZXRBZGRpdGlvbmFsU2hhZG93TWF0ZXJpYWxzKCksXG4gICAgICAgIHRoaXMuX19nZXRSYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcigpXG4gICAgICApO1xuICAgIH1cblxuICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG4gIH1cblxuICBwdWJsaWMgc2V0R2l6bW9FeHByZXNzaW9uKGV4cHJlc3Npb246IEV4cHJlc3Npb24pIHtcbiAgICB0aGlzLl9fZ2l6bW9FeHByZXNzaW9uID0gZXhwcmVzc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdGFydHMgdGhlIG1haW4gcmVuZGVyaW5nIGxvb3Agd2l0aCB0aGUgcHJvdmlkZWQgZHJhdyBmdW5jdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIGZ1bmMgLSBGdW5jdGlvbiB0byBiZSBjYWxsZWQgZWFjaCBmcmFtZSBmb3IgcmVuZGVyaW5nIG9wZXJhdGlvbnNcbiAgICogQHJldHVybnMgQSBSZXN1bHQgaW5kaWNhdGluZyBzdWNjZXNzIG9yIGZhaWx1cmUgb2Ygc3RhcnRpbmcgdGhlIHJlbmRlciBsb29wXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGJlZ2lucyB0aGUgY29udGludW91cyByZW5kZXJpbmcgbG9vcCB1c2luZyB0aGUgc3lzdGVtJ3MgcmVuZGVyIGxvb3AgbWVjaGFuaXNtLlxuICAgKiBUaGUgcHJvdmlkZWQgZnVuY3Rpb24gd2lsbCBiZSBjYWxsZWQgZXZlcnkgZnJhbWUgd2l0aCB0aGUgY3VycmVudCBmcmFtZSBvYmplY3QuXG4gICAqXG4gICAqIFRoZSBtZXRob2QgYXV0b21hdGljYWxseSBoYW5kbGVzIHNoYWRvdyBzeXN0ZW0gdXBkYXRlcywgZXhwcmVzc2lvbiBtYW5hZ2VtZW50LFxuICAgKiBhbmQgZnJhbWUgcHJvY2Vzc2luZy5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCByZXN1bHQgPSBwaXBlbGluZS5zdGFydFJlbmRlckxvb3AoKGZyYW1lKSA9PiB7XG4gICAqICAgLy8gVXBkYXRlIHNjZW5lXG4gICAqICAgZW5naW5lLnByb2Nlc3MoZnJhbWUpO1xuICAgKlxuICAgKiAgIC8vIEN1c3RvbSBwZXItZnJhbWUgbG9naWNcbiAgICogICB1cGRhdGVBbmltYXRpb25zKCk7XG4gICAqICAgaGFuZGxlSW5wdXQoKTtcbiAgICogfSk7XG4gICAqXG4gICAqIGlmIChyZXN1bHQuaXNFcnIoKSkge1xuICAgKiAgIGNvbnNvbGUuZXJyb3IoJ0ZhaWxlZCB0byBzdGFydCByZW5kZXIgbG9vcDonLCByZXN1bHQuZ2V0Um5FcnJvcigpKTtcbiAgICogfVxuICAgKiBgYGBcbiAgICovXG4gIHN0YXJ0UmVuZGVyTG9vcChmdW5jOiAoZnJhbWU6IEZyYW1lKSA9PiB2b2lkKSB7XG4gICAgaWYgKHRoaXMuX19mcmFtZSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gbmV3IEVycih7XG4gICAgICAgIG1lc3NhZ2U6ICdub3QgaW5pdGlhbGl6ZWQuJyxcbiAgICAgICAgZXJyb3I6IHVuZGVmaW5lZCxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHRoaXMuX19kcmF3RnVuYyA9IGZ1bmM7XG5cbiAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuXG4gICAgdGhpcy5fX2VuZ2luZS5zdGFydFJlbmRlckxvb3AoKCkgPT4ge1xuICAgICAgLy8gQSBtdWx0aXZpZXcgbW9kZSBjaGFuZ2UgcmVwbGFjZXMgdGhlIHJlbmRlciB0YXJnZXRzIGFuZCB0aGUgZnJhbWUuXG4gICAgICB0aGlzLl9fdXBkYXRlUmVuZGVyVGFyZ2V0c0Zvck11bHRpVmlld01vZGVDaGFuZ2UoKTtcbiAgICAgIC8vIFJlYWQgdGhlIGZpZWxkcyBldmVyeSBmcmFtZTogcmVzaXplKCkgcmVwbGFjZXMgdGhlIGZyYW1lIGFuZCB0aGUgc2hhZG93IHN5c3RlbS5cbiAgICAgIGNvbnN0IHNoYWRvd1N5c3RlbSA9IHRoaXMuX19zaGFkb3dTeXN0ZW07XG4gICAgICBpZiAoc2hhZG93U3lzdGVtICE9IG51bGwpIHtcbiAgICAgICAgLy8gdXBkYXRlIHNoYWRvdyBleHByZXNzaW9ucyBpZiBzaGFkb3cgbWFwcGluZyBpcyBlbmFibGVkXG4gICAgICAgIGNvbnN0IGVudGl0aWVzID0gdGhpcy5fX2VudGl0aWVzRm9yU2hhZG93O1xuICAgICAgICBjb25zdCBhZGRpdGlvbmFsTWF0ZXJpYWxzID0gdGhpcy5fX2dldEFkZGl0aW9uYWxTaGFkb3dNYXRlcmlhbHMoKTtcbiAgICAgICAgaWYgKHNoYWRvd1N5c3RlbS5pc0xpZ2h0Q2hhbmdlZCgpKSB7XG4gICAgICAgICAgdGhpcy5fX3NoYWRvd0V4cHJlc3Npb25zID0gc2hhZG93U3lzdGVtLmdldEV4cHJlc3Npb25zKFxuICAgICAgICAgICAgZW50aXRpZXMsXG4gICAgICAgICAgICBhZGRpdGlvbmFsTWF0ZXJpYWxzLFxuICAgICAgICAgICAgdGhpcy5fX2dldFJheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyKClcbiAgICAgICAgICApO1xuICAgICAgICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG4gICAgICAgIH1cbiAgICAgICAgc2hhZG93U3lzdGVtLnNldERlcHRoQmlhc1BWKGVudGl0aWVzLCBhZGRpdGlvbmFsTWF0ZXJpYWxzKTtcbiAgICAgIH1cbiAgICAgIC8vIFdlYkdQVSB1cGxvYWRzIG1hdGVyaWFsIHZhbHVlcyBpbiB0aGUgcHJlcmVuZGVyIHN0YWdlLCBzbyB0aGUgU0RGIHNoYWRvdyBjYXN0ZXJcbiAgICAgIC8vIHBhcmFtZXRlcnMgbXVzdCBiZSBjdXJyZW50IGJlZm9yZSBFbmdpbmUucHJvY2VzcyBydW5zLlxuICAgICAgdGhpcy5fX3N5bmNSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsUGFyYW1ldGVycygpO1xuICAgICAgdGhpcy5fX3ByZXBhcmVUZW1wb3JhbEFBRnJhbWUoKTtcbiAgICAgIGZ1bmModGhpcy5fX2ZyYW1lISk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gbmV3IE9rKCk7XG4gIH1cblxuICAvKipcbiAgICogRXhlY3V0ZXMgYSBzaW5nbGUgZnJhbWUgcmVuZGVyIHVzaW5nIHRoZSBkcmF3IGZ1bmN0aW9uIHByb3ZpZGVkIHRvIHN0YXJ0UmVuZGVyTG9vcC5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgYWxsb3dzIG1hbnVhbCBjb250cm9sIG92ZXIgZnJhbWUgcmVuZGVyaW5nIGluc3RlYWQgb2YgdXNpbmcgdGhlIGF1dG9tYXRpY1xuICAgKiByZW5kZXIgbG9vcC4gSXQgY2FsbHMgdGhlIGRyYXcgZnVuY3Rpb24gdGhhdCB3YXMgcHJvdmlkZWQgdG8gc3RhcnRSZW5kZXJMb29wLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIE1hbnVhbCBmcmFtZSByZW5kZXJpbmdcbiAgICogcGlwZWxpbmUuZHJhdygpO1xuICAgKiBgYGBcbiAgICovXG4gIGRyYXcoKSB7XG4gICAgdGhpcy5fX3VwZGF0ZVJlbmRlclRhcmdldHNGb3JNdWx0aVZpZXdNb2RlQ2hhbmdlKCk7XG4gICAgdGhpcy5fX3ByZXBhcmVUZW1wb3JhbEFBRnJhbWUoKTtcbiAgICB0aGlzLl9fZHJhd0Z1bmMhKHRoaXMuX19mcmFtZSEpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGVtcG9yYWwgYW50aS1hbGlhc2luZyBpcyBlbmFibGVkIChyZXF1ZXN0ZWQgaW4gc2V0dXAgYW5kIHN1cHBvcnRlZCBieSB0aGUgY3VycmVudCByZW5kZXIgdGFyZ2V0cykuXG4gICAqL1xuICBnZXQgaXNUZW1wb3JhbEFBKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fdGVtcG9yYWxBQSAhPSBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIERpc2NhcmRzIHRoZSBhY2N1bXVsYXRlZCBoaXN0b3J5IG9mIHRlbXBvcmFsIGFudGktYWxpYXNpbmcsIHNvIHRoYXQgdGhlIG5leHQgZnJhbWUgZG9lcyBub3QgYmxlbmQgd2l0aCB0aGVcbiAgICogcHJldmlvdXMgZnJhbWVzLiBDYWxsIGl0IHdoZW4gdGhlIHZpZXcgY2hhbmdlcyBkaXNjb250aW51b3VzbHkgKGUuZy4gYSBjYW1lcmEgY3V0KS5cbiAgICovXG4gIHJlc2V0VGVtcG9yYWxBQUhpc3RvcnkoKSB7XG4gICAgdGhpcy5fX3RlbXBvcmFsQUE/LnJlc2V0SGlzdG9yeSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSB3ZWlnaHQgb2YgdGhlIGN1cnJlbnQgZnJhbWUgaW4gdGhlIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgYmxlbmQgZm9yIHBpeGVscyB0aGF0IG1vdmUgYnkgYSBwaXhlbCBwZXIgZnJhbWVcbiAgICogb3IgbW9yZSAoMC0xLCBkZWZhdWx0IDAuMSkuIExhcmdlciB2YWx1ZXMgcmVhY3QgZmFzdGVyIHRvIGNoYW5nZXMgYW5kIHNtb290aCBsZXNzLlxuICAgKi9cbiAgc2V0IHRlbXBvcmFsQUFDdXJyZW50RnJhbWVXZWlnaHQod2VpZ2h0OiBudW1iZXIpIHtcbiAgICBpZiAodGhpcy5fX3RlbXBvcmFsQUEgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3RlbXBvcmFsQUEuY3VycmVudEZyYW1lV2VpZ2h0ID0gd2VpZ2h0O1xuICAgIH1cbiAgfVxuXG4gIGdldCB0ZW1wb3JhbEFBQ3VycmVudEZyYW1lV2VpZ2h0KCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX190ZW1wb3JhbEFBPy5jdXJyZW50RnJhbWVXZWlnaHQgPz8gMC4xO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSB3ZWlnaHQgb2YgdGhlIGN1cnJlbnQgZnJhbWUgaW4gdGhlIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgYmxlbmQgZm9yIHBpeGVscyB0aGF0IGRvIG5vdCBtb3ZlICgwLTEsIGRlZmF1bHRcbiAgICogMC4wNCkuIFNtYWxsZXIgdmFsdWVzIGF2ZXJhZ2UgbW9yZSBmcmFtZXMgb2YgdGhlIGppdHRlciBzZXF1ZW5jZSwgd2hpY2ggc3RlYWRpZXMgdGhlIGVkZ2VzIG9mIHN0aWxsIGltYWdlcztcbiAgICogc2xvd2VyIHBpeGVscyBpbnRlcnBvbGF0ZSBiZXR3ZWVuIHRoaXMgd2VpZ2h0IGFuZCB7QGxpbmsgRm9yd2FyZFJlbmRlclBpcGVsaW5lLnRlbXBvcmFsQUFDdXJyZW50RnJhbWVXZWlnaHR9LlxuICAgKi9cbiAgc2V0IHRlbXBvcmFsQUFTdGF0aWNGcmFtZVdlaWdodCh3ZWlnaHQ6IG51bWJlcikge1xuICAgIGlmICh0aGlzLl9fdGVtcG9yYWxBQSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fdGVtcG9yYWxBQS5zdGF0aWNGcmFtZVdlaWdodCA9IHdlaWdodDtcbiAgICB9XG4gIH1cblxuICBnZXQgdGVtcG9yYWxBQVN0YXRpY0ZyYW1lV2VpZ2h0KCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX190ZW1wb3JhbEFBPy5zdGF0aWNGcmFtZVdlaWdodCA/PyAwLjA0O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHNpemUgb2YgdGhlIHZhcmlhbmNlIGNsaXBwaW5nIGJveCBvZiB0aGUgdGVtcG9yYWwgYW50aS1hbGlhc2luZyBoaXN0b3J5IGluIHN0YW5kYXJkIGRldmlhdGlvbnNcbiAgICogKGRlZmF1bHQgMSkuIEEgbGFyZ2UgdmFsdWUgZWZmZWN0aXZlbHkgZGlzYWJsZXMgdGhlIGNsaXBwaW5nLCB3aGljaCBtYWtlcyB3cm9uZyBtb3Rpb24gdmVjdG9ycyB2aXNpYmxlIGFzXG4gICAqIHRyYWlscy4gRm9yIGRlYnVnZ2luZy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfc2V0VGVtcG9yYWxBQVZhcmlhbmNlQ2xpcEdhbW1hKGdhbW1hOiBudW1iZXIpIHtcbiAgICBpZiAodGhpcy5fX3RlbXBvcmFsQUEgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3RlbXBvcmFsQUEudmFyaWFuY2VDbGlwR2FtbWEgPSBnYW1tYTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogSml0dGVycyB0aGUgY2FtZXJhIGFuZCBrZWVwcyB0aGUgcHJldmlvdXMgZnJhbWUgc3RhdGUgZm9yIHRlbXBvcmFsIGFudGktYWxpYXNpbmcuIFJ1bnMgYmVmb3JlIEVuZ2luZS5wcm9jZXNzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3ByZXBhcmVUZW1wb3JhbEFBRnJhbWUoKSB7XG4gICAgaWYgKHRoaXMuX190ZW1wb3JhbEFBID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgcmVuZGVyUGFzc2VzID0gdGhpcy5fX2V4cHJlc3Npb25zLmZsYXRNYXAoZXhwcmVzc2lvbiA9PiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcyk7XG4gICAgdGhpcy5fX3RlbXBvcmFsQUEucHJlcGFyZUZyYW1lKF9nZXRUZW1wb3JhbEFBQ2FtZXJhKHRoaXMuX19lbmdpbmUsIHJlbmRlclBhc3NlcykpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlcXVlc3RzIGEgcmVmcmVzaCBvZiB0aGUgc2hhZG93IG1hcCBleHByZXNzaW9ucyBvbiB0aGUgbmV4dCBmcmFtZS5cbiAgICogVGhpcyBpcyB1c2VmdWwgd2hlbiBtYXRlcmlhbHMgd2l0aCBzaGFkb3cgc3VwcG9ydCBoYXZlIGJlZW4gY2hhbmdlZCBvciBhZGRlZFxuICAgKiAoZS5nLiwgYXBwbHlpbmcgYSBzaGFkZXIgd2l0aCBDbGFzc2ljU2hhZGVyIG5vZGUpLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBXaGVuIGEgbmV3IG1hdGVyaWFsIHdpdGggc2hhZG93IHN1cHBvcnQgaXMgYXBwbGllZCwgdGhpcyBtZXRob2Qgc2hvdWxkIGJlIGNhbGxlZFxuICAgKiB0byBlbnN1cmUgdGhlIHNoYWRvdyB0ZXh0dXJlcyBhcmUgcHJvcGVybHkgc2V0IG9uIHRoZSBuZXcgbWF0ZXJpYWwuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogLy8gQWZ0ZXIgY2hhbmdpbmcgYSBtYXRlcmlhbCB0byBvbmUgd2l0aCBzaGFkb3cgc3VwcG9ydFxuICAgKiBwaXBlbGluZS5zZXROZWVkc1NoYWRvd01hcFJlZnJlc2goKTtcbiAgICogYGBgXG4gICAqL1xuICBzZXROZWVkc1NoYWRvd01hcFJlZnJlc2goKSB7XG4gICAgdGhpcy5fX3NoYWRvd1N5c3RlbT8uc2V0TmVlZHNSZWZyZXNoKCk7XG4gIH1cblxuICAvKipcbiAgICogUmVzaXplcyB0aGUgcmVuZGVyaW5nIHBpcGVsaW5lIHRvIG1hdGNoIG5ldyBjYW52YXMgZGltZW5zaW9ucy5cbiAgICpcbiAgICogQHBhcmFtIHdpZHRoIC0gTmV3IHdpZHRoIG9mIHRoZSByZW5kZXJpbmcgY2FudmFzXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBOZXcgaGVpZ2h0IG9mIHRoZSByZW5kZXJpbmcgY2FudmFzXG4gICAqIEByZXR1cm5zIEEgUmVzdWx0IGluZGljYXRpbmcgc3VjY2VzcyBvciBmYWlsdXJlIG9mIHRoZSByZXNpemUgb3BlcmF0aW9uXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgY2FudmFzIHJlc2l6aW5nIGJ5IGRlc3Ryb3lpbmcgZXhpc3RpbmcgcmVzb3VyY2VzIGFuZCByZWNyZWF0aW5nXG4gICAqIHRoZW0gd2l0aCB0aGUgbmV3IGRpbWVuc2lvbnMuIEl0IGF1dG9tYXRpY2FsbHkgaGFuZGxlcyBXZWJYUiBjYW52YXMgc2l6aW5nIHdoZW5cbiAgICogaW4gVlIgbW9kZS5cbiAgICpcbiAgICogVGhlIG1ldGhvZCBwcmVzZXJ2ZXMgYWxsIGN1cnJlbnQgcGlwZWxpbmUgc2V0dGluZ3MgKHNoYWRvdywgYmxvb20sIGV0Yy4pIGR1cmluZyByZXNpemUuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ3Jlc2l6ZScsICgpID0+IHtcbiAgICogICBjb25zdCByZXN1bHQgPSBwaXBlbGluZS5yZXNpemUod2luZG93LmlubmVyV2lkdGgsIHdpbmRvdy5pbm5lckhlaWdodCk7XG4gICAqICAgaWYgKHJlc3VsdC5pc0VycigpKSB7XG4gICAqICAgICBjb25zb2xlLmVycm9yKCdSZXNpemUgZmFpbGVkOicsIHJlc3VsdC5nZXRFcnIoKSk7XG4gICAqICAgfVxuICAgKiB9KTtcbiAgICogYGBgXG4gICAqL1xuICByZXNpemUod2lkdGg6IFNpemUsIGhlaWdodDogU2l6ZSkge1xuICAgIGlmICh0aGlzLl9fZnJhbWUgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIG5ldyBFcnIoe1xuICAgICAgICBtZXNzYWdlOiAnbm90IGluaXRpYWxpemVkLicsXG4gICAgICAgIGVycm9yOiB1bmRlZmluZWQsXG4gICAgICB9KTtcbiAgICB9XG4gICAgLy8gUmVhZCBvbiB1c2U6IHRoZSBYUiBzdXBwb3J0IG1heSBiZSBlbmFibGVkIGFmdGVyIHRoZSBwaXBlbGluZSB3YXMgc2V0IHVwIChlbmdpbmUuZW5hYmxlWFIoKSkuXG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBpZiAoSXMuZXhpc3Qod2ViWFJTeXN0ZW0pICYmIHdlYlhSU3lzdGVtPy5pc1dlYlhSTW9kZSkge1xuICAgICAgd2lkdGggPSB3ZWJYUlN5c3RlbS5nZXRDYW52YXNXaWR0aEZvclZyKCk7XG4gICAgICBoZWlnaHQgPSB3ZWJYUlN5c3RlbS5nZXRDYW52YXNIZWlnaHRGb3JWcigpO1xuICAgIH1cblxuICAgIGlmICh3aWR0aCA8PSAwIHx8IGhlaWdodCA8PSAwKSB7XG4gICAgICBsZXQgZmFsbGJhY2tXaWR0aCA9IHRoaXMuX193aWR0aDtcbiAgICAgIGxldCBmYWxsYmFja0hlaWdodCA9IHRoaXMuX19oZWlnaHQ7XG4gICAgICBpZiAoZmFsbGJhY2tXaWR0aCA8PSAwIHx8IGZhbGxiYWNrSGVpZ2h0IDw9IDApIHtcbiAgICAgICAgY29uc3QgW2N1cnJlbnRXaWR0aCwgY3VycmVudEhlaWdodF0gPSB0aGlzLl9fZW5naW5lLmdldENhbnZhc1NpemUoKTtcbiAgICAgICAgZmFsbGJhY2tXaWR0aCA9IGN1cnJlbnRXaWR0aDtcbiAgICAgICAgZmFsbGJhY2tIZWlnaHQgPSBjdXJyZW50SGVpZ2h0O1xuICAgICAgfVxuICAgICAgaWYgKGZhbGxiYWNrV2lkdGggPD0gMCB8fCBmYWxsYmFja0hlaWdodCA8PSAwKSB7XG4gICAgICAgIGZhbGxiYWNrV2lkdGggPSAxO1xuICAgICAgICBmYWxsYmFja0hlaWdodCA9IDE7XG4gICAgICB9XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKFxuICAgICAgICBgRm9yd2FyZFJlbmRlclBpcGVsaW5lLnJlc2l6ZSByZWNlaXZlZCBub24tcG9zaXRpdmUgZGltZW5zaW9ucyAoJHt3aWR0aH14JHtoZWlnaHR9KS4gRmFsbGluZyBiYWNrIHRvICR7ZmFsbGJhY2tXaWR0aH14JHtmYWxsYmFja0hlaWdodH0uYFxuICAgICAgKTtcbiAgICAgIHdpZHRoID0gZmFsbGJhY2tXaWR0aDtcbiAgICAgIGhlaWdodCA9IGZhbGxiYWNrSGVpZ2h0O1xuICAgIH1cblxuICAgIC8vIFByZXNlcnZlIHJheW1hcmNoaW5nIG1hdGVyaWFsIGJlZm9yZSBkZXN0cm95aW5nIHJlc291cmNlc1xuICAgIGNvbnN0IHNhdmVkUmF5bWFyY2hpbmdNYXRlcmlhbCA9IHRoaXMuZ2V0UmF5bWFyY2hpbmdNYXRlcmlhbCgpO1xuXG4gICAgdGhpcy5fX2VuZ2luZS5yZXNpemVDYW52YXMod2lkdGgsIGhlaWdodCk7XG5cbiAgICB0aGlzLl9fZGVzdHJveVJlc291cmNlcygpO1xuICAgIHRoaXMuc2V0dXAod2lkdGgsIGhlaWdodCwge1xuICAgICAgaXNTaGFkb3c6IHRoaXMuX19pc1NoYWRvdyxcbiAgICAgIGlzQmxvb206IHRoaXMuX19pc0Jsb29tLFxuICAgICAgc2hhZG93TWFwU2l6ZTogdGhpcy5fX3NoYWRvd01hcFNpemUsXG4gICAgICBpc1NpbXBsZTogdGhpcy5fX2lzU2ltcGxlLFxuICAgICAgaXNUZW1wb3JhbEFBOiB0aGlzLl9faXNUZW1wb3JhbEFBLFxuICAgIH0pO1xuXG4gICAgLy8gUmVzdG9yZSByYXltYXJjaGluZyBtYXRlcmlhbCBhZnRlciBzZXR1cFxuICAgIGlmIChzYXZlZFJheW1hcmNoaW5nTWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgdGhpcy5zZXRSYXltYXJjaGluZ01hdGVyaWFsKHNhdmVkUmF5bWFyY2hpbmdNYXRlcmlhbCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIG5ldyBPaygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIElCTCAoSW1hZ2UtQmFzZWQgTGlnaHRpbmcpIGN1YmUgdGV4dHVyZXMgZm9yIHJlYWxpc3RpYyBsaWdodGluZy5cbiAgICpcbiAgICogQHBhcmFtIGRpZmZ1c2UgLSBEaWZmdXNlIElCTCBjdWJlIHRleHR1cmUgZm9yIGFtYmllbnQgbGlnaHRpbmdcbiAgICogQHBhcmFtIHNwZWN1bGFyIC0gU3BlY3VsYXIgSUJMIGN1YmUgdGV4dHVyZSBmb3IgcmVmbGVjdGlvbnNcbiAgICogQHBhcmFtIHNoZWVuIC0gT3B0aW9uYWwgc2hlZW4gSUJMIGN1YmUgdGV4dHVyZSBmb3IgZmFicmljLWxpa2UgbWF0ZXJpYWxzXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIElCTCB0ZXh0dXJlcyBwcm92aWRlIHJlYWxpc3RpYyBsaWdodGluZyBieSB1c2luZyBwcmUtY29tcHV0ZWQgZW52aXJvbm1lbnQgbWFwcy5cbiAgICogVGhlIGRpZmZ1c2UgdGV4dHVyZSBwcm92aWRlcyBhbWJpZW50IGxpZ2h0aW5nLCB3aGlsZSB0aGUgc3BlY3VsYXIgdGV4dHVyZSBwcm92aWRlc1xuICAgKiByZWZsZWN0aW9ucyBhbmQgc3BlY3VsYXIgaGlnaGxpZ2h0cy5cbiAgICpcbiAgICogVGhlIHNoZWVuIHRleHR1cmUgaXMgb3B0aW9uYWwgYW5kIHVzZWQgZm9yIG1hdGVyaWFscyB3aXRoIGZhYnJpYy1saWtlIHByb3BlcnRpZXMuIE9taXR0aW5nIGl0IGNsZWFyc1xuICAgKiBhIHByZXZpb3VzbHkgc2V0IHNoZWVuIHRleHR1cmUsIHNvIHN3aXRjaGluZyB0byBhbiBJQkwgd2l0aG91dCBzaGVlbiBmYWxscyBiYWNrIHRvIHRoZSBzcGVjdWxhciBjdWJlLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IGRpZmZ1c2VDdWJlID0gbmV3IFJuLkN1YmVUZXh0dXJlKCk7XG4gICAqIGRpZmZ1c2VDdWJlLmJhc2VVcmlUb0xvYWQgPSAnLi9hc3NldHMvaWJsL2RpZmZ1c2UvZGlmZnVzZSc7XG4gICAqIGRpZmZ1c2VDdWJlLmhkcmlGb3JtYXQgPSBSbi5IZHJpRm9ybWF0LlJHQkVfUE5HO1xuICAgKlxuICAgKiBjb25zdCBzcGVjdWxhckN1YmUgPSBuZXcgUm4uQ3ViZVRleHR1cmUoKTtcbiAgICogc3BlY3VsYXJDdWJlLmJhc2VVcmlUb0xvYWQgPSAnLi9hc3NldHMvaWJsL3NwZWN1bGFyL3NwZWN1bGFyJztcbiAgICogc3BlY3VsYXJDdWJlLmhkcmlGb3JtYXQgPSBSbi5IZHJpRm9ybWF0LlJHQkVfUE5HO1xuICAgKiBzcGVjdWxhckN1YmUubWlwbWFwTGV2ZWxOdW1iZXIgPSAxMDtcbiAgICpcbiAgICogcGlwZWxpbmUuc2V0SUJMVGV4dHVyZXMoZGlmZnVzZUN1YmUsIHNwZWN1bGFyQ3ViZSk7XG4gICAqIGBgYFxuICAgKi9cbiAgc2V0SUJMVGV4dHVyZXMoZGlmZnVzZTogQ3ViZVRleHR1cmUsIHNwZWN1bGFyOiBDdWJlVGV4dHVyZSwgc2hlZW4/OiBDdWJlVGV4dHVyZSkge1xuICAgIHRoaXMuX19kaWZmdXNlQ3ViZVRleHR1cmUgPSBkaWZmdXNlO1xuICAgIHRoaXMuX19zcGVjdWxhckN1YmVUZXh0dXJlID0gc3BlY3VsYXI7XG4gICAgdGhpcy5fX3NoZWVuQ3ViZVRleHR1cmUgPSBzaGVlbjtcbiAgICB0aGlzLl9fc2V0SWJsSW5uZXIoKTtcbiAgICB0aGlzLl9fc2V0SWJsSW5uZXJGb3JUcmFuc3BhcmVudE9ubHkoKTtcbiAgICB0aGlzLl9fYXBwbHlJYmxUb1JheW1hcmNoaW5nTWF0ZXJpYWwoKTtcblxuICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5pdGlhbCBleHByZXNzaW9uIHVzZWQgZm9yIGJ1ZmZlciBjbGVhcmluZyBhbmQgc2V0dXAuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBpbml0aWFsIGV4cHJlc3Npb24sIG9yIHVuZGVmaW5lZCBpZiBub3QgYXZhaWxhYmxlXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoZSBpbml0aWFsIGV4cHJlc3Npb24gaXMgYXV0b21hdGljYWxseSBjcmVhdGVkIGR1cmluZyBzZXR1cCBhbmQgaGFuZGxlc1xuICAgKiBjbGVhcmluZyBvZiBjb2xvciBhbmQgZGVwdGggYnVmZmVycyBiZWZvcmUgbWFpbiByZW5kZXJpbmcgYmVnaW5zLlxuICAgKi9cbiAgZ2V0SW5pdGlhbEV4cHJlc3Npb24oKTogRXhwcmVzc2lvbiB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19pbml0aWFsRXhwcmVzc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBtYXRlcmlhbCB1c2VkIHRvIGRyYXcgdGhlIHNjcmVlbi1zcGFjZSBiYWNrZ3JvdW5kLlxuICAgKlxuICAgKiBUaGUgbWF0ZXJpYWwgaXMgcmVuZGVyZWQgYnkgYSBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzICh0eXBpY2FsbHkgY3JlYXRlZCB3aXRoXG4gICAqIGBjcmVhdGVFbnZDb25zdGFudFNjcmVlblNwYWNlTWF0ZXJpYWxgKSBiZWZvcmUgdGhlIHNoYWRvdywgcmF5bWFyY2hpbmcgYW5kIG9wYXF1ZVxuICAgKiBleHByZXNzaW9ucy4gVGhlIHBhc3MgaGFzIGRlcHRoIHRlc3QgYW5kIGRlcHRoIHdyaXRlIGRpc2FibGVkLCBzbyB0aGUgYmFja2dyb3VuZFxuICAgKiBuZXZlciBvY2NsdWRlcyBzY2VuZSBvYmplY3RzIGFuZCBkb2VzIG5vdCBkZXBlbmQgb24gdGhlIGNhbWVyYSdzIG5lYXIgLyBmYXIgcGxhbmVzLFxuICAgKiBmcnVzdHVtIGN1bGxpbmcgb3IgYW55IG1lc2ggc2NhbGUuXG4gICAqXG4gICAqIFRoZSBtYXRlcmlhbCBjYW4gYmUgc2V0IGJlZm9yZSBvciBhZnRlciBgc2V0dXAoKWAuIENhbGwge0BsaW5rIHJlbW92ZUJhY2tncm91bmRNYXRlcmlhbH1cbiAgICogdG8gc3RvcCBkcmF3aW5nIHRoZSBiYWNrZ3JvdW5kLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgYmFja2dyb3VuZCBtYXRlcmlhbFxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0c1xuICAgKiBjb25zdCBiYWNrZ3JvdW5kTWF0ZXJpYWwgPSBSbi5NYXRlcmlhbEhlbHBlci5jcmVhdGVFbnZDb25zdGFudFNjcmVlblNwYWNlTWF0ZXJpYWwoZW5naW5lKTtcbiAgICogYmFja2dyb3VuZE1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoJ2NvbG9yRW52VGV4dHVyZScsIGVudmlyb25tZW50Q3ViZVRleHR1cmUsIHNhbXBsZXIpO1xuICAgKiBwaXBlbGluZS5zZXRCYWNrZ3JvdW5kTWF0ZXJpYWwoYmFja2dyb3VuZE1hdGVyaWFsKTtcbiAgICogYGBgXG4gICAqL1xuICBwdWJsaWMgc2V0QmFja2dyb3VuZE1hdGVyaWFsKG1hdGVyaWFsOiBNYXRlcmlhbCkge1xuICAgIHRoaXMuX19iYWNrZ3JvdW5kTWF0ZXJpYWwgPSBtYXRlcmlhbDtcbiAgICB0aGlzLl9fYmFja2dyb3VuZFJlbmRlclBhc3M/LnNldEJ1ZmZlckxlc3NGdWxsU2NyZWVuUmVuZGVyaW5nKG1hdGVyaWFsKTtcbiAgICBpZiAodGhpcy5fX2ZyYW1lICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1hdGVyaWFsIHVzZWQgdG8gZHJhdyB0aGUgc2NyZWVuLXNwYWNlIGJhY2tncm91bmQuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBiYWNrZ3JvdW5kIG1hdGVyaWFsLCBvciB1bmRlZmluZWQgd2hlbiBubyBiYWNrZ3JvdW5kIGlzIGRyYXduXG4gICAqL1xuICBwdWJsaWMgZ2V0QmFja2dyb3VuZE1hdGVyaWFsKCk6IE1hdGVyaWFsIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2JhY2tncm91bmRNYXRlcmlhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdG9wcyBkcmF3aW5nIHRoZSBzY3JlZW4tc3BhY2UgYmFja2dyb3VuZC5cbiAgICpcbiAgICogVGhlIG1hdGVyaWFsIGl0c2VsZiBpcyBub3QgZGVzdHJveWVkOyB0aGUgY2FsbGVyIGtlZXBzIG93bmVyc2hpcCBvZiBpdC5cbiAgICovXG4gIHB1YmxpYyByZW1vdmVCYWNrZ3JvdW5kTWF0ZXJpYWwoKSB7XG4gICAgdGhpcy5fX2JhY2tncm91bmRNYXRlcmlhbCA9IHVuZGVmaW5lZDtcbiAgICBpZiAodGhpcy5fX2ZyYW1lICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHRvbmUgbWFwcGluZyBleHByZXNzaW9uIHVzZWQgZm9yIEhEUiB0byBMRFIgY29udmVyc2lvbi5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHRvbmUgbWFwcGluZyBleHByZXNzaW9uLCBvciB1bmRlZmluZWQgaWYgbm90IGF2YWlsYWJsZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgdG9uZSBtYXBwaW5nIGV4cHJlc3Npb24gaXMgY3JlYXRlZCBkdXJpbmcgc2V0dXAgd2hlbiBub3QgaW4gc2ltcGxlIG1vZGUuXG4gICAqIEl0IGhhbmRsZXMgdGhlIGNvbnZlcnNpb24gZnJvbSBoaWdoIGR5bmFtaWMgcmFuZ2UgcmVuZGVyaW5nIHRvIGxvdyBkeW5hbWljIHJhbmdlXG4gICAqIG91dHB1dCBzdWl0YWJsZSBmb3IgZGlzcGxheSBkZXZpY2VzLlxuICAgKi9cbiAgZ2V0VG9uZU1hcHBpbmdFeHByZXNzaW9uKCk6IEV4cHJlc3Npb24gfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fdG9uZU1hcHBpbmdFeHByZXNzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGNvbnRyaWJ1dGlvbiBmYWN0b3IgZm9yIGRpZmZ1c2UgSUJMIGxpZ2h0aW5nLlxuICAgKlxuICAgKiBAcGFyYW0gdmFsdWUgLSBDb250cmlidXRpb24gZmFjdG9yICgwLjAgdG8gMS4wIG9yIGhpZ2hlciBmb3Igb3Zlci1leHBvc3VyZSBlZmZlY3RzKVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBjb250cm9scyBob3cgbXVjaCB0aGUgZGlmZnVzZSBJQkwgdGV4dHVyZSBjb250cmlidXRlcyB0byB0aGUgZmluYWwgbGlnaHRpbmcuXG4gICAqIEEgdmFsdWUgb2YgMC4wIGRpc2FibGVzIGRpZmZ1c2UgSUJMLCB3aGlsZSAxLjAgcHJvdmlkZXMgZnVsbCBjb250cmlidXRpb24uXG4gICAqIFZhbHVlcyBncmVhdGVyIHRoYW4gMS4wIGNhbiBiZSB1c2VkIGZvciBhcnRpc3RpYyBvdmVyLWV4cG9zdXJlIGVmZmVjdHMuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogLy8gUmVkdWNlIGFtYmllbnQgbGlnaHRpbmdcbiAgICogcGlwZWxpbmUuc2V0RGlmZnVzZUlCTENvbnRyaWJ1dGlvbigwLjUpO1xuICAgKlxuICAgKiAvLyBEaXNhYmxlIGRpZmZ1c2UgSUJMXG4gICAqIHBpcGVsaW5lLnNldERpZmZ1c2VJQkxDb250cmlidXRpb24oMC4wKTtcbiAgICpcbiAgICogLy8gT3Zlci1leHBvc2UgZm9yIGFydGlzdGljIGVmZmVjdFxuICAgKiBwaXBlbGluZS5zZXREaWZmdXNlSUJMQ29udHJpYnV0aW9uKDIuMCk7XG4gICAqIGBgYFxuICAgKi9cbiAgc2V0RGlmZnVzZUlCTENvbnRyaWJ1dGlvbih2YWx1ZTogbnVtYmVyKSB7XG4gICAgdGhpcy5fX2RpZmZ1c2VJYmxDb250cmlidXRpb24gPSB2YWx1ZTtcbiAgICB0aGlzLl9fYXBwbHlJYmxUb1JheW1hcmNoaW5nTWF0ZXJpYWwoKTtcbiAgICBmb3IgKGNvbnN0IGV4cHJlc3Npb24gb2YgdGhpcy5fX2V4cHJlc3Npb25zKSB7XG4gICAgICBmb3IgKGNvbnN0IHJlbmRlclBhc3Mgb2YgZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgZm9yIChjb25zdCBlbnRpdHkgb2YgcmVuZGVyUGFzcy5lbnRpdGllcykge1xuICAgICAgICAgIGNvbnN0IG1lc2hSZW5kZXJlckNvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldE1lc2hSZW5kZXJlcigpO1xuICAgICAgICAgIGlmIChJcy5leGlzdChtZXNoUmVuZGVyZXJDb21wb25lbnQpKSB7XG4gICAgICAgICAgICBtZXNoUmVuZGVyZXJDb21wb25lbnQuZGlmZnVzZUN1YmVNYXBDb250cmlidXRpb24gPSB2YWx1ZTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIHRoaXMuX190cmFuc3BhcmVudE9ubHlFeHByZXNzaW9ucykge1xuICAgICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJlbmRlclBhc3MuZW50aXRpZXMpIHtcbiAgICAgICAgICBjb25zdCBtZXNoUmVuZGVyZXJDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXIoKTtcbiAgICAgICAgICBpZiAoSXMuZXhpc3QobWVzaFJlbmRlcmVyQ29tcG9uZW50KSkge1xuICAgICAgICAgICAgbWVzaFJlbmRlcmVyQ29tcG9uZW50LmRpZmZ1c2VDdWJlTWFwQ29udHJpYnV0aW9uID0gdmFsdWU7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGNvbnRyaWJ1dGlvbiBmYWN0b3IgZm9yIHNwZWN1bGFyIElCTCByZWZsZWN0aW9ucy5cbiAgICpcbiAgICogQHBhcmFtIHZhbHVlIC0gQ29udHJpYnV0aW9uIGZhY3RvciAoMC4wIHRvIDEuMCBvciBoaWdoZXIgZm9yIG92ZXItZXhwb3N1cmUgZWZmZWN0cylcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgY29udHJvbHMgaG93IG11Y2ggdGhlIHNwZWN1bGFyIElCTCB0ZXh0dXJlIGNvbnRyaWJ1dGVzIHRvIHJlZmxlY3Rpb25zXG4gICAqIGFuZCBzcGVjdWxhciBoaWdobGlnaHRzLiBBIHZhbHVlIG9mIDAuMCBkaXNhYmxlcyBzcGVjdWxhciBJQkwsIHdoaWxlIDEuMCBwcm92aWRlc1xuICAgKiBmdWxsIGNvbnRyaWJ1dGlvbi4gVmFsdWVzIGdyZWF0ZXIgdGhhbiAxLjAgY2FuIGNyZWF0ZSBvdmVyLWV4cG9zZWQgcmVmbGVjdGlvbnMuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogLy8gU3VidGxlIHJlZmxlY3Rpb25zXG4gICAqIHBpcGVsaW5lLnNldFNwZWN1bGFySUJMQ29udHJpYnV0aW9uKDAuMyk7XG4gICAqXG4gICAqIC8vIE5vIHJlZmxlY3Rpb25zXG4gICAqIHBpcGVsaW5lLnNldFNwZWN1bGFySUJMQ29udHJpYnV0aW9uKDAuMCk7XG4gICAqXG4gICAqIC8vIEVuaGFuY2VkIHJlZmxlY3Rpb25zXG4gICAqIHBpcGVsaW5lLnNldFNwZWN1bGFySUJMQ29udHJpYnV0aW9uKDEuNSk7XG4gICAqIGBgYFxuICAgKi9cbiAgc2V0U3BlY3VsYXJJQkxDb250cmlidXRpb24odmFsdWU6IG51bWJlcikge1xuICAgIHRoaXMuX19zcGVjdWxhcklibENvbnRyaWJ1dGlvbiA9IHZhbHVlO1xuICAgIHRoaXMuX19hcHBseUlibFRvUmF5bWFyY2hpbmdNYXRlcmlhbCgpO1xuICAgIGZvciAoY29uc3QgZXhwcmVzc2lvbiBvZiB0aGlzLl9fZXhwcmVzc2lvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgcmVuZGVyUGFzcyBvZiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiByZW5kZXJQYXNzLmVudGl0aWVzKSB7XG4gICAgICAgICAgY29uc3QgbWVzaFJlbmRlcmVyQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaFJlbmRlcmVyKCk7XG4gICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2hSZW5kZXJlckNvbXBvbmVudCkpIHtcbiAgICAgICAgICAgIG1lc2hSZW5kZXJlckNvbXBvbmVudC5zcGVjdWxhckN1YmVNYXBDb250cmlidXRpb24gPSB2YWx1ZTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIHRoaXMuX190cmFuc3BhcmVudE9ubHlFeHByZXNzaW9ucykge1xuICAgICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJlbmRlclBhc3MuZW50aXRpZXMpIHtcbiAgICAgICAgICBjb25zdCBtZXNoUmVuZGVyZXJDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXIoKTtcbiAgICAgICAgICBpZiAoSXMuZXhpc3QobWVzaFJlbmRlcmVyQ29tcG9uZW50KSkge1xuICAgICAgICAgICAgbWVzaFJlbmRlcmVyQ29tcG9uZW50LnNwZWN1bGFyQ3ViZU1hcENvbnRyaWJ1dGlvbiA9IHZhbHVlO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSByb3RhdGlvbiBvZiB0aGUgSUJMIGVudmlyb25tZW50IGluIHJhZGlhbnMuXG4gICAqXG4gICAqIEBwYXJhbSByYWRpYW4gLSBSb3RhdGlvbiBhbmdsZSBpbiByYWRpYW5zXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGFsbG93cyByb3RhdGluZyB0aGUgSUJMIGVudmlyb25tZW50IHRvIG1hdGNoIHRoZSBkZXNpcmVkIGxpZ2h0aW5nXG4gICAqIGRpcmVjdGlvbi4gVGhpcyBpcyB1c2VmdWwgd2hlbiB0aGUgSUJMIGRvZXNuJ3QgYWxpZ24gd2l0aCB0aGUgc2NlbmUncyBsaWdodGluZ1xuICAgKiByZXF1aXJlbWVudHMgb3IgZm9yIGFydGlzdGljIGNvbnRyb2wgb3ZlciB0aGUgZW52aXJvbm1lbnQgbGlnaHRpbmcuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogLy8gUm90YXRlIElCTCBieSA5MCBkZWdyZWVzXG4gICAqIHBpcGVsaW5lLnNldElCTFJvdGF0aW9uKE1hdGguUEkgLyAyKTtcbiAgICpcbiAgICogLy8gUm90YXRlIElCTCBieSAxODAgZGVncmVlc1xuICAgKiBwaXBlbGluZS5zZXRJQkxSb3RhdGlvbihNYXRoLlBJKTtcbiAgICpcbiAgICogLy8gQW5pbWF0ZSBJQkwgcm90YXRpb25cbiAgICogbGV0IHJvdGF0aW9uID0gMDtcbiAgICogc2V0SW50ZXJ2YWwoKCkgPT4ge1xuICAgKiAgIHJvdGF0aW9uICs9IDAuMDE7XG4gICAqICAgcGlwZWxpbmUuc2V0SUJMUm90YXRpb24ocm90YXRpb24pO1xuICAgKiB9LCAxNik7XG4gICAqIGBgYFxuICAgKi9cbiAgc2V0SUJMUm90YXRpb24ocmFkaWFuOiBudW1iZXIpIHtcbiAgICB0aGlzLl9faWJsUm90YXRpb24gPSByYWRpYW47XG4gICAgdGhpcy5fX2FwcGx5SWJsVG9SYXltYXJjaGluZ01hdGVyaWFsKCk7XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIHRoaXMuX19leHByZXNzaW9ucykge1xuICAgICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJlbmRlclBhc3MuZW50aXRpZXMpIHtcbiAgICAgICAgICBjb25zdCBtZXNoUmVuZGVyZXJDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXIoKTtcbiAgICAgICAgICBpZiAoSXMuZXhpc3QobWVzaFJlbmRlcmVyQ29tcG9uZW50KSkge1xuICAgICAgICAgICAgbWVzaFJlbmRlcmVyQ29tcG9uZW50LnJvdGF0aW9uT2ZDdWJlTWFwID0gcmFkaWFuO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdG8gY29uZmlndXJlIGV4cHJlc3Npb25zIGZvciBvcGFxdWUgYW5kIGJsZW5kZWQgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gZXhwcmVzc2lvbnMgLSBBcnJheSBvZiBleHByZXNzaW9ucyB0byBjb25maWd1cmVcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9wdGlvbnNcbiAgICogQHBhcmFtIG9wdGlvbnMuaXNUcmFuc21pc3Npb24gLSBXaGV0aGVyIHRyYW5zbWlzc2lvbiByZW5kZXJpbmcgaXMgZW5hYmxlZFxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXRFeHByZXNzaW9uc0lubmVyKFxuICAgIGV4cHJlc3Npb25zOiBFeHByZXNzaW9uW10sXG4gICAgb3B0aW9uczoge1xuICAgICAgaXNUcmFuc21pc3Npb246IGJvb2xlYW47XG4gICAgfSA9IHtcbiAgICAgIGlzVHJhbnNtaXNzaW9uOiB0cnVlLFxuICAgIH1cbiAgKSB7XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIGV4cHJlc3Npb25zKSB7XG4gICAgICBmb3IgKGNvbnN0IHJwIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIHJwLnNldFRvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcyh0cnVlKTtcbiAgICAgICAgcnAuc2V0VG9SZW5kZXJCbGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzKHRydWUpO1xuICAgICAgICBycC5zZXRUb1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXModHJ1ZSk7XG4gICAgICAgIGlmIChvcHRpb25zLmlzVHJhbnNtaXNzaW9uKSB7XG4gICAgICAgICAgLy8gaWYgb3B0aW9ucy5pc1RyYW5zbWlzc2lvbiBpcyB0cnVlLCBzZXQgdG9SZW5kZXJUcmFuc3BhcmVudFByaW1pdGl2ZXMgdG8gZmFsc2UsXG4gICAgICAgICAgLy8gYmVjYXVzZSB0cmFuc3BhcmVudCBwcmltaXRpdmVzIGFyZSByZW5kZXJlZCBpbiBsYXRlciBleHByZXNzaW9uLlxuICAgICAgICAgIHJwLnNldFRvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzKGZhbHNlKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAvLyBpZiBvcHRpb25zLmlzVHJhbnNtaXNzaW9uIGlzIGZhbHNlLCBzZXQgdG9SZW5kZXJUcmFuc3BhcmVudFByaW1pdGl2ZXMgdG8gdHJ1ZS5cbiAgICAgICAgICAvLyBiZWNhdXNlIHRyYW5zcGFyZW50IHByaW1pdGl2ZXMgYXJlIHJlbmRlcmVkIGluIHRoaXMgZXhwcmVzc2lvbiBhcyB3ZWxsIGFzIG9wYXF1ZSBwcmltaXRpdmVzLlxuICAgICAgICAgIHJwLnNldFRvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzKHRydWUpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gY2xlYXJpbmcgZGVwdGggaXMgZG9uZSBpbiBpbml0aWFsIGV4cHJlc3Npb24uIHNvIG5vIG5lZWQgdG8gY2xlYXIgZGVwdGggaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICAgICAgcnAudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgICAgIGlmICghdGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICAgICAgY29uc3QgbWFpbkZyYW1lQnVmZmVyID0gdGhpcy5fX2dldE1haW5GcmFtZUJ1ZmZlcigpO1xuICAgICAgICAgIGlmIChtYWluRnJhbWVCdWZmZXIgIT0gbnVsbCkge1xuICAgICAgICAgICAgcnAuc2V0RnJhbWVidWZmZXIobWFpbkZyYW1lQnVmZmVyKTtcbiAgICAgICAgICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNc2FhICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgcnAuc2V0UmVzb2x2ZUZyYW1lYnVmZmVyKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmUhKTtcbiAgICAgICAgICAgICAgcnAuc2V0UmVzb2x2ZUZyYW1lYnVmZmVyMih0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlISk7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldyA9PSBudWxsKSB7XG4gICAgICAgICAgICAgIC8vIE5vIE1TQUEgKHRlbXBvcmFsIGFudGktYWxpYXNpbmcpOiB0aGUgcmVuZGVyIHRhcmdldCBpcyBjb3BpZWQgaW50byB0aGUgYmFjayBidWZmZXIgdGhhdCB0aGVcbiAgICAgICAgICAgICAgLy8gdHJhbnNtaXNzaW9uIHBhc3Mgc2FtcGxlcy5cbiAgICAgICAgICAgICAgcnAuc2V0UmVzb2x2ZUZyYW1lYnVmZmVyKHVuZGVmaW5lZCk7XG4gICAgICAgICAgICAgIHJwLnNldFJlc29sdmVGcmFtZWJ1ZmZlcjIodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19leHByZXNzaW9ucyA9IGV4cHJlc3Npb25zO1xuICAgIHRoaXMuX19zZXRJYmxJbm5lcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCB0byBjb25maWd1cmUgZXhwcmVzc2lvbnMgc3BlY2lmaWNhbGx5IGZvciB0cmFuc3BhcmVudCBvYmplY3QgdHJhbnNtaXNzaW9uLlxuICAgKlxuICAgKiBAcGFyYW0gZXhwcmVzc2lvbnMgLSBBcnJheSBvZiBleHByZXNzaW9ucyB0byBjb25maWd1cmUgZm9yIHRyYW5zbWlzc2lvblxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBzZXRzIHVwIGV4cHJlc3Npb25zIGZvciByZW5kZXJpbmcgdHJhbnNwYXJlbnQgb2JqZWN0cyB3aXRoIHRyYW5zbWlzc2lvblxuICAgKiBlZmZlY3RzIGxpa2UgZ2xhc3MgYW5kIHdhdGVyLiBJdCBjb25maWd1cmVzIGJhY2sgYnVmZmVyIGFjY2VzcyBmb3IgcmVmcmFjdGlvbiBlZmZlY3RzLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXRUcmFuc3BhcmVudEV4cHJlc3Npb25zRm9yVHJhbnNtaXNzaW9uKGV4cHJlc3Npb25zOiBFeHByZXNzaW9uW10pIHtcbiAgICBmb3IgKGNvbnN0IGV4cHJlc3Npb24gb2YgZXhwcmVzc2lvbnMpIHtcbiAgICAgIGV4cHJlc3Npb24udHJ5VG9TZXRVbmlxdWVOYW1lKCdtb2RlbFRyYW5zcGFyZW50Rm9yVHJhbnNtaXNzaW9uJywgdHJ1ZSk7XG4gICAgICBmb3IgKGNvbnN0IHJwIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIHJwLnNldFRvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcyhmYWxzZSk7IC8vIG5vdCB0byByZW5kZXIgb3BhcXVlIHByaW1pdGl2ZXMgaW4gdHJhbnNtaXNzaW9uIGV4cHJlc3Npb24uXG4gICAgICAgIHJwLnNldFRvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzKHRydWUpO1xuICAgICAgICBycC5zZXRUb1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMoZmFsc2UpO1xuICAgICAgICBycC5zZXRUb1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMoZmFsc2UpO1xuICAgICAgICBycC50b0NsZWFyRGVwdGhCdWZmZXIgPSBmYWxzZTtcbiAgICAgICAgLy8gVGhpcyBjbG9uZSBkcmF3cyB0cmFuc2x1Y2VudCBwcmltaXRpdmVzIG92ZXIgdGhlIGFscmVhZHkgcmVuZGVyZWQgbWFpbiBpbWFnZSwgYW5kIGl0XG4gICAgICAgIC8vIHJlbmRlcnMgaW50byB0aGUgbWFpbiBmcmFtZWJ1ZmZlciwgc28gY2xlYXJpbmcgdGhlIGNvbG9yIGJ1ZmZlciBoZXJlIHdvdWxkIHdpcGUgdGhlXG4gICAgICAgIC8vIG1haW4gcGFzcy4gVGhlIGNsZWFyIGZsYWdzIGFyZSBpbmhlcml0ZWQgZnJvbSB0aGUgYXBwbGljYXRpb24ncyByZW5kZXIgcGFzcy5cbiAgICAgICAgcnAudG9DbGVhckNvbG9yQnVmZmVyID0gZmFsc2U7XG4gICAgICAgIC8vIHJwLmlzRGVwdGhUZXN0ID0gZmFsc2U7XG4gICAgICAgIC8vIHJwLmRlcHRoV3JpdGVNYXNrID0gZmFsc2U7XG4gICAgICAgIGlmICghdGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICAgICAgcnAuc2V0RnJhbWVidWZmZXIodGhpcy5fX2dldE1haW5GcmFtZUJ1ZmZlcigpISk7XG4gICAgICAgICAgLy8gV2l0aG91dCBNU0FBLCB0aGUgbWFpbiByZW5kZXIgdGFyZ2V0IGlzIHRoZSByZXNvbHZlIHRhcmdldCBpdHNlbGYuXG4gICAgICAgICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgIT0gbnVsbCkge1xuICAgICAgICAgICAgcnAuc2V0UmVzb2x2ZUZyYW1lYnVmZmVyKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmUpO1xuICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBycC5zZXRSZXNvbHZlRnJhbWVidWZmZXIodW5kZWZpbmVkKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgZm9yIChjb25zdCBlbnRpdHkgb2YgcnAuZW50aXRpZXMpIHtcbiAgICAgICAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoKCk7XG4gICAgICAgICAgICBpZiAoSXMuZXhpc3QobWVzaENvbXBvbmVudCkpIHtcbiAgICAgICAgICAgICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaDtcbiAgICAgICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2gpKSB7XG4gICAgICAgICAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtZXNoLmdldFByaW1pdGl2ZU51bWJlcigpOyBpKyspIHtcbiAgICAgICAgICAgICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2guZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICAgICAgICAgICAgICBwcmltaXRpdmUubWF0ZXJpYWwuc2V0VGV4dHVyZVBhcmFtZXRlcihcbiAgICAgICAgICAgICAgICAgICAgJ2JhY2tCdWZmZXJUZXh0dXJlJyxcbiAgICAgICAgICAgICAgICAgICAgdGhpcy5fX2dldE1haW5GcmFtZUJ1ZmZlckJhY2tCdWZmZXIoKSEuZ2V0Q29sb3JBdHRhY2hlZFJlbmRlclRhcmdldFRleHR1cmUoMCkhLFxuICAgICAgICAgICAgICAgICAgICB0aGlzLl9fc2FtcGxlckZvckJhY2tCdWZmZXIhXG4gICAgICAgICAgICAgICAgICApO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fdHJhbnNwYXJlbnRPbmx5RXhwcmVzc2lvbnMgPSBleHByZXNzaW9ucztcbiAgICB0aGlzLl9fc2V0SWJsSW5uZXJGb3JUcmFuc3BhcmVudE9ubHkoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWZyZXNoZXMgdGhlIGJhY2sgYnVmZmVyIHRleHR1cmUgb24gYWxsIHRyYW5zcGFyZW50IG1hdGVyaWFscy5cbiAgICogVGhpcyBpcyB1c2VmdWwgd2hlbiBtYXRlcmlhbHMgYXJlIGR5bmFtaWNhbGx5IGNoYW5nZWQgYW5kIG5lZWQgdG8gaGF2ZVxuICAgKiB0aGUgYmFjayBidWZmZXIgdGV4dHVyZSByZS1hcHBsaWVkIGZvciB0cmFuc21pc3Npb24gcmVuZGVyaW5nLlxuICAgKlxuICAgKiBDYWxsIHRoaXMgbWV0aG9kIGFmdGVyIGNoYW5naW5nIG1hdGVyaWFscyBvbiBlbnRpdGllcyB0aGF0IHVzZSB0cmFuc21pc3Npb25cbiAgICogdG8gZW5zdXJlIHRoZSBiYWNrIGJ1ZmZlciB0ZXh0dXJlIGlzIHByb3Blcmx5IHNldC5cbiAgICovXG4gIHB1YmxpYyByZWZyZXNoQmFja0J1ZmZlclRleHR1cmVPblRyYW5zcGFyZW50TWF0ZXJpYWxzKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgYmFja0J1ZmZlclRleHR1cmUgPSB0aGlzLl9fZ2V0TWFpbkZyYW1lQnVmZmVyQmFja0J1ZmZlcigpPy5nZXRDb2xvckF0dGFjaGVkUmVuZGVyVGFyZ2V0VGV4dHVyZSgwKTtcbiAgICBjb25zdCBzYW1wbGVyID0gdGhpcy5fX3NhbXBsZXJGb3JCYWNrQnVmZmVyO1xuICAgIGlmIChiYWNrQnVmZmVyVGV4dHVyZSA9PSBudWxsIHx8IHNhbXBsZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IGV4cHJlc3Npb24gb2YgdGhpcy5fX3RyYW5zcGFyZW50T25seUV4cHJlc3Npb25zKSB7XG4gICAgICBmb3IgKGNvbnN0IHJwIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJwLmVudGl0aWVzKSB7XG4gICAgICAgICAgY29uc3QgbWVzaENvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldE1lc2goKTtcbiAgICAgICAgICBpZiAoSXMuZXhpc3QobWVzaENvbXBvbmVudCkpIHtcbiAgICAgICAgICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgICAgICAgICBpZiAoSXMuZXhpc3QobWVzaCkpIHtcbiAgICAgICAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtZXNoLmdldFByaW1pdGl2ZU51bWJlcigpOyBpKyspIHtcbiAgICAgICAgICAgICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgICAgICAgICAgIHByaW1pdGl2ZS5tYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKCdiYWNrQnVmZmVyVGV4dHVyZScsIGJhY2tCdWZmZXJUZXh0dXJlLCBzYW1wbGVyKTtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuZCBjb25maWd1cmVzIHRoZSBpbml0aWFsIGV4cHJlc3Npb24gZm9yIGJ1ZmZlciBjbGVhcmluZy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGNvbmZpZ3VyZWQgaW5pdGlhbCBleHByZXNzaW9uXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldHVwSW5pdGlhbEV4cHJlc3Npb24oKSB7XG4gICAgY29uc3QgZXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgZXhwcmVzc2lvbi50cnlUb1NldFVuaXF1ZU5hbWUoJ0luaXRpYWwnLCB0cnVlKTtcblxuICAgIC8vIHJlbmRlciBwYXNzIHRvIGNsZWFyIGJ1ZmZlcnMgb2YgcmVuZGVyIHRleHR1cmVcbiAgICBjb25zdCBpbml0aWFsUmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgIGluaXRpYWxSZW5kZXJQYXNzLmNsZWFyQ29sb3IgPSBWZWN0b3I0LmZyb21Db3B5QXJyYXk0KFswLjAsIDAuMCwgMC4wLCAwLjBdKTtcbiAgICBpbml0aWFsUmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIgPSB0cnVlO1xuICAgIGluaXRpYWxSZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IHRydWU7XG4gICAgaW5pdGlhbFJlbmRlclBhc3MuaXNPdXRwdXRGb3JWciA9IHRydWU7XG4gICAgaW5pdGlhbFJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdJbml0aWFsUmVuZGVyUGFzcycsIHRydWUpO1xuICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtpbml0aWFsUmVuZGVyUGFzc10pO1xuXG4gICAgLy8gcmVuZGVyIHBhc3MgdG8gY2xlYXIgYnVmZmVycyBvZiBmcmFtZWJ1ZmZlclxuICAgIGlmICghdGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICBjb25zdCBpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyID0gbmV3IFJlbmRlclBhc3ModGhpcy5fX2VuZ2luZSk7XG4gICAgICBpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyLmNsZWFyQ29sb3IgPSBWZWN0b3I0LmZyb21Db3B5QXJyYXk0KFswLjAsIDAuMCwgMC4wLCAwLjBdKTtcbiAgICAgIGluaXRpYWxSZW5kZXJQYXNzRm9yRnJhbWVCdWZmZXIudG9DbGVhckNvbG9yQnVmZmVyID0gdHJ1ZTtcbiAgICAgIGluaXRpYWxSZW5kZXJQYXNzRm9yRnJhbWVCdWZmZXIudG9DbGVhckRlcHRoQnVmZmVyID0gdHJ1ZTtcbiAgICAgIGluaXRpYWxSZW5kZXJQYXNzRm9yRnJhbWVCdWZmZXIuc2V0RnJhbWVidWZmZXIodGhpcy5fX2dldE1haW5GcmFtZUJ1ZmZlcigpISk7XG4gICAgICBpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyLnRyeVRvU2V0VW5pcXVlTmFtZSgnSW5pdGlhbFJlbmRlclBhc3NGb3JGcmFtZUJ1ZmZlcicsIHRydWUpO1xuICAgICAgZXhwcmVzc2lvbi5hZGRSZW5kZXJQYXNzZXMoW2luaXRpYWxSZW5kZXJQYXNzRm9yRnJhbWVCdWZmZXJdKTtcbiAgICB9XG5cbiAgICByZXR1cm4gZXhwcmVzc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHJlbmRlciB0YXJnZXRzIGFuZCBmcmFtZSBidWZmZXJzIGJhc2VkIG9uIGNhbnZhcyBkaW1lbnNpb25zIGFuZCBXZWJYUiBzdXBwb3J0LlxuICAgKlxuICAgKiBAcGFyYW0gY2FudmFzV2lkdGggLSBXaWR0aCBvZiB0aGUgY2FudmFzXG4gICAqIEBwYXJhbSBjYW52YXNIZWlnaHQgLSBIZWlnaHQgb2YgdGhlIGNhbnZhc1xuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBhdXRvbWF0aWNhbGx5IGRldGVjdHMgV2ViWFIgbXVsdGktdmlldyBzdXBwb3J0IGFuZCBjcmVhdGVzIGFwcHJvcHJpYXRlXG4gICAqIHJlbmRlciB0YXJnZXRzLiBGb3IgVlIsIGl0IGNyZWF0ZXMgdGV4dHVyZSBhcnJheXMgZm9yIG11bHRpLXZpZXcgcmVuZGVyaW5nLlxuICAgKiBGb3IgcmVndWxhciByZW5kZXJpbmcsIGl0IGNyZWF0ZXMgTVNBQSBmcmFtZSBidWZmZXJzIHdpdGggcmVzb2x2ZSB0YXJnZXRzLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19jcmVhdGVSZW5kZXJUYXJnZXRzKGNhbnZhc1dpZHRoOiBudW1iZXIsIGNhbnZhc0hlaWdodDogbnVtYmVyKSB7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgaWYgKFxuICAgICAgSXMuZXhpc3Qod2ViWFJTeXN0ZW0pICYmXG4gICAgICB3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgJiZcbiAgICAgIGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmlzU3VwcG9ydE11bHRpVmlld1ZSUmVuZGVyaW5nKHRoaXMuX19lbmdpbmUpXG4gICAgKSB7XG4gICAgICBjb25zdCBmcmFtZWJ1ZmZlck11bHRpVmlldyA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXJUZXh0dXJlQXJyYXlGb3JNdWx0aVZpZXcodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogY2FudmFzV2lkdGggLyAyLFxuICAgICAgICBoZWlnaHQ6IGNhbnZhc0hlaWdodCxcbiAgICAgICAgYXJyYXlMZW5ndGg6IDIsXG4gICAgICAgIGxldmVsOiAwLFxuICAgICAgICBpbnRlcm5hbEZvcm1hdDogdGhpcy5fX2lzQmxvb20gPyBUZXh0dXJlRm9ybWF0LlIxMUZfRzExRl9CMTBGIDogVGV4dHVyZUZvcm1hdC5SR0JBOCxcbiAgICAgICAgZm9ybWF0OiB0aGlzLl9faXNCbG9vbSA/IFBpeGVsRm9ybWF0LlJHQiA6IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICAgIHR5cGU6IHRoaXMuX19pc0Jsb29tID8gQ29tcG9uZW50VHlwZS5GbG9hdCA6IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlLFxuICAgICAgfSk7XG4gICAgICBmcmFtZWJ1ZmZlck11bHRpVmlldy50cnlUb1NldFVuaXF1ZU5hbWUoJ0ZyYW1lYnVmZmVyVGFyZ2V0T2ZUb25lTWFwcGluZ011bHRpVmlldycsIHRydWUpO1xuICAgICAgY29uc3QgZnJhbWVidWZmZXJNdWx0aVZpZXdCbGl0ID0gUmVuZGVyYWJsZUhlbHBlci5jcmVhdGVGcmFtZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgIHdpZHRoOiBjYW52YXNXaWR0aCxcbiAgICAgICAgaGVpZ2h0OiBjYW52YXNIZWlnaHQsXG4gICAgICAgIHRleHR1cmVOdW06IDEsXG4gICAgICAgIHRleHR1cmVGb3JtYXRzOiBbdGhpcy5fX2lzQmxvb20gPyBUZXh0dXJlRm9ybWF0LlIxMUZfRzExRl9CMTBGIDogVGV4dHVyZUZvcm1hdC5SR0JBOF0sXG4gICAgICAgIGNyZWF0ZURlcHRoQnVmZmVyOiBmYWxzZSxcbiAgICAgIH0pO1xuXG4gICAgICBmcmFtZWJ1ZmZlck11bHRpVmlld0JsaXQudHJ5VG9TZXRVbmlxdWVOYW1lKCdGcmFtZWJ1ZmZlclRhcmdldE9mVG9uZU1hcHBpbmdNdWx0aVZpZXdCbGl0JywgdHJ1ZSk7XG5cbiAgICAgIGNvbnN0IGZyYW1lYnVmZmVyTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXIgPSBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgd2lkdGg6IGNhbnZhc1dpZHRoLFxuICAgICAgICBoZWlnaHQ6IGNhbnZhc0hlaWdodCxcbiAgICAgICAgdGV4dHVyZU51bTogMSxcbiAgICAgICAgdGV4dHVyZUZvcm1hdHM6IFt0aGlzLl9faXNCbG9vbSA/IFRleHR1cmVGb3JtYXQuUjExRl9HMTFGX0IxMEYgOiBUZXh0dXJlRm9ybWF0LlJHQkE4XSxcbiAgICAgICAgY3JlYXRlRGVwdGhCdWZmZXI6IGZhbHNlLFxuICAgICAgfSk7XG4gICAgICBmcmFtZWJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyLnRyeVRvU2V0VW5pcXVlTmFtZShcbiAgICAgICAgJ0ZyYW1lYnVmZmVyVGFyZ2V0T2ZUb25lTWFwcGluZ011bHRpVmlld0JsaXRCYWNrQnVmZmVyJyxcbiAgICAgICAgdHJ1ZVxuICAgICAgKTtcblxuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3ID0gZnJhbWVidWZmZXJNdWx0aVZpZXc7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0ID0gZnJhbWVidWZmZXJNdWx0aVZpZXdCbGl0O1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXIgPSBmcmFtZWJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXNhYSA9IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmUgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlID0gdW5kZWZpbmVkO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zb2xlLmxvZyhgY2FudmFzV2lkdGg6ICR7Y2FudmFzV2lkdGh9LCBjYW52YXNIZWlnaHQ6ICR7Y2FudmFzSGVpZ2h0fWApO1xuICAgICAgLy8gTVNBQSBkZXB0aC4gVGVtcG9yYWwgYW50aS1hbGlhc2luZyByZXBsYWNlcyBNU0FBOiB0aGUgc2NlbmUgaXMgcmVuZGVyZWQgaW50byB0aGUgcmVzb2x2ZSB0YXJnZXQgZGlyZWN0bHkuXG4gICAgICBsZXQgZnJhbWVidWZmZXJNc2FhOiBGcmFtZUJ1ZmZlciB8IHVuZGVmaW5lZDtcbiAgICAgIGlmICghdGhpcy5fX2lzVGVtcG9yYWxBQUFjdGl2ZSgpKSB7XG4gICAgICAgIGZyYW1lYnVmZmVyTXNhYSA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXJNU0FBKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgICB3aWR0aDogY2FudmFzV2lkdGgsXG4gICAgICAgICAgaGVpZ2h0OiBjYW52YXNIZWlnaHQsXG4gICAgICAgICAgY29sb3JCdWZmZXJOdW06IDEsXG4gICAgICAgICAgY29sb3JGb3JtYXRzOiBbdGhpcy5fX2lzQmxvb20gPyBUZXh0dXJlRm9ybWF0LlIxMUZfRzExRl9CMTBGIDogVGV4dHVyZUZvcm1hdC5SR0JBOF0sXG4gICAgICAgICAgc2FtcGxlQ291bnRNU0FBOiA0LFxuICAgICAgICAgIGRlcHRoQnVmZmVyRm9ybWF0OiBUZXh0dXJlRm9ybWF0LkRlcHRoMzJGLFxuICAgICAgICB9KTtcbiAgICAgICAgZnJhbWVidWZmZXJNc2FhLnRyeVRvU2V0VW5pcXVlTmFtZSgnRnJhbWVidWZmZXJUYXJnZXRPZlRvbmVNYXBwaW5nTXNhYScsIHRydWUpO1xuICAgICAgfVxuXG4gICAgICAvLyBSZXNvbHZlIENvbG9yIDFcbiAgICAgIGNvbnN0IGZyYW1lYnVmZmVyUmVzb2x2ZSA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogY2FudmFzV2lkdGgsXG4gICAgICAgIGhlaWdodDogY2FudmFzSGVpZ2h0LFxuICAgICAgICB0ZXh0dXJlTnVtOiAxLFxuICAgICAgICB0ZXh0dXJlRm9ybWF0czogW3RoaXMuX19pc0Jsb29tID8gVGV4dHVyZUZvcm1hdC5SMTFGX0cxMUZfQjEwRiA6IFRleHR1cmVGb3JtYXQuUkdCQThdLFxuICAgICAgICBjcmVhdGVEZXB0aEJ1ZmZlcjogdHJ1ZSxcbiAgICAgICAgZGVwdGhUZXh0dXJlRm9ybWF0OiBUZXh0dXJlRm9ybWF0LkRlcHRoMzJGLFxuICAgICAgfSk7XG4gICAgICBmcmFtZWJ1ZmZlclJlc29sdmUudHJ5VG9TZXRVbmlxdWVOYW1lKCdGcmFtZWJ1ZmZlclRhcmdldE9mVG9uZU1hcHBpbmdSZXNvbHZlJywgdHJ1ZSk7XG5cbiAgICAgIC8vIFJlc29sdmUgQ29sb3IgMlxuICAgICAgY29uc3QgZnJhbWVidWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlID0gUmVuZGVyYWJsZUhlbHBlci5jcmVhdGVGcmFtZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgIHdpZHRoOiBjYW52YXNXaWR0aCxcbiAgICAgICAgaGVpZ2h0OiBjYW52YXNIZWlnaHQsXG4gICAgICAgIHRleHR1cmVOdW06IDEsXG4gICAgICAgIHRleHR1cmVGb3JtYXRzOiBbdGhpcy5fX2lzQmxvb20gPyBUZXh0dXJlRm9ybWF0LlIxMUZfRzExRl9CMTBGIDogVGV4dHVyZUZvcm1hdC5SR0JBOF0sXG4gICAgICAgIGNyZWF0ZURlcHRoQnVmZmVyOiBmYWxzZSxcbiAgICAgIH0pO1xuICAgICAgZnJhbWVidWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlLnRyeVRvU2V0VW5pcXVlTmFtZSgnRnJhbWVidWZmZXJUYXJnZXRPZlRvbmVNYXBwaW5nUmVzb2x2ZUZvclJlZmVyZW5jZScsIHRydWUpO1xuXG4gICAgICAvLyBGcmFtZUJ1ZmZlcnNcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldyA9IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXQgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0QmFja0J1ZmZlciA9IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgPSBmcmFtZWJ1ZmZlck1zYWE7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlID0gZnJhbWVidWZmZXJSZXNvbHZlO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA9IGZyYW1lYnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBhbiBleHByZXNzaW9uIGZvciBnZW5lcmF0aW5nIG1pcG1hcHMgb24gcmVzb2x2ZSBmcmFtZSBidWZmZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gcmVzb2x2ZUZyYW1lYnVmZmVyMiAtIFRoZSBmcmFtZSBidWZmZXIgdG8gZ2VuZXJhdGUgbWlwbWFwcyBmb3JcbiAgICogQHJldHVybnMgVGhlIGNvbmZpZ3VyZWQgbWlwbWFwIGdlbmVyYXRpb24gZXhwcmVzc2lvblxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXR1cEdlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24ocmVzb2x2ZUZyYW1lYnVmZmVyMjogRnJhbWVCdWZmZXIpIHtcbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnR2VuZXJhdGVNaXBtYXBzJywgdHJ1ZSk7XG4gICAgY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtyZW5kZXJQYXNzXSk7XG4gICAgcmVuZGVyUGFzcy50cnlUb1NldFVuaXF1ZU5hbWUoJ0dlbmVyYXRlTWlwbWFwcycsIHRydWUpO1xuXG4gICAgcmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgPSBmYWxzZTtcblxuICAgIC8vIEdlbmVyYXRlIE1pcG1hcCBvZiByZXNvbHZlIEZyYW1lYnVmZmVyIDJcbiAgICByZW5kZXJQYXNzLnNldFBvc3RSZW5kZXJGdW5jdGlvbihmdW5jdGlvbiAodGhpczogUmVuZGVyUGFzcyk6IHZvaWQge1xuICAgICAgY29uc3QgcmVuZGVyVGFyZ2V0VGV4dHVyZSA9IHJlc29sdmVGcmFtZWJ1ZmZlcjIuZ2V0Q29sb3JBdHRhY2hlZFJlbmRlclRhcmdldFRleHR1cmUoMCkhO1xuICAgICAgcmVuZGVyVGFyZ2V0VGV4dHVyZS5nZW5lcmF0ZU1pcG1hcHMoKTtcbiAgICB9KTtcblxuICAgIHJldHVybiBleHByZXNzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYW4gZXhwcmVzc2lvbiBmb3IgYmxpdHRpbmcgbXVsdGktdmlldyByZW5kZXJpbmcgdG8gYmFjayBidWZmZXIuXG4gICAqXG4gICAqIEBwYXJhbSBtdWx0aVZpZXdGcmFtZUJ1ZmZlciAtIFRoZSBtdWx0aS12aWV3IGZyYW1lIGJ1ZmZlciB0byBibGl0IGZyb21cbiAgICogQHJldHVybnMgVGhlIGNvbmZpZ3VyZWQgYmxpdCBleHByZXNzaW9uXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldHVwTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uKG11bHRpVmlld0ZyYW1lQnVmZmVyOiBGcmFtZUJ1ZmZlcikge1xuICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgIGV4cHJlc3Npb24udHJ5VG9TZXRVbmlxdWVOYW1lKCdNdWx0aVZpZXdCbGl0QmFja0J1ZmZlcicsIHRydWUpO1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc10pO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdNdWx0aVZpZXdCbGl0QmFja0J1ZmZlcicsIHRydWUpO1xuXG4gICAgcmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgPSBmYWxzZTtcblxuICAgIC8vIEdlbmVyYXRlIE1pcG1hcCBvZiByZXNvbHZlIEZyYW1lYnVmZmVyIDJcbiAgICByZW5kZXJQYXNzLnNldFBvc3RSZW5kZXJGdW5jdGlvbigoKSA9PiB7XG4gICAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXIgIT0gbnVsbCAmJiAhTWlzY1V0aWwuaXNNb2JpbGUoKSkge1xuICAgICAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXIuY29sb3JBdHRhY2htZW50c1swXSBhcyBSZW5kZXJUYXJnZXRUZXh0dXJlMkRBcnJheTtcbiAgICAgICAgKG11bHRpVmlld0ZyYW1lQnVmZmVyLmNvbG9yQXR0YWNobWVudHNbMF0gYXMgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXkpLmJsaXRUb1RleHR1cmUyZEZyb21UZXh0dXJlMmRBcnJheUZha2UoXG4gICAgICAgICAgdGV4dHVyZVxuICAgICAgICApO1xuICAgICAgICB0ZXh0dXJlLmdlbmVyYXRlTWlwbWFwcygpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgcmV0dXJuIGV4cHJlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBhbiBleHByZXNzaW9uIGZvciBibGl0dGluZyBtdWx0aS12aWV3IHJlbmRlcmluZyByZXN1bHRzLlxuICAgKlxuICAgKiBAcGFyYW0gbXVsdGlWaWV3RnJhbWVCdWZmZXIgLSBUaGUgbXVsdGktdmlldyBmcmFtZSBidWZmZXIgdG8gYmxpdCBmcm9tXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIGJsaXQgZXhwcmVzc2lvblxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXR1cE11bHRpVmlld0JsaXRFeHByZXNzaW9uKG11bHRpVmlld0ZyYW1lQnVmZmVyOiBGcmFtZUJ1ZmZlcikge1xuICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgIGV4cHJlc3Npb24udHJ5VG9TZXRVbmlxdWVOYW1lKCdNdWx0aVZpZXdCbGl0JywgdHJ1ZSk7XG4gICAgY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtyZW5kZXJQYXNzXSk7XG4gICAgcmVuZGVyUGFzcy50cnlUb1NldFVuaXF1ZU5hbWUoJ011bHRpVmlld0JsaXQnLCB0cnVlKTtcblxuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG5cbiAgICAvLyBHZW5lcmF0ZSBNaXBtYXAgb2YgcmVzb2x2ZSBGcmFtZWJ1ZmZlciAyXG4gICAgcmVuZGVyUGFzcy5zZXRQb3N0UmVuZGVyRnVuY3Rpb24oKCkgPT4ge1xuICAgICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXQgIT0gbnVsbCkge1xuICAgICAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdC5jb2xvckF0dGFjaG1lbnRzWzBdIGFzIFJlbmRlclRhcmdldFRleHR1cmUyREFycmF5O1xuICAgICAgICAobXVsdGlWaWV3RnJhbWVCdWZmZXIuY29sb3JBdHRhY2htZW50c1swXSBhcyBSZW5kZXJUYXJnZXRUZXh0dXJlMkRBcnJheSkuYmxpdFRvVGV4dHVyZTJkRnJvbVRleHR1cmUyZEFycmF5RmFrZShcbiAgICAgICAgICB0ZXh0dXJlXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICByZXR1cm4gZXhwcmVzc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIHRoZSB0b25lIG1hcHBpbmcgZXhwcmVzc2lvbiBmb3IgSERSIHRvIExEUiBjb252ZXJzaW9uLlxuICAgKlxuICAgKiBAcGFyYW0gdG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlIC0gVGhlIHJlbmRlciB0YXJnZXQgdGV4dHVyZSB0byBhcHBseSB0b25lIG1hcHBpbmcgdG9cbiAgICogQHJldHVybnMgVGhlIGNvbmZpZ3VyZWQgdG9uZSBtYXBwaW5nIGV4cHJlc3Npb25cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgY3JlYXRlcyBib3RoIHJlZ3VsYXIgYW5kIFZSLXNwZWNpZmljIHRvbmUgbWFwcGluZyByZW5kZXIgcGFzc2VzLlxuICAgKiBUaGUgdG9uZSBtYXBwaW5nIGNvbnZlcnRzIGhpZ2ggZHluYW1pYyByYW5nZSByZW5kZXJpbmcgcmVzdWx0cyB0byBsb3cgZHluYW1pYyByYW5nZVxuICAgKiBvdXRwdXQgc3VpdGFibGUgZm9yIGRpc3BsYXkgZGV2aWNlcy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBUb25lTWFwcGluZ0V4cHJlc3Npb24odG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlOiBSZW5kZXJUYXJnZXRUZXh0dXJlKSB7XG4gICAgY29uc3QgZXhwcmVzc2lvblRvbmVNYXBwaW5nRWZmZWN0ID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBjb25zdCBtYXRlcmlhbFRvbmVNYXBwaW5nID0gY3JlYXRlVG9uZU1hcHBpbmdNYXRlcmlhbCh0aGlzLl9fZW5naW5lKTtcbiAgICB0aGlzLl9fdG9uZU1hcHBpbmdNYXRlcmlhbCA9IG1hdGVyaWFsVG9uZU1hcHBpbmc7XG4gICAgdGhpcy5zZXRUb25lTWFwcGluZ1R5cGUodGhpcy5fX3RvbmVNYXBwaW5nVHlwZSk7XG5cbiAgICAvLyBSZW5kZXJpbmcgZm9yIENhbnZhcyBGcmFtZSBCdWZmZXJcbiAgICBjb25zdCByZW5kZXJQYXNzVG9uZU1hcHBpbmcgPSBSZW5kZXJQYXNzSGVscGVyLmNyZWF0ZVNjcmVlbkRyYXdSZW5kZXJQYXNzV2l0aEJhc2VDb2xvclRleHR1cmUoXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgbWF0ZXJpYWxUb25lTWFwcGluZyxcbiAgICAgIHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZVxuICAgICk7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nLnRyeVRvU2V0VW5pcXVlTmFtZSgncmVuZGVyUGFzc1RvbmVNYXBwaW5nJywgdHJ1ZSk7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZy50b0NsZWFyRGVwdGhCdWZmZXIgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmcuaXNEZXB0aFRlc3QgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmcuY2xlYXJDb2xvciA9IFZlY3RvcjQuZnJvbUNvcHlBcnJheTQoWzAuMCwgMC4wLCAwLjAsIDAuMF0pO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZy5pc1ZyUmVuZGVyaW5nID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nLmlzT3V0cHV0Rm9yVnIgPSBmYWxzZTtcblxuICAgIC8vIFJlbmRlcmluZyBmb3IgVlIgSGVhZFNldCBGcmFtZSBCdWZmZXJcbiAgICBjb25zdCByZW5kZXJQYXNzVG9uZU1hcHBpbmdWciA9IFJlbmRlclBhc3NIZWxwZXIuY3JlYXRlU2NyZWVuRHJhd1JlbmRlclBhc3NXaXRoQmFzZUNvbG9yVGV4dHVyZShcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICBtYXRlcmlhbFRvbmVNYXBwaW5nLFxuICAgICAgdG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlXG4gICAgKTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmdWci50cnlUb1NldFVuaXF1ZU5hbWUoJ3JlbmRlclBhc3NUb25lTWFwcGluZ1ZyJywgdHJ1ZSk7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIudG9DbGVhckNvbG9yQnVmZmVyID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIuaXNEZXB0aFRlc3QgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmdWci5jbGVhckNvbG9yID0gVmVjdG9yNC5mcm9tQ29weUFycmF5NChbMC4wLCAwLjAsIDAuMCwgMC4wXSk7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIuaXNWclJlbmRlcmluZyA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZ1ZyLmlzT3V0cHV0Rm9yVnIgPSB0cnVlO1xuXG4gICAgZXhwcmVzc2lvblRvbmVNYXBwaW5nRWZmZWN0LmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc1RvbmVNYXBwaW5nLCByZW5kZXJQYXNzVG9uZU1hcHBpbmdWcl0pO1xuXG4gICAgcmV0dXJuIGV4cHJlc3Npb25Ub25lTWFwcGluZ0VmZmVjdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgZnJhbWUgYnVmZmVyIGZvciBkZXB0aCBtb21lbnQgc2hhZG93IG1hcHBpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBzaGFkb3dNYXBTaXplIC0gU2l6ZSBvZiB0aGUgc2hhZG93IG1hcCBpbiBwaXhlbHNcbiAgICogQHJldHVybnMgVGhlIGNvbmZpZ3VyZWQgZGVwdGggbW9tZW50IGZyYW1lIGJ1ZmZlclxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXR1cERlcHRoTW9tZW50RnJhbWVidWZmZXIoc2hhZG93TWFwU2l6ZTogbnVtYmVyKSB7XG4gICAgcmV0dXJuIFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgd2lkdGg6IHNoYWRvd01hcFNpemUsXG4gICAgICBoZWlnaHQ6IHNoYWRvd01hcFNpemUsXG4gICAgICB0ZXh0dXJlTnVtOiAxLFxuICAgICAgdGV4dHVyZUZvcm1hdHM6IFtUZXh0dXJlRm9ybWF0LlJHMzJGXSxcbiAgICAgIGNyZWF0ZURlcHRoQnVmZmVyOiB0cnVlLFxuICAgICAgZGVwdGhUZXh0dXJlRm9ybWF0OiBUZXh0dXJlRm9ybWF0LkRlcHRoMzJGLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCB0byBhcHBseSBJQkwgdGV4dHVyZXMgdG8gYWxsIGV4cHJlc3Npb25zLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXRJYmxJbm5lcigpIHtcbiAgICBmb3IgKGNvbnN0IGV4cHJlc3Npb24gb2YgdGhpcy5fX2V4cHJlc3Npb25zKSB7XG4gICAgICBmb3IgKGNvbnN0IHJlbmRlclBhc3Mgb2YgZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgZm9yIChjb25zdCBlbnRpdHkgb2YgcmVuZGVyUGFzcy5lbnRpdGllcykge1xuICAgICAgICAgIGNvbnN0IG1lc2hSZW5kZXJlckNvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldE1lc2hSZW5kZXJlcigpO1xuICAgICAgICAgIGlmIChJcy5leGlzdChtZXNoUmVuZGVyZXJDb21wb25lbnQpKSB7XG4gICAgICAgICAgICBtZXNoUmVuZGVyZXJDb21wb25lbnQuc2V0SUJMQ3ViZU1hcChcbiAgICAgICAgICAgICAgdGhpcy5fX2RpZmZ1c2VDdWJlVGV4dHVyZSEsXG4gICAgICAgICAgICAgIHRoaXMuX19zcGVjdWxhckN1YmVUZXh0dXJlISxcbiAgICAgICAgICAgICAgdGhpcy5fX3NoZWVuQ3ViZVRleHR1cmVcbiAgICAgICAgICAgICk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCB0byBhcHBseSBJQkwgdGV4dHVyZXMgdG8gdHJhbnNwYXJlbnQtb25seSBleHByZXNzaW9ucy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0SWJsSW5uZXJGb3JUcmFuc3BhcmVudE9ubHkoKSB7XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIHRoaXMuX190cmFuc3BhcmVudE9ubHlFeHByZXNzaW9ucykge1xuICAgICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJlbmRlclBhc3MuZW50aXRpZXMpIHtcbiAgICAgICAgICBjb25zdCBtZXNoUmVuZGVyZXJDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXIoKTtcbiAgICAgICAgICBpZiAoSXMuZXhpc3QobWVzaFJlbmRlcmVyQ29tcG9uZW50KSkge1xuICAgICAgICAgICAgbWVzaFJlbmRlcmVyQ29tcG9uZW50LnNldElCTEN1YmVNYXAoXG4gICAgICAgICAgICAgIHRoaXMuX19kaWZmdXNlQ3ViZVRleHR1cmUhLFxuICAgICAgICAgICAgICB0aGlzLl9fc3BlY3VsYXJDdWJlVGV4dHVyZSEsXG4gICAgICAgICAgICAgIHRoaXMuX19zaGVlbkN1YmVUZXh0dXJlXG4gICAgICAgICAgICApO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB0b25lIG1hcHBpbmcgYWxnb3JpdGhtIHVzZWQgZm9yIEhEUiB0byBMRFIgY29udmVyc2lvbi5cbiAgICpcbiAgICogQHBhcmFtIHR5cGUgLSBUaGUgdG9uZSBtYXBwaW5nIGFsZ29yaXRobSB0byB1c2VcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVG9uZSBtYXBwaW5nIGlzIGVzc2VudGlhbCBmb3IgY29udmVydGluZyBoaWdoIGR5bmFtaWMgcmFuZ2UgcmVuZGVyaW5nIHJlc3VsdHNcbiAgICogdG8gbG93IGR5bmFtaWMgcmFuZ2Ugb3V0cHV0IHRoYXQgY2FuIGJlIGRpc3BsYXllZCBvbiBzdGFuZGFyZCBtb25pdG9ycy5cbiAgICpcbiAgICogQXZhaWxhYmxlIHRvbmUgbWFwcGluZyBhbGdvcml0aG1zOlxuICAgKiAtIEtocm9ub3NQYnJOZXV0cmFsOiBLaHJvbm9zIFBCUiBuZXV0cmFsIHRvbmUgbWFwcGluZ1xuICAgKiAtIFJlaW5oYXJkOiBDbGFzc2ljIFJlaW5oYXJkIHRvbmUgbWFwcGluZ1xuICAgKiAtIEdUX1RvbmVNYXA6IEdUIHRvbmUgbWFwcGluZyAoZGVmYXVsdClcbiAgICogLSBBQ0VTX05hcmtvd2ljejogQUNFUyB0b25lIG1hcHBpbmcgYnkgTmFya293aWN6XG4gICAqIC0gQUNFU19IaWxsOiBBQ0VTIHRvbmUgbWFwcGluZyBieSBIaWxsXG4gICAqIC0gQUNFU19IaWxsX0V4cG9zdXJlX0Jvb3N0OiBBQ0VTIEhpbGwgd2l0aCBleHBvc3VyZSBib29zdFxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIFVzZSBBQ0VTIHRvbmUgbWFwcGluZyBmb3IgY2luZW1hdGljIGxvb2tcbiAgICogcGlwZWxpbmUuc2V0VG9uZU1hcHBpbmdUeXBlKFJuLlRvbmVNYXBwaW5nVHlwZS5BQ0VTX0hpbGwpO1xuICAgKlxuICAgKiAvLyBVc2UgUmVpbmhhcmQgZm9yIGNsYXNzaWMgbG9va1xuICAgKiBwaXBlbGluZS5zZXRUb25lTWFwcGluZ1R5cGUoUm4uVG9uZU1hcHBpbmdUeXBlLlJlaW5oYXJkKTtcbiAgICpcbiAgICogLy8gVXNlIEtocm9ub3MgUEJSIG5ldXRyYWwgZm9yIGFjY3VyYXRlIGNvbG9yc1xuICAgKiBwaXBlbGluZS5zZXRUb25lTWFwcGluZ1R5cGUoUm4uVG9uZU1hcHBpbmdUeXBlLktocm9ub3NQYnJOZXV0cmFsKTtcbiAgICogYGBgXG4gICAqL1xuICBwdWJsaWMgc2V0VG9uZU1hcHBpbmdUeXBlKHR5cGU6IFRvbmVNYXBwaW5nVHlwZUVudW0pIHtcbiAgICBjb25zdCB0b25lTWFwcGluZ01hdGVyaWFsID0gdGhpcy5fX3RvbmVNYXBwaW5nTWF0ZXJpYWw7XG4gICAgaWYgKHRvbmVNYXBwaW5nTWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fdG9uZU1hcHBpbmdUeXBlID0gdHlwZTtcblxuICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwucmVtb3ZlU2hhZGVyRGVmaW5lKCdSTl9VU0VfS0hST05PU19QQlJfTkVVVFJBTCcpO1xuICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwucmVtb3ZlU2hhZGVyRGVmaW5lKCdSTl9VU0VfUkVJTkhBUkQnKTtcbiAgICB0b25lTWFwcGluZ01hdGVyaWFsLnJlbW92ZVNoYWRlckRlZmluZSgnUk5fVVNFX0dUX1RPTkVNQVAnKTtcbiAgICB0b25lTWFwcGluZ01hdGVyaWFsLnJlbW92ZVNoYWRlckRlZmluZSgnUk5fVVNFX0FDRVNfTkFSS09XSUNaJyk7XG4gICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5yZW1vdmVTaGFkZXJEZWZpbmUoJ1JOX1VTRV9BQ0VTX0hJTEwnKTtcbiAgICB0b25lTWFwcGluZ01hdGVyaWFsLnJlbW92ZVNoYWRlckRlZmluZSgnUk5fVVNFX0FDRVNfSElMTF9FWFBPU1VSRV9CT09TVCcpO1xuXG4gICAgaWYgKHR5cGUgPT09IFRvbmVNYXBwaW5nVHlwZS5LaHJvbm9zUGJyTmV1dHJhbCkge1xuICAgICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5hZGRTaGFkZXJEZWZpbmUoJ1JOX1VTRV9LSFJPTk9TX1BCUl9ORVVUUkFMJyk7XG4gICAgfSBlbHNlIGlmICh0eXBlID09PSBUb25lTWFwcGluZ1R5cGUuUmVpbmhhcmQpIHtcbiAgICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwuYWRkU2hhZGVyRGVmaW5lKCdSTl9VU0VfUkVJTkhBUkQnKTtcbiAgICB9IGVsc2UgaWYgKHR5cGUgPT09IFRvbmVNYXBwaW5nVHlwZS5HVF9Ub25lTWFwKSB7XG4gICAgICB0b25lTWFwcGluZ01hdGVyaWFsLmFkZFNoYWRlckRlZmluZSgnUk5fVVNFX0dUX1RPTkVNQVAnKTtcbiAgICB9IGVsc2UgaWYgKHR5cGUgPT09IFRvbmVNYXBwaW5nVHlwZS5BQ0VTX05hcmtvd2ljeikge1xuICAgICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5hZGRTaGFkZXJEZWZpbmUoJ1JOX1VTRV9BQ0VTX05BUktPV0lDWicpO1xuICAgIH0gZWxzZSBpZiAodHlwZSA9PT0gVG9uZU1hcHBpbmdUeXBlLkFDRVNfSGlsbCkge1xuICAgICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5hZGRTaGFkZXJEZWZpbmUoJ1JOX1VTRV9BQ0VTX0hJTEwnKTtcbiAgICB9IGVsc2UgaWYgKHR5cGUgPT09IFRvbmVNYXBwaW5nVHlwZS5BQ0VTX0hpbGxfRXhwb3N1cmVfQm9vc3QpIHtcbiAgICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwuYWRkU2hhZGVyRGVmaW5lKCdSTl9VU0VfQUNFU19ISUxMX0VYUE9TVVJFX0JPT1NUJyk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX3NldHVwUmF5bWFyY2hpbmdFeHByZXNzaW9uKCk6IFtFeHByZXNzaW9uLCBSZW5kZXJQYXNzXSB7XG4gICAgY29uc3QgZXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgZXhwcmVzc2lvbi50cnlUb1NldFVuaXF1ZU5hbWUoJ1JheW1hcmNoaW5nJywgdHJ1ZSk7XG4gICAgY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCA9IHRydWU7XG4gICAgdGhpcy5fX2NvbmZpZ3VyZVJheW1hcmNoaW5nUGFzc1RhcmdldHMocmVuZGVyUGFzcyk7XG4gICAgcmVuZGVyUGFzcy5zZXRQcmVSZW5kZXJGdW5jdGlvbigoKSA9PiB0aGlzLl9fcHJlcGFyZUxlZ2FjeVJheW1hcmNoaW5nUGFzcyhyZW5kZXJQYXNzKSk7XG5cbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc10pO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdSYXltYXJjaGluZycsIHRydWUpO1xuXG4gICAgcmV0dXJuIFtleHByZXNzaW9uLCByZW5kZXJQYXNzXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHRoZSBzY3JlZW4tc3BhY2UgYmFja2dyb3VuZCBleHByZXNzaW9uLlxuICAgKlxuICAgKiBUaGUgYmFja2dyb3VuZCBpcyBkcmF3biBieSBhIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3MgYmVmb3JlIHRoZSBzaGFkb3csXG4gICAqIHJheW1hcmNoaW5nIGFuZCBvcGFxdWUgZXhwcmVzc2lvbnMsIHdpdGggZGVwdGggdGVzdCBhbmQgZGVwdGggd3JpdGUgZGlzYWJsZWQuXG4gICAqIEl0IHRoZXJlZm9yZSBoYXMgbm8gZGVwdGg6IHNjZW5lIGdlb21ldHJ5IGFuZCBTREZzIGFsd2F5cyBjb21wb3NpdGUgb3ZlciBpdCxcbiAgICogcmVnYXJkbGVzcyBvZiB0aGVpciBkaXN0YW5jZSBmcm9tIHRoZSBjYW1lcmEuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBCYWNrZ3JvdW5kRXhwcmVzc2lvbigpOiBFeHByZXNzaW9uIHtcbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnQmFja2dyb3VuZCcsIHRydWUpO1xuXG4gICAgY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdCYWNrZ3JvdW5kJywgdHJ1ZSk7XG4gICAgcmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3MuaXNEZXB0aFRlc3QgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrID0gZmFsc2U7XG4gICAgLy8gUmVuZGVyIHRoZSBiYWNrZ3JvdW5kIGZvciBib3RoIGV5ZXMgaW4gV2ViWFIsIGxpa2UgdGhlIHNjZW5lIGV4cHJlc3Npb25zLlxuICAgIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZyA9IHRydWU7XG4gICAgdGhpcy5fX2NvbmZpZ3VyZU1haW5GcmFtZUJ1ZmZlclBhc3NUYXJnZXRzKHJlbmRlclBhc3MpO1xuXG4gICAgdGhpcy5fX2JhY2tncm91bmRSZW5kZXJQYXNzID0gcmVuZGVyUGFzcztcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc10pO1xuICAgIHJldHVybiBleHByZXNzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFBvaW50cyBhIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3MgYXQgdGhlIHBpcGVsaW5lJ3MgbWFpbiByZW5kZXIgdGFyZ2V0cywgaW5jbHVkaW5nXG4gICAqIHRoZSBNU0FBIHJlc29sdmUgdGFyZ2V0cyB0aGUgdHJhbnNtaXNzaW9uIHBhc3MgYW5kIG1pcG1hcCBnZW5lcmF0aW9uIHJlYWQuXG4gICAqL1xuICBwcml2YXRlIF9fY29uZmlndXJlTWFpbkZyYW1lQnVmZmVyUGFzc1RhcmdldHMocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIGNvbnN0IG1haW5GcmFtZUJ1ZmZlciA9IHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXIoKTtcbiAgICByZW5kZXJQYXNzLnNldEZyYW1lYnVmZmVyKG1haW5GcmFtZUJ1ZmZlcik7XG4gICAgaWYgKG1haW5GcmFtZUJ1ZmZlciAhPSBudWxsICYmIHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgIT0gbnVsbCkge1xuICAgICAgcmVuZGVyUGFzcy5zZXRSZXNvbHZlRnJhbWVidWZmZXIodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSEpO1xuICAgICAgLy8gVGhlIHJlZmVyZW5jZSByZXNvbHZlIHRhcmdldCBpcyB0aGUgYmFjayBidWZmZXIgdGhlIHRyYW5zbWlzc2lvbiBwYXNzIHNhbXBsZXMuXG4gICAgICAvLyBSZXNvbHZpbmcgdGhlIHBhc3MgcmVzdWx0IGludG8gaXQga2VlcHMgdGhlIGRyYXduIGNvbG9yIGluIHRoZSBzY2VuZSBjb2xvciB0aGF0XG4gICAgICAvLyB0cmFuc3BhcmVudCBtYXRlcmlhbHMgcmVmcmFjdCwgYW5kIGluIHRoZSBtaXBtYXBzIGdlbmVyYXRlZCBhZnRlciB0aGlzIHBhc3MuXG4gICAgICByZW5kZXJQYXNzLnNldFJlc29sdmVGcmFtZWJ1ZmZlcjIodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA/PyB1bmRlZmluZWQpO1xuICAgIH0gZWxzZSB7XG4gICAgICByZW5kZXJQYXNzLnNldFJlc29sdmVGcmFtZWJ1ZmZlcih1bmRlZmluZWQpO1xuICAgICAgLy8gV2l0aG91dCBNU0FBICh0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nKSwgdGhlIHJlbmRlciB0YXJnZXQgaXMgY29waWVkIGludG8gdGhlIGJhY2sgYnVmZmVyIGRpcmVjdGx5LlxuICAgICAgcmVuZGVyUGFzcy5zZXRSZXNvbHZlRnJhbWVidWZmZXIyKG1haW5GcmFtZUJ1ZmZlciAhPSBudWxsID8gdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA6IHVuZGVmaW5lZCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFBvaW50cyBhIGJ1ZmZlci1sZXNzIHJheW1hcmNoaW5nIHBhc3MgYXQgdGhlIHBpcGVsaW5lJ3MgcmVuZGVyIHRhcmdldHMsIGluY2x1ZGluZ1xuICAgKiB0aGUgTVNBQSByZXNvbHZlIHRhcmdldHMgdGhlIHRyYW5zbWlzc2lvbiBwYXNzIGFuZCBtaXBtYXAgZ2VuZXJhdGlvbiByZWFkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2NvbmZpZ3VyZVJheW1hcmNoaW5nUGFzc1RhcmdldHMocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIHRoaXMuX19jb25maWd1cmVNYWluRnJhbWVCdWZmZXJQYXNzVGFyZ2V0cyhyZW5kZXJQYXNzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXItZnJhbWUgc2V0dXAgb2YgdGhlIGxlZ2FjeSBtZXJnZWQgcmF5bWFyY2hpbmcgcGFzcy5cbiAgICpcbiAgICogVGhlIG1lcmdlZCBtYXRlcmlhbCBldmFsdWF0ZXMgZXZlcnkgY29tcG9uZW50J3MgZ3JhcGggaW4gb25lIGRpc3RhbmNlIGZ1bmN0aW9uLFxuICAgKiBzbyB0aGUgb2JqZWN0IGlkIGFuZCB3b3JsZCBtYXRyaXggdW5pZm9ybXMgYXJlIHBvc3RmaXhlZCB3aXRoIHRoZSBjb21wb25lbnQgU0lELFxuICAgKiBhbmQgdGhlIG1hcmNoIGlzIGNsaXBwZWQgdG8gdGhlIHVuaW9uIG9mIGFsbCBjb21wb25lbnQgQUFCQnMuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIGxlZ2FjeSByYXltYXJjaGluZyBwYXNzXG4gICAqL1xuICBwcml2YXRlIF9fcHJlcGFyZUxlZ2FjeVJheW1hcmNoaW5nUGFzcyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgdGhpcy5fX2FwcGx5SWJsVG9SYXltYXJjaGluZ01hdGVyaWFsKCk7XG4gICAgdGhpcy5fX2FwcGx5QmFja0J1ZmZlclRleHR1cmVUb1JheW1hcmNoaW5nTWF0ZXJpYWwoKTtcbiAgICBjb25zdCBtYXRlcmlhbCA9IHJlbmRlclBhc3MubWF0ZXJpYWw7XG4gICAgaWYgKG1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnRzID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVHlwZShcbiAgICAgIFJheW1hcmNoaW5nQ29tcG9uZW50XG4gICAgKSBhcyBSYXltYXJjaGluZ0NvbXBvbmVudFtdO1xuICAgIGxldCB1bmlvbk1pblggPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWluWSA9IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NaW5aID0gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbk1heFggPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWF4WSA9IE51bWJlci5ORUdBVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NYXhaID0gTnVtYmVyLk5FR0FUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbmFibGUgPSByYXltYXJjaGluZ0NvbXBvbmVudHMubGVuZ3RoID4gMDtcbiAgICBmb3IgKGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50IG9mIHJheW1hcmNoaW5nQ29tcG9uZW50cykge1xuICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IHJheW1hcmNoaW5nQ29tcG9uZW50LmVudGl0eS50cnlUb0dldFNjZW5lR3JhcGgoKTtcbiAgICAgIGlmIChzY2VuZUdyYXBoICE9IG51bGwpIHtcbiAgICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKGB3b3JsZE1hdHJpeF8ke3JheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRH1gLCBzY2VuZUdyYXBoLm1hdHJpeElubmVyKTtcbiAgICAgICAgLy8gVGhlIG9iamVjdCBpZCBpcyB0aGUgc3RhYmxlIGNvbXBvbmVudCBTSUQsIG1hdGNoaW5nIHRoZSBub2RlIGlkIHByZWZpeFxuICAgICAgICAvLyB1c2VkIHdoZW4gdGhlIGdyYXBocyBhcmUgbWVyZ2VkIChjb2xsZWN0UnJuSnNvbikuXG4gICAgICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcihcbiAgICAgICAgICBgcmF5bWFyY2hPYmplY3RJZF8ke3JheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRH1gLFxuICAgICAgICAgIFNjYWxhci5mcm9tQ29weU51bWJlcihyYXltYXJjaGluZ0NvbXBvbmVudC5jb21wb25lbnRTSUQpXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgICBjb25zdCBhYWJiID0gdGhpcy5fX2dldENhY2hlZFJheW1hcmNoaW5nQWFiYihyYXltYXJjaGluZ0NvbXBvbmVudCk7XG4gICAgICBpZiAoYWFiYiA9PSBudWxsKSB7XG4gICAgICAgIHVuaW9uYWJsZSA9IGZhbHNlO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHVuaW9uTWluWCA9IE1hdGgubWluKHVuaW9uTWluWCwgYWFiYi5taW4ueCk7XG4gICAgICB1bmlvbk1pblkgPSBNYXRoLm1pbih1bmlvbk1pblksIGFhYmIubWluLnkpO1xuICAgICAgdW5pb25NaW5aID0gTWF0aC5taW4odW5pb25NaW5aLCBhYWJiLm1pbi56KTtcbiAgICAgIHVuaW9uTWF4WCA9IE1hdGgubWF4KHVuaW9uTWF4WCwgYWFiYi5tYXgueCk7XG4gICAgICB1bmlvbk1heFkgPSBNYXRoLm1heCh1bmlvbk1heFksIGFhYmIubWF4LnkpO1xuICAgICAgdW5pb25NYXhaID0gTWF0aC5tYXgodW5pb25NYXhaLCBhYWJiLm1heC56KTtcbiAgICB9XG4gICAgaWYgKHVuaW9uYWJsZSkge1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdyYXltYXJjaEFhYmJNaW4nLCBWZWN0b3IzLmZyb21Db3B5Myh1bmlvbk1pblgsIHVuaW9uTWluWSwgdW5pb25NaW5aKSk7XG4gICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3JheW1hcmNoQWFiYk1heCcsIFZlY3RvcjMuZnJvbUNvcHkzKHVuaW9uTWF4WCwgdW5pb25NYXhZLCB1bmlvbk1heFopKTtcbiAgICB9IGVsc2Uge1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdyYXltYXJjaEFhYmJNaW4nLCBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NSU4pO1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdyYXltYXJjaEFhYmJNYXgnLCBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NQVgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBc3NpZ25zIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbCBvZiBhIHNpbmdsZSBjb21wb25lbnQuXG4gICAqXG4gICAqIFRoZSBwaXBlbGluZSByZW5kZXJzIG9uZSBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzIHBlciBtYXRlcmlhbGl6ZWQgY29tcG9uZW50XG4gICAqIChpbiBjb21wb25lbnQgU0lEIG9yZGVyKSB3aXRoIGRlcHRoIHRlc3QgYW5kIGRlcHRoIHdyaXRlIGVuYWJsZWQsIHNvIHRoZSBuZWFyZXN0XG4gICAqIFNERiB3aW5zIHBlciBwaXhlbC4gRWFjaCBtYXRlcmlhbCBvbmx5IGNvbnRhaW5zIHRoYXQgY29tcG9uZW50J3MgZ3JhcGg6IHVuaWZvcm1zXG4gICAqIGFuZCB0ZXh0dXJlcyBhcmUgbm90IHNoYXJlZCBvciBwb3N0Zml4ZWQsIGFuZCB0aGUgdGV4dHVyZS1zbG90IGxpbWl0IGFwcGxpZXMgcGVyXG4gICAqIGNvbXBvbmVudCBpbnN0ZWFkIG9mIHRvIHRoZSBtZXJnZWQgZ3JhcGggb2YgZXZlcnkgY29tcG9uZW50LlxuICAgKlxuICAgKiBXaGVuIGF0IGxlYXN0IG9uZSBjb21wb25lbnQgbWF0ZXJpYWwgaXMgYXNzaWduZWQsIHRoZSBsZWdhY3kgbWVyZ2VkIHJheW1hcmNoaW5nXG4gICAqIG1hdGVyaWFsICh7QGxpbmsgc2V0UmF5bWFyY2hpbmdNYXRlcmlhbH0pIGlzIGlnbm9yZWQuXG4gICAqXG4gICAqIFRoZSBwYXNzIGNsaXBzIGl0cyBtYXJjaCB0byB0aGUgY29tcG9uZW50J3Mgd29ybGQgQUFCQi4gQ2FsbFxuICAgKiBgY29tcG9uZW50LmludmFsaWRhdGVBQUJCKClgIHdoZW4gdGhlIFNERidzIHNpemUgY2hhbmdlcyB0aHJvdWdoIG1hdGVyaWFsIHVuaWZvcm1cbiAgICogdmFsdWVzICh0aGUgZWRpdG9yIGRvZXMgdGhpcyBmb3IgaXRzIHVuaWZvcm0gY29udHJvbHMpIHNvIHRoZSBjYWNoZWQgYm91bmRzLCB0aGVcbiAgICogcmF5IGludGVydmFsIGFuZCB0aGUgc2Npc3NvciByZWN0YW5nbGUgc3RheSBjdXJyZW50LlxuICAgKlxuICAgKiBAcGFyYW0gY29tcG9uZW50IC0gVGhlIGNvbXBvbmVudCB0aGUgbWF0ZXJpYWwgYmVsb25ncyB0b1xuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwsIHR5cGljYWxseSBmcm9tXG4gICAqIGBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFsYFxuICAgKi9cbiAgcHVibGljIHNldFJheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWwoY29tcG9uZW50OiBSYXltYXJjaGluZ0NvbXBvbmVudCwgbWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxzLnNldChjb21wb25lbnQuY29tcG9uZW50U0lELCBtYXRlcmlhbCk7XG4gICAgdGhpcy5fX2FwcGx5SWJsVG9SYXltYXJjaGluZ01hdGVyaWFsKCk7XG4gICAgdGhpcy5fX2FwcGx5QmFja0J1ZmZlclRleHR1cmVUb1JheW1hcmNoaW5nTWF0ZXJpYWwoKTtcbiAgICAvLyBUaGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgaXMgbm90IHBhcnQgb2YgYW55IG1lc2ggcHJpbWl0aXZlLCBzbyB0aGUgc2hhZG93XG4gICAgLy8gcGFyYW1ldGVycyBvZiB0aGUgbGFzdCBzaGFkb3cgcGFzcyBzZXR1cCBoYXZlIHRvIGJlIGFwcGxpZWQgZXhwbGljaXRseS5cbiAgICB0aGlzLl9fc2hhZG93U3lzdGVtPy5hcHBseVNoYWRvd1BhcmFtZXRlcnNUb01hdGVyaWFscyhbbWF0ZXJpYWxdKTtcbiAgICAvLyBUaGUgU0RGIGdyYXBoIG1heSBoYXZlIGNoYW5nZWQsIHNvIHRoZSBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscyBhcmUgcmVidWlsdCBmcm9tIGl0LlxuICAgIHRoaXMucmVmcmVzaFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwoKTtcbiAgICBpZiAodGhpcy5fX2ZyYW1lICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHJheW1hcmNoaW5nIG1hdGVyaWFsIGFzc2lnbmVkIHRvIGEgY29tcG9uZW50LlxuICAgKiBAcGFyYW0gY29tcG9uZW50IC0gVGhlIGNvbXBvbmVudCB3aG9zZSBtYXRlcmlhbCBpcyByZXF1ZXN0ZWRcbiAgICovXG4gIHB1YmxpYyBnZXRSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFsKGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnQpOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscy5nZXQoY29tcG9uZW50LmNvbXBvbmVudFNJRCk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgb2YgYSBjb21wb25lbnQgc28gaXQgc3RvcHMgcmVuZGVyaW5nLlxuICAgKiBAcGFyYW0gY29tcG9uZW50IC0gVGhlIGNvbXBvbmVudCB3aG9zZSBtYXRlcmlhbCBpcyByZW1vdmVkXG4gICAqL1xuICBwdWJsaWMgcmVtb3ZlUmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbChjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50KSB7XG4gICAgaWYgKHRoaXMuX19yYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscy5kZWxldGUoY29tcG9uZW50LmNvbXBvbmVudFNJRCkpIHtcbiAgICAgIHRoaXMucmVmcmVzaFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwoKTtcbiAgICAgIGlmICh0aGlzLl9fZnJhbWUgIT0gbnVsbCkge1xuICAgICAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBMZWdhY3kgc2luZ2xlLW1hdGVyaWFsIEFQSTogcmVuZGVycyBhbGwgY29tcG9uZW50cyB3aXRoIG9uZSBtZXJnZWQgbWF0ZXJpYWwuXG4gICAqXG4gICAqIElnbm9yZWQgd2hpbGUgcGVyLWNvbXBvbmVudCBtYXRlcmlhbHMgYXJlIGFzc2lnbmVkICh7QGxpbmsgc2V0UmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbH0pLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgYnVpbHQgZnJvbSBgY29sbGVjdFJybkpzb25gXG4gICAqL1xuICBwdWJsaWMgc2V0UmF5bWFyY2hpbmdNYXRlcmlhbChtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmdSZW5kZXJQYXNzPy5zZXRCdWZmZXJMZXNzRnVsbFNjcmVlblJlbmRlcmluZyhtYXRlcmlhbCk7XG4gICAgdGhpcy5fX2FwcGx5SWJsVG9SYXltYXJjaGluZ01hdGVyaWFsKCk7XG4gICAgdGhpcy5fX2FwcGx5QmFja0J1ZmZlclRleHR1cmVUb1JheW1hcmNoaW5nTWF0ZXJpYWwoKTtcbiAgICAvLyBUaGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgaXMgbm90IHBhcnQgb2YgYW55IG1lc2ggcHJpbWl0aXZlLCBzbyB0aGUgc2hhZG93XG4gICAgLy8gcGFyYW1ldGVycyBvZiB0aGUgbGFzdCBzaGFkb3cgcGFzcyBzZXR1cCBoYXZlIHRvIGJlIGFwcGxpZWQgZXhwbGljaXRseS5cbiAgICB0aGlzLl9fc2hhZG93U3lzdGVtPy5hcHBseVNoYWRvd1BhcmFtZXRlcnNUb01hdGVyaWFscyhbbWF0ZXJpYWxdKTtcbiAgICAvLyBUaGUgU0RGIGdyYXBoIG1heSBoYXZlIGNoYW5nZWQsIHNvIHRoZSBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscyBhcmUgcmVidWlsdCBmcm9tIGl0LlxuICAgIHRoaXMucmVmcmVzaFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwoKTtcbiAgICAvLyBBIHRyYW5zbWlzc2lvbiBtYXRlcmlhbCBzYW1wbGVzIHRoZSBzY2VuZSBjb2xvciBiZWhpbmQgdGhlIFNERiwgc28gdGhlIHBhc3MgaGFzXG4gICAgLy8gdG8gcnVuIGFmdGVyIHRoZSBvcGFxdWUgZXhwcmVzc2lvbnMuIFJlYnVpbGQgdGhlIGZyYW1lIGV4cHJlc3Npb24gb3JkZXIuXG4gICAgaWYgKHRoaXMuX19mcmFtZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIG9yIHVwZGF0ZXMgdGhlIGJ1ZmZlci1sZXNzIHJlbmRlciBwYXNzIG9mIGVhY2ggY29tcG9uZW50IHRoYXQgb3ducyBhXG4gICAqIHJheW1hcmNoaW5nIG1hdGVyaWFsLCBpbiBjb21wb25lbnQgU0lEIG9yZGVyLiBDb21wb25lbnRzIHdpdGhvdXQgYSBtYXRlcmlhbCBhcmVcbiAgICogc2tpcHBlZCwgYW5kIHN0YWxlIHBhc3NlcyBhcmUgZHJvcHBlZC5cbiAgICovXG4gIHByaXZhdGUgX19nZXRSYXltYXJjaGluZ0NvbXBvbmVudFBhc3NlcygpOiBSZW5kZXJQYXNzW10ge1xuICAgIGNvbnN0IHBhc3NlczogUmVuZGVyUGFzc1tdID0gW107XG4gICAgY29uc3QgZXhpc3RpbmdDb21wb25lbnRTaWRzID0gbmV3IFNldDxudW1iZXI+KCk7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nRmlyc3RDb21wb25lbnRQYXNzU0lEID0gLTE7XG4gICAgaWYgKHRoaXMuX19yYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscy5zaXplID4gMCkge1xuICAgICAgZm9yIChjb25zdCBjb21wb25lbnQgb2YgdGhpcy5fX2dldFNvcnRlZFJheW1hcmNoaW5nQ29tcG9uZW50cygpKSB7XG4gICAgICAgIGNvbnN0IGNvbXBvbmVudFNJRCA9IGNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgICAgIGNvbnN0IG1hdGVyaWFsID0gdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxzLmdldChjb21wb25lbnRTSUQpO1xuICAgICAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGV4aXN0aW5nQ29tcG9uZW50U2lkcy5hZGQoY29tcG9uZW50U0lEKTtcbiAgICAgICAgbGV0IHJlbmRlclBhc3MgPSB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRQYXNzZXMuZ2V0KGNvbXBvbmVudFNJRCk7XG4gICAgICAgIGlmIChyZW5kZXJQYXNzID09IG51bGwpIHtcbiAgICAgICAgICByZW5kZXJQYXNzID0gbmV3IFJlbmRlclBhc3ModGhpcy5fX2VuZ2luZSk7XG4gICAgICAgICAgcmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgPSBmYWxzZTtcbiAgICAgICAgICByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ID0gdHJ1ZTtcbiAgICAgICAgICByZW5kZXJQYXNzLnNldFByZVJlbmRlckZ1bmN0aW9uKCgpID0+IHRoaXMuX19wcmVwYXJlUmF5bWFyY2hpbmdDb21wb25lbnRQYXNzKGNvbXBvbmVudFNJRCkpO1xuICAgICAgICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKGBSYXltYXJjaGluZ18ke2NvbXBvbmVudFNJRH1gLCB0cnVlKTtcbiAgICAgICAgICB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRQYXNzZXMuc2V0KGNvbXBvbmVudFNJRCwgcmVuZGVyUGFzcyk7XG4gICAgICAgIH1cbiAgICAgICAgcmVuZGVyUGFzcy5zZXRCdWZmZXJMZXNzRnVsbFNjcmVlblJlbmRlcmluZyhtYXRlcmlhbCk7XG4gICAgICAgIHRoaXMuX19jb25maWd1cmVSYXltYXJjaGluZ1Bhc3NUYXJnZXRzKHJlbmRlclBhc3MpO1xuICAgICAgICBpZiAocGFzc2VzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgIHRoaXMuX19yYXltYXJjaGluZ0ZpcnN0Q29tcG9uZW50UGFzc1NJRCA9IGNvbXBvbmVudFNJRDtcbiAgICAgICAgfVxuICAgICAgICBwYXNzZXMucHVzaChyZW5kZXJQYXNzKTtcbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBjb21wb25lbnRTSUQgb2YgWy4uLnRoaXMuX19yYXltYXJjaGluZ0NvbXBvbmVudFBhc3Nlcy5rZXlzKCldKSB7XG4gICAgICBpZiAoIWV4aXN0aW5nQ29tcG9uZW50U2lkcy5oYXMoY29tcG9uZW50U0lEKSkge1xuICAgICAgICB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRQYXNzZXMuZGVsZXRlKGNvbXBvbmVudFNJRCk7XG4gICAgICB9XG4gICAgfVxuICAgIC8vIERyb3AgbWF0ZXJpYWxzIHdob3NlIGNvbXBvbmVudHMgd2VyZSByZW1vdmVkIHNvIHRoZXkgbmVpdGhlciByZW5kZXIgbm9yIHJlY2VpdmVcbiAgICAvLyBwZXItZnJhbWUgdXBkYXRlcyB0aHJvdWdoIHRoZSBzaGFyZWQgbWF0ZXJpYWwgaGVscGVycy5cbiAgICBmb3IgKGNvbnN0IGNvbXBvbmVudFNJRCBvZiBbLi4udGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxzLmtleXMoKV0pIHtcbiAgICAgIGlmIChcbiAgICAgICAgIWV4aXN0aW5nQ29tcG9uZW50U2lkcy5oYXMoY29tcG9uZW50U0lEKSAmJlxuICAgICAgICB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFJheW1hcmNoaW5nQ29tcG9uZW50LCBjb21wb25lbnRTSUQpID09IG51bGxcbiAgICAgICkge1xuICAgICAgICB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbHMuZGVsZXRlKGNvbXBvbmVudFNJRCk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBwYXNzZXM7XG4gIH1cblxuICAvKipcbiAgICogUGVyLWZyYW1lIHNldHVwIG9mIG9uZSBjb21wb25lbnQncyByYXltYXJjaGluZyBwYXNzOiBpdHMgd29ybGQgbWF0cml4LCB0aGUgd29ybGRcbiAgICogQUFCQiB1c2VkIGZvciByYXkgaW50ZXJ2YWwgY2xpcHBpbmcsIGFuZCB0aGUgc2Npc3NvciByZWN0YW5nbGUgb24gdGhlIHNjcmVlbi5cbiAgICpcbiAgICogVGhlIHdvcmxkIG1hdHJpeCBhbmQgdGhlIEFBQkIgYXJlIHNhbXBsZWQgdG9nZXRoZXIgc28gdGhlIGNsaXAgaW50ZXJ2YWwgbWF0Y2hlc1xuICAgKiB0aGUgdHJhbnNmb3JtIHRoZSBzaGFkZXIgdXNlcywgaW5jbHVkaW5nIG9uIGJhY2tlbmRzIHRoYXQgdXBsb2FkIG1hdGVyaWFsIHZhbHVlc1xuICAgKiBvbmUgZnJhbWUgbGF0ZXIuXG4gICAqXG4gICAqIEBwYXJhbSBjb21wb25lbnRTSUQgLSBUaGUgU0lEIG9mIHRoZSBjb21wb25lbnQgcmVuZGVyZWQgYnkgdGhlIHBhc3NcbiAgICovXG4gIHByaXZhdGUgX19wcmVwYXJlUmF5bWFyY2hpbmdDb21wb25lbnRQYXNzKGNvbXBvbmVudFNJRDogbnVtYmVyKSB7XG4gICAgaWYgKGNvbXBvbmVudFNJRCA9PT0gdGhpcy5fX3JheW1hcmNoaW5nRmlyc3RDb21wb25lbnRQYXNzU0lEKSB7XG4gICAgICAvLyBUaGUgc2hhcmVkIG1hdGVyaWFsIHNldHVwIChJQkwvYmFjayBidWZmZXIgYmluZGluZ3MpIG9ubHkgaGFzIHRvIHJ1biBvbmNlIHBlclxuICAgICAgLy8gZnJhbWUsIGJlZm9yZSB0aGUgZmlyc3QgcmF5bWFyY2hpbmcgcGFzcy5cbiAgICAgIHRoaXMuX19hcHBseUlibFRvUmF5bWFyY2hpbmdNYXRlcmlhbCgpO1xuICAgICAgdGhpcy5fX2FwcGx5QmFja0J1ZmZlclRleHR1cmVUb1JheW1hcmNoaW5nTWF0ZXJpYWwoKTtcbiAgICB9XG4gICAgY29uc3QgbWF0ZXJpYWwgPSB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbHMuZ2V0KGNvbXBvbmVudFNJRCk7XG4gICAgY29uc3QgY29tcG9uZW50ID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChSYXltYXJjaGluZ0NvbXBvbmVudCwgY29tcG9uZW50U0lEKSBhc1xuICAgICAgfCBSYXltYXJjaGluZ0NvbXBvbmVudFxuICAgICAgfCB1bmRlZmluZWQ7XG4gICAgY29uc3Qgc2NlbmVHcmFwaCA9IGNvbXBvbmVudD8uZW50aXR5LnRyeVRvR2V0U2NlbmVHcmFwaCgpO1xuICAgIGlmIChtYXRlcmlhbCA9PSBudWxsIHx8IGNvbXBvbmVudCA9PSBudWxsIHx8IHNjZW5lR3JhcGggPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoUkFZTUFSQ0hJTkdfQ09NUE9ORU5UX1dPUkxEX01BVFJJWF9TRU1BTlRJQywgc2NlbmVHcmFwaC5tYXRyaXhJbm5lcik7XG4gICAgY29uc3QgYWFiYiA9IHRoaXMuX19nZXRDYWNoZWRSYXltYXJjaGluZ0FhYmIoY29tcG9uZW50KTtcbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3JheW1hcmNoQWFiYk1pbicsIGFhYmI/Lm1pbiA/PyBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NSU4pO1xuICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcigncmF5bWFyY2hBYWJiTWF4JywgYWFiYj8ubWF4ID8/IFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01BWCk7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50UGFzc2VzLmdldChjb21wb25lbnRTSUQpPy5zZXRTY2lzc29yUmVjdCh0aGlzLl9fY2FsY1JheW1hcmNoaW5nU2Npc3NvclJlY3QoYWFiYikpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGNvbnNlcnZhdGl2ZSB3b3JsZCBBQUJCIG9mIGEgY29tcG9uZW50J3MgU0RGLCBjYWNoaW5nIGl0IHVudGlsIHRoZVxuICAgKiBjb21wb25lbnQncyBBQUJCIHZlcnNpb24gb3Igd29ybGQgbWF0cml4IGNoYW5nZXMuXG4gICAqXG4gICAqIEBwYXJhbSBjb21wb25lbnQgLSBUaGUgU0RGIGNvbXBvbmVudFxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldENhY2hlZFJheW1hcmNoaW5nQWFiYihjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50KTogUmF5bWFyY2hpbmdBYWJiIHwgbnVsbCB7XG4gICAgY29uc3Qgc2NlbmVHcmFwaCA9IGNvbXBvbmVudC5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk7XG4gICAgaWYgKHNjZW5lR3JhcGggPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIGNvbnN0IG1hdHJpeCA9IHNjZW5lR3JhcGgubWF0cml4SW5uZXI7XG4gICAgY29uc3QgZWxlbWVudHMgPSBbXG4gICAgICBtYXRyaXgubTAwLFxuICAgICAgbWF0cml4Lm0wMSxcbiAgICAgIG1hdHJpeC5tMDIsXG4gICAgICBtYXRyaXgubTAzLFxuICAgICAgbWF0cml4Lm0xMCxcbiAgICAgIG1hdHJpeC5tMTEsXG4gICAgICBtYXRyaXgubTEyLFxuICAgICAgbWF0cml4Lm0xMyxcbiAgICAgIG1hdHJpeC5tMjAsXG4gICAgICBtYXRyaXgubTIxLFxuICAgICAgbWF0cml4Lm0yMixcbiAgICAgIG1hdHJpeC5tMjMsXG4gICAgICBtYXRyaXgubTMwLFxuICAgICAgbWF0cml4Lm0zMSxcbiAgICAgIG1hdHJpeC5tMzIsXG4gICAgICBtYXRyaXgubTMzLFxuICAgIF07XG4gICAgY29uc3QgYWFiYlZlcnNpb24gPSBSYXltYXJjaGluZ0NvbXBvbmVudC5nZXRBQUJCVmVyc2lvbih0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCBjYWNoZUtleSA9IGNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgY29uc3QgY2FjaGVkID0gdGhpcy5fX3JheW1hcmNoaW5nQWFiYkNhY2hlLmdldChjYWNoZUtleSk7XG4gICAgaWYgKFxuICAgICAgY2FjaGVkICE9IG51bGwgJiZcbiAgICAgIGNhY2hlZC5hYWJiVmVyc2lvbiA9PT0gYWFiYlZlcnNpb24gJiZcbiAgICAgIGNhY2hlZC5tYXRyaXgubGVuZ3RoID09PSBlbGVtZW50cy5sZW5ndGggJiZcbiAgICAgIGNhY2hlZC5tYXRyaXguZXZlcnkoKHZhbHVlLCBpbmRleCkgPT4gdmFsdWUgPT09IGVsZW1lbnRzW2luZGV4XSlcbiAgICApIHtcbiAgICAgIHJldHVybiBjYWNoZWQuYWFiYjtcbiAgICB9XG5cbiAgICBjb25zdCBhYWJiID0gY29tcG9uZW50LmNhbGNXb3JsZEFBQkIoKTtcbiAgICBpZiAoYWFiYiA9PSBudWxsKSB7XG4gICAgICB0aGlzLl9fcmF5bWFyY2hpbmdBYWJiQ2FjaGUuZGVsZXRlKGNhY2hlS2V5KTtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgICBjb25zdCByZXN1bHQgPSB7XG4gICAgICBtaW46IFZlY3RvcjMuZnJvbUNvcHkzKGFhYmIubWluUG9pbnQueCwgYWFiYi5taW5Qb2ludC55LCBhYWJiLm1pblBvaW50LnopLFxuICAgICAgbWF4OiBWZWN0b3IzLmZyb21Db3B5MyhhYWJiLm1heFBvaW50LngsIGFhYmIubWF4UG9pbnQueSwgYWFiYi5tYXhQb2ludC56KSxcbiAgICB9O1xuICAgIHRoaXMuX19yYXltYXJjaGluZ0FhYmJDYWNoZS5zZXQoY2FjaGVLZXksIHsgYWFiYlZlcnNpb24sIG1hdHJpeDogZWxlbWVudHMsIGFhYmI6IHJlc3VsdCB9KTtcbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgLyoqXG4gICAqIFByb2plY3RzIGEgd29ybGQgQUFCQiB0byBhIHNjcmVlbi1zcGFjZSBzY2lzc29yIHJlY3RhbmdsZS5cbiAgICpcbiAgICogUmV0dXJucyB1bmRlZmluZWQgKHJlbmRlciB0aGUgd2hvbGUgdGFyZ2V0KSB3aGVuIHRoZSBib3VuZHMgYXJlIHVuYm91bmRlZCBvclxuICAgKiB3aGVuIGFueSBjb3JuZXIgaXMgYmVoaW5kIHRoZSBjYW1lcmEsIHdoZXJlIGEgbmFpdmUgcHJvamVjdGlvbiBpcyBpbnZhbGlkLlxuICAgKlxuICAgKiBAcGFyYW0gYWFiYiAtIFRoZSB3b3JsZCBBQUJCIG9mIHRoZSBTREZcbiAgICovXG4gIHByaXZhdGUgX19jYWxjUmF5bWFyY2hpbmdTY2lzc29yUmVjdChhYWJiOiBSYXltYXJjaGluZ0FhYmIgfCBudWxsKSB7XG4gICAgaWYgKGFhYmIgPT0gbnVsbCB8fCB0aGlzLl9fd2lkdGggPD0gMCB8fCB0aGlzLl9faGVpZ2h0IDw9IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IGNhbWVyYSA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoXG4gICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50IHwgdW5kZWZpbmVkO1xuICAgIGlmIChjYW1lcmEgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3Qgdmlld1Byb2plY3Rpb24gPSBjYW1lcmEudmlld1Byb2plY3Rpb25NYXRyaXg7XG4gICAgbGV0IG1pblggPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IG1pblkgPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IG1heFggPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IG1heFkgPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgZm9yIChsZXQgY29ybmVyID0gMDsgY29ybmVyIDwgODsgY29ybmVyKyspIHtcbiAgICAgIGNvbnN0IHggPSAoY29ybmVyICYgMSkgPT09IDAgPyBhYWJiLm1pbi54IDogYWFiYi5tYXgueDtcbiAgICAgIGNvbnN0IHkgPSAoY29ybmVyICYgMikgPT09IDAgPyBhYWJiLm1pbi55IDogYWFiYi5tYXgueTtcbiAgICAgIGNvbnN0IHogPSAoY29ybmVyICYgNCkgPT09IDAgPyBhYWJiLm1pbi56IDogYWFiYi5tYXguejtcbiAgICAgIGNvbnN0IGNsaXAgPSB2aWV3UHJvamVjdGlvbi5tdWx0aXBseVZlY3RvcihWZWN0b3I0LmZyb21Db3B5NCh4LCB5LCB6LCAxKSk7XG4gICAgICBpZiAoY2xpcC53IDw9IDApIHtcbiAgICAgICAgLy8gQW55IGNvcm5lciBiZWhpbmQgdGhlIGNhbWVyYSBtYWtlcyB0aGUgc2NyZWVuIHByb2plY3Rpb24gdW5yZWxpYWJsZS5cbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG5kY1ggPSBjbGlwLnggLyBjbGlwLnc7XG4gICAgICBjb25zdCBuZGNZID0gY2xpcC55IC8gY2xpcC53O1xuICAgICAgY29uc3QgcGl4ZWxYID0gKG5kY1ggKiAwLjUgKyAwLjUpICogdGhpcy5fX3dpZHRoO1xuICAgICAgY29uc3QgcGl4ZWxZID0gKC1uZGNZICogMC41ICsgMC41KSAqIHRoaXMuX19oZWlnaHQ7XG4gICAgICBtaW5YID0gTWF0aC5taW4obWluWCwgcGl4ZWxYKTtcbiAgICAgIG1pblkgPSBNYXRoLm1pbihtaW5ZLCBwaXhlbFkpO1xuICAgICAgbWF4WCA9IE1hdGgubWF4KG1heFgsIHBpeGVsWCk7XG4gICAgICBtYXhZID0gTWF0aC5tYXgobWF4WSwgcGl4ZWxZKTtcbiAgICB9XG4gICAgLy8gQSBzbWFsbCBtYXJnaW4gY292ZXJzIGZsb2F0aW5nIHBvaW50IGVycm9yIGF0IHRoZSBTREYncyBzaWxob3VldHRlLlxuICAgIGNvbnN0IG1hcmdpbiA9IDI7XG4gICAgY29uc3QgeCA9IE1hdGgubWF4KDAsIE1hdGguZmxvb3IobWluWCkgLSBtYXJnaW4pO1xuICAgIGNvbnN0IHkgPSBNYXRoLm1heCgwLCBNYXRoLmZsb29yKG1pblkpIC0gbWFyZ2luKTtcbiAgICBjb25zdCByaWdodCA9IE1hdGgubWluKHRoaXMuX193aWR0aCwgTWF0aC5jZWlsKG1heFgpICsgbWFyZ2luKTtcbiAgICBjb25zdCBib3R0b20gPSBNYXRoLm1pbih0aGlzLl9faGVpZ2h0LCBNYXRoLmNlaWwobWF4WSkgKyBtYXJnaW4pO1xuICAgIGNvbnN0IHdpZHRoID0gcmlnaHQgLSB4O1xuICAgIGNvbnN0IGhlaWdodCA9IGJvdHRvbSAtIHk7XG4gICAgaWYgKHdpZHRoIDw9IDAgfHwgaGVpZ2h0IDw9IDApIHtcbiAgICAgIC8vIFRoZSBTREYgaXMgb2ZmLXNjcmVlbjoga2VlcCBhIDF4MSBzY2lzc29yIHNvIHRoZSBwYXNzIHNoYWRlcyBvbmUgcGl4ZWwuXG4gICAgICByZXR1cm4geyB4OiAwLCB5OiAwLCB3aWR0aDogMSwgaGVpZ2h0OiAxIH07XG4gICAgfVxuICAgIGlmICh4ID09PSAwICYmIHkgPT09IDAgJiYgd2lkdGggPT09IHRoaXMuX193aWR0aCAmJiBoZWlnaHQgPT09IHRoaXMuX19oZWlnaHQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB7IHgsIHksIHdpZHRoLCBoZWlnaHQgfTtcbiAgfVxuXG4gIC8qKiBBbGwgcmF5bWFyY2hpbmcgbWF0ZXJpYWxzIHRoZSBwaXBlbGluZSBtYW5hZ2VzIChsZWdhY3kgb3IgcGVyIGNvbXBvbmVudCkuICovXG4gIHByaXZhdGUgX19nZXRBbGxSYXltYXJjaGluZ01hdGVyaWFscygpOiBNYXRlcmlhbFtdIHtcbiAgICBjb25zdCBtYXRlcmlhbHM6IE1hdGVyaWFsW10gPSBbXTtcbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIHRoaXMuX19yYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscy52YWx1ZXMoKSkge1xuICAgICAgbWF0ZXJpYWxzLnB1c2gobWF0ZXJpYWwpO1xuICAgIH1cbiAgICBjb25zdCBsZWdhY3lNYXRlcmlhbCA9IHRoaXMuZ2V0UmF5bWFyY2hpbmdNYXRlcmlhbCgpO1xuICAgIGlmIChsZWdhY3lNYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICBtYXRlcmlhbHMucHVzaChsZWdhY3lNYXRlcmlhbCk7XG4gICAgfVxuICAgIHJldHVybiBtYXRlcmlhbHM7XG4gIH1cblxuICAvKipcbiAgICogQnVpbGRzIHRoZSByYXltYXJjaGluZyBleHByZXNzaW9uIGZyb20gdGhlIGN1cnJlbnQgbWF0ZXJpYWxzLlxuICAgKlxuICAgKiBXaXRoIHBlci1jb21wb25lbnQgbWF0ZXJpYWxzLCB0aGUgZXhwcmVzc2lvbiBjb250YWlucyBvbmUgYnVmZmVyLWxlc3MgcGFzcyBwZXJcbiAgICogY29tcG9uZW50IChjb21wb25lbnQgU0lEIG9yZGVyKSwgY29tcG9zaXRlZCBieSB0aGUgZGVwdGggdGVzdC4gT3RoZXJ3aXNlIHRoZVxuICAgKiBsZWdhY3kgbWVyZ2VkIHBhc3MgaXMgdXNlZC4gVGhlIGV4cHJlc3Npb24gaXMgZW1wdHkgd2hpbGUgbm8gcmF5bWFyY2hpbmcgbWF0ZXJpYWxcbiAgICogaXMgYXNzaWduZWQuXG4gICAqL1xuICBwcml2YXRlIF9fYnVpbGRSYXltYXJjaGluZ0V4cHJlc3Npb24oKTogRXhwcmVzc2lvbiB7XG4gICAgY29uc3QgZXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgZXhwcmVzc2lvbi50cnlUb1NldFVuaXF1ZU5hbWUoJ1JheW1hcmNoaW5nJywgdHJ1ZSk7XG4gICAgY29uc3QgY29tcG9uZW50UGFzc2VzID0gdGhpcy5fX2dldFJheW1hcmNoaW5nQ29tcG9uZW50UGFzc2VzKCk7XG4gICAgaWYgKGNvbXBvbmVudFBhc3Nlcy5sZW5ndGggPiAwKSB7XG4gICAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3Nlcyhjb21wb25lbnRQYXNzZXMpO1xuICAgIH0gZWxzZSBpZiAodGhpcy5fX3JheW1hcmNoaW5nUmVuZGVyUGFzcyAhPSBudWxsICYmIHRoaXMuX19yYXltYXJjaGluZ1JlbmRlclBhc3MubWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgZXhwcmVzc2lvbi5hZGRSZW5kZXJQYXNzZXMoW3RoaXMuX19yYXltYXJjaGluZ1JlbmRlclBhc3NdKTtcbiAgICB9XG4gICAgcmV0dXJuIGV4cHJlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogUmVidWlsZHMgdGhlIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWxzIGZyb20gdGhlIGN1cnJlbnQgcmF5bWFyY2hpbmcgY29tcG9uZW50c1xuICAgKiAob25seSB0aGUgb25lcyB3aXRoIGBjYXN0U2hhZG93YCkgYW5kIHJlcXVlc3RzIGEgc2hhZG93IG1hcCByZWZyZXNoLCBzbyB0aGUgU0RGXG4gICAqIG9iamVjdHMgYXBwZWFyIGluIC8gZGlzYXBwZWFyIGZyb20gdGhlIHNoYWRvdyBtYXBzLlxuICAgKlxuICAgKiBXaXRoIHBlci1jb21wb25lbnQgdmlzaWJsZSBtYXRlcmlhbHMsIHRoZSBzaGFkb3cgY2FzdGVycyBhcmUgc3BsaXQgcGVyIGNvbXBvbmVudFxuICAgKiBhcyB3ZWxsICh0aGVpciB0ZXh0dXJlcyBhbmQgdW5pZm9ybXMgYXJlIHRoZW4gaW5kZXBlbmRlbnQgaW4gdGhlIHNoYWRvdyBtYXBzKS5cbiAgICogT3RoZXJ3aXNlIHRoZSBsZWdhY3kgbWVyZ2VkIGNhc3RlciBtYXRlcmlhbHMgYXJlIHJlYnVpbHQgZnJvbSBgY29sbGVjdFJybkpzb25gLlxuICAgKlxuICAgKiBDYWxsIHRoaXMgd2hlbiBhIHJheW1hcmNoaW5nIGdyYXBoIG9yIGEgY29tcG9uZW50J3MgYGNhc3RTaGFkb3dgIGZsYWcgY2hhbmdlcy5cbiAgICovXG4gIHB1YmxpYyByZWZyZXNoUmF5bWFyY2hpbmdTaGFkb3dNYXRlcmlhbCgpIHtcbiAgICBjb25zdCBwcmV2aW91c1JlZ3VsYXIgPSB0aGlzLl9fcmF5bWFyY2hpbmdTaGFkb3dSZWd1bGFyTWF0ZXJpYWw7XG4gICAgY29uc3QgcHJldmlvdXNDb21wb25lbnRSZWd1bGFyID0gbmV3IE1hcCh0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dSZWd1bGFyTWF0ZXJpYWxzKTtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmdTaGFkb3dKc29uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19yYXltYXJjaGluZ1NoYWRvd1JlZ3VsYXJNYXRlcmlhbCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmdTaGFkb3dQb2ludFNsb3RzLmNsZWFyKCk7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5jbGVhcigpO1xuICAgIHRoaXMuX19yYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd1BvaW50U2xvdHMuY2xlYXIoKTtcbiAgICB0aGlzLl9faXNSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01vZGUgPSB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbHMuc2l6ZSA+IDA7XG5cbiAgICBpZiAodGhpcy5fX3NoYWRvd1N5c3RlbSA9PSBudWxsIHx8IHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyIDw9IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2lzUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNb2RlKSB7XG4gICAgICAvLyBPbmUgcmVndWxhciBjYXN0ZXIgbWF0ZXJpYWwgcGVyIGNhc3RTaGFkb3cgY29tcG9uZW50IHRoYXQgaGFzIGEgdmlzaWJsZVxuICAgICAgLy8gbWF0ZXJpYWwuIFBhcmFib2xvaWQgcGFpcnMgYXJlIGNyZWF0ZWQgbGF6aWx5IHBlciBzaGFkb3cgc2xvdC5cbiAgICAgIGZvciAoY29uc3QgY29tcG9uZW50IG9mIHRoaXMuX19nZXRTb3J0ZWRSYXltYXJjaGluZ0NvbXBvbmVudHMoKSkge1xuICAgICAgICBjb25zdCBjb21wb25lbnRTSUQgPSBjb21wb25lbnQuY29tcG9uZW50U0lEO1xuICAgICAgICBpZiAoIWNvbXBvbmVudC5jYXN0U2hhZG93IHx8ICF0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbHMuaGFzKGNvbXBvbmVudFNJRCkpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBtYXRlcmlhbCA9IGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93TWF0ZXJpYWwoXG4gICAgICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgICAgICBjb21wb25lbnQsXG4gICAgICAgICAgJ3JlZ3VsYXInLFxuICAgICAgICAgIHByZXZpb3VzQ29tcG9uZW50UmVndWxhci5nZXQoY29tcG9uZW50U0lEKVxuICAgICAgICApO1xuICAgICAgICBpZiAobWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgICAgIHRoaXMuX19yYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMuc2V0KGNvbXBvbmVudFNJRCwgbWF0ZXJpYWwpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IGNhc3RTaGFkb3dKc29uID0gY29sbGVjdFJybkpzb24odGhpcy5fX2VuZ2luZSwgeyBjYXN0U2hhZG93T25seTogdHJ1ZSB9KTtcbiAgICAgIGlmIChjYXN0U2hhZG93SnNvbi5ub2Rlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnN0IGpzb24gPSBjYXN0U2hhZG93SnNvbiBhcyB1bmtub3duIGFzIFNoYWRlck5vZGVKc29uO1xuICAgICAgICB0aGlzLl9fcmF5bWFyY2hpbmdTaGFkb3dKc29uID0ganNvbjtcbiAgICAgICAgdGhpcy5fX3JheW1hcmNoaW5nU2hhZG93UmVndWxhck1hdGVyaWFsID0gY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdTaGFkb3dNYXRlcmlhbChcbiAgICAgICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgICAgIGpzb24sXG4gICAgICAgICAgJ3JlZ3VsYXInLFxuICAgICAgICAgIHByZXZpb3VzUmVndWxhclxuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMuX19zaGFkb3dTeXN0ZW0uaW52YWxpZGF0ZVNoYWRvd1ZvbHVtZUZpdHRpbmcoKTtcbiAgICB0aGlzLl9fc2hhZG93U3lzdGVtLnNldE5lZWRzUmVmcmVzaCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSByYXltYXJjaGluZyBjb21wb25lbnRzIGluIGEgZGV0ZXJtaW5pc3RpYyAoY29tcG9uZW50IFNJRCkgb3JkZXIuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0U29ydGVkUmF5bWFyY2hpbmdDb21wb25lbnRzKCk6IFJheW1hcmNoaW5nQ29tcG9uZW50W10ge1xuICAgIGNvbnN0IGNvbXBvbmVudHMgPSAoXG4gICAgICB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKFJheW1hcmNoaW5nQ29tcG9uZW50KSBhcyBSYXltYXJjaGluZ0NvbXBvbmVudFtdXG4gICAgKS5zbGljZSgpO1xuICAgIGNvbXBvbmVudHMuc29ydCgoYSwgYikgPT4gYS5jb21wb25lbnRTSUQgLSBiLmNvbXBvbmVudFNJRCk7XG4gICAgcmV0dXJuIGNvbXBvbmVudHM7XG4gIH1cblxuICAvKiogVGhlIHJlZ3VsYXIgKHNwb3QgLyBkaXJlY3Rpb25hbCkgU0RGIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWwgKGZvciB0ZXN0cy9kZWJ1Z2dpbmcpLiAqL1xuICBwdWJsaWMgZ2V0UmF5bWFyY2hpbmdTaGFkb3dNYXRlcmlhbCgpOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yYXltYXJjaGluZ1NoYWRvd1JlZ3VsYXJNYXRlcmlhbDtcbiAgfVxuXG4gIC8qKiBUaGUgcmVndWxhciBTREYgc2hhZG93IGNhc3RlciBtYXRlcmlhbCBvZiBvbmUgY29tcG9uZW50IChmb3IgdGVzdHMvZGVidWdnaW5nKS4gKi9cbiAgcHVibGljIGdldFJheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93TWF0ZXJpYWwoY29tcG9uZW50OiBSYXltYXJjaGluZ0NvbXBvbmVudCk6IE1hdGVyaWFsIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5nZXQoY29tcG9uZW50LmNvbXBvbmVudFNJRCk7XG4gIH1cblxuICAvKipcbiAgICogUHJvdmlkZXIgb2YgdGhlIFNERiBzaGFkb3cgY2FzdGVyIHBhc3NlcyBoYW5kZWQgdG8gdGhlIFNoYWRvd1N5c3RlbS5cbiAgICovXG4gIHByaXZhdGUgX19nZXRSYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcigpOiBSYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlciB7XG4gICAgcmV0dXJuIHtcbiAgICAgIGhhc0Nhc3RlcjogKCkgPT5cbiAgICAgICAgdGhpcy5fX2lzUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNb2RlXG4gICAgICAgICAgPyB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dSZWd1bGFyTWF0ZXJpYWxzLnNpemUgPiAwXG4gICAgICAgICAgOiB0aGlzLl9fcmF5bWFyY2hpbmdTaGFkb3dKc29uICE9IG51bGwgJiYgdGhpcy5fX3JheW1hcmNoaW5nU2hhZG93UmVndWxhck1hdGVyaWFsICE9IG51bGwsXG4gICAgICBjcmVhdGVQYXNzZXM6IHBhcmFtcyA9PiB0aGlzLl9fY3JlYXRlUmF5bWFyY2hpbmdTaGFkb3dQYXNzZXMocGFyYW1zKSxcbiAgICAgIHVwZGF0ZVBvaW50TGlnaHRGYXJQbGFuZTogKHNoYWRvd1Nsb3QsIGZhclBsYW5lKSA9PlxuICAgICAgICB0aGlzLl9fdXBkYXRlUmF5bWFyY2hpbmdTaGFkb3dQb2ludEZhclBsYW5lKHNoYWRvd1Nsb3QsIGZhclBsYW5lKSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIHBhcmFib2xvaWQgc2hhZG93IGNhc3RlciBtYXRlcmlhbCBwYWlyIGZvciBhIHNoYWRvdyBzbG90LCBjcmVhdGluZyBpdCBvblxuICAgKiBmaXJzdCB1c2UuIEEgcGFpciBwZXIgc2xvdCBpcyBuZWVkZWQgYmVjYXVzZSB0aGUgbGlnaHQgaW5kZXggYW5kIHRoZSBmYXIgcGxhbmUgYXJlXG4gICAqIG1hdGVyaWFsIHBhcmFtZXRlcnMsIHdoaWNoIFdlYkdQVSB1cGxvYWRzIG9uY2UgcGVyIGZyYW1lLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFJheW1hcmNoaW5nU2hhZG93UG9pbnRNYXRlcmlhbHMoXG4gICAgc2hhZG93U2xvdDogbnVtYmVyLFxuICAgIGxpZ2h0Q29tcG9uZW50U0lEOiBudW1iZXIsXG4gICAgZmFyUGxhbmU6IG51bWJlclxuICApOiB7IGZyb250OiBNYXRlcmlhbDsgYmFjazogTWF0ZXJpYWwgfSB8IHVuZGVmaW5lZCB7XG4gICAgbGV0IHBhaXIgPSB0aGlzLl9fcmF5bWFyY2hpbmdTaGFkb3dQb2ludFNsb3RzLmdldChzaGFkb3dTbG90KTtcbiAgICBpZiAocGFpciA9PSBudWxsKSB7XG4gICAgICBjb25zdCBqc29uID0gdGhpcy5fX3JheW1hcmNoaW5nU2hhZG93SnNvbjtcbiAgICAgIGlmIChqc29uID09IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGZyb250ID0gY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdTaGFkb3dNYXRlcmlhbCh0aGlzLl9fZW5naW5lLCBqc29uLCAncGFyYWJvbG9pZEZyb250Jyk7XG4gICAgICBjb25zdCBiYWNrID0gY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdTaGFkb3dNYXRlcmlhbCh0aGlzLl9fZW5naW5lLCBqc29uLCAncGFyYWJvbG9pZEJhY2snKTtcbiAgICAgIGlmIChmcm9udCA9PSBudWxsIHx8IGJhY2sgPT0gbnVsbCkge1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgICAgcGFpciA9IHsgZnJvbnQsIGJhY2sgfTtcbiAgICAgIHRoaXMuX19yYXltYXJjaGluZ1NoYWRvd1BvaW50U2xvdHMuc2V0KHNoYWRvd1Nsb3QsIHBhaXIpO1xuICAgIH1cblxuICAgIC8vIEEgc2xvdCBjYW4gYmUgcmVhc3NpZ25lZCB0byBhbm90aGVyIGxpZ2h0LCBzbyBrZWVwIHRoZSBsaWdodCBpbmRleCBjdXJyZW50LlxuICAgIGNvbnN0IGxpZ2h0SW5kZXggPSBTY2FsYXIuZnJvbUNvcHlOdW1iZXIobGlnaHRDb21wb25lbnRTSUQpO1xuICAgIHBhaXIuZnJvbnQuc2V0UGFyYW1ldGVyKCdsaWdodEluZGV4JywgbGlnaHRJbmRleCk7XG4gICAgcGFpci5iYWNrLnNldFBhcmFtZXRlcignbGlnaHRJbmRleCcsIGxpZ2h0SW5kZXgpO1xuICAgIHRoaXMuX19zZXRSYXltYXJjaGluZ1NoYWRvd1BvaW50RmFyUGxhbmUocGFpciwgZmFyUGxhbmUpO1xuICAgIHJldHVybiBwYWlyO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3NldFJheW1hcmNoaW5nU2hhZG93UG9pbnRGYXJQbGFuZShwYWlyOiB7IGZyb250OiBNYXRlcmlhbDsgYmFjazogTWF0ZXJpYWwgfSwgZmFyUGxhbmU6IG51bWJlcikge1xuICAgIGNvbnN0IHZhbHVlID0gU2NhbGFyLmZyb21Db3B5TnVtYmVyKGZhclBsYW5lKTtcbiAgICBwYWlyLmZyb250LnNldFBhcmFtZXRlcignc2hhZG93RmFyUGxhbmUnLCB2YWx1ZSk7XG4gICAgcGFpci5iYWNrLnNldFBhcmFtZXRlcignc2hhZG93RmFyUGxhbmUnLCB2YWx1ZSk7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgcGFyYWJvbG9pZCBjYXN0ZXIgbWF0ZXJpYWwgcGFpciBvZiBvbmUgY29tcG9uZW50IGZvciBhIHNoYWRvdyBzbG90LFxuICAgKiBjcmVhdGluZyBpdCBvbiBmaXJzdCB1c2UuXG4gICAqXG4gICAqIEBwYXJhbSBzaGFkb3dTbG90IC0gVGhlIHNoYWRvdyBzbG90IG9mIHRoZSBwb2ludCBsaWdodFxuICAgKiBAcGFyYW0gbGlnaHRDb21wb25lbnRTSUQgLSBUaGUgbGlnaHQgY29tcG9uZW50IFNJRCBzdG9yZWQgYXMgYGxpZ2h0SW5kZXhgXG4gICAqIEBwYXJhbSBmYXJQbGFuZSAtIFRoZSBmYXIgcGxhbmUgb2YgdGhlIHBvaW50IGxpZ2h0IHNoYWRvd1xuICAgKiBAcGFyYW0gY29tcG9uZW50IC0gVGhlIFNERiBjb21wb25lbnQgcmVuZGVyZWQgaW50byB0aGUgc2hhZG93IG1hcFxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFJheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UG9pbnRNYXRlcmlhbHMoXG4gICAgc2hhZG93U2xvdDogbnVtYmVyLFxuICAgIGxpZ2h0Q29tcG9uZW50U0lEOiBudW1iZXIsXG4gICAgZmFyUGxhbmU6IG51bWJlcixcbiAgICBjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50XG4gICk6IHsgZnJvbnQ6IE1hdGVyaWFsOyBiYWNrOiBNYXRlcmlhbCB9IHwgdW5kZWZpbmVkIHtcbiAgICBsZXQgc2xvdFBhaXJzID0gdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UG9pbnRTbG90cy5nZXQoc2hhZG93U2xvdCk7XG4gICAgaWYgKHNsb3RQYWlycyA9PSBudWxsKSB7XG4gICAgICBzbG90UGFpcnMgPSBuZXcgTWFwKCk7XG4gICAgICB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLnNldChzaGFkb3dTbG90LCBzbG90UGFpcnMpO1xuICAgIH1cbiAgICBsZXQgcGFpciA9IHNsb3RQYWlycy5nZXQoY29tcG9uZW50LmNvbXBvbmVudFNJRCk7XG4gICAgaWYgKHBhaXIgPT0gbnVsbCkge1xuICAgICAgY29uc3QgZnJvbnQgPSBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01hdGVyaWFsKHRoaXMuX19lbmdpbmUsIGNvbXBvbmVudCwgJ3BhcmFib2xvaWRGcm9udCcpO1xuICAgICAgY29uc3QgYmFjayA9IGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93TWF0ZXJpYWwodGhpcy5fX2VuZ2luZSwgY29tcG9uZW50LCAncGFyYWJvbG9pZEJhY2snKTtcbiAgICAgIGlmIChmcm9udCA9PSBudWxsIHx8IGJhY2sgPT0gbnVsbCkge1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgICAgcGFpciA9IHsgZnJvbnQsIGJhY2sgfTtcbiAgICAgIHNsb3RQYWlycy5zZXQoY29tcG9uZW50LmNvbXBvbmVudFNJRCwgcGFpcik7XG4gICAgfVxuXG4gICAgLy8gQSBzbG90IGNhbiBiZSByZWFzc2lnbmVkIHRvIGFub3RoZXIgbGlnaHQsIHNvIGtlZXAgdGhlIGxpZ2h0IGluZGV4IGN1cnJlbnQuXG4gICAgY29uc3QgbGlnaHRJbmRleCA9IFNjYWxhci5mcm9tQ29weU51bWJlcihsaWdodENvbXBvbmVudFNJRCk7XG4gICAgcGFpci5mcm9udC5zZXRQYXJhbWV0ZXIoJ2xpZ2h0SW5kZXgnLCBsaWdodEluZGV4KTtcbiAgICBwYWlyLmJhY2suc2V0UGFyYW1ldGVyKCdsaWdodEluZGV4JywgbGlnaHRJbmRleCk7XG4gICAgdGhpcy5fX3NldFJheW1hcmNoaW5nU2hhZG93UG9pbnRGYXJQbGFuZShwYWlyLCBmYXJQbGFuZSk7XG4gICAgcmV0dXJuIHBhaXI7XG4gIH1cblxuICBwcml2YXRlIF9fdXBkYXRlUmF5bWFyY2hpbmdTaGFkb3dQb2ludEZhclBsYW5lKHNoYWRvd1Nsb3Q6IG51bWJlciwgZmFyUGxhbmU6IG51bWJlcikge1xuICAgIGNvbnN0IHBhaXIgPSB0aGlzLl9fcmF5bWFyY2hpbmdTaGFkb3dQb2ludFNsb3RzLmdldChzaGFkb3dTbG90KTtcbiAgICBpZiAocGFpciAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fc2V0UmF5bWFyY2hpbmdTaGFkb3dQb2ludEZhclBsYW5lKHBhaXIsIGZhclBsYW5lKTtcbiAgICB9XG4gICAgY29uc3QgY29tcG9uZW50UGFpcnMgPSB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLmdldChzaGFkb3dTbG90KTtcbiAgICBpZiAoY29tcG9uZW50UGFpcnMgIT0gbnVsbCkge1xuICAgICAgZm9yIChjb25zdCBjb21wb25lbnRQYWlyIG9mIGNvbXBvbmVudFBhaXJzLnZhbHVlcygpKSB7XG4gICAgICAgIHRoaXMuX19zZXRSYXltYXJjaGluZ1NoYWRvd1BvaW50RmFyUGxhbmUoY29tcG9uZW50UGFpciwgZmFyUGxhbmUpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19jcmVhdGVSYXltYXJjaGluZ1NoYWRvd1Bhc3NlcyhwYXJhbXM6IFJheW1hcmNoaW5nU2hhZG93UGFzc1BhcmFtcyk6IFJlbmRlclBhc3NbXSB7XG4gICAgY29uc3QgeyBsaWdodENvbXBvbmVudCwga2luZCwgc2hhZG93U2xvdCwgZmFyUGxhbmUgfSA9IHBhcmFtcztcblxuICAgIGlmICh0aGlzLl9faXNSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01vZGUpIHtcbiAgICAgIC8vIE9uZSBkZXB0aC10ZXN0ZWQgY2FzdGVyIHBhc3MgcGVyIGNhc3RTaGFkb3cgY29tcG9uZW50OiBlYWNoIGtlZXBzIGl0cyBvd25cbiAgICAgIC8vIHRleHR1cmVzIGFuZCB1bmlmb3JtcyBpbiB0aGUgc2hhZG93IG1hcC5cbiAgICAgIGNvbnN0IHBhc3NlczogUmVuZGVyUGFzc1tdID0gW107XG4gICAgICBmb3IgKGNvbnN0IGNvbXBvbmVudCBvZiB0aGlzLl9fZ2V0U29ydGVkUmF5bWFyY2hpbmdDb21wb25lbnRzKCkpIHtcbiAgICAgICAgY29uc3QgY29tcG9uZW50U0lEID0gY29tcG9uZW50LmNvbXBvbmVudFNJRDtcbiAgICAgICAgaWYgKCFjb21wb25lbnQuY2FzdFNoYWRvdyB8fCAhdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxzLmhhcyhjb21wb25lbnRTSUQpKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgbGV0IG1hdGVyaWFsOiBNYXRlcmlhbCB8IHVuZGVmaW5lZDtcbiAgICAgICAgaWYgKGtpbmQgPT09ICdyZWd1bGFyJykge1xuICAgICAgICAgIG1hdGVyaWFsID0gdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5nZXQoY29tcG9uZW50U0lEKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb25zdCBwYWlyID0gdGhpcy5fX2dldFJheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UG9pbnRNYXRlcmlhbHMoXG4gICAgICAgICAgICBzaGFkb3dTbG90LFxuICAgICAgICAgICAgbGlnaHRDb21wb25lbnQuY29tcG9uZW50U0lELFxuICAgICAgICAgICAgZmFyUGxhbmUgPz8gMTAwMCxcbiAgICAgICAgICAgIGNvbXBvbmVudFxuICAgICAgICAgICk7XG4gICAgICAgICAgbWF0ZXJpYWwgPSBraW5kID09PSAncGFyYWJvbG9pZEZyb250JyA/IHBhaXI/LmZyb250IDogcGFpcj8uYmFjaztcbiAgICAgICAgfVxuICAgICAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIHBhc3Nlcy5wdXNoKHRoaXMuX19jcmVhdGVSYXltYXJjaGluZ1NoYWRvd1Bhc3MobWF0ZXJpYWwsIHBhcmFtcykpO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHBhc3NlcztcbiAgICB9XG5cbiAgICBsZXQgbWF0ZXJpYWw6IE1hdGVyaWFsIHwgdW5kZWZpbmVkO1xuICAgIGlmIChraW5kID09PSAncmVndWxhcicpIHtcbiAgICAgIG1hdGVyaWFsID0gdGhpcy5fX3JheW1hcmNoaW5nU2hhZG93UmVndWxhck1hdGVyaWFsO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBwYWlyID0gdGhpcy5fX2dldFJheW1hcmNoaW5nU2hhZG93UG9pbnRNYXRlcmlhbHMoc2hhZG93U2xvdCwgbGlnaHRDb21wb25lbnQuY29tcG9uZW50U0lELCBmYXJQbGFuZSA/PyAxMDAwKTtcbiAgICAgIG1hdGVyaWFsID0ga2luZCA9PT0gJ3BhcmFib2xvaWRGcm9udCcgPyBwYWlyPy5mcm9udCA6IHBhaXI/LmJhY2s7XG4gICAgfVxuICAgIGlmIChtYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gW107XG4gICAgfVxuICAgIHJldHVybiBbdGhpcy5fX2NyZWF0ZVJheW1hcmNoaW5nU2hhZG93UGFzcyhtYXRlcmlhbCwgcGFyYW1zKV07XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBvbmUgYnVmZmVyLWxlc3MgU0RGIHNoYWRvdyBjYXN0ZXIgcGFzcyB3aXRoIHRoZSBnaXZlbiBtYXRlcmlhbC5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIGNvbXBvbmVudCdzIChvciBtZXJnZWQpIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWxcbiAgICogQHBhcmFtIHBhcmFtcyAtIFRoZSBzaGFkb3cgbWFwIHZhcmlhbnQgcmVxdWVzdFxuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZVJheW1hcmNoaW5nU2hhZG93UGFzcyhcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgeyBsaWdodEVudGl0eSwgZnJhbWVidWZmZXIsIGtpbmQgfTogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUGFyYW1zXG4gICk6IFJlbmRlclBhc3Mge1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICAvLyBTaGFkb3cgcGFzc2VzIGFyZSBub3QgWFIgbWFpbiBwYXNzZXM6IHRoZXkgdXNlIHRoZSBsaWdodCBjYW1lcmEgYW5kIHJ1biBvbmNlLlxuICAgIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZyA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3Muc2V0QnVmZmVyTGVzc0Z1bGxTY3JlZW5SZW5kZXJpbmcobWF0ZXJpYWwpO1xuICAgIHJlbmRlclBhc3Muc2V0RnJhbWVidWZmZXIoZnJhbWVidWZmZXIpO1xuICAgIC8vIFRoZSBtZXNoIGNhc3RlciBwYXNzIG9mIHRoZSBzYW1lIGxpZ2h0IGhhcyBhbHJlYWR5IGNsZWFyZWQgdGhlIG1vbWVudCBtYXAgYW5kXG4gICAgLy8gd3JpdHRlbiBpdHMgZGVwdGgsIHNvIHRoaXMgcGFzcyBrZWVwcyBib3RoIGFuZCBvbmx5IHdyaXRlcyB3aGVyZSB0aGUgU0RGIGlzIG5lYXJlci5cbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCA9IHRydWU7XG4gICAgcmVuZGVyUGFzcy5kZXB0aFdyaXRlTWFzayA9IHRydWU7XG4gICAgaWYgKGtpbmQgPT09ICdyZWd1bGFyJykge1xuICAgICAgLy8gVGhlIHNoYWRvdyBjYW1lcmEgbXVzdCBkcml2ZSBnZXRfdmlld01hdHJpeCAvIGdldF9wcm9qZWN0aW9uTWF0cml4IGluIHRoZSBzaGFkZXIuXG4gICAgICByZW5kZXJQYXNzLmNhbWVyYUNvbXBvbmVudCA9IChsaWdodEVudGl0eSBhcyB1bmtub3duIGFzIHsgZ2V0Q2FtZXJhKCk6IENhbWVyYUNvbXBvbmVudCB9KS5nZXRDYW1lcmEoKTtcbiAgICB9XG4gICAgcmVuZGVyUGFzcy50cnlUb1NldFVuaXF1ZU5hbWUoYFJheW1hcmNoaW5nU2hhZG93XyR7a2luZH1gLCB0cnVlKTtcbiAgICByZXR1cm4gcmVuZGVyUGFzcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDb3BpZXMgdGhlIGdyYXBoIHBhcmFtZXRlcnMgKHVuaWZvcm0gdmFsdWVzLCB0ZXh0dXJlcykgYW5kIHRoZSBjdXJyZW50IHRyYW5zZm9ybXNcbiAgICogZnJvbSB0aGUgdmlzaWJsZSByYXltYXJjaGluZyBtYXRlcmlhbHMgdG8gdGhlIFNERiBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscy5cbiAgICpcbiAgICogV2l0aCBwZXItY29tcG9uZW50IHZpc2libGUgbWF0ZXJpYWxzLCBlYWNoIGNvbXBvbmVudCdzIGNhc3RlciBtYXRlcmlhbHMgYXJlIGl0c1xuICAgKiBvd24gKHNhbWUgc2VtYW50aWMgbmFtZXMsIG5vIHBvc3RmaXhpbmcpOiB0aGVpciB1bmlmb3Jtcy90ZXh0dXJlcyBhcmUgY29waWVkIGZyb21cbiAgICogdGhhdCBjb21wb25lbnQncyB2aXNpYmxlIG1hdGVyaWFsIGFuZCB0aGUgY29tcG9uZW50J3Mgd29ybGQgbWF0cml4IGlzIHNldCBvbiB0aGVtLlxuICAgKiBPdGhlcndpc2UgdGhlIGxlZ2FjeSBtZXJnZWQgY2FzdGVycyBhcmUgZmVkIGZyb20gdGhlIG1lcmdlZCB2aXNpYmxlIG1hdGVyaWFsLlxuICAgKlxuICAgKiBUaGlzIHJ1bnMgb25jZSBwZXIgZnJhbWUgQkVGT1JFIEVuZ2luZS5wcm9jZXNzOiBXZWJHUFUgdXBsb2FkcyBtYXRlcmlhbCB2YWx1ZXMgaW4gdGhlXG4gICAqIHByZXJlbmRlciBzdGFnZSwgc28gdXBkYXRpbmcgdGhlbSBvbmx5IGluIGEgcmVuZGVyIHBhc3MgaG9vayB3b3VsZCBsZWF2ZSB0aGUgc2hhZG93XG4gICAqIHBhc3NlcyBvbmUgZnJhbWUgYmVoaW5kLiBzZXRQYXJhbWV0ZXIgLyBzZXRUZXh0dXJlUGFyYW1ldGVyIHJldHVybiBlYXJseSBmb3IgaWRlbnRpY2FsXG4gICAqIHZhbHVlcywgc28gdGhlIGNvcHkgaXMgY2hlYXAuXG4gICAqL1xuICBwcml2YXRlIF9fc3luY1JheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWxQYXJhbWV0ZXJzKCkge1xuICAgIGlmICh0aGlzLl9faXNSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01vZGUpIHtcbiAgICAgIHRoaXMuX19zeW5jUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNYXRlcmlhbFBhcmFtZXRlcnMoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19yYXltYXJjaGluZ1NoYWRvd0pzb24gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IG1hdGVyaWFsczogTWF0ZXJpYWxbXSA9IFtdO1xuICAgIGlmICh0aGlzLl9fcmF5bWFyY2hpbmdTaGFkb3dSZWd1bGFyTWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgbWF0ZXJpYWxzLnB1c2godGhpcy5fX3JheW1hcmNoaW5nU2hhZG93UmVndWxhck1hdGVyaWFsKTtcbiAgICB9XG4gICAgZm9yIChjb25zdCBwYWlyIG9mIHRoaXMuX19yYXltYXJjaGluZ1NoYWRvd1BvaW50U2xvdHMudmFsdWVzKCkpIHtcbiAgICAgIG1hdGVyaWFscy5wdXNoKHBhaXIuZnJvbnQsIHBhaXIuYmFjayk7XG4gICAgfVxuXG4gICAgY29uc3QgY29tcG9uZW50TWF0ZXJpYWxzID0gdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxzO1xuICAgIGNvbnN0IGxlZ2FjeU1hdGVyaWFsID0gdGhpcy5nZXRSYXltYXJjaGluZ01hdGVyaWFsKCk7XG4gICAgY29uc3QgZmlyc3RNYXRlcmlhbCA9XG4gICAgICBjb21wb25lbnRNYXRlcmlhbHMuc2l6ZSA+IDAgPyAoY29tcG9uZW50TWF0ZXJpYWxzLnZhbHVlcygpLm5leHQoKS52YWx1ZSBhcyBNYXRlcmlhbCkgOiBsZWdhY3lNYXRlcmlhbDtcbiAgICBjb25zdCBjb3B5U2hhcmVkUGFyYW1ldGVyID0gKG1hdGVyaWFsOiBNYXRlcmlhbCwgc2VtYW50aWM6IHN0cmluZywgaW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbykgPT4ge1xuICAgICAgaWYgKGZpcnN0TWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBpZiAoQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZVBhcmFtZXRlciA9IGZpcnN0TWF0ZXJpYWwuZ2V0VGV4dHVyZVBhcmFtZXRlcihzZW1hbnRpYyBhcyBuZXZlcik7XG4gICAgICAgIGlmICh0ZXh0dXJlUGFyYW1ldGVyICE9IG51bGwpIHtcbiAgICAgICAgICBtYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKHNlbWFudGljIGFzIG5ldmVyLCB0ZXh0dXJlUGFyYW1ldGVyWzFdLCB0ZXh0dXJlUGFyYW1ldGVyWzJdKTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc3QgdmFsdWUgPSBmaXJzdE1hdGVyaWFsLmdldFBhcmFtZXRlcihzZW1hbnRpYyBhcyBuZXZlcik7XG4gICAgICAgIGlmICh2YWx1ZSAhPSBudWxsKSB7XG4gICAgICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKHNlbWFudGljIGFzIG5ldmVyLCB2YWx1ZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9O1xuICAgIGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoXG4gICAgICBSYXltYXJjaGluZ0NvbXBvbmVudFxuICAgICkgYXMgUmF5bWFyY2hpbmdDb21wb25lbnRbXTtcblxuICAgIC8vIFRoZSBtZXJnZWQgY2FzdGVyIGdyYXBoIGNvbnRhaW5zIGV2ZXJ5IGNhc3RTaGFkb3cgY29tcG9uZW50LCBzbyBpdHMgbWFyY2ggaXNcbiAgICAvLyBjbGlwcGVkIHRvIHRoZSB1bmlvbiBvZiB0aGVpciB3b3JsZCBBQUJCcy5cbiAgICBsZXQgdW5pb25NaW5YID0gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbk1pblkgPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWluWiA9IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NYXhYID0gTnVtYmVyLk5FR0FUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbk1heFkgPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWF4WiA9IE51bWJlci5ORUdBVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25hYmxlID0gZmFsc2U7XG4gICAgZm9yIChjb25zdCByYXltYXJjaGluZ0NvbXBvbmVudCBvZiByYXltYXJjaGluZ0NvbXBvbmVudHMpIHtcbiAgICAgIGlmICghcmF5bWFyY2hpbmdDb21wb25lbnQuY2FzdFNoYWRvdykge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHVuaW9uYWJsZSA9IHRydWU7XG4gICAgICBjb25zdCBhYWJiID0gdGhpcy5fX2dldENhY2hlZFJheW1hcmNoaW5nQWFiYihyYXltYXJjaGluZ0NvbXBvbmVudCk7XG4gICAgICBpZiAoYWFiYiA9PSBudWxsKSB7XG4gICAgICAgIHVuaW9uYWJsZSA9IGZhbHNlO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICAgIHVuaW9uTWluWCA9IE1hdGgubWluKHVuaW9uTWluWCwgYWFiYi5taW4ueCk7XG4gICAgICB1bmlvbk1pblkgPSBNYXRoLm1pbih1bmlvbk1pblksIGFhYmIubWluLnkpO1xuICAgICAgdW5pb25NaW5aID0gTWF0aC5taW4odW5pb25NaW5aLCBhYWJiLm1pbi56KTtcbiAgICAgIHVuaW9uTWF4WCA9IE1hdGgubWF4KHVuaW9uTWF4WCwgYWFiYi5tYXgueCk7XG4gICAgICB1bmlvbk1heFkgPSBNYXRoLm1heCh1bmlvbk1heFksIGFhYmIubWF4LnkpO1xuICAgICAgdW5pb25NYXhaID0gTWF0aC5tYXgodW5pb25NYXhaLCBhYWJiLm1heC56KTtcbiAgICB9XG4gICAgY29uc3Qgc2hhZG93QWFiYk1pbiA9IHVuaW9uYWJsZVxuICAgICAgPyBWZWN0b3IzLmZyb21Db3B5Myh1bmlvbk1pblgsIHVuaW9uTWluWSwgdW5pb25NaW5aKVxuICAgICAgOiBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NSU47XG4gICAgY29uc3Qgc2hhZG93QWFiYk1heCA9IHVuaW9uYWJsZVxuICAgICAgPyBWZWN0b3IzLmZyb21Db3B5Myh1bmlvbk1heFgsIHVuaW9uTWF4WSwgdW5pb25NYXhaKVxuICAgICAgOiBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NQVg7XG5cbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIG1hdGVyaWFscykge1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdyYXltYXJjaEFhYmJNaW4nLCBzaGFkb3dBYWJiTWluKTtcbiAgICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcigncmF5bWFyY2hBYWJiTWF4Jywgc2hhZG93QWFiYk1heCk7XG4gICAgICBmb3IgKGNvbnN0IGluZm8gb2YgbWF0ZXJpYWwuZmllbGRzSW5mb0FycmF5KSB7XG4gICAgICAgIGNvbnN0IHNlbWFudGljID0gaW5mby5zZW1hbnRpYztcbiAgICAgICAgaWYgKFxuICAgICAgICAgIHNlbWFudGljLnN0YXJ0c1dpdGgoJ3dvcmxkTWF0cml4XycpIHx8XG4gICAgICAgICAgc2VtYW50aWMuc3RhcnRzV2l0aCgncmF5bWFyY2hPYmplY3RJZF8nKSB8fFxuICAgICAgICAgIHNlbWFudGljID09PSAncmF5bWFyY2hBYWJiTWluJyB8fFxuICAgICAgICAgIHNlbWFudGljID09PSAncmF5bWFyY2hBYWJiTWF4JyB8fFxuICAgICAgICAgIHNlbWFudGljID09PSAnbGlnaHRJbmRleCcgfHxcbiAgICAgICAgICBzZW1hbnRpYyA9PT0gJ3NoYWRvd0ZhclBsYW5lJ1xuICAgICAgICApIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICAvLyBQZXItY29tcG9uZW50IHVuaWZvcm0gbmFtZXMgYXJlIGBuYW1lXzxjb21wb25lbnRTSUQ+YCBpbiB0aGUgbWVyZ2VkIHNoYWRvd1xuICAgICAgICAvLyBncmFwaC4gUmVhZCB0aGUgdmFsdWUgZnJvbSB0aGF0IGNvbXBvbmVudCdzIG93biBtYXRlcmlhbC5cbiAgICAgICAgY29uc3Qgc3VmZml4ZWQgPSAvXiguKilfKFxcZCspJC8uZXhlYyhzZW1hbnRpYyk7XG4gICAgICAgIGNvbnN0IGNvbXBvbmVudE1hdGVyaWFsID0gc3VmZml4ZWQgIT0gbnVsbCA/IGNvbXBvbmVudE1hdGVyaWFscy5nZXQoTnVtYmVyKHN1ZmZpeGVkWzJdKSkgOiB1bmRlZmluZWQ7XG4gICAgICAgIGlmIChjb21wb25lbnRNYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICAgICAgY29uc3QgYmFzZVNlbWFudGljID0gc3VmZml4ZWQhWzFdO1xuICAgICAgICAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgICAgICAgY29uc3QgdGV4dHVyZVBhcmFtZXRlciA9IGNvbXBvbmVudE1hdGVyaWFsLmdldFRleHR1cmVQYXJhbWV0ZXIoYmFzZVNlbWFudGljIGFzIG5ldmVyKTtcbiAgICAgICAgICAgIGlmICh0ZXh0dXJlUGFyYW1ldGVyICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgbWF0ZXJpYWwuc2V0VGV4dHVyZVBhcmFtZXRlcihzZW1hbnRpYywgdGV4dHVyZVBhcmFtZXRlclsxXSwgdGV4dHVyZVBhcmFtZXRlclsyXSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gY29tcG9uZW50TWF0ZXJpYWwuZ2V0UGFyYW1ldGVyKGJhc2VTZW1hbnRpYyBhcyBuZXZlcik7XG4gICAgICAgICAgICBpZiAodmFsdWUgIT0gbnVsbCkge1xuICAgICAgICAgICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoc2VtYW50aWMsIHZhbHVlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgY29weVNoYXJlZFBhcmFtZXRlcihtYXRlcmlhbCwgc2VtYW50aWMsIGluZm8pO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIEN1cnJlbnQgdHJhbnNmb3Jtcy9vYmplY3QgaWRzICh0aGUgdmlzaWJsZSBtYXRlcmlhbCBpcyB1cGRhdGVkIGxhdGVyIGluIHRoZSBmcmFtZSkuXG4gICAgICBmb3IgKGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50IG9mIHJheW1hcmNoaW5nQ29tcG9uZW50cykge1xuICAgICAgICBpZiAoIXJheW1hcmNoaW5nQ29tcG9uZW50LmNhc3RTaGFkb3cpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBzY2VuZUdyYXBoID0gcmF5bWFyY2hpbmdDb21wb25lbnQuZW50aXR5LnRyeVRvR2V0U2NlbmVHcmFwaCgpO1xuICAgICAgICBpZiAoc2NlbmVHcmFwaCAhPSBudWxsKSB7XG4gICAgICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKGB3b3JsZE1hdHJpeF8ke3JheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRH1gLCBzY2VuZUdyYXBoLm1hdHJpeElubmVyKTtcbiAgICAgICAgfVxuICAgICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoXG4gICAgICAgICAgYHJheW1hcmNoT2JqZWN0SWRfJHtyYXltYXJjaGluZ0NvbXBvbmVudC5jb21wb25lbnRTSUR9YCxcbiAgICAgICAgICBTY2FsYXIuZnJvbUNvcHlOdW1iZXIocmF5bWFyY2hpbmdDb21wb25lbnQuY29tcG9uZW50U0lEKVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBQZXItY29tcG9uZW50IHZhcmlhbnQgb2YgdGhlIHNoYWRvdyBjYXN0ZXIgcGFyYW1ldGVyIHN5bmM6IGNvcGllcyBlYWNoIGNvbXBvbmVudCdzXG4gICAqIHZpc2libGUgdW5pZm9ybXMvdGV4dHVyZXMgdG8gaXRzIG93biBjYXN0ZXIgbWF0ZXJpYWxzICh0aGVpciBuYW1lcyBtYXRjaCkgYW5kIHNldHNcbiAgICogdGhlIGNvbXBvbmVudCdzIHdvcmxkIG1hdHJpeCBhbmQgd29ybGQgQUFCQiwgd2hpY2ggdGhlIHNoYWRvdyBzaGFkZXIgdXNlcyBmb3IgdGhlXG4gICAqIGRpc3RhbmNlIHNjYWxlIGFuZCB0aGUgcmF5IGludGVydmFsLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3N5bmNSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01hdGVyaWFsUGFyYW1ldGVycygpIHtcbiAgICBmb3IgKGNvbnN0IGNvbXBvbmVudCBvZiB0aGlzLl9fZ2V0U29ydGVkUmF5bWFyY2hpbmdDb21wb25lbnRzKCkpIHtcbiAgICAgIGNvbnN0IGNvbXBvbmVudFNJRCA9IGNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgICBpZiAoIWNvbXBvbmVudC5jYXN0U2hhZG93KSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgdmlzaWJsZU1hdGVyaWFsID0gdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxzLmdldChjb21wb25lbnRTSUQpO1xuICAgICAgaWYgKHZpc2libGVNYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3Qgc2hhZG93TWF0ZXJpYWxzOiBNYXRlcmlhbFtdID0gW107XG4gICAgICBjb25zdCByZWd1bGFyID0gdGhpcy5fX3JheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5nZXQoY29tcG9uZW50U0lEKTtcbiAgICAgIGlmIChyZWd1bGFyICE9IG51bGwpIHtcbiAgICAgICAgc2hhZG93TWF0ZXJpYWxzLnB1c2gocmVndWxhcik7XG4gICAgICB9XG4gICAgICBmb3IgKGNvbnN0IHNsb3RQYWlycyBvZiB0aGlzLl9fcmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLnZhbHVlcygpKSB7XG4gICAgICAgIGNvbnN0IHBhaXIgPSBzbG90UGFpcnMuZ2V0KGNvbXBvbmVudFNJRCk7XG4gICAgICAgIGlmIChwYWlyICE9IG51bGwpIHtcbiAgICAgICAgICBzaGFkb3dNYXRlcmlhbHMucHVzaChwYWlyLmZyb250LCBwYWlyLmJhY2spO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoc2hhZG93TWF0ZXJpYWxzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IGNvbXBvbmVudC5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk7XG4gICAgICBjb25zdCB3b3JsZE1hdHJpeCA9IHNjZW5lR3JhcGg/Lm1hdHJpeElubmVyO1xuICAgICAgY29uc3QgYWFiYiA9IHRoaXMuX19nZXRDYWNoZWRSYXltYXJjaGluZ0FhYmIoY29tcG9uZW50KTtcbiAgICAgIGNvbnN0IGFhYmJNaW4gPSBhYWJiPy5taW4gPz8gUkFZTUFSQ0hJTkdfVU5CT1VOREVEX0FBQkJfTUlOO1xuICAgICAgY29uc3QgYWFiYk1heCA9IGFhYmI/Lm1heCA/PyBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NQVg7XG4gICAgICBmb3IgKGNvbnN0IHNoYWRvd01hdGVyaWFsIG9mIHNoYWRvd01hdGVyaWFscykge1xuICAgICAgICBpZiAod29ybGRNYXRyaXggIT0gbnVsbCkge1xuICAgICAgICAgIHNoYWRvd01hdGVyaWFsLnNldFBhcmFtZXRlcihSQVlNQVJDSElOR19DT01QT05FTlRfV09STERfTUFUUklYX1NFTUFOVElDLCB3b3JsZE1hdHJpeCk7XG4gICAgICAgIH1cbiAgICAgICAgc2hhZG93TWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdyYXltYXJjaEFhYmJNaW4nLCBhYWJiTWluKTtcbiAgICAgICAgc2hhZG93TWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdyYXltYXJjaEFhYmJNYXgnLCBhYWJiTWF4KTtcbiAgICAgICAgZm9yIChjb25zdCBpbmZvIG9mIHNoYWRvd01hdGVyaWFsLmZpZWxkc0luZm9BcnJheSkge1xuICAgICAgICAgIGNvbnN0IHNlbWFudGljID0gaW5mby5zZW1hbnRpYztcbiAgICAgICAgICBpZiAoXG4gICAgICAgICAgICBzZW1hbnRpYyA9PT0gUkFZTUFSQ0hJTkdfQ09NUE9ORU5UX1dPUkxEX01BVFJJWF9TRU1BTlRJQyB8fFxuICAgICAgICAgICAgc2VtYW50aWMgPT09ICdyYXltYXJjaEFhYmJNaW4nIHx8XG4gICAgICAgICAgICBzZW1hbnRpYyA9PT0gJ3JheW1hcmNoQWFiYk1heCcgfHxcbiAgICAgICAgICAgIHNlbWFudGljID09PSAnbGlnaHRJbmRleCcgfHxcbiAgICAgICAgICAgIHNlbWFudGljID09PSAnc2hhZG93RmFyUGxhbmUnXG4gICAgICAgICAgKSB7XG4gICAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgICB9XG4gICAgICAgICAgaWYgKENvbXBvc2l0aW9uVHlwZS5pc1RleHR1cmUoaW5mby5jb21wb3NpdGlvblR5cGUpKSB7XG4gICAgICAgICAgICBjb25zdCB0ZXh0dXJlUGFyYW1ldGVyID0gdmlzaWJsZU1hdGVyaWFsLmdldFRleHR1cmVQYXJhbWV0ZXIoc2VtYW50aWMpO1xuICAgICAgICAgICAgaWYgKHRleHR1cmVQYXJhbWV0ZXIgIT0gbnVsbCkge1xuICAgICAgICAgICAgICBzaGFkb3dNYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKHNlbWFudGljLCB0ZXh0dXJlUGFyYW1ldGVyWzFdLCB0ZXh0dXJlUGFyYW1ldGVyWzJdKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgY29uc3QgdmFsdWUgPSB2aXNpYmxlTWF0ZXJpYWwuZ2V0UGFyYW1ldGVyKHNlbWFudGljKTtcbiAgICAgICAgICAgIGlmICh2YWx1ZSAhPSBudWxsKSB7XG4gICAgICAgICAgICAgIHNoYWRvd01hdGVyaWFsLnNldFBhcmFtZXRlcihzZW1hbnRpYywgdmFsdWUpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKiBNYXRlcmlhbHMgb3V0c2lkZSBtZXNoIHByaW1pdGl2ZXMgdGhhdCBzdGlsbCByZWNlaXZlIHNoYWRvd3MgKHRoZSByYXltYXJjaGluZyBtYXRlcmlhbHMpLiAqL1xuICBwcml2YXRlIF9fZ2V0QWRkaXRpb25hbFNoYWRvd01hdGVyaWFscygpOiBNYXRlcmlhbFtdIHtcbiAgICByZXR1cm4gdGhpcy5fX2dldEFsbFJheW1hcmNoaW5nTWF0ZXJpYWxzKCk7XG4gIH1cblxuICBwdWJsaWMgZ2V0UmF5bWFyY2hpbmdNYXRlcmlhbCgpOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yYXltYXJjaGluZ1JlbmRlclBhc3M/Lm1hdGVyaWFsO1xuICB9XG5cbiAgLyoqXG4gICAqIEFwcGxpZXMgdGhlIHBpcGVsaW5lJ3MgSUJMIGVudmlyb25tZW50IHRvIGV2ZXJ5IHJheW1hcmNoaW5nIFBCUiBtYXRlcmlhbC5cbiAgICpcbiAgICogVGhlIHJheW1hcmNoaW5nIGRyYXcgaXMgYnVmZmVyLWxlc3MgYW5kIGhhcyBubyBtZXNoIHJlbmRlcmVyIGNvbXBvbmVudCwgc29cbiAgICogdGhlIElCTCBwYXJhbWV0ZXJzIHRoYXQgbWF0ZXJpYWwgY29udGVudHMgbm9ybWFsbHkgcmVhZCBmcm9tIHRoZSBtZXNoXG4gICAqIHJlbmRlcmVyIGFyZSBzZXQgb24gdGhlIG1hdGVyaWFsIGhlcmUgaW5zdGVhZC5cbiAgICovXG4gIHByaXZhdGUgX19hcHBseUlibFRvUmF5bWFyY2hpbmdNYXRlcmlhbCgpIHtcbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIHRoaXMuX19nZXRBbGxSYXltYXJjaGluZ01hdGVyaWFscygpKSB7XG4gICAgICB0aGlzLl9fYXBwbHlJYmxUb01hdGVyaWFsKG1hdGVyaWFsKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXBwbGllcyB0aGUgcGlwZWxpbmUncyBJQkwgZW52aXJvbm1lbnQgdG8gb25lIHJheW1hcmNoaW5nIG1hdGVyaWFsLlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWxcbiAgICovXG4gIHByaXZhdGUgX19hcHBseUlibFRvTWF0ZXJpYWwobWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgY29uc3QgZGlmZnVzZUVudlZhbHVlID0gbWF0ZXJpYWwuZ2V0VGV4dHVyZVBhcmFtZXRlcihTaGFkZXJTZW1hbnRpY3MuRGlmZnVzZUVudlRleHR1cmUuc3RyKTtcbiAgICBjb25zdCBzcGVjdWxhckVudlZhbHVlID0gbWF0ZXJpYWwuZ2V0VGV4dHVyZVBhcmFtZXRlcihTaGFkZXJTZW1hbnRpY3MuU3BlY3VsYXJFbnZUZXh0dXJlLnN0cik7XG4gICAgaWYgKGRpZmZ1c2VFbnZWYWx1ZSA9PSBudWxsIHx8IHNwZWN1bGFyRW52VmFsdWUgPT0gbnVsbCkge1xuICAgICAgLy8gVGhlIHJheW1hcmNoaW5nIG1hdGVyaWFsIGlzIG5vdCB1c2luZyBQQlIgc2hhZGluZy5cbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgLy8gUHJlc2VudCBvbmx5IHdoZW4gdGhlIHNoYWRpbmcgZ3JhcGggdXNlcyBzaGVlbi5cbiAgICBjb25zdCBzaGVlbkVudlZhbHVlID0gbWF0ZXJpYWwuZ2V0VGV4dHVyZVBhcmFtZXRlcihTaGFkZXJTZW1hbnRpY3MuU2hlZW5FbnZUZXh0dXJlLnN0cik7XG4gICAgY29uc3QgZGlmZnVzZSA9IHRoaXMuX19kaWZmdXNlQ3ViZVRleHR1cmU7XG4gICAgY29uc3Qgc3BlY3VsYXIgPSB0aGlzLl9fc3BlY3VsYXJDdWJlVGV4dHVyZTtcbiAgICBpZiAoZGlmZnVzZSA9PSBudWxsIHx8IHNwZWN1bGFyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBUaGUgdGV4dHVyZXMgbWF5IGJlY29tZSByZWFkeSBhZnRlciB0aGlzIGlzIGNhbGxlZCwgc28gcmUtYXBwbHkgd2hlbiBhbnl0aGluZyBjaGFuZ2VkLlxuICAgIGNvbnN0IHN0YXRlID0gYCR7ZGlmZnVzZS5vYmplY3RVSUR9OiR7ZGlmZnVzZS5pc1RleHR1cmVSZWFkeX06JHtzcGVjdWxhci5vYmplY3RVSUR9OiR7XG4gICAgICBzcGVjdWxhci5pc1RleHR1cmVSZWFkeVxuICAgIH06JHt0aGlzLl9fc2hlZW5DdWJlVGV4dHVyZT8ub2JqZWN0VUlEID8/IC0xfToke3RoaXMuX19zaGVlbkN1YmVUZXh0dXJlPy5pc1RleHR1cmVSZWFkeSA/PyBmYWxzZX06JHtcbiAgICAgIHRoaXMuX19pYmxSb3RhdGlvblxuICAgIH06JHt0aGlzLl9fZGlmZnVzZUlibENvbnRyaWJ1dGlvbn06JHt0aGlzLl9fc3BlY3VsYXJJYmxDb250cmlidXRpb259OiR7c3BlY3VsYXIuaWJsTWlwTGV2ZWxTa2lwfWA7XG4gICAgaWYgKHN0YXRlID09PSB0aGlzLl9fcmF5bWFyY2hpbmdJYmxTdGF0ZXMuZ2V0KG1hdGVyaWFsLm9iamVjdFVJRCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nSWJsU3RhdGVzLnNldChtYXRlcmlhbC5vYmplY3RVSUQsIHN0YXRlKTtcblxuICAgIC8vIFJldXNlIHRoZSBzaGFyZWQgY3ViZSBzYW1wbGVyIGNyZWF0ZWQgZm9yIHRoZSBtYXRlcmlhbCdzIGVudiB0ZXh0dXJlIHNlbWFudGljcy5cbiAgICBjb25zdCBzYW1wbGVyID0gZGlmZnVzZUVudlZhbHVlWzJdIGFzIFNhbXBsZXI7XG4gICAgaWYgKGRpZmZ1c2UuaXNUZXh0dXJlUmVhZHkpIHtcbiAgICAgIG1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoU2hhZGVyU2VtYW50aWNzLkRpZmZ1c2VFbnZUZXh0dXJlLnN0ciwgZGlmZnVzZSwgc2FtcGxlcik7XG4gICAgfVxuICAgIGlmIChzcGVjdWxhci5pc1RleHR1cmVSZWFkeSkge1xuICAgICAgbWF0ZXJpYWwuc2V0VGV4dHVyZVBhcmFtZXRlcihTaGFkZXJTZW1hbnRpY3MuU3BlY3VsYXJFbnZUZXh0dXJlLnN0ciwgc3BlY3VsYXIsIHNhbXBsZXIpO1xuICAgICAgaWYgKHNoZWVuRW52VmFsdWUgIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBzaGVlbiA9IHRoaXMuX19zaGVlbkN1YmVUZXh0dXJlPy5pc1RleHR1cmVSZWFkeSA/IHRoaXMuX19zaGVlbkN1YmVUZXh0dXJlIDogc3BlY3VsYXI7XG4gICAgICAgIGNvbnN0IHNoZWVuU2FtcGxlciA9IChzaGVlbkVudlZhbHVlWzJdIGFzIFNhbXBsZXIgfCB1bmRlZmluZWQpID8/IHNhbXBsZXI7XG4gICAgICAgIG1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoU2hhZGVyU2VtYW50aWNzLlNoZWVuRW52VGV4dHVyZS5zdHIsIHNoZWVuLCBzaGVlblNhbXBsZXIpO1xuICAgICAgfVxuICAgIH1cbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoXG4gICAgICAnaWJsUGFyYW1ldGVyJyxcbiAgICAgIFZlY3RvcjQuZnJvbUNvcHk0KFxuICAgICAgICBzcGVjdWxhci5taXBtYXBMZXZlbE51bWJlcixcbiAgICAgICAgdGhpcy5fX2RpZmZ1c2VJYmxDb250cmlidXRpb24sXG4gICAgICAgIHRoaXMuX19zcGVjdWxhcklibENvbnRyaWJ1dGlvbixcbiAgICAgICAgdGhpcy5fX2libFJvdGF0aW9uXG4gICAgICApXG4gICAgKTtcbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ2libE1pcExldmVsU2tpcCcsIHNwZWN1bGFyLmlibE1pcExldmVsU2tpcCk7XG4gICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdoZHJpRm9ybWF0JywgVmVjdG9yMi5mcm9tQ29weTIoZGlmZnVzZS5oZHJpRm9ybWF0LmluZGV4LCBzcGVjdWxhci5oZHJpRm9ybWF0LmluZGV4KSk7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciBhIHJheW1hcmNoaW5nIG1hdGVyaWFsIHNoYWRlcyB3aXRoIHRyYW5zbWlzc2lvbiwgd2hpY2ggbWVhbnMgaXRcbiAgICogc2FtcGxlcyB0aGUgc2NlbmUgY29sb3IgYmVoaW5kIHRoZSBTREYuXG4gICAqXG4gICAqIE9ubHkgdGhlbiBkb2VzIHRoZSByYXltYXJjaGluZyBleHByZXNzaW9uIGhhdmUgdG8gcnVuIGFmdGVyIHRoZSBvcGFxdWVcbiAgICogZXhwcmVzc2lvbnMuIFdpdGhvdXQgdHJhbnNtaXNzaW9uIGl0IGtlZXBzIGl0cyBsZWdhY3kgcG9zaXRpb24gYmVmb3JlIHRoZW0sXG4gICAqIHNvIGJsZW5kZWQgbWVzaGVzIHRoYXQgYXJlIGRyYXduIGluIHRoZSBvcGFxdWUgZXhwcmVzc2lvbiAodGhlIHBpcGVsaW5lIG1heSBiZVxuICAgKiBjb25maWd1cmVkIHdpdGggaXNUcmFuc21pc3Npb246IGZhbHNlKSBrZWVwIGJsZW5kaW5nIG92ZXIgdGhlIFNERi5cbiAgICovXG4gIHByaXZhdGUgX19pc1JheW1hcmNoaW5nVHJhbnNtaXNzaW9uRW5hYmxlZCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2dldEFsbFJheW1hcmNoaW5nTWF0ZXJpYWxzKCkuc29tZShtYXRlcmlhbCA9PiBtYXRlcmlhbC5pc1NoYWRlckRlZmluZSgnUk5fVVNFX1RSQU5TTUlTU0lPTicpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyB0aGUgcmVzb2x2ZWQgc2NlbmUgY29sb3IgdG8gZXZlcnkgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgZm9yIHRyYW5zbWlzc2lvbi5cbiAgICpcbiAgICogVGhpcyBpcyB0aGUgc2FtZSByZWZlcmVuY2UgdGV4dHVyZSB0aGUgdHJhbnNtaXNzaW9uIG1hdGVyaWFscyBvZiB0aGUgdHJhbnNwYXJlbnRcbiAgICogcGFzcyBzYW1wbGUuIFRoZSByYXltYXJjaGluZyBleHByZXNzaW9uIGlzIHJlbmRlcmVkIGFmdGVyIHRoZSBvcGFxdWUgZXhwcmVzc2lvbnMsXG4gICAqIHNvIHRoZSB0ZXh0dXJlIGhvbGRzIHRoZSBjdXJyZW50IGZyYW1lLiBNYXRlcmlhbHMgd2l0aG91dCB0aGUgc2VtYW50aWMgaWdub3JlIHRoZVxuICAgKiBjYWxsLCBhbmQgYW4gaWRlbnRpY2FsIGJpbmRpbmcgaXMgYSBuby1vcCwgc28gdGhpcyBpcyBzYWZlIHRvIHJ1biBldmVyeSBmcmFtZS5cbiAgICovXG4gIHByaXZhdGUgX19hcHBseUJhY2tCdWZmZXJUZXh0dXJlVG9SYXltYXJjaGluZ01hdGVyaWFsKCkge1xuICAgIGlmICh0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgIC8vIFNpbXBsZSBtb2RlIGhhcyBubyBvZmZzY3JlZW4gcmVuZGVyIHRhcmdldHMsIHNvIG5vIGJhY2sgYnVmZmVyIGV4aXN0cy5cbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgYmFja0J1ZmZlclRleHR1cmUgPSB0aGlzLl9fZ2V0TWFpbkZyYW1lQnVmZmVyQmFja0J1ZmZlcigpPy5nZXRDb2xvckF0dGFjaGVkUmVuZGVyVGFyZ2V0VGV4dHVyZSgwKTtcbiAgICBjb25zdCBzYW1wbGVyID0gdGhpcy5fX3NhbXBsZXJGb3JCYWNrQnVmZmVyO1xuICAgIGlmIChiYWNrQnVmZmVyVGV4dHVyZSA9PSBudWxsIHx8IHNhbXBsZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIHRoaXMuX19nZXRBbGxSYXltYXJjaGluZ01hdGVyaWFscygpKSB7XG4gICAgICBtYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5CYWNrQnVmZmVyVGV4dHVyZS5zdHIsIGJhY2tCdWZmZXJUZXh0dXJlLCBzYW1wbGVyKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgbWV0aG9kIHRvIHNldCB1cCB0aGUgZnJhbWUgd2l0aCBhbGwgY29uZmlndXJlZCBleHByZXNzaW9ucy5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgaXMgY2FsbGVkIGF1dG9tYXRpY2FsbHkgZHVyaW5nIHRoZSByZW5kZXIgbG9vcCB0byBjb25maWd1cmVcbiAgICogdGhlIGZyYW1lIHdpdGggYWxsIG5lY2Vzc2FyeSBleHByZXNzaW9ucyBpbiB0aGUgY29ycmVjdCBvcmRlcjpcbiAgICogMS4gSW5pdGlhbCBleHByZXNzaW9uIChidWZmZXIgY2xlYXJpbmcpXG4gICAqIDIuIEJhY2tncm91bmQgZXhwcmVzc2lvbiAoc2NyZWVuLXNwYWNlIGVudmlyb25tZW50LCBubyBkZXB0aClcbiAgICogMy4gU2hhZG93IGV4cHJlc3Npb25zXG4gICAqIDQuIE1haW4gZXhwcmVzc2lvbnMgKG9wYXF1ZSByZW5kZXJpbmcpXG4gICAqIDUuIE1pcG1hcCBnZW5lcmF0aW9uXG4gICAqIDYuIE11bHRpLXZpZXcgYmxpdHRpbmdcbiAgICogNy4gUmF5bWFyY2hpbmcgZXhwcmVzc2lvbiBmb3IgdHJhbnNtaXNzaW9uIG1hdGVyaWFscyAoc2FtcGxlcyB0aGUgc2NlbmUgY29sb3I7XG4gICAqICAgIHdpdGhvdXQgdHJhbnNtaXNzaW9uIHRoZSByYXltYXJjaGluZyBleHByZXNzaW9uIGlzIGRyYXduIGJlZm9yZSBzdGVwIDQpXG4gICAqIDguIFRyYW5zcGFyZW50IGV4cHJlc3Npb25zXG4gICAqIDkuIEJsb29tIGVmZmVjdFxuICAgKiAxMC4gVG9uZSBtYXBwaW5nXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFVwRXhwcmVzc2lvbnNGb3JSZW5kZXJpbmcoKSB7XG4gICAgY29uc3QgZnJhbWUgPSB0aGlzLl9fZnJhbWU7XG4gICAgaWYgKGZyYW1lID09IG51bGwpIHtcbiAgICAgIGNvbnNvbGUubG9nKCdGcmFtZSBpcyBub3Qgc2V0LicpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBmcmFtZS5jbGVhckV4cHJlc3Npb25zKCk7XG4gICAgLy8gaW5pdGlhbCBleHByZXNzaW9uIGZvciBjbGVhcmluZyB0aGUgZnJhbWUgYnVmZmVyXG4gICAgZnJhbWUuYWRkRXhwcmVzc2lvbih0aGlzLl9faW5pdGlhbEV4cHJlc3Npb24hKTtcblxuICAgIC8vIFNjcmVlbi1zcGFjZSBiYWNrZ3JvdW5kOiBhIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3Mgd2l0aCBkZXB0aCB0ZXN0IGFuZCBkZXB0aFxuICAgIC8vIHdyaXRlIGRpc2FibGVkLiBEcmF3aW5nIGl0IGJlZm9yZSB0aGUgc2NlbmUgZ3VhcmFudGVlcyB0aGF0IGl0IG5ldmVyIG9jY2x1ZGVzXG4gICAgLy8gZ2VvbWV0cnkgb3IgdGhlIHJheW1hcmNoaW5nIFNERiwgd2hhdGV2ZXIgdGhlaXIgZGlzdGFuY2UgZnJvbSB0aGUgY2FtZXJhLlxuICAgIGlmICh0aGlzLl9fYmFja2dyb3VuZE1hdGVyaWFsICE9IG51bGwgJiYgdGhpcy5fX2JhY2tncm91bmRFeHByZXNzaW9uICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19iYWNrZ3JvdW5kUmVuZGVyUGFzcyEuaXNPdXRwdXRGb3JWciA9IHRoaXMuX19pc1NpbXBsZTtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX2JhY2tncm91bmRFeHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICAvLyBQZXItY29tcG9uZW50IG1hdGVyaWFscyByZW5kZXIgb25lIHBhc3MgcGVyIGNvbXBvbmVudCAoU0lEIG9yZGVyKTsgb3RoZXJ3aXNlIHRoZVxuICAgIC8vIGxlZ2FjeSBtZXJnZWQgbWF0ZXJpYWwgcmVuZGVycyBldmVyeXRoaW5nIGluIGEgc2luZ2xlIHBhc3MuXG4gICAgdGhpcy5fX3JheW1hcmNoaW5nRXhwcmVzc2lvbiA9IHRoaXMuX19idWlsZFJheW1hcmNoaW5nRXhwcmVzc2lvbigpO1xuXG4gICAgaWYgKCF0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgIC8vIGRlcHRoIG1hcCBnZW5lcmF0aW9uIGZvciBzaGFkb3cgbWFwcGluZy4gVGhpcyBydW5zIGJlZm9yZSB0aGUgcmF5bWFyY2hpbmdcbiAgICAgIC8vIHBhc3Mgc28gdGhhdCB0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgcmVhZHMgdGhlIHNoYWRvdyBtYXBzIG9mIHRoaXMgZnJhbWUuXG4gICAgICBmb3IgKGNvbnN0IGV4cCBvZiB0aGlzLl9fc2hhZG93RXhwcmVzc2lvbnMpIHtcbiAgICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbihleHApO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IHJheW1hcmNoaW5nVXNlc1RyYW5zbWlzc2lvbiA9IHRoaXMuX19pc1JheW1hcmNoaW5nVHJhbnNtaXNzaW9uRW5hYmxlZCgpO1xuICAgIGlmICghcmF5bWFyY2hpbmdVc2VzVHJhbnNtaXNzaW9uICYmIHRoaXMuX19yYXltYXJjaGluZ0V4cHJlc3Npb24gIT0gbnVsbCkge1xuICAgICAgLy8gTGVnYWN5IG9yZGVyOiB0aGUgU0RGIGlzIGRyYXduIGJlZm9yZSB0aGUgb3BhcXVlIGV4cHJlc3Npb25zIChpdHMgZGVwdGggd3JpdGVzXG4gICAgICAvLyBjdWxsIG9wYXF1ZSBtZXNoZXMgYmVoaW5kIGl0KSwgYW5kIGJsZW5kZWQgcHJpbWl0aXZlcyByZW5kZXJlZCBieSB0aG9zZVxuICAgICAgLy8gZXhwcmVzc2lvbnMgZHJhdyBvdmVyIHRoZSBTREYuXG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKHRoaXMuX19yYXltYXJjaGluZ0V4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIC8vIG1haW4gZXhwcmVzc2lvbnMgZm9yIG9wYXF1ZSByZW5kZXJpbmdcbiAgICBmb3IgKGNvbnN0IGV4cCBvZiB0aGlzLl9fZXhwcmVzc2lvbnMpIHtcbiAgICAgIGlmICh0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgICAgLy8gb3V0cHV0IFZSIGRpc3BsYXlcbiAgICAgICAgZXhwLnJlbmRlclBhc3Nlcy5mb3JFYWNoKHJlbmRlclBhc3MgPT4ge1xuICAgICAgICAgIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWciA9IHRydWU7XG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZXhwLnJlbmRlclBhc3Nlcy5mb3JFYWNoKHJlbmRlclBhc3MgPT4ge1xuICAgICAgICAgIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWciA9IGZhbHNlO1xuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24oZXhwKTtcbiAgICB9XG5cbiAgICAvLyBtaXBtYXAgZ2VuZXJhdGlvbiBmb3IgZ2xURiB0cmFuc21pc3Npb24gdmlzdWFsIGVmZmVjdFxuICAgIGlmICghdGhpcy5fX2lzU2ltcGxlICYmIHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uICE9IG51bGwgJiYgIU1pc2NVdGlsLmlzTW9iaWxlKCkpIHtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX2dlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIC8vIG11bHRpLXZpZXcgYmxpdHRpbmcgZm9yIFZSIHJlbmRlcmluZ1xuICAgIGlmICghdGhpcy5fX2lzU2ltcGxlICYmIHRoaXMuX19tdWx0aVZpZXdCbGl0QmFja0J1ZmZlckV4cHJlc3Npb24gIT0gbnVsbCkge1xuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbih0aGlzLl9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICAvLyBSYXltYXJjaGluZyB3aXRoIHRyYW5zbWlzc2lvbiBzYW1wbGVzIHRoZSBzY2VuZSBjb2xvciBiZWhpbmQgdGhlIFNERiwgc28gaXQgcnVuc1xuICAgIC8vIGFmdGVyIHRoZSBvcGFxdWUgZXhwcmVzc2lvbnMgKGFuZCBhZnRlciB0aGUgYmFjayBidWZmZXIgYW5kIGl0cyBtaXBtYXBzIGFyZVxuICAgIC8vIHJlYWR5KS4gSXQgc3RpbGwgcnVucyBiZWZvcmUgdGhlIHRyYW5zcGFyZW50IGV4cHJlc3Npb25zLCB3aG9zZSBtYXRlcmlhbHMgcmVmcmFjdFxuICAgIC8vIHRoZSBTREYsIGFuZCBpdHMgZGVwdGggd3JpdGVzIGN1bGwgb3BhcXVlIG1lc2hlcyBiZWhpbmQgdGhlIFNERiBhcyBiZWZvcmUuXG4gICAgaWYgKHJheW1hcmNoaW5nVXNlc1RyYW5zbWlzc2lvbiAmJiB0aGlzLl9fcmF5bWFyY2hpbmdFeHByZXNzaW9uICE9IG51bGwpIHtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX3JheW1hcmNoaW5nRXhwcmVzc2lvbik7XG4gICAgfVxuXG4gICAgLy8gdHJhbnNwYXJlbnQgZXhwcmVzc2lvbnMgZm9yIHRyYW5zcGFyZW50IHJlbmRlcmluZ1xuICAgIGZvciAoY29uc3QgZXhwIG9mIHRoaXMuX190cmFuc3BhcmVudE9ubHlFeHByZXNzaW9ucykge1xuICAgICAgaWYgKHRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgICAvLyBvdXRwdXQgVlIgZGlzcGxheVxuICAgICAgICBleHAucmVuZGVyUGFzc2VzLmZvckVhY2gocmVuZGVyUGFzcyA9PiB7XG4gICAgICAgICAgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyID0gdHJ1ZTtcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBleHAucmVuZGVyUGFzc2VzLmZvckVhY2gocmVuZGVyUGFzcyA9PiB7XG4gICAgICAgICAgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyID0gZmFsc2U7XG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbihleHApO1xuICAgIH1cblxuICAgIC8vIGdpem1vIGV4cHJlc3Npb24gZm9yIHJlbmRlcmluZyBnaXptb3NcbiAgICAvLyBJbiBub24tc2ltcGxlIG1vZGUsIGdpem1vcyBhcmUgcmVuZGVyZWQgdG8gdGhlIG9mZnNjcmVlbiBmcmFtZWJ1ZmZlciAoYmVmb3JlIHRvbmUgbWFwcGluZylcbiAgICAvLyB0byBoYXZlIHByb3BlciBkZXB0aCB0ZXN0aW5nLiBJbiBzaW1wbGUgbW9kZSwgZ2l6bW9zIGFyZSByZW5kZXJlZCB0byB0aGUgYmFjayBidWZmZXIuXG4gICAgaWYgKHRoaXMuX19naXptb0V4cHJlc3Npb24ucmVuZGVyUGFzc2VzLmxlbmd0aCA+IDApIHtcbiAgICAgIGlmICghdGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICAgIC8vIFNldCBmcmFtZWJ1ZmZlciBmb3IgZ2l6bW8gcmVuZGVyIHBhc3NlcyBzbyB0aGV5IHJlbmRlciB0byB0aGUgc2FtZSBGQk8gYXMgdGhlIG1haW4gc2NlbmVcbiAgICAgICAgLy8gVXNlIF9fZ2V0TWFpbkZyYW1lQnVmZmVyKCkgKE1TQUEgZnJhbWVidWZmZXIpIHRvIHNoYXJlIHRoZSBzYW1lIGRlcHRoIGJ1ZmZlciB3aXRoIHRoZSBtYWluIHNjZW5lLlxuICAgICAgICAvLyBOb3RlOiBfX2dldE1haW5GcmFtZUJ1ZmZlclJlc29sdmUoKSBkb2Vzbid0IHdvcmsgYmVjYXVzZSBkZXB0aCBpcyBub3QgcmVzb2x2ZWQgaW4gV2ViR1BVIE1TQUEgcmVzb2x2ZS5cbiAgICAgICAgY29uc3QgbWFpbkZyYW1lQnVmZmVyID0gdGhpcy5fX2dldE1haW5GcmFtZUJ1ZmZlcigpO1xuICAgICAgICBpZiAobWFpbkZyYW1lQnVmZmVyICE9IG51bGwpIHtcbiAgICAgICAgICBmb3IgKGNvbnN0IHJwIG9mIHRoaXMuX19naXptb0V4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgICAgICBycC5zZXRGcmFtZWJ1ZmZlcihtYWluRnJhbWVCdWZmZXIpO1xuICAgICAgICAgICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgIT0gbnVsbCkge1xuICAgICAgICAgICAgICBycC5zZXRSZXNvbHZlRnJhbWVidWZmZXIodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSEpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbih0aGlzLl9fZ2l6bW9FeHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICBjb25zdCBlbnRpdGllcyA9IHRoaXMuX19leHByZXNzaW9ucy5mbGF0TWFwKGV4cHJlc3Npb24gPT5cbiAgICAgIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzLmZsYXRNYXAocmVuZGVyUGFzcyA9PiByZW5kZXJQYXNzLmVudGl0aWVzKVxuICAgICkgYXMgSVNjZW5lR3JhcGhFbnRpdHlbXTtcbiAgICB0aGlzLl9fZW50aXRpZXNGb3JTaGFkb3cgPSBlbnRpdGllcztcblxuICAgIC8vIHRlbXBvcmFsIGFudGktYWxpYXNpbmc6IG1vdGlvbiB2ZWN0b3JzIGFuZCB0aGUgcmVzb2x2ZSB3aXRoIHRoZSBoaXN0b3J5XG4gICAgaWYgKHRoaXMuX190ZW1wb3JhbEFBICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX190ZW1wb3JhbEFBLnNldEVudGl0aWVzKGVudGl0aWVzKTtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX3RlbXBvcmFsQUEuZXhwcmVzc2lvbik7XG4gICAgfVxuXG4gICAgLy8gbXVsdGktdmlldyBibGl0dGluZyBmb3IgVlIgcmVuZGVyaW5nXG4gICAgaWYgKCF0aGlzLl9faXNTaW1wbGUgJiYgdGhpcy5fX211bHRpVmlld0JsaXRFeHByZXNzaW9uICE9IG51bGwpIHtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX211bHRpVmlld0JsaXRFeHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICAvLyBibG9vbSBlZmZlY3QgZm9yIHBvc3QtcHJvY2Vzc2luZ1xuICAgIGlmICghdGhpcy5fX2lzU2ltcGxlICYmIHRoaXMuX19pc0Jsb29tICYmIHRoaXMuX19ibG9vbUV4cHJlc3Npb24gIT0gbnVsbCkge1xuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbih0aGlzLl9fYmxvb21FeHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICAvLyB0b25lIG1hcHBpbmcgZm9yIEhEUiB0byBMRFIgY29udmVyc2lvblxuICAgIGlmICghdGhpcy5fX2lzU2ltcGxlICYmIHRoaXMuX190b25lTWFwcGluZ0V4cHJlc3Npb24gIT0gbnVsbCkge1xuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbih0aGlzLl9fdG9uZU1hcHBpbmdFeHByZXNzaW9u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QzVDO0FBRUEsVUFBTSxXQUFXLEtBQUtELEdBQWM7QUFBQSxNQUFRLGdCQUMxQyxXQUFXLGFBQWEsUUFBUSxnQkFBYyxXQUFXLFFBQVE7QUFBQSxJQUNuRTtBQUNBLFNBQUthLEtBQXNCO0FBRzNCLFFBQUksS0FBS2EsTUFBZ0IsTUFBTTtBQUM3QixXQUFLQSxHQUFhLFlBQVksUUFBUTtBQUN0QyxZQUFNLGNBQWMsS0FBS0EsR0FBYSxVQUFVO0FBQUEsSUFDbEQ7QUFHQSxRQUFJLENBQUMsS0FBSzlCLE1BQWMsS0FBS2lDLE1BQTZCLE1BQU07QUFDOUQsWUFBTSxjQUFjLEtBQUtBLEVBQXlCO0FBQUEsSUFDcEQ7QUFHQSxRQUFJLENBQUMsS0FBS2pDLE1BQWMsS0FBS0QsTUFBYSxLQUFLbUMsTUFBcUIsTUFBTTtBQUN4RSxZQUFNLGNBQWMsS0FBS0EsRUFBaUI7QUFBQSxJQUM1QztBQUdBLFFBQUksQ0FBQyxLQUFLbEMsTUFBYyxLQUFLbUMsTUFBMkIsTUFBTTtBQUM1RCxZQUFNLGNBQWMsS0FBS0EsRUFBdUI7QUFBQSxJQUNsRDtBQUFBLEVBQ0Y7QUFDRjsiLAogICJuYW1lcyI6IFsiX193aWR0aCIsICJfX2hlaWdodCIsICJfX2lzU2hhZG93IiwgIl9faXNCbG9vbSIsICJfX2lzU2ltcGxlIiwgIl9faXNUZW1wb3JhbEFBIiwgIl9fc2hhZG93TWFwU2l6ZSIsICJfX2xhc3RNdWx0aVZpZXdNb2RlIiwgIl9fZXhwcmVzc2lvbnMiLCAiX19naXptb0V4cHJlc3Npb24iLCAiX190cmFuc3BhcmVudE9ubHlFeHByZXNzaW9ucyIsICJfX2libFJvdGF0aW9uIiwgIl9fZGlmZnVzZUlibENvbnRyaWJ1dGlvbiIsICJfX3NwZWN1bGFySWJsQ29udHJpYnV0aW9uIiwgIl9fcmF5bWFyY2hpbmdJYmxTdGF0ZXMiLCAiX19yYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscyIsICJfX3JheW1hcmNoaW5nQ29tcG9uZW50UGFzc2VzIiwgIl9fcmF5bWFyY2hpbmdGaXJzdENvbXBvbmVudFBhc3NTSUQiLCAiX19yYXltYXJjaGluZ0FhYmJDYWNoZSIsICJfX3RvbmVNYXBwaW5nVHlwZSIsICJfX3NoYWRvd0V4cHJlc3Npb25zIiwgIl9fZW50aXRpZXNGb3JTaGFkb3ciLCAiX19yYXltYXJjaGluZ1NoYWRvd1BvaW50U2xvdHMiLCAiX19pc1JheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93TW9kZSIsICJfX3JheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscyIsICJfX3JheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UG9pbnRTbG90cyIsICJfX2VuZ2luZSIsICJfX2Jsb29tSGVscGVyIiwgIl9fZGVzdHJveVJlc291cmNlcyIsICJfX2ZyYW1lQnVmZmVyTXVsdGlWaWV3IiwgIl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0IiwgIl9fZnJhbWVCdWZmZXJNc2FhIiwgIl9fZnJhbWVCdWZmZXJSZXNvbHZlIiwgIl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlIiwgIl9fdGVtcG9yYWxBQSIsICJfX2ZyYW1lIiwgIl9fZ2VuZXJhdGVNaXBtYXBzRXhwcmVzc2lvbiIsICJfX211bHRpVmlld0JsaXRFeHByZXNzaW9uIiwgIl9fYmxvb21FeHByZXNzaW9uIiwgIl9fdG9uZU1hcHBpbmdFeHByZXNzaW9uIiwgIl9fYmFja2dyb3VuZEV4cHJlc3Npb24iLCAiX19iYWNrZ3JvdW5kUmVuZGVyUGFzcyIsICJfX3JheW1hcmNoaW5nRXhwcmVzc2lvbiIsICJfX3JheW1hcmNoaW5nU2hhZG93SnNvbiIsICJfX3JheW1hcmNoaW5nU2hhZG93UmVndWxhck1hdGVyaWFsIiwgIl9fc2FtcGxlckZvckJhY2tCdWZmZXIiLCAiX19jcmVhdGVSZW5kZXJUYXJnZXRzIiwgIl9fc2hhZG93U3lzdGVtIiwgIl9fc2V0dXBHZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uIiwgIl9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uIiwgIl9fc2V0dXBNdWx0aVZpZXdCbGl0QmFja0J1ZmZlckV4cHJlc3Npb24iLCAiX19zZXR1cE11bHRpVmlld0JsaXRFeHByZXNzaW9uIiwgIl9fZ2V0TWFpbkZyYW1lQnVmZmVyUmVzb2x2ZSIsICJfX2lzVGVtcG9yYWxBQUFjdGl2ZSIsICJfX3NldHVwVG9uZU1hcHBpbmdFeHByZXNzaW9uIiwgIl9faW5pdGlhbEV4cHJlc3Npb24iLCAiX19zZXR1cEluaXRpYWxFeHByZXNzaW9uIiwgIl9fc2V0dXBSYXltYXJjaGluZ0V4cHJlc3Npb24iLCAiX19yYXltYXJjaGluZ1JlbmRlclBhc3MiLCAiX19zZXR1cEJhY2tncm91bmRFeHByZXNzaW9uIiwgIl9fYmFja2dyb3VuZE1hdGVyaWFsIiwgIl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZyIsICJfX2lzTXVsdGlWaWV3TW9kZSIsICJfX3VwZGF0ZVJlbmRlclRhcmdldHNGb3JNdWx0aVZpZXdNb2RlQ2hhbmdlIiwgIl9fZ2V0TWFpbkZyYW1lQnVmZmVyQmFja0J1ZmZlciIsICJfX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXIiLCAiX19nZXRNYWluRnJhbWVCdWZmZXIiLCAiX19zZXRFeHByZXNzaW9uc0lubmVyIiwgIl9fc2V0VHJhbnNwYXJlbnRFeHByZXNzaW9uc0ZvclRyYW5zbWlzc2lvbiIsICJfX2dldEFkZGl0aW9uYWxTaGFkb3dNYXRlcmlhbHMiLCAiX19nZXRSYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlciIsICJfX2RyYXdGdW5jIiwgIl9fc3luY1JheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWxQYXJhbWV0ZXJzIiwgIl9fcHJlcGFyZVRlbXBvcmFsQUFGcmFtZSIsICJfX2RpZmZ1c2VDdWJlVGV4dHVyZSIsICJfX3NwZWN1bGFyQ3ViZVRleHR1cmUiLCAiX19zaGVlbkN1YmVUZXh0dXJlIiwgIl9fc2V0SWJsSW5uZXIiLCAiX19zZXRJYmxJbm5lckZvclRyYW5zcGFyZW50T25seSIsICJfX2FwcGx5SWJsVG9SYXltYXJjaGluZ01hdGVyaWFsIiwgIl9fdG9uZU1hcHBpbmdNYXRlcmlhbCIsICJfX3NldHVwRGVwdGhNb21lbnRGcmFtZWJ1ZmZlciIsICJfX2NvbmZpZ3VyZVJheW1hcmNoaW5nUGFzc1RhcmdldHMiLCAiX19wcmVwYXJlTGVnYWN5UmF5bWFyY2hpbmdQYXNzIiwgIl9fY29uZmlndXJlTWFpbkZyYW1lQnVmZmVyUGFzc1RhcmdldHMiLCAiX19hcHBseUJhY2tCdWZmZXJUZXh0dXJlVG9SYXltYXJjaGluZ01hdGVyaWFsIiwgIl9fZ2V0Q2FjaGVkUmF5bWFyY2hpbmdBYWJiIiwgIl9fZ2V0UmF5bWFyY2hpbmdDb21wb25lbnRQYXNzZXMiLCAiX19nZXRTb3J0ZWRSYXltYXJjaGluZ0NvbXBvbmVudHMiLCAiX19wcmVwYXJlUmF5bWFyY2hpbmdDb21wb25lbnRQYXNzIiwgIl9fY2FsY1JheW1hcmNoaW5nU2Npc3NvclJlY3QiLCAieCIsICJ5IiwgIl9fZ2V0QWxsUmF5bWFyY2hpbmdNYXRlcmlhbHMiLCAiX19idWlsZFJheW1hcmNoaW5nRXhwcmVzc2lvbiIsICJfX2NyZWF0ZVJheW1hcmNoaW5nU2hhZG93UGFzc2VzIiwgIl9fdXBkYXRlUmF5bWFyY2hpbmdTaGFkb3dQb2ludEZhclBsYW5lIiwgIl9fZ2V0UmF5bWFyY2hpbmdTaGFkb3dQb2ludE1hdGVyaWFscyIsICJfX3NldFJheW1hcmNoaW5nU2hhZG93UG9pbnRGYXJQbGFuZSIsICJfX2dldFJheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93UG9pbnRNYXRlcmlhbHMiLCAibWF0ZXJpYWwiLCAiX19jcmVhdGVSYXltYXJjaGluZ1NoYWRvd1Bhc3MiLCAiX19zeW5jUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNYXRlcmlhbFBhcmFtZXRlcnMiLCAiX19hcHBseUlibFRvTWF0ZXJpYWwiLCAiX19pc1JheW1hcmNoaW5nVHJhbnNtaXNzaW9uRW5hYmxlZCJdCn0K
