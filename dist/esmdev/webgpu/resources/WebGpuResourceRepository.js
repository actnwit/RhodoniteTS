// src/webgpu/resources/WebGpuResourceRepository.ts
import { CameraComponent } from "../../foundation/components/Camera/CameraComponent.js";
import { MeshRendererComponent } from "../../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { EntityRepository } from "../../foundation/core/EntityRepository.js";
import { ComponentType } from "../../foundation/definitions/ComponentType.js";
import { Primitive } from "../../foundation/geometry/Primitive.js";
import { MathUtil } from "../../foundation/math/MathUtil.js";
import { Logger } from "../../foundation/misc/Logger.js";
import {
  CGAPIResourceRepository
} from "../../foundation/renderer/CGAPIResourceRepository.js";
import { WebGpuStorageBuffers } from "../buffers/WebGpuStorageBuffers.js";
import { WebGpuVertexBuffers } from "../buffers/WebGpuVertexBuffers.js";
import { WebGpuBindGroups } from "../draw/WebGpuBindGroups.js";
import { WebGpuDraw } from "../draw/WebGpuDraw.js";
import { WebGpuDrawParameters } from "../draw/WebGpuDrawParameters.js";
import { WebGpuRenderBundles } from "../draw/WebGpuRenderBundles.js";
import { WebGpuFrame } from "../frame/WebGpuFrame.js";
import { WebGpuRenderPassEncoders } from "../frame/WebGpuRenderPassEncoders.js";
import { WebGpuGpuCulling } from "../gpuDriven/WebGpuGpuCulling.js";
import { WebGpuRenderPipelines } from "../pipelines/WebGpuRenderPipelines.js";
import { WebGpuCompressedTextures } from "../textures/WebGpuCompressedTextures.js";
import { WebGpuCubeTextures } from "../textures/WebGpuCubeTextures.js";
import { WebGpuMipmapGenerator } from "../textures/WebGpuMipmapGenerator.js";
import { WebGpuTextureReadback } from "../textures/WebGpuTextureReadback.js";
import { WebGpuTextures } from "../textures/WebGpuTextures.js";
var _WebGpuResourceRepository = class _WebGpuResourceRepository extends CGAPIResourceRepository {
  constructor() {
    super();
    this.wL = /* @__PURE__ */ new Map();
    this.zF = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.xF = new WebGpuCubeTextures({
      getDeviceWrapper: () => this.jH,
      registerResource: (obj) => this.pD(obj),
      getResource: (handle) => this.wL.get(handle)
    });
    this.dH = new WebGpuCompressedTextures({
      getDeviceWrapper: () => this.jH,
      registerResource: (obj) => this.pD(obj)
    });
    this.nF = new WebGpuTextures({
      getDeviceWrapper: () => this.jH,
      registerResource: (obj) => this.pD(obj),
      getResource: (handle) => this.wL.get(handle),
      getMipmapGenerator: () => this.DL
    });
    this.aA = new WebGpuFrame({
      getRenderPassEncoders: () => this.yL,
      getGpuCulling: () => this.xL,
      getStorageBuffers: () => this.CH,
      markGpuCullingResetPending: () => {
        this.AL = true;
      },
      clearRenderBundleCache: () => this.wH()
    });
    this.OL = new WebGpuDraw({
      getBindGroups: () => this.BL,
      getRenderPipelines: () => this.zL,
      getRenderBundles: () => this.mI,
      getDrawParameters: () => this.WH,
      getVertexBuffers: () => this.oF,
      getGpuCulling: () => this.xL
    });
    this.yL = new WebGpuRenderPassEncoders({
      getDeviceWrapper: () => this.jH,
      getCommandEncoder: () => this.aA.getCommandEncoder(),
      getResource: (handle) => this.wL.get(handle),
      getSystemDepthTextureView: () => this.aA.getSystemDepthTextureView(),
      getGpuTimer: () => this.aA.getGpuTimer(),
      getRenderBundles: () => this.mI
    });
    this.mI = new WebGpuRenderBundles({
      getDeviceWrapper: () => this.jH,
      getResource: (handle) => this.wL.get(handle),
      getSystemDepthTexture: () => this.aA.getSystemDepthTexture(),
      getGpuCulling: () => this.xL,
      ensureGpuCulling: () => {
        var _a, _b;
        return (_b = this[_a = "xL"]) != null ? _b : this[_a] = new WebGpuGpuCulling(this.jH.gpuDevice);
      },
      getRenderPassEncoder: () => this.yL.getRenderPassEncoder(),
      ensureRenderPassEncoder: (engine, renderPass, displayIdx) => this.yL.createRenderPassEncoder(engine, renderPass, displayIdx),
      prepareRenderBundles: (engine) => this.PL(engine),
      clearRenderBundleCache: () => this.wH()
    });
    this.zL = new WebGpuRenderPipelines({
      getDeviceWrapper: () => this.jH,
      registerResource: (obj) => this.pD(obj),
      getResource: (handle) => this.wL.get(handle)
    });
    this.BL = new WebGpuBindGroups({
      getDeviceWrapper: () => this.jH,
      getResource: (handle) => this.wL.get(handle),
      getGpuCulling: () => this.xL,
      getStorageBuffers: () => this.CH,
      getDrawParameters: () => this.WH,
      clearRenderBundleCache: () => this.wH()
    });
    this.WH = new WebGpuDrawParameters({
      getDeviceWrapper: () => this.jH
    });
    this.CH = new WebGpuStorageBuffers({
      getDeviceWrapper: () => this.jH,
      registerResource: (obj) => this.pD(obj),
      getResource: (handle) => this.wL.get(handle),
      deleteResource: (handle) => this.wL.delete(handle)
    });
    this.oF = new WebGpuVertexBuffers({
      getDeviceWrapper: () => this.jH,
      getResourceNumber: () => this.getResourceNumber(),
      clearRenderBundleCache: () => this.wH()
    });
    this.EL = new WebGpuTextureReadback({
      getDeviceWrapper: () => this.jH,
      getResource: (handle) => this.wL.get(handle),
      isRenderTarget: (texture) => this.nF.isRenderTarget(texture)
    });
    this.DL = new WebGpuMipmapGenerator({
      getDeviceWrapper: () => this.jH,
      flushRenderPassWork: () => this.CL(),
      getCommandEncoder: () => this.aA.getCommandEncoder()
    });
    /** Set when the GPU culling recreated its buffers: the render bundles binding them were dropped. */
    this.AL = false;
    /** Fragment module of the depth prepass pipelines (it writes nothing; the color targets use writeMask 0). */
    this.IL = -1;
    this.JL = -1;
    this.KL = -1;
    this.LL = -1;
    this.ML = -1;
    /** The environment cube maps and render pass environments are recorded in the render bundles. */
    this.NL = -1;
  }
  get jH() {
    return this.aA.getDeviceWrapper();
  }
  /**
   * Clears all cached resources including render pipelines, bind groups, and render bundles.
   * This method should be called when resources need to be recreated or when the rendering context changes.
   */
  clearCache() {
    this.zL.clearCache();
    this.BL.clearCache();
    this.wH();
  }
  /**
   * Adds a WebGPU device wrapper to the repository and initializes the command encoder.
   * This must be called before using any WebGPU functionality.
   *
   * @param webGpuDeviceWrapper - The WebGPU device wrapper containing the device and context
   */
  addWebGpuDeviceWrapper(webGpuDeviceWrapper) {
    this.aA.addDeviceWrapper(webGpuDeviceWrapper);
  }
  /**
   * Returns the WebGPU device wrapper instance.
   *
   * @returns The WebGPU device wrapper
   * @throws Error if the device wrapper has not been initialized
   */
  getWebGpuDeviceWrapper() {
    return this.aA.getDeviceWrapper();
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
    return ++this.zF;
  }
  /**
   * Registers a WebGPU resource and assigns it a unique handle.
   *
   * @param obj - The WebGPU resource to register
   * @returns The unique handle for the registered resource
   */
  pD(obj) {
    const handle = this.getResourceNumber();
    obj._resourceUid = handle;
    this.wL.set(handle, obj);
    return handle;
  }
  /**
   * Gets the current canvas size as a tuple of width and height.
   *
   * @returns A tuple containing [width, height] of the canvas
   */
  getCanvasSize() {
    const canvas = this.jH.canvas;
    return [canvas.width, canvas.height];
  }
  getMaxMaterialTexturesPerShaderStage() {
    const max = this.jH.gpuDevice.limits.maxSampledTexturesPerShaderStage;
    return { vertex: max, pixel: max };
  }
  /**
   * Returns how many samplers a shader stage can read. A material whose sampler bindings
   * (`Material._getSamplerAssignment`) exceed it is not drawn.
   */
  getMaxSamplersPerShaderStage() {
    return this.jH.gpuDevice.limits.maxSamplersPerShaderStage;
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
    return this.nF.createTextureFromImageBitmapData(imageData, {
      internalFormat,
      width,
      height,
      generateMipmap
    });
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
    return this.nF.createTextureFromDataUri(dataUri, { internalFormat, generateMipmap });
  }
  /**
   * Generates the mip levels of a 2D texture from its base level.
   * The levels generated are those the texture was allocated with; a single-level texture is left unchanged.
   *
   * @param textureHandle - Handle to the texture resource
   * @param _width - Unused; the size and level count come from the texture
   * @param _height - Unused; the size and level count come from the texture
   */
  generateMipmaps2d(textureHandle, _width, _height) {
    this.nF.generateMipmaps2d(textureHandle, _width, _height);
  }
  /**
   * Generates the mip levels of all 6 faces of a cube texture from their base levels.
   * The levels generated are those the texture was allocated with; a single-level texture is left unchanged.
   *
   * @param textureHandle - Handle to the cube texture resource
   * @param _width - Unused; the size and level count come from the texture
   * @param _height - Unused; the size and level count come from the texture
   */
  generateMipmapsCube(textureHandle, _width, _height) {
    this.nF.generateMipmapsCube(textureHandle, _width, _height);
  }
  /**
   * Reads the pixels of a texture (typically a render target) as RGBA8.
   * rgba8unorm textures are copied as they are stored; other color formats are converted to rgba8unorm.
   *
   * @param textureHandle - Handle to the texture resource
   * @param width - Width of the texture region to read
   * @param height - Height of the texture region to read
   * @param frameBufferUid - Not used by WebGPU
   * @param colorAttachmentIndex - Not used by WebGPU
   * @returns Promise that resolves to the pixel data, `width * 4` bytes per row
   */
  getTexturePixelData(textureHandle, width, height, frameBufferUid, colorAttachmentIndex) {
    return this.EL.getTexturePixelData(
      textureHandle,
      width,
      height,
      frameBufferUid,
      colorAttachmentIndex
    );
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
   * Reads a region of mip level 0 of a 2D texture as RGBA8.
   * The texels are copied through a draw, so the texture does not need COPY_SRC usage and any color format can be
   * read; floating-point values are clamped to [0, 1]. Texels outside the texture are returned as zero.
   *
   * @param textureHandle - Handle to the texture to read from
   * @param x - X offset of the region, in texels from the left
   * @param y - Y offset of the region, in texels from the first row
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns Promise resolving to the pixel data, `width * 4` bytes per row
   */
  getPixelDataFromTextureAsync(textureHandle, x, y, width, height) {
    return this.EL.getPixelDataFromTextureAsync(textureHandle, x, y, width, height);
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
  getCubeTexturePixelData(textureHandle, width, height, faceIndex) {
    return this.xF.getCubeTexturePixelData(textureHandle, width, height, faceIndex);
  }
  /**
   * Generates mipmaps for a texture using render passes (including CubeMap support).
   * This is an optimized method adapted from WebGPU best practices that uses
   * a custom shader to generate each mipmap level from the previous one.
   *
   * @remarks
   * Adapted from: https://toji.dev/webgpu-best-practices/img-textures#generating-mipmaps
   *
   * The levels and the format are taken from the texture, so a single-level texture is left unchanged.
   *
   * @param texture - The GPU texture to generate mipmaps for
   * @param _textureDescriptor - Unused; kept for compatibility. The level count and the format come from the texture
   */
  generateMipmaps(texture, _textureDescriptor) {
    this.nF.generateMipmaps(texture, _textureDescriptor);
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
    return this.nF.createTextureSampler({ magFilter, minFilter, wrapS, wrapT, wrapR, anisotropy });
  }
  /**
   * Creates a WebGPU vertex buffer from an accessor containing vertex data.
   * The buffer is created with the appropriate size and the data is uploaded immediately.
   *
   * @param accessor - Accessor containing the vertex data to upload
   * @returns Handle to the created vertex buffer
   */
  createVertexBuffer(accessor) {
    return this.oF.createVertexBuffer(accessor);
  }
  /**
   * Creates a WebGPU vertex buffer from a typed array.
   * This is a more direct method when you have raw typed array data.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns Handle to the created vertex buffer resource
   */
  createVertexBufferFromTypedArray(typedArray) {
    return this.oF.createVertexBufferFromTypedArray(typedArray);
  }
  /**
   * Returns the WebGPU vertex format for an attribute accessor.
   * An accessor with the normalized flag uses a unorm/snorm format so that the GPU converts
   * its integer data to the [0, 1] / [-1, 1] range before the vertex shader reads it.
   *
   * @param accessor - Accessor of the vertex attribute
   * @returns The vertex format to declare in the pipeline layout
   */
  static RL(accessor) {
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
      if (prefix !== "" && _WebGpuResourceRepository.QL.has(normalizedFormat)) {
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
    return this.oF.createIndexBuffer(accessor);
  }
  /**
   * Returns the buffer range of a vertex or index buffer handle.
   * @internal
   */
  _getVertexBufferRange(resourceHandle) {
    return this.oF._getVertexBufferRange(resourceHandle);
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
    this.oF.updateVertexBuffer(accessor, resourceHandle);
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
    this.oF.updateIndexBuffer(accessor, resourceHandle);
  }
  /**
   * Deletes a vertex buffer and releases its range of the vertex buffer arena.
   *
   * @param resourceHandle - Handle to the vertex buffer to delete
   * @throws Error if the vertex buffer is not found
   */
  deleteVertexBuffer(resourceHandle) {
    this.oF.deleteVertexBuffer(resourceHandle);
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
    return this.oF.createVertexBufferAndIndexBuffer(primitive);
  }
  /**
   * Updates the vertex and index buffers for a primitive with new data.
   * This method updates all existing buffers with fresh data from the primitive.
   *
   * @param primitive - The primitive containing the updated vertex and index data
   * @param vertexHandles - Object containing the handles to the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive, vertexHandles) {
    this.oF.updateVertexBufferAndIndexBuffer(primitive, vertexHandles);
  }
  /**
   * Deletes all vertex data resources (vertex and index buffers) associated with vertex handles.
   * This method destroys both vertex buffers and index buffers to free GPU memory.
   *
   * @param vertexHandles - Object containing handles to the vertex data resources to delete
   */
  deleteVertexDataResources(vertexHandles) {
    this.oF.deleteVertexDataResources(vertexHandles);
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
    this.oF.setVertexDataToPipeline({ vboHandles }, primitive);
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
    return this.zL.createShaderProgram({ config, engine, material, vertexShaderStr, fragmentShaderStr });
  }
  /**
   * Clears the framebuffer with the specified clear values.
   * This method is executed when the render pass has no entities to render,
   * but still needs to perform clear operations.
   *
   * @param renderPass - The render pass containing clear settings and target framebuffer
   */
  clearFrameBuffer(engine, renderPass, displayIdx) {
    this.yL.clearFrameBuffer(engine, renderPass, displayIdx);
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
    this.OL.draw(engine, primitive, material, renderPass, cameraId, zWrite, _displayIdx, options);
  }
  /**
   * Notifies the GPU culling that the GPU instance data (transforms, visibility, cameras) was uploaded, so the
   * culling runs again in this frame.
   * @internal
   */
  _markGpuCullingInputsDirty() {
    var _a;
    (_a = this.xL) == null ? void 0 : _a.markInputsDirty();
  }
  /**
   * The GPU culling of the instances, if it was created (for tests and statistics).
   * @internal
   */
  _getGpuCulling() {
    return this.xL;
  }
  /**
   * Releases the GPU culling resources. The render bundles recording culled draws are dropped with them.
   * @internal
   */
  _destroyGpuCulling() {
    if (this.xL == null) {
      return;
    }
    this.wH();
    this.xL.destroy();
    this.xL = void 0;
  }
  getEffekseerRenderPassOptions(engine, renderPass, displayIdx = 0) {
    return this.yL.getEffekseerRenderPassOptions(engine, renderPass, displayIdx);
  }
  getOrCreateRenderPassEncoderForEffekseerExternalRendering(engine, renderPass, displayIdx) {
    return this.yL.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
      engine,
      renderPass,
      displayIdx
    );
  }
  /**
   * Returns the GPU timer, creating it on first use.
   * @internal Use Engine.gpuTimerEnabled and Engine.gpuTimeMilliseconds instead.
   */
  _getGpuTimer() {
    return this.aA.getOrCreateGpuTimer();
  }
  /**
   * Drops every cached render bundle. The GPU culling allocations of the dropped bundles are released after the
   * frame (a dropped bundle may already have been executed in it).
   */
  CL() {
    this.yL.flushRenderPassWork();
  }
  wH() {
    var _a;
    this.mI.clearCache();
    (_a = this.xL) == null ? void 0 : _a.retireAllBundles();
  }
  PL(engine) {
    if (this.AL || engine.config.isGpuCullingEnabled !== this.FL || engine.config.isComputeSkinningEnabled !== this.GL || MeshRendererComponent._isFrustumCullingEnabled !== this.HL) {
      this.wH();
      engine.engineState.webgpuRenderBundleMode = false;
      this.AL = false;
      this.FL = engine.config.isGpuCullingEnabled;
      this.GL = engine.config.isComputeSkinningEnabled;
      this.HL = MeshRendererComponent._isFrustumCullingEnabled;
    }
    if (this.BL.isStorageBindGroupStale()) {
      this.wH();
      engine.engineState.webgpuRenderBundleMode = false;
    }
    if (engine.materialRepository.bindingStateVersion !== this.IL || CameraComponent.getCurrent(engine) !== this.JL || EntityRepository.updateCount !== this.KL || Primitive.variantUpdateCount !== this.LL || MeshRendererComponent.updateCount !== this.ML || engine.environmentRepository.bindingVersion !== this.NL) {
      this.wH();
      engine.engineState.webgpuRenderBundleMode = false;
      this.JL = CameraComponent.getCurrent(engine);
      this.IL = engine.materialRepository.bindingStateVersion;
      this.KL = EntityRepository.updateCount;
      this.LL = Primitive.variantUpdateCount;
      this.ML = MeshRendererComponent.updateCount;
      this.NL = engine.environmentRepository.bindingVersion;
    }
  }
  /** Notifies the start of a frame to the render bundle cache. */
  beginRenderBundleFrame() {
    this.mI.beginFrame();
  }
  /**
   * Draws a render pass with its cached render bundles, recording the missing ones.
   * See WebGpuRenderBundles.renderWithRenderBundles.
   */
  renderWithRenderBundles(engine, renderPass, displayIdx, recordPart, executesImmediately) {
    return this.mI.renderWithRenderBundles(
      engine,
      renderPass,
      displayIdx,
      recordPart,
      executesImmediately
    );
  }
  endRenderPassEncoderForExternalRendering() {
    this.yL.endRenderPassEncoderForExternalRendering();
  }
  getOrCreateRenderPipeline(renderPipelineId, pipelineLayoutKey, pipelineLayout, primitive, material, renderPass, zWrite, options = {}) {
    return this.zL.getOrCreateRenderPipeline(
      renderPipelineId,
      pipelineLayoutKey,
      pipelineLayout,
      primitive,
      material,
      renderPass,
      zWrite,
      options
    );
  }
  /**
   * Submits all recorded commands to the GPU queue and resets the command encoder.
   * This method must be called to execute any recorded rendering commands.
   */
  flush() {
    this.aA.flush();
  }
  setColorWriteMask(material) {
    return this.zL.setColorWriteMask(material);
  }
  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat) {
    return this.xF.createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat);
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
    return this.xF.createCubeTexture(engine, mipLevelCount, images, width, height);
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
    return this.nF.createTextureArray(
      width,
      height,
      arrayLength,
      mipLevelCount,
      internalFormat,
      _format,
      _type,
      imageData
    );
  }
  /**
   * Creates a storage buffer from a Float32Array and registers it as a WebGPU resource.
   * Storage buffers are used for storing large amounts of data accessible from shaders.
   *
   * @param gpuInstanceDataBuffers - The buffers containing the data to store
   * @returns Handle to the created storage buffer resource
   */
  createStorageBuffer(gpuInstanceDataBuffers) {
    return this.CH.createStorageBuffer(gpuInstanceDataBuffers);
  }
  /**
   * Updates an existing storage buffer with new data.
   * Only updates the specified number of components to optimize data transfer.
   *
   * @param storageBufferHandle - Handle to the storage buffer to update
   * @param gpuInstanceDataBuffers - New data to write to the buffer
   */
  updateStorageBuffer(storageBufferHandle, gpuInstanceDataBuffers, excludedByteRanges = []) {
    this.CH.updateStorageBuffer(storageBufferHandle, gpuInstanceDataBuffers, excludedByteRanges);
  }
  /**
   * Writes byte ranges of the GPU instance data to the storage buffer.
   *
   * @param storageBufferHandle - Handle to the storage buffer
   * @param gpuInstanceDataBuffers - The GPU instance data buffers (layers)
   * @param byteRanges - The ranges `[start, end)` in the concatenated layers. A range must not span layers.
   */
  updateStorageBufferRanges(storageBufferHandle, gpuInstanceDataBuffers, byteRanges) {
    this.CH.updateStorageBufferRanges(storageBufferHandle, gpuInstanceDataBuffers, byteRanges);
  }
  /**
   * The storage buffer of the GPU instance data (bound at group 0, binding 0 of the render pipelines).
   *
   * @internal
   */
  _getStorageBuffer() {
    return this.CH.getStorageBuffer();
  }
  destroyStorageBuffer(storageBufferHandle) {
    this.CH.destroyStorageBuffer(storageBufferHandle);
  }
  createStorageBlendShapeBuffer(inputArray) {
    return this.CH.createStorageBlendShapeBuffer(inputArray);
  }
  deleteStorageBlendShapeBuffer(storageBufferHandle) {
    this.CH.deleteStorageBlendShapeBuffer(storageBufferHandle);
  }
  updateStorageBlendShapeBuffer(storageBufferHandle, inputArray, updateComponentSize) {
    this.CH.updateStorageBlendShapeBuffer(storageBufferHandle, inputArray, updateComponentSize);
  }
  createBindGroupLayoutForDrawParameters() {
    this.WH.createBindGroupLayoutForDrawParameters();
  }
  /**
   * Selects the draw parameters (group 3) for the next draw().
   *
   * The parameters are stored in an immutable uniform buffer shared by every draw with the same values,
   * so consecutive draws of the same material and camera keep the same bind group.
   *
   * @param materialSid - The material SID
   * @param cameraSID - The camera component SID
   * @param environmentSID - The slot of the environment table of the render pass (see `Environment`)
   * @param currentPrimitiveIdx - The index of the primitive among the primitives with morph targets
   * @param morphTargetNumber - The number of morph targets of the primitive
   * @param deformedVertexOffset - The offset of the primitive in the deformed vertices of its mesh instance (see
   *   processGeometry), for a draw of the vertices deformed by the GPU culling's compute shader
   */
  setDrawParameters(materialSid, cameraSID, environmentSID, currentPrimitiveIdx, morphTargetNumber, deformedVertexOffset = 0) {
    this.WH.setDrawParameters(
      materialSid,
      cameraSID,
      environmentSID,
      currentPrimitiveIdx,
      morphTargetNumber,
      deformedVertexOffset
    );
  }
  createUniformMorphOffsetsBuffer(sizeInByte) {
    return this.CH.createUniformMorphOffsetsBuffer(sizeInByte);
  }
  updateUniformMorphOffsetsBuffer(inputArray, elementNum) {
    this.CH.updateUniformMorphOffsetsBuffer(inputArray, elementNum);
  }
  createUniformMorphWeightsBuffer(sizeInByte) {
    return this.CH.createUniformMorphWeightsBuffer(sizeInByte);
  }
  updateUniformMorphWeightsBuffer(inputArray, elementNum) {
    this.CH.updateUniformMorphWeightsBuffer(inputArray, elementNum);
  }
  deleteUniformBuffer(uniformBufferHandle) {
    this.CH.deleteUniformBuffer(uniformBufferHandle);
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
    return this.nF.createTextureFromHTMLImageElement(imageData, {
      internalFormat,
      width,
      height,
      generateMipmap
    });
  }
  /**
   * create CompressedTextureFromBasis
   * @param basisFile
   * @returns
   */
  createCompressedTextureFromBasis(basisFile) {
    return this.dH.createCompressedTextureFromBasis(basisFile);
  }
  /**
   * Create and bind compressed texture object
   * @param textureDataArray transcoded texture data for each mipmaps(levels)
   * @param compressionTextureType
   */
  createCompressedTexture(textureDataArray, compressionTextureType) {
    return this.dH.createCompressedTexture(textureDataArray, compressionTextureType);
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
    return this.nF.allocateTexture({ format, width, height, mipLevelCount });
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
    return this.nF.loadImageToMipLevelOfTexture2D({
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
    });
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
    return this.nF.createRenderTargetTexture({ width, height, mipLevelCount, format });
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
    return this.nF.createRenderTargetTextureArray({ width, height, internalFormat, arrayLength });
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
    return this.nF.createRenderTargetTextureCube({ width, height, mipLevelCount, format });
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
    const gpuDevice = this.jH.gpuDevice;
    const textureDescriptor = {
      size: [width, height, 1],
      format: internalFormat.webgpu,
      sampleCount: isMSAA ? sampleCountMSAA : 1,
      usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT
    };
    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    const textureHandle = this.pD(gpuTexture);
    return textureHandle;
  }
  /**
   * delete a RenderBuffer
   * @param renderBufferUid
   */
  deleteRenderBuffer(renderBufferUid) {
    this.flush();
    this.clearCache();
    const texture = this.wL.get(renderBufferUid);
    if (texture != null) {
      texture.destroy();
      this.wL.delete(renderBufferUid);
    }
  }
  /**
   * copy Texture Data
   * @param fromTexture
   * @param toTexture
   */
  copyTextureData(fromTexture, toTexture) {
    const from = this.wL.get(fromTexture);
    const to = this.wL.get(toTexture);
    this.CL();
    this.aA.getCommandEncoder().copyTextureToTexture(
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
    const texture = this.wL.get(textureHandle);
    if (texture.mipLevelCount > 1) {
      return true;
    }
    return false;
  }
  duplicateTextureAsMipmapped(fromTexture) {
    const gpuDevice = this.jH.gpuDevice;
    const texture = this.wL.get(fromTexture);
    const textureDescriptor = {
      size: {
        width: texture.width,
        height: texture.height,
        depthOrArrayLayers: texture.depthOrArrayLayers
      },
      mipLevelCount: MathUtil.getMipLevelCount(texture.width, texture.height),
      format: texture.format,
      usage: texture.usage
    };
    const newTexture = gpuDevice.createTexture(textureDescriptor);
    this.CL();
    this.aA.getCommandEncoder().copyTextureToTexture(
      { texture },
      { texture: newTexture },
      { width: texture.width, height: texture.height, depthOrArrayLayers: 1 }
    );
    const textureHandle = this.pD(newTexture);
    const textureViewHandle = this.pD(newTexture.createView());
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
    return this.nF.createTextureView2d(textureHandle);
  }
  /**
   * Creates a texture view suitable for use as a render target.
   * This view targets only the base mip level and first array layer.
   *
   * @param textureHandle - Handle to the source texture
   * @returns Handle to the created render target texture view
   */
  createTextureViewAsRenderTarget(textureHandle) {
    return this.nF.createTextureViewAsRenderTarget(textureHandle);
  }
  /**
   * Creates a cube texture view from a cube texture resource.
   * This view exposes all 6 faces of the cube texture for sampling.
   *
   * @param textureHandle - Handle to the source cube texture
   * @returns Handle to the created cube texture view
   */
  createTextureViewCube(textureHandle) {
    return this.nF.createTextureViewCube(textureHandle);
  }
  createTextureView2dArray(textureHandle, arrayLayerCount) {
    return this.nF.createTextureView2dArray(textureHandle, arrayLayerCount);
  }
  createTextureView2dArrayAsRenderTarget(textureHandle, arrayIdx, mipLevel) {
    return this.nF.createTextureView2dArrayAsRenderTarget(textureHandle, arrayIdx, mipLevel);
  }
  createCubeTextureViewAsRenderTarget(textureHandle, faceIdx, mipLevel) {
    return this.nF.createCubeTextureViewAsRenderTarget(textureHandle, faceIdx, mipLevel);
  }
  deleteTexture(textureHandle) {
    this.flush();
    this.clearCache();
    const texture = this.wL.get(textureHandle);
    if (texture == null) {
      return;
    }
    this.DL.forgetTexture(texture);
    texture.destroy();
    this.wL.delete(textureHandle);
  }
  /**
   * Recreates the system depth texture with the current canvas dimensions.
   * This is called when the canvas is resized or initialized.
   */
  recreateSystemDepthTexture() {
    this.aA.recreateSystemDepthTexture();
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
    const canvas = this.jH.canvas;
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
/**
 * Vertex formats that normalize integer data to floats inside the GPU.
 * WebGPU only provides these formats for two or four components.
 */
_WebGpuResourceRepository.QL = /* @__PURE__ */ new Set([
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9yZXNvdXJjZXMvV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBNZXNoUmVuZGVyZXJDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTWVzaFJlbmRlcmVyL01lc2hSZW5kZXJlckNvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IENvbmZpZyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9Db25maWcnO1xuaW1wb3J0IHsgRW50aXR5UmVwb3NpdG9yeSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9FbnRpdHlSZXBvc2l0b3J5JztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUsIHR5cGUgQ29tcG9uZW50VHlwZUVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHR5cGUgeyBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgdHlwZSB7IEhkcmlGb3JtYXRFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9IZHJpRm9ybWF0JztcbmltcG9ydCB0eXBlIHsgUGl4ZWxGb3JtYXRFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9QaXhlbEZvcm1hdCc7XG5pbXBvcnQgdHlwZSB7IFRleHR1cmVGb3JtYXRFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9UZXh0dXJlRm9ybWF0JztcbmltcG9ydCB0eXBlIHsgVGV4dHVyZVBhcmFtZXRlckVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1RleHR1cmVQYXJhbWV0ZXInO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgTWF0aFV0aWwgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGgvTWF0aFV0aWwnO1xuaW1wb3J0IHR5cGUgeyBWZWN0b3I0IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHR5cGUgeyBBY2Nlc3NvciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWVtb3J5L0FjY2Vzc29yJztcbmltcG9ydCB0eXBlIHsgQnVmZmVyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tZW1vcnkvQnVmZmVyJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBUZXh0dXJlRGF0YSwgVmVydGV4SGFuZGxlcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHtcbiAgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnksXG4gIHR5cGUgRGlyZWN0VGV4dHVyZURhdGEsXG4gIHR5cGUgSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LFxuICB0eXBlIEltYWdlQml0bWFwRGF0YSxcbn0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEZyYW1lQnVmZmVyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9GcmFtZUJ1ZmZlcic7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzUGFydCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzc1BhcnQnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBJUmVuZGVyYWJsZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvSVJlbmRlcmFibGUnO1xuaW1wb3J0IHR5cGUgeyBTYW1wbGVyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB0eXBlIHsgQmFzaXNGaWxlIH0gZnJvbSAnLi4vLi4vdHlwZXMvQmFzaXNUZXh0dXJlJztcbmltcG9ydCB0eXBlIHtcbiAgQ291bnQsXG4gIEluZGV4LFxuICBTaXplLFxuICBUeXBlZEFycmF5LFxuICBXZWJHTFJlc291cmNlSGFuZGxlLFxuICBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbn0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgV2ViR3B1U3RvcmFnZUJ1ZmZlcnMgfSBmcm9tICcuLi9idWZmZXJzL1dlYkdwdVN0b3JhZ2VCdWZmZXJzJztcbmltcG9ydCB7IFdlYkdwdVZlcnRleEJ1ZmZlcnMgfSBmcm9tICcuLi9idWZmZXJzL1dlYkdwdVZlcnRleEJ1ZmZlcnMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVEZXZpY2VXcmFwcGVyIH0gZnJvbSAnLi4vY29udGV4dC9XZWJHcHVEZXZpY2VXcmFwcGVyJztcbmltcG9ydCB7IFdlYkdwdUJpbmRHcm91cHMgfSBmcm9tICcuLi9kcmF3L1dlYkdwdUJpbmRHcm91cHMnO1xuaW1wb3J0IHsgV2ViR3B1RHJhdyB9IGZyb20gJy4uL2RyYXcvV2ViR3B1RHJhdyc7XG5pbXBvcnQgeyBXZWJHcHVEcmF3UGFyYW1ldGVycyB9IGZyb20gJy4uL2RyYXcvV2ViR3B1RHJhd1BhcmFtZXRlcnMnO1xuaW1wb3J0IHsgV2ViR3B1UmVuZGVyQnVuZGxlcyB9IGZyb20gJy4uL2RyYXcvV2ViR3B1UmVuZGVyQnVuZGxlcyc7XG5pbXBvcnQgeyBXZWJHcHVGcmFtZSB9IGZyb20gJy4uL2ZyYW1lL1dlYkdwdUZyYW1lJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1R3B1VGltZXIgfSBmcm9tICcuLi9mcmFtZS9XZWJHcHVHcHVUaW1lcic7XG5pbXBvcnQgeyBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMgfSBmcm9tICcuLi9mcmFtZS9XZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMnO1xuaW1wb3J0IHsgV2ViR3B1R3B1Q3VsbGluZyB9IGZyb20gJy4uL2dwdURyaXZlbi9XZWJHcHVHcHVDdWxsaW5nJztcbmltcG9ydCB7IFdlYkdwdVJlbmRlclBpcGVsaW5lcyB9IGZyb20gJy4uL3BpcGVsaW5lcy9XZWJHcHVSZW5kZXJQaXBlbGluZXMnO1xuaW1wb3J0IHsgV2ViR3B1Q29tcHJlc3NlZFRleHR1cmVzIH0gZnJvbSAnLi4vdGV4dHVyZXMvV2ViR3B1Q29tcHJlc3NlZFRleHR1cmVzJztcbmltcG9ydCB7IFdlYkdwdUN1YmVUZXh0dXJlcyB9IGZyb20gJy4uL3RleHR1cmVzL1dlYkdwdUN1YmVUZXh0dXJlcyc7XG5pbXBvcnQgeyBXZWJHcHVNaXBtYXBHZW5lcmF0b3IgfSBmcm9tICcuLi90ZXh0dXJlcy9XZWJHcHVNaXBtYXBHZW5lcmF0b3InO1xuaW1wb3J0IHsgV2ViR3B1VGV4dHVyZVJlYWRiYWNrIH0gZnJvbSAnLi4vdGV4dHVyZXMvV2ViR3B1VGV4dHVyZVJlYWRiYWNrJztcbmltcG9ydCB7IFdlYkdwdVRleHR1cmVzIH0gZnJvbSAnLi4vdGV4dHVyZXMvV2ViR3B1VGV4dHVyZXMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVCdWZmZXJSYW5nZSB9IGZyb20gJy4vV2ViR3B1QnVmZmVyQXJlbmEnO1xuXG5leHBvcnQgdHlwZSBXZWJHcHVSZXNvdXJjZSA9XG4gIHwgR1BVVGV4dHVyZVxuICB8IEdQVUJ1ZmZlclxuICB8IEdQVVNhbXBsZXJcbiAgfCBHUFVUZXh0dXJlVmlld1xuICB8IEdQVUJ1ZmZlckJpbmRpbmdcbiAgfCBHUFVSZW5kZXJQaXBlbGluZVxuICB8IEdQVUNvbXB1dGVQaXBlbGluZVxuICB8IEdQVUJpbmRHcm91cExheW91dFxuICB8IEdQVUJpbmRHcm91cFxuICB8IEdQVVNoYWRlck1vZHVsZVxuICB8IEdQVUNvbW1hbmRFbmNvZGVyXG4gIHwgR1BVQ29tcHV0ZVBhc3NFbmNvZGVyXG4gIHwgR1BVUmVuZGVyUGFzc0VuY29kZXJcbiAgfCBHUFVDb21wdXRlUGlwZWxpbmVcbiAgfCBHUFVSZW5kZXJQaXBlbGluZVxuICB8IEdQVVF1ZXJ5U2V0XG4gIHwgb2JqZWN0O1xuXG5jb25zdCBfSUJMX0RJRkZVU0VfQ1VCRV9URVhUVVJFX0JJTkRJTkdfU0xPVCA9IDE2O1xuY29uc3QgX0lCTF9TUEVDVUxBUl9DVUJFX1RFWFRVUkVfQklORElOR19TTE9UID0gMTc7XG5cbi8vIEtpbmRzIG9mIGF0dGFjaG1lbnQgc2V0cyBhIHJlbmRlciBwYXNzIGVuY29kZXIgY2FuIHRhcmdldC4gUmVuZGVyIHBhc3NlcyBhcmUgbWVyZ2VkIGludG8gYW5cbi8vIG9wZW4gZW5jb2RlciBvbmx5IHdoZW4gYm90aCB0aGUga2luZCBhbmQgZXZlcnkgYXR0YWNobWVudCB2aWV3IG1hdGNoLlxuLyoqXG4gKiBXZWJHUFUgUmVzb3VyY2UgUmVwb3NpdG9yeSB0aGF0IG1hbmFnZXMgV2ViR1BVIHJlc291cmNlcyBhbmQgcHJvdmlkZXMgcmVuZGVyaW5nIGZ1bmN0aW9uYWxpdHkuXG4gKiBUaGlzIGNsYXNzIHNlcnZlcyBhcyBhIGNlbnRyYWwgaHViIGZvciBjcmVhdGluZywgbWFuYWdpbmcsIGFuZCB1dGlsaXppbmcgV2ViR1BVIHJlc291cmNlc1xuICogc3VjaCBhcyB0ZXh0dXJlcywgYnVmZmVycywgcGlwZWxpbmVzLCBhbmQgcmVuZGVyIHBhc3Nlcy5cbiAqXG4gKiBAZXh0ZW5kcyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeVxuICogQGltcGxlbWVudHMgSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5XG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgZXh0ZW5kcyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSBpbXBsZW1lbnRzIElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB7XG4gIHByaXZhdGUgX193ZWJHcHVSZXNvdXJjZXM6IE1hcDxXZWJHTFJlc291cmNlSGFuZGxlLCBXZWJHcHVSZXNvdXJjZT4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19yZXNvdXJjZUNvdW50ZXI6IG51bWJlciA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICBwcml2YXRlIGdldCBfX3dlYkdwdURldmljZVdyYXBwZXIoKTogV2ViR3B1RGV2aWNlV3JhcHBlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19mcmFtZS5nZXREZXZpY2VXcmFwcGVyKCk7XG4gIH1cbiAgcHJpdmF0ZSBfX2N1YmVUZXh0dXJlcyA9IG5ldyBXZWJHcHVDdWJlVGV4dHVyZXMoe1xuICAgIGdldERldmljZVdyYXBwZXI6ICgpID0+IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyLFxuICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShvYmopLFxuICAgIGdldFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoaGFuZGxlKSxcbiAgfSk7XG4gIHByaXZhdGUgX19jb21wcmVzc2VkVGV4dHVyZXMgPSBuZXcgV2ViR3B1Q29tcHJlc3NlZFRleHR1cmVzKHtcbiAgICBnZXREZXZpY2VXcmFwcGVyOiAoKSA9PiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlcixcbiAgICByZWdpc3RlclJlc291cmNlOiBvYmogPT4gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2Uob2JqKSxcbiAgfSk7XG4gIHByaXZhdGUgX190ZXh0dXJlcyA9IG5ldyBXZWJHcHVUZXh0dXJlcyh7XG4gICAgZ2V0RGV2aWNlV3JhcHBlcjogKCkgPT4gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0UmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChoYW5kbGUpLFxuICAgIGdldE1pcG1hcEdlbmVyYXRvcjogKCkgPT4gdGhpcy5fX21pcG1hcEdlbmVyYXRvcixcbiAgfSk7XG4gIHByaXZhdGUgX19mcmFtZTogV2ViR3B1RnJhbWUgPSBuZXcgV2ViR3B1RnJhbWUoe1xuICAgIGdldFJlbmRlclBhc3NFbmNvZGVyczogKCkgPT4gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVycyxcbiAgICBnZXRHcHVDdWxsaW5nOiAoKSA9PiB0aGlzLl9fZ3B1Q3VsbGluZyxcbiAgICBnZXRTdG9yYWdlQnVmZmVyczogKCkgPT4gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLFxuICAgIG1hcmtHcHVDdWxsaW5nUmVzZXRQZW5kaW5nOiAoKSA9PiB7XG4gICAgICB0aGlzLl9faXNHcHVDdWxsaW5nUmVzZXRQZW5kaW5nID0gdHJ1ZTtcbiAgICB9LFxuICAgIGNsZWFyUmVuZGVyQnVuZGxlQ2FjaGU6ICgpID0+IHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCksXG4gIH0pO1xuICBwcml2YXRlIF9fZHJhdzogV2ViR3B1RHJhdyA9IG5ldyBXZWJHcHVEcmF3KHtcbiAgICBnZXRCaW5kR3JvdXBzOiAoKSA9PiB0aGlzLl9fYmluZEdyb3VwcyxcbiAgICBnZXRSZW5kZXJQaXBlbGluZXM6ICgpID0+IHRoaXMuX19yZW5kZXJQaXBlbGluZXMsXG4gICAgZ2V0UmVuZGVyQnVuZGxlczogKCkgPT4gdGhpcy5fX3JlbmRlckJ1bmRsZXMsXG4gICAgZ2V0RHJhd1BhcmFtZXRlcnM6ICgpID0+IHRoaXMuX19kcmF3UGFyYW1ldGVycyxcbiAgICBnZXRWZXJ0ZXhCdWZmZXJzOiAoKSA9PiB0aGlzLl9fdmVydGV4QnVmZmVycyxcbiAgICBnZXRHcHVDdWxsaW5nOiAoKSA9PiB0aGlzLl9fZ3B1Q3VsbGluZyxcbiAgfSk7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2RlcnM6IFdlYkdwdVJlbmRlclBhc3NFbmNvZGVycyA9IG5ldyBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMoe1xuICAgIGdldERldmljZVdyYXBwZXI6ICgpID0+IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyLFxuICAgIGdldENvbW1hbmRFbmNvZGVyOiAoKSA9PiB0aGlzLl9fZnJhbWUuZ2V0Q29tbWFuZEVuY29kZXIoKSxcbiAgICBnZXRSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KGhhbmRsZSksXG4gICAgZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldzogKCkgPT4gdGhpcy5fX2ZyYW1lLmdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKSxcbiAgICBnZXRHcHVUaW1lcjogKCkgPT4gdGhpcy5fX2ZyYW1lLmdldEdwdVRpbWVyKCksXG4gICAgZ2V0UmVuZGVyQnVuZGxlczogKCkgPT4gdGhpcy5fX3JlbmRlckJ1bmRsZXMsXG4gIH0pO1xuICBwcml2YXRlIF9fcmVuZGVyQnVuZGxlczogV2ViR3B1UmVuZGVyQnVuZGxlcyA9IG5ldyBXZWJHcHVSZW5kZXJCdW5kbGVzKHtcbiAgICBnZXREZXZpY2VXcmFwcGVyOiAoKSA9PiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlcixcbiAgICBnZXRSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KGhhbmRsZSksXG4gICAgZ2V0U3lzdGVtRGVwdGhUZXh0dXJlOiAoKSA9PiB0aGlzLl9fZnJhbWUuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlKCksXG4gICAgZ2V0R3B1Q3VsbGluZzogKCkgPT4gdGhpcy5fX2dwdUN1bGxpbmcsXG4gICAgZW5zdXJlR3B1Q3VsbGluZzogKCkgPT4gKHRoaXMuX19ncHVDdWxsaW5nID8/PSBuZXcgV2ViR3B1R3B1Q3VsbGluZyh0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlKSksXG4gICAgZ2V0UmVuZGVyUGFzc0VuY29kZXI6ICgpID0+IHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcnMuZ2V0UmVuZGVyUGFzc0VuY29kZXIoKSxcbiAgICBlbnN1cmVSZW5kZXJQYXNzRW5jb2RlcjogKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCkgPT5cbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcnMuY3JlYXRlUmVuZGVyUGFzc0VuY29kZXIoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KSxcbiAgICBwcmVwYXJlUmVuZGVyQnVuZGxlczogZW5naW5lID0+IHRoaXMuX190b0NsZWFyUmVuZGVyQnVuZGxlcyhlbmdpbmUpLFxuICAgIGNsZWFyUmVuZGVyQnVuZGxlQ2FjaGU6ICgpID0+IHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCksXG4gIH0pO1xuICBwcml2YXRlIF9fcmVuZGVyUGlwZWxpbmVzID0gbmV3IFdlYkdwdVJlbmRlclBpcGVsaW5lcyh7XG4gICAgZ2V0RGV2aWNlV3JhcHBlcjogKCkgPT4gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0UmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChoYW5kbGUpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX2JpbmRHcm91cHMgPSBuZXcgV2ViR3B1QmluZEdyb3Vwcyh7XG4gICAgZ2V0RGV2aWNlV3JhcHBlcjogKCkgPT4gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIsXG4gICAgZ2V0UmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChoYW5kbGUpLFxuICAgIGdldEdwdUN1bGxpbmc6ICgpID0+IHRoaXMuX19ncHVDdWxsaW5nLFxuICAgIGdldFN0b3JhZ2VCdWZmZXJzOiAoKSA9PiB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMsXG4gICAgZ2V0RHJhd1BhcmFtZXRlcnM6ICgpID0+IHRoaXMuX19kcmF3UGFyYW1ldGVycyxcbiAgICBjbGVhclJlbmRlckJ1bmRsZUNhY2hlOiAoKSA9PiB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX2RyYXdQYXJhbWV0ZXJzID0gbmV3IFdlYkdwdURyYXdQYXJhbWV0ZXJzKHtcbiAgICBnZXREZXZpY2VXcmFwcGVyOiAoKSA9PiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlcixcbiAgfSk7XG4gIHByaXZhdGUgX19zdG9yYWdlQnVmZmVycyA9IG5ldyBXZWJHcHVTdG9yYWdlQnVmZmVycyh7XG4gICAgZ2V0RGV2aWNlV3JhcHBlcjogKCkgPT4gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0UmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChoYW5kbGUpLFxuICAgIGRlbGV0ZVJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5kZWxldGUoaGFuZGxlKSxcbiAgfSk7XG4gIHByaXZhdGUgX192ZXJ0ZXhCdWZmZXJzID0gbmV3IFdlYkdwdVZlcnRleEJ1ZmZlcnMoe1xuICAgIGdldERldmljZVdyYXBwZXI6ICgpID0+IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyLFxuICAgIGdldFJlc291cmNlTnVtYmVyOiAoKSA9PiB0aGlzLmdldFJlc291cmNlTnVtYmVyKCksXG4gICAgY2xlYXJSZW5kZXJCdW5kbGVDYWNoZTogKCkgPT4gdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKSxcbiAgfSk7XG4gIHByaXZhdGUgX190ZXh0dXJlUmVhZGJhY2sgPSBuZXcgV2ViR3B1VGV4dHVyZVJlYWRiYWNrKHtcbiAgICBnZXREZXZpY2VXcmFwcGVyOiAoKSA9PiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlcixcbiAgICBnZXRSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KGhhbmRsZSksXG4gICAgaXNSZW5kZXJUYXJnZXQ6IHRleHR1cmUgPT4gdGhpcy5fX3RleHR1cmVzLmlzUmVuZGVyVGFyZ2V0KHRleHR1cmUpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX21pcG1hcEdlbmVyYXRvciA9IG5ldyBXZWJHcHVNaXBtYXBHZW5lcmF0b3Ioe1xuICAgIGdldERldmljZVdyYXBwZXI6ICgpID0+IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyLFxuICAgIGZsdXNoUmVuZGVyUGFzc1dvcms6ICgpID0+IHRoaXMuX19mbHVzaFJlbmRlclBhc3NXb3JrKCksXG4gICAgZ2V0Q29tbWFuZEVuY29kZXI6ICgpID0+IHRoaXMuX19mcmFtZS5nZXRDb21tYW5kRW5jb2RlcigpLFxuICB9KTtcbiAgLyoqXG4gICAqIFZlcnRleCBhbmQgaW5kZXggZGF0YSBvZiBhbGwgcHJpbWl0aXZlcyAoYW5kIHRoZSBwZXItbWVzaCBpbnN0YW5jZSBidWZmZXJzKSwgcGFja2VkIGludG8gYSBmZXdcbiAgICogbGFyZ2UgR1BVIGJ1ZmZlcnMuIEVhY2ggaGFuZGxlIG1hcHMgdG8gYSByYW5nZSBvZiBvbmUgb2YgdGhlbS5cbiAgICovXG4gIC8qKiBNZWFzdXJlcyB0aGUgR1BVIHRpbWUgb2YgZnJhbWVzOyBjcmVhdGVkIG9uIGZpcnN0IHVzZSAoc2VlIEVuZ2luZS5ncHVUaW1lckVuYWJsZWQpLiAqL1xuICAvKiogQ2FjaGVkIGBncHVEZXZpY2UucXVldWVgIChbU2FtZU9iamVjdF0pLCByZWFkIG9uIGV2ZXJ5IGZyYW1lIGJ5IGZsdXNoKCkuICovXG4gIC8qKlxuICAgKiBUaGUgR1BVIGZydXN0dW0gY3VsbGluZyBvZiB0aGUgaW5zdGFuY2VzIChDb25maWcuaXNHcHVDdWxsaW5nRW5hYmxlZCksIGNyZWF0ZWQgb24gZmlyc3QgdXNlLiBJdHMgYWxsb2NhdGlvbnNcbiAgICogYXJlIG93bmVkIGJ5IHRoZSByZW5kZXIgYnVuZGxlcyBpbiBgX19yZW5kZXJCdW5kbGVzYCwgc28gZXZlcnkgY2hhbmdlIG9mIHRoYXQgbWFwIGlzIHJlcG9ydGVkIHRvIGl0XG4gICAqIChzZWUgX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKS5cbiAgICovXG4gIHByaXZhdGUgX19ncHVDdWxsaW5nPzogV2ViR3B1R3B1Q3VsbGluZztcbiAgLyoqIFNldCB3aGVuIHRoZSBHUFUgY3VsbGluZyByZWNyZWF0ZWQgaXRzIGJ1ZmZlcnM6IHRoZSByZW5kZXIgYnVuZGxlcyBiaW5kaW5nIHRoZW0gd2VyZSBkcm9wcGVkLiAqL1xuICBwcml2YXRlIF9faXNHcHVDdWxsaW5nUmVzZXRQZW5kaW5nID0gZmFsc2U7XG4gIHByaXZhdGUgX19sYXN0SXNHcHVDdWxsaW5nRW5hYmxlZD86IGJvb2xlYW47XG4gIHByaXZhdGUgX19sYXN0SXNDb21wdXRlU2tpbm5pbmdFbmFibGVkPzogYm9vbGVhbjtcbiAgcHJpdmF0ZSBfX2xhc3RJc0ZydXN0dW1DdWxsaW5nRW5hYmxlZD86IGJvb2xlYW47XG4gIC8qKiBGcmFnbWVudCBtb2R1bGUgb2YgdGhlIGRlcHRoIHByZXBhc3MgcGlwZWxpbmVzIChpdCB3cml0ZXMgbm90aGluZzsgdGhlIGNvbG9yIHRhcmdldHMgdXNlIHdyaXRlTWFzayAwKS4gKi9cblxuICBwcml2YXRlIF9fbGFzdEJpbmRpbmdTdGF0ZVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RDdXJyZW50Q2FtZXJhQ29tcG9uZW50U2lkID0gLTE7XG4gIHByaXZhdGUgX19sYXN0RW50aXR5UmVwb3NpdG9yeVVwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0UHJpbWl0aXZlc01hdGVyaWFsVmFyaWFudFVwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TWVzaFJlbmRlcmVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBUaGUgZW52aXJvbm1lbnQgY3ViZSBtYXBzIGFuZCByZW5kZXIgcGFzcyBlbnZpcm9ubWVudHMgYXJlIHJlY29yZGVkIGluIHRoZSByZW5kZXIgYnVuZGxlcy4gKi9cbiAgcHJpdmF0ZSBfX2xhc3RFbnZpcm9ubWVudEJpbmRpbmdWZXJzaW9uID0gLTE7XG5cbiAgcHJpdmF0ZSBjb25zdHJ1Y3RvcigpIHtcbiAgICBzdXBlcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFycyBhbGwgY2FjaGVkIHJlc291cmNlcyBpbmNsdWRpbmcgcmVuZGVyIHBpcGVsaW5lcywgYmluZCBncm91cHMsIGFuZCByZW5kZXIgYnVuZGxlcy5cbiAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIGNhbGxlZCB3aGVuIHJlc291cmNlcyBuZWVkIHRvIGJlIHJlY3JlYXRlZCBvciB3aGVuIHRoZSByZW5kZXJpbmcgY29udGV4dCBjaGFuZ2VzLlxuICAgKi9cbiAgY2xlYXJDYWNoZSgpIHtcbiAgICB0aGlzLl9fcmVuZGVyUGlwZWxpbmVzLmNsZWFyQ2FjaGUoKTtcbiAgICAvLyBDYWxsZWQgd2hlbiB0ZXh0dXJlcyBhcmUgZGVsZXRlZCwgc28gZHJvcCBldmVyeSBiaW5kIGdyb3VwIHRoYXQgbWF5IGJpbmQgb25lIG9mIHRoZW0uXG4gICAgdGhpcy5fX2JpbmRHcm91cHMuY2xlYXJDYWNoZSgpO1xuICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBhIFdlYkdQVSBkZXZpY2Ugd3JhcHBlciB0byB0aGUgcmVwb3NpdG9yeSBhbmQgaW5pdGlhbGl6ZXMgdGhlIGNvbW1hbmQgZW5jb2Rlci5cbiAgICogVGhpcyBtdXN0IGJlIGNhbGxlZCBiZWZvcmUgdXNpbmcgYW55IFdlYkdQVSBmdW5jdGlvbmFsaXR5LlxuICAgKlxuICAgKiBAcGFyYW0gd2ViR3B1RGV2aWNlV3JhcHBlciAtIFRoZSBXZWJHUFUgZGV2aWNlIHdyYXBwZXIgY29udGFpbmluZyB0aGUgZGV2aWNlIGFuZCBjb250ZXh0XG4gICAqL1xuICBhZGRXZWJHcHVEZXZpY2VXcmFwcGVyKHdlYkdwdURldmljZVdyYXBwZXI6IFdlYkdwdURldmljZVdyYXBwZXIpIHtcbiAgICB0aGlzLl9fZnJhbWUuYWRkRGV2aWNlV3JhcHBlcih3ZWJHcHVEZXZpY2VXcmFwcGVyKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBXZWJHUFUgZGV2aWNlIHdyYXBwZXIgaW5zdGFuY2UuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBXZWJHUFUgZGV2aWNlIHdyYXBwZXJcbiAgICogQHRocm93cyBFcnJvciBpZiB0aGUgZGV2aWNlIHdyYXBwZXIgaGFzIG5vdCBiZWVuIGluaXRpYWxpemVkXG4gICAqL1xuICBnZXRXZWJHcHVEZXZpY2VXcmFwcGVyKCk6IFdlYkdwdURldmljZVdyYXBwZXIge1xuICAgIHJldHVybiB0aGlzLl9fZnJhbWUuZ2V0RGV2aWNlV3JhcHBlcigpITtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LlxuICAgKiBDcmVhdGVzIGEgbmV3IGluc3RhbmNlIGlmIG9uZSBkb2Vzbid0IGV4aXN0LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgc2luZ2xldG9uIGluc3RhbmNlXG4gICAqL1xuICBzdGF0aWMgaW5pdCgpOiBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkge1xuICAgIHJldHVybiBuZXcgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5KCk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgdW5pcXVlIHJlc291cmNlIG51bWJlciBmb3IgdHJhY2tpbmcgV2ViR1BVIHJlc291cmNlcy5cbiAgICpcbiAgICogQHJldHVybnMgQSB1bmlxdWUgcmVzb3VyY2UgaGFuZGxlIG51bWJlclxuICAgKi9cbiAgcHJpdmF0ZSBnZXRSZXNvdXJjZU51bWJlcigpOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuICsrdGhpcy5fX3Jlc291cmNlQ291bnRlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgYSBXZWJHUFUgcmVzb3VyY2UgYW5kIGFzc2lnbnMgaXQgYSB1bmlxdWUgaGFuZGxlLlxuICAgKlxuICAgKiBAcGFyYW0gb2JqIC0gVGhlIFdlYkdQVSByZXNvdXJjZSB0byByZWdpc3RlclxuICAgKiBAcmV0dXJucyBUaGUgdW5pcXVlIGhhbmRsZSBmb3IgdGhlIHJlZ2lzdGVyZWQgcmVzb3VyY2VcbiAgICovXG4gIHByaXZhdGUgX19yZWdpc3RlclJlc291cmNlKG9iajogV2ViR3B1UmVzb3VyY2UpIHtcbiAgICBjb25zdCBoYW5kbGUgPSB0aGlzLmdldFJlc291cmNlTnVtYmVyKCk7XG4gICAgKG9iaiBhcyBhbnkpLl9yZXNvdXJjZVVpZCA9IGhhbmRsZTtcbiAgICB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLnNldChoYW5kbGUsIG9iaik7XG4gICAgcmV0dXJuIGhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IGNhbnZhcyBzaXplIGFzIGEgdHVwbGUgb2Ygd2lkdGggYW5kIGhlaWdodC5cbiAgICpcbiAgICogQHJldHVybnMgQSB0dXBsZSBjb250YWluaW5nIFt3aWR0aCwgaGVpZ2h0XSBvZiB0aGUgY2FudmFzXG4gICAqL1xuICBnZXRDYW52YXNTaXplKCk6IFtTaXplLCBTaXplXSB7XG4gICAgY29uc3QgY2FudmFzID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmNhbnZhcztcbiAgICByZXR1cm4gW2NhbnZhcy53aWR0aCwgY2FudmFzLmhlaWdodF07XG4gIH1cblxuICBnZXRNYXhNYXRlcmlhbFRleHR1cmVzUGVyU2hhZGVyU3RhZ2UoKTogeyByZWFkb25seSB2ZXJ0ZXg6IG51bWJlcjsgcmVhZG9ubHkgcGl4ZWw6IG51bWJlciB9IHwgdW5kZWZpbmVkIHtcbiAgICAvLyBUZXh0dXJlcyB3aG9zZSBzYW1wbGVycyBzYW1wbGUgaWRlbnRpY2FsbHkgc2hhcmUgYSBzYW1wbGVyIGJpbmRpbmcgKE1hdGVyaWFsLl9nZXRTYW1wbGVyQXNzaWdubWVudCksIHNvIHRoZVxuICAgIC8vIHNhbXBsZXJzIGFyZSBjaGVja2VkIHdoZW4gdGhlIHNoYWRlciBwcm9ncmFtIGlzIHNldCB1cCAoZ2V0TWF4U2FtcGxlcnNQZXJTaGFkZXJTdGFnZSkuXG4gICAgY29uc3QgbWF4ID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5saW1pdHMubWF4U2FtcGxlZFRleHR1cmVzUGVyU2hhZGVyU3RhZ2U7XG4gICAgcmV0dXJuIHsgdmVydGV4OiBtYXgsIHBpeGVsOiBtYXggfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIGhvdyBtYW55IHNhbXBsZXJzIGEgc2hhZGVyIHN0YWdlIGNhbiByZWFkLiBBIG1hdGVyaWFsIHdob3NlIHNhbXBsZXIgYmluZGluZ3NcbiAgICogKGBNYXRlcmlhbC5fZ2V0U2FtcGxlckFzc2lnbm1lbnRgKSBleGNlZWQgaXQgaXMgbm90IGRyYXduLlxuICAgKi9cbiAgZ2V0TWF4U2FtcGxlcnNQZXJTaGFkZXJTdGFnZSgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlLmxpbWl0cy5tYXhTYW1wbGVyc1BlclNoYWRlclN0YWdlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBXZWJHUFUgdGV4dHVyZSBmcm9tIEltYWdlQml0bWFwIGRhdGEgd2l0aCBzcGVjaWZpZWQgcGFyYW1ldGVycy5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB0ZXh0dXJlIGNyZWF0aW9uLCBkYXRhIHVwbG9hZCwgYW5kIG9wdGlvbmFsIG1pcG1hcCBnZW5lcmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gaW1hZ2VEYXRhIC0gVGhlIEltYWdlQml0bWFwIGRhdGEgdG8gY3JlYXRlIHRoZSB0ZXh0dXJlIGZyb21cbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGNvbnRhaW5pbmcgdGV4dHVyZSBwYXJhbWV0ZXJzXG4gICAqIEBwYXJhbSBwYXJhbXMubGV2ZWwgLSBNaXBtYXAgbGV2ZWwgKHR5cGljYWxseSAwIGZvciBiYXNlIGxldmVsKVxuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZSBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmUgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBwYXJhbXMuYm9yZGVyIC0gQm9yZGVyIHdpZHRoIChtdXN0IGJlIDAgZm9yIFdlYkdQVSlcbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBQaXhlbCBmb3JtYXQgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMudHlwZSAtIENvbXBvbmVudCB0eXBlIG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIGF1dG9tYXRpY2FsbHlcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSB0ZXh0dXJlIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgcHVibGljIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tSW1hZ2VCaXRtYXBEYXRhKFxuICAgIGltYWdlRGF0YTogSW1hZ2VCaXRtYXBEYXRhLFxuICAgIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgICB3aWR0aDogU2l6ZTtcbiAgICAgIGhlaWdodDogU2l6ZTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTxXZWJHUFVSZXNvdXJjZUhhbmRsZT4ge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZUZyb21JbWFnZUJpdG1hcERhdGEoaW1hZ2VEYXRhLCB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIFdlYkdQVSB0ZXh0dXJlIGZyb20gYSBkYXRhIFVSSSBzdHJpbmcuXG4gICAqIFRoaXMgbWV0aG9kIGxvYWRzIHRoZSBpbWFnZSBmcm9tIHRoZSBkYXRhIFVSSSBhbmQgY3JlYXRlcyBhIHRleHR1cmUgZnJvbSBpdC5cbiAgICpcbiAgICogQHBhcmFtIGRhdGFVcmkgLSBUaGUgZGF0YSBVUkkgc3RyaW5nIGNvbnRhaW5pbmcgdGhlIGltYWdlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGNvbnRhaW5pbmcgdGV4dHVyZSBwYXJhbWV0ZXJzXG4gICAqIEBwYXJhbSBwYXJhbXMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5nZW5lcmF0ZU1pcG1hcCAtIFdoZXRoZXIgdG8gZ2VuZXJhdGUgbWlwbWFwcyBhdXRvbWF0aWNhbGx5XG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgdGV4dHVyZSByZXNvdXJjZSBoYW5kbGVcbiAgICovXG4gIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tRGF0YVVyaShcbiAgICBkYXRhVXJpOiBzdHJpbmcsXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgICB9XG4gICk6IFByb21pc2U8V2ViR1BVUmVzb3VyY2VIYW5kbGU+IHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVGcm9tRGF0YVVyaShkYXRhVXJpLCB7IGludGVybmFsRm9ybWF0LCBnZW5lcmF0ZU1pcG1hcCB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgdGhlIG1pcCBsZXZlbHMgb2YgYSAyRCB0ZXh0dXJlIGZyb20gaXRzIGJhc2UgbGV2ZWwuXG4gICAqIFRoZSBsZXZlbHMgZ2VuZXJhdGVkIGFyZSB0aG9zZSB0aGUgdGV4dHVyZSB3YXMgYWxsb2NhdGVkIHdpdGg7IGEgc2luZ2xlLWxldmVsIHRleHR1cmUgaXMgbGVmdCB1bmNoYW5nZWQuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSB0ZXh0dXJlIHJlc291cmNlXG4gICAqIEBwYXJhbSBfd2lkdGggLSBVbnVzZWQ7IHRoZSBzaXplIGFuZCBsZXZlbCBjb3VudCBjb21lIGZyb20gdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIF9oZWlnaHQgLSBVbnVzZWQ7IHRoZSBzaXplIGFuZCBsZXZlbCBjb3VudCBjb21lIGZyb20gdGhlIHRleHR1cmVcbiAgICovXG4gIGdlbmVyYXRlTWlwbWFwczJkKHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLCBfd2lkdGg6IG51bWJlciwgX2hlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5fX3RleHR1cmVzLmdlbmVyYXRlTWlwbWFwczJkKHRleHR1cmVIYW5kbGUsIF93aWR0aCwgX2hlaWdodCk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHRoZSBtaXAgbGV2ZWxzIG9mIGFsbCA2IGZhY2VzIG9mIGEgY3ViZSB0ZXh0dXJlIGZyb20gdGhlaXIgYmFzZSBsZXZlbHMuXG4gICAqIFRoZSBsZXZlbHMgZ2VuZXJhdGVkIGFyZSB0aG9zZSB0aGUgdGV4dHVyZSB3YXMgYWxsb2NhdGVkIHdpdGg7IGEgc2luZ2xlLWxldmVsIHRleHR1cmUgaXMgbGVmdCB1bmNoYW5nZWQuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBjdWJlIHRleHR1cmUgcmVzb3VyY2VcbiAgICogQHBhcmFtIF93aWR0aCAtIFVudXNlZDsgdGhlIHNpemUgYW5kIGxldmVsIGNvdW50IGNvbWUgZnJvbSB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gX2hlaWdodCAtIFVudXNlZDsgdGhlIHNpemUgYW5kIGxldmVsIGNvdW50IGNvbWUgZnJvbSB0aGUgdGV4dHVyZVxuICAgKi9cbiAgZ2VuZXJhdGVNaXBtYXBzQ3ViZSh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSwgX3dpZHRoOiBudW1iZXIsIF9oZWlnaHQ6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuX190ZXh0dXJlcy5nZW5lcmF0ZU1pcG1hcHNDdWJlKHRleHR1cmVIYW5kbGUsIF93aWR0aCwgX2hlaWdodCk7XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgdGhlIHBpeGVscyBvZiBhIHRleHR1cmUgKHR5cGljYWxseSBhIHJlbmRlciB0YXJnZXQpIGFzIFJHQkE4LlxuICAgKiByZ2JhOHVub3JtIHRleHR1cmVzIGFyZSBjb3BpZWQgYXMgdGhleSBhcmUgc3RvcmVkOyBvdGhlciBjb2xvciBmb3JtYXRzIGFyZSBjb252ZXJ0ZWQgdG8gcmdiYTh1bm9ybS5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHRleHR1cmUgcmVzb3VyY2VcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcGFyYW0gZnJhbWVCdWZmZXJVaWQgLSBOb3QgdXNlZCBieSBXZWJHUFVcbiAgICogQHBhcmFtIGNvbG9yQXR0YWNobWVudEluZGV4IC0gTm90IHVzZWQgYnkgV2ViR1BVXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgcGl4ZWwgZGF0YSwgYHdpZHRoICogNGAgYnl0ZXMgcGVyIHJvd1xuICAgKi9cbiAgZ2V0VGV4dHVyZVBpeGVsRGF0YShcbiAgICB0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGZyYW1lQnVmZmVyVWlkOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICBjb2xvckF0dGFjaG1lbnRJbmRleDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZVJlYWRiYWNrLmdldFRleHR1cmVQaXhlbERhdGEoXG4gICAgICB0ZXh0dXJlSGFuZGxlLFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmcmFtZUJ1ZmZlclVpZCxcbiAgICAgIGNvbG9yQXR0YWNobWVudEluZGV4XG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBwaXhlbCBkYXRhIGRpcmVjdGx5IGZyb20gYSAyRCB0ZXh0dXJlIChzeW5jaHJvbm91cyB2ZXJzaW9uKS5cbiAgICogTm90ZTogV2ViR1BVIGRvZXMgbm90IHN1cHBvcnQgc3luY2hyb25vdXMgdGV4dHVyZSByZWFkYmFjay5cbiAgICogVGhpcyBtZXRob2QgdGhyb3dzIGFuIGVycm9yIC0gdXNlIGdldFBpeGVsRGF0YUZyb21UZXh0dXJlQXN5bmMgaW5zdGVhZC5cbiAgICovXG4gIGdldFBpeGVsRGF0YUZyb21UZXh0dXJlKFxuICAgIF90ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICBfeDogbnVtYmVyLFxuICAgIF95OiBudW1iZXIsXG4gICAgX3dpZHRoOiBudW1iZXIsXG4gICAgX2hlaWdodDogbnVtYmVyXG4gICk6IFVpbnQ4QXJyYXkge1xuICAgIHRocm93IG5ldyBFcnJvcignV2ViR1BVIGRvZXMgbm90IHN1cHBvcnQgc3luY2hyb25vdXMgdGV4dHVyZSByZWFkYmFjay4gVXNlIGdldFBpeGVsRGF0YUZyb21UZXh0dXJlQXN5bmMgaW5zdGVhZC4nKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBhIHJlZ2lvbiBvZiBtaXAgbGV2ZWwgMCBvZiBhIDJEIHRleHR1cmUgYXMgUkdCQTguXG4gICAqIFRoZSB0ZXhlbHMgYXJlIGNvcGllZCB0aHJvdWdoIGEgZHJhdywgc28gdGhlIHRleHR1cmUgZG9lcyBub3QgbmVlZCBDT1BZX1NSQyB1c2FnZSBhbmQgYW55IGNvbG9yIGZvcm1hdCBjYW4gYmVcbiAgICogcmVhZDsgZmxvYXRpbmctcG9pbnQgdmFsdWVzIGFyZSBjbGFtcGVkIHRvIFswLCAxXS4gVGV4ZWxzIG91dHNpZGUgdGhlIHRleHR1cmUgYXJlIHJldHVybmVkIGFzIHplcm8uXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSB0ZXh0dXJlIHRvIHJlYWQgZnJvbVxuICAgKiBAcGFyYW0geCAtIFggb2Zmc2V0IG9mIHRoZSByZWdpb24sIGluIHRleGVscyBmcm9tIHRoZSBsZWZ0XG4gICAqIEBwYXJhbSB5IC0gWSBvZmZzZXQgb2YgdGhlIHJlZ2lvbiwgaW4gdGV4ZWxzIGZyb20gdGhlIGZpcnN0IHJvd1xuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHJldHVybnMgUHJvbWlzZSByZXNvbHZpbmcgdG8gdGhlIHBpeGVsIGRhdGEsIGB3aWR0aCAqIDRgIGJ5dGVzIHBlciByb3dcbiAgICovXG4gIGdldFBpeGVsRGF0YUZyb21UZXh0dXJlQXN5bmMoXG4gICAgdGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG4gICAgeDogbnVtYmVyLFxuICAgIHk6IG51bWJlcixcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZVJlYWRiYWNrLmdldFBpeGVsRGF0YUZyb21UZXh0dXJlQXN5bmModGV4dHVyZUhhbmRsZSwgeCwgeSwgd2lkdGgsIGhlaWdodCk7XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgcGl4ZWwgZGF0YSBmcm9tIGEgc3BlY2lmaWMgZmFjZSBvZiBhIGN1YmUgdGV4dHVyZS5cbiAgICogVXNlcyBhIHNoYWRlci1iYXNlZCBhcHByb2FjaCB0byBzYW1wbGUgdGhlIGN1YmVtYXAgYW5kIHJlbmRlciB0byBhIDJEIHRleHR1cmUsXG4gICAqIHRoZW4gY29waWVzIHRoZSByZXN1bHQgdG8gYSBidWZmZXIgZm9yIENQVSBhY2Nlc3MuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBjdWJlIHRleHR1cmVcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSBmYWNlIHRleHR1cmVcbiAgICogQHBhcmFtIGZhY2VJbmRleCAtIEluZGV4IG9mIHRoZSBjdWJlIGZhY2UgKDA9K1gsIDE9LVgsIDI9K1ksIDM9LVksIDQ9K1osIDU9LVopXG4gICAqIEByZXR1cm5zIFByb21pc2UgcmVzb2x2aW5nIHRvIHRoZSBwaXhlbCBkYXRhIGFzIGEgVWludDhBcnJheSAoUkdCQSBmb3JtYXQpXG4gICAqL1xuICBnZXRDdWJlVGV4dHVyZVBpeGVsRGF0YShcbiAgICB0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGZhY2VJbmRleDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIHJldHVybiB0aGlzLl9fY3ViZVRleHR1cmVzLmdldEN1YmVUZXh0dXJlUGl4ZWxEYXRhKHRleHR1cmVIYW5kbGUsIHdpZHRoLCBoZWlnaHQsIGZhY2VJbmRleCk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIG1pcG1hcHMgZm9yIGEgdGV4dHVyZSB1c2luZyByZW5kZXIgcGFzc2VzIChpbmNsdWRpbmcgQ3ViZU1hcCBzdXBwb3J0KS5cbiAgICogVGhpcyBpcyBhbiBvcHRpbWl6ZWQgbWV0aG9kIGFkYXB0ZWQgZnJvbSBXZWJHUFUgYmVzdCBwcmFjdGljZXMgdGhhdCB1c2VzXG4gICAqIGEgY3VzdG9tIHNoYWRlciB0byBnZW5lcmF0ZSBlYWNoIG1pcG1hcCBsZXZlbCBmcm9tIHRoZSBwcmV2aW91cyBvbmUuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIEFkYXB0ZWQgZnJvbTogaHR0cHM6Ly90b2ppLmRldi93ZWJncHUtYmVzdC1wcmFjdGljZXMvaW1nLXRleHR1cmVzI2dlbmVyYXRpbmctbWlwbWFwc1xuICAgKlxuICAgKiBUaGUgbGV2ZWxzIGFuZCB0aGUgZm9ybWF0IGFyZSB0YWtlbiBmcm9tIHRoZSB0ZXh0dXJlLCBzbyBhIHNpbmdsZS1sZXZlbCB0ZXh0dXJlIGlzIGxlZnQgdW5jaGFuZ2VkLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZSAtIFRoZSBHUFUgdGV4dHVyZSB0byBnZW5lcmF0ZSBtaXBtYXBzIGZvclxuICAgKiBAcGFyYW0gX3RleHR1cmVEZXNjcmlwdG9yIC0gVW51c2VkOyBrZXB0IGZvciBjb21wYXRpYmlsaXR5LiBUaGUgbGV2ZWwgY291bnQgYW5kIHRoZSBmb3JtYXQgY29tZSBmcm9tIHRoZSB0ZXh0dXJlXG4gICAqL1xuICBnZW5lcmF0ZU1pcG1hcHModGV4dHVyZTogR1BVVGV4dHVyZSwgX3RleHR1cmVEZXNjcmlwdG9yPzogR1BVVGV4dHVyZURlc2NyaXB0b3IpIHtcbiAgICB0aGlzLl9fdGV4dHVyZXMuZ2VuZXJhdGVNaXBtYXBzKHRleHR1cmUsIF90ZXh0dXJlRGVzY3JpcHRvcik7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHRleHR1cmUgc2FtcGxlciB3aXRoIHRoZSBzcGVjaWZpZWQgZmlsdGVyaW5nIGFuZCB3cmFwcGluZyBwYXJhbWV0ZXJzLlxuICAgKiBUaGUgc2FtcGxlciBkZWZpbmVzIGhvdyB0ZXh0dXJlcyBhcmUgZmlsdGVyZWQgYW5kIHdyYXBwZWQgd2hlbiBhY2Nlc3NlZCBpbiBzaGFkZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRoZSBzYW1wbGVyXG4gICAqIEBwYXJhbSBwYXJhbXMubWFnRmlsdGVyIC0gTWFnbmlmaWNhdGlvbiBmaWx0ZXIgbW9kZVxuICAgKiBAcGFyYW0gcGFyYW1zLm1pbkZpbHRlciAtIE1pbmlmaWNhdGlvbiBmaWx0ZXIgbW9kZVxuICAgKiBAcGFyYW0gcGFyYW1zLndyYXBTIC0gV3JhcHBpbmcgbW9kZSBmb3IgUyAoVSkgdGV4dHVyZSBjb29yZGluYXRlXG4gICAqIEBwYXJhbSBwYXJhbXMud3JhcFQgLSBXcmFwcGluZyBtb2RlIGZvciBUIChWKSB0ZXh0dXJlIGNvb3JkaW5hdGVcbiAgICogQHBhcmFtIHBhcmFtcy53cmFwUiAtIFdyYXBwaW5nIG1vZGUgZm9yIFIgKFcpIHRleHR1cmUgY29vcmRpbmF0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLmFuaXNvdHJvcHkgLSBXaGV0aGVyIHRvIGVuYWJsZSBhbmlzb3Ryb3BpYyBmaWx0ZXJpbmdcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIHNhbXBsZXIgcmVzb3VyY2VcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVTYW1wbGVyKHtcbiAgICBtYWdGaWx0ZXIsXG4gICAgbWluRmlsdGVyLFxuICAgIHdyYXBTLFxuICAgIHdyYXBULFxuICAgIHdyYXBSLFxuICAgIGFuaXNvdHJvcHksXG4gIH06IHtcbiAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIHdyYXBUOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgYW5pc290cm9weTogYm9vbGVhbjtcbiAgfSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVTYW1wbGVyKHsgbWFnRmlsdGVyLCBtaW5GaWx0ZXIsIHdyYXBTLCB3cmFwVCwgd3JhcFIsIGFuaXNvdHJvcHkgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIFdlYkdQVSB2ZXJ0ZXggYnVmZmVyIGZyb20gYW4gYWNjZXNzb3IgY29udGFpbmluZyB2ZXJ0ZXggZGF0YS5cbiAgICogVGhlIGJ1ZmZlciBpcyBjcmVhdGVkIHdpdGggdGhlIGFwcHJvcHJpYXRlIHNpemUgYW5kIHRoZSBkYXRhIGlzIHVwbG9hZGVkIGltbWVkaWF0ZWx5LlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBBY2Nlc3NvciBjb250YWluaW5nIHRoZSB2ZXJ0ZXggZGF0YSB0byB1cGxvYWRcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIHZlcnRleCBidWZmZXJcbiAgICovXG4gIHB1YmxpYyBjcmVhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy5jcmVhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3IpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBXZWJHUFUgdmVydGV4IGJ1ZmZlciBmcm9tIGEgdHlwZWQgYXJyYXkuXG4gICAqIFRoaXMgaXMgYSBtb3JlIGRpcmVjdCBtZXRob2Qgd2hlbiB5b3UgaGF2ZSByYXcgdHlwZWQgYXJyYXkgZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIHR5cGVkQXJyYXkgLSBUaGUgdHlwZWQgYXJyYXkgY29udGFpbmluZyB2ZXJ0ZXggZGF0YVxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgdmVydGV4IGJ1ZmZlciByZXNvdXJjZVxuICAgKi9cbiAgY3JlYXRlVmVydGV4QnVmZmVyRnJvbVR5cGVkQXJyYXkodHlwZWRBcnJheTogVHlwZWRBcnJheSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuY3JlYXRlVmVydGV4QnVmZmVyRnJvbVR5cGVkQXJyYXkodHlwZWRBcnJheSk7XG4gIH1cblxuICAvKipcbiAgICogVmVydGV4IGZvcm1hdHMgdGhhdCBub3JtYWxpemUgaW50ZWdlciBkYXRhIHRvIGZsb2F0cyBpbnNpZGUgdGhlIEdQVS5cbiAgICogV2ViR1BVIG9ubHkgcHJvdmlkZXMgdGhlc2UgZm9ybWF0cyBmb3IgdHdvIG9yIGZvdXIgY29tcG9uZW50cy5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IF9fbm9ybWFsaXplZFZlcnRleEZvcm1hdHMgPSBuZXcgU2V0PHN0cmluZz4oW1xuICAgICd1bm9ybTh4MicsXG4gICAgJ3Vub3JtOHg0JyxcbiAgICAnc25vcm04eDInLFxuICAgICdzbm9ybTh4NCcsXG4gICAgJ3Vub3JtMTZ4MicsXG4gICAgJ3Vub3JtMTZ4NCcsXG4gICAgJ3Nub3JtMTZ4MicsXG4gICAgJ3Nub3JtMTZ4NCcsXG4gIF0pO1xuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBXZWJHUFUgdmVydGV4IGZvcm1hdCBmb3IgYW4gYXR0cmlidXRlIGFjY2Vzc29yLlxuICAgKiBBbiBhY2Nlc3NvciB3aXRoIHRoZSBub3JtYWxpemVkIGZsYWcgdXNlcyBhIHVub3JtL3Nub3JtIGZvcm1hdCBzbyB0aGF0IHRoZSBHUFUgY29udmVydHNcbiAgICogaXRzIGludGVnZXIgZGF0YSB0byB0aGUgWzAsIDFdIC8gWy0xLCAxXSByYW5nZSBiZWZvcmUgdGhlIHZlcnRleCBzaGFkZXIgcmVhZHMgaXQuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIEFjY2Vzc29yIG9mIHRoZSB2ZXJ0ZXggYXR0cmlidXRlXG4gICAqIEByZXR1cm5zIFRoZSB2ZXJ0ZXggZm9ybWF0IHRvIGRlY2xhcmUgaW4gdGhlIHBpcGVsaW5lIGxheW91dFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRWZXJ0ZXhGb3JtYXQoYWNjZXNzb3I6IEFjY2Vzc29yKTogR1BVVmVydGV4Rm9ybWF0IHtcbiAgICBjb25zdCBjb21wb25lbnRUeXBlID0gYWNjZXNzb3IuY29tcG9uZW50VHlwZTtcbiAgICBjb25zdCBjb21wb3NpdGlvblR5cGUgPSBhY2Nlc3Nvci5jb21wb3NpdGlvblR5cGU7XG4gICAgaWYgKGFjY2Vzc29yLm5vcm1hbGl6ZWQpIHtcbiAgICAgIGxldCBwcmVmaXggPSAnJztcbiAgICAgIGlmIChjb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZSkge1xuICAgICAgICBwcmVmaXggPSAndW5vcm04JztcbiAgICAgIH0gZWxzZSBpZiAoY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5CeXRlKSB7XG4gICAgICAgIHByZWZpeCA9ICdzbm9ybTgnO1xuICAgICAgfSBlbHNlIGlmIChjb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLlVuc2lnbmVkU2hvcnQpIHtcbiAgICAgICAgcHJlZml4ID0gJ3Vub3JtMTYnO1xuICAgICAgfSBlbHNlIGlmIChjb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLlNob3J0KSB7XG4gICAgICAgIHByZWZpeCA9ICdzbm9ybTE2JztcbiAgICAgIH1cbiAgICAgIGNvbnN0IG5vcm1hbGl6ZWRGb3JtYXQgPSBwcmVmaXggKyBjb21wb3NpdGlvblR5cGUud2ViZ3B1O1xuICAgICAgaWYgKHByZWZpeCAhPT0gJycgJiYgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9fbm9ybWFsaXplZFZlcnRleEZvcm1hdHMuaGFzKG5vcm1hbGl6ZWRGb3JtYXQpKSB7XG4gICAgICAgIHJldHVybiBub3JtYWxpemVkRm9ybWF0IGFzIEdQVVZlcnRleEZvcm1hdDtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIChjb21wb25lbnRUeXBlLndlYmdwdSArIGNvbXBvc2l0aW9uVHlwZS53ZWJncHUpIGFzIEdQVVZlcnRleEZvcm1hdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgV2ViR1BVIGluZGV4IGJ1ZmZlciBmcm9tIGFuIGFjY2Vzc29yIGNvbnRhaW5pbmcgaW5kZXggZGF0YS5cbiAgICogQXV0b21hdGljYWxseSBjb252ZXJ0cyBVbnNpZ25lZEJ5dGUgaW5kaWNlcyB0byBVbnNpZ25lZFNob3J0IHNpbmNlIFdlYkdQVVxuICAgKiBkb2Vzbid0IHN1cHBvcnQgOC1iaXQgaW5kZXggYnVmZmVycy5cbiAgICpcbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gQWNjZXNzb3IgY29udGFpbmluZyB0aGUgaW5kZXggZGF0YSB0byB1cGxvYWRcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIGluZGV4IGJ1ZmZlciByZXNvdXJjZVxuICAgKi9cbiAgcHVibGljIGNyZWF0ZUluZGV4QnVmZmVyKGFjY2Vzc29yOiBBY2Nlc3Nvcik6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuY3JlYXRlSW5kZXhCdWZmZXIoYWNjZXNzb3IpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGJ1ZmZlciByYW5nZSBvZiBhIHZlcnRleCBvciBpbmRleCBidWZmZXIgaGFuZGxlLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9nZXRWZXJ0ZXhCdWZmZXJSYW5nZShyZXNvdXJjZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBXZWJHcHVCdWZmZXJSYW5nZSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLl9nZXRWZXJ0ZXhCdWZmZXJSYW5nZShyZXNvdXJjZUhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgZGF0YSBpbiBhbiBleGlzdGluZyB2ZXJ0ZXggYnVmZmVyIHdpdGggbmV3IGRhdGEgZnJvbSBhbiBhY2Nlc3Nvci5cbiAgICogVGhlIGRhdGEgbXVzdCBub3QgYmUgbGFyZ2VyIHRoYW4gdGhlIGRhdGEgdGhlIGJ1ZmZlciB3YXMgY3JlYXRlZCB3aXRoLlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBBY2Nlc3NvciBjb250YWluaW5nIHRoZSBuZXcgdmVydGV4IGRhdGFcbiAgICogQHBhcmFtIHJlc291cmNlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBleGlzdGluZyB2ZXJ0ZXggYnVmZmVyIHRvIHVwZGF0ZVxuICAgKiBAdGhyb3dzIEVycm9yIGlmIHRoZSB2ZXJ0ZXggYnVmZmVyIGlzIG5vdCBmb3VuZFxuICAgKi9cbiAgdXBkYXRlVmVydGV4QnVmZmVyKGFjY2Vzc29yOiBBY2Nlc3NvciwgcmVzb3VyY2VIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX3ZlcnRleEJ1ZmZlcnMudXBkYXRlVmVydGV4QnVmZmVyKGFjY2Vzc29yLCByZXNvdXJjZUhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgZGF0YSBpbiBhbiBleGlzdGluZyBpbmRleCBidWZmZXIgd2l0aCBuZXcgZGF0YSBmcm9tIGFuIGFjY2Vzc29yLlxuICAgKiBBdXRvbWF0aWNhbGx5IGhhbmRsZXMgY29udmVyc2lvbiBvZiBVbnNpZ25lZEJ5dGUgaW5kaWNlcyB0byBVbnNpZ25lZFNob3J0IGlmIG5lZWRlZC5cbiAgICpcbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gQWNjZXNzb3IgY29udGFpbmluZyB0aGUgbmV3IGluZGV4IGRhdGFcbiAgICogQHBhcmFtIHJlc291cmNlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBleGlzdGluZyBpbmRleCBidWZmZXIgdG8gdXBkYXRlXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgdGhlIGluZGV4IGJ1ZmZlciBpcyBub3QgZm91bmRcbiAgICovXG4gIHVwZGF0ZUluZGV4QnVmZmVyKGFjY2Vzc29yOiBBY2Nlc3NvciwgcmVzb3VyY2VIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX3ZlcnRleEJ1ZmZlcnMudXBkYXRlSW5kZXhCdWZmZXIoYWNjZXNzb3IsIHJlc291cmNlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIGEgdmVydGV4IGJ1ZmZlciBhbmQgcmVsZWFzZXMgaXRzIHJhbmdlIG9mIHRoZSB2ZXJ0ZXggYnVmZmVyIGFyZW5hLlxuICAgKlxuICAgKiBAcGFyYW0gcmVzb3VyY2VIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHZlcnRleCBidWZmZXIgdG8gZGVsZXRlXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgdGhlIHZlcnRleCBidWZmZXIgaXMgbm90IGZvdW5kXG4gICAqL1xuICBkZWxldGVWZXJ0ZXhCdWZmZXIocmVzb3VyY2VIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuZGVsZXRlVmVydGV4QnVmZmVyKHJlc291cmNlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHZlcnRleCBhbmQgaW5kZXggYnVmZmVycyBmb3IgYSBwcmltaXRpdmUgYW5kIHJldHVybnMgdGhlaXIgaGFuZGxlcy5cbiAgICogVGhpcyBtZXRob2QgcHJvY2Vzc2VzIGFsbCB2ZXJ0ZXggYXR0cmlidXRlcyBhbmQgY3JlYXRlcyBhcHByb3ByaWF0ZSBidWZmZXJzXG4gICAqIHdoaWxlIHRyYWNraW5nIHdoaWNoIGF0dHJpYnV0ZXMgYXJlIHByZXNlbnQuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIGNvbnRhaW5pbmcgdmVydGV4IGFuZCBpbmRleCBkYXRhXG4gICAqIEByZXR1cm5zIE9iamVjdCBjb250YWluaW5nIGJ1ZmZlciBoYW5kbGVzIGFuZCBhdHRyaWJ1dGUgZmxhZ3NcbiAgICovXG4gIGNyZWF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyKHByaW1pdGl2ZTogUHJpbWl0aXZlKTogVmVydGV4SGFuZGxlcyB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLmNyZWF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyKHByaW1pdGl2ZSk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgdmVydGV4IGFuZCBpbmRleCBidWZmZXJzIGZvciBhIHByaW1pdGl2ZSB3aXRoIG5ldyBkYXRhLlxuICAgKiBUaGlzIG1ldGhvZCB1cGRhdGVzIGFsbCBleGlzdGluZyBidWZmZXJzIHdpdGggZnJlc2ggZGF0YSBmcm9tIHRoZSBwcmltaXRpdmUuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIGNvbnRhaW5pbmcgdGhlIHVwZGF0ZWQgdmVydGV4IGFuZCBpbmRleCBkYXRhXG4gICAqIEBwYXJhbSB2ZXJ0ZXhIYW5kbGVzIC0gT2JqZWN0IGNvbnRhaW5pbmcgdGhlIGhhbmRsZXMgdG8gdGhlIGJ1ZmZlcnMgdG8gdXBkYXRlXG4gICAqL1xuICB1cGRhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcihwcmltaXRpdmU6IFByaW1pdGl2ZSwgdmVydGV4SGFuZGxlczogVmVydGV4SGFuZGxlcykge1xuICAgIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLnVwZGF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyKHByaW1pdGl2ZSwgdmVydGV4SGFuZGxlcyk7XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlcyBhbGwgdmVydGV4IGRhdGEgcmVzb3VyY2VzICh2ZXJ0ZXggYW5kIGluZGV4IGJ1ZmZlcnMpIGFzc29jaWF0ZWQgd2l0aCB2ZXJ0ZXggaGFuZGxlcy5cbiAgICogVGhpcyBtZXRob2QgZGVzdHJveXMgYm90aCB2ZXJ0ZXggYnVmZmVycyBhbmQgaW5kZXggYnVmZmVycyB0byBmcmVlIEdQVSBtZW1vcnkuXG4gICAqXG4gICAqIEBwYXJhbSB2ZXJ0ZXhIYW5kbGVzIC0gT2JqZWN0IGNvbnRhaW5pbmcgaGFuZGxlcyB0byB0aGUgdmVydGV4IGRhdGEgcmVzb3VyY2VzIHRvIGRlbGV0ZVxuICAgKi9cbiAgZGVsZXRlVmVydGV4RGF0YVJlc291cmNlcyh2ZXJ0ZXhIYW5kbGVzOiBWZXJ0ZXhIYW5kbGVzKSB7XG4gICAgdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuZGVsZXRlVmVydGV4RGF0YVJlc291cmNlcyh2ZXJ0ZXhIYW5kbGVzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25maWd1cmVzIHZlcnRleCBkYXRhIGxheW91dCBmb3IgdGhlIHJlbmRlcmluZyBwaXBlbGluZS5cbiAgICogVGhpcyBtZXRob2Qgc2V0cyB1cCB2ZXJ0ZXggYnVmZmVyIGxheW91dHMgaW5jbHVkaW5nIGJvdGggcGVyLXZlcnRleCBhbmQgcGVyLWluc3RhbmNlIGRhdGEuXG4gICAqXG4gICAqIEBwYXJhbSBidWZmZXJIYW5kbGVzIC0gT2JqZWN0IGNvbnRhaW5pbmcgdmVydGV4IGFycmF5IG9iamVjdCwgaW5kZXggYnVmZmVyLCBhbmQgdmVydGV4IGJ1ZmZlciBoYW5kbGVzXG4gICAqIEBwYXJhbSBidWZmZXJIYW5kbGVzLnZib0hhbmRsZXMgLSBBcnJheSBvZiB2ZXJ0ZXggYnVmZmVyIGhhbmRsZXNcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgY29udGFpbmluZyB2ZXJ0ZXggYXR0cmlidXRlIGluZm9ybWF0aW9uXG4gICAqL1xuICBzZXRWZXJ0ZXhEYXRhVG9QaXBlbGluZShcbiAgICB7XG4gICAgICB2Ym9IYW5kbGVzLFxuICAgIH06IHtcbiAgICAgIHZib0hhbmRsZXM6IEFycmF5PFdlYkdQVVJlc291cmNlSGFuZGxlPjtcbiAgICB9LFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlXG4gICkge1xuICAgIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLnNldFZlcnRleERhdGFUb1BpcGVsaW5lKHsgdmJvSGFuZGxlcyB9LCBwcmltaXRpdmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgc2hhZGVyIG1vZHVsZXMgKHZlcnRleCBhbmQgZnJhZ21lbnQpIGZyb20gc2hhZGVyIHNvdXJjZSBjb2RlLlxuICAgKiBUaGlzIG1ldGhvZCBjb21waWxlcyBib3RoIHZlcnRleCBhbmQgZnJhZ21lbnQgc2hhZGVycyBhbmQgcmV0dXJucyB0aGVpciBoYW5kbGVzLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHNoYWRlciBjcmVhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLmVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2UgZm9yIGxvZ2dpbmdcbiAgICogQHBhcmFtIHBhcmFtcy5tYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0aGF0IHdpbGwgdXNlIHRoZXNlIHNoYWRlcnNcbiAgICogQHBhcmFtIHBhcmFtcy52ZXJ0ZXhTaGFkZXJTdHIgLSBXR1NMIHZlcnRleCBzaGFkZXIgc291cmNlIGNvZGVcbiAgICogQHBhcmFtIHBhcmFtcy5mcmFnbWVudFNoYWRlclN0ciAtIFdHU0wgZnJhZ21lbnQgc2hhZGVyIHNvdXJjZSBjb2RlXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgc2hhZGVyIHByb2dyYW0gY29udGFpbmluZyBib3RoIG1vZHVsZXNcbiAgICovXG4gIGNyZWF0ZVNoYWRlclByb2dyYW0oe1xuICAgIGNvbmZpZyxcbiAgICBlbmdpbmUsXG4gICAgbWF0ZXJpYWwsXG4gICAgdmVydGV4U2hhZGVyU3RyLFxuICAgIGZyYWdtZW50U2hhZGVyU3RyLFxuICB9OiB7XG4gICAgY29uZmlnOiBDb25maWc7XG4gICAgZW5naW5lOiBFbmdpbmU7XG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsO1xuICAgIHZlcnRleFNoYWRlclN0cjogc3RyaW5nO1xuICAgIGZyYWdtZW50U2hhZGVyU3RyOiBzdHJpbmc7XG4gIH0pIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlclBpcGVsaW5lcy5jcmVhdGVTaGFkZXJQcm9ncmFtKHsgY29uZmlnLCBlbmdpbmUsIG1hdGVyaWFsLCB2ZXJ0ZXhTaGFkZXJTdHIsIGZyYWdtZW50U2hhZGVyU3RyIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFycyB0aGUgZnJhbWVidWZmZXIgd2l0aCB0aGUgc3BlY2lmaWVkIGNsZWFyIHZhbHVlcy5cbiAgICogVGhpcyBtZXRob2QgaXMgZXhlY3V0ZWQgd2hlbiB0aGUgcmVuZGVyIHBhc3MgaGFzIG5vIGVudGl0aWVzIHRvIHJlbmRlcixcbiAgICogYnV0IHN0aWxsIG5lZWRzIHRvIHBlcmZvcm0gY2xlYXIgb3BlcmF0aW9ucy5cbiAgICpcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29udGFpbmluZyBjbGVhciBzZXR0aW5ncyBhbmQgdGFyZ2V0IGZyYW1lYnVmZmVyXG4gICAqL1xuICBjbGVhckZyYW1lQnVmZmVyKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiBudW1iZXIpIHtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJzLmNsZWFyRnJhbWVCdWZmZXIoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeGVjdXRlcyBhIGRyYXcgY2FsbCBmb3IgcmVuZGVyaW5nIGEgcHJpbWl0aXZlIHdpdGggdGhlIHNwZWNpZmllZCBtYXRlcmlhbCBhbmQgcmVuZGVyIHBhc3MuXG4gICAqIFRoaXMgaXMgdGhlIGNvcmUgcmVuZGVyaW5nIG1ldGhvZCB0aGF0IHNldHMgdXAgdGhlIHJlbmRlciBwaXBlbGluZSwgYmluZCBncm91cHMsXG4gICAqIGFuZCBleGVjdXRlcyB0aGUgYWN0dWFsIEdQVSBkcmF3IGNvbW1hbmRzLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIGdlb21ldHJpYyBwcmltaXRpdmUgdG8gcmVuZGVyICh2ZXJ0aWNlcywgaW5kaWNlcywgYXR0cmlidXRlcylcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIGNvbnRhaW5pbmcgc2hhZGVycyBhbmQgcmVuZGVyaW5nIHByb3BlcnRpZXNcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgZGVmaW5pbmcgcmVuZGVyIHRhcmdldHMgYW5kIGNsZWFyIG9wZXJhdGlvbnNcbiAgICogQHBhcmFtIGNhbWVyYUlkIC0gSWRlbnRpZmllciBmb3IgdGhlIGNhbWVyYSB1c2VkIGZvciByZW5kZXJpbmdcbiAgICogQHBhcmFtIHpXcml0ZSAtIFdoZXRoZXIgdG8gZW5hYmxlIGRlcHRoIHdyaXRpbmcgZHVyaW5nIHJlbmRlcmluZ1xuICAgKiBAcGFyYW0gb3B0aW9ucyAtIGBkZXB0aE9ubHlgIGRyYXdzIHRoZSBwcmltaXRpdmUgd2l0aCBhIGRlcHRoLW9ubHkgcGlwZWxpbmUgKHRoZSBkZXB0aCBwcmVwYXNzKTtcbiAgICogYGFsbG93RXF1YWxEZXB0aGAgbGV0cyB0aGUgY29sb3IgcGFzcyBwYXNzIHRoZSBkZXB0aCB3cml0dGVuIGJ5IHRoZSBwcmVwYXNzXG4gICAqL1xuICBkcmF3KFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGNhbWVyYUlkOiBudW1iZXIsXG4gICAgeldyaXRlOiBib29sZWFuLFxuICAgIF9kaXNwbGF5SWR4OiBudW1iZXIsXG4gICAgb3B0aW9uczogeyBkZXB0aE9ubHk/OiBib29sZWFuOyBhbGxvd0VxdWFsRGVwdGg/OiBib29sZWFuIH0gPSB7fVxuICApIHtcbiAgICB0aGlzLl9fZHJhdy5kcmF3KGVuZ2luZSwgcHJpbWl0aXZlLCBtYXRlcmlhbCwgcmVuZGVyUGFzcywgY2FtZXJhSWQsIHpXcml0ZSwgX2Rpc3BsYXlJZHgsIG9wdGlvbnMpO1xuICB9XG5cbiAgLyoqXG4gICAqIE5vdGlmaWVzIHRoZSBHUFUgY3VsbGluZyB0aGF0IHRoZSBHUFUgaW5zdGFuY2UgZGF0YSAodHJhbnNmb3JtcywgdmlzaWJpbGl0eSwgY2FtZXJhcykgd2FzIHVwbG9hZGVkLCBzbyB0aGVcbiAgICogY3VsbGluZyBydW5zIGFnYWluIGluIHRoaXMgZnJhbWUuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX21hcmtHcHVDdWxsaW5nSW5wdXRzRGlydHkoKSB7XG4gICAgdGhpcy5fX2dwdUN1bGxpbmc/Lm1hcmtJbnB1dHNEaXJ0eSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBHUFUgY3VsbGluZyBvZiB0aGUgaW5zdGFuY2VzLCBpZiBpdCB3YXMgY3JlYXRlZCAoZm9yIHRlc3RzIGFuZCBzdGF0aXN0aWNzKS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0R3B1Q3VsbGluZygpOiBXZWJHcHVHcHVDdWxsaW5nIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2dwdUN1bGxpbmc7XG4gIH1cblxuICAvKipcbiAgICogUmVsZWFzZXMgdGhlIEdQVSBjdWxsaW5nIHJlc291cmNlcy4gVGhlIHJlbmRlciBidW5kbGVzIHJlY29yZGluZyBjdWxsZWQgZHJhd3MgYXJlIGRyb3BwZWQgd2l0aCB0aGVtLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9kZXN0cm95R3B1Q3VsbGluZygpIHtcbiAgICBpZiAodGhpcy5fX2dwdUN1bGxpbmcgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICAgIHRoaXMuX19ncHVDdWxsaW5nLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZ3B1Q3VsbGluZyA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIGdldEVmZmVrc2VlclJlbmRlclBhc3NPcHRpb25zKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M/OiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHggPSAwXG4gICk6IHsgY29sb3JGb3JtYXQ/OiBHUFVUZXh0dXJlRm9ybWF0OyBkZXB0aEZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQgfSB7XG4gICAgcmV0dXJuIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcnMuZ2V0RWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgfVxuXG4gIGdldE9yQ3JlYXRlUmVuZGVyUGFzc0VuY29kZXJGb3JFZmZla3NlZXJFeHRlcm5hbFJlbmRlcmluZyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHg6IG51bWJlclxuICApOiBHUFVSZW5kZXJQYXNzRW5jb2RlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcnMuZ2V0T3JDcmVhdGVSZW5kZXJQYXNzRW5jb2RlckZvckVmZmVrc2VlckV4dGVybmFsUmVuZGVyaW5nKFxuICAgICAgZW5naW5lLFxuICAgICAgcmVuZGVyUGFzcyxcbiAgICAgIGRpc3BsYXlJZHhcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIEdQVSB0aW1lciwgY3JlYXRpbmcgaXQgb24gZmlyc3QgdXNlLlxuICAgKiBAaW50ZXJuYWwgVXNlIEVuZ2luZS5ncHVUaW1lckVuYWJsZWQgYW5kIEVuZ2luZS5ncHVUaW1lTWlsbGlzZWNvbmRzIGluc3RlYWQuXG4gICAqL1xuICBfZ2V0R3B1VGltZXIoKTogV2ViR3B1R3B1VGltZXIge1xuICAgIHJldHVybiB0aGlzLl9fZnJhbWUuZ2V0T3JDcmVhdGVHcHVUaW1lcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIERyb3BzIGV2ZXJ5IGNhY2hlZCByZW5kZXIgYnVuZGxlLiBUaGUgR1BVIGN1bGxpbmcgYWxsb2NhdGlvbnMgb2YgdGhlIGRyb3BwZWQgYnVuZGxlcyBhcmUgcmVsZWFzZWQgYWZ0ZXIgdGhlXG4gICAqIGZyYW1lIChhIGRyb3BwZWQgYnVuZGxlIG1heSBhbHJlYWR5IGhhdmUgYmVlbiBleGVjdXRlZCBpbiBpdCkuXG4gICAqL1xuICBwcml2YXRlIF9fZmx1c2hSZW5kZXJQYXNzV29yaygpIHtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJzLmZsdXNoUmVuZGVyUGFzc1dvcmsoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCkge1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVzLmNsZWFyQ2FjaGUoKTtcbiAgICB0aGlzLl9fZ3B1Q3VsbGluZz8ucmV0aXJlQWxsQnVuZGxlcygpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3RvQ2xlYXJSZW5kZXJCdW5kbGVzKGVuZ2luZTogRW5naW5lKSB7XG4gICAgLy8gVGhlIGRyYXdzIGFyZSByZWNvcmRlZCBkaWZmZXJlbnRseSB3aXRoIGFuZCB3aXRob3V0IEdQVSBjdWxsaW5nIChzZWUgZHJhdygpKSwgYW5kIHRoZSBDUFUgY3VsbGluZyByZXN1bHRcbiAgICAvLyB0aGF0IHNlbGVjdHMgdGhlIHJlY29yZGVkIHByaW1pdGl2ZXMgZGVwZW5kcyBvbiBib3RoIGZsYWdzIChNZXNoUmVuZGVyZXJDb21wb25lbnQuX2lzR3B1Q3VsbGluZ0FjdGl2ZSkuXG4gICAgaWYgKFxuICAgICAgdGhpcy5fX2lzR3B1Q3VsbGluZ1Jlc2V0UGVuZGluZyB8fFxuICAgICAgZW5naW5lLmNvbmZpZy5pc0dwdUN1bGxpbmdFbmFibGVkICE9PSB0aGlzLl9fbGFzdElzR3B1Q3VsbGluZ0VuYWJsZWQgfHxcbiAgICAgIGVuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkICE9PSB0aGlzLl9fbGFzdElzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCB8fFxuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9pc0ZydXN0dW1DdWxsaW5nRW5hYmxlZCAhPT0gdGhpcy5fX2xhc3RJc0ZydXN0dW1DdWxsaW5nRW5hYmxlZFxuICAgICkge1xuICAgICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKTtcbiAgICAgIGVuZ2luZS5lbmdpbmVTdGF0ZS53ZWJncHVSZW5kZXJCdW5kbGVNb2RlID0gZmFsc2U7XG4gICAgICB0aGlzLl9faXNHcHVDdWxsaW5nUmVzZXRQZW5kaW5nID0gZmFsc2U7XG4gICAgICB0aGlzLl9fbGFzdElzR3B1Q3VsbGluZ0VuYWJsZWQgPSBlbmdpbmUuY29uZmlnLmlzR3B1Q3VsbGluZ0VuYWJsZWQ7XG4gICAgICB0aGlzLl9fbGFzdElzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCA9IGVuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkO1xuICAgICAgdGhpcy5fX2xhc3RJc0ZydXN0dW1DdWxsaW5nRW5hYmxlZCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5faXNGcnVzdHVtQ3VsbGluZ0VuYWJsZWQ7XG4gICAgfVxuICAgIC8vIFJlY29yZGVkIGJ1bmRsZXMgYmluZCBncm91cCAwLCB3aGljaCBtdXN0IGJlIHJlYnVpbHQgd2hlbiBvbmUgb2YgaXRzIGJ1ZmZlcnMgd2FzIHJlcGxhY2VkLlxuICAgIGlmICh0aGlzLl9fYmluZEdyb3Vwcy5pc1N0b3JhZ2VCaW5kR3JvdXBTdGFsZSgpKSB7XG4gICAgICB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLndlYmdwdVJlbmRlckJ1bmRsZU1vZGUgPSBmYWxzZTtcbiAgICB9XG4gICAgaWYgKFxuICAgICAgZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5iaW5kaW5nU3RhdGVWZXJzaW9uICE9PSB0aGlzLl9fbGFzdEJpbmRpbmdTdGF0ZVZlcnNpb24gfHxcbiAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KGVuZ2luZSkgIT09IHRoaXMuX19sYXN0Q3VycmVudENhbWVyYUNvbXBvbmVudFNpZCB8fFxuICAgICAgRW50aXR5UmVwb3NpdG9yeS51cGRhdGVDb3VudCAhPT0gdGhpcy5fX2xhc3RFbnRpdHlSZXBvc2l0b3J5VXBkYXRlQ291bnQgfHxcbiAgICAgIFByaW1pdGl2ZS52YXJpYW50VXBkYXRlQ291bnQgIT09IHRoaXMuX19sYXN0UHJpbWl0aXZlc01hdGVyaWFsVmFyaWFudFVwZGF0ZUNvdW50IHx8XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQudXBkYXRlQ291bnQgIT09IHRoaXMuX19sYXN0TWVzaFJlbmRlcmVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICBlbmdpbmUuZW52aXJvbm1lbnRSZXBvc2l0b3J5LmJpbmRpbmdWZXJzaW9uICE9PSB0aGlzLl9fbGFzdEVudmlyb25tZW50QmluZGluZ1ZlcnNpb25cbiAgICApIHtcbiAgICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gICAgICBlbmdpbmUuZW5naW5lU3RhdGUud2ViZ3B1UmVuZGVyQnVuZGxlTW9kZSA9IGZhbHNlO1xuICAgICAgdGhpcy5fX2xhc3RDdXJyZW50Q2FtZXJhQ29tcG9uZW50U2lkID0gQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQoZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0QmluZGluZ1N0YXRlVmVyc2lvbiA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuYmluZGluZ1N0YXRlVmVyc2lvbjtcbiAgICAgIHRoaXMuX19sYXN0RW50aXR5UmVwb3NpdG9yeVVwZGF0ZUNvdW50ID0gRW50aXR5UmVwb3NpdG9yeS51cGRhdGVDb3VudDtcbiAgICAgIHRoaXMuX19sYXN0UHJpbWl0aXZlc01hdGVyaWFsVmFyaWFudFVwZGF0ZUNvdW50ID0gUHJpbWl0aXZlLnZhcmlhbnRVcGRhdGVDb3VudDtcbiAgICAgIHRoaXMuX19sYXN0TWVzaFJlbmRlcmVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50LnVwZGF0ZUNvdW50O1xuICAgICAgdGhpcy5fX2xhc3RFbnZpcm9ubWVudEJpbmRpbmdWZXJzaW9uID0gZW5naW5lLmVudmlyb25tZW50UmVwb3NpdG9yeS5iaW5kaW5nVmVyc2lvbjtcbiAgICB9XG4gIH1cblxuICAvKiogTm90aWZpZXMgdGhlIHN0YXJ0IG9mIGEgZnJhbWUgdG8gdGhlIHJlbmRlciBidW5kbGUgY2FjaGUuICovXG4gIGJlZ2luUmVuZGVyQnVuZGxlRnJhbWUoKSB7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZXMuYmVnaW5GcmFtZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIERyYXdzIGEgcmVuZGVyIHBhc3Mgd2l0aCBpdHMgY2FjaGVkIHJlbmRlciBidW5kbGVzLCByZWNvcmRpbmcgdGhlIG1pc3Npbmcgb25lcy5cbiAgICogU2VlIFdlYkdwdVJlbmRlckJ1bmRsZXMucmVuZGVyV2l0aFJlbmRlckJ1bmRsZXMuXG4gICAqL1xuICByZW5kZXJXaXRoUmVuZGVyQnVuZGxlcyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHg6IG51bWJlcixcbiAgICByZWNvcmRQYXJ0OiAocGFydDogUmVuZGVyUGFzc1BhcnQpID0+IGJvb2xlYW4sXG4gICAgZXhlY3V0ZXNJbW1lZGlhdGVseTogYm9vbGVhblxuICApIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlckJ1bmRsZXMucmVuZGVyV2l0aFJlbmRlckJ1bmRsZXMoXG4gICAgICBlbmdpbmUsXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgZGlzcGxheUlkeCxcbiAgICAgIHJlY29yZFBhcnQsXG4gICAgICBleGVjdXRlc0ltbWVkaWF0ZWx5XG4gICAgKTtcbiAgfVxuXG4gIGVuZFJlbmRlclBhc3NFbmNvZGVyRm9yRXh0ZXJuYWxSZW5kZXJpbmcoKSB7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVycy5lbmRSZW5kZXJQYXNzRW5jb2RlckZvckV4dGVybmFsUmVuZGVyaW5nKCk7XG4gIH1cblxuICBnZXRPckNyZWF0ZVJlbmRlclBpcGVsaW5lKFxuICAgIHJlbmRlclBpcGVsaW5lSWQ6IHN0cmluZyxcbiAgICBwaXBlbGluZUxheW91dEtleTogc3RyaW5nLFxuICAgIHBpcGVsaW5lTGF5b3V0OiBHUFVQaXBlbGluZUxheW91dCxcbiAgICBwcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICB6V3JpdGU6IGJvb2xlYW4sXG4gICAgb3B0aW9uczogeyBkZXB0aE9ubHk/OiBib29sZWFuOyBhbGxvd0VxdWFsRGVwdGg/OiBib29sZWFuIH0gPSB7fVxuICApOiBbR1BVUmVuZGVyUGlwZWxpbmUsIGJvb2xlYW5dIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlclBpcGVsaW5lcy5nZXRPckNyZWF0ZVJlbmRlclBpcGVsaW5lKFxuICAgICAgcmVuZGVyUGlwZWxpbmVJZCxcbiAgICAgIHBpcGVsaW5lTGF5b3V0S2V5LFxuICAgICAgcGlwZWxpbmVMYXlvdXQsXG4gICAgICBwcmltaXRpdmUsXG4gICAgICBtYXRlcmlhbCxcbiAgICAgIHJlbmRlclBhc3MsXG4gICAgICB6V3JpdGUsXG4gICAgICBvcHRpb25zXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdWJtaXRzIGFsbCByZWNvcmRlZCBjb21tYW5kcyB0byB0aGUgR1BVIHF1ZXVlIGFuZCByZXNldHMgdGhlIGNvbW1hbmQgZW5jb2Rlci5cbiAgICogVGhpcyBtZXRob2QgbXVzdCBiZSBjYWxsZWQgdG8gZXhlY3V0ZSBhbnkgcmVjb3JkZWQgcmVuZGVyaW5nIGNvbW1hbmRzLlxuICAgKi9cbiAgZmx1c2goKSB7XG4gICAgdGhpcy5fX2ZyYW1lLmZsdXNoKCk7XG4gIH1cblxuICBzZXRDb2xvcldyaXRlTWFzayhtYXRlcmlhbDogTWF0ZXJpYWwpOiBHUFVDb2xvcldyaXRlRmxhZ3Mge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyUGlwZWxpbmVzLnNldENvbG9yV3JpdGVNYXNrKG1hdGVyaWFsKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgQ3ViZSBUZXh0dXJlIGZyb20gaW1hZ2UgZmlsZXMuXG4gICAqIEBwYXJhbSBiYXNlVXJpIHRoZSBiYXNlIHVyaSB0byBsb2FkIGltYWdlcztcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnQgdGhlIG51bWJlciBvZiBtaXAgbGV2ZWxzIChpbmNsdWRlIHJvb3QgbGV2ZWwpLiBpZiBubyBtaXBtYXAsIHRoZSB2YWx1ZSBzaG91bGQgYmUgMTtcbiAgICogQHJldHVybnMgdGhlIFdlYkdMUmVzb3VyY2VIYW5kbGUgZm9yIHRoZSBnZW5lcmF0ZWQgQ3ViZSBUZXh0dXJlXG4gICAqL1xuICBjcmVhdGVDdWJlVGV4dHVyZUZyb21GaWxlcyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBiYXNlVXJpOiBzdHJpbmcsXG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQsXG4gICAgaXNOYW1lUG9zTmVnOiBib29sZWFuLFxuICAgIGhkcmlGb3JtYXQ6IEhkcmlGb3JtYXRFbnVtXG4gICkge1xuICAgIHJldHVybiB0aGlzLl9fY3ViZVRleHR1cmVzLmNyZWF0ZUN1YmVUZXh0dXJlRnJvbUZpbGVzKGVuZ2luZSwgYmFzZVVyaSwgbWlwTGV2ZWxDb3VudCwgaXNOYW1lUG9zTmVnLCBoZHJpRm9ybWF0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgYSBDdWJlVGV4dHVyZVxuICAgKlxuICAgKiBAcGFyYW0gbWlwTGV2ZWxDb3VudFxuICAgKiBAcGFyYW0gaW1hZ2VzXG4gICAqIEBwYXJhbSB3aWR0aFxuICAgKiBAcGFyYW0gaGVpZ2h0XG4gICAqIEByZXR1cm5zIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgY3JlYXRlQ3ViZVRleHR1cmUoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQsXG4gICAgaW1hZ2VzOiBBcnJheTx7XG4gICAgICBwb3NYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgfT4sXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplXG4gICk6IFtudW1iZXIsIFNhbXBsZXJdIHtcbiAgICByZXR1cm4gdGhpcy5fX2N1YmVUZXh0dXJlcy5jcmVhdGVDdWJlVGV4dHVyZShlbmdpbmUsIG1pcExldmVsQ291bnQsIGltYWdlcywgd2lkdGgsIGhlaWdodCk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgVGV4dHVyZUFycmF5XG4gICAqIEBwYXJhbSB3aWR0aFxuICAgKiBAcGFyYW0gaGVpZ2h0XG4gICAqIEBwYXJhbSBhcnJheUxlbmd0aFxuICAgKiBAcGFyYW0gbWlwTGV2ZWxDb3VudFxuICAgKiBAcGFyYW0gaW50ZXJuYWxGb3JtYXRcbiAgICogQHBhcmFtIGZvcm1hdFxuICAgKiBAcGFyYW0gdHlwZVxuICAgKiBAcmV0dXJucyB0ZXh0dXJlIGhhbmRsZVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZUFycmF5KFxuICAgIHdpZHRoOiBTaXplLFxuICAgIGhlaWdodDogU2l6ZSxcbiAgICBhcnJheUxlbmd0aDogU2l6ZSxcbiAgICBtaXBMZXZlbENvdW50OiBTaXplLFxuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bSxcbiAgICBfZm9ybWF0OiBQaXhlbEZvcm1hdEVudW0sXG4gICAgX3R5cGU6IENvbXBvbmVudFR5cGVFbnVtLFxuICAgIGltYWdlRGF0YTogVHlwZWRBcnJheVxuICApOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlQXJyYXkoXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGFycmF5TGVuZ3RoLFxuICAgICAgbWlwTGV2ZWxDb3VudCxcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgX2Zvcm1hdCxcbiAgICAgIF90eXBlLFxuICAgICAgaW1hZ2VEYXRhXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgc3RvcmFnZSBidWZmZXIgZnJvbSBhIEZsb2F0MzJBcnJheSBhbmQgcmVnaXN0ZXJzIGl0IGFzIGEgV2ViR1BVIHJlc291cmNlLlxuICAgKiBTdG9yYWdlIGJ1ZmZlcnMgYXJlIHVzZWQgZm9yIHN0b3JpbmcgbGFyZ2UgYW1vdW50cyBvZiBkYXRhIGFjY2Vzc2libGUgZnJvbSBzaGFkZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVycyAtIFRoZSBidWZmZXJzIGNvbnRhaW5pbmcgdGhlIGRhdGEgdG8gc3RvcmVcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIHN0b3JhZ2UgYnVmZmVyIHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVTdG9yYWdlQnVmZmVyKGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnM6IEJ1ZmZlcltdKSB7XG4gICAgcmV0dXJuIHRoaXMuX19zdG9yYWdlQnVmZmVycy5jcmVhdGVTdG9yYWdlQnVmZmVyKGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgYW4gZXhpc3Rpbmcgc3RvcmFnZSBidWZmZXIgd2l0aCBuZXcgZGF0YS5cbiAgICogT25seSB1cGRhdGVzIHRoZSBzcGVjaWZpZWQgbnVtYmVyIG9mIGNvbXBvbmVudHMgdG8gb3B0aW1pemUgZGF0YSB0cmFuc2Zlci5cbiAgICpcbiAgICogQHBhcmFtIHN0b3JhZ2VCdWZmZXJIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHN0b3JhZ2UgYnVmZmVyIHRvIHVwZGF0ZVxuICAgKiBAcGFyYW0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVycyAtIE5ldyBkYXRhIHRvIHdyaXRlIHRvIHRoZSBidWZmZXJcbiAgICovXG4gIHVwZGF0ZVN0b3JhZ2VCdWZmZXIoXG4gICAgc3RvcmFnZUJ1ZmZlckhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG4gICAgZ3B1SW5zdGFuY2VEYXRhQnVmZmVyczogQnVmZmVyW10sXG4gICAgZXhjbHVkZWRCeXRlUmFuZ2VzOiByZWFkb25seSBbbnVtYmVyLCBudW1iZXJdW10gPSBbXVxuICApIHtcbiAgICB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMudXBkYXRlU3RvcmFnZUJ1ZmZlcihzdG9yYWdlQnVmZmVySGFuZGxlLCBncHVJbnN0YW5jZURhdGFCdWZmZXJzLCBleGNsdWRlZEJ5dGVSYW5nZXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyBieXRlIHJhbmdlcyBvZiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgdG8gdGhlIHN0b3JhZ2UgYnVmZmVyLlxuICAgKlxuICAgKiBAcGFyYW0gc3RvcmFnZUJ1ZmZlckhhbmRsZSAtIEhhbmRsZSB0byB0aGUgc3RvcmFnZSBidWZmZXJcbiAgICogQHBhcmFtIGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMgLSBUaGUgR1BVIGluc3RhbmNlIGRhdGEgYnVmZmVycyAobGF5ZXJzKVxuICAgKiBAcGFyYW0gYnl0ZVJhbmdlcyAtIFRoZSByYW5nZXMgYFtzdGFydCwgZW5kKWAgaW4gdGhlIGNvbmNhdGVuYXRlZCBsYXllcnMuIEEgcmFuZ2UgbXVzdCBub3Qgc3BhbiBsYXllcnMuXG4gICAqL1xuICB1cGRhdGVTdG9yYWdlQnVmZmVyUmFuZ2VzKFxuICAgIHN0b3JhZ2VCdWZmZXJIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnM6IEJ1ZmZlcltdLFxuICAgIGJ5dGVSYW5nZXM6IHJlYWRvbmx5IFtudW1iZXIsIG51bWJlcl1bXVxuICApIHtcbiAgICB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMudXBkYXRlU3RvcmFnZUJ1ZmZlclJhbmdlcyhzdG9yYWdlQnVmZmVySGFuZGxlLCBncHVJbnN0YW5jZURhdGFCdWZmZXJzLCBieXRlUmFuZ2VzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgc3RvcmFnZSBidWZmZXIgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIChib3VuZCBhdCBncm91cCAwLCBiaW5kaW5nIDAgb2YgdGhlIHJlbmRlciBwaXBlbGluZXMpLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9nZXRTdG9yYWdlQnVmZmVyKCk6IEdQVUJ1ZmZlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRTdG9yYWdlQnVmZmVyKCk7XG4gIH1cblxuICBkZXN0cm95U3RvcmFnZUJ1ZmZlcihzdG9yYWdlQnVmZmVySGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuX19zdG9yYWdlQnVmZmVycy5kZXN0cm95U3RvcmFnZUJ1ZmZlcihzdG9yYWdlQnVmZmVySGFuZGxlKTtcbiAgfVxuXG4gIGNyZWF0ZVN0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyKGlucHV0QXJyYXk6IEZsb2F0MzJBcnJheSkge1xuICAgIHJldHVybiB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuY3JlYXRlU3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIoaW5wdXRBcnJheSk7XG4gIH1cblxuICBkZWxldGVTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcihzdG9yYWdlQnVmZmVySGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuX19zdG9yYWdlQnVmZmVycy5kZWxldGVTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcihzdG9yYWdlQnVmZmVySGFuZGxlKTtcbiAgfVxuXG4gIHVwZGF0ZVN0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyKFxuICAgIHN0b3JhZ2VCdWZmZXJIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIGlucHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICB1cGRhdGVDb21wb25lbnRTaXplOiBDb3VudFxuICApIHtcbiAgICB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMudXBkYXRlU3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIoc3RvcmFnZUJ1ZmZlckhhbmRsZSwgaW5wdXRBcnJheSwgdXBkYXRlQ29tcG9uZW50U2l6ZSk7XG4gIH1cblxuICBjcmVhdGVCaW5kR3JvdXBMYXlvdXRGb3JEcmF3UGFyYW1ldGVycygpIHtcbiAgICB0aGlzLl9fZHJhd1BhcmFtZXRlcnMuY3JlYXRlQmluZEdyb3VwTGF5b3V0Rm9yRHJhd1BhcmFtZXRlcnMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZWxlY3RzIHRoZSBkcmF3IHBhcmFtZXRlcnMgKGdyb3VwIDMpIGZvciB0aGUgbmV4dCBkcmF3KCkuXG4gICAqXG4gICAqIFRoZSBwYXJhbWV0ZXJzIGFyZSBzdG9yZWQgaW4gYW4gaW1tdXRhYmxlIHVuaWZvcm0gYnVmZmVyIHNoYXJlZCBieSBldmVyeSBkcmF3IHdpdGggdGhlIHNhbWUgdmFsdWVzLFxuICAgKiBzbyBjb25zZWN1dGl2ZSBkcmF3cyBvZiB0aGUgc2FtZSBtYXRlcmlhbCBhbmQgY2FtZXJhIGtlZXAgdGhlIHNhbWUgYmluZCBncm91cC5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsU2lkIC0gVGhlIG1hdGVyaWFsIFNJRFxuICAgKiBAcGFyYW0gY2FtZXJhU0lEIC0gVGhlIGNhbWVyYSBjb21wb25lbnQgU0lEXG4gICAqIEBwYXJhbSBlbnZpcm9ubWVudFNJRCAtIFRoZSBzbG90IG9mIHRoZSBlbnZpcm9ubWVudCB0YWJsZSBvZiB0aGUgcmVuZGVyIHBhc3MgKHNlZSBgRW52aXJvbm1lbnRgKVxuICAgKiBAcGFyYW0gY3VycmVudFByaW1pdGl2ZUlkeCAtIFRoZSBpbmRleCBvZiB0aGUgcHJpbWl0aXZlIGFtb25nIHRoZSBwcmltaXRpdmVzIHdpdGggbW9ycGggdGFyZ2V0c1xuICAgKiBAcGFyYW0gbW9ycGhUYXJnZXROdW1iZXIgLSBUaGUgbnVtYmVyIG9mIG1vcnBoIHRhcmdldHMgb2YgdGhlIHByaW1pdGl2ZVxuICAgKiBAcGFyYW0gZGVmb3JtZWRWZXJ0ZXhPZmZzZXQgLSBUaGUgb2Zmc2V0IG9mIHRoZSBwcmltaXRpdmUgaW4gdGhlIGRlZm9ybWVkIHZlcnRpY2VzIG9mIGl0cyBtZXNoIGluc3RhbmNlIChzZWVcbiAgICogICBwcm9jZXNzR2VvbWV0cnkpLCBmb3IgYSBkcmF3IG9mIHRoZSB2ZXJ0aWNlcyBkZWZvcm1lZCBieSB0aGUgR1BVIGN1bGxpbmcncyBjb21wdXRlIHNoYWRlclxuICAgKi9cbiAgc2V0RHJhd1BhcmFtZXRlcnMoXG4gICAgbWF0ZXJpYWxTaWQ6IEluZGV4LFxuICAgIGNhbWVyYVNJRDogSW5kZXgsXG4gICAgZW52aXJvbm1lbnRTSUQ6IEluZGV4LFxuICAgIGN1cnJlbnRQcmltaXRpdmVJZHg6IEluZGV4LFxuICAgIG1vcnBoVGFyZ2V0TnVtYmVyOiBDb3VudCxcbiAgICBkZWZvcm1lZFZlcnRleE9mZnNldDogSW5kZXggPSAwXG4gICkge1xuICAgIHRoaXMuX19kcmF3UGFyYW1ldGVycy5zZXREcmF3UGFyYW1ldGVycyhcbiAgICAgIG1hdGVyaWFsU2lkLFxuICAgICAgY2FtZXJhU0lELFxuICAgICAgZW52aXJvbm1lbnRTSUQsXG4gICAgICBjdXJyZW50UHJpbWl0aXZlSWR4LFxuICAgICAgbW9ycGhUYXJnZXROdW1iZXIsXG4gICAgICBkZWZvcm1lZFZlcnRleE9mZnNldFxuICAgICk7XG4gIH1cblxuICBjcmVhdGVVbmlmb3JtTW9ycGhPZmZzZXRzQnVmZmVyKHNpemVJbkJ5dGU6IENvdW50KSB7XG4gICAgcmV0dXJuIHRoaXMuX19zdG9yYWdlQnVmZmVycy5jcmVhdGVVbmlmb3JtTW9ycGhPZmZzZXRzQnVmZmVyKHNpemVJbkJ5dGUpO1xuICB9XG5cbiAgdXBkYXRlVW5pZm9ybU1vcnBoT2Zmc2V0c0J1ZmZlcihpbnB1dEFycmF5OiBVaW50MzJBcnJheSwgZWxlbWVudE51bTogQ291bnQpIHtcbiAgICB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMudXBkYXRlVW5pZm9ybU1vcnBoT2Zmc2V0c0J1ZmZlcihpbnB1dEFycmF5LCBlbGVtZW50TnVtKTtcbiAgfVxuXG4gIGNyZWF0ZVVuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIoc2l6ZUluQnl0ZTogQ291bnQpIHtcbiAgICByZXR1cm4gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmNyZWF0ZVVuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIoc2l6ZUluQnl0ZSk7XG4gIH1cblxuICB1cGRhdGVVbmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyKGlucHV0QXJyYXk6IEZsb2F0MzJBcnJheSwgZWxlbWVudE51bTogQ291bnQpIHtcbiAgICB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMudXBkYXRlVW5pZm9ybU1vcnBoV2VpZ2h0c0J1ZmZlcihpbnB1dEFycmF5LCBlbGVtZW50TnVtKTtcbiAgfVxuXG4gIGRlbGV0ZVVuaWZvcm1CdWZmZXIodW5pZm9ybUJ1ZmZlckhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuZGVsZXRlVW5pZm9ybUJ1ZmZlcih1bmlmb3JtQnVmZmVySGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgYSBUZXh0dXJlXG4gICAqIEBwYXJhbSBpbWFnZURhdGFcbiAgICogQHBhcmFtIHBhcmFtMVxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgYXN5bmMgY3JlYXRlVGV4dHVyZUZyb21IVE1MSW1hZ2VFbGVtZW50KFxuICAgIGltYWdlRGF0YTogSFRNTEltYWdlRWxlbWVudCxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfToge1xuICAgICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgICAgd2lkdGg6IFNpemU7XG4gICAgICBoZWlnaHQ6IFNpemU7XG4gICAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgICB9XG4gICk6IFByb21pc2U8V2ViR1BVUmVzb3VyY2VIYW5kbGU+IHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVGcm9tSFRNTEltYWdlRWxlbWVudChpbWFnZURhdGEsIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgQ29tcHJlc3NlZFRleHR1cmVGcm9tQmFzaXNcbiAgICogQHBhcmFtIGJhc2lzRmlsZVxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgY3JlYXRlQ29tcHJlc3NlZFRleHR1cmVGcm9tQmFzaXMoYmFzaXNGaWxlOiBCYXNpc0ZpbGUpOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX19jb21wcmVzc2VkVGV4dHVyZXMuY3JlYXRlQ29tcHJlc3NlZFRleHR1cmVGcm9tQmFzaXMoYmFzaXNGaWxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgYW5kIGJpbmQgY29tcHJlc3NlZCB0ZXh0dXJlIG9iamVjdFxuICAgKiBAcGFyYW0gdGV4dHVyZURhdGFBcnJheSB0cmFuc2NvZGVkIHRleHR1cmUgZGF0YSBmb3IgZWFjaCBtaXBtYXBzKGxldmVscylcbiAgICogQHBhcmFtIGNvbXByZXNzaW9uVGV4dHVyZVR5cGVcbiAgICovXG4gIGNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlKFxuICAgIHRleHR1cmVEYXRhQXJyYXk6IFRleHR1cmVEYXRhW10sXG4gICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZTogQ29tcHJlc3Npb25UZXh0dXJlVHlwZUVudW1cbiAgKTogUHJvbWlzZTxXZWJHUFVSZXNvdXJjZUhhbmRsZT4ge1xuICAgIHJldHVybiB0aGlzLl9fY29tcHJlc3NlZFRleHR1cmVzLmNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlKHRleHR1cmVEYXRhQXJyYXksIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIGFsbG9jYXRlIGEgVGV4dHVyZVxuICAgKiBAcGFyYW0gZm9ybWF0IC0gdGhlIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gd2lkdGggLSB0aGUgd2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIGhlaWdodCAtIHRoZSBoZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIG1pcG1hcENvdW50IC0gdGhlIG51bWJlciBvZiBtaXBtYXAgbGV2ZWxzXG4gICAqIEByZXR1cm5zIHRoZSBoYW5kbGUgb2YgdGhlIHRleHR1cmVcbiAgICovXG4gIGFsbG9jYXRlVGV4dHVyZSh7XG4gICAgZm9ybWF0LFxuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICBtaXBMZXZlbENvdW50LFxuICB9OiB7XG4gICAgZm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQ7XG4gIH0pOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5hbGxvY2F0ZVRleHR1cmUoeyBmb3JtYXQsIHdpZHRoLCBoZWlnaHQsIG1pcExldmVsQ291bnQgfSk7XG4gIH1cblxuICAvKipcbiAgICogTG9hZCBhbiBpbWFnZSB0byBhIHNwZWNpZmljIG1pcCBsZXZlbCBvZiBhIHRleHR1cmVcbiAgICogQHBhcmFtIG1pcExldmVsIC0gdGhlIG1pcCBsZXZlbCB0byBsb2FkIHRoZSBpbWFnZSB0b1xuICAgKiBAcGFyYW0gdGV4dHVyZVVpZCAtIHRoZSBoYW5kbGUgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIGZvcm1hdCAtIHRoZSBmb3JtYXQgb2YgdGhlIGltYWdlXG4gICAqIEBwYXJhbSB0eXBlIC0gdGhlIHR5cGUgb2YgdGhlIGRhdGFcbiAgICogQHBhcmFtIHhPZmZzZXQgLSB0aGUgeCBvZmZzZXQgb2YgY29weSByZWdpb25cbiAgICogQHBhcmFtIHlPZmZzZXQgLSB0aGUgeSBvZmZzZXQgb2YgY29weSByZWdpb25cbiAgICogQHBhcmFtIHdpZHRoIC0gdGhlIHdpZHRoIG9mIHRoZSBpbWFnZVxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gdGhlIGhlaWdodCBvZiB0aGUgaW1hZ2VcbiAgICogQHBhcmFtIGRhdGEgLSB0aGUgdHlwZWRhcnJheSBkYXRhIG9mIHRoZSBpbWFnZVxuICAgKi9cbiAgYXN5bmMgbG9hZEltYWdlVG9NaXBMZXZlbE9mVGV4dHVyZTJEKHtcbiAgICBtaXBMZXZlbCxcbiAgICB0ZXh0dXJlVWlkLFxuICAgIGZvcm1hdCxcbiAgICB0eXBlLFxuICAgIHhPZmZzZXQsXG4gICAgeU9mZnNldCxcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgcm93U2l6ZUJ5UGl4ZWwsXG4gICAgZGF0YSxcbiAgfToge1xuICAgIG1pcExldmVsOiBJbmRleDtcbiAgICB0ZXh0dXJlVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlO1xuICAgIGZvcm1hdDogVGV4dHVyZUZvcm1hdEVudW07XG4gICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgeE9mZnNldDogbnVtYmVyO1xuICAgIHlPZmZzZXQ6IG51bWJlcjtcbiAgICB3aWR0aDogbnVtYmVyO1xuICAgIGhlaWdodDogbnVtYmVyO1xuICAgIHJvd1NpemVCeVBpeGVsOiBudW1iZXI7XG4gICAgZGF0YTogVHlwZWRBcnJheTtcbiAgfSkge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMubG9hZEltYWdlVG9NaXBMZXZlbE9mVGV4dHVyZTJEKHtcbiAgICAgIG1pcExldmVsLFxuICAgICAgdGV4dHVyZVVpZCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICB4T2Zmc2V0LFxuICAgICAgeU9mZnNldCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgcm93U2l6ZUJ5UGl4ZWwsXG4gICAgICBkYXRhLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgdGhhdCBjYW4gYmUgdXNlZCBhcyBhIGNvbG9yIGF0dGFjaG1lbnQgaW4gZnJhbWVidWZmZXJzLlxuICAgKiBUaGlzIHRleHR1cmUgY2FuIGJlIHJlbmRlcmVkIHRvIGFuZCBhbHNvIHVzZWQgYXMgYSB0ZXh0dXJlIGlucHV0IGluIHNoYWRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIGZvciB0aGUgcmVuZGVyIHRhcmdldCB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZSBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmUgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBwYXJhbXMubWlwTGV2ZWxDb3VudCAtIE51bWJlciBvZiBtaXBtYXAgbGV2ZWxzIHRvIGNyZWF0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIFRleHR1cmUgZm9ybWF0IGZvciB0aGUgcmVuZGVyIHRhcmdldFxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgcmVuZGVyIHRhcmdldCB0ZXh0dXJlIHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlKHtcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgICBmb3JtYXQsXG4gIH06IHtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQ7XG4gICAgZm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgfSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmUoeyB3aWR0aCwgaGVpZ2h0LCBtaXBMZXZlbENvdW50LCBmb3JtYXQgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHJlbmRlciB0YXJnZXQgdGV4dHVyZSBhcnJheSB0aGF0IGNhbiBob2xkIG11bHRpcGxlIDJEIHRleHR1cmVzLlxuICAgKiBVc2VmdWwgZm9yIHRlY2huaXF1ZXMgbGlrZSBzaGFkb3cgbWFwcGluZyB3aXRoIG11bHRpcGxlIGxpZ2h0cyBvciBsYXllcmVkIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gZm9yIHRoZSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgYXJyYXlcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIGVhY2ggdGV4dHVyZSBsYXllciBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgZWFjaCB0ZXh0dXJlIGxheWVyIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuYXJyYXlMZW5ndGggLSBOdW1iZXIgb2YgdGV4dHVyZSBsYXllcnMgaW4gdGhlIGFycmF5XG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCByZW5kZXIgdGFyZ2V0IHRleHR1cmUgYXJyYXkgcmVzb3VyY2VcbiAgICovXG4gIGNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmVBcnJheSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIGludGVybmFsRm9ybWF0LFxuICAgIGFycmF5TGVuZ3RoLFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBhcnJheUxlbmd0aDogQ291bnQ7XG4gIH0pOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlQXJyYXkoeyB3aWR0aCwgaGVpZ2h0LCBpbnRlcm5hbEZvcm1hdCwgYXJyYXlMZW5ndGggfSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHJlbmRlciB0YXJnZXQgY3ViZSB0ZXh0dXJlIGZvciBlbnZpcm9ubWVudCBtYXBwaW5nIG9yIG9tbmlkaXJlY3Rpb25hbCBzaGFkb3cgbWFwcGluZy5cbiAgICogVGhpcyBjcmVhdGVzIGEgY3ViZSB0ZXh0dXJlIHdpdGggNiBmYWNlcyB0aGF0IGNhbiBiZSByZW5kZXJlZCB0by5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gZm9yIHRoZSByZW5kZXIgdGFyZ2V0IGN1YmUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgZWFjaCBjdWJlIGZhY2UgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIGVhY2ggY3ViZSBmYWNlIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gcGFyYW1zLm1pcExldmVsQ291bnQgLSBOdW1iZXIgb2YgbWlwbWFwIGxldmVscyB0byBjcmVhdGVcbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBUZXh0dXJlIGZvcm1hdCBmb3IgdGhlIHJlbmRlciB0YXJnZXRcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIHJlbmRlciB0YXJnZXQgY3ViZSB0ZXh0dXJlIHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIG1pcExldmVsQ291bnQsXG4gICAgZm9ybWF0LFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIG1pcExldmVsQ291bnQ6IENvdW50O1xuICAgIGZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gIH0pOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSh7IHdpZHRoLCBoZWlnaHQsIG1pcExldmVsQ291bnQsIGZvcm1hdCB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgcmVuZGVyIGJ1ZmZlciBmb3IgbXVsdGlzYW1wbGluZyAoTVNBQSkgb3IgYXMgYSByZW5kZXIgYXR0YWNobWVudC5cbiAgICogUmVuZGVyIGJ1ZmZlcnMgYXJlIHRleHR1cmVzIHRoYXQgYXJlIG9ubHkgdXNlZCBmb3IgcmVuZGVyaW5nIGFuZCBjYW5ub3QgYmUgc2FtcGxlZCBpbiBzaGFkZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgcmVuZGVyIGJ1ZmZlciBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgcmVuZGVyIGJ1ZmZlciBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSByZW5kZXIgYnVmZmVyXG4gICAqIEBwYXJhbSBpc01TQUEgLSBXaGV0aGVyIHRvIGVuYWJsZSBtdWx0aXNhbXBsaW5nXG4gICAqIEBwYXJhbSBzYW1wbGVDb3VudE1TQUEgLSBOdW1iZXIgb2Ygc2FtcGxlcyBmb3IgTVNBQSAoaWdub3JlZCBpZiBpc01TQUEgaXMgZmFsc2UpXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCByZW5kZXIgYnVmZmVyIHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVSZW5kZXJCdWZmZXIoXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplLFxuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bSxcbiAgICBpc01TQUE6IGJvb2xlYW4sXG4gICAgc2FtcGxlQ291bnRNU0FBOiBDb3VudFxuICApOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCB0ZXh0dXJlRGVzY3JpcHRvcjogR1BVVGV4dHVyZURlc2NyaXB0b3IgPSB7XG4gICAgICBzaXplOiBbd2lkdGgsIGhlaWdodCwgMV0sXG4gICAgICBmb3JtYXQ6IGludGVybmFsRm9ybWF0LndlYmdwdSBhcyBHUFVUZXh0dXJlRm9ybWF0LFxuICAgICAgc2FtcGxlQ291bnQ6IGlzTVNBQSA/IHNhbXBsZUNvdW50TVNBQSA6IDEsXG4gICAgICB1c2FnZTogR1BVVGV4dHVyZVVzYWdlLkNPUFlfU1JDIHwgR1BVVGV4dHVyZVVzYWdlLlJFTkRFUl9BVFRBQ0hNRU5ULFxuICAgIH07XG5cbiAgICBjb25zdCBncHVUZXh0dXJlID0gZ3B1RGV2aWNlLmNyZWF0ZVRleHR1cmUodGV4dHVyZURlc2NyaXB0b3IpO1xuXG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGdwdVRleHR1cmUpO1xuXG4gICAgcmV0dXJuIHRleHR1cmVIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogZGVsZXRlIGEgUmVuZGVyQnVmZmVyXG4gICAqIEBwYXJhbSByZW5kZXJCdWZmZXJVaWRcbiAgICovXG4gIGRlbGV0ZVJlbmRlckJ1ZmZlcihyZW5kZXJCdWZmZXJVaWQ6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5mbHVzaCgpO1xuICAgIHRoaXMuY2xlYXJDYWNoZSgpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KHJlbmRlckJ1ZmZlclVpZCkgYXMgR1BVVGV4dHVyZTtcblxuICAgIGlmICh0ZXh0dXJlICE9IG51bGwpIHtcbiAgICAgIHRleHR1cmUuZGVzdHJveSgpO1xuICAgICAgdGhpcy5fX3dlYkdwdVJlc291cmNlcy5kZWxldGUocmVuZGVyQnVmZmVyVWlkKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogY29weSBUZXh0dXJlIERhdGFcbiAgICogQHBhcmFtIGZyb21UZXh0dXJlXG4gICAqIEBwYXJhbSB0b1RleHR1cmVcbiAgICovXG4gIGNvcHlUZXh0dXJlRGF0YShmcm9tVGV4dHVyZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsIHRvVGV4dHVyZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBjb25zdCBmcm9tID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoZnJvbVRleHR1cmUpIGFzIEdQVVRleHR1cmU7XG4gICAgY29uc3QgdG8gPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0b1RleHR1cmUpIGFzIEdQVVRleHR1cmU7XG4gICAgdGhpcy5fX2ZsdXNoUmVuZGVyUGFzc1dvcmsoKTtcbiAgICB0aGlzLl9fZnJhbWUuZ2V0Q29tbWFuZEVuY29kZXIoKSEuY29weVRleHR1cmVUb1RleHR1cmUoXG4gICAgICB7XG4gICAgICAgIHRleHR1cmU6IGZyb20sXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICB0ZXh0dXJlOiB0byxcbiAgICAgIH0sXG4gICAgICBbdG8ud2lkdGgsIHRvLmhlaWdodCwgMV1cbiAgICApO1xuICB9XG5cbiAgaXNNaXBwbWFwcGVkVGV4dHVyZSh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0ZXh0dXJlSGFuZGxlKSBhcyBHUFVUZXh0dXJlO1xuICAgIGlmICh0ZXh0dXJlLm1pcExldmVsQ291bnQgPiAxKSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgZHVwbGljYXRlVGV4dHVyZUFzTWlwbWFwcGVkKGZyb21UZXh0dXJlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFtXZWJHUFVSZXNvdXJjZUhhbmRsZSwgV2ViR1BVUmVzb3VyY2VIYW5kbGVdIHtcbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChmcm9tVGV4dHVyZSkgYXMgR1BVVGV4dHVyZTtcblxuICAgIC8vIENyZWF0ZSBhIG5ldyB0ZXh0dXJlIHdpdGggdGhlIHNhbWUgZGVzY3JpcHRvclxuICAgIGNvbnN0IHRleHR1cmVEZXNjcmlwdG9yID0ge1xuICAgICAgc2l6ZToge1xuICAgICAgICB3aWR0aDogdGV4dHVyZS53aWR0aCxcbiAgICAgICAgaGVpZ2h0OiB0ZXh0dXJlLmhlaWdodCxcbiAgICAgICAgZGVwdGhPckFycmF5TGF5ZXJzOiB0ZXh0dXJlLmRlcHRoT3JBcnJheUxheWVycyxcbiAgICAgIH0sXG4gICAgICBtaXBMZXZlbENvdW50OiBNYXRoVXRpbC5nZXRNaXBMZXZlbENvdW50KHRleHR1cmUud2lkdGgsIHRleHR1cmUuaGVpZ2h0KSxcbiAgICAgIGZvcm1hdDogdGV4dHVyZS5mb3JtYXQsXG4gICAgICB1c2FnZTogdGV4dHVyZS51c2FnZSxcbiAgICB9O1xuICAgIGNvbnN0IG5ld1RleHR1cmUgPSBncHVEZXZpY2UuY3JlYXRlVGV4dHVyZSh0ZXh0dXJlRGVzY3JpcHRvcik7XG5cbiAgICB0aGlzLl9fZmx1c2hSZW5kZXJQYXNzV29yaygpO1xuXG4gICAgLy8gQ29weSB0aGUgdGV4dHVyZSB0byB0aGUgbmV3IHRleHR1cmVcbiAgICB0aGlzLl9fZnJhbWVcbiAgICAgIC5nZXRDb21tYW5kRW5jb2RlcigpIVxuICAgICAgLmNvcHlUZXh0dXJlVG9UZXh0dXJlKFxuICAgICAgICB7IHRleHR1cmU6IHRleHR1cmUgfSxcbiAgICAgICAgeyB0ZXh0dXJlOiBuZXdUZXh0dXJlIH0sXG4gICAgICAgIHsgd2lkdGg6IHRleHR1cmUud2lkdGgsIGhlaWdodDogdGV4dHVyZS5oZWlnaHQsIGRlcHRoT3JBcnJheUxheWVyczogMSB9XG4gICAgICApO1xuXG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG5ld1RleHR1cmUpO1xuICAgIGNvbnN0IHRleHR1cmVWaWV3SGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UobmV3VGV4dHVyZS5jcmVhdGVWaWV3KCkpO1xuXG4gICAgcmV0dXJuIFt0ZXh0dXJlSGFuZGxlLCB0ZXh0dXJlVmlld0hhbmRsZV07XG4gIH1cblxuICAvKipcbiAgICogYXR0YWNoIHRoZSBEZXB0aEJ1ZmZlciB0byB0aGUgRnJhbWVCdWZmZXJPYmplY3RcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIGEgRnJhbWVidWZmZXJcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgYSBEZXB0aEJ1ZmZlclxuICAgKi9cbiAgYXR0YWNoRGVwdGhCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KF9mcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIF9yZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSk6IHZvaWQge31cblxuICAvKipcbiAgICogYXR0YWNoIHRoZSBTdGVuY2lsQnVmZmVyIHRvIHRoZSBGcmFtZUJ1ZmZlck9iamVjdFxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgYSBGcmFtZWJ1ZmZlclxuICAgKiBAcGFyYW0gcmVuZGVyYWJsZSBhIFN0ZW5jaWxCdWZmZXJcbiAgICovXG4gIGF0dGFjaFN0ZW5jaWxCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KF9mcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIF9yZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSk6IHZvaWQge31cblxuICAvKipcbiAgICogYXR0YWNoIHRoZSBkZXB0aFN0ZW5jaWxCdWZmZXIgdG8gdGhlIEZyYW1lQnVmZmVyT2JqZWN0XG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciBhIEZyYW1lYnVmZmVyXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIGEgZGVwdGhTdGVuY2lsQnVmZmVyXG4gICAqL1xuICBhdHRhY2hEZXB0aFN0ZW5jaWxCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KF9mcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIF9yZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSk6IHZvaWQge31cblxuICAvKipcbiAgICogY3JlYXRlIGEgRnJhbWVCdWZmZXJPYmplY3RcbiAgICogQHJldHVybnNcbiAgICovXG4gIGNyZWF0ZUZyYW1lQnVmZmVyT2JqZWN0KCkge1xuICAgIHJldHVybiAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBkZWxldGUgYSBGcmFtZUJ1ZmZlck9iamVjdFxuICAgKiBAcGFyYW0gZnJhbWVCdWZmZXJPYmplY3RIYW5kbGVcbiAgICovXG4gIGRlbGV0ZUZyYW1lQnVmZmVyT2JqZWN0KF9mcmFtZUJ1ZmZlck9iamVjdEhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiB2b2lkIHt9XG5cbiAgLyoqXG4gICAqIGF0dGFjaCB0aGUgQ29sb3JCdWZmZXIgdG8gdGhlIEZyYW1lQnVmZmVyT2JqZWN0XG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciBhIEZyYW1lYnVmZmVyXG4gICAqIEBwYXJhbSBhdHRhY2htZW50SW5kZXggYSBhdHRhY2htZW50IGluZGV4XG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIGEgQ29sb3JCdWZmZXJcbiAgICovXG4gIGF0dGFjaENvbG9yQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChfZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCBfYXR0YWNobWVudEluZGV4OiBJbmRleCwgX3JlbmRlcmFibGU6IElSZW5kZXJhYmxlKSB7XG4gICAgcmV0dXJuO1xuICB9XG5cbiAgLyoqXG4gICAqIGF0dGFjaCB0aGUgQ29sb3JCdWZmZXIgdG8gdGhlIEZyYW1lQnVmZmVyT2JqZWN0XG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciBhIEZyYW1lYnVmZmVyXG4gICAqIEBwYXJhbSBhdHRhY2htZW50SW5kZXggYSBhdHRhY2htZW50IGluZGV4XG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIGEgQ29sb3JCdWZmZXJcbiAgICogQHBhcmFtIGxheWVySW5kZXggYSBsYXllciBpbmRleFxuICAgKiBAcGFyYW0gbWlwTGV2ZWwgYSBtaXAgbGV2ZWxcbiAgICovXG4gIGF0dGFjaENvbG9yQnVmZmVyTGF5ZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KFxuICAgIF9mcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsXG4gICAgX2F0dGFjaG1lbnRJbmRleDogSW5kZXgsXG4gICAgX3JlbmRlcmFibGU6IElSZW5kZXJhYmxlLFxuICAgIF9sYXllckluZGV4OiBJbmRleCxcbiAgICBfbWlwTGV2ZWw6IEluZGV4XG4gICkge1xuICAgIHJldHVybjtcbiAgfVxuXG4gIC8qKlxuICAgKiBhdHRhY2ggdGhlIENvbG9yQnVmZmVyIHRvIHRoZSBGcmFtZUJ1ZmZlck9iamVjdFxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgYSBGcmFtZWJ1ZmZlclxuICAgKiBAcGFyYW0gYXR0YWNobWVudEluZGV4IGEgYXR0YWNobWVudCBpbmRleFxuICAgKiBAcGFyYW0gZmFjZUluZGV4IGEgZmFjZSBpbmRleFxuICAgKiBAcGFyYW0gbWlwTGV2ZWwgYSBtaXAgbGV2ZWxcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgYSBDb2xvckJ1ZmZlclxuICAgKi9cbiAgYXR0YWNoQ29sb3JCdWZmZXJDdWJlVG9GcmFtZUJ1ZmZlck9iamVjdChcbiAgICBfZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLFxuICAgIF9hdHRhY2htZW50SW5kZXg6IEluZGV4LFxuICAgIF9mYWNlSW5kZXg6IEluZGV4LFxuICAgIF9taXBMZXZlbDogSW5kZXgsXG4gICAgX3JlbmRlcmFibGU6IElSZW5kZXJhYmxlXG4gICkge31cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIDJEIHRleHR1cmUgdmlldyBmcm9tIGEgdGV4dHVyZSByZXNvdXJjZS5cbiAgICogVGhpcyB2aWV3IGNhbiBiZSB1c2VkIGZvciBzYW1wbGluZyB0aGUgdGV4dHVyZSBpbiBzaGFkZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgc291cmNlIHRleHR1cmVcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIHRleHR1cmUgdmlld1xuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZCh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVWaWV3MmQodGV4dHVyZUhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHRleHR1cmUgdmlldyBzdWl0YWJsZSBmb3IgdXNlIGFzIGEgcmVuZGVyIHRhcmdldC5cbiAgICogVGhpcyB2aWV3IHRhcmdldHMgb25seSB0aGUgYmFzZSBtaXAgbGV2ZWwgYW5kIGZpcnN0IGFycmF5IGxheWVyLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgc291cmNlIHRleHR1cmVcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIHJlbmRlciB0YXJnZXQgdGV4dHVyZSB2aWV3XG4gICAqL1xuICBjcmVhdGVUZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0KHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldCh0ZXh0dXJlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgY3ViZSB0ZXh0dXJlIHZpZXcgZnJvbSBhIGN1YmUgdGV4dHVyZSByZXNvdXJjZS5cbiAgICogVGhpcyB2aWV3IGV4cG9zZXMgYWxsIDYgZmFjZXMgb2YgdGhlIGN1YmUgdGV4dHVyZSBmb3Igc2FtcGxpbmcuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBzb3VyY2UgY3ViZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCBjdWJlIHRleHR1cmUgdmlld1xuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXdDdWJlKHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVZpZXdDdWJlKHRleHR1cmVIYW5kbGUpO1xuICB9XG5cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5KHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLCBhcnJheUxheWVyQ291bnQ6IENvdW50KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5KHRleHR1cmVIYW5kbGUsIGFycmF5TGF5ZXJDb3VudCk7XG4gIH1cblxuICBjcmVhdGVUZXh0dXJlVmlldzJkQXJyYXlBc1JlbmRlclRhcmdldChcbiAgICB0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICBhcnJheUlkeDogSW5kZXgsXG4gICAgbWlwTGV2ZWw6IEluZGV4XG4gICk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVWaWV3MmRBcnJheUFzUmVuZGVyVGFyZ2V0KHRleHR1cmVIYW5kbGUsIGFycmF5SWR4LCBtaXBMZXZlbCk7XG4gIH1cblxuICBjcmVhdGVDdWJlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldChcbiAgICB0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICBmYWNlSWR4OiBJbmRleCxcbiAgICBtaXBMZXZlbDogSW5kZXhcbiAgKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlQ3ViZVRleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXQodGV4dHVyZUhhbmRsZSwgZmFjZUlkeCwgbWlwTGV2ZWwpO1xuICB9XG5cbiAgZGVsZXRlVGV4dHVyZSh0ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5mbHVzaCgpO1xuICAgIHRoaXMuY2xlYXJDYWNoZSgpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KHRleHR1cmVIYW5kbGUpIGFzIEdQVVRleHR1cmU7XG4gICAgaWYgKHRleHR1cmUgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICAvLyBkZWxldGUgdGhlIHRleHR1cmUgdmlld3MgYW5kIGJpbmQgZ3JvdXBzIGNhY2hlZCBmb3IgZ2VuZXJhdGluZyBtaXBtYXBzXG4gICAgdGhpcy5fX21pcG1hcEdlbmVyYXRvci5mb3JnZXRUZXh0dXJlKHRleHR1cmUpO1xuXG4gICAgdGV4dHVyZS5kZXN0cm95KCk7XG4gICAgdGhpcy5fX3dlYkdwdVJlc291cmNlcy5kZWxldGUodGV4dHVyZUhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogUmVjcmVhdGVzIHRoZSBzeXN0ZW0gZGVwdGggdGV4dHVyZSB3aXRoIHRoZSBjdXJyZW50IGNhbnZhcyBkaW1lbnNpb25zLlxuICAgKiBUaGlzIGlzIGNhbGxlZCB3aGVuIHRoZSBjYW52YXMgaXMgcmVzaXplZCBvciBpbml0aWFsaXplZC5cbiAgICovXG4gIHJlY3JlYXRlU3lzdGVtRGVwdGhUZXh0dXJlKCkge1xuICAgIHRoaXMuX19mcmFtZS5yZWNyZWF0ZVN5c3RlbURlcHRoVGV4dHVyZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlc2l6ZXMgdGhlIGNhbnZhcyBhbmQgcmVjcmVhdGVzIHRoZSBzeXN0ZW0gZGVwdGggdGV4dHVyZS5cbiAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIGNhbGxlZCB3aGVuIHRoZSB3aW5kb3cgb3Igdmlld3BvcnQgc2l6ZSBjaGFuZ2VzLlxuICAgKlxuICAgKiBAcGFyYW0gd2lkdGggLSBOZXcgY2FudmFzIHdpZHRoIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gaGVpZ2h0IC0gTmV3IGNhbnZhcyBoZWlnaHQgaW4gcGl4ZWxzXG4gICAqL1xuICByZXNpemVDYW52YXMod2lkdGg6IFNpemUsIGhlaWdodDogU2l6ZSkge1xuICAgIGlmICh3aWR0aCA8PSAwIHx8IGhlaWdodCA8PSAwKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKCdTa2lwIHJlc2l6aW5nIFdlYkdQVSBjYW52YXMgYmVjYXVzZSB3aWR0aCBvciBoZWlnaHQgaXMgemVyby4nKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgY2FudmFzID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmNhbnZhcztcbiAgICBjYW52YXMud2lkdGggPSB3aWR0aDtcbiAgICBjYW52YXMuaGVpZ2h0ID0gaGVpZ2h0O1xuICAgIHRoaXMucmVjcmVhdGVTeXN0ZW1EZXB0aFRleHR1cmUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2aWV3cG9ydCBmb3IgcmVuZGVyaW5nIChjdXJyZW50bHkgbm90IGltcGxlbWVudGVkIGluIFdlYkdQVSB2ZXJzaW9uKS5cbiAgICpcbiAgICogQHBhcmFtIHZpZXdwb3J0IC0gT3B0aW9uYWwgdmlld3BvcnQgcmVjdGFuZ2xlICh4LCB5LCB3aWR0aCwgaGVpZ2h0KVxuICAgKi9cbiAgc2V0Vmlld3BvcnQoX2VuZ2luZTogRW5naW5lLCBfdmlld3BvcnQ/OiBWZWN0b3I0KSB7fVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIGltcGxlbWVudGF0aW9uIHN1cHBvcnRzIG11bHRpLXZpZXcgVlIgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAcmV0dXJucyBBbHdheXMgZmFsc2UgZm9yIFdlYkdQVSBpbXBsZW1lbnRhdGlvbiAobm90IHlldCBzdXBwb3J0ZWQpXG4gICAqL1xuICBpc1N1cHBvcnRNdWx0aVZpZXdWUlJlbmRlcmluZygpOiBib29sZWFuIHtcbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLDZCQUE2QjtBQUV0QyxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLHFCQUE2QztBQU10RCxTQUFTLGlCQUFpQjtBQUUxQixTQUFTLGdCQUFnQjtBQUl6QixTQUFTLGNBQWM7QUFFdkI7QUFBQSxFQUNFO0FBQUEsT0FJSztBQWdCUCxTQUFTLDRCQUE0QjtBQUNyQyxTQUFTLDJCQUEyQjtBQUVwQyxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLGtCQUFrQjtBQUMzQixTQUFTLDRCQUE0QjtBQUNyQyxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLG1CQUFtQjtBQUU1QixTQUFTLGdDQUFnQztBQUN6QyxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLGdDQUFnQztBQUN6QyxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLHNCQUFzQjtBQW1DeEIsSUFBTSw0QkFBTixNQUFNLGtDQUFpQyx3QkFBNEQ7QUFBQSxFQTBIaEcsY0FBYztBQUNwQixVQUFNO0FBMUhSLFNBQVFBLEtBQThELG9CQUFJLElBQUk7QUFDOUUsU0FBUUMsS0FBNEIsd0JBQXdCO0FBSTVELFNBQVFDLEtBQWlCLElBQUksbUJBQW1CO0FBQUEsTUFDOUMsa0JBQWtCLE1BQU0sS0FBS0M7QUFBQSxNQUM3QixrQkFBa0IsU0FBTyxLQUFLQyxHQUFtQixHQUFHO0FBQUEsTUFDcEQsYUFBYSxZQUFVLEtBQUtKLEdBQWtCLElBQUksTUFBTTtBQUFBLElBQzFELENBQUM7QUFDRCxTQUFRSyxLQUF1QixJQUFJLHlCQUF5QjtBQUFBLE1BQzFELGtCQUFrQixNQUFNLEtBQUtGO0FBQUEsTUFDN0Isa0JBQWtCLFNBQU8sS0FBS0MsR0FBbUIsR0FBRztBQUFBLElBQ3RELENBQUM7QUFDRCxTQUFRRSxLQUFhLElBQUksZUFBZTtBQUFBLE1BQ3RDLGtCQUFrQixNQUFNLEtBQUtIO0FBQUEsTUFDN0Isa0JBQWtCLFNBQU8sS0FBS0MsR0FBbUIsR0FBRztBQUFBLE1BQ3BELGFBQWEsWUFBVSxLQUFLSixHQUFrQixJQUFJLE1BQU07QUFBQSxNQUN4RCxvQkFBb0IsTUFBTSxLQUFLTztBQUFBLElBQ2pDLENBQUM7QUFDRCxTQUFRQyxLQUF1QixJQUFJLFlBQVk7QUFBQSxNQUM3Qyx1QkFBdUIsTUFBTSxLQUFLQztBQUFBLE1BQ2xDLGVBQWUsTUFBTSxLQUFLQztBQUFBLE1BQzFCLG1CQUFtQixNQUFNLEtBQUtDO0FBQUEsTUFDOUIsNEJBQTRCLE1BQU07QUFDaEMsYUFBS0MsS0FBNkI7QUFBQSxNQUNwQztBQUFBLE1BQ0Esd0JBQXdCLE1BQU0sS0FBS0MsR0FBeUI7QUFBQSxJQUM5RCxDQUFDO0FBQ0QsU0FBUUMsS0FBcUIsSUFBSSxXQUFXO0FBQUEsTUFDMUMsZUFBZSxNQUFNLEtBQUtDO0FBQUEsTUFDMUIsb0JBQW9CLE1BQU0sS0FBS0M7QUFBQSxNQUMvQixrQkFBa0IsTUFBTSxLQUFLQztBQUFBLE1BQzdCLG1CQUFtQixNQUFNLEtBQUtDO0FBQUEsTUFDOUIsa0JBQWtCLE1BQU0sS0FBS0M7QUFBQSxNQUM3QixlQUFlLE1BQU0sS0FBS1Q7QUFBQSxJQUM1QixDQUFDO0FBQ0QsU0FBUUQsS0FBaUQsSUFBSSx5QkFBeUI7QUFBQSxNQUNwRixrQkFBa0IsTUFBTSxLQUFLTjtBQUFBLE1BQzdCLG1CQUFtQixNQUFNLEtBQUtLLEdBQVEsa0JBQWtCO0FBQUEsTUFDeEQsYUFBYSxZQUFVLEtBQUtSLEdBQWtCLElBQUksTUFBTTtBQUFBLE1BQ3hELDJCQUEyQixNQUFNLEtBQUtRLEdBQVEsMEJBQTBCO0FBQUEsTUFDeEUsYUFBYSxNQUFNLEtBQUtBLEdBQVEsWUFBWTtBQUFBLE1BQzVDLGtCQUFrQixNQUFNLEtBQUtTO0FBQUEsSUFDL0IsQ0FBQztBQUNELFNBQVFBLEtBQXVDLElBQUksb0JBQW9CO0FBQUEsTUFDckUsa0JBQWtCLE1BQU0sS0FBS2Q7QUFBQSxNQUM3QixhQUFhLFlBQVUsS0FBS0gsR0FBa0IsSUFBSSxNQUFNO0FBQUEsTUFDeEQsdUJBQXVCLE1BQU0sS0FBS1EsR0FBUSxzQkFBc0I7QUFBQSxNQUNoRSxlQUFlLE1BQU0sS0FBS0U7QUFBQSxNQUMxQixrQkFBa0IsTUFBRztBQTdJekI7QUE2STZCLCtCQUFLQSxVQUFMLHVCQUFzQixJQUFJLGlCQUFpQixLQUFLUCxHQUF1QixTQUFTO0FBQUE7QUFBQSxNQUN6RyxzQkFBc0IsTUFBTSxLQUFLTSxHQUFxQixxQkFBcUI7QUFBQSxNQUMzRSx5QkFBeUIsQ0FBQyxRQUFRLFlBQVksZUFDNUMsS0FBS0EsR0FBcUIsd0JBQXdCLFFBQVEsWUFBWSxVQUFVO0FBQUEsTUFDbEYsc0JBQXNCLFlBQVUsS0FBS1csR0FBdUIsTUFBTTtBQUFBLE1BQ2xFLHdCQUF3QixNQUFNLEtBQUtQLEdBQXlCO0FBQUEsSUFDOUQsQ0FBQztBQUNELFNBQVFHLEtBQW9CLElBQUksc0JBQXNCO0FBQUEsTUFDcEQsa0JBQWtCLE1BQU0sS0FBS2I7QUFBQSxNQUM3QixrQkFBa0IsU0FBTyxLQUFLQyxHQUFtQixHQUFHO0FBQUEsTUFDcEQsYUFBYSxZQUFVLEtBQUtKLEdBQWtCLElBQUksTUFBTTtBQUFBLElBQzFELENBQUM7QUFDRCxTQUFRZSxLQUFlLElBQUksaUJBQWlCO0FBQUEsTUFDMUMsa0JBQWtCLE1BQU0sS0FBS1o7QUFBQSxNQUM3QixhQUFhLFlBQVUsS0FBS0gsR0FBa0IsSUFBSSxNQUFNO0FBQUEsTUFDeEQsZUFBZSxNQUFNLEtBQUtVO0FBQUEsTUFDMUIsbUJBQW1CLE1BQU0sS0FBS0M7QUFBQSxNQUM5QixtQkFBbUIsTUFBTSxLQUFLTztBQUFBLE1BQzlCLHdCQUF3QixNQUFNLEtBQUtMLEdBQXlCO0FBQUEsSUFDOUQsQ0FBQztBQUNELFNBQVFLLEtBQW1CLElBQUkscUJBQXFCO0FBQUEsTUFDbEQsa0JBQWtCLE1BQU0sS0FBS2Y7QUFBQSxJQUMvQixDQUFDO0FBQ0QsU0FBUVEsS0FBbUIsSUFBSSxxQkFBcUI7QUFBQSxNQUNsRCxrQkFBa0IsTUFBTSxLQUFLUjtBQUFBLE1BQzdCLGtCQUFrQixTQUFPLEtBQUtDLEdBQW1CLEdBQUc7QUFBQSxNQUNwRCxhQUFhLFlBQVUsS0FBS0osR0FBa0IsSUFBSSxNQUFNO0FBQUEsTUFDeEQsZ0JBQWdCLFlBQVUsS0FBS0EsR0FBa0IsT0FBTyxNQUFNO0FBQUEsSUFDaEUsQ0FBQztBQUNELFNBQVFtQixLQUFrQixJQUFJLG9CQUFvQjtBQUFBLE1BQ2hELGtCQUFrQixNQUFNLEtBQUtoQjtBQUFBLE1BQzdCLG1CQUFtQixNQUFNLEtBQUssa0JBQWtCO0FBQUEsTUFDaEQsd0JBQXdCLE1BQU0sS0FBS1UsR0FBeUI7QUFBQSxJQUM5RCxDQUFDO0FBQ0QsU0FBUVEsS0FBb0IsSUFBSSxzQkFBc0I7QUFBQSxNQUNwRCxrQkFBa0IsTUFBTSxLQUFLbEI7QUFBQSxNQUM3QixhQUFhLFlBQVUsS0FBS0gsR0FBa0IsSUFBSSxNQUFNO0FBQUEsTUFDeEQsZ0JBQWdCLGFBQVcsS0FBS00sR0FBVyxlQUFlLE9BQU87QUFBQSxJQUNuRSxDQUFDO0FBQ0QsU0FBUUMsS0FBb0IsSUFBSSxzQkFBc0I7QUFBQSxNQUNwRCxrQkFBa0IsTUFBTSxLQUFLSjtBQUFBLE1BQzdCLHFCQUFxQixNQUFNLEtBQUttQixHQUFzQjtBQUFBLE1BQ3RELG1CQUFtQixNQUFNLEtBQUtkLEdBQVEsa0JBQWtCO0FBQUEsSUFDMUQsQ0FBQztBQWNEO0FBQUEsU0FBUUksS0FBNkI7QUFNckM7QUFBQSxTQUFRVyxLQUE0QjtBQUNwQyxTQUFRQyxLQUFrQztBQUMxQyxTQUFRQyxLQUFvQztBQUM1QyxTQUFRQyxLQUE2QztBQUNyRCxTQUFRQyxLQUEwQztBQUVsRDtBQUFBLFNBQVFDLEtBQWtDO0FBQUEsRUFJMUM7QUFBQSxFQXpIQSxJQUFZekIsS0FBeUQ7QUFDbkUsV0FBTyxLQUFLSyxHQUFRLGlCQUFpQjtBQUFBLEVBQ3ZDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQTZIQSxhQUFhO0FBQ1gsU0FBS1EsR0FBa0IsV0FBVztBQUVsQyxTQUFLRCxHQUFhLFdBQVc7QUFDN0IsU0FBS0YsR0FBeUI7QUFBQSxFQUNoQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsdUJBQXVCLHFCQUEwQztBQUMvRCxTQUFLTCxHQUFRLGlCQUFpQixtQkFBbUI7QUFBQSxFQUNuRDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEseUJBQThDO0FBQzVDLFdBQU8sS0FBS0EsR0FBUSxpQkFBaUI7QUFBQSxFQUN2QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsT0FBTyxPQUFpQztBQUN0QyxXQUFPLElBQUksMEJBQXlCO0FBQUEsRUFDdEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPUSxvQkFBMEM7QUFDaEQsV0FBTyxFQUFFLEtBQUtQO0FBQUEsRUFDaEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFRRyxHQUFtQixLQUFxQjtBQUM5QyxVQUFNLFNBQVMsS0FBSyxrQkFBa0I7QUFDdEMsSUFBQyxJQUFZLGVBQWU7QUFDNUIsU0FBS0osR0FBa0IsSUFBSSxRQUFRLEdBQUc7QUFDdEMsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxnQkFBOEI7QUFDNUIsVUFBTSxTQUFTLEtBQUtHLEdBQXVCO0FBQzNDLFdBQU8sQ0FBQyxPQUFPLE9BQU8sT0FBTyxNQUFNO0FBQUEsRUFDckM7QUFBQSxFQUVBLHVDQUF3RztBQUd0RyxVQUFNLE1BQU0sS0FBS0EsR0FBdUIsVUFBVSxPQUFPO0FBQ3pELFdBQU8sRUFBRSxRQUFRLEtBQUssT0FBTyxJQUFJO0FBQUEsRUFDbkM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsK0JBQXVDO0FBQ3JDLFdBQU8sS0FBS0EsR0FBdUIsVUFBVSxPQUFPO0FBQUEsRUFDdEQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBa0JBLE1BQWEsaUNBQ1gsV0FDQTtBQUFBLElBQ0U7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxFQUNGLEdBTStCO0FBQy9CLFdBQU8sS0FBS0csR0FBVyxpQ0FBaUMsV0FBVztBQUFBLE1BQ2pFO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsSUFDRixDQUFDO0FBQUEsRUFDSDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFZQSxNQUFNLHlCQUNKLFNBQ0E7QUFBQSxJQUNFO0FBQUEsSUFDQTtBQUFBLEVBQ0YsR0FJK0I7QUFDL0IsV0FBTyxLQUFLQSxHQUFXLHlCQUF5QixTQUFTLEVBQUUsZ0JBQWdCLGVBQWUsQ0FBQztBQUFBLEVBQzdGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVUEsa0JBQWtCLGVBQXFDLFFBQWdCLFNBQXVCO0FBQzVGLFNBQUtBLEdBQVcsa0JBQWtCLGVBQWUsUUFBUSxPQUFPO0FBQUEsRUFDbEU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVQSxvQkFBb0IsZUFBcUMsUUFBZ0IsU0FBdUI7QUFDOUYsU0FBS0EsR0FBVyxvQkFBb0IsZUFBZSxRQUFRLE9BQU87QUFBQSxFQUNwRTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWFBLG9CQUNFLGVBQ0EsT0FDQSxRQUNBLGdCQUNBLHNCQUNxQjtBQUNyQixXQUFPLEtBQUtlLEdBQWtCO0FBQUEsTUFDNUI7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSx3QkFDRSxnQkFDQSxJQUNBLElBQ0EsUUFDQSxTQUNZO0FBQ1osVUFBTSxJQUFJLE1BQU0saUdBQWlHO0FBQUEsRUFDbkg7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWNBLDZCQUNFLGVBQ0EsR0FDQSxHQUNBLE9BQ0EsUUFDcUI7QUFDckIsV0FBTyxLQUFLQSxHQUFrQiw2QkFBNkIsZUFBZSxHQUFHLEdBQUcsT0FBTyxNQUFNO0FBQUEsRUFDL0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSx3QkFDRSxlQUNBLE9BQ0EsUUFDQSxXQUNxQjtBQUNyQixXQUFPLEtBQUtuQixHQUFlLHdCQUF3QixlQUFlLE9BQU8sUUFBUSxTQUFTO0FBQUEsRUFDNUY7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBZUEsZ0JBQWdCLFNBQXFCLG9CQUEyQztBQUM5RSxTQUFLSSxHQUFXLGdCQUFnQixTQUFTLGtCQUFrQjtBQUFBLEVBQzdEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWVBLHFCQUFxQjtBQUFBLElBQ25CO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxFQUNGLEdBT3lCO0FBQ3ZCLFdBQU8sS0FBS0EsR0FBVyxxQkFBcUIsRUFBRSxXQUFXLFdBQVcsT0FBTyxPQUFPLE9BQU8sV0FBVyxDQUFDO0FBQUEsRUFDdkc7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU08sbUJBQW1CLFVBQTBDO0FBQ2xFLFdBQU8sS0FBS2EsR0FBZ0IsbUJBQW1CLFFBQVE7QUFBQSxFQUN6RDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTQSxpQ0FBaUMsWUFBOEM7QUFDN0UsV0FBTyxLQUFLQSxHQUFnQixpQ0FBaUMsVUFBVTtBQUFBLEVBQ3pFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBeUJBLE9BQWVVLEdBQWtCLFVBQXFDO0FBQ3BFLFVBQU0sZ0JBQWdCLFNBQVM7QUFDL0IsVUFBTSxrQkFBa0IsU0FBUztBQUNqQyxRQUFJLFNBQVMsWUFBWTtBQUN2QixVQUFJLFNBQVM7QUFDYixVQUFJLGtCQUFrQixjQUFjLGNBQWM7QUFDaEQsaUJBQVM7QUFBQSxNQUNYLFdBQVcsa0JBQWtCLGNBQWMsTUFBTTtBQUMvQyxpQkFBUztBQUFBLE1BQ1gsV0FBVyxrQkFBa0IsY0FBYyxlQUFlO0FBQ3hELGlCQUFTO0FBQUEsTUFDWCxXQUFXLGtCQUFrQixjQUFjLE9BQU87QUFDaEQsaUJBQVM7QUFBQSxNQUNYO0FBQ0EsWUFBTSxtQkFBbUIsU0FBUyxnQkFBZ0I7QUFDbEQsVUFBSSxXQUFXLE1BQU0sMEJBQXlCQyxHQUEwQixJQUFJLGdCQUFnQixHQUFHO0FBQzdGLGVBQU87QUFBQSxNQUNUO0FBQUEsSUFDRjtBQUNBLFdBQVEsY0FBYyxTQUFTLGdCQUFnQjtBQUFBLEVBQ2pEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVU8sa0JBQWtCLFVBQTBDO0FBQ2pFLFdBQU8sS0FBS1gsR0FBZ0Isa0JBQWtCLFFBQVE7QUFBQSxFQUN4RDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxzQkFBc0IsZ0JBQXFFO0FBQ3pGLFdBQU8sS0FBS0EsR0FBZ0Isc0JBQXNCLGNBQWM7QUFBQSxFQUNsRTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVVBLG1CQUFtQixVQUFvQixnQkFBc0M7QUFDM0UsU0FBS0EsR0FBZ0IsbUJBQW1CLFVBQVUsY0FBYztBQUFBLEVBQ2xFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVUEsa0JBQWtCLFVBQW9CLGdCQUFzQztBQUMxRSxTQUFLQSxHQUFnQixrQkFBa0IsVUFBVSxjQUFjO0FBQUEsRUFDakU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLG1CQUFtQixnQkFBc0M7QUFDdkQsU0FBS0EsR0FBZ0IsbUJBQW1CLGNBQWM7QUFBQSxFQUN4RDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVVBLGlDQUFpQyxXQUFxQztBQUNwRSxXQUFPLEtBQUtBLEdBQWdCLGlDQUFpQyxTQUFTO0FBQUEsRUFDeEU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsaUNBQWlDLFdBQXNCLGVBQThCO0FBQ25GLFNBQUtBLEdBQWdCLGlDQUFpQyxXQUFXLGFBQWE7QUFBQSxFQUNoRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsMEJBQTBCLGVBQThCO0FBQ3RELFNBQUtBLEdBQWdCLDBCQUEwQixhQUFhO0FBQUEsRUFDOUQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVQSx3QkFDRTtBQUFBLElBQ0U7QUFBQSxFQUNGLEdBR0EsV0FDQTtBQUNBLFNBQUtBLEdBQWdCLHdCQUF3QixFQUFFLFdBQVcsR0FBRyxTQUFTO0FBQUEsRUFDeEU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSxvQkFBb0I7QUFBQSxJQUNsQjtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxFQUNGLEdBTUc7QUFDRCxXQUFPLEtBQUtILEdBQWtCLG9CQUFvQixFQUFFLFFBQVEsUUFBUSxVQUFVLGlCQUFpQixrQkFBa0IsQ0FBQztBQUFBLEVBQ3BIO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLGlCQUFpQixRQUFnQixZQUF3QixZQUFvQjtBQUMzRSxTQUFLUCxHQUFxQixpQkFBaUIsUUFBUSxZQUFZLFVBQVU7QUFBQSxFQUMzRTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFlQSxLQUNFLFFBQ0EsV0FDQSxVQUNBLFlBQ0EsVUFDQSxRQUNBLGFBQ0EsVUFBOEQsQ0FBQyxHQUMvRDtBQUNBLFNBQUtLLEdBQU8sS0FBSyxRQUFRLFdBQVcsVUFBVSxZQUFZLFVBQVUsUUFBUSxhQUFhLE9BQU87QUFBQSxFQUNsRztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLDZCQUE2QjtBQTN2Qi9CO0FBNHZCSSxlQUFLSixPQUFMLG1CQUFtQjtBQUFBLEVBQ3JCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLGlCQUErQztBQUM3QyxXQUFPLEtBQUtBO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxxQkFBcUI7QUFDbkIsUUFBSSxLQUFLQSxNQUFnQixNQUFNO0FBQzdCO0FBQUEsSUFDRjtBQUNBLFNBQUtHLEdBQXlCO0FBQzlCLFNBQUtILEdBQWEsUUFBUTtBQUMxQixTQUFLQSxLQUFlO0FBQUEsRUFDdEI7QUFBQSxFQUVBLDhCQUNFLFFBQ0EsWUFDQSxhQUFhLEdBQ3VEO0FBQ3BFLFdBQU8sS0FBS0QsR0FBcUIsOEJBQThCLFFBQVEsWUFBWSxVQUFVO0FBQUEsRUFDL0Y7QUFBQSxFQUVBLDBEQUNFLFFBQ0EsWUFDQSxZQUNrQztBQUNsQyxXQUFPLEtBQUtBLEdBQXFCO0FBQUEsTUFDL0I7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLGVBQStCO0FBQzdCLFdBQU8sS0FBS0QsR0FBUSxvQkFBb0I7QUFBQSxFQUMxQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNUWMsS0FBd0I7QUFDOUIsU0FBS2IsR0FBcUIsb0JBQW9CO0FBQUEsRUFDaEQ7QUFBQSxFQUVRSSxLQUEyQjtBQXh6QnJDO0FBeXpCSSxTQUFLSSxHQUFnQixXQUFXO0FBQ2hDLGVBQUtQLE9BQUwsbUJBQW1CO0FBQUEsRUFDckI7QUFBQSxFQUVRVSxHQUF1QixRQUFnQjtBQUc3QyxRQUNFLEtBQUtSLE1BQ0wsT0FBTyxPQUFPLHdCQUF3QixLQUFLbUIsTUFDM0MsT0FBTyxPQUFPLDZCQUE2QixLQUFLQyxNQUNoRCxzQkFBc0IsNkJBQTZCLEtBQUtDLElBQ3hEO0FBQ0EsV0FBS3BCLEdBQXlCO0FBQzlCLGFBQU8sWUFBWSx5QkFBeUI7QUFDNUMsV0FBS0QsS0FBNkI7QUFDbEMsV0FBS21CLEtBQTRCLE9BQU8sT0FBTztBQUMvQyxXQUFLQyxLQUFpQyxPQUFPLE9BQU87QUFDcEQsV0FBS0MsS0FBZ0Msc0JBQXNCO0FBQUEsSUFDN0Q7QUFFQSxRQUFJLEtBQUtsQixHQUFhLHdCQUF3QixHQUFHO0FBQy9DLFdBQUtGLEdBQXlCO0FBQzlCLGFBQU8sWUFBWSx5QkFBeUI7QUFBQSxJQUM5QztBQUNBLFFBQ0UsT0FBTyxtQkFBbUIsd0JBQXdCLEtBQUtVLE1BQ3ZELGdCQUFnQixXQUFXLE1BQU0sTUFBTSxLQUFLQyxNQUM1QyxpQkFBaUIsZ0JBQWdCLEtBQUtDLE1BQ3RDLFVBQVUsdUJBQXVCLEtBQUtDLE1BQ3RDLHNCQUFzQixnQkFBZ0IsS0FBS0MsTUFDM0MsT0FBTyxzQkFBc0IsbUJBQW1CLEtBQUtDLElBQ3JEO0FBQ0EsV0FBS2YsR0FBeUI7QUFDOUIsYUFBTyxZQUFZLHlCQUF5QjtBQUM1QyxXQUFLVyxLQUFrQyxnQkFBZ0IsV0FBVyxNQUFNO0FBQ3hFLFdBQUtELEtBQTRCLE9BQU8sbUJBQW1CO0FBQzNELFdBQUtFLEtBQW9DLGlCQUFpQjtBQUMxRCxXQUFLQyxLQUE2QyxVQUFVO0FBQzVELFdBQUtDLEtBQTBDLHNCQUFzQjtBQUNyRSxXQUFLQyxLQUFrQyxPQUFPLHNCQUFzQjtBQUFBLElBQ3RFO0FBQUEsRUFDRjtBQUFBO0FBQUEsRUFHQSx5QkFBeUI7QUFDdkIsU0FBS1gsR0FBZ0IsV0FBVztBQUFBLEVBQ2xDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLHdCQUNFLFFBQ0EsWUFDQSxZQUNBLFlBQ0EscUJBQ0E7QUFDQSxXQUFPLEtBQUtBLEdBQWdCO0FBQUEsTUFDMUI7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQSxFQUVBLDJDQUEyQztBQUN6QyxTQUFLUixHQUFxQix5Q0FBeUM7QUFBQSxFQUNyRTtBQUFBLEVBRUEsMEJBQ0Usa0JBQ0EsbUJBQ0EsZ0JBQ0EsV0FDQSxVQUNBLFlBQ0EsUUFDQSxVQUE4RCxDQUFDLEdBQ2pDO0FBQzlCLFdBQU8sS0FBS08sR0FBa0I7QUFBQSxNQUM1QjtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxRQUFRO0FBQ04sU0FBS1IsR0FBUSxNQUFNO0FBQUEsRUFDckI7QUFBQSxFQUVBLGtCQUFrQixVQUF3QztBQUN4RCxXQUFPLEtBQUtRLEdBQWtCLGtCQUFrQixRQUFRO0FBQUEsRUFDMUQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLDJCQUNFLFFBQ0EsU0FDQSxlQUNBLGNBQ0EsWUFDQTtBQUNBLFdBQU8sS0FBS2QsR0FBZSwyQkFBMkIsUUFBUSxTQUFTLGVBQWUsY0FBYyxVQUFVO0FBQUEsRUFDaEg7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVdBLGtCQUNFLFFBQ0EsZUFDQSxRQVFBLE9BQ0EsUUFDbUI7QUFDbkIsV0FBTyxLQUFLQSxHQUFlLGtCQUFrQixRQUFRLGVBQWUsUUFBUSxPQUFPLE1BQU07QUFBQSxFQUMzRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWFBLG1CQUNFLE9BQ0EsUUFDQSxhQUNBLGVBQ0EsZ0JBQ0EsU0FDQSxPQUNBLFdBQ3NCO0FBQ3RCLFdBQU8sS0FBS0ksR0FBVztBQUFBLE1BQ3JCO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLG9CQUFvQix3QkFBa0M7QUFDcEQsV0FBTyxLQUFLSyxHQUFpQixvQkFBb0Isc0JBQXNCO0FBQUEsRUFDekU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0Esb0JBQ0UscUJBQ0Esd0JBQ0EscUJBQWtELENBQUMsR0FDbkQ7QUFDQSxTQUFLQSxHQUFpQixvQkFBb0IscUJBQXFCLHdCQUF3QixrQkFBa0I7QUFBQSxFQUMzRztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTQSwwQkFDRSxxQkFDQSx3QkFDQSxZQUNBO0FBQ0EsU0FBS0EsR0FBaUIsMEJBQTBCLHFCQUFxQix3QkFBd0IsVUFBVTtBQUFBLEVBQ3pHO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0Esb0JBQTJDO0FBQ3pDLFdBQU8sS0FBS0EsR0FBaUIsaUJBQWlCO0FBQUEsRUFDaEQ7QUFBQSxFQUVBLHFCQUFxQixxQkFBMkM7QUFDOUQsU0FBS0EsR0FBaUIscUJBQXFCLG1CQUFtQjtBQUFBLEVBQ2hFO0FBQUEsRUFFQSw4QkFBOEIsWUFBMEI7QUFDdEQsV0FBTyxLQUFLQSxHQUFpQiw4QkFBOEIsVUFBVTtBQUFBLEVBQ3ZFO0FBQUEsRUFFQSw4QkFBOEIscUJBQTJDO0FBQ3ZFLFNBQUtBLEdBQWlCLDhCQUE4QixtQkFBbUI7QUFBQSxFQUN6RTtBQUFBLEVBRUEsOEJBQ0UscUJBQ0EsWUFDQSxxQkFDQTtBQUNBLFNBQUtBLEdBQWlCLDhCQUE4QixxQkFBcUIsWUFBWSxtQkFBbUI7QUFBQSxFQUMxRztBQUFBLEVBRUEseUNBQXlDO0FBQ3ZDLFNBQUtPLEdBQWlCLHVDQUF1QztBQUFBLEVBQy9EO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBZ0JBLGtCQUNFLGFBQ0EsV0FDQSxnQkFDQSxxQkFDQSxtQkFDQSx1QkFBOEIsR0FDOUI7QUFDQSxTQUFLQSxHQUFpQjtBQUFBLE1BQ3BCO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBLEVBRUEsZ0NBQWdDLFlBQW1CO0FBQ2pELFdBQU8sS0FBS1AsR0FBaUIsZ0NBQWdDLFVBQVU7QUFBQSxFQUN6RTtBQUFBLEVBRUEsZ0NBQWdDLFlBQXlCLFlBQW1CO0FBQzFFLFNBQUtBLEdBQWlCLGdDQUFnQyxZQUFZLFVBQVU7QUFBQSxFQUM5RTtBQUFBLEVBRUEsZ0NBQWdDLFlBQW1CO0FBQ2pELFdBQU8sS0FBS0EsR0FBaUIsZ0NBQWdDLFVBQVU7QUFBQSxFQUN6RTtBQUFBLEVBRUEsZ0NBQWdDLFlBQTBCLFlBQW1CO0FBQzNFLFNBQUtBLEdBQWlCLGdDQUFnQyxZQUFZLFVBQVU7QUFBQSxFQUM5RTtBQUFBLEVBRUEsb0JBQW9CLHFCQUEyQztBQUM3RCxTQUFLQSxHQUFpQixvQkFBb0IsbUJBQW1CO0FBQUEsRUFDL0Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLE1BQU0sa0NBQ0osV0FDQTtBQUFBLElBQ0U7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxFQUNGLEdBTStCO0FBQy9CLFdBQU8sS0FBS0wsR0FBVyxrQ0FBa0MsV0FBVztBQUFBLE1BQ2xFO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsSUFDRixDQUFDO0FBQUEsRUFDSDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLGlDQUFpQyxXQUE0QztBQUMzRSxXQUFPLEtBQUtELEdBQXFCLGlDQUFpQyxTQUFTO0FBQUEsRUFDN0U7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSx3QkFDRSxrQkFDQSx3QkFDK0I7QUFDL0IsV0FBTyxLQUFLQSxHQUFxQix3QkFBd0Isa0JBQWtCLHNCQUFzQjtBQUFBLEVBQ25HO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVUEsZ0JBQWdCO0FBQUEsSUFDZDtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLEVBQ0YsR0FLeUI7QUFDdkIsV0FBTyxLQUFLQyxHQUFXLGdCQUFnQixFQUFFLFFBQVEsT0FBTyxRQUFRLGNBQWMsQ0FBQztBQUFBLEVBQ2pGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFjQSxNQUFNLCtCQUErQjtBQUFBLElBQ25DO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsRUFDRixHQVdHO0FBQ0QsV0FBTyxLQUFLQSxHQUFXLCtCQUErQjtBQUFBLE1BQ3BEO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsSUFDRixDQUFDO0FBQUEsRUFDSDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWFBLDBCQUEwQjtBQUFBLElBQ3hCO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsRUFDRixHQUt5QjtBQUN2QixXQUFPLEtBQUtBLEdBQVcsMEJBQTBCLEVBQUUsT0FBTyxRQUFRLGVBQWUsT0FBTyxDQUFDO0FBQUEsRUFDM0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSwrQkFBK0I7QUFBQSxJQUM3QjtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLEVBQ0YsR0FLeUI7QUFDdkIsV0FBTyxLQUFLQSxHQUFXLCtCQUErQixFQUFFLE9BQU8sUUFBUSxnQkFBZ0IsWUFBWSxDQUFDO0FBQUEsRUFDdEc7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSw4QkFBOEI7QUFBQSxJQUM1QjtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLEVBQ0YsR0FLeUI7QUFDdkIsV0FBTyxLQUFLQSxHQUFXLDhCQUE4QixFQUFFLE9BQU8sUUFBUSxlQUFlLE9BQU8sQ0FBQztBQUFBLEVBQy9GO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBYUEsbUJBQ0UsT0FDQSxRQUNBLGdCQUNBLFFBQ0EsaUJBQ3NCO0FBQ3RCLFVBQU0sWUFBWSxLQUFLSCxHQUF1QjtBQUM5QyxVQUFNLG9CQUEwQztBQUFBLE1BQzlDLE1BQU0sQ0FBQyxPQUFPLFFBQVEsQ0FBQztBQUFBLE1BQ3ZCLFFBQVEsZUFBZTtBQUFBLE1BQ3ZCLGFBQWEsU0FBUyxrQkFBa0I7QUFBQSxNQUN4QyxPQUFPLGdCQUFnQixXQUFXLGdCQUFnQjtBQUFBLElBQ3BEO0FBRUEsVUFBTSxhQUFhLFVBQVUsY0FBYyxpQkFBaUI7QUFFNUQsVUFBTSxnQkFBZ0IsS0FBS0MsR0FBbUIsVUFBVTtBQUV4RCxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxtQkFBbUIsaUJBQXVDO0FBQ3hELFNBQUssTUFBTTtBQUNYLFNBQUssV0FBVztBQUVoQixVQUFNLFVBQVUsS0FBS0osR0FBa0IsSUFBSSxlQUFlO0FBRTFELFFBQUksV0FBVyxNQUFNO0FBQ25CLGNBQVEsUUFBUTtBQUNoQixXQUFLQSxHQUFrQixPQUFPLGVBQWU7QUFBQSxJQUMvQztBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxnQkFBZ0IsYUFBbUMsV0FBaUM7QUFDbEYsVUFBTSxPQUFPLEtBQUtBLEdBQWtCLElBQUksV0FBVztBQUNuRCxVQUFNLEtBQUssS0FBS0EsR0FBa0IsSUFBSSxTQUFTO0FBQy9DLFNBQUtzQixHQUFzQjtBQUMzQixTQUFLZCxHQUFRLGtCQUFrQixFQUFHO0FBQUEsTUFDaEM7QUFBQSxRQUNFLFNBQVM7QUFBQSxNQUNYO0FBQUEsTUFDQTtBQUFBLFFBQ0UsU0FBUztBQUFBLE1BQ1g7QUFBQSxNQUNBLENBQUMsR0FBRyxPQUFPLEdBQUcsUUFBUSxDQUFDO0FBQUEsSUFDekI7QUFBQSxFQUNGO0FBQUEsRUFFQSxvQkFBb0IsZUFBOEM7QUFDaEUsVUFBTSxVQUFVLEtBQUtSLEdBQWtCLElBQUksYUFBYTtBQUN4RCxRQUFJLFFBQVEsZ0JBQWdCLEdBQUc7QUFDN0IsYUFBTztBQUFBLElBQ1Q7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBLEVBRUEsNEJBQTRCLGFBQWlGO0FBQzNHLFVBQU0sWUFBWSxLQUFLRyxHQUF1QjtBQUM5QyxVQUFNLFVBQVUsS0FBS0gsR0FBa0IsSUFBSSxXQUFXO0FBR3RELFVBQU0sb0JBQW9CO0FBQUEsTUFDeEIsTUFBTTtBQUFBLFFBQ0osT0FBTyxRQUFRO0FBQUEsUUFDZixRQUFRLFFBQVE7QUFBQSxRQUNoQixvQkFBb0IsUUFBUTtBQUFBLE1BQzlCO0FBQUEsTUFDQSxlQUFlLFNBQVMsaUJBQWlCLFFBQVEsT0FBTyxRQUFRLE1BQU07QUFBQSxNQUN0RSxRQUFRLFFBQVE7QUFBQSxNQUNoQixPQUFPLFFBQVE7QUFBQSxJQUNqQjtBQUNBLFVBQU0sYUFBYSxVQUFVLGNBQWMsaUJBQWlCO0FBRTVELFNBQUtzQixHQUFzQjtBQUczQixTQUFLZCxHQUNGLGtCQUFrQixFQUNsQjtBQUFBLE1BQ0MsRUFBRSxRQUFpQjtBQUFBLE1BQ25CLEVBQUUsU0FBUyxXQUFXO0FBQUEsTUFDdEIsRUFBRSxPQUFPLFFBQVEsT0FBTyxRQUFRLFFBQVEsUUFBUSxvQkFBb0IsRUFBRTtBQUFBLElBQ3hFO0FBRUYsVUFBTSxnQkFBZ0IsS0FBS0osR0FBbUIsVUFBVTtBQUN4RCxVQUFNLG9CQUFvQixLQUFLQSxHQUFtQixXQUFXLFdBQVcsQ0FBQztBQUV6RSxXQUFPLENBQUMsZUFBZSxpQkFBaUI7QUFBQSxFQUMxQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLHFDQUFxQyxjQUEyQixhQUFnQztBQUFBLEVBQUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPakcsdUNBQXVDLGNBQTJCLGFBQWdDO0FBQUEsRUFBQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9uRyw0Q0FBNEMsY0FBMkIsYUFBZ0M7QUFBQSxFQUFDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU14RywwQkFBMEI7QUFDeEIsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsd0JBQXdCLDBCQUFzRDtBQUFBLEVBQUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVEvRSxxQ0FBcUMsY0FBMkIsa0JBQXlCLGFBQTBCO0FBQ2pIO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVVBLDBDQUNFLGNBQ0Esa0JBQ0EsYUFDQSxhQUNBLFdBQ0E7QUFDQTtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVQSx5Q0FDRSxjQUNBLGtCQUNBLFlBQ0EsV0FDQSxhQUNBO0FBQUEsRUFBQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTSCxvQkFBb0IsZUFBMkQ7QUFDN0UsV0FBTyxLQUFLRSxHQUFXLG9CQUFvQixhQUFhO0FBQUEsRUFDMUQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsZ0NBQWdDLGVBQTJEO0FBQ3pGLFdBQU8sS0FBS0EsR0FBVyxnQ0FBZ0MsYUFBYTtBQUFBLEVBQ3RFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLHNCQUFzQixlQUEyRDtBQUMvRSxXQUFPLEtBQUtBLEdBQVcsc0JBQXNCLGFBQWE7QUFBQSxFQUM1RDtBQUFBLEVBRUEseUJBQXlCLGVBQXFDLGlCQUE4QztBQUMxRyxXQUFPLEtBQUtBLEdBQVcseUJBQXlCLGVBQWUsZUFBZTtBQUFBLEVBQ2hGO0FBQUEsRUFFQSx1Q0FDRSxlQUNBLFVBQ0EsVUFDc0I7QUFDdEIsV0FBTyxLQUFLQSxHQUFXLHVDQUF1QyxlQUFlLFVBQVUsUUFBUTtBQUFBLEVBQ2pHO0FBQUEsRUFFQSxvQ0FDRSxlQUNBLFNBQ0EsVUFDc0I7QUFDdEIsV0FBTyxLQUFLQSxHQUFXLG9DQUFvQyxlQUFlLFNBQVMsUUFBUTtBQUFBLEVBQzdGO0FBQUEsRUFFQSxjQUFjLGVBQW9DO0FBQ2hELFNBQUssTUFBTTtBQUNYLFNBQUssV0FBVztBQUVoQixVQUFNLFVBQVUsS0FBS04sR0FBa0IsSUFBSSxhQUFhO0FBQ3hELFFBQUksV0FBVyxNQUFNO0FBQ25CO0FBQUEsSUFDRjtBQUVBLFNBQUtPLEdBQWtCLGNBQWMsT0FBTztBQUU1QyxZQUFRLFFBQVE7QUFDaEIsU0FBS1AsR0FBa0IsT0FBTyxhQUFhO0FBQUEsRUFDN0M7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsNkJBQTZCO0FBQzNCLFNBQUtRLEdBQVEsMkJBQTJCO0FBQUEsRUFDMUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsYUFBYSxPQUFhLFFBQWM7QUFDdEMsUUFBSSxTQUFTLEtBQUssVUFBVSxHQUFHO0FBQzdCLGFBQU8sUUFBUSxLQUFLLDhEQUE4RDtBQUNsRjtBQUFBLElBQ0Y7QUFDQSxVQUFNLFNBQVMsS0FBS0wsR0FBdUI7QUFDM0MsV0FBTyxRQUFRO0FBQ2YsV0FBTyxTQUFTO0FBQ2hCLFNBQUssMkJBQTJCO0FBQUEsRUFDbEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxZQUFZLFNBQWlCLFdBQXFCO0FBQUEsRUFBQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9uRCxnQ0FBeUM7QUFDdkMsV0FBTztBQUFBLEVBQ1Q7QUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBamdEYSwwQkF5Y2EyQixLQUE0QixvQkFBSSxJQUFZO0FBQUEsRUFDbEU7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQ0YsQ0FBQztBQWxkSSxJQUFNLDJCQUFOOyIsCiAgIm5hbWVzIjogWyJfX3dlYkdwdVJlc291cmNlcyIsICJfX3Jlc291cmNlQ291bnRlciIsICJfX2N1YmVUZXh0dXJlcyIsICJfX3dlYkdwdURldmljZVdyYXBwZXIiLCAiX19yZWdpc3RlclJlc291cmNlIiwgIl9fY29tcHJlc3NlZFRleHR1cmVzIiwgIl9fdGV4dHVyZXMiLCAiX19taXBtYXBHZW5lcmF0b3IiLCAiX19mcmFtZSIsICJfX3JlbmRlclBhc3NFbmNvZGVycyIsICJfX2dwdUN1bGxpbmciLCAiX19zdG9yYWdlQnVmZmVycyIsICJfX2lzR3B1Q3VsbGluZ1Jlc2V0UGVuZGluZyIsICJfX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUiLCAiX19kcmF3IiwgIl9fYmluZEdyb3VwcyIsICJfX3JlbmRlclBpcGVsaW5lcyIsICJfX3JlbmRlckJ1bmRsZXMiLCAiX19kcmF3UGFyYW1ldGVycyIsICJfX3ZlcnRleEJ1ZmZlcnMiLCAiX190b0NsZWFyUmVuZGVyQnVuZGxlcyIsICJfX3RleHR1cmVSZWFkYmFjayIsICJfX2ZsdXNoUmVuZGVyUGFzc1dvcmsiLCAiX19sYXN0QmluZGluZ1N0YXRlVmVyc2lvbiIsICJfX2xhc3RDdXJyZW50Q2FtZXJhQ29tcG9uZW50U2lkIiwgIl9fbGFzdEVudGl0eVJlcG9zaXRvcnlVcGRhdGVDb3VudCIsICJfX2xhc3RQcmltaXRpdmVzTWF0ZXJpYWxWYXJpYW50VXBkYXRlQ291bnQiLCAiX19sYXN0TWVzaFJlbmRlcmVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdEVudmlyb25tZW50QmluZGluZ1ZlcnNpb24iLCAiX19nZXRWZXJ0ZXhGb3JtYXQiLCAiX19ub3JtYWxpemVkVmVydGV4Rm9ybWF0cyIsICJfX2xhc3RJc0dwdUN1bGxpbmdFbmFibGVkIiwgIl9fbGFzdElzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCIsICJfX2xhc3RJc0ZydXN0dW1DdWxsaW5nRW5hYmxlZCJdCn0K
