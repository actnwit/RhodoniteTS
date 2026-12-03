import type { Size } from '../../../types';
import type { RaymarchingComponent } from '../../components/Raymarching/RaymarchingComponent';
import { RnObject } from '../../core/RnObject';
import { ComponentType, PixelFormat, ToneMappingType, type ToneMappingTypeEnum } from '../../definitions';
import { TextureFormat } from '../../definitions/TextureFormat';
import { TextureParameter } from '../../definitions/TextureParameter';
import { Bloom } from '../../helpers/BloomHelper';
import type { ISceneGraphEntity } from '../../helpers/EntityHelper';
import { createToneMappingMaterial } from '../../helpers/materials/createToneMappingMaterial';
import { RenderableHelper } from '../../helpers/RenderableHelper';
import { RenderPassHelper } from '../../helpers/RenderPassHelper';
import { ShadowSystem } from '../../helpers/Shadow/ShadowSystem';
import type { Material } from '../../materials/core/Material';
import { Vector4 } from '../../math/Vector4';
import { MiscUtil } from '../../misc';
import { Is } from '../../misc/Is';
import { Logger } from '../../misc/Logger';
import { Err, Ok } from '../../misc/Result';
import type { Engine } from '../../system/Engine';
import type { CubeTexture } from '../../textures/CubeTexture';
import type { RenderTargetTexture } from '../../textures/RenderTargetTexture';
import type { RenderTargetTexture2DArray } from '../../textures/RenderTargetTexture2DArray';
import { Sampler } from '../../textures/Sampler';
import { Expression } from '../Expression';
import { Frame } from '../Frame';
import type { FrameBuffer } from '../FrameBuffer';
import { RenderPass } from '../RenderPass';
import { _getTemporalAACamera, TemporalAASystem } from '../TemporalAA/TemporalAASystem';
import { RaymarchingRenderer } from './RaymarchingRenderer';

type DrawFunc = (frame: Frame) => void;

/**
 * A forward rendering pipeline that provides advanced rendering features including shadows, bloom, tone mapping, and IBL.
 *
 * @remarks
 * ForwardRenderPipeline is a comprehensive rendering solution that handles multi-pass rendering setups
 * with features like MSAA, shadow mapping, bloom effects, and tone mapping. It supports both regular
 * rendering and WebXR multi-view rendering for VR applications.
 *
 * The pipeline automatically manages frame buffers, render targets, and expression chains to provide
 * a complete rendering solution similar to Unity's Universal Render Pipeline (URP).
 *
 * @example
 * ```typescript
 * const expressions = [...];
 *
 * // Create and setup the render pipeline
 * const forwardRenderPipeline = new Rn.ForwardRenderPipeline(engine);
 * await forwardRenderPipeline.setup(1024, 1024, {isShadow: true, isBloom: true});
 *
 * // Configure expressions and IBL
 * forwardRenderPipeline.setExpressions(expressions);
 *
 * const diffuseCubeTexture = await Rn.CubeTexture.loadFromUrl(engine, {
 *   baseUrl: './../../../assets/ibl/papermill/diffuse/diffuse',
 *   mipmapLevelNumber: 1,
 *   isNamePosNeg: true,
 *   hdriFormat: Rn.HdriFormat.RGBE_PNG,
 * });
 *
 * const specularCubeTexture = await Rn.CubeTexture.loadFromUrl(engine, {
 *   baseUrl: './../../../assets/ibl/papermill/specular/specular',
 *   mipmapLevelNumber: 10,
 *   isNamePosNeg: true,
 *   hdriFormat: Rn.HdriFormat.RGBE_PNG,
 * });
 *
 * forwardRenderPipeline.setIBLTextures(diffuseCubeTexture, specularCubeTexture);
 *
 * // Start the render loop
 * forwardRenderPipeline.startRenderLoop((frame) => {
 *   engine.process(frame);
 * });
 * ```
 */
export class ForwardRenderPipeline extends RnObject {
  private __width = 0;
  private __height = 0;
  private __isShadow = false;
  private __isBloom = false;
  private __isSimple = false;
  private __isTemporalAA = false;
  private __temporalAA?: TemporalAASystem;
  private __shadowMapSize = 1024;
  private __frame?: Frame;
  private __frameBufferMultiView?: FrameBuffer;
  private __frameBufferMultiViewBlit?: FrameBuffer;
  private __frameBufferMultiViewBlitBackBuffer?: FrameBuffer;
  private __frameBufferMsaa?: FrameBuffer;
  private __frameBufferResolve?: FrameBuffer;
  private __frameBufferResolveForReference?: FrameBuffer;
  private __initialExpression?: Expression;

  /**
   * The WebXR multiview mode the render targets were built for (`Config.multiViewForWebVR`).
   * The targets and the compiled shaders depend on it, so a change during a session rebuilds
   * them (see `__updateRenderTargetsForMultiViewModeChange`).
   */
  private __lastMultiViewMode = false;

  /** Screen-space background material and its buffer-less full-screen pass. */
  private __backgroundMaterial?: Material;
  private __backgroundExpression?: Expression;
  private __backgroundRenderPass?: RenderPass;

  /** main expressions */
  private __expressions: Expression[] = [];
  private __gizmoExpression: Expression = new Expression();

  private __generateMipmapsExpression?: Expression;
  private __multiViewBlitBackBufferExpression?: Expression;
  private __multiViewBlitExpression?: Expression;
  private __bloomExpression?: Expression;
  private __toneMappingExpression?: Expression;
  private __toneMappingMaterial?: Material;
  private __transparentOnlyExpressions: Expression[] = [];
  private __drawFunc?: DrawFunc;
  private __diffuseCubeTexture?: CubeTexture;
  private __specularCubeTexture?: CubeTexture;
  private __sheenCubeTexture?: CubeTexture;
  private __iblRotation = 0;
  private __diffuseIblContribution = 1.0;
  private __specularIblContribution = 1.0;
  private __samplerForBackBuffer?: Sampler;
  private __toneMappingType = ToneMappingType.GT_ToneMap;
  private __bloomHelper: Bloom;
  private __shadowSystem?: ShadowSystem;
  private __shadowExpressions: Expression[] = [];
  private __entitiesForShadow: ISceneGraphEntity[] = [];
  /** Raymarching (SDF) materials, passes and shadow casters. */
  private __raymarching: RaymarchingRenderer;
  private __engine: Engine;

  constructor(engine: Engine) {
    super();
    this.__engine = engine;
    this.__bloomHelper = new Bloom(engine);
    this.__raymarching = new RaymarchingRenderer(engine, {
      getRenderTargetSize: () => ({ width: this.__width, height: this.__height }),
      getShadowSystem: () => this.__shadowSystem,
      configurePassTargets: renderPass => this.__configureMainFrameBufferPassTargets(renderPass),
      getIblEnvironment: () => ({
        diffuse: this.__diffuseCubeTexture,
        specular: this.__specularCubeTexture,
        sheen: this.__sheenCubeTexture,
        rotation: this.__iblRotation,
        diffuseContribution: this.__diffuseIblContribution,
        specularContribution: this.__specularIblContribution,
      }),
      getBackBuffer: () => {
        if (this.__isSimple) {
          // Simple mode has no offscreen render targets, so no back buffer exists.
          return undefined;
        }
        const texture = this.__getMainFrameBufferBackBuffer()?.getColorAttachedRenderTargetTexture(0);
        const sampler = this.__samplerForBackBuffer;
        return texture != null && sampler != null ? { texture, sampler } : undefined;
      },
      requestExpressionRebuild: () => {
        if (this.__frame != null) {
          this.__setUpExpressionsForRendering();
        }
      },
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
  private __destroyResources() {
    if (this.__frameBufferMultiView != null) {
      this.__frameBufferMultiView.destroy3DAPIResources();
      this.__frameBufferMultiView = undefined;
    }
    if (this.__frameBufferMultiViewBlit != null) {
      this.__frameBufferMultiViewBlit.destroy3DAPIResources();
      this.__frameBufferMultiViewBlit = undefined;
    }
    if (this.__frameBufferMsaa != null) {
      this.__frameBufferMsaa.destroy3DAPIResources();
      this.__frameBufferMsaa = undefined;
    }
    if (this.__frameBufferResolve != null) {
      this.__frameBufferResolve.destroy3DAPIResources();
      this.__frameBufferResolve = undefined;
    }
    if (this.__frameBufferResolveForReference != null) {
      this.__frameBufferResolveForReference.destroy3DAPIResources();
      this.__frameBufferResolveForReference = undefined;
    }
    this.__bloomHelper.destroy3DAPIResources();
    if (this.__temporalAA != null) {
      this.__temporalAA.destroy3DAPIResources();
      this.__temporalAA = undefined;
    }
    this.__frame = undefined;
    this.__generateMipmapsExpression = undefined;
    this.__multiViewBlitExpression = undefined;
    this.__bloomExpression = undefined;
    this.__toneMappingExpression = undefined;
    this.__backgroundExpression = undefined;
    this.__backgroundRenderPass = undefined;
    this.__raymarching.resetResources();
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
  async setup(
    canvasWidth: number,
    canvasHeight: number,
    { isShadow = false, isBloom = false, shadowMapSize = 1024, isSimple = false, isTemporalAA = false } = {}
  ) {
    this.__width = canvasWidth;
    this.__height = canvasHeight;
    this.__isBloom = isBloom;
    this.__isShadow = isShadow;
    this.__isSimple = isSimple;
    this.__isTemporalAA = isTemporalAA;
    this.__shadowMapSize = shadowMapSize;
    if (this.__frame != null) {
      return new Err({
        message: 'Already setup',
        error: undefined,
      });
    }

    const frame = new Frame();
    this.__frame = frame;

    if (!this.__isSimple) {
      const samplerForBackBuffer = new Sampler(this.__engine, {
        wrapS: TextureParameter.Repeat,
        wrapT: TextureParameter.Repeat,
        minFilter: TextureParameter.LinearMipmapLinear,
        magFilter: TextureParameter.Linear,
      });
      samplerForBackBuffer.create();
      this.__samplerForBackBuffer = samplerForBackBuffer;
      // create Frame Buffers
      this.__createRenderTargets(canvasWidth, canvasHeight);

      // depth moment FrameBuffer
      if (isShadow) {
        this.__shadowSystem = new ShadowSystem(this.__engine, shadowMapSize);
      }

      if (this.__frameBufferResolveForReference != null && !MiscUtil.isMobile()) {
        // generate mipmaps for process KHR_materials_transmittance
        this.__generateMipmapsExpression = this.__setupGenerateMipmapsExpression(this.__frameBufferResolveForReference);
      }

      if (this.__frameBufferMultiView != null) {
        // Make Blit Expression if VR MultiView is enabled
        this.__multiViewBlitBackBufferExpression = this.__setupMultiViewBlitBackBufferExpression(
          this.__frameBufferMultiView
        );
        this.__multiViewBlitExpression = this.__setupMultiViewBlitExpression(this.__frameBufferMultiView);
      }

      const mainFrameBufferResolve = this.__getMainFrameBufferResolve()!;
      let toneMappingTargetRenderTargetTexture: RenderTargetTexture =
        mainFrameBufferResolve.getColorAttachedRenderTargetTexture(0)!;

      // Temporal anti-aliasing (not for multi-view rendering, whose targets are texture arrays)
      if (this.__isTemporalAAActive()) {
        this.__temporalAA = new TemporalAASystem(
          this.__engine,
          canvasWidth,
          canvasHeight,
          mainFrameBufferResolve.getColorAttachedRenderTargetTexture(0)!
        );
        toneMappingTargetRenderTargetTexture = this.__temporalAA.outputTexture;
      }

      // Bloom Expression
      if (isBloom) {
        const textureToBloom = toneMappingTargetRenderTargetTexture;
        const { bloomExpression, bloomedRenderTarget } = this.__bloomHelper.createBloomExpression({
          textureToBloom,
          parameters: {},
        });
        this.__bloomExpression = bloomExpression;
        toneMappingTargetRenderTargetTexture = bloomedRenderTarget;
      }

      // ToneMapping Expression
      const toneMappingExpression = this.__setupToneMappingExpression(toneMappingTargetRenderTargetTexture);
      this.__toneMappingExpression = toneMappingExpression;
    }

    // Initial Expression
    this.__initialExpression = this.__setupInitialExpression();

    if (this.__expressions.length > 0) {
      this.setExpressions(this.__expressions);
    }

    this.__raymarching.setupLegacyPass();

    this.__backgroundExpression = this.__setupBackgroundExpression();
    if (this.__backgroundMaterial != null) {
      this.__backgroundRenderPass!.setBufferLessFullScreenRendering(this.__backgroundMaterial);
    }

    this.__setUpExpressionsForRendering();

    // The render targets and the shader definitions were chosen for this multiview mode.
    this.__lastMultiViewMode = this.__isMultiViewMode();

    return new Ok();
  }

  /**
   * Whether WebXR is rendering with multiview (one multiview draw writes both eye layers).
   */
  private __isMultiViewMode(): boolean {
    const webXRSystem = this.__engine._webXRSystemIfEnabled;
    return (webXRSystem?.isWebXRMode ?? false) && webXRSystem!.isMultiView();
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
  private __updateRenderTargetsForMultiViewModeChange() {
    const isMultiViewMode = this.__isMultiViewMode();
    if (this.__lastMultiViewMode === isMultiViewMode) {
      return;
    }
    this.__lastMultiViewMode = isMultiViewMode;
    // The programs compiled for the other mode have (or lack) the multiview layout.
    this.__engine.materialRepository._makeShaderInvalidateToAllMaterials();
    this.resize(this.__width, this.__height);
  }

  /**
   * Gets the main frame buffer used for back buffer operations.
   *
   * @returns The frame buffer for back buffer operations, or undefined if not available
   *
   * @internal
   */
  private __getMainFrameBufferBackBuffer(): FrameBuffer | undefined {
    if (this.__frameBufferMultiView != null) {
      return this.__frameBufferMultiViewBlitBackBuffer;
    }
    return this.__frameBufferResolveForReference;
  }

  /**
   * Gets the main frame buffer used for resolve operations.
   *
   * @returns The frame buffer for resolve operations, or undefined if not available
   *
   * @internal
   */
  private __getMainFrameBufferResolve(): FrameBuffer | undefined {
    if (this.__frameBufferMultiView != null) {
      return this.__frameBufferMultiViewBlit;
    }
    return this.__frameBufferResolve;
  }

  /**
   * Gets the main frame buffer used for rendering operations.
   *
   * @returns The main frame buffer, or undefined if not available
   *
   * @internal
   */
  private __getMainFrameBuffer(): FrameBuffer | undefined {
    if (this.__frameBufferMultiView != null) {
      return this.__frameBufferMultiView;
    }
    // Without MSAA (temporal anti-aliasing), the scene is rendered into the resolve target directly.
    return this.__frameBufferMsaa ?? this.__frameBufferResolve;
  }

  /**
   * Whether temporal anti-aliasing is used: requested in setup, not in the simple mode, and not in WebXR mode
   * (the eye cameras are not jittered, and stereo rendering keeps MSAA).
   */
  private __isTemporalAAActive(): boolean {
    if (!this.__isTemporalAA || this.__isSimple) {
      return false;
    }
    // Read on use: the XR support may be enabled after the pipeline was set up (resize() runs setup again).
    return !this.__engine._webXRSystemIfEnabled?.isWebXRMode;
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
  public setExpressions(
    expressions: Expression[],
    options: {
      isTransmission: boolean;
    } = {
      isTransmission: true,
    }
  ) {
    // const expressionsOpaque = expressions.map((expression) => expression.clone());
    const expressionsTranslucent = expressions.map(expression => expression.clone());
    this.__setExpressionsInner(expressions, {
      isTransmission: options.isTransmission,
    });
    if (options.isTransmission) {
      this.__setTransparentExpressionsForTransmission(expressionsTranslucent);
    }

    if (this.__shadowSystem != null) {
      const entities = this.__expressions.flatMap(expression =>
        expression.renderPasses.flatMap(renderPass => renderPass.entities)
      ) as ISceneGraphEntity[];
      this.__shadowExpressions = this.__shadowSystem.getExpressions(
        entities,
        this.__getAdditionalShadowMaterials(),
        this.__raymarching.getShadowPassProvider()
      );
    }

    this.__setUpExpressionsForRendering();
  }

  public setGizmoExpression(expression: Expression) {
    this.__gizmoExpression = expression;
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
  startRenderLoop(func: (frame: Frame) => void) {
    if (this.__frame == null) {
      return new Err({
        message: 'not initialized.',
        error: undefined,
      });
    }

    this.__drawFunc = func;

    this.__setUpExpressionsForRendering();

    this.__engine.startRenderLoop(() => {
      // A multiview mode change replaces the render targets and the frame.
      this.__updateRenderTargetsForMultiViewModeChange();
      // Read the fields every frame: resize() replaces the frame and the shadow system.
      const shadowSystem = this.__shadowSystem;
      if (shadowSystem != null) {
        // update shadow expressions if shadow mapping is enabled
        const entities = this.__entitiesForShadow;
        const additionalMaterials = this.__getAdditionalShadowMaterials();
        if (shadowSystem.isLightChanged()) {
          this.__shadowExpressions = shadowSystem.getExpressions(
            entities,
            additionalMaterials,
            this.__raymarching.getShadowPassProvider()
          );
          this.__setUpExpressionsForRendering();
        }
        shadowSystem.setDepthBiasPV(entities, additionalMaterials);
      }
      // WebGPU uploads material values in the prerender stage, so the SDF shadow caster
      // parameters must be current before Engine.process runs.
      this.__raymarching.syncShadowMaterialParameters();
      this.__prepareTemporalAAFrame();
      func(this.__frame!);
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
    this.__updateRenderTargetsForMultiViewModeChange();
    this.__prepareTemporalAAFrame();
    this.__drawFunc!(this.__frame!);
  }

  /**
   * Whether temporal anti-aliasing is enabled (requested in setup and supported by the current render targets).
   */
  get isTemporalAA(): boolean {
    return this.__temporalAA != null;
  }

  /**
   * Discards the accumulated history of temporal anti-aliasing, so that the next frame does not blend with the
   * previous frames. Call it when the view changes discontinuously (e.g. a camera cut).
   */
  resetTemporalAAHistory() {
    this.__temporalAA?.resetHistory();
  }

  /**
   * The weight of the current frame in the temporal anti-aliasing blend for pixels that move by a pixel per frame
   * or more (0-1, default 0.1). Larger values react faster to changes and smooth less.
   */
  set temporalAACurrentFrameWeight(weight: number) {
    if (this.__temporalAA != null) {
      this.__temporalAA.currentFrameWeight = weight;
    }
  }

  get temporalAACurrentFrameWeight(): number {
    return this.__temporalAA?.currentFrameWeight ?? 0.1;
  }

  /**
   * The weight of the current frame in the temporal anti-aliasing blend for pixels that do not move (0-1, default
   * 0.04). Smaller values average more frames of the jitter sequence, which steadies the edges of still images;
   * slower pixels interpolate between this weight and {@link ForwardRenderPipeline.temporalAACurrentFrameWeight}.
   */
  set temporalAAStaticFrameWeight(weight: number) {
    if (this.__temporalAA != null) {
      this.__temporalAA.staticFrameWeight = weight;
    }
  }

  get temporalAAStaticFrameWeight(): number {
    return this.__temporalAA?.staticFrameWeight ?? 0.04;
  }

  /**
   * Sets the size of the variance clipping box of the temporal anti-aliasing history in standard deviations
   * (default 1). A large value effectively disables the clipping, which makes wrong motion vectors visible as
   * trails. For debugging.
   *
   * @internal
   */
  _setTemporalAAVarianceClipGamma(gamma: number) {
    if (this.__temporalAA != null) {
      this.__temporalAA.varianceClipGamma = gamma;
    }
  }

  /**
   * Jitters the camera and keeps the previous frame state for temporal anti-aliasing. Runs before Engine.process.
   */
  private __prepareTemporalAAFrame() {
    if (this.__temporalAA == null) {
      return;
    }
    const renderPasses = this.__expressions.flatMap(expression => expression.renderPasses);
    this.__temporalAA.prepareFrame(_getTemporalAACamera(this.__engine, renderPasses));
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
    this.__shadowSystem?.setNeedsRefresh();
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
  resize(width: Size, height: Size) {
    if (this.__frame == null) {
      return new Err({
        message: 'not initialized.',
        error: undefined,
      });
    }
    // Read on use: the XR support may be enabled after the pipeline was set up (engine.enableXR()).
    const webXRSystem = this.__engine._webXRSystemIfEnabled;
    if (Is.exist(webXRSystem) && webXRSystem?.isWebXRMode) {
      width = webXRSystem.getCanvasWidthForVr();
      height = webXRSystem.getCanvasHeightForVr();
    }

    if (width <= 0 || height <= 0) {
      let fallbackWidth = this.__width;
      let fallbackHeight = this.__height;
      if (fallbackWidth <= 0 || fallbackHeight <= 0) {
        const [currentWidth, currentHeight] = this.__engine.getCanvasSize();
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

    // Preserve raymarching material before destroying resources
    const savedRaymarchingMaterial = this.getRaymarchingMaterial();

    this.__engine.resizeCanvas(width, height);

    this.__destroyResources();
    this.setup(width, height, {
      isShadow: this.__isShadow,
      isBloom: this.__isBloom,
      shadowMapSize: this.__shadowMapSize,
      isSimple: this.__isSimple,
      isTemporalAA: this.__isTemporalAA,
    });

    // Restore raymarching material after setup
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
  setIBLTextures(diffuse: CubeTexture, specular: CubeTexture, sheen?: CubeTexture) {
    this.__diffuseCubeTexture = diffuse;
    this.__specularCubeTexture = specular;
    this.__sheenCubeTexture = sheen;
    this.__setIblInner();
    this.__setIblInnerForTransparentOnly();
    this.__raymarching.applyIbl();

    this.__setUpExpressionsForRendering();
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
  getInitialExpression(): Expression | undefined {
    return this.__initialExpression;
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
  public setBackgroundMaterial(material: Material) {
    this.__backgroundMaterial = material;
    this.__backgroundRenderPass?.setBufferLessFullScreenRendering(material);
    if (this.__frame != null) {
      this.__setUpExpressionsForRendering();
    }
  }

  /**
   * Gets the material used to draw the screen-space background.
   *
   * @returns The background material, or undefined when no background is drawn
   */
  public getBackgroundMaterial(): Material | undefined {
    return this.__backgroundMaterial;
  }

  /**
   * Stops drawing the screen-space background.
   *
   * The material itself is not destroyed; the caller keeps ownership of it.
   */
  public removeBackgroundMaterial() {
    this.__backgroundMaterial = undefined;
    if (this.__frame != null) {
      this.__setUpExpressionsForRendering();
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
  getToneMappingExpression(): Expression | undefined {
    return this.__toneMappingExpression;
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
  setDiffuseIBLContribution(value: number) {
    this.__diffuseIblContribution = value;
    this.__raymarching.applyIbl();
    for (const expression of this.__expressions) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.diffuseCubeMapContribution = value;
          }
        }
      }
    }
    for (const expression of this.__transparentOnlyExpressions) {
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
  setSpecularIBLContribution(value: number) {
    this.__specularIblContribution = value;
    this.__raymarching.applyIbl();
    for (const expression of this.__expressions) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.specularCubeMapContribution = value;
          }
        }
      }
    }
    for (const expression of this.__transparentOnlyExpressions) {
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
  setIBLRotation(radian: number) {
    this.__iblRotation = radian;
    this.__raymarching.applyIbl();
    for (const expression of this.__expressions) {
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
  private __setExpressionsInner(
    expressions: Expression[],
    options: {
      isTransmission: boolean;
    } = {
      isTransmission: true,
    }
  ) {
    for (const expression of expressions) {
      for (const rp of expression.renderPasses) {
        rp.setToRenderOpaquePrimitives(true);
        rp.setToRenderBlendWithZWritePrimitives(true);
        rp.setToRenderBlendWithoutZWritePrimitives(true);
        if (options.isTransmission) {
          // if options.isTransmission is true, set toRenderTransparentPrimitives to false,
          // because transparent primitives are rendered in later expression.
          rp.setToRenderTranslucentPrimitives(false);
        } else {
          // if options.isTransmission is false, set toRenderTransparentPrimitives to true.
          // because transparent primitives are rendered in this expression as well as opaque primitives.
          rp.setToRenderTranslucentPrimitives(true);
        }

        // clearing depth is done in initial expression. so no need to clear depth in this render pass.
        rp.toClearDepthBuffer = false;
        if (!this.__isSimple) {
          const mainFrameBuffer = this.__getMainFrameBuffer();
          if (mainFrameBuffer != null) {
            rp.setFramebuffer(mainFrameBuffer);
            if (this.__frameBufferMsaa != null) {
              rp.setResolveFramebuffer(this.__frameBufferResolve!);
              rp.setResolveFramebuffer2(this.__frameBufferResolveForReference!);
            } else if (this.__frameBufferMultiView == null) {
              // No MSAA (temporal anti-aliasing): the render target is copied into the back buffer that the
              // transmission pass samples.
              rp.setResolveFramebuffer(undefined);
              rp.setResolveFramebuffer2(this.__frameBufferResolveForReference);
            }
          }
        }
      }
    }
    this.__expressions = expressions;
    this.__setIblInner();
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
  private __setTransparentExpressionsForTransmission(expressions: Expression[]) {
    for (const expression of expressions) {
      expression.tryToSetUniqueName('modelTransparentForTransmission', true);
      for (const rp of expression.renderPasses) {
        rp.setToRenderOpaquePrimitives(false); // not to render opaque primitives in transmission expression.
        rp.setToRenderTranslucentPrimitives(true);
        rp.setToRenderBlendWithZWritePrimitives(false);
        rp.setToRenderBlendWithoutZWritePrimitives(false);
        rp.toClearDepthBuffer = false;
        // This clone draws translucent primitives over the already rendered main image, and it
        // renders into the main framebuffer, so clearing the color buffer here would wipe the
        // main pass. The clear flags are inherited from the application's render pass.
        rp.toClearColorBuffer = false;
        // rp.isDepthTest = false;
        // rp.depthWriteMask = false;
        if (!this.__isSimple) {
          rp.setFramebuffer(this.__getMainFrameBuffer()!);
          // Without MSAA, the main render target is the resolve target itself.
          if (this.__frameBufferMsaa != null) {
            rp.setResolveFramebuffer(this.__frameBufferResolve);
          } else {
            rp.setResolveFramebuffer(undefined);
          }
          for (const entity of rp.entities) {
            const meshComponent = entity.tryToGetMesh();
            if (Is.exist(meshComponent)) {
              const mesh = meshComponent.mesh;
              if (Is.exist(mesh)) {
                for (let i = 0; i < mesh.getPrimitiveNumber(); i++) {
                  const primitive = mesh.getPrimitiveAt(i);
                  primitive.material.setTextureParameter(
                    'backBufferTexture',
                    this.__getMainFrameBufferBackBuffer()!.getColorAttachedRenderTargetTexture(0)!,
                    this.__samplerForBackBuffer!
                  );
                }
              }
            }
          }
        }
      }
    }
    this.__transparentOnlyExpressions = expressions;
    this.__setIblInnerForTransparentOnly();
  }

  /**
   * Refreshes the back buffer texture on all transparent materials.
   * This is useful when materials are dynamically changed and need to have
   * the back buffer texture re-applied for transmission rendering.
   *
   * Call this method after changing materials on entities that use transmission
   * to ensure the back buffer texture is properly set.
   */
  public refreshBackBufferTextureOnTransparentMaterials(): void {
    if (this.__isSimple) {
      return;
    }
    const backBufferTexture = this.__getMainFrameBufferBackBuffer()?.getColorAttachedRenderTargetTexture(0);
    const sampler = this.__samplerForBackBuffer;
    if (backBufferTexture == null || sampler == null) {
      return;
    }
    for (const expression of this.__transparentOnlyExpressions) {
      for (const rp of expression.renderPasses) {
        for (const entity of rp.entities) {
          const meshComponent = entity.tryToGetMesh();
          if (Is.exist(meshComponent)) {
            const mesh = meshComponent.mesh;
            if (Is.exist(mesh)) {
              for (let i = 0; i < mesh.getPrimitiveNumber(); i++) {
                const primitive = mesh.getPrimitiveAt(i);
                primitive.material.setTextureParameter('backBufferTexture', backBufferTexture, sampler);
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
  private __setupInitialExpression() {
    const expression = new Expression();
    expression.tryToSetUniqueName('Initial', true);

    // render pass to clear buffers of render texture
    const initialRenderPass = new RenderPass(this.__engine);
    initialRenderPass.clearColor = Vector4.fromCopyArray4([0.0, 0.0, 0.0, 0.0]);
    initialRenderPass.toClearColorBuffer = true;
    initialRenderPass.toClearDepthBuffer = true;
    initialRenderPass.isOutputForVr = true;
    initialRenderPass.tryToSetUniqueName('InitialRenderPass', true);
    expression.addRenderPasses([initialRenderPass]);

    // render pass to clear buffers of framebuffer
    if (!this.__isSimple) {
      const initialRenderPassForFrameBuffer = new RenderPass(this.__engine);
      initialRenderPassForFrameBuffer.clearColor = Vector4.fromCopyArray4([0.0, 0.0, 0.0, 0.0]);
      initialRenderPassForFrameBuffer.toClearColorBuffer = true;
      initialRenderPassForFrameBuffer.toClearDepthBuffer = true;
      initialRenderPassForFrameBuffer.setFramebuffer(this.__getMainFrameBuffer()!);
      initialRenderPassForFrameBuffer.tryToSetUniqueName('InitialRenderPassForFrameBuffer', true);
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
  private __createRenderTargets(canvasWidth: number, canvasHeight: number) {
    const webXRSystem = this.__engine._webXRSystemIfEnabled;
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    if (
      Is.exist(webXRSystem) &&
      webXRSystem?.isWebXRMode &&
      cgApiResourceRepository.isSupportMultiViewVRRendering(this.__engine)
    ) {
      const framebufferMultiView = RenderableHelper.createFrameBufferTextureArrayForMultiView(this.__engine, {
        width: canvasWidth / 2,
        height: canvasHeight,
        arrayLength: 2,
        level: 0,
        internalFormat: this.__isBloom ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8,
        format: this.__isBloom ? PixelFormat.RGB : PixelFormat.RGBA,
        type: this.__isBloom ? ComponentType.Float : ComponentType.UnsignedByte,
      });
      framebufferMultiView.tryToSetUniqueName('FramebufferTargetOfToneMappingMultiView', true);
      const framebufferMultiViewBlit = RenderableHelper.createFrameBuffer(this.__engine, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.__isBloom ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false,
      });

      framebufferMultiViewBlit.tryToSetUniqueName('FramebufferTargetOfToneMappingMultiViewBlit', true);

      const framebufferMultiViewBlitBackBuffer = RenderableHelper.createFrameBuffer(this.__engine, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.__isBloom ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false,
      });
      framebufferMultiViewBlitBackBuffer.tryToSetUniqueName(
        'FramebufferTargetOfToneMappingMultiViewBlitBackBuffer',
        true
      );

      this.__frameBufferMultiView = framebufferMultiView;
      this.__frameBufferMultiViewBlit = framebufferMultiViewBlit;
      this.__frameBufferMultiViewBlitBackBuffer = framebufferMultiViewBlitBackBuffer;
      this.__frameBufferMsaa = undefined;
      this.__frameBufferResolve = undefined;
      this.__frameBufferResolveForReference = undefined;
    } else {
      console.log(`canvasWidth: ${canvasWidth}, canvasHeight: ${canvasHeight}`);
      // MSAA depth. Temporal anti-aliasing replaces MSAA: the scene is rendered into the resolve target directly.
      let framebufferMsaa: FrameBuffer | undefined;
      if (!this.__isTemporalAAActive()) {
        framebufferMsaa = RenderableHelper.createFrameBufferMSAA(this.__engine, {
          width: canvasWidth,
          height: canvasHeight,
          colorBufferNum: 1,
          colorFormats: [this.__isBloom ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
          sampleCountMSAA: 4,
          depthBufferFormat: TextureFormat.Depth32F,
        });
        framebufferMsaa.tryToSetUniqueName('FramebufferTargetOfToneMappingMsaa', true);
      }

      // Resolve Color 1
      const framebufferResolve = RenderableHelper.createFrameBuffer(this.__engine, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.__isBloom ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: true,
        depthTextureFormat: TextureFormat.Depth32F,
      });
      framebufferResolve.tryToSetUniqueName('FramebufferTargetOfToneMappingResolve', true);

      // Resolve Color 2
      const framebufferResolveForReference = RenderableHelper.createFrameBuffer(this.__engine, {
        width: canvasWidth,
        height: canvasHeight,
        textureNum: 1,
        textureFormats: [this.__isBloom ? TextureFormat.R11F_G11F_B10F : TextureFormat.RGBA8],
        createDepthBuffer: false,
      });
      framebufferResolveForReference.tryToSetUniqueName('FramebufferTargetOfToneMappingResolveForReference', true);

      // FrameBuffers
      this.__frameBufferMultiView = undefined;
      this.__frameBufferMultiViewBlit = undefined;
      this.__frameBufferMultiViewBlitBackBuffer = undefined;
      this.__frameBufferMsaa = framebufferMsaa;
      this.__frameBufferResolve = framebufferResolve;
      this.__frameBufferResolveForReference = framebufferResolveForReference;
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
  private __setupGenerateMipmapsExpression(resolveFramebuffer2: FrameBuffer) {
    const expression = new Expression();
    expression.tryToSetUniqueName('GenerateMipmaps', true);
    const renderPass = new RenderPass(this.__engine);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName('GenerateMipmaps', true);

    renderPass.toClearDepthBuffer = false;

    // Generate Mipmap of resolve Framebuffer 2
    renderPass.setPostRenderFunction(function (this: RenderPass): void {
      const renderTargetTexture = resolveFramebuffer2.getColorAttachedRenderTargetTexture(0)!;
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
  private __setupMultiViewBlitBackBufferExpression(multiViewFrameBuffer: FrameBuffer) {
    const expression = new Expression();
    expression.tryToSetUniqueName('MultiViewBlitBackBuffer', true);
    const renderPass = new RenderPass(this.__engine);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName('MultiViewBlitBackBuffer', true);

    renderPass.toClearDepthBuffer = false;

    // Generate Mipmap of resolve Framebuffer 2
    renderPass.setPostRenderFunction(() => {
      if (this.__frameBufferMultiViewBlitBackBuffer != null && !MiscUtil.isMobile()) {
        const texture = this.__frameBufferMultiViewBlitBackBuffer.colorAttachments[0] as RenderTargetTexture2DArray;
        (multiViewFrameBuffer.colorAttachments[0] as RenderTargetTexture2DArray).blitToTexture2dFromTexture2dArrayFake(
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
  private __setupMultiViewBlitExpression(multiViewFrameBuffer: FrameBuffer) {
    const expression = new Expression();
    expression.tryToSetUniqueName('MultiViewBlit', true);
    const renderPass = new RenderPass(this.__engine);
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName('MultiViewBlit', true);

    renderPass.toClearDepthBuffer = false;

    // Generate Mipmap of resolve Framebuffer 2
    renderPass.setPostRenderFunction(() => {
      if (this.__frameBufferMultiViewBlit != null) {
        const texture = this.__frameBufferMultiViewBlit.colorAttachments[0] as RenderTargetTexture2DArray;
        (multiViewFrameBuffer.colorAttachments[0] as RenderTargetTexture2DArray).blitToTexture2dFromTexture2dArrayFake(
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
  private __setupToneMappingExpression(toneMappingTargetRenderTargetTexture: RenderTargetTexture) {
    const expressionToneMappingEffect = new Expression();
    const materialToneMapping = createToneMappingMaterial(this.__engine);
    this.__toneMappingMaterial = materialToneMapping;
    this.setToneMappingType(this.__toneMappingType);

    // Rendering for Canvas Frame Buffer
    const renderPassToneMapping = RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
      this.__engine,
      materialToneMapping,
      toneMappingTargetRenderTargetTexture
    );
    renderPassToneMapping.tryToSetUniqueName('renderPassToneMapping', true);
    renderPassToneMapping.toClearColorBuffer = false;
    renderPassToneMapping.toClearDepthBuffer = false;
    renderPassToneMapping.isDepthTest = false;
    renderPassToneMapping.clearColor = Vector4.fromCopyArray4([0.0, 0.0, 0.0, 0.0]);
    renderPassToneMapping.isVrRendering = false;
    renderPassToneMapping.isOutputForVr = false;

    // Rendering for VR HeadSet Frame Buffer
    const renderPassToneMappingVr = RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
      this.__engine,
      materialToneMapping,
      toneMappingTargetRenderTargetTexture
    );
    renderPassToneMappingVr.tryToSetUniqueName('renderPassToneMappingVr', true);
    renderPassToneMappingVr.toClearColorBuffer = false;
    renderPassToneMappingVr.toClearDepthBuffer = false;
    renderPassToneMappingVr.isDepthTest = false;
    renderPassToneMappingVr.clearColor = Vector4.fromCopyArray4([0.0, 0.0, 0.0, 0.0]);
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
  private __setupDepthMomentFramebuffer(shadowMapSize: number) {
    return RenderableHelper.createFrameBuffer(this.__engine, {
      width: shadowMapSize,
      height: shadowMapSize,
      textureNum: 1,
      textureFormats: [TextureFormat.RG32F],
      createDepthBuffer: true,
      depthTextureFormat: TextureFormat.Depth32F,
    });
  }

  /**
   * Internal method to apply IBL textures to all expressions.
   *
   * @internal
   */
  private __setIblInner() {
    for (const expression of this.__expressions) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.setIBLCubeMap(
              this.__diffuseCubeTexture!,
              this.__specularCubeTexture!,
              this.__sheenCubeTexture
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
  private __setIblInnerForTransparentOnly() {
    for (const expression of this.__transparentOnlyExpressions) {
      for (const renderPass of expression.renderPasses) {
        for (const entity of renderPass.entities) {
          const meshRendererComponent = entity.tryToGetMeshRenderer();
          if (Is.exist(meshRendererComponent)) {
            meshRendererComponent.setIBLCubeMap(
              this.__diffuseCubeTexture!,
              this.__specularCubeTexture!,
              this.__sheenCubeTexture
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
  public setToneMappingType(type: ToneMappingTypeEnum) {
    const toneMappingMaterial = this.__toneMappingMaterial;
    if (toneMappingMaterial == null) {
      return;
    }
    this.__toneMappingType = type;

    toneMappingMaterial.removeShaderDefine('RN_USE_KHRONOS_PBR_NEUTRAL');
    toneMappingMaterial.removeShaderDefine('RN_USE_REINHARD');
    toneMappingMaterial.removeShaderDefine('RN_USE_GT_TONEMAP');
    toneMappingMaterial.removeShaderDefine('RN_USE_ACES_NARKOWICZ');
    toneMappingMaterial.removeShaderDefine('RN_USE_ACES_HILL');
    toneMappingMaterial.removeShaderDefine('RN_USE_ACES_HILL_EXPOSURE_BOOST');

    if (type === ToneMappingType.KhronosPbrNeutral) {
      toneMappingMaterial.addShaderDefine('RN_USE_KHRONOS_PBR_NEUTRAL');
    } else if (type === ToneMappingType.Reinhard) {
      toneMappingMaterial.addShaderDefine('RN_USE_REINHARD');
    } else if (type === ToneMappingType.GT_ToneMap) {
      toneMappingMaterial.addShaderDefine('RN_USE_GT_TONEMAP');
    } else if (type === ToneMappingType.ACES_Narkowicz) {
      toneMappingMaterial.addShaderDefine('RN_USE_ACES_NARKOWICZ');
    } else if (type === ToneMappingType.ACES_Hill) {
      toneMappingMaterial.addShaderDefine('RN_USE_ACES_HILL');
    } else if (type === ToneMappingType.ACES_Hill_Exposure_Boost) {
      toneMappingMaterial.addShaderDefine('RN_USE_ACES_HILL_EXPOSURE_BOOST');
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
  private __setupBackgroundExpression(): Expression {
    const expression = new Expression();
    expression.tryToSetUniqueName('Background', true);

    const renderPass = new RenderPass(this.__engine);
    renderPass.tryToSetUniqueName('Background', true);
    renderPass.toClearColorBuffer = false;
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = false;
    renderPass.depthWriteMask = false;
    // Render the background for both eyes in WebXR, like the scene expressions.
    renderPass.isVrRendering = true;
    this.__configureMainFrameBufferPassTargets(renderPass);

    this.__backgroundRenderPass = renderPass;
    expression.addRenderPasses([renderPass]);
    return expression;
  }

  /**
   * Points a buffer-less full-screen pass at the pipeline's main render targets, including
   * the MSAA resolve targets the transmission pass and mipmap generation read.
   */
  private __configureMainFrameBufferPassTargets(renderPass: RenderPass) {
    const mainFrameBuffer = this.__getMainFrameBuffer();
    renderPass.setFramebuffer(mainFrameBuffer);
    if (mainFrameBuffer != null && this.__frameBufferMsaa != null) {
      renderPass.setResolveFramebuffer(this.__frameBufferResolve!);
      // The reference resolve target is the back buffer the transmission pass samples.
      // Resolving the pass result into it keeps the drawn color in the scene color that
      // transparent materials refract, and in the mipmaps generated after this pass.
      renderPass.setResolveFramebuffer2(this.__frameBufferResolveForReference ?? undefined);
    } else {
      renderPass.setResolveFramebuffer(undefined);
      // Without MSAA (temporal anti-aliasing), the render target is copied into the back buffer directly.
      renderPass.setResolveFramebuffer2(mainFrameBuffer != null ? this.__frameBufferResolveForReference : undefined);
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
  public setRaymarchingComponentMaterial(component: RaymarchingComponent, material: Material) {
    this.__raymarching.setComponentMaterial(component, material);
  }

  /**
   * Gets the raymarching material assigned to a component.
   * @param component - The component whose material is requested
   */
  public getRaymarchingComponentMaterial(component: RaymarchingComponent): Material | undefined {
    return this.__raymarching.getComponentMaterial(component);
  }

  /**
   * Removes the raymarching material of a component so it stops rendering.
   * @param component - The component whose material is removed
   */
  public removeRaymarchingComponentMaterial(component: RaymarchingComponent) {
    this.__raymarching.removeComponentMaterial(component);
  }

  /**
   * Legacy single-material API: renders all components with one merged material.
   *
   * Ignored while per-component materials are assigned ({@link setRaymarchingComponentMaterial}).
   *
   * @param material - The material built from `collectRrnJson`
   */
  public setRaymarchingMaterial(material: Material) {
    this.__raymarching.setLegacyMaterial(material);
  }

  public getRaymarchingMaterial(): Material | undefined {
    return this.__raymarching.getLegacyMaterial();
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
  public refreshRaymarchingShadowMaterial() {
    this.__raymarching.refreshShadowMaterials();
  }

  /** The regular (spot / directional) SDF shadow caster material (for tests/debugging). */
  public getRaymarchingShadowMaterial(): Material | undefined {
    return this.__raymarching.getShadowMaterial();
  }

  /** The regular SDF shadow caster material of one component (for tests/debugging). */
  public getRaymarchingComponentShadowMaterial(component: RaymarchingComponent): Material | undefined {
    return this.__raymarching.getComponentShadowMaterial(component);
  }

  /** Materials outside mesh primitives that still receive shadows (the raymarching materials). */
  private __getAdditionalShadowMaterials(): Material[] {
    return this.__raymarching.getAllMaterials();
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
  private __setUpExpressionsForRendering() {
    const frame = this.__frame;
    if (frame == null) {
      console.log('Frame is not set.');
      return;
    }
    frame.clearExpressions();
    // initial expression for clearing the frame buffer
    frame.addExpression(this.__initialExpression!);

    // Screen-space background: a buffer-less full-screen pass with depth test and depth
    // write disabled. Drawing it before the scene guarantees that it never occludes
    // geometry or the raymarching SDF, whatever their distance from the camera.
    if (this.__backgroundMaterial != null && this.__backgroundExpression != null) {
      this.__backgroundRenderPass!.isOutputForVr = this.__isSimple;
      frame.addExpression(this.__backgroundExpression);
    }

    // Per-component materials render one pass per component (SID order); otherwise the
    // legacy merged material renders everything in a single pass.
    const raymarchingExpression = this.__raymarching.buildExpression();

    if (!this.__isSimple) {
      // depth map generation for shadow mapping. This runs before the raymarching
      // pass so that the raymarching material reads the shadow maps of this frame.
      for (const exp of this.__shadowExpressions) {
        frame.addExpression(exp);
      }
    }

    const raymarchingUsesTransmission = this.__raymarching.isTransmissionEnabled();
    if (!raymarchingUsesTransmission) {
      // Legacy order: the SDF is drawn before the opaque expressions (its depth writes
      // cull opaque meshes behind it), and blended primitives rendered by those
      // expressions draw over the SDF.
      frame.addExpression(raymarchingExpression);
    }

    // main expressions for opaque rendering
    for (const exp of this.__expressions) {
      if (this.__isSimple) {
        // output VR display
        exp.renderPasses.forEach(renderPass => {
          renderPass.isOutputForVr = true;
        });
      } else {
        exp.renderPasses.forEach(renderPass => {
          renderPass.isOutputForVr = false;
        });
      }
      frame.addExpression(exp);
    }

    // mipmap generation for glTF transmission visual effect
    if (!this.__isSimple && this.__generateMipmapsExpression != null && !MiscUtil.isMobile()) {
      frame.addExpression(this.__generateMipmapsExpression);
    }

    // multi-view blitting for VR rendering
    if (!this.__isSimple && this.__multiViewBlitBackBufferExpression != null) {
      frame.addExpression(this.__multiViewBlitBackBufferExpression);
    }

    // Raymarching with transmission samples the scene color behind the SDF, so it runs
    // after the opaque expressions (and after the back buffer and its mipmaps are
    // ready). It still runs before the transparent expressions, whose materials refract
    // the SDF, and its depth writes cull opaque meshes behind the SDF as before.
    if (raymarchingUsesTransmission) {
      frame.addExpression(raymarchingExpression);
    }

    // transparent expressions for transparent rendering
    for (const exp of this.__transparentOnlyExpressions) {
      if (this.__isSimple) {
        // output VR display
        exp.renderPasses.forEach(renderPass => {
          renderPass.isOutputForVr = true;
        });
      } else {
        exp.renderPasses.forEach(renderPass => {
          renderPass.isOutputForVr = false;
        });
      }
      frame.addExpression(exp);
    }

    // gizmo expression for rendering gizmos
    // In non-simple mode, gizmos are rendered to the offscreen framebuffer (before tone mapping)
    // to have proper depth testing. In simple mode, gizmos are rendered to the back buffer.
    if (this.__gizmoExpression.renderPasses.length > 0) {
      if (!this.__isSimple) {
        // Set framebuffer for gizmo render passes so they render to the same FBO as the main scene
        // Use __getMainFrameBuffer() (MSAA framebuffer) to share the same depth buffer with the main scene.
        // Note: __getMainFrameBufferResolve() doesn't work because depth is not resolved in WebGPU MSAA resolve.
        const mainFrameBuffer = this.__getMainFrameBuffer();
        if (mainFrameBuffer != null) {
          for (const rp of this.__gizmoExpression.renderPasses) {
            rp.setFramebuffer(mainFrameBuffer);
            if (this.__frameBufferMsaa != null) {
              rp.setResolveFramebuffer(this.__frameBufferResolve!);
            }
          }
        }
      }
      frame.addExpression(this.__gizmoExpression);
    }

    const entities = this.__expressions.flatMap(expression =>
      expression.renderPasses.flatMap(renderPass => renderPass.entities)
    ) as ISceneGraphEntity[];
    this.__entitiesForShadow = entities;

    // temporal anti-aliasing: motion vectors and the resolve with the history
    if (this.__temporalAA != null) {
      this.__temporalAA.setEntities(entities);
      frame.addExpression(this.__temporalAA.expression);
    }

    // multi-view blitting for VR rendering
    if (!this.__isSimple && this.__multiViewBlitExpression != null) {
      frame.addExpression(this.__multiViewBlitExpression);
    }

    // bloom effect for post-processing
    if (!this.__isSimple && this.__isBloom && this.__bloomExpression != null) {
      frame.addExpression(this.__bloomExpression);
    }

    // tone mapping for HDR to LDR conversion
    if (!this.__isSimple && this.__toneMappingExpression != null) {
      frame.addExpression(this.__toneMappingExpression);
    }
  }
}
