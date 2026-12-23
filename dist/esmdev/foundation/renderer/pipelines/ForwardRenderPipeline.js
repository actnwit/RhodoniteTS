// src/foundation/renderer/pipelines/ForwardRenderPipeline.ts
import { RnObject } from "../../core/RnObject.js";
import { ComponentType, PixelFormat, ToneMappingType } from "../../definitions/index.js";
import { TextureFormat } from "../../definitions/TextureFormat.js";
import { TextureParameter } from "../../definitions/TextureParameter.js";
import { Bloom } from "../../helpers/BloomHelper.js";
import { createToneMappingMaterial } from "../../helpers/materials/createToneMappingMaterial.js";
import { RenderableHelper } from "../../helpers/RenderableHelper.js";
import { RenderPassHelper } from "../../helpers/RenderPassHelper.js";
import { ShadowSystem } from "../../helpers/Shadow/ShadowSystem.js";
import { setParamByName } from "../../materials/schema/defineMaterialType.js";
import { Vector4 } from "../../math/Vector4.js";
import { MiscUtil } from "../../misc/index.js";
import { Is } from "../../misc/Is.js";
import { Logger } from "../../misc/Logger.js";
import { Err, Ok } from "../../misc/Result.js";
import { Sampler } from "../../textures/Sampler.js";
import { Environment } from "../Environment.js";
import { Expression } from "../Expression.js";
import { Frame } from "../Frame.js";
import { RenderPass } from "../RenderPass.js";
import { _getTemporalAACamera, TemporalAASystem } from "../TemporalAA/TemporalAASystem.js";
import { RaymarchingRenderer } from "./RaymarchingRenderer.js";
var ForwardRenderPipeline = class extends RnObject {
  constructor(engine) {
    super();
    this.em = 0;
    this.Zy = 0;
    this.yA = false;
    this._z = false;
    this.Wz = false;
    this.qA = false;
    this.zA = 1024;
    /**
     * The WebXR multiview mode the render targets were built for (`Config.multiViewForWebVR`).
     * The targets and the compiled shaders depend on it, so a change during a session rebuilds
     * them (see `__updateRenderTargetsForMultiViewModeChange`).
     */
    this.sA = false;
    /** main expressions */
    this.ki = [];
    this.lA = new Expression();
    this.uA = [];
    this.CA = ToneMappingType.GT_ToneMap;
    this.wA = [];
    this.DA = [];
    this.c = engine;
    this.sy = new Environment(engine);
    this.vA = new Bloom(engine);
    this.Xz = new RaymarchingRenderer(engine, {
      getRenderTargetSize: () => ({ width: this.em, height: this.Zy }),
      getShadowSystem: () => this.fA,
      configurePassTargets: (renderPass) => this.EA(renderPass),
      getEnvironment: () => this.sy,
      getBackBuffer: () => {
        var _a;
        if (this.Wz) {
          return void 0;
        }
        const texture = (_a = this.xA()) == null ? void 0 : _a.getColorAttachedRenderTargetTexture(0);
        const sampler = this.pA;
        return texture != null && sampler != null ? { texture, sampler } : void 0;
      },
      requestExpressionRebuild: () => {
        if (this.$z != null) {
          this.dA();
        }
      }
    });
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
  LA() {
    if (this.Yz != null) {
      this.Yz.destroy3DAPIResources();
      this.Yz = void 0;
    }
    if (this.cA != null) {
      this.cA.destroy3DAPIResources();
      this.cA = void 0;
    }
    if (this.bA != null) {
      this.bA.destroy3DAPIResources();
      this.bA = void 0;
    }
    if (this.aA != null) {
      this.aA.destroy3DAPIResources();
      this.aA = void 0;
    }
    if (this.Zz != null) {
      this.Zz.destroy3DAPIResources();
      this.Zz = void 0;
    }
    this.vA.destroy3DAPIResources();
    if (this.Vz != null) {
      this.Vz.destroy3DAPIResources();
      this.Vz = void 0;
    }
    this.$z = void 0;
    this.mA = void 0;
    this.nA = void 0;
    this.oA = void 0;
    this.iA = void 0;
    this.kA = void 0;
    this.hA = void 0;
    this.Xz.resetResources();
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
    this.em = canvasWidth;
    this.Zy = canvasHeight;
    this._z = isBloom;
    this.yA = isShadow;
    this.Wz = isSimple;
    this.qA = isTemporalAA;
    this.zA = shadowMapSize;
    if (this.$z != null) {
      return new Err({
        message: "Already setup",
        error: void 0
      });
    }
    const frame = new Frame();
    this.$z = frame;
    if (!this.Wz) {
      const samplerForBackBuffer = new Sampler(this.c, {
        wrapS: TextureParameter.Repeat,
        wrapT: TextureParameter.Repeat,
        minFilter: TextureParameter.LinearMipmapLinear,
        magFilter: TextureParameter.Linear
      });
      samplerForBackBuffer.create();
      this.pA = samplerForBackBuffer;
      this.MA(canvasWidth, canvasHeight);
      if (isShadow) {
        this.fA = new ShadowSystem(this.c, shadowMapSize);
      }
      if (this.Zz != null && !MiscUtil.isMobile()) {
        this.mA = this.NA(this.Zz);
      }
      if (this.Yz != null) {
        this.tA = this.OA(
          this.Yz
        );
        this.nA = this.PA(this.Yz);
      }
      const mainFrameBufferResolve = this.QA();
      let toneMappingTargetRenderTargetTexture = mainFrameBufferResolve.getColorAttachedRenderTargetTexture(0);
      if (this.FA()) {
        this.Vz = new TemporalAASystem(
          this.c,
          canvasWidth,
          canvasHeight,
          mainFrameBufferResolve.getColorAttachedRenderTargetTexture(0)
        );
        toneMappingTargetRenderTargetTexture = this.Vz.outputTexture;
      }
      if (isBloom) {
        const textureToBloom = toneMappingTargetRenderTargetTexture;
        const { bloomExpression, bloomedRenderTarget } = this.vA.createBloomExpression({
          textureToBloom,
          parameters: {}
        });
        this.oA = bloomExpression;
        toneMappingTargetRenderTargetTexture = bloomedRenderTarget;
      }
      const toneMappingExpression = this.RA(toneMappingTargetRenderTargetTexture);
      this.iA = toneMappingExpression;
    }
    this.rA = this.SA();
    if (this.ki.length > 0) {
      this.setExpressions(this.ki);
    }
    this.Xz.setupLegacyPass();
    this.kA = this.TA();
    if (this.eA != null) {
      this.hA.setBufferLessFullScreenRendering(this.eA);
    }
    this.dA();
    this.sA = this.GA();
    return new Ok();
  }
  /**
   * Whether WebXR is rendering with multiview (one multiview draw writes both eye layers).
   */
  GA() {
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
  HA() {
    const isMultiViewMode = this.GA();
    if (this.sA === isMultiViewMode) {
      return;
    }
    this.sA = isMultiViewMode;
    this.c.materialRepository._makeShaderInvalidateToAllMaterials();
    this.resize(this.em, this.Zy);
  }
  /**
   * Gets the main frame buffer used for back buffer operations.
   *
   * @returns The frame buffer for back buffer operations, or undefined if not available
   *
   * @internal
   */
  xA() {
    if (this.Yz != null) {
      return this.gA;
    }
    return this.Zz;
  }
  /**
   * Gets the main frame buffer used for resolve operations.
   *
   * @returns The frame buffer for resolve operations, or undefined if not available
   *
   * @internal
   */
  QA() {
    if (this.Yz != null) {
      return this.cA;
    }
    return this.aA;
  }
  /**
   * Gets the main frame buffer used for rendering operations.
   *
   * @returns The main frame buffer, or undefined if not available
   *
   * @internal
   */
  jA() {
    var _a;
    if (this.Yz != null) {
      return this.Yz;
    }
    return (_a = this.bA) != null ? _a : this.aA;
  }
  /**
   * Whether temporal anti-aliasing is used: requested in setup, not in the simple mode, and not in WebXR mode
   * (the eye cameras are not jittered, and stereo rendering keeps MSAA).
   */
  FA() {
    var _a;
    if (!this.qA || this.Wz) {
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
    this.UA(expressions, {
      isTransmission: options.isTransmission
    });
    if (options.isTransmission) {
      this.VA(expressionsTranslucent);
    }
    if (this.fA != null) {
      const entities = this.ki.flatMap(
        (expression) => expression.renderPasses.flatMap((renderPass) => renderPass.entities)
      );
      this.wA = this.fA.getExpressions(
        entities,
        this.IA(),
        this.Xz.getShadowPassProvider()
      );
    }
    this.dA();
  }
  setGizmoExpression(expression) {
    this.lA = expression;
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
    if (this.$z == null) {
      return new Err({
        message: "not initialized.",
        error: void 0
      });
    }
    this.BA = func;
    this.dA();
    this.c.startRenderLoop(() => {
      this.HA();
      const shadowSystem = this.fA;
      if (shadowSystem != null) {
        const entities = this.DA;
        const additionalMaterials = this.IA();
        if (shadowSystem.isLightChanged()) {
          this.wA = shadowSystem.getExpressions(
            entities,
            additionalMaterials,
            this.Xz.getShadowPassProvider()
          );
          this.dA();
        }
        shadowSystem.setDepthBiasPV(entities, additionalMaterials);
      }
      this.Xz.syncShadowMaterialParameters();
      this.JA();
      func(this.$z);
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
    this.HA();
    this.JA();
    this.BA(this.$z);
  }
  /**
   * Whether temporal anti-aliasing is enabled (requested in setup and supported by the current render targets).
   */
  get isTemporalAA() {
    return this.Vz != null;
  }
  /**
   * Discards the accumulated history of temporal anti-aliasing, so that the next frame does not blend with the
   * previous frames. Call it when the view changes discontinuously (e.g. a camera cut).
   */
  resetTemporalAAHistory() {
    var _a;
    (_a = this.Vz) == null ? void 0 : _a.resetHistory();
  }
  /**
   * The weight of the current frame in the temporal anti-aliasing blend for pixels that move by a pixel per frame
   * or more (0-1, default 0.1). Larger values react faster to changes and smooth less.
   */
  set temporalAACurrentFrameWeight(weight) {
    if (this.Vz != null) {
      this.Vz.currentFrameWeight = weight;
    }
  }
  get temporalAACurrentFrameWeight() {
    var _a, _b;
    return (_b = (_a = this.Vz) == null ? void 0 : _a.currentFrameWeight) != null ? _b : 0.1;
  }
  /**
   * The weight of the current frame in the temporal anti-aliasing blend for pixels that do not move (0-1, default
   * 0.04). Smaller values average more frames of the jitter sequence, which steadies the edges of still images;
   * slower pixels interpolate between this weight and {@link ForwardRenderPipeline.temporalAACurrentFrameWeight}.
   */
  set temporalAAStaticFrameWeight(weight) {
    if (this.Vz != null) {
      this.Vz.staticFrameWeight = weight;
    }
  }
  get temporalAAStaticFrameWeight() {
    var _a, _b;
    return (_b = (_a = this.Vz) == null ? void 0 : _a.staticFrameWeight) != null ? _b : 0.04;
  }
  /**
   * Sets the size of the variance clipping box of the temporal anti-aliasing history in standard deviations
   * (default 1). A large value effectively disables the clipping, which makes wrong motion vectors visible as
   * trails. For debugging.
   *
   * @internal
   */
  _setTemporalAAVarianceClipGamma(gamma) {
    if (this.Vz != null) {
      this.Vz.varianceClipGamma = gamma;
    }
  }
  /**
   * Jitters the camera and keeps the previous frame state for temporal anti-aliasing. Runs before Engine.process.
   */
  JA() {
    if (this.Vz == null) {
      return;
    }
    const renderPasses = this.ki.flatMap((expression) => expression.renderPasses);
    this.Vz.prepareFrame(_getTemporalAACamera(this.c, renderPasses));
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
    (_a = this.fA) == null ? void 0 : _a.setNeedsRefresh();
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
    if (this.$z == null) {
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
      let fallbackWidth = this.em;
      let fallbackHeight = this.Zy;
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
    this.LA();
    this.setup(width, height, {
      isShadow: this.yA,
      isBloom: this._z,
      shadowMapSize: this.zA,
      isSimple: this.Wz,
      isTemporalAA: this.qA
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
    this.sy.setCubeMaps(diffuse, specular, sheen);
    this.dA();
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
    return this.rA;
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
   * backgroundMaterial.params.colorEnvTexture = { texture: environmentCubeTexture, sampler };
   * pipeline.setBackgroundMaterial(backgroundMaterial);
   * ```
   */
  setBackgroundMaterial(material) {
    var _a;
    this.eA = material;
    (_a = this.hA) == null ? void 0 : _a.setBufferLessFullScreenRendering(material);
    if (this.$z != null) {
      this.dA();
    }
  }
  /**
   * Gets the material used to draw the screen-space background.
   *
   * @returns The background material, or undefined when no background is drawn
   */
  getBackgroundMaterial() {
    return this.eA;
  }
  /**
   * Stops drawing the screen-space background.
   *
   * The material itself is not destroyed; the caller keeps ownership of it.
   */
  removeBackgroundMaterial() {
    this.eA = void 0;
    if (this.$z != null) {
      this.dA();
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
    return this.iA;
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
    this.sy.diffuseContribution = value;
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
    this.sy.specularContribution = value;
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
    this.sy.rotation = radian;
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
  UA(expressions, options = {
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
        if (!this.Wz) {
          const mainFrameBuffer = this.jA();
          if (mainFrameBuffer != null) {
            rp.setFramebuffer(mainFrameBuffer);
            if (this.bA != null) {
              rp.setResolveFramebuffer(this.aA);
              rp.setResolveFramebuffer2(this.Zz);
            } else if (this.Yz == null) {
              rp.setResolveFramebuffer(void 0);
              rp.setResolveFramebuffer2(this.Zz);
            }
          }
        }
      }
    }
    this.ki = expressions;
    this.KA(expressions);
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
  VA(expressions) {
    for (const expression of expressions) {
      expression.tryToSetUniqueName("modelTransparentForTransmission", true);
      for (const rp of expression.renderPasses) {
        rp.setToRenderOpaquePrimitives(false);
        rp.setToRenderTranslucentPrimitives(true);
        rp.setToRenderBlendWithZWritePrimitives(false);
        rp.setToRenderBlendWithoutZWritePrimitives(false);
        rp.toClearDepthBuffer = false;
        rp.toClearColorBuffer = false;
        if (!this.Wz) {
          rp.setFramebuffer(this.jA());
          if (this.bA != null) {
            rp.setResolveFramebuffer(this.aA);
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
                  setParamByName(primitive.material, "backBufferTexture", {
                    texture: this.xA().getColorAttachedRenderTargetTexture(0),
                    sampler: this.pA
                  });
                }
              }
            }
          }
        }
      }
    }
    this.uA = expressions;
    this.KA(expressions);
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
    if (this.Wz) {
      return;
    }
    const backBufferTexture = (_a = this.xA()) == null ? void 0 : _a.getColorAttachedRenderTargetTexture(0);
    const sampler = this.pA;
    if (backBufferTexture == null || sampler == null) {
      return;
    }
    for (const expression of this.uA) {
      for (const rp of expression.renderPasses) {
        for (const entity of rp.entities) {
          const meshComponent = entity.tryToGetMesh();
          if (Is.exist(meshComponent)) {
            const mesh = meshComponent.mesh;
            if (Is.exist(mesh)) {
              for (let i = 0; i < mesh.getPrimitiveNumber(); i++) {
                const primitive = mesh.getPrimitiveAt(i);
                setParamByName(primitive.material, "backBufferTexture", {
                  texture: backBufferTexture,
                  sampler
                });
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
  SA() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Initial", true);
    const initialRenderPass = new RenderPass(this.c);
    initialRenderPass.clearColor = Vector4.fromCopyArray4([0, 0, 0, 0]);
    initialRenderPass.toClearColorBuffer = true;
    initialRenderPass.toClearDepthBuffer = true;
    initialRenderPass.isOutputForVr = true;
    initialRenderPass.tryToSetUniqueName("InitialRenderPass", true);
    expression.addRenderPasses([initialRenderPass]);
    if (!this.Wz) {
      const initialRenderPassForFrameBuffer = new RenderPass(this.c);
      initialRenderPassForFrameBuffer.clearColor = Vector4.fromCopyArray4([0, 0, 0, 0]);
      initialRenderPassForFrameBuffer.toClearColorBuffer = true;
      initialRenderPassForFrameBuffer.toClearDepthBuffer = true;
      initialRenderPassForFrameBuffer.setFramebuffer(this.jA());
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
  MA(canvasWidth, canvasHeight) {
    const webXRSystem = this.c._webXRSystemIfEnabled;
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    if (Is.exist(webXRSystem) && (webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && cgApiResourceRepository.isSupportMultiViewVRRendering(this.c)) {
      const framebufferMultiView = RenderableHelper.createFrameBufferTextureArrayForMultiView(this.c, {
        width: canvasWidth / 2,
        height: canvasHeight,
        arrayLength: 2,
        level: 0,
        internalFormat: this._z ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8,
        format: this._z ? PixelFormat.RGB : PixelFormat.RGBA,
        type: this._z ? ComponentType.Float : ComponentType.UnsignedByte
      });
      framebufferMultiView.tryToSetUniqueName("FramebufferTargetOfToneMappingMultiView", true);
      const framebufferMultiViewBlit = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this._z ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      framebufferMultiViewBlit.tryToSetUniqueName("FramebufferTargetOfToneMappingMultiViewBlit", true);
      const framebufferMultiViewBlitBackBuffer = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this._z ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      framebufferMultiViewBlitBackBuffer.tryToSetUniqueName(
        "FramebufferTargetOfToneMappingMultiViewBlitBackBuffer",
        true
      );
      this.Yz = framebufferMultiView;
      this.cA = framebufferMultiViewBlit;
      this.gA = framebufferMultiViewBlitBackBuffer;
      this.bA = void 0;
      this.aA = void 0;
      this.Zz = void 0;
    } else {
      console.log(`canvasWidth: ${canvasWidth}, canvasHeight: ${canvasHeight}`);
      let framebufferMsaa;
      if (!this.FA()) {
        framebufferMsaa = RenderableHelper.createFrameBufferMSAA(this.c, {
          width: canvasWidth,
          height: canvasHeight,
          colorBufferNum: 1,
          colorFormats: [this._z ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
          sampleCountMSAA: 4,
          depthBufferFormat: TextureFormat.Depth32F
        });
        framebufferMsaa.tryToSetUniqueName("FramebufferTargetOfToneMappingMsaa", true);
      }
      const framebufferResolve = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this._z ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: true,
        depthTextureFormat: TextureFormat.Depth32F
      });
      framebufferResolve.tryToSetUniqueName("FramebufferTargetOfToneMappingResolve", true);
      const framebufferResolveForReference = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this._z ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      framebufferResolveForReference.tryToSetUniqueName("FramebufferTargetOfToneMappingResolveForReference", true);
      this.Yz = void 0;
      this.cA = void 0;
      this.gA = void 0;
      this.bA = framebufferMsaa;
      this.aA = framebufferResolve;
      this.Zz = framebufferResolveForReference;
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
  NA(resolveFramebuffer2) {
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
  OA(multiViewFrameBuffer) {
    const expression = new Expression();
    expression.tryToSetUniqueName("MultiViewBlitBackBuffer", true);
    const renderPass = new RenderPass(this.c);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("MultiViewBlitBackBuffer", true);
    renderPass.toClearDepthBuffer = false;
    renderPass.setPostRenderFunction(() => {
      if (this.gA != null && !MiscUtil.isMobile()) {
        const texture = this.gA.colorAttachments[0];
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
  PA(multiViewFrameBuffer) {
    const expression = new Expression();
    expression.tryToSetUniqueName("MultiViewBlit", true);
    const renderPass = new RenderPass(this.c);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("MultiViewBlit", true);
    renderPass.toClearDepthBuffer = false;
    renderPass.setPostRenderFunction(() => {
      if (this.cA != null) {
        const texture = this.cA.colorAttachments[0];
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
  RA(toneMappingTargetRenderTargetTexture) {
    const expressionToneMappingEffect = new Expression();
    const materialToneMapping = createToneMappingMaterial(this.c);
    this.AA = materialToneMapping;
    this.setToneMappingType(this.CA);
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
  WA(shadowMapSize) {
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
   * Assigns the pipeline's environment to the render passes of the expressions that have no environment.
   * A render pass with its own environment keeps it.
   *
   * @internal
   */
  KA(expressions) {
    for (const expression of expressions) {
      for (const renderPass of expression.renderPasses) {
        if (renderPass.environment == null) {
          renderPass.environment = this.sy;
        }
      }
    }
  }
  /**
   * The image-based lighting environment of the pipeline: the IBL cube maps and settings set by
   * {@link setIBLTextures}, {@link setDiffuseIBLContribution}, {@link setSpecularIBLContribution} and
   * {@link setIBLRotation}. The render passes of the expressions without an environment of their own use it.
   */
  getEnvironment() {
    return this.sy;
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
    const toneMappingMaterial = this.AA;
    if (toneMappingMaterial == null) {
      return;
    }
    this.CA = type;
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
  /**
   * Creates the screen-space background expression.
   *
   * The background is drawn by a buffer-less full-screen pass before the shadow,
   * raymarching and opaque expressions, with depth test and depth write disabled.
   * It therefore has no depth: scene geometry and SDFs always composite over it,
   * regardless of their distance from the camera.
   */
  TA() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Background", true);
    const renderPass = new RenderPass(this.c);
    renderPass.tryToSetUniqueName("Background", true);
    renderPass.toClearColorBuffer = false;
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = false;
    renderPass.depthWriteMask = false;
    renderPass.isVrRendering = true;
    this.EA(renderPass);
    this.hA = renderPass;
    expression.addRenderPasses([renderPass]);
    return expression;
  }
  /**
   * Points a buffer-less full-screen pass at the pipeline's main render targets, including
   * the MSAA resolve targets the transmission pass and mipmap generation read.
   */
  EA(renderPass) {
    var _a;
    const mainFrameBuffer = this.jA();
    renderPass.setFramebuffer(mainFrameBuffer);
    if (mainFrameBuffer != null && this.bA != null) {
      renderPass.setResolveFramebuffer(this.aA);
      renderPass.setResolveFramebuffer2((_a = this.Zz) != null ? _a : void 0);
    } else {
      renderPass.setResolveFramebuffer(void 0);
      renderPass.setResolveFramebuffer2(mainFrameBuffer != null ? this.Zz : void 0);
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
    this.Xz.setComponentMaterial(component, material);
  }
  /**
   * Gets the raymarching material assigned to a component.
   * @param component - The component whose material is requested
   */
  getRaymarchingComponentMaterial(component) {
    return this.Xz.getComponentMaterial(component);
  }
  /**
   * Removes the raymarching material of a component so it stops rendering.
   * @param component - The component whose material is removed
   */
  removeRaymarchingComponentMaterial(component) {
    this.Xz.removeComponentMaterial(component);
  }
  /**
   * Legacy single-material API: renders all components with one merged material.
   *
   * Ignored while per-component materials are assigned ({@link setRaymarchingComponentMaterial}).
   *
   * @param material - The material built from `collectRrnJson`
   */
  setRaymarchingMaterial(material) {
    this.Xz.setLegacyMaterial(material);
  }
  getRaymarchingMaterial() {
    return this.Xz.getLegacyMaterial();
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
    this.Xz.refreshShadowMaterials();
  }
  /** The regular (spot / directional) SDF shadow caster material (for tests/debugging). */
  getRaymarchingShadowMaterial() {
    return this.Xz.getShadowMaterial();
  }
  /** The regular SDF shadow caster material of one component (for tests/debugging). */
  getRaymarchingComponentShadowMaterial(component) {
    return this.Xz.getComponentShadowMaterial(component);
  }
  /** Materials outside mesh primitives that still receive shadows (the raymarching materials). */
  IA() {
    return this.Xz.getAllMaterials();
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
  dA() {
    const frame = this.$z;
    if (frame == null) {
      console.log("Frame is not set.");
      return;
    }
    frame.clearExpressions();
    frame.addExpression(this.rA);
    if (this.eA != null && this.kA != null) {
      this.hA.isOutputForVr = this.Wz;
      frame.addExpression(this.kA);
    }
    const raymarchingExpression = this.Xz.buildExpression();
    if (!this.Wz) {
      for (const exp of this.wA) {
        frame.addExpression(exp);
      }
    }
    const raymarchingUsesTransmission = this.Xz.isTransmissionEnabled();
    if (!raymarchingUsesTransmission) {
      frame.addExpression(raymarchingExpression);
    }
    for (const exp of this.ki) {
      if (this.Wz) {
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
    if (!this.Wz && this.mA != null && !MiscUtil.isMobile()) {
      frame.addExpression(this.mA);
    }
    if (!this.Wz && this.tA != null) {
      frame.addExpression(this.tA);
    }
    if (raymarchingUsesTransmission) {
      frame.addExpression(raymarchingExpression);
    }
    for (const exp of this.uA) {
      if (this.Wz) {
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
    if (this.lA.renderPasses.length > 0) {
      if (!this.Wz) {
        const mainFrameBuffer = this.jA();
        if (mainFrameBuffer != null) {
          for (const rp of this.lA.renderPasses) {
            rp.setFramebuffer(mainFrameBuffer);
            if (this.bA != null) {
              rp.setResolveFramebuffer(this.aA);
            }
          }
        }
      }
      frame.addExpression(this.lA);
    }
    const entities = this.ki.flatMap(
      (expression) => expression.renderPasses.flatMap((renderPass) => renderPass.entities)
    );
    this.DA = entities;
    if (this.Vz != null) {
      this.Vz.setEntities(entities);
      frame.addExpression(this.Vz.expression);
    }
    if (!this.Wz && this.nA != null) {
      frame.addExpression(this.nA);
    }
    if (!this.Wz && this._z && this.oA != null) {
      frame.addExpression(this.oA);
    }
    if (!this.Wz && this.iA != null) {
      frame.addExpression(this.iA);
    }
  }
};
export {
  ForwardRenderPipeline
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvcGlwZWxpbmVzL0ZvcndhcmRSZW5kZXJQaXBlbGluZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBTaXplIH0gZnJvbSAnLi4vLi4vLi4vdHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBSYXltYXJjaGluZ0NvbXBvbmVudCB9IGZyb20gJy4uLy4uL2NvbXBvbmVudHMvUmF5bWFyY2hpbmcvUmF5bWFyY2hpbmdDb21wb25lbnQnO1xuaW1wb3J0IHsgUm5PYmplY3QgfSBmcm9tICcuLi8uLi9jb3JlL1JuT2JqZWN0JztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUsIFBpeGVsRm9ybWF0LCBUb25lTWFwcGluZ1R5cGUsIHR5cGUgVG9uZU1hcHBpbmdUeXBlRW51bSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zJztcbmltcG9ydCB7IFRleHR1cmVGb3JtYXQgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9UZXh0dXJlRm9ybWF0JztcbmltcG9ydCB7IFRleHR1cmVQYXJhbWV0ZXIgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9UZXh0dXJlUGFyYW1ldGVyJztcbmltcG9ydCB7IEJsb29tIH0gZnJvbSAnLi4vLi4vaGVscGVycy9CbG9vbUhlbHBlcic7XG5pbXBvcnQgdHlwZSB7IElTY2VuZUdyYXBoRW50aXR5IH0gZnJvbSAnLi4vLi4vaGVscGVycy9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgY3JlYXRlVG9uZU1hcHBpbmdNYXRlcmlhbCB9IGZyb20gJy4uLy4uL2hlbHBlcnMvbWF0ZXJpYWxzL2NyZWF0ZVRvbmVNYXBwaW5nTWF0ZXJpYWwnO1xuaW1wb3J0IHsgUmVuZGVyYWJsZUhlbHBlciB9IGZyb20gJy4uLy4uL2hlbHBlcnMvUmVuZGVyYWJsZUhlbHBlcic7XG5pbXBvcnQgeyBSZW5kZXJQYXNzSGVscGVyIH0gZnJvbSAnLi4vLi4vaGVscGVycy9SZW5kZXJQYXNzSGVscGVyJztcbmltcG9ydCB7IFNoYWRvd1N5c3RlbSB9IGZyb20gJy4uLy4uL2hlbHBlcnMvU2hhZG93L1NoYWRvd1N5c3RlbSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgc2V0UGFyYW1CeU5hbWUgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvc2NoZW1hL2RlZmluZU1hdGVyaWFsVHlwZSc7XG5pbXBvcnQgeyBWZWN0b3I0IH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3I0JztcbmltcG9ydCB7IE1pc2NVdGlsIH0gZnJvbSAnLi4vLi4vbWlzYyc7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uLy4uL21pc2MvSXMnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgRXJyLCBPayB9IGZyb20gJy4uLy4uL21pc2MvUmVzdWx0JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IEN1YmVUZXh0dXJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvQ3ViZVRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJUYXJnZXRUZXh0dXJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvUmVuZGVyVGFyZ2V0VGV4dHVyZSc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclRhcmdldFRleHR1cmUyREFycmF5IH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXknO1xuaW1wb3J0IHsgU2FtcGxlciB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHsgRW52aXJvbm1lbnQgfSBmcm9tICcuLi9FbnZpcm9ubWVudCc7XG5pbXBvcnQgeyBFeHByZXNzaW9uIH0gZnJvbSAnLi4vRXhwcmVzc2lvbic7XG5pbXBvcnQgeyBGcmFtZSB9IGZyb20gJy4uL0ZyYW1lJztcbmltcG9ydCB0eXBlIHsgRnJhbWVCdWZmZXIgfSBmcm9tICcuLi9GcmFtZUJ1ZmZlcic7XG5pbXBvcnQgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vUmVuZGVyUGFzcyc7XG5pbXBvcnQgeyBfZ2V0VGVtcG9yYWxBQUNhbWVyYSwgVGVtcG9yYWxBQVN5c3RlbSB9IGZyb20gJy4uL1RlbXBvcmFsQUEvVGVtcG9yYWxBQVN5c3RlbSc7XG5pbXBvcnQgeyBSYXltYXJjaGluZ1JlbmRlcmVyIH0gZnJvbSAnLi9SYXltYXJjaGluZ1JlbmRlcmVyJztcblxudHlwZSBEcmF3RnVuYyA9IChmcmFtZTogRnJhbWUpID0+IHZvaWQ7XG5cbi8qKlxuICogQSBmb3J3YXJkIHJlbmRlcmluZyBwaXBlbGluZSB0aGF0IHByb3ZpZGVzIGFkdmFuY2VkIHJlbmRlcmluZyBmZWF0dXJlcyBpbmNsdWRpbmcgc2hhZG93cywgYmxvb20sIHRvbmUgbWFwcGluZywgYW5kIElCTC5cbiAqXG4gKiBAcmVtYXJrc1xuICogRm9yd2FyZFJlbmRlclBpcGVsaW5lIGlzIGEgY29tcHJlaGVuc2l2ZSByZW5kZXJpbmcgc29sdXRpb24gdGhhdCBoYW5kbGVzIG11bHRpLXBhc3MgcmVuZGVyaW5nIHNldHVwc1xuICogd2l0aCBmZWF0dXJlcyBsaWtlIE1TQUEsIHNoYWRvdyBtYXBwaW5nLCBibG9vbSBlZmZlY3RzLCBhbmQgdG9uZSBtYXBwaW5nLiBJdCBzdXBwb3J0cyBib3RoIHJlZ3VsYXJcbiAqIHJlbmRlcmluZyBhbmQgV2ViWFIgbXVsdGktdmlldyByZW5kZXJpbmcgZm9yIFZSIGFwcGxpY2F0aW9ucy5cbiAqXG4gKiBUaGUgcGlwZWxpbmUgYXV0b21hdGljYWxseSBtYW5hZ2VzIGZyYW1lIGJ1ZmZlcnMsIHJlbmRlciB0YXJnZXRzLCBhbmQgZXhwcmVzc2lvbiBjaGFpbnMgdG8gcHJvdmlkZVxuICogYSBjb21wbGV0ZSByZW5kZXJpbmcgc29sdXRpb24gc2ltaWxhciB0byBVbml0eSdzIFVuaXZlcnNhbCBSZW5kZXIgUGlwZWxpbmUgKFVSUCkuXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IGV4cHJlc3Npb25zID0gWy4uLl07XG4gKlxuICogLy8gQ3JlYXRlIGFuZCBzZXR1cCB0aGUgcmVuZGVyIHBpcGVsaW5lXG4gKiBjb25zdCBmb3J3YXJkUmVuZGVyUGlwZWxpbmUgPSBuZXcgUm4uRm9yd2FyZFJlbmRlclBpcGVsaW5lKGVuZ2luZSk7XG4gKiBhd2FpdCBmb3J3YXJkUmVuZGVyUGlwZWxpbmUuc2V0dXAoMTAyNCwgMTAyNCwge2lzU2hhZG93OiB0cnVlLCBpc0Jsb29tOiB0cnVlfSk7XG4gKlxuICogLy8gQ29uZmlndXJlIGV4cHJlc3Npb25zIGFuZCBJQkxcbiAqIGZvcndhcmRSZW5kZXJQaXBlbGluZS5zZXRFeHByZXNzaW9ucyhleHByZXNzaW9ucyk7XG4gKlxuICogY29uc3QgZGlmZnVzZUN1YmVUZXh0dXJlID0gYXdhaXQgUm4uQ3ViZVRleHR1cmUubG9hZEZyb21VcmwoZW5naW5lLCB7XG4gKiAgIGJhc2VVcmw6ICcuLy4uLy4uLy4uL2Fzc2V0cy9pYmwvcGFwZXJtaWxsL2RpZmZ1c2UvZGlmZnVzZScsXG4gKiAgIG1pcG1hcExldmVsTnVtYmVyOiAxLFxuICogICBpc05hbWVQb3NOZWc6IHRydWUsXG4gKiAgIGhkcmlGb3JtYXQ6IFJuLkhkcmlGb3JtYXQuUkdCRV9QTkcsXG4gKiB9KTtcbiAqXG4gKiBjb25zdCBzcGVjdWxhckN1YmVUZXh0dXJlID0gYXdhaXQgUm4uQ3ViZVRleHR1cmUubG9hZEZyb21VcmwoZW5naW5lLCB7XG4gKiAgIGJhc2VVcmw6ICcuLy4uLy4uLy4uL2Fzc2V0cy9pYmwvcGFwZXJtaWxsL3NwZWN1bGFyL3NwZWN1bGFyJyxcbiAqICAgbWlwbWFwTGV2ZWxOdW1iZXI6IDEwLFxuICogICBpc05hbWVQb3NOZWc6IHRydWUsXG4gKiAgIGhkcmlGb3JtYXQ6IFJuLkhkcmlGb3JtYXQuUkdCRV9QTkcsXG4gKiB9KTtcbiAqXG4gKiBmb3J3YXJkUmVuZGVyUGlwZWxpbmUuc2V0SUJMVGV4dHVyZXMoZGlmZnVzZUN1YmVUZXh0dXJlLCBzcGVjdWxhckN1YmVUZXh0dXJlKTtcbiAqXG4gKiAvLyBTdGFydCB0aGUgcmVuZGVyIGxvb3BcbiAqIGZvcndhcmRSZW5kZXJQaXBlbGluZS5zdGFydFJlbmRlckxvb3AoKGZyYW1lKSA9PiB7XG4gKiAgIGVuZ2luZS5wcm9jZXNzKGZyYW1lKTtcbiAqIH0pO1xuICogYGBgXG4gKi9cbmV4cG9ydCBjbGFzcyBGb3J3YXJkUmVuZGVyUGlwZWxpbmUgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgX193aWR0aCA9IDA7XG4gIHByaXZhdGUgX19oZWlnaHQgPSAwO1xuICBwcml2YXRlIF9faXNTaGFkb3cgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2lzQmxvb20gPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2lzU2ltcGxlID0gZmFsc2U7XG4gIHByaXZhdGUgX19pc1RlbXBvcmFsQUEgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX3RlbXBvcmFsQUE/OiBUZW1wb3JhbEFBU3lzdGVtO1xuICBwcml2YXRlIF9fc2hhZG93TWFwU2l6ZSA9IDEwMjQ7XG4gIHByaXZhdGUgX19mcmFtZT86IEZyYW1lO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXJNdWx0aVZpZXc/OiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdD86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0QmFja0J1ZmZlcj86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXJNc2FhPzogRnJhbWVCdWZmZXI7XG4gIHByaXZhdGUgX19mcmFtZUJ1ZmZlclJlc29sdmU/OiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZT86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9faW5pdGlhbEV4cHJlc3Npb24/OiBFeHByZXNzaW9uO1xuXG4gIC8qKlxuICAgKiBUaGUgV2ViWFIgbXVsdGl2aWV3IG1vZGUgdGhlIHJlbmRlciB0YXJnZXRzIHdlcmUgYnVpbHQgZm9yIChgQ29uZmlnLm11bHRpVmlld0ZvcldlYlZSYCkuXG4gICAqIFRoZSB0YXJnZXRzIGFuZCB0aGUgY29tcGlsZWQgc2hhZGVycyBkZXBlbmQgb24gaXQsIHNvIGEgY2hhbmdlIGR1cmluZyBhIHNlc3Npb24gcmVidWlsZHNcbiAgICogdGhlbSAoc2VlIGBfX3VwZGF0ZVJlbmRlclRhcmdldHNGb3JNdWx0aVZpZXdNb2RlQ2hhbmdlYCkuXG4gICAqL1xuICBwcml2YXRlIF9fbGFzdE11bHRpVmlld01vZGUgPSBmYWxzZTtcblxuICAvKiogU2NyZWVuLXNwYWNlIGJhY2tncm91bmQgbWF0ZXJpYWwgYW5kIGl0cyBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzLiAqL1xuICBwcml2YXRlIF9fYmFja2dyb3VuZE1hdGVyaWFsPzogTWF0ZXJpYWw7XG4gIHByaXZhdGUgX19iYWNrZ3JvdW5kRXhwcmVzc2lvbj86IEV4cHJlc3Npb247XG4gIHByaXZhdGUgX19iYWNrZ3JvdW5kUmVuZGVyUGFzcz86IFJlbmRlclBhc3M7XG5cbiAgLyoqIG1haW4gZXhwcmVzc2lvbnMgKi9cbiAgcHJpdmF0ZSBfX2V4cHJlc3Npb25zOiBFeHByZXNzaW9uW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2dpem1vRXhwcmVzc2lvbjogRXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG5cbiAgcHJpdmF0ZSBfX2dlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24/OiBFeHByZXNzaW9uO1xuICBwcml2YXRlIF9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uPzogRXhwcmVzc2lvbjtcbiAgcHJpdmF0ZSBfX211bHRpVmlld0JsaXRFeHByZXNzaW9uPzogRXhwcmVzc2lvbjtcbiAgcHJpdmF0ZSBfX2Jsb29tRXhwcmVzc2lvbj86IEV4cHJlc3Npb247XG4gIHByaXZhdGUgX190b25lTWFwcGluZ0V4cHJlc3Npb24/OiBFeHByZXNzaW9uO1xuICBwcml2YXRlIF9fdG9uZU1hcHBpbmdNYXRlcmlhbD86IE1hdGVyaWFsO1xuICBwcml2YXRlIF9fdHJhbnNwYXJlbnRPbmx5RXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSA9IFtdO1xuICBwcml2YXRlIF9fZHJhd0Z1bmM/OiBEcmF3RnVuYztcbiAgLyoqXG4gICAqIFRoZSBpbWFnZS1iYXNlZCBsaWdodGluZyBlbnZpcm9ubWVudCBvZiB0aGUgcGlwZWxpbmUuIEl0IGlzIGFzc2lnbmVkIHRvIHRoZSByZW5kZXIgcGFzc2VzIG9mIHRoZSBleHByZXNzaW9uc1xuICAgKiB0aGF0IGhhdmUgbm8gZW52aXJvbm1lbnQsIGFuZCB0byB0aGUgcmF5bWFyY2hpbmcgcGFzc2VzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2Vudmlyb25tZW50OiBFbnZpcm9ubWVudDtcbiAgcHJpdmF0ZSBfX3NhbXBsZXJGb3JCYWNrQnVmZmVyPzogU2FtcGxlcjtcbiAgcHJpdmF0ZSBfX3RvbmVNYXBwaW5nVHlwZSA9IFRvbmVNYXBwaW5nVHlwZS5HVF9Ub25lTWFwO1xuICBwcml2YXRlIF9fYmxvb21IZWxwZXI6IEJsb29tO1xuICBwcml2YXRlIF9fc2hhZG93U3lzdGVtPzogU2hhZG93U3lzdGVtO1xuICBwcml2YXRlIF9fc2hhZG93RXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSA9IFtdO1xuICBwcml2YXRlIF9fZW50aXRpZXNGb3JTaGFkb3c6IElTY2VuZUdyYXBoRW50aXR5W10gPSBbXTtcbiAgLyoqIFJheW1hcmNoaW5nIChTREYpIG1hdGVyaWFscywgcGFzc2VzIGFuZCBzaGFkb3cgY2FzdGVycy4gKi9cbiAgcHJpdmF0ZSBfX3JheW1hcmNoaW5nOiBSYXltYXJjaGluZ1JlbmRlcmVyO1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG5cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fX2Vudmlyb25tZW50ID0gbmV3IEVudmlyb25tZW50KGVuZ2luZSk7XG4gICAgdGhpcy5fX2Jsb29tSGVscGVyID0gbmV3IEJsb29tKGVuZ2luZSk7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nID0gbmV3IFJheW1hcmNoaW5nUmVuZGVyZXIoZW5naW5lLCB7XG4gICAgICBnZXRSZW5kZXJUYXJnZXRTaXplOiAoKSA9PiAoeyB3aWR0aDogdGhpcy5fX3dpZHRoLCBoZWlnaHQ6IHRoaXMuX19oZWlnaHQgfSksXG4gICAgICBnZXRTaGFkb3dTeXN0ZW06ICgpID0+IHRoaXMuX19zaGFkb3dTeXN0ZW0sXG4gICAgICBjb25maWd1cmVQYXNzVGFyZ2V0czogcmVuZGVyUGFzcyA9PiB0aGlzLl9fY29uZmlndXJlTWFpbkZyYW1lQnVmZmVyUGFzc1RhcmdldHMocmVuZGVyUGFzcyksXG4gICAgICBnZXRFbnZpcm9ubWVudDogKCkgPT4gdGhpcy5fX2Vudmlyb25tZW50LFxuICAgICAgZ2V0QmFja0J1ZmZlcjogKCkgPT4ge1xuICAgICAgICBpZiAodGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICAgICAgLy8gU2ltcGxlIG1vZGUgaGFzIG5vIG9mZnNjcmVlbiByZW5kZXIgdGFyZ2V0cywgc28gbm8gYmFjayBidWZmZXIgZXhpc3RzLlxuICAgICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXJCYWNrQnVmZmVyKCk/LmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApO1xuICAgICAgICBjb25zdCBzYW1wbGVyID0gdGhpcy5fX3NhbXBsZXJGb3JCYWNrQnVmZmVyO1xuICAgICAgICByZXR1cm4gdGV4dHVyZSAhPSBudWxsICYmIHNhbXBsZXIgIT0gbnVsbCA/IHsgdGV4dHVyZSwgc2FtcGxlciB9IDogdW5kZWZpbmVkO1xuICAgICAgfSxcbiAgICAgIHJlcXVlc3RFeHByZXNzaW9uUmVidWlsZDogKCkgPT4ge1xuICAgICAgICBpZiAodGhpcy5fX2ZyYW1lICE9IG51bGwpIHtcbiAgICAgICAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuICAgICAgICB9XG4gICAgICB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIGFsbCBhbGxvY2F0ZWQgM0QgQVBJIHJlc291cmNlcyBpbmNsdWRpbmcgZnJhbWUgYnVmZmVycyBhbmQgdGV4dHVyZXMuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGlzIGNhbGxlZCBpbnRlcm5hbGx5IGR1cmluZyByZXNpemUgb3BlcmF0aW9ucyBhbmQgY2xlYW51cC5cbiAgICogSXQgZW5zdXJlcyBwcm9wZXIgcmVzb3VyY2UgbWFuYWdlbWVudCBieSByZWxlYXNpbmcgR1BVIG1lbW9yeS5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fZGVzdHJveVJlc291cmNlcygpIHtcbiAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3ICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldy5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldyA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXQgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdC5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXQgPSB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNc2FhICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEuZGVzdHJveTNEQVBJUmVzb3VyY2VzKCk7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNc2FhID0gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlLmRlc3Ryb3kzREFQSVJlc291cmNlcygpO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZS5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UgPSB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHRoaXMuX19ibG9vbUhlbHBlci5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICBpZiAodGhpcy5fX3RlbXBvcmFsQUEgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3RlbXBvcmFsQUEuZGVzdHJveTNEQVBJUmVzb3VyY2VzKCk7XG4gICAgICB0aGlzLl9fdGVtcG9yYWxBQSA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgdGhpcy5fX2ZyYW1lID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19tdWx0aVZpZXdCbGl0RXhwcmVzc2lvbiA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fYmxvb21FeHByZXNzaW9uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX190b25lTWFwcGluZ0V4cHJlc3Npb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX2JhY2tncm91bmRFeHByZXNzaW9uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19iYWNrZ3JvdW5kUmVuZGVyUGFzcyA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmcucmVzZXRSZXNvdXJjZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplcyB0aGUgcmVuZGVyaW5nIHBpcGVsaW5lIHdpdGggdGhlIHNwZWNpZmllZCBjb25maWd1cmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gY2FudmFzV2lkdGggLSBUaGUgd2lkdGggb2YgdGhlIHJlbmRlcmluZyBjYW52YXMgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBjYW52YXNIZWlnaHQgLSBUaGUgaGVpZ2h0IG9mIHRoZSByZW5kZXJpbmcgY2FudmFzIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb3B0aW9ucyBmb3IgdGhlIHBpcGVsaW5lXG4gICAqIEBwYXJhbSBvcHRpb25zLmlzU2hhZG93IC0gV2hldGhlciB0byBlbmFibGUgc2hhZG93IG1hcHBpbmcgKGRlZmF1bHQ6IGZhbHNlKVxuICAgKiBAcGFyYW0gb3B0aW9ucy5pc0Jsb29tIC0gV2hldGhlciB0byBlbmFibGUgYmxvb20gcG9zdC1wcm9jZXNzaW5nIGVmZmVjdCAoZGVmYXVsdDogZmFsc2UpXG4gICAqIEBwYXJhbSBvcHRpb25zLnNoYWRvd01hcFNpemUgLSBTaXplIG9mIHRoZSBzaGFkb3cgbWFwIHRleHR1cmUgaW4gcGl4ZWxzIChkZWZhdWx0OiAxMDI0KVxuICAgKiBAcGFyYW0gb3B0aW9ucy5pc1NpbXBsZSAtIFdoZXRoZXIgdG8gdXNlIHNpbXBsaWZpZWQgcmVuZGVyaW5nIHdpdGhvdXQgcG9zdC1wcm9jZXNzaW5nIChkZWZhdWx0OiBmYWxzZSlcbiAgICogQHBhcmFtIG9wdGlvbnMuaXNUZW1wb3JhbEFBIC0gV2hldGhlciB0byBlbmFibGUgdGVtcG9yYWwgYW50aS1hbGlhc2luZyAoZGVmYXVsdDogZmFsc2UpLiBJdCByZXBsYWNlcyB0aGUgNHggTVNBQVxuICAgKiAgIG9mIHRoZSBtYWluIHJlbmRlciB0YXJnZXQ6IHRoZSBjYW1lcmEgcHJvamVjdGlvbiBpcyBqaXR0ZXJlZCBieSBhIHN1Yi1waXhlbCBvZmZzZXQgZXZlcnkgZnJhbWUsIGFuZCB0aGUgZnJhbWVzXG4gICAqICAgYXJlIGFjY3VtdWxhdGVkIHdpdGggbW90aW9uIHZlY3RvcnMuIElnbm9yZWQgaW4gdGhlIHNpbXBsZSBtb2RlIGFuZCBmb3IgV2ViWFIgbXVsdGktdmlldyByZW5kZXJpbmcuXG4gICAqXG4gICAqIEByZXR1cm5zIEEgUmVzdWx0IGluZGljYXRpbmcgc3VjY2VzcyBvciBmYWlsdXJlIG9mIHRoZSBzZXR1cCBvcGVyYXRpb25cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgbXVzdCBiZSBjYWxsZWQgYmVmb3JlIHVzaW5nIGFueSBvdGhlciBwaXBlbGluZSBtZXRob2RzLiBJdCBjcmVhdGVzIGFsbCBuZWNlc3NhcnlcbiAgICogZnJhbWUgYnVmZmVycywgcmVuZGVyIHRhcmdldHMsIGFuZCBleHByZXNzaW9ucyBiYXNlZCBvbiB0aGUgcHJvdmlkZWQgY29uZmlndXJhdGlvbi5cbiAgICpcbiAgICogVGhlIG1ldGhvZCBhdXRvbWF0aWNhbGx5IGRldGVjdHMgV2ViWFIgY2FwYWJpbGl0aWVzIGFuZCBjb25maWd1cmVzIG11bHRpLXZpZXcgcmVuZGVyaW5nXG4gICAqIHdoZW4gYXBwcm9wcmlhdGUgZm9yIFZSIGFwcGxpY2F0aW9ucy5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCByZXN1bHQgPSBhd2FpdCBwaXBlbGluZS5zZXR1cCgxOTIwLCAxMDgwLCB7XG4gICAqICAgaXNTaGFkb3c6IHRydWUsXG4gICAqICAgaXNCbG9vbTogdHJ1ZSxcbiAgICogICBzaGFkb3dNYXBTaXplOiAyMDQ4XG4gICAqIH0pO1xuICAgKlxuICAgKiBpZiAocmVzdWx0LmlzRXJyKCkpIHtcbiAgICogICBjb25zb2xlLmVycm9yKCdQaXBlbGluZSBzZXR1cCBmYWlsZWQ6JywgcmVzdWx0LmdldEVycigpKTtcbiAgICogfVxuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIHNldHVwKFxuICAgIGNhbnZhc1dpZHRoOiBudW1iZXIsXG4gICAgY2FudmFzSGVpZ2h0OiBudW1iZXIsXG4gICAgeyBpc1NoYWRvdyA9IGZhbHNlLCBpc0Jsb29tID0gZmFsc2UsIHNoYWRvd01hcFNpemUgPSAxMDI0LCBpc1NpbXBsZSA9IGZhbHNlLCBpc1RlbXBvcmFsQUEgPSBmYWxzZSB9ID0ge31cbiAgKSB7XG4gICAgdGhpcy5fX3dpZHRoID0gY2FudmFzV2lkdGg7XG4gICAgdGhpcy5fX2hlaWdodCA9IGNhbnZhc0hlaWdodDtcbiAgICB0aGlzLl9faXNCbG9vbSA9IGlzQmxvb207XG4gICAgdGhpcy5fX2lzU2hhZG93ID0gaXNTaGFkb3c7XG4gICAgdGhpcy5fX2lzU2ltcGxlID0gaXNTaW1wbGU7XG4gICAgdGhpcy5fX2lzVGVtcG9yYWxBQSA9IGlzVGVtcG9yYWxBQTtcbiAgICB0aGlzLl9fc2hhZG93TWFwU2l6ZSA9IHNoYWRvd01hcFNpemU7XG4gICAgaWYgKHRoaXMuX19mcmFtZSAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gbmV3IEVycih7XG4gICAgICAgIG1lc3NhZ2U6ICdBbHJlYWR5IHNldHVwJyxcbiAgICAgICAgZXJyb3I6IHVuZGVmaW5lZCxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGNvbnN0IGZyYW1lID0gbmV3IEZyYW1lKCk7XG4gICAgdGhpcy5fX2ZyYW1lID0gZnJhbWU7XG5cbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgY29uc3Qgc2FtcGxlckZvckJhY2tCdWZmZXIgPSBuZXcgU2FtcGxlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICAgICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0LFxuICAgICAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyLFxuICAgICAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgfSk7XG4gICAgICBzYW1wbGVyRm9yQmFja0J1ZmZlci5jcmVhdGUoKTtcbiAgICAgIHRoaXMuX19zYW1wbGVyRm9yQmFja0J1ZmZlciA9IHNhbXBsZXJGb3JCYWNrQnVmZmVyO1xuICAgICAgLy8gY3JlYXRlIEZyYW1lIEJ1ZmZlcnNcbiAgICAgIHRoaXMuX19jcmVhdGVSZW5kZXJUYXJnZXRzKGNhbnZhc1dpZHRoLCBjYW52YXNIZWlnaHQpO1xuXG4gICAgICAvLyBkZXB0aCBtb21lbnQgRnJhbWVCdWZmZXJcbiAgICAgIGlmIChpc1NoYWRvdykge1xuICAgICAgICB0aGlzLl9fc2hhZG93U3lzdGVtID0gbmV3IFNoYWRvd1N5c3RlbSh0aGlzLl9fZW5naW5lLCBzaGFkb3dNYXBTaXplKTtcbiAgICAgIH1cblxuICAgICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UgIT0gbnVsbCAmJiAhTWlzY1V0aWwuaXNNb2JpbGUoKSkge1xuICAgICAgICAvLyBnZW5lcmF0ZSBtaXBtYXBzIGZvciBwcm9jZXNzIEtIUl9tYXRlcmlhbHNfdHJhbnNtaXR0YW5jZVxuICAgICAgICB0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzRXhwcmVzc2lvbiA9IHRoaXMuX19zZXR1cEdlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24odGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSk7XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcgIT0gbnVsbCkge1xuICAgICAgICAvLyBNYWtlIEJsaXQgRXhwcmVzc2lvbiBpZiBWUiBNdWx0aVZpZXcgaXMgZW5hYmxlZFxuICAgICAgICB0aGlzLl9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uID0gdGhpcy5fX3NldHVwTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uKFxuICAgICAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld1xuICAgICAgICApO1xuICAgICAgICB0aGlzLl9fbXVsdGlWaWV3QmxpdEV4cHJlc3Npb24gPSB0aGlzLl9fc2V0dXBNdWx0aVZpZXdCbGl0RXhwcmVzc2lvbih0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBtYWluRnJhbWVCdWZmZXJSZXNvbHZlID0gdGhpcy5fX2dldE1haW5GcmFtZUJ1ZmZlclJlc29sdmUoKSE7XG4gICAgICBsZXQgdG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlOiBSZW5kZXJUYXJnZXRUZXh0dXJlID1cbiAgICAgICAgbWFpbkZyYW1lQnVmZmVyUmVzb2x2ZS5nZXRDb2xvckF0dGFjaGVkUmVuZGVyVGFyZ2V0VGV4dHVyZSgwKSE7XG5cbiAgICAgIC8vIFRlbXBvcmFsIGFudGktYWxpYXNpbmcgKG5vdCBmb3IgbXVsdGktdmlldyByZW5kZXJpbmcsIHdob3NlIHRhcmdldHMgYXJlIHRleHR1cmUgYXJyYXlzKVxuICAgICAgaWYgKHRoaXMuX19pc1RlbXBvcmFsQUFBY3RpdmUoKSkge1xuICAgICAgICB0aGlzLl9fdGVtcG9yYWxBQSA9IG5ldyBUZW1wb3JhbEFBU3lzdGVtKFxuICAgICAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICAgICAgY2FudmFzV2lkdGgsXG4gICAgICAgICAgY2FudmFzSGVpZ2h0LFxuICAgICAgICAgIG1haW5GcmFtZUJ1ZmZlclJlc29sdmUuZ2V0Q29sb3JBdHRhY2hlZFJlbmRlclRhcmdldFRleHR1cmUoMCkhXG4gICAgICAgICk7XG4gICAgICAgIHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZSA9IHRoaXMuX190ZW1wb3JhbEFBLm91dHB1dFRleHR1cmU7XG4gICAgICB9XG5cbiAgICAgIC8vIEJsb29tIEV4cHJlc3Npb25cbiAgICAgIGlmIChpc0Jsb29tKSB7XG4gICAgICAgIGNvbnN0IHRleHR1cmVUb0Jsb29tID0gdG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlO1xuICAgICAgICBjb25zdCB7IGJsb29tRXhwcmVzc2lvbiwgYmxvb21lZFJlbmRlclRhcmdldCB9ID0gdGhpcy5fX2Jsb29tSGVscGVyLmNyZWF0ZUJsb29tRXhwcmVzc2lvbih7XG4gICAgICAgICAgdGV4dHVyZVRvQmxvb20sXG4gICAgICAgICAgcGFyYW1ldGVyczoge30sXG4gICAgICAgIH0pO1xuICAgICAgICB0aGlzLl9fYmxvb21FeHByZXNzaW9uID0gYmxvb21FeHByZXNzaW9uO1xuICAgICAgICB0b25lTWFwcGluZ1RhcmdldFJlbmRlclRhcmdldFRleHR1cmUgPSBibG9vbWVkUmVuZGVyVGFyZ2V0O1xuICAgICAgfVxuXG4gICAgICAvLyBUb25lTWFwcGluZyBFeHByZXNzaW9uXG4gICAgICBjb25zdCB0b25lTWFwcGluZ0V4cHJlc3Npb24gPSB0aGlzLl9fc2V0dXBUb25lTWFwcGluZ0V4cHJlc3Npb24odG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlKTtcbiAgICAgIHRoaXMuX190b25lTWFwcGluZ0V4cHJlc3Npb24gPSB0b25lTWFwcGluZ0V4cHJlc3Npb247XG4gICAgfVxuXG4gICAgLy8gSW5pdGlhbCBFeHByZXNzaW9uXG4gICAgdGhpcy5fX2luaXRpYWxFeHByZXNzaW9uID0gdGhpcy5fX3NldHVwSW5pdGlhbEV4cHJlc3Npb24oKTtcblxuICAgIGlmICh0aGlzLl9fZXhwcmVzc2lvbnMubGVuZ3RoID4gMCkge1xuICAgICAgdGhpcy5zZXRFeHByZXNzaW9ucyh0aGlzLl9fZXhwcmVzc2lvbnMpO1xuICAgIH1cblxuICAgIHRoaXMuX19yYXltYXJjaGluZy5zZXR1cExlZ2FjeVBhc3MoKTtcblxuICAgIHRoaXMuX19iYWNrZ3JvdW5kRXhwcmVzc2lvbiA9IHRoaXMuX19zZXR1cEJhY2tncm91bmRFeHByZXNzaW9uKCk7XG4gICAgaWYgKHRoaXMuX19iYWNrZ3JvdW5kTWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2JhY2tncm91bmRSZW5kZXJQYXNzIS5zZXRCdWZmZXJMZXNzRnVsbFNjcmVlblJlbmRlcmluZyh0aGlzLl9fYmFja2dyb3VuZE1hdGVyaWFsKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuXG4gICAgLy8gVGhlIHJlbmRlciB0YXJnZXRzIGFuZCB0aGUgc2hhZGVyIGRlZmluaXRpb25zIHdlcmUgY2hvc2VuIGZvciB0aGlzIG11bHRpdmlldyBtb2RlLlxuICAgIHRoaXMuX19sYXN0TXVsdGlWaWV3TW9kZSA9IHRoaXMuX19pc011bHRpVmlld01vZGUoKTtcblxuICAgIHJldHVybiBuZXcgT2soKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIFdlYlhSIGlzIHJlbmRlcmluZyB3aXRoIG11bHRpdmlldyAob25lIG11bHRpdmlldyBkcmF3IHdyaXRlcyBib3RoIGV5ZSBsYXllcnMpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzTXVsdGlWaWV3TW9kZSgpOiBib29sZWFuIHtcbiAgICBjb25zdCB3ZWJYUlN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIHJldHVybiAod2ViWFJTeXN0ZW0/LmlzV2ViWFJNb2RlID8/IGZhbHNlKSAmJiB3ZWJYUlN5c3RlbSEuaXNNdWx0aVZpZXcoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWJ1aWxkcyB0aGUgcmVuZGVyIHRhcmdldHMgYW5kIGludmFsaWRhdGVzIHRoZSBzaGFkZXJzIHdoZW4gdGhlIFdlYlhSIG11bHRpdmlldyBtb2RlXG4gICAqIGNoYW5nZXMgZHVyaW5nIGEgc2Vzc2lvbi5cbiAgICpcbiAgICogVGhlIHBpcGVsaW5lIHBpY2tzIHRoZSBtdWx0aXZpZXcgdGFyZ2V0cyBhbmQgdGhlIGBXRUJHTDJfTVVMVElfVklFV2Agc2hhZGVyIGRlZmluaXRpb25zXG4gICAqIHdoZW4gaXQgaXMgc2V0IHVwLiBXaXRob3V0IHRoaXMgcmVidWlsZCwgZmxpcHBpbmcgYENvbmZpZy5tdWx0aVZpZXdGb3JXZWJWUmAgd2hpbGUgYVxuICAgKiBzZXNzaW9uIGlzIHJ1bm5pbmcga2VlcHMgdGhlIHNpbmdsZS1kaXNwbGF5IGNhbWVyYSBwYXRoOiB0aGUgc2NlbmUgaXMgZHJhd24gb25jZSB3aXRoXG4gICAqIG9uZSBleWUncyBjYW1lcmEgYW5kIGJvdGggZXllcyBzaG93IHRoZSBzYW1lIGltYWdlLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwZGF0ZVJlbmRlclRhcmdldHNGb3JNdWx0aVZpZXdNb2RlQ2hhbmdlKCkge1xuICAgIGNvbnN0IGlzTXVsdGlWaWV3TW9kZSA9IHRoaXMuX19pc011bHRpVmlld01vZGUoKTtcbiAgICBpZiAodGhpcy5fX2xhc3RNdWx0aVZpZXdNb2RlID09PSBpc011bHRpVmlld01vZGUpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX2xhc3RNdWx0aVZpZXdNb2RlID0gaXNNdWx0aVZpZXdNb2RlO1xuICAgIC8vIFRoZSBwcm9ncmFtcyBjb21waWxlZCBmb3IgdGhlIG90aGVyIG1vZGUgaGF2ZSAob3IgbGFjaykgdGhlIG11bHRpdmlldyBsYXlvdXQuXG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX21ha2VTaGFkZXJJbnZhbGlkYXRlVG9BbGxNYXRlcmlhbHMoKTtcbiAgICB0aGlzLnJlc2l6ZSh0aGlzLl9fd2lkdGgsIHRoaXMuX19oZWlnaHQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1haW4gZnJhbWUgYnVmZmVyIHVzZWQgZm9yIGJhY2sgYnVmZmVyIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBmcmFtZSBidWZmZXIgZm9yIGJhY2sgYnVmZmVyIG9wZXJhdGlvbnMsIG9yIHVuZGVmaW5lZCBpZiBub3QgYXZhaWxhYmxlXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldE1haW5GcmFtZUJ1ZmZlckJhY2tCdWZmZXIoKTogRnJhbWVCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYWluIGZyYW1lIGJ1ZmZlciB1c2VkIGZvciByZXNvbHZlIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBmcmFtZSBidWZmZXIgZm9yIHJlc29sdmUgb3BlcmF0aW9ucywgb3IgdW5kZWZpbmVkIGlmIG5vdCBhdmFpbGFibGVcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0TWFpbkZyYW1lQnVmZmVyUmVzb2x2ZSgpOiBGcmFtZUJ1ZmZlciB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldyAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWFpbiBmcmFtZSBidWZmZXIgdXNlZCBmb3IgcmVuZGVyaW5nIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBtYWluIGZyYW1lIGJ1ZmZlciwgb3IgdW5kZWZpbmVkIGlmIG5vdCBhdmFpbGFibGVcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0TWFpbkZyYW1lQnVmZmVyKCk6IEZyYW1lQnVmZmVyIHwgdW5kZWZpbmVkIHtcbiAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3ICE9IG51bGwpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXc7XG4gICAgfVxuICAgIC8vIFdpdGhvdXQgTVNBQSAodGVtcG9yYWwgYW50aS1hbGlhc2luZyksIHRoZSBzY2VuZSBpcyByZW5kZXJlZCBpbnRvIHRoZSByZXNvbHZlIHRhcmdldCBkaXJlY3RseS5cbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lQnVmZmVyTXNhYSA/PyB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGVtcG9yYWwgYW50aS1hbGlhc2luZyBpcyB1c2VkOiByZXF1ZXN0ZWQgaW4gc2V0dXAsIG5vdCBpbiB0aGUgc2ltcGxlIG1vZGUsIGFuZCBub3QgaW4gV2ViWFIgbW9kZVxuICAgKiAodGhlIGV5ZSBjYW1lcmFzIGFyZSBub3Qgaml0dGVyZWQsIGFuZCBzdGVyZW8gcmVuZGVyaW5nIGtlZXBzIE1TQUEpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzVGVtcG9yYWxBQUFjdGl2ZSgpOiBib29sZWFuIHtcbiAgICBpZiAoIXRoaXMuX19pc1RlbXBvcmFsQUEgfHwgdGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIC8vIFJlYWQgb24gdXNlOiB0aGUgWFIgc3VwcG9ydCBtYXkgYmUgZW5hYmxlZCBhZnRlciB0aGUgcGlwZWxpbmUgd2FzIHNldCB1cCAocmVzaXplKCkgcnVucyBzZXR1cCBhZ2FpbikuXG4gICAgcmV0dXJuICF0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZD8uaXNXZWJYUk1vZGU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgZXhwcmVzc2lvbnMgdG8gYmUgcmVuZGVyZWQgYnkgdGhlIHBpcGVsaW5lLlxuICAgKlxuICAgKiBAcGFyYW0gZXhwcmVzc2lvbnMgLSBBcnJheSBvZiBleHByZXNzaW9ucyBjb250YWluaW5nIHJlbmRlciBwYXNzZXMgYW5kIGVudGl0aWVzIHRvIHJlbmRlclxuICAgKiBAcGFyYW0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb3B0aW9ucyBmb3IgZXhwcmVzc2lvbiBzZXR1cFxuICAgKiBAcGFyYW0gb3B0aW9ucy5pc1RyYW5zbWlzc2lvbiAtIFdoZXRoZXIgdG8gZW5hYmxlIHRyYW5zbWlzc2lvbiByZW5kZXJpbmcgZm9yIHRyYW5zcGFyZW50IG9iamVjdHMgKGRlZmF1bHQ6IHRydWUpXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGNvbmZpZ3VyZXMgdGhlIGV4cHJlc3Npb25zIGZvciBib3RoIG9wYXF1ZSBhbmQgdHJhbnNwYXJlbnQgcmVuZGVyaW5nLlxuICAgKiBXaGVuIHRyYW5zbWlzc2lvbiBpcyBlbmFibGVkLCB0cmFuc3BhcmVudCBvYmplY3RzIGFyZSByZW5kZXJlZCBpbiBhIHNlcGFyYXRlIHBhc3NcbiAgICogdG8gc3VwcG9ydCBhZHZhbmNlZCBtYXRlcmlhbCBlZmZlY3RzIGxpa2UgZ2xhc3MgYW5kIHdhdGVyLlxuICAgKlxuICAgKiBUaGUgbWV0aG9kIGF1dG9tYXRpY2FsbHkgY2xvbmVzIGV4cHJlc3Npb25zIGZvciB0cmFuc3BhcmVudCByZW5kZXJpbmcgYW5kIGNvbmZpZ3VyZXNcbiAgICogc2hhZG93IGV4cHJlc3Npb25zIGlmIHNoYWRvdyBtYXBwaW5nIGlzIGVuYWJsZWQuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgZXhwcmVzc2lvbnMgPSBbc2NlbmVFeHByZXNzaW9uLCB1aUV4cHJlc3Npb25dO1xuICAgKiBwaXBlbGluZS5zZXRFeHByZXNzaW9ucyhleHByZXNzaW9ucywgeyBpc1RyYW5zbWlzc2lvbjogdHJ1ZSB9KTtcbiAgICogYGBgXG4gICAqL1xuICBwdWJsaWMgc2V0RXhwcmVzc2lvbnMoXG4gICAgZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSxcbiAgICBvcHRpb25zOiB7XG4gICAgICBpc1RyYW5zbWlzc2lvbjogYm9vbGVhbjtcbiAgICB9ID0ge1xuICAgICAgaXNUcmFuc21pc3Npb246IHRydWUsXG4gICAgfVxuICApIHtcbiAgICAvLyBjb25zdCBleHByZXNzaW9uc09wYXF1ZSA9IGV4cHJlc3Npb25zLm1hcCgoZXhwcmVzc2lvbikgPT4gZXhwcmVzc2lvbi5jbG9uZSgpKTtcbiAgICBjb25zdCBleHByZXNzaW9uc1RyYW5zbHVjZW50ID0gZXhwcmVzc2lvbnMubWFwKGV4cHJlc3Npb24gPT4gZXhwcmVzc2lvbi5jbG9uZSgpKTtcbiAgICB0aGlzLl9fc2V0RXhwcmVzc2lvbnNJbm5lcihleHByZXNzaW9ucywge1xuICAgICAgaXNUcmFuc21pc3Npb246IG9wdGlvbnMuaXNUcmFuc21pc3Npb24sXG4gICAgfSk7XG4gICAgaWYgKG9wdGlvbnMuaXNUcmFuc21pc3Npb24pIHtcbiAgICAgIHRoaXMuX19zZXRUcmFuc3BhcmVudEV4cHJlc3Npb25zRm9yVHJhbnNtaXNzaW9uKGV4cHJlc3Npb25zVHJhbnNsdWNlbnQpO1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9fc2hhZG93U3lzdGVtICE9IG51bGwpIHtcbiAgICAgIGNvbnN0IGVudGl0aWVzID0gdGhpcy5fX2V4cHJlc3Npb25zLmZsYXRNYXAoZXhwcmVzc2lvbiA9PlxuICAgICAgICBleHByZXNzaW9uLnJlbmRlclBhc3Nlcy5mbGF0TWFwKHJlbmRlclBhc3MgPT4gcmVuZGVyUGFzcy5lbnRpdGllcylcbiAgICAgICkgYXMgSVNjZW5lR3JhcGhFbnRpdHlbXTtcbiAgICAgIHRoaXMuX19zaGFkb3dFeHByZXNzaW9ucyA9IHRoaXMuX19zaGFkb3dTeXN0ZW0uZ2V0RXhwcmVzc2lvbnMoXG4gICAgICAgIGVudGl0aWVzLFxuICAgICAgICB0aGlzLl9fZ2V0QWRkaXRpb25hbFNoYWRvd01hdGVyaWFscygpLFxuICAgICAgICB0aGlzLl9fcmF5bWFyY2hpbmcuZ2V0U2hhZG93UGFzc1Byb3ZpZGVyKClcbiAgICAgICk7XG4gICAgfVxuXG4gICAgdGhpcy5fX3NldFVwRXhwcmVzc2lvbnNGb3JSZW5kZXJpbmcoKTtcbiAgfVxuXG4gIHB1YmxpYyBzZXRHaXptb0V4cHJlc3Npb24oZXhwcmVzc2lvbjogRXhwcmVzc2lvbikge1xuICAgIHRoaXMuX19naXptb0V4cHJlc3Npb24gPSBleHByZXNzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0cyB0aGUgbWFpbiByZW5kZXJpbmcgbG9vcCB3aXRoIHRoZSBwcm92aWRlZCBkcmF3IGZ1bmN0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gZnVuYyAtIEZ1bmN0aW9uIHRvIGJlIGNhbGxlZCBlYWNoIGZyYW1lIGZvciByZW5kZXJpbmcgb3BlcmF0aW9uc1xuICAgKiBAcmV0dXJucyBBIFJlc3VsdCBpbmRpY2F0aW5nIHN1Y2Nlc3Mgb3IgZmFpbHVyZSBvZiBzdGFydGluZyB0aGUgcmVuZGVyIGxvb3BcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgYmVnaW5zIHRoZSBjb250aW51b3VzIHJlbmRlcmluZyBsb29wIHVzaW5nIHRoZSBzeXN0ZW0ncyByZW5kZXIgbG9vcCBtZWNoYW5pc20uXG4gICAqIFRoZSBwcm92aWRlZCBmdW5jdGlvbiB3aWxsIGJlIGNhbGxlZCBldmVyeSBmcmFtZSB3aXRoIHRoZSBjdXJyZW50IGZyYW1lIG9iamVjdC5cbiAgICpcbiAgICogVGhlIG1ldGhvZCBhdXRvbWF0aWNhbGx5IGhhbmRsZXMgc2hhZG93IHN5c3RlbSB1cGRhdGVzLCBleHByZXNzaW9uIG1hbmFnZW1lbnQsXG4gICAqIGFuZCBmcmFtZSBwcm9jZXNzaW5nLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHJlc3VsdCA9IHBpcGVsaW5lLnN0YXJ0UmVuZGVyTG9vcCgoZnJhbWUpID0+IHtcbiAgICogICAvLyBVcGRhdGUgc2NlbmVcbiAgICogICBlbmdpbmUucHJvY2VzcyhmcmFtZSk7XG4gICAqXG4gICAqICAgLy8gQ3VzdG9tIHBlci1mcmFtZSBsb2dpY1xuICAgKiAgIHVwZGF0ZUFuaW1hdGlvbnMoKTtcbiAgICogICBoYW5kbGVJbnB1dCgpO1xuICAgKiB9KTtcbiAgICpcbiAgICogaWYgKHJlc3VsdC5pc0VycigpKSB7XG4gICAqICAgY29uc29sZS5lcnJvcignRmFpbGVkIHRvIHN0YXJ0IHJlbmRlciBsb29wOicsIHJlc3VsdC5nZXRSbkVycm9yKCkpO1xuICAgKiB9XG4gICAqIGBgYFxuICAgKi9cbiAgc3RhcnRSZW5kZXJMb29wKGZ1bmM6IChmcmFtZTogRnJhbWUpID0+IHZvaWQpIHtcbiAgICBpZiAodGhpcy5fX2ZyYW1lID09IG51bGwpIHtcbiAgICAgIHJldHVybiBuZXcgRXJyKHtcbiAgICAgICAgbWVzc2FnZTogJ25vdCBpbml0aWFsaXplZC4nLFxuICAgICAgICBlcnJvcjogdW5kZWZpbmVkLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2RyYXdGdW5jID0gZnVuYztcblxuICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG5cbiAgICB0aGlzLl9fZW5naW5lLnN0YXJ0UmVuZGVyTG9vcCgoKSA9PiB7XG4gICAgICAvLyBBIG11bHRpdmlldyBtb2RlIGNoYW5nZSByZXBsYWNlcyB0aGUgcmVuZGVyIHRhcmdldHMgYW5kIHRoZSBmcmFtZS5cbiAgICAgIHRoaXMuX191cGRhdGVSZW5kZXJUYXJnZXRzRm9yTXVsdGlWaWV3TW9kZUNoYW5nZSgpO1xuICAgICAgLy8gUmVhZCB0aGUgZmllbGRzIGV2ZXJ5IGZyYW1lOiByZXNpemUoKSByZXBsYWNlcyB0aGUgZnJhbWUgYW5kIHRoZSBzaGFkb3cgc3lzdGVtLlxuICAgICAgY29uc3Qgc2hhZG93U3lzdGVtID0gdGhpcy5fX3NoYWRvd1N5c3RlbTtcbiAgICAgIGlmIChzaGFkb3dTeXN0ZW0gIT0gbnVsbCkge1xuICAgICAgICAvLyB1cGRhdGUgc2hhZG93IGV4cHJlc3Npb25zIGlmIHNoYWRvdyBtYXBwaW5nIGlzIGVuYWJsZWRcbiAgICAgICAgY29uc3QgZW50aXRpZXMgPSB0aGlzLl9fZW50aXRpZXNGb3JTaGFkb3c7XG4gICAgICAgIGNvbnN0IGFkZGl0aW9uYWxNYXRlcmlhbHMgPSB0aGlzLl9fZ2V0QWRkaXRpb25hbFNoYWRvd01hdGVyaWFscygpO1xuICAgICAgICBpZiAoc2hhZG93U3lzdGVtLmlzTGlnaHRDaGFuZ2VkKCkpIHtcbiAgICAgICAgICB0aGlzLl9fc2hhZG93RXhwcmVzc2lvbnMgPSBzaGFkb3dTeXN0ZW0uZ2V0RXhwcmVzc2lvbnMoXG4gICAgICAgICAgICBlbnRpdGllcyxcbiAgICAgICAgICAgIGFkZGl0aW9uYWxNYXRlcmlhbHMsXG4gICAgICAgICAgICB0aGlzLl9fcmF5bWFyY2hpbmcuZ2V0U2hhZG93UGFzc1Byb3ZpZGVyKClcbiAgICAgICAgICApO1xuICAgICAgICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG4gICAgICAgIH1cbiAgICAgICAgc2hhZG93U3lzdGVtLnNldERlcHRoQmlhc1BWKGVudGl0aWVzLCBhZGRpdGlvbmFsTWF0ZXJpYWxzKTtcbiAgICAgIH1cbiAgICAgIC8vIFdlYkdQVSB1cGxvYWRzIG1hdGVyaWFsIHZhbHVlcyBpbiB0aGUgcHJlcmVuZGVyIHN0YWdlLCBzbyB0aGUgU0RGIHNoYWRvdyBjYXN0ZXJcbiAgICAgIC8vIHBhcmFtZXRlcnMgbXVzdCBiZSBjdXJyZW50IGJlZm9yZSBFbmdpbmUucHJvY2VzcyBydW5zLlxuICAgICAgdGhpcy5fX3JheW1hcmNoaW5nLnN5bmNTaGFkb3dNYXRlcmlhbFBhcmFtZXRlcnMoKTtcbiAgICAgIHRoaXMuX19wcmVwYXJlVGVtcG9yYWxBQUZyYW1lKCk7XG4gICAgICBmdW5jKHRoaXMuX19mcmFtZSEpO1xuICAgIH0pO1xuXG4gICAgcmV0dXJuIG5ldyBPaygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGVzIGEgc2luZ2xlIGZyYW1lIHJlbmRlciB1c2luZyB0aGUgZHJhdyBmdW5jdGlvbiBwcm92aWRlZCB0byBzdGFydFJlbmRlckxvb3AuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGFsbG93cyBtYW51YWwgY29udHJvbCBvdmVyIGZyYW1lIHJlbmRlcmluZyBpbnN0ZWFkIG9mIHVzaW5nIHRoZSBhdXRvbWF0aWNcbiAgICogcmVuZGVyIGxvb3AuIEl0IGNhbGxzIHRoZSBkcmF3IGZ1bmN0aW9uIHRoYXQgd2FzIHByb3ZpZGVkIHRvIHN0YXJ0UmVuZGVyTG9vcC5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiAvLyBNYW51YWwgZnJhbWUgcmVuZGVyaW5nXG4gICAqIHBpcGVsaW5lLmRyYXcoKTtcbiAgICogYGBgXG4gICAqL1xuICBkcmF3KCkge1xuICAgIHRoaXMuX191cGRhdGVSZW5kZXJUYXJnZXRzRm9yTXVsdGlWaWV3TW9kZUNoYW5nZSgpO1xuICAgIHRoaXMuX19wcmVwYXJlVGVtcG9yYWxBQUZyYW1lKCk7XG4gICAgdGhpcy5fX2RyYXdGdW5jISh0aGlzLl9fZnJhbWUhKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgaXMgZW5hYmxlZCAocmVxdWVzdGVkIGluIHNldHVwIGFuZCBzdXBwb3J0ZWQgYnkgdGhlIGN1cnJlbnQgcmVuZGVyIHRhcmdldHMpLlxuICAgKi9cbiAgZ2V0IGlzVGVtcG9yYWxBQSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX3RlbXBvcmFsQUEgIT0gbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBEaXNjYXJkcyB0aGUgYWNjdW11bGF0ZWQgaGlzdG9yeSBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nLCBzbyB0aGF0IHRoZSBuZXh0IGZyYW1lIGRvZXMgbm90IGJsZW5kIHdpdGggdGhlXG4gICAqIHByZXZpb3VzIGZyYW1lcy4gQ2FsbCBpdCB3aGVuIHRoZSB2aWV3IGNoYW5nZXMgZGlzY29udGludW91c2x5IChlLmcuIGEgY2FtZXJhIGN1dCkuXG4gICAqL1xuICByZXNldFRlbXBvcmFsQUFIaXN0b3J5KCkge1xuICAgIHRoaXMuX190ZW1wb3JhbEFBPy5yZXNldEhpc3RvcnkoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgd2VpZ2h0IG9mIHRoZSBjdXJyZW50IGZyYW1lIGluIHRoZSB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nIGJsZW5kIGZvciBwaXhlbHMgdGhhdCBtb3ZlIGJ5IGEgcGl4ZWwgcGVyIGZyYW1lXG4gICAqIG9yIG1vcmUgKDAtMSwgZGVmYXVsdCAwLjEpLiBMYXJnZXIgdmFsdWVzIHJlYWN0IGZhc3RlciB0byBjaGFuZ2VzIGFuZCBzbW9vdGggbGVzcy5cbiAgICovXG4gIHNldCB0ZW1wb3JhbEFBQ3VycmVudEZyYW1lV2VpZ2h0KHdlaWdodDogbnVtYmVyKSB7XG4gICAgaWYgKHRoaXMuX190ZW1wb3JhbEFBICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX190ZW1wb3JhbEFBLmN1cnJlbnRGcmFtZVdlaWdodCA9IHdlaWdodDtcbiAgICB9XG4gIH1cblxuICBnZXQgdGVtcG9yYWxBQUN1cnJlbnRGcmFtZVdlaWdodCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fdGVtcG9yYWxBQT8uY3VycmVudEZyYW1lV2VpZ2h0ID8/IDAuMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgd2VpZ2h0IG9mIHRoZSBjdXJyZW50IGZyYW1lIGluIHRoZSB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nIGJsZW5kIGZvciBwaXhlbHMgdGhhdCBkbyBub3QgbW92ZSAoMC0xLCBkZWZhdWx0XG4gICAqIDAuMDQpLiBTbWFsbGVyIHZhbHVlcyBhdmVyYWdlIG1vcmUgZnJhbWVzIG9mIHRoZSBqaXR0ZXIgc2VxdWVuY2UsIHdoaWNoIHN0ZWFkaWVzIHRoZSBlZGdlcyBvZiBzdGlsbCBpbWFnZXM7XG4gICAqIHNsb3dlciBwaXhlbHMgaW50ZXJwb2xhdGUgYmV0d2VlbiB0aGlzIHdlaWdodCBhbmQge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS50ZW1wb3JhbEFBQ3VycmVudEZyYW1lV2VpZ2h0fS5cbiAgICovXG4gIHNldCB0ZW1wb3JhbEFBU3RhdGljRnJhbWVXZWlnaHQod2VpZ2h0OiBudW1iZXIpIHtcbiAgICBpZiAodGhpcy5fX3RlbXBvcmFsQUEgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3RlbXBvcmFsQUEuc3RhdGljRnJhbWVXZWlnaHQgPSB3ZWlnaHQ7XG4gICAgfVxuICB9XG5cbiAgZ2V0IHRlbXBvcmFsQUFTdGF0aWNGcmFtZVdlaWdodCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fdGVtcG9yYWxBQT8uc3RhdGljRnJhbWVXZWlnaHQgPz8gMC4wNDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBzaXplIG9mIHRoZSB2YXJpYW5jZSBjbGlwcGluZyBib3ggb2YgdGhlIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgaGlzdG9yeSBpbiBzdGFuZGFyZCBkZXZpYXRpb25zXG4gICAqIChkZWZhdWx0IDEpLiBBIGxhcmdlIHZhbHVlIGVmZmVjdGl2ZWx5IGRpc2FibGVzIHRoZSBjbGlwcGluZywgd2hpY2ggbWFrZXMgd3JvbmcgbW90aW9uIHZlY3RvcnMgdmlzaWJsZSBhc1xuICAgKiB0cmFpbHMuIEZvciBkZWJ1Z2dpbmcuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3NldFRlbXBvcmFsQUFWYXJpYW5jZUNsaXBHYW1tYShnYW1tYTogbnVtYmVyKSB7XG4gICAgaWYgKHRoaXMuX190ZW1wb3JhbEFBICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX190ZW1wb3JhbEFBLnZhcmlhbmNlQ2xpcEdhbW1hID0gZ2FtbWE7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEppdHRlcnMgdGhlIGNhbWVyYSBhbmQga2VlcHMgdGhlIHByZXZpb3VzIGZyYW1lIHN0YXRlIGZvciB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nLiBSdW5zIGJlZm9yZSBFbmdpbmUucHJvY2Vzcy5cbiAgICovXG4gIHByaXZhdGUgX19wcmVwYXJlVGVtcG9yYWxBQUZyYW1lKCkge1xuICAgIGlmICh0aGlzLl9fdGVtcG9yYWxBQSA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHJlbmRlclBhc3NlcyA9IHRoaXMuX19leHByZXNzaW9ucy5mbGF0TWFwKGV4cHJlc3Npb24gPT4gZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpO1xuICAgIHRoaXMuX190ZW1wb3JhbEFBLnByZXBhcmVGcmFtZShfZ2V0VGVtcG9yYWxBQUNhbWVyYSh0aGlzLl9fZW5naW5lLCByZW5kZXJQYXNzZXMpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXF1ZXN0cyBhIHJlZnJlc2ggb2YgdGhlIHNoYWRvdyBtYXAgZXhwcmVzc2lvbnMgb24gdGhlIG5leHQgZnJhbWUuXG4gICAqIFRoaXMgaXMgdXNlZnVsIHdoZW4gbWF0ZXJpYWxzIHdpdGggc2hhZG93IHN1cHBvcnQgaGF2ZSBiZWVuIGNoYW5nZWQgb3IgYWRkZWRcbiAgICogKGUuZy4sIGFwcGx5aW5nIGEgc2hhZGVyIHdpdGggQ2xhc3NpY1NoYWRlciBub2RlKS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogV2hlbiBhIG5ldyBtYXRlcmlhbCB3aXRoIHNoYWRvdyBzdXBwb3J0IGlzIGFwcGxpZWQsIHRoaXMgbWV0aG9kIHNob3VsZCBiZSBjYWxsZWRcbiAgICogdG8gZW5zdXJlIHRoZSBzaGFkb3cgdGV4dHVyZXMgYXJlIHByb3Blcmx5IHNldCBvbiB0aGUgbmV3IG1hdGVyaWFsLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIEFmdGVyIGNoYW5naW5nIGEgbWF0ZXJpYWwgdG8gb25lIHdpdGggc2hhZG93IHN1cHBvcnRcbiAgICogcGlwZWxpbmUuc2V0TmVlZHNTaGFkb3dNYXBSZWZyZXNoKCk7XG4gICAqIGBgYFxuICAgKi9cbiAgc2V0TmVlZHNTaGFkb3dNYXBSZWZyZXNoKCkge1xuICAgIHRoaXMuX19zaGFkb3dTeXN0ZW0/LnNldE5lZWRzUmVmcmVzaCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlc2l6ZXMgdGhlIHJlbmRlcmluZyBwaXBlbGluZSB0byBtYXRjaCBuZXcgY2FudmFzIGRpbWVuc2lvbnMuXG4gICAqXG4gICAqIEBwYXJhbSB3aWR0aCAtIE5ldyB3aWR0aCBvZiB0aGUgcmVuZGVyaW5nIGNhbnZhc1xuICAgKiBAcGFyYW0gaGVpZ2h0IC0gTmV3IGhlaWdodCBvZiB0aGUgcmVuZGVyaW5nIGNhbnZhc1xuICAgKiBAcmV0dXJucyBBIFJlc3VsdCBpbmRpY2F0aW5nIHN1Y2Nlc3Mgb3IgZmFpbHVyZSBvZiB0aGUgcmVzaXplIG9wZXJhdGlvblxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIGNhbnZhcyByZXNpemluZyBieSBkZXN0cm95aW5nIGV4aXN0aW5nIHJlc291cmNlcyBhbmQgcmVjcmVhdGluZ1xuICAgKiB0aGVtIHdpdGggdGhlIG5ldyBkaW1lbnNpb25zLiBJdCBhdXRvbWF0aWNhbGx5IGhhbmRsZXMgV2ViWFIgY2FudmFzIHNpemluZyB3aGVuXG4gICAqIGluIFZSIG1vZGUuXG4gICAqXG4gICAqIFRoZSBtZXRob2QgcHJlc2VydmVzIGFsbCBjdXJyZW50IHBpcGVsaW5lIHNldHRpbmdzIChzaGFkb3csIGJsb29tLCBldGMuKSBkdXJpbmcgcmVzaXplLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdyZXNpemUnLCAoKSA9PiB7XG4gICAqICAgY29uc3QgcmVzdWx0ID0gcGlwZWxpbmUucmVzaXplKHdpbmRvdy5pbm5lcldpZHRoLCB3aW5kb3cuaW5uZXJIZWlnaHQpO1xuICAgKiAgIGlmIChyZXN1bHQuaXNFcnIoKSkge1xuICAgKiAgICAgY29uc29sZS5lcnJvcignUmVzaXplIGZhaWxlZDonLCByZXN1bHQuZ2V0RXJyKCkpO1xuICAgKiAgIH1cbiAgICogfSk7XG4gICAqIGBgYFxuICAgKi9cbiAgcmVzaXplKHdpZHRoOiBTaXplLCBoZWlnaHQ6IFNpemUpIHtcbiAgICBpZiAodGhpcy5fX2ZyYW1lID09IG51bGwpIHtcbiAgICAgIHJldHVybiBuZXcgRXJyKHtcbiAgICAgICAgbWVzc2FnZTogJ25vdCBpbml0aWFsaXplZC4nLFxuICAgICAgICBlcnJvcjogdW5kZWZpbmVkLFxuICAgICAgfSk7XG4gICAgfVxuICAgIC8vIFJlYWQgb24gdXNlOiB0aGUgWFIgc3VwcG9ydCBtYXkgYmUgZW5hYmxlZCBhZnRlciB0aGUgcGlwZWxpbmUgd2FzIHNldCB1cCAoZW5naW5lLmVuYWJsZVhSKCkpLlxuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgaWYgKElzLmV4aXN0KHdlYlhSU3lzdGVtKSAmJiB3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUpIHtcbiAgICAgIHdpZHRoID0gd2ViWFJTeXN0ZW0uZ2V0Q2FudmFzV2lkdGhGb3JWcigpO1xuICAgICAgaGVpZ2h0ID0gd2ViWFJTeXN0ZW0uZ2V0Q2FudmFzSGVpZ2h0Rm9yVnIoKTtcbiAgICB9XG5cbiAgICBpZiAod2lkdGggPD0gMCB8fCBoZWlnaHQgPD0gMCkge1xuICAgICAgbGV0IGZhbGxiYWNrV2lkdGggPSB0aGlzLl9fd2lkdGg7XG4gICAgICBsZXQgZmFsbGJhY2tIZWlnaHQgPSB0aGlzLl9faGVpZ2h0O1xuICAgICAgaWYgKGZhbGxiYWNrV2lkdGggPD0gMCB8fCBmYWxsYmFja0hlaWdodCA8PSAwKSB7XG4gICAgICAgIGNvbnN0IFtjdXJyZW50V2lkdGgsIGN1cnJlbnRIZWlnaHRdID0gdGhpcy5fX2VuZ2luZS5nZXRDYW52YXNTaXplKCk7XG4gICAgICAgIGZhbGxiYWNrV2lkdGggPSBjdXJyZW50V2lkdGg7XG4gICAgICAgIGZhbGxiYWNrSGVpZ2h0ID0gY3VycmVudEhlaWdodDtcbiAgICAgIH1cbiAgICAgIGlmIChmYWxsYmFja1dpZHRoIDw9IDAgfHwgZmFsbGJhY2tIZWlnaHQgPD0gMCkge1xuICAgICAgICBmYWxsYmFja1dpZHRoID0gMTtcbiAgICAgICAgZmFsbGJhY2tIZWlnaHQgPSAxO1xuICAgICAgfVxuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihcbiAgICAgICAgYEZvcndhcmRSZW5kZXJQaXBlbGluZS5yZXNpemUgcmVjZWl2ZWQgbm9uLXBvc2l0aXZlIGRpbWVuc2lvbnMgKCR7d2lkdGh9eCR7aGVpZ2h0fSkuIEZhbGxpbmcgYmFjayB0byAke2ZhbGxiYWNrV2lkdGh9eCR7ZmFsbGJhY2tIZWlnaHR9LmBcbiAgICAgICk7XG4gICAgICB3aWR0aCA9IGZhbGxiYWNrV2lkdGg7XG4gICAgICBoZWlnaHQgPSBmYWxsYmFja0hlaWdodDtcbiAgICB9XG5cbiAgICAvLyBQcmVzZXJ2ZSByYXltYXJjaGluZyBtYXRlcmlhbCBiZWZvcmUgZGVzdHJveWluZyByZXNvdXJjZXNcbiAgICBjb25zdCBzYXZlZFJheW1hcmNoaW5nTWF0ZXJpYWwgPSB0aGlzLmdldFJheW1hcmNoaW5nTWF0ZXJpYWwoKTtcblxuICAgIHRoaXMuX19lbmdpbmUucmVzaXplQ2FudmFzKHdpZHRoLCBoZWlnaHQpO1xuXG4gICAgdGhpcy5fX2Rlc3Ryb3lSZXNvdXJjZXMoKTtcbiAgICB0aGlzLnNldHVwKHdpZHRoLCBoZWlnaHQsIHtcbiAgICAgIGlzU2hhZG93OiB0aGlzLl9faXNTaGFkb3csXG4gICAgICBpc0Jsb29tOiB0aGlzLl9faXNCbG9vbSxcbiAgICAgIHNoYWRvd01hcFNpemU6IHRoaXMuX19zaGFkb3dNYXBTaXplLFxuICAgICAgaXNTaW1wbGU6IHRoaXMuX19pc1NpbXBsZSxcbiAgICAgIGlzVGVtcG9yYWxBQTogdGhpcy5fX2lzVGVtcG9yYWxBQSxcbiAgICB9KTtcblxuICAgIC8vIFJlc3RvcmUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgYWZ0ZXIgc2V0dXBcbiAgICBpZiAoc2F2ZWRSYXltYXJjaGluZ01hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIHRoaXMuc2V0UmF5bWFyY2hpbmdNYXRlcmlhbChzYXZlZFJheW1hcmNoaW5nTWF0ZXJpYWwpO1xuICAgIH1cblxuICAgIHJldHVybiBuZXcgT2soKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBJQkwgKEltYWdlLUJhc2VkIExpZ2h0aW5nKSBjdWJlIHRleHR1cmVzIGZvciByZWFsaXN0aWMgbGlnaHRpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBkaWZmdXNlIC0gRGlmZnVzZSBJQkwgY3ViZSB0ZXh0dXJlIGZvciBhbWJpZW50IGxpZ2h0aW5nXG4gICAqIEBwYXJhbSBzcGVjdWxhciAtIFNwZWN1bGFyIElCTCBjdWJlIHRleHR1cmUgZm9yIHJlZmxlY3Rpb25zXG4gICAqIEBwYXJhbSBzaGVlbiAtIE9wdGlvbmFsIHNoZWVuIElCTCBjdWJlIHRleHR1cmUgZm9yIGZhYnJpYy1saWtlIG1hdGVyaWFsc1xuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBJQkwgdGV4dHVyZXMgcHJvdmlkZSByZWFsaXN0aWMgbGlnaHRpbmcgYnkgdXNpbmcgcHJlLWNvbXB1dGVkIGVudmlyb25tZW50IG1hcHMuXG4gICAqIFRoZSBkaWZmdXNlIHRleHR1cmUgcHJvdmlkZXMgYW1iaWVudCBsaWdodGluZywgd2hpbGUgdGhlIHNwZWN1bGFyIHRleHR1cmUgcHJvdmlkZXNcbiAgICogcmVmbGVjdGlvbnMgYW5kIHNwZWN1bGFyIGhpZ2hsaWdodHMuXG4gICAqXG4gICAqIFRoZSBzaGVlbiB0ZXh0dXJlIGlzIG9wdGlvbmFsIGFuZCB1c2VkIGZvciBtYXRlcmlhbHMgd2l0aCBmYWJyaWMtbGlrZSBwcm9wZXJ0aWVzLiBPbWl0dGluZyBpdCBjbGVhcnNcbiAgICogYSBwcmV2aW91c2x5IHNldCBzaGVlbiB0ZXh0dXJlLCBzbyBzd2l0Y2hpbmcgdG8gYW4gSUJMIHdpdGhvdXQgc2hlZW4gZmFsbHMgYmFjayB0byB0aGUgc3BlY3VsYXIgY3ViZS5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCBkaWZmdXNlQ3ViZSA9IG5ldyBSbi5DdWJlVGV4dHVyZSgpO1xuICAgKiBkaWZmdXNlQ3ViZS5iYXNlVXJpVG9Mb2FkID0gJy4vYXNzZXRzL2libC9kaWZmdXNlL2RpZmZ1c2UnO1xuICAgKiBkaWZmdXNlQ3ViZS5oZHJpRm9ybWF0ID0gUm4uSGRyaUZvcm1hdC5SR0JFX1BORztcbiAgICpcbiAgICogY29uc3Qgc3BlY3VsYXJDdWJlID0gbmV3IFJuLkN1YmVUZXh0dXJlKCk7XG4gICAqIHNwZWN1bGFyQ3ViZS5iYXNlVXJpVG9Mb2FkID0gJy4vYXNzZXRzL2libC9zcGVjdWxhci9zcGVjdWxhcic7XG4gICAqIHNwZWN1bGFyQ3ViZS5oZHJpRm9ybWF0ID0gUm4uSGRyaUZvcm1hdC5SR0JFX1BORztcbiAgICogc3BlY3VsYXJDdWJlLm1pcG1hcExldmVsTnVtYmVyID0gMTA7XG4gICAqXG4gICAqIHBpcGVsaW5lLnNldElCTFRleHR1cmVzKGRpZmZ1c2VDdWJlLCBzcGVjdWxhckN1YmUpO1xuICAgKiBgYGBcbiAgICovXG4gIHNldElCTFRleHR1cmVzKGRpZmZ1c2U6IEN1YmVUZXh0dXJlLCBzcGVjdWxhcjogQ3ViZVRleHR1cmUsIHNoZWVuPzogQ3ViZVRleHR1cmUpIHtcbiAgICB0aGlzLl9fZW52aXJvbm1lbnQuc2V0Q3ViZU1hcHMoZGlmZnVzZSwgc3BlY3VsYXIsIHNoZWVuKTtcblxuICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5pdGlhbCBleHByZXNzaW9uIHVzZWQgZm9yIGJ1ZmZlciBjbGVhcmluZyBhbmQgc2V0dXAuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBpbml0aWFsIGV4cHJlc3Npb24sIG9yIHVuZGVmaW5lZCBpZiBub3QgYXZhaWxhYmxlXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoZSBpbml0aWFsIGV4cHJlc3Npb24gaXMgYXV0b21hdGljYWxseSBjcmVhdGVkIGR1cmluZyBzZXR1cCBhbmQgaGFuZGxlc1xuICAgKiBjbGVhcmluZyBvZiBjb2xvciBhbmQgZGVwdGggYnVmZmVycyBiZWZvcmUgbWFpbiByZW5kZXJpbmcgYmVnaW5zLlxuICAgKi9cbiAgZ2V0SW5pdGlhbEV4cHJlc3Npb24oKTogRXhwcmVzc2lvbiB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19pbml0aWFsRXhwcmVzc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBtYXRlcmlhbCB1c2VkIHRvIGRyYXcgdGhlIHNjcmVlbi1zcGFjZSBiYWNrZ3JvdW5kLlxuICAgKlxuICAgKiBUaGUgbWF0ZXJpYWwgaXMgcmVuZGVyZWQgYnkgYSBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzICh0eXBpY2FsbHkgY3JlYXRlZCB3aXRoXG4gICAqIGBjcmVhdGVFbnZDb25zdGFudFNjcmVlblNwYWNlTWF0ZXJpYWxgKSBiZWZvcmUgdGhlIHNoYWRvdywgcmF5bWFyY2hpbmcgYW5kIG9wYXF1ZVxuICAgKiBleHByZXNzaW9ucy4gVGhlIHBhc3MgaGFzIGRlcHRoIHRlc3QgYW5kIGRlcHRoIHdyaXRlIGRpc2FibGVkLCBzbyB0aGUgYmFja2dyb3VuZFxuICAgKiBuZXZlciBvY2NsdWRlcyBzY2VuZSBvYmplY3RzIGFuZCBkb2VzIG5vdCBkZXBlbmQgb24gdGhlIGNhbWVyYSdzIG5lYXIgLyBmYXIgcGxhbmVzLFxuICAgKiBmcnVzdHVtIGN1bGxpbmcgb3IgYW55IG1lc2ggc2NhbGUuXG4gICAqXG4gICAqIFRoZSBtYXRlcmlhbCBjYW4gYmUgc2V0IGJlZm9yZSBvciBhZnRlciBgc2V0dXAoKWAuIENhbGwge0BsaW5rIHJlbW92ZUJhY2tncm91bmRNYXRlcmlhbH1cbiAgICogdG8gc3RvcCBkcmF3aW5nIHRoZSBiYWNrZ3JvdW5kLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgYmFja2dyb3VuZCBtYXRlcmlhbFxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0c1xuICAgKiBjb25zdCBiYWNrZ3JvdW5kTWF0ZXJpYWwgPSBSbi5NYXRlcmlhbEhlbHBlci5jcmVhdGVFbnZDb25zdGFudFNjcmVlblNwYWNlTWF0ZXJpYWwoZW5naW5lKTtcbiAgICogYmFja2dyb3VuZE1hdGVyaWFsLnBhcmFtcy5jb2xvckVudlRleHR1cmUgPSB7IHRleHR1cmU6IGVudmlyb25tZW50Q3ViZVRleHR1cmUsIHNhbXBsZXIgfTtcbiAgICogcGlwZWxpbmUuc2V0QmFja2dyb3VuZE1hdGVyaWFsKGJhY2tncm91bmRNYXRlcmlhbCk7XG4gICAqIGBgYFxuICAgKi9cbiAgcHVibGljIHNldEJhY2tncm91bmRNYXRlcmlhbChtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICB0aGlzLl9fYmFja2dyb3VuZE1hdGVyaWFsID0gbWF0ZXJpYWw7XG4gICAgdGhpcy5fX2JhY2tncm91bmRSZW5kZXJQYXNzPy5zZXRCdWZmZXJMZXNzRnVsbFNjcmVlblJlbmRlcmluZyhtYXRlcmlhbCk7XG4gICAgaWYgKHRoaXMuX19mcmFtZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYXRlcmlhbCB1c2VkIHRvIGRyYXcgdGhlIHNjcmVlbi1zcGFjZSBiYWNrZ3JvdW5kLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgYmFja2dyb3VuZCBtYXRlcmlhbCwgb3IgdW5kZWZpbmVkIHdoZW4gbm8gYmFja2dyb3VuZCBpcyBkcmF3blxuICAgKi9cbiAgcHVibGljIGdldEJhY2tncm91bmRNYXRlcmlhbCgpOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19iYWNrZ3JvdW5kTWF0ZXJpYWw7XG4gIH1cblxuICAvKipcbiAgICogU3RvcHMgZHJhd2luZyB0aGUgc2NyZWVuLXNwYWNlIGJhY2tncm91bmQuXG4gICAqXG4gICAqIFRoZSBtYXRlcmlhbCBpdHNlbGYgaXMgbm90IGRlc3Ryb3llZDsgdGhlIGNhbGxlciBrZWVwcyBvd25lcnNoaXAgb2YgaXQuXG4gICAqL1xuICBwdWJsaWMgcmVtb3ZlQmFja2dyb3VuZE1hdGVyaWFsKCkge1xuICAgIHRoaXMuX19iYWNrZ3JvdW5kTWF0ZXJpYWwgPSB1bmRlZmluZWQ7XG4gICAgaWYgKHRoaXMuX19mcmFtZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB0b25lIG1hcHBpbmcgZXhwcmVzc2lvbiB1c2VkIGZvciBIRFIgdG8gTERSIGNvbnZlcnNpb24uXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSB0b25lIG1hcHBpbmcgZXhwcmVzc2lvbiwgb3IgdW5kZWZpbmVkIGlmIG5vdCBhdmFpbGFibGVcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhlIHRvbmUgbWFwcGluZyBleHByZXNzaW9uIGlzIGNyZWF0ZWQgZHVyaW5nIHNldHVwIHdoZW4gbm90IGluIHNpbXBsZSBtb2RlLlxuICAgKiBJdCBoYW5kbGVzIHRoZSBjb252ZXJzaW9uIGZyb20gaGlnaCBkeW5hbWljIHJhbmdlIHJlbmRlcmluZyB0byBsb3cgZHluYW1pYyByYW5nZVxuICAgKiBvdXRwdXQgc3VpdGFibGUgZm9yIGRpc3BsYXkgZGV2aWNlcy5cbiAgICovXG4gIGdldFRvbmVNYXBwaW5nRXhwcmVzc2lvbigpOiBFeHByZXNzaW9uIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3RvbmVNYXBwaW5nRXhwcmVzc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjb250cmlidXRpb24gZmFjdG9yIGZvciBkaWZmdXNlIElCTCBsaWdodGluZy5cbiAgICpcbiAgICogQHBhcmFtIHZhbHVlIC0gQ29udHJpYnV0aW9uIGZhY3RvciAoMC4wIHRvIDEuMCBvciBoaWdoZXIgZm9yIG92ZXItZXhwb3N1cmUgZWZmZWN0cylcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgY29udHJvbHMgaG93IG11Y2ggdGhlIGRpZmZ1c2UgSUJMIHRleHR1cmUgY29udHJpYnV0ZXMgdG8gdGhlIGZpbmFsIGxpZ2h0aW5nLlxuICAgKiBBIHZhbHVlIG9mIDAuMCBkaXNhYmxlcyBkaWZmdXNlIElCTCwgd2hpbGUgMS4wIHByb3ZpZGVzIGZ1bGwgY29udHJpYnV0aW9uLlxuICAgKiBWYWx1ZXMgZ3JlYXRlciB0aGFuIDEuMCBjYW4gYmUgdXNlZCBmb3IgYXJ0aXN0aWMgb3Zlci1leHBvc3VyZSBlZmZlY3RzLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIFJlZHVjZSBhbWJpZW50IGxpZ2h0aW5nXG4gICAqIHBpcGVsaW5lLnNldERpZmZ1c2VJQkxDb250cmlidXRpb24oMC41KTtcbiAgICpcbiAgICogLy8gRGlzYWJsZSBkaWZmdXNlIElCTFxuICAgKiBwaXBlbGluZS5zZXREaWZmdXNlSUJMQ29udHJpYnV0aW9uKDAuMCk7XG4gICAqXG4gICAqIC8vIE92ZXItZXhwb3NlIGZvciBhcnRpc3RpYyBlZmZlY3RcbiAgICogcGlwZWxpbmUuc2V0RGlmZnVzZUlCTENvbnRyaWJ1dGlvbigyLjApO1xuICAgKiBgYGBcbiAgICovXG4gIHNldERpZmZ1c2VJQkxDb250cmlidXRpb24odmFsdWU6IG51bWJlcikge1xuICAgIHRoaXMuX19lbnZpcm9ubWVudC5kaWZmdXNlQ29udHJpYnV0aW9uID0gdmFsdWU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY29udHJpYnV0aW9uIGZhY3RvciBmb3Igc3BlY3VsYXIgSUJMIHJlZmxlY3Rpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gdmFsdWUgLSBDb250cmlidXRpb24gZmFjdG9yICgwLjAgdG8gMS4wIG9yIGhpZ2hlciBmb3Igb3Zlci1leHBvc3VyZSBlZmZlY3RzKVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBjb250cm9scyBob3cgbXVjaCB0aGUgc3BlY3VsYXIgSUJMIHRleHR1cmUgY29udHJpYnV0ZXMgdG8gcmVmbGVjdGlvbnNcbiAgICogYW5kIHNwZWN1bGFyIGhpZ2hsaWdodHMuIEEgdmFsdWUgb2YgMC4wIGRpc2FibGVzIHNwZWN1bGFyIElCTCwgd2hpbGUgMS4wIHByb3ZpZGVzXG4gICAqIGZ1bGwgY29udHJpYnV0aW9uLiBWYWx1ZXMgZ3JlYXRlciB0aGFuIDEuMCBjYW4gY3JlYXRlIG92ZXItZXhwb3NlZCByZWZsZWN0aW9ucy5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiAvLyBTdWJ0bGUgcmVmbGVjdGlvbnNcbiAgICogcGlwZWxpbmUuc2V0U3BlY3VsYXJJQkxDb250cmlidXRpb24oMC4zKTtcbiAgICpcbiAgICogLy8gTm8gcmVmbGVjdGlvbnNcbiAgICogcGlwZWxpbmUuc2V0U3BlY3VsYXJJQkxDb250cmlidXRpb24oMC4wKTtcbiAgICpcbiAgICogLy8gRW5oYW5jZWQgcmVmbGVjdGlvbnNcbiAgICogcGlwZWxpbmUuc2V0U3BlY3VsYXJJQkxDb250cmlidXRpb24oMS41KTtcbiAgICogYGBgXG4gICAqL1xuICBzZXRTcGVjdWxhcklCTENvbnRyaWJ1dGlvbih2YWx1ZTogbnVtYmVyKSB7XG4gICAgdGhpcy5fX2Vudmlyb25tZW50LnNwZWN1bGFyQ29udHJpYnV0aW9uID0gdmFsdWU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcm90YXRpb24gb2YgdGhlIElCTCBlbnZpcm9ubWVudCBpbiByYWRpYW5zLlxuICAgKlxuICAgKiBAcGFyYW0gcmFkaWFuIC0gUm90YXRpb24gYW5nbGUgaW4gcmFkaWFuc1xuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBhbGxvd3Mgcm90YXRpbmcgdGhlIElCTCBlbnZpcm9ubWVudCB0byBtYXRjaCB0aGUgZGVzaXJlZCBsaWdodGluZ1xuICAgKiBkaXJlY3Rpb24uIFRoaXMgaXMgdXNlZnVsIHdoZW4gdGhlIElCTCBkb2Vzbid0IGFsaWduIHdpdGggdGhlIHNjZW5lJ3MgbGlnaHRpbmdcbiAgICogcmVxdWlyZW1lbnRzIG9yIGZvciBhcnRpc3RpYyBjb250cm9sIG92ZXIgdGhlIGVudmlyb25tZW50IGxpZ2h0aW5nLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIFJvdGF0ZSBJQkwgYnkgOTAgZGVncmVlc1xuICAgKiBwaXBlbGluZS5zZXRJQkxSb3RhdGlvbihNYXRoLlBJIC8gMik7XG4gICAqXG4gICAqIC8vIFJvdGF0ZSBJQkwgYnkgMTgwIGRlZ3JlZXNcbiAgICogcGlwZWxpbmUuc2V0SUJMUm90YXRpb24oTWF0aC5QSSk7XG4gICAqXG4gICAqIC8vIEFuaW1hdGUgSUJMIHJvdGF0aW9uXG4gICAqIGxldCByb3RhdGlvbiA9IDA7XG4gICAqIHNldEludGVydmFsKCgpID0+IHtcbiAgICogICByb3RhdGlvbiArPSAwLjAxO1xuICAgKiAgIHBpcGVsaW5lLnNldElCTFJvdGF0aW9uKHJvdGF0aW9uKTtcbiAgICogfSwgMTYpO1xuICAgKiBgYGBcbiAgICovXG4gIHNldElCTFJvdGF0aW9uKHJhZGlhbjogbnVtYmVyKSB7XG4gICAgdGhpcy5fX2Vudmlyb25tZW50LnJvdGF0aW9uID0gcmFkaWFuO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCB0byBjb25maWd1cmUgZXhwcmVzc2lvbnMgZm9yIG9wYXF1ZSBhbmQgYmxlbmRlZCByZW5kZXJpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBleHByZXNzaW9ucyAtIEFycmF5IG9mIGV4cHJlc3Npb25zIHRvIGNvbmZpZ3VyZVxuICAgKiBAcGFyYW0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb3B0aW9uc1xuICAgKiBAcGFyYW0gb3B0aW9ucy5pc1RyYW5zbWlzc2lvbiAtIFdoZXRoZXIgdHJhbnNtaXNzaW9uIHJlbmRlcmluZyBpcyBlbmFibGVkXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldEV4cHJlc3Npb25zSW5uZXIoXG4gICAgZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSxcbiAgICBvcHRpb25zOiB7XG4gICAgICBpc1RyYW5zbWlzc2lvbjogYm9vbGVhbjtcbiAgICB9ID0ge1xuICAgICAgaXNUcmFuc21pc3Npb246IHRydWUsXG4gICAgfVxuICApIHtcbiAgICBmb3IgKGNvbnN0IGV4cHJlc3Npb24gb2YgZXhwcmVzc2lvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgcnAgb2YgZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgcnAuc2V0VG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzKHRydWUpO1xuICAgICAgICBycC5zZXRUb1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXModHJ1ZSk7XG4gICAgICAgIHJwLnNldFRvUmVuZGVyQmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcyh0cnVlKTtcbiAgICAgICAgaWYgKG9wdGlvbnMuaXNUcmFuc21pc3Npb24pIHtcbiAgICAgICAgICAvLyBpZiBvcHRpb25zLmlzVHJhbnNtaXNzaW9uIGlzIHRydWUsIHNldCB0b1JlbmRlclRyYW5zcGFyZW50UHJpbWl0aXZlcyB0byBmYWxzZSxcbiAgICAgICAgICAvLyBiZWNhdXNlIHRyYW5zcGFyZW50IHByaW1pdGl2ZXMgYXJlIHJlbmRlcmVkIGluIGxhdGVyIGV4cHJlc3Npb24uXG4gICAgICAgICAgcnAuc2V0VG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXMoZmFsc2UpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIC8vIGlmIG9wdGlvbnMuaXNUcmFuc21pc3Npb24gaXMgZmFsc2UsIHNldCB0b1JlbmRlclRyYW5zcGFyZW50UHJpbWl0aXZlcyB0byB0cnVlLlxuICAgICAgICAgIC8vIGJlY2F1c2UgdHJhbnNwYXJlbnQgcHJpbWl0aXZlcyBhcmUgcmVuZGVyZWQgaW4gdGhpcyBleHByZXNzaW9uIGFzIHdlbGwgYXMgb3BhcXVlIHByaW1pdGl2ZXMuXG4gICAgICAgICAgcnAuc2V0VG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXModHJ1ZSk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBjbGVhcmluZyBkZXB0aCBpcyBkb25lIGluIGluaXRpYWwgZXhwcmVzc2lvbi4gc28gbm8gbmVlZCB0byBjbGVhciBkZXB0aCBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgICAgICBycC50b0NsZWFyRGVwdGhCdWZmZXIgPSBmYWxzZTtcbiAgICAgICAgaWYgKCF0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgICAgICBjb25zdCBtYWluRnJhbWVCdWZmZXIgPSB0aGlzLl9fZ2V0TWFpbkZyYW1lQnVmZmVyKCk7XG4gICAgICAgICAgaWYgKG1haW5GcmFtZUJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICAgICAgICBycC5zZXRGcmFtZWJ1ZmZlcihtYWluRnJhbWVCdWZmZXIpO1xuICAgICAgICAgICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgIT0gbnVsbCkge1xuICAgICAgICAgICAgICBycC5zZXRSZXNvbHZlRnJhbWVidWZmZXIodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSEpO1xuICAgICAgICAgICAgICBycC5zZXRSZXNvbHZlRnJhbWVidWZmZXIyKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UhKTtcbiAgICAgICAgICAgIH0gZWxzZSBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3ID09IG51bGwpIHtcbiAgICAgICAgICAgICAgLy8gTm8gTVNBQSAodGVtcG9yYWwgYW50aS1hbGlhc2luZyk6IHRoZSByZW5kZXIgdGFyZ2V0IGlzIGNvcGllZCBpbnRvIHRoZSBiYWNrIGJ1ZmZlciB0aGF0IHRoZVxuICAgICAgICAgICAgICAvLyB0cmFuc21pc3Npb24gcGFzcyBzYW1wbGVzLlxuICAgICAgICAgICAgICBycC5zZXRSZXNvbHZlRnJhbWVidWZmZXIodW5kZWZpbmVkKTtcbiAgICAgICAgICAgICAgcnAuc2V0UmVzb2x2ZUZyYW1lYnVmZmVyMih0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5fX2V4cHJlc3Npb25zID0gZXhwcmVzc2lvbnM7XG4gICAgdGhpcy5fX2Fzc2lnbkVudmlyb25tZW50KGV4cHJlc3Npb25zKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdG8gY29uZmlndXJlIGV4cHJlc3Npb25zIHNwZWNpZmljYWxseSBmb3IgdHJhbnNwYXJlbnQgb2JqZWN0IHRyYW5zbWlzc2lvbi5cbiAgICpcbiAgICogQHBhcmFtIGV4cHJlc3Npb25zIC0gQXJyYXkgb2YgZXhwcmVzc2lvbnMgdG8gY29uZmlndXJlIGZvciB0cmFuc21pc3Npb25cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2Qgc2V0cyB1cCBleHByZXNzaW9ucyBmb3IgcmVuZGVyaW5nIHRyYW5zcGFyZW50IG9iamVjdHMgd2l0aCB0cmFuc21pc3Npb25cbiAgICogZWZmZWN0cyBsaWtlIGdsYXNzIGFuZCB3YXRlci4gSXQgY29uZmlndXJlcyBiYWNrIGJ1ZmZlciBhY2Nlc3MgZm9yIHJlZnJhY3Rpb24gZWZmZWN0cy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0VHJhbnNwYXJlbnRFeHByZXNzaW9uc0ZvclRyYW5zbWlzc2lvbihleHByZXNzaW9uczogRXhwcmVzc2lvbltdKSB7XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIGV4cHJlc3Npb25zKSB7XG4gICAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnbW9kZWxUcmFuc3BhcmVudEZvclRyYW5zbWlzc2lvbicsIHRydWUpO1xuICAgICAgZm9yIChjb25zdCBycCBvZiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICBycC5zZXRUb1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMoZmFsc2UpOyAvLyBub3QgdG8gcmVuZGVyIG9wYXF1ZSBwcmltaXRpdmVzIGluIHRyYW5zbWlzc2lvbiBleHByZXNzaW9uLlxuICAgICAgICBycC5zZXRUb1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcyh0cnVlKTtcbiAgICAgICAgcnAuc2V0VG9SZW5kZXJCbGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzKGZhbHNlKTtcbiAgICAgICAgcnAuc2V0VG9SZW5kZXJCbGVuZFdpdGhvdXRaV3JpdGVQcmltaXRpdmVzKGZhbHNlKTtcbiAgICAgICAgcnAudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgICAgIC8vIFRoaXMgY2xvbmUgZHJhd3MgdHJhbnNsdWNlbnQgcHJpbWl0aXZlcyBvdmVyIHRoZSBhbHJlYWR5IHJlbmRlcmVkIG1haW4gaW1hZ2UsIGFuZCBpdFxuICAgICAgICAvLyByZW5kZXJzIGludG8gdGhlIG1haW4gZnJhbWVidWZmZXIsIHNvIGNsZWFyaW5nIHRoZSBjb2xvciBidWZmZXIgaGVyZSB3b3VsZCB3aXBlIHRoZVxuICAgICAgICAvLyBtYWluIHBhc3MuIFRoZSBjbGVhciBmbGFncyBhcmUgaW5oZXJpdGVkIGZyb20gdGhlIGFwcGxpY2F0aW9uJ3MgcmVuZGVyIHBhc3MuXG4gICAgICAgIHJwLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAgICAgICAvLyBycC5pc0RlcHRoVGVzdCA9IGZhbHNlO1xuICAgICAgICAvLyBycC5kZXB0aFdyaXRlTWFzayA9IGZhbHNlO1xuICAgICAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgICAgIHJwLnNldEZyYW1lYnVmZmVyKHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXIoKSEpO1xuICAgICAgICAgIC8vIFdpdGhvdXQgTVNBQSwgdGhlIG1haW4gcmVuZGVyIHRhcmdldCBpcyB0aGUgcmVzb2x2ZSB0YXJnZXQgaXRzZWxmLlxuICAgICAgICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNc2FhICE9IG51bGwpIHtcbiAgICAgICAgICAgIHJwLnNldFJlc29sdmVGcmFtZWJ1ZmZlcih0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlKTtcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgcnAuc2V0UmVzb2x2ZUZyYW1lYnVmZmVyKHVuZGVmaW5lZCk7XG4gICAgICAgICAgfVxuICAgICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJwLmVudGl0aWVzKSB7XG4gICAgICAgICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2hDb21wb25lbnQpKSB7XG4gICAgICAgICAgICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgICAgICAgICAgIGlmIChJcy5leGlzdChtZXNoKSkge1xuICAgICAgICAgICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTsgaSsrKSB7XG4gICAgICAgICAgICAgICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgICAgICAgICAgICAgc2V0UGFyYW1CeU5hbWUocHJpbWl0aXZlLm1hdGVyaWFsLCAnYmFja0J1ZmZlclRleHR1cmUnLCB7XG4gICAgICAgICAgICAgICAgICAgIHRleHR1cmU6IHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXJCYWNrQnVmZmVyKCkhLmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApISxcbiAgICAgICAgICAgICAgICAgICAgc2FtcGxlcjogdGhpcy5fX3NhbXBsZXJGb3JCYWNrQnVmZmVyISxcbiAgICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fdHJhbnNwYXJlbnRPbmx5RXhwcmVzc2lvbnMgPSBleHByZXNzaW9ucztcbiAgICB0aGlzLl9fYXNzaWduRW52aXJvbm1lbnQoZXhwcmVzc2lvbnMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlZnJlc2hlcyB0aGUgYmFjayBidWZmZXIgdGV4dHVyZSBvbiBhbGwgdHJhbnNwYXJlbnQgbWF0ZXJpYWxzLlxuICAgKiBUaGlzIGlzIHVzZWZ1bCB3aGVuIG1hdGVyaWFscyBhcmUgZHluYW1pY2FsbHkgY2hhbmdlZCBhbmQgbmVlZCB0byBoYXZlXG4gICAqIHRoZSBiYWNrIGJ1ZmZlciB0ZXh0dXJlIHJlLWFwcGxpZWQgZm9yIHRyYW5zbWlzc2lvbiByZW5kZXJpbmcuXG4gICAqXG4gICAqIENhbGwgdGhpcyBtZXRob2QgYWZ0ZXIgY2hhbmdpbmcgbWF0ZXJpYWxzIG9uIGVudGl0aWVzIHRoYXQgdXNlIHRyYW5zbWlzc2lvblxuICAgKiB0byBlbnN1cmUgdGhlIGJhY2sgYnVmZmVyIHRleHR1cmUgaXMgcHJvcGVybHkgc2V0LlxuICAgKi9cbiAgcHVibGljIHJlZnJlc2hCYWNrQnVmZmVyVGV4dHVyZU9uVHJhbnNwYXJlbnRNYXRlcmlhbHMoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBiYWNrQnVmZmVyVGV4dHVyZSA9IHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXJCYWNrQnVmZmVyKCk/LmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApO1xuICAgIGNvbnN0IHNhbXBsZXIgPSB0aGlzLl9fc2FtcGxlckZvckJhY2tCdWZmZXI7XG4gICAgaWYgKGJhY2tCdWZmZXJUZXh0dXJlID09IG51bGwgfHwgc2FtcGxlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGZvciAoY29uc3QgZXhwcmVzc2lvbiBvZiB0aGlzLl9fdHJhbnNwYXJlbnRPbmx5RXhwcmVzc2lvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgcnAgb2YgZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgZm9yIChjb25zdCBlbnRpdHkgb2YgcnAuZW50aXRpZXMpIHtcbiAgICAgICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgICAgIGlmIChJcy5leGlzdChtZXNoQ29tcG9uZW50KSkge1xuICAgICAgICAgICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaDtcbiAgICAgICAgICAgIGlmIChJcy5leGlzdChtZXNoKSkge1xuICAgICAgICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCk7IGkrKykge1xuICAgICAgICAgICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2guZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICAgICAgICAgICAgc2V0UGFyYW1CeU5hbWUocHJpbWl0aXZlLm1hdGVyaWFsLCAnYmFja0J1ZmZlclRleHR1cmUnLCB7XG4gICAgICAgICAgICAgICAgICB0ZXh0dXJlOiBiYWNrQnVmZmVyVGV4dHVyZSxcbiAgICAgICAgICAgICAgICAgIHNhbXBsZXI6IHNhbXBsZXIsXG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhbmQgY29uZmlndXJlcyB0aGUgaW5pdGlhbCBleHByZXNzaW9uIGZvciBidWZmZXIgY2xlYXJpbmcuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIGluaXRpYWwgZXhwcmVzc2lvblxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXR1cEluaXRpYWxFeHByZXNzaW9uKCkge1xuICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgIGV4cHJlc3Npb24udHJ5VG9TZXRVbmlxdWVOYW1lKCdJbml0aWFsJywgdHJ1ZSk7XG5cbiAgICAvLyByZW5kZXIgcGFzcyB0byBjbGVhciBidWZmZXJzIG9mIHJlbmRlciB0ZXh0dXJlXG4gICAgY29uc3QgaW5pdGlhbFJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICBpbml0aWFsUmVuZGVyUGFzcy5jbGVhckNvbG9yID0gVmVjdG9yNC5mcm9tQ29weUFycmF5NChbMC4wLCAwLjAsIDAuMCwgMC4wXSk7XG4gICAgaW5pdGlhbFJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyID0gdHJ1ZTtcbiAgICBpbml0aWFsUmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgPSB0cnVlO1xuICAgIGluaXRpYWxSZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIgPSB0cnVlO1xuICAgIGluaXRpYWxSZW5kZXJQYXNzLnRyeVRvU2V0VW5pcXVlTmFtZSgnSW5pdGlhbFJlbmRlclBhc3MnLCB0cnVlKTtcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbaW5pdGlhbFJlbmRlclBhc3NdKTtcblxuICAgIC8vIHJlbmRlciBwYXNzIHRvIGNsZWFyIGJ1ZmZlcnMgb2YgZnJhbWVidWZmZXJcbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgY29uc3QgaW5pdGlhbFJlbmRlclBhc3NGb3JGcmFtZUJ1ZmZlciA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgICAgaW5pdGlhbFJlbmRlclBhc3NGb3JGcmFtZUJ1ZmZlci5jbGVhckNvbG9yID0gVmVjdG9yNC5mcm9tQ29weUFycmF5NChbMC4wLCAwLjAsIDAuMCwgMC4wXSk7XG4gICAgICBpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IHRydWU7XG4gICAgICBpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IHRydWU7XG4gICAgICBpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyLnNldEZyYW1lYnVmZmVyKHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXIoKSEpO1xuICAgICAgaW5pdGlhbFJlbmRlclBhc3NGb3JGcmFtZUJ1ZmZlci50cnlUb1NldFVuaXF1ZU5hbWUoJ0luaXRpYWxSZW5kZXJQYXNzRm9yRnJhbWVCdWZmZXInLCB0cnVlKTtcbiAgICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyXSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIGV4cHJlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyByZW5kZXIgdGFyZ2V0cyBhbmQgZnJhbWUgYnVmZmVycyBiYXNlZCBvbiBjYW52YXMgZGltZW5zaW9ucyBhbmQgV2ViWFIgc3VwcG9ydC5cbiAgICpcbiAgICogQHBhcmFtIGNhbnZhc1dpZHRoIC0gV2lkdGggb2YgdGhlIGNhbnZhc1xuICAgKiBAcGFyYW0gY2FudmFzSGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSBjYW52YXNcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgYXV0b21hdGljYWxseSBkZXRlY3RzIFdlYlhSIG11bHRpLXZpZXcgc3VwcG9ydCBhbmQgY3JlYXRlcyBhcHByb3ByaWF0ZVxuICAgKiByZW5kZXIgdGFyZ2V0cy4gRm9yIFZSLCBpdCBjcmVhdGVzIHRleHR1cmUgYXJyYXlzIGZvciBtdWx0aS12aWV3IHJlbmRlcmluZy5cbiAgICogRm9yIHJlZ3VsYXIgcmVuZGVyaW5nLCBpdCBjcmVhdGVzIE1TQUEgZnJhbWUgYnVmZmVycyB3aXRoIHJlc29sdmUgdGFyZ2V0cy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fY3JlYXRlUmVuZGVyVGFyZ2V0cyhjYW52YXNXaWR0aDogbnVtYmVyLCBjYW52YXNIZWlnaHQ6IG51bWJlcikge1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgY29uc3QgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGlmIChcbiAgICAgIElzLmV4aXN0KHdlYlhSU3lzdGVtKSAmJlxuICAgICAgd2ViWFJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmXG4gICAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5pc1N1cHBvcnRNdWx0aVZpZXdWUlJlbmRlcmluZyh0aGlzLl9fZW5naW5lKVxuICAgICkge1xuICAgICAgY29uc3QgZnJhbWVidWZmZXJNdWx0aVZpZXcgPSBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyVGV4dHVyZUFycmF5Rm9yTXVsdGlWaWV3KHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgd2lkdGg6IGNhbnZhc1dpZHRoIC8gMixcbiAgICAgICAgaGVpZ2h0OiBjYW52YXNIZWlnaHQsXG4gICAgICAgIGFycmF5TGVuZ3RoOiAyLFxuICAgICAgICBsZXZlbDogMCxcbiAgICAgICAgaW50ZXJuYWxGb3JtYXQ6IHRoaXMuX19pc0Jsb29tID8gVGV4dHVyZUZvcm1hdC5SMTFGX0cxMUZfQjEwRiA6IFRleHR1cmVGb3JtYXQuUkdCQTgsXG4gICAgICAgIGZvcm1hdDogdGhpcy5fX2lzQmxvb20gPyBQaXhlbEZvcm1hdC5SR0IgOiBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgICB0eXBlOiB0aGlzLl9faXNCbG9vbSA/IENvbXBvbmVudFR5cGUuRmxvYXQgOiBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZSxcbiAgICAgIH0pO1xuICAgICAgZnJhbWVidWZmZXJNdWx0aVZpZXcudHJ5VG9TZXRVbmlxdWVOYW1lKCdGcmFtZWJ1ZmZlclRhcmdldE9mVG9uZU1hcHBpbmdNdWx0aVZpZXcnLCB0cnVlKTtcbiAgICAgIGNvbnN0IGZyYW1lYnVmZmVyTXVsdGlWaWV3QmxpdCA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogY2FudmFzV2lkdGgsXG4gICAgICAgIGhlaWdodDogY2FudmFzSGVpZ2h0LFxuICAgICAgICB0ZXh0dXJlTnVtOiAxLFxuICAgICAgICB0ZXh0dXJlRm9ybWF0czogW3RoaXMuX19pc0Jsb29tID8gVGV4dHVyZUZvcm1hdC5SMTFGX0cxMUZfQjEwRiA6IFRleHR1cmVGb3JtYXQuUkdCQThdLFxuICAgICAgICBjcmVhdGVEZXB0aEJ1ZmZlcjogZmFsc2UsXG4gICAgICB9KTtcblxuICAgICAgZnJhbWVidWZmZXJNdWx0aVZpZXdCbGl0LnRyeVRvU2V0VW5pcXVlTmFtZSgnRnJhbWVidWZmZXJUYXJnZXRPZlRvbmVNYXBwaW5nTXVsdGlWaWV3QmxpdCcsIHRydWUpO1xuXG4gICAgICBjb25zdCBmcmFtZWJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyID0gUmVuZGVyYWJsZUhlbHBlci5jcmVhdGVGcmFtZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgIHdpZHRoOiBjYW52YXNXaWR0aCxcbiAgICAgICAgaGVpZ2h0OiBjYW52YXNIZWlnaHQsXG4gICAgICAgIHRleHR1cmVOdW06IDEsXG4gICAgICAgIHRleHR1cmVGb3JtYXRzOiBbdGhpcy5fX2lzQmxvb20gPyBUZXh0dXJlRm9ybWF0LlIxMUZfRzExRl9CMTBGIDogVGV4dHVyZUZvcm1hdC5SR0JBOF0sXG4gICAgICAgIGNyZWF0ZURlcHRoQnVmZmVyOiBmYWxzZSxcbiAgICAgIH0pO1xuICAgICAgZnJhbWVidWZmZXJNdWx0aVZpZXdCbGl0QmFja0J1ZmZlci50cnlUb1NldFVuaXF1ZU5hbWUoXG4gICAgICAgICdGcmFtZWJ1ZmZlclRhcmdldE9mVG9uZU1hcHBpbmdNdWx0aVZpZXdCbGl0QmFja0J1ZmZlcicsXG4gICAgICAgIHRydWVcbiAgICAgICk7XG5cbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldyA9IGZyYW1lYnVmZmVyTXVsdGlWaWV3O1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdCA9IGZyYW1lYnVmZmVyTXVsdGlWaWV3QmxpdDtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyID0gZnJhbWVidWZmZXJNdWx0aVZpZXdCbGl0QmFja0J1ZmZlcjtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlID0gdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA9IHVuZGVmaW5lZDtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc29sZS5sb2coYGNhbnZhc1dpZHRoOiAke2NhbnZhc1dpZHRofSwgY2FudmFzSGVpZ2h0OiAke2NhbnZhc0hlaWdodH1gKTtcbiAgICAgIC8vIE1TQUEgZGVwdGguIFRlbXBvcmFsIGFudGktYWxpYXNpbmcgcmVwbGFjZXMgTVNBQTogdGhlIHNjZW5lIGlzIHJlbmRlcmVkIGludG8gdGhlIHJlc29sdmUgdGFyZ2V0IGRpcmVjdGx5LlxuICAgICAgbGV0IGZyYW1lYnVmZmVyTXNhYTogRnJhbWVCdWZmZXIgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAoIXRoaXMuX19pc1RlbXBvcmFsQUFBY3RpdmUoKSkge1xuICAgICAgICBmcmFtZWJ1ZmZlck1zYWEgPSBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyTVNBQSh0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgICAgd2lkdGg6IGNhbnZhc1dpZHRoLFxuICAgICAgICAgIGhlaWdodDogY2FudmFzSGVpZ2h0LFxuICAgICAgICAgIGNvbG9yQnVmZmVyTnVtOiAxLFxuICAgICAgICAgIGNvbG9yRm9ybWF0czogW3RoaXMuX19pc0Jsb29tID8gVGV4dHVyZUZvcm1hdC5SMTFGX0cxMUZfQjEwRiA6IFRleHR1cmVGb3JtYXQuUkdCQThdLFxuICAgICAgICAgIHNhbXBsZUNvdW50TVNBQTogNCxcbiAgICAgICAgICBkZXB0aEJ1ZmZlckZvcm1hdDogVGV4dHVyZUZvcm1hdC5EZXB0aDMyRixcbiAgICAgICAgfSk7XG4gICAgICAgIGZyYW1lYnVmZmVyTXNhYS50cnlUb1NldFVuaXF1ZU5hbWUoJ0ZyYW1lYnVmZmVyVGFyZ2V0T2ZUb25lTWFwcGluZ01zYWEnLCB0cnVlKTtcbiAgICAgIH1cblxuICAgICAgLy8gUmVzb2x2ZSBDb2xvciAxXG4gICAgICBjb25zdCBmcmFtZWJ1ZmZlclJlc29sdmUgPSBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgd2lkdGg6IGNhbnZhc1dpZHRoLFxuICAgICAgICBoZWlnaHQ6IGNhbnZhc0hlaWdodCxcbiAgICAgICAgdGV4dHVyZU51bTogMSxcbiAgICAgICAgdGV4dHVyZUZvcm1hdHM6IFt0aGlzLl9faXNCbG9vbSA/IFRleHR1cmVGb3JtYXQuUjExRl9HMTFGX0IxMEYgOiBUZXh0dXJlRm9ybWF0LlJHQkE4XSxcbiAgICAgICAgY3JlYXRlRGVwdGhCdWZmZXI6IHRydWUsXG4gICAgICAgIGRlcHRoVGV4dHVyZUZvcm1hdDogVGV4dHVyZUZvcm1hdC5EZXB0aDMyRixcbiAgICAgIH0pO1xuICAgICAgZnJhbWVidWZmZXJSZXNvbHZlLnRyeVRvU2V0VW5pcXVlTmFtZSgnRnJhbWVidWZmZXJUYXJnZXRPZlRvbmVNYXBwaW5nUmVzb2x2ZScsIHRydWUpO1xuXG4gICAgICAvLyBSZXNvbHZlIENvbG9yIDJcbiAgICAgIGNvbnN0IGZyYW1lYnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogY2FudmFzV2lkdGgsXG4gICAgICAgIGhlaWdodDogY2FudmFzSGVpZ2h0LFxuICAgICAgICB0ZXh0dXJlTnVtOiAxLFxuICAgICAgICB0ZXh0dXJlRm9ybWF0czogW3RoaXMuX19pc0Jsb29tID8gVGV4dHVyZUZvcm1hdC5SMTFGX0cxMUZfQjEwRiA6IFRleHR1cmVGb3JtYXQuUkdCQThdLFxuICAgICAgICBjcmVhdGVEZXB0aEJ1ZmZlcjogZmFsc2UsXG4gICAgICB9KTtcbiAgICAgIGZyYW1lYnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZS50cnlUb1NldFVuaXF1ZU5hbWUoJ0ZyYW1lYnVmZmVyVGFyZ2V0T2ZUb25lTWFwcGluZ1Jlc29sdmVGb3JSZWZlcmVuY2UnLCB0cnVlKTtcblxuICAgICAgLy8gRnJhbWVCdWZmZXJzXG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0ID0gdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXIgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNc2FhID0gZnJhbWVidWZmZXJNc2FhO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSA9IGZyYW1lYnVmZmVyUmVzb2x2ZTtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UgPSBmcmFtZWJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2U7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYW4gZXhwcmVzc2lvbiBmb3IgZ2VuZXJhdGluZyBtaXBtYXBzIG9uIHJlc29sdmUgZnJhbWUgYnVmZmVycy5cbiAgICpcbiAgICogQHBhcmFtIHJlc29sdmVGcmFtZWJ1ZmZlcjIgLSBUaGUgZnJhbWUgYnVmZmVyIHRvIGdlbmVyYXRlIG1pcG1hcHMgZm9yXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIG1pcG1hcCBnZW5lcmF0aW9uIGV4cHJlc3Npb25cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBHZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uKHJlc29sdmVGcmFtZWJ1ZmZlcjI6IEZyYW1lQnVmZmVyKSB7XG4gICAgY29uc3QgZXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgZXhwcmVzc2lvbi50cnlUb1NldFVuaXF1ZU5hbWUoJ0dlbmVyYXRlTWlwbWFwcycsIHRydWUpO1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc10pO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdHZW5lcmF0ZU1pcG1hcHMnLCB0cnVlKTtcblxuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG5cbiAgICAvLyBHZW5lcmF0ZSBNaXBtYXAgb2YgcmVzb2x2ZSBGcmFtZWJ1ZmZlciAyXG4gICAgcmVuZGVyUGFzcy5zZXRQb3N0UmVuZGVyRnVuY3Rpb24oZnVuY3Rpb24gKHRoaXM6IFJlbmRlclBhc3MpOiB2b2lkIHtcbiAgICAgIGNvbnN0IHJlbmRlclRhcmdldFRleHR1cmUgPSByZXNvbHZlRnJhbWVidWZmZXIyLmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApITtcbiAgICAgIHJlbmRlclRhcmdldFRleHR1cmUuZ2VuZXJhdGVNaXBtYXBzKCk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gZXhwcmVzc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIGFuIGV4cHJlc3Npb24gZm9yIGJsaXR0aW5nIG11bHRpLXZpZXcgcmVuZGVyaW5nIHRvIGJhY2sgYnVmZmVyLlxuICAgKlxuICAgKiBAcGFyYW0gbXVsdGlWaWV3RnJhbWVCdWZmZXIgLSBUaGUgbXVsdGktdmlldyBmcmFtZSBidWZmZXIgdG8gYmxpdCBmcm9tXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIGJsaXQgZXhwcmVzc2lvblxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXR1cE11bHRpVmlld0JsaXRCYWNrQnVmZmVyRXhwcmVzc2lvbihtdWx0aVZpZXdGcmFtZUJ1ZmZlcjogRnJhbWVCdWZmZXIpIHtcbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXInLCB0cnVlKTtcbiAgICBjb25zdCByZW5kZXJQYXNzID0gbmV3IFJlbmRlclBhc3ModGhpcy5fX2VuZ2luZSk7XG4gICAgZXhwcmVzc2lvbi5hZGRSZW5kZXJQYXNzZXMoW3JlbmRlclBhc3NdKTtcbiAgICByZW5kZXJQYXNzLnRyeVRvU2V0VW5pcXVlTmFtZSgnTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXInLCB0cnVlKTtcblxuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG5cbiAgICAvLyBHZW5lcmF0ZSBNaXBtYXAgb2YgcmVzb2x2ZSBGcmFtZWJ1ZmZlciAyXG4gICAgcmVuZGVyUGFzcy5zZXRQb3N0UmVuZGVyRnVuY3Rpb24oKCkgPT4ge1xuICAgICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyICE9IG51bGwgJiYgIU1pc2NVdGlsLmlzTW9iaWxlKCkpIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyLmNvbG9yQXR0YWNobWVudHNbMF0gYXMgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXk7XG4gICAgICAgIChtdWx0aVZpZXdGcmFtZUJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzWzBdIGFzIFJlbmRlclRhcmdldFRleHR1cmUyREFycmF5KS5ibGl0VG9UZXh0dXJlMmRGcm9tVGV4dHVyZTJkQXJyYXlGYWtlKFxuICAgICAgICAgIHRleHR1cmVcbiAgICAgICAgKTtcbiAgICAgICAgdGV4dHVyZS5nZW5lcmF0ZU1pcG1hcHMoKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHJldHVybiBleHByZXNzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYW4gZXhwcmVzc2lvbiBmb3IgYmxpdHRpbmcgbXVsdGktdmlldyByZW5kZXJpbmcgcmVzdWx0cy5cbiAgICpcbiAgICogQHBhcmFtIG11bHRpVmlld0ZyYW1lQnVmZmVyIC0gVGhlIG11bHRpLXZpZXcgZnJhbWUgYnVmZmVyIHRvIGJsaXQgZnJvbVxuICAgKiBAcmV0dXJucyBUaGUgY29uZmlndXJlZCBibGl0IGV4cHJlc3Npb25cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBNdWx0aVZpZXdCbGl0RXhwcmVzc2lvbihtdWx0aVZpZXdGcmFtZUJ1ZmZlcjogRnJhbWVCdWZmZXIpIHtcbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnTXVsdGlWaWV3QmxpdCcsIHRydWUpO1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc10pO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdNdWx0aVZpZXdCbGl0JywgdHJ1ZSk7XG5cbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IGZhbHNlO1xuXG4gICAgLy8gR2VuZXJhdGUgTWlwbWFwIG9mIHJlc29sdmUgRnJhbWVidWZmZXIgMlxuICAgIHJlbmRlclBhc3Muc2V0UG9zdFJlbmRlckZ1bmN0aW9uKCgpID0+IHtcbiAgICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0ICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXQuY29sb3JBdHRhY2htZW50c1swXSBhcyBSZW5kZXJUYXJnZXRUZXh0dXJlMkRBcnJheTtcbiAgICAgICAgKG11bHRpVmlld0ZyYW1lQnVmZmVyLmNvbG9yQXR0YWNobWVudHNbMF0gYXMgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXkpLmJsaXRUb1RleHR1cmUyZEZyb21UZXh0dXJlMmRBcnJheUZha2UoXG4gICAgICAgICAgdGV4dHVyZVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgcmV0dXJuIGV4cHJlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCB0aGUgdG9uZSBtYXBwaW5nIGV4cHJlc3Npb24gZm9yIEhEUiB0byBMRFIgY29udmVyc2lvbi5cbiAgICpcbiAgICogQHBhcmFtIHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZSAtIFRoZSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgdG8gYXBwbHkgdG9uZSBtYXBwaW5nIHRvXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIHRvbmUgbWFwcGluZyBleHByZXNzaW9uXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGNyZWF0ZXMgYm90aCByZWd1bGFyIGFuZCBWUi1zcGVjaWZpYyB0b25lIG1hcHBpbmcgcmVuZGVyIHBhc3Nlcy5cbiAgICogVGhlIHRvbmUgbWFwcGluZyBjb252ZXJ0cyBoaWdoIGR5bmFtaWMgcmFuZ2UgcmVuZGVyaW5nIHJlc3VsdHMgdG8gbG93IGR5bmFtaWMgcmFuZ2VcbiAgICogb3V0cHV0IHN1aXRhYmxlIGZvciBkaXNwbGF5IGRldmljZXMuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldHVwVG9uZU1hcHBpbmdFeHByZXNzaW9uKHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZTogUmVuZGVyVGFyZ2V0VGV4dHVyZSkge1xuICAgIGNvbnN0IGV4cHJlc3Npb25Ub25lTWFwcGluZ0VmZmVjdCA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgY29uc3QgbWF0ZXJpYWxUb25lTWFwcGluZyA9IGNyZWF0ZVRvbmVNYXBwaW5nTWF0ZXJpYWwodGhpcy5fX2VuZ2luZSk7XG4gICAgdGhpcy5fX3RvbmVNYXBwaW5nTWF0ZXJpYWwgPSBtYXRlcmlhbFRvbmVNYXBwaW5nO1xuICAgIHRoaXMuc2V0VG9uZU1hcHBpbmdUeXBlKHRoaXMuX190b25lTWFwcGluZ1R5cGUpO1xuXG4gICAgLy8gUmVuZGVyaW5nIGZvciBDYW52YXMgRnJhbWUgQnVmZmVyXG4gICAgY29uc3QgcmVuZGVyUGFzc1RvbmVNYXBwaW5nID0gUmVuZGVyUGFzc0hlbHBlci5jcmVhdGVTY3JlZW5EcmF3UmVuZGVyUGFzc1dpdGhCYXNlQ29sb3JUZXh0dXJlKFxuICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgIG1hdGVyaWFsVG9uZU1hcHBpbmcsXG4gICAgICB0b25lTWFwcGluZ1RhcmdldFJlbmRlclRhcmdldFRleHR1cmVcbiAgICApO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZy50cnlUb1NldFVuaXF1ZU5hbWUoJ3JlbmRlclBhc3NUb25lTWFwcGluZycsIHRydWUpO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZy50b0NsZWFyQ29sb3JCdWZmZXIgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmcudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nLmlzRGVwdGhUZXN0ID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nLmNsZWFyQ29sb3IgPSBWZWN0b3I0LmZyb21Db3B5QXJyYXk0KFswLjAsIDAuMCwgMC4wLCAwLjBdKTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmcuaXNWclJlbmRlcmluZyA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZy5pc091dHB1dEZvclZyID0gZmFsc2U7XG5cbiAgICAvLyBSZW5kZXJpbmcgZm9yIFZSIEhlYWRTZXQgRnJhbWUgQnVmZmVyXG4gICAgY29uc3QgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIgPSBSZW5kZXJQYXNzSGVscGVyLmNyZWF0ZVNjcmVlbkRyYXdSZW5kZXJQYXNzV2l0aEJhc2VDb2xvclRleHR1cmUoXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgbWF0ZXJpYWxUb25lTWFwcGluZyxcbiAgICAgIHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZVxuICAgICk7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIudHJ5VG9TZXRVbmlxdWVOYW1lKCdyZW5kZXJQYXNzVG9uZU1hcHBpbmdWcicsIHRydWUpO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZ1ZyLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZ1ZyLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZ1ZyLmlzRGVwdGhUZXN0ID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIuY2xlYXJDb2xvciA9IFZlY3RvcjQuZnJvbUNvcHlBcnJheTQoWzAuMCwgMC4wLCAwLjAsIDAuMF0pO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZ1ZyLmlzVnJSZW5kZXJpbmcgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmdWci5pc091dHB1dEZvclZyID0gdHJ1ZTtcblxuICAgIGV4cHJlc3Npb25Ub25lTWFwcGluZ0VmZmVjdC5hZGRSZW5kZXJQYXNzZXMoW3JlbmRlclBhc3NUb25lTWFwcGluZywgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnJdKTtcblxuICAgIHJldHVybiBleHByZXNzaW9uVG9uZU1hcHBpbmdFZmZlY3Q7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGZyYW1lIGJ1ZmZlciBmb3IgZGVwdGggbW9tZW50IHNoYWRvdyBtYXBwaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZG93TWFwU2l6ZSAtIFNpemUgb2YgdGhlIHNoYWRvdyBtYXAgaW4gcGl4ZWxzXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIGRlcHRoIG1vbWVudCBmcmFtZSBidWZmZXJcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBEZXB0aE1vbWVudEZyYW1lYnVmZmVyKHNoYWRvd01hcFNpemU6IG51bWJlcikge1xuICAgIHJldHVybiBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgIHdpZHRoOiBzaGFkb3dNYXBTaXplLFxuICAgICAgaGVpZ2h0OiBzaGFkb3dNYXBTaXplLFxuICAgICAgdGV4dHVyZU51bTogMSxcbiAgICAgIHRleHR1cmVGb3JtYXRzOiBbVGV4dHVyZUZvcm1hdC5SRzMyRl0sXG4gICAgICBjcmVhdGVEZXB0aEJ1ZmZlcjogdHJ1ZSxcbiAgICAgIGRlcHRoVGV4dHVyZUZvcm1hdDogVGV4dHVyZUZvcm1hdC5EZXB0aDMyRixcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBc3NpZ25zIHRoZSBwaXBlbGluZSdzIGVudmlyb25tZW50IHRvIHRoZSByZW5kZXIgcGFzc2VzIG9mIHRoZSBleHByZXNzaW9ucyB0aGF0IGhhdmUgbm8gZW52aXJvbm1lbnQuXG4gICAqIEEgcmVuZGVyIHBhc3Mgd2l0aCBpdHMgb3duIGVudmlyb25tZW50IGtlZXBzIGl0LlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19hc3NpZ25FbnZpcm9ubWVudChleHByZXNzaW9uczogRXhwcmVzc2lvbltdKSB7XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIGV4cHJlc3Npb25zKSB7XG4gICAgICBmb3IgKGNvbnN0IHJlbmRlclBhc3Mgb2YgZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgaWYgKHJlbmRlclBhc3MuZW52aXJvbm1lbnQgPT0gbnVsbCkge1xuICAgICAgICAgIHJlbmRlclBhc3MuZW52aXJvbm1lbnQgPSB0aGlzLl9fZW52aXJvbm1lbnQ7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVGhlIGltYWdlLWJhc2VkIGxpZ2h0aW5nIGVudmlyb25tZW50IG9mIHRoZSBwaXBlbGluZTogdGhlIElCTCBjdWJlIG1hcHMgYW5kIHNldHRpbmdzIHNldCBieVxuICAgKiB7QGxpbmsgc2V0SUJMVGV4dHVyZXN9LCB7QGxpbmsgc2V0RGlmZnVzZUlCTENvbnRyaWJ1dGlvbn0sIHtAbGluayBzZXRTcGVjdWxhcklCTENvbnRyaWJ1dGlvbn0gYW5kXG4gICAqIHtAbGluayBzZXRJQkxSb3RhdGlvbn0uIFRoZSByZW5kZXIgcGFzc2VzIG9mIHRoZSBleHByZXNzaW9ucyB3aXRob3V0IGFuIGVudmlyb25tZW50IG9mIHRoZWlyIG93biB1c2UgaXQuXG4gICAqL1xuICBnZXRFbnZpcm9ubWVudCgpOiBFbnZpcm9ubWVudCB7XG4gICAgcmV0dXJuIHRoaXMuX19lbnZpcm9ubWVudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB0b25lIG1hcHBpbmcgYWxnb3JpdGhtIHVzZWQgZm9yIEhEUiB0byBMRFIgY29udmVyc2lvbi5cbiAgICpcbiAgICogQHBhcmFtIHR5cGUgLSBUaGUgdG9uZSBtYXBwaW5nIGFsZ29yaXRobSB0byB1c2VcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVG9uZSBtYXBwaW5nIGlzIGVzc2VudGlhbCBmb3IgY29udmVydGluZyBoaWdoIGR5bmFtaWMgcmFuZ2UgcmVuZGVyaW5nIHJlc3VsdHNcbiAgICogdG8gbG93IGR5bmFtaWMgcmFuZ2Ugb3V0cHV0IHRoYXQgY2FuIGJlIGRpc3BsYXllZCBvbiBzdGFuZGFyZCBtb25pdG9ycy5cbiAgICpcbiAgICogQXZhaWxhYmxlIHRvbmUgbWFwcGluZyBhbGdvcml0aG1zOlxuICAgKiAtIEtocm9ub3NQYnJOZXV0cmFsOiBLaHJvbm9zIFBCUiBuZXV0cmFsIHRvbmUgbWFwcGluZ1xuICAgKiAtIFJlaW5oYXJkOiBDbGFzc2ljIFJlaW5oYXJkIHRvbmUgbWFwcGluZ1xuICAgKiAtIEdUX1RvbmVNYXA6IEdUIHRvbmUgbWFwcGluZyAoZGVmYXVsdClcbiAgICogLSBBQ0VTX05hcmtvd2ljejogQUNFUyB0b25lIG1hcHBpbmcgYnkgTmFya293aWN6XG4gICAqIC0gQUNFU19IaWxsOiBBQ0VTIHRvbmUgbWFwcGluZyBieSBIaWxsXG4gICAqIC0gQUNFU19IaWxsX0V4cG9zdXJlX0Jvb3N0OiBBQ0VTIEhpbGwgd2l0aCBleHBvc3VyZSBib29zdFxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIFVzZSBBQ0VTIHRvbmUgbWFwcGluZyBmb3IgY2luZW1hdGljIGxvb2tcbiAgICogcGlwZWxpbmUuc2V0VG9uZU1hcHBpbmdUeXBlKFJuLlRvbmVNYXBwaW5nVHlwZS5BQ0VTX0hpbGwpO1xuICAgKlxuICAgKiAvLyBVc2UgUmVpbmhhcmQgZm9yIGNsYXNzaWMgbG9va1xuICAgKiBwaXBlbGluZS5zZXRUb25lTWFwcGluZ1R5cGUoUm4uVG9uZU1hcHBpbmdUeXBlLlJlaW5oYXJkKTtcbiAgICpcbiAgICogLy8gVXNlIEtocm9ub3MgUEJSIG5ldXRyYWwgZm9yIGFjY3VyYXRlIGNvbG9yc1xuICAgKiBwaXBlbGluZS5zZXRUb25lTWFwcGluZ1R5cGUoUm4uVG9uZU1hcHBpbmdUeXBlLktocm9ub3NQYnJOZXV0cmFsKTtcbiAgICogYGBgXG4gICAqL1xuICBwdWJsaWMgc2V0VG9uZU1hcHBpbmdUeXBlKHR5cGU6IFRvbmVNYXBwaW5nVHlwZUVudW0pIHtcbiAgICBjb25zdCB0b25lTWFwcGluZ01hdGVyaWFsID0gdGhpcy5fX3RvbmVNYXBwaW5nTWF0ZXJpYWw7XG4gICAgaWYgKHRvbmVNYXBwaW5nTWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fdG9uZU1hcHBpbmdUeXBlID0gdHlwZTtcblxuICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwucmVtb3ZlU2hhZGVyRGVmaW5lKCdSTl9VU0VfS0hST05PU19QQlJfTkVVVFJBTCcpO1xuICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwucmVtb3ZlU2hhZGVyRGVmaW5lKCdSTl9VU0VfUkVJTkhBUkQnKTtcbiAgICB0b25lTWFwcGluZ01hdGVyaWFsLnJlbW92ZVNoYWRlckRlZmluZSgnUk5fVVNFX0dUX1RPTkVNQVAnKTtcbiAgICB0b25lTWFwcGluZ01hdGVyaWFsLnJlbW92ZVNoYWRlckRlZmluZSgnUk5fVVNFX0FDRVNfTkFSS09XSUNaJyk7XG4gICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5yZW1vdmVTaGFkZXJEZWZpbmUoJ1JOX1VTRV9BQ0VTX0hJTEwnKTtcbiAgICB0b25lTWFwcGluZ01hdGVyaWFsLnJlbW92ZVNoYWRlckRlZmluZSgnUk5fVVNFX0FDRVNfSElMTF9FWFBPU1VSRV9CT09TVCcpO1xuXG4gICAgaWYgKHR5cGUgPT09IFRvbmVNYXBwaW5nVHlwZS5LaHJvbm9zUGJyTmV1dHJhbCkge1xuICAgICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5hZGRTaGFkZXJEZWZpbmUoJ1JOX1VTRV9LSFJPTk9TX1BCUl9ORVVUUkFMJyk7XG4gICAgfSBlbHNlIGlmICh0eXBlID09PSBUb25lTWFwcGluZ1R5cGUuUmVpbmhhcmQpIHtcbiAgICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwuYWRkU2hhZGVyRGVmaW5lKCdSTl9VU0VfUkVJTkhBUkQnKTtcbiAgICB9IGVsc2UgaWYgKHR5cGUgPT09IFRvbmVNYXBwaW5nVHlwZS5HVF9Ub25lTWFwKSB7XG4gICAgICB0b25lTWFwcGluZ01hdGVyaWFsLmFkZFNoYWRlckRlZmluZSgnUk5fVVNFX0dUX1RPTkVNQVAnKTtcbiAgICB9IGVsc2UgaWYgKHR5cGUgPT09IFRvbmVNYXBwaW5nVHlwZS5BQ0VTX05hcmtvd2ljeikge1xuICAgICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5hZGRTaGFkZXJEZWZpbmUoJ1JOX1VTRV9BQ0VTX05BUktPV0lDWicpO1xuICAgIH0gZWxzZSBpZiAodHlwZSA9PT0gVG9uZU1hcHBpbmdUeXBlLkFDRVNfSGlsbCkge1xuICAgICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5hZGRTaGFkZXJEZWZpbmUoJ1JOX1VTRV9BQ0VTX0hJTEwnKTtcbiAgICB9IGVsc2UgaWYgKHR5cGUgPT09IFRvbmVNYXBwaW5nVHlwZS5BQ0VTX0hpbGxfRXhwb3N1cmVfQm9vc3QpIHtcbiAgICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwuYWRkU2hhZGVyRGVmaW5lKCdSTl9VU0VfQUNFU19ISUxMX0VYUE9TVVJFX0JPT1NUJyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgdGhlIHNjcmVlbi1zcGFjZSBiYWNrZ3JvdW5kIGV4cHJlc3Npb24uXG4gICAqXG4gICAqIFRoZSBiYWNrZ3JvdW5kIGlzIGRyYXduIGJ5IGEgYnVmZmVyLWxlc3MgZnVsbC1zY3JlZW4gcGFzcyBiZWZvcmUgdGhlIHNoYWRvdyxcbiAgICogcmF5bWFyY2hpbmcgYW5kIG9wYXF1ZSBleHByZXNzaW9ucywgd2l0aCBkZXB0aCB0ZXN0IGFuZCBkZXB0aCB3cml0ZSBkaXNhYmxlZC5cbiAgICogSXQgdGhlcmVmb3JlIGhhcyBubyBkZXB0aDogc2NlbmUgZ2VvbWV0cnkgYW5kIFNERnMgYWx3YXlzIGNvbXBvc2l0ZSBvdmVyIGl0LFxuICAgKiByZWdhcmRsZXNzIG9mIHRoZWlyIGRpc3RhbmNlIGZyb20gdGhlIGNhbWVyYS5cbiAgICovXG4gIHByaXZhdGUgX19zZXR1cEJhY2tncm91bmRFeHByZXNzaW9uKCk6IEV4cHJlc3Npb24ge1xuICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgIGV4cHJlc3Npb24udHJ5VG9TZXRVbmlxdWVOYW1lKCdCYWNrZ3JvdW5kJywgdHJ1ZSk7XG5cbiAgICBjb25zdCByZW5kZXJQYXNzID0gbmV3IFJlbmRlclBhc3ModGhpcy5fX2VuZ2luZSk7XG4gICAgcmVuZGVyUGFzcy50cnlUb1NldFVuaXF1ZU5hbWUoJ0JhY2tncm91bmQnLCB0cnVlKTtcbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3MuZGVwdGhXcml0ZU1hc2sgPSBmYWxzZTtcbiAgICAvLyBSZW5kZXIgdGhlIGJhY2tncm91bmQgZm9yIGJvdGggZXllcyBpbiBXZWJYUiwgbGlrZSB0aGUgc2NlbmUgZXhwcmVzc2lvbnMuXG4gICAgcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nID0gdHJ1ZTtcbiAgICB0aGlzLl9fY29uZmlndXJlTWFpbkZyYW1lQnVmZmVyUGFzc1RhcmdldHMocmVuZGVyUGFzcyk7XG5cbiAgICB0aGlzLl9fYmFja2dyb3VuZFJlbmRlclBhc3MgPSByZW5kZXJQYXNzO1xuICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtyZW5kZXJQYXNzXSk7XG4gICAgcmV0dXJuIGV4cHJlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogUG9pbnRzIGEgYnVmZmVyLWxlc3MgZnVsbC1zY3JlZW4gcGFzcyBhdCB0aGUgcGlwZWxpbmUncyBtYWluIHJlbmRlciB0YXJnZXRzLCBpbmNsdWRpbmdcbiAgICogdGhlIE1TQUEgcmVzb2x2ZSB0YXJnZXRzIHRoZSB0cmFuc21pc3Npb24gcGFzcyBhbmQgbWlwbWFwIGdlbmVyYXRpb24gcmVhZC5cbiAgICovXG4gIHByaXZhdGUgX19jb25maWd1cmVNYWluRnJhbWVCdWZmZXJQYXNzVGFyZ2V0cyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgY29uc3QgbWFpbkZyYW1lQnVmZmVyID0gdGhpcy5fX2dldE1haW5GcmFtZUJ1ZmZlcigpO1xuICAgIHJlbmRlclBhc3Muc2V0RnJhbWVidWZmZXIobWFpbkZyYW1lQnVmZmVyKTtcbiAgICBpZiAobWFpbkZyYW1lQnVmZmVyICE9IG51bGwgJiYgdGhpcy5fX2ZyYW1lQnVmZmVyTXNhYSAhPSBudWxsKSB7XG4gICAgICByZW5kZXJQYXNzLnNldFJlc29sdmVGcmFtZWJ1ZmZlcih0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlISk7XG4gICAgICAvLyBUaGUgcmVmZXJlbmNlIHJlc29sdmUgdGFyZ2V0IGlzIHRoZSBiYWNrIGJ1ZmZlciB0aGUgdHJhbnNtaXNzaW9uIHBhc3Mgc2FtcGxlcy5cbiAgICAgIC8vIFJlc29sdmluZyB0aGUgcGFzcyByZXN1bHQgaW50byBpdCBrZWVwcyB0aGUgZHJhd24gY29sb3IgaW4gdGhlIHNjZW5lIGNvbG9yIHRoYXRcbiAgICAgIC8vIHRyYW5zcGFyZW50IG1hdGVyaWFscyByZWZyYWN0LCBhbmQgaW4gdGhlIG1pcG1hcHMgZ2VuZXJhdGVkIGFmdGVyIHRoaXMgcGFzcy5cbiAgICAgIHJlbmRlclBhc3Muc2V0UmVzb2x2ZUZyYW1lYnVmZmVyMih0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlID8/IHVuZGVmaW5lZCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHJlbmRlclBhc3Muc2V0UmVzb2x2ZUZyYW1lYnVmZmVyKHVuZGVmaW5lZCk7XG4gICAgICAvLyBXaXRob3V0IE1TQUEgKHRlbXBvcmFsIGFudGktYWxpYXNpbmcpLCB0aGUgcmVuZGVyIHRhcmdldCBpcyBjb3BpZWQgaW50byB0aGUgYmFjayBidWZmZXIgZGlyZWN0bHkuXG4gICAgICByZW5kZXJQYXNzLnNldFJlc29sdmVGcmFtZWJ1ZmZlcjIobWFpbkZyYW1lQnVmZmVyICE9IG51bGwgPyB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlIDogdW5kZWZpbmVkKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXNzaWducyB0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgb2YgYSBzaW5nbGUgY29tcG9uZW50LlxuICAgKlxuICAgKiBUaGUgcGlwZWxpbmUgcmVuZGVycyBvbmUgYnVmZmVyLWxlc3MgZnVsbC1zY3JlZW4gcGFzcyBwZXIgbWF0ZXJpYWxpemVkIGNvbXBvbmVudFxuICAgKiAoaW4gY29tcG9uZW50IFNJRCBvcmRlcikgd2l0aCBkZXB0aCB0ZXN0IGFuZCBkZXB0aCB3cml0ZSBlbmFibGVkLCBzbyB0aGUgbmVhcmVzdFxuICAgKiBTREYgd2lucyBwZXIgcGl4ZWwuIEVhY2ggbWF0ZXJpYWwgb25seSBjb250YWlucyB0aGF0IGNvbXBvbmVudCdzIGdyYXBoOiB1bmlmb3Jtc1xuICAgKiBhbmQgdGV4dHVyZXMgYXJlIG5vdCBzaGFyZWQgb3IgcG9zdGZpeGVkLCBhbmQgdGhlIHRleHR1cmUtc2xvdCBsaW1pdCBhcHBsaWVzIHBlclxuICAgKiBjb21wb25lbnQgaW5zdGVhZCBvZiB0byB0aGUgbWVyZ2VkIGdyYXBoIG9mIGV2ZXJ5IGNvbXBvbmVudC5cbiAgICpcbiAgICogV2hlbiBhdCBsZWFzdCBvbmUgY29tcG9uZW50IG1hdGVyaWFsIGlzIGFzc2lnbmVkLCB0aGUgbGVnYWN5IG1lcmdlZCByYXltYXJjaGluZ1xuICAgKiBtYXRlcmlhbCAoe0BsaW5rIHNldFJheW1hcmNoaW5nTWF0ZXJpYWx9KSBpcyBpZ25vcmVkLlxuICAgKlxuICAgKiBUaGUgcGFzcyBjbGlwcyBpdHMgbWFyY2ggdG8gdGhlIGNvbXBvbmVudCdzIHdvcmxkIEFBQkIuIENhbGxcbiAgICogYGNvbXBvbmVudC5pbnZhbGlkYXRlQUFCQigpYCB3aGVuIHRoZSBTREYncyBzaXplIGNoYW5nZXMgdGhyb3VnaCBtYXRlcmlhbCB1bmlmb3JtXG4gICAqIHZhbHVlcyAodGhlIGVkaXRvciBkb2VzIHRoaXMgZm9yIGl0cyB1bmlmb3JtIGNvbnRyb2xzKSBzbyB0aGUgY2FjaGVkIGJvdW5kcywgdGhlXG4gICAqIHJheSBpbnRlcnZhbCBhbmQgdGhlIHNjaXNzb3IgcmVjdGFuZ2xlIHN0YXkgY3VycmVudC5cbiAgICpcbiAgICogQHBhcmFtIGNvbXBvbmVudCAtIFRoZSBjb21wb25lbnQgdGhlIG1hdGVyaWFsIGJlbG9uZ3MgdG9cbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsLCB0eXBpY2FsbHkgZnJvbVxuICAgKiBgY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbGBcbiAgICovXG4gIHB1YmxpYyBzZXRSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFsKGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnQsIG1hdGVyaWFsOiBNYXRlcmlhbCkge1xuICAgIHRoaXMuX19yYXltYXJjaGluZy5zZXRDb21wb25lbnRNYXRlcmlhbChjb21wb25lbnQsIG1hdGVyaWFsKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbCBhc3NpZ25lZCB0byBhIGNvbXBvbmVudC5cbiAgICogQHBhcmFtIGNvbXBvbmVudCAtIFRoZSBjb21wb25lbnQgd2hvc2UgbWF0ZXJpYWwgaXMgcmVxdWVzdGVkXG4gICAqL1xuICBwdWJsaWMgZ2V0UmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbChjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50KTogTWF0ZXJpYWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmF5bWFyY2hpbmcuZ2V0Q29tcG9uZW50TWF0ZXJpYWwoY29tcG9uZW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmVzIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbCBvZiBhIGNvbXBvbmVudCBzbyBpdCBzdG9wcyByZW5kZXJpbmcuXG4gICAqIEBwYXJhbSBjb21wb25lbnQgLSBUaGUgY29tcG9uZW50IHdob3NlIG1hdGVyaWFsIGlzIHJlbW92ZWRcbiAgICovXG4gIHB1YmxpYyByZW1vdmVSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFsKGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnQpIHtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmcucmVtb3ZlQ29tcG9uZW50TWF0ZXJpYWwoY29tcG9uZW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMZWdhY3kgc2luZ2xlLW1hdGVyaWFsIEFQSTogcmVuZGVycyBhbGwgY29tcG9uZW50cyB3aXRoIG9uZSBtZXJnZWQgbWF0ZXJpYWwuXG4gICAqXG4gICAqIElnbm9yZWQgd2hpbGUgcGVyLWNvbXBvbmVudCBtYXRlcmlhbHMgYXJlIGFzc2lnbmVkICh7QGxpbmsgc2V0UmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbH0pLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgYnVpbHQgZnJvbSBgY29sbGVjdFJybkpzb25gXG4gICAqL1xuICBwdWJsaWMgc2V0UmF5bWFyY2hpbmdNYXRlcmlhbChtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmcuc2V0TGVnYWN5TWF0ZXJpYWwobWF0ZXJpYWwpO1xuICB9XG5cbiAgcHVibGljIGdldFJheW1hcmNoaW5nTWF0ZXJpYWwoKTogTWF0ZXJpYWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmF5bWFyY2hpbmcuZ2V0TGVnYWN5TWF0ZXJpYWwoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWJ1aWxkcyB0aGUgc2hhZG93IGNhc3RlciBtYXRlcmlhbHMgZnJvbSB0aGUgY3VycmVudCByYXltYXJjaGluZyBjb21wb25lbnRzXG4gICAqIChvbmx5IHRoZSBvbmVzIHdpdGggYGNhc3RTaGFkb3dgKSBhbmQgcmVxdWVzdHMgYSBzaGFkb3cgbWFwIHJlZnJlc2gsIHNvIHRoZSBTREZcbiAgICogb2JqZWN0cyBhcHBlYXIgaW4gLyBkaXNhcHBlYXIgZnJvbSB0aGUgc2hhZG93IG1hcHMuXG4gICAqXG4gICAqIFdpdGggcGVyLWNvbXBvbmVudCB2aXNpYmxlIG1hdGVyaWFscywgdGhlIHNoYWRvdyBjYXN0ZXJzIGFyZSBzcGxpdCBwZXIgY29tcG9uZW50XG4gICAqIGFzIHdlbGwgKHRoZWlyIHRleHR1cmVzIGFuZCB1bmlmb3JtcyBhcmUgdGhlbiBpbmRlcGVuZGVudCBpbiB0aGUgc2hhZG93IG1hcHMpLlxuICAgKiBPdGhlcndpc2UgdGhlIGxlZ2FjeSBtZXJnZWQgY2FzdGVyIG1hdGVyaWFscyBhcmUgcmVidWlsdCBmcm9tIGBjb2xsZWN0UnJuSnNvbmAuXG4gICAqXG4gICAqIENhbGwgdGhpcyB3aGVuIGEgcmF5bWFyY2hpbmcgZ3JhcGggb3IgYSBjb21wb25lbnQncyBgY2FzdFNoYWRvd2AgZmxhZyBjaGFuZ2VzLlxuICAgKi9cbiAgcHVibGljIHJlZnJlc2hSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsKCkge1xuICAgIHRoaXMuX19yYXltYXJjaGluZy5yZWZyZXNoU2hhZG93TWF0ZXJpYWxzKCk7XG4gIH1cblxuICAvKiogVGhlIHJlZ3VsYXIgKHNwb3QgLyBkaXJlY3Rpb25hbCkgU0RGIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWwgKGZvciB0ZXN0cy9kZWJ1Z2dpbmcpLiAqL1xuICBwdWJsaWMgZ2V0UmF5bWFyY2hpbmdTaGFkb3dNYXRlcmlhbCgpOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yYXltYXJjaGluZy5nZXRTaGFkb3dNYXRlcmlhbCgpO1xuICB9XG5cbiAgLyoqIFRoZSByZWd1bGFyIFNERiBzaGFkb3cgY2FzdGVyIG1hdGVyaWFsIG9mIG9uZSBjb21wb25lbnQgKGZvciB0ZXN0cy9kZWJ1Z2dpbmcpLiAqL1xuICBwdWJsaWMgZ2V0UmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNYXRlcmlhbChjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50KTogTWF0ZXJpYWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmF5bWFyY2hpbmcuZ2V0Q29tcG9uZW50U2hhZG93TWF0ZXJpYWwoY29tcG9uZW50KTtcbiAgfVxuXG4gIC8qKiBNYXRlcmlhbHMgb3V0c2lkZSBtZXNoIHByaW1pdGl2ZXMgdGhhdCBzdGlsbCByZWNlaXZlIHNoYWRvd3MgKHRoZSByYXltYXJjaGluZyBtYXRlcmlhbHMpLiAqL1xuICBwcml2YXRlIF9fZ2V0QWRkaXRpb25hbFNoYWRvd01hdGVyaWFscygpOiBNYXRlcmlhbFtdIHtcbiAgICByZXR1cm4gdGhpcy5fX3JheW1hcmNoaW5nLmdldEFsbE1hdGVyaWFscygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCB0byBzZXQgdXAgdGhlIGZyYW1lIHdpdGggYWxsIGNvbmZpZ3VyZWQgZXhwcmVzc2lvbnMuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGlzIGNhbGxlZCBhdXRvbWF0aWNhbGx5IGR1cmluZyB0aGUgcmVuZGVyIGxvb3AgdG8gY29uZmlndXJlXG4gICAqIHRoZSBmcmFtZSB3aXRoIGFsbCBuZWNlc3NhcnkgZXhwcmVzc2lvbnMgaW4gdGhlIGNvcnJlY3Qgb3JkZXI6XG4gICAqIDEuIEluaXRpYWwgZXhwcmVzc2lvbiAoYnVmZmVyIGNsZWFyaW5nKVxuICAgKiAyLiBCYWNrZ3JvdW5kIGV4cHJlc3Npb24gKHNjcmVlbi1zcGFjZSBlbnZpcm9ubWVudCwgbm8gZGVwdGgpXG4gICAqIDMuIFNoYWRvdyBleHByZXNzaW9uc1xuICAgKiA0LiBNYWluIGV4cHJlc3Npb25zIChvcGFxdWUgcmVuZGVyaW5nKVxuICAgKiA1LiBNaXBtYXAgZ2VuZXJhdGlvblxuICAgKiA2LiBNdWx0aS12aWV3IGJsaXR0aW5nXG4gICAqIDcuIFJheW1hcmNoaW5nIGV4cHJlc3Npb24gZm9yIHRyYW5zbWlzc2lvbiBtYXRlcmlhbHMgKHNhbXBsZXMgdGhlIHNjZW5lIGNvbG9yO1xuICAgKiAgICB3aXRob3V0IHRyYW5zbWlzc2lvbiB0aGUgcmF5bWFyY2hpbmcgZXhwcmVzc2lvbiBpcyBkcmF3biBiZWZvcmUgc3RlcCA0KVxuICAgKiA4LiBUcmFuc3BhcmVudCBleHByZXNzaW9uc1xuICAgKiA5LiBCbG9vbSBlZmZlY3RcbiAgICogMTAuIFRvbmUgbWFwcGluZ1xuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCkge1xuICAgIGNvbnN0IGZyYW1lID0gdGhpcy5fX2ZyYW1lO1xuICAgIGlmIChmcmFtZSA9PSBudWxsKSB7XG4gICAgICBjb25zb2xlLmxvZygnRnJhbWUgaXMgbm90IHNldC4nKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZnJhbWUuY2xlYXJFeHByZXNzaW9ucygpO1xuICAgIC8vIGluaXRpYWwgZXhwcmVzc2lvbiBmb3IgY2xlYXJpbmcgdGhlIGZyYW1lIGJ1ZmZlclxuICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX2luaXRpYWxFeHByZXNzaW9uISk7XG5cbiAgICAvLyBTY3JlZW4tc3BhY2UgYmFja2dyb3VuZDogYSBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzIHdpdGggZGVwdGggdGVzdCBhbmQgZGVwdGhcbiAgICAvLyB3cml0ZSBkaXNhYmxlZC4gRHJhd2luZyBpdCBiZWZvcmUgdGhlIHNjZW5lIGd1YXJhbnRlZXMgdGhhdCBpdCBuZXZlciBvY2NsdWRlc1xuICAgIC8vIGdlb21ldHJ5IG9yIHRoZSByYXltYXJjaGluZyBTREYsIHdoYXRldmVyIHRoZWlyIGRpc3RhbmNlIGZyb20gdGhlIGNhbWVyYS5cbiAgICBpZiAodGhpcy5fX2JhY2tncm91bmRNYXRlcmlhbCAhPSBudWxsICYmIHRoaXMuX19iYWNrZ3JvdW5kRXhwcmVzc2lvbiAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fYmFja2dyb3VuZFJlbmRlclBhc3MhLmlzT3V0cHV0Rm9yVnIgPSB0aGlzLl9faXNTaW1wbGU7XG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKHRoaXMuX19iYWNrZ3JvdW5kRXhwcmVzc2lvbik7XG4gICAgfVxuXG4gICAgLy8gUGVyLWNvbXBvbmVudCBtYXRlcmlhbHMgcmVuZGVyIG9uZSBwYXNzIHBlciBjb21wb25lbnQgKFNJRCBvcmRlcik7IG90aGVyd2lzZSB0aGVcbiAgICAvLyBsZWdhY3kgbWVyZ2VkIG1hdGVyaWFsIHJlbmRlcnMgZXZlcnl0aGluZyBpbiBhIHNpbmdsZSBwYXNzLlxuICAgIGNvbnN0IHJheW1hcmNoaW5nRXhwcmVzc2lvbiA9IHRoaXMuX19yYXltYXJjaGluZy5idWlsZEV4cHJlc3Npb24oKTtcblxuICAgIGlmICghdGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICAvLyBkZXB0aCBtYXAgZ2VuZXJhdGlvbiBmb3Igc2hhZG93IG1hcHBpbmcuIFRoaXMgcnVucyBiZWZvcmUgdGhlIHJheW1hcmNoaW5nXG4gICAgICAvLyBwYXNzIHNvIHRoYXQgdGhlIHJheW1hcmNoaW5nIG1hdGVyaWFsIHJlYWRzIHRoZSBzaGFkb3cgbWFwcyBvZiB0aGlzIGZyYW1lLlxuICAgICAgZm9yIChjb25zdCBleHAgb2YgdGhpcy5fX3NoYWRvd0V4cHJlc3Npb25zKSB7XG4gICAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24oZXhwKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCByYXltYXJjaGluZ1VzZXNUcmFuc21pc3Npb24gPSB0aGlzLl9fcmF5bWFyY2hpbmcuaXNUcmFuc21pc3Npb25FbmFibGVkKCk7XG4gICAgaWYgKCFyYXltYXJjaGluZ1VzZXNUcmFuc21pc3Npb24pIHtcbiAgICAgIC8vIExlZ2FjeSBvcmRlcjogdGhlIFNERiBpcyBkcmF3biBiZWZvcmUgdGhlIG9wYXF1ZSBleHByZXNzaW9ucyAoaXRzIGRlcHRoIHdyaXRlc1xuICAgICAgLy8gY3VsbCBvcGFxdWUgbWVzaGVzIGJlaGluZCBpdCksIGFuZCBibGVuZGVkIHByaW1pdGl2ZXMgcmVuZGVyZWQgYnkgdGhvc2VcbiAgICAgIC8vIGV4cHJlc3Npb25zIGRyYXcgb3ZlciB0aGUgU0RGLlxuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbihyYXltYXJjaGluZ0V4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIC8vIG1haW4gZXhwcmVzc2lvbnMgZm9yIG9wYXF1ZSByZW5kZXJpbmdcbiAgICBmb3IgKGNvbnN0IGV4cCBvZiB0aGlzLl9fZXhwcmVzc2lvbnMpIHtcbiAgICAgIGlmICh0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgICAgLy8gb3V0cHV0IFZSIGRpc3BsYXlcbiAgICAgICAgZXhwLnJlbmRlclBhc3Nlcy5mb3JFYWNoKHJlbmRlclBhc3MgPT4ge1xuICAgICAgICAgIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWciA9IHRydWU7XG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZXhwLnJlbmRlclBhc3Nlcy5mb3JFYWNoKHJlbmRlclBhc3MgPT4ge1xuICAgICAgICAgIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWciA9IGZhbHNlO1xuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24oZXhwKTtcbiAgICB9XG5cbiAgICAvLyBtaXBtYXAgZ2VuZXJhdGlvbiBmb3IgZ2xURiB0cmFuc21pc3Npb24gdmlzdWFsIGVmZmVjdFxuICAgIGlmICghdGhpcy5fX2lzU2ltcGxlICYmIHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uICE9IG51bGwgJiYgIU1pc2NVdGlsLmlzTW9iaWxlKCkpIHtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX2dlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIC8vIG11bHRpLXZpZXcgYmxpdHRpbmcgZm9yIFZSIHJlbmRlcmluZ1xuICAgIGlmICghdGhpcy5fX2lzU2ltcGxlICYmIHRoaXMuX19tdWx0aVZpZXdCbGl0QmFja0J1ZmZlckV4cHJlc3Npb24gIT0gbnVsbCkge1xuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbih0aGlzLl9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICAvLyBSYXltYXJjaGluZyB3aXRoIHRyYW5zbWlzc2lvbiBzYW1wbGVzIHRoZSBzY2VuZSBjb2xvciBiZWhpbmQgdGhlIFNERiwgc28gaXQgcnVuc1xuICAgIC8vIGFmdGVyIHRoZSBvcGFxdWUgZXhwcmVzc2lvbnMgKGFuZCBhZnRlciB0aGUgYmFjayBidWZmZXIgYW5kIGl0cyBtaXBtYXBzIGFyZVxuICAgIC8vIHJlYWR5KS4gSXQgc3RpbGwgcnVucyBiZWZvcmUgdGhlIHRyYW5zcGFyZW50IGV4cHJlc3Npb25zLCB3aG9zZSBtYXRlcmlhbHMgcmVmcmFjdFxuICAgIC8vIHRoZSBTREYsIGFuZCBpdHMgZGVwdGggd3JpdGVzIGN1bGwgb3BhcXVlIG1lc2hlcyBiZWhpbmQgdGhlIFNERiBhcyBiZWZvcmUuXG4gICAgaWYgKHJheW1hcmNoaW5nVXNlc1RyYW5zbWlzc2lvbikge1xuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbihyYXltYXJjaGluZ0V4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIC8vIHRyYW5zcGFyZW50IGV4cHJlc3Npb25zIGZvciB0cmFuc3BhcmVudCByZW5kZXJpbmdcbiAgICBmb3IgKGNvbnN0IGV4cCBvZiB0aGlzLl9fdHJhbnNwYXJlbnRPbmx5RXhwcmVzc2lvbnMpIHtcbiAgICAgIGlmICh0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgICAgLy8gb3V0cHV0IFZSIGRpc3BsYXlcbiAgICAgICAgZXhwLnJlbmRlclBhc3Nlcy5mb3JFYWNoKHJlbmRlclBhc3MgPT4ge1xuICAgICAgICAgIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWciA9IHRydWU7XG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZXhwLnJlbmRlclBhc3Nlcy5mb3JFYWNoKHJlbmRlclBhc3MgPT4ge1xuICAgICAgICAgIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWciA9IGZhbHNlO1xuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24oZXhwKTtcbiAgICB9XG5cbiAgICAvLyBnaXptbyBleHByZXNzaW9uIGZvciByZW5kZXJpbmcgZ2l6bW9zXG4gICAgLy8gSW4gbm9uLXNpbXBsZSBtb2RlLCBnaXptb3MgYXJlIHJlbmRlcmVkIHRvIHRoZSBvZmZzY3JlZW4gZnJhbWVidWZmZXIgKGJlZm9yZSB0b25lIG1hcHBpbmcpXG4gICAgLy8gdG8gaGF2ZSBwcm9wZXIgZGVwdGggdGVzdGluZy4gSW4gc2ltcGxlIG1vZGUsIGdpem1vcyBhcmUgcmVuZGVyZWQgdG8gdGhlIGJhY2sgYnVmZmVyLlxuICAgIGlmICh0aGlzLl9fZ2l6bW9FeHByZXNzaW9uLnJlbmRlclBhc3Nlcy5sZW5ndGggPiAwKSB7XG4gICAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgICAvLyBTZXQgZnJhbWVidWZmZXIgZm9yIGdpem1vIHJlbmRlciBwYXNzZXMgc28gdGhleSByZW5kZXIgdG8gdGhlIHNhbWUgRkJPIGFzIHRoZSBtYWluIHNjZW5lXG4gICAgICAgIC8vIFVzZSBfX2dldE1haW5GcmFtZUJ1ZmZlcigpIChNU0FBIGZyYW1lYnVmZmVyKSB0byBzaGFyZSB0aGUgc2FtZSBkZXB0aCBidWZmZXIgd2l0aCB0aGUgbWFpbiBzY2VuZS5cbiAgICAgICAgLy8gTm90ZTogX19nZXRNYWluRnJhbWVCdWZmZXJSZXNvbHZlKCkgZG9lc24ndCB3b3JrIGJlY2F1c2UgZGVwdGggaXMgbm90IHJlc29sdmVkIGluIFdlYkdQVSBNU0FBIHJlc29sdmUuXG4gICAgICAgIGNvbnN0IG1haW5GcmFtZUJ1ZmZlciA9IHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXIoKTtcbiAgICAgICAgaWYgKG1haW5GcmFtZUJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICAgICAgZm9yIChjb25zdCBycCBvZiB0aGlzLl9fZ2l6bW9FeHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICAgICAgcnAuc2V0RnJhbWVidWZmZXIobWFpbkZyYW1lQnVmZmVyKTtcbiAgICAgICAgICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNc2FhICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgcnAuc2V0UmVzb2x2ZUZyYW1lYnVmZmVyKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmUhKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX2dpem1vRXhwcmVzc2lvbik7XG4gICAgfVxuXG4gICAgY29uc3QgZW50aXRpZXMgPSB0aGlzLl9fZXhwcmVzc2lvbnMuZmxhdE1hcChleHByZXNzaW9uID0+XG4gICAgICBleHByZXNzaW9uLnJlbmRlclBhc3Nlcy5mbGF0TWFwKHJlbmRlclBhc3MgPT4gcmVuZGVyUGFzcy5lbnRpdGllcylcbiAgICApIGFzIElTY2VuZUdyYXBoRW50aXR5W107XG4gICAgdGhpcy5fX2VudGl0aWVzRm9yU2hhZG93ID0gZW50aXRpZXM7XG5cbiAgICAvLyB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nOiBtb3Rpb24gdmVjdG9ycyBhbmQgdGhlIHJlc29sdmUgd2l0aCB0aGUgaGlzdG9yeVxuICAgIGlmICh0aGlzLl9fdGVtcG9yYWxBQSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fdGVtcG9yYWxBQS5zZXRFbnRpdGllcyhlbnRpdGllcyk7XG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKHRoaXMuX190ZW1wb3JhbEFBLmV4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIC8vIG11bHRpLXZpZXcgYmxpdHRpbmcgZm9yIFZSIHJlbmRlcmluZ1xuICAgIGlmICghdGhpcy5fX2lzU2ltcGxlICYmIHRoaXMuX19tdWx0aVZpZXdCbGl0RXhwcmVzc2lvbiAhPSBudWxsKSB7XG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKHRoaXMuX19tdWx0aVZpZXdCbGl0RXhwcmVzc2lvbik7XG4gICAgfVxuXG4gICAgLy8gYmxvb20gZWZmZWN0IGZvciBwb3N0LXByb2Nlc3NpbmdcbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSAmJiB0aGlzLl9faXNCbG9vbSAmJiB0aGlzLl9fYmxvb21FeHByZXNzaW9uICE9IG51bGwpIHtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX2Jsb29tRXhwcmVzc2lvbik7XG4gICAgfVxuXG4gICAgLy8gdG9uZSBtYXBwaW5nIGZvciBIRFIgdG8gTERSIGNvbnZlcnNpb25cbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSAmJiB0aGlzLl9fdG9uZU1hcHBpbmdFeHByZXNzaW9uICE9IG51bGwpIHtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX3RvbmVNYXBwaW5nRXhwcmVzc2lvbik7XG4gICAgfVxuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBRUEsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxlQUFlLGFBQWEsdUJBQWlEO0FBQ3RGLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMsYUFBYTtBQUV0QixTQUFTLGlDQUFpQztBQUMxQyxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLG9CQUFvQjtBQUU3QixTQUFTLHNCQUFzQjtBQUMvQixTQUFTLGVBQWU7QUFDeEIsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxVQUFVO0FBQ25CLFNBQVMsY0FBYztBQUN2QixTQUFTLEtBQUssVUFBVTtBQUt4QixTQUFTLGVBQWU7QUFDeEIsU0FBUyxtQkFBbUI7QUFDNUIsU0FBUyxrQkFBa0I7QUFDM0IsU0FBUyxhQUFhO0FBRXRCLFNBQVMsa0JBQWtCO0FBQzNCLFNBQVMsc0JBQXNCLHdCQUF3QjtBQUN2RCxTQUFTLDJCQUEyQjtBQWdEN0IsSUFBTSx3QkFBTixjQUFvQyxTQUFTO0FBQUEsRUF5RGxELFlBQVksUUFBZ0I7QUFDMUIsVUFBTTtBQXpEUixTQUFRQSxLQUFVO0FBQ2xCLFNBQVFDLEtBQVc7QUFDbkIsU0FBUUMsS0FBYTtBQUNyQixTQUFRQyxLQUFZO0FBQ3BCLFNBQVFDLEtBQWE7QUFDckIsU0FBUUMsS0FBaUI7QUFFekIsU0FBUUMsS0FBa0I7QUFlMUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQVFDLEtBQXNCO0FBUTlCO0FBQUEsU0FBUUMsS0FBOEIsQ0FBQztBQUN2QyxTQUFRQyxLQUFnQyxJQUFJLFdBQVc7QUFRdkQsU0FBUUMsS0FBNkMsQ0FBQztBQVF0RCxTQUFRQyxLQUFvQixnQkFBZ0I7QUFHNUMsU0FBUUMsS0FBb0MsQ0FBQztBQUM3QyxTQUFRQyxLQUEyQyxDQUFDO0FBT2xELFNBQUtDLElBQVc7QUFDaEIsU0FBS0MsS0FBZ0IsSUFBSSxZQUFZLE1BQU07QUFDM0MsU0FBS0MsS0FBZ0IsSUFBSSxNQUFNLE1BQU07QUFDckMsU0FBS0MsS0FBZ0IsSUFBSSxvQkFBb0IsUUFBUTtBQUFBLE1BQ25ELHFCQUFxQixPQUFPLEVBQUUsT0FBTyxLQUFLakIsSUFBUyxRQUFRLEtBQUtDLEdBQVM7QUFBQSxNQUN6RSxpQkFBaUIsTUFBTSxLQUFLaUI7QUFBQSxNQUM1QixzQkFBc0IsZ0JBQWMsS0FBS0MsR0FBc0MsVUFBVTtBQUFBLE1BQ3pGLGdCQUFnQixNQUFNLEtBQUtKO0FBQUEsTUFDM0IsZUFBZSxNQUFNO0FBakozQjtBQWtKUSxZQUFJLEtBQUtYLElBQVk7QUFFbkIsaUJBQU87QUFBQSxRQUNUO0FBQ0EsY0FBTSxXQUFVLFVBQUtnQixHQUErQixNQUFwQyxtQkFBdUMsb0NBQW9DO0FBQzNGLGNBQU0sVUFBVSxLQUFLQztBQUNyQixlQUFPLFdBQVcsUUFBUSxXQUFXLE9BQU8sRUFBRSxTQUFTLFFBQVEsSUFBSTtBQUFBLE1BQ3JFO0FBQUEsTUFDQSwwQkFBMEIsTUFBTTtBQUM5QixZQUFJLEtBQUtDLE1BQVcsTUFBTTtBQUN4QixlQUFLQyxHQUErQjtBQUFBLFFBQ3RDO0FBQUEsTUFDRjtBQUFBLElBQ0YsQ0FBQztBQUFBLEVBQ0g7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVdRQyxLQUFxQjtBQUMzQixRQUFJLEtBQUtDLE1BQTBCLE1BQU07QUFDdkMsV0FBS0EsR0FBdUIsc0JBQXNCO0FBQ2xELFdBQUtBLEtBQXlCO0FBQUEsSUFDaEM7QUFDQSxRQUFJLEtBQUtDLE1BQThCLE1BQU07QUFDM0MsV0FBS0EsR0FBMkIsc0JBQXNCO0FBQ3RELFdBQUtBLEtBQTZCO0FBQUEsSUFDcEM7QUFDQSxRQUFJLEtBQUtDLE1BQXFCLE1BQU07QUFDbEMsV0FBS0EsR0FBa0Isc0JBQXNCO0FBQzdDLFdBQUtBLEtBQW9CO0FBQUEsSUFDM0I7QUFDQSxRQUFJLEtBQUtDLE1BQXdCLE1BQU07QUFDckMsV0FBS0EsR0FBcUIsc0JBQXNCO0FBQ2hELFdBQUtBLEtBQXVCO0FBQUEsSUFDOUI7QUFDQSxRQUFJLEtBQUtDLE1BQW9DLE1BQU07QUFDakQsV0FBS0EsR0FBaUMsc0JBQXNCO0FBQzVELFdBQUtBLEtBQW1DO0FBQUEsSUFDMUM7QUFDQSxTQUFLYixHQUFjLHNCQUFzQjtBQUN6QyxRQUFJLEtBQUtjLE1BQWdCLE1BQU07QUFDN0IsV0FBS0EsR0FBYSxzQkFBc0I7QUFDeEMsV0FBS0EsS0FBZTtBQUFBLElBQ3RCO0FBQ0EsU0FBS1IsS0FBVTtBQUNmLFNBQUtTLEtBQThCO0FBQ25DLFNBQUtDLEtBQTRCO0FBQ2pDLFNBQUtDLEtBQW9CO0FBQ3pCLFNBQUtDLEtBQTBCO0FBQy9CLFNBQUtDLEtBQXlCO0FBQzlCLFNBQUtDLEtBQXlCO0FBQzlCLFNBQUtuQixHQUFjLGVBQWU7QUFBQSxFQUNwQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBc0NBLE1BQU0sTUFDSixhQUNBLGNBQ0EsRUFBRSxXQUFXLE9BQU8sVUFBVSxPQUFPLGdCQUFnQixNQUFNLFdBQVcsT0FBTyxlQUFlLE1BQU0sSUFBSSxDQUFDLEdBQ3ZHO0FBQ0EsU0FBS2pCLEtBQVU7QUFDZixTQUFLQyxLQUFXO0FBQ2hCLFNBQUtFLEtBQVk7QUFDakIsU0FBS0QsS0FBYTtBQUNsQixTQUFLRSxLQUFhO0FBQ2xCLFNBQUtDLEtBQWlCO0FBQ3RCLFNBQUtDLEtBQWtCO0FBQ3ZCLFFBQUksS0FBS2dCLE1BQVcsTUFBTTtBQUN4QixhQUFPLElBQUksSUFBSTtBQUFBLFFBQ2IsU0FBUztBQUFBLFFBQ1QsT0FBTztBQUFBLE1BQ1QsQ0FBQztBQUFBLElBQ0g7QUFFQSxVQUFNLFFBQVEsSUFBSSxNQUFNO0FBQ3hCLFNBQUtBLEtBQVU7QUFFZixRQUFJLENBQUMsS0FBS2xCLElBQVk7QUFDcEIsWUFBTSx1QkFBdUIsSUFBSSxRQUFRLEtBQUtVLEdBQVU7QUFBQSxRQUN0RCxPQUFPLGlCQUFpQjtBQUFBLFFBQ3hCLE9BQU8saUJBQWlCO0FBQUEsUUFDeEIsV0FBVyxpQkFBaUI7QUFBQSxRQUM1QixXQUFXLGlCQUFpQjtBQUFBLE1BQzlCLENBQUM7QUFDRCwyQkFBcUIsT0FBTztBQUM1QixXQUFLTyxLQUF5QjtBQUU5QixXQUFLZ0IsR0FBc0IsYUFBYSxZQUFZO0FBR3BELFVBQUksVUFBVTtBQUNaLGFBQUtuQixLQUFpQixJQUFJLGFBQWEsS0FBS0osR0FBVSxhQUFhO0FBQUEsTUFDckU7QUFFQSxVQUFJLEtBQUtlLE1BQW9DLFFBQVEsQ0FBQyxTQUFTLFNBQVMsR0FBRztBQUV6RSxhQUFLRSxLQUE4QixLQUFLTyxHQUFpQyxLQUFLVCxFQUFnQztBQUFBLE1BQ2hIO0FBRUEsVUFBSSxLQUFLSixNQUEwQixNQUFNO0FBRXZDLGFBQUtjLEtBQXNDLEtBQUtDO0FBQUEsVUFDOUMsS0FBS2Y7QUFBQSxRQUNQO0FBQ0EsYUFBS08sS0FBNEIsS0FBS1MsR0FBK0IsS0FBS2hCLEVBQXNCO0FBQUEsTUFDbEc7QUFFQSxZQUFNLHlCQUF5QixLQUFLaUIsR0FBNEI7QUFDaEUsVUFBSSx1Q0FDRix1QkFBdUIsb0NBQW9DLENBQUM7QUFHOUQsVUFBSSxLQUFLQyxHQUFxQixHQUFHO0FBQy9CLGFBQUtiLEtBQWUsSUFBSTtBQUFBLFVBQ3RCLEtBQUtoQjtBQUFBLFVBQ0w7QUFBQSxVQUNBO0FBQUEsVUFDQSx1QkFBdUIsb0NBQW9DLENBQUM7QUFBQSxRQUM5RDtBQUNBLCtDQUF1QyxLQUFLZ0IsR0FBYTtBQUFBLE1BQzNEO0FBR0EsVUFBSSxTQUFTO0FBQ1gsY0FBTSxpQkFBaUI7QUFDdkIsY0FBTSxFQUFFLGlCQUFpQixvQkFBb0IsSUFBSSxLQUFLZCxHQUFjLHNCQUFzQjtBQUFBLFVBQ3hGO0FBQUEsVUFDQSxZQUFZLENBQUM7QUFBQSxRQUNmLENBQUM7QUFDRCxhQUFLaUIsS0FBb0I7QUFDekIsK0NBQXVDO0FBQUEsTUFDekM7QUFHQSxZQUFNLHdCQUF3QixLQUFLVyxHQUE2QixvQ0FBb0M7QUFDcEcsV0FBS1YsS0FBMEI7QUFBQSxJQUNqQztBQUdBLFNBQUtXLEtBQXNCLEtBQUtDLEdBQXlCO0FBRXpELFFBQUksS0FBS3RDLEdBQWMsU0FBUyxHQUFHO0FBQ2pDLFdBQUssZUFBZSxLQUFLQSxFQUFhO0FBQUEsSUFDeEM7QUFFQSxTQUFLUyxHQUFjLGdCQUFnQjtBQUVuQyxTQUFLa0IsS0FBeUIsS0FBS1ksR0FBNEI7QUFDL0QsUUFBSSxLQUFLQyxNQUF3QixNQUFNO0FBQ3JDLFdBQUtaLEdBQXdCLGlDQUFpQyxLQUFLWSxFQUFvQjtBQUFBLElBQ3pGO0FBRUEsU0FBS3pCLEdBQStCO0FBR3BDLFNBQUtoQixLQUFzQixLQUFLMEMsR0FBa0I7QUFFbEQsV0FBTyxJQUFJLEdBQUc7QUFBQSxFQUNoQjtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS1FBLEtBQTZCO0FBL1Z2QztBQWdXSSxVQUFNLGNBQWMsS0FBS25DLEVBQVM7QUFDbEMsYUFBUSxnREFBYSxnQkFBYixZQUE0QixVQUFVLFlBQWEsWUFBWTtBQUFBLEVBQ3pFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFXUW9DLEtBQThDO0FBQ3BELFVBQU0sa0JBQWtCLEtBQUtELEdBQWtCO0FBQy9DLFFBQUksS0FBSzFDLE9BQXdCLGlCQUFpQjtBQUNoRDtBQUFBLElBQ0Y7QUFDQSxTQUFLQSxLQUFzQjtBQUUzQixTQUFLTyxFQUFTLG1CQUFtQixvQ0FBb0M7QUFDckUsU0FBSyxPQUFPLEtBQUtkLElBQVMsS0FBS0MsRUFBUTtBQUFBLEVBQ3pDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNRbUIsS0FBMEQ7QUFDaEUsUUFBSSxLQUFLSyxNQUEwQixNQUFNO0FBQ3ZDLGFBQU8sS0FBSzBCO0FBQUEsSUFDZDtBQUNBLFdBQU8sS0FBS3RCO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTUWEsS0FBdUQ7QUFDN0QsUUFBSSxLQUFLakIsTUFBMEIsTUFBTTtBQUN2QyxhQUFPLEtBQUtDO0FBQUEsSUFDZDtBQUNBLFdBQU8sS0FBS0U7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNRd0IsS0FBZ0Q7QUEzWjFEO0FBNFpJLFFBQUksS0FBSzNCLE1BQTBCLE1BQU07QUFDdkMsYUFBTyxLQUFLQTtBQUFBLElBQ2Q7QUFFQSxZQUFPLFVBQUtFLE9BQUwsWUFBMEIsS0FBS0M7QUFBQSxFQUN4QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNUWUsS0FBZ0M7QUF2YTFDO0FBd2FJLFFBQUksQ0FBQyxLQUFLdEMsTUFBa0IsS0FBS0QsSUFBWTtBQUMzQyxhQUFPO0FBQUEsSUFDVDtBQUVBLFdBQU8sR0FBQyxVQUFLVSxFQUFTLDBCQUFkLG1CQUFxQztBQUFBLEVBQy9DO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUF1Qk8sZUFDTCxhQUNBLFVBRUk7QUFBQSxJQUNGLGdCQUFnQjtBQUFBLEVBQ2xCLEdBQ0E7QUFFQSxVQUFNLHlCQUF5QixZQUFZLElBQUksZ0JBQWMsV0FBVyxNQUFNLENBQUM7QUFDL0UsU0FBS3VDLEdBQXNCLGFBQWE7QUFBQSxNQUN0QyxnQkFBZ0IsUUFBUTtBQUFBLElBQzFCLENBQUM7QUFDRCxRQUFJLFFBQVEsZ0JBQWdCO0FBQzFCLFdBQUtDLEdBQTJDLHNCQUFzQjtBQUFBLElBQ3hFO0FBRUEsUUFBSSxLQUFLcEMsTUFBa0IsTUFBTTtBQUMvQixZQUFNLFdBQVcsS0FBS1YsR0FBYztBQUFBLFFBQVEsZ0JBQzFDLFdBQVcsYUFBYSxRQUFRLGdCQUFjLFdBQVcsUUFBUTtBQUFBLE1BQ25FO0FBQ0EsV0FBS0ksS0FBc0IsS0FBS00sR0FBZTtBQUFBLFFBQzdDO0FBQUEsUUFDQSxLQUFLcUMsR0FBK0I7QUFBQSxRQUNwQyxLQUFLdEMsR0FBYyxzQkFBc0I7QUFBQSxNQUMzQztBQUFBLElBQ0Y7QUFFQSxTQUFLTSxHQUErQjtBQUFBLEVBQ3RDO0FBQUEsRUFFTyxtQkFBbUIsWUFBd0I7QUFDaEQsU0FBS2QsS0FBb0I7QUFBQSxFQUMzQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQStCQSxnQkFBZ0IsTUFBOEI7QUFDNUMsUUFBSSxLQUFLYSxNQUFXLE1BQU07QUFDeEIsYUFBTyxJQUFJLElBQUk7QUFBQSxRQUNiLFNBQVM7QUFBQSxRQUNULE9BQU87QUFBQSxNQUNULENBQUM7QUFBQSxJQUNIO0FBRUEsU0FBS2tDLEtBQWE7QUFFbEIsU0FBS2pDLEdBQStCO0FBRXBDLFNBQUtULEVBQVMsZ0JBQWdCLE1BQU07QUFFbEMsV0FBS29DLEdBQTRDO0FBRWpELFlBQU0sZUFBZSxLQUFLaEM7QUFDMUIsVUFBSSxnQkFBZ0IsTUFBTTtBQUV4QixjQUFNLFdBQVcsS0FBS0w7QUFDdEIsY0FBTSxzQkFBc0IsS0FBSzBDLEdBQStCO0FBQ2hFLFlBQUksYUFBYSxlQUFlLEdBQUc7QUFDakMsZUFBSzNDLEtBQXNCLGFBQWE7QUFBQSxZQUN0QztBQUFBLFlBQ0E7QUFBQSxZQUNBLEtBQUtLLEdBQWMsc0JBQXNCO0FBQUEsVUFDM0M7QUFDQSxlQUFLTSxHQUErQjtBQUFBLFFBQ3RDO0FBQ0EscUJBQWEsZUFBZSxVQUFVLG1CQUFtQjtBQUFBLE1BQzNEO0FBR0EsV0FBS04sR0FBYyw2QkFBNkI7QUFDaEQsV0FBS3dDLEdBQXlCO0FBQzlCLFdBQUssS0FBS25DLEVBQVE7QUFBQSxJQUNwQixDQUFDO0FBRUQsV0FBTyxJQUFJLEdBQUc7QUFBQSxFQUNoQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFlQSxPQUFPO0FBQ0wsU0FBSzRCLEdBQTRDO0FBQ2pELFNBQUtPLEdBQXlCO0FBQzlCLFNBQUtELEdBQVksS0FBS2xDLEVBQVE7QUFBQSxFQUNoQztBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS0EsSUFBSSxlQUF3QjtBQUMxQixXQUFPLEtBQUtRLE1BQWdCO0FBQUEsRUFDOUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEseUJBQXlCO0FBM2tCM0I7QUE0a0JJLGVBQUtBLE9BQUwsbUJBQW1CO0FBQUEsRUFDckI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSw2QkFBNkIsUUFBZ0I7QUFDL0MsUUFBSSxLQUFLQSxNQUFnQixNQUFNO0FBQzdCLFdBQUtBLEdBQWEscUJBQXFCO0FBQUEsSUFDekM7QUFBQSxFQUNGO0FBQUEsRUFFQSxJQUFJLCtCQUF1QztBQXpsQjdDO0FBMGxCSSxZQUFPLGdCQUFLQSxPQUFMLG1CQUFtQix1QkFBbkIsWUFBeUM7QUFBQSxFQUNsRDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLElBQUksNEJBQTRCLFFBQWdCO0FBQzlDLFFBQUksS0FBS0EsTUFBZ0IsTUFBTTtBQUM3QixXQUFLQSxHQUFhLG9CQUFvQjtBQUFBLElBQ3hDO0FBQUEsRUFDRjtBQUFBLEVBRUEsSUFBSSw4QkFBc0M7QUF4bUI1QztBQXltQkksWUFBTyxnQkFBS0EsT0FBTCxtQkFBbUIsc0JBQW5CLFlBQXdDO0FBQUEsRUFDakQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsZ0NBQWdDLE9BQWU7QUFDN0MsUUFBSSxLQUFLQSxNQUFnQixNQUFNO0FBQzdCLFdBQUtBLEdBQWEsb0JBQW9CO0FBQUEsSUFDeEM7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLUTJCLEtBQTJCO0FBQ2pDLFFBQUksS0FBSzNCLE1BQWdCLE1BQU07QUFDN0I7QUFBQSxJQUNGO0FBQ0EsVUFBTSxlQUFlLEtBQUt0QixHQUFjLFFBQVEsZ0JBQWMsV0FBVyxZQUFZO0FBQ3JGLFNBQUtzQixHQUFhLGFBQWEscUJBQXFCLEtBQUtoQixHQUFVLFlBQVksQ0FBQztBQUFBLEVBQ2xGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFpQkEsMkJBQTJCO0FBbnBCN0I7QUFvcEJJLGVBQUtJLE9BQUwsbUJBQXFCO0FBQUEsRUFDdkI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQTBCQSxPQUFPLE9BQWEsUUFBYztBQUNoQyxRQUFJLEtBQUtJLE1BQVcsTUFBTTtBQUN4QixhQUFPLElBQUksSUFBSTtBQUFBLFFBQ2IsU0FBUztBQUFBLFFBQ1QsT0FBTztBQUFBLE1BQ1QsQ0FBQztBQUFBLElBQ0g7QUFFQSxVQUFNLGNBQWMsS0FBS1IsRUFBUztBQUNsQyxRQUFJLEdBQUcsTUFBTSxXQUFXLE1BQUssMkNBQWEsY0FBYTtBQUNyRCxjQUFRLFlBQVksb0JBQW9CO0FBQ3hDLGVBQVMsWUFBWSxxQkFBcUI7QUFBQSxJQUM1QztBQUVBLFFBQUksU0FBUyxLQUFLLFVBQVUsR0FBRztBQUM3QixVQUFJLGdCQUFnQixLQUFLZDtBQUN6QixVQUFJLGlCQUFpQixLQUFLQztBQUMxQixVQUFJLGlCQUFpQixLQUFLLGtCQUFrQixHQUFHO0FBQzdDLGNBQU0sQ0FBQyxjQUFjLGFBQWEsSUFBSSxLQUFLYSxFQUFTLGNBQWM7QUFDbEUsd0JBQWdCO0FBQ2hCLHlCQUFpQjtBQUFBLE1BQ25CO0FBQ0EsVUFBSSxpQkFBaUIsS0FBSyxrQkFBa0IsR0FBRztBQUM3Qyx3QkFBZ0I7QUFDaEIseUJBQWlCO0FBQUEsTUFDbkI7QUFDQSxhQUFPLFFBQVE7QUFBQSxRQUNiLGtFQUFrRSxLQUFLLElBQUksTUFBTSxzQkFBc0IsYUFBYSxJQUFJLGNBQWM7QUFBQSxNQUN4STtBQUNBLGNBQVE7QUFDUixlQUFTO0FBQUEsSUFDWDtBQUdBLFVBQU0sMkJBQTJCLEtBQUssdUJBQXVCO0FBRTdELFNBQUtBLEVBQVMsYUFBYSxPQUFPLE1BQU07QUFFeEMsU0FBS1UsR0FBbUI7QUFDeEIsU0FBSyxNQUFNLE9BQU8sUUFBUTtBQUFBLE1BQ3hCLFVBQVUsS0FBS3RCO0FBQUEsTUFDZixTQUFTLEtBQUtDO0FBQUEsTUFDZCxlQUFlLEtBQUtHO0FBQUEsTUFDcEIsVUFBVSxLQUFLRjtBQUFBLE1BQ2YsY0FBYyxLQUFLQztBQUFBLElBQ3JCLENBQUM7QUFHRCxRQUFJLDRCQUE0QixNQUFNO0FBQ3BDLFdBQUssdUJBQXVCLHdCQUF3QjtBQUFBLElBQ3REO0FBRUEsV0FBTyxJQUFJLEdBQUc7QUFBQSxFQUNoQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQStCQSxlQUFlLFNBQXNCLFVBQXVCLE9BQXFCO0FBQy9FLFNBQUtVLEdBQWMsWUFBWSxTQUFTLFVBQVUsS0FBSztBQUV2RCxTQUFLUSxHQUErQjtBQUFBLEVBQ3RDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFXQSx1QkFBK0M7QUFDN0MsV0FBTyxLQUFLc0I7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUF1Qk8sc0JBQXNCLFVBQW9CO0FBM3lCbkQ7QUE0eUJJLFNBQUtHLEtBQXVCO0FBQzVCLGVBQUtaLE9BQUwsbUJBQTZCLGlDQUFpQztBQUM5RCxRQUFJLEtBQUtkLE1BQVcsTUFBTTtBQUN4QixXQUFLQyxHQUErQjtBQUFBLElBQ3RDO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9PLHdCQUE4QztBQUNuRCxXQUFPLEtBQUt5QjtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPTywyQkFBMkI7QUFDaEMsU0FBS0EsS0FBdUI7QUFDNUIsUUFBSSxLQUFLMUIsTUFBVyxNQUFNO0FBQ3hCLFdBQUtDLEdBQStCO0FBQUEsSUFDdEM7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVlBLDJCQUFtRDtBQUNqRCxXQUFPLEtBQUtXO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUF3QkEsMEJBQTBCLE9BQWU7QUFDdkMsU0FBS25CLEdBQWMsc0JBQXNCO0FBQUEsRUFDM0M7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBd0JBLDJCQUEyQixPQUFlO0FBQ3hDLFNBQUtBLEdBQWMsdUJBQXVCO0FBQUEsRUFDNUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUE0QkEsZUFBZSxRQUFnQjtBQUM3QixTQUFLQSxHQUFjLFdBQVc7QUFBQSxFQUNoQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBV1FzQyxHQUNOLGFBQ0EsVUFFSTtBQUFBLElBQ0YsZ0JBQWdCO0FBQUEsRUFDbEIsR0FDQTtBQUNBLGVBQVcsY0FBYyxhQUFhO0FBQ3BDLGlCQUFXLE1BQU0sV0FBVyxjQUFjO0FBQ3hDLFdBQUcsNEJBQTRCLElBQUk7QUFDbkMsV0FBRyxxQ0FBcUMsSUFBSTtBQUM1QyxXQUFHLHdDQUF3QyxJQUFJO0FBQy9DLFlBQUksUUFBUSxnQkFBZ0I7QUFHMUIsYUFBRyxpQ0FBaUMsS0FBSztBQUFBLFFBQzNDLE9BQU87QUFHTCxhQUFHLGlDQUFpQyxJQUFJO0FBQUEsUUFDMUM7QUFHQSxXQUFHLHFCQUFxQjtBQUN4QixZQUFJLENBQUMsS0FBS2pELElBQVk7QUFDcEIsZ0JBQU0sa0JBQWtCLEtBQUtnRCxHQUFxQjtBQUNsRCxjQUFJLG1CQUFtQixNQUFNO0FBQzNCLGVBQUcsZUFBZSxlQUFlO0FBQ2pDLGdCQUFJLEtBQUt6QixNQUFxQixNQUFNO0FBQ2xDLGlCQUFHLHNCQUFzQixLQUFLQyxFQUFxQjtBQUNuRCxpQkFBRyx1QkFBdUIsS0FBS0MsRUFBaUM7QUFBQSxZQUNsRSxXQUFXLEtBQUtKLE1BQTBCLE1BQU07QUFHOUMsaUJBQUcsc0JBQXNCLE1BQVM7QUFDbEMsaUJBQUcsdUJBQXVCLEtBQUtJLEVBQWdDO0FBQUEsWUFDakU7QUFBQSxVQUNGO0FBQUEsUUFDRjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQ0EsU0FBS3JCLEtBQWdCO0FBQ3JCLFNBQUtrRCxHQUFvQixXQUFXO0FBQUEsRUFDdEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhUUosR0FBMkMsYUFBMkI7QUFDNUUsZUFBVyxjQUFjLGFBQWE7QUFDcEMsaUJBQVcsbUJBQW1CLG1DQUFtQyxJQUFJO0FBQ3JFLGlCQUFXLE1BQU0sV0FBVyxjQUFjO0FBQ3hDLFdBQUcsNEJBQTRCLEtBQUs7QUFDcEMsV0FBRyxpQ0FBaUMsSUFBSTtBQUN4QyxXQUFHLHFDQUFxQyxLQUFLO0FBQzdDLFdBQUcsd0NBQXdDLEtBQUs7QUFDaEQsV0FBRyxxQkFBcUI7QUFJeEIsV0FBRyxxQkFBcUI7QUFHeEIsWUFBSSxDQUFDLEtBQUtsRCxJQUFZO0FBQ3BCLGFBQUcsZUFBZSxLQUFLZ0QsR0FBcUIsQ0FBRTtBQUU5QyxjQUFJLEtBQUt6QixNQUFxQixNQUFNO0FBQ2xDLGVBQUcsc0JBQXNCLEtBQUtDLEVBQW9CO0FBQUEsVUFDcEQsT0FBTztBQUNMLGVBQUcsc0JBQXNCLE1BQVM7QUFBQSxVQUNwQztBQUNBLHFCQUFXLFVBQVUsR0FBRyxVQUFVO0FBQ2hDLGtCQUFNLGdCQUFnQixPQUFPLGFBQWE7QUFDMUMsZ0JBQUksR0FBRyxNQUFNLGFBQWEsR0FBRztBQUMzQixvQkFBTSxPQUFPLGNBQWM7QUFDM0Isa0JBQUksR0FBRyxNQUFNLElBQUksR0FBRztBQUNsQix5QkFBUyxJQUFJLEdBQUcsSUFBSSxLQUFLLG1CQUFtQixHQUFHLEtBQUs7QUFDbEQsd0JBQU0sWUFBWSxLQUFLLGVBQWUsQ0FBQztBQUN2QyxpQ0FBZSxVQUFVLFVBQVUscUJBQXFCO0FBQUEsb0JBQ3RELFNBQVMsS0FBS1IsR0FBK0IsRUFBRyxvQ0FBb0MsQ0FBQztBQUFBLG9CQUNyRixTQUFTLEtBQUtDO0FBQUEsa0JBQ2hCLENBQUM7QUFBQSxnQkFDSDtBQUFBLGNBQ0Y7QUFBQSxZQUNGO0FBQUEsVUFDRjtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUNBLFNBQUtYLEtBQStCO0FBQ3BDLFNBQUtnRCxHQUFvQixXQUFXO0FBQUEsRUFDdEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVTyxpREFBdUQ7QUEvaENoRTtBQWdpQ0ksUUFBSSxLQUFLdEQsSUFBWTtBQUNuQjtBQUFBLElBQ0Y7QUFDQSxVQUFNLHFCQUFvQixVQUFLZ0IsR0FBK0IsTUFBcEMsbUJBQXVDLG9DQUFvQztBQUNyRyxVQUFNLFVBQVUsS0FBS0M7QUFDckIsUUFBSSxxQkFBcUIsUUFBUSxXQUFXLE1BQU07QUFDaEQ7QUFBQSxJQUNGO0FBQ0EsZUFBVyxjQUFjLEtBQUtYLElBQThCO0FBQzFELGlCQUFXLE1BQU0sV0FBVyxjQUFjO0FBQ3hDLG1CQUFXLFVBQVUsR0FBRyxVQUFVO0FBQ2hDLGdCQUFNLGdCQUFnQixPQUFPLGFBQWE7QUFDMUMsY0FBSSxHQUFHLE1BQU0sYUFBYSxHQUFHO0FBQzNCLGtCQUFNLE9BQU8sY0FBYztBQUMzQixnQkFBSSxHQUFHLE1BQU0sSUFBSSxHQUFHO0FBQ2xCLHVCQUFTLElBQUksR0FBRyxJQUFJLEtBQUssbUJBQW1CLEdBQUcsS0FBSztBQUNsRCxzQkFBTSxZQUFZLEtBQUssZUFBZSxDQUFDO0FBQ3ZDLCtCQUFlLFVBQVUsVUFBVSxxQkFBcUI7QUFBQSxrQkFDdEQsU0FBUztBQUFBLGtCQUNUO0FBQUEsZ0JBQ0YsQ0FBQztBQUFBLGNBQ0g7QUFBQSxZQUNGO0FBQUEsVUFDRjtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU1FvQyxLQUEyQjtBQUNqQyxVQUFNLGFBQWEsSUFBSSxXQUFXO0FBQ2xDLGVBQVcsbUJBQW1CLFdBQVcsSUFBSTtBQUc3QyxVQUFNLG9CQUFvQixJQUFJLFdBQVcsS0FBS2hDLENBQVE7QUFDdEQsc0JBQWtCLGFBQWEsUUFBUSxlQUFlLENBQUMsR0FBSyxHQUFLLEdBQUssQ0FBRyxDQUFDO0FBQzFFLHNCQUFrQixxQkFBcUI7QUFDdkMsc0JBQWtCLHFCQUFxQjtBQUN2QyxzQkFBa0IsZ0JBQWdCO0FBQ2xDLHNCQUFrQixtQkFBbUIscUJBQXFCLElBQUk7QUFDOUQsZUFBVyxnQkFBZ0IsQ0FBQyxpQkFBaUIsQ0FBQztBQUc5QyxRQUFJLENBQUMsS0FBS1YsSUFBWTtBQUNwQixZQUFNLGtDQUFrQyxJQUFJLFdBQVcsS0FBS1UsQ0FBUTtBQUNwRSxzQ0FBZ0MsYUFBYSxRQUFRLGVBQWUsQ0FBQyxHQUFLLEdBQUssR0FBSyxDQUFHLENBQUM7QUFDeEYsc0NBQWdDLHFCQUFxQjtBQUNyRCxzQ0FBZ0MscUJBQXFCO0FBQ3JELHNDQUFnQyxlQUFlLEtBQUtzQyxHQUFxQixDQUFFO0FBQzNFLHNDQUFnQyxtQkFBbUIsbUNBQW1DLElBQUk7QUFDMUYsaUJBQVcsZ0JBQWdCLENBQUMsK0JBQStCLENBQUM7QUFBQSxJQUM5RDtBQUVBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWVRZixHQUFzQixhQUFxQixjQUFzQjtBQUN2RSxVQUFNLGNBQWMsS0FBS3ZCLEVBQVM7QUFDbEMsVUFBTSwwQkFBMEIsS0FBS0EsRUFBUztBQUM5QyxRQUNFLEdBQUcsTUFBTSxXQUFXLE1BQ3BCLDJDQUFhLGdCQUNiLHdCQUF3Qiw4QkFBOEIsS0FBS0EsQ0FBUSxHQUNuRTtBQUNBLFlBQU0sdUJBQXVCLGlCQUFpQiwwQ0FBMEMsS0FBS0EsR0FBVTtBQUFBLFFBQ3JHLE9BQU8sY0FBYztBQUFBLFFBQ3JCLFFBQVE7QUFBQSxRQUNSLGFBQWE7QUFBQSxRQUNiLE9BQU87QUFBQSxRQUNQLGdCQUFnQixLQUFLWCxLQUFZLGNBQWMsaUJBQWlCLGNBQWM7QUFBQSxRQUM5RSxRQUFRLEtBQUtBLEtBQVksWUFBWSxNQUFNLFlBQVk7QUFBQSxRQUN2RCxNQUFNLEtBQUtBLEtBQVksY0FBYyxRQUFRLGNBQWM7QUFBQSxNQUM3RCxDQUFDO0FBQ0QsMkJBQXFCLG1CQUFtQiwyQ0FBMkMsSUFBSTtBQUN2RixZQUFNLDJCQUEyQixpQkFBaUIsa0JBQWtCLEtBQUtXLEdBQVU7QUFBQSxRQUNqRixPQUFPO0FBQUEsUUFDUCxRQUFRO0FBQUEsUUFDUixZQUFZO0FBQUEsUUFDWixnQkFBZ0IsQ0FBQyxLQUFLWCxLQUFZLGNBQWMsaUJBQWlCLGNBQWMsS0FBSztBQUFBLFFBQ3BGLG1CQUFtQjtBQUFBLE1BQ3JCLENBQUM7QUFFRCwrQkFBeUIsbUJBQW1CLCtDQUErQyxJQUFJO0FBRS9GLFlBQU0scUNBQXFDLGlCQUFpQixrQkFBa0IsS0FBS1csR0FBVTtBQUFBLFFBQzNGLE9BQU87QUFBQSxRQUNQLFFBQVE7QUFBQSxRQUNSLFlBQVk7QUFBQSxRQUNaLGdCQUFnQixDQUFDLEtBQUtYLEtBQVksY0FBYyxpQkFBaUIsY0FBYyxLQUFLO0FBQUEsUUFDcEYsbUJBQW1CO0FBQUEsTUFDckIsQ0FBQztBQUNELHlDQUFtQztBQUFBLFFBQ2pDO0FBQUEsUUFDQTtBQUFBLE1BQ0Y7QUFFQSxXQUFLc0IsS0FBeUI7QUFDOUIsV0FBS0MsS0FBNkI7QUFDbEMsV0FBS3lCLEtBQXVDO0FBQzVDLFdBQUt4QixLQUFvQjtBQUN6QixXQUFLQyxLQUF1QjtBQUM1QixXQUFLQyxLQUFtQztBQUFBLElBQzFDLE9BQU87QUFDTCxjQUFRLElBQUksZ0JBQWdCLFdBQVcsbUJBQW1CLFlBQVksRUFBRTtBQUV4RSxVQUFJO0FBQ0osVUFBSSxDQUFDLEtBQUtjLEdBQXFCLEdBQUc7QUFDaEMsMEJBQWtCLGlCQUFpQixzQkFBc0IsS0FBSzdCLEdBQVU7QUFBQSxVQUN0RSxPQUFPO0FBQUEsVUFDUCxRQUFRO0FBQUEsVUFDUixnQkFBZ0I7QUFBQSxVQUNoQixjQUFjLENBQUMsS0FBS1gsS0FBWSxjQUFjLGlCQUFpQixjQUFjLEtBQUs7QUFBQSxVQUNsRixpQkFBaUI7QUFBQSxVQUNqQixtQkFBbUIsY0FBYztBQUFBLFFBQ25DLENBQUM7QUFDRCx3QkFBZ0IsbUJBQW1CLHNDQUFzQyxJQUFJO0FBQUEsTUFDL0U7QUFHQSxZQUFNLHFCQUFxQixpQkFBaUIsa0JBQWtCLEtBQUtXLEdBQVU7QUFBQSxRQUMzRSxPQUFPO0FBQUEsUUFDUCxRQUFRO0FBQUEsUUFDUixZQUFZO0FBQUEsUUFDWixnQkFBZ0IsQ0FBQyxLQUFLWCxLQUFZLGNBQWMsaUJBQWlCLGNBQWMsS0FBSztBQUFBLFFBQ3BGLG1CQUFtQjtBQUFBLFFBQ25CLG9CQUFvQixjQUFjO0FBQUEsTUFDcEMsQ0FBQztBQUNELHlCQUFtQixtQkFBbUIseUNBQXlDLElBQUk7QUFHbkYsWUFBTSxpQ0FBaUMsaUJBQWlCLGtCQUFrQixLQUFLVyxHQUFVO0FBQUEsUUFDdkYsT0FBTztBQUFBLFFBQ1AsUUFBUTtBQUFBLFFBQ1IsWUFBWTtBQUFBLFFBQ1osZ0JBQWdCLENBQUMsS0FBS1gsS0FBWSxjQUFjLGlCQUFpQixjQUFjLEtBQUs7QUFBQSxRQUNwRixtQkFBbUI7QUFBQSxNQUNyQixDQUFDO0FBQ0QscUNBQStCLG1CQUFtQixxREFBcUQsSUFBSTtBQUczRyxXQUFLc0IsS0FBeUI7QUFDOUIsV0FBS0MsS0FBNkI7QUFDbEMsV0FBS3lCLEtBQXVDO0FBQzVDLFdBQUt4QixLQUFvQjtBQUN6QixXQUFLQyxLQUF1QjtBQUM1QixXQUFLQyxLQUFtQztBQUFBLElBQzFDO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVVRUyxHQUFpQyxxQkFBa0M7QUFDekUsVUFBTSxhQUFhLElBQUksV0FBVztBQUNsQyxlQUFXLG1CQUFtQixtQkFBbUIsSUFBSTtBQUNyRCxVQUFNLGFBQWEsSUFBSSxXQUFXLEtBQUt4QixDQUFRO0FBQy9DLGVBQVcsZ0JBQWdCLENBQUMsVUFBVSxDQUFDO0FBQ3ZDLGVBQVcsbUJBQW1CLG1CQUFtQixJQUFJO0FBRXJELGVBQVcscUJBQXFCO0FBR2hDLGVBQVcsc0JBQXNCLFdBQWtDO0FBQ2pFLFlBQU0sc0JBQXNCLG9CQUFvQixvQ0FBb0MsQ0FBQztBQUNyRiwwQkFBb0IsZ0JBQWdCO0FBQUEsSUFDdEMsQ0FBQztBQUVELFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVVEwQixHQUF5QyxzQkFBbUM7QUFDbEYsVUFBTSxhQUFhLElBQUksV0FBVztBQUNsQyxlQUFXLG1CQUFtQiwyQkFBMkIsSUFBSTtBQUM3RCxVQUFNLGFBQWEsSUFBSSxXQUFXLEtBQUsxQixDQUFRO0FBQy9DLGVBQVcsZ0JBQWdCLENBQUMsVUFBVSxDQUFDO0FBQ3ZDLGVBQVcsbUJBQW1CLDJCQUEyQixJQUFJO0FBRTdELGVBQVcscUJBQXFCO0FBR2hDLGVBQVcsc0JBQXNCLE1BQU07QUFDckMsVUFBSSxLQUFLcUMsTUFBd0MsUUFBUSxDQUFDLFNBQVMsU0FBUyxHQUFHO0FBQzdFLGNBQU0sVUFBVSxLQUFLQSxHQUFxQyxpQkFBaUIsQ0FBQztBQUM1RSxRQUFDLHFCQUFxQixpQkFBaUIsQ0FBQyxFQUFpQztBQUFBLFVBQ3ZFO0FBQUEsUUFDRjtBQUNBLGdCQUFRLGdCQUFnQjtBQUFBLE1BQzFCO0FBQUEsSUFDRixDQUFDO0FBRUQsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVUVYsR0FBK0Isc0JBQW1DO0FBQ3hFLFVBQU0sYUFBYSxJQUFJLFdBQVc7QUFDbEMsZUFBVyxtQkFBbUIsaUJBQWlCLElBQUk7QUFDbkQsVUFBTSxhQUFhLElBQUksV0FBVyxLQUFLM0IsQ0FBUTtBQUMvQyxlQUFXLGdCQUFnQixDQUFDLFVBQVUsQ0FBQztBQUN2QyxlQUFXLG1CQUFtQixpQkFBaUIsSUFBSTtBQUVuRCxlQUFXLHFCQUFxQjtBQUdoQyxlQUFXLHNCQUFzQixNQUFNO0FBQ3JDLFVBQUksS0FBS1ksTUFBOEIsTUFBTTtBQUMzQyxjQUFNLFVBQVUsS0FBS0EsR0FBMkIsaUJBQWlCLENBQUM7QUFDbEUsUUFBQyxxQkFBcUIsaUJBQWlCLENBQUMsRUFBaUM7QUFBQSxVQUN2RTtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRixDQUFDO0FBRUQsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBZVFrQixHQUE2QixzQ0FBMkQ7QUFDOUYsVUFBTSw4QkFBOEIsSUFBSSxXQUFXO0FBQ25ELFVBQU0sc0JBQXNCLDBCQUEwQixLQUFLOUIsQ0FBUTtBQUNuRSxTQUFLNkMsS0FBd0I7QUFDN0IsU0FBSyxtQkFBbUIsS0FBS2hELEVBQWlCO0FBRzlDLFVBQU0sd0JBQXdCLGlCQUFpQjtBQUFBLE1BQzdDLEtBQUtHO0FBQUEsTUFDTDtBQUFBLE1BQ0E7QUFBQSxJQUNGO0FBQ0EsMEJBQXNCLG1CQUFtQix5QkFBeUIsSUFBSTtBQUN0RSwwQkFBc0IscUJBQXFCO0FBQzNDLDBCQUFzQixxQkFBcUI7QUFDM0MsMEJBQXNCLGNBQWM7QUFDcEMsMEJBQXNCLGFBQWEsUUFBUSxlQUFlLENBQUMsR0FBSyxHQUFLLEdBQUssQ0FBRyxDQUFDO0FBQzlFLDBCQUFzQixnQkFBZ0I7QUFDdEMsMEJBQXNCLGdCQUFnQjtBQUd0QyxVQUFNLDBCQUEwQixpQkFBaUI7QUFBQSxNQUMvQyxLQUFLQTtBQUFBLE1BQ0w7QUFBQSxNQUNBO0FBQUEsSUFDRjtBQUNBLDRCQUF3QixtQkFBbUIsMkJBQTJCLElBQUk7QUFDMUUsNEJBQXdCLHFCQUFxQjtBQUM3Qyw0QkFBd0IscUJBQXFCO0FBQzdDLDRCQUF3QixjQUFjO0FBQ3RDLDRCQUF3QixhQUFhLFFBQVEsZUFBZSxDQUFDLEdBQUssR0FBSyxHQUFLLENBQUcsQ0FBQztBQUNoRiw0QkFBd0IsZ0JBQWdCO0FBQ3hDLDRCQUF3QixnQkFBZ0I7QUFFeEMsZ0NBQTRCLGdCQUFnQixDQUFDLHVCQUF1Qix1QkFBdUIsQ0FBQztBQUU1RixXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVVROEMsR0FBOEIsZUFBdUI7QUFDM0QsV0FBTyxpQkFBaUIsa0JBQWtCLEtBQUs5QyxHQUFVO0FBQUEsTUFDdkQsT0FBTztBQUFBLE1BQ1AsUUFBUTtBQUFBLE1BQ1IsWUFBWTtBQUFBLE1BQ1osZ0JBQWdCLENBQUMsY0FBYyxLQUFLO0FBQUEsTUFDcEMsbUJBQW1CO0FBQUEsTUFDbkIsb0JBQW9CLGNBQWM7QUFBQSxJQUNwQyxDQUFDO0FBQUEsRUFDSDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUVE0QyxHQUFvQixhQUEyQjtBQUNyRCxlQUFXLGNBQWMsYUFBYTtBQUNwQyxpQkFBVyxjQUFjLFdBQVcsY0FBYztBQUNoRCxZQUFJLFdBQVcsZUFBZSxNQUFNO0FBQ2xDLHFCQUFXLGNBQWMsS0FBSzNDO0FBQUEsUUFDaEM7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxpQkFBOEI7QUFDNUIsV0FBTyxLQUFLQTtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUErQk8sbUJBQW1CLE1BQTJCO0FBQ25ELFVBQU0sc0JBQXNCLEtBQUs0QztBQUNqQyxRQUFJLHVCQUF1QixNQUFNO0FBQy9CO0FBQUEsSUFDRjtBQUNBLFNBQUtoRCxLQUFvQjtBQUV6Qix3QkFBb0IsbUJBQW1CLDRCQUE0QjtBQUNuRSx3QkFBb0IsbUJBQW1CLGlCQUFpQjtBQUN4RCx3QkFBb0IsbUJBQW1CLG1CQUFtQjtBQUMxRCx3QkFBb0IsbUJBQW1CLHVCQUF1QjtBQUM5RCx3QkFBb0IsbUJBQW1CLGtCQUFrQjtBQUN6RCx3QkFBb0IsbUJBQW1CLGlDQUFpQztBQUV4RSxRQUFJLFNBQVMsZ0JBQWdCLG1CQUFtQjtBQUM5QywwQkFBb0IsZ0JBQWdCLDRCQUE0QjtBQUFBLElBQ2xFLFdBQVcsU0FBUyxnQkFBZ0IsVUFBVTtBQUM1QywwQkFBb0IsZ0JBQWdCLGlCQUFpQjtBQUFBLElBQ3ZELFdBQVcsU0FBUyxnQkFBZ0IsWUFBWTtBQUM5QywwQkFBb0IsZ0JBQWdCLG1CQUFtQjtBQUFBLElBQ3pELFdBQVcsU0FBUyxnQkFBZ0IsZ0JBQWdCO0FBQ2xELDBCQUFvQixnQkFBZ0IsdUJBQXVCO0FBQUEsSUFDN0QsV0FBVyxTQUFTLGdCQUFnQixXQUFXO0FBQzdDLDBCQUFvQixnQkFBZ0Isa0JBQWtCO0FBQUEsSUFDeEQsV0FBVyxTQUFTLGdCQUFnQiwwQkFBMEI7QUFDNUQsMEJBQW9CLGdCQUFnQixpQ0FBaUM7QUFBQSxJQUN2RTtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVUW9DLEtBQTBDO0FBQ2hELFVBQU0sYUFBYSxJQUFJLFdBQVc7QUFDbEMsZUFBVyxtQkFBbUIsY0FBYyxJQUFJO0FBRWhELFVBQU0sYUFBYSxJQUFJLFdBQVcsS0FBS2pDLENBQVE7QUFDL0MsZUFBVyxtQkFBbUIsY0FBYyxJQUFJO0FBQ2hELGVBQVcscUJBQXFCO0FBQ2hDLGVBQVcscUJBQXFCO0FBQ2hDLGVBQVcsY0FBYztBQUN6QixlQUFXLGlCQUFpQjtBQUU1QixlQUFXLGdCQUFnQjtBQUMzQixTQUFLSyxHQUFzQyxVQUFVO0FBRXJELFNBQUtpQixLQUF5QjtBQUM5QixlQUFXLGdCQUFnQixDQUFDLFVBQVUsQ0FBQztBQUN2QyxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNUWpCLEdBQXNDLFlBQXdCO0FBejlDeEU7QUEwOUNJLFVBQU0sa0JBQWtCLEtBQUtpQyxHQUFxQjtBQUNsRCxlQUFXLGVBQWUsZUFBZTtBQUN6QyxRQUFJLG1CQUFtQixRQUFRLEtBQUt6QixNQUFxQixNQUFNO0FBQzdELGlCQUFXLHNCQUFzQixLQUFLQyxFQUFxQjtBQUkzRCxpQkFBVyx3QkFBdUIsVUFBS0MsT0FBTCxZQUF5QyxNQUFTO0FBQUEsSUFDdEYsT0FBTztBQUNMLGlCQUFXLHNCQUFzQixNQUFTO0FBRTFDLGlCQUFXLHVCQUF1QixtQkFBbUIsT0FBTyxLQUFLQSxLQUFtQyxNQUFTO0FBQUEsSUFDL0c7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUF1Qk8sZ0NBQWdDLFdBQWlDLFVBQW9CO0FBQzFGLFNBQUtaLEdBQWMscUJBQXFCLFdBQVcsUUFBUTtBQUFBLEVBQzdEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1PLGdDQUFnQyxXQUF1RDtBQUM1RixXQUFPLEtBQUtBLEdBQWMscUJBQXFCLFNBQVM7QUFBQSxFQUMxRDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNTyxtQ0FBbUMsV0FBaUM7QUFDekUsU0FBS0EsR0FBYyx3QkFBd0IsU0FBUztBQUFBLEVBQ3REO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNPLHVCQUF1QixVQUFvQjtBQUNoRCxTQUFLQSxHQUFjLGtCQUFrQixRQUFRO0FBQUEsRUFDL0M7QUFBQSxFQUVPLHlCQUErQztBQUNwRCxXQUFPLEtBQUtBLEdBQWMsa0JBQWtCO0FBQUEsRUFDOUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhTyxtQ0FBbUM7QUFDeEMsU0FBS0EsR0FBYyx1QkFBdUI7QUFBQSxFQUM1QztBQUFBO0FBQUEsRUFHTywrQkFBcUQ7QUFDMUQsV0FBTyxLQUFLQSxHQUFjLGtCQUFrQjtBQUFBLEVBQzlDO0FBQUE7QUFBQSxFQUdPLHNDQUFzQyxXQUF1RDtBQUNsRyxXQUFPLEtBQUtBLEdBQWMsMkJBQTJCLFNBQVM7QUFBQSxFQUNoRTtBQUFBO0FBQUEsRUFHUXNDLEtBQTZDO0FBQ25ELFdBQU8sS0FBS3RDLEdBQWMsZ0JBQWdCO0FBQUEsRUFDNUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFzQlFNLEtBQWlDO0FBQ3ZDLFVBQU0sUUFBUSxLQUFLRDtBQUNuQixRQUFJLFNBQVMsTUFBTTtBQUNqQixjQUFRLElBQUksbUJBQW1CO0FBQy9CO0FBQUEsSUFDRjtBQUNBLFVBQU0saUJBQWlCO0FBRXZCLFVBQU0sY0FBYyxLQUFLdUIsRUFBb0I7QUFLN0MsUUFBSSxLQUFLRyxNQUF3QixRQUFRLEtBQUtiLE1BQTBCLE1BQU07QUFDNUUsV0FBS0MsR0FBd0IsZ0JBQWdCLEtBQUtoQztBQUNsRCxZQUFNLGNBQWMsS0FBSytCLEVBQXNCO0FBQUEsSUFDakQ7QUFJQSxVQUFNLHdCQUF3QixLQUFLbEIsR0FBYyxnQkFBZ0I7QUFFakUsUUFBSSxDQUFDLEtBQUtiLElBQVk7QUFHcEIsaUJBQVcsT0FBTyxLQUFLUSxJQUFxQjtBQUMxQyxjQUFNLGNBQWMsR0FBRztBQUFBLE1BQ3pCO0FBQUEsSUFDRjtBQUVBLFVBQU0sOEJBQThCLEtBQUtLLEdBQWMsc0JBQXNCO0FBQzdFLFFBQUksQ0FBQyw2QkFBNkI7QUFJaEMsWUFBTSxjQUFjLHFCQUFxQjtBQUFBLElBQzNDO0FBR0EsZUFBVyxPQUFPLEtBQUtULElBQWU7QUFDcEMsVUFBSSxLQUFLSixJQUFZO0FBRW5CLFlBQUksYUFBYSxRQUFRLGdCQUFjO0FBQ3JDLHFCQUFXLGdCQUFnQjtBQUFBLFFBQzdCLENBQUM7QUFBQSxNQUNILE9BQU87QUFDTCxZQUFJLGFBQWEsUUFBUSxnQkFBYztBQUNyQyxxQkFBVyxnQkFBZ0I7QUFBQSxRQUM3QixDQUFDO0FBQUEsTUFDSDtBQUNBLFlBQU0sY0FBYyxHQUFHO0FBQUEsSUFDekI7QUFHQSxRQUFJLENBQUMsS0FBS0EsTUFBYyxLQUFLMkIsTUFBK0IsUUFBUSxDQUFDLFNBQVMsU0FBUyxHQUFHO0FBQ3hGLFlBQU0sY0FBYyxLQUFLQSxFQUEyQjtBQUFBLElBQ3REO0FBR0EsUUFBSSxDQUFDLEtBQUszQixNQUFjLEtBQUttQyxNQUF1QyxNQUFNO0FBQ3hFLFlBQU0sY0FBYyxLQUFLQSxFQUFtQztBQUFBLElBQzlEO0FBTUEsUUFBSSw2QkFBNkI7QUFDL0IsWUFBTSxjQUFjLHFCQUFxQjtBQUFBLElBQzNDO0FBR0EsZUFBVyxPQUFPLEtBQUs3QixJQUE4QjtBQUNuRCxVQUFJLEtBQUtOLElBQVk7QUFFbkIsWUFBSSxhQUFhLFFBQVEsZ0JBQWM7QUFDckMscUJBQVcsZ0JBQWdCO0FBQUEsUUFDN0IsQ0FBQztBQUFBLE1BQ0gsT0FBTztBQUNMLFlBQUksYUFBYSxRQUFRLGdCQUFjO0FBQ3JDLHFCQUFXLGdCQUFnQjtBQUFBLFFBQzdCLENBQUM7QUFBQSxNQUNIO0FBQ0EsWUFBTSxjQUFjLEdBQUc7QUFBQSxJQUN6QjtBQUtBLFFBQUksS0FBS0ssR0FBa0IsYUFBYSxTQUFTLEdBQUc7QUFDbEQsVUFBSSxDQUFDLEtBQUtMLElBQVk7QUFJcEIsY0FBTSxrQkFBa0IsS0FBS2dELEdBQXFCO0FBQ2xELFlBQUksbUJBQW1CLE1BQU07QUFDM0IscUJBQVcsTUFBTSxLQUFLM0MsR0FBa0IsY0FBYztBQUNwRCxlQUFHLGVBQWUsZUFBZTtBQUNqQyxnQkFBSSxLQUFLa0IsTUFBcUIsTUFBTTtBQUNsQyxpQkFBRyxzQkFBc0IsS0FBS0MsRUFBcUI7QUFBQSxZQUNyRDtBQUFBLFVBQ0Y7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUNBLFlBQU0sY0FBYyxLQUFLbkIsRUFBaUI7QUFBQSxJQUM1QztBQUVBLFVBQU0sV0FBVyxLQUFLRCxHQUFjO0FBQUEsTUFBUSxnQkFDMUMsV0FBVyxhQUFhLFFBQVEsZ0JBQWMsV0FBVyxRQUFRO0FBQUEsSUFDbkU7QUFDQSxTQUFLSyxLQUFzQjtBQUczQixRQUFJLEtBQUtpQixNQUFnQixNQUFNO0FBQzdCLFdBQUtBLEdBQWEsWUFBWSxRQUFRO0FBQ3RDLFlBQU0sY0FBYyxLQUFLQSxHQUFhLFVBQVU7QUFBQSxJQUNsRDtBQUdBLFFBQUksQ0FBQyxLQUFLMUIsTUFBYyxLQUFLNEIsTUFBNkIsTUFBTTtBQUM5RCxZQUFNLGNBQWMsS0FBS0EsRUFBeUI7QUFBQSxJQUNwRDtBQUdBLFFBQUksQ0FBQyxLQUFLNUIsTUFBYyxLQUFLRCxNQUFhLEtBQUs4QixNQUFxQixNQUFNO0FBQ3hFLFlBQU0sY0FBYyxLQUFLQSxFQUFpQjtBQUFBLElBQzVDO0FBR0EsUUFBSSxDQUFDLEtBQUs3QixNQUFjLEtBQUs4QixNQUEyQixNQUFNO0FBQzVELFlBQU0sY0FBYyxLQUFLQSxFQUF1QjtBQUFBLElBQ2xEO0FBQUEsRUFDRjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX3dpZHRoIiwgIl9faGVpZ2h0IiwgIl9faXNTaGFkb3ciLCAiX19pc0Jsb29tIiwgIl9faXNTaW1wbGUiLCAiX19pc1RlbXBvcmFsQUEiLCAiX19zaGFkb3dNYXBTaXplIiwgIl9fbGFzdE11bHRpVmlld01vZGUiLCAiX19leHByZXNzaW9ucyIsICJfX2dpem1vRXhwcmVzc2lvbiIsICJfX3RyYW5zcGFyZW50T25seUV4cHJlc3Npb25zIiwgIl9fdG9uZU1hcHBpbmdUeXBlIiwgIl9fc2hhZG93RXhwcmVzc2lvbnMiLCAiX19lbnRpdGllc0ZvclNoYWRvdyIsICJfX2VuZ2luZSIsICJfX2Vudmlyb25tZW50IiwgIl9fYmxvb21IZWxwZXIiLCAiX19yYXltYXJjaGluZyIsICJfX3NoYWRvd1N5c3RlbSIsICJfX2NvbmZpZ3VyZU1haW5GcmFtZUJ1ZmZlclBhc3NUYXJnZXRzIiwgIl9fZ2V0TWFpbkZyYW1lQnVmZmVyQmFja0J1ZmZlciIsICJfX3NhbXBsZXJGb3JCYWNrQnVmZmVyIiwgIl9fZnJhbWUiLCAiX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nIiwgIl9fZGVzdHJveVJlc291cmNlcyIsICJfX2ZyYW1lQnVmZmVyTXVsdGlWaWV3IiwgIl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0IiwgIl9fZnJhbWVCdWZmZXJNc2FhIiwgIl9fZnJhbWVCdWZmZXJSZXNvbHZlIiwgIl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlIiwgIl9fdGVtcG9yYWxBQSIsICJfX2dlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24iLCAiX19tdWx0aVZpZXdCbGl0RXhwcmVzc2lvbiIsICJfX2Jsb29tRXhwcmVzc2lvbiIsICJfX3RvbmVNYXBwaW5nRXhwcmVzc2lvbiIsICJfX2JhY2tncm91bmRFeHByZXNzaW9uIiwgIl9fYmFja2dyb3VuZFJlbmRlclBhc3MiLCAiX19jcmVhdGVSZW5kZXJUYXJnZXRzIiwgIl9fc2V0dXBHZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uIiwgIl9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uIiwgIl9fc2V0dXBNdWx0aVZpZXdCbGl0QmFja0J1ZmZlckV4cHJlc3Npb24iLCAiX19zZXR1cE11bHRpVmlld0JsaXRFeHByZXNzaW9uIiwgIl9fZ2V0TWFpbkZyYW1lQnVmZmVyUmVzb2x2ZSIsICJfX2lzVGVtcG9yYWxBQUFjdGl2ZSIsICJfX3NldHVwVG9uZU1hcHBpbmdFeHByZXNzaW9uIiwgIl9faW5pdGlhbEV4cHJlc3Npb24iLCAiX19zZXR1cEluaXRpYWxFeHByZXNzaW9uIiwgIl9fc2V0dXBCYWNrZ3JvdW5kRXhwcmVzc2lvbiIsICJfX2JhY2tncm91bmRNYXRlcmlhbCIsICJfX2lzTXVsdGlWaWV3TW9kZSIsICJfX3VwZGF0ZVJlbmRlclRhcmdldHNGb3JNdWx0aVZpZXdNb2RlQ2hhbmdlIiwgIl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0QmFja0J1ZmZlciIsICJfX2dldE1haW5GcmFtZUJ1ZmZlciIsICJfX3NldEV4cHJlc3Npb25zSW5uZXIiLCAiX19zZXRUcmFuc3BhcmVudEV4cHJlc3Npb25zRm9yVHJhbnNtaXNzaW9uIiwgIl9fZ2V0QWRkaXRpb25hbFNoYWRvd01hdGVyaWFscyIsICJfX2RyYXdGdW5jIiwgIl9fcHJlcGFyZVRlbXBvcmFsQUFGcmFtZSIsICJfX2Fzc2lnbkVudmlyb25tZW50IiwgIl9fdG9uZU1hcHBpbmdNYXRlcmlhbCIsICJfX3NldHVwRGVwdGhNb21lbnRGcmFtZWJ1ZmZlciJdCn0K
