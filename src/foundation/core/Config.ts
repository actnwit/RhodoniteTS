/**
 * Config.ts is a configuration file that contains the configuration for the library.
 */

/* eslint-disable prefer-const */
import type { BoneDataTypeEnum } from '../definitions/BoneDataType';
import { Logger, LogLevel } from '../misc/Logger';

type ConfigInitDescription = {
  scenegraphComponentCountPerBufferView?: number;
  skeletalComponentCountPerBufferView?: number;
  cameraComponentCountPerBufferView?: number;
  lightComponentCountPerBufferView?: number;
  maxLightNumber?: number;
  maxEnvironmentNumber?: number;
  materialCountPerBufferView?: number;
  boneDataType?: BoneDataTypeEnum;
  isUboEnabled?: boolean;
  eventTargetDom?: HTMLElement;
  cacheWebGpuRenderBundles?: boolean;
  cgApiDebugConsoleOutput?: boolean;
  multiViewForWebVR?: boolean;
  physicsTimeIntervalScale?: number;
  isMobile?: boolean;
  bufferSizeDivisionRatiosForGPUInstanceDataUsage?: number[];
  logLevel?: LogLevel;
  isMultiDrawEnabled?: boolean;
  isDepthPrepassEnabled?: boolean;
  isGpuCullingEnabled?: boolean;
  isComputeSkinningEnabled?: boolean;
  isComputeSkinningWorkaroundEnabled?: boolean;
  isSrgbTextureFormatEnabled?: boolean;
  isClusteredForwardEnabled?: boolean;
  clusteredForwardBuildMode?: ClusteredForwardBuildMode;
  clusteredForwardGridSize?: [number, number, number];
  clusteredForwardMaxViewNumber?: number;
  clusteredForwardLightCapacityPerCluster?: number;
  clusteredForwardMinLocalLightNumber?: number;
  maxLightListLength?: number;
  lightAutoRangeThreshold?: number;
  lightRangeScale?: number;
};

/**
 * Where the light clusters of Clustered Forward rendering are built.
 * - `'auto'`: WebGPU builds them with compute shaders, WebGL2 builds them on the CPU.
 * - `'cpu'`: Both backends build them on the CPU.
 */
export type ClusteredForwardBuildMode = 'auto' | 'cpu';

/**
 * Config is a configuration class that contains the configuration for the library.
 */
export class Config {
  /**　The number of scenegraph components per buffer view */
  scenegraphComponentCountPerBufferView = 1000;
  /**　The number of skeletal components per buffer view */
  skeletalComponentCountPerBufferView = 100;
  /**　The number of camera components per buffer view */
  cameraComponentCountPerBufferView = 1;
  /**
   * The number of light components per buffer view.
   * Every new buffer view changes the generated shader getters and recompiles all shaders,
   * so this is large enough for scenes with many lights.
   */
  lightComponentCountPerBufferView = 64;
  /**
   * The maximum number of lights that can cast shadows at the same time.
   * This is also the length of the per-light arrays of the MToon 0.x shader.
   *
   * @remarks
   * 0 disables the per-light shadow map slots: the shaders compile out the shadow sampling and no shadow map
   * textures are created. The shader arrays themselves cannot have a length of 0, so they use
   * {@link Config.maxLightNumberOrOne} instead. Negative and NaN values are treated as 0.
   */
  private __maxLightNumber = 6;
  /** See {@link Config.maxLightNumber}. */
  get maxLightNumber(): number {
    return this.__maxLightNumber;
  }
  /** See {@link Config.maxLightNumber}. */
  set maxLightNumber(value: number) {
    if (!(value >= 0)) {
      Logger.default.warn(`Config.maxLightNumber (${value}) is invalid. Values below 0 are treated as 0.`);
      this.__maxLightNumber = 0;
      return;
    }
    this.__maxLightNumber = value;
  }
  /**
   * The length-safe value of {@link Config.maxLightNumber}: `maxLightNumber`, or 1 when it is 0.
   *
   * @remarks
   * Shader arrays, material parameters and texture arrays cannot have a length of 0. The shaders use this value
   * for their per-light array sizes and loop bounds. Shadow processing itself is controlled by
   * {@link Config.maxLightNumber}: when it is 0, the shadow code is compiled out and no shadow slots are assigned.
   */
  get maxLightNumberOrOne(): number {
    return this.__maxLightNumber > 0 ? this.__maxLightNumber : 1;
  }
  /**
   * The number of slots of the environment table (see {@link Environment}), including the built-in empty
   * environment in slot 0. A render pass reads the image-based lighting of one slot, so this is the maximum number
   * of environments that can exist at the same time, plus one. Read once in `Engine.init`.
   */
  maxEnvironmentNumber = 32;
  /**
   * Whether Clustered Forward rendering is enabled.
   * When enabled, each fragment evaluates only the lights whose range reaches the cluster (froxel) of the fragment.
   * Lights without a range limit and directional lights are always evaluated.
   */
  isClusteredForwardEnabled = true;
  /** Where the light clusters are built. See {@link ClusteredForwardBuildMode}. */
  clusteredForwardBuildMode: ClusteredForwardBuildMode = 'auto';
  /**
   * The number of clusters along the screen X, screen Y and view depth axes.
   *
   * @remarks
   * The default puts about a 40 pixel tile on a 1920x1080 canvas. The screen tiles should stay roughly 30-40 pixels
   * at the rendered resolution: a coarser grid lets many lights share each cluster (the cost is paid by every
   * fragment), and a finer grid increases the per-frame cluster build cost (the cost is paid once per frame, and the
   * build is proportional to the cluster count in the current implementation).
   */
  clusteredForwardGridSize: [number, number, number] = [48, 27, 48];
  /**
   * The maximum number of cameras whose light clusters are built in one frame.
   * The other cameras evaluate all lights.
   */
  clusteredForwardMaxViewNumber = 4;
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
  clusteredForwardMinLocalLightNumber = 1;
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
  clusteredForwardLightCapacityPerCluster = 96;
  /** The maximum number of enabled lights that are shaded. The other lights are ignored. (max: 65535) */
  maxLightListLength = 1024;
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
  lightAutoRangeThreshold = 0;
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
  private __lightRangeScale = 1;
  /** See {@link Config.lightRangeScale}. */
  get lightRangeScale(): number {
    return this.__lightRangeScale;
  }
  /** See {@link Config.lightRangeScale}. */
  set lightRangeScale(value: number) {
    if (!(value > 0) || value > 1) {
      Logger.default.warn(`Config.lightRangeScale (${value}) is invalid. Use a value in (0, 1].`);
      this.__lightRangeScale = 1;
      return;
    }
    this.__lightRangeScale = value;
  }
  /**
   * Number of instances of each material type to be placed consecutively in memory.
   * This is on the memory layout, and the number of material instances that can be generated is not limited by this setting.
   * If this limit is exceeded, the material type is internally treated as a separate material type.
   */
  materialCountPerBufferView = 100;
  /**
   * Forces the bone data type of all SkeletalComponents.
   * When undefined (default), each SkeletalComponent uses its own bone data type
   * (see SkeletalComponent.setBoneDataType). Importers choose Vec4x1 or Vec4x2 automatically,
   * and other SkeletalComponents default to Vec4x2.
   */
  boneDataType: BoneDataTypeEnum | undefined = undefined;
  /**　Whether the UBO is enabled */
  isUboEnabled = false;
  /**　The event target DOM for mouse operation */
  eventTargetDom: HTMLElement | undefined;
  /**　Whether to cache the WebGPU render bundles */
  cacheWebGpuRenderBundles = true;
  /**　Whether to output the CG API debug console */
  cgApiDebugConsoleOutput = false;
  /**　Whether to enable multi-view extension for WebVR */
  multiViewForWebVR = false;
  /**　The scale of the physics time interval */
  physicsTimeIntervalScale = 1;
  /**　Whether the device is a mobile device */
  isMobile = false;
  /** The buffer size division ratios for GPU instance data usage */
  bufferSizeDivisionRatiosForGPUInstanceDataUsage = [1 / 32, 5 / 32, 6 / 32, 12 / 32];
  /** The minimum log level that will be output. Messages below this level are ignored. */
  logLevel: LogLevel = LogLevel.Warn;
  /**
   * Whether to enable WebGL multi-draw rendering.
   * When enabled (and supported), primitives sharing a source Buffer are merged into shared
   * vertex/index buffers and consecutive draws with the same state are issued with WEBGL_multi_draw.
   */
  isMultiDrawEnabled = true;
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
  isDepthPrepassEnabled = false;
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
  isGpuCullingEnabled = true;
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
  isComputeSkinningEnabled = true;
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
  isComputeSkinningWorkaroundEnabled = true;
  /**
   * Whether textures whose `AbstractTexture.colorSpace` is `'srgb'` are stored in an sRGB GPU format, so that the
   * sampler decodes them to linear values before filtering (instead of the shader decoding the filtered values).
   *
   * @remarks
   * Applies to the 2D textures uploaded after the engine is created whose `colorSpace` is set to `'srgb'` before the
   * upload: images (`Texture.generateTextureFromImage`, `generateTextureFromUrl`, `loadFromUrl`), and KTX2 textures
   * whose data format descriptor also says sRGB. The glTF importer sets `colorSpace` for the images that only its sRGB
   * `PbrUber` slots use (for example `baseColorTexture` and `emissiveTexture`); images that another material type
   * references keep their format. A texture whose format has no sRGB variant on the device keeps its format.
   *
   * The material types decode a texture parameter declared `colorSpace: 'srgb'` per binding: in the shader when the
   * bound texture's format is not sRGB (`AbstractTexture.isSrgbFormat`), by the sampler otherwise; both use the exact
   * sRGB curve. A parameter that declares no color space (node-based materials, `ClassicUber`, application materials)
   * reads the decoded, linear values of an sRGB-format texture. The default is on; it is read when a material is
   * created and when a texture is uploaded, so set it at engine creation. Set it to false to store every texture in
   * the format it was requested in and decode in the shaders.
   */
  isSrgbTextureFormatEnabled = true;

  constructor(initDescription: ConfigInitDescription = {}) {
    if (initDescription.scenegraphComponentCountPerBufferView !== undefined) {
      this.scenegraphComponentCountPerBufferView = initDescription.scenegraphComponentCountPerBufferView;
    }
    if (initDescription.skeletalComponentCountPerBufferView !== undefined) {
      this.skeletalComponentCountPerBufferView = initDescription.skeletalComponentCountPerBufferView;
    }
    if (initDescription.cameraComponentCountPerBufferView !== undefined) {
      this.cameraComponentCountPerBufferView = initDescription.cameraComponentCountPerBufferView;
    }
    if (initDescription.lightComponentCountPerBufferView !== undefined) {
      this.lightComponentCountPerBufferView = initDescription.lightComponentCountPerBufferView;
    }
    if (initDescription.maxLightNumber !== undefined) {
      this.maxLightNumber = initDescription.maxLightNumber;
    }
    if (initDescription.maxEnvironmentNumber !== undefined) {
      this.maxEnvironmentNumber = Math.max(1, Math.floor(initDescription.maxEnvironmentNumber));
    }
    if (initDescription.materialCountPerBufferView !== undefined) {
      this.materialCountPerBufferView = initDescription.materialCountPerBufferView;
    }
    if (initDescription.boneDataType !== undefined) {
      this.boneDataType = initDescription.boneDataType;
    }
    if (initDescription.isUboEnabled !== undefined) {
      this.isUboEnabled = initDescription.isUboEnabled;
    }
    if (initDescription.eventTargetDom !== undefined) {
      this.eventTargetDom = initDescription.eventTargetDom;
    }
    if (initDescription.cacheWebGpuRenderBundles !== undefined) {
      this.cacheWebGpuRenderBundles = initDescription.cacheWebGpuRenderBundles;
    }
    if (initDescription.cgApiDebugConsoleOutput !== undefined) {
      this.cgApiDebugConsoleOutput = initDescription.cgApiDebugConsoleOutput;
    }
    if (initDescription.multiViewForWebVR !== undefined) {
      this.multiViewForWebVR = initDescription.multiViewForWebVR;
    }
    if (initDescription.physicsTimeIntervalScale !== undefined) {
      this.physicsTimeIntervalScale = initDescription.physicsTimeIntervalScale;
    }
    if (initDescription.isMobile !== undefined) {
      this.isMobile = initDescription.isMobile;
    }
    if (initDescription.bufferSizeDivisionRatiosForGPUInstanceDataUsage !== undefined) {
      this.bufferSizeDivisionRatiosForGPUInstanceDataUsage =
        initDescription.bufferSizeDivisionRatiosForGPUInstanceDataUsage;
    }
    if (initDescription.logLevel !== undefined) {
      this.logLevel = initDescription.logLevel;
    }
    if (initDescription.isMultiDrawEnabled !== undefined) {
      this.isMultiDrawEnabled = initDescription.isMultiDrawEnabled;
    }
    if (initDescription.isDepthPrepassEnabled !== undefined) {
      this.isDepthPrepassEnabled = initDescription.isDepthPrepassEnabled;
    }
    if (initDescription.isGpuCullingEnabled !== undefined) {
      this.isGpuCullingEnabled = initDescription.isGpuCullingEnabled;
    }
    if (initDescription.isComputeSkinningEnabled !== undefined) {
      this.isComputeSkinningEnabled = initDescription.isComputeSkinningEnabled;
    }
    if (initDescription.isComputeSkinningWorkaroundEnabled !== undefined) {
      this.isComputeSkinningWorkaroundEnabled = initDescription.isComputeSkinningWorkaroundEnabled;
    }
    if (initDescription.isSrgbTextureFormatEnabled !== undefined) {
      this.isSrgbTextureFormatEnabled = initDescription.isSrgbTextureFormatEnabled;
    }
    if (initDescription.isClusteredForwardEnabled !== undefined) {
      this.isClusteredForwardEnabled = initDescription.isClusteredForwardEnabled;
    }
    if (initDescription.clusteredForwardBuildMode !== undefined) {
      this.clusteredForwardBuildMode = initDescription.clusteredForwardBuildMode;
    }
    if (initDescription.clusteredForwardGridSize !== undefined) {
      this.clusteredForwardGridSize = [...initDescription.clusteredForwardGridSize];
    }
    if (initDescription.clusteredForwardMinLocalLightNumber !== undefined) {
      this.clusteredForwardMinLocalLightNumber = initDescription.clusteredForwardMinLocalLightNumber;
    }
    if (initDescription.clusteredForwardMaxViewNumber !== undefined) {
      this.clusteredForwardMaxViewNumber = initDescription.clusteredForwardMaxViewNumber;
    }
    if (initDescription.clusteredForwardLightCapacityPerCluster !== undefined) {
      this.clusteredForwardLightCapacityPerCluster = initDescription.clusteredForwardLightCapacityPerCluster;
    }
    if (initDescription.maxLightListLength !== undefined) {
      this.maxLightListLength = initDescription.maxLightListLength;
    }
    if (initDescription.lightAutoRangeThreshold !== undefined) {
      this.lightAutoRangeThreshold = initDescription.lightAutoRangeThreshold;
    }
    if (initDescription.lightRangeScale !== undefined) {
      this.lightRangeScale = initDescription.lightRangeScale;
    }
  }
}
