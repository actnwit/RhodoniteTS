// src/webgl/WebGLResourceRepository.ts
import { RenderBackend } from "../foundation/definitions/RenderBackend.js";
import {
  CGAPIResourceRepository
} from "../foundation/renderer/CGAPIResourceRepository.js";
import { InstanceSidTable } from "./InstanceSidTable.js";
import { MultiDrawRepository } from "./MultiDrawRepository.js";
import { WebGLContextWrapper } from "./WebGLContextWrapper.js";
import { WebGLCubeTextures } from "./WebGLCubeTextures.js";
import { WebGLDrawState } from "./WebGLDrawState.js";
import { WebGLExternalState } from "./WebGLExternalState.js";
import { WebGLFramebuffers } from "./WebGLFramebuffers.js";
import { WebGLShaderPrograms } from "./WebGLShaderPrograms.js";
import { WebGLStereoUtil } from "./WebGLStereoUtil.js";
import { WebGLTextures } from "./WebGLTextures.js";
import { WebGLUniformBuffers } from "./WebGLUniformBuffers.js";
import { WebGLUniforms } from "./WebGLUniforms.js";
import { WebGLVertexBuffers } from "./WebGLVertexBuffers.js";
var WebGLResourceRepository = class _WebGLResourceRepository extends CGAPIResourceRepository {
  constructor() {
    super();
    this.ZE = /* @__PURE__ */ new Map();
    /** See __getCanvasContextAttributes(). */
    this._E = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.Tk = /* @__PURE__ */ new Map();
    this.SE = new WebGLUniforms(this);
    this.QE = new WebGLFramebuffers({
      getContextWrapper: () => this.eD,
      registerResource: (obj) => this.gD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Tk.delete(handle)
    });
    this.PE = new WebGLVertexBuffers({
      getContextWrapper: () => this.eD,
      registerResource: (obj) => this.gD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Tk.delete(handle)
    });
    this.WE = new WebGLExternalState({
      getContextWrapper: () => this.eD
    });
    this.TE = new WebGLUniformBuffers({
      getContextWrapper: () => this.eD,
      registerResource: (obj) => this.gD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Tk.delete(handle)
    });
    this.RE = new WebGLDrawState({
      getContextWrapper: () => this.eD,
      registerResource: (obj) => this.gD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Tk.delete(handle)
    });
    this.XE = new WebGLShaderPrograms({
      getContextWrapper: () => this.eD,
      registerResource: (obj) => this.gD(obj)
    });
    this.OE = new WebGLTextures({
      getContextWrapper: () => this.eD,
      registerResource: (obj) => this.gD(obj),
      getWebGLResource: (handle) => this.getWebGLResource(handle),
      deleteWebGLResource: (handle) => this.Tk.delete(handle)
    });
    this.YE = new WebGLCubeTextures({
      getContextWrapper: () => this.eD,
      registerResource: (obj) => this.gD(obj),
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
    this.ZE.set("default", glw);
    if (asCurrent) {
      (_a = this.UE) == null ? void 0 : _a.invalidateAll();
      this.UE = void 0;
      this.VE = void 0;
      this.eD = glw;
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
    return this.eD;
  }
  /**
   * Gets the engine-wide instance SID table used by multi-draw rendering.
   * The table is created lazily for the current WebGL context.
   */
  get instanceSidTable() {
    if (this.VE == null) {
      if (this.eD == null) {
        throw new Error("No WebGL context is available for the instance SID table.");
      }
      this.VE = new InstanceSidTable(this.eD);
    }
    return this.VE;
  }
  /**
   * Whether this context can use the instance SID path used by multi-draw rendering.
   * The instance tables live in the data texture (unit 0), so WebGL2 plus the
   * WEBGL_multi_draw extension are the only requirements.
   */
  get isInstanceSidTextureCapable() {
    var _a;
    return ((_a = this.eD) == null ? void 0 : _a.isWebGL2) === true && this.eD.webgl2ExtMD != null;
  }
  /**
   * Gets the engine-wide multi-draw group repository, creating it lazily.
   * @param engine - The engine that owns the WebGL context
   */
  getMultiDrawRepository(engine) {
    if (this.UE == null) {
      this.UE = new MultiDrawRepository(engine);
    }
    return this.UE;
  }
  /**
   * Generates a unique resource handle for WebGL objects.
   *
   * @returns A unique WebGL resource handle
   */
  getResourceNumber() {
    return ++this._E;
  }
  /**
   * Registers a WebGL object and assigns it a unique handle.
   *
   * @param obj - The WebGL object to register
   * @returns The assigned resource handle
   */
  gD(obj) {
    const handle = this.getResourceNumber();
    obj._resourceUid = handle;
    this.Tk.set(handle, obj);
    return handle;
  }
  /**
   * Retrieves a WebGL resource by its handle.
   *
   * @param WebGLResourceHandle - The handle of the resource to retrieve
   * @returns The WebGL resource or null if not found
   */
  getWebGLResource(WebGLResourceHandle) {
    const result = this.Tk.get(WebGLResourceHandle);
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
    return this.PE.createIndexBuffer(accessor);
  }
  /**
   * Updates an existing index buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new index data
   * @param resourceHandle - The handle of the index buffer to update
   * @throws Error if no WebGL context is available or IBO not found
   */
  updateIndexBuffer(accessor, resourceHandle) {
    return this.PE.updateIndexBuffer(accessor, resourceHandle);
  }
  /**
   * Creates a vertex buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBuffer(accessor) {
    return this.PE.createVertexBuffer(accessor);
  }
  /**
   * Creates a vertex buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBufferFromTypedArray(typedArray) {
    return this.PE.createVertexBufferFromTypedArray(typedArray);
  }
  /**
   * Creates an index buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing index data
   * @returns The handle of the created index buffer
   */
  createIndexBufferFromTypedArray(typedArray) {
    return this.PE.createIndexBufferFromTypedArray(typedArray);
  }
  /**
   * Updates an existing vertex buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new vertex data
   * @param resourceHandle - The handle of the vertex buffer to update
   * @throws Error if no WebGL context is available or VBO not found
   */
  updateVertexBuffer(accessor, resourceHandle) {
    return this.PE.updateVertexBuffer(accessor, resourceHandle);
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
    return this.PE.updateVertexBufferWithTypedArray(resourceHandle, typedArray);
  }
  /**
   * Creates a new vertex array object (VAO).
   *
   * @returns The handle of the created VAO or undefined if creation failed
   * @throws Error if no WebGL context is available
   */
  createVertexArray() {
    return this.PE.createVertexArray();
  }
  /**
   * Binds a 2D texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the texture to bind
   */
  bindTexture2D(textureSlotIndex, textureUid) {
    this.RE.bindTexture2D(textureSlotIndex, textureUid);
  }
  /**
   * Binds a texture sampler to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param samplerUid - The handle of the sampler to bind, or -1 to unbind
   */
  bindTextureSampler(textureSlotIndex, samplerUid) {
    this.RE.bindTextureSampler(textureSlotIndex, samplerUid);
  }
  /**
   * Binds a cube texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the cube texture to bind
   */
  bindTextureCube(textureSlotIndex, textureUid) {
    this.RE.bindTextureCube(textureSlotIndex, textureUid);
  }
  /**
   * Binds a 2D texture array to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the 2D texture array to bind
   */
  bindTexture2DArray(textureSlotIndex, textureUid) {
    this.RE.bindTexture2DArray(textureSlotIndex, textureUid);
  }
  /**
   * Creates vertex buffers and index buffers for a primitive and returns handles for them.
   * This method processes all vertex attributes of the primitive and creates corresponding VBOs.
   *
   * @param primitive - The primitive object containing vertex and index data
   * @returns VertexHandles object containing all created buffer handles and metadata
   */
  createVertexBufferAndIndexBuffer(primitive) {
    return this.PE.createVertexBufferAndIndexBuffer(primitive);
  }
  /**
   * Updates existing vertex buffers and index buffers with new data from a primitive.
   *
   * @param primitive - The primitive object containing updated vertex and index data
   * @param vertexHandles - The handles of the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive, vertexHandles) {
    return this.PE.updateVertexBufferAndIndexBuffer(primitive, vertexHandles);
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
    return this.XE.createShaderProgram({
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
    return this.SE.setupUniformLocations(config, shaderProgramUid, infoArray);
  }
  /**
   * Sets up basic uniform locations required for data texture operations.
   *
   * @param shaderProgramUid - The handle of the shader program to configure
   */
  setupBasicUniformLocations(shaderProgramUid) {
    this.SE.setupBasicUniformLocations(shaderProgramUid);
  }
  /**
   * Sets a uniform value for texture binding and binds the texture to the appropriate slot.
   *
   * @param shaderProgram_ - The shader program to set the uniform for
   * @param semanticStr - The semantic string identifying the uniform
   * @param value - The value array containing texture slot index and texture data
   */
  setUniform1iForTexture(shaderProgram_, semanticStr, value) {
    this.SE.setUniform1iForTexture(shaderProgram_, semanticStr, value);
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
    return this.SE.setUniformValue(shaderProgram_, semanticStr, _firstTime, value);
  }
  /**
   * Binds textures and samplers based on the composition type information.
   * This method handles different texture types including 2D, cube, and texture arrays.
   *
   * @param info - The shader semantics info containing composition type details
   * @param value - Array containing texture slot, texture object, and sampler
   */
  bindTexture(info, value) {
    this.SE.bindTexture(info, value);
  }
  /**
   * Internal method for setting uniform values with proper WebGL calls based on data type.
   * This method handles the actual WebGL uniform* calls with appropriate type conversion.
   *
   * @see WebGLUniforms.setUniformValueInner
   * @returns True if the uniform was successfully set, false if location not found
   */
  setUniformValueInner(shaderProgram, semanticStr, info, isMatrix, componentNumber, isVector, value) {
    return this.SE.setUniformValueInner(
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
    return this.PE.setVertexDataToPipeline(handles, primitive, instanceIDBufferUid);
  }
  /**
   * Configures a multi-draw group's VAO with the merged vertex buffers, the merged
   * uint32 index buffer, and the per-vertex instanceBase attribute (divisor 0).
   *
   * @param group - The multi-draw group whose vertexHandles/vertices are already created
   */
  setMultiDrawVertexDataToPipeline(group, vaoHandle = ((_b) => (_b = ((_a) => (_a = group.vertexHandles) == null ? void 0 : _a.vaoHandle)()) != null ? _b : CGAPIResourceRepository.InvalidCGAPIResourceUid)(), useMaterialSidAttribute = true) {
    this.PE.setMultiDrawVertexDataToPipeline(group, vaoHandle, useMaterialSidAttribute);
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
    return this.OE.createTexStorage2D({ levels, internalFormat, width, height });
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
    return this.OE.createTextureSampler({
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
    return this.OE.createOrGetTextureSamplerClampToEdgeLinear();
  }
  /**
   * Creates or returns an existing texture sampler with repeat wrapping and nearest filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat nearest sampler
   */
  createOrGetTextureSamplerRepeatNearest() {
    return this.OE.createOrGetTextureSamplerRepeatNearest();
  }
  /**
   * Creates or returns an existing texture sampler with repeat wrapping and trilinear filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat trilinear sampler
   */
  createOrGetTextureSamplerRepeatTriLinear() {
    return this.OE.createOrGetTextureSamplerRepeatTriLinear();
  }
  /**
   * Creates or returns an existing texture sampler configured for shadow mapping.
   * This sampler uses nearest filtering and enables shadow comparison functionality.
   *
   * @returns The handle of the shadow sampler
   */
  createOrGetTextureSamplerShadow() {
    return this.OE.createOrGetTextureSamplerShadow();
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
    return this.OE.createTextureFromImageBitmapData(imageData, {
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
    return this.OE.createTextureFromHTMLImageElement(imageData, {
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
    return this.OE.createTextureArray(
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
    return this.OE.allocateTexture({ format, width, height, mipLevelCount });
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
    this.OE.loadImageToMipLevelOfTexture2D({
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
    return this.OE.createTextureFromTypedArray(imageData, {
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
    return this.OE.createCompressedTexture(textureDataArray, compressionTextureType);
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
    return this.OE.createCompressedTextureFromBasis(basisFile, { border });
  }
  /**
   * Creates a new framebuffer object for off-screen rendering.
   * Framebuffers are used for render-to-texture operations and post-processing effects.
   *
   * @returns The handle of the created framebuffer object
   */
  createFrameBufferObject() {
    return this.QE.createFrameBufferObject();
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
    this.QE.attachColorBufferToFrameBufferObject(framebuffer, attachmentIndex, renderable);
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
    this.QE.attachColorBufferLayerToFrameBufferObject(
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
    this.QE.attachColorBufferCubeToFrameBufferObject(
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
    this.QE.attachDepthBufferToFrameBufferObject(framebuffer, renderable);
  }
  /**
   * Attaches a stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The stencil texture or renderbuffer to attach
   */
  attachStencilBufferToFrameBufferObject(framebuffer, renderable) {
    this.QE.attachStencilBufferToFrameBufferObject(framebuffer, renderable);
  }
  /**
   * Attaches a combined depth-stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth-stencil texture or renderbuffer to attach
   */
  attachDepthStencilBufferToFrameBufferObject(framebuffer, renderable) {
    this.QE.attachDepthStencilBufferToFrameBufferObject(framebuffer, renderable);
  }
  /**
   * create Renderbuffer
   */
  createRenderBuffer(width, height, internalFormat, isMSAA, sampleCountMSAA) {
    return this.QE.createRenderBuffer(width, height, internalFormat, isMSAA, sampleCountMSAA);
  }
  /**
   * set drawTargets
   * @param framebuffer
   */
  setDrawTargets(renderPass) {
    this.QE.setDrawTargets(renderPass);
  }
  /**
   * bind Framebuffer
   * @param framebuffer
   */
  bindFramebuffer(framebuffer) {
    this.QE.bindFramebuffer(framebuffer);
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
    return this.OE.createRenderTargetTexture({ width, height, mipLevelCount, format });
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
    return this.OE.createRenderTargetTextureArray({ width, height, internalFormat, arrayLength });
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
    return this.OE.createRenderTargetTextureCube({ width, height, mipLevelCount, format });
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
    return this.YE.createCubeTexture(engine, mipLevelCount, images, width, height);
  }
  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat) {
    return this.YE.createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat);
  }
  createCubeTextureFromBasis(basisFile, options) {
    return this.YE.createCubeTextureFromBasis(basisFile, options);
  }
  setWebGLTextureDirectly(webGLTexture) {
    return this.OE.setWebGLTextureDirectly(webGLTexture);
  }
  async createTextureFromDataUri(dataUri, {
    internalFormat,
    format,
    type,
    generateMipmap
  }) {
    return this.OE.createTextureFromDataUri(dataUri, { internalFormat, format, type, generateMipmap });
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
    this.OE.updateTexture(textureUid, textureData, { level, offsetX, offsetY, width, height, format, type });
  }
  deleteFrameBufferObject(frameBufferObjectHandle) {
    this.QE.deleteFrameBufferObject(frameBufferObjectHandle);
  }
  deleteRenderBuffer(renderBufferUid) {
    this.QE.deleteRenderBuffer(renderBufferUid);
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureView2d(_textureHandle) {
    return this.OE.createTextureView2d(_textureHandle);
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureViewAsRenderTarget(_textureHandle) {
    return this.OE.createTextureViewAsRenderTarget(_textureHandle);
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the cube texture
   * @returns -1
   */
  createTextureViewCube(_textureHandle) {
    return this.OE.createTextureViewCube(_textureHandle);
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the array texture
   * @param _arrayLayerCount - Number of layers of the view
   * @returns -1
   */
  createTextureView2dArray(_textureHandle, _arrayLayerCount) {
    return this.OE.createTextureView2dArray(_textureHandle, _arrayLayerCount);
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
    return this.OE.createTextureView2dArrayAsRenderTarget(_textureHandle, _arrayIdx, _mipLevel);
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
    return this.OE.createCubeTextureViewAsRenderTarget(_textureHandle, _faceIdx, _mipLevel);
  }
  deleteTexture(textureHandle) {
    this.OE.deleteTexture(textureHandle);
  }
  generateMipmaps2d(textureHandle, width, height) {
    this.OE.generateMipmaps2d(textureHandle, width, height);
  }
  generateMipmapsCube(textureHandle, _width, _height) {
    this.OE.generateMipmapsCube(textureHandle, _width, _height);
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
    return this.OE.getTexturePixelData(_textureHandle, width, height, frameBufferUid, colorAttachmentIndex);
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
    return this.YE.getCubeTexturePixelData(textureHandle, width, height, faceIndex);
  }
  createUniformBufferWithBufferView(bufferView) {
    return this.TE.createUniformBufferWithBufferView(bufferView);
  }
  updateUniformBuffer(uboUid, typedArray, offsetByte, arrayLength) {
    this.TE.updateUniformBuffer(uboUid, typedArray, offsetByte, arrayLength);
  }
  deleteUniformBuffer(uboUid) {
    this.TE.deleteUniformBuffer(uboUid);
  }
  setupUniformBufferDataArea(typedArray) {
    return this.TE.setupUniformBufferDataArea(typedArray);
  }
  setUniformBlockBindingForMorphOffsetsAndWeights(shaderProgramUid, morphOffsetsUBOUid, morphWeightsUBOUid) {
    this.TE.setUniformBlockBindingForMorphOffsetsAndWeights(
      shaderProgramUid,
      morphOffsetsUBOUid,
      morphWeightsUBOUid
    );
  }
  setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(morphOffsetsUBOUid, morphWeightsUBOUid) {
    this.TE.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(
      morphOffsetsUBOUid,
      morphWeightsUBOUid
    );
  }
  getGlslRenderTargetBeginString(renderTargetNumber) {
    return this.XE.getGlslRenderTargetBeginString(renderTargetNumber);
  }
  getGlslDataUBODefinitionString() {
    return this.XE.getGlslDataUBODefinitionString();
  }
  getGlslDataUBOVec4SizeString() {
    return this.XE.getGlslDataUBOVec4SizeString();
  }
  createTransformFeedback() {
    return this.RE.createTransformFeedback();
  }
  deleteTransformFeedback(transformFeedbackUid) {
    this.RE.deleteTransformFeedback(transformFeedbackUid);
  }
  setViewport(engine, viewport) {
    this.RE.setViewport(engine, viewport);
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
    this.RE.setScissorRect(renderPass);
  }
  clearFrameBuffer(engine, renderPass, _ = 0) {
    this.RE.clearFrameBuffer(engine, renderPass, _);
  }
  deleteVertexDataResources(vertexHandles) {
    return this.PE.deleteVertexDataResources(vertexHandles);
  }
  deleteVertexArray(vaoHandle) {
    return this.PE.deleteVertexArray(vaoHandle);
  }
  deleteVertexBuffer(vboUid) {
    return this.PE.deleteVertexBuffer(vboUid);
  }
  resizeCanvas(width, height) {
    this.RE.resizeCanvas(width, height);
  }
  getCanvasSize() {
    return [this.eD.canvas.width, this.eD.canvas.height];
  }
  switchDepthTest(flag) {
    this.RE.switchDepthTest(flag);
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
    return this.OE.getPixelDataFromTexture(texUid, x, y, width, height);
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
    return this.OE.getPixelDataFromTextureAsync(texUid, x, y, width, height);
  }
  getCurrentTexture2DBindingsForEffekseer() {
    return this.WE.getCurrentTexture2DBindingsForEffekseer();
  }
  restoreTexture2DBindingsForEffekseer({
    textureBindings,
    activeTexture,
    vertexArray,
    arrayBuffer,
    elementArrayBuffer,
    currentProgram
  }) {
    this.WE.restoreTexture2DBindingsForEffekseer({
      textureBindings,
      activeTexture,
      vertexArray,
      arrayBuffer,
      elementArrayBuffer,
      currentProgram
    });
  }
  setWebGLStateToDefaultForEffekseer() {
    this.WE.setWebGLStateToDefaultForEffekseer();
  }
  unbindTextureSamplers() {
    this.WE.unbindTextureSamplers();
  }
  isSupportMultiViewVRRendering(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGL2) {
      return this.eD.isMultiview(engine.config);
    }
    return false;
  }
  blitToTexture2dFromTexture2dArrayFake(srcTextureUid, dstFboUid, dstWidth, dstHeight) {
    const gl = this.eD.getRawContextAsWebGL2();
    const srcTexture = this.getWebGLResource(srcTextureUid);
    const dstFbo = this.getWebGLResource(dstFboUid);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dstFbo);
    const webStereoUtil = WebGLStereoUtil.getInstance(gl);
    webStereoUtil.blitFake(srcTexture, 0, 0, 1, 1, dstWidth, dstHeight);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
};
export {
  WebGLResourceRepository
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMUmVzb3VyY2VSZXBvc2l0b3J5LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IENvbmZpZyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29yZS9Db25maWcnO1xuaW1wb3J0IHR5cGUgeyBDb21wb25lbnRUeXBlRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgdHlwZSB7IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wcmVzc2lvblRleHR1cmVUeXBlJztcbmltcG9ydCB0eXBlIHsgSGRyaUZvcm1hdEVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0hkcmlGb3JtYXQnO1xuaW1wb3J0IHR5cGUgeyBQaXhlbEZvcm1hdEVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1BpeGVsRm9ybWF0JztcbmltcG9ydCB7IFJlbmRlckJhY2tlbmQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHR5cGUgeyBTaGFkZXJTZW1hbnRpY3NJbmZvIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3NJbmZvJztcbmltcG9ydCB0eXBlIHsgVGV4dHVyZUZvcm1hdEVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1RleHR1cmVGb3JtYXQnO1xuaW1wb3J0IHR5cGUgeyBUZXh0dXJlUGFyYW1ldGVyRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgdHlwZSB7IFZlcnRleEF0dHJpYnV0ZUVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1ZlcnRleEF0dHJpYnV0ZSc7XG5pbXBvcnQgdHlwZSB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB0eXBlIHsgVmVjdG9yNCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWF0aC9WZWN0b3I0JztcbmltcG9ydCB0eXBlIHsgQWNjZXNzb3IgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21lbW9yeS9BY2Nlc3Nvcic7XG5pbXBvcnQge1xuICBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSxcbiAgdHlwZSBEaXJlY3RUZXh0dXJlRGF0YSxcbiAgdHlwZSBJQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnksXG4gIHR5cGUgSW1hZ2VCaXRtYXBEYXRhLFxuICB0eXBlIFRleHR1cmVEYXRhLFxuICB0eXBlIFZlcnRleEhhbmRsZXMsXG59IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBGcmFtZUJ1ZmZlciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvRnJhbWVCdWZmZXInO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lLmpzJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9BYnN0cmFjdFRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBJUmVuZGVyYWJsZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvSVJlbmRlcmFibGUnO1xuaW1wb3J0IHR5cGUgeyBTYW1wbGVyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB0eXBlIHsgQmFzaXNGaWxlIH0gZnJvbSAnLi4vdHlwZXMvQmFzaXNUZXh0dXJlJztcbmltcG9ydCB0eXBlIHtcbiAgQXJyYXlUeXBlLFxuICBCeXRlLFxuICBDR0FQSVJlc291cmNlSGFuZGxlLFxuICBDb3VudCxcbiAgSW5kZXgsXG4gIE9mZnNldCxcbiAgU2l6ZSxcbiAgVHlwZWRBcnJheSxcbiAgV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG59IGZyb20gJy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IEluc3RhbmNlU2lkVGFibGUgfSBmcm9tICcuL0luc3RhbmNlU2lkVGFibGUnO1xuaW1wb3J0IHR5cGUgeyBNdWx0aURyYXdHcm91cCB9IGZyb20gJy4vTXVsdGlEcmF3JztcbmltcG9ydCB7IE11bHRpRHJhd1JlcG9zaXRvcnkgfSBmcm9tICcuL011bHRpRHJhd1JlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBBdHRyaWJ1dGVOYW1lcyB9IGZyb20gJy4vdHlwZXMnO1xuaW1wb3J0IHsgV2ViR0xDb250ZXh0V3JhcHBlciB9IGZyb20gJy4vV2ViR0xDb250ZXh0V3JhcHBlcic7XG5pbXBvcnQgeyBXZWJHTEN1YmVUZXh0dXJlcyB9IGZyb20gJy4vV2ViR0xDdWJlVGV4dHVyZXMnO1xuaW1wb3J0IHsgV2ViR0xEcmF3U3RhdGUgfSBmcm9tICcuL1dlYkdMRHJhd1N0YXRlJztcbmltcG9ydCB7IFdlYkdMRXh0ZXJuYWxTdGF0ZSB9IGZyb20gJy4vV2ViR0xFeHRlcm5hbFN0YXRlJztcbmltcG9ydCB7IFdlYkdMRnJhbWVidWZmZXJzIH0gZnJvbSAnLi9XZWJHTEZyYW1lYnVmZmVycyc7XG5pbXBvcnQgeyBXZWJHTFNoYWRlclByb2dyYW1zIH0gZnJvbSAnLi9XZWJHTFNoYWRlclByb2dyYW1zJztcbmltcG9ydCB7IFdlYkdMU3RlcmVvVXRpbCB9IGZyb20gJy4vV2ViR0xTdGVyZW9VdGlsJztcbmltcG9ydCB7IFdlYkdMVGV4dHVyZXMgfSBmcm9tICcuL1dlYkdMVGV4dHVyZXMnO1xuaW1wb3J0IHsgV2ViR0xVbmlmb3JtQnVmZmVycyB9IGZyb20gJy4vV2ViR0xVbmlmb3JtQnVmZmVycyc7XG5pbXBvcnQgeyBXZWJHTFVuaWZvcm1zIH0gZnJvbSAnLi9XZWJHTFVuaWZvcm1zJztcbmltcG9ydCB7IFdlYkdMVmVydGV4QnVmZmVycyB9IGZyb20gJy4vV2ViR0xWZXJ0ZXhCdWZmZXJzJztcblxuLy8gRGVmaW5lZCB3aXRoIHRoZSBiYWNrZW5kLW5ldXRyYWwgcmVwb3NpdG9yeSBpbnRlcmZhY2U7IHJlLWV4cG9ydGVkIGZvciBjb21wYXRpYmlsaXR5LlxuZXhwb3J0IHR5cGUgeyBUZXh0dXJlRGF0YSwgVmVydGV4SGFuZGxlcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuXG5leHBvcnQgdHlwZSBXZWJHTFN0YXRlcyA9IHtcbiAgLy8gRW5hYmxlZCBzdGF0ZXMgKGdsLmlzRW5hYmxlZClcbiAgZGVwdGhUZXN0OiBib29sZWFuO1xuICBzdGVuY2lsVGVzdDogYm9vbGVhbjtcbiAgYmxlbmQ6IGJvb2xlYW47XG4gIGRpdGhlcjogYm9vbGVhbjtcbiAgc2Npc3NvclRlc3Q6IGJvb2xlYW47XG4gIHBvbHlnb25PZmZzZXRGaWxsOiBib29sZWFuO1xuICBzYW1wbGVDb3ZlcmFnZTogYm9vbGVhbjtcbiAgc2FtcGxlQWxwaGFUb0NvdmVyYWdlOiBib29sZWFuO1xuICBjdWxsRmFjZTogYm9vbGVhbjtcbiAgcmFzdGVyaXplckRpc2NhcmQ6IGJvb2xlYW47XG5cbiAgLy8gRGVwdGggc3RhdGVzXG4gIGRlcHRoRnVuYzogbnVtYmVyO1xuICBkZXB0aFdyaXRlTWFzazogYm9vbGVhbjtcbiAgZGVwdGhDbGVhclZhbHVlOiBudW1iZXI7XG4gIGRlcHRoUmFuZ2U6IFtudW1iZXIsIG51bWJlcl07XG5cbiAgLy8gU3RlbmNpbCBzdGF0ZXNcbiAgc3RlbmNpbEZ1bmM6IG51bWJlcjtcbiAgc3RlbmNpbFZhbHVlTWFzazogbnVtYmVyO1xuICBzdGVuY2lsUmVmOiBudW1iZXI7XG4gIHN0ZW5jaWxCYWNrRnVuYzogbnVtYmVyO1xuICBzdGVuY2lsQmFja1ZhbHVlTWFzazogbnVtYmVyO1xuICBzdGVuY2lsQmFja1JlZjogbnVtYmVyO1xuICBzdGVuY2lsRmFpbDogbnVtYmVyO1xuICBzdGVuY2lsUGFzc0RlcHRoRmFpbDogbnVtYmVyO1xuICBzdGVuY2lsUGFzc0RlcHRoUGFzczogbnVtYmVyO1xuICBzdGVuY2lsQmFja0ZhaWw6IG51bWJlcjtcbiAgc3RlbmNpbEJhY2tQYXNzRGVwdGhGYWlsOiBudW1iZXI7XG4gIHN0ZW5jaWxCYWNrUGFzc0RlcHRoUGFzczogbnVtYmVyO1xuICBzdGVuY2lsV3JpdGVNYXNrOiBudW1iZXI7XG4gIHN0ZW5jaWxCYWNrV3JpdGVNYXNrOiBudW1iZXI7XG4gIHN0ZW5jaWxDbGVhclZhbHVlOiBudW1iZXI7XG5cbiAgLy8gQmxlbmQgc3RhdGVzXG4gIGJsZW5kU3JjUmdiOiBudW1iZXI7XG4gIGJsZW5kRHN0UmdiOiBudW1iZXI7XG4gIGJsZW5kU3JjQWxwaGE6IG51bWJlcjtcbiAgYmxlbmREc3RBbHBoYTogbnVtYmVyO1xuICBibGVuZEVxdWF0aW9uUmdiOiBudW1iZXI7XG4gIGJsZW5kRXF1YXRpb25BbHBoYTogbnVtYmVyO1xuICBibGVuZENvbG9yOiBbbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyXTtcblxuICAvLyBDb2xvciBzdGF0ZXNcbiAgY29sb3JDbGVhclZhbHVlOiBbbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyXTtcbiAgY29sb3JXcml0ZU1hc2s6IFtib29sZWFuLCBib29sZWFuLCBib29sZWFuLCBib29sZWFuXTtcblxuICAvLyBDdWxsIHN0YXRlc1xuICBjdWxsRmFjZU1vZGU6IG51bWJlcjtcbiAgZnJvbnRGYWNlOiBudW1iZXI7XG5cbiAgLy8gUG9seWdvbiBvZmZzZXQgc3RhdGVzXG4gIHBvbHlnb25PZmZzZXRGYWN0b3I6IG51bWJlcjtcbiAgcG9seWdvbk9mZnNldFVuaXRzOiBudW1iZXI7XG5cbiAgLy8gU2FtcGxlIGNvdmVyYWdlIHN0YXRlc1xuICBzYW1wbGVDb3ZlcmFnZVZhbHVlOiBudW1iZXI7XG4gIHNhbXBsZUNvdmVyYWdlSW52ZXJ0OiBib29sZWFuO1xuXG4gIC8vIFNjaXNzb3Igc3RhdGVzXG4gIHNjaXNzb3JCb3g6IFtudW1iZXIsIG51bWJlciwgbnVtYmVyLCBudW1iZXJdO1xuXG4gIC8vIFZpZXdwb3J0IHN0YXRlc1xuICB2aWV3cG9ydDogW251bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlcl07XG5cbiAgLy8gTGluZSB3aWR0aFxuICBsaW5lV2lkdGg6IG51bWJlcjtcblxuICAvLyBCaW5kaW5nIHN0YXRlc1xuICBhY3RpdmVUZXh0dXJlOiBudW1iZXI7XG4gIHRleHR1cmVCaW5kaW5nczogQXJyYXk8e1xuICAgIHRleHR1cmUyRDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICB0ZXh0dXJlQ3ViZU1hcDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICB0ZXh0dXJlM0Q6IFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgdGV4dHVyZTJEQXJyYXk6IFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgc2FtcGxlcjogV2ViR0xTYW1wbGVyIHwgbnVsbDtcbiAgfT47XG4gIGFycmF5QnVmZmVyQmluZGluZzogV2ViR0xCdWZmZXIgfCBudWxsO1xuICBlbGVtZW50QXJyYXlCdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIHVuaWZvcm1CdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIHRyYW5zZm9ybUZlZWRiYWNrQmluZGluZzogV2ViR0xUcmFuc2Zvcm1GZWVkYmFjayB8IG51bGw7XG4gIGNvcHlSZWFkQnVmZmVyQmluZGluZzogV2ViR0xCdWZmZXIgfCBudWxsO1xuICBjb3B5V3JpdGVCdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIHBpeGVsUGFja0J1ZmZlckJpbmRpbmc6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgcGl4ZWxVbnBhY2tCdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIHJlYWRGcmFtZWJ1ZmZlckJpbmRpbmc6IFdlYkdMRnJhbWVidWZmZXIgfCBudWxsO1xuICBkcmF3RnJhbWVidWZmZXJCaW5kaW5nOiBXZWJHTEZyYW1lYnVmZmVyIHwgbnVsbDtcbiAgcmVuZGVyYnVmZmVyQmluZGluZzogV2ViR0xSZW5kZXJidWZmZXIgfCBudWxsO1xuICB2ZXJ0ZXhBcnJheUJpbmRpbmc6IFdlYkdMVmVydGV4QXJyYXlPYmplY3QgfCBudWxsO1xuICBjdXJyZW50UHJvZ3JhbTogV2ViR0xQcm9ncmFtIHwgbnVsbDtcbn07XG5cbmV4cG9ydCB0eXBlIFdlYkdMUmVzb3VyY2UgPVxuICB8IFdlYkdMQnVmZmVyXG4gIHwgV2ViR0xGcmFtZWJ1ZmZlclxuICB8IFdlYkdMUHJvZ3JhbVxuICB8IFdlYkdMUmVuZGVyYnVmZmVyXG4gIHwgV2ViR0xUZXh0dXJlXG4gIHwgV2ViR0xUcmFuc2Zvcm1GZWVkYmFja1xuICB8IFdlYkdMU2FtcGxlclxuICB8IFdlYkdMVmVydGV4QXJyYXlPYmplY3Q7XG5cbi8qKlxuICogQSBjb21wcmVoZW5zaXZlIHJlcG9zaXRvcnkgZm9yIG1hbmFnaW5nIFdlYkdMIHJlc291cmNlcyBpbmNsdWRpbmcgYnVmZmVycywgdGV4dHVyZXMsIHNoYWRlcnMsIGFuZCBmcmFtZWJ1ZmZlcnMuXG4gKiBUaGlzIGNsYXNzIHByb3ZpZGVzIGEgY2VudHJhbGl6ZWQgaW50ZXJmYWNlIGZvciBjcmVhdGluZywgbWFuYWdpbmcsIGFuZCBkaXNwb3Npbmcgb2YgV2ViR0wgcmVzb3VyY2VzXG4gKiB3aGlsZSBtYWludGFpbmluZyByZXNvdXJjZSBoYW5kbGVzIGZvciBlZmZpY2llbnQgbWVtb3J5IG1hbmFnZW1lbnQuXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IHJlcG9zaXRvcnkgPSBXZWJHTFJlc291cmNlUmVwb3NpdG9yeS5nZXRJbnN0YW5jZSgpO1xuICogY29uc3QgdGV4dHVyZUhhbmRsZSA9IHJlcG9zaXRvcnkuY3JlYXRlVGV4dHVyZUZyb21JbWFnZUJpdG1hcERhdGEoaW1hZ2VEYXRhLCBvcHRpb25zKTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkgZXh0ZW5kcyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSBpbXBsZW1lbnRzIElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB7XG4gIHByaXZhdGUgX193ZWJnbENvbnRleHRzOiBNYXA8c3RyaW5nLCBXZWJHTENvbnRleHRXcmFwcGVyPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX2dsdz86IFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gIHByaXZhdGUgX19pbnN0YW5jZVNpZFRhYmxlPzogSW5zdGFuY2VTaWRUYWJsZTtcbiAgcHJpdmF0ZSBfX211bHRpRHJhd1JlcG9zaXRvcnk/OiBNdWx0aURyYXdSZXBvc2l0b3J5O1xuICAvKiogU2VlIF9fZ2V0Q2FudmFzQ29udGV4dEF0dHJpYnV0ZXMoKS4gKi9cbiAgcHJpdmF0ZSBfX3Jlc291cmNlQ291bnRlcjogbnVtYmVyID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX193ZWJnbFJlc291cmNlczogTWFwPFdlYkdMUmVzb3VyY2VIYW5kbGUsIFdlYkdMUmVzb3VyY2U+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fdW5pZm9ybXMgPSBuZXcgV2ViR0xVbmlmb3Jtcyh0aGlzKTtcbiAgcHJpdmF0ZSBfX2ZyYW1lYnVmZmVycyA9IG5ldyBXZWJHTEZyYW1lYnVmZmVycyh7XG4gICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19nbHcsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0V2ViR0xSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGUpLFxuICAgIGRlbGV0ZVdlYkdMUmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZGVsZXRlKGhhbmRsZSksXG4gIH0pO1xuICBwcml2YXRlIF9fdmVydGV4QnVmZmVycyA9IG5ldyBXZWJHTFZlcnRleEJ1ZmZlcnMoe1xuICAgIGdldENvbnRleHRXcmFwcGVyOiAoKSA9PiB0aGlzLl9fZ2x3LFxuICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShvYmopLFxuICAgIGdldFdlYkdMUmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaGFuZGxlKSxcbiAgICBkZWxldGVXZWJHTFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmRlbGV0ZShoYW5kbGUpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX2V4dGVybmFsU3RhdGUgPSBuZXcgV2ViR0xFeHRlcm5hbFN0YXRlKHtcbiAgICBnZXRDb250ZXh0V3JhcHBlcjogKCkgPT4gdGhpcy5fX2dsdyxcbiAgfSk7XG4gIHByaXZhdGUgX191bmlmb3JtQnVmZmVycyA9IG5ldyBXZWJHTFVuaWZvcm1CdWZmZXJzKHtcbiAgICBnZXRDb250ZXh0V3JhcHBlcjogKCkgPT4gdGhpcy5fX2dsdyxcbiAgICByZWdpc3RlclJlc291cmNlOiBvYmogPT4gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2Uob2JqKSxcbiAgICBnZXRXZWJHTFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5nZXRXZWJHTFJlc291cmNlKGhhbmRsZSksXG4gICAgZGVsZXRlV2ViR0xSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuX193ZWJnbFJlc291cmNlcy5kZWxldGUoaGFuZGxlKSxcbiAgfSk7XG4gIHByaXZhdGUgX19kcmF3U3RhdGUgPSBuZXcgV2ViR0xEcmF3U3RhdGUoe1xuICAgIGdldENvbnRleHRXcmFwcGVyOiAoKSA9PiB0aGlzLl9fZ2x3LFxuICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShvYmopLFxuICAgIGdldFdlYkdMUmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaGFuZGxlKSxcbiAgICBkZWxldGVXZWJHTFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmRlbGV0ZShoYW5kbGUpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX3NoYWRlclByb2dyYW1zID0gbmV3IFdlYkdMU2hhZGVyUHJvZ3JhbXMoe1xuICAgIGdldENvbnRleHRXcmFwcGVyOiAoKSA9PiB0aGlzLl9fZ2x3LFxuICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShvYmopLFxuICB9KTtcbiAgcHJpdmF0ZSBfX3RleHR1cmVzID0gbmV3IFdlYkdMVGV4dHVyZXMoe1xuICAgIGdldENvbnRleHRXcmFwcGVyOiAoKSA9PiB0aGlzLl9fZ2x3LFxuICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShvYmopLFxuICAgIGdldFdlYkdMUmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaGFuZGxlKSxcbiAgICBkZWxldGVXZWJHTFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmRlbGV0ZShoYW5kbGUpLFxuICB9KTtcbiAgcHJpdmF0ZSBfX2N1YmVUZXh0dXJlcyA9IG5ldyBXZWJHTEN1YmVUZXh0dXJlcyh7XG4gICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19nbHcsXG4gICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgZ2V0V2ViR0xSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGUpLFxuICB9KTtcblxuICBwcml2YXRlIGNvbnN0cnVjdG9yKCkge1xuICAgIHN1cGVyKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc2luZ2xldG9uIGluc3RhbmNlIG9mIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgc2luZ2xldG9uIGluc3RhbmNlIG9mIFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5XG4gICAqL1xuICBzdGF0aWMgaW5pdCgpOiBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSB7XG4gICAgcmV0dXJuIG5ldyBXZWJHTFJlc291cmNlUmVwb3NpdG9yeSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgYW4gZXhpc3RpbmcgV2ViR0wyIGNvbnRleHQgdG8gdGhlIHJlcG9zaXRvcnkuXG4gICAqXG4gICAqIEBwYXJhbSBjb25maWcgLSBUaGUgY29uZmlndXJhdGlvbiBmb3IgdGhlIFdlYkdMIGNvbnRleHRcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMMiByZW5kZXJpbmcgY29udGV4dCB0byBhZGRcbiAgICogQHBhcmFtIGNhbnZhcyAtIFRoZSBIVE1MIGNhbnZhcyBlbGVtZW50IGFzc29jaWF0ZWQgd2l0aCB0aGUgY29udGV4dFxuICAgKiBAcGFyYW0gYXNDdXJyZW50IC0gV2hldGhlciB0byBzZXQgdGhpcyBjb250ZXh0IGFzIHRoZSBjdXJyZW50IGFjdGl2ZSBjb250ZXh0XG4gICAqL1xuICBhZGRXZWJHTENvbnRleHQoY29uZmlnOiBDb25maWcsIGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50LCBhc0N1cnJlbnQ6IGJvb2xlYW4pIHtcbiAgICBjb25zdCBnbHcgPSBuZXcgV2ViR0xDb250ZXh0V3JhcHBlcihjb25maWcsIGdsLCBjYW52YXMpO1xuICAgIHRoaXMuX193ZWJnbENvbnRleHRzLnNldCgnZGVmYXVsdCcsIGdsdyk7XG4gICAgaWYgKGFzQ3VycmVudCkge1xuICAgICAgdGhpcy5fX211bHRpRHJhd1JlcG9zaXRvcnk/LmludmFsaWRhdGVBbGwoKTtcbiAgICAgIHRoaXMuX19tdWx0aURyYXdSZXBvc2l0b3J5ID0gdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX2luc3RhbmNlU2lkVGFibGUgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fZ2x3ID0gZ2x3O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSBuZXcgV2ViR0wyIGNvbnRleHQgZm9yIHRoZSBnaXZlbiBjYW52YXMgZWxlbWVudC5cbiAgICpcbiAgICogQHBhcmFtIGNvbmZpZyAtIFRoZSBjb25maWd1cmF0aW9uIGZvciB0aGUgV2ViR0wgY29udGV4dFxuICAgKiBAcGFyYW0gY2FudmFzIC0gVGhlIEhUTUwgY2FudmFzIGVsZW1lbnQgdG8gY3JlYXRlIHRoZSBjb250ZXh0IGZvclxuICAgKiBAcGFyYW0gYXNDdXJyZW50IC0gV2hldGhlciB0byBzZXQgdGhpcyBjb250ZXh0IGFzIHRoZSBjdXJyZW50IGFjdGl2ZSBjb250ZXh0XG4gICAqIEBwYXJhbSB3ZWJnbE9wdGlvbiAtIE9wdGlvbmFsIFdlYkdMIGNvbnRleHQgYXR0cmlidXRlcyBmb3IgY29udGV4dCBjcmVhdGlvblxuICAgKiBAcmV0dXJucyBUaGUgY3JlYXRlZCBXZWJHTDIgcmVuZGVyaW5nIGNvbnRleHRcbiAgICovXG4gIGdlbmVyYXRlV2ViR0xDb250ZXh0KFxuICAgIGNvbmZpZzogQ29uZmlnLFxuICAgIGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQsXG4gICAgYXNDdXJyZW50OiBib29sZWFuLFxuICAgIHdlYmdsT3B0aW9uPzogV2ViR0xDb250ZXh0QXR0cmlidXRlc1xuICApIHtcbiAgICBjb25zdCBnbCA9IGNhbnZhcy5nZXRDb250ZXh0KCd3ZWJnbDInLCB3ZWJnbE9wdGlvbikgYXMgV2ViR0wyUmVuZGVyaW5nQ29udGV4dDtcbiAgICB0aGlzLmFkZFdlYkdMQ29udGV4dChjb25maWcsIGdsLCBjYW52YXMsIGFzQ3VycmVudCk7XG5cbiAgICByZXR1cm4gZ2w7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBXZWJHTCBjb250ZXh0IHdyYXBwZXIuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBjdXJyZW50IFdlYkdMQ29udGV4dFdyYXBwZXIgaW5zdGFuY2Ugb3IgdW5kZWZpbmVkIGlmIG5vbmUgaXMgc2V0XG4gICAqL1xuICBnZXQgY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19nbHc7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZW5naW5lLXdpZGUgaW5zdGFuY2UgU0lEIHRhYmxlIHVzZWQgYnkgbXVsdGktZHJhdyByZW5kZXJpbmcuXG4gICAqIFRoZSB0YWJsZSBpcyBjcmVhdGVkIGxhemlseSBmb3IgdGhlIGN1cnJlbnQgV2ViR0wgY29udGV4dC5cbiAgICovXG4gIGdldCBpbnN0YW5jZVNpZFRhYmxlKCk6IEluc3RhbmNlU2lkVGFibGUge1xuICAgIGlmICh0aGlzLl9faW5zdGFuY2VTaWRUYWJsZSA9PSBudWxsKSB7XG4gICAgICBpZiAodGhpcy5fX2dsdyA9PSBudWxsKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcignTm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGUgZm9yIHRoZSBpbnN0YW5jZSBTSUQgdGFibGUuJyk7XG4gICAgICB9XG4gICAgICB0aGlzLl9faW5zdGFuY2VTaWRUYWJsZSA9IG5ldyBJbnN0YW5jZVNpZFRhYmxlKHRoaXMuX19nbHcpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2luc3RhbmNlU2lkVGFibGU7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGlzIGNvbnRleHQgY2FuIHVzZSB0aGUgaW5zdGFuY2UgU0lEIHBhdGggdXNlZCBieSBtdWx0aS1kcmF3IHJlbmRlcmluZy5cbiAgICogVGhlIGluc3RhbmNlIHRhYmxlcyBsaXZlIGluIHRoZSBkYXRhIHRleHR1cmUgKHVuaXQgMCksIHNvIFdlYkdMMiBwbHVzIHRoZVxuICAgKiBXRUJHTF9tdWx0aV9kcmF3IGV4dGVuc2lvbiBhcmUgdGhlIG9ubHkgcmVxdWlyZW1lbnRzLlxuICAgKi9cbiAgZ2V0IGlzSW5zdGFuY2VTaWRUZXh0dXJlQ2FwYWJsZSgpOiBib29sZWFuIHtcbiAgICAvLyBUaGUgYD09PSB0cnVlYCBjb21wYXJpc29uIGtlZXBzIHRoZSByZXR1cm4gdHlwZSBib29sZWFuIChhbiBvcHRpb25hbCBjaGFpbiBhbG9uZVxuICAgIC8vIHlpZWxkcyBib29sZWFuIHwgdW5kZWZpbmVkLCB3aGljaCBzdHJpY3QgbnVsbCBjaGVja3MgcmVqZWN0KSB3aGlsZSBzdGlsbCB1c2luZyB0aGVcbiAgICAvLyBvcHRpb25hbCBjaGFpbiB0aGF0IHRoZSBsaW50IHJ1bGUgcmVxdWlyZXMuXG4gICAgcmV0dXJuIHRoaXMuX19nbHc/LmlzV2ViR0wyID09PSB0cnVlICYmIHRoaXMuX19nbHcud2ViZ2wyRXh0TUQgIT0gbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBlbmdpbmUtd2lkZSBtdWx0aS1kcmF3IGdyb3VwIHJlcG9zaXRvcnksIGNyZWF0aW5nIGl0IGxhemlseS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgdGhhdCBvd25zIHRoZSBXZWJHTCBjb250ZXh0XG4gICAqL1xuICBnZXRNdWx0aURyYXdSZXBvc2l0b3J5KGVuZ2luZTogRW5naW5lKTogTXVsdGlEcmF3UmVwb3NpdG9yeSB7XG4gICAgaWYgKHRoaXMuX19tdWx0aURyYXdSZXBvc2l0b3J5ID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19tdWx0aURyYXdSZXBvc2l0b3J5ID0gbmV3IE11bHRpRHJhd1JlcG9zaXRvcnkoZW5naW5lKTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19tdWx0aURyYXdSZXBvc2l0b3J5O1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIHVuaXF1ZSByZXNvdXJjZSBoYW5kbGUgZm9yIFdlYkdMIG9iamVjdHMuXG4gICAqXG4gICAqIEByZXR1cm5zIEEgdW5pcXVlIFdlYkdMIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgcHJpdmF0ZSBnZXRSZXNvdXJjZU51bWJlcigpOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gKyt0aGlzLl9fcmVzb3VyY2VDb3VudGVyO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlZ2lzdGVycyBhIFdlYkdMIG9iamVjdCBhbmQgYXNzaWducyBpdCBhIHVuaXF1ZSBoYW5kbGUuXG4gICAqXG4gICAqIEBwYXJhbSBvYmogLSBUaGUgV2ViR0wgb2JqZWN0IHRvIHJlZ2lzdGVyXG4gICAqIEByZXR1cm5zIFRoZSBhc3NpZ25lZCByZXNvdXJjZSBoYW5kbGVcbiAgICovXG4gIHByaXZhdGUgX19yZWdpc3RlclJlc291cmNlKG9iajogV2ViR0xSZXNvdXJjZSkge1xuICAgIGNvbnN0IGhhbmRsZSA9IHRoaXMuZ2V0UmVzb3VyY2VOdW1iZXIoKTtcbiAgICAob2JqIGFzIGFueSkuX3Jlc291cmNlVWlkID0gaGFuZGxlO1xuICAgIHRoaXMuX193ZWJnbFJlc291cmNlcy5zZXQoaGFuZGxlLCBvYmopO1xuICAgIHJldHVybiBoYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGEgV2ViR0wgcmVzb3VyY2UgYnkgaXRzIGhhbmRsZS5cbiAgICpcbiAgICogQHBhcmFtIFdlYkdMUmVzb3VyY2VIYW5kbGUgLSBUaGUgaGFuZGxlIG9mIHRoZSByZXNvdXJjZSB0byByZXRyaWV2ZVxuICAgKiBAcmV0dXJucyBUaGUgV2ViR0wgcmVzb3VyY2Ugb3IgbnVsbCBpZiBub3QgZm91bmRcbiAgICovXG4gIGdldFdlYkdMUmVzb3VyY2UoV2ViR0xSZXNvdXJjZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IFdlYkdMUmVzb3VyY2UgfCBudWxsIHtcbiAgICBjb25zdCByZXN1bHQgPSB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZ2V0KFdlYkdMUmVzb3VyY2VIYW5kbGUpO1xuICAgIHJldHVybiByZXN1bHQgPz8gbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuIGluZGV4IGJ1ZmZlciBmcm9tIHRoZSBwcm92aWRlZCBhY2Nlc3NvciBkYXRhLlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgYWNjZXNzb3IgY29udGFpbmluZyBpbmRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgaW5kZXggYnVmZmVyXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGVcbiAgICovXG4gIGNyZWF0ZUluZGV4QnVmZmVyKGFjY2Vzc29yOiBBY2Nlc3Nvcikge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy5jcmVhdGVJbmRleEJ1ZmZlcihhY2Nlc3Nvcik7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyBhbiBleGlzdGluZyBpbmRleCBidWZmZXIgd2l0aCBuZXcgZGF0YSBmcm9tIHRoZSBhY2Nlc3Nvci5cbiAgICpcbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgbmV3IGluZGV4IGRhdGFcbiAgICogQHBhcmFtIHJlc291cmNlSGFuZGxlIC0gVGhlIGhhbmRsZSBvZiB0aGUgaW5kZXggYnVmZmVyIHRvIHVwZGF0ZVxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlIG9yIElCTyBub3QgZm91bmRcbiAgICovXG4gIHVwZGF0ZUluZGV4QnVmZmVyKGFjY2Vzc29yOiBBY2Nlc3NvciwgcmVzb3VyY2VIYW5kbGU6IG51bWJlcikge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy51cGRhdGVJbmRleEJ1ZmZlcihhY2Nlc3NvciwgcmVzb3VyY2VIYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSB2ZXJ0ZXggYnVmZmVyIGZyb20gdGhlIHByb3ZpZGVkIGFjY2Vzc29yIGRhdGEuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIFRoZSBhY2Nlc3NvciBjb250YWluaW5nIHZlcnRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdmVydGV4IGJ1ZmZlclxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLmNyZWF0ZVZlcnRleEJ1ZmZlcihhY2Nlc3Nvcik7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHZlcnRleCBidWZmZXIgZGlyZWN0bHkgZnJvbSBhIHR5cGVkIGFycmF5LlxuICAgKlxuICAgKiBAcGFyYW0gdHlwZWRBcnJheSAtIFRoZSB0eXBlZCBhcnJheSBjb250YWluaW5nIHZlcnRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdmVydGV4IGJ1ZmZlclxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhCdWZmZXJGcm9tVHlwZWRBcnJheSh0eXBlZEFycmF5OiBUeXBlZEFycmF5KSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLmNyZWF0ZVZlcnRleEJ1ZmZlckZyb21UeXBlZEFycmF5KHR5cGVkQXJyYXkpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYW4gaW5kZXggYnVmZmVyIGRpcmVjdGx5IGZyb20gYSB0eXBlZCBhcnJheS5cbiAgICpcbiAgICogQHBhcmFtIHR5cGVkQXJyYXkgLSBUaGUgdHlwZWQgYXJyYXkgY29udGFpbmluZyBpbmRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgaW5kZXggYnVmZmVyXG4gICAqL1xuICBjcmVhdGVJbmRleEJ1ZmZlckZyb21UeXBlZEFycmF5KHR5cGVkQXJyYXk6IFR5cGVkQXJyYXkpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuY3JlYXRlSW5kZXhCdWZmZXJGcm9tVHlwZWRBcnJheSh0eXBlZEFycmF5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIGFuIGV4aXN0aW5nIHZlcnRleCBidWZmZXIgd2l0aCBuZXcgZGF0YSBmcm9tIHRoZSBhY2Nlc3Nvci5cbiAgICpcbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgbmV3IHZlcnRleCBkYXRhXG4gICAqIEBwYXJhbSByZXNvdXJjZUhhbmRsZSAtIFRoZSBoYW5kbGUgb2YgdGhlIHZlcnRleCBidWZmZXIgdG8gdXBkYXRlXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGUgb3IgVkJPIG5vdCBmb3VuZFxuICAgKi9cbiAgdXBkYXRlVmVydGV4QnVmZmVyKGFjY2Vzc29yOiBBY2Nlc3NvciwgcmVzb3VyY2VIYW5kbGU6IG51bWJlcikge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy51cGRhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3IsIHJlc291cmNlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBPdmVyd3JpdGVzIHRoZSBiZWdpbm5pbmcgb2YgYW4gZXhpc3RpbmcgdmVydGV4IGJ1ZmZlciB3aXRoIHRoZSBnaXZlbiB0eXBlZCBhcnJheS5cbiAgICpcbiAgICogVGhlIHZlcnRleCBhcnJheSBiaW5kaW5nIGlzIGxlZnQgdW50b3VjaGVkOiB0aGUgQVJSQVlfQlVGRkVSIGJpbmRpbmcgaXMgbm90IHBhcnQgb2YgdGhlIFZBTyBzdGF0ZSxcbiAgICogc28gdGhpcyBjYW4gYmUgY2FsbGVkIGJldHdlZW4gZHJhdyBjYWxscyB3aXRob3V0IGRpc3R1cmJpbmcgdGhlIGJvdW5kIFZBTy5cbiAgICpcbiAgICogQHBhcmFtIHJlc291cmNlSGFuZGxlIC0gVGhlIGhhbmRsZSBvZiB0aGUgdmVydGV4IGJ1ZmZlciB0byB1cGRhdGVcbiAgICogQHBhcmFtIHR5cGVkQXJyYXkgLSBUaGUgZGF0YSB3cml0dGVuIGZyb20gdGhlIGJlZ2lubmluZyBvZiB0aGUgYnVmZmVyXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGUgb3IgVkJPIG5vdCBmb3VuZFxuICAgKi9cbiAgdXBkYXRlVmVydGV4QnVmZmVyV2l0aFR5cGVkQXJyYXkocmVzb3VyY2VIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsIHR5cGVkQXJyYXk6IFR5cGVkQXJyYXkpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMudXBkYXRlVmVydGV4QnVmZmVyV2l0aFR5cGVkQXJyYXkocmVzb3VyY2VIYW5kbGUsIHR5cGVkQXJyYXkpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgdmVydGV4IGFycmF5IG9iamVjdCAoVkFPKS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCBWQU8gb3IgdW5kZWZpbmVkIGlmIGNyZWF0aW9uIGZhaWxlZFxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhBcnJheSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuY3JlYXRlVmVydGV4QXJyYXkoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyBhIDJEIHRleHR1cmUgdG8gdGhlIHNwZWNpZmllZCB0ZXh0dXJlIHNsb3QuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlU2xvdEluZGV4IC0gVGhlIHRleHR1cmUgc2xvdCBpbmRleCB0byBiaW5kIHRvXG4gICAqIEBwYXJhbSB0ZXh0dXJlVWlkIC0gVGhlIGhhbmRsZSBvZiB0aGUgdGV4dHVyZSB0byBiaW5kXG4gICAqL1xuICBiaW5kVGV4dHVyZTJEKHRleHR1cmVTbG90SW5kZXg6IEluZGV4LCB0ZXh0dXJlVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX2RyYXdTdGF0ZS5iaW5kVGV4dHVyZTJEKHRleHR1cmVTbG90SW5kZXgsIHRleHR1cmVVaWQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIGEgdGV4dHVyZSBzYW1wbGVyIHRvIHRoZSBzcGVjaWZpZWQgdGV4dHVyZSBzbG90LlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZVNsb3RJbmRleCAtIFRoZSB0ZXh0dXJlIHNsb3QgaW5kZXggdG8gYmluZCB0b1xuICAgKiBAcGFyYW0gc2FtcGxlclVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIHNhbXBsZXIgdG8gYmluZCwgb3IgLTEgdG8gdW5iaW5kXG4gICAqL1xuICBiaW5kVGV4dHVyZVNhbXBsZXIodGV4dHVyZVNsb3RJbmRleDogSW5kZXgsIHNhbXBsZXJVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fZHJhd1N0YXRlLmJpbmRUZXh0dXJlU2FtcGxlcih0ZXh0dXJlU2xvdEluZGV4LCBzYW1wbGVyVWlkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyBhIGN1YmUgdGV4dHVyZSB0byB0aGUgc3BlY2lmaWVkIHRleHR1cmUgc2xvdC5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVTbG90SW5kZXggLSBUaGUgdGV4dHVyZSBzbG90IGluZGV4IHRvIGJpbmQgdG9cbiAgICogQHBhcmFtIHRleHR1cmVVaWQgLSBUaGUgaGFuZGxlIG9mIHRoZSBjdWJlIHRleHR1cmUgdG8gYmluZFxuICAgKi9cbiAgYmluZFRleHR1cmVDdWJlKHRleHR1cmVTbG90SW5kZXg6IEluZGV4LCB0ZXh0dXJlVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX2RyYXdTdGF0ZS5iaW5kVGV4dHVyZUN1YmUodGV4dHVyZVNsb3RJbmRleCwgdGV4dHVyZVVpZCk7XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgYSAyRCB0ZXh0dXJlIGFycmF5IHRvIHRoZSBzcGVjaWZpZWQgdGV4dHVyZSBzbG90LlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZVNsb3RJbmRleCAtIFRoZSB0ZXh0dXJlIHNsb3QgaW5kZXggdG8gYmluZCB0b1xuICAgKiBAcGFyYW0gdGV4dHVyZVVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIDJEIHRleHR1cmUgYXJyYXkgdG8gYmluZFxuICAgKi9cbiAgYmluZFRleHR1cmUyREFycmF5KHRleHR1cmVTbG90SW5kZXg6IEluZGV4LCB0ZXh0dXJlVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX2RyYXdTdGF0ZS5iaW5kVGV4dHVyZTJEQXJyYXkodGV4dHVyZVNsb3RJbmRleCwgdGV4dHVyZVVpZCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyB2ZXJ0ZXggYnVmZmVycyBhbmQgaW5kZXggYnVmZmVycyBmb3IgYSBwcmltaXRpdmUgYW5kIHJldHVybnMgaGFuZGxlcyBmb3IgdGhlbS5cbiAgICogVGhpcyBtZXRob2QgcHJvY2Vzc2VzIGFsbCB2ZXJ0ZXggYXR0cmlidXRlcyBvZiB0aGUgcHJpbWl0aXZlIGFuZCBjcmVhdGVzIGNvcnJlc3BvbmRpbmcgVkJPcy5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgb2JqZWN0IGNvbnRhaW5pbmcgdmVydGV4IGFuZCBpbmRleCBkYXRhXG4gICAqIEByZXR1cm5zIFZlcnRleEhhbmRsZXMgb2JqZWN0IGNvbnRhaW5pbmcgYWxsIGNyZWF0ZWQgYnVmZmVyIGhhbmRsZXMgYW5kIG1ldGFkYXRhXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcihwcmltaXRpdmU6IFByaW1pdGl2ZSk6IFZlcnRleEhhbmRsZXMge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy5jcmVhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcihwcmltaXRpdmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgZXhpc3RpbmcgdmVydGV4IGJ1ZmZlcnMgYW5kIGluZGV4IGJ1ZmZlcnMgd2l0aCBuZXcgZGF0YSBmcm9tIGEgcHJpbWl0aXZlLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBvYmplY3QgY29udGFpbmluZyB1cGRhdGVkIHZlcnRleCBhbmQgaW5kZXggZGF0YVxuICAgKiBAcGFyYW0gdmVydGV4SGFuZGxlcyAtIFRoZSBoYW5kbGVzIG9mIHRoZSBidWZmZXJzIHRvIHVwZGF0ZVxuICAgKi9cbiAgdXBkYXRlVmVydGV4QnVmZmVyQW5kSW5kZXhCdWZmZXIocHJpbWl0aXZlOiBQcmltaXRpdmUsIHZlcnRleEhhbmRsZXM6IFZlcnRleEhhbmRsZXMpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMudXBkYXRlVmVydGV4QnVmZmVyQW5kSW5kZXhCdWZmZXIocHJpbWl0aXZlLCB2ZXJ0ZXhIYW5kbGVzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuZCBjb21waWxlcyBhIHNoYWRlciBwcm9ncmFtIGZyb20gdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXIgc291cmNlIGNvZGUuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgc2hhZGVyIGNvbXBpbGF0aW9uLCBsaW5raW5nLCBhbmQgZXJyb3IgcmVwb3J0aW5nLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHNoYWRlciBwcm9ncmFtIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuY29uZmlnIC0gQ29uZmlndXJhdGlvbiBmb3IgdGhlIHNoYWRlciBwcm9ncmFtXG4gICAqIEBwYXJhbSBwYXJhbXMuZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gcGFyYW1zLm1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIGFzc29jaWF0ZWQgd2l0aCB0aGlzIHNoYWRlciBwcm9ncmFtXG4gICAqIEBwYXJhbSBwYXJhbXMucHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0aGF0IHdpbGwgdXNlIHRoaXMgc2hhZGVyIHByb2dyYW1cbiAgICogQHBhcmFtIHBhcmFtcy52ZXJ0ZXhTaGFkZXJTdHIgLSBUaGUgdmVydGV4IHNoYWRlciBzb3VyY2UgY29kZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZyYWdtZW50U2hhZGVyU3RyIC0gVGhlIGZyYWdtZW50IHNoYWRlciBzb3VyY2UgY29kZVxuICAgKiBAcGFyYW0gcGFyYW1zLmF0dHJpYnV0ZU5hbWVzIC0gQXJyYXkgb2YgdmVydGV4IGF0dHJpYnV0ZSBuYW1lc1xuICAgKiBAcGFyYW0gcGFyYW1zLmF0dHJpYnV0ZVNlbWFudGljcyAtIEFycmF5IG9mIHZlcnRleCBhdHRyaWJ1dGUgc2VtYW50aWNzXG4gICAqIEBwYXJhbSBwYXJhbXMub25FcnJvciAtIE9wdGlvbmFsIGVycm9yIGNhbGxiYWNrIGZ1bmN0aW9uXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgc2hhZGVyIHByb2dyYW0sIG9yIEludmFsaWRDR0FQSVJlc291cmNlVWlkIG9uIGZhaWx1cmVcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBXZWJHTCBjb250ZXh0IGlzIGF2YWlsYWJsZVxuICAgKi9cbiAgY3JlYXRlU2hhZGVyUHJvZ3JhbSh7XG4gICAgY29uZmlnLFxuICAgIGVuZ2luZSxcbiAgICBtYXRlcmlhbCxcbiAgICBwcmltaXRpdmUsXG4gICAgdmVydGV4U2hhZGVyU3RyLFxuICAgIGZyYWdtZW50U2hhZGVyU3RyLFxuICAgIGF0dHJpYnV0ZU5hbWVzLFxuICAgIGF0dHJpYnV0ZVNlbWFudGljcyxcbiAgICBvbkVycm9yLFxuICB9OiB7XG4gICAgY29uZmlnOiBDb25maWc7XG4gICAgZW5naW5lOiBFbmdpbmU7XG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsO1xuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlO1xuICAgIHZlcnRleFNoYWRlclN0cjogc3RyaW5nO1xuICAgIGZyYWdtZW50U2hhZGVyU3RyOiBzdHJpbmc7XG4gICAgYXR0cmlidXRlTmFtZXM6IEF0dHJpYnV0ZU5hbWVzO1xuICAgIGF0dHJpYnV0ZVNlbWFudGljczogVmVydGV4QXR0cmlidXRlRW51bVtdO1xuICAgIG9uRXJyb3I/OiAobWVzc2FnZTogc3RyaW5nKSA9PiB2b2lkO1xuICB9KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZGVyUHJvZ3JhbXMuY3JlYXRlU2hhZGVyUHJvZ3JhbSh7XG4gICAgICBjb25maWcsXG4gICAgICBlbmdpbmUsXG4gICAgICBtYXRlcmlhbCxcbiAgICAgIHByaW1pdGl2ZSxcbiAgICAgIHZlcnRleFNoYWRlclN0cixcbiAgICAgIGZyYWdtZW50U2hhZGVyU3RyLFxuICAgICAgYXR0cmlidXRlTmFtZXMsXG4gICAgICBhdHRyaWJ1dGVTZW1hbnRpY3MsXG4gICAgICBvbkVycm9yLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgdW5pZm9ybSBsb2NhdGlvbnMgZm9yIGEgc2hhZGVyIHByb2dyYW0gYmFzZWQgb24gc2hhZGVyIHNlbWFudGljcyBpbmZvcm1hdGlvbi5cbiAgICogVGhpcyBtZXRob2QgZXh0cmFjdHMgdW5pZm9ybSBsb2NhdGlvbnMgZnJvbSB0aGUgY29tcGlsZWQgc2hhZGVyIHByb2dyYW0gYW5kIHN0b3JlcyB0aGVtXG4gICAqIGZvciBlZmZpY2llbnQgYWNjZXNzIGR1cmluZyByZW5kZXJpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBjb25maWcgLSBDb25maWd1cmF0aW9uIGZvciB0aGUgc2hhZGVyIHByb2dyYW1cbiAgICogQHBhcmFtIHNoYWRlclByb2dyYW1VaWQgLSBUaGUgaGFuZGxlIG9mIHRoZSBzaGFkZXIgcHJvZ3JhbVxuICAgKiBAcGFyYW0gaW5mb0FycmF5IC0gQXJyYXkgb2Ygc2hhZGVyIHNlbWFudGljcyBpbmZvcm1hdGlvblxuICAgKiBAcmV0dXJucyBUaGUgV2ViR0wgcHJvZ3JhbSBvYmplY3Qgd2l0aCBjb25maWd1cmVkIHVuaWZvcm0gbG9jYXRpb25zXG4gICAqL1xuICBzZXR1cFVuaWZvcm1Mb2NhdGlvbnMoXG4gICAgY29uZmlnOiBDb25maWcsXG4gICAgc2hhZGVyUHJvZ3JhbVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBpbmZvQXJyYXk6IFNoYWRlclNlbWFudGljc0luZm9bXVxuICApOiBXZWJHTFByb2dyYW0ge1xuICAgIHJldHVybiB0aGlzLl9fdW5pZm9ybXMuc2V0dXBVbmlmb3JtTG9jYXRpb25zKGNvbmZpZywgc2hhZGVyUHJvZ3JhbVVpZCwgaW5mb0FycmF5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIGJhc2ljIHVuaWZvcm0gbG9jYXRpb25zIHJlcXVpcmVkIGZvciBkYXRhIHRleHR1cmUgb3BlcmF0aW9ucy5cbiAgICpcbiAgICogQHBhcmFtIHNoYWRlclByb2dyYW1VaWQgLSBUaGUgaGFuZGxlIG9mIHRoZSBzaGFkZXIgcHJvZ3JhbSB0byBjb25maWd1cmVcbiAgICovXG4gIHNldHVwQmFzaWNVbmlmb3JtTG9jYXRpb25zKHNoYWRlclByb2dyYW1VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fdW5pZm9ybXMuc2V0dXBCYXNpY1VuaWZvcm1Mb2NhdGlvbnMoc2hhZGVyUHJvZ3JhbVVpZCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBhIHVuaWZvcm0gdmFsdWUgZm9yIHRleHR1cmUgYmluZGluZyBhbmQgYmluZHMgdGhlIHRleHR1cmUgdG8gdGhlIGFwcHJvcHJpYXRlIHNsb3QuXG4gICAqXG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtXyAtIFRoZSBzaGFkZXIgcHJvZ3JhbSB0byBzZXQgdGhlIHVuaWZvcm0gZm9yXG4gICAqIEBwYXJhbSBzZW1hbnRpY1N0ciAtIFRoZSBzZW1hbnRpYyBzdHJpbmcgaWRlbnRpZnlpbmcgdGhlIHVuaWZvcm1cbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIHZhbHVlIGFycmF5IGNvbnRhaW5pbmcgdGV4dHVyZSBzbG90IGluZGV4IGFuZCB0ZXh0dXJlIGRhdGFcbiAgICovXG4gIHNldFVuaWZvcm0xaUZvclRleHR1cmUoc2hhZGVyUHJvZ3JhbV86IFdlYkdMUHJvZ3JhbSwgc2VtYW50aWNTdHI6IHN0cmluZywgdmFsdWU6IGFueSkge1xuICAgIHRoaXMuX191bmlmb3Jtcy5zZXRVbmlmb3JtMWlGb3JUZXh0dXJlKHNoYWRlclByb2dyYW1fLCBzZW1hbnRpY1N0ciwgdmFsdWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgYSB1bmlmb3JtIHZhbHVlIGluIHRoZSBzaGFkZXIgcHJvZ3JhbSB3aXRoIGF1dG9tYXRpYyB0eXBlIGRldGVjdGlvbiBhbmQgY29udmVyc2lvbi5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB2YXJpb3VzIGNvbXBvc2l0aW9uIHR5cGVzIGluY2x1ZGluZyBtYXRyaWNlcywgdmVjdG9ycywgYW5kIHRleHR1cmVzLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbV8gLSBUaGUgc2hhZGVyIHByb2dyYW0gdG8gc2V0IHRoZSB1bmlmb3JtIGZvclxuICAgKiBAcGFyYW0gc2VtYW50aWNTdHIgLSBUaGUgc2VtYW50aWMgc3RyaW5nIGlkZW50aWZ5aW5nIHRoZSB1bmlmb3JtXG4gICAqIEBwYXJhbSBmaXJzdFRpbWUgLSBXaGV0aGVyIHRoaXMgaXMgdGhlIGZpcnN0IHRpbWUgc2V0dGluZyB0aGlzIHVuaWZvcm1cbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIHZhbHVlIHRvIHNldCAoY2FuIGJlIHNjYWxhciwgdmVjdG9yLCBtYXRyaXgsIG9yIHRleHR1cmUgZGF0YSlcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgdW5pZm9ybSB3YXMgc3VjY2Vzc2Z1bGx5IHNldCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBzZXRVbmlmb3JtVmFsdWUoc2hhZGVyUHJvZ3JhbV86IFdlYkdMUHJvZ3JhbSwgc2VtYW50aWNTdHI6IHN0cmluZywgX2ZpcnN0VGltZTogYm9vbGVhbiwgdmFsdWU6IGFueSkge1xuICAgIHJldHVybiB0aGlzLl9fdW5pZm9ybXMuc2V0VW5pZm9ybVZhbHVlKHNoYWRlclByb2dyYW1fLCBzZW1hbnRpY1N0ciwgX2ZpcnN0VGltZSwgdmFsdWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIHRleHR1cmVzIGFuZCBzYW1wbGVycyBiYXNlZCBvbiB0aGUgY29tcG9zaXRpb24gdHlwZSBpbmZvcm1hdGlvbi5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyBkaWZmZXJlbnQgdGV4dHVyZSB0eXBlcyBpbmNsdWRpbmcgMkQsIGN1YmUsIGFuZCB0ZXh0dXJlIGFycmF5cy5cbiAgICpcbiAgICogQHBhcmFtIGluZm8gLSBUaGUgc2hhZGVyIHNlbWFudGljcyBpbmZvIGNvbnRhaW5pbmcgY29tcG9zaXRpb24gdHlwZSBkZXRhaWxzXG4gICAqIEBwYXJhbSB2YWx1ZSAtIEFycmF5IGNvbnRhaW5pbmcgdGV4dHVyZSBzbG90LCB0ZXh0dXJlIG9iamVjdCwgYW5kIHNhbXBsZXJcbiAgICovXG4gIGJpbmRUZXh0dXJlKGluZm86IFNoYWRlclNlbWFudGljc0luZm8sIHZhbHVlOiBbbnVtYmVyLCBBYnN0cmFjdFRleHR1cmUsIFNhbXBsZXJdKSB7XG4gICAgdGhpcy5fX3VuaWZvcm1zLmJpbmRUZXh0dXJlKGluZm8sIHZhbHVlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgZm9yIHNldHRpbmcgdW5pZm9ybSB2YWx1ZXMgd2l0aCBwcm9wZXIgV2ViR0wgY2FsbHMgYmFzZWQgb24gZGF0YSB0eXBlLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHRoZSBhY3R1YWwgV2ViR0wgdW5pZm9ybSogY2FsbHMgd2l0aCBhcHByb3ByaWF0ZSB0eXBlIGNvbnZlcnNpb24uXG4gICAqXG4gICAqIEBzZWUgV2ViR0xVbmlmb3Jtcy5zZXRVbmlmb3JtVmFsdWVJbm5lclxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSB1bmlmb3JtIHdhcyBzdWNjZXNzZnVsbHkgc2V0LCBmYWxzZSBpZiBsb2NhdGlvbiBub3QgZm91bmRcbiAgICovXG4gIHNldFVuaWZvcm1WYWx1ZUlubmVyKFxuICAgIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSxcbiAgICBzZW1hbnRpY1N0cjogc3RyaW5nLFxuICAgIGluZm86IFNoYWRlclNlbWFudGljc0luZm8sXG4gICAgaXNNYXRyaXg6IGJvb2xlYW4sXG4gICAgY29tcG9uZW50TnVtYmVyOiBudW1iZXIsXG4gICAgaXNWZWN0b3I6IGJvb2xlYW4sXG4gICAgdmFsdWU6IHtcbiAgICAgIHg6IG51bWJlciB8IEFycmF5VHlwZSB8IGJvb2xlYW47XG4gICAgICB5PzogbnVtYmVyIHwgYm9vbGVhbjtcbiAgICAgIHo/OiBudW1iZXIgfCBib29sZWFuO1xuICAgICAgdz86IG51bWJlciB8IGJvb2xlYW47XG4gICAgfVxuICApIHtcbiAgICByZXR1cm4gdGhpcy5fX3VuaWZvcm1zLnNldFVuaWZvcm1WYWx1ZUlubmVyKFxuICAgICAgc2hhZGVyUHJvZ3JhbSxcbiAgICAgIHNlbWFudGljU3RyLFxuICAgICAgaW5mbyxcbiAgICAgIGlzTWF0cml4LFxuICAgICAgY29tcG9uZW50TnVtYmVyLFxuICAgICAgaXNWZWN0b3IsXG4gICAgICB2YWx1ZVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogQ29uZmlndXJlcyB2ZXJ0ZXggZGF0YSBmb3IgcmVuZGVyaW5nIGJ5IHNldHRpbmcgdXAgVkFPIHdpdGggVkJPcyBhbmQgSUJPLlxuICAgKiBUaGlzIG1ldGhvZCBiaW5kcyB2ZXJ0ZXggYXJyYXlzLCBpbmRleCBidWZmZXJzLCBhbmQgY29uZmlndXJlcyB2ZXJ0ZXggYXR0cmlidXRlIHBvaW50ZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gaGFuZGxlcyAtIE9iamVjdCBjb250YWluaW5nIFZBTywgSUJPLCBhbmQgVkJPIGhhbmRsZXNcbiAgICogQHBhcmFtIGhhbmRsZXMudmFvSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSB2ZXJ0ZXggYXJyYXkgb2JqZWN0XG4gICAqIEBwYXJhbSBoYW5kbGVzLmlib0hhbmRsZSAtIEhhbmRsZSB0byB0aGUgaW5kZXggYnVmZmVyIG9iamVjdCAob3B0aW9uYWwpXG4gICAqIEBwYXJhbSBoYW5kbGVzLnZib0hhbmRsZXMgLSBBcnJheSBvZiB2ZXJ0ZXggYnVmZmVyIG9iamVjdCBoYW5kbGVzXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIG9iamVjdCBjb250YWluaW5nIHZlcnRleCBhdHRyaWJ1dGUgaW5mb3JtYXRpb25cbiAgICogQHBhcmFtIGluc3RhbmNlSURCdWZmZXJVaWQgLSBIYW5kbGUgdG8gaW5zdGFuY2UgSUQgYnVmZmVyIGZvciBpbnN0YW5jZWQgcmVuZGVyaW5nIChvcHRpb25hbClcbiAgICogQHRocm93cyBFcnJvciBpZiByZXF1aXJlZCBidWZmZXJzIGFyZSBub3QgZm91bmRcbiAgICovXG4gIHNldFZlcnRleERhdGFUb1BpcGVsaW5lKFxuICAgIGhhbmRsZXM6IHtcbiAgICAgIHZhb0hhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgICAgIGlib0hhbmRsZT86IFdlYkdMUmVzb3VyY2VIYW5kbGU7XG4gICAgICB2Ym9IYW5kbGVzOiBBcnJheTxXZWJHTFJlc291cmNlSGFuZGxlPjtcbiAgICB9LFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIGluc3RhbmNlSURCdWZmZXJVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZFxuICApIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuc2V0VmVydGV4RGF0YVRvUGlwZWxpbmUoaGFuZGxlcywgcHJpbWl0aXZlLCBpbnN0YW5jZUlEQnVmZmVyVWlkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25maWd1cmVzIGEgbXVsdGktZHJhdyBncm91cCdzIFZBTyB3aXRoIHRoZSBtZXJnZWQgdmVydGV4IGJ1ZmZlcnMsIHRoZSBtZXJnZWRcbiAgICogdWludDMyIGluZGV4IGJ1ZmZlciwgYW5kIHRoZSBwZXItdmVydGV4IGluc3RhbmNlQmFzZSBhdHRyaWJ1dGUgKGRpdmlzb3IgMCkuXG4gICAqXG4gICAqIEBwYXJhbSBncm91cCAtIFRoZSBtdWx0aS1kcmF3IGdyb3VwIHdob3NlIHZlcnRleEhhbmRsZXMvdmVydGljZXMgYXJlIGFscmVhZHkgY3JlYXRlZFxuICAgKi9cbiAgc2V0TXVsdGlEcmF3VmVydGV4RGF0YVRvUGlwZWxpbmUoXG4gICAgZ3JvdXA6IE11bHRpRHJhd0dyb3VwLFxuICAgIHZhb0hhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSA9IGdyb3VwLnZlcnRleEhhbmRsZXM/LnZhb0hhbmRsZSA/PyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCxcbiAgICB1c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZSA9IHRydWVcbiAgKTogdm9pZCB7XG4gICAgdGhpcy5fX3ZlcnRleEJ1ZmZlcnMuc2V0TXVsdGlEcmF3VmVydGV4RGF0YVRvUGlwZWxpbmUoZ3JvdXAsIHZhb0hhbmRsZSwgdXNlTWF0ZXJpYWxTaWRBdHRyaWJ1dGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIHdpdGggaW1tdXRhYmxlIHN0b3JhZ2UgdXNpbmcgdGV4U3RvcmFnZTJELlxuICAgKiBUaGlzIG1ldGhvZCBhbGxvY2F0ZXMgdGV4dHVyZSBzdG9yYWdlIHdpdGggdGhlIHNwZWNpZmllZCBwYXJhbWV0ZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRleHR1cmUgY3JlYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5sZXZlbHMgLSBOdW1iZXIgb2YgbWlwbWFwIGxldmVscyB0byBhbGxvY2F0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIHRleHR1cmVcbiAgICovXG4gIGNyZWF0ZVRleFN0b3JhZ2UyRCh7XG4gICAgbGV2ZWxzLFxuICAgIGludGVybmFsRm9ybWF0LFxuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgfToge1xuICAgIGxldmVsczogSW5kZXg7XG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtIHwgUGl4ZWxGb3JtYXRFbnVtO1xuICAgIHdpZHRoOiBTaXplO1xuICAgIGhlaWdodDogU2l6ZTtcbiAgfSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4U3RvcmFnZTJEKHsgbGV2ZWxzLCBpbnRlcm5hbEZvcm1hdCwgd2lkdGgsIGhlaWdodCB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IHRleHR1cmUgc2FtcGxlciB3aXRoIHRoZSBzcGVjaWZpZWQgZmlsdGVyaW5nIGFuZCB3cmFwcGluZyBwYXJhbWV0ZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHNhbXBsZXIgY3JlYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5tYWdGaWx0ZXIgLSBNYWduaWZpY2F0aW9uIGZpbHRlciBtb2RlXG4gICAqIEBwYXJhbSBwYXJhbXMubWluRmlsdGVyIC0gTWluaWZpY2F0aW9uIGZpbHRlciBtb2RlXG4gICAqIEBwYXJhbSBwYXJhbXMud3JhcFMgLSBXcmFwcGluZyBtb2RlIGZvciBTIGNvb3JkaW5hdGVcbiAgICogQHBhcmFtIHBhcmFtcy53cmFwVCAtIFdyYXBwaW5nIG1vZGUgZm9yIFQgY29vcmRpbmF0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLndyYXBSIC0gV3JhcHBpbmcgbW9kZSBmb3IgUiBjb29yZGluYXRlXG4gICAqIEBwYXJhbSBwYXJhbXMuYW5pc290cm9weSAtIFdoZXRoZXIgdG8gZW5hYmxlIGFuaXNvdHJvcGljIGZpbHRlcmluZ1xuICAgKiBAcGFyYW0gcGFyYW1zLnNoYWRvd0NvbXBhcmVNb2RlIC0gV2hldGhlciB0byBlbmFibGUgc2hhZG93IGNvbXBhcmlzb24gbW9kZVxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIHNhbXBsZXJcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVTYW1wbGVyKHtcbiAgICBtYWdGaWx0ZXIsXG4gICAgbWluRmlsdGVyLFxuICAgIHdyYXBTLFxuICAgIHdyYXBULFxuICAgIHdyYXBSLFxuICAgIGFuaXNvdHJvcHksXG4gICAgc2hhZG93Q29tcGFyZU1vZGUsXG4gIH06IHtcbiAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIHdyYXBUOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgYW5pc290cm9weTogYm9vbGVhbjtcbiAgICBzaGFkb3dDb21wYXJlTW9kZTogYm9vbGVhbjtcbiAgfSkge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVNhbXBsZXIoe1xuICAgICAgbWFnRmlsdGVyLFxuICAgICAgbWluRmlsdGVyLFxuICAgICAgd3JhcFMsXG4gICAgICB3cmFwVCxcbiAgICAgIHdyYXBSLFxuICAgICAgYW5pc290cm9weSxcbiAgICAgIHNoYWRvd0NvbXBhcmVNb2RlLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgb3IgcmV0dXJucyBhbiBleGlzdGluZyB0ZXh0dXJlIHNhbXBsZXIgd2l0aCBjbGFtcC10by1lZGdlIHdyYXBwaW5nIGFuZCBsaW5lYXIgZmlsdGVyaW5nLlxuICAgKiBUaGlzIG1ldGhvZCBpbXBsZW1lbnRzIGEgc2luZ2xldG9uIHBhdHRlcm4gZm9yIGNvbW1vbmx5IHVzZWQgc2FtcGxlciBjb25maWd1cmF0aW9ucy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY2xhbXAtdG8tZWRnZSBsaW5lYXIgc2FtcGxlclxuICAgKi9cbiAgY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlckNsYW1wVG9FZGdlTGluZWFyKCkge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlckNsYW1wVG9FZGdlTGluZWFyKCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBvciByZXR1cm5zIGFuIGV4aXN0aW5nIHRleHR1cmUgc2FtcGxlciB3aXRoIHJlcGVhdCB3cmFwcGluZyBhbmQgbmVhcmVzdCBmaWx0ZXJpbmcuXG4gICAqIFRoaXMgbWV0aG9kIGltcGxlbWVudHMgYSBzaW5nbGV0b24gcGF0dGVybiBmb3IgY29tbW9ubHkgdXNlZCBzYW1wbGVyIGNvbmZpZ3VyYXRpb25zLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSByZXBlYXQgbmVhcmVzdCBzYW1wbGVyXG4gICAqL1xuICBjcmVhdGVPckdldFRleHR1cmVTYW1wbGVyUmVwZWF0TmVhcmVzdCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXROZWFyZXN0KCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBvciByZXR1cm5zIGFuIGV4aXN0aW5nIHRleHR1cmUgc2FtcGxlciB3aXRoIHJlcGVhdCB3cmFwcGluZyBhbmQgdHJpbGluZWFyIGZpbHRlcmluZy5cbiAgICogVGhpcyBtZXRob2QgaW1wbGVtZW50cyBhIHNpbmdsZXRvbiBwYXR0ZXJuIGZvciBjb21tb25seSB1c2VkIHNhbXBsZXIgY29uZmlndXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIHJlcGVhdCB0cmlsaW5lYXIgc2FtcGxlclxuICAgKi9cbiAgY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclJlcGVhdFRyaUxpbmVhcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXRUcmlMaW5lYXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIG9yIHJldHVybnMgYW4gZXhpc3RpbmcgdGV4dHVyZSBzYW1wbGVyIGNvbmZpZ3VyZWQgZm9yIHNoYWRvdyBtYXBwaW5nLlxuICAgKiBUaGlzIHNhbXBsZXIgdXNlcyBuZWFyZXN0IGZpbHRlcmluZyBhbmQgZW5hYmxlcyBzaGFkb3cgY29tcGFyaXNvbiBmdW5jdGlvbmFsaXR5LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBzaGFkb3cgc2FtcGxlclxuICAgKi9cbiAgY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclNoYWRvdygpIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJTaGFkb3coKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgMkQgdGV4dHVyZSBmcm9tIEltYWdlQml0bWFwIGRhdGEgd2l0aCBzcGVjaWZpZWQgcGFyYW1ldGVycy5cbiAgICogVGhpcyBtZXRob2QgYWxsb2NhdGVzIHRleHR1cmUgc3RvcmFnZSBhbmQgdXBsb2FkcyB0aGUgaW1hZ2UgZGF0YSB0byB0aGUgR1BVLlxuICAgKlxuICAgKiBAcGFyYW0gaW1hZ2VEYXRhIC0gVGhlIEltYWdlQml0bWFwIG9yIEltYWdlQml0bWFwU291cmNlIGRhdGEgdG8gdXBsb2FkXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGV4dHVyZSBjcmVhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcy50eXBlIC0gRGF0YSB0eXBlIG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIGF1dG9tYXRpY2FsbHlcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdGV4dHVyZVxuICAgKi9cbiAgYXN5bmMgY3JlYXRlVGV4dHVyZUZyb21JbWFnZUJpdG1hcERhdGEoXG4gICAgaW1hZ2VEYXRhOiBJbWFnZUJpdG1hcERhdGEsXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZUZvcm1hdEVudW07XG4gICAgICB3aWR0aDogU2l6ZTtcbiAgICAgIGhlaWdodDogU2l6ZTtcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgICB9XG4gICk6IFByb21pc2U8V2ViR0xSZXNvdXJjZUhhbmRsZT4ge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZUZyb21JbWFnZUJpdG1hcERhdGEoaW1hZ2VEYXRhLCB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIGZyb20gYW4gSFRNTCBpbWFnZSBlbGVtZW50IHdpdGggc3BlY2lmaWVkIHBhcmFtZXRlcnMuXG4gICAqIFRoaXMgbWV0aG9kIGFsbG9jYXRlcyB0ZXh0dXJlIHN0b3JhZ2UgYW5kIHVwbG9hZHMgdGhlIGltYWdlIGRhdGEgdG8gdGhlIEdQVS5cbiAgICpcbiAgICogQHBhcmFtIGltYWdlRGF0YSAtIFRoZSBIVE1MIGltYWdlIGVsZW1lbnQgY29udGFpbmluZyB0aGUgaW1hZ2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRleHR1cmUgY3JlYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBQaXhlbCBmb3JtYXQgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMudHlwZSAtIERhdGEgdHlwZSBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcy5nZW5lcmF0ZU1pcG1hcCAtIFdoZXRoZXIgdG8gZ2VuZXJhdGUgbWlwbWFwcyBhdXRvbWF0aWNhbGx5XG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIHRleHR1cmVcbiAgICovXG4gIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tSFRNTEltYWdlRWxlbWVudChcbiAgICBpbWFnZURhdGE6IEhUTUxJbWFnZUVsZW1lbnQsXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgICB3aWR0aDogU2l6ZTtcbiAgICAgIGhlaWdodDogU2l6ZTtcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgICB9XG4gICk6IFByb21pc2U8V2ViR0xSZXNvdXJjZUhhbmRsZT4ge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZUZyb21IVE1MSW1hZ2VFbGVtZW50KGltYWdlRGF0YSwge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgMkQgdGV4dHVyZSBhcnJheSB3aXRoIHNwZWNpZmllZCBkaW1lbnNpb25zIGFuZCBmb3JtYXQuXG4gICAqIFRleHR1cmUgYXJyYXlzIGFsbG93IHN0b3JpbmcgbXVsdGlwbGUgdGV4dHVyZSBsYXllcnMgaW4gYSBzaW5nbGUgdGV4dHVyZSBvYmplY3QuXG4gICAqXG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIGVhY2ggdGV4dHVyZSBsYXllclxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIGVhY2ggdGV4dHVyZSBsYXllclxuICAgKiBAcGFyYW0gYXJyYXlMZW5ndGggLSBOdW1iZXIgb2YgdGV4dHVyZSBsYXllcnMgaW4gdGhlIGFycmF5XG4gICAqIEBwYXJhbSBtaXBMZXZlbENvdW50IC0gTnVtYmVyIG9mIG1pcG1hcCBsZXZlbHNcbiAgICogQHBhcmFtIGludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBmb3JtYXQgLSBQaXhlbCBmb3JtYXQgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSB0eXBlIC0gRGF0YSB0eXBlIG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gaW1hZ2VEYXRhIC0gVHlwZWQgYXJyYXkgY29udGFpbmluZyB0aGUgdGV4dHVyZSBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdGV4dHVyZSBhcnJheVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZUFycmF5KFxuICAgIHdpZHRoOiBTaXplLFxuICAgIGhlaWdodDogU2l6ZSxcbiAgICBhcnJheUxlbmd0aDogU2l6ZSxcbiAgICBtaXBMZXZlbENvdW50OiBTaXplLFxuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bSxcbiAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bSxcbiAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bSxcbiAgICBpbWFnZURhdGE6IFR5cGVkQXJyYXlcbiAgKTogQ0dBUElSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVUZXh0dXJlQXJyYXkoXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGFycmF5TGVuZ3RoLFxuICAgICAgbWlwTGV2ZWxDb3VudCxcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGltYWdlRGF0YVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogQWxsb2NhdGVzIHRleHR1cmUgc3RvcmFnZSB3aXRob3V0IHVwbG9hZGluZyBhbnkgaW1hZ2UgZGF0YS5cbiAgICogVGhpcyBtZXRob2QgY3JlYXRlcyBhbiBlbXB0eSB0ZXh0dXJlIHdpdGggdGhlIHNwZWNpZmllZCBmb3JtYXQgYW5kIGRpbWVuc2lvbnMuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGV4dHVyZSBhbGxvY2F0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuZm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLm1pcExldmVsQ291bnQgLSBOdW1iZXIgb2YgbWlwbWFwIGxldmVscyB0byBhbGxvY2F0ZVxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBhbGxvY2F0ZWQgdGV4dHVyZVxuICAgKi9cbiAgYWxsb2NhdGVUZXh0dXJlKHtcbiAgICBmb3JtYXQsXG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIG1pcExldmVsQ291bnQsXG4gIH06IHtcbiAgICBmb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtO1xuICAgIHdpZHRoOiBTaXplO1xuICAgIGhlaWdodDogU2l6ZTtcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudDtcbiAgfSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuYWxsb2NhdGVUZXh0dXJlKHsgZm9ybWF0LCB3aWR0aCwgaGVpZ2h0LCBtaXBMZXZlbENvdW50IH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGltYWdlIGRhdGEgdG8gYSBzcGVjaWZpYyBtaXAgbGV2ZWwgb2YgYW4gZXhpc3RpbmcgMkQgdGV4dHVyZS5cbiAgICogVGhpcyBtZXRob2Qgc3VwcG9ydHMgdXBsb2FkaW5nIGRhdGEgd2l0aCByb3cgcGFkZGluZywgZXh0cmFjdGluZyBvbmx5IHRoZSByZWxldmFudCBwaXhlbHMuXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgaW1hZ2UgbG9hZGluZ1xuICAgKiBAcGFyYW0gcGFyYW1zLm1pcExldmVsIC0gVGhlIG1pcCBsZXZlbCB0byBsb2FkIHRoZSBpbWFnZSB0b1xuICAgKiBAcGFyYW0gcGFyYW1zLnRleHR1cmVVaWQgLSBUaGUgaGFuZGxlIG9mIHRoZSB0YXJnZXQgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIFRoZSBmb3JtYXQgb2YgdGhlIGltYWdlXG4gICAqIEBwYXJhbSBwYXJhbXMudHlwZSAtIFRoZSBkYXRhIHR5cGUgb2YgdGhlIGltYWdlXG4gICAqIEBwYXJhbSBwYXJhbXMueE9mZnNldCAtIFggb2Zmc2V0IG9mIHRoZSBjb3B5IHJlZ2lvblxuICAgKiBAcGFyYW0gcGFyYW1zLnlPZmZzZXQgLSBZIG9mZnNldCBvZiB0aGUgY29weSByZWdpb25cbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIHRoZSBpbWFnZSB0byBjb3B5XG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSBpbWFnZSB0byBjb3B5XG4gICAqIEBwYXJhbSBwYXJhbXMucm93U2l6ZUJ5UGl4ZWwgLSBTaXplIG9mIGVhY2ggcm93IGluIHBpeGVscyAoaW5jbHVkaW5nIHBhZGRpbmcpXG4gICAqIEBwYXJhbSBwYXJhbXMuZGF0YSAtIFRoZSB0eXBlZCBhcnJheSBjb250YWluaW5nIHRoZSBpbWFnZSBkYXRhXG4gICAqL1xuICBsb2FkSW1hZ2VUb01pcExldmVsT2ZUZXh0dXJlMkQoe1xuICAgIG1pcExldmVsLFxuICAgIHRleHR1cmVVaWQsXG4gICAgZm9ybWF0LFxuICAgIHR5cGUsXG4gICAgeE9mZnNldCxcbiAgICB5T2Zmc2V0LFxuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICByb3dTaXplQnlQaXhlbCxcbiAgICBkYXRhLFxuICB9OiB7XG4gICAgbWlwTGV2ZWw6IEluZGV4O1xuICAgIHRleHR1cmVVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGU7XG4gICAgZm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICB4T2Zmc2V0OiBudW1iZXI7XG4gICAgeU9mZnNldDogbnVtYmVyO1xuICAgIHdpZHRoOiBudW1iZXI7XG4gICAgaGVpZ2h0OiBudW1iZXI7XG4gICAgcm93U2l6ZUJ5UGl4ZWw6IG51bWJlcjtcbiAgICBkYXRhOiBUeXBlZEFycmF5O1xuICB9KSB7XG4gICAgdGhpcy5fX3RleHR1cmVzLmxvYWRJbWFnZVRvTWlwTGV2ZWxPZlRleHR1cmUyRCh7XG4gICAgICBtaXBMZXZlbCxcbiAgICAgIHRleHR1cmVVaWQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgeE9mZnNldCxcbiAgICAgIHlPZmZzZXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIHJvd1NpemVCeVBpeGVsLFxuICAgICAgZGF0YSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgMkQgdGV4dHVyZSBmcm9tIGEgdHlwZWQgYXJyYXkgd2l0aCBzcGVjaWZpZWQgcGFyYW1ldGVycy5cbiAgICogVGhpcyBtZXRob2QgaXMgdXNlZnVsIGZvciBjcmVhdGluZyB0ZXh0dXJlcyBmcm9tIHJhdyBwaXhlbCBkYXRhLlxuICAgKlxuICAgKiBAcGFyYW0gaW1hZ2VEYXRhIC0gVGhlIHR5cGVkIGFycmF5IGNvbnRhaW5pbmcgdGhlIHBpeGVsIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0ZXh0dXJlIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuZm9ybWF0IC0gUGl4ZWwgZm9ybWF0IG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zLnR5cGUgLSBEYXRhIHR5cGUgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMuZ2VuZXJhdGVNaXBtYXAgLSBXaGV0aGVyIHRvIGdlbmVyYXRlIG1pcG1hcHMgYXV0b21hdGljYWxseVxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIHRleHR1cmVcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVGcm9tVHlwZWRBcnJheShcbiAgICBpbWFnZURhdGE6IFR5cGVkQXJyYXksXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZUZvcm1hdEVudW07XG4gICAgICB3aWR0aDogU2l6ZTtcbiAgICAgIGhlaWdodDogU2l6ZTtcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgICB9XG4gICk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZUZyb21UeXBlZEFycmF5KGltYWdlRGF0YSwge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgY29tcHJlc3NlZCB0ZXh0dXJlIGZyb20gcHJlLXRyYW5zY29kZWQgdGV4dHVyZSBkYXRhIGZvciBtdWx0aXBsZSBtaXAgbGV2ZWxzLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHZhcmlvdXMgY29tcHJlc3NlZCB0ZXh0dXJlIGZvcm1hdHMgYW5kIHVwbG9hZHMgdGhlIGRhdGEgdG8gR1BVLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZURhdGFBcnJheSAtIEFycmF5IG9mIHRleHR1cmUgZGF0YSBmb3IgZWFjaCBtaXBtYXAgbGV2ZWxcbiAgICogQHBhcmFtIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgLSBUaGUgY29tcHJlc3Npb24gZm9ybWF0IHR5cGUgKGUuZy4sIERYVCwgRVRDLCBBU1RDKVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCBjb21wcmVzc2VkIHRleHR1cmVcbiAgICovXG4gIGFzeW5jIGNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlKFxuICAgIHRleHR1cmVEYXRhQXJyYXk6IFRleHR1cmVEYXRhW10sXG4gICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZTogQ29tcHJlc3Npb25UZXh0dXJlVHlwZUVudW1cbiAgKTogUHJvbWlzZTxXZWJHTFJlc291cmNlSGFuZGxlPiB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVDb21wcmVzc2VkVGV4dHVyZSh0ZXh0dXJlRGF0YUFycmF5LCBjb21wcmVzc2lvblRleHR1cmVUeXBlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgY29tcHJlc3NlZCB0ZXh0dXJlIGZyb20gYSBCYXNpcyBVbml2ZXJzYWwgZmlsZS5cbiAgICogVGhpcyBtZXRob2QgYXV0b21hdGljYWxseSBkZXRlY3RzIHRoZSBiZXN0IGNvbXByZXNzaW9uIGZvcm1hdCBzdXBwb3J0ZWQgYnkgdGhlIGhhcmR3YXJlXG4gICAqIGFuZCB0cmFuc2NvZGVzIHRoZSBCYXNpcyBmaWxlIGFjY29yZGluZ2x5LlxuICAgKlxuICAgKiBAcGFyYW0gYmFzaXNGaWxlIC0gVGhlIEJhc2lzIFVuaXZlcnNhbCBmaWxlIGNvbnRhaW5pbmcgdGhlIGNvbXByZXNzZWQgdGV4dHVyZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGV4dHVyZSBjcmVhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLmJvcmRlciAtIEJvcmRlciB3aWR0aCAobXVzdCBiZSAwIGluIFdlYkdMKVxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIGNvbXByZXNzZWQgdGV4dHVyZVxuICAgKi9cbiAgY3JlYXRlQ29tcHJlc3NlZFRleHR1cmVGcm9tQmFzaXMoXG4gICAgYmFzaXNGaWxlOiBCYXNpc0ZpbGUsXG4gICAge1xuICAgICAgYm9yZGVyLFxuICAgIH06IHtcbiAgICAgIGJvcmRlcjogU2l6ZTtcbiAgICB9XG4gICk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlQ29tcHJlc3NlZFRleHR1cmVGcm9tQmFzaXMoYmFzaXNGaWxlLCB7IGJvcmRlciB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IGZyYW1lYnVmZmVyIG9iamVjdCBmb3Igb2ZmLXNjcmVlbiByZW5kZXJpbmcuXG4gICAqIEZyYW1lYnVmZmVycyBhcmUgdXNlZCBmb3IgcmVuZGVyLXRvLXRleHR1cmUgb3BlcmF0aW9ucyBhbmQgcG9zdC1wcm9jZXNzaW5nIGVmZmVjdHMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgZnJhbWVidWZmZXIgb2JqZWN0XG4gICAqL1xuICBjcmVhdGVGcmFtZUJ1ZmZlck9iamVjdCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lYnVmZmVycy5jcmVhdGVGcmFtZUJ1ZmZlck9iamVjdCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIGEgY29sb3IgYnVmZmVyICh0ZXh0dXJlIG9yIHJlbmRlcmJ1ZmZlcikgdG8gYSBmcmFtZWJ1ZmZlciBvYmplY3QuXG4gICAqIFRoaXMgbWV0aG9kIHN1cHBvcnRzIGJvdGggcmVndWxhciB0ZXh0dXJlcyBhbmQgbXVsdGl2aWV3IFZSIHRleHR1cmVzLlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSBhdHRhY2htZW50SW5kZXggLSBUaGUgY29sb3IgYXR0YWNobWVudCBpbmRleCAoMC1iYXNlZClcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgLSBUaGUgdGV4dHVyZSBvciByZW5kZXJidWZmZXIgdG8gYXR0YWNoXG4gICAqL1xuICBhdHRhY2hDb2xvckJ1ZmZlclRvRnJhbWVCdWZmZXJPYmplY3QoZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCBhdHRhY2htZW50SW5kZXg6IEluZGV4LCByZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSkge1xuICAgIHRoaXMuX19mcmFtZWJ1ZmZlcnMuYXR0YWNoQ29sb3JCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KGZyYW1lYnVmZmVyLCBhdHRhY2htZW50SW5kZXgsIHJlbmRlcmFibGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIGEgc3BlY2lmaWMgbGF5ZXIgb2YgYSB0ZXh0dXJlIGFycmF5IHRvIGEgZnJhbWVidWZmZXIgb2JqZWN0LlxuICAgKiBUaGlzIG1ldGhvZCBpcyB1c2VmdWwgZm9yIHJlbmRlcmluZyB0byBpbmRpdmlkdWFsIGxheWVycyBvZiBhIHRleHR1cmUgYXJyYXkuXG4gICAqXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciAtIFRoZSBmcmFtZWJ1ZmZlciB0byBhdHRhY2ggdG9cbiAgICogQHBhcmFtIGF0dGFjaG1lbnRJbmRleCAtIFRoZSBjb2xvciBhdHRhY2htZW50IGluZGV4ICgwLWJhc2VkKVxuICAgKiBAcGFyYW0gcmVuZGVyYWJsZSAtIFRoZSB0ZXh0dXJlIGFycmF5IHRvIGF0dGFjaFxuICAgKiBAcGFyYW0gbGF5ZXJJbmRleCAtIFRoZSBsYXllciBpbmRleCB3aXRoaW4gdGhlIHRleHR1cmUgYXJyYXlcbiAgICogQHBhcmFtIG1pcExldmVsIC0gVGhlIG1pcCBsZXZlbCB0byBhdHRhY2hcbiAgICovXG4gIGF0dGFjaENvbG9yQnVmZmVyTGF5ZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KFxuICAgIGZyYW1lYnVmZmVyOiBGcmFtZUJ1ZmZlcixcbiAgICBhdHRhY2htZW50SW5kZXg6IEluZGV4LFxuICAgIHJlbmRlcmFibGU6IElSZW5kZXJhYmxlLFxuICAgIGxheWVySW5kZXg6IEluZGV4LFxuICAgIG1pcExldmVsOiBJbmRleFxuICApIHtcbiAgICB0aGlzLl9fZnJhbWVidWZmZXJzLmF0dGFjaENvbG9yQnVmZmVyTGF5ZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KFxuICAgICAgZnJhbWVidWZmZXIsXG4gICAgICBhdHRhY2htZW50SW5kZXgsXG4gICAgICByZW5kZXJhYmxlLFxuICAgICAgbGF5ZXJJbmRleCxcbiAgICAgIG1pcExldmVsXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBdHRhY2hlcyBhIHNwZWNpZmljIGZhY2Ugb2YgYSBjdWJlIHRleHR1cmUgdG8gYSBmcmFtZWJ1ZmZlciBvYmplY3QuXG4gICAqIFRoaXMgbWV0aG9kIGlzIHVzZWQgZm9yIHJlbmRlcmluZyB0byBpbmRpdmlkdWFsIGZhY2VzIG9mIGN1YmUgbWFwcy5cbiAgICpcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIC0gVGhlIGZyYW1lYnVmZmVyIHRvIGF0dGFjaCB0b1xuICAgKiBAcGFyYW0gYXR0YWNobWVudEluZGV4IC0gVGhlIGNvbG9yIGF0dGFjaG1lbnQgaW5kZXggKDAtYmFzZWQpXG4gICAqIEBwYXJhbSBmYWNlSW5kZXggLSBUaGUgY3ViZSBmYWNlIGluZGV4ICgwLTU6ICtYLCAtWCwgK1ksIC1ZLCArWiwgLVopXG4gICAqIEBwYXJhbSBtaXBMZXZlbCAtIFRoZSBtaXAgbGV2ZWwgdG8gYXR0YWNoXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIC0gVGhlIGN1YmUgdGV4dHVyZSB0byBhdHRhY2hcbiAgICovXG4gIGF0dGFjaENvbG9yQnVmZmVyQ3ViZVRvRnJhbWVCdWZmZXJPYmplY3QoXG4gICAgZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLFxuICAgIGF0dGFjaG1lbnRJbmRleDogSW5kZXgsXG4gICAgZmFjZUluZGV4OiBJbmRleCxcbiAgICBtaXBMZXZlbDogSW5kZXgsXG4gICAgcmVuZGVyYWJsZTogSVJlbmRlcmFibGVcbiAgKSB7XG4gICAgdGhpcy5fX2ZyYW1lYnVmZmVycy5hdHRhY2hDb2xvckJ1ZmZlckN1YmVUb0ZyYW1lQnVmZmVyT2JqZWN0KFxuICAgICAgZnJhbWVidWZmZXIsXG4gICAgICBhdHRhY2htZW50SW5kZXgsXG4gICAgICBmYWNlSW5kZXgsXG4gICAgICBtaXBMZXZlbCxcbiAgICAgIHJlbmRlcmFibGVcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIGEgZGVwdGggYnVmZmVyIHRvIGEgZnJhbWVidWZmZXIgb2JqZWN0LlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIC0gVGhlIGRlcHRoIHRleHR1cmUgb3IgcmVuZGVyYnVmZmVyIHRvIGF0dGFjaFxuICAgKi9cbiAgYXR0YWNoRGVwdGhCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KGZyYW1lYnVmZmVyOiBGcmFtZUJ1ZmZlciwgcmVuZGVyYWJsZTogSVJlbmRlcmFibGUpIHtcbiAgICB0aGlzLl9fZnJhbWVidWZmZXJzLmF0dGFjaERlcHRoQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChmcmFtZWJ1ZmZlciwgcmVuZGVyYWJsZSk7XG4gIH1cblxuICAvKipcbiAgICogQXR0YWNoZXMgYSBzdGVuY2lsIGJ1ZmZlciB0byBhIGZyYW1lYnVmZmVyIG9iamVjdC5cbiAgICpcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIC0gVGhlIGZyYW1lYnVmZmVyIHRvIGF0dGFjaCB0b1xuICAgKiBAcGFyYW0gcmVuZGVyYWJsZSAtIFRoZSBzdGVuY2lsIHRleHR1cmUgb3IgcmVuZGVyYnVmZmVyIHRvIGF0dGFjaFxuICAgKi9cbiAgYXR0YWNoU3RlbmNpbEJ1ZmZlclRvRnJhbWVCdWZmZXJPYmplY3QoZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCByZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSkge1xuICAgIHRoaXMuX19mcmFtZWJ1ZmZlcnMuYXR0YWNoU3RlbmNpbEJ1ZmZlclRvRnJhbWVCdWZmZXJPYmplY3QoZnJhbWVidWZmZXIsIHJlbmRlcmFibGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIGEgY29tYmluZWQgZGVwdGgtc3RlbmNpbCBidWZmZXIgdG8gYSBmcmFtZWJ1ZmZlciBvYmplY3QuXG4gICAqXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciAtIFRoZSBmcmFtZWJ1ZmZlciB0byBhdHRhY2ggdG9cbiAgICogQHBhcmFtIHJlbmRlcmFibGUgLSBUaGUgZGVwdGgtc3RlbmNpbCB0ZXh0dXJlIG9yIHJlbmRlcmJ1ZmZlciB0byBhdHRhY2hcbiAgICovXG4gIGF0dGFjaERlcHRoU3RlbmNpbEJ1ZmZlclRvRnJhbWVCdWZmZXJPYmplY3QoZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCByZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSkge1xuICAgIHRoaXMuX19mcmFtZWJ1ZmZlcnMuYXR0YWNoRGVwdGhTdGVuY2lsQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChmcmFtZWJ1ZmZlciwgcmVuZGVyYWJsZSk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIFJlbmRlcmJ1ZmZlclxuICAgKi9cbiAgY3JlYXRlUmVuZGVyQnVmZmVyKFxuICAgIHdpZHRoOiBTaXplLFxuICAgIGhlaWdodDogU2l6ZSxcbiAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW0sXG4gICAgaXNNU0FBOiBib29sZWFuLFxuICAgIHNhbXBsZUNvdW50TVNBQTogQ291bnRcbiAgKSB7XG4gICAgcmV0dXJuIHRoaXMuX19mcmFtZWJ1ZmZlcnMuY3JlYXRlUmVuZGVyQnVmZmVyKHdpZHRoLCBoZWlnaHQsIGludGVybmFsRm9ybWF0LCBpc01TQUEsIHNhbXBsZUNvdW50TVNBQSk7XG4gIH1cblxuICAvKipcbiAgICogc2V0IGRyYXdUYXJnZXRzXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlclxuICAgKi9cbiAgc2V0RHJhd1RhcmdldHMocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIHRoaXMuX19mcmFtZWJ1ZmZlcnMuc2V0RHJhd1RhcmdldHMocmVuZGVyUGFzcyk7XG4gIH1cblxuICAvKipcbiAgICogYmluZCBGcmFtZWJ1ZmZlclxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXJcbiAgICovXG4gIGJpbmRGcmFtZWJ1ZmZlcihmcmFtZWJ1ZmZlcj86IEZyYW1lQnVmZmVyKSB7XG4gICAgdGhpcy5fX2ZyYW1lYnVmZmVycy5iaW5kRnJhbWVidWZmZXIoZnJhbWVidWZmZXIpO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIFJlbmRlclRhcmdldFRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtMFxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIG1pcExldmVsQ291bnQsXG4gICAgZm9ybWF0LFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIG1pcExldmVsQ291bnQ6IENvdW50O1xuICAgIGZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gIH0pIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmUoeyB3aWR0aCwgaGVpZ2h0LCBtaXBMZXZlbENvdW50LCBmb3JtYXQgfSk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgUmVuZGVyVGFyZ2V0VGV4dHVyZUFycmF5XG4gICAqIEBwYXJhbSBwYXJhbTBcbiAgICogQHJldHVybnNcbiAgICovXG4gIGNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmVBcnJheSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIGludGVybmFsRm9ybWF0LFxuICAgIGFycmF5TGVuZ3RoLFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBhcnJheUxlbmd0aDogQ291bnQ7XG4gIH0pOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmVBcnJheSh7IHdpZHRoLCBoZWlnaHQsIGludGVybmFsRm9ybWF0LCBhcnJheUxlbmd0aCB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgYSBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZVxuICAgKiBAcGFyYW0gcGFyYW0wXG4gICAqIEByZXR1cm5zXG4gICAqL1xuICBjcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIG1pcExldmVsQ291bnQsXG4gICAgZm9ybWF0LFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIG1pcExldmVsQ291bnQ6IFNpemU7XG4gICAgZm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgfSkge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUoeyB3aWR0aCwgaGVpZ2h0LCBtaXBMZXZlbENvdW50LCBmb3JtYXQgfSk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgQ3ViZVRleHR1cmVcbiAgICpcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnRcbiAgICogQHBhcmFtIGltYWdlc1xuICAgKiBAcGFyYW0gd2lkdGhcbiAgICogQHBhcmFtIGhlaWdodFxuICAgKiBAcmV0dXJucyByZXNvdXJjZSBoYW5kbGVcbiAgICovXG4gIGNyZWF0ZUN1YmVUZXh0dXJlKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIG1pcExldmVsQ291bnQ6IENvdW50LFxuICAgIGltYWdlczogQXJyYXk8e1xuICAgICAgcG9zWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1k6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBwb3NaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgIH0+LFxuICAgIHdpZHRoOiBTaXplLFxuICAgIGhlaWdodDogU2l6ZVxuICApOiBbbnVtYmVyLCBTYW1wbGVyXSB7XG4gICAgcmV0dXJuIHRoaXMuX19jdWJlVGV4dHVyZXMuY3JlYXRlQ3ViZVRleHR1cmUoZW5naW5lLCBtaXBMZXZlbENvdW50LCBpbWFnZXMsIHdpZHRoLCBoZWlnaHQpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBDdWJlIFRleHR1cmUgZnJvbSBpbWFnZSBmaWxlcy5cbiAgICogQHBhcmFtIGJhc2VVcmkgdGhlIGJhc2UgdXJpIHRvIGxvYWQgaW1hZ2VzO1xuICAgKiBAcGFyYW0gbWlwTGV2ZWxDb3VudCB0aGUgbnVtYmVyIG9mIG1pcCBsZXZlbHMgKGluY2x1ZGUgcm9vdCBsZXZlbCkuIGlmIG5vIG1pcG1hcCwgdGhlIHZhbHVlIHNob3VsZCBiZSAxO1xuICAgKiBAcmV0dXJucyB0aGUgV2ViR0xSZXNvdXJjZUhhbmRsZSBmb3IgdGhlIGdlbmVyYXRlZCBDdWJlIFRleHR1cmVcbiAgICovXG4gIGNyZWF0ZUN1YmVUZXh0dXJlRnJvbUZpbGVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGJhc2VVcmk6IHN0cmluZyxcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudCxcbiAgICBpc05hbWVQb3NOZWc6IGJvb2xlYW4sXG4gICAgaGRyaUZvcm1hdDogSGRyaUZvcm1hdEVudW1cbiAgKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jdWJlVGV4dHVyZXMuY3JlYXRlQ3ViZVRleHR1cmVGcm9tRmlsZXMoZW5naW5lLCBiYXNlVXJpLCBtaXBMZXZlbENvdW50LCBpc05hbWVQb3NOZWcsIGhkcmlGb3JtYXQpO1xuICB9XG5cbiAgY3JlYXRlQ3ViZVRleHR1cmVGcm9tQmFzaXMoXG4gICAgYmFzaXNGaWxlOiBCYXNpc0ZpbGUsXG4gICAgb3B0aW9uczogUGFyYW1ldGVyczxXZWJHTEN1YmVUZXh0dXJlc1snY3JlYXRlQ3ViZVRleHR1cmVGcm9tQmFzaXMnXT5bMV1cbiAgKSB7XG4gICAgcmV0dXJuIHRoaXMuX19jdWJlVGV4dHVyZXMuY3JlYXRlQ3ViZVRleHR1cmVGcm9tQmFzaXMoYmFzaXNGaWxlLCBvcHRpb25zKTtcbiAgfVxuXG4gIHNldFdlYkdMVGV4dHVyZURpcmVjdGx5KHdlYkdMVGV4dHVyZTogV2ViR0xUZXh0dXJlKSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5zZXRXZWJHTFRleHR1cmVEaXJlY3RseSh3ZWJHTFRleHR1cmUpO1xuICB9XG5cbiAgYXN5bmMgY3JlYXRlVGV4dHVyZUZyb21EYXRhVXJpKFxuICAgIGRhdGFVcmk6IHN0cmluZyxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bTtcbiAgICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gICAgfVxuICApOiBQcm9taXNlPFdlYkdMUmVzb3VyY2VIYW5kbGU+IHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVGcm9tRGF0YVVyaShkYXRhVXJpLCB7IGludGVybmFsRm9ybWF0LCBmb3JtYXQsIHR5cGUsIGdlbmVyYXRlTWlwbWFwIH0pO1xuICB9XG5cbiAgdXBkYXRlVGV4dHVyZShcbiAgICB0ZXh0dXJlVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIHRleHR1cmVEYXRhOiBEaXJlY3RUZXh0dXJlRGF0YSxcbiAgICB7XG4gICAgICBsZXZlbCxcbiAgICAgIG9mZnNldFgsXG4gICAgICBvZmZzZXRZLFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgIH06IHtcbiAgICAgIGxldmVsOiBJbmRleDtcbiAgICAgIG9mZnNldFg6IE9mZnNldDtcbiAgICAgIG9mZnNldFk6IE9mZnNldDtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICB9XG4gICkge1xuICAgIHRoaXMuX190ZXh0dXJlcy51cGRhdGVUZXh0dXJlKHRleHR1cmVVaWQsIHRleHR1cmVEYXRhLCB7IGxldmVsLCBvZmZzZXRYLCBvZmZzZXRZLCB3aWR0aCwgaGVpZ2h0LCBmb3JtYXQsIHR5cGUgfSk7XG4gIH1cblxuICBkZWxldGVGcmFtZUJ1ZmZlck9iamVjdChmcmFtZUJ1ZmZlck9iamVjdEhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuX19mcmFtZWJ1ZmZlcnMuZGVsZXRlRnJhbWVCdWZmZXJPYmplY3QoZnJhbWVCdWZmZXJPYmplY3RIYW5kbGUpO1xuICB9XG5cbiAgZGVsZXRlUmVuZGVyQnVmZmVyKHJlbmRlckJ1ZmZlclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuX19mcmFtZWJ1ZmZlcnMuZGVsZXRlUmVuZGVyQnVmZmVyKHJlbmRlckJ1ZmZlclVpZCk7XG4gIH1cblxuICAvKipcbiAgICogV2ViR0wgaGFzIG5vIHRleHR1cmUgdmlld3M6IHJldHVybnMgLTEuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZVxuICAgKiBAcmV0dXJucyAtMVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZChfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVZpZXcyZChfdGV4dHVyZUhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogV2ViR0wgaGFzIG5vIHRleHR1cmUgdmlld3M6IHJldHVybnMgLTEuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZVxuICAgKiBAcmV0dXJucyAtMVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldChfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldChfdGV4dHVyZUhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogV2ViR0wgaGFzIG5vIHRleHR1cmUgdmlld3M6IHJldHVybnMgLTEuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgY3ViZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIC0xXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlVmlld0N1YmUoX3RleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVWaWV3Q3ViZShfdGV4dHVyZUhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogV2ViR0wgaGFzIG5vIHRleHR1cmUgdmlld3M6IHJldHVybnMgLTEuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgYXJyYXkgdGV4dHVyZVxuICAgKiBAcGFyYW0gX2FycmF5TGF5ZXJDb3VudCAtIE51bWJlciBvZiBsYXllcnMgb2YgdGhlIHZpZXdcbiAgICogQHJldHVybnMgLTFcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVWaWV3MmRBcnJheShfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSwgX2FycmF5TGF5ZXJDb3VudDogQ291bnQpOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmNyZWF0ZVRleHR1cmVWaWV3MmRBcnJheShfdGV4dHVyZUhhbmRsZSwgX2FycmF5TGF5ZXJDb3VudCk7XG4gIH1cblxuICAvKipcbiAgICogV2ViR0wgaGFzIG5vIHRleHR1cmUgdmlld3M6IHJldHVybnMgLTEuIExheWVycyBhcmUgYXR0YWNoZWQgd2l0aFxuICAgKiBhdHRhY2hDb2xvckJ1ZmZlckxheWVyVG9GcmFtZUJ1ZmZlck9iamVjdCBpbnN0ZWFkLlxuICAgKlxuICAgKiBAcGFyYW0gX3RleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGFycmF5IHRleHR1cmVcbiAgICogQHBhcmFtIF9hcnJheUlkeCAtIExheWVyIHRvIHJlbmRlciB0b1xuICAgKiBAcGFyYW0gX21pcExldmVsIC0gTWlwIGxldmVsIHRvIHJlbmRlciB0b1xuICAgKiBAcmV0dXJucyAtMVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5QXNSZW5kZXJUYXJnZXQoXG4gICAgX3RleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgX2FycmF5SWR4OiBJbmRleCxcbiAgICBfbWlwTGV2ZWw6IEluZGV4XG4gICk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5QXNSZW5kZXJUYXJnZXQoX3RleHR1cmVIYW5kbGUsIF9hcnJheUlkeCwgX21pcExldmVsKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS4gRmFjZXMgYXJlIGF0dGFjaGVkIHdpdGhcbiAgICogYXR0YWNoQ29sb3JCdWZmZXJDdWJlVG9GcmFtZUJ1ZmZlck9iamVjdCBpbnN0ZWFkLlxuICAgKlxuICAgKiBAcGFyYW0gX3RleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGN1YmUgdGV4dHVyZVxuICAgKiBAcGFyYW0gX2ZhY2VJZHggLSBGYWNlIHRvIHJlbmRlciB0b1xuICAgKiBAcGFyYW0gX21pcExldmVsIC0gTWlwIGxldmVsIHRvIHJlbmRlciB0b1xuICAgKiBAcmV0dXJucyAtMVxuICAgKi9cbiAgY3JlYXRlQ3ViZVRleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXQoXG4gICAgX3RleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgX2ZhY2VJZHg6IEluZGV4LFxuICAgIF9taXBMZXZlbDogSW5kZXhcbiAgKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX190ZXh0dXJlcy5jcmVhdGVDdWJlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldChfdGV4dHVyZUhhbmRsZSwgX2ZhY2VJZHgsIF9taXBMZXZlbCk7XG4gIH1cblxuICBkZWxldGVUZXh0dXJlKHRleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpIHtcbiAgICB0aGlzLl9fdGV4dHVyZXMuZGVsZXRlVGV4dHVyZSh0ZXh0dXJlSGFuZGxlKTtcbiAgfVxuXG4gIGdlbmVyYXRlTWlwbWFwczJkKHRleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsIHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5fX3RleHR1cmVzLmdlbmVyYXRlTWlwbWFwczJkKHRleHR1cmVIYW5kbGUsIHdpZHRoLCBoZWlnaHQpO1xuICB9XG5cbiAgZ2VuZXJhdGVNaXBtYXBzQ3ViZSh0ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLCBfd2lkdGg6IG51bWJlciwgX2hlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5fX3RleHR1cmVzLmdlbmVyYXRlTWlwbWFwc0N1YmUodGV4dHVyZUhhbmRsZSwgX3dpZHRoLCBfaGVpZ2h0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyB0aGUgcGl4ZWxzIG9mIGEgcmVuZGVyIHRhcmdldCB0ZXh0dXJlIGFzIFJHQkE4LCBmcm9tIHRoZSBmcmFtZSBidWZmZXIgb2JqZWN0IGl0IGlzIGF0dGFjaGVkIHRvLlxuICAgKiBOb3JtYWxpemVkIGZpeGVkLXBvaW50IGJ1ZmZlcnMgYXJlIHJlYWQgYXMgc3RvcmVkOyBmbG9hdGluZy1wb2ludCBidWZmZXJzIGFyZSBjbGFtcGVkIHRvIFswLCAxXSBhbmQgY29udmVydGVkXG4gICAqIHRvIDggYml0cywgYXMgdGhlIFdlYkdQVSBiYWNrZW5kIGRvZXMuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIE5vdCB1c2VkOiB0aGUgdGV4dHVyZSBpcyByZWFkIHRocm91Z2ggaXRzIGZyYW1lIGJ1ZmZlciBvYmplY3RcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEBwYXJhbSBmcmFtZUJ1ZmZlclVpZCAtIEhhbmRsZSB0byB0aGUgZnJhbWUgYnVmZmVyIG9iamVjdCB0aGUgdGV4dHVyZSBpcyBhdHRhY2hlZCB0b1xuICAgKiBAcGFyYW0gY29sb3JBdHRhY2htZW50SW5kZXggLSBJbmRleCBvZiB0aGUgY29sb3IgYXR0YWNobWVudCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIHBpeGVsIGRhdGEsIGB3aWR0aCAqIDRgIGJ5dGVzIHBlciByb3csIHN0YXJ0aW5nIGZyb20gdGhlIGJvdHRvbSByb3dcbiAgICovXG4gIGFzeW5jIGdldFRleHR1cmVQaXhlbERhdGEoXG4gICAgX3RleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgd2lkdGg6IG51bWJlcixcbiAgICBoZWlnaHQ6IG51bWJlcixcbiAgICBmcmFtZUJ1ZmZlclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBjb2xvckF0dGFjaG1lbnRJbmRleDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuZ2V0VGV4dHVyZVBpeGVsRGF0YShfdGV4dHVyZUhhbmRsZSwgd2lkdGgsIGhlaWdodCwgZnJhbWVCdWZmZXJVaWQsIGNvbG9yQXR0YWNobWVudEluZGV4KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBwaXhlbCBkYXRhIGZyb20gYSBzcGVjaWZpYyBmYWNlIG9mIGEgY3ViZSB0ZXh0dXJlLlxuICAgKiBUaGlzIGNyZWF0ZXMgYSB0ZW1wb3JhcnkgZnJhbWVidWZmZXIsIGF0dGFjaGVzIHRoZSBjdWJlIGZhY2UsIGFuZCByZWFkcyB0aGUgcGl4ZWxzLlxuICAgKiBGb3IgZmxvYXRpbmctcG9pbnQgdGV4dHVyZXMgKEhEUiksIGl0IHVzZXMgYSBzaGFkZXItYmFzZWQgYXBwcm9hY2ggdG8gc2FtcGxlIGFuZCBjb252ZXJ0LlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgY3ViZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSBmYWNlIHRleHR1cmVcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgZmFjZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBmYWNlSW5kZXggLSBJbmRleCBvZiB0aGUgY3ViZSBmYWNlICgwPStYLCAxPS1YLCAyPStZLCAzPS1ZLCA0PStaLCA1PS1aKVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHJlc29sdmluZyB0byB0aGUgcGl4ZWwgZGF0YSBhcyBhIFVpbnQ4QXJyYXkgKFJHQkEgZm9ybWF0KVxuICAgKi9cbiAgZ2V0Q3ViZVRleHR1cmVQaXhlbERhdGEoXG4gICAgdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGZhY2VJbmRleDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIHJldHVybiB0aGlzLl9fY3ViZVRleHR1cmVzLmdldEN1YmVUZXh0dXJlUGl4ZWxEYXRhKHRleHR1cmVIYW5kbGUsIHdpZHRoLCBoZWlnaHQsIGZhY2VJbmRleCk7XG4gIH1cblxuICBjcmVhdGVVbmlmb3JtQnVmZmVyV2l0aEJ1ZmZlclZpZXcoYnVmZmVyVmlldzogVHlwZWRBcnJheSB8IERhdGFWaWV3KSB7XG4gICAgcmV0dXJuIHRoaXMuX191bmlmb3JtQnVmZmVycy5jcmVhdGVVbmlmb3JtQnVmZmVyV2l0aEJ1ZmZlclZpZXcoYnVmZmVyVmlldyk7XG4gIH1cblxuICB1cGRhdGVVbmlmb3JtQnVmZmVyKHVib1VpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSwgdHlwZWRBcnJheTogVHlwZWRBcnJheSwgb2Zmc2V0Qnl0ZTogQnl0ZSwgYXJyYXlMZW5ndGg6IEJ5dGUpIHtcbiAgICB0aGlzLl9fdW5pZm9ybUJ1ZmZlcnMudXBkYXRlVW5pZm9ybUJ1ZmZlcih1Ym9VaWQsIHR5cGVkQXJyYXksIG9mZnNldEJ5dGUsIGFycmF5TGVuZ3RoKTtcbiAgfVxuXG4gIGRlbGV0ZVVuaWZvcm1CdWZmZXIodWJvVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAgdGhpcy5fX3VuaWZvcm1CdWZmZXJzLmRlbGV0ZVVuaWZvcm1CdWZmZXIodWJvVWlkKTtcbiAgfVxuXG4gIHNldHVwVW5pZm9ybUJ1ZmZlckRhdGFBcmVhKHR5cGVkQXJyYXk/OiBUeXBlZEFycmF5KSB7XG4gICAgcmV0dXJuIHRoaXMuX191bmlmb3JtQnVmZmVycy5zZXR1cFVuaWZvcm1CdWZmZXJEYXRhQXJlYSh0eXBlZEFycmF5KTtcbiAgfVxuXG4gIHNldFVuaWZvcm1CbG9ja0JpbmRpbmdGb3JNb3JwaE9mZnNldHNBbmRXZWlnaHRzKFxuICAgIHNoYWRlclByb2dyYW1VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgbW9ycGhPZmZzZXRzVUJPVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIG1vcnBoV2VpZ2h0c1VCT1VpZDogV2ViR0xSZXNvdXJjZUhhbmRsZVxuICApIHtcbiAgICB0aGlzLl9fdW5pZm9ybUJ1ZmZlcnMuc2V0VW5pZm9ybUJsb2NrQmluZGluZ0Zvck1vcnBoT2Zmc2V0c0FuZFdlaWdodHMoXG4gICAgICBzaGFkZXJQcm9ncmFtVWlkLFxuICAgICAgbW9ycGhPZmZzZXRzVUJPVWlkLFxuICAgICAgbW9ycGhXZWlnaHRzVUJPVWlkXG4gICAgKTtcbiAgfVxuXG4gIHNldFVuaWZvcm1CbG9ja0JpbmRpbmdGb3JNb3JwaE9mZnNldHNBbmRXZWlnaHRzV2l0aG91dFNoYWRlclByb2dyYW0oXG4gICAgbW9ycGhPZmZzZXRzVUJPVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIG1vcnBoV2VpZ2h0c1VCT1VpZDogV2ViR0xSZXNvdXJjZUhhbmRsZVxuICApIHtcbiAgICB0aGlzLl9fdW5pZm9ybUJ1ZmZlcnMuc2V0VW5pZm9ybUJsb2NrQmluZGluZ0Zvck1vcnBoT2Zmc2V0c0FuZFdlaWdodHNXaXRob3V0U2hhZGVyUHJvZ3JhbShcbiAgICAgIG1vcnBoT2Zmc2V0c1VCT1VpZCxcbiAgICAgIG1vcnBoV2VpZ2h0c1VCT1VpZFxuICAgICk7XG4gIH1cblxuICBnZXRHbHNsUmVuZGVyVGFyZ2V0QmVnaW5TdHJpbmcocmVuZGVyVGFyZ2V0TnVtYmVyOiBudW1iZXIpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlclByb2dyYW1zLmdldEdsc2xSZW5kZXJUYXJnZXRCZWdpblN0cmluZyhyZW5kZXJUYXJnZXROdW1iZXIpO1xuICB9XG5cbiAgZ2V0R2xzbERhdGFVQk9EZWZpbml0aW9uU3RyaW5nKCk6IHN0cmluZyB7XG4gICAgcmV0dXJuIHRoaXMuX19zaGFkZXJQcm9ncmFtcy5nZXRHbHNsRGF0YVVCT0RlZmluaXRpb25TdHJpbmcoKTtcbiAgfVxuXG4gIGdldEdsc2xEYXRhVUJPVmVjNFNpemVTdHJpbmcoKTogc3RyaW5nIHtcbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlclByb2dyYW1zLmdldEdsc2xEYXRhVUJPVmVjNFNpemVTdHJpbmcoKTtcbiAgfVxuXG4gIGNyZWF0ZVRyYW5zZm9ybUZlZWRiYWNrKCkge1xuICAgIHJldHVybiB0aGlzLl9fZHJhd1N0YXRlLmNyZWF0ZVRyYW5zZm9ybUZlZWRiYWNrKCk7XG4gIH1cblxuICBkZWxldGVUcmFuc2Zvcm1GZWVkYmFjayh0cmFuc2Zvcm1GZWVkYmFja1VpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuX19kcmF3U3RhdGUuZGVsZXRlVHJhbnNmb3JtRmVlZGJhY2sodHJhbnNmb3JtRmVlZGJhY2tVaWQpO1xuICB9XG5cbiAgc2V0Vmlld3BvcnQoZW5naW5lOiBFbmdpbmUsIHZpZXdwb3J0PzogVmVjdG9yNCkge1xuICAgIHRoaXMuX19kcmF3U3RhdGUuc2V0Vmlld3BvcnQoZW5naW5lLCB2aWV3cG9ydCk7XG4gIH1cblxuICAvKipcbiAgICogQXBwbGllcyB0aGUgc2Npc3NvciByZWN0YW5nbGUgb2YgYSByZW5kZXIgcGFzcyAoYSBjdWxsaW5nIGhpbnQgZm9yIHRoZSBkcmF3KS5cbiAgICpcbiAgICogVGhlIHJlY3RhbmdsZSB1c2VzIGEgdG9wLWxlZnQgb3JpZ2luOyBXZWJHTCdzIHNjaXNzb3Igb3JpZ2luIGlzIHRoZSBib3R0b20tbGVmdCxcbiAgICogc28gdGhlIHkgY29vcmRpbmF0ZSBpcyBmbGlwcGVkIGFnYWluc3QgdGhlIHJlbmRlciB0YXJnZXQgaGVpZ2h0LlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSBwYXNzIHdob3NlIHNjaXNzb3IgcmVjdGFuZ2xlIGlzIGFwcGxpZWQsIG9yIHVuZGVmaW5lZFxuICAgKiB0byByZW5kZXIgdGhlIHdob2xlIHRhcmdldFxuICAgKi9cbiAgc2V0U2Npc3NvclJlY3QocmVuZGVyUGFzcz86IFJlbmRlclBhc3MpIHtcbiAgICB0aGlzLl9fZHJhd1N0YXRlLnNldFNjaXNzb3JSZWN0KHJlbmRlclBhc3MpO1xuICB9XG5cbiAgY2xlYXJGcmFtZUJ1ZmZlcihlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgXyA9IDApIHtcbiAgICB0aGlzLl9fZHJhd1N0YXRlLmNsZWFyRnJhbWVCdWZmZXIoZW5naW5lLCByZW5kZXJQYXNzLCBfKTtcbiAgfVxuXG4gIGRlbGV0ZVZlcnRleERhdGFSZXNvdXJjZXModmVydGV4SGFuZGxlczogVmVydGV4SGFuZGxlcykge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4QnVmZmVycy5kZWxldGVWZXJ0ZXhEYXRhUmVzb3VyY2VzKHZlcnRleEhhbmRsZXMpO1xuICB9XG5cbiAgZGVsZXRlVmVydGV4QXJyYXkodmFvSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLmRlbGV0ZVZlcnRleEFycmF5KHZhb0hhbmRsZSk7XG4gIH1cblxuICBkZWxldGVWZXJ0ZXhCdWZmZXIodmJvVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhCdWZmZXJzLmRlbGV0ZVZlcnRleEJ1ZmZlcih2Ym9VaWQpO1xuICB9XG5cbiAgcmVzaXplQ2FudmFzKHdpZHRoOiBTaXplLCBoZWlnaHQ6IFNpemUpIHtcbiAgICB0aGlzLl9fZHJhd1N0YXRlLnJlc2l6ZUNhbnZhcyh3aWR0aCwgaGVpZ2h0KTtcbiAgfVxuXG4gIGdldENhbnZhc1NpemUoKTogW1NpemUsIFNpemVdIHtcbiAgICByZXR1cm4gW3RoaXMuX19nbHchLmNhbnZhcy53aWR0aCwgdGhpcy5fX2dsdyEuY2FudmFzLmhlaWdodF07XG4gIH1cblxuICBzd2l0Y2hEZXB0aFRlc3QoZmxhZzogYm9vbGVhbikge1xuICAgIHRoaXMuX19kcmF3U3RhdGUuc3dpdGNoRGVwdGhUZXN0KGZsYWcpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIGEgcmVnaW9uIG9mIG1pcCBsZXZlbCAwIG9mIGEgMkQgdGV4dHVyZSBhcyBSR0JBOCwgdGhyb3VnaCBhIHRlbXBvcmFyeSBmcmFtZSBidWZmZXIgb2JqZWN0LlxuICAgKiBOb3JtYWxpemVkIGZpeGVkLXBvaW50IHRleHR1cmVzIGFyZSByZWFkIGFzIHN0b3JlZDsgZmxvYXRpbmctcG9pbnQgdGV4dHVyZXMgYXJlIGNsYW1wZWQgdG8gWzAsIDFdIGFuZCBjb252ZXJ0ZWRcbiAgICogdG8gOCBiaXRzLCBhcyB0aGUgV2ViR1BVIGJhY2tlbmQgZG9lcy4gVGV4ZWxzIG91dHNpZGUgdGhlIHRleHR1cmUgYXJlIHJldHVybmVkIGFzIHplcm8uXG4gICAqXG4gICAqIEBwYXJhbSB0ZXhVaWQgLSBIYW5kbGUgdG8gdGhlIHRleHR1cmUgdG8gcmVhZCBmcm9tXG4gICAqIEBwYXJhbSB4IC0gWCBvZmZzZXQgb2YgdGhlIHJlZ2lvbiwgaW4gdGV4ZWxzIGZyb20gdGhlIGxlZnRcbiAgICogQHBhcmFtIHkgLSBZIG9mZnNldCBvZiB0aGUgcmVnaW9uLCBpbiB0ZXhlbHMgZnJvbSB0ZXhlbCByb3cgMCAodGhlIGJvdHRvbSByb3cgb2YgYSByZW5kZXIgdGFyZ2V0LCB0aGUgZmlyc3Qgcm93IG9mXG4gICAqIHRoZSB1cGxvYWRlZCBpbWFnZSBvciBkYXRhIG9mIGFub3RoZXIgdGV4dHVyZSlcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEByZXR1cm5zIFRoZSBwaXhlbCBkYXRhLCBgd2lkdGggKiA0YCBieXRlcyBwZXIgcm93IGZyb20gdGV4ZWwgcm93IGB5YCwgb3IgYW4gZW1wdHkgYXJyYXkgZm9yIGEgbWlzc2luZyB0ZXh0dXJlIG9yXG4gICAqIGFuIGVtcHR5IHJlZ2lvblxuICAgKiBAdGhyb3dzIFdoZW4gdGhlIHRleHR1cmUgY2Fubm90IGJlIGF0dGFjaGVkIGFzIGEgY29sb3IgYnVmZmVyIChlLmcuIGEgZGVwdGgsIGNvbXByZXNzZWQgb3IgUkdCIGZsb2F0IHRleHR1cmUpXG4gICAqL1xuICBnZXRQaXhlbERhdGFGcm9tVGV4dHVyZSh0ZXhVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsIHg6IG51bWJlciwgeTogbnVtYmVyLCB3aWR0aDogbnVtYmVyLCBoZWlnaHQ6IG51bWJlcikge1xuICAgIHJldHVybiB0aGlzLl9fdGV4dHVyZXMuZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmUodGV4VWlkLCB4LCB5LCB3aWR0aCwgaGVpZ2h0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBwaXhlbCBkYXRhIGRpcmVjdGx5IGZyb20gYSAyRCB0ZXh0dXJlIGFzeW5jaHJvbm91c2x5LlxuICAgKiBUaGlzIGlzIHRoZSBhc3luYyB2ZXJzaW9uIG9mIGdldFBpeGVsRGF0YUZyb21UZXh0dXJlIGZvciBBUEkgY29uc2lzdGVuY3kgd2l0aCBXZWJHUFUuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXhVaWQgLSBIYW5kbGUgdG8gdGhlIHRleHR1cmUgdG8gcmVhZCBmcm9tXG4gICAqIEBwYXJhbSB4IC0gWCBvZmZzZXQgdG8gc3RhcnQgcmVhZGluZyBmcm9tXG4gICAqIEBwYXJhbSB5IC0gWSBvZmZzZXQgdG8gc3RhcnQgcmVhZGluZyBmcm9tXG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcmV0dXJucyBQcm9taXNlIHJlc29sdmluZyB0byB0aGUgcGl4ZWwgZGF0YSBhcyBhIFVpbnQ4QXJyYXkgaW4gUkdCQSBmb3JtYXRcbiAgICovXG4gIGFzeW5jIGdldFBpeGVsRGF0YUZyb21UZXh0dXJlQXN5bmMoXG4gICAgdGV4VWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIHg6IG51bWJlcixcbiAgICB5OiBudW1iZXIsXG4gICAgd2lkdGg6IG51bWJlcixcbiAgICBoZWlnaHQ6IG51bWJlclxuICApOiBQcm9taXNlPFVpbnQ4QXJyYXk+IHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVzLmdldFBpeGVsRGF0YUZyb21UZXh0dXJlQXN5bmModGV4VWlkLCB4LCB5LCB3aWR0aCwgaGVpZ2h0KTtcbiAgfVxuXG4gIGdldEN1cnJlbnRUZXh0dXJlMkRCaW5kaW5nc0ZvckVmZmVrc2VlcigpOiB7XG4gICAgdGV4dHVyZUJpbmRpbmdzOiBBcnJheTx7XG4gICAgICB0ZXh0dXJlMkQ6IFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgICBzYW1wbGVyOiBXZWJHTFNhbXBsZXIgfCBudWxsO1xuICAgIH0+O1xuICAgIGFjdGl2ZVRleHR1cmU6IG51bWJlcjtcbiAgICB2ZXJ0ZXhBcnJheTogV2ViR0xWZXJ0ZXhBcnJheU9iamVjdCB8IG51bGw7XG4gICAgYXJyYXlCdWZmZXI6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBlbGVtZW50QXJyYXlCdWZmZXI6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBjdXJyZW50UHJvZ3JhbTogV2ViR0xQcm9ncmFtIHwgbnVsbDtcbiAgfSB7XG4gICAgcmV0dXJuIHRoaXMuX19leHRlcm5hbFN0YXRlLmdldEN1cnJlbnRUZXh0dXJlMkRCaW5kaW5nc0ZvckVmZmVrc2VlcigpO1xuICB9XG5cbiAgcmVzdG9yZVRleHR1cmUyREJpbmRpbmdzRm9yRWZmZWtzZWVyKHtcbiAgICB0ZXh0dXJlQmluZGluZ3MsXG4gICAgYWN0aXZlVGV4dHVyZSxcbiAgICB2ZXJ0ZXhBcnJheSxcbiAgICBhcnJheUJ1ZmZlcixcbiAgICBlbGVtZW50QXJyYXlCdWZmZXIsXG4gICAgY3VycmVudFByb2dyYW0sXG4gIH06IHtcbiAgICB0ZXh0dXJlQmluZGluZ3M6IEFycmF5PHtcbiAgICAgIHRleHR1cmUyRDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICAgIHNhbXBsZXI6IFdlYkdMU2FtcGxlciB8IG51bGw7XG4gICAgfT47XG4gICAgYWN0aXZlVGV4dHVyZTogbnVtYmVyO1xuICAgIHZlcnRleEFycmF5OiBXZWJHTFZlcnRleEFycmF5T2JqZWN0IHwgbnVsbDtcbiAgICBhcnJheUJ1ZmZlcjogV2ViR0xCdWZmZXIgfCBudWxsO1xuICAgIGVsZW1lbnRBcnJheUJ1ZmZlcjogV2ViR0xCdWZmZXIgfCBudWxsO1xuICAgIGN1cnJlbnRQcm9ncmFtOiBXZWJHTFByb2dyYW0gfCBudWxsO1xuICB9KSB7XG4gICAgdGhpcy5fX2V4dGVybmFsU3RhdGUucmVzdG9yZVRleHR1cmUyREJpbmRpbmdzRm9yRWZmZWtzZWVyKHtcbiAgICAgIHRleHR1cmVCaW5kaW5ncyxcbiAgICAgIGFjdGl2ZVRleHR1cmUsXG4gICAgICB2ZXJ0ZXhBcnJheSxcbiAgICAgIGFycmF5QnVmZmVyLFxuICAgICAgZWxlbWVudEFycmF5QnVmZmVyLFxuICAgICAgY3VycmVudFByb2dyYW0sXG4gICAgfSk7XG4gIH1cblxuICBzZXRXZWJHTFN0YXRlVG9EZWZhdWx0Rm9yRWZmZWtzZWVyKCkge1xuICAgIHRoaXMuX19leHRlcm5hbFN0YXRlLnNldFdlYkdMU3RhdGVUb0RlZmF1bHRGb3JFZmZla3NlZXIoKTtcbiAgfVxuXG4gIHVuYmluZFRleHR1cmVTYW1wbGVycygpIHtcbiAgICB0aGlzLl9fZXh0ZXJuYWxTdGF0ZS51bmJpbmRUZXh0dXJlU2FtcGxlcnMoKTtcbiAgfVxuXG4gIGlzU3VwcG9ydE11bHRpVmlld1ZSUmVuZGVyaW5nKGVuZ2luZTogRW5naW5lKTogYm9vbGVhbiB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHTDIpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fZ2x3IS5pc011bHRpdmlldyhlbmdpbmUuY29uZmlnKTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgYmxpdFRvVGV4dHVyZTJkRnJvbVRleHR1cmUyZEFycmF5RmFrZShcbiAgICBzcmNUZXh0dXJlVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIGRzdEZib1VpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBkc3RXaWR0aDogbnVtYmVyLFxuICAgIGRzdEhlaWdodDogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgY29uc3Qgc3JjVGV4dHVyZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShzcmNUZXh0dXJlVWlkKSBhcyBXZWJHTFRleHR1cmU7XG4gICAgY29uc3QgZHN0RmJvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKGRzdEZib1VpZCkgYXMgV2ViR0xGcmFtZWJ1ZmZlcjtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRFJBV19GUkFNRUJVRkZFUiwgZHN0RmJvKTtcblxuICAgIGNvbnN0IHdlYlN0ZXJlb1V0aWwgPSBXZWJHTFN0ZXJlb1V0aWwuZ2V0SW5zdGFuY2UoZ2wpO1xuICAgIHdlYlN0ZXJlb1V0aWwuYmxpdEZha2Uoc3JjVGV4dHVyZSwgMCwgMCwgMSwgMSwgZHN0V2lkdGgsIGRzdEhlaWdodCk7XG5cbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRFJBV19GUkFNRUJVRkZFUiwgbnVsbCk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFLQSxTQUFTLHFCQUFxQjtBQVM5QjtBQUFBLEVBQ0U7QUFBQSxPQU1LO0FBb0JQLFNBQVMsd0JBQXdCO0FBRWpDLFNBQVMsMkJBQTJCO0FBRXBDLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMseUJBQXlCO0FBQ2xDLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMseUJBQXlCO0FBQ2xDLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsMEJBQTBCO0FBd0g1QixJQUFNLDBCQUFOLE1BQU0saUNBQWdDLHdCQUE0RDtBQUFBLEVBb0QvRixjQUFjO0FBQ3BCLFVBQU07QUFwRFIsU0FBUUEsS0FBb0Qsb0JBQUksSUFBSTtBQUtwRTtBQUFBLFNBQVFDLEtBQTRCLHdCQUF3QjtBQUM1RCxTQUFRQyxLQUE0RCxvQkFBSSxJQUFJO0FBQzVFLFNBQVFDLEtBQWEsSUFBSSxjQUFjLElBQUk7QUFDM0MsU0FBUUMsS0FBaUIsSUFBSSxrQkFBa0I7QUFBQSxNQUM3QyxtQkFBbUIsTUFBTSxLQUFLQztBQUFBLE1BQzlCLGtCQUFrQixTQUFPLEtBQUtDLEdBQW1CLEdBQUc7QUFBQSxNQUNwRCxrQkFBa0IsWUFBVSxLQUFLLGlCQUFpQixNQUFNO0FBQUEsTUFDeEQscUJBQXFCLFlBQVUsS0FBS0osR0FBaUIsT0FBTyxNQUFNO0FBQUEsSUFDcEUsQ0FBQztBQUNELFNBQVFLLEtBQWtCLElBQUksbUJBQW1CO0FBQUEsTUFDL0MsbUJBQW1CLE1BQU0sS0FBS0Y7QUFBQSxNQUM5QixrQkFBa0IsU0FBTyxLQUFLQyxHQUFtQixHQUFHO0FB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S0FBS0gsR0FBTyxZQUFZLE9BQU8sTUFBTTtBQUFBLElBQzlDO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQSxFQUVBLHNDQUNFLGVBQ0EsV0FDQSxVQUNBLFdBQ0E7QUFDQSxVQUFNLEtBQUssS0FBS0EsR0FBTyxzQkFBc0I7QUFDN0MsVUFBTSxhQUFhLEtBQUssaUJBQWlCLGFBQWE7QUFDdEQsVUFBTSxTQUFTLEtBQUssaUJBQWlCLFNBQVM7QUFDOUMsT0FBRyxnQkFBZ0IsR0FBRyxrQkFBa0IsTUFBTTtBQUU5QyxVQUFNLGdCQUFnQixnQkFBZ0IsWUFBWSxFQUFFO0FBQ3BELGtCQUFjLFNBQVMsWUFBWSxHQUFHLEdBQUcsR0FBRyxHQUFHLFVBQVUsU0FBUztBQUVsRSxPQUFHLGdCQUFnQixHQUFHLGtCQUFrQixJQUFJO0FBQUEsRUFDOUM7QUFDRjsiLAogICJuYW1lcyI6IFsiX193ZWJnbENvbnRleHRzIiwgIl9fcmVzb3VyY2VDb3VudGVyIiwgIl9fd2ViZ2xSZXNvdXJjZXMiLCAiX191bmlmb3JtcyIsICJfX2ZyYW1lYnVmZmVycyIsICJfX2dsdyIsICJfX3JlZ2lzdGVyUmVzb3VyY2UiLCAiX192ZXJ0ZXhCdWZmZXJzIiwgIl9fZXh0ZXJuYWxTdGF0ZSIsICJfX3VuaWZvcm1CdWZmZXJzIiwgIl9fZHJhd1N0YXRlIiwgIl9fc2hhZGVyUHJvZ3JhbXMiLCAiX190ZXh0dXJlcyIsICJfX2N1YmVUZXh0dXJlcyIsICJfX211bHRpRHJhd1JlcG9zaXRvcnkiLCAiX19pbnN0YW5jZVNpZFRhYmxlIl0KfQo=
