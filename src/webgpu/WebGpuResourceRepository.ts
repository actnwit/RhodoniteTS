import HDRImage from '../../vendor/hdrpng.js';
import { CameraComponent } from '../foundation/components/Camera/CameraComponent';
import { MeshRendererComponent } from '../foundation/components/MeshRenderer/MeshRendererComponent';
import type { Config } from '../foundation/core/Config';
import { EntityRepository } from '../foundation/core/EntityRepository';
import { AlphaMode } from '../foundation/definitions/AlphaMode';
import { BasisCompressionType, type BasisCompressionTypeEnum } from '../foundation/definitions/BasisCompressionType';
import { ComponentType, type ComponentTypeEnum } from '../foundation/definitions/ComponentType';
import { CompositionType } from '../foundation/definitions/CompositionType';
import type { CompressionTextureTypeEnum } from '../foundation/definitions/CompressionTextureType';
import { HdriFormat, type HdriFormatEnum } from '../foundation/definitions/HdriFormat';
import { PixelFormat, type PixelFormatEnum } from '../foundation/definitions/PixelFormat';
import { ShaderSemantics } from '../foundation/definitions/ShaderSemantics';
import { TextureFormat, type TextureFormatEnum } from '../foundation/definitions/TextureFormat';
import { TextureParameter, type TextureParameterEnum } from '../foundation/definitions/TextureParameter';
import { VertexAttribute } from '../foundation/definitions/VertexAttribute';
import type { Mesh } from '../foundation/geometry/Mesh';
import { Primitive } from '../foundation/geometry/Primitive';
import type { Material } from '../foundation/materials/core/Material';
import type { Vector4 } from '../foundation/math/Vector4';
import type { Accessor } from '../foundation/memory/Accessor';
import type { Buffer } from '../foundation/memory/Buffer';
import { Is } from '../foundation/misc/Is';
import { Logger } from '../foundation/misc/Logger';
import { MiscUtil } from '../foundation/misc/MiscUtil';
import { convertHdrpngRgb9E5ToNative, decodePngToRgba8 } from '../foundation/misc/PngDecoder';
import type { TextureData, VertexHandles } from '../foundation/renderer/CGAPIResourceRepository';
import {
  CGAPIResourceRepository,
  type DirectTextureData,
  type ICGAPIResourceRepository,
  type ImageBitmapData,
} from '../foundation/renderer/CGAPIResourceRepository';
import type { FrameBuffer } from '../foundation/renderer/FrameBuffer';
import { subtractByteRanges } from '../foundation/renderer/lightCluster/LightClusterLayout';
import type { RenderPass } from '../foundation/renderer/RenderPass';
import type { Engine } from '../foundation/system/Engine';
import type { AbstractTexture } from '../foundation/textures/AbstractTexture';
import { CubeTexture } from '../foundation/textures/CubeTexture';
import type { IRenderable } from '../foundation/textures/IRenderable';
import type { RenderBuffer } from '../foundation/textures/RenderBuffer';
import { RenderTargetTexture2DArray } from '../foundation/textures/RenderTargetTexture2DArray';
import { RenderTargetTextureCube } from '../foundation/textures/RenderTargetTextureCube';
import { Sampler } from '../foundation/textures/Sampler';
import { TextureArray } from '../foundation/textures/TextureArray';
import type { BasisFile } from '../types/BasisTexture';
import type { Count, Index, Size, TypedArray, WebGLResourceHandle, WebGPUResourceHandle } from '../types/CommonTypes';
import { packRgbaRowsForUpload } from './packRgbaRowsForUpload';
import { WebGpuBufferArena, type WebGpuBufferRange } from './WebGpuBufferArena';
import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import { type GpuCulledDraw, WebGpuGpuCulling } from './WebGpuGpuCulling';
import { WebGpuGpuTimer } from './WebGpuGpuTimer';

export type WebGpuResource =
  | GPUTexture
  | GPUBuffer
  | GPUSampler
  | GPUTextureView
  | GPUBufferBinding
  | GPURenderPipeline
  | GPUComputePipeline
  | GPUBindGroupLayout
  | GPUBindGroup
  | GPUShaderModule
  | GPUCommandEncoder
  | GPUComputePassEncoder
  | GPURenderPassEncoder
  | GPUComputePipeline
  | GPURenderPipeline
  | GPUQuerySet
  | object;

type RenderPipelineId = string;

const _IBL_DIFFUSE_CUBE_TEXTURE_BINDING_SLOT = 16;
const _IBL_SPECULAR_CUBE_TEXTURE_BINDING_SLOT = 17;
const DEFAULT_DEPTH_FORMAT = 'depth32float' as GPUTextureFormat;

// Kinds of attachment sets a render pass encoder can target. Render passes are merged into an
// open encoder only when both the kind and every attachment view match.
const RENDER_PASS_TARGET_KIND_NONE = 0; // not mergeable (e.g. WebXR sub-images, external rendering)
const RENDER_PASS_TARGET_KIND_MSAA_RESOLVE = 1;
const RENDER_PASS_TARGET_KIND_FRAMEBUFFER = 2;
const RENDER_PASS_TARGET_KIND_CANVAS = 3;

/** Bindings collected for the texture (group 1) and sampler (group 2) bind groups of a draw. */
type TextureSamplerBindings = {
  count: number;
  slots: number[];
  dimensions: GPUTextureViewDimension[];
  visibilities: number[];
  views: GPUTextureView[];
  samplers: GPUSampler[];
};

/** Bind groups and their layouts used by a draw, shared by every draw with the same content. */
type DrawBindGroups = {
  storage: GPUBindGroup;
  texture: GPUBindGroup;
  sampler: GPUBindGroup;
  pipelineLayout: GPUPipelineLayout;
  pipelineLayoutKey: string;
};

/**
 * WebGPU Resource Repository that manages WebGPU resources and provides rendering functionality.
 * This class serves as a central hub for creating, managing, and utilizing WebGPU resources
 * such as textures, buffers, pipelines, and render passes.
 *
 * @extends CGAPIResourceRepository
 * @implements ICGAPIResourceRepository
 */
export class WebGpuResourceRepository extends CGAPIResourceRepository implements ICGAPIResourceRepository {
  private __webGpuResources: Map<WebGLResourceHandle, WebGpuResource> = new Map();
  private __resourceCounter: number = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __webGpuDeviceWrapper?: WebGpuDeviceWrapper;
  private __storageBuffer?: GPUBuffer;
  private __storageBlendShapeBuffer?: GPUBuffer;
  // Bind groups and pipelines are cached independently of each other:
  // - Bind group layouts and pipeline layouts are keyed by their descriptors, so every pipeline and
  //   bind group with the same layout shares one object.
  // - Bind groups are keyed by their layout and the resources they bind, so draws binding the same
  //   resources share one bind group regardless of the pipeline, material or render pass. Sharing lets
  //   draw() skip a setBindGroup() that would rebind the same group, which is otherwise replayed by the
  //   browser's GPU process for every draw of a render bundle on every frame.
  // - Pipelines are keyed by their render state and pipeline layout, so recreating a pipeline does not
  //   recreate bind groups and vice versa.
  /** Group 0: the storage buffer, the blend shape buffer and the morph uniform buffers. */
  private __bindGroupStorageBuffer?: GPUBindGroup;
  private __bindGroupLayoutStorageBuffer?: GPUBindGroupLayout;
  private __bindGroupLayoutKeyStorageBuffer = '';
  /** The buffers bound by `__bindGroupStorageBuffer`, used to detect when it must be recreated. */
  private __storageBindGroupBuffers: (GPUBuffer | undefined)[] = [];
  /** Bound to the blend shape slot of group 0 when there is no blend shape buffer. */
  private __dummyBlendShapeBuffer?: GPUBuffer;
  /** Bound at group 0, binding 4 while the GPU culling (and its deformed vertex buffer) does not exist. */
  private __dummyDeformedVerticesBuffer?: GPUBuffer;
  private __webGpuRenderPipelineMap: Map<RenderPipelineId, GPURenderPipeline> = new Map();
  private __materialStateVersionMap: Map<RenderPipelineId, number> = new Map();
  private __bindGroupLayoutCache: Map<string, GPUBindGroupLayout> = new Map();
  private __pipelineLayoutCache: Map<string, GPUPipelineLayout> = new Map();
  /** Group 1 (textures), keyed by layout and bound texture views. */
  private __textureBindGroupCache: Map<string, GPUBindGroup> = new Map();
  /** Group 2 (samplers), keyed by layout and bound samplers. */
  private __samplerBindGroupCache: Map<string, GPUBindGroup> = new Map();
  /** Group 3 (draw parameters), keyed by the parameter values. The uniform buffers are immutable. */
  private __drawParametersBindGroupCache: Map<string, GPUBindGroup> = new Map();
  /**
   * Uniform buffers holding the draw parameters. Each buffer holds many entries at the uniform offset
   * alignment: the browser's GPU process and the driver track every distinct buffer referenced by a
   * frame, so one small buffer per entry costs much more than offsets into a few large buffers.
   */
  private __drawParametersBuffers: GPUBuffer[] = [];
  private __drawParametersEntryCountInLastBuffer = 0;
  private static readonly __drawParametersEntriesPerBuffer = 1024;
  /** The byte size of UniformDrawParameters (prerequisites.wgsl). */
  private static readonly __drawParametersByteSize = 32;
  private static __drawParametersValues = new Uint32Array(WebGpuResourceRepository.__drawParametersByteSize / 4);
  /** The arguments of the last setDrawParameters() call (without the deformed vertex offset). */
  private __lastDrawParameters = [0, 0, 0, 0];
  private __bindGroupLayoutUniformDrawParameters?: GPUBindGroupLayout;
  /** The group 3 bind group selected by setDrawParameters() for the next draw(). */
  private __currentDrawParametersBindGroup?: GPUBindGroup;
  /** Views created for dummy textures when a texture has no view yet, by texture and dimension. */
  private __dummyTextureViews: WeakMap<GPUTexture, Map<GPUTextureViewDimension, GPUTextureView>> = new WeakMap();
  /** Identifiers of GPU objects used to build cache keys. */
  private __gpuObjectIds: WeakMap<object, number> = new WeakMap();
  private __gpuObjectIdCount = 0;
  private __textureSamplerBindings: TextureSamplerBindings = {
    count: 0,
    slots: [],
    dimensions: [],
    visibilities: [],
    views: [],
    samplers: [],
  };
  private __drawBindGroups: DrawBindGroups | undefined;
  /** State last recorded into the current render bundle encoder, used to skip redundant commands. */
  private __bundlePipeline?: GPURenderPipeline;
  private __bundleBindGroups: (GPUBindGroup | undefined)[] = [];
  private __bundleVertexBuffers: ({ buffer: GPUBuffer; offset: number; size: number } | undefined)[] = [];
  private __bundleIndexBuffer?: WebGpuBufferRange;
  /**
   * Vertex and index data of all primitives (and the per-mesh instance buffers), packed into a few
   * large GPU buffers. Each handle maps to a range of one of them.
   */
  private __vertexBufferArena?: WebGpuBufferArena;
  private __vertexBufferRanges: Map<WebGPUResourceHandle, WebGpuBufferRange> = new Map();
  /** Measures the GPU time of frames; created on first use (see Engine.gpuTimerEnabled). */
  private __gpuTimer?: WebGpuGpuTimer;
  private __bundleIndexFormat?: GPUIndexFormat;
  private __commandEncoder?: GPUCommandEncoder;
  /** Cached `gpuDevice.queue` ([SameObject]), read on every frame by flush(). */
  private __gpuQueue?: GPUQueue;
  private __renderBundles: Map<string, GPURenderBundle> = new Map();
  /**
   * The GPU frustum culling of the instances (Config.isGpuCullingEnabled), created on first use. Its allocations
   * are owned by the render bundles in `__renderBundles`, so every change of that map is reported to it
   * (see __clearRenderBundleCache).
   */
  private __gpuCulling?: WebGpuGpuCulling;
  /** Set when the GPU culling recreated its buffers: the render bundles binding them were dropped. */
  private __isGpuCullingResetPending = false;
  private __lastIsGpuCullingEnabled?: boolean;
  private __lastIsComputeSkinningEnabled?: boolean;
  private __lastIsFrustumCullingEnabled?: boolean;
  /** Fragment module of the depth prepass pipelines (it writes nothing; the color targets use writeMask 0). */
  private __depthOnlyFragmentModule?: GPUShaderModule;
  private __renderBundleEncoder?: GPURenderBundleEncoder;
  private __renderBundleEncoderKey?: string;
  private __systemDepthTexture?: GPUTexture;
  private __systemDepthTextureView?: GPUTextureView;
  private __uniformMorphOffsetsBuffer?: GPUBuffer;
  private __uniformMorphWeightsBuffer?: GPUBuffer;
  private __renderPassEncoder?: GPURenderPassEncoder;
  /**
   * The render pass encoder is kept open after a render pass has been recorded so that following
   * render passes drawing into the same attachments (without clearing) can be merged into it.
   * Every beginRenderPass/end pair is a comparatively expensive native call, and on tile-based GPUs
   * each extra pass also costs a load/store of the attachments.
   * These fields describe the currently open encoder.
   */
  private __renderPassEncoderOwner?: RenderPass;
  private __renderPassEncoderDisplayIdx = -1;
  private __renderPassEncoderTargetKind = RENDER_PASS_TARGET_KIND_NONE;
  private __renderPassEncoderTargetViews: (GPUTextureView | undefined)[] = [];
  /** Scratch array swapped with `__renderPassEncoderTargetViews` to avoid per-pass allocations. */
  private __candidateRenderPassTargetViews: (GPUTextureView | undefined)[] = [];
  /** Render bundles waiting to be executed in the open render pass. See __executeRenderBundle(). */
  private __pendingRenderBundles: GPURenderBundle[] = [];
  /**
   * The clear of a render pass that draws nothing, not encoded yet. See clearFrameBuffer().
   * The object is reused to keep the per-frame path free of allocations.
   */
  private __pendingClear = {
    active: false,
    engine: undefined as Engine | undefined,
    renderPass: undefined as RenderPass | undefined,
    displayIdx: 0,
    targetKind: RENDER_PASS_TARGET_KIND_NONE,
    targetViews: [] as (GPUTextureView | undefined)[],
    isColorClear: false,
    clearColor: { r: 0, g: 0, b: 0, a: 0 },
    isDepthClear: false,
    clearDepth: 1,
  };
  /** A depth clear of the system depth texture deferred to the next render pass attaching it. See flush(). */
  private __deferredSystemDepthClearValue: number | undefined;
  /** The render pass (and display) the pending render bundle encoder is recording for. */
  private __renderBundleEncoderOwner?: RenderPass;
  private __renderBundleEncoderDisplayIdx = -1;
  private __generateMipmapsShaderModule?: GPUShaderModule;
  private __generateMipmapsPipeline?: GPURenderPipeline;
  private __generateMipmapsFormat?: GPUTextureFormat;
  private __generateMipmapsSampler?: GPUSampler;
  private __generateMipmapsBindGroupLayout?: GPUBindGroupLayout;
  private __contextCurrentTextureView?: GPUTextureView;

  private __lastBindingStateVersion = -1;
  private __lastCurrentCameraComponentSid = -1;
  private __lastEntityRepositoryUpdateCount = -1;
  private __lastPrimitivesMaterialVariantUpdateCount = -1;
  private __lastMeshRendererComponentsUpdateCount = -1;

  private __srcTextureViewsForGeneratingMipmaps: Map<GPUTexture, Array<GPUTextureView>> = new Map();
  private __dstTextureViewsForGeneratingMipmaps: Map<GPUTexture, Array<Array<GPUTextureView>>> = new Map();
  private __bindGroupsForGeneratingMipmaps: Map<GPUTexture, Array<Array<GPUBindGroup>>> = new Map();

  private constructor() {
    super();
  }

  private static __assertArrayBufferView(
    array: TypedArray
  ): asserts array is TypedArray & ArrayBufferView<ArrayBuffer> {
    if (!(array.buffer instanceof ArrayBuffer)) {
      throw new Error('SharedArrayBuffer is not supported in this code path.');
    }
  }

  /**
   * Clears all cached resources including render pipelines, bind groups, and render bundles.
   * This method should be called when resources need to be recreated or when the rendering context changes.
   */
  clearCache() {
    this.__webGpuRenderPipelineMap.clear();
    this.__materialStateVersionMap.clear();
    // Called when textures are deleted, so drop every bind group that may bind one of them.
    this.__textureBindGroupCache.clear();
    this.__samplerBindGroupCache.clear();
    this.__bindGroupStorageBuffer = undefined;
    this.__storageBindGroupBuffers.length = 0;
    this.__clearRenderBundleCache();
  }

  /**
   * Adds a WebGPU device wrapper to the repository and initializes the command encoder.
   * This must be called before using any WebGPU functionality.
   *
   * @param webGpuDeviceWrapper - The WebGPU device wrapper containing the device and context
   */
  addWebGpuDeviceWrapper(webGpuDeviceWrapper: WebGpuDeviceWrapper) {
    this.__webGpuDeviceWrapper = webGpuDeviceWrapper;
    this.__gpuQueue = webGpuDeviceWrapper.gpuDevice.queue;
    this.__commandEncoder = this.__webGpuDeviceWrapper.gpuDevice.createCommandEncoder();
  }

  /**
   * Returns the WebGPU device wrapper instance.
   *
   * @returns The WebGPU device wrapper
   * @throws Error if the device wrapper has not been initialized
   */
  getWebGpuDeviceWrapper(): WebGpuDeviceWrapper {
    return this.__webGpuDeviceWrapper!;
  }

  /**
   * Returns the singleton instance of WebGpuResourceRepository.
   * Creates a new instance if one doesn't exist.
   *
   * @returns The singleton instance
   */
  static init(): WebGpuResourceRepository {
    return new WebGpuResourceRepository();
  }

  /**
   * Generates a unique resource number for tracking WebGPU resources.
   *
   * @returns A unique resource handle number
   */
  private getResourceNumber(): WebGPUResourceHandle {
    return ++this.__resourceCounter;
  }

  /**
   * Registers a WebGPU resource and assigns it a unique handle.
   *
   * @param obj - The WebGPU resource to register
   * @returns The unique handle for the registered resource
   */
  private __registerResource(obj: WebGpuResource) {
    const handle = this.getResourceNumber();
    (obj as any)._resourceUid = handle;
    this.__webGpuResources.set(handle, obj);
    return handle;
  }

  /**
   * Gets the current canvas size as a tuple of width and height.
   *
   * @returns A tuple containing [width, height] of the canvas
   */
  getCanvasSize(): [Size, Size] {
    const canvas = this.__webGpuDeviceWrapper!.canvas;
    return [canvas.width, canvas.height];
  }

  /**
   * Creates a WebGPU texture from ImageBitmap data with specified parameters.
   * This method handles texture creation, data upload, and optional mipmap generation.
   *
   * @param imageData - The ImageBitmap data to create the texture from
   * @param params - Configuration object containing texture parameters
   * @param params.level - Mipmap level (typically 0 for base level)
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture in pixels
   * @param params.height - Height of the texture in pixels
   * @param params.border - Border width (must be 0 for WebGPU)
   * @param params.format - Pixel format of the source data
   * @param params.type - Component type of the source data
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns Promise that resolves to the texture resource handle
   */
  public async createTextureFromImageBitmapData(
    imageData: ImageBitmapData,
    {
      internalFormat,
      width,
      height,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      width: Size;
      height: Size;
      generateMipmap: boolean;
    }
  ): Promise<WebGPUResourceHandle> {
    const textureHandle = await this.__createTextureInner(width, height, internalFormat, generateMipmap, imageData);

    return textureHandle;
  }

  /**
   * Creates a WebGPU texture from a data URI string.
   * This method loads the image from the data URI and creates a texture from it.
   *
   * @param dataUri - The data URI string containing the image data
   * @param params - Configuration object containing texture parameters
   * @param params.internalFormat - Internal format of the texture
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns Promise that resolves to the texture resource handle
   */
  async createTextureFromDataUri(
    dataUri: string,
    {
      internalFormat,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      generateMipmap: boolean;
    }
  ): Promise<WebGPUResourceHandle> {
    return new Promise<WebGPUResourceHandle>(resolve => {
      const img = new Image();
      if (!dataUri.match(/^data:/)) {
        img.crossOrigin = 'Anonymous';
      }
      img.onload = async () => {
        const width = img.width;
        const height = img.height;

        const texture = await this.createTextureFromHTMLImageElement(img, {
          internalFormat,
          width,
          height,
          generateMipmap,
        });

        resolve(texture);
      };

      img.src = dataUri;
    });
  }

  /**
   * Generates mipmaps for a 2D texture using the specified dimensions.
   * This method creates all mipmap levels from the base texture.
   *
   * @param textureHandle - Handle to the texture resource
   * @param width - Width of the base texture level
   * @param height - Height of the base texture level
   */
  generateMipmaps2d(textureHandle: WebGPUResourceHandle, width: number, height: number): void {
    const gpuTexture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      format: gpuTexture.format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      mipLevelCount: Math.floor(Math.log2(Math.max(width, height))) + 1,
    };
    this.generateMipmaps(gpuTexture, textureDescriptor);
  }

  /**
   * Generates mipmaps for a cube texture using the specified dimensions.
   * This method creates all mipmap levels for all 6 faces of the cube texture.
   *
   * @param textureHandle - Handle to the cube texture resource
   * @param width - Width of the base texture level
   * @param height - Height of the base texture level
   */
  generateMipmapsCube(textureHandle: WebGPUResourceHandle, width: number, height: number): void {
    const gpuTexture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 6],
      format: gpuTexture.format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      mipLevelCount: Math.floor(Math.log2(Math.max(width, height))) + 1,
    };
    this.generateMipmaps(gpuTexture, textureDescriptor);
  }

  /**
   * Reads pixel data from a texture and returns it as a Uint8Array.
   * This method is useful for debugging or post-processing texture data.
   *
   * @param textureHandle - Handle to the texture resource
   * @param width - Width of the texture region to read
   * @param height - Height of the texture region to read
   * @param frameBufferUid - Handle to the framebuffer (if applicable)
   * @param colorAttachmentIndex - Index of the color attachment to read from
   * @returns Promise that resolves to the pixel data as Uint8Array
   */
  async getTexturePixelData(
    textureHandle: WebGPUResourceHandle,
    width: number,
    height: number,
    _frameBufferUid: WebGPUResourceHandle,
    _colorAttachmentIndex: number
  ): Promise<Uint8Array> {
    const gpuTexture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const textureData = new Uint8Array(width * height * 4);
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const commandEncoder = gpuDevice.createCommandEncoder();
    const buffer = gpuDevice.createBuffer({
      size: width * height * 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    commandEncoder.copyTextureToBuffer(
      { texture: gpuTexture },
      { buffer, bytesPerRow: width * 4 },
      { width, height, depthOrArrayLayers: 1 }
    );
    gpuDevice.queue.submit([commandEncoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const arrayBuffer = buffer.getMappedRange();
    textureData.set(new Uint8Array(arrayBuffer));
    buffer.unmap();
    return textureData;
  }

  /**
   * Reads pixel data directly from a 2D texture (synchronous version).
   * Note: WebGPU does not support synchronous texture readback.
   * This method throws an error - use getPixelDataFromTextureAsync instead.
   */
  getPixelDataFromTexture(
    _textureHandle: WebGPUResourceHandle,
    _x: number,
    _y: number,
    _width: number,
    _height: number
  ): Uint8Array {
    throw new Error('WebGPU does not support synchronous texture readback. Use getPixelDataFromTextureAsync instead.');
  }

  /**
   * Reads pixel data directly from a 2D texture asynchronously.
   * This method uses a render-based approach to avoid requiring COPY_SRC usage on the source texture.
   * It renders the texture to a temporary render target with COPY_SRC, then reads from that.
   *
   * @param textureHandle - Handle to the texture to read from
   * @param x - X offset to start reading from (currently ignored, reads from 0)
   * @param y - Y offset to start reading from (currently ignored, reads from 0)
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns Promise resolving to the pixel data as a Uint8Array in RGBA format
   */
  async getPixelDataFromTextureAsync(
    textureHandle: WebGPUResourceHandle,
    _x: number,
    _y: number,
    width: number,
    height: number
  ): Promise<Uint8Array> {
    const gpuTexture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    if (!gpuTexture) {
      return new Uint8Array(0);
    }

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;

    // Create shader module for sampling 2D texture
    const shaderModule = gpuDevice.createShaderModule({
      code: /* wgsl */ `
        struct VertexOutput {
          @builtin(position) position: vec4f,
          @location(0) texCoord: vec2f,
        };

        @vertex
        fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
          var pos = array<vec2f, 4>(
            vec2f(-1.0, -1.0),
            vec2f( 1.0, -1.0),
            vec2f(-1.0,  1.0),
            vec2f( 1.0,  1.0)
          );

          var output: VertexOutput;
          output.position = vec4f(pos[vertexIndex], 0.0, 1.0);
          // Flip Y for correct orientation
          output.texCoord = vec2f(pos[vertexIndex].x * 0.5 + 0.5, 0.5 - pos[vertexIndex].y * 0.5);
          return output;
        }

        @group(0) @binding(0) var inputTexture: texture_2d<f32>;
        @group(0) @binding(1) var inputSampler: sampler;

        @fragment
        fn fragmentMain(input: VertexOutput) -> @location(0) vec4f {
          return textureSample(inputTexture, inputSampler, input.texCoord);
        }
      `,
    });

    // Create render pipeline
    const pipeline = gpuDevice.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: shaderModule,
        entryPoint: 'vertexMain',
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fragmentMain',
        targets: [{ format: 'rgba8unorm' }],
      },
      primitive: {
        topology: 'triangle-strip',
      },
    });

    // Create render target texture with CopySrc usage
    const renderTexture = gpuDevice.createTexture({
      size: [width, height],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });

    // Create sampler
    const sampler = gpuDevice.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    });

    // Create texture view for the input texture
    const textureView = gpuTexture.createView();

    // Create bind group
    const bindGroup = gpuDevice.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: textureView },
        { binding: 1, resource: sampler },
      ],
    });

    // Render
    const commandEncoder = gpuDevice.createCommandEncoder();
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: renderTexture.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });

    renderPass.setPipeline(pipeline);
    renderPass.setBindGroup(0, bindGroup);
    renderPass.draw(4);
    renderPass.end();

    // Copy render texture to buffer
    const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    const buffer = gpuDevice.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    commandEncoder.copyTextureToBuffer({ texture: renderTexture }, { buffer, bytesPerRow }, { width, height });

    gpuDevice.queue.submit([commandEncoder.finish()]);

    // Read back data
    await buffer.mapAsync(GPUMapMode.READ);
    const arrayBuffer = buffer.getMappedRange();

    const textureData = new Uint8Array(width * height * 4);
    const srcArray = new Uint8Array(arrayBuffer);
    for (let y = 0; y < height; y++) {
      const srcOffset = y * bytesPerRow;
      const dstOffset = y * width * 4;
      textureData.set(srcArray.slice(srcOffset, srcOffset + width * 4), dstOffset);
    }

    buffer.unmap();

    // Cleanup
    buffer.destroy();
    renderTexture.destroy();

    return textureData;
  }

  /**
   * Reads pixel data from a specific face of a cube texture.
   * Uses a shader-based approach to sample the cubemap and render to a 2D texture,
   * then copies the result to a buffer for CPU access.
   *
   * @param textureHandle - Handle to the cube texture
   * @param width - Width of the face texture
   * @param height - Height of the face texture
   * @param faceIndex - Index of the cube face (0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z)
   * @returns Promise resolving to the pixel data as a Uint8Array (RGBA format)
   */
  async getCubeTexturePixelData(
    textureHandle: WebGPUResourceHandle,
    width: number,
    height: number,
    faceIndex: number
  ): Promise<Uint8Array> {
    const gpuTexture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;

    // Determine if texture is HDR (floating-point format) or LDR
    // HDR textures need tone mapping and gamma correction, LDR textures should pass through unchanged
    const textureFormat = gpuTexture.format;
    // HDR formats: floating-point formats (r16float, rg16float, rgba16float, r32float, rg32float, rgba32float, rg11b10ufloat)
    // and rgb10a2unorm which has higher precision often used for HDR.
    // Note: Do NOT match integer formats like rgba16uint, rgba16sint, rgba32uint, rgba32sint
    const isHdrFormat = textureFormat.includes('float') || textureFormat === 'rgb10a2unorm';

    // Create shader module for sampling cubemap
    const shaderModule = gpuDevice.createShaderModule({
      code: /* wgsl */ `
        struct VertexOutput {
          @builtin(position) position: vec4f,
          @location(0) texCoord: vec2f,
        };

        @vertex
        fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
          var pos = array<vec2f, 4>(
            vec2f(-1.0, -1.0),
            vec2f( 1.0, -1.0),
            vec2f(-1.0,  1.0),
            vec2f( 1.0,  1.0)
          );

          var output: VertexOutput;
          output.position = vec4f(pos[vertexIndex], 0.0, 1.0);
          output.texCoord = pos[vertexIndex] * 0.5 + 0.5;
          return output;
        }

        @group(0) @binding(0) var cubemapTexture: texture_cube<f32>;
        @group(0) @binding(1) var cubemapSampler: sampler;

        struct Uniforms {
          faceIndex: i32,
          isHdr: i32,
        };
        @group(0) @binding(2) var<uniform> uniforms: Uniforms;

        fn getDirection(face: i32, uv: vec2f) -> vec3f {
          var st = uv * 2.0 - 1.0;
          if (face == 0) { return vec3f( 1.0, -st.y, -st.x); } // +X
          if (face == 1) { return vec3f(-1.0, -st.y,  st.x); } // -X
          if (face == 2) { return vec3f( st.x,  1.0,  st.y); } // +Y
          if (face == 3) { return vec3f( st.x, -1.0, -st.y); } // -Y
          if (face == 4) { return vec3f( st.x, -st.y,  1.0); } // +Z
          return vec3f(-st.x, -st.y, -1.0); // -Z
        }

        @fragment
        fn fragmentMain(input: VertexOutput) -> @location(0) vec4f {
          // Flip Y coordinate to match WebGPU's top-left origin coordinate system
          var flippedTexCoord = vec2f(input.texCoord.x, 1.0 - input.texCoord.y);
          var dir = normalize(getDirection(uniforms.faceIndex, flippedTexCoord));
          var color = textureSample(cubemapTexture, cubemapSampler, dir).rgb;

          // Only apply tone mapping and gamma correction for HDR textures
          // LDR textures (e.g., rgba8unorm) should pass through unchanged
          if (uniforms.isHdr != 0) {
            // Reinhard tone mapping
            color = color / (1.0 + color);

            // Gamma correction
            color = pow(color, vec3f(1.0 / 2.2));
          }

          return vec4f(color, 1.0);
        }
      `,
    });

    // Create render pipeline
    const pipeline = gpuDevice.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: shaderModule,
        entryPoint: 'vertexMain',
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fragmentMain',
        targets: [{ format: 'rgba8unorm' }],
      },
      primitive: {
        topology: 'triangle-strip',
      },
    });

    // Create render target texture with CopySrc usage
    const renderTexture = gpuDevice.createTexture({
      size: [width, height],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });

    // Create sampler
    const sampler = gpuDevice.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    });

    // Create uniform buffer for face index and HDR flag
    const uniformBuffer = gpuDevice.createBuffer({
      size: 16, // Align to 16 bytes (2 i32 values = 8 bytes, padded to 16)
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    gpuDevice.queue.writeBuffer(uniformBuffer, 0, new Int32Array([faceIndex, isHdrFormat ? 1 : 0]));

    // Create texture view for cubemap
    const cubeTextureView = gpuTexture.createView({
      dimension: 'cube',
    });

    // Create bind group
    const bindGroup = gpuDevice.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: cubeTextureView },
        { binding: 1, resource: sampler },
        { binding: 2, resource: { buffer: uniformBuffer } },
      ],
    });

    // Render
    const commandEncoder = gpuDevice.createCommandEncoder();
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: renderTexture.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });

    renderPass.setPipeline(pipeline);
    renderPass.setBindGroup(0, bindGroup);
    renderPass.draw(4);
    renderPass.end();

    // Copy render texture to buffer
    const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    const buffer = gpuDevice.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    commandEncoder.copyTextureToBuffer({ texture: renderTexture }, { buffer, bytesPerRow }, { width, height });

    gpuDevice.queue.submit([commandEncoder.finish()]);

    // Read back data
    await buffer.mapAsync(GPUMapMode.READ);
    const arrayBuffer = buffer.getMappedRange();

    const textureData = new Uint8Array(width * height * 4);
    const srcArray = new Uint8Array(arrayBuffer);
    for (let y = 0; y < height; y++) {
      const srcOffset = y * bytesPerRow;
      const dstOffset = y * width * 4;
      textureData.set(srcArray.slice(srcOffset, srcOffset + width * 4), dstOffset);
    }

    buffer.unmap();

    // Cleanup
    buffer.destroy();
    uniformBuffer.destroy();
    renderTexture.destroy();

    return textureData;
  }

  /**
   * Generates mipmaps for a texture using render passes (including CubeMap support).
   * This is an optimized method adapted from WebGPU best practices that uses
   * a custom shader to generate each mipmap level from the previous one.
   *
   * @remarks
   * Adapted from: https://toji.dev/webgpu-best-practices/img-textures#generating-mipmaps
   * @param texture - The GPU texture to generate mipmaps for
   * @param textureDescriptor - Descriptor containing texture format and dimensions
   */
  generateMipmaps(texture: GPUTexture, textureDescriptor: GPUTextureDescriptor) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;

    if (this.__generateMipmapsShaderModule == null) {
      this.__generateMipmapsShaderModule = gpuDevice.createShaderModule({
        code: /* wgsl */ `
          var<private> pos : array<vec2f, 4> = array<vec2f, 4>(
            vec2f(-1, 1), vec2f(1, 1),
            vec2f(-1, -1), vec2f(1, -1));

          struct VertexOutput {
            @builtin(position) position : vec4f,
            @location(0) texCoord : vec2f,
          };

          @vertex
          fn vertexMain(@builtin(vertex_index) vertexIndex : u32) -> VertexOutput {
            var output : VertexOutput;
            output.texCoord = pos[vertexIndex] * vec2f(0.5, -0.5) + vec2f(0.5);
            output.position = vec4f(pos[vertexIndex], 0, 1);
            return output;
          }

          @group(0) @binding(0) var imgSampler : sampler;
          @group(0) @binding(1) var img : texture_2d<f32>;

          @fragment
          fn fragmentMain(@location(0) texCoord : vec2f) -> @location(0) vec4f {
            return textureSample(img, imgSampler, texCoord);
          }
        `,
      });
    }

    if (this.__generateMipmapsPipeline != null && textureDescriptor.format !== this.__generateMipmapsFormat) {
      this.__generateMipmapsPipeline = undefined;
    }
    if (this.__generateMipmapsPipeline == null) {
      this.__generateMipmapsBindGroupLayout = gpuDevice.createBindGroupLayout({
        entries: [
          {
            binding: 0,
            visibility: GPUShaderStage.FRAGMENT,
            sampler: {
              type: 'filtering',
            },
          },
          {
            binding: 1,
            visibility: GPUShaderStage.FRAGMENT,
            texture: {
              viewDimension: '2d',
            },
          },
        ],
      });
      const pipelineLayout = gpuDevice.createPipelineLayout({
        bindGroupLayouts: [this.__generateMipmapsBindGroupLayout],
      });
      this.__generateMipmapsPipeline = gpuDevice.createRenderPipeline({
        layout: pipelineLayout,
        vertex: {
          module: this.__generateMipmapsShaderModule,
          entryPoint: 'vertexMain',
        },
        fragment: {
          module: this.__generateMipmapsShaderModule,
          entryPoint: 'fragmentMain',
          targets: [
            {
              format: textureDescriptor.format,
            },
          ],
        },
        primitive: {
          topology: 'triangle-strip',
          stripIndexFormat: 'uint32',
        },
      });
      this.__generateMipmapsFormat = textureDescriptor.format;
    }

    if (this.__generateMipmapsSampler == null) {
      this.__generateMipmapsSampler = gpuDevice.createSampler({ minFilter: 'linear' });
    }

    this.__flushRenderPassWork();
    const isCubemap = texture.dimension === '2d' && texture.depthOrArrayLayers === 6;
    const layerCount = isCubemap ? 6 : 1;

    for (let layer = 0; layer < layerCount; ++layer) {
      const srcTextureViewsMap = this.__srcTextureViewsForGeneratingMipmaps.get(texture);
      if (srcTextureViewsMap == null || srcTextureViewsMap[layer] == null) {
        const srcView = texture.createView({
          dimension: '2d',
          baseMipLevel: 0,
          mipLevelCount: 1,
          baseArrayLayer: layer,
          arrayLayerCount: 1,
        });
        if (srcTextureViewsMap == null) {
          this.__srcTextureViewsForGeneratingMipmaps.set(texture, []);
        }
        this.__srcTextureViewsForGeneratingMipmaps.get(texture)![layer] = srcView;
      }
      let srcView = this.__srcTextureViewsForGeneratingMipmaps.get(texture)![layer];

      for (let i = 1; i < textureDescriptor.mipLevelCount!; ++i) {
        const dstTextureViewsMap = this.__dstTextureViewsForGeneratingMipmaps.get(texture);
        if (dstTextureViewsMap == null || dstTextureViewsMap[layer] == null || dstTextureViewsMap[layer][i] == null) {
          const dstView = texture.createView({
            dimension: '2d',
            baseMipLevel: i,
            mipLevelCount: 1,
            baseArrayLayer: layer,
            arrayLayerCount: 1,
          });

          if (dstTextureViewsMap == null) {
            this.__dstTextureViewsForGeneratingMipmaps.set(texture, []);
          }
          if (this.__dstTextureViewsForGeneratingMipmaps.get(texture)![layer] == null) {
            this.__dstTextureViewsForGeneratingMipmaps.get(texture)![layer] = [];
          }
          this.__dstTextureViewsForGeneratingMipmaps.get(texture)![layer][i] = dstView;
        }
        const dstView = this.__dstTextureViewsForGeneratingMipmaps.get(texture)![layer][i];

        const passEncoder = this.__commandEncoder!.beginRenderPass({
          colorAttachments: [
            {
              view: dstView,
              loadOp: 'load',
              storeOp: 'store',
            },
          ],
        });

        const bindGroupsMap = this.__bindGroupsForGeneratingMipmaps.get(texture);
        if (bindGroupsMap == null || bindGroupsMap[layer] == null || bindGroupsMap[layer][i] == null) {
          const bindGroup = gpuDevice.createBindGroup({
            layout: this.__generateMipmapsBindGroupLayout!,
            entries: [
              {
                binding: 0,
                resource: this.__generateMipmapsSampler,
              },
              {
                binding: 1,
                resource: srcView,
              },
            ],
          });

          if (bindGroupsMap == null) {
            this.__bindGroupsForGeneratingMipmaps.set(texture, []);
          }
          if (this.__bindGroupsForGeneratingMipmaps.get(texture)![layer] == null) {
            this.__bindGroupsForGeneratingMipmaps.get(texture)![layer] = [];
          }
          this.__bindGroupsForGeneratingMipmaps.get(texture)![layer][i] = bindGroup;
        }
        const bindGroup = this.__bindGroupsForGeneratingMipmaps.get(texture)![layer][i];
        // Render
        passEncoder.setPipeline(this.__generateMipmapsPipeline);
        passEncoder.setBindGroup(0, bindGroup);
        passEncoder.draw(4);
        passEncoder.end();

        srcView = dstView;
      }
    }
  }

  /**
   * Creates a texture sampler with the specified filtering and wrapping parameters.
   * The sampler defines how textures are filtered and wrapped when accessed in shaders.
   *
   * @param params - Configuration object for the sampler
   * @param params.magFilter - Magnification filter mode
   * @param params.minFilter - Minification filter mode
   * @param params.wrapS - Wrapping mode for S (U) texture coordinate
   * @param params.wrapT - Wrapping mode for T (V) texture coordinate
   * @param params.wrapR - Wrapping mode for R (W) texture coordinate
   * @param params.anisotropy - Whether to enable anisotropic filtering
   * @returns Handle to the created sampler resource
   */
  createTextureSampler({
    magFilter,
    minFilter,
    wrapS,
    wrapT,
    wrapR,
    anisotropy,
  }: {
    magFilter: TextureParameterEnum;
    minFilter: TextureParameterEnum;
    wrapS: TextureParameterEnum;
    wrapT: TextureParameterEnum;
    wrapR: TextureParameterEnum;
    anisotropy: boolean;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const maxAnisotropy = anisotropy ? 4 : 1;

    const desc = {
      magFilter: magFilter.webgpu as GPUFilterMode,
      minFilter: minFilter.webgpu as GPUFilterMode,
      mipmapFilter:
        minFilter === TextureParameter.LinearMipmapLinear || minFilter === TextureParameter.NearestMipmapLinear
          ? 'linear'
          : 'nearest',
      addressModeU: wrapS.webgpu as GPUAddressMode,
      addressModeV: wrapT.webgpu as GPUAddressMode,
      addressModeW: wrapR.webgpu as GPUAddressMode,
      // lodMinClamp: 0,
      // lodMaxClamp: 32,
      maxAnisotropy,
    } as GPUSamplerDescriptor;

    if (desc.magFilter === 'nearest' || desc.minFilter === 'nearest' || desc.mipmapFilter === 'nearest') {
      desc.maxAnisotropy = 1;
    }

    const sampler = gpuDevice.createSampler(desc);

    const samplerHandle = this.__registerResource(sampler);

    return samplerHandle;
  }

  /**
   * Creates a WebGPU vertex buffer from an accessor containing vertex data.
   * The buffer is created with the appropriate size and the data is uploaded immediately.
   *
   * @param accessor - Accessor containing the vertex data to upload
   * @returns Handle to the created vertex buffer
   */
  public createVertexBuffer(accessor: Accessor): WebGPUResourceHandle {
    return this.__allocateVertexBufferRange(accessor.getUint8Array());
  }

  /**
   * Creates a WebGPU vertex buffer from a typed array.
   * This is a more direct method when you have raw typed array data.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns Handle to the created vertex buffer resource
   */
  createVertexBufferFromTypedArray(typedArray: TypedArray): WebGPUResourceHandle {
    return this.__allocateVertexBufferRange(
      new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength)
    );
  }

  /**
   * Vertex formats that normalize integer data to floats inside the GPU.
   * WebGPU only provides these formats for two or four components.
   */
  private static readonly __normalizedVertexFormats = new Set<string>([
    'unorm8x2',
    'unorm8x4',
    'snorm8x2',
    'snorm8x4',
    'unorm16x2',
    'unorm16x4',
    'snorm16x2',
    'snorm16x4',
  ]);

  /**
   * Returns the WebGPU vertex format for an attribute accessor.
   * An accessor with the normalized flag uses a unorm/snorm format so that the GPU converts
   * its integer data to the [0, 1] / [-1, 1] range before the vertex shader reads it.
   *
   * @param accessor - Accessor of the vertex attribute
   * @returns The vertex format to declare in the pipeline layout
   */
  private static __getVertexFormat(accessor: Accessor): GPUVertexFormat {
    const componentType = accessor.componentType;
    const compositionType = accessor.compositionType;
    if (accessor.normalized) {
      let prefix = '';
      if (componentType === ComponentType.UnsignedByte) {
        prefix = 'unorm8';
      } else if (componentType === ComponentType.Byte) {
        prefix = 'snorm8';
      } else if (componentType === ComponentType.UnsignedShort) {
        prefix = 'unorm16';
      } else if (componentType === ComponentType.Short) {
        prefix = 'snorm16';
      }
      const normalizedFormat = prefix + compositionType.webgpu;
      if (prefix !== '' && WebGpuResourceRepository.__normalizedVertexFormats.has(normalizedFormat)) {
        return normalizedFormat as GPUVertexFormat;
      }
    }
    return (componentType.webgpu + compositionType.webgpu) as GPUVertexFormat;
  }

  /**
   * Creates a WebGPU index buffer from an accessor containing index data.
   * Automatically converts UnsignedByte indices to UnsignedShort since WebGPU
   * doesn't support 8-bit index buffers.
   *
   * @param accessor - Accessor containing the index data to upload
   * @returns Handle to the created index buffer resource
   */
  public createIndexBuffer(accessor: Accessor): WebGPUResourceHandle {
    return this.__allocateVertexBufferRange(WebGpuResourceRepository.__getIndexData(accessor));
  }

  /**
   * Returns the index data of an accessor in a format WebGPU accepts.
   * WebGPU does not support 8-bit indices, so they are widened to 16 bits.
   */
  private static __getIndexData(accessor: Accessor): Uint8Array {
    if (accessor.componentType !== ComponentType.UnsignedByte) {
      return accessor.getUint8Array();
    }
    const typedArray = accessor.getTypedArray();
    const uint16Array = new Uint16Array(typedArray.length);
    for (let i = 0; i < typedArray.length; i++) {
      uint16Array[i] = typedArray[i];
    }
    return new Uint8Array(uint16Array.buffer);
  }

  private __getVertexBufferArena(): WebGpuBufferArena {
    if (this.__vertexBufferArena == null) {
      this.__vertexBufferArena = new WebGpuBufferArena(
        this.__webGpuDeviceWrapper!.gpuDevice,
        GPUBufferUsage.VERTEX | GPUBufferUsage.INDEX
      );
    }
    return this.__vertexBufferArena;
  }

  /**
   * Uploads vertex or index data into the shared vertex buffer arena and returns a handle to the range.
   */
  private __allocateVertexBufferRange(data: Uint8Array): WebGPUResourceHandle {
    const range = this.__getVertexBufferArena().allocate(data);
    const handle = this.getResourceNumber();
    this.__vertexBufferRanges.set(handle, range);
    return handle;
  }

  /**
   * Returns the buffer range of a vertex or index buffer handle.
   * @internal
   */
  _getVertexBufferRange(resourceHandle: WebGPUResourceHandle): WebGpuBufferRange | undefined {
    return this.__vertexBufferRanges.get(resourceHandle);
  }

  private __releaseVertexBufferRange(resourceHandle: WebGPUResourceHandle): boolean {
    const range = this.__vertexBufferRanges.get(resourceHandle);
    if (range == null) {
      return false;
    }
    this.__vertexBufferArena!.release(range);
    this.__vertexBufferRanges.delete(resourceHandle);
    // A released range can be reused for other data right away. Recorded render bundles may still bind
    // it, so drop them; they are re-recorded on the next frame. Releases are rare (meshes or instances
    // being replaced), so this does not affect static scenes.
    this.__clearRenderBundleCache();
    return true;
  }

  /**
   * Updates the data in an existing vertex buffer with new data from an accessor.
   * The data must not be larger than the data the buffer was created with.
   *
   * @param accessor - Accessor containing the new vertex data
   * @param resourceHandle - Handle to the existing vertex buffer to update
   * @throws Error if the vertex buffer is not found
   */
  updateVertexBuffer(accessor: Accessor, resourceHandle: WebGPUResourceHandle) {
    const range = this.__vertexBufferRanges.get(resourceHandle);
    if (Is.not.exist(range)) {
      throw new Error('Not found VBO.');
    }
    this.__vertexBufferArena!.write(range, accessor.getUint8Array());
  }

  /**
   * Updates the data in an existing index buffer with new data from an accessor.
   * Automatically handles conversion of UnsignedByte indices to UnsignedShort if needed.
   *
   * @param accessor - Accessor containing the new index data
   * @param resourceHandle - Handle to the existing index buffer to update
   * @throws Error if the index buffer is not found
   */
  updateIndexBuffer(accessor: Accessor, resourceHandle: WebGPUResourceHandle) {
    const range = this.__vertexBufferRanges.get(resourceHandle);
    if (Is.not.exist(range)) {
      throw new Error('Not found IBO.');
    }
    this.__vertexBufferArena!.write(range, WebGpuResourceRepository.__getIndexData(accessor));
  }

  /**
   * Deletes a vertex buffer and releases its range of the vertex buffer arena.
   *
   * @param resourceHandle - Handle to the vertex buffer to delete
   * @throws Error if the vertex buffer is not found
   */
  deleteVertexBuffer(resourceHandle: WebGPUResourceHandle) {
    if (!this.__releaseVertexBufferRange(resourceHandle)) {
      throw new Error('Not found VBO.');
    }
  }

  /**
   * Creates vertex and index buffers for a primitive and returns their handles.
   * This method processes all vertex attributes and creates appropriate buffers
   * while tracking which attributes are present.
   *
   * @param primitive - The primitive containing vertex and index data
   * @returns Object containing buffer handles and attribute flags
   */
  createVertexBufferAndIndexBuffer(primitive: Primitive): VertexHandles {
    let iboHandle: WebGPUResourceHandle;
    if (primitive.hasIndices()) {
      iboHandle = this.createIndexBuffer(primitive.indicesAccessor!);
    }

    const attributesFlags: boolean[] = [];
    for (let i = 0; i < VertexAttribute.AttributeTypeNumber; i++) {
      attributesFlags[i] = false;
    }
    const vboHandles: Array<WebGLResourceHandle> = [];
    primitive.attributeAccessors.forEach((accessor: Accessor, i: number) => {
      const vboHandle = this.createVertexBuffer(accessor);
      const slotIdx = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);
      attributesFlags[slotIdx] = true;
      vboHandles.push(vboHandle);
    });

    return {
      vaoHandle: -1,
      iboHandle: iboHandle!,
      vboHandles: vboHandles,
      attributesFlags: attributesFlags,
      setComplete: false,
    };
  }

  /**
   * Updates the vertex and index buffers for a primitive with new data.
   * This method updates all existing buffers with fresh data from the primitive.
   *
   * @param primitive - The primitive containing the updated vertex and index data
   * @param vertexHandles - Object containing the handles to the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive: Primitive, vertexHandles: VertexHandles) {
    if (vertexHandles.iboHandle) {
      this.updateIndexBuffer(primitive.indicesAccessor as Accessor, vertexHandles.iboHandle);
    }

    const attributeAccessors = primitive.attributeAccessors;
    for (let i = 0; i < attributeAccessors.length; i++) {
      this.updateVertexBuffer(attributeAccessors[i], vertexHandles.vboHandles[i]);
    }
  }

  /**
   * Deletes all vertex data resources (vertex and index buffers) associated with vertex handles.
   * This method destroys both vertex buffers and index buffers to free GPU memory.
   *
   * @param vertexHandles - Object containing handles to the vertex data resources to delete
   */
  deleteVertexDataResources(vertexHandles: VertexHandles) {
    if (Is.exist(vertexHandles.iboHandle)) {
      this.__releaseVertexBufferRange(vertexHandles.iboHandle);
    }

    for (const vboHandle of vertexHandles.vboHandles) {
      this.__releaseVertexBufferRange(vboHandle);
    }
  }

  /**
   * Configures vertex data layout for the rendering pipeline.
   * This method sets up vertex buffer layouts including both per-vertex and per-instance data.
   *
   * @param bufferHandles - Object containing vertex array object, index buffer, and vertex buffer handles
   * @param bufferHandles.vboHandles - Array of vertex buffer handles
   * @param primitive - The primitive containing vertex attribute information
   */
  setVertexDataToPipeline(
    {
      vboHandles,
    }: {
      vboHandles: Array<WebGPUResourceHandle>;
    },
    primitive: Primitive
  ) {
    const buffers: GPUVertexBufferLayout[] = [];

    // Vertex Buffer Settings
    /// Each vertex attributes
    const attributes: GPUVertexAttribute[] = [];
    for (let i = 0; i < vboHandles.length; i++) {
      const shaderLocation = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);

      const gpuVertexFormat = WebGpuResourceRepository.__getVertexFormat(primitive.attributeAccessors[i]);
      attributes.push({
        shaderLocation,
        offset: primitive.attributeAccessors[i].byteOffsetInBufferView,
        format: gpuVertexFormat,
      });
    }
    buffers[0] = {
      stepMode: 'vertex',
      attributes,
      arrayStride: primitive.attributeAccessors[0].byteStride,
    };

    /// Instance Buffer
    buffers[1] = {
      stepMode: 'instance',
      attributes: [
        {
          shaderLocation: VertexAttribute.Instance.getAttributeSlot(),
          offset: 0,
          format: 'uint32x4',
        },
      ],
      arrayStride: 4 * 4,
    };
  }

  /**
   * Checks and logs shader compilation status and error messages.
   * This method provides detailed debugging information when shader compilation fails.
   *
   * @param engine - The engine instance for logging
   * @param materialTypeName - Name of the material type for debugging
   * @param shaderText - The shader source code that was compiled
   * @param info - WebGPU compilation info containing messages and errors
   * @returns True if compilation was successful, false otherwise
   */
  private __checkShaderCompileStatus(
    engine: Engine,
    materialTypeName: string,
    shaderText: string,
    info: GPUCompilationInfo
  ): boolean {
    engine.logger.info(`MaterialTypeName: ${materialTypeName}`);
    const lineNumberedShaderText = MiscUtil.addLineNumberToCode(shaderText);
    engine.logger.info(lineNumberedShaderText);
    let isOk = true;
    for (let i = 0; i < info.messages.length; i++) {
      engine.logger.info(info.messages[i].message);
      isOk = false;
    }

    return isOk;
  }

  /**
   * Creates shader modules (vertex and fragment) from shader source code.
   * This method compiles both vertex and fragment shaders and returns their handles.
   *
   * @param params - Configuration object for shader creation
   * @param params.engine - The engine instance for logging
   * @param params.material - The material that will use these shaders
   * @param params.vertexShaderStr - WGSL vertex shader source code
   * @param params.fragmentShaderStr - WGSL fragment shader source code
   * @returns Handle to the shader program containing both modules
   */
  createShaderProgram({
    config,
    engine,
    material,
    vertexShaderStr,
    fragmentShaderStr,
  }: {
    config: Config;
    engine: Engine;
    material: Material;
    vertexShaderStr: string;
    fragmentShaderStr: string;
  }) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const vsModule = gpuDevice.createShaderModule({
      code: vertexShaderStr,
      label: `${material.materialTypeName} vertex shader`,
    });
    if (config.cgApiDebugConsoleOutput) {
      vsModule.getCompilationInfo().then(info => {
        if (info.messages.length > 0) {
          this.__checkShaderCompileStatus(engine, material.materialTypeName, vertexShaderStr, info);
        }
      });
    }
    const fsModule = gpuDevice.createShaderModule({
      code: fragmentShaderStr,
      label: `${material.materialTypeName} fragment shader`,
    });
    if (config.cgApiDebugConsoleOutput) {
      fsModule.getCompilationInfo().then(info => {
        if (info.messages.length > 0) {
          this.__checkShaderCompileStatus(engine, material.materialTypeName, fragmentShaderStr, info);
        }
      });
    }

    const modules = {
      vsModule,
      fsModule,
    };
    const modulesHandle = this.__registerResource(modules);

    return modulesHandle;
  }

  /**
   * Clears the framebuffer with the specified clear values.
   * This method is executed when the render pass has no entities to render,
   * but still needs to perform clear operations.
   *
   * @param renderPass - The render pass containing clear settings and target framebuffer
   */
  clearFrameBuffer(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    if (renderPass.entities.length > 0) {
      return;
    }
    // this method is executed when the renderPass has no entities.
    // If the renderPass has entities, the clear operation is executed in the createRenderPassEncoder method.

    if (!renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer) {
      return;
    }

    const webXRSystem = engine._webXRSystemIfEnabled;
    const isXrTarget = renderPass.getFramebuffer() == null && webXRSystem?.isWebXRMode && renderPass.isOutputForVr;
    if (renderPass.getResolveFramebuffer() == null && !isXrTarget) {
      // Nothing is drawn by this render pass, so beginning a render pass only to clear is deferred.
      // The clear is folded into the load ops of the next render pass on the same attachments
      // (see createRenderPassEncoder), or encoded on its own when something else comes first.
      const targetViews = this.__candidateRenderPassTargetViews;
      const targetKind = this.__collectRenderPassTargetViews(engine, renderPass, targetViews);
      const pendingClear = this.__pendingClear;
      if (pendingClear.active) {
        if (
          targetKind !== pendingClear.targetKind ||
          !WebGpuResourceRepository.__isSameTargetViews(targetViews, pendingClear.targetViews)
        ) {
          this.__encodePendingClear();
        }
      }
      if (!pendingClear.active) {
        pendingClear.active = true;
        pendingClear.engine = engine;
        pendingClear.renderPass = renderPass;
        pendingClear.displayIdx = displayIdx;
        pendingClear.targetKind = targetKind;
        // Swap the scratch arrays instead of copying the views.
        this.__candidateRenderPassTargetViews = pendingClear.targetViews;
        pendingClear.targetViews = targetViews;
      }
      // A later clear of the same attachment overrides an earlier one.
      if (renderPass.toClearColorBuffer) {
        const clearColor = renderPass.clearColor;
        pendingClear.isColorClear = true;
        pendingClear.clearColor.r = clearColor.x;
        pendingClear.clearColor.g = clearColor.y;
        pendingClear.clearColor.b = clearColor.z;
        pendingClear.clearColor.a = clearColor.w;
      }
      if (renderPass.toClearDepthBuffer) {
        pendingClear.isDepthClear = true;
        pendingClear.clearDepth = renderPass.clearDepth;
      }
      return;
    }
    // A MSAA pass would resolve into its resolve target at the end of the pass, which the
    // standalone clear below never did, so it is not merged.
    this.__flushRenderPassWork();

    const colorAttachments: GPURenderPassColorAttachment[] = [];
    let depthStencilAttachment: GPURenderPassDepthStencilAttachment | undefined;
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (renderPass.toClearColorBuffer) {
      const framebuffer = renderPass.getFramebuffer();
      if (framebuffer != null) {
        for (let colorAttachment of framebuffer.colorAttachments) {
          const textureView = this.__webGpuResources.get(
            colorAttachment._textureViewAsRenderTargetResourceUid
          ) as GPUTextureView;
          colorAttachments.push({
            view: textureView,
            clearValue: {
              r: renderPass.clearColor.x,
              g: renderPass.clearColor.y,
              b: renderPass.clearColor.z,
              a: renderPass.clearColor.w,
            },
            loadOp: 'clear',
            storeOp: 'store',
          });
        }
      } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU!,
          view
        );
        colorAttachments.push({
          view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
          clearValue: {
            r: renderPass.clearColor.x,
            g: renderPass.clearColor.y,
            b: renderPass.clearColor.z,
            a: renderPass.clearColor.w,
          },
          loadOp: 'clear',
          storeOp: 'store',
        });
      } else {
        colorAttachments.push({
          view: this.__getContextCurrentTextureView(),
          clearValue: {
            r: renderPass.clearColor.x,
            g: renderPass.clearColor.y,
            b: renderPass.clearColor.z,
            a: renderPass.clearColor.w,
          },
          loadOp: 'clear',
          storeOp: 'store',
        });
      }
    }
    if (renderPass.toClearDepthBuffer) {
      const framebuffer = renderPass.getFramebuffer();
      if (framebuffer != null && framebuffer.depthAttachment != null) {
        const depthTextureView = this.__webGpuResources.get(
          framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        };
      } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU!,
          view
        );
        depthStencilAttachment = {
          view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        };
      } else {
        depthStencilAttachment = {
          view: this.__systemDepthTextureView!,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        };
      }
    }

    const renderPassDescriptor: GPURenderPassDescriptor = {
      colorAttachments: colorAttachments,
      depthStencilAttachment: depthStencilAttachment,
      label: renderPass.uniqueName,
    };
    const passEncoder = this.__beginRenderPass(renderPassDescriptor);
    passEncoder.end();
  }

  /**
   * Executes a draw call for rendering a primitive with the specified material and render pass.
   * This is the core rendering method that sets up the render pipeline, bind groups,
   * and executes the actual GPU draw commands.
   *
   * @param primitive - The geometric primitive to render (vertices, indices, attributes)
   * @param material - The material containing shaders and rendering properties
   * @param renderPass - The render pass defining render targets and clear operations
   * @param cameraId - Identifier for the camera used for rendering
   * @param zWrite - Whether to enable depth writing during rendering
   * @param options - `depthOnly` draws the primitive with a depth-only pipeline (the depth prepass);
   * `allowEqualDepth` lets the color pass pass the depth written by the prepass
   */
  draw(
    engine: Engine,
    primitive: Primitive,
    material: Material,
    renderPass: RenderPass,
    cameraId: number,
    zWrite: boolean,
    _displayIdx: number,
    options: { depthOnly?: boolean; allowEqualDepth?: boolean } = {}
  ) {
    const isBufferLessRendering = renderPass.isBufferLessRenderingMode();
    const VertexHandles = primitive._vertexHandles;
    if (!isBufferLessRendering && VertexHandles == null) {
      return;
    }

    let meshRendererComponentFingerPrint = '';
    let diffuseCubeMap: CubeTexture | RenderTargetTextureCube | undefined;
    let specularCubeMap: CubeTexture | RenderTargetTextureCube | undefined;
    let sheenCubeMap: CubeTexture | RenderTargetTextureCube | undefined;
    if (!isBufferLessRendering) {
      const mesh = primitive.mesh as Mesh;
      const entity = mesh.meshEntitiesInner[0]; // get base mesh for instancing draw
      const meshRendererComponent = entity.getMeshRenderer()!;

      material._materialContent._setInternalSettingParametersToGpuWebGpu({
        engine,
        material: material,
        args: {
          cameraComponentSid: cameraId,
          entity,
          specularCube: meshRendererComponent.specularCubeMap,
        },
      });
      diffuseCubeMap = meshRendererComponent.diffuseCubeMap;
      specularCubeMap = meshRendererComponent.specularCubeMap;
      sheenCubeMap = meshRendererComponent.sheenCubeMap;
      meshRendererComponentFingerPrint = meshRendererComponent.getFingerPrint();
    } else {
      // A buffer-less draw (e.g. the raymarching full-screen pass) has no mesh
      // renderer component, so take the IBL environment from the material.
      const diffuseEnvValue = material.getTextureParameter(ShaderSemantics.DiffuseEnvTexture.str);
      if (diffuseEnvValue != null) {
        diffuseCubeMap = diffuseEnvValue[1] as CubeTexture | RenderTargetTextureCube;
      }
      const specularEnvValue = material.getTextureParameter(ShaderSemantics.SpecularEnvTexture.str);
      if (specularEnvValue != null) {
        specularCubeMap = specularEnvValue[1] as CubeTexture | RenderTargetTextureCube;
      }
      const sheenEnvValue = material.getTextureParameter(ShaderSemantics.SheenEnvTexture.str);
      if (sheenEnvValue != null) {
        sheenCubeMap = sheenEnvValue[1] as CubeTexture | RenderTargetTextureCube;
      }
    }

    const renderPipelineId = `${primitive._getFingerPrint()} ${material._getFingerPrint()} ${material.__materialTypeName} ${
      renderPass.renderPassUID
    } ${meshRendererComponentFingerPrint} ${zWrite} `;

    const bindGroups = this.__getDrawBindGroups(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap);

    const [pipeline, _recreated] = this.getOrCreateRenderPipeline(
      renderPipelineId,
      bindGroups.pipelineLayoutKey,
      bindGroups.pipelineLayout,
      primitive,
      material,
      renderPass,
      zWrite,
      options
    );

    // The commands below are recorded into a render bundle that is replayed on every frame, and the
    // browser processes each recorded command again on every replay. Skip commands that would set the
    // state already set by the previous draw of the same bundle encoder.
    const renderBundleEncoder = this.__renderBundleEncoder!;
    const boundBindGroups = this.__bundleBindGroups;
    if (boundBindGroups[0] !== bindGroups.storage) {
      renderBundleEncoder.setBindGroup(0, bindGroups.storage);
      boundBindGroups[0] = bindGroups.storage;
    }
    if (this.__bundlePipeline !== pipeline) {
      renderBundleEncoder.setPipeline(pipeline);
      this.__bundlePipeline = pipeline;
    }
    if (boundBindGroups[1] !== bindGroups.texture) {
      renderBundleEncoder.setBindGroup(1, bindGroups.texture);
      boundBindGroups[1] = bindGroups.texture;
    }
    if (boundBindGroups[2] !== bindGroups.sampler) {
      renderBundleEncoder.setBindGroup(2, bindGroups.sampler);
      boundBindGroups[2] = bindGroups.sampler;
    }
    // With GPU culling, the instance vertex buffer is the range of the visible instances written by the culling
    // compute pass (same layout as the variation VBO), and the instance count comes from an indirect buffer.
    const culledDraw = isBufferLessRendering
      ? undefined
      : this.__registerGpuCulledDraw(engine, primitive, primitive.mesh as Mesh, renderPass, cameraId);
    if (culledDraw?.deformedVertexOffset !== undefined) {
      // The vertex shader reads the vertices deformed by the compute shader at this offset (processGeometry).
      this.__selectDeformedVertexOffset(culledDraw.deformedVertexOffset);
    }
    const drawParametersBindGroup = this.__currentDrawParametersBindGroup!;
    if (boundBindGroups[3] !== drawParametersBindGroup) {
      renderBundleEncoder.setBindGroup(3, drawParametersBindGroup);
      boundBindGroups[3] = drawParametersBindGroup;
    }
    if (isBufferLessRendering) {
      renderBundleEncoder.draw(renderPass._drawVertexNumberForBufferLessRendering);
    } else {
      const mesh = primitive.mesh as Mesh;
      // Vertex and index data are ranges of a few shared buffers (see WebGpuBufferArena).
      const vertexBufferRanges = this.__vertexBufferRanges;
      const boundVertexBuffers = this.__bundleVertexBuffers;
      const instanceBuffer = culledDraw?.instanceVertexBuffer ?? vertexBufferRanges.get(mesh._variationVBOUid)!;
      if (boundVertexBuffers[0] !== instanceBuffer) {
        renderBundleEncoder.setVertexBuffer(0, instanceBuffer.buffer, instanceBuffer.offset, instanceBuffer.size);
        boundVertexBuffers[0] = instanceBuffer;
      }
      const vboHandles = VertexHandles!.vboHandles;
      for (let i = 0; i < vboHandles.length; i++) {
        const vertexBuffer = vertexBufferRanges.get(vboHandles[i])!;
        if (boundVertexBuffers[i + 1] !== vertexBuffer) {
          renderBundleEncoder.setVertexBuffer(i + 1, vertexBuffer.buffer, vertexBuffer.offset, vertexBuffer.size);
          boundVertexBuffers[i + 1] = vertexBuffer;
        }
      }

      if (primitive.hasIndices()) {
        const indicesBuffer = vertexBufferRanges.get(VertexHandles!.iboHandle!)!;
        const indexBitSize = primitive.getIndexBitSize();
        if (this.__bundleIndexBuffer !== indicesBuffer || this.__bundleIndexFormat !== indexBitSize) {
          renderBundleEncoder.setIndexBuffer(
            indicesBuffer.buffer,
            indexBitSize,
            indicesBuffer.offset,
            indicesBuffer.size
          );
          this.__bundleIndexBuffer = indicesBuffer;
          this.__bundleIndexFormat = indexBitSize;
        }
        if (culledDraw != null) {
          renderBundleEncoder.drawIndexedIndirect(culledDraw.indirectBuffer, culledDraw.indirectOffset);
        } else {
          const indicesAccessor = primitive.indicesAccessor!;
          // The instance count has to match the variation data, not the entities that share the
          // mesh: an entity that joined it after the last Load stage is not in the data yet.
          renderBundleEncoder.drawIndexed(indicesAccessor.elementCount, mesh._variationInstanceCount);
        }
      } else if (culledDraw != null) {
        renderBundleEncoder.drawIndirect(culledDraw.indirectBuffer, culledDraw.indirectOffset);
      } else {
        const vertexCount = primitive.attributeAccessors[0].elementCount;
        renderBundleEncoder.draw(vertexCount, mesh._variationInstanceCount);
      }
    }
  }

  /**
   * Registers the draw of a primitive for GPU culling when it applies, so that it is recorded as an indirect draw.
   * The condition must match the one of the CPU culling (MeshRendererComponent.__cullingWithViewFrustum), which
   * keeps the primitives of such meshes in the render list regardless of their visibility.
   *
   * @returns The indirect draw, or undefined to draw every instance directly (GPU culling disabled, not applicable,
   *   or its tables are full for this frame)
   */
  private __registerGpuCulledDraw(
    engine: Engine,
    primitive: Primitive,
    mesh: Mesh,
    renderPass: RenderPass,
    cameraId: number
  ): GpuCulledDraw | undefined {
    const gpuCulling = this.__gpuCulling;
    if (
      gpuCulling == null ||
      !gpuCulling.isRecording ||
      !mesh._isGpuCullable ||
      !MeshRendererComponent._isGpuCullingActive(engine, renderPass)
    ) {
      return undefined;
    }
    const elementCount = primitive.hasIndices()
      ? primitive.indicesAccessor!.elementCount
      : primitive.attributeAccessors[0].elementCount;
    return gpuCulling.registerDraw(engine, mesh, primitive, cameraId, elementCount);
  }

  /**
   * Notifies the GPU culling that the GPU instance data (transforms, visibility, cameras) was uploaded, so the
   * culling runs again in this frame.
   * @internal
   */
  _markGpuCullingInputsDirty() {
    this.__gpuCulling?.markInputsDirty();
  }

  /**
   * The GPU culling of the instances, if it was created (for tests and statistics).
   * @internal
   */
  _getGpuCulling(): WebGpuGpuCulling | undefined {
    return this.__gpuCulling;
  }

  /**
   * Releases the GPU culling resources. The render bundles recording culled draws are dropped with them.
   * @internal
   */
  _destroyGpuCulling() {
    if (this.__gpuCulling == null) {
      return;
    }
    this.__clearRenderBundleCache();
    this.__gpuCulling.destroy();
    this.__gpuCulling = undefined;
  }

  /**
   * Creates a render bundle encoder for efficient rendering.
   * Render bundles allow pre-recording of rendering commands for better performance.
   *
   * @param renderPass - The render pass that will use this render bundle encoder
   */
  private __getRenderBundleDescriptor(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderBundleEncoderDescriptor {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    let colorFormats: GPUTextureFormat[] = [];
    let depthStencilFormat: GPUTextureFormat | undefined;
    let sampleCount = 1;
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        if (colorAttachment == null) {
          continue;
        }
        const textureResourceUid = (colorAttachment as { _textureResourceUid?: WebGLResourceHandle })
          ._textureResourceUid;
        if (textureResourceUid == null || textureResourceUid < 0) {
          continue;
        }
        const texture = this.__webGpuResources.get(textureResourceUid) as GPUTexture | undefined;
        if (texture != null) {
          colorFormats.push(texture.format);
        }
      }

      if (resolveFramebuffer != null && framebuffer.colorAttachments.length > 0) {
        const msaaAttachment = framebuffer.colorAttachments[0] as RenderBuffer | undefined;
        const sampledCount = msaaAttachment?.sampleCount;
        if (typeof sampledCount === 'number' && sampledCount > 0) {
          sampleCount = sampledCount;
        }
      }

      if (framebuffer.depthAttachment != null) {
        const depthTextureUid = (framebuffer.depthAttachment as { _textureResourceUid?: WebGLResourceHandle })
          ._textureResourceUid;
        if (depthTextureUid != null && depthTextureUid >= 0) {
          const depthTexture = this.__webGpuResources.get(depthTextureUid) as GPUTexture | undefined;
          depthStencilFormat = depthTexture?.format;
        } else {
          depthStencilFormat = undefined;
        }
      } else {
        depthStencilFormat = undefined;
      }
    } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
      const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU!,
        view
      );
      colorFormats = [subImage.colorTexture.format];
      depthStencilFormat = subImage.depthStencilTexture.format;
    } else {
      colorFormats = [navigator.gpu.getPreferredCanvasFormat()];
      depthStencilFormat = this.__systemDepthTexture != null ? this.__systemDepthTexture.format : DEFAULT_DEPTH_FORMAT;
    }

    if (colorFormats.length === 0) {
      colorFormats = [navigator.gpu.getPreferredCanvasFormat()];
    }

    const descriptor = {
      colorFormats,
      depthStencilFormat,
      sampleCount,
    };

    return descriptor;
  }

  getEffekseerRenderPassOptions(
    engine: Engine,
    renderPass?: RenderPass,
    displayIdx = 0
  ): { colorFormat?: GPUTextureFormat; depthFormat?: GPUTextureFormat } {
    if (renderPass == null) {
      const options = {
        colorFormat: navigator.gpu.getPreferredCanvasFormat(),
        depthFormat: undefined,
      };
      return options;
    }

    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    let colorFormat: GPUTextureFormat | undefined;
    if (resolveFramebuffer != null && resolveFramebuffer.colorAttachments.length > 0) {
      const textureResourceUid = (
        resolveFramebuffer.colorAttachments[0] as { _textureResourceUid?: WebGLResourceHandle }
      )._textureResourceUid;
      const texture =
        textureResourceUid != null
          ? (this.__webGpuResources.get(textureResourceUid) as GPUTexture | undefined)
          : undefined;
      colorFormat = texture?.format;
    } else if (framebuffer != null && framebuffer.colorAttachments.length > 0) {
      const textureResourceUid = (framebuffer.colorAttachments[0] as { _textureResourceUid?: WebGLResourceHandle })
        ._textureResourceUid;
      const texture =
        textureResourceUid != null
          ? (this.__webGpuResources.get(textureResourceUid) as GPUTexture | undefined)
          : undefined;
      colorFormat = texture?.format;
    } else if (engine._webXRSystemIfEnabled?.isWebXRMode && renderPass.isOutputForVr) {
      const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU!,
        view
      );
      colorFormat = subImage.colorTexture.format;
    } else {
      colorFormat = navigator.gpu.getPreferredCanvasFormat();
    }
    const options = {
      colorFormat,
      depthFormat: undefined,
    };
    return options;
  }

  getOrCreateRenderPassEncoderForEffekseerExternalRendering(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderPassEncoder | undefined {
    // Executes a pending bundle of the same render pass into the open pass, as before.
    this.__flushRenderPassWork();
    if (this.__renderBundleEncoder != null) {
      this.__clearRenderBundleEncoder();
    }

    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webxrSystem = engine._webXRSystemIfEnabled;
    const colorAttachments: GPURenderPassColorAttachment[] = [];
    if (resolveFramebuffer != null) {
      for (const colorAttachment of resolveFramebuffer.colorAttachments) {
        const textureView = this.__webGpuResources.get(
          colorAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        colorAttachments.push({
          view: textureView,
          loadOp: 'load',
          storeOp: 'store',
        });
      }
    } else if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        const textureView = this.__webGpuResources.get(
          colorAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        colorAttachments.push({
          view: textureView,
          loadOp: 'load',
          storeOp: 'store',
        });
      }
    } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
      const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU!,
        view
      );
      colorAttachments.push({
        view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
        loadOp: 'load',
        storeOp: 'store',
      });
    } else {
      colorAttachments.push({
        view: this.__getContextCurrentTextureView(),
        loadOp: 'load',
        storeOp: 'store',
      });
    }

    if (colorAttachments.length === 0) {
      return undefined;
    }

    const renderPassDescriptor: GPURenderPassDescriptor = {
      colorAttachments,
      label: `${renderPass.uniqueName}_EffekseerExternal`,
    };
    this.__addTimestampWrites(renderPassDescriptor);
    this.__renderPassEncoder = this.__commandEncoder!.beginRenderPass(renderPassDescriptor);
    return this.__renderPassEncoder;
  }

  createRenderBundleEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const renderBundleDescriptor = this.__getRenderBundleDescriptor(engine, renderPass, displayIdx);
    const descriptorKey = JSON.stringify({
      colorFormats: renderBundleDescriptor.colorFormats,
      depthStencilFormat: renderBundleDescriptor.depthStencilFormat ?? null,
      sampleCount: renderBundleDescriptor.sampleCount,
    });

    this.__renderBundleEncoderOwner = renderPass;
    this.__renderBundleEncoderDisplayIdx = displayIdx;
    if (this.__renderBundleEncoder != null && this.__renderBundleEncoderKey === descriptorKey) {
      return;
    }

    this.__renderBundleEncoder = gpuDevice.createRenderBundleEncoder(renderBundleDescriptor);
    this.__renderBundleEncoderKey = descriptorKey;
    this.__resetBundleEncoderState();
    // The GPU culling allocations made by the draws of this encoder belong to the bundle it produces.
    if (engine.config.isGpuCullingEnabled) {
      this.__gpuCulling ??= new WebGpuGpuCulling(gpuDevice);
    }
    this.__gpuCulling?.beginRecording();
  }

  /**
   * Forgets the state recorded into the render bundle encoder. A new encoder starts without any
   * pipeline, bind group or buffer set.
   */
  private __resetBundleEncoderState() {
    this.__bundlePipeline = undefined;
    this.__bundleBindGroups.length = 0;
    this.__bundleVertexBuffers.length = 0;
    this.__bundleIndexBuffer = undefined;
    this.__bundleIndexFormat = undefined;
  }

  /**
   * Creates a render pass encoder for immediate rendering commands.
   * This encoder is used for recording rendering commands that will be executed immediately.
   *
   * @param engine - The engine instance
   * @param renderPass - The render pass configuration including targets and clear values
   * @param displayIdx - The display index for stereo rendering (0 for left eye, 1 for right eye)
   */
  private createRenderPassEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    if (
      this.__renderPassEncoder != null &&
      this.__renderPassEncoderOwner === renderPass &&
      this.__renderPassEncoderDisplayIdx === displayIdx &&
      !this.__pendingClear.active
    ) {
      return;
    }
    const targetViews = this.__candidateRenderPassTargetViews;
    const targetKind = this.__collectRenderPassTargetViews(engine, renderPass, targetViews);

    let mergePendingClear = false;
    const pendingClear = this.__pendingClear;
    if (pendingClear.active) {
      if (
        targetKind !== RENDER_PASS_TARGET_KIND_NONE &&
        targetKind === pendingClear.targetKind &&
        WebGpuResourceRepository.__isSameTargetViews(targetViews, pendingClear.targetViews)
      ) {
        // Nothing has been encoded between the pending clear and this render pass, so the clear
        // can be folded into the load ops of the render pass that is begun below.
        mergePendingClear = true;
      } else {
        this.__encodePendingClear();
      }
    }

    if (this.__renderPassEncoder != null) {
      if (
        !mergePendingClear &&
        targetKind !== RENDER_PASS_TARGET_KIND_NONE &&
        targetKind === this.__renderPassEncoderTargetKind &&
        !renderPass.toClearColorBuffer &&
        !renderPass.toClearDepthBuffer &&
        WebGpuResourceRepository.__isSameTargetViews(targetViews, this.__renderPassEncoderTargetViews)
      ) {
        // Same attachments and nothing to clear: keep drawing into the open render pass.
        this.__renderPassEncoderOwner = renderPass;
        this.__renderPassEncoderDisplayIdx = displayIdx;
        return;
      }
      this.__endRenderPassEncoder();
    }

    this.__beginRenderPassEncoder(engine, renderPass, displayIdx, mergePendingClear);
    if (mergePendingClear) {
      this.__resetPendingClear();
    }

    if (this.__renderPassEncoder != null) {
      this.__renderPassEncoderOwner = renderPass;
      this.__renderPassEncoderDisplayIdx = displayIdx;
      this.__renderPassEncoderTargetKind = targetKind;
      // Swap the scratch arrays instead of copying the views.
      this.__candidateRenderPassTargetViews = this.__renderPassEncoderTargetViews;
      this.__renderPassEncoderTargetViews = targetViews;
    }
  }

  /**
   * Collects the attachment views `__beginRenderPassEncoder` would use for the render pass.
   * Must be kept in sync with the attachment selection in `__beginRenderPassEncoder`.
   *
   * @returns The kind of the target, or `RENDER_PASS_TARGET_KIND_NONE` if the render pass must not be merged.
   */
  private __collectRenderPassTargetViews(
    engine: Engine,
    renderPass: RenderPass,
    out: (GPUTextureView | undefined)[]
  ): number {
    out.length = 0;
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webGpuResources = this.__webGpuResources;

    if (resolveFramebuffer != null && framebuffer != null) {
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i] as RenderBuffer;
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i] as RenderBuffer;
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView);
        out.push(webGpuResources.get(resolveColorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView);
      }
      let depthTextureView = this.__systemDepthTextureView;
      const depthAttachment = framebuffer.depthAttachment;
      if (depthAttachment != null && webGpuResources.get(depthAttachment._textureResourceUid) != null) {
        depthTextureView = webGpuResources.get(depthAttachment._textureViewResourceUid) as GPUTextureView;
      }
      out.push(depthTextureView);
      return RENDER_PASS_TARGET_KIND_MSAA_RESOLVE;
    }

    if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView);
      }
      let depthTextureView: GPUTextureView | undefined;
      const depthAttachment = framebuffer.depthAttachment;
      if (depthAttachment != null && webGpuResources.get(depthAttachment._textureResourceUid) != null) {
        depthTextureView = webGpuResources.get(depthAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView;
      }
      out.push(depthTextureView);
      return RENDER_PASS_TARGET_KIND_FRAMEBUFFER;
    }

    if (engine._webXRSystemIfEnabled?.isWebXRMode && renderPass.isOutputForVr) {
      // WebXR sub-image views are created per render pass, so they are never merged.
      return RENDER_PASS_TARGET_KIND_NONE;
    }

    out.push(this.__getContextCurrentTextureView());
    out.push(this.__systemDepthTextureView);
    return RENDER_PASS_TARGET_KIND_CANVAS;
  }

  /**
   * Returns the attachment for the current canvas texture of this frame.
   *
   * When the browser accepts a GPUTexture where a GPUTextureView is expected (the texture's default
   * view is used), the texture itself is returned. This saves a `createView()` call per frame.
   */
  private __getContextCurrentTextureView(): GPUTextureView {
    let view = this.__contextCurrentTextureView;
    if (view == null) {
      const texture = this.__webGpuDeviceWrapper!.context.getCurrentTexture();
      view = WebGpuResourceRepository.__isTextureAsAttachmentViewSupported(this.__webGpuDeviceWrapper!.gpuDevice)
        ? (texture as unknown as GPUTextureView)
        : texture.createView();
      this.__contextCurrentTextureView = view;
    }
    return view;
  }

  private static __textureAsAttachmentViewSupport: boolean | undefined;

  /**
   * Detects once whether a GPUTexture can be passed as a render pass attachment view.
   * Browsers that do not support it throw a TypeError while converting the descriptor.
   */
  private static __isTextureAsAttachmentViewSupported(gpuDevice: GPUDevice): boolean {
    let supported = WebGpuResourceRepository.__textureAsAttachmentViewSupport;
    if (supported !== undefined) {
      return supported;
    }
    let texture: GPUTexture | undefined;
    try {
      texture = gpuDevice.createTexture({
        size: [1, 1],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
      // The encoder is never finished or submitted, so this has no side effect on the GPU.
      const pass = gpuDevice.createCommandEncoder().beginRenderPass({
        colorAttachments: [{ view: texture as unknown as GPUTextureView, loadOp: 'clear', storeOp: 'store' }],
      });
      pass.end();
      supported = true;
    } catch {
      supported = false;
    } finally {
      texture?.destroy();
    }
    WebGpuResourceRepository.__textureAsAttachmentViewSupport = supported;
    return supported;
  }

  /**
   * Begins a render pass on the frame's command encoder. A deferred clear of the system depth
   * texture (see flush()) is applied here to the first render pass that attaches it.
   */
  private __beginRenderPass(renderPassDescriptor: GPURenderPassDescriptor): GPURenderPassEncoder {
    const deferredDepthClearValue = this.__deferredSystemDepthClearValue;
    if (deferredDepthClearValue !== undefined) {
      const depthStencilAttachment = renderPassDescriptor.depthStencilAttachment;
      if (depthStencilAttachment != null && depthStencilAttachment.view === this.__systemDepthTextureView) {
        if (depthStencilAttachment.depthLoadOp === 'load') {
          depthStencilAttachment.depthLoadOp = 'clear';
          depthStencilAttachment.depthClearValue = deferredDepthClearValue;
        }
        this.__deferredSystemDepthClearValue = undefined;
      }
    }
    this.__addTimestampWrites(renderPassDescriptor);
    return this.__commandEncoder!.beginRenderPass(renderPassDescriptor);
  }

  /** Lets the GPU timer measure the render pass while a frame is being measured. */
  private __addTimestampWrites(renderPassDescriptor: GPURenderPassDescriptor) {
    const gpuTimer = this.__gpuTimer;
    if (gpuTimer == null || renderPassDescriptor.timestampWrites != null) {
      return;
    }
    const timestampWrites = gpuTimer.getTimestampWrites(renderPassDescriptor.label ?? 'renderPass');
    if (timestampWrites != null) {
      renderPassDescriptor.timestampWrites = timestampWrites;
    }
  }

  /**
   * Returns the GPU timer, creating it on first use.
   * @internal Use Engine.gpuTimerEnabled and Engine.gpuTimeMilliseconds instead.
   */
  _getGpuTimer(): WebGpuGpuTimer {
    if (this.__gpuTimer == null) {
      this.__gpuTimer = new WebGpuGpuTimer(this.__webGpuDeviceWrapper!.gpuDevice);
    }
    return this.__gpuTimer;
  }

  /**
   * Encodes the pending clear (see clearFrameBuffer) as a render pass of its own.
   * Anything recorded in the open render pass happened before the clear, so it is ended first.
   */
  private __encodePendingClear() {
    const pendingClear = this.__pendingClear;
    if (!pendingClear.active) {
      return;
    }
    this.__endRenderPassEncoder();
    // The pending clear carries the (possibly merged) clear ops. The render pass is only used for
    // its attachments, its own clears are already part of the pending clear.
    this.__beginRenderPassEncoder(pendingClear.engine!, pendingClear.renderPass!, pendingClear.displayIdx, true, false);
    this.__resetPendingClear();
    this.__renderPassEncoder?.end();
    this.__renderPassEncoder = undefined;
  }

  private __resetPendingClear() {
    const pendingClear = this.__pendingClear;
    pendingClear.active = false;
    pendingClear.engine = undefined;
    pendingClear.renderPass = undefined;
    pendingClear.targetViews.length = 0;
    pendingClear.isColorClear = false;
    pendingClear.isDepthClear = false;
  }

  /**
   * Ends the open render pass (if any) and encodes a pending clear, so that commands can be recorded
   * directly on the command encoder (copies, mipmap generation, external rendering, submission).
   */
  private __flushRenderPassWork() {
    this.__encodePendingClear();
    this.__endRenderPassEncoder();
  }

  /**
   * Executes a render bundle in the open render pass. Bundles are batched and executed with a
   * single executeBundles() call when the pass is ended or handed out for direct drawing.
   */
  private __executeRenderBundle(renderBundle: GPURenderBundle) {
    this.__pendingRenderBundles.push(renderBundle);
  }

  private __executePendingRenderBundles() {
    const pendingRenderBundles = this.__pendingRenderBundles;
    if (pendingRenderBundles.length === 0 || this.__renderPassEncoder == null) {
      return;
    }
    this.__renderPassEncoder.executeBundles(pendingRenderBundles);
    pendingRenderBundles.length = 0;
  }

  private static __isSameTargetViews(a: (GPUTextureView | undefined)[], b: (GPUTextureView | undefined)[]) {
    if (a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        return false;
      }
    }
    return true;
  }

  /**
   * Ends the open render pass encoder, if any.
   *
   * A pending render bundle encoder is executed into the pass only when it was recorded for the
   * same render pass. Otherwise it belongs to a render pass that is still being recorded (the open
   * encoder is just being kept for merging) and must stay pending.
   */
  private __endRenderPassEncoder() {
    const renderPassEncoder = this.__renderPassEncoder;
    if (renderPassEncoder == null) {
      return;
    }
    this.__executePendingRenderBundles();
    if (
      this.__renderBundleEncoder != null &&
      this.__renderBundleEncoderOwner === this.__renderPassEncoderOwner &&
      this.__renderBundleEncoderDisplayIdx === this.__renderPassEncoderDisplayIdx
    ) {
      renderPassEncoder.executeBundles([this.__renderBundleEncoder.finish()]);
      this.__clearRenderBundleEncoder();
    }
    renderPassEncoder.end();
    this.__renderPassEncoder = undefined;
    this.__renderPassEncoderOwner = undefined;
    this.__renderPassEncoderDisplayIdx = -1;
    this.__renderPassEncoderTargetKind = RENDER_PASS_TARGET_KIND_NONE;
  }

  private __clearRenderBundleEncoder() {
    // The bundle of the encoder is either dropped or executed once without being cached: in both cases the GPU
    // culling allocations of its draws are released after the frame.
    this.__gpuCulling?.abortRecording();
    this.__renderBundleEncoder = undefined;
    this.__resetBundleEncoderState();
    this.__renderBundleEncoderKey = undefined;
    this.__renderBundleEncoderOwner = undefined;
    this.__renderBundleEncoderDisplayIdx = -1;
  }

  /**
   * Begins a new render pass encoder for the render pass. The caller must have ended any open encoder.
   */
  private __beginRenderPassEncoder(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number,
    mergePendingClear: boolean,
    useOwnClears = true
  ) {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();

    // A pending clear for the same attachments (see clearFrameBuffer) is folded into the load ops.
    // The render pass' own clears win because they would have been executed after the pending one.
    const pendingClear = mergePendingClear ? this.__pendingClear : undefined;
    let clearValue: GPUColorDict | undefined;
    if (useOwnClears && renderPass.toClearColorBuffer) {
      clearValue = {
        r: renderPass.clearColor.x,
        g: renderPass.clearColor.y,
        b: renderPass.clearColor.z,
        a: renderPass.clearColor.w,
      };
    } else if (pendingClear?.isColorClear) {
      const c = pendingClear.clearColor;
      clearValue = { r: c.r, g: c.g, b: c.b, a: c.a };
    }
    let depthClearValue: number | undefined;
    if (useOwnClears && renderPass.toClearDepthBuffer) {
      depthClearValue = renderPass.clearDepth;
    } else if (pendingClear?.isDepthClear) {
      depthClearValue = pendingClear.clearDepth;
    }
    const colorLoadOp: GPULoadOp = clearValue != null ? 'clear' : 'load';
    const depthLoadOp: GPULoadOp = depthClearValue != null ? 'clear' : 'load';

    const webxrSystem = engine._webXRSystemIfEnabled;

    if (resolveFramebuffer != null && framebuffer != null) {
      let depthTextureView = this.__systemDepthTextureView!;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.__webGpuResources.get(framebuffer.depthAttachment._textureResourceUid) as GPUTexture;
        if (depthTexture != null) {
          depthTextureView = this.__webGpuResources.get(
            framebuffer.depthAttachment._textureViewResourceUid
          ) as GPUTextureView;
        }
      }
      const renderPassDescriptor: GPURenderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment: {
          view: depthTextureView,
          depthClearValue: depthClearValue,
          depthLoadOp: depthLoadOp,
          depthStoreOp: 'store',
        },
        label: renderPass.uniqueName,
      };
      const colorAttachments: GPURenderPassColorAttachment[] = [];
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i] as RenderBuffer;
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i] as RenderBuffer;
        const textureView = this.__webGpuResources.get(
          colorAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        let resolveTextureView = this.__webGpuResources.get(
          resolveColorAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        colorAttachments.push({
          view: textureView,
          resolveTarget: resolveTextureView,
          clearValue: clearValue,
          loadOp: colorLoadOp,
          storeOp: 'store',
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments as GPURenderPassColorAttachment[];
      this.__renderPassEncoder = this.__beginRenderPass(renderPassDescriptor);
    } else if (framebuffer != null) {
      let depthTextureView: GPUTextureView | undefined;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.__webGpuResources.get(framebuffer.depthAttachment._textureResourceUid) as GPUTexture;
        if (depthTexture != null) {
          depthTextureView = this.__webGpuResources.get(
            framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
          ) as GPUTextureView;
        }
      }
      let depthStencilAttachment: GPURenderPassDepthStencilAttachment | undefined;
      if (depthTextureView != null) {
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue: depthClearValue,
          depthLoadOp: depthLoadOp,
          depthStoreOp: 'store',
        };
      }
      const renderPassDescriptor: GPURenderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment: depthStencilAttachment,
        label: renderPass.uniqueName,
      };
      const colorAttachments: GPURenderPassColorAttachment[] = [];
      for (let colorAttachment of framebuffer.colorAttachments) {
        const textureView = this.__webGpuResources.get(
          colorAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        colorAttachments.push({
          view: textureView,
          clearValue: clearValue,
          loadOp: colorLoadOp,
          storeOp: 'store',
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments as GPURenderPassColorAttachment[];
      this.__renderPassEncoder = this.__beginRenderPass(renderPassDescriptor);
    } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
      const colorAttachments: GPURenderPassColorAttachment[] = [];
      const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU!,
        view
      );
      colorAttachments.push({
        view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
        clearValue: clearValue,
        loadOp: colorLoadOp,
        storeOp: 'store',
      });
      const depthStencilAttachment: GPURenderPassDepthStencilAttachment = {
        view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
        depthClearValue: depthClearValue,
        depthLoadOp: depthLoadOp,
        depthStoreOp: 'store',
      };
      const renderPassDescriptor: GPURenderPassDescriptor = {
        colorAttachments: colorAttachments as GPURenderPassColorAttachment[],
        depthStencilAttachment: depthStencilAttachment,
      };
      this.__renderPassEncoder = this.__beginRenderPass(renderPassDescriptor);
    } else {
      const renderPassDescriptor: GPURenderPassDescriptor = {
        colorAttachments: [
          {
            view: this.__getContextCurrentTextureView(),
            clearValue: clearValue,
            loadOp: colorLoadOp,
            storeOp: 'store',
          },
        ],
        depthStencilAttachment: {
          view: this.__systemDepthTextureView!,
          depthClearValue: depthClearValue,
          depthLoadOp: depthLoadOp,
          depthStoreOp: 'store',
        },
        label: renderPass.uniqueName,
      };
      this.__renderPassEncoder = this.__beginRenderPass(renderPassDescriptor);
    }
  }

  /**
   * Drops every cached render bundle. The GPU culling allocations of the dropped bundles are released after the
   * frame (a dropped bundle may already have been executed in it).
   */
  private __clearRenderBundleCache() {
    this.__renderBundles.clear();
    this.__gpuCulling?.retireAllBundles();
  }

  /**
   * Caches a recorded render bundle, or drops the cache when caching is disabled.
   */
  private __cacheRenderBundle(engine: Engine, renderBundleKey: string, renderBundle: GPURenderBundle) {
    if (engine.config.cacheWebGpuRenderBundles) {
      this.__gpuCulling?.finishRecording(renderBundleKey);
      this.__renderBundles.set(renderBundleKey, renderBundle);
    } else {
      this.__gpuCulling?.finishRecording(undefined);
      this.__clearRenderBundleCache();
    }
  }

  private __toClearRenderBundles(engine: Engine) {
    // The draws are recorded differently with and without GPU culling (see draw()), and the CPU culling result
    // that selects the recorded primitives depends on both flags (MeshRendererComponent._isGpuCullingActive).
    if (
      this.__isGpuCullingResetPending ||
      engine.config.isGpuCullingEnabled !== this.__lastIsGpuCullingEnabled ||
      engine.config.isComputeSkinningEnabled !== this.__lastIsComputeSkinningEnabled ||
      MeshRendererComponent._isFrustumCullingEnabled !== this.__lastIsFrustumCullingEnabled
    ) {
      this.__clearRenderBundleCache();
      engine.engineState.webgpuRenderBundleMode = false;
      this.__isGpuCullingResetPending = false;
      this.__lastIsGpuCullingEnabled = engine.config.isGpuCullingEnabled;
      this.__lastIsComputeSkinningEnabled = engine.config.isComputeSkinningEnabled;
      this.__lastIsFrustumCullingEnabled = MeshRendererComponent._isFrustumCullingEnabled;
    }
    // Recorded bundles bind group 0, which must be rebuilt when one of its buffers was replaced.
    const storageBindGroupBuffers = this.__storageBindGroupBuffers;
    if (
      this.__bindGroupStorageBuffer != null &&
      (storageBindGroupBuffers[0] !== this.__storageBuffer ||
        storageBindGroupBuffers[1] !== this.__storageBlendShapeBuffer ||
        storageBindGroupBuffers[2] !== this.__uniformMorphOffsetsBuffer ||
        storageBindGroupBuffers[3] !== this.__uniformMorphWeightsBuffer ||
        storageBindGroupBuffers[4] !== this.__getDeformedVerticesBuffer())
    ) {
      this.__clearRenderBundleCache();
      engine.engineState.webgpuRenderBundleMode = false;
    }
    if (
      engine.materialRepository.bindingStateVersion !== this.__lastBindingStateVersion ||
      CameraComponent.getCurrent(engine) !== this.__lastCurrentCameraComponentSid ||
      EntityRepository.updateCount !== this.__lastEntityRepositoryUpdateCount ||
      Primitive.variantUpdateCount !== this.__lastPrimitivesMaterialVariantUpdateCount ||
      MeshRendererComponent.updateCount !== this.__lastMeshRendererComponentsUpdateCount
    ) {
      this.__clearRenderBundleCache();
      engine.engineState.webgpuRenderBundleMode = false;
      this.__lastCurrentCameraComponentSid = CameraComponent.getCurrent(engine);
      this.__lastBindingStateVersion = engine.materialRepository.bindingStateVersion;
      this.__lastEntityRepositoryUpdateCount = EntityRepository.updateCount;
      this.__lastPrimitivesMaterialVariantUpdateCount = Primitive.variantUpdateCount;
      this.__lastMeshRendererComponentsUpdateCount = MeshRendererComponent.updateCount;
    }
  }

  renderWithRenderBundle(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    this.__toClearRenderBundles(engine);
    if (renderPass._isChangedSortRenderResult || !engine.config.cacheWebGpuRenderBundles) {
      this.__clearRenderBundleCache();
    }

    const renderBundleKey = `${renderPass.renderPassUID}-${displayIdx}`;
    let renderBundle = this.__renderBundles.get(renderBundleKey);
    if (renderBundle != null) {
      this.createRenderPassEncoder(engine, renderPass, displayIdx);

      if (this.__renderPassEncoder != null) {
        this.__executeRenderBundle(renderBundle);
        // The pass is intentionally left open so that following render passes targeting the same
        // attachments can be merged into it. It is ended on demand or in flush().
        return true;
      }
    }

    return false;
  }

  renderWithRenderBundleAndKeepRenderPass(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderPassEncoder | undefined {
    this.__toClearRenderBundles(engine);
    if (renderPass._isChangedSortRenderResult || !engine.config.cacheWebGpuRenderBundles) {
      this.__clearRenderBundleCache();
    }

    const renderBundleKey = `${renderPass.renderPassUID}-${displayIdx}`;
    const renderBundle = this.__renderBundles.get(renderBundleKey);
    if (renderBundle != null) {
      this.createRenderPassEncoder(engine, renderPass, displayIdx);

      if (this.__renderPassEncoder != null) {
        this.__executeRenderBundle(renderBundle);
        // The encoder is handed out for direct drawing, so the batched bundles must be executed now.
        this.__executePendingRenderBundles();
        this.__clearRenderBundleEncoder();
        return this.__renderPassEncoder;
      }
    }

    return undefined;
  }

  finishRenderBundleEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    this.createRenderPassEncoder(engine, renderPass, displayIdx);

    if (this.__renderPassEncoder != null && this.__renderBundleEncoder != null) {
      const renderBundle = this.__renderBundleEncoder.finish();
      this.__cacheRenderBundle(engine, `${renderPass.renderPassUID}-${displayIdx}`, renderBundle);
      this.__executeRenderBundle(renderBundle);
      // Left open for merging. See renderWithRenderBundle().
      this.__clearRenderBundleEncoder();
    } else {
      console.log('renderPassEncoder is null');
    }
  }

  finishRenderBundleEncoderAndKeepRenderPass(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderPassEncoder | undefined {
    this.createRenderPassEncoder(engine, renderPass, displayIdx);

    if (this.__renderPassEncoder != null && this.__renderBundleEncoder != null) {
      const renderBundle = this.__renderBundleEncoder.finish();
      this.__cacheRenderBundle(engine, `${renderPass.renderPassUID}-${displayIdx}`, renderBundle);
      this.__executeRenderBundle(renderBundle);
      this.__clearRenderBundleEncoder();
    }
    // The encoder is handed out for direct drawing, so the batched bundles must be executed now.
    this.__executePendingRenderBundles();

    return this.__renderPassEncoder;
  }

  getOrCreateRenderPassEncoderForExternalRendering(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderPassEncoder | undefined {
    this.createRenderPassEncoder(engine, renderPass, displayIdx);
    this.__executePendingRenderBundles();
    return this.__renderPassEncoder;
  }

  endRenderPassEncoderForExternalRendering() {
    if (this.__renderPassEncoder == null) {
      return;
    }
    this.__executePendingRenderBundles();
    if (this.__renderBundleEncoder != null) {
      this.__renderPassEncoder.executeBundles([this.__renderBundleEncoder.finish()]);
      this.__clearRenderBundleEncoder();
    }
    this.__endRenderPassEncoder();
  }

  private __getDepthOnlyFragmentModule(): GPUShaderModule {
    if (this.__depthOnlyFragmentModule == null) {
      this.__depthOnlyFragmentModule = this.__webGpuDeviceWrapper!.gpuDevice.createShaderModule({
        label: 'DepthPrepass',
        code: '@fragment\nfn main() {}\n',
      });
    }
    return this.__depthOnlyFragmentModule;
  }

  getOrCreateRenderPipeline(
    renderPipelineId: string,
    pipelineLayoutKey: string,
    pipelineLayout: GPUPipelineLayout,
    primitive: Primitive,
    material: Material,
    renderPass: RenderPass,
    zWrite: boolean,
    options: { depthOnly?: boolean; allowEqualDepth?: boolean } = {}
  ): [GPURenderPipeline, boolean] {
    const depthOnly = options.depthOnly ?? false;
    const allowEqualDepth = options.allowEqualDepth ?? false;
    // The pipeline layout is part of the key: pipelines are independent of bind group objects and only
    // depend on their layouts, which are shared by every bind group with the same layout.
    const pipelineKey = `${renderPipelineId}|${pipelineLayoutKey}|${depthOnly ? 'depthOnly' : 'color'}|${
      allowEqualDepth ? 'equal' : 'less'
    }`;
    const cachedPipeline = this.__webGpuRenderPipelineMap.get(pipelineKey);
    if (cachedPipeline != null && this.__materialStateVersionMap.get(pipelineKey) === material.pipelineStateVersion) {
      return [cachedPipeline, false];
    }

    // const width = this.__webGpuDeviceWrapper!.canvas.width;
    // const height = this.__webGpuDeviceWrapper!.canvas.height;
    // const backBufferTextureSize = GlobalDataRepository.getInstance().getValue(
    //   ShaderSemantics.BackBufferTextureSize,
    //   0
    // ) as Vector2;
    // backBufferTextureSize._v[0] = width;
    // backBufferTextureSize._v[1] = height;

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const presentationFormat = navigator.gpu.getPreferredCanvasFormat();

    const modules = this.__webGpuResources.get(material.getShaderProgramUid(primitive)) as {
      vsModule: GPUShaderModule;
      fsModule: GPUShaderModule;
    };

    if (modules != null) {
      new Error('Shader Modules is not found');
    }

    const gpuVertexBufferLayouts: GPUVertexBufferLayout[] = [];
    if (!renderPass.isBufferLessRenderingMode()) {
      gpuVertexBufferLayouts.push({
        stepMode: 'instance',
        attributes: [
          {
            shaderLocation: VertexAttribute.Instance.getAttributeSlot(),
            offset: 0,
            format: 'uint32x4',
          },
        ],
        arrayStride: 4 * 4,
      });
    }
    primitive.attributeAccessors.forEach((accessor: Accessor, i: number) => {
      const slotIdx = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);
      const attribute = {
        shaderLocation: slotIdx,
        offset: 0,
        format: WebGpuResourceRepository.__getVertexFormat(accessor),
      };
      gpuVertexBufferLayouts.push({
        stepMode: 'vertex',
        arrayStride: primitive.attributeAccessors[i].actualByteStride,
        attributes: [attribute],
      });
    });

    let blend: GPUBlendState | undefined;
    if (material.isBlend()) {
      if (material.alphaMode === AlphaMode.Blend) {
        blend = {
          color: {
            srcFactor: material.blendFuncSrcFactor.webgpu as GPUBlendFactor,
            dstFactor: material.blendFuncDstFactor.webgpu as GPUBlendFactor,
            operation: material.blendEquationMode.webgpu as GPUBlendOperation,
          },
          alpha: {
            srcFactor: material.blendFuncAlphaSrcFactor.webgpu as GPUBlendFactor,
            dstFactor: material.blendFuncAlphaDstFactor.webgpu as GPUBlendFactor,
            operation: material.blendEquationModeAlpha.webgpu as GPUBlendOperation,
          },
        };
      }
    }

    const mode = renderPass.isBufferLessRenderingMode()
      ? renderPass._primitiveModeForBufferLessRendering
      : primitive.primitiveMode;
    const topology = mode.getWebGPUTypeStr();
    let stripIndexFormat;
    if (primitive.hasIndices() && (topology === 'triangle-strip' || topology === 'line-strip')) {
      stripIndexFormat = primitive.getIndexBitSize();
    }
    const framebuffer = renderPass.getFramebuffer();
    let targets: GPUColorTargetState[] = [
      {
        // @location(0) in fragment shader
        format: presentationFormat,
        blend,
      },
    ];
    let depthStencilFormat: GPUTextureFormat | undefined = DEFAULT_DEPTH_FORMAT;
    if (framebuffer != null) {
      targets = [];
      for (let colorAttachment of framebuffer.colorAttachments) {
        const texture = this.__webGpuResources.get(colorAttachment._textureResourceUid) as GPUTexture;
        targets.push({
          format: texture.format,
          blend,
          writeMask: this.setColorWriteMask(material),
        });
      }
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.__webGpuResources.get(framebuffer.depthAttachment._textureResourceUid) as GPUTexture;
        depthStencilFormat = depthTexture.format;
      } else {
        depthStencilFormat = undefined;
      }
    }

    const pipeline = gpuDevice.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module: modules.vsModule,
        entryPoint: 'main',
        buffers: gpuVertexBufferLayouts,
      },
      fragment: {
        module: depthOnly ? this.__getDepthOnlyFragmentModule() : modules.fsModule,
        entryPoint: 'main',
        targets: depthOnly ? targets.map(target => ({ format: target.format, writeMask: 0 })) : targets,
      },
      primitive: {
        topology: topology as GPUPrimitiveTopology,
        stripIndexFormat: stripIndexFormat,
        frontFace: material.cullFrontFaceCCW ? 'ccw' : 'cw',
        cullMode: material.cullFace ? (material.cullFaceBack ? 'back' : 'front') : 'none',
      },
      depthStencil:
        depthStencilFormat == null
          ? undefined
          : {
              depthWriteEnabled: depthOnly ? true : zWrite,
              depthCompare: depthOnly || allowEqualDepth ? 'less-equal' : renderPass.isDepthTest ? 'less' : 'always',
              format: depthStencilFormat,
            },
      multisample: {
        count:
          renderPass.getResolveFramebuffer() != null
            ? (renderPass.getFramebuffer()!.colorAttachments[0] as RenderBuffer).sampleCount
            : 1,
      },
    });

    this.__webGpuRenderPipelineMap.set(pipelineKey, pipeline);
    this.__materialStateVersionMap.set(pipelineKey, material.pipelineStateVersion);

    return [pipeline, true];
  }

  /**
   * Submits all recorded commands to the GPU queue and resets the command encoder.
   * This method must be called to execute any recorded rendering commands.
   */
  flush() {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const pendingClear = this.__pendingClear;
    if (
      pendingClear.active &&
      !pendingClear.isColorClear &&
      pendingClear.targetKind === RENDER_PASS_TARGET_KIND_CANVAS &&
      pendingClear.targetViews[pendingClear.targetViews.length - 1] === this.__systemDepthTextureView
    ) {
      // A depth-only clear of the system depth texture with nothing drawn after it in this frame.
      // The texture is only a render attachment, so its contents can only be observed by later
      // render passes: the clear is deferred to the next render pass that attaches it
      // (see __beginRenderPass) instead of encoding a render pass just for clearing.
      this.__deferredSystemDepthClearValue = pendingClear.clearDepth;
      this.__resetPendingClear();
    }
    this.__flushRenderPassWork();
    const gpuTimer = this.__gpuTimer;
    const gpuCulling = this.__gpuCulling;
    // The culling is recorded after the render commands (their draws register what to cull while the bundles are
    // recorded), but it is submitted before them.
    const cullingCommands = gpuCulling?.encode(this.__storageBuffer, gpuTimer, {
      blendShapeData: this.__storageBlendShapeBuffer,
      morphOffsets: this.__uniformMorphOffsetsBuffer,
      morphWeights: this.__uniformMorphWeightsBuffer,
    });
    gpuTimer?.encodeResolve(this.__commandEncoder!);
    const commands = this.__commandEncoder!.finish();
    this.__gpuQueue!.submit(cullingCommands != null ? [cullingCommands, commands] : [commands]);
    gpuTimer?.afterSubmit();
    this.__commandEncoder = gpuDevice.createCommandEncoder();
    if (gpuCulling?.afterSubmit()) {
      // The culling buffers bound in the bundles were replaced: re-record every bundle on the next frame.
      this.__clearRenderBundleCache();
      this.__isGpuCullingResetPending = true;
    }

    if (this.__contextCurrentTextureView != null) {
      this.__contextCurrentTextureView = undefined;
    }
  }

  setColorWriteMask(material: Material): GPUColorWriteFlags {
    let flags = 0;
    if (material.colorWriteMask[0]) {
      flags |= 0x01;
    }
    if (material.colorWriteMask[1]) {
      flags |= 0x02;
    }
    if (material.colorWriteMask[2]) {
      flags |= 0x04;
    }
    if (material.colorWriteMask[3]) {
      flags |= 0x08;
    }
    return flags;
  }

  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  async createCubeTextureFromFiles(
    engine: Engine,
    baseUri: string,
    mipLevelCount: Count,
    isNamePosNeg: boolean,
    hdriFormat: HdriFormatEnum
  ) {
    if (hdriFormat === HdriFormat.RGB9_E5_PNG) {
      return this.__createCubeTextureRgb9E5FromFiles(engine, baseUri, mipLevelCount, isNamePosNeg);
    }
    const imageArgs: Array<{
      posX: DirectTextureData;
      negX: DirectTextureData;
      posY: DirectTextureData;
      negY: DirectTextureData;
      posZ: DirectTextureData;
      negZ: DirectTextureData;
    }> = [];
    let width = 0;
    let height = 0;
    for (let i = 0; i < mipLevelCount; i++) {
      const loadOneLevel = () => {
        return new Promise<HTMLImageElement[] | HTMLCanvasElement[]>((resolve, reject) => {
          let loadedCount = 0;
          const images: HTMLImageElement[] = [];
          let extension = '.jpg';
          if (hdriFormat === HdriFormat.HDR_LINEAR) {
            extension = '.hdr';
          } else if (hdriFormat === HdriFormat.RGBE_PNG) {
            extension = '.RGBE.PNG';
          }

          let posX = '_right_';
          let negX = '_left_';
          let posY = '_top_';
          let negY = '_bottom_';
          let posZ = '_front_';
          let negZ = '_back_';
          if (isNamePosNeg) {
            posX = '_posx_';
            negX = '_negx_';
            posY = '_posy_';
            negY = '_negy_';
            posZ = '_posz_';
            negZ = '_negz_';
          }

          const faces = [
            [baseUri + posX + i + extension, 'posX'],
            [baseUri + negX + i + extension, 'negX'],
            [baseUri + posY + i + extension, 'posY'],
            [baseUri + negY + i + extension, 'negY'],
            [baseUri + posZ + i + extension, 'posZ'],
            [baseUri + negZ + i + extension, 'negZ'],
          ];
          for (let j = 0; j < faces.length; j++) {
            const face = faces[j][1];
            let image: any;
            if (hdriFormat === HdriFormat.HDR_LINEAR || hdriFormat === HdriFormat.RGB9_E5_PNG) {
              image = new HDRImage();
            } else {
              image = new Image();
            }
            image.hdriFormat = hdriFormat;

            (image as any).side = face;
            (image as any).uri = faces[j][0];
            image.crossOrigin = 'Anonymous';
            image.onload = () => {
              loadedCount++;
              images.push(image);
              if (loadedCount === 6) {
                resolve(images);
              }
            };
            image.onerror = () => {
              reject((image as any).uri);
            };
            image.src = faces[j][0];
          }
        });
      };

      let images: HTMLImageElement[] | HTMLCanvasElement[];
      try {
        images = await loadOneLevel();
      } catch (_e) {
        // Try again once
        try {
          images = await loadOneLevel();
        } catch (uri) {
          // Give up
          Logger.default.error(`failed to load ${uri}`);
        }
      }
      const imageBitmaps: ImageBitmap[] | HTMLCanvasElement[] = [];
      for (const image of images!) {
        if ((image as any).hdriFormat === HdriFormat.HDR_LINEAR) {
          imageBitmaps.push(image as any);
        } else {
          await (image as any).decode();
          const imageBitmap = await createImageBitmap(image);
          imageBitmaps.push(imageBitmap as any);
          (imageBitmap as any).side = (image as any).side;
        }
      }
      const imageObj: {
        posX?: DirectTextureData;
        negX?: DirectTextureData;
        posY?: DirectTextureData;
        negY?: DirectTextureData;
        posZ?: DirectTextureData;
        negZ?: DirectTextureData;
      } = {};
      for (const imageBitmap of imageBitmaps) {
        switch ((imageBitmap as any).side) {
          case 'posX':
            imageObj.posX = imageBitmap;
            break;
          case 'posY':
            imageObj.posY = imageBitmap;
            break;
          case 'posZ':
            imageObj.posZ = imageBitmap;
            break;
          case 'negX':
            imageObj.negX = imageBitmap;
            break;
          case 'negY':
            imageObj.negY = imageBitmap;
            break;
          case 'negZ':
            imageObj.negZ = imageBitmap;
            break;
        }
        if (i === 0) {
          width = imageBitmap.width;
          height = imageBitmap.height;
        }
      }
      imageArgs.push(
        imageObj as {
          posX: DirectTextureData;
          negX: DirectTextureData;
          posY: DirectTextureData;
          negY: DirectTextureData;
          posZ: DirectTextureData;
          negZ: DirectTextureData;
        }
      );
    }
    const [resourceHandle, sampler] = this.createCubeTexture(engine, mipLevelCount, imageArgs, width, height);
    return [resourceHandle, sampler, width, height] as [number, Sampler, number, number];
  }

  /**
   * Loads RGB9_E5 PNG cubemap faces and uploads them as a native rgb9e5ufloat cube texture.
   * rgb9e5ufloat is 4 bytes per texel and filterable; the hardware converts the shared-exponent
   * values before filtering, so smooth prefiltered reflections do not band.
   */
  private async __createCubeTextureRgb9E5FromFiles(
    engine: Engine,
    baseUri: string,
    mipLevelCount: Count,
    isNamePosNeg: boolean
  ): Promise<[number, Sampler, number, number]> {
    const faceNames = isNamePosNeg
      ? ['posx', 'negx', 'posy', 'negy', 'posz', 'negz']
      : ['right', 'left', 'top', 'bottom', 'front', 'back'];
    const levels: Uint32Array[][] = [];
    let width = 0;
    let height = 0;
    for (let i = 0; i < mipLevelCount; i++) {
      const faces: Uint32Array[] = [];
      for (const face of faceNames) {
        const url = `${baseUri}_${face}_${i}.RGB9_E5.PNG`;
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`Failed to load ${url}: ${response.status}`);
        }
        const png = await decodePngToRgba8(new Uint8Array(await response.arrayBuffer()));
        if (i === 0) {
          width = png.width;
          height = png.height;
        }
        faces.push(convertHdrpngRgb9E5ToNative(png.data, png.width * png.height));
      }
      levels.push(faces);
    }

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const cubemapTexture = gpuDevice.createTexture({
      dimension: '2d',
      size: [width, height, 6],
      format: 'rgb9e5ufloat',
      mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    for (let i = 0; i < mipLevelCount; i++) {
      const mipWidth = Math.max(1, width >> i);
      const mipHeight = Math.max(1, height >> i);
      for (let face = 0; face < 6; face++) {
        gpuDevice.queue.writeTexture(
          { texture: cubemapTexture, mipLevel: i, origin: [0, 0, face] },
          levels[i][face],
          { bytesPerRow: mipWidth * 4, rowsPerImage: mipHeight },
          { width: mipWidth, height: mipHeight, depthOrArrayLayers: 1 }
        );
      }
    }

    const handle = this.__registerResource(cubemapTexture);
    const sampler = new Sampler(engine, {
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
      minFilter: mipLevelCount === 1 ? TextureParameter.Linear : TextureParameter.LinearMipmapLinear,
      magFilter: TextureParameter.Linear,
      anisotropy: false,
    });
    sampler.create();
    return [handle, sampler, width, height] as [number, Sampler, number, number];
  }

  /**
   * create a CubeTexture
   *
   * @param mipLevelCount
   * @param images
   * @param width
   * @param height
   * @returns resource handle
   */
  createCubeTexture(
    engine: Engine,
    mipLevelCount: Count,
    images: Array<{
      posX: DirectTextureData;
      negX: DirectTextureData;
      posY: DirectTextureData;
      negY: DirectTextureData;
      posZ: DirectTextureData;
      negZ: DirectTextureData;
    }>,
    width: Size,
    height: Size
  ): [number, Sampler] {
    const mipmaps: (ImageBitmap | HTMLCanvasElement)[][] = [];
    for (let i = 0; i < mipLevelCount; i++) {
      const imageBitmaps: (ImageBitmap | HTMLCanvasElement)[] = [];
      if (images[i].posX instanceof ImageBitmap || images[0].posX instanceof HTMLCanvasElement) {
        imageBitmaps.push(images[i].posX as any);
        imageBitmaps.push(images[i].negX as any);
        imageBitmaps.push(images[i].posY as any);
        imageBitmaps.push(images[i].negY as any);
        imageBitmaps.push(images[i].posZ as any);
        imageBitmaps.push(images[i].negZ as any);
      }
      mipmaps.push(imageBitmaps);
    }
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const isHdrLinear = (mipmaps[0][0] as any)?.hdriFormat === HdriFormat.HDR_LINEAR;
    // A 32-bit float texture is only filterable with the optional float32-filterable feature. The
    // texture bind group layouts use the default sampleType 'float', so on devices without the
    // feature (iOS Safari) binding an rgba32float texture is a validation error and every draw
    // using it is dropped. Half float filtering is core WebGPU, so use it as the fallback.
    const cubemapFormat: GPUTextureFormat = isHdrLinear
      ? gpuDevice.features.has('float32-filterable')
        ? 'rgba32float'
        : 'rgba16float'
      : 'rgba8unorm';
    const cubemapTexture = gpuDevice.createTexture({
      dimension: '2d',
      size: [width, height, 6],
      format: cubemapFormat,
      mipLevelCount: mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });

    for (let i = 0; i < mipLevelCount; i++) {
      for (let j = 0; j < mipmaps[i].length; j++) {
        const imageBitmap = mipmaps[i][j];
        if ((imageBitmap as any).hdriFormat === HdriFormat.HDR_LINEAR) {
          // HDR image is 3 channels, so we need to convert it to 4 channels
          const newFloat323Array = new Float32Array(imageBitmap.width * imageBitmap.height * 4);
          const dataFloat = (imageBitmap as any).dataFloat;
          const size = imageBitmap.width * imageBitmap.height;
          for (let k = 0; k < size; k++) {
            newFloat323Array[k * 4] = dataFloat[k * 3];
            newFloat323Array[k * 4 + 1] = dataFloat[k * 3 + 1];
            newFloat323Array[k * 4 + 2] = dataFloat[k * 3 + 2];
            newFloat323Array[k * 4 + 3] = 1.0;
          }

          const isFloat16 = cubemapFormat === 'rgba16float';
          const packed = packRgbaRowsForUpload(newFloat323Array, imageBitmap.width, imageBitmap.height, isFloat16);

          const buffer = gpuDevice.createBuffer({
            size: packed.data.byteLength,
            usage: GPUBufferUsage.COPY_SRC,
            mappedAtCreation: true,
          });

          if (isFloat16) {
            new Uint16Array(buffer.getMappedRange()).set(packed.data as Uint16Array);
          } else {
            new Float32Array(buffer.getMappedRange()).set(packed.data as Float32Array);
          }
          buffer.unmap();

          const commandEncoder = gpuDevice.createCommandEncoder();

          commandEncoder.copyBufferToTexture(
            {
              buffer: buffer,
              bytesPerRow: packed.bytesPerRow,
              rowsPerImage: imageBitmap.height,
            },
            { texture: cubemapTexture, origin: [0, 0, j], mipLevel: i },
            [imageBitmap.width, imageBitmap.height, 1]
          );

          const commandBuffer = commandEncoder.finish();
          gpuDevice.queue.submit([commandBuffer]);
        } else {
          gpuDevice.queue.copyExternalImageToTexture(
            { source: imageBitmap },
            { texture: cubemapTexture, origin: [0, 0, j], mipLevel: i },
            [imageBitmap.width, imageBitmap.height, 1]
          );
        }
      }
    }

    const handle = this.__registerResource(cubemapTexture);
    const wrapS = TextureParameter.Repeat;
    const wrapT = TextureParameter.Repeat;
    const minFilter = mipLevelCount === 1 ? TextureParameter.Linear : TextureParameter.LinearMipmapLinear;
    const magFilter = TextureParameter.Linear;

    const sampler = new Sampler(engine, { wrapS, wrapT, minFilter, magFilter, anisotropy: false });
    sampler.create();

    return [handle, sampler];
  }

  /**
   * create a TextureArray
   * @param width
   * @param height
   * @param arrayLength
   * @param mipLevelCount
   * @param internalFormat
   * @param format
   * @param type
   * @returns texture handle
   */
  createTextureArray(
    width: Size,
    height: Size,
    arrayLength: Size,
    mipLevelCount: Size,
    internalFormat: TextureFormatEnum,
    _format: PixelFormatEnum,
    _type: ComponentTypeEnum,
    imageData: TypedArray
  ): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, arrayLength],
      format: internalFormat.webgpu as GPUTextureFormat,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      dimension: '2d',
      mipLevelCount: mipLevelCount,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    if (!(imageData.buffer instanceof ArrayBuffer)) {
      throw new Error('SharedArrayBuffer is not supported in this code path.');
    }
    const pixelData =
      imageData instanceof Uint8ClampedArray
        ? (imageData as Uint8ClampedArray<ArrayBuffer>)
        : new Uint8ClampedArray(
            imageData.buffer as ArrayBuffer,
            imageData.byteOffset,
            imageData.byteLength / Uint8ClampedArray.BYTES_PER_ELEMENT
          );

    // Upload the bytes with writeTexture instead of copyExternalImageToTexture: not every browser's
    // WebGPU implementation accepts ImageData as a copy source (Firefox rejects it).
    const bytesPerRow = width * 4;
    let uploadData: Uint8ClampedArray = pixelData;
    let uploadBytesPerRow = bytesPerRow;
    if (height > 1 && bytesPerRow % 256 !== 0) {
      // writeTexture requires each row of a multi-row copy to be 256-byte aligned.
      uploadBytesPerRow = Math.ceil(bytesPerRow / 256) * 256;
      uploadData = new Uint8ClampedArray(uploadBytesPerRow * height);
      for (let y = 0; y < height; y++) {
        uploadData.set(pixelData.subarray(y * bytesPerRow, (y + 1) * bytesPerRow), y * uploadBytesPerRow);
      }
    }

    for (let i = 0; i < arrayLength; i++) {
      gpuDevice.queue.writeTexture(
        { texture: gpuTexture, origin: [0, 0, i] },
        uploadData,
        { bytesPerRow: uploadBytesPerRow, rowsPerImage: height },
        [width, height, 1]
      );
    }

    const textureHandle = this.__registerResource(gpuTexture);
    return textureHandle;
  }

  /**
   * Creates a storage buffer from a Float32Array and registers it as a WebGPU resource.
   * Storage buffers are used for storing large amounts of data accessible from shaders.
   *
   * @param gpuInstanceDataBuffers - The buffers containing the data to store
   * @returns Handle to the created storage buffer resource
   */
  createStorageBuffer(gpuInstanceDataBuffers: Buffer[]) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = gpuDevice.createBuffer({
      size: gpuInstanceDataBuffers.reduce((acc, buffer) => acc + buffer.byteLength, 0),
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    let offset = 0;
    for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
      const buffer = gpuInstanceDataBuffers[i];
      const inputArray = new Float32Array(buffer.getArrayBuffer());
      WebGpuResourceRepository.__assertArrayBufferView(inputArray);
      const copySize = i === gpuInstanceDataBuffers.length - 1 ? buffer.takenSizeInByte : buffer.byteLength;
      gpuDevice.queue.writeBuffer(storageBuffer, offset, inputArray, 0, copySize / 4);
      offset += copySize;
    }

    this.__storageBuffer = storageBuffer;

    const storageBufferHandle = this.__registerResource(storageBuffer);

    return storageBufferHandle;
  }

  /**
   * Updates an existing storage buffer with new data.
   * Only updates the specified number of components to optimize data transfer.
   *
   * @param storageBufferHandle - Handle to the storage buffer to update
   * @param gpuInstanceDataBuffers - New data to write to the buffer
   */
  updateStorageBuffer(
    storageBufferHandle: WebGPUResourceHandle,
    gpuInstanceDataBuffers: Buffer[],
    excludedByteRanges: readonly [number, number][] = []
  ) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = this.__webGpuResources.get(storageBufferHandle) as GPUBuffer;
    let offset = 0;
    for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
      const buffer = gpuInstanceDataBuffers[i];
      const inputArray = new Float32Array(buffer.getArrayBuffer());
      WebGpuResourceRepository.__assertArrayBufferView(inputArray);
      const copySize = i === gpuInstanceDataBuffers.length - 1 ? buffer.takenSizeInByte : buffer.byteLength;
      // The excluded ranges (e.g. the light cluster lists) are written separately, so they are skipped here.
      for (const [start, end] of subtractByteRanges(offset, offset + copySize, excludedByteRanges)) {
        gpuDevice.queue.writeBuffer(storageBuffer, start, inputArray, (start - offset) / 4, (end - start) / 4);
      }
      offset += buffer.byteLength;
    }
  }

  /**
   * Writes byte ranges of the GPU instance data to the storage buffer.
   *
   * @param storageBufferHandle - Handle to the storage buffer
   * @param gpuInstanceDataBuffers - The GPU instance data buffers (layers)
   * @param byteRanges - The ranges `[start, end)` in the concatenated layers. A range must not span layers.
   */
  updateStorageBufferRanges(
    storageBufferHandle: WebGPUResourceHandle,
    gpuInstanceDataBuffers: Buffer[],
    byteRanges: readonly [number, number][]
  ) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = this.__webGpuResources.get(storageBufferHandle) as GPUBuffer;
    for (const [start, end] of byteRanges) {
      let layerStart = 0;
      for (const buffer of gpuInstanceDataBuffers) {
        const layerEnd = layerStart + buffer.byteLength;
        if (start >= layerStart && end <= layerEnd) {
          const inputArray = new Float32Array(buffer.getArrayBuffer());
          gpuDevice.queue.writeBuffer(storageBuffer, start, inputArray, (start - layerStart) / 4, (end - start) / 4);
          break;
        }
        layerStart = layerEnd;
      }
    }
  }

  /**
   * The storage buffer of the GPU instance data (bound at group 0, binding 0 of the render pipelines).
   *
   * @internal
   */
  _getStorageBuffer(): GPUBuffer | undefined {
    return this.__storageBuffer;
  }

  destroyStorageBuffer(storageBufferHandle: WebGPUResourceHandle) {
    const storageBuffer = this.__webGpuResources.get(storageBufferHandle) as GPUBuffer;
    if (storageBuffer == null) {
      return;
    }
    storageBuffer.destroy();
    this.__webGpuResources.delete(storageBufferHandle);
  }

  /**
   * Updates a portion of a storage buffer with new data at a specific offset.
   * This allows for efficient partial updates of large storage buffers.
   *
   * @param storageBufferHandle - Handle to the storage buffer to update
   * @param inputArray - New data to write to the buffer
   * @param offsetOfStorageBufferInByte - Byte offset in the storage buffer where to start writing
   * @param offsetOfInputArrayInElement - Element offset in the input array where to start reading
   * @param updateComponentSize - Number of components to update
   */
  updateStorageBufferPartially(
    storageBufferHandle: WebGPUResourceHandle,
    inputArray: Float32Array,
    offsetOfStorageBufferInByte: Count,
    offsetOfInputArrayInElement: Count,
    updateComponentSize: Count
  ) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = this.__webGpuResources.get(storageBufferHandle) as GPUBuffer;
    WebGpuResourceRepository.__assertArrayBufferView(inputArray);
    gpuDevice.queue.writeBuffer(
      storageBuffer,
      offsetOfStorageBufferInByte,
      inputArray,
      offsetOfInputArrayInElement,
      updateComponentSize
    );
  }

  createStorageBlendShapeBuffer(inputArray: Float32Array) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = gpuDevice.createBuffer({
      size: inputArray.byteLength,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE,
    });
    WebGpuResourceRepository.__assertArrayBufferView(inputArray);
    gpuDevice.queue.writeBuffer(storageBuffer, 0, inputArray);

    this.__storageBlendShapeBuffer = storageBuffer;

    const storageBufferHandle = this.__registerResource(storageBuffer);

    return storageBufferHandle;
  }

  deleteStorageBlendShapeBuffer(storageBufferHandle: WebGPUResourceHandle) {
    const storageBuffer = this.__webGpuResources.get(storageBufferHandle) as GPUBuffer;
    if (storageBuffer == null) {
      return;
    }
    storageBuffer.destroy();
    this.__webGpuResources.delete(storageBufferHandle);
  }

  updateStorageBlendShapeBuffer(
    storageBufferHandle: WebGPUResourceHandle,
    inputArray: Float32Array,
    updateComponentSize: Count
  ) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const storageBuffer = this.__webGpuResources.get(storageBufferHandle) as GPUBuffer;
    WebGpuResourceRepository.__assertArrayBufferView(inputArray);
    gpuDevice.queue.writeBuffer(storageBuffer, 0, inputArray, 0, updateComponentSize);
  }

  createBindGroupLayoutForDrawParameters() {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    {
      const bindGroupLayoutDesc: GPUBindGroupLayoutDescriptor = {
        entries: [
          {
            binding: 0,
            buffer: {
              type: 'uniform',
            },
            visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          },
        ],
      };
      const bindGroupLayout = gpuDevice.createBindGroupLayout(bindGroupLayoutDesc);
      this.__bindGroupLayoutUniformDrawParameters = bindGroupLayout;
    }
  }

  /**
   * Selects the draw parameters (group 3) for the next draw().
   *
   * The parameters are stored in an immutable uniform buffer shared by every draw with the same values,
   * so consecutive draws of the same material and camera keep the same bind group.
   *
   * @param materialSid - The material SID
   * @param cameraSID - The camera component SID
   * @param currentPrimitiveIdx - The index of the primitive among the primitives with morph targets
   * @param morphTargetNumber - The number of morph targets of the primitive
   * @param deformedVertexOffset - The offset of the primitive in the deformed vertices of its mesh instance (see
   *   processGeometry), for a draw of the vertices deformed by the GPU culling's compute shader
   */
  setDrawParameters(
    materialSid: Index,
    cameraSID: Index,
    currentPrimitiveIdx: Index,
    morphTargetNumber: Count,
    deformedVertexOffset: Index = 0
  ) {
    const lastDrawParameters = this.__lastDrawParameters;
    lastDrawParameters[0] = materialSid;
    lastDrawParameters[1] = cameraSID;
    lastDrawParameters[2] = currentPrimitiveIdx;
    lastDrawParameters[3] = morphTargetNumber;
    const key = `${materialSid},${cameraSID},${currentPrimitiveIdx},${morphTargetNumber},${deformedVertexOffset}`;
    let bindGroup = this.__drawParametersBindGroupCache.get(key);
    if (bindGroup == null) {
      const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
      const entriesPerBuffer = WebGpuResourceRepository.__drawParametersEntriesPerBuffer;
      const stride = Math.max(
        gpuDevice.limits.minUniformBufferOffsetAlignment,
        WebGpuResourceRepository.__drawParametersByteSize
      );
      let uniformBuffer = this.__drawParametersBuffers[this.__drawParametersBuffers.length - 1];
      if (uniformBuffer == null || this.__drawParametersEntryCountInLastBuffer >= entriesPerBuffer) {
        uniformBuffer = gpuDevice.createBuffer({
          size: stride * entriesPerBuffer,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
        });
        this.__drawParametersBuffers.push(uniformBuffer);
        this.__drawParametersEntryCountInLastBuffer = 0;
      }
      const offset = stride * this.__drawParametersEntryCountInLastBuffer++;
      const values = WebGpuResourceRepository.__drawParametersValues;
      values[0] = materialSid;
      values[1] = cameraSID;
      values[2] = currentPrimitiveIdx;
      values[3] = morphTargetNumber;
      values[4] = deformedVertexOffset;
      gpuDevice.queue.writeBuffer(uniformBuffer, offset, values);

      bindGroup = gpuDevice.createBindGroup({
        layout: this.__bindGroupLayoutUniformDrawParameters!,
        entries: [
          {
            binding: 0,
            resource: {
              buffer: uniformBuffer,
              offset,
              size: WebGpuResourceRepository.__drawParametersByteSize,
            },
          },
        ],
      });
      this.__drawParametersBindGroupCache.set(key, bindGroup);
    }
    this.__currentDrawParametersBindGroup = bindGroup;
  }

  /**
   * Selects the draw parameters of the last setDrawParameters() call with another deformed vertex offset.
   */
  private __selectDeformedVertexOffset(deformedVertexOffset: Index) {
    const p = this.__lastDrawParameters;
    this.setDrawParameters(p[0], p[1], p[2], p[3], deformedVertexOffset);
  }

  createUniformMorphOffsetsBuffer(sizeInByte: Count) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const uniformBuffer = gpuDevice.createBuffer({
      size: sizeInByte,
      // STORAGE: also read by the vertex deformation compute shader (WebGpuVertexDeformer).
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM | GPUBufferUsage.STORAGE,
    });

    this.__uniformMorphOffsetsBuffer = uniformBuffer;

    const uniformBufferHandle = this.__registerResource(uniformBuffer);

    return uniformBufferHandle;
  }

  updateUniformMorphOffsetsBuffer(inputArray: Uint32Array, elementNum: Count) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    if (this.__uniformMorphOffsetsBuffer == null) {
      throw new Error('Not found uniform morph buffer.');
    }
    WebGpuResourceRepository.__assertArrayBufferView(inputArray);
    gpuDevice.queue.writeBuffer(this.__uniformMorphOffsetsBuffer, 0, inputArray, 0, elementNum);
  }

  createUniformMorphWeightsBuffer(sizeInByte: Count) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const uniformBuffer = gpuDevice.createBuffer({
      size: sizeInByte,
      // STORAGE: also read by the vertex deformation compute shader (WebGpuVertexDeformer).
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM | GPUBufferUsage.STORAGE,
    });

    this.__uniformMorphWeightsBuffer = uniformBuffer;

    const uniformBufferHandle = this.__registerResource(uniformBuffer);

    return uniformBufferHandle;
  }

  updateUniformMorphWeightsBuffer(inputArray: Float32Array, elementNum: Count) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    if (this.__uniformMorphWeightsBuffer == null) {
      throw new Error('Not found uniform morph buffer.');
    }
    WebGpuResourceRepository.__assertArrayBufferView(inputArray);
    gpuDevice.queue.writeBuffer(this.__uniformMorphWeightsBuffer, 0, inputArray, 0, elementNum);
  }

  deleteUniformBuffer(uniformBufferHandle: WebGPUResourceHandle) {
    const uniformBuffer = this.__webGpuResources.get(uniformBufferHandle) as GPUBuffer;
    if (uniformBuffer == null) {
      return;
    }
    uniformBuffer.destroy();
    this.__webGpuResources.delete(uniformBufferHandle);
  }

  /**
   * Returns a stable identifier of a GPU object for cache keys.
   */
  private __getGpuObjectId(obj: object): number {
    let id = this.__gpuObjectIds.get(obj);
    if (id === undefined) {
      id = ++this.__gpuObjectIdCount;
      this.__gpuObjectIds.set(obj, id);
    }
    return id;
  }

  /**
   * Returns the bind group layout for the given descriptor, shared by every bind group and pipeline
   * layout with the same descriptor.
   */
  private __getOrCreateBindGroupLayout(key: string, entries: GPUBindGroupLayoutEntry[]): GPUBindGroupLayout {
    let layout = this.__bindGroupLayoutCache.get(key);
    if (layout == null) {
      layout = this.__webGpuDeviceWrapper!.gpuDevice.createBindGroupLayout({ entries });
      this.__bindGroupLayoutCache.set(key, layout);
    }
    return layout;
  }

  /**
   * Returns the view of a dummy texture with the given dimension. The view is created once per texture.
   */
  private __getDummyTextureView(gpuTexture: GPUTexture, dimension: GPUTextureViewDimension): GPUTextureView {
    let views = this.__dummyTextureViews.get(gpuTexture);
    if (views == null) {
      views = new Map();
      this.__dummyTextureViews.set(gpuTexture, views);
    }
    let view = views.get(dimension);
    if (view == null) {
      view = dimension === '2d' ? gpuTexture.createView() : gpuTexture.createView({ dimension });
      views.set(dimension, view);
    }
    return view;
  }

  /**
   * The buffer bound at group 0, binding 4: the vertices deformed by the GPU culling, or a dummy buffer without it.
   */
  private __getDeformedVerticesBuffer(): GPUBuffer {
    const deformedVerticesBuffer = this.__gpuCulling?.deformedVerticesBuffer;
    if (deformedVerticesBuffer != null) {
      return deformedVerticesBuffer;
    }
    this.__dummyDeformedVerticesBuffer ??= this.__webGpuDeviceWrapper!.gpuDevice.createBuffer({
      size: 32,
      usage: GPUBufferUsage.STORAGE,
    });
    return this.__dummyDeformedVerticesBuffer;
  }

  /**
   * Returns the group 0 bind group (storage buffer, blend shape buffer, morph uniform buffers, deformed vertices).
   * It is recreated only when one of those buffers is replaced.
   */
  private __getStorageBindGroup(): GPUBindGroup {
    const buffers = this.__storageBindGroupBuffers;
    if (
      this.__bindGroupStorageBuffer != null &&
      buffers[0] === this.__storageBuffer &&
      buffers[1] === this.__storageBlendShapeBuffer &&
      buffers[2] === this.__uniformMorphOffsetsBuffer &&
      buffers[3] === this.__uniformMorphWeightsBuffer &&
      buffers[4] === this.__getDeformedVerticesBuffer()
    ) {
      return this.__bindGroupStorageBuffer;
    }
    buffers[0] = this.__storageBuffer;
    buffers[1] = this.__storageBlendShapeBuffer;
    buffers[2] = this.__uniformMorphOffsetsBuffer;
    buffers[3] = this.__uniformMorphWeightsBuffer;
    buffers[4] = this.__getDeformedVerticesBuffer();

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const entries: GPUBindGroupEntry[] = [];
    const layoutEntries: GPUBindGroupLayoutEntry[] = [];
    let layoutKey = '';
    if (this.__storageBuffer != null) {
      entries.push({ binding: 0, resource: { buffer: this.__storageBuffer } });
      layoutEntries.push({ binding: 0, buffer: { type: 'read-only-storage' }, visibility });
      layoutKey += 's';
    }
    let blendShapeBuffer = this.__storageBlendShapeBuffer;
    if (blendShapeBuffer == null) {
      this.__dummyBlendShapeBuffer ??= gpuDevice.createBuffer({
        size: 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE,
      });
      blendShapeBuffer = this.__dummyBlendShapeBuffer;
    }
    entries.push({ binding: 1, resource: { buffer: blendShapeBuffer } });
    layoutEntries.push({ binding: 1, buffer: { type: 'read-only-storage' }, visibility });
    layoutKey += 'b';
    if (this.__uniformMorphOffsetsBuffer != null) {
      entries.push({ binding: 2, resource: { buffer: this.__uniformMorphOffsetsBuffer } });
      layoutEntries.push({ binding: 2, buffer: { type: 'uniform' }, visibility });
      layoutKey += 'o';
    }
    if (this.__uniformMorphWeightsBuffer != null) {
      entries.push({ binding: 3, resource: { buffer: this.__uniformMorphWeightsBuffer } });
      layoutEntries.push({ binding: 3, buffer: { type: 'uniform' }, visibility });
      layoutKey += 'w';
    }
    // The vertices deformed by the GPU culling's compute shader (read by processGeometry in the vertex shaders).
    entries.push({ binding: 4, resource: { buffer: buffers[4]! } });
    layoutEntries.push({ binding: 4, buffer: { type: 'read-only-storage' }, visibility: GPUShaderStage.VERTEX });
    layoutKey += 'd';
    layoutKey = `storage:${layoutKey}`;

    const layout = this.__getOrCreateBindGroupLayout(layoutKey, layoutEntries);
    this.__bindGroupStorageBuffer = gpuDevice.createBindGroup({ layout, entries });
    this.__bindGroupLayoutStorageBuffer = layout;
    this.__bindGroupLayoutKeyStorageBuffer = layoutKey;
    // Render bundles recorded before bind the previous group 0, whose buffers may have been destroyed.
    this.__clearRenderBundleCache();
    return this.__bindGroupStorageBuffer;
  }

  /**
   * Appends a texture binding and its sampler to `__textureSamplerBindings`.
   */
  private __pushTextureSamplerBinding(
    slot: number,
    dimension: GPUTextureViewDimension,
    visibility: number,
    view: GPUTextureView,
    sampler: GPUSampler
  ) {
    const bindings = this.__textureSamplerBindings;
    const i = bindings.count++;
    bindings.slots[i] = slot;
    bindings.dimensions[i] = dimension;
    bindings.visibilities[i] = visibility;
    bindings.views[i] = view;
    bindings.samplers[i] = sampler;
  }

  /**
   * Collects the textures and samplers bound by a material into `__textureSamplerBindings`.
   * The IBL cube maps come from the mesh renderer component, not from the material.
   */
  private __collectTextureSamplerBindings(
    engine: Engine,
    material: Material,
    diffuseCubeMap?: CubeTexture | RenderTargetTextureCube,
    specularCubeMap?: CubeTexture | RenderTargetTextureCube,
    sheenCubeMap?: CubeTexture | RenderTargetTextureCube
  ) {
    this.__textureSamplerBindings.count = 0;
    const resources = this.__webGpuResources;
    const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const dummyTextures = engine.dummyTextures;

    for (const value of material._autoTextureFieldVariablesOnly.values()) {
      const info = value.info;
      if (
        info.semantic === 'diffuseEnvTexture' ||
        info.semantic === 'specularEnvTexture' ||
        info.semantic === 'sheenEnvTexture'
      ) {
        continue;
      }
      if (!CompositionType.isTexture(info.compositionType)) {
        continue;
      }
      const slot = value.value[0];
      const texture = value.value[1] as AbstractTexture;
      const sampler = value.value[2] as Sampler;

      let dimension: GPUTextureViewDimension = '2d';
      if (texture instanceof CubeTexture || texture instanceof RenderTargetTextureCube) {
        dimension = 'cube';
      } else if (texture instanceof TextureArray || texture instanceof RenderTargetTexture2DArray) {
        dimension = '2d-array';
      }

      let gpuTextureView = resources.get(texture._textureViewResourceUid) as GPUTextureView | undefined;
      if (gpuTextureView == null) {
        const dummyTexture =
          dimension === 'cube' ? dummyTextures.dummyBlackCubeTexture : dummyTextures.dummyWhiteTexture;
        const gpuTexture = resources.get(dummyTexture._textureResourceUid) as GPUTexture;
        gpuTextureView = this.__getDummyTextureView(gpuTexture, dimension);
      }

      if (!sampler.created) {
        sampler.create();
      }
      const gpuSampler = resources.get(sampler._samplerResourceUid) as GPUSampler;
      this.__pushTextureSamplerBinding(slot, dimension, visibility, gpuTextureView, gpuSampler);
    }

    const dummyCubeTexture = dummyTextures.dummyBlackCubeTexture;
    const dummyCubeTextureView = (): GPUTextureView =>
      resources.get(dummyCubeTexture._textureViewResourceUid) as GPUTextureView;
    const dummyCubeSampler = (): GPUSampler => resources.get(dummyCubeTexture._samplerResourceUid) as GPUSampler;

    // Diffuse IBL
    const diffuseEnvValue = material.getTextureParameter(ShaderSemantics.DiffuseEnvTexture.str);
    if (Is.exist(diffuseEnvValue)) {
      const view = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._textureViewResourceUid : -1) as
        | GPUTextureView
        | undefined;
      const sampler = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._samplerResourceUid : -1) as
        | GPUSampler
        | undefined;
      this.__pushTextureSamplerBinding(
        diffuseEnvValue[0],
        'cube',
        visibility,
        view ?? dummyCubeTextureView(),
        sampler ?? dummyCubeSampler()
      );
    }

    // Specular IBL
    const specularEnvValue = material.getTextureParameter(ShaderSemantics.SpecularEnvTexture.str);
    if (Is.exist(specularEnvValue)) {
      const view = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._textureViewResourceUid : -1) as
        | GPUTextureView
        | undefined;
      const sampler = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._samplerResourceUid : -1) as
        | GPUSampler
        | undefined;
      this.__pushTextureSamplerBinding(
        specularEnvValue[0],
        'cube',
        visibility,
        view ?? dummyCubeTextureView(),
        sampler ?? dummyCubeSampler()
      );
    }

    // Sheen IBL (the specular cube map is used when there is no sheen cube map)
    const sheenEnvValue = material.getTextureParameter(ShaderSemantics.SheenEnvTexture.str);
    if (Is.exist(sheenEnvValue)) {
      const sheenSource = Is.exist(sheenCubeMap) ? sheenCubeMap : specularCubeMap;
      const view = Is.exist(sheenSource)
        ? (resources.get(sheenSource._textureViewResourceUid) as GPUTextureView | undefined)
        : undefined;
      const sampler = Is.exist(sheenSource)
        ? (resources.get(sheenSource._samplerResourceUid) as GPUSampler | undefined)
        : undefined;
      this.__pushTextureSamplerBinding(
        sheenEnvValue[0],
        'cube',
        GPUShaderStage.FRAGMENT,
        view ?? dummyCubeTextureView(),
        sampler ?? dummyCubeSampler()
      );
    }
  }

  /**
   * Returns the bind groups and the pipeline layout for drawing with a material.
   *
   * The texture (group 1) and sampler (group 2) bind groups are looked up by the resources they bind,
   * so materials binding the same textures and samplers share them. They do not depend on the render
   * pipeline, so a pipeline can be recreated without recreating bind groups and vice versa.
   */
  private __getDrawBindGroups(
    engine: Engine,
    material: Material,
    diffuseCubeMap?: CubeTexture | RenderTargetTextureCube,
    specularCubeMap?: CubeTexture | RenderTargetTextureCube,
    sheenCubeMap?: CubeTexture | RenderTargetTextureCube
  ): DrawBindGroups {
    const storage = this.__getStorageBindGroup();
    this.__collectTextureSamplerBindings(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap);

    const bindings = this.__textureSamplerBindings;
    let textureLayoutKey = 'texture:';
    let samplerLayoutKey = 'sampler:';
    let textureResourceKey = '';
    let samplerResourceKey = '';
    for (let i = 0; i < bindings.count; i++) {
      textureLayoutKey += `${bindings.slots[i]}/${bindings.dimensions[i]}/${bindings.visibilities[i]},`;
      samplerLayoutKey += `${bindings.slots[i]}/${bindings.visibilities[i]},`;
      textureResourceKey += `${this.__getGpuObjectId(bindings.views[i])},`;
      samplerResourceKey += `${this.__getGpuObjectId(bindings.samplers[i])},`;
    }

    const textureBindGroupKey = `${textureLayoutKey}|${textureResourceKey}`;
    let texture = this.__textureBindGroupCache.get(textureBindGroupKey);
    const textureLayout = this.__getTextureBindGroupLayout(textureLayoutKey);
    if (texture == null) {
      const entries: GPUBindGroupEntry[] = [];
      for (let i = 0; i < bindings.count; i++) {
        entries.push({ binding: bindings.slots[i], resource: bindings.views[i] });
      }
      texture = this.__webGpuDeviceWrapper!.gpuDevice.createBindGroup({ layout: textureLayout, entries });
      this.__textureBindGroupCache.set(textureBindGroupKey, texture);
    }

    const samplerBindGroupKey = `${samplerLayoutKey}|${samplerResourceKey}`;
    let sampler = this.__samplerBindGroupCache.get(samplerBindGroupKey);
    const samplerLayout = this.__getSamplerBindGroupLayout(samplerLayoutKey);
    if (sampler == null) {
      const entries: GPUBindGroupEntry[] = [];
      for (let i = 0; i < bindings.count; i++) {
        entries.push({ binding: bindings.slots[i], resource: bindings.samplers[i] });
      }
      sampler = this.__webGpuDeviceWrapper!.gpuDevice.createBindGroup({ layout: samplerLayout, entries });
      this.__samplerBindGroupCache.set(samplerBindGroupKey, sampler);
    }

    const pipelineLayoutKey = `${this.__bindGroupLayoutKeyStorageBuffer}#${textureLayoutKey}#${samplerLayoutKey}`;
    let pipelineLayout = this.__pipelineLayoutCache.get(pipelineLayoutKey);
    if (pipelineLayout == null) {
      pipelineLayout = this.__webGpuDeviceWrapper!.gpuDevice.createPipelineLayout({
        bindGroupLayouts: [
          this.__bindGroupLayoutStorageBuffer!,
          textureLayout,
          samplerLayout,
          this.__bindGroupLayoutUniformDrawParameters!,
        ],
      });
      this.__pipelineLayoutCache.set(pipelineLayoutKey, pipelineLayout);
    }

    let result = this.__drawBindGroups;
    if (result == null) {
      result = { storage, texture, sampler, pipelineLayout, pipelineLayoutKey };
      this.__drawBindGroups = result;
    } else {
      result.storage = storage;
      result.texture = texture;
      result.sampler = sampler;
      result.pipelineLayout = pipelineLayout;
      result.pipelineLayoutKey = pipelineLayoutKey;
    }
    return result;
  }

  private __getTextureBindGroupLayout(layoutKey: string): GPUBindGroupLayout {
    const cached = this.__bindGroupLayoutCache.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.__textureSamplerBindings;
    const entries: GPUBindGroupLayoutEntry[] = [];
    for (let i = 0; i < bindings.count; i++) {
      entries.push({
        binding: bindings.slots[i],
        texture: { viewDimension: bindings.dimensions[i] },
        visibility: bindings.visibilities[i],
      });
    }
    return this.__getOrCreateBindGroupLayout(layoutKey, entries);
  }

  private __getSamplerBindGroupLayout(layoutKey: string): GPUBindGroupLayout {
    const cached = this.__bindGroupLayoutCache.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.__textureSamplerBindings;
    const entries: GPUBindGroupLayoutEntry[] = [];
    for (let i = 0; i < bindings.count; i++) {
      entries.push({
        binding: bindings.slots[i],
        sampler: { type: 'filtering' },
        visibility: bindings.visibilities[i],
      });
    }
    return this.__getOrCreateBindGroupLayout(layoutKey, entries);
  }

  /**
   * create a Texture
   * @param imageData
   * @param param1
   * @returns
   */
  async createTextureFromHTMLImageElement(
    imageData: HTMLImageElement,
    {
      internalFormat,
      width,
      height,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      width: Size;
      height: Size;
      generateMipmap: boolean;
    }
  ): Promise<WebGPUResourceHandle> {
    imageData.crossOrigin = 'Anonymous';

    // Wait for the image to be fully loaded if it's not already
    if (!imageData.complete || imageData.naturalWidth === 0) {
      await new Promise<void>((resolve, reject) => {
        imageData.onload = () => resolve();
        imageData.onerror = () => reject(new Error('Failed to load image'));
      });
    }

    // Ensure the image is fully decoded before creating WebGPU texture
    // HTMLImageElement may not be ready for copyExternalImageToTexture
    await imageData.decode();

    // Using createImageBitmap ensures the image is properly prepared for WebGPU
    const imageBitmap = await createImageBitmap(imageData);

    const textureHandle = await this.__createTextureInner(width, height, internalFormat, generateMipmap, imageBitmap);

    return textureHandle;
  }

  /**
   * create CompressedTextureFromBasis
   * @param basisFile
   * @returns
   */
  createCompressedTextureFromBasis(basisFile: BasisFile): WebGPUResourceHandle {
    let basisCompressionType: BasisCompressionTypeEnum;
    let compressionType: GPUTextureFormat | undefined;
    const mipmapDepth = basisFile.getNumLevels(0);
    const width = basisFile.getImageWidth(0, 0);
    const height = basisFile.getImageHeight(0, 0);

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const gpuAdapter = this.__webGpuDeviceWrapper!.gpuAdapter;

    // デバッグ情報：サポートされている圧縮フォーマットを確認
    const s3tc = gpuAdapter.features.has('texture-compression-bc');
    const etc2 = gpuAdapter.features.has('texture-compression-etc2');
    const astc = gpuAdapter.features.has('texture-compression-astc');

    if (s3tc) {
      basisCompressionType = BasisCompressionType.BC3;
      compressionType = 'bc3-rgba-unorm';
    } else if (etc2) {
      basisCompressionType = BasisCompressionType.ETC2;
      compressionType = 'etc2-rgba8unorm';
    } else if (astc) {
      basisCompressionType = BasisCompressionType.ASTC;
      compressionType = 'astc-4x4-unorm';
    }

    if (!compressionType) {
      console.warn('No supported compression format found, falling back to uncompressed');
      throw new Error('No supported compression format found');
    }

    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      format: compressionType,
      mipLevelCount: mipmapDepth,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    // Retrieve block information for the compressed format
    let blockInfo = { byteSize: 16, width: 4, height: 4 }; // デフォルト値
    if (compressionType === 'bc1-rgba-unorm') {
      blockInfo = { byteSize: 8, width: 4, height: 4 };
    } else if (compressionType === 'bc3-rgba-unorm' || compressionType === 'astc-4x4-unorm') {
      blockInfo = { byteSize: 16, width: 4, height: 4 };
    } else if (compressionType === 'etc2-rgba8unorm') {
      blockInfo = { byteSize: 16, width: 4, height: 4 };
    } else if (compressionType === 'etc2-rgb8unorm') {
      blockInfo = { byteSize: 8, width: 4, height: 4 };
    }

    for (let i = 0; i < mipmapDepth; i++) {
      const mipWidth = basisFile.getImageWidth(0, i);
      const mipHeight = basisFile.getImageHeight(0, i);
      const textureSource = this.decodeBasisImage(basisFile, basisCompressionType!, 0, i);

      // Calculate the number of blocks for the compressed texture (minimum 1 block)
      const blocksWide = Math.max(1, Math.ceil(mipWidth / blockInfo.width));
      const blocksHigh = Math.max(1, Math.ceil(mipHeight / blockInfo.height));

      // For compressed textures in WebGPU, bytesPerRow must be a multiple of 256 bytes
      const unalignedBytesPerRow = blocksWide * blockInfo.byteSize;
      const bytesPerRow = Math.ceil(unalignedBytesPerRow / 256) * 256;

      // Check if data needs to be padded
      let compressedTextureData: Uint8Array;
      const expectedDataSize = bytesPerRow * blocksHigh;

      if (bytesPerRow !== unalignedBytesPerRow || textureSource.length < expectedDataSize) {
        // If padding is needed or the actual data size is smaller than expected
        const paddedData = new Uint8Array(expectedDataSize);

        if (textureSource.length > 0) {
          // If actual data exists, copy it row by row
          const actualRowsAvailable = Math.floor(textureSource.length / unalignedBytesPerRow);
          for (let row = 0; row < Math.min(blocksHigh, actualRowsAvailable); row++) {
            const srcOffset = row * unalignedBytesPerRow;
            const dstOffset = row * bytesPerRow;
            const copyLength = Math.min(unalignedBytesPerRow, textureSource.length - srcOffset);
            if (copyLength > 0) {
              paddedData.set(textureSource.subarray(srcOffset, srcOffset + copyLength), dstOffset);
            }
          }
        }
        compressedTextureData = paddedData;
      } else {
        compressedTextureData = textureSource;
      }

      WebGpuResourceRepository.__assertArrayBufferView(compressedTextureData);
      gpuDevice.queue.writeTexture(
        {
          texture: gpuTexture,
          mipLevel: i,
        },
        compressedTextureData,
        {
          offset: 0,
          bytesPerRow,
          rowsPerImage: blocksHigh,
        },
        {
          width: Math.ceil(mipWidth / blockInfo.width) * blockInfo.width,
          height: Math.ceil(mipHeight / blockInfo.height) * blockInfo.height,
        }
      );
    }

    const textureHandle = this.__registerResource(gpuTexture);
    return textureHandle;
  }

  /**
   * decode the BasisImage
   * @param basisFile
   * @param basisCompressionType
   * @param imageIndex
   * @param levelIndex
   * @returns
   */
  private decodeBasisImage(
    basisFile: BasisFile,
    basisCompressionType: BasisCompressionTypeEnum,
    imageIndex: Index,
    levelIndex: Index
  ) {
    const extractSize = basisFile.getImageTranscodedSizeInBytes(imageIndex, levelIndex, basisCompressionType!.index);
    const textureSource = new Uint8Array(extractSize);
    if (!basisFile.transcodeImage(textureSource, imageIndex, levelIndex, basisCompressionType!.index, 0, 0)) {
      Logger.default.error('failed to transcode the image.');
    }
    return textureSource;
  }

  /**
   * Create and bind compressed texture object
   * @param textureDataArray transcoded texture data for each mipmaps(levels)
   * @param compressionTextureType
   */
  async createCompressedTexture(
    textureDataArray: TextureData[],
    compressionTextureType: CompressionTextureTypeEnum
  ): Promise<WebGPUResourceHandle> {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const blockInfo = compressionTextureType.blockInfo || { byteSize: 4, width: 1, height: 1 };

    const textureDataLevel0 = textureDataArray[0];

    const textureDescriptor: GPUTextureDescriptor = {
      size: [
        Math.ceil(textureDataLevel0.width / blockInfo.width) * blockInfo.width,
        Math.ceil(textureDataLevel0.height / blockInfo.height) * blockInfo.height,
        1,
      ],
      format: compressionTextureType.webgpu as GPUTextureFormat,
      mipLevelCount: textureDataArray.length,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    };

    const texture = gpuDevice.createTexture(textureDescriptor);

    for (let level = 0; level < textureDataArray.length; level++) {
      const textureData = textureDataArray[level];
      const mipWidth = textureData.width;
      const mipHeight = textureData.height;

      // Calculate the number of blocks for the compressed texture (minimum 1 block)
      const blocksWide = Math.max(1, Math.ceil(mipWidth / blockInfo.width));
      const blocksHigh = Math.max(1, Math.ceil(mipHeight / blockInfo.height));

      // For compressed textures in WebGPU, bytesPerRow must be a multiple of 256 bytes
      const unalignedBytesPerRow = blocksWide * blockInfo.byteSize;
      const bytesPerRow = Math.ceil(unalignedBytesPerRow / 256) * 256;

      // Retrieve the appropriate Uint8Array from ArrayBufferView
      const originalData =
        textureData.buffer instanceof Uint8Array
          ? textureData.buffer
          : new Uint8Array(textureData.buffer.buffer, textureData.buffer.byteOffset, textureData.buffer.byteLength);

      // If bytesPerRow is not aligned, data needs to be padded
      let compressedTextureData: Uint8Array;
      const expectedDataSize = bytesPerRow * blocksHigh;

      if (bytesPerRow !== unalignedBytesPerRow || originalData.length < expectedDataSize) {
        // Padding is needed, or the actual data size is smaller than expected
        const paddedData = new Uint8Array(expectedDataSize);

        if (originalData.length > 0) {
          // If there is actual data, copy it row by row
          const actualRowsAvailable = Math.floor(originalData.length / unalignedBytesPerRow);
          for (let row = 0; row < Math.min(blocksHigh, actualRowsAvailable); row++) {
            const srcOffset = row * unalignedBytesPerRow;
            const dstOffset = row * bytesPerRow;
            const copyLength = Math.min(unalignedBytesPerRow, originalData.length - srcOffset);
            if (copyLength > 0) {
              paddedData.set(originalData.subarray(srcOffset, srcOffset + copyLength), dstOffset);
            }
          }
        }
        compressedTextureData = paddedData;
      } else {
        compressedTextureData = originalData;
      }

      WebGpuResourceRepository.__assertArrayBufferView(compressedTextureData);
      gpuDevice.queue.writeTexture(
        {
          texture,
          mipLevel: level,
        },
        compressedTextureData,
        {
          offset: 0,
          bytesPerRow,
          rowsPerImage: blocksHigh,
        },
        {
          width: Math.ceil(mipWidth / blockInfo.width) * blockInfo.width,
          height: Math.ceil(mipHeight / blockInfo.height) * blockInfo.height,
        }
      );
    }

    await gpuDevice.queue.onSubmittedWorkDone();

    const textureHandle = this.__registerResource(texture);
    return textureHandle;
  }

  /**
   * allocate a Texture
   * @param format - the format of the texture
   * @param width - the width of the texture
   * @param height - the height of the texture
   * @param mipmapCount - the number of mipmap levels
   * @returns the handle of the texture
   */
  allocateTexture({
    format,
    width,
    height,
    mipLevelCount,
  }: {
    format: TextureFormatEnum;
    width: Size;
    height: Size;
    mipLevelCount: Count;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;

    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      mipLevelCount: mipLevelCount,
      format: format.webgpu as GPUTextureFormat,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    const textureHandle = this.__registerResource(gpuTexture);
    return textureHandle;
  }

  /**
   * Load an image to a specific mip level of a texture
   * @param mipLevel - the mip level to load the image to
   * @param textureUid - the handle of the texture
   * @param format - the format of the image
   * @param type - the type of the data
   * @param xOffset - the x offset of copy region
   * @param yOffset - the y offset of copy region
   * @param width - the width of the image
   * @param height - the height of the image
   * @param data - the typedarray data of the image
   */
  async loadImageToMipLevelOfTexture2D({
    mipLevel,
    textureUid,
    format,
    type,
    xOffset,
    yOffset,
    width,
    height,
    rowSizeByPixel,
    data,
  }: {
    mipLevel: Index;
    textureUid: WebGLResourceHandle;
    format: TextureFormatEnum;
    type: ComponentTypeEnum;
    xOffset: number;
    yOffset: number;
    width: number;
    height: number;
    rowSizeByPixel: number;
    data: TypedArray;
  }) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const texture = this.__webGpuResources.get(textureUid) as GPUTexture;
    const pixelFormat = TextureFormat.getPixelFormatFromTextureFormat(format);
    const compositionNum = PixelFormat.getCompositionNumFromPixelFormat(pixelFormat);

    const bytesPerRow = rowSizeByPixel * compositionNum * type.getSizeInBytes();

    // Align the row data size to multiple of 256 bytes due to the WebGPU spec
    const paddedBytesPerRow = Math.ceil(bytesPerRow / 256) * 256;

    // Copy data to padded buffer
    const paddedData = new Uint8Array(paddedBytesPerRow * height);
    for (let row = 0; row < height; row++) {
      const srcOffset = row * bytesPerRow;
      const dstOffset = row * paddedBytesPerRow;
      paddedData.set(new Uint8Array(data.buffer, srcOffset, bytesPerRow), dstOffset);
    }

    // バッファの作成
    const buffer = gpuDevice.createBuffer({
      size: paddedData.byteLength,
      usage: GPUBufferUsage.COPY_SRC,
      mappedAtCreation: true,
    });

    new Uint8Array(buffer.getMappedRange()).set(paddedData);
    buffer.unmap();

    const commandEncoder = gpuDevice.createCommandEncoder();

    commandEncoder.copyBufferToTexture(
      {
        buffer,
        offset: 0,
        bytesPerRow: paddedBytesPerRow,
        rowsPerImage: height,
      },
      {
        texture,
        mipLevel,
        origin: { x: xOffset, y: yOffset, z: 0 },
      },
      {
        width: width,
        height: height,
        depthOrArrayLayers: 1,
      }
    );

    const commandBuffer = commandEncoder.finish();
    gpuDevice.queue.submit([commandBuffer]);

    try {
      await gpuDevice.queue.onSubmittedWorkDone();
    } catch (e) {
      Logger.default.error(e as string);
    }
  }

  private async __createTextureInner(
    width: number,
    height: number,
    internalFormat: TextureParameterEnum,
    generateMipmap: boolean,
    imageData: ImageBitmapData
  ) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      format: internalFormat.webgpu as GPUTextureFormat,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    };

    if (generateMipmap) {
      textureDescriptor.mipLevelCount = Math.floor(Math.log2(Math.max(width, height))) + 1;
    }

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    gpuDevice.queue.copyExternalImageToTexture({ source: imageData }, { texture: gpuTexture }, [width, height]);

    if (generateMipmap) {
      this.generateMipmaps(gpuTexture, textureDescriptor);
    }

    await gpuDevice.queue.onSubmittedWorkDone();

    const textureHandle = this.__registerResource(gpuTexture);
    return textureHandle;
  }

  /**
   * Creates a render target texture that can be used as a color attachment in framebuffers.
   * This texture can be rendered to and also used as a texture input in shaders.
   *
   * @param params - Configuration for the render target texture
   * @param params.width - Width of the texture in pixels
   * @param params.height - Height of the texture in pixels
   * @param params.mipLevelCount - Number of mipmap levels to create
   * @param params.format - Texture format for the render target
   * @returns Handle to the created render target texture resource
   */
  createRenderTargetTexture({
    width,
    height,
    mipLevelCount,
    format,
  }: {
    width: Size;
    height: Size;
    mipLevelCount: Count;
    format: TextureParameterEnum;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      format: format.webgpu as GPUTextureFormat,
      mipLevelCount,
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    const textureHandle = this.__registerResource(gpuTexture);

    return textureHandle;
  }

  /**
   * Creates a render target texture array that can hold multiple 2D textures.
   * Useful for techniques like shadow mapping with multiple lights or layered rendering.
   *
   * @param params - Configuration for the render target texture array
   * @param params.width - Width of each texture layer in pixels
   * @param params.height - Height of each texture layer in pixels
   * @param params.internalFormat - Internal format of the texture
   * @param params.arrayLength - Number of texture layers in the array
   * @returns Handle to the created render target texture array resource
   */
  createRenderTargetTextureArray({
    width,
    height,
    internalFormat,
    arrayLength,
  }: {
    width: Size;
    height: Size;
    internalFormat: TextureParameterEnum;
    arrayLength: Count;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      dimension: '2d',
      size: [width, height, arrayLength],
      format: internalFormat.webgpu as GPUTextureFormat,
      mipLevelCount: 1,
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    const textureHandle = this.__registerResource(gpuTexture);

    return textureHandle;
  }

  /**
   * Creates a render target cube texture for environment mapping or omnidirectional shadow mapping.
   * This creates a cube texture with 6 faces that can be rendered to.
   *
   * @param params - Configuration for the render target cube texture
   * @param params.width - Width of each cube face in pixels
   * @param params.height - Height of each cube face in pixels
   * @param params.mipLevelCount - Number of mipmap levels to create
   * @param params.format - Texture format for the render target
   * @returns Handle to the created render target cube texture resource
   */
  createRenderTargetTextureCube({
    width,
    height,
    mipLevelCount,
    format,
  }: {
    width: Size;
    height: Size;
    mipLevelCount: Count;
    format: TextureParameterEnum;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      dimension: '2d',
      size: [width, height, 6],
      format: format.webgpu as GPUTextureFormat,
      mipLevelCount,
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    const textureHandle = this.__registerResource(gpuTexture);

    return textureHandle;
  }

  /**
   * Creates a render buffer for multisampling (MSAA) or as a render attachment.
   * Render buffers are textures that are only used for rendering and cannot be sampled in shaders.
   *
   * @param width - Width of the render buffer in pixels
   * @param height - Height of the render buffer in pixels
   * @param internalFormat - Internal format of the render buffer
   * @param isMSAA - Whether to enable multisampling
   * @param sampleCountMSAA - Number of samples for MSAA (ignored if isMSAA is false)
   * @returns Handle to the created render buffer resource
   */
  createRenderBuffer(
    width: Size,
    height: Size,
    internalFormat: TextureParameterEnum,
    isMSAA: boolean,
    sampleCountMSAA: Count
  ): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      format: internalFormat.webgpu as GPUTextureFormat,
      sampleCount: isMSAA ? sampleCountMSAA : 1,
      usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    const textureHandle = this.__registerResource(gpuTexture);

    return textureHandle;
  }

  /**
   * delete a RenderBuffer
   * @param renderBufferUid
   */
  deleteRenderBuffer(renderBufferUid: WebGPUResourceHandle) {
    this.flush();
    this.clearCache();

    const texture = this.__webGpuResources.get(renderBufferUid) as GPUTexture;

    if (texture != null) {
      texture.destroy();
      this.__webGpuResources.delete(renderBufferUid);
    }
  }

  /**
   * copy Texture Data
   * @param fromTexture
   * @param toTexture
   */
  copyTextureData(fromTexture: WebGPUResourceHandle, toTexture: WebGPUResourceHandle) {
    const from = this.__webGpuResources.get(fromTexture) as GPUTexture;
    const to = this.__webGpuResources.get(toTexture) as GPUTexture;
    this.__flushRenderPassWork();
    this.__commandEncoder!.copyTextureToTexture(
      {
        texture: from,
      },
      {
        texture: to,
      },
      [to.width, to.height, 1]
    );
  }

  isMippmappedTexture(textureHandle: WebGPUResourceHandle): boolean {
    const texture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    if (texture.mipLevelCount > 1) {
      return true;
    }
    return false;
  }

  duplicateTextureAsMipmapped(fromTexture: WebGPUResourceHandle): [WebGPUResourceHandle, WebGPUResourceHandle] {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const texture = this.__webGpuResources.get(fromTexture) as GPUTexture;

    // Create a new texture with the same descriptor
    const textureDescriptor = {
      size: {
        width: texture.width,
        height: texture.height,
        depthOrArrayLayers: texture.depthOrArrayLayers,
      },
      mipLevelCount: Math.floor(Math.log2(Math.max(texture.width, texture.height))) + 1,
      format: texture.format,
      usage: texture.usage,
    };
    const newTexture = gpuDevice.createTexture(textureDescriptor);

    this.__flushRenderPassWork();

    // Copy the texture to the new texture
    this.__commandEncoder!.copyTextureToTexture(
      { texture: texture },
      { texture: newTexture },
      { width: texture.width, height: texture.height, depthOrArrayLayers: 1 }
    );

    const textureHandle = this.__registerResource(newTexture);
    const textureViewHandle = this.__registerResource(newTexture.createView());

    return [textureHandle, textureViewHandle];
  }

  /**
   * attach the DepthBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param renderable a DepthBuffer
   */
  attachDepthBufferToFrameBufferObject(_framebuffer: FrameBuffer, _renderable: IRenderable): void {}

  /**
   * attach the StencilBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param renderable a StencilBuffer
   */
  attachStencilBufferToFrameBufferObject(_framebuffer: FrameBuffer, _renderable: IRenderable): void {}

  /**
   * attach the depthStencilBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param renderable a depthStencilBuffer
   */
  attachDepthStencilBufferToFrameBufferObject(_framebuffer: FrameBuffer, _renderable: IRenderable): void {}

  /**
   * create a FrameBufferObject
   * @returns
   */
  createFrameBufferObject() {
    return -1;
  }

  /**
   * delete a FrameBufferObject
   * @param frameBufferObjectHandle
   */
  deleteFrameBufferObject(_frameBufferObjectHandle: WebGPUResourceHandle): void {}

  /**
   * attach the ColorBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param attachmentIndex a attachment index
   * @param renderable a ColorBuffer
   */
  attachColorBufferToFrameBufferObject(_framebuffer: FrameBuffer, _attachmentIndex: Index, _renderable: IRenderable) {
    return;
  }

  /**
   * attach the ColorBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param attachmentIndex a attachment index
   * @param renderable a ColorBuffer
   * @param layerIndex a layer index
   * @param mipLevel a mip level
   */
  attachColorBufferLayerToFrameBufferObject(
    _framebuffer: FrameBuffer,
    _attachmentIndex: Index,
    _renderable: IRenderable,
    _layerIndex: Index,
    _mipLevel: Index
  ) {
    return;
  }

  /**
   * attach the ColorBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param attachmentIndex a attachment index
   * @param faceIndex a face index
   * @param mipLevel a mip level
   * @param renderable a ColorBuffer
   */
  attachColorBufferCubeToFrameBufferObject(
    _framebuffer: FrameBuffer,
    _attachmentIndex: Index,
    _faceIndex: Index,
    _mipLevel: Index,
    _renderable: IRenderable
  ) {}

  /**
   * Creates a 2D texture view from a texture resource.
   * This view can be used for sampling the texture in shaders.
   *
   * @param textureHandle - Handle to the source texture
   * @returns Handle to the created texture view
   */
  createTextureView2d(textureHandle: WebGPUResourceHandle): WebGPUResourceHandle {
    const texture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const textureView = texture.createView();
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  /**
   * Creates a texture view suitable for use as a render target.
   * This view targets only the base mip level and first array layer.
   *
   * @param textureHandle - Handle to the source texture
   * @returns Handle to the created render target texture view
   */
  createTextureViewAsRenderTarget(textureHandle: WebGPUResourceHandle): WebGPUResourceHandle {
    const texture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const textureView = texture.createView({
      baseMipLevel: 0,
      mipLevelCount: 1,
      arrayLayerCount: 1,
    });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  /**
   * Creates a cube texture view from a cube texture resource.
   * This view exposes all 6 faces of the cube texture for sampling.
   *
   * @param textureHandle - Handle to the source cube texture
   * @returns Handle to the created cube texture view
   */
  createTextureViewCube(textureHandle: WebGPUResourceHandle): WebGPUResourceHandle {
    const texture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const textureView = texture.createView({ dimension: 'cube' });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  createTextureView2dArray(textureHandle: WebGPUResourceHandle, arrayLayerCount: Count): WebGPUResourceHandle {
    const texture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const textureView = texture.createView({
      dimension: '2d-array',
      baseArrayLayer: 0,
      arrayLayerCount: arrayLayerCount,
    });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  createTextureView2dArrayAsRenderTarget(
    textureHandle: WebGPUResourceHandle,
    arrayIdx: Index,
    mipLevel: Index
  ): WebGPUResourceHandle {
    const texture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const textureView = texture.createView({
      dimension: '2d',
      arrayLayerCount: 1,
      baseArrayLayer: arrayIdx,
      baseMipLevel: mipLevel,
      mipLevelCount: 1,
      aspect: 'all',
    });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  createCubeTextureViewAsRenderTarget(
    textureHandle: WebGPUResourceHandle,
    faceIdx: Index,
    mipLevel: Index
  ): WebGPUResourceHandle {
    const texture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    const textureView = texture.createView({
      dimension: '2d',
      arrayLayerCount: 1,
      baseArrayLayer: faceIdx,
      baseMipLevel: mipLevel,
      mipLevelCount: 1,
      aspect: 'all',
    });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  deleteTexture(textureHandle: WebGLResourceHandle) {
    this.flush();
    this.clearCache();

    const texture = this.__webGpuResources.get(textureHandle) as GPUTexture;
    if (texture == null) {
      return;
    }
    // delete the texture view for generating mipmaps
    this.__srcTextureViewsForGeneratingMipmaps.delete(texture);
    this.__dstTextureViewsForGeneratingMipmaps.delete(texture);
    this.__bindGroupsForGeneratingMipmaps.delete(texture);

    texture.destroy();
    this.__webGpuResources.delete(textureHandle);
  }

  /**
   * Recreates the system depth texture with the current canvas dimensions.
   * This is called when the canvas is resized or initialized.
   */
  recreateSystemDepthTexture() {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const canvas = this.__webGpuDeviceWrapper!.canvas;

    if (this.__systemDepthTexture != null) {
      this.__systemDepthTexture.destroy();
    }
    // A new texture starts with its own (zero) contents, as it did before deferring the clear.
    this.__deferredSystemDepthClearValue = undefined;
    if (canvas.width <= 0 || canvas.height <= 0) {
      Logger.default.warn('Skip recreating system depth texture because the canvas size is zero.');
      return;
    }
    this.__systemDepthTexture = gpuDevice.createTexture({
      size: [canvas.width, canvas.height],
      format: DEFAULT_DEPTH_FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.__systemDepthTextureView = this.__systemDepthTexture.createView();
  }

  /**
   * Resizes the canvas and recreates the system depth texture.
   * This method should be called when the window or viewport size changes.
   *
   * @param width - New canvas width in pixels
   * @param height - New canvas height in pixels
   */
  resizeCanvas(width: Size, height: Size) {
    if (width <= 0 || height <= 0) {
      Logger.default.warn('Skip resizing WebGPU canvas because width or height is zero.');
      return;
    }
    const canvas = this.__webGpuDeviceWrapper!.canvas;
    canvas.width = width;
    canvas.height = height;
    this.recreateSystemDepthTexture();
  }

  /**
   * Sets the viewport for rendering (currently not implemented in WebGPU version).
   *
   * @param viewport - Optional viewport rectangle (x, y, width, height)
   */
  setViewport(_engine: Engine, _viewport?: Vector4) {}

  /**
   * Checks if the implementation supports multi-view VR rendering.
   *
   * @returns Always false for WebGPU implementation (not yet supported)
   */
  isSupportMultiViewVRRendering(): boolean {
    return false;
  }
}
