// src/webgl/resources/WebGLResourceRepository.ts
import { RenderBackend } from "../../foundation/definitions/RenderBackend.js";
import {
  CGAPIResourceRepository
} from "../../foundation/renderer/CGAPIResourceRepository.js";
import { WebGLDrawState } from "../buffers/WebGLDrawState.js";
import { WebGLUniformBuffers } from "../buffers/WebGLUniformBuffers.js";
import { WebGLUniforms } from "../buffers/WebGLUniforms.js";
import { WebGLVertexBuffers } from "../buffers/WebGLVertexBuffers.js";
import { WebGLContextWrapper } from "../context/WebGLContextWrapper.js";
import { InstanceSidTable } from "../draw/InstanceSidTable.js";
import { MultiDrawRepository } from "../draw/MultiDrawRepository.js";
import { WebGLExternalState } from "../frame/WebGLExternalState.js";
import { WebGLStereoUtil } from "../frame/WebGLStereoUtil.js";
import { WebGLShaderPrograms } from "../programs/WebGLShaderPrograms.js";
import { WebGLCubeTextures } from "../textures/WebGLCubeTextures.js";
import { WebGLFramebuffers } from "../textures/WebGLFramebuffers.js";
import { WebGLTextures } from "../textures/WebGLTextures.js";
var WebGLResourceRepository = class _WebGLResourceRepository extends CGAPIResourceRepository {
  constructor() {
    super();
    this.xF = /* @__PURE__ */ new Map();
    /** See __getCanvasContextAttributes(). */
    this.yF = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.Ok = /* @__PURE__ */ new Map();
    this.qF = new WebGLUniforms(this);
    this.oF = new WebGLFramebuffers({
      getContextWrapper: () => this.jD,
      registerResource: (obj) => this.oD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Ok.delete(handle)
    });
    this.nF = new WebGLVertexBuffers({
      getContextWrapper: () => this.jD,
      registerResource: (obj) => this.oD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Ok.delete(handle)
    });
    this.uF = new WebGLExternalState({
      getContextWrapper: () => this.jD
    });
    this.rF = new WebGLUniformBuffers({
      getContextWrapper: () => this.jD,
      registerResource: (obj) => this.oD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Ok.delete(handle)
    });
    this.pF = new WebGLDrawState({
      getContextWrapper: () => this.jD,
      registerResource: (obj) => this.oD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Ok.delete(handle)
    });
    this.vF = new WebGLShaderPrograms({
      getContextWrapper: () => this.jD,
      registerResource: (obj) => this.oD(obj)
    });
    this.mF = new WebGLTextures({
      getContextWrapper: () => this.jD,
      registerResource: (obj) => this.oD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Ok.delete(handle)
    });
    this.wF = new WebGLCubeTextures({
      getContextWrapper: () => this.jD,
      registerResource: (obj) => this.oD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle)
    });
  }
  /**
   * Gets the singleton instance of WebGLResourceRepository.
   *
   * @returns The singleton instance of WebGLResourceRepository
   */
  static init() {
    return new _WebGLResourceRepository();
  }
  /**
   * Adds an existing WebGL2 context to the repository.
   *
   * @param config - The configuration for the WebGL context
   * @param gl - The WebGL2 rendering context to add
   * @param canvas - The HTML canvas element associated with the context
   * @param asCurrent - Whether to set this context as the current active context
   */
  addWebGLContext(config, gl, canvas, asCurrent) {
    var _a;
    const glw = new WebGLContextWrapper(config, gl, canvas);
    this.xF.set("default", glw);
    if (asCurrent) {
      (_a = this.sF) == null ? void 0 : _a.invalidateAll();
      this.sF = void 0;
      this.tF = void 0;
      this.jD = glw;
    }
  }
  /**
   * Generates a new WebGL2 context for the given canvas element.
   *
   * @param config - The configuration for the WebGL context
   * @param canvas - The HTML canvas element to create the context for
   * @param asCurrent - Whether to set this context as the current active context
   * @param webglOption - Optional WebGL context attributes for context creation
   * @returns The created WebGL2 rendering context
   */
  generateWebGLContext(config, canvas, asCurrent, webglOption) {
    const gl = canvas.getContext("webgl2", webglOption);
    this.addWebGLContext(config, gl, canvas, asCurrent);
    return gl;
  }
  /**
   * Gets the current WebGL context wrapper.
   *
   * @returns The current WebGLContextWrapper instance or undefined if none is set
   */
  get currentWebGLContextWrapper() {
    return this.jD;
  }
  /**
   * Gets the engine-wide instance SID table used by multi-draw rendering.
   * The table is created lazily for the current WebGL context.
   */
  get instanceSidTable() {
    if (this.tF == null) {
      if (this.jD == null) {
        throw new Error("No WebGL context is available for the instance SID table.");
      }
      this.tF = new InstanceSidTable(this.jD);
    }
    return this.tF;
  }
  /**
   * Whether this context can use the instance SID path used by multi-draw rendering.
   * The instance tables live in the data texture (unit 0), so WebGL2 plus the
   * WEBGL_multi_draw extension are the only requirements.
   */
  get isInstanceSidTextureCapable() {
    var _a;
    return ((_a = this.jD) == null ? void 0 : _a.isWebGL2) === true && this.jD.webgl2ExtMD != null;
  }
  /**
   * Gets the engine-wide multi-draw group repository, creating it lazily.
   * @param engine - The engine that owns the WebGL context
   */
  getMultiDrawRepository(engine) {
    if (this.sF == null) {
      this.sF = new MultiDrawRepository(engine);
    }
    return this.sF;
  }
  /**
   * Generates a unique resource handle for WebGL objects.
   *
   * @returns A unique WebGL resource handle
   */
  getResourceNumber() {
    return ++this.yF;
  }
  /**
   * Registers a WebGL object and assigns it a unique handle.
   *
   * @param obj - The WebGL object to register
   * @returns The assigned resource handle
   */
  oD(obj) {
    const handle = this.getResourceNumber();
    obj._resourceUid = handle;
    this.Ok.set(handle, obj);
    return handle;
  }
  /**
   * Retrieves a WebGL resource by its handle.
   *
   * @param WebGLResourceHandle - The handle of the resource to retrieve
   * @returns The WebGL resource or null if not found
   */
  getWebGLResource(WebGLResourceHandle) {
    const result = this.Ok.get(WebGLResourceHandle);
    return result != null ? result : null;
  }
  /**
   * Creates an index buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing index data
   * @returns The handle of the created index buffer
   * @throws Error if no WebGL context is available
   */
  createIndexBuffer(accessor) {
    return this.nF.createIndexBuffer(accessor);
  }
  /**
   * Updates an existing index buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new index data
   * @param resourceHandle - The handle of the index buffer to update
   * @throws Error if no WebGL context is available or IBO not found
   */
  updateIndexBuffer(accessor, resourceHandle) {
    return this.nF.updateIndexBuffer(accessor, resourceHandle);
  }
  /**
   * Creates a vertex buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBuffer(accessor) {
    return this.nF.createVertexBuffer(accessor);
  }
  /**
   * Creates a vertex buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBufferFromTypedArray(typedArray) {
    return this.nF.createVertexBufferFromTypedArray(typedArray);
  }
  /**
   * Creates an index buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing index data
   * @returns The handle of the created index buffer
   */
  createIndexBufferFromTypedArray(typedArray) {
    return this.nF.createIndexBufferFromTypedArray(typedArray);
  }
  /**
   * Updates an existing vertex buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new vertex data
   * @param resourceHandle - The handle of the vertex buffer to update
   * @throws Error if no WebGL context is available or VBO not found
   */
  updateVertexBuffer(accessor, resourceHandle) {
    return this.nF.updateVertexBuffer(accessor, resourceHandle);
  }
  /**
   * Overwrites the beginning of an existing vertex buffer with the given typed array.
   *
   * The vertex array binding is left untouched: the ARRAY_BUFFER binding is not part of the VAO state,
   * so this can be called between draw calls without disturbing the bound VAO.
   *
   * @param resourceHandle - The handle of the vertex buffer to update
   * @param typedArray - The data written from the beginning of the buffer
   * @throws Error if no WebGL context is available or VBO not found
   */
  updateVertexBufferWithTypedArray(resourceHandle, typedArray) {
    return this.nF.updateVertexBufferWithTypedArray(resourceHandle, typedArray);
  }
  /**
   * Creates a new vertex array object (VAO).
   *
   * @returns The handle of the created VAO or undefined if creation failed
   * @throws Error if no WebGL context is available
   */
  createVertexArray() {
    return this.nF.createVertexArray();
  }
  /**
   * Binds a 2D texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the texture to bind
   */
  bindTexture2D(textureSlotIndex, textureUid) {
    this.pF.bindTexture2D(textureSlotIndex, textureUid);
  }
  /**
   * Binds a texture sampler to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param samplerUid - The handle of the sampler to bind, or -1 to unbind
   */
  bindTextureSampler(textureSlotIndex, samplerUid) {
    this.pF.bindTextureSampler(textureSlotIndex, samplerUid);
  }
  /**
   * Binds a cube texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the cube texture to bind
   */
  bindTextureCube(textureSlotIndex, textureUid) {
    this.pF.bindTextureCube(textureSlotIndex, textureUid);
  }
  /**
   * Binds a 2D texture array to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the 2D texture array to bind
   */
  bindTexture2DArray(textureSlotIndex, textureUid) {
    this.pF.bindTexture2DArray(textureSlotIndex, textureUid);
  }
  /**
   * Creates vertex buffers and index buffers for a primitive and returns handles for them.
   * This method processes all vertex attributes of the primitive and creates corresponding VBOs.
   *
   * @param primitive - The primitive object containing vertex and index data
   * @returns VertexHandles object containing all created buffer handles and metadata
   */
  createVertexBufferAndIndexBuffer(primitive) {
    return this.nF.createVertexBufferAndIndexBuffer(primitive);
  }
  /**
   * Updates existing vertex buffers and index buffers with new data from a primitive.
   *
   * @param primitive - The primitive object containing updated vertex and index data
   * @param vertexHandles - The handles of the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive, vertexHandles) {
    return this.nF.updateVertexBufferAndIndexBuffer(primitive, vertexHandles);
  }
  /**
   * Creates and compiles a shader program from vertex and fragment shader source code.
   * This method handles shader compilation, linking, and error reporting.
   *
   * @param params - Configuration object for shader program creation
   * @param params.config - Configuration for the shader program
   * @param params.engine - The engine instance
   * @param params.material - The material associated with this shader program
   * @param params.primitive - The primitive that will use this shader program
   * @param params.vertexShaderStr - The vertex shader source code
   * @param params.fragmentShaderStr - The fragment shader source code
   * @param params.attributeNames - Array of vertex attribute names
   * @param params.attributeSemantics - Array of vertex attribute semantics
   * @param params.onError - Optional error callback function
   * @returns The handle of the created shader program, or InvalidCGAPIResourceUid on failure
   * @throws Error if no WebGL context is available
   */
  createShaderProgram({
    config,
    engine,
    material,
    primitive,
    vertexShaderStr,
    fragmentShaderStr,
    attributeNames,
    attributeSemantics,
    onError
  }) {
    return this.vF.createShaderProgram({
      config,
      engine,
      material,
      primitive,
      vertexShaderStr,
      fragmentShaderStr,
      attributeNames,
      attributeSemantics,
      onError
    });
  }
  /**
   * Sets up uniform locations for a shader program based on shader semantics information.
   * This method extracts uniform locations from the compiled shader program and stores them
   * for efficient access during rendering.
   *
   * @param config - Configuration for the shader program
   * @param shaderProgramUid - The handle of the shader program
   * @param infoArray - Array of shader semantics information
   * @returns The WebGL program object with configured uniform locations
   */
  setupUniformLocations(config, shaderProgramUid, infoArray) {
    return this.qF.setupUniformLocations(config, shaderProgramUid, infoArray);
  }
  /**
   * Sets up basic uniform locations required for data texture operations.
   *
   * @param shaderProgramUid - The handle of the shader program to configure
   */
  setupBasicUniformLocations(shaderProgramUid) {
    this.qF.setupBasicUniformLocations(shaderProgramUid);
  }
  /**
   * Sets a uniform value for texture binding and binds the texture to the appropriate slot.
   *
   * @param shaderProgram_ - The shader program to set the uniform for
   * @param semanticStr - The semantic string identifying the uniform
   * @param value - The value array containing texture slot index and texture data
   */
  setUniform1iForTexture(shaderProgram_, semanticStr, value) {
    this.qF.setUniform1iForTexture(shaderProgram_, semanticStr, value);
  }
  /**
   * Sets a uniform value in the shader program with automatic type detection and conversion.
   * This method handles various composition types including matrices, vectors, and textures.
   *
   * @param shaderProgram_ - The shader program to set the uniform for
   * @param semanticStr - The semantic string identifying the uniform
   * @param firstTime - Whether this is the first time setting this uniform
   * @param value - The value to set (can be scalar, vector, matrix, or texture data)
   * @returns True if the uniform was successfully set, false otherwise
   */
  setUniformValue(shaderProgram_, semanticStr, _firstTime, value) {
    return this.qF.setUniformValue(shaderProgram_, semanticStr, _firstTime, value);
  }
  /**
   * Binds textures and samplers based on the composition type information.
   * This method handles different texture types including 2D, cube, and texture arrays.
   *
   * @param info - The shader semantics info containing composition type details
   * @param value - Array containing texture slot, texture object, and sampler
   */
  bindTexture(info, value) {
    this.qF.bindTexture(info, value);
  }
  /**
   * Internal method for setting uniform values with proper WebGL calls based on data type.
   * This method handles the actual WebGL uniform* calls with appropriate type conversion.
   *
   * @see WebGLUniforms.setUniformValueInner
   * @returns True if the uniform was successfully set, false if location not found
   */
  setUniformValueInner(shaderProgram, semanticStr, info, isMatrix, componentNumber, isVector, value) {
    return this.qF.setUniformValueInner(
      shaderProgram,
      semanticStr,
      info,
      isMatrix,
      componentNumber,
      isVector,
      value
    );
  }
  /**
   * Configures vertex data for rendering by setting up VAO with VBOs and IBO.
   * This method binds vertex arrays, index buffers, and configures vertex attribute pointers.
   *
   * @param handles - Object containing VAO, IBO, and VBO handles
   * @param handles.vaoHandle - Handle to the vertex array object
   * @param handles.iboHandle - Handle to the index buffer object (optional)
   * @param handles.vboHandles - Array of vertex buffer object handles
   * @param primitive - The primitive object containing vertex attribute information
   * @param instanceIDBufferUid - Handle to instance ID buffer for instanced rendering (optional)
   * @throws Error if required buffers are not found
   */
  setVertexDataToPipeline(handles, primitive, instanceIDBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid) {
    return this.nF.setVertexDataToPipeline(handles, primitive, instanceIDBufferUid);
  }
  /**
   * Configures a multi-draw group's VAO with the merged vertex buffers, the merged
   * uint32 index buffer, and the per-vertex instanceBase attribute (divisor 0).
   *
   * @param group - The multi-draw group whose vertexHandles/vertices are already created
   */
  setMultiDrawVertexDataToPipeline(group, vaoHandle = ((_b) => (_b = ((_a) => (_a = group.vertexHandles) == null ? void 0 : _a.vaoHandle)()) != null ? _b : CGAPIResourceRepository.InvalidCGAPIResourceUid)(), useMaterialSidAttribute = true) {
    this.nF.setMultiDrawVertexDataToPipeline(group, vaoHandle, useMaterialSidAttribute);
  }
  /**
   * Creates a 2D texture with immutable storage using texStorage2D.
   * This method allocates texture storage with the specified parameters.
   *
   * @param params - Configuration object for texture creation
   * @param params.levels - Number of mipmap levels to allocate
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @returns The handle of the created texture
   */
  createTexStorage2D({
    levels,
    internalFormat,
    width,
    height
  }) {
    return this.mF.createTexStorage2D({ levels, internalFormat, width, height });
  }
  /**
   * Creates a new texture sampler with the specified filtering and wrapping parameters.
   *
   * @param params - Configuration object for sampler creation
   * @param params.magFilter - Magnification filter mode
   * @param params.minFilter - Minification filter mode
   * @param params.wrapS - Wrapping mode for S coordinate
   * @param params.wrapT - Wrapping mode for T coordinate
   * @param params.wrapR - Wrapping mode for R coordinate
   * @param params.anisotropy - Whether to enable anisotropic filtering
   * @param params.shadowCompareMode - Whether to enable shadow comparison mode
   * @returns The handle of the created sampler
   */
  createTextureSampler({
    magFilter,
    minFilter,
    wrapS,
    wrapT,
    wrapR,
    anisotropy,
    shadowCompareMode
  }) {
    return this.mF.createTextureSampler({
      magFilter,
      minFilter,
      wrapS,
      wrapT,
      wrapR,
      anisotropy,
      shadowCompareMode
    });
  }
  /**
   * Creates or returns an existing texture sampler with clamp-to-edge wrapping and linear filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the clamp-to-edge linear sampler
   */
  createOrGetTextureSamplerClampToEdgeLinear() {
    return this.mF.createOrGetTextureSamplerClampToEdgeLinear();
  }
  /**
   * Creates or returns an existing texture sampler with repeat wrapping and nearest filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat nearest sampler
   */
  createOrGetTextureSamplerRepeatNearest() {
    return this.mF.createOrGetTextureSamplerRepeatNearest();
  }
  /**
   * Creates or returns an existing texture sampler with repeat wrapping and trilinear filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat trilinear sampler
   */
  createOrGetTextureSamplerRepeatTriLinear() {
    return this.mF.createOrGetTextureSamplerRepeatTriLinear();
  }
  /**
   * Creates or returns an existing texture sampler configured for shadow mapping.
   * This sampler uses nearest filtering and enables shadow comparison functionality.
   *
   * @returns The handle of the shadow sampler
   */
  createOrGetTextureSamplerShadow() {
    return this.mF.createOrGetTextureSamplerShadow();
  }
  /**
   * Creates a 2D texture from ImageBitmap data with specified parameters.
   * This method allocates texture storage and uploads the image data to the GPU.
   *
   * @param imageData - The ImageBitmap or ImageBitmapSource data to upload
   * @param params - Configuration object for texture creation
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.format - Pixel format of the source data
   * @param params.type - Data type of the source data
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns Promise that resolves to the handle of the created texture
   */
  async createTextureFromImageBitmapData(imageData, {
    internalFormat,
    width,
    height,
    format,
    type,
    generateMipmap
  }) {
    return this.mF.createTextureFromImageBitmapData(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap
    });
  }
  /**
   * Creates a 2D texture from an HTML image element with specified parameters.
   * This method allocates texture storage and uploads the image data to the GPU.
   *
   * @param imageData - The HTML image element containing the image data
   * @param params - Configuration object for texture creation
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.format - Pixel format of the source data
   * @param params.type - Data type of the source data
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns Promise that resolves to the handle of the created texture
   */
  async createTextureFromHTMLImageElement(imageData, {
    internalFormat,
    width,
    height,
    format,
    type,
    generateMipmap
  }) {
    return this.mF.createTextureFromHTMLImageElement(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap
    });
  }
  /**
   * Creates a 2D texture array with specified dimensions and format.
   * Texture arrays allow storing multiple texture layers in a single texture object.
   *
   * @param width - Width of each texture layer
   * @param height - Height of each texture layer
   * @param arrayLength - Number of texture layers in the array
   * @param mipLevelCount - Number of mipmap levels
   * @param internalFormat - Internal format of the texture
   * @param format - Pixel format of the source data
   * @param type - Data type of the source data
   * @param imageData - Typed array containing the texture data
   * @returns The handle of the created texture array
   */
  createTextureArray(width, height, arrayLength, mipLevelCount, internalFormat, format, type, imageData) {
    return this.mF.createTextureArray(
      width,
      height,
      arrayLength,
      mipLevelCount,
      internalFormat,
      format,
      type,
      imageData
    );
  }
  /**
   * Allocates texture storage without uploading any image data.
   * This method creates an empty texture with the specified format and dimensions.
   *
   * @param params - Configuration object for texture allocation
   * @param params.format - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.mipLevelCount - Number of mipmap levels to allocate
   * @returns The handle of the allocated texture
   */
  allocateTexture({
    format,
    width,
    height,
    mipLevelCount
  }) {
    return this.mF.allocateTexture({ format, width, height, mipLevelCount });
  }
  /**
   * Loads image data to a specific mip level of an existing 2D texture.
   * This method supports uploading data with row padding, extracting only the relevant pixels.
   *
   * @param params - Configuration object for image loading
   * @param params.mipLevel - The mip level to load the image to
   * @param params.textureUid - The handle of the target texture
   * @param params.format - The format of the image
   * @param params.type - The data type of the image
   * @param params.xOffset - X offset of the copy region
   * @param params.yOffset - Y offset of the copy region
   * @param params.width - Width of the image to copy
   * @param params.height - Height of the image to copy
   * @param params.rowSizeByPixel - Size of each row in pixels (including padding)
   * @param params.data - The typed array containing the image data
   */
  loadImageToMipLevelOfTexture2D({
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
    this.mF.loadImageToMipLevelOfTexture2D({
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
   * Creates a 2D texture from a typed array with specified parameters.
   * This method is useful for creating textures from raw pixel data.
   *
   * @param imageData - The typed array containing the pixel data
   * @param params - Configuration object for texture creation
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.format - Pixel format of the source data
   * @param params.type - Data type of the source data
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns The handle of the created texture
   */
  createTextureFromTypedArray(imageData, {
    internalFormat,
    width,
    height,
    format,
    type,
    generateMipmap
  }) {
    return this.mF.createTextureFromTypedArray(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap
    });
  }
  /**
   * Creates a compressed texture from pre-transcoded texture data for multiple mip levels.
   * This method handles various compressed texture formats and uploads the data to GPU.
   *
   * @param textureDataArray - Array of texture data for each mipmap level
   * @param compressionTextureType - The compression format type (e.g., DXT, ETC, ASTC)
   * @returns Promise that resolves to the handle of the created compressed texture
   */
  async createCompressedTexture(textureDataArray, compressionTextureType) {
    return this.mF.createCompressedTexture(textureDataArray, compressionTextureType);
  }
  /**
   * Creates a compressed texture from a Basis Universal file.
   * This method automatically detects the best compression format supported by the hardware
   * and transcodes the Basis file accordingly.
   *
   * @param basisFile - The Basis Universal file containing the compressed texture data
   * @param params - Configuration object for texture creation
   * @param params.border - Border width (must be 0 in WebGL)
   * @returns The handle of the created compressed texture
   */
  createCompressedTextureFromBasis(basisFile, {
    border
  }) {
    return this.mF.createCompressedTextureFromBasis(basisFile, { border });
  }
  /**
   * Creates a new framebuffer object for off-screen rendering.
   * Framebuffers are used for render-to-texture operations and post-processing effects.
   *
   * @returns The handle of the created framebuffer object
   */
  createFrameBufferObject() {
    return this.oF.createFrameBufferObject();
  }
  /**
   * Attaches a color buffer (texture or renderbuffer) to a framebuffer object.
   * This method supports both regular textures and multiview VR textures.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param attachmentIndex - The color attachment index (0-based)
   * @param renderable - The texture or renderbuffer to attach
   */
  attachColorBufferToFrameBufferObject(framebuffer, attachmentIndex, renderable) {
    this.oF.attachColorBufferToFrameBufferObject(framebuffer, attachmentIndex, renderable);
  }
  /**
   * Attaches a specific layer of a texture array to a framebuffer object.
   * This method is useful for rendering to individual layers of a texture array.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param attachmentIndex - The color attachment index (0-based)
   * @param renderable - The texture array to attach
   * @param layerIndex - The layer index within the texture array
   * @param mipLevel - The mip level to attach
   */
  attachColorBufferLayerToFrameBufferObject(framebuffer, attachmentIndex, renderable, layerIndex, mipLevel) {
    this.oF.attachColorBufferLayerToFrameBufferObject(
      framebuffer,
      attachmentIndex,
      renderable,
      layerIndex,
      mipLevel
    );
  }
  /**
   * Attaches a specific face of a cube texture to a framebuffer object.
   * This method is used for rendering to individual faces of cube maps.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param attachmentIndex - The color attachment index (0-based)
   * @param faceIndex - The cube face index (0-5: +X, -X, +Y, -Y, +Z, -Z)
   * @param mipLevel - The mip level to attach
   * @param renderable - The cube texture to attach
   */
  attachColorBufferCubeToFrameBufferObject(framebuffer, attachmentIndex, faceIndex, mipLevel, renderable) {
    this.oF.attachColorBufferCubeToFrameBufferObject(
      framebuffer,
      attachmentIndex,
      faceIndex,
      mipLevel,
      renderable
    );
  }
  /**
   * Attaches a depth buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth texture or renderbuffer to attach
   */
  attachDepthBufferToFrameBufferObject(framebuffer, renderable) {
    this.oF.attachDepthBufferToFrameBufferObject(framebuffer, renderable);
  }
  /**
   * Attaches a stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The stencil texture or renderbuffer to attach
   */
  attachStencilBufferToFrameBufferObject(framebuffer, renderable) {
    this.oF.attachStencilBufferToFrameBufferObject(framebuffer, renderable);
  }
  /**
   * Attaches a combined depth-stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth-stencil texture or renderbuffer to attach
   */
  attachDepthStencilBufferToFrameBufferObject(framebuffer, renderable) {
    this.oF.attachDepthStencilBufferToFrameBufferObject(framebuffer, renderable);
  }
  /**
   * create Renderbuffer
   */
  createRenderBuffer(width, height, internalFormat, isMSAA, sampleCountMSAA) {
    return this.oF.createRenderBuffer(width, height, internalFormat, isMSAA, sampleCountMSAA);
  }
  /**
   * set drawTargets
   * @param framebuffer
   */
  setDrawTargets(renderPass) {
    this.oF.setDrawTargets(renderPass);
  }
  /**
   * bind Framebuffer
   * @param framebuffer
   */
  bindFramebuffer(framebuffer) {
    this.oF.bindFramebuffer(framebuffer);
  }
  /**
   * create a RenderTargetTexture
   * @param param0
   * @returns
   */
  createRenderTargetTexture({
    width,
    height,
    mipLevelCount,
    format
  }) {
    return this.mF.createRenderTargetTexture({ width, height, mipLevelCount, format });
  }
  /**
   * create a RenderTargetTextureArray
   * @param param0
   * @returns
   */
  createRenderTargetTextureArray({
    width,
    height,
    internalFormat,
    arrayLength
  }) {
    return this.mF.createRenderTargetTextureArray({ width, height, internalFormat, arrayLength });
  }
  /**
   * create a RenderTargetTextureCube
   * @param param0
   * @returns
   */
  createRenderTargetTextureCube({
    width,
    height,
    mipLevelCount,
    format
  }) {
    return this.mF.createRenderTargetTextureCube({ width, height, mipLevelCount, format });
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
    return this.wF.createCubeTexture(engine, mipLevelCount, images, width, height);
  }
  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat) {
    return this.wF.createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat);
  }
  createCubeTextureFromBasis(basisFile, options) {
    return this.wF.createCubeTextureFromBasis(basisFile, options);
  }
  setWebGLTextureDirectly(webGLTexture) {
    return this.mF.setWebGLTextureDirectly(webGLTexture);
  }
  async createTextureFromDataUri(dataUri, {
    internalFormat,
    format,
    type,
    generateMipmap
  }) {
    return this.mF.createTextureFromDataUri(dataUri, { internalFormat, format, type, generateMipmap });
  }
  updateTexture(textureUid, textureData, {
    level,
    offsetX,
    offsetY,
    width,
    height,
    format,
    type
  }) {
    this.mF.updateTexture(textureUid, textureData, { level, offsetX, offsetY, width, height, format, type });
  }
  deleteFrameBufferObject(frameBufferObjectHandle) {
    this.oF.deleteFrameBufferObject(frameBufferObjectHandle);
  }
  deleteRenderBuffer(renderBufferUid) {
    this.oF.deleteRenderBuffer(renderBufferUid);
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureView2d(_textureHandle) {
    return this.mF.createTextureView2d(_textureHandle);
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureViewAsRenderTarget(_textureHandle) {
    return this.mF.createTextureViewAsRenderTarget(_textureHandle);
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the cube texture
   * @returns -1
   */
  createTextureViewCube(_textureHandle) {
    return this.mF.createTextureViewCube(_textureHandle);
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the array texture
   * @param _arrayLayerCount - Number of layers of the view
   * @returns -1
   */
  createTextureView2dArray(_textureHandle, _arrayLayerCount) {
    return this.mF.createTextureView2dArray(_textureHandle, _arrayLayerCount);
  }
  /**
   * WebGL has no texture views: returns -1. Layers are attached with
   * attachColorBufferLayerToFrameBufferObject instead.
   *
   * @param _textureHandle - Handle to the array texture
   * @param _arrayIdx - Layer to render to
   * @param _mipLevel - Mip level to render to
   * @returns -1
   */
  createTextureView2dArrayAsRenderTarget(_textureHandle, _arrayIdx, _mipLevel) {
    return this.mF.createTextureView2dArrayAsRenderTarget(_textureHandle, _arrayIdx, _mipLevel);
  }
  /**
   * WebGL has no texture views: returns -1. Faces are attached with
   * attachColorBufferCubeToFrameBufferObject instead.
   *
   * @param _textureHandle - Handle to the cube texture
   * @param _faceIdx - Face to render to
   * @param _mipLevel - Mip level to render to
   * @returns -1
   */
  createCubeTextureViewAsRenderTarget(_textureHandle, _faceIdx, _mipLevel) {
    return this.mF.createCubeTextureViewAsRenderTarget(_textureHandle, _faceIdx, _mipLevel);
  }
  deleteTexture(textureHandle) {
    this.mF.deleteTexture(textureHandle);
  }
  generateMipmaps2d(textureHandle, width, height) {
    this.mF.generateMipmaps2d(textureHandle, width, height);
  }
  generateMipmapsCube(textureHandle, _width, _height) {
    this.mF.generateMipmapsCube(textureHandle, _width, _height);
  }
  /**
   * Reads the pixels of a render target texture as RGBA8, from the frame buffer object it is attached to.
   * Normalized fixed-point buffers are read as stored; floating-point buffers are clamped to [0, 1] and converted
   * to 8 bits, as the WebGPU backend does.
   *
   * @param _textureHandle - Not used: the texture is read through its frame buffer object
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @param frameBufferUid - Handle to the frame buffer object the texture is attached to
   * @param colorAttachmentIndex - Index of the color attachment of the texture
   * @returns Promise that resolves to the pixel data, `width * 4` bytes per row, starting from the bottom row
   */
  async getTexturePixelData(_textureHandle, width, height, frameBufferUid, colorAttachmentIndex) {
    return this.mF.getTexturePixelData(_textureHandle, width, height, frameBufferUid, colorAttachmentIndex);
  }
  /**
   * Reads pixel data from a specific face of a cube texture.
   * This creates a temporary framebuffer, attaches the cube face, and reads the pixels.
   * For floating-point textures (HDR), it uses a shader-based approach to sample and convert.
   *
   * @param textureHandle - Handle to the cube texture
   * @param width - Width of the face texture
   * @param height - Height of the face texture
   * @param faceIndex - Index of the cube face (0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z)
   * @returns Promise resolving to the pixel data as a Uint8Array (RGBA format)
   */
  getCubeTexturePixelData(textureHandle, width, height, faceIndex) {
    return this.wF.getCubeTexturePixelData(textureHandle, width, height, faceIndex);
  }
  createUniformBufferWithBufferView(bufferView) {
    return this.rF.createUniformBufferWithBufferView(bufferView);
  }
  updateUniformBuffer(uboUid, typedArray, offsetByte, arrayLength) {
    this.rF.updateUniformBuffer(uboUid, typedArray, offsetByte, arrayLength);
  }
  deleteUniformBuffer(uboUid) {
    this.rF.deleteUniformBuffer(uboUid);
  }
  setupUniformBufferDataArea(typedArray) {
    return this.rF.setupUniformBufferDataArea(typedArray);
  }
  setUniformBlockBindingForMorphOffsetsAndWeights(shaderProgramUid, morphOffsetsUBOUid, morphWeightsUBOUid) {
    this.rF.setUniformBlockBindingForMorphOffsetsAndWeights(
      shaderProgramUid,
      morphOffsetsUBOUid,
      morphWeightsUBOUid
    );
  }
  setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(morphOffsetsUBOUid, morphWeightsUBOUid) {
    this.rF.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(
      morphOffsetsUBOUid,
      morphWeightsUBOUid
    );
  }
  getGlslRenderTargetBeginString(renderTargetNumber) {
    return this.vF.getGlslRenderTargetBeginString(renderTargetNumber);
  }
  getGlslDataUBODefinitionString() {
    return this.vF.getGlslDataUBODefinitionString();
  }
  getGlslDataUBOVec4SizeString() {
    return this.vF.getGlslDataUBOVec4SizeString();
  }
  createTransformFeedback() {
    return this.pF.createTransformFeedback();
  }
  deleteTransformFeedback(transformFeedbackUid) {
    this.pF.deleteTransformFeedback(transformFeedbackUid);
  }
  setViewport(engine, viewport) {
    this.pF.setViewport(engine, viewport);
  }
  /**
   * Applies the scissor rectangle of a render pass (a culling hint for the draw).
   *
   * The rectangle uses a top-left origin; WebGL's scissor origin is the bottom-left,
   * so the y coordinate is flipped against the render target height.
   *
   * @param renderPass - The pass whose scissor rectangle is applied, or undefined
   * to render the whole target
   */
  setScissorRect(renderPass) {
    this.pF.setScissorRect(renderPass);
  }
  clearFrameBuffer(engine, renderPass, _ = 0) {
    this.pF.clearFrameBuffer(engine, renderPass, _);
  }
  deleteVertexDataResources(vertexHandles) {
    return this.nF.deleteVertexDataResources(vertexHandles);
  }
  deleteVertexArray(vaoHandle) {
    return this.nF.deleteVertexArray(vaoHandle);
  }
  deleteVertexBuffer(vboUid) {
    return this.nF.deleteVertexBuffer(vboUid);
  }
  resizeCanvas(width, height) {
    this.pF.resizeCanvas(width, height);
  }
  getCanvasSize() {
    return [this.jD.canvas.width, this.jD.canvas.height];
  }
  getMaxMaterialTexturesPerShaderStage() {
    const gl = this.jD.getRawContext();
    const vertex = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS);
    const pixel = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
    if (vertex == null || pixel == null) {
      return void 0;
    }
    return { vertex: vertex - 1, pixel: pixel - 1 };
  }
  switchDepthTest(flag) {
    this.pF.switchDepthTest(flag);
  }
  /**
   * Reads a region of mip level 0 of a 2D texture as RGBA8, through a temporary frame buffer object.
   * Normalized fixed-point textures are read as stored; floating-point textures are clamped to [0, 1] and converted
   * to 8 bits, as the WebGPU backend does. Texels outside the texture are returned as zero.
   *
   * @param texUid - Handle to the texture to read from
   * @param x - X offset of the region, in texels from the left
   * @param y - Y offset of the region, in texels from texel row 0 (the bottom row of a render target, the first row of
   * the uploaded image or data of another texture)
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns The pixel data, `width * 4` bytes per row from texel row `y`, or an empty array for a missing texture or
   * an empty region
   * @throws When the texture cannot be attached as a color buffer (e.g. a depth, compressed or RGB float texture)
   */
  getPixelDataFromTexture(texUid, x, y, width, height) {
    return this.mF.getPixelDataFromTexture(texUid, x, y, width, height);
  }
  /**
   * Reads pixel data directly from a 2D texture asynchronously.
   * This is the async version of getPixelDataFromTexture for API consistency with WebGPU.
   *
   * @param texUid - Handle to the texture to read from
   * @param x - X offset to start reading from
   * @param y - Y offset to start reading from
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns Promise resolving to the pixel data as a Uint8Array in RGBA format
   */
  async getPixelDataFromTextureAsync(texUid, x, y, width, height) {
    return this.mF.getPixelDataFromTextureAsync(texUid, x, y, width, height);
  }
  getCurrentTexture2DBindingsForEffekseer() {
    return this.uF.getCurrentTexture2DBindingsForEffekseer();
  }
  restoreTexture2DBindingsForEffekseer({
    textureBindings,
    activeTexture,
    vertexArray,
    arrayBuffer,
    elementArrayBuffer,
    currentProgram
  }) {
    this.uF.restoreTexture2DBindingsForEffekseer({
      textureBindings,
      activeTexture,
      vertexArray,
      arrayBuffer,
      elementArrayBuffer,
      currentProgram
    });
  }
  setWebGLStateToDefaultForEffekseer() {
    this.uF.setWebGLStateToDefaultForEffekseer();
  }
  unbindTextureSamplers() {
    this.uF.unbindTextureSamplers();
  }
  isSupportMultiViewVRRendering(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGL2) {
      return this.jD.isMultiview(engine.config);
    }
    return false;
  }
  blitToTexture2dFromTexture2dArrayFake(srcTextureUid, dstFboUid, dstWidth, dstHeight) {
    const gl = this.jD.getRawContextAsWebGL2();
    const srcTexture = this.getWebGLResource(srcTextureUid);
    const dstFbo = this.getWebGLResource(dstFboUid);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dstFbo);
    const webStereoUtil = WebGLStereoUtil.getInstance(gl);
    const unit = WebGLStereoUtil.SourceTextureUnit;
    this.jD.unbindTexture2DArray(unit);
    this.jD.bindTextureSampler(unit, null);
    webStereoUtil.blitFake(srcTexture, 0, 0, 1, 1, dstWidth, dstHeight);
    this.jD.bindTexture2DArray(unit, srcTexture);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
};
export {
  WebGLResourceRepository
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3Jlc291cmNlcy9XZWJHTFJlc291cmNlUmVwb3NpdG9yeS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDb25maWcgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvcmUvQ29uZmlnJztcbmltcG9ydCB0eXBlIHsgQ29tcG9uZW50VHlwZUVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHR5cGUgeyBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgdHlwZSB7IEhkcmlGb3JtYXRFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9IZHJpRm9ybWF0JztcbmltcG9ydCB0eXBlIHsgUGl4ZWxGb3JtYXRFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9QaXhlbEZvcm1hdCc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB0eXBlIHsgU2hhZGVyU2VtYW50aWNzSW5mbyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzSW5mbyc7XG5pbXBvcnQgdHlwZSB7IFRleHR1cmVGb3JtYXRFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9UZXh0dXJlRm9ybWF0JztcbmltcG9ydCB0eXBlIHsgVGV4dHVyZVBhcmFtZXRlckVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1RleHR1cmVQYXJhbWV0ZXInO1xuaW1wb3J0IHR5cGUgeyBWZXJ0ZXhBdHRyaWJ1dGVFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9WZXJ0ZXhBdHRyaWJ1dGUnO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IFZlY3RvcjQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgdHlwZSB7IEFjY2Vzc29yIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHtcbiAgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnksXG4gIHR5cGUgRGlyZWN0VGV4dHVyZURhdGEsXG4gIHR5cGUgSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LFxuICB0eXBlIEltYWdlQml0bWFwRGF0YSxcbiAgdHlwZSBUZXh0dXJlRGF0YSxcbiAgdHlwZSBWZXJ0ZXhIYW5kbGVzLFxufSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgRnJhbWVCdWZmZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL0ZyYW1lQnVmZmVyJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZS5qcyc7XG5pbXBvcnQgdHlwZSB7IEFic3RyYWN0VGV4dHVyZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvQWJzdHJhY3RUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgSVJlbmRlcmFibGUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3RleHR1cmVzL0lSZW5kZXJhYmxlJztcbmltcG9ydCB0eXBlIHsgU2FtcGxlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvU2FtcGxlcic7XG5pbXBvcnQgdHlwZSB7IEJhc2lzRmlsZSB9IGZyb20gJy4uLy4uL3R5cGVzL0Jhc2lzVGV4dHVyZSc7XG5pbXBvcnQgdHlwZSB7XG4gIEFycmF5VHlwZSxcbiAgQnl0ZSxcbiAgQ0dBUElSZXNvdXJjZUhhbmRsZSxcbiAgQ291bnQsXG4gIEluZGV4LFxuICBPZmZzZXQsXG4gIFNpemUsXG4gIFR5cGVkQXJyYXksXG4gIFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gIFdlYkdQVVJlc291cmNlSGFuZGxlLFxufSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBXZWJHTERyYXdTdGF0ZSB9IGZyb20gJy4uL2J1ZmZlcnMvV2ViR0xEcmF3U3RhdGUnO1xuaW1wb3J0IHsgV2ViR0xVbmlmb3JtQnVmZmVycyB9IGZyb20gJy4uL2J1ZmZlcnMvV2ViR0xVbmlmb3JtQnVmZmVycyc7XG5pbXBvcnQgeyBXZWJHTFVuaWZvcm1zIH0gZnJvbSAnLi4vYnVmZmVycy9XZWJHTFVuaWZvcm1zJztcbmltcG9ydCB7IFdlYkdMVmVydGV4QnVmZmVycyB9IGZyb20gJy4uL2J1ZmZlcnMvV2ViR0xWZXJ0ZXhCdWZmZXJzJztcbmltcG9ydCB7IFdlYkdMQ29udGV4dFdyYXBwZXIgfSBmcm9tICcuLi9jb250ZXh0L1dlYkdMQ29udGV4dFdyYXBwZXInO1xuaW1wb3J0IHsgSW5zdGFuY2VTaWRUYWJsZSB9IGZyb20gJy4uL2RyYXcvSW5zdGFuY2VTaWRUYWJsZSc7XG5pbXBvcnQgdHlwZSB7IE11bHRpRHJhd0dyb3VwIH0gZnJvbSAnLi4vZHJhdy9NdWx0aURyYXcnO1xuaW1wb3J0IHsgTXVsdGlEcmF3UmVwb3NpdG9yeSB9IGZyb20gJy4uL2RyYXcvTXVsdGlEcmF3UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBXZWJHTEV4dGVybmFsU3RhdGUgfSBmcm9tICcuLi9mcmFtZS9XZWJHTEV4dGVybmFsU3RhdGUnO1xuaW1wb3J0IHsgV2ViR0xTdGVyZW9VdGlsIH0gZnJvbSAnLi4vZnJhbWUvV2ViR0xTdGVyZW9VdGlsJztcbmltcG9ydCB7IFdlYkdMU2hhZGVyUHJvZ3JhbXMgfSBmcm9tICcuLi9wcm9ncmFtcy9XZWJHTFNoYWRlclByb2dyYW1zJztcbmltcG9ydCB7IFdlYkdMQ3ViZVRleHR1cmVzIH0gZnJvbSAnLi4vdGV4dHVyZXMvV2ViR0xDdWJlVGV4dHVyZXMnO1xuaW1wb3J0IHsgV2ViR0xGcmFtZWJ1ZmZlcnMgfSBmcm9tICcuLi90ZXh0dXJlcy9XZWJHTEZyYW1lYnVmZmVycyc7XG5pbXBvcnQgeyBXZWJHTFRleHR1cmVzIH0gZnJvbSAnLi4vdGV4dHVyZXMvV2ViR0xUZXh0dXJlcyc7XG5pbXBvcnQgdHlwZSB7IEF0dHJpYnV0ZU5hbWVzIH0gZnJvbSAnLi4vdHlwZXMvaW5kZXgnO1xuXG4vLyBEZWZpbmVkIHdpdGggdGhlIGJhY2tlbmQtbmV1dHJhbCByZXBvc2l0b3J5IGludGVyZmFjZTsgcmUtZXhwb3J0ZWQgZm9yIGNvbXBhdGliaWxpdHkuXG5leHBvcnQgdHlwZSB7IFRleHR1cmVEYXRhLCBWZXJ0ZXhIYW5kbGVzIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5cbmV4cG9ydCB0eXBlIFdlYkdMU3RhdGVzID0ge1xuICAvLyBFbmFibGVkIHN0YXRlcyAoZ2wuaXNFbmFibGVkKVxuICBkZXB0aFRlc3Q6IGJvb2xlYW47XG4gIHN0ZW5jaWxUZXN0OiBib29sZWFuO1xuICBibGVuZDogYm9vbGVhbjtcbiAgZGl0aGVyOiBib29sZWFuO1xuICBzY2lzc29yVGVzdDogYm9vbGVhbjtcbiAgcG9seWdvbk9mZnNldEZpbGw6IGJvb2xlYW47XG4gIHNhbXBsZUNvdmVyYWdlOiBib29sZWFuO1xuICBzYW1wbGVBbHBoYVRvQ292ZXJhZ2U6IGJvb2xlYW47XG4gIGN1bGxGYWNlOiBib29sZWFuO1xuICByYXN0ZXJpemVyRGlzY2FyZDogYm9vbGVhbjtcblxuICAvLyBEZXB0aCBzdGF0ZXNcbiAgZGVwdGhGdW5jOiBudW1iZXI7XG4gIGRlcHRoV3JpdGVNYXNrOiBib29sZWFuO1xuICBkZXB0aENsZWFyVmFsdWU6IG51bWJlcjtcbiAgZGVwdGhSYW5nZTogW251bWJlciwgbnVtYmVyXTtcblxuICAvLyBTdGVuY2lsIHN0YXRlc1xuICBzdGVuY2lsRnVuYzogbnVtYmVyO1xuICBzdGVuY2lsVmFsdWVNYXNrOiBudW1iZXI7XG4gIHN0ZW5jaWxSZWY6IG51bWJlcjtcbiAgc3RlbmNpbEJhY2tGdW5jOiBudW1iZXI7XG4gIHN0ZW5jaWxCYWNrVmFsdWVNYXNrOiBudW1iZXI7XG4gIHN0ZW5jaWxCYWNrUmVmOiBudW1iZXI7XG4gIHN0ZW5jaWxGYWlsOiBudW1iZXI7XG4gIHN0ZW5jaWxQYXNzRGVwdGhGYWlsOiBudW1iZXI7XG4gIHN0ZW5jaWxQYXNzRGVwdGhQYXNzOiBudW1iZXI7XG4gIHN0ZW5jaWxCYWNrRmFpbDogbnVtYmVyO1xuICBzdGVuY2lsQmFja1Bhc3NEZXB0aEZhaWw6IG51bWJlcjtcbiAgc3RlbmNpbEJhY2tQYXNzRGVwdGhQYXNzOiBudW1iZXI7XG4gIHN0ZW5jaWxXcml0ZU1hc2s6IG51bWJlcjtcbiAgc3RlbmNpbEJhY2tXcml0ZU1hc2s6IG51bWJlcjtcbiAgc3RlbmNpbENsZWFyVmFsdWU6IG51bWJlcjtcblxuICAvLyBCbGVuZCBzdGF0ZXNcbiAgYmxlbmRTcmNSZ2I6IG51bWJlcjtcbiAgYmxlbmREc3RSZ2I6IG51bWJlcjtcbiAgYmxlbmRTcmNBbHBoYTogbnVtYmVyO1xuICBibGVuZERzdEFscGhhOiBudW1iZXI7XG4gIGJsZW5kRXF1YXRpb25SZ2I6IG51bWJlcjtcbiAgYmxlbmRFcXVhdGlvbkFscGhhOiBudW1iZXI7XG4gIGJsZW5kQ29sb3I6IFtudW1iZXIsIG51bWJlciwgbnVtYmVyLCBudW1iZXJdO1xuXG4gIC8vIENvbG9yIHN0YXRlc1xuICBjb2xvckNsZWFyVmFsdWU6IFtudW1iZXIsIG51bWJlciwgbnVtYmVyLCBudW1iZXJdO1xuICBjb2xvcldyaXRlTWFzazogW2Jvb2xlYW4sIGJvb2xlYW4sIGJvb2xlYW4sIGJvb2xlYW5dO1xuXG4gIC8vIEN1bGwgc3RhdGVzXG4gIGN1bGxGYWNlTW9kZTogbnVtYmVyO1xuICBmcm9udEZhY2U6IG51bWJlcjtcblxuICAvLyBQb2x5Z29uIG9mZnNldCBzdGF0ZXNcbiAgcG9seWdvbk9mZnNldEZhY3RvcjogbnVtYmVyO1xuICBwb2x5Z29uT2Zmc2V0VW5pdHM6IG51bWJlcjtcblxuICAvLyBTYW1wbGUgY292ZXJhZ2Ugc3RhdGVzXG4gIHNhbXBsZUNvdmVyYWdlVmFsdWU6IG51bWJlcjtcbiAgc2FtcGxlQ292ZXJhZ2VJbnZlcnQ6IGJvb2xlYW47XG5cbiAgLy8gU2Npc3NvciBzdGF0ZXNcbiAgc2Npc3NvckJveDogW251bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlcl07XG5cbiAgLy8gVmlld3BvcnQgc3RhdGVzXG4gIHZpZXdwb3J0OiBbbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyXTtcblxuICAvLyBMaW5lIHdpZHRoXG4gIGxpbmVXaWR0aDogbnVtYmVyO1xuXG4gIC8vIEJpbmRpbmcgc3RhdGVzXG4gIGFjdGl2ZVRleHR1cmU6IG51bWJlcjtcbiAgdGV4dHVyZUJpbmRpbmdzOiBBcnJheTx7XG4gICAgdGV4dHVyZTJEOiBXZWJHTFRleHR1cmUgfCBudWxsO1xuICAgIHRleHR1cmVDdWJlTWFwOiBXZWJHTFRleHR1cmUgfCBudWxsO1xuICAgIHRleHR1cmUzRDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICB0ZXh0dXJlMkRBcnJheTogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICBzYW1wbGVyOiBXZWJHTFNhbXBsZXIgfCBudWxsO1xuICB9PjtcbiAgYXJyYXlCdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIGVsZW1lbnRBcnJheUJ1ZmZlckJpbmRpbmc6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgdW5pZm9ybUJ1ZmZlckJpbmRpbmc6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgdHJhbnNmb3JtRmVlZGJhY2tCaW5kaW5nOiBXZWJHTFRyYW5zZm9ybUZlZWRiYWNrIHwgbnVsbDtcbiAgY29weVJlYWRCdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIGNvcHlXcml0ZUJ1ZmZlckJpbmRpbmc6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgcGl4ZWxQYWNrQnVmZmVyQmluZGluZzogV2ViR0xCdWZmZXIgfCBudWxsO1xuICBwaXhlbFVucGFja0J1ZmZlckJpbmRpbmc6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgcmVhZEZyYW1lYnVmZmVyQmluZGluZzogV2ViR0xGcmFtZWJ1ZmZlciB8IG51bGw7XG4gIGRyYXdGcmFtZWJ1ZmZlckJpbmRpbmc6IFdlYkdMRnJhbWVidWZmZXIgfCBudWxsO1xuICByZW5kZXJidWZmZXJCaW5kaW5nOiBXZWJHTFJlbmRlcmJ1ZmZlciB8IG51bGw7XG4gIHZlcnRleEFycmF5QmluZGluZzogV2ViR0xWZXJ0ZXhBcnJheU9iamVjdCB8IG51bGw7XG4gIGN1cnJlbnRQcm9ncmFtOiBXZWJHTFByb2dyYW0gfCBudWxsO1xufTtcblxuZXhwb3J0IHR5cGUgV2ViR0xSZXNvdXJjZSA9XG4gIHwgV2ViR0xCdWZmZXJcbiAgfCBXZWJHTEZyYW1lYnVmZmVyXG4gIHwgV2ViR0xQcm9ncmFtXG4gIHwgV2ViR0xSZW5kZXJidWZmZXJcbiAgfCBXZWJHTFRleHR1cmVcbiAgfCBXZWJHTFRyYW5zZm9ybUZlZWRiYWNrXG4gIHwgV2ViR0xTYW1wbGVyXG4gIHwgV2ViR0xWZXJ0ZXhBcnJheU9iamVjdDtcblxuLyoqXG4gKiBBIGNvbXByZWhlbnNpdmUgcmVwb3NpdG9yeSBmb3IgbWFuYWdpbmcgV2ViR0wgcmVzb3VyY2VzIGluY2x1ZGluZyBidWZmZXJzLCB0ZXh0dXJlcywgc2hhZGVycywgYW5kIGZyYW1lYnVmZmVycy5cbiAqIFRoaXMgY2xhc3MgcHJvdmlkZXMgYSBjZW50cmFsaXplZCBpbnRlcmZhY2UgZm9yIGNyZWF0aW5nLCBtYW5hZ2luZywgYW5kIGRpc3Bvc2luZyBvZiBXZWJHTCByZXNvdXJjZXNcbiAqIHdoaWxlIG1haW50YWluaW5nIHJlc291cmNlIGhhbmRsZXMgZm9yIGVmZmljaWVudCBtZW1vcnkgbWFuYWdlbWVudC5cbiAqXG4gKiBAZXhhbXBsZVxuICogYGBgdHlwZXNjcmlwdFxuICogY29uc3QgcmVwb3NpdG9yeSA9IFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5LmdldEluc3RhbmNlKCk7XG4gKiBjb25zdCB0ZXh0dXJlSGFuZGxlID0gcmVwb3NpdG9yeS5jcmVhdGVUZXh0dXJlRnJvbUltYWdlQml0bWFwRGF0YShpbWFnZURhdGEsIG9wdGlvbnMpO1xuICogYGBgXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSBleHRlbmRzIENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5IGltcGxlbWVudHMgSUNHQVBJUmVzb3VyY2VSZXBvc2l0b3J5IHtcbiAgcHJpdmF0ZSBfX3dlYmdsQ29udGV4dHM6IE1hcDxzdHJpbmcsIFdlYkdMQ29udGV4dFdyYXBwZXI+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fZ2x3PzogV2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgcHJpdmF0ZSBfX2luc3RhbmNlU2lkVGFibGU/OiBJbnN0YW5jZVNpZFRhYmxlO1xuICBwcml2YXRlIF9fbXVsdGlEcmF3UmVwb3NpdG9yeT86IE11bHRpRHJhd1JlcG9zaXRvcnk7XG4gIC8qKiBTZWUgX19nZXRDYW52YXNDb250ZXh0QXR0cmlidXRlcygpLiAqL1xuICBwcml2YXRlIF9fcmVzb3VyY2VDb3VudGVyOiBudW1iZXIgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgcHJpdmF0ZSBfX3dlYmdsUmVzb3VyY2VzOiBNYXA8V2ViR0xSZXNvdXJjZUhhbmRsZSwgV2ViR0xSZXNvdXJjZT4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX191bmlmb3JtcyA9IG5ldyBXZWJHTFVuaWZvcm1zKHRoaXMpO1xuICBwcml2YXRlIF9fZnJhbWVidWZmZXJzID0gbmV3IFdlYkdMRnJhbWVidWZmZXJzKHtcbiAgICBnZXRDb250ZXh0V3JhcHBlcjogKCkgPT4gdGhpcy5fX2dsdyxcbiAgICByZWdpc3RlclJlc291cmNlOiBvYmogPT4gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2Uob2JqKSxcbiAgICBnZXRXZWJHTFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5nZXRXZWJHTFJlc291cmNlKGhhbmRsZSksXG4gICAgZGVsZXRlV2ViR0xSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuX193ZWJnbFJlc291cmNlcy5kZWxldGUoaGFuZGxlKSxcbiAgfSk7XG4gIHByaXZhdGUgX192ZXJ0ZXhCdWZmZXJzID0gbmV3IFdlYkdMVmVydGV4QnVmZmVycyh7XG4gICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19nbHcsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0V2ViR0xSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGUpLFxuICAgIGRlbGV0ZVdlYkdMUmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZGVsZXRlKGhhbmRsZSksXG4gIH0pO1xuICBwcml2YXRlIF9fZXh0ZXJuYWxTdGF0ZSA9IG5ldyBXZWJHTEV4dGVybmFsU3RhdGUoe1xuICAgIGdldENvbnRleHRXcmFwcGVyOiAoKSA9PiB0aGlzLl9fZ2x3LFxuICB9KTtcbiAgcHJpdmF0ZSBfX3VuaWZvcm1CdWZmZXJzID0gbmV3IFdlYkdMVW5pZm9ybUJ1ZmZlcnMoe1xuICAgIGdldENvbnRleHRXcmFwcGVyOiAoKSA9PiB0aGlzLl9fZ2x3LFxuICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShvYmopLFxuICAgIGdldFdlYkdMUmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaGFuZGxlKSxcbiAgICBkZWxldGVXZWJHTFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmRlbGV0ZShoYW5kbGUpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX2RyYXdTdGF0ZSA9IG5ldyBXZWJHTERyYXdTdGF0ZSh7XG4gICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19nbHcsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0V2ViR0xSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGUpLFxuICAgIGRlbGV0ZVdlYkdMUmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZGVsZXRlKGhhbmRsZSksXG4gIH0pO1xuICBwcml2YXRlIF9fc2hhZGVyUHJvZ3JhbXMgPSBuZXcgV2ViR0xTaGFkZXJQcm9ncmFtcyh7XG4gICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19nbHcsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gIH0pO1xuICBwcml2YXRlIF9fdGV4dHVyZXMgPSBuZXcgV2ViR0xUZXh0dXJlcyh7XG4gICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19nbHcsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0V2ViR0xSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGUpLFxuICAgIGRlbGV0ZVdlYkdMUmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZGVsZXRlKGhhbmRsZSksXG4gIH0pO1xuICBwcml2YXRlIF9fY3ViZVRleHR1cmVzID0gbmV3IFdlYkdMQ3ViZVRleHR1cmVzKHtcbiAgICBnZXRDb250ZXh0V3JhcHBlcjogKCkgPT4gdGhpcy5fX2dsdyxcbiAgICByZWdpc3RlclJlc291cmNlOiBvYmogPT4gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2Uob2JqKSxcbiAgICBnZXRXZWJHTFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5nZXRXZWJHTFJlc291cmNlKGhhbmRsZSksXG4gIH0pO1xuXG4gIHByaXZhdGUgY29uc3RydWN0b3IoKSB7XG4gICAgc3VwZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnlcbiAgICovXG4gIHN0YXRpYyBpbml0KCk6IFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5IHtcbiAgICByZXR1cm4gbmV3IFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5KCk7XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBhbiBleGlzdGluZyBXZWJHTDIgY29udGV4dCB0byB0aGUgcmVwb3NpdG9yeS5cbiAgICpcbiAgICogQHBhcmFtIGNvbmZpZyAtIFRoZSBjb25maWd1cmF0aW9uIGZvciB0aGUgV2ViR0wgY29udGV4dFxuICAgKiBAcGFyYW0gZ2wgLSBUaGUgV2ViR0wyIHJlbmRlcmluZyBjb250ZXh0IHRvIGFkZFxuICAgKiBAcGFyYW0gY2FudmFzIC0gVGhlIEhUTUwgY2FudmFzIGVsZW1lbnQgYXNzb2NpYXRlZCB3aXRoIHRoZSBjb250ZXh0XG4gICAqIEBwYXJhbSBhc0N1cnJlbnQgLSBXaGV0aGVyIHRvIHNldCB0aGlzIGNvbnRleHQgYXMgdGhlIGN1cnJlbnQgYWN0aXZlIGNvbnRleHRcbiAgICovXG4gIGFkZFdlYkdMQ29udGV4dChjb25maWc6IENvbmZpZywgZ2w6IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQsIGFzQ3VycmVudDogYm9vbGVhbikge1xuICAgIGNvbnN0IGdsdyA9IG5ldyBXZWJHTENvbnRleHRXcmFwcGVyKGNvbmZpZywgZ2wsIGNhbnZhcyk7XG4gICAgdGhpcy5fX3dlYmdsQ29udGV4dHMuc2V0KCdkZWZhdWx0JywgZ2x3KTtcbiAgICBpZiAoYXNDdXJyZW50KSB7XG4gICAgICB0aGlzLl9fbXVsdGlEcmF3UmVwb3NpdG9yeT8uaW52YWxpZGF0ZUFsbCgpO1xuICAgICAgdGhpcy5fX211bHRpRHJhd1JlcG9zaXRvcnkgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9faW5zdGFuY2VTaWRUYWJsZSA9IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX19nbHcgPSBnbHc7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIG5ldyBXZWJHTDIgY29udGV4dCBmb3IgdGhlIGdpdmVuIGNhbnZhcyBlbGVtZW50LlxuICAgKlxuICAgKiBAcGFyYW0gY29uZmlnIC0gVGhlIGNvbmZpZ3VyYXRpb24gZm9yIHRoZSBXZWJHTCBjb250ZXh0XG4gICAqIEBwYXJhbSBjYW52YXMgLSBUaGUgSFRNTCBjYW52YXMgZWxlbWVudCB0byBjcmVhdGUgdGhlIGNvbnRleHQgZm9yXG4gICAqIEBwYXJhbSBhc0N1cnJlbnQgLSBXaGV0aGVyIHRvIHNldCB0aGlzIGNvbnRleHQgYXMgdGhlIGN1cnJlbnQgYWN0aXZlIGNvbnRleHRcbiAgICogQHBhcmFtIHdlYmdsT3B0aW9uIC0gT3B0aW9uYWwgV2ViR0wgY29udGV4dCBhdHRyaWJ1dGVzIGZvciBjb250ZXh0IGNyZWF0aW9uXG4gICAqIEByZXR1cm5zIFRoZSBjcmVhdGVkIFdlYkdMMiByZW5kZXJpbmcgY29udGV4dFxuICAgKi9cbiAgZ2VuZXJhdGVXZWJHTENvbnRleHQoXG4gICAgY29uZmlnOiBDb25maWcsXG4gICAgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudCxcbiAgICBhc0N1cnJlbnQ6IGJvb2xlYW4sXG4gICAgd2ViZ2xPcHRpb24/OiBXZWJHTENvbnRleHRBdHRyaWJ1dGVzXG4gICkge1xuICAgIGNvbnN0IGdsID0gY2FudmFzLmdldENvbnRleHQoJ3dlYmdsMicsIHdlYmdsT3B0aW9uKSBhcyBXZWJHTDJSZW5kZXJpbmdDb250ZXh0O1xuICAgIHRoaXMuYWRkV2ViR0xDb250ZXh0KGNvbmZpZywgZ2wsIGNhbnZhcywgYXNDdXJyZW50KTtcblxuICAgIHJldHVybiBnbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IFdlYkdMIGNvbnRleHQgd3JhcHBlci5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGN1cnJlbnQgV2ViR0xDb250ZXh0V3JhcHBlciBpbnN0YW5jZSBvciB1bmRlZmluZWQgaWYgbm9uZSBpcyBzZXRcbiAgICovXG4gIGdldCBjdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2dsdztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBlbmdpbmUtd2lkZSBpbnN0YW5jZSBTSUQgdGFibGUgdXNlZCBieSBtdWx0aS1kcmF3IHJlbmRlcmluZy5cbiAgICogVGhlIHRhYmxlIGlzIGNyZWF0ZWQgbGF6aWx5IGZvciB0aGUgY3VycmVudCBXZWJHTCBjb250ZXh0LlxuICAgKi9cbiAgZ2V0IGluc3RhbmNlU2lkVGFibGUoKTogSW5zdGFuY2VTaWRUYWJsZSB7XG4gICAgaWYgKHRoaXMuX19pbnN0YW5jZVNpZFRhYmxlID09IG51bGwpIHtcbiAgICAgIGlmICh0aGlzLl9fZ2x3ID09IG51bGwpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdObyBXZWJHTCBjb250ZXh0IGlzIGF2YWlsYWJsZSBmb3IgdGhlIGluc3RhbmNlIFNJRCB0YWJsZS4nKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZFRhYmxlID0gbmV3IEluc3RhbmNlU2lkVGFibGUodGhpcy5fX2dsdyk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9faW5zdGFuY2VTaWRUYWJsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoaXMgY29udGV4dCBjYW4gdXNlIHRoZSBpbnN0YW5jZSBTSUQgcGF0aCB1c2VkIGJ5IG11bHRpLWRyYXcgcmVuZGVyaW5nLlxuICAgKiBUaGUgaW5zdGFuY2UgdGFibGVzIGxpdmUgaW4gdGhlIGRhdGEgdGV4dHVyZSAodW5pdCAwKSwgc28gV2ViR0wyIHBsdXMgdGhlXG4gICAqIFdFQkdMX211bHRpX2RyYXcgZXh0ZW5zaW9uIGFyZSB0aGUgb25seSByZXF1aXJlbWVudHMuXG4gICAqL1xuICBnZXQgaXNJbnN0YW5jZVNpZFRleHR1cmVDYXBhYmxlKCk6IGJvb2xlYW4ge1xuICAgIC8vIFRoZSBgPT09IHRydWVgIGNvbXBhcmlzb24ga2VlcHMgdGhlIHJldHVybiB0eXBlIGJvb2xlYW4gKGFuIG9wdGlvbmFsIGNoYWluIGFsb25lXG4gICAgLy8geWllbGRzIGJvb2xlYW4gfCB1bmRlZmluZWQsIHdoaWNoIHN0cmljdCBudWxsIGNoZWNrcyByZWplY3QpIHdoaWxlIHN0aWxsIHVzaW5nIHRoZVxuICAgIC8vIG9wdGlvbmFsIGNoYWluIHRoYXQgdGhlIGxpbnQgcnVsZSByZXF1aXJlcy5cbiAgICByZXR1cm4gdGhpcy5fX2dsdz8uaXNXZWJHTDIgPT09IHRydWUgJiYgdGhpcy5fX2dsdy53ZWJnbDJFeHRNRCAhPSBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGVuZ2luZS13aWRlIG11bHRpLWRyYXcgZ3JvdXAgcmVwb3NpdG9yeSwgY3JlYXRpbmcgaXQgbGF6aWx5LlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSB0aGF0IG93bnMgdGhlIFdlYkdMIGNvbnRleHRcbiAgICovXG4gIGdldE11bHRpRHJhd1JlcG9zaXRvcnkoZW5naW5lOiBFbmdpbmUpOiBNdWx0aURyYXdSZXBvc2l0b3J5IHtcbiAgICBpZiAodGhpcy5fX211bHRpRHJhd1JlcG9zaXRvcnkgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX211bHRpRHJhd1JlcG9zaXRvcnkgPSBuZXcgTXVsdGlEcmF3UmVwb3NpdG9yeShlbmdpbmUpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX211bHRpRHJhd1JlcG9zaXRvcnk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgdW5pcXVlIHJlc291cmNlIGhhbmRsZSBmb3IgV2ViR0wgb2JqZWN0cy5cbiAgICpcbiAgICogQHJldHVybnMgQSB1bmlxdWUgV2ViR0wgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBwcml2YXRlIGdldFJlc291cmNlTnVtYmVyKCk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiArK3RoaXMuX19yZXNvdXJjZUNvdW50ZXI7XG4gIH1cblxuICAvKipcbiAgICogUmVnaXN0ZXJzIGEgV2ViR0wgb2JqZWN0IGFuZCBhc3NpZ25zIGl0IGEgdW5pcXVlIGhhbmRsZS5cbiAgICpcbiAgICogQHBhcmFtIG9iaiAtIFRoZSBXZWJHTCBvYmplY3QgdG8gcmVnaXN0ZXJcbiAgICogQHJldHVybnMgVGhlIGFzc2lnbmVkIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlZ2lzdGVyUmVzb3VyY2Uob2JqOiBXZWJHTFJlc291cmNlKSB7XG4gICAgY29uc3QgaGFuZGxlID0gdGhpcy5nZXRSZXNvdXJjZU51bWJlcigpO1xuICAgIChvYmogYXMgYW55KS5fcmVzb3VyY2VVaWQgPSBoYW5kbGU7XG4gICAgdGhpcy5fX3dlYmdsUmVzb3VyY2VzLnNldChoYW5kbGUsIG9iaik7XG4gICAgcmV0dXJuIGhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXRyaWV2ZXMgYSBXZWJHTCByZXNvdXJjZSBieSBpdHMgaGFuZGxlLlxuICAgKlxuICAgKiBAcGFyYW0gV2ViR0xSZXNvdXJjZUhhbmRsZSAtIFRoZSBoYW5kbGUgb2YgdGhlIHJlc291cmNlIHRvIHJldHJpZXZlXG4gICAqIEByZXR1cm5zIFRoZSBXZWJHTCByZXNvdXJjZSBvciBudWxsIGlmIG5vdCBmb3VuZFxuICAgKi9cbiAgZ2V0V2ViR0xSZXNvdXJjZShXZWJHTFJlc291cmNlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKTogV2ViR0xSZXNvdXJjZSB8IG51bGwge1xuICAgIGNvbnN0IHJlc3VsdCA9IHRoaXMuX193ZWJnbFJlc291cmNlcy5nZXQoV2ViR0xSZXNvdXJjZUhhbmRsZSk7XG4gICAgcmV0dXJuIHJlc3VsdCA/PyBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYW4gaW5kZXggYnVmZmVyIGZyb20gdGhlIHByb3ZpZGVkIGFjY2Vzc29yIGRhdGEuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIFRoZSBhY2Nlc3NvciBjb250YWluaW5nIGluZGV4IGRhdGFcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCBpbmRleCBidWZmZXJcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBXZWJHTCBjb250ZXh0IGlzIGF2YWlsYWJsZVxuICAgKi9cbiAgY3JlYXRlSW5kZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLmNyZWF0ZUluZGV4QnVmZmVyKGFjY2Vzc29yKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIGFuIGV4aXN0aW5nIGluZGV4IGJ1ZmZlciB3aXRoIG5ldyBkYXRhIGZyb20gdGhlIGFjY2Vzc29yLlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgYWNjZXNzb3IgY29udGFpbmluZyBuZXcgaW5kZXggZGF0YVxuICAgKiBAcGFyYW0gcmVzb3VyY2VIYW5kbGUgLSBUaGUgaGFuZGxlIG9mIHRoZSBpbmRleCBidWZmZXIgdG8gdXBkYXRlXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGUgb3IgSUJPIG5vdCBmb3VuZFxuICAgKi9cbiAgdXBkYXRlSW5kZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yLCByZXNvdXJjZUhhbmRsZTogbnVtYmVyKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLnVwZGF0ZUluZGV4QnVmZmVyKGFjY2Vzc29yLCByZXNvdXJjZUhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHZlcnRleCBidWZmZXIgZnJvbSB0aGUgcHJvdmlkZWQgYWNjZXNzb3IgZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgdmVydGV4IGRhdGFcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB2ZXJ0ZXggYnVmZmVyXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGVcbiAgICovXG4gIGNyZWF0ZVZlcnRleEJ1ZmZlcihhY2Nlc3NvcjogQWNjZXNzb3IpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuY3JlYXRlVmVydGV4QnVmZmVyKGFjY2Vzc29yKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgdmVydGV4IGJ1ZmZlciBkaXJlY3RseSBmcm9tIGEgdHlwZWQgYXJyYXkuXG4gICAqXG4gICAqIEBwYXJhbSB0eXBlZEFycmF5IC0gVGhlIHR5cGVkIGFycmF5IGNvbnRhaW5pbmcgdmVydGV4IGRhdGFcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB2ZXJ0ZXggYnVmZmVyXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGVcbiAgICovXG4gIGNyZWF0ZVZlcnRleEJ1ZmZlckZyb21UeXBlZEFycmF5KHR5cGVkQXJyYXk6IFR5cGVkQXJyYXkpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuY3JlYXRlVmVydGV4QnVmZmVyRnJvbVR5cGVkQXJyYXkodHlwZWRBcnJheSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhbiBpbmRleCBidWZmZXIgZGlyZWN0bHkgZnJvbSBhIHR5cGVkIGFycmF5LlxuICAgKlxuICAgKiBAcGFyYW0gdHlwZWRBcnJheSAtIFRoZSB0eXBlZCBhcnJheSBjb250YWluaW5nIGluZGV4IGRhdGFcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCBpbmRleCBidWZmZXJcbiAgICovXG4gIGNyZWF0ZUluZGV4QnVmZmVyRnJvbVR5cGVkQXJyYXkodHlwZWRBcnJheTogVHlwZWRBcnJheSkge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy5jcmVhdGVJbmRleEJ1ZmZlckZyb21UeXBlZEFycmF5KHR5cGVkQXJyYXkpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgYW4gZXhpc3RpbmcgdmVydGV4IGJ1ZmZlciB3aXRoIG5ldyBkYXRhIGZyb20gdGhlIGFjY2Vzc29yLlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgYWNjZXNzb3IgY29udGFpbmluZyBuZXcgdmVydGV4IGRhdGFcbiAgICogQHBhcmFtIHJlc291cmNlSGFuZGxlIC0gVGhlIGhhbmRsZSBvZiB0aGUgdmVydGV4IGJ1ZmZlciB0byB1cGRhdGVcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBXZWJHTCBjb250ZXh0IGlzIGF2YWlsYWJsZSBvciBWQk8gbm90IGZvdW5kXG4gICAqL1xuICB1cGRhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yLCByZXNvdXJjZUhhbmRsZTogbnVtYmVyKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLnVwZGF0ZVZlcnRleEJ1ZmZlcihhY2Nlc3NvciwgcmVzb3VyY2VIYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIE92ZXJ3cml0ZXMgdGhlIGJlZ2lubmluZyBvZiBhbiBleGlzdGluZyB2ZXJ0ZXggYnVmZmVyIHdpdGggdGhlIGdpdmVuIHR5cGVkIGFycmF5LlxuICAgKlxuICAgKiBUaGUgdmVydGV4IGFycmF5IGJpbmRpbmcgaXMgbGVmdCB1bnRvdWNoZWQ6IHRoZSBBUlJBWV9CVUZGRVIgYmluZGluZyBpcyBub3QgcGFydCBvZiB0aGUgVkFPIHN0YXRlLFxuICAgKiBzbyB0aGlzIGNhbiBiZSBjYWxsZWQgYmV0d2VlbiBkcmF3IGNhbGxzIHdpdGhvdXQgZGlzdHVyYmluZyB0aGUgYm91bmQgVkFPLlxuICAgKlxuICAgKiBAcGFyYW0gcmVzb3VyY2VIYW5kbGUgLSBUaGUgaGFuZGxlIG9mIHRoZSB2ZXJ0ZXggYnVmZmVyIHRvIHVwZGF0ZVxuICAgKiBAcGFyYW0gdHlwZWRBcnJheSAtIFRoZSBkYXRhIHdyaXR0ZW4gZnJvbSB0aGUgYmVnaW5uaW5nIG9mIHRoZSBidWZmZXJcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBXZWJHTCBjb250ZXh0IGlzIGF2YWlsYWJsZSBvciBWQk8gbm90IGZvdW5kXG4gICAqL1xuICB1cGRhdGVWZXJ0ZXhCdWZmZXJXaXRoVHlwZWRBcnJheShyZXNvdXJjZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSwgdHlwZWRBcnJheTogVHlwZWRBcnJheSkge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy51cGRhdGVWZXJ0ZXhCdWZmZXJXaXRoVHlwZWRBcnJheShyZXNvdXJjZUhhbmRsZSwgdHlwZWRBcnJheSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyB2ZXJ0ZXggYXJyYXkgb2JqZWN0IChWQU8pLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIFZBTyBvciB1bmRlZmluZWQgaWYgY3JlYXRpb24gZmFpbGVkXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGVcbiAgICovXG4gIGNyZWF0ZVZlcnRleEFycmF5KCkge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy5jcmVhdGVWZXJ0ZXhBcnJheSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIGEgMkQgdGV4dHVyZSB0byB0aGUgc3BlY2lmaWVkIHRleHR1cmUgc2xvdC5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVTbG90SW5kZXggLSBUaGUgdGV4dHVyZSBzbG90IGluZGV4IHRvIGJpbmQgdG9cbiAgICogQHBhcmFtIHRleHR1cmVVaWQgLSBUaGUgaGFuZGxlIG9mIHRoZSB0ZXh0dXJlIHRvIGJpbmRcbiAgICovXG4gIGJpbmRUZXh0dXJlMkQodGV4dHVyZVNsb3RJbmRleDogSW5kZXgsIHRleHR1cmVVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fZHJhd1N0YXRlLmJpbmRUZXh0dXJlMkQodGV4dHVyZVNsb3RJbmRleCwgdGV4dHVyZVVpZCk7XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgYSB0ZXh0dXJlIHNhbXBsZXIgdG8gdGhlIHNwZWNpZmllZCB0ZXh0dXJlIHNsb3QuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlU2xvdEluZGV4IC0gVGhlIHRleHR1cmUgc2xvdCBpbmRleCB0byBiaW5kIHRvXG4gICAqIEBwYXJhbSBzYW1wbGVyVWlkIC0gVGhlIGhhbmRsZSBvZiB0aGUgc2FtcGxlciB0byBiaW5kLCBvciAtMSB0byB1bmJpbmRcbiAgICovXG4gIGJpbmRUZXh0dXJlU2FtcGxlcih0ZXh0dXJlU2xvdEluZGV4OiBJbmRleCwgc2FtcGxlclVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuX19kcmF3U3RhdGUuYmluZFRleHR1cmVTYW1wbGVyKHRleHR1cmVTbG90SW5kZXgsIHNhbXBsZXJVaWQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIGEgY3ViZSB0ZXh0dXJlIHRvIHRoZSBzcGVjaWZpZWQgdGV4dHVyZSBzbG90LlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZVNsb3RJbmRleCAtIFRoZSB0ZXh0dXJlIHNsb3QgaW5kZXggdG8gYmluZCB0b1xuICAgKiBAcGFyYW0gdGV4dHVyZVVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIGN1YmUgdGV4dHVyZSB0byBiaW5kXG4gICAqL1xuICBiaW5kVGV4dHVyZUN1YmUodGV4dHVyZVNsb3RJbmRleDogSW5kZXgsIHRleHR1cmVVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fZHJhd1N0YXRlLmJpbmRUZXh0dXJlQ3ViZSh0ZXh0dXJlU2xvdEluZGV4LCB0ZXh0dXJlVWlkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyBhIDJEIHRleHR1cmUgYXJyYXkgdG8gdGhlIHNwZWNpZmllZCB0ZXh0dXJlIHNsb3QuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlU2xvdEluZGV4IC0gVGhlIHRleHR1cmUgc2xvdCBpbmRleCB0byBiaW5kIHRvXG4gICAqIEBwYXJhbSB0ZXh0dXJlVWlkIC0gVGhlIGhhbmRsZSBvZiB0aGUgMkQgdGV4dHVyZSBhcnJheSB0byBiaW5kXG4gICAqL1xuICBiaW5kVGV4dHVyZTJEQXJyYXkodGV4dHVyZVNsb3RJbmRleDogSW5kZXgsIHRleHR1cmVVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fZHJhd1N0YXRlLmJpbmRUZXh0dXJlMkRBcnJheSh0ZXh0dXJlU2xvdEluZGV4LCB0ZXh0dXJlVWlkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHZlcnRleCBidWZmZXJzIGFuZCBpbmRleCBidWZmZXJzIGZvciBhIHByaW1pdGl2ZSBhbmQgcmV0dXJucyBoYW5kbGVzIGZvciB0aGVtLlxuICAgKiBUaGlzIG1ldGhvZCBwcm9jZXNzZXMgYWxsIHZlcnRleCBhdHRyaWJ1dGVzIG9mIHRoZSBwcmltaXRpdmUgYW5kIGNyZWF0ZXMgY29ycmVzcG9uZGluZyBWQk9zLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBvYmplY3QgY29udGFpbmluZyB2ZXJ0ZXggYW5kIGluZGV4IGRhdGFcbiAgICogQHJldHVybnMgVmVydGV4SGFuZGxlcyBvYmplY3QgY29udGFpbmluZyBhbGwgY3JlYXRlZCBidWZmZXIgaGFuZGxlcyBhbmQgbWV0YWRhdGFcbiAgICovXG4gIGNyZWF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyKHByaW1pdGl2ZTogUHJpbWl0aXZlKTogVmVydGV4SGFuZGxlcyB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLmNyZWF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyKHByaW1pdGl2ZSk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyBleGlzdGluZyB2ZXJ0ZXggYnVmZmVycyBhbmQgaW5kZXggYnVmZmVycyB3aXRoIG5ldyBkYXRhIGZyb20gYSBwcmltaXRpdmUuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIG9iamVjdCBjb250YWluaW5nIHVwZGF0ZWQgdmVydGV4IGFuZCBpbmRleCBkYXRhXG4gICAqIEBwYXJhbSB2ZXJ0ZXhIYW5kbGVzIC0gVGhlIGhhbmRsZXMgb2YgdGhlIGJ1ZmZlcnMgdG8gdXBkYXRlXG4gICAqL1xuICB1cGRhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcihwcmltaXRpdmU6IFByaW1pdGl2ZSwgdmVydGV4SGFuZGxlczogVmVydGV4SGFuZGxlcykge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy51cGRhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcihwcmltaXRpdmUsIHZlcnRleEhhbmRsZXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYW5kIGNvbXBpbGVzIGEgc2hhZGVyIHByb2dyYW0gZnJvbSB2ZXJ0ZXggYW5kIGZyYWdtZW50IHNoYWRlciBzb3VyY2UgY29kZS5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyBzaGFkZXIgY29tcGlsYXRpb24sIGxpbmtpbmcsIGFuZCBlcnJvciByZXBvcnRpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3Igc2hhZGVyIHByb2dyYW0gY3JlYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5jb25maWcgLSBDb25maWd1cmF0aW9uIGZvciB0aGUgc2hhZGVyIHByb2dyYW1cbiAgICogQHBhcmFtIHBhcmFtcy5lbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBwYXJhbXMubWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgYXNzb2NpYXRlZCB3aXRoIHRoaXMgc2hhZGVyIHByb2dyYW1cbiAgICogQHBhcmFtIHBhcmFtcy5wcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRoYXQgd2lsbCB1c2UgdGhpcyBzaGFkZXIgcHJvZ3JhbVxuICAgKiBAcGFyYW0gcGFyYW1zLnZlcnRleFNoYWRlclN0ciAtIFRoZSB2ZXJ0ZXggc2hhZGVyIHNvdXJjZSBjb2RlXG4gICAqIEBwYXJhbSBwYXJhbXMuZnJhZ21lbnRTaGFkZXJTdHIgLSBUaGUgZnJhZ21lbnQgc2hhZGVyIHNvdXJjZSBjb2RlXG4gICAqIEBwYXJhbSBwYXJhbXMuYXR0cmlidXRlTmFtZXMgLSBBcnJheSBvZiB2ZXJ0ZXggYXR0cmlidXRlIG5hbWVzXG4gICAqIEBwYXJhbSBwYXJhbXMuYXR0cmlidXRlU2VtYW50aWNzIC0gQXJyYXkgb2YgdmVydGV4IGF0dHJpYnV0ZSBzZW1hbnRpY3NcbiAgICogQHBhcmFtIHBhcmFtcy5vbkVycm9yIC0gT3B0aW9uYWwgZXJyb3IgY2FsbGJhY2sgZnVuY3Rpb25cbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCBzaGFkZXIgcHJvZ3JhbSwgb3IgSW52YWxpZENHQVBJUmVzb3VyY2VVaWQgb24gZmFpbHVyZVxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBjcmVhdGVTaGFkZXJQcm9ncmFtKHtcbiAgICBjb25maWcsXG4gICAgZW5naW5lLFxuICAgIG1hdGVyaWFsLFxuICAgIHByaW1pdGl2ZSxcbiAgICB2ZXJ0ZXhTaGFkZXJTdHIsXG4gICAgZnJhZ21lbnRTaGFkZXJTdHIsXG4gICAgYXR0cmlidXRlTmFtZXMsXG4gICAgYXR0cmlidXRlU2VtYW50aWNzLFxuICAgIG9uRXJyb3IsXG4gIH06IHtcbiAgICBjb25maWc6IENvbmZpZztcbiAgICBlbmdpbmU6IEVuZ2luZTtcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWw7XG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmU7XG4gICAgdmVydGV4U2hhZGVyU3RyOiBzdHJpbmc7XG4gICAgZnJhZ21lbnRTaGFkZXJTdHI6IHN0cmluZztcbiAgICBhdHRyaWJ1dGVOYW1lczogQXR0cmlidXRlTmFtZXM7XG4gICAgYXR0cmlidXRlU2VtYW50aWNzOiBWZXJ0ZXhBdHRyaWJ1dGVFbnVtW107XG4gICAgb25FcnJvcj86IChtZXNzYWdlOiBzdHJpbmcpID0+IHZvaWQ7XG4gIH0pOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX19zaGFkZXJQcm9ncmFtcy5jcmVhdGVTaGFkZXJQcm9ncmFtKHtcbiAgICAgIGNvbmZpZyxcbiAgICAgIGVuZ2luZSxcbiAgICAgIG1hdGVyaWFsLFxuICAgICAgcHJpbWl0aXZlLFxuICAgICAgdmVydGV4U2hhZGVyU3RyLFxuICAgICAgZnJhZ21lbnRTaGFkZXJTdHIsXG4gICAgICBhdHRyaWJ1dGVOYW1lcyxcbiAgICAgIGF0dHJpYnV0ZVNlbWFudGljcyxcbiAgICAgIG9uRXJyb3IsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCB1bmlmb3JtIGxvY2F0aW9ucyBmb3IgYSBzaGFkZXIgcHJvZ3JhbSBiYXNlZCBvbiBzaGFkZXIgc2VtYW50aWNzIGluZm9ybWF0aW9uLlxuICAgKiBUaGlzIG1ldGhvZCBleHRyYWN0cyB1bmlmb3JtIGxvY2F0aW9ucyBmcm9tIHRoZSBjb21waWxlZCBzaGFkZXIgcHJvZ3JhbSBhbmQgc3RvcmVzIHRoZW1cbiAgICogZm9yIGVmZmljaWVudCBhY2Nlc3MgZHVyaW5nIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHBhcmFtIGNvbmZpZyAtIENvbmZpZ3VyYXRpb24gZm9yIHRoZSBzaGFkZXIgcHJvZ3JhbVxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbVVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIHNoYWRlciBwcm9ncmFtXG4gICAqIEBwYXJhbSBpbmZvQXJyYXkgLSBBcnJheSBvZiBzaGFkZXIgc2VtYW50aWNzIGluZm9ybWF0aW9uXG4gICAqIEByZXR1cm5zIFRoZSBXZWJHTCBwcm9ncmFtIG9iamVjdCB3aXRoIGNvbmZpZ3VyZWQgdW5pZm9ybSBsb2NhdGlvbnNcbiAgICovXG4gIHNldHVwVW5pZm9ybUxvY2F0aW9ucyhcbiAgICBjb25maWc6IENvbmZpZyxcbiAgICBzaGFkZXJQcm9ncmFtVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIGluZm9BcnJheTogU2hhZGVyU2VtYW50aWNzSW5mb1tdXG4gICk6IFdlYkdMUHJvZ3JhbSB7XG4gICAgcmV0dXJuIHRoaXMuX191bmlmb3Jtcy5zZXR1cFVuaWZvcm1Mb2NhdGlvbnMoY29uZmlnLCBzaGFkZXJQcm9ncmFtVWlkLCBpbmZvQXJyYXkpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYmFzaWMgdW5pZm9ybSBsb2NhdGlvbnMgcmVxdWlyZWQgZm9yIGRhdGEgdGV4dHVyZSBvcGVyYXRpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbVVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIHNoYWRlciBwcm9ncmFtIHRvIGNvbmZpZ3VyZVxuICAgKi9cbiAgc2V0dXBCYXNpY1VuaWZvcm1Mb2NhdGlvbnMoc2hhZGVyUHJvZ3JhbVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuX191bmlmb3Jtcy5zZXR1cEJhc2ljVW5pZm9ybUxvY2F0aW9ucyhzaGFkZXJQcm9ncmFtVWlkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGEgdW5pZm9ybSB2YWx1ZSBmb3IgdGV4dHVyZSBiaW5kaW5nIGFuZCBiaW5kcyB0aGUgdGV4dHVyZSB0byB0aGUgYXBwcm9wcmlhdGUgc2xvdC5cbiAgICpcbiAgICogQHBhcmFtIHNoYWRlclByb2dyYW1fIC0gVGhlIHNoYWRlciBwcm9ncmFtIHRvIHNldCB0aGUgdW5pZm9ybSBmb3JcbiAgICogQHBhcmFtIHNlbWFudGljU3RyIC0gVGhlIHNlbWFudGljIHN0cmluZyBpZGVudGlmeWluZyB0aGUgdW5pZm9ybVxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgdmFsdWUgYXJyYXkgY29udGFpbmluZyB0ZXh0dXJlIHNsb3QgaW5kZXggYW5kIHRleHR1cmUgZGF0YVxuICAgKi9cbiAgc2V0VW5pZm9ybTFpRm9yVGV4dHVyZShzaGFkZXJQcm9ncmFtXzogV2ViR0xQcm9ncmFtLCBzZW1hbnRpY1N0cjogc3RyaW5nLCB2YWx1ZTogYW55KSB7XG4gICAgdGhpcy5fX3VuaWZvcm1zLnNldFVuaWZvcm0xaUZvclRleHR1cmUoc2hhZGVyUHJvZ3JhbV8sIHNlbWFudGljU3RyLCB2YWx1ZSk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBhIHVuaWZvcm0gdmFsdWUgaW4gdGhlIHNoYWRlciBwcm9ncmFtIHdpdGggYXV0b21hdGljIHR5cGUgZGV0ZWN0aW9uIGFuZCBjb252ZXJzaW9uLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHZhcmlvdXMgY29tcG9zaXRpb24gdHlwZXMgaW5jbHVkaW5nIG1hdHJpY2VzLCB2ZWN0b3JzLCBhbmQgdGV4dHVyZXMuXG4gICAqXG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtXyAtIFRoZSBzaGFkZXIgcHJvZ3JhbSB0byBzZXQgdGhlIHVuaWZvcm0gZm9yXG4gICAqIEBwYXJhbSBzZW1hbnRpY1N0ciAtIFRoZSBzZW1hbnRpYyBzdHJpbmcgaWRlbnRpZnlpbmcgdGhlIHVuaWZvcm1cbiAgICogQHBhcmFtIGZpcnN0VGltZSAtIFdoZXRoZXIgdGhpcyBpcyB0aGUgZmlyc3QgdGltZSBzZXR0aW5nIHRoaXMgdW5pZm9ybVxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgdmFsdWUgdG8gc2V0IChjYW4gYmUgc2NhbGFyLCB2ZWN0b3IsIG1hdHJpeCwgb3IgdGV4dHVyZSBkYXRhKVxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSB1bmlmb3JtIHdhcyBzdWNjZXNzZnVsbHkgc2V0LCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHNldFVuaWZvcm1WYWx1ZShzaGFkZXJQcm9ncmFtXzogV2ViR0xQcm9ncmFtLCBzZW1hbnRpY1N0cjogc3RyaW5nLCBfZmlyc3RUaW1lOiBib29sZWFuLCB2YWx1ZTogYW55KSB7XG4gICAgcmV0dXJuIHRoaXMuX191bmlmb3Jtcy5zZXRVbmlmb3JtVmFsdWUoc2hhZGVyUHJvZ3JhbV8sIHNlbWFudGljU3RyLCBfZmlyc3RUaW1lLCB2YWx1ZSk7XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgdGV4dHVyZXMgYW5kIHNhbXBsZXJzIGJhc2VkIG9uIHRoZSBjb21wb3NpdGlvbiB0eXBlIGluZm9ybWF0aW9uLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIGRpZmZlcmVudCB0ZXh0dXJlIHR5cGVzIGluY2x1ZGluZyAyRCwgY3ViZSwgYW5kIHRleHR1cmUgYXJyYXlzLlxuICAgKlxuICAgKiBAcGFyYW0gaW5mbyAtIFRoZSBzaGFkZXIgc2VtYW50aWNzIGluZm8gY29udGFpbmluZyBjb21wb3NpdGlvbiB0eXBlIGRldGFpbHNcbiAgICogQHBhcmFtIHZhbHVlIC0gQXJyYXkgY29udGFpbmluZyB0ZXh0dXJlIHNsb3QsIHRleHR1cmUgb2JqZWN0LCBhbmQgc2FtcGxlclxuICAgKi9cbiAgYmluZFRleHR1cmUoaW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbywgdmFsdWU6IFtudW1iZXIsIEFic3RyYWN0VGV4dHVyZSwgU2FtcGxlcl0pIHtcbiAgICB0aGlzLl9fdW5pZm9ybXMuYmluZFRleHR1cmUoaW5mbywgdmFsdWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCBmb3Igc2V0dGluZyB1bmlmb3JtIHZhbHVlcyB3aXRoIHByb3BlciBXZWJHTCBjYWxscyBiYXNlZCBvbiBkYXRhIHR5cGUuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdGhlIGFjdHVhbCBXZWJHTCB1bmlmb3JtKiBjYWxscyB3aXRoIGFwcHJvcHJpYXRlIHR5cGUgY29udmVyc2lvbi5cbiAgICpcbiAgICogQHNlZSBXZWJHTFVuaWZvcm1zLnNldFVuaWZvcm1WYWx1ZUlubmVyXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIHVuaWZvcm0gd2FzIHN1Y2Nlc3NmdWxseSBzZXQsIGZhbHNlIGlmIGxvY2F0aW9uIG5vdCBmb3VuZFxuICAgKi9cbiAgc2V0VW5pZm9ybVZhbHVlSW5uZXIoXG4gICAgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtLFxuICAgIHNlbWFudGljU3RyOiBzdHJpbmcsXG4gICAgaW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbyxcbiAgICBpc01hdHJpeDogYm9vbGVhbixcbiAgICBjb21wb25lbnROdW1iZXI6IG51bWJlcixcbiAgICBpc1ZlY3RvcjogYm9vbGVhbixcbiAgICB2YWx1ZToge1xuICAgICAgeDogbnVtYmVyIHwgQXJyYXlUeXBlIHwgYm9vbGVhbjtcbiAgICAgIHk/OiBudW1iZXIgfCBib29sZWFuO1xuICAgICAgej86IG51bWJlciB8IGJvb2xlYW47XG4gICAgICB3PzogbnVtYmVyIHwgYm9vbGVhbjtcbiAgICB9XG4gICkge1xuICAgIHJldHVybiB0aGlzLl9fdW5pZm9ybXMuc2V0VW5pZm9ybVZhbHVlSW5uZXIoXG4gICAgICBzaGFkZXJQcm9ncmFtLFxuICAgICAgc2VtYW50aWNTdHIsXG4gICAgICBpbmZvLFxuICAgICAgaXNNYXRyaXgsXG4gICAgICBjb21wb25lbnROdW1iZXIsXG4gICAgICBpc1ZlY3RvcixcbiAgICAgIHZhbHVlXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25maWd1cmVzIHZlcnRleCBkYXRhIGZvciByZW5kZXJpbmcgYnkgc2V0dGluZyB1cCBWQU8gd2l0aCBWQk9zIGFuZCBJQk8uXG4gICAqIFRoaXMgbWV0aG9kIGJpbmRzIHZlcnRleCBhcnJheXMsIGluZGV4IGJ1ZmZlcnMsIGFuZCBjb25maWd1cmVzIHZlcnRleCBhdHRyaWJ1dGUgcG9pbnRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBoYW5kbGVzIC0gT2JqZWN0IGNvbnRhaW5pbmcgVkFPLCBJQk8sIGFuZCBWQk8gaGFuZGxlc1xuICAgKiBAcGFyYW0gaGFuZGxlcy52YW9IYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHZlcnRleCBhcnJheSBvYmplY3RcbiAgICogQHBhcmFtIGhhbmRsZXMuaWJvSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBpbmRleCBidWZmZXIgb2JqZWN0IChvcHRpb25hbClcbiAgICogQHBhcmFtIGhhbmRsZXMudmJvSGFuZGxlcyAtIEFycmF5IG9mIHZlcnRleCBidWZmZXIgb2JqZWN0IGhhbmRsZXNcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgb2JqZWN0IGNvbnRhaW5pbmcgdmVydGV4IGF0dHJpYnV0ZSBpbmZvcm1hdGlvblxuICAgKiBAcGFyYW0gaW5zdGFuY2VJREJ1ZmZlclVpZCAtIEhhbmRsZSB0byBpbnN0YW5jZSBJRCBidWZmZXIgZm9yIGluc3RhbmNlZCByZW5kZXJpbmcgKG9wdGlvbmFsKVxuICAgKiBAdGhyb3dzIEVycm9yIGlmIHJlcXVpcmVkIGJ1ZmZlcnMgYXJlIG5vdCBmb3VuZFxuICAgKi9cbiAgc2V0VmVydGV4RGF0YVRvUGlwZWxpbmUoXG4gICAgaGFuZGxlczoge1xuICAgICAgdmFvSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlO1xuICAgICAgaWJvSGFuZGxlPzogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgICAgIHZib0hhbmRsZXM6IEFycmF5PFdlYkdMUmVzb3VyY2VIYW5kbGU+O1xuICAgIH0sXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgaW5zdGFuY2VJREJ1ZmZlclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkXG4gICkge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy5zZXRWZXJ0ZXhEYXRhVG9QaXBlbGluZShoYW5kbGVzLCBwcmltaXRpdmUsIGluc3RhbmNlSURCdWZmZXJVaWQpO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbmZpZ3VyZXMgYSBtdWx0aS1kcmF3IGdyb3VwJ3MgVkFPIHdpdGggdGhlIG1lcmdlZCB2ZXJ0ZXggYnVmZmVycywgdGhlIG1lcmdlZFxuICAgKiB1aW50MzIgaW5kZXggYnVmZmVyLCBhbmQgdGhlIHBlci12ZXJ0ZXggaW5zdGFuY2VCYXNlIGF0dHJpYnV0ZSAoZGl2aXNvciAwKS5cbiAgICpcbiAgICogQHBhcmFtIGdyb3VwIC0gVGhlIG11bHRpLWRyYXcgZ3JvdXAgd2hvc2UgdmVydGV4SGFuZGxlcy92ZXJ0aWNlcyBhcmUgYWxyZWFkeSBjcmVhdGVkXG4gICAqL1xuICBzZXRNdWx0aURyYXdWZXJ0ZXhEYXRhVG9QaXBlbGluZShcbiAgICBncm91cDogTXVsdGlEcmF3R3JvdXAsXG4gICAgdmFvSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlID0gZ3JvdXAudmVydGV4SGFuZGxlcz8udmFvSGFuZGxlID8/IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkLFxuICAgIHVzZU1hdGVyaWFsU2lkQXR0cmlidXRlID0gdHJ1ZVxuICApOiB2b2lkIHtcbiAgICB0aGlzLl9fdmVydGV4QnVmZmVycy5zZXRNdWx0aURyYXdWZXJ0ZXhEYXRhVG9QaXBlbGluZShncm91cCwgdmFvSGFuZGxlLCB1c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIDJEIHRleHR1cmUgd2l0aCBpbW11dGFibGUgc3RvcmFnZSB1c2luZyB0ZXhTdG9yYWdlMkQuXG4gICAqIFRoaXMgbWV0aG9kIGFsbG9jYXRlcyB0ZXh0dXJlIHN0b3JhZ2Ugd2l0aCB0aGUgc3BlY2lmaWVkIHBhcmFtZXRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGV4dHVyZSBjcmVhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLmxldmVscyAtIE51bWJlciBvZiBtaXBtYXAgbGV2ZWxzIHRvIGFsbG9jYXRlXG4gICAqIEBwYXJhbSBwYXJhbXMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdGV4dHVyZVxuICAgKi9cbiAgY3JlYXRlVGV4U3RvcmFnZTJEKHtcbiAgICBsZXZlbHMsXG4gICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICB9OiB7XG4gICAgbGV2ZWxzOiBJbmRleDtcbiAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW0gfCBQaXhlbEZvcm1hdEVudW07XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICB9KTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXhTdG9yYWdlMkQoeyBsZXZlbHMsIGludGVybmFsRm9ybWF0LCB3aWR0aCwgaGVpZ2h0IH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgdGV4dHVyZSBzYW1wbGVyIHdpdGggdGhlIHNwZWNpZmllZCBmaWx0ZXJpbmcgYW5kIHdyYXBwaW5nIHBhcmFtZXRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3Igc2FtcGxlciBjcmVhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLm1hZ0ZpbHRlciAtIE1hZ25pZmljYXRpb24gZmlsdGVyIG1vZGVcbiAgICogQHBhcmFtIHBhcmFtcy5taW5GaWx0ZXIgLSBNaW5pZmljYXRpb24gZmlsdGVyIG1vZGVcbiAgICogQHBhcmFtIHBhcmFtcy53cmFwUyAtIFdyYXBwaW5nIG1vZGUgZm9yIFMgY29vcmRpbmF0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLndyYXBUIC0gV3JhcHBpbmcgbW9kZSBmb3IgVCBjb29yZGluYXRlXG4gICAqIEBwYXJhbSBwYXJhbXMud3JhcFIgLSBXcmFwcGluZyBtb2RlIGZvciBSIGNvb3JkaW5hdGVcbiAgICogQHBhcmFtIHBhcmFtcy5hbmlzb3Ryb3B5IC0gV2hldGhlciB0byBlbmFibGUgYW5pc290cm9waWMgZmlsdGVyaW5nXG4gICAqIEBwYXJhbSBwYXJhbXMuc2hhZG93Q29tcGFyZU1vZGUgLSBXaGV0aGVyIHRvIGVuYWJsZSBzaGFkb3cgY29tcGFyaXNvbiBtb2RlXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgc2FtcGxlclxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVNhbXBsZXIoe1xuICAgIG1hZ0ZpbHRlcixcbiAgICBtaW5GaWx0ZXIsXG4gICAgd3JhcFMsXG4gICAgd3JhcFQsXG4gICAgd3JhcFIsXG4gICAgYW5pc290cm9weSxcbiAgICBzaGFkb3dDb21wYXJlTW9kZSxcbiAgfToge1xuICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIHdyYXBSOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBhbmlzb3Ryb3B5OiBib29sZWFuO1xuICAgIHNoYWRvd0NvbXBhcmVNb2RlOiBib29sZWFuO1xuICB9KSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlU2FtcGxlcih7XG4gICAgICBtYWdGaWx0ZXIsXG4gICAgICBtaW5GaWx0ZXIsXG4gICAgICB3cmFwUyxcbiAgICAgIHdyYXBULFxuICAgICAgd3JhcFIsXG4gICAgICBhbmlzb3Ryb3B5LFxuICAgICAgc2hhZG93Q29tcGFyZU1vZGUsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBvciByZXR1cm5zIGFuIGV4aXN0aW5nIHRleHR1cmUgc2FtcGxlciB3aXRoIGNsYW1wLXRvLWVkZ2Ugd3JhcHBpbmcgYW5kIGxpbmVhciBmaWx0ZXJpbmcuXG4gICAqIFRoaXMgbWV0aG9kIGltcGxlbWVudHMgYSBzaW5nbGV0b24gcGF0dGVybiBmb3IgY29tbW9ubHkgdXNlZCBzYW1wbGVyIGNvbmZpZ3VyYXRpb25zLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjbGFtcC10by1lZGdlIGxpbmVhciBzYW1wbGVyXG4gICAqL1xuICBjcmVhdGVPckdldFRleHR1cmVTYW1wbGVyQ2xhbXBUb0VkZ2VMaW5lYXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVPckdldFRleHR1cmVTYW1wbGVyQ2xhbXBUb0VkZ2VMaW5lYXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIG9yIHJldHVybnMgYW4gZXhpc3RpbmcgdGV4dHVyZSBzYW1wbGVyIHdpdGggcmVwZWF0IHdyYXBwaW5nIGFuZCBuZWFyZXN0IGZpbHRlcmluZy5cbiAgICogVGhpcyBtZXRob2QgaW1wbGVtZW50cyBhIHNpbmdsZXRvbiBwYXR0ZXJuIGZvciBjb21tb25seSB1c2VkIHNhbXBsZXIgY29uZmlndXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIHJlcGVhdCBuZWFyZXN0IHNhbXBsZXJcbiAgICovXG4gIGNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXROZWFyZXN0KCkge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclJlcGVhdE5lYXJlc3QoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIG9yIHJldHVybnMgYW4gZXhpc3RpbmcgdGV4dHVyZSBzYW1wbGVyIHdpdGggcmVwZWF0IHdyYXBwaW5nIGFuZCB0cmlsaW5lYXIgZmlsdGVyaW5nLlxuICAgKiBUaGlzIG1ldGhvZCBpbXBsZW1lbnRzIGEgc2luZ2xldG9uIHBhdHRlcm4gZm9yIGNvbW1vbmx5IHVzZWQgc2FtcGxlciBjb25maWd1cmF0aW9ucy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgcmVwZWF0IHRyaWxpbmVhciBzYW1wbGVyXG4gICAqL1xuICBjcmVhdGVPckdldFRleHR1cmVTYW1wbGVyUmVwZWF0VHJpTGluZWFyKCkge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclJlcGVhdFRyaUxpbmVhcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgb3IgcmV0dXJucyBhbiBleGlzdGluZyB0ZXh0dXJlIHNhbXBsZXIgY29uZmlndXJlZCBmb3Igc2hhZG93IG1hcHBpbmcuXG4gICAqIFRoaXMgc2FtcGxlciB1c2VzIG5lYXJlc3QgZmlsdGVyaW5nIGFuZCBlbmFibGVzIHNoYWRvdyBjb21wYXJpc29uIGZ1bmN0aW9uYWxpdHkuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIHNoYWRvdyBzYW1wbGVyXG4gICAqL1xuICBjcmVhdGVPckdldFRleHR1cmVTYW1wbGVyU2hhZG93KCkge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclNoYWRvdygpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIGZyb20gSW1hZ2VCaXRtYXAgZGF0YSB3aXRoIHNwZWNpZmllZCBwYXJhbWV0ZXJzLlxuICAgKiBUaGlzIG1ldGhvZCBhbGxvY2F0ZXMgdGV4dHVyZSBzdG9yYWdlIGFuZCB1cGxvYWRzIHRoZSBpbWFnZSBkYXRhIHRvIHRoZSBHUFUuXG4gICAqXG4gICAqIEBwYXJhbSBpbWFnZURhdGEgLSBUaGUgSW1hZ2VCaXRtYXAgb3IgSW1hZ2VCaXRtYXBTb3VyY2UgZGF0YSB0byB1cGxvYWRcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0ZXh0dXJlIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuZm9ybWF0IC0gUGl4ZWwgZm9ybWF0IG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zLnR5cGUgLSBEYXRhIHR5cGUgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMuZ2VuZXJhdGVNaXBtYXAgLSBXaGV0aGVyIHRvIGdlbmVyYXRlIG1pcG1hcHMgYXV0b21hdGljYWxseVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB0ZXh0dXJlXG4gICAqL1xuICBhc3luYyBjcmVhdGVUZXh0dXJlRnJvbUltYWdlQml0bWFwRGF0YShcbiAgICBpbWFnZURhdGE6IEltYWdlQml0bWFwRGF0YSxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTxXZWJHTFJlc291cmNlSGFuZGxlPiB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlRnJvbUltYWdlQml0bWFwRGF0YShpbWFnZURhdGEsIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIDJEIHRleHR1cmUgZnJvbSBhbiBIVE1MIGltYWdlIGVsZW1lbnQgd2l0aCBzcGVjaWZpZWQgcGFyYW1ldGVycy5cbiAgICogVGhpcyBtZXRob2QgYWxsb2NhdGVzIHRleHR1cmUgc3RvcmFnZSBhbmQgdXBsb2FkcyB0aGUgaW1hZ2UgZGF0YSB0byB0aGUgR1BVLlxuICAgKlxuICAgKiBAcGFyYW0gaW1hZ2VEYXRhIC0gVGhlIEhUTUwgaW1hZ2UgZWxlbWVudCBjb250YWluaW5nIHRoZSBpbWFnZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGV4dHVyZSBjcmVhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcy50eXBlIC0gRGF0YSB0eXBlIG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIGF1dG9tYXRpY2FsbHlcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdGV4dHVyZVxuICAgKi9cbiAgYXN5bmMgY3JlYXRlVGV4dHVyZUZyb21IVE1MSW1hZ2VFbGVtZW50KFxuICAgIGltYWdlRGF0YTogSFRNTEltYWdlRWxlbWVudCxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTxXZWJHTFJlc291cmNlSGFuZGxlPiB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlRnJvbUhUTUxJbWFnZUVsZW1lbnQoaW1hZ2VEYXRhLCB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIGFycmF5IHdpdGggc3BlY2lmaWVkIGRpbWVuc2lvbnMgYW5kIGZvcm1hdC5cbiAgICogVGV4dHVyZSBhcnJheXMgYWxsb3cgc3RvcmluZyBtdWx0aXBsZSB0ZXh0dXJlIGxheWVycyBpbiBhIHNpbmdsZSB0ZXh0dXJlIG9iamVjdC5cbiAgICpcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgZWFjaCB0ZXh0dXJlIGxheWVyXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgZWFjaCB0ZXh0dXJlIGxheWVyXG4gICAqIEBwYXJhbSBhcnJheUxlbmd0aCAtIE51bWJlciBvZiB0ZXh0dXJlIGxheWVycyBpbiB0aGUgYXJyYXlcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnQgLSBOdW1iZXIgb2YgbWlwbWFwIGxldmVsc1xuICAgKiBAcGFyYW0gaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIGZvcm1hdCAtIFBpeGVsIGZvcm1hdCBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHR5cGUgLSBEYXRhIHR5cGUgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBpbWFnZURhdGEgLSBUeXBlZCBhcnJheSBjb250YWluaW5nIHRoZSB0ZXh0dXJlIGRhdGFcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB0ZXh0dXJlIGFycmF5XG4gICAqL1xuICBjcmVhdGVUZXh0dXJlQXJyYXkoXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplLFxuICAgIGFycmF5TGVuZ3RoOiBTaXplLFxuICAgIG1pcExldmVsQ291bnQ6IFNpemUsXG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtLFxuICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtLFxuICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtLFxuICAgIGltYWdlRGF0YTogVHlwZWRBcnJheVxuICApOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVBcnJheShcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgYXJyYXlMZW5ndGgsXG4gICAgICBtaXBMZXZlbENvdW50LFxuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgaW1hZ2VEYXRhXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBbGxvY2F0ZXMgdGV4dHVyZSBzdG9yYWdlIHdpdGhvdXQgdXBsb2FkaW5nIGFueSBpbWFnZSBkYXRhLlxuICAgKiBUaGlzIG1ldGhvZCBjcmVhdGVzIGFuIGVtcHR5IHRleHR1cmUgd2l0aCB0aGUgc3BlY2lmaWVkIGZvcm1hdCBhbmQgZGltZW5zaW9ucy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0ZXh0dXJlIGFsbG9jYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMubWlwTGV2ZWxDb3VudCAtIE51bWJlciBvZiBtaXBtYXAgbGV2ZWxzIHRvIGFsbG9jYXRlXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGFsbG9jYXRlZCB0ZXh0dXJlXG4gICAqL1xuICBhbGxvY2F0ZVRleHR1cmUoe1xuICAgIGZvcm1hdCxcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgfToge1xuICAgIGZvcm1hdDogVGV4dHVyZUZvcm1hdEVudW07XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIG1pcExldmVsQ291bnQ6IENvdW50O1xuICB9KTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5hbGxvY2F0ZVRleHR1cmUoeyBmb3JtYXQsIHdpZHRoLCBoZWlnaHQsIG1pcExldmVsQ291bnQgfSk7XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgaW1hZ2UgZGF0YSB0byBhIHNwZWNpZmljIG1pcCBsZXZlbCBvZiBhbiBleGlzdGluZyAyRCB0ZXh0dXJlLlxuICAgKiBUaGlzIG1ldGhvZCBzdXBwb3J0cyB1cGxvYWRpbmcgZGF0YSB3aXRoIHJvdyBwYWRkaW5nLCBleHRyYWN0aW5nIG9ubHkgdGhlIHJlbGV2YW50IHBpeGVscy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciBpbWFnZSBsb2FkaW5nXG4gICAqIEBwYXJhbSBwYXJhbXMubWlwTGV2ZWwgLSBUaGUgbWlwIGxldmVsIHRvIGxvYWQgdGhlIGltYWdlIHRvXG4gICAqIEBwYXJhbSBwYXJhbXMudGV4dHVyZVVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIHRhcmdldCB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuZm9ybWF0IC0gVGhlIGZvcm1hdCBvZiB0aGUgaW1hZ2VcbiAgICogQHBhcmFtIHBhcmFtcy50eXBlIC0gVGhlIGRhdGEgdHlwZSBvZiB0aGUgaW1hZ2VcbiAgICogQHBhcmFtIHBhcmFtcy54T2Zmc2V0IC0gWCBvZmZzZXQgb2YgdGhlIGNvcHkgcmVnaW9uXG4gICAqIEBwYXJhbSBwYXJhbXMueU9mZnNldCAtIFkgb2Zmc2V0IG9mIHRoZSBjb3B5IHJlZ2lvblxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIGltYWdlIHRvIGNvcHlcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIGltYWdlIHRvIGNvcHlcbiAgICogQHBhcmFtIHBhcmFtcy5yb3dTaXplQnlQaXhlbCAtIFNpemUgb2YgZWFjaCByb3cgaW4gcGl4ZWxzIChpbmNsdWRpbmcgcGFkZGluZylcbiAgICogQHBhcmFtIHBhcmFtcy5kYXRhIC0gVGhlIHR5cGVkIGFycmF5IGNvbnRhaW5pbmcgdGhlIGltYWdlIGRhdGFcbiAgICovXG4gIGxvYWRJbWFnZVRvTWlwTGV2ZWxPZlRleHR1cmUyRCh7XG4gICAgbWlwTGV2ZWwsXG4gICAgdGV4dHVyZVVpZCxcbiAgICBmb3JtYXQsXG4gICAgdHlwZSxcbiAgICB4T2Zmc2V0LFxuICAgIHlPZmZzZXQsXG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIHJvd1NpemVCeVBpeGVsLFxuICAgIGRhdGEsXG4gIH06IHtcbiAgICBtaXBMZXZlbDogSW5kZXg7XG4gICAgdGV4dHVyZVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgICBmb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtO1xuICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgIHhPZmZzZXQ6IG51bWJlcjtcbiAgICB5T2Zmc2V0OiBudW1iZXI7XG4gICAgd2lkdGg6IG51bWJlcjtcbiAgICBoZWlnaHQ6IG51bWJlcjtcbiAgICByb3dTaXplQnlQaXhlbDogbnVtYmVyO1xuICAgIGRhdGE6IFR5cGVkQXJyYXk7XG4gIH0pIHtcbiAgICB0aGlzLl9fdGV4dHVyZXMubG9hZEltYWdlVG9NaXBMZXZlbE9mVGV4dHVyZTJEKHtcbiAgICAgIG1pcExldmVsLFxuICAgICAgdGV4dHVyZVVpZCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICB4T2Zmc2V0LFxuICAgICAgeU9mZnNldCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgcm93U2l6ZUJ5UGl4ZWwsXG4gICAgICBkYXRhLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIGZyb20gYSB0eXBlZCBhcnJheSB3aXRoIHNwZWNpZmllZCBwYXJhbWV0ZXJzLlxuICAgKiBUaGlzIG1ldGhvZCBpcyB1c2VmdWwgZm9yIGNyZWF0aW5nIHRleHR1cmVzIGZyb20gcmF3IHBpeGVsIGRhdGEuXG4gICAqXG4gICAqIEBwYXJhbSBpbWFnZURhdGEgLSBUaGUgdHlwZWQgYXJyYXkgY29udGFpbmluZyB0aGUgcGl4ZWwgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRleHR1cmUgY3JlYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBQaXhlbCBmb3JtYXQgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMudHlwZSAtIERhdGEgdHlwZSBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcy5nZW5lcmF0ZU1pcG1hcCAtIFdoZXRoZXIgdG8gZ2VuZXJhdGUgbWlwbWFwcyBhdXRvbWF0aWNhbGx5XG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdGV4dHVyZVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZUZyb21UeXBlZEFycmF5KFxuICAgIGltYWdlRGF0YTogVHlwZWRBcnJheSxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlRnJvbVR5cGVkQXJyYXkoaW1hZ2VEYXRhLCB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBjb21wcmVzc2VkIHRleHR1cmUgZnJvbSBwcmUtdHJhbnNjb2RlZCB0ZXh0dXJlIGRhdGEgZm9yIG11bHRpcGxlIG1pcCBsZXZlbHMuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdmFyaW91cyBjb21wcmVzc2VkIHRleHR1cmUgZm9ybWF0cyBhbmQgdXBsb2FkcyB0aGUgZGF0YSB0byBHUFUuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlRGF0YUFycmF5IC0gQXJyYXkgb2YgdGV4dHVyZSBkYXRhIGZvciBlYWNoIG1pcG1hcCBsZXZlbFxuICAgKiBAcGFyYW0gY29tcHJlc3Npb25UZXh0dXJlVHlwZSAtIFRoZSBjb21wcmVzc2lvbiBmb3JtYXQgdHlwZSAoZS5nLiwgRFhULCBFVEMsIEFTVEMpXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIGNvbXByZXNzZWQgdGV4dHVyZVxuICAgKi9cbiAgYXN5bmMgY3JlYXRlQ29tcHJlc3NlZFRleHR1cmUoXG4gICAgdGV4dHVyZURhdGFBcnJheTogVGV4dHVyZURhdGFbXSxcbiAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlOiBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bVxuICApOiBQcm9taXNlPFdlYkdMUmVzb3VyY2VIYW5kbGU+IHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlKHRleHR1cmVEYXRhQXJyYXksIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBjb21wcmVzc2VkIHRleHR1cmUgZnJvbSBhIEJhc2lzIFVuaXZlcnNhbCBmaWxlLlxuICAgKiBUaGlzIG1ldGhvZCBhdXRvbWF0aWNhbGx5IGRldGVjdHMgdGhlIGJlc3QgY29tcHJlc3Npb24gZm9ybWF0IHN1cHBvcnRlZCBieSB0aGUgaGFyZHdhcmVcbiAgICogYW5kIHRyYW5zY29kZXMgdGhlIEJhc2lzIGZpbGUgYWNjb3JkaW5nbHkuXG4gICAqXG4gICAqIEBwYXJhbSBiYXNpc0ZpbGUgLSBUaGUgQmFzaXMgVW5pdmVyc2FsIGZpbGUgY29udGFpbmluZyB0aGUgY29tcHJlc3NlZCB0ZXh0dXJlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0ZXh0dXJlIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuYm9yZGVyIC0gQm9yZGVyIHdpZHRoIChtdXN0IGJlIDAgaW4gV2ViR0wpXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgY29tcHJlc3NlZCB0ZXh0dXJlXG4gICAqL1xuICBjcmVhdGVDb21wcmVzc2VkVGV4dHVyZUZyb21CYXNpcyhcbiAgICBiYXNpc0ZpbGU6IEJhc2lzRmlsZSxcbiAgICB7XG4gICAgICBib3JkZXIsXG4gICAgfToge1xuICAgICAgYm9yZGVyOiBTaXplO1xuICAgIH1cbiAgKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVDb21wcmVzc2VkVGV4dHVyZUZyb21CYXNpcyhiYXNpc0ZpbGUsIHsgYm9yZGVyIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgZnJhbWVidWZmZXIgb2JqZWN0IGZvciBvZmYtc2NyZWVuIHJlbmRlcmluZy5cbiAgICogRnJhbWVidWZmZXJzIGFyZSB1c2VkIGZvciByZW5kZXItdG8tdGV4dHVyZSBvcGVyYXRpb25zIGFuZCBwb3N0LXByb2Nlc3NpbmcgZWZmZWN0cy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCBmcmFtZWJ1ZmZlciBvYmplY3RcbiAgICovXG4gIGNyZWF0ZUZyYW1lQnVmZmVyT2JqZWN0KCkge1xuICAgIHJldHVybiB0aGlzLl9fZnJhbWVidWZmZXJzLmNyZWF0ZUZyYW1lQnVmZmVyT2JqZWN0KCk7XG4gIH1cblxuICAvKipcbiAgICogQXR0YWNoZXMgYSBjb2xvciBidWZmZXIgKHRleHR1cmUgb3IgcmVuZGVyYnVmZmVyKSB0byBhIGZyYW1lYnVmZmVyIG9iamVjdC5cbiAgICogVGhpcyBtZXRob2Qgc3VwcG9ydHMgYm90aCByZWd1bGFyIHRleHR1cmVzIGFuZCBtdWx0aXZpZXcgVlIgdGV4dHVyZXMuXG4gICAqXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciAtIFRoZSBmcmFtZWJ1ZmZlciB0byBhdHRhY2ggdG9cbiAgICogQHBhcmFtIGF0dGFjaG1lbnRJbmRleCAtIFRoZSBjb2xvciBhdHRhY2htZW50IGluZGV4ICgwLWJhc2VkKVxuICAgKiBAcGFyYW0gcmVuZGVyYWJsZSAtIFRoZSB0ZXh0dXJlIG9yIHJlbmRlcmJ1ZmZlciB0byBhdHRhY2hcbiAgICovXG4gIGF0dGFjaENvbG9yQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChmcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIGF0dGFjaG1lbnRJbmRleDogSW5kZXgsIHJlbmRlcmFibGU6IElSZW5kZXJhYmxlKSB7XG4gICAgdGhpcy5fX2ZyYW1lYnVmZmVycy5hdHRhY2hDb2xvckJ1ZmZlclRvRnJhbWVCdWZmZXJPYmplY3QoZnJhbWVidWZmZXIsIGF0dGFjaG1lbnRJbmRleCwgcmVuZGVyYWJsZSk7XG4gIH1cblxuICAvKipcbiAgICogQXR0YWNoZXMgYSBzcGVjaWZpYyBsYXllciBvZiBhIHRleHR1cmUgYXJyYXkgdG8gYSBmcmFtZWJ1ZmZlciBvYmplY3QuXG4gICAqIFRoaXMgbWV0aG9kIGlzIHVzZWZ1bCBmb3IgcmVuZGVyaW5nIHRvIGluZGl2aWR1YWwgbGF5ZXJzIG9mIGEgdGV4dHVyZSBhcnJheS5cbiAgICpcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIC0gVGhlIGZyYW1lYnVmZmVyIHRvIGF0dGFjaCB0b1xuICAgKiBAcGFyYW0gYXR0YWNobWVudEluZGV4IC0gVGhlIGNvbG9yIGF0dGFjaG1lbnQgaW5kZXggKDAtYmFzZWQpXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIC0gVGhlIHRleHR1cmUgYXJyYXkgdG8gYXR0YWNoXG4gICAqIEBwYXJhbSBsYXllckluZGV4IC0gVGhlIGxheWVyIGluZGV4IHdpdGhpbiB0aGUgdGV4dHVyZSBhcnJheVxuICAgKiBAcGFyYW0gbWlwTGV2ZWwgLSBUaGUgbWlwIGxldmVsIHRvIGF0dGFjaFxuICAgKi9cbiAgYXR0YWNoQ29sb3JCdWZmZXJMYXllclRvRnJhbWVCdWZmZXJPYmplY3QoXG4gICAgZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLFxuICAgIGF0dGFjaG1lbnRJbmRleDogSW5kZXgsXG4gICAgcmVuZGVyYWJsZTogSVJlbmRlcmFibGUsXG4gICAgbGF5ZXJJbmRleDogSW5kZXgsXG4gICAgbWlwTGV2ZWw6IEluZGV4XG4gICkge1xuICAgIHRoaXMuX19mcmFtZWJ1ZmZlcnMuYXR0YWNoQ29sb3JCdWZmZXJMYXllclRvRnJhbWVCdWZmZXJPYmplY3QoXG4gICAgICBmcmFtZWJ1ZmZlcixcbiAgICAgIGF0dGFjaG1lbnRJbmRleCxcbiAgICAgIHJlbmRlcmFibGUsXG4gICAgICBsYXllckluZGV4LFxuICAgICAgbWlwTGV2ZWxcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIGEgc3BlY2lmaWMgZmFjZSBvZiBhIGN1YmUgdGV4dHVyZSB0byBhIGZyYW1lYnVmZmVyIG9iamVjdC5cbiAgICogVGhpcyBtZXRob2QgaXMgdXNlZCBmb3IgcmVuZGVyaW5nIHRvIGluZGl2aWR1YWwgZmFjZXMgb2YgY3ViZSBtYXBzLlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSBhdHRhY2htZW50SW5kZXggLSBUaGUgY29sb3IgYXR0YWNobWVudCBpbmRleCAoMC1iYXNlZClcbiAgICogQHBhcmFtIGZhY2VJbmRleCAtIFRoZSBjdWJlIGZhY2UgaW5kZXggKDAtNTogK1gsIC1YLCArWSwgLVksICtaLCAtWilcbiAgICogQHBhcmFtIG1pcExldmVsIC0gVGhlIG1pcCBsZXZlbCB0byBhdHRhY2hcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgLSBUaGUgY3ViZSB0ZXh0dXJlIHRvIGF0dGFjaFxuICAgKi9cbiAgYXR0YWNoQ29sb3JCdWZmZXJDdWJlVG9GcmFtZUJ1ZmZlck9iamVjdChcbiAgICBmcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsXG4gICAgYXR0YWNobWVudEluZGV4OiBJbmRleCxcbiAgICBmYWNlSW5kZXg6IEluZGV4LFxuICAgIG1pcExldmVsOiBJbmRleCxcbiAgICByZW5kZXJhYmxlOiBJUmVuZGVyYWJsZVxuICApIHtcbiAgICB0aGlzLl9fZnJhbWVidWZmZXJzLmF0dGFjaENvbG9yQnVmZmVyQ3ViZVRvRnJhbWVCdWZmZXJPYmplY3QoXG4gICAgICBmcmFtZWJ1ZmZlcixcbiAgICAgIGF0dGFjaG1lbnRJbmRleCxcbiAgICAgIGZhY2VJbmRleCxcbiAgICAgIG1pcExldmVsLFxuICAgICAgcmVuZGVyYWJsZVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogQXR0YWNoZXMgYSBkZXB0aCBidWZmZXIgdG8gYSBmcmFtZWJ1ZmZlciBvYmplY3QuXG4gICAqXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciAtIFRoZSBmcmFtZWJ1ZmZlciB0byBhdHRhY2ggdG9cbiAgICogQHBhcmFtIHJlbmRlcmFibGUgLSBUaGUgZGVwdGggdGV4dHVyZSBvciByZW5kZXJidWZmZXIgdG8gYXR0YWNoXG4gICAqL1xuICBhdHRhY2hEZXB0aEJ1ZmZlclRvRnJhbWVCdWZmZXJPYmplY3QoZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCByZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSkge1xuICAgIHRoaXMuX19mcmFtZWJ1ZmZlcnMuYXR0YWNoRGVwdGhCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KGZyYW1lYnVmZmVyLCByZW5kZXJhYmxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBdHRhY2hlcyBhIHN0ZW5jaWwgYnVmZmVyIHRvIGEgZnJhbWVidWZmZXIgb2JqZWN0LlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIC0gVGhlIHN0ZW5jaWwgdGV4dHVyZSBvciByZW5kZXJidWZmZXIgdG8gYXR0YWNoXG4gICAqL1xuICBhdHRhY2hTdGVuY2lsQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChmcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIHJlbmRlcmFibGU6IElSZW5kZXJhYmxlKSB7XG4gICAgdGhpcy5fX2ZyYW1lYnVmZmVycy5hdHRhY2hTdGVuY2lsQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChmcmFtZWJ1ZmZlciwgcmVuZGVyYWJsZSk7XG4gIH1cblxuICAvKipcbiAgICogQXR0YWNoZXMgYSBjb21iaW5lZCBkZXB0aC1zdGVuY2lsIGJ1ZmZlciB0byBhIGZyYW1lYnVmZmVyIG9iamVjdC5cbiAgICpcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIC0gVGhlIGZyYW1lYnVmZmVyIHRvIGF0dGFjaCB0b1xuICAgKiBAcGFyYW0gcmVuZGVyYWJsZSAtIFRoZSBkZXB0aC1zdGVuY2lsIHRleHR1cmUgb3IgcmVuZGVyYnVmZmVyIHRvIGF0dGFjaFxuICAgKi9cbiAgYXR0YWNoRGVwdGhTdGVuY2lsQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChmcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIHJlbmRlcmFibGU6IElSZW5kZXJhYmxlKSB7XG4gICAgdGhpcy5fX2ZyYW1lYnVmZmVycy5hdHRhY2hEZXB0aFN0ZW5jaWxCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KGZyYW1lYnVmZmVyLCByZW5kZXJhYmxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgUmVuZGVyYnVmZmVyXG4gICAqL1xuICBjcmVhdGVSZW5kZXJCdWZmZXIoXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplLFxuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bSxcbiAgICBpc01TQUE6IGJvb2xlYW4sXG4gICAgc2FtcGxlQ291bnRNU0FBOiBDb3VudFxuICApIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lYnVmZmVycy5jcmVhdGVSZW5kZXJCdWZmZXIod2lkdGgsIGhlaWdodCwgaW50ZXJuYWxGb3JtYXQsIGlzTVNBQSwgc2FtcGxlQ291bnRNU0FBKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBzZXQgZHJhd1RhcmdldHNcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyXG4gICAqL1xuICBzZXREcmF3VGFyZ2V0cyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgdGhpcy5fX2ZyYW1lYnVmZmVycy5zZXREcmF3VGFyZ2V0cyhyZW5kZXJQYXNzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBiaW5kIEZyYW1lYnVmZmVyXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlclxuICAgKi9cbiAgYmluZEZyYW1lYnVmZmVyKGZyYW1lYnVmZmVyPzogRnJhbWVCdWZmZXIpIHtcbiAgICB0aGlzLl9fZnJhbWVidWZmZXJzLmJpbmRGcmFtZWJ1ZmZlcihmcmFtZWJ1ZmZlcik7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgUmVuZGVyVGFyZ2V0VGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW0wXG4gICAqIEByZXR1cm5zXG4gICAqL1xuICBjcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlKHtcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgICBmb3JtYXQsXG4gIH06IHtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQ7XG4gICAgZm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgfSkge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZSh7IHdpZHRoLCBoZWlnaHQsIG1pcExldmVsQ291bnQsIGZvcm1hdCB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgYSBSZW5kZXJUYXJnZXRUZXh0dXJlQXJyYXlcbiAgICogQHBhcmFtIHBhcmFtMFxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZUFycmF5KHtcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgYXJyYXlMZW5ndGgsXG4gIH06IHtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIGFycmF5TGVuZ3RoOiBDb3VudDtcbiAgfSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZUFycmF5KHsgd2lkdGgsIGhlaWdodCwgaW50ZXJuYWxGb3JtYXQsIGFycmF5TGVuZ3RoIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIFJlbmRlclRhcmdldFRleHR1cmVDdWJlXG4gICAqIEBwYXJhbSBwYXJhbTBcbiAgICogQHJldHVybnNcbiAgICovXG4gIGNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmVDdWJlKHtcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgICBmb3JtYXQsXG4gIH06IHtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogU2l6ZTtcbiAgICBmb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICB9KSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSh7IHdpZHRoLCBoZWlnaHQsIG1pcExldmVsQ291bnQsIGZvcm1hdCB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgYSBDdWJlVGV4dHVyZVxuICAgKlxuICAgKiBAcGFyYW0gbWlwTGV2ZWxDb3VudFxuICAgKiBAcGFyYW0gaW1hZ2VzXG4gICAqIEBwYXJhbSB3aWR0aFxuICAgKiBAcGFyYW0gaGVpZ2h0XG4gICAqIEByZXR1cm5zIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgY3JlYXRlQ3ViZVRleHR1cmUoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQsXG4gICAgaW1hZ2VzOiBBcnJheTx7XG4gICAgICBwb3NYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgfT4sXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplXG4gICk6IFtudW1iZXIsIFNhbXBsZXJdIHtcbiAgICByZXR1cm4gdGhpcy5fX2N1YmVUZXh0dXJlcy5jcmVhdGVDdWJlVGV4dHVyZShlbmdpbmUsIG1pcExldmVsQ291bnQsIGltYWdlcywgd2lkdGgsIGhlaWdodCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlIEN1YmUgVGV4dHVyZSBmcm9tIGltYWdlIGZpbGVzLlxuICAgKiBAcGFyYW0gYmFzZVVyaSB0aGUgYmFzZSB1cmkgdG8gbG9hZCBpbWFnZXM7XG4gICAqIEBwYXJhbSBtaXBMZXZlbENvdW50IHRoZSBudW1iZXIgb2YgbWlwIGxldmVscyAoaW5jbHVkZSByb290IGxldmVsKS4gaWYgbm8gbWlwbWFwLCB0aGUgdmFsdWUgc2hvdWxkIGJlIDE7XG4gICAqIEByZXR1cm5zIHRoZSBXZWJHTFJlc291cmNlSGFuZGxlIGZvciB0aGUgZ2VuZXJhdGVkIEN1YmUgVGV4dHVyZVxuICAgKi9cbiAgY3JlYXRlQ3ViZVRleHR1cmVGcm9tRmlsZXMoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgYmFzZVVyaTogc3RyaW5nLFxuICAgIG1pcExldmVsQ291bnQ6IENvdW50LFxuICAgIGlzTmFtZVBvc05lZzogYm9vbGVhbixcbiAgICBoZHJpRm9ybWF0OiBIZHJpRm9ybWF0RW51bVxuICApIHtcbiAgICByZXR1cm4gdGhpcy5fX2N1YmVUZXh0dXJlcy5jcmVhdGVDdWJlVGV4dHVyZUZyb21GaWxlcyhlbmdpbmUsIGJhc2VVcmksIG1pcExldmVsQ291bnQsIGlzTmFtZVBvc05lZywgaGRyaUZvcm1hdCk7XG4gIH1cblxuICBjcmVhdGVDdWJlVGV4dHVyZUZyb21CYXNpcyhcbiAgICBiYXNpc0ZpbGU6IEJhc2lzRmlsZSxcbiAgICBvcHRpb25zOiBQYXJhbWV0ZXJzPFdlYkdMQ3ViZVRleHR1cmVzWydjcmVhdGVDdWJlVGV4dHVyZUZyb21CYXNpcyddPlsxXVxuICApIHtcbiAgICByZXR1cm4gdGhpcy5fX2N1YmVUZXh0dXJlcy5jcmVhdGVDdWJlVGV4dHVyZUZyb21CYXNpcyhiYXNpc0ZpbGUsIG9wdGlvbnMpO1xuICB9XG5cbiAgc2V0V2ViR0xUZXh0dXJlRGlyZWN0bHkod2ViR0xUZXh0dXJlOiBXZWJHTFRleHR1cmUpIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLnNldFdlYkdMVGV4dHVyZURpcmVjdGx5KHdlYkdMVGV4dHVyZSk7XG4gIH1cblxuICBhc3luYyBjcmVhdGVUZXh0dXJlRnJvbURhdGFVcmkoXG4gICAgZGF0YVVyaTogc3RyaW5nLFxuICAgIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgICB9XG4gICk6IFByb21pc2U8V2ViR0xSZXNvdXJjZUhhbmRsZT4ge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZUZyb21EYXRhVXJpKGRhdGFVcmksIHsgaW50ZXJuYWxGb3JtYXQsIGZvcm1hdCwgdHlwZSwgZ2VuZXJhdGVNaXBtYXAgfSk7XG4gIH1cblxuICB1cGRhdGVUZXh0dXJlKFxuICAgIHRleHR1cmVVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgdGV4dHVyZURhdGE6IERpcmVjdFRleHR1cmVEYXRhLFxuICAgIHtcbiAgICAgIGxldmVsLFxuICAgICAgb2Zmc2V0WCxcbiAgICAgIG9mZnNldFksXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgfToge1xuICAgICAgbGV2ZWw6IEluZGV4O1xuICAgICAgb2Zmc2V0WDogT2Zmc2V0O1xuICAgICAgb2Zmc2V0WTogT2Zmc2V0O1xuICAgICAgd2lkdGg6IFNpemU7XG4gICAgICBoZWlnaHQ6IFNpemU7XG4gICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bTtcbiAgICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgIH1cbiAgKSB7XG4gICAgdGhpcy5fX3RleHR1cmVzLnVwZGF0ZVRleHR1cmUodGV4dHVyZVVpZCwgdGV4dHVyZURhdGEsIHsgbGV2ZWwsIG9mZnNldFgsIG9mZnNldFksIHdpZHRoLCBoZWlnaHQsIGZvcm1hdCwgdHlwZSB9KTtcbiAgfVxuXG4gIGRlbGV0ZUZyYW1lQnVmZmVyT2JqZWN0KGZyYW1lQnVmZmVyT2JqZWN0SGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX2ZyYW1lYnVmZmVycy5kZWxldGVGcmFtZUJ1ZmZlck9iamVjdChmcmFtZUJ1ZmZlck9iamVjdEhhbmRsZSk7XG4gIH1cblxuICBkZWxldGVSZW5kZXJCdWZmZXIocmVuZGVyQnVmZmVyVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX2ZyYW1lYnVmZmVycy5kZWxldGVSZW5kZXJCdWZmZXIocmVuZGVyQnVmZmVyVWlkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS5cbiAgICpcbiAgICogQHBhcmFtIF90ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIC0xXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlVmlldzJkKF90ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlVmlldzJkKF90ZXh0dXJlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS5cbiAgICpcbiAgICogQHBhcmFtIF90ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIC0xXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0KF90ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0KF90ZXh0dXJlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS5cbiAgICpcbiAgICogQHBhcmFtIF90ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBjdWJlIHRleHR1cmVcbiAgICogQHJldHVybnMgLTFcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVWaWV3Q3ViZShfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVZpZXdDdWJlKF90ZXh0dXJlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS5cbiAgICpcbiAgICogQHBhcmFtIF90ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBhcnJheSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBfYXJyYXlMYXllckNvdW50IC0gTnVtYmVyIG9mIGxheWVycyBvZiB0aGUgdmlld1xuICAgKiBAcmV0dXJucyAtMVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5KF90ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLCBfYXJyYXlMYXllckNvdW50OiBDb3VudCk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5KF90ZXh0dXJlSGFuZGxlLCBfYXJyYXlMYXllckNvdW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS4gTGF5ZXJzIGFyZSBhdHRhY2hlZCB3aXRoXG4gICAqIGF0dGFjaENvbG9yQnVmZmVyTGF5ZXJUb0ZyYW1lQnVmZmVyT2JqZWN0IGluc3RlYWQuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgYXJyYXkgdGV4dHVyZVxuICAgKiBAcGFyYW0gX2FycmF5SWR4IC0gTGF5ZXIgdG8gcmVuZGVyIHRvXG4gICAqIEBwYXJhbSBfbWlwTGV2ZWwgLSBNaXAgbGV2ZWwgdG8gcmVuZGVyIHRvXG4gICAqIEByZXR1cm5zIC0xXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlVmlldzJkQXJyYXlBc1JlbmRlclRhcmdldChcbiAgICBfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBfYXJyYXlJZHg6IEluZGV4LFxuICAgIF9taXBMZXZlbDogSW5kZXhcbiAgKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlVmlldzJkQXJyYXlBc1JlbmRlclRhcmdldChfdGV4dHVyZUhhbmRsZSwgX2FycmF5SWR4LCBfbWlwTGV2ZWwpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdlYkdMIGhhcyBubyB0ZXh0dXJlIHZpZXdzOiByZXR1cm5zIC0xLiBGYWNlcyBhcmUgYXR0YWNoZWQgd2l0aFxuICAgKiBhdHRhY2hDb2xvckJ1ZmZlckN1YmVUb0ZyYW1lQnVmZmVyT2JqZWN0IGluc3RlYWQuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgY3ViZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBfZmFjZUlkeCAtIEZhY2UgdG8gcmVuZGVyIHRvXG4gICAqIEBwYXJhbSBfbWlwTGV2ZWwgLSBNaXAgbGV2ZWwgdG8gcmVuZGVyIHRvXG4gICAqIEByZXR1cm5zIC0xXG4gICAqL1xuICBjcmVhdGVDdWJlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldChcbiAgICBfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBfZmFjZUlkeDogSW5kZXgsXG4gICAgX21pcExldmVsOiBJbmRleFxuICApOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZUN1YmVUZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0KF90ZXh0dXJlSGFuZGxlLCBfZmFjZUlkeCwgX21pcExldmVsKTtcbiAgfVxuXG4gIGRlbGV0ZVRleHR1cmUodGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuX190ZXh0dXJlcy5kZWxldGVUZXh0dXJlKHRleHR1cmVIYW5kbGUpO1xuICB9XG5cbiAgZ2VuZXJhdGVNaXBtYXBzMmQodGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSwgd2lkdGg6IG51bWJlciwgaGVpZ2h0OiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLl9fdGV4dHVyZXMuZ2VuZXJhdGVNaXBtYXBzMmQodGV4dHVyZUhhbmRsZSwgd2lkdGgsIGhlaWdodCk7XG4gIH1cblxuICBnZW5lcmF0ZU1pcG1hcHNDdWJlKHRleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsIF93aWR0aDogbnVtYmVyLCBfaGVpZ2h0OiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLl9fdGV4dHVyZXMuZ2VuZXJhdGVNaXBtYXBzQ3ViZSh0ZXh0dXJlSGFuZGxlLCBfd2lkdGgsIF9oZWlnaHQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHRoZSBwaXhlbHMgb2YgYSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgYXMgUkdCQTgsIGZyb20gdGhlIGZyYW1lIGJ1ZmZlciBvYmplY3QgaXQgaXMgYXR0YWNoZWQgdG8uXG4gICAqIE5vcm1hbGl6ZWQgZml4ZWQtcG9pbnQgYnVmZmVycyBhcmUgcmVhZCBhcyBzdG9yZWQ7IGZsb2F0aW5nLXBvaW50IGJ1ZmZlcnMgYXJlIGNsYW1wZWQgdG8gWzAsIDFdIGFuZCBjb252ZXJ0ZWRcbiAgICogdG8gOCBiaXRzLCBhcyB0aGUgV2ViR1BVIGJhY2tlbmQgZG9lcy5cbiAgICpcbiAgICogQHBhcmFtIF90ZXh0dXJlSGFuZGxlIC0gTm90IHVzZWQ6IHRoZSB0ZXh0dXJlIGlzIHJlYWQgdGhyb3VnaCBpdHMgZnJhbWUgYnVmZmVyIG9iamVjdFxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGZyYW1lQnVmZmVyVWlkIC0gSGFuZGxlIHRvIHRoZSBmcmFtZSBidWZmZXIgb2JqZWN0IHRoZSB0ZXh0dXJlIGlzIGF0dGFjaGVkIHRvXG4gICAqIEBwYXJhbSBjb2xvckF0dGFjaG1lbnRJbmRleCAtIEluZGV4IG9mIHRoZSBjb2xvciBhdHRhY2htZW50IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgcGl4ZWwgZGF0YSwgYHdpZHRoICogNGAgYnl0ZXMgcGVyIHJvdywgc3RhcnRpbmcgZnJvbSB0aGUgYm90dG9tIHJvd1xuICAgKi9cbiAgYXN5bmMgZ2V0VGV4dHVyZVBpeGVsRGF0YShcbiAgICBfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGZyYW1lQnVmZmVyVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIGNvbG9yQXR0YWNobWVudEluZGV4OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5nZXRUZXh0dXJlUGl4ZWxEYXRhKF90ZXh0dXJlSGFuZGxlLCB3aWR0aCwgaGVpZ2h0LCBmcmFtZUJ1ZmZlclVpZCwgY29sb3JBdHRhY2htZW50SW5kZXgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHBpeGVsIGRhdGEgZnJvbSBhIHNwZWNpZmljIGZhY2Ugb2YgYSBjdWJlIHRleHR1cmUuXG4gICAqIFRoaXMgY3JlYXRlcyBhIHRlbXBvcmFyeSBmcmFtZWJ1ZmZlciwgYXR0YWNoZXMgdGhlIGN1YmUgZmFjZSwgYW5kIHJlYWRzIHRoZSBwaXhlbHMuXG4gICAqIEZvciBmbG9hdGluZy1wb2ludCB0ZXh0dXJlcyAoSERSKSwgaXQgdXNlcyBhIHNoYWRlci1iYXNlZCBhcHByb2FjaCB0byBzYW1wbGUgYW5kIGNvbnZlcnQuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBjdWJlIHRleHR1cmVcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSBmYWNlIHRleHR1cmVcbiAgICogQHBhcmFtIGZhY2VJbmRleCAtIEluZGV4IG9mIHRoZSBjdWJlIGZhY2UgKDA9K1gsIDE9LVgsIDI9K1ksIDM9LVksIDQ9K1osIDU9LVopXG4gICAqIEByZXR1cm5zIFByb21pc2UgcmVzb2x2aW5nIHRvIHRoZSBwaXhlbCBkYXRhIGFzIGEgVWludDhBcnJheSAoUkdCQSBmb3JtYXQpXG4gICAqL1xuICBnZXRDdWJlVGV4dHVyZVBpeGVsRGF0YShcbiAgICB0ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXIsXG4gICAgZmFjZUluZGV4OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgcmV0dXJuIHRoaXMuX19jdWJlVGV4dHVyZXMuZ2V0Q3ViZVRleHR1cmVQaXhlbERhdGEodGV4dHVyZUhhbmRsZSwgd2lkdGgsIGhlaWdodCwgZmFjZUluZGV4KTtcbiAgfVxuXG4gIGNyZWF0ZVVuaWZvcm1CdWZmZXJXaXRoQnVmZmVyVmlldyhidWZmZXJWaWV3OiBUeXBlZEFycmF5IHwgRGF0YVZpZXcpIHtcbiAgICByZXR1cm4gdGhpcy5fX3VuaWZvcm1CdWZmZXJzLmNyZWF0ZVVuaWZvcm1CdWZmZXJXaXRoQnVmZmVyVmlldyhidWZmZXJWaWV3KTtcbiAgfVxuXG4gIHVwZGF0ZVVuaWZvcm1CdWZmZXIodWJvVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLCB0eXBlZEFycmF5OiBUeXBlZEFycmF5LCBvZmZzZXRCeXRlOiBCeXRlLCBhcnJheUxlbmd0aDogQnl0ZSkge1xuICAgIHRoaXMuX191bmlmb3JtQnVmZmVycy51cGRhdGVVbmlmb3JtQnVmZmVyKHVib1VpZCwgdHlwZWRBcnJheSwgb2Zmc2V0Qnl0ZSwgYXJyYXlMZW5ndGgpO1xuICB9XG5cbiAgZGVsZXRlVW5pZm9ybUJ1ZmZlcih1Ym9VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fdW5pZm9ybUJ1ZmZlcnMuZGVsZXRlVW5pZm9ybUJ1ZmZlcih1Ym9VaWQpO1xuICB9XG5cbiAgc2V0dXBVbmlmb3JtQnVmZmVyRGF0YUFyZWEodHlwZWRBcnJheT86IFR5cGVkQXJyYXkpIHtcbiAgICByZXR1cm4gdGhpcy5fX3VuaWZvcm1CdWZmZXJzLnNldHVwVW5pZm9ybUJ1ZmZlckRhdGFBcmVhKHR5cGVkQXJyYXkpO1xuICB9XG5cbiAgc2V0VW5pZm9ybUJsb2NrQmluZGluZ0Zvck1vcnBoT2Zmc2V0c0FuZFdlaWdodHMoXG4gICAgc2hhZGVyUHJvZ3JhbVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBtb3JwaE9mZnNldHNVQk9VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgbW9ycGhXZWlnaHRzVUJPVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlXG4gICkge1xuICAgIHRoaXMuX191bmlmb3JtQnVmZmVycy5zZXRVbmlmb3JtQmxvY2tCaW5kaW5nRm9yTW9ycGhPZmZzZXRzQW5kV2VpZ2h0cyhcbiAgICAgIHNoYWRlclByb2dyYW1VaWQsXG4gICAgICBtb3JwaE9mZnNldHNVQk9VaWQsXG4gICAgICBtb3JwaFdlaWdodHNVQk9VaWRcbiAgICApO1xuICB9XG5cbiAgc2V0VW5pZm9ybUJsb2NrQmluZGluZ0Zvck1vcnBoT2Zmc2V0c0FuZFdlaWdodHNXaXRob3V0U2hhZGVyUHJvZ3JhbShcbiAgICBtb3JwaE9mZnNldHNVQk9VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgbW9ycGhXZWlnaHRzVUJPVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlXG4gICkge1xuICAgIHRoaXMuX191bmlmb3JtQnVmZmVycy5zZXRVbmlmb3JtQmxvY2tCaW5kaW5nRm9yTW9ycGhPZmZzZXRzQW5kV2VpZ2h0c1dpdGhvdXRTaGFkZXJQcm9ncmFtKFxuICAgICAgbW9ycGhPZmZzZXRzVUJPVWlkLFxuICAgICAgbW9ycGhXZWlnaHRzVUJPVWlkXG4gICAgKTtcbiAgfVxuXG4gIGdldEdsc2xSZW5kZXJUYXJnZXRCZWdpblN0cmluZyhyZW5kZXJUYXJnZXROdW1iZXI6IG51bWJlcikge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyUHJvZ3JhbXMuZ2V0R2xzbFJlbmRlclRhcmdldEJlZ2luU3RyaW5nKHJlbmRlclRhcmdldE51bWJlcik7XG4gIH1cblxuICBnZXRHbHNsRGF0YVVCT0RlZmluaXRpb25TdHJpbmcoKTogc3RyaW5nIHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlclByb2dyYW1zLmdldEdsc2xEYXRhVUJPRGVmaW5pdGlvblN0cmluZygpO1xuICB9XG5cbiAgZ2V0R2xzbERhdGFVQk9WZWM0U2l6ZVN0cmluZygpOiBzdHJpbmcge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyUHJvZ3JhbXMuZ2V0R2xzbERhdGFVQk9WZWM0U2l6ZVN0cmluZygpO1xuICB9XG5cbiAgY3JlYXRlVHJhbnNmb3JtRmVlZGJhY2soKSB7XG4gICAgcmV0dXJuIHRoaXMuX19kcmF3U3RhdGUuY3JlYXRlVHJhbnNmb3JtRmVlZGJhY2soKTtcbiAgfVxuXG4gIGRlbGV0ZVRyYW5zZm9ybUZlZWRiYWNrKHRyYW5zZm9ybUZlZWRiYWNrVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX2RyYXdTdGF0ZS5kZWxldGVUcmFuc2Zvcm1GZWVkYmFjayh0cmFuc2Zvcm1GZWVkYmFja1VpZCk7XG4gIH1cblxuICBzZXRWaWV3cG9ydChlbmdpbmU6IEVuZ2luZSwgdmlld3BvcnQ/OiBWZWN0b3I0KSB7XG4gICAgdGhpcy5fX2RyYXdTdGF0ZS5zZXRWaWV3cG9ydChlbmdpbmUsIHZpZXdwb3J0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBsaWVzIHRoZSBzY2lzc29yIHJlY3RhbmdsZSBvZiBhIHJlbmRlciBwYXNzIChhIGN1bGxpbmcgaGludCBmb3IgdGhlIGRyYXcpLlxuICAgKlxuICAgKiBUaGUgcmVjdGFuZ2xlIHVzZXMgYSB0b3AtbGVmdCBvcmlnaW47IFdlYkdMJ3Mgc2Npc3NvciBvcmlnaW4gaXMgdGhlIGJvdHRvbS1sZWZ0LFxuICAgKiBzbyB0aGUgeSBjb29yZGluYXRlIGlzIGZsaXBwZWQgYWdhaW5zdCB0aGUgcmVuZGVyIHRhcmdldCBoZWlnaHQuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHBhc3Mgd2hvc2Ugc2Npc3NvciByZWN0YW5nbGUgaXMgYXBwbGllZCwgb3IgdW5kZWZpbmVkXG4gICAqIHRvIHJlbmRlciB0aGUgd2hvbGUgdGFyZ2V0XG4gICAqL1xuICBzZXRTY2lzc29yUmVjdChyZW5kZXJQYXNzPzogUmVuZGVyUGFzcykge1xuICAgIHRoaXMuX19kcmF3U3RhdGUuc2V0U2Npc3NvclJlY3QocmVuZGVyUGFzcyk7XG4gIH1cblxuICBjbGVhckZyYW1lQnVmZmVyKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBfID0gMCkge1xuICAgIHRoaXMuX19kcmF3U3RhdGUuY2xlYXJGcmFtZUJ1ZmZlcihlbmdpbmUsIHJlbmRlclBhc3MsIF8pO1xuICB9XG5cbiAgZGVsZXRlVmVydGV4RGF0YVJlc291cmNlcyh2ZXJ0ZXhIYW5kbGVzOiBWZXJ0ZXhIYW5kbGVzKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLmRlbGV0ZVZlcnRleERhdGFSZXNvdXJjZXModmVydGV4SGFuZGxlcyk7XG4gIH1cblxuICBkZWxldGVWZXJ0ZXhBcnJheSh2YW9IYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuZGVsZXRlVmVydGV4QXJyYXkodmFvSGFuZGxlKTtcbiAgfVxuXG4gIGRlbGV0ZVZlcnRleEJ1ZmZlcih2Ym9VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuZGVsZXRlVmVydGV4QnVmZmVyKHZib1VpZCk7XG4gIH1cblxuICByZXNpemVDYW52YXMod2lkdGg6IFNpemUsIGhlaWdodDogU2l6ZSkge1xuICAgIHRoaXMuX19kcmF3U3RhdGUucmVzaXplQ2FudmFzKHdpZHRoLCBoZWlnaHQpO1xuICB9XG5cbiAgZ2V0Q2FudmFzU2l6ZSgpOiBbU2l6ZSwgU2l6ZV0ge1xuICAgIHJldHVybiBbdGhpcy5fX2dsdyEuY2FudmFzLndpZHRoLCB0aGlzLl9fZ2x3IS5jYW52YXMuaGVpZ2h0XTtcbiAgfVxuXG4gIGdldE1heE1hdGVyaWFsVGV4dHVyZXNQZXJTaGFkZXJTdGFnZSgpOiB7IHJlYWRvbmx5IHZlcnRleDogbnVtYmVyOyByZWFkb25seSBwaXhlbDogbnVtYmVyIH0gfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuICAgIC8vIEEgbG9zdCBjb250ZXh0IHJldHVybnMgbnVsbCBmb3IgZXZlcnkgcGFyYW1ldGVyLlxuICAgIGNvbnN0IHZlcnRleCA9IGdsLmdldFBhcmFtZXRlcihnbC5NQVhfVkVSVEVYX1RFWFRVUkVfSU1BR0VfVU5JVFMpIGFzIG51bWJlciB8IG51bGw7XG4gICAgY29uc3QgcGl4ZWwgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuTUFYX1RFWFRVUkVfSU1BR0VfVU5JVFMpIGFzIG51bWJlciB8IG51bGw7XG4gICAgaWYgKHZlcnRleCA9PSBudWxsIHx8IHBpeGVsID09IG51bGwpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIC8vIEJvdGggc3RhZ2VzIHJlYWQgdGhlIGRhdGEgdGV4dHVyZSAodW5pdCAwKS5cbiAgICByZXR1cm4geyB2ZXJ0ZXg6IHZlcnRleCAtIDEsIHBpeGVsOiBwaXhlbCAtIDEgfTtcbiAgfVxuXG4gIHN3aXRjaERlcHRoVGVzdChmbGFnOiBib29sZWFuKSB7XG4gICAgdGhpcy5fX2RyYXdTdGF0ZS5zd2l0Y2hEZXB0aFRlc3QoZmxhZyk7XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgYSByZWdpb24gb2YgbWlwIGxldmVsIDAgb2YgYSAyRCB0ZXh0dXJlIGFzIFJHQkE4LCB0aHJvdWdoIGEgdGVtcG9yYXJ5IGZyYW1lIGJ1ZmZlciBvYmplY3QuXG4gICAqIE5vcm1hbGl6ZWQgZml4ZWQtcG9pbnQgdGV4dHVyZXMgYXJlIHJlYWQgYXMgc3RvcmVkOyBmbG9hdGluZy1wb2ludCB0ZXh0dXJlcyBhcmUgY2xhbXBlZCB0byBbMCwgMV0gYW5kIGNvbnZlcnRlZFxuICAgKiB0byA4IGJpdHMsIGFzIHRoZSBXZWJHUFUgYmFja2VuZCBkb2VzLiBUZXhlbHMgb3V0c2lkZSB0aGUgdGV4dHVyZSBhcmUgcmV0dXJuZWQgYXMgemVyby5cbiAgICpcbiAgICogQHBhcmFtIHRleFVpZCAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZSB0byByZWFkIGZyb21cbiAgICogQHBhcmFtIHggLSBYIG9mZnNldCBvZiB0aGUgcmVnaW9uLCBpbiB0ZXhlbHMgZnJvbSB0aGUgbGVmdFxuICAgKiBAcGFyYW0geSAtIFkgb2Zmc2V0IG9mIHRoZSByZWdpb24sIGluIHRleGVscyBmcm9tIHRleGVsIHJvdyAwICh0aGUgYm90dG9tIHJvdyBvZiBhIHJlbmRlciB0YXJnZXQsIHRoZSBmaXJzdCByb3cgb2ZcbiAgICogdGhlIHVwbG9hZGVkIGltYWdlIG9yIGRhdGEgb2YgYW5vdGhlciB0ZXh0dXJlKVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHJldHVybnMgVGhlIHBpeGVsIGRhdGEsIGB3aWR0aCAqIDRgIGJ5dGVzIHBlciByb3cgZnJvbSB0ZXhlbCByb3cgYHlgLCBvciBhbiBlbXB0eSBhcnJheSBmb3IgYSBtaXNzaW5nIHRleHR1cmUgb3JcbiAgICogYW4gZW1wdHkgcmVnaW9uXG4gICAqIEB0aHJvd3MgV2hlbiB0aGUgdGV4dHVyZSBjYW5ub3QgYmUgYXR0YWNoZWQgYXMgYSBjb2xvciBidWZmZXIgKGUuZy4gYSBkZXB0aCwgY29tcHJlc3NlZCBvciBSR0IgZmxvYXQgdGV4dHVyZSlcbiAgICovXG4gIGdldFBpeGVsRGF0YUZyb21UZXh0dXJlKHRleFVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSwgeDogbnVtYmVyLCB5OiBudW1iZXIsIHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5nZXRQaXhlbERhdGFGcm9tVGV4dHVyZSh0ZXhVaWQsIHgsIHksIHdpZHRoLCBoZWlnaHQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHBpeGVsIGRhdGEgZGlyZWN0bHkgZnJvbSBhIDJEIHRleHR1cmUgYXN5bmNocm9ub3VzbHkuXG4gICAqIFRoaXMgaXMgdGhlIGFzeW5jIHZlcnNpb24gb2YgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmUgZm9yIEFQSSBjb25zaXN0ZW5jeSB3aXRoIFdlYkdQVS5cbiAgICpcbiAgICogQHBhcmFtIHRleFVpZCAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZSB0byByZWFkIGZyb21cbiAgICogQHBhcmFtIHggLSBYIG9mZnNldCB0byBzdGFydCByZWFkaW5nIGZyb21cbiAgICogQHBhcmFtIHkgLSBZIG9mZnNldCB0byBzdGFydCByZWFkaW5nIGZyb21cbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEByZXR1cm5zIFByb21pc2UgcmVzb2x2aW5nIHRvIHRoZSBwaXhlbCBkYXRhIGFzIGEgVWludDhBcnJheSBpbiBSR0JBIGZvcm1hdFxuICAgKi9cbiAgYXN5bmMgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyhcbiAgICB0ZXhVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgeDogbnVtYmVyLFxuICAgIHk6IG51bWJlcixcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyh0ZXhVaWQsIHgsIHksIHdpZHRoLCBoZWlnaHQpO1xuICB9XG5cbiAgZ2V0Q3VycmVudFRleHR1cmUyREJpbmRpbmdzRm9yRWZmZWtzZWVyKCk6IHtcbiAgICB0ZXh0dXJlQmluZGluZ3M6IEFycmF5PHtcbiAgICAgIHRleHR1cmUyRDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICAgIHNhbXBsZXI6IFdlYkdMU2FtcGxlciB8IG51bGw7XG4gICAgfT47XG4gICAgYWN0aXZlVGV4dHVyZTogbnVtYmVyO1xuICAgIHZlcnRleEFycmF5OiBXZWJHTFZlcnRleEFycmF5T2JqZWN0IHwgbnVsbDtcbiAgICBhcnJheUJ1ZmZlcjogV2ViR0xCdWZmZXIgfCBudWxsO1xuICAgIGVsZW1lbnRBcnJheUJ1ZmZlcjogV2ViR0xCdWZmZXIgfCBudWxsO1xuICAgIGN1cnJlbnRQcm9ncmFtOiBXZWJHTFByb2dyYW0gfCBudWxsO1xuICB9IHtcbiAgICByZXR1cm4gdGhpcy5fX2V4dGVybmFsU3RhdGUuZ2V0Q3VycmVudFRleHR1cmUyREJpbmRpbmdzRm9yRWZmZWtzZWVyKCk7XG4gIH1cblxuICByZXN0b3JlVGV4dHVyZTJEQmluZGluZ3NGb3JFZmZla3NlZXIoe1xuICAgIHRleHR1cmVCaW5kaW5ncyxcbiAgICBhY3RpdmVUZXh0dXJlLFxuICAgIHZlcnRleEFycmF5LFxuICAgIGFycmF5QnVmZmVyLFxuICAgIGVsZW1lbnRBcnJheUJ1ZmZlcixcbiAgICBjdXJyZW50UHJvZ3JhbSxcbiAgfToge1xuICAgIHRleHR1cmVCaW5kaW5nczogQXJyYXk8e1xuICAgICAgdGV4dHVyZTJEOiBXZWJHTFRleHR1cmUgfCBudWxsO1xuICAgICAgc2FtcGxlcjogV2ViR0xTYW1wbGVyIHwgbnVsbDtcbiAgICB9PjtcbiAgICBhY3RpdmVUZXh0dXJlOiBudW1iZXI7XG4gICAgdmVydGV4QXJyYXk6IFdlYkdMVmVydGV4QXJyYXlPYmplY3QgfCBudWxsO1xuICAgIGFycmF5QnVmZmVyOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gICAgZWxlbWVudEFycmF5QnVmZmVyOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gICAgY3VycmVudFByb2dyYW06IFdlYkdMUHJvZ3JhbSB8IG51bGw7XG4gIH0pIHtcbiAgICB0aGlzLl9fZXh0ZXJuYWxTdGF0ZS5yZXN0b3JlVGV4dHVyZTJEQmluZGluZ3NGb3JFZmZla3NlZXIoe1xuICAgICAgdGV4dHVyZUJpbmRpbmdzLFxuICAgICAgYWN0aXZlVGV4dHVyZSxcbiAgICAgIHZlcnRleEFycmF5LFxuICAgICAgYXJyYXlCdWZmZXIsXG4gICAgICBlbGVtZW50QXJyYXlCdWZmZXIsXG4gICAgICBjdXJyZW50UHJvZ3JhbSxcbiAgICB9KTtcbiAgfVxuXG4gIHNldFdlYkdMU3RhdGVUb0RlZmF1bHRGb3JFZmZla3NlZXIoKSB7XG4gICAgdGhpcy5fX2V4dGVybmFsU3RhdGUuc2V0V2ViR0xTdGF0ZVRvRGVmYXVsdEZvckVmZmVrc2VlcigpO1xuICB9XG5cbiAgdW5iaW5kVGV4dHVyZVNhbXBsZXJzKCkge1xuICAgIHRoaXMuX19leHRlcm5hbFN0YXRlLnVuYmluZFRleHR1cmVTYW1wbGVycygpO1xuICB9XG5cbiAgaXNTdXBwb3J0TXVsdGlWaWV3VlJSZW5kZXJpbmcoZW5naW5lOiBFbmdpbmUpOiBib29sZWFuIHtcbiAgICBpZiAoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdMMikge1xuICAgICAgcmV0dXJuIHRoaXMuX19nbHchLmlzTXVsdGl2aWV3KGVuZ2luZS5jb25maWcpO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICBibGl0VG9UZXh0dXJlMmRGcm9tVGV4dHVyZTJkQXJyYXlGYWtlKFxuICAgIHNyY1RleHR1cmVVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgZHN0RmJvVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIGRzdFdpZHRoOiBudW1iZXIsXG4gICAgZHN0SGVpZ2h0OiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCBzcmNUZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHNyY1RleHR1cmVVaWQpIGFzIFdlYkdMVGV4dHVyZTtcbiAgICBjb25zdCBkc3RGYm8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UoZHN0RmJvVWlkKSBhcyBXZWJHTEZyYW1lYnVmZmVyO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5EUkFXX0ZSQU1FQlVGRkVSLCBkc3RGYm8pO1xuXG4gICAgY29uc3Qgd2ViU3RlcmVvVXRpbCA9IFdlYkdMU3RlcmVvVXRpbC5nZXRJbnN0YW5jZShnbCk7XG4gICAgLy8gVGhlIGJsaXQgYmluZHMgdGhlIHNvdXJjZSBvbiB0aGUgcmF3IGNvbnRleHQuIE1ha2UgdGhlIHdyYXBwZXIncyB0ZXh0dXJlIHVuaXQgdHJhY2tlciBmb3JnZXQgdGhhdCB1bml0IGFuZCBtYWtlXG4gICAgLy8gaXQgdGhlIGFjdGl2ZSBvbmUgZmlyc3QsIHNvIHRoYXQgdGhlIHRyYWNrZXIgbWF0Y2hlcyB0aGUgY29udGV4dCBhZnRlcndhcmRzOiBvdGhlcndpc2UgaXQgd291bGQgc3RpbGwgYmVsaWV2ZSBhXG4gICAgLy8gbWF0ZXJpYWwncyB0ZXh0dXJlIGlzIG9uIHRoYXQgdW5pdCAoYW5kIHNraXAgYmluZGluZyBpdCBhZ2FpbiksIG9yIHRoYXQgYW5vdGhlciB1bml0IGlzIGFjdGl2ZS4gVGhlIHVuaXQnc1xuICAgIC8vIHNhbXBsZXIgaXMgcmVtb3ZlZCB0b28sIHNvIHRoYXQgdGhlIHNvdXJjZSBpcyBub3QgcmVhZCB3aXRoIHRoZSBzYW1wbGVyIG9mIGEgbWF0ZXJpYWwgZHJhd24gYmVmb3JlLlxuICAgIGNvbnN0IHVuaXQgPSBXZWJHTFN0ZXJlb1V0aWwuU291cmNlVGV4dHVyZVVuaXQ7XG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZTJEQXJyYXkodW5pdCk7XG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmVTYW1wbGVyKHVuaXQsIG51bGwgYXMgdW5rbm93biBhcyBXZWJHTFNhbXBsZXIpO1xuICAgIHdlYlN0ZXJlb1V0aWwuYmxpdEZha2Uoc3JjVGV4dHVyZSwgMCwgMCwgMSwgMSwgZHN0V2lkdGgsIGRzdEhlaWdodCk7XG4gICAgLy8gUmVjb3JkIHRoZSBzb3VyY2UgdGhlIGJsaXQgbGVmdCBvbiB0aGUgdW5pdCwgc28gdGhhdCB0aGUgdHJhY2tlcidzIGNsZWFudXAgKHVuYmluZFRleHR1cmVzKSBhbHNvIHVuYmluZHMgaXQuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyREFycmF5KHVuaXQsIHNyY1RleHR1cmUpO1xuXG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkRSQVdfRlJBTUVCVUZGRVIsIG51bGwpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBS0EsU0FBUyxxQkFBcUI7QUFTOUI7QUFBQSxFQUNFO0FBQUEsT0FNSztBQW9CUCxTQUFTLHNCQUFzQjtBQUMvQixTQUFTLDJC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Y0FBYyxRQUFRO0FBQ3BFLGFBQU8sS0FBS0gsR0FBTyxZQUFZLE9BQU8sTUFBTTtBQUFBLElBQzlDO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQSxFQUVBLHNDQUNFLGVBQ0EsV0FDQSxVQUNBLFdBQ0E7QUFDQSxVQUFNLEtBQUssS0FBS0EsR0FBTyxzQkFBc0I7QUFDN0MsVUFBTSxhQUFhLEtBQUssaUJBQWlCLGFBQWE7QUFDdEQsVUFBTSxTQUFTLEtBQUssaUJBQWlCLFNBQVM7QUFDOUMsT0FBRyxnQkFBZ0IsR0FBRyxrQkFBa0IsTUFBTTtBQUU5QyxVQUFNLGdCQUFnQixnQkFBZ0IsWUFBWSxFQUFFO0FBS3BELFVBQU0sT0FBTyxnQkFBZ0I7QUFDN0IsU0FBS0EsR0FBTyxxQkFBcUIsSUFBSTtBQUNyQyxTQUFLQSxHQUFPLG1CQUFtQixNQUFNLElBQStCO0FBQ3BFLGtCQUFjLFNBQVMsWUFBWSxHQUFHLEdBQUcsR0FBRyxHQUFHLFVBQVUsU0FBUztBQUVsRSxTQUFLQSxHQUFPLG1CQUFtQixNQUFNLFVBQVU7QUFFL0MsT0FBRyxnQkFBZ0IsR0FBRyxrQkFBa0IsSUFBSTtBQUFBLEVBQzlDO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fd2ViZ2xDb250ZXh0cyIsICJfX3Jlc291cmNlQ291bnRlciIsICJfX3dlYmdsUmVzb3VyY2VzIiwgIl9fdW5pZm9ybXMiLCAiX19mcmFtZWJ1ZmZlcnMiLCAiX19nbHciLCAiX19yZWdpc3RlclJlc291cmNlIiwgIl9fdmVydGV4QnVmZmVycyIsICJfX2V4dGVybmFsU3RhdGUiLCAiX191bmlmb3JtQnVmZmVycyIsICJfX2RyYXdTdGF0ZSIsICJfX3NoYWRlclByb2dyYW1zIiwgIl9fdGV4dHVyZXMiLCAiX19jdWJlVGV4dHVyZXMiLCAiX19tdWx0aURyYXdSZXBvc2l0b3J5IiwgIl9faW5zdGFuY2VTaWRUYWJsZSJdCn0K
