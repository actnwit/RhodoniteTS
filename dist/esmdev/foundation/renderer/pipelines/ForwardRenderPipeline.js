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
import { RaymarchingRenderer } from "./RaymarchingRenderer.js";
var ForwardRenderPipeline = class extends RnObject {
  constructor(engine) {
    super();
    this.mm = 0;
    this.Dy = 0;
    this.fA = false;
    this.Ez = false;
    this.Bz = false;
    this._z = false;
    this.gA = 1024;
    /**
     * The WebXR multiview mode the render targets were built for (`Config.multiViewForWebVR`).
     * The targets and the compiled shaders depend on it, so a change during a session rebuilds
     * them (see `__updateRenderTargetsForMultiViewModeChange`).
     */
    this.aA = false;
    /** main expressions */
    this.ui = [];
    this.Sz = new Expression();
    this.Lz = [];
    this.jA = 0;
    this.kA = 1;
    this.lA = 1;
    this.mA = ToneMappingType.GT_ToneMap;
    this.dA = [];
    this.nA = [];
    this.c = engine;
    this.cA = new Bloom(engine);
    this.zz = new RaymarchingRenderer(engine, {
      getRenderTargetSize: () => ({ width: this.mm, height: this.Dy }),
      getShadowSystem: () => this.Mz,
      configurePassTargets: (renderPass) => this.oA(renderPass),
      getIblEnvironment: () => ({
        diffuse: this.Wz,
        specular: this.Xz,
        sheen: this.Yz,
        rotation: this.jA,
        diffuseContribution: this.kA,
        specularContribution: this.lA
      }),
      getBackBuffer: () => {
        var _a;
        if (this.Bz) {
          return void 0;
        }
        const texture = (_a = this.eA()) == null ? void 0 : _a.getColorAttachedRenderTargetTexture(0);
        const sampler = this.Zz;
        return texture != null && sampler != null ? { texture, sampler } : void 0;
      },
      requestExpressionRebuild: () => {
        if (this.Fz != null) {
          this.Jz();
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
  wA() {
    if (this.Cz != null) {
      this.Cz.destroy3DAPIResources();
      this.Cz = void 0;
    }
    if (this.Iz != null) {
      this.Iz.destroy3DAPIResources();
      this.Iz = void 0;
    }
    if (this.Hz != null) {
      this.Hz.destroy3DAPIResources();
      this.Hz = void 0;
    }
    if (this.Gz != null) {
      this.Gz.destroy3DAPIResources();
      this.Gz = void 0;
    }
    if (this.Dz != null) {
      this.Dz.destroy3DAPIResources();
      this.Dz = void 0;
    }
    this.cA.destroy3DAPIResources();
    if (this.Az != null) {
      this.Az.destroy3DAPIResources();
      this.Az = void 0;
    }
    this.Fz = void 0;
    this.Tz = void 0;
    this.Uz = void 0;
    this.Vz = void 0;
    this.Pz = void 0;
    this.Rz = void 0;
    this.Oz = void 0;
    this.zz.resetResources();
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
    this.mm = canvasWidth;
    this.Dy = canvasHeight;
    this.Ez = isBloom;
    this.fA = isShadow;
    this.Bz = isSimple;
    this._z = isTemporalAA;
    this.gA = shadowMapSize;
    if (this.Fz != null) {
      return new Err({
        message: "Already setup",
        error: void 0
      });
    }
    const frame = new Frame();
    this.Fz = frame;
    if (!this.Bz) {
      const samplerForBackBuffer = new Sampler(this.c, {
        wrapS: TextureParameter.Repeat,
        wrapT: TextureParameter.Repeat,
        minFilter: TextureParameter.LinearMipmapLinear,
        magFilter: TextureParameter.Linear
      });
      samplerForBackBuffer.create();
      this.Zz = samplerForBackBuffer;
      this.xA(canvasWidth, canvasHeight);
      if (isShadow) {
        this.Mz = new ShadowSystem(this.c, shadowMapSize);
      }
      if (this.Dz != null && !MiscUtil.isMobile()) {
        this.Tz = this.yA(this.Dz);
      }
      if (this.Cz != null) {
        this.bA = this.zA(
          this.Cz
        );
        this.Uz = this.AA(this.Cz);
      }
      const mainFrameBufferResolve = this.BA();
      let toneMappingTargetRenderTargetTexture = mainFrameBufferResolve.getColorAttachedRenderTargetTexture(0);
      if (this.pA()) {
        this.Az = new TemporalAASystem(
          this.c,
          canvasWidth,
          canvasHeight,
          mainFrameBufferResolve.getColorAttachedRenderTargetTexture(0)
        );
        toneMappingTargetRenderTargetTexture = this.Az.outputTexture;
      }
      if (isBloom) {
        const textureToBloom = toneMappingTargetRenderTargetTexture;
        const { bloomExpression, bloomedRenderTarget } = this.cA.createBloomExpression({
          textureToBloom,
          parameters: {}
        });
        this.Vz = bloomExpression;
        toneMappingTargetRenderTargetTexture = bloomedRenderTarget;
      }
      const toneMappingExpression = this.CA(toneMappingTargetRenderTargetTexture);
      this.Pz = toneMappingExpression;
    }
    this.$z = this.DA();
    if (this.ui.length > 0) {
      this.setExpressions(this.ui);
    }
    this.zz.setupLegacyPass();
    this.Rz = this.EA();
    if (this.Kz != null) {
      this.Oz.setBufferLessFullScreenRendering(this.Kz);
    }
    this.Jz();
    this.aA = this.qA();
    return new Ok();
  }
  /**
   * Whether WebXR is rendering with multiview (one multiview draw writes both eye layers).
   */
  qA() {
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
  rA() {
    const isMultiViewMode = this.qA();
    if (this.aA === isMultiViewMode) {
      return;
    }
    this.aA = isMultiViewMode;
    this.c.materialRepository._makeShaderInvalidateToAllMaterials();
    this.resize(this.mm, this.Dy);
  }
  /**
   * Gets the main frame buffer used for back buffer operations.
   *
   * @returns The frame buffer for back buffer operations, or undefined if not available
   *
   * @internal
   */
  eA() {
    if (this.Cz != null) {
      return this.Nz;
    }
    return this.Dz;
  }
  /**
   * Gets the main frame buffer used for resolve operations.
   *
   * @returns The frame buffer for resolve operations, or undefined if not available
   *
   * @internal
   */
  BA() {
    if (this.Cz != null) {
      return this.Iz;
    }
    return this.Gz;
  }
  /**
   * Gets the main frame buffer used for rendering operations.
   *
   * @returns The main frame buffer, or undefined if not available
   *
   * @internal
   */
  Qz() {
    var _a;
    if (this.Cz != null) {
      return this.Cz;
    }
    return (_a = this.Hz) != null ? _a : this.Gz;
  }
  /**
   * Whether temporal anti-aliasing is used: requested in setup, not in the simple mode, and not in WebXR mode
   * (the eye cameras are not jittered, and stereo rendering keeps MSAA).
   */
  pA() {
    var _a;
    if (!this._z || this.Bz) {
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
    this.FA(expressions, {
      isTransmission: options.isTransmission
    });
    if (options.isTransmission) {
      this.GA(expressionsTranslucent);
    }
    if (this.Mz != null) {
      const entities = this.ui.flatMap(
        (expression) => expression.renderPasses.flatMap((renderPass) => renderPass.entities)
      );
      this.dA = this.Mz.getExpressions(
        entities,
        this.sA(),
        this.zz.getShadowPassProvider()
      );
    }
    this.Jz();
  }
  setGizmoExpression(expression) {
    this.Sz = expression;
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
    if (this.Fz == null) {
      return new Err({
        message: "not initialized.",
        error: void 0
      });
    }
    this.iA = func;
    this.Jz();
    this.c.startRenderLoop(() => {
      this.rA();
      const shadowSystem = this.Mz;
      if (shadowSystem != null) {
        const entities = this.nA;
        const additionalMaterials = this.sA();
        if (shadowSystem.isLightChanged()) {
          this.dA = shadowSystem.getExpressions(
            entities,
            additionalMaterials,
            this.zz.getShadowPassProvider()
          );
          this.Jz();
        }
        shadowSystem.setDepthBiasPV(entities, additionalMaterials);
      }
      this.zz.syncShadowMaterialParameters();
      this.tA();
      func(this.Fz);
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
    this.rA();
    this.tA();
    this.iA(this.Fz);
  }
  /**
   * Whether temporal anti-aliasing is enabled (requested in setup and supported by the current render targets).
   */
  get isTemporalAA() {
    return this.Az != null;
  }
  /**
   * Discards the accumulated history of temporal anti-aliasing, so that the next frame does not blend with the
   * previous frames. Call it when the view changes discontinuously (e.g. a camera cut).
   */
  resetTemporalAAHistory() {
    var _a;
    (_a = this.Az) == null ? void 0 : _a.resetHistory();
  }
  /**
   * The weight of the current frame in the temporal anti-aliasing blend for pixels that move by a pixel per frame
   * or more (0-1, default 0.1). Larger values react faster to changes and smooth less.
   */
  set temporalAACurrentFrameWeight(weight) {
    if (this.Az != null) {
      this.Az.currentFrameWeight = weight;
    }
  }
  get temporalAACurrentFrameWeight() {
    var _a, _b;
    return (_b = (_a = this.Az) == null ? void 0 : _a.currentFrameWeight) != null ? _b : 0.1;
  }
  /**
   * The weight of the current frame in the temporal anti-aliasing blend for pixels that do not move (0-1, default
   * 0.04). Smaller values average more frames of the jitter sequence, which steadies the edges of still images;
   * slower pixels interpolate between this weight and {@link ForwardRenderPipeline.temporalAACurrentFrameWeight}.
   */
  set temporalAAStaticFrameWeight(weight) {
    if (this.Az != null) {
      this.Az.staticFrameWeight = weight;
    }
  }
  get temporalAAStaticFrameWeight() {
    var _a, _b;
    return (_b = (_a = this.Az) == null ? void 0 : _a.staticFrameWeight) != null ? _b : 0.04;
  }
  /**
   * Sets the size of the variance clipping box of the temporal anti-aliasing history in standard deviations
   * (default 1). A large value effectively disables the clipping, which makes wrong motion vectors visible as
   * trails. For debugging.
   *
   * @internal
   */
  _setTemporalAAVarianceClipGamma(gamma) {
    if (this.Az != null) {
      this.Az.varianceClipGamma = gamma;
    }
  }
  /**
   * Jitters the camera and keeps the previous frame state for temporal anti-aliasing. Runs before Engine.process.
   */
  tA() {
    if (this.Az == null) {
      return;
    }
    const renderPasses = this.ui.flatMap((expression) => expression.renderPasses);
    this.Az.prepareFrame(_getTemporalAACamera(this.c, renderPasses));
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
    (_a = this.Mz) == null ? void 0 : _a.setNeedsRefresh();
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
    if (this.Fz == null) {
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
      let fallbackWidth = this.mm;
      let fallbackHeight = this.Dy;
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
    this.wA();
    this.setup(width, height, {
      isShadow: this.fA,
      isBloom: this.Ez,
      shadowMapSize: this.gA,
      isSimple: this.Bz,
      isTemporalAA: this._z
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
    this.Wz = diffuse;
    this.Xz = specular;
    this.Yz = sheen;
    this.uA();
    this.vA();
    this.zz.applyIbl();
    this.Jz();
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
    return this.$z;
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
    this.Kz = material;
    (_a = this.Oz) == null ? void 0 : _a.setBufferLessFullScreenRendering(material);
    if (this.Fz != null) {
      this.Jz();
    }
  }
  /**
   * Gets the material used to draw the screen-space background.
   *
   * @returns The background material, or undefined when no background is drawn
   */
  getBackgroundMaterial() {
    return this.Kz;
  }
  /**
   * Stops drawing the screen-space background.
   *
   * The material itself is not destroyed; the caller keeps ownership of it.
   */
  removeBackgroundMaterial() {
    this.Kz = void 0;
    if (this.Fz != null) {
      this.Jz();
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
    return this.Pz;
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
    this.kA = value;
    this.zz.applyIbl();
    for (const expression of this.ui) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.diffuseCubeMapContribution = value;
          }
        }
      }
    }
    for (const expression of this.Lz) {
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
    this.lA = value;
    this.zz.applyIbl();
    for (const expression of this.ui) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.specularCubeMapContribution = value;
          }
        }
      }
    }
    for (const expression of this.Lz) {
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
    this.jA = radian;
    this.zz.applyIbl();
    for (const expression of this.ui) {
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
  FA(expressions, options = {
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
        if (!this.Bz) {
          const mainFrameBuffer = this.Qz();
          if (mainFrameBuffer != null) {
            rp.setFramebuffer(mainFrameBuffer);
            if (this.Hz != null) {
              rp.setResolveFramebuffer(this.Gz);
              rp.setResolveFramebuffer2(this.Dz);
            } else if (this.Cz == null) {
              rp.setResolveFramebuffer(void 0);
              rp.setResolveFramebuffer2(this.Dz);
            }
          }
        }
      }
    }
    this.ui = expressions;
    this.uA();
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
  GA(expressions) {
    for (const expression of expressions) {
      expression.tryToSetUniqueName("modelTransparentForTransmission", true);
      for (const rp of expression.renderPasses) {
        rp.setToRenderOpaquePrimitives(false);
        rp.setToRenderTranslucentPrimitives(true);
        rp.setToRenderBlendWithZWritePrimitives(false);
        rp.setToRenderBlendWithoutZWritePrimitives(false);
        rp.toClearDepthBuffer = false;
        rp.toClearColorBuffer = false;
        if (!this.Bz) {
          rp.setFramebuffer(this.Qz());
          if (this.Hz != null) {
            rp.setResolveFramebuffer(this.Gz);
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
                    this.eA().getColorAttachedRenderTargetTexture(0),
                    this.Zz
                  );
                }
              }
            }
          }
        }
      }
    }
    this.Lz = expressions;
    this.vA();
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
    if (this.Bz) {
      return;
    }
    const backBufferTexture = (_a = this.eA()) == null ? void 0 : _a.getColorAttachedRenderTargetTexture(0);
    const sampler = this.Zz;
    if (backBufferTexture == null || sampler == null) {
      return;
    }
    for (const expression of this.Lz) {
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
  DA() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Initial", true);
    const initialRenderPass = new RenderPass(this.c);
    initialRenderPass.clearColor = Vector4.fromCopyArray4([0, 0, 0, 0]);
    initialRenderPass.toClearColorBuffer = true;
    initialRenderPass.toClearDepthBuffer = true;
    initialRenderPass.isOutputForVr = true;
    initialRenderPass.tryToSetUniqueName("InitialRenderPass", true);
    expression.addRenderPasses([initialRenderPass]);
    if (!this.Bz) {
      const initialRenderPassForFrameBuffer = new RenderPass(this.c);
      initialRenderPassForFrameBuffer.clearColor = Vector4.fromCopyArray4([0, 0, 0, 0]);
      initialRenderPassForFrameBuffer.toClearColorBuffer = true;
      initialRenderPassForFrameBuffer.toClearDepthBuffer = true;
      initialRenderPassForFrameBuffer.setFramebuffer(this.Qz());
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
  xA(canvasWidth, canvasHeight) {
    const webXRSystem = this.c._webXRSystemIfEnabled;
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    if (Is.exist(webXRSystem) && (webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && cgApiResourceRepository.isSupportMultiViewVRRendering(this.c)) {
      const framebufferMultiView = RenderableHelper.createFrameBufferTextureArrayForMultiView(this.c, {
        width: canvasWidth / 2,
        height: canvasHeight,
        arrayLength: 2,
        level: 0,
        internalFormat: this.Ez ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8,
        format: this.Ez ? PixelFormat.RGB : PixelFormat.RGBA,
        type: this.Ez ? ComponentType.Float : ComponentType.UnsignedByte
      });
      framebufferMultiView.tryToSetUniqueName("FramebufferTargetOfToneMappingMultiView", true);
      const framebufferMultiViewBlit = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.Ez ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      framebufferMultiViewBlit.tryToSetUniqueName("FramebufferTargetOfToneMappingMultiViewBlit", true);
      const framebufferMultiViewBlitBackBuffer = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.Ez ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      framebufferMultiViewBlitBackBuffer.tryToSetUniqueName(
        "FramebufferTargetOfToneMappingMultiViewBlitBackBuffer",
        true
      );
      this.Cz = framebufferMultiView;
      this.Iz = framebufferMultiViewBlit;
      this.Nz = framebufferMultiViewBlitBackBuffer;
      this.Hz = void 0;
      this.Gz = void 0;
      this.Dz = void 0;
    } else {
      console.log(`canvasWidth: ${canvasWidth}, canvasHeight: ${canvasHeight}`);
      let framebufferMsaa;
      if (!this.pA()) {
        framebufferMsaa = RenderableHelper.createFrameBufferMSAA(this.c, {
          width: canvasWidth,
          height: canvasHeight,
          colorBufferNum: 1,
          colorFormats: [this.Ez ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
          sampleCountMSAA: 4,
          depthBufferFormat: TextureFormat.Depth32F
        });
        framebufferMsaa.tryToSetUniqueName("FramebufferTargetOfToneMappingMsaa", true);
      }
      const framebufferResolve = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.Ez ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: true,
        depthTextureFormat: TextureFormat.Depth32F
      });
      framebufferResolve.tryToSetUniqueName("FramebufferTargetOfToneMappingResolve", true);
      const framebufferResolveForReference = RenderableHelper.createFrameBuffer(this.c, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.Ez ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      framebufferResolveForReference.tryToSetUniqueName("FramebufferTargetOfToneMappingResolveForReference", true);
      this.Cz = void 0;
      this.Iz = void 0;
      this.Nz = void 0;
      this.Hz = framebufferMsaa;
      this.Gz = framebufferResolve;
      this.Dz = framebufferResolveForReference;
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
  yA(resolveFramebuffer2) {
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
  zA(multiViewFrameBuffer) {
    const expression = new Expression();
    expression.tryToSetUniqueName("MultiViewBlitBackBuffer", true);
    const renderPass = new RenderPass(this.c);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("MultiViewBlitBackBuffer", true);
    renderPass.toClearDepthBuffer = false;
    renderPass.setPostRenderFunction(() => {
      if (this.Nz != null && !MiscUtil.isMobile()) {
        const texture = this.Nz.colorAttachments[0];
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
  AA(multiViewFrameBuffer) {
    const expression = new Expression();
    expression.tryToSetUniqueName("MultiViewBlit", true);
    const renderPass = new RenderPass(this.c);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("MultiViewBlit", true);
    renderPass.toClearDepthBuffer = false;
    renderPass.setPostRenderFunction(() => {
      if (this.Iz != null) {
        const texture = this.Iz.colorAttachments[0];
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
  CA(toneMappingTargetRenderTargetTexture) {
    const expressionToneMappingEffect = new Expression();
    const materialToneMapping = createToneMappingMaterial(this.c);
    this.hA = materialToneMapping;
    this.setToneMappingType(this.mA);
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
  HA(shadowMapSize) {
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
  uA() {
    for (const expression of this.ui) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.setIBLCubeMap(
              this.Wz,
              this.Xz,
              this.Yz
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
  vA() {
    for (const expression of this.Lz) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.setIBLCubeMap(
              this.Wz,
              this.Xz,
              this.Yz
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
    const toneMappingMaterial = this.hA;
    if (toneMappingMaterial == null) {
      return;
    }
    this.mA = type;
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
  EA() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Background", true);
    const renderPass = new RenderPass(this.c);
    renderPass.tryToSetUniqueName("Background", true);
    renderPass.toClearColorBuffer = false;
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = false;
    renderPass.depthWriteMask = false;
    renderPass.isVrRendering = true;
    this.oA(renderPass);
    this.Oz = renderPass;
    expression.addRenderPasses([renderPass]);
    return expression;
  }
  /**
   * Points a buffer-less full-screen pass at the pipeline's main render targets, including
   * the MSAA resolve targets the transmission pass and mipmap generation read.
   */
  oA(renderPass) {
    var _a;
    const mainFrameBuffer = this.Qz();
    renderPass.setFramebuffer(mainFrameBuffer);
    if (mainFrameBuffer != null && this.Hz != null) {
      renderPass.setResolveFramebuffer(this.Gz);
      renderPass.setResolveFramebuffer2((_a = this.Dz) != null ? _a : void 0);
    } else {
      renderPass.setResolveFramebuffer(void 0);
      renderPass.setResolveFramebuffer2(mainFrameBuffer != null ? this.Dz : void 0);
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
    this.zz.setComponentMaterial(component, material);
  }
  /**
   * Gets the raymarching material assigned to a component.
   * @param component - The component whose material is requested
   */
  getRaymarchingComponentMaterial(component) {
    return this.zz.getComponentMaterial(component);
  }
  /**
   * Removes the raymarching material of a component so it stops rendering.
   * @param component - The component whose material is removed
   */
  removeRaymarchingComponentMaterial(component) {
    this.zz.removeComponentMaterial(component);
  }
  /**
   * Legacy single-material API: renders all components with one merged material.
   *
   * Ignored while per-component materials are assigned ({@link setRaymarchingComponentMaterial}).
   *
   * @param material - The material built from `collectRrnJson`
   */
  setRaymarchingMaterial(material) {
    this.zz.setLegacyMaterial(material);
  }
  getRaymarchingMaterial() {
    return this.zz.getLegacyMaterial();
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
    this.zz.refreshShadowMaterials();
  }
  /** The regular (spot / directional) SDF shadow caster material (for tests/debugging). */
  getRaymarchingShadowMaterial() {
    return this.zz.getShadowMaterial();
  }
  /** The regular SDF shadow caster material of one component (for tests/debugging). */
  getRaymarchingComponentShadowMaterial(component) {
    return this.zz.getComponentShadowMaterial(component);
  }
  /** Materials outside mesh primitives that still receive shadows (the raymarching materials). */
  sA() {
    return this.zz.getAllMaterials();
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
  Jz() {
    const frame = this.Fz;
    if (frame == null) {
      console.log("Frame is not set.");
      return;
    }
    frame.clearExpressions();
    frame.addExpression(this.$z);
    if (this.Kz != null && this.Rz != null) {
      this.Oz.isOutputForVr = this.Bz;
      frame.addExpression(this.Rz);
    }
    const raymarchingExpression = this.zz.buildExpression();
    if (!this.Bz) {
      for (const exp of this.dA) {
        frame.addExpression(exp);
      }
    }
    const raymarchingUsesTransmission = this.zz.isTransmissionEnabled();
    if (!raymarchingUsesTransmission) {
      frame.addExpression(raymarchingExpression);
    }
    for (const exp of this.ui) {
      if (this.Bz) {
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
    if (!this.Bz && this.Tz != null && !MiscUtil.isMobile()) {
      frame.addExpression(this.Tz);
    }
    if (!this.Bz && this.bA != null) {
      frame.addExpression(this.bA);
    }
    if (raymarchingUsesTransmission) {
      frame.addExpression(raymarchingExpression);
    }
    for (const exp of this.Lz) {
      if (this.Bz) {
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
    if (this.Sz.renderPasses.length > 0) {
      if (!this.Bz) {
        const mainFrameBuffer = this.Qz();
        if (mainFrameBuffer != null) {
          for (const rp of this.Sz.renderPasses) {
            rp.setFramebuffer(mainFrameBuffer);
            if (this.Hz != null) {
              rp.setResolveFramebuffer(this.Gz);
            }
          }
        }
      }
      frame.addExpression(this.Sz);
    }
    const entities = this.ui.flatMap(
      (expression) => expression.renderPasses.flatMap((renderPass) => renderPass.entities)
    );
    this.nA = entities;
    if (this.Az != null) {
      this.Az.setEntities(entities);
      frame.addExpression(this.Az.expression);
    }
    if (!this.Bz && this.Uz != null) {
      frame.addExpression(this.Uz);
    }
    if (!this.Bz && this.Ez && this.Vz != null) {
      frame.addExpression(this.Vz);
    }
    if (!this.Bz && this.Pz != null) {
      frame.addExpression(this.Pz);
    }
  }
};
export {
  ForwardRenderPipeline
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvcGlwZWxpbmVzL0ZvcndhcmRSZW5kZXJQaXBlbGluZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBTaXplIH0gZnJvbSAnLi4vLi4vLi4vdHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBSYXltYXJjaGluZ0NvbXBvbmVudCB9IGZyb20gJy4uLy4uL2NvbXBvbmVudHMvUmF5bWFyY2hpbmcvUmF5bWFyY2hpbmdDb21wb25lbnQnO1xuaW1wb3J0IHsgUm5PYmplY3QgfSBmcm9tICcuLi8uLi9jb3JlL1JuT2JqZWN0JztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUsIFBpeGVsRm9ybWF0LCBUb25lTWFwcGluZ1R5cGUsIHR5cGUgVG9uZU1hcHBpbmdUeXBlRW51bSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zJztcbmltcG9ydCB7IFRleHR1cmVGb3JtYXQgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9UZXh0dXJlRm9ybWF0JztcbmltcG9ydCB7IFRleHR1cmVQYXJhbWV0ZXIgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9UZXh0dXJlUGFyYW1ldGVyJztcbmltcG9ydCB7IEJsb29tIH0gZnJvbSAnLi4vLi4vaGVscGVycy9CbG9vbUhlbHBlcic7XG5pbXBvcnQgdHlwZSB7IElTY2VuZUdyYXBoRW50aXR5IH0gZnJvbSAnLi4vLi4vaGVscGVycy9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgY3JlYXRlVG9uZU1hcHBpbmdNYXRlcmlhbCB9IGZyb20gJy4uLy4uL2hlbHBlcnMvbWF0ZXJpYWxzL2NyZWF0ZVRvbmVNYXBwaW5nTWF0ZXJpYWwnO1xuaW1wb3J0IHsgUmVuZGVyYWJsZUhlbHBlciB9IGZyb20gJy4uLy4uL2hlbHBlcnMvUmVuZGVyYWJsZUhlbHBlcic7XG5pbXBvcnQgeyBSZW5kZXJQYXNzSGVscGVyIH0gZnJvbSAnLi4vLi4vaGVscGVycy9SZW5kZXJQYXNzSGVscGVyJztcbmltcG9ydCB7IFNoYWRvd1N5c3RlbSB9IGZyb20gJy4uLy4uL2hlbHBlcnMvU2hhZG93L1NoYWRvd1N5c3RlbSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBNaXNjVXRpbCB9IGZyb20gJy4uLy4uL21pc2MnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi8uLi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IEVyciwgT2sgfSBmcm9tICcuLi8uLi9taXNjL1Jlc3VsdCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBDdWJlVGV4dHVyZSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL0N1YmVUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyVGFyZ2V0VGV4dHVyZSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1JlbmRlclRhcmdldFRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJUYXJnZXRUZXh0dXJlMkRBcnJheSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1JlbmRlclRhcmdldFRleHR1cmUyREFycmF5JztcbmltcG9ydCB7IFNhbXBsZXIgfSBmcm9tICcuLi8uLi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB7IEV4cHJlc3Npb24gfSBmcm9tICcuLi9FeHByZXNzaW9uJztcbmltcG9ydCB7IEZyYW1lIH0gZnJvbSAnLi4vRnJhbWUnO1xuaW1wb3J0IHR5cGUgeyBGcmFtZUJ1ZmZlciB9IGZyb20gJy4uL0ZyYW1lQnVmZmVyJztcbmltcG9ydCB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi9SZW5kZXJQYXNzJztcbmltcG9ydCB7IF9nZXRUZW1wb3JhbEFBQ2FtZXJhLCBUZW1wb3JhbEFBU3lzdGVtIH0gZnJvbSAnLi4vVGVtcG9yYWxBQS9UZW1wb3JhbEFBU3lzdGVtJztcbmltcG9ydCB7IFJheW1hcmNoaW5nUmVuZGVyZXIgfSBmcm9tICcuL1JheW1hcmNoaW5nUmVuZGVyZXInO1xuXG50eXBlIERyYXdGdW5jID0gKGZyYW1lOiBGcmFtZSkgPT4gdm9pZDtcblxuLyoqXG4gKiBBIGZvcndhcmQgcmVuZGVyaW5nIHBpcGVsaW5lIHRoYXQgcHJvdmlkZXMgYWR2YW5jZWQgcmVuZGVyaW5nIGZlYXR1cmVzIGluY2x1ZGluZyBzaGFkb3dzLCBibG9vbSwgdG9uZSBtYXBwaW5nLCBhbmQgSUJMLlxuICpcbiAqIEByZW1hcmtzXG4gKiBGb3J3YXJkUmVuZGVyUGlwZWxpbmUgaXMgYSBjb21wcmVoZW5zaXZlIHJlbmRlcmluZyBzb2x1dGlvbiB0aGF0IGhhbmRsZXMgbXVsdGktcGFzcyByZW5kZXJpbmcgc2V0dXBzXG4gKiB3aXRoIGZlYXR1cmVzIGxpa2UgTVNBQSwgc2hhZG93IG1hcHBpbmcsIGJsb29tIGVmZmVjdHMsIGFuZCB0b25lIG1hcHBpbmcuIEl0IHN1cHBvcnRzIGJvdGggcmVndWxhclxuICogcmVuZGVyaW5nIGFuZCBXZWJYUiBtdWx0aS12aWV3IHJlbmRlcmluZyBmb3IgVlIgYXBwbGljYXRpb25zLlxuICpcbiAqIFRoZSBwaXBlbGluZSBhdXRvbWF0aWNhbGx5IG1hbmFnZXMgZnJhbWUgYnVmZmVycywgcmVuZGVyIHRhcmdldHMsIGFuZCBleHByZXNzaW9uIGNoYWlucyB0byBwcm92aWRlXG4gKiBhIGNvbXBsZXRlIHJlbmRlcmluZyBzb2x1dGlvbiBzaW1pbGFyIHRvIFVuaXR5J3MgVW5pdmVyc2FsIFJlbmRlciBQaXBlbGluZSAoVVJQKS5cbiAqXG4gKiBAZXhhbXBsZVxuICogYGBgdHlwZXNjcmlwdFxuICogY29uc3QgZXhwcmVzc2lvbnMgPSBbLi4uXTtcbiAqXG4gKiAvLyBDcmVhdGUgYW5kIHNldHVwIHRoZSByZW5kZXIgcGlwZWxpbmVcbiAqIGNvbnN0IGZvcndhcmRSZW5kZXJQaXBlbGluZSA9IG5ldyBSbi5Gb3J3YXJkUmVuZGVyUGlwZWxpbmUoZW5naW5lKTtcbiAqIGF3YWl0IGZvcndhcmRSZW5kZXJQaXBlbGluZS5zZXR1cCgxMDI0LCAxMDI0LCB7aXNTaGFkb3c6IHRydWUsIGlzQmxvb206IHRydWV9KTtcbiAqXG4gKiAvLyBDb25maWd1cmUgZXhwcmVzc2lvbnMgYW5kIElCTFxuICogZm9yd2FyZFJlbmRlclBpcGVsaW5lLnNldEV4cHJlc3Npb25zKGV4cHJlc3Npb25zKTtcbiAqXG4gKiBjb25zdCBkaWZmdXNlQ3ViZVRleHR1cmUgPSBhd2FpdCBSbi5DdWJlVGV4dHVyZS5sb2FkRnJvbVVybChlbmdpbmUsIHtcbiAqICAgYmFzZVVybDogJy4vLi4vLi4vLi4vYXNzZXRzL2libC9wYXBlcm1pbGwvZGlmZnVzZS9kaWZmdXNlJyxcbiAqICAgbWlwbWFwTGV2ZWxOdW1iZXI6IDEsXG4gKiAgIGlzTmFtZVBvc05lZzogdHJ1ZSxcbiAqICAgaGRyaUZvcm1hdDogUm4uSGRyaUZvcm1hdC5SR0JFX1BORyxcbiAqIH0pO1xuICpcbiAqIGNvbnN0IHNwZWN1bGFyQ3ViZVRleHR1cmUgPSBhd2FpdCBSbi5DdWJlVGV4dHVyZS5sb2FkRnJvbVVybChlbmdpbmUsIHtcbiAqICAgYmFzZVVybDogJy4vLi4vLi4vLi4vYXNzZXRzL2libC9wYXBlcm1pbGwvc3BlY3VsYXIvc3BlY3VsYXInLFxuICogICBtaXBtYXBMZXZlbE51bWJlcjogMTAsXG4gKiAgIGlzTmFtZVBvc05lZzogdHJ1ZSxcbiAqICAgaGRyaUZvcm1hdDogUm4uSGRyaUZvcm1hdC5SR0JFX1BORyxcbiAqIH0pO1xuICpcbiAqIGZvcndhcmRSZW5kZXJQaXBlbGluZS5zZXRJQkxUZXh0dXJlcyhkaWZmdXNlQ3ViZVRleHR1cmUsIHNwZWN1bGFyQ3ViZVRleHR1cmUpO1xuICpcbiAqIC8vIFN0YXJ0IHRoZSByZW5kZXIgbG9vcFxuICogZm9yd2FyZFJlbmRlclBpcGVsaW5lLnN0YXJ0UmVuZGVyTG9vcCgoZnJhbWUpID0+IHtcbiAqICAgZW5naW5lLnByb2Nlc3MoZnJhbWUpO1xuICogfSk7XG4gKiBgYGBcbiAqL1xuZXhwb3J0IGNsYXNzIEZvcndhcmRSZW5kZXJQaXBlbGluZSBleHRlbmRzIFJuT2JqZWN0IHtcbiAgcHJpdmF0ZSBfX3dpZHRoID0gMDtcbiAgcHJpdmF0ZSBfX2hlaWdodCA9IDA7XG4gIHByaXZhdGUgX19pc1NoYWRvdyA9IGZhbHNlO1xuICBwcml2YXRlIF9faXNCbG9vbSA9IGZhbHNlO1xuICBwcml2YXRlIF9faXNTaW1wbGUgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2lzVGVtcG9yYWxBQSA9IGZhbHNlO1xuICBwcml2YXRlIF9fdGVtcG9yYWxBQT86IFRlbXBvcmFsQUFTeXN0ZW07XG4gIHByaXZhdGUgX19zaGFkb3dNYXBTaXplID0gMTAyNDtcbiAgcHJpdmF0ZSBfX2ZyYW1lPzogRnJhbWU7XG4gIHByaXZhdGUgX19mcmFtZUJ1ZmZlck11bHRpVmlldz86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0PzogRnJhbWVCdWZmZXI7XG4gIHByaXZhdGUgX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyPzogRnJhbWVCdWZmZXI7XG4gIHByaXZhdGUgX19mcmFtZUJ1ZmZlck1zYWE/OiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2ZyYW1lQnVmZmVyUmVzb2x2ZT86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlPzogRnJhbWVCdWZmZXI7XG4gIHByaXZhdGUgX19pbml0aWFsRXhwcmVzc2lvbj86IEV4cHJlc3Npb247XG5cbiAgLyoqXG4gICAqIFRoZSBXZWJYUiBtdWx0aXZpZXcgbW9kZSB0aGUgcmVuZGVyIHRhcmdldHMgd2VyZSBidWlsdCBmb3IgKGBDb25maWcubXVsdGlWaWV3Rm9yV2ViVlJgKS5cbiAgICogVGhlIHRhcmdldHMgYW5kIHRoZSBjb21waWxlZCBzaGFkZXJzIGRlcGVuZCBvbiBpdCwgc28gYSBjaGFuZ2UgZHVyaW5nIGEgc2Vzc2lvbiByZWJ1aWxkc1xuICAgKiB0aGVtIChzZWUgYF9fdXBkYXRlUmVuZGVyVGFyZ2V0c0Zvck11bHRpVmlld01vZGVDaGFuZ2VgKS5cbiAgICovXG4gIHByaXZhdGUgX19sYXN0TXVsdGlWaWV3TW9kZSA9IGZhbHNlO1xuXG4gIC8qKiBTY3JlZW4tc3BhY2UgYmFja2dyb3VuZCBtYXRlcmlhbCBhbmQgaXRzIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3MuICovXG4gIHByaXZhdGUgX19iYWNrZ3JvdW5kTWF0ZXJpYWw/OiBNYXRlcmlhbDtcbiAgcHJpdmF0ZSBfX2JhY2tncm91bmRFeHByZXNzaW9uPzogRXhwcmVzc2lvbjtcbiAgcHJpdmF0ZSBfX2JhY2tncm91bmRSZW5kZXJQYXNzPzogUmVuZGVyUGFzcztcblxuICAvKiogbWFpbiBleHByZXNzaW9ucyAqL1xuICBwcml2YXRlIF9fZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSA9IFtdO1xuICBwcml2YXRlIF9fZ2l6bW9FeHByZXNzaW9uOiBFeHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcblxuICBwcml2YXRlIF9fZ2VuZXJhdGVNaXBtYXBzRXhwcmVzc2lvbj86IEV4cHJlc3Npb247XG4gIHByaXZhdGUgX19tdWx0aVZpZXdCbGl0QmFja0J1ZmZlckV4cHJlc3Npb24/OiBFeHByZXNzaW9uO1xuICBwcml2YXRlIF9fbXVsdGlWaWV3QmxpdEV4cHJlc3Npb24/OiBFeHByZXNzaW9uO1xuICBwcml2YXRlIF9fYmxvb21FeHByZXNzaW9uPzogRXhwcmVzc2lvbjtcbiAgcHJpdmF0ZSBfX3RvbmVNYXBwaW5nRXhwcmVzc2lvbj86IEV4cHJlc3Npb247XG4gIHByaXZhdGUgX190b25lTWFwcGluZ01hdGVyaWFsPzogTWF0ZXJpYWw7XG4gIHByaXZhdGUgX190cmFuc3BhcmVudE9ubHlFeHByZXNzaW9uczogRXhwcmVzc2lvbltdID0gW107XG4gIHByaXZhdGUgX19kcmF3RnVuYz86IERyYXdGdW5jO1xuICBwcml2YXRlIF9fZGlmZnVzZUN1YmVUZXh0dXJlPzogQ3ViZVRleHR1cmU7XG4gIHByaXZhdGUgX19zcGVjdWxhckN1YmVUZXh0dXJlPzogQ3ViZVRleHR1cmU7XG4gIHByaXZhdGUgX19zaGVlbkN1YmVUZXh0dXJlPzogQ3ViZVRleHR1cmU7XG4gIHByaXZhdGUgX19pYmxSb3RhdGlvbiA9IDA7XG4gIHByaXZhdGUgX19kaWZmdXNlSWJsQ29udHJpYnV0aW9uID0gMS4wO1xuICBwcml2YXRlIF9fc3BlY3VsYXJJYmxDb250cmlidXRpb24gPSAxLjA7XG4gIHByaXZhdGUgX19zYW1wbGVyRm9yQmFja0J1ZmZlcj86IFNhbXBsZXI7XG4gIHByaXZhdGUgX190b25lTWFwcGluZ1R5cGUgPSBUb25lTWFwcGluZ1R5cGUuR1RfVG9uZU1hcDtcbiAgcHJpdmF0ZSBfX2Jsb29tSGVscGVyOiBCbG9vbTtcbiAgcHJpdmF0ZSBfX3NoYWRvd1N5c3RlbT86IFNoYWRvd1N5c3RlbTtcbiAgcHJpdmF0ZSBfX3NoYWRvd0V4cHJlc3Npb25zOiBFeHByZXNzaW9uW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2VudGl0aWVzRm9yU2hhZG93OiBJU2NlbmVHcmFwaEVudGl0eVtdID0gW107XG4gIC8qKiBSYXltYXJjaGluZyAoU0RGKSBtYXRlcmlhbHMsIHBhc3NlcyBhbmQgc2hhZG93IGNhc3RlcnMuICovXG4gIHByaXZhdGUgX19yYXltYXJjaGluZzogUmF5bWFyY2hpbmdSZW5kZXJlcjtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX19ibG9vbUhlbHBlciA9IG5ldyBCbG9vbShlbmdpbmUpO1xuICAgIHRoaXMuX19yYXltYXJjaGluZyA9IG5ldyBSYXltYXJjaGluZ1JlbmRlcmVyKGVuZ2luZSwge1xuICAgICAgZ2V0UmVuZGVyVGFyZ2V0U2l6ZTogKCkgPT4gKHsgd2lkdGg6IHRoaXMuX193aWR0aCwgaGVpZ2h0OiB0aGlzLl9faGVpZ2h0IH0pLFxuICAgICAgZ2V0U2hhZG93U3lzdGVtOiAoKSA9PiB0aGlzLl9fc2hhZG93U3lzdGVtLFxuICAgICAgY29uZmlndXJlUGFzc1RhcmdldHM6IHJlbmRlclBhc3MgPT4gdGhpcy5fX2NvbmZpZ3VyZU1haW5GcmFtZUJ1ZmZlclBhc3NUYXJnZXRzKHJlbmRlclBhc3MpLFxuICAgICAgZ2V0SWJsRW52aXJvbm1lbnQ6ICgpID0+ICh7XG4gICAgICAgIGRpZmZ1c2U6IHRoaXMuX19kaWZmdXNlQ3ViZVRleHR1cmUsXG4gICAgICAgIHNwZWN1bGFyOiB0aGlzLl9fc3BlY3VsYXJDdWJlVGV4dHVyZSxcbiAgICAgICAgc2hlZW46IHRoaXMuX19zaGVlbkN1YmVUZXh0dXJlLFxuICAgICAgICByb3RhdGlvbjogdGhpcy5fX2libFJvdGF0aW9uLFxuICAgICAgICBkaWZmdXNlQ29udHJpYnV0aW9uOiB0aGlzLl9fZGlmZnVzZUlibENvbnRyaWJ1dGlvbixcbiAgICAgICAgc3BlY3VsYXJDb250cmlidXRpb246IHRoaXMuX19zcGVjdWxhcklibENvbnRyaWJ1dGlvbixcbiAgICAgIH0pLFxuICAgICAgZ2V0QmFja0J1ZmZlcjogKCkgPT4ge1xuICAgICAgICBpZiAodGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICAgICAgLy8gU2ltcGxlIG1vZGUgaGFzIG5vIG9mZnNjcmVlbiByZW5kZXIgdGFyZ2V0cywgc28gbm8gYmFjayBidWZmZXIgZXhpc3RzLlxuICAgICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXJCYWNrQnVmZmVyKCk/LmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApO1xuICAgICAgICBjb25zdCBzYW1wbGVyID0gdGhpcy5fX3NhbXBsZXJGb3JCYWNrQnVmZmVyO1xuICAgICAgICByZXR1cm4gdGV4dHVyZSAhPSBudWxsICYmIHNhbXBsZXIgIT0gbnVsbCA/IHsgdGV4dHVyZSwgc2FtcGxlciB9IDogdW5kZWZpbmVkO1xuICAgICAgfSxcbiAgICAgIHJlcXVlc3RFeHByZXNzaW9uUmVidWlsZDogKCkgPT4ge1xuICAgICAgICBpZiAodGhpcy5fX2ZyYW1lICE9IG51bGwpIHtcbiAgICAgICAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuICAgICAgICB9XG4gICAgICB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIGFsbCBhbGxvY2F0ZWQgM0QgQVBJIHJlc291cmNlcyBpbmNsdWRpbmcgZnJhbWUgYnVmZmVycyBhbmQgdGV4dHVyZXMuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGlzIGNhbGxlZCBpbnRlcm5hbGx5IGR1cmluZyByZXNpemUgb3BlcmF0aW9ucyBhbmQgY2xlYW51cC5cbiAgICogSXQgZW5zdXJlcyBwcm9wZXIgcmVzb3VyY2UgbWFuYWdlbWVudCBieSByZWxlYXNpbmcgR1BVIG1lbW9yeS5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fZGVzdHJveVJlc291cmNlcygpIHtcbiAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3ICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldy5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldyA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXQgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdC5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXQgPSB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNc2FhICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEuZGVzdHJveTNEQVBJUmVzb3VyY2VzKCk7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNc2FhID0gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlLmRlc3Ryb3kzREFQSVJlc291cmNlcygpO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZS5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UgPSB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHRoaXMuX19ibG9vbUhlbHBlci5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICBpZiAodGhpcy5fX3RlbXBvcmFsQUEgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3RlbXBvcmFsQUEuZGVzdHJveTNEQVBJUmVzb3VyY2VzKCk7XG4gICAgICB0aGlzLl9fdGVtcG9yYWxBQSA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgdGhpcy5fX2ZyYW1lID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19tdWx0aVZpZXdCbGl0RXhwcmVzc2lvbiA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fYmxvb21FeHByZXNzaW9uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX190b25lTWFwcGluZ0V4cHJlc3Npb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX2JhY2tncm91bmRFeHByZXNzaW9uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19iYWNrZ3JvdW5kUmVuZGVyUGFzcyA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmcucmVzZXRSZXNvdXJjZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplcyB0aGUgcmVuZGVyaW5nIHBpcGVsaW5lIHdpdGggdGhlIHNwZWNpZmllZCBjb25maWd1cmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gY2FudmFzV2lkdGggLSBUaGUgd2lkdGggb2YgdGhlIHJlbmRlcmluZyBjYW52YXMgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBjYW52YXNIZWlnaHQgLSBUaGUgaGVpZ2h0IG9mIHRoZSByZW5kZXJpbmcgY2FudmFzIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb3B0aW9ucyBmb3IgdGhlIHBpcGVsaW5lXG4gICAqIEBwYXJhbSBvcHRpb25zLmlzU2hhZG93IC0gV2hldGhlciB0byBlbmFibGUgc2hhZG93IG1hcHBpbmcgKGRlZmF1bHQ6IGZhbHNlKVxuICAgKiBAcGFyYW0gb3B0aW9ucy5pc0Jsb29tIC0gV2hldGhlciB0byBlbmFibGUgYmxvb20gcG9zdC1wcm9jZXNzaW5nIGVmZmVjdCAoZGVmYXVsdDogZmFsc2UpXG4gICAqIEBwYXJhbSBvcHRpb25zLnNoYWRvd01hcFNpemUgLSBTaXplIG9mIHRoZSBzaGFkb3cgbWFwIHRleHR1cmUgaW4gcGl4ZWxzIChkZWZhdWx0OiAxMDI0KVxuICAgKiBAcGFyYW0gb3B0aW9ucy5pc1NpbXBsZSAtIFdoZXRoZXIgdG8gdXNlIHNpbXBsaWZpZWQgcmVuZGVyaW5nIHdpdGhvdXQgcG9zdC1wcm9jZXNzaW5nIChkZWZhdWx0OiBmYWxzZSlcbiAgICogQHBhcmFtIG9wdGlvbnMuaXNUZW1wb3JhbEFBIC0gV2hldGhlciB0byBlbmFibGUgdGVtcG9yYWwgYW50aS1hbGlhc2luZyAoZGVmYXVsdDogZmFsc2UpLiBJdCByZXBsYWNlcyB0aGUgNHggTVNBQVxuICAgKiAgIG9mIHRoZSBtYWluIHJlbmRlciB0YXJnZXQ6IHRoZSBjYW1lcmEgcHJvamVjdGlvbiBpcyBqaXR0ZXJlZCBieSBhIHN1Yi1waXhlbCBvZmZzZXQgZXZlcnkgZnJhbWUsIGFuZCB0aGUgZnJhbWVzXG4gICAqICAgYXJlIGFjY3VtdWxhdGVkIHdpdGggbW90aW9uIHZlY3RvcnMuIElnbm9yZWQgaW4gdGhlIHNpbXBsZSBtb2RlIGFuZCBmb3IgV2ViWFIgbXVsdGktdmlldyByZW5kZXJpbmcuXG4gICAqXG4gICAqIEByZXR1cm5zIEEgUmVzdWx0IGluZGljYXRpbmcgc3VjY2VzcyBvciBmYWlsdXJlIG9mIHRoZSBzZXR1cCBvcGVyYXRpb25cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgbXVzdCBiZSBjYWxsZWQgYmVmb3JlIHVzaW5nIGFueSBvdGhlciBwaXBlbGluZSBtZXRob2RzLiBJdCBjcmVhdGVzIGFsbCBuZWNlc3NhcnlcbiAgICogZnJhbWUgYnVmZmVycywgcmVuZGVyIHRhcmdldHMsIGFuZCBleHByZXNzaW9ucyBiYXNlZCBvbiB0aGUgcHJvdmlkZWQgY29uZmlndXJhdGlvbi5cbiAgICpcbiAgICogVGhlIG1ldGhvZCBhdXRvbWF0aWNhbGx5IGRldGVjdHMgV2ViWFIgY2FwYWJpbGl0aWVzIGFuZCBjb25maWd1cmVzIG11bHRpLXZpZXcgcmVuZGVyaW5nXG4gICAqIHdoZW4gYXBwcm9wcmlhdGUgZm9yIFZSIGFwcGxpY2F0aW9ucy5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCByZXN1bHQgPSBhd2FpdCBwaXBlbGluZS5zZXR1cCgxOTIwLCAxMDgwLCB7XG4gICAqICAgaXNTaGFkb3c6IHRydWUsXG4gICAqICAgaXNCbG9vbTogdHJ1ZSxcbiAgICogICBzaGFkb3dNYXBTaXplOiAyMDQ4XG4gICAqIH0pO1xuICAgKlxuICAgKiBpZiAocmVzdWx0LmlzRXJyKCkpIHtcbiAgICogICBjb25zb2xlLmVycm9yKCdQaXBlbGluZSBzZXR1cCBmYWlsZWQ6JywgcmVzdWx0LmdldEVycigpKTtcbiAgICogfVxuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIHNldHVwKFxuICAgIGNhbnZhc1dpZHRoOiBudW1iZXIsXG4gICAgY2FudmFzSGVpZ2h0OiBudW1iZXIsXG4gICAgeyBpc1NoYWRvdyA9IGZhbHNlLCBpc0Jsb29tID0gZmFsc2UsIHNoYWRvd01hcFNpemUgPSAxMDI0LCBpc1NpbXBsZSA9IGZhbHNlLCBpc1RlbXBvcmFsQUEgPSBmYWxzZSB9ID0ge31cbiAgKSB7XG4gICAgdGhpcy5fX3dpZHRoID0gY2FudmFzV2lkdGg7XG4gICAgdGhpcy5fX2hlaWdodCA9IGNhbnZhc0hlaWdodDtcbiAgICB0aGlzLl9faXNCbG9vbSA9IGlzQmxvb207XG4gICAgdGhpcy5fX2lzU2hhZG93ID0gaXNTaGFkb3c7XG4gICAgdGhpcy5fX2lzU2ltcGxlID0gaXNTaW1wbGU7XG4gICAgdGhpcy5fX2lzVGVtcG9yYWxBQSA9IGlzVGVtcG9yYWxBQTtcbiAgICB0aGlzLl9fc2hhZG93TWFwU2l6ZSA9IHNoYWRvd01hcFNpemU7XG4gICAgaWYgKHRoaXMuX19mcmFtZSAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gbmV3IEVycih7XG4gICAgICAgIG1lc3NhZ2U6ICdBbHJlYWR5IHNldHVwJyxcbiAgICAgICAgZXJyb3I6IHVuZGVmaW5lZCxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGNvbnN0IGZyYW1lID0gbmV3IEZyYW1lKCk7XG4gICAgdGhpcy5fX2ZyYW1lID0gZnJhbWU7XG5cbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgY29uc3Qgc2FtcGxlckZvckJhY2tCdWZmZXIgPSBuZXcgU2FtcGxlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICAgICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0LFxuICAgICAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyLFxuICAgICAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgfSk7XG4gICAgICBzYW1wbGVyRm9yQmFja0J1ZmZlci5jcmVhdGUoKTtcbiAgICAgIHRoaXMuX19zYW1wbGVyRm9yQmFja0J1ZmZlciA9IHNhbXBsZXJGb3JCYWNrQnVmZmVyO1xuICAgICAgLy8gY3JlYXRlIEZyYW1lIEJ1ZmZlcnNcbiAgICAgIHRoaXMuX19jcmVhdGVSZW5kZXJUYXJnZXRzKGNhbnZhc1dpZHRoLCBjYW52YXNIZWlnaHQpO1xuXG4gICAgICAvLyBkZXB0aCBtb21lbnQgRnJhbWVCdWZmZXJcbiAgICAgIGlmIChpc1NoYWRvdykge1xuICAgICAgICB0aGlzLl9fc2hhZG93U3lzdGVtID0gbmV3IFNoYWRvd1N5c3RlbSh0aGlzLl9fZW5naW5lLCBzaGFkb3dNYXBTaXplKTtcbiAgICAgIH1cblxuICAgICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UgIT0gbnVsbCAmJiAhTWlzY1V0aWwuaXNNb2JpbGUoKSkge1xuICAgICAgICAvLyBnZW5lcmF0ZSBtaXBtYXBzIGZvciBwcm9jZXNzIEtIUl9tYXRlcmlhbHNfdHJhbnNtaXR0YW5jZVxuICAgICAgICB0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzRXhwcmVzc2lvbiA9IHRoaXMuX19zZXR1cEdlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24odGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSk7XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcgIT0gbnVsbCkge1xuICAgICAgICAvLyBNYWtlIEJsaXQgRXhwcmVzc2lvbiBpZiBWUiBNdWx0aVZpZXcgaXMgZW5hYmxlZFxuICAgICAgICB0aGlzLl9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uID0gdGhpcy5fX3NldHVwTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uKFxuICAgICAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld1xuICAgICAgICApO1xuICAgICAgICB0aGlzLl9fbXVsdGlWaWV3QmxpdEV4cHJlc3Npb24gPSB0aGlzLl9fc2V0dXBNdWx0aVZpZXdCbGl0RXhwcmVzc2lvbih0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBtYWluRnJhbWVCdWZmZXJSZXNvbHZlID0gdGhpcy5fX2dldE1haW5GcmFtZUJ1ZmZlclJlc29sdmUoKSE7XG4gICAgICBsZXQgdG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlOiBSZW5kZXJUYXJnZXRUZXh0dXJlID1cbiAgICAgICAgbWFpbkZyYW1lQnVmZmVyUmVzb2x2ZS5nZXRDb2xvckF0dGFjaGVkUmVuZGVyVGFyZ2V0VGV4dHVyZSgwKSE7XG5cbiAgICAgIC8vIFRlbXBvcmFsIGFudGktYWxpYXNpbmcgKG5vdCBmb3IgbXVsdGktdmlldyByZW5kZXJpbmcsIHdob3NlIHRhcmdldHMgYXJlIHRleHR1cmUgYXJyYXlzKVxuICAgICAgaWYgKHRoaXMuX19pc1RlbXBvcmFsQUFBY3RpdmUoKSkge1xuICAgICAgICB0aGlzLl9fdGVtcG9yYWxBQSA9IG5ldyBUZW1wb3JhbEFBU3lzdGVtKFxuICAgICAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICAgICAgY2FudmFzV2lkdGgsXG4gICAgICAgICAgY2FudmFzSGVpZ2h0LFxuICAgICAgICAgIG1haW5GcmFtZUJ1ZmZlclJlc29sdmUuZ2V0Q29sb3JBdHRhY2hlZFJlbmRlclRhcmdldFRleHR1cmUoMCkhXG4gICAgICAgICk7XG4gICAgICAgIHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZSA9IHRoaXMuX190ZW1wb3JhbEFBLm91dHB1dFRleHR1cmU7XG4gICAgICB9XG5cbiAgICAgIC8vIEJsb29tIEV4cHJlc3Npb25cbiAgICAgIGlmIChpc0Jsb29tKSB7XG4gICAgICAgIGNvbnN0IHRleHR1cmVUb0Jsb29tID0gdG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlO1xuICAgICAgICBjb25zdCB7IGJsb29tRXhwcmVzc2lvbiwgYmxvb21lZFJlbmRlclRhcmdldCB9ID0gdGhpcy5fX2Jsb29tSGVscGVyLmNyZWF0ZUJsb29tRXhwcmVzc2lvbih7XG4gICAgICAgICAgdGV4dHVyZVRvQmxvb20sXG4gICAgICAgICAgcGFyYW1ldGVyczoge30sXG4gICAgICAgIH0pO1xuICAgICAgICB0aGlzLl9fYmxvb21FeHByZXNzaW9uID0gYmxvb21FeHByZXNzaW9uO1xuICAgICAgICB0b25lTWFwcGluZ1RhcmdldFJlbmRlclRhcmdldFRleHR1cmUgPSBibG9vbWVkUmVuZGVyVGFyZ2V0O1xuICAgICAgfVxuXG4gICAgICAvLyBUb25lTWFwcGluZyBFeHByZXNzaW9uXG4gICAgICBjb25zdCB0b25lTWFwcGluZ0V4cHJlc3Npb24gPSB0aGlzLl9fc2V0dXBUb25lTWFwcGluZ0V4cHJlc3Npb24odG9uZU1hcHBpbmdUYXJnZXRSZW5kZXJUYXJnZXRUZXh0dXJlKTtcbiAgICAgIHRoaXMuX190b25lTWFwcGluZ0V4cHJlc3Npb24gPSB0b25lTWFwcGluZ0V4cHJlc3Npb247XG4gICAgfVxuXG4gICAgLy8gSW5pdGlhbCBFeHByZXNzaW9uXG4gICAgdGhpcy5fX2luaXRpYWxFeHByZXNzaW9uID0gdGhpcy5fX3NldHVwSW5pdGlhbEV4cHJlc3Npb24oKTtcblxuICAgIGlmICh0aGlzLl9fZXhwcmVzc2lvbnMubGVuZ3RoID4gMCkge1xuICAgICAgdGhpcy5zZXRFeHByZXNzaW9ucyh0aGlzLl9fZXhwcmVzc2lvbnMpO1xuICAgIH1cblxuICAgIHRoaXMuX19yYXltYXJjaGluZy5zZXR1cExlZ2FjeVBhc3MoKTtcblxuICAgIHRoaXMuX19iYWNrZ3JvdW5kRXhwcmVzc2lvbiA9IHRoaXMuX19zZXR1cEJhY2tncm91bmRFeHByZXNzaW9uKCk7XG4gICAgaWYgKHRoaXMuX19iYWNrZ3JvdW5kTWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2JhY2tncm91bmRSZW5kZXJQYXNzIS5zZXRCdWZmZXJMZXNzRnVsbFNjcmVlblJlbmRlcmluZyh0aGlzLl9fYmFja2dyb3VuZE1hdGVyaWFsKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuXG4gICAgLy8gVGhlIHJlbmRlciB0YXJnZXRzIGFuZCB0aGUgc2hhZGVyIGRlZmluaXRpb25zIHdlcmUgY2hvc2VuIGZvciB0aGlzIG11bHRpdmlldyBtb2RlLlxuICAgIHRoaXMuX19sYXN0TXVsdGlWaWV3TW9kZSA9IHRoaXMuX19pc011bHRpVmlld01vZGUoKTtcblxuICAgIHJldHVybiBuZXcgT2soKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIFdlYlhSIGlzIHJlbmRlcmluZyB3aXRoIG11bHRpdmlldyAob25lIG11bHRpdmlldyBkcmF3IHdyaXRlcyBib3RoIGV5ZSBsYXllcnMpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzTXVsdGlWaWV3TW9kZSgpOiBib29sZWFuIHtcbiAgICBjb25zdCB3ZWJYUlN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIHJldHVybiAod2ViWFJTeXN0ZW0/LmlzV2ViWFJNb2RlID8/IGZhbHNlKSAmJiB3ZWJYUlN5c3RlbSEuaXNNdWx0aVZpZXcoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWJ1aWxkcyB0aGUgcmVuZGVyIHRhcmdldHMgYW5kIGludmFsaWRhdGVzIHRoZSBzaGFkZXJzIHdoZW4gdGhlIFdlYlhSIG11bHRpdmlldyBtb2RlXG4gICAqIGNoYW5nZXMgZHVyaW5nIGEgc2Vzc2lvbi5cbiAgICpcbiAgICogVGhlIHBpcGVsaW5lIHBpY2tzIHRoZSBtdWx0aXZpZXcgdGFyZ2V0cyBhbmQgdGhlIGBXRUJHTDJfTVVMVElfVklFV2Agc2hhZGVyIGRlZmluaXRpb25zXG4gICAqIHdoZW4gaXQgaXMgc2V0IHVwLiBXaXRob3V0IHRoaXMgcmVidWlsZCwgZmxpcHBpbmcgYENvbmZpZy5tdWx0aVZpZXdGb3JXZWJWUmAgd2hpbGUgYVxuICAgKiBzZXNzaW9uIGlzIHJ1bm5pbmcga2VlcHMgdGhlIHNpbmdsZS1kaXNwbGF5IGNhbWVyYSBwYXRoOiB0aGUgc2NlbmUgaXMgZHJhd24gb25jZSB3aXRoXG4gICAqIG9uZSBleWUncyBjYW1lcmEgYW5kIGJvdGggZXllcyBzaG93IHRoZSBzYW1lIGltYWdlLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwZGF0ZVJlbmRlclRhcmdldHNGb3JNdWx0aVZpZXdNb2RlQ2hhbmdlKCkge1xuICAgIGNvbnN0IGlzTXVsdGlWaWV3TW9kZSA9IHRoaXMuX19pc011bHRpVmlld01vZGUoKTtcbiAgICBpZiAodGhpcy5fX2xhc3RNdWx0aVZpZXdNb2RlID09PSBpc011bHRpVmlld01vZGUpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX2xhc3RNdWx0aVZpZXdNb2RlID0gaXNNdWx0aVZpZXdNb2RlO1xuICAgIC8vIFRoZSBwcm9ncmFtcyBjb21waWxlZCBmb3IgdGhlIG90aGVyIG1vZGUgaGF2ZSAob3IgbGFjaykgdGhlIG11bHRpdmlldyBsYXlvdXQuXG4gICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX21ha2VTaGFkZXJJbnZhbGlkYXRlVG9BbGxNYXRlcmlhbHMoKTtcbiAgICB0aGlzLnJlc2l6ZSh0aGlzLl9fd2lkdGgsIHRoaXMuX19oZWlnaHQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1haW4gZnJhbWUgYnVmZmVyIHVzZWQgZm9yIGJhY2sgYnVmZmVyIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBmcmFtZSBidWZmZXIgZm9yIGJhY2sgYnVmZmVyIG9wZXJhdGlvbnMsIG9yIHVuZGVmaW5lZCBpZiBub3QgYXZhaWxhYmxlXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldE1haW5GcmFtZUJ1ZmZlckJhY2tCdWZmZXIoKTogRnJhbWVCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYWluIGZyYW1lIGJ1ZmZlciB1c2VkIGZvciByZXNvbHZlIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBmcmFtZSBidWZmZXIgZm9yIHJlc29sdmUgb3BlcmF0aW9ucywgb3IgdW5kZWZpbmVkIGlmIG5vdCBhdmFpbGFibGVcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0TWFpbkZyYW1lQnVmZmVyUmVzb2x2ZSgpOiBGcmFtZUJ1ZmZlciB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldyAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWFpbiBmcmFtZSBidWZmZXIgdXNlZCBmb3IgcmVuZGVyaW5nIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBtYWluIGZyYW1lIGJ1ZmZlciwgb3IgdW5kZWZpbmVkIGlmIG5vdCBhdmFpbGFibGVcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0TWFpbkZyYW1lQnVmZmVyKCk6IEZyYW1lQnVmZmVyIHwgdW5kZWZpbmVkIHtcbiAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3ICE9IG51bGwpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXc7XG4gICAgfVxuICAgIC8vIFdpdGhvdXQgTVNBQSAodGVtcG9yYWwgYW50aS1hbGlhc2luZyksIHRoZSBzY2VuZSBpcyByZW5kZXJlZCBpbnRvIHRoZSByZXNvbHZlIHRhcmdldCBkaXJlY3RseS5cbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lQnVmZmVyTXNhYSA/PyB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGVtcG9yYWwgYW50aS1hbGlhc2luZyBpcyB1c2VkOiByZXF1ZXN0ZWQgaW4gc2V0dXAsIG5vdCBpbiB0aGUgc2ltcGxlIG1vZGUsIGFuZCBub3QgaW4gV2ViWFIgbW9kZVxuICAgKiAodGhlIGV5ZSBjYW1lcmFzIGFyZSBub3Qgaml0dGVyZWQsIGFuZCBzdGVyZW8gcmVuZGVyaW5nIGtlZXBzIE1TQUEpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzVGVtcG9yYWxBQUFjdGl2ZSgpOiBib29sZWFuIHtcbiAgICBpZiAoIXRoaXMuX19pc1RlbXBvcmFsQUEgfHwgdGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIC8vIFJlYWQgb24gdXNlOiB0aGUgWFIgc3VwcG9ydCBtYXkgYmUgZW5hYmxlZCBhZnRlciB0aGUgcGlwZWxpbmUgd2FzIHNldCB1cCAocmVzaXplKCkgcnVucyBzZXR1cCBhZ2FpbikuXG4gICAgcmV0dXJuICF0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZD8uaXNXZWJYUk1vZGU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgZXhwcmVzc2lvbnMgdG8gYmUgcmVuZGVyZWQgYnkgdGhlIHBpcGVsaW5lLlxuICAgKlxuICAgKiBAcGFyYW0gZXhwcmVzc2lvbnMgLSBBcnJheSBvZiBleHByZXNzaW9ucyBjb250YWluaW5nIHJlbmRlciBwYXNzZXMgYW5kIGVudGl0aWVzIHRvIHJlbmRlclxuICAgKiBAcGFyYW0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb3B0aW9ucyBmb3IgZXhwcmVzc2lvbiBzZXR1cFxuICAgKiBAcGFyYW0gb3B0aW9ucy5pc1RyYW5zbWlzc2lvbiAtIFdoZXRoZXIgdG8gZW5hYmxlIHRyYW5zbWlzc2lvbiByZW5kZXJpbmcgZm9yIHRyYW5zcGFyZW50IG9iamVjdHMgKGRlZmF1bHQ6IHRydWUpXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGNvbmZpZ3VyZXMgdGhlIGV4cHJlc3Npb25zIGZvciBib3RoIG9wYXF1ZSBhbmQgdHJhbnNwYXJlbnQgcmVuZGVyaW5nLlxuICAgKiBXaGVuIHRyYW5zbWlzc2lvbiBpcyBlbmFibGVkLCB0cmFuc3BhcmVudCBvYmplY3RzIGFyZSByZW5kZXJlZCBpbiBhIHNlcGFyYXRlIHBhc3NcbiAgICogdG8gc3VwcG9ydCBhZHZhbmNlZCBtYXRlcmlhbCBlZmZlY3RzIGxpa2UgZ2xhc3MgYW5kIHdhdGVyLlxuICAgKlxuICAgKiBUaGUgbWV0aG9kIGF1dG9tYXRpY2FsbHkgY2xvbmVzIGV4cHJlc3Npb25zIGZvciB0cmFuc3BhcmVudCByZW5kZXJpbmcgYW5kIGNvbmZpZ3VyZXNcbiAgICogc2hhZG93IGV4cHJlc3Npb25zIGlmIHNoYWRvdyBtYXBwaW5nIGlzIGVuYWJsZWQuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgZXhwcmVzc2lvbnMgPSBbc2NlbmVFeHByZXNzaW9uLCB1aUV4cHJlc3Npb25dO1xuICAgKiBwaXBlbGluZS5zZXRFeHByZXNzaW9ucyhleHByZXNzaW9ucywgeyBpc1RyYW5zbWlzc2lvbjogdHJ1ZSB9KTtcbiAgICogYGBgXG4gICAqL1xuICBwdWJsaWMgc2V0RXhwcmVzc2lvbnMoXG4gICAgZXhwcmVzc2lvbnM6IEV4cHJlc3Npb25bXSxcbiAgICBvcHRpb25zOiB7XG4gICAgICBpc1RyYW5zbWlzc2lvbjogYm9vbGVhbjtcbiAgICB9ID0ge1xuICAgICAgaXNUcmFuc21pc3Npb246IHRydWUsXG4gICAgfVxuICApIHtcbiAgICAvLyBjb25zdCBleHByZXNzaW9uc09wYXF1ZSA9IGV4cHJlc3Npb25zLm1hcCgoZXhwcmVzc2lvbikgPT4gZXhwcmVzc2lvbi5jbG9uZSgpKTtcbiAgICBjb25zdCBleHByZXNzaW9uc1RyYW5zbHVjZW50ID0gZXhwcmVzc2lvbnMubWFwKGV4cHJlc3Npb24gPT4gZXhwcmVzc2lvbi5jbG9uZSgpKTtcbiAgICB0aGlzLl9fc2V0RXhwcmVzc2lvbnNJbm5lcihleHByZXNzaW9ucywge1xuICAgICAgaXNUcmFuc21pc3Npb246IG9wdGlvbnMuaXNUcmFuc21pc3Npb24sXG4gICAgfSk7XG4gICAgaWYgKG9wdGlvbnMuaXNUcmFuc21pc3Npb24pIHtcbiAgICAgIHRoaXMuX19zZXRUcmFuc3BhcmVudEV4cHJlc3Npb25zRm9yVHJhbnNtaXNzaW9uKGV4cHJlc3Npb25zVHJhbnNsdWNlbnQpO1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9fc2hhZG93U3lzdGVtICE9IG51bGwpIHtcbiAgICAgIGNvbnN0IGVudGl0aWVzID0gdGhpcy5fX2V4cHJlc3Npb25zLmZsYXRNYXAoZXhwcmVzc2lvbiA9PlxuICAgICAgICBleHByZXNzaW9uLnJlbmRlclBhc3Nlcy5mbGF0TWFwKHJlbmRlclBhc3MgPT4gcmVuZGVyUGFzcy5lbnRpdGllcylcbiAgICAgICkgYXMgSVNjZW5lR3JhcGhFbnRpdHlbXTtcbiAgICAgIHRoaXMuX19zaGFkb3dFeHByZXNzaW9ucyA9IHRoaXMuX19zaGFkb3dTeXN0ZW0uZ2V0RXhwcmVzc2lvbnMoXG4gICAgICAgIGVudGl0aWVzLFxuICAgICAgICB0aGlzLl9fZ2V0QWRkaXRpb25hbFNoYWRvd01hdGVyaWFscygpLFxuICAgICAgICB0aGlzLl9fcmF5bWFyY2hpbmcuZ2V0U2hhZG93UGFzc1Byb3ZpZGVyKClcbiAgICAgICk7XG4gICAgfVxuXG4gICAgdGhpcy5fX3NldFVwRXhwcmVzc2lvbnNGb3JSZW5kZXJpbmcoKTtcbiAgfVxuXG4gIHB1YmxpYyBzZXRHaXptb0V4cHJlc3Npb24oZXhwcmVzc2lvbjogRXhwcmVzc2lvbikge1xuICAgIHRoaXMuX19naXptb0V4cHJlc3Npb24gPSBleHByZXNzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0cyB0aGUgbWFpbiByZW5kZXJpbmcgbG9vcCB3aXRoIHRoZSBwcm92aWRlZCBkcmF3IGZ1bmN0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gZnVuYyAtIEZ1bmN0aW9uIHRvIGJlIGNhbGxlZCBlYWNoIGZyYW1lIGZvciByZW5kZXJpbmcgb3BlcmF0aW9uc1xuICAgKiBAcmV0dXJucyBBIFJlc3VsdCBpbmRpY2F0aW5nIHN1Y2Nlc3Mgb3IgZmFpbHVyZSBvZiBzdGFydGluZyB0aGUgcmVuZGVyIGxvb3BcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgYmVnaW5zIHRoZSBjb250aW51b3VzIHJlbmRlcmluZyBsb29wIHVzaW5nIHRoZSBzeXN0ZW0ncyByZW5kZXIgbG9vcCBtZWNoYW5pc20uXG4gICAqIFRoZSBwcm92aWRlZCBmdW5jdGlvbiB3aWxsIGJlIGNhbGxlZCBldmVyeSBmcmFtZSB3aXRoIHRoZSBjdXJyZW50IGZyYW1lIG9iamVjdC5cbiAgICpcbiAgICogVGhlIG1ldGhvZCBhdXRvbWF0aWNhbGx5IGhhbmRsZXMgc2hhZG93IHN5c3RlbSB1cGRhdGVzLCBleHByZXNzaW9uIG1hbmFnZW1lbnQsXG4gICAqIGFuZCBmcmFtZSBwcm9jZXNzaW5nLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHJlc3VsdCA9IHBpcGVsaW5lLnN0YXJ0UmVuZGVyTG9vcCgoZnJhbWUpID0+IHtcbiAgICogICAvLyBVcGRhdGUgc2NlbmVcbiAgICogICBlbmdpbmUucHJvY2VzcyhmcmFtZSk7XG4gICAqXG4gICAqICAgLy8gQ3VzdG9tIHBlci1mcmFtZSBsb2dpY1xuICAgKiAgIHVwZGF0ZUFuaW1hdGlvbnMoKTtcbiAgICogICBoYW5kbGVJbnB1dCgpO1xuICAgKiB9KTtcbiAgICpcbiAgICogaWYgKHJlc3VsdC5pc0VycigpKSB7XG4gICAqICAgY29uc29sZS5lcnJvcignRmFpbGVkIHRvIHN0YXJ0IHJlbmRlciBsb29wOicsIHJlc3VsdC5nZXRSbkVycm9yKCkpO1xuICAgKiB9XG4gICAqIGBgYFxuICAgKi9cbiAgc3RhcnRSZW5kZXJMb29wKGZ1bmM6IChmcmFtZTogRnJhbWUpID0+IHZvaWQpIHtcbiAgICBpZiAodGhpcy5fX2ZyYW1lID09IG51bGwpIHtcbiAgICAgIHJldHVybiBuZXcgRXJyKHtcbiAgICAgICAgbWVzc2FnZTogJ25vdCBpbml0aWFsaXplZC4nLFxuICAgICAgICBlcnJvcjogdW5kZWZpbmVkLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2RyYXdGdW5jID0gZnVuYztcblxuICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG5cbiAgICB0aGlzLl9fZW5naW5lLnN0YXJ0UmVuZGVyTG9vcCgoKSA9PiB7XG4gICAgICAvLyBBIG11bHRpdmlldyBtb2RlIGNoYW5nZSByZXBsYWNlcyB0aGUgcmVuZGVyIHRhcmdldHMgYW5kIHRoZSBmcmFtZS5cbiAgICAgIHRoaXMuX191cGRhdGVSZW5kZXJUYXJnZXRzRm9yTXVsdGlWaWV3TW9kZUNoYW5nZSgpO1xuICAgICAgLy8gUmVhZCB0aGUgZmllbGRzIGV2ZXJ5IGZyYW1lOiByZXNpemUoKSByZXBsYWNlcyB0aGUgZnJhbWUgYW5kIHRoZSBzaGFkb3cgc3lzdGVtLlxuICAgICAgY29uc3Qgc2hhZG93U3lzdGVtID0gdGhpcy5fX3NoYWRvd1N5c3RlbTtcbiAgICAgIGlmIChzaGFkb3dTeXN0ZW0gIT0gbnVsbCkge1xuICAgICAgICAvLyB1cGRhdGUgc2hhZG93IGV4cHJlc3Npb25zIGlmIHNoYWRvdyBtYXBwaW5nIGlzIGVuYWJsZWRcbiAgICAgICAgY29uc3QgZW50aXRpZXMgPSB0aGlzLl9fZW50aXRpZXNGb3JTaGFkb3c7XG4gICAgICAgIGNvbnN0IGFkZGl0aW9uYWxNYXRlcmlhbHMgPSB0aGlzLl9fZ2V0QWRkaXRpb25hbFNoYWRvd01hdGVyaWFscygpO1xuICAgICAgICBpZiAoc2hhZG93U3lzdGVtLmlzTGlnaHRDaGFuZ2VkKCkpIHtcbiAgICAgICAgICB0aGlzLl9fc2hhZG93RXhwcmVzc2lvbnMgPSBzaGFkb3dTeXN0ZW0uZ2V0RXhwcmVzc2lvbnMoXG4gICAgICAgICAgICBlbnRpdGllcyxcbiAgICAgICAgICAgIGFkZGl0aW9uYWxNYXRlcmlhbHMsXG4gICAgICAgICAgICB0aGlzLl9fcmF5bWFyY2hpbmcuZ2V0U2hhZG93UGFzc1Byb3ZpZGVyKClcbiAgICAgICAgICApO1xuICAgICAgICAgIHRoaXMuX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nKCk7XG4gICAgICAgIH1cbiAgICAgICAgc2hhZG93U3lzdGVtLnNldERlcHRoQmlhc1BWKGVudGl0aWVzLCBhZGRpdGlvbmFsTWF0ZXJpYWxzKTtcbiAgICAgIH1cbiAgICAgIC8vIFdlYkdQVSB1cGxvYWRzIG1hdGVyaWFsIHZhbHVlcyBpbiB0aGUgcHJlcmVuZGVyIHN0YWdlLCBzbyB0aGUgU0RGIHNoYWRvdyBjYXN0ZXJcbiAgICAgIC8vIHBhcmFtZXRlcnMgbXVzdCBiZSBjdXJyZW50IGJlZm9yZSBFbmdpbmUucHJvY2VzcyBydW5zLlxuICAgICAgdGhpcy5fX3JheW1hcmNoaW5nLnN5bmNTaGFkb3dNYXRlcmlhbFBhcmFtZXRlcnMoKTtcbiAgICAgIHRoaXMuX19wcmVwYXJlVGVtcG9yYWxBQUZyYW1lKCk7XG4gICAgICBmdW5jKHRoaXMuX19mcmFtZSEpO1xuICAgIH0pO1xuXG4gICAgcmV0dXJuIG5ldyBPaygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGVzIGEgc2luZ2xlIGZyYW1lIHJlbmRlciB1c2luZyB0aGUgZHJhdyBmdW5jdGlvbiBwcm92aWRlZCB0byBzdGFydFJlbmRlckxvb3AuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGFsbG93cyBtYW51YWwgY29udHJvbCBvdmVyIGZyYW1lIHJlbmRlcmluZyBpbnN0ZWFkIG9mIHVzaW5nIHRoZSBhdXRvbWF0aWNcbiAgICogcmVuZGVyIGxvb3AuIEl0IGNhbGxzIHRoZSBkcmF3IGZ1bmN0aW9uIHRoYXQgd2FzIHByb3ZpZGVkIHRvIHN0YXJ0UmVuZGVyTG9vcC5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiAvLyBNYW51YWwgZnJhbWUgcmVuZGVyaW5nXG4gICAqIHBpcGVsaW5lLmRyYXcoKTtcbiAgICogYGBgXG4gICAqL1xuICBkcmF3KCkge1xuICAgIHRoaXMuX191cGRhdGVSZW5kZXJUYXJnZXRzRm9yTXVsdGlWaWV3TW9kZUNoYW5nZSgpO1xuICAgIHRoaXMuX19wcmVwYXJlVGVtcG9yYWxBQUZyYW1lKCk7XG4gICAgdGhpcy5fX2RyYXdGdW5jISh0aGlzLl9fZnJhbWUhKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgaXMgZW5hYmxlZCAocmVxdWVzdGVkIGluIHNldHVwIGFuZCBzdXBwb3J0ZWQgYnkgdGhlIGN1cnJlbnQgcmVuZGVyIHRhcmdldHMpLlxuICAgKi9cbiAgZ2V0IGlzVGVtcG9yYWxBQSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX3RlbXBvcmFsQUEgIT0gbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBEaXNjYXJkcyB0aGUgYWNjdW11bGF0ZWQgaGlzdG9yeSBvZiB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nLCBzbyB0aGF0IHRoZSBuZXh0IGZyYW1lIGRvZXMgbm90IGJsZW5kIHdpdGggdGhlXG4gICAqIHByZXZpb3VzIGZyYW1lcy4gQ2FsbCBpdCB3aGVuIHRoZSB2aWV3IGNoYW5nZXMgZGlzY29udGludW91c2x5IChlLmcuIGEgY2FtZXJhIGN1dCkuXG4gICAqL1xuICByZXNldFRlbXBvcmFsQUFIaXN0b3J5KCkge1xuICAgIHRoaXMuX190ZW1wb3JhbEFBPy5yZXNldEhpc3RvcnkoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgd2VpZ2h0IG9mIHRoZSBjdXJyZW50IGZyYW1lIGluIHRoZSB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nIGJsZW5kIGZvciBwaXhlbHMgdGhhdCBtb3ZlIGJ5IGEgcGl4ZWwgcGVyIGZyYW1lXG4gICAqIG9yIG1vcmUgKDAtMSwgZGVmYXVsdCAwLjEpLiBMYXJnZXIgdmFsdWVzIHJlYWN0IGZhc3RlciB0byBjaGFuZ2VzIGFuZCBzbW9vdGggbGVzcy5cbiAgICovXG4gIHNldCB0ZW1wb3JhbEFBQ3VycmVudEZyYW1lV2VpZ2h0KHdlaWdodDogbnVtYmVyKSB7XG4gICAgaWYgKHRoaXMuX190ZW1wb3JhbEFBICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX190ZW1wb3JhbEFBLmN1cnJlbnRGcmFtZVdlaWdodCA9IHdlaWdodDtcbiAgICB9XG4gIH1cblxuICBnZXQgdGVtcG9yYWxBQUN1cnJlbnRGcmFtZVdlaWdodCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fdGVtcG9yYWxBQT8uY3VycmVudEZyYW1lV2VpZ2h0ID8/IDAuMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgd2VpZ2h0IG9mIHRoZSBjdXJyZW50IGZyYW1lIGluIHRoZSB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nIGJsZW5kIGZvciBwaXhlbHMgdGhhdCBkbyBub3QgbW92ZSAoMC0xLCBkZWZhdWx0XG4gICAqIDAuMDQpLiBTbWFsbGVyIHZhbHVlcyBhdmVyYWdlIG1vcmUgZnJhbWVzIG9mIHRoZSBqaXR0ZXIgc2VxdWVuY2UsIHdoaWNoIHN0ZWFkaWVzIHRoZSBlZGdlcyBvZiBzdGlsbCBpbWFnZXM7XG4gICAqIHNsb3dlciBwaXhlbHMgaW50ZXJwb2xhdGUgYmV0d2VlbiB0aGlzIHdlaWdodCBhbmQge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS50ZW1wb3JhbEFBQ3VycmVudEZyYW1lV2VpZ2h0fS5cbiAgICovXG4gIHNldCB0ZW1wb3JhbEFBU3RhdGljRnJhbWVXZWlnaHQod2VpZ2h0OiBudW1iZXIpIHtcbiAgICBpZiAodGhpcy5fX3RlbXBvcmFsQUEgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3RlbXBvcmFsQUEuc3RhdGljRnJhbWVXZWlnaHQgPSB3ZWlnaHQ7XG4gICAgfVxuICB9XG5cbiAgZ2V0IHRlbXBvcmFsQUFTdGF0aWNGcmFtZVdlaWdodCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fdGVtcG9yYWxBQT8uc3RhdGljRnJhbWVXZWlnaHQgPz8gMC4wNDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBzaXplIG9mIHRoZSB2YXJpYW5jZSBjbGlwcGluZyBib3ggb2YgdGhlIHRlbXBvcmFsIGFudGktYWxpYXNpbmcgaGlzdG9yeSBpbiBzdGFuZGFyZCBkZXZpYXRpb25zXG4gICAqIChkZWZhdWx0IDEpLiBBIGxhcmdlIHZhbHVlIGVmZmVjdGl2ZWx5IGRpc2FibGVzIHRoZSBjbGlwcGluZywgd2hpY2ggbWFrZXMgd3JvbmcgbW90aW9uIHZlY3RvcnMgdmlzaWJsZSBhc1xuICAgKiB0cmFpbHMuIEZvciBkZWJ1Z2dpbmcuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3NldFRlbXBvcmFsQUFWYXJpYW5jZUNsaXBHYW1tYShnYW1tYTogbnVtYmVyKSB7XG4gICAgaWYgKHRoaXMuX190ZW1wb3JhbEFBICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX190ZW1wb3JhbEFBLnZhcmlhbmNlQ2xpcEdhbW1hID0gZ2FtbWE7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEppdHRlcnMgdGhlIGNhbWVyYSBhbmQga2VlcHMgdGhlIHByZXZpb3VzIGZyYW1lIHN0YXRlIGZvciB0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nLiBSdW5zIGJlZm9yZSBFbmdpbmUucHJvY2Vzcy5cbiAgICovXG4gIHByaXZhdGUgX19wcmVwYXJlVGVtcG9yYWxBQUZyYW1lKCkge1xuICAgIGlmICh0aGlzLl9fdGVtcG9yYWxBQSA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHJlbmRlclBhc3NlcyA9IHRoaXMuX19leHByZXNzaW9ucy5mbGF0TWFwKGV4cHJlc3Npb24gPT4gZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpO1xuICAgIHRoaXMuX190ZW1wb3JhbEFBLnByZXBhcmVGcmFtZShfZ2V0VGVtcG9yYWxBQUNhbWVyYSh0aGlzLl9fZW5naW5lLCByZW5kZXJQYXNzZXMpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXF1ZXN0cyBhIHJlZnJlc2ggb2YgdGhlIHNoYWRvdyBtYXAgZXhwcmVzc2lvbnMgb24gdGhlIG5leHQgZnJhbWUuXG4gICAqIFRoaXMgaXMgdXNlZnVsIHdoZW4gbWF0ZXJpYWxzIHdpdGggc2hhZG93IHN1cHBvcnQgaGF2ZSBiZWVuIGNoYW5nZWQgb3IgYWRkZWRcbiAgICogKGUuZy4sIGFwcGx5aW5nIGEgc2hhZGVyIHdpdGggQ2xhc3NpY1NoYWRlciBub2RlKS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogV2hlbiBhIG5ldyBtYXRlcmlhbCB3aXRoIHNoYWRvdyBzdXBwb3J0IGlzIGFwcGxpZWQsIHRoaXMgbWV0aG9kIHNob3VsZCBiZSBjYWxsZWRcbiAgICogdG8gZW5zdXJlIHRoZSBzaGFkb3cgdGV4dHVyZXMgYXJlIHByb3Blcmx5IHNldCBvbiB0aGUgbmV3IG1hdGVyaWFsLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIEFmdGVyIGNoYW5naW5nIGEgbWF0ZXJpYWwgdG8gb25lIHdpdGggc2hhZG93IHN1cHBvcnRcbiAgICogcGlwZWxpbmUuc2V0TmVlZHNTaGFkb3dNYXBSZWZyZXNoKCk7XG4gICAqIGBgYFxuICAgKi9cbiAgc2V0TmVlZHNTaGFkb3dNYXBSZWZyZXNoKCkge1xuICAgIHRoaXMuX19zaGFkb3dTeXN0ZW0/LnNldE5lZWRzUmVmcmVzaCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlc2l6ZXMgdGhlIHJlbmRlcmluZyBwaXBlbGluZSB0byBtYXRjaCBuZXcgY2FudmFzIGRpbWVuc2lvbnMuXG4gICAqXG4gICAqIEBwYXJhbSB3aWR0aCAtIE5ldyB3aWR0aCBvZiB0aGUgcmVuZGVyaW5nIGNhbnZhc1xuICAgKiBAcGFyYW0gaGVpZ2h0IC0gTmV3IGhlaWdodCBvZiB0aGUgcmVuZGVyaW5nIGNhbnZhc1xuICAgKiBAcmV0dXJucyBBIFJlc3VsdCBpbmRpY2F0aW5nIHN1Y2Nlc3Mgb3IgZmFpbHVyZSBvZiB0aGUgcmVzaXplIG9wZXJhdGlvblxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIGNhbnZhcyByZXNpemluZyBieSBkZXN0cm95aW5nIGV4aXN0aW5nIHJlc291cmNlcyBhbmQgcmVjcmVhdGluZ1xuICAgKiB0aGVtIHdpdGggdGhlIG5ldyBkaW1lbnNpb25zLiBJdCBhdXRvbWF0aWNhbGx5IGhhbmRsZXMgV2ViWFIgY2FudmFzIHNpemluZyB3aGVuXG4gICAqIGluIFZSIG1vZGUuXG4gICAqXG4gICAqIFRoZSBtZXRob2QgcHJlc2VydmVzIGFsbCBjdXJyZW50IHBpcGVsaW5lIHNldHRpbmdzIChzaGFkb3csIGJsb29tLCBldGMuKSBkdXJpbmcgcmVzaXplLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdyZXNpemUnLCAoKSA9PiB7XG4gICAqICAgY29uc3QgcmVzdWx0ID0gcGlwZWxpbmUucmVzaXplKHdpbmRvdy5pbm5lcldpZHRoLCB3aW5kb3cuaW5uZXJIZWlnaHQpO1xuICAgKiAgIGlmIChyZXN1bHQuaXNFcnIoKSkge1xuICAgKiAgICAgY29uc29sZS5lcnJvcignUmVzaXplIGZhaWxlZDonLCByZXN1bHQuZ2V0RXJyKCkpO1xuICAgKiAgIH1cbiAgICogfSk7XG4gICAqIGBgYFxuICAgKi9cbiAgcmVzaXplKHdpZHRoOiBTaXplLCBoZWlnaHQ6IFNpemUpIHtcbiAgICBpZiAodGhpcy5fX2ZyYW1lID09IG51bGwpIHtcbiAgICAgIHJldHVybiBuZXcgRXJyKHtcbiAgICAgICAgbWVzc2FnZTogJ25vdCBpbml0aWFsaXplZC4nLFxuICAgICAgICBlcnJvcjogdW5kZWZpbmVkLFxuICAgICAgfSk7XG4gICAgfVxuICAgIC8vIFJlYWQgb24gdXNlOiB0aGUgWFIgc3VwcG9ydCBtYXkgYmUgZW5hYmxlZCBhZnRlciB0aGUgcGlwZWxpbmUgd2FzIHNldCB1cCAoZW5naW5lLmVuYWJsZVhSKCkpLlxuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgaWYgKElzLmV4aXN0KHdlYlhSU3lzdGVtKSAmJiB3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUpIHtcbiAgICAgIHdpZHRoID0gd2ViWFJTeXN0ZW0uZ2V0Q2FudmFzV2lkdGhGb3JWcigpO1xuICAgICAgaGVpZ2h0ID0gd2ViWFJTeXN0ZW0uZ2V0Q2FudmFzSGVpZ2h0Rm9yVnIoKTtcbiAgICB9XG5cbiAgICBpZiAod2lkdGggPD0gMCB8fCBoZWlnaHQgPD0gMCkge1xuICAgICAgbGV0IGZhbGxiYWNrV2lkdGggPSB0aGlzLl9fd2lkdGg7XG4gICAgICBsZXQgZmFsbGJhY2tIZWlnaHQgPSB0aGlzLl9faGVpZ2h0O1xuICAgICAgaWYgKGZhbGxiYWNrV2lkdGggPD0gMCB8fCBmYWxsYmFja0hlaWdodCA8PSAwKSB7XG4gICAgICAgIGNvbnN0IFtjdXJyZW50V2lkdGgsIGN1cnJlbnRIZWlnaHRdID0gdGhpcy5fX2VuZ2luZS5nZXRDYW52YXNTaXplKCk7XG4gICAgICAgIGZhbGxiYWNrV2lkdGggPSBjdXJyZW50V2lkdGg7XG4gICAgICAgIGZhbGxiYWNrSGVpZ2h0ID0gY3VycmVudEhlaWdodDtcbiAgICAgIH1cbiAgICAgIGlmIChmYWxsYmFja1dpZHRoIDw9IDAgfHwgZmFsbGJhY2tIZWlnaHQgPD0gMCkge1xuICAgICAgICBmYWxsYmFja1dpZHRoID0gMTtcbiAgICAgICAgZmFsbGJhY2tIZWlnaHQgPSAxO1xuICAgICAgfVxuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihcbiAgICAgICAgYEZvcndhcmRSZW5kZXJQaXBlbGluZS5yZXNpemUgcmVjZWl2ZWQgbm9uLXBvc2l0aXZlIGRpbWVuc2lvbnMgKCR7d2lkdGh9eCR7aGVpZ2h0fSkuIEZhbGxpbmcgYmFjayB0byAke2ZhbGxiYWNrV2lkdGh9eCR7ZmFsbGJhY2tIZWlnaHR9LmBcbiAgICAgICk7XG4gICAgICB3aWR0aCA9IGZhbGxiYWNrV2lkdGg7XG4gICAgICBoZWlnaHQgPSBmYWxsYmFja0hlaWdodDtcbiAgICB9XG5cbiAgICAvLyBQcmVzZXJ2ZSByYXltYXJjaGluZyBtYXRlcmlhbCBiZWZvcmUgZGVzdHJveWluZyByZXNvdXJjZXNcbiAgICBjb25zdCBzYXZlZFJheW1hcmNoaW5nTWF0ZXJpYWwgPSB0aGlzLmdldFJheW1hcmNoaW5nTWF0ZXJpYWwoKTtcblxuICAgIHRoaXMuX19lbmdpbmUucmVzaXplQ2FudmFzKHdpZHRoLCBoZWlnaHQpO1xuXG4gICAgdGhpcy5fX2Rlc3Ryb3lSZXNvdXJjZXMoKTtcbiAgICB0aGlzLnNldHVwKHdpZHRoLCBoZWlnaHQsIHtcbiAgICAgIGlzU2hhZG93OiB0aGlzLl9faXNTaGFkb3csXG4gICAgICBpc0Jsb29tOiB0aGlzLl9faXNCbG9vbSxcbiAgICAgIHNoYWRvd01hcFNpemU6IHRoaXMuX19zaGFkb3dNYXBTaXplLFxuICAgICAgaXNTaW1wbGU6IHRoaXMuX19pc1NpbXBsZSxcbiAgICAgIGlzVGVtcG9yYWxBQTogdGhpcy5fX2lzVGVtcG9yYWxBQSxcbiAgICB9KTtcblxuICAgIC8vIFJlc3RvcmUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgYWZ0ZXIgc2V0dXBcbiAgICBpZiAoc2F2ZWRSYXltYXJjaGluZ01hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIHRoaXMuc2V0UmF5bWFyY2hpbmdNYXRlcmlhbChzYXZlZFJheW1hcmNoaW5nTWF0ZXJpYWwpO1xuICAgIH1cblxuICAgIHJldHVybiBuZXcgT2soKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBJQkwgKEltYWdlLUJhc2VkIExpZ2h0aW5nKSBjdWJlIHRleHR1cmVzIGZvciByZWFsaXN0aWMgbGlnaHRpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBkaWZmdXNlIC0gRGlmZnVzZSBJQkwgY3ViZSB0ZXh0dXJlIGZvciBhbWJpZW50IGxpZ2h0aW5nXG4gICAqIEBwYXJhbSBzcGVjdWxhciAtIFNwZWN1bGFyIElCTCBjdWJlIHRleHR1cmUgZm9yIHJlZmxlY3Rpb25zXG4gICAqIEBwYXJhbSBzaGVlbiAtIE9wdGlvbmFsIHNoZWVuIElCTCBjdWJlIHRleHR1cmUgZm9yIGZhYnJpYy1saWtlIG1hdGVyaWFsc1xuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBJQkwgdGV4dHVyZXMgcHJvdmlkZSByZWFsaXN0aWMgbGlnaHRpbmcgYnkgdXNpbmcgcHJlLWNvbXB1dGVkIGVudmlyb25tZW50IG1hcHMuXG4gICAqIFRoZSBkaWZmdXNlIHRleHR1cmUgcHJvdmlkZXMgYW1iaWVudCBsaWdodGluZywgd2hpbGUgdGhlIHNwZWN1bGFyIHRleHR1cmUgcHJvdmlkZXNcbiAgICogcmVmbGVjdGlvbnMgYW5kIHNwZWN1bGFyIGhpZ2hsaWdodHMuXG4gICAqXG4gICAqIFRoZSBzaGVlbiB0ZXh0dXJlIGlzIG9wdGlvbmFsIGFuZCB1c2VkIGZvciBtYXRlcmlhbHMgd2l0aCBmYWJyaWMtbGlrZSBwcm9wZXJ0aWVzLiBPbWl0dGluZyBpdCBjbGVhcnNcbiAgICogYSBwcmV2aW91c2x5IHNldCBzaGVlbiB0ZXh0dXJlLCBzbyBzd2l0Y2hpbmcgdG8gYW4gSUJMIHdpdGhvdXQgc2hlZW4gZmFsbHMgYmFjayB0byB0aGUgc3BlY3VsYXIgY3ViZS5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCBkaWZmdXNlQ3ViZSA9IG5ldyBSbi5DdWJlVGV4dHVyZSgpO1xuICAgKiBkaWZmdXNlQ3ViZS5iYXNlVXJpVG9Mb2FkID0gJy4vYXNzZXRzL2libC9kaWZmdXNlL2RpZmZ1c2UnO1xuICAgKiBkaWZmdXNlQ3ViZS5oZHJpRm9ybWF0ID0gUm4uSGRyaUZvcm1hdC5SR0JFX1BORztcbiAgICpcbiAgICogY29uc3Qgc3BlY3VsYXJDdWJlID0gbmV3IFJuLkN1YmVUZXh0dXJlKCk7XG4gICAqIHNwZWN1bGFyQ3ViZS5iYXNlVXJpVG9Mb2FkID0gJy4vYXNzZXRzL2libC9zcGVjdWxhci9zcGVjdWxhcic7XG4gICAqIHNwZWN1bGFyQ3ViZS5oZHJpRm9ybWF0ID0gUm4uSGRyaUZvcm1hdC5SR0JFX1BORztcbiAgICogc3BlY3VsYXJDdWJlLm1pcG1hcExldmVsTnVtYmVyID0gMTA7XG4gICAqXG4gICAqIHBpcGVsaW5lLnNldElCTFRleHR1cmVzKGRpZmZ1c2VDdWJlLCBzcGVjdWxhckN1YmUpO1xuICAgKiBgYGBcbiAgICovXG4gIHNldElCTFRleHR1cmVzKGRpZmZ1c2U6IEN1YmVUZXh0dXJlLCBzcGVjdWxhcjogQ3ViZVRleHR1cmUsIHNoZWVuPzogQ3ViZVRleHR1cmUpIHtcbiAgICB0aGlzLl9fZGlmZnVzZUN1YmVUZXh0dXJlID0gZGlmZnVzZTtcbiAgICB0aGlzLl9fc3BlY3VsYXJDdWJlVGV4dHVyZSA9IHNwZWN1bGFyO1xuICAgIHRoaXMuX19zaGVlbkN1YmVUZXh0dXJlID0gc2hlZW47XG4gICAgdGhpcy5fX3NldElibElubmVyKCk7XG4gICAgdGhpcy5fX3NldElibElubmVyRm9yVHJhbnNwYXJlbnRPbmx5KCk7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nLmFwcGx5SWJsKCk7XG5cbiAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGluaXRpYWwgZXhwcmVzc2lvbiB1c2VkIGZvciBidWZmZXIgY2xlYXJpbmcgYW5kIHNldHVwLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaW5pdGlhbCBleHByZXNzaW9uLCBvciB1bmRlZmluZWQgaWYgbm90IGF2YWlsYWJsZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgaW5pdGlhbCBleHByZXNzaW9uIGlzIGF1dG9tYXRpY2FsbHkgY3JlYXRlZCBkdXJpbmcgc2V0dXAgYW5kIGhhbmRsZXNcbiAgICogY2xlYXJpbmcgb2YgY29sb3IgYW5kIGRlcHRoIGJ1ZmZlcnMgYmVmb3JlIG1haW4gcmVuZGVyaW5nIGJlZ2lucy5cbiAgICovXG4gIGdldEluaXRpYWxFeHByZXNzaW9uKCk6IEV4cHJlc3Npb24gfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9faW5pdGlhbEV4cHJlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgbWF0ZXJpYWwgdXNlZCB0byBkcmF3IHRoZSBzY3JlZW4tc3BhY2UgYmFja2dyb3VuZC5cbiAgICpcbiAgICogVGhlIG1hdGVyaWFsIGlzIHJlbmRlcmVkIGJ5IGEgYnVmZmVyLWxlc3MgZnVsbC1zY3JlZW4gcGFzcyAodHlwaWNhbGx5IGNyZWF0ZWQgd2l0aFxuICAgKiBgY3JlYXRlRW52Q29uc3RhbnRTY3JlZW5TcGFjZU1hdGVyaWFsYCkgYmVmb3JlIHRoZSBzaGFkb3csIHJheW1hcmNoaW5nIGFuZCBvcGFxdWVcbiAgICogZXhwcmVzc2lvbnMuIFRoZSBwYXNzIGhhcyBkZXB0aCB0ZXN0IGFuZCBkZXB0aCB3cml0ZSBkaXNhYmxlZCwgc28gdGhlIGJhY2tncm91bmRcbiAgICogbmV2ZXIgb2NjbHVkZXMgc2NlbmUgb2JqZWN0cyBhbmQgZG9lcyBub3QgZGVwZW5kIG9uIHRoZSBjYW1lcmEncyBuZWFyIC8gZmFyIHBsYW5lcyxcbiAgICogZnJ1c3R1bSBjdWxsaW5nIG9yIGFueSBtZXNoIHNjYWxlLlxuICAgKlxuICAgKiBUaGUgbWF0ZXJpYWwgY2FuIGJlIHNldCBiZWZvcmUgb3IgYWZ0ZXIgYHNldHVwKClgLiBDYWxsIHtAbGluayByZW1vdmVCYWNrZ3JvdW5kTWF0ZXJpYWx9XG4gICAqIHRvIHN0b3AgZHJhd2luZyB0aGUgYmFja2dyb3VuZC5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIGJhY2tncm91bmQgbWF0ZXJpYWxcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHNcbiAgICogY29uc3QgYmFja2dyb3VuZE1hdGVyaWFsID0gUm4uTWF0ZXJpYWxIZWxwZXIuY3JlYXRlRW52Q29uc3RhbnRTY3JlZW5TcGFjZU1hdGVyaWFsKGVuZ2luZSk7XG4gICAqIGJhY2tncm91bmRNYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKCdjb2xvckVudlRleHR1cmUnLCBlbnZpcm9ubWVudEN1YmVUZXh0dXJlLCBzYW1wbGVyKTtcbiAgICogcGlwZWxpbmUuc2V0QmFja2dyb3VuZE1hdGVyaWFsKGJhY2tncm91bmRNYXRlcmlhbCk7XG4gICAqIGBgYFxuICAgKi9cbiAgcHVibGljIHNldEJhY2tncm91bmRNYXRlcmlhbChtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICB0aGlzLl9fYmFja2dyb3VuZE1hdGVyaWFsID0gbWF0ZXJpYWw7XG4gICAgdGhpcy5fX2JhY2tncm91bmRSZW5kZXJQYXNzPy5zZXRCdWZmZXJMZXNzRnVsbFNjcmVlblJlbmRlcmluZyhtYXRlcmlhbCk7XG4gICAgaWYgKHRoaXMuX19mcmFtZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYXRlcmlhbCB1c2VkIHRvIGRyYXcgdGhlIHNjcmVlbi1zcGFjZSBiYWNrZ3JvdW5kLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgYmFja2dyb3VuZCBtYXRlcmlhbCwgb3IgdW5kZWZpbmVkIHdoZW4gbm8gYmFja2dyb3VuZCBpcyBkcmF3blxuICAgKi9cbiAgcHVibGljIGdldEJhY2tncm91bmRNYXRlcmlhbCgpOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19iYWNrZ3JvdW5kTWF0ZXJpYWw7XG4gIH1cblxuICAvKipcbiAgICogU3RvcHMgZHJhd2luZyB0aGUgc2NyZWVuLXNwYWNlIGJhY2tncm91bmQuXG4gICAqXG4gICAqIFRoZSBtYXRlcmlhbCBpdHNlbGYgaXMgbm90IGRlc3Ryb3llZDsgdGhlIGNhbGxlciBrZWVwcyBvd25lcnNoaXAgb2YgaXQuXG4gICAqL1xuICBwdWJsaWMgcmVtb3ZlQmFja2dyb3VuZE1hdGVyaWFsKCkge1xuICAgIHRoaXMuX19iYWNrZ3JvdW5kTWF0ZXJpYWwgPSB1bmRlZmluZWQ7XG4gICAgaWYgKHRoaXMuX19mcmFtZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB0b25lIG1hcHBpbmcgZXhwcmVzc2lvbiB1c2VkIGZvciBIRFIgdG8gTERSIGNvbnZlcnNpb24uXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSB0b25lIG1hcHBpbmcgZXhwcmVzc2lvbiwgb3IgdW5kZWZpbmVkIGlmIG5vdCBhdmFpbGFibGVcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhlIHRvbmUgbWFwcGluZyBleHByZXNzaW9uIGlzIGNyZWF0ZWQgZHVyaW5nIHNldHVwIHdoZW4gbm90IGluIHNpbXBsZSBtb2RlLlxuICAgKiBJdCBoYW5kbGVzIHRoZSBjb252ZXJzaW9uIGZyb20gaGlnaCBkeW5hbWljIHJhbmdlIHJlbmRlcmluZyB0byBsb3cgZHluYW1pYyByYW5nZVxuICAgKiBvdXRwdXQgc3VpdGFibGUgZm9yIGRpc3BsYXkgZGV2aWNlcy5cbiAgICovXG4gIGdldFRvbmVNYXBwaW5nRXhwcmVzc2lvbigpOiBFeHByZXNzaW9uIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3RvbmVNYXBwaW5nRXhwcmVzc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjb250cmlidXRpb24gZmFjdG9yIGZvciBkaWZmdXNlIElCTCBsaWdodGluZy5cbiAgICpcbiAgICogQHBhcmFtIHZhbHVlIC0gQ29udHJpYnV0aW9uIGZhY3RvciAoMC4wIHRvIDEuMCBvciBoaWdoZXIgZm9yIG92ZXItZXhwb3N1cmUgZWZmZWN0cylcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgY29udHJvbHMgaG93IG11Y2ggdGhlIGRpZmZ1c2UgSUJMIHRleHR1cmUgY29udHJpYnV0ZXMgdG8gdGhlIGZpbmFsIGxpZ2h0aW5nLlxuICAgKiBBIHZhbHVlIG9mIDAuMCBkaXNhYmxlcyBkaWZmdXNlIElCTCwgd2hpbGUgMS4wIHByb3ZpZGVzIGZ1bGwgY29udHJpYnV0aW9uLlxuICAgKiBWYWx1ZXMgZ3JlYXRlciB0aGFuIDEuMCBjYW4gYmUgdXNlZCBmb3IgYXJ0aXN0aWMgb3Zlci1leHBvc3VyZSBlZmZlY3RzLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIFJlZHVjZSBhbWJpZW50IGxpZ2h0aW5nXG4gICAqIHBpcGVsaW5lLnNldERpZmZ1c2VJQkxDb250cmlidXRpb24oMC41KTtcbiAgICpcbiAgICogLy8gRGlzYWJsZSBkaWZmdXNlIElCTFxuICAgKiBwaXBlbGluZS5zZXREaWZmdXNlSUJMQ29udHJpYnV0aW9uKDAuMCk7XG4gICAqXG4gICAqIC8vIE92ZXItZXhwb3NlIGZvciBhcnRpc3RpYyBlZmZlY3RcbiAgICogcGlwZWxpbmUuc2V0RGlmZnVzZUlCTENvbnRyaWJ1dGlvbigyLjApO1xuICAgKiBgYGBcbiAgICovXG4gIHNldERpZmZ1c2VJQkxDb250cmlidXRpb24odmFsdWU6IG51bWJlcikge1xuICAgIHRoaXMuX19kaWZmdXNlSWJsQ29udHJpYnV0aW9uID0gdmFsdWU7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nLmFwcGx5SWJsKCk7XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIHRoaXMuX19leHByZXNzaW9ucykge1xuICAgICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJlbmRlclBhc3MuZW50aXRpZXMpIHtcbiAgICAgICAgICBjb25zdCBtZXNoUmVuZGVyZXJDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXIoKTtcbiAgICAgICAgICBpZiAoSXMuZXhpc3QobWVzaFJlbmRlcmVyQ29tcG9uZW50KSkge1xuICAgICAgICAgICAgbWVzaFJlbmRlcmVyQ29tcG9uZW50LmRpZmZ1c2VDdWJlTWFwQ29udHJpYnV0aW9uID0gdmFsdWU7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3QgZXhwcmVzc2lvbiBvZiB0aGlzLl9fdHJhbnNwYXJlbnRPbmx5RXhwcmVzc2lvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgcmVuZGVyUGFzcyBvZiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiByZW5kZXJQYXNzLmVudGl0aWVzKSB7XG4gICAgICAgICAgY29uc3QgbWVzaFJlbmRlcmVyQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaFJlbmRlcmVyKCk7XG4gICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2hSZW5kZXJlckNvbXBvbmVudCkpIHtcbiAgICAgICAgICAgIG1lc2hSZW5kZXJlckNvbXBvbmVudC5kaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbiA9IHZhbHVlO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjb250cmlidXRpb24gZmFjdG9yIGZvciBzcGVjdWxhciBJQkwgcmVmbGVjdGlvbnMuXG4gICAqXG4gICAqIEBwYXJhbSB2YWx1ZSAtIENvbnRyaWJ1dGlvbiBmYWN0b3IgKDAuMCB0byAxLjAgb3IgaGlnaGVyIGZvciBvdmVyLWV4cG9zdXJlIGVmZmVjdHMpXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGNvbnRyb2xzIGhvdyBtdWNoIHRoZSBzcGVjdWxhciBJQkwgdGV4dHVyZSBjb250cmlidXRlcyB0byByZWZsZWN0aW9uc1xuICAgKiBhbmQgc3BlY3VsYXIgaGlnaGxpZ2h0cy4gQSB2YWx1ZSBvZiAwLjAgZGlzYWJsZXMgc3BlY3VsYXIgSUJMLCB3aGlsZSAxLjAgcHJvdmlkZXNcbiAgICogZnVsbCBjb250cmlidXRpb24uIFZhbHVlcyBncmVhdGVyIHRoYW4gMS4wIGNhbiBjcmVhdGUgb3Zlci1leHBvc2VkIHJlZmxlY3Rpb25zLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIFN1YnRsZSByZWZsZWN0aW9uc1xuICAgKiBwaXBlbGluZS5zZXRTcGVjdWxhcklCTENvbnRyaWJ1dGlvbigwLjMpO1xuICAgKlxuICAgKiAvLyBObyByZWZsZWN0aW9uc1xuICAgKiBwaXBlbGluZS5zZXRTcGVjdWxhcklCTENvbnRyaWJ1dGlvbigwLjApO1xuICAgKlxuICAgKiAvLyBFbmhhbmNlZCByZWZsZWN0aW9uc1xuICAgKiBwaXBlbGluZS5zZXRTcGVjdWxhcklCTENvbnRyaWJ1dGlvbigxLjUpO1xuICAgKiBgYGBcbiAgICovXG4gIHNldFNwZWN1bGFySUJMQ29udHJpYnV0aW9uKHZhbHVlOiBudW1iZXIpIHtcbiAgICB0aGlzLl9fc3BlY3VsYXJJYmxDb250cmlidXRpb24gPSB2YWx1ZTtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmcuYXBwbHlJYmwoKTtcbiAgICBmb3IgKGNvbnN0IGV4cHJlc3Npb24gb2YgdGhpcy5fX2V4cHJlc3Npb25zKSB7XG4gICAgICBmb3IgKGNvbnN0IHJlbmRlclBhc3Mgb2YgZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgZm9yIChjb25zdCBlbnRpdHkgb2YgcmVuZGVyUGFzcy5lbnRpdGllcykge1xuICAgICAgICAgIGNvbnN0IG1lc2hSZW5kZXJlckNvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldE1lc2hSZW5kZXJlcigpO1xuICAgICAgICAgIGlmIChJcy5leGlzdChtZXNoUmVuZGVyZXJDb21wb25lbnQpKSB7XG4gICAgICAgICAgICBtZXNoUmVuZGVyZXJDb21wb25lbnQuc3BlY3VsYXJDdWJlTWFwQ29udHJpYnV0aW9uID0gdmFsdWU7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3QgZXhwcmVzc2lvbiBvZiB0aGlzLl9fdHJhbnNwYXJlbnRPbmx5RXhwcmVzc2lvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgcmVuZGVyUGFzcyBvZiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiByZW5kZXJQYXNzLmVudGl0aWVzKSB7XG4gICAgICAgICAgY29uc3QgbWVzaFJlbmRlcmVyQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaFJlbmRlcmVyKCk7XG4gICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2hSZW5kZXJlckNvbXBvbmVudCkpIHtcbiAgICAgICAgICAgIG1lc2hSZW5kZXJlckNvbXBvbmVudC5zcGVjdWxhckN1YmVNYXBDb250cmlidXRpb24gPSB2YWx1ZTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcm90YXRpb24gb2YgdGhlIElCTCBlbnZpcm9ubWVudCBpbiByYWRpYW5zLlxuICAgKlxuICAgKiBAcGFyYW0gcmFkaWFuIC0gUm90YXRpb24gYW5nbGUgaW4gcmFkaWFuc1xuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBhbGxvd3Mgcm90YXRpbmcgdGhlIElCTCBlbnZpcm9ubWVudCB0byBtYXRjaCB0aGUgZGVzaXJlZCBsaWdodGluZ1xuICAgKiBkaXJlY3Rpb24uIFRoaXMgaXMgdXNlZnVsIHdoZW4gdGhlIElCTCBkb2Vzbid0IGFsaWduIHdpdGggdGhlIHNjZW5lJ3MgbGlnaHRpbmdcbiAgICogcmVxdWlyZW1lbnRzIG9yIGZvciBhcnRpc3RpYyBjb250cm9sIG92ZXIgdGhlIGVudmlyb25tZW50IGxpZ2h0aW5nLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIFJvdGF0ZSBJQkwgYnkgOTAgZGVncmVlc1xuICAgKiBwaXBlbGluZS5zZXRJQkxSb3RhdGlvbihNYXRoLlBJIC8gMik7XG4gICAqXG4gICAqIC8vIFJvdGF0ZSBJQkwgYnkgMTgwIGRlZ3JlZXNcbiAgICogcGlwZWxpbmUuc2V0SUJMUm90YXRpb24oTWF0aC5QSSk7XG4gICAqXG4gICAqIC8vIEFuaW1hdGUgSUJMIHJvdGF0aW9uXG4gICAqIGxldCByb3RhdGlvbiA9IDA7XG4gICAqIHNldEludGVydmFsKCgpID0+IHtcbiAgICogICByb3RhdGlvbiArPSAwLjAxO1xuICAgKiAgIHBpcGVsaW5lLnNldElCTFJvdGF0aW9uKHJvdGF0aW9uKTtcbiAgICogfSwgMTYpO1xuICAgKiBgYGBcbiAgICovXG4gIHNldElCTFJvdGF0aW9uKHJhZGlhbjogbnVtYmVyKSB7XG4gICAgdGhpcy5fX2libFJvdGF0aW9uID0gcmFkaWFuO1xuICAgIHRoaXMuX19yYXltYXJjaGluZy5hcHBseUlibCgpO1xuICAgIGZvciAoY29uc3QgZXhwcmVzc2lvbiBvZiB0aGlzLl9fZXhwcmVzc2lvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgcmVuZGVyUGFzcyBvZiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiByZW5kZXJQYXNzLmVudGl0aWVzKSB7XG4gICAgICAgICAgY29uc3QgbWVzaFJlbmRlcmVyQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaFJlbmRlcmVyKCk7XG4gICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2hSZW5kZXJlckNvbXBvbmVudCkpIHtcbiAgICAgICAgICAgIG1lc2hSZW5kZXJlckNvbXBvbmVudC5yb3RhdGlvbk9mQ3ViZU1hcCA9IHJhZGlhbjtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgbWV0aG9kIHRvIGNvbmZpZ3VyZSBleHByZXNzaW9ucyBmb3Igb3BhcXVlIGFuZCBibGVuZGVkIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHBhcmFtIGV4cHJlc3Npb25zIC0gQXJyYXkgb2YgZXhwcmVzc2lvbnMgdG8gY29uZmlndXJlXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gQ29uZmlndXJhdGlvbiBvcHRpb25zXG4gICAqIEBwYXJhbSBvcHRpb25zLmlzVHJhbnNtaXNzaW9uIC0gV2hldGhlciB0cmFuc21pc3Npb24gcmVuZGVyaW5nIGlzIGVuYWJsZWRcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0RXhwcmVzc2lvbnNJbm5lcihcbiAgICBleHByZXNzaW9uczogRXhwcmVzc2lvbltdLFxuICAgIG9wdGlvbnM6IHtcbiAgICAgIGlzVHJhbnNtaXNzaW9uOiBib29sZWFuO1xuICAgIH0gPSB7XG4gICAgICBpc1RyYW5zbWlzc2lvbjogdHJ1ZSxcbiAgICB9XG4gICkge1xuICAgIGZvciAoY29uc3QgZXhwcmVzc2lvbiBvZiBleHByZXNzaW9ucykge1xuICAgICAgZm9yIChjb25zdCBycCBvZiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICBycC5zZXRUb1JlbmRlck9wYXF1ZVByaW1pdGl2ZXModHJ1ZSk7XG4gICAgICAgIHJwLnNldFRvUmVuZGVyQmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcyh0cnVlKTtcbiAgICAgICAgcnAuc2V0VG9SZW5kZXJCbGVuZFdpdGhvdXRaV3JpdGVQcmltaXRpdmVzKHRydWUpO1xuICAgICAgICBpZiAob3B0aW9ucy5pc1RyYW5zbWlzc2lvbikge1xuICAgICAgICAgIC8vIGlmIG9wdGlvbnMuaXNUcmFuc21pc3Npb24gaXMgdHJ1ZSwgc2V0IHRvUmVuZGVyVHJhbnNwYXJlbnRQcmltaXRpdmVzIHRvIGZhbHNlLFxuICAgICAgICAgIC8vIGJlY2F1c2UgdHJhbnNwYXJlbnQgcHJpbWl0aXZlcyBhcmUgcmVuZGVyZWQgaW4gbGF0ZXIgZXhwcmVzc2lvbi5cbiAgICAgICAgICBycC5zZXRUb1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcyhmYWxzZSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgLy8gaWYgb3B0aW9ucy5pc1RyYW5zbWlzc2lvbiBpcyBmYWxzZSwgc2V0IHRvUmVuZGVyVHJhbnNwYXJlbnRQcmltaXRpdmVzIHRvIHRydWUuXG4gICAgICAgICAgLy8gYmVjYXVzZSB0cmFuc3BhcmVudCBwcmltaXRpdmVzIGFyZSByZW5kZXJlZCBpbiB0aGlzIGV4cHJlc3Npb24gYXMgd2VsbCBhcyBvcGFxdWUgcHJpbWl0aXZlcy5cbiAgICAgICAgICBycC5zZXRUb1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcyh0cnVlKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIGNsZWFyaW5nIGRlcHRoIGlzIGRvbmUgaW4gaW5pdGlhbCBleHByZXNzaW9uLiBzbyBubyBuZWVkIHRvIGNsZWFyIGRlcHRoIGluIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAgICAgIHJwLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IGZhbHNlO1xuICAgICAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgICAgIGNvbnN0IG1haW5GcmFtZUJ1ZmZlciA9IHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXIoKTtcbiAgICAgICAgICBpZiAobWFpbkZyYW1lQnVmZmVyICE9IG51bGwpIHtcbiAgICAgICAgICAgIHJwLnNldEZyYW1lYnVmZmVyKG1haW5GcmFtZUJ1ZmZlcik7XG4gICAgICAgICAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXNhYSAhPSBudWxsKSB7XG4gICAgICAgICAgICAgIHJwLnNldFJlc29sdmVGcmFtZWJ1ZmZlcih0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlISk7XG4gICAgICAgICAgICAgIHJwLnNldFJlc29sdmVGcmFtZWJ1ZmZlcjIodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSEpO1xuICAgICAgICAgICAgfSBlbHNlIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcgPT0gbnVsbCkge1xuICAgICAgICAgICAgICAvLyBObyBNU0FBICh0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nKTogdGhlIHJlbmRlciB0YXJnZXQgaXMgY29waWVkIGludG8gdGhlIGJhY2sgYnVmZmVyIHRoYXQgdGhlXG4gICAgICAgICAgICAgIC8vIHRyYW5zbWlzc2lvbiBwYXNzIHNhbXBsZXMuXG4gICAgICAgICAgICAgIHJwLnNldFJlc29sdmVGcmFtZWJ1ZmZlcih1bmRlZmluZWQpO1xuICAgICAgICAgICAgICBycC5zZXRSZXNvbHZlRnJhbWVidWZmZXIyKHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fZXhwcmVzc2lvbnMgPSBleHByZXNzaW9ucztcbiAgICB0aGlzLl9fc2V0SWJsSW5uZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdG8gY29uZmlndXJlIGV4cHJlc3Npb25zIHNwZWNpZmljYWxseSBmb3IgdHJhbnNwYXJlbnQgb2JqZWN0IHRyYW5zbWlzc2lvbi5cbiAgICpcbiAgICogQHBhcmFtIGV4cHJlc3Npb25zIC0gQXJyYXkgb2YgZXhwcmVzc2lvbnMgdG8gY29uZmlndXJlIGZvciB0cmFuc21pc3Npb25cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2Qgc2V0cyB1cCBleHByZXNzaW9ucyBmb3IgcmVuZGVyaW5nIHRyYW5zcGFyZW50IG9iamVjdHMgd2l0aCB0cmFuc21pc3Npb25cbiAgICogZWZmZWN0cyBsaWtlIGdsYXNzIGFuZCB3YXRlci4gSXQgY29uZmlndXJlcyBiYWNrIGJ1ZmZlciBhY2Nlc3MgZm9yIHJlZnJhY3Rpb24gZWZmZWN0cy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0VHJhbnNwYXJlbnRFeHByZXNzaW9uc0ZvclRyYW5zbWlzc2lvbihleHByZXNzaW9uczogRXhwcmVzc2lvbltdKSB7XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIGV4cHJlc3Npb25zKSB7XG4gICAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnbW9kZWxUcmFuc3BhcmVudEZvclRyYW5zbWlzc2lvbicsIHRydWUpO1xuICAgICAgZm9yIChjb25zdCBycCBvZiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICBycC5zZXRUb1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMoZmFsc2UpOyAvLyBub3QgdG8gcmVuZGVyIG9wYXF1ZSBwcmltaXRpdmVzIGluIHRyYW5zbWlzc2lvbiBleHByZXNzaW9uLlxuICAgICAgICBycC5zZXRUb1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcyh0cnVlKTtcbiAgICAgICAgcnAuc2V0VG9SZW5kZXJCbGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzKGZhbHNlKTtcbiAgICAgICAgcnAuc2V0VG9SZW5kZXJCbGVuZFdpdGhvdXRaV3JpdGVQcmltaXRpdmVzKGZhbHNlKTtcbiAgICAgICAgcnAudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgICAgIC8vIFRoaXMgY2xvbmUgZHJhd3MgdHJhbnNsdWNlbnQgcHJpbWl0aXZlcyBvdmVyIHRoZSBhbHJlYWR5IHJlbmRlcmVkIG1haW4gaW1hZ2UsIGFuZCBpdFxuICAgICAgICAvLyByZW5kZXJzIGludG8gdGhlIG1haW4gZnJhbWVidWZmZXIsIHNvIGNsZWFyaW5nIHRoZSBjb2xvciBidWZmZXIgaGVyZSB3b3VsZCB3aXBlIHRoZVxuICAgICAgICAvLyBtYWluIHBhc3MuIFRoZSBjbGVhciBmbGFncyBhcmUgaW5oZXJpdGVkIGZyb20gdGhlIGFwcGxpY2F0aW9uJ3MgcmVuZGVyIHBhc3MuXG4gICAgICAgIHJwLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAgICAgICAvLyBycC5pc0RlcHRoVGVzdCA9IGZhbHNlO1xuICAgICAgICAvLyBycC5kZXB0aFdyaXRlTWFzayA9IGZhbHNlO1xuICAgICAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgICAgIHJwLnNldEZyYW1lYnVmZmVyKHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXIoKSEpO1xuICAgICAgICAgIC8vIFdpdGhvdXQgTVNBQSwgdGhlIG1haW4gcmVuZGVyIHRhcmdldCBpcyB0aGUgcmVzb2x2ZSB0YXJnZXQgaXRzZWxmLlxuICAgICAgICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNc2FhICE9IG51bGwpIHtcbiAgICAgICAgICAgIHJwLnNldFJlc29sdmVGcmFtZWJ1ZmZlcih0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlKTtcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgcnAuc2V0UmVzb2x2ZUZyYW1lYnVmZmVyKHVuZGVmaW5lZCk7XG4gICAgICAgICAgfVxuICAgICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJwLmVudGl0aWVzKSB7XG4gICAgICAgICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2hDb21wb25lbnQpKSB7XG4gICAgICAgICAgICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgICAgICAgICAgIGlmIChJcy5leGlzdChtZXNoKSkge1xuICAgICAgICAgICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTsgaSsrKSB7XG4gICAgICAgICAgICAgICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgICAgICAgICAgICAgcHJpbWl0aXZlLm1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoXG4gICAgICAgICAgICAgICAgICAgICdiYWNrQnVmZmVyVGV4dHVyZScsXG4gICAgICAgICAgICAgICAgICAgIHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXJCYWNrQnVmZmVyKCkhLmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApISxcbiAgICAgICAgICAgICAgICAgICAgdGhpcy5fX3NhbXBsZXJGb3JCYWNrQnVmZmVyIVxuICAgICAgICAgICAgICAgICAgKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5fX3RyYW5zcGFyZW50T25seUV4cHJlc3Npb25zID0gZXhwcmVzc2lvbnM7XG4gICAgdGhpcy5fX3NldElibElubmVyRm9yVHJhbnNwYXJlbnRPbmx5KCk7XG4gIH1cblxuICAvKipcbiAgICogUmVmcmVzaGVzIHRoZSBiYWNrIGJ1ZmZlciB0ZXh0dXJlIG9uIGFsbCB0cmFuc3BhcmVudCBtYXRlcmlhbHMuXG4gICAqIFRoaXMgaXMgdXNlZnVsIHdoZW4gbWF0ZXJpYWxzIGFyZSBkeW5hbWljYWxseSBjaGFuZ2VkIGFuZCBuZWVkIHRvIGhhdmVcbiAgICogdGhlIGJhY2sgYnVmZmVyIHRleHR1cmUgcmUtYXBwbGllZCBmb3IgdHJhbnNtaXNzaW9uIHJlbmRlcmluZy5cbiAgICpcbiAgICogQ2FsbCB0aGlzIG1ldGhvZCBhZnRlciBjaGFuZ2luZyBtYXRlcmlhbHMgb24gZW50aXRpZXMgdGhhdCB1c2UgdHJhbnNtaXNzaW9uXG4gICAqIHRvIGVuc3VyZSB0aGUgYmFjayBidWZmZXIgdGV4dHVyZSBpcyBwcm9wZXJseSBzZXQuXG4gICAqL1xuICBwdWJsaWMgcmVmcmVzaEJhY2tCdWZmZXJUZXh0dXJlT25UcmFuc3BhcmVudE1hdGVyaWFscygpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGJhY2tCdWZmZXJUZXh0dXJlID0gdGhpcy5fX2dldE1haW5GcmFtZUJ1ZmZlckJhY2tCdWZmZXIoKT8uZ2V0Q29sb3JBdHRhY2hlZFJlbmRlclRhcmdldFRleHR1cmUoMCk7XG4gICAgY29uc3Qgc2FtcGxlciA9IHRoaXMuX19zYW1wbGVyRm9yQmFja0J1ZmZlcjtcbiAgICBpZiAoYmFja0J1ZmZlclRleHR1cmUgPT0gbnVsbCB8fCBzYW1wbGVyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIHRoaXMuX190cmFuc3BhcmVudE9ubHlFeHByZXNzaW9ucykge1xuICAgICAgZm9yIChjb25zdCBycCBvZiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiBycC5lbnRpdGllcykge1xuICAgICAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoKCk7XG4gICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2hDb21wb25lbnQpKSB7XG4gICAgICAgICAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2gpKSB7XG4gICAgICAgICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTsgaSsrKSB7XG4gICAgICAgICAgICAgICAgY29uc3QgcHJpbWl0aXZlID0gbWVzaC5nZXRQcmltaXRpdmVBdChpKTtcbiAgICAgICAgICAgICAgICBwcmltaXRpdmUubWF0ZXJpYWwuc2V0VGV4dHVyZVBhcmFtZXRlcignYmFja0J1ZmZlclRleHR1cmUnLCBiYWNrQnVmZmVyVGV4dHVyZSwgc2FtcGxlcik7XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhbmQgY29uZmlndXJlcyB0aGUgaW5pdGlhbCBleHByZXNzaW9uIGZvciBidWZmZXIgY2xlYXJpbmcuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIGluaXRpYWwgZXhwcmVzc2lvblxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXR1cEluaXRpYWxFeHByZXNzaW9uKCkge1xuICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgIGV4cHJlc3Npb24udHJ5VG9TZXRVbmlxdWVOYW1lKCdJbml0aWFsJywgdHJ1ZSk7XG5cbiAgICAvLyByZW5kZXIgcGFzcyB0byBjbGVhciBidWZmZXJzIG9mIHJlbmRlciB0ZXh0dXJlXG4gICAgY29uc3QgaW5pdGlhbFJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICBpbml0aWFsUmVuZGVyUGFzcy5jbGVhckNvbG9yID0gVmVjdG9yNC5mcm9tQ29weUFycmF5NChbMC4wLCAwLjAsIDAuMCwgMC4wXSk7XG4gICAgaW5pdGlhbFJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyID0gdHJ1ZTtcbiAgICBpbml0aWFsUmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgPSB0cnVlO1xuICAgIGluaXRpYWxSZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIgPSB0cnVlO1xuICAgIGluaXRpYWxSZW5kZXJQYXNzLnRyeVRvU2V0VW5pcXVlTmFtZSgnSW5pdGlhbFJlbmRlclBhc3MnLCB0cnVlKTtcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbaW5pdGlhbFJlbmRlclBhc3NdKTtcblxuICAgIC8vIHJlbmRlciBwYXNzIHRvIGNsZWFyIGJ1ZmZlcnMgb2YgZnJhbWVidWZmZXJcbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgY29uc3QgaW5pdGlhbFJlbmRlclBhc3NGb3JGcmFtZUJ1ZmZlciA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgICAgaW5pdGlhbFJlbmRlclBhc3NGb3JGcmFtZUJ1ZmZlci5jbGVhckNvbG9yID0gVmVjdG9yNC5mcm9tQ29weUFycmF5NChbMC4wLCAwLjAsIDAuMCwgMC4wXSk7XG4gICAgICBpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IHRydWU7XG4gICAgICBpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IHRydWU7XG4gICAgICBpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyLnNldEZyYW1lYnVmZmVyKHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXIoKSEpO1xuICAgICAgaW5pdGlhbFJlbmRlclBhc3NGb3JGcmFtZUJ1ZmZlci50cnlUb1NldFVuaXF1ZU5hbWUoJ0luaXRpYWxSZW5kZXJQYXNzRm9yRnJhbWVCdWZmZXInLCB0cnVlKTtcbiAgICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtpbml0aWFsUmVuZGVyUGFzc0ZvckZyYW1lQnVmZmVyXSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIGV4cHJlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyByZW5kZXIgdGFyZ2V0cyBhbmQgZnJhbWUgYnVmZmVycyBiYXNlZCBvbiBjYW52YXMgZGltZW5zaW9ucyBhbmQgV2ViWFIgc3VwcG9ydC5cbiAgICpcbiAgICogQHBhcmFtIGNhbnZhc1dpZHRoIC0gV2lkdGggb2YgdGhlIGNhbnZhc1xuICAgKiBAcGFyYW0gY2FudmFzSGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSBjYW52YXNcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgYXV0b21hdGljYWxseSBkZXRlY3RzIFdlYlhSIG11bHRpLXZpZXcgc3VwcG9ydCBhbmQgY3JlYXRlcyBhcHByb3ByaWF0ZVxuICAgKiByZW5kZXIgdGFyZ2V0cy4gRm9yIFZSLCBpdCBjcmVhdGVzIHRleHR1cmUgYXJyYXlzIGZvciBtdWx0aS12aWV3IHJlbmRlcmluZy5cbiAgICogRm9yIHJlZ3VsYXIgcmVuZGVyaW5nLCBpdCBjcmVhdGVzIE1TQUEgZnJhbWUgYnVmZmVycyB3aXRoIHJlc29sdmUgdGFyZ2V0cy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fY3JlYXRlUmVuZGVyVGFyZ2V0cyhjYW52YXNXaWR0aDogbnVtYmVyLCBjYW52YXNIZWlnaHQ6IG51bWJlcikge1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgY29uc3QgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGlmIChcbiAgICAgIElzLmV4aXN0KHdlYlhSU3lzdGVtKSAmJlxuICAgICAgd2ViWFJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmXG4gICAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5pc1N1cHBvcnRNdWx0aVZpZXdWUlJlbmRlcmluZyh0aGlzLl9fZW5naW5lKVxuICAgICkge1xuICAgICAgY29uc3QgZnJhbWVidWZmZXJNdWx0aVZpZXcgPSBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyVGV4dHVyZUFycmF5Rm9yTXVsdGlWaWV3KHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgd2lkdGg6IGNhbnZhc1dpZHRoIC8gMixcbiAgICAgICAgaGVpZ2h0OiBjYW52YXNIZWlnaHQsXG4gICAgICAgIGFycmF5TGVuZ3RoOiAyLFxuICAgICAgICBsZXZlbDogMCxcbiAgICAgICAgaW50ZXJuYWxGb3JtYXQ6IHRoaXMuX19pc0Jsb29tID8gVGV4dHVyZUZvcm1hdC5SMTFGX0cxMUZfQjEwRiA6IFRleHR1cmVGb3JtYXQuUkdCQTgsXG4gICAgICAgIGZvcm1hdDogdGhpcy5fX2lzQmxvb20gPyBQaXhlbEZvcm1hdC5SR0IgOiBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgICB0eXBlOiB0aGlzLl9faXNCbG9vbSA/IENvbXBvbmVudFR5cGUuRmxvYXQgOiBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZSxcbiAgICAgIH0pO1xuICAgICAgZnJhbWVidWZmZXJNdWx0aVZpZXcudHJ5VG9TZXRVbmlxdWVOYW1lKCdGcmFtZWJ1ZmZlclRhcmdldE9mVG9uZU1hcHBpbmdNdWx0aVZpZXcnLCB0cnVlKTtcbiAgICAgIGNvbnN0IGZyYW1lYnVmZmVyTXVsdGlWaWV3QmxpdCA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogY2FudmFzV2lkdGgsXG4gICAgICAgIGhlaWdodDogY2FudmFzSGVpZ2h0LFxuICAgICAgICB0ZXh0dXJlTnVtOiAxLFxuICAgICAgICB0ZXh0dXJlRm9ybWF0czogW3RoaXMuX19pc0Jsb29tID8gVGV4dHVyZUZvcm1hdC5SMTFGX0cxMUZfQjEwRiA6IFRleHR1cmVGb3JtYXQuUkdCQThdLFxuICAgICAgICBjcmVhdGVEZXB0aEJ1ZmZlcjogZmFsc2UsXG4gICAgICB9KTtcblxuICAgICAgZnJhbWVidWZmZXJNdWx0aVZpZXdCbGl0LnRyeVRvU2V0VW5pcXVlTmFtZSgnRnJhbWVidWZmZXJUYXJnZXRPZlRvbmVNYXBwaW5nTXVsdGlWaWV3QmxpdCcsIHRydWUpO1xuXG4gICAgICBjb25zdCBmcmFtZWJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyID0gUmVuZGVyYWJsZUhlbHBlci5jcmVhdGVGcmFtZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgIHdpZHRoOiBjYW52YXNXaWR0aCxcbiAgICAgICAgaGVpZ2h0OiBjYW52YXNIZWlnaHQsXG4gICAgICAgIHRleHR1cmVOdW06IDEsXG4gICAgICAgIHRleHR1cmVGb3JtYXRzOiBbdGhpcy5fX2lzQmxvb20gPyBUZXh0dXJlRm9ybWF0LlIxMUZfRzExRl9CMTBGIDogVGV4dHVyZUZvcm1hdC5SR0JBOF0sXG4gICAgICAgIGNyZWF0ZURlcHRoQnVmZmVyOiBmYWxzZSxcbiAgICAgIH0pO1xuICAgICAgZnJhbWVidWZmZXJNdWx0aVZpZXdCbGl0QmFja0J1ZmZlci50cnlUb1NldFVuaXF1ZU5hbWUoXG4gICAgICAgICdGcmFtZWJ1ZmZlclRhcmdldE9mVG9uZU1hcHBpbmdNdWx0aVZpZXdCbGl0QmFja0J1ZmZlcicsXG4gICAgICAgIHRydWVcbiAgICAgICk7XG5cbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlldyA9IGZyYW1lYnVmZmVyTXVsdGlWaWV3O1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdCA9IGZyYW1lYnVmZmVyTXVsdGlWaWV3QmxpdDtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyID0gZnJhbWVidWZmZXJNdWx0aVZpZXdCbGl0QmFja0J1ZmZlcjtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlID0gdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA9IHVuZGVmaW5lZDtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc29sZS5sb2coYGNhbnZhc1dpZHRoOiAke2NhbnZhc1dpZHRofSwgY2FudmFzSGVpZ2h0OiAke2NhbnZhc0hlaWdodH1gKTtcbiAgICAgIC8vIE1TQUEgZGVwdGguIFRlbXBvcmFsIGFudGktYWxpYXNpbmcgcmVwbGFjZXMgTVNBQTogdGhlIHNjZW5lIGlzIHJlbmRlcmVkIGludG8gdGhlIHJlc29sdmUgdGFyZ2V0IGRpcmVjdGx5LlxuICAgICAgbGV0IGZyYW1lYnVmZmVyTXNhYTogRnJhbWVCdWZmZXIgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAoIXRoaXMuX19pc1RlbXBvcmFsQUFBY3RpdmUoKSkge1xuICAgICAgICBmcmFtZWJ1ZmZlck1zYWEgPSBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyTVNBQSh0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgICAgd2lkdGg6IGNhbnZhc1dpZHRoLFxuICAgICAgICAgIGhlaWdodDogY2FudmFzSGVpZ2h0LFxuICAgICAgICAgIGNvbG9yQnVmZmVyTnVtOiAxLFxuICAgICAgICAgIGNvbG9yRm9ybWF0czogW3RoaXMuX19pc0Jsb29tID8gVGV4dHVyZUZvcm1hdC5SMTFGX0cxMUZfQjEwRiA6IFRleHR1cmVGb3JtYXQuUkdCQThdLFxuICAgICAgICAgIHNhbXBsZUNvdW50TVNBQTogNCxcbiAgICAgICAgICBkZXB0aEJ1ZmZlckZvcm1hdDogVGV4dHVyZUZvcm1hdC5EZXB0aDMyRixcbiAgICAgICAgfSk7XG4gICAgICAgIGZyYW1lYnVmZmVyTXNhYS50cnlUb1NldFVuaXF1ZU5hbWUoJ0ZyYW1lYnVmZmVyVGFyZ2V0T2ZUb25lTWFwcGluZ01zYWEnLCB0cnVlKTtcbiAgICAgIH1cblxuICAgICAgLy8gUmVzb2x2ZSBDb2xvciAxXG4gICAgICBjb25zdCBmcmFtZWJ1ZmZlclJlc29sdmUgPSBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgd2lkdGg6IGNhbnZhc1dpZHRoLFxuICAgICAgICBoZWlnaHQ6IGNhbnZhc0hlaWdodCxcbiAgICAgICAgdGV4dHVyZU51bTogMSxcbiAgICAgICAgdGV4dHVyZUZvcm1hdHM6IFt0aGlzLl9faXNCbG9vbSA/IFRleHR1cmVGb3JtYXQuUjExRl9HMTFGX0IxMEYgOiBUZXh0dXJlRm9ybWF0LlJHQkE4XSxcbiAgICAgICAgY3JlYXRlRGVwdGhCdWZmZXI6IHRydWUsXG4gICAgICAgIGRlcHRoVGV4dHVyZUZvcm1hdDogVGV4dHVyZUZvcm1hdC5EZXB0aDMyRixcbiAgICAgIH0pO1xuICAgICAgZnJhbWVidWZmZXJSZXNvbHZlLnRyeVRvU2V0VW5pcXVlTmFtZSgnRnJhbWVidWZmZXJUYXJnZXRPZlRvbmVNYXBwaW5nUmVzb2x2ZScsIHRydWUpO1xuXG4gICAgICAvLyBSZXNvbHZlIENvbG9yIDJcbiAgICAgIGNvbnN0IGZyYW1lYnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogY2FudmFzV2lkdGgsXG4gICAgICAgIGhlaWdodDogY2FudmFzSGVpZ2h0LFxuICAgICAgICB0ZXh0dXJlTnVtOiAxLFxuICAgICAgICB0ZXh0dXJlRm9ybWF0czogW3RoaXMuX19pc0Jsb29tID8gVGV4dHVyZUZvcm1hdC5SMTFGX0cxMUZfQjEwRiA6IFRleHR1cmVGb3JtYXQuUkdCQThdLFxuICAgICAgICBjcmVhdGVEZXB0aEJ1ZmZlcjogZmFsc2UsXG4gICAgICB9KTtcbiAgICAgIGZyYW1lYnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZS50cnlUb1NldFVuaXF1ZU5hbWUoJ0ZyYW1lYnVmZmVyVGFyZ2V0T2ZUb25lTWFwcGluZ1Jlc29sdmVGb3JSZWZlcmVuY2UnLCB0cnVlKTtcblxuICAgICAgLy8gRnJhbWVCdWZmZXJzXG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXcgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0ID0gdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXIgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXJNc2FhID0gZnJhbWVidWZmZXJNc2FhO1xuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSA9IGZyYW1lYnVmZmVyUmVzb2x2ZTtcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2UgPSBmcmFtZWJ1ZmZlclJlc29sdmVGb3JSZWZlcmVuY2U7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYW4gZXhwcmVzc2lvbiBmb3IgZ2VuZXJhdGluZyBtaXBtYXBzIG9uIHJlc29sdmUgZnJhbWUgYnVmZmVycy5cbiAgICpcbiAgICogQHBhcmFtIHJlc29sdmVGcmFtZWJ1ZmZlcjIgLSBUaGUgZnJhbWUgYnVmZmVyIHRvIGdlbmVyYXRlIG1pcG1hcHMgZm9yXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIG1pcG1hcCBnZW5lcmF0aW9uIGV4cHJlc3Npb25cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBHZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uKHJlc29sdmVGcmFtZWJ1ZmZlcjI6IEZyYW1lQnVmZmVyKSB7XG4gICAgY29uc3QgZXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgZXhwcmVzc2lvbi50cnlUb1NldFVuaXF1ZU5hbWUoJ0dlbmVyYXRlTWlwbWFwcycsIHRydWUpO1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc10pO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdHZW5lcmF0ZU1pcG1hcHMnLCB0cnVlKTtcblxuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG5cbiAgICAvLyBHZW5lcmF0ZSBNaXBtYXAgb2YgcmVzb2x2ZSBGcmFtZWJ1ZmZlciAyXG4gICAgcmVuZGVyUGFzcy5zZXRQb3N0UmVuZGVyRnVuY3Rpb24oZnVuY3Rpb24gKHRoaXM6IFJlbmRlclBhc3MpOiB2b2lkIHtcbiAgICAgIGNvbnN0IHJlbmRlclRhcmdldFRleHR1cmUgPSByZXNvbHZlRnJhbWVidWZmZXIyLmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApITtcbiAgICAgIHJlbmRlclRhcmdldFRleHR1cmUuZ2VuZXJhdGVNaXBtYXBzKCk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gZXhwcmVzc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIGFuIGV4cHJlc3Npb24gZm9yIGJsaXR0aW5nIG11bHRpLXZpZXcgcmVuZGVyaW5nIHRvIGJhY2sgYnVmZmVyLlxuICAgKlxuICAgKiBAcGFyYW0gbXVsdGlWaWV3RnJhbWVCdWZmZXIgLSBUaGUgbXVsdGktdmlldyBmcmFtZSBidWZmZXIgdG8gYmxpdCBmcm9tXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIGJsaXQgZXhwcmVzc2lvblxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgX19zZXR1cE11bHRpVmlld0JsaXRCYWNrQnVmZmVyRXhwcmVzc2lvbihtdWx0aVZpZXdGcmFtZUJ1ZmZlcjogRnJhbWVCdWZmZXIpIHtcbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXInLCB0cnVlKTtcbiAgICBjb25zdCByZW5kZXJQYXNzID0gbmV3IFJlbmRlclBhc3ModGhpcy5fX2VuZ2luZSk7XG4gICAgZXhwcmVzc2lvbi5hZGRSZW5kZXJQYXNzZXMoW3JlbmRlclBhc3NdKTtcbiAgICByZW5kZXJQYXNzLnRyeVRvU2V0VW5pcXVlTmFtZSgnTXVsdGlWaWV3QmxpdEJhY2tCdWZmZXInLCB0cnVlKTtcblxuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG5cbiAgICAvLyBHZW5lcmF0ZSBNaXBtYXAgb2YgcmVzb2x2ZSBGcmFtZWJ1ZmZlciAyXG4gICAgcmVuZGVyUGFzcy5zZXRQb3N0UmVuZGVyRnVuY3Rpb24oKCkgPT4ge1xuICAgICAgaWYgKHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyICE9IG51bGwgJiYgIU1pc2NVdGlsLmlzTW9iaWxlKCkpIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXRCYWNrQnVmZmVyLmNvbG9yQXR0YWNobWVudHNbMF0gYXMgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXk7XG4gICAgICAgIChtdWx0aVZpZXdGcmFtZUJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzWzBdIGFzIFJlbmRlclRhcmdldFRleHR1cmUyREFycmF5KS5ibGl0VG9UZXh0dXJlMmRGcm9tVGV4dHVyZTJkQXJyYXlGYWtlKFxuICAgICAgICAgIHRleHR1cmVcbiAgICAgICAgKTtcbiAgICAgICAgdGV4dHVyZS5nZW5lcmF0ZU1pcG1hcHMoKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHJldHVybiBleHByZXNzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYW4gZXhwcmVzc2lvbiBmb3IgYmxpdHRpbmcgbXVsdGktdmlldyByZW5kZXJpbmcgcmVzdWx0cy5cbiAgICpcbiAgICogQHBhcmFtIG11bHRpVmlld0ZyYW1lQnVmZmVyIC0gVGhlIG11bHRpLXZpZXcgZnJhbWUgYnVmZmVyIHRvIGJsaXQgZnJvbVxuICAgKiBAcmV0dXJucyBUaGUgY29uZmlndXJlZCBibGl0IGV4cHJlc3Npb25cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBNdWx0aVZpZXdCbGl0RXhwcmVzc2lvbihtdWx0aVZpZXdGcmFtZUJ1ZmZlcjogRnJhbWVCdWZmZXIpIHtcbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnTXVsdGlWaWV3QmxpdCcsIHRydWUpO1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc10pO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdNdWx0aVZpZXdCbGl0JywgdHJ1ZSk7XG5cbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IGZhbHNlO1xuXG4gICAgLy8gR2VuZXJhdGUgTWlwbWFwIG9mIHJlc29sdmUgRnJhbWVidWZmZXIgMlxuICAgIHJlbmRlclBhc3Muc2V0UG9zdFJlbmRlckZ1bmN0aW9uKCgpID0+IHtcbiAgICAgIGlmICh0aGlzLl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0ICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX19mcmFtZUJ1ZmZlck11bHRpVmlld0JsaXQuY29sb3JBdHRhY2htZW50c1swXSBhcyBSZW5kZXJUYXJnZXRUZXh0dXJlMkRBcnJheTtcbiAgICAgICAgKG11bHRpVmlld0ZyYW1lQnVmZmVyLmNvbG9yQXR0YWNobWVudHNbMF0gYXMgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXkpLmJsaXRUb1RleHR1cmUyZEZyb21UZXh0dXJlMmRBcnJheUZha2UoXG4gICAgICAgICAgdGV4dHVyZVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgcmV0dXJuIGV4cHJlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCB0aGUgdG9uZSBtYXBwaW5nIGV4cHJlc3Npb24gZm9yIEhEUiB0byBMRFIgY29udmVyc2lvbi5cbiAgICpcbiAgICogQHBhcmFtIHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZSAtIFRoZSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgdG8gYXBwbHkgdG9uZSBtYXBwaW5nIHRvXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIHRvbmUgbWFwcGluZyBleHByZXNzaW9uXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGNyZWF0ZXMgYm90aCByZWd1bGFyIGFuZCBWUi1zcGVjaWZpYyB0b25lIG1hcHBpbmcgcmVuZGVyIHBhc3Nlcy5cbiAgICogVGhlIHRvbmUgbWFwcGluZyBjb252ZXJ0cyBoaWdoIGR5bmFtaWMgcmFuZ2UgcmVuZGVyaW5nIHJlc3VsdHMgdG8gbG93IGR5bmFtaWMgcmFuZ2VcbiAgICogb3V0cHV0IHN1aXRhYmxlIGZvciBkaXNwbGF5IGRldmljZXMuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldHVwVG9uZU1hcHBpbmdFeHByZXNzaW9uKHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZTogUmVuZGVyVGFyZ2V0VGV4dHVyZSkge1xuICAgIGNvbnN0IGV4cHJlc3Npb25Ub25lTWFwcGluZ0VmZmVjdCA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgY29uc3QgbWF0ZXJpYWxUb25lTWFwcGluZyA9IGNyZWF0ZVRvbmVNYXBwaW5nTWF0ZXJpYWwodGhpcy5fX2VuZ2luZSk7XG4gICAgdGhpcy5fX3RvbmVNYXBwaW5nTWF0ZXJpYWwgPSBtYXRlcmlhbFRvbmVNYXBwaW5nO1xuICAgIHRoaXMuc2V0VG9uZU1hcHBpbmdUeXBlKHRoaXMuX190b25lTWFwcGluZ1R5cGUpO1xuXG4gICAgLy8gUmVuZGVyaW5nIGZvciBDYW52YXMgRnJhbWUgQnVmZmVyXG4gICAgY29uc3QgcmVuZGVyUGFzc1RvbmVNYXBwaW5nID0gUmVuZGVyUGFzc0hlbHBlci5jcmVhdGVTY3JlZW5EcmF3UmVuZGVyUGFzc1dpdGhCYXNlQ29sb3JUZXh0dXJlKFxuICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgIG1hdGVyaWFsVG9uZU1hcHBpbmcsXG4gICAgICB0b25lTWFwcGluZ1RhcmdldFJlbmRlclRhcmdldFRleHR1cmVcbiAgICApO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZy50cnlUb1NldFVuaXF1ZU5hbWUoJ3JlbmRlclBhc3NUb25lTWFwcGluZycsIHRydWUpO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZy50b0NsZWFyQ29sb3JCdWZmZXIgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmcudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nLmlzRGVwdGhUZXN0ID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nLmNsZWFyQ29sb3IgPSBWZWN0b3I0LmZyb21Db3B5QXJyYXk0KFswLjAsIDAuMCwgMC4wLCAwLjBdKTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmcuaXNWclJlbmRlcmluZyA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZy5pc091dHB1dEZvclZyID0gZmFsc2U7XG5cbiAgICAvLyBSZW5kZXJpbmcgZm9yIFZSIEhlYWRTZXQgRnJhbWUgQnVmZmVyXG4gICAgY29uc3QgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIgPSBSZW5kZXJQYXNzSGVscGVyLmNyZWF0ZVNjcmVlbkRyYXdSZW5kZXJQYXNzV2l0aEJhc2VDb2xvclRleHR1cmUoXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgbWF0ZXJpYWxUb25lTWFwcGluZyxcbiAgICAgIHRvbmVNYXBwaW5nVGFyZ2V0UmVuZGVyVGFyZ2V0VGV4dHVyZVxuICAgICk7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIudHJ5VG9TZXRVbmlxdWVOYW1lKCdyZW5kZXJQYXNzVG9uZU1hcHBpbmdWcicsIHRydWUpO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZ1ZyLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZ1ZyLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZ1ZyLmlzRGVwdGhUZXN0ID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnIuY2xlYXJDb2xvciA9IFZlY3RvcjQuZnJvbUNvcHlBcnJheTQoWzAuMCwgMC4wLCAwLjAsIDAuMF0pO1xuICAgIHJlbmRlclBhc3NUb25lTWFwcGluZ1ZyLmlzVnJSZW5kZXJpbmcgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzVG9uZU1hcHBpbmdWci5pc091dHB1dEZvclZyID0gdHJ1ZTtcblxuICAgIGV4cHJlc3Npb25Ub25lTWFwcGluZ0VmZmVjdC5hZGRSZW5kZXJQYXNzZXMoW3JlbmRlclBhc3NUb25lTWFwcGluZywgcmVuZGVyUGFzc1RvbmVNYXBwaW5nVnJdKTtcblxuICAgIHJldHVybiBleHByZXNzaW9uVG9uZU1hcHBpbmdFZmZlY3Q7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGZyYW1lIGJ1ZmZlciBmb3IgZGVwdGggbW9tZW50IHNoYWRvdyBtYXBwaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZG93TWFwU2l6ZSAtIFNpemUgb2YgdGhlIHNoYWRvdyBtYXAgaW4gcGl4ZWxzXG4gICAqIEByZXR1cm5zIFRoZSBjb25maWd1cmVkIGRlcHRoIG1vbWVudCBmcmFtZSBidWZmZXJcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBEZXB0aE1vbWVudEZyYW1lYnVmZmVyKHNoYWRvd01hcFNpemU6IG51bWJlcikge1xuICAgIHJldHVybiBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgIHdpZHRoOiBzaGFkb3dNYXBTaXplLFxuICAgICAgaGVpZ2h0OiBzaGFkb3dNYXBTaXplLFxuICAgICAgdGV4dHVyZU51bTogMSxcbiAgICAgIHRleHR1cmVGb3JtYXRzOiBbVGV4dHVyZUZvcm1hdC5SRzMyRl0sXG4gICAgICBjcmVhdGVEZXB0aEJ1ZmZlcjogdHJ1ZSxcbiAgICAgIGRlcHRoVGV4dHVyZUZvcm1hdDogVGV4dHVyZUZvcm1hdC5EZXB0aDMyRixcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdG8gYXBwbHkgSUJMIHRleHR1cmVzIHRvIGFsbCBleHByZXNzaW9ucy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0SWJsSW5uZXIoKSB7XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIHRoaXMuX19leHByZXNzaW9ucykge1xuICAgICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJlbmRlclBhc3MuZW50aXRpZXMpIHtcbiAgICAgICAgICBjb25zdCBtZXNoUmVuZGVyZXJDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXIoKTtcbiAgICAgICAgICBpZiAoSXMuZXhpc3QobWVzaFJlbmRlcmVyQ29tcG9uZW50KSkge1xuICAgICAgICAgICAgbWVzaFJlbmRlcmVyQ29tcG9uZW50LnNldElCTEN1YmVNYXAoXG4gICAgICAgICAgICAgIHRoaXMuX19kaWZmdXNlQ3ViZVRleHR1cmUhLFxuICAgICAgICAgICAgICB0aGlzLl9fc3BlY3VsYXJDdWJlVGV4dHVyZSEsXG4gICAgICAgICAgICAgIHRoaXMuX19zaGVlbkN1YmVUZXh0dXJlXG4gICAgICAgICAgICApO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdG8gYXBwbHkgSUJMIHRleHR1cmVzIHRvIHRyYW5zcGFyZW50LW9ubHkgZXhwcmVzc2lvbnMuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldElibElubmVyRm9yVHJhbnNwYXJlbnRPbmx5KCkge1xuICAgIGZvciAoY29uc3QgZXhwcmVzc2lvbiBvZiB0aGlzLl9fdHJhbnNwYXJlbnRPbmx5RXhwcmVzc2lvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgcmVuZGVyUGFzcyBvZiBleHByZXNzaW9uLnJlbmRlclBhc3Nlcykge1xuICAgICAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiByZW5kZXJQYXNzLmVudGl0aWVzKSB7XG4gICAgICAgICAgY29uc3QgbWVzaFJlbmRlcmVyQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaFJlbmRlcmVyKCk7XG4gICAgICAgICAgaWYgKElzLmV4aXN0KG1lc2hSZW5kZXJlckNvbXBvbmVudCkpIHtcbiAgICAgICAgICAgIG1lc2hSZW5kZXJlckNvbXBvbmVudC5zZXRJQkxDdWJlTWFwKFxuICAgICAgICAgICAgICB0aGlzLl9fZGlmZnVzZUN1YmVUZXh0dXJlISxcbiAgICAgICAgICAgICAgdGhpcy5fX3NwZWN1bGFyQ3ViZVRleHR1cmUhLFxuICAgICAgICAgICAgICB0aGlzLl9fc2hlZW5DdWJlVGV4dHVyZVxuICAgICAgICAgICAgKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdG9uZSBtYXBwaW5nIGFsZ29yaXRobSB1c2VkIGZvciBIRFIgdG8gTERSIGNvbnZlcnNpb24uXG4gICAqXG4gICAqIEBwYXJhbSB0eXBlIC0gVGhlIHRvbmUgbWFwcGluZyBhbGdvcml0aG0gdG8gdXNlXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRvbmUgbWFwcGluZyBpcyBlc3NlbnRpYWwgZm9yIGNvbnZlcnRpbmcgaGlnaCBkeW5hbWljIHJhbmdlIHJlbmRlcmluZyByZXN1bHRzXG4gICAqIHRvIGxvdyBkeW5hbWljIHJhbmdlIG91dHB1dCB0aGF0IGNhbiBiZSBkaXNwbGF5ZWQgb24gc3RhbmRhcmQgbW9uaXRvcnMuXG4gICAqXG4gICAqIEF2YWlsYWJsZSB0b25lIG1hcHBpbmcgYWxnb3JpdGhtczpcbiAgICogLSBLaHJvbm9zUGJyTmV1dHJhbDogS2hyb25vcyBQQlIgbmV1dHJhbCB0b25lIG1hcHBpbmdcbiAgICogLSBSZWluaGFyZDogQ2xhc3NpYyBSZWluaGFyZCB0b25lIG1hcHBpbmdcbiAgICogLSBHVF9Ub25lTWFwOiBHVCB0b25lIG1hcHBpbmcgKGRlZmF1bHQpXG4gICAqIC0gQUNFU19OYXJrb3dpY3o6IEFDRVMgdG9uZSBtYXBwaW5nIGJ5IE5hcmtvd2ljelxuICAgKiAtIEFDRVNfSGlsbDogQUNFUyB0b25lIG1hcHBpbmcgYnkgSGlsbFxuICAgKiAtIEFDRVNfSGlsbF9FeHBvc3VyZV9Cb29zdDogQUNFUyBIaWxsIHdpdGggZXhwb3N1cmUgYm9vc3RcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiAvLyBVc2UgQUNFUyB0b25lIG1hcHBpbmcgZm9yIGNpbmVtYXRpYyBsb29rXG4gICAqIHBpcGVsaW5lLnNldFRvbmVNYXBwaW5nVHlwZShSbi5Ub25lTWFwcGluZ1R5cGUuQUNFU19IaWxsKTtcbiAgICpcbiAgICogLy8gVXNlIFJlaW5oYXJkIGZvciBjbGFzc2ljIGxvb2tcbiAgICogcGlwZWxpbmUuc2V0VG9uZU1hcHBpbmdUeXBlKFJuLlRvbmVNYXBwaW5nVHlwZS5SZWluaGFyZCk7XG4gICAqXG4gICAqIC8vIFVzZSBLaHJvbm9zIFBCUiBuZXV0cmFsIGZvciBhY2N1cmF0ZSBjb2xvcnNcbiAgICogcGlwZWxpbmUuc2V0VG9uZU1hcHBpbmdUeXBlKFJuLlRvbmVNYXBwaW5nVHlwZS5LaHJvbm9zUGJyTmV1dHJhbCk7XG4gICAqIGBgYFxuICAgKi9cbiAgcHVibGljIHNldFRvbmVNYXBwaW5nVHlwZSh0eXBlOiBUb25lTWFwcGluZ1R5cGVFbnVtKSB7XG4gICAgY29uc3QgdG9uZU1hcHBpbmdNYXRlcmlhbCA9IHRoaXMuX190b25lTWFwcGluZ01hdGVyaWFsO1xuICAgIGlmICh0b25lTWFwcGluZ01hdGVyaWFsID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX3RvbmVNYXBwaW5nVHlwZSA9IHR5cGU7XG5cbiAgICB0b25lTWFwcGluZ01hdGVyaWFsLnJlbW92ZVNoYWRlckRlZmluZSgnUk5fVVNFX0tIUk9OT1NfUEJSX05FVVRSQUwnKTtcbiAgICB0b25lTWFwcGluZ01hdGVyaWFsLnJlbW92ZVNoYWRlckRlZmluZSgnUk5fVVNFX1JFSU5IQVJEJyk7XG4gICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5yZW1vdmVTaGFkZXJEZWZpbmUoJ1JOX1VTRV9HVF9UT05FTUFQJyk7XG4gICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5yZW1vdmVTaGFkZXJEZWZpbmUoJ1JOX1VTRV9BQ0VTX05BUktPV0lDWicpO1xuICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwucmVtb3ZlU2hhZGVyRGVmaW5lKCdSTl9VU0VfQUNFU19ISUxMJyk7XG4gICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5yZW1vdmVTaGFkZXJEZWZpbmUoJ1JOX1VTRV9BQ0VTX0hJTExfRVhQT1NVUkVfQk9PU1QnKTtcblxuICAgIGlmICh0eXBlID09PSBUb25lTWFwcGluZ1R5cGUuS2hyb25vc1Bick5ldXRyYWwpIHtcbiAgICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwuYWRkU2hhZGVyRGVmaW5lKCdSTl9VU0VfS0hST05PU19QQlJfTkVVVFJBTCcpO1xuICAgIH0gZWxzZSBpZiAodHlwZSA9PT0gVG9uZU1hcHBpbmdUeXBlLlJlaW5oYXJkKSB7XG4gICAgICB0b25lTWFwcGluZ01hdGVyaWFsLmFkZFNoYWRlckRlZmluZSgnUk5fVVNFX1JFSU5IQVJEJyk7XG4gICAgfSBlbHNlIGlmICh0eXBlID09PSBUb25lTWFwcGluZ1R5cGUuR1RfVG9uZU1hcCkge1xuICAgICAgdG9uZU1hcHBpbmdNYXRlcmlhbC5hZGRTaGFkZXJEZWZpbmUoJ1JOX1VTRV9HVF9UT05FTUFQJyk7XG4gICAgfSBlbHNlIGlmICh0eXBlID09PSBUb25lTWFwcGluZ1R5cGUuQUNFU19OYXJrb3dpY3opIHtcbiAgICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwuYWRkU2hhZGVyRGVmaW5lKCdSTl9VU0VfQUNFU19OQVJLT1dJQ1onKTtcbiAgICB9IGVsc2UgaWYgKHR5cGUgPT09IFRvbmVNYXBwaW5nVHlwZS5BQ0VTX0hpbGwpIHtcbiAgICAgIHRvbmVNYXBwaW5nTWF0ZXJpYWwuYWRkU2hhZGVyRGVmaW5lKCdSTl9VU0VfQUNFU19ISUxMJyk7XG4gICAgfSBlbHNlIGlmICh0eXBlID09PSBUb25lTWFwcGluZ1R5cGUuQUNFU19IaWxsX0V4cG9zdXJlX0Jvb3N0KSB7XG4gICAgICB0b25lTWFwcGluZ01hdGVyaWFsLmFkZFNoYWRlckRlZmluZSgnUk5fVVNFX0FDRVNfSElMTF9FWFBPU1VSRV9CT09TVCcpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHRoZSBzY3JlZW4tc3BhY2UgYmFja2dyb3VuZCBleHByZXNzaW9uLlxuICAgKlxuICAgKiBUaGUgYmFja2dyb3VuZCBpcyBkcmF3biBieSBhIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3MgYmVmb3JlIHRoZSBzaGFkb3csXG4gICAqIHJheW1hcmNoaW5nIGFuZCBvcGFxdWUgZXhwcmVzc2lvbnMsIHdpdGggZGVwdGggdGVzdCBhbmQgZGVwdGggd3JpdGUgZGlzYWJsZWQuXG4gICAqIEl0IHRoZXJlZm9yZSBoYXMgbm8gZGVwdGg6IHNjZW5lIGdlb21ldHJ5IGFuZCBTREZzIGFsd2F5cyBjb21wb3NpdGUgb3ZlciBpdCxcbiAgICogcmVnYXJkbGVzcyBvZiB0aGVpciBkaXN0YW5jZSBmcm9tIHRoZSBjYW1lcmEuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBCYWNrZ3JvdW5kRXhwcmVzc2lvbigpOiBFeHByZXNzaW9uIHtcbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnQmFja2dyb3VuZCcsIHRydWUpO1xuXG4gICAgY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdCYWNrZ3JvdW5kJywgdHJ1ZSk7XG4gICAgcmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3MuaXNEZXB0aFRlc3QgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrID0gZmFsc2U7XG4gICAgLy8gUmVuZGVyIHRoZSBiYWNrZ3JvdW5kIGZvciBib3RoIGV5ZXMgaW4gV2ViWFIsIGxpa2UgdGhlIHNjZW5lIGV4cHJlc3Npb25zLlxuICAgIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZyA9IHRydWU7XG4gICAgdGhpcy5fX2NvbmZpZ3VyZU1haW5GcmFtZUJ1ZmZlclBhc3NUYXJnZXRzKHJlbmRlclBhc3MpO1xuXG4gICAgdGhpcy5fX2JhY2tncm91bmRSZW5kZXJQYXNzID0gcmVuZGVyUGFzcztcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc10pO1xuICAgIHJldHVybiBleHByZXNzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFBvaW50cyBhIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3MgYXQgdGhlIHBpcGVsaW5lJ3MgbWFpbiByZW5kZXIgdGFyZ2V0cywgaW5jbHVkaW5nXG4gICAqIHRoZSBNU0FBIHJlc29sdmUgdGFyZ2V0cyB0aGUgdHJhbnNtaXNzaW9uIHBhc3MgYW5kIG1pcG1hcCBnZW5lcmF0aW9uIHJlYWQuXG4gICAqL1xuICBwcml2YXRlIF9fY29uZmlndXJlTWFpbkZyYW1lQnVmZmVyUGFzc1RhcmdldHMocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIGNvbnN0IG1haW5GcmFtZUJ1ZmZlciA9IHRoaXMuX19nZXRNYWluRnJhbWVCdWZmZXIoKTtcbiAgICByZW5kZXJQYXNzLnNldEZyYW1lYnVmZmVyKG1haW5GcmFtZUJ1ZmZlcik7XG4gICAgaWYgKG1haW5GcmFtZUJ1ZmZlciAhPSBudWxsICYmIHRoaXMuX19mcmFtZUJ1ZmZlck1zYWEgIT0gbnVsbCkge1xuICAgICAgcmVuZGVyUGFzcy5zZXRSZXNvbHZlRnJhbWVidWZmZXIodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZSEpO1xuICAgICAgLy8gVGhlIHJlZmVyZW5jZSByZXNvbHZlIHRhcmdldCBpcyB0aGUgYmFjayBidWZmZXIgdGhlIHRyYW5zbWlzc2lvbiBwYXNzIHNhbXBsZXMuXG4gICAgICAvLyBSZXNvbHZpbmcgdGhlIHBhc3MgcmVzdWx0IGludG8gaXQga2VlcHMgdGhlIGRyYXduIGNvbG9yIGluIHRoZSBzY2VuZSBjb2xvciB0aGF0XG4gICAgICAvLyB0cmFuc3BhcmVudCBtYXRlcmlhbHMgcmVmcmFjdCwgYW5kIGluIHRoZSBtaXBtYXBzIGdlbmVyYXRlZCBhZnRlciB0aGlzIHBhc3MuXG4gICAgICByZW5kZXJQYXNzLnNldFJlc29sdmVGcmFtZWJ1ZmZlcjIodGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA/PyB1bmRlZmluZWQpO1xuICAgIH0gZWxzZSB7XG4gICAgICByZW5kZXJQYXNzLnNldFJlc29sdmVGcmFtZWJ1ZmZlcih1bmRlZmluZWQpO1xuICAgICAgLy8gV2l0aG91dCBNU0FBICh0ZW1wb3JhbCBhbnRpLWFsaWFzaW5nKSwgdGhlIHJlbmRlciB0YXJnZXQgaXMgY29waWVkIGludG8gdGhlIGJhY2sgYnVmZmVyIGRpcmVjdGx5LlxuICAgICAgcmVuZGVyUGFzcy5zZXRSZXNvbHZlRnJhbWVidWZmZXIyKG1haW5GcmFtZUJ1ZmZlciAhPSBudWxsID8gdGhpcy5fX2ZyYW1lQnVmZmVyUmVzb2x2ZUZvclJlZmVyZW5jZSA6IHVuZGVmaW5lZCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEFzc2lnbnMgdGhlIHJheW1hcmNoaW5nIG1hdGVyaWFsIG9mIGEgc2luZ2xlIGNvbXBvbmVudC5cbiAgICpcbiAgICogVGhlIHBpcGVsaW5lIHJlbmRlcnMgb25lIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3MgcGVyIG1hdGVyaWFsaXplZCBjb21wb25lbnRcbiAgICogKGluIGNvbXBvbmVudCBTSUQgb3JkZXIpIHdpdGggZGVwdGggdGVzdCBhbmQgZGVwdGggd3JpdGUgZW5hYmxlZCwgc28gdGhlIG5lYXJlc3RcbiAgICogU0RGIHdpbnMgcGVyIHBpeGVsLiBFYWNoIG1hdGVyaWFsIG9ubHkgY29udGFpbnMgdGhhdCBjb21wb25lbnQncyBncmFwaDogdW5pZm9ybXNcbiAgICogYW5kIHRleHR1cmVzIGFyZSBub3Qgc2hhcmVkIG9yIHBvc3RmaXhlZCwgYW5kIHRoZSB0ZXh0dXJlLXNsb3QgbGltaXQgYXBwbGllcyBwZXJcbiAgICogY29tcG9uZW50IGluc3RlYWQgb2YgdG8gdGhlIG1lcmdlZCBncmFwaCBvZiBldmVyeSBjb21wb25lbnQuXG4gICAqXG4gICAqIFdoZW4gYXQgbGVhc3Qgb25lIGNvbXBvbmVudCBtYXRlcmlhbCBpcyBhc3NpZ25lZCwgdGhlIGxlZ2FjeSBtZXJnZWQgcmF5bWFyY2hpbmdcbiAgICogbWF0ZXJpYWwgKHtAbGluayBzZXRSYXltYXJjaGluZ01hdGVyaWFsfSkgaXMgaWdub3JlZC5cbiAgICpcbiAgICogVGhlIHBhc3MgY2xpcHMgaXRzIG1hcmNoIHRvIHRoZSBjb21wb25lbnQncyB3b3JsZCBBQUJCLiBDYWxsXG4gICAqIGBjb21wb25lbnQuaW52YWxpZGF0ZUFBQkIoKWAgd2hlbiB0aGUgU0RGJ3Mgc2l6ZSBjaGFuZ2VzIHRocm91Z2ggbWF0ZXJpYWwgdW5pZm9ybVxuICAgKiB2YWx1ZXMgKHRoZSBlZGl0b3IgZG9lcyB0aGlzIGZvciBpdHMgdW5pZm9ybSBjb250cm9scykgc28gdGhlIGNhY2hlZCBib3VuZHMsIHRoZVxuICAgKiByYXkgaW50ZXJ2YWwgYW5kIHRoZSBzY2lzc29yIHJlY3RhbmdsZSBzdGF5IGN1cnJlbnQuXG4gICAqXG4gICAqIEBwYXJhbSBjb21wb25lbnQgLSBUaGUgY29tcG9uZW50IHRoZSBtYXRlcmlhbCBiZWxvbmdzIHRvXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCwgdHlwaWNhbGx5IGZyb21cbiAgICogYGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxgXG4gICAqL1xuICBwdWJsaWMgc2V0UmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbChjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50LCBtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmcuc2V0Q29tcG9uZW50TWF0ZXJpYWwoY29tcG9uZW50LCBtYXRlcmlhbCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgYXNzaWduZWQgdG8gYSBjb21wb25lbnQuXG4gICAqIEBwYXJhbSBjb21wb25lbnQgLSBUaGUgY29tcG9uZW50IHdob3NlIG1hdGVyaWFsIGlzIHJlcXVlc3RlZFxuICAgKi9cbiAgcHVibGljIGdldFJheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWwoY29tcG9uZW50OiBSYXltYXJjaGluZ0NvbXBvbmVudCk6IE1hdGVyaWFsIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3JheW1hcmNoaW5nLmdldENvbXBvbmVudE1hdGVyaWFsKGNvbXBvbmVudCk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgb2YgYSBjb21wb25lbnQgc28gaXQgc3RvcHMgcmVuZGVyaW5nLlxuICAgKiBAcGFyYW0gY29tcG9uZW50IC0gVGhlIGNvbXBvbmVudCB3aG9zZSBtYXRlcmlhbCBpcyByZW1vdmVkXG4gICAqL1xuICBwdWJsaWMgcmVtb3ZlUmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbChjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50KSB7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nLnJlbW92ZUNvbXBvbmVudE1hdGVyaWFsKGNvbXBvbmVudCk7XG4gIH1cblxuICAvKipcbiAgICogTGVnYWN5IHNpbmdsZS1tYXRlcmlhbCBBUEk6IHJlbmRlcnMgYWxsIGNvbXBvbmVudHMgd2l0aCBvbmUgbWVyZ2VkIG1hdGVyaWFsLlxuICAgKlxuICAgKiBJZ25vcmVkIHdoaWxlIHBlci1jb21wb25lbnQgbWF0ZXJpYWxzIGFyZSBhc3NpZ25lZCAoe0BsaW5rIHNldFJheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWx9KS5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIGJ1aWx0IGZyb20gYGNvbGxlY3RScm5Kc29uYFxuICAgKi9cbiAgcHVibGljIHNldFJheW1hcmNoaW5nTWF0ZXJpYWwobWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nLnNldExlZ2FjeU1hdGVyaWFsKG1hdGVyaWFsKTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRSYXltYXJjaGluZ01hdGVyaWFsKCk6IE1hdGVyaWFsIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3JheW1hcmNoaW5nLmdldExlZ2FjeU1hdGVyaWFsKCk7XG4gIH1cblxuICAvKipcbiAgICogUmVidWlsZHMgdGhlIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWxzIGZyb20gdGhlIGN1cnJlbnQgcmF5bWFyY2hpbmcgY29tcG9uZW50c1xuICAgKiAob25seSB0aGUgb25lcyB3aXRoIGBjYXN0U2hhZG93YCkgYW5kIHJlcXVlc3RzIGEgc2hhZG93IG1hcCByZWZyZXNoLCBzbyB0aGUgU0RGXG4gICAqIG9iamVjdHMgYXBwZWFyIGluIC8gZGlzYXBwZWFyIGZyb20gdGhlIHNoYWRvdyBtYXBzLlxuICAgKlxuICAgKiBXaXRoIHBlci1jb21wb25lbnQgdmlzaWJsZSBtYXRlcmlhbHMsIHRoZSBzaGFkb3cgY2FzdGVycyBhcmUgc3BsaXQgcGVyIGNvbXBvbmVudFxuICAgKiBhcyB3ZWxsICh0aGVpciB0ZXh0dXJlcyBhbmQgdW5pZm9ybXMgYXJlIHRoZW4gaW5kZXBlbmRlbnQgaW4gdGhlIHNoYWRvdyBtYXBzKS5cbiAgICogT3RoZXJ3aXNlIHRoZSBsZWdhY3kgbWVyZ2VkIGNhc3RlciBtYXRlcmlhbHMgYXJlIHJlYnVpbHQgZnJvbSBgY29sbGVjdFJybkpzb25gLlxuICAgKlxuICAgKiBDYWxsIHRoaXMgd2hlbiBhIHJheW1hcmNoaW5nIGdyYXBoIG9yIGEgY29tcG9uZW50J3MgYGNhc3RTaGFkb3dgIGZsYWcgY2hhbmdlcy5cbiAgICovXG4gIHB1YmxpYyByZWZyZXNoUmF5bWFyY2hpbmdTaGFkb3dNYXRlcmlhbCgpIHtcbiAgICB0aGlzLl9fcmF5bWFyY2hpbmcucmVmcmVzaFNoYWRvd01hdGVyaWFscygpO1xuICB9XG5cbiAgLyoqIFRoZSByZWd1bGFyIChzcG90IC8gZGlyZWN0aW9uYWwpIFNERiBzaGFkb3cgY2FzdGVyIG1hdGVyaWFsIChmb3IgdGVzdHMvZGVidWdnaW5nKS4gKi9cbiAgcHVibGljIGdldFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwoKTogTWF0ZXJpYWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmF5bWFyY2hpbmcuZ2V0U2hhZG93TWF0ZXJpYWwoKTtcbiAgfVxuXG4gIC8qKiBUaGUgcmVndWxhciBTREYgc2hhZG93IGNhc3RlciBtYXRlcmlhbCBvZiBvbmUgY29tcG9uZW50IChmb3IgdGVzdHMvZGVidWdnaW5nKS4gKi9cbiAgcHVibGljIGdldFJheW1hcmNoaW5nQ29tcG9uZW50U2hhZG93TWF0ZXJpYWwoY29tcG9uZW50OiBSYXltYXJjaGluZ0NvbXBvbmVudCk6IE1hdGVyaWFsIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3JheW1hcmNoaW5nLmdldENvbXBvbmVudFNoYWRvd01hdGVyaWFsKGNvbXBvbmVudCk7XG4gIH1cblxuICAvKiogTWF0ZXJpYWxzIG91dHNpZGUgbWVzaCBwcmltaXRpdmVzIHRoYXQgc3RpbGwgcmVjZWl2ZSBzaGFkb3dzICh0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWxzKS4gKi9cbiAgcHJpdmF0ZSBfX2dldEFkZGl0aW9uYWxTaGFkb3dNYXRlcmlhbHMoKTogTWF0ZXJpYWxbXSB7XG4gICAgcmV0dXJuIHRoaXMuX19yYXltYXJjaGluZy5nZXRBbGxNYXRlcmlhbHMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdG8gc2V0IHVwIHRoZSBmcmFtZSB3aXRoIGFsbCBjb25maWd1cmVkIGV4cHJlc3Npb25zLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBpcyBjYWxsZWQgYXV0b21hdGljYWxseSBkdXJpbmcgdGhlIHJlbmRlciBsb29wIHRvIGNvbmZpZ3VyZVxuICAgKiB0aGUgZnJhbWUgd2l0aCBhbGwgbmVjZXNzYXJ5IGV4cHJlc3Npb25zIGluIHRoZSBjb3JyZWN0IG9yZGVyOlxuICAgKiAxLiBJbml0aWFsIGV4cHJlc3Npb24gKGJ1ZmZlciBjbGVhcmluZylcbiAgICogMi4gQmFja2dyb3VuZCBleHByZXNzaW9uIChzY3JlZW4tc3BhY2UgZW52aXJvbm1lbnQsIG5vIGRlcHRoKVxuICAgKiAzLiBTaGFkb3cgZXhwcmVzc2lvbnNcbiAgICogNC4gTWFpbiBleHByZXNzaW9ucyAob3BhcXVlIHJlbmRlcmluZylcbiAgICogNS4gTWlwbWFwIGdlbmVyYXRpb25cbiAgICogNi4gTXVsdGktdmlldyBibGl0dGluZ1xuICAgKiA3LiBSYXltYXJjaGluZyBleHByZXNzaW9uIGZvciB0cmFuc21pc3Npb24gbWF0ZXJpYWxzIChzYW1wbGVzIHRoZSBzY2VuZSBjb2xvcjtcbiAgICogICAgd2l0aG91dCB0cmFuc21pc3Npb24gdGhlIHJheW1hcmNoaW5nIGV4cHJlc3Npb24gaXMgZHJhd24gYmVmb3JlIHN0ZXAgNClcbiAgICogOC4gVHJhbnNwYXJlbnQgZXhwcmVzc2lvbnNcbiAgICogOS4gQmxvb20gZWZmZWN0XG4gICAqIDEwLiBUb25lIG1hcHBpbmdcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIF9fc2V0VXBFeHByZXNzaW9uc0ZvclJlbmRlcmluZygpIHtcbiAgICBjb25zdCBmcmFtZSA9IHRoaXMuX19mcmFtZTtcbiAgICBpZiAoZnJhbWUgPT0gbnVsbCkge1xuICAgICAgY29uc29sZS5sb2coJ0ZyYW1lIGlzIG5vdCBzZXQuJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGZyYW1lLmNsZWFyRXhwcmVzc2lvbnMoKTtcbiAgICAvLyBpbml0aWFsIGV4cHJlc3Npb24gZm9yIGNsZWFyaW5nIHRoZSBmcmFtZSBidWZmZXJcbiAgICBmcmFtZS5hZGRFeHByZXNzaW9uKHRoaXMuX19pbml0aWFsRXhwcmVzc2lvbiEpO1xuXG4gICAgLy8gU2NyZWVuLXNwYWNlIGJhY2tncm91bmQ6IGEgYnVmZmVyLWxlc3MgZnVsbC1zY3JlZW4gcGFzcyB3aXRoIGRlcHRoIHRlc3QgYW5kIGRlcHRoXG4gICAgLy8gd3JpdGUgZGlzYWJsZWQuIERyYXdpbmcgaXQgYmVmb3JlIHRoZSBzY2VuZSBndWFyYW50ZWVzIHRoYXQgaXQgbmV2ZXIgb2NjbHVkZXNcbiAgICAvLyBnZW9tZXRyeSBvciB0aGUgcmF5bWFyY2hpbmcgU0RGLCB3aGF0ZXZlciB0aGVpciBkaXN0YW5jZSBmcm9tIHRoZSBjYW1lcmEuXG4gICAgaWYgKHRoaXMuX19iYWNrZ3JvdW5kTWF0ZXJpYWwgIT0gbnVsbCAmJiB0aGlzLl9fYmFja2dyb3VuZEV4cHJlc3Npb24gIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2JhY2tncm91bmRSZW5kZXJQYXNzIS5pc091dHB1dEZvclZyID0gdGhpcy5fX2lzU2ltcGxlO1xuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbih0aGlzLl9fYmFja2dyb3VuZEV4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIC8vIFBlci1jb21wb25lbnQgbWF0ZXJpYWxzIHJlbmRlciBvbmUgcGFzcyBwZXIgY29tcG9uZW50IChTSUQgb3JkZXIpOyBvdGhlcndpc2UgdGhlXG4gICAgLy8gbGVnYWN5IG1lcmdlZCBtYXRlcmlhbCByZW5kZXJzIGV2ZXJ5dGhpbmcgaW4gYSBzaW5nbGUgcGFzcy5cbiAgICBjb25zdCByYXltYXJjaGluZ0V4cHJlc3Npb24gPSB0aGlzLl9fcmF5bWFyY2hpbmcuYnVpbGRFeHByZXNzaW9uKCk7XG5cbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSkge1xuICAgICAgLy8gZGVwdGggbWFwIGdlbmVyYXRpb24gZm9yIHNoYWRvdyBtYXBwaW5nLiBUaGlzIHJ1bnMgYmVmb3JlIHRoZSByYXltYXJjaGluZ1xuICAgICAgLy8gcGFzcyBzbyB0aGF0IHRoZSByYXltYXJjaGluZyBtYXRlcmlhbCByZWFkcyB0aGUgc2hhZG93IG1hcHMgb2YgdGhpcyBmcmFtZS5cbiAgICAgIGZvciAoY29uc3QgZXhwIG9mIHRoaXMuX19zaGFkb3dFeHByZXNzaW9ucykge1xuICAgICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKGV4cCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgcmF5bWFyY2hpbmdVc2VzVHJhbnNtaXNzaW9uID0gdGhpcy5fX3JheW1hcmNoaW5nLmlzVHJhbnNtaXNzaW9uRW5hYmxlZCgpO1xuICAgIGlmICghcmF5bWFyY2hpbmdVc2VzVHJhbnNtaXNzaW9uKSB7XG4gICAgICAvLyBMZWdhY3kgb3JkZXI6IHRoZSBTREYgaXMgZHJhd24gYmVmb3JlIHRoZSBvcGFxdWUgZXhwcmVzc2lvbnMgKGl0cyBkZXB0aCB3cml0ZXNcbiAgICAgIC8vIGN1bGwgb3BhcXVlIG1lc2hlcyBiZWhpbmQgaXQpLCBhbmQgYmxlbmRlZCBwcmltaXRpdmVzIHJlbmRlcmVkIGJ5IHRob3NlXG4gICAgICAvLyBleHByZXNzaW9ucyBkcmF3IG92ZXIgdGhlIFNERi5cbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24ocmF5bWFyY2hpbmdFeHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICAvLyBtYWluIGV4cHJlc3Npb25zIGZvciBvcGFxdWUgcmVuZGVyaW5nXG4gICAgZm9yIChjb25zdCBleHAgb2YgdGhpcy5fX2V4cHJlc3Npb25zKSB7XG4gICAgICBpZiAodGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICAgIC8vIG91dHB1dCBWUiBkaXNwbGF5XG4gICAgICAgIGV4cC5yZW5kZXJQYXNzZXMuZm9yRWFjaChyZW5kZXJQYXNzID0+IHtcbiAgICAgICAgICByZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIgPSB0cnVlO1xuICAgICAgICB9KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGV4cC5yZW5kZXJQYXNzZXMuZm9yRWFjaChyZW5kZXJQYXNzID0+IHtcbiAgICAgICAgICByZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIgPSBmYWxzZTtcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKGV4cCk7XG4gICAgfVxuXG4gICAgLy8gbWlwbWFwIGdlbmVyYXRpb24gZm9yIGdsVEYgdHJhbnNtaXNzaW9uIHZpc3VhbCBlZmZlY3RcbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSAmJiB0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzRXhwcmVzc2lvbiAhPSBudWxsICYmICFNaXNjVXRpbC5pc01vYmlsZSgpKSB7XG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICAvLyBtdWx0aS12aWV3IGJsaXR0aW5nIGZvciBWUiByZW5kZXJpbmdcbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSAmJiB0aGlzLl9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uICE9IG51bGwpIHtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24odGhpcy5fX211bHRpVmlld0JsaXRCYWNrQnVmZmVyRXhwcmVzc2lvbik7XG4gICAgfVxuXG4gICAgLy8gUmF5bWFyY2hpbmcgd2l0aCB0cmFuc21pc3Npb24gc2FtcGxlcyB0aGUgc2NlbmUgY29sb3IgYmVoaW5kIHRoZSBTREYsIHNvIGl0IHJ1bnNcbiAgICAvLyBhZnRlciB0aGUgb3BhcXVlIGV4cHJlc3Npb25zIChhbmQgYWZ0ZXIgdGhlIGJhY2sgYnVmZmVyIGFuZCBpdHMgbWlwbWFwcyBhcmVcbiAgICAvLyByZWFkeSkuIEl0IHN0aWxsIHJ1bnMgYmVmb3JlIHRoZSB0cmFuc3BhcmVudCBleHByZXNzaW9ucywgd2hvc2UgbWF0ZXJpYWxzIHJlZnJhY3RcbiAgICAvLyB0aGUgU0RGLCBhbmQgaXRzIGRlcHRoIHdyaXRlcyBjdWxsIG9wYXF1ZSBtZXNoZXMgYmVoaW5kIHRoZSBTREYgYXMgYmVmb3JlLlxuICAgIGlmIChyYXltYXJjaGluZ1VzZXNUcmFuc21pc3Npb24pIHtcbiAgICAgIGZyYW1lLmFkZEV4cHJlc3Npb24ocmF5bWFyY2hpbmdFeHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICAvLyB0cmFuc3BhcmVudCBleHByZXNzaW9ucyBmb3IgdHJhbnNwYXJlbnQgcmVuZGVyaW5nXG4gICAgZm9yIChjb25zdCBleHAgb2YgdGhpcy5fX3RyYW5zcGFyZW50T25seUV4cHJlc3Npb25zKSB7XG4gICAgICBpZiAodGhpcy5fX2lzU2ltcGxlKSB7XG4gICAgICAgIC8vIG91dHB1dCBWUiBkaXNwbGF5XG4gICAgICAgIGV4cC5yZW5kZXJQYXNzZXMuZm9yRWFjaChyZW5kZXJQYXNzID0+IHtcbiAgICAgICAgICByZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIgPSB0cnVlO1xuICAgICAgICB9KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGV4cC5yZW5kZXJQYXNzZXMuZm9yRWFjaChyZW5kZXJQYXNzID0+IHtcbiAgICAgICAgICByZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIgPSBmYWxzZTtcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKGV4cCk7XG4gICAgfVxuXG4gICAgLy8gZ2l6bW8gZXhwcmVzc2lvbiBmb3IgcmVuZGVyaW5nIGdpem1vc1xuICAgIC8vIEluIG5vbi1zaW1wbGUgbW9kZSwgZ2l6bW9zIGFyZSByZW5kZXJlZCB0byB0aGUgb2Zmc2NyZWVuIGZyYW1lYnVmZmVyIChiZWZvcmUgdG9uZSBtYXBwaW5nKVxuICAgIC8vIHRvIGhhdmUgcHJvcGVyIGRlcHRoIHRlc3RpbmcuIEluIHNpbXBsZSBtb2RlLCBnaXptb3MgYXJlIHJlbmRlcmVkIHRvIHRoZSBiYWNrIGJ1ZmZlci5cbiAgICBpZiAodGhpcy5fX2dpem1vRXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMubGVuZ3RoID4gMCkge1xuICAgICAgaWYgKCF0aGlzLl9faXNTaW1wbGUpIHtcbiAgICAgICAgLy8gU2V0IGZyYW1lYnVmZmVyIGZvciBnaXptbyByZW5kZXIgcGFzc2VzIHNvIHRoZXkgcmVuZGVyIHRvIHRoZSBzYW1lIEZCTyBhcyB0aGUgbWFpbiBzY2VuZVxuICAgICAgICAvLyBVc2UgX19nZXRNYWluRnJhbWVCdWZmZXIoKSAoTVNBQSBmcmFtZWJ1ZmZlcikgdG8gc2hhcmUgdGhlIHNhbWUgZGVwdGggYnVmZmVyIHdpdGggdGhlIG1haW4gc2NlbmUuXG4gICAgICAgIC8vIE5vdGU6IF9fZ2V0TWFpbkZyYW1lQnVmZmVyUmVzb2x2ZSgpIGRvZXNuJ3Qgd29yayBiZWNhdXNlIGRlcHRoIGlzIG5vdCByZXNvbHZlZCBpbiBXZWJHUFUgTVNBQSByZXNvbHZlLlxuICAgICAgICBjb25zdCBtYWluRnJhbWVCdWZmZXIgPSB0aGlzLl9fZ2V0TWFpbkZyYW1lQnVmZmVyKCk7XG4gICAgICAgIGlmIChtYWluRnJhbWVCdWZmZXIgIT0gbnVsbCkge1xuICAgICAgICAgIGZvciAoY29uc3QgcnAgb2YgdGhpcy5fX2dpem1vRXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgICAgIHJwLnNldEZyYW1lYnVmZmVyKG1haW5GcmFtZUJ1ZmZlcik7XG4gICAgICAgICAgICBpZiAodGhpcy5fX2ZyYW1lQnVmZmVyTXNhYSAhPSBudWxsKSB7XG4gICAgICAgICAgICAgIHJwLnNldFJlc29sdmVGcmFtZWJ1ZmZlcih0aGlzLl9fZnJhbWVCdWZmZXJSZXNvbHZlISk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKHRoaXMuX19naXptb0V4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIGNvbnN0IGVudGl0aWVzID0gdGhpcy5fX2V4cHJlc3Npb25zLmZsYXRNYXAoZXhwcmVzc2lvbiA9PlxuICAgICAgZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMuZmxhdE1hcChyZW5kZXJQYXNzID0+IHJlbmRlclBhc3MuZW50aXRpZXMpXG4gICAgKSBhcyBJU2NlbmVHcmFwaEVudGl0eVtdO1xuICAgIHRoaXMuX19lbnRpdGllc0ZvclNoYWRvdyA9IGVudGl0aWVzO1xuXG4gICAgLy8gdGVtcG9yYWwgYW50aS1hbGlhc2luZzogbW90aW9uIHZlY3RvcnMgYW5kIHRoZSByZXNvbHZlIHdpdGggdGhlIGhpc3RvcnlcbiAgICBpZiAodGhpcy5fX3RlbXBvcmFsQUEgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3RlbXBvcmFsQUEuc2V0RW50aXRpZXMoZW50aXRpZXMpO1xuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbih0aGlzLl9fdGVtcG9yYWxBQS5leHByZXNzaW9uKTtcbiAgICB9XG5cbiAgICAvLyBtdWx0aS12aWV3IGJsaXR0aW5nIGZvciBWUiByZW5kZXJpbmdcbiAgICBpZiAoIXRoaXMuX19pc1NpbXBsZSAmJiB0aGlzLl9fbXVsdGlWaWV3QmxpdEV4cHJlc3Npb24gIT0gbnVsbCkge1xuICAgICAgZnJhbWUuYWRkRXhwcmVzc2lvbih0aGlzLl9fbXVsdGlWaWV3QmxpdEV4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIC8vIGJsb29tIGVmZmVjdCBmb3IgcG9zdC1wcm9jZXNzaW5nXG4gICAgaWYgKCF0aGlzLl9faXNTaW1wbGUgJiYgdGhpcy5fX2lzQmxvb20gJiYgdGhpcy5fX2Jsb29tRXhwcmVzc2lvbiAhPSBudWxsKSB7XG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKHRoaXMuX19ibG9vbUV4cHJlc3Npb24pO1xuICAgIH1cblxuICAgIC8vIHRvbmUgbWFwcGluZyBmb3IgSERSIHRvIExEUiBjb252ZXJzaW9uXG4gICAgaWYgKCF0aGlzLl9faXNTaW1wbGUgJiYgdGhpcy5fX3RvbmVNYXBwaW5nRXhwcmVzc2lvbiAhPSBudWxsKSB7XG4gICAgICBmcmFtZS5hZGRFeHByZXNzaW9uKHRoaXMuX190b25lTWFwcGluZ0V4cHJlc3Npb24pO1xuICAgIH1cbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUVBLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsZUFBZSxhQUFhLHVCQUFpRDtBQUN0RixTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLGFBQWE7QUFFdEIsU0FBUyxpQ0FBaUM7QUFDMUMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyxvQkFBb0I7QUFFN0IsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsVUFBVTtBQUNuQixTQUFTLGNBQWM7QUFDdkIsU0FBUyxLQUFLLFVBQVU7QUFLeEIsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsa0JBQWtCO0FBQzNCLFNBQVMsYUFBYTtBQUV0QixTQUFTLGtCQUFrQjtBQUMzQixTQUFTLHNCQUFzQix3QkFBd0I7QUFDdkQsU0FBUywyQkFBMkI7QUFnRDdCLElBQU0sd0JBQU4sY0FBb0MsU0FBUztBQUFBLEVBMERsRCxZQUFZLFFBQWdCO0FBQzFCLFVBQU07QUExRFIsU0FBUUEsS0FBVTtBQUNsQixTQUFRQyxLQUFXO0FBQ25CLFNBQVFDLEtBQWE7QUFDckIsU0FBUUMsS0FBWTtBQUNwQixTQUFRQyxLQUFhO0FBQ3JCLFNBQVFDLEtBQWlCO0FBRXpCLFNBQVFDLEtBQWtCO0FBZTFCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxTQUFRQyxLQUFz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LE1BQWMsS0FBS2lDLE1BQTZCLE1BQU07QUFDOUQsWUFBTSxjQUFjLEtBQUtBLEVBQXlCO0FBQUEsSUFDcEQ7QUFHQSxRQUFJLENBQUMsS0FBS2pDLE1BQWMsS0FBS0QsTUFBYSxLQUFLbUMsTUFBcUIsTUFBTTtBQUN4RSxZQUFNLGNBQWMsS0FBS0EsRUFBaUI7QUFBQSxJQUM1QztBQUdBLFFBQUksQ0FBQyxLQUFLbEMsTUFBYyxLQUFLbUMsTUFBMkIsTUFBTTtBQUM1RCxZQUFNLGNBQWMsS0FBS0EsRUFBdUI7QUFBQSxJQUNsRDtBQUFBLEVBQ0Y7QUFDRjsiLAogICJuYW1lcyI6IFsiX193aWR0aCIsICJfX2hlaWdodCIsICJfX2lzU2hhZG93IiwgIl9faXNCbG9vbSIsICJfX2lzU2ltcGxlIiwgIl9faXNUZW1wb3JhbEFBIiwgIl9fc2hhZG93TWFwU2l6ZSIsICJfX2xhc3RNdWx0aVZpZXdNb2RlIiwgIl9fZXhwcmVzc2lvbnMiLCAiX19naXptb0V4cHJlc3Npb24iLCAiX190cmFuc3BhcmVudE9ubHlFeHByZXNzaW9ucyIsICJfX2libFJvdGF0aW9uIiwgIl9fZGlmZnVzZUlibENvbnRyaWJ1dGlvbiIsICJfX3NwZWN1bGFySWJsQ29udHJpYnV0aW9uIiwgIl9fdG9uZU1hcHBpbmdUeXBlIiwgIl9fc2hhZG93RXhwcmVzc2lvbnMiLCAiX19lbnRpdGllc0ZvclNoYWRvdyIsICJfX2VuZ2luZSIsICJfX2Jsb29tSGVscGVyIiwgIl9fcmF5bWFyY2hpbmciLCAiX19zaGFkb3dTeXN0ZW0iLCAiX19jb25maWd1cmVNYWluRnJhbWVCdWZmZXJQYXNzVGFyZ2V0cyIsICJfX2RpZmZ1c2VDdWJlVGV4dHVyZSIsICJfX3NwZWN1bGFyQ3ViZVRleHR1cmUiLCAiX19zaGVlbkN1YmVUZXh0dXJlIiwgIl9fZ2V0TWFpbkZyYW1lQnVmZmVyQmFja0J1ZmZlciIsICJfX3NhbXBsZXJGb3JCYWNrQnVmZmVyIiwgIl9fZnJhbWUiLCAiX19zZXRVcEV4cHJlc3Npb25zRm9yUmVuZGVyaW5nIiwgIl9fZGVzdHJveVJlc291cmNlcyIsICJfX2ZyYW1lQnVmZmVyTXVsdGlWaWV3IiwgIl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0IiwgIl9fZnJhbWVCdWZmZXJNc2FhIiwgIl9fZnJhbWVCdWZmZXJSZXNvbHZlIiwgIl9fZnJhbWVCdWZmZXJSZXNvbHZlRm9yUmVmZXJlbmNlIiwgIl9fdGVtcG9yYWxBQSIsICJfX2dlbmVyYXRlTWlwbWFwc0V4cHJlc3Npb24iLCAiX19tdWx0aVZpZXdCbGl0RXhwcmVzc2lvbiIsICJfX2Jsb29tRXhwcmVzc2lvbiIsICJfX3RvbmVNYXBwaW5nRXhwcmVzc2lvbiIsICJfX2JhY2tncm91bmRFeHByZXNzaW9uIiwgIl9fYmFja2dyb3VuZFJlbmRlclBhc3MiLCAiX19jcmVhdGVSZW5kZXJUYXJnZXRzIiwgIl9fc2V0dXBHZW5lcmF0ZU1pcG1hcHNFeHByZXNzaW9uIiwgIl9fbXVsdGlWaWV3QmxpdEJhY2tCdWZmZXJFeHByZXNzaW9uIiwgIl9fc2V0dXBNdWx0aVZpZXdCbGl0QmFja0J1ZmZlckV4cHJlc3Npb24iLCAiX19zZXR1cE11bHRpVmlld0JsaXRFeHByZXNzaW9uIiwgIl9fZ2V0TWFpbkZyYW1lQnVmZmVyUmVzb2x2ZSIsICJfX2lzVGVtcG9yYWxBQUFjdGl2ZSIsICJfX3NldHVwVG9uZU1hcHBpbmdFeHByZXNzaW9uIiwgIl9faW5pdGlhbEV4cHJlc3Npb24iLCAiX19zZXR1cEluaXRpYWxFeHByZXNzaW9uIiwgIl9fc2V0dXBCYWNrZ3JvdW5kRXhwcmVzc2lvbiIsICJfX2JhY2tncm91bmRNYXRlcmlhbCIsICJfX2lzTXVsdGlWaWV3TW9kZSIsICJfX3VwZGF0ZVJlbmRlclRhcmdldHNGb3JNdWx0aVZpZXdNb2RlQ2hhbmdlIiwgIl9fZnJhbWVCdWZmZXJNdWx0aVZpZXdCbGl0QmFja0J1ZmZlciIsICJfX2dldE1haW5GcmFtZUJ1ZmZlciIsICJfX3NldEV4cHJlc3Npb25zSW5uZXIiLCAiX19zZXRUcmFuc3BhcmVudEV4cHJlc3Npb25zRm9yVHJhbnNtaXNzaW9uIiwgIl9fZ2V0QWRkaXRpb25hbFNoYWRvd01hdGVyaWFscyIsICJfX2RyYXdGdW5jIiwgIl9fcHJlcGFyZVRlbXBvcmFsQUFGcmFtZSIsICJfX3NldElibElubmVyIiwgIl9fc2V0SWJsSW5uZXJGb3JUcmFuc3BhcmVudE9ubHkiLCAiX190b25lTWFwcGluZ01hdGVyaWFsIiwgIl9fc2V0dXBEZXB0aE1vbWVudEZyYW1lYnVmZmVyIl0KfQo=
