// src/foundation/core/Config.ts
import { Logger, LogLevel } from "../misc/Logger.js";
var Config = class {
  constructor(initDescription = {}) {
    /**　The number of scenegraph components per buffer view */
    this.scenegraphComponentCountPerBufferView = 1e3;
    /**　The number of skeletal components per buffer view */
    this.skeletalComponentCountPerBufferView = 100;
    /**　The number of camera components per buffer view */
    this.cameraComponentCountPerBufferView = 1;
    /**
     * The number of light components per buffer view.
     * Every new buffer view changes the generated shader getters and recompiles all shaders,
     * so this is large enough for scenes with many lights.
     */
    this.lightComponentCountPerBufferView = 64;
    /**
     * The maximum number of lights that can cast shadows at the same time.
     * This is also the length of the per-light arrays of the MToon 0.x shader.
     *
     * @remarks
     * 0 disables the per-light shadow map slots: the shaders compile out the shadow sampling and no shadow map
     * textures are created. The shader arrays themselves cannot have a length of 0, so they use
     * {@link Config.maxLightNumberOrOne} instead. Negative and NaN values are treated as 0.
     */
    this.bj = 6;
    /**
     * Whether Clustered Forward rendering is enabled.
     * When enabled, each fragment evaluates only the lights whose range reaches the cluster (froxel) of the fragment.
     * Lights without a range limit and directional lights are always evaluated.
     */
    this.isClusteredForwardEnabled = true;
    /** Where the light clusters are built. See {@link ClusteredForwardBuildMode}. */
    this.clusteredForwardBuildMode = "auto";
    /**
     * The number of clusters along the screen X, screen Y and view depth axes.
     *
     * @remarks
     * The default puts about a 40 pixel tile on a 1920x1080 canvas. The screen tiles should stay roughly 30-40 pixels
     * at the rendered resolution: a coarser grid lets many lights share each cluster (the cost is paid by every
     * fragment), and a finer grid increases the per-frame cluster build cost (the cost is paid once per frame, and the
     * build is proportional to the cluster count in the current implementation).
     */
    this.clusteredForwardGridSize = [48, 27, 48];
    /**
     * The maximum number of cameras whose light clusters are built in one frame.
     * The other cameras evaluate all lights.
     */
    this.clusteredForwardMaxViewNumber = 4;
    /**
     * The light clusters are built only when the number of lights that can be culled (point and spot lights with a
     * range, including an automatic range of {@link Config.lightAutoRangeThreshold}) and emit light (an intensity
     * greater than 0) is at least this value. With fewer lights, every fragment evaluates all lights as in plain forward
     * rendering, which skips the cluster build and the cluster lookup of the fragment shaders.
     *
     * @remarks
     * The default value 1 is the measured break-even point of both backends: on Apple M2 Max (Chrome, ANGLE-Metal /
     * Dawn-Metal) with a full-screen 2048x2048 PBR surface, the GPU frame time with and without clusters was
     * (ratio = clustered / plain forward, lower is better; a range is the spread of several runs):
     *
     * | Lights | WebGL2 (radius 3 / 6)  | WebGPU (radius 3 / 6) |
     * |--------|------------------------|-----------------------|
     * | 1      | 0.90-0.92 / 0.82-1.09  | 0.83 / 0.92           |
     * | 2      | 0.64 / 0.76-0.84       | 0.61 / 0.76           |
     * | 3      | 0.62 / 0.72            | 0.49 / 0.66           |
     * | 8      | 0.42 / 0.62            | 0.32 / 0.51           |
     *
     * (A light with the radius 3 or 6 covers about 7% or 28% of the screen.) The cluster lookup costs about half a
     * light in both backends. The Classic shader and a moving camera (clusters rebuilt every frame) gave the same
     * break-even points. Lights that cover the whole screen can not be culled, so clustering them is always a few
     * percent slower (WebGL2 2-3%, WebGPU 1-11%) whatever this value is. Raise this value for such scenes.
     * Other GPUs may differ.
     */
    this.clusteredForwardMinLocalLightNumber = 1;
    /**
     * The maximum number of lights in the list of each cluster.
     *
     * @remarks
     * Every cluster keeps at most this many lights. When the number of local lights is greater than this value, the
     * lights are sorted by their view depth and each cluster keeps the nearest ones, so the lights that are dropped
     * are the farthest ones. The cost of a fragment is bounded by this value.
     *
     * Memory per camera: about `16 * clusterCount * ceil(value / 4)` bytes, where clusterCount is the product of
     * {@link Config.clusteredForwardGridSize} (62,208 by default). The default 96 is about 25 MB per camera.
     */
    this.clusteredForwardLightCapacityPerCluster = 96;
    /** The maximum number of enabled lights that are shaded. The other lights are ignored. (max: 65535) */
    this.maxLightListLength = 1024;
    /**
     * When greater than 0, point and spot lights without a range get an effective range where their intensity
     * (the maximum of color * intensity, divided by the squared distance) falls to this value.
     * This makes those lights fade out smoothly at that distance and lets Clustered Forward rendering cull them.
     * 0 (default) disables it. Lights with a range and directional lights are not affected.
     *
     * @remarks
     * The effective range is `R = sqrt(max(color) * intensity / lightAutoRangeThreshold)`. With the range window
     * of the shaders (`(1 - (d / R)^4) / d^2`), the difference from the unlimited inverse-square falloff at the
     * distance `d` is `lightAutoRangeThreshold * (d / R)^2`. So this value is the upper bound of the error added to
     * the linear brightness (for the diffuse lighting of a white surface facing the light). The error is largest at
     * the border of the range and smaller inside it.
     *
     * Reference values (without tone mapping, exposure 1):
     *
     * | Value  | Range (intensity 1 / 10) | Effect on the image |
     * |--------|--------------------------|---------------------|
     * | 0.0003 | 58 / 183                 | Practically lossless, but the range is so large that the lights are rarely culled. |
     * | 0.001  | 32 / 100                 | At most about 3/255 even on a black background. Not noticeable on lit surfaces. Recommended starting point. |
     * | 0.003  | 18 / 58                  | Hardly noticeable in scenes with ambient light or IBL. |
     * | 0.01   | 10 / 32                  | On a dark background, the tail of the light fades out a little early. About 3/255 on lit surfaces. |
     *
     * Tips:
     * - Compare the resulting range with the visible area and the spacing of the lights. A range larger than them
     *   puts the light in almost every cluster, so it does not make rendering faster.
     * - Scale the value with the brightness level of the scene. For example, when the light intensities are in the
     *   hundreds and the exposure brings them down, scale the value by the same factor. About 1/300 to 1/1000 of the
     *   typical brightness of the scene is a good guide.
     * - Use a smaller value for dark scenes or when the exposure brightens dark areas, where the cut-off tail is
     *   more noticeable.
     * - The error of specular highlights on glossy surfaces can be larger than the table above, but the light is
     *   weak near the border of the range, so it is rarely noticeable.
     * - Set this when initializing the engine. A change at runtime takes effect for each light when the light is
     *   updated next.
     */
    this.lightAutoRangeThreshold = 0;
    /**
     * Scales the effective range of the point and spot lights, and raises their intensity to compensate.
     * A shorter range reaches fewer clusters, so fewer fragments evaluate the light in Clustered Forward rendering.
     *
     * @remarks
     * `1` (default) applies no adjustment. The measured presets are:
     *
     * | lightRangeScale | Intensity | GPU frame time (measured)  |
     * |-----------------|-----------|----------------------------|
     * | 1               | x1        | 5.5-6.4 ms                 |
     * | 0.9             | x1.16     | 4.2-4.5 ms (-20 to -24%)   |
     * | 0.8             | x1.35     | 3.1-3.2 ms (-43 to -50%)   |
     *
     * The measurement is a Sponza scene with 1000 animated point lights (WebGPU, 1920x1080, clustered forward).
     * Intermediate values interpolate the measured intensity factors: `1 -> 1`, `0.9 -> 1.16`, `0.8 -> 1.35`,
     * and below 0.8 the last slope continues. A constant factor cannot compensate the range window exactly: with
     * a shorter range the falloff `(1 - (d / range)^4)^4 / d^2` is slightly dimmer at mid distances, and the lights
     * fade out closer to their centers. 0.9 changes only 0.1% of the pixels by more than 32/255; 0.8 changes about
     * 7% of the pixels that much (the lit area of each light becomes smaller).
     *
     * The engine does not change this value by itself. An application that targets a frame budget can adjust it
     * at runtime (for example, from the measured GPU time and the display refresh interval).
     *
     * Only point and spot lights with a positive effective range are adjusted. Directional lights and lights without
     * a range limit are unchanged. The values of `LightComponent.range` and `LightComponent.intensity` themselves are
     * not modified: only the values uploaded to the GPU (and read by the light clusters and the shaders) are scaled,
     * so all rendering paths see the same light.
     */
    this.cj = 1;
    /**
     * Number of instances of each material type to be placed consecutively in memory.
     * This is on the memory layout, and the number of material instances that can be generated is not limited by this setting.
     * If this limit is exceeded, the material type is internally treated as a separate material type.
     */
    this.materialCountPerBufferView = 100;
    /**
     * Forces the bone data type of all SkeletalComponents.
     * When undefined (default), each SkeletalComponent uses its own bone data type
     * (see SkeletalComponent.setBoneDataType). Importers choose Vec4x1 or Vec4x2 automatically,
     * and other SkeletalComponents default to Vec4x2.
     */
    this.boneDataType = void 0;
    /**　Whether the UBO is enabled */
    this.isUboEnabled = false;
    /**　Whether to cache the WebGPU render bundles */
    this.cacheWebGpuRenderBundles = true;
    /**　Whether to output the CG API debug console */
    this.cgApiDebugConsoleOutput = false;
    /**　Whether to enable multi-view extension for WebVR */
    this.multiViewForWebVR = false;
    /**　The scale of the physics time interval */
    this.physicsTimeIntervalScale = 1;
    /**　Whether the device is a mobile device */
    this.isMobile = false;
    /** The buffer size division ratios for GPU instance data usage */
    this.bufferSizeDivisionRatiosForGPUInstanceDataUsage = [1 / 32, 5 / 32, 6 / 32, 12 / 32];
    /** The minimum log level that will be output. Messages below this level are ignored. */
    this.logLevel = LogLevel.Warn;
    /**
     * Whether to enable WebGL multi-draw rendering.
     * When enabled (and supported), primitives sharing a source Buffer are merged into shared
     * vertex/index buffers and consecutive draws with the same state are issued with WEBGL_multi_draw.
     */
    this.isMultiDrawEnabled = true;
    /**
     * Whether to render a depth prepass for the opaque primitives of the main render passes (WebGPU only).
     *
     * @remarks
     * The prepass draws the opaque primitives with a depth-only pipeline before the color pass, and the color pass
     * tests the depth with `less-equal`. Hidden fragments are rejected before the fragment shader, so the cost of the
     * prepass (vertex processing and a trivial fragment shader) is traded for the shading of the overdrawn fragments.
     *
     * Primitives that alpha test (Mask), alpha-to-coverage, discard for wireframe, or blend are not part of the prepass:
     * they keep their normal draw, depth test and depth write. A material that discards in another way should not be
     * used with this option. At exactly coplanar surfaces the visible surface can change, because the color pass passes
     * fragments whose depth is equal to the prepass depth (a few hundred pixels on a Sponza-scale scene).
     *
     * Render passes with a material override (shadow maps, post effects and other helper passes) are not affected.
     * The prepass is per render pass, so stereo rendering runs it once per eye. The WebGL2 backend ignores this option
     * (its multi-draw path keeps the material order).
     *
     * @remarks
     * Measured on the 1000-point-light Sponza (WebGPU, Apple M2 Max): the GPU time fell by about 5-7% (1280x720:
     * 4.46 -> 4.13 ms) and the frame wall time by about 0-10% (the run was thermally throttled, so treat the wall
     * number as an upper bound). The gain grows with the amount of overdrawn shading. The default is off because the
     * extra geometry pass hurts scenes with little overdraw or heavy vertex shaders.
     */
    this.isDepthPrepassEnabled = false;
    /**
     * Whether to cull the instances against the view frustum on the GPU (WebGPU only).
     *
     * @remarks
     * Each frame, one compute pass tests the instances of the drawn meshes against the frustum of the render pass camera
     * and writes the visible instances and their count for indirect draws (`drawIndexedIndirect`). The render bundles
     * record the indirect draws, so they no longer have to be re-recorded when the camera moves and the set of visible
     * objects changes, and the instances of an instanced mesh are culled one by one.
     *
     * Meshes with skinning or blend shapes are culled on the GPU too when `isComputeSkinningEnabled` is true (their
     * vertices are deformed by a compute shader, which also computes their bounding boxes); otherwise they keep the CPU
     * frustum culling. A culled mesh still records its (zero-instance) draw, so its pipeline and bind groups are still set.
     * The WebGL2 backend ignores this option. `MeshRendererComponent._isFrustumCullingEnabled = false` disables both
     * the CPU and the GPU culling.
     */
    this.isGpuCullingEnabled = true;
    /**
     * Whether to deform (morph, then skin) the vertices of the meshes with skinning or blend shapes in a compute shader
     * (WebGPU only, used with `isGpuCullingEnabled`).
     *
     * @remarks
     * Once per frame, a compute pass applies the blend shapes and the skinning to the vertices of each instance of such
     * meshes and computes the bounding box of each deformed instance. The vertex shaders read the deformed vertices
     * instead of deforming them in every render pass (e.g. the shadow and depth prepasses), and the GPU frustum culling
     * tests the deformed bounding boxes, so these meshes are culled per instance on the GPU like the other meshes.
     * The draws that are not GPU culled (e.g. when the culling tables are full or for a multi-view pass) keep the
     * vertex shader deformation.
     */
    this.isComputeSkinningEnabled = true;
    /**
     * Whether the engine turns `isComputeSkinningEnabled` off automatically on a GPU whose driver is known to misrender
     * the compute deformation (WebGPU only).
     *
     * @remarks
     * The browser exposes no driver version, so the workaround is keyed on the GPU names in
     * `computeDeformationBrokenGpuPatterns` (`src/foundation/system/GpuDriverWorkarounds.ts`). Only GPUs whose failure
     * was observed are listed; currently that is the Adreno 740 (Meta Quest 3 / Quest 3S), where a skinned morphing mesh
     * fed by the compute deformation was not drawn at all while the same mesh rendered correctly through the vertex
     * shader deformation. On such a GPU the skinned and morphing meshes keep the CPU culling and deform in the vertex
     * shaders, while the other meshes keep the GPU culling; the detected GPU name is logged and stored in
     * `EngineState.computeSkinningWorkaroundGpu`. Set this to false to keep the compute deformation everywhere.
     */
    this.isComputeSkinningWorkaroundEnabled = true;
    if (initDescription.scenegraphComponentCountPerBufferView !== void 0) {
      this.scenegraphComponentCountPerBufferView = initDescription.scenegraphComponentCountPerBufferView;
    }
    if (initDescription.skeletalComponentCountPerBufferView !== void 0) {
      this.skeletalComponentCountPerBufferView = initDescription.skeletalComponentCountPerBufferView;
    }
    if (initDescription.cameraComponentCountPerBufferView !== void 0) {
      this.cameraComponentCountPerBufferView = initDescription.cameraComponentCountPerBufferView;
    }
    if (initDescription.lightComponentCountPerBufferView !== void 0) {
      this.lightComponentCountPerBufferView = initDescription.lightComponentCountPerBufferView;
    }
    if (initDescription.maxLightNumber !== void 0) {
      this.maxLightNumber = initDescription.maxLightNumber;
    }
    if (initDescription.materialCountPerBufferView !== void 0) {
      this.materialCountPerBufferView = initDescription.materialCountPerBufferView;
    }
    if (initDescription.boneDataType !== void 0) {
      this.boneDataType = initDescription.boneDataType;
    }
    if (initDescription.isUboEnabled !== void 0) {
      this.isUboEnabled = initDescription.isUboEnabled;
    }
    if (initDescription.eventTargetDom !== void 0) {
      this.eventTargetDom = initDescription.eventTargetDom;
    }
    if (initDescription.cacheWebGpuRenderBundles !== void 0) {
      this.cacheWebGpuRenderBundles = initDescription.cacheWebGpuRenderBundles;
    }
    if (initDescription.cgApiDebugConsoleOutput !== void 0) {
      this.cgApiDebugConsoleOutput = initDescription.cgApiDebugConsoleOutput;
    }
    if (initDescription.multiViewForWebVR !== void 0) {
      this.multiViewForWebVR = initDescription.multiViewForWebVR;
    }
    if (initDescription.physicsTimeIntervalScale !== void 0) {
      this.physicsTimeIntervalScale = initDescription.physicsTimeIntervalScale;
    }
    if (initDescription.isMobile !== void 0) {
      this.isMobile = initDescription.isMobile;
    }
    if (initDescription.bufferSizeDivisionRatiosForGPUInstanceDataUsage !== void 0) {
      this.bufferSizeDivisionRatiosForGPUInstanceDataUsage = initDescription.bufferSizeDivisionRatiosForGPUInstanceDataUsage;
    }
    if (initDescription.logLevel !== void 0) {
      this.logLevel = initDescription.logLevel;
    }
    if (initDescription.isMultiDrawEnabled !== void 0) {
      this.isMultiDrawEnabled = initDescription.isMultiDrawEnabled;
    }
    if (initDescription.isDepthPrepassEnabled !== void 0) {
      this.isDepthPrepassEnabled = initDescription.isDepthPrepassEnabled;
    }
    if (initDescription.isGpuCullingEnabled !== void 0) {
      this.isGpuCullingEnabled = initDescription.isGpuCullingEnabled;
    }
    if (initDescription.isComputeSkinningEnabled !== void 0) {
      this.isComputeSkinningEnabled = initDescription.isComputeSkinningEnabled;
    }
    if (initDescription.isComputeSkinningWorkaroundEnabled !== void 0) {
      this.isComputeSkinningWorkaroundEnabled = initDescription.isComputeSkinningWorkaroundEnabled;
    }
    if (initDescription.isClusteredForwardEnabled !== void 0) {
      this.isClusteredForwardEnabled = initDescription.isClusteredForwardEnabled;
    }
    if (initDescription.clusteredForwardBuildMode !== void 0) {
      this.clusteredForwardBuildMode = initDescription.clusteredForwardBuildMode;
    }
    if (initDescription.clusteredForwardGridSize !== void 0) {
      this.clusteredForwardGridSize = [...initDescription.clusteredForwardGridSize];
    }
    if (initDescription.clusteredForwardMinLocalLightNumber !== void 0) {
      this.clusteredForwardMinLocalLightNumber = initDescription.clusteredForwardMinLocalLightNumber;
    }
    if (initDescription.clusteredForwardMaxViewNumber !== void 0) {
      this.clusteredForwardMaxViewNumber = initDescription.clusteredForwardMaxViewNumber;
    }
    if (initDescription.clusteredForwardLightCapacityPerCluster !== void 0) {
      this.clusteredForwardLightCapacityPerCluster = initDescription.clusteredForwardLightCapacityPerCluster;
    }
    if (initDescription.maxLightListLength !== void 0) {
      this.maxLightListLength = initDescription.maxLightListLength;
    }
    if (initDescription.lightAutoRangeThreshold !== void 0) {
      this.lightAutoRangeThreshold = initDescription.lightAutoRangeThreshold;
    }
    if (initDescription.lightRangeScale !== void 0) {
      this.lightRangeScale = initDescription.lightRangeScale;
    }
  }
  /** See {@link Config.maxLightNumber}. */
  get maxLightNumber() {
    return this.bj;
  }
  /** See {@link Config.maxLightNumber}. */
  set maxLightNumber(value) {
    if (!(value >= 0)) {
      Logger.default.warn(`Config.maxLightNumber (${value}) is invalid. Values below 0 are treated as 0.`);
      this.bj = 0;
      return;
    }
    this.bj = value;
  }
  /**
   * The length-safe value of {@link Config.maxLightNumber}: `maxLightNumber`, or 1 when it is 0.
   *
   * @remarks
   * Shader arrays, material parameters and texture arrays cannot have a length of 0. The shaders use this value
   * for their per-light array sizes and loop bounds. Shadow processing itself is controlled by
   * {@link Config.maxLightNumber}: when it is 0, the shadow code is compiled out and no shadow slots are assigned.
   */
  get maxLightNumberOrOne() {
    return this.bj > 0 ? this.bj : 1;
  }
  /** See {@link Config.lightRangeScale}. */
  get lightRangeScale() {
    return this.cj;
  }
  /** See {@link Config.lightRangeScale}. */
  set lightRangeScale(value) {
    if (!(value > 0) || value > 1) {
      Logger.default.warn(`Config.lightRangeScale (${value}) is invalid. Use a value in (0, 1].`);
      this.cj = 1;
      return;
    }
    this.cj = value;
  }
};
export {
  Config
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29yZS9Db25maWcudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbIi8qKlxuICogQ29uZmlnLnRzIGlzIGEgY29uZmlndXJhdGlvbiBmaWxlIHRoYXQgY29udGFpbnMgdGhlIGNvbmZpZ3VyYXRpb24gZm9yIHRoZSBsaWJyYXJ5LlxuICovXG5cbi8qIGVzbGludC1kaXNhYmxlIHByZWZlci1jb25zdCAqL1xuaW1wb3J0IHR5cGUgeyBCb25lRGF0YVR5cGVFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQm9uZURhdGFUeXBlJztcbmltcG9ydCB7IExvZ2dlciwgTG9nTGV2ZWwgfSBmcm9tICcuLi9taXNjL0xvZ2dlcic7XG5cbnR5cGUgQ29uZmlnSW5pdERlc2NyaXB0aW9uID0ge1xuICBzY2VuZWdyYXBoQ29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3PzogbnVtYmVyO1xuICBza2VsZXRhbENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldz86IG51bWJlcjtcbiAgY2FtZXJhQ29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3PzogbnVtYmVyO1xuICBsaWdodENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldz86IG51bWJlcjtcbiAgbWF4TGlnaHROdW1iZXI/OiBudW1iZXI7XG4gIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3PzogbnVtYmVyO1xuICBib25lRGF0YVR5cGU/OiBCb25lRGF0YVR5cGVFbnVtO1xuICBpc1Vib0VuYWJsZWQ/OiBib29sZWFuO1xuICBldmVudFRhcmdldERvbT86IEhUTUxFbGVtZW50O1xuICBjYWNoZVdlYkdwdVJlbmRlckJ1bmRsZXM/OiBib29sZWFuO1xuICBjZ0FwaURlYnVnQ29uc29sZU91dHB1dD86IGJvb2xlYW47XG4gIG11bHRpVmlld0ZvcldlYlZSPzogYm9vbGVhbjtcbiAgcGh5c2ljc1RpbWVJbnRlcnZhbFNjYWxlPzogbnVtYmVyO1xuICBpc01vYmlsZT86IGJvb2xlYW47XG4gIGJ1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVUluc3RhbmNlRGF0YVVzYWdlPzogbnVtYmVyW107XG4gIGxvZ0xldmVsPzogTG9nTGV2ZWw7XG4gIGlzTXVsdGlEcmF3RW5hYmxlZD86IGJvb2xlYW47XG4gIGlzRGVwdGhQcmVwYXNzRW5hYmxlZD86IGJvb2xlYW47XG4gIGlzR3B1Q3VsbGluZ0VuYWJsZWQ/OiBib29sZWFuO1xuICBpc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQ/OiBib29sZWFuO1xuICBpc0NvbXB1dGVTa2lubmluZ1dvcmthcm91bmRFbmFibGVkPzogYm9vbGVhbjtcbiAgaXNDbHVzdGVyZWRGb3J3YXJkRW5hYmxlZD86IGJvb2xlYW47XG4gIGNsdXN0ZXJlZEZvcndhcmRCdWlsZE1vZGU/OiBDbHVzdGVyZWRGb3J3YXJkQnVpbGRNb2RlO1xuICBjbHVzdGVyZWRGb3J3YXJkR3JpZFNpemU/OiBbbnVtYmVyLCBudW1iZXIsIG51bWJlcl07XG4gIGNsdXN0ZXJlZEZvcndhcmRNYXhWaWV3TnVtYmVyPzogbnVtYmVyO1xuICBjbHVzdGVyZWRGb3J3YXJkTGlnaHRDYXBhY2l0eVBlckNsdXN0ZXI/OiBudW1iZXI7XG4gIGNsdXN0ZXJlZEZvcndhcmRNaW5Mb2NhbExpZ2h0TnVtYmVyPzogbnVtYmVyO1xuICBtYXhMaWdodExpc3RMZW5ndGg/OiBudW1iZXI7XG4gIGxpZ2h0QXV0b1JhbmdlVGhyZXNob2xkPzogbnVtYmVyO1xuICBsaWdodFJhbmdlU2NhbGU/OiBudW1iZXI7XG59O1xuXG4vKipcbiAqIFdoZXJlIHRoZSBsaWdodCBjbHVzdGVycyBvZiBDbHVzdGVyZWQgRm9yd2FyZCByZW5kZXJpbmcgYXJlIGJ1aWx0LlxuICogLSBgJ2F1dG8nYDogV2ViR1BVIGJ1aWxkcyB0aGVtIHdpdGggY29tcHV0ZSBzaGFkZXJzLCBXZWJHTDIgYnVpbGRzIHRoZW0gb24gdGhlIENQVS5cbiAqIC0gYCdjcHUnYDogQm90aCBiYWNrZW5kcyBidWlsZCB0aGVtIG9uIHRoZSBDUFUuXG4gKi9cbmV4cG9ydCB0eXBlIENsdXN0ZXJlZEZvcndhcmRCdWlsZE1vZGUgPSAnYXV0bycgfCAnY3B1JztcblxuLyoqXG4gKiBDb25maWcgaXMgYSBjb25maWd1cmF0aW9uIGNsYXNzIHRoYXQgY29udGFpbnMgdGhlIGNvbmZpZ3VyYXRpb24gZm9yIHRoZSBsaWJyYXJ5LlxuICovXG5leHBvcnQgY2xhc3MgQ29uZmlnIHtcbiAgLyoqXHUzMDAwVGhlIG51bWJlciBvZiBzY2VuZWdyYXBoIGNvbXBvbmVudHMgcGVyIGJ1ZmZlciB2aWV3ICovXG4gIHNjZW5lZ3JhcGhDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcgPSAxMDAwO1xuICAvKipcdTMwMDBUaGUgbnVtYmVyIG9mIHNrZWxldGFsIGNvbXBvbmVudHMgcGVyIGJ1ZmZlciB2aWV3ICovXG4gIHNrZWxldGFsQ29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3ID0gMTAwO1xuICAvKipcdTMwMDBUaGUgbnVtYmVyIG9mIGNhbWVyYSBjb21wb25lbnRzIHBlciBidWZmZXIgdmlldyAqL1xuICBjYW1lcmFDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcgPSAxO1xuICAvKipcbiAgICogVGhlIG51bWJlciBvZiBsaWdodCBjb21wb25lbnRzIHBlciBidWZmZXIgdmlldy5cbiAgICogRXZlcnkgbmV3IGJ1ZmZlciB2aWV3IGNoYW5nZXMgdGhlIGdlbmVyYXRlZCBzaGFkZXIgZ2V0dGVycyBhbmQgcmVjb21waWxlcyBhbGwgc2hhZGVycyxcbiAgICogc28gdGhpcyBpcyBsYXJnZSBlbm91Z2ggZm9yIHNjZW5lcyB3aXRoIG1hbnkgbGlnaHRzLlxuICAgKi9cbiAgbGlnaHRDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcgPSA2NDtcbiAgLyoqXG4gICAqIFRoZSBtYXhpbXVtIG51bWJlciBvZiBsaWdodHMgdGhhdCBjYW4gY2FzdCBzaGFkb3dzIGF0IHRoZSBzYW1lIHRpbWUuXG4gICAqIFRoaXMgaXMgYWxzbyB0aGUgbGVuZ3RoIG9mIHRoZSBwZXItbGlnaHQgYXJyYXlzIG9mIHRoZSBNVG9vbiAwLnggc2hhZGVyLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiAwIGRpc2FibGVzIHRoZSBwZXItbGlnaHQgc2hhZG93IG1hcCBzbG90czogdGhlIHNoYWRlcnMgY29tcGlsZSBvdXQgdGhlIHNoYWRvdyBzYW1wbGluZyBhbmQgbm8gc2hhZG93IG1hcFxuICAgKiB0ZXh0dXJlcyBhcmUgY3JlYXRlZC4gVGhlIHNoYWRlciBhcnJheXMgdGhlbXNlbHZlcyBjYW5ub3QgaGF2ZSBhIGxlbmd0aCBvZiAwLCBzbyB0aGV5IHVzZVxuICAgKiB7QGxpbmsgQ29uZmlnLm1heExpZ2h0TnVtYmVyT3JPbmV9IGluc3RlYWQuIE5lZ2F0aXZlIGFuZCBOYU4gdmFsdWVzIGFyZSB0cmVhdGVkIGFzIDAuXG4gICAqL1xuICBwcml2YXRlIF9fbWF4TGlnaHROdW1iZXIgPSA2O1xuICAvKiogU2VlIHtAbGluayBDb25maWcubWF4TGlnaHROdW1iZXJ9LiAqL1xuICBnZXQgbWF4TGlnaHROdW1iZXIoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX21heExpZ2h0TnVtYmVyO1xuICB9XG4gIC8qKiBTZWUge0BsaW5rIENvbmZpZy5tYXhMaWdodE51bWJlcn0uICovXG4gIHNldCBtYXhMaWdodE51bWJlcih2YWx1ZTogbnVtYmVyKSB7XG4gICAgaWYgKCEodmFsdWUgPj0gMCkpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oYENvbmZpZy5tYXhMaWdodE51bWJlciAoJHt2YWx1ZX0pIGlzIGludmFsaWQuIFZhbHVlcyBiZWxvdyAwIGFyZSB0cmVhdGVkIGFzIDAuYCk7XG4gICAgICB0aGlzLl9fbWF4TGlnaHROdW1iZXIgPSAwO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fbWF4TGlnaHROdW1iZXIgPSB2YWx1ZTtcbiAgfVxuICAvKipcbiAgICogVGhlIGxlbmd0aC1zYWZlIHZhbHVlIG9mIHtAbGluayBDb25maWcubWF4TGlnaHROdW1iZXJ9OiBgbWF4TGlnaHROdW1iZXJgLCBvciAxIHdoZW4gaXQgaXMgMC5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogU2hhZGVyIGFycmF5cywgbWF0ZXJpYWwgcGFyYW1ldGVycyBhbmQgdGV4dHVyZSBhcnJheXMgY2Fubm90IGhhdmUgYSBsZW5ndGggb2YgMC4gVGhlIHNoYWRlcnMgdXNlIHRoaXMgdmFsdWVcbiAgICogZm9yIHRoZWlyIHBlci1saWdodCBhcnJheSBzaXplcyBhbmQgbG9vcCBib3VuZHMuIFNoYWRvdyBwcm9jZXNzaW5nIGl0c2VsZiBpcyBjb250cm9sbGVkIGJ5XG4gICAqIHtAbGluayBDb25maWcubWF4TGlnaHROdW1iZXJ9OiB3aGVuIGl0IGlzIDAsIHRoZSBzaGFkb3cgY29kZSBpcyBjb21waWxlZCBvdXQgYW5kIG5vIHNoYWRvdyBzbG90cyBhcmUgYXNzaWduZWQuXG4gICAqL1xuICBnZXQgbWF4TGlnaHROdW1iZXJPck9uZSgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fbWF4TGlnaHROdW1iZXIgPiAwID8gdGhpcy5fX21heExpZ2h0TnVtYmVyIDogMTtcbiAgfVxuICAvKipcbiAgICogV2hldGhlciBDbHVzdGVyZWQgRm9yd2FyZCByZW5kZXJpbmcgaXMgZW5hYmxlZC5cbiAgICogV2hlbiBlbmFibGVkLCBlYWNoIGZyYWdtZW50IGV2YWx1YXRlcyBvbmx5IHRoZSBsaWdodHMgd2hvc2UgcmFuZ2UgcmVhY2hlcyB0aGUgY2x1c3RlciAoZnJveGVsKSBvZiB0aGUgZnJhZ21lbnQuXG4gICAqIExpZ2h0cyB3aXRob3V0IGEgcmFuZ2UgbGltaXQgYW5kIGRpcmVjdGlvbmFsIGxpZ2h0cyBhcmUgYWx3YXlzIGV2YWx1YXRlZC5cbiAgICovXG4gIGlzQ2x1c3RlcmVkRm9yd2FyZEVuYWJsZWQgPSB0cnVlO1xuICAvKiogV2hlcmUgdGhlIGxpZ2h0IGNsdXN0ZXJzIGFyZSBidWlsdC4gU2VlIHtAbGluayBDbHVzdGVyZWRGb3J3YXJkQnVpbGRNb2RlfS4gKi9cbiAgY2x1c3RlcmVkRm9yd2FyZEJ1aWxkTW9kZTogQ2x1c3RlcmVkRm9yd2FyZEJ1aWxkTW9kZSA9ICdhdXRvJztcbiAgLyoqXG4gICAqIFRoZSBudW1iZXIgb2YgY2x1c3RlcnMgYWxvbmcgdGhlIHNjcmVlbiBYLCBzY3JlZW4gWSBhbmQgdmlldyBkZXB0aCBheGVzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgZGVmYXVsdCBwdXRzIGFib3V0IGEgNDAgcGl4ZWwgdGlsZSBvbiBhIDE5MjB4MTA4MCBjYW52YXMuIFRoZSBzY3JlZW4gdGlsZXMgc2hvdWxkIHN0YXkgcm91Z2hseSAzMC00MCBwaXhlbHNcbiAgICogYXQgdGhlIHJlbmRlcmVkIHJlc29sdXRpb246IGEgY29hcnNlciBncmlkIGxldHMgbWFueSBsaWdodHMgc2hhcmUgZWFjaCBjbHVzdGVyICh0aGUgY29zdCBpcyBwYWlkIGJ5IGV2ZXJ5XG4gICAqIGZyYWdtZW50KSwgYW5kIGEgZmluZXIgZ3JpZCBpbmNyZWFzZXMgdGhlIHBlci1mcmFtZSBjbHVzdGVyIGJ1aWxkIGNvc3QgKHRoZSBjb3N0IGlzIHBhaWQgb25jZSBwZXIgZnJhbWUsIGFuZCB0aGVcbiAgICogYnVpbGQgaXMgcHJvcG9ydGlvbmFsIHRvIHRoZSBjbHVzdGVyIGNvdW50IGluIHRoZSBjdXJyZW50IGltcGxlbWVudGF0aW9uKS5cbiAgICovXG4gIGNsdXN0ZXJlZEZvcndhcmRHcmlkU2l6ZTogW251bWJlciwgbnVtYmVyLCBudW1iZXJdID0gWzQ4LCAyNywgNDhdO1xuICAvKipcbiAgICogVGhlIG1heGltdW0gbnVtYmVyIG9mIGNhbWVyYXMgd2hvc2UgbGlnaHQgY2x1c3RlcnMgYXJlIGJ1aWx0IGluIG9uZSBmcmFtZS5cbiAgICogVGhlIG90aGVyIGNhbWVyYXMgZXZhbHVhdGUgYWxsIGxpZ2h0cy5cbiAgICovXG4gIGNsdXN0ZXJlZEZvcndhcmRNYXhWaWV3TnVtYmVyID0gNDtcbiAgLyoqXG4gICAqIFRoZSBsaWdodCBjbHVzdGVycyBhcmUgYnVpbHQgb25seSB3aGVuIHRoZSBudW1iZXIgb2YgbGlnaHRzIHRoYXQgY2FuIGJlIGN1bGxlZCAocG9pbnQgYW5kIHNwb3QgbGlnaHRzIHdpdGggYVxuICAgKiByYW5nZSwgaW5jbHVkaW5nIGFuIGF1dG9tYXRpYyByYW5nZSBvZiB7QGxpbmsgQ29uZmlnLmxpZ2h0QXV0b1JhbmdlVGhyZXNob2xkfSkgYW5kIGVtaXQgbGlnaHQgKGFuIGludGVuc2l0eVxuICAgKiBncmVhdGVyIHRoYW4gMCkgaXMgYXQgbGVhc3QgdGhpcyB2YWx1ZS4gV2l0aCBmZXdlciBsaWdodHMsIGV2ZXJ5IGZyYWdtZW50IGV2YWx1YXRlcyBhbGwgbGlnaHRzIGFzIGluIHBsYWluIGZvcndhcmRcbiAgICogcmVuZGVyaW5nLCB3aGljaCBza2lwcyB0aGUgY2x1c3RlciBidWlsZCBhbmQgdGhlIGNsdXN0ZXIgbG9va3VwIG9mIHRoZSBmcmFnbWVudCBzaGFkZXJzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgZGVmYXVsdCB2YWx1ZSAxIGlzIHRoZSBtZWFzdXJlZCBicmVhay1ldmVuIHBvaW50IG9mIGJvdGggYmFja2VuZHM6IG9uIEFwcGxlIE0yIE1heCAoQ2hyb21lLCBBTkdMRS1NZXRhbCAvXG4gICAqIERhd24tTWV0YWwpIHdpdGggYSBmdWxsLXNjcmVlbiAyMDQ4eDIwNDggUEJSIHN1cmZhY2UsIHRoZSBHUFUgZnJhbWUgdGltZSB3aXRoIGFuZCB3aXRob3V0IGNsdXN0ZXJzIHdhc1xuICAgKiAocmF0aW8gPSBjbHVzdGVyZWQgLyBwbGFpbiBmb3J3YXJkLCBsb3dlciBpcyBiZXR0ZXI7IGEgcmFuZ2UgaXMgdGhlIHNwcmVhZCBvZiBzZXZlcmFsIHJ1bnMpOlxuICAgKlxuICAgKiB8IExpZ2h0cyB8IFdlYkdMMiAocmFkaXVzIDMgLyA2KSAgfCBXZWJHUFUgKHJhZGl1cyAzIC8gNikgfFxuICAgKiB8LS0tLS0tLS18LS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tfC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tfFxuICAgKiB8IDEgICAgICB8IDAuOTAtMC45MiAvIDAuODItMS4wOSAgfCAwLjgzIC8gMC45MiAgICAgICAgICAgfFxuICAgKiB8IDIgICAgICB8IDAuNjQgLyAwLjc2LTAuODQgICAgICAgfCAwLjYxIC8gMC43NiAgICAgICAgICAgfFxuICAgKiB8IDMgICAgICB8IDAuNjIgLyAwLjcyICAgICAgICAgICAgfCAwLjQ5IC8gMC42NiAgICAgICAgICAgfFxuICAgKiB8IDggICAgICB8IDAuNDIgLyAwLjYyICAgICAgICAgICAgfCAwLjMyIC8gMC41MSAgICAgICAgICAgfFxuICAgKlxuICAgKiAoQSBsaWdodCB3aXRoIHRoZSByYWRpdXMgMyBvciA2IGNvdmVycyBhYm91dCA3JSBvciAyOCUgb2YgdGhlIHNjcmVlbi4pIFRoZSBjbHVzdGVyIGxvb2t1cCBjb3N0cyBhYm91dCBoYWxmIGFcbiAgICogbGlnaHQgaW4gYm90aCBiYWNrZW5kcy4gVGhlIENsYXNzaWMgc2hhZGVyIGFuZCBhIG1vdmluZyBjYW1lcmEgKGNsdXN0ZXJzIHJlYnVpbHQgZXZlcnkgZnJhbWUpIGdhdmUgdGhlIHNhbWVcbiAgICogYnJlYWstZXZlbiBwb2ludHMuIExpZ2h0cyB0aGF0IGNvdmVyIHRoZSB3aG9sZSBzY3JlZW4gY2FuIG5vdCBiZSBjdWxsZWQsIHNvIGNsdXN0ZXJpbmcgdGhlbSBpcyBhbHdheXMgYSBmZXdcbiAgICogcGVyY2VudCBzbG93ZXIgKFdlYkdMMiAyLTMlLCBXZWJHUFUgMS0xMSUpIHdoYXRldmVyIHRoaXMgdmFsdWUgaXMuIFJhaXNlIHRoaXMgdmFsdWUgZm9yIHN1Y2ggc2NlbmVzLlxuICAgKiBPdGhlciBHUFVzIG1heSBkaWZmZXIuXG4gICAqL1xuICBjbHVzdGVyZWRGb3J3YXJkTWluTG9jYWxMaWdodE51bWJlciA9IDE7XG4gIC8qKlxuICAgKiBUaGUgbWF4aW11bSBudW1iZXIgb2YgbGlnaHRzIGluIHRoZSBsaXN0IG9mIGVhY2ggY2x1c3Rlci5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogRXZlcnkgY2x1c3RlciBrZWVwcyBhdCBtb3N0IHRoaXMgbWFueSBsaWdodHMuIFdoZW4gdGhlIG51bWJlciBvZiBsb2NhbCBsaWdodHMgaXMgZ3JlYXRlciB0aGFuIHRoaXMgdmFsdWUsIHRoZVxuICAgKiBsaWdodHMgYXJlIHNvcnRlZCBieSB0aGVpciB2aWV3IGRlcHRoIGFuZCBlYWNoIGNsdXN0ZXIga2VlcHMgdGhlIG5lYXJlc3Qgb25lcywgc28gdGhlIGxpZ2h0cyB0aGF0IGFyZSBkcm9wcGVkXG4gICAqIGFyZSB0aGUgZmFydGhlc3Qgb25lcy4gVGhlIGNvc3Qgb2YgYSBmcmFnbWVudCBpcyBib3VuZGVkIGJ5IHRoaXMgdmFsdWUuXG4gICAqXG4gICAqIE1lbW9yeSBwZXIgY2FtZXJhOiBhYm91dCBgMTYgKiBjbHVzdGVyQ291bnQgKiBjZWlsKHZhbHVlIC8gNClgIGJ5dGVzLCB3aGVyZSBjbHVzdGVyQ291bnQgaXMgdGhlIHByb2R1Y3Qgb2ZcbiAgICoge0BsaW5rIENvbmZpZy5jbHVzdGVyZWRGb3J3YXJkR3JpZFNpemV9ICg2MiwyMDggYnkgZGVmYXVsdCkuIFRoZSBkZWZhdWx0IDk2IGlzIGFib3V0IDI1IE1CIHBlciBjYW1lcmEuXG4gICAqL1xuICBjbHVzdGVyZWRGb3J3YXJkTGlnaHRDYXBhY2l0eVBlckNsdXN0ZXIgPSA5NjtcbiAgLyoqIFRoZSBtYXhpbXVtIG51bWJlciBvZiBlbmFibGVkIGxpZ2h0cyB0aGF0IGFyZSBzaGFkZWQuIFRoZSBvdGhlciBsaWdodHMgYXJlIGlnbm9yZWQuIChtYXg6IDY1NTM1KSAqL1xuICBtYXhMaWdodExpc3RMZW5ndGggPSAxMDI0O1xuICAvKipcbiAgICogV2hlbiBncmVhdGVyIHRoYW4gMCwgcG9pbnQgYW5kIHNwb3QgbGlnaHRzIHdpdGhvdXQgYSByYW5nZSBnZXQgYW4gZWZmZWN0aXZlIHJhbmdlIHdoZXJlIHRoZWlyIGludGVuc2l0eVxuICAgKiAodGhlIG1heGltdW0gb2YgY29sb3IgKiBpbnRlbnNpdHksIGRpdmlkZWQgYnkgdGhlIHNxdWFyZWQgZGlzdGFuY2UpIGZhbGxzIHRvIHRoaXMgdmFsdWUuXG4gICAqIFRoaXMgbWFrZXMgdGhvc2UgbGlnaHRzIGZhZGUgb3V0IHNtb290aGx5IGF0IHRoYXQgZGlzdGFuY2UgYW5kIGxldHMgQ2x1c3RlcmVkIEZvcndhcmQgcmVuZGVyaW5nIGN1bGwgdGhlbS5cbiAgICogMCAoZGVmYXVsdCkgZGlzYWJsZXMgaXQuIExpZ2h0cyB3aXRoIGEgcmFuZ2UgYW5kIGRpcmVjdGlvbmFsIGxpZ2h0cyBhcmUgbm90IGFmZmVjdGVkLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgZWZmZWN0aXZlIHJhbmdlIGlzIGBSID0gc3FydChtYXgoY29sb3IpICogaW50ZW5zaXR5IC8gbGlnaHRBdXRvUmFuZ2VUaHJlc2hvbGQpYC4gV2l0aCB0aGUgcmFuZ2Ugd2luZG93XG4gICAqIG9mIHRoZSBzaGFkZXJzIChgKDEgLSAoZCAvIFIpXjQpIC8gZF4yYCksIHRoZSBkaWZmZXJlbmNlIGZyb20gdGhlIHVubGltaXRlZCBpbnZlcnNlLXNxdWFyZSBmYWxsb2ZmIGF0IHRoZVxuICAgKiBkaXN0YW5jZSBgZGAgaXMgYGxpZ2h0QXV0b1JhbmdlVGhyZXNob2xkICogKGQgLyBSKV4yYC4gU28gdGhpcyB2YWx1ZSBpcyB0aGUgdXBwZXIgYm91bmQgb2YgdGhlIGVycm9yIGFkZGVkIHRvXG4gICAqIHRoZSBsaW5lYXIgYnJpZ2h0bmVzcyAoZm9yIHRoZSBkaWZmdXNlIGxpZ2h0aW5nIG9mIGEgd2hpdGUgc3VyZmFjZSBmYWNpbmcgdGhlIGxpZ2h0KS4gVGhlIGVycm9yIGlzIGxhcmdlc3QgYXRcbiAgICogdGhlIGJvcmRlciBvZiB0aGUgcmFuZ2UgYW5kIHNtYWxsZXIgaW5zaWRlIGl0LlxuICAgKlxuICAgKiBSZWZlcmVuY2UgdmFsdWVzICh3aXRob3V0IHRvbmUgbWFwcGluZywgZXhwb3N1cmUgMSk6XG4gICAqXG4gICAqIHwgVmFsdWUgIHwgUmFuZ2UgKGludGVuc2l0eSAxIC8gMTApIHwgRWZmZWN0IG9uIHRoZSBpbWFnZSB8XG4gICAqIHwtLS0tLS0tLXwtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLXwtLS0tLS0tLS0tLS0tLS0tLS0tLS18XG4gICAqIHwgMC4wMDAzIHwgNTggLyAxODMgICAgICAgICAgICAgICAgIHwgUHJhY3RpY2FsbHkgbG9zc2xlc3MsIGJ1dCB0aGUgcmFuZ2UgaXMgc28gbGFyZ2UgdGhhdCB0aGUgbGlnaHRzIGFyZSByYXJlbHkgY3VsbGVkLiB8XG4gICAqIHwgMC4wMDEgIHwgMzIgLyAxMDAgICAgICAgICAgICAgICAgIHwgQXQgbW9zdCBhYm91dCAzLzI1NSBldmVuIG9uIGEgYmxhY2sgYmFja2dyb3VuZC4gTm90IG5vdGljZWFibGUgb24gbGl0IHN1cmZhY2VzLiBSZWNvbW1lbmRlZCBzdGFydGluZyBwb2ludC4gfFxuICAgKiB8IDAuMDAzICB8IDE4IC8gNTggICAgICAgICAgICAgICAgICB8IEhhcmRseSBub3RpY2VhYmxlIGluIHNjZW5lcyB3aXRoIGFtYmllbnQgbGlnaHQgb3IgSUJMLiB8XG4gICAqIHwgMC4wMSAgIHwgMTAgLyAzMiAgICAgICAgICAgICAgICAgIHwgT24gYSBkYXJrIGJhY2tncm91bmQsIHRoZSB0YWlsIG9mIHRoZSBsaWdodCBmYWRlcyBvdXQgYSBsaXR0bGUgZWFybHkuIEFib3V0IDMvMjU1IG9uIGxpdCBzdXJmYWNlcy4gfFxuICAgKlxuICAgKiBUaXBzOlxuICAgKiAtIENvbXBhcmUgdGhlIHJlc3VsdGluZyByYW5nZSB3aXRoIHRoZSB2aXNpYmxlIGFyZWEgYW5kIHRoZSBzcGFjaW5nIG9mIHRoZSBsaWdodHMuIEEgcmFuZ2UgbGFyZ2VyIHRoYW4gdGhlbVxuICAgKiAgIHB1dHMgdGhlIGxpZ2h0IGluIGFsbW9zdCBldmVyeSBjbHVzdGVyLCBzbyBpdCBkb2VzIG5vdCBtYWtlIHJlbmRlcmluZyBmYXN0ZXIuXG4gICAqIC0gU2NhbGUgdGhlIHZhbHVlIHdpdGggdGhlIGJyaWdodG5lc3MgbGV2ZWwgb2YgdGhlIHNjZW5lLiBGb3IgZXhhbXBsZSwgd2hlbiB0aGUgbGlnaHQgaW50ZW5zaXRpZXMgYXJlIGluIHRoZVxuICAgKiAgIGh1bmRyZWRzIGFuZCB0aGUgZXhwb3N1cmUgYnJpbmdzIHRoZW0gZG93biwgc2NhbGUgdGhlIHZhbHVlIGJ5IHRoZSBzYW1lIGZhY3Rvci4gQWJvdXQgMS8zMDAgdG8gMS8xMDAwIG9mIHRoZVxuICAgKiAgIHR5cGljYWwgYnJpZ2h0bmVzcyBvZiB0aGUgc2NlbmUgaXMgYSBnb29kIGd1aWRlLlxuICAgKiAtIFVzZSBhIHNtYWxsZXIgdmFsdWUgZm9yIGRhcmsgc2NlbmVzIG9yIHdoZW4gdGhlIGV4cG9zdXJlIGJyaWdodGVucyBkYXJrIGFyZWFzLCB3aGVyZSB0aGUgY3V0LW9mZiB0YWlsIGlzXG4gICAqICAgbW9yZSBub3RpY2VhYmxlLlxuICAgKiAtIFRoZSBlcnJvciBvZiBzcGVjdWxhciBoaWdobGlnaHRzIG9uIGdsb3NzeSBzdXJmYWNlcyBjYW4gYmUgbGFyZ2VyIHRoYW4gdGhlIHRhYmxlIGFib3ZlLCBidXQgdGhlIGxpZ2h0IGlzXG4gICAqICAgd2VhayBuZWFyIHRoZSBib3JkZXIgb2YgdGhlIHJhbmdlLCBzbyBpdCBpcyByYXJlbHkgbm90aWNlYWJsZS5cbiAgICogLSBTZXQgdGhpcyB3aGVuIGluaXRpYWxpemluZyB0aGUgZW5naW5lLiBBIGNoYW5nZSBhdCBydW50aW1lIHRha2VzIGVmZmVjdCBmb3IgZWFjaCBsaWdodCB3aGVuIHRoZSBsaWdodCBpc1xuICAgKiAgIHVwZGF0ZWQgbmV4dC5cbiAgICovXG4gIGxpZ2h0QXV0b1JhbmdlVGhyZXNob2xkID0gMDtcbiAgLyoqXG4gICAqIFNjYWxlcyB0aGUgZWZmZWN0aXZlIHJhbmdlIG9mIHRoZSBwb2ludCBhbmQgc3BvdCBsaWdodHMsIGFuZCByYWlzZXMgdGhlaXIgaW50ZW5zaXR5IHRvIGNvbXBlbnNhdGUuXG4gICAqIEEgc2hvcnRlciByYW5nZSByZWFjaGVzIGZld2VyIGNsdXN0ZXJzLCBzbyBmZXdlciBmcmFnbWVudHMgZXZhbHVhdGUgdGhlIGxpZ2h0IGluIENsdXN0ZXJlZCBGb3J3YXJkIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogYDFgIChkZWZhdWx0KSBhcHBsaWVzIG5vIGFkanVzdG1lbnQuIFRoZSBtZWFzdXJlZCBwcmVzZXRzIGFyZTpcbiAgICpcbiAgICogfCBsaWdodFJhbmdlU2NhbGUgfCBJbnRlbnNpdHkgfCBHUFUgZnJhbWUgdGltZSAobWVhc3VyZWQpICB8XG4gICAqIHwtLS0tLS0tLS0tLS0tLS0tLXwtLS0tLS0tLS0tLXwtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tfFxuICAgKiB8IDEgICAgICAgICAgICAgICB8IHgxICAgICAgICB8IDUuNS02LjQgbXMgICAgICAgICAgICAgICAgIHxcbiAgICogfCAwLjkgICAgICAgICAgICAgfCB4MS4xNiAgICAgfCA0LjItNC41IG1zICgtMjAgdG8gLTI0JSkgICB8XG4gICAqIHwgMC44ICAgICAgICAgICAgIHwgeDEuMzUgICAgIHwgMy4xLTMuMiBtcyAoLTQzIHRvIC01MCUpICAgfFxuICAgKlxuICAgKiBUaGUgbWVhc3VyZW1lbnQgaXMgYSBTcG9uemEgc2NlbmUgd2l0aCAxMDAwIGFuaW1hdGVkIHBvaW50IGxpZ2h0cyAoV2ViR1BVLCAxOTIweDEwODAsIGNsdXN0ZXJlZCBmb3J3YXJkKS5cbiAgICogSW50ZXJtZWRpYXRlIHZhbHVlcyBpbnRlcnBvbGF0ZSB0aGUgbWVhc3VyZWQgaW50ZW5zaXR5IGZhY3RvcnM6IGAxIC0+IDFgLCBgMC45IC0+IDEuMTZgLCBgMC44IC0+IDEuMzVgLFxuICAgKiBhbmQgYmVsb3cgMC44IHRoZSBsYXN0IHNsb3BlIGNvbnRpbnVlcy4gQSBjb25zdGFudCBmYWN0b3IgY2Fubm90IGNvbXBlbnNhdGUgdGhlIHJhbmdlIHdpbmRvdyBleGFjdGx5OiB3aXRoXG4gICAqIGEgc2hvcnRlciByYW5nZSB0aGUgZmFsbG9mZiBgKDEgLSAoZCAvIHJhbmdlKV40KV40IC8gZF4yYCBpcyBzbGlnaHRseSBkaW1tZXIgYXQgbWlkIGRpc3RhbmNlcywgYW5kIHRoZSBsaWdodHNcbiAgICogZmFkZSBvdXQgY2xvc2VyIHRvIHRoZWlyIGNlbnRlcnMuIDAuOSBjaGFuZ2VzIG9ubHkgMC4xJSBvZiB0aGUgcGl4ZWxzIGJ5IG1vcmUgdGhhbiAzMi8yNTU7IDAuOCBjaGFuZ2VzIGFib3V0XG4gICAqIDclIG9mIHRoZSBwaXhlbHMgdGhhdCBtdWNoICh0aGUgbGl0IGFyZWEgb2YgZWFjaCBsaWdodCBiZWNvbWVzIHNtYWxsZXIpLlxuICAgKlxuICAgKiBUaGUgZW5naW5lIGRvZXMgbm90IGNoYW5nZSB0aGlzIHZhbHVlIGJ5IGl0c2VsZi4gQW4gYXBwbGljYXRpb24gdGhhdCB0YXJnZXRzIGEgZnJhbWUgYnVkZ2V0IGNhbiBhZGp1c3QgaXRcbiAgICogYXQgcnVudGltZSAoZm9yIGV4YW1wbGUsIGZyb20gdGhlIG1lYXN1cmVkIEdQVSB0aW1lIGFuZCB0aGUgZGlzcGxheSByZWZyZXNoIGludGVydmFsKS5cbiAgICpcbiAgICogT25seSBwb2ludCBhbmQgc3BvdCBsaWdodHMgd2l0aCBhIHBvc2l0aXZlIGVmZmVjdGl2ZSByYW5nZSBhcmUgYWRqdXN0ZWQuIERpcmVjdGlvbmFsIGxpZ2h0cyBhbmQgbGlnaHRzIHdpdGhvdXRcbiAgICogYSByYW5nZSBsaW1pdCBhcmUgdW5jaGFuZ2VkLiBUaGUgdmFsdWVzIG9mIGBMaWdodENvbXBvbmVudC5yYW5nZWAgYW5kIGBMaWdodENvbXBvbmVudC5pbnRlbnNpdHlgIHRoZW1zZWx2ZXMgYXJlXG4gICAqIG5vdCBtb2RpZmllZDogb25seSB0aGUgdmFsdWVzIHVwbG9hZGVkIHRvIHRoZSBHUFUgKGFuZCByZWFkIGJ5IHRoZSBsaWdodCBjbHVzdGVycyBhbmQgdGhlIHNoYWRlcnMpIGFyZSBzY2FsZWQsXG4gICAqIHNvIGFsbCByZW5kZXJpbmcgcGF0aHMgc2VlIHRoZSBzYW1lIGxpZ2h0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2xpZ2h0UmFuZ2VTY2FsZSA9IDE7XG4gIC8qKiBTZWUge0BsaW5rIENvbmZpZy5saWdodFJhbmdlU2NhbGV9LiAqL1xuICBnZXQgbGlnaHRSYW5nZVNjYWxlKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19saWdodFJhbmdlU2NhbGU7XG4gIH1cbiAgLyoqIFNlZSB7QGxpbmsgQ29uZmlnLmxpZ2h0UmFuZ2VTY2FsZX0uICovXG4gIHNldCBsaWdodFJhbmdlU2NhbGUodmFsdWU6IG51bWJlcikge1xuICAgIGlmICghKHZhbHVlID4gMCkgfHwgdmFsdWUgPiAxKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKGBDb25maWcubGlnaHRSYW5nZVNjYWxlICgke3ZhbHVlfSkgaXMgaW52YWxpZC4gVXNlIGEgdmFsdWUgaW4gKDAsIDFdLmApO1xuICAgICAgdGhpcy5fX2xpZ2h0UmFuZ2VTY2FsZSA9IDE7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19saWdodFJhbmdlU2NhbGUgPSB2YWx1ZTtcbiAgfVxuICAvKipcbiAgICogTnVtYmVyIG9mIGluc3RhbmNlcyBvZiBlYWNoIG1hdGVyaWFsIHR5cGUgdG8gYmUgcGxhY2VkIGNvbnNlY3V0aXZlbHkgaW4gbWVtb3J5LlxuICAgKiBUaGlzIGlzIG9uIHRoZSBtZW1vcnkgbGF5b3V0LCBhbmQgdGhlIG51bWJlciBvZiBtYXRlcmlhbCBpbnN0YW5jZXMgdGhhdCBjYW4gYmUgZ2VuZXJhdGVkIGlzIG5vdCBsaW1pdGVkIGJ5IHRoaXMgc2V0dGluZy5cbiAgICogSWYgdGhpcyBsaW1pdCBpcyBleGNlZWRlZCwgdGhlIG1hdGVyaWFsIHR5cGUgaXMgaW50ZXJuYWxseSB0cmVhdGVkIGFzIGEgc2VwYXJhdGUgbWF0ZXJpYWwgdHlwZS5cbiAgICovXG4gIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3ID0gMTAwO1xuICAvKipcbiAgICogRm9yY2VzIHRoZSBib25lIGRhdGEgdHlwZSBvZiBhbGwgU2tlbGV0YWxDb21wb25lbnRzLlxuICAgKiBXaGVuIHVuZGVmaW5lZCAoZGVmYXVsdCksIGVhY2ggU2tlbGV0YWxDb21wb25lbnQgdXNlcyBpdHMgb3duIGJvbmUgZGF0YSB0eXBlXG4gICAqIChzZWUgU2tlbGV0YWxDb21wb25lbnQuc2V0Qm9uZURhdGFUeXBlKS4gSW1wb3J0ZXJzIGNob29zZSBWZWM0eDEgb3IgVmVjNHgyIGF1dG9tYXRpY2FsbHksXG4gICAqIGFuZCBvdGhlciBTa2VsZXRhbENvbXBvbmVudHMgZGVmYXVsdCB0byBWZWM0eDIuXG4gICAqL1xuICBib25lRGF0YVR5cGU6IEJvbmVEYXRhVHlwZUVudW0gfCB1bmRlZmluZWQgPSB1bmRlZmluZWQ7XG4gIC8qKlx1MzAwMFdoZXRoZXIgdGhlIFVCTyBpcyBlbmFibGVkICovXG4gIGlzVWJvRW5hYmxlZCA9IGZhbHNlO1xuICAvKipcdTMwMDBUaGUgZXZlbnQgdGFyZ2V0IERPTSBmb3IgbW91c2Ugb3BlcmF0aW9uICovXG4gIGV2ZW50VGFyZ2V0RG9tOiBIVE1MRWxlbWVudCB8IHVuZGVmaW5lZDtcbiAgLyoqXHUzMDAwV2hldGhlciB0byBjYWNoZSB0aGUgV2ViR1BVIHJlbmRlciBidW5kbGVzICovXG4gIGNhY2hlV2ViR3B1UmVuZGVyQnVuZGxlcyA9IHRydWU7XG4gIC8qKlx1MzAwMFdoZXRoZXIgdG8gb3V0cHV0IHRoZSBDRyBBUEkgZGVidWcgY29uc29sZSAqL1xuICBjZ0FwaURlYnVnQ29uc29sZU91dHB1dCA9IGZhbHNlO1xuICAvKipcdTMwMDBXaGV0aGVyIHRvIGVuYWJsZSBtdWx0aS12aWV3IGV4dGVuc2lvbiBmb3IgV2ViVlIgKi9cbiAgbXVsdGlWaWV3Rm9yV2ViVlIgPSBmYWxzZTtcbiAgLyoqXHUzMDAwVGhlIHNjYWxlIG9mIHRoZSBwaHlzaWNzIHRpbWUgaW50ZXJ2YWwgKi9cbiAgcGh5c2ljc1RpbWVJbnRlcnZhbFNjYWxlID0gMTtcbiAgLyoqXHUzMDAwV2hldGhlciB0aGUgZGV2aWNlIGlzIGEgbW9iaWxlIGRldmljZSAqL1xuICBpc01vYmlsZSA9IGZhbHNlO1xuICAvKiogVGhlIGJ1ZmZlciBzaXplIGRpdmlzaW9uIHJhdGlvcyBmb3IgR1BVIGluc3RhbmNlIGRhdGEgdXNhZ2UgKi9cbiAgYnVmZmVyU2l6ZURpdmlzaW9uUmF0aW9zRm9yR1BVSW5zdGFuY2VEYXRhVXNhZ2UgPSBbMSAvIDMyLCA1IC8gMzIsIDYgLyAzMiwgMTIgLyAzMl07XG4gIC8qKiBUaGUgbWluaW11bSBsb2cgbGV2ZWwgdGhhdCB3aWxsIGJlIG91dHB1dC4gTWVzc2FnZXMgYmVsb3cgdGhpcyBsZXZlbCBhcmUgaWdub3JlZC4gKi9cbiAgbG9nTGV2ZWw6IExvZ0xldmVsID0gTG9nTGV2ZWwuV2FybjtcbiAgLyoqXG4gICAqIFdoZXRoZXIgdG8gZW5hYmxlIFdlYkdMIG11bHRpLWRyYXcgcmVuZGVyaW5nLlxuICAgKiBXaGVuIGVuYWJsZWQgKGFuZCBzdXBwb3J0ZWQpLCBwcmltaXRpdmVzIHNoYXJpbmcgYSBzb3VyY2UgQnVmZmVyIGFyZSBtZXJnZWQgaW50byBzaGFyZWRcbiAgICogdmVydGV4L2luZGV4IGJ1ZmZlcnMgYW5kIGNvbnNlY3V0aXZlIGRyYXdzIHdpdGggdGhlIHNhbWUgc3RhdGUgYXJlIGlzc3VlZCB3aXRoIFdFQkdMX211bHRpX2RyYXcuXG4gICAqL1xuICBpc011bHRpRHJhd0VuYWJsZWQgPSB0cnVlO1xuICAvKipcbiAgICogV2hldGhlciB0byByZW5kZXIgYSBkZXB0aCBwcmVwYXNzIGZvciB0aGUgb3BhcXVlIHByaW1pdGl2ZXMgb2YgdGhlIG1haW4gcmVuZGVyIHBhc3NlcyAoV2ViR1BVIG9ubHkpLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgcHJlcGFzcyBkcmF3cyB0aGUgb3BhcXVlIHByaW1pdGl2ZXMgd2l0aCBhIGRlcHRoLW9ubHkgcGlwZWxpbmUgYmVmb3JlIHRoZSBjb2xvciBwYXNzLCBhbmQgdGhlIGNvbG9yIHBhc3NcbiAgICogdGVzdHMgdGhlIGRlcHRoIHdpdGggYGxlc3MtZXF1YWxgLiBIaWRkZW4gZnJhZ21lbnRzIGFyZSByZWplY3RlZCBiZWZvcmUgdGhlIGZyYWdtZW50IHNoYWRlciwgc28gdGhlIGNvc3Qgb2YgdGhlXG4gICAqIHByZXBhc3MgKHZlcnRleCBwcm9jZXNzaW5nIGFuZCBhIHRyaXZpYWwgZnJhZ21lbnQgc2hhZGVyKSBpcyB0cmFkZWQgZm9yIHRoZSBzaGFkaW5nIG9mIHRoZSBvdmVyZHJhd24gZnJhZ21lbnRzLlxuICAgKlxuICAgKiBQcmltaXRpdmVzIHRoYXQgYWxwaGEgdGVzdCAoTWFzayksIGFscGhhLXRvLWNvdmVyYWdlLCBkaXNjYXJkIGZvciB3aXJlZnJhbWUsIG9yIGJsZW5kIGFyZSBub3QgcGFydCBvZiB0aGUgcHJlcGFzczpcbiAgICogdGhleSBrZWVwIHRoZWlyIG5vcm1hbCBkcmF3LCBkZXB0aCB0ZXN0IGFuZCBkZXB0aCB3cml0ZS4gQSBtYXRlcmlhbCB0aGF0IGRpc2NhcmRzIGluIGFub3RoZXIgd2F5IHNob3VsZCBub3QgYmVcbiAgICogdXNlZCB3aXRoIHRoaXMgb3B0aW9uLiBBdCBleGFjdGx5IGNvcGxhbmFyIHN1cmZhY2VzIHRoZSB2aXNpYmxlIHN1cmZhY2UgY2FuIGNoYW5nZSwgYmVjYXVzZSB0aGUgY29sb3IgcGFzcyBwYXNzZXNcbiAgICogZnJhZ21lbnRzIHdob3NlIGRlcHRoIGlzIGVxdWFsIHRvIHRoZSBwcmVwYXNzIGRlcHRoIChhIGZldyBodW5kcmVkIHBpeGVscyBvbiBhIFNwb256YS1zY2FsZSBzY2VuZSkuXG4gICAqXG4gICAqIFJlbmRlciBwYXNzZXMgd2l0aCBhIG1hdGVyaWFsIG92ZXJyaWRlIChzaGFkb3cgbWFwcywgcG9zdCBlZmZlY3RzIGFuZCBvdGhlciBoZWxwZXIgcGFzc2VzKSBhcmUgbm90IGFmZmVjdGVkLlxuICAgKiBUaGUgcHJlcGFzcyBpcyBwZXIgcmVuZGVyIHBhc3MsIHNvIHN0ZXJlbyByZW5kZXJpbmcgcnVucyBpdCBvbmNlIHBlciBleWUuIFRoZSBXZWJHTDIgYmFja2VuZCBpZ25vcmVzIHRoaXMgb3B0aW9uXG4gICAqIChpdHMgbXVsdGktZHJhdyBwYXRoIGtlZXBzIHRoZSBtYXRlcmlhbCBvcmRlcikuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIE1lYXN1cmVkIG9uIHRoZSAxMDAwLXBvaW50LWxpZ2h0IFNwb256YSAoV2ViR1BVLCBBcHBsZSBNMiBNYXgpOiB0aGUgR1BVIHRpbWUgZmVsbCBieSBhYm91dCA1LTclICgxMjgweDcyMDpcbiAgICogNC40NiAtPiA0LjEzIG1zKSBhbmQgdGhlIGZyYW1lIHdhbGwgdGltZSBieSBhYm91dCAwLTEwJSAodGhlIHJ1biB3YXMgdGhlcm1hbGx5IHRocm90dGxlZCwgc28gdHJlYXQgdGhlIHdhbGxcbiAgICogbnVtYmVyIGFzIGFuIHVwcGVyIGJvdW5kKS4gVGhlIGdhaW4gZ3Jvd3Mgd2l0aCB0aGUgYW1vdW50IG9mIG92ZXJkcmF3biBzaGFkaW5nLiBUaGUgZGVmYXVsdCBpcyBvZmYgYmVjYXVzZSB0aGVcbiAgICogZXh0cmEgZ2VvbWV0cnkgcGFzcyBodXJ0cyBzY2VuZXMgd2l0aCBsaXR0bGUgb3ZlcmRyYXcgb3IgaGVhdnkgdmVydGV4IHNoYWRlcnMuXG4gICAqL1xuICBpc0RlcHRoUHJlcGFzc0VuYWJsZWQgPSBmYWxzZTtcbiAgLyoqXG4gICAqIFdoZXRoZXIgdG8gY3VsbCB0aGUgaW5zdGFuY2VzIGFnYWluc3QgdGhlIHZpZXcgZnJ1c3R1bSBvbiB0aGUgR1BVIChXZWJHUFUgb25seSkuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIEVhY2ggZnJhbWUsIG9uZSBjb21wdXRlIHBhc3MgdGVzdHMgdGhlIGluc3RhbmNlcyBvZiB0aGUgZHJhd24gbWVzaGVzIGFnYWluc3QgdGhlIGZydXN0dW0gb2YgdGhlIHJlbmRlciBwYXNzIGNhbWVyYVxuICAgKiBhbmQgd3JpdGVzIHRoZSB2aXNpYmxlIGluc3RhbmNlcyBhbmQgdGhlaXIgY291bnQgZm9yIGluZGlyZWN0IGRyYXdzIChgZHJhd0luZGV4ZWRJbmRpcmVjdGApLiBUaGUgcmVuZGVyIGJ1bmRsZXNcbiAgICogcmVjb3JkIHRoZSBpbmRpcmVjdCBkcmF3cywgc28gdGhleSBubyBsb25nZXIgaGF2ZSB0byBiZSByZS1yZWNvcmRlZCB3aGVuIHRoZSBjYW1lcmEgbW92ZXMgYW5kIHRoZSBzZXQgb2YgdmlzaWJsZVxuICAgKiBvYmplY3RzIGNoYW5nZXMsIGFuZCB0aGUgaW5zdGFuY2VzIG9mIGFuIGluc3RhbmNlZCBtZXNoIGFyZSBjdWxsZWQgb25lIGJ5IG9uZS5cbiAgICpcbiAgICogTWVzaGVzIHdpdGggc2tpbm5pbmcgb3IgYmxlbmQgc2hhcGVzIGFyZSBjdWxsZWQgb24gdGhlIEdQVSB0b28gd2hlbiBgaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkYCBpcyB0cnVlICh0aGVpclxuICAgKiB2ZXJ0aWNlcyBhcmUgZGVmb3JtZWQgYnkgYSBjb21wdXRlIHNoYWRlciwgd2hpY2ggYWxzbyBjb21wdXRlcyB0aGVpciBib3VuZGluZyBib3hlcyk7IG90aGVyd2lzZSB0aGV5IGtlZXAgdGhlIENQVVxuICAgKiBmcnVzdHVtIGN1bGxpbmcuIEEgY3VsbGVkIG1lc2ggc3RpbGwgcmVjb3JkcyBpdHMgKHplcm8taW5zdGFuY2UpIGRyYXcsIHNvIGl0cyBwaXBlbGluZSBhbmQgYmluZCBncm91cHMgYXJlIHN0aWxsIHNldC5cbiAgICogVGhlIFdlYkdMMiBiYWNrZW5kIGlnbm9yZXMgdGhpcyBvcHRpb24uIGBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2lzRnJ1c3R1bUN1bGxpbmdFbmFibGVkID0gZmFsc2VgIGRpc2FibGVzIGJvdGhcbiAgICogdGhlIENQVSBhbmQgdGhlIEdQVSBjdWxsaW5nLlxuICAgKi9cbiAgaXNHcHVDdWxsaW5nRW5hYmxlZCA9IHRydWU7XG4gIC8qKlxuICAgKiBXaGV0aGVyIHRvIGRlZm9ybSAobW9ycGgsIHRoZW4gc2tpbikgdGhlIHZlcnRpY2VzIG9mIHRoZSBtZXNoZXMgd2l0aCBza2lubmluZyBvciBibGVuZCBzaGFwZXMgaW4gYSBjb21wdXRlIHNoYWRlclxuICAgKiAoV2ViR1BVIG9ubHksIHVzZWQgd2l0aCBgaXNHcHVDdWxsaW5nRW5hYmxlZGApLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBPbmNlIHBlciBmcmFtZSwgYSBjb21wdXRlIHBhc3MgYXBwbGllcyB0aGUgYmxlbmQgc2hhcGVzIGFuZCB0aGUgc2tpbm5pbmcgdG8gdGhlIHZlcnRpY2VzIG9mIGVhY2ggaW5zdGFuY2Ugb2Ygc3VjaFxuICAgKiBtZXNoZXMgYW5kIGNvbXB1dGVzIHRoZSBib3VuZGluZyBib3ggb2YgZWFjaCBkZWZvcm1lZCBpbnN0YW5jZS4gVGhlIHZlcnRleCBzaGFkZXJzIHJlYWQgdGhlIGRlZm9ybWVkIHZlcnRpY2VzXG4gICAqIGluc3RlYWQgb2YgZGVmb3JtaW5nIHRoZW0gaW4gZXZlcnkgcmVuZGVyIHBhc3MgKGUuZy4gdGhlIHNoYWRvdyBhbmQgZGVwdGggcHJlcGFzc2VzKSwgYW5kIHRoZSBHUFUgZnJ1c3R1bSBjdWxsaW5nXG4gICAqIHRlc3RzIHRoZSBkZWZvcm1lZCBib3VuZGluZyBib3hlcywgc28gdGhlc2UgbWVzaGVzIGFyZSBjdWxsZWQgcGVyIGluc3RhbmNlIG9uIHRoZSBHUFUgbGlrZSB0aGUgb3RoZXIgbWVzaGVzLlxuICAgKiBUaGUgZHJhd3MgdGhhdCBhcmUgbm90IEdQVSBjdWxsZWQgKGUuZy4gd2hlbiB0aGUgY3VsbGluZyB0YWJsZXMgYXJlIGZ1bGwgb3IgZm9yIGEgbXVsdGktdmlldyBwYXNzKSBrZWVwIHRoZVxuICAgKiB2ZXJ0ZXggc2hhZGVyIGRlZm9ybWF0aW9uLlxuICAgKi9cbiAgaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkID0gdHJ1ZTtcbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIGVuZ2luZSB0dXJucyBgaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkYCBvZmYgYXV0b21hdGljYWxseSBvbiBhIEdQVSB3aG9zZSBkcml2ZXIgaXMga25vd24gdG8gbWlzcmVuZGVyXG4gICAqIHRoZSBjb21wdXRlIGRlZm9ybWF0aW9uIChXZWJHUFUgb25seSkuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoZSBicm93c2VyIGV4cG9zZXMgbm8gZHJpdmVyIHZlcnNpb24sIHNvIHRoZSB3b3JrYXJvdW5kIGlzIGtleWVkIG9uIHRoZSBHUFUgbmFtZXMgaW5cbiAgICogYGNvbXB1dGVEZWZvcm1hdGlvbkJyb2tlbkdwdVBhdHRlcm5zYCAoYHNyYy9mb3VuZGF0aW9uL3N5c3RlbS9HcHVEcml2ZXJXb3JrYXJvdW5kcy50c2ApLiBPbmx5IEdQVXMgd2hvc2UgZmFpbHVyZVxuICAgKiB3YXMgb2JzZXJ2ZWQgYXJlIGxpc3RlZDsgY3VycmVudGx5IHRoYXQgaXMgdGhlIEFkcmVubyA3NDAgKE1ldGEgUXVlc3QgMyAvIFF1ZXN0IDNTKSwgd2hlcmUgYSBza2lubmVkIG1vcnBoaW5nIG1lc2hcbiAgICogZmVkIGJ5IHRoZSBjb21wdXRlIGRlZm9ybWF0aW9uIHdhcyBub3QgZHJhd24gYXQgYWxsIHdoaWxlIHRoZSBzYW1lIG1lc2ggcmVuZGVyZWQgY29ycmVjdGx5IHRocm91Z2ggdGhlIHZlcnRleFxuICAgKiBzaGFkZXIgZGVmb3JtYXRpb24uIE9uIHN1Y2ggYSBHUFUgdGhlIHNraW5uZWQgYW5kIG1vcnBoaW5nIG1lc2hlcyBrZWVwIHRoZSBDUFUgY3VsbGluZyBhbmQgZGVmb3JtIGluIHRoZSB2ZXJ0ZXhcbiAgICogc2hhZGVycywgd2hpbGUgdGhlIG90aGVyIG1lc2hlcyBrZWVwIHRoZSBHUFUgY3VsbGluZzsgdGhlIGRldGVjdGVkIEdQVSBuYW1lIGlzIGxvZ2dlZCBhbmQgc3RvcmVkIGluXG4gICAqIGBFbmdpbmVTdGF0ZS5jb21wdXRlU2tpbm5pbmdXb3JrYXJvdW5kR3B1YC4gU2V0IHRoaXMgdG8gZmFsc2UgdG8ga2VlcCB0aGUgY29tcHV0ZSBkZWZvcm1hdGlvbiBldmVyeXdoZXJlLlxuICAgKi9cbiAgaXNDb21wdXRlU2tpbm5pbmdXb3JrYXJvdW5kRW5hYmxlZCA9IHRydWU7XG5cbiAgY29uc3RydWN0b3IoaW5pdERlc2NyaXB0aW9uOiBDb25maWdJbml0RGVzY3JpcHRpb24gPSB7fSkge1xuICAgIGlmIChpbml0RGVzY3JpcHRpb24uc2NlbmVncmFwaENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLnNjZW5lZ3JhcGhDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcgPSBpbml0RGVzY3JpcHRpb24uc2NlbmVncmFwaENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldztcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5za2VsZXRhbENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLnNrZWxldGFsQ29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3ID0gaW5pdERlc2NyaXB0aW9uLnNrZWxldGFsQ29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3O1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLmNhbWVyYUNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLmNhbWVyYUNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyA9IGluaXREZXNjcmlwdGlvbi5jYW1lcmFDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXc7XG4gICAgfVxuICAgIGlmIChpbml0RGVzY3JpcHRpb24ubGlnaHRDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcgIT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhpcy5saWdodENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyA9IGluaXREZXNjcmlwdGlvbi5saWdodENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldztcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5tYXhMaWdodE51bWJlciAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLm1heExpZ2h0TnVtYmVyID0gaW5pdERlc2NyaXB0aW9uLm1heExpZ2h0TnVtYmVyO1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLm1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3ICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMubWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXcgPSBpbml0RGVzY3JpcHRpb24ubWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXc7XG4gICAgfVxuICAgIGlmIChpbml0RGVzY3JpcHRpb24uYm9uZURhdGFUeXBlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMuYm9uZURhdGFUeXBlID0gaW5pdERlc2NyaXB0aW9uLmJvbmVEYXRhVHlwZTtcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5pc1Vib0VuYWJsZWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhpcy5pc1Vib0VuYWJsZWQgPSBpbml0RGVzY3JpcHRpb24uaXNVYm9FbmFibGVkO1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLmV2ZW50VGFyZ2V0RG9tICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMuZXZlbnRUYXJnZXREb20gPSBpbml0RGVzY3JpcHRpb24uZXZlbnRUYXJnZXREb207XG4gICAgfVxuICAgIGlmIChpbml0RGVzY3JpcHRpb24uY2FjaGVXZWJHcHVSZW5kZXJCdW5kbGVzICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMuY2FjaGVXZWJHcHVSZW5kZXJCdW5kbGVzID0gaW5pdERlc2NyaXB0aW9uLmNhY2hlV2ViR3B1UmVuZGVyQnVuZGxlcztcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5jZ0FwaURlYnVnQ29uc29sZU91dHB1dCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLmNnQXBpRGVidWdDb25zb2xlT3V0cHV0ID0gaW5pdERlc2NyaXB0aW9uLmNnQXBpRGVidWdDb25zb2xlT3V0cHV0O1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLm11bHRpVmlld0ZvcldlYlZSICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMubXVsdGlWaWV3Rm9yV2ViVlIgPSBpbml0RGVzY3JpcHRpb24ubXVsdGlWaWV3Rm9yV2ViVlI7XG4gICAgfVxuICAgIGlmIChpbml0RGVzY3JpcHRpb24ucGh5c2ljc1RpbWVJbnRlcnZhbFNjYWxlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMucGh5c2ljc1RpbWVJbnRlcnZhbFNjYWxlID0gaW5pdERlc2NyaXB0aW9uLnBoeXNpY3NUaW1lSW50ZXJ2YWxTY2FsZTtcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5pc01vYmlsZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLmlzTW9iaWxlID0gaW5pdERlc2NyaXB0aW9uLmlzTW9iaWxlO1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLmJ1ZmZlclNpemVEaXZpc2lvblJhdGlvc0ZvckdQVUluc3RhbmNlRGF0YVVzYWdlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMuYnVmZmVyU2l6ZURpdmlzaW9uUmF0aW9zRm9yR1BVSW5zdGFuY2VEYXRhVXNhZ2UgPVxuICAgICAgICBpbml0RGVzY3JpcHRpb24uYnVmZmVyU2l6ZURpdmlzaW9uUmF0aW9zRm9yR1BVSW5zdGFuY2VEYXRhVXNhZ2U7XG4gICAgfVxuICAgIGlmIChpbml0RGVzY3JpcHRpb24ubG9nTGV2ZWwgIT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhpcy5sb2dMZXZlbCA9IGluaXREZXNjcmlwdGlvbi5sb2dMZXZlbDtcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5pc011bHRpRHJhd0VuYWJsZWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhpcy5pc011bHRpRHJhd0VuYWJsZWQgPSBpbml0RGVzY3JpcHRpb24uaXNNdWx0aURyYXdFbmFibGVkO1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLmlzRGVwdGhQcmVwYXNzRW5hYmxlZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLmlzRGVwdGhQcmVwYXNzRW5hYmxlZCA9IGluaXREZXNjcmlwdGlvbi5pc0RlcHRoUHJlcGFzc0VuYWJsZWQ7XG4gICAgfVxuICAgIGlmIChpbml0RGVzY3JpcHRpb24uaXNHcHVDdWxsaW5nRW5hYmxlZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLmlzR3B1Q3VsbGluZ0VuYWJsZWQgPSBpbml0RGVzY3JpcHRpb24uaXNHcHVDdWxsaW5nRW5hYmxlZDtcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhpcy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQgPSBpbml0RGVzY3JpcHRpb24uaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkO1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLmlzQ29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEVuYWJsZWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhpcy5pc0NvbXB1dGVTa2lubmluZ1dvcmthcm91bmRFbmFibGVkID0gaW5pdERlc2NyaXB0aW9uLmlzQ29tcHV0ZVNraW5uaW5nV29ya2Fyb3VuZEVuYWJsZWQ7XG4gICAgfVxuICAgIGlmIChpbml0RGVzY3JpcHRpb24uaXNDbHVzdGVyZWRGb3J3YXJkRW5hYmxlZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLmlzQ2x1c3RlcmVkRm9yd2FyZEVuYWJsZWQgPSBpbml0RGVzY3JpcHRpb24uaXNDbHVzdGVyZWRGb3J3YXJkRW5hYmxlZDtcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5jbHVzdGVyZWRGb3J3YXJkQnVpbGRNb2RlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMuY2x1c3RlcmVkRm9yd2FyZEJ1aWxkTW9kZSA9IGluaXREZXNjcmlwdGlvbi5jbHVzdGVyZWRGb3J3YXJkQnVpbGRNb2RlO1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLmNsdXN0ZXJlZEZvcndhcmRHcmlkU2l6ZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLmNsdXN0ZXJlZEZvcndhcmRHcmlkU2l6ZSA9IFsuLi5pbml0RGVzY3JpcHRpb24uY2x1c3RlcmVkRm9yd2FyZEdyaWRTaXplXTtcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5jbHVzdGVyZWRGb3J3YXJkTWluTG9jYWxMaWdodE51bWJlciAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLmNsdXN0ZXJlZEZvcndhcmRNaW5Mb2NhbExpZ2h0TnVtYmVyID0gaW5pdERlc2NyaXB0aW9uLmNsdXN0ZXJlZEZvcndhcmRNaW5Mb2NhbExpZ2h0TnVtYmVyO1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLmNsdXN0ZXJlZEZvcndhcmRNYXhWaWV3TnVtYmVyICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMuY2x1c3RlcmVkRm9yd2FyZE1heFZpZXdOdW1iZXIgPSBpbml0RGVzY3JpcHRpb24uY2x1c3RlcmVkRm9yd2FyZE1heFZpZXdOdW1iZXI7XG4gICAgfVxuICAgIGlmIChpbml0RGVzY3JpcHRpb24uY2x1c3RlcmVkRm9yd2FyZExpZ2h0Q2FwYWNpdHlQZXJDbHVzdGVyICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMuY2x1c3RlcmVkRm9yd2FyZExpZ2h0Q2FwYWNpdHlQZXJDbHVzdGVyID0gaW5pdERlc2NyaXB0aW9uLmNsdXN0ZXJlZEZvcndhcmRMaWdodENhcGFjaXR5UGVyQ2x1c3RlcjtcbiAgICB9XG4gICAgaWYgKGluaXREZXNjcmlwdGlvbi5tYXhMaWdodExpc3RMZW5ndGggIT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhpcy5tYXhMaWdodExpc3RMZW5ndGggPSBpbml0RGVzY3JpcHRpb24ubWF4TGlnaHRMaXN0TGVuZ3RoO1xuICAgIH1cbiAgICBpZiAoaW5pdERlc2NyaXB0aW9uLmxpZ2h0QXV0b1JhbmdlVGhyZXNob2xkICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMubGlnaHRBdXRvUmFuZ2VUaHJlc2hvbGQgPSBpbml0RGVzY3JpcHRpb24ubGlnaHRBdXRvUmFuZ2VUaHJlc2hvbGQ7XG4gICAgfVxuICAgIGlmIChpbml0RGVzY3JpcHRpb24ubGlnaHRSYW5nZVNjYWxlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHRoaXMubGlnaHRSYW5nZVNjYWxlID0gaW5pdERlc2NyaXB0aW9uLmxpZ2h0UmFuZ2VTY2FsZTtcbiAgICB9XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFNQSxTQUFTLFFBQVEsZ0JBQWdCO0FBNkMxQixJQUFNLFNBQU4sTUFBYTtBQUFBLEVBb1NsQixZQUFZLGtCQUF5QyxDQUFDLEdBQUc7QUFsU3pEO0FBQUEsaURBQXdDO0FBRXhDO0FBQUEsK0NBQXNDO0FBRXRDO0FBQUEsNkNBQW9DO0FBTXBDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSw0Q0FBbUM7QUFVbkM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsU0FBUUEsS0FBbUI7QUE4QjNCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxxQ0FBNEI7QUFFNUI7QUFBQSxxQ0FBdUQ7QUFVdkQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsb0NBQXFELENBQUMsSUFBSSxJQUFJLEVBQUU7QUFLaEU7QUFBQTtBQUFBO0FBQUE7QUFBQSx5Q0FBZ0M7QUF5QmhDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLCtDQUFzQztBQVl0QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsbURBQTBDO0FBRTFDO0FBQUEsOEJBQXFCO0FBb0NyQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsbUNBQTBCO0FBNkIxQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQVFDLEtBQW9CO0FBbUI1QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsc0NBQTZCO0FBTzdCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLHdCQUE2QztBQUU3QztBQUFBLHdCQUFlO0FBSWY7QUFBQSxvQ0FBMkI7QUFFM0I7QUFBQSxtQ0FBMEI7QUFFMUI7QUFBQSw2QkFBb0I7QUFFcEI7QUFBQSxvQ0FBMkI7QUFFM0I7QUFBQSxvQkFBVztBQUVYO0FBQUEsMkRBQWtELENBQUMsSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksS0FBSyxFQUFFO0FBRWxGO0FBQUEsb0JBQXFCLFNBQVM7QUFNOUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLDhCQUFxQjtBQXdCckI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLGlDQUF3QjtBQWdCeEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsK0JBQXNCO0FBYXRCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLG9DQUEyQjtBQWMzQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLDhDQUFxQztBQUduQyxRQUFJLGdCQUFnQiwwQ0FBMEMsUUFBVztBQUN2RSxXQUFLLHdDQUF3QyxnQkFBZ0I7QUFBQSxJQUMvRDtBQUNBLFFBQUksZ0JBQWdCLHdDQUF3QyxRQUFXO0FBQ3JFLFdBQUssc0NBQXNDLGdCQUFnQjtBQUFBLElBQzdEO0FBQ0EsUUFBSSxnQkFBZ0Isc0NBQXNDLFFBQVc7QUFDbkUsV0FBSyxvQ0FBb0MsZ0JBQWdCO0FBQUEsSUFDM0Q7QUFDQSxRQUFJLGdCQUFnQixxQ0FBcUMsUUFBVztBQUNsRSxXQUFLLG1DQUFtQyxnQkFBZ0I7QUFBQSxJQUMxRDtBQUNBLFFBQUksZ0JBQWdCLG1CQUFtQixRQUFXO0FBQ2hELFdBQUssaUJBQWlCLGdCQUFnQjtBQUFBLElBQ3hDO0FBQ0EsUUFBSSxnQkFBZ0IsK0JBQStCLFFBQVc7QUFDNUQsV0FBSyw2QkFBNkIsZ0JBQWdCO0FBQUEsSUFDcEQ7QUFDQSxRQUFJLGdCQUFnQixpQkFBaUIsUUFBVztBQUM5QyxXQUFLLGVBQWUsZ0JBQWdCO0FBQUEsSUFDdEM7QUFDQSxRQUFJLGdCQUFnQixpQkFBaUIsUUFBVztBQUM5QyxXQUFLLGVBQWUsZ0JBQWdCO0FBQUEsSUFDdEM7QUFDQSxRQUFJLGdCQUFnQixtQkFBbUIsUUFBVztBQUNoRCxXQUFLLGlCQUFpQixnQkFBZ0I7QUFBQSxJQUN4QztBQUNBLFFBQUksZ0JBQWdCLDZCQUE2QixRQUFXO0FBQzFELFdBQUssMkJBQTJCLGdCQUFnQjtBQUFBLElBQ2xEO0FBQ0EsUUFBSSxnQkFBZ0IsNEJBQTRCLFFBQVc7QUFDekQsV0FBSywwQkFBMEIsZ0JBQWdCO0FBQUEsSUFDakQ7QUFDQSxRQUFJLGdCQUFnQixzQkFBc0IsUUFBVztBQUNuRCxXQUFLLG9CQUFvQixnQkFBZ0I7QUFBQSxJQUMzQztBQUNBLFFBQUksZ0JBQWdCLDZCQUE2QixRQUFXO0FBQzFELFdBQUssMkJBQTJCLGdCQUFnQjtBQUFBLElBQ2xEO0FBQ0EsUUFBSSxnQkFBZ0IsYUFBYSxRQUFXO0FBQzFDLFdBQUssV0FBVyxnQkFBZ0I7QUFBQSxJQUNsQztBQUNBLFFBQUksZ0JBQWdCLG9EQUFvRCxRQUFXO0FBQ2pGLFdBQUssa0RBQ0gsZ0JBQWdCO0FBQUEsSUFDcEI7QUFDQSxRQUFJLGdCQUFnQixhQUFhLFFBQVc7QUFDMUMsV0FBSyxXQUFXLGdCQUFnQjtBQUFBLElBQ2xDO0FBQ0EsUUFBSSxnQkFBZ0IsdUJBQXVCLFFBQVc7QUFDcEQsV0FBSyxxQkFBcUIsZ0JBQWdCO0FBQUEsSUFDNUM7QUFDQSxRQUFJLGdCQUFnQiwwQkFBMEIsUUFBVztBQUN2RCxXQUFLLHdCQUF3QixnQkFBZ0I7QUFBQSxJQUMvQztBQUNBLFFBQUksZ0JBQWdCLHdCQUF3QixRQUFXO0FBQ3JELFdBQUssc0JBQXNCLGdCQUFnQjtBQUFBLElBQzdDO0FBQ0EsUUFBSSxnQkFBZ0IsNkJBQTZCLFFBQVc7QUFDMUQsV0FBSywyQkFBMkIsZ0JBQWdCO0FBQUEsSUFDbEQ7QUFDQSxRQUFJLGdCQUFnQix1Q0FBdUMsUUFBVztBQUNwRSxXQUFLLHFDQUFxQyxnQkFBZ0I7QUFBQSxJQUM1RDtBQUNBLFFBQUksZ0JBQWdCLDhCQUE4QixRQUFXO0FBQzNELFdBQUssNEJBQTRCLGdCQUFnQjtBQUFBLElBQ25EO0FBQ0EsUUFBSSxnQkFBZ0IsOEJBQThCLFFBQVc7QUFDM0QsV0FBSyw0QkFBNEIsZ0JBQWdCO0FBQUEsSUFDbkQ7QUFDQSxRQUFJLGdCQUFnQiw2QkFBNkIsUUFBVztBQUMxRCxXQUFLLDJCQUEyQixDQUFDLEdBQUcsZ0JBQWdCLHdCQUF3QjtBQUFBLElBQzlFO0FBQ0EsUUFBSSxnQkFBZ0Isd0NBQXdDLFFBQVc7QUFDckUsV0FBSyxzQ0FBc0MsZ0JBQWdCO0FBQUEsSUFDN0Q7QUFDQSxRQUFJLGdCQUFnQixrQ0FBa0MsUUFBVztBQUMvRCxXQUFLLGdDQUFnQyxnQkFBZ0I7QUFBQSxJQUN2RDtBQUNBLFFBQUksZ0JBQWdCLDRDQUE0QyxRQUFXO0FBQ3pFLFdBQUssMENBQTBDLGdCQUFnQjtBQUFBLElBQ2pFO0FBQ0EsUUFBSSxnQkFBZ0IsdUJBQXVCLFFBQVc7QUFDcEQsV0FBSyxxQkFBcUIsZ0JBQWdCO0FBQUEsSUFDNUM7QUFDQSxRQUFJLGdCQUFnQiw0QkFBNEIsUUFBVztBQUN6RCxXQUFLLDBCQUEwQixnQkFBZ0I7QUFBQSxJQUNqRDtBQUNBLFFBQUksZ0JBQWdCLG9CQUFvQixRQUFXO0FBQ2pELFdBQUssa0JBQWtCLGdCQUFnQjtBQUFBLElBQ3pDO0FBQUEsRUFDRjtBQUFBO0FBQUEsRUF4V0EsSUFBSSxpQkFBeUI7QUFDM0IsV0FBTyxLQUFLRDtBQUFBLEVBQ2Q7QUFBQTtBQUFBLEVBRUEsSUFBSSxlQUFlLE9BQWU7QUFDaEMsUUFBSSxFQUFFLFNBQVMsSUFBSTtBQUNqQixhQUFPLFFBQVEsS0FBSywwQkFBMEIsS0FBSyxnREFBZ0Q7QUFDbkcsV0FBS0EsS0FBbUI7QUFDeEI7QUFBQSxJQUNGO0FBQ0EsU0FBS0EsS0FBbUI7QUFBQSxFQUMxQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLElBQUksc0JBQThCO0FBQ2hDLFdBQU8sS0FBS0EsS0FBbUIsSUFBSSxLQUFLQSxLQUFtQjtBQUFBLEVBQzdEO0FBQUE7QUFBQSxFQWlJQSxJQUFJLGtCQUEwQjtBQUM1QixXQUFPLEtBQUtDO0FBQUEsRUFDZDtBQUFBO0FBQUEsRUFFQSxJQUFJLGdCQUFnQixPQUFlO0FBQ2pDLFFBQUksRUFBRSxRQUFRLE1BQU0sUUFBUSxHQUFHO0FBQzdCLGFBQU8sUUFBUSxLQUFLLDJCQUEyQixLQUFLLHNDQUFzQztBQUMxRixXQUFLQSxLQUFvQjtBQUN6QjtBQUFBLElBQ0Y7QUFDQSxTQUFLQSxLQUFvQjtBQUFBLEVBQzNCO0FBdU1GOyIsCiAgIm5hbWVzIjogWyJfX21heExpZ2h0TnVtYmVyIiwgIl9fbGlnaHRSYW5nZVNjYWxlIl0KfQo=
