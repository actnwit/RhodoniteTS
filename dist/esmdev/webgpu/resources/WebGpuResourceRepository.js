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
    this.OK = /* @__PURE__ */ new Map();
    this.iF = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.gF = new WebGpuCubeTextures({
      getDeviceWrapper: () => this.QG,
      registerResource: (obj) => this._C(obj),
      getResource: (handle) => this.OK.get(handle)
    });
    this.KG = new WebGpuCompressedTextures({
      getDeviceWrapper: () => this.QG,
      registerResource: (obj) => this._C(obj)
    });
    this.YE = new WebGpuTextures({
      getDeviceWrapper: () => this.QG,
      registerResource: (obj) => this._C(obj),
      getResource: (handle) => this.OK.get(handle),
      getMipmapGenerator: () => this.VK
    });
    this.Fz = new WebGpuFrame({
      getRenderPassEncoders: () => this.QK,
      getGpuCulling: () => this.PK,
      getStorageBuffers: () => this.gH,
      markGpuCullingResetPending: () => {
        this.SK = true;
      },
      clearRenderBundleCache: () => this.bH()
    });
    this.dL = new WebGpuDraw({
      getBindGroups: () => this.TK,
      getRenderPipelines: () => this.RK,
      getRenderBundles: () => this.SH,
      getDrawParameters: () => this.AH,
      getVertexBuffers: () => this.ZE,
      getGpuCulling: () => this.PK
    });
    this.QK = new WebGpuRenderPassEncoders({
      getDeviceWrapper: () => this.QG,
      getCommandEncoder: () => this.Fz.getCommandEncoder(),
      getResource: (handle) => this.OK.get(handle),
      getSystemDepthTextureView: () => this.Fz.getSystemDepthTextureView(),
      getGpuTimer: () => this.Fz.getGpuTimer(),
      getRenderBundles: () => this.SH
    });
    this.SH = new WebGpuRenderBundles({
      getDeviceWrapper: () => this.QG,
      getResource: (handle) => this.OK.get(handle),
      getSystemDepthTexture: () => this.Fz.getSystemDepthTexture(),
      getGpuCulling: () => this.PK,
      ensureGpuCulling: () => {
        var _a, _b;
        return (_b = this[_a = "PK"]) != null ? _b : this[_a] = new WebGpuGpuCulling(this.QG.gpuDevice);
      },
      getRenderPassEncoder: () => this.QK.getRenderPassEncoder(),
      ensureRenderPassEncoder: (engine, renderPass, displayIdx) => this.QK.createRenderPassEncoder(engine, renderPass, displayIdx),
      prepareRenderBundles: (engine) => this.eL(engine),
      clearRenderBundleCache: () => this.bH()
    });
    this.RK = new WebGpuRenderPipelines({
      getDeviceWrapper: () => this.QG,
      registerResource: (obj) => this._C(obj),
      getResource: (handle) => this.OK.get(handle)
    });
    this.TK = new WebGpuBindGroups({
      getDeviceWrapper: () => this.QG,
      getResource: (handle) => this.OK.get(handle),
      getGpuCulling: () => this.PK,
      getStorageBuffers: () => this.gH,
      getDrawParameters: () => this.AH,
      clearRenderBundleCache: () => this.bH()
    });
    this.AH = new WebGpuDrawParameters({
      getDeviceWrapper: () => this.QG
    });
    this.gH = new WebGpuStorageBuffers({
      getDeviceWrapper: () => this.QG,
      registerResource: (obj) => this._C(obj),
      getResource: (handle) => this.OK.get(handle),
      deleteResource: (handle) => this.OK.delete(handle)
    });
    this.ZE = new WebGpuVertexBuffers({
      getDeviceWrapper: () => this.QG,
      getResourceNumber: () => this.getResourceNumber(),
      clearRenderBundleCache: () => this.bH()
    });
    this.WK = new WebGpuTextureReadback({
      getDeviceWrapper: () => this.QG,
      getResource: (handle) => this.OK.get(handle),
      isRenderTarget: (texture) => this.YE.isRenderTarget(texture)
    });
    this.VK = new WebGpuMipmapGenerator({
      getDeviceWrapper: () => this.QG,
      flushRenderPassWork: () => this.UK(),
      getCommandEncoder: () => this.Fz.getCommandEncoder()
    });
    /** Set when the GPU culling recreated its buffers: the render bundles binding them were dropped. */
    this.SK = false;
    /** Fragment module of the depth prepass pipelines (it writes nothing; the color targets use writeMask 0). */
    this._K = -1;
    this.$K = -1;
    this.aL = -1;
    this.bL = -1;
    this.cL = -1;
  }
  get QG() {
    return this.Fz.getDeviceWrapper();
  }
  /**
   * Clears all cached resources including render pipelines, bind groups, and render bundles.
   * This method should be called when resources need to be recreated or when the rendering context changes.
   */
  clearCache() {
    this.RK.clearCache();
    this.TK.clearCache();
    this.bH();
  }
  /**
   * Adds a WebGPU device wrapper to the repository and initializes the command encoder.
   * This must be called before using any WebGPU functionality.
   *
   * @param webGpuDeviceWrapper - The WebGPU device wrapper containing the device and context
   */
  addWebGpuDeviceWrapper(webGpuDeviceWrapper) {
    this.Fz.addDeviceWrapper(webGpuDeviceWrapper);
  }
  /**
   * Returns the WebGPU device wrapper instance.
   *
   * @returns The WebGPU device wrapper
   * @throws Error if the device wrapper has not been initialized
   */
  getWebGpuDeviceWrapper() {
    return this.Fz.getDeviceWrapper();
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
    return ++this.iF;
  }
  /**
   * Registers a WebGPU resource and assigns it a unique handle.
   *
   * @param obj - The WebGPU resource to register
   * @returns The unique handle for the registered resource
   */
  _C(obj) {
    const handle = this.getResourceNumber();
    obj._resourceUid = handle;
    this.OK.set(handle, obj);
    return handle;
  }
  /**
   * Gets the current canvas size as a tuple of width and height.
   *
   * @returns A tuple containing [width, height] of the canvas
   */
  getCanvasSize() {
    const canvas = this.QG.canvas;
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
    return this.YE.createTextureFromImageBitmapData(imageData, {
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
    return this.YE.createTextureFromDataUri(dataUri, { internalFormat, generateMipmap });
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
    this.YE.generateMipmaps2d(textureHandle, _width, _height);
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
    this.YE.generateMipmapsCube(textureHandle, _width, _height);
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
    return this.WK.getTexturePixelData(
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
    return this.WK.getPixelDataFromTextureAsync(textureHandle, x, y, width, height);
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
    return this.gF.getCubeTexturePixelData(textureHandle, width, height, faceIndex);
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
    this.YE.generateMipmaps(texture, _textureDescriptor);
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
    return this.YE.createTextureSampler({ magFilter, minFilter, wrapS, wrapT, wrapR, anisotropy });
  }
  /**
   * Creates a WebGPU vertex buffer from an accessor containing vertex data.
   * The buffer is created with the appropriate size and the data is uploaded immediately.
   *
   * @param accessor - Accessor containing the vertex data to upload
   * @returns Handle to the created vertex buffer
   */
  createVertexBuffer(accessor) {
    return this.ZE.createVertexBuffer(accessor);
  }
  /**
   * Creates a WebGPU vertex buffer from a typed array.
   * This is a more direct method when you have raw typed array data.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns Handle to the created vertex buffer resource
   */
  createVertexBufferFromTypedArray(typedArray) {
    return this.ZE.createVertexBufferFromTypedArray(typedArray);
  }
  /**
   * Returns the WebGPU vertex format for an attribute accessor.
   * An accessor with the normalized flag uses a unorm/snorm format so that the GPU converts
   * its integer data to the [0, 1] / [-1, 1] range before the vertex shader reads it.
   *
   * @param accessor - Accessor of the vertex attribute
   * @returns The vertex format to declare in the pipeline layout
   */
  static gL(accessor) {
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
      if (prefix !== "" && _WebGpuResourceRepository.fL.has(normalizedFormat)) {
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
    return this.ZE.createIndexBuffer(accessor);
  }
  /**
   * Returns the buffer range of a vertex or index buffer handle.
   * @internal
   */
  _getVertexBufferRange(resourceHandle) {
    return this.ZE._getVertexBufferRange(resourceHandle);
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
    this.ZE.updateVertexBuffer(accessor, resourceHandle);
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
    this.ZE.updateIndexBuffer(accessor, resourceHandle);
  }
  /**
   * Deletes a vertex buffer and releases its range of the vertex buffer arena.
   *
   * @param resourceHandle - Handle to the vertex buffer to delete
   * @throws Error if the vertex buffer is not found
   */
  deleteVertexBuffer(resourceHandle) {
    this.ZE.deleteVertexBuffer(resourceHandle);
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
    return this.ZE.createVertexBufferAndIndexBuffer(primitive);
  }
  /**
   * Updates the vertex and index buffers for a primitive with new data.
   * This method updates all existing buffers with fresh data from the primitive.
   *
   * @param primitive - The primitive containing the updated vertex and index data
   * @param vertexHandles - Object containing the handles to the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive, vertexHandles) {
    this.ZE.updateVertexBufferAndIndexBuffer(primitive, vertexHandles);
  }
  /**
   * Deletes all vertex data resources (vertex and index buffers) associated with vertex handles.
   * This method destroys both vertex buffers and index buffers to free GPU memory.
   *
   * @param vertexHandles - Object containing handles to the vertex data resources to delete
   */
  deleteVertexDataResources(vertexHandles) {
    this.ZE.deleteVertexDataResources(vertexHandles);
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
    this.ZE.setVertexDataToPipeline({ vboHandles }, primitive);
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
    return this.RK.createShaderProgram({ config, engine, material, vertexShaderStr, fragmentShaderStr });
  }
  /**
   * Clears the framebuffer with the specified clear values.
   * This method is executed when the render pass has no entities to render,
   * but still needs to perform clear operations.
   *
   * @param renderPass - The render pass containing clear settings and target framebuffer
   */
  clearFrameBuffer(engine, renderPass, displayIdx) {
    this.QK.clearFrameBuffer(engine, renderPass, displayIdx);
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
    this.dL.draw(engine, primitive, material, renderPass, cameraId, zWrite, _displayIdx, options);
  }
  /**
   * Notifies the GPU culling that the GPU instance data (transforms, visibility, cameras) was uploaded, so the
   * culling runs again in this frame.
   * @internal
   */
  _markGpuCullingInputsDirty() {
    var _a;
    (_a = this.PK) == null ? void 0 : _a.markInputsDirty();
  }
  /**
   * The GPU culling of the instances, if it was created (for tests and statistics).
   * @internal
   */
  _getGpuCulling() {
    return this.PK;
  }
  /**
   * Releases the GPU culling resources. The render bundles recording culled draws are dropped with them.
   * @internal
   */
  _destroyGpuCulling() {
    if (this.PK == null) {
      return;
    }
    this.bH();
    this.PK.destroy();
    this.PK = void 0;
  }
  getEffekseerRenderPassOptions(engine, renderPass, displayIdx = 0) {
    return this.QK.getEffekseerRenderPassOptions(engine, renderPass, displayIdx);
  }
  getOrCreateRenderPassEncoderForEffekseerExternalRendering(engine, renderPass, displayIdx) {
    return this.QK.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
      engine,
      renderPass,
      displayIdx
    );
  }
  createRenderBundleEncoder(engine, renderPass, displayIdx) {
    this.SH.createRenderBundleEncoder(engine, renderPass, displayIdx);
  }
  /**
   * Returns the GPU timer, creating it on first use.
   * @internal Use Engine.gpuTimerEnabled and Engine.gpuTimeMilliseconds instead.
   */
  _getGpuTimer() {
    return this.Fz.getOrCreateGpuTimer();
  }
  /**
   * Drops every cached render bundle. The GPU culling allocations of the dropped bundles are released after the
   * frame (a dropped bundle may already have been executed in it).
   */
  UK() {
    this.QK.flushRenderPassWork();
  }
  bH() {
    var _a;
    this.SH.clearCache();
    (_a = this.PK) == null ? void 0 : _a.retireAllBundles();
  }
  eL(engine) {
    if (this.SK || engine.config.isGpuCullingEnabled !== this.XK || engine.config.isComputeSkinningEnabled !== this.YK || MeshRendererComponent._isFrustumCullingEnabled !== this.ZK) {
      this.bH();
      engine.engineState.webgpuRenderBundleMode = false;
      this.SK = false;
      this.XK = engine.config.isGpuCullingEnabled;
      this.YK = engine.config.isComputeSkinningEnabled;
      this.ZK = MeshRendererComponent._isFrustumCullingEnabled;
    }
    if (this.TK.isStorageBindGroupStale()) {
      this.bH();
      engine.engineState.webgpuRenderBundleMode = false;
    }
    if (engine.materialRepository.bindingStateVersion !== this._K || CameraComponent.getCurrent(engine) !== this.$K || EntityRepository.updateCount !== this.aL || Primitive.variantUpdateCount !== this.bL || MeshRendererComponent.updateCount !== this.cL) {
      this.bH();
      engine.engineState.webgpuRenderBundleMode = false;
      this.$K = CameraComponent.getCurrent(engine);
      this._K = engine.materialRepository.bindingStateVersion;
      this.aL = EntityRepository.updateCount;
      this.bL = Primitive.variantUpdateCount;
      this.cL = MeshRendererComponent.updateCount;
    }
  }
  renderWithRenderBundle(engine, renderPass, displayIdx) {
    return this.SH.renderWithRenderBundle(engine, renderPass, displayIdx);
  }
  renderWithRenderBundleAndKeepRenderPass(engine, renderPass, displayIdx) {
    return this.SH.renderWithRenderBundleAndKeepRenderPass(engine, renderPass, displayIdx);
  }
  finishRenderBundleEncoder(engine, renderPass, displayIdx) {
    this.SH.finishRenderBundleEncoder(engine, renderPass, displayIdx);
  }
  finishRenderBundleEncoderAndKeepRenderPass(engine, renderPass, displayIdx) {
    return this.SH.finishRenderBundleEncoderAndKeepRenderPass(engine, renderPass, displayIdx);
  }
  endRenderPassEncoderForExternalRendering() {
    this.QK.endRenderPassEncoderForExternalRendering();
  }
  getOrCreateRenderPipeline(renderPipelineId, pipelineLayoutKey, pipelineLayout, primitive, material, renderPass, zWrite, options = {}) {
    return this.RK.getOrCreateRenderPipeline(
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
    this.Fz.flush();
  }
  setColorWriteMask(material) {
    return this.RK.setColorWriteMask(material);
  }
  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat) {
    return this.gF.createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat);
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
    return this.gF.createCubeTexture(engine, mipLevelCount, images, width, height);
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
    return this.YE.createTextureArray(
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
    return this.gH.createStorageBuffer(gpuInstanceDataBuffers);
  }
  /**
   * Updates an existing storage buffer with new data.
   * Only updates the specified number of components to optimize data transfer.
   *
   * @param storageBufferHandle - Handle to the storage buffer to update
   * @param gpuInstanceDataBuffers - New data to write to the buffer
   */
  updateStorageBuffer(storageBufferHandle, gpuInstanceDataBuffers, excludedByteRanges = []) {
    this.gH.updateStorageBuffer(storageBufferHandle, gpuInstanceDataBuffers, excludedByteRanges);
  }
  /**
   * Writes byte ranges of the GPU instance data to the storage buffer.
   *
   * @param storageBufferHandle - Handle to the storage buffer
   * @param gpuInstanceDataBuffers - The GPU instance data buffers (layers)
   * @param byteRanges - The ranges `[start, end)` in the concatenated layers. A range must not span layers.
   */
  updateStorageBufferRanges(storageBufferHandle, gpuInstanceDataBuffers, byteRanges) {
    this.gH.updateStorageBufferRanges(storageBufferHandle, gpuInstanceDataBuffers, byteRanges);
  }
  /**
   * The storage buffer of the GPU instance data (bound at group 0, binding 0 of the render pipelines).
   *
   * @internal
   */
  _getStorageBuffer() {
    return this.gH.getStorageBuffer();
  }
  destroyStorageBuffer(storageBufferHandle) {
    this.gH.destroyStorageBuffer(storageBufferHandle);
  }
  createStorageBlendShapeBuffer(inputArray) {
    return this.gH.createStorageBlendShapeBuffer(inputArray);
  }
  deleteStorageBlendShapeBuffer(storageBufferHandle) {
    this.gH.deleteStorageBlendShapeBuffer(storageBufferHandle);
  }
  updateStorageBlendShapeBuffer(storageBufferHandle, inputArray, updateComponentSize) {
    this.gH.updateStorageBlendShapeBuffer(storageBufferHandle, inputArray, updateComponentSize);
  }
  createBindGroupLayoutForDrawParameters() {
    this.AH.createBindGroupLayoutForDrawParameters();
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
    this.AH.setDrawParameters(
      materialSid,
      cameraSID,
      currentPrimitiveIdx,
      morphTargetNumber,
      deformedVertexOffset
    );
  }
  createUniformMorphOffsetsBuffer(sizeInByte) {
    return this.gH.createUniformMorphOffsetsBuffer(sizeInByte);
  }
  updateUniformMorphOffsetsBuffer(inputArray, elementNum) {
    this.gH.updateUniformMorphOffsetsBuffer(inputArray, elementNum);
  }
  createUniformMorphWeightsBuffer(sizeInByte) {
    return this.gH.createUniformMorphWeightsBuffer(sizeInByte);
  }
  updateUniformMorphWeightsBuffer(inputArray, elementNum) {
    this.gH.updateUniformMorphWeightsBuffer(inputArray, elementNum);
  }
  deleteUniformBuffer(uniformBufferHandle) {
    this.gH.deleteUniformBuffer(uniformBufferHandle);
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
    return this.YE.createTextureFromHTMLImageElement(imageData, {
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
    return this.KG.createCompressedTextureFromBasis(basisFile);
  }
  /**
   * Create and bind compressed texture object
   * @param textureDataArray transcoded texture data for each mipmaps(levels)
   * @param compressionTextureType
   */
  createCompressedTexture(textureDataArray, compressionTextureType) {
    return this.KG.createCompressedTexture(textureDataArray, compressionTextureType);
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
    return this.YE.allocateTexture({ format, width, height, mipLevelCount });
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
    return this.YE.loadImageToMipLevelOfTexture2D({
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
    return this.YE.createRenderTargetTexture({ width, height, mipLevelCount, format });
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
    return this.YE.createRenderTargetTextureArray({ width, height, internalFormat, arrayLength });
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
    return this.YE.createRenderTargetTextureCube({ width, height, mipLevelCount, format });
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
    const gpuDevice = this.QG.gpuDevice;
    const textureDescriptor = {
      size: [width, height, 1],
      format: internalFormat.webgpu,
      sampleCount: isMSAA ? sampleCountMSAA : 1,
      usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT
    };
    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    const textureHandle = this._C(gpuTexture);
    return textureHandle;
  }
  /**
   * delete a RenderBuffer
   * @param renderBufferUid
   */
  deleteRenderBuffer(renderBufferUid) {
    this.flush();
    this.clearCache();
    const texture = this.OK.get(renderBufferUid);
    if (texture != null) {
      texture.destroy();
      this.OK.delete(renderBufferUid);
    }
  }
  /**
   * copy Texture Data
   * @param fromTexture
   * @param toTexture
   */
  copyTextureData(fromTexture, toTexture) {
    const from = this.OK.get(fromTexture);
    const to = this.OK.get(toTexture);
    this.UK();
    this.Fz.getCommandEncoder().copyTextureToTexture(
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
    const texture = this.OK.get(textureHandle);
    if (texture.mipLevelCount > 1) {
      return true;
    }
    return false;
  }
  duplicateTextureAsMipmapped(fromTexture) {
    const gpuDevice = this.QG.gpuDevice;
    const texture = this.OK.get(fromTexture);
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
    this.UK();
    this.Fz.getCommandEncoder().copyTextureToTexture(
      { texture },
      { texture: newTexture },
      { width: texture.width, height: texture.height, depthOrArrayLayers: 1 }
    );
    const textureHandle = this._C(newTexture);
    const textureViewHandle = this._C(newTexture.createView());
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
    return this.YE.createTextureView2d(textureHandle);
  }
  /**
   * Creates a texture view suitable for use as a render target.
   * This view targets only the base mip level and first array layer.
   *
   * @param textureHandle - Handle to the source texture
   * @returns Handle to the created render target texture view
   */
  createTextureViewAsRenderTarget(textureHandle) {
    return this.YE.createTextureViewAsRenderTarget(textureHandle);
  }
  /**
   * Creates a cube texture view from a cube texture resource.
   * This view exposes all 6 faces of the cube texture for sampling.
   *
   * @param textureHandle - Handle to the source cube texture
   * @returns Handle to the created cube texture view
   */
  createTextureViewCube(textureHandle) {
    return this.YE.createTextureViewCube(textureHandle);
  }
  createTextureView2dArray(textureHandle, arrayLayerCount) {
    return this.YE.createTextureView2dArray(textureHandle, arrayLayerCount);
  }
  createTextureView2dArrayAsRenderTarget(textureHandle, arrayIdx, mipLevel) {
    return this.YE.createTextureView2dArrayAsRenderTarget(textureHandle, arrayIdx, mipLevel);
  }
  createCubeTextureViewAsRenderTarget(textureHandle, faceIdx, mipLevel) {
    return this.YE.createCubeTextureViewAsRenderTarget(textureHandle, faceIdx, mipLevel);
  }
  deleteTexture(textureHandle) {
    this.flush();
    this.clearCache();
    const texture = this.OK.get(textureHandle);
    if (texture == null) {
      return;
    }
    this.VK.forgetTexture(texture);
    texture.destroy();
    this.OK.delete(textureHandle);
  }
  /**
   * Recreates the system depth texture with the current canvas dimensions.
   * This is called when the canvas is resized or initialized.
   */
  recreateSystemDepthTexture() {
    this.Fz.recreateSystemDepthTexture();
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
    const canvas = this.QG.canvas;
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
_WebGpuResourceRepository.fL = /* @__PURE__ */ new Set([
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9yZXNvdXJjZXMvV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBNZXNoUmVuZGVyZXJDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTWVzaFJlbmRlcmVyL01lc2hSZW5kZXJlckNvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IENvbmZpZyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9Db25maWcnO1xuaW1wb3J0IHsgRW50aXR5UmVwb3NpdG9yeSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9FbnRpdHlSZXBvc2l0b3J5JztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUsIHR5cGUgQ29tcG9uZW50VHlwZUVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHR5cGUgeyBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgdHlwZSB7IEhkcmlGb3JtYXRFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9IZHJpRm9ybWF0JztcbmltcG9ydCB0eXBlIHsgUGl4ZWxGb3JtYXRFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9QaXhlbEZvcm1hdCc7XG5pbXBvcnQgdHlwZSB7IFRleHR1cmVGb3JtYXRFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9UZXh0dXJlRm9ybWF0JztcbmltcG9ydCB0eXBlIHsgVGV4dHVyZVBhcmFtZXRlckVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1RleHR1cmVQYXJhbWV0ZXInO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgTWF0aFV0aWwgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGgvTWF0aFV0aWwnO1xuaW1wb3J0IHR5cGUgeyBWZWN0b3I0IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHR5cGUgeyBBY2Nlc3NvciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWVtb3J5L0FjY2Vzc29yJztcbmltcG9ydCB0eXBlIHsgQnVmZmVyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tZW1vcnkvQnVmZmVyJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBUZXh0dXJlRGF0YSwgVmVydGV4SGFuZGxlcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHtcbiAgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnksXG4gIHR5cGUgRGlyZWN0VGV4dHVyZURhdGEsXG4gIHR5cGUgSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LFxuICB0eXBlIEltYWdlQml0bWFwRGF0YSxcbn0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEZyYW1lQnVmZmVyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9GcmFtZUJ1ZmZlcic7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBJUmVuZGVyYWJsZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvSVJlbmRlcmFibGUnO1xuaW1wb3J0IHR5cGUgeyBTYW1wbGVyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB0eXBlIHsgQmFzaXNGaWxlIH0gZnJvbSAnLi4vLi4vdHlwZXMvQmFzaXNUZXh0dXJlJztcbmltcG9ydCB0eXBlIHtcbiAgQ291bnQsXG4gIEluZGV4LFxuICBTaXplLFxuICBUeXBlZEFycmF5LFxuICBXZWJHTFJlc291cmNlSGFuZGxlLFxuICBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbn0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgV2ViR3B1U3RvcmFnZUJ1ZmZlcnMgfSBmcm9tICcuLi9idWZmZXJzL1dlYkdwdVN0b3JhZ2VCdWZmZXJzJztcbmltcG9ydCB7IFdlYkdwdVZlcnRleEJ1ZmZlcnMgfSBmcm9tICcuLi9idWZmZXJzL1dlYkdwdVZlcnRleEJ1ZmZlcnMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVEZXZpY2VXcmFwcGVyIH0gZnJvbSAnLi4vY29udGV4dC9XZWJHcHVEZXZpY2VXcmFwcGVyJztcbmltcG9ydCB7IFdlYkdwdUJpbmRHcm91cHMgfSBmcm9tICcuLi9kcmF3L1dlYkdwdUJpbmRHcm91cHMnO1xuaW1wb3J0IHsgV2ViR3B1RHJhdyB9IGZyb20gJy4uL2RyYXcvV2ViR3B1RHJhdyc7XG5pbXBvcnQgeyBXZWJHcHVEcmF3UGFyYW1ldGVycyB9IGZyb20gJy4uL2RyYXcvV2ViR3B1RHJhd1BhcmFtZXRlcnMnO1xuaW1wb3J0IHsgV2ViR3B1UmVuZGVyQnVuZGxlcyB9IGZyb20gJy4uL2RyYXcvV2ViR3B1UmVuZGVyQnVuZGxlcyc7XG5pbXBvcnQgeyBXZWJHcHVGcmFtZSB9IGZyb20gJy4uL2ZyYW1lL1dlYkdwdUZyYW1lJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1R3B1VGltZXIgfSBmcm9tICcuLi9mcmFtZS9XZWJHcHVHcHVUaW1lcic7XG5pbXBvcnQgeyBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMgfSBmcm9tICcuLi9mcmFtZS9XZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMnO1xuaW1wb3J0IHsgV2ViR3B1R3B1Q3VsbGluZyB9IGZyb20gJy4uL2dwdURyaXZlbi9XZWJHcHVHcHVDdWxsaW5nJztcbmltcG9ydCB7IFdlYkdwdVJlbmRlclBpcGVsaW5lcyB9IGZyb20gJy4uL3BpcGVsaW5lcy9XZWJHcHVSZW5kZXJQaXBlbGluZXMnO1xuaW1wb3J0IHsgV2ViR3B1Q29tcHJlc3NlZFRleHR1cmVzIH0gZnJvbSAnLi4vdGV4dHVyZXMvV2ViR3B1Q29tcHJlc3NlZFRleHR1cmVzJztcbmltcG9ydCB7IFdlYkdwdUN1YmVUZXh0dXJlcyB9IGZyb20gJy4uL3RleHR1cmVzL1dlYkdwdUN1YmVUZXh0dXJlcyc7XG5pbXBvcnQgeyBXZWJHcHVNaXBtYXBHZW5lcmF0b3IgfSBmcm9tICcuLi90ZXh0dXJlcy9XZWJHcHVNaXBtYXBHZW5lcmF0b3InO1xuaW1wb3J0IHsgV2ViR3B1VGV4dHVyZVJlYWRiYWNrIH0gZnJvbSAnLi4vdGV4dHVyZXMvV2ViR3B1VGV4dHVyZVJlYWRiYWNrJztcbmltcG9ydCB7IFdlYkdwdVRleHR1cmVzIH0gZnJvbSAnLi4vdGV4dHVyZXMvV2ViR3B1VGV4dHVyZXMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVCdWZmZXJSYW5nZSB9IGZyb20gJy4vV2ViR3B1QnVmZmVyQXJlbmEnO1xuXG5leHBvcnQgdHlwZSBXZWJHcHVSZXNvdXJjZSA9XG4gIHwgR1BVVGV4dHVyZVxuICB8IEdQVUJ1ZmZlclxuICB8IEdQVVNhbXBsZXJcbiAgfCBHUFVUZXh0dXJlVmlld1xuICB8IEdQVUJ1ZmZlckJpbmRpbmdcbiAgfCBHUFVSZW5kZXJQaXBlbGluZVxuICB8IEdQVUNvbXB1dGVQaXBlbGluZVxuICB8IEdQVUJpbmRHcm91cExheW91dFxuICB8IEdQVUJpbmRHcm91cFxuICB8IEdQVVNoYWRlck1vZHVsZVxuICB8IEdQVUNvbW1hbmRFbmNvZGVyXG4gIHwgR1BVQ29tcHV0ZVBhc3NFbmNvZGVyXG4gIHwgR1BVUmVuZGVyUGFzc0VuY29kZXJcbiAgfCBHUFVDb21wdXRlUGlwZWxpbmVcbiAgfCBHUFVSZW5kZXJQaXBlbGluZVxuICB8IEdQVVF1ZXJ5U2V0XG4gIHwgb2JqZWN0O1xuXG5jb25zdCBfSUJMX0RJRkZVU0VfQ1VCRV9URVhUVVJFX0JJTkRJTkdfU0xPVCA9IDE2O1xuY29uc3QgX0lCTF9TUEVDVUxBUl9DVUJFX1RFWFRVUkVfQklORElOR19TTE9UID0gMTc7XG5cbi8vIEtpbmRzIG9mIGF0dGFjaG1lbnQgc2V0cyBhIHJlbmRlciBwYXNzIGVuY29kZXIgY2FuIHRhcmdldC4gUmVuZGVyIHBhc3NlcyBhcmUgbWVyZ2VkIGludG8gYW5cbi8vIG9wZW4gZW5jb2RlciBvbmx5IHdoZW4gYm90aCB0aGUga2luZCBhbmQgZXZlcnkgYXR0YWNobWVudCB2aWV3IG1hdGNoLlxuLyoqXG4gKiBXZWJHUFUgUmVzb3VyY2UgUmVwb3NpdG9yeSB0aGF0IG1hbmFnZXMgV2ViR1BVIHJlc291cmNlcyBhbmQgcHJvdmlkZXMgcmVuZGVyaW5nIGZ1bmN0aW9uYWxpdHkuXG4gKiBUaGlzIGNsYXNzIHNlcnZlcyBhcyBhIGNlbnRyYWwgaHViIGZvciBjcmVhdGluZywgbWFuYWdpbmcsIGFuZCB1dGlsaXppbmcgV2ViR1BVIHJlc291cmNlc1xuICogc3VjaCBhcyB0ZXh0dXJlcywgYnVmZmVycywgcGlwZWxpbmVzLCBhbmQgcmVuZGVyIHBhc3Nlcy5cbiAqXG4gKiBAZXh0ZW5kcyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeVxuICogQGltcGxlbWVudHMgSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5XG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgZXh0ZW5kcyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSBpbXBsZW1lbnRzIElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB7XG4gIHByaXZhdGUgX193ZWJHcHVSZXNvdXJjZXM6IE1hcDxXZWJHTFJlc291cmNlSGFuZGxlLCBXZWJHcHVSZXNvdXJjZT4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19yZXNvdXJjZUNvdW50ZXI6IG51bWJlciA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICBwcml2YXRlIGdldCBfX3dlYkdwdURldmljZVdyYXBwZXIoKTogV2ViR3B1RGV2aWNlV3JhcHBlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19mcmFtZS5nZXREZXZpY2VXcmFwcGVyKCk7XG4gIH1cbiAgcHJpdmF0ZSBfX2N1YmVUZXh0dXJlcyA9IG5ldyBXZWJHcHVDdWJlVGV4dHVyZXMoe1xuICAgIGdldERldmljZVdyYXBwZXI6ICgpID0+IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyLFxuICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShvYmopLFxuICAgIGdldFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoaGFuZGxlKSxcbiAgfSk7XG4gIHByaXZhdGUgX19jb21wcmVzc2VkVGV4dHVyZXMgPSBuZXcgV2ViR3B1Q29tcHJlc3NlZFRleHR1cmVzKHtcbiAgICBnZXREZXZpY2VXcmFwcGVyOiAoKSA9PiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlcixcbiAgICByZWdpc3RlclJlc291cmNlOiBvYmogPT4gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2Uob2JqKSxcbiAgfSk7XG4gIHByaXZhdGUgX190ZXh0dXJlcyA9IG5ldyBXZWJHcHVUZXh0dXJlcyh7XG4gICAgZ2V0RGV2aWNlV3JhcHBlcjogKCkgPT4gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0UmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChoYW5kbGUpLFxuICAgIGdldE1pcG1hcEdlbmVyYXRvcjogKCkgPT4gdGhpcy5fX21pcG1hcEdlbmVyYXRvcixcbiAgfSk7XG4gIHByaXZhdGUgX19mcmFtZTogV2ViR3B1RnJhbWUgPSBuZXcgV2ViR3B1RnJhbWUoe1xuICAgIGdldFJlbmRlclBhc3NFbmNvZGVyczogKCkgPT4gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVycyxcbiAgICBnZXRHcHVDdWxsaW5nOiAoKSA9PiB0aGlzLl9fZ3B1Q3VsbGluZyxcbiAgICBnZXRTdG9yYWdlQnVmZmVyczogKCkgPT4gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLFxuICAgIG1hcmtHcHVDdWxsaW5nUmVzZXRQZW5kaW5nOiAoKSA9PiB7XG4gICAgICB0aGlzLl9faXNHcHVDdWxsaW5nUmVzZXRQZW5kaW5nID0gdHJ1ZTtcbiAgICB9LFxuICAgIGNsZWFyUmVuZGVyQnVuZGxlQ2FjaGU6ICgpID0+IHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCksXG4gIH0pO1xuICBwcml2YXRlIF9fZHJhdzogV2ViR3B1RHJhdyA9IG5ldyBXZWJHcHVEcmF3KHtcbiAgICBnZXRCaW5kR3JvdXBzOiAoKSA9PiB0aGlzLl9fYmluZEdyb3VwcyxcbiAgICBnZXRSZW5kZXJQaXBlbGluZXM6ICgpID0+IHRoaXMuX19yZW5kZXJQaXBlbGluZXMsXG4gICAgZ2V0UmVuZGVyQnVuZGxlczogKCkgPT4gdGhpcy5fX3JlbmRlckJ1bmRsZXMsXG4gICAgZ2V0RHJhd1BhcmFtZXRlcnM6ICgpID0+IHRoaXMuX19kcmF3UGFyYW1ldGVycyxcbiAgICBnZXRWZXJ0ZXhCdWZmZXJzOiAoKSA9PiB0aGlzLl9fdmVydGV4QnVmZmVycyxcbiAgICBnZXRHcHVDdWxsaW5nOiAoKSA9PiB0aGlzLl9fZ3B1Q3VsbGluZyxcbiAgfSk7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2RlcnM6IFdlYkdwdVJlbmRlclBhc3NFbmNvZGVycyA9IG5ldyBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMoe1xuICAgIGdldERldmljZVdyYXBwZXI6ICgpID0+IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyLFxuICAgIGdldENvbW1hbmRFbmNvZGVyOiAoKSA9PiB0aGlzLl9fZnJhbWUuZ2V0Q29tbWFuZEVuY29kZXIoKSxcbiAgICBnZXRSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KGhhbmRsZSksXG4gICAgZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldzogKCkgPT4gdGhpcy5fX2ZyYW1lLmdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKSxcbiAgICBnZXRHcHVUaW1lcjogKCkgPT4gdGhpcy5fX2ZyYW1lLmdldEdwdVRpbWVyKCksXG4gICAgZ2V0UmVuZGVyQnVuZGxlczogKCkgPT4gdGhpcy5fX3JlbmRlckJ1bmRsZXMsXG4gIH0pO1xuICBwcml2YXRlIF9fcmVuZGVyQnVuZGxlczogV2ViR3B1UmVuZGVyQnVuZGxlcyA9IG5ldyBXZWJHcHVSZW5kZXJCdW5kbGVzKHtcbiAgICBnZXREZXZpY2VXcmFwcGVyOiAoKSA9PiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlcixcbiAgICBnZXRSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KGhhbmRsZSksXG4gICAgZ2V0U3lzdGVtRGVwdGhUZXh0dXJlOiAoKSA9PiB0aGlzLl9fZnJhbWUuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlKCksXG4gICAgZ2V0R3B1Q3VsbGluZzogKCkgPT4gdGhpcy5fX2dwdUN1bGxpbmcsXG4gICAgZW5zdXJlR3B1Q3VsbGluZzogKCkgPT4gKHRoaXMuX19ncHVDdWxsaW5nID8/PSBuZXcgV2ViR3B1R3B1Q3VsbGluZyh0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlKSksXG4gICAgZ2V0UmVuZGVyUGFzc0VuY29kZXI6ICgpID0+IHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcnMuZ2V0UmVuZGVyUGFzc0VuY29kZXIoKSxcbiAgICBlbnN1cmVSZW5kZXJQYXNzRW5jb2RlcjogKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCkgPT5cbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcnMuY3JlYXRlUmVuZGVyUGFzc0VuY29kZXIoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KSxcbiAgICBwcmVwYXJlUmVuZGVyQnVuZGxlczogZW5naW5lID0+IHRoaXMuX190b0NsZWFyUmVuZGVyQnVuZGxlcyhlbmdpbmUpLFxuICAgIGNsZWFyUmVuZGVyQnVuZGxlQ2FjaGU6ICgpID0+IHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCksXG4gIH0pO1xuICBwcml2YXRlIF9fcmVuZGVyUGlwZWxpbmVzID0gbmV3IFdlYkdwdVJlbmRlclBpcGVsaW5lcyh7XG4gICAgZ2V0RGV2aWNlV3JhcHBlcjogKCkgPT4gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0UmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChoYW5kbGUpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX2JpbmRHcm91cHMgPSBuZXcgV2ViR3B1QmluZEdyb3Vwcyh7XG4gICAgZ2V0RGV2aWNlV3JhcHBlcjogKCkgPT4gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIsXG4gICAgZ2V0UmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChoYW5kbGUpLFxuICAgIGdldEdwdUN1bGxpbmc6ICgpID0+IHRoaXMuX19ncHVDdWxsaW5nLFxuICAgIGdldFN0b3JhZ2VCdWZmZXJzOiAoKSA9PiB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMsXG4gICAgZ2V0RHJhd1BhcmFtZXRlcnM6ICgpID0+IHRoaXMuX19kcmF3UGFyYW1ldGVycyxcbiAgICBjbGVhclJlbmRlckJ1bmRsZUNhY2hlOiAoKSA9PiB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX2RyYXdQYXJhbWV0ZXJzID0gbmV3IFdlYkdwdURyYXdQYXJhbWV0ZXJzKHtcbiAgICBnZXREZXZpY2VXcmFwcGVyOiAoKSA9PiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlcixcbiAgfSk7XG4gIHByaXZhdGUgX19zdG9yYWdlQnVmZmVycyA9IG5ldyBXZWJHcHVTdG9yYWdlQnVmZmVycyh7XG4gICAgZ2V0RGV2aWNlV3JhcHBlcjogKCkgPT4gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0UmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChoYW5kbGUpLFxuICAgIGRlbGV0ZVJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5kZWxldGUoaGFuZGxlKSxcbiAgfSk7XG4gIHByaXZhdGUgX192ZXJ0ZXhCdWZmZXJzID0gbmV3IFdlYkdwdVZlcnRleEJ1ZmZlcnMoe1xuICAgIGdldERldmljZVdyYXBwZXI6ICgpID0+IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyLFxuICAgIGdldFJlc291cmNlTnVtYmVyOiAoKSA9PiB0aGlzLmdldFJlc291cmNlTnVtYmVyKCksXG4gICAgY2xlYXJSZW5kZXJCdW5kbGVDYWNoZTogKCkgPT4gdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKSxcbiAgfSk7XG4gIHByaXZhdGUgX190ZXh0dXJlUmVhZGJhY2sgPSBuZXcgV2ViR3B1VGV4dHVyZVJlYWRiYWNrKHtcbiAgICBnZXREZXZpY2VXcmFwcGVyOiAoKSA9PiB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlcixcbiAgICBnZXRSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KGhhbmRsZSksXG4gICAgaXNSZW5kZXJUYXJnZXQ6IHRleHR1cmUgPT4gdGhpcy5fX3RleHR1cmVzLmlzUmVuZGVyVGFyZ2V0KHRleHR1cmUpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX21pcG1hcEdlbmVyYXRvciA9IG5ldyBXZWJHcHVNaXBtYXBHZW5lcmF0b3Ioe1xuICAgIGdldERldmljZVdyYXBwZXI6ICgpID0+IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyLFxuICAgIGZsdXNoUmVuZGVyUGFzc1dvcms6ICgpID0+IHRoaXMuX19mbHVzaFJlbmRlclBhc3NXb3JrKCksXG4gICAgZ2V0Q29tbWFuZEVuY29kZXI6ICgpID0+IHRoaXMuX19mcmFtZS5nZXRDb21tYW5kRW5jb2RlcigpLFxuICB9KTtcbiAgLyoqXG4gICAqIFZlcnRleCBhbmQgaW5kZXggZGF0YSBvZiBhbGwgcHJpbWl0aXZlcyAoYW5kIHRoZSBwZXItbWVzaCBpbnN0YW5jZSBidWZmZXJzKSwgcGFja2VkIGludG8gYSBmZXdcbiAgICogbGFyZ2UgR1BVIGJ1ZmZlcnMuIEVhY2ggaGFuZGxlIG1hcHMgdG8gYSByYW5nZSBvZiBvbmUgb2YgdGhlbS5cbiAgICovXG4gIC8qKiBNZWFzdXJlcyB0aGUgR1BVIHRpbWUgb2YgZnJhbWVzOyBjcmVhdGVkIG9uIGZpcnN0IHVzZSAoc2VlIEVuZ2luZS5ncHVUaW1lckVuYWJsZWQpLiAqL1xuICAvKiogQ2FjaGVkIGBncHVEZXZpY2UucXVldWVgIChbU2FtZU9iamVjdF0pLCByZWFkIG9uIGV2ZXJ5IGZyYW1lIGJ5IGZsdXNoKCkuICovXG4gIC8qKlxuICAgKiBUaGUgR1BVIGZydXN0dW0gY3VsbGluZyBvZiB0aGUgaW5zdGFuY2VzIChDb25maWcuaXNHcHVDdWxsaW5nRW5hYmxlZCksIGNyZWF0ZWQgb24gZmlyc3QgdXNlLiBJdHMgYWxsb2NhdGlvbnNcbiAgICogYXJlIG93bmVkIGJ5IHRoZSByZW5kZXIgYnVuZGxlcyBpbiBgX19yZW5kZXJCdW5kbGVzYCwgc28gZXZlcnkgY2hhbmdlIG9mIHRoYXQgbWFwIGlzIHJlcG9ydGVkIHRvIGl0XG4gICAqIChzZWUgX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKS5cbiAgICovXG4gIHByaXZhdGUgX19ncHVDdWxsaW5nPzogV2ViR3B1R3B1Q3VsbGluZztcbiAgLyoqIFNldCB3aGVuIHRoZSBHUFUgY3VsbGluZyByZWNyZWF0ZWQgaXRzIGJ1ZmZlcnM6IHRoZSByZW5kZXIgYnVuZGxlcyBiaW5kaW5nIHRoZW0gd2VyZSBkcm9wcGVkLiAqL1xuICBwcml2YXRlIF9faXNHcHVDdWxsaW5nUmVzZXRQZW5kaW5nID0gZmFsc2U7XG4gIHByaXZhdGUgX19sYXN0SXNHcHVDdWxsaW5nRW5hYmxlZD86IGJvb2xlYW47XG4gIHByaXZhdGUgX19sYXN0SXNDb21wdXRlU2tpbm5pbmdFbmFibGVkPzogYm9vbGVhbjtcbiAgcHJpdmF0ZSBfX2xhc3RJc0ZydXN0dW1DdWxsaW5nRW5hYmxlZD86IGJvb2xlYW47XG4gIC8qKiBGcmFnbWVudCBtb2R1bGUgb2YgdGhlIGRlcHRoIHByZXBhc3MgcGlwZWxpbmVzIChpdCB3cml0ZXMgbm90aGluZzsgdGhlIGNvbG9yIHRhcmdldHMgdXNlIHdyaXRlTWFzayAwKS4gKi9cblxuICBwcml2YXRlIF9fbGFzdEJpbmRpbmdTdGF0ZVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RDdXJyZW50Q2FtZXJhQ29tcG9uZW50U2lkID0gLTE7XG4gIHByaXZhdGUgX19sYXN0RW50aXR5UmVwb3NpdG9yeVVwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0UHJpbWl0aXZlc01hdGVyaWFsVmFyaWFudFVwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TWVzaFJlbmRlcmVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG5cbiAgcHJpdmF0ZSBjb25zdHJ1Y3RvcigpIHtcbiAgICBzdXBlcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFycyBhbGwgY2FjaGVkIHJlc291cmNlcyBpbmNsdWRpbmcgcmVuZGVyIHBpcGVsaW5lcywgYmluZCBncm91cHMsIGFuZCByZW5kZXIgYnVuZGxlcy5cbiAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIGNhbGxlZCB3aGVuIHJlc291cmNlcyBuZWVkIHRvIGJlIHJlY3JlYXRlZCBvciB3aGVuIHRoZSByZW5kZXJpbmcgY29udGV4dCBjaGFuZ2VzLlxuICAgKi9cbiAgY2xlYXJDYWNoZSgpIHtcbiAgICB0aGlzLl9fcmVuZGVyUGlwZWxpbmVzLmNsZWFyQ2FjaGUoKTtcbiAgICAvLyBDYWxsZWQgd2hlbiB0ZXh0dXJlcyBhcmUgZGVsZXRlZCwgc28gZHJvcCBldmVyeSBiaW5kIGdyb3VwIHRoYXQgbWF5IGJpbmQgb25lIG9mIHRoZW0uXG4gICAgdGhpcy5fX2JpbmRHcm91cHMuY2xlYXJDYWNoZSgpO1xuICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBhIFdlYkdQVSBkZXZpY2Ugd3JhcHBlciB0byB0aGUgcmVwb3NpdG9yeSBhbmQgaW5pdGlhbGl6ZXMgdGhlIGNvbW1hbmQgZW5jb2Rlci5cbiAgICogVGhpcyBtdXN0IGJlIGNhbGxlZCBiZWZvcmUgdXNpbmcgYW55IFdlYkdQVSBmdW5jdGlvbmFsaXR5LlxuICAgKlxuICAgKiBAcGFyYW0gd2ViR3B1RGV2aWNlV3JhcHBlciAtIFRoZSBXZWJHUFUgZGV2aWNlIHdyYXBwZXIgY29udGFpbmluZyB0aGUgZGV2aWNlIGFuZCBjb250ZXh0XG4gICAqL1xuICBhZGRXZWJHcHVEZXZpY2VXcmFwcGVyKHdlYkdwdURldmljZVdyYXBwZXI6IFdlYkdwdURldmljZVdyYXBwZXIpIHtcbiAgICB0aGlzLl9fZnJhbWUuYWRkRGV2aWNlV3JhcHBlcih3ZWJHcHVEZXZpY2VXcmFwcGVyKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBXZWJHUFUgZGV2aWNlIHdyYXBwZXIgaW5zdGFuY2UuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBXZWJHUFUgZGV2aWNlIHdyYXBwZXJcbiAgICogQHRocm93cyBFcnJvciBpZiB0aGUgZGV2aWNlIHdyYXBwZXIgaGFzIG5vdCBiZWVuIGluaXRpYWxpemVkXG4gICAqL1xuICBnZXRXZWJHcHVEZXZpY2VXcmFwcGVyKCk6IFdlYkdwdURldmljZVdyYXBwZXIge1xuICAgIHJldHVybiB0aGlzLl9fZnJhbWUuZ2V0RGV2aWNlV3JhcHBlcigpITtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LlxuICAgKiBDcmVhdGVzIGEgbmV3IGluc3RhbmNlIGlmIG9uZSBkb2Vzbid0IGV4aXN0LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgc2luZ2xldG9uIGluc3RhbmNlXG4gICAqL1xuICBzdGF0aWMgaW5pdCgpOiBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkge1xuICAgIHJldHVybiBuZXcgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5KCk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgdW5pcXVlIHJlc291cmNlIG51bWJlciBmb3IgdHJhY2tpbmcgV2ViR1BVIHJlc291cmNlcy5cbiAgICpcbiAgICogQHJldHVybnMgQSB1bmlxdWUgcmVzb3VyY2UgaGFuZGxlIG51bWJlclxuICAgKi9cbiAgcHJpdmF0ZSBnZXRSZXNvdXJjZU51bWJlcigpOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuICsrdGhpcy5fX3Jlc291cmNlQ291bnRlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgYSBXZWJHUFUgcmVzb3VyY2UgYW5kIGFzc2lnbnMgaXQgYSB1bmlxdWUgaGFuZGxlLlxuICAgKlxuICAgKiBAcGFyYW0gb2JqIC0gVGhlIFdlYkdQVSByZXNvdXJjZSB0byByZWdpc3RlclxuICAgKiBAcmV0dXJucyBUaGUgdW5pcXVlIGhhbmRsZSBmb3IgdGhlIHJlZ2lzdGVyZWQgcmVzb3VyY2VcbiAgICovXG4gIHByaXZhdGUgX19yZWdpc3RlclJlc291cmNlKG9iajogV2ViR3B1UmVzb3VyY2UpIHtcbiAgICBjb25zdCBoYW5kbGUgPSB0aGlzLmdldFJlc291cmNlTnVtYmVyKCk7XG4gICAgKG9iaiBhcyBhbnkpLl9yZXNvdXJjZVVpZCA9IGhhbmRsZTtcbiAgICB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLnNldChoYW5kbGUsIG9iaik7XG4gICAgcmV0dXJuIGhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IGNhbnZhcyBzaXplIGFzIGEgdHVwbGUgb2Ygd2lkdGggYW5kIGhlaWdodC5cbiAgICpcbiAgICogQHJldHVybnMgQSB0dXBsZSBjb250YWluaW5nIFt3aWR0aCwgaGVpZ2h0XSBvZiB0aGUgY2FudmFzXG4gICAqL1xuICBnZXRDYW52YXNTaXplKCk6IFtTaXplLCBTaXplXSB7XG4gICAgY29uc3QgY2FudmFzID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmNhbnZhcztcbiAgICByZXR1cm4gW2NhbnZhcy53aWR0aCwgY2FudmFzLmhlaWdodF07XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIFdlYkdQVSB0ZXh0dXJlIGZyb20gSW1hZ2VCaXRtYXAgZGF0YSB3aXRoIHNwZWNpZmllZCBwYXJhbWV0ZXJzLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHRleHR1cmUgY3JlYXRpb24sIGRhdGEgdXBsb2FkLCBhbmQgb3B0aW9uYWwgbWlwbWFwIGdlbmVyYXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSBpbWFnZURhdGEgLSBUaGUgSW1hZ2VCaXRtYXAgZGF0YSB0byBjcmVhdGUgdGhlIHRleHR1cmUgZnJvbVxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgY29udGFpbmluZyB0ZXh0dXJlIHBhcmFtZXRlcnNcbiAgICogQHBhcmFtIHBhcmFtcy5sZXZlbCAtIE1pcG1hcCBsZXZlbCAodHlwaWNhbGx5IDAgZm9yIGJhc2UgbGV2ZWwpXG4gICAqIEBwYXJhbSBwYXJhbXMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIHRoZSB0ZXh0dXJlIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZSBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5ib3JkZXIgLSBCb3JkZXIgd2lkdGggKG11c3QgYmUgMCBmb3IgV2ViR1BVKVxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcy50eXBlIC0gQ29tcG9uZW50IHR5cGUgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMuZ2VuZXJhdGVNaXBtYXAgLSBXaGV0aGVyIHRvIGdlbmVyYXRlIG1pcG1hcHMgYXV0b21hdGljYWxseVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIHRleHR1cmUgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBwdWJsaWMgYXN5bmMgY3JlYXRlVGV4dHVyZUZyb21JbWFnZUJpdG1hcERhdGEoXG4gICAgaW1hZ2VEYXRhOiBJbWFnZUJpdG1hcERhdGEsXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gICAgfVxuICApOiBQcm9taXNlPFdlYkdQVVJlc291cmNlSGFuZGxlPiB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlRnJvbUltYWdlQml0bWFwRGF0YShpbWFnZURhdGEsIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgV2ViR1BVIHRleHR1cmUgZnJvbSBhIGRhdGEgVVJJIHN0cmluZy5cbiAgICogVGhpcyBtZXRob2QgbG9hZHMgdGhlIGltYWdlIGZyb20gdGhlIGRhdGEgVVJJIGFuZCBjcmVhdGVzIGEgdGV4dHVyZSBmcm9tIGl0LlxuICAgKlxuICAgKiBAcGFyYW0gZGF0YVVyaSAtIFRoZSBkYXRhIFVSSSBzdHJpbmcgY29udGFpbmluZyB0aGUgaW1hZ2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgY29udGFpbmluZyB0ZXh0dXJlIHBhcmFtZXRlcnNcbiAgICogQHBhcmFtIHBhcmFtcy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIGF1dG9tYXRpY2FsbHlcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSB0ZXh0dXJlIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgYXN5bmMgY3JlYXRlVGV4dHVyZUZyb21EYXRhVXJpKFxuICAgIGRhdGFVcmk6IHN0cmluZyxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTxXZWJHUFVSZXNvdXJjZUhhbmRsZT4ge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZUZyb21EYXRhVXJpKGRhdGFVcmksIHsgaW50ZXJuYWxGb3JtYXQsIGdlbmVyYXRlTWlwbWFwIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyB0aGUgbWlwIGxldmVscyBvZiBhIDJEIHRleHR1cmUgZnJvbSBpdHMgYmFzZSBsZXZlbC5cbiAgICogVGhlIGxldmVscyBnZW5lcmF0ZWQgYXJlIHRob3NlIHRoZSB0ZXh0dXJlIHdhcyBhbGxvY2F0ZWQgd2l0aDsgYSBzaW5nbGUtbGV2ZWwgdGV4dHVyZSBpcyBsZWZ0IHVuY2hhbmdlZC5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHRleHR1cmUgcmVzb3VyY2VcbiAgICogQHBhcmFtIF93aWR0aCAtIFVudXNlZDsgdGhlIHNpemUgYW5kIGxldmVsIGNvdW50IGNvbWUgZnJvbSB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gX2hlaWdodCAtIFVudXNlZDsgdGhlIHNpemUgYW5kIGxldmVsIGNvdW50IGNvbWUgZnJvbSB0aGUgdGV4dHVyZVxuICAgKi9cbiAgZ2VuZXJhdGVNaXBtYXBzMmQodGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsIF93aWR0aDogbnVtYmVyLCBfaGVpZ2h0OiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLl9fdGV4dHVyZXMuZ2VuZXJhdGVNaXBtYXBzMmQodGV4dHVyZUhhbmRsZSwgX3dpZHRoLCBfaGVpZ2h0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgdGhlIG1pcCBsZXZlbHMgb2YgYWxsIDYgZmFjZXMgb2YgYSBjdWJlIHRleHR1cmUgZnJvbSB0aGVpciBiYXNlIGxldmVscy5cbiAgICogVGhlIGxldmVscyBnZW5lcmF0ZWQgYXJlIHRob3NlIHRoZSB0ZXh0dXJlIHdhcyBhbGxvY2F0ZWQgd2l0aDsgYSBzaW5nbGUtbGV2ZWwgdGV4dHVyZSBpcyBsZWZ0IHVuY2hhbmdlZC5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGN1YmUgdGV4dHVyZSByZXNvdXJjZVxuICAgKiBAcGFyYW0gX3dpZHRoIC0gVW51c2VkOyB0aGUgc2l6ZSBhbmQgbGV2ZWwgY291bnQgY29tZSBmcm9tIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBfaGVpZ2h0IC0gVW51c2VkOyB0aGUgc2l6ZSBhbmQgbGV2ZWwgY291bnQgY29tZSBmcm9tIHRoZSB0ZXh0dXJlXG4gICAqL1xuICBnZW5lcmF0ZU1pcG1hcHNDdWJlKHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLCBfd2lkdGg6IG51bWJlciwgX2hlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5fX3RleHR1cmVzLmdlbmVyYXRlTWlwbWFwc0N1YmUodGV4dHVyZUhhbmRsZSwgX3dpZHRoLCBfaGVpZ2h0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyB0aGUgcGl4ZWxzIG9mIGEgdGV4dHVyZSAodHlwaWNhbGx5IGEgcmVuZGVyIHRhcmdldCkgYXMgUkdCQTguXG4gICAqIHJnYmE4dW5vcm0gdGV4dHVyZXMgYXJlIGNvcGllZCBhcyB0aGV5IGFyZSBzdG9yZWQ7IG90aGVyIGNvbG9yIGZvcm1hdHMgYXJlIGNvbnZlcnRlZCB0byByZ2JhOHVub3JtLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZSByZXNvdXJjZVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlIHJlZ2lvbiB0byByZWFkXG4gICAqIEBwYXJhbSBmcmFtZUJ1ZmZlclVpZCAtIE5vdCB1c2VkIGJ5IFdlYkdQVVxuICAgKiBAcGFyYW0gY29sb3JBdHRhY2htZW50SW5kZXggLSBOb3QgdXNlZCBieSBXZWJHUFVcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSBwaXhlbCBkYXRhLCBgd2lkdGggKiA0YCBieXRlcyBwZXIgcm93XG4gICAqL1xuICBnZXRUZXh0dXJlUGl4ZWxEYXRhKFxuICAgIHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXIsXG4gICAgZnJhbWVCdWZmZXJVaWQ6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIGNvbG9yQXR0YWNobWVudEluZGV4OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlUmVhZGJhY2suZ2V0VGV4dHVyZVBpeGVsRGF0YShcbiAgICAgIHRleHR1cmVIYW5kbGUsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZyYW1lQnVmZmVyVWlkLFxuICAgICAgY29sb3JBdHRhY2htZW50SW5kZXhcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHBpeGVsIGRhdGEgZGlyZWN0bHkgZnJvbSBhIDJEIHRleHR1cmUgKHN5bmNocm9ub3VzIHZlcnNpb24pLlxuICAgKiBOb3RlOiBXZWJHUFUgZG9lcyBub3Qgc3VwcG9ydCBzeW5jaHJvbm91cyB0ZXh0dXJlIHJlYWRiYWNrLlxuICAgKiBUaGlzIG1ldGhvZCB0aHJvd3MgYW4gZXJyb3IgLSB1c2UgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyBpbnN0ZWFkLlxuICAgKi9cbiAgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmUoXG4gICAgX3RleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIF94OiBudW1iZXIsXG4gICAgX3k6IG51bWJlcixcbiAgICBfd2lkdGg6IG51bWJlcixcbiAgICBfaGVpZ2h0OiBudW1iZXJcbiAgKTogVWludDhBcnJheSB7XG4gICAgdGhyb3cgbmV3IEVycm9yKCdXZWJHUFUgZG9lcyBub3Qgc3VwcG9ydCBzeW5jaHJvbm91cyB0ZXh0dXJlIHJlYWRiYWNrLiBVc2UgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyBpbnN0ZWFkLicpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIGEgcmVnaW9uIG9mIG1pcCBsZXZlbCAwIG9mIGEgMkQgdGV4dHVyZSBhcyBSR0JBOC5cbiAgICogVGhlIHRleGVscyBhcmUgY29waWVkIHRocm91Z2ggYSBkcmF3LCBzbyB0aGUgdGV4dHVyZSBkb2VzIG5vdCBuZWVkIENPUFlfU1JDIHVzYWdlIGFuZCBhbnkgY29sb3IgZm9ybWF0IGNhbiBiZVxuICAgKiByZWFkOyBmbG9hdGluZy1wb2ludCB2YWx1ZXMgYXJlIGNsYW1wZWQgdG8gWzAsIDFdLiBUZXhlbHMgb3V0c2lkZSB0aGUgdGV4dHVyZSBhcmUgcmV0dXJuZWQgYXMgemVyby5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHRleHR1cmUgdG8gcmVhZCBmcm9tXG4gICAqIEBwYXJhbSB4IC0gWCBvZmZzZXQgb2YgdGhlIHJlZ2lvbiwgaW4gdGV4ZWxzIGZyb20gdGhlIGxlZnRcbiAgICogQHBhcmFtIHkgLSBZIG9mZnNldCBvZiB0aGUgcmVnaW9uLCBpbiB0ZXhlbHMgZnJvbSB0aGUgZmlyc3Qgcm93XG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcmV0dXJucyBQcm9taXNlIHJlc29sdmluZyB0byB0aGUgcGl4ZWwgZGF0YSwgYHdpZHRoICogNGAgYnl0ZXMgcGVyIHJvd1xuICAgKi9cbiAgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyhcbiAgICB0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICB4OiBudW1iZXIsXG4gICAgeTogbnVtYmVyLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlUmVhZGJhY2suZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyh0ZXh0dXJlSGFuZGxlLCB4LCB5LCB3aWR0aCwgaGVpZ2h0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBwaXhlbCBkYXRhIGZyb20gYSBzcGVjaWZpYyBmYWNlIG9mIGEgY3ViZSB0ZXh0dXJlLlxuICAgKiBVc2VzIGEgc2hhZGVyLWJhc2VkIGFwcHJvYWNoIHRvIHNhbXBsZSB0aGUgY3ViZW1hcCBhbmQgcmVuZGVyIHRvIGEgMkQgdGV4dHVyZSxcbiAgICogdGhlbiBjb3BpZXMgdGhlIHJlc3VsdCB0byBhIGJ1ZmZlciBmb3IgQ1BVIGFjY2Vzcy5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGN1YmUgdGV4dHVyZVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgZmFjZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gZmFjZUluZGV4IC0gSW5kZXggb2YgdGhlIGN1YmUgZmFjZSAoMD0rWCwgMT0tWCwgMj0rWSwgMz0tWSwgND0rWiwgNT0tWilcbiAgICogQHJldHVybnMgUHJvbWlzZSByZXNvbHZpbmcgdG8gdGhlIHBpeGVsIGRhdGEgYXMgYSBVaW50OEFycmF5IChSR0JBIGZvcm1hdClcbiAgICovXG4gIGdldEN1YmVUZXh0dXJlUGl4ZWxEYXRhKFxuICAgIHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXIsXG4gICAgZmFjZUluZGV4OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgcmV0dXJuIHRoaXMuX19jdWJlVGV4dHVyZXMuZ2V0Q3ViZVRleHR1cmVQaXhlbERhdGEodGV4dHVyZUhhbmRsZSwgd2lkdGgsIGhlaWdodCwgZmFjZUluZGV4KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgbWlwbWFwcyBmb3IgYSB0ZXh0dXJlIHVzaW5nIHJlbmRlciBwYXNzZXMgKGluY2x1ZGluZyBDdWJlTWFwIHN1cHBvcnQpLlxuICAgKiBUaGlzIGlzIGFuIG9wdGltaXplZCBtZXRob2QgYWRhcHRlZCBmcm9tIFdlYkdQVSBiZXN0IHByYWN0aWNlcyB0aGF0IHVzZXNcbiAgICogYSBjdXN0b20gc2hhZGVyIHRvIGdlbmVyYXRlIGVhY2ggbWlwbWFwIGxldmVsIGZyb20gdGhlIHByZXZpb3VzIG9uZS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogQWRhcHRlZCBmcm9tOiBodHRwczovL3RvamkuZGV2L3dlYmdwdS1iZXN0LXByYWN0aWNlcy9pbWctdGV4dHVyZXMjZ2VuZXJhdGluZy1taXBtYXBzXG4gICAqXG4gICAqIFRoZSBsZXZlbHMgYW5kIHRoZSBmb3JtYXQgYXJlIHRha2VuIGZyb20gdGhlIHRleHR1cmUsIHNvIGEgc2luZ2xlLWxldmVsIHRleHR1cmUgaXMgbGVmdCB1bmNoYW5nZWQuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlIC0gVGhlIEdQVSB0ZXh0dXJlIHRvIGdlbmVyYXRlIG1pcG1hcHMgZm9yXG4gICAqIEBwYXJhbSBfdGV4dHVyZURlc2NyaXB0b3IgLSBVbnVzZWQ7IGtlcHQgZm9yIGNvbXBhdGliaWxpdHkuIFRoZSBsZXZlbCBjb3VudCBhbmQgdGhlIGZvcm1hdCBjb21lIGZyb20gdGhlIHRleHR1cmVcbiAgICovXG4gIGdlbmVyYXRlTWlwbWFwcyh0ZXh0dXJlOiBHUFVUZXh0dXJlLCBfdGV4dHVyZURlc2NyaXB0b3I/OiBHUFVUZXh0dXJlRGVzY3JpcHRvcikge1xuICAgIHRoaXMuX190ZXh0dXJlcy5nZW5lcmF0ZU1pcG1hcHModGV4dHVyZSwgX3RleHR1cmVEZXNjcmlwdG9yKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgdGV4dHVyZSBzYW1wbGVyIHdpdGggdGhlIHNwZWNpZmllZCBmaWx0ZXJpbmcgYW5kIHdyYXBwaW5nIHBhcmFtZXRlcnMuXG4gICAqIFRoZSBzYW1wbGVyIGRlZmluZXMgaG93IHRleHR1cmVzIGFyZSBmaWx0ZXJlZCBhbmQgd3JhcHBlZCB3aGVuIGFjY2Vzc2VkIGluIHNoYWRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGhlIHNhbXBsZXJcbiAgICogQHBhcmFtIHBhcmFtcy5tYWdGaWx0ZXIgLSBNYWduaWZpY2F0aW9uIGZpbHRlciBtb2RlXG4gICAqIEBwYXJhbSBwYXJhbXMubWluRmlsdGVyIC0gTWluaWZpY2F0aW9uIGZpbHRlciBtb2RlXG4gICAqIEBwYXJhbSBwYXJhbXMud3JhcFMgLSBXcmFwcGluZyBtb2RlIGZvciBTIChVKSB0ZXh0dXJlIGNvb3JkaW5hdGVcbiAgICogQHBhcmFtIHBhcmFtcy53cmFwVCAtIFdyYXBwaW5nIG1vZGUgZm9yIFQgKFYpIHRleHR1cmUgY29vcmRpbmF0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLndyYXBSIC0gV3JhcHBpbmcgbW9kZSBmb3IgUiAoVykgdGV4dHVyZSBjb29yZGluYXRlXG4gICAqIEBwYXJhbSBwYXJhbXMuYW5pc290cm9weSAtIFdoZXRoZXIgdG8gZW5hYmxlIGFuaXNvdHJvcGljIGZpbHRlcmluZ1xuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgc2FtcGxlciByZXNvdXJjZVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVNhbXBsZXIoe1xuICAgIG1hZ0ZpbHRlcixcbiAgICBtaW5GaWx0ZXIsXG4gICAgd3JhcFMsXG4gICAgd3JhcFQsXG4gICAgd3JhcFIsXG4gICAgYW5pc290cm9weSxcbiAgfToge1xuICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIHdyYXBSOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBhbmlzb3Ryb3B5OiBib29sZWFuO1xuICB9KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVNhbXBsZXIoeyBtYWdGaWx0ZXIsIG1pbkZpbHRlciwgd3JhcFMsIHdyYXBULCB3cmFwUiwgYW5pc290cm9weSB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgV2ViR1BVIHZlcnRleCBidWZmZXIgZnJvbSBhbiBhY2Nlc3NvciBjb250YWluaW5nIHZlcnRleCBkYXRhLlxuICAgKiBUaGUgYnVmZmVyIGlzIGNyZWF0ZWQgd2l0aCB0aGUgYXBwcm9wcmlhdGUgc2l6ZSBhbmQgdGhlIGRhdGEgaXMgdXBsb2FkZWQgaW1tZWRpYXRlbHkuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIEFjY2Vzc29yIGNvbnRhaW5pbmcgdGhlIHZlcnRleCBkYXRhIHRvIHVwbG9hZFxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgdmVydGV4IGJ1ZmZlclxuICAgKi9cbiAgcHVibGljIGNyZWF0ZVZlcnRleEJ1ZmZlcihhY2Nlc3NvcjogQWNjZXNzb3IpOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLmNyZWF0ZVZlcnRleEJ1ZmZlcihhY2Nlc3Nvcik7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIFdlYkdQVSB2ZXJ0ZXggYnVmZmVyIGZyb20gYSB0eXBlZCBhcnJheS5cbiAgICogVGhpcyBpcyBhIG1vcmUgZGlyZWN0IG1ldGhvZCB3aGVuIHlvdSBoYXZlIHJhdyB0eXBlZCBhcnJheSBkYXRhLlxuICAgKlxuICAgKiBAcGFyYW0gdHlwZWRBcnJheSAtIFRoZSB0eXBlZCBhcnJheSBjb250YWluaW5nIHZlcnRleCBkYXRhXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCB2ZXJ0ZXggYnVmZmVyIHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhCdWZmZXJGcm9tVHlwZWRBcnJheSh0eXBlZEFycmF5OiBUeXBlZEFycmF5KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy5jcmVhdGVWZXJ0ZXhCdWZmZXJGcm9tVHlwZWRBcnJheSh0eXBlZEFycmF5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWZXJ0ZXggZm9ybWF0cyB0aGF0IG5vcm1hbGl6ZSBpbnRlZ2VyIGRhdGEgdG8gZmxvYXRzIGluc2lkZSB0aGUgR1BVLlxuICAgKiBXZWJHUFUgb25seSBwcm92aWRlcyB0aGVzZSBmb3JtYXRzIGZvciB0d28gb3IgZm91ciBjb21wb25lbnRzLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgX19ub3JtYWxpemVkVmVydGV4Rm9ybWF0cyA9IG5ldyBTZXQ8c3RyaW5nPihbXG4gICAgJ3Vub3JtOHgyJyxcbiAgICAndW5vcm04eDQnLFxuICAgICdzbm9ybTh4MicsXG4gICAgJ3Nub3JtOHg0JyxcbiAgICAndW5vcm0xNngyJyxcbiAgICAndW5vcm0xNng0JyxcbiAgICAnc25vcm0xNngyJyxcbiAgICAnc25vcm0xNng0JyxcbiAgXSk7XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIFdlYkdQVSB2ZXJ0ZXggZm9ybWF0IGZvciBhbiBhdHRyaWJ1dGUgYWNjZXNzb3IuXG4gICAqIEFuIGFjY2Vzc29yIHdpdGggdGhlIG5vcm1hbGl6ZWQgZmxhZyB1c2VzIGEgdW5vcm0vc25vcm0gZm9ybWF0IHNvIHRoYXQgdGhlIEdQVSBjb252ZXJ0c1xuICAgKiBpdHMgaW50ZWdlciBkYXRhIHRvIHRoZSBbMCwgMV0gLyBbLTEsIDFdIHJhbmdlIGJlZm9yZSB0aGUgdmVydGV4IHNoYWRlciByZWFkcyBpdC5cbiAgICpcbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gQWNjZXNzb3Igb2YgdGhlIHZlcnRleCBhdHRyaWJ1dGVcbiAgICogQHJldHVybnMgVGhlIHZlcnRleCBmb3JtYXQgdG8gZGVjbGFyZSBpbiB0aGUgcGlwZWxpbmUgbGF5b3V0XG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dldFZlcnRleEZvcm1hdChhY2Nlc3NvcjogQWNjZXNzb3IpOiBHUFVWZXJ0ZXhGb3JtYXQge1xuICAgIGNvbnN0IGNvbXBvbmVudFR5cGUgPSBhY2Nlc3Nvci5jb21wb25lbnRUeXBlO1xuICAgIGNvbnN0IGNvbXBvc2l0aW9uVHlwZSA9IGFjY2Vzc29yLmNvbXBvc2l0aW9uVHlwZTtcbiAgICBpZiAoYWNjZXNzb3Iubm9ybWFsaXplZCkge1xuICAgICAgbGV0IHByZWZpeCA9ICcnO1xuICAgICAgaWYgKGNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlKSB7XG4gICAgICAgIHByZWZpeCA9ICd1bm9ybTgnO1xuICAgICAgfSBlbHNlIGlmIChjb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkJ5dGUpIHtcbiAgICAgICAgcHJlZml4ID0gJ3Nub3JtOCc7XG4gICAgICB9IGVsc2UgaWYgKGNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRTaG9ydCkge1xuICAgICAgICBwcmVmaXggPSAndW5vcm0xNic7XG4gICAgICB9IGVsc2UgaWYgKGNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuU2hvcnQpIHtcbiAgICAgICAgcHJlZml4ID0gJ3Nub3JtMTYnO1xuICAgICAgfVxuICAgICAgY29uc3Qgbm9ybWFsaXplZEZvcm1hdCA9IHByZWZpeCArIGNvbXBvc2l0aW9uVHlwZS53ZWJncHU7XG4gICAgICBpZiAocHJlZml4ICE9PSAnJyAmJiBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX19ub3JtYWxpemVkVmVydGV4Rm9ybWF0cy5oYXMobm9ybWFsaXplZEZvcm1hdCkpIHtcbiAgICAgICAgcmV0dXJuIG5vcm1hbGl6ZWRGb3JtYXQgYXMgR1BVVmVydGV4Rm9ybWF0O1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gKGNvbXBvbmVudFR5cGUud2ViZ3B1ICsgY29tcG9zaXRpb25UeXBlLndlYmdwdSkgYXMgR1BVVmVydGV4Rm9ybWF0O1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBXZWJHUFUgaW5kZXggYnVmZmVyIGZyb20gYW4gYWNjZXNzb3IgY29udGFpbmluZyBpbmRleCBkYXRhLlxuICAgKiBBdXRvbWF0aWNhbGx5IGNvbnZlcnRzIFVuc2lnbmVkQnl0ZSBpbmRpY2VzIHRvIFVuc2lnbmVkU2hvcnQgc2luY2UgV2ViR1BVXG4gICAqIGRvZXNuJ3Qgc3VwcG9ydCA4LWJpdCBpbmRleCBidWZmZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBBY2Nlc3NvciBjb250YWluaW5nIHRoZSBpbmRleCBkYXRhIHRvIHVwbG9hZFxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgaW5kZXggYnVmZmVyIHJlc291cmNlXG4gICAqL1xuICBwdWJsaWMgY3JlYXRlSW5kZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy5jcmVhdGVJbmRleEJ1ZmZlcihhY2Nlc3Nvcik7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgYnVmZmVyIHJhbmdlIG9mIGEgdmVydGV4IG9yIGluZGV4IGJ1ZmZlciBoYW5kbGUuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldFZlcnRleEJ1ZmZlclJhbmdlKHJlc291cmNlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdwdUJ1ZmZlclJhbmdlIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuX2dldFZlcnRleEJ1ZmZlclJhbmdlKHJlc291cmNlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBkYXRhIGluIGFuIGV4aXN0aW5nIHZlcnRleCBidWZmZXIgd2l0aCBuZXcgZGF0YSBmcm9tIGFuIGFjY2Vzc29yLlxuICAgKiBUaGUgZGF0YSBtdXN0IG5vdCBiZSBsYXJnZXIgdGhhbiB0aGUgZGF0YSB0aGUgYnVmZmVyIHdhcyBjcmVhdGVkIHdpdGguXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIEFjY2Vzc29yIGNvbnRhaW5pbmcgdGhlIG5ldyB2ZXJ0ZXggZGF0YVxuICAgKiBAcGFyYW0gcmVzb3VyY2VIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGV4aXN0aW5nIHZlcnRleCBidWZmZXIgdG8gdXBkYXRlXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgdGhlIHZlcnRleCBidWZmZXIgaXMgbm90IGZvdW5kXG4gICAqL1xuICB1cGRhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yLCByZXNvdXJjZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fdmVydGV4QnVmZmVycy51cGRhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3IsIHJlc291cmNlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBkYXRhIGluIGFuIGV4aXN0aW5nIGluZGV4IGJ1ZmZlciB3aXRoIG5ldyBkYXRhIGZyb20gYW4gYWNjZXNzb3IuXG4gICAqIEF1dG9tYXRpY2FsbHkgaGFuZGxlcyBjb252ZXJzaW9uIG9mIFVuc2lnbmVkQnl0ZSBpbmRpY2VzIHRvIFVuc2lnbmVkU2hvcnQgaWYgbmVlZGVkLlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBBY2Nlc3NvciBjb250YWluaW5nIHRoZSBuZXcgaW5kZXggZGF0YVxuICAgKiBAcGFyYW0gcmVzb3VyY2VIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGV4aXN0aW5nIGluZGV4IGJ1ZmZlciB0byB1cGRhdGVcbiAgICogQHRocm93cyBFcnJvciBpZiB0aGUgaW5kZXggYnVmZmVyIGlzIG5vdCBmb3VuZFxuICAgKi9cbiAgdXBkYXRlSW5kZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yLCByZXNvdXJjZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fdmVydGV4QnVmZmVycy51cGRhdGVJbmRleEJ1ZmZlcihhY2Nlc3NvciwgcmVzb3VyY2VIYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgYSB2ZXJ0ZXggYnVmZmVyIGFuZCByZWxlYXNlcyBpdHMgcmFuZ2Ugb2YgdGhlIHZlcnRleCBidWZmZXIgYXJlbmEuXG4gICAqXG4gICAqIEBwYXJhbSByZXNvdXJjZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgdmVydGV4IGJ1ZmZlciB0byBkZWxldGVcbiAgICogQHRocm93cyBFcnJvciBpZiB0aGUgdmVydGV4IGJ1ZmZlciBpcyBub3QgZm91bmRcbiAgICovXG4gIGRlbGV0ZVZlcnRleEJ1ZmZlcihyZXNvdXJjZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fdmVydGV4QnVmZmVycy5kZWxldGVWZXJ0ZXhCdWZmZXIocmVzb3VyY2VIYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgdmVydGV4IGFuZCBpbmRleCBidWZmZXJzIGZvciBhIHByaW1pdGl2ZSBhbmQgcmV0dXJucyB0aGVpciBoYW5kbGVzLlxuICAgKiBUaGlzIG1ldGhvZCBwcm9jZXNzZXMgYWxsIHZlcnRleCBhdHRyaWJ1dGVzIGFuZCBjcmVhdGVzIGFwcHJvcHJpYXRlIGJ1ZmZlcnNcbiAgICogd2hpbGUgdHJhY2tpbmcgd2hpY2ggYXR0cmlidXRlcyBhcmUgcHJlc2VudC5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgY29udGFpbmluZyB2ZXJ0ZXggYW5kIGluZGV4IGRhdGFcbiAgICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgYnVmZmVyIGhhbmRsZXMgYW5kIGF0dHJpYnV0ZSBmbGFnc1xuICAgKi9cbiAgY3JlYXRlVmVydGV4QnVmZmVyQW5kSW5kZXhCdWZmZXIocHJpbWl0aXZlOiBQcmltaXRpdmUpOiBWZXJ0ZXhIYW5kbGVzIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuY3JlYXRlVmVydGV4QnVmZmVyQW5kSW5kZXhCdWZmZXIocHJpbWl0aXZlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSB2ZXJ0ZXggYW5kIGluZGV4IGJ1ZmZlcnMgZm9yIGEgcHJpbWl0aXZlIHdpdGggbmV3IGRhdGEuXG4gICAqIFRoaXMgbWV0aG9kIHVwZGF0ZXMgYWxsIGV4aXN0aW5nIGJ1ZmZlcnMgd2l0aCBmcmVzaCBkYXRhIGZyb20gdGhlIHByaW1pdGl2ZS5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgY29udGFpbmluZyB0aGUgdXBkYXRlZCB2ZXJ0ZXggYW5kIGluZGV4IGRhdGFcbiAgICogQHBhcmFtIHZlcnRleEhhbmRsZXMgLSBPYmplY3QgY29udGFpbmluZyB0aGUgaGFuZGxlcyB0byB0aGUgYnVmZmVycyB0byB1cGRhdGVcbiAgICovXG4gIHVwZGF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyKHByaW1pdGl2ZTogUHJpbWl0aXZlLCB2ZXJ0ZXhIYW5kbGVzOiBWZXJ0ZXhIYW5kbGVzKSB7XG4gICAgdGhpcy5fX3ZlcnRleEJ1ZmZlcnMudXBkYXRlVmVydGV4QnVmZmVyQW5kSW5kZXhCdWZmZXIocHJpbWl0aXZlLCB2ZXJ0ZXhIYW5kbGVzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIGFsbCB2ZXJ0ZXggZGF0YSByZXNvdXJjZXMgKHZlcnRleCBhbmQgaW5kZXggYnVmZmVycykgYXNzb2NpYXRlZCB3aXRoIHZlcnRleCBoYW5kbGVzLlxuICAgKiBUaGlzIG1ldGhvZCBkZXN0cm95cyBib3RoIHZlcnRleCBidWZmZXJzIGFuZCBpbmRleCBidWZmZXJzIHRvIGZyZWUgR1BVIG1lbW9yeS5cbiAgICpcbiAgICogQHBhcmFtIHZlcnRleEhhbmRsZXMgLSBPYmplY3QgY29udGFpbmluZyBoYW5kbGVzIHRvIHRoZSB2ZXJ0ZXggZGF0YSByZXNvdXJjZXMgdG8gZGVsZXRlXG4gICAqL1xuICBkZWxldGVWZXJ0ZXhEYXRhUmVzb3VyY2VzKHZlcnRleEhhbmRsZXM6IFZlcnRleEhhbmRsZXMpIHtcbiAgICB0aGlzLl9fdmVydGV4QnVmZmVycy5kZWxldGVWZXJ0ZXhEYXRhUmVzb3VyY2VzKHZlcnRleEhhbmRsZXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbmZpZ3VyZXMgdmVydGV4IGRhdGEgbGF5b3V0IGZvciB0aGUgcmVuZGVyaW5nIHBpcGVsaW5lLlxuICAgKiBUaGlzIG1ldGhvZCBzZXRzIHVwIHZlcnRleCBidWZmZXIgbGF5b3V0cyBpbmNsdWRpbmcgYm90aCBwZXItdmVydGV4IGFuZCBwZXItaW5zdGFuY2UgZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIGJ1ZmZlckhhbmRsZXMgLSBPYmplY3QgY29udGFpbmluZyB2ZXJ0ZXggYXJyYXkgb2JqZWN0LCBpbmRleCBidWZmZXIsIGFuZCB2ZXJ0ZXggYnVmZmVyIGhhbmRsZXNcbiAgICogQHBhcmFtIGJ1ZmZlckhhbmRsZXMudmJvSGFuZGxlcyAtIEFycmF5IG9mIHZlcnRleCBidWZmZXIgaGFuZGxlc1xuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBjb250YWluaW5nIHZlcnRleCBhdHRyaWJ1dGUgaW5mb3JtYXRpb25cbiAgICovXG4gIHNldFZlcnRleERhdGFUb1BpcGVsaW5lKFxuICAgIHtcbiAgICAgIHZib0hhbmRsZXMsXG4gICAgfToge1xuICAgICAgdmJvSGFuZGxlczogQXJyYXk8V2ViR1BVUmVzb3VyY2VIYW5kbGU+O1xuICAgIH0sXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmVcbiAgKSB7XG4gICAgdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuc2V0VmVydGV4RGF0YVRvUGlwZWxpbmUoeyB2Ym9IYW5kbGVzIH0sIHByaW1pdGl2ZSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBzaGFkZXIgbW9kdWxlcyAodmVydGV4IGFuZCBmcmFnbWVudCkgZnJvbSBzaGFkZXIgc291cmNlIGNvZGUuXG4gICAqIFRoaXMgbWV0aG9kIGNvbXBpbGVzIGJvdGggdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXJzIGFuZCByZXR1cm5zIHRoZWlyIGhhbmRsZXMuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3Igc2hhZGVyIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZSBmb3IgbG9nZ2luZ1xuICAgKiBAcGFyYW0gcGFyYW1zLm1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRoYXQgd2lsbCB1c2UgdGhlc2Ugc2hhZGVyc1xuICAgKiBAcGFyYW0gcGFyYW1zLnZlcnRleFNoYWRlclN0ciAtIFdHU0wgdmVydGV4IHNoYWRlciBzb3VyY2UgY29kZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZyYWdtZW50U2hhZGVyU3RyIC0gV0dTTCBmcmFnbWVudCBzaGFkZXIgc291cmNlIGNvZGVcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBzaGFkZXIgcHJvZ3JhbSBjb250YWluaW5nIGJvdGggbW9kdWxlc1xuICAgKi9cbiAgY3JlYXRlU2hhZGVyUHJvZ3JhbSh7XG4gICAgY29uZmlnLFxuICAgIGVuZ2luZSxcbiAgICBtYXRlcmlhbCxcbiAgICB2ZXJ0ZXhTaGFkZXJTdHIsXG4gICAgZnJhZ21lbnRTaGFkZXJTdHIsXG4gIH06IHtcbiAgICBjb25maWc6IENvbmZpZztcbiAgICBlbmdpbmU6IEVuZ2luZTtcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWw7XG4gICAgdmVydGV4U2hhZGVyU3RyOiBzdHJpbmc7XG4gICAgZnJhZ21lbnRTaGFkZXJTdHI6IHN0cmluZztcbiAgfSkge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyUGlwZWxpbmVzLmNyZWF0ZVNoYWRlclByb2dyYW0oeyBjb25maWcsIGVuZ2luZSwgbWF0ZXJpYWwsIHZlcnRleFNoYWRlclN0ciwgZnJhZ21lbnRTaGFkZXJTdHIgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ2xlYXJzIHRoZSBmcmFtZWJ1ZmZlciB3aXRoIHRoZSBzcGVjaWZpZWQgY2xlYXIgdmFsdWVzLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBleGVjdXRlZCB3aGVuIHRoZSByZW5kZXIgcGFzcyBoYXMgbm8gZW50aXRpZXMgdG8gcmVuZGVyLFxuICAgKiBidXQgc3RpbGwgbmVlZHMgdG8gcGVyZm9ybSBjbGVhciBvcGVyYXRpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb250YWluaW5nIGNsZWFyIHNldHRpbmdzIGFuZCB0YXJnZXQgZnJhbWVidWZmZXJcbiAgICovXG4gIGNsZWFyRnJhbWVCdWZmZXIoZW5naW5lOiBFbmdpbmUsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IG51bWJlcikge1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcnMuY2xlYXJGcmFtZUJ1ZmZlcihlbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGVzIGEgZHJhdyBjYWxsIGZvciByZW5kZXJpbmcgYSBwcmltaXRpdmUgd2l0aCB0aGUgc3BlY2lmaWVkIG1hdGVyaWFsIGFuZCByZW5kZXIgcGFzcy5cbiAgICogVGhpcyBpcyB0aGUgY29yZSByZW5kZXJpbmcgbWV0aG9kIHRoYXQgc2V0cyB1cCB0aGUgcmVuZGVyIHBpcGVsaW5lLCBiaW5kIGdyb3VwcyxcbiAgICogYW5kIGV4ZWN1dGVzIHRoZSBhY3R1YWwgR1BVIGRyYXcgY29tbWFuZHMuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgZ2VvbWV0cmljIHByaW1pdGl2ZSB0byByZW5kZXIgKHZlcnRpY2VzLCBpbmRpY2VzLCBhdHRyaWJ1dGVzKVxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgY29udGFpbmluZyBzaGFkZXJzIGFuZCByZW5kZXJpbmcgcHJvcGVydGllc1xuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBkZWZpbmluZyByZW5kZXIgdGFyZ2V0cyBhbmQgY2xlYXIgb3BlcmF0aW9uc1xuICAgKiBAcGFyYW0gY2FtZXJhSWQgLSBJZGVudGlmaWVyIGZvciB0aGUgY2FtZXJhIHVzZWQgZm9yIHJlbmRlcmluZ1xuICAgKiBAcGFyYW0geldyaXRlIC0gV2hldGhlciB0byBlbmFibGUgZGVwdGggd3JpdGluZyBkdXJpbmcgcmVuZGVyaW5nXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gYGRlcHRoT25seWAgZHJhd3MgdGhlIHByaW1pdGl2ZSB3aXRoIGEgZGVwdGgtb25seSBwaXBlbGluZSAodGhlIGRlcHRoIHByZXBhc3MpO1xuICAgKiBgYWxsb3dFcXVhbERlcHRoYCBsZXRzIHRoZSBjb2xvciBwYXNzIHBhc3MgdGhlIGRlcHRoIHdyaXR0ZW4gYnkgdGhlIHByZXBhc3NcbiAgICovXG4gIGRyYXcoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgY2FtZXJhSWQ6IG51bWJlcixcbiAgICB6V3JpdGU6IGJvb2xlYW4sXG4gICAgX2Rpc3BsYXlJZHg6IG51bWJlcixcbiAgICBvcHRpb25zOiB7IGRlcHRoT25seT86IGJvb2xlYW47IGFsbG93RXF1YWxEZXB0aD86IGJvb2xlYW4gfSA9IHt9XG4gICkge1xuICAgIHRoaXMuX19kcmF3LmRyYXcoZW5naW5lLCBwcmltaXRpdmUsIG1hdGVyaWFsLCByZW5kZXJQYXNzLCBjYW1lcmFJZCwgeldyaXRlLCBfZGlzcGxheUlkeCwgb3B0aW9ucyk7XG4gIH1cblxuICAvKipcbiAgICogTm90aWZpZXMgdGhlIEdQVSBjdWxsaW5nIHRoYXQgdGhlIEdQVSBpbnN0YW5jZSBkYXRhICh0cmFuc2Zvcm1zLCB2aXNpYmlsaXR5LCBjYW1lcmFzKSB3YXMgdXBsb2FkZWQsIHNvIHRoZVxuICAgKiBjdWxsaW5nIHJ1bnMgYWdhaW4gaW4gdGhpcyBmcmFtZS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfbWFya0dwdUN1bGxpbmdJbnB1dHNEaXJ0eSgpIHtcbiAgICB0aGlzLl9fZ3B1Q3VsbGluZz8ubWFya0lucHV0c0RpcnR5KCk7XG4gIH1cblxuICAvKipcbiAgICogVGhlIEdQVSBjdWxsaW5nIG9mIHRoZSBpbnN0YW5jZXMsIGlmIGl0IHdhcyBjcmVhdGVkIChmb3IgdGVzdHMgYW5kIHN0YXRpc3RpY3MpLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9nZXRHcHVDdWxsaW5nKCk6IFdlYkdwdUdwdUN1bGxpbmcgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fZ3B1Q3VsbGluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWxlYXNlcyB0aGUgR1BVIGN1bGxpbmcgcmVzb3VyY2VzLiBUaGUgcmVuZGVyIGJ1bmRsZXMgcmVjb3JkaW5nIGN1bGxlZCBkcmF3cyBhcmUgZHJvcHBlZCB3aXRoIHRoZW0uXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2Rlc3Ryb3lHcHVDdWxsaW5nKCkge1xuICAgIGlmICh0aGlzLl9fZ3B1Q3VsbGluZyA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gICAgdGhpcy5fX2dwdUN1bGxpbmcuZGVzdHJveSgpO1xuICAgIHRoaXMuX19ncHVDdWxsaW5nID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgZ2V0RWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcmVuZGVyUGFzcz86IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeCA9IDBcbiAgKTogeyBjb2xvckZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQ7IGRlcHRoRm9ybWF0PzogR1BVVGV4dHVyZUZvcm1hdCB9IHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVycy5nZXRFZmZla3NlZXJSZW5kZXJQYXNzT3B0aW9ucyhlbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuICB9XG5cbiAgZ2V0T3JDcmVhdGVSZW5kZXJQYXNzRW5jb2RlckZvckVmZmVrc2VlckV4dGVybmFsUmVuZGVyaW5nKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeDogbnVtYmVyXG4gICk6IEdQVVJlbmRlclBhc3NFbmNvZGVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVycy5nZXRPckNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyRXh0ZXJuYWxSZW5kZXJpbmcoXG4gICAgICBlbmdpbmUsXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgZGlzcGxheUlkeFxuICAgICk7XG4gIH1cblxuICBjcmVhdGVSZW5kZXJCdW5kbGVFbmNvZGVyKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiBudW1iZXIpIHtcbiAgICB0aGlzLl9fcmVuZGVyQnVuZGxlcy5jcmVhdGVSZW5kZXJCdW5kbGVFbmNvZGVyKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgR1BVIHRpbWVyLCBjcmVhdGluZyBpdCBvbiBmaXJzdCB1c2UuXG4gICAqIEBpbnRlcm5hbCBVc2UgRW5naW5lLmdwdVRpbWVyRW5hYmxlZCBhbmQgRW5naW5lLmdwdVRpbWVNaWxsaXNlY29uZHMgaW5zdGVhZC5cbiAgICovXG4gIF9nZXRHcHVUaW1lcigpOiBXZWJHcHVHcHVUaW1lciB7XG4gICAgcmV0dXJuIHRoaXMuX19mcmFtZS5nZXRPckNyZWF0ZUdwdVRpbWVyKCk7XG4gIH1cblxuICAvKipcbiAgICogRHJvcHMgZXZlcnkgY2FjaGVkIHJlbmRlciBidW5kbGUuIFRoZSBHUFUgY3VsbGluZyBhbGxvY2F0aW9ucyBvZiB0aGUgZHJvcHBlZCBidW5kbGVzIGFyZSByZWxlYXNlZCBhZnRlciB0aGVcbiAgICogZnJhbWUgKGEgZHJvcHBlZCBidW5kbGUgbWF5IGFscmVhZHkgaGF2ZSBiZWVuIGV4ZWN1dGVkIGluIGl0KS5cbiAgICovXG4gIHByaXZhdGUgX19mbHVzaFJlbmRlclBhc3NXb3JrKCkge1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcnMuZmx1c2hSZW5kZXJQYXNzV29yaygpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKSB7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZXMuY2xlYXJDYWNoZSgpO1xuICAgIHRoaXMuX19ncHVDdWxsaW5nPy5yZXRpcmVBbGxCdW5kbGVzKCk7XG4gIH1cblxuICBwcml2YXRlIF9fdG9DbGVhclJlbmRlckJ1bmRsZXMoZW5naW5lOiBFbmdpbmUpIHtcbiAgICAvLyBUaGUgZHJhd3MgYXJlIHJlY29yZGVkIGRpZmZlcmVudGx5IHdpdGggYW5kIHdpdGhvdXQgR1BVIGN1bGxpbmcgKHNlZSBkcmF3KCkpLCBhbmQgdGhlIENQVSBjdWxsaW5nIHJlc3VsdFxuICAgIC8vIHRoYXQgc2VsZWN0cyB0aGUgcmVjb3JkZWQgcHJpbWl0aXZlcyBkZXBlbmRzIG9uIGJvdGggZmxhZ3MgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5faXNHcHVDdWxsaW5nQWN0aXZlKS5cbiAgICBpZiAoXG4gICAgICB0aGlzLl9faXNHcHVDdWxsaW5nUmVzZXRQZW5kaW5nIHx8XG4gICAgICBlbmdpbmUuY29uZmlnLmlzR3B1Q3VsbGluZ0VuYWJsZWQgIT09IHRoaXMuX19sYXN0SXNHcHVDdWxsaW5nRW5hYmxlZCB8fFxuICAgICAgZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQgIT09IHRoaXMuX19sYXN0SXNDb21wdXRlU2tpbm5pbmdFbmFibGVkIHx8XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2lzRnJ1c3R1bUN1bGxpbmdFbmFibGVkICE9PSB0aGlzLl9fbGFzdElzRnJ1c3R1bUN1bGxpbmdFbmFibGVkXG4gICAgKSB7XG4gICAgICB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLndlYmdwdVJlbmRlckJ1bmRsZU1vZGUgPSBmYWxzZTtcbiAgICAgIHRoaXMuX19pc0dwdUN1bGxpbmdSZXNldFBlbmRpbmcgPSBmYWxzZTtcbiAgICAgIHRoaXMuX19sYXN0SXNHcHVDdWxsaW5nRW5hYmxlZCA9IGVuZ2luZS5jb25maWcuaXNHcHVDdWxsaW5nRW5hYmxlZDtcbiAgICAgIHRoaXMuX19sYXN0SXNDb21wdXRlU2tpbm5pbmdFbmFibGVkID0gZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQ7XG4gICAgICB0aGlzLl9fbGFzdElzRnJ1c3R1bUN1bGxpbmdFbmFibGVkID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9pc0ZydXN0dW1DdWxsaW5nRW5hYmxlZDtcbiAgICB9XG4gICAgLy8gUmVjb3JkZWQgYnVuZGxlcyBiaW5kIGdyb3VwIDAsIHdoaWNoIG11c3QgYmUgcmVidWlsdCB3aGVuIG9uZSBvZiBpdHMgYnVmZmVycyB3YXMgcmVwbGFjZWQuXG4gICAgaWYgKHRoaXMuX19iaW5kR3JvdXBzLmlzU3RvcmFnZUJpbmRHcm91cFN0YWxlKCkpIHtcbiAgICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gICAgICBlbmdpbmUuZW5naW5lU3RhdGUud2ViZ3B1UmVuZGVyQnVuZGxlTW9kZSA9IGZhbHNlO1xuICAgIH1cbiAgICBpZiAoXG4gICAgICBlbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LmJpbmRpbmdTdGF0ZVZlcnNpb24gIT09IHRoaXMuX19sYXN0QmluZGluZ1N0YXRlVmVyc2lvbiB8fFxuICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQoZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RDdXJyZW50Q2FtZXJhQ29tcG9uZW50U2lkIHx8XG4gICAgICBFbnRpdHlSZXBvc2l0b3J5LnVwZGF0ZUNvdW50ICE9PSB0aGlzLl9fbGFzdEVudGl0eVJlcG9zaXRvcnlVcGRhdGVDb3VudCB8fFxuICAgICAgUHJpbWl0aXZlLnZhcmlhbnRVcGRhdGVDb3VudCAhPT0gdGhpcy5fX2xhc3RQcmltaXRpdmVzTWF0ZXJpYWxWYXJpYW50VXBkYXRlQ291bnQgfHxcbiAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC51cGRhdGVDb3VudCAhPT0gdGhpcy5fX2xhc3RNZXNoUmVuZGVyZXJDb21wb25lbnRzVXBkYXRlQ291bnRcbiAgICApIHtcbiAgICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gICAgICBlbmdpbmUuZW5naW5lU3RhdGUud2ViZ3B1UmVuZGVyQnVuZGxlTW9kZSA9IGZhbHNlO1xuICAgICAgdGhpcy5fX2xhc3RDdXJyZW50Q2FtZXJhQ29tcG9uZW50U2lkID0gQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQoZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0QmluZGluZ1N0YXRlVmVyc2lvbiA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuYmluZGluZ1N0YXRlVmVyc2lvbjtcbiAgICAgIHRoaXMuX19sYXN0RW50aXR5UmVwb3NpdG9yeVVwZGF0ZUNvdW50ID0gRW50aXR5UmVwb3NpdG9yeS51cGRhdGVDb3VudDtcbiAgICAgIHRoaXMuX19sYXN0UHJpbWl0aXZlc01hdGVyaWFsVmFyaWFudFVwZGF0ZUNvdW50ID0gUHJpbWl0aXZlLnZhcmlhbnRVcGRhdGVDb3VudDtcbiAgICAgIHRoaXMuX19sYXN0TWVzaFJlbmRlcmVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50LnVwZGF0ZUNvdW50O1xuICAgIH1cbiAgfVxuXG4gIHJlbmRlcldpdGhSZW5kZXJCdW5kbGUoZW5naW5lOiBFbmdpbmUsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IG51bWJlcikge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyQnVuZGxlcy5yZW5kZXJXaXRoUmVuZGVyQnVuZGxlKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gIH1cblxuICByZW5kZXJXaXRoUmVuZGVyQnVuZGxlQW5kS2VlcFJlbmRlclBhc3MoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBkaXNwbGF5SWR4OiBudW1iZXJcbiAgKTogR1BVUmVuZGVyUGFzc0VuY29kZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyQnVuZGxlcy5yZW5kZXJXaXRoUmVuZGVyQnVuZGxlQW5kS2VlcFJlbmRlclBhc3MoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgfVxuXG4gIGZpbmlzaFJlbmRlckJ1bmRsZUVuY29kZXIoZW5naW5lOiBFbmdpbmUsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IG51bWJlcikge1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVzLmZpbmlzaFJlbmRlckJ1bmRsZUVuY29kZXIoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgfVxuXG4gIGZpbmlzaFJlbmRlckJ1bmRsZUVuY29kZXJBbmRLZWVwUmVuZGVyUGFzcyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHg6IG51bWJlclxuICApOiBHUFVSZW5kZXJQYXNzRW5jb2RlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZW5kZXJCdW5kbGVzLmZpbmlzaFJlbmRlckJ1bmRsZUVuY29kZXJBbmRLZWVwUmVuZGVyUGFzcyhlbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuICB9XG5cbiAgZW5kUmVuZGVyUGFzc0VuY29kZXJGb3JFeHRlcm5hbFJlbmRlcmluZygpIHtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJzLmVuZFJlbmRlclBhc3NFbmNvZGVyRm9yRXh0ZXJuYWxSZW5kZXJpbmcoKTtcbiAgfVxuXG4gIGdldE9yQ3JlYXRlUmVuZGVyUGlwZWxpbmUoXG4gICAgcmVuZGVyUGlwZWxpbmVJZDogc3RyaW5nLFxuICAgIHBpcGVsaW5lTGF5b3V0S2V5OiBzdHJpbmcsXG4gICAgcGlwZWxpbmVMYXlvdXQ6IEdQVVBpcGVsaW5lTGF5b3V0LFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIHpXcml0ZTogYm9vbGVhbixcbiAgICBvcHRpb25zOiB7IGRlcHRoT25seT86IGJvb2xlYW47IGFsbG93RXF1YWxEZXB0aD86IGJvb2xlYW4gfSA9IHt9XG4gICk6IFtHUFVSZW5kZXJQaXBlbGluZSwgYm9vbGVhbl0ge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyUGlwZWxpbmVzLmdldE9yQ3JlYXRlUmVuZGVyUGlwZWxpbmUoXG4gICAgICByZW5kZXJQaXBlbGluZUlkLFxuICAgICAgcGlwZWxpbmVMYXlvdXRLZXksXG4gICAgICBwaXBlbGluZUxheW91dCxcbiAgICAgIHByaW1pdGl2ZSxcbiAgICAgIG1hdGVyaWFsLFxuICAgICAgcmVuZGVyUGFzcyxcbiAgICAgIHpXcml0ZSxcbiAgICAgIG9wdGlvbnNcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFN1Ym1pdHMgYWxsIHJlY29yZGVkIGNvbW1hbmRzIHRvIHRoZSBHUFUgcXVldWUgYW5kIHJlc2V0cyB0aGUgY29tbWFuZCBlbmNvZGVyLlxuICAgKiBUaGlzIG1ldGhvZCBtdXN0IGJlIGNhbGxlZCB0byBleGVjdXRlIGFueSByZWNvcmRlZCByZW5kZXJpbmcgY29tbWFuZHMuXG4gICAqL1xuICBmbHVzaCgpIHtcbiAgICB0aGlzLl9fZnJhbWUuZmx1c2goKTtcbiAgfVxuXG4gIHNldENvbG9yV3JpdGVNYXNrKG1hdGVyaWFsOiBNYXRlcmlhbCk6IEdQVUNvbG9yV3JpdGVGbGFncyB7XG4gICAgcmV0dXJuIHRoaXMuX19yZW5kZXJQaXBlbGluZXMuc2V0Q29sb3JXcml0ZU1hc2sobWF0ZXJpYWwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBDdWJlIFRleHR1cmUgZnJvbSBpbWFnZSBmaWxlcy5cbiAgICogQHBhcmFtIGJhc2VVcmkgdGhlIGJhc2UgdXJpIHRvIGxvYWQgaW1hZ2VzO1xuICAgKiBAcGFyYW0gbWlwTGV2ZWxDb3VudCB0aGUgbnVtYmVyIG9mIG1pcCBsZXZlbHMgKGluY2x1ZGUgcm9vdCBsZXZlbCkuIGlmIG5vIG1pcG1hcCwgdGhlIHZhbHVlIHNob3VsZCBiZSAxO1xuICAgKiBAcmV0dXJucyB0aGUgV2ViR0xSZXNvdXJjZUhhbmRsZSBmb3IgdGhlIGdlbmVyYXRlZCBDdWJlIFRleHR1cmVcbiAgICovXG4gIGNyZWF0ZUN1YmVUZXh0dXJlRnJvbUZpbGVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGJhc2VVcmk6IHN0cmluZyxcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudCxcbiAgICBpc05hbWVQb3NOZWc6IGJvb2xlYW4sXG4gICAgaGRyaUZvcm1hdDogSGRyaUZvcm1hdEVudW1cbiAgKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jdWJlVGV4dHVyZXMuY3JlYXRlQ3ViZVRleHR1cmVGcm9tRmlsZXMoZW5naW5lLCBiYXNlVXJpLCBtaXBMZXZlbENvdW50LCBpc05hbWVQb3NOZWcsIGhkcmlGb3JtYXQpO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIEN1YmVUZXh0dXJlXG4gICAqXG4gICAqIEBwYXJhbSBtaXBMZXZlbENvdW50XG4gICAqIEBwYXJhbSBpbWFnZXNcbiAgICogQHBhcmFtIHdpZHRoXG4gICAqIEBwYXJhbSBoZWlnaHRcbiAgICogQHJldHVybnMgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBjcmVhdGVDdWJlVGV4dHVyZShcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudCxcbiAgICBpbWFnZXM6IEFycmF5PHtcbiAgICAgIHBvc1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBwb3NZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1k6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICB9PixcbiAgICB3aWR0aDogU2l6ZSxcbiAgICBoZWlnaHQ6IFNpemVcbiAgKTogW251bWJlciwgU2FtcGxlcl0ge1xuICAgIHJldHVybiB0aGlzLl9fY3ViZVRleHR1cmVzLmNyZWF0ZUN1YmVUZXh0dXJlKGVuZ2luZSwgbWlwTGV2ZWxDb3VudCwgaW1hZ2VzLCB3aWR0aCwgaGVpZ2h0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgYSBUZXh0dXJlQXJyYXlcbiAgICogQHBhcmFtIHdpZHRoXG4gICAqIEBwYXJhbSBoZWlnaHRcbiAgICogQHBhcmFtIGFycmF5TGVuZ3RoXG4gICAqIEBwYXJhbSBtaXBMZXZlbENvdW50XG4gICAqIEBwYXJhbSBpbnRlcm5hbEZvcm1hdFxuICAgKiBAcGFyYW0gZm9ybWF0XG4gICAqIEBwYXJhbSB0eXBlXG4gICAqIEByZXR1cm5zIHRleHR1cmUgaGFuZGxlXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlQXJyYXkoXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplLFxuICAgIGFycmF5TGVuZ3RoOiBTaXplLFxuICAgIG1pcExldmVsQ291bnQ6IFNpemUsXG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtLFxuICAgIF9mb3JtYXQ6IFBpeGVsRm9ybWF0RW51bSxcbiAgICBfdHlwZTogQ29tcG9uZW50VHlwZUVudW0sXG4gICAgaW1hZ2VEYXRhOiBUeXBlZEFycmF5XG4gICk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVBcnJheShcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgYXJyYXlMZW5ndGgsXG4gICAgICBtaXBMZXZlbENvdW50LFxuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICBfZm9ybWF0LFxuICAgICAgX3R5cGUsXG4gICAgICBpbWFnZURhdGFcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBzdG9yYWdlIGJ1ZmZlciBmcm9tIGEgRmxvYXQzMkFycmF5IGFuZCByZWdpc3RlcnMgaXQgYXMgYSBXZWJHUFUgcmVzb3VyY2UuXG4gICAqIFN0b3JhZ2UgYnVmZmVycyBhcmUgdXNlZCBmb3Igc3RvcmluZyBsYXJnZSBhbW91bnRzIG9mIGRhdGEgYWNjZXNzaWJsZSBmcm9tIHNoYWRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBncHVJbnN0YW5jZURhdGFCdWZmZXJzIC0gVGhlIGJ1ZmZlcnMgY29udGFpbmluZyB0aGUgZGF0YSB0byBzdG9yZVxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgc3RvcmFnZSBidWZmZXIgcmVzb3VyY2VcbiAgICovXG4gIGNyZWF0ZVN0b3JhZ2VCdWZmZXIoZ3B1SW5zdGFuY2VEYXRhQnVmZmVyczogQnVmZmVyW10pIHtcbiAgICByZXR1cm4gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmNyZWF0ZVN0b3JhZ2VCdWZmZXIoZ3B1SW5zdGFuY2VEYXRhQnVmZmVycyk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyBhbiBleGlzdGluZyBzdG9yYWdlIGJ1ZmZlciB3aXRoIG5ldyBkYXRhLlxuICAgKiBPbmx5IHVwZGF0ZXMgdGhlIHNwZWNpZmllZCBudW1iZXIgb2YgY29tcG9uZW50cyB0byBvcHRpbWl6ZSBkYXRhIHRyYW5zZmVyLlxuICAgKlxuICAgKiBAcGFyYW0gc3RvcmFnZUJ1ZmZlckhhbmRsZSAtIEhhbmRsZSB0byB0aGUgc3RvcmFnZSBidWZmZXIgdG8gdXBkYXRlXG4gICAqIEBwYXJhbSBncHVJbnN0YW5jZURhdGFCdWZmZXJzIC0gTmV3IGRhdGEgdG8gd3JpdGUgdG8gdGhlIGJ1ZmZlclxuICAgKi9cbiAgdXBkYXRlU3RvcmFnZUJ1ZmZlcihcbiAgICBzdG9yYWdlQnVmZmVySGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICBncHVJbnN0YW5jZURhdGFCdWZmZXJzOiBCdWZmZXJbXSxcbiAgICBleGNsdWRlZEJ5dGVSYW5nZXM6IHJlYWRvbmx5IFtudW1iZXIsIG51bWJlcl1bXSA9IFtdXG4gICkge1xuICAgIHRoaXMuX19zdG9yYWdlQnVmZmVycy51cGRhdGVTdG9yYWdlQnVmZmVyKHN0b3JhZ2VCdWZmZXJIYW5kbGUsIGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMsIGV4Y2x1ZGVkQnl0ZVJhbmdlcyk7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGVzIGJ5dGUgcmFuZ2VzIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSB0byB0aGUgc3RvcmFnZSBidWZmZXIuXG4gICAqXG4gICAqIEBwYXJhbSBzdG9yYWdlQnVmZmVySGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBzdG9yYWdlIGJ1ZmZlclxuICAgKiBAcGFyYW0gZ3B1SW5zdGFuY2VEYXRhQnVmZmVycyAtIFRoZSBHUFUgaW5zdGFuY2UgZGF0YSBidWZmZXJzIChsYXllcnMpXG4gICAqIEBwYXJhbSBieXRlUmFuZ2VzIC0gVGhlIHJhbmdlcyBgW3N0YXJ0LCBlbmQpYCBpbiB0aGUgY29uY2F0ZW5hdGVkIGxheWVycy4gQSByYW5nZSBtdXN0IG5vdCBzcGFuIGxheWVycy5cbiAgICovXG4gIHVwZGF0ZVN0b3JhZ2VCdWZmZXJSYW5nZXMoXG4gICAgc3RvcmFnZUJ1ZmZlckhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG4gICAgZ3B1SW5zdGFuY2VEYXRhQnVmZmVyczogQnVmZmVyW10sXG4gICAgYnl0ZVJhbmdlczogcmVhZG9ubHkgW251bWJlciwgbnVtYmVyXVtdXG4gICkge1xuICAgIHRoaXMuX19zdG9yYWdlQnVmZmVycy51cGRhdGVTdG9yYWdlQnVmZmVyUmFuZ2VzKHN0b3JhZ2VCdWZmZXJIYW5kbGUsIGdwdUluc3RhbmNlRGF0YUJ1ZmZlcnMsIGJ5dGVSYW5nZXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBzdG9yYWdlIGJ1ZmZlciBvZiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgKGJvdW5kIGF0IGdyb3VwIDAsIGJpbmRpbmcgMCBvZiB0aGUgcmVuZGVyIHBpcGVsaW5lcykuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldFN0b3JhZ2VCdWZmZXIoKTogR1BVQnVmZmVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFN0b3JhZ2VCdWZmZXIoKTtcbiAgfVxuXG4gIGRlc3Ryb3lTdG9yYWdlQnVmZmVyKHN0b3JhZ2VCdWZmZXJIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmRlc3Ryb3lTdG9yYWdlQnVmZmVyKHN0b3JhZ2VCdWZmZXJIYW5kbGUpO1xuICB9XG5cbiAgY3JlYXRlU3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIoaW5wdXRBcnJheTogRmxvYXQzMkFycmF5KSB7XG4gICAgcmV0dXJuIHRoaXMuX19zdG9yYWdlQnVmZmVycy5jcmVhdGVTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcihpbnB1dEFycmF5KTtcbiAgfVxuXG4gIGRlbGV0ZVN0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyKHN0b3JhZ2VCdWZmZXJIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmRlbGV0ZVN0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyKHN0b3JhZ2VCdWZmZXJIYW5kbGUpO1xuICB9XG5cbiAgdXBkYXRlU3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIoXG4gICAgc3RvcmFnZUJ1ZmZlckhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG4gICAgaW5wdXRBcnJheTogRmxvYXQzMkFycmF5LFxuICAgIHVwZGF0ZUNvbXBvbmVudFNpemU6IENvdW50XG4gICkge1xuICAgIHRoaXMuX19zdG9yYWdlQnVmZmVycy51cGRhdGVTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcihzdG9yYWdlQnVmZmVySGFuZGxlLCBpbnB1dEFycmF5LCB1cGRhdGVDb21wb25lbnRTaXplKTtcbiAgfVxuXG4gIGNyZWF0ZUJpbmRHcm91cExheW91dEZvckRyYXdQYXJhbWV0ZXJzKCkge1xuICAgIHRoaXMuX19kcmF3UGFyYW1ldGVycy5jcmVhdGVCaW5kR3JvdXBMYXlvdXRGb3JEcmF3UGFyYW1ldGVycygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNlbGVjdHMgdGhlIGRyYXcgcGFyYW1ldGVycyAoZ3JvdXAgMykgZm9yIHRoZSBuZXh0IGRyYXcoKS5cbiAgICpcbiAgICogVGhlIHBhcmFtZXRlcnMgYXJlIHN0b3JlZCBpbiBhbiBpbW11dGFibGUgdW5pZm9ybSBidWZmZXIgc2hhcmVkIGJ5IGV2ZXJ5IGRyYXcgd2l0aCB0aGUgc2FtZSB2YWx1ZXMsXG4gICAqIHNvIGNvbnNlY3V0aXZlIGRyYXdzIG9mIHRoZSBzYW1lIG1hdGVyaWFsIGFuZCBjYW1lcmEga2VlcCB0aGUgc2FtZSBiaW5kIGdyb3VwLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxTaWQgLSBUaGUgbWF0ZXJpYWwgU0lEXG4gICAqIEBwYXJhbSBjYW1lcmFTSUQgLSBUaGUgY2FtZXJhIGNvbXBvbmVudCBTSURcbiAgICogQHBhcmFtIGN1cnJlbnRQcmltaXRpdmVJZHggLSBUaGUgaW5kZXggb2YgdGhlIHByaW1pdGl2ZSBhbW9uZyB0aGUgcHJpbWl0aXZlcyB3aXRoIG1vcnBoIHRhcmdldHNcbiAgICogQHBhcmFtIG1vcnBoVGFyZ2V0TnVtYmVyIC0gVGhlIG51bWJlciBvZiBtb3JwaCB0YXJnZXRzIG9mIHRoZSBwcmltaXRpdmVcbiAgICogQHBhcmFtIGRlZm9ybWVkVmVydGV4T2Zmc2V0IC0gVGhlIG9mZnNldCBvZiB0aGUgcHJpbWl0aXZlIGluIHRoZSBkZWZvcm1lZCB2ZXJ0aWNlcyBvZiBpdHMgbWVzaCBpbnN0YW5jZSAoc2VlXG4gICAqICAgcHJvY2Vzc0dlb21ldHJ5KSwgZm9yIGEgZHJhdyBvZiB0aGUgdmVydGljZXMgZGVmb3JtZWQgYnkgdGhlIEdQVSBjdWxsaW5nJ3MgY29tcHV0ZSBzaGFkZXJcbiAgICovXG4gIHNldERyYXdQYXJhbWV0ZXJzKFxuICAgIG1hdGVyaWFsU2lkOiBJbmRleCxcbiAgICBjYW1lcmFTSUQ6IEluZGV4LFxuICAgIGN1cnJlbnRQcmltaXRpdmVJZHg6IEluZGV4LFxuICAgIG1vcnBoVGFyZ2V0TnVtYmVyOiBDb3VudCxcbiAgICBkZWZvcm1lZFZlcnRleE9mZnNldDogSW5kZXggPSAwXG4gICkge1xuICAgIHRoaXMuX19kcmF3UGFyYW1ldGVycy5zZXREcmF3UGFyYW1ldGVycyhcbiAgICAgIG1hdGVyaWFsU2lkLFxuICAgICAgY2FtZXJhU0lELFxuICAgICAgY3VycmVudFByaW1pdGl2ZUlkeCxcbiAgICAgIG1vcnBoVGFyZ2V0TnVtYmVyLFxuICAgICAgZGVmb3JtZWRWZXJ0ZXhPZmZzZXRcbiAgICApO1xuICB9XG5cbiAgY3JlYXRlVW5pZm9ybU1vcnBoT2Zmc2V0c0J1ZmZlcihzaXplSW5CeXRlOiBDb3VudCkge1xuICAgIHJldHVybiB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuY3JlYXRlVW5pZm9ybU1vcnBoT2Zmc2V0c0J1ZmZlcihzaXplSW5CeXRlKTtcbiAgfVxuXG4gIHVwZGF0ZVVuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIoaW5wdXRBcnJheTogVWludDMyQXJyYXksIGVsZW1lbnROdW06IENvdW50KSB7XG4gICAgdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLnVwZGF0ZVVuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIoaW5wdXRBcnJheSwgZWxlbWVudE51bSk7XG4gIH1cblxuICBjcmVhdGVVbmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyKHNpemVJbkJ5dGU6IENvdW50KSB7XG4gICAgcmV0dXJuIHRoaXMuX19zdG9yYWdlQnVmZmVycy5jcmVhdGVVbmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyKHNpemVJbkJ5dGUpO1xuICB9XG5cbiAgdXBkYXRlVW5pZm9ybU1vcnBoV2VpZ2h0c0J1ZmZlcihpbnB1dEFycmF5OiBGbG9hdDMyQXJyYXksIGVsZW1lbnROdW06IENvdW50KSB7XG4gICAgdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLnVwZGF0ZVVuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIoaW5wdXRBcnJheSwgZWxlbWVudE51bSk7XG4gIH1cblxuICBkZWxldGVVbmlmb3JtQnVmZmVyKHVuaWZvcm1CdWZmZXJIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmRlbGV0ZVVuaWZvcm1CdWZmZXIodW5pZm9ybUJ1ZmZlckhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgVGV4dHVyZVxuICAgKiBAcGFyYW0gaW1hZ2VEYXRhXG4gICAqIEBwYXJhbSBwYXJhbTFcbiAgICogQHJldHVybnNcbiAgICovXG4gIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tSFRNTEltYWdlRWxlbWVudChcbiAgICBpbWFnZURhdGE6IEhUTUxJbWFnZUVsZW1lbnQsXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gICAgfVxuICApOiBQcm9taXNlPFdlYkdQVVJlc291cmNlSGFuZGxlPiB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlRnJvbUhUTUxJbWFnZUVsZW1lbnQoaW1hZ2VEYXRhLCB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIENvbXByZXNzZWRUZXh0dXJlRnJvbUJhc2lzXG4gICAqIEBwYXJhbSBiYXNpc0ZpbGVcbiAgICogQHJldHVybnNcbiAgICovXG4gIGNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlRnJvbUJhc2lzKGJhc2lzRmlsZTogQmFzaXNGaWxlKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fY29tcHJlc3NlZFRleHR1cmVzLmNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlRnJvbUJhc2lzKGJhc2lzRmlsZSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlIGFuZCBiaW5kIGNvbXByZXNzZWQgdGV4dHVyZSBvYmplY3RcbiAgICogQHBhcmFtIHRleHR1cmVEYXRhQXJyYXkgdHJhbnNjb2RlZCB0ZXh0dXJlIGRhdGEgZm9yIGVhY2ggbWlwbWFwcyhsZXZlbHMpXG4gICAqIEBwYXJhbSBjb21wcmVzc2lvblRleHR1cmVUeXBlXG4gICAqL1xuICBjcmVhdGVDb21wcmVzc2VkVGV4dHVyZShcbiAgICB0ZXh0dXJlRGF0YUFycmF5OiBUZXh0dXJlRGF0YVtdLFxuICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGU6IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtXG4gICk6IFByb21pc2U8V2ViR1BVUmVzb3VyY2VIYW5kbGU+IHtcbiAgICByZXR1cm4gdGhpcy5fX2NvbXByZXNzZWRUZXh0dXJlcy5jcmVhdGVDb21wcmVzc2VkVGV4dHVyZSh0ZXh0dXJlRGF0YUFycmF5LCBjb21wcmVzc2lvblRleHR1cmVUeXBlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBhbGxvY2F0ZSBhIFRleHR1cmVcbiAgICogQHBhcmFtIGZvcm1hdCAtIHRoZSBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHdpZHRoIC0gdGhlIHdpZHRoIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBoZWlnaHQgLSB0aGUgaGVpZ2h0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBtaXBtYXBDb3VudCAtIHRoZSBudW1iZXIgb2YgbWlwbWFwIGxldmVsc1xuICAgKiBAcmV0dXJucyB0aGUgaGFuZGxlIG9mIHRoZSB0ZXh0dXJlXG4gICAqL1xuICBhbGxvY2F0ZVRleHR1cmUoe1xuICAgIGZvcm1hdCxcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgfToge1xuICAgIGZvcm1hdDogVGV4dHVyZUZvcm1hdEVudW07XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIG1pcExldmVsQ291bnQ6IENvdW50O1xuICB9KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuYWxsb2NhdGVUZXh0dXJlKHsgZm9ybWF0LCB3aWR0aCwgaGVpZ2h0LCBtaXBMZXZlbENvdW50IH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWQgYW4gaW1hZ2UgdG8gYSBzcGVjaWZpYyBtaXAgbGV2ZWwgb2YgYSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBtaXBMZXZlbCAtIHRoZSBtaXAgbGV2ZWwgdG8gbG9hZCB0aGUgaW1hZ2UgdG9cbiAgICogQHBhcmFtIHRleHR1cmVVaWQgLSB0aGUgaGFuZGxlIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBmb3JtYXQgLSB0aGUgZm9ybWF0IG9mIHRoZSBpbWFnZVxuICAgKiBAcGFyYW0gdHlwZSAtIHRoZSB0eXBlIG9mIHRoZSBkYXRhXG4gICAqIEBwYXJhbSB4T2Zmc2V0IC0gdGhlIHggb2Zmc2V0IG9mIGNvcHkgcmVnaW9uXG4gICAqIEBwYXJhbSB5T2Zmc2V0IC0gdGhlIHkgb2Zmc2V0IG9mIGNvcHkgcmVnaW9uXG4gICAqIEBwYXJhbSB3aWR0aCAtIHRoZSB3aWR0aCBvZiB0aGUgaW1hZ2VcbiAgICogQHBhcmFtIGhlaWdodCAtIHRoZSBoZWlnaHQgb2YgdGhlIGltYWdlXG4gICAqIEBwYXJhbSBkYXRhIC0gdGhlIHR5cGVkYXJyYXkgZGF0YSBvZiB0aGUgaW1hZ2VcbiAgICovXG4gIGFzeW5jIGxvYWRJbWFnZVRvTWlwTGV2ZWxPZlRleHR1cmUyRCh7XG4gICAgbWlwTGV2ZWwsXG4gICAgdGV4dHVyZVVpZCxcbiAgICBmb3JtYXQsXG4gICAgdHlwZSxcbiAgICB4T2Zmc2V0LFxuICAgIHlPZmZzZXQsXG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIHJvd1NpemVCeVBpeGVsLFxuICAgIGRhdGEsXG4gIH06IHtcbiAgICBtaXBMZXZlbDogSW5kZXg7XG4gICAgdGV4dHVyZVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgICBmb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtO1xuICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgIHhPZmZzZXQ6IG51bWJlcjtcbiAgICB5T2Zmc2V0OiBudW1iZXI7XG4gICAgd2lkdGg6IG51bWJlcjtcbiAgICBoZWlnaHQ6IG51bWJlcjtcbiAgICByb3dTaXplQnlQaXhlbDogbnVtYmVyO1xuICAgIGRhdGE6IFR5cGVkQXJyYXk7XG4gIH0pIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmxvYWRJbWFnZVRvTWlwTGV2ZWxPZlRleHR1cmUyRCh7XG4gICAgICBtaXBMZXZlbCxcbiAgICAgIHRleHR1cmVVaWQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgeE9mZnNldCxcbiAgICAgIHlPZmZzZXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIHJvd1NpemVCeVBpeGVsLFxuICAgICAgZGF0YSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgcmVuZGVyIHRhcmdldCB0ZXh0dXJlIHRoYXQgY2FuIGJlIHVzZWQgYXMgYSBjb2xvciBhdHRhY2htZW50IGluIGZyYW1lYnVmZmVycy5cbiAgICogVGhpcyB0ZXh0dXJlIGNhbiBiZSByZW5kZXJlZCB0byBhbmQgYWxzbyB1c2VkIGFzIGEgdGV4dHVyZSBpbnB1dCBpbiBzaGFkZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBmb3IgdGhlIHJlbmRlciB0YXJnZXQgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmUgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gcGFyYW1zLm1pcExldmVsQ291bnQgLSBOdW1iZXIgb2YgbWlwbWFwIGxldmVscyB0byBjcmVhdGVcbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBUZXh0dXJlIGZvcm1hdCBmb3IgdGhlIHJlbmRlciB0YXJnZXRcbiAgICogQHJldHVybnMgSGFuZGxlIHRvIHRoZSBjcmVhdGVkIHJlbmRlciB0YXJnZXQgdGV4dHVyZSByZXNvdXJjZVxuICAgKi9cbiAgY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIG1pcExldmVsQ291bnQsXG4gICAgZm9ybWF0LFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIG1pcExldmVsQ291bnQ6IENvdW50O1xuICAgIGZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gIH0pOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlKHsgd2lkdGgsIGhlaWdodCwgbWlwTGV2ZWxDb3VudCwgZm9ybWF0IH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgYXJyYXkgdGhhdCBjYW4gaG9sZCBtdWx0aXBsZSAyRCB0ZXh0dXJlcy5cbiAgICogVXNlZnVsIGZvciB0ZWNobmlxdWVzIGxpa2Ugc2hhZG93IG1hcHBpbmcgd2l0aCBtdWx0aXBsZSBsaWdodHMgb3IgbGF5ZXJlZCByZW5kZXJpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIGZvciB0aGUgcmVuZGVyIHRhcmdldCB0ZXh0dXJlIGFycmF5XG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiBlYWNoIHRleHR1cmUgbGF5ZXIgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIGVhY2ggdGV4dHVyZSBsYXllciBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmFycmF5TGVuZ3RoIC0gTnVtYmVyIG9mIHRleHR1cmUgbGF5ZXJzIGluIHRoZSBhcnJheVxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgcmVuZGVyIHRhcmdldCB0ZXh0dXJlIGFycmF5IHJlc291cmNlXG4gICAqL1xuICBjcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlQXJyYXkoe1xuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICBhcnJheUxlbmd0aCxcbiAgfToge1xuICAgIHdpZHRoOiBTaXplO1xuICAgIGhlaWdodDogU2l6ZTtcbiAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgYXJyYXlMZW5ndGg6IENvdW50O1xuICB9KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZUFycmF5KHsgd2lkdGgsIGhlaWdodCwgaW50ZXJuYWxGb3JtYXQsIGFycmF5TGVuZ3RoIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSByZW5kZXIgdGFyZ2V0IGN1YmUgdGV4dHVyZSBmb3IgZW52aXJvbm1lbnQgbWFwcGluZyBvciBvbW5pZGlyZWN0aW9uYWwgc2hhZG93IG1hcHBpbmcuXG4gICAqIFRoaXMgY3JlYXRlcyBhIGN1YmUgdGV4dHVyZSB3aXRoIDYgZmFjZXMgdGhhdCBjYW4gYmUgcmVuZGVyZWQgdG8uXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIGZvciB0aGUgcmVuZGVyIHRhcmdldCBjdWJlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIGVhY2ggY3ViZSBmYWNlIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiBlYWNoIGN1YmUgZmFjZSBpbiBwaXhlbHNcbiAgICogQHBhcmFtIHBhcmFtcy5taXBMZXZlbENvdW50IC0gTnVtYmVyIG9mIG1pcG1hcCBsZXZlbHMgdG8gY3JlYXRlXG4gICAqIEBwYXJhbSBwYXJhbXMuZm9ybWF0IC0gVGV4dHVyZSBmb3JtYXQgZm9yIHRoZSByZW5kZXIgdGFyZ2V0XG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCByZW5kZXIgdGFyZ2V0IGN1YmUgdGV4dHVyZSByZXNvdXJjZVxuICAgKi9cbiAgY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUoe1xuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICBtaXBMZXZlbENvdW50LFxuICAgIGZvcm1hdCxcbiAgfToge1xuICAgIHdpZHRoOiBTaXplO1xuICAgIGhlaWdodDogU2l6ZTtcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudDtcbiAgICBmb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICB9KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUoeyB3aWR0aCwgaGVpZ2h0LCBtaXBMZXZlbENvdW50LCBmb3JtYXQgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHJlbmRlciBidWZmZXIgZm9yIG11bHRpc2FtcGxpbmcgKE1TQUEpIG9yIGFzIGEgcmVuZGVyIGF0dGFjaG1lbnQuXG4gICAqIFJlbmRlciBidWZmZXJzIGFyZSB0ZXh0dXJlcyB0aGF0IGFyZSBvbmx5IHVzZWQgZm9yIHJlbmRlcmluZyBhbmQgY2Fubm90IGJlIHNhbXBsZWQgaW4gc2hhZGVycy5cbiAgICpcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIHJlbmRlciBidWZmZXIgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHJlbmRlciBidWZmZXIgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBpbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgcmVuZGVyIGJ1ZmZlclxuICAgKiBAcGFyYW0gaXNNU0FBIC0gV2hldGhlciB0byBlbmFibGUgbXVsdGlzYW1wbGluZ1xuICAgKiBAcGFyYW0gc2FtcGxlQ291bnRNU0FBIC0gTnVtYmVyIG9mIHNhbXBsZXMgZm9yIE1TQUEgKGlnbm9yZWQgaWYgaXNNU0FBIGlzIGZhbHNlKVxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgcmVuZGVyIGJ1ZmZlciByZXNvdXJjZVxuICAgKi9cbiAgY3JlYXRlUmVuZGVyQnVmZmVyKFxuICAgIHdpZHRoOiBTaXplLFxuICAgIGhlaWdodDogU2l6ZSxcbiAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW0sXG4gICAgaXNNU0FBOiBib29sZWFuLFxuICAgIHNhbXBsZUNvdW50TVNBQTogQ291bnRcbiAgKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgdGV4dHVyZURlc2NyaXB0b3I6IEdQVVRleHR1cmVEZXNjcmlwdG9yID0ge1xuICAgICAgc2l6ZTogW3dpZHRoLCBoZWlnaHQsIDFdLFxuICAgICAgZm9ybWF0OiBpbnRlcm5hbEZvcm1hdC53ZWJncHUgYXMgR1BVVGV4dHVyZUZvcm1hdCxcbiAgICAgIHNhbXBsZUNvdW50OiBpc01TQUEgPyBzYW1wbGVDb3VudE1TQUEgOiAxLFxuICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5DT1BZX1NSQyB8IEdQVVRleHR1cmVVc2FnZS5SRU5ERVJfQVRUQUNITUVOVCxcbiAgICB9O1xuXG4gICAgY29uc3QgZ3B1VGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHRleHR1cmVEZXNjcmlwdG9yKTtcblxuICAgIGNvbnN0IHRleHR1cmVIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShncHVUZXh0dXJlKTtcblxuICAgIHJldHVybiB0ZXh0dXJlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIGRlbGV0ZSBhIFJlbmRlckJ1ZmZlclxuICAgKiBAcGFyYW0gcmVuZGVyQnVmZmVyVWlkXG4gICAqL1xuICBkZWxldGVSZW5kZXJCdWZmZXIocmVuZGVyQnVmZmVyVWlkOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuZmx1c2goKTtcbiAgICB0aGlzLmNsZWFyQ2FjaGUoKTtcblxuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldChyZW5kZXJCdWZmZXJVaWQpIGFzIEdQVVRleHR1cmU7XG5cbiAgICBpZiAodGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICB0ZXh0dXJlLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZGVsZXRlKHJlbmRlckJ1ZmZlclVpZCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIGNvcHkgVGV4dHVyZSBEYXRhXG4gICAqIEBwYXJhbSBmcm9tVGV4dHVyZVxuICAgKiBAcGFyYW0gdG9UZXh0dXJlXG4gICAqL1xuICBjb3B5VGV4dHVyZURhdGEoZnJvbVRleHR1cmU6IFdlYkdQVVJlc291cmNlSGFuZGxlLCB0b1RleHR1cmU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSB7XG4gICAgY29uc3QgZnJvbSA9IHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZ2V0KGZyb21UZXh0dXJlKSBhcyBHUFVUZXh0dXJlO1xuICAgIGNvbnN0IHRvID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQodG9UZXh0dXJlKSBhcyBHUFVUZXh0dXJlO1xuICAgIHRoaXMuX19mbHVzaFJlbmRlclBhc3NXb3JrKCk7XG4gICAgdGhpcy5fX2ZyYW1lLmdldENvbW1hbmRFbmNvZGVyKCkhLmNvcHlUZXh0dXJlVG9UZXh0dXJlKFxuICAgICAge1xuICAgICAgICB0ZXh0dXJlOiBmcm9tLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgdGV4dHVyZTogdG8sXG4gICAgICB9LFxuICAgICAgW3RvLndpZHRoLCB0by5oZWlnaHQsIDFdXG4gICAgKTtcbiAgfVxuXG4gIGlzTWlwcG1hcHBlZFRleHR1cmUodGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBib29sZWFuIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQodGV4dHVyZUhhbmRsZSkgYXMgR1BVVGV4dHVyZTtcbiAgICBpZiAodGV4dHVyZS5taXBMZXZlbENvdW50ID4gMSkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIGR1cGxpY2F0ZVRleHR1cmVBc01pcG1hcHBlZChmcm9tVGV4dHVyZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBbV2ViR1BVUmVzb3VyY2VIYW5kbGUsIFdlYkdQVVJlc291cmNlSGFuZGxlXSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdVJlc291cmNlcy5nZXQoZnJvbVRleHR1cmUpIGFzIEdQVVRleHR1cmU7XG5cbiAgICAvLyBDcmVhdGUgYSBuZXcgdGV4dHVyZSB3aXRoIHRoZSBzYW1lIGRlc2NyaXB0b3JcbiAgICBjb25zdCB0ZXh0dXJlRGVzY3JpcHRvciA9IHtcbiAgICAgIHNpemU6IHtcbiAgICAgICAgd2lkdGg6IHRleHR1cmUud2lkdGgsXG4gICAgICAgIGhlaWdodDogdGV4dHVyZS5oZWlnaHQsXG4gICAgICAgIGRlcHRoT3JBcnJheUxheWVyczogdGV4dHVyZS5kZXB0aE9yQXJyYXlMYXllcnMsXG4gICAgICB9LFxuICAgICAgbWlwTGV2ZWxDb3VudDogTWF0aFV0aWwuZ2V0TWlwTGV2ZWxDb3VudCh0ZXh0dXJlLndpZHRoLCB0ZXh0dXJlLmhlaWdodCksXG4gICAgICBmb3JtYXQ6IHRleHR1cmUuZm9ybWF0LFxuICAgICAgdXNhZ2U6IHRleHR1cmUudXNhZ2UsXG4gICAgfTtcbiAgICBjb25zdCBuZXdUZXh0dXJlID0gZ3B1RGV2aWNlLmNyZWF0ZVRleHR1cmUodGV4dHVyZURlc2NyaXB0b3IpO1xuXG4gICAgdGhpcy5fX2ZsdXNoUmVuZGVyUGFzc1dvcmsoKTtcblxuICAgIC8vIENvcHkgdGhlIHRleHR1cmUgdG8gdGhlIG5ldyB0ZXh0dXJlXG4gICAgdGhpcy5fX2ZyYW1lXG4gICAgICAuZ2V0Q29tbWFuZEVuY29kZXIoKSFcbiAgICAgIC5jb3B5VGV4dHVyZVRvVGV4dHVyZShcbiAgICAgICAgeyB0ZXh0dXJlOiB0ZXh0dXJlIH0sXG4gICAgICAgIHsgdGV4dHVyZTogbmV3VGV4dHVyZSB9LFxuICAgICAgICB7IHdpZHRoOiB0ZXh0dXJlLndpZHRoLCBoZWlnaHQ6IHRleHR1cmUuaGVpZ2h0LCBkZXB0aE9yQXJyYXlMYXllcnM6IDEgfVxuICAgICAgKTtcblxuICAgIGNvbnN0IHRleHR1cmVIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShuZXdUZXh0dXJlKTtcbiAgICBjb25zdCB0ZXh0dXJlVmlld0hhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG5ld1RleHR1cmUuY3JlYXRlVmlldygpKTtcblxuICAgIHJldHVybiBbdGV4dHVyZUhhbmRsZSwgdGV4dHVyZVZpZXdIYW5kbGVdO1xuICB9XG5cbiAgLyoqXG4gICAqIGF0dGFjaCB0aGUgRGVwdGhCdWZmZXIgdG8gdGhlIEZyYW1lQnVmZmVyT2JqZWN0XG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciBhIEZyYW1lYnVmZmVyXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIGEgRGVwdGhCdWZmZXJcbiAgICovXG4gIGF0dGFjaERlcHRoQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChfZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCBfcmVuZGVyYWJsZTogSVJlbmRlcmFibGUpOiB2b2lkIHt9XG5cbiAgLyoqXG4gICAqIGF0dGFjaCB0aGUgU3RlbmNpbEJ1ZmZlciB0byB0aGUgRnJhbWVCdWZmZXJPYmplY3RcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIGEgRnJhbWVidWZmZXJcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgYSBTdGVuY2lsQnVmZmVyXG4gICAqL1xuICBhdHRhY2hTdGVuY2lsQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChfZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCBfcmVuZGVyYWJsZTogSVJlbmRlcmFibGUpOiB2b2lkIHt9XG5cbiAgLyoqXG4gICAqIGF0dGFjaCB0aGUgZGVwdGhTdGVuY2lsQnVmZmVyIHRvIHRoZSBGcmFtZUJ1ZmZlck9iamVjdFxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgYSBGcmFtZWJ1ZmZlclxuICAgKiBAcGFyYW0gcmVuZGVyYWJsZSBhIGRlcHRoU3RlbmNpbEJ1ZmZlclxuICAgKi9cbiAgYXR0YWNoRGVwdGhTdGVuY2lsQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChfZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCBfcmVuZGVyYWJsZTogSVJlbmRlcmFibGUpOiB2b2lkIHt9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIEZyYW1lQnVmZmVyT2JqZWN0XG4gICAqIEByZXR1cm5zXG4gICAqL1xuICBjcmVhdGVGcmFtZUJ1ZmZlck9iamVjdCgpIHtcbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICAvKipcbiAgICogZGVsZXRlIGEgRnJhbWVCdWZmZXJPYmplY3RcbiAgICogQHBhcmFtIGZyYW1lQnVmZmVyT2JqZWN0SGFuZGxlXG4gICAqL1xuICBkZWxldGVGcmFtZUJ1ZmZlck9iamVjdChfZnJhbWVCdWZmZXJPYmplY3RIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogdm9pZCB7fVxuXG4gIC8qKlxuICAgKiBhdHRhY2ggdGhlIENvbG9yQnVmZmVyIHRvIHRoZSBGcmFtZUJ1ZmZlck9iamVjdFxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgYSBGcmFtZWJ1ZmZlclxuICAgKiBAcGFyYW0gYXR0YWNobWVudEluZGV4IGEgYXR0YWNobWVudCBpbmRleFxuICAgKiBAcGFyYW0gcmVuZGVyYWJsZSBhIENvbG9yQnVmZmVyXG4gICAqL1xuICBhdHRhY2hDb2xvckJ1ZmZlclRvRnJhbWVCdWZmZXJPYmplY3QoX2ZyYW1lYnVmZmVyOiBGcmFtZUJ1ZmZlciwgX2F0dGFjaG1lbnRJbmRleDogSW5kZXgsIF9yZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSkge1xuICAgIHJldHVybjtcbiAgfVxuXG4gIC8qKlxuICAgKiBhdHRhY2ggdGhlIENvbG9yQnVmZmVyIHRvIHRoZSBGcmFtZUJ1ZmZlck9iamVjdFxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgYSBGcmFtZWJ1ZmZlclxuICAgKiBAcGFyYW0gYXR0YWNobWVudEluZGV4IGEgYXR0YWNobWVudCBpbmRleFxuICAgKiBAcGFyYW0gcmVuZGVyYWJsZSBhIENvbG9yQnVmZmVyXG4gICAqIEBwYXJhbSBsYXllckluZGV4IGEgbGF5ZXIgaW5kZXhcbiAgICogQHBhcmFtIG1pcExldmVsIGEgbWlwIGxldmVsXG4gICAqL1xuICBhdHRhY2hDb2xvckJ1ZmZlckxheWVyVG9GcmFtZUJ1ZmZlck9iamVjdChcbiAgICBfZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLFxuICAgIF9hdHRhY2htZW50SW5kZXg6IEluZGV4LFxuICAgIF9yZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSxcbiAgICBfbGF5ZXJJbmRleDogSW5kZXgsXG4gICAgX21pcExldmVsOiBJbmRleFxuICApIHtcbiAgICByZXR1cm47XG4gIH1cblxuICAvKipcbiAgICogYXR0YWNoIHRoZSBDb2xvckJ1ZmZlciB0byB0aGUgRnJhbWVCdWZmZXJPYmplY3RcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIGEgRnJhbWVidWZmZXJcbiAgICogQHBhcmFtIGF0dGFjaG1lbnRJbmRleCBhIGF0dGFjaG1lbnQgaW5kZXhcbiAgICogQHBhcmFtIGZhY2VJbmRleCBhIGZhY2UgaW5kZXhcbiAgICogQHBhcmFtIG1pcExldmVsIGEgbWlwIGxldmVsXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIGEgQ29sb3JCdWZmZXJcbiAgICovXG4gIGF0dGFjaENvbG9yQnVmZmVyQ3ViZVRvRnJhbWVCdWZmZXJPYmplY3QoXG4gICAgX2ZyYW1lYnVmZmVyOiBGcmFtZUJ1ZmZlcixcbiAgICBfYXR0YWNobWVudEluZGV4OiBJbmRleCxcbiAgICBfZmFjZUluZGV4OiBJbmRleCxcbiAgICBfbWlwTGV2ZWw6IEluZGV4LFxuICAgIF9yZW5kZXJhYmxlOiBJUmVuZGVyYWJsZVxuICApIHt9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIHZpZXcgZnJvbSBhIHRleHR1cmUgcmVzb3VyY2UuXG4gICAqIFRoaXMgdmlldyBjYW4gYmUgdXNlZCBmb3Igc2FtcGxpbmcgdGhlIHRleHR1cmUgaW4gc2hhZGVycy5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHNvdXJjZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCB0ZXh0dXJlIHZpZXdcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVWaWV3MmQodGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlVmlldzJkKHRleHR1cmVIYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSB0ZXh0dXJlIHZpZXcgc3VpdGFibGUgZm9yIHVzZSBhcyBhIHJlbmRlciB0YXJnZXQuXG4gICAqIFRoaXMgdmlldyB0YXJnZXRzIG9ubHkgdGhlIGJhc2UgbWlwIGxldmVsIGFuZCBmaXJzdCBhcnJheSBsYXllci5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHNvdXJjZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIEhhbmRsZSB0byB0aGUgY3JlYXRlZCByZW5kZXIgdGFyZ2V0IHRleHR1cmUgdmlld1xuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldCh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXQodGV4dHVyZUhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGN1YmUgdGV4dHVyZSB2aWV3IGZyb20gYSBjdWJlIHRleHR1cmUgcmVzb3VyY2UuXG4gICAqIFRoaXMgdmlldyBleHBvc2VzIGFsbCA2IGZhY2VzIG9mIHRoZSBjdWJlIHRleHR1cmUgZm9yIHNhbXBsaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgc291cmNlIGN1YmUgdGV4dHVyZVxuICAgKiBAcmV0dXJucyBIYW5kbGUgdG8gdGhlIGNyZWF0ZWQgY3ViZSB0ZXh0dXJlIHZpZXdcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVWaWV3Q3ViZSh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVWaWV3Q3ViZSh0ZXh0dXJlSGFuZGxlKTtcbiAgfVxuXG4gIGNyZWF0ZVRleHR1cmVWaWV3MmRBcnJheSh0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSwgYXJyYXlMYXllckNvdW50OiBDb3VudCk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVWaWV3MmRBcnJheSh0ZXh0dXJlSGFuZGxlLCBhcnJheUxheWVyQ291bnQpO1xuICB9XG5cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5QXNSZW5kZXJUYXJnZXQoXG4gICAgdGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG4gICAgYXJyYXlJZHg6IEluZGV4LFxuICAgIG1pcExldmVsOiBJbmRleFxuICApOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlVmlldzJkQXJyYXlBc1JlbmRlclRhcmdldCh0ZXh0dXJlSGFuZGxlLCBhcnJheUlkeCwgbWlwTGV2ZWwpO1xuICB9XG5cbiAgY3JlYXRlQ3ViZVRleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXQoXG4gICAgdGV4dHVyZUhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG4gICAgZmFjZUlkeDogSW5kZXgsXG4gICAgbWlwTGV2ZWw6IEluZGV4XG4gICk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZUN1YmVUZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0KHRleHR1cmVIYW5kbGUsIGZhY2VJZHgsIG1pcExldmVsKTtcbiAgfVxuXG4gIGRlbGV0ZVRleHR1cmUodGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuZmx1c2goKTtcbiAgICB0aGlzLmNsZWFyQ2FjaGUoKTtcblxuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViR3B1UmVzb3VyY2VzLmdldCh0ZXh0dXJlSGFuZGxlKSBhcyBHUFVUZXh0dXJlO1xuICAgIGlmICh0ZXh0dXJlID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgLy8gZGVsZXRlIHRoZSB0ZXh0dXJlIHZpZXdzIGFuZCBiaW5kIGdyb3VwcyBjYWNoZWQgZm9yIGdlbmVyYXRpbmcgbWlwbWFwc1xuICAgIHRoaXMuX19taXBtYXBHZW5lcmF0b3IuZm9yZ2V0VGV4dHVyZSh0ZXh0dXJlKTtcblxuICAgIHRleHR1cmUuZGVzdHJveSgpO1xuICAgIHRoaXMuX193ZWJHcHVSZXNvdXJjZXMuZGVsZXRlKHRleHR1cmVIYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY3JlYXRlcyB0aGUgc3lzdGVtIGRlcHRoIHRleHR1cmUgd2l0aCB0aGUgY3VycmVudCBjYW52YXMgZGltZW5zaW9ucy5cbiAgICogVGhpcyBpcyBjYWxsZWQgd2hlbiB0aGUgY2FudmFzIGlzIHJlc2l6ZWQgb3IgaW5pdGlhbGl6ZWQuXG4gICAqL1xuICByZWNyZWF0ZVN5c3RlbURlcHRoVGV4dHVyZSgpIHtcbiAgICB0aGlzLl9fZnJhbWUucmVjcmVhdGVTeXN0ZW1EZXB0aFRleHR1cmUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNpemVzIHRoZSBjYW52YXMgYW5kIHJlY3JlYXRlcyB0aGUgc3lzdGVtIGRlcHRoIHRleHR1cmUuXG4gICAqIFRoaXMgbWV0aG9kIHNob3VsZCBiZSBjYWxsZWQgd2hlbiB0aGUgd2luZG93IG9yIHZpZXdwb3J0IHNpemUgY2hhbmdlcy5cbiAgICpcbiAgICogQHBhcmFtIHdpZHRoIC0gTmV3IGNhbnZhcyB3aWR0aCBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGhlaWdodCAtIE5ldyBjYW52YXMgaGVpZ2h0IGluIHBpeGVsc1xuICAgKi9cbiAgcmVzaXplQ2FudmFzKHdpZHRoOiBTaXplLCBoZWlnaHQ6IFNpemUpIHtcbiAgICBpZiAod2lkdGggPD0gMCB8fCBoZWlnaHQgPD0gMCkge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybignU2tpcCByZXNpemluZyBXZWJHUFUgY2FudmFzIGJlY2F1c2Ugd2lkdGggb3IgaGVpZ2h0IGlzIHplcm8uJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGNhbnZhcyA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5jYW52YXM7XG4gICAgY2FudmFzLndpZHRoID0gd2lkdGg7XG4gICAgY2FudmFzLmhlaWdodCA9IGhlaWdodDtcbiAgICB0aGlzLnJlY3JlYXRlU3lzdGVtRGVwdGhUZXh0dXJlKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdmlld3BvcnQgZm9yIHJlbmRlcmluZyAoY3VycmVudGx5IG5vdCBpbXBsZW1lbnRlZCBpbiBXZWJHUFUgdmVyc2lvbikuXG4gICAqXG4gICAqIEBwYXJhbSB2aWV3cG9ydCAtIE9wdGlvbmFsIHZpZXdwb3J0IHJlY3RhbmdsZSAoeCwgeSwgd2lkdGgsIGhlaWdodClcbiAgICovXG4gIHNldFZpZXdwb3J0KF9lbmdpbmU6IEVuZ2luZSwgX3ZpZXdwb3J0PzogVmVjdG9yNCkge31cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoZSBpbXBsZW1lbnRhdGlvbiBzdXBwb3J0cyBtdWx0aS12aWV3IFZSIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHJldHVybnMgQWx3YXlzIGZhbHNlIGZvciBXZWJHUFUgaW1wbGVtZW50YXRpb24gKG5vdCB5ZXQgc3VwcG9ydGVkKVxuICAgKi9cbiAgaXNTdXBwb3J0TXVsdGlWaWV3VlJSZW5kZXJpbmcoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyw2QkFBNkI7QUFFdEMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyxxQkFBNkM7QUFNdEQsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxnQkFBZ0I7QUFJekIsU0FBUyxjQUFjO0FBRXZCO0FBQUEsRUFDRTtBQUFBLE9BSUs7QUFlUCxTQUFTLDRCQUE0QjtBQUNyQyxTQUFTLDJCQUEyQjtBQUVwQyxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLGtCQUFrQjtBQUMzQixTQUFTLDRCQUE0QjtBQUNyQyxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLG1CQUFtQjtBQUU1QixTQUFTLGdDQUFnQztBQUN6QyxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLGdDQUFnQztBQUN6QyxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLHNCQUFzQjtBQW1DeEIsSUFBTSw0QkFBTixNQUFNLGtDQUFpQyx3QkFBNEQ7QUFBQSxFQXdIaEcsY0FBYztBQUNwQixVQUFNO0FBeEhSLFNBQVFBLEtBQThELG9CQUFJLElBQUk7QUFDOUUsU0FBUUMsS0FBNEIsd0JBQXdCO0FBSTVELFNBQVFDLEtBQWlCLElBQUksbUJBQW1CO0FBQUEsTUFDOUMsa0JBQWtCLE1BQU0sS0FBS0M7QUFBQSxNQUM3QixrQkFBa0IsU0FBTyxLQUFLQyxHQUFtQixHQUFHO0FBQUEsTUFDcEQsYUFBYSxZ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QUE7QUFBQTtBQUFBO0FBQUEsRUFTQSxhQUFhLE9BQWEsUUFBYztBQUN0QyxRQUFJLFNBQVMsS0FBSyxVQUFVLEdBQUc7QUFDN0IsYUFBTyxRQUFRLEtBQUssOERBQThEO0FBQ2xGO0FBQUEsSUFDRjtBQUNBLFVBQU0sU0FBUyxLQUFLTCxHQUF1QjtBQUMzQyxXQUFPLFFBQVE7QUFDZixXQUFPLFNBQVM7QUFDaEIsU0FBSywyQkFBMkI7QUFBQSxFQUNsQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLFlBQVksU0FBaUIsV0FBcUI7QUFBQSxFQUFDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT25ELGdDQUF5QztBQUN2QyxXQUFPO0FBQUEsRUFDVDtBQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUE5K0NhLDBCQXdiYTBCLEtBQTRCLG9CQUFJLElBQVk7QUFBQSxFQUNsRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFDRixDQUFDO0FBamNJLElBQU0sMkJBQU47IiwKICAibmFtZXMiOiBbIl9fd2ViR3B1UmVzb3VyY2VzIiwgIl9fcmVzb3VyY2VDb3VudGVyIiwgIl9fY3ViZVRleHR1cmVzIiwgIl9fd2ViR3B1RGV2aWNlV3JhcHBlciIsICJfX3JlZ2lzdGVyUmVzb3VyY2UiLCAiX19jb21wcmVzc2VkVGV4dHVyZXMiLCAiX190ZXh0dXJlcyIsICJfX21pcG1hcEdlbmVyYXRvciIsICJfX2ZyYW1lIiwgIl9fcmVuZGVyUGFzc0VuY29kZXJzIiwgIl9fZ3B1Q3VsbGluZyIsICJfX3N0b3JhZ2VCdWZmZXJzIiwgIl9faXNHcHVDdWxsaW5nUmVzZXRQZW5kaW5nIiwgIl9fY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSIsICJfX2RyYXciLCAiX19iaW5kR3JvdXBzIiwgIl9fcmVuZGVyUGlwZWxpbmVzIiwgIl9fcmVuZGVyQnVuZGxlcyIsICJfX2RyYXdQYXJhbWV0ZXJzIiwgIl9fdmVydGV4QnVmZmVycyIsICJfX3RvQ2xlYXJSZW5kZXJCdW5kbGVzIiwgIl9fdGV4dHVyZVJlYWRiYWNrIiwgIl9fZmx1c2hSZW5kZXJQYXNzV29yayIsICJfX2xhc3RCaW5kaW5nU3RhdGVWZXJzaW9uIiwgIl9fbGFzdEN1cnJlbnRDYW1lcmFDb21wb25lbnRTaWQiLCAiX19sYXN0RW50aXR5UmVwb3NpdG9yeVVwZGF0ZUNvdW50IiwgIl9fbGFzdFByaW1pdGl2ZXNNYXRlcmlhbFZhcmlhbnRVcGRhdGVDb3VudCIsICJfX2xhc3RNZXNoUmVuZGVyZXJDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19nZXRWZXJ0ZXhGb3JtYXQiLCAiX19ub3JtYWxpemVkVmVydGV4Rm9ybWF0cyIsICJfX2xhc3RJc0dwdUN1bGxpbmdFbmFibGVkIiwgIl9fbGFzdElzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCIsICJfX2xhc3RJc0ZydXN0dW1DdWxsaW5nRW5hYmxlZCJdCn0K
