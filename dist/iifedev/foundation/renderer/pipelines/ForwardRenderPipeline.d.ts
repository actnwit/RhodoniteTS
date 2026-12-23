import type { Size } from '../../../types';
import type { RaymarchingComponent } from '../../components/Raymarching/RaymarchingComponent';
import { RnObject } from '../../core/RnObject';
import { type ToneMappingTypeEnum } from '../../definitions';
import type { Material } from '../../materials/core/Material';
import { Err, Ok } from '../../misc/Result';
import type { Engine } from '../../system/Engine';
import type { CubeTexture } from '../../textures/CubeTexture';
import { Environment } from '../Environment';
import { Expression } from '../Expression';
import { Frame } from '../Frame';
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
export declare class ForwardRenderPipeline extends RnObject {
    private __width;
    private __height;
    private __isShadow;
    private __isBloom;
    private __isSimple;
    private __isTemporalAA;
    private __temporalAA?;
    private __shadowMapSize;
    private __frame?;
    private __frameBufferMultiView?;
    private __frameBufferMultiViewBlit?;
    private __frameBufferMultiViewBlitBackBuffer?;
    private __frameBufferMsaa?;
    private __frameBufferResolve?;
    private __frameBufferResolveForReference?;
    private __initialExpression?;
    /**
     * The WebXR multiview mode the render targets were built for (`Config.multiViewForWebVR`).
     * The targets and the compiled shaders depend on it, so a change during a session rebuilds
     * them (see `__updateRenderTargetsForMultiViewModeChange`).
     */
    private __lastMultiViewMode;
    /** Screen-space background material and its buffer-less full-screen pass. */
    private __backgroundMaterial?;
    private __backgroundExpression?;
    private __backgroundRenderPass?;
    /** main expressions */
    private __expressions;
    private __gizmoExpression;
    private __generateMipmapsExpression?;
    private __multiViewBlitBackBufferExpression?;
    private __multiViewBlitExpression?;
    private __bloomExpression?;
    private __toneMappingExpression?;
    private __toneMappingMaterial?;
    private __transparentOnlyExpressions;
    private __drawFunc?;
    /**
     * The image-based lighting environment of the pipeline. It is assigned to the render passes of the expressions
     * that have no environment, and to the raymarching passes.
     */
    private __environment;
    private __samplerForBackBuffer?;
    private __toneMappingType;
    private __bloomHelper;
    private __shadowSystem?;
    private __shadowExpressions;
    private __entitiesForShadow;
    /** Raymarching (SDF) materials, passes and shadow casters. */
    private __raymarching;
    private __engine;
    constructor(engine: Engine);
    /**
     * Destroys all allocated 3D API resources including frame buffers and textures.
     *
     * @remarks
     * This method is called internally during resize operations and cleanup.
     * It ensures proper resource management by releasing GPU memory.
     *
     * @internal
     */
    private __destroyResources;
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
    setup(canvasWidth: number, canvasHeight: number, { isShadow, isBloom, shadowMapSize, isSimple, isTemporalAA }?: {
        isBloom?: boolean | undefined;
        isShadow?: boolean | undefined;
        isSimple?: boolean | undefined;
        isTemporalAA?: boolean | undefined;
        shadowMapSize?: number | undefined;
    }): Promise<Err<unknown, undefined> | Ok<unknown, unknown>>;
    /**
     * Whether WebXR is rendering with multiview (one multiview draw writes both eye layers).
     */
    private __isMultiViewMode;
    /**
     * Rebuilds the render targets and invalidates the shaders when the WebXR multiview mode
     * changes during a session.
     *
     * The pipeline picks the multiview targets and the `WEBGL2_MULTI_VIEW` shader definitions
     * when it is set up. Without this rebuild, flipping `Config.multiViewForWebVR` while a
     * session is running keeps the single-display camera path: the scene is drawn once with
     * one eye's camera and both eyes show the same image.
     */
    private __updateRenderTargetsForMultiViewModeChange;
    /**
     * Gets the main frame buffer used for back buffer operations.
     *
     * @returns The frame buffer for back buffer operations, or undefined if not available
     *
     * @internal
     */
    private __getMainFrameBufferBackBuffer;
    /**
     * Gets the main frame buffer used for resolve operations.
     *
     * @returns The frame buffer for resolve operations, or undefined if not available
     *
     * @internal
     */
    private __getMainFrameBufferResolve;
    /**
     * Gets the main frame buffer used for rendering operations.
     *
     * @returns The main frame buffer, or undefined if not available
     *
     * @internal
     */
    private __getMainFrameBuffer;
    /**
     * Whether temporal anti-aliasing is used: requested in setup, not in the simple mode, and not in WebXR mode
     * (the eye cameras are not jittered, and stereo rendering keeps MSAA).
     */
    private __isTemporalAAActive;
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
    setExpressions(expressions: Expression[], options?: {
        isTransmission: boolean;
    }): void;
    setGizmoExpression(expression: Expression): void;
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
    startRenderLoop(func: (frame: Frame) => void): Err<unknown, undefined> | Ok<unknown, unknown>;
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
    draw(): void;
    /**
     * Whether temporal anti-aliasing is enabled (requested in setup and supported by the current render targets).
     */
    get isTemporalAA(): boolean;
    /**
     * Discards the accumulated history of temporal anti-aliasing, so that the next frame does not blend with the
     * previous frames. Call it when the view changes discontinuously (e.g. a camera cut).
     */
    resetTemporalAAHistory(): void;
    /**
     * The weight of the current frame in the temporal anti-aliasing blend for pixels that move by a pixel per frame
     * or more (0-1, default 0.1). Larger values react faster to changes and smooth less.
     */
    set temporalAACurrentFrameWeight(weight: number);
    get temporalAACurrentFrameWeight(): number;
    /**
     * The weight of the current frame in the temporal anti-aliasing blend for pixels that do not move (0-1, default
     * 0.04). Smaller values average more frames of the jitter sequence, which steadies the edges of still images;
     * slower pixels interpolate between this weight and {@link ForwardRenderPipeline.temporalAACurrentFrameWeight}.
     */
    set temporalAAStaticFrameWeight(weight: number);
    get temporalAAStaticFrameWeight(): number;
    /**
     * Sets the size of the variance clipping box of the temporal anti-aliasing history in standard deviations
     * (default 1). A large value effectively disables the clipping, which makes wrong motion vectors visible as
     * trails. For debugging.
     *
     * @internal
     */
    _setTemporalAAVarianceClipGamma(gamma: number): void;
    /**
     * Jitters the camera and keeps the previous frame state for temporal anti-aliasing. Runs before Engine.process.
     */
    private __prepareTemporalAAFrame;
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
    setNeedsShadowMapRefresh(): void;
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
    resize(width: Size, height: Size): Err<unknown, undefined> | Ok<unknown, unknown>;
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
    setIBLTextures(diffuse: CubeTexture, specular: CubeTexture, sheen?: CubeTexture): void;
    /**
     * Gets the initial expression used for buffer clearing and setup.
     *
     * @returns The initial expression, or undefined if not available
     *
     * @remarks
     * The initial expression is automatically created during setup and handles
     * clearing of color and depth buffers before main rendering begins.
     */
    getInitialExpression(): Expression | undefined;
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
    setBackgroundMaterial(material: Material): void;
    /**
     * Gets the material used to draw the screen-space background.
     *
     * @returns The background material, or undefined when no background is drawn
     */
    getBackgroundMaterial(): Material | undefined;
    /**
     * Stops drawing the screen-space background.
     *
     * The material itself is not destroyed; the caller keeps ownership of it.
     */
    removeBackgroundMaterial(): void;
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
    getToneMappingExpression(): Expression | undefined;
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
    setDiffuseIBLContribution(value: number): void;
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
    setSpecularIBLContribution(value: number): void;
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
    setIBLRotation(radian: number): void;
    /**
     * Internal method to configure expressions for opaque and blended rendering.
     *
     * @param expressions - Array of expressions to configure
     * @param options - Configuration options
     * @param options.isTransmission - Whether transmission rendering is enabled
     *
     * @internal
     */
    private __setExpressionsInner;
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
    private __setTransparentExpressionsForTransmission;
    /**
     * Refreshes the back buffer texture on all transparent materials.
     * This is useful when materials are dynamically changed and need to have
     * the back buffer texture re-applied for transmission rendering.
     *
     * Call this method after changing materials on entities that use transmission
     * to ensure the back buffer texture is properly set.
     */
    refreshBackBufferTextureOnTransparentMaterials(): void;
    /**
     * Creates and configures the initial expression for buffer clearing.
     *
     * @returns The configured initial expression
     *
     * @internal
     */
    private __setupInitialExpression;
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
    private __createRenderTargets;
    /**
     * Sets up an expression for generating mipmaps on resolve frame buffers.
     *
     * @param resolveFramebuffer2 - The frame buffer to generate mipmaps for
     * @returns The configured mipmap generation expression
     *
     * @internal
     */
    private __setupGenerateMipmapsExpression;
    /**
     * Sets up an expression for blitting multi-view rendering to back buffer.
     *
     * @param multiViewFrameBuffer - The multi-view frame buffer to blit from
     * @returns The configured blit expression
     *
     * @internal
     */
    private __setupMultiViewBlitBackBufferExpression;
    /**
     * Sets up an expression for blitting multi-view rendering results.
     *
     * @param multiViewFrameBuffer - The multi-view frame buffer to blit from
     * @returns The configured blit expression
     *
     * @internal
     */
    private __setupMultiViewBlitExpression;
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
    private __setupToneMappingExpression;
    /**
     * Creates a frame buffer for depth moment shadow mapping.
     *
     * @param shadowMapSize - Size of the shadow map in pixels
     * @returns The configured depth moment frame buffer
     *
     * @internal
     */
    private __setupDepthMomentFramebuffer;
    /**
     * Assigns the pipeline's environment to the render passes of the expressions that have no environment.
     * A render pass with its own environment keeps it.
     *
     * @internal
     */
    private __assignEnvironment;
    /**
     * The image-based lighting environment of the pipeline: the IBL cube maps and settings set by
     * {@link setIBLTextures}, {@link setDiffuseIBLContribution}, {@link setSpecularIBLContribution} and
     * {@link setIBLRotation}. The render passes of the expressions without an environment of their own use it.
     */
    getEnvironment(): Environment;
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
    setToneMappingType(type: ToneMappingTypeEnum): void;
    /**
     * Creates the screen-space background expression.
     *
     * The background is drawn by a buffer-less full-screen pass before the shadow,
     * raymarching and opaque expressions, with depth test and depth write disabled.
     * It therefore has no depth: scene geometry and SDFs always composite over it,
     * regardless of their distance from the camera.
     */
    private __setupBackgroundExpression;
    /**
     * Points a buffer-less full-screen pass at the pipeline's main render targets, including
     * the MSAA resolve targets the transmission pass and mipmap generation read.
     */
    private __configureMainFrameBufferPassTargets;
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
    setRaymarchingComponentMaterial(component: RaymarchingComponent, material: Material): void;
    /**
     * Gets the raymarching material assigned to a component.
     * @param component - The component whose material is requested
     */
    getRaymarchingComponentMaterial(component: RaymarchingComponent): Material | undefined;
    /**
     * Removes the raymarching material of a component so it stops rendering.
     * @param component - The component whose material is removed
     */
    removeRaymarchingComponentMaterial(component: RaymarchingComponent): void;
    /**
     * Legacy single-material API: renders all components with one merged material.
     *
     * Ignored while per-component materials are assigned ({@link setRaymarchingComponentMaterial}).
     *
     * @param material - The material built from `collectRrnJson`
     */
    setRaymarchingMaterial(material: Material): void;
    getRaymarchingMaterial(): Material | undefined;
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
    refreshRaymarchingShadowMaterial(): void;
    /** The regular (spot / directional) SDF shadow caster material (for tests/debugging). */
    getRaymarchingShadowMaterial(): Material | undefined;
    /** The regular SDF shadow caster material of one component (for tests/debugging). */
    getRaymarchingComponentShadowMaterial(component: RaymarchingComponent): Material | undefined;
    /** Materials outside mesh primitives that still receive shadows (the raymarching materials). */
    private __getAdditionalShadowMaterials;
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
    private __setUpExpressionsForRendering;
}
