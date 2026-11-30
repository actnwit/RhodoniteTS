// src/webgpu/WebGpuResourceRepository.ts
import HDRImage from "../_deps/vendor__hdrpng.js";
import { CameraComponent } from "../foundation/components/Camera/CameraComponent.js";
import { MeshRendererComponent } from "../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { EntityRepository } from "../foundation/core/EntityRepository.js";
import { AlphaMode } from "../foundation/definitions/AlphaMode.js";
import { BasisCompressionType } from "../foundation/definitions/BasisCompressionType.js";
import { ComponentType } from "../foundation/definitions/ComponentType.js";
import { CompositionType } from "../foundation/definitions/CompositionType.js";
import { HdriFormat } from "../foundation/definitions/HdriFormat.js";
import { PixelFormat } from "../foundation/definitions/PixelFormat.js";
import { ShaderSemantics } from "../foundation/definitions/ShaderSemantics.js";
import { TextureFormat } from "../foundation/definitions/TextureFormat.js";
import { TextureParameter } from "../foundation/definitions/TextureParameter.js";
import { VertexAttribute } from "../foundation/definitions/VertexAttribute.js";
import { Primitive } from "../foundation/geometry/Primitive.js";
import { Is } from "../foundation/misc/Is.js";
import { Logger } from "../foundation/misc/Logger.js";
import { MiscUtil } from "../foundation/misc/MiscUtil.js";
import { convertHdrpngRgb9E5ToNative, decodePngToRgba8 } from "../foundation/misc/PngDecoder.js";
import {
  CGAPIResourceRepository
} from "../foundation/renderer/CGAPIResourceRepository.js";
import { subtractByteRanges } from "../foundation/renderer/lightCluster/LightClusterLayout.js";
import { CubeTexture } from "../foundation/textures/CubeTexture.js";
import { RenderTargetTexture2DArray } from "../foundation/textures/RenderTargetTexture2DArray.js";
import { RenderTargetTextureCube } from "../foundation/textures/RenderTargetTextureCube.js";
import { Sampler } from "../foundation/textures/Sampler.js";
import { TextureArray } from "../foundation/textures/TextureArray.js";
import { packRgbaRowsForUpload } from "./packRgbaRowsForUpload.js";
import { WebGpuBufferArena } from "./WebGpuBufferArena.js";
import { WebGpuGpuCulling } from "./WebGpuGpuCulling.js";
import { WebGpuGpuTimer } from "./WebGpuGpuTimer.js";
var DEFAULT_DEPTH_FORMAT = "depth32float";
var RENDER_PASS_TARGET_KIND_NONE = 0;
var RENDER_PASS_TARGET_KIND_MSAA_RESOLVE = 1;
var RENDER_PASS_TARGET_KIND_FRAMEBUFFER = 2;
var RENDER_PASS_TARGET_KIND_CANVAS = 3;
var _WebGpuResourceRepository = class _WebGpuResourceRepository extends CGAPIResourceRepository {
  constructor() {
    super();
    this.sI = /* @__PURE__ */ new Map();
    this.tE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.FJ = "";
    /** The buffers bound by `__bindGroupStorageBuffer`, used to detect when it must be recreated. */
    this.cJ = [];
    this.dJ = /* @__PURE__ */ new Map();
    this.eJ = /* @__PURE__ */ new Map();
    this.UI = /* @__PURE__ */ new Map();
    this.IJ = /* @__PURE__ */ new Map();
    /** Group 1 (textures), keyed by layout and bound texture views. */
    this.fJ = /* @__PURE__ */ new Map();
    /** Group 2 (samplers), keyed by layout and bound samplers. */
    this.gJ = /* @__PURE__ */ new Map();
    /** Group 3 (draw parameters), keyed by the parameter values. The uniform buffers are immutable. */
    this.JJ = /* @__PURE__ */ new Map();
    /**
     * Uniform buffers holding the draw parameters. Each buffer holds many entries at the uniform offset
     * alignment: the browser's GPU process and the driver track every distinct buffer referenced by a
     * frame, so one small buffer per entry costs much more than offsets into a few large buffers.
     */
    this.hJ = [];
    this.iJ = 0;
    /** The arguments of the last setDrawParameters() call (without the deformed vertex offset). */
    this.KJ = [0, 0, 0, 0];
    /** Views created for dummy textures when a texture has no view yet, by texture and dimension. */
    this.MJ = /* @__PURE__ */ new WeakMap();
    /** Identifiers of GPU objects used to build cache keys. */
    this.NJ = /* @__PURE__ */ new WeakMap();
    this.nK = 0;
    this.MI = {
      count: 0,
      slots: [],
      dimensions: [],
      visibilities: [],
      views: [],
      samplers: []
    };
    this.PJ = [];
    this.QJ = [];
    this.DI = /* @__PURE__ */ new Map();
    this.VI = /* @__PURE__ */ new Map();
    /** Set when the GPU culling recreated its buffers: the render bundles binding them were dropped. */
    this.oJ = false;
    this.PI = -1;
    this.rJ = RENDER_PASS_TARGET_KIND_NONE;
    this.sJ = [];
    /** Scratch array swapped with `__renderPassEncoderTargetViews` to avoid per-pass allocations. */
    this.WI = [];
    /** Render bundles waiting to be executed in the open render pass. See __executeRenderBundle(). */
    this.VJ = [];
    /**
     * The clear of a render pass that draws nothing, not encoded yet. See clearFrameBuffer().
     * The object is reused to keep the per-frame path free of allocations.
     */
    this.EI = {
      active: false,
      engine: void 0,
      renderPass: void 0,
      displayIdx: 0,
      targetKind: RENDER_PASS_TARGET_KIND_NONE,
      targetViews: [],
      isColorClear: false,
      clearColor: { r: 0, g: 0, b: 0, a: 0 },
      isDepthClear: false,
      clearDepth: 1
    };
    this.uJ = -1;
    this.XJ = -1;
    this.YJ = -1;
    this.ZJ = -1;
    this._J = -1;
    this.$J = -1;
    this.RI = /* @__PURE__ */ new Map();
    this.FI = /* @__PURE__ */ new Map();
    this.GI = /* @__PURE__ */ new Map();
  }
  static AI(array) {
    if (!(array.buffer instanceof ArrayBuffer)) {
      throw new Error("SharedArrayBuffer is not supported in this code path.");
    }
  }
  /**
   * Clears all cached resources including render pipelines, bind groups, and render bundles.
   * This method should be called when resources need to be recreated or when the rendering context changes.
   */
  clearCache() {
    this.dJ.clear();
    this.eJ.clear();
    this.fJ.clear();
    this.gJ.clear();
    this.oI = void 0;
    this.cJ.length = 0;
    this.wI();
  }
  /**
   * Adds a WebGPU device wrapper to the repository and initializes the command encoder.
   * This must be called before using any WebGPU functionality.
   *
   * @param webGpuDeviceWrapper - The WebGPU device wrapper containing the device and context
   */
  addWebGpuDeviceWrapper(webGpuDeviceWrapper) {
    this.rI = webGpuDeviceWrapper;
    this.RJ = webGpuDeviceWrapper.gpuDevice.queue;
    this.xI = this.rI.gpuDevice.createCommandEncoder();
  }
  /**
   * Returns the WebGPU device wrapper instance.
   *
   * @returns The WebGPU device wrapper
   * @throws Error if the device wrapper has not been initialized
   */
  getWebGpuDeviceWrapper() {
    return this.rI;
  }
  /**
   * Returns the singleton instance of WebGpuResourceRepository.
   * Creates a new instance if one doesn't exist.
   *
   * @returns The singleton instance
   */
  static init() {
    return new _WebGpuResourceRepository();
  }
  /**
   * Generates a unique resource number for tracking WebGPU resources.
   *
   * @returns A unique resource handle number
   */
  getResourceNumber() {
    return ++this.tE;
  }
  /**
   * Registers a WebGPU resource and assigns it a unique handle.
   *
   * @param obj - The WebGPU resource to register
   * @returns The unique handle for the registered resource
   */
  aE(obj) {
    const handle = this.getResourceNumber();
    obj._resourceUid = handle;
    this.sI.set(handle, obj);
    return handle;
  }
  /**
   * Gets the current canvas size as a tuple of width and height.
   *
   * @returns A tuple containing [width, height] of the canvas
   */
  getCanvasSize() {
    const canvas = this.rI.canvas;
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
  async createTextureFromImageBitmapData(imageData, {
    internalFormat,
    width,
    height,
    generateMipmap
  }) {
    const textureHandle = await this.aK(width, height, internalFormat, generateMipmap, imageData);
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
  async createTextureFromDataUri(dataUri, {
    internalFormat,
    generateMipmap
  }) {
    return new Promise((resolve) => {
      const img = new Image();
      if (!dataUri.match(/^data:/)) {
        img.crossOrigin = "Anonymous";
      }
      img.onload = async () => {
        const width = img.width;
        const height = img.height;
        const texture = await this.createTextureFromHTMLImageElement(img, {
          internalFormat,
          width,
          height,
          generateMipmap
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
  generateMipmaps2d(textureHandle, width, height) {
    const gpuTexture = this.sI.get(textureHandle);
    const textureDescriptor = {
      size: [width, height, 1],
      format: gpuTexture.format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      mipLevelCount: Math.floor(Math.log2(Math.max(width, height))) + 1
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
  generateMipmapsCube(textureHandle, width, height) {
    const gpuTexture = this.sI.get(textureHandle);
    const textureDescriptor = {
      size: [width, height, 6],
      format: gpuTexture.format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      mipLevelCount: Math.floor(Math.log2(Math.max(width, height))) + 1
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
  async getTexturePixelData(textureHandle, width, height, _frameBufferUid, _colorAttachmentIndex) {
    const gpuTexture = this.sI.get(textureHandle);
    const textureData = new Uint8Array(width * height * 4);
    const gpuDevice = this.rI.gpuDevice;
    const commandEncoder = gpuDevice.createCommandEncoder();
    const buffer = gpuDevice.createBuffer({
      size: width * height * 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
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
  getPixelDataFromTexture(_textureHandle, _x, _y, _width, _height) {
    throw new Error("WebGPU does not support synchronous texture readback. Use getPixelDataFromTextureAsync instead.");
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
  async getPixelDataFromTextureAsync(textureHandle, _x, _y, width, height) {
    const gpuTexture = this.sI.get(textureHandle);
    if (!gpuTexture) {
      return new Uint8Array(0);
    }
    const gpuDevice = this.rI.gpuDevice;
    const shaderModule = gpuDevice.createShaderModule({
      code: (
        /* wgsl */
        `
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
      `
      )
    });
    const pipeline = gpuDevice.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: shaderModule,
        entryPoint: "vertexMain"
      },
      fragment: {
        module: shaderModule,
        entryPoint: "fragmentMain",
        targets: [{ format: "rgba8unorm" }]
      },
      primitive: {
        topology: "triangle-strip"
      }
    });
    const renderTexture = gpuDevice.createTexture({
      size: [width, height],
      format: "rgba8unorm",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
    });
    const sampler = gpuDevice.createSampler({
      magFilter: "linear",
      minFilter: "linear"
    });
    const textureView = gpuTexture.createView();
    const bindGroup = gpuDevice.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: textureView },
        { binding: 1, resource: sampler }
      ]
    });
    const commandEncoder = gpuDevice.createCommandEncoder();
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: renderTexture.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: "clear",
          storeOp: "store"
        }
      ]
    });
    renderPass.setPipeline(pipeline);
    renderPass.setBindGroup(0, bindGroup);
    renderPass.draw(4);
    renderPass.end();
    const bytesPerRow = Math.ceil(width * 4 / 256) * 256;
    const buffer = gpuDevice.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    });
    commandEncoder.copyTextureToBuffer({ texture: renderTexture }, { buffer, bytesPerRow }, { width, height });
    gpuDevice.queue.submit([commandEncoder.finish()]);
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
  async getCubeTexturePixelData(textureHandle, width, height, faceIndex) {
    const gpuTexture = this.sI.get(textureHandle);
    const gpuDevice = this.rI.gpuDevice;
    const textureFormat = gpuTexture.format;
    const isHdrFormat = textureFormat.includes("float") || textureFormat === "rgb10a2unorm";
    const shaderModule = gpuDevice.createShaderModule({
      code: (
        /* wgsl */
        `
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
      `
      )
    });
    const pipeline = gpuDevice.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: shaderModule,
        entryPoint: "vertexMain"
      },
      fragment: {
        module: shaderModule,
        entryPoint: "fragmentMain",
        targets: [{ format: "rgba8unorm" }]
      },
      primitive: {
        topology: "triangle-strip"
      }
    });
    const renderTexture = gpuDevice.createTexture({
      size: [width, height],
      format: "rgba8unorm",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
    });
    const sampler = gpuDevice.createSampler({
      magFilter: "linear",
      minFilter: "linear"
    });
    const uniformBuffer = gpuDevice.createBuffer({
      size: 16,
      // Align to 16 bytes (2 i32 values = 8 bytes, padded to 16)
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    gpuDevice.queue.writeBuffer(uniformBuffer, 0, new Int32Array([faceIndex, isHdrFormat ? 1 : 0]));
    const cubeTextureView = gpuTexture.createView({
      dimension: "cube"
    });
    const bindGroup = gpuDevice.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: cubeTextureView },
        { binding: 1, resource: sampler },
        { binding: 2, resource: { buffer: uniformBuffer } }
      ]
    });
    const commandEncoder = gpuDevice.createCommandEncoder();
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: renderTexture.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: "clear",
          storeOp: "store"
        }
      ]
    });
    renderPass.setPipeline(pipeline);
    renderPass.setBindGroup(0, bindGroup);
    renderPass.draw(4);
    renderPass.end();
    const bytesPerRow = Math.ceil(width * 4 / 256) * 256;
    const buffer = gpuDevice.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    });
    commandEncoder.copyTextureToBuffer({ texture: renderTexture }, { buffer, bytesPerRow }, { width, height });
    gpuDevice.queue.submit([commandEncoder.finish()]);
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
  generateMipmaps(texture, textureDescriptor) {
    const gpuDevice = this.rI.gpuDevice;
    if (this.YI == null) {
      this.YI = gpuDevice.createShaderModule({
        code: (
          /* wgsl */
          `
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
        `
        )
      });
    }
    if (this.QI != null && textureDescriptor.format !== this.WJ) {
      this.QI = void 0;
    }
    if (this.QI == null) {
      this.wJ = gpuDevice.createBindGroupLayout({
        entries: [
          {
            binding: 0,
            visibility: GPUShaderStage.FRAGMENT,
            sampler: {
              type: "filtering"
            }
          },
          {
            binding: 1,
            visibility: GPUShaderStage.FRAGMENT,
            texture: {
              viewDimension: "2d"
            }
          }
        ]
      });
      const pipelineLayout = gpuDevice.createPipelineLayout({
        bindGroupLayouts: [this.wJ]
      });
      this.QI = gpuDevice.createRenderPipeline({
        layout: pipelineLayout,
        vertex: {
          module: this.YI,
          entryPoint: "vertexMain"
        },
        fragment: {
          module: this.YI,
          entryPoint: "fragmentMain",
          targets: [
            {
              format: textureDescriptor.format
            }
          ]
        },
        primitive: {
          topology: "triangle-strip",
          stripIndexFormat: "uint32"
        }
      });
      this.WJ = textureDescriptor.format;
    }
    if (this.vJ == null) {
      this.vJ = gpuDevice.createSampler({ minFilter: "linear" });
    }
    this.KI();
    const isCubemap = texture.dimension === "2d" && texture.depthOrArrayLayers === 6;
    const layerCount = isCubemap ? 6 : 1;
    for (let layer = 0; layer < layerCount; ++layer) {
      const srcTextureViewsMap = this.RI.get(texture);
      if (srcTextureViewsMap == null || srcTextureViewsMap[layer] == null) {
        const srcView2 = texture.createView({
          dimension: "2d",
          baseMipLevel: 0,
          mipLevelCount: 1,
          baseArrayLayer: layer,
          arrayLayerCount: 1
        });
        if (srcTextureViewsMap == null) {
          this.RI.set(texture, []);
        }
        this.RI.get(texture)[layer] = srcView2;
      }
      let srcView = this.RI.get(texture)[layer];
      for (let i = 1; i < textureDescriptor.mipLevelCount; ++i) {
        const dstTextureViewsMap = this.FI.get(texture);
        if (dstTextureViewsMap == null || dstTextureViewsMap[layer] == null || dstTextureViewsMap[layer][i] == null) {
          const dstView2 = texture.createView({
            dimension: "2d",
            baseMipLevel: i,
            mipLevelCount: 1,
            baseArrayLayer: layer,
            arrayLayerCount: 1
          });
          if (dstTextureViewsMap == null) {
            this.FI.set(texture, []);
          }
          if (this.FI.get(texture)[layer] == null) {
            this.FI.get(texture)[layer] = [];
          }
          this.FI.get(texture)[layer][i] = dstView2;
        }
        const dstView = this.FI.get(texture)[layer][i];
        const passEncoder = this.xI.beginRenderPass({
          colorAttachments: [
            {
              view: dstView,
              loadOp: "load",
              storeOp: "store"
            }
          ]
        });
        const bindGroupsMap = this.GI.get(texture);
        if (bindGroupsMap == null || bindGroupsMap[layer] == null || bindGroupsMap[layer][i] == null) {
          const bindGroup2 = gpuDevice.createBindGroup({
            layout: this.wJ,
            entries: [
              {
                binding: 0,
                resource: this.vJ
              },
              {
                binding: 1,
                resource: srcView
              }
            ]
          });
          if (bindGroupsMap == null) {
            this.GI.set(texture, []);
          }
          if (this.GI.get(texture)[layer] == null) {
            this.GI.get(texture)[layer] = [];
          }
          this.GI.get(texture)[layer][i] = bindGroup2;
        }
        const bindGroup = this.GI.get(texture)[layer][i];
        passEncoder.setPipeline(this.QI);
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
    anisotropy
  }) {
    const gpuDevice = this.rI.gpuDevice;
    const maxAnisotropy = anisotropy ? 4 : 1;
    const desc = {
      magFilter: magFilter.webgpu,
      minFilter: minFilter.webgpu,
      mipmapFilter: minFilter === TextureParameter.LinearMipmapLinear || minFilter === TextureParameter.NearestMipmapLinear ? "linear" : "nearest",
      addressModeU: wrapS.webgpu,
      addressModeV: wrapT.webgpu,
      addressModeW: wrapR.webgpu,
      // lodMinClamp: 0,
      // lodMaxClamp: 32,
      maxAnisotropy
    };
    if (desc.magFilter === "nearest" || desc.minFilter === "nearest" || desc.mipmapFilter === "nearest") {
      desc.maxAnisotropy = 1;
    }
    const sampler = gpuDevice.createSampler(desc);
    const samplerHandle = this.aE(sampler);
    return samplerHandle;
  }
  /**
   * Creates a WebGPU vertex buffer from an accessor containing vertex data.
   * The buffer is created with the appropriate size and the data is uploaded immediately.
   *
   * @param accessor - Accessor containing the vertex data to upload
   * @returns Handle to the created vertex buffer
   */
  createVertexBuffer(accessor) {
    return this.xJ(accessor.getUint8Array());
  }
  /**
   * Creates a WebGPU vertex buffer from a typed array.
   * This is a more direct method when you have raw typed array data.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns Handle to the created vertex buffer resource
   */
  createVertexBufferFromTypedArray(typedArray) {
    return this.xJ(
      new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength)
    );
  }
  /**
   * Returns the WebGPU vertex format for an attribute accessor.
   * An accessor with the normalized flag uses a unorm/snorm format so that the GPU converts
   * its integer data to the [0, 1] / [-1, 1] range before the vertex shader reads it.
   *
   * @param accessor - Accessor of the vertex attribute
   * @returns The vertex format to declare in the pipeline layout
   */
  static bK(accessor) {
    const componentType = accessor.componentType;
    const compositionType = accessor.compositionType;
    if (accessor.normalized) {
      let prefix = "";
      if (componentType === ComponentType.UnsignedByte) {
        prefix = "unorm8";
      } else if (componentType === ComponentType.Byte) {
        prefix = "snorm8";
      } else if (componentType === ComponentType.UnsignedShort) {
        prefix = "unorm16";
      } else if (componentType === ComponentType.Short) {
        prefix = "snorm16";
      }
      const normalizedFormat = prefix + compositionType.webgpu;
      if (prefix !== "" && _WebGpuResourceRepository.oK.has(normalizedFormat)) {
        return normalizedFormat;
      }
    }
    return componentType.webgpu + compositionType.webgpu;
  }
  /**
   * Creates a WebGPU index buffer from an accessor containing index data.
   * Automatically converts UnsignedByte indices to UnsignedShort since WebGPU
   * doesn't support 8-bit index buffers.
   *
   * @param accessor - Accessor containing the index data to upload
   * @returns Handle to the created index buffer resource
   */
  createIndexBuffer(accessor) {
    return this.xJ(_WebGpuResourceRepository.cK(accessor));
  }
  /**
   * Returns the index data of an accessor in a format WebGPU accepts.
   * WebGPU does not support 8-bit indices, so they are widened to 16 bits.
   */
  static cK(accessor) {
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
  pK() {
    if (this.II == null) {
      this.II = new WebGpuBufferArena(
        this.rI.gpuDevice,
        GPUBufferUsage.VERTEX | GPUBufferUsage.INDEX
      );
    }
    return this.II;
  }
  /**
   * Uploads vertex or index data into the shared vertex buffer arena and returns a handle to the range.
   */
  xJ(data) {
    const range = this.pK().allocate(data);
    const handle = this.getResourceNumber();
    this.DI.set(handle, range);
    return handle;
  }
  /**
   * Returns the buffer range of a vertex or index buffer handle.
   * @internal
   */
  _getVertexBufferRange(resourceHandle) {
    return this.DI.get(resourceHandle);
  }
  yJ(resourceHandle) {
    const range = this.DI.get(resourceHandle);
    if (range == null) {
      return false;
    }
    this.II.release(range);
    this.DI.delete(resourceHandle);
    this.wI();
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
  updateVertexBuffer(accessor, resourceHandle) {
    const range = this.DI.get(resourceHandle);
    if (Is.not.exist(range)) {
      throw new Error("Not found VBO.");
    }
    this.II.write(range, accessor.getUint8Array());
  }
  /**
   * Updates the data in an existing index buffer with new data from an accessor.
   * Automatically handles conversion of UnsignedByte indices to UnsignedShort if needed.
   *
   * @param accessor - Accessor containing the new index data
   * @param resourceHandle - Handle to the existing index buffer to update
   * @throws Error if the index buffer is not found
   */
  updateIndexBuffer(accessor, resourceHandle) {
    const range = this.DI.get(resourceHandle);
    if (Is.not.exist(range)) {
      throw new Error("Not found IBO.");
    }
    this.II.write(range, _WebGpuResourceRepository.cK(accessor));
  }
  /**
   * Deletes a vertex buffer and releases its range of the vertex buffer arena.
   *
   * @param resourceHandle - Handle to the vertex buffer to delete
   * @throws Error if the vertex buffer is not found
   */
  deleteVertexBuffer(resourceHandle) {
    if (!this.yJ(resourceHandle)) {
      throw new Error("Not found VBO.");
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
  createVertexBufferAndIndexBuffer(primitive) {
    let iboHandle;
    if (primitive.hasIndices()) {
      iboHandle = this.createIndexBuffer(primitive.indicesAccessor);
    }
    const attributesFlags = [];
    for (let i = 0; i < VertexAttribute.AttributeTypeNumber; i++) {
      attributesFlags[i] = false;
    }
    const vboHandles = [];
    primitive.attributeAccessors.forEach((accessor, i) => {
      const vboHandle = this.createVertexBuffer(accessor);
      const slotIdx = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);
      attributesFlags[slotIdx] = true;
      vboHandles.push(vboHandle);
    });
    return {
      vaoHandle: -1,
      iboHandle,
      vboHandles,
      attributesFlags,
      setComplete: false
    };
  }
  /**
   * Updates the vertex and index buffers for a primitive with new data.
   * This method updates all existing buffers with fresh data from the primitive.
   *
   * @param primitive - The primitive containing the updated vertex and index data
   * @param vertexHandles - Object containing the handles to the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive, vertexHandles) {
    if (vertexHandles.iboHandle) {
      this.updateIndexBuffer(primitive.indicesAccessor, vertexHandles.iboHandle);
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
  deleteVertexDataResources(vertexHandles) {
    if (Is.exist(vertexHandles.iboHandle)) {
      this.yJ(vertexHandles.iboHandle);
    }
    for (const vboHandle of vertexHandles.vboHandles) {
      this.yJ(vboHandle);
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
  setVertexDataToPipeline({
    vboHandles
  }, primitive) {
    const buffers = [];
    const attributes = [];
    for (let i = 0; i < vboHandles.length; i++) {
      const shaderLocation = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);
      const gpuVertexFormat = _WebGpuResourceRepository.bK(primitive.attributeAccessors[i]);
      attributes.push({
        shaderLocation,
        offset: primitive.attributeAccessors[i].byteOffsetInBufferView,
        format: gpuVertexFormat
      });
    }
    buffers[0] = {
      stepMode: "vertex",
      attributes,
      arrayStride: primitive.attributeAccessors[0].byteStride
    };
    buffers[1] = {
      stepMode: "instance",
      attributes: [
        {
          shaderLocation: VertexAttribute.Instance.getAttributeSlot(),
          offset: 0,
          format: "uint32x4"
        }
      ],
      arrayStride: 4 * 4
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
  qE(engine, materialTypeName, shaderText, info) {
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
    fragmentShaderStr
  }) {
    const gpuDevice = this.rI.gpuDevice;
    const vsModule = gpuDevice.createShaderModule({
      code: vertexShaderStr,
      label: `${material.materialTypeName} vertex shader`
    });
    if (config.cgApiDebugConsoleOutput) {
      vsModule.getCompilationInfo().then((info) => {
        if (info.messages.length > 0) {
          this.qE(engine, material.materialTypeName, vertexShaderStr, info);
        }
      });
    }
    const fsModule = gpuDevice.createShaderModule({
      code: fragmentShaderStr,
      label: `${material.materialTypeName} fragment shader`
    });
    if (config.cgApiDebugConsoleOutput) {
      fsModule.getCompilationInfo().then((info) => {
        if (info.messages.length > 0) {
          this.qE(engine, material.materialTypeName, fragmentShaderStr, info);
        }
      });
    }
    const modules = {
      vsModule,
      fsModule
    };
    const modulesHandle = this.aE(modules);
    return modulesHandle;
  }
  /**
   * Clears the framebuffer with the specified clear values.
   * This method is executed when the render pass has no entities to render,
   * but still needs to perform clear operations.
   *
   * @param renderPass - The render pass containing clear settings and target framebuffer
   */
  clearFrameBuffer(engine, renderPass, displayIdx) {
    if (renderPass.entities.length > 0) {
      return;
    }
    if (!renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer) {
      return;
    }
    const webXRSystem = engine._webXRSystemIfEnabled;
    const isXrTarget = renderPass.getFramebuffer() == null && (webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && renderPass.isOutputForVr;
    if (renderPass.getResolveFramebuffer() == null && !isXrTarget) {
      const targetViews = this.WI;
      const targetKind = this.dK(engine, renderPass, targetViews);
      const pendingClear = this.EI;
      if (pendingClear.active) {
        if (targetKind !== pendingClear.targetKind || !_WebGpuResourceRepository.zJ(targetViews, pendingClear.targetViews)) {
          this.AJ();
        }
      }
      if (!pendingClear.active) {
        pendingClear.active = true;
        pendingClear.engine = engine;
        pendingClear.renderPass = renderPass;
        pendingClear.displayIdx = displayIdx;
        pendingClear.targetKind = targetKind;
        this.WI = pendingClear.targetViews;
        pendingClear.targetViews = targetViews;
      }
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
    this.KI();
    const colorAttachments = [];
    let depthStencilAttachment;
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (renderPass.toClearColorBuffer) {
      const framebuffer = renderPass.getFramebuffer();
      if (framebuffer != null) {
        for (let colorAttachment of framebuffer.colorAttachments) {
          const textureView = this.sI.get(
            colorAttachment._textureViewAsRenderTargetResourceUid
          );
          colorAttachments.push({
            view: textureView,
            clearValue: {
              r: renderPass.clearColor.x,
              g: renderPass.clearColor.y,
              b: renderPass.clearColor.z,
              a: renderPass.clearColor.w
            },
            loadOp: "clear",
            storeOp: "store"
          });
        }
      } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU,
          view
        );
        colorAttachments.push({
          view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
          clearValue: {
            r: renderPass.clearColor.x,
            g: renderPass.clearColor.y,
            b: renderPass.clearColor.z,
            a: renderPass.clearColor.w
          },
          loadOp: "clear",
          storeOp: "store"
        });
      } else {
        colorAttachments.push({
          view: this._I(),
          clearValue: {
            r: renderPass.clearColor.x,
            g: renderPass.clearColor.y,
            b: renderPass.clearColor.z,
            a: renderPass.clearColor.w
          },
          loadOp: "clear",
          storeOp: "store"
        });
      }
    }
    if (renderPass.toClearDepthBuffer) {
      const framebuffer = renderPass.getFramebuffer();
      if (framebuffer != null && framebuffer.depthAttachment != null) {
        const depthTextureView = this.sI.get(
          framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
        );
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: "clear",
          depthStoreOp: "store"
        };
      } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU,
          view
        );
        depthStencilAttachment = {
          view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: "clear",
          depthStoreOp: "store"
        };
      } else {
        depthStencilAttachment = {
          view: this.CI,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: "clear",
          depthStoreOp: "store"
        };
      }
    }
    const renderPassDescriptor = {
      colorAttachments,
      depthStencilAttachment,
      label: renderPass.uniqueName
    };
    const passEncoder = this.SI(renderPassDescriptor);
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
  draw(engine, primitive, material, renderPass, cameraId, zWrite, _displayIdx, options = {}) {
    var _a;
    const isBufferLessRendering = renderPass.isBufferLessRenderingMode();
    const VertexHandles = primitive._vertexHandles;
    if (!isBufferLessRendering && VertexHandles == null) {
      return;
    }
    let meshRendererComponentFingerPrint = "";
    let diffuseCubeMap;
    let specularCubeMap;
    let sheenCubeMap;
    if (!isBufferLessRendering) {
      const mesh = primitive.mesh;
      const entity = mesh.meshEntitiesInner[0];
      const meshRendererComponent = entity.getMeshRenderer();
      material._setInternalSettingParametersToGpuWebGpu({
        engine,
        material,
        args: {
          cameraComponentSid: cameraId,
          entity,
          specularCube: meshRendererComponent.specularCubeMap
        }
      });
      diffuseCubeMap = meshRendererComponent.diffuseCubeMap;
      specularCubeMap = meshRendererComponent.specularCubeMap;
      sheenCubeMap = meshRendererComponent.sheenCubeMap;
      meshRendererComponentFingerPrint = meshRendererComponent.getFingerPrint();
    } else {
      const diffuseEnvValue = material.getTextureParameter(ShaderSemantics.DiffuseEnvTexture.str);
      if (diffuseEnvValue != null) {
        diffuseCubeMap = diffuseEnvValue[1];
      }
      const specularEnvValue = material.getTextureParameter(ShaderSemantics.SpecularEnvTexture.str);
      if (specularEnvValue != null) {
        specularCubeMap = specularEnvValue[1];
      }
      const sheenEnvValue = material.getTextureParameter(ShaderSemantics.SheenEnvTexture.str);
      if (sheenEnvValue != null) {
        sheenCubeMap = sheenEnvValue[1];
      }
    }
    const renderPipelineId = `${primitive._getFingerPrint()} ${material._getFingerPrint()} ${material.os} ${renderPass.renderPassUID} ${meshRendererComponentFingerPrint} ${zWrite} `;
    const bindGroups = this.qK(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap);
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
    const renderBundleEncoder = this.vI;
    const boundBindGroups = this.PJ;
    if (boundBindGroups[0] !== bindGroups.storage) {
      renderBundleEncoder.setBindGroup(0, bindGroups.storage);
      boundBindGroups[0] = bindGroups.storage;
    }
    if (this.lJ !== pipeline) {
      renderBundleEncoder.setPipeline(pipeline);
      this.lJ = pipeline;
    }
    if (boundBindGroups[1] !== bindGroups.texture) {
      renderBundleEncoder.setBindGroup(1, bindGroups.texture);
      boundBindGroups[1] = bindGroups.texture;
    }
    if (boundBindGroups[2] !== bindGroups.sampler) {
      renderBundleEncoder.setBindGroup(2, bindGroups.sampler);
      boundBindGroups[2] = bindGroups.sampler;
    }
    const culledDraw = isBufferLessRendering ? void 0 : this.rK(engine, primitive, primitive.mesh, renderPass, cameraId);
    if ((culledDraw == null ? void 0 : culledDraw.deformedVertexOffset) !== void 0) {
      this.sK(culledDraw.deformedVertexOffset);
    }
    const drawParametersBindGroup = this.LJ;
    if (boundBindGroups[3] !== drawParametersBindGroup) {
      renderBundleEncoder.setBindGroup(3, drawParametersBindGroup);
      boundBindGroups[3] = drawParametersBindGroup;
    }
    if (isBufferLessRendering) {
      renderBundleEncoder.draw(renderPass._drawVertexNumberForBufferLessRendering);
    } else {
      const mesh = primitive.mesh;
      const vertexBufferRanges = this.DI;
      const boundVertexBuffers = this.QJ;
      const instanceBuffer = (_a = culledDraw == null ? void 0 : culledDraw.instanceVertexBuffer) != null ? _a : vertexBufferRanges.get(mesh._variationVBOUid);
      if (boundVertexBuffers[0] !== instanceBuffer) {
        renderBundleEncoder.setVertexBuffer(0, instanceBuffer.buffer, instanceBuffer.offset, instanceBuffer.size);
        boundVertexBuffers[0] = instanceBuffer;
      }
      const vboHandles = VertexHandles.vboHandles;
      for (let i = 0; i < vboHandles.length; i++) {
        const vertexBuffer = vertexBufferRanges.get(vboHandles[i]);
        if (boundVertexBuffers[i + 1] !== vertexBuffer) {
          renderBundleEncoder.setVertexBuffer(i + 1, vertexBuffer.buffer, vertexBuffer.offset, vertexBuffer.size);
          boundVertexBuffers[i + 1] = vertexBuffer;
        }
      }
      if (primitive.hasIndices()) {
        const indicesBuffer = vertexBufferRanges.get(VertexHandles.iboHandle);
        const indexBitSize = primitive.getIndexBitSize();
        if (this.mJ !== indicesBuffer || this.nJ !== indexBitSize) {
          renderBundleEncoder.setIndexBuffer(
            indicesBuffer.buffer,
            indexBitSize,
            indicesBuffer.offset,
            indicesBuffer.size
          );
          this.mJ = indicesBuffer;
          this.nJ = indexBitSize;
        }
        if (culledDraw != null) {
          renderBundleEncoder.drawIndexedIndirect(culledDraw.indirectBuffer, culledDraw.indirectOffset);
        } else {
          const indicesAccessor = primitive.indicesAccessor;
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
  rK(engine, primitive, mesh, renderPass, cameraId) {
    const gpuCulling = this.uI;
    if (gpuCulling == null || !gpuCulling.isRecording || !mesh._isGpuCullable || !MeshRendererComponent._isGpuCullingActive(engine, renderPass)) {
      return void 0;
    }
    const elementCount = primitive.hasIndices() ? primitive.indicesAccessor.elementCount : primitive.attributeAccessors[0].elementCount;
    return gpuCulling.registerDraw(engine, mesh, primitive, cameraId, elementCount);
  }
  /**
   * Notifies the GPU culling that the GPU instance data (transforms, visibility, cameras) was uploaded, so the
   * culling runs again in this frame.
   * @internal
   */
  _markGpuCullingInputsDirty() {
    var _a;
    (_a = this.uI) == null ? void 0 : _a.markInputsDirty();
  }
  /**
   * The GPU culling of the instances, if it was created (for tests and statistics).
   * @internal
   */
  _getGpuCulling() {
    return this.uI;
  }
  /**
   * Releases the GPU culling resources. The render bundles recording culled draws are dropped with them.
   * @internal
   */
  _destroyGpuCulling() {
    if (this.uI == null) {
      return;
    }
    this.wI();
    this.uI.destroy();
    this.uI = void 0;
  }
  /**
   * Creates a render bundle encoder for efficient rendering.
   * Render bundles allow pre-recording of rendering commands for better performance.
   *
   * @param renderPass - The render pass that will use this render bundle encoder
   */
  tK(engine, renderPass, displayIdx) {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    let colorFormats = [];
    let depthStencilFormat;
    let sampleCount = 1;
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        if (colorAttachment == null) {
          continue;
        }
        const textureResourceUid = colorAttachment._textureResourceUid;
        if (textureResourceUid == null || textureResourceUid < 0) {
          continue;
        }
        const texture = this.sI.get(textureResourceUid);
        if (texture != null) {
          colorFormats.push(texture.format);
        }
      }
      if (resolveFramebuffer != null && framebuffer.colorAttachments.length > 0) {
        const msaaAttachment = framebuffer.colorAttachments[0];
        const sampledCount = msaaAttachment == null ? void 0 : msaaAttachment.sampleCount;
        if (typeof sampledCount === "number" && sampledCount > 0) {
          sampleCount = sampledCount;
        }
      }
      if (framebuffer.depthAttachment != null) {
        const depthTextureUid = framebuffer.depthAttachment._textureResourceUid;
        if (depthTextureUid != null && depthTextureUid >= 0) {
          const depthTexture = this.sI.get(depthTextureUid);
          depthStencilFormat = depthTexture == null ? void 0 : depthTexture.format;
        } else {
          depthStencilFormat = void 0;
        }
      } else {
        depthStencilFormat = void 0;
      }
    } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
      const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU,
        view
      );
      colorFormats = [subImage.colorTexture.format];
      depthStencilFormat = subImage.depthStencilTexture.format;
    } else {
      colorFormats = [navigator.gpu.getPreferredCanvasFormat()];
      depthStencilFormat = this.JI != null ? this.JI.format : DEFAULT_DEPTH_FORMAT;
    }
    if (colorFormats.length === 0) {
      colorFormats = [navigator.gpu.getPreferredCanvasFormat()];
    }
    const descriptor = {
      colorFormats,
      depthStencilFormat,
      sampleCount
    };
    return descriptor;
  }
  getEffekseerRenderPassOptions(engine, renderPass, displayIdx = 0) {
    var _a;
    if (renderPass == null) {
      const options2 = {
        colorFormat: navigator.gpu.getPreferredCanvasFormat(),
        depthFormat: void 0
      };
      return options2;
    }
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    let colorFormat;
    if (resolveFramebuffer != null && resolveFramebuffer.colorAttachments.length > 0) {
      const textureResourceUid = resolveFramebuffer.colorAttachments[0]._textureResourceUid;
      const texture = textureResourceUid != null ? this.sI.get(textureResourceUid) : void 0;
      colorFormat = texture == null ? void 0 : texture.format;
    } else if (framebuffer != null && framebuffer.colorAttachments.length > 0) {
      const textureResourceUid = framebuffer.colorAttachments[0]._textureResourceUid;
      const texture = textureResourceUid != null ? this.sI.get(textureResourceUid) : void 0;
      colorFormat = texture == null ? void 0 : texture.format;
    } else if (((_a = engine._webXRSystemIfEnabled) == null ? void 0 : _a.isWebXRMode) && renderPass.isOutputForVr) {
      const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU,
        view
      );
      colorFormat = subImage.colorTexture.format;
    } else {
      colorFormat = navigator.gpu.getPreferredCanvasFormat();
    }
    const options = {
      colorFormat,
      depthFormat: void 0
    };
    return options;
  }
  getOrCreateRenderPassEncoderForEffekseerExternalRendering(engine, renderPass, displayIdx) {
    this.KI();
    if (this.vI != null) {
      this.LI();
    }
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webxrSystem = engine._webXRSystemIfEnabled;
    const colorAttachments = [];
    if (resolveFramebuffer != null) {
      for (const colorAttachment of resolveFramebuffer.colorAttachments) {
        const textureView = this.sI.get(
          colorAttachment._textureViewAsRenderTargetResourceUid
        );
        colorAttachments.push({
          view: textureView,
          loadOp: "load",
          storeOp: "store"
        });
      }
    } else if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        const textureView = this.sI.get(
          colorAttachment._textureViewAsRenderTargetResourceUid
        );
        colorAttachments.push({
          view: textureView,
          loadOp: "load",
          storeOp: "store"
        });
      }
    } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
      const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU,
        view
      );
      colorAttachments.push({
        view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
        loadOp: "load",
        storeOp: "store"
      });
    } else {
      colorAttachments.push({
        view: this._I(),
        loadOp: "load",
        storeOp: "store"
      });
    }
    if (colorAttachments.length === 0) {
      return void 0;
    }
    const renderPassDescriptor = {
      colorAttachments,
      label: `${renderPass.uniqueName}_EffekseerExternal`
    };
    this.eK(renderPassDescriptor);
    this.tI = this.xI.beginRenderPass(renderPassDescriptor);
    return this.tI;
  }
  createRenderBundleEncoder(engine, renderPass, displayIdx) {
    var _a, _b, _c, _d;
    const gpuDevice = this.rI.gpuDevice;
    const renderBundleDescriptor = this.tK(engine, renderPass, displayIdx);
    const descriptorKey = JSON.stringify({
      colorFormats: renderBundleDescriptor.colorFormats,
      depthStencilFormat: (_a = renderBundleDescriptor.depthStencilFormat) != null ? _a : null,
      sampleCount: renderBundleDescriptor.sampleCount
    });
    this.tJ = renderPass;
    this.uJ = displayIdx;
    if (this.vI != null && this.qJ === descriptorKey) {
      return;
    }
    this.vI = gpuDevice.createRenderBundleEncoder(renderBundleDescriptor);
    this.qJ = descriptorKey;
    this.fK();
    if (engine.config.isGpuCullingEnabled) {
      (_c = this[_b = "uI"]) != null ? _c : this[_b] = new WebGpuGpuCulling(gpuDevice);
    }
    (_d = this.uI) == null ? void 0 : _d.beginRecording();
  }
  /**
   * Forgets the state recorded into the render bundle encoder. A new encoder starts without any
   * pipeline, bind group or buffer set.
   */
  fK() {
    this.lJ = void 0;
    this.PJ.length = 0;
    this.QJ.length = 0;
    this.mJ = void 0;
    this.nJ = void 0;
  }
  /**
   * Creates a render pass encoder for immediate rendering commands.
   * This encoder is used for recording rendering commands that will be executed immediately.
   *
   * @param engine - The engine instance
   * @param renderPass - The render pass configuration including targets and clear values
   * @param displayIdx - The display index for stereo rendering (0 for left eye, 1 for right eye)
   */
  createRenderPassEncoder(engine, renderPass, displayIdx) {
    if (this.tI != null && this.OI === renderPass && this.PI === displayIdx && !this.EI.active) {
      return;
    }
    const targetViews = this.WI;
    const targetKind = this.dK(engine, renderPass, targetViews);
    let mergePendingClear = false;
    const pendingClear = this.EI;
    if (pendingClear.active) {
      if (targetKind !== RENDER_PASS_TARGET_KIND_NONE && targetKind === pendingClear.targetKind && _WebGpuResourceRepository.zJ(targetViews, pendingClear.targetViews)) {
        mergePendingClear = true;
      } else {
        this.AJ();
      }
    }
    if (this.tI != null) {
      if (!mergePendingClear && targetKind !== RENDER_PASS_TARGET_KIND_NONE && targetKind === this.rJ && !renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer && _WebGpuResourceRepository.zJ(targetViews, this.sJ)) {
        this.OI = renderPass;
        this.PI = displayIdx;
        return;
      }
      this.$I();
    }
    this.gK(engine, renderPass, displayIdx, mergePendingClear);
    if (mergePendingClear) {
      this.BJ();
    }
    if (this.tI != null) {
      this.OI = renderPass;
      this.PI = displayIdx;
      this.rJ = targetKind;
      this.WI = this.sJ;
      this.sJ = targetViews;
    }
  }
  /**
   * Collects the attachment views `__beginRenderPassEncoder` would use for the render pass.
   * Must be kept in sync with the attachment selection in `__beginRenderPassEncoder`.
   *
   * @returns The kind of the target, or `RENDER_PASS_TARGET_KIND_NONE` if the render pass must not be merged.
   */
  dK(engine, renderPass, out) {
    var _a;
    out.length = 0;
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webGpuResources = this.sI;
    if (resolveFramebuffer != null && framebuffer != null) {
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i];
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i];
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid));
        out.push(webGpuResources.get(resolveColorAttachment._textureViewAsRenderTargetResourceUid));
      }
      let depthTextureView = this.CI;
      const depthAttachment = framebuffer.depthAttachment;
      if (depthAttachment != null && webGpuResources.get(depthAttachment._textureResourceUid) != null) {
        depthTextureView = webGpuResources.get(depthAttachment._textureViewResourceUid);
      }
      out.push(depthTextureView);
      return RENDER_PASS_TARGET_KIND_MSAA_RESOLVE;
    }
    if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid));
      }
      let depthTextureView;
      const depthAttachment = framebuffer.depthAttachment;
      if (depthAttachment != null && webGpuResources.get(depthAttachment._textureResourceUid) != null) {
        depthTextureView = webGpuResources.get(depthAttachment._textureViewAsRenderTargetResourceUid);
      }
      out.push(depthTextureView);
      return RENDER_PASS_TARGET_KIND_FRAMEBUFFER;
    }
    if (((_a = engine._webXRSystemIfEnabled) == null ? void 0 : _a.isWebXRMode) && renderPass.isOutputForVr) {
      return RENDER_PASS_TARGET_KIND_NONE;
    }
    out.push(this._I());
    out.push(this.CI);
    return RENDER_PASS_TARGET_KIND_CANVAS;
  }
  /**
   * Returns the attachment for the current canvas texture of this frame.
   *
   * When the browser accepts a GPUTexture where a GPUTextureView is expected (the texture's default
   * view is used), the texture itself is returned. This saves a `createView()` call per frame.
   */
  _I() {
    let view = this.ZI;
    if (view == null) {
      const texture = this.rI.context.getCurrentTexture();
      view = _WebGpuResourceRepository.uK(this.rI.gpuDevice) ? texture : texture.createView();
      this.ZI = view;
    }
    return view;
  }
  /**
   * Detects once whether a GPUTexture can be passed as a render pass attachment view.
   * Browsers that do not support it throw a TypeError while converting the descriptor.
   */
  static uK(gpuDevice) {
    let supported = _WebGpuResourceRepository.hK;
    if (supported !== void 0) {
      return supported;
    }
    let texture;
    try {
      texture = gpuDevice.createTexture({
        size: [1, 1],
        format: "rgba8unorm",
        usage: GPUTextureUsage.RENDER_ATTACHMENT
      });
      const pass = gpuDevice.createCommandEncoder().beginRenderPass({
        colorAttachments: [{ view: texture, loadOp: "clear", storeOp: "store" }]
      });
      pass.end();
      supported = true;
    } catch {
      supported = false;
    } finally {
      texture == null ? void 0 : texture.destroy();
    }
    _WebGpuResourceRepository.hK = supported;
    return supported;
  }
  /**
   * Begins a render pass on the frame's command encoder. A deferred clear of the system depth
   * texture (see flush()) is applied here to the first render pass that attaches it.
   */
  SI(renderPassDescriptor) {
    const deferredDepthClearValue = this.XI;
    if (deferredDepthClearValue !== void 0) {
      const depthStencilAttachment = renderPassDescriptor.depthStencilAttachment;
      if (depthStencilAttachment != null && depthStencilAttachment.view === this.CI) {
        if (depthStencilAttachment.depthLoadOp === "load") {
          depthStencilAttachment.depthLoadOp = "clear";
          depthStencilAttachment.depthClearValue = deferredDepthClearValue;
        }
        this.XI = void 0;
      }
    }
    this.eK(renderPassDescriptor);
    return this.xI.beginRenderPass(renderPassDescriptor);
  }
  /** Lets the GPU timer measure the render pass while a frame is being measured. */
  eK(renderPassDescriptor) {
    var _a;
    const gpuTimer = this.NI;
    if (gpuTimer == null || renderPassDescriptor.timestampWrites != null) {
      return;
    }
    const timestampWrites = gpuTimer.getTimestampWrites((_a = renderPassDescriptor.label) != null ? _a : "renderPass");
    if (timestampWrites != null) {
      renderPassDescriptor.timestampWrites = timestampWrites;
    }
  }
  /**
   * Returns the GPU timer, creating it on first use.
   * @internal Use Engine.gpuTimerEnabled and Engine.gpuTimeMilliseconds instead.
   */
  _getGpuTimer() {
    if (this.NI == null) {
      this.NI = new WebGpuGpuTimer(this.rI.gpuDevice);
    }
    return this.NI;
  }
  /**
   * Encodes the pending clear (see clearFrameBuffer) as a render pass of its own.
   * Anything recorded in the open render pass happened before the clear, so it is ended first.
   */
  AJ() {
    var _a;
    const pendingClear = this.EI;
    if (!pendingClear.active) {
      return;
    }
    this.$I();
    this.gK(pendingClear.engine, pendingClear.renderPass, pendingClear.displayIdx, true, false);
    this.BJ();
    (_a = this.tI) == null ? void 0 : _a.end();
    this.tI = void 0;
  }
  BJ() {
    const pendingClear = this.EI;
    pendingClear.active = false;
    pendingClear.engine = void 0;
    pendingClear.renderPass = void 0;
    pendingClear.targetViews.length = 0;
    pendingClear.isColorClear = false;
    pendingClear.isDepthClear = false;
  }
  /**
   * Ends the open render pass (if any) and encodes a pending clear, so that commands can be recorded
   * directly on the command encoder (copies, mipmap generation, external rendering, submission).
   */
  KI() {
    this.AJ();
    this.$I();
  }
  /**
   * Executes a render bundle in the open render pass. Bundles are batched and executed with a
   * single executeBundles() call when the pass is ended or handed out for direct drawing.
   */
  aJ(renderBundle) {
    this.VJ.push(renderBundle);
  }
  TI() {
    const pendingRenderBundles = this.VJ;
    if (pendingRenderBundles.length === 0 || this.tI == null) {
      return;
    }
    this.tI.executeBundles(pendingRenderBundles);
    pendingRenderBundles.length = 0;
  }
  static zJ(a, b) {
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
  $I() {
    const renderPassEncoder = this.tI;
    if (renderPassEncoder == null) {
      return;
    }
    this.TI();
    if (this.vI != null && this.tJ === this.OI && this.uJ === this.PI) {
      renderPassEncoder.executeBundles([this.vI.finish()]);
      this.LI();
    }
    renderPassEncoder.end();
    this.tI = void 0;
    this.OI = void 0;
    this.PI = -1;
    this.rJ = RENDER_PASS_TARGET_KIND_NONE;
  }
  LI() {
    var _a;
    (_a = this.uI) == null ? void 0 : _a.abortRecording();
    this.vI = void 0;
    this.fK();
    this.qJ = void 0;
    this.tJ = void 0;
    this.uJ = -1;
  }
  /**
   * Begins a new render pass encoder for the render pass. The caller must have ended any open encoder.
   */
  gK(engine, renderPass, displayIdx, mergePendingClear, useOwnClears = true) {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const pendingClear = mergePendingClear ? this.EI : void 0;
    let clearValue;
    if (useOwnClears && renderPass.toClearColorBuffer) {
      clearValue = {
        r: renderPass.clearColor.x,
        g: renderPass.clearColor.y,
        b: renderPass.clearColor.z,
        a: renderPass.clearColor.w
      };
    } else if (pendingClear == null ? void 0 : pendingClear.isColorClear) {
      const c = pendingClear.clearColor;
      clearValue = { r: c.r, g: c.g, b: c.b, a: c.a };
    }
    let depthClearValue;
    if (useOwnClears && renderPass.toClearDepthBuffer) {
      depthClearValue = renderPass.clearDepth;
    } else if (pendingClear == null ? void 0 : pendingClear.isDepthClear) {
      depthClearValue = pendingClear.clearDepth;
    }
    const colorLoadOp = clearValue != null ? "clear" : "load";
    const depthLoadOp = depthClearValue != null ? "clear" : "load";
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (resolveFramebuffer != null && framebuffer != null) {
      let depthTextureView = this.CI;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.sI.get(framebuffer.depthAttachment._textureResourceUid);
        if (depthTexture != null) {
          depthTextureView = this.sI.get(
            framebuffer.depthAttachment._textureViewResourceUid
          );
        }
      }
      const renderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment: {
          view: depthTextureView,
          depthClearValue,
          depthLoadOp,
          depthStoreOp: "store"
        },
        label: renderPass.uniqueName
      };
      const colorAttachments = [];
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i];
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i];
        const textureView = this.sI.get(
          colorAttachment._textureViewAsRenderTargetResourceUid
        );
        let resolveTextureView = this.sI.get(
          resolveColorAttachment._textureViewAsRenderTargetResourceUid
        );
        colorAttachments.push({
          view: textureView,
          resolveTarget: resolveTextureView,
          clearValue,
          loadOp: colorLoadOp,
          storeOp: "store"
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments;
      this.tI = this.SI(renderPassDescriptor);
    } else if (framebuffer != null) {
      let depthTextureView;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.sI.get(framebuffer.depthAttachment._textureResourceUid);
        if (depthTexture != null) {
          depthTextureView = this.sI.get(
            framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
          );
        }
      }
      let depthStencilAttachment;
      if (depthTextureView != null) {
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue,
          depthLoadOp,
          depthStoreOp: "store"
        };
      }
      const renderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment,
        label: renderPass.uniqueName
      };
      const colorAttachments = [];
      for (let colorAttachment of framebuffer.colorAttachments) {
        const textureView = this.sI.get(
          colorAttachment._textureViewAsRenderTargetResourceUid
        );
        colorAttachments.push({
          view: textureView,
          clearValue,
          loadOp: colorLoadOp,
          storeOp: "store"
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments;
      this.tI = this.SI(renderPassDescriptor);
    } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
      const colorAttachments = [];
      const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU,
        view
      );
      colorAttachments.push({
        view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
        clearValue,
        loadOp: colorLoadOp,
        storeOp: "store"
      });
      const depthStencilAttachment = {
        view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
        depthClearValue,
        depthLoadOp,
        depthStoreOp: "store"
      };
      const renderPassDescriptor = {
        colorAttachments,
        depthStencilAttachment
      };
      this.tI = this.SI(renderPassDescriptor);
    } else {
      const renderPassDescriptor = {
        colorAttachments: [
          {
            view: this._I(),
            clearValue,
            loadOp: colorLoadOp,
            storeOp: "store"
          }
        ],
        depthStencilAttachment: {
          view: this.CI,
          depthClearValue,
          depthLoadOp,
          depthStoreOp: "store"
        },
        label: renderPass.uniqueName
      };
      this.tI = this.SI(renderPassDescriptor);
    }
  }
  /**
   * Drops every cached render bundle. The GPU culling allocations of the dropped bundles are released after the
   * frame (a dropped bundle may already have been executed in it).
   */
  wI() {
    var _a;
    this.VI.clear();
    (_a = this.uI) == null ? void 0 : _a.retireAllBundles();
  }
  /**
   * Caches a recorded render bundle, or drops the cache when caching is disabled.
   */
  iK(engine, renderBundleKey, renderBundle) {
    var _a, _b;
    if (engine.config.cacheWebGpuRenderBundles) {
      (_a = this.uI) == null ? void 0 : _a.finishRecording(renderBundleKey);
      this.VI.set(renderBundleKey, renderBundle);
    } else {
      (_b = this.uI) == null ? void 0 : _b.finishRecording(void 0);
      this.wI();
    }
  }
  jK(engine) {
    if (this.oJ || engine.config.isGpuCullingEnabled !== this.SJ || engine.config.isComputeSkinningEnabled !== this.TJ || MeshRendererComponent._isFrustumCullingEnabled !== this.UJ) {
      this.wI();
      engine.engineState.webgpuRenderBundleMode = false;
      this.oJ = false;
      this.SJ = engine.config.isGpuCullingEnabled;
      this.TJ = engine.config.isComputeSkinningEnabled;
      this.UJ = MeshRendererComponent._isFrustumCullingEnabled;
    }
    const storageBindGroupBuffers = this.cJ;
    if (this.oI != null && (storageBindGroupBuffers[0] !== this.BI || storageBindGroupBuffers[1] !== this.HI || storageBindGroupBuffers[2] !== this.yI || storageBindGroupBuffers[3] !== this.zI || storageBindGroupBuffers[4] !== this.CJ())) {
      this.wI();
      engine.engineState.webgpuRenderBundleMode = false;
    }
    if (engine.materialRepository.bindingStateVersion !== this.XJ || CameraComponent.getCurrent(engine) !== this.YJ || EntityRepository.updateCount !== this.ZJ || Primitive.variantUpdateCount !== this._J || MeshRendererComponent.updateCount !== this.$J) {
      this.wI();
      engine.engineState.webgpuRenderBundleMode = false;
      this.YJ = CameraComponent.getCurrent(engine);
      this.XJ = engine.materialRepository.bindingStateVersion;
      this.ZJ = EntityRepository.updateCount;
      this._J = Primitive.variantUpdateCount;
      this.$J = MeshRendererComponent.updateCount;
    }
  }
  renderWithRenderBundle(engine, renderPass, displayIdx) {
    this.jK(engine);
    if (renderPass._isChangedSortRenderResult || !engine.config.cacheWebGpuRenderBundles) {
      this.wI();
    }
    const renderBundleKey = `${renderPass.renderPassUID}-${displayIdx}`;
    let renderBundle = this.VI.get(renderBundleKey);
    if (renderBundle != null) {
      this.createRenderPassEncoder(engine, renderPass, displayIdx);
      if (this.tI != null) {
        this.aJ(renderBundle);
        return true;
      }
    }
    return false;
  }
  renderWithRenderBundleAndKeepRenderPass(engine, renderPass, displayIdx) {
    this.jK(engine);
    if (renderPass._isChangedSortRenderResult || !engine.config.cacheWebGpuRenderBundles) {
      this.wI();
    }
    const renderBundleKey = `${renderPass.renderPassUID}-${displayIdx}`;
    const renderBundle = this.VI.get(renderBundleKey);
    if (renderBundle != null) {
      this.createRenderPassEncoder(engine, renderPass, displayIdx);
      if (this.tI != null) {
        this.aJ(renderBundle);
        this.TI();
        this.LI();
        return this.tI;
      }
    }
    return void 0;
  }
  finishRenderBundleEncoder(engine, renderPass, displayIdx) {
    this.createRenderPassEncoder(engine, renderPass, displayIdx);
    if (this.tI != null && this.vI != null) {
      const renderBundle = this.vI.finish();
      this.iK(engine, `${renderPass.renderPassUID}-${displayIdx}`, renderBundle);
      this.aJ(renderBundle);
      this.LI();
    } else {
      console.log("renderPassEncoder is null");
    }
  }
  finishRenderBundleEncoderAndKeepRenderPass(engine, renderPass, displayIdx) {
    this.createRenderPassEncoder(engine, renderPass, displayIdx);
    if (this.tI != null && this.vI != null) {
      const renderBundle = this.vI.finish();
      this.iK(engine, `${renderPass.renderPassUID}-${displayIdx}`, renderBundle);
      this.aJ(renderBundle);
      this.LI();
    }
    this.TI();
    return this.tI;
  }
  getOrCreateRenderPassEncoderForExternalRendering(engine, renderPass, displayIdx) {
    this.createRenderPassEncoder(engine, renderPass, displayIdx);
    this.TI();
    return this.tI;
  }
  endRenderPassEncoderForExternalRendering() {
    if (this.tI == null) {
      return;
    }
    this.TI();
    if (this.vI != null) {
      this.tI.executeBundles([this.vI.finish()]);
      this.LI();
    }
    this.$I();
  }
  vK() {
    if (this.pJ == null) {
      this.pJ = this.rI.gpuDevice.createShaderModule({
        label: "DepthPrepass",
        code: "@fragment\nfn main() {}\n"
      });
    }
    return this.pJ;
  }
  getOrCreateRenderPipeline(renderPipelineId, pipelineLayoutKey, pipelineLayout, primitive, material, renderPass, zWrite, options = {}) {
    var _a, _b;
    const depthOnly = (_a = options.depthOnly) != null ? _a : false;
    const allowEqualDepth = (_b = options.allowEqualDepth) != null ? _b : false;
    const pipelineKey = `${renderPipelineId}|${pipelineLayoutKey}|${depthOnly ? "depthOnly" : "color"}|${allowEqualDepth ? "equal" : "less"}`;
    const cachedPipeline = this.dJ.get(pipelineKey);
    if (cachedPipeline != null && this.eJ.get(pipelineKey) === material.pipelineStateVersion) {
      return [cachedPipeline, false];
    }
    const gpuDevice = this.rI.gpuDevice;
    const presentationFormat = navigator.gpu.getPreferredCanvasFormat();
    const modules = this.sI.get(material.getShaderProgramUid(primitive));
    if (modules != null) {
      new Error("Shader Modules is not found");
    }
    const gpuVertexBufferLayouts = [];
    if (!renderPass.isBufferLessRenderingMode()) {
      gpuVertexBufferLayouts.push({
        stepMode: "instance",
        attributes: [
          {
            shaderLocation: VertexAttribute.Instance.getAttributeSlot(),
            offset: 0,
            format: "uint32x4"
          }
        ],
        arrayStride: 4 * 4
      });
    }
    primitive.attributeAccessors.forEach((accessor, i) => {
      const slotIdx = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);
      const attribute = {
        shaderLocation: slotIdx,
        offset: 0,
        format: _WebGpuResourceRepository.bK(accessor)
      };
      gpuVertexBufferLayouts.push({
        stepMode: "vertex",
        arrayStride: primitive.attributeAccessors[i].actualByteStride,
        attributes: [attribute]
      });
    });
    let blend;
    if (material.isBlend()) {
      if (material.alphaMode === AlphaMode.Blend) {
        blend = {
          color: {
            srcFactor: material.blendFuncSrcFactor.webgpu,
            dstFactor: material.blendFuncDstFactor.webgpu,
            operation: material.blendEquationMode.webgpu
          },
          alpha: {
            srcFactor: material.blendFuncAlphaSrcFactor.webgpu,
            dstFactor: material.blendFuncAlphaDstFactor.webgpu,
            operation: material.blendEquationModeAlpha.webgpu
          }
        };
      }
    }
    const mode = renderPass.isBufferLessRenderingMode() ? renderPass._primitiveModeForBufferLessRendering : primitive.primitiveMode;
    const topology = mode.getWebGPUTypeStr();
    let stripIndexFormat;
    if (primitive.hasIndices() && (topology === "triangle-strip" || topology === "line-strip")) {
      stripIndexFormat = primitive.getIndexBitSize();
    }
    const framebuffer = renderPass.getFramebuffer();
    let targets = [
      {
        // @location(0) in fragment shader
        format: presentationFormat,
        blend
      }
    ];
    let depthStencilFormat = DEFAULT_DEPTH_FORMAT;
    if (framebuffer != null) {
      targets = [];
      for (let colorAttachment of framebuffer.colorAttachments) {
        const texture = this.sI.get(colorAttachment._textureResourceUid);
        targets.push({
          format: texture.format,
          blend,
          writeMask: this.setColorWriteMask(material)
        });
      }
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.sI.get(framebuffer.depthAttachment._textureResourceUid);
        depthStencilFormat = depthTexture.format;
      } else {
        depthStencilFormat = void 0;
      }
    }
    const pipeline = gpuDevice.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module: modules.vsModule,
        entryPoint: "main",
        buffers: gpuVertexBufferLayouts
      },
      fragment: {
        module: depthOnly ? this.vK() : modules.fsModule,
        entryPoint: "main",
        targets: depthOnly ? targets.map((target) => ({ format: target.format, writeMask: 0 })) : targets
      },
      primitive: {
        topology,
        stripIndexFormat,
        frontFace: material.cullFrontFaceCCW ? "ccw" : "cw",
        cullMode: material.cullFace ? material.cullFaceBack ? "back" : "front" : "none"
      },
      depthStencil: depthStencilFormat == null ? void 0 : {
        depthWriteEnabled: depthOnly ? true : zWrite,
        depthCompare: depthOnly || allowEqualDepth ? "less-equal" : renderPass.isDepthTest ? "less" : "always",
        format: depthStencilFormat
      },
      multisample: {
        count: renderPass.getResolveFramebuffer() != null ? renderPass.getFramebuffer().colorAttachments[0].sampleCount : 1
      }
    });
    this.dJ.set(pipelineKey, pipeline);
    this.eJ.set(pipelineKey, material.pipelineStateVersion);
    return [pipeline, true];
  }
  /**
   * Submits all recorded commands to the GPU queue and resets the command encoder.
   * This method must be called to execute any recorded rendering commands.
   */
  flush() {
    const gpuDevice = this.rI.gpuDevice;
    const pendingClear = this.EI;
    if (pendingClear.active && !pendingClear.isColorClear && pendingClear.targetKind === RENDER_PASS_TARGET_KIND_CANVAS && pendingClear.targetViews[pendingClear.targetViews.length - 1] === this.CI) {
      this.XI = pendingClear.clearDepth;
      this.BJ();
    }
    this.KI();
    const gpuTimer = this.NI;
    const gpuCulling = this.uI;
    const cullingCommands = gpuCulling == null ? void 0 : gpuCulling.encode(this.BI, gpuTimer, {
      blendShapeData: this.HI,
      morphOffsets: this.yI,
      morphWeights: this.zI
    });
    gpuTimer == null ? void 0 : gpuTimer.encodeResolve(this.xI);
    const commands = this.xI.finish();
    this.RJ.submit(cullingCommands != null ? [cullingCommands, commands] : [commands]);
    gpuTimer == null ? void 0 : gpuTimer.afterSubmit();
    this.xI = gpuDevice.createCommandEncoder();
    if (gpuCulling == null ? void 0 : gpuCulling.afterSubmit()) {
      this.wI();
      this.oJ = true;
    }
    if (this.ZI != null) {
      this.ZI = void 0;
    }
  }
  setColorWriteMask(material) {
    let flags = 0;
    if (material.colorWriteMask[0]) {
      flags |= 1;
    }
    if (material.colorWriteMask[1]) {
      flags |= 2;
    }
    if (material.colorWriteMask[2]) {
      flags |= 4;
    }
    if (material.colorWriteMask[3]) {
      flags |= 8;
    }
    return flags;
  }
  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  async createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat) {
    if (hdriFormat === HdriFormat.RGB9_E5_PNG) {
      return this.wK(engine, baseUri, mipLevelCount, isNamePosNeg);
    }
    const imageArgs = [];
    let width = 0;
    let height = 0;
    for (let i = 0; i < mipLevelCount; i++) {
      const loadOneLevel = () => {
        return new Promise((resolve, reject) => {
          let loadedCount = 0;
          const images2 = [];
          let extension = ".jpg";
          if (hdriFormat === HdriFormat.HDR_LINEAR) {
            extension = ".hdr";
          } else if (hdriFormat === HdriFormat.RGBE_PNG) {
            extension = ".RGBE.PNG";
          }
          let posX = "_right_";
          let negX = "_left_";
          let posY = "_top_";
          let negY = "_bottom_";
          let posZ = "_front_";
          let negZ = "_back_";
          if (isNamePosNeg) {
            posX = "_posx_";
            negX = "_negx_";
            posY = "_posy_";
            negY = "_negy_";
            posZ = "_posz_";
            negZ = "_negz_";
          }
          const faces = [
            [baseUri + posX + i + extension, "posX"],
            [baseUri + negX + i + extension, "negX"],
            [baseUri + posY + i + extension, "posY"],
            [baseUri + negY + i + extension, "negY"],
            [baseUri + posZ + i + extension, "posZ"],
            [baseUri + negZ + i + extension, "negZ"]
          ];
          for (let j = 0; j < faces.length; j++) {
            const face = faces[j][1];
            let image;
            if (hdriFormat === HdriFormat.HDR_LINEAR || hdriFormat === HdriFormat.RGB9_E5_PNG) {
              image = new HDRImage();
            } else {
              image = new Image();
            }
            image.hdriFormat = hdriFormat;
            image.side = face;
            image.uri = faces[j][0];
            image.crossOrigin = "Anonymous";
            image.onload = () => {
              loadedCount++;
              images2.push(image);
              if (loadedCount === 6) {
                resolve(images2);
              }
            };
            image.onerror = () => {
              reject(image.uri);
            };
            image.src = faces[j][0];
          }
        });
      };
      let images;
      try {
        images = await loadOneLevel();
      } catch (_e) {
        try {
          images = await loadOneLevel();
        } catch (uri) {
          Logger.default.error(`failed to load ${uri}`);
        }
      }
      const imageBitmaps = [];
      for (const image of images) {
        if (image.hdriFormat === HdriFormat.HDR_LINEAR) {
          imageBitmaps.push(image);
        } else {
          await image.decode();
          const imageBitmap = await createImageBitmap(image);
          imageBitmaps.push(imageBitmap);
          imageBitmap.side = image.side;
        }
      }
      const imageObj = {};
      for (const imageBitmap of imageBitmaps) {
        switch (imageBitmap.side) {
          case "posX":
            imageObj.posX = imageBitmap;
            break;
          case "posY":
            imageObj.posY = imageBitmap;
            break;
          case "posZ":
            imageObj.posZ = imageBitmap;
            break;
          case "negX":
            imageObj.negX = imageBitmap;
            break;
          case "negY":
            imageObj.negY = imageBitmap;
            break;
          case "negZ":
            imageObj.negZ = imageBitmap;
            break;
        }
        if (i === 0) {
          width = imageBitmap.width;
          height = imageBitmap.height;
        }
      }
      imageArgs.push(
        imageObj
      );
    }
    const [resourceHandle, sampler] = this.createCubeTexture(engine, mipLevelCount, imageArgs, width, height);
    return [resourceHandle, sampler, width, height];
  }
  /**
   * Loads RGB9_E5 PNG cubemap faces and uploads them as a native rgb9e5ufloat cube texture.
   * rgb9e5ufloat is 4 bytes per texel and filterable; the hardware converts the shared-exponent
   * values before filtering, so smooth prefiltered reflections do not band.
   */
  async wK(engine, baseUri, mipLevelCount, isNamePosNeg) {
    const faceNames = isNamePosNeg ? ["posx", "negx", "posy", "negy", "posz", "negz"] : ["right", "left", "top", "bottom", "front", "back"];
    const levels = [];
    let width = 0;
    let height = 0;
    for (let i = 0; i < mipLevelCount; i++) {
      const faces = [];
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
    const gpuDevice = this.rI.gpuDevice;
    const cubemapTexture = gpuDevice.createTexture({
      dimension: "2d",
      size: [width, height, 6],
      format: "rgb9e5ufloat",
      mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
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
    const handle = this.aE(cubemapTexture);
    const sampler = new Sampler(engine, {
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
      minFilter: mipLevelCount === 1 ? TextureParameter.Linear : TextureParameter.LinearMipmapLinear,
      magFilter: TextureParameter.Linear,
      anisotropy: false
    });
    sampler.create();
    return [handle, sampler, width, height];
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
  createCubeTexture(engine, mipLevelCount, images, width, height) {
    var _a;
    const mipmaps = [];
    for (let i = 0; i < mipLevelCount; i++) {
      const imageBitmaps = [];
      if (images[i].posX instanceof ImageBitmap || images[0].posX instanceof HTMLCanvasElement) {
        imageBitmaps.push(images[i].posX);
        imageBitmaps.push(images[i].negX);
        imageBitmaps.push(images[i].posY);
        imageBitmaps.push(images[i].negY);
        imageBitmaps.push(images[i].posZ);
        imageBitmaps.push(images[i].negZ);
      }
      mipmaps.push(imageBitmaps);
    }
    const gpuDevice = this.rI.gpuDevice;
    const isHdrLinear = ((_a = mipmaps[0][0]) == null ? void 0 : _a.hdriFormat) === HdriFormat.HDR_LINEAR;
    const cubemapFormat = isHdrLinear ? gpuDevice.features.has("float32-filterable") ? "rgba32float" : "rgba16float" : "rgba8unorm";
    const cubemapTexture = gpuDevice.createTexture({
      dimension: "2d",
      size: [width, height, 6],
      format: cubemapFormat,
      mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    });
    for (let i = 0; i < mipLevelCount; i++) {
      for (let j = 0; j < mipmaps[i].length; j++) {
        const imageBitmap = mipmaps[i][j];
        if (imageBitmap.hdriFormat === HdriFormat.HDR_LINEAR) {
          const newFloat323Array = new Float32Array(imageBitmap.width * imageBitmap.height * 4);
          const dataFloat = imageBitmap.dataFloat;
          const size = imageBitmap.width * imageBitmap.height;
          for (let k = 0; k < size; k++) {
            newFloat323Array[k * 4] = dataFloat[k * 3];
            newFloat323Array[k * 4 + 1] = dataFloat[k * 3 + 1];
            newFloat323Array[k * 4 + 2] = dataFloat[k * 3 + 2];
            newFloat323Array[k * 4 + 3] = 1;
          }
          const isFloat16 = cubemapFormat === "rgba16float";
          const packed = packRgbaRowsForUpload(newFloat323Array, imageBitmap.width, imageBitmap.height, isFloat16);
          const buffer = gpuDevice.createBuffer({
            size: packed.data.byteLength,
            usage: GPUBufferUsage.COPY_SRC,
            mappedAtCreation: true
          });
          if (isFloat16) {
            new Uint16Array(buffer.getMappedRange()).set(packed.data);
          } else {
            new Float32Array(buffer.getMappedRange()).set(packed.data);
          }
          buffer.unmap();
          const commandEncoder = gpuDevice.createCommandEncoder();
          commandEncoder.copyBufferToTexture(
            {
              buffer,
              bytesPerRow: packed.bytesPerRow,
              rowsPerImage: imageBitmap.height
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
    const handle = this.aE(cubemapTexture);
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
  createTextureArray(width, height, arrayLength, mipLevelCount, internalFormat, _format, _type, imageData) {
    const gpuDevice = this.rI.gpuDevice;
    const textureDescriptor = {
      size: [width, height, arrayLength],
      format: internalFormat.webgpu,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      dimension: "2d",
      mipLevelCount
    };
    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    if (!(imageData.buffer instanceof ArrayBuffer)) {
      throw new Error("SharedArrayBuffer is not supported in this code path.");
    }
    const pixelData = imageData instanceof Uint8ClampedArray ? imageData : new Uint8ClampedArray(
      imageData.buffer,
      imageData.byteOffset,
      imageData.byteLength / Uint8ClampedArray.BYTES_PER_ELEMENT
    );
    const bytesPerRow = width * 4;
    let uploadData = pixelData;
    let uploadBytesPerRow = bytesPerRow;
    if (height > 1 && bytesPerRow % 256 !== 0) {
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
    const textureHandle = this.aE(gpuTexture);
    return textureHandle;
  }
  /**
   * Creates a storage buffer from a Float32Array and registers it as a WebGPU resource.
   * Storage buffers are used for storing large amounts of data accessible from shaders.
   *
   * @param gpuInstanceDataBuffers - The buffers containing the data to store
   * @returns Handle to the created storage buffer resource
   */
  createStorageBuffer(gpuInstanceDataBuffers) {
    const gpuDevice = this.rI.gpuDevice;
    const storageBuffer = gpuDevice.createBuffer({
      size: gpuInstanceDataBuffers.reduce((acc, buffer) => acc + buffer.byteLength, 0),
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC
    });
    let offset = 0;
    for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
      const buffer = gpuInstanceDataBuffers[i];
      const inputArray = new Float32Array(buffer.getArrayBuffer());
      _WebGpuResourceRepository.AI(inputArray);
      const copySize = i === gpuInstanceDataBuffers.length - 1 ? buffer.takenSizeInByte : buffer.byteLength;
      gpuDevice.queue.writeBuffer(storageBuffer, offset, inputArray, 0, copySize / 4);
      offset += copySize;
    }
    this.BI = storageBuffer;
    const storageBufferHandle = this.aE(storageBuffer);
    return storageBufferHandle;
  }
  /**
   * Updates an existing storage buffer with new data.
   * Only updates the specified number of components to optimize data transfer.
   *
   * @param storageBufferHandle - Handle to the storage buffer to update
   * @param gpuInstanceDataBuffers - New data to write to the buffer
   */
  updateStorageBuffer(storageBufferHandle, gpuInstanceDataBuffers, excludedByteRanges = []) {
    const gpuDevice = this.rI.gpuDevice;
    const storageBuffer = this.sI.get(storageBufferHandle);
    let offset = 0;
    for (let i = 0; i < gpuInstanceDataBuffers.length; i++) {
      const buffer = gpuInstanceDataBuffers[i];
      const inputArray = new Float32Array(buffer.getArrayBuffer());
      _WebGpuResourceRepository.AI(inputArray);
      const copySize = i === gpuInstanceDataBuffers.length - 1 ? buffer.takenSizeInByte : buffer.byteLength;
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
  updateStorageBufferRanges(storageBufferHandle, gpuInstanceDataBuffers, byteRanges) {
    const gpuDevice = this.rI.gpuDevice;
    const storageBuffer = this.sI.get(storageBufferHandle);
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
  _getStorageBuffer() {
    return this.BI;
  }
  destroyStorageBuffer(storageBufferHandle) {
    const storageBuffer = this.sI.get(storageBufferHandle);
    if (storageBuffer == null) {
      return;
    }
    storageBuffer.destroy();
    this.sI.delete(storageBufferHandle);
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
  updateStorageBufferPartially(storageBufferHandle, inputArray, offsetOfStorageBufferInByte, offsetOfInputArrayInElement, updateComponentSize) {
    const gpuDevice = this.rI.gpuDevice;
    const storageBuffer = this.sI.get(storageBufferHandle);
    _WebGpuResourceRepository.AI(inputArray);
    gpuDevice.queue.writeBuffer(
      storageBuffer,
      offsetOfStorageBufferInByte,
      inputArray,
      offsetOfInputArrayInElement,
      updateComponentSize
    );
  }
  createStorageBlendShapeBuffer(inputArray) {
    const gpuDevice = this.rI.gpuDevice;
    const storageBuffer = gpuDevice.createBuffer({
      size: inputArray.byteLength,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE
    });
    _WebGpuResourceRepository.AI(inputArray);
    gpuDevice.queue.writeBuffer(storageBuffer, 0, inputArray);
    this.HI = storageBuffer;
    const storageBufferHandle = this.aE(storageBuffer);
    return storageBufferHandle;
  }
  deleteStorageBlendShapeBuffer(storageBufferHandle) {
    const storageBuffer = this.sI.get(storageBufferHandle);
    if (storageBuffer == null) {
      return;
    }
    storageBuffer.destroy();
    this.sI.delete(storageBufferHandle);
  }
  updateStorageBlendShapeBuffer(storageBufferHandle, inputArray, updateComponentSize) {
    const gpuDevice = this.rI.gpuDevice;
    const storageBuffer = this.sI.get(storageBufferHandle);
    _WebGpuResourceRepository.AI(inputArray);
    gpuDevice.queue.writeBuffer(storageBuffer, 0, inputArray, 0, updateComponentSize);
  }
  createBindGroupLayoutForDrawParameters() {
    const gpuDevice = this.rI.gpuDevice;
    {
      const bindGroupLayoutDesc = {
        entries: [
          {
            binding: 0,
            buffer: {
              type: "uniform"
            },
            visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT
          }
        ]
      };
      const bindGroupLayout = gpuDevice.createBindGroupLayout(bindGroupLayoutDesc);
      this.kJ = bindGroupLayout;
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
  setDrawParameters(materialSid, cameraSID, currentPrimitiveIdx, morphTargetNumber, deformedVertexOffset = 0) {
    const lastDrawParameters = this.KJ;
    lastDrawParameters[0] = materialSid;
    lastDrawParameters[1] = cameraSID;
    lastDrawParameters[2] = currentPrimitiveIdx;
    lastDrawParameters[3] = morphTargetNumber;
    const key = `${materialSid},${cameraSID},${currentPrimitiveIdx},${morphTargetNumber},${deformedVertexOffset}`;
    let bindGroup = this.JJ.get(key);
    if (bindGroup == null) {
      const gpuDevice = this.rI.gpuDevice;
      const entriesPerBuffer = _WebGpuResourceRepository.lK;
      const stride = Math.max(
        gpuDevice.limits.minUniformBufferOffsetAlignment,
        _WebGpuResourceRepository.jJ
      );
      let uniformBuffer = this.hJ[this.hJ.length - 1];
      if (uniformBuffer == null || this.iJ >= entriesPerBuffer) {
        uniformBuffer = gpuDevice.createBuffer({
          size: stride * entriesPerBuffer,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM
        });
        this.hJ.push(uniformBuffer);
        this.iJ = 0;
      }
      const offset = stride * this.iJ++;
      const values = _WebGpuResourceRepository.mK;
      values[0] = materialSid;
      values[1] = cameraSID;
      values[2] = currentPrimitiveIdx;
      values[3] = morphTargetNumber;
      values[4] = deformedVertexOffset;
      gpuDevice.queue.writeBuffer(uniformBuffer, offset, values);
      bindGroup = gpuDevice.createBindGroup({
        layout: this.kJ,
        entries: [
          {
            binding: 0,
            resource: {
              buffer: uniformBuffer,
              offset,
              size: _WebGpuResourceRepository.jJ
            }
          }
        ]
      });
      this.JJ.set(key, bindGroup);
    }
    this.LJ = bindGroup;
  }
  /**
   * Selects the draw parameters of the last setDrawParameters() call with another deformed vertex offset.
   */
  sK(deformedVertexOffset) {
    const p = this.KJ;
    this.setDrawParameters(p[0], p[1], p[2], p[3], deformedVertexOffset);
  }
  createUniformMorphOffsetsBuffer(sizeInByte) {
    const gpuDevice = this.rI.gpuDevice;
    const uniformBuffer = gpuDevice.createBuffer({
      size: sizeInByte,
      // STORAGE: also read by the vertex deformation compute shader (WebGpuVertexDeformer).
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM | GPUBufferUsage.STORAGE
    });
    this.yI = uniformBuffer;
    const uniformBufferHandle = this.aE(uniformBuffer);
    return uniformBufferHandle;
  }
  updateUniformMorphOffsetsBuffer(inputArray, elementNum) {
    const gpuDevice = this.rI.gpuDevice;
    if (this.yI == null) {
      throw new Error("Not found uniform morph buffer.");
    }
    _WebGpuResourceRepository.AI(inputArray);
    gpuDevice.queue.writeBuffer(this.yI, 0, inputArray, 0, elementNum);
  }
  createUniformMorphWeightsBuffer(sizeInByte) {
    const gpuDevice = this.rI.gpuDevice;
    const uniformBuffer = gpuDevice.createBuffer({
      size: sizeInByte,
      // STORAGE: also read by the vertex deformation compute shader (WebGpuVertexDeformer).
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM | GPUBufferUsage.STORAGE
    });
    this.zI = uniformBuffer;
    const uniformBufferHandle = this.aE(uniformBuffer);
    return uniformBufferHandle;
  }
  updateUniformMorphWeightsBuffer(inputArray, elementNum) {
    const gpuDevice = this.rI.gpuDevice;
    if (this.zI == null) {
      throw new Error("Not found uniform morph buffer.");
    }
    _WebGpuResourceRepository.AI(inputArray);
    gpuDevice.queue.writeBuffer(this.zI, 0, inputArray, 0, elementNum);
  }
  deleteUniformBuffer(uniformBufferHandle) {
    const uniformBuffer = this.sI.get(uniformBufferHandle);
    if (uniformBuffer == null) {
      return;
    }
    uniformBuffer.destroy();
    this.sI.delete(uniformBufferHandle);
  }
  /**
   * Returns a stable identifier of a GPU object for cache keys.
   */
  kK(obj) {
    let id = this.NJ.get(obj);
    if (id === void 0) {
      id = ++this.nK;
      this.NJ.set(obj, id);
    }
    return id;
  }
  /**
   * Returns the bind group layout for the given descriptor, shared by every bind group and pipeline
   * layout with the same descriptor.
   */
  DJ(key, entries) {
    let layout = this.UI.get(key);
    if (layout == null) {
      layout = this.rI.gpuDevice.createBindGroupLayout({ entries });
      this.UI.set(key, layout);
    }
    return layout;
  }
  /**
   * Returns the view of a dummy texture with the given dimension. The view is created once per texture.
   */
  xK(gpuTexture, dimension) {
    let views = this.MJ.get(gpuTexture);
    if (views == null) {
      views = /* @__PURE__ */ new Map();
      this.MJ.set(gpuTexture, views);
    }
    let view = views.get(dimension);
    if (view == null) {
      view = dimension === "2d" ? gpuTexture.createView() : gpuTexture.createView({ dimension });
      views.set(dimension, view);
    }
    return view;
  }
  /**
   * The buffer bound at group 0, binding 4: the vertices deformed by the GPU culling, or a dummy buffer without it.
   */
  CJ() {
    var _a, _b, _c;
    const deformedVerticesBuffer = (_a = this.uI) == null ? void 0 : _a.deformedVerticesBuffer;
    if (deformedVerticesBuffer != null) {
      return deformedVerticesBuffer;
    }
    (_c = this[_b = "HJ"]) != null ? _c : this[_b] = this.rI.gpuDevice.createBuffer({
      size: 32,
      usage: GPUBufferUsage.STORAGE
    });
    return this.HJ;
  }
  /**
   * Returns the group 0 bind group (storage buffer, blend shape buffer, morph uniform buffers, deformed vertices).
   * It is recreated only when one of those buffers is replaced.
   */
  yK() {
    var _a, _b;
    const buffers = this.cJ;
    if (this.oI != null && buffers[0] === this.BI && buffers[1] === this.HI && buffers[2] === this.yI && buffers[3] === this.zI && buffers[4] === this.CJ()) {
      return this.oI;
    }
    buffers[0] = this.BI;
    buffers[1] = this.HI;
    buffers[2] = this.yI;
    buffers[3] = this.zI;
    buffers[4] = this.CJ();
    const gpuDevice = this.rI.gpuDevice;
    const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const entries = [];
    const layoutEntries = [];
    let layoutKey = "";
    if (this.BI != null) {
      entries.push({ binding: 0, resource: { buffer: this.BI } });
      layoutEntries.push({ binding: 0, buffer: { type: "read-only-storage" }, visibility });
      layoutKey += "s";
    }
    let blendShapeBuffer = this.HI;
    if (blendShapeBuffer == null) {
      (_b = this[_a = "GJ"]) != null ? _b : this[_a] = gpuDevice.createBuffer({
        size: 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE
      });
      blendShapeBuffer = this.GJ;
    }
    entries.push({ binding: 1, resource: { buffer: blendShapeBuffer } });
    layoutEntries.push({ binding: 1, buffer: { type: "read-only-storage" }, visibility });
    layoutKey += "b";
    if (this.yI != null) {
      entries.push({ binding: 2, resource: { buffer: this.yI } });
      layoutEntries.push({ binding: 2, buffer: { type: "uniform" }, visibility });
      layoutKey += "o";
    }
    if (this.zI != null) {
      entries.push({ binding: 3, resource: { buffer: this.zI } });
      layoutEntries.push({ binding: 3, buffer: { type: "uniform" }, visibility });
      layoutKey += "w";
    }
    entries.push({ binding: 4, resource: { buffer: buffers[4] } });
    layoutEntries.push({ binding: 4, buffer: { type: "read-only-storage" }, visibility: GPUShaderStage.VERTEX });
    layoutKey += "d";
    layoutKey = `storage:${layoutKey}`;
    const layout = this.DJ(layoutKey, layoutEntries);
    this.oI = gpuDevice.createBindGroup({ layout, entries });
    this.EJ = layout;
    this.FJ = layoutKey;
    this.wI();
    return this.oI;
  }
  /**
   * Appends a texture binding and its sampler to `__textureSamplerBindings`.
   */
  bJ(slot, dimension, visibility, view, sampler) {
    const bindings = this.MI;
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
  zK(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap) {
    this.MI.count = 0;
    const resources = this.sI;
    const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const dummyTextures = engine.dummyTextures;
    for (const value of material._autoTextureFieldVariablesOnly.values()) {
      const info = value.info;
      if (info.semantic === "diffuseEnvTexture" || info.semantic === "specularEnvTexture" || info.semantic === "sheenEnvTexture") {
        continue;
      }
      if (!CompositionType.isTexture(info.compositionType)) {
        continue;
      }
      const slot = value.value[0];
      const texture = value.value[1];
      const sampler = value.value[2];
      let dimension = "2d";
      if (texture instanceof CubeTexture || texture instanceof RenderTargetTextureCube) {
        dimension = "cube";
      } else if (texture instanceof TextureArray || texture instanceof RenderTargetTexture2DArray) {
        dimension = "2d-array";
      }
      let gpuTextureView = resources.get(texture._textureViewResourceUid);
      if (gpuTextureView == null) {
        const dummyTexture = dimension === "cube" ? dummyTextures.dummyBlackCubeTexture : dummyTextures.dummyWhiteTexture;
        const gpuTexture = resources.get(dummyTexture._textureResourceUid);
        gpuTextureView = this.xK(gpuTexture, dimension);
      }
      if (!sampler.created) {
        sampler.create();
      }
      const gpuSampler = resources.get(sampler._samplerResourceUid);
      this.bJ(slot, dimension, visibility, gpuTextureView, gpuSampler);
    }
    const dummyCubeTexture = dummyTextures.dummyBlackCubeTexture;
    const dummyCubeTextureView = () => resources.get(dummyCubeTexture._textureViewResourceUid);
    const dummyCubeSampler = () => resources.get(dummyCubeTexture._samplerResourceUid);
    const diffuseEnvValue = material.getTextureParameter(ShaderSemantics.DiffuseEnvTexture.str);
    if (Is.exist(diffuseEnvValue)) {
      const view = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._textureViewResourceUid : -1);
      const sampler = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._samplerResourceUid : -1);
      this.bJ(
        diffuseEnvValue[0],
        "cube",
        visibility,
        view != null ? view : dummyCubeTextureView(),
        sampler != null ? sampler : dummyCubeSampler()
      );
    }
    const specularEnvValue = material.getTextureParameter(ShaderSemantics.SpecularEnvTexture.str);
    if (Is.exist(specularEnvValue)) {
      const view = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._textureViewResourceUid : -1);
      const sampler = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._samplerResourceUid : -1);
      this.bJ(
        specularEnvValue[0],
        "cube",
        visibility,
        view != null ? view : dummyCubeTextureView(),
        sampler != null ? sampler : dummyCubeSampler()
      );
    }
    const sheenEnvValue = material.getTextureParameter(ShaderSemantics.SheenEnvTexture.str);
    if (Is.exist(sheenEnvValue)) {
      const sheenSource = Is.exist(sheenCubeMap) ? sheenCubeMap : specularCubeMap;
      const view = Is.exist(sheenSource) ? resources.get(sheenSource._textureViewResourceUid) : void 0;
      const sampler = Is.exist(sheenSource) ? resources.get(sheenSource._samplerResourceUid) : void 0;
      this.bJ(
        sheenEnvValue[0],
        "cube",
        GPUShaderStage.FRAGMENT,
        view != null ? view : dummyCubeTextureView(),
        sampler != null ? sampler : dummyCubeSampler()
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
  qK(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap) {
    const storage = this.yK();
    this.zK(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap);
    const bindings = this.MI;
    let textureLayoutKey = "texture:";
    let samplerLayoutKey = "sampler:";
    let textureResourceKey = "";
    let samplerResourceKey = "";
    for (let i = 0; i < bindings.count; i++) {
      textureLayoutKey += `${bindings.slots[i]}/${bindings.dimensions[i]}/${bindings.visibilities[i]},`;
      samplerLayoutKey += `${bindings.slots[i]}/${bindings.visibilities[i]},`;
      textureResourceKey += `${this.kK(bindings.views[i])},`;
      samplerResourceKey += `${this.kK(bindings.samplers[i])},`;
    }
    const textureBindGroupKey = `${textureLayoutKey}|${textureResourceKey}`;
    let texture = this.fJ.get(textureBindGroupKey);
    const textureLayout = this.AK(textureLayoutKey);
    if (texture == null) {
      const entries = [];
      for (let i = 0; i < bindings.count; i++) {
        entries.push({ binding: bindings.slots[i], resource: bindings.views[i] });
      }
      texture = this.rI.gpuDevice.createBindGroup({ layout: textureLayout, entries });
      this.fJ.set(textureBindGroupKey, texture);
    }
    const samplerBindGroupKey = `${samplerLayoutKey}|${samplerResourceKey}`;
    let sampler = this.gJ.get(samplerBindGroupKey);
    const samplerLayout = this.BK(samplerLayoutKey);
    if (sampler == null) {
      const entries = [];
      for (let i = 0; i < bindings.count; i++) {
        entries.push({ binding: bindings.slots[i], resource: bindings.samplers[i] });
      }
      sampler = this.rI.gpuDevice.createBindGroup({ layout: samplerLayout, entries });
      this.gJ.set(samplerBindGroupKey, sampler);
    }
    const pipelineLayoutKey = `${this.FJ}#${textureLayoutKey}#${samplerLayoutKey}`;
    let pipelineLayout = this.IJ.get(pipelineLayoutKey);
    if (pipelineLayout == null) {
      pipelineLayout = this.rI.gpuDevice.createPipelineLayout({
        bindGroupLayouts: [
          this.EJ,
          textureLayout,
          samplerLayout,
          this.kJ
        ]
      });
      this.IJ.set(pipelineLayoutKey, pipelineLayout);
    }
    let result = this.OJ;
    if (result == null) {
      result = { storage, texture, sampler, pipelineLayout, pipelineLayoutKey };
      this.OJ = result;
    } else {
      result.storage = storage;
      result.texture = texture;
      result.sampler = sampler;
      result.pipelineLayout = pipelineLayout;
      result.pipelineLayoutKey = pipelineLayoutKey;
    }
    return result;
  }
  AK(layoutKey) {
    const cached = this.UI.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.MI;
    const entries = [];
    for (let i = 0; i < bindings.count; i++) {
      entries.push({
        binding: bindings.slots[i],
        texture: { viewDimension: bindings.dimensions[i] },
        visibility: bindings.visibilities[i]
      });
    }
    return this.DJ(layoutKey, entries);
  }
  BK(layoutKey) {
    const cached = this.UI.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.MI;
    const entries = [];
    for (let i = 0; i < bindings.count; i++) {
      entries.push({
        binding: bindings.slots[i],
        sampler: { type: "filtering" },
        visibility: bindings.visibilities[i]
      });
    }
    return this.DJ(layoutKey, entries);
  }
  /**
   * create a Texture
   * @param imageData
   * @param param1
   * @returns
   */
  async createTextureFromHTMLImageElement(imageData, {
    internalFormat,
    width,
    height,
    generateMipmap
  }) {
    imageData.crossOrigin = "Anonymous";
    if (!imageData.complete || imageData.naturalWidth === 0) {
      await new Promise((resolve, reject) => {
        imageData.onload = () => resolve();
        imageData.onerror = () => reject(new Error("Failed to load image"));
      });
    }
    await imageData.decode();
    const imageBitmap = await createImageBitmap(imageData);
    const textureHandle = await this.aK(width, height, internalFormat, generateMipmap, imageBitmap);
    return textureHandle;
  }
  /**
   * create CompressedTextureFromBasis
   * @param basisFile
   * @returns
   */
  createCompressedTextureFromBasis(basisFile) {
    let basisCompressionType;
    let compressionType;
    const mipmapDepth = basisFile.getNumLevels(0);
    const width = basisFile.getImageWidth(0, 0);
    const height = basisFile.getImageHeight(0, 0);
    const gpuDevice = this.rI.gpuDevice;
    const gpuAdapter = this.rI.gpuAdapter;
    const s3tc = gpuAdapter.features.has("texture-compression-bc");
    const etc2 = gpuAdapter.features.has("texture-compression-etc2");
    const astc = gpuAdapter.features.has("texture-compression-astc");
    if (s3tc) {
      basisCompressionType = BasisCompressionType.BC3;
      compressionType = "bc3-rgba-unorm";
    } else if (etc2) {
      basisCompressionType = BasisCompressionType.ETC2;
      compressionType = "etc2-rgba8unorm";
    } else if (astc) {
      basisCompressionType = BasisCompressionType.ASTC;
      compressionType = "astc-4x4-unorm";
    }
    if (!compressionType) {
      console.warn("No supported compression format found, falling back to uncompressed");
      throw new Error("No supported compression format found");
    }
    const textureDescriptor = {
      size: [width, height, 1],
      format: compressionType,
      mipLevelCount: mipmapDepth,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
    };
    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    let blockInfo = { byteSize: 16, width: 4, height: 4 };
    if (compressionType === "bc1-rgba-unorm") {
      blockInfo = { byteSize: 8, width: 4, height: 4 };
    } else if (compressionType === "bc3-rgba-unorm" || compressionType === "astc-4x4-unorm") {
      blockInfo = { byteSize: 16, width: 4, height: 4 };
    } else if (compressionType === "etc2-rgba8unorm") {
      blockInfo = { byteSize: 16, width: 4, height: 4 };
    } else if (compressionType === "etc2-rgb8unorm") {
      blockInfo = { byteSize: 8, width: 4, height: 4 };
    }
    for (let i = 0; i < mipmapDepth; i++) {
      const mipWidth = basisFile.getImageWidth(0, i);
      const mipHeight = basisFile.getImageHeight(0, i);
      const textureSource = this.decodeBasisImage(basisFile, basisCompressionType, 0, i);
      const blocksWide = Math.max(1, Math.ceil(mipWidth / blockInfo.width));
      const blocksHigh = Math.max(1, Math.ceil(mipHeight / blockInfo.height));
      const unalignedBytesPerRow = blocksWide * blockInfo.byteSize;
      const bytesPerRow = Math.ceil(unalignedBytesPerRow / 256) * 256;
      let compressedTextureData;
      const expectedDataSize = bytesPerRow * blocksHigh;
      if (bytesPerRow !== unalignedBytesPerRow || textureSource.length < expectedDataSize) {
        const paddedData = new Uint8Array(expectedDataSize);
        if (textureSource.length > 0) {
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
      _WebGpuResourceRepository.AI(compressedTextureData);
      gpuDevice.queue.writeTexture(
        {
          texture: gpuTexture,
          mipLevel: i
        },
        compressedTextureData,
        {
          offset: 0,
          bytesPerRow,
          rowsPerImage: blocksHigh
        },
        {
          width: Math.ceil(mipWidth / blockInfo.width) * blockInfo.width,
          height: Math.ceil(mipHeight / blockInfo.height) * blockInfo.height
        }
      );
    }
    const textureHandle = this.aE(gpuTexture);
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
  decodeBasisImage(basisFile, basisCompressionType, imageIndex, levelIndex) {
    const extractSize = basisFile.getImageTranscodedSizeInBytes(imageIndex, levelIndex, basisCompressionType.index);
    const textureSource = new Uint8Array(extractSize);
    if (!basisFile.transcodeImage(textureSource, imageIndex, levelIndex, basisCompressionType.index, 0, 0)) {
      Logger.default.error("failed to transcode the image.");
    }
    return textureSource;
  }
  /**
   * Create and bind compressed texture object
   * @param textureDataArray transcoded texture data for each mipmaps(levels)
   * @param compressionTextureType
   */
  async createCompressedTexture(textureDataArray, compressionTextureType) {
    const gpuDevice = this.rI.gpuDevice;
    const blockInfo = compressionTextureType.blockInfo || { byteSize: 4, width: 1, height: 1 };
    const textureDataLevel0 = textureDataArray[0];
    const textureDescriptor = {
      size: [
        Math.ceil(textureDataLevel0.width / blockInfo.width) * blockInfo.width,
        Math.ceil(textureDataLevel0.height / blockInfo.height) * blockInfo.height,
        1
      ],
      format: compressionTextureType.webgpu,
      mipLevelCount: textureDataArray.length,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
    };
    const texture = gpuDevice.createTexture(textureDescriptor);
    for (let level = 0; level < textureDataArray.length; level++) {
      const textureData = textureDataArray[level];
      const mipWidth = textureData.width;
      const mipHeight = textureData.height;
      const blocksWide = Math.max(1, Math.ceil(mipWidth / blockInfo.width));
      const blocksHigh = Math.max(1, Math.ceil(mipHeight / blockInfo.height));
      const unalignedBytesPerRow = blocksWide * blockInfo.byteSize;
      const bytesPerRow = Math.ceil(unalignedBytesPerRow / 256) * 256;
      const originalData = textureData.buffer instanceof Uint8Array ? textureData.buffer : new Uint8Array(textureData.buffer.buffer, textureData.buffer.byteOffset, textureData.buffer.byteLength);
      let compressedTextureData;
      const expectedDataSize = bytesPerRow * blocksHigh;
      if (bytesPerRow !== unalignedBytesPerRow || originalData.length < expectedDataSize) {
        const paddedData = new Uint8Array(expectedDataSize);
        if (originalData.length > 0) {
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
      _WebGpuResourceRepository.AI(compressedTextureData);
      gpuDevice.queue.writeTexture(
        {
          texture,
          mipLevel: level
        },
        compressedTextureData,
        {
          offset: 0,
          bytesPerRow,
          rowsPerImage: blocksHigh
        },
        {
          width: Math.ceil(mipWidth / blockInfo.width) * blockInfo.width,
          height: Math.ceil(mipHeight / blockInfo.height) * blockInfo.height
        }
      );
    }
    await gpuDevice.queue.onSubmittedWorkDone();
    const textureHandle = this.aE(texture);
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
    mipLevelCount
  }) {
    const gpuDevice = this.rI.gpuDevice;
    const textureDescriptor = {
      size: [width, height, 1],
      mipLevelCount,
      format: format.webgpu,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    };
    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    const textureHandle = this.aE(gpuTexture);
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
    data
  }) {
    const gpuDevice = this.rI.gpuDevice;
    const texture = this.sI.get(textureUid);
    const pixelFormat = TextureFormat.getPixelFormatFromTextureFormat(format);
    const compositionNum = PixelFormat.getCompositionNumFromPixelFormat(pixelFormat);
    const bytesPerRow = rowSizeByPixel * compositionNum * type.getSizeInBytes();
    const paddedBytesPerRow = Math.ceil(bytesPerRow / 256) * 256;
    const paddedData = new Uint8Array(paddedBytesPerRow * height);
    for (let row = 0; row < height; row++) {
      const srcOffset = row * bytesPerRow;
      const dstOffset = row * paddedBytesPerRow;
      paddedData.set(new Uint8Array(data.buffer, srcOffset, bytesPerRow), dstOffset);
    }
    const buffer = gpuDevice.createBuffer({
      size: paddedData.byteLength,
      usage: GPUBufferUsage.COPY_SRC,
      mappedAtCreation: true
    });
    new Uint8Array(buffer.getMappedRange()).set(paddedData);
    buffer.unmap();
    const commandEncoder = gpuDevice.createCommandEncoder();
    commandEncoder.copyBufferToTexture(
      {
        buffer,
        offset: 0,
        bytesPerRow: paddedBytesPerRow,
        rowsPerImage: height
      },
      {
        texture,
        mipLevel,
        origin: { x: xOffset, y: yOffset, z: 0 }
      },
      {
        width,
        height,
        depthOrArrayLayers: 1
      }
    );
    const commandBuffer = commandEncoder.finish();
    gpuDevice.queue.submit([commandBuffer]);
    try {
      await gpuDevice.queue.onSubmittedWorkDone();
    } catch (e) {
      Logger.default.error(e);
    }
  }
  async aK(width, height, internalFormat, generateMipmap, imageData) {
    const gpuDevice = this.rI.gpuDevice;
    const textureDescriptor = {
      size: [width, height, 1],
      format: internalFormat.webgpu,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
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
    const textureHandle = this.aE(gpuTexture);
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
    format
  }) {
    const gpuDevice = this.rI.gpuDevice;
    const textureDescriptor = {
      size: [width, height, 1],
      format: format.webgpu,
      mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    };
    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    const textureHandle = this.aE(gpuTexture);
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
    arrayLength
  }) {
    const gpuDevice = this.rI.gpuDevice;
    const textureDescriptor = {
      dimension: "2d",
      size: [width, height, arrayLength],
      format: internalFormat.webgpu,
      mipLevelCount: 1,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    };
    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    const textureHandle = this.aE(gpuTexture);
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
    format
  }) {
    const gpuDevice = this.rI.gpuDevice;
    const textureDescriptor = {
      dimension: "2d",
      size: [width, height, 6],
      format: format.webgpu,
      mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    };
    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    const textureHandle = this.aE(gpuTexture);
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
  createRenderBuffer(width, height, internalFormat, isMSAA, sampleCountMSAA) {
    const gpuDevice = this.rI.gpuDevice;
    const textureDescriptor = {
      size: [width, height, 1],
      format: internalFormat.webgpu,
      sampleCount: isMSAA ? sampleCountMSAA : 1,
      usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT
    };
    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    const textureHandle = this.aE(gpuTexture);
    return textureHandle;
  }
  /**
   * delete a RenderBuffer
   * @param renderBufferUid
   */
  deleteRenderBuffer(renderBufferUid) {
    this.flush();
    this.clearCache();
    const texture = this.sI.get(renderBufferUid);
    if (texture != null) {
      texture.destroy();
      this.sI.delete(renderBufferUid);
    }
  }
  /**
   * copy Texture Data
   * @param fromTexture
   * @param toTexture
   */
  copyTextureData(fromTexture, toTexture) {
    const from = this.sI.get(fromTexture);
    const to = this.sI.get(toTexture);
    this.KI();
    this.xI.copyTextureToTexture(
      {
        texture: from
      },
      {
        texture: to
      },
      [to.width, to.height, 1]
    );
  }
  isMippmappedTexture(textureHandle) {
    const texture = this.sI.get(textureHandle);
    if (texture.mipLevelCount > 1) {
      return true;
    }
    return false;
  }
  duplicateTextureAsMipmapped(fromTexture) {
    const gpuDevice = this.rI.gpuDevice;
    const texture = this.sI.get(fromTexture);
    const textureDescriptor = {
      size: {
        width: texture.width,
        height: texture.height,
        depthOrArrayLayers: texture.depthOrArrayLayers
      },
      mipLevelCount: Math.floor(Math.log2(Math.max(texture.width, texture.height))) + 1,
      format: texture.format,
      usage: texture.usage
    };
    const newTexture = gpuDevice.createTexture(textureDescriptor);
    this.KI();
    this.xI.copyTextureToTexture(
      { texture },
      { texture: newTexture },
      { width: texture.width, height: texture.height, depthOrArrayLayers: 1 }
    );
    const textureHandle = this.aE(newTexture);
    const textureViewHandle = this.aE(newTexture.createView());
    return [textureHandle, textureViewHandle];
  }
  /**
   * attach the DepthBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param renderable a DepthBuffer
   */
  attachDepthBufferToFrameBufferObject(_framebuffer, _renderable) {
  }
  /**
   * attach the StencilBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param renderable a StencilBuffer
   */
  attachStencilBufferToFrameBufferObject(_framebuffer, _renderable) {
  }
  /**
   * attach the depthStencilBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param renderable a depthStencilBuffer
   */
  attachDepthStencilBufferToFrameBufferObject(_framebuffer, _renderable) {
  }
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
  deleteFrameBufferObject(_frameBufferObjectHandle) {
  }
  /**
   * attach the ColorBuffer to the FrameBufferObject
   * @param framebuffer a Framebuffer
   * @param attachmentIndex a attachment index
   * @param renderable a ColorBuffer
   */
  attachColorBufferToFrameBufferObject(_framebuffer, _attachmentIndex, _renderable) {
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
  attachColorBufferLayerToFrameBufferObject(_framebuffer, _attachmentIndex, _renderable, _layerIndex, _mipLevel) {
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
  attachColorBufferCubeToFrameBufferObject(_framebuffer, _attachmentIndex, _faceIndex, _mipLevel, _renderable) {
  }
  /**
   * Creates a 2D texture view from a texture resource.
   * This view can be used for sampling the texture in shaders.
   *
   * @param textureHandle - Handle to the source texture
   * @returns Handle to the created texture view
   */
  createTextureView2d(textureHandle) {
    const texture = this.sI.get(textureHandle);
    const textureView = texture.createView();
    const textureViewHandle = this.aE(textureView);
    return textureViewHandle;
  }
  /**
   * Creates a texture view suitable for use as a render target.
   * This view targets only the base mip level and first array layer.
   *
   * @param textureHandle - Handle to the source texture
   * @returns Handle to the created render target texture view
   */
  createTextureViewAsRenderTarget(textureHandle) {
    const texture = this.sI.get(textureHandle);
    const textureView = texture.createView({
      baseMipLevel: 0,
      mipLevelCount: 1,
      arrayLayerCount: 1
    });
    const textureViewHandle = this.aE(textureView);
    return textureViewHandle;
  }
  /**
   * Creates a cube texture view from a cube texture resource.
   * This view exposes all 6 faces of the cube texture for sampling.
   *
   * @param textureHandle - Handle to the source cube texture
   * @returns Handle to the created cube texture view
   */
  createTextureViewCube(textureHandle) {
    const texture = this.sI.get(textureHandle);
    const textureView = texture.createView({ dimension: "cube" });
    const textureViewHandle = this.aE(textureView);
    return textureViewHandle;
  }
  createTextureView2dArray(textureHandle, arrayLayerCount) {
    const texture = this.sI.get(textureHandle);
    const textureView = texture.createView({
      dimension: "2d-array",
      baseArrayLayer: 0,
      arrayLayerCount
    });
    const textureViewHandle = this.aE(textureView);
    return textureViewHandle;
  }
  createTextureView2dArrayAsRenderTarget(textureHandle, arrayIdx, mipLevel) {
    const texture = this.sI.get(textureHandle);
    const textureView = texture.createView({
      dimension: "2d",
      arrayLayerCount: 1,
      baseArrayLayer: arrayIdx,
      baseMipLevel: mipLevel,
      mipLevelCount: 1,
      aspect: "all"
    });
    const textureViewHandle = this.aE(textureView);
    return textureViewHandle;
  }
  createCubeTextureViewAsRenderTarget(textureHandle, faceIdx, mipLevel) {
    const texture = this.sI.get(textureHandle);
    const textureView = texture.createView({
      dimension: "2d",
      arrayLayerCount: 1,
      baseArrayLayer: faceIdx,
      baseMipLevel: mipLevel,
      mipLevelCount: 1,
      aspect: "all"
    });
    const textureViewHandle = this.aE(textureView);
    return textureViewHandle;
  }
  deleteTexture(textureHandle) {
    this.flush();
    this.clearCache();
    const texture = this.sI.get(textureHandle);
    if (texture == null) {
      return;
    }
    this.RI.delete(texture);
    this.FI.delete(texture);
    this.GI.delete(texture);
    texture.destroy();
    this.sI.delete(textureHandle);
  }
  /**
   * Recreates the system depth texture with the current canvas dimensions.
   * This is called when the canvas is resized or initialized.
   */
  recreateSystemDepthTexture() {
    const gpuDevice = this.rI.gpuDevice;
    const canvas = this.rI.canvas;
    if (this.JI != null) {
      this.JI.destroy();
    }
    this.XI = void 0;
    if (canvas.width <= 0 || canvas.height <= 0) {
      Logger.default.warn("Skip recreating system depth texture because the canvas size is zero.");
      return;
    }
    this.JI = gpuDevice.createTexture({
      size: [canvas.width, canvas.height],
      format: DEFAULT_DEPTH_FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT
    });
    this.CI = this.JI.createView();
  }
  /**
   * Resizes the canvas and recreates the system depth texture.
   * This method should be called when the window or viewport size changes.
   *
   * @param width - New canvas width in pixels
   * @param height - New canvas height in pixels
   */
  resizeCanvas(width, height) {
    if (width <= 0 || height <= 0) {
      Logger.default.warn("Skip resizing WebGPU canvas because width or height is zero.");
      return;
    }
    const canvas = this.rI.canvas;
    canvas.width = width;
    canvas.height = height;
    this.recreateSystemDepthTexture();
  }
  /**
   * Sets the viewport for rendering (currently not implemented in WebGPU version).
   *
   * @param viewport - Optional viewport rectangle (x, y, width, height)
   */
  setViewport(_engine, _viewport) {
  }
  /**
   * Checks if the implementation supports multi-view VR rendering.
   *
   * @returns Always false for WebGPU implementation (not yet supported)
   */
  isSupportMultiViewVRRendering() {
    return false;
  }
};
_WebGpuResourceRepository.lK = 1024;
/** The byte size of UniformDrawParameters (prerequisites.wgsl). */
_WebGpuResourceRepository.jJ = 32;
_WebGpuResourceRepository.mK = new Uint32Array(_WebGpuResourceRepository.jJ / 4);
/**
 * Vertex formats that normalize integer data to floats inside the GPU.
 * WebGPU only provides these formats for two or four components.
 */
_WebGpuResourceRepository.oK = /* @__PURE__ */ new Set([
  "unorm8x2",
  "unorm8x4",
  "snorm8x2",
  "snorm8x4",
  "unorm16x2",
  "unorm16x4",
  "snorm16x2",
  "snorm16x4"
]);
var WebGpuResourceRepository = _WebGpuResourceRepository;
export {
  WebGpuResourceRepository
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdwdS9XZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCBIRFJJbWFnZSBmcm9tICcuLi8uLi92ZW5kb3IvaGRycG5nLmpzJztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hSZW5kZXJlckNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgQ29uZmlnIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb3JlL0NvbmZpZyc7XG5pbXBvcnQgeyBFbnRpdHlSZXBvc2l0b3J5IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb3JlL0VudGl0eVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgQWxwaGFNb2RlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9BbHBoYU1vZGUnO1xuaW1wb3J0IHsgQmFzaXNDb21wcmVzc2lvblR5cGUsIHR5cGUgQmFzaXNDb21wcmVzc2lvblR5cGVFbnVtIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9CYXNpc0NvbXByZXNzaW9uVHlwZSc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlLCB0eXBlIENvbXBvbmVudFR5cGVFbnVtIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB0eXBlIHsgQ29tcHJlc3Npb25UZXh0dXJlVHlwZUVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXByZXNzaW9uVGV4dHVyZVR5cGUnO1xuaW1wb3J0IHsgSGRyaUZvcm1hdCwgdHlwZSBIZHJpRm9ybWF0RW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvSGRyaUZvcm1hdCc7XG5pbXBvcnQgeyBQaXhlbEZvcm1hdCwgdHlwZSBQaXhlbEZvcm1hdEVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1BpeGVsRm9ybWF0JztcbmltcG9ydCB7IFNoYWRlclNlbWFudGljcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzJztcbmltcG9ydCB7IFRleHR1cmVGb3JtYXQsIHR5cGUgVGV4dHVyZUZvcm1hdEVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1RleHR1cmVGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciwgdHlwZSBUZXh0dXJlUGFyYW1ldGVyRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgeyBWZXJ0ZXhBdHRyaWJ1dGUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1ZlcnRleEF0dHJpYnV0ZSc7XG5pbXBvcnQgdHlwZSB7IE1lc2ggfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHR5cGUgeyBWZWN0b3I0IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHR5cGUgeyBBY2Nlc3NvciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWVtb3J5L0FjY2Vzc29yJztcbmltcG9ydCB0eXBlIHsgQnVmZmVyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tZW1vcnkvQnVmZmVyJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgTWlzY1V0aWwgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21pc2MvTWlzY1V0aWwnO1xuaW1wb3J0IHsgY29udmVydEhkcnBuZ1JnYjlFNVRvTmF0aXZlLCBkZWNvZGVQbmdUb1JnYmE4IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9taXNjL1BuZ0RlY29kZXInO1xuaW1wb3J0IHtcbiAgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnksXG4gIHR5cGUgRGlyZWN0VGV4dHVyZURhdGEsXG4gIHR5cGUgSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LFxuICB0eXBlIEltYWdlQml0bWFwRGF0YSxcbn0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEZyYW1lQnVmZmVyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9GcmFtZUJ1ZmZlcic7XG5pbXBvcnQgeyBzdWJ0cmFjdEJ5dGVSYW5nZXMgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3JlbmRlcmVyL2xpZ2h0Q2x1c3Rlci9MaWdodENsdXN0ZXJMYXlvdXQnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9BYnN0cmFjdFRleHR1cmUnO1xuaW1wb3J0IHsgQ3ViZVRleHR1cmUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3RleHR1cmVzL0N1YmVUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgSVJlbmRlcmFibGUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3RleHR1cmVzL0lSZW5kZXJhYmxlJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyQnVmZmVyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9SZW5kZXJCdWZmZXInO1xuaW1wb3J0IHsgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXkgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3RleHR1cmVzL1JlbmRlclRhcmdldFRleHR1cmUyREFycmF5JztcbmltcG9ydCB7IFJlbmRlclRhcmdldFRleHR1cmVDdWJlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9SZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSc7XG5pbXBvcnQgeyBTYW1wbGVyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB7IFRleHR1cmVBcnJheSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvVGV4dHVyZUFycmF5JztcbmltcG9ydCB0eXBlIHsgQmFzaXNGaWxlIH0gZnJvbSAnLi4vdHlwZXMvQmFzaXNUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgQ291bnQsIEluZGV4LCBTaXplLCBUeXBlZEFycmF5LCBXZWJHTFJlc291cmNlSGFuZGxlLCBXZWJHUFVSZXNvdXJjZUhhbmRsZSB9IGZyb20gJy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB0eXBlIHsgVGV4dHVyZURhdGEsIFZlcnRleEhhbmRsZXMgfSBmcm9tICcuLi93ZWJnbC9XZWJHTFJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBwYWNrUmdiYVJvd3NGb3JVcGxvYWQgfSBmcm9tICcuL3BhY2tSZ2JhUm93c0ZvclVwbG9hZCc7XG5pbXBvcnQgeyBXZWJHcHVCdWZmZXJBcmVuYSwgdHlwZSBXZWJHcHVCdWZmZXJSYW5nZSB9IGZyb20gJy4vV2ViR3B1QnVmZmVyQXJlbmEnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVEZXZpY2VXcmFwcGVyIH0gZnJvbSAnLi9XZWJHcHVEZXZpY2VXcmFwcGVyJztcbmltcG9ydCB7IHR5cGUgR3B1Q3VsbGVkRHJhdywgV2ViR3B1R3B1Q3VsbGluZyB9IGZyb20gJy4vV2ViR3B1R3B1Q3VsbGluZyc7XG5pbXBvcnQgeyBXZWJHcHVHcHVUaW1lciB9IGZyb20gJy4vV2ViR3B1R3B1VGltZXInO1xuXG5leHBvcnQgdHlwZSBXZWJHcHVSZXNvdXJjZSA9XG4gIHwgR1BVVGV4dHVyZVxuICB8IEdQVUJ1ZmZlclxuICB8IEdQVVNhbXBsZXJcbiAgfCBHUFVUZXh0dXJlVmlld1xuICB8IEdQVUJ1ZmZlckJpbmRpbmdcbiAgfCBHUFVSZW5kZXJQaXBlbGluZVxuICB8IEdQVUNvbXB1dGVQaXBlbGluZVxuICB8IEdQVUJpbmRHcm91cExheW91dFxuICB8IEdQVUJpbmRHcm91cFxuICB8IEdQVVNoYWRlck1vZHVsZVxuICB8IEdQVUNvbW1hbmRFbmNvZGVyXG4gIHwgR1BVQ29tcHV0ZVBhc3NFbmNvZGVyXG4gIHwgR1BVUmVuZGVyUGFzc0VuY29kZXJcbiAgfCBHUFVDb21wdXRlUGlwZWxpbmVcbiAgfCBHUFVSZW5kZXJQaXBlbGluZVxuICB8IEdQVVF1ZXJ5U2V0XG4gIHwgb2JqZWN0O1xuXG50eXBlIFJlbmRlclBpcGVsaW5lSWQgPSBzdHJpbmc7XG5cbmNvbnN0IF9JQkxfRElGRlVTRV9DVUJFX1RFWFRVUkVfQklORElOR19TTE9UID0gMTY7XG5jb25zdCBfSUJMX1NQRUNVTEFSX0NVQkVfVEVYVFVSRV9CSU5ESU5HX1NMT1QgPSAxNztcbmNvbnN0IERFRkFVTFRfREVQVEhfRk9STUFUID0gJ2RlcHRoMzJmbG9hdCcgYXMgR1BVVGV4dHVyZUZvcm1hdDtcblxuLy8gS2luZHMgb2YgYXR0YWNobWVudCBzZXRzIGEgcmVuZGVyIHBhc3MgZW5jb2RlciBjYW4gdGFyZ2V0LiBSZW5kZXIgcGFzc2VzIGFyZSBtZXJnZWQgaW50byBhblxuLy8gb3BlbiBlbmNvZGVyIG9ubHkgd2hlbiBib3RoIHRoZSBraW5kIGFuZCBldmVyeSBhdHRhY2htZW50IHZpZXcgbWF0Y2guXG5jb25zdCBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FID0gMDsgLy8gbm90IG1lcmdlYWJsZSAoZS5nLiBXZWJYUiBzdWItaW1hZ2VzLCBleHRlcm5hbCByZW5kZXJpbmcpXG5jb25zdCBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9NU0FBX1JFU09MVkUgPSAxO1xuY29uc3QgUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfRlJBTUVCVUZGRVIgPSAyO1xuY29uc3QgUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfQ0FOVkFTID0gMztcblxuLyoqIEJpbmRpbmdzIGNvbGxlY3RlZCBmb3IgdGhlIHRleHR1cmUgKGdyb3VwIDEpIGFuZCBzYW1wbGVyIChncm91cCAyKSBiaW5kIGdyb3VwcyBvZiBhIGRyYXcuICovXG50eXBlIFRleHR1cmVTYW1wbGVyQmluZGluZ3MgPSB7XG4gIGNvdW50OiBudW1iZXI7XG4gIHNsb3RzOiBudW1iZXJbXTtcbiAgZGltZW5zaW9uczogR1BVVGV4dHVyZVZpZXdEaW1lbnNpb25bXTtcbiAgdmlzaWJpbGl0aWVzOiBudW1iZXJbXTtcbiAgdmlld3M6IEdQVVRleHR1cmVWaWV3W107XG4gIHNhbXBsZXJzOiBHUFVTYW1wbGVyW107XG59O1xuXG4vKiogQmluZCBncm91cHMgYW5kIHRoZWlyIGxheW91dHMgdXNlZCBieSBhIGRyYXcsIHNoYXJlZCBieSBldmVyeSBkcmF3IHdpdGggdGhlIHNhbWUgY29udGVudC4gKi9cbnR5cGUgRHJhd0JpbmRHcm91cHMgPSB7XG4gIHN0b3JhZ2U6IEdQVUJpbmRHcm91cDtcbiAgdGV4dHVyZTogR1BVQmluZEdyb3VwO1xuICBzYW1wbGVyOiBHUFVCaW5kR3JvdXA7XG4gIHBpcGVsaW5lTGF5b3V0OiBHUFVQaXBlbGluZUxheW91dDtcbiAgcGlwZWxpbmVMYXlvdXRLZXk6IHN0cmluZztcbn07XG5cbi8qKlxuICogV2ViR1BVIFJlc291cmNlIFJlcG9zaXRvcnkgdGhhdCBtYW5hZ2VzIFdlYkdQVSByZXNvdXJjZXMgYW5kIHByb3ZpZGVzIHJlbmRlcmluZyBmdW5jdGlvbmFsaXR5LlxuICogVGhpcyBjbGFzcyBzZXJ2ZXMgYXMgYSBjZW50cmFsIGh1YiBmb3IgY3JlYXRpbmcsIG1hbmFnaW5nLCBhbmQgdXRpbGl6aW5nIFdlYkdQVSByZXNvdXJjZXNcbiAqIHN1Y2ggYXMgdGV4dHVyZXMsIGJ1ZmZlcnMsIHBpcGVsaW5lcywgYW5kIHJlbmRlciBwYXNzZXMuXG4gKlxuICogQGV4dGVuZHMgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnlcbiAqIEBpbXBsZW1lbnRzIElDR0FQSVJlc291cmNlUmVwb3NpdG9yeVxuICovXG5leHBvcnQgY2xhc3MgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5IGV4dGVuZHMgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgaW1wbGVtZW50cyBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkge1xuICBwcml2YXRlIF9fd2ViR3B1UmVzb3VyY2VzOiBNYXA8V2ViR0xSZXNvdXJjZUhhbmRsZSwgV2ViR3B1UmVzb3VyY2U+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fcmVzb3VyY2VDb3VudGVyOiBudW1iZXIgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgcHJpdmF0ZSBfX3dlYkdwdURldmljZVdyYXBwZXI/OiBXZWJHcHVEZXZpY2VXcmFwcGVyO1xuICBwcml2YXRlIF9fc3RvcmFnZUJ1ZmZlcj86IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3N0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyPzogR1BVQnVmZmVyO1xuICAvLyBCaW5kIGdyb3VwcyBhbmQgcGlwZWxpbmVzIGFyZSBjYWNoZWQgaW5kZXBlbmRlbnRseSBvZiBlYWNoIG90aGVyOlxuICAvLyAtIEJpbmQgZ3JvdXAgbGF5b3V0cyBhbmQgcGlwZWxpbmUgbGF5b3V0cyBhcmUga2V5ZWQgYnkgdGhlaXIgZGVzY3JpcHRvcnMsIHNvIGV2ZXJ5IHBpcGVsaW5lIGFuZFxuICAvLyAgIGJpbmQgZ3JvdXAgd2l0aCB0aGUgc2FtZSBsYXlvdXQgc2hhcmVzIG9uZSBvYmplY3QuXG4gIC8vIC0gQmluZCBncm91cHMgYXJlIGtleWVkIGJ5IHRoZWlyIGxheW91dCBhbmQgdGhlIHJlc291cmNlcyB0aGV5IGJpbmQsIHNvIGRyYXdzIGJpbmRpbmcgdGhlIHNhbWVcbiAgLy8gICByZXNvdXJjZXMgc2hhcmUgb25lIGJpbmQgZ3JvdXAgcmVnYXJkbGVzcyBvZiB0aGUgcGlwZWxpbmUsIG1hdGVyaWFsIG9yIHJlbmRlciBwYXNzLiBTaGFyaW5nIGxldHNcbiAgLy8gICBkcmF3KCkgc2tpcCBhIHNldEJpbmRHcm91cCgpIHRoYXQgd291bGQgcmViaW5kIHRoZSBzYW1lIGdyb3VwLCB3aGljaCBpcyBvdGhlcndpc2UgcmVwbGF5ZWQgYnkgdGhlXG4gIC8vICAgYnJvd3NlcidzIEdQVSBwcm9jZXNzIGZvciBldmVyeSBkcmF3IG9mIGEgcmVuZGVyIGJ1bmRsZSBvbiBldmVyeSBmcmFtZS5cbiAgLy8gLSBQaXBlbGluZXMgYXJlIGtleWVkIGJ5IHRoZWlyIHJlbmRlciBzdGF0ZSBhbmQgcGlwZWxpbmUgbGF5b3V0LCBzbyByZWNyZWF0aW5nIGEgcGlwZWxpbmUgZG9lcyBub3RcbiAgLy8gICByZWNyZWF0ZSBiaW5kIGdyb3VwcyBhbmQgdmljZSB2ZXJzYS5cbiAgLyoqIEdyb3VwIDA6IHRoZSBzdG9yYWdlIGJ1ZmZlciwgdGhlIGJsZW5kIHNoYXBlIGJ1ZmZlciBhbmQgdGhlIG1vcnBoIHVuaWZvcm0gYnVmZmVycy4gKi9cbiAgcHJpdmF0ZSBfX2JpbmRHcm91cFN0b3JhZ2VCdWZmZXI/OiBHUFVCaW5kR3JvdXA7XG4gIHByaXZhdGUgX19iaW5kR3JvdXBMYXlvdXRTdG9yYWdlQnVmZmVyPzogR1BVQmluZEdyb3VwTGF5b3V0O1xuICBwcml2YXRlIF9fYmluZEdyb3VwTGF5b3V0S2V5U3RvcmFnZUJ1ZmZlciA9ICcnO1xuICAvKiogVGhlIGJ1ZmZlcnMgYm91bmQgYnkgYF9fYmluZEdyb3VwU3RvcmFnZUJ1ZmZlcmAsIHVzZWQgdG8gZGV0ZWN0IHdoZW4gaXQgbXVzdCBiZSByZWNyZWF0ZWQuICovXG4gIHByaXZhdGUgX19zdG9yYWdlQmluZEdyb3VwQnVmZmVyczogKEdQVUJ1ZmZlciB8IHVuZGVmaW5lZClbXSA9IFtdO1xuICAvKiogQm91bmQgdG8gdGhlIGJsZW5kIHNoYXBlIHNsb3Qgb2YgZ3JvdXAgMCB3aGVuIHRoZXJlIGlzIG5vIGJsZW5kIHNoYXBlIGJ1ZmZlci4gKi9cbiAgcHJpdmF0ZSBfX2R1bW15QmxlbmRTaGFwZUJ1ZmZlcj86IEdQVUJ1ZmZlcjtcbiAgLyoqIEJvdW5kIGF0IGdyb3VwIDAsIGJpbmRpbmcgNCB3aGlsZSB0aGUgR1BVIGN1bGxpbmcgKGFuZCBpdHMgZGVmb3JtZWQgdmVydGV4IGJ1ZmZlcikgZG9lcyBub3QgZXhpc3QuICovXG4gIHByaXZhdGUgX19kdW1teURlZm9ybWVkVmVydGljZXNCdWZmZXI/OiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX193ZWJHcHVSZW5kZXJQaXBlbGluZU1hcDogTWFwPFJlbmRlclBpcGVsaW5lSWQsIEdQVVJlbmRlclBpcGVsaW5lPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX21hdGVyaWFsU3RhdGVWZXJzaW9uTWFwOiBNYXA8UmVuZGVyUGlwZWxpbmVJZCwgbnVtYmVyPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX2JpbmRHcm91cExheW91dENhY2hlOiBNYXA8c3RyaW5nLCBHUFVCaW5kR3JvdXBMYXlvdXQ+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fcGlwZWxpbmVMYXlvdXRDYWNoZTogTWFwPHN0cmluZywgR1BVUGlwZWxpbmVMYXlvdXQ+ID0gbmV3IE1hcCgpO1xuICAvKiogR3JvdXAgMSAodGV4dHVyZXMpLCBrZXllZCBieSBsYXlvdXQgYW5kIGJvdW5kIHRleHR1cmUgdmlld3MuICovXG4gIHByaXZhdGUgX190ZXh0dXJlQmluZEdyb3VwQ2FjaGU6IE1hcDxzdHJpbmcsIEdQVUJpbmRHcm91cD4gPSBuZXcgTWFwKCk7XG4gIC8qKiBHcm91cCAyIChzYW1wbGVycyksIGtleWVkIGJ5IGxheW91dCBhbmQgYm91bmQgc2FtcGxlcnMuICovXG4gIHByaXZhdGUgX19zYW1wbGVyQmluZEdyb3VwQ2FjaGU6IE1hcDxzdHJpbmcsIEdQVUJpbmRHcm91cD4gPSBuZXcgTWFwKCk7XG4gIC8qKiBHcm91cCAzIChkcmF3IHBhcmFtZXRlcnMpLCBrZXllZCBieSB0aGUgcGFyYW1ldGVyIHZhbHVlcy4gVGhlIHVuaWZvcm0gYnVmZmVycyBhcmUgaW1tdXRhYmxlLiAqL1xuICBwcml2YXRlIF9fZHJhd1BhcmFtZXRlcnNCaW5kR3JvdXBDYWNoZTogTWFwPHN0cmluZywgR1BVQmluZEdyb3VwPiA9IG5ldyBNYXAoKTtcbiAgLyoqXG4gICAqIFVuaWZvcm0gYnVmZmVycyBob2xkaW5nIHRoZSBkcmF3IHBhcmFtZXRlcnMuIEVhY2ggYnVmZmVyIGhvbGRzIG1hbnkgZW50cmllcyBhdCB0aGUgdW5pZm9ybSBvZmZzZXRcbiAgICogYWxpZ25tZW50OiB0aGUgYnJvd3NlcidzIEdQVSBwcm9jZXNzIGFuZCB0aGUgZHJpdmVyIHRyYWNrIGV2ZXJ5IGRpc3RpbmN0IGJ1ZmZlciByZWZlcmVuY2VkIGJ5IGFcbiAgICogZnJhbWUsIHNvIG9uZSBzbWFsbCBidWZmZXIgcGVyIGVudHJ5IGNvc3RzIG11Y2ggbW9yZSB0aGFuIG9mZnNldHMgaW50byBhIGZldyBsYXJnZSBidWZmZXJzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2RyYXdQYXJhbWV0ZXJzQnVmZmVyczogR1BVQnVmZmVyW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2RyYXdQYXJhbWV0ZXJzRW50cnlDb3VudEluTGFzdEJ1ZmZlciA9IDA7XG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fZHJhd1BhcmFtZXRlcnNFbnRyaWVzUGVyQnVmZmVyID0gMTAyNDtcbiAgLyoqIFRoZSBieXRlIHNpemUgb2YgVW5pZm9ybURyYXdQYXJhbWV0ZXJzIChwcmVyZXF1aXNpdGVzLndnc2wpLiAqL1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX2RyYXdQYXJhbWV0ZXJzQnl0ZVNpemUgPSAzMjtcbiAgcHJpdmF0ZSBzdGF0aWMgX19kcmF3UGFyYW1ldGVyc1ZhbHVlcyA9IG5ldyBVaW50MzJBcnJheShXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX19kcmF3UGFyYW1ldGVyc0J5dGVTaXplIC8gNCk7XG4gIC8qKiBUaGUgYXJndW1lbnRzIG9mIHRoZSBsYXN0IHNldERyYXdQYXJhbWV0ZXJzKCkgY2FsbCAod2l0aG91dCB0aGUgZGVmb3JtZWQgdmVydGV4IG9mZnNldCkuICovXG4gIHByaXZhdGUgX19sYXN0RHJhd1BhcmFtZXRlcnMgPSBbMCwgMCwgMCwgMF07XG4gIHByaXZhdGUgX19iaW5kR3JvdXBMYXlvdXRVbmlmb3JtRHJhd1BhcmFtZXRlcnM/OiBHUFVCaW5kR3JvdXBMYXlvdXQ7XG4gIC8qKiBUaGUgZ3JvdXAgMyBiaW5kIGdyb3VwIHNlbGVjdGVkIGJ5IHNldERyYXdQYXJhbWV0ZXJzKCkgZm9yIHRoZSBuZXh0IGRyYXcoKS4gKi9cbiAgcHJpdmF0ZSBfX2N1cnJlbnREcmF3UGFyYW1ldGVyc0JpbmRHcm91cD86IEdQVUJpbmRHcm91cDtcbiAgLyoqIFZpZXdzIGNyZWF0ZWQgZm9yIGR1bW15IHRleHR1cmVzIHdoZW4gYSB0ZXh0dXJlIGhhcyBubyB2aWV3IHlldCwgYnkgdGV4dHVyZSBhbmQgZGltZW5zaW9uLiAqL1xuICBwcml2YXRlIF9fZHVtbXlUZXh0dXJlVmlld3M6IFdlYWtNYXA8R1BVVGV4dHVyZSwgTWFwPEdQVVRleHR1cmVWaWV3RGltZW5zaW9uLCBHUFVUZXh0dXJlVmlldz4+ID0gbmV3IFdlYWtNYXAoKTtcbiAgLyoqIElkZW50aWZpZXJzIG9mIEdQVSBvYmplY3RzIHVzZWQgdG8gYnVpbGQgY2FjaGUga2V5cy4gKi9cbiAgcHJpdmF0ZSBfX2dwdU9iamVjdElkczogV2Vha01hcDxvYmplY3QsIG51bWJlcj4gPSBuZXcgV2Vha01hcCgpO1xuICBwcml2YXRlIF9fZ3B1T2JqZWN0SWRDb3VudCA9IDA7XG4gIHByaXZhdGUgX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzOiBUZXh0dXJlU2FtcGxlckJpbmRpbmdzID0ge1xuICAgIGNvdW50OiAwLFxuICAgIHNsb3RzOiBbXSxcbiAgICBkaW1lbnNpb25zOiBbXSxcbiAgICB2aXNpYmlsaXRpZXM6IFtdLFxuICAgIHZpZXdzOiBbXSxcbiAgICBzYW1wbGVyczogW10sXG4gIH07XG4gIHByaXZhdGUgX19kcmF3QmluZEdyb3VwczogRHJhd0JpbmRHcm91cHMgfCB1bmRlZmluZWQ7XG4gIC8qKiBTdGF0ZSBsYXN0IHJlY29yZGVkIGludG8gdGhlIGN1cnJlbnQgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyLCB1c2VkIHRvIHNraXAgcmVkdW5kYW50IGNvbW1hbmRzLiAqL1xuICBwcml2YXRlIF9fYnVuZGxlUGlwZWxpbmU/OiBHUFVSZW5kZXJQaXBlbGluZTtcbiAgcHJpdmF0ZSBfX2J1bmRsZUJpbmRHcm91cHM6IChHUFVCaW5kR3JvdXAgfCB1bmRlZmluZWQpW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2J1bmRsZVZlcnRleEJ1ZmZlcnM6ICh7IGJ1ZmZlcjogR1BVQnVmZmVyOyBvZmZzZXQ6IG51bWJlcjsgc2l6ZTogbnVtYmVyIH0gfCB1bmRlZmluZWQpW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2J1bmRsZUluZGV4QnVmZmVyPzogV2ViR3B1QnVmZmVyUmFuZ2U7XG4gIC8qKlxuICAgKiBWZXJ0ZXggYW5kIGluZGV4IGRhdGEgb2YgYWxsIHByaW1pdGl2ZXMgKGFuZCB0aGUgcGVyLW1lc2ggaW5zdGFuY2UgYnVmZmVycyksIHBhY2tlZCBpbnRvIGEgZmV3XG4gICAqIGxhcmdlIEdQVSBidWZmZXJzLiBFYWNoIGhhbmRsZSBtYXBzIHRvIGEgcmFuZ2Ugb2Ygb25lIG9mIHRoZW0uXG4gICAqL1xuICBwcml2YXRlIF9fdmVydGV4QnVmZmVyQXJlbmE/OiBXZWJHcHVCdWZmZXJBcmVuYTtcbiAgcHJpdmF0ZSBfX3ZlcnRleEJ1ZmZlclJhbmdlczogTWFwPFdlYkdQVVJlc291cmNlSGFuZGxlLCBXZWJHcHVCdWZmZXJSYW5nZT4gPSBuZXcgTWFwKCk7XG4gIC8qKiBNZWFzdXJlcyB0aGUgR1BVIHRpbWUgb2YgZnJhbWVzOyBjcmVhdGVkIG9uIGZpcnN0IHVzZSAoc2VlIEVuZ2luZS5ncHVUaW1lckVuYWJsZWQpLiAqL1xuICBwcml2YXRlIF9fZ3B1VGltZXI/OiBXZWJHcHVHcHVUaW1lcjtcbiAgcHJpdmF0ZSBfX2J1bmRsZUluZGV4Rm9ybWF0PzogR1BVSW5kZXhGb3JtYXQ7XG4gIHByaXZhdGUgX19jb21tYW5kRW5jb2Rlcj86IEdQVUNvbW1hbmRFbmNvZGVyO1xuICAvKiogQ2FjaGVkIGBncHVEZXZpY2UucXVldWVgIChbU2FtZU9iamVjdF0pLCByZWFkIG9uIGV2ZXJ5IGZyYW1lIGJ5IGZsdXNoKCkuICovXG4gIHByaXZhdGUgX19ncHVRdWV1ZT86IEdQVVF1ZXVlO1xuICBwcml2YXRlIF9fcmVuZGVyQnVuZGxlczogTWFwPHN0cmluZywgR1BVUmVuZGVyQnVuZGxlPiA9IG5ldyBNYXAoKTtcbiAgLyoqXG4gICAqIFRoZSBHUFUgZnJ1c3R1bSBjdWxsaW5nIG9mIHRoZSBpbnN0YW5jZXMgKENvbmZpZy5pc0dwdUN1bGxpbmdFbmFibGVkKSwgY3JlYXRlZCBvbiBmaXJzdCB1c2UuIEl0cyBhbGxvY2F0aW9uc1xuICAgKiBhcmUgb3duZWQgYnkgdGhlIHJlbmRlciBidW5kbGVzIGluIGBfX3JlbmRlckJ1bmRsZXNgLCBzbyBldmVyeSBjaGFuZ2Ugb2YgdGhhdCBtYXAgaXMgcmVwb3J0ZWQgdG8gaXRcbiAgICogKHNlZSBfX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dwdUN1bGxpbmc/OiBXZWJHcHVHcHVDdWxsaW5nO1xuICAvKiogU2V0IHdoZW4gdGhlIEdQVSBjdWxsaW5nIHJlY3JlYXRlZCBpdHMgYnVmZmVyczogdGhlIHJlbmRlciBidW5kbGVzIGJpbmRpbmcgdGhlbSB3ZXJlIGRyb3BwZWQuICovXG4gIHByaXZhdGUgX19pc0dwdUN1bGxpbmdSZXNldFBlbmRpbmcgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2xhc3RJc0dwdUN1bGxpbmdFbmFibGVkPzogYm9vbGVhbjtcbiAgcHJpdmF0ZSBfX2xhc3RJc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQ/OiBib29sZWFuO1xuICBwcml2YXRlIF9fbGFzdElzRnJ1c3R1bUN1bGxpbmdFbmFibGVkPzogYm9vbGVhbjtcbiAgLyoqIEZyYWdtZW50IG1vZHVsZSBvZiB0aGUgZGVwdGggcHJlcGFzcyBwaXBlbGluZXMgKGl0IHdyaXRlcyBub3RoaW5nOyB0aGUgY29sb3IgdGFyZ2V0cyB1c2Ugd3JpdGVNYXNrIDApLiAqL1xuICBwcml2YXRlIF9fZGVwdGhPbmx5RnJhZ21lbnRNb2R1bGU/OiBHUFVTaGFkZXJNb2R1bGU7XG4gIHByaXZhdGUgX19yZW5kZXJCdW5kbGVFbmNvZGVyPzogR1BVUmVuZGVyQnVuZGxlRW5jb2RlcjtcbiAgcHJpdmF0ZSBfX3JlbmRlckJ1bmRsZUVuY29kZXJLZXk/OiBzdHJpbmc7XG4gIHByaXZhdGUgX19zeXN0ZW1EZXB0aFRleHR1cmU/OiBHUFVUZXh0dXJlO1xuICBwcml2YXRlIF9fc3lzdGVtRGVwdGhUZXh0dXJlVmlldz86IEdQVVRleHR1cmVWaWV3O1xuICBwcml2YXRlIF9fdW5pZm9ybU1vcnBoT2Zmc2V0c0J1ZmZlcj86IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3VuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXI/OiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2Rlcj86IEdQVVJlbmRlclBhc3NFbmNvZGVyO1xuICAvKipcbiAgICogVGhlIHJlbmRlciBwYXNzIGVuY29kZXIgaXMga2VwdCBvcGVuIGFmdGVyIGEgcmVuZGVyIHBhc3MgaGFzIGJlZW4gcmVjb3JkZWQgc28gdGhhdCBmb2xsb3dpbmdcbiAgICogcmVuZGVyIHBhc3NlcyBkcmF3aW5nIGludG8gdGhlIHNhbWUgYXR0YWNobWVudHMgKHdpdGhvdXQgY2xlYXJpbmcpIGNhbiBiZSBtZXJnZWQgaW50byBpdC5cbiAgICogRXZlcnkgYmVnaW5SZW5kZXJQYXNzL2VuZCBwYWlyIGlzIGEgY29tcGFyYXRpdmVseSBleHBlbnNpdmUgbmF0aXZlIGNhbGwsIGFuZCBvbiB0aWxlLWJhc2VkIEdQVXNcbiAgICogZWFjaCBleHRyYSBwYXNzIGFsc28gY29zdHMgYSBsb2FkL3N0b3JlIG9mIHRoZSBhdHRhY2htZW50cy5cbiAgICogVGhlc2UgZmllbGRzIGRlc2NyaWJlIHRoZSBjdXJyZW50bHkgb3BlbiBlbmNvZGVyLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlbmRlclBhc3NFbmNvZGVyT3duZXI/OiBSZW5kZXJQYXNzO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4ID0gLTE7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldEtpbmQgPSBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRWaWV3czogKEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVtdID0gW107XG4gIC8qKiBTY3JhdGNoIGFycmF5IHN3YXBwZWQgd2l0aCBgX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldFZpZXdzYCB0byBhdm9pZCBwZXItcGFzcyBhbGxvY2F0aW9ucy4gKi9cbiAgcHJpdmF0ZSBfX2NhbmRpZGF0ZVJlbmRlclBhc3NUYXJnZXRWaWV3czogKEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVtdID0gW107XG4gIC8qKiBSZW5kZXIgYnVuZGxlcyB3YWl0aW5nIHRvIGJlIGV4ZWN1dGVkIGluIHRoZSBvcGVuIHJlbmRlciBwYXNzLiBTZWUgX19leGVjdXRlUmVuZGVyQnVuZGxlKCkuICovXG4gIHByaXZhdGUgX19wZW5kaW5nUmVuZGVyQnVuZGxlczogR1BVUmVuZGVyQnVuZGxlW10gPSBbXTtcbiAgLyoqXG4gICAqIFRoZSBjbGVhciBvZiBhIHJlbmRlciBwYXNzIHRoYXQgZHJhd3Mgbm90aGluZywgbm90IGVuY29kZWQgeWV0LiBTZWUgY2xlYXJGcmFtZUJ1ZmZlcigpLlxuICAgKiBUaGUgb2JqZWN0IGlzIHJldXNlZCB0byBrZWVwIHRoZSBwZXItZnJhbWUgcGF0aCBmcmVlIG9mIGFsbG9jYXRpb25zLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3BlbmRpbmdDbGVhciA9IHtcbiAgICBhY3RpdmU6IGZhbHNlLFxuICAgIGVuZ2luZTogdW5kZWZpbmVkIGFzIEVuZ2luZSB8IHVuZGVmaW5lZCxcbiAgICByZW5kZXJQYXNzOiB1bmRlZmluZWQgYXMgUmVuZGVyUGFzcyB8IHVuZGVmaW5lZCxcbiAgICBkaXNwbGF5SWR4OiAwLFxuICAgIHRhcmdldEtpbmQ6IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkUsXG4gICAgdGFyZ2V0Vmlld3M6IFtdIGFzIChHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZClbXSxcbiAgICBpc0NvbG9yQ2xlYXI6IGZhbHNlLFxuICAgIGNsZWFyQ29sb3I6IHsgcjogMCwgZzogMCwgYjogMCwgYTogMCB9LFxuICAgIGlzRGVwdGhDbGVhcjogZmFsc2UsXG4gICAgY2xlYXJEZXB0aDogMSxcbiAgfTtcbiAgLyoqIEEgZGVwdGggY2xlYXIgb2YgdGhlIHN5c3RlbSBkZXB0aCB0ZXh0dXJlIGRlZmVycmVkIHRvIHRoZSBuZXh0IHJlbmRlciBwYXNzIGF0dGFjaGluZyBpdC4gU2VlIGZsdXNoKCkuICovXG4gIHByaXZhdGUgX19kZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXJWYWx1ZTogbnVtYmVyIHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIHJlbmRlciBwYXNzIChhbmQgZGlzcGxheSkgdGhlIHBlbmRpbmcgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyIGlzIHJlY29yZGluZyBmb3IuICovXG4gIHByaXZhdGUgX19yZW5kZXJCdW5kbGVFbmNvZGVyT3duZXI/OiBSZW5kZXJQYXNzO1xuICBwcml2YXRlIF9fcmVuZGVyQnVuZGxlRW5jb2RlckRpc3BsYXlJZHggPSAtMTtcbiAgcHJpdmF0ZSBfX2dlbmVyYXRlTWlwbWFwc1NoYWRlck1vZHVsZT86IEdQVVNoYWRlck1vZHVsZTtcbiAgcHJpdmF0ZSBfX2dlbmVyYXRlTWlwbWFwc1BpcGVsaW5lPzogR1BVUmVuZGVyUGlwZWxpbmU7XG4gIHByaXZhdGUgX19nZW5lcmF0ZU1pcG1hcHNGb3JtYXQ/OiBHUFVUZXh0dXJlRm9ybWF0O1xuICBwcml2YXRlIF9fZ2VuZXJhdGVNaXBtYXBzU2FtcGxlcj86IEdQVVNhbXBsZXI7XG4gIHByaXZhdGUgX19nZW5lcmF0ZU1pcG1hcHNCaW5kR3JvdXBMYXlvdXQ/OiBHUFVCaW5kR3JvdXBMYXlvdXQ7XG4gIHByaXZhdGUgX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3PzogR1BVVGV4dHVyZVZpZXc7XG5cbiAgcHJpdmF0ZSBfX2xhc3RCaW5kaW5nU3RhdGVWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0Q3VycmVudENhbWVyYUNvbXBvbmVudFNpZCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdEVudGl0eVJlcG9zaXRvcnlVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdFByaW1pdGl2ZXNNYXRlcmlhbFZhcmlhbnRVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdE1lc2hSZW5kZXJlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuXG4gIHByaXZhdGUgX19zcmNUZXh0dXJlVmlld3NGb3JHZW5lcmF0aW5nTWlwbWFwczogTWFwPEdQVVRleHR1cmUsIEFycmF5PEdQVVRleHR1cmVWaWV3Pj4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19kc3RUZXh0dXJlVmlld3NGb3JHZW5lcmF0aW5nTWlwbWFwczogTWFwPEdQVVRleHR1cmUsIEFycmF5PEFycmF5PEdQVVRleHR1cmVWaWV3Pj4+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fYmluZEdyb3Vwc0ZvckdlbmVyYXRpbmdNaXBtYXBzOiBNYXA8R1BVVGV4dHVyZSwgQXJyYXk8QXJyYXk8R1BVQmluZEdyb3VwPj4+ID0gbmV3IE1hcCgpO1xuXG4gIHByaXZhdGUgY29uc3RydWN0b3IoKSB7XG4gICAgc3VwZXIoKTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fYXNzZXJ0QXJyYXlCdWZmZXJWaWV3KFxuICAgIGFycmF5OiBUeXBlZEFycmF5XG4gICk6IGFzc2VydHMgYXJyYXkgaXMgVHlwZWRBcnJheSAmIEFycmF5QnVmZmVyVmlldzxBcnJheUJ1ZmZlcj4ge1xuICAgIGlmICghKGFycmF5LmJ1ZmZlciBpbnN0YW5jZW9mIEFycmF5QnVmZmVyKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdTaGFyZWRBcnJheUJ1ZmZlciBpcyBub3Qgc3VwcG9ydGVkIGluIHRoaXMgY29kZSBwYXRoLicpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhcnMgYWxsIGNhY2hlZCByZXNvdXJjZXMgaW5jbHVkaW5nIHJlbmRlciBwaXBlbGluZXMsIGJpbmQgZ3JvdXBzLCBhbmQgcmVuZGVyIGJ1bmRsZXMuXG4gICAqIFRoaXMgbWV0aG9kIHNob3VsZCBiZSBjYWxsZWQgd2hlbiByZXNvdXJjZXMgbmVlZCB0byBiZSByZWNyZWF0ZWQgb3Igd2hlbiB0aGUgcmVuZGVyaW5nIGNvbnRleHQgY2hhbmdlcy5cbiAgICovXG4gIGNsZWFyQ2FjaGUoKSB7XG4gICAgdGhpcy5fX3dlYkdwdVJlbmRlclBpcGVsaW5lTWFwLmNsZWFyKCk7XG4gICAgdGhpcy5fX21hdGVyaWFsU3RhdGVWZXJzaW9uTWFwLmNsZWFyKCk7XG4gICAgLy8gQ2FsbGVkIHdoZW4gdGV4dHVyZXMgYXJlIGRlbGV0ZWQsIHNvIGRyb3AgZXZlcnkgYmluZCBncm91cCB0aGF0IG1heSBiaW5kIG9uZSBvZiB0aGVtLlxuICAgIHRoaXMuX190ZXh0dXJlQmluZEdyb3VwQ2FjaGUuY2xlYXIoKTtcbiAgICB0aGlzLl9fc2FtcGxlckJpbmRHcm91cENhY2hlLmNsZWFyKCk7XG4gICAgdGhpcy5fX2JpbmRHcm91cFN0b3JhZ2VCdWZmZXIgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3N0b3JhZ2VCaW5kR3JvdXBCdWZmZXJzLmxlbmd0aCA9IDA7XG4gICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBZGRzIGEgV2ViR1BVIGRldmljZSB3cmFwcGVyIHRvIHRoZSByZXBvc2l0b3J5IGFuZCBpbml0aWFsaXplcyB0aGUgY29tbWFuZCBlbmNvZGVyLlxuICAgKiBUaGlzIG11c3QgYmUgY2FsbGVkIGJlZm9yZSB1c2luZyBhbnkgV2ViR1BVIGZ1bmN0aW9uYWxpdHkuXG4gICAqXG4gICAqIEBwYXJhbSB3ZWJHcHVEZXZpY2VXcmFwcGVyIC0gVGhlIFdlYkdQVSBkZXZpY2Ugd3JhcHBlciBjb250YWluaW5nIHRoZSBkZXZpY2UgYW5kIGNvbnRleHRcbiAgICovXG4gIGFkZFdlYkdwdURldmljZVdyYXBwZXIod2ViR3B1RGV2aWNlV3JhcHBlcjogV2ViR3B1RGV2aWNlV3JhcHBlcikge1xuICAgIHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyID0gd2ViR3B1RGV2aWNlV3JhcHBlcjtcbiAgICB0aGlzLl9fZ3B1UXVldWUgPSB3ZWJHcHVEZXZpY2VXcmFwcGVyLmdwdURldmljZS5xdWV1ZTtcbiAgICB0aGlzLl9fY29tbWFuZEVuY29kZXIgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlci5ncHVEZXZpY2UuY3JlYXRlQ29tbWFuZEVuY29kZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBXZWJHUFUgZGV2aWNlIHdyYXBwZXIgaW5zdGFuY2UuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBXZWJHUFUgZGV2aWNlIHdyYXBwZXJcbiAgICogQHRocm93cyBFcnJvciBpZiB0aGUgZGV2aWNlIHdyYXBwZXIgaGFzIG5vdCBiZWVuIGluaXRpYWxpemVkXG4gICAqL1xuICBnZXRXZWJHcHVEZXZpY2VXcmFwcGVyKCk6IFdlYkdwdURldmljZVdyYXBwZXIge1xuICAgIHJldHVybiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciE7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgc2luZ2xldG9uIGluc3RhbmNlIG9mIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5cbiAgICogQ3JlYXRlcyBhIG5ldyBpbnN0YW5jZSBpZiBvbmUgZG9lc24ndCBleGlzdC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBpbnN0YW5jZVxuICAgKi9cbiAgc3RhdGljIGluaXQoKTogV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5IHtcbiAgICByZXR1cm4gbmV3IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIHVuaXF1ZSByZXNvdXJjZSBudW1iZXIgZm9yIHRyYWNraW5nIFdlYkdQVSByZXNvdXJjZXMuXG4gICAqXG4gICAqIEByZXR1cm5zIEEgdW5pcXVlIHJlc291cmNlIGhhbmRsZSBudW1iZXJcbiAgICovXG4gIHByaXZhdGUgZ2V0UmVzb3VyY2VOdW1iZXIoKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiArK3RoaXMuX19yZXNvdXJjZUNvdW50ZXI7XG4gIH1cblxuICAvKipcbiAgICogUmVnaXN0ZXJzIGEgV2ViR1BVIHJlc291cmNlIGFuZCBhc3NpZ25zIGl0IGEgdW5pcXVlIGhhbmRsZS5cbiAgICpcbiAgICogQHBhcmFtIG9iaiAtIFRoZSBXZWJHUFUgcmVzb3VyY2UgdG8gcmVnaXN0ZXJcbiAgICogQHJldHVybnMgVGhlIHVuaXF1ZSBoYW5kbGUgZm9yIHRoZSByZWdpc3RlcmVkIHJlc291cmNlXG4gICAqL1xuICBwcml2YXRlIF9fcmVnaXN0ZXJSZXNvdXJjZShvYmo6IFdlYkdwdVJlc291cmNlKSB7XG4gICAgY29uc3QgaGFuZGxlID0gdGhpcy5nZXRSZXNvdXJjZU51bWJlcigpO1xuICAgIChvYmogYXMgYW55KS5fcmVzb3VyY2VVaWQgPSBoYW5kbGU7XG4gICAgdGhpcy5fX3dlYkdwdVJlc291cmNlcy5zZXQoaGFuZGxlLCBvYmopO1xuICAgIHJldHVybiBoYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBjYW52YXMgc2l6ZSBhcyBhIHR1cGxlIG9mIHdpZHRoIGFuZCBoZWlnaHQuXG4gICAqXG4gICAqIEByZXR1cm5zIEEgdHVwbGUgY29udGFpbmluZyBbd2lkdGgsIGhlaWdodF0gb2YgdGhlIGNhbnZhc1xuICAgKi9cbiAgZ2V0Q2FudmFzU2l6ZSgpOiBbU2l6ZSwgU2l6ZV0ge1xuICAgIGNvbnN0IGNhbnZhcyA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5jYW52YXM7XG4gICAgcmV0dXJuIFtjYW52YXMud2lkdGgsIGNhbnZhcy5oZWlnaHRdO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBXZWJHUFUgdGV4dHVyZSBmcm9tIEltYWdlQml0bWFwIGRhdGEgd2l0aCBzcGVjaWZpZWQgcGFyYW1ldGVycy5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB0ZXh0dXJlIGNyZWF0aW9uLCBkYXRhIHVwbG9hZCwgYW5kIG9wdGlvbmFsIG1pcG1hcCBnZW5lcmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gaW1hZ2VEYXRhIC0gVGhlIEltYWdlQml0bWFwIGRhdGEgdG8gY3JlYXRlIHRoZSB0ZXh0dXJlIGZyb21cbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGNvbnRhaW5pbmcgdGV4dHVyZSBwYXJhbWV0ZXJzXG4gICAqIEBwYXJhbSBwYXJhbXMubGV2ZWwgLSBNaXBtYXAgbGV2ZWwgKHR5cGljYWxseSAwIGZvciBiYXNlIGxldmVsKVxuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZSBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmUgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBwYXJhbXMuYm9yZGVyIC0gQm9yZGVyIHdpZHRoIChtdXN0IGJlIDAgZm9yIFdlYkdQVSlcbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBQaXhlbCBmb3JtYXQgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMudHlwZSAtIENvbXBvbmVudCB0eXBlIG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIGF1dG9tYXRpY2FsbHlcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSB0ZXh0dXJlIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgcHVibGljIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tSW1hZ2VCaXRtYXBEYXRhKFxuICAgIGltYWdlRGF0YTogSW1hZ2VCaXRtYXBEYXRhLFxuICAgIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgICB3aWR0aDogU2l6ZTtcbiAgICAgIGhlaWdodDogU2l6ZTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTxXZWJHUFVSZXNvdXJjZUhhbmRsZT4ge1xuICAgIGNvbnN0IHRleHR1cmVIYW5kbGUgPSBhd2FpdCB0aGlzLl9fY3JlYXRlVGV4dHVyZUlubmVyKHdpZHRoLCBoZWlnaHQsIGludGVybmFsRm9ybWF0LCBnZW5lcmF0ZU1pcG1hcCwgaW1hZ2VEYXRhKTtcblxuICAgIHJldHVybiB0ZXh0dXJlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBXZWJHUFUgdGV4dHVyZSBmcm9tIGEgZGF0YSBVUkkgc3RyaW5nLlxuICAgKiBUaGlzIG1ldGhvZCBsb2FkcyB0aGUgaW1hZ2UgZnJvbSB0aGUgZGF0YSBVUkkgYW5kIGNyZWF0ZXMgYSB0ZXh0dXJlIGZyb20gaXQuXG4gICAqXG4gICAqIEBwYXJhbSBkYXRhVXJpIC0gVGhlIGRhdGEgVVJJIHN0cmluZyBjb250YWluaW5nIHRoZSBpbWFnZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBjb250YWluaW5nIHRleHR1cmUgcGFyYW1ldGVyc1xuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuZ2VuZXJhdGVNaXBtYXAgLSBXaGV0aGVyIHRvIGdlbmVyYXRlIG1pcG1hcHMgYXV0b21hdGljYWxseVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIHRleHR1cmUgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBhc3luYyBjcmVhdGVUZXh0dXJlRnJvbURhdGFVcmkoXG4gICAgZGF0YVVyaTogc3RyaW5nLFxuICAgIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfToge1xuICAgICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gICAgfVxuICApOiBQcm9taXNlPFdlYkdQVVJlc291cmNlSGFuZGxlPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlPFdlYkdQVVJlc291cmNlSGFuZGxlPihyZXNvbHZlID0+IHtcbiAgICAgIGNvbnN0IGltZyA9IG5ldyBJbWFnZSgpO1xuICAgICAgaWYgKCFkYXRhVXJpLm1hdGNoKC9eZGF0YTovKSkge1xuICAgICAgICBpbWcuY3Jvc3NPcmlnaW4gPSAnQW5vbnltb3VzJztcbiAgICAgIH1cbiAgICAgIGltZy5vbmxvYWQgPSBhc3luYyAoKSA9PiB7XG4gICAgICAgIGNvbnN0IHdpZHRoID0gaW1nLndpZHRoO1xuICAgICAgICBjb25zdCBoZWlnaHQgPSBpbWcuaGVpZ2h0O1xuXG4gICAgICAgIGNvbnN0IHRleHR1cmUgPSBhd2FpdCB0aGlzLmNyZWF0ZVRleHR1cmVGcm9tSFRNTEltYWdlRWxlbWVudChpbWcsIHtcbiAgICAgICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgICAgICB3aWR0aCxcbiAgICAgICAgICBoZWlnaHQsXG4gICAgICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgICAgIH0pO1xuXG4gICAgICAgIHJlc29sdmUodGV4dHVyZSk7XG4gICAgICB9O1xuXG4gICAgICBpbWcuc3JjID0gZGF0YVVyaTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgbWlwbWFwcyBmb3IgYSAyRCB0ZXh0dXJlIHVzaW5nIHRoZSBzcGVjaWZpZWQgZGltZW5zaW9ucy5cbiAgICogVGhpcyBtZXRob2QgY3JlYXRlcyBhbGwgbWlwbWFwIGxldmVscyBmcm9tIHRoZSBiYXNlIHRleHR1cmUuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSB0ZXh0dXJlIHJlc291cmNlXG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSBiYXNlIHRleHR1cmUgbGV2ZWxcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgYmFzZSB0ZXh0dXJlIGxldmVsXG4gICAqL1xuICBnZW5lcmF0ZU1pcG1hcHMyZCh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSwgd2lkdGg6IG51bWJlciwgaGVpZ2h0OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBncHVUZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQodGV4dHVyZUhhbmRsZSkgYXMgR1BVVGV4dHVyZTtcbiAgICBjb25zdCB0ZXh0dXJlRGVzY3JpcHRvcjogR1BVVGV4dHVyZURlc2NyaXB0b3IgPSB7XG4gICAgICBzaXplOiBbd2lkdGgsIGhlaWdodCwgMV0sXG4gICAgICBmb3JtYXQ6IGdwdVRleHR1cmUuZm9ybWF0LFxuICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5URVhUVVJFX0JJTkRJTkcgfCBHUFVUZXh0dXJlVXNhZ2UuQ09QWV9EU1QgfCBHUFVUZXh0dXJlVXNhZ2UuUkVOREVSX0FUVEFDSE1FTlQsXG4gICAgICBtaXBMZXZlbENvdW50OiBNYXRoLmZsb29yKE1hdGgubG9nMihNYXRoLm1heCh3aWR0aCwgaGVpZ2h0KSkpICsgMSxcbiAgICB9O1xuICAgIHRoaXMuZ2VuZXJhdGVNaXBtYXBzKGdwdVRleHR1cmUsIHRleHR1cmVEZXNjcmlwdG9yKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgbWlwbWFwcyBmb3IgYSBjdWJlIHRleHR1cmUgdXNpbmcgdGhlIHNwZWNpZmllZCBkaW1lbnNpb25zLlxuICAgKiBUaGlzIG1ldGhvZCBjcmVhdGVzIGFsbCBtaXBtYXAgbGV2ZWxzIGZvciBhbGwgNiBmYWNlcyBvZiB0aGUgY3ViZSB0ZXh0dXJlLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgY3ViZSB0ZXh0dXJlIHJlc291cmNlXG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSBiYXNlIHRleHR1cmUgbGV2ZWxcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgYmFzZSB0ZXh0dXJlIGxldmVsXG4gICAqL1xuICBnZW5lcmF0ZU1pcG1hcHNDdWJlKHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLCB3aWR0aDogbnVtYmVyLCBoZWlnaHQ6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGdwdVRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0ZXh0dXJlSGFuZGxlKSBhcyBHUFVUZXh0dXJlO1xuICAgIGNvbnN0IHRleHR1cmVEZXNjcmlwdG9yOiBHUFVUZXh0dXJlRGVzY3JpcHRvciA9IHtcbiAgICAgIHNpemU6IFt3aWR0aCwgaGVpZ2h0LCA2XSxcbiAgICAgIGZvcm1hdDogZ3B1VGV4dHVyZS5mb3JtYXQsXG4gICAgICB1c2FnZTogR1BVVGV4dHVyZVVzYWdlLlRFWFRVUkVfQklORElORyB8IEdQVVRleHR1cmVVc2FnZS5DT1BZX0RTVCB8IEdQVVRleHR1cmVVc2FnZS5SRU5ERVJfQVRUQUNITUVOVCxcbiAgICAgIG1pcExldmVsQ291bnQ6IE1hdGguZmxvb3IoTWF0aC5sb2cyKE1hdGgubWF4KHdpZHRoLCBoZWlnaHQpKSkgKyAxLFxuICAgIH07XG4gICAgdGhpcy5nZW5lcmF0ZU1pcG1hcHMoZ3B1VGV4dHVyZSwgdGV4dHVyZURlc2NyaXB0b3IpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHBpeGVsIGRhdGEgZnJvbSBhIHRleHR1cmUgYW5kIHJldHVybnMgaXQgYXMgYSBVaW50OEFycmF5LlxuICAgKiBUaGlzIG1ldGhvZCBpcyB1c2VmdWwgZm9yIGRlYnVnZ2luZyBvciBwb3N0LXByb2Nlc3NpbmcgdGV4dHVyZSBkYXRhLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZSByZXNvdXJjZVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlIHJlZ2lvbiB0byByZWFkXG4gICAqIEBwYXJhbSBmcmFtZUJ1ZmZlclVpZCAtIEhhbmRsZSB0byB0aGUgZnJhbWVidWZmZXIgKGlmIGFwcGxpY2FibGUpXG4gICAqIEBwYXJhbSBjb2xvckF0dGFjaG1lbnRJbmRleCAtIEluZGV4IG9mIHRoZSBjb2xvciBhdHRhY2htZW50IHRvIHJlYWQgZnJvbVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIHBpeGVsIGRhdGEgYXMgVWludDhBcnJheVxuICAgKi9cbiAgYXN5bmMgZ2V0VGV4dHVyZVBpeGVsRGF0YShcbiAgICB0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIF9mcmFtZUJ1ZmZlclVpZDogV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG4gICAgX2NvbG9yQXR0YWNobWVudEluZGV4OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgY29uc3QgZ3B1VGV4dHVyZSA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KHRleHR1cmVIYW5kbGUpIGFzIEdQVVRleHR1cmU7XG4gICAgY29uc3QgdGV4dHVyZURhdGEgPSBuZXcgVWludDhBcnJheSh3aWR0aCAqIGhlaWdodCAqIDQpO1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgY29tbWFuZEVuY29kZXIgPSBncHVEZXZpY2UuY3JlYXRlQ29tbWFuZEVuY29kZXIoKTtcbiAgICBjb25zdCBidWZmZXIgPSBncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIHNpemU6IHdpZHRoICogaGVpZ2h0ICogNCxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCB8IEdQVUJ1ZmZlclVzYWdlLk1BUF9SRUFELFxuICAgIH0pO1xuICAgIGNvbW1hbmRFbmNvZGVyLmNvcHlUZXh0dXJlVG9CdWZmZXIoXG4gICAgICB7IHRleHR1cmU6IGdwdVRleHR1cmUgfSxcbiAgICAgIHsgYnVmZmVyLCBieXRlc1BlclJvdzogd2lkdGggKiA0IH0sXG4gICAgICB7IHdpZHRoLCBoZWlnaHQsIGRlcHRoT3JBcnJheUxheWVyczogMSB9XG4gICAgKTtcbiAgICBncHVEZXZpY2UucXVldWUuc3VibWl0KFtjb21tYW5kRW5jb2Rlci5maW5pc2goKV0pO1xuICAgIGF3YWl0IGJ1ZmZlci5tYXBBc3luYyhHUFVNYXBNb2RlLlJFQUQpO1xuICAgIGNvbnN0IGFycmF5QnVmZmVyID0gYnVmZmVyLmdldE1hcHBlZFJhbmdlKCk7XG4gICAgdGV4dHVyZURhdGEuc2V0KG5ldyBVaW50OEFycmF5KGFycmF5QnVmZmVyKSk7XG4gICAgYnVmZmVyLnVubWFwKCk7XG4gICAgcmV0dXJuIHRleHR1cmVEYXRhO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHBpeGVsIGRhdGEgZGlyZWN0bHkgZnJvbSBhIDJEIHRleHR1cmUgKHN5bmNocm9ub3VzIHZlcnNpb24pLlxuICAgKiBOb3RlOiBXZWJHUFUgZG9lcyBub3Qgc3VwcG9ydCBzeW5jaHJvbm91cyB0ZXh0dXJlIHJlYWRiYWNrLlxuICAgKiBUaGlzIG1ldGhvZCB0aHJvd3MgYW4gZXJyb3IgLSB1c2UgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyBpbnN0ZWFkLlxuICAgKi9cbiAgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmUoXG4gICAgX3RleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIF94OiBudW1iZXIsXG4gICAgX3k6IG51bWJlcixcbiAgICBfd2lkdGg6IG51bWJlcixcbiAgICBfaGVpZ2h0OiBudW1iZXJcbiAgKTogVWludDhBcnJheSB7XG4gICAgdGhyb3cgbmV3IEVycm9yKCdXZWJHUFUgZG9lcyBub3Qgc3VwcG9ydCBzeW5jaHJvbm91cyB0ZXh0dXJlIHJlYWRiYWNrLiBVc2UgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyBpbnN0ZWFkLicpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHBpeGVsIGRhdGEgZGlyZWN0bHkgZnJvbSBhIDJEIHRleHR1cmUgYXN5bmNocm9ub3VzbHkuXG4gICAqIFRoaXMgbWV0aG9kIHVzZXMgYSByZW5kZXItYmFzZWQgYXBwcm9hY2ggdG8gYXZvaWQgcmVxdWlyaW5nIENPUFlfU1JDIHVzYWdlIG9uIHRoZSBzb3VyY2UgdGV4dHVyZS5cbiAgICogSXQgcmVuZGVycyB0aGUgdGV4dHVyZSB0byBhIHRlbXBvcmFyeSByZW5kZXIgdGFyZ2V0IHdpdGggQ09QWV9TUkMsIHRoZW4gcmVhZHMgZnJvbSB0aGF0LlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZSB0byByZWFkIGZyb21cbiAgICogQHBhcmFtIHggLSBYIG9mZnNldCB0byBzdGFydCByZWFkaW5nIGZyb20gKGN1cnJlbnRseSBpZ25vcmVkLCByZWFkcyBmcm9tIDApXG4gICAqIEBwYXJhbSB5IC0gWSBvZmZzZXQgdG8gc3RhcnQgcmVhZGluZyBmcm9tIChjdXJyZW50bHkgaWdub3JlZCwgcmVhZHMgZnJvbSAwKVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHJldHVybnMgUHJvbWlzZSByZXNvbHZpbmcgdG8gdGhlIHBpeGVsIGRhdGEgYXMgYSBVaW50OEFycmF5IGluIFJHQkEgZm9ybWF0XG4gICAqL1xuICBhc3luYyBnZXRQaXhlbERhdGFGcm9tVGV4dHVyZUFzeW5jKFxuICAgIHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIF94OiBudW1iZXIsXG4gICAgX3k6IG51bWJlcixcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIGNvbnN0IGdwdVRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0ZXh0dXJlSGFuZGxlKSBhcyBHUFVUZXh0dXJlO1xuICAgIGlmICghZ3B1VGV4dHVyZSkge1xuICAgICAgcmV0dXJuIG5ldyBVaW50OEFycmF5KDApO1xuICAgIH1cblxuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG5cbiAgICAvLyBDcmVhdGUgc2hhZGVyIG1vZHVsZSBmb3Igc2FtcGxpbmcgMkQgdGV4dHVyZVxuICAgIGNvbnN0IHNoYWRlck1vZHVsZSA9IGdwdURldmljZS5jcmVhdGVTaGFkZXJNb2R1bGUoe1xuICAgICAgY29kZTogLyogd2dzbCAqLyBgXG4gICAgICAgIHN0cnVjdCBWZXJ0ZXhPdXRwdXQge1xuICAgICAgICAgIEBidWlsdGluKHBvc2l0aW9uKSBwb3NpdGlvbjogdmVjNGYsXG4gICAgICAgICAgQGxvY2F0aW9uKDApIHRleENvb3JkOiB2ZWMyZixcbiAgICAgICAgfTtcblxuICAgICAgICBAdmVydGV4XG4gICAgICAgIGZuIHZlcnRleE1haW4oQGJ1aWx0aW4odmVydGV4X2luZGV4KSB2ZXJ0ZXhJbmRleDogdTMyKSAtPiBWZXJ0ZXhPdXRwdXQge1xuICAgICAgICAgIHZhciBwb3MgPSBhcnJheTx2ZWMyZiwgND4oXG4gICAgICAgICAgICB2ZWMyZigtMS4wLCAtMS4wKSxcbiAgICAgICAgICAgIHZlYzJmKCAxLjAsIC0xLjApLFxuICAgICAgICAgICAgdmVjMmYoLTEuMCwgIDEuMCksXG4gICAgICAgICAgICB2ZWMyZiggMS4wLCAgMS4wKVxuICAgICAgICAgICk7XG5cbiAgICAgICAgICB2YXIgb3V0cHV0OiBWZXJ0ZXhPdXRwdXQ7XG4gICAgICAgICAgb3V0cHV0LnBvc2l0aW9uID0gdmVjNGYocG9zW3ZlcnRleEluZGV4XSwgMC4wLCAxLjApO1xuICAgICAgICAgIC8vIEZsaXAgWSBmb3IgY29ycmVjdCBvcmllbnRhdGlvblxuICAgICAgICAgIG91dHB1dC50ZXhDb29yZCA9IHZlYzJmKHBvc1t2ZXJ0ZXhJbmRleF0ueCAqIDAuNSArIDAuNSwgMC41IC0gcG9zW3ZlcnRleEluZGV4XS55ICogMC41KTtcbiAgICAgICAgICByZXR1cm4gb3V0cHV0O1xuICAgICAgICB9XG5cbiAgICAgICAgQGdyb3VwKDApIEBiaW5kaW5nKDApIHZhciBpbnB1dFRleHR1cmU6IHRleHR1cmVfMmQ8ZjMyPjtcbiAgICAgICAgQGdyb3VwKDApIEBiaW5kaW5nKDEpIHZhciBpbnB1dFNhbXBsZXI6IHNhbXBsZXI7XG5cbiAgICAgICAgQGZyYWdtZW50XG4gICAgICAgIGZuIGZyYWdtZW50TWFpbihpbnB1dDogVmVydGV4T3V0cHV0KSAtPiBAbG9jYXRpb24oMCkgdmVjNGYge1xuICAgICAgICAgIHJldHVybiB0ZXh0dXJlU2FtcGxlKGlucHV0VGV4dHVyZSwgaW5wdXRTYW1wbGVyLCBpbnB1dC50ZXhDb29yZCk7XG4gICAgICAgIH1cbiAgICAgIGAsXG4gICAgfSk7XG5cbiAgICAvLyBDcmVhdGUgcmVuZGVyIHBpcGVsaW5lXG4gICAgY29uc3QgcGlwZWxpbmUgPSBncHVEZXZpY2UuY3JlYXRlUmVuZGVyUGlwZWxpbmUoe1xuICAgICAgbGF5b3V0OiAnYXV0bycsXG4gICAgICB2ZXJ0ZXg6IHtcbiAgICAgICAgbW9kdWxlOiBzaGFkZXJNb2R1bGUsXG4gICAgICAgIGVudHJ5UG9pbnQ6ICd2ZXJ0ZXhNYWluJyxcbiAgICAgIH0sXG4gICAgICBmcmFnbWVudDoge1xuICAgICAgICBtb2R1bGU6IHNoYWRlck1vZHVsZSxcbiAgICAgICAgZW50cnlQb2ludDogJ2ZyYWdtZW50TWFpbicsXG4gICAgICAgIHRhcmdldHM6IFt7IGZvcm1hdDogJ3JnYmE4dW5vcm0nIH1dLFxuICAgICAgfSxcbiAgICAgIHByaW1pdGl2ZToge1xuICAgICAgICB0b3BvbG9neTogJ3RyaWFuZ2xlLXN0cmlwJyxcbiAgICAgIH0sXG4gICAgfSk7XG5cbiAgICAvLyBDcmVhdGUgcmVuZGVyIHRhcmdldCB0ZXh0dXJlIHdpdGggQ29weVNyYyB1c2FnZVxuICAgIGNvbnN0IHJlbmRlclRleHR1cmUgPSBncHVEZXZpY2UuY3JlYXRlVGV4dHVyZSh7XG4gICAgICBzaXplOiBbd2lkdGgsIGhlaWdodF0sXG4gICAgICBmb3JtYXQ6ICdyZ2JhOHVub3JtJyxcbiAgICAgIHVzYWdlOiBHUFVUZXh0dXJlVXNhZ2UuUkVOREVSX0FUVEFDSE1FTlQgfCBHUFVUZXh0dXJlVXNhZ2UuQ09QWV9TUkMsXG4gICAgfSk7XG5cbiAgICAvLyBDcmVhdGUgc2FtcGxlclxuICAgIGNvbnN0IHNhbXBsZXIgPSBncHVEZXZpY2UuY3JlYXRlU2FtcGxlcih7XG4gICAgICBtYWdGaWx0ZXI6ICdsaW5lYXInLFxuICAgICAgbWluRmlsdGVyOiAnbGluZWFyJyxcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSB0ZXh0dXJlIHZpZXcgZm9yIHRoZSBpbnB1dCB0ZXh0dXJlXG4gICAgY29uc3QgdGV4dHVyZVZpZXcgPSBncHVUZXh0dXJlLmNyZWF0ZVZpZXcoKTtcblxuICAgIC8vIENyZWF0ZSBiaW5kIGdyb3VwXG4gICAgY29uc3QgYmluZEdyb3VwID0gZ3B1RGV2aWNlLmNyZWF0ZUJpbmRHcm91cCh7XG4gICAgICBsYXlvdXQ6IHBpcGVsaW5lLmdldEJpbmRHcm91cExheW91dCgwKSxcbiAgICAgIGVudHJpZXM6IFtcbiAgICAgICAgeyBiaW5kaW5nOiAwLCByZXNvdXJjZTogdGV4dHVyZVZpZXcgfSxcbiAgICAgICAgeyBiaW5kaW5nOiAxLCByZXNvdXJjZTogc2FtcGxlciB9LFxuICAgICAgXSxcbiAgICB9KTtcblxuICAgIC8vIFJlbmRlclxuICAgIGNvbnN0IGNvbW1hbmRFbmNvZGVyID0gZ3B1RGV2aWNlLmNyZWF0ZUNvbW1hbmRFbmNvZGVyKCk7XG4gICAgY29uc3QgcmVuZGVyUGFzcyA9IGNvbW1hbmRFbmNvZGVyLmJlZ2luUmVuZGVyUGFzcyh7XG4gICAgICBjb2xvckF0dGFjaG1lbnRzOiBbXG4gICAgICAgIHtcbiAgICAgICAgICB2aWV3OiByZW5kZXJUZXh0dXJlLmNyZWF0ZVZpZXcoKSxcbiAgICAgICAgICBjbGVhclZhbHVlOiB7IHI6IDAsIGc6IDAsIGI6IDAsIGE6IDEgfSxcbiAgICAgICAgICBsb2FkT3A6ICdjbGVhcicsXG4gICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICByZW5kZXJQYXNzLnNldFBpcGVsaW5lKHBpcGVsaW5lKTtcbiAgICByZW5kZXJQYXNzLnNldEJpbmRHcm91cCgwLCBiaW5kR3JvdXApO1xuICAgIHJlbmRlclBhc3MuZHJhdyg0KTtcbiAgICByZW5kZXJQYXNzLmVuZCgpO1xuXG4gICAgLy8gQ29weSByZW5kZXIgdGV4dHVyZSB0byBidWZmZXJcbiAgICBjb25zdCBieXRlc1BlclJvdyA9IE1hdGguY2VpbCgod2lkdGggKiA0KSAvIDI1NikgKiAyNTY7XG4gICAgY29uc3QgYnVmZmVyID0gZ3B1RGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBzaXplOiBieXRlc1BlclJvdyAqIGhlaWdodCxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCB8IEdQVUJ1ZmZlclVzYWdlLk1BUF9SRUFELFxuICAgIH0pO1xuXG4gICAgY29tbWFuZEVuY29kZXIuY29weVRleHR1cmVUb0J1ZmZlcih7IHRleHR1cmU6IHJlbmRlclRleHR1cmUgfSwgeyBidWZmZXIsIGJ5dGVzUGVyUm93IH0sIHsgd2lkdGgsIGhlaWdodCB9KTtcblxuICAgIGdwdURldmljZS5xdWV1ZS5zdWJtaXQoW2NvbW1hbmRFbmNvZGVyLmZpbmlzaCgpXSk7XG5cbiAgICAvLyBSZWFkIGJhY2sgZGF0YVxuICAgIGF3YWl0IGJ1ZmZlci5tYXBBc3luYyhHUFVNYXBNb2RlLlJFQUQpO1xuICAgIGNvbnN0IGFycmF5QnVmZmVyID0gYnVmZmVyLmdldE1hcHBlZFJhbmdlKCk7XG5cbiAgICBjb25zdCB0ZXh0dXJlRGF0YSA9IG5ldyBVaW50OEFycmF5KHdpZHRoICogaGVpZ2h0ICogNCk7XG4gICAgY29uc3Qgc3JjQXJyYXkgPSBuZXcgVWludDhBcnJheShhcnJheUJ1ZmZlcik7XG4gICAgZm9yIChsZXQgeSA9IDA7IHkgPCBoZWlnaHQ7IHkrKykge1xuICAgICAgY29uc3Qgc3JjT2Zmc2V0ID0geSAqIGJ5dGVzUGVyUm93O1xuICAgICAgY29uc3QgZHN0T2Zmc2V0ID0geSAqIHdpZHRoICogNDtcbiAgICAgIHRleHR1cmVEYXRhLnNldChzcmNBcnJheS5zbGljZShzcmNPZmZzZXQsIHNyY09mZnNldCArIHdpZHRoICogNCksIGRzdE9mZnNldCk7XG4gICAgfVxuXG4gICAgYnVmZmVyLnVubWFwKCk7XG5cbiAgICAvLyBDbGVhbnVwXG4gICAgYnVmZmVyLmRlc3Ryb3koKTtcbiAgICByZW5kZXJUZXh0dXJlLmRlc3Ryb3koKTtcblxuICAgIHJldHVybiB0ZXh0dXJlRGF0YTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBwaXhlbCBkYXRhIGZyb20gYSBzcGVjaWZpYyBmYWNlIG9mIGEgY3ViZSB0ZXh0dXJlLlxuICAgKiBVc2VzIGEgc2hhZGVyLWJhc2VkIGFwcHJvYWNoIHRvIHNhbXBsZSB0aGUgY3ViZW1hcCBhbmQgcmVuZGVyIHRvIGEgMkQgdGV4dHVyZSxcbiAgICogdGhlbiBjb3BpZXMgdGhlIHJlc3VsdCB0byBhIGJ1ZmZlciBmb3IgQ1BVIGFjY2Vzcy5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGN1YmUgdGV4dHVyZVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgZmFjZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gZmFjZUluZGV4IC0gSW5kZXggb2YgdGhlIGN1YmUgZmFjZSAoMD0rWCwgMT0tWCwgMj0rWSwgMz0tWSwgND0rWiwgNT0tWilcbiAgICogQHJldHVybnMgUHJvbWlzZSByZXNvbHZpbmcgdG8gdGhlIHBpeGVsIGRhdGEgYXMgYSBVaW50OEFycmF5IChSR0JBIGZvcm1hdClcbiAgICovXG4gIGFzeW5jIGdldEN1YmVUZXh0dXJlUGl4ZWxEYXRhKFxuICAgIHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXIsXG4gICAgZmFjZUluZGV4OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgY29uc3QgZ3B1VGV4dHVyZSA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KHRleHR1cmVIYW5kbGUpIGFzIEdQVVRleHR1cmU7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcblxuICAgIC8vIERldGVybWluZSBpZiB0ZXh0dXJlIGlzIEhEUiAoZmxvYXRpbmctcG9pbnQgZm9ybWF0KSBvciBMRFJcbiAgICAvLyBIRFIgdGV4dHVyZXMgbmVlZCB0b25lIG1hcHBpbmcgYW5kIGdhbW1hIGNvcnJlY3Rpb24sIExEUiB0ZXh0dXJlcyBzaG91bGQgcGFzcyB0aHJvdWdoIHVuY2hhbmdlZFxuICAgIGNvbnN0IHRleHR1cmVGb3JtYXQgPSBncHVUZXh0dXJlLmZvcm1hdDtcbiAgICAvLyBIRFIgZm9ybWF0czogZmxvYXRpbmctcG9pbnQgZm9ybWF0cyAocjE2ZmxvYXQsIHJnMTZmbG9hdCwgcmdiYTE2ZmxvYXQsIHIzMmZsb2F0LCByZzMyZmxvYXQsIHJnYmEzMmZsb2F0LCByZzExYjEwdWZsb2F0KVxuICAgIC8vIGFuZCByZ2IxMGEydW5vcm0gd2hpY2ggaGFzIGhpZ2hlciBwcmVjaXNpb24gb2Z0ZW4gdXNlZCBmb3IgSERSLlxuICAgIC8vIE5vdGU6IERvIE5PVCBtYXRjaCBpbnRlZ2VyIGZvcm1hdHMgbGlrZSByZ2JhMTZ1aW50LCByZ2JhMTZzaW50LCByZ2JhMzJ1aW50LCByZ2JhMzJzaW50XG4gICAgY29uc3QgaXNIZHJGb3JtYXQgPSB0ZXh0dXJlRm9ybWF0LmluY2x1ZGVzKCdmbG9hdCcpIHx8IHRleHR1cmVGb3JtYXQgPT09ICdyZ2IxMGEydW5vcm0nO1xuXG4gICAgLy8gQ3JlYXRlIHNoYWRlciBtb2R1bGUgZm9yIHNhbXBsaW5nIGN1YmVtYXBcbiAgICBjb25zdCBzaGFkZXJNb2R1bGUgPSBncHVEZXZpY2UuY3JlYXRlU2hhZGVyTW9kdWxlKHtcbiAgICAgIGNvZGU6IC8qIHdnc2wgKi8gYFxuICAgICAgICBzdHJ1Y3QgVmVydGV4T3V0cHV0IHtcbiAgICAgICAgICBAYnVpbHRpbihwb3NpdGlvbikgcG9zaXRpb246IHZlYzRmLFxuICAgICAgICAgIEBsb2NhdGlvbigwKSB0ZXhDb29yZDogdmVjMmYsXG4gICAgICAgIH07XG5cbiAgICAgICAgQHZlcnRleFxuICAgICAgICBmbiB2ZXJ0ZXhNYWluKEBidWlsdGluKHZlcnRleF9pbmRleCkgdmVydGV4SW5kZXg6IHUzMikgLT4gVmVydGV4T3V0cHV0IHtcbiAgICAgICAgICB2YXIgcG9zID0gYXJyYXk8dmVjMmYsIDQ+KFxuICAgICAgICAgICAgdmVjMmYoLTEuMCwgLTEuMCksXG4gICAgICAgICAgICB2ZWMyZiggMS4wLCAtMS4wKSxcbiAgICAgICAgICAgIHZlYzJmKC0xLjAsICAxLjApLFxuICAgICAgICAgICAgdmVjMmYoIDEuMCwgIDEuMClcbiAgICAgICAgICApO1xuXG4gICAgICAgICAgdmFyIG91dHB1dDogVmVydGV4T3V0cHV0O1xuICAgICAgICAgIG91dHB1dC5wb3NpdGlvbiA9IHZlYzRmKHBvc1t2ZXJ0ZXhJbmRleF0sIDAuMCwgMS4wKTtcbiAgICAgICAgICBvdXRwdXQudGV4Q29vcmQgPSBwb3NbdmVydGV4SW5kZXhdICogMC41ICsgMC41O1xuICAgICAgICAgIHJldHVybiBvdXRwdXQ7XG4gICAgICAgIH1cblxuICAgICAgICBAZ3JvdXAoMCkgQGJpbmRpbmcoMCkgdmFyIGN1YmVtYXBUZXh0dXJlOiB0ZXh0dXJlX2N1YmU8ZjMyPjtcbiAgICAgICAgQGdyb3VwKDApIEBiaW5kaW5nKDEpIHZhciBjdWJlbWFwU2FtcGxlcjogc2FtcGxlcjtcblxuICAgICAgICBzdHJ1Y3QgVW5pZm9ybXMge1xuICAgICAgICAgIGZhY2VJbmRleDogaTMyLFxuICAgICAgICAgIGlzSGRyOiBpMzIsXG4gICAgICAgIH07XG4gICAgICAgIEBncm91cCgwKSBAYmluZGluZygyKSB2YXI8dW5pZm9ybT4gdW5pZm9ybXM6IFVuaWZvcm1zO1xuXG4gICAgICAgIGZuIGdldERpcmVjdGlvbihmYWNlOiBpMzIsIHV2OiB2ZWMyZikgLT4gdmVjM2Yge1xuICAgICAgICAgIHZhciBzdCA9IHV2ICogMi4wIC0gMS4wO1xuICAgICAgICAgIGlmIChmYWNlID09IDApIHsgcmV0dXJuIHZlYzNmKCAxLjAsIC1zdC55LCAtc3QueCk7IH0gLy8gK1hcbiAgICAgICAgICBpZiAoZmFjZSA9PSAxKSB7IHJldHVybiB2ZWMzZigtMS4wLCAtc3QueSwgIHN0LngpOyB9IC8vIC1YXG4gICAgICAgICAgaWYgKGZhY2UgPT0gMikgeyByZXR1cm4gdmVjM2YoIHN0LngsICAxLjAsICBzdC55KTsgfSAvLyArWVxuICAgICAgICAgIGlmIChmYWNlID09IDMpIHsgcmV0dXJuIHZlYzNmKCBzdC54LCAtMS4wLCAtc3QueSk7IH0gLy8gLVlcbiAgICAgICAgICBpZiAoZmFjZSA9PSA0KSB7IHJldHVybiB2ZWMzZiggc3QueCwgLXN0LnksICAxLjApOyB9IC8vICtaXG4gICAgICAgICAgcmV0dXJuIHZlYzNmKC1zdC54LCAtc3QueSwgLTEuMCk7IC8vIC1aXG4gICAgICAgIH1cblxuICAgICAgICBAZnJhZ21lbnRcbiAgICAgICAgZm4gZnJhZ21lbnRNYWluKGlucHV0OiBWZXJ0ZXhPdXRwdXQpIC0+IEBsb2NhdGlvbigwKSB2ZWM0ZiB7XG4gICAgICAgICAgLy8gRmxpcCBZIGNvb3JkaW5hdGUgdG8gbWF0Y2ggV2ViR1BVJ3MgdG9wLWxlZnQgb3JpZ2luIGNvb3JkaW5hdGUgc3lzdGVtXG4gICAgICAgICAgdmFyIGZsaXBwZWRUZXhDb29yZCA9IHZlYzJmKGlucHV0LnRleENvb3JkLngsIDEuMCAtIGlucHV0LnRleENvb3JkLnkpO1xuICAgICAgICAgIHZhciBkaXIgPSBub3JtYWxpemUoZ2V0RGlyZWN0aW9uKHVuaWZvcm1zLmZhY2VJbmRleCwgZmxpcHBlZFRleENvb3JkKSk7XG4gICAgICAgICAgdmFyIGNvbG9yID0gdGV4dHVyZVNhbXBsZShjdWJlbWFwVGV4dHVyZSwgY3ViZW1hcFNhbXBsZXIsIGRpcikucmdiO1xuXG4gICAgICAgICAgLy8gT25seSBhcHBseSB0b25lIG1hcHBpbmcgYW5kIGdhbW1hIGNvcnJlY3Rpb24gZm9yIEhEUiB0ZXh0dXJlc1xuICAgICAgICAgIC8vIExEUiB0ZXh0dXJlcyAoZS5nLiwgcmdiYTh1bm9ybSkgc2hvdWxkIHBhc3MgdGhyb3VnaCB1bmNoYW5nZWRcbiAgICAgICAgICBpZiAodW5pZm9ybXMuaXNIZHIgIT0gMCkge1xuICAgICAgICAgICAgLy8gUmVpbmhhcmQgdG9uZSBtYXBwaW5nXG4gICAgICAgICAgICBjb2xvciA9IGNvbG9yIC8gKDEuMCArIGNvbG9yKTtcblxuICAgICAgICAgICAgLy8gR2FtbWEgY29ycmVjdGlvblxuICAgICAgICAgICAgY29sb3IgPSBwb3coY29sb3IsIHZlYzNmKDEuMCAvIDIuMikpO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIHJldHVybiB2ZWM0Zihjb2xvciwgMS4wKTtcbiAgICAgICAgfVxuICAgICAgYCxcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSByZW5kZXIgcGlwZWxpbmVcbiAgICBjb25zdCBwaXBlbGluZSA9IGdwdURldmljZS5jcmVhdGVSZW5kZXJQaXBlbGluZSh7XG4gICAgICBsYXlvdXQ6ICdhdXRvJyxcbiAgICAgIHZlcnRleDoge1xuICAgICAgICBtb2R1bGU6IHNoYWRlck1vZHVsZSxcbiAgICAgICAgZW50cnlQb2ludDogJ3ZlcnRleE1haW4nLFxuICAgICAgfSxcbiAgICAgIGZyYWdtZW50OiB7XG4gICAgICAgIG1vZHVsZTogc2hhZGVyTW9kdWxlLFxuICAgICAgICBlbnRyeVBvaW50OiAnZnJhZ21lbnRNYWluJyxcbiAgICAgICAgdGFyZ2V0czogW3sgZm9ybWF0OiAncmdiYTh1bm9ybScgfV0sXG4gICAgICB9LFxuICAgICAgcHJpbWl0aXZlOiB7XG4gICAgICAgIHRvcG9sb2d5OiAndHJpYW5nbGUtc3RyaXAnLFxuICAgICAgfSxcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgd2l0aCBDb3B5U3JjIHVzYWdlXG4gICAgY29uc3QgcmVuZGVyVGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHtcbiAgICAgIHNpemU6IFt3aWR0aCwgaGVpZ2h0XSxcbiAgICAgIGZvcm1hdDogJ3JnYmE4dW5vcm0nLFxuICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5SRU5ERVJfQVRUQUNITUVOVCB8IEdQVVRleHR1cmVVc2FnZS5DT1BZX1NSQyxcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSBzYW1wbGVyXG4gICAgY29uc3Qgc2FtcGxlciA9IGdwdURldmljZS5jcmVhdGVTYW1wbGVyKHtcbiAgICAgIG1hZ0ZpbHRlcjogJ2xpbmVhcicsXG4gICAgICBtaW5GaWx0ZXI6ICdsaW5lYXInLFxuICAgIH0pO1xuXG4gICAgLy8gQ3JlYXRlIHVuaWZvcm0gYnVmZmVyIGZvciBmYWNlIGluZGV4IGFuZCBIRFIgZmxhZ1xuICAgIGNvbnN0IHVuaWZvcm1CdWZmZXIgPSBncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIHNpemU6IDE2LCAvLyBBbGlnbiB0byAxNiBieXRlcyAoMiBpMzIgdmFsdWVzID0gOCBieXRlcywgcGFkZGVkIHRvIDE2KVxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlVOSUZPUk0gfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICB9KTtcbiAgICBncHVEZXZpY2UucXVldWUud3JpdGVCdWZmZXIodW5pZm9ybUJ1ZmZlciwgMCwgbmV3IEludDMyQXJyYXkoW2ZhY2VJbmRleCwgaXNIZHJGb3JtYXQgPyAxIDogMF0pKTtcblxuICAgIC8vIENyZWF0ZSB0ZXh0dXJlIHZpZXcgZm9yIGN1YmVtYXBcbiAgICBjb25zdCBjdWJlVGV4dHVyZVZpZXcgPSBncHVUZXh0dXJlLmNyZWF0ZVZpZXcoe1xuICAgICAgZGltZW5zaW9uOiAnY3ViZScsXG4gICAgfSk7XG5cbiAgICAvLyBDcmVhdGUgYmluZCBncm91cFxuICAgIGNvbnN0IGJpbmRHcm91cCA9IGdwdURldmljZS5jcmVhdGVCaW5kR3JvdXAoe1xuICAgICAgbGF5b3V0OiBwaXBlbGluZS5nZXRCaW5kR3JvdXBMYXlvdXQoMCksXG4gICAgICBlbnRyaWVzOiBbXG4gICAgICAgIHsgYmluZGluZzogMCwgcmVzb3VyY2U6IGN1YmVUZXh0dXJlVmlldyB9LFxuICAgICAgICB7IGJpbmRpbmc6IDEsIHJlc291cmNlOiBzYW1wbGVyIH0sXG4gICAgICAgIHsgYmluZGluZzogMiwgcmVzb3VyY2U6IHsgYnVmZmVyOiB1bmlmb3JtQnVmZmVyIH0gfSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICAvLyBSZW5kZXJcbiAgICBjb25zdCBjb21tYW5kRW5jb2RlciA9IGdwdURldmljZS5jcmVhdGVDb21tYW5kRW5jb2RlcigpO1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBjb21tYW5kRW5jb2Rlci5iZWdpblJlbmRlclBhc3Moe1xuICAgICAgY29sb3JBdHRhY2htZW50czogW1xuICAgICAgICB7XG4gICAgICAgICAgdmlldzogcmVuZGVyVGV4dHVyZS5jcmVhdGVWaWV3KCksXG4gICAgICAgICAgY2xlYXJWYWx1ZTogeyByOiAwLCBnOiAwLCBiOiAwLCBhOiAxIH0sXG4gICAgICAgICAgbG9hZE9wOiAnY2xlYXInLFxuICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH0sXG4gICAgICBdLFxuICAgIH0pO1xuXG4gICAgcmVuZGVyUGFzcy5zZXRQaXBlbGluZShwaXBlbGluZSk7XG4gICAgcmVuZGVyUGFzcy5zZXRCaW5kR3JvdXAoMCwgYmluZEdyb3VwKTtcbiAgICByZW5kZXJQYXNzLmRyYXcoNCk7XG4gICAgcmVuZGVyUGFzcy5lbmQoKTtcblxuICAgIC8vIENvcHkgcmVuZGVyIHRleHR1cmUgdG8gYnVmZmVyXG4gICAgY29uc3QgYnl0ZXNQZXJSb3cgPSBNYXRoLmNlaWwoKHdpZHRoICogNCkgLyAyNTYpICogMjU2O1xuICAgIGNvbnN0IGJ1ZmZlciA9IGdwdURldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgc2l6ZTogYnl0ZXNQZXJSb3cgKiBoZWlnaHQsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QgfCBHUFVCdWZmZXJVc2FnZS5NQVBfUkVBRCxcbiAgICB9KTtcblxuICAgIGNvbW1hbmRFbmNvZGVyLmNvcHlUZXh0dXJlVG9CdWZmZXIoeyB0ZXh0dXJlOiByZW5kZXJUZXh0dXJlIH0sIHsgYnVmZmVyLCBieXRlc1BlclJvdyB9LCB7IHdpZHRoLCBoZWlnaHQgfSk7XG5cbiAgICBncHVEZXZpY2UucXVldWUuc3VibWl0KFtjb21tYW5kRW5jb2Rlci5maW5pc2goKV0pO1xuXG4gICAgLy8gUmVhZCBiYWNrIGRhdGFcbiAgICBhd2FpdCBidWZmZXIubWFwQXN5bmMoR1BVTWFwTW9kZS5SRUFEKTtcbiAgICBjb25zdCBhcnJheUJ1ZmZlciA9IGJ1ZmZlci5nZXRNYXBwZWRSYW5nZSgpO1xuXG4gICAgY29uc3QgdGV4dHVyZURhdGEgPSBuZXcgVWludDhBcnJheSh3aWR0aCAqIGhlaWdodCAqIDQpO1xuICAgIGNvbnN0IHNyY0FycmF5ID0gbmV3IFVpbnQ4QXJyYXkoYXJyYXlCdWZmZXIpO1xuICAgIGZvciAobGV0IHkgPSAwOyB5IDwgaGVpZ2h0OyB5KyspIHtcbiAgICAgIGNvbnN0IHNyY09mZnNldCA9IHkgKiBieXRlc1BlclJvdztcbiAgICAgIGNvbnN0IGRzdE9mZnNldCA9IHkgKiB3aWR0aCAqIDQ7XG4gICAgICB0ZXh0dXJlRGF0YS5zZXQoc3JjQXJyYXkuc2xpY2Uoc3JjT2Zmc2V0LCBzcmNPZmZzZXQgKyB3aWR0aCAqIDQpLCBkc3RPZmZzZXQpO1xuICAgIH1cblxuICAgIGJ1ZmZlci51bm1hcCgpO1xuXG4gICAgLy8gQ2xlYW51cFxuICAgIGJ1ZmZlci5kZXN0cm95KCk7XG4gICAgdW5pZm9ybUJ1ZmZlci5kZXN0cm95KCk7XG4gICAgcmVuZGVyVGV4dHVyZS5kZXN0cm95KCk7XG5cbiAgICByZXR1cm4gdGV4dHVyZURhdGE7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIG1pcG1hcHMgZm9yIGEgdGV4dHVyZSB1c2luZyByZW5kZXIgcGFzc2VzIChpbmNsdWRpbmcgQ3ViZU1hcCBzdXBwb3J0KS5cbiAgICogVGhpcyBpcyBhbiBvcHRpbWl6ZWQgbWV0aG9kIGFkYXB0ZWQgZnJvbSBXZWJHUFUgYmVzdCBwcmFjdGljZXMgdGhhdCB1c2VzXG4gICAqIGEgY3VzdG9tIHNoYWRlciB0byBnZW5lcmF0ZSBlYWNoIG1pcG1hcCBsZXZlbCBmcm9tIHRoZSBwcmV2aW91cyBvbmUuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIEFkYXB0ZWQgZnJvbTogaHR0cHM6Ly90b2ppLmRldi93ZWJncHUtYmVzdC1wcmFjdGljZXMvaW1nLXRleHR1cmVzI2dlbmVyYXRpbmctbWlwbWFwc1xuICAgKiBAcGFyYW0gdGV4dHVyZSAtIFRoZSBHUFUgdGV4dHVyZSB0byBnZW5lcmF0ZSBtaXBtYXBzIGZvclxuICAgKiBAcGFyYW0gdGV4dHVyZURlc2NyaXB0b3IgLSBEZXNjcmlwdG9yIGNvbnRhaW5pbmcgdGV4dHVyZSBmb3JtYXQgYW5kIGRpbWVuc2lvbnNcbiAgICovXG4gIGdlbmVyYXRlTWlwbWFwcyh0ZXh0dXJlOiBHUFVUZXh0dXJlLCB0ZXh0dXJlRGVzY3JpcHRvcjogR1BVVGV4dHVyZURlc2NyaXB0b3IpIHtcbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuXG4gICAgaWYgKHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNTaGFkZXJNb2R1bGUgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2dlbmVyYXRlTWlwbWFwc1NoYWRlck1vZHVsZSA9IGdwdURldmljZS5jcmVhdGVTaGFkZXJNb2R1bGUoe1xuICAgICAgICBjb2RlOiAvKiB3Z3NsICovIGBcbiAgICAgICAgICB2YXI8cHJpdmF0ZT4gcG9zIDogYXJyYXk8dmVjMmYsIDQ+ID0gYXJyYXk8dmVjMmYsIDQ+KFxuICAgICAgICAgICAgdmVjMmYoLTEsIDEpLCB2ZWMyZigxLCAxKSxcbiAgICAgICAgICAgIHZlYzJmKC0xLCAtMSksIHZlYzJmKDEsIC0xKSk7XG5cbiAgICAgICAgICBzdHJ1Y3QgVmVydGV4T3V0cHV0IHtcbiAgICAgICAgICAgIEBidWlsdGluKHBvc2l0aW9uKSBwb3NpdGlvbiA6IHZlYzRmLFxuICAgICAgICAgICAgQGxvY2F0aW9uKDApIHRleENvb3JkIDogdmVjMmYsXG4gICAgICAgICAgfTtcblxuICAgICAgICAgIEB2ZXJ0ZXhcbiAgICAgICAgICBmbiB2ZXJ0ZXhNYWluKEBidWlsdGluKHZlcnRleF9pbmRleCkgdmVydGV4SW5kZXggOiB1MzIpIC0+IFZlcnRleE91dHB1dCB7XG4gICAgICAgICAgICB2YXIgb3V0cHV0IDogVmVydGV4T3V0cHV0O1xuICAgICAgICAgICAgb3V0cHV0LnRleENvb3JkID0gcG9zW3ZlcnRleEluZGV4XSAqIHZlYzJmKDAuNSwgLTAuNSkgKyB2ZWMyZigwLjUpO1xuICAgICAgICAgICAgb3V0cHV0LnBvc2l0aW9uID0gdmVjNGYocG9zW3ZlcnRleEluZGV4XSwgMCwgMSk7XG4gICAgICAgICAgICByZXR1cm4gb3V0cHV0O1xuICAgICAgICAgIH1cblxuICAgICAgICAgIEBncm91cCgwKSBAYmluZGluZygwKSB2YXIgaW1nU2FtcGxlciA6IHNhbXBsZXI7XG4gICAgICAgICAgQGdyb3VwKDApIEBiaW5kaW5nKDEpIHZhciBpbWcgOiB0ZXh0dXJlXzJkPGYzMj47XG5cbiAgICAgICAgICBAZnJhZ21lbnRcbiAgICAgICAgICBmbiBmcmFnbWVudE1haW4oQGxvY2F0aW9uKDApIHRleENvb3JkIDogdmVjMmYpIC0+IEBsb2NhdGlvbigwKSB2ZWM0ZiB7XG4gICAgICAgICAgICByZXR1cm4gdGV4dHVyZVNhbXBsZShpbWcsIGltZ1NhbXBsZXIsIHRleENvb3JkKTtcbiAgICAgICAgICB9XG4gICAgICAgIGAsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2dlbmVyYXRlTWlwbWFwc1BpcGVsaW5lICE9IG51bGwgJiYgdGV4dHVyZURlc2NyaXB0b3IuZm9ybWF0ICE9PSB0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzRm9ybWF0KSB7XG4gICAgICB0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzUGlwZWxpbmUgPSB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzUGlwZWxpbmUgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2dlbmVyYXRlTWlwbWFwc0JpbmRHcm91cExheW91dCA9IGdwdURldmljZS5jcmVhdGVCaW5kR3JvdXBMYXlvdXQoe1xuICAgICAgICBlbnRyaWVzOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgYmluZGluZzogMCxcbiAgICAgICAgICAgIHZpc2liaWxpdHk6IEdQVVNoYWRlclN0YWdlLkZSQUdNRU5ULFxuICAgICAgICAgICAgc2FtcGxlcjoge1xuICAgICAgICAgICAgICB0eXBlOiAnZmlsdGVyaW5nJyxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBiaW5kaW5nOiAxLFxuICAgICAgICAgICAgdmlzaWJpbGl0eTogR1BVU2hhZGVyU3RhZ2UuRlJBR01FTlQsXG4gICAgICAgICAgICB0ZXh0dXJlOiB7XG4gICAgICAgICAgICAgIHZpZXdEaW1lbnNpb246ICcyZCcsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgIH0sXG4gICAgICAgIF0sXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IHBpcGVsaW5lTGF5b3V0ID0gZ3B1RGV2aWNlLmNyZWF0ZVBpcGVsaW5lTGF5b3V0KHtcbiAgICAgICAgYmluZEdyb3VwTGF5b3V0czogW3RoaXMuX19nZW5lcmF0ZU1pcG1hcHNCaW5kR3JvdXBMYXlvdXRdLFxuICAgICAgfSk7XG4gICAgICB0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzUGlwZWxpbmUgPSBncHVEZXZpY2UuY3JlYXRlUmVuZGVyUGlwZWxpbmUoe1xuICAgICAgICBsYXlvdXQ6IHBpcGVsaW5lTGF5b3V0LFxuICAgICAgICB2ZXJ0ZXg6IHtcbiAgICAgICAgICBtb2R1bGU6IHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNTaGFkZXJNb2R1bGUsXG4gICAgICAgICAgZW50cnlQb2ludDogJ3ZlcnRleE1haW4nLFxuICAgICAgICB9LFxuICAgICAgICBmcmFnbWVudDoge1xuICAgICAgICAgIG1vZHVsZTogdGhpcy5fX2dlbmVyYXRlTWlwbWFwc1NoYWRlck1vZHVsZSxcbiAgICAgICAgICBlbnRyeVBvaW50OiAnZnJhZ21lbnRNYWluJyxcbiAgICAgICAgICB0YXJnZXRzOiBbXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgIGZvcm1hdDogdGV4dHVyZURlc2NyaXB0b3IuZm9ybWF0LFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICBdLFxuICAgICAgICB9LFxuICAgICAgICBwcmltaXRpdmU6IHtcbiAgICAgICAgICB0b3BvbG9neTogJ3RyaWFuZ2xlLXN0cmlwJyxcbiAgICAgICAgICBzdHJpcEluZGV4Rm9ybWF0OiAndWludDMyJyxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuICAgICAgdGhpcy5fX2dlbmVyYXRlTWlwbWFwc0Zvcm1hdCA9IHRleHR1cmVEZXNjcmlwdG9yLmZvcm1hdDtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX2dlbmVyYXRlTWlwbWFwc1NhbXBsZXIgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2dlbmVyYXRlTWlwbWFwc1NhbXBsZXIgPSBncHVEZXZpY2UuY3JlYXRlU2FtcGxlcih7IG1pbkZpbHRlcjogJ2xpbmVhcicgfSk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2ZsdXNoUmVuZGVyUGFzc1dvcmsoKTtcbiAgICBjb25zdCBpc0N1YmVtYXAgPSB0ZXh0dXJlLmRpbWVuc2lvbiA9PT0gJzJkJyAmJiB0ZXh0dXJlLmRlcHRoT3JBcnJheUxheWVycyA9PT0gNjtcbiAgICBjb25zdCBsYXllckNvdW50ID0gaXNDdWJlbWFwID8gNiA6IDE7XG5cbiAgICBmb3IgKGxldCBsYXllciA9IDA7IGxheWVyIDwgbGF5ZXJDb3VudDsgKytsYXllcikge1xuICAgICAgY29uc3Qgc3JjVGV4dHVyZVZpZXdzTWFwID0gdGhpcy5fX3NyY1RleHR1cmVWaWV3c0ZvckdlbmVyYXRpbmdNaXBtYXBzLmdldCh0ZXh0dXJlKTtcbiAgICAgIGlmIChzcmNUZXh0dXJlVmlld3NNYXAgPT0gbnVsbCB8fCBzcmNUZXh0dXJlVmlld3NNYXBbbGF5ZXJdID09IG51bGwpIHtcbiAgICAgICAgY29uc3Qgc3JjVmlldyA9IHRleHR1cmUuY3JlYXRlVmlldyh7XG4gICAgICAgICAgZGltZW5zaW9uOiAnMmQnLFxuICAgICAgICAgIGJhc2VNaXBMZXZlbDogMCxcbiAgICAgICAgICBtaXBMZXZlbENvdW50OiAxLFxuICAgICAgICAgIGJhc2VBcnJheUxheWVyOiBsYXllcixcbiAgICAgICAgICBhcnJheUxheWVyQ291bnQ6IDEsXG4gICAgICAgIH0pO1xuICAgICAgICBpZiAoc3JjVGV4dHVyZVZpZXdzTWFwID09IG51bGwpIHtcbiAgICAgICAgICB0aGlzLl9fc3JjVGV4dHVyZVZpZXdzRm9yR2VuZXJhdGluZ01pcG1hcHMuc2V0KHRleHR1cmUsIFtdKTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fc3JjVGV4dHVyZVZpZXdzRm9yR2VuZXJhdGluZ01pcG1hcHMuZ2V0KHRleHR1cmUpIVtsYXllcl0gPSBzcmNWaWV3O1xuICAgICAgfVxuICAgICAgbGV0IHNyY1ZpZXcgPSB0aGlzLl9fc3JjVGV4dHVyZVZpZXdzRm9yR2VuZXJhdGluZ01pcG1hcHMuZ2V0KHRleHR1cmUpIVtsYXllcl07XG5cbiAgICAgIGZvciAobGV0IGkgPSAxOyBpIDwgdGV4dHVyZURlc2NyaXB0b3IubWlwTGV2ZWxDb3VudCE7ICsraSkge1xuICAgICAgICBjb25zdCBkc3RUZXh0dXJlVmlld3NNYXAgPSB0aGlzLl9fZHN0VGV4dHVyZVZpZXdzRm9yR2VuZXJhdGluZ01pcG1hcHMuZ2V0KHRleHR1cmUpO1xuICAgICAgICBpZiAoZHN0VGV4dHVyZVZpZXdzTWFwID09IG51bGwgfHwgZHN0VGV4dHVyZVZpZXdzTWFwW2xheWVyXSA9PSBudWxsIHx8IGRzdFRleHR1cmVWaWV3c01hcFtsYXllcl1baV0gPT0gbnVsbCkge1xuICAgICAgICAgIGNvbnN0IGRzdFZpZXcgPSB0ZXh0dXJlLmNyZWF0ZVZpZXcoe1xuICAgICAgICAgICAgZGltZW5zaW9uOiAnMmQnLFxuICAgICAgICAgICAgYmFzZU1pcExldmVsOiBpLFxuICAgICAgICAgICAgbWlwTGV2ZWxDb3VudDogMSxcbiAgICAgICAgICAgIGJhc2VBcnJheUxheWVyOiBsYXllcixcbiAgICAgICAgICAgIGFycmF5TGF5ZXJDb3VudDogMSxcbiAgICAgICAgICB9KTtcblxuICAgICAgICAgIGlmIChkc3RUZXh0dXJlVmlld3NNYXAgPT0gbnVsbCkge1xuICAgICAgICAgICAgdGhpcy5fX2RzdFRleHR1cmVWaWV3c0ZvckdlbmVyYXRpbmdNaXBtYXBzLnNldCh0ZXh0dXJlLCBbXSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIGlmICh0aGlzLl9fZHN0VGV4dHVyZVZpZXdzRm9yR2VuZXJhdGluZ01pcG1hcHMuZ2V0KHRleHR1cmUpIVtsYXllcl0gPT0gbnVsbCkge1xuICAgICAgICAgICAgdGhpcy5fX2RzdFRleHR1cmVWaWV3c0ZvckdlbmVyYXRpbmdNaXBtYXBzLmdldCh0ZXh0dXJlKSFbbGF5ZXJdID0gW107XG4gICAgICAgICAgfVxuICAgICAgICAgIHRoaXMuX19kc3RUZXh0dXJlVmlld3NGb3JHZW5lcmF0aW5nTWlwbWFwcy5nZXQodGV4dHVyZSkhW2xheWVyXVtpXSA9IGRzdFZpZXc7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgZHN0VmlldyA9IHRoaXMuX19kc3RUZXh0dXJlVmlld3NGb3JHZW5lcmF0aW5nTWlwbWFwcy5nZXQodGV4dHVyZSkhW2xheWVyXVtpXTtcblxuICAgICAgICBjb25zdCBwYXNzRW5jb2RlciA9IHRoaXMuX19jb21tYW5kRW5jb2RlciEuYmVnaW5SZW5kZXJQYXNzKHtcbiAgICAgICAgICBjb2xvckF0dGFjaG1lbnRzOiBbXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgIHZpZXc6IGRzdFZpZXcsXG4gICAgICAgICAgICAgIGxvYWRPcDogJ2xvYWQnLFxuICAgICAgICAgICAgICBzdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICBdLFxuICAgICAgICB9KTtcblxuICAgICAgICBjb25zdCBiaW5kR3JvdXBzTWFwID0gdGhpcy5fX2JpbmRHcm91cHNGb3JHZW5lcmF0aW5nTWlwbWFwcy5nZXQodGV4dHVyZSk7XG4gICAgICAgIGlmIChiaW5kR3JvdXBzTWFwID09IG51bGwgfHwgYmluZEdyb3Vwc01hcFtsYXllcl0gPT0gbnVsbCB8fCBiaW5kR3JvdXBzTWFwW2xheWVyXVtpXSA9PSBudWxsKSB7XG4gICAgICAgICAgY29uc3QgYmluZEdyb3VwID0gZ3B1RGV2aWNlLmNyZWF0ZUJpbmRHcm91cCh7XG4gICAgICAgICAgICBsYXlvdXQ6IHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNCaW5kR3JvdXBMYXlvdXQhLFxuICAgICAgICAgICAgZW50cmllczogW1xuICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgYmluZGluZzogMCxcbiAgICAgICAgICAgICAgICByZXNvdXJjZTogdGhpcy5fX2dlbmVyYXRlTWlwbWFwc1NhbXBsZXIsXG4gICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICBiaW5kaW5nOiAxLFxuICAgICAgICAgICAgICAgIHJlc291cmNlOiBzcmNWaWV3LFxuICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgXSxcbiAgICAgICAgICB9KTtcblxuICAgICAgICAgIGlmIChiaW5kR3JvdXBzTWFwID09IG51bGwpIHtcbiAgICAgICAgICAgIHRoaXMuX19iaW5kR3JvdXBzRm9yR2VuZXJhdGluZ01pcG1hcHMuc2V0KHRleHR1cmUsIFtdKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgaWYgKHRoaXMuX19iaW5kR3JvdXBzRm9yR2VuZXJhdGluZ01pcG1hcHMuZ2V0KHRleHR1cmUpIVtsYXllcl0gPT0gbnVsbCkge1xuICAgICAgICAgICAgdGhpcy5fX2JpbmRHcm91cHNGb3JHZW5lcmF0aW5nTWlwbWFwcy5nZXQodGV4dHVyZSkhW2xheWVyXSA9IFtdO1xuICAgICAgICAgIH1cbiAgICAgICAgICB0aGlzLl9fYmluZEdyb3Vwc0ZvckdlbmVyYXRpbmdNaXBtYXBzLmdldCh0ZXh0dXJlKSFbbGF5ZXJdW2ldID0gYmluZEdyb3VwO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGJpbmRHcm91cCA9IHRoaXMuX19iaW5kR3JvdXBzRm9yR2VuZXJhdGluZ01pcG1hcHMuZ2V0KHRleHR1cmUpIVtsYXllcl1baV07XG4gICAgICAgIC8vIFJlbmRlclxuICAgICAgICBwYXNzRW5jb2Rlci5zZXRQaXBlbGluZSh0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzUGlwZWxpbmUpO1xuICAgICAgICBwYXNzRW5jb2Rlci5zZXRCaW5kR3JvdXAoMCwgYmluZEdyb3VwKTtcbiAgICAgICAgcGFzc0VuY29kZXIuZHJhdyg0KTtcbiAgICAgICAgcGFzc0VuY29kZXIuZW5kKCk7XG5cbiAgICAgICAgc3JjVmlldyA9IGRzdFZpZXc7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSB0ZXh0dXJlIHNhbXBsZXIgd2l0aCB0aGUgc3BlY2lmaWVkIGZpbHRlcmluZyBhbmQgd3JhcHBpbmcgcGFyYW1ldGVycy5cbiAgICogVGhlIHNhbXBsZXIgZGVmaW5lcyBob3cgdGV4dHVyZXMgYXJlIGZpbHRlcmVkIGFuZCB3cmFwcGVkIHdoZW4gYWNjZXNzZWQgaW4gc2hhZGVycy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0aGUgc2FtcGxlclxuICAgKiBAcGFyYW0gcGFyYW1zLm1hZ0ZpbHRlciAtIE1hZ25pZmljYXRpb24gZmlsdGVyIG1vZGVcbiAgICogQHBhcmFtIHBhcmFtcy5taW5GaWx0ZXIgLSBNaW5pZmljYXRpb24gZmlsdGVyIG1vZGVcbiAgICogQHBhcmFtIHBhcmFtcy53cmFwUyAtIFdyYXBwaW5nIG1vZGUgZm9yIFMgKFUpIHRleHR1cmUgY29vcmRpbmF0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLndyYXBUIC0gV3JhcHBpbmcgbW9kZSBmb3IgVCAoVikgdGV4dHVyZSBjb29yZGluYXRlXG4gICAqIEBwYXJhbSBwYXJhbXMud3JhcFIgLSBXcmFwcGluZyBtb2RlIGZvciBSIChXKSB0ZXh0dXJlIGNvb3JkaW5hdGVcbiAgICogQHBhcmFtIHBhcmFtcy5hbmlzb3Ryb3B5IC0gV2hldGhlciB0byBlbmFibGUgYW5pc290cm9waWMgZmlsdGVyaW5nXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCBzYW1wbGVyIHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlU2FtcGxlcih7XG4gICAgbWFnRmlsdGVyLFxuICAgIG1pbkZpbHRlcixcbiAgICB3cmFwUyxcbiAgICB3cmFwVCxcbiAgICB3cmFwUixcbiAgICBhbmlzb3Ryb3B5LFxuICB9OiB7XG4gICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgd3JhcFI6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIGFuaXNvdHJvcHk6IGJvb2xlYW47XG4gIH0pOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCBtYXhBbmlzb3Ryb3B5ID0gYW5pc290cm9weSA/IDQgOiAxO1xuXG4gICAgY29uc3QgZGVzYyA9IHtcbiAgICAgIG1hZ0ZpbHRlcjogbWFnRmlsdGVyLndlYmdwdSBhcyBHUFVGaWx0ZXJNb2RlLFxuICAgICAgbWluRmlsdGVyOiBtaW5GaWx0ZXIud2ViZ3B1IGFzIEdQVUZpbHRlck1vZGUsXG4gICAgICBtaXBtYXBGaWx0ZXI6XG4gICAgICAgIG1pbkZpbHRlciA9PT0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXIgfHwgbWluRmlsdGVyID09PSBUZXh0dXJlUGFyYW1ldGVyLk5lYXJlc3RNaXBtYXBMaW5lYXJcbiAgICAgICAgICA/ICdsaW5lYXInXG4gICAgICAgICAgOiAnbmVhcmVzdCcsXG4gICAgICBhZGRyZXNzTW9kZVU6IHdyYXBTLndlYmdwdSBhcyBHUFVBZGRyZXNzTW9kZSxcbiAgICAgIGFkZHJlc3NNb2RlVjogd3JhcFQud2ViZ3B1IGFzIEdQVUFkZHJlc3NNb2RlLFxuICAgICAgYWRkcmVzc01vZGVXOiB3cmFwUi53ZWJncHUgYXMgR1BVQWRkcmVzc01vZGUsXG4gICAgICAvLyBsb2RNaW5DbGFtcDogMCxcbiAgICAgIC8vIGxvZE1heENsYW1wOiAzMixcbiAgICAgIG1heEFuaXNvdHJvcHksXG4gICAgfSBhcyBHUFVTYW1wbGVyRGVzY3JpcHRvcjtcblxuICAgIGlmIChkZXNjLm1hZ0ZpbHRlciA9PT0gJ25lYXJlc3QnIHx8IGRlc2MubWluRmlsdGVyID09PSAnbmVhcmVzdCcgfHwgZGVzYy5taXBtYXBGaWx0ZXIgPT09ICduZWFyZXN0Jykge1xuICAgICAgZGVzYy5tYXhBbmlzb3Ryb3B5ID0gMTtcbiAgICB9XG5cbiAgICBjb25zdCBzYW1wbGVyID0gZ3B1RGV2aWNlLmNyZWF0ZVNhbXBsZXIoZGVzYyk7XG5cbiAgICBjb25zdCBzYW1wbGVySGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2Uoc2FtcGxlcik7XG5cbiAgICByZXR1cm4gc2FtcGxlckhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgV2ViR1BVIHZlcnRleCBidWZmZXIgZnJvbSBhbiBhY2Nlc3NvciBjb250YWluaW5nIHZlcnRleCBkYXRhLlxuICAgKiBUaGUgYnVmZmVyIGlzIGNyZWF0ZWQgd2l0aCB0aGUgYXBwcm9wcmlhdGUgc2l6ZSBhbmQgdGhlIGRhdGEgaXMgdXBsb2FkZWQgaW1tZWRpYXRlbHkuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIEFjY2Vzc29yIGNvbnRhaW5pbmcgdGhlIHZlcnRleCBkYXRhIHRvIHVwbG9hZFxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgdmVydGV4IGJ1ZmZlclxuICAgKi9cbiAgcHVibGljIGNyZWF0ZVZlcnRleEJ1ZmZlcihhY2Nlc3NvcjogQWNjZXNzb3IpOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX19hbGxvY2F0ZVZlcnRleEJ1ZmZlclJhbmdlKGFjY2Vzc29yLmdldFVpbnQ4QXJyYXkoKSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIFdlYkdQVSB2ZXJ0ZXggYnVmZmVyIGZyb20gYSB0eXBlZCBhcnJheS5cbiAgICogVGhpcyBpcyBhIG1vcmUgZGlyZWN0IG1ldGhvZCB3aGVuIHlvdSBoYXZlIHJhdyB0eXBlZCBhcnJheSBkYXRhLlxuICAgKlxuICAgKiBAcGFyYW0gdHlwZWRBcnJheSAtIFRoZSB0eXBlZCBhcnJheSBjb250YWluaW5nIHZlcnRleCBkYXRhXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCB2ZXJ0ZXggYnVmZmVyIHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhCdWZmZXJGcm9tVHlwZWRBcnJheSh0eXBlZEFycmF5OiBUeXBlZEFycmF5KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fYWxsb2NhdGVWZXJ0ZXhCdWZmZXJSYW5nZShcbiAgICAgIG5ldyBVaW50OEFycmF5KHR5cGVkQXJyYXkuYnVmZmVyLCB0eXBlZEFycmF5LmJ5dGVPZmZzZXQsIHR5cGVkQXJyYXkuYnl0ZUxlbmd0aClcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFZlcnRleCBmb3JtYXRzIHRoYXQgbm9ybWFsaXplIGludGVnZXIgZGF0YSB0byBmbG9hdHMgaW5zaWRlIHRoZSBHUFUuXG4gICAqIFdlYkdQVSBvbmx5IHByb3ZpZGVzIHRoZXNlIGZvcm1hdHMgZm9yIHR3byBvciBmb3VyIGNvbXBvbmVudHMuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBfX25vcm1hbGl6ZWRWZXJ0ZXhGb3JtYXRzID0gbmV3IFNldDxzdHJpbmc+KFtcbiAgICAndW5vcm04eDInLFxuICAgICd1bm9ybTh4NCcsXG4gICAgJ3Nub3JtOHgyJyxcbiAgICAnc25vcm04eDQnLFxuICAgICd1bm9ybTE2eDInLFxuICAgICd1bm9ybTE2eDQnLFxuICAgICdzbm9ybTE2eDInLFxuICAgICdzbm9ybTE2eDQnLFxuICBdKTtcblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgV2ViR1BVIHZlcnRleCBmb3JtYXQgZm9yIGFuIGF0dHJpYnV0ZSBhY2Nlc3Nvci5cbiAgICogQW4gYWNjZXNzb3Igd2l0aCB0aGUgbm9ybWFsaXplZCBmbGFnIHVzZXMgYSB1bm9ybS9zbm9ybSBmb3JtYXQgc28gdGhhdCB0aGUgR1BVIGNvbnZlcnRzXG4gICAqIGl0cyBpbnRlZ2VyIGRhdGEgdG8gdGhlIFswLCAxXSAvIFstMSwgMV0gcmFuZ2UgYmVmb3JlIHRoZSB2ZXJ0ZXggc2hhZGVyIHJlYWRzIGl0LlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBBY2Nlc3NvciBvZiB0aGUgdmVydGV4IGF0dHJpYnV0ZVxuICAgKiBAcmV0dXJucyBUaGUgdmVydGV4IGZvcm1hdCB0byBkZWNsYXJlIGluIHRoZSBwaXBlbGluZSBsYXlvdXRcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0VmVydGV4Rm9ybWF0KGFjY2Vzc29yOiBBY2Nlc3Nvcik6IEdQVVZlcnRleEZvcm1hdCB7XG4gICAgY29uc3QgY29tcG9uZW50VHlwZSA9IGFjY2Vzc29yLmNvbXBvbmVudFR5cGU7XG4gICAgY29uc3QgY29tcG9zaXRpb25UeXBlID0gYWNjZXNzb3IuY29tcG9zaXRpb25UeXBlO1xuICAgIGlmIChhY2Nlc3Nvci5ub3JtYWxpemVkKSB7XG4gICAgICBsZXQgcHJlZml4ID0gJyc7XG4gICAgICBpZiAoY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5VbnNpZ25lZEJ5dGUpIHtcbiAgICAgICAgcHJlZml4ID0gJ3Vub3JtOCc7XG4gICAgICB9IGVsc2UgaWYgKGNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuQnl0ZSkge1xuICAgICAgICBwcmVmaXggPSAnc25vcm04JztcbiAgICAgIH0gZWxzZSBpZiAoY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5VbnNpZ25lZFNob3J0KSB7XG4gICAgICAgIHByZWZpeCA9ICd1bm9ybTE2JztcbiAgICAgIH0gZWxzZSBpZiAoY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5TaG9ydCkge1xuICAgICAgICBwcmVmaXggPSAnc25vcm0xNic7XG4gICAgICB9XG4gICAgICBjb25zdCBub3JtYWxpemVkRm9ybWF0ID0gcHJlZml4ICsgY29tcG9zaXRpb25UeXBlLndlYmdwdTtcbiAgICAgIGlmIChwcmVmaXggIT09ICcnICYmIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX25vcm1hbGl6ZWRWZXJ0ZXhGb3JtYXRzLmhhcyhub3JtYWxpemVkRm9ybWF0KSkge1xuICAgICAgICByZXR1cm4gbm9ybWFsaXplZEZvcm1hdCBhcyBHUFVWZXJ0ZXhGb3JtYXQ7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiAoY29tcG9uZW50VHlwZS53ZWJncHUgKyBjb21wb3NpdGlvblR5cGUud2ViZ3B1KSBhcyBHUFVWZXJ0ZXhGb3JtYXQ7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIFdlYkdQVSBpbmRleCBidWZmZXIgZnJvbSBhbiBhY2Nlc3NvciBjb250YWluaW5nIGluZGV4IGRhdGEuXG4gICAqIEF1dG9tYXRpY2FsbHkgY29udmVydHMgVW5zaWduZWRCeXRlIGluZGljZXMgdG8gVW5zaWduZWRTaG9ydCBzaW5jZSBXZWJHUFVcbiAgICogZG9lc24ndCBzdXBwb3J0IDgtYml0IGluZGV4IGJ1ZmZlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIEFjY2Vzc29yIGNvbnRhaW5pbmcgdGhlIGluZGV4IGRhdGEgdG8gdXBsb2FkXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCBpbmRleCBidWZmZXIgcmVzb3VyY2VcbiAgICovXG4gIHB1YmxpYyBjcmVhdGVJbmRleEJ1ZmZlcihhY2Nlc3NvcjogQWNjZXNzb3IpOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX19hbGxvY2F0ZVZlcnRleEJ1ZmZlclJhbmdlKFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2dldEluZGV4RGF0YShhY2Nlc3NvcikpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGluZGV4IGRhdGEgb2YgYW4gYWNjZXNzb3IgaW4gYSBmb3JtYXQgV2ViR1BVIGFjY2VwdHMuXG4gICAqIFdlYkdQVSBkb2VzIG5vdCBzdXBwb3J0IDgtYml0IGluZGljZXMsIHNvIHRoZXkgYXJlIHdpZGVuZWQgdG8gMTYgYml0cy5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0SW5kZXhEYXRhKGFjY2Vzc29yOiBBY2Nlc3Nvcik6IFVpbnQ4QXJyYXkge1xuICAgIGlmIChhY2Nlc3Nvci5jb21wb25lbnRUeXBlICE9PSBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZSkge1xuICAgICAgcmV0dXJuIGFjY2Vzc29yLmdldFVpbnQ4QXJyYXkoKTtcbiAgICB9XG4gICAgY29uc3QgdHlwZWRBcnJheSA9IGFjY2Vzc29yLmdldFR5cGVkQXJyYXkoKTtcbiAgICBjb25zdCB1aW50MTZBcnJheSA9IG5ldyBVaW50MTZBcnJheSh0eXBlZEFycmF5Lmxlbmd0aCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0eXBlZEFycmF5Lmxlbmd0aDsgaSsrKSB7XG4gICAgICB1aW50MTZBcnJheVtpXSA9IHR5cGVkQXJyYXlbaV07XG4gICAgfVxuICAgIHJldHVybiBuZXcgVWludDhBcnJheSh1aW50MTZBcnJheS5idWZmZXIpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldFZlcnRleEJ1ZmZlckFyZW5hKCk6IFdlYkdwdUJ1ZmZlckFyZW5hIHtcbiAgICBpZiAodGhpcy5fX3ZlcnRleEJ1ZmZlckFyZW5hID09IG51bGwpIHtcbiAgICAgIHRoaXMuX192ZXJ0ZXhCdWZmZXJBcmVuYSA9IG5ldyBXZWJHcHVCdWZmZXJBcmVuYShcbiAgICAgICAgdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZSxcbiAgICAgICAgR1BVQnVmZmVyVXNhZ2UuVkVSVEVYIHwgR1BVQnVmZmVyVXNhZ2UuSU5ERVhcbiAgICAgICk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVyQXJlbmE7XG4gIH1cblxuICAvKipcbiAgICogVXBsb2FkcyB2ZXJ0ZXggb3IgaW5kZXggZGF0YSBpbnRvIHRoZSBzaGFyZWQgdmVydGV4IGJ1ZmZlciBhcmVuYSBhbmQgcmV0dXJucyBhIGhhbmRsZSB0byB0aGUgcmFuZ2UuXG4gICAqL1xuICBwcml2YXRlIF9fYWxsb2NhdGVWZXJ0ZXhCdWZmZXJSYW5nZShkYXRhOiBVaW50OEFycmF5KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IHJhbmdlID0gdGhpcy5fX2dldFZlcnRleEJ1ZmZlckFyZW5hKCkuYWxsb2NhdGUoZGF0YSk7XG4gICAgY29uc3QgaGFuZGxlID0gdGhpcy5nZXRSZXNvdXJjZU51bWJlcigpO1xuICAgIHRoaXMuX192ZXJ0ZXhCdWZmZXJSYW5nZXMuc2V0KGhhbmRsZSwgcmFuZ2UpO1xuICAgIHJldHVybiBoYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgYnVmZmVyIHJhbmdlIG9mIGEgdmVydGV4IG9yIGluZGV4IGJ1ZmZlciBoYW5kbGUuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldFZlcnRleEJ1ZmZlclJhbmdlKHJlc291cmNlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdwdUJ1ZmZlclJhbmdlIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlclJhbmdlcy5nZXQocmVzb3VyY2VIYW5kbGUpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3JlbGVhc2VWZXJ0ZXhCdWZmZXJSYW5nZShyZXNvdXJjZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBib29sZWFuIHtcbiAgICBjb25zdCByYW5nZSA9IHRoaXMuX192ZXJ0ZXhCdWZmZXJSYW5nZXMuZ2V0KHJlc291cmNlSGFuZGxlKTtcbiAgICBpZiAocmFuZ2UgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICB0aGlzLl9fdmVydGV4QnVmZmVyQXJlbmEhLnJlbGVhc2UocmFuZ2UpO1xuICAgIHRoaXMuX192ZXJ0ZXhCdWZmZXJSYW5nZXMuZGVsZXRlKHJlc291cmNlSGFuZGxlKTtcbiAgICAvLyBBIHJlbGVhc2VkIHJhbmdlIGNhbiBiZSByZXVzZWQgZm9yIG90aGVyIGRhdGEgcmlnaHQgYXdheS4gUmVjb3JkZWQgcmVuZGVyIGJ1bmRsZXMgbWF5IHN0aWxsIGJpbmRcbiAgICAvLyBpdCwgc28gZHJvcCB0aGVtOyB0aGV5IGFyZSByZS1yZWNvcmRlZCBvbiB0aGUgbmV4dCBmcmFtZS4gUmVsZWFzZXMgYXJlIHJhcmUgKG1lc2hlcyBvciBpbnN0YW5jZXNcbiAgICAvLyBiZWluZyByZXBsYWNlZCksIHNvIHRoaXMgZG9lcyBub3QgYWZmZWN0IHN0YXRpYyBzY2VuZXMuXG4gICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBkYXRhIGluIGFuIGV4aXN0aW5nIHZlcnRleCBidWZmZXIgd2l0aCBuZXcgZGF0YSBmcm9tIGFuIGFjY2Vzc29yLlxuICAgKiBUaGUgZGF0YSBtdXN0IG5vdCBiZSBsYXJnZXIgdGhhbiB0aGUgZGF0YSB0aGUgYnVmZmVyIHdhcyBjcmVhdGVkIHdpdGguXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIEFjY2Vzc29yIGNvbnRhaW5pbmcgdGhlIG5ldyB2ZXJ0ZXggZGF0YVxuICAgKiBAcGFyYW0gcmVzb3VyY2VIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGV4aXN0aW5nIHZlcnRleCBidWZmZXIgdG8gdXBkYXRlXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgdGhlIHZlcnRleCBidWZmZXIgaXMgbm90IGZvdW5kXG4gICAqL1xuICB1cGRhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yLCByZXNvdXJjZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBjb25zdCByYW5nZSA9IHRoaXMuX192ZXJ0ZXhCdWZmZXJSYW5nZXMuZ2V0KHJlc291cmNlSGFuZGxlKTtcbiAgICBpZiAoSXMubm90LmV4aXN0KHJhbmdlKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdOb3QgZm91bmQgVkJPLicpO1xuICAgIH1cbiAgICB0aGlzLl9fdmVydGV4QnVmZmVyQXJlbmEhLndyaXRlKHJhbmdlLCBhY2Nlc3Nvci5nZXRVaW50OEFycmF5KCkpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIGRhdGEgaW4gYW4gZXhpc3RpbmcgaW5kZXggYnVmZmVyIHdpdGggbmV3IGRhdGEgZnJvbSBhbiBhY2Nlc3Nvci5cbiAgICogQXV0b21hdGljYWxseSBoYW5kbGVzIGNvbnZlcnNpb24gb2YgVW5zaWduZWRCeXRlIGluZGljZXMgdG8gVW5zaWduZWRTaG9ydCBpZiBuZWVkZWQuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIEFjY2Vzc29yIGNvbnRhaW5pbmcgdGhlIG5ldyBpbmRleCBkYXRhXG4gICAqIEBwYXJhbSByZXNvdXJjZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgZXhpc3RpbmcgaW5kZXggYnVmZmVyIHRvIHVwZGF0ZVxuICAgKiBAdGhyb3dzIEVycm9yIGlmIHRoZSBpbmRleCBidWZmZXIgaXMgbm90IGZvdW5kXG4gICAqL1xuICB1cGRhdGVJbmRleEJ1ZmZlcihhY2Nlc3NvcjogQWNjZXNzb3IsIHJlc291cmNlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IHJhbmdlID0gdGhpcy5fX3ZlcnRleEJ1ZmZlclJhbmdlcy5nZXQocmVzb3VyY2VIYW5kbGUpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QocmFuZ2UpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vdCBmb3VuZCBJQk8uJyk7XG4gICAgfVxuICAgIHRoaXMuX192ZXJ0ZXhCdWZmZXJBcmVuYSEud3JpdGUocmFuZ2UsIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2dldEluZGV4RGF0YShhY2Nlc3NvcikpO1xuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgYSB2ZXJ0ZXggYnVmZmVyIGFuZCByZWxlYXNlcyBpdHMgcmFuZ2Ugb2YgdGhlIHZlcnRleCBidWZmZXIgYXJlbmEuXG4gICAqXG4gICAqIEBwYXJhbSByZXNvdXJjZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgdmVydGV4IGJ1ZmZlciB0byBkZWxldGVcbiAgICogQHRocm93cyBFcnJvciBpZiB0aGUgdmVydGV4IGJ1ZmZlciBpcyBub3QgZm91bmRcbiAgICovXG4gIGRlbGV0ZVZlcnRleEJ1ZmZlcihyZXNvdXJjZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBpZiAoIXRoaXMuX19yZWxlYXNlVmVydGV4QnVmZmVyUmFuZ2UocmVzb3VyY2VIYW5kbGUpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vdCBmb3VuZCBWQk8uJyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgdmVydGV4IGFuZCBpbmRleCBidWZmZXJzIGZvciBhIHByaW1pdGl2ZSBhbmQgcmV0dXJucyB0aGVpciBoYW5kbGVzLlxuICAgKiBUaGlzIG1ldGhvZCBwcm9jZXNzZXMgYWxsIHZlcnRleCBhdHRyaWJ1dGVzIGFuZCBjcmVhdGVzIGFwcHJvcHJpYXRlIGJ1ZmZlcnNcbiAgICogd2hpbGUgdHJhY2tpbmcgd2hpY2ggYXR0cmlidXRlcyBhcmUgcHJlc2VudC5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgY29udGFpbmluZyB2ZXJ0ZXggYW5kIGluZGV4IGRhdGFcbiAgICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgYnVmZmVyIGhhbmRsZXMgYW5kIGF0dHJpYnV0ZSBmbGFnc1xuICAgKi9cbiAgY3JlYXRlVmVydGV4QnVmZmVyQW5kSW5kZXhCdWZmZXIocHJpbWl0aXZlOiBQcmltaXRpdmUpOiBWZXJ0ZXhIYW5kbGVzIHtcbiAgICBsZXQgaWJvSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZTtcbiAgICBpZiAocHJpbWl0aXZlLmhhc0luZGljZXMoKSkge1xuICAgICAgaWJvSGFuZGxlID0gdGhpcy5jcmVhdGVJbmRleEJ1ZmZlcihwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yISk7XG4gICAgfVxuXG4gICAgY29uc3QgYXR0cmlidXRlc0ZsYWdzOiBib29sZWFuW10gPSBbXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IFZlcnRleEF0dHJpYnV0ZS5BdHRyaWJ1dGVUeXBlTnVtYmVyOyBpKyspIHtcbiAgICAgIGF0dHJpYnV0ZXNGbGFnc1tpXSA9IGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCB2Ym9IYW5kbGVzOiBBcnJheTxXZWJHTFJlc291cmNlSGFuZGxlPiA9IFtdO1xuICAgIHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnMuZm9yRWFjaCgoYWNjZXNzb3I6IEFjY2Vzc29yLCBpOiBudW1iZXIpID0+IHtcbiAgICAgIGNvbnN0IHZib0hhbmRsZSA9IHRoaXMuY3JlYXRlVmVydGV4QnVmZmVyKGFjY2Vzc29yKTtcbiAgICAgIGNvbnN0IHNsb3RJZHggPSBWZXJ0ZXhBdHRyaWJ1dGUudG9BdHRyaWJ1dGVTbG90RnJvbUpvaW5lZFN0cmluZyhwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzW2ldKTtcbiAgICAgIGF0dHJpYnV0ZXNGbGFnc1tzbG90SWR4XSA9IHRydWU7XG4gICAgICB2Ym9IYW5kbGVzLnB1c2godmJvSGFuZGxlKTtcbiAgICB9KTtcblxuICAgIHJldHVybiB7XG4gICAgICB2YW9IYW5kbGU6IC0xLFxuICAgICAgaWJvSGFuZGxlOiBpYm9IYW5kbGUhLFxuICAgICAgdmJvSGFuZGxlczogdmJvSGFuZGxlcyxcbiAgICAgIGF0dHJpYnV0ZXNGbGFnczogYXR0cmlidXRlc0ZsYWdzLFxuICAgICAgc2V0Q29tcGxldGU6IGZhbHNlLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgdmVydGV4IGFuZCBpbmRleCBidWZmZXJzIGZvciBhIHByaW1pdGl2ZSB3aXRoIG5ldyBkYXRhLlxuICAgKiBUaGlzIG1ldGhvZCB1cGRhdGVzIGFsbCBleGlzdGluZyBidWZmZXJzIHdpdGggZnJlc2ggZGF0YSBmcm9tIHRoZSBwcmltaXRpdmUuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIGNvbnRhaW5pbmcgdGhlIHVwZGF0ZWQgdmVydGV4IGFuZCBpbmRleCBkYXRhXG4gICAqIEBwYXJhbSB2ZXJ0ZXhIYW5kbGVzIC0gT2JqZWN0IGNvbnRhaW5pbmcgdGhlIGhhbmRsZXMgdG8gdGhlIGJ1ZmZlcnMgdG8gdXBkYXRlXG4gICAqL1xuICB1cGRhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcihwcmltaXRpdmU6IFByaW1pdGl2ZSwgdmVydGV4SGFuZGxlczogVmVydGV4SGFuZGxlcykge1xuICAgIGlmICh2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZSkge1xuICAgICAgdGhpcy51cGRhdGVJbmRleEJ1ZmZlcihwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yIGFzIEFjY2Vzc29yLCB2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZSk7XG4gICAgfVxuXG4gICAgY29uc3QgYXR0cmlidXRlQWNjZXNzb3JzID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29ycztcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGF0dHJpYnV0ZUFjY2Vzc29ycy5sZW5ndGg7IGkrKykge1xuICAgICAgdGhpcy51cGRhdGVWZXJ0ZXhCdWZmZXIoYXR0cmlidXRlQWNjZXNzb3JzW2ldLCB2ZXJ0ZXhIYW5kbGVzLnZib0hhbmRsZXNbaV0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIGFsbCB2ZXJ0ZXggZGF0YSByZXNvdXJjZXMgKHZlcnRleCBhbmQgaW5kZXggYnVmZmVycykgYXNzb2NpYXRlZCB3aXRoIHZlcnRleCBoYW5kbGVzLlxuICAgKiBUaGlzIG1ldGhvZCBkZXN0cm95cyBib3RoIHZlcnRleCBidWZmZXJzIGFuZCBpbmRleCBidWZmZXJzIHRvIGZyZWUgR1BVIG1lbW9yeS5cbiAgICpcbiAgICogQHBhcmFtIHZlcnRleEhhbmRsZXMgLSBPYmplY3QgY29udGFpbmluZyBoYW5kbGVzIHRvIHRoZSB2ZXJ0ZXggZGF0YSByZXNvdXJjZXMgdG8gZGVsZXRlXG4gICAqL1xuICBkZWxldGVWZXJ0ZXhEYXRhUmVzb3VyY2VzKHZlcnRleEhhbmRsZXM6IFZlcnRleEhhbmRsZXMpIHtcbiAgICBpZiAoSXMuZXhpc3QodmVydGV4SGFuZGxlcy5pYm9IYW5kbGUpKSB7XG4gICAgICB0aGlzLl9fcmVsZWFzZVZlcnRleEJ1ZmZlclJhbmdlKHZlcnRleEhhbmRsZXMuaWJvSGFuZGxlKTtcbiAgICB9XG5cbiAgICBmb3IgKGNvbnN0IHZib0hhbmRsZSBvZiB2ZXJ0ZXhIYW5kbGVzLnZib0hhbmRsZXMpIHtcbiAgICAgIHRoaXMuX19yZWxlYXNlVmVydGV4QnVmZmVyUmFuZ2UodmJvSGFuZGxlKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ29uZmlndXJlcyB2ZXJ0ZXggZGF0YSBsYXlvdXQgZm9yIHRoZSByZW5kZXJpbmcgcGlwZWxpbmUuXG4gICAqIFRoaXMgbWV0aG9kIHNldHMgdXAgdmVydGV4IGJ1ZmZlciBsYXlvdXRzIGluY2x1ZGluZyBib3RoIHBlci12ZXJ0ZXggYW5kIHBlci1pbnN0YW5jZSBkYXRhLlxuICAgKlxuICAgKiBAcGFyYW0gYnVmZmVySGFuZGxlcyAtIE9iamVjdCBjb250YWluaW5nIHZlcnRleCBhcnJheSBvYmplY3QsIGluZGV4IGJ1ZmZlciwgYW5kIHZlcnRleCBidWZmZXIgaGFuZGxlc1xuICAgKiBAcGFyYW0gYnVmZmVySGFuZGxlcy52Ym9IYW5kbGVzIC0gQXJyYXkgb2YgdmVydGV4IGJ1ZmZlciBoYW5kbGVzXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIGNvbnRhaW5pbmcgdmVydGV4IGF0dHJpYnV0ZSBpbmZvcm1hdGlvblxuICAgKi9cbiAgc2V0VmVydGV4RGF0YVRvUGlwZWxpbmUoXG4gICAge1xuICAgICAgdmJvSGFuZGxlcyxcbiAgICB9OiB7XG4gICAgICB2Ym9IYW5kbGVzOiBBcnJheTxXZWJHUFVSZXNvdXJjZUhhbmRsZT47XG4gICAgfSxcbiAgICBwcmltaXRpdmU6IFByaW1pdGl2ZVxuICApIHtcbiAgICBjb25zdCBidWZmZXJzOiBHUFVWZXJ0ZXhCdWZmZXJMYXlvdXRbXSA9IFtdO1xuXG4gICAgLy8gVmVydGV4IEJ1ZmZlciBTZXR0aW5nc1xuICAgIC8vLyBFYWNoIHZlcnRleCBhdHRyaWJ1dGVzXG4gICAgY29uc3QgYXR0cmlidXRlczogR1BVVmVydGV4QXR0cmlidXRlW10gPSBbXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHZib0hhbmRsZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHNoYWRlckxvY2F0aW9uID0gVmVydGV4QXR0cmlidXRlLnRvQXR0cmlidXRlU2xvdEZyb21Kb2luZWRTdHJpbmcocHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljc1tpXSk7XG5cbiAgICAgIGNvbnN0IGdwdVZlcnRleEZvcm1hdCA9IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2dldFZlcnRleEZvcm1hdChwcmltaXRpdmUuYXR0cmlidXRlQWNjZXNzb3JzW2ldKTtcbiAgICAgIGF0dHJpYnV0ZXMucHVzaCh7XG4gICAgICAgIHNoYWRlckxvY2F0aW9uLFxuICAgICAgICBvZmZzZXQ6IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbaV0uYnl0ZU9mZnNldEluQnVmZmVyVmlldyxcbiAgICAgICAgZm9ybWF0OiBncHVWZXJ0ZXhGb3JtYXQsXG4gICAgICB9KTtcbiAgICB9XG4gICAgYnVmZmVyc1swXSA9IHtcbiAgICAgIHN0ZXBNb2RlOiAndmVydGV4JyxcbiAgICAgIGF0dHJpYnV0ZXMsXG4gICAgICBhcnJheVN0cmlkZTogcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1swXS5ieXRlU3RyaWRlLFxuICAgIH07XG5cbiAgICAvLy8gSW5zdGFuY2UgQnVmZmVyXG4gICAgYnVmZmVyc1sxXSA9IHtcbiAgICAgIHN0ZXBNb2RlOiAnaW5zdGFuY2UnLFxuICAgICAgYXR0cmlidXRlczogW1xuICAgICAgICB7XG4gICAgICAgICAgc2hhZGVyTG9jYXRpb246IFZlcnRleEF0dHJpYnV0ZS5JbnN0YW5jZS5nZXRBdHRyaWJ1dGVTbG90KCksXG4gICAgICAgICAgb2Zmc2V0OiAwLFxuICAgICAgICAgIGZvcm1hdDogJ3VpbnQzMng0JyxcbiAgICAgICAgfSxcbiAgICAgIF0sXG4gICAgICBhcnJheVN0cmlkZTogNCAqIDQsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgYW5kIGxvZ3Mgc2hhZGVyIGNvbXBpbGF0aW9uIHN0YXR1cyBhbmQgZXJyb3IgbWVzc2FnZXMuXG4gICAqIFRoaXMgbWV0aG9kIHByb3ZpZGVzIGRldGFpbGVkIGRlYnVnZ2luZyBpbmZvcm1hdGlvbiB3aGVuIHNoYWRlciBjb21waWxhdGlvbiBmYWlscy5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2UgZm9yIGxvZ2dpbmdcbiAgICogQHBhcmFtIG1hdGVyaWFsVHlwZU5hbWUgLSBOYW1lIG9mIHRoZSBtYXRlcmlhbCB0eXBlIGZvciBkZWJ1Z2dpbmdcbiAgICogQHBhcmFtIHNoYWRlclRleHQgLSBUaGUgc2hhZGVyIHNvdXJjZSBjb2RlIHRoYXQgd2FzIGNvbXBpbGVkXG4gICAqIEBwYXJhbSBpbmZvIC0gV2ViR1BVIGNvbXBpbGF0aW9uIGluZm8gY29udGFpbmluZyBtZXNzYWdlcyBhbmQgZXJyb3JzXG4gICAqIEByZXR1cm5zIFRydWUgaWYgY29tcGlsYXRpb24gd2FzIHN1Y2Nlc3NmdWwsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NoZWNrU2hhZGVyQ29tcGlsZVN0YXR1cyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcsXG4gICAgc2hhZGVyVGV4dDogc3RyaW5nLFxuICAgIGluZm86IEdQVUNvbXBpbGF0aW9uSW5mb1xuICApOiBib29sZWFuIHtcbiAgICBlbmdpbmUubG9nZ2VyLmluZm8oYE1hdGVyaWFsVHlwZU5hbWU6ICR7bWF0ZXJpYWxUeXBlTmFtZX1gKTtcbiAgICBjb25zdCBsaW5lTnVtYmVyZWRTaGFkZXJUZXh0ID0gTWlzY1V0aWwuYWRkTGluZU51bWJlclRvQ29kZShzaGFkZXJUZXh0KTtcbiAgICBlbmdpbmUubG9nZ2VyLmluZm8obGluZU51bWJlcmVkU2hhZGVyVGV4dCk7XG4gICAgbGV0IGlzT2sgPSB0cnVlO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgaW5mby5tZXNzYWdlcy5sZW5ndGg7IGkrKykge1xuICAgICAgZW5naW5lLmxvZ2dlci5pbmZvKGluZm8ubWVzc2FnZXNbaV0ubWVzc2FnZSk7XG4gICAgICBpc09rID0gZmFsc2U7XG4gICAgfVxuXG4gICAgcmV0dXJuIGlzT2s7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBzaGFkZXIgbW9kdWxlcyAodmVydGV4IGFuZCBmcmFnbWVudCkgZnJvbSBzaGFkZXIgc291cmNlIGNvZGUuXG4gICAqIFRoaXMgbWV0aG9kIGNvbXBpbGVzIGJvdGggdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXJzIGFuZCByZXR1cm5zIHRoZWlyIGhhbmRsZXMuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3Igc2hhZGVyIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZSBmb3IgbG9nZ2luZ1xuICAgKiBAcGFyYW0gcGFyYW1zLm1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRoYXQgd2lsbCB1c2UgdGhlc2Ugc2hhZGVyc1xuICAgKiBAcGFyYW0gcGFyYW1zLnZlcnRleFNoYWRlclN0ciAtIFdHU0wgdmVydGV4IHNoYWRlciBzb3VyY2UgY29kZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZyYWdtZW50U2hhZGVyU3RyIC0gV0dTTCBmcmFnbWVudCBzaGFkZXIgc291cmNlIGNvZGVcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBzaGFkZXIgcHJvZ3JhbSBjb250YWluaW5nIGJvdGggbW9kdWxlc1xuICAgKi9cbiAgY3JlYXRlU2hhZGVyUHJvZ3JhbSh7XG4gICAgY29uZmlnLFxuICAgIGVuZ2luZSxcbiAgICBtYXRlcmlhbCxcbiAgICB2ZXJ0ZXhTaGFkZXJTdHIsXG4gICAgZnJhZ21lbnRTaGFkZXJTdHIsXG4gIH06IHtcbiAgICBjb25maWc6IENvbmZpZztcbiAgICBlbmdpbmU6IEVuZ2luZTtcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWw7XG4gICAgdmVydGV4U2hhZGVyU3RyOiBzdHJpbmc7XG4gICAgZnJhZ21lbnRTaGFkZXJTdHI6IHN0cmluZztcbiAgfSkge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgdnNNb2R1bGUgPSBncHVEZXZpY2UuY3JlYXRlU2hhZGVyTW9kdWxlKHtcbiAgICAgIGNvZGU6IHZlcnRleFNoYWRlclN0cixcbiAgICAgIGxhYmVsOiBgJHttYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lfSB2ZXJ0ZXggc2hhZGVyYCxcbiAgICB9KTtcbiAgICBpZiAoY29uZmlnLmNnQXBpRGVidWdDb25zb2xlT3V0cHV0KSB7XG4gICAgICB2c01vZHVsZS5nZXRDb21waWxhdGlvbkluZm8oKS50aGVuKGluZm8gPT4ge1xuICAgICAgICBpZiAoaW5mby5tZXNzYWdlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgdGhpcy5fX2NoZWNrU2hhZGVyQ29tcGlsZVN0YXR1cyhlbmdpbmUsIG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUsIHZlcnRleFNoYWRlclN0ciwgaW5mbyk7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuICAgIH1cbiAgICBjb25zdCBmc01vZHVsZSA9IGdwdURldmljZS5jcmVhdGVTaGFkZXJNb2R1bGUoe1xuICAgICAgY29kZTogZnJhZ21lbnRTaGFkZXJTdHIsXG4gICAgICBsYWJlbDogYCR7bWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZX0gZnJhZ21lbnQgc2hhZGVyYCxcbiAgICB9KTtcbiAgICBpZiAoY29uZmlnLmNnQXBpRGVidWdDb25zb2xlT3V0cHV0KSB7XG4gICAgICBmc01vZHVsZS5nZXRDb21waWxhdGlvbkluZm8oKS50aGVuKGluZm8gPT4ge1xuICAgICAgICBpZiAoaW5mby5tZXNzYWdlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgdGhpcy5fX2NoZWNrU2hhZGVyQ29tcGlsZVN0YXR1cyhlbmdpbmUsIG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUsIGZyYWdtZW50U2hhZGVyU3RyLCBpbmZvKTtcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgY29uc3QgbW9kdWxlcyA9IHtcbiAgICAgIHZzTW9kdWxlLFxuICAgICAgZnNNb2R1bGUsXG4gICAgfTtcbiAgICBjb25zdCBtb2R1bGVzSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UobW9kdWxlcyk7XG5cbiAgICByZXR1cm4gbW9kdWxlc0hhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhcnMgdGhlIGZyYW1lYnVmZmVyIHdpdGggdGhlIHNwZWNpZmllZCBjbGVhciB2YWx1ZXMuXG4gICAqIFRoaXMgbWV0aG9kIGlzIGV4ZWN1dGVkIHdoZW4gdGhlIHJlbmRlciBwYXNzIGhhcyBubyBlbnRpdGllcyB0byByZW5kZXIsXG4gICAqIGJ1dCBzdGlsbCBuZWVkcyB0byBwZXJmb3JtIGNsZWFyIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbnRhaW5pbmcgY2xlYXIgc2V0dGluZ3MgYW5kIHRhcmdldCBmcmFtZWJ1ZmZlclxuICAgKi9cbiAgY2xlYXJGcmFtZUJ1ZmZlcihlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogbnVtYmVyKSB7XG4gICAgaWYgKHJlbmRlclBhc3MuZW50aXRpZXMubGVuZ3RoID4gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICAvLyB0aGlzIG1ldGhvZCBpcyBleGVjdXRlZCB3aGVuIHRoZSByZW5kZXJQYXNzIGhhcyBubyBlbnRpdGllcy5cbiAgICAvLyBJZiB0aGUgcmVuZGVyUGFzcyBoYXMgZW50aXRpZXMsIHRoZSBjbGVhciBvcGVyYXRpb24gaXMgZXhlY3V0ZWQgaW4gdGhlIGNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyIG1ldGhvZC5cblxuICAgIGlmICghcmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIgJiYgIXJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIGNvbnN0IGlzWHJUYXJnZXQgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCkgPT0gbnVsbCAmJiB3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyO1xuICAgIGlmIChyZW5kZXJQYXNzLmdldFJlc29sdmVGcmFtZWJ1ZmZlcigpID09IG51bGwgJiYgIWlzWHJUYXJnZXQpIHtcbiAgICAgIC8vIE5vdGhpbmcgaXMgZHJhd24gYnkgdGhpcyByZW5kZXIgcGFzcywgc28gYmVnaW5uaW5nIGEgcmVuZGVyIHBhc3Mgb25seSB0byBjbGVhciBpcyBkZWZlcnJlZC5cbiAgICAgIC8vIFRoZSBjbGVhciBpcyBmb2xkZWQgaW50byB0aGUgbG9hZCBvcHMgb2YgdGhlIG5leHQgcmVuZGVyIHBhc3Mgb24gdGhlIHNhbWUgYXR0YWNobWVudHNcbiAgICAgIC8vIChzZWUgY3JlYXRlUmVuZGVyUGFzc0VuY29kZXIpLCBvciBlbmNvZGVkIG9uIGl0cyBvd24gd2hlbiBzb21ldGhpbmcgZWxzZSBjb21lcyBmaXJzdC5cbiAgICAgIGNvbnN0IHRhcmdldFZpZXdzID0gdGhpcy5fX2NhbmRpZGF0ZVJlbmRlclBhc3NUYXJnZXRWaWV3cztcbiAgICAgIGNvbnN0IHRhcmdldEtpbmQgPSB0aGlzLl9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyhlbmdpbmUsIHJlbmRlclBhc3MsIHRhcmdldFZpZXdzKTtcbiAgICAgIGNvbnN0IHBlbmRpbmdDbGVhciA9IHRoaXMuX19wZW5kaW5nQ2xlYXI7XG4gICAgICBpZiAocGVuZGluZ0NsZWFyLmFjdGl2ZSkge1xuICAgICAgICBpZiAoXG4gICAgICAgICAgdGFyZ2V0S2luZCAhPT0gcGVuZGluZ0NsZWFyLnRhcmdldEtpbmQgfHxcbiAgICAgICAgICAhV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9faXNTYW1lVGFyZ2V0Vmlld3ModGFyZ2V0Vmlld3MsIHBlbmRpbmdDbGVhci50YXJnZXRWaWV3cylcbiAgICAgICAgKSB7XG4gICAgICAgICAgdGhpcy5fX2VuY29kZVBlbmRpbmdDbGVhcigpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoIXBlbmRpbmdDbGVhci5hY3RpdmUpIHtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmFjdGl2ZSA9IHRydWU7XG4gICAgICAgIHBlbmRpbmdDbGVhci5lbmdpbmUgPSBlbmdpbmU7XG4gICAgICAgIHBlbmRpbmdDbGVhci5yZW5kZXJQYXNzID0gcmVuZGVyUGFzcztcbiAgICAgICAgcGVuZGluZ0NsZWFyLmRpc3BsYXlJZHggPSBkaXNwbGF5SWR4O1xuICAgICAgICBwZW5kaW5nQ2xlYXIudGFyZ2V0S2luZCA9IHRhcmdldEtpbmQ7XG4gICAgICAgIC8vIFN3YXAgdGhlIHNjcmF0Y2ggYXJyYXlzIGluc3RlYWQgb2YgY29weWluZyB0aGUgdmlld3MuXG4gICAgICAgIHRoaXMuX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3MgPSBwZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3M7XG4gICAgICAgIHBlbmRpbmdDbGVhci50YXJnZXRWaWV3cyA9IHRhcmdldFZpZXdzO1xuICAgICAgfVxuICAgICAgLy8gQSBsYXRlciBjbGVhciBvZiB0aGUgc2FtZSBhdHRhY2htZW50IG92ZXJyaWRlcyBhbiBlYXJsaWVyIG9uZS5cbiAgICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlcikge1xuICAgICAgICBjb25zdCBjbGVhckNvbG9yID0gcmVuZGVyUGFzcy5jbGVhckNvbG9yO1xuICAgICAgICBwZW5kaW5nQ2xlYXIuaXNDb2xvckNsZWFyID0gdHJ1ZTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuciA9IGNsZWFyQ29sb3IueDtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuZyA9IGNsZWFyQ29sb3IueTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuYiA9IGNsZWFyQ29sb3IuejtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuYSA9IGNsZWFyQ29sb3IudztcbiAgICAgIH1cbiAgICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlcikge1xuICAgICAgICBwZW5kaW5nQ2xlYXIuaXNEZXB0aENsZWFyID0gdHJ1ZTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyRGVwdGggPSByZW5kZXJQYXNzLmNsZWFyRGVwdGg7XG4gICAgICB9XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIC8vIEEgTVNBQSBwYXNzIHdvdWxkIHJlc29sdmUgaW50byBpdHMgcmVzb2x2ZSB0YXJnZXQgYXQgdGhlIGVuZCBvZiB0aGUgcGFzcywgd2hpY2ggdGhlXG4gICAgLy8gc3RhbmRhbG9uZSBjbGVhciBiZWxvdyBuZXZlciBkaWQsIHNvIGl0IGlzIG5vdCBtZXJnZWQuXG4gICAgdGhpcy5fX2ZsdXNoUmVuZGVyUGFzc1dvcmsoKTtcblxuICAgIGNvbnN0IGNvbG9yQXR0YWNobWVudHM6IEdQVVJlbmRlclBhc3NDb2xvckF0dGFjaG1lbnRbXSA9IFtdO1xuICAgIGxldCBkZXB0aFN0ZW5jaWxBdHRhY2htZW50OiBHUFVSZW5kZXJQYXNzRGVwdGhTdGVuY2lsQXR0YWNobWVudCB8IHVuZGVmaW5lZDtcbiAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgaWYgKHJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyKSB7XG4gICAgICBjb25zdCBmcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0RnJhbWVidWZmZXIoKTtcbiAgICAgIGlmIChmcmFtZWJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICAgIGZvciAobGV0IGNvbG9yQXR0YWNobWVudCBvZiBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzKSB7XG4gICAgICAgICAgY29uc3QgdGV4dHVyZVZpZXcgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChcbiAgICAgICAgICAgIGNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICAgKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICAgICAgdmlldzogdGV4dHVyZVZpZXcsXG4gICAgICAgICAgICBjbGVhclZhbHVlOiB7XG4gICAgICAgICAgICAgIHI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci54LFxuICAgICAgICAgICAgICBnOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueSxcbiAgICAgICAgICAgICAgYjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLnosXG4gICAgICAgICAgICAgIGE6IHJlbmRlclBhc3MuY2xlYXJDb2xvci53LFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGxvYWRPcDogJ2NsZWFyJyxcbiAgICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgICBjb25zdCB2aWV3ID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVSEudmlld3NbZGlzcGxheUlkeF07XG4gICAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLnhyUHJvamVjdGlvbkxheWVyV2ViR1BVISxcbiAgICAgICAgICB2aWV3XG4gICAgICAgICk7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgdmlldzogc3ViSW1hZ2UuY29sb3JUZXh0dXJlLmNyZWF0ZVZpZXcoc3ViSW1hZ2UuZ2V0Vmlld0Rlc2NyaXB0b3IoKSksXG4gICAgICAgICAgY2xlYXJWYWx1ZToge1xuICAgICAgICAgICAgcjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLngsXG4gICAgICAgICAgICBnOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueSxcbiAgICAgICAgICAgIGI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci56LFxuICAgICAgICAgICAgYTogcmVuZGVyUGFzcy5jbGVhckNvbG9yLncsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBsb2FkT3A6ICdjbGVhcicsXG4gICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICAgIHZpZXc6IHRoaXMuX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCksXG4gICAgICAgICAgY2xlYXJWYWx1ZToge1xuICAgICAgICAgICAgcjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLngsXG4gICAgICAgICAgICBnOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueSxcbiAgICAgICAgICAgIGI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci56LFxuICAgICAgICAgICAgYTogcmVuZGVyUGFzcy5jbGVhckNvbG9yLncsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBsb2FkT3A6ICdjbGVhcicsXG4gICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlcikge1xuICAgICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgICBpZiAoZnJhbWVidWZmZXIgIT0gbnVsbCAmJiBmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBkZXB0aFRleHR1cmVWaWV3ID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoXG4gICAgICAgICAgZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWRcbiAgICAgICAgKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudCA9IHtcbiAgICAgICAgICB2aWV3OiBkZXB0aFRleHR1cmVWaWV3LFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogcmVuZGVyUGFzcy5jbGVhckRlcHRoLFxuICAgICAgICAgIGRlcHRoTG9hZE9wOiAnY2xlYXInLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH0gZWxzZSBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgICBjb25zdCB2aWV3ID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVSEudmlld3NbZGlzcGxheUlkeF07XG4gICAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLnhyUHJvamVjdGlvbkxheWVyV2ViR1BVISxcbiAgICAgICAgICB2aWV3XG4gICAgICAgICk7XG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSB7XG4gICAgICAgICAgdmlldzogc3ViSW1hZ2UuZGVwdGhTdGVuY2lsVGV4dHVyZS5jcmVhdGVWaWV3KHN1YkltYWdlLmdldFZpZXdEZXNjcmlwdG9yKCkpLFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogcmVuZGVyUGFzcy5jbGVhckRlcHRoLFxuICAgICAgICAgIGRlcHRoTG9hZE9wOiAnY2xlYXInLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSB7XG4gICAgICAgICAgdmlldzogdGhpcy5fX3N5c3RlbURlcHRoVGV4dHVyZVZpZXchLFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogcmVuZGVyUGFzcy5jbGVhckRlcHRoLFxuICAgICAgICAgIGRlcHRoTG9hZE9wOiAnY2xlYXInLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCByZW5kZXJQYXNzRGVzY3JpcHRvcjogR1BVUmVuZGVyUGFzc0Rlc2NyaXB0b3IgPSB7XG4gICAgICBjb2xvckF0dGFjaG1lbnRzOiBjb2xvckF0dGFjaG1lbnRzLFxuICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudDogZGVwdGhTdGVuY2lsQXR0YWNobWVudCxcbiAgICAgIGxhYmVsOiByZW5kZXJQYXNzLnVuaXF1ZU5hbWUsXG4gICAgfTtcbiAgICBjb25zdCBwYXNzRW5jb2RlciA9IHRoaXMuX19iZWdpblJlbmRlclBhc3MocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICAgIHBhc3NFbmNvZGVyLmVuZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGVzIGEgZHJhdyBjYWxsIGZvciByZW5kZXJpbmcgYSBwcmltaXRpdmUgd2l0aCB0aGUgc3BlY2lmaWVkIG1hdGVyaWFsIGFuZCByZW5kZXIgcGFzcy5cbiAgICogVGhpcyBpcyB0aGUgY29yZSByZW5kZXJpbmcgbWV0aG9kIHRoYXQgc2V0cyB1cCB0aGUgcmVuZGVyIHBpcGVsaW5lLCBiaW5kIGdyb3VwcyxcbiAgICogYW5kIGV4ZWN1dGVzIHRoZSBhY3R1YWwgR1BVIGRyYXcgY29tbWFuZHMuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgZ2VvbWV0cmljIHByaW1pdGl2ZSB0byByZW5kZXIgKHZlcnRpY2VzLCBpbmRpY2VzLCBhdHRyaWJ1dGVzKVxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgY29udGFpbmluZyBzaGFkZXJzIGFuZCByZW5kZXJpbmcgcHJvcGVydGllc1xuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBkZWZpbmluZyByZW5kZXIgdGFyZ2V0cyBhbmQgY2xlYXIgb3BlcmF0aW9uc1xuICAgKiBAcGFyYW0gY2FtZXJhSWQgLSBJZGVudGlmaWVyIGZvciB0aGUgY2FtZXJhIHVzZWQgZm9yIHJlbmRlcmluZ1xuICAgKiBAcGFyYW0geldyaXRlIC0gV2hldGhlciB0byBlbmFibGUgZGVwdGggd3JpdGluZyBkdXJpbmcgcmVuZGVyaW5nXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gYGRlcHRoT25seWAgZHJhd3MgdGhlIHByaW1pdGl2ZSB3aXRoIGEgZGVwdGgtb25seSBwaXBlbGluZSAodGhlIGRlcHRoIHByZXBhc3MpO1xuICAgKiBgYWxsb3dFcXVhbERlcHRoYCBsZXRzIHRoZSBjb2xvciBwYXNzIHBhc3MgdGhlIGRlcHRoIHdyaXR0ZW4gYnkgdGhlIHByZXBhc3NcbiAgICovXG4gIGRyYXcoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgY2FtZXJhSWQ6IG51bWJlcixcbiAgICB6V3JpdGU6IGJvb2xlYW4sXG4gICAgX2Rpc3BsYXlJZHg6IG51bWJlcixcbiAgICBvcHRpb25zOiB7IGRlcHRoT25seT86IGJvb2xlYW47IGFsbG93RXF1YWxEZXB0aD86IGJvb2xlYW4gfSA9IHt9XG4gICkge1xuICAgIGNvbnN0IGlzQnVmZmVyTGVzc1JlbmRlcmluZyA9IHJlbmRlclBhc3MuaXNCdWZmZXJMZXNzUmVuZGVyaW5nTW9kZSgpO1xuICAgIGNvbnN0IFZlcnRleEhhbmRsZXMgPSBwcmltaXRpdmUuX3ZlcnRleEhhbmRsZXM7XG4gICAgaWYgKCFpc0J1ZmZlckxlc3NSZW5kZXJpbmcgJiYgVmVydGV4SGFuZGxlcyA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgbGV0IG1lc2hSZW5kZXJlckNvbXBvbmVudEZpbmdlclByaW50ID0gJyc7XG4gICAgbGV0IGRpZmZ1c2VDdWJlTWFwOiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlIHwgdW5kZWZpbmVkO1xuICAgIGxldCBzcGVjdWxhckN1YmVNYXA6IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUgfCB1bmRlZmluZWQ7XG4gICAgbGV0IHNoZWVuQ3ViZU1hcDogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSB8IHVuZGVmaW5lZDtcbiAgICBpZiAoIWlzQnVmZmVyTGVzc1JlbmRlcmluZykge1xuICAgICAgY29uc3QgbWVzaCA9IHByaW1pdGl2ZS5tZXNoIGFzIE1lc2g7XG4gICAgICBjb25zdCBlbnRpdHkgPSBtZXNoLm1lc2hFbnRpdGllc0lubmVyWzBdOyAvLyBnZXQgYmFzZSBtZXNoIGZvciBpbnN0YW5jaW5nIGRyYXdcbiAgICAgIGNvbnN0IG1lc2hSZW5kZXJlckNvbXBvbmVudCA9IGVudGl0eS5nZXRNZXNoUmVuZGVyZXIoKSE7XG5cbiAgICAgIG1hdGVyaWFsLl9zZXRJbnRlcm5hbFNldHRpbmdQYXJhbWV0ZXJzVG9HcHVXZWJHcHUoe1xuICAgICAgICBlbmdpbmUsXG4gICAgICAgIG1hdGVyaWFsOiBtYXRlcmlhbCxcbiAgICAgICAgYXJnczoge1xuICAgICAgICAgIGNhbWVyYUNvbXBvbmVudFNpZDogY2FtZXJhSWQsXG4gICAgICAgICAgZW50aXR5LFxuICAgICAgICAgIHNwZWN1bGFyQ3ViZTogbWVzaFJlbmRlcmVyQ29tcG9uZW50LnNwZWN1bGFyQ3ViZU1hcCxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuICAgICAgZGlmZnVzZUN1YmVNYXAgPSBtZXNoUmVuZGVyZXJDb21wb25lbnQuZGlmZnVzZUN1YmVNYXA7XG4gICAgICBzcGVjdWxhckN1YmVNYXAgPSBtZXNoUmVuZGVyZXJDb21wb25lbnQuc3BlY3VsYXJDdWJlTWFwO1xuICAgICAgc2hlZW5DdWJlTWFwID0gbWVzaFJlbmRlcmVyQ29tcG9uZW50LnNoZWVuQ3ViZU1hcDtcbiAgICAgIG1lc2hSZW5kZXJlckNvbXBvbmVudEZpbmdlclByaW50ID0gbWVzaFJlbmRlcmVyQ29tcG9uZW50LmdldEZpbmdlclByaW50KCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIEEgYnVmZmVyLWxlc3MgZHJhdyAoZS5nLiB0aGUgcmF5bWFyY2hpbmcgZnVsbC1zY3JlZW4gcGFzcykgaGFzIG5vIG1lc2hcbiAgICAgIC8vIHJlbmRlcmVyIGNvbXBvbmVudCwgc28gdGFrZSB0aGUgSUJMIGVudmlyb25tZW50IGZyb20gdGhlIG1hdGVyaWFsLlxuICAgICAgY29uc3QgZGlmZnVzZUVudlZhbHVlID0gbWF0ZXJpYWwuZ2V0VGV4dHVyZVBhcmFtZXRlcihTaGFkZXJTZW1hbnRpY3MuRGlmZnVzZUVudlRleHR1cmUuc3RyKTtcbiAgICAgIGlmIChkaWZmdXNlRW52VmFsdWUgIT0gbnVsbCkge1xuICAgICAgICBkaWZmdXNlQ3ViZU1hcCA9IGRpZmZ1c2VFbnZWYWx1ZVsxXSBhcyBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlO1xuICAgICAgfVxuICAgICAgY29uc3Qgc3BlY3VsYXJFbnZWYWx1ZSA9IG1hdGVyaWFsLmdldFRleHR1cmVQYXJhbWV0ZXIoU2hhZGVyU2VtYW50aWNzLlNwZWN1bGFyRW52VGV4dHVyZS5zdHIpO1xuICAgICAgaWYgKHNwZWN1bGFyRW52VmFsdWUgIT0gbnVsbCkge1xuICAgICAgICBzcGVjdWxhckN1YmVNYXAgPSBzcGVjdWxhckVudlZhbHVlWzFdIGFzIEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmU7XG4gICAgICB9XG4gICAgICBjb25zdCBzaGVlbkVudlZhbHVlID0gbWF0ZXJpYWwuZ2V0VGV4dHVyZVBhcmFtZXRlcihTaGFkZXJTZW1hbnRpY3MuU2hlZW5FbnZUZXh0dXJlLnN0cik7XG4gICAgICBpZiAoc2hlZW5FbnZWYWx1ZSAhPSBudWxsKSB7XG4gICAgICAgIHNoZWVuQ3ViZU1hcCA9IHNoZWVuRW52VmFsdWVbMV0gYXMgQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCByZW5kZXJQaXBlbGluZUlkID0gYCR7cHJpbWl0aXZlLl9nZXRGaW5nZXJQcmludCgpfSAke21hdGVyaWFsLl9nZXRGaW5nZXJQcmludCgpfSAke21hdGVyaWFsLl9fbWF0ZXJpYWxUeXBlTmFtZX0gJHtcbiAgICAgIHJlbmRlclBhc3MucmVuZGVyUGFzc1VJRFxuICAgIH0gJHttZXNoUmVuZGVyZXJDb21wb25lbnRGaW5nZXJQcmludH0gJHt6V3JpdGV9IGA7XG5cbiAgICBjb25zdCBiaW5kR3JvdXBzID0gdGhpcy5fX2dldERyYXdCaW5kR3JvdXBzKGVuZ2luZSwgbWF0ZXJpYWwsIGRpZmZ1c2VDdWJlTWFwLCBzcGVjdWxhckN1YmVNYXAsIHNoZWVuQ3ViZU1hcCk7XG5cbiAgICBjb25zdCBbcGlwZWxpbmUsIF9yZWNyZWF0ZWRdID0gdGhpcy5nZXRPckNyZWF0ZVJlbmRlclBpcGVsaW5lKFxuICAgICAgcmVuZGVyUGlwZWxpbmVJZCxcbiAgICAgIGJpbmRHcm91cHMucGlwZWxpbmVMYXlvdXRLZXksXG4gICAgICBiaW5kR3JvdXBzLnBpcGVsaW5lTGF5b3V0LFxuICAgICAgcHJpbWl0aXZlLFxuICAgICAgbWF0ZXJpYWwsXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgeldyaXRlLFxuICAgICAgb3B0aW9uc1xuICAgICk7XG5cbiAgICAvLyBUaGUgY29tbWFuZHMgYmVsb3cgYXJlIHJlY29yZGVkIGludG8gYSByZW5kZXIgYnVuZGxlIHRoYXQgaXMgcmVwbGF5ZWQgb24gZXZlcnkgZnJhbWUsIGFuZCB0aGVcbiAgICAvLyBicm93c2VyIHByb2Nlc3NlcyBlYWNoIHJlY29yZGVkIGNvbW1hbmQgYWdhaW4gb24gZXZlcnkgcmVwbGF5LiBTa2lwIGNvbW1hbmRzIHRoYXQgd291bGQgc2V0IHRoZVxuICAgIC8vIHN0YXRlIGFscmVhZHkgc2V0IGJ5IHRoZSBwcmV2aW91cyBkcmF3IG9mIHRoZSBzYW1lIGJ1bmRsZSBlbmNvZGVyLlxuICAgIGNvbnN0IHJlbmRlckJ1bmRsZUVuY29kZXIgPSB0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2RlciE7XG4gICAgY29uc3QgYm91bmRCaW5kR3JvdXBzID0gdGhpcy5fX2J1bmRsZUJpbmRHcm91cHM7XG4gICAgaWYgKGJvdW5kQmluZEdyb3Vwc1swXSAhPT0gYmluZEdyb3Vwcy5zdG9yYWdlKSB7XG4gICAgICByZW5kZXJCdW5kbGVFbmNvZGVyLnNldEJpbmRHcm91cCgwLCBiaW5kR3JvdXBzLnN0b3JhZ2UpO1xuICAgICAgYm91bmRCaW5kR3JvdXBzWzBdID0gYmluZEdyb3Vwcy5zdG9yYWdlO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2J1bmRsZVBpcGVsaW5lICE9PSBwaXBlbGluZSkge1xuICAgICAgcmVuZGVyQnVuZGxlRW5jb2Rlci5zZXRQaXBlbGluZShwaXBlbGluZSk7XG4gICAgICB0aGlzLl9fYnVuZGxlUGlwZWxpbmUgPSBwaXBlbGluZTtcbiAgICB9XG4gICAgaWYgKGJvdW5kQmluZEdyb3Vwc1sxXSAhPT0gYmluZEdyb3Vwcy50ZXh0dXJlKSB7XG4gICAgICByZW5kZXJCdW5kbGVFbmNvZGVyLnNldEJpbmRHcm91cCgxLCBiaW5kR3JvdXBzLnRleHR1cmUpO1xuICAgICAgYm91bmRCaW5kR3JvdXBzWzFdID0gYmluZEdyb3Vwcy50ZXh0dXJlO1xuICAgIH1cbiAgICBpZiAoYm91bmRCaW5kR3JvdXBzWzJdICE9PSBiaW5kR3JvdXBzLnNhbXBsZXIpIHtcbiAgICAgIHJlbmRlckJ1bmRsZUVuY29kZXIuc2V0QmluZEdyb3VwKDIsIGJpbmRHcm91cHMuc2FtcGxlcik7XG4gICAgICBib3VuZEJpbmRHcm91cHNbMl0gPSBiaW5kR3JvdXBzLnNhbXBsZXI7XG4gICAgfVxuICAgIC8vIFdpdGggR1BVIGN1bGxpbmcsIHRoZSBpbnN0YW5jZSB2ZXJ0ZXggYnVmZmVyIGlzIHRoZSByYW5nZSBvZiB0aGUgdmlzaWJsZSBpbnN0YW5jZXMgd3JpdHRlbiBieSB0aGUgY3VsbGluZ1xuICAgIC8vIGNvbXB1dGUgcGFzcyAoc2FtZSBsYXlvdXQgYXMgdGhlIHZhcmlhdGlvbiBWQk8pLCBhbmQgdGhlIGluc3RhbmNlIGNvdW50IGNvbWVzIGZyb20gYW4gaW5kaXJlY3QgYnVmZmVyLlxuICAgIGNvbnN0IGN1bGxlZERyYXcgPSBpc0J1ZmZlckxlc3NSZW5kZXJpbmdcbiAgICAgID8gdW5kZWZpbmVkXG4gICAgICA6IHRoaXMuX19yZWdpc3RlckdwdUN1bGxlZERyYXcoZW5naW5lLCBwcmltaXRpdmUsIHByaW1pdGl2ZS5tZXNoIGFzIE1lc2gsIHJlbmRlclBhc3MsIGNhbWVyYUlkKTtcbiAgICBpZiAoY3VsbGVkRHJhdz8uZGVmb3JtZWRWZXJ0ZXhPZmZzZXQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgLy8gVGhlIHZlcnRleCBzaGFkZXIgcmVhZHMgdGhlIHZlcnRpY2VzIGRlZm9ybWVkIGJ5IHRoZSBjb21wdXRlIHNoYWRlciBhdCB0aGlzIG9mZnNldCAocHJvY2Vzc0dlb21ldHJ5KS5cbiAgICAgIHRoaXMuX19zZWxlY3REZWZvcm1lZFZlcnRleE9mZnNldChjdWxsZWREcmF3LmRlZm9ybWVkVmVydGV4T2Zmc2V0KTtcbiAgICB9XG4gICAgY29uc3QgZHJhd1BhcmFtZXRlcnNCaW5kR3JvdXAgPSB0aGlzLl9fY3VycmVudERyYXdQYXJhbWV0ZXJzQmluZEdyb3VwITtcbiAgICBpZiAoYm91bmRCaW5kR3JvdXBzWzNdICE9PSBkcmF3UGFyYW1ldGVyc0JpbmRHcm91cCkge1xuICAgICAgcmVuZGVyQnVuZGxlRW5jb2Rlci5zZXRCaW5kR3JvdXAoMywgZHJhd1BhcmFtZXRlcnNCaW5kR3JvdXApO1xuICAgICAgYm91bmRCaW5kR3JvdXBzWzNdID0gZHJhd1BhcmFtZXRlcnNCaW5kR3JvdXA7XG4gICAgfVxuICAgIGlmIChpc0J1ZmZlckxlc3NSZW5kZXJpbmcpIHtcbiAgICAgIHJlbmRlckJ1bmRsZUVuY29kZXIuZHJhdyhyZW5kZXJQYXNzLl9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IG1lc2ggPSBwcmltaXRpdmUubWVzaCBhcyBNZXNoO1xuICAgICAgLy8gVmVydGV4IGFuZCBpbmRleCBkYXRhIGFyZSByYW5nZXMgb2YgYSBmZXcgc2hhcmVkIGJ1ZmZlcnMgKHNlZSBXZWJHcHVCdWZmZXJBcmVuYSkuXG4gICAgICBjb25zdCB2ZXJ0ZXhCdWZmZXJSYW5nZXMgPSB0aGlzLl9fdmVydGV4QnVmZmVyUmFuZ2VzO1xuICAgICAgY29uc3QgYm91bmRWZXJ0ZXhCdWZmZXJzID0gdGhpcy5fX2J1bmRsZVZlcnRleEJ1ZmZlcnM7XG4gICAgICBjb25zdCBpbnN0YW5jZUJ1ZmZlciA9IGN1bGxlZERyYXc/Lmluc3RhbmNlVmVydGV4QnVmZmVyID8/IHZlcnRleEJ1ZmZlclJhbmdlcy5nZXQobWVzaC5fdmFyaWF0aW9uVkJPVWlkKSE7XG4gICAgICBpZiAoYm91bmRWZXJ0ZXhCdWZmZXJzWzBdICE9PSBpbnN0YW5jZUJ1ZmZlcikge1xuICAgICAgICByZW5kZXJCdW5kbGVFbmNvZGVyLnNldFZlcnRleEJ1ZmZlcigwLCBpbnN0YW5jZUJ1ZmZlci5idWZmZXIsIGluc3RhbmNlQnVmZmVyLm9mZnNldCwgaW5zdGFuY2VCdWZmZXIuc2l6ZSk7XG4gICAgICAgIGJvdW5kVmVydGV4QnVmZmVyc1swXSA9IGluc3RhbmNlQnVmZmVyO1xuICAgICAgfVxuICAgICAgY29uc3QgdmJvSGFuZGxlcyA9IFZlcnRleEhhbmRsZXMhLnZib0hhbmRsZXM7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHZib0hhbmRsZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgdmVydGV4QnVmZmVyID0gdmVydGV4QnVmZmVyUmFuZ2VzLmdldCh2Ym9IYW5kbGVzW2ldKSE7XG4gICAgICAgIGlmIChib3VuZFZlcnRleEJ1ZmZlcnNbaSArIDFdICE9PSB2ZXJ0ZXhCdWZmZXIpIHtcbiAgICAgICAgICByZW5kZXJCdW5kbGVFbmNvZGVyLnNldFZlcnRleEJ1ZmZlcihpICsgMSwgdmVydGV4QnVmZmVyLmJ1ZmZlciwgdmVydGV4QnVmZmVyLm9mZnNldCwgdmVydGV4QnVmZmVyLnNpemUpO1xuICAgICAgICAgIGJvdW5kVmVydGV4QnVmZmVyc1tpICsgMV0gPSB2ZXJ0ZXhCdWZmZXI7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKHByaW1pdGl2ZS5oYXNJbmRpY2VzKCkpIHtcbiAgICAgICAgY29uc3QgaW5kaWNlc0J1ZmZlciA9IHZlcnRleEJ1ZmZlclJhbmdlcy5nZXQoVmVydGV4SGFuZGxlcyEuaWJvSGFuZGxlISkhO1xuICAgICAgICBjb25zdCBpbmRleEJpdFNpemUgPSBwcmltaXRpdmUuZ2V0SW5kZXhCaXRTaXplKCk7XG4gICAgICAgIGlmICh0aGlzLl9fYnVuZGxlSW5kZXhCdWZmZXIgIT09IGluZGljZXNCdWZmZXIgfHwgdGhpcy5fX2J1bmRsZUluZGV4Rm9ybWF0ICE9PSBpbmRleEJpdFNpemUpIHtcbiAgICAgICAgICByZW5kZXJCdW5kbGVFbmNvZGVyLnNldEluZGV4QnVmZmVyKFxuICAgICAgICAgICAgaW5kaWNlc0J1ZmZlci5idWZmZXIsXG4gICAgICAgICAgICBpbmRleEJpdFNpemUsXG4gICAgICAgICAgICBpbmRpY2VzQnVmZmVyLm9mZnNldCxcbiAgICAgICAgICAgIGluZGljZXNCdWZmZXIuc2l6ZVxuICAgICAgICAgICk7XG4gICAgICAgICAgdGhpcy5fX2J1bmRsZUluZGV4QnVmZmVyID0gaW5kaWNlc0J1ZmZlcjtcbiAgICAgICAgICB0aGlzLl9fYnVuZGxlSW5kZXhGb3JtYXQgPSBpbmRleEJpdFNpemU7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKGN1bGxlZERyYXcgIT0gbnVsbCkge1xuICAgICAgICAgIHJlbmRlckJ1bmRsZUVuY29kZXIuZHJhd0luZGV4ZWRJbmRpcmVjdChjdWxsZWREcmF3LmluZGlyZWN0QnVmZmVyLCBjdWxsZWREcmF3LmluZGlyZWN0T2Zmc2V0KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb25zdCBpbmRpY2VzQWNjZXNzb3IgPSBwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yITtcbiAgICAgICAgICAvLyBUaGUgaW5zdGFuY2UgY291bnQgaGFzIHRvIG1hdGNoIHRoZSB2YXJpYXRpb24gZGF0YSwgbm90IHRoZSBlbnRpdGllcyB0aGF0IHNoYXJlIHRoZVxuICAgICAgICAgIC8vIG1lc2g6IGFuIGVudGl0eSB0aGF0IGpvaW5lZCBpdCBhZnRlciB0aGUgbGFzdCBMb2FkIHN0YWdlIGlzIG5vdCBpbiB0aGUgZGF0YSB5ZXQuXG4gICAgICAgICAgcmVuZGVyQnVuZGxlRW5jb2Rlci5kcmF3SW5kZXhlZChpbmRpY2VzQWNjZXNzb3IuZWxlbWVudENvdW50LCBtZXNoLl92YXJpYXRpb25JbnN0YW5jZUNvdW50KTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIGlmIChjdWxsZWREcmF3ICE9IG51bGwpIHtcbiAgICAgICAgcmVuZGVyQnVuZGxlRW5jb2Rlci5kcmF3SW5kaXJlY3QoY3VsbGVkRHJhdy5pbmRpcmVjdEJ1ZmZlciwgY3VsbGVkRHJhdy5pbmRpcmVjdE9mZnNldCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCB2ZXJ0ZXhDb3VudCA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbMF0uZWxlbWVudENvdW50O1xuICAgICAgICByZW5kZXJCdW5kbGVFbmNvZGVyLmRyYXcodmVydGV4Q291bnQsIG1lc2guX3ZhcmlhdGlvbkluc3RhbmNlQ291bnQpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgdGhlIGRyYXcgb2YgYSBwcmltaXRpdmUgZm9yIEdQVSBjdWxsaW5nIHdoZW4gaXQgYXBwbGllcywgc28gdGhhdCBpdCBpcyByZWNvcmRlZCBhcyBhbiBpbmRpcmVjdCBkcmF3LlxuICAgKiBUaGUgY29uZGl0aW9uIG11c3QgbWF0Y2ggdGhlIG9uZSBvZiB0aGUgQ1BVIGN1bGxpbmcgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2N1bGxpbmdXaXRoVmlld0ZydXN0dW0pLCB3aGljaFxuICAgKiBrZWVwcyB0aGUgcHJpbWl0aXZlcyBvZiBzdWNoIG1lc2hlcyBpbiB0aGUgcmVuZGVyIGxpc3QgcmVnYXJkbGVzcyBvZiB0aGVpciB2aXNpYmlsaXR5LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaW5kaXJlY3QgZHJhdywgb3IgdW5kZWZpbmVkIHRvIGRyYXcgZXZlcnkgaW5zdGFuY2UgZGlyZWN0bHkgKEdQVSBjdWxsaW5nIGRpc2FibGVkLCBub3QgYXBwbGljYWJsZSxcbiAgICogICBvciBpdHMgdGFibGVzIGFyZSBmdWxsIGZvciB0aGlzIGZyYW1lKVxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlZ2lzdGVyR3B1Q3VsbGVkRHJhdyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBwcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICBtZXNoOiBNZXNoLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgY2FtZXJhSWQ6IG51bWJlclxuICApOiBHcHVDdWxsZWREcmF3IHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBncHVDdWxsaW5nID0gdGhpcy5fX2dwdUN1bGxpbmc7XG4gICAgaWYgKFxuICAgICAgZ3B1Q3VsbGluZyA9PSBudWxsIHx8XG4gICAgICAhZ3B1Q3VsbGluZy5pc1JlY29yZGluZyB8fFxuICAgICAgIW1lc2guX2lzR3B1Q3VsbGFibGUgfHxcbiAgICAgICFNZXNoUmVuZGVyZXJDb21wb25lbnQuX2lzR3B1Q3VsbGluZ0FjdGl2ZShlbmdpbmUsIHJlbmRlclBhc3MpXG4gICAgKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCBlbGVtZW50Q291bnQgPSBwcmltaXRpdmUuaGFzSW5kaWNlcygpXG4gICAgICA/IHByaW1pdGl2ZS5pbmRpY2VzQWNjZXNzb3IhLmVsZW1lbnRDb3VudFxuICAgICAgOiBwcmltaXRpdmUuYXR0cmlidXRlQWNjZXNzb3JzWzBdLmVsZW1lbnRDb3VudDtcbiAgICByZXR1cm4gZ3B1Q3VsbGluZy5yZWdpc3RlckRyYXcoZW5naW5lLCBtZXNoLCBwcmltaXRpdmUsIGNhbWVyYUlkLCBlbGVtZW50Q291bnQpO1xuICB9XG5cbiAgLyoqXG4gICAqIE5vdGlmaWVzIHRoZSBHUFUgY3VsbGluZyB0aGF0IHRoZSBHUFUgaW5zdGFuY2UgZGF0YSAodHJhbnNmb3JtcywgdmlzaWJpbGl0eSwgY2FtZXJhcykgd2FzIHVwbG9hZGVkLCBzbyB0aGVcbiAgICogY3VsbGluZyBydW5zIGFnYWluIGluIHRoaXMgZnJhbWUuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX21hcmtHcHVDdWxsaW5nSW5wdXRzRGlydHkoKSB7XG4gICAgdGhpcy5fX2dwdUN1bGxpbmc/Lm1hcmtJbnB1dHNEaXJ0eSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBHUFUgY3VsbGluZyBvZiB0aGUgaW5zdGFuY2VzLCBpZiBpdCB3YXMgY3JlYXRlZCAoZm9yIHRlc3RzIGFuZCBzdGF0aXN0aWNzKS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0R3B1Q3VsbGluZygpOiBXZWJHcHVHcHVDdWxsaW5nIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2dwdUN1bGxpbmc7XG4gIH1cblxuICAvKipcbiAgICogUmVsZWFzZXMgdGhlIEdQVSBjdWxsaW5nIHJlc291cmNlcy4gVGhlIHJlbmRlciBidW5kbGVzIHJlY29yZGluZyBjdWxsZWQgZHJhd3MgYXJlIGRyb3BwZWQgd2l0aCB0aGVtLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9kZXN0cm95R3B1Q3VsbGluZygpIHtcbiAgICBpZiAodGhpcy5fX2dwdUN1bGxpbmcgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICAgIHRoaXMuX19ncHVDdWxsaW5nLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZ3B1Q3VsbGluZyA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyIGZvciBlZmZpY2llbnQgcmVuZGVyaW5nLlxuICAgKiBSZW5kZXIgYnVuZGxlcyBhbGxvdyBwcmUtcmVjb3JkaW5nIG9mIHJlbmRlcmluZyBjb21tYW5kcyBmb3IgYmV0dGVyIHBlcmZvcm1hbmNlLlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyB0aGF0IHdpbGwgdXNlIHRoaXMgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0UmVuZGVyQnVuZGxlRGVzY3JpcHRvcihcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHg6IG51bWJlclxuICApOiBHUFVSZW5kZXJCdW5kbGVFbmNvZGVyRGVzY3JpcHRvciB7XG4gICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb2x2ZUZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRSZXNvbHZlRnJhbWVidWZmZXIoKTtcbiAgICBsZXQgY29sb3JGb3JtYXRzOiBHUFVUZXh0dXJlRm9ybWF0W10gPSBbXTtcbiAgICBsZXQgZGVwdGhTdGVuY2lsRm9ybWF0OiBHUFVUZXh0dXJlRm9ybWF0IHwgdW5kZWZpbmVkO1xuICAgIGxldCBzYW1wbGVDb3VudCA9IDE7XG4gICAgY29uc3Qgd2VieHJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIGlmIChmcmFtZWJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICBmb3IgKGNvbnN0IGNvbG9yQXR0YWNobWVudCBvZiBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzKSB7XG4gICAgICAgIGlmIChjb2xvckF0dGFjaG1lbnQgPT0gbnVsbCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHRleHR1cmVSZXNvdXJjZVVpZCA9IChjb2xvckF0dGFjaG1lbnQgYXMgeyBfdGV4dHVyZVJlc291cmNlVWlkPzogV2ViR0xSZXNvdXJjZUhhbmRsZSB9KVxuICAgICAgICAgIC5fdGV4dHVyZVJlc291cmNlVWlkO1xuICAgICAgICBpZiAodGV4dHVyZVJlc291cmNlVWlkID09IG51bGwgfHwgdGV4dHVyZVJlc291cmNlVWlkIDwgMCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0ZXh0dXJlUmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmUgfCB1bmRlZmluZWQ7XG4gICAgICAgIGlmICh0ZXh0dXJlICE9IG51bGwpIHtcbiAgICAgICAgICBjb2xvckZvcm1hdHMucHVzaCh0ZXh0dXJlLmZvcm1hdCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKHJlc29sdmVGcmFtZWJ1ZmZlciAhPSBudWxsICYmIGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMubGVuZ3RoID4gMCkge1xuICAgICAgICBjb25zdCBtc2FhQXR0YWNobWVudCA9IGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHNbMF0gYXMgUmVuZGVyQnVmZmVyIHwgdW5kZWZpbmVkO1xuICAgICAgICBjb25zdCBzYW1wbGVkQ291bnQgPSBtc2FhQXR0YWNobWVudD8uc2FtcGxlQ291bnQ7XG4gICAgICAgIGlmICh0eXBlb2Ygc2FtcGxlZENvdW50ID09PSAnbnVtYmVyJyAmJiBzYW1wbGVkQ291bnQgPiAwKSB7XG4gICAgICAgICAgc2FtcGxlQ291bnQgPSBzYW1wbGVkQ291bnQ7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudCAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGRlcHRoVGV4dHVyZVVpZCA9IChmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQgYXMgeyBfdGV4dHVyZVJlc291cmNlVWlkPzogV2ViR0xSZXNvdXJjZUhhbmRsZSB9KVxuICAgICAgICAgIC5fdGV4dHVyZVJlc291cmNlVWlkO1xuICAgICAgICBpZiAoZGVwdGhUZXh0dXJlVWlkICE9IG51bGwgJiYgZGVwdGhUZXh0dXJlVWlkID49IDApIHtcbiAgICAgICAgICBjb25zdCBkZXB0aFRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChkZXB0aFRleHR1cmVVaWQpIGFzIEdQVVRleHR1cmUgfCB1bmRlZmluZWQ7XG4gICAgICAgICAgZGVwdGhTdGVuY2lsRm9ybWF0ID0gZGVwdGhUZXh0dXJlPy5mb3JtYXQ7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgZGVwdGhTdGVuY2lsRm9ybWF0ID0gdW5kZWZpbmVkO1xuICAgICAgICB9XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBkZXB0aFN0ZW5jaWxGb3JtYXQgPSB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgfSBlbHNlIGlmICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSB7XG4gICAgICBjb25zdCB2aWV3ID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVSEudmlld3NbZGlzcGxheUlkeF07XG4gICAgICBjb25zdCBzdWJJbWFnZSA9IGVuZ2luZS5lbmdpbmVTdGF0ZS54ckdwdUJpbmRpbmcuZ2V0Vmlld1N1YkltYWdlKFxuICAgICAgICBlbmdpbmUuZW5naW5lU3RhdGUueHJQcm9qZWN0aW9uTGF5ZXJXZWJHUFUhLFxuICAgICAgICB2aWV3XG4gICAgICApO1xuICAgICAgY29sb3JGb3JtYXRzID0gW3N1YkltYWdlLmNvbG9yVGV4dHVyZS5mb3JtYXRdO1xuICAgICAgZGVwdGhTdGVuY2lsRm9ybWF0ID0gc3ViSW1hZ2UuZGVwdGhTdGVuY2lsVGV4dHVyZS5mb3JtYXQ7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbG9yRm9ybWF0cyA9IFtuYXZpZ2F0b3IuZ3B1LmdldFByZWZlcnJlZENhbnZhc0Zvcm1hdCgpXTtcbiAgICAgIGRlcHRoU3RlbmNpbEZvcm1hdCA9IHRoaXMuX19zeXN0ZW1EZXB0aFRleHR1cmUgIT0gbnVsbCA/IHRoaXMuX19zeXN0ZW1EZXB0aFRleHR1cmUuZm9ybWF0IDogREVGQVVMVF9ERVBUSF9GT1JNQVQ7XG4gICAgfVxuXG4gICAgaWYgKGNvbG9yRm9ybWF0cy5sZW5ndGggPT09IDApIHtcbiAgICAgIGNvbG9yRm9ybWF0cyA9IFtuYXZpZ2F0b3IuZ3B1LmdldFByZWZlcnJlZENhbnZhc0Zvcm1hdCgpXTtcbiAgICB9XG5cbiAgICBjb25zdCBkZXNjcmlwdG9yID0ge1xuICAgICAgY29sb3JGb3JtYXRzLFxuICAgICAgZGVwdGhTdGVuY2lsRm9ybWF0LFxuICAgICAgc2FtcGxlQ291bnQsXG4gICAgfTtcblxuICAgIHJldHVybiBkZXNjcmlwdG9yO1xuICB9XG5cbiAgZ2V0RWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcmVuZGVyUGFzcz86IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeCA9IDBcbiAgKTogeyBjb2xvckZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQ7IGRlcHRoRm9ybWF0PzogR1BVVGV4dHVyZUZvcm1hdCB9IHtcbiAgICBpZiAocmVuZGVyUGFzcyA9PSBudWxsKSB7XG4gICAgICBjb25zdCBvcHRpb25zID0ge1xuICAgICAgICBjb2xvckZvcm1hdDogbmF2aWdhdG9yLmdwdS5nZXRQcmVmZXJyZWRDYW52YXNGb3JtYXQoKSxcbiAgICAgICAgZGVwdGhGb3JtYXQ6IHVuZGVmaW5lZCxcbiAgICAgIH07XG4gICAgICByZXR1cm4gb3B0aW9ucztcbiAgICB9XG5cbiAgICBjb25zdCBmcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0RnJhbWVidWZmZXIoKTtcbiAgICBjb25zdCByZXNvbHZlRnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldFJlc29sdmVGcmFtZWJ1ZmZlcigpO1xuICAgIGxldCBjb2xvckZvcm1hdDogR1BVVGV4dHVyZUZvcm1hdCB8IHVuZGVmaW5lZDtcbiAgICBpZiAocmVzb2x2ZUZyYW1lYnVmZmVyICE9IG51bGwgJiYgcmVzb2x2ZUZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMubGVuZ3RoID4gMCkge1xuICAgICAgY29uc3QgdGV4dHVyZVJlc291cmNlVWlkID0gKFxuICAgICAgICByZXNvbHZlRnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50c1swXSBhcyB7IF90ZXh0dXJlUmVzb3VyY2VVaWQ/OiBXZWJHTFJlc291cmNlSGFuZGxlIH1cbiAgICAgICkuX3RleHR1cmVSZXNvdXJjZVVpZDtcbiAgICAgIGNvbnN0IHRleHR1cmUgPVxuICAgICAgICB0ZXh0dXJlUmVzb3VyY2VVaWQgIT0gbnVsbFxuICAgICAgICAgID8gKHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KHRleHR1cmVSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZSB8IHVuZGVmaW5lZClcbiAgICAgICAgICA6IHVuZGVmaW5lZDtcbiAgICAgIGNvbG9yRm9ybWF0ID0gdGV4dHVyZT8uZm9ybWF0O1xuICAgIH0gZWxzZSBpZiAoZnJhbWVidWZmZXIgIT0gbnVsbCAmJiBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzLmxlbmd0aCA+IDApIHtcbiAgICAgIGNvbnN0IHRleHR1cmVSZXNvdXJjZVVpZCA9IChmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzWzBdIGFzIHsgX3RleHR1cmVSZXNvdXJjZVVpZD86IFdlYkdMUmVzb3VyY2VIYW5kbGUgfSlcbiAgICAgICAgLl90ZXh0dXJlUmVzb3VyY2VVaWQ7XG4gICAgICBjb25zdCB0ZXh0dXJlID1cbiAgICAgICAgdGV4dHVyZVJlc291cmNlVWlkICE9IG51bGxcbiAgICAgICAgICA/ICh0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0ZXh0dXJlUmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmUgfCB1bmRlZmluZWQpXG4gICAgICAgICAgOiB1bmRlZmluZWQ7XG4gICAgICBjb2xvckZvcm1hdCA9IHRleHR1cmU/LmZvcm1hdDtcbiAgICB9IGVsc2UgaWYgKGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgY29uc3QgdmlldyA9IGVuZ2luZS5lbmdpbmVTdGF0ZS54clBvc2VXZWJHUFUhLnZpZXdzW2Rpc3BsYXlJZHhdO1xuICAgICAgY29uc3Qgc3ViSW1hZ2UgPSBlbmdpbmUuZW5naW5lU3RhdGUueHJHcHVCaW5kaW5nLmdldFZpZXdTdWJJbWFnZShcbiAgICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLnhyUHJvamVjdGlvbkxheWVyV2ViR1BVISxcbiAgICAgICAgdmlld1xuICAgICAgKTtcbiAgICAgIGNvbG9yRm9ybWF0ID0gc3ViSW1hZ2UuY29sb3JUZXh0dXJlLmZvcm1hdDtcbiAgICB9IGVsc2Uge1xuICAgICAgY29sb3JGb3JtYXQgPSBuYXZpZ2F0b3IuZ3B1LmdldFByZWZlcnJlZENhbnZhc0Zvcm1hdCgpO1xuICAgIH1cbiAgICBjb25zdCBvcHRpb25zID0ge1xuICAgICAgY29sb3JGb3JtYXQsXG4gICAgICBkZXB0aEZvcm1hdDogdW5kZWZpbmVkLFxuICAgIH07XG4gICAgcmV0dXJuIG9wdGlvbnM7XG4gIH1cblxuICBnZXRPckNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyRXh0ZXJuYWxSZW5kZXJpbmcoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBkaXNwbGF5SWR4OiBudW1iZXJcbiAgKTogR1BVUmVuZGVyUGFzc0VuY29kZXIgfCB1bmRlZmluZWQge1xuICAgIC8vIEV4ZWN1dGVzIGEgcGVuZGluZyBidW5kbGUgb2YgdGhlIHNhbWUgcmVuZGVyIHBhc3MgaW50byB0aGUgb3BlbiBwYXNzLCBhcyBiZWZvcmUuXG4gICAgdGhpcy5fX2ZsdXNoUmVuZGVyUGFzc1dvcmsoKTtcbiAgICBpZiAodGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlRW5jb2RlcigpO1xuICAgIH1cblxuICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgIGNvbnN0IHJlc29sdmVGcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3Qgd2VieHJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIGNvbnN0IGNvbG9yQXR0YWNobWVudHM6IEdQVVJlbmRlclBhc3NDb2xvckF0dGFjaG1lbnRbXSA9IFtdO1xuICAgIGlmIChyZXNvbHZlRnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgZm9yIChjb25zdCBjb2xvckF0dGFjaG1lbnQgb2YgcmVzb2x2ZUZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMpIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZVZpZXcgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChcbiAgICAgICAgICBjb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZFxuICAgICAgICApIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICAgIHZpZXc6IHRleHR1cmVWaWV3LFxuICAgICAgICAgIGxvYWRPcDogJ2xvYWQnLFxuICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgZm9yIChjb25zdCBjb2xvckF0dGFjaG1lbnQgb2YgZnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50cykge1xuICAgICAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KFxuICAgICAgICAgIGNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgdmlldzogdGV4dHVyZVZpZXcsXG4gICAgICAgICAgbG9hZE9wOiAnbG9hZCcsXG4gICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfSBlbHNlIGlmICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSB7XG4gICAgICBjb25zdCB2aWV3ID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVSEudmlld3NbZGlzcGxheUlkeF07XG4gICAgICBjb25zdCBzdWJJbWFnZSA9IGVuZ2luZS5lbmdpbmVTdGF0ZS54ckdwdUJpbmRpbmcuZ2V0Vmlld1N1YkltYWdlKFxuICAgICAgICBlbmdpbmUuZW5naW5lU3RhdGUueHJQcm9qZWN0aW9uTGF5ZXJXZWJHUFUhLFxuICAgICAgICB2aWV3XG4gICAgICApO1xuICAgICAgY29sb3JBdHRhY2htZW50cy5wdXNoKHtcbiAgICAgICAgdmlldzogc3ViSW1hZ2UuY29sb3JUZXh0dXJlLmNyZWF0ZVZpZXcoc3ViSW1hZ2UuZ2V0Vmlld0Rlc2NyaXB0b3IoKSksXG4gICAgICAgIGxvYWRPcDogJ2xvYWQnLFxuICAgICAgICBzdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgfSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgIHZpZXc6IHRoaXMuX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCksXG4gICAgICAgIGxvYWRPcDogJ2xvYWQnLFxuICAgICAgICBzdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgaWYgKGNvbG9yQXR0YWNobWVudHMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgIGNvbG9yQXR0YWNobWVudHMsXG4gICAgICBsYWJlbDogYCR7cmVuZGVyUGFzcy51bmlxdWVOYW1lfV9FZmZla3NlZXJFeHRlcm5hbGAsXG4gICAgfTtcbiAgICB0aGlzLl9fYWRkVGltZXN0YW1wV3JpdGVzKHJlbmRlclBhc3NEZXNjcmlwdG9yKTtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPSB0aGlzLl9fY29tbWFuZEVuY29kZXIhLmJlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgcmV0dXJuIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcjtcbiAgfVxuXG4gIGNyZWF0ZVJlbmRlckJ1bmRsZUVuY29kZXIoZW5naW5lOiBFbmdpbmUsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IG51bWJlcikge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgcmVuZGVyQnVuZGxlRGVzY3JpcHRvciA9IHRoaXMuX19nZXRSZW5kZXJCdW5kbGVEZXNjcmlwdG9yKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gICAgY29uc3QgZGVzY3JpcHRvcktleSA9IEpTT04uc3RyaW5naWZ5KHtcbiAgICAgIGNvbG9yRm9ybWF0czogcmVuZGVyQnVuZGxlRGVzY3JpcHRvci5jb2xvckZvcm1hdHMsXG4gICAgICBkZXB0aFN0ZW5jaWxGb3JtYXQ6IHJlbmRlckJ1bmRsZURlc2NyaXB0b3IuZGVwdGhTdGVuY2lsRm9ybWF0ID8/IG51bGwsXG4gICAgICBzYW1wbGVDb3VudDogcmVuZGVyQnVuZGxlRGVzY3JpcHRvci5zYW1wbGVDb3VudCxcbiAgICB9KTtcblxuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyT3duZXIgPSByZW5kZXJQYXNzO1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyRGlzcGxheUlkeCA9IGRpc3BsYXlJZHg7XG4gICAgaWYgKHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyICE9IG51bGwgJiYgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXJLZXkgPT09IGRlc2NyaXB0b3JLZXkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2RlciA9IGdwdURldmljZS5jcmVhdGVSZW5kZXJCdW5kbGVFbmNvZGVyKHJlbmRlckJ1bmRsZURlc2NyaXB0b3IpO1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyS2V5ID0gZGVzY3JpcHRvcktleTtcbiAgICB0aGlzLl9fcmVzZXRCdW5kbGVFbmNvZGVyU3RhdGUoKTtcbiAgICAvLyBUaGUgR1BVIGN1bGxpbmcgYWxsb2NhdGlvbnMgbWFkZSBieSB0aGUgZHJhd3Mgb2YgdGhpcyBlbmNvZGVyIGJlbG9uZyB0byB0aGUgYnVuZGxlIGl0IHByb2R1Y2VzLlxuICAgIGlmIChlbmdpbmUuY29uZmlnLmlzR3B1Q3VsbGluZ0VuYWJsZWQpIHtcbiAgICAgIHRoaXMuX19ncHVDdWxsaW5nID8/PSBuZXcgV2ViR3B1R3B1Q3VsbGluZyhncHVEZXZpY2UpO1xuICAgIH1cbiAgICB0aGlzLl9fZ3B1Q3VsbGluZz8uYmVnaW5SZWNvcmRpbmcoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBGb3JnZXRzIHRoZSBzdGF0ZSByZWNvcmRlZCBpbnRvIHRoZSByZW5kZXIgYnVuZGxlIGVuY29kZXIuIEEgbmV3IGVuY29kZXIgc3RhcnRzIHdpdGhvdXQgYW55XG4gICAqIHBpcGVsaW5lLCBiaW5kIGdyb3VwIG9yIGJ1ZmZlciBzZXQuXG4gICAqL1xuICBwcml2YXRlIF9fcmVzZXRCdW5kbGVFbmNvZGVyU3RhdGUoKSB7XG4gICAgdGhpcy5fX2J1bmRsZVBpcGVsaW5lID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19idW5kbGVCaW5kR3JvdXBzLmxlbmd0aCA9IDA7XG4gICAgdGhpcy5fX2J1bmRsZVZlcnRleEJ1ZmZlcnMubGVuZ3RoID0gMDtcbiAgICB0aGlzLl9fYnVuZGxlSW5kZXhCdWZmZXIgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX2J1bmRsZUluZGV4Rm9ybWF0ID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSByZW5kZXIgcGFzcyBlbmNvZGVyIGZvciBpbW1lZGlhdGUgcmVuZGVyaW5nIGNvbW1hbmRzLlxuICAgKiBUaGlzIGVuY29kZXIgaXMgdXNlZCBmb3IgcmVjb3JkaW5nIHJlbmRlcmluZyBjb21tYW5kcyB0aGF0IHdpbGwgYmUgZXhlY3V0ZWQgaW1tZWRpYXRlbHkuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbmZpZ3VyYXRpb24gaW5jbHVkaW5nIHRhcmdldHMgYW5kIGNsZWFyIHZhbHVlc1xuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBkaXNwbGF5IGluZGV4IGZvciBzdGVyZW8gcmVuZGVyaW5nICgwIGZvciBsZWZ0IGV5ZSwgMSBmb3IgcmlnaHQgZXllKVxuICAgKi9cbiAgcHJpdmF0ZSBjcmVhdGVSZW5kZXJQYXNzRW5jb2RlcihlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogbnVtYmVyKSB7XG4gICAgaWYgKFxuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyICE9IG51bGwgJiZcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2Rlck93bmVyID09PSByZW5kZXJQYXNzICYmXG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4ID09PSBkaXNwbGF5SWR4ICYmXG4gICAgICAhdGhpcy5fX3BlbmRpbmdDbGVhci5hY3RpdmVcbiAgICApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdGFyZ2V0Vmlld3MgPSB0aGlzLl9fY2FuZGlkYXRlUmVuZGVyUGFzc1RhcmdldFZpZXdzO1xuICAgIGNvbnN0IHRhcmdldEtpbmQgPSB0aGlzLl9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyhlbmdpbmUsIHJlbmRlclBhc3MsIHRhcmdldFZpZXdzKTtcblxuICAgIGxldCBtZXJnZVBlbmRpbmdDbGVhciA9IGZhbHNlO1xuICAgIGNvbnN0IHBlbmRpbmdDbGVhciA9IHRoaXMuX19wZW5kaW5nQ2xlYXI7XG4gICAgaWYgKHBlbmRpbmdDbGVhci5hY3RpdmUpIHtcbiAgICAgIGlmIChcbiAgICAgICAgdGFyZ2V0S2luZCAhPT0gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfTk9ORSAmJlxuICAgICAgICB0YXJnZXRLaW5kID09PSBwZW5kaW5nQ2xlYXIudGFyZ2V0S2luZCAmJlxuICAgICAgICBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX19pc1NhbWVUYXJnZXRWaWV3cyh0YXJnZXRWaWV3cywgcGVuZGluZ0NsZWFyLnRhcmdldFZpZXdzKVxuICAgICAgKSB7XG4gICAgICAgIC8vIE5vdGhpbmcgaGFzIGJlZW4gZW5jb2RlZCBiZXR3ZWVuIHRoZSBwZW5kaW5nIGNsZWFyIGFuZCB0aGlzIHJlbmRlciBwYXNzLCBzbyB0aGUgY2xlYXJcbiAgICAgICAgLy8gY2FuIGJlIGZvbGRlZCBpbnRvIHRoZSBsb2FkIG9wcyBvZiB0aGUgcmVuZGVyIHBhc3MgdGhhdCBpcyBiZWd1biBiZWxvdy5cbiAgICAgICAgbWVyZ2VQZW5kaW5nQ2xlYXIgPSB0cnVlO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5fX2VuY29kZVBlbmRpbmdDbGVhcigpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmICh0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgIT0gbnVsbCkge1xuICAgICAgaWYgKFxuICAgICAgICAhbWVyZ2VQZW5kaW5nQ2xlYXIgJiZcbiAgICAgICAgdGFyZ2V0S2luZCAhPT0gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfTk9ORSAmJlxuICAgICAgICB0YXJnZXRLaW5kID09PSB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRLaW5kICYmXG4gICAgICAgICFyZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlciAmJlxuICAgICAgICAhcmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgJiZcbiAgICAgICAgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9faXNTYW1lVGFyZ2V0Vmlld3ModGFyZ2V0Vmlld3MsIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldFZpZXdzKVxuICAgICAgKSB7XG4gICAgICAgIC8vIFNhbWUgYXR0YWNobWVudHMgYW5kIG5vdGhpbmcgdG8gY2xlYXI6IGtlZXAgZHJhd2luZyBpbnRvIHRoZSBvcGVuIHJlbmRlciBwYXNzLlxuICAgICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJPd25lciA9IHJlbmRlclBhc3M7XG4gICAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHggPSBkaXNwbGF5SWR4O1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICB0aGlzLl9fZW5kUmVuZGVyUGFzc0VuY29kZXIoKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fYmVnaW5SZW5kZXJQYXNzRW5jb2RlcihlbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgsIG1lcmdlUGVuZGluZ0NsZWFyKTtcbiAgICBpZiAobWVyZ2VQZW5kaW5nQ2xlYXIpIHtcbiAgICAgIHRoaXMuX19yZXNldFBlbmRpbmdDbGVhcigpO1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyT3duZXIgPSByZW5kZXJQYXNzO1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyRGlzcGxheUlkeCA9IGRpc3BsYXlJZHg7XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRLaW5kID0gdGFyZ2V0S2luZDtcbiAgICAgIC8vIFN3YXAgdGhlIHNjcmF0Y2ggYXJyYXlzIGluc3RlYWQgb2YgY29weWluZyB0aGUgdmlld3MuXG4gICAgICB0aGlzLl9fY2FuZGlkYXRlUmVuZGVyUGFzc1RhcmdldFZpZXdzID0gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0Vmlld3M7XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRWaWV3cyA9IHRhcmdldFZpZXdzO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0cyB0aGUgYXR0YWNobWVudCB2aWV3cyBgX19iZWdpblJlbmRlclBhc3NFbmNvZGVyYCB3b3VsZCB1c2UgZm9yIHRoZSByZW5kZXIgcGFzcy5cbiAgICogTXVzdCBiZSBrZXB0IGluIHN5bmMgd2l0aCB0aGUgYXR0YWNobWVudCBzZWxlY3Rpb24gaW4gYF9fYmVnaW5SZW5kZXJQYXNzRW5jb2RlcmAuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBraW5kIG9mIHRoZSB0YXJnZXQsIG9yIGBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FYCBpZiB0aGUgcmVuZGVyIHBhc3MgbXVzdCBub3QgYmUgbWVyZ2VkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2NvbGxlY3RSZW5kZXJQYXNzVGFyZ2V0Vmlld3MoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBvdXQ6IChHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZClbXVxuICApOiBudW1iZXIge1xuICAgIG91dC5sZW5ndGggPSAwO1xuICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgIGNvbnN0IHJlc29sdmVGcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3Qgd2ViR3B1UmVzb3VyY2VzID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcztcblxuICAgIGlmIChyZXNvbHZlRnJhbWVidWZmZXIgIT0gbnVsbCAmJiBmcmFtZWJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHJlc29sdmVGcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IGNvbG9yQXR0YWNobWVudCA9IGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHNbaV0gYXMgUmVuZGVyQnVmZmVyO1xuICAgICAgICBjb25zdCByZXNvbHZlQ29sb3JBdHRhY2htZW50ID0gcmVzb2x2ZUZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHNbaV0gYXMgUmVuZGVyQnVmZmVyO1xuICAgICAgICBvdXQucHVzaCh3ZWJHcHVSZXNvdXJjZXMuZ2V0KGNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldyk7XG4gICAgICAgIG91dC5wdXNoKHdlYkdwdVJlc291cmNlcy5nZXQocmVzb2x2ZUNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldyk7XG4gICAgICB9XG4gICAgICBsZXQgZGVwdGhUZXh0dXJlVmlldyA9IHRoaXMuX19zeXN0ZW1EZXB0aFRleHR1cmVWaWV3O1xuICAgICAgY29uc3QgZGVwdGhBdHRhY2htZW50ID0gZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50O1xuICAgICAgaWYgKGRlcHRoQXR0YWNobWVudCAhPSBudWxsICYmIHdlYkdwdVJlc291cmNlcy5nZXQoZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlUmVzb3VyY2VVaWQpICE9IG51bGwpIHtcbiAgICAgICAgZGVwdGhUZXh0dXJlVmlldyA9IHdlYkdwdVJlc291cmNlcy5nZXQoZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlVmlld1Jlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgIH1cbiAgICAgIG91dC5wdXNoKGRlcHRoVGV4dHVyZVZpZXcpO1xuICAgICAgcmV0dXJuIFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX01TQUFfUkVTT0xWRTtcbiAgICB9XG5cbiAgICBpZiAoZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgZm9yIChjb25zdCBjb2xvckF0dGFjaG1lbnQgb2YgZnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50cykge1xuICAgICAgICBvdXQucHVzaCh3ZWJHcHVSZXNvdXJjZXMuZ2V0KGNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldyk7XG4gICAgICB9XG4gICAgICBsZXQgZGVwdGhUZXh0dXJlVmlldzogR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQ7XG4gICAgICBjb25zdCBkZXB0aEF0dGFjaG1lbnQgPSBmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQ7XG4gICAgICBpZiAoZGVwdGhBdHRhY2htZW50ICE9IG51bGwgJiYgd2ViR3B1UmVzb3VyY2VzLmdldChkZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVSZXNvdXJjZVVpZCkgIT0gbnVsbCkge1xuICAgICAgICBkZXB0aFRleHR1cmVWaWV3ID0gd2ViR3B1UmVzb3VyY2VzLmdldChkZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICB9XG4gICAgICBvdXQucHVzaChkZXB0aFRleHR1cmVWaWV3KTtcbiAgICAgIHJldHVybiBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9GUkFNRUJVRkZFUjtcbiAgICB9XG5cbiAgICBpZiAoZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZD8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSB7XG4gICAgICAvLyBXZWJYUiBzdWItaW1hZ2Ugdmlld3MgYXJlIGNyZWF0ZWQgcGVyIHJlbmRlciBwYXNzLCBzbyB0aGV5IGFyZSBuZXZlciBtZXJnZWQuXG4gICAgICByZXR1cm4gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfTk9ORTtcbiAgICB9XG5cbiAgICBvdXQucHVzaCh0aGlzLl9fZ2V0Q29udGV4dEN1cnJlbnRUZXh0dXJlVmlldygpKTtcbiAgICBvdXQucHVzaCh0aGlzLl9fc3lzdGVtRGVwdGhUZXh0dXJlVmlldyk7XG4gICAgcmV0dXJuIFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX0NBTlZBUztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBhdHRhY2htZW50IGZvciB0aGUgY3VycmVudCBjYW52YXMgdGV4dHVyZSBvZiB0aGlzIGZyYW1lLlxuICAgKlxuICAgKiBXaGVuIHRoZSBicm93c2VyIGFjY2VwdHMgYSBHUFVUZXh0dXJlIHdoZXJlIGEgR1BVVGV4dHVyZVZpZXcgaXMgZXhwZWN0ZWQgKHRoZSB0ZXh0dXJlJ3MgZGVmYXVsdFxuICAgKiB2aWV3IGlzIHVzZWQpLCB0aGUgdGV4dHVyZSBpdHNlbGYgaXMgcmV0dXJuZWQuIFRoaXMgc2F2ZXMgYSBgY3JlYXRlVmlldygpYCBjYWxsIHBlciBmcmFtZS5cbiAgICovXG4gIHByaXZhdGUgX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCk6IEdQVVRleHR1cmVWaWV3IHtcbiAgICBsZXQgdmlldyA9IHRoaXMuX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3O1xuICAgIGlmICh2aWV3ID09IG51bGwpIHtcbiAgICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuY29udGV4dC5nZXRDdXJyZW50VGV4dHVyZSgpO1xuICAgICAgdmlldyA9IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2lzVGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0ZWQodGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZSlcbiAgICAgICAgPyAodGV4dHVyZSBhcyB1bmtub3duIGFzIEdQVVRleHR1cmVWaWV3KVxuICAgICAgICA6IHRleHR1cmUuY3JlYXRlVmlldygpO1xuICAgICAgdGhpcy5fX2NvbnRleHRDdXJyZW50VGV4dHVyZVZpZXcgPSB2aWV3O1xuICAgIH1cbiAgICByZXR1cm4gdmlldztcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fdGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0OiBib29sZWFuIHwgdW5kZWZpbmVkO1xuXG4gIC8qKlxuICAgKiBEZXRlY3RzIG9uY2Ugd2hldGhlciBhIEdQVVRleHR1cmUgY2FuIGJlIHBhc3NlZCBhcyBhIHJlbmRlciBwYXNzIGF0dGFjaG1lbnQgdmlldy5cbiAgICogQnJvd3NlcnMgdGhhdCBkbyBub3Qgc3VwcG9ydCBpdCB0aHJvdyBhIFR5cGVFcnJvciB3aGlsZSBjb252ZXJ0aW5nIHRoZSBkZXNjcmlwdG9yLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19pc1RleHR1cmVBc0F0dGFjaG1lbnRWaWV3U3VwcG9ydGVkKGdwdURldmljZTogR1BVRGV2aWNlKTogYm9vbGVhbiB7XG4gICAgbGV0IHN1cHBvcnRlZCA9IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX3RleHR1cmVBc0F0dGFjaG1lbnRWaWV3U3VwcG9ydDtcbiAgICBpZiAoc3VwcG9ydGVkICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHJldHVybiBzdXBwb3J0ZWQ7XG4gICAgfVxuICAgIGxldCB0ZXh0dXJlOiBHUFVUZXh0dXJlIHwgdW5kZWZpbmVkO1xuICAgIHRyeSB7XG4gICAgICB0ZXh0dXJlID0gZ3B1RGV2aWNlLmNyZWF0ZVRleHR1cmUoe1xuICAgICAgICBzaXplOiBbMSwgMV0sXG4gICAgICAgIGZvcm1hdDogJ3JnYmE4dW5vcm0nLFxuICAgICAgICB1c2FnZTogR1BVVGV4dHVyZVVzYWdlLlJFTkRFUl9BVFRBQ0hNRU5ULFxuICAgICAgfSk7XG4gICAgICAvLyBUaGUgZW5jb2RlciBpcyBuZXZlciBmaW5pc2hlZCBvciBzdWJtaXR0ZWQsIHNvIHRoaXMgaGFzIG5vIHNpZGUgZWZmZWN0IG9uIHRoZSBHUFUuXG4gICAgICBjb25zdCBwYXNzID0gZ3B1RGV2aWNlLmNyZWF0ZUNvbW1hbmRFbmNvZGVyKCkuYmVnaW5SZW5kZXJQYXNzKHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogW3sgdmlldzogdGV4dHVyZSBhcyB1bmtub3duIGFzIEdQVVRleHR1cmVWaWV3LCBsb2FkT3A6ICdjbGVhcicsIHN0b3JlT3A6ICdzdG9yZScgfV0sXG4gICAgICB9KTtcbiAgICAgIHBhc3MuZW5kKCk7XG4gICAgICBzdXBwb3J0ZWQgPSB0cnVlO1xuICAgIH0gY2F0Y2gge1xuICAgICAgc3VwcG9ydGVkID0gZmFsc2U7XG4gICAgfSBmaW5hbGx5IHtcbiAgICAgIHRleHR1cmU/LmRlc3Ryb3koKTtcbiAgICB9XG4gICAgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9fdGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0ID0gc3VwcG9ydGVkO1xuICAgIHJldHVybiBzdXBwb3J0ZWQ7XG4gIH1cblxuICAvKipcbiAgICogQmVnaW5zIGEgcmVuZGVyIHBhc3Mgb24gdGhlIGZyYW1lJ3MgY29tbWFuZCBlbmNvZGVyLiBBIGRlZmVycmVkIGNsZWFyIG9mIHRoZSBzeXN0ZW0gZGVwdGhcbiAgICogdGV4dHVyZSAoc2VlIGZsdXNoKCkpIGlzIGFwcGxpZWQgaGVyZSB0byB0aGUgZmlyc3QgcmVuZGVyIHBhc3MgdGhhdCBhdHRhY2hlcyBpdC5cbiAgICovXG4gIHByaXZhdGUgX19iZWdpblJlbmRlclBhc3MocmVuZGVyUGFzc0Rlc2NyaXB0b3I6IEdQVVJlbmRlclBhc3NEZXNjcmlwdG9yKTogR1BVUmVuZGVyUGFzc0VuY29kZXIge1xuICAgIGNvbnN0IGRlZmVycmVkRGVwdGhDbGVhclZhbHVlID0gdGhpcy5fX2RlZmVycmVkU3lzdGVtRGVwdGhDbGVhclZhbHVlO1xuICAgIGlmIChkZWZlcnJlZERlcHRoQ2xlYXJWYWx1ZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBjb25zdCBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0gcmVuZGVyUGFzc0Rlc2NyaXB0b3IuZGVwdGhTdGVuY2lsQXR0YWNobWVudDtcbiAgICAgIGlmIChkZXB0aFN0ZW5jaWxBdHRhY2htZW50ICE9IG51bGwgJiYgZGVwdGhTdGVuY2lsQXR0YWNobWVudC52aWV3ID09PSB0aGlzLl9fc3lzdGVtRGVwdGhUZXh0dXJlVmlldykge1xuICAgICAgICBpZiAoZGVwdGhTdGVuY2lsQXR0YWNobWVudC5kZXB0aExvYWRPcCA9PT0gJ2xvYWQnKSB7XG4gICAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudC5kZXB0aExvYWRPcCA9ICdjbGVhcic7XG4gICAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudC5kZXB0aENsZWFyVmFsdWUgPSBkZWZlcnJlZERlcHRoQ2xlYXJWYWx1ZTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fZGVmZXJyZWRTeXN0ZW1EZXB0aENsZWFyVmFsdWUgPSB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19hZGRUaW1lc3RhbXBXcml0ZXMocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICAgIHJldHVybiB0aGlzLl9fY29tbWFuZEVuY29kZXIhLmJlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gIH1cblxuICAvKiogTGV0cyB0aGUgR1BVIHRpbWVyIG1lYXN1cmUgdGhlIHJlbmRlciBwYXNzIHdoaWxlIGEgZnJhbWUgaXMgYmVpbmcgbWVhc3VyZWQuICovXG4gIHByaXZhdGUgX19hZGRUaW1lc3RhbXBXcml0ZXMocmVuZGVyUGFzc0Rlc2NyaXB0b3I6IEdQVVJlbmRlclBhc3NEZXNjcmlwdG9yKSB7XG4gICAgY29uc3QgZ3B1VGltZXIgPSB0aGlzLl9fZ3B1VGltZXI7XG4gICAgaWYgKGdwdVRpbWVyID09IG51bGwgfHwgcmVuZGVyUGFzc0Rlc2NyaXB0b3IudGltZXN0YW1wV3JpdGVzICE9IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdGltZXN0YW1wV3JpdGVzID0gZ3B1VGltZXIuZ2V0VGltZXN0YW1wV3JpdGVzKHJlbmRlclBhc3NEZXNjcmlwdG9yLmxhYmVsID8/ICdyZW5kZXJQYXNzJyk7XG4gICAgaWYgKHRpbWVzdGFtcFdyaXRlcyAhPSBudWxsKSB7XG4gICAgICByZW5kZXJQYXNzRGVzY3JpcHRvci50aW1lc3RhbXBXcml0ZXMgPSB0aW1lc3RhbXBXcml0ZXM7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIEdQVSB0aW1lciwgY3JlYXRpbmcgaXQgb24gZmlyc3QgdXNlLlxuICAgKiBAaW50ZXJuYWwgVXNlIEVuZ2luZS5ncHVUaW1lckVuYWJsZWQgYW5kIEVuZ2luZS5ncHVUaW1lTWlsbGlzZWNvbmRzIGluc3RlYWQuXG4gICAqL1xuICBfZ2V0R3B1VGltZXIoKTogV2ViR3B1R3B1VGltZXIge1xuICAgIGlmICh0aGlzLl9fZ3B1VGltZXIgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2dwdVRpbWVyID0gbmV3IFdlYkdwdUdwdVRpbWVyKHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2UpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2dwdVRpbWVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuY29kZXMgdGhlIHBlbmRpbmcgY2xlYXIgKHNlZSBjbGVhckZyYW1lQnVmZmVyKSBhcyBhIHJlbmRlciBwYXNzIG9mIGl0cyBvd24uXG4gICAqIEFueXRoaW5nIHJlY29yZGVkIGluIHRoZSBvcGVuIHJlbmRlciBwYXNzIGhhcHBlbmVkIGJlZm9yZSB0aGUgY2xlYXIsIHNvIGl0IGlzIGVuZGVkIGZpcnN0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2VuY29kZVBlbmRpbmdDbGVhcigpIHtcbiAgICBjb25zdCBwZW5kaW5nQ2xlYXIgPSB0aGlzLl9fcGVuZGluZ0NsZWFyO1xuICAgIGlmICghcGVuZGluZ0NsZWFyLmFjdGl2ZSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fZW5kUmVuZGVyUGFzc0VuY29kZXIoKTtcbiAgICAvLyBUaGUgcGVuZGluZyBjbGVhciBjYXJyaWVzIHRoZSAocG9zc2libHkgbWVyZ2VkKSBjbGVhciBvcHMuIFRoZSByZW5kZXIgcGFzcyBpcyBvbmx5IHVzZWQgZm9yXG4gICAgLy8gaXRzIGF0dGFjaG1lbnRzLCBpdHMgb3duIGNsZWFycyBhcmUgYWxyZWFkeSBwYXJ0IG9mIHRoZSBwZW5kaW5nIGNsZWFyLlxuICAgIHRoaXMuX19iZWdpblJlbmRlclBhc3NFbmNvZGVyKHBlbmRpbmdDbGVhci5lbmdpbmUhLCBwZW5kaW5nQ2xlYXIucmVuZGVyUGFzcyEsIHBlbmRpbmdDbGVhci5kaXNwbGF5SWR4LCB0cnVlLCBmYWxzZSk7XG4gICAgdGhpcy5fX3Jlc2V0UGVuZGluZ0NsZWFyKCk7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyPy5lbmQoKTtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPSB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIF9fcmVzZXRQZW5kaW5nQ2xlYXIoKSB7XG4gICAgY29uc3QgcGVuZGluZ0NsZWFyID0gdGhpcy5fX3BlbmRpbmdDbGVhcjtcbiAgICBwZW5kaW5nQ2xlYXIuYWN0aXZlID0gZmFsc2U7XG4gICAgcGVuZGluZ0NsZWFyLmVuZ2luZSA9IHVuZGVmaW5lZDtcbiAgICBwZW5kaW5nQ2xlYXIucmVuZGVyUGFzcyA9IHVuZGVmaW5lZDtcbiAgICBwZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3MubGVuZ3RoID0gMDtcbiAgICBwZW5kaW5nQ2xlYXIuaXNDb2xvckNsZWFyID0gZmFsc2U7XG4gICAgcGVuZGluZ0NsZWFyLmlzRGVwdGhDbGVhciA9IGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuZHMgdGhlIG9wZW4gcmVuZGVyIHBhc3MgKGlmIGFueSkgYW5kIGVuY29kZXMgYSBwZW5kaW5nIGNsZWFyLCBzbyB0aGF0IGNvbW1hbmRzIGNhbiBiZSByZWNvcmRlZFxuICAgKiBkaXJlY3RseSBvbiB0aGUgY29tbWFuZCBlbmNvZGVyIChjb3BpZXMsIG1pcG1hcCBnZW5lcmF0aW9uLCBleHRlcm5hbCByZW5kZXJpbmcsIHN1Ym1pc3Npb24pLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2ZsdXNoUmVuZGVyUGFzc1dvcmsoKSB7XG4gICAgdGhpcy5fX2VuY29kZVBlbmRpbmdDbGVhcigpO1xuICAgIHRoaXMuX19lbmRSZW5kZXJQYXNzRW5jb2RlcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGVzIGEgcmVuZGVyIGJ1bmRsZSBpbiB0aGUgb3BlbiByZW5kZXIgcGFzcy4gQnVuZGxlcyBhcmUgYmF0Y2hlZCBhbmQgZXhlY3V0ZWQgd2l0aCBhXG4gICAqIHNpbmdsZSBleGVjdXRlQnVuZGxlcygpIGNhbGwgd2hlbiB0aGUgcGFzcyBpcyBlbmRlZCBvciBoYW5kZWQgb3V0IGZvciBkaXJlY3QgZHJhd2luZy5cbiAgICovXG4gIHByaXZhdGUgX19leGVjdXRlUmVuZGVyQnVuZGxlKHJlbmRlckJ1bmRsZTogR1BVUmVuZGVyQnVuZGxlKSB7XG4gICAgdGhpcy5fX3BlbmRpbmdSZW5kZXJCdW5kbGVzLnB1c2gocmVuZGVyQnVuZGxlKTtcbiAgfVxuXG4gIHByaXZhdGUgX19leGVjdXRlUGVuZGluZ1JlbmRlckJ1bmRsZXMoKSB7XG4gICAgY29uc3QgcGVuZGluZ1JlbmRlckJ1bmRsZXMgPSB0aGlzLl9fcGVuZGluZ1JlbmRlckJ1bmRsZXM7XG4gICAgaWYgKHBlbmRpbmdSZW5kZXJCdW5kbGVzLmxlbmd0aCA9PT0gMCB8fCB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIuZXhlY3V0ZUJ1bmRsZXMocGVuZGluZ1JlbmRlckJ1bmRsZXMpO1xuICAgIHBlbmRpbmdSZW5kZXJCdW5kbGVzLmxlbmd0aCA9IDA7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2lzU2FtZVRhcmdldFZpZXdzKGE6IChHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZClbXSwgYjogKEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVtdKSB7XG4gICAgaWYgKGEubGVuZ3RoICE9PSBiLmxlbmd0aCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGEubGVuZ3RoOyBpKyspIHtcbiAgICAgIGlmIChhW2ldICE9PSBiW2ldKSB7XG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogRW5kcyB0aGUgb3BlbiByZW5kZXIgcGFzcyBlbmNvZGVyLCBpZiBhbnkuXG4gICAqXG4gICAqIEEgcGVuZGluZyByZW5kZXIgYnVuZGxlIGVuY29kZXIgaXMgZXhlY3V0ZWQgaW50byB0aGUgcGFzcyBvbmx5IHdoZW4gaXQgd2FzIHJlY29yZGVkIGZvciB0aGVcbiAgICogc2FtZSByZW5kZXIgcGFzcy4gT3RoZXJ3aXNlIGl0IGJlbG9uZ3MgdG8gYSByZW5kZXIgcGFzcyB0aGF0IGlzIHN0aWxsIGJlaW5nIHJlY29yZGVkICh0aGUgb3BlblxuICAgKiBlbmNvZGVyIGlzIGp1c3QgYmVpbmcga2VwdCBmb3IgbWVyZ2luZykgYW5kIG11c3Qgc3RheSBwZW5kaW5nLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2VuZFJlbmRlclBhc3NFbmNvZGVyKCkge1xuICAgIGNvbnN0IHJlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyO1xuICAgIGlmIChyZW5kZXJQYXNzRW5jb2RlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19leGVjdXRlUGVuZGluZ1JlbmRlckJ1bmRsZXMoKTtcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2RlciAhPSBudWxsICYmXG4gICAgICB0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2Rlck93bmVyID09PSB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJPd25lciAmJlxuICAgICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXJEaXNwbGF5SWR4ID09PSB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4XG4gICAgKSB7XG4gICAgICByZW5kZXJQYXNzRW5jb2Rlci5leGVjdXRlQnVuZGxlcyhbdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIuZmluaXNoKCldKTtcbiAgICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUVuY29kZXIoKTtcbiAgICB9XG4gICAgcmVuZGVyUGFzc0VuY29kZXIuZW5kKCk7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2Rlck93bmVyID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHggPSAtMTtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRLaW5kID0gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfTk9ORTtcbiAgfVxuXG4gIHByaXZhdGUgX19jbGVhclJlbmRlckJ1bmRsZUVuY29kZXIoKSB7XG4gICAgLy8gVGhlIGJ1bmRsZSBvZiB0aGUgZW5jb2RlciBpcyBlaXRoZXIgZHJvcHBlZCBvciBleGVjdXRlZCBvbmNlIHdpdGhvdXQgYmVpbmcgY2FjaGVkOiBpbiBib3RoIGNhc2VzIHRoZSBHUFVcbiAgICAvLyBjdWxsaW5nIGFsbG9jYXRpb25zIG9mIGl0cyBkcmF3cyBhcmUgcmVsZWFzZWQgYWZ0ZXIgdGhlIGZyYW1lLlxuICAgIHRoaXMuX19ncHVDdWxsaW5nPy5hYm9ydFJlY29yZGluZygpO1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19yZXNldEJ1bmRsZUVuY29kZXJTdGF0ZSgpO1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyS2V5ID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyT3duZXIgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXJEaXNwbGF5SWR4ID0gLTE7XG4gIH1cblxuICAvKipcbiAgICogQmVnaW5zIGEgbmV3IHJlbmRlciBwYXNzIGVuY29kZXIgZm9yIHRoZSByZW5kZXIgcGFzcy4gVGhlIGNhbGxlciBtdXN0IGhhdmUgZW5kZWQgYW55IG9wZW4gZW5jb2Rlci5cbiAgICovXG4gIHByaXZhdGUgX19iZWdpblJlbmRlclBhc3NFbmNvZGVyKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeDogbnVtYmVyLFxuICAgIG1lcmdlUGVuZGluZ0NsZWFyOiBib29sZWFuLFxuICAgIHVzZU93bkNsZWFycyA9IHRydWVcbiAgKSB7XG4gICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb2x2ZUZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRSZXNvbHZlRnJhbWVidWZmZXIoKTtcblxuICAgIC8vIEEgcGVuZGluZyBjbGVhciBmb3IgdGhlIHNhbWUgYXR0YWNobWVudHMgKHNlZSBjbGVhckZyYW1lQnVmZmVyKSBpcyBmb2xkZWQgaW50byB0aGUgbG9hZCBvcHMuXG4gICAgLy8gVGhlIHJlbmRlciBwYXNzJyBvd24gY2xlYXJzIHdpbiBiZWNhdXNlIHRoZXkgd291bGQgaGF2ZSBiZWVuIGV4ZWN1dGVkIGFmdGVyIHRoZSBwZW5kaW5nIG9uZS5cbiAgICBjb25zdCBwZW5kaW5nQ2xlYXIgPSBtZXJnZVBlbmRpbmdDbGVhciA/IHRoaXMuX19wZW5kaW5nQ2xlYXIgOiB1bmRlZmluZWQ7XG4gICAgbGV0IGNsZWFyVmFsdWU6IEdQVUNvbG9yRGljdCB8IHVuZGVmaW5lZDtcbiAgICBpZiAodXNlT3duQ2xlYXJzICYmIHJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyKSB7XG4gICAgICBjbGVhclZhbHVlID0ge1xuICAgICAgICByOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueCxcbiAgICAgICAgZzogcmVuZGVyUGFzcy5jbGVhckNvbG9yLnksXG4gICAgICAgIGI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci56LFxuICAgICAgICBhOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IudyxcbiAgICAgIH07XG4gICAgfSBlbHNlIGlmIChwZW5kaW5nQ2xlYXI/LmlzQ29sb3JDbGVhcikge1xuICAgICAgY29uc3QgYyA9IHBlbmRpbmdDbGVhci5jbGVhckNvbG9yO1xuICAgICAgY2xlYXJWYWx1ZSA9IHsgcjogYy5yLCBnOiBjLmcsIGI6IGMuYiwgYTogYy5hIH07XG4gICAgfVxuICAgIGxldCBkZXB0aENsZWFyVmFsdWU6IG51bWJlciB8IHVuZGVmaW5lZDtcbiAgICBpZiAodXNlT3duQ2xlYXJzICYmIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyKSB7XG4gICAgICBkZXB0aENsZWFyVmFsdWUgPSByZW5kZXJQYXNzLmNsZWFyRGVwdGg7XG4gICAgfSBlbHNlIGlmIChwZW5kaW5nQ2xlYXI/LmlzRGVwdGhDbGVhcikge1xuICAgICAgZGVwdGhDbGVhclZhbHVlID0gcGVuZGluZ0NsZWFyLmNsZWFyRGVwdGg7XG4gICAgfVxuICAgIGNvbnN0IGNvbG9yTG9hZE9wOiBHUFVMb2FkT3AgPSBjbGVhclZhbHVlICE9IG51bGwgPyAnY2xlYXInIDogJ2xvYWQnO1xuICAgIGNvbnN0IGRlcHRoTG9hZE9wOiBHUFVMb2FkT3AgPSBkZXB0aENsZWFyVmFsdWUgIT0gbnVsbCA/ICdjbGVhcicgOiAnbG9hZCc7XG5cbiAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG5cbiAgICBpZiAocmVzb2x2ZUZyYW1lYnVmZmVyICE9IG51bGwgJiYgZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgbGV0IGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fc3lzdGVtRGVwdGhUZXh0dXJlVmlldyE7XG4gICAgICBpZiAoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50ICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgZGVwdGhUZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlUmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmU7XG4gICAgICAgIGlmIChkZXB0aFRleHR1cmUgIT0gbnVsbCkge1xuICAgICAgICAgIGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChcbiAgICAgICAgICAgIGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZFxuICAgICAgICAgICkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogW10sXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IHtcbiAgICAgICAgICB2aWV3OiBkZXB0aFRleHR1cmVWaWV3LFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogZGVwdGhDbGVhclZhbHVlLFxuICAgICAgICAgIGRlcHRoTG9hZE9wOiBkZXB0aExvYWRPcCxcbiAgICAgICAgICBkZXB0aFN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH0sXG4gICAgICAgIGxhYmVsOiByZW5kZXJQYXNzLnVuaXF1ZU5hbWUsXG4gICAgICB9O1xuICAgICAgY29uc3QgY29sb3JBdHRhY2htZW50czogR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdID0gW107XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHJlc29sdmVGcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IGNvbG9yQXR0YWNobWVudCA9IGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHNbaV0gYXMgUmVuZGVyQnVmZmVyO1xuICAgICAgICBjb25zdCByZXNvbHZlQ29sb3JBdHRhY2htZW50ID0gcmVzb2x2ZUZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHNbaV0gYXMgUmVuZGVyQnVmZmVyO1xuICAgICAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KFxuICAgICAgICAgIGNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIGxldCByZXNvbHZlVGV4dHVyZVZpZXcgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChcbiAgICAgICAgICByZXNvbHZlQ29sb3JBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWRcbiAgICAgICAgKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgY29sb3JBdHRhY2htZW50cy5wdXNoKHtcbiAgICAgICAgICB2aWV3OiB0ZXh0dXJlVmlldyxcbiAgICAgICAgICByZXNvbHZlVGFyZ2V0OiByZXNvbHZlVGV4dHVyZVZpZXcsXG4gICAgICAgICAgY2xlYXJWYWx1ZTogY2xlYXJWYWx1ZSxcbiAgICAgICAgICBsb2FkT3A6IGNvbG9yTG9hZE9wLFxuICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgcmVuZGVyUGFzc0Rlc2NyaXB0b3IuY29sb3JBdHRhY2htZW50cyA9IGNvbG9yQXR0YWNobWVudHMgYXMgR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdO1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX2JlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgfSBlbHNlIGlmIChmcmFtZWJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICBsZXQgZGVwdGhUZXh0dXJlVmlldzogR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50ICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgZGVwdGhUZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlUmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmU7XG4gICAgICAgIGlmIChkZXB0aFRleHR1cmUgIT0gbnVsbCkge1xuICAgICAgICAgIGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChcbiAgICAgICAgICAgIGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICAgKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgbGV0IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IEdQVVJlbmRlclBhc3NEZXB0aFN0ZW5jaWxBdHRhY2htZW50IHwgdW5kZWZpbmVkO1xuICAgICAgaWYgKGRlcHRoVGV4dHVyZVZpZXcgIT0gbnVsbCkge1xuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0ge1xuICAgICAgICAgIHZpZXc6IGRlcHRoVGV4dHVyZVZpZXcsXG4gICAgICAgICAgZGVwdGhDbGVhclZhbHVlOiBkZXB0aENsZWFyVmFsdWUsXG4gICAgICAgICAgZGVwdGhMb2FkT3A6IGRlcHRoTG9hZE9wLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogW10sXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsXG4gICAgICAgIGxhYmVsOiByZW5kZXJQYXNzLnVuaXF1ZU5hbWUsXG4gICAgICB9O1xuICAgICAgY29uc3QgY29sb3JBdHRhY2htZW50czogR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdID0gW107XG4gICAgICBmb3IgKGxldCBjb2xvckF0dGFjaG1lbnQgb2YgZnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50cykge1xuICAgICAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KFxuICAgICAgICAgIGNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgdmlldzogdGV4dHVyZVZpZXcsXG4gICAgICAgICAgY2xlYXJWYWx1ZTogY2xlYXJWYWx1ZSxcbiAgICAgICAgICBsb2FkT3A6IGNvbG9yTG9hZE9wLFxuICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgcmVuZGVyUGFzc0Rlc2NyaXB0b3IuY29sb3JBdHRhY2htZW50cyA9IGNvbG9yQXR0YWNobWVudHMgYXMgR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdO1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX2JlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgfSBlbHNlIGlmICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSB7XG4gICAgICBjb25zdCBjb2xvckF0dGFjaG1lbnRzOiBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W10gPSBbXTtcbiAgICAgIGNvbnN0IHZpZXcgPSBlbmdpbmUuZW5naW5lU3RhdGUueHJQb3NlV2ViR1BVIS52aWV3c1tkaXNwbGF5SWR4XTtcbiAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgIGVuZ2luZS5lbmdpbmVTdGF0ZS54clByb2plY3Rpb25MYXllcldlYkdQVSEsXG4gICAgICAgIHZpZXdcbiAgICAgICk7XG4gICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICB2aWV3OiBzdWJJbWFnZS5jb2xvclRleHR1cmUuY3JlYXRlVmlldyhzdWJJbWFnZS5nZXRWaWV3RGVzY3JpcHRvcigpKSxcbiAgICAgICAgY2xlYXJWYWx1ZTogY2xlYXJWYWx1ZSxcbiAgICAgICAgbG9hZE9wOiBjb2xvckxvYWRPcCxcbiAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgIH0pO1xuICAgICAgY29uc3QgZGVwdGhTdGVuY2lsQXR0YWNobWVudDogR1BVUmVuZGVyUGFzc0RlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSB7XG4gICAgICAgIHZpZXc6IHN1YkltYWdlLmRlcHRoU3RlbmNpbFRleHR1cmUuY3JlYXRlVmlldyhzdWJJbWFnZS5nZXRWaWV3RGVzY3JpcHRvcigpKSxcbiAgICAgICAgZGVwdGhDbGVhclZhbHVlOiBkZXB0aENsZWFyVmFsdWUsXG4gICAgICAgIGRlcHRoTG9hZE9wOiBkZXB0aExvYWRPcCxcbiAgICAgICAgZGVwdGhTdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgfTtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogY29sb3JBdHRhY2htZW50cyBhcyBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W10sXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsXG4gICAgICB9O1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX2JlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIHZpZXc6IHRoaXMuX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCksXG4gICAgICAgICAgICBjbGVhclZhbHVlOiBjbGVhclZhbHVlLFxuICAgICAgICAgICAgbG9hZE9wOiBjb2xvckxvYWRPcCxcbiAgICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgICAgfSxcbiAgICAgICAgXSxcbiAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudDoge1xuICAgICAgICAgIHZpZXc6IHRoaXMuX19zeXN0ZW1EZXB0aFRleHR1cmVWaWV3ISxcbiAgICAgICAgICBkZXB0aENsZWFyVmFsdWU6IGRlcHRoQ2xlYXJWYWx1ZSxcbiAgICAgICAgICBkZXB0aExvYWRPcDogZGVwdGhMb2FkT3AsXG4gICAgICAgICAgZGVwdGhTdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICB9LFxuICAgICAgICBsYWJlbDogcmVuZGVyUGFzcy51bmlxdWVOYW1lLFxuICAgICAgfTtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciA9IHRoaXMuX19iZWdpblJlbmRlclBhc3MocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEcm9wcyBldmVyeSBjYWNoZWQgcmVuZGVyIGJ1bmRsZS4gVGhlIEdQVSBjdWxsaW5nIGFsbG9jYXRpb25zIG9mIHRoZSBkcm9wcGVkIGJ1bmRsZXMgYXJlIHJlbGVhc2VkIGFmdGVyIHRoZVxuICAgKiBmcmFtZSAoYSBkcm9wcGVkIGJ1bmRsZSBtYXkgYWxyZWFkeSBoYXZlIGJlZW4gZXhlY3V0ZWQgaW4gaXQpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKSB7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZXMuY2xlYXIoKTtcbiAgICB0aGlzLl9fZ3B1Q3VsbGluZz8ucmV0aXJlQWxsQnVuZGxlcygpO1xuICB9XG5cbiAgLyoqXG4gICAqIENhY2hlcyBhIHJlY29yZGVkIHJlbmRlciBidW5kbGUsIG9yIGRyb3BzIHRoZSBjYWNoZSB3aGVuIGNhY2hpbmcgaXMgZGlzYWJsZWQuXG4gICAqL1xuICBwcml2YXRlIF9fY2FjaGVSZW5kZXJCdW5kbGUoZW5naW5lOiBFbmdpbmUsIHJlbmRlckJ1bmRsZUtleTogc3RyaW5nLCByZW5kZXJCdW5kbGU6IEdQVVJlbmRlckJ1bmRsZSkge1xuICAgIGlmIChlbmdpbmUuY29uZmlnLmNhY2hlV2ViR3B1UmVuZGVyQnVuZGxlcykge1xuICAgICAgdGhpcy5fX2dwdUN1bGxpbmc/LmZpbmlzaFJlY29yZGluZyhyZW5kZXJCdW5kbGVLZXkpO1xuICAgICAgdGhpcy5fX3JlbmRlckJ1bmRsZXMuc2V0KHJlbmRlckJ1bmRsZUtleSwgcmVuZGVyQnVuZGxlKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX2dwdUN1bGxpbmc/LmZpbmlzaFJlY29yZGluZyh1bmRlZmluZWQpO1xuICAgICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fdG9DbGVhclJlbmRlckJ1bmRsZXMoZW5naW5lOiBFbmdpbmUpIHtcbiAgICAvLyBUaGUgZHJhd3MgYXJlIHJlY29yZGVkIGRpZmZlcmVudGx5IHdpdGggYW5kIHdpdGhvdXQgR1BVIGN1bGxpbmcgKHNlZSBkcmF3KCkpLCBhbmQgdGhlIENQVSBjdWxsaW5nIHJlc3VsdFxuICAgIC8vIHRoYXQgc2VsZWN0cyB0aGUgcmVjb3JkZWQgcHJpbWl0aXZlcyBkZXBlbmRzIG9uIGJvdGggZmxhZ3MgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5faXNHcHVDdWxsaW5nQWN0aXZlKS5cbiAgICBpZiAoXG4gICAgICB0aGlzLl9faXNHcHVDdWxsaW5nUmVzZXRQZW5kaW5nIHx8XG4gICAgICBlbmdpbmUuY29uZmlnLmlzR3B1Q3VsbGluZ0VuYWJsZWQgIT09IHRoaXMuX19sYXN0SXNHcHVDdWxsaW5nRW5hYmxlZCB8fFxuICAgICAgZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQgIT09IHRoaXMuX19sYXN0SXNDb21wdXRlU2tpbm5pbmdFbmFibGVkIHx8XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2lzRnJ1c3R1bUN1bGxpbmdFbmFibGVkICE9PSB0aGlzLl9fbGFzdElzRnJ1c3R1bUN1bGxpbmdFbmFibGVkXG4gICAgKSB7XG4gICAgICB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLndlYmdwdVJlbmRlckJ1bmRsZU1vZGUgPSBmYWxzZTtcbiAgICAgIHRoaXMuX19pc0dwdUN1bGxpbmdSZXNldFBlbmRpbmcgPSBmYWxzZTtcbiAgICAgIHRoaXMuX19sYXN0SXNHcHVDdWxsaW5nRW5hYmxlZCA9IGVuZ2luZS5jb25maWcuaXNHcHVDdWxsaW5nRW5hYmxlZDtcbiAgICAgIHRoaXMuX19sYXN0SXNDb21wdXRlU2tpbm5pbmdFbmFibGVkID0gZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQ7XG4gICAgICB0aGlzLl9fbGFzdElzRnJ1c3R1bUN1bGxpbmdFbmFibGVkID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9pc0ZydXN0dW1DdWxsaW5nRW5hYmxlZDtcbiAgICB9XG4gICAgLy8gUmVjb3JkZWQgYnVuZGxlcyBiaW5kIGdyb3VwIDAsIHdoaWNoIG11c3QgYmUgcmVidWlsdCB3aGVuIG9uZSBvZiBpdHMgYnVmZmVycyB3YXMgcmVwbGFjZWQuXG4gICAgY29uc3Qgc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnMgPSB0aGlzLl9fc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnM7XG4gICAgaWYgKFxuICAgICAgdGhpcy5fX2JpbmRHcm91cFN0b3JhZ2VCdWZmZXIgIT0gbnVsbCAmJlxuICAgICAgKHN0b3JhZ2VCaW5kR3JvdXBCdWZmZXJzWzBdICE9PSB0aGlzLl9fc3RvcmFnZUJ1ZmZlciB8fFxuICAgICAgICBzdG9yYWdlQmluZEdyb3VwQnVmZmVyc1sxXSAhPT0gdGhpcy5fX3N0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyIHx8XG4gICAgICAgIHN0b3JhZ2VCaW5kR3JvdXBCdWZmZXJzWzJdICE9PSB0aGlzLl9fdW5pZm9ybU1vcnBoT2Zmc2V0c0J1ZmZlciB8fFxuICAgICAgICBzdG9yYWdlQmluZEdyb3VwQnVmZmVyc1szXSAhPT0gdGhpcy5fX3VuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIgfHxcbiAgICAgICAgc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnNbNF0gIT09IHRoaXMuX19nZXREZWZvcm1lZFZlcnRpY2VzQnVmZmVyKCkpXG4gICAgKSB7XG4gICAgICB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLndlYmdwdVJlbmRlckJ1bmRsZU1vZGUgPSBmYWxzZTtcbiAgICB9XG4gICAgaWYgKFxuICAgICAgZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5iaW5kaW5nU3RhdGVWZXJzaW9uICE9PSB0aGlzLl9fbGFzdEJpbmRpbmdTdGF0ZVZlcnNpb24gfHxcbiAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KGVuZ2luZSkgIT09IHRoaXMuX19sYXN0Q3VycmVudENhbWVyYUNvbXBvbmVudFNpZCB8fFxuICAgICAgRW50aXR5UmVwb3NpdG9yeS51cGRhdGVDb3VudCAhPT0gdGhpcy5fX2xhc3RFbnRpdHlSZXBvc2l0b3J5VXBkYXRlQ291bnQgfHxcbiAgICAgIFByaW1pdGl2ZS52YXJpYW50VXBkYXRlQ291bnQgIT09IHRoaXMuX19sYXN0UHJpbWl0aXZlc01hdGVyaWFsVmFyaWFudFVwZGF0ZUNvdW50IHx8XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQudXBkYXRlQ291bnQgIT09IHRoaXMuX19sYXN0TWVzaFJlbmRlcmVyQ29tcG9uZW50c1VwZGF0ZUNvdW50XG4gICAgKSB7XG4gICAgICB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLndlYmdwdVJlbmRlckJ1bmRsZU1vZGUgPSBmYWxzZTtcbiAgICAgIHRoaXMuX19sYXN0Q3VycmVudENhbWVyYUNvbXBvbmVudFNpZCA9IENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KGVuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdEJpbmRpbmdTdGF0ZVZlcnNpb24gPSBlbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LmJpbmRpbmdTdGF0ZVZlcnNpb247XG4gICAgICB0aGlzLl9fbGFzdEVudGl0eVJlcG9zaXRvcnlVcGRhdGVDb3VudCA9IEVudGl0eVJlcG9zaXRvcnkudXBkYXRlQ291bnQ7XG4gICAgICB0aGlzLl9fbGFzdFByaW1pdGl2ZXNNYXRlcmlhbFZhcmlhbnRVcGRhdGVDb3VudCA9IFByaW1pdGl2ZS52YXJpYW50VXBkYXRlQ291bnQ7XG4gICAgICB0aGlzLl9fbGFzdE1lc2hSZW5kZXJlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC51cGRhdGVDb3VudDtcbiAgICB9XG4gIH1cblxuICByZW5kZXJXaXRoUmVuZGVyQnVuZGxlKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiBudW1iZXIpIHtcbiAgICB0aGlzLl9fdG9DbGVhclJlbmRlckJ1bmRsZXMoZW5naW5lKTtcbiAgICBpZiAocmVuZGVyUGFzcy5faXNDaGFuZ2VkU29ydFJlbmRlclJlc3VsdCB8fCAhZW5naW5lLmNvbmZpZy5jYWNoZVdlYkdwdVJlbmRlckJ1bmRsZXMpIHtcbiAgICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gICAgfVxuXG4gICAgY29uc3QgcmVuZGVyQnVuZGxlS2V5ID0gYCR7cmVuZGVyUGFzcy5yZW5kZXJQYXNzVUlEfS0ke2Rpc3BsYXlJZHh9YDtcbiAgICBsZXQgcmVuZGVyQnVuZGxlID0gdGhpcy5fX3JlbmRlckJ1bmRsZXMuZ2V0KHJlbmRlckJ1bmRsZUtleSk7XG4gICAgaWYgKHJlbmRlckJ1bmRsZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLmNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG5cbiAgICAgIGlmICh0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgIT0gbnVsbCkge1xuICAgICAgICB0aGlzLl9fZXhlY3V0ZVJlbmRlckJ1bmRsZShyZW5kZXJCdW5kbGUpO1xuICAgICAgICAvLyBUaGUgcGFzcyBpcyBpbnRlbnRpb25hbGx5IGxlZnQgb3BlbiBzbyB0aGF0IGZvbGxvd2luZyByZW5kZXIgcGFzc2VzIHRhcmdldGluZyB0aGUgc2FtZVxuICAgICAgICAvLyBhdHRhY2htZW50cyBjYW4gYmUgbWVyZ2VkIGludG8gaXQuIEl0IGlzIGVuZGVkIG9uIGRlbWFuZCBvciBpbiBmbHVzaCgpLlxuICAgICAgICByZXR1cm4gdHJ1ZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICByZW5kZXJXaXRoUmVuZGVyQnVuZGxlQW5kS2VlcFJlbmRlclBhc3MoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBkaXNwbGF5SWR4OiBudW1iZXJcbiAgKTogR1BVUmVuZGVyUGFzc0VuY29kZXIgfCB1bmRlZmluZWQge1xuICAgIHRoaXMuX190b0NsZWFyUmVuZGVyQnVuZGxlcyhlbmdpbmUpO1xuICAgIGlmIChyZW5kZXJQYXNzLl9pc0NoYW5nZWRTb3J0UmVuZGVyUmVzdWx0IHx8ICFlbmdpbmUuY29uZmlnLmNhY2hlV2ViR3B1UmVuZGVyQnVuZGxlcykge1xuICAgICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKTtcbiAgICB9XG5cbiAgICBjb25zdCByZW5kZXJCdW5kbGVLZXkgPSBgJHtyZW5kZXJQYXNzLnJlbmRlclBhc3NVSUR9LSR7ZGlzcGxheUlkeH1gO1xuICAgIGNvbnN0IHJlbmRlckJ1bmRsZSA9IHRoaXMuX19yZW5kZXJCdW5kbGVzLmdldChyZW5kZXJCdW5kbGVLZXkpO1xuICAgIGlmIChyZW5kZXJCdW5kbGUgIT0gbnVsbCkge1xuICAgICAgdGhpcy5jcmVhdGVSZW5kZXJQYXNzRW5jb2RlcihlbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuXG4gICAgICBpZiAodGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyICE9IG51bGwpIHtcbiAgICAgICAgdGhpcy5fX2V4ZWN1dGVSZW5kZXJCdW5kbGUocmVuZGVyQnVuZGxlKTtcbiAgICAgICAgLy8gVGhlIGVuY29kZXIgaXMgaGFuZGVkIG91dCBmb3IgZGlyZWN0IGRyYXdpbmcsIHNvIHRoZSBiYXRjaGVkIGJ1bmRsZXMgbXVzdCBiZSBleGVjdXRlZCBub3cuXG4gICAgICAgIHRoaXMuX19leGVjdXRlUGVuZGluZ1JlbmRlckJ1bmRsZXMoKTtcbiAgICAgICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlRW5jb2RlcigpO1xuICAgICAgICByZXR1cm4gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICBmaW5pc2hSZW5kZXJCdW5kbGVFbmNvZGVyKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiBudW1iZXIpIHtcbiAgICB0aGlzLmNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG5cbiAgICBpZiAodGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyICE9IG51bGwgJiYgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIgIT0gbnVsbCkge1xuICAgICAgY29uc3QgcmVuZGVyQnVuZGxlID0gdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIuZmluaXNoKCk7XG4gICAgICB0aGlzLl9fY2FjaGVSZW5kZXJCdW5kbGUoZW5naW5lLCBgJHtyZW5kZXJQYXNzLnJlbmRlclBhc3NVSUR9LSR7ZGlzcGxheUlkeH1gLCByZW5kZXJCdW5kbGUpO1xuICAgICAgdGhpcy5fX2V4ZWN1dGVSZW5kZXJCdW5kbGUocmVuZGVyQnVuZGxlKTtcbiAgICAgIC8vIExlZnQgb3BlbiBmb3IgbWVyZ2luZy4gU2VlIHJlbmRlcldpdGhSZW5kZXJCdW5kbGUoKS5cbiAgICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUVuY29kZXIoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc29sZS5sb2coJ3JlbmRlclBhc3NFbmNvZGVyIGlzIG51bGwnKTtcbiAgICB9XG4gIH1cblxuICBmaW5pc2hSZW5kZXJCdW5kbGVFbmNvZGVyQW5kS2VlcFJlbmRlclBhc3MoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBkaXNwbGF5SWR4OiBudW1iZXJcbiAgKTogR1BVUmVuZGVyUGFzc0VuY29kZXIgfCB1bmRlZmluZWQge1xuICAgIHRoaXMuY3JlYXRlUmVuZGVyUGFzc0VuY29kZXIoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcblxuICAgIGlmICh0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgIT0gbnVsbCAmJiB0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2RlciAhPSBudWxsKSB7XG4gICAgICBjb25zdCByZW5kZXJCdW5kbGUgPSB0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2Rlci5maW5pc2goKTtcbiAgICAgIHRoaXMuX19jYWNoZVJlbmRlckJ1bmRsZShlbmdpbmUsIGAke3JlbmRlclBhc3MucmVuZGVyUGFzc1VJRH0tJHtkaXNwbGF5SWR4fWAsIHJlbmRlckJ1bmRsZSk7XG4gICAgICB0aGlzLl9fZXhlY3V0ZVJlbmRlckJ1bmRsZShyZW5kZXJCdW5kbGUpO1xuICAgICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlRW5jb2RlcigpO1xuICAgIH1cbiAgICAvLyBUaGUgZW5jb2RlciBpcyBoYW5kZWQgb3V0IGZvciBkaXJlY3QgZHJhd2luZywgc28gdGhlIGJhdGNoZWQgYnVuZGxlcyBtdXN0IGJlIGV4ZWN1dGVkIG5vdy5cbiAgICB0aGlzLl9fZXhlY3V0ZVBlbmRpbmdSZW5kZXJCdW5kbGVzKCk7XG5cbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyO1xuICB9XG5cbiAgZ2V0T3JDcmVhdGVSZW5kZXJQYXNzRW5jb2RlckZvckV4dGVybmFsUmVuZGVyaW5nKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeDogbnVtYmVyXG4gICk6IEdQVVJlbmRlclBhc3NFbmNvZGVyIHwgdW5kZWZpbmVkIHtcbiAgICB0aGlzLmNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gICAgdGhpcy5fX2V4ZWN1dGVQZW5kaW5nUmVuZGVyQnVuZGxlcygpO1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXI7XG4gIH1cblxuICBlbmRSZW5kZXJQYXNzRW5jb2RlckZvckV4dGVybmFsUmVuZGVyaW5nKCkge1xuICAgIGlmICh0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fZXhlY3V0ZVBlbmRpbmdSZW5kZXJCdW5kbGVzKCk7XG4gICAgaWYgKHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2Rlci5leGVjdXRlQnVuZGxlcyhbdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIuZmluaXNoKCldKTtcbiAgICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUVuY29kZXIoKTtcbiAgICB9XG4gICAgdGhpcy5fX2VuZFJlbmRlclBhc3NFbmNvZGVyKCk7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0RGVwdGhPbmx5RnJhZ21lbnRNb2R1bGUoKTogR1BVU2hhZGVyTW9kdWxlIHtcbiAgICBpZiAodGhpcy5fX2RlcHRoT25seUZyYWdtZW50TW9kdWxlID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19kZXB0aE9ubHlGcmFnbWVudE1vZHVsZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2UuY3JlYXRlU2hhZGVyTW9kdWxlKHtcbiAgICAgICAgbGFiZWw6ICdEZXB0aFByZXBhc3MnLFxuICAgICAgICBjb2RlOiAnQGZyYWdtZW50XFxuZm4gbWFpbigpIHt9XFxuJyxcbiAgICAgIH0pO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2RlcHRoT25seUZyYWdtZW50TW9kdWxlO1xuICB9XG5cbiAgZ2V0T3JDcmVhdGVSZW5kZXJQaXBlbGluZShcbiAgICByZW5kZXJQaXBlbGluZUlkOiBzdHJpbmcsXG4gICAgcGlwZWxpbmVMYXlvdXRLZXk6IHN0cmluZyxcbiAgICBwaXBlbGluZUxheW91dDogR1BVUGlwZWxpbmVMYXlvdXQsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgeldyaXRlOiBib29sZWFuLFxuICAgIG9wdGlvbnM6IHsgZGVwdGhPbmx5PzogYm9vbGVhbjsgYWxsb3dFcXVhbERlcHRoPzogYm9vbGVhbiB9ID0ge31cbiAgKTogW0dQVVJlbmRlclBpcGVsaW5lLCBib29sZWFuXSB7XG4gICAgY29uc3QgZGVwdGhPbmx5ID0gb3B0aW9ucy5kZXB0aE9ubHkgPz8gZmFsc2U7XG4gICAgY29uc3QgYWxsb3dFcXVhbERlcHRoID0gb3B0aW9ucy5hbGxvd0VxdWFsRGVwdGggPz8gZmFsc2U7XG4gICAgLy8gVGhlIHBpcGVsaW5lIGxheW91dCBpcyBwYXJ0IG9mIHRoZSBrZXk6IHBpcGVsaW5lcyBhcmUgaW5kZXBlbmRlbnQgb2YgYmluZCBncm91cCBvYmplY3RzIGFuZCBvbmx5XG4gICAgLy8gZGVwZW5kIG9uIHRoZWlyIGxheW91dHMsIHdoaWNoIGFyZSBzaGFyZWQgYnkgZXZlcnkgYmluZCBncm91cCB3aXRoIHRoZSBzYW1lIGxheW91dC5cbiAgICBjb25zdCBwaXBlbGluZUtleSA9IGAke3JlbmRlclBpcGVsaW5lSWR9fCR7cGlwZWxpbmVMYXlvdXRLZXl9fCR7ZGVwdGhPbmx5ID8gJ2RlcHRoT25seScgOiAnY29sb3InfXwke1xuICAgICAgYWxsb3dFcXVhbERlcHRoID8gJ2VxdWFsJyA6ICdsZXNzJ1xuICAgIH1gO1xuICAgIGNvbnN0IGNhY2hlZFBpcGVsaW5lID0gdGhpcy5fX3dlYkdwdVJlbmRlclBpcGVsaW5lTWFwLmdldChwaXBlbGluZUtleSk7XG4gICAgaWYgKGNhY2hlZFBpcGVsaW5lICE9IG51bGwgJiYgdGhpcy5fX21hdGVyaWFsU3RhdGVWZXJzaW9uTWFwLmdldChwaXBlbGluZUtleSkgPT09IG1hdGVyaWFsLnBpcGVsaW5lU3RhdGVWZXJzaW9uKSB7XG4gICAgICByZXR1cm4gW2NhY2hlZFBpcGVsaW5lLCBmYWxzZV07XG4gICAgfVxuXG4gICAgLy8gY29uc3Qgd2lkdGggPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuY2FudmFzLndpZHRoO1xuICAgIC8vIGNvbnN0IGhlaWdodCA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5jYW52YXMuaGVpZ2h0O1xuICAgIC8vIGNvbnN0IGJhY2tCdWZmZXJUZXh0dXJlU2l6ZSA9IEdsb2JhbERhdGFSZXBvc2l0b3J5LmdldEluc3RhbmNlKCkuZ2V0VmFsdWUoXG4gICAgLy8gICBTaGFkZXJTZW1hbnRpY3MuQmFja0J1ZmZlclRleHR1cmVTaXplLFxuICAgIC8vICAgMFxuICAgIC8vICkgYXMgVmVjdG9yMjtcbiAgICAvLyBiYWNrQnVmZmVyVGV4dHVyZVNpemUuX3ZbMF0gPSB3aWR0aDtcbiAgICAvLyBiYWNrQnVmZmVyVGV4dHVyZVNpemUuX3ZbMV0gPSBoZWlnaHQ7XG5cbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IHByZXNlbnRhdGlvbkZvcm1hdCA9IG5hdmlnYXRvci5ncHUuZ2V0UHJlZmVycmVkQ2FudmFzRm9ybWF0KCk7XG5cbiAgICBjb25zdCBtb2R1bGVzID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQobWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpKSBhcyB7XG4gICAgICB2c01vZHVsZTogR1BVU2hhZGVyTW9kdWxlO1xuICAgICAgZnNNb2R1bGU6IEdQVVNoYWRlck1vZHVsZTtcbiAgICB9O1xuXG4gICAgaWYgKG1vZHVsZXMgIT0gbnVsbCkge1xuICAgICAgbmV3IEVycm9yKCdTaGFkZXIgTW9kdWxlcyBpcyBub3QgZm91bmQnKTtcbiAgICB9XG5cbiAgICBjb25zdCBncHVWZXJ0ZXhCdWZmZXJMYXlvdXRzOiBHUFVWZXJ0ZXhCdWZmZXJMYXlvdXRbXSA9IFtdO1xuICAgIGlmICghcmVuZGVyUGFzcy5pc0J1ZmZlckxlc3NSZW5kZXJpbmdNb2RlKCkpIHtcbiAgICAgIGdwdVZlcnRleEJ1ZmZlckxheW91dHMucHVzaCh7XG4gICAgICAgIHN0ZXBNb2RlOiAnaW5zdGFuY2UnLFxuICAgICAgICBhdHRyaWJ1dGVzOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgc2hhZGVyTG9jYXRpb246IFZlcnRleEF0dHJpYnV0ZS5JbnN0YW5jZS5nZXRBdHRyaWJ1dGVTbG90KCksXG4gICAgICAgICAgICBvZmZzZXQ6IDAsXG4gICAgICAgICAgICBmb3JtYXQ6ICd1aW50MzJ4NCcsXG4gICAgICAgICAgfSxcbiAgICAgICAgXSxcbiAgICAgICAgYXJyYXlTdHJpZGU6IDQgKiA0LFxuICAgICAgfSk7XG4gICAgfVxuICAgIHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnMuZm9yRWFjaCgoYWNjZXNzb3I6IEFjY2Vzc29yLCBpOiBudW1iZXIpID0+IHtcbiAgICAgIGNvbnN0IHNsb3RJZHggPSBWZXJ0ZXhBdHRyaWJ1dGUudG9BdHRyaWJ1dGVTbG90RnJvbUpvaW5lZFN0cmluZyhwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzW2ldKTtcbiAgICAgIGNvbnN0IGF0dHJpYnV0ZSA9IHtcbiAgICAgICAgc2hhZGVyTG9jYXRpb246IHNsb3RJZHgsXG4gICAgICAgIG9mZnNldDogMCxcbiAgICAgICAgZm9ybWF0OiBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX19nZXRWZXJ0ZXhGb3JtYXQoYWNjZXNzb3IpLFxuICAgICAgfTtcbiAgICAgIGdwdVZlcnRleEJ1ZmZlckxheW91dHMucHVzaCh7XG4gICAgICAgIHN0ZXBNb2RlOiAndmVydGV4JyxcbiAgICAgICAgYXJyYXlTdHJpZGU6IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbaV0uYWN0dWFsQnl0ZVN0cmlkZSxcbiAgICAgICAgYXR0cmlidXRlczogW2F0dHJpYnV0ZV0sXG4gICAgICB9KTtcbiAgICB9KTtcblxuICAgIGxldCBibGVuZDogR1BVQmxlbmRTdGF0ZSB8IHVuZGVmaW5lZDtcbiAgICBpZiAobWF0ZXJpYWwuaXNCbGVuZCgpKSB7XG4gICAgICBpZiAobWF0ZXJpYWwuYWxwaGFNb2RlID09PSBBbHBoYU1vZGUuQmxlbmQpIHtcbiAgICAgICAgYmxlbmQgPSB7XG4gICAgICAgICAgY29sb3I6IHtcbiAgICAgICAgICAgIHNyY0ZhY3RvcjogbWF0ZXJpYWwuYmxlbmRGdW5jU3JjRmFjdG9yLndlYmdwdSBhcyBHUFVCbGVuZEZhY3RvcixcbiAgICAgICAgICAgIGRzdEZhY3RvcjogbWF0ZXJpYWwuYmxlbmRGdW5jRHN0RmFjdG9yLndlYmdwdSBhcyBHUFVCbGVuZEZhY3RvcixcbiAgICAgICAgICAgIG9wZXJhdGlvbjogbWF0ZXJpYWwuYmxlbmRFcXVhdGlvbk1vZGUud2ViZ3B1IGFzIEdQVUJsZW5kT3BlcmF0aW9uLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgYWxwaGE6IHtcbiAgICAgICAgICAgIHNyY0ZhY3RvcjogbWF0ZXJpYWwuYmxlbmRGdW5jQWxwaGFTcmNGYWN0b3Iud2ViZ3B1IGFzIEdQVUJsZW5kRmFjdG9yLFxuICAgICAgICAgICAgZHN0RmFjdG9yOiBtYXRlcmlhbC5ibGVuZEZ1bmNBbHBoYURzdEZhY3Rvci53ZWJncHUgYXMgR1BVQmxlbmRGYWN0b3IsXG4gICAgICAgICAgICBvcGVyYXRpb246IG1hdGVyaWFsLmJsZW5kRXF1YXRpb25Nb2RlQWxwaGEud2ViZ3B1IGFzIEdQVUJsZW5kT3BlcmF0aW9uLFxuICAgICAgICAgIH0sXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgbW9kZSA9IHJlbmRlclBhc3MuaXNCdWZmZXJMZXNzUmVuZGVyaW5nTW9kZSgpXG4gICAgICA/IHJlbmRlclBhc3MuX3ByaW1pdGl2ZU1vZGVGb3JCdWZmZXJMZXNzUmVuZGVyaW5nXG4gICAgICA6IHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlO1xuICAgIGNvbnN0IHRvcG9sb2d5ID0gbW9kZS5nZXRXZWJHUFVUeXBlU3RyKCk7XG4gICAgbGV0IHN0cmlwSW5kZXhGb3JtYXQ7XG4gICAgaWYgKHByaW1pdGl2ZS5oYXNJbmRpY2VzKCkgJiYgKHRvcG9sb2d5ID09PSAndHJpYW5nbGUtc3RyaXAnIHx8IHRvcG9sb2d5ID09PSAnbGluZS1zdHJpcCcpKSB7XG4gICAgICBzdHJpcEluZGV4Rm9ybWF0ID0gcHJpbWl0aXZlLmdldEluZGV4Qml0U2l6ZSgpO1xuICAgIH1cbiAgICBjb25zdCBmcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0RnJhbWVidWZmZXIoKTtcbiAgICBsZXQgdGFyZ2V0czogR1BVQ29sb3JUYXJnZXRTdGF0ZVtdID0gW1xuICAgICAge1xuICAgICAgICAvLyBAbG9jYXRpb24oMCkgaW4gZnJhZ21lbnQgc2hhZGVyXG4gICAgICAgIGZvcm1hdDogcHJlc2VudGF0aW9uRm9ybWF0LFxuICAgICAgICBibGVuZCxcbiAgICAgIH0sXG4gICAgXTtcbiAgICBsZXQgZGVwdGhTdGVuY2lsRm9ybWF0OiBHUFVUZXh0dXJlRm9ybWF0IHwgdW5kZWZpbmVkID0gREVGQVVMVF9ERVBUSF9GT1JNQVQ7XG4gICAgaWYgKGZyYW1lYnVmZmVyICE9IG51bGwpIHtcbiAgICAgIHRhcmdldHMgPSBbXTtcbiAgICAgIGZvciAobGV0IGNvbG9yQXR0YWNobWVudCBvZiBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzKSB7XG4gICAgICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChjb2xvckF0dGFjaG1lbnQuX3RleHR1cmVSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZTtcbiAgICAgICAgdGFyZ2V0cy5wdXNoKHtcbiAgICAgICAgICBmb3JtYXQ6IHRleHR1cmUuZm9ybWF0LFxuICAgICAgICAgIGJsZW5kLFxuICAgICAgICAgIHdyaXRlTWFzazogdGhpcy5zZXRDb2xvcldyaXRlTWFzayhtYXRlcmlhbCksXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgaWYgKGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudCAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGRlcHRoVGV4dHVyZSA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlO1xuICAgICAgICBkZXB0aFN0ZW5jaWxGb3JtYXQgPSBkZXB0aFRleHR1cmUuZm9ybWF0O1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZGVwdGhTdGVuY2lsRm9ybWF0ID0gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IHBpcGVsaW5lID0gZ3B1RGV2aWNlLmNyZWF0ZVJlbmRlclBpcGVsaW5lKHtcbiAgICAgIGxheW91dDogcGlwZWxpbmVMYXlvdXQsXG4gICAgICB2ZXJ0ZXg6IHtcbiAgICAgICAgbW9kdWxlOiBtb2R1bGVzLnZzTW9kdWxlLFxuICAgICAgICBlbnRyeVBvaW50OiAnbWFpbicsXG4gICAgICAgIGJ1ZmZlcnM6IGdwdVZlcnRleEJ1ZmZlckxheW91dHMsXG4gICAgICB9LFxuICAgICAgZnJhZ21lbnQ6IHtcbiAgICAgICAgbW9kdWxlOiBkZXB0aE9ubHkgPyB0aGlzLl9fZ2V0RGVwdGhPbmx5RnJhZ21lbnRNb2R1bGUoKSA6IG1vZHVsZXMuZnNNb2R1bGUsXG4gICAgICAgIGVudHJ5UG9pbnQ6ICdtYWluJyxcbiAgICAgICAgdGFyZ2V0czogZGVwdGhPbmx5ID8gdGFyZ2V0cy5tYXAodGFyZ2V0ID0+ICh7IGZvcm1hdDogdGFyZ2V0LmZvcm1hdCwgd3JpdGVNYXNrOiAwIH0pKSA6IHRhcmdldHMsXG4gICAgICB9LFxuICAgICAgcHJpbWl0aXZlOiB7XG4gICAgICAgIHRvcG9sb2d5OiB0b3BvbG9neSBhcyBHUFVQcmltaXRpdmVUb3BvbG9neSxcbiAgICAgICAgc3RyaXBJbmRleEZvcm1hdDogc3RyaXBJbmRleEZvcm1hdCxcbiAgICAgICAgZnJvbnRGYWNlOiBtYXRlcmlhbC5jdWxsRnJvbnRGYWNlQ0NXID8gJ2NjdycgOiAnY3cnLFxuICAgICAgICBjdWxsTW9kZTogbWF0ZXJpYWwuY3VsbEZhY2UgPyAobWF0ZXJpYWwuY3VsbEZhY2VCYWNrID8gJ2JhY2snIDogJ2Zyb250JykgOiAnbm9uZScsXG4gICAgICB9LFxuICAgICAgZGVwdGhTdGVuY2lsOlxuICAgICAgICBkZXB0aFN0ZW5jaWxGb3JtYXQgPT0gbnVsbFxuICAgICAgICAgID8gdW5kZWZpbmVkXG4gICAgICAgICAgOiB7XG4gICAgICAgICAgICAgIGRlcHRoV3JpdGVFbmFibGVkOiBkZXB0aE9ubHkgPyB0cnVlIDogeldyaXRlLFxuICAgICAgICAgICAgICBkZXB0aENvbXBhcmU6IGRlcHRoT25seSB8fCBhbGxvd0VxdWFsRGVwdGggPyAnbGVzcy1lcXVhbCcgOiByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ID8gJ2xlc3MnIDogJ2Fsd2F5cycsXG4gICAgICAgICAgICAgIGZvcm1hdDogZGVwdGhTdGVuY2lsRm9ybWF0LFxuICAgICAgICAgICAgfSxcbiAgICAgIG11bHRpc2FtcGxlOiB7XG4gICAgICAgIGNvdW50OlxuICAgICAgICAgIHJlbmRlclBhc3MuZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyKCkgIT0gbnVsbFxuICAgICAgICAgICAgPyAocmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpIS5jb2xvckF0dGFjaG1lbnRzWzBdIGFzIFJlbmRlckJ1ZmZlcikuc2FtcGxlQ291bnRcbiAgICAgICAgICAgIDogMSxcbiAgICAgIH0sXG4gICAgfSk7XG5cbiAgICB0aGlzLl9fd2ViR3B1UmVuZGVyUGlwZWxpbmVNYXAuc2V0KHBpcGVsaW5lS2V5LCBwaXBlbGluZSk7XG4gICAgdGhpcy5fX21hdGVyaWFsU3RhdGVWZXJzaW9uTWFwLnNldChwaXBlbGluZUtleSwgbWF0ZXJpYWwucGlwZWxpbmVTdGF0ZVZlcnNpb24pO1xuXG4gICAgcmV0dXJuIFtwaXBlbGluZSwgdHJ1ZV07XG4gIH1cblxuICAvKipcbiAgICogU3VibWl0cyBhbGwgcmVjb3JkZWQgY29tbWFuZHMgdG8gdGhlIEdQVSBxdWV1ZSBhbmQgcmVzZXRzIHRoZSBjb21tYW5kIGVuY29kZXIuXG4gICAqIFRoaXMgbWV0aG9kIG11c3QgYmUgY2FsbGVkIHRvIGV4ZWN1dGUgYW55IHJlY29yZGVkIHJlbmRlcmluZyBjb21tYW5kcy5cbiAgICovXG4gIGZsdXNoKCkge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgcGVuZGluZ0NsZWFyID0gdGhpcy5fX3BlbmRpbmdDbGVhcjtcbiAgICBpZiAoXG4gICAgICBwZW5kaW5nQ2xlYXIuYWN0aXZlICYmXG4gICAgICAhcGVuZGluZ0NsZWFyLmlzQ29sb3JDbGVhciAmJlxuICAgICAgcGVuZGluZ0NsZWFyLnRhcmdldEtpbmQgPT09IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX0NBTlZBUyAmJlxuICAgICAgcGVuZGluZ0NsZWFyLnRhcmdldFZpZXdzW3BlbmRpbmdDbGVhci50YXJnZXRWaWV3cy5sZW5ndGggLSAxXSA9PT0gdGhpcy5fX3N5c3RlbURlcHRoVGV4dHVyZVZpZXdcbiAgICApIHtcbiAgICAgIC8vIEEgZGVwdGgtb25seSBjbGVhciBvZiB0aGUgc3lzdGVtIGRlcHRoIHRleHR1cmUgd2l0aCBub3RoaW5nIGRyYXduIGFmdGVyIGl0IGluIHRoaXMgZnJhbWUuXG4gICAgICAvLyBUaGUgdGV4dHVyZSBpcyBvbmx5IGEgcmVuZGVyIGF0dGFjaG1lbnQsIHNvIGl0cyBjb250ZW50cyBjYW4gb25seSBiZSBvYnNlcnZlZCBieSBsYXRlclxuICAgICAgLy8gcmVuZGVyIHBhc3NlczogdGhlIGNsZWFyIGlzIGRlZmVycmVkIHRvIHRoZSBuZXh0IHJlbmRlciBwYXNzIHRoYXQgYXR0YWNoZXMgaXRcbiAgICAgIC8vIChzZWUgX19iZWdpblJlbmRlclBhc3MpIGluc3RlYWQgb2YgZW5jb2RpbmcgYSByZW5kZXIgcGFzcyBqdXN0IGZvciBjbGVhcmluZy5cbiAgICAgIHRoaXMuX19kZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXJWYWx1ZSA9IHBlbmRpbmdDbGVhci5jbGVhckRlcHRoO1xuICAgICAgdGhpcy5fX3Jlc2V0UGVuZGluZ0NsZWFyKCk7XG4gICAgfVxuICAgIHRoaXMuX19mbHVzaFJlbmRlclBhc3NXb3JrKCk7XG4gICAgY29uc3QgZ3B1VGltZXIgPSB0aGlzLl9fZ3B1VGltZXI7XG4gICAgY29uc3QgZ3B1Q3VsbGluZyA9IHRoaXMuX19ncHVDdWxsaW5nO1xuICAgIC8vIFRoZSBjdWxsaW5nIGlzIHJlY29yZGVkIGFmdGVyIHRoZSByZW5kZXIgY29tbWFuZHMgKHRoZWlyIGRyYXdzIHJlZ2lzdGVyIHdoYXQgdG8gY3VsbCB3aGlsZSB0aGUgYnVuZGxlcyBhcmVcbiAgICAvLyByZWNvcmRlZCksIGJ1dCBpdCBpcyBzdWJtaXR0ZWQgYmVmb3JlIHRoZW0uXG4gICAgY29uc3QgY3VsbGluZ0NvbW1hbmRzID0gZ3B1Q3VsbGluZz8uZW5jb2RlKHRoaXMuX19zdG9yYWdlQnVmZmVyLCBncHVUaW1lciwge1xuICAgICAgYmxlbmRTaGFwZURhdGE6IHRoaXMuX19zdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcixcbiAgICAgIG1vcnBoT2Zmc2V0czogdGhpcy5fX3VuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIsXG4gICAgICBtb3JwaFdlaWdodHM6IHRoaXMuX191bmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyLFxuICAgIH0pO1xuICAgIGdwdVRpbWVyPy5lbmNvZGVSZXNvbHZlKHRoaXMuX19jb21tYW5kRW5jb2RlciEpO1xuICAgIGNvbnN0IGNvbW1hbmRzID0gdGhpcy5fX2NvbW1hbmRFbmNvZGVyIS5maW5pc2goKTtcbiAgICB0aGlzLl9fZ3B1UXVldWUhLnN1Ym1pdChjdWxsaW5nQ29tbWFuZHMgIT0gbnVsbCA/IFtjdWxsaW5nQ29tbWFuZHMsIGNvbW1hbmRzXSA6IFtjb21tYW5kc10pO1xuICAgIGdwdVRpbWVyPy5hZnRlclN1Ym1pdCgpO1xuICAgIHRoaXMuX19jb21tYW5kRW5jb2RlciA9IGdwdURldmljZS5jcmVhdGVDb21tYW5kRW5jb2RlcigpO1xuICAgIGlmIChncHVDdWxsaW5nPy5hZnRlclN1Ym1pdCgpKSB7XG4gICAgICAvLyBUaGUgY3VsbGluZyBidWZmZXJzIGJvdW5kIGluIHRoZSBidW5kbGVzIHdlcmUgcmVwbGFjZWQ6IHJlLXJlY29yZCBldmVyeSBidW5kbGUgb24gdGhlIG5leHQgZnJhbWUuXG4gICAgICB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICAgICAgdGhpcy5fX2lzR3B1Q3VsbGluZ1Jlc2V0UGVuZGluZyA9IHRydWU7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3ICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3ID0gdW5kZWZpbmVkO1xuICAgIH1cbiAgfVxuXG4gIHNldENvbG9yV3JpdGVNYXNrKG1hdGVyaWFsOiBNYXRlcmlhbCk6IEdQVUNvbG9yV3JpdGVGbGFncyB7XG4gICAgbGV0IGZsYWdzID0gMDtcbiAgICBpZiAobWF0ZXJpYWwuY29sb3JXcml0ZU1hc2tbMF0pIHtcbiAgICAgIGZsYWdzIHw9IDB4MDE7XG4gICAgfVxuICAgIGlmIChtYXRlcmlhbC5jb2xvcldyaXRlTWFza1sxXSkge1xuICAgICAgZmxhZ3MgfD0gMHgwMjtcbiAgICB9XG4gICAgaWYgKG1hdGVyaWFsLmNvbG9yV3JpdGVNYXNrWzJdKSB7XG4gICAgICBmbGFncyB8PSAweDA0O1xuICAgIH1cbiAgICBpZiAobWF0ZXJpYWwuY29sb3JXcml0ZU1hc2tbM10pIHtcbiAgICAgIGZsYWdzIHw9IDB4MDg7XG4gICAgfVxuICAgIHJldHVybiBmbGFncztcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgQ3ViZSBUZXh0dXJlIGZyb20gaW1hZ2UgZmlsZXMuXG4gICAqIEBwYXJhbSBiYXNlVXJpIHRoZSBiYXNlIHVyaSB0byBsb2FkIGltYWdlcztcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnQgdGhlIG51bWJlciBvZiBtaXAgbGV2ZWxzIChpbmNsdWRlIHJvb3QgbGV2ZWwpLiBpZiBubyBtaXBtYXAsIHRoZSB2YWx1ZSBzaG91bGQgYmUgMTtcbiAgICogQHJldHVybnMgdGhlIFdlYkdMUmVzb3VyY2VIYW5kbGUgZm9yIHRoZSBnZW5lcmF0ZWQgQ3ViZSBUZXh0dXJlXG4gICAqL1xuICBhc3luYyBjcmVhdGVDdWJlVGV4dHVyZUZyb21GaWxlcyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBiYXNlVXJpOiBzdHJpbmcsXG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQsXG4gICAgaXNOYW1lUG9zTmVnOiBib29sZWFuLFxuICAgIGhkcmlGb3JtYXQ6IEhkcmlGb3JtYXRFbnVtXG4gICkge1xuICAgIGlmIChoZHJpRm9ybWF0ID09PSBIZHJpRm9ybWF0LlJHQjlfRTVfUE5HKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2NyZWF0ZUN1YmVUZXh0dXJlUmdiOUU1RnJvbUZpbGVzKGVuZ2luZSwgYmFzZVVyaSwgbWlwTGV2ZWxDb3VudCwgaXNOYW1lUG9zTmVnKTtcbiAgICB9XG4gICAgY29uc3QgaW1hZ2VBcmdzOiBBcnJheTx7XG4gICAgICBwb3NYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgfT4gPSBbXTtcbiAgICBsZXQgd2lkdGggPSAwO1xuICAgIGxldCBoZWlnaHQgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWlwTGV2ZWxDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBsb2FkT25lTGV2ZWwgPSAoKSA9PiB7XG4gICAgICAgIHJldHVybiBuZXcgUHJvbWlzZTxIVE1MSW1hZ2VFbGVtZW50W10gfCBIVE1MQ2FudmFzRWxlbWVudFtdPigocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gICAgICAgICAgbGV0IGxvYWRlZENvdW50ID0gMDtcbiAgICAgICAgICBjb25zdCBpbWFnZXM6IEhUTUxJbWFnZUVsZW1lbnRbXSA9IFtdO1xuICAgICAgICAgIGxldCBleHRlbnNpb24gPSAnLmpwZyc7XG4gICAgICAgICAgaWYgKGhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuSERSX0xJTkVBUikge1xuICAgICAgICAgICAgZXh0ZW5zaW9uID0gJy5oZHInO1xuICAgICAgICAgIH0gZWxzZSBpZiAoaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5SR0JFX1BORykge1xuICAgICAgICAgICAgZXh0ZW5zaW9uID0gJy5SR0JFLlBORyc7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgbGV0IHBvc1ggPSAnX3JpZ2h0Xyc7XG4gICAgICAgICAgbGV0IG5lZ1ggPSAnX2xlZnRfJztcbiAgICAgICAgICBsZXQgcG9zWSA9ICdfdG9wXyc7XG4gICAgICAgICAgbGV0IG5lZ1kgPSAnX2JvdHRvbV8nO1xuICAgICAgICAgIGxldCBwb3NaID0gJ19mcm9udF8nO1xuICAgICAgICAgIGxldCBuZWdaID0gJ19iYWNrXyc7XG4gICAgICAgICAgaWYgKGlzTmFtZVBvc05lZykge1xuICAgICAgICAgICAgcG9zWCA9ICdfcG9zeF8nO1xuICAgICAgICAgICAgbmVnWCA9ICdfbmVneF8nO1xuICAgICAgICAgICAgcG9zWSA9ICdfcG9zeV8nO1xuICAgICAgICAgICAgbmVnWSA9ICdfbmVneV8nO1xuICAgICAgICAgICAgcG9zWiA9ICdfcG9zel8nO1xuICAgICAgICAgICAgbmVnWiA9ICdfbmVnel8nO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGNvbnN0IGZhY2VzID0gW1xuICAgICAgICAgICAgW2Jhc2VVcmkgKyBwb3NYICsgaSArIGV4dGVuc2lvbiwgJ3Bvc1gnXSxcbiAgICAgICAgICAgIFtiYXNlVXJpICsgbmVnWCArIGkgKyBleHRlbnNpb24sICduZWdYJ10sXG4gICAgICAgICAgICBbYmFzZVVyaSArIHBvc1kgKyBpICsgZXh0ZW5zaW9uLCAncG9zWSddLFxuICAgICAgICAgICAgW2Jhc2VVcmkgKyBuZWdZICsgaSArIGV4dGVuc2lvbiwgJ25lZ1knXSxcbiAgICAgICAgICAgIFtiYXNlVXJpICsgcG9zWiArIGkgKyBleHRlbnNpb24sICdwb3NaJ10sXG4gICAgICAgICAgICBbYmFzZVVyaSArIG5lZ1ogKyBpICsgZXh0ZW5zaW9uLCAnbmVnWiddLFxuICAgICAgICAgIF07XG4gICAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBmYWNlcy5sZW5ndGg7IGorKykge1xuICAgICAgICAgICAgY29uc3QgZmFjZSA9IGZhY2VzW2pdWzFdO1xuICAgICAgICAgICAgbGV0IGltYWdlOiBhbnk7XG4gICAgICAgICAgICBpZiAoaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5IRFJfTElORUFSIHx8IGhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuUkdCOV9FNV9QTkcpIHtcbiAgICAgICAgICAgICAgaW1hZ2UgPSBuZXcgSERSSW1hZ2UoKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgIGltYWdlID0gbmV3IEltYWdlKCk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBpbWFnZS5oZHJpRm9ybWF0ID0gaGRyaUZvcm1hdDtcblxuICAgICAgICAgICAgKGltYWdlIGFzIGFueSkuc2lkZSA9IGZhY2U7XG4gICAgICAgICAgICAoaW1hZ2UgYXMgYW55KS51cmkgPSBmYWNlc1tqXVswXTtcbiAgICAgICAgICAgIGltYWdlLmNyb3NzT3JpZ2luID0gJ0Fub255bW91cyc7XG4gICAgICAgICAgICBpbWFnZS5vbmxvYWQgPSAoKSA9PiB7XG4gICAgICAgICAgICAgIGxvYWRlZENvdW50Kys7XG4gICAgICAgICAgICAgIGltYWdlcy5wdXNoKGltYWdlKTtcbiAgICAgICAgICAgICAgaWYgKGxvYWRlZENvdW50ID09PSA2KSB7XG4gICAgICAgICAgICAgICAgcmVzb2x2ZShpbWFnZXMpO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9O1xuICAgICAgICAgICAgaW1hZ2Uub25lcnJvciA9ICgpID0+IHtcbiAgICAgICAgICAgICAgcmVqZWN0KChpbWFnZSBhcyBhbnkpLnVyaSk7XG4gICAgICAgICAgICB9O1xuICAgICAgICAgICAgaW1hZ2Uuc3JjID0gZmFjZXNbal1bMF07XG4gICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgIH07XG5cbiAgICAgIGxldCBpbWFnZXM6IEhUTUxJbWFnZUVsZW1lbnRbXSB8IEhUTUxDYW52YXNFbGVtZW50W107XG4gICAgICB0cnkge1xuICAgICAgICBpbWFnZXMgPSBhd2FpdCBsb2FkT25lTGV2ZWwoKTtcbiAgICAgIH0gY2F0Y2ggKF9lKSB7XG4gICAgICAgIC8vIFRyeSBhZ2FpbiBvbmNlXG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgaW1hZ2VzID0gYXdhaXQgbG9hZE9uZUxldmVsKCk7XG4gICAgICAgIH0gY2F0Y2ggKHVyaSkge1xuICAgICAgICAgIC8vIEdpdmUgdXBcbiAgICAgICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihgZmFpbGVkIHRvIGxvYWQgJHt1cml9YCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGNvbnN0IGltYWdlQml0bWFwczogSW1hZ2VCaXRtYXBbXSB8IEhUTUxDYW52YXNFbGVtZW50W10gPSBbXTtcbiAgICAgIGZvciAoY29uc3QgaW1hZ2Ugb2YgaW1hZ2VzISkge1xuICAgICAgICBpZiAoKGltYWdlIGFzIGFueSkuaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5IRFJfTElORUFSKSB7XG4gICAgICAgICAgaW1hZ2VCaXRtYXBzLnB1c2goaW1hZ2UgYXMgYW55KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBhd2FpdCAoaW1hZ2UgYXMgYW55KS5kZWNvZGUoKTtcbiAgICAgICAgICBjb25zdCBpbWFnZUJpdG1hcCA9IGF3YWl0IGNyZWF0ZUltYWdlQml0bWFwKGltYWdlKTtcbiAgICAgICAgICBpbWFnZUJpdG1hcHMucHVzaChpbWFnZUJpdG1hcCBhcyBhbnkpO1xuICAgICAgICAgIChpbWFnZUJpdG1hcCBhcyBhbnkpLnNpZGUgPSAoaW1hZ2UgYXMgYW55KS5zaWRlO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBjb25zdCBpbWFnZU9iajoge1xuICAgICAgICBwb3NYPzogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIG5lZ1g/OiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgcG9zWT86IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgICBuZWdZPzogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIHBvc1o/OiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgbmVnWj86IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgfSA9IHt9O1xuICAgICAgZm9yIChjb25zdCBpbWFnZUJpdG1hcCBvZiBpbWFnZUJpdG1hcHMpIHtcbiAgICAgICAgc3dpdGNoICgoaW1hZ2VCaXRtYXAgYXMgYW55KS5zaWRlKSB7XG4gICAgICAgICAgY2FzZSAncG9zWCc6XG4gICAgICAgICAgICBpbWFnZU9iai5wb3NYID0gaW1hZ2VCaXRtYXA7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlICdwb3NZJzpcbiAgICAgICAgICAgIGltYWdlT2JqLnBvc1kgPSBpbWFnZUJpdG1hcDtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgIGNhc2UgJ3Bvc1onOlxuICAgICAgICAgICAgaW1hZ2VPYmoucG9zWiA9IGltYWdlQml0bWFwO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgICAgY2FzZSAnbmVnWCc6XG4gICAgICAgICAgICBpbWFnZU9iai5uZWdYID0gaW1hZ2VCaXRtYXA7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlICduZWdZJzpcbiAgICAgICAgICAgIGltYWdlT2JqLm5lZ1kgPSBpbWFnZUJpdG1hcDtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgIGNhc2UgJ25lZ1onOlxuICAgICAgICAgICAgaW1hZ2VPYmoubmVnWiA9IGltYWdlQml0bWFwO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKGkgPT09IDApIHtcbiAgICAgICAgICB3aWR0aCA9IGltYWdlQml0bWFwLndpZHRoO1xuICAgICAgICAgIGhlaWdodCA9IGltYWdlQml0bWFwLmhlaWdodDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaW1hZ2VBcmdzLnB1c2goXG4gICAgICAgIGltYWdlT2JqIGFzIHtcbiAgICAgICAgICBwb3NYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBuZWdYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBwb3NZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBuZWdZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBwb3NaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBuZWdaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgfVxuICAgICAgKTtcbiAgICB9XG4gICAgY29uc3QgW3Jlc291cmNlSGFuZGxlLCBzYW1wbGVyXSA9IHRoaXMuY3JlYXRlQ3ViZVRleHR1cmUoZW5naW5lLCBtaXBMZXZlbENvdW50LCBpbWFnZUFyZ3MsIHdpZHRoLCBoZWlnaHQpO1xuICAgIHJldHVybiBbcmVzb3VyY2VIYW5kbGUsIHNhbXBsZXIsIHdpZHRoLCBoZWlnaHRdIGFzIFtudW1iZXIsIFNhbXBsZXIsIG51bWJlciwgbnVtYmVyXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2FkcyBSR0I5X0U1IFBORyBjdWJlbWFwIGZhY2VzIGFuZCB1cGxvYWRzIHRoZW0gYXMgYSBuYXRpdmUgcmdiOWU1dWZsb2F0IGN1YmUgdGV4dHVyZS5cbiAgICogcmdiOWU1dWZsb2F0IGlzIDQgYnl0ZXMgcGVyIHRleGVsIGFuZCBmaWx0ZXJhYmxlOyB0aGUgaGFyZHdhcmUgY29udmVydHMgdGhlIHNoYXJlZC1leHBvbmVudFxuICAgKiB2YWx1ZXMgYmVmb3JlIGZpbHRlcmluZywgc28gc21vb3RoIHByZWZpbHRlcmVkIHJlZmxlY3Rpb25zIGRvIG5vdCBiYW5kLlxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBfX2NyZWF0ZUN1YmVUZXh0dXJlUmdiOUU1RnJvbUZpbGVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGJhc2VVcmk6IHN0cmluZyxcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudCxcbiAgICBpc05hbWVQb3NOZWc6IGJvb2xlYW5cbiAgKTogUHJvbWlzZTxbbnVtYmVyLCBTYW1wbGVyLCBudW1iZXIsIG51bWJlcl0+IHtcbiAgICBjb25zdCBmYWNlTmFtZXMgPSBpc05hbWVQb3NOZWdcbiAgICAgID8gWydwb3N4JywgJ25lZ3gnLCAncG9zeScsICduZWd5JywgJ3Bvc3onLCAnbmVneiddXG4gICAgICA6IFsncmlnaHQnLCAnbGVmdCcsICd0b3AnLCAnYm90dG9tJywgJ2Zyb250JywgJ2JhY2snXTtcbiAgICBjb25zdCBsZXZlbHM6IFVpbnQzMkFycmF5W11bXSA9IFtdO1xuICAgIGxldCB3aWR0aCA9IDA7XG4gICAgbGV0IGhlaWdodCA9IDA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtaXBMZXZlbENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IGZhY2VzOiBVaW50MzJBcnJheVtdID0gW107XG4gICAgICBmb3IgKGNvbnN0IGZhY2Ugb2YgZmFjZU5hbWVzKSB7XG4gICAgICAgIGNvbnN0IHVybCA9IGAke2Jhc2VVcml9XyR7ZmFjZX1fJHtpfS5SR0I5X0U1LlBOR2A7XG4gICAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgZmV0Y2godXJsKTtcbiAgICAgICAgaWYgKCFyZXNwb25zZS5vaykge1xuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgRmFpbGVkIHRvIGxvYWQgJHt1cmx9OiAke3Jlc3BvbnNlLnN0YXR1c31gKTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBwbmcgPSBhd2FpdCBkZWNvZGVQbmdUb1JnYmE4KG5ldyBVaW50OEFycmF5KGF3YWl0IHJlc3BvbnNlLmFycmF5QnVmZmVyKCkpKTtcbiAgICAgICAgaWYgKGkgPT09IDApIHtcbiAgICAgICAgICB3aWR0aCA9IHBuZy53aWR0aDtcbiAgICAgICAgICBoZWlnaHQgPSBwbmcuaGVpZ2h0O1xuICAgICAgICB9XG4gICAgICAgIGZhY2VzLnB1c2goY29udmVydEhkcnBuZ1JnYjlFNVRvTmF0aXZlKHBuZy5kYXRhLCBwbmcud2lkdGggKiBwbmcuaGVpZ2h0KSk7XG4gICAgICB9XG4gICAgICBsZXZlbHMucHVzaChmYWNlcyk7XG4gICAgfVxuXG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCBjdWJlbWFwVGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHtcbiAgICAgIGRpbWVuc2lvbjogJzJkJyxcbiAgICAgIHNpemU6IFt3aWR0aCwgaGVpZ2h0LCA2XSxcbiAgICAgIGZvcm1hdDogJ3JnYjllNXVmbG9hdCcsXG4gICAgICBtaXBMZXZlbENvdW50LFxuICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5URVhUVVJFX0JJTkRJTkcgfCBHUFVUZXh0dXJlVXNhZ2UuQ09QWV9EU1QsXG4gICAgfSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtaXBMZXZlbENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IG1pcFdpZHRoID0gTWF0aC5tYXgoMSwgd2lkdGggPj4gaSk7XG4gICAgICBjb25zdCBtaXBIZWlnaHQgPSBNYXRoLm1heCgxLCBoZWlnaHQgPj4gaSk7XG4gICAgICBmb3IgKGxldCBmYWNlID0gMDsgZmFjZSA8IDY7IGZhY2UrKykge1xuICAgICAgICBncHVEZXZpY2UucXVldWUud3JpdGVUZXh0dXJlKFxuICAgICAgICAgIHsgdGV4dHVyZTogY3ViZW1hcFRleHR1cmUsIG1pcExldmVsOiBpLCBvcmlnaW46IFswLCAwLCBmYWNlXSB9LFxuICAgICAgICAgIGxldmVsc1tpXVtmYWNlXSxcbiAgICAgICAgICB7IGJ5dGVzUGVyUm93OiBtaXBXaWR0aCAqIDQsIHJvd3NQZXJJbWFnZTogbWlwSGVpZ2h0IH0sXG4gICAgICAgICAgeyB3aWR0aDogbWlwV2lkdGgsIGhlaWdodDogbWlwSGVpZ2h0LCBkZXB0aE9yQXJyYXlMYXllcnM6IDEgfVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IGhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGN1YmVtYXBUZXh0dXJlKTtcbiAgICBjb25zdCBzYW1wbGVyID0gbmV3IFNhbXBsZXIoZW5naW5lLCB7XG4gICAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICBtaW5GaWx0ZXI6IG1pcExldmVsQ291bnQgPT09IDEgPyBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhciA6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyLFxuICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIGFuaXNvdHJvcHk6IGZhbHNlLFxuICAgIH0pO1xuICAgIHNhbXBsZXIuY3JlYXRlKCk7XG4gICAgcmV0dXJuIFtoYW5kbGUsIHNhbXBsZXIsIHdpZHRoLCBoZWlnaHRdIGFzIFtudW1iZXIsIFNhbXBsZXIsIG51bWJlciwgbnVtYmVyXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgYSBDdWJlVGV4dHVyZVxuICAgKlxuICAgKiBAcGFyYW0gbWlwTGV2ZWxDb3VudFxuICAgKiBAcGFyYW0gaW1hZ2VzXG4gICAqIEBwYXJhbSB3aWR0aFxuICAgKiBAcGFyYW0gaGVpZ2h0XG4gICAqIEByZXR1cm5zIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgY3JlYXRlQ3ViZVRleHR1cmUoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQsXG4gICAgaW1hZ2VzOiBBcnJheTx7XG4gICAgICBwb3NYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgfT4sXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplXG4gICk6IFtudW1iZXIsIFNhbXBsZXJdIHtcbiAgICBjb25zdCBtaXBtYXBzOiAoSW1hZ2VCaXRtYXAgfCBIVE1MQ2FudmFzRWxlbWVudClbXVtdID0gW107XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtaXBMZXZlbENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IGltYWdlQml0bWFwczogKEltYWdlQml0bWFwIHwgSFRNTENhbnZhc0VsZW1lbnQpW10gPSBbXTtcbiAgICAgIGlmIChpbWFnZXNbaV0ucG9zWCBpbnN0YW5jZW9mIEltYWdlQml0bWFwIHx8IGltYWdlc1swXS5wb3NYIGluc3RhbmNlb2YgSFRNTENhbnZhc0VsZW1lbnQpIHtcbiAgICAgICAgaW1hZ2VCaXRtYXBzLnB1c2goaW1hZ2VzW2ldLnBvc1ggYXMgYW55KTtcbiAgICAgICAgaW1hZ2VCaXRtYXBzLnB1c2goaW1hZ2VzW2ldLm5lZ1ggYXMgYW55KTtcbiAgICAgICAgaW1hZ2VCaXRtYXBzLnB1c2goaW1hZ2VzW2ldLnBvc1kgYXMgYW55KTtcbiAgICAgICAgaW1hZ2VCaXRtYXBzLnB1c2goaW1hZ2VzW2ldLm5lZ1kgYXMgYW55KTtcbiAgICAgICAgaW1hZ2VCaXRtYXBzLnB1c2goaW1hZ2VzW2ldLnBvc1ogYXMgYW55KTtcbiAgICAgICAgaW1hZ2VCaXRtYXBzLnB1c2goaW1hZ2VzW2ldLm5lZ1ogYXMgYW55KTtcbiAgICAgIH1cbiAgICAgIG1pcG1hcHMucHVzaChpbWFnZUJpdG1hcHMpO1xuICAgIH1cbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IGlzSGRyTGluZWFyID0gKG1pcG1hcHNbMF1bMF0gYXMgYW55KT8uaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5IRFJfTElORUFSO1xuICAgIC8vIEEgMzItYml0IGZsb2F0IHRleHR1cmUgaXMgb25seSBmaWx0ZXJhYmxlIHdpdGggdGhlIG9wdGlvbmFsIGZsb2F0MzItZmlsdGVyYWJsZSBmZWF0dXJlLiBUaGVcbiAgICAvLyB0ZXh0dXJlIGJpbmQgZ3JvdXAgbGF5b3V0cyB1c2UgdGhlIGRlZmF1bHQgc2FtcGxlVHlwZSAnZmxvYXQnLCBzbyBvbiBkZXZpY2VzIHdpdGhvdXQgdGhlXG4gICAgLy8gZmVhdHVyZSAoaU9TIFNhZmFyaSkgYmluZGluZyBhbiByZ2JhMzJmbG9hdCB0ZXh0dXJlIGlzIGEgdmFsaWRhdGlvbiBlcnJvciBhbmQgZXZlcnkgZHJhd1xuICAgIC8vIHVzaW5nIGl0IGlzIGRyb3BwZWQuIEhhbGYgZmxvYXQgZmlsdGVyaW5nIGlzIGNvcmUgV2ViR1BVLCBzbyB1c2UgaXQgYXMgdGhlIGZhbGxiYWNrLlxuICAgIGNvbnN0IGN1YmVtYXBGb3JtYXQ6IEdQVVRleHR1cmVGb3JtYXQgPSBpc0hkckxpbmVhclxuICAgICAgPyBncHVEZXZpY2UuZmVhdHVyZXMuaGFzKCdmbG9hdDMyLWZpbHRlcmFibGUnKVxuICAgICAgICA/ICdyZ2JhMzJmbG9hdCdcbiAgICAgICAgOiAncmdiYTE2ZmxvYXQnXG4gICAgICA6ICdyZ2JhOHVub3JtJztcbiAgICBjb25zdCBjdWJlbWFwVGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHtcbiAgICAgIGRpbWVuc2lvbjogJzJkJyxcbiAgICAgIHNpemU6IFt3aWR0aCwgaGVpZ2h0LCA2XSxcbiAgICAgIGZvcm1hdDogY3ViZW1hcEZvcm1hdCxcbiAgICAgIG1pcExldmVsQ291bnQ6IG1pcExldmVsQ291bnQsXG4gICAgICB1c2FnZTogR1BVVGV4dHVyZVVzYWdlLlRFWFRVUkVfQklORElORyB8IEdQVVRleHR1cmVVc2FnZS5DT1BZX0RTVCB8IEdQVVRleHR1cmVVc2FnZS5SRU5ERVJfQVRUQUNITUVOVCxcbiAgICB9KTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWlwTGV2ZWxDb3VudDsgaSsrKSB7XG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IG1pcG1hcHNbaV0ubGVuZ3RoOyBqKyspIHtcbiAgICAgICAgY29uc3QgaW1hZ2VCaXRtYXAgPSBtaXBtYXBzW2ldW2pdO1xuICAgICAgICBpZiAoKGltYWdlQml0bWFwIGFzIGFueSkuaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5IRFJfTElORUFSKSB7XG4gICAgICAgICAgLy8gSERSIGltYWdlIGlzIDMgY2hhbm5lbHMsIHNvIHdlIG5lZWQgdG8gY29udmVydCBpdCB0byA0IGNoYW5uZWxzXG4gICAgICAgICAgY29uc3QgbmV3RmxvYXQzMjNBcnJheSA9IG5ldyBGbG9hdDMyQXJyYXkoaW1hZ2VCaXRtYXAud2lkdGggKiBpbWFnZUJpdG1hcC5oZWlnaHQgKiA0KTtcbiAgICAgICAgICBjb25zdCBkYXRhRmxvYXQgPSAoaW1hZ2VCaXRtYXAgYXMgYW55KS5kYXRhRmxvYXQ7XG4gICAgICAgICAgY29uc3Qgc2l6ZSA9IGltYWdlQml0bWFwLndpZHRoICogaW1hZ2VCaXRtYXAuaGVpZ2h0O1xuICAgICAgICAgIGZvciAobGV0IGsgPSAwOyBrIDwgc2l6ZTsgaysrKSB7XG4gICAgICAgICAgICBuZXdGbG9hdDMyM0FycmF5W2sgKiA0XSA9IGRhdGFGbG9hdFtrICogM107XG4gICAgICAgICAgICBuZXdGbG9hdDMyM0FycmF5W2sgKiA0ICsgMV0gPSBkYXRhRmxvYXRbayAqIDMgKyAxXTtcbiAgICAgICAgICAgIG5ld0Zsb2F0MzIzQXJyYXlbayAqIDQgKyAyXSA9IGRhdGFGbG9hdFtrICogMyArIDJdO1xuICAgICAgICAgICAgbmV3RmxvYXQzMjNBcnJheVtrICogNCArIDNdID0gMS4wO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGNvbnN0IGlzRmxvYXQxNiA9IGN1YmVtYXBGb3JtYXQgPT09ICdyZ2JhMTZmbG9hdCc7XG4gICAgICAgICAgY29uc3QgcGFja2VkID0gcGFja1JnYmFSb3dzRm9yVXBsb2FkKG5ld0Zsb2F0MzIzQXJyYXksIGltYWdlQml0bWFwLndpZHRoLCBpbWFnZUJpdG1hcC5oZWlnaHQsIGlzRmxvYXQxNik7XG5cbiAgICAgICAgICBjb25zdCBidWZmZXIgPSBncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgICAgICAgIHNpemU6IHBhY2tlZC5kYXRhLmJ5dGVMZW5ndGgsXG4gICAgICAgICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuQ09QWV9TUkMsXG4gICAgICAgICAgICBtYXBwZWRBdENyZWF0aW9uOiB0cnVlLFxuICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgaWYgKGlzRmxvYXQxNikge1xuICAgICAgICAgICAgbmV3IFVpbnQxNkFycmF5KGJ1ZmZlci5nZXRNYXBwZWRSYW5nZSgpKS5zZXQocGFja2VkLmRhdGEgYXMgVWludDE2QXJyYXkpO1xuICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlci5nZXRNYXBwZWRSYW5nZSgpKS5zZXQocGFja2VkLmRhdGEgYXMgRmxvYXQzMkFycmF5KTtcbiAgICAgICAgICB9XG4gICAgICAgICAgYnVmZmVyLnVubWFwKCk7XG5cbiAgICAgICAgICBjb25zdCBjb21tYW5kRW5jb2RlciA9IGdwdURldmljZS5jcmVhdGVDb21tYW5kRW5jb2RlcigpO1xuXG4gICAgICAgICAgY29tbWFuZEVuY29kZXIuY29weUJ1ZmZlclRvVGV4dHVyZShcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgYnVmZmVyOiBidWZmZXIsXG4gICAgICAgICAgICAgIGJ5dGVzUGVyUm93OiBwYWNrZWQuYnl0ZXNQZXJSb3csXG4gICAgICAgICAgICAgIHJvd3NQZXJJbWFnZTogaW1hZ2VCaXRtYXAuaGVpZ2h0LFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHsgdGV4dHVyZTogY3ViZW1hcFRleHR1cmUsIG9yaWdpbjogWzAsIDAsIGpdLCBtaXBMZXZlbDogaSB9LFxuICAgICAgICAgICAgW2ltYWdlQml0bWFwLndpZHRoLCBpbWFnZUJpdG1hcC5oZWlnaHQsIDFdXG4gICAgICAgICAgKTtcblxuICAgICAgICAgIGNvbnN0IGNvbW1hbmRCdWZmZXIgPSBjb21tYW5kRW5jb2Rlci5maW5pc2goKTtcbiAgICAgICAgICBncHVEZXZpY2UucXVldWUuc3VibWl0KFtjb21tYW5kQnVmZmVyXSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgZ3B1RGV2aWNlLnF1ZXVlLmNvcHlFeHRlcm5hbEltYWdlVG9UZXh0dXJlKFxuICAgICAgICAgICAgeyBzb3VyY2U6IGltYWdlQml0bWFwIH0sXG4gICAgICAgICAgICB7IHRleHR1cmU6IGN1YmVtYXBUZXh0dXJlLCBvcmlnaW46IFswLCAwLCBqXSwgbWlwTGV2ZWw6IGkgfSxcbiAgICAgICAgICAgIFtpbWFnZUJpdG1hcC53aWR0aCwgaW1hZ2VCaXRtYXAuaGVpZ2h0LCAxXVxuICAgICAgICAgICk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBoYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShjdWJlbWFwVGV4dHVyZSk7XG4gICAgY29uc3Qgd3JhcFMgPSBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdDtcbiAgICBjb25zdCB3cmFwVCA9IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0O1xuICAgIGNvbnN0IG1pbkZpbHRlciA9IG1pcExldmVsQ291bnQgPT09IDEgPyBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhciA6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyO1xuICAgIGNvbnN0IG1hZ0ZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyO1xuXG4gICAgY29uc3Qgc2FtcGxlciA9IG5ldyBTYW1wbGVyKGVuZ2luZSwgeyB3cmFwUywgd3JhcFQsIG1pbkZpbHRlciwgbWFnRmlsdGVyLCBhbmlzb3Ryb3B5OiBmYWxzZSB9KTtcbiAgICBzYW1wbGVyLmNyZWF0ZSgpO1xuXG4gICAgcmV0dXJuIFtoYW5kbGUsIHNhbXBsZXJdO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIFRleHR1cmVBcnJheVxuICAgKiBAcGFyYW0gd2lkdGhcbiAgICogQHBhcmFtIGhlaWdodFxuICAgKiBAcGFyYW0gYXJyYXlMZW5ndGhcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnRcbiAgICogQHBhcmFtIGludGVybmFsRm9ybWF0XG4gICAqIEBwYXJhbSBmb3JtYXRcbiAgICogQHBhcmFtIHR5cGVcbiAgICogQHJldHVybnMgdGV4dHVyZSBoYW5kbGVcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVBcnJheShcbiAgICB3aWR0aDogU2l6ZSxcbiAgICBoZWlnaHQ6IFNpemUsXG4gICAgYXJyYXlMZW5ndGg6IFNpemUsXG4gICAgbWlwTGV2ZWxDb3VudDogU2l6ZSxcbiAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZUZvcm1hdEVudW0sXG4gICAgX2Zvcm1hdDogUGl4ZWxGb3JtYXRFbnVtLFxuICAgIF90eXBlOiBDb21wb25lbnRUeXBlRW51bSxcbiAgICBpbWFnZURhdGE6IFR5cGVkQXJyYXlcbiAgKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgdGV4dHVyZURlc2NyaXB0b3I6IEdQVVRleHR1cmVEZXNjcmlwdG9yID0ge1xuICAgICAgc2l6ZTogW3dpZHRoLCBoZWlnaHQsIGFycmF5TGVuZ3RoXSxcbiAgICAgIGZvcm1hdDogaW50ZXJuYWxGb3JtYXQud2ViZ3B1IGFzIEdQVVRleHR1cmVGb3JtYXQsXG4gICAgICB1c2FnZTogR1BVVGV4dHVyZVVzYWdlLlRFWFRVUkVfQklORElORyB8IEdQVVRleHR1cmVVc2FnZS5DT1BZX0RTVCB8IEdQVVRleHR1cmVVc2FnZS5SRU5ERVJfQVRUQUNITUVOVCxcbiAgICAgIGRpbWVuc2lvbjogJzJkJyxcbiAgICAgIG1pcExldmVsQ291bnQ6IG1pcExldmVsQ291bnQsXG4gICAgfTtcblxuICAgIGNvbnN0IGdwdVRleHR1cmUgPSBncHVEZXZpY2UuY3JlYXRlVGV4dHVyZSh0ZXh0dXJlRGVzY3JpcHRvcik7XG5cbiAgICBpZiAoIShpbWFnZURhdGEuYnVmZmVyIGluc3RhbmNlb2YgQXJyYXlCdWZmZXIpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ1NoYXJlZEFycmF5QnVmZmVyIGlzIG5vdCBzdXBwb3J0ZWQgaW4gdGhpcyBjb2RlIHBhdGguJyk7XG4gICAgfVxuICAgIGNvbnN0IHBpeGVsRGF0YSA9XG4gICAgICBpbWFnZURhdGEgaW5zdGFuY2VvZiBVaW50OENsYW1wZWRBcnJheVxuICAgICAgICA/IChpbWFnZURhdGEgYXMgVWludDhDbGFtcGVkQXJyYXk8QXJyYXlCdWZmZXI+KVxuICAgICAgICA6IG5ldyBVaW50OENsYW1wZWRBcnJheShcbiAgICAgICAgICAgIGltYWdlRGF0YS5idWZmZXIgYXMgQXJyYXlCdWZmZXIsXG4gICAgICAgICAgICBpbWFnZURhdGEuYnl0ZU9mZnNldCxcbiAgICAgICAgICAgIGltYWdlRGF0YS5ieXRlTGVuZ3RoIC8gVWludDhDbGFtcGVkQXJyYXkuQllURVNfUEVSX0VMRU1FTlRcbiAgICAgICAgICApO1xuXG4gICAgLy8gVXBsb2FkIHRoZSBieXRlcyB3aXRoIHdyaXRlVGV4dHVyZSBpbnN0ZWFkIG9mIGNvcHlFeHRlcm5hbEltYWdlVG9UZXh0dXJlOiBub3QgZXZlcnkgYnJvd3NlcidzXG4gICAgLy8gV2ViR1BVIGltcGxlbWVudGF0aW9uIGFjY2VwdHMgSW1hZ2VEYXRhIGFzIGEgY29weSBzb3VyY2UgKEZpcmVmb3ggcmVqZWN0cyBpdCkuXG4gICAgY29uc3QgYnl0ZXNQZXJSb3cgPSB3aWR0aCAqIDQ7XG4gICAgbGV0IHVwbG9hZERhdGE6IFVpbnQ4Q2xhbXBlZEFycmF5ID0gcGl4ZWxEYXRhO1xuICAgIGxldCB1cGxvYWRCeXRlc1BlclJvdyA9IGJ5dGVzUGVyUm93O1xuICAgIGlmIChoZWlnaHQgPiAxICYmIGJ5dGVzUGVyUm93ICUgMjU2ICE9PSAwKSB7XG4gICAgICAvLyB3cml0ZVRleHR1cmUgcmVxdWlyZXMgZWFjaCByb3cgb2YgYSBtdWx0aS1yb3cgY29weSB0byBiZSAyNTYtYnl0ZSBhbGlnbmVkLlxuICAgICAgdXBsb2FkQnl0ZXNQZXJSb3cgPSBNYXRoLmNlaWwoYnl0ZXNQZXJSb3cgLyAyNTYpICogMjU2O1xuICAgICAgdXBsb2FkRGF0YSA9IG5ldyBVaW50OENsYW1wZWRBcnJheSh1cGxvYWRCeXRlc1BlclJvdyAqIGhlaWdodCk7XG4gICAgICBmb3IgKGxldCB5ID0gMDsgeSA8IGhlaWdodDsgeSsrKSB7XG4gICAgICAgIHVwbG9hZERhdGEuc2V0KHBpeGVsRGF0YS5zdWJhcnJheSh5ICogYnl0ZXNQZXJSb3csICh5ICsgMSkgKiBieXRlc1BlclJvdyksIHkgKiB1cGxvYWRCeXRlc1BlclJvdyk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBhcnJheUxlbmd0aDsgaSsrKSB7XG4gICAgICBncHVEZXZpY2UucXVldWUud3JpdGVUZXh0dXJlKFxuICAgICAgICB7IHRleHR1cmU6IGdwdVRleHR1cmUsIG9yaWdpbjogWzAsIDAsIGldIH0sXG4gICAgICAgIHVwbG9hZERhdGEsXG4gICAgICAgIHsgYnl0ZXNQZXJSb3c6IHVwbG9hZEJ5dGVzUGVyUm93LCByb3dzUGVySW1hZ2U6IGhlaWdodCB9LFxuICAgICAgICBbd2lkdGgsIGhlaWdodCwgMV1cbiAgICAgICk7XG4gICAgfVxuXG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGdwdVRleHR1cmUpO1xuICAgIHJldHVybiB0ZXh0dXJlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBzdG9yYWdlIGJ1ZmZlciBmcm9tIGEgRmxvYXQzMkFycmF5IGFuZCByZWdpc3RlcnMgaXQgYXMgYSBXZWJHUFUgcmVzb3VyY2UuXG4gICAqIFN0b3JhZ2UgYnVmZmVycyBhcmUgdXNlZCBmb3Igc3RvcmluZyBsYXJnZSBhbW91bnRzIG9mIGRhdGEgYWNjZXNzaWJsZSBmcm9tIHNoYWRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBncHVJbnN0YW5jZURhdGFCdWZmZXJzIC0gVGhlIGJ1ZmZlcnMgY29udGFpbmluZyB0aGUgZGF0YSB0byBzdG9yZVxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgc3RvcmFnZSBidWZmZXIgcmVzb3VyY2VcbiAgICovXG4gIGNyZWF0ZVN0b3JhZ2VCdWZmZXIoZ3B1SW5zdGFuY2VEYXRhQnVmZmVyczogQnVmZmVyW10pIHtcbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IHN0b3JhZ2VCdWZmZXIgPSBncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIHNpemU6IGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMucmVkdWNlKChhY2MsIGJ1ZmZlcikgPT4gYWNjICsgYnVmZmVyLmJ5dGVMZW5ndGgsIDApLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNUIHwgR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfU1JDLFxuICAgIH0pO1xuICAgIGxldCBvZmZzZXQgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZ3B1SW5zdGFuY2VEYXRhQnVmZmVycy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgYnVmZmVyID0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVyc1tpXTtcbiAgICAgIGNvbnN0IGlucHV0QXJyYXkgPSBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlci5nZXRBcnJheUJ1ZmZlcigpKTtcbiAgICAgIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2Fzc2VydEFycmF5QnVmZmVyVmlldyhpbnB1dEFycmF5KTtcbiAgICAgIGNvbnN0IGNvcHlTaXplID0gaSA9PT0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVycy5sZW5ndGggLSAxID8gYnVmZmVyLnRha2VuU2l6ZUluQnl0ZSA6IGJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgICAgZ3B1RGV2aWNlLnF1ZXVlLndyaXRlQnVmZmVyKHN0b3JhZ2VCdWZmZXIsIG9mZnNldCwgaW5wdXRBcnJheSwgMCwgY29weVNpemUgLyA0KTtcbiAgICAgIG9mZnNldCArPSBjb3B5U2l6ZTtcbiAgICB9XG5cbiAgICB0aGlzLl9fc3RvcmFnZUJ1ZmZlciA9IHN0b3JhZ2VCdWZmZXI7XG5cbiAgICBjb25zdCBzdG9yYWdlQnVmZmVySGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2Uoc3RvcmFnZUJ1ZmZlcik7XG5cbiAgICByZXR1cm4gc3RvcmFnZUJ1ZmZlckhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIGFuIGV4aXN0aW5nIHN0b3JhZ2UgYnVmZmVyIHdpdGggbmV3IGRhdGEuXG4gICAqIE9ubHkgdXBkYXRlcyB0aGUgc3BlY2lmaWVkIG51bWJlciBvZiBjb21wb25lbnRzIHRvIG9wdGltaXplIGRhdGEgdHJhbnNmZXIuXG4gICAqXG4gICAqIEBwYXJhbSBzdG9yYWdlQnVmZmVySGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBzdG9yYWdlIGJ1ZmZlciB0byB1cGRhdGVcbiAgICogQHBhcmFtIGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMgLSBOZXcgZGF0YSB0byB3cml0ZSB0byB0aGUgYnVmZmVyXG4gICAqL1xuICB1cGRhdGVTdG9yYWdlQnVmZmVyKFxuICAgIHN0b3JhZ2VCdWZmZXJIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnM6IEJ1ZmZlcltdLFxuICAgIGV4Y2x1ZGVkQnl0ZVJhbmdlczogcmVhZG9ubHkgW251bWJlciwgbnVtYmVyXVtdID0gW11cbiAgKSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCBzdG9yYWdlQnVmZmVyID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoc3RvcmFnZUJ1ZmZlckhhbmRsZSkgYXMgR1BVQnVmZmVyO1xuICAgIGxldCBvZmZzZXQgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZ3B1SW5zdGFuY2VEYXRhQnVmZmVycy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgYnVmZmVyID0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVyc1tpXTtcbiAgICAgIGNvbnN0IGlucHV0QXJyYXkgPSBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlci5nZXRBcnJheUJ1ZmZlcigpKTtcbiAgICAgIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2Fzc2VydEFycmF5QnVmZmVyVmlldyhpbnB1dEFycmF5KTtcbiAgICAgIGNvbnN0IGNvcHlTaXplID0gaSA9PT0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVycy5sZW5ndGggLSAxID8gYnVmZmVyLnRha2VuU2l6ZUluQnl0ZSA6IGJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgICAgLy8gVGhlIGV4Y2x1ZGVkIHJhbmdlcyAoZS5nLiB0aGUgbGlnaHQgY2x1c3RlciBsaXN0cykgYXJlIHdyaXR0ZW4gc2VwYXJhdGVseSwgc28gdGhleSBhcmUgc2tpcHBlZCBoZXJlLlxuICAgICAgZm9yIChjb25zdCBbc3RhcnQsIGVuZF0gb2Ygc3VidHJhY3RCeXRlUmFuZ2VzKG9mZnNldCwgb2Zmc2V0ICsgY29weVNpemUsIGV4Y2x1ZGVkQnl0ZVJhbmdlcykpIHtcbiAgICAgICAgZ3B1RGV2aWNlLnF1ZXVlLndyaXRlQnVmZmVyKHN0b3JhZ2VCdWZmZXIsIHN0YXJ0LCBpbnB1dEFycmF5LCAoc3RhcnQgLSBvZmZzZXQpIC8gNCwgKGVuZCAtIHN0YXJ0KSAvIDQpO1xuICAgICAgfVxuICAgICAgb2Zmc2V0ICs9IGJ1ZmZlci5ieXRlTGVuZ3RoO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBXcml0ZXMgYnl0ZSByYW5nZXMgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHRvIHRoZSBzdG9yYWdlIGJ1ZmZlci5cbiAgICpcbiAgICogQHBhcmFtIHN0b3JhZ2VCdWZmZXJIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHN0b3JhZ2UgYnVmZmVyXG4gICAqIEBwYXJhbSBncHVJbnN0YW5jZURhdGFCdWZmZXJzIC0gVGhlIEdQVSBpbnN0YW5jZSBkYXRhIGJ1ZmZlcnMgKGxheWVycylcbiAgICogQHBhcmFtIGJ5dGVSYW5nZXMgLSBUaGUgcmFuZ2VzIGBbc3RhcnQsIGVuZClgIGluIHRoZSBjb25jYXRlbmF0ZWQgbGF5ZXJzLiBBIHJhbmdlIG11c3Qgbm90IHNwYW4gbGF5ZXJzLlxuICAgKi9cbiAgdXBkYXRlU3RvcmFnZUJ1ZmZlclJhbmdlcyhcbiAgICBzdG9yYWdlQnVmZmVySGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICBncHVJbnN0YW5jZURhdGFCdWZmZXJzOiBCdWZmZXJbXSxcbiAgICBieXRlUmFuZ2VzOiByZWFkb25seSBbbnVtYmVyLCBudW1iZXJdW11cbiAgKSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCBzdG9yYWdlQnVmZmVyID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoc3RvcmFnZUJ1ZmZlckhhbmRsZSkgYXMgR1BVQnVmZmVyO1xuICAgIGZvciAoY29uc3QgW3N0YXJ0LCBlbmRdIG9mIGJ5dGVSYW5nZXMpIHtcbiAgICAgIGxldCBsYXllclN0YXJ0ID0gMDtcbiAgICAgIGZvciAoY29uc3QgYnVmZmVyIG9mIGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMpIHtcbiAgICAgICAgY29uc3QgbGF5ZXJFbmQgPSBsYXllclN0YXJ0ICsgYnVmZmVyLmJ5dGVMZW5ndGg7XG4gICAgICAgIGlmIChzdGFydCA+PSBsYXllclN0YXJ0ICYmIGVuZCA8PSBsYXllckVuZCkge1xuICAgICAgICAgIGNvbnN0IGlucHV0QXJyYXkgPSBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlci5nZXRBcnJheUJ1ZmZlcigpKTtcbiAgICAgICAgICBncHVEZXZpY2UucXVldWUud3JpdGVCdWZmZXIoc3RvcmFnZUJ1ZmZlciwgc3RhcnQsIGlucHV0QXJyYXksIChzdGFydCAtIGxheWVyU3RhcnQpIC8gNCwgKGVuZCAtIHN0YXJ0KSAvIDQpO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICAgIGxheWVyU3RhcnQgPSBsYXllckVuZDtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVGhlIHN0b3JhZ2UgYnVmZmVyIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSAoYm91bmQgYXQgZ3JvdXAgMCwgYmluZGluZyAwIG9mIHRoZSByZW5kZXIgcGlwZWxpbmVzKS5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0U3RvcmFnZUJ1ZmZlcigpOiBHUFVCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fc3RvcmFnZUJ1ZmZlcjtcbiAgfVxuXG4gIGRlc3Ryb3lTdG9yYWdlQnVmZmVyKHN0b3JhZ2VCdWZmZXJIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgY29uc3Qgc3RvcmFnZUJ1ZmZlciA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KHN0b3JhZ2VCdWZmZXJIYW5kbGUpIGFzIEdQVUJ1ZmZlcjtcbiAgICBpZiAoc3RvcmFnZUJ1ZmZlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHN0b3JhZ2VCdWZmZXIuZGVzdHJveSgpO1xuICAgIHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZGVsZXRlKHN0b3JhZ2VCdWZmZXJIYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgYSBwb3J0aW9uIG9mIGEgc3RvcmFnZSBidWZmZXIgd2l0aCBuZXcgZGF0YSBhdCBhIHNwZWNpZmljIG9mZnNldC5cbiAgICogVGhpcyBhbGxvd3MgZm9yIGVmZmljaWVudCBwYXJ0aWFsIHVwZGF0ZXMgb2YgbGFyZ2Ugc3RvcmFnZSBidWZmZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gc3RvcmFnZUJ1ZmZlckhhbmRsZSAtIEhhbmRsZSB0byB0aGUgc3RvcmFnZSBidWZmZXIgdG8gdXBkYXRlXG4gICAqIEBwYXJhbSBpbnB1dEFycmF5IC0gTmV3IGRhdGEgdG8gd3JpdGUgdG8gdGhlIGJ1ZmZlclxuICAgKiBAcGFyYW0gb2Zmc2V0T2ZTdG9yYWdlQnVmZmVySW5CeXRlIC0gQnl0ZSBvZmZzZXQgaW4gdGhlIHN0b3JhZ2UgYnVmZmVyIHdoZXJlIHRvIHN0YXJ0IHdyaXRpbmdcbiAgICogQHBhcmFtIG9mZnNldE9mSW5wdXRBcnJheUluRWxlbWVudCAtIEVsZW1lbnQgb2Zmc2V0IGluIHRoZSBpbnB1dCBhcnJheSB3aGVyZSB0byBzdGFydCByZWFkaW5nXG4gICAqIEBwYXJhbSB1cGRhdGVDb21wb25lbnRTaXplIC0gTnVtYmVyIG9mIGNvbXBvbmVudHMgdG8gdXBkYXRlXG4gICAqL1xuICB1cGRhdGVTdG9yYWdlQnVmZmVyUGFydGlhbGx5KFxuICAgIHN0b3JhZ2VCdWZmZXJIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIGlucHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICBvZmZzZXRPZlN0b3JhZ2VCdWZmZXJJbkJ5dGU6IENvdW50LFxuICAgIG9mZnNldE9mSW5wdXRBcnJheUluRWxlbWVudDogQ291bnQsXG4gICAgdXBkYXRlQ29tcG9uZW50U2l6ZTogQ291bnRcbiAgKSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCBzdG9yYWdlQnVmZmVyID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoc3RvcmFnZUJ1ZmZlckhhbmRsZSkgYXMgR1BVQnVmZmVyO1xuICAgIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2Fzc2VydEFycmF5QnVmZmVyVmlldyhpbnB1dEFycmF5KTtcbiAgICBncHVEZXZpY2UucXVldWUud3JpdGVCdWZmZXIoXG4gICAgICBzdG9yYWdlQnVmZmVyLFxuICAgICAgb2Zmc2V0T2ZTdG9yYWdlQnVmZmVySW5CeXRlLFxuICAgICAgaW5wdXRBcnJheSxcbiAgICAgIG9mZnNldE9mSW5wdXRBcnJheUluRWxlbWVudCxcbiAgICAgIHVwZGF0ZUNvbXBvbmVudFNpemVcbiAgICApO1xuICB9XG5cbiAgY3JlYXRlU3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIoaW5wdXRBcnJheTogRmxvYXQzMkFycmF5KSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCBzdG9yYWdlQnVmZmVyID0gZ3B1RGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBzaXplOiBpbnB1dEFycmF5LmJ5dGVMZW5ndGgsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QgfCBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2Fzc2VydEFycmF5QnVmZmVyVmlldyhpbnB1dEFycmF5KTtcbiAgICBncHVEZXZpY2UucXVldWUud3JpdGVCdWZmZXIoc3RvcmFnZUJ1ZmZlciwgMCwgaW5wdXRBcnJheSk7XG5cbiAgICB0aGlzLl9fc3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIgPSBzdG9yYWdlQnVmZmVyO1xuXG4gICAgY29uc3Qgc3RvcmFnZUJ1ZmZlckhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHN0b3JhZ2VCdWZmZXIpO1xuXG4gICAgcmV0dXJuIHN0b3JhZ2VCdWZmZXJIYW5kbGU7XG4gIH1cblxuICBkZWxldGVTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcihzdG9yYWdlQnVmZmVySGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IHN0b3JhZ2VCdWZmZXIgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChzdG9yYWdlQnVmZmVySGFuZGxlKSBhcyBHUFVCdWZmZXI7XG4gICAgaWYgKHN0b3JhZ2VCdWZmZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBzdG9yYWdlQnVmZmVyLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmRlbGV0ZShzdG9yYWdlQnVmZmVySGFuZGxlKTtcbiAgfVxuXG4gIHVwZGF0ZVN0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyKFxuICAgIHN0b3JhZ2VCdWZmZXJIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIGlucHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICB1cGRhdGVDb21wb25lbnRTaXplOiBDb3VudFxuICApIHtcbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IHN0b3JhZ2VCdWZmZXIgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChzdG9yYWdlQnVmZmVySGFuZGxlKSBhcyBHUFVCdWZmZXI7XG4gICAgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9fYXNzZXJ0QXJyYXlCdWZmZXJWaWV3KGlucHV0QXJyYXkpO1xuICAgIGdwdURldmljZS5xdWV1ZS53cml0ZUJ1ZmZlcihzdG9yYWdlQnVmZmVyLCAwLCBpbnB1dEFycmF5LCAwLCB1cGRhdGVDb21wb25lbnRTaXplKTtcbiAgfVxuXG4gIGNyZWF0ZUJpbmRHcm91cExheW91dEZvckRyYXdQYXJhbWV0ZXJzKCkge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAge1xuICAgICAgY29uc3QgYmluZEdyb3VwTGF5b3V0RGVzYzogR1BVQmluZEdyb3VwTGF5b3V0RGVzY3JpcHRvciA9IHtcbiAgICAgICAgZW50cmllczogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIGJpbmRpbmc6IDAsXG4gICAgICAgICAgICBidWZmZXI6IHtcbiAgICAgICAgICAgICAgdHlwZTogJ3VuaWZvcm0nLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHZpc2liaWxpdHk6IEdQVVNoYWRlclN0YWdlLlZFUlRFWCB8IEdQVVNoYWRlclN0YWdlLkZSQUdNRU5ULFxuICAgICAgICAgIH0sXG4gICAgICAgIF0sXG4gICAgICB9O1xuICAgICAgY29uc3QgYmluZEdyb3VwTGF5b3V0ID0gZ3B1RGV2aWNlLmNyZWF0ZUJpbmRHcm91cExheW91dChiaW5kR3JvdXBMYXlvdXREZXNjKTtcbiAgICAgIHRoaXMuX19iaW5kR3JvdXBMYXlvdXRVbmlmb3JtRHJhd1BhcmFtZXRlcnMgPSBiaW5kR3JvdXBMYXlvdXQ7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNlbGVjdHMgdGhlIGRyYXcgcGFyYW1ldGVycyAoZ3JvdXAgMykgZm9yIHRoZSBuZXh0IGRyYXcoKS5cbiAgICpcbiAgICogVGhlIHBhcmFtZXRlcnMgYXJlIHN0b3JlZCBpbiBhbiBpbW11dGFibGUgdW5pZm9ybSBidWZmZXIgc2hhcmVkIGJ5IGV2ZXJ5IGRyYXcgd2l0aCB0aGUgc2FtZSB2YWx1ZXMsXG4gICAqIHNvIGNvbnNlY3V0aXZlIGRyYXdzIG9mIHRoZSBzYW1lIG1hdGVyaWFsIGFuZCBjYW1lcmEga2VlcCB0aGUgc2FtZSBiaW5kIGdyb3VwLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxTaWQgLSBUaGUgbWF0ZXJpYWwgU0lEXG4gICAqIEBwYXJhbSBjYW1lcmFTSUQgLSBUaGUgY2FtZXJhIGNvbXBvbmVudCBTSURcbiAgICogQHBhcmFtIGN1cnJlbnRQcmltaXRpdmVJZHggLSBUaGUgaW5kZXggb2YgdGhlIHByaW1pdGl2ZSBhbW9uZyB0aGUgcHJpbWl0aXZlcyB3aXRoIG1vcnBoIHRhcmdldHNcbiAgICogQHBhcmFtIG1vcnBoVGFyZ2V0TnVtYmVyIC0gVGhlIG51bWJlciBvZiBtb3JwaCB0YXJnZXRzIG9mIHRoZSBwcmltaXRpdmVcbiAgICogQHBhcmFtIGRlZm9ybWVkVmVydGV4T2Zmc2V0IC0gVGhlIG9mZnNldCBvZiB0aGUgcHJpbWl0aXZlIGluIHRoZSBkZWZvcm1lZCB2ZXJ0aWNlcyBvZiBpdHMgbWVzaCBpbnN0YW5jZSAoc2VlXG4gICAqICAgcHJvY2Vzc0dlb21ldHJ5KSwgZm9yIGEgZHJhdyBvZiB0aGUgdmVydGljZXMgZGVmb3JtZWQgYnkgdGhlIEdQVSBjdWxsaW5nJ3MgY29tcHV0ZSBzaGFkZXJcbiAgICovXG4gIHNldERyYXdQYXJhbWV0ZXJzKFxuICAgIG1hdGVyaWFsU2lkOiBJbmRleCxcbiAgICBjYW1lcmFTSUQ6IEluZGV4LFxuICAgIGN1cnJlbnRQcmltaXRpdmVJZHg6IEluZGV4LFxuICAgIG1vcnBoVGFyZ2V0TnVtYmVyOiBDb3VudCxcbiAgICBkZWZvcm1lZFZlcnRleE9mZnNldDogSW5kZXggPSAwXG4gICkge1xuICAgIGNvbnN0IGxhc3REcmF3UGFyYW1ldGVycyA9IHRoaXMuX19sYXN0RHJhd1BhcmFtZXRlcnM7XG4gICAgbGFzdERyYXdQYXJhbWV0ZXJzWzBdID0gbWF0ZXJpYWxTaWQ7XG4gICAgbGFzdERyYXdQYXJhbWV0ZXJzWzFdID0gY2FtZXJhU0lEO1xuICAgIGxhc3REcmF3UGFyYW1ldGVyc1syXSA9IGN1cnJlbnRQcmltaXRpdmVJZHg7XG4gICAgbGFzdERyYXdQYXJhbWV0ZXJzWzNdID0gbW9ycGhUYXJnZXROdW1iZXI7XG4gICAgY29uc3Qga2V5ID0gYCR7bWF0ZXJpYWxTaWR9LCR7Y2FtZXJhU0lEfSwke2N1cnJlbnRQcmltaXRpdmVJZHh9LCR7bW9ycGhUYXJnZXROdW1iZXJ9LCR7ZGVmb3JtZWRWZXJ0ZXhPZmZzZXR9YDtcbiAgICBsZXQgYmluZEdyb3VwID0gdGhpcy5fX2RyYXdQYXJhbWV0ZXJzQmluZEdyb3VwQ2FjaGUuZ2V0KGtleSk7XG4gICAgaWYgKGJpbmRHcm91cCA9PSBudWxsKSB7XG4gICAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgICAgY29uc3QgZW50cmllc1BlckJ1ZmZlciA9IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2RyYXdQYXJhbWV0ZXJzRW50cmllc1BlckJ1ZmZlcjtcbiAgICAgIGNvbnN0IHN0cmlkZSA9IE1hdGgubWF4KFxuICAgICAgICBncHVEZXZpY2UubGltaXRzLm1pblVuaWZvcm1CdWZmZXJPZmZzZXRBbGlnbm1lbnQsXG4gICAgICAgIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2RyYXdQYXJhbWV0ZXJzQnl0ZVNpemVcbiAgICAgICk7XG4gICAgICBsZXQgdW5pZm9ybUJ1ZmZlciA9IHRoaXMuX19kcmF3UGFyYW1ldGVyc0J1ZmZlcnNbdGhpcy5fX2RyYXdQYXJhbWV0ZXJzQnVmZmVycy5sZW5ndGggLSAxXTtcbiAgICAgIGlmICh1bmlmb3JtQnVmZmVyID09IG51bGwgfHwgdGhpcy5fX2RyYXdQYXJhbWV0ZXJzRW50cnlDb3VudEluTGFzdEJ1ZmZlciA+PSBlbnRyaWVzUGVyQnVmZmVyKSB7XG4gICAgICAgIHVuaWZvcm1CdWZmZXIgPSBncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgICAgICBzaXplOiBzdHJpZGUgKiBlbnRyaWVzUGVyQnVmZmVyLFxuICAgICAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCB8IEdQVUJ1ZmZlclVzYWdlLlVOSUZPUk0sXG4gICAgICAgIH0pO1xuICAgICAgICB0aGlzLl9fZHJhd1BhcmFtZXRlcnNCdWZmZXJzLnB1c2godW5pZm9ybUJ1ZmZlcik7XG4gICAgICAgIHRoaXMuX19kcmF3UGFyYW1ldGVyc0VudHJ5Q291bnRJbkxhc3RCdWZmZXIgPSAwO1xuICAgICAgfVxuICAgICAgY29uc3Qgb2Zmc2V0ID0gc3RyaWRlICogdGhpcy5fX2RyYXdQYXJhbWV0ZXJzRW50cnlDb3VudEluTGFzdEJ1ZmZlcisrO1xuICAgICAgY29uc3QgdmFsdWVzID0gV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9fZHJhd1BhcmFtZXRlcnNWYWx1ZXM7XG4gICAgICB2YWx1ZXNbMF0gPSBtYXRlcmlhbFNpZDtcbiAgICAgIHZhbHVlc1sxXSA9IGNhbWVyYVNJRDtcbiAgICAgIHZhbHVlc1syXSA9IGN1cnJlbnRQcmltaXRpdmVJZHg7XG4gICAgICB2YWx1ZXNbM10gPSBtb3JwaFRhcmdldE51bWJlcjtcbiAgICAgIHZhbHVlc1s0XSA9IGRlZm9ybWVkVmVydGV4T2Zmc2V0O1xuICAgICAgZ3B1RGV2aWNlLnF1ZXVlLndyaXRlQnVmZmVyKHVuaWZvcm1CdWZmZXIsIG9mZnNldCwgdmFsdWVzKTtcblxuICAgICAgYmluZEdyb3VwID0gZ3B1RGV2aWNlLmNyZWF0ZUJpbmRHcm91cCh7XG4gICAgICAgIGxheW91dDogdGhpcy5fX2JpbmRHcm91cExheW91dFVuaWZvcm1EcmF3UGFyYW1ldGVycyEsXG4gICAgICAgIGVudHJpZXM6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBiaW5kaW5nOiAwLFxuICAgICAgICAgICAgcmVzb3VyY2U6IHtcbiAgICAgICAgICAgICAgYnVmZmVyOiB1bmlmb3JtQnVmZmVyLFxuICAgICAgICAgICAgICBvZmZzZXQsXG4gICAgICAgICAgICAgIHNpemU6IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2RyYXdQYXJhbWV0ZXJzQnl0ZVNpemUsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgIH0sXG4gICAgICAgIF0sXG4gICAgICB9KTtcbiAgICAgIHRoaXMuX19kcmF3UGFyYW1ldGVyc0JpbmRHcm91cENhY2hlLnNldChrZXksIGJpbmRHcm91cCk7XG4gICAgfVxuICAgIHRoaXMuX19jdXJyZW50RHJhd1BhcmFtZXRlcnNCaW5kR3JvdXAgPSBiaW5kR3JvdXA7XG4gIH1cblxuICAvKipcbiAgICogU2VsZWN0cyB0aGUgZHJhdyBwYXJhbWV0ZXJzIG9mIHRoZSBsYXN0IHNldERyYXdQYXJhbWV0ZXJzKCkgY2FsbCB3aXRoIGFub3RoZXIgZGVmb3JtZWQgdmVydGV4IG9mZnNldC5cbiAgICovXG4gIHByaXZhdGUgX19zZWxlY3REZWZvcm1lZFZlcnRleE9mZnNldChkZWZvcm1lZFZlcnRleE9mZnNldDogSW5kZXgpIHtcbiAgICBjb25zdCBwID0gdGhpcy5fX2xhc3REcmF3UGFyYW1ldGVycztcbiAgICB0aGlzLnNldERyYXdQYXJhbWV0ZXJzKHBbMF0sIHBbMV0sIHBbMl0sIHBbM10sIGRlZm9ybWVkVmVydGV4T2Zmc2V0KTtcbiAgfVxuXG4gIGNyZWF0ZVVuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIoc2l6ZUluQnl0ZTogQ291bnQpIHtcbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IHVuaWZvcm1CdWZmZXIgPSBncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIHNpemU6IHNpemVJbkJ5dGUsXG4gICAgICAvLyBTVE9SQUdFOiBhbHNvIHJlYWQgYnkgdGhlIHZlcnRleCBkZWZvcm1hdGlvbiBjb21wdXRlIHNoYWRlciAoV2ViR3B1VmVydGV4RGVmb3JtZXIpLlxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNUIHwgR1BVQnVmZmVyVXNhZ2UuVU5JRk9STSB8IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgfSk7XG5cbiAgICB0aGlzLl9fdW5pZm9ybU1vcnBoT2Zmc2V0c0J1ZmZlciA9IHVuaWZvcm1CdWZmZXI7XG5cbiAgICBjb25zdCB1bmlmb3JtQnVmZmVySGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodW5pZm9ybUJ1ZmZlcik7XG5cbiAgICByZXR1cm4gdW5pZm9ybUJ1ZmZlckhhbmRsZTtcbiAgfVxuXG4gIHVwZGF0ZVVuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIoaW5wdXRBcnJheTogVWludDMyQXJyYXksIGVsZW1lbnROdW06IENvdW50KSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBpZiAodGhpcy5fX3VuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIgPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdOb3QgZm91bmQgdW5pZm9ybSBtb3JwaCBidWZmZXIuJyk7XG4gICAgfVxuICAgIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2Fzc2VydEFycmF5QnVmZmVyVmlldyhpbnB1dEFycmF5KTtcbiAgICBncHVEZXZpY2UucXVldWUud3JpdGVCdWZmZXIodGhpcy5fX3VuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIsIDAsIGlucHV0QXJyYXksIDAsIGVsZW1lbnROdW0pO1xuICB9XG5cbiAgY3JlYXRlVW5pZm9ybU1vcnBoV2VpZ2h0c0J1ZmZlcihzaXplSW5CeXRlOiBDb3VudCkge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgdW5pZm9ybUJ1ZmZlciA9IGdwdURldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgc2l6ZTogc2l6ZUluQnl0ZSxcbiAgICAgIC8vIFNUT1JBR0U6IGFsc28gcmVhZCBieSB0aGUgdmVydGV4IGRlZm9ybWF0aW9uIGNvbXB1dGUgc2hhZGVyIChXZWJHcHVWZXJ0ZXhEZWZvcm1lcikuXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QgfCBHUFVCdWZmZXJVc2FnZS5VTklGT1JNIHwgR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICB9KTtcblxuICAgIHRoaXMuX191bmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyID0gdW5pZm9ybUJ1ZmZlcjtcblxuICAgIGNvbnN0IHVuaWZvcm1CdWZmZXJIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh1bmlmb3JtQnVmZmVyKTtcblxuICAgIHJldHVybiB1bmlmb3JtQnVmZmVySGFuZGxlO1xuICB9XG5cbiAgdXBkYXRlVW5pZm9ybU1vcnBoV2VpZ2h0c0J1ZmZlcihpbnB1dEFycmF5OiBGbG9hdDMyQXJyYXksIGVsZW1lbnROdW06IENvdW50KSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBpZiAodGhpcy5fX3VuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIgPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdOb3QgZm91bmQgdW5pZm9ybSBtb3JwaCBidWZmZXIuJyk7XG4gICAgfVxuICAgIFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fX2Fzc2VydEFycmF5QnVmZmVyVmlldyhpbnB1dEFycmF5KTtcbiAgICBncHVEZXZpY2UucXVldWUud3JpdGVCdWZmZXIodGhpcy5fX3VuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIsIDAsIGlucHV0QXJyYXksIDAsIGVsZW1lbnROdW0pO1xuICB9XG5cbiAgZGVsZXRlVW5pZm9ybUJ1ZmZlcih1bmlmb3JtQnVmZmVySGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IHVuaWZvcm1CdWZmZXIgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh1bmlmb3JtQnVmZmVySGFuZGxlKSBhcyBHUFVCdWZmZXI7XG4gICAgaWYgKHVuaWZvcm1CdWZmZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB1bmlmb3JtQnVmZmVyLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmRlbGV0ZSh1bmlmb3JtQnVmZmVySGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIGEgc3RhYmxlIGlkZW50aWZpZXIgb2YgYSBHUFUgb2JqZWN0IGZvciBjYWNoZSBrZXlzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldEdwdU9iamVjdElkKG9iajogb2JqZWN0KTogbnVtYmVyIHtcbiAgICBsZXQgaWQgPSB0aGlzLl9fZ3B1T2JqZWN0SWRzLmdldChvYmopO1xuICAgIGlmIChpZCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICBpZCA9ICsrdGhpcy5fX2dwdU9iamVjdElkQ291bnQ7XG4gICAgICB0aGlzLl9fZ3B1T2JqZWN0SWRzLnNldChvYmosIGlkKTtcbiAgICB9XG4gICAgcmV0dXJuIGlkO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGJpbmQgZ3JvdXAgbGF5b3V0IGZvciB0aGUgZ2l2ZW4gZGVzY3JpcHRvciwgc2hhcmVkIGJ5IGV2ZXJ5IGJpbmQgZ3JvdXAgYW5kIHBpcGVsaW5lXG4gICAqIGxheW91dCB3aXRoIHRoZSBzYW1lIGRlc2NyaXB0b3IuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0T3JDcmVhdGVCaW5kR3JvdXBMYXlvdXQoa2V5OiBzdHJpbmcsIGVudHJpZXM6IEdQVUJpbmRHcm91cExheW91dEVudHJ5W10pOiBHUFVCaW5kR3JvdXBMYXlvdXQge1xuICAgIGxldCBsYXlvdXQgPSB0aGlzLl9fYmluZEdyb3VwTGF5b3V0Q2FjaGUuZ2V0KGtleSk7XG4gICAgaWYgKGxheW91dCA9PSBudWxsKSB7XG4gICAgICBsYXlvdXQgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlLmNyZWF0ZUJpbmRHcm91cExheW91dCh7IGVudHJpZXMgfSk7XG4gICAgICB0aGlzLl9fYmluZEdyb3VwTGF5b3V0Q2FjaGUuc2V0KGtleSwgbGF5b3V0KTtcbiAgICB9XG4gICAgcmV0dXJuIGxheW91dDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSB2aWV3IG9mIGEgZHVtbXkgdGV4dHVyZSB3aXRoIHRoZSBnaXZlbiBkaW1lbnNpb24uIFRoZSB2aWV3IGlzIGNyZWF0ZWQgb25jZSBwZXIgdGV4dHVyZS5cbiAgICovXG4gIHByaXZhdGUgX19nZXREdW1teVRleHR1cmVWaWV3KGdwdVRleHR1cmU6IEdQVVRleHR1cmUsIGRpbWVuc2lvbjogR1BVVGV4dHVyZVZpZXdEaW1lbnNpb24pOiBHUFVUZXh0dXJlVmlldyB7XG4gICAgbGV0IHZpZXdzID0gdGhpcy5fX2R1bW15VGV4dHVyZVZpZXdzLmdldChncHVUZXh0dXJlKTtcbiAgICBpZiAodmlld3MgPT0gbnVsbCkge1xuICAgICAgdmlld3MgPSBuZXcgTWFwKCk7XG4gICAgICB0aGlzLl9fZHVtbXlUZXh0dXJlVmlld3Muc2V0KGdwdVRleHR1cmUsIHZpZXdzKTtcbiAgICB9XG4gICAgbGV0IHZpZXcgPSB2aWV3cy5nZXQoZGltZW5zaW9uKTtcbiAgICBpZiAodmlldyA9PSBudWxsKSB7XG4gICAgICB2aWV3ID0gZGltZW5zaW9uID09PSAnMmQnID8gZ3B1VGV4dHVyZS5jcmVhdGVWaWV3KCkgOiBncHVUZXh0dXJlLmNyZWF0ZVZpZXcoeyBkaW1lbnNpb24gfSk7XG4gICAgICB2aWV3cy5zZXQoZGltZW5zaW9uLCB2aWV3KTtcbiAgICB9XG4gICAgcmV0dXJuIHZpZXc7XG4gIH1cblxuICAvKipcbiAgICogVGhlIGJ1ZmZlciBib3VuZCBhdCBncm91cCAwLCBiaW5kaW5nIDQ6IHRoZSB2ZXJ0aWNlcyBkZWZvcm1lZCBieSB0aGUgR1BVIGN1bGxpbmcsIG9yIGEgZHVtbXkgYnVmZmVyIHdpdGhvdXQgaXQuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0RGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcigpOiBHUFVCdWZmZXIge1xuICAgIGNvbnN0IGRlZm9ybWVkVmVydGljZXNCdWZmZXIgPSB0aGlzLl9fZ3B1Q3VsbGluZz8uZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcjtcbiAgICBpZiAoZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlciAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcjtcbiAgICB9XG4gICAgdGhpcy5fX2R1bW15RGVmb3JtZWRWZXJ0aWNlc0J1ZmZlciA/Pz0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgc2l6ZTogMzIsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICB9KTtcbiAgICByZXR1cm4gdGhpcy5fX2R1bW15RGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBncm91cCAwIGJpbmQgZ3JvdXAgKHN0b3JhZ2UgYnVmZmVyLCBibGVuZCBzaGFwZSBidWZmZXIsIG1vcnBoIHVuaWZvcm0gYnVmZmVycywgZGVmb3JtZWQgdmVydGljZXMpLlxuICAgKiBJdCBpcyByZWNyZWF0ZWQgb25seSB3aGVuIG9uZSBvZiB0aG9zZSBidWZmZXJzIGlzIHJlcGxhY2VkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFN0b3JhZ2VCaW5kR3JvdXAoKTogR1BVQmluZEdyb3VwIHtcbiAgICBjb25zdCBidWZmZXJzID0gdGhpcy5fX3N0b3JhZ2VCaW5kR3JvdXBCdWZmZXJzO1xuICAgIGlmIChcbiAgICAgIHRoaXMuX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyICE9IG51bGwgJiZcbiAgICAgIGJ1ZmZlcnNbMF0gPT09IHRoaXMuX19zdG9yYWdlQnVmZmVyICYmXG4gICAgICBidWZmZXJzWzFdID09PSB0aGlzLl9fc3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIgJiZcbiAgICAgIGJ1ZmZlcnNbMl0gPT09IHRoaXMuX191bmlmb3JtTW9ycGhPZmZzZXRzQnVmZmVyICYmXG4gICAgICBidWZmZXJzWzNdID09PSB0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c0J1ZmZlciAmJlxuICAgICAgYnVmZmVyc1s0XSA9PT0gdGhpcy5fX2dldERlZm9ybWVkVmVydGljZXNCdWZmZXIoKVxuICAgICkge1xuICAgICAgcmV0dXJuIHRoaXMuX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyO1xuICAgIH1cbiAgICBidWZmZXJzWzBdID0gdGhpcy5fX3N0b3JhZ2VCdWZmZXI7XG4gICAgYnVmZmVyc1sxXSA9IHRoaXMuX19zdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcjtcbiAgICBidWZmZXJzWzJdID0gdGhpcy5fX3VuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXI7XG4gICAgYnVmZmVyc1szXSA9IHRoaXMuX191bmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyO1xuICAgIGJ1ZmZlcnNbNF0gPSB0aGlzLl9fZ2V0RGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcigpO1xuXG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCB2aXNpYmlsaXR5ID0gR1BVU2hhZGVyU3RhZ2UuVkVSVEVYIHwgR1BVU2hhZGVyU3RhZ2UuRlJBR01FTlQ7XG4gICAgY29uc3QgZW50cmllczogR1BVQmluZEdyb3VwRW50cnlbXSA9IFtdO1xuICAgIGNvbnN0IGxheW91dEVudHJpZXM6IEdQVUJpbmRHcm91cExheW91dEVudHJ5W10gPSBbXTtcbiAgICBsZXQgbGF5b3V0S2V5ID0gJyc7XG4gICAgaWYgKHRoaXMuX19zdG9yYWdlQnVmZmVyICE9IG51bGwpIHtcbiAgICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDAsIHJlc291cmNlOiB7IGJ1ZmZlcjogdGhpcy5fX3N0b3JhZ2VCdWZmZXIgfSB9KTtcbiAgICAgIGxheW91dEVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDAsIGJ1ZmZlcjogeyB0eXBlOiAncmVhZC1vbmx5LXN0b3JhZ2UnIH0sIHZpc2liaWxpdHkgfSk7XG4gICAgICBsYXlvdXRLZXkgKz0gJ3MnO1xuICAgIH1cbiAgICBsZXQgYmxlbmRTaGFwZUJ1ZmZlciA9IHRoaXMuX19zdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcjtcbiAgICBpZiAoYmxlbmRTaGFwZUJ1ZmZlciA9PSBudWxsKSB7XG4gICAgICB0aGlzLl9fZHVtbXlCbGVuZFNoYXBlQnVmZmVyID8/PSBncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgICAgc2l6ZTogMTYsXG4gICAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCB8IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgICB9KTtcbiAgICAgIGJsZW5kU2hhcGVCdWZmZXIgPSB0aGlzLl9fZHVtbXlCbGVuZFNoYXBlQnVmZmVyO1xuICAgIH1cbiAgICBlbnRyaWVzLnB1c2goeyBiaW5kaW5nOiAxLCByZXNvdXJjZTogeyBidWZmZXI6IGJsZW5kU2hhcGVCdWZmZXIgfSB9KTtcbiAgICBsYXlvdXRFbnRyaWVzLnB1c2goeyBiaW5kaW5nOiAxLCBidWZmZXI6IHsgdHlwZTogJ3JlYWQtb25seS1zdG9yYWdlJyB9LCB2aXNpYmlsaXR5IH0pO1xuICAgIGxheW91dEtleSArPSAnYic7XG4gICAgaWYgKHRoaXMuX191bmlmb3JtTW9ycGhPZmZzZXRzQnVmZmVyICE9IG51bGwpIHtcbiAgICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDIsIHJlc291cmNlOiB7IGJ1ZmZlcjogdGhpcy5fX3VuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIgfSB9KTtcbiAgICAgIGxheW91dEVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDIsIGJ1ZmZlcjogeyB0eXBlOiAndW5pZm9ybScgfSwgdmlzaWJpbGl0eSB9KTtcbiAgICAgIGxheW91dEtleSArPSAnbyc7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fdW5pZm9ybU1vcnBoV2VpZ2h0c0J1ZmZlciAhPSBudWxsKSB7XG4gICAgICBlbnRyaWVzLnB1c2goeyBiaW5kaW5nOiAzLCByZXNvdXJjZTogeyBidWZmZXI6IHRoaXMuX191bmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyIH0gfSk7XG4gICAgICBsYXlvdXRFbnRyaWVzLnB1c2goeyBiaW5kaW5nOiAzLCBidWZmZXI6IHsgdHlwZTogJ3VuaWZvcm0nIH0sIHZpc2liaWxpdHkgfSk7XG4gICAgICBsYXlvdXRLZXkgKz0gJ3cnO1xuICAgIH1cbiAgICAvLyBUaGUgdmVydGljZXMgZGVmb3JtZWQgYnkgdGhlIEdQVSBjdWxsaW5nJ3MgY29tcHV0ZSBzaGFkZXIgKHJlYWQgYnkgcHJvY2Vzc0dlb21ldHJ5IGluIHRoZSB2ZXJ0ZXggc2hhZGVycykuXG4gICAgZW50cmllcy5wdXNoKHsgYmluZGluZzogNCwgcmVzb3VyY2U6IHsgYnVmZmVyOiBidWZmZXJzWzRdISB9IH0pO1xuICAgIGxheW91dEVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDQsIGJ1ZmZlcjogeyB0eXBlOiAncmVhZC1vbmx5LXN0b3JhZ2UnIH0sIHZpc2liaWxpdHk6IEdQVVNoYWRlclN0YWdlLlZFUlRFWCB9KTtcbiAgICBsYXlvdXRLZXkgKz0gJ2QnO1xuICAgIGxheW91dEtleSA9IGBzdG9yYWdlOiR7bGF5b3V0S2V5fWA7XG5cbiAgICBjb25zdCBsYXlvdXQgPSB0aGlzLl9fZ2V0T3JDcmVhdGVCaW5kR3JvdXBMYXlvdXQobGF5b3V0S2V5LCBsYXlvdXRFbnRyaWVzKTtcbiAgICB0aGlzLl9fYmluZEdyb3VwU3RvcmFnZUJ1ZmZlciA9IGdwdURldmljZS5jcmVhdGVCaW5kR3JvdXAoeyBsYXlvdXQsIGVudHJpZXMgfSk7XG4gICAgdGhpcy5fX2JpbmRHcm91cExheW91dFN0b3JhZ2VCdWZmZXIgPSBsYXlvdXQ7XG4gICAgdGhpcy5fX2JpbmRHcm91cExheW91dEtleVN0b3JhZ2VCdWZmZXIgPSBsYXlvdXRLZXk7XG4gICAgLy8gUmVuZGVyIGJ1bmRsZXMgcmVjb3JkZWQgYmVmb3JlIGJpbmQgdGhlIHByZXZpb3VzIGdyb3VwIDAsIHdob3NlIGJ1ZmZlcnMgbWF5IGhhdmUgYmVlbiBkZXN0cm95ZWQuXG4gICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKTtcbiAgICByZXR1cm4gdGhpcy5fX2JpbmRHcm91cFN0b3JhZ2VCdWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogQXBwZW5kcyBhIHRleHR1cmUgYmluZGluZyBhbmQgaXRzIHNhbXBsZXIgdG8gYF9fdGV4dHVyZVNhbXBsZXJCaW5kaW5nc2AuXG4gICAqL1xuICBwcml2YXRlIF9fcHVzaFRleHR1cmVTYW1wbGVyQmluZGluZyhcbiAgICBzbG90OiBudW1iZXIsXG4gICAgZGltZW5zaW9uOiBHUFVUZXh0dXJlVmlld0RpbWVuc2lvbixcbiAgICB2aXNpYmlsaXR5OiBudW1iZXIsXG4gICAgdmlldzogR1BVVGV4dHVyZVZpZXcsXG4gICAgc2FtcGxlcjogR1BVU2FtcGxlclxuICApIHtcbiAgICBjb25zdCBiaW5kaW5ncyA9IHRoaXMuX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzO1xuICAgIGNvbnN0IGkgPSBiaW5kaW5ncy5jb3VudCsrO1xuICAgIGJpbmRpbmdzLnNsb3RzW2ldID0gc2xvdDtcbiAgICBiaW5kaW5ncy5kaW1lbnNpb25zW2ldID0gZGltZW5zaW9uO1xuICAgIGJpbmRpbmdzLnZpc2liaWxpdGllc1tpXSA9IHZpc2liaWxpdHk7XG4gICAgYmluZGluZ3Mudmlld3NbaV0gPSB2aWV3O1xuICAgIGJpbmRpbmdzLnNhbXBsZXJzW2ldID0gc2FtcGxlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0cyB0aGUgdGV4dHVyZXMgYW5kIHNhbXBsZXJzIGJvdW5kIGJ5IGEgbWF0ZXJpYWwgaW50byBgX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzYC5cbiAgICogVGhlIElCTCBjdWJlIG1hcHMgY29tZSBmcm9tIHRoZSBtZXNoIHJlbmRlcmVyIGNvbXBvbmVudCwgbm90IGZyb20gdGhlIG1hdGVyaWFsLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2NvbGxlY3RUZXh0dXJlU2FtcGxlckJpbmRpbmdzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBkaWZmdXNlQ3ViZU1hcD86IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUsXG4gICAgc3BlY3VsYXJDdWJlTWFwPzogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSxcbiAgICBzaGVlbkN1YmVNYXA/OiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlXG4gICkge1xuICAgIHRoaXMuX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzLmNvdW50ID0gMDtcbiAgICBjb25zdCByZXNvdXJjZXMgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzO1xuICAgIGNvbnN0IHZpc2liaWxpdHkgPSBHUFVTaGFkZXJTdGFnZS5WRVJURVggfCBHUFVTaGFkZXJTdGFnZS5GUkFHTUVOVDtcbiAgICBjb25zdCBkdW1teVRleHR1cmVzID0gZW5naW5lLmR1bW15VGV4dHVyZXM7XG5cbiAgICBmb3IgKGNvbnN0IHZhbHVlIG9mIG1hdGVyaWFsLl9hdXRvVGV4dHVyZUZpZWxkVmFyaWFibGVzT25seS52YWx1ZXMoKSkge1xuICAgICAgY29uc3QgaW5mbyA9IHZhbHVlLmluZm87XG4gICAgICBpZiAoXG4gICAgICAgIGluZm8uc2VtYW50aWMgPT09ICdkaWZmdXNlRW52VGV4dHVyZScgfHxcbiAgICAgICAgaW5mby5zZW1hbnRpYyA9PT0gJ3NwZWN1bGFyRW52VGV4dHVyZScgfHxcbiAgICAgICAgaW5mby5zZW1hbnRpYyA9PT0gJ3NoZWVuRW52VGV4dHVyZSdcbiAgICAgICkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGlmICghQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBzbG90ID0gdmFsdWUudmFsdWVbMF07XG4gICAgICBjb25zdCB0ZXh0dXJlID0gdmFsdWUudmFsdWVbMV0gYXMgQWJzdHJhY3RUZXh0dXJlO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IHZhbHVlLnZhbHVlWzJdIGFzIFNhbXBsZXI7XG5cbiAgICAgIGxldCBkaW1lbnNpb246IEdQVVRleHR1cmVWaWV3RGltZW5zaW9uID0gJzJkJztcbiAgICAgIGlmICh0ZXh0dXJlIGluc3RhbmNlb2YgQ3ViZVRleHR1cmUgfHwgdGV4dHVyZSBpbnN0YW5jZW9mIFJlbmRlclRhcmdldFRleHR1cmVDdWJlKSB7XG4gICAgICAgIGRpbWVuc2lvbiA9ICdjdWJlJztcbiAgICAgIH0gZWxzZSBpZiAodGV4dHVyZSBpbnN0YW5jZW9mIFRleHR1cmVBcnJheSB8fCB0ZXh0dXJlIGluc3RhbmNlb2YgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXkpIHtcbiAgICAgICAgZGltZW5zaW9uID0gJzJkLWFycmF5JztcbiAgICAgIH1cblxuICAgICAgbGV0IGdwdVRleHR1cmVWaWV3ID0gcmVzb3VyY2VzLmdldCh0ZXh0dXJlLl90ZXh0dXJlVmlld1Jlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChncHVUZXh0dXJlVmlldyA9PSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGR1bW15VGV4dHVyZSA9XG4gICAgICAgICAgZGltZW5zaW9uID09PSAnY3ViZScgPyBkdW1teVRleHR1cmVzLmR1bW15QmxhY2tDdWJlVGV4dHVyZSA6IGR1bW15VGV4dHVyZXMuZHVtbXlXaGl0ZVRleHR1cmU7XG4gICAgICAgIGNvbnN0IGdwdVRleHR1cmUgPSByZXNvdXJjZXMuZ2V0KGR1bW15VGV4dHVyZS5fdGV4dHVyZVJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlO1xuICAgICAgICBncHVUZXh0dXJlVmlldyA9IHRoaXMuX19nZXREdW1teVRleHR1cmVWaWV3KGdwdVRleHR1cmUsIGRpbWVuc2lvbik7XG4gICAgICB9XG5cbiAgICAgIGlmICghc2FtcGxlci5jcmVhdGVkKSB7XG4gICAgICAgIHNhbXBsZXIuY3JlYXRlKCk7XG4gICAgICB9XG4gICAgICBjb25zdCBncHVTYW1wbGVyID0gcmVzb3VyY2VzLmdldChzYW1wbGVyLl9zYW1wbGVyUmVzb3VyY2VVaWQpIGFzIEdQVVNhbXBsZXI7XG4gICAgICB0aGlzLl9fcHVzaFRleHR1cmVTYW1wbGVyQmluZGluZyhzbG90LCBkaW1lbnNpb24sIHZpc2liaWxpdHksIGdwdVRleHR1cmVWaWV3LCBncHVTYW1wbGVyKTtcbiAgICB9XG5cbiAgICBjb25zdCBkdW1teUN1YmVUZXh0dXJlID0gZHVtbXlUZXh0dXJlcy5kdW1teUJsYWNrQ3ViZVRleHR1cmU7XG4gICAgY29uc3QgZHVtbXlDdWJlVGV4dHVyZVZpZXcgPSAoKTogR1BVVGV4dHVyZVZpZXcgPT5cbiAgICAgIHJlc291cmNlcy5nZXQoZHVtbXlDdWJlVGV4dHVyZS5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgY29uc3QgZHVtbXlDdWJlU2FtcGxlciA9ICgpOiBHUFVTYW1wbGVyID0+IHJlc291cmNlcy5nZXQoZHVtbXlDdWJlVGV4dHVyZS5fc2FtcGxlclJlc291cmNlVWlkKSBhcyBHUFVTYW1wbGVyO1xuXG4gICAgLy8gRGlmZnVzZSBJQkxcbiAgICBjb25zdCBkaWZmdXNlRW52VmFsdWUgPSBtYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5EaWZmdXNlRW52VGV4dHVyZS5zdHIpO1xuICAgIGlmIChJcy5leGlzdChkaWZmdXNlRW52VmFsdWUpKSB7XG4gICAgICBjb25zdCB2aWV3ID0gcmVzb3VyY2VzLmdldChJcy5leGlzdChkaWZmdXNlQ3ViZU1hcCkgPyBkaWZmdXNlQ3ViZU1hcC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCA6IC0xKSBhc1xuICAgICAgICB8IEdQVVRleHR1cmVWaWV3XG4gICAgICAgIHwgdW5kZWZpbmVkO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IHJlc291cmNlcy5nZXQoSXMuZXhpc3QoZGlmZnVzZUN1YmVNYXApID8gZGlmZnVzZUN1YmVNYXAuX3NhbXBsZXJSZXNvdXJjZVVpZCA6IC0xKSBhc1xuICAgICAgICB8IEdQVVNhbXBsZXJcbiAgICAgICAgfCB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fcHVzaFRleHR1cmVTYW1wbGVyQmluZGluZyhcbiAgICAgICAgZGlmZnVzZUVudlZhbHVlWzBdLFxuICAgICAgICAnY3ViZScsXG4gICAgICAgIHZpc2liaWxpdHksXG4gICAgICAgIHZpZXcgPz8gZHVtbXlDdWJlVGV4dHVyZVZpZXcoKSxcbiAgICAgICAgc2FtcGxlciA/PyBkdW1teUN1YmVTYW1wbGVyKClcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gU3BlY3VsYXIgSUJMXG4gICAgY29uc3Qgc3BlY3VsYXJFbnZWYWx1ZSA9IG1hdGVyaWFsLmdldFRleHR1cmVQYXJhbWV0ZXIoU2hhZGVyU2VtYW50aWNzLlNwZWN1bGFyRW52VGV4dHVyZS5zdHIpO1xuICAgIGlmIChJcy5leGlzdChzcGVjdWxhckVudlZhbHVlKSkge1xuICAgICAgY29uc3QgdmlldyA9IHJlc291cmNlcy5nZXQoSXMuZXhpc3Qoc3BlY3VsYXJDdWJlTWFwKSA/IHNwZWN1bGFyQ3ViZU1hcC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCA6IC0xKSBhc1xuICAgICAgICB8IEdQVVRleHR1cmVWaWV3XG4gICAgICAgIHwgdW5kZWZpbmVkO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IHJlc291cmNlcy5nZXQoSXMuZXhpc3Qoc3BlY3VsYXJDdWJlTWFwKSA/IHNwZWN1bGFyQ3ViZU1hcC5fc2FtcGxlclJlc291cmNlVWlkIDogLTEpIGFzXG4gICAgICAgIHwgR1BVU2FtcGxlclxuICAgICAgICB8IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX19wdXNoVGV4dHVyZVNhbXBsZXJCaW5kaW5nKFxuICAgICAgICBzcGVjdWxhckVudlZhbHVlWzBdLFxuICAgICAgICAnY3ViZScsXG4gICAgICAgIHZpc2liaWxpdHksXG4gICAgICAgIHZpZXcgPz8gZHVtbXlDdWJlVGV4dHVyZVZpZXcoKSxcbiAgICAgICAgc2FtcGxlciA/PyBkdW1teUN1YmVTYW1wbGVyKClcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gU2hlZW4gSUJMICh0aGUgc3BlY3VsYXIgY3ViZSBtYXAgaXMgdXNlZCB3aGVuIHRoZXJlIGlzIG5vIHNoZWVuIGN1YmUgbWFwKVxuICAgIGNvbnN0IHNoZWVuRW52VmFsdWUgPSBtYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5TaGVlbkVudlRleHR1cmUuc3RyKTtcbiAgICBpZiAoSXMuZXhpc3Qoc2hlZW5FbnZWYWx1ZSkpIHtcbiAgICAgIGNvbnN0IHNoZWVuU291cmNlID0gSXMuZXhpc3Qoc2hlZW5DdWJlTWFwKSA/IHNoZWVuQ3ViZU1hcCA6IHNwZWN1bGFyQ3ViZU1hcDtcbiAgICAgIGNvbnN0IHZpZXcgPSBJcy5leGlzdChzaGVlblNvdXJjZSlcbiAgICAgICAgPyAocmVzb3VyY2VzLmdldChzaGVlblNvdXJjZS5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQpXG4gICAgICAgIDogdW5kZWZpbmVkO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IElzLmV4aXN0KHNoZWVuU291cmNlKVxuICAgICAgICA/IChyZXNvdXJjZXMuZ2V0KHNoZWVuU291cmNlLl9zYW1wbGVyUmVzb3VyY2VVaWQpIGFzIEdQVVNhbXBsZXIgfCB1bmRlZmluZWQpXG4gICAgICAgIDogdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX3B1c2hUZXh0dXJlU2FtcGxlckJpbmRpbmcoXG4gICAgICAgIHNoZWVuRW52VmFsdWVbMF0sXG4gICAgICAgICdjdWJlJyxcbiAgICAgICAgR1BVU2hhZGVyU3RhZ2UuRlJBR01FTlQsXG4gICAgICAgIHZpZXcgPz8gZHVtbXlDdWJlVGV4dHVyZVZpZXcoKSxcbiAgICAgICAgc2FtcGxlciA/PyBkdW1teUN1YmVTYW1wbGVyKClcbiAgICAgICk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGJpbmQgZ3JvdXBzIGFuZCB0aGUgcGlwZWxpbmUgbGF5b3V0IGZvciBkcmF3aW5nIHdpdGggYSBtYXRlcmlhbC5cbiAgICpcbiAgICogVGhlIHRleHR1cmUgKGdyb3VwIDEpIGFuZCBzYW1wbGVyIChncm91cCAyKSBiaW5kIGdyb3VwcyBhcmUgbG9va2VkIHVwIGJ5IHRoZSByZXNvdXJjZXMgdGhleSBiaW5kLFxuICAgKiBzbyBtYXRlcmlhbHMgYmluZGluZyB0aGUgc2FtZSB0ZXh0dXJlcyBhbmQgc2FtcGxlcnMgc2hhcmUgdGhlbS4gVGhleSBkbyBub3QgZGVwZW5kIG9uIHRoZSByZW5kZXJcbiAgICogcGlwZWxpbmUsIHNvIGEgcGlwZWxpbmUgY2FuIGJlIHJlY3JlYXRlZCB3aXRob3V0IHJlY3JlYXRpbmcgYmluZCBncm91cHMgYW5kIHZpY2UgdmVyc2EuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0RHJhd0JpbmRHcm91cHMoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIGRpZmZ1c2VDdWJlTWFwPzogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSxcbiAgICBzcGVjdWxhckN1YmVNYXA/OiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlLFxuICAgIHNoZWVuQ3ViZU1hcD86IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmVcbiAgKTogRHJhd0JpbmRHcm91cHMge1xuICAgIGNvbnN0IHN0b3JhZ2UgPSB0aGlzLl9fZ2V0U3RvcmFnZUJpbmRHcm91cCgpO1xuICAgIHRoaXMuX19jb2xsZWN0VGV4dHVyZVNhbXBsZXJCaW5kaW5ncyhlbmdpbmUsIG1hdGVyaWFsLCBkaWZmdXNlQ3ViZU1hcCwgc3BlY3VsYXJDdWJlTWFwLCBzaGVlbkN1YmVNYXApO1xuXG4gICAgY29uc3QgYmluZGluZ3MgPSB0aGlzLl9fdGV4dHVyZVNhbXBsZXJCaW5kaW5ncztcbiAgICBsZXQgdGV4dHVyZUxheW91dEtleSA9ICd0ZXh0dXJlOic7XG4gICAgbGV0IHNhbXBsZXJMYXlvdXRLZXkgPSAnc2FtcGxlcjonO1xuICAgIGxldCB0ZXh0dXJlUmVzb3VyY2VLZXkgPSAnJztcbiAgICBsZXQgc2FtcGxlclJlc291cmNlS2V5ID0gJyc7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBiaW5kaW5ncy5jb3VudDsgaSsrKSB7XG4gICAgICB0ZXh0dXJlTGF5b3V0S2V5ICs9IGAke2JpbmRpbmdzLnNsb3RzW2ldfS8ke2JpbmRpbmdzLmRpbWVuc2lvbnNbaV19LyR7YmluZGluZ3MudmlzaWJpbGl0aWVzW2ldfSxgO1xuICAgICAgc2FtcGxlckxheW91dEtleSArPSBgJHtiaW5kaW5ncy5zbG90c1tpXX0vJHtiaW5kaW5ncy52aXNpYmlsaXRpZXNbaV19LGA7XG4gICAgICB0ZXh0dXJlUmVzb3VyY2VLZXkgKz0gYCR7dGhpcy5fX2dldEdwdU9iamVjdElkKGJpbmRpbmdzLnZpZXdzW2ldKX0sYDtcbiAgICAgIHNhbXBsZXJSZXNvdXJjZUtleSArPSBgJHt0aGlzLl9fZ2V0R3B1T2JqZWN0SWQoYmluZGluZ3Muc2FtcGxlcnNbaV0pfSxgO1xuICAgIH1cblxuICAgIGNvbnN0IHRleHR1cmVCaW5kR3JvdXBLZXkgPSBgJHt0ZXh0dXJlTGF5b3V0S2V5fXwke3RleHR1cmVSZXNvdXJjZUtleX1gO1xuICAgIGxldCB0ZXh0dXJlID0gdGhpcy5fX3RleHR1cmVCaW5kR3JvdXBDYWNoZS5nZXQodGV4dHVyZUJpbmRHcm91cEtleSk7XG4gICAgY29uc3QgdGV4dHVyZUxheW91dCA9IHRoaXMuX19nZXRUZXh0dXJlQmluZEdyb3VwTGF5b3V0KHRleHR1cmVMYXlvdXRLZXkpO1xuICAgIGlmICh0ZXh0dXJlID09IG51bGwpIHtcbiAgICAgIGNvbnN0IGVudHJpZXM6IEdQVUJpbmRHcm91cEVudHJ5W10gPSBbXTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYmluZGluZ3MuY291bnQ7IGkrKykge1xuICAgICAgICBlbnRyaWVzLnB1c2goeyBiaW5kaW5nOiBiaW5kaW5ncy5zbG90c1tpXSwgcmVzb3VyY2U6IGJpbmRpbmdzLnZpZXdzW2ldIH0pO1xuICAgICAgfVxuICAgICAgdGV4dHVyZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2UuY3JlYXRlQmluZEdyb3VwKHsgbGF5b3V0OiB0ZXh0dXJlTGF5b3V0LCBlbnRyaWVzIH0pO1xuICAgICAgdGhpcy5fX3RleHR1cmVCaW5kR3JvdXBDYWNoZS5zZXQodGV4dHVyZUJpbmRHcm91cEtleSwgdGV4dHVyZSk7XG4gICAgfVxuXG4gICAgY29uc3Qgc2FtcGxlckJpbmRHcm91cEtleSA9IGAke3NhbXBsZXJMYXlvdXRLZXl9fCR7c2FtcGxlclJlc291cmNlS2V5fWA7XG4gICAgbGV0IHNhbXBsZXIgPSB0aGlzLl9fc2FtcGxlckJpbmRHcm91cENhY2hlLmdldChzYW1wbGVyQmluZEdyb3VwS2V5KTtcbiAgICBjb25zdCBzYW1wbGVyTGF5b3V0ID0gdGhpcy5fX2dldFNhbXBsZXJCaW5kR3JvdXBMYXlvdXQoc2FtcGxlckxheW91dEtleSk7XG4gICAgaWYgKHNhbXBsZXIgPT0gbnVsbCkge1xuICAgICAgY29uc3QgZW50cmllczogR1BVQmluZEdyb3VwRW50cnlbXSA9IFtdO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBiaW5kaW5ncy5jb3VudDsgaSsrKSB7XG4gICAgICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IGJpbmRpbmdzLnNsb3RzW2ldLCByZXNvdXJjZTogYmluZGluZ3Muc2FtcGxlcnNbaV0gfSk7XG4gICAgICB9XG4gICAgICBzYW1wbGVyID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5jcmVhdGVCaW5kR3JvdXAoeyBsYXlvdXQ6IHNhbXBsZXJMYXlvdXQsIGVudHJpZXMgfSk7XG4gICAgICB0aGlzLl9fc2FtcGxlckJpbmRHcm91cENhY2hlLnNldChzYW1wbGVyQmluZEdyb3VwS2V5LCBzYW1wbGVyKTtcbiAgICB9XG5cbiAgICBjb25zdCBwaXBlbGluZUxheW91dEtleSA9IGAke3RoaXMuX19iaW5kR3JvdXBMYXlvdXRLZXlTdG9yYWdlQnVmZmVyfSMke3RleHR1cmVMYXlvdXRLZXl9IyR7c2FtcGxlckxheW91dEtleX1gO1xuICAgIGxldCBwaXBlbGluZUxheW91dCA9IHRoaXMuX19waXBlbGluZUxheW91dENhY2hlLmdldChwaXBlbGluZUxheW91dEtleSk7XG4gICAgaWYgKHBpcGVsaW5lTGF5b3V0ID09IG51bGwpIHtcbiAgICAgIHBpcGVsaW5lTGF5b3V0ID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5jcmVhdGVQaXBlbGluZUxheW91dCh7XG4gICAgICAgIGJpbmRHcm91cExheW91dHM6IFtcbiAgICAgICAgICB0aGlzLl9fYmluZEdyb3VwTGF5b3V0U3RvcmFnZUJ1ZmZlciEsXG4gICAgICAgICAgdGV4dHVyZUxheW91dCxcbiAgICAgICAgICBzYW1wbGVyTGF5b3V0LFxuICAgICAgICAgIHRoaXMuX19iaW5kR3JvdXBMYXlvdXRVbmlmb3JtRHJhd1BhcmFtZXRlcnMhLFxuICAgICAgICBdLFxuICAgICAgfSk7XG4gICAgICB0aGlzLl9fcGlwZWxpbmVMYXlvdXRDYWNoZS5zZXQocGlwZWxpbmVMYXlvdXRLZXksIHBpcGVsaW5lTGF5b3V0KTtcbiAgICB9XG5cbiAgICBsZXQgcmVzdWx0ID0gdGhpcy5fX2RyYXdCaW5kR3JvdXBzO1xuICAgIGlmIChyZXN1bHQgPT0gbnVsbCkge1xuICAgICAgcmVzdWx0ID0geyBzdG9yYWdlLCB0ZXh0dXJlLCBzYW1wbGVyLCBwaXBlbGluZUxheW91dCwgcGlwZWxpbmVMYXlvdXRLZXkgfTtcbiAgICAgIHRoaXMuX19kcmF3QmluZEdyb3VwcyA9IHJlc3VsdDtcbiAgICB9IGVsc2Uge1xuICAgICAgcmVzdWx0LnN0b3JhZ2UgPSBzdG9yYWdlO1xuICAgICAgcmVzdWx0LnRleHR1cmUgPSB0ZXh0dXJlO1xuICAgICAgcmVzdWx0LnNhbXBsZXIgPSBzYW1wbGVyO1xuICAgICAgcmVzdWx0LnBpcGVsaW5lTGF5b3V0ID0gcGlwZWxpbmVMYXlvdXQ7XG4gICAgICByZXN1bHQucGlwZWxpbmVMYXlvdXRLZXkgPSBwaXBlbGluZUxheW91dEtleTtcbiAgICB9XG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRUZXh0dXJlQmluZEdyb3VwTGF5b3V0KGxheW91dEtleTogc3RyaW5nKTogR1BVQmluZEdyb3VwTGF5b3V0IHtcbiAgICBjb25zdCBjYWNoZWQgPSB0aGlzLl9fYmluZEdyb3VwTGF5b3V0Q2FjaGUuZ2V0KGxheW91dEtleSk7XG4gICAgaWYgKGNhY2hlZCAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gY2FjaGVkO1xuICAgIH1cbiAgICBjb25zdCBiaW5kaW5ncyA9IHRoaXMuX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzO1xuICAgIGNvbnN0IGVudHJpZXM6IEdQVUJpbmRHcm91cExheW91dEVudHJ5W10gPSBbXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJpbmRpbmdzLmNvdW50OyBpKyspIHtcbiAgICAgIGVudHJpZXMucHVzaCh7XG4gICAgICAgIGJpbmRpbmc6IGJpbmRpbmdzLnNsb3RzW2ldLFxuICAgICAgICB0ZXh0dXJlOiB7IHZpZXdEaW1lbnNpb246IGJpbmRpbmdzLmRpbWVuc2lvbnNbaV0gfSxcbiAgICAgICAgdmlzaWJpbGl0eTogYmluZGluZ3MudmlzaWJpbGl0aWVzW2ldLFxuICAgICAgfSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZ2V0T3JDcmVhdGVCaW5kR3JvdXBMYXlvdXQobGF5b3V0S2V5LCBlbnRyaWVzKTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRTYW1wbGVyQmluZEdyb3VwTGF5b3V0KGxheW91dEtleTogc3RyaW5nKTogR1BVQmluZEdyb3VwTGF5b3V0IHtcbiAgICBjb25zdCBjYWNoZWQgPSB0aGlzLl9fYmluZEdyb3VwTGF5b3V0Q2FjaGUuZ2V0KGxheW91dEtleSk7XG4gICAgaWYgKGNhY2hlZCAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gY2FjaGVkO1xuICAgIH1cbiAgICBjb25zdCBiaW5kaW5ncyA9IHRoaXMuX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzO1xuICAgIGNvbnN0IGVudHJpZXM6IEdQVUJpbmRHcm91cExheW91dEVudHJ5W10gPSBbXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJpbmRpbmdzLmNvdW50OyBpKyspIHtcbiAgICAgIGVudHJpZXMucHVzaCh7XG4gICAgICAgIGJpbmRpbmc6IGJpbmRpbmdzLnNsb3RzW2ldLFxuICAgICAgICBzYW1wbGVyOiB7IHR5cGU6ICdmaWx0ZXJpbmcnIH0sXG4gICAgICAgIHZpc2liaWxpdHk6IGJpbmRpbmdzLnZpc2liaWxpdGllc1tpXSxcbiAgICAgIH0pO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2dldE9yQ3JlYXRlQmluZEdyb3VwTGF5b3V0KGxheW91dEtleSwgZW50cmllcyk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgVGV4dHVyZVxuICAgKiBAcGFyYW0gaW1hZ2VEYXRhXG4gICAqIEBwYXJhbSBwYXJhbTFcbiAgICogQHJldHVybnNcbiAgICovXG4gIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tSFRNTEltYWdlRWxlbWVudChcbiAgICBpbWFnZURhdGE6IEhUTUxJbWFnZUVsZW1lbnQsXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gICAgfVxuICApOiBQcm9taXNlPFdlYkdQVVJlc291cmNlSGFuZGxlPiB7XG4gICAgaW1hZ2VEYXRhLmNyb3NzT3JpZ2luID0gJ0Fub255bW91cyc7XG5cbiAgICAvLyBXYWl0IGZvciB0aGUgaW1hZ2UgdG8gYmUgZnVsbHkgbG9hZGVkIGlmIGl0J3Mgbm90IGFscmVhZHlcbiAgICBpZiAoIWltYWdlRGF0YS5jb21wbGV0ZSB8fCBpbWFnZURhdGEubmF0dXJhbFdpZHRoID09PSAwKSB7XG4gICAgICBhd2FpdCBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gICAgICAgIGltYWdlRGF0YS5vbmxvYWQgPSAoKSA9PiByZXNvbHZlKCk7XG4gICAgICAgIGltYWdlRGF0YS5vbmVycm9yID0gKCkgPT4gcmVqZWN0KG5ldyBFcnJvcignRmFpbGVkIHRvIGxvYWQgaW1hZ2UnKSk7XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICAvLyBFbnN1cmUgdGhlIGltYWdlIGlzIGZ1bGx5IGRlY29kZWQgYmVmb3JlIGNyZWF0aW5nIFdlYkdQVSB0ZXh0dXJlXG4gICAgLy8gSFRNTEltYWdlRWxlbWVudCBtYXkgbm90IGJlIHJlYWR5IGZvciBjb3B5RXh0ZXJuYWxJbWFnZVRvVGV4dHVyZVxuICAgIGF3YWl0IGltYWdlRGF0YS5kZWNvZGUoKTtcblxuICAgIC8vIFVzaW5nIGNyZWF0ZUltYWdlQml0bWFwIGVuc3VyZXMgdGhlIGltYWdlIGlzIHByb3Blcmx5IHByZXBhcmVkIGZvciBXZWJHUFVcbiAgICBjb25zdCBpbWFnZUJpdG1hcCA9IGF3YWl0IGNyZWF0ZUltYWdlQml0bWFwKGltYWdlRGF0YSk7XG5cbiAgICBjb25zdCB0ZXh0dXJlSGFuZGxlID0gYXdhaXQgdGhpcy5fX2NyZWF0ZVRleHR1cmVJbm5lcih3aWR0aCwgaGVpZ2h0LCBpbnRlcm5hbEZvcm1hdCwgZ2VuZXJhdGVNaXBtYXAsIGltYWdlQml0bWFwKTtcblxuICAgIHJldHVybiB0ZXh0dXJlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBDb21wcmVzc2VkVGV4dHVyZUZyb21CYXNpc1xuICAgKiBAcGFyYW0gYmFzaXNGaWxlXG4gICAqIEByZXR1cm5zXG4gICAqL1xuICBjcmVhdGVDb21wcmVzc2VkVGV4dHVyZUZyb21CYXNpcyhiYXNpc0ZpbGU6IEJhc2lzRmlsZSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICBsZXQgYmFzaXNDb21wcmVzc2lvblR5cGU6IEJhc2lzQ29tcHJlc3Npb25UeXBlRW51bTtcbiAgICBsZXQgY29tcHJlc3Npb25UeXBlOiBHUFVUZXh0dXJlRm9ybWF0IHwgdW5kZWZpbmVkO1xuICAgIGNvbnN0IG1pcG1hcERlcHRoID0gYmFzaXNGaWxlLmdldE51bUxldmVscygwKTtcbiAgICBjb25zdCB3aWR0aCA9IGJhc2lzRmlsZS5nZXRJbWFnZVdpZHRoKDAsIDApO1xuICAgIGNvbnN0IGhlaWdodCA9IGJhc2lzRmlsZS5nZXRJbWFnZUhlaWdodCgwLCAwKTtcblxuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgZ3B1QWRhcHRlciA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVBZGFwdGVyO1xuXG4gICAgLy8gXHUzMEM3XHUzMEQwXHUzMEMzXHUzMEIwXHU2MEM1XHU1ODMxXHVGRjFBXHUzMEI1XHUzMEREXHUzMEZDXHUzMEM4XHUzMDU1XHUzMDhDXHUzMDY2XHUzMDQ0XHUzMDhCXHU1NzI3XHU3RTJFXHUzMEQ1XHUzMEE5XHUzMEZDXHUzMERFXHUzMEMzXHUzMEM4XHUzMDkyXHU3OEJBXHU4QThEXG4gICAgY29uc3QgczN0YyA9IGdwdUFkYXB0ZXIuZmVhdHVyZXMuaGFzKCd0ZXh0dXJlLWNvbXByZXNzaW9uLWJjJyk7XG4gICAgY29uc3QgZXRjMiA9IGdwdUFkYXB0ZXIuZmVhdHVyZXMuaGFzKCd0ZXh0dXJlLWNvbXByZXNzaW9uLWV0YzInKTtcbiAgICBjb25zdCBhc3RjID0gZ3B1QWRhcHRlci5mZWF0dXJlcy5oYXMoJ3RleHR1cmUtY29tcHJlc3Npb24tYXN0YycpO1xuXG4gICAgaWYgKHMzdGMpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuQkMzO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gJ2JjMy1yZ2JhLXVub3JtJztcbiAgICB9IGVsc2UgaWYgKGV0YzIpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuRVRDMjtcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9ICdldGMyLXJnYmE4dW5vcm0nO1xuICAgIH0gZWxzZSBpZiAoYXN0Yykge1xuICAgICAgYmFzaXNDb21wcmVzc2lvblR5cGUgPSBCYXNpc0NvbXByZXNzaW9uVHlwZS5BU1RDO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gJ2FzdGMtNHg0LXVub3JtJztcbiAgICB9XG5cbiAgICBpZiAoIWNvbXByZXNzaW9uVHlwZSkge1xuICAgICAgY29uc29sZS53YXJuKCdObyBzdXBwb3J0ZWQgY29tcHJlc3Npb24gZm9ybWF0IGZvdW5kLCBmYWxsaW5nIGJhY2sgdG8gdW5jb21wcmVzc2VkJyk7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vIHN1cHBvcnRlZCBjb21wcmVzc2lvbiBmb3JtYXQgZm91bmQnKTtcbiAgICB9XG5cbiAgICBjb25zdCB0ZXh0dXJlRGVzY3JpcHRvcjogR1BVVGV4dHVyZURlc2NyaXB0b3IgPSB7XG4gICAgICBzaXplOiBbd2lkdGgsIGhlaWdodCwgMV0sXG4gICAgICBmb3JtYXQ6IGNvbXByZXNzaW9uVHlwZSxcbiAgICAgIG1pcExldmVsQ291bnQ6IG1pcG1hcERlcHRoLFxuICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5URVhUVVJFX0JJTkRJTkcgfCBHUFVUZXh0dXJlVXNhZ2UuQ09QWV9EU1QsXG4gICAgfTtcblxuICAgIGNvbnN0IGdwdVRleHR1cmUgPSBncHVEZXZpY2UuY3JlYXRlVGV4dHVyZSh0ZXh0dXJlRGVzY3JpcHRvcik7XG5cbiAgICAvLyBSZXRyaWV2ZSBibG9jayBpbmZvcm1hdGlvbiBmb3IgdGhlIGNvbXByZXNzZWQgZm9ybWF0XG4gICAgbGV0IGJsb2NrSW5mbyA9IHsgYnl0ZVNpemU6IDE2LCB3aWR0aDogNCwgaGVpZ2h0OiA0IH07IC8vIFx1MzBDN1x1MzBENVx1MzBBOVx1MzBFQlx1MzBDOFx1NTAyNFxuICAgIGlmIChjb21wcmVzc2lvblR5cGUgPT09ICdiYzEtcmdiYS11bm9ybScpIHtcbiAgICAgIGJsb2NrSW5mbyA9IHsgYnl0ZVNpemU6IDgsIHdpZHRoOiA0LCBoZWlnaHQ6IDQgfTtcbiAgICB9IGVsc2UgaWYgKGNvbXByZXNzaW9uVHlwZSA9PT0gJ2JjMy1yZ2JhLXVub3JtJyB8fCBjb21wcmVzc2lvblR5cGUgPT09ICdhc3RjLTR4NC11bm9ybScpIHtcbiAgICAgIGJsb2NrSW5mbyA9IHsgYnl0ZVNpemU6IDE2LCB3aWR0aDogNCwgaGVpZ2h0OiA0IH07XG4gICAgfSBlbHNlIGlmIChjb21wcmVzc2lvblR5cGUgPT09ICdldGMyLXJnYmE4dW5vcm0nKSB7XG4gICAgICBibG9ja0luZm8gPSB7IGJ5dGVTaXplOiAxNiwgd2lkdGg6IDQsIGhlaWdodDogNCB9O1xuICAgIH0gZWxzZSBpZiAoY29tcHJlc3Npb25UeXBlID09PSAnZXRjMi1yZ2I4dW5vcm0nKSB7XG4gICAgICBibG9ja0luZm8gPSB7IGJ5dGVTaXplOiA4LCB3aWR0aDogNCwgaGVpZ2h0OiA0IH07XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtaXBtYXBEZXB0aDsgaSsrKSB7XG4gICAgICBjb25zdCBtaXBXaWR0aCA9IGJhc2lzRmlsZS5nZXRJbWFnZVdpZHRoKDAsIGkpO1xuICAgICAgY29uc3QgbWlwSGVpZ2h0ID0gYmFzaXNGaWxlLmdldEltYWdlSGVpZ2h0KDAsIGkpO1xuICAgICAgY29uc3QgdGV4dHVyZVNvdXJjZSA9IHRoaXMuZGVjb2RlQmFzaXNJbWFnZShiYXNpc0ZpbGUsIGJhc2lzQ29tcHJlc3Npb25UeXBlISwgMCwgaSk7XG5cbiAgICAgIC8vIENhbGN1bGF0ZSB0aGUgbnVtYmVyIG9mIGJsb2NrcyBmb3IgdGhlIGNvbXByZXNzZWQgdGV4dHVyZSAobWluaW11bSAxIGJsb2NrKVxuICAgICAgY29uc3QgYmxvY2tzV2lkZSA9IE1hdGgubWF4KDEsIE1hdGguY2VpbChtaXBXaWR0aCAvIGJsb2NrSW5mby53aWR0aCkpO1xuICAgICAgY29uc3QgYmxvY2tzSGlnaCA9IE1hdGgubWF4KDEsIE1hdGguY2VpbChtaXBIZWlnaHQgLyBibG9ja0luZm8uaGVpZ2h0KSk7XG5cbiAgICAgIC8vIEZvciBjb21wcmVzc2VkIHRleHR1cmVzIGluIFdlYkdQVSwgYnl0ZXNQZXJSb3cgbXVzdCBiZSBhIG11bHRpcGxlIG9mIDI1NiBieXRlc1xuICAgICAgY29uc3QgdW5hbGlnbmVkQnl0ZXNQZXJSb3cgPSBibG9ja3NXaWRlICogYmxvY2tJbmZvLmJ5dGVTaXplO1xuICAgICAgY29uc3QgYnl0ZXNQZXJSb3cgPSBNYXRoLmNlaWwodW5hbGlnbmVkQnl0ZXNQZXJSb3cgLyAyNTYpICogMjU2O1xuXG4gICAgICAvLyBDaGVjayBpZiBkYXRhIG5lZWRzIHRvIGJlIHBhZGRlZFxuICAgICAgbGV0IGNvbXByZXNzZWRUZXh0dXJlRGF0YTogVWludDhBcnJheTtcbiAgICAgIGNvbnN0IGV4cGVjdGVkRGF0YVNpemUgPSBieXRlc1BlclJvdyAqIGJsb2Nrc0hpZ2g7XG5cbiAgICAgIGlmIChieXRlc1BlclJvdyAhPT0gdW5hbGlnbmVkQnl0ZXNQZXJSb3cgfHwgdGV4dHVyZVNvdXJjZS5sZW5ndGggPCBleHBlY3RlZERhdGFTaXplKSB7XG4gICAgICAgIC8vIElmIHBhZGRpbmcgaXMgbmVlZGVkIG9yIHRoZSBhY3R1YWwgZGF0YSBzaXplIGlzIHNtYWxsZXIgdGhhbiBleHBlY3RlZFxuICAgICAgICBjb25zdCBwYWRkZWREYXRhID0gbmV3IFVpbnQ4QXJyYXkoZXhwZWN0ZWREYXRhU2l6ZSk7XG5cbiAgICAgICAgaWYgKHRleHR1cmVTb3VyY2UubGVuZ3RoID4gMCkge1xuICAgICAgICAgIC8vIElmIGFjdHVhbCBkYXRhIGV4aXN0cywgY29weSBpdCByb3cgYnkgcm93XG4gICAgICAgICAgY29uc3QgYWN0dWFsUm93c0F2YWlsYWJsZSA9IE1hdGguZmxvb3IodGV4dHVyZVNvdXJjZS5sZW5ndGggLyB1bmFsaWduZWRCeXRlc1BlclJvdyk7XG4gICAgICAgICAgZm9yIChsZXQgcm93ID0gMDsgcm93IDwgTWF0aC5taW4oYmxvY2tzSGlnaCwgYWN0dWFsUm93c0F2YWlsYWJsZSk7IHJvdysrKSB7XG4gICAgICAgICAgICBjb25zdCBzcmNPZmZzZXQgPSByb3cgKiB1bmFsaWduZWRCeXRlc1BlclJvdztcbiAgICAgICAgICAgIGNvbnN0IGRzdE9mZnNldCA9IHJvdyAqIGJ5dGVzUGVyUm93O1xuICAgICAgICAgICAgY29uc3QgY29weUxlbmd0aCA9IE1hdGgubWluKHVuYWxpZ25lZEJ5dGVzUGVyUm93LCB0ZXh0dXJlU291cmNlLmxlbmd0aCAtIHNyY09mZnNldCk7XG4gICAgICAgICAgICBpZiAoY29weUxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgICAgcGFkZGVkRGF0YS5zZXQodGV4dHVyZVNvdXJjZS5zdWJhcnJheShzcmNPZmZzZXQsIHNyY09mZnNldCArIGNvcHlMZW5ndGgpLCBkc3RPZmZzZXQpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBjb21wcmVzc2VkVGV4dHVyZURhdGEgPSBwYWRkZWREYXRhO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29tcHJlc3NlZFRleHR1cmVEYXRhID0gdGV4dHVyZVNvdXJjZTtcbiAgICAgIH1cblxuICAgICAgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9fYXNzZXJ0QXJyYXlCdWZmZXJWaWV3KGNvbXByZXNzZWRUZXh0dXJlRGF0YSk7XG4gICAgICBncHVEZXZpY2UucXVldWUud3JpdGVUZXh0dXJlKFxuICAgICAgICB7XG4gICAgICAgICAgdGV4dHVyZTogZ3B1VGV4dHVyZSxcbiAgICAgICAgICBtaXBMZXZlbDogaSxcbiAgICAgICAgfSxcbiAgICAgICAgY29tcHJlc3NlZFRleHR1cmVEYXRhLFxuICAgICAgICB7XG4gICAgICAgICAgb2Zmc2V0OiAwLFxuICAgICAgICAgIGJ5dGVzUGVyUm93LFxuICAgICAgICAgIHJvd3NQZXJJbWFnZTogYmxvY2tzSGlnaCxcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIHdpZHRoOiBNYXRoLmNlaWwobWlwV2lkdGggLyBibG9ja0luZm8ud2lkdGgpICogYmxvY2tJbmZvLndpZHRoLFxuICAgICAgICAgIGhlaWdodDogTWF0aC5jZWlsKG1pcEhlaWdodCAvIGJsb2NrSW5mby5oZWlnaHQpICogYmxvY2tJbmZvLmhlaWdodCxcbiAgICAgICAgfVxuICAgICAgKTtcbiAgICB9XG5cbiAgICBjb25zdCB0ZXh0dXJlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UoZ3B1VGV4dHVyZSk7XG4gICAgcmV0dXJuIHRleHR1cmVIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogZGVjb2RlIHRoZSBCYXNpc0ltYWdlXG4gICAqIEBwYXJhbSBiYXNpc0ZpbGVcbiAgICogQHBhcmFtIGJhc2lzQ29tcHJlc3Npb25UeXBlXG4gICAqIEBwYXJhbSBpbWFnZUluZGV4XG4gICAqIEBwYXJhbSBsZXZlbEluZGV4XG4gICAqIEByZXR1cm5zXG4gICAqL1xuICBwcml2YXRlIGRlY29kZUJhc2lzSW1hZ2UoXG4gICAgYmFzaXNGaWxlOiBCYXNpc0ZpbGUsXG4gICAgYmFzaXNDb21wcmVzc2lvblR5cGU6IEJhc2lzQ29tcHJlc3Npb25UeXBlRW51bSxcbiAgICBpbWFnZUluZGV4OiBJbmRleCxcbiAgICBsZXZlbEluZGV4OiBJbmRleFxuICApIHtcbiAgICBjb25zdCBleHRyYWN0U2l6ZSA9IGJhc2lzRmlsZS5nZXRJbWFnZVRyYW5zY29kZWRTaXplSW5CeXRlcyhpbWFnZUluZGV4LCBsZXZlbEluZGV4LCBiYXNpc0NvbXByZXNzaW9uVHlwZSEuaW5kZXgpO1xuICAgIGNvbnN0IHRleHR1cmVTb3VyY2UgPSBuZXcgVWludDhBcnJheShleHRyYWN0U2l6ZSk7XG4gICAgaWYgKCFiYXNpc0ZpbGUudHJhbnNjb2RlSW1hZ2UodGV4dHVyZVNvdXJjZSwgaW1hZ2VJbmRleCwgbGV2ZWxJbmRleCwgYmFzaXNDb21wcmVzc2lvblR5cGUhLmluZGV4LCAwLCAwKSkge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ2ZhaWxlZCB0byB0cmFuc2NvZGUgdGhlIGltYWdlLicpO1xuICAgIH1cbiAgICByZXR1cm4gdGV4dHVyZVNvdXJjZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgYW5kIGJpbmQgY29tcHJlc3NlZCB0ZXh0dXJlIG9iamVjdFxuICAgKiBAcGFyYW0gdGV4dHVyZURhdGFBcnJheSB0cmFuc2NvZGVkIHRleHR1cmUgZGF0YSBmb3IgZWFjaCBtaXBtYXBzKGxldmVscylcbiAgICogQHBhcmFtIGNvbXByZXNzaW9uVGV4dHVyZVR5cGVcbiAgICovXG4gIGFzeW5jIGNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlKFxuICAgIHRleHR1cmVEYXRhQXJyYXk6IFRleHR1cmVEYXRhW10sXG4gICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZTogQ29tcHJlc3Npb25UZXh0dXJlVHlwZUVudW1cbiAgKTogUHJvbWlzZTxXZWJHUFVSZXNvdXJjZUhhbmRsZT4ge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgYmxvY2tJbmZvID0gY29tcHJlc3Npb25UZXh0dXJlVHlwZS5ibG9ja0luZm8gfHwgeyBieXRlU2l6ZTogNCwgd2lkdGg6IDEsIGhlaWdodDogMSB9O1xuXG4gICAgY29uc3QgdGV4dHVyZURhdGFMZXZlbDAgPSB0ZXh0dXJlRGF0YUFycmF5WzBdO1xuXG4gICAgY29uc3QgdGV4dHVyZURlc2NyaXB0b3I6IEdQVVRleHR1cmVEZXNjcmlwdG9yID0ge1xuICAgICAgc2l6ZTogW1xuICAgICAgICBNYXRoLmNlaWwodGV4dHVyZURhdGFMZXZlbDAud2lkdGggLyBibG9ja0luZm8ud2lkdGgpICogYmxvY2tJbmZvLndpZHRoLFxuICAgICAgICBNYXRoLmNlaWwodGV4dHVyZURhdGFMZXZlbDAuaGVpZ2h0IC8gYmxvY2tJbmZvLmhlaWdodCkgKiBibG9ja0luZm8uaGVpZ2h0LFxuICAgICAgICAxLFxuICAgICAgXSxcbiAgICAgIGZvcm1hdDogY29tcHJlc3Npb25UZXh0dXJlVHlwZS53ZWJncHUgYXMgR1BVVGV4dHVyZUZvcm1hdCxcbiAgICAgIG1pcExldmVsQ291bnQ6IHRleHR1cmVEYXRhQXJyYXkubGVuZ3RoLFxuICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5URVhUVVJFX0JJTkRJTkcgfCBHUFVUZXh0dXJlVXNhZ2UuQ09QWV9EU1QsXG4gICAgfTtcblxuICAgIGNvbnN0IHRleHR1cmUgPSBncHVEZXZpY2UuY3JlYXRlVGV4dHVyZSh0ZXh0dXJlRGVzY3JpcHRvcik7XG5cbiAgICBmb3IgKGxldCBsZXZlbCA9IDA7IGxldmVsIDwgdGV4dHVyZURhdGFBcnJheS5sZW5ndGg7IGxldmVsKyspIHtcbiAgICAgIGNvbnN0IHRleHR1cmVEYXRhID0gdGV4dHVyZURhdGFBcnJheVtsZXZlbF07XG4gICAgICBjb25zdCBtaXBXaWR0aCA9IHRleHR1cmVEYXRhLndpZHRoO1xuICAgICAgY29uc3QgbWlwSGVpZ2h0ID0gdGV4dHVyZURhdGEuaGVpZ2h0O1xuXG4gICAgICAvLyBDYWxjdWxhdGUgdGhlIG51bWJlciBvZiBibG9ja3MgZm9yIHRoZSBjb21wcmVzc2VkIHRleHR1cmUgKG1pbmltdW0gMSBibG9jaylcbiAgICAgIGNvbnN0IGJsb2Nrc1dpZGUgPSBNYXRoLm1heCgxLCBNYXRoLmNlaWwobWlwV2lkdGggLyBibG9ja0luZm8ud2lkdGgpKTtcbiAgICAgIGNvbnN0IGJsb2Nrc0hpZ2ggPSBNYXRoLm1heCgxLCBNYXRoLmNlaWwobWlwSGVpZ2h0IC8gYmxvY2tJbmZvLmhlaWdodCkpO1xuXG4gICAgICAvLyBGb3IgY29tcHJlc3NlZCB0ZXh0dXJlcyBpbiBXZWJHUFUsIGJ5dGVzUGVyUm93IG11c3QgYmUgYSBtdWx0aXBsZSBvZiAyNTYgYnl0ZXNcbiAgICAgIGNvbnN0IHVuYWxpZ25lZEJ5dGVzUGVyUm93ID0gYmxvY2tzV2lkZSAqIGJsb2NrSW5mby5ieXRlU2l6ZTtcbiAgICAgIGNvbnN0IGJ5dGVzUGVyUm93ID0gTWF0aC5jZWlsKHVuYWxpZ25lZEJ5dGVzUGVyUm93IC8gMjU2KSAqIDI1NjtcblxuICAgICAgLy8gUmV0cmlldmUgdGhlIGFwcHJvcHJpYXRlIFVpbnQ4QXJyYXkgZnJvbSBBcnJheUJ1ZmZlclZpZXdcbiAgICAgIGNvbnN0IG9yaWdpbmFsRGF0YSA9XG4gICAgICAgIHRleHR1cmVEYXRhLmJ1ZmZlciBpbnN0YW5jZW9mIFVpbnQ4QXJyYXlcbiAgICAgICAgICA/IHRleHR1cmVEYXRhLmJ1ZmZlclxuICAgICAgICAgIDogbmV3IFVpbnQ4QXJyYXkodGV4dHVyZURhdGEuYnVmZmVyLmJ1ZmZlciwgdGV4dHVyZURhdGEuYnVmZmVyLmJ5dGVPZmZzZXQsIHRleHR1cmVEYXRhLmJ1ZmZlci5ieXRlTGVuZ3RoKTtcblxuICAgICAgLy8gSWYgYnl0ZXNQZXJSb3cgaXMgbm90IGFsaWduZWQsIGRhdGEgbmVlZHMgdG8gYmUgcGFkZGVkXG4gICAgICBsZXQgY29tcHJlc3NlZFRleHR1cmVEYXRhOiBVaW50OEFycmF5O1xuICAgICAgY29uc3QgZXhwZWN0ZWREYXRhU2l6ZSA9IGJ5dGVzUGVyUm93ICogYmxvY2tzSGlnaDtcblxuICAgICAgaWYgKGJ5dGVzUGVyUm93ICE9PSB1bmFsaWduZWRCeXRlc1BlclJvdyB8fCBvcmlnaW5hbERhdGEubGVuZ3RoIDwgZXhwZWN0ZWREYXRhU2l6ZSkge1xuICAgICAgICAvLyBQYWRkaW5nIGlzIG5lZWRlZCwgb3IgdGhlIGFjdHVhbCBkYXRhIHNpemUgaXMgc21hbGxlciB0aGFuIGV4cGVjdGVkXG4gICAgICAgIGNvbnN0IHBhZGRlZERhdGEgPSBuZXcgVWludDhBcnJheShleHBlY3RlZERhdGFTaXplKTtcblxuICAgICAgICBpZiAob3JpZ2luYWxEYXRhLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAvLyBJZiB0aGVyZSBpcyBhY3R1YWwgZGF0YSwgY29weSBpdCByb3cgYnkgcm93XG4gICAgICAgICAgY29uc3QgYWN0dWFsUm93c0F2YWlsYWJsZSA9IE1hdGguZmxvb3Iob3JpZ2luYWxEYXRhLmxlbmd0aCAvIHVuYWxpZ25lZEJ5dGVzUGVyUm93KTtcbiAgICAgICAgICBmb3IgKGxldCByb3cgPSAwOyByb3cgPCBNYXRoLm1pbihibG9ja3NIaWdoLCBhY3R1YWxSb3dzQXZhaWxhYmxlKTsgcm93KyspIHtcbiAgICAgICAgICAgIGNvbnN0IHNyY09mZnNldCA9IHJvdyAqIHVuYWxpZ25lZEJ5dGVzUGVyUm93O1xuICAgICAgICAgICAgY29uc3QgZHN0T2Zmc2V0ID0gcm93ICogYnl0ZXNQZXJSb3c7XG4gICAgICAgICAgICBjb25zdCBjb3B5TGVuZ3RoID0gTWF0aC5taW4odW5hbGlnbmVkQnl0ZXNQZXJSb3csIG9yaWdpbmFsRGF0YS5sZW5ndGggLSBzcmNPZmZzZXQpO1xuICAgICAgICAgICAgaWYgKGNvcHlMZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgIHBhZGRlZERhdGEuc2V0KG9yaWdpbmFsRGF0YS5zdWJhcnJheShzcmNPZmZzZXQsIHNyY09mZnNldCArIGNvcHlMZW5ndGgpLCBkc3RPZmZzZXQpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBjb21wcmVzc2VkVGV4dHVyZURhdGEgPSBwYWRkZWREYXRhO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29tcHJlc3NlZFRleHR1cmVEYXRhID0gb3JpZ2luYWxEYXRhO1xuICAgICAgfVxuXG4gICAgICBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX19hc3NlcnRBcnJheUJ1ZmZlclZpZXcoY29tcHJlc3NlZFRleHR1cmVEYXRhKTtcbiAgICAgIGdwdURldmljZS5xdWV1ZS53cml0ZVRleHR1cmUoXG4gICAgICAgIHtcbiAgICAgICAgICB0ZXh0dXJlLFxuICAgICAgICAgIG1pcExldmVsOiBsZXZlbCxcbiAgICAgICAgfSxcbiAgICAgICAgY29tcHJlc3NlZFRleHR1cmVEYXRhLFxuICAgICAgICB7XG4gICAgICAgICAgb2Zmc2V0OiAwLFxuICAgICAgICAgIGJ5dGVzUGVyUm93LFxuICAgICAgICAgIHJvd3NQZXJJbWFnZTogYmxvY2tzSGlnaCxcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIHdpZHRoOiBNYXRoLmNlaWwobWlwV2lkdGggLyBibG9ja0luZm8ud2lkdGgpICogYmxvY2tJbmZvLndpZHRoLFxuICAgICAgICAgIGhlaWdodDogTWF0aC5jZWlsKG1pcEhlaWdodCAvIGJsb2NrSW5mby5oZWlnaHQpICogYmxvY2tJbmZvLmhlaWdodCxcbiAgICAgICAgfVxuICAgICAgKTtcbiAgICB9XG5cbiAgICBhd2FpdCBncHVEZXZpY2UucXVldWUub25TdWJtaXR0ZWRXb3JrRG9uZSgpO1xuXG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuICAgIHJldHVybiB0ZXh0dXJlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIGFsbG9jYXRlIGEgVGV4dHVyZVxuICAgKiBAcGFyYW0gZm9ybWF0IC0gdGhlIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gd2lkdGggLSB0aGUgd2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIGhlaWdodCAtIHRoZSBoZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIG1pcG1hcENvdW50IC0gdGhlIG51bWJlciBvZiBtaXBtYXAgbGV2ZWxzXG4gICAqIEByZXR1cm5zIHRoZSBoYW5kbGUgb2YgdGhlIHRleHR1cmVcbiAgICovXG4gIGFsbG9jYXRlVGV4dHVyZSh7XG4gICAgZm9ybWF0LFxuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICBtaXBMZXZlbENvdW50LFxuICB9OiB7XG4gICAgZm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQ7XG4gIH0pOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcblxuICAgIGNvbnN0IHRleHR1cmVEZXNjcmlwdG9yOiBHUFVUZXh0dXJlRGVzY3JpcHRvciA9IHtcbiAgICAgIHNpemU6IFt3aWR0aCwgaGVpZ2h0LCAxXSxcbiAgICAgIG1pcExldmVsQ291bnQ6IG1pcExldmVsQ291bnQsXG4gICAgICBmb3JtYXQ6IGZvcm1hdC53ZWJncHUgYXMgR1BVVGV4dHVyZUZvcm1hdCxcbiAgICAgIHVzYWdlOiBHUFVUZXh0dXJlVXNhZ2UuVEVYVFVSRV9CSU5ESU5HIHwgR1BVVGV4dHVyZVVzYWdlLkNPUFlfRFNUIHwgR1BVVGV4dHVyZVVzYWdlLlJFTkRFUl9BVFRBQ0hNRU5ULFxuICAgIH07XG5cbiAgICBjb25zdCBncHVUZXh0dXJlID0gZ3B1RGV2aWNlLmNyZWF0ZVRleHR1cmUodGV4dHVyZURlc2NyaXB0b3IpO1xuXG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGdwdVRleHR1cmUpO1xuICAgIHJldHVybiB0ZXh0dXJlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWQgYW4gaW1hZ2UgdG8gYSBzcGVjaWZpYyBtaXAgbGV2ZWwgb2YgYSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBtaXBMZXZlbCAtIHRoZSBtaXAgbGV2ZWwgdG8gbG9hZCB0aGUgaW1hZ2UgdG9cbiAgICogQHBhcmFtIHRleHR1cmVVaWQgLSB0aGUgaGFuZGxlIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBmb3JtYXQgLSB0aGUgZm9ybWF0IG9mIHRoZSBpbWFnZVxuICAgKiBAcGFyYW0gdHlwZSAtIHRoZSB0eXBlIG9mIHRoZSBkYXRhXG4gICAqIEBwYXJhbSB4T2Zmc2V0IC0gdGhlIHggb2Zmc2V0IG9mIGNvcHkgcmVnaW9uXG4gICAqIEBwYXJhbSB5T2Zmc2V0IC0gdGhlIHkgb2Zmc2V0IG9mIGNvcHkgcmVnaW9uXG4gICAqIEBwYXJhbSB3aWR0aCAtIHRoZSB3aWR0aCBvZiB0aGUgaW1hZ2VcbiAgICogQHBhcmFtIGhlaWdodCAtIHRoZSBoZWlnaHQgb2YgdGhlIGltYWdlXG4gICAqIEBwYXJhbSBkYXRhIC0gdGhlIHR5cGVkYXJyYXkgZGF0YSBvZiB0aGUgaW1hZ2VcbiAgICovXG4gIGFzeW5jIGxvYWRJbWFnZVRvTWlwTGV2ZWxPZlRleHR1cmUyRCh7XG4gICAgbWlwTGV2ZWwsXG4gICAgdGV4dHVyZVVpZCxcbiAgICBmb3JtYXQsXG4gICAgdHlwZSxcbiAgICB4T2Zmc2V0LFxuICAgIHlPZmZzZXQsXG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIHJvd1NpemVCeVBpeGVsLFxuICAgIGRhdGEsXG4gIH06IHtcbiAgICBtaXBMZXZlbDogSW5kZXg7XG4gICAgdGV4dHVyZVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgICBmb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtO1xuICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgIHhPZmZzZXQ6IG51bWJlcjtcbiAgICB5T2Zmc2V0OiBudW1iZXI7XG4gICAgd2lkdGg6IG51bWJlcjtcbiAgICBoZWlnaHQ6IG51bWJlcjtcbiAgICByb3dTaXplQnlQaXhlbDogbnVtYmVyO1xuICAgIGRhdGE6IFR5cGVkQXJyYXk7XG4gIH0pIHtcbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0ZXh0dXJlVWlkKSBhcyBHUFVUZXh0dXJlO1xuICAgIGNvbnN0IHBpeGVsRm9ybWF0ID0gVGV4dHVyZUZvcm1hdC5nZXRQaXhlbEZvcm1hdEZyb21UZXh0dXJlRm9ybWF0KGZvcm1hdCk7XG4gICAgY29uc3QgY29tcG9zaXRpb25OdW0gPSBQaXhlbEZvcm1hdC5nZXRDb21wb3NpdGlvbk51bUZyb21QaXhlbEZvcm1hdChwaXhlbEZvcm1hdCk7XG5cbiAgICBjb25zdCBieXRlc1BlclJvdyA9IHJvd1NpemVCeVBpeGVsICogY29tcG9zaXRpb25OdW0gKiB0eXBlLmdldFNpemVJbkJ5dGVzKCk7XG5cbiAgICAvLyBBbGlnbiB0aGUgcm93IGRhdGEgc2l6ZSB0byBtdWx0aXBsZSBvZiAyNTYgYnl0ZXMgZHVlIHRvIHRoZSBXZWJHUFUgc3BlY1xuICAgIGNvbnN0IHBhZGRlZEJ5dGVzUGVyUm93ID0gTWF0aC5jZWlsKGJ5dGVzUGVyUm93IC8gMjU2KSAqIDI1NjtcblxuICAgIC8vIENvcHkgZGF0YSB0byBwYWRkZWQgYnVmZmVyXG4gICAgY29uc3QgcGFkZGVkRGF0YSA9IG5ldyBVaW50OEFycmF5KHBhZGRlZEJ5dGVzUGVyUm93ICogaGVpZ2h0KTtcbiAgICBmb3IgKGxldCByb3cgPSAwOyByb3cgPCBoZWlnaHQ7IHJvdysrKSB7XG4gICAgICBjb25zdCBzcmNPZmZzZXQgPSByb3cgKiBieXRlc1BlclJvdztcbiAgICAgIGNvbnN0IGRzdE9mZnNldCA9IHJvdyAqIHBhZGRlZEJ5dGVzUGVyUm93O1xuICAgICAgcGFkZGVkRGF0YS5zZXQobmV3IFVpbnQ4QXJyYXkoZGF0YS5idWZmZXIsIHNyY09mZnNldCwgYnl0ZXNQZXJSb3cpLCBkc3RPZmZzZXQpO1xuICAgIH1cblxuICAgIC8vIFx1MzBEMFx1MzBDM1x1MzBENVx1MzBBMVx1MzA2RVx1NEY1Q1x1NjIxMFxuICAgIGNvbnN0IGJ1ZmZlciA9IGdwdURldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgc2l6ZTogcGFkZGVkRGF0YS5ieXRlTGVuZ3RoLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLkNPUFlfU1JDLFxuICAgICAgbWFwcGVkQXRDcmVhdGlvbjogdHJ1ZSxcbiAgICB9KTtcblxuICAgIG5ldyBVaW50OEFycmF5KGJ1ZmZlci5nZXRNYXBwZWRSYW5nZSgpKS5zZXQocGFkZGVkRGF0YSk7XG4gICAgYnVmZmVyLnVubWFwKCk7XG5cbiAgICBjb25zdCBjb21tYW5kRW5jb2RlciA9IGdwdURldmljZS5jcmVhdGVDb21tYW5kRW5jb2RlcigpO1xuXG4gICAgY29tbWFuZEVuY29kZXIuY29weUJ1ZmZlclRvVGV4dHVyZShcbiAgICAgIHtcbiAgICAgICAgYnVmZmVyLFxuICAgICAgICBvZmZzZXQ6IDAsXG4gICAgICAgIGJ5dGVzUGVyUm93OiBwYWRkZWRCeXRlc1BlclJvdyxcbiAgICAgICAgcm93c1BlckltYWdlOiBoZWlnaHQsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICB0ZXh0dXJlLFxuICAgICAgICBtaXBMZXZlbCxcbiAgICAgICAgb3JpZ2luOiB7IHg6IHhPZmZzZXQsIHk6IHlPZmZzZXQsIHo6IDAgfSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHdpZHRoOiB3aWR0aCxcbiAgICAgICAgaGVpZ2h0OiBoZWlnaHQsXG4gICAgICAgIGRlcHRoT3JBcnJheUxheWVyczogMSxcbiAgICAgIH1cbiAgICApO1xuXG4gICAgY29uc3QgY29tbWFuZEJ1ZmZlciA9IGNvbW1hbmRFbmNvZGVyLmZpbmlzaCgpO1xuICAgIGdwdURldmljZS5xdWV1ZS5zdWJtaXQoW2NvbW1hbmRCdWZmZXJdKTtcblxuICAgIHRyeSB7XG4gICAgICBhd2FpdCBncHVEZXZpY2UucXVldWUub25TdWJtaXR0ZWRXb3JrRG9uZSgpO1xuICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKGUgYXMgc3RyaW5nKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIF9fY3JlYXRlVGV4dHVyZUlubmVyKFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXIsXG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtLFxuICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuLFxuICAgIGltYWdlRGF0YTogSW1hZ2VCaXRtYXBEYXRhXG4gICkge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgdGV4dHVyZURlc2NyaXB0b3I6IEdQVVRleHR1cmVEZXNjcmlwdG9yID0ge1xuICAgICAgc2l6ZTogW3dpZHRoLCBoZWlnaHQsIDFdLFxuICAgICAgZm9ybWF0OiBpbnRlcm5hbEZvcm1hdC53ZWJncHUgYXMgR1BVVGV4dHVyZUZvcm1hdCxcbiAgICAgIHVzYWdlOiBHUFVUZXh0dXJlVXNhZ2UuVEVYVFVSRV9CSU5ESU5HIHwgR1BVVGV4dHVyZVVzYWdlLkNPUFlfRFNUIHwgR1BVVGV4dHVyZVVzYWdlLlJFTkRFUl9BVFRBQ0hNRU5ULFxuICAgIH07XG5cbiAgICBpZiAoZ2VuZXJhdGVNaXBtYXApIHtcbiAgICAgIHRleHR1cmVEZXNjcmlwdG9yLm1pcExldmVsQ291bnQgPSBNYXRoLmZsb29yKE1hdGgubG9nMihNYXRoLm1heCh3aWR0aCwgaGVpZ2h0KSkpICsgMTtcbiAgICB9XG5cbiAgICBjb25zdCBncHVUZXh0dXJlID0gZ3B1RGV2aWNlLmNyZWF0ZVRleHR1cmUodGV4dHVyZURlc2NyaXB0b3IpO1xuXG4gICAgZ3B1RGV2aWNlLnF1ZXVlLmNvcHlFeHRlcm5hbEltYWdlVG9UZXh0dXJlKHsgc291cmNlOiBpbWFnZURhdGEgfSwgeyB0ZXh0dXJlOiBncHVUZXh0dXJlIH0sIFt3aWR0aCwgaGVpZ2h0XSk7XG5cbiAgICBpZiAoZ2VuZXJhdGVNaXBtYXApIHtcbiAgICAgIHRoaXMuZ2VuZXJhdGVNaXBtYXBzKGdwdVRleHR1cmUsIHRleHR1cmVEZXNjcmlwdG9yKTtcbiAgICB9XG5cbiAgICBhd2FpdCBncHVEZXZpY2UucXVldWUub25TdWJtaXR0ZWRXb3JrRG9uZSgpO1xuXG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGdwdVRleHR1cmUpO1xuICAgIHJldHVybiB0ZXh0dXJlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgdGhhdCBjYW4gYmUgdXNlZCBhcyBhIGNvbG9yIGF0dGFjaG1lbnQgaW4gZnJhbWVidWZmZXJzLlxuICAgKiBUaGlzIHRleHR1cmUgY2FuIGJlIHJlbmRlcmVkIHRvIGFuZCBhbHNvIHVzZWQgYXMgYSB0ZXh0dXJlIGlucHV0IGluIHNoYWRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIGZvciB0aGUgcmVuZGVyIHRhcmdldCB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZSBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmUgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBwYXJhbXMubWlwTGV2ZWxDb3VudCAtIE51bWJlciBvZiBtaXBtYXAgbGV2ZWxzIHRvIGNyZWF0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIFRleHR1cmUgZm9ybWF0IGZvciB0aGUgcmVuZGVyIHRhcmdldFxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgcmVuZGVyIHRhcmdldCB0ZXh0dXJlIHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlKHtcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgICBmb3JtYXQsXG4gIH06IHtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQ7XG4gICAgZm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgfSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IHRleHR1cmVEZXNjcmlwdG9yOiBHUFVUZXh0dXJlRGVzY3JpcHRvciA9IHtcbiAgICAgIHNpemU6IFt3aWR0aCwgaGVpZ2h0LCAxXSxcbiAgICAgIGZvcm1hdDogZm9ybWF0LndlYmdwdSBhcyBHUFVUZXh0dXJlRm9ybWF0LFxuICAgICAgbWlwTGV2ZWxDb3VudCxcbiAgICAgIHVzYWdlOlxuICAgICAgICBHUFVUZXh0dXJlVXNhZ2UuVEVYVFVSRV9CSU5ESU5HIHxcbiAgICAgICAgR1BVVGV4dHVyZVVzYWdlLkNPUFlfU1JDIHxcbiAgICAgICAgR1BVVGV4dHVyZVVzYWdlLkNPUFlfRFNUIHxcbiAgICAgICAgR1BVVGV4dHVyZVVzYWdlLlJFTkRFUl9BVFRBQ0hNRU5ULFxuICAgIH07XG5cbiAgICBjb25zdCBncHVUZXh0dXJlID0gZ3B1RGV2aWNlLmNyZWF0ZVRleHR1cmUodGV4dHVyZURlc2NyaXB0b3IpO1xuXG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGdwdVRleHR1cmUpO1xuXG4gICAgcmV0dXJuIHRleHR1cmVIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHJlbmRlciB0YXJnZXQgdGV4dHVyZSBhcnJheSB0aGF0IGNhbiBob2xkIG11bHRpcGxlIDJEIHRleHR1cmVzLlxuICAgKiBVc2VmdWwgZm9yIHRlY2huaXF1ZXMgbGlrZSBzaGFkb3cgbWFwcGluZyB3aXRoIG11bHRpcGxlIGxpZ2h0cyBvciBsYXllcmVkIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gZm9yIHRoZSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgYXJyYXlcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIGVhY2ggdGV4dHVyZSBsYXllciBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgZWFjaCB0ZXh0dXJlIGxheWVyIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuYXJyYXlMZW5ndGggLSBOdW1iZXIgb2YgdGV4dHVyZSBsYXllcnMgaW4gdGhlIGFycmF5XG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCByZW5kZXIgdGFyZ2V0IHRleHR1cmUgYXJyYXkgcmVzb3VyY2VcbiAgICovXG4gIGNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmVBcnJheSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIGludGVybmFsRm9ybWF0LFxuICAgIGFycmF5TGVuZ3RoLFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBhcnJheUxlbmd0aDogQ291bnQ7XG4gIH0pOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCB0ZXh0dXJlRGVzY3JpcHRvcjogR1BVVGV4dHVyZURlc2NyaXB0b3IgPSB7XG4gICAgICBkaW1lbnNpb246ICcyZCcsXG4gICAgICBzaXplOiBbd2lkdGgsIGhlaWdodCwgYXJyYXlMZW5ndGhdLFxuICAgICAgZm9ybWF0OiBpbnRlcm5hbEZvcm1hdC53ZWJncHUgYXMgR1BVVGV4dHVyZUZvcm1hdCxcbiAgICAgIG1pcExldmVsQ291bnQ6IDEsXG4gICAgICB1c2FnZTpcbiAgICAgICAgR1BVVGV4dHVyZVVzYWdlLlRFWFRVUkVfQklORElORyB8XG4gICAgICAgIEdQVVRleHR1cmVVc2FnZS5DT1BZX1NSQyB8XG4gICAgICAgIEdQVVRleHR1cmVVc2FnZS5DT1BZX0RTVCB8XG4gICAgICAgIEdQVVRleHR1cmVVc2FnZS5SRU5ERVJfQVRUQUNITUVOVCxcbiAgICB9O1xuXG4gICAgY29uc3QgZ3B1VGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHRleHR1cmVEZXNjcmlwdG9yKTtcblxuICAgIGNvbnN0IHRleHR1cmVIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShncHVUZXh0dXJlKTtcblxuICAgIHJldHVybiB0ZXh0dXJlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSByZW5kZXIgdGFyZ2V0IGN1YmUgdGV4dHVyZSBmb3IgZW52aXJvbm1lbnQgbWFwcGluZyBvciBvbW5pZGlyZWN0aW9uYWwgc2hhZG93IG1hcHBpbmcuXG4gICAqIFRoaXMgY3JlYXRlcyBhIGN1YmUgdGV4dHVyZSB3aXRoIDYgZmFjZXMgdGhhdCBjYW4gYmUgcmVuZGVyZWQgdG8uXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIGZvciB0aGUgcmVuZGVyIHRhcmdldCBjdWJlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIGVhY2ggY3ViZSBmYWNlIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiBlYWNoIGN1YmUgZmFjZSBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5taXBMZXZlbENvdW50IC0gTnVtYmVyIG9mIG1pcG1hcCBsZXZlbHMgdG8gY3JlYXRlXG4gICAqIEBwYXJhbSBwYXJhbXMuZm9ybWF0IC0gVGV4dHVyZSBmb3JtYXQgZm9yIHRoZSByZW5kZXIgdGFyZ2V0XG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCByZW5kZXIgdGFyZ2V0IGN1YmUgdGV4dHVyZSByZXNvdXJjZVxuICAgKi9cbiAgY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUoe1xuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICBtaXBMZXZlbENvdW50LFxuICAgIGZvcm1hdCxcbiAgfToge1xuICAgIHdpZHRoOiBTaXplO1xuICAgIGhlaWdodDogU2l6ZTtcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudDtcbiAgICBmb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICB9KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgdGV4dHVyZURlc2NyaXB0b3I6IEdQVVRleHR1cmVEZXNjcmlwdG9yID0ge1xuICAgICAgZGltZW5zaW9uOiAnMmQnLFxuICAgICAgc2l6ZTogW3dpZHRoLCBoZWlnaHQsIDZdLFxuICAgICAgZm9ybWF0OiBmb3JtYXQud2ViZ3B1IGFzIEdQVVRleHR1cmVGb3JtYXQsXG4gICAgICBtaXBMZXZlbENvdW50LFxuICAgICAgdXNhZ2U6XG4gICAgICAgIEdQVVRleHR1cmVVc2FnZS5URVhUVVJFX0JJTkRJTkcgfFxuICAgICAgICBHUFVUZXh0dXJlVXNhZ2UuQ09QWV9TUkMgfFxuICAgICAgICBHUFVUZXh0dXJlVXNhZ2UuQ09QWV9EU1QgfFxuICAgICAgICBHUFVUZXh0dXJlVXNhZ2UuUkVOREVSX0FUVEFDSE1FTlQsXG4gICAgfTtcblxuICAgIGNvbnN0IGdwdVRleHR1cmUgPSBncHVEZXZpY2UuY3JlYXRlVGV4dHVyZSh0ZXh0dXJlRGVzY3JpcHRvcik7XG5cbiAgICBjb25zdCB0ZXh0dXJlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UoZ3B1VGV4dHVyZSk7XG5cbiAgICByZXR1cm4gdGV4dHVyZUhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgcmVuZGVyIGJ1ZmZlciBmb3IgbXVsdGlzYW1wbGluZyAoTVNBQSkgb3IgYXMgYSByZW5kZXIgYXR0YWNobWVudC5cbiAgICogUmVuZGVyIGJ1ZmZlcnMgYXJlIHRleHR1cmVzIHRoYXQgYXJlIG9ubHkgdXNlZCBmb3IgcmVuZGVyaW5nIGFuZCBjYW5ub3QgYmUgc2FtcGxlZCBpbiBzaGFkZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgcmVuZGVyIGJ1ZmZlciBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgcmVuZGVyIGJ1ZmZlciBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSByZW5kZXIgYnVmZmVyXG4gICAqIEBwYXJhbSBpc01TQUEgLSBXaGV0aGVyIHRvIGVuYWJsZSBtdWx0aXNhbXBsaW5nXG4gICAqIEBwYXJhbSBzYW1wbGVDb3VudE1TQUEgLSBOdW1iZXIgb2Ygc2FtcGxlcyBmb3IgTVNBQSAoaWdub3JlZCBpZiBpc01TQUEgaXMgZmFsc2UpXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCByZW5kZXIgYnVmZmVyIHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVSZW5kZXJCdWZmZXIoXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplLFxuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bSxcbiAgICBpc01TQUE6IGJvb2xlYW4sXG4gICAgc2FtcGxlQ291bnRNU0FBOiBDb3VudFxuICApOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCB0ZXh0dXJlRGVzY3JpcHRvcjogR1BVVGV4dHVyZURlc2NyaXB0b3IgPSB7XG4gICAgICBzaXplOiBbd2lkdGgsIGhlaWdodCwgMV0sXG4gICAgICBmb3JtYXQ6IGludGVybmFsRm9ybWF0LndlYmdwdSBhcyBHUFVUZXh0dXJlRm9ybWF0LFxuICAgICAgc2FtcGxlQ291bnQ6IGlzTVNBQSA/IHNhbXBsZUNvdW50TVNBQSA6IDEsXG4gICAgICB1c2FnZTogR1BVVGV4dHVyZVVzYWdlLkNPUFlfU1JDIHwgR1BVVGV4dHVyZVVzYWdlLlJFTkRFUl9BVFRBQ0hNRU5ULFxuICAgIH07XG5cbiAgICBjb25zdCBncHVUZXh0dXJlID0gZ3B1RGV2aWNlLmNyZWF0ZVRleHR1cmUodGV4dHVyZURlc2NyaXB0b3IpO1xuXG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGdwdVRleHR1cmUpO1xuXG4gICAgcmV0dXJuIHRleHR1cmVIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogZGVsZXRlIGEgUmVuZGVyQnVmZmVyXG4gICAqIEBwYXJhbSByZW5kZXJCdWZmZXJVaWRcbiAgICovXG4gIGRlbGV0ZVJlbmRlckJ1ZmZlcihyZW5kZXJCdWZmZXJVaWQ6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5mbHVzaCgpO1xuICAgIHRoaXMuY2xlYXJDYWNoZSgpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KHJlbmRlckJ1ZmZlclVpZCkgYXMgR1BVVGV4dHVyZTtcblxuICAgIGlmICh0ZXh0dXJlICE9IG51bGwpIHtcbiAgICAgIHRleHR1cmUuZGVzdHJveSgpO1xuICAgICAgdGhpcy5fX3dlYkdwdVJlc291cmNlcy5kZWxldGUocmVuZGVyQnVmZmVyVWlkKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogY29weSBUZXh0dXJlIERhdGFcbiAgICogQHBhcmFtIGZyb21UZXh0dXJlXG4gICAqIEBwYXJhbSB0b1RleHR1cmVcbiAgICovXG4gIGNvcHlUZXh0dXJlRGF0YShmcm9tVGV4dHVyZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsIHRvVGV4dHVyZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBjb25zdCBmcm9tID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoZnJvbVRleHR1cmUpIGFzIEdQVVRleHR1cmU7XG4gICAgY29uc3QgdG8gPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0b1RleHR1cmUpIGFzIEdQVVRleHR1cmU7XG4gICAgdGhpcy5fX2ZsdXNoUmVuZGVyUGFzc1dvcmsoKTtcbiAgICB0aGlzLl9fY29tbWFuZEVuY29kZXIhLmNvcHlUZXh0dXJlVG9UZXh0dXJlKFxuICAgICAge1xuICAgICAgICB0ZXh0dXJlOiBmcm9tLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgdGV4dHVyZTogdG8sXG4gICAgICB9LFxuICAgICAgW3RvLndpZHRoLCB0by5oZWlnaHQsIDFdXG4gICAgKTtcbiAgfVxuXG4gIGlzTWlwcG1hcHBlZFRleHR1cmUodGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBib29sZWFuIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQodGV4dHVyZUhhbmRsZSkgYXMgR1BVVGV4dHVyZTtcbiAgICBpZiAodGV4dHVyZS5taXBMZXZlbENvdW50ID4gMSkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIGR1cGxpY2F0ZVRleHR1cmVBc01pcG1hcHBlZChmcm9tVGV4dHVyZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBbV2ViR1BVUmVzb3VyY2VIYW5kbGUsIFdlYkdQVVJlc291cmNlSGFuZGxlXSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoZnJvbVRleHR1cmUpIGFzIEdQVVRleHR1cmU7XG5cbiAgICAvLyBDcmVhdGUgYSBuZXcgdGV4dHVyZSB3aXRoIHRoZSBzYW1lIGRlc2NyaXB0b3JcbiAgICBjb25zdCB0ZXh0dXJlRGVzY3JpcHRvciA9IHtcbiAgICAgIHNpemU6IHtcbiAgICAgICAgd2lkdGg6IHRleHR1cmUud2lkdGgsXG4gICAgICAgIGhlaWdodDogdGV4dHVyZS5oZWlnaHQsXG4gICAgICAgIGRlcHRoT3JBcnJheUxheWVyczogdGV4dHVyZS5kZXB0aE9yQXJyYXlMYXllcnMsXG4gICAgICB9LFxuICAgICAgbWlwTGV2ZWxDb3VudDogTWF0aC5mbG9vcihNYXRoLmxvZzIoTWF0aC5tYXgodGV4dHVyZS53aWR0aCwgdGV4dHVyZS5oZWlnaHQpKSkgKyAxLFxuICAgICAgZm9ybWF0OiB0ZXh0dXJlLmZvcm1hdCxcbiAgICAgIHVzYWdlOiB0ZXh0dXJlLnVzYWdlLFxuICAgIH07XG4gICAgY29uc3QgbmV3VGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHRleHR1cmVEZXNjcmlwdG9yKTtcblxuICAgIHRoaXMuX19mbHVzaFJlbmRlclBhc3NXb3JrKCk7XG5cbiAgICAvLyBDb3B5IHRoZSB0ZXh0dXJlIHRvIHRoZSBuZXcgdGV4dHVyZVxuICAgIHRoaXMuX19jb21tYW5kRW5jb2RlciEuY29weVRleHR1cmVUb1RleHR1cmUoXG4gICAgICB7IHRleHR1cmU6IHRleHR1cmUgfSxcbiAgICAgIHsgdGV4dHVyZTogbmV3VGV4dHVyZSB9LFxuICAgICAgeyB3aWR0aDogdGV4dHVyZS53aWR0aCwgaGVpZ2h0OiB0ZXh0dXJlLmhlaWdodCwgZGVwdGhPckFycmF5TGF5ZXJzOiAxIH1cbiAgICApO1xuXG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG5ld1RleHR1cmUpO1xuICAgIGNvbnN0IHRleHR1cmVWaWV3SGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UobmV3VGV4dHVyZS5jcmVhdGVWaWV3KCkpO1xuXG4gICAgcmV0dXJuIFt0ZXh0dXJlSGFuZGxlLCB0ZXh0dXJlVmlld0hhbmRsZV07XG4gIH1cblxuICAvKipcbiAgICogYXR0YWNoIHRoZSBEZXB0aEJ1ZmZlciB0byB0aGUgRnJhbWVCdWZmZXJPYmplY3RcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIGEgRnJhbWVidWZmZXJcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgYSBEZXB0aEJ1ZmZlclxuICAgKi9cbiAgYXR0YWNoRGVwdGhCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KF9mcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIF9yZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSk6IHZvaWQge31cblxuICAvKipcbiAgICogYXR0YWNoIHRoZSBTdGVuY2lsQnVmZmVyIHRvIHRoZSBGcmFtZUJ1ZmZlck9iamVjdFxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgYSBGcmFtZWJ1ZmZlclxuICAgKiBAcGFyYW0gcmVuZGVyYWJsZSBhIFN0ZW5jaWxCdWZmZXJcbiAgICovXG4gIGF0dGFjaFN0ZW5jaWxCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KF9mcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIF9yZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSk6IHZvaWQge31cblxuICAvKipcbiAgICogYXR0YWNoIHRoZSBkZXB0aFN0ZW5jaWxCdWZmZXIgdG8gdGhlIEZyYW1lQnVmZmVyT2JqZWN0XG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciBhIEZyYW1lYnVmZmVyXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIGEgZGVwdGhTdGVuY2lsQnVmZmVyXG4gICAqL1xuICBhdHRhY2hEZXB0aFN0ZW5jaWxCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KF9mcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIF9yZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSk6IHZvaWQge31cblxuICAvKipcbiAgICogY3JlYXRlIGEgRnJhbWVCdWZmZXJPYmplY3RcbiAgICogQHJldHVybnNcbiAgICovXG4gIGNyZWF0ZUZyYW1lQnVmZmVyT2JqZWN0KCkge1xuICAgIHJldHVybiAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBkZWxldGUgYSBGcmFtZUJ1ZmZlck9iamVjdFxuICAgKiBAcGFyYW0gZnJhbWVCdWZmZXJPYmplY3RIYW5kbGVcbiAgICovXG4gIGRlbGV0ZUZyYW1lQnVmZmVyT2JqZWN0KF9mcmFtZUJ1ZmZlck9iamVjdEhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiB2b2lkIHt9XG5cbiAgLyoqXG4gICAqIGF0dGFjaCB0aGUgQ29sb3JCdWZmZXIgdG8gdGhlIEZyYW1lQnVmZmVyT2JqZWN0XG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciBhIEZyYW1lYnVmZmVyXG4gICAqIEBwYXJhbSBhdHRhY2htZW50SW5kZXggYSBhdHRhY2htZW50IGluZGV4XG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIGEgQ29sb3JCdWZmZXJcbiAgICovXG4gIGF0dGFjaENvbG9yQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChfZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCBfYXR0YWNobWVudEluZGV4OiBJbmRleCwgX3JlbmRlcmFibGU6IElSZW5kZXJhYmxlKSB7XG4gICAgcmV0dXJuO1xuICB9XG5cbiAgLyoqXG4gICAqIGF0dGFjaCB0aGUgQ29sb3JCdWZmZXIgdG8gdGhlIEZyYW1lQnVmZmVyT2JqZWN0XG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciBhIEZyYW1lYnVmZmVyXG4gICAqIEBwYXJhbSBhdHRhY2htZW50SW5kZXggYSBhdHRhY2htZW50IGluZGV4XG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIGEgQ29sb3JCdWZmZXJcbiAgICogQHBhcmFtIGxheWVySW5kZXggYSBsYXllciBpbmRleFxuICAgKiBAcGFyYW0gbWlwTGV2ZWwgYSBtaXAgbGV2ZWxcbiAgICovXG4gIGF0dGFjaENvbG9yQnVmZmVyTGF5ZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KFxuICAgIF9mcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsXG4gICAgX2F0dGFjaG1lbnRJbmRleDogSW5kZXgsXG4gICAgX3JlbmRlcmFibGU6IElSZW5kZXJhYmxlLFxuICAgIF9sYXllckluZGV4OiBJbmRleCxcbiAgICBfbWlwTGV2ZWw6IEluZGV4XG4gICkge1xuICAgIHJldHVybjtcbiAgfVxuXG4gIC8qKlxuICAgKiBhdHRhY2ggdGhlIENvbG9yQnVmZmVyIHRvIHRoZSBGcmFtZUJ1ZmZlck9iamVjdFxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgYSBGcmFtZWJ1ZmZlclxuICAgKiBAcGFyYW0gYXR0YWNobWVudEluZGV4IGEgYXR0YWNobWVudCBpbmRleFxuICAgKiBAcGFyYW0gZmFjZUluZGV4IGEgZmFjZSBpbmRleFxuICAgKiBAcGFyYW0gbWlwTGV2ZWwgYSBtaXAgbGV2ZWxcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgYSBDb2xvckJ1ZmZlclxuICAgKi9cbiAgYXR0YWNoQ29sb3JCdWZmZXJDdWJlVG9GcmFtZUJ1ZmZlck9iamVjdChcbiAgICBfZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLFxuICAgIF9hdHRhY2htZW50SW5kZXg6IEluZGV4LFxuICAgIF9mYWNlSW5kZXg6IEluZGV4LFxuICAgIF9taXBMZXZlbDogSW5kZXgsXG4gICAgX3JlbmRlcmFibGU6IElSZW5kZXJhYmxlXG4gICkge31cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIDJEIHRleHR1cmUgdmlldyBmcm9tIGEgdGV4dHVyZSByZXNvdXJjZS5cbiAgICogVGhpcyB2aWV3IGNhbiBiZSB1c2VkIGZvciBzYW1wbGluZyB0aGUgdGV4dHVyZSBpbiBzaGFkZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgc291cmNlIHRleHR1cmVcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIHRleHR1cmUgdmlld1xuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZCh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQodGV4dHVyZUhhbmRsZSkgYXMgR1BVVGV4dHVyZTtcbiAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRleHR1cmUuY3JlYXRlVmlldygpO1xuICAgIGNvbnN0IHRleHR1cmVWaWV3SGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZVZpZXcpO1xuXG4gICAgcmV0dXJuIHRleHR1cmVWaWV3SGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSB0ZXh0dXJlIHZpZXcgc3VpdGFibGUgZm9yIHVzZSBhcyBhIHJlbmRlciB0YXJnZXQuXG4gICAqIFRoaXMgdmlldyB0YXJnZXRzIG9ubHkgdGhlIGJhc2UgbWlwIGxldmVsIGFuZCBmaXJzdCBhcnJheSBsYXllci5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHNvdXJjZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCByZW5kZXIgdGFyZ2V0IHRleHR1cmUgdmlld1xuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldCh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQodGV4dHVyZUhhbmRsZSkgYXMgR1BVVGV4dHVyZTtcbiAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRleHR1cmUuY3JlYXRlVmlldyh7XG4gICAgICBiYXNlTWlwTGV2ZWw6IDAsXG4gICAgICBtaXBMZXZlbENvdW50OiAxLFxuICAgICAgYXJyYXlMYXllckNvdW50OiAxLFxuICAgIH0pO1xuICAgIGNvbnN0IHRleHR1cmVWaWV3SGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZVZpZXcpO1xuXG4gICAgcmV0dXJuIHRleHR1cmVWaWV3SGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBjdWJlIHRleHR1cmUgdmlldyBmcm9tIGEgY3ViZSB0ZXh0dXJlIHJlc291cmNlLlxuICAgKiBUaGlzIHZpZXcgZXhwb3NlcyBhbGwgNiBmYWNlcyBvZiB0aGUgY3ViZSB0ZXh0dXJlIGZvciBzYW1wbGluZy5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHNvdXJjZSBjdWJlIHRleHR1cmVcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIGN1YmUgdGV4dHVyZSB2aWV3XG4gICAqL1xuICBjcmVhdGVUZXh0dXJlVmlld0N1YmUodGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KHRleHR1cmVIYW5kbGUpIGFzIEdQVVRleHR1cmU7XG4gICAgY29uc3QgdGV4dHVyZVZpZXcgPSB0ZXh0dXJlLmNyZWF0ZVZpZXcoeyBkaW1lbnNpb246ICdjdWJlJyB9KTtcbiAgICBjb25zdCB0ZXh0dXJlVmlld0hhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmVWaWV3KTtcblxuICAgIHJldHVybiB0ZXh0dXJlVmlld0hhbmRsZTtcbiAgfVxuXG4gIGNyZWF0ZVRleHR1cmVWaWV3MmRBcnJheSh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSwgYXJyYXlMYXllckNvdW50OiBDb3VudCk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQodGV4dHVyZUhhbmRsZSkgYXMgR1BVVGV4dHVyZTtcbiAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRleHR1cmUuY3JlYXRlVmlldyh7XG4gICAgICBkaW1lbnNpb246ICcyZC1hcnJheScsXG4gICAgICBiYXNlQXJyYXlMYXllcjogMCxcbiAgICAgIGFycmF5TGF5ZXJDb3VudDogYXJyYXlMYXllckNvdW50LFxuICAgIH0pO1xuICAgIGNvbnN0IHRleHR1cmVWaWV3SGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZVZpZXcpO1xuXG4gICAgcmV0dXJuIHRleHR1cmVWaWV3SGFuZGxlO1xuICB9XG5cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5QXNSZW5kZXJUYXJnZXQoXG4gICAgdGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG4gICAgYXJyYXlJZHg6IEluZGV4LFxuICAgIG1pcExldmVsOiBJbmRleFxuICApOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KHRleHR1cmVIYW5kbGUpIGFzIEdQVVRleHR1cmU7XG4gICAgY29uc3QgdGV4dHVyZVZpZXcgPSB0ZXh0dXJlLmNyZWF0ZVZpZXcoe1xuICAgICAgZGltZW5zaW9uOiAnMmQnLFxuICAgICAgYXJyYXlMYXllckNvdW50OiAxLFxuICAgICAgYmFzZUFycmF5TGF5ZXI6IGFycmF5SWR4LFxuICAgICAgYmFzZU1pcExldmVsOiBtaXBMZXZlbCxcbiAgICAgIG1pcExldmVsQ291bnQ6IDEsXG4gICAgICBhc3BlY3Q6ICdhbGwnLFxuICAgIH0pO1xuICAgIGNvbnN0IHRleHR1cmVWaWV3SGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZVZpZXcpO1xuXG4gICAgcmV0dXJuIHRleHR1cmVWaWV3SGFuZGxlO1xuICB9XG5cbiAgY3JlYXRlQ3ViZVRleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXQoXG4gICAgdGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG4gICAgZmFjZUlkeDogSW5kZXgsXG4gICAgbWlwTGV2ZWw6IEluZGV4XG4gICk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQodGV4dHVyZUhhbmRsZSkgYXMgR1BVVGV4dHVyZTtcbiAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRleHR1cmUuY3JlYXRlVmlldyh7XG4gICAgICBkaW1lbnNpb246ICcyZCcsXG4gICAgICBhcnJheUxheWVyQ291bnQ6IDEsXG4gICAgICBiYXNlQXJyYXlMYXllcjogZmFjZUlkeCxcbiAgICAgIGJhc2VNaXBMZXZlbDogbWlwTGV2ZWwsXG4gICAgICBtaXBMZXZlbENvdW50OiAxLFxuICAgICAgYXNwZWN0OiAnYWxsJyxcbiAgICB9KTtcbiAgICBjb25zdCB0ZXh0dXJlVmlld0hhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmVWaWV3KTtcblxuICAgIHJldHVybiB0ZXh0dXJlVmlld0hhbmRsZTtcbiAgfVxuXG4gIGRlbGV0ZVRleHR1cmUodGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuZmx1c2goKTtcbiAgICB0aGlzLmNsZWFyQ2FjaGUoKTtcblxuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0ZXh0dXJlSGFuZGxlKSBhcyBHUFVUZXh0dXJlO1xuICAgIGlmICh0ZXh0dXJlID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgLy8gZGVsZXRlIHRoZSB0ZXh0dXJlIHZpZXcgZm9yIGdlbmVyYXRpbmcgbWlwbWFwc1xuICAgIHRoaXMuX19zcmNUZXh0dXJlVmlld3NGb3JHZW5lcmF0aW5nTWlwbWFwcy5kZWxldGUodGV4dHVyZSk7XG4gICAgdGhpcy5fX2RzdFRleHR1cmVWaWV3c0ZvckdlbmVyYXRpbmdNaXBtYXBzLmRlbGV0ZSh0ZXh0dXJlKTtcbiAgICB0aGlzLl9fYmluZEdyb3Vwc0ZvckdlbmVyYXRpbmdNaXBtYXBzLmRlbGV0ZSh0ZXh0dXJlKTtcblxuICAgIHRleHR1cmUuZGVzdHJveSgpO1xuICAgIHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZGVsZXRlKHRleHR1cmVIYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY3JlYXRlcyB0aGUgc3lzdGVtIGRlcHRoIHRleHR1cmUgd2l0aCB0aGUgY3VycmVudCBjYW52YXMgZGltZW5zaW9ucy5cbiAgICogVGhpcyBpcyBjYWxsZWQgd2hlbiB0aGUgY2FudmFzIGlzIHJlc2l6ZWQgb3IgaW5pdGlhbGl6ZWQuXG4gICAqL1xuICByZWNyZWF0ZVN5c3RlbURlcHRoVGV4dHVyZSgpIHtcbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IGNhbnZhcyA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5jYW52YXM7XG5cbiAgICBpZiAodGhpcy5fX3N5c3RlbURlcHRoVGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fc3lzdGVtRGVwdGhUZXh0dXJlLmRlc3Ryb3koKTtcbiAgICB9XG4gICAgLy8gQSBuZXcgdGV4dHVyZSBzdGFydHMgd2l0aCBpdHMgb3duICh6ZXJvKSBjb250ZW50cywgYXMgaXQgZGlkIGJlZm9yZSBkZWZlcnJpbmcgdGhlIGNsZWFyLlxuICAgIHRoaXMuX19kZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXJWYWx1ZSA9IHVuZGVmaW5lZDtcbiAgICBpZiAoY2FudmFzLndpZHRoIDw9IDAgfHwgY2FudmFzLmhlaWdodCA8PSAwKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKCdTa2lwIHJlY3JlYXRpbmcgc3lzdGVtIGRlcHRoIHRleHR1cmUgYmVjYXVzZSB0aGUgY2FudmFzIHNpemUgaXMgemVyby4nKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX3N5c3RlbURlcHRoVGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHtcbiAgICAgIHNpemU6IFtjYW52YXMud2lkdGgsIGNhbnZhcy5oZWlnaHRdLFxuICAgICAgZm9ybWF0OiBERUZBVUxUX0RFUFRIX0ZPUk1BVCxcbiAgICAgIHVzYWdlOiBHUFVUZXh0dXJlVXNhZ2UuUkVOREVSX0FUVEFDSE1FTlQsXG4gICAgfSk7XG4gICAgdGhpcy5fX3N5c3RlbURlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fc3lzdGVtRGVwdGhUZXh0dXJlLmNyZWF0ZVZpZXcoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNpemVzIHRoZSBjYW52YXMgYW5kIHJlY3JlYXRlcyB0aGUgc3lzdGVtIGRlcHRoIHRleHR1cmUuXG4gICAqIFRoaXMgbWV0aG9kIHNob3VsZCBiZSBjYWxsZWQgd2hlbiB0aGUgd2luZG93IG9yIHZpZXdwb3J0IHNpemUgY2hhbmdlcy5cbiAgICpcbiAgICogQHBhcmFtIHdpZHRoIC0gTmV3IGNhbnZhcyB3aWR0aCBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGhlaWdodCAtIE5ldyBjYW52YXMgaGVpZ2h0IGluIHBpeGVsc1xuICAgKi9cbiAgcmVzaXplQ2FudmFzKHdpZHRoOiBTaXplLCBoZWlnaHQ6IFNpemUpIHtcbiAgICBpZiAod2lkdGggPD0gMCB8fCBoZWlnaHQgPD0gMCkge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybignU2tpcCByZXNpemluZyBXZWJHUFUgY2FudmFzIGJlY2F1c2Ugd2lkdGggb3IgaGVpZ2h0IGlzIHplcm8uJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGNhbnZhcyA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5jYW52YXM7XG4gICAgY2FudmFzLndpZHRoID0gd2lkdGg7XG4gICAgY2FudmFzLmhlaWdodCA9IGhlaWdodDtcbiAgICB0aGlzLnJlY3JlYXRlU3lzdGVtRGVwdGhUZXh0dXJlKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdmlld3BvcnQgZm9yIHJlbmRlcmluZyAoY3VycmVudGx5IG5vdCBpbXBsZW1lbnRlZCBpbiBXZWJHUFUgdmVyc2lvbikuXG4gICAqXG4gICAqIEBwYXJhbSB2aWV3cG9ydCAtIE9wdGlvbmFsIHZpZXdwb3J0IHJlY3RhbmdsZSAoeCwgeSwgd2lkdGgsIGhlaWdodClcbiAgICovXG4gIHNldFZpZXdwb3J0KF9lbmdpbmU6IEVuZ2luZSwgX3ZpZXdwb3J0PzogVmVjdG9yNCkge31cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoZSBpbXBsZW1lbnRhdGlvbiBzdXBwb3J0cyBtdWx0aS12aWV3IFZSIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHJldHVybnMgQWx3YXlzIGZhbHNlIGZvciBXZWJHUFUgaW1wbGVtZW50YXRpb24gKG5vdCB5ZXQgc3VwcG9ydGVkKVxuICAgKi9cbiAgaXNTdXBwb3J0TXVsdGlWaWV3VlJSZW5kZXJpbmcoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsT0FBTyxjQUFjO0FBQ3JCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsNkJBQTZCO0FBRXRDLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMsNEJBQTJEO0FBQ3BFLFNBQVMscUJBQTZDO0FBQ3RELFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsa0JBQXVDO0FBQ2hELFNBQVMsbUJBQXlDO0FBQ2xELFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMscUJBQTZDO0FBQ3RELFNBQVMsd0JBQW1EO0FBQzVELFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsaUJBQWlCO0FBSzFCLFNBQVMsVUFBVTtBQUNuQixTQUFTLGNBQWM7QUFDdkIsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyw2QkFBNkIsd0JBQXdCO0FBQzlEO0FBQUEsRUFDRTtBQUFBLE9BSUs7QUFFUCxTQUFTLDBCQUEwQjtBQUluQyxTQUFTLG1CQUFtQjtBQUc1QixTQUFTLGtDQUFrQztBQUMzQyxTQUFTLCtCQUErQjtBQUN4QyxTQUFTLGVBQWU7QUFDeEIsU0FBUyxvQkFBb0I7QUFJN0IsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyx5QkFBaUQ7QUFFMUQsU0FBNkIsd0JBQXdCO0FBQ3JELFNBQVMsc0JBQXNCO0FBeUIvQixJQUFNLHVCQUF1QjtBQUk3QixJQUFNLCtCQUErQjtBQUNyQyxJQUFNLHVDQUF1QztBQUM3QyxJQUFNLHNDQUFzQztBQUM1QyxJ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b3VudGVyIiwgIl9fYmluZEdyb3VwTGF5b3V0S2V5U3RvcmFnZUJ1ZmZlciIsICJfX3N0b3JhZ2VCaW5kR3JvdXBCdWZmZXJzIiwgIl9fd2ViR3B1UmVuZGVyUGlwZWxpbmVNYXAiLCAiX19tYXRlcmlhbFN0YXRlVmVyc2lvbk1hcCIsICJfX2JpbmRHcm91cExheW91dENhY2hlIiwgIl9fcGlwZWxpbmVMYXlvdXRDYWNoZSIsICJfX3RleHR1cmVCaW5kR3JvdXBDYWNoZSIsICJfX3NhbXBsZXJCaW5kR3JvdXBDYWNoZSIsICJfX2RyYXdQYXJhbWV0ZXJzQmluZEdyb3VwQ2FjaGUiLCAiX19kcmF3UGFyYW1ldGVyc0J1ZmZlcnMiLCAiX19kcmF3UGFyYW1ldGVyc0VudHJ5Q291bnRJbkxhc3RCdWZmZXIiLCAiX19sYXN0RHJhd1BhcmFtZXRlcnMiLCAiX19kdW1teVRleHR1cmVWaWV3cyIsICJfX2dwdU9iamVjdElkcyIsICJfX2dwdU9iamVjdElkQ291bnQiLCAiX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzIiwgIl9fYnVuZGxlQmluZEdyb3VwcyIsICJfX2J1bmRsZVZlcnRleEJ1ZmZlcnMiLCAiX192ZXJ0ZXhCdWZmZXJSYW5nZXMiLCAiX19yZW5kZXJCdW5kbGVzIiwgIl9faXNHcHVDdWxsaW5nUmVzZXRQZW5kaW5nIiwgIl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4IiwgIl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRLaW5kIiwgIl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRWaWV3cyIsICJfX2NhbmRpZGF0ZVJlbmRlclBhc3NUYXJnZXRWaWV3cyIsICJfX3BlbmRpbmdSZW5kZXJCdW5kbGVzIiwgIl9fcGVuZGluZ0NsZWFyIiwgIl9fcmVuZGVyQnVuZGxlRW5jb2RlckRpc3BsYXlJZHgiLCAiX19sYXN0QmluZGluZ1N0YXRlVmVyc2lvbiIsICJfX2xhc3RDdXJyZW50Q2FtZXJhQ29tcG9uZW50U2lkIiwgIl9fbGFzdEVudGl0eVJlcG9zaXRvcnlVcGRhdGVDb3VudCIsICJfX2xhc3RQcmltaXRpdmVzTWF0ZXJpYWxWYXJpYW50VXBkYXRlQ291bnQiLCAiX19sYXN0TWVzaFJlbmRlcmVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fc3JjVGV4dHVyZVZpZXdzRm9yR2VuZXJhdGluZ01pcG1hcHMiLCAiX19kc3RUZXh0dXJlVmlld3NGb3JHZW5lcmF0aW5nTWlwbWFwcyIsICJfX2JpbmRHcm91cHNGb3JHZW5lcmF0aW5nTWlwbWFwcyIsICJfX2Fzc2VydEFycmF5QnVmZmVyVmlldyIsICJfX2JpbmRHcm91cFN0b3JhZ2VCdWZmZXIiLCAiX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlIiwgIl9fd2ViR3B1RGV2aWNlV3JhcHBlciIsICJfX2dwdVF1ZXVlIiwgIl9fY29tbWFuZEVuY29kZXIiLCAiX19yZWdpc3RlclJlc291cmNlIiwgIl9fY3JlYXRlVGV4dHVyZUlubmVyIiwgIl9fZ2VuZXJhdGVNaXBtYXBzU2hhZGVyTW9kdWxlIiwgIl9fZ2VuZXJhdGVNaXBtYXBzUGlwZWxpbmUiLCAiX19nZW5lcmF0ZU1pcG1hcHNGb3JtYXQiLCAiX19nZW5lcmF0ZU1pcG1hcHNCaW5kR3JvdXBMYXlvdXQiLCAiX19nZW5lcmF0ZU1pcG1hcHNTYW1wbGVyIiwgIl9fZmx1c2hSZW5kZXJQYXNzV29yayIsICJzcmNWaWV3IiwgImRzdFZpZXciLCAiYmluZEdyb3VwIiwgIl9fYWxsb2NhdGVWZXJ0ZXhCdWZmZXJSYW5nZSIsICJfX2dldFZlcnRleEZvcm1hdCIsICJfX25vcm1hbGl6ZWRWZXJ0ZXhGb3JtYXRzIiwgIl9fZ2V0SW5kZXhEYXRhIiwgIl9fZ2V0VmVydGV4QnVmZmVyQXJlbmEiLCAiX192ZXJ0ZXhCdWZmZXJBcmVuYSIsICJfX3JlbGVhc2VWZXJ0ZXhCdWZmZXJSYW5nZSIsICJfX2NoZWNrU2hhZGVyQ29tcGlsZVN0YXR1cyIsICJfX2NvbGxlY3RSZW5kZXJQYXNzVGFyZ2V0Vmlld3MiLCAiX19pc1NhbWVUYXJnZXRWaWV3cyIsICJfX2VuY29kZVBlbmRpbmdDbGVhciIsICJfX2dldENvbnRleHRDdXJyZW50VGV4dHVyZVZpZXciLCAiX19zeXN0ZW1EZXB0aFRleHR1cmVWaWV3IiwgIl9fYmVnaW5SZW5kZXJQYXNzIiwgIl9fbWF0ZXJpYWxUeXBlTmFtZSIsICJfX2dldERyYXdCaW5kR3JvdXBzIiwgIl9fcmVuZGVyQnVuZGxlRW5jb2RlciIsICJfX2J1bmRsZVBpcGVsaW5lIiwgIl9fcmVnaXN0ZXJHcHVDdWxsZWREcmF3IiwgIl9fc2VsZWN0RGVmb3JtZWRWZXJ0ZXhPZmZzZXQiLCAiX19jdXJyZW50RHJhd1BhcmFtZXRlcnNCaW5kR3JvdXAiLCAiX19idW5kbGVJbmRleEJ1ZmZlciIsICJfX2J1bmRsZUluZGV4Rm9ybWF0IiwgIl9fZ3B1Q3VsbGluZyIsICJfX2dldFJlbmRlckJ1bmRsZURlc2NyaXB0b3IiLCAiX19zeXN0ZW1EZXB0aFRleHR1cmUiLCAib3B0aW9ucyIsICJfX2NsZWFyUmVuZGVyQnVuZGxlRW5jb2RlciIsICJfX2FkZFRpbWVzdGFtcFdyaXRlcyIsICJfX3JlbmRlclBhc3NFbmNvZGVyIiwgIl9fcmVuZGVyQnVuZGxlRW5jb2Rlck93bmVyIiwgIl9fcmVuZGVyQnVuZGxlRW5jb2RlcktleSIsICJfX3Jlc2V0QnVuZGxlRW5jb2RlclN0YXRlIiwgIl9fcmVuZGVyUGFzc0VuY29kZXJPd25lciIsICJfX2VuZFJlbmRlclBhc3NFbmNvZGVyIiwgIl9fYmVnaW5SZW5kZXJQYXNzRW5jb2RlciIsICJfX3Jlc2V0UGVuZGluZ0NsZWFyIiwgIl9fY29udGV4dEN1cnJlbnRUZXh0dXJlVmlldyIsICJfX2lzVGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0ZWQiLCAiX190ZXh0dXJlQXNBdHRhY2htZW50Vmlld1N1cHBvcnQiLCAiX19kZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXJWYWx1ZSIsICJfX2dwdVRpbWVyIiwgIl9fZXhlY3V0ZVJlbmRlckJ1bmRsZSIsICJfX2V4ZWN1dGVQZW5kaW5nUmVuZGVyQnVuZGxlcyIsICJfX2NhY2hlUmVuZGVyQnVuZGxlIiwgIl9fdG9DbGVhclJlbmRlckJ1bmRsZXMiLCAiX19sYXN0SXNHcHVDdWxsaW5nRW5hYmxlZCIsICJfX2xhc3RJc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQiLCAiX19sYXN0SXNGcnVzdHVtQ3VsbGluZ0VuYWJsZWQiLCAiX19zdG9yYWdlQnVmZmVyIiwgIl9fc3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIiLCAiX191bmlmb3JtTW9ycGhPZmZzZXRzQnVmZmVyIiwgIl9fdW5pZm9ybU1vcnBoV2VpZ2h0c0J1ZmZlciIsICJfX2dldERlZm9ybWVkVmVydGljZXNCdWZmZXIiLCAiX19nZXREZXB0aE9ubHlGcmFnbWVudE1vZHVsZSIsICJfX2RlcHRoT25seUZyYWdtZW50TW9kdWxlIiwgIl9fY3JlYXRlQ3ViZVRleHR1cmVSZ2I5RTVGcm9tRmlsZXMiLCAiaW1hZ2VzIiwgIl9fYmluZEdyb3VwTGF5b3V0VW5pZm9ybURyYXdQYXJhbWV0ZXJzIiwgIl9fZHJhd1BhcmFtZXRlcnNFbnRyaWVzUGVyQnVmZmVyIiwgIl9fZHJhd1BhcmFtZXRlcnNCeXRlU2l6ZSIsICJfX2RyYXdQYXJhbWV0ZXJzVmFsdWVzIiwgIl9fZ2V0R3B1T2JqZWN0SWQiLCAiX19nZXRPckNyZWF0ZUJpbmRHcm91cExheW91dCIsICJfX2dldER1bW15VGV4dHVyZVZpZXciLCAiX19kdW1teURlZm9ybWVkVmVydGljZXNCdWZmZXIiLCAiX19nZXRTdG9yYWdlQmluZEdyb3VwIiwgIl9fZHVtbXlCbGVuZFNoYXBlQnVmZmVyIiwgIl9fYmluZEdyb3VwTGF5b3V0U3RvcmFnZUJ1ZmZlciIsICJfX3B1c2hUZXh0dXJlU2FtcGxlckJpbmRpbmciLCAiX19jb2xsZWN0VGV4dHVyZVNhbXBsZXJCaW5kaW5ncyIsICJfX2dldFRleHR1cmVCaW5kR3JvdXBMYXlvdXQiLCAiX19nZXRTYW1wbGVyQmluZEdyb3VwTGF5b3V0IiwgIl9fZHJhd0JpbmRHcm91cHMiXQp9Cg==
