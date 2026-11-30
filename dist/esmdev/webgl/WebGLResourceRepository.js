// src/webgl/WebGLResourceRepository.ts
import HDRImage from "../_deps/vendor__hdrpng.js";
import { BasisCompressionType } from "../foundation/definitions/BasisCompressionType.js";
import { ComponentType } from "../foundation/definitions/ComponentType.js";
import { CompositionType } from "../foundation/definitions/CompositionType.js";
import { HdriFormat } from "../foundation/definitions/HdriFormat.js";
import { PixelFormat } from "../foundation/definitions/PixelFormat.js";
import { ProcessApproach } from "../foundation/definitions/ProcessApproach.js";
import { RenderBufferTarget } from "../foundation/definitions/RenderBufferTarget.js";
import { TextureFormat } from "../foundation/definitions/TextureFormat.js";
import { TextureParameter } from "../foundation/definitions/TextureParameter.js";
import { VertexAttribute } from "../foundation/definitions/VertexAttribute.js";
import { MathUtil } from "../foundation/math/MathUtil.js";
import { Vector4 } from "../foundation/math/Vector4.js";
import { DataUtil } from "../foundation/misc/DataUtil.js";
import { Is } from "../foundation/misc/Is.js";
import { Logger } from "../foundation/misc/Logger.js";
import { MiscUtil } from "../foundation/misc/MiscUtil.js";
import {
  CGAPIResourceRepository
} from "../foundation/renderer/CGAPIResourceRepository.js";
import { RenderTargetTexture } from "../foundation/textures/RenderTargetTexture.js";
import { RenderTargetTexture2DArray } from "../foundation/textures/RenderTargetTexture2DArray.js";
import { Sampler } from "../foundation/textures/Sampler.js";
import { GL_TEXTURE_2D } from "../types/WebGLConstants.js";
import getRenderingStrategy from "./getRenderingStrategy.js";
import { InstanceSidTable } from "./InstanceSidTable.js";
import { MultiDrawRepository } from "./MultiDrawRepository.js";
import { WebGLContextWrapper } from "./WebGLContextWrapper.js";
import { WebGLExtension } from "./WebGLExtension.js";
import { WebGLStereoUtil } from "./WebGLStereoUtil.js";
var WebGLResourceRepository = class _WebGLResourceRepository extends CGAPIResourceRepository {
  constructor() {
    super();
    this.oE = /* @__PURE__ */ new Map();
    this.pE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.ZD = /* @__PURE__ */ new Map();
    this.bE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.cE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.dE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.eE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.fE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.gE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.hE = CGAPIResourceRepository.InvalidCGAPIResourceUid;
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
    this.oE.set("default", glw);
    if (asCurrent) {
      (_a = this._D) == null ? void 0 : _a.invalidateAll();
      this._D = void 0;
      this.$D = void 0;
      this.XD = glw;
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
    return this.XD;
  }
  /**
   * Gets the engine-wide instance SID table used by multi-draw rendering.
   * The table is created lazily for the current WebGL context.
   */
  get instanceSidTable() {
    if (this.$D == null) {
      if (this.XD == null) {
        throw new Error("No WebGL context is available for the instance SID table.");
      }
      this.$D = new InstanceSidTable(this.XD);
    }
    return this.$D;
  }
  /**
   * Whether this context can use the instance SID path used by multi-draw rendering.
   * The instance tables live in the data texture (unit 0), so WebGL2 plus the
   * WEBGL_multi_draw extension are the only requirements.
   */
  get isInstanceSidTextureCapable() {
    var _a;
    return ((_a = this.XD) == null ? void 0 : _a.isWebGL2) === true && this.XD.webgl2ExtMD != null;
  }
  /**
   * Gets the engine-wide multi-draw group repository, creating it lazily.
   * @param engine - The engine that owns the WebGL context
   */
  getMultiDrawRepository(engine) {
    if (this._D == null) {
      this._D = new MultiDrawRepository(engine);
    }
    return this._D;
  }
  /**
   * Generates a unique resource handle for WebGL objects.
   *
   * @returns A unique WebGL resource handle
   */
  getResourceNumber() {
    return ++this.pE;
  }
  /**
   * Registers a WebGL object and assigns it a unique handle.
   *
   * @param obj - The WebGL object to register
   * @returns The assigned resource handle
   */
  YD(obj) {
    const handle = this.getResourceNumber();
    obj._resourceUid = handle;
    this.ZD.set(handle, obj);
    return handle;
  }
  /**
   * Retrieves a WebGL resource by its handle.
   *
   * @param WebGLResourceHandle - The handle of the resource to retrieve
   * @returns The WebGL resource or null if not found
   */
  getWebGLResource(WebGLResourceHandle) {
    const result = this.ZD.get(WebGLResourceHandle);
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
    const gl = this.XD.getRawContext();
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    this.XD.bindVertexArray(null);
    const ibo = gl.createBuffer();
    const resourceHandle = this.YD(ibo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, accessor.getTypedArray(), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    return resourceHandle;
  }
  /**
   * Updates an existing index buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new index data
   * @param resourceHandle - The handle of the index buffer to update
   * @throws Error if no WebGL context is available or IBO not found
   */
  updateIndexBuffer(accessor, resourceHandle) {
    const glw = this.XD;
    const gl = glw == null ? void 0 : glw.getRawContext();
    if (Is.not.exist(gl)) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    const ibo = this.ZD.get(resourceHandle);
    if (Is.not.exist(ibo)) {
      throw new Error("Not found IBO.");
    }
    glw.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, accessor.getTypedArray());
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  }
  /**
   * Creates a vertex buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBuffer(accessor) {
    const gl = this.XD.getRawContext();
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    this.XD.bindVertexArray(null);
    const vbo = gl.createBuffer();
    const resourceHandle = this.YD(vbo);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, accessor.getUint8Array(), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return resourceHandle;
  }
  /**
   * Creates a vertex buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBufferFromTypedArray(typedArray) {
    const gl = this.XD.getRawContext();
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    this.XD.bindVertexArray(null);
    const vbo = gl.createBuffer();
    const resourceHandle = this.YD(vbo);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, typedArray, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return resourceHandle;
  }
  /**
   * Creates an index buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing index data
   * @returns The handle of the created index buffer
   */
  createIndexBufferFromTypedArray(typedArray) {
    const gl = this.XD.getRawContext();
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    this.XD.bindVertexArray(null);
    const ibo = gl.createBuffer();
    const resourceHandle = this.YD(ibo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, typedArray, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    return resourceHandle;
  }
  /**
   * Updates an existing vertex buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new vertex data
   * @param resourceHandle - The handle of the vertex buffer to update
   * @throws Error if no WebGL context is available or VBO not found
   */
  updateVertexBuffer(accessor, resourceHandle) {
    const glw = this.XD;
    const gl = glw == null ? void 0 : glw.getRawContext();
    if (!Is.exist(gl)) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    const vbo = this.ZD.get(resourceHandle);
    if (!Is.exist(vbo)) {
      throw new Error("Not found VBO.");
    }
    glw.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, accessor.getUint8Array());
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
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
    var _a;
    const gl = (_a = this.XD) == null ? void 0 : _a.getRawContext();
    if (!Is.exist(gl)) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    const vbo = this.ZD.get(resourceHandle);
    if (!Is.exist(vbo)) {
      throw new Error("Not found VBO.");
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, typedArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  /**
   * Creates a new vertex array object (VAO).
   *
   * @returns The handle of the created VAO or undefined if creation failed
   * @throws Error if no WebGL context is available
   */
  createVertexArray() {
    const gl = this.XD;
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    const vao = this.XD.createVertexArray();
    if (Is.not.exist(vao)) {
      return void 0;
    }
    const resourceHandle = this.YD(vao);
    return resourceHandle;
  }
  /**
   * Binds a 2D texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the texture to bind
   */
  bindTexture2D(textureSlotIndex, textureUid) {
    const texture = this.ZD.get(textureUid);
    this.XD.bindTexture2D(textureSlotIndex, texture);
  }
  /**
   * Binds a texture sampler to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param samplerUid - The handle of the sampler to bind, or -1 to unbind
   */
  bindTextureSampler(textureSlotIndex, samplerUid) {
    if (samplerUid === -1) {
      this.XD.bindTextureSampler(textureSlotIndex, null);
    } else {
      const sampler = this.getWebGLResource(samplerUid);
      this.XD.bindTextureSampler(textureSlotIndex, sampler);
    }
  }
  /**
   * Binds a cube texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the cube texture to bind
   */
  bindTextureCube(textureSlotIndex, textureUid) {
    const texture = this.getWebGLResource(textureUid);
    this.XD.bindTextureCube(textureSlotIndex, texture);
  }
  /**
   * Binds a 2D texture array to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the 2D texture array to bind
   */
  bindTexture2DArray(textureSlotIndex, textureUid) {
    const texture = this.getWebGLResource(textureUid);
    this.XD.bindTexture2DArray(textureSlotIndex, texture);
  }
  /**
   * Creates vertex buffers and index buffers for a primitive and returns handles for them.
   * This method processes all vertex attributes of the primitive and creates corresponding VBOs.
   *
   * @param primitive - The primitive object containing vertex and index data
   * @returns VertexHandles object containing all created buffer handles and metadata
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
   * Updates existing vertex buffers and index buffers with new data from a primitive.
   *
   * @param primitive - The primitive object containing updated vertex and index data
   * @param vertexHandles - The handles of the buffers to update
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
    const gl = this.XD.getRawContext();
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    const isDebugMode = config.cgApiDebugConsoleOutput;
    const vertexShader = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vertexShader, vertexShaderStr);
    gl.compileShader(vertexShader);
    if (isDebugMode) {
      const result = this.mE(
        engine,
        material.materialTypeName,
        vertexShader,
        vertexShaderStr,
        onError
      );
      if (!result) {
        return CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
    }
    const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragmentShader, fragmentShaderStr);
    gl.compileShader(fragmentShader);
    if (isDebugMode) {
      this.mE(engine, material.materialTypeName, fragmentShader, fragmentShaderStr, onError);
    }
    const shaderProgram = gl.createProgram();
    shaderProgram._engine = engine;
    shaderProgram._gl = gl;
    shaderProgram._materialTypeName = material.materialTypeName;
    if (isDebugMode) {
      shaderProgram._vertexShaderStr = vertexShaderStr;
      shaderProgram._fragmentShaderStr = fragmentShaderStr;
    }
    shaderProgram._shaderSemanticsInfoMap = /* @__PURE__ */ new Map();
    shaderProgram._material = new WeakRef(material);
    shaderProgram._primitive = new WeakRef(primitive);
    gl.attachShader(shaderProgram, vertexShader);
    gl.attachShader(shaderProgram, fragmentShader);
    const maxVertexAttribs = gl.getParameter(gl.MAX_VERTEX_ATTRIBS);
    const bindAttribLocation = (index, name) => {
      if (index >= 0 && index < maxVertexAttribs) {
        gl.bindAttribLocation(shaderProgram, index, name);
      }
    };
    attributeNames.forEach((attributeName, i) => {
      bindAttribLocation(attributeSemantics[i].getAttributeSlot(), attributeName);
    });
    bindAttribLocation(VertexAttribute.Instance.getAttributeSlot(), "a_instanceBase");
    bindAttribLocation(VertexAttribute.Instance.getAttributeSlot(), "a_instanceIds");
    bindAttribLocation(VertexAttribute.MaterialSid.getAttributeSlot(), "a_materialSid");
    gl.linkProgram(shaderProgram);
    if (isDebugMode) {
      const result = this.qE(
        engine,
        material.materialTypeName,
        shaderProgram,
        vertexShaderStr,
        fragmentShaderStr
      );
      if (!result) {
        return CGAPIResourceRepository.InvalidCGAPIResourceUid;
      }
    }
    shaderProgram.tE = this.rebuildProgramBySpector.bind(shaderProgram);
    const resourceHandle = this.YD(shaderProgram);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    return resourceHandle;
  }
  /**
   * Validates shader compilation status and logs errors if compilation fails.
   *
   * @param engine - The engine instance for logging
   * @param materialTypeName - The name of the material type for error context
   * @param shader - The compiled shader object to check
   * @param shaderText - The shader source code for error reporting
   * @param onError - Optional error callback function
   * @returns True if compilation succeeded, false otherwise
   */
  mE(engine, materialTypeName, shader, shaderText, onError) {
    const glw = this.XD;
    const gl = glw.getRawContext();
    if (Is.false(gl.getShaderParameter(shader, gl.COMPILE_STATUS)) && Is.false(gl.isContextLost())) {
      engine.logger.info(`MaterialTypeName: ${materialTypeName}`);
      const lineNumberedShaderText = MiscUtil.addLineNumberToCode(shaderText);
      engine.logger.info(lineNumberedShaderText);
      const log = gl.getShaderInfoLog(shader);
      if (onError === void 0) {
        engine.logger.error(`An error occurred compiling the shaders:${log}`);
        return false;
      }
      onError(log);
      return false;
    }
    return true;
  }
  /**
   * Validates shader program linking status and logs errors if linking fails.
   *
   * @param engine - The engine instance for logging
   * @param materialTypeName - The name of the material type for error context
   * @param shaderProgram - The linked shader program to check
   * @param vertexShaderText - The vertex shader source code for error reporting
   * @param fragmentShaderText - The fragment shader source code for error reporting
   * @returns True if linking succeeded, false otherwise
   */
  qE(engine, materialTypeName, shaderProgram, vertexShaderText, fragmentShaderText) {
    const glw = this.XD;
    const gl = glw.getRawContext();
    if (Is.false(gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) && Is.false(gl.isContextLost())) {
      engine.logger.info(`MaterialTypeName: ${materialTypeName}`);
      engine.logger.info(MiscUtil.addLineNumberToCode("Vertex Shader:"));
      engine.logger.info(MiscUtil.addLineNumberToCode(vertexShaderText));
      engine.logger.info(MiscUtil.addLineNumberToCode("Fragment Shader:"));
      engine.logger.info(MiscUtil.addLineNumberToCode(fragmentShaderText));
      const log = gl.getProgramInfoLog(shaderProgram);
      engine.logger.error(`Unable to initialize the shader program: ${log}`);
      return false;
    }
    return true;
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
    const glw = this.XD;
    const gl = glw.getRawContext();
    const shaderProgram = this.getWebGLResource(shaderProgramUid);
    const infoArrayLen = infoArray.length;
    for (let i = 0; i < infoArrayLen; i++) {
      const info = infoArray[i];
      shaderProgram._shaderSemanticsInfoMap.set(info.semantic, info);
    }
    for (let i = 0; i < infoArrayLen; i++) {
      const info = infoArray[i];
      const isUniformExist = info.needUniformInDataTextureMode || CompositionType.isTexture(info.compositionType);
      if (isUniformExist) {
        const semanticSingular = info.semantic;
        const identifier = semanticSingular;
        const shaderVarName = `u_${info.semantic}`;
        const location = gl.getUniformLocation(shaderProgram, shaderVarName);
        const _shaderProgram = shaderProgram;
        _shaderProgram[identifier] = location;
        if (location == null && config.cgApiDebugConsoleOutput) {
          Logger.default.info(
            `Can not get the uniform location: ${shaderVarName}. The uniform may be unused by other code so implicitly removed.`
          );
        }
      }
    }
    return shaderProgram;
  }
  /**
   * Sets up basic uniform locations required for data texture operations.
   *
   * @param shaderProgramUid - The handle of the shader program to configure
   */
  setupBasicUniformLocations(shaderProgramUid) {
    const shaderProgram = this.getWebGLResource(shaderProgramUid);
    const gl = this.currentWebGLContextWrapper.getRawContext();
    shaderProgram.dataTexture = gl.getUniformLocation(shaderProgram, "u_dataTexture");
    shaderProgram.currentComponentSIDs = gl.getUniformLocation(shaderProgram, "u_currentComponentSIDs");
    shaderProgram.lightClusterView = gl.getUniformLocation(shaderProgram, "u_lightClusterView");
  }
  /**
   * Sets a uniform value for texture binding and binds the texture to the appropriate slot.
   *
   * @param shaderProgram_ - The shader program to set the uniform for
   * @param semanticStr - The semantic string identifying the uniform
   * @param value - The value array containing texture slot index and texture data
   */
  setUniform1iForTexture(shaderProgram_, semanticStr, value) {
    const shaderProgram = shaderProgram_;
    const info = shaderProgram._shaderSemanticsInfoMap.get(semanticStr);
    if (info == null) {
      return;
    }
    let textureUnits = shaderProgram._textureUnitsOfSamplers;
    if (textureUnits == null) {
      textureUnits = /* @__PURE__ */ new Map();
      shaderProgram._textureUnitsOfSamplers = textureUnits;
    }
    const textureUnit = value[0];
    if (textureUnits.get(semanticStr) !== textureUnit) {
      const gl = this.XD.getRawContext();
      const loc = shaderProgram[semanticStr];
      gl.uniform1i(loc, textureUnit);
      textureUnits.set(semanticStr, textureUnit);
    }
    this.bindTexture(info, value);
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
    const shaderProgram = shaderProgram_;
    const info = shaderProgram._shaderSemanticsInfoMap.get(semanticStr);
    if (info == null) {
      return false;
    }
    let setAsMatrix = false;
    let componentNumber = 0;
    if (info.compositionType === CompositionType.Mat3) {
      setAsMatrix = true;
      componentNumber = 3;
    } else if (info.compositionType === CompositionType.Mat4) {
      setAsMatrix = true;
      componentNumber = 4;
    } else if (info.compositionType === CompositionType.Mat3Array) {
      setAsMatrix = true;
      componentNumber = 3;
    } else if (info.compositionType === CompositionType.Mat4Array) {
      setAsMatrix = true;
      componentNumber = 4;
    } else {
      componentNumber = info.compositionType.getNumberOfComponents();
    }
    const isCompositionTypeArray = info.compositionType === CompositionType.ScalarArray || info.compositionType === CompositionType.Vec4Array || info.compositionType === CompositionType.Vec3Array || info.compositionType === CompositionType.Vec2Array;
    const isCompositionTypeTexture = CompositionType.isTexture(info.compositionType);
    const key = semanticStr;
    let updated = false;
    if (isCompositionTypeTexture) {
      updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, false, {
        x: value[0]
      });
      this.bindTexture(info, value);
    } else if (isCompositionTypeArray) {
      if (value._v == null) {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, true, {
          x: value
        });
      } else {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, true, {
          x: value._v
        });
      }
    } else if (info.compositionType === CompositionType.Scalar) {
      if (value._v == null) {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, false, {
          x: value
        });
      } else {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, true, {
          x: value._v
        });
      }
    } else {
      if (value._v == null) {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, false, value);
      } else {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, true, {
          x: value._v
        });
      }
    }
    return updated;
  }
  /**
   * Binds textures and samplers based on the composition type information.
   * This method handles different texture types including 2D, cube, and texture arrays.
   *
   * @param info - The shader semantics info containing composition type details
   * @param value - Array containing texture slot, texture object, and sampler
   */
  bindTexture(info, value) {
    var _a, _b;
    if (info.compositionType === CompositionType.Texture2D || info.compositionType === CompositionType.Texture2DShadow) {
      this.bindTexture2D(value[0], value[1]._textureResourceUid);
      if (value[2] != null) {
        this.bindTextureSampler(value[0], value[2]._samplerResourceUid);
      } else {
        if (info.compositionType === CompositionType.Texture2D) {
          const samplerUid = this.createOrGetTextureSamplerClampToEdgeLinear();
          this.bindTextureSampler(value[0], samplerUid);
        } else if (info.compositionType === CompositionType.Texture2DShadow) {
          const samplerUid = this.createOrGetTextureSamplerShadow();
          this.bindTextureSampler(value[0], samplerUid);
        }
      }
    } else if (info.compositionType === CompositionType.TextureCube) {
      this.bindTextureCube(value[0], value[1]._textureResourceUid);
      if (value[2] != null) {
        this.bindTextureSampler(value[0], value[2]._samplerResourceUid);
      } else {
        const textureCube = value[1];
        this.bindTextureSampler(value[0], (_b = (_a = textureCube._recommendedTextureSampler) == null ? void 0 : _a._samplerResourceUid) != null ? _b : -1);
      }
    } else if (info.compositionType === CompositionType.Texture2DArray) {
      this.bindTexture2DArray(value[0], value[1]._textureResourceUid);
      if (value[2] != null) {
        this.bindTextureSampler(value[0], value[2]._samplerResourceUid);
      } else {
        const samplerUid = this.createOrGetTextureSamplerClampToEdgeLinear();
        this.bindTextureSampler(value[0], samplerUid);
      }
    }
  }
  /**
   * Internal method for setting uniform values with proper WebGL calls based on data type.
   * This method handles the actual WebGL uniform* calls with appropriate type conversion.
   *
   * @param shaderProgram - The shader program to set the uniform for
   * @param semanticStr - The semantic string identifying the uniform
   * @param info - The shader semantics information
   * @param isMatrix - Whether the value is a matrix
   * @param componentNumber - Number of components in the value
   * @param isVector - Whether the value is a vector/array
   * @param param6 - Object containing the value components
   * @param param6.x - Primary value component
   * @param param6.y - Second value component (optional)
   * @param param6.z - Third value component (optional)
   * @param param6.w - Fourth value component (optional)
   * @returns True if the uniform was successfully set, false if location not found
   */
  setUniformValueInner(shaderProgram, semanticStr, info, isMatrix, componentNumber, isVector, {
    x,
    y,
    z,
    w
  }) {
    const identifier = semanticStr;
    const loc = shaderProgram[identifier];
    if (loc == null) {
      return false;
    }
    const uLocation = loc;
    const gl = this.XD.getRawContext();
    if (isMatrix) {
      if (componentNumber === 4) {
        gl.uniformMatrix4fv(uLocation, false, x);
      } else {
        gl.uniformMatrix3fv(uLocation, false, x);
      }
    } else if (isVector) {
      const componentType = info.componentType === ComponentType.Int || info.componentType === ComponentType.Short || info.componentType === ComponentType.Byte;
      if (componentNumber === 1) {
        if (componentType) {
          gl.uniform1iv(uLocation, x);
        } else {
          gl.uniform1fv(uLocation, x);
        }
      } else if (componentNumber === 2) {
        if (componentType) {
          gl.uniform2iv(uLocation, x);
        } else {
          gl.uniform2fv(uLocation, x);
        }
      } else if (componentNumber === 3) {
        if (componentType) {
          gl.uniform3iv(uLocation, x);
        } else {
          gl.uniform3fv(uLocation, x);
        }
      } else if (componentNumber === 4) {
        if (componentType) {
          gl.uniform4iv(uLocation, x);
        } else {
          gl.uniform4fv(uLocation, x);
        }
      }
    } else {
      const componentType = info.componentType === ComponentType.Int || info.componentType === ComponentType.Short || info.componentType === ComponentType.Byte;
      if (componentNumber === 1) {
        if (componentType) {
          gl.uniform1i(uLocation, x);
        } else {
          gl.uniform1f(uLocation, x);
        }
      } else if (componentNumber === 2) {
        if (componentType) {
          gl.uniform2i(uLocation, x, y);
        } else {
          gl.uniform2f(uLocation, x, y);
        }
      } else if (componentNumber === 3) {
        if (componentType) {
          gl.uniform3i(uLocation, x, y, z);
        } else {
          gl.uniform3f(uLocation, x, y, z);
        }
      } else if (componentNumber === 4) {
        if (componentType) {
          gl.uniform4i(uLocation, x, y, z, w);
        } else {
          gl.uniform4f(uLocation, x, y, z, w);
        }
      }
    }
    return true;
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
  setVertexDataToPipeline({
    vaoHandle,
    iboHandle,
    vboHandles
  }, primitive, instanceIDBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid) {
    const gl = this.XD.getRawContextAsWebGL2();
    const vao = this.getWebGLResource(vaoHandle);
    this.XD.bindVertexArray(vao);
    if (iboHandle != null) {
      const ibo = this.getWebGLResource(iboHandle);
      if (ibo != null) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      } else {
        throw new Error("Nothing Element Array Buffer!");
      }
    }
    vboHandles.forEach((vboHandle, i) => {
      const vbo = this.getWebGLResource(vboHandle);
      if (vbo != null) {
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      } else {
        throw new Error(`Nothing Element Array Buffer at index ${i}`);
      }
      gl.enableVertexAttribArray(VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]));
      const isIntegerShaderAttribute = VertexAttribute.fromString(
        primitive.attributeSemantics[i].split(".")[0]
      ).isIntegerType;
      if (isIntegerShaderAttribute) {
        gl.vertexAttribIPointer(
          VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]),
          primitive.attributeCompositionTypes[i].getNumberOfComponents(),
          primitive.attributeComponentTypes[i].index,
          primitive.attributeAccessors[i].byteStride,
          0
        );
      } else {
        gl.vertexAttribPointer(
          VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]),
          primitive.attributeCompositionTypes[i].getNumberOfComponents(),
          primitive.attributeComponentTypes[i].index,
          primitive.attributeAccessors[i].normalized,
          primitive.attributeAccessors[i].byteStride,
          0
        );
      }
    });
    for (const intAttr of VertexAttribute.integerTypeAttributes) {
      const slot = intAttr.getAttributeSlot();
      const hasAttribute = primitive.attributeSemantics.some(
        (semantic) => VertexAttribute.toAttributeSlotFromJoinedString(semantic) === slot
      );
      if (!hasAttribute) {
        gl.disableVertexAttribArray(slot);
        gl.vertexAttribI4ui(slot, 0, 0, 0, 0);
      }
    }
    if (instanceIDBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const instanceIDBuffer = this.getWebGLResource(instanceIDBufferUid);
      if (instanceIDBuffer != null) {
        gl.bindBuffer(gl.ARRAY_BUFFER, instanceIDBuffer);
      } else {
        throw new Error("Nothing Element Array Buffer at index");
      }
      gl.enableVertexAttribArray(VertexAttribute.Instance.getAttributeSlot());
      gl.vertexAttribIPointer(
        VertexAttribute.Instance.getAttributeSlot(),
        CompositionType.Vec4.getNumberOfComponents(),
        ComponentType.UnsignedInt.index,
        0,
        0
      );
      this.XD.vertexAttribDivisor(VertexAttribute.Instance.getAttributeSlot(), 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.XD.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  }
  /**
   * Configures a multi-draw group's VAO with the merged vertex buffers, the merged
   * uint32 index buffer, and the per-vertex instanceBase attribute (divisor 0).
   *
   * @param group - The multi-draw group whose vertexHandles/vertices are already created
   */
  setMultiDrawVertexDataToPipeline(group, vaoHandle = ((_b) => (_b = ((_a) => (_a = group.vertexHandles) == null ? void 0 : _a.vaoHandle)()) != null ? _b : CGAPIResourceRepository.InvalidCGAPIResourceUid)(), useMaterialSidAttribute = true) {
    const handles = group.vertexHandles;
    if (handles == null) {
      return;
    }
    const gl = this.XD.getRawContextAsWebGL2();
    const vao = this.getWebGLResource(vaoHandle);
    this.XD.bindVertexArray(vao);
    if (handles.iboHandle != null) {
      const ibo = this.getWebGLResource(handles.iboHandle);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    }
    for (let i = 0; i < group.attributes.length; i++) {
      const attribute = group.attributes[i];
      const vbo = this.getWebGLResource(handles.vboHandles[i]);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const slot = VertexAttribute.toAttributeSlotFromJoinedString(attribute.semantic);
      gl.enableVertexAttribArray(slot);
      if (attribute.isIntegerType) {
        gl.vertexAttribIPointer(
          slot,
          attribute.compositionType.getNumberOfComponents(),
          attribute.componentType.index,
          attribute.byteStride,
          0
        );
      } else {
        gl.vertexAttribPointer(
          slot,
          attribute.compositionType.getNumberOfComponents(),
          attribute.componentType.index,
          attribute.normalized,
          attribute.byteStride,
          0
        );
      }
    }
    for (const intAttr of VertexAttribute.integerTypeAttributes) {
      const slot = intAttr.getAttributeSlot();
      if (intAttr === VertexAttribute.Instance || intAttr === VertexAttribute.MaterialSid) {
        continue;
      }
      const hasAttribute = group.attributes.some(
        (attribute) => VertexAttribute.toAttributeSlotFromJoinedString(attribute.semantic) === slot
      );
      if (!hasAttribute) {
        gl.disableVertexAttribArray(slot);
        gl.vertexAttribI4ui(slot, 0, 0, 0, 0);
      }
    }
    const instanceBaseVbo = this.getWebGLResource(group.instanceBaseVboHandle);
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBaseVbo);
    const instanceSlot = VertexAttribute.Instance.getAttributeSlot();
    gl.enableVertexAttribArray(instanceSlot);
    gl.vertexAttribIPointer(instanceSlot, 1, ComponentType.UnsignedInt.index, 4, 0);
    this.XD.vertexAttribDivisor(instanceSlot, 0);
    const materialSidSlot = VertexAttribute.MaterialSid.getAttributeSlot();
    if (useMaterialSidAttribute) {
      const materialSidVbo = this.getWebGLResource(group.materialSidVboHandle);
      gl.bindBuffer(gl.ARRAY_BUFFER, materialSidVbo);
      gl.enableVertexAttribArray(materialSidSlot);
      gl.vertexAttribIPointer(materialSidSlot, 1, ComponentType.UnsignedInt.index, 4, 0);
      this.XD.vertexAttribDivisor(materialSidSlot, 0);
    } else {
      gl.disableVertexAttribArray(materialSidSlot);
      gl.vertexAttribI4ui(materialSidSlot, 0, 0, 0, 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.XD.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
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
    const gl = this.XD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    this.XD.bindTexture2D(15, texture);
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, width, height);
    const resourceHandle = this.YD(texture);
    this.XD.unbindTexture2D(15);
    return resourceHandle;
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
    const gl = this.XD.getRawContextAsWebGL2();
    const sampler = gl.createSampler();
    const resourceHandle = this.YD(sampler);
    gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, minFilter.index);
    gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, magFilter.index);
    gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, wrapS.index);
    gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, wrapT.index);
    gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_R, wrapR.index);
    if (shadowCompareMode) {
      gl.samplerParameteri(sampler, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.samplerParameteri(sampler, gl.TEXTURE_COMPARE_FUNC, gl.LESS);
    }
    if (anisotropy) {
      if (this.XD.webgl2ExtTFA) {
        gl.samplerParameteri(sampler, this.XD.webgl2ExtTFA.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      }
    }
    return resourceHandle;
  }
  /**
   * Creates or returns an existing texture sampler with clamp-to-edge wrapping and linear filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the clamp-to-edge linear sampler
   */
  createOrGetTextureSamplerClampToEdgeLinear() {
    if (this.bE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const gl = this.XD.getRawContextAsWebGL2();
      const sampler = gl.createSampler();
      const resourceHandle = this.YD(sampler);
      this.bE = resourceHandle;
      gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    }
    return this.bE;
  }
  /**
   * Creates or returns an existing texture sampler with clamp-to-edge wrapping and nearest filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the clamp-to-edge nearest sampler
   */
  createOrGetTextureSamplerClampToEdgeNearest() {
    if (this.cE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const gl = this.XD.getRawContextAsWebGL2();
      const sampler = gl.createSampler();
      const resourceHandle = this.YD(sampler);
      this.cE = resourceHandle;
      gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    }
    return this.cE;
  }
  /**
   * Creates or returns an existing texture sampler with repeat wrapping and nearest filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat nearest sampler
   */
  createOrGetTextureSamplerRepeatNearest() {
    if (this.dE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const gl = this.XD.getRawContextAsWebGL2();
      const sampler = gl.createSampler();
      const resourceHandle = this.YD(sampler);
      this.dE = resourceHandle;
      gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_R, gl.REPEAT);
    }
    return this.dE;
  }
  /**
   * Creates or returns an existing texture sampler with repeat wrapping and linear filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat linear sampler
   */
  createOrGetTextureSamplerRepeatLinear() {
    if (this.eE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const gl = this.XD.getRawContextAsWebGL2();
      const sampler = gl.createSampler();
      const resourceHandle = this.YD(sampler);
      this.eE = resourceHandle;
      gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_R, gl.REPEAT);
    }
    return this.eE;
  }
  /**
   * Creates or returns an existing texture sampler with repeat wrapping and trilinear filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat trilinear sampler
   */
  createOrGetTextureSamplerRepeatTriLinear() {
    if (this.gE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const gl = this.XD.getRawContextAsWebGL2();
      const sampler = gl.createSampler();
      const resourceHandle = this.YD(sampler);
      this.gE = resourceHandle;
      gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_R, gl.REPEAT);
    }
    return this.gE;
  }
  /**
   * Creates or returns an existing texture sampler configured for shadow mapping.
   * This sampler uses nearest filtering and enables shadow comparison functionality.
   *
   * @returns The handle of the shadow sampler
   */
  createOrGetTextureSamplerShadow() {
    if (this.fE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const gl = this.XD.getRawContextAsWebGL2();
      const sampler = gl.createSampler();
      const resourceHandle = this.YD(sampler);
      this.fE = resourceHandle;
      gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.samplerParameteri(sampler, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.samplerParameteri(sampler, gl.TEXTURE_COMPARE_FUNC, gl.LESS);
    }
    return this.fE;
  }
  /**
   * Creates or returns an existing texture sampler with repeat wrapping, anisotropic filtering, and linear filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat anisotropy linear sampler
   */
  createOrGetTextureSamplerRepeatAnisotropyLinear() {
    if (this.hE === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const gl = this.XD.getRawContextAsWebGL2();
      const sampler = gl.createSampler();
      const resourceHandle = this.YD(sampler);
      this.hE = resourceHandle;
      gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_R, gl.REPEAT);
      gl.samplerParameteri(sampler, this.XD.webgl2ExtTFA.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    }
    return this.hE;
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
    const gl = this.XD.getRawContextAsWebGL2();
    let finalImageData = imageData;
    let finalWidth = width;
    let finalHeight = height;
    if (!MathUtil.isPowerOfTwoTexture(width, height) && MiscUtil.isIOS()) {
      finalWidth = DataUtil.getNearestPowerOfTwo(width);
      finalHeight = DataUtil.getNearestPowerOfTwo(height);
      const canvas = new OffscreenCanvas(finalWidth, finalHeight);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(imageData, 0, 0, finalWidth, finalHeight);
      finalImageData = await createImageBitmap(canvas);
    }
    const texture = gl.createTexture();
    const textureHandle = this.YD(texture);
    this.XD.bindTexture2D(15, texture);
    const levels = Math.floor(Math.log2(Math.max(finalWidth, finalHeight))) + 1;
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, finalWidth, finalHeight);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, format.index, type.index, finalImageData);
    this.iE(gl, finalWidth, finalHeight, generateMipmap);
    return textureHandle;
  }
  /**
   * Internal helper method for common texture setup operations.
   * This method handles mipmap generation and texture parameter setup.
   *
   * @param gl - The WebGL2 rendering context
   * @param width - Width of the texture
   * @param height - Height of the texture
   * @param generateMipmap - Whether to generate mipmaps
   */
  iE(gl, _width, _height, _generateMipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    this.XD.unbindTexture2D(15);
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
    const gl = this.XD.getRawContextAsWebGL2();
    let finalImageData = imageData;
    let finalWidth = width;
    let finalHeight = height;
    if (!MathUtil.isPowerOfTwoTexture(width, height) && MiscUtil.isIOS()) {
      finalWidth = DataUtil.getNearestPowerOfTwo(width);
      finalHeight = DataUtil.getNearestPowerOfTwo(height);
      const canvas = new OffscreenCanvas(finalWidth, finalHeight);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(imageData, 0, 0, finalWidth, finalHeight);
      finalImageData = await createImageBitmap(canvas);
    }
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTexture2D(15, texture);
    const levels = generateMipmap ? Math.max(Math.log2(finalWidth), Math.log2(finalHeight)) : 1;
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, finalWidth, finalHeight);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, format.index, type.index, finalImageData);
    this.iE(gl, finalWidth, finalHeight, generateMipmap);
    return resourceHandle;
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
    const gl = this.XD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTexture2DArray(15, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mipLevelCount, internalFormat.index, width, height, arrayLength);
    for (let layer = 0; layer < arrayLength; layer++) {
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        // Mipmap Level
        0,
        // x Offset
        0,
        // y Offset
        layer,
        // z Offset
        width,
        height,
        1,
        // depth
        format.index,
        type.index,
        imageData
      );
    }
    this.XD.unbindTexture2DArray(15);
    return resourceHandle;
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
    const gl = this.XD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTexture2D(15, texture);
    gl.texStorage2D(GL_TEXTURE_2D, mipLevelCount, format.index, width, height);
    this.XD.unbindTexture2D(15);
    return resourceHandle;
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
    const gl = this.XD.getRawContextAsWebGL2();
    const texture = this.getWebGLResource(textureUid);
    const pixelFormat = TextureFormat.getPixelFormatFromTextureFormat(format);
    const compositionNum = PixelFormat.getCompositionNumFromPixelFormat(pixelFormat);
    const reducedData = new data.constructor(width * height * compositionNum);
    for (let y = 0; y < height; y++) {
      const srcOffset = y * rowSizeByPixel * compositionNum;
      const destOffset = y * width * compositionNum;
      for (let x = 0; x < width; x++) {
        reducedData.set(
          data.subarray(srcOffset + x * compositionNum, srcOffset + (x + 1) * compositionNum),
          destOffset + x * compositionNum
        );
      }
    }
    this.XD.bindTexture2D(15, texture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      mipLevel,
      xOffset,
      yOffset,
      width,
      height,
      pixelFormat.index,
      type.index,
      reducedData
    );
    this.XD.unbindTexture2D(15);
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
    const gl = this.XD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTexture2D(15, texture);
    const levels = generateMipmap ? Math.max(Math.log2(width), Math.log2(height)) : 1;
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, width, height);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      width,
      height,
      format.index,
      type.index,
      imageData
    );
    this.iE(gl, width, height, generateMipmap);
    return resourceHandle;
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
    const gl = this.XD.getRawContext();
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTexture2D(15, texture);
    const internalFormat = compressionTextureType.index;
    for (const textureData of textureDataArray) {
      gl.compressedTexImage2D(
        gl.TEXTURE_2D,
        textureData.level,
        internalFormat,
        textureData.width,
        textureData.height,
        0,
        textureData.buffer
      );
    }
    this.XD.unbindTexture2D(15);
    return resourceHandle;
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
    let basisCompressionType;
    let compressionType;
    const gl = this.XD.getRawContext();
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTexture2D(15, texture);
    const s3tc = gl.getExtension("WEBGL_compressed_texture_s3tc");
    if (s3tc) {
      basisCompressionType = BasisCompressionType.BC3;
      compressionType = s3tc.COMPRESSED_RGBA_S3TC_DXT5_EXT;
    }
    const etc1 = gl.getExtension("WEBGL_compressed_texture_etc1");
    if (etc1) {
      basisCompressionType = BasisCompressionType.ETC1;
      compressionType = etc1.COMPRESSED_RGB_ETC1_WEBGL;
    }
    const atc = gl.getExtension("WEBGL_compressed_texture_atc");
    if (atc) {
      basisCompressionType = BasisCompressionType.ATC_RGBA;
      compressionType = atc.COMPRESSED_RGBA_ATC_INTERPOLATED_ALPHA_WEBGL;
    }
    const etc2 = gl.getExtension("WEBGL_compressed_texture_etc");
    if (etc2) {
      basisCompressionType = BasisCompressionType.ETC2;
      compressionType = etc2.COMPRESSED_RGBA8_ETC2_EAC;
    }
    const pvrtc = gl.getExtension("WEBGL_compressed_texture_pvrtc") || gl.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");
    if (pvrtc) {
      basisCompressionType = BasisCompressionType.PVRTC1_RGBA;
      compressionType = pvrtc.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;
    }
    const astc = gl.getExtension("WEBGL_compressed_texture_astc");
    if (astc) {
      basisCompressionType = BasisCompressionType.ASTC;
      compressionType = astc.COMPRESSED_RGBA_ASTC_4x4_KHR;
    }
    const mipmapDepth = basisFile.getNumLevels(0);
    for (let i = 0; i < mipmapDepth; i++) {
      const width = basisFile.getImageWidth(0, i);
      const height = basisFile.getImageHeight(0, i);
      const textureSource = this.decodeBasisImage(basisFile, basisCompressionType, 0, i);
      gl.compressedTexImage2D(gl.TEXTURE_2D, i, compressionType, width, height, border, textureSource);
    }
    this.XD.unbindTexture2D(15);
    return resourceHandle;
  }
  /**
   * Decodes a specific image and mip level from a Basis Universal file to the target compression format.
   * This method handles the transcoding process from Basis format to hardware-specific formats.
   *
   * @param basisFile - The Basis Universal file containing the texture data
   * @param basisCompressionType - The target compression format to transcode to
   * @param imageIndex - Index of the image to decode (for texture arrays)
   * @param levelIndex - Mip level index to decode
   * @returns Uint8Array containing the transcoded texture data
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
   * Creates a new framebuffer object for off-screen rendering.
   * Framebuffers are used for render-to-texture operations and post-processing effects.
   *
   * @returns The handle of the created framebuffer object
   */
  createFrameBufferObject() {
    const gl = this.XD.getRawContext();
    const fbo = gl.createFramebuffer();
    const resourceHandle = this.YD(fbo);
    return resourceHandle;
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
    const gl = this.XD.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(framebuffer.framebufferUID);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const renderableWebGLResource = this.getWebGLResource(renderable._textureResourceUid);
    const attachmentId = this.XD.colorAttachment(attachmentIndex);
    if (renderable instanceof RenderTargetTexture2DArray) {
      renderable._fbo = framebuffer;
      if (this.XD.webgl2ExtMLTVIEW.is_multisample) {
        this.XD.webgl2ExtMLTVIEW.framebufferTextureMultisampleMultiviewOVR(
          gl.DRAW_FRAMEBUFFER,
          attachmentId,
          renderableWebGLResource,
          0,
          4,
          // sample count
          0,
          renderable.arrayLength
        );
      } else {
        this.XD.webgl2ExtMLTVIEW.framebufferTextureMultiviewOVR(
          gl.DRAW_FRAMEBUFFER,
          attachmentId,
          renderableWebGLResource,
          0,
          0,
          renderable.arrayLength
        );
      }
    } else if (renderable instanceof RenderTargetTexture) {
      renderable._fbo = framebuffer;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, attachmentId, gl.TEXTURE_2D, renderableWebGLResource, 0);
    } else {
      renderable._fbo = framebuffer;
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        attachmentId,
        gl.RENDERBUFFER,
        renderableWebGLResource
      );
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
    const gl = this.XD.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(framebuffer.framebufferUID);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const renderableWebGLResource = this.getWebGLResource(renderable._textureResourceUid);
    const attachmentId = this.XD.colorAttachment(attachmentIndex);
    renderable._fbo = framebuffer;
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, attachmentId, renderableWebGLResource, mipLevel, layerIndex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
    const gl = this.XD.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(framebuffer.framebufferUID);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const renderableWebGLResource = this.getWebGLResource(renderable._textureResourceUid);
    const attachmentId = this.XD.colorAttachment(attachmentIndex);
    renderable._fbo = framebuffer;
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      attachmentId,
      gl.TEXTURE_CUBE_MAP_POSITIVE_X + faceIndex,
      renderableWebGLResource,
      mipLevel
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /**
   * Attaches a depth buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth texture or renderbuffer to attach
   */
  attachDepthBufferToFrameBufferObject(framebuffer, renderable) {
    this.jE(framebuffer, renderable, 36096);
  }
  /**
   * Attaches a stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The stencil texture or renderbuffer to attach
   */
  attachStencilBufferToFrameBufferObject(framebuffer, renderable) {
    this.jE(framebuffer, renderable, 36128);
  }
  /**
   * Attaches a combined depth-stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth-stencil texture or renderbuffer to attach
   */
  attachDepthStencilBufferToFrameBufferObject(framebuffer, renderable) {
    this.jE(framebuffer, renderable, 33306);
  }
  /**
   * Internal method for attaching depth or stencil buffers to framebuffers.
   * This method handles the common logic for depth, stencil, and depth-stencil attachments.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The texture or renderbuffer to attach
   * @param attachmentType - The WebGL attachment type constant
   */
  jE(framebuffer, renderable, attachmentType) {
    const gl = this.XD.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(framebuffer.framebufferUID);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const renderableWebGLResource = this.getWebGLResource(renderable._textureResourceUid);
    if (renderable instanceof RenderTargetTexture2DArray) {
      renderable._fbo = framebuffer;
      if (this.XD.webgl2ExtMLTVIEW.is_multisample) {
        this.XD.webgl2ExtMLTVIEW.framebufferTextureMultisampleMultiviewOVR(
          gl.DRAW_FRAMEBUFFER,
          attachmentType,
          renderableWebGLResource,
          0,
          4,
          // sample count
          0,
          renderable.arrayLength
        );
      } else {
        this.XD.webgl2ExtMLTVIEW.framebufferTextureMultiviewOVR(
          gl.DRAW_FRAMEBUFFER,
          attachmentType,
          renderableWebGLResource,
          0,
          0,
          renderable.arrayLength
        );
      }
    } else if (renderable instanceof RenderTargetTexture) {
      renderable._fbo = framebuffer;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, attachmentType, gl.TEXTURE_2D, renderableWebGLResource, 0);
    } else {
      renderable._fbo = framebuffer;
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        attachmentType,
        gl.RENDERBUFFER,
        renderableWebGLResource
      );
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /**
   * create Renderbuffer
   */
  createRenderBuffer(width, height, internalFormat, isMSAA, sampleCountMSAA) {
    const gl = this.XD.getRawContext();
    const renderBuffer = gl.createRenderbuffer();
    const resourceHandle = this.YD(renderBuffer);
    gl.bindRenderbuffer(gl.RENDERBUFFER, renderBuffer);
    if (isMSAA) {
      gl.renderbufferStorageMultisample(
        gl.RENDERBUFFER,
        sampleCountMSAA,
        gl[internalFormat.str],
        width,
        height
      );
    } else {
      gl.renderbufferStorage(gl.RENDERBUFFER, gl[internalFormat.str], width, height);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    return resourceHandle;
  }
  /**
   * set drawTargets
   * @param framebuffer
   */
  setDrawTargets(renderPass) {
    const framebuffer = renderPass.getFramebuffer();
    if (framebuffer) {
      const renderBufferTargetEnums = renderPass.getRenderTargetColorAttachments();
      if (Is.exist(renderBufferTargetEnums)) {
        this.XD.drawBuffers(renderBufferTargetEnums);
      } else {
        this.XD.drawBuffers(framebuffer.colorAttachmentsRenderBufferTargets);
      }
    } else {
      this.XD.drawBuffers([RenderBufferTarget.Back]);
    }
  }
  /**
   * bind Framebuffer
   * @param framebuffer
   */
  bindFramebuffer(framebuffer) {
    const gl = this.XD.getRawContext();
    if (framebuffer) {
      const fboUid = framebuffer.cgApiResourceUid;
      const fbo = this.getWebGLResource(fboUid);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }
  /**
   * unbind Framebuffer
   */
  unbindFramebuffer() {
    const gl = this.XD.getRawContext();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
    const gl = this.XD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTexture2D(15, texture);
    gl.texStorage2D(gl.TEXTURE_2D, mipLevelCount, format.index, width, height);
    this.XD.unbindTexture2D(15);
    return resourceHandle;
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
    const gl = this.XD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTexture2DArray(15, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, internalFormat.index, width, height, arrayLength);
    this.XD.unbindTexture2DArray(15);
    return resourceHandle;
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
    const gl = this.XD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTextureCube(15, texture);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, mipLevelCount, format.index, width, height);
    this.XD.unbindTextureCube(15);
    return resourceHandle;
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
    const gl = this.XD.getRawContext();
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTextureCube(15, texture);
    const wrapS = TextureParameter.ClampToEdge;
    const wrapT = TextureParameter.ClampToEdge;
    let minFilter = TextureParameter.Linear;
    let magFilter = TextureParameter.Linear;
    if (images[0].posX.hdriFormat === HdriFormat.HDR_LINEAR && this.XD.isNotSupportWebGL1Extension(engine.config, WebGLExtension.TextureFloatLinear)) {
      if (mipLevelCount >= 2) {
        minFilter = TextureParameter.NearestMipmapNearest;
      } else {
        minFilter = TextureParameter.Nearest;
      }
      magFilter = TextureParameter.Nearest;
    } else {
      if (mipLevelCount >= 2) {
        minFilter = TextureParameter.LinearMipmapLinear;
      } else {
        minFilter = TextureParameter.Linear;
      }
      magFilter = TextureParameter.Linear;
    }
    const sampler = new Sampler(engine, { wrapS, wrapT, minFilter, magFilter });
    sampler.create();
    const loadImageToGPU = (image, cubeMapSide, i) => {
      if (image.hdriFormat === HdriFormat.HDR_LINEAR) {
        const gl2 = this.XD.getRawContextAsWebGL2();
        gl2.texImage2D(
          cubeMapSide,
          i,
          engine.config.isMobile ? gl2.RGB16F : gl2.RGB32F,
          image.width,
          image.height,
          0,
          gl2.RGB,
          gl2.FLOAT,
          image.dataFloat
        );
      } else if (image.rgb9e5 != null) {
        const gl2 = this.XD.getRawContextAsWebGL2();
        gl2.texImage2D(
          cubeMapSide,
          i,
          gl2.RGB9_E5,
          image.width,
          image.height,
          0,
          gl2.RGB,
          gl2.UNSIGNED_INT_5_9_9_9_REV,
          image.rgb9e5
        );
      } else if (image instanceof HTMLImageElement || image instanceof HTMLCanvasElement) {
        gl.texImage2D(cubeMapSide, i, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      } else {
        gl.texImage2D(
          cubeMapSide,
          i,
          gl.RGBA,
          width / 2 ** i,
          height / 2 ** i,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          image
        );
      }
    };
    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      loadImageToGPU(image.posX, gl.TEXTURE_CUBE_MAP_POSITIVE_X, i);
      loadImageToGPU(image.negX, gl.TEXTURE_CUBE_MAP_NEGATIVE_X, i);
      loadImageToGPU(image.posY, gl.TEXTURE_CUBE_MAP_POSITIVE_Y, i);
      loadImageToGPU(image.negY, gl.TEXTURE_CUBE_MAP_NEGATIVE_Y, i);
      loadImageToGPU(image.posZ, gl.TEXTURE_CUBE_MAP_POSITIVE_Z, i);
      loadImageToGPU(image.negZ, gl.TEXTURE_CUBE_MAP_NEGATIVE_Z, i);
    }
    this.XD.unbindTextureCube(15);
    return [resourceHandle, sampler];
  }
  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  async createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat) {
    const gl = this.XD.getRawContext();
    const gl2 = this.XD.getRawContextAsWebGL2();
    const isRgb9E5Png = hdriFormat === HdriFormat.RGB9_E5_PNG;
    let decodeTexture = null;
    let decodeFramebuffer = null;
    if (isRgb9E5Png) {
      decodeTexture = gl2.createTexture();
      decodeFramebuffer = gl2.createFramebuffer();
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
          } else if (hdriFormat === HdriFormat.RGB9_E5_PNG) {
            extension = ".RGB9_E5.PNG";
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
            [baseUri + posX + i + extension, gl.TEXTURE_CUBE_MAP_POSITIVE_X],
            [baseUri + negX + i + extension, gl.TEXTURE_CUBE_MAP_NEGATIVE_X],
            [baseUri + posY + i + extension, gl.TEXTURE_CUBE_MAP_POSITIVE_Y],
            [baseUri + negY + i + extension, gl.TEXTURE_CUBE_MAP_NEGATIVE_Y],
            [baseUri + posZ + i + extension, gl.TEXTURE_CUBE_MAP_POSITIVE_Z],
            [baseUri + negZ + i + extension, gl.TEXTURE_CUBE_MAP_NEGATIVE_Z]
          ];
          for (let j = 0; j < faces.length; j++) {
            const face = faces[j][1];
            let image;
            if (hdriFormat === HdriFormat.HDR_LINEAR) {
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
      const imageObj = {};
      for (const image of images) {
        const data = isRgb9E5Png ? this.rE(gl2, image, decodeTexture, decodeFramebuffer) : image;
        switch (image.side) {
          case gl.TEXTURE_CUBE_MAP_POSITIVE_X:
            imageObj.posX = data;
            break;
          case gl.TEXTURE_CUBE_MAP_POSITIVE_Y:
            imageObj.posY = data;
            break;
          case gl.TEXTURE_CUBE_MAP_POSITIVE_Z:
            imageObj.posZ = data;
            break;
          case gl.TEXTURE_CUBE_MAP_NEGATIVE_X:
            imageObj.negX = data;
            break;
          case gl.TEXTURE_CUBE_MAP_NEGATIVE_Y:
            imageObj.negY = data;
            break;
          case gl.TEXTURE_CUBE_MAP_NEGATIVE_Z:
            imageObj.negZ = data;
            break;
        }
        if (i === 0) {
          width = image.width;
          height = image.height;
        }
      }
      imageArgs.push(
        imageObj
      );
    }
    const [resourceHandle, sampler] = this.createCubeTexture(engine, mipLevelCount, imageArgs, width, height);
    if (decodeTexture != null) {
      gl2.deleteTexture(decodeTexture);
    }
    if (decodeFramebuffer != null) {
      gl2.deleteFramebuffer(decodeFramebuffer);
    }
    return [resourceHandle, sampler, width, height];
  }
  /**
   * Reads back an RGB9_E5 PNG image (hdrpng.js layout, little-endian packed word) and repacks it
   * to the native UNSIGNED_INT_5_9_9_9_REV layout: E[31:27], B[26:18], G[17:9], R[8:0].
   */
  rE(gl2, image, texture, framebuffer) {
    const width = image.width;
    const height = image.height;
    gl2.bindTexture(gl2.TEXTURE_2D, texture);
    gl2.texImage2D(gl2.TEXTURE_2D, 0, gl2.RGBA, width, height, 0, gl2.RGBA, gl2.UNSIGNED_BYTE, image);
    gl2.bindFramebuffer(gl2.FRAMEBUFFER, framebuffer);
    gl2.framebufferTexture2D(gl2.FRAMEBUFFER, gl2.COLOR_ATTACHMENT0, gl2.TEXTURE_2D, texture, 0);
    const bytes = new Uint8Array(width * height * 4);
    gl2.readPixels(0, 0, width, height, gl2.RGBA, gl2.UNSIGNED_BYTE, bytes);
    gl2.bindFramebuffer(gl2.FRAMEBUFFER, null);
    gl2.bindTexture(gl2.TEXTURE_2D, null);
    const rgb9e5 = new Uint32Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const word = bytes[i * 4] | bytes[i * 4 + 1] << 8 | bytes[i * 4 + 2] << 16 | bytes[i * 4 + 3] << 24;
      const exponent = word & 31;
      const r9 = word >>> 23 & 511;
      const g9 = word >>> 14 & 511;
      const b9 = word >>> 5 & 511;
      rgb9e5[i] = (exponent << 27) + (b9 << 18) + (g9 << 9) + r9;
    }
    return {
      hdriFormat: HdriFormat.RGB9_E5_PNG,
      width,
      height,
      rgb9e5
    };
  }
  createCubeTextureFromBasis(basisFile, {
    magFilter = TextureParameter.Linear,
    minFilter = TextureParameter.LinearMipmapLinear,
    wrapS = TextureParameter.Repeat,
    wrapT = TextureParameter.Repeat,
    border = 0
  }) {
    const gl = this.XD.getRawContext();
    let basisCompressionType;
    let compressionType;
    const texture = gl.createTexture();
    const resourceHandle = this.YD(texture);
    this.XD.bindTextureCube(15, texture);
    const s3tc = gl.getExtension("WEBGL_compressed_texture_s3tc");
    if (s3tc) {
      basisCompressionType = BasisCompressionType.BC3;
      compressionType = s3tc.COMPRESSED_RGBA_S3TC_DXT5_EXT;
    }
    const etc1 = gl.getExtension("WEBGL_compressed_texture_etc1");
    if (etc1) {
      basisCompressionType = BasisCompressionType.ETC1;
      compressionType = etc1.COMPRESSED_RGB_ETC1_WEBGL;
    }
    const atc = gl.getExtension("WEBGL_compressed_texture_atc");
    if (atc) {
      basisCompressionType = BasisCompressionType.ATC_RGBA;
      compressionType = atc.COMPRESSED_RGBA_ATC_INTERPOLATED_ALPHA_WEBGL;
    }
    const etc2 = gl.getExtension("WEBGL_compressed_texture_etc");
    if (etc2) {
      basisCompressionType = BasisCompressionType.ETC2;
      compressionType = etc2.COMPRESSED_RGBA8_ETC2_EAC;
    }
    const pvrtc = gl.getExtension("WEBGL_compressed_texture_pvrtc") || gl.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");
    if (pvrtc) {
      basisCompressionType = BasisCompressionType.PVRTC1_RGBA;
      compressionType = pvrtc.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;
    }
    const astc = gl.getExtension("WEBGL_compressed_texture_astc");
    if (astc) {
      basisCompressionType = BasisCompressionType.ASTC;
      compressionType = astc.COMPRESSED_RGBA_ASTC_4x4_KHR;
    }
    const numImages = basisFile.getNumImages();
    const mipmapDepth = basisFile.getNumLevels(0);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, wrapS.index);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, wrapT.index);
    if (mipmapDepth >= 2) {
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, minFilter.index);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, magFilter.index);
    } else {
      let minFilter_ = minFilter;
      if (minFilter === TextureParameter.LinearMipmapLinear) {
        minFilter_ = TextureParameter.Linear;
      }
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, minFilter_.index);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, magFilter.index);
    }
    const baseLevelWidth = basisFile.getImageWidth(0, 0);
    const baseLevelHeight = basisFile.getImageHeight(0, 0);
    for (let i = 0; i < mipmapDepth; i++) {
      for (let j = 0; j < numImages; j++) {
        const width = basisFile.getImageWidth(j, i);
        const height = basisFile.getImageHeight(j, i);
        const textureSource = this.decodeBasisImage(basisFile, basisCompressionType, j, i);
        gl.compressedTexImage2D(
          gl.TEXTURE_CUBE_MAP_POSITIVE_X + j,
          i,
          compressionType,
          width,
          height,
          border,
          textureSource
        );
      }
    }
    this.XD.unbindTextureCube(15);
    return { resourceHandle, width: baseLevelWidth, height: baseLevelHeight };
  }
  createDummyBlackCubeTexture(engine) {
    const base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==";
    const arrayBuffer = this.aE(base64);
    const typedArray = new Uint8Array(arrayBuffer);
    return this.createCubeTexture(
      engine,
      1,
      [
        {
          posX: typedArray,
          negX: typedArray,
          posY: typedArray,
          negY: typedArray,
          posZ: typedArray,
          negZ: typedArray
        }
      ],
      1,
      1
    );
  }
  createDummyCubeTexture(engine, rgbaStr = "rgba(0,0,0,1)") {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = rgbaStr;
    ctx.fillRect(0, 0, 1, 1);
    return this.createCubeTexture(
      engine,
      1,
      [
        {
          posX: canvas,
          negX: canvas,
          posY: canvas,
          negY: canvas,
          posZ: canvas,
          negZ: canvas
        }
      ],
      1,
      1
    );
  }
  setWebGLTextureDirectly(webGLTexture) {
    const texture = webGLTexture;
    const resourceHandle = this.YD(texture);
    return resourceHandle;
  }
  async createTextureFromDataUri(dataUri, {
    internalFormat,
    format,
    type,
    generateMipmap
  }) {
    return new Promise((resolve) => {
      const img = new Image();
      if (!dataUri.match(/^data:/)) {
        img.crossOrigin = "Anonymous";
      }
      img.onload = () => {
        const width = img.width;
        const height = img.height;
        const texture = this.createTextureFromHTMLImageElement(img, {
          internalFormat,
          width,
          height,
          format,
          type,
          generateMipmap
        });
        resolve(texture);
      };
      img.src = dataUri;
    });
  }
  updateLevel0TextureAndGenerateMipmap(textureUid, textureData, {
    width,
    height,
    format,
    type
  }) {
    const texture = this.getWebGLResource(textureUid);
    this.XD.bindTexture2D(15, texture);
    const gl = this.XD.getRawContextAsWebGL2();
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      width,
      height,
      format.index,
      type.index,
      textureData
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    this.XD.unbindTexture2D(15);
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
    const texture = this.getWebGLResource(textureUid);
    this.XD.bindTexture2D(15, texture);
    const gl = this.XD.getRawContextAsWebGL2();
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      level,
      offsetX,
      offsetY,
      width,
      height,
      format.index,
      type.index,
      textureData
    );
    this.XD.unbindTexture2D(15);
  }
  deleteFrameBufferObject(frameBufferObjectHandle) {
    const fbo = this.getWebGLResource(frameBufferObjectHandle);
    const gl = this.XD.getRawContext();
    if (fbo != null) {
      gl.deleteFramebuffer(fbo);
      this.ZD.delete(frameBufferObjectHandle);
    }
  }
  deleteRenderBuffer(renderBufferUid) {
    const gl = this.XD.getRawContext();
    const renderBuffer = this.getWebGLResource(renderBufferUid);
    gl.deleteRenderbuffer(renderBuffer);
    this.ZD.delete(renderBufferUid);
  }
  deleteTexture(textureHandle) {
    const texture = this.getWebGLResource(textureHandle);
    const gl = this.XD.getRawContext();
    if (texture != null) {
      gl.deleteTexture(texture);
      this.ZD.delete(textureHandle);
      Logger.default.debug(`gl.deleteTexture called: ${textureHandle}`);
    }
  }
  createDummyTexture(rgbaStr = "rgba(255,255,255,1)") {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = rgbaStr;
    ctx.fillRect(0, 0, 1, 1);
    return this.createTextureFromImageBitmapData(canvas, {
      internalFormat: TextureFormat.RGBA8,
      width: 1,
      height: 1,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
      generateMipmap: false
    });
  }
  createDummyBlackTexture() {
    const base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==";
    return this.aE(base64);
  }
  createDummyWhiteTexture() {
    const base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5/hPwAIAgL/4d1j8wAAAABJRU5ErkJggg==";
    return this.aE(base64);
  }
  createDummyNormalTexture() {
    const base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mOsr///HwAGgAL+v1RumAAAAABJRU5ErkJggg==";
    return this.aE(base64);
  }
  aE(base64) {
    const arrayBuffer = DataUtil.base64ToArrayBuffer(base64);
    return this.createTextureFromTypedArray(new Uint8Array(arrayBuffer), {
      internalFormat: TextureFormat.RGBA8,
      width: 1,
      height: 1,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
      generateMipmap: false
    });
  }
  generateMipmaps2d(textureHandle, width, height) {
    if (!MathUtil.isPowerOfTwoTexture(width, height) && MiscUtil.isIOS()) {
      return;
    }
    const gl = this.XD.getRawContext();
    const texture = this.getWebGLResource(textureHandle);
    this.XD.bindTexture2D(15, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.XD.unbindTexture2D(15);
  }
  generateMipmapsCube(textureHandle, _width, _height) {
    const gl = this.XD.getRawContext();
    const texture = this.getWebGLResource(textureHandle);
    this.XD.bindTextureCube(15, texture);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    this.XD.unbindTextureCube(15);
  }
  async getTexturePixelData(_textureHandle, width, height, frameBufferUid, colorAttachmentIndex) {
    const gl = this.XD.getRawContext();
    const fbo = this.getWebGLResource(frameBufferUid);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const data = new Uint8Array(width * height * 4);
    if (gl.readBuffer != null) {
      gl.readBuffer(36064 + colorAttachmentIndex);
    }
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return data;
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
  async getCubeTexturePixelData(textureHandle, width, height, faceIndex) {
    const gl = this.XD.getRawContext();
    const texture = this.getWebGLResource(textureHandle);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const cubeFaceTarget = gl.TEXTURE_CUBE_MAP_POSITIVE_X + faceIndex;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, cubeFaceTarget, texture, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      return this.sE(gl, texture, width, height, faceIndex, true);
    }
    const data = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    return data;
  }
  /**
   * Reads cube texture data using a shader-based approach.
   * This is used for HDR/float textures that cannot be read directly.
   *
   * @param gl - WebGL2 rendering context
   * @param cubeTexture - The cube texture to read from
   * @param width - Width of the face texture
   * @param height - Height of the face texture
   * @param faceIndex - Index of the cube face (0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z)
   * @param isHdrFormat - Whether the texture is HDR format (applies tone mapping and gamma correction if true)
   */
  sE(gl, cubeTexture, width, height, faceIndex, isHdrFormat) {
    const prevViewport = gl.getParameter(gl.VIEWPORT);
    const prevProgram = gl.getParameter(gl.CURRENT_PROGRAM);
    const prevVAO = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const prevArrayBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    const prevFramebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const prevActiveTexture = gl.getParameter(gl.ACTIVE_TEXTURE);
    const prevTextureCubeMap = gl.getParameter(gl.TEXTURE_BINDING_CUBE_MAP);
    const prevTexture2D = gl.getParameter(gl.TEXTURE_BINDING_2D);
    const vertexShaderSource = `#version 300 es
      in vec2 a_position;
      out vec2 v_texCoord;
      void main() {
        v_texCoord = a_position * 0.5 + 0.5;
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `;
    const fragmentShaderSource = `#version 300 es
      precision highp float;
      uniform samplerCube u_cubemap;
      uniform int u_faceIndex;
      uniform int u_isHdr;
      in vec2 v_texCoord;
      out vec4 fragColor;

      vec3 getDirection(int face, vec2 uv) {
        vec2 st = uv * 2.0 - 1.0;
        if (face == 0) return vec3( 1.0, -st.y, -st.x); // +X
        if (face == 1) return vec3(-1.0, -st.y,  st.x); // -X
        if (face == 2) return vec3( st.x,  1.0,  st.y); // +Y
        if (face == 3) return vec3( st.x, -1.0, -st.y); // -Y
        if (face == 4) return vec3( st.x, -st.y,  1.0); // +Z
        return vec3(-st.x, -st.y, -1.0); // -Z
      }

      void main() {
        vec3 dir = normalize(getDirection(u_faceIndex, v_texCoord));
        vec3 color = texture(u_cubemap, dir).rgb;

        // Only apply tone mapping and gamma correction for HDR textures
        // LDR textures (e.g., RGBA8) should pass through unchanged
        if (u_isHdr != 0) {
          // Reinhard tone mapping
          color = color / (1.0 + color);

          // Gamma correction
          color = pow(color, vec3(1.0 / 2.2));
        }

        fragColor = vec4(color, 1.0);
      }
    `;
    const vertexShader = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vertexShader, vertexShaderSource);
    gl.compileShader(vertexShader);
    const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragmentShader, fragmentShaderSource);
    gl.compileShader(fragmentShader);
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const positionLoc = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
    const renderTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, renderTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderTexture, 0);
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeTexture);
    gl.uniform1i(gl.getUniformLocation(program, "u_cubemap"), 0);
    gl.uniform1i(gl.getUniformLocation(program, "u_faceIndex"), faceIndex);
    gl.uniform1i(gl.getUniformLocation(program, "u_isHdr"), isHdrFormat ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const data = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(renderTexture);
    gl.deleteBuffer(quadBuffer);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    gl.bindVertexArray(prevVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, prevArrayBuffer);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFramebuffer);
    gl.activeTexture(prevActiveTexture);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, prevTextureCubeMap);
    gl.bindTexture(gl.TEXTURE_2D, prevTexture2D);
    gl.useProgram(prevProgram);
    gl.viewport(prevViewport[0], prevViewport[1], prevViewport[2], prevViewport[3]);
    return data;
  }
  createUniformBuffer() {
    const gl = this.XD.getRawContextAsWebGL2();
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    const ubo = gl.createBuffer();
    const resourceHandle = this.YD(ubo);
    return resourceHandle;
  }
  createUniformBufferWithBufferView(bufferView) {
    const gl = this.XD.getRawContextAsWebGL2();
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    const ubo = gl.createBuffer();
    const resourceHandle = this.YD(ubo);
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferData(gl.UNIFORM_BUFFER, bufferView, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    return resourceHandle;
  }
  updateUniformBuffer(uboUid, typedArray, offsetByte, arrayLength) {
    const gl = this.XD.getRawContextAsWebGL2();
    const ubo = this.getWebGLResource(uboUid);
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, typedArray, offsetByte, arrayLength);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
  }
  bindUniformBlock(shaderProgramUid, blockName, blockIndex) {
    const gl = this.XD.getRawContextAsWebGL2();
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    const shaderProgram = this.getWebGLResource(shaderProgramUid);
    const block = gl.getUniformBlockIndex(shaderProgram, blockName);
    gl.uniformBlockBinding(shaderProgram, block, blockIndex);
  }
  bindUniformBufferBase(blockIndex, uboUid) {
    const gl = this.XD.getRawContextAsWebGL2();
    if (gl == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    const ubo = this.getWebGLResource(uboUid);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, blockIndex, ubo);
  }
  deleteUniformBuffer(uboUid) {
    const gl = this.XD.getRawContext();
    if (gl == null) {
      new Error("No WebGLRenderingContext set as Default.");
    }
    const ubo = this.getWebGLResource(uboUid);
    this.ZD.delete(uboUid);
    gl.deleteBuffer(ubo);
  }
  setupUniformBufferDataArea(typedArray) {
    const gl = this.XD.getRawContextAsWebGL2();
    if (gl == null) {
      new Error("No WebGLRenderingContext set as Default.");
    }
    const ubo = gl.createBuffer();
    const resourceHandle = this.YD(ubo);
    const maxConventionBlocks = this.XD.getMaxConventionUniformBlocks();
    const alignedMaxUniformBlockSize = this.XD.getAlignedMaxUniformBlockSize();
    const realSize = alignedMaxUniformBlockSize * maxConventionBlocks;
    const array = new Float32Array(realSize / 4);
    if (Is.exist(typedArray)) {
      array.set(typedArray.subarray(0, array.length));
    }
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferData(gl.UNIFORM_BUFFER, array, gl.DYNAMIC_DRAW, 0, 0);
    for (let i = 0; i < maxConventionBlocks; i++) {
      gl.bindBufferRange(gl.UNIFORM_BUFFER, i, ubo, alignedMaxUniformBlockSize * i, alignedMaxUniformBlockSize);
    }
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    return resourceHandle;
  }
  setUniformBlockBindingForMorphOffsetsAndWeights(shaderProgramUid, morphOffsetsUBOUid, morphWeightsUBOUid) {
    const gl = this.XD.getRawContextAsWebGL2();
    const shaderProgram = this.getWebGLResource(shaderProgramUid);
    const morphOffsetsUBO = this.getWebGLResource(morphOffsetsUBOUid);
    const morphWeightsUBO = this.getWebGLResource(morphWeightsUBOUid);
    const blockOfOffsets = gl.getUniformBlockIndex(shaderProgram, "UniformMorphOffsets");
    const blockOfWeights = gl.getUniformBlockIndex(shaderProgram, "UniformMorphWeights");
    gl.uniformBlockBinding(shaderProgram, blockOfOffsets, 0);
    gl.uniformBlockBinding(shaderProgram, blockOfWeights, 1);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, morphOffsetsUBO);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, morphWeightsUBO);
  }
  setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(morphOffsetsUBOUid, morphWeightsUBOUid) {
    const gl = this.XD.getRawContextAsWebGL2();
    const morphOffsetsUBO = this.getWebGLResource(morphOffsetsUBOUid);
    const morphWeightsUBO = this.getWebGLResource(morphWeightsUBOUid);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, morphOffsetsUBO);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, morphWeightsUBO);
  }
  getGlslRenderTargetBeginString(renderTargetNumber) {
    let text = "";
    for (let i = 0; i < renderTargetNumber; i++) {
      text += `layout(location = ${i}) out vec4 rt${i};`;
    }
    return text;
  }
  getGlslDataUBODefinitionString() {
    let text = "";
    const maxConventionblocks = this.XD.getMaxConventionUniformBlocks();
    const alignedMaxUniformBlockSize = this.XD.getAlignedMaxUniformBlockSize();
    for (let i = 0; i < maxConventionblocks; i++) {
      text += `
layout (std140) uniform Vec4Block${i} {
  vec4 vec4Block${i}[${alignedMaxUniformBlockSize / 4 / 4}];
};
`;
    }
    text += `
vec4 fetchVec4FromVec4Block(int vec4Idx) {
  int vec4IdxForEachBlock = vec4Idx % dataUBOVec4Size;
  if (vec4Idx < dataUBOVec4Size) {
    return vec4Block0[vec4IdxForEachBlock];
  }`;
    for (let i = 1; i < maxConventionblocks; i++) {
      text += `
 else if (vec4Idx < dataUBOVec4Size * ${i + 1}) {
    return vec4Block${i}[vec4IdxForEachBlock];
}`;
    }
    text += "}\n";
    return text;
  }
  getGlslDataUBOVec4SizeString() {
    const alignedMaxUniformBlockSize = this.XD.getAlignedMaxUniformBlockSize();
    return `const int dataUBOVec4Size = ${alignedMaxUniformBlockSize / 4 / 4};`;
  }
  createMultiviewFramebuffer(width, height, samples) {
    if (Is.not.exist(this.XD.webgl2ExtMLTVIEW)) {
      return [-1, -1];
    }
    const gl = this.XD.getRawContextAsWebGL2();
    const framebuffer = gl.createFramebuffer();
    const framebufferHandle = this.YD(framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, framebuffer);
    const colorTexture = gl.createTexture();
    const colorTextureHandle = this.YD(colorTexture);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, colorTexture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, width, height, 2);
    if (!this.XD.webgl2ExtMLTVIEW.is_multisample)
      this.XD.webgl2ExtMLTVIEW.framebufferTextureMultiviewOVR(
        gl.DRAW_FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        colorTexture,
        0,
        0,
        2
      );
    else
      this.XD.webgl2ExtMLTVIEW.framebufferTextureMultisampleMultiviewOVR(
        gl.DRAW_FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        colorTexture,
        0,
        samples,
        0,
        2
      );
    const depthStencilTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, depthStencilTex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH32F_STENCIL8, width, height, 2);
    if (!this.XD.webgl2ExtMLTVIEW.is_multisample)
      this.XD.webgl2ExtMLTVIEW.framebufferTextureMultiviewOVR(
        gl.DRAW_FRAMEBUFFER,
        gl.DEPTH_STENCIL_ATTACHMENT,
        depthStencilTex,
        0,
        0,
        2
      );
    else
      this.XD.webgl2ExtMLTVIEW.framebufferTextureMultisampleMultiviewOVR(
        gl.DRAW_FRAMEBUFFER,
        gl.DEPTH_STENCIL_ATTACHMENT,
        depthStencilTex,
        0,
        samples,
        0,
        2
      );
    return [framebufferHandle, colorTextureHandle];
  }
  createTransformFeedback() {
    const gl = this.XD.getRawContextAsWebGL2();
    const transformFeedback = gl.createTransformFeedback();
    const resourceHandle = this.YD(transformFeedback);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, transformFeedback);
    return resourceHandle;
  }
  deleteTransformFeedback(transformFeedbackUid) {
    const gl = this.XD.getRawContextAsWebGL2();
    const transformFeedback = this.getWebGLResource(transformFeedbackUid);
    gl.deleteTransformFeedback(transformFeedback);
    this.ZD.delete(transformFeedbackUid);
  }
  setViewport(engine, viewport) {
    var _a, _b;
    if (viewport) {
      (_a = this.XD) == null ? void 0 : _a.setViewportAsVector4(viewport);
      engine.engineState.viewportAspectRatio = (viewport.z - viewport.x) / (viewport.w - viewport.y);
    } else {
      (_b = this.XD) == null ? void 0 : _b.setViewport(0, 0, this.XD.width, this.XD.height);
      engine.engineState.viewportAspectRatio = this.XD.width / this.XD.height;
    }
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
    var _a;
    const gl = this.XD.getRawContextAsWebGL2();
    const rect = renderPass == null ? void 0 : renderPass.getScissorRect();
    if (rect == null) {
      gl.disable(gl.SCISSOR_TEST);
      return;
    }
    const framebuffer = renderPass.getFramebuffer();
    const targetHeight = (_a = framebuffer == null ? void 0 : framebuffer.height) != null ? _a : this.XD.canvas.height;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(rect.x, targetHeight - (rect.y + rect.height), rect.width, rect.height);
  }
  clearFrameBuffer(engine, renderPass, _ = 0) {
    var _a, _b;
    const gl = this.XD.getRawContext();
    const isCanvasTarget = renderPass.getFramebuffer() == null && !(((_a = engine._webXRSystemIfEnabled) == null ? void 0 : _a.isWebXRMode) && renderPass.isOutputForVr) && !((_b = engine._webARSystemIfEnabled) == null ? void 0 : _b.isWebARMode);
    let bufferBit = 0;
    if (renderPass.toClearColorBuffer) {
      gl.clearColor(renderPass.clearColor.x, renderPass.clearColor.y, renderPass.clearColor.z, renderPass.clearColor.w);
      bufferBit |= gl.COLOR_BUFFER_BIT;
    }
    if (renderPass.toClearDepthBuffer && !(isCanvasTarget && !this.nE().depth)) {
      gl.clearDepth(renderPass.clearDepth);
      bufferBit |= gl.DEPTH_BUFFER_BIT;
    }
    if (renderPass.toClearStencilBuffer && !(isCanvasTarget && !this.nE().stencil)) {
      gl.clearStencil(renderPass.clearStencil);
      bufferBit |= gl.STENCIL_BUFFER_BIT;
    }
    if (bufferBit !== 0) {
      gl.clear(bufferBit);
    }
  }
  /**
   * Whether the canvas (default framebuffer) has a depth / stencil buffer. Cached because
   * getContextAttributes() allocates a new object on every call. While the context is lost the
   * attributes are unknown, so both are reported as present and nothing is skipped.
   */
  nE() {
    const glw = this.XD;
    let attributes = this.kE;
    if (attributes == null || this.lE !== glw) {
      const contextAttributes = glw.getRawContext().getContextAttributes();
      if (contextAttributes == null) {
        return { depth: true, stencil: true };
      }
      attributes = { depth: contextAttributes.depth !== false, stencil: contextAttributes.stencil === true };
      this.kE = attributes;
      this.lE = glw;
    }
    return attributes;
  }
  deleteVertexDataResources(vertexHandles) {
    const gl = this.XD.getRawContext();
    const iboHandle = vertexHandles.iboHandle;
    if (iboHandle) {
      const ibo = this.getWebGLResource(iboHandle);
      gl.deleteBuffer(ibo);
      this.ZD.delete(iboHandle);
    }
    const vboHandles = vertexHandles.vboHandles;
    for (const vboHandle of vboHandles) {
      const vbo = this.getWebGLResource(vboHandle);
      gl.deleteBuffer(vbo);
      this.ZD.delete(vboHandle);
    }
    const vaoHandle = vertexHandles.vaoHandle;
    const vao = this.getWebGLResource(vaoHandle);
    this.XD.deleteVertexArray(vao);
    this.ZD.delete(vaoHandle);
  }
  deleteVertexArray(vaoHandle) {
    const vao = this.getWebGLResource(vaoHandle);
    this.XD.deleteVertexArray(vao);
    this.ZD.delete(vaoHandle);
  }
  deleteVertexBuffer(vboUid) {
    const gl = this.XD.getRawContext();
    const vbo = this.getWebGLResource(vboUid);
    gl.deleteBuffer(vbo);
    this.ZD.delete(vboUid);
  }
  resizeCanvas(width, height) {
    this.XD.width = width;
    this.XD.height = height;
    this.XD.canvas.width = width;
    this.XD.canvas.height = height;
    this.XD.setViewportAsVector4(Vector4.fromCopyArray([0, 0, width, height]));
  }
  getCanvasSize() {
    return [this.XD.canvas.width, this.XD.canvas.height];
  }
  switchDepthTest(flag) {
    const gl = this.XD.getRawContext();
    if (flag) {
      gl.enable(gl.DEPTH_TEST);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }
  }
  rebuildProgramBySpector(engine, updatedVertexSourceCode, updatedFragmentSourceCode, onCompiled, onError) {
    const material = this._material.deref();
    if (Is.not.exist(material)) {
      const warn = "Material Not found";
      Logger.default.warn(warn);
      onError(warn);
      return false;
    }
    const processApproach = engine.engineState.currentProcessApproach;
    const renderingStrategy = getRenderingStrategy(this._engine, processApproach);
    const modifiedVertexSourceCode = updatedVertexSourceCode.replace(/! =/g, "!=");
    const modifiedPixelSourceCode = updatedFragmentSourceCode.replace(/! =/g, "!=");
    const programUid = renderingStrategy._reSetupShaderForMaterialBySpector(
      material,
      this._primitive.deref(),
      {
        vertex: modifiedVertexSourceCode,
        pixel: modifiedPixelSourceCode
      },
      onError
    );
    if (programUid < 0) {
      return false;
    }
    const webglResourceRepository = this._engine.webglResourceRepository;
    const program = webglResourceRepository.getWebGLResource(programUid);
    if (programUid > 0) {
      onCompiled(program);
    }
    return true;
  }
  getPixelDataFromTexture(texUid, x, y, width, height) {
    const gl = this.XD.getRawContext();
    const pixels = new Uint8Array((width - x) * (height - y) * 4);
    const texture = this.getWebGLResource(texUid);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    return pixels;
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
    return this.getPixelDataFromTexture(texUid, x, y, width, height);
  }
  getCurrentTexture2DBindingsForEffekseer() {
    const gl = this.XD.getRawContextAsWebGL2();
    const maxTextureUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
    const textureBindings = [];
    for (let i = 0; i < maxTextureUnits; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      const texture2D = gl.getParameter(gl.TEXTURE_BINDING_2D);
      const sampler = gl.getParameter(gl.SAMPLER_BINDING);
      textureBindings.push({
        texture2D,
        sampler
      });
    }
    const currentActiveTexture = gl.getParameter(gl.ACTIVE_TEXTURE);
    const vertexArray = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const arrayBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    const elementArrayBuffer = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING);
    const currentProgram = gl.getParameter(gl.CURRENT_PROGRAM);
    return {
      textureBindings,
      activeTexture: currentActiveTexture,
      vertexArray,
      arrayBuffer,
      elementArrayBuffer,
      currentProgram
    };
  }
  restoreTexture2DBindingsForEffekseer({
    textureBindings,
    activeTexture,
    vertexArray,
    arrayBuffer,
    elementArrayBuffer,
    currentProgram
  }) {
    const gl = this.XD.getRawContextAsWebGL2();
    for (let i = 0; i < textureBindings.length; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, textureBindings[i].texture2D);
      gl.bindSampler(i, textureBindings[i].sampler);
    }
    gl.activeTexture(activeTexture);
    gl.bindVertexArray(vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, arrayBuffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elementArrayBuffer);
    gl.useProgram(currentProgram);
    gl.uE = true;
  }
  setWebGLStateToDefaultForEffekseer() {
  }
  setWebGLStateToDefault() {
    const gl = this.XD.getRawContextAsWebGL2();
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    gl.bindBuffer(gl.COPY_READ_BUFFER, null);
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.useProgram(null);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clearStencil(0);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.depthRange(0, 1);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.DITHER);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.disable(gl.SAMPLE_COVERAGE);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.frontFace(gl.CCW);
    gl.cullFace(gl.BACK);
    gl.blendColor(0, 0, 0, 0);
    gl.blendEquationSeparate(gl.FUNC_ADD, gl.FUNC_ADD);
    gl.blendFuncSeparate(gl.ONE, gl.ZERO, gl.ONE, gl.ZERO);
    gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.KEEP);
    gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.KEEP);
    gl.stencilFuncSeparate(gl.FRONT, gl.ALWAYS, 0, 4294967295);
    gl.stencilFuncSeparate(gl.BACK, gl.ALWAYS, 0, 4294967295);
    gl.stencilMaskSeparate(gl.FRONT, 4294967295);
    gl.stencilMaskSeparate(gl.BACK, 4294967295);
    gl.colorMask(true, true, true, true);
    gl.polygonOffset(0, 0);
    gl.sampleCoverage(1, false);
    const canvas = this.XD.canvas;
    const maxTextureUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
    gl.scissor(0, 0, canvas.width, canvas.height);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.lineWidth(1);
    for (let i = 0; i < maxTextureUnits; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
      gl.bindTexture(gl.TEXTURE_3D, null);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      gl.bindSampler(i, null);
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  restoreWebGLStates(webGLStates) {
    const gl = this.XD.getRawContextAsWebGL2();
    if (webGLStates.depthTest) {
      gl.enable(gl.DEPTH_TEST);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }
    if (webGLStates.stencilTest) {
      gl.enable(gl.STENCIL_TEST);
    } else {
      gl.disable(gl.STENCIL_TEST);
    }
    if (webGLStates.blend) {
      gl.enable(gl.BLEND);
    } else {
      gl.disable(gl.BLEND);
    }
    if (webGLStates.dither) {
      gl.enable(gl.DITHER);
    } else {
      gl.disable(gl.DITHER);
    }
    if (webGLStates.scissorTest) {
      gl.enable(gl.SCISSOR_TEST);
    } else {
      gl.disable(gl.SCISSOR_TEST);
    }
    if (webGLStates.polygonOffsetFill) {
      gl.enable(gl.POLYGON_OFFSET_FILL);
    } else {
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    if (webGLStates.sampleCoverage) {
      gl.enable(gl.SAMPLE_COVERAGE);
    } else {
      gl.disable(gl.SAMPLE_COVERAGE);
    }
    if (webGLStates.sampleAlphaToCoverage) {
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    } else {
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    if (webGLStates.cullFace) {
      gl.enable(gl.CULL_FACE);
    } else {
      gl.disable(gl.CULL_FACE);
    }
    if (webGLStates.rasterizerDiscard) {
      gl.enable(gl.RASTERIZER_DISCARD);
    } else {
      gl.disable(gl.RASTERIZER_DISCARD);
    }
    gl.depthFunc(webGLStates.depthFunc);
    gl.depthMask(webGLStates.depthWriteMask);
    gl.clearDepth(webGLStates.depthClearValue);
    gl.depthRange(webGLStates.depthRange[0], webGLStates.depthRange[1]);
    gl.stencilFuncSeparate(gl.FRONT, webGLStates.stencilFunc, webGLStates.stencilRef, webGLStates.stencilValueMask);
    gl.stencilFuncSeparate(
      gl.BACK,
      webGLStates.stencilBackFunc,
      webGLStates.stencilBackRef,
      webGLStates.stencilBackValueMask
    );
    gl.stencilOpSeparate(
      gl.FRONT,
      webGLStates.stencilFail,
      webGLStates.stencilPassDepthFail,
      webGLStates.stencilPassDepthPass
    );
    gl.stencilOpSeparate(
      gl.BACK,
      webGLStates.stencilBackFail,
      webGLStates.stencilBackPassDepthFail,
      webGLStates.stencilBackPassDepthPass
    );
    gl.stencilMaskSeparate(gl.FRONT, webGLStates.stencilWriteMask);
    gl.stencilMaskSeparate(gl.BACK, webGLStates.stencilBackWriteMask);
    gl.clearStencil(webGLStates.stencilClearValue);
    gl.blendFuncSeparate(
      webGLStates.blendSrcRgb,
      webGLStates.blendDstRgb,
      webGLStates.blendSrcAlpha,
      webGLStates.blendDstAlpha
    );
    gl.blendEquationSeparate(webGLStates.blendEquationRgb, webGLStates.blendEquationAlpha);
    gl.blendColor(
      webGLStates.blendColor[0],
      webGLStates.blendColor[1],
      webGLStates.blendColor[2],
      webGLStates.blendColor[3]
    );
    gl.clearColor(
      webGLStates.colorClearValue[0],
      webGLStates.colorClearValue[1],
      webGLStates.colorClearValue[2],
      webGLStates.colorClearValue[3]
    );
    gl.colorMask(
      webGLStates.colorWriteMask[0],
      webGLStates.colorWriteMask[1],
      webGLStates.colorWriteMask[2],
      webGLStates.colorWriteMask[3]
    );
    gl.cullFace(webGLStates.cullFaceMode);
    gl.frontFace(webGLStates.frontFace);
    gl.polygonOffset(webGLStates.polygonOffsetFactor, webGLStates.polygonOffsetUnits);
    gl.sampleCoverage(webGLStates.sampleCoverageValue, webGLStates.sampleCoverageInvert);
    gl.scissor(
      webGLStates.scissorBox[0],
      webGLStates.scissorBox[1],
      webGLStates.scissorBox[2],
      webGLStates.scissorBox[3]
    );
    gl.viewport(webGLStates.viewport[0], webGLStates.viewport[1], webGLStates.viewport[2], webGLStates.viewport[3]);
    gl.lineWidth(webGLStates.lineWidth);
    for (let i = 0; i < webGLStates.textureBindings.length; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      const binding = webGLStates.textureBindings[i];
      gl.bindTexture(gl.TEXTURE_2D, binding.texture2D);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, binding.textureCubeMap);
      gl.bindTexture(gl.TEXTURE_3D, binding.texture3D);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, binding.texture2DArray);
      gl.bindSampler(i, binding.sampler);
    }
    gl.activeTexture(webGLStates.activeTexture);
    gl.bindBuffer(gl.ARRAY_BUFFER, webGLStates.arrayBufferBinding);
    gl.bindBuffer(gl.UNIFORM_BUFFER, webGLStates.uniformBufferBinding);
    gl.bindBuffer(gl.COPY_READ_BUFFER, webGLStates.copyReadBufferBinding);
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, webGLStates.copyWriteBufferBinding);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, webGLStates.pixelPackBufferBinding);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, webGLStates.pixelUnpackBufferBinding);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, webGLStates.transformFeedbackBinding);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, webGLStates.readFramebufferBinding);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, webGLStates.drawFramebufferBinding);
    gl.bindRenderbuffer(gl.RENDERBUFFER, webGLStates.renderbufferBinding);
    gl.bindVertexArray(webGLStates.vertexArrayBinding);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, webGLStates.elementArrayBufferBinding);
    gl.useProgram(webGLStates.currentProgram);
  }
  getCurrentWebGLStates() {
    const gl = this.XD.getRawContextAsWebGL2();
    const depthTest = gl.isEnabled(gl.DEPTH_TEST);
    const stencilTest = gl.isEnabled(gl.STENCIL_TEST);
    const blend = gl.isEnabled(gl.BLEND);
    const dither = gl.isEnabled(gl.DITHER);
    const scissorTest = gl.isEnabled(gl.SCISSOR_TEST);
    const polygonOffsetFill = gl.isEnabled(gl.POLYGON_OFFSET_FILL);
    const sampleCoverage = gl.isEnabled(gl.SAMPLE_COVERAGE);
    const sampleAlphaToCoverage = gl.isEnabled(gl.SAMPLE_ALPHA_TO_COVERAGE);
    const cullFace = gl.isEnabled(gl.CULL_FACE);
    const rasterizerDiscard = gl.isEnabled(gl.RASTERIZER_DISCARD);
    const depthFunc = gl.getParameter(gl.DEPTH_FUNC);
    const depthWriteMask = gl.getParameter(gl.DEPTH_WRITEMASK);
    const depthClearValue = gl.getParameter(gl.DEPTH_CLEAR_VALUE);
    const depthRange = gl.getParameter(gl.DEPTH_RANGE);
    const depthRangeTuple = [depthRange[0], depthRange[1]];
    const stencilFunc = gl.getParameter(gl.STENCIL_FUNC);
    const stencilValueMask = gl.getParameter(gl.STENCIL_VALUE_MASK);
    const stencilRef = gl.getParameter(gl.STENCIL_REF);
    const stencilBackFunc = gl.getParameter(gl.STENCIL_BACK_FUNC);
    const stencilBackValueMask = gl.getParameter(gl.STENCIL_BACK_VALUE_MASK);
    const stencilBackRef = gl.getParameter(gl.STENCIL_BACK_REF);
    const stencilFail = gl.getParameter(gl.STENCIL_FAIL);
    const stencilPassDepthFail = gl.getParameter(gl.STENCIL_PASS_DEPTH_FAIL);
    const stencilPassDepthPass = gl.getParameter(gl.STENCIL_PASS_DEPTH_PASS);
    const stencilBackFail = gl.getParameter(gl.STENCIL_BACK_FAIL);
    const stencilBackPassDepthFail = gl.getParameter(gl.STENCIL_BACK_PASS_DEPTH_FAIL);
    const stencilBackPassDepthPass = gl.getParameter(gl.STENCIL_BACK_PASS_DEPTH_PASS);
    const stencilWriteMask = gl.getParameter(gl.STENCIL_WRITEMASK);
    const stencilBackWriteMask = gl.getParameter(gl.STENCIL_BACK_WRITEMASK);
    const stencilClearValue = gl.getParameter(gl.STENCIL_CLEAR_VALUE);
    const blendSrcRgb = gl.getParameter(gl.BLEND_SRC_RGB);
    const blendDstRgb = gl.getParameter(gl.BLEND_DST_RGB);
    const blendSrcAlpha = gl.getParameter(gl.BLEND_SRC_ALPHA);
    const blendDstAlpha = gl.getParameter(gl.BLEND_DST_ALPHA);
    const blendEquationRgb = gl.getParameter(gl.BLEND_EQUATION_RGB);
    const blendEquationAlpha = gl.getParameter(gl.BLEND_EQUATION_ALPHA);
    const blendColor = gl.getParameter(gl.BLEND_COLOR);
    const blendColorTuple = [
      blendColor[0],
      blendColor[1],
      blendColor[2],
      blendColor[3]
    ];
    const colorClearValue = gl.getParameter(gl.COLOR_CLEAR_VALUE);
    const colorClearValueTuple = [
      colorClearValue[0],
      colorClearValue[1],
      colorClearValue[2],
      colorClearValue[3]
    ];
    const colorWriteMask = gl.getParameter(gl.COLOR_WRITEMASK);
    const colorWriteMaskTuple = [
      colorWriteMask[0],
      colorWriteMask[1],
      colorWriteMask[2],
      colorWriteMask[3]
    ];
    const cullFaceMode = gl.getParameter(gl.CULL_FACE_MODE);
    const frontFace = gl.getParameter(gl.FRONT_FACE);
    const polygonOffsetFactor = gl.getParameter(gl.POLYGON_OFFSET_FACTOR);
    const polygonOffsetUnits = gl.getParameter(gl.POLYGON_OFFSET_UNITS);
    const sampleCoverageValue = gl.getParameter(gl.SAMPLE_COVERAGE_VALUE);
    const sampleCoverageInvert = gl.getParameter(gl.SAMPLE_COVERAGE_INVERT);
    const scissorBox = gl.getParameter(gl.SCISSOR_BOX);
    const scissorBoxTuple = [
      scissorBox[0],
      scissorBox[1],
      scissorBox[2],
      scissorBox[3]
    ];
    const viewport = gl.getParameter(gl.VIEWPORT);
    const viewportTuple = [viewport[0], viewport[1], viewport[2], viewport[3]];
    const lineWidth = gl.getParameter(gl.LINE_WIDTH);
    const maxTextureUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
    const textureBindings = [];
    const currentActiveTexture = gl.getParameter(gl.ACTIVE_TEXTURE);
    const activeTexture = currentActiveTexture;
    for (let i = 0; i < maxTextureUnits; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      const texture2D = gl.getParameter(gl.TEXTURE_BINDING_2D);
      const textureCubeMap = gl.getParameter(gl.TEXTURE_BINDING_CUBE_MAP);
      const texture3D = gl.getParameter(gl.TEXTURE_BINDING_3D);
      const texture2DArray = gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY);
      const sampler = gl.getParameter(gl.SAMPLER_BINDING);
      textureBindings.push({
        texture2D,
        textureCubeMap,
        texture3D,
        texture2DArray,
        sampler
      });
    }
    gl.activeTexture(currentActiveTexture);
    const arrayBufferBinding = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    const elementArrayBufferBinding = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING);
    const uniformBufferBinding = gl.getParameter(gl.UNIFORM_BUFFER_BINDING);
    const transformFeedbackBinding = gl.getParameter(gl.TRANSFORM_FEEDBACK_BINDING);
    const copyReadBufferBinding = gl.getParameter(gl.COPY_READ_BUFFER_BINDING);
    const copyWriteBufferBinding = gl.getParameter(gl.COPY_WRITE_BUFFER_BINDING);
    const pixelPackBufferBinding = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
    const pixelUnpackBufferBinding = gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
    const readFramebufferBinding = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    const drawFramebufferBinding = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
    const renderbufferBinding = gl.getParameter(gl.RENDERBUFFER_BINDING);
    const vertexArrayBinding = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const currentProgram = gl.getParameter(gl.CURRENT_PROGRAM);
    return {
      // Enabled states
      depthTest,
      stencilTest,
      blend,
      dither,
      scissorTest,
      polygonOffsetFill,
      sampleCoverage,
      sampleAlphaToCoverage,
      cullFace,
      rasterizerDiscard,
      // Depth states
      depthFunc,
      depthWriteMask,
      depthClearValue,
      depthRange: depthRangeTuple,
      // Stencil states
      stencilFunc,
      stencilValueMask,
      stencilRef,
      stencilBackFunc,
      stencilBackValueMask,
      stencilBackRef,
      stencilFail,
      stencilPassDepthFail,
      stencilPassDepthPass,
      stencilBackFail,
      stencilBackPassDepthFail,
      stencilBackPassDepthPass,
      stencilWriteMask,
      stencilBackWriteMask,
      stencilClearValue,
      // Blend states
      blendSrcRgb,
      blendDstRgb,
      blendSrcAlpha,
      blendDstAlpha,
      blendEquationRgb,
      blendEquationAlpha,
      blendColor: blendColorTuple,
      // Color states
      colorClearValue: colorClearValueTuple,
      colorWriteMask: colorWriteMaskTuple,
      // Cull states
      cullFaceMode,
      frontFace,
      // Polygon offset states
      polygonOffsetFactor,
      polygonOffsetUnits,
      // Sample coverage states
      sampleCoverageValue,
      sampleCoverageInvert,
      // Scissor states
      scissorBox: scissorBoxTuple,
      // Viewport states
      viewport: viewportTuple,
      // Line width
      lineWidth,
      // Binding states
      activeTexture,
      textureBindings,
      arrayBufferBinding,
      elementArrayBufferBinding,
      uniformBufferBinding,
      transformFeedbackBinding,
      copyReadBufferBinding,
      copyWriteBufferBinding,
      pixelPackBufferBinding,
      pixelUnpackBufferBinding,
      readFramebufferBinding,
      drawFramebufferBinding,
      renderbufferBinding,
      vertexArrayBinding,
      currentProgram
    };
  }
  unbindTextureSamplers() {
    const gl = this.XD.getRawContextAsWebGL2();
    const maxTextureUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
    for (let i = 0; i < maxTextureUnits; i++) {
      gl.bindSampler(i, null);
    }
  }
  isSupportMultiViewVRRendering(engine) {
    if (engine.engineState.currentProcessApproach === ProcessApproach.WebGL2) {
      return this.XD.isMultiview(engine.config);
    }
    return false;
  }
  blitToTexture2dFromTexture2dArray(srcTextureUid, dstFboUid, dstWidth, dstHeight) {
    const gl = this.XD.getRawContextAsWebGL2();
    const srcTexture = this.getWebGLResource(srcTextureUid);
    const dstFbo = this.getWebGLResource(dstFboUid);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dstFbo);
    const webStereoUtil = WebGLStereoUtil.getInstance(gl);
    webStereoUtil.blit(srcTexture, 0, 0, 1, 1, dstWidth, dstHeight);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  blitToTexture2dFromTexture2dArrayFake(srcTextureUid, dstFboUid, dstWidth, dstHeight) {
    const gl = this.XD.getRawContextAsWebGL2();
    const srcTexture = this.getWebGLResource(srcTextureUid);
    const dstFbo = this.getWebGLResource(dstFboUid);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dstFbo);
    const webStereoUtil = WebGLStereoUtil.getInstance(gl);
    webStereoUtil.blitFake(srcTexture, 0, 0, 1, 1, dstWidth, dstHeight);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  blitToTexture2dFromTexture2dArray2(srcTextureUid, dstTextureUid, dstWidth, dstHeight) {
    const gl = this.XD.getRawContextAsWebGL2();
    const srcTexture = this.getWebGLResource(srcTextureUid);
    const dstTexture = this.getWebGLResource(dstTextureUid);
    const webStereoUtil = WebGLStereoUtil.getInstance(gl);
    webStereoUtil.blit2(srcTexture, dstTexture, dstWidth, dstHeight);
  }
};
export {
  WebGLResourceRepository
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMUmVzb3VyY2VSZXBvc2l0b3J5LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgSERSSW1hZ2UgZnJvbSAnLi4vLi4vdmVuZG9yL2hkcnBuZy5qcyc7XG5pbXBvcnQgdHlwZSB7IENvbmZpZyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29yZS9Db25maWcnO1xuaW1wb3J0IHsgQmFzaXNDb21wcmVzc2lvblR5cGUsIHR5cGUgQmFzaXNDb21wcmVzc2lvblR5cGVFbnVtIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9CYXNpc0NvbXByZXNzaW9uVHlwZSc7XG5pbXBvcnQgdHlwZSB7IENvbXBvbmVudFR5cGVFbnVtIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHR5cGUgeyBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgeyBIZHJpRm9ybWF0LCB0eXBlIEhkcmlGb3JtYXRFbnVtIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9IZHJpRm9ybWF0JztcbmltcG9ydCB7IFBpeGVsRm9ybWF0LCB0eXBlIFBpeGVsRm9ybWF0RW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUGl4ZWxGb3JtYXQnO1xuaW1wb3J0IHsgUHJvY2Vzc0FwcHJvYWNoIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Qcm9jZXNzQXBwcm9hY2gnO1xuaW1wb3J0IHsgUmVuZGVyQnVmZmVyVGFyZ2V0IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCdWZmZXJUYXJnZXQnO1xuaW1wb3J0IHR5cGUgeyBTaGFkZXJTZW1hbnRpY3NJbmZvIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3NJbmZvJztcbmltcG9ydCB7IFRleHR1cmVGb3JtYXQsIHR5cGUgVGV4dHVyZUZvcm1hdEVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1RleHR1cmVGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciwgdHlwZSBUZXh0dXJlUGFyYW1ldGVyRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgeyBWZXJ0ZXhBdHRyaWJ1dGUsIHR5cGUgVmVydGV4QXR0cmlidXRlRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgTWF0aFV0aWwgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21hdGgvTWF0aFV0aWwnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWF0aC9WZWN0b3I0JztcbmltcG9ydCB0eXBlIHsgQWNjZXNzb3IgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21lbW9yeS9BY2Nlc3Nvcic7XG5pbXBvcnQgeyBEYXRhVXRpbCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWlzYy9EYXRhVXRpbCc7XG5pbXBvcnQgeyBJcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWlzYy9Jcyc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IE1pc2NVdGlsIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9taXNjL01pc2NVdGlsJztcbmltcG9ydCB7XG4gIENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LFxuICB0eXBlIERpcmVjdFRleHR1cmVEYXRhLFxuICB0eXBlIElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSxcbiAgdHlwZSBJbWFnZUJpdG1hcERhdGEsXG59IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBGcmFtZUJ1ZmZlciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvRnJhbWVCdWZmZXInO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lLmpzJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9BYnN0cmFjdFRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBDdWJlVGV4dHVyZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvQ3ViZVRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBJUmVuZGVyYWJsZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvSVJlbmRlcmFibGUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJCdWZmZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3RleHR1cmVzL1JlbmRlckJ1ZmZlcic7XG5pbXBvcnQgeyBSZW5kZXJUYXJnZXRUZXh0dXJlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9SZW5kZXJUYXJnZXRUZXh0dXJlJztcbmltcG9ydCB7IFJlbmRlclRhcmdldFRleHR1cmUyREFycmF5IH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9SZW5kZXJUYXJnZXRUZXh0dXJlMkRBcnJheSc7XG5pbXBvcnQgeyBTYW1wbGVyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB0eXBlIHsgQmFzaXNGaWxlIH0gZnJvbSAnLi4vdHlwZXMvQmFzaXNUZXh0dXJlJztcbmltcG9ydCB0eXBlIHtcbiAgQXJyYXlUeXBlLFxuICBCeXRlLFxuICBDR0FQSVJlc291cmNlSGFuZGxlLFxuICBDb3VudCxcbiAgSW5kZXgsXG4gIE9mZnNldCxcbiAgU2l6ZSxcbiAgVHlwZWRBcnJheSxcbiAgV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgV2ViR1BVUmVzb3VyY2VIYW5kbGUsXG59IGZyb20gJy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IEdMX1RFWFRVUkVfMkQgfSBmcm9tICcuLi90eXBlcy9XZWJHTENvbnN0YW50cyc7XG5pbXBvcnQgZ2V0UmVuZGVyaW5nU3RyYXRlZ3kgZnJvbSAnLi9nZXRSZW5kZXJpbmdTdHJhdGVneSc7XG5pbXBvcnQgeyBJbnN0YW5jZVNpZFRhYmxlIH0gZnJvbSAnLi9JbnN0YW5jZVNpZFRhYmxlJztcbmltcG9ydCB0eXBlIHsgTXVsdGlEcmF3R3JvdXAgfSBmcm9tICcuL011bHRpRHJhdyc7XG5pbXBvcnQgeyBNdWx0aURyYXdSZXBvc2l0b3J5IH0gZnJvbSAnLi9NdWx0aURyYXdSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgQXR0cmlidXRlTmFtZXMgfSBmcm9tICcuL3R5cGVzJztcbmltcG9ydCB7IFdlYkdMQ29udGV4dFdyYXBwZXIgfSBmcm9tICcuL1dlYkdMQ29udGV4dFdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBSbldlYkdMUHJvZ3JhbSwgUm5XZWJHTFRleHR1cmUgfSBmcm9tICcuL1dlYkdMRXh0ZW5kZWRUeXBlcyc7XG5pbXBvcnQgeyBXZWJHTEV4dGVuc2lvbiB9IGZyb20gJy4vV2ViR0xFeHRlbnNpb24nO1xuaW1wb3J0IHsgV2ViR0xTdGVyZW9VdGlsIH0gZnJvbSAnLi9XZWJHTFN0ZXJlb1V0aWwnO1xuXG5leHBvcnQgdHlwZSBWZXJ0ZXhIYW5kbGVzID0ge1xuICB2YW9IYW5kbGU6IENHQVBJUmVzb3VyY2VIYW5kbGU7XG4gIGlib0hhbmRsZT86IENHQVBJUmVzb3VyY2VIYW5kbGU7XG4gIHZib0hhbmRsZXM6IEFycmF5PENHQVBJUmVzb3VyY2VIYW5kbGU+O1xuICBhdHRyaWJ1dGVzRmxhZ3M6IEFycmF5PGJvb2xlYW4+O1xuICBzZXRDb21wbGV0ZTogYm9vbGVhbjtcbn07XG5cbmV4cG9ydCB0eXBlIFRleHR1cmVEYXRhID0ge1xuICBsZXZlbDogQ291bnQ7XG4gIHdpZHRoOiBDb3VudDtcbiAgaGVpZ2h0OiBDb3VudDtcbiAgYnVmZmVyOiBBcnJheUJ1ZmZlclZpZXc7XG59O1xuXG5leHBvcnQgdHlwZSBXZWJHTFN0YXRlcyA9IHtcbiAgLy8gRW5hYmxlZCBzdGF0ZXMgKGdsLmlzRW5hYmxlZClcbiAgZGVwdGhUZXN0OiBib29sZWFuO1xuICBzdGVuY2lsVGVzdDogYm9vbGVhbjtcbiAgYmxlbmQ6IGJvb2xlYW47XG4gIGRpdGhlcjogYm9vbGVhbjtcbiAgc2Npc3NvclRlc3Q6IGJvb2xlYW47XG4gIHBvbHlnb25PZmZzZXRGaWxsOiBib29sZWFuO1xuICBzYW1wbGVDb3ZlcmFnZTogYm9vbGVhbjtcbiAgc2FtcGxlQWxwaGFUb0NvdmVyYWdlOiBib29sZWFuO1xuICBjdWxsRmFjZTogYm9vbGVhbjtcbiAgcmFzdGVyaXplckRpc2NhcmQ6IGJvb2xlYW47XG5cbiAgLy8gRGVwdGggc3RhdGVzXG4gIGRlcHRoRnVuYzogbnVtYmVyO1xuICBkZXB0aFdyaXRlTWFzazogYm9vbGVhbjtcbiAgZGVwdGhDbGVhclZhbHVlOiBudW1iZXI7XG4gIGRlcHRoUmFuZ2U6IFtudW1iZXIsIG51bWJlcl07XG5cbiAgLy8gU3RlbmNpbCBzdGF0ZXNcbiAgc3RlbmNpbEZ1bmM6IG51bWJlcjtcbiAgc3RlbmNpbFZhbHVlTWFzazogbnVtYmVyO1xuICBzdGVuY2lsUmVmOiBudW1iZXI7XG4gIHN0ZW5jaWxCYWNrRnVuYzogbnVtYmVyO1xuICBzdGVuY2lsQmFja1ZhbHVlTWFzazogbnVtYmVyO1xuICBzdGVuY2lsQmFja1JlZjogbnVtYmVyO1xuICBzdGVuY2lsRmFpbDogbnVtYmVyO1xuICBzdGVuY2lsUGFzc0RlcHRoRmFpbDogbnVtYmVyO1xuICBzdGVuY2lsUGFzc0RlcHRoUGFzczogbnVtYmVyO1xuICBzdGVuY2lsQmFja0ZhaWw6IG51bWJlcjtcbiAgc3RlbmNpbEJhY2tQYXNzRGVwdGhGYWlsOiBudW1iZXI7XG4gIHN0ZW5jaWxCYWNrUGFzc0RlcHRoUGFzczogbnVtYmVyO1xuICBzdGVuY2lsV3JpdGVNYXNrOiBudW1iZXI7XG4gIHN0ZW5jaWxCYWNrV3JpdGVNYXNrOiBudW1iZXI7XG4gIHN0ZW5jaWxDbGVhclZhbHVlOiBudW1iZXI7XG5cbiAgLy8gQmxlbmQgc3RhdGVzXG4gIGJsZW5kU3JjUmdiOiBudW1iZXI7XG4gIGJsZW5kRHN0UmdiOiBudW1iZXI7XG4gIGJsZW5kU3JjQWxwaGE6IG51bWJlcjtcbiAgYmxlbmREc3RBbHBoYTogbnVtYmVyO1xuICBibGVuZEVxdWF0aW9uUmdiOiBudW1iZXI7XG4gIGJsZW5kRXF1YXRpb25BbHBoYTogbnVtYmVyO1xuICBibGVuZENvbG9yOiBbbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyXTtcblxuICAvLyBDb2xvciBzdGF0ZXNcbiAgY29sb3JDbGVhclZhbHVlOiBbbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyXTtcbiAgY29sb3JXcml0ZU1hc2s6IFtib29sZWFuLCBib29sZWFuLCBib29sZWFuLCBib29sZWFuXTtcblxuICAvLyBDdWxsIHN0YXRlc1xuICBjdWxsRmFjZU1vZGU6IG51bWJlcjtcbiAgZnJvbnRGYWNlOiBudW1iZXI7XG5cbiAgLy8gUG9seWdvbiBvZmZzZXQgc3RhdGVzXG4gIHBvbHlnb25PZmZzZXRGYWN0b3I6IG51bWJlcjtcbiAgcG9seWdvbk9mZnNldFVuaXRzOiBudW1iZXI7XG5cbiAgLy8gU2FtcGxlIGNvdmVyYWdlIHN0YXRlc1xuICBzYW1wbGVDb3ZlcmFnZVZhbHVlOiBudW1iZXI7XG4gIHNhbXBsZUNvdmVyYWdlSW52ZXJ0OiBib29sZWFuO1xuXG4gIC8vIFNjaXNzb3Igc3RhdGVzXG4gIHNjaXNzb3JCb3g6IFtudW1iZXIsIG51bWJlciwgbnVtYmVyLCBudW1iZXJdO1xuXG4gIC8vIFZpZXdwb3J0IHN0YXRlc1xuICB2aWV3cG9ydDogW251bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlcl07XG5cbiAgLy8gTGluZSB3aWR0aFxuICBsaW5lV2lkdGg6IG51bWJlcjtcblxuICAvLyBCaW5kaW5nIHN0YXRlc1xuICBhY3RpdmVUZXh0dXJlOiBudW1iZXI7XG4gIHRleHR1cmVCaW5kaW5nczogQXJyYXk8e1xuICAgIHRleHR1cmUyRDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICB0ZXh0dXJlQ3ViZU1hcDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICB0ZXh0dXJlM0Q6IFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgdGV4dHVyZTJEQXJyYXk6IFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgc2FtcGxlcjogV2ViR0xTYW1wbGVyIHwgbnVsbDtcbiAgfT47XG4gIGFycmF5QnVmZmVyQmluZGluZzogV2ViR0xCdWZmZXIgfCBudWxsO1xuICBlbGVtZW50QXJyYXlCdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIHVuaWZvcm1CdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIHRyYW5zZm9ybUZlZWRiYWNrQmluZGluZzogV2ViR0xUcmFuc2Zvcm1GZWVkYmFjayB8IG51bGw7XG4gIGNvcHlSZWFkQnVmZmVyQmluZGluZzogV2ViR0xCdWZmZXIgfCBudWxsO1xuICBjb3B5V3JpdGVCdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIHBpeGVsUGFja0J1ZmZlckJpbmRpbmc6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgcGl4ZWxVbnBhY2tCdWZmZXJCaW5kaW5nOiBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gIHJlYWRGcmFtZWJ1ZmZlckJpbmRpbmc6IFdlYkdMRnJhbWVidWZmZXIgfCBudWxsO1xuICBkcmF3RnJhbWVidWZmZXJCaW5kaW5nOiBXZWJHTEZyYW1lYnVmZmVyIHwgbnVsbDtcbiAgcmVuZGVyYnVmZmVyQmluZGluZzogV2ViR0xSZW5kZXJidWZmZXIgfCBudWxsO1xuICB2ZXJ0ZXhBcnJheUJpbmRpbmc6IFdlYkdMVmVydGV4QXJyYXlPYmplY3QgfCBudWxsO1xuICBjdXJyZW50UHJvZ3JhbTogV2ViR0xQcm9ncmFtIHwgbnVsbDtcbn07XG5cbmV4cG9ydCB0eXBlIFdlYkdMUmVzb3VyY2UgPVxuICB8IFdlYkdMQnVmZmVyXG4gIHwgV2ViR0xGcmFtZWJ1ZmZlclxuICB8IFdlYkdMUHJvZ3JhbVxuICB8IFdlYkdMUmVuZGVyYnVmZmVyXG4gIHwgV2ViR0xUZXh0dXJlXG4gIHwgV2ViR0xUcmFuc2Zvcm1GZWVkYmFja1xuICB8IFdlYkdMU2FtcGxlclxuICB8IFdlYkdMVmVydGV4QXJyYXlPYmplY3Q7XG5cbi8qKlxuICogQSBjb21wcmVoZW5zaXZlIHJlcG9zaXRvcnkgZm9yIG1hbmFnaW5nIFdlYkdMIHJlc291cmNlcyBpbmNsdWRpbmcgYnVmZmVycywgdGV4dHVyZXMsIHNoYWRlcnMsIGFuZCBmcmFtZWJ1ZmZlcnMuXG4gKiBUaGlzIGNsYXNzIHByb3ZpZGVzIGEgY2VudHJhbGl6ZWQgaW50ZXJmYWNlIGZvciBjcmVhdGluZywgbWFuYWdpbmcsIGFuZCBkaXNwb3Npbmcgb2YgV2ViR0wgcmVzb3VyY2VzXG4gKiB3aGlsZSBtYWludGFpbmluZyByZXNvdXJjZSBoYW5kbGVzIGZvciBlZmZpY2llbnQgbWVtb3J5IG1hbmFnZW1lbnQuXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IHJlcG9zaXRvcnkgPSBXZWJHTFJlc291cmNlUmVwb3NpdG9yeS5nZXRJbnN0YW5jZSgpO1xuICogY29uc3QgdGV4dHVyZUhhbmRsZSA9IHJlcG9zaXRvcnkuY3JlYXRlVGV4dHVyZUZyb21JbWFnZUJpdG1hcERhdGEoaW1hZ2VEYXRhLCBvcHRpb25zKTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkgZXh0ZW5kcyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSBpbXBsZW1lbnRzIElDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB7XG4gIHByaXZhdGUgX193ZWJnbENvbnRleHRzOiBNYXA8c3RyaW5nLCBXZWJHTENvbnRleHRXcmFwcGVyPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX2dsdz86IFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gIHByaXZhdGUgX19pbnN0YW5jZVNpZFRhYmxlPzogSW5zdGFuY2VTaWRUYWJsZTtcbiAgcHJpdmF0ZSBfX211bHRpRHJhd1JlcG9zaXRvcnk/OiBNdWx0aURyYXdSZXBvc2l0b3J5O1xuICAvKiogU2VlIF9fZ2V0Q2FudmFzQ29udGV4dEF0dHJpYnV0ZXMoKS4gKi9cbiAgcHJpdmF0ZSBfX2NhbnZhc0NvbnRleHRBdHRyaWJ1dGVzPzogeyBkZXB0aDogYm9vbGVhbjsgc3RlbmNpbDogYm9vbGVhbiB9O1xuICBwcml2YXRlIF9fY2FudmFzQ29udGV4dEF0dHJpYnV0ZXNPd25lcj86IFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gIHByaXZhdGUgX19yZXNvdXJjZUNvdW50ZXI6IG51bWJlciA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICBwcml2YXRlIF9fd2ViZ2xSZXNvdXJjZXM6IE1hcDxXZWJHTFJlc291cmNlSGFuZGxlLCBXZWJHTFJlc291cmNlPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX3NhbXBsZXJDbGFtcFRvRWRnZUxpbmVhclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICBwcml2YXRlIF9fc2FtcGxlckNsYW1wVG9FZGdlTmVhcmVzdFVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICBwcml2YXRlIF9fc2FtcGxlclJlcGVhdE5lYXJlc3RVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgcHJpdmF0ZSBfX3NhbXBsZXJSZXBlYXRMaW5lYXJVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgcHJpdmF0ZSBfX3NhbXBsZXJTaGFkb3dVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgcHJpdmF0ZSBfX3NhbXBsZXJSZXBlYXRUcmlMaW5lYXJVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgcHJpdmF0ZSBfX3NhbXBsZXJSZXBlYXRBbmlzb3Ryb3B5TGluZWFyVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG5cbiAgcHJpdmF0ZSBjb25zdHJ1Y3RvcigpIHtcbiAgICBzdXBlcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHTFJlc291cmNlUmVwb3NpdG9yeS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHTFJlc291cmNlUmVwb3NpdG9yeVxuICAgKi9cbiAgc3RhdGljIGluaXQoKTogV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkge1xuICAgIHJldHVybiBuZXcgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBZGRzIGFuIGV4aXN0aW5nIFdlYkdMMiBjb250ZXh0IHRvIHRoZSByZXBvc2l0b3J5LlxuICAgKlxuICAgKiBAcGFyYW0gY29uZmlnIC0gVGhlIGNvbmZpZ3VyYXRpb24gZm9yIHRoZSBXZWJHTCBjb250ZXh0XG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTDIgcmVuZGVyaW5nIGNvbnRleHQgdG8gYWRkXG4gICAqIEBwYXJhbSBjYW52YXMgLSBUaGUgSFRNTCBjYW52YXMgZWxlbWVudCBhc3NvY2lhdGVkIHdpdGggdGhlIGNvbnRleHRcbiAgICogQHBhcmFtIGFzQ3VycmVudCAtIFdoZXRoZXIgdG8gc2V0IHRoaXMgY29udGV4dCBhcyB0aGUgY3VycmVudCBhY3RpdmUgY29udGV4dFxuICAgKi9cbiAgYWRkV2ViR0xDb250ZXh0KGNvbmZpZzogQ29uZmlnLCBnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudCwgYXNDdXJyZW50OiBib29sZWFuKSB7XG4gICAgY29uc3QgZ2x3ID0gbmV3IFdlYkdMQ29udGV4dFdyYXBwZXIoY29uZmlnLCBnbCwgY2FudmFzKTtcbiAgICB0aGlzLl9fd2ViZ2xDb250ZXh0cy5zZXQoJ2RlZmF1bHQnLCBnbHcpO1xuICAgIGlmIChhc0N1cnJlbnQpIHtcbiAgICAgIHRoaXMuX19tdWx0aURyYXdSZXBvc2l0b3J5Py5pbnZhbGlkYXRlQWxsKCk7XG4gICAgICB0aGlzLl9fbXVsdGlEcmF3UmVwb3NpdG9yeSA9IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX19pbnN0YW5jZVNpZFRhYmxlID0gdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX2dsdyA9IGdsdztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgbmV3IFdlYkdMMiBjb250ZXh0IGZvciB0aGUgZ2l2ZW4gY2FudmFzIGVsZW1lbnQuXG4gICAqXG4gICAqIEBwYXJhbSBjb25maWcgLSBUaGUgY29uZmlndXJhdGlvbiBmb3IgdGhlIFdlYkdMIGNvbnRleHRcbiAgICogQHBhcmFtIGNhbnZhcyAtIFRoZSBIVE1MIGNhbnZhcyBlbGVtZW50IHRvIGNyZWF0ZSB0aGUgY29udGV4dCBmb3JcbiAgICogQHBhcmFtIGFzQ3VycmVudCAtIFdoZXRoZXIgdG8gc2V0IHRoaXMgY29udGV4dCBhcyB0aGUgY3VycmVudCBhY3RpdmUgY29udGV4dFxuICAgKiBAcGFyYW0gd2ViZ2xPcHRpb24gLSBPcHRpb25hbCBXZWJHTCBjb250ZXh0IGF0dHJpYnV0ZXMgZm9yIGNvbnRleHQgY3JlYXRpb25cbiAgICogQHJldHVybnMgVGhlIGNyZWF0ZWQgV2ViR0wyIHJlbmRlcmluZyBjb250ZXh0XG4gICAqL1xuICBnZW5lcmF0ZVdlYkdMQ29udGV4dChcbiAgICBjb25maWc6IENvbmZpZyxcbiAgICBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50LFxuICAgIGFzQ3VycmVudDogYm9vbGVhbixcbiAgICB3ZWJnbE9wdGlvbj86IFdlYkdMQ29udGV4dEF0dHJpYnV0ZXNcbiAgKSB7XG4gICAgY29uc3QgZ2wgPSBjYW52YXMuZ2V0Q29udGV4dCgnd2ViZ2wyJywgd2ViZ2xPcHRpb24pIGFzIFdlYkdMMlJlbmRlcmluZ0NvbnRleHQ7XG4gICAgdGhpcy5hZGRXZWJHTENvbnRleHQoY29uZmlnLCBnbCwgY2FudmFzLCBhc0N1cnJlbnQpO1xuXG4gICAgcmV0dXJuIGdsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgV2ViR0wgY29udGV4dCB3cmFwcGVyLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgY3VycmVudCBXZWJHTENvbnRleHRXcmFwcGVyIGluc3RhbmNlIG9yIHVuZGVmaW5lZCBpZiBub25lIGlzIHNldFxuICAgKi9cbiAgZ2V0IGN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyKCkge1xuICAgIHJldHVybiB0aGlzLl9fZ2x3O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGVuZ2luZS13aWRlIGluc3RhbmNlIFNJRCB0YWJsZSB1c2VkIGJ5IG11bHRpLWRyYXcgcmVuZGVyaW5nLlxuICAgKiBUaGUgdGFibGUgaXMgY3JlYXRlZCBsYXppbHkgZm9yIHRoZSBjdXJyZW50IFdlYkdMIGNvbnRleHQuXG4gICAqL1xuICBnZXQgaW5zdGFuY2VTaWRUYWJsZSgpOiBJbnN0YW5jZVNpZFRhYmxlIHtcbiAgICBpZiAodGhpcy5fX2luc3RhbmNlU2lkVGFibGUgPT0gbnVsbCkge1xuICAgICAgaWYgKHRoaXMuX19nbHcgPT0gbnVsbCkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlIGZvciB0aGUgaW5zdGFuY2UgU0lEIHRhYmxlLicpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2luc3RhbmNlU2lkVGFibGUgPSBuZXcgSW5zdGFuY2VTaWRUYWJsZSh0aGlzLl9fZ2x3KTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19pbnN0YW5jZVNpZFRhYmxlO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhpcyBjb250ZXh0IGNhbiB1c2UgdGhlIGluc3RhbmNlIFNJRCBwYXRoIHVzZWQgYnkgbXVsdGktZHJhdyByZW5kZXJpbmcuXG4gICAqIFRoZSBpbnN0YW5jZSB0YWJsZXMgbGl2ZSBpbiB0aGUgZGF0YSB0ZXh0dXJlICh1bml0IDApLCBzbyBXZWJHTDIgcGx1cyB0aGVcbiAgICogV0VCR0xfbXVsdGlfZHJhdyBleHRlbnNpb24gYXJlIHRoZSBvbmx5IHJlcXVpcmVtZW50cy5cbiAgICovXG4gIGdldCBpc0luc3RhbmNlU2lkVGV4dHVyZUNhcGFibGUoKTogYm9vbGVhbiB7XG4gICAgLy8gVGhlIGA9PT0gdHJ1ZWAgY29tcGFyaXNvbiBrZWVwcyB0aGUgcmV0dXJuIHR5cGUgYm9vbGVhbiAoYW4gb3B0aW9uYWwgY2hhaW4gYWxvbmVcbiAgICAvLyB5aWVsZHMgYm9vbGVhbiB8IHVuZGVmaW5lZCwgd2hpY2ggc3RyaWN0IG51bGwgY2hlY2tzIHJlamVjdCkgd2hpbGUgc3RpbGwgdXNpbmcgdGhlXG4gICAgLy8gb3B0aW9uYWwgY2hhaW4gdGhhdCB0aGUgbGludCBydWxlIHJlcXVpcmVzLlxuICAgIHJldHVybiB0aGlzLl9fZ2x3Py5pc1dlYkdMMiA9PT0gdHJ1ZSAmJiB0aGlzLl9fZ2x3LndlYmdsMkV4dE1EICE9IG51bGw7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZW5naW5lLXdpZGUgbXVsdGktZHJhdyBncm91cCByZXBvc2l0b3J5LCBjcmVhdGluZyBpdCBsYXppbHkuXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIHRoYXQgb3ducyB0aGUgV2ViR0wgY29udGV4dFxuICAgKi9cbiAgZ2V0TXVsdGlEcmF3UmVwb3NpdG9yeShlbmdpbmU6IEVuZ2luZSk6IE11bHRpRHJhd1JlcG9zaXRvcnkge1xuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3UmVwb3NpdG9yeSA9PSBudWxsKSB7XG4gICAgICB0aGlzLl9fbXVsdGlEcmF3UmVwb3NpdG9yeSA9IG5ldyBNdWx0aURyYXdSZXBvc2l0b3J5KGVuZ2luZSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fbXVsdGlEcmF3UmVwb3NpdG9yeTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSB1bmlxdWUgcmVzb3VyY2UgaGFuZGxlIGZvciBXZWJHTCBvYmplY3RzLlxuICAgKlxuICAgKiBAcmV0dXJucyBBIHVuaXF1ZSBXZWJHTCByZXNvdXJjZSBoYW5kbGVcbiAgICovXG4gIHByaXZhdGUgZ2V0UmVzb3VyY2VOdW1iZXIoKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuICsrdGhpcy5fX3Jlc291cmNlQ291bnRlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgYSBXZWJHTCBvYmplY3QgYW5kIGFzc2lnbnMgaXQgYSB1bmlxdWUgaGFuZGxlLlxuICAgKlxuICAgKiBAcGFyYW0gb2JqIC0gVGhlIFdlYkdMIG9iamVjdCB0byByZWdpc3RlclxuICAgKiBAcmV0dXJucyBUaGUgYXNzaWduZWQgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBwcml2YXRlIF9fcmVnaXN0ZXJSZXNvdXJjZShvYmo6IFdlYkdMUmVzb3VyY2UpIHtcbiAgICBjb25zdCBoYW5kbGUgPSB0aGlzLmdldFJlc291cmNlTnVtYmVyKCk7XG4gICAgKG9iaiBhcyBhbnkpLl9yZXNvdXJjZVVpZCA9IGhhbmRsZTtcbiAgICB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuc2V0KGhhbmRsZSwgb2JqKTtcbiAgICByZXR1cm4gaGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyBhIFdlYkdMIHJlc291cmNlIGJ5IGl0cyBoYW5kbGUuXG4gICAqXG4gICAqIEBwYXJhbSBXZWJHTFJlc291cmNlSGFuZGxlIC0gVGhlIGhhbmRsZSBvZiB0aGUgcmVzb3VyY2UgdG8gcmV0cmlldmVcbiAgICogQHJldHVybnMgVGhlIFdlYkdMIHJlc291cmNlIG9yIG51bGwgaWYgbm90IGZvdW5kXG4gICAqL1xuICBnZXRXZWJHTFJlc291cmNlKFdlYkdMUmVzb3VyY2VIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiBXZWJHTFJlc291cmNlIHwgbnVsbCB7XG4gICAgY29uc3QgcmVzdWx0ID0gdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmdldChXZWJHTFJlc291cmNlSGFuZGxlKTtcbiAgICByZXR1cm4gcmVzdWx0ID8/IG51bGw7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhbiBpbmRleCBidWZmZXIgZnJvbSB0aGUgcHJvdmlkZWQgYWNjZXNzb3IgZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgaW5kZXggZGF0YVxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIGluZGV4IGJ1ZmZlclxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBjcmVhdGVJbmRleEJ1ZmZlcihhY2Nlc3NvcjogQWNjZXNzb3IpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcblxuICAgIGlmIChnbCA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vIFdlYkdMUmVuZGVyaW5nQ29udGV4dCBzZXQgYXMgRGVmYXVsdC4nKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG4gICAgY29uc3QgaWJvID0gZ2wuY3JlYXRlQnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShpYm8hKTtcblxuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIGlibyk7XG4gICAgLy8gICAgZ2wuYnVmZmVyRGF0YShnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgYWNjZXNzb3IuYnVmZmVyVmlldy5idWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSwgZ2wuU1RBVElDX0RSQVcpO1xuICAgIGdsLmJ1ZmZlckRhdGEoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIGFjY2Vzc29yLmdldFR5cGVkQXJyYXkoKSwgZ2wuU1RBVElDX0RSQVcpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIG51bGwpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgYW4gZXhpc3RpbmcgaW5kZXggYnVmZmVyIHdpdGggbmV3IGRhdGEgZnJvbSB0aGUgYWNjZXNzb3IuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIFRoZSBhY2Nlc3NvciBjb250YWluaW5nIG5ldyBpbmRleCBkYXRhXG4gICAqIEBwYXJhbSByZXNvdXJjZUhhbmRsZSAtIFRoZSBoYW5kbGUgb2YgdGhlIGluZGV4IGJ1ZmZlciB0byB1cGRhdGVcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBXZWJHTCBjb250ZXh0IGlzIGF2YWlsYWJsZSBvciBJQk8gbm90IGZvdW5kXG4gICAqL1xuICB1cGRhdGVJbmRleEJ1ZmZlcihhY2Nlc3NvcjogQWNjZXNzb3IsIHJlc291cmNlSGFuZGxlOiBudW1iZXIpIHtcbiAgICBjb25zdCBnbHcgPSB0aGlzLl9fZ2x3IGFzIFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgY29uc3QgZ2wgPSBnbHc/LmdldFJhd0NvbnRleHQoKSBhcyBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0O1xuICAgIGlmIChJcy5ub3QuZXhpc3QoZ2wpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vIFdlYkdMUmVuZGVyaW5nQ29udGV4dCBzZXQgYXMgRGVmYXVsdC4nKTtcbiAgICB9XG5cbiAgICBjb25zdCBpYm8gPSB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZ2V0KHJlc291cmNlSGFuZGxlKSBhcyBXZWJHTEJ1ZmZlcjtcbiAgICBpZiAoSXMubm90LmV4aXN0KGlibykpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignTm90IGZvdW5kIElCTy4nKTtcbiAgICB9XG5cbiAgICBnbHcuYmluZFZlcnRleEFycmF5KG51bGwpO1xuXG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgaWJvKTtcbiAgICBnbC5idWZmZXJTdWJEYXRhKGdsLkVMRU1FTlRfQVJSQVlfQlVGRkVSLCAwLCBhY2Nlc3Nvci5nZXRUeXBlZEFycmF5KCkpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSB2ZXJ0ZXggYnVmZmVyIGZyb20gdGhlIHByb3ZpZGVkIGFjY2Vzc29yIGRhdGEuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIFRoZSBhY2Nlc3NvciBjb250YWluaW5nIHZlcnRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdmVydGV4IGJ1ZmZlclxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG5cbiAgICBpZiAoZ2wgPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdObyBXZWJHTFJlbmRlcmluZ0NvbnRleHQgc2V0IGFzIERlZmF1bHQuJyk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2dsdyEuYmluZFZlcnRleEFycmF5KG51bGwpO1xuICAgIGNvbnN0IHZibyA9IGdsLmNyZWF0ZUJ1ZmZlcigpO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodmJvISk7XG5cbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgdmJvKTtcbiAgICBnbC5idWZmZXJEYXRhKGdsLkFSUkFZX0JVRkZFUiwgYWNjZXNzb3IuZ2V0VWludDhBcnJheSgpLCBnbC5TVEFUSUNfRFJBVyk7XG4gICAgLy8gICAgZ2wuYnVmZmVyRGF0YShnbC5BUlJBWV9CVUZGRVIsIGFjY2Vzc29yLmdldFR5cGVkQXJyYXkoKSwgZ2wuU1RBVElDX0RSQVcpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCBudWxsKTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgdmVydGV4IGJ1ZmZlciBkaXJlY3RseSBmcm9tIGEgdHlwZWQgYXJyYXkuXG4gICAqXG4gICAqIEBwYXJhbSB0eXBlZEFycmF5IC0gVGhlIHR5cGVkIGFycmF5IGNvbnRhaW5pbmcgdmVydGV4IGRhdGFcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB2ZXJ0ZXggYnVmZmVyXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGVcbiAgICovXG4gIGNyZWF0ZVZlcnRleEJ1ZmZlckZyb21UeXBlZEFycmF5KHR5cGVkQXJyYXk6IFR5cGVkQXJyYXkpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcblxuICAgIGlmIChnbCA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vIFdlYkdMUmVuZGVyaW5nQ29udGV4dCBzZXQgYXMgRGVmYXVsdC4nKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG4gICAgY29uc3QgdmJvID0gZ2wuY3JlYXRlQnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh2Ym8hKTtcblxuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCB2Ym8pO1xuICAgIGdsLmJ1ZmZlckRhdGEoZ2wuQVJSQVlfQlVGRkVSLCB0eXBlZEFycmF5LCBnbC5TVEFUSUNfRFJBVyk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIG51bGwpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYW4gaW5kZXggYnVmZmVyIGRpcmVjdGx5IGZyb20gYSB0eXBlZCBhcnJheS5cbiAgICpcbiAgICogQHBhcmFtIHR5cGVkQXJyYXkgLSBUaGUgdHlwZWQgYXJyYXkgY29udGFpbmluZyBpbmRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgaW5kZXggYnVmZmVyXG4gICAqL1xuICBjcmVhdGVJbmRleEJ1ZmZlckZyb21UeXBlZEFycmF5KHR5cGVkQXJyYXk6IFR5cGVkQXJyYXkpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcblxuICAgIGlmIChnbCA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vIFdlYkdMUmVuZGVyaW5nQ29udGV4dCBzZXQgYXMgRGVmYXVsdC4nKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG4gICAgY29uc3QgaWJvID0gZ2wuY3JlYXRlQnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShpYm8hKTtcblxuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIGlibyk7XG4gICAgZ2wuYnVmZmVyRGF0YShnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgdHlwZWRBcnJheSwgZ2wuU1RBVElDX0RSQVcpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIG51bGwpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgYW4gZXhpc3RpbmcgdmVydGV4IGJ1ZmZlciB3aXRoIG5ldyBkYXRhIGZyb20gdGhlIGFjY2Vzc29yLlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgYWNjZXNzb3IgY29udGFpbmluZyBuZXcgdmVydGV4IGRhdGFcbiAgICogQHBhcmFtIHJlc291cmNlSGFuZGxlIC0gVGhlIGhhbmRsZSBvZiB0aGUgdmVydGV4IGJ1ZmZlciB0byB1cGRhdGVcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBXZWJHTCBjb250ZXh0IGlzIGF2YWlsYWJsZSBvciBWQk8gbm90IGZvdW5kXG4gICAqL1xuICB1cGRhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yLCByZXNvdXJjZUhhbmRsZTogbnVtYmVyKSB7XG4gICAgY29uc3QgZ2x3ID0gdGhpcy5fX2dsdyBhcyBXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgIGNvbnN0IGdsID0gZ2x3Py5nZXRSYXdDb250ZXh0KCkgYXMgV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dDtcbiAgICBpZiAoIUlzLmV4aXN0KGdsKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdObyBXZWJHTFJlbmRlcmluZ0NvbnRleHQgc2V0IGFzIERlZmF1bHQuJyk7XG4gICAgfVxuXG4gICAgY29uc3QgdmJvID0gdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmdldChyZXNvdXJjZUhhbmRsZSkgYXMgV2ViR0xCdWZmZXI7XG4gICAgaWYgKCFJcy5leGlzdCh2Ym8pKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vdCBmb3VuZCBWQk8uJyk7XG4gICAgfVxuXG4gICAgZ2x3LmJpbmRWZXJ0ZXhBcnJheShudWxsKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgdmJvKTtcbiAgICAvLyBUaGUgR1BVIGJ1ZmZlciB3YXMgY3JlYXRlZCBmcm9tIHRoZSBhY2Nlc3NvcidzIGRhdGEsIG5vdCBmcm9tIHRoZSB3aG9sZSBidWZmZXIgdmlldy5cbiAgICAvLyBVc2luZyB0aGUgYnVmZmVyIHZpZXcgaGVyZSBjb3VsZCB3cml0ZSBwYXN0IHRoZSBlbmQgb2YgdGhlIGJ1ZmZlciB3aGVuIHRoZSB2aWV3IGlzXG4gICAgLy8gc2hhcmVkIHdpdGggb3RoZXIgYWNjZXNzb3JzIChvciBpcyBvdGhlcndpc2UgbGFyZ2VyIHRoYW4gdGhlIGFjY2Vzc29yKS5cbiAgICBnbC5idWZmZXJTdWJEYXRhKGdsLkFSUkFZX0JVRkZFUiwgMCwgYWNjZXNzb3IuZ2V0VWludDhBcnJheSgpKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgbnVsbCk7XG4gIH1cblxuICAvKipcbiAgICogT3ZlcndyaXRlcyB0aGUgYmVnaW5uaW5nIG9mIGFuIGV4aXN0aW5nIHZlcnRleCBidWZmZXIgd2l0aCB0aGUgZ2l2ZW4gdHlwZWQgYXJyYXkuXG4gICAqXG4gICAqIFRoZSB2ZXJ0ZXggYXJyYXkgYmluZGluZyBpcyBsZWZ0IHVudG91Y2hlZDogdGhlIEFSUkFZX0JVRkZFUiBiaW5kaW5nIGlzIG5vdCBwYXJ0IG9mIHRoZSBWQU8gc3RhdGUsXG4gICAqIHNvIHRoaXMgY2FuIGJlIGNhbGxlZCBiZXR3ZWVuIGRyYXcgY2FsbHMgd2l0aG91dCBkaXN0dXJiaW5nIHRoZSBib3VuZCBWQU8uXG4gICAqXG4gICAqIEBwYXJhbSByZXNvdXJjZUhhbmRsZSAtIFRoZSBoYW5kbGUgb2YgdGhlIHZlcnRleCBidWZmZXIgdG8gdXBkYXRlXG4gICAqIEBwYXJhbSB0eXBlZEFycmF5IC0gVGhlIGRhdGEgd3JpdHRlbiBmcm9tIHRoZSBiZWdpbm5pbmcgb2YgdGhlIGJ1ZmZlclxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlIG9yIFZCTyBub3QgZm91bmRcbiAgICovXG4gIHVwZGF0ZVZlcnRleEJ1ZmZlcldpdGhUeXBlZEFycmF5KHJlc291cmNlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLCB0eXBlZEFycmF5OiBUeXBlZEFycmF5KSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3Py5nZXRSYXdDb250ZXh0KCk7XG4gICAgaWYgKCFJcy5leGlzdChnbCkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignTm8gV2ViR0xSZW5kZXJpbmdDb250ZXh0IHNldCBhcyBEZWZhdWx0LicpO1xuICAgIH1cblxuICAgIGNvbnN0IHZibyA9IHRoaXMuX193ZWJnbFJlc291cmNlcy5nZXQocmVzb3VyY2VIYW5kbGUpIGFzIFdlYkdMQnVmZmVyO1xuICAgIGlmICghSXMuZXhpc3QodmJvKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdOb3QgZm91bmQgVkJPLicpO1xuICAgIH1cblxuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCB2Ym8pO1xuICAgIGdsLmJ1ZmZlclN1YkRhdGEoZ2wuQVJSQVlfQlVGRkVSLCAwLCB0eXBlZEFycmF5KTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgbnVsbCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyB2ZXJ0ZXggYXJyYXkgb2JqZWN0IChWQU8pLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIFZBTyBvciB1bmRlZmluZWQgaWYgY3JlYXRpb24gZmFpbGVkXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGVcbiAgICovXG4gIGNyZWF0ZVZlcnRleEFycmF5KCkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdztcblxuICAgIGlmIChnbCA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vIFdlYkdMUmVuZGVyaW5nQ29udGV4dCBzZXQgYXMgRGVmYXVsdC4nKTtcbiAgICB9XG5cbiAgICBjb25zdCB2YW8gPSB0aGlzLl9fZ2x3IS5jcmVhdGVWZXJ0ZXhBcnJheSgpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QodmFvKSkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHZhbyk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgYSAyRCB0ZXh0dXJlIHRvIHRoZSBzcGVjaWZpZWQgdGV4dHVyZSBzbG90LlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZVNsb3RJbmRleCAtIFRoZSB0ZXh0dXJlIHNsb3QgaW5kZXggdG8gYmluZCB0b1xuICAgKiBAcGFyYW0gdGV4dHVyZVVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIHRleHR1cmUgdG8gYmluZFxuICAgKi9cbiAgYmluZFRleHR1cmUyRCh0ZXh0dXJlU2xvdEluZGV4OiBJbmRleCwgdGV4dHVyZVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSkge1xuICAgIC8vIGNvbnN0IHRleHR1cmUgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodGV4dHVyZVVpZCkgYXMgV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZ2V0KHRleHR1cmVVaWQpIGFzIFdlYkdMVGV4dHVyZTtcbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKHRleHR1cmVTbG90SW5kZXgsIHRleHR1cmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIGEgdGV4dHVyZSBzYW1wbGVyIHRvIHRoZSBzcGVjaWZpZWQgdGV4dHVyZSBzbG90LlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZVNsb3RJbmRleCAtIFRoZSB0ZXh0dXJlIHNsb3QgaW5kZXggdG8gYmluZCB0b1xuICAgKiBAcGFyYW0gc2FtcGxlclVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIHNhbXBsZXIgdG8gYmluZCwgb3IgLTEgdG8gdW5iaW5kXG4gICAqL1xuICBiaW5kVGV4dHVyZVNhbXBsZXIodGV4dHVyZVNsb3RJbmRleDogSW5kZXgsIHNhbXBsZXJVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBpZiAoc2FtcGxlclVpZCA9PT0gLTEpIHtcbiAgICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlU2FtcGxlcih0ZXh0dXJlU2xvdEluZGV4LCBudWxsIGFzIGFueSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IHNhbXBsZXIgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2Uoc2FtcGxlclVpZCkgYXMgV2ViR0xTYW1wbGVyO1xuICAgICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmVTYW1wbGVyKHRleHR1cmVTbG90SW5kZXgsIHNhbXBsZXIpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyBhIGN1YmUgdGV4dHVyZSB0byB0aGUgc3BlY2lmaWVkIHRleHR1cmUgc2xvdC5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVTbG90SW5kZXggLSBUaGUgdGV4dHVyZSBzbG90IGluZGV4IHRvIGJpbmQgdG9cbiAgICogQHBhcmFtIHRleHR1cmVVaWQgLSBUaGUgaGFuZGxlIG9mIHRoZSBjdWJlIHRleHR1cmUgdG8gYmluZFxuICAgKi9cbiAgYmluZFRleHR1cmVDdWJlKHRleHR1cmVTbG90SW5kZXg6IEluZGV4LCB0ZXh0dXJlVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlKSB7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh0ZXh0dXJlVWlkKSBhcyBXZWJHTFRleHR1cmU7XG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmVDdWJlKHRleHR1cmVTbG90SW5kZXgsIHRleHR1cmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIGEgMkQgdGV4dHVyZSBhcnJheSB0byB0aGUgc3BlY2lmaWVkIHRleHR1cmUgc2xvdC5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVTbG90SW5kZXggLSBUaGUgdGV4dHVyZSBzbG90IGluZGV4IHRvIGJpbmQgdG9cbiAgICogQHBhcmFtIHRleHR1cmVVaWQgLSBUaGUgaGFuZGxlIG9mIHRoZSAyRCB0ZXh0dXJlIGFycmF5IHRvIGJpbmRcbiAgICovXG4gIGJpbmRUZXh0dXJlMkRBcnJheSh0ZXh0dXJlU2xvdEluZGV4OiBJbmRleCwgdGV4dHVyZVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodGV4dHVyZVVpZCkgYXMgV2ViR0xUZXh0dXJlO1xuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkRBcnJheSh0ZXh0dXJlU2xvdEluZGV4LCB0ZXh0dXJlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHZlcnRleCBidWZmZXJzIGFuZCBpbmRleCBidWZmZXJzIGZvciBhIHByaW1pdGl2ZSBhbmQgcmV0dXJucyBoYW5kbGVzIGZvciB0aGVtLlxuICAgKiBUaGlzIG1ldGhvZCBwcm9jZXNzZXMgYWxsIHZlcnRleCBhdHRyaWJ1dGVzIG9mIHRoZSBwcmltaXRpdmUgYW5kIGNyZWF0ZXMgY29ycmVzcG9uZGluZyBWQk9zLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBvYmplY3QgY29udGFpbmluZyB2ZXJ0ZXggYW5kIGluZGV4IGRhdGFcbiAgICogQHJldHVybnMgVmVydGV4SGFuZGxlcyBvYmplY3QgY29udGFpbmluZyBhbGwgY3JlYXRlZCBidWZmZXIgaGFuZGxlcyBhbmQgbWV0YWRhdGFcbiAgICovXG4gIGNyZWF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyKHByaW1pdGl2ZTogUHJpbWl0aXZlKTogVmVydGV4SGFuZGxlcyB7XG4gICAgbGV0IGlib0hhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgICBpZiAocHJpbWl0aXZlLmhhc0luZGljZXMoKSkge1xuICAgICAgaWJvSGFuZGxlID0gdGhpcy5jcmVhdGVJbmRleEJ1ZmZlcihwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yISk7XG4gICAgfVxuXG4gICAgY29uc3QgYXR0cmlidXRlc0ZsYWdzOiBib29sZWFuW10gPSBbXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IFZlcnRleEF0dHJpYnV0ZS5BdHRyaWJ1dGVUeXBlTnVtYmVyOyBpKyspIHtcbiAgICAgIGF0dHJpYnV0ZXNGbGFnc1tpXSA9IGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCB2Ym9IYW5kbGVzOiBBcnJheTxXZWJHTFJlc291cmNlSGFuZGxlPiA9IFtdO1xuICAgIHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnMuZm9yRWFjaCgoYWNjZXNzb3I6IEFjY2Vzc29yLCBpOiBudW1iZXIpID0+IHtcbiAgICAgIGNvbnN0IHZib0hhbmRsZSA9IHRoaXMuY3JlYXRlVmVydGV4QnVmZmVyKGFjY2Vzc29yKTtcbiAgICAgIGNvbnN0IHNsb3RJZHggPSBWZXJ0ZXhBdHRyaWJ1dGUudG9BdHRyaWJ1dGVTbG90RnJvbUpvaW5lZFN0cmluZyhwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzW2ldKTtcbiAgICAgIGF0dHJpYnV0ZXNGbGFnc1tzbG90SWR4XSA9IHRydWU7XG4gICAgICB2Ym9IYW5kbGVzLnB1c2godmJvSGFuZGxlKTtcbiAgICB9KTtcblxuICAgIHJldHVybiB7XG4gICAgICB2YW9IYW5kbGU6IC0xLFxuICAgICAgaWJvSGFuZGxlOiBpYm9IYW5kbGUhLFxuICAgICAgdmJvSGFuZGxlczogdmJvSGFuZGxlcyxcbiAgICAgIGF0dHJpYnV0ZXNGbGFnczogYXR0cmlidXRlc0ZsYWdzLFxuICAgICAgc2V0Q29tcGxldGU6IGZhbHNlLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyBleGlzdGluZyB2ZXJ0ZXggYnVmZmVycyBhbmQgaW5kZXggYnVmZmVycyB3aXRoIG5ldyBkYXRhIGZyb20gYSBwcmltaXRpdmUuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIG9iamVjdCBjb250YWluaW5nIHVwZGF0ZWQgdmVydGV4IGFuZCBpbmRleCBkYXRhXG4gICAqIEBwYXJhbSB2ZXJ0ZXhIYW5kbGVzIC0gVGhlIGhhbmRsZXMgb2YgdGhlIGJ1ZmZlcnMgdG8gdXBkYXRlXG4gICAqL1xuICB1cGRhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcihwcmltaXRpdmU6IFByaW1pdGl2ZSwgdmVydGV4SGFuZGxlczogVmVydGV4SGFuZGxlcykge1xuICAgIGlmICh2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZSkge1xuICAgICAgdGhpcy51cGRhdGVJbmRleEJ1ZmZlcihwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yIGFzIEFjY2Vzc29yLCB2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZSk7XG4gICAgfVxuXG4gICAgY29uc3QgYXR0cmlidXRlQWNjZXNzb3JzID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29ycztcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGF0dHJpYnV0ZUFjY2Vzc29ycy5sZW5ndGg7IGkrKykge1xuICAgICAgdGhpcy51cGRhdGVWZXJ0ZXhCdWZmZXIoYXR0cmlidXRlQWNjZXNzb3JzW2ldLCB2ZXJ0ZXhIYW5kbGVzLnZib0hhbmRsZXNbaV0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuZCBjb21waWxlcyBhIHNoYWRlciBwcm9ncmFtIGZyb20gdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXIgc291cmNlIGNvZGUuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgc2hhZGVyIGNvbXBpbGF0aW9uLCBsaW5raW5nLCBhbmQgZXJyb3IgcmVwb3J0aW5nLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHNoYWRlciBwcm9ncmFtIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuY29uZmlnIC0gQ29uZmlndXJhdGlvbiBmb3IgdGhlIHNoYWRlciBwcm9ncmFtXG4gICAqIEBwYXJhbSBwYXJhbXMuZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gcGFyYW1zLm1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIGFzc29jaWF0ZWQgd2l0aCB0aGlzIHNoYWRlciBwcm9ncmFtXG4gICAqIEBwYXJhbSBwYXJhbXMucHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0aGF0IHdpbGwgdXNlIHRoaXMgc2hhZGVyIHByb2dyYW1cbiAgICogQHBhcmFtIHBhcmFtcy52ZXJ0ZXhTaGFkZXJTdHIgLSBUaGUgdmVydGV4IHNoYWRlciBzb3VyY2UgY29kZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZyYWdtZW50U2hhZGVyU3RyIC0gVGhlIGZyYWdtZW50IHNoYWRlciBzb3VyY2UgY29kZVxuICAgKiBAcGFyYW0gcGFyYW1zLmF0dHJpYnV0ZU5hbWVzIC0gQXJyYXkgb2YgdmVydGV4IGF0dHJpYnV0ZSBuYW1lc1xuICAgKiBAcGFyYW0gcGFyYW1zLmF0dHJpYnV0ZVNlbWFudGljcyAtIEFycmF5IG9mIHZlcnRleCBhdHRyaWJ1dGUgc2VtYW50aWNzXG4gICAqIEBwYXJhbSBwYXJhbXMub25FcnJvciAtIE9wdGlvbmFsIGVycm9yIGNhbGxiYWNrIGZ1bmN0aW9uXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgc2hhZGVyIHByb2dyYW0sIG9yIEludmFsaWRDR0FQSVJlc291cmNlVWlkIG9uIGZhaWx1cmVcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBXZWJHTCBjb250ZXh0IGlzIGF2YWlsYWJsZVxuICAgKi9cbiAgY3JlYXRlU2hhZGVyUHJvZ3JhbSh7XG4gICAgY29uZmlnLFxuICAgIGVuZ2luZSxcbiAgICBtYXRlcmlhbCxcbiAgICBwcmltaXRpdmUsXG4gICAgdmVydGV4U2hhZGVyU3RyLFxuICAgIGZyYWdtZW50U2hhZGVyU3RyLFxuICAgIGF0dHJpYnV0ZU5hbWVzLFxuICAgIGF0dHJpYnV0ZVNlbWFudGljcyxcbiAgICBvbkVycm9yLFxuICB9OiB7XG4gICAgY29uZmlnOiBDb25maWc7XG4gICAgZW5naW5lOiBFbmdpbmU7XG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsO1xuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlO1xuICAgIHZlcnRleFNoYWRlclN0cjogc3RyaW5nO1xuICAgIGZyYWdtZW50U2hhZGVyU3RyOiBzdHJpbmc7XG4gICAgYXR0cmlidXRlTmFtZXM6IEF0dHJpYnV0ZU5hbWVzO1xuICAgIGF0dHJpYnV0ZVNlbWFudGljczogVmVydGV4QXR0cmlidXRlRW51bVtdO1xuICAgIG9uRXJyb3I/OiAobWVzc2FnZTogc3RyaW5nKSA9PiB2b2lkO1xuICB9KTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuXG4gICAgaWYgKGdsID09IG51bGwpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignTm8gV2ViR0xSZW5kZXJpbmdDb250ZXh0IHNldCBhcyBEZWZhdWx0LicpO1xuICAgIH1cbiAgICBjb25zdCBpc0RlYnVnTW9kZSA9IGNvbmZpZy5jZ0FwaURlYnVnQ29uc29sZU91dHB1dDtcblxuICAgIGNvbnN0IHZlcnRleFNoYWRlciA9IGdsLmNyZWF0ZVNoYWRlcihnbC5WRVJURVhfU0hBREVSKSE7XG4gICAgZ2wuc2hhZGVyU291cmNlKHZlcnRleFNoYWRlciwgdmVydGV4U2hhZGVyU3RyKTtcbiAgICBnbC5jb21waWxlU2hhZGVyKHZlcnRleFNoYWRlcik7XG4gICAgaWYgKGlzRGVidWdNb2RlKSB7XG4gICAgICBjb25zdCByZXN1bHQgPSB0aGlzLl9fY2hlY2tTaGFkZXJDb21waWxlU3RhdHVzKFxuICAgICAgICBlbmdpbmUsXG4gICAgICAgIG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUsXG4gICAgICAgIHZlcnRleFNoYWRlcixcbiAgICAgICAgdmVydGV4U2hhZGVyU3RyLFxuICAgICAgICBvbkVycm9yXG4gICAgICApO1xuXG4gICAgICBpZiAoIXJlc3VsdCkge1xuICAgICAgICByZXR1cm4gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgZnJhZ21lbnRTaGFkZXIgPSBnbC5jcmVhdGVTaGFkZXIoZ2wuRlJBR01FTlRfU0hBREVSKSE7XG4gICAgZ2wuc2hhZGVyU291cmNlKGZyYWdtZW50U2hhZGVyLCBmcmFnbWVudFNoYWRlclN0cik7XG4gICAgZ2wuY29tcGlsZVNoYWRlcihmcmFnbWVudFNoYWRlcik7XG4gICAgaWYgKGlzRGVidWdNb2RlKSB7XG4gICAgICB0aGlzLl9fY2hlY2tTaGFkZXJDb21waWxlU3RhdHVzKGVuZ2luZSwgbWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZSwgZnJhZ21lbnRTaGFkZXIsIGZyYWdtZW50U2hhZGVyU3RyLCBvbkVycm9yKTtcbiAgICB9XG5cbiAgICBjb25zdCBzaGFkZXJQcm9ncmFtID0gZ2wuY3JlYXRlUHJvZ3JhbSgpISBhcyBSbldlYkdMUHJvZ3JhbTtcbiAgICBzaGFkZXJQcm9ncmFtLl9lbmdpbmUgPSBlbmdpbmU7XG4gICAgc2hhZGVyUHJvZ3JhbS5fZ2wgPSBnbDtcbiAgICBzaGFkZXJQcm9ncmFtLl9tYXRlcmlhbFR5cGVOYW1lID0gbWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZTtcbiAgICBpZiAoaXNEZWJ1Z01vZGUpIHtcbiAgICAgIHNoYWRlclByb2dyYW0uX3ZlcnRleFNoYWRlclN0ciA9IHZlcnRleFNoYWRlclN0cjtcbiAgICAgIHNoYWRlclByb2dyYW0uX2ZyYWdtZW50U2hhZGVyU3RyID0gZnJhZ21lbnRTaGFkZXJTdHI7XG4gICAgfVxuICAgIHNoYWRlclByb2dyYW0uX3NoYWRlclNlbWFudGljc0luZm9NYXAgPSBuZXcgTWFwKCk7XG4gICAgc2hhZGVyUHJvZ3JhbS5fbWF0ZXJpYWwgPSBuZXcgV2Vha1JlZihtYXRlcmlhbCk7XG4gICAgc2hhZGVyUHJvZ3JhbS5fcHJpbWl0aXZlID0gbmV3IFdlYWtSZWYocHJpbWl0aXZlKTtcblxuICAgIGdsLmF0dGFjaFNoYWRlcihzaGFkZXJQcm9ncmFtLCB2ZXJ0ZXhTaGFkZXIpO1xuICAgIGdsLmF0dGFjaFNoYWRlcihzaGFkZXJQcm9ncmFtLCBmcmFnbWVudFNoYWRlcik7XG5cbiAgICBjb25zdCBtYXhWZXJ0ZXhBdHRyaWJzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9WRVJURVhfQVRUUklCUykgYXMgbnVtYmVyO1xuICAgIGNvbnN0IGJpbmRBdHRyaWJMb2NhdGlvbiA9IChpbmRleDogbnVtYmVyLCBuYW1lOiBzdHJpbmcpID0+IHtcbiAgICAgIC8vIFNraXBwaW5nIGludmFsaWQgc2xvdHMgYXZvaWRzIElOVkFMSURfVkFMVUUgb24gY29udGV4dHMgd2hvc2UgTUFYX1ZFUlRFWF9BVFRSSUJTIGlzXG4gICAgICAvLyBzbWFsbGVyIHRoYW4gdGhlIGVuZ2luZSdzIGZpeGVkIHNsb3RzIChlLmcuIFdlYkdMMSBvciBjdXN0b20gY29udGV4dHMpLlxuICAgICAgaWYgKGluZGV4ID49IDAgJiYgaW5kZXggPCBtYXhWZXJ0ZXhBdHRyaWJzKSB7XG4gICAgICAgIGdsLmJpbmRBdHRyaWJMb2NhdGlvbihzaGFkZXJQcm9ncmFtLCBpbmRleCwgbmFtZSk7XG4gICAgICB9XG4gICAgfTtcbiAgICBhdHRyaWJ1dGVOYW1lcy5mb3JFYWNoKChhdHRyaWJ1dGVOYW1lOiBzdHJpbmcsIGk6IG51bWJlcikgPT4ge1xuICAgICAgYmluZEF0dHJpYkxvY2F0aW9uKGF0dHJpYnV0ZVNlbWFudGljc1tpXS5nZXRBdHRyaWJ1dGVTbG90KCksIGF0dHJpYnV0ZU5hbWUpO1xuICAgIH0pO1xuICAgIC8vIFRoZSBpbnN0YW5jZSBhdHRyaWJ1dGUgaXMgbm90IHBhcnQgb2YgdGhlIHByaW1pdGl2ZSdzIGF0dHJpYnV0ZXMsIHNvIGJpbmQgaXQgZXhwbGljaXRseS5cbiAgICAvLyBPbmx5IG9uZSBvZiB0aGUgdHdvIG5hbWVzIGV4aXN0cyBpbiBhIGdpdmVuIHNoYWRlcjsgYmluZGluZyBhbiBhYnNlbnQgbmFtZSBpcyBhIG5vLW9wLlxuICAgIGJpbmRBdHRyaWJMb2NhdGlvbihWZXJ0ZXhBdHRyaWJ1dGUuSW5zdGFuY2UuZ2V0QXR0cmlidXRlU2xvdCgpLCAnYV9pbnN0YW5jZUJhc2UnKTtcbiAgICBiaW5kQXR0cmliTG9jYXRpb24oVmVydGV4QXR0cmlidXRlLkluc3RhbmNlLmdldEF0dHJpYnV0ZVNsb3QoKSwgJ2FfaW5zdGFuY2VJZHMnKTtcbiAgICAvLyBQZXItdmVydGV4IG1hdGVyaWFsU0lEIHVzZWQgYnkgY3Jvc3MtbWF0ZXJpYWwgbXVsdGktZHJhdyBiYXRjaGluZy5cbiAgICBiaW5kQXR0cmliTG9jYXRpb24oVmVydGV4QXR0cmlidXRlLk1hdGVyaWFsU2lkLmdldEF0dHJpYnV0ZVNsb3QoKSwgJ2FfbWF0ZXJpYWxTaWQnKTtcblxuICAgIGdsLmxpbmtQcm9ncmFtKHNoYWRlclByb2dyYW0pO1xuXG4gICAgaWYgKGlzRGVidWdNb2RlKSB7XG4gICAgICBjb25zdCByZXN1bHQgPSB0aGlzLl9fY2hlY2tTaGFkZXJQcm9ncmFtTGlua1N0YXR1cyhcbiAgICAgICAgZW5naW5lLFxuICAgICAgICBtYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lLFxuICAgICAgICBzaGFkZXJQcm9ncmFtLFxuICAgICAgICB2ZXJ0ZXhTaGFkZXJTdHIsXG4gICAgICAgIGZyYWdtZW50U2hhZGVyU3RyXG4gICAgICApO1xuXG4gICAgICBpZiAoIXJlc3VsdCkge1xuICAgICAgICByZXR1cm4gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgICB9XG4gICAgfVxuXG4gICAgc2hhZGVyUHJvZ3JhbS5fX1NQRUNUT1JfcmVidWlsZFByb2dyYW0gPSB0aGlzLnJlYnVpbGRQcm9ncmFtQnlTcGVjdG9yLmJpbmQoc2hhZGVyUHJvZ3JhbSk7XG5cbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHNoYWRlclByb2dyYW0pO1xuXG4gICAgZ2wuZGVsZXRlU2hhZGVyKHZlcnRleFNoYWRlcik7XG4gICAgZ2wuZGVsZXRlU2hhZGVyKGZyYWdtZW50U2hhZGVyKTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZXMgc2hhZGVyIGNvbXBpbGF0aW9uIHN0YXR1cyBhbmQgbG9ncyBlcnJvcnMgaWYgY29tcGlsYXRpb24gZmFpbHMuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlIGZvciBsb2dnaW5nXG4gICAqIEBwYXJhbSBtYXRlcmlhbFR5cGVOYW1lIC0gVGhlIG5hbWUgb2YgdGhlIG1hdGVyaWFsIHR5cGUgZm9yIGVycm9yIGNvbnRleHRcbiAgICogQHBhcmFtIHNoYWRlciAtIFRoZSBjb21waWxlZCBzaGFkZXIgb2JqZWN0IHRvIGNoZWNrXG4gICAqIEBwYXJhbSBzaGFkZXJUZXh0IC0gVGhlIHNoYWRlciBzb3VyY2UgY29kZSBmb3IgZXJyb3IgcmVwb3J0aW5nXG4gICAqIEBwYXJhbSBvbkVycm9yIC0gT3B0aW9uYWwgZXJyb3IgY2FsbGJhY2sgZnVuY3Rpb25cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBjb21waWxhdGlvbiBzdWNjZWVkZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NoZWNrU2hhZGVyQ29tcGlsZVN0YXR1cyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcsXG4gICAgc2hhZGVyOiBXZWJHTFNoYWRlcixcbiAgICBzaGFkZXJUZXh0OiBzdHJpbmcsXG4gICAgb25FcnJvcj86IChtZXNzYWdlOiBzdHJpbmcpID0+IHZvaWRcbiAgKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZ2x3ID0gdGhpcy5fX2dsdyE7XG4gICAgY29uc3QgZ2wgPSBnbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBpZiAoSXMuZmFsc2UoZ2wuZ2V0U2hhZGVyUGFyYW1ldGVyKHNoYWRlciwgZ2wuQ09NUElMRV9TVEFUVVMpKSAmJiBJcy5mYWxzZShnbC5pc0NvbnRleHRMb3N0KCkpKSB7XG4gICAgICBlbmdpbmUubG9nZ2VyLmluZm8oYE1hdGVyaWFsVHlwZU5hbWU6ICR7bWF0ZXJpYWxUeXBlTmFtZX1gKTtcbiAgICAgIGNvbnN0IGxpbmVOdW1iZXJlZFNoYWRlclRleHQgPSBNaXNjVXRpbC5hZGRMaW5lTnVtYmVyVG9Db2RlKHNoYWRlclRleHQpO1xuICAgICAgZW5naW5lLmxvZ2dlci5pbmZvKGxpbmVOdW1iZXJlZFNoYWRlclRleHQpO1xuICAgICAgY29uc3QgbG9nID0gZ2wuZ2V0U2hhZGVySW5mb0xvZyhzaGFkZXIpO1xuICAgICAgaWYgKG9uRXJyb3IgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICBlbmdpbmUubG9nZ2VyLmVycm9yKGBBbiBlcnJvciBvY2N1cnJlZCBjb21waWxpbmcgdGhlIHNoYWRlcnM6JHtsb2d9YCk7XG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIH1cbiAgICAgIG9uRXJyb3IobG9nISk7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlcyBzaGFkZXIgcHJvZ3JhbSBsaW5raW5nIHN0YXR1cyBhbmQgbG9ncyBlcnJvcnMgaWYgbGlua2luZyBmYWlscy5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2UgZm9yIGxvZ2dpbmdcbiAgICogQHBhcmFtIG1hdGVyaWFsVHlwZU5hbWUgLSBUaGUgbmFtZSBvZiB0aGUgbWF0ZXJpYWwgdHlwZSBmb3IgZXJyb3IgY29udGV4dFxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbSAtIFRoZSBsaW5rZWQgc2hhZGVyIHByb2dyYW0gdG8gY2hlY2tcbiAgICogQHBhcmFtIHZlcnRleFNoYWRlclRleHQgLSBUaGUgdmVydGV4IHNoYWRlciBzb3VyY2UgY29kZSBmb3IgZXJyb3IgcmVwb3J0aW5nXG4gICAqIEBwYXJhbSBmcmFnbWVudFNoYWRlclRleHQgLSBUaGUgZnJhZ21lbnQgc2hhZGVyIHNvdXJjZSBjb2RlIGZvciBlcnJvciByZXBvcnRpbmdcbiAgICogQHJldHVybnMgVHJ1ZSBpZiBsaW5raW5nIHN1Y2NlZWRlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBwcml2YXRlIF9fY2hlY2tTaGFkZXJQcm9ncmFtTGlua1N0YXR1cyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcsXG4gICAgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtLFxuICAgIHZlcnRleFNoYWRlclRleHQ6IHN0cmluZyxcbiAgICBmcmFnbWVudFNoYWRlclRleHQ6IHN0cmluZ1xuICApOiBib29sZWFuIHtcbiAgICBjb25zdCBnbHcgPSB0aGlzLl9fZ2x3ITtcbiAgICBjb25zdCBnbCA9IGdsdyEuZ2V0UmF3Q29udGV4dCgpO1xuXG4gICAgLy8gSWYgY3JlYXRpbmcgdGhlIHNoYWRlciBwcm9ncmFtIGZhaWxlZCwgYWxlcnRcbiAgICBpZiAoSXMuZmFsc2UoZ2wuZ2V0UHJvZ3JhbVBhcmFtZXRlcihzaGFkZXJQcm9ncmFtLCBnbC5MSU5LX1NUQVRVUykpICYmIElzLmZhbHNlKGdsLmlzQ29udGV4dExvc3QoKSkpIHtcbiAgICAgIGVuZ2luZS5sb2dnZXIuaW5mbyhgTWF0ZXJpYWxUeXBlTmFtZTogJHttYXRlcmlhbFR5cGVOYW1lfWApO1xuICAgICAgZW5naW5lLmxvZ2dlci5pbmZvKE1pc2NVdGlsLmFkZExpbmVOdW1iZXJUb0NvZGUoJ1ZlcnRleCBTaGFkZXI6JykpO1xuICAgICAgZW5naW5lLmxvZ2dlci5pbmZvKE1pc2NVdGlsLmFkZExpbmVOdW1iZXJUb0NvZGUodmVydGV4U2hhZGVyVGV4dCkpO1xuICAgICAgZW5naW5lLmxvZ2dlci5pbmZvKE1pc2NVdGlsLmFkZExpbmVOdW1iZXJUb0NvZGUoJ0ZyYWdtZW50IFNoYWRlcjonKSk7XG4gICAgICBlbmdpbmUubG9nZ2VyLmluZm8oTWlzY1V0aWwuYWRkTGluZU51bWJlclRvQ29kZShmcmFnbWVudFNoYWRlclRleHQpKTtcbiAgICAgIGNvbnN0IGxvZyA9IGdsLmdldFByb2dyYW1JbmZvTG9nKHNoYWRlclByb2dyYW0pO1xuICAgICAgZW5naW5lLmxvZ2dlci5lcnJvcihgVW5hYmxlIHRvIGluaXRpYWxpemUgdGhlIHNoYWRlciBwcm9ncmFtOiAke2xvZ31gKTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIHVuaWZvcm0gbG9jYXRpb25zIGZvciBhIHNoYWRlciBwcm9ncmFtIGJhc2VkIG9uIHNoYWRlciBzZW1hbnRpY3MgaW5mb3JtYXRpb24uXG4gICAqIFRoaXMgbWV0aG9kIGV4dHJhY3RzIHVuaWZvcm0gbG9jYXRpb25zIGZyb20gdGhlIGNvbXBpbGVkIHNoYWRlciBwcm9ncmFtIGFuZCBzdG9yZXMgdGhlbVxuICAgKiBmb3IgZWZmaWNpZW50IGFjY2VzcyBkdXJpbmcgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gY29uZmlnIC0gQ29uZmlndXJhdGlvbiBmb3IgdGhlIHNoYWRlciBwcm9ncmFtXG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtVWlkIC0gVGhlIGhhbmRsZSBvZiB0aGUgc2hhZGVyIHByb2dyYW1cbiAgICogQHBhcmFtIGluZm9BcnJheSAtIEFycmF5IG9mIHNoYWRlciBzZW1hbnRpY3MgaW5mb3JtYXRpb25cbiAgICogQHJldHVybnMgVGhlIFdlYkdMIHByb2dyYW0gb2JqZWN0IHdpdGggY29uZmlndXJlZCB1bmlmb3JtIGxvY2F0aW9uc1xuICAgKi9cbiAgc2V0dXBVbmlmb3JtTG9jYXRpb25zKFxuICAgIGNvbmZpZzogQ29uZmlnLFxuICAgIHNoYWRlclByb2dyYW1VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgaW5mb0FycmF5OiBTaGFkZXJTZW1hbnRpY3NJbmZvW11cbiAgKTogV2ViR0xQcm9ncmFtIHtcbiAgICBjb25zdCBnbHcgPSB0aGlzLl9fZ2x3ITtcbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0KCk7XG4gICAgY29uc3Qgc2hhZGVyUHJvZ3JhbSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShzaGFkZXJQcm9ncmFtVWlkKSBhcyBSbldlYkdMUHJvZ3JhbTtcblxuICAgIGNvbnN0IGluZm9BcnJheUxlbiA9IGluZm9BcnJheS5sZW5ndGg7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbmZvQXJyYXlMZW47IGkrKykge1xuICAgICAgY29uc3QgaW5mbyA9IGluZm9BcnJheVtpXTtcbiAgICAgIHNoYWRlclByb2dyYW0uX3NoYWRlclNlbWFudGljc0luZm9NYXAuc2V0KGluZm8uc2VtYW50aWMsIGluZm8pO1xuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgaW5mb0FycmF5TGVuOyBpKyspIHtcbiAgICAgIGNvbnN0IGluZm8gPSBpbmZvQXJyYXlbaV07XG4gICAgICBjb25zdCBpc1VuaWZvcm1FeGlzdCA9IGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSB8fCBDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGluZm8uY29tcG9zaXRpb25UeXBlKTtcblxuICAgICAgaWYgKGlzVW5pZm9ybUV4aXN0KSB7XG4gICAgICAgIGNvbnN0IHNlbWFudGljU2luZ3VsYXIgPSBpbmZvLnNlbWFudGljO1xuXG4gICAgICAgIGNvbnN0IGlkZW50aWZpZXIgPSBzZW1hbnRpY1Npbmd1bGFyO1xuXG4gICAgICAgIGNvbnN0IHNoYWRlclZhck5hbWUgPSBgdV8ke2luZm8uc2VtYW50aWN9YDtcblxuICAgICAgICBjb25zdCBsb2NhdGlvbiA9IGdsLmdldFVuaWZvcm1Mb2NhdGlvbihzaGFkZXJQcm9ncmFtLCBzaGFkZXJWYXJOYW1lKTtcbiAgICAgICAgY29uc3QgX3NoYWRlclByb2dyYW0gPSBzaGFkZXJQcm9ncmFtIGFzIGFueTtcbiAgICAgICAgX3NoYWRlclByb2dyYW1baWRlbnRpZmllcl0gPSBsb2NhdGlvbjtcbiAgICAgICAgaWYgKGxvY2F0aW9uID09IG51bGwgJiYgY29uZmlnLmNnQXBpRGVidWdDb25zb2xlT3V0cHV0KSB7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQuaW5mbyhcbiAgICAgICAgICAgIGBDYW4gbm90IGdldCB0aGUgdW5pZm9ybSBsb2NhdGlvbjogJHtzaGFkZXJWYXJOYW1lfS4gVGhlIHVuaWZvcm0gbWF5IGJlIHVudXNlZCBieSBvdGhlciBjb2RlIHNvIGltcGxpY2l0bHkgcmVtb3ZlZC5gXG4gICAgICAgICAgKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBzaGFkZXJQcm9ncmFtO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYmFzaWMgdW5pZm9ybSBsb2NhdGlvbnMgcmVxdWlyZWQgZm9yIGRhdGEgdGV4dHVyZSBvcGVyYXRpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbVVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIHNoYWRlciBwcm9ncmFtIHRvIGNvbmZpZ3VyZVxuICAgKi9cbiAgc2V0dXBCYXNpY1VuaWZvcm1Mb2NhdGlvbnMoc2hhZGVyUHJvZ3JhbVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IHNoYWRlclByb2dyYW0gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2Uoc2hhZGVyUHJvZ3JhbVVpZCkgYXMgUm5XZWJHTFByb2dyYW07XG4gICAgY29uc3QgZ2wgPSB0aGlzLmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyIS5nZXRSYXdDb250ZXh0KCk7XG4gICAgKHNoYWRlclByb2dyYW0gYXMgYW55KS5kYXRhVGV4dHVyZSA9IGdsLmdldFVuaWZvcm1Mb2NhdGlvbihzaGFkZXJQcm9ncmFtLCAndV9kYXRhVGV4dHVyZScpO1xuICAgIChzaGFkZXJQcm9ncmFtIGFzIGFueSkuY3VycmVudENvbXBvbmVudFNJRHMgPSBnbC5nZXRVbmlmb3JtTG9jYXRpb24oc2hhZGVyUHJvZ3JhbSwgJ3VfY3VycmVudENvbXBvbmVudFNJRHMnKTtcbiAgICAoc2hhZGVyUHJvZ3JhbSBhcyBhbnkpLmxpZ2h0Q2x1c3RlclZpZXcgPSBnbC5nZXRVbmlmb3JtTG9jYXRpb24oc2hhZGVyUHJvZ3JhbSwgJ3VfbGlnaHRDbHVzdGVyVmlldycpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgYSB1bmlmb3JtIHZhbHVlIGZvciB0ZXh0dXJlIGJpbmRpbmcgYW5kIGJpbmRzIHRoZSB0ZXh0dXJlIHRvIHRoZSBhcHByb3ByaWF0ZSBzbG90LlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbV8gLSBUaGUgc2hhZGVyIHByb2dyYW0gdG8gc2V0IHRoZSB1bmlmb3JtIGZvclxuICAgKiBAcGFyYW0gc2VtYW50aWNTdHIgLSBUaGUgc2VtYW50aWMgc3RyaW5nIGlkZW50aWZ5aW5nIHRoZSB1bmlmb3JtXG4gICAqIEBwYXJhbSB2YWx1ZSAtIFRoZSB2YWx1ZSBhcnJheSBjb250YWluaW5nIHRleHR1cmUgc2xvdCBpbmRleCBhbmQgdGV4dHVyZSBkYXRhXG4gICAqL1xuICBzZXRVbmlmb3JtMWlGb3JUZXh0dXJlKHNoYWRlclByb2dyYW1fOiBXZWJHTFByb2dyYW0sIHNlbWFudGljU3RyOiBzdHJpbmcsIHZhbHVlOiBhbnkpIHtcbiAgICBjb25zdCBzaGFkZXJQcm9ncmFtID0gc2hhZGVyUHJvZ3JhbV8gYXMgUm5XZWJHTFByb2dyYW07XG4gICAgY29uc3QgaW5mbyA9IHNoYWRlclByb2dyYW0uX3NoYWRlclNlbWFudGljc0luZm9NYXAuZ2V0KHNlbWFudGljU3RyKTtcbiAgICBpZiAoaW5mbyA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIC8vIFNhbXBsZXIgdW5pZm9ybXMga2VlcCB0aGVpciB2YWx1ZSBpbiB0aGUgcHJvZ3JhbSBvYmplY3QsIGFuZCBtYXRlcmlhbHMgc2hhcmluZyBhIHByb2dyYW1cbiAgICAvLyB1c3VhbGx5IHVzZSB0aGUgc2FtZSB0ZXh0dXJlIHVuaXQsIHNvIHNraXAgdGhlIEdMIGNhbGwgd2hlbiB0aGUgdW5pdCBpcyB1bmNoYW5nZWQuXG4gICAgLy8gV2l0aCB0aG91c2FuZHMgb2YgbWF0ZXJpYWxzIHRoaXMgY2FsbCB3YXMgaXNzdWVkIGZvciBldmVyeSB0ZXh0dXJlIG9mIGV2ZXJ5IG1hdGVyaWFsIHBlciBmcmFtZS5cbiAgICBsZXQgdGV4dHVyZVVuaXRzID0gc2hhZGVyUHJvZ3JhbS5fdGV4dHVyZVVuaXRzT2ZTYW1wbGVycztcbiAgICBpZiAodGV4dHVyZVVuaXRzID09IG51bGwpIHtcbiAgICAgIHRleHR1cmVVbml0cyA9IG5ldyBNYXAoKTtcbiAgICAgIHNoYWRlclByb2dyYW0uX3RleHR1cmVVbml0c09mU2FtcGxlcnMgPSB0ZXh0dXJlVW5pdHM7XG4gICAgfVxuICAgIGNvbnN0IHRleHR1cmVVbml0ID0gdmFsdWVbMF07XG4gICAgaWYgKHRleHR1cmVVbml0cy5nZXQoc2VtYW50aWNTdHIpICE9PSB0ZXh0dXJlVW5pdCkge1xuICAgICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgICBjb25zdCBsb2M6IFdlYkdMVW5pZm9ybUxvY2F0aW9uID0gKHNoYWRlclByb2dyYW0gYXMgYW55KVtzZW1hbnRpY1N0cl07XG4gICAgICBnbC51bmlmb3JtMWkobG9jLCB0ZXh0dXJlVW5pdCk7XG4gICAgICB0ZXh0dXJlVW5pdHMuc2V0KHNlbWFudGljU3RyLCB0ZXh0dXJlVW5pdCk7XG4gICAgfVxuICAgIHRoaXMuYmluZFRleHR1cmUoaW5mbywgdmFsdWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgYSB1bmlmb3JtIHZhbHVlIGluIHRoZSBzaGFkZXIgcHJvZ3JhbSB3aXRoIGF1dG9tYXRpYyB0eXBlIGRldGVjdGlvbiBhbmQgY29udmVyc2lvbi5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB2YXJpb3VzIGNvbXBvc2l0aW9uIHR5cGVzIGluY2x1ZGluZyBtYXRyaWNlcywgdmVjdG9ycywgYW5kIHRleHR1cmVzLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbV8gLSBUaGUgc2hhZGVyIHByb2dyYW0gdG8gc2V0IHRoZSB1bmlmb3JtIGZvclxuICAgKiBAcGFyYW0gc2VtYW50aWNTdHIgLSBUaGUgc2VtYW50aWMgc3RyaW5nIGlkZW50aWZ5aW5nIHRoZSB1bmlmb3JtXG4gICAqIEBwYXJhbSBmaXJzdFRpbWUgLSBXaGV0aGVyIHRoaXMgaXMgdGhlIGZpcnN0IHRpbWUgc2V0dGluZyB0aGlzIHVuaWZvcm1cbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIHZhbHVlIHRvIHNldCAoY2FuIGJlIHNjYWxhciwgdmVjdG9yLCBtYXRyaXgsIG9yIHRleHR1cmUgZGF0YSlcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgdW5pZm9ybSB3YXMgc3VjY2Vzc2Z1bGx5IHNldCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBzZXRVbmlmb3JtVmFsdWUoc2hhZGVyUHJvZ3JhbV86IFdlYkdMUHJvZ3JhbSwgc2VtYW50aWNTdHI6IHN0cmluZywgX2ZpcnN0VGltZTogYm9vbGVhbiwgdmFsdWU6IGFueSkge1xuICAgIGNvbnN0IHNoYWRlclByb2dyYW0gPSBzaGFkZXJQcm9ncmFtXyBhcyBSbldlYkdMUHJvZ3JhbTtcbiAgICBjb25zdCBpbmZvID0gc2hhZGVyUHJvZ3JhbS5fc2hhZGVyU2VtYW50aWNzSW5mb01hcC5nZXQoc2VtYW50aWNTdHIpO1xuICAgIGlmIChpbmZvID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICBsZXQgc2V0QXNNYXRyaXggPSBmYWxzZTtcbiAgICBsZXQgY29tcG9uZW50TnVtYmVyID0gMDtcbiAgICBpZiAoaW5mby5jb21wb3NpdGlvblR5cGUgPT09IENvbXBvc2l0aW9uVHlwZS5NYXQzKSB7XG4gICAgICBzZXRBc01hdHJpeCA9IHRydWU7XG4gICAgICBjb21wb25lbnROdW1iZXIgPSAzO1xuICAgIH0gZWxzZSBpZiAoaW5mby5jb21wb3NpdGlvblR5cGUgPT09IENvbXBvc2l0aW9uVHlwZS5NYXQ0KSB7XG4gICAgICBzZXRBc01hdHJpeCA9IHRydWU7XG4gICAgICBjb21wb25lbnROdW1iZXIgPSA0O1xuICAgIH0gZWxzZSBpZiAoaW5mby5jb21wb3NpdGlvblR5cGUgPT09IENvbXBvc2l0aW9uVHlwZS5NYXQzQXJyYXkpIHtcbiAgICAgIHNldEFzTWF0cml4ID0gdHJ1ZTtcbiAgICAgIGNvbXBvbmVudE51bWJlciA9IDM7XG4gICAgfSBlbHNlIGlmIChpbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLk1hdDRBcnJheSkge1xuICAgICAgc2V0QXNNYXRyaXggPSB0cnVlO1xuICAgICAgY29tcG9uZW50TnVtYmVyID0gNDtcbiAgICB9IGVsc2Uge1xuICAgICAgY29tcG9uZW50TnVtYmVyID0gaW5mby5jb21wb3NpdGlvblR5cGUhLmdldE51bWJlck9mQ29tcG9uZW50cygpO1xuICAgIH1cblxuICAgIGNvbnN0IGlzQ29tcG9zaXRpb25UeXBlQXJyYXkgPVxuICAgICAgaW5mby5jb21wb3NpdGlvblR5cGUgPT09IENvbXBvc2l0aW9uVHlwZS5TY2FsYXJBcnJheSB8fFxuICAgICAgaW5mby5jb21wb3NpdGlvblR5cGUgPT09IENvbXBvc2l0aW9uVHlwZS5WZWM0QXJyYXkgfHxcbiAgICAgIGluZm8uY29tcG9zaXRpb25UeXBlID09PSBDb21wb3NpdGlvblR5cGUuVmVjM0FycmF5IHx8XG4gICAgICBpbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzJBcnJheTtcbiAgICBjb25zdCBpc0NvbXBvc2l0aW9uVHlwZVRleHR1cmUgPSBDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGluZm8uY29tcG9zaXRpb25UeXBlKTtcbiAgICBjb25zdCBrZXkgPSBzZW1hbnRpY1N0cjtcblxuICAgIGxldCB1cGRhdGVkID0gZmFsc2U7XG4gICAgaWYgKGlzQ29tcG9zaXRpb25UeXBlVGV4dHVyZSkge1xuICAgICAgdXBkYXRlZCA9IHRoaXMuc2V0VW5pZm9ybVZhbHVlSW5uZXIoc2hhZGVyUHJvZ3JhbV8sIGtleSwgaW5mbywgc2V0QXNNYXRyaXgsIGNvbXBvbmVudE51bWJlciwgZmFsc2UsIHtcbiAgICAgICAgeDogdmFsdWVbMF0sXG4gICAgICB9KTtcbiAgICAgIHRoaXMuYmluZFRleHR1cmUoaW5mbywgdmFsdWUpO1xuICAgIH0gZWxzZSBpZiAoaXNDb21wb3NpdGlvblR5cGVBcnJheSkge1xuICAgICAgaWYgKHZhbHVlLl92ID09IG51bGwpIHtcbiAgICAgICAgdXBkYXRlZCA9IHRoaXMuc2V0VW5pZm9ybVZhbHVlSW5uZXIoc2hhZGVyUHJvZ3JhbV8sIGtleSwgaW5mbywgc2V0QXNNYXRyaXgsIGNvbXBvbmVudE51bWJlciwgdHJ1ZSwge1xuICAgICAgICAgIHg6IHZhbHVlLFxuICAgICAgICB9KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHVwZGF0ZWQgPSB0aGlzLnNldFVuaWZvcm1WYWx1ZUlubmVyKHNoYWRlclByb2dyYW1fLCBrZXksIGluZm8sIHNldEFzTWF0cml4LCBjb21wb25lbnROdW1iZXIsIHRydWUsIHtcbiAgICAgICAgICB4OiB2YWx1ZS5fdixcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfSBlbHNlIGlmIChpbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlNjYWxhcikge1xuICAgICAgaWYgKHZhbHVlLl92ID09IG51bGwpIHtcbiAgICAgICAgdXBkYXRlZCA9IHRoaXMuc2V0VW5pZm9ybVZhbHVlSW5uZXIoc2hhZGVyUHJvZ3JhbV8sIGtleSwgaW5mbywgc2V0QXNNYXRyaXgsIGNvbXBvbmVudE51bWJlciwgZmFsc2UsIHtcbiAgICAgICAgICB4OiB2YWx1ZSxcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB1cGRhdGVkID0gdGhpcy5zZXRVbmlmb3JtVmFsdWVJbm5lcihzaGFkZXJQcm9ncmFtXywga2V5LCBpbmZvLCBzZXRBc01hdHJpeCwgY29tcG9uZW50TnVtYmVyLCB0cnVlLCB7XG4gICAgICAgICAgeDogdmFsdWUuX3YsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICAvLyBpZiBDb21wb3NpdGlvblR5cGUuVmVjKnxNYXQqLCB0aGVuLi4uXG4gICAgICBpZiAodmFsdWUuX3YgPT0gbnVsbCkge1xuICAgICAgICB1cGRhdGVkID0gdGhpcy5zZXRVbmlmb3JtVmFsdWVJbm5lcihzaGFkZXJQcm9ncmFtXywga2V5LCBpbmZvLCBzZXRBc01hdHJpeCwgY29tcG9uZW50TnVtYmVyLCBmYWxzZSwgdmFsdWUpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdXBkYXRlZCA9IHRoaXMuc2V0VW5pZm9ybVZhbHVlSW5uZXIoc2hhZGVyUHJvZ3JhbV8sIGtleSwgaW5mbywgc2V0QXNNYXRyaXgsIGNvbXBvbmVudE51bWJlciwgdHJ1ZSwge1xuICAgICAgICAgIHg6IHZhbHVlLl92LFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gdXBkYXRlZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyB0ZXh0dXJlcyBhbmQgc2FtcGxlcnMgYmFzZWQgb24gdGhlIGNvbXBvc2l0aW9uIHR5cGUgaW5mb3JtYXRpb24uXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgZGlmZmVyZW50IHRleHR1cmUgdHlwZXMgaW5jbHVkaW5nIDJELCBjdWJlLCBhbmQgdGV4dHVyZSBhcnJheXMuXG4gICAqXG4gICAqIEBwYXJhbSBpbmZvIC0gVGhlIHNoYWRlciBzZW1hbnRpY3MgaW5mbyBjb250YWluaW5nIGNvbXBvc2l0aW9uIHR5cGUgZGV0YWlsc1xuICAgKiBAcGFyYW0gdmFsdWUgLSBBcnJheSBjb250YWluaW5nIHRleHR1cmUgc2xvdCwgdGV4dHVyZSBvYmplY3QsIGFuZCBzYW1wbGVyXG4gICAqL1xuICBiaW5kVGV4dHVyZShpbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvLCB2YWx1ZTogW251bWJlciwgQWJzdHJhY3RUZXh0dXJlLCBTYW1wbGVyXSkge1xuICAgIGlmIChcbiAgICAgIGluZm8uY29tcG9zaXRpb25UeXBlID09PSBDb21wb3NpdGlvblR5cGUuVGV4dHVyZTJEIHx8XG4gICAgICBpbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRFNoYWRvd1xuICAgICkge1xuICAgICAgdGhpcy5iaW5kVGV4dHVyZTJEKHZhbHVlWzBdLCB2YWx1ZVsxXS5fdGV4dHVyZVJlc291cmNlVWlkKTtcbiAgICAgIGlmICh2YWx1ZVsyXSAhPSBudWxsKSB7XG4gICAgICAgIC8vIHZhbHVlWzJdIG11c3QgYmUgU2FtcGxlciBvYmplY3RcbiAgICAgICAgdGhpcy5iaW5kVGV4dHVyZVNhbXBsZXIodmFsdWVbMF0sIHZhbHVlWzJdLl9zYW1wbGVyUmVzb3VyY2VVaWQpO1xuICAgICAgICAvLyB9IGVsc2Uge1xuICAgICAgICAvLyAgIHRoaXMuYmluZFRleHR1cmVTYW1wbGVyKHZhbHVlWzBdLCAtMSk7XG4gICAgICAgIC8vIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGlmIChpbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCkge1xuICAgICAgICAgIGNvbnN0IHNhbXBsZXJVaWQgPSB0aGlzLmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJDbGFtcFRvRWRnZUxpbmVhcigpO1xuICAgICAgICAgIHRoaXMuYmluZFRleHR1cmVTYW1wbGVyKHZhbHVlWzBdLCBzYW1wbGVyVWlkKTtcbiAgICAgICAgfSBlbHNlIGlmIChpbmZvLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRFNoYWRvdykge1xuICAgICAgICAgIGNvbnN0IHNhbXBsZXJVaWQgPSB0aGlzLmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJTaGFkb3coKTtcbiAgICAgICAgICB0aGlzLmJpbmRUZXh0dXJlU2FtcGxlcih2YWx1ZVswXSwgc2FtcGxlclVpZCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKGluZm8uY29tcG9zaXRpb25UeXBlID09PSBDb21wb3NpdGlvblR5cGUuVGV4dHVyZUN1YmUpIHtcbiAgICAgIHRoaXMuYmluZFRleHR1cmVDdWJlKHZhbHVlWzBdLCB2YWx1ZVsxXS5fdGV4dHVyZVJlc291cmNlVWlkKTtcbiAgICAgIGlmICh2YWx1ZVsyXSAhPSBudWxsKSB7XG4gICAgICAgIC8vIHZhbHVlWzJdIG11c3QgYmUgU2FtcGxlciBvYmplY3RcbiAgICAgICAgdGhpcy5iaW5kVGV4dHVyZVNhbXBsZXIodmFsdWVbMF0sIHZhbHVlWzJdLl9zYW1wbGVyUmVzb3VyY2VVaWQpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgLy8gdGhpcy5iaW5kVGV4dHVyZVNhbXBsZXIodmFsdWVbMF0sIC0xKTtcbiAgICAgICAgY29uc3QgdGV4dHVyZUN1YmUgPSB2YWx1ZVsxXSBhcyBDdWJlVGV4dHVyZTtcbiAgICAgICAgLy8gY29uc3Qgc2FtcGxlclVpZCA9IHRoaXMuY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclJlcGVhdFRyaUxpbmVhcigpO1xuICAgICAgICB0aGlzLmJpbmRUZXh0dXJlU2FtcGxlcih2YWx1ZVswXSwgdGV4dHVyZUN1YmUuX3JlY29tbWVuZGVkVGV4dHVyZVNhbXBsZXI/Ll9zYW1wbGVyUmVzb3VyY2VVaWQgPz8gLTEpO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoaW5mby5jb21wb3NpdGlvblR5cGUgPT09IENvbXBvc2l0aW9uVHlwZS5UZXh0dXJlMkRBcnJheSkge1xuICAgICAgdGhpcy5iaW5kVGV4dHVyZTJEQXJyYXkodmFsdWVbMF0sIHZhbHVlWzFdLl90ZXh0dXJlUmVzb3VyY2VVaWQpO1xuICAgICAgaWYgKHZhbHVlWzJdICE9IG51bGwpIHtcbiAgICAgICAgLy8gdmFsdWVbMl0gbXVzdCBiZSBTYW1wbGVyIG9iamVjdFxuICAgICAgICB0aGlzLmJpbmRUZXh0dXJlU2FtcGxlcih2YWx1ZVswXSwgdmFsdWVbMl0uX3NhbXBsZXJSZXNvdXJjZVVpZCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCBzYW1wbGVyVWlkID0gdGhpcy5jcmVhdGVPckdldFRleHR1cmVTYW1wbGVyQ2xhbXBUb0VkZ2VMaW5lYXIoKTtcbiAgICAgICAgdGhpcy5iaW5kVGV4dHVyZVNhbXBsZXIodmFsdWVbMF0sIHNhbXBsZXJVaWQpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgZm9yIHNldHRpbmcgdW5pZm9ybSB2YWx1ZXMgd2l0aCBwcm9wZXIgV2ViR0wgY2FsbHMgYmFzZWQgb24gZGF0YSB0eXBlLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHRoZSBhY3R1YWwgV2ViR0wgdW5pZm9ybSogY2FsbHMgd2l0aCBhcHByb3ByaWF0ZSB0eXBlIGNvbnZlcnNpb24uXG4gICAqXG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtIC0gVGhlIHNoYWRlciBwcm9ncmFtIHRvIHNldCB0aGUgdW5pZm9ybSBmb3JcbiAgICogQHBhcmFtIHNlbWFudGljU3RyIC0gVGhlIHNlbWFudGljIHN0cmluZyBpZGVudGlmeWluZyB0aGUgdW5pZm9ybVxuICAgKiBAcGFyYW0gaW5mbyAtIFRoZSBzaGFkZXIgc2VtYW50aWNzIGluZm9ybWF0aW9uXG4gICAqIEBwYXJhbSBpc01hdHJpeCAtIFdoZXRoZXIgdGhlIHZhbHVlIGlzIGEgbWF0cml4XG4gICAqIEBwYXJhbSBjb21wb25lbnROdW1iZXIgLSBOdW1iZXIgb2YgY29tcG9uZW50cyBpbiB0aGUgdmFsdWVcbiAgICogQHBhcmFtIGlzVmVjdG9yIC0gV2hldGhlciB0aGUgdmFsdWUgaXMgYSB2ZWN0b3IvYXJyYXlcbiAgICogQHBhcmFtIHBhcmFtNiAtIE9iamVjdCBjb250YWluaW5nIHRoZSB2YWx1ZSBjb21wb25lbnRzXG4gICAqIEBwYXJhbSBwYXJhbTYueCAtIFByaW1hcnkgdmFsdWUgY29tcG9uZW50XG4gICAqIEBwYXJhbSBwYXJhbTYueSAtIFNlY29uZCB2YWx1ZSBjb21wb25lbnQgKG9wdGlvbmFsKVxuICAgKiBAcGFyYW0gcGFyYW02LnogLSBUaGlyZCB2YWx1ZSBjb21wb25lbnQgKG9wdGlvbmFsKVxuICAgKiBAcGFyYW0gcGFyYW02LncgLSBGb3VydGggdmFsdWUgY29tcG9uZW50IChvcHRpb25hbClcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgdW5pZm9ybSB3YXMgc3VjY2Vzc2Z1bGx5IHNldCwgZmFsc2UgaWYgbG9jYXRpb24gbm90IGZvdW5kXG4gICAqL1xuICBzZXRVbmlmb3JtVmFsdWVJbm5lcihcbiAgICBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0sXG4gICAgc2VtYW50aWNTdHI6IHN0cmluZyxcbiAgICBpbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvLFxuICAgIGlzTWF0cml4OiBib29sZWFuLFxuICAgIGNvbXBvbmVudE51bWJlcjogbnVtYmVyLFxuICAgIGlzVmVjdG9yOiBib29sZWFuLFxuICAgIHtcbiAgICAgIHgsXG4gICAgICB5LFxuICAgICAgeixcbiAgICAgIHcsXG4gICAgfToge1xuICAgICAgeDogbnVtYmVyIHwgQXJyYXlUeXBlIHwgYm9vbGVhbjtcbiAgICAgIHk/OiBudW1iZXIgfCBib29sZWFuO1xuICAgICAgej86IG51bWJlciB8IGJvb2xlYW47XG4gICAgICB3PzogbnVtYmVyIHwgYm9vbGVhbjtcbiAgICB9XG4gICkge1xuICAgIGNvbnN0IGlkZW50aWZpZXIgPSBzZW1hbnRpY1N0cjtcbiAgICBjb25zdCBsb2M6IFdlYkdMVW5pZm9ybUxvY2F0aW9uID0gKHNoYWRlclByb2dyYW0gYXMgYW55KVtpZGVudGlmaWVyXTtcbiAgICBpZiAobG9jID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgdUxvY2F0aW9uOiBXZWJHTFVuaWZvcm1Mb2NhdGlvbiA9IGxvYztcblxuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpIGFzIGFueTtcblxuICAgIGlmIChpc01hdHJpeCkge1xuICAgICAgaWYgKGNvbXBvbmVudE51bWJlciA9PT0gNCkge1xuICAgICAgICBnbC51bmlmb3JtTWF0cml4NGZ2KHVMb2NhdGlvbiwgZmFsc2UsIHgpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZ2wudW5pZm9ybU1hdHJpeDNmdih1TG9jYXRpb24sIGZhbHNlLCB4KTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKGlzVmVjdG9yKSB7XG4gICAgICBjb25zdCBjb21wb25lbnRUeXBlID1cbiAgICAgICAgaW5mby5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkludCB8fFxuICAgICAgICBpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuU2hvcnQgfHxcbiAgICAgICAgaW5mby5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkJ5dGU7XG4gICAgICBpZiAoY29tcG9uZW50TnVtYmVyID09PSAxKSB7XG4gICAgICAgIGlmIChjb21wb25lbnRUeXBlKSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTFpdih1TG9jYXRpb24sIHgpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGdsLnVuaWZvcm0xZnYodUxvY2F0aW9uLCB4KTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIGlmIChjb21wb25lbnROdW1iZXIgPT09IDIpIHtcbiAgICAgICAgaWYgKGNvbXBvbmVudFR5cGUpIHtcbiAgICAgICAgICBnbC51bmlmb3JtMml2KHVMb2NhdGlvbiwgeCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTJmdih1TG9jYXRpb24sIHgpO1xuICAgICAgICB9XG4gICAgICB9IGVsc2UgaWYgKGNvbXBvbmVudE51bWJlciA9PT0gMykge1xuICAgICAgICBpZiAoY29tcG9uZW50VHlwZSkge1xuICAgICAgICAgIGdsLnVuaWZvcm0zaXYodUxvY2F0aW9uLCB4KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBnbC51bmlmb3JtM2Z2KHVMb2NhdGlvbiwgeCk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAoY29tcG9uZW50TnVtYmVyID09PSA0KSB7XG4gICAgICAgIGlmIChjb21wb25lbnRUeXBlKSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTRpdih1TG9jYXRpb24sIHgpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGdsLnVuaWZvcm00ZnYodUxvY2F0aW9uLCB4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBjb21wb25lbnRUeXBlID1cbiAgICAgICAgaW5mby5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkludCB8fFxuICAgICAgICBpbmZvLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuU2hvcnQgfHxcbiAgICAgICAgaW5mby5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkJ5dGU7XG4gICAgICBpZiAoY29tcG9uZW50TnVtYmVyID09PSAxKSB7XG4gICAgICAgIGlmIChjb21wb25lbnRUeXBlKSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTFpKHVMb2NhdGlvbiwgeCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTFmKHVMb2NhdGlvbiwgeCk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAoY29tcG9uZW50TnVtYmVyID09PSAyKSB7XG4gICAgICAgIGlmIChjb21wb25lbnRUeXBlKSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTJpKHVMb2NhdGlvbiwgeCwgeSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTJmKHVMb2NhdGlvbiwgeCwgeSk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAoY29tcG9uZW50TnVtYmVyID09PSAzKSB7XG4gICAgICAgIGlmIChjb21wb25lbnRUeXBlKSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTNpKHVMb2NhdGlvbiwgeCwgeSwgeik7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTNmKHVMb2NhdGlvbiwgeCwgeSwgeik7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAoY29tcG9uZW50TnVtYmVyID09PSA0KSB7XG4gICAgICAgIGlmIChjb21wb25lbnRUeXBlKSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTRpKHVMb2NhdGlvbiwgeCwgeSwgeiwgdyk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgZ2wudW5pZm9ybTRmKHVMb2NhdGlvbiwgeCwgeSwgeiwgdyk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25maWd1cmVzIHZlcnRleCBkYXRhIGZvciByZW5kZXJpbmcgYnkgc2V0dGluZyB1cCBWQU8gd2l0aCBWQk9zIGFuZCBJQk8uXG4gICAqIFRoaXMgbWV0aG9kIGJpbmRzIHZlcnRleCBhcnJheXMsIGluZGV4IGJ1ZmZlcnMsIGFuZCBjb25maWd1cmVzIHZlcnRleCBhdHRyaWJ1dGUgcG9pbnRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBoYW5kbGVzIC0gT2JqZWN0IGNvbnRhaW5pbmcgVkFPLCBJQk8sIGFuZCBWQk8gaGFuZGxlc1xuICAgKiBAcGFyYW0gaGFuZGxlcy52YW9IYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHZlcnRleCBhcnJheSBvYmplY3RcbiAgICogQHBhcmFtIGhhbmRsZXMuaWJvSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBpbmRleCBidWZmZXIgb2JqZWN0IChvcHRpb25hbClcbiAgICogQHBhcmFtIGhhbmRsZXMudmJvSGFuZGxlcyAtIEFycmF5IG9mIHZlcnRleCBidWZmZXIgb2JqZWN0IGhhbmRsZXNcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgb2JqZWN0IGNvbnRhaW5pbmcgdmVydGV4IGF0dHJpYnV0ZSBpbmZvcm1hdGlvblxuICAgKiBAcGFyYW0gaW5zdGFuY2VJREJ1ZmZlclVpZCAtIEhhbmRsZSB0byBpbnN0YW5jZSBJRCBidWZmZXIgZm9yIGluc3RhbmNlZCByZW5kZXJpbmcgKG9wdGlvbmFsKVxuICAgKiBAdGhyb3dzIEVycm9yIGlmIHJlcXVpcmVkIGJ1ZmZlcnMgYXJlIG5vdCBmb3VuZFxuICAgKi9cbiAgc2V0VmVydGV4RGF0YVRvUGlwZWxpbmUoXG4gICAge1xuICAgICAgdmFvSGFuZGxlLFxuICAgICAgaWJvSGFuZGxlLFxuICAgICAgdmJvSGFuZGxlcyxcbiAgICB9OiB7XG4gICAgICB2YW9IYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGU7XG4gICAgICBpYm9IYW5kbGU/OiBXZWJHTFJlc291cmNlSGFuZGxlO1xuICAgICAgdmJvSGFuZGxlczogQXJyYXk8V2ViR0xSZXNvdXJjZUhhbmRsZT47XG4gICAgfSxcbiAgICBwcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICBpbnN0YW5jZUlEQnVmZmVyVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWRcbiAgKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGNvbnN0IHZhbyA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh2YW9IYW5kbGUpIGFzIFdlYkdMVmVydGV4QXJyYXlPYmplY3RPRVM7XG5cbiAgICAvLyBWQU8gYmluZFxuICAgIHRoaXMuX19nbHchLmJpbmRWZXJ0ZXhBcnJheSh2YW8hKTtcblxuICAgIC8vIElCTyBiaW5kXG4gICAgaWYgKGlib0hhbmRsZSAhPSBudWxsKSB7XG4gICAgICBjb25zdCBpYm8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaWJvSGFuZGxlKSBhcyBXZWJHTEJ1ZmZlcjtcbiAgICAgIGlmIChpYm8gIT0gbnVsbCkge1xuICAgICAgICBnbC5iaW5kQnVmZmVyKGdsLkVMRU1FTlRfQVJSQVlfQlVGRkVSLCBpYm8pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdOb3RoaW5nIEVsZW1lbnQgQXJyYXkgQnVmZmVyIScpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIGJpbmQgdmVydGV4IGF0dHJpYnV0ZXMgdG8gVkJPJ3NcbiAgICB2Ym9IYW5kbGVzLmZvckVhY2goKHZib0hhbmRsZSwgaSkgPT4ge1xuICAgICAgY29uc3QgdmJvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHZib0hhbmRsZSkgYXMgV2ViR0xCdWZmZXI7XG4gICAgICBpZiAodmJvICE9IG51bGwpIHtcbiAgICAgICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIHZibyk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYE5vdGhpbmcgRWxlbWVudCBBcnJheSBCdWZmZXIgYXQgaW5kZXggJHtpfWApO1xuICAgICAgfVxuICAgICAgZ2wuZW5hYmxlVmVydGV4QXR0cmliQXJyYXkoVmVydGV4QXR0cmlidXRlLnRvQXR0cmlidXRlU2xvdEZyb21Kb2luZWRTdHJpbmcocHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljc1tpXSkpO1xuICAgICAgLy8gVGhlIGJpbmRpbmcga2luZCBmb2xsb3dzIHRoZSBzaGFkZXIgaW5wdXQgdHlwZSwgbm90IHRoZSBhY2Nlc3NvciBzdG9yYWdlIHR5cGUuXG4gICAgICAvLyBOb3JtYWxpemVkIGludGVnZXIgYWNjZXNzb3JzIChlLmcuIENPTE9SXzAgYXMgVU5TSUdORURfQllURSBub3JtYWxpemVkKSBmZWVkIGFcbiAgICAgIC8vIGZsb2F0aW5nLXBvaW50IHNoYWRlciBpbnB1dCBhbmQgbXVzdCB1c2UgdmVydGV4QXR0cmliUG9pbnRlci5cbiAgICAgIGNvbnN0IGlzSW50ZWdlclNoYWRlckF0dHJpYnV0ZSA9IFZlcnRleEF0dHJpYnV0ZS5mcm9tU3RyaW5nKFxuICAgICAgICBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzW2ldLnNwbGl0KCcuJylbMF1cbiAgICAgICkuaXNJbnRlZ2VyVHlwZTtcbiAgICAgIGlmIChpc0ludGVnZXJTaGFkZXJBdHRyaWJ1dGUpIHtcbiAgICAgICAgZ2wudmVydGV4QXR0cmliSVBvaW50ZXIoXG4gICAgICAgICAgVmVydGV4QXR0cmlidXRlLnRvQXR0cmlidXRlU2xvdEZyb21Kb2luZWRTdHJpbmcocHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljc1tpXSksXG4gICAgICAgICAgcHJpbWl0aXZlLmF0dHJpYnV0ZUNvbXBvc2l0aW9uVHlwZXNbaV0uZ2V0TnVtYmVyT2ZDb21wb25lbnRzKCksXG4gICAgICAgICAgcHJpbWl0aXZlLmF0dHJpYnV0ZUNvbXBvbmVudFR5cGVzW2ldLmluZGV4LFxuICAgICAgICAgIHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnNbaV0uYnl0ZVN0cmlkZSxcbiAgICAgICAgICAwXG4gICAgICAgICk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBnbC52ZXJ0ZXhBdHRyaWJQb2ludGVyKFxuICAgICAgICAgIFZlcnRleEF0dHJpYnV0ZS50b0F0dHJpYnV0ZVNsb3RGcm9tSm9pbmVkU3RyaW5nKHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3NbaV0pLFxuICAgICAgICAgIHByaW1pdGl2ZS5hdHRyaWJ1dGVDb21wb3NpdGlvblR5cGVzW2ldLmdldE51bWJlck9mQ29tcG9uZW50cygpLFxuICAgICAgICAgIHByaW1pdGl2ZS5hdHRyaWJ1dGVDb21wb25lbnRUeXBlc1tpXS5pbmRleCxcbiAgICAgICAgICBwcmltaXRpdmUuYXR0cmlidXRlQWNjZXNzb3JzW2ldLm5vcm1hbGl6ZWQsXG4gICAgICAgICAgcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1tpXS5ieXRlU3RyaWRlLFxuICAgICAgICAgIDBcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIC8vIFNldCBkZWZhdWx0IGludGVnZXIgdmFsdWVzIGZvciBpbnRlZ2VyIGF0dHJpYnV0ZXMgbm90IHByZXNlbnQgaW4gdGhlIHByaW1pdGl2ZS5cbiAgICAvLyBUaGlzIGlzIG5lY2Vzc2FyeSBiZWNhdXNlIFdlYkdMJ3MgZGVmYXVsdCBnZW5lcmljIHZlcnRleCBhdHRyaWJ1dGUgaXMgZmxvYXQgdHlwZSxcbiAgICAvLyB3aGljaCBjYXVzZXMgdHlwZSBtaXNtYXRjaCB3aXRoIGludGVnZXIgc2hhZGVyIGlucHV0cyAodXZlYzQsIGl2ZWM0KS5cbiAgICAvLyBOb3RlOiBkaXNhYmxlVmVydGV4QXR0cmliQXJyYXkgYWxvbmUgZG9lcyBub3QgYXZvaWQgdGhlIHR5cGUgY2hlY2suXG4gICAgZm9yIChjb25zdCBpbnRBdHRyIG9mIFZlcnRleEF0dHJpYnV0ZS5pbnRlZ2VyVHlwZUF0dHJpYnV0ZXMpIHtcbiAgICAgIGNvbnN0IHNsb3QgPSBpbnRBdHRyLmdldEF0dHJpYnV0ZVNsb3QoKTtcbiAgICAgIGNvbnN0IGhhc0F0dHJpYnV0ZSA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3Muc29tZShcbiAgICAgICAgc2VtYW50aWMgPT4gVmVydGV4QXR0cmlidXRlLnRvQXR0cmlidXRlU2xvdEZyb21Kb2luZWRTdHJpbmcoc2VtYW50aWMpID09PSBzbG90XG4gICAgICApO1xuICAgICAgaWYgKCFoYXNBdHRyaWJ1dGUpIHtcbiAgICAgICAgZ2wuZGlzYWJsZVZlcnRleEF0dHJpYkFycmF5KHNsb3QpO1xuICAgICAgICBnbC52ZXJ0ZXhBdHRyaWJJNHVpKHNsb3QsIDAsIDAsIDAsIDApO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vLyBmb3IgSW5zdGFuY2VJREJ1ZmZlclxuICAgIGlmIChpbnN0YW5jZUlEQnVmZmVyVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgY29uc3QgaW5zdGFuY2VJREJ1ZmZlciA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShpbnN0YW5jZUlEQnVmZmVyVWlkKSBhcyBXZWJHTEJ1ZmZlcjtcbiAgICAgIGlmIChpbnN0YW5jZUlEQnVmZmVyICE9IG51bGwpIHtcbiAgICAgICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIGluc3RhbmNlSURCdWZmZXIpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdOb3RoaW5nIEVsZW1lbnQgQXJyYXkgQnVmZmVyIGF0IGluZGV4Jyk7XG4gICAgICB9XG4gICAgICBnbC5lbmFibGVWZXJ0ZXhBdHRyaWJBcnJheShWZXJ0ZXhBdHRyaWJ1dGUuSW5zdGFuY2UuZ2V0QXR0cmlidXRlU2xvdCgpKTtcbiAgICAgIGdsLnZlcnRleEF0dHJpYklQb2ludGVyKFxuICAgICAgICBWZXJ0ZXhBdHRyaWJ1dGUuSW5zdGFuY2UuZ2V0QXR0cmlidXRlU2xvdCgpLFxuICAgICAgICBDb21wb3NpdGlvblR5cGUuVmVjNC5nZXROdW1iZXJPZkNvbXBvbmVudHMoKSxcbiAgICAgICAgQ29tcG9uZW50VHlwZS5VbnNpZ25lZEludC5pbmRleCxcbiAgICAgICAgMCxcbiAgICAgICAgMFxuICAgICAgKTtcbiAgICAgIHRoaXMuX19nbHchLnZlcnRleEF0dHJpYkRpdmlzb3IoVmVydGV4QXR0cmlidXRlLkluc3RhbmNlLmdldEF0dHJpYnV0ZVNsb3QoKSwgMSk7XG4gICAgfVxuXG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIG51bGwpO1xuICAgIHRoaXMuX19nbHchLmJpbmRWZXJ0ZXhBcnJheShudWxsKTtcblxuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbmZpZ3VyZXMgYSBtdWx0aS1kcmF3IGdyb3VwJ3MgVkFPIHdpdGggdGhlIG1lcmdlZCB2ZXJ0ZXggYnVmZmVycywgdGhlIG1lcmdlZFxuICAgKiB1aW50MzIgaW5kZXggYnVmZmVyLCBhbmQgdGhlIHBlci12ZXJ0ZXggaW5zdGFuY2VCYXNlIGF0dHJpYnV0ZSAoZGl2aXNvciAwKS5cbiAgICpcbiAgICogQHBhcmFtIGdyb3VwIC0gVGhlIG11bHRpLWRyYXcgZ3JvdXAgd2hvc2UgdmVydGV4SGFuZGxlcy92ZXJ0aWNlcyBhcmUgYWxyZWFkeSBjcmVhdGVkXG4gICAqL1xuICBzZXRNdWx0aURyYXdWZXJ0ZXhEYXRhVG9QaXBlbGluZShcbiAgICBncm91cDogTXVsdGlEcmF3R3JvdXAsXG4gICAgdmFvSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlID0gZ3JvdXAudmVydGV4SGFuZGxlcz8udmFvSGFuZGxlID8/IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkLFxuICAgIHVzZU1hdGVyaWFsU2lkQXR0cmlidXRlID0gdHJ1ZVxuICApOiB2b2lkIHtcbiAgICBjb25zdCBoYW5kbGVzID0gZ3JvdXAudmVydGV4SGFuZGxlcztcbiAgICBpZiAoaGFuZGxlcyA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgY29uc3QgdmFvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHZhb0hhbmRsZSkgYXMgV2ViR0xWZXJ0ZXhBcnJheU9iamVjdDtcbiAgICB0aGlzLl9fZ2x3IS5iaW5kVmVydGV4QXJyYXkodmFvKTtcblxuICAgIGlmIChoYW5kbGVzLmlib0hhbmRsZSAhPSBudWxsKSB7XG4gICAgICBjb25zdCBpYm8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaGFuZGxlcy5pYm9IYW5kbGUpIGFzIFdlYkdMQnVmZmVyO1xuICAgICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgaWJvKTtcbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGdyb3VwLmF0dHJpYnV0ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGF0dHJpYnV0ZSA9IGdyb3VwLmF0dHJpYnV0ZXNbaV07XG4gICAgICBjb25zdCB2Ym8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaGFuZGxlcy52Ym9IYW5kbGVzW2ldKSBhcyBXZWJHTEJ1ZmZlcjtcbiAgICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCB2Ym8pO1xuICAgICAgY29uc3Qgc2xvdCA9IFZlcnRleEF0dHJpYnV0ZS50b0F0dHJpYnV0ZVNsb3RGcm9tSm9pbmVkU3RyaW5nKGF0dHJpYnV0ZS5zZW1hbnRpYyk7XG4gICAgICBnbC5lbmFibGVWZXJ0ZXhBdHRyaWJBcnJheShzbG90KTtcbiAgICAgIC8vIFNlZSBzZXRWZXJ0ZXhEYXRhVG9QaXBlbGluZTogdGhlIGJpbmRpbmcga2luZCBmb2xsb3dzIHRoZSBzaGFkZXIgaW5wdXQgdHlwZSBzb1xuICAgICAgLy8gbm9ybWFsaXplZCBpbnRlZ2VyIGFjY2Vzc29ycyBjYW4gZmVlZCBmbG9hdGluZy1wb2ludCBzaGFkZXIgaW5wdXRzLlxuICAgICAgaWYgKGF0dHJpYnV0ZS5pc0ludGVnZXJUeXBlKSB7XG4gICAgICAgIGdsLnZlcnRleEF0dHJpYklQb2ludGVyKFxuICAgICAgICAgIHNsb3QsXG4gICAgICAgICAgYXR0cmlidXRlLmNvbXBvc2l0aW9uVHlwZS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKSxcbiAgICAgICAgICBhdHRyaWJ1dGUuY29tcG9uZW50VHlwZS5pbmRleCxcbiAgICAgICAgICBhdHRyaWJ1dGUuYnl0ZVN0cmlkZSxcbiAgICAgICAgICAwXG4gICAgICAgICk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBnbC52ZXJ0ZXhBdHRyaWJQb2ludGVyKFxuICAgICAgICAgIHNsb3QsXG4gICAgICAgICAgYXR0cmlidXRlLmNvbXBvc2l0aW9uVHlwZS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKSxcbiAgICAgICAgICBhdHRyaWJ1dGUuY29tcG9uZW50VHlwZS5pbmRleCxcbiAgICAgICAgICBhdHRyaWJ1dGUubm9ybWFsaXplZCxcbiAgICAgICAgICBhdHRyaWJ1dGUuYnl0ZVN0cmlkZSxcbiAgICAgICAgICAwXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gU2V0IGRlZmF1bHQgaW50ZWdlciB2YWx1ZXMgZm9yIGludGVnZXIgYXR0cmlidXRlcyBub3QgcHJlc2VudCBpbiB0aGlzIGxheW91dC5cbiAgICBmb3IgKGNvbnN0IGludEF0dHIgb2YgVmVydGV4QXR0cmlidXRlLmludGVnZXJUeXBlQXR0cmlidXRlcykge1xuICAgICAgY29uc3Qgc2xvdCA9IGludEF0dHIuZ2V0QXR0cmlidXRlU2xvdCgpO1xuICAgICAgaWYgKGludEF0dHIgPT09IFZlcnRleEF0dHJpYnV0ZS5JbnN0YW5jZSB8fCBpbnRBdHRyID09PSBWZXJ0ZXhBdHRyaWJ1dGUuTWF0ZXJpYWxTaWQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBoYXNBdHRyaWJ1dGUgPSBncm91cC5hdHRyaWJ1dGVzLnNvbWUoXG4gICAgICAgIGF0dHJpYnV0ZSA9PiBWZXJ0ZXhBdHRyaWJ1dGUudG9BdHRyaWJ1dGVTbG90RnJvbUpvaW5lZFN0cmluZyhhdHRyaWJ1dGUuc2VtYW50aWMpID09PSBzbG90XG4gICAgICApO1xuICAgICAgaWYgKCFoYXNBdHRyaWJ1dGUpIHtcbiAgICAgICAgZ2wuZGlzYWJsZVZlcnRleEF0dHJpYkFycmF5KHNsb3QpO1xuICAgICAgICBnbC52ZXJ0ZXhBdHRyaWJJNHVpKHNsb3QsIDAsIDAsIDAsIDApO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFBlci12ZXJ0ZXggaW5zdGFuY2UgYmFzZSAodWludDMyLCBkaXZpc29yIDApLlxuICAgIGNvbnN0IGluc3RhbmNlQmFzZVZibyA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShncm91cC5pbnN0YW5jZUJhc2VWYm9IYW5kbGUhKSBhcyBXZWJHTEJ1ZmZlcjtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgaW5zdGFuY2VCYXNlVmJvKTtcbiAgICBjb25zdCBpbnN0YW5jZVNsb3QgPSBWZXJ0ZXhBdHRyaWJ1dGUuSW5zdGFuY2UuZ2V0QXR0cmlidXRlU2xvdCgpO1xuICAgIGdsLmVuYWJsZVZlcnRleEF0dHJpYkFycmF5KGluc3RhbmNlU2xvdCk7XG4gICAgZ2wudmVydGV4QXR0cmliSVBvaW50ZXIoaW5zdGFuY2VTbG90LCAxLCBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50LmluZGV4LCA0LCAwKTtcbiAgICB0aGlzLl9fZ2x3IS52ZXJ0ZXhBdHRyaWJEaXZpc29yKGluc3RhbmNlU2xvdCwgMCk7XG5cbiAgICAvLyBQZXItdmVydGV4IG1hdGVyaWFsU0lEICh1aW50MzIsIGRpdmlzb3IgMCkgb3IgYSBkaXNhYmxlZCBnZW5lcmljIHNsb3QgZm9yXG4gICAgLy8gbWF0ZXJpYWwtb3ZlcnJpZGUgcGFzc2VzLlxuICAgIGNvbnN0IG1hdGVyaWFsU2lkU2xvdCA9IFZlcnRleEF0dHJpYnV0ZS5NYXRlcmlhbFNpZC5nZXRBdHRyaWJ1dGVTbG90KCk7XG4gICAgaWYgKHVzZU1hdGVyaWFsU2lkQXR0cmlidXRlKSB7XG4gICAgICBjb25zdCBtYXRlcmlhbFNpZFZibyA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShncm91cC5tYXRlcmlhbFNpZFZib0hhbmRsZSEpIGFzIFdlYkdMQnVmZmVyO1xuICAgICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIG1hdGVyaWFsU2lkVmJvKTtcbiAgICAgIGdsLmVuYWJsZVZlcnRleEF0dHJpYkFycmF5KG1hdGVyaWFsU2lkU2xvdCk7XG4gICAgICBnbC52ZXJ0ZXhBdHRyaWJJUG9pbnRlcihtYXRlcmlhbFNpZFNsb3QsIDEsIENvbXBvbmVudFR5cGUuVW5zaWduZWRJbnQuaW5kZXgsIDQsIDApO1xuICAgICAgdGhpcy5fX2dsdyEudmVydGV4QXR0cmliRGl2aXNvcihtYXRlcmlhbFNpZFNsb3QsIDApO1xuICAgIH0gZWxzZSB7XG4gICAgICBnbC5kaXNhYmxlVmVydGV4QXR0cmliQXJyYXkobWF0ZXJpYWxTaWRTbG90KTtcbiAgICAgIGdsLnZlcnRleEF0dHJpYkk0dWkobWF0ZXJpYWxTaWRTbG90LCAwLCAwLCAwLCAwKTtcbiAgICB9XG5cbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgbnVsbCk7XG4gICAgdGhpcy5fX2dsdyEuYmluZFZlcnRleEFycmF5KG51bGwpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIHdpdGggaW1tdXRhYmxlIHN0b3JhZ2UgdXNpbmcgdGV4U3RvcmFnZTJELlxuICAgKiBUaGlzIG1ldGhvZCBhbGxvY2F0ZXMgdGV4dHVyZSBzdG9yYWdlIHdpdGggdGhlIHNwZWNpZmllZCBwYXJhbWV0ZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRleHR1cmUgY3JlYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5sZXZlbHMgLSBOdW1iZXIgb2YgbWlwbWFwIGxldmVscyB0byBhbGxvY2F0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIHRleHR1cmVcbiAgICovXG4gIGNyZWF0ZVRleFN0b3JhZ2UyRCh7XG4gICAgbGV2ZWxzLFxuICAgIGludGVybmFsRm9ybWF0LFxuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgfToge1xuICAgIGxldmVsczogSW5kZXg7XG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtIHwgUGl4ZWxGb3JtYXRFbnVtO1xuICAgIHdpZHRoOiBTaXplO1xuICAgIGhlaWdodDogU2l6ZTtcbiAgfSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKTtcbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlISk7XG4gICAgZ2wudGV4U3RvcmFnZTJEKEdMX1RFWFRVUkVfMkQsIGxldmVscywgaW50ZXJuYWxGb3JtYXQuaW5kZXgsIHdpZHRoLCBoZWlnaHQpO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSEpO1xuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyRCgxNSk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyB0ZXh0dXJlIHNhbXBsZXIgd2l0aCB0aGUgc3BlY2lmaWVkIGZpbHRlcmluZyBhbmQgd3JhcHBpbmcgcGFyYW1ldGVycy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciBzYW1wbGVyIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMubWFnRmlsdGVyIC0gTWFnbmlmaWNhdGlvbiBmaWx0ZXIgbW9kZVxuICAgKiBAcGFyYW0gcGFyYW1zLm1pbkZpbHRlciAtIE1pbmlmaWNhdGlvbiBmaWx0ZXIgbW9kZVxuICAgKiBAcGFyYW0gcGFyYW1zLndyYXBTIC0gV3JhcHBpbmcgbW9kZSBmb3IgUyBjb29yZGluYXRlXG4gICAqIEBwYXJhbSBwYXJhbXMud3JhcFQgLSBXcmFwcGluZyBtb2RlIGZvciBUIGNvb3JkaW5hdGVcbiAgICogQHBhcmFtIHBhcmFtcy53cmFwUiAtIFdyYXBwaW5nIG1vZGUgZm9yIFIgY29vcmRpbmF0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLmFuaXNvdHJvcHkgLSBXaGV0aGVyIHRvIGVuYWJsZSBhbmlzb3Ryb3BpYyBmaWx0ZXJpbmdcbiAgICogQHBhcmFtIHBhcmFtcy5zaGFkb3dDb21wYXJlTW9kZSAtIFdoZXRoZXIgdG8gZW5hYmxlIHNoYWRvdyBjb21wYXJpc29uIG1vZGVcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCBzYW1wbGVyXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlU2FtcGxlcih7XG4gICAgbWFnRmlsdGVyLFxuICAgIG1pbkZpbHRlcixcbiAgICB3cmFwUyxcbiAgICB3cmFwVCxcbiAgICB3cmFwUixcbiAgICBhbmlzb3Ryb3B5LFxuICAgIHNoYWRvd0NvbXBhcmVNb2RlLFxuICB9OiB7XG4gICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgd3JhcFI6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIGFuaXNvdHJvcHk6IGJvb2xlYW47XG4gICAgc2hhZG93Q29tcGFyZU1vZGU6IGJvb2xlYW47XG4gIH0pIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHNhbXBsZXIgPSBnbC5jcmVhdGVTYW1wbGVyKCkhO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2Uoc2FtcGxlcik7XG4gICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9NSU5fRklMVEVSLCBtaW5GaWx0ZXIuaW5kZXgpO1xuICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgbWFnRmlsdGVyLmluZGV4KTtcbiAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX1dSQVBfUywgd3JhcFMuaW5kZXgpO1xuICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9ULCB3cmFwVC5pbmRleCk7XG4gICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9XUkFQX1IsIHdyYXBSLmluZGV4KTtcbiAgICBpZiAoc2hhZG93Q29tcGFyZU1vZGUpIHtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfQ09NUEFSRV9NT0RFLCBnbC5DT01QQVJFX1JFRl9UT19URVhUVVJFKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfQ09NUEFSRV9GVU5DLCBnbC5MRVNTKTtcbiAgICB9XG4gICAgaWYgKGFuaXNvdHJvcHkpIHtcbiAgICAgIGlmICh0aGlzLl9fZ2x3IS53ZWJnbDJFeHRURkEpIHtcbiAgICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgdGhpcy5fX2dsdyEud2ViZ2wyRXh0VEZBIS5URVhUVVJFX01BWF9BTklTT1RST1BZX0VYVCwgNCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgb3IgcmV0dXJucyBhbiBleGlzdGluZyB0ZXh0dXJlIHNhbXBsZXIgd2l0aCBjbGFtcC10by1lZGdlIHdyYXBwaW5nIGFuZCBsaW5lYXIgZmlsdGVyaW5nLlxuICAgKiBUaGlzIG1ldGhvZCBpbXBsZW1lbnRzIGEgc2luZ2xldG9uIHBhdHRlcm4gZm9yIGNvbW1vbmx5IHVzZWQgc2FtcGxlciBjb25maWd1cmF0aW9ucy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY2xhbXAtdG8tZWRnZSBsaW5lYXIgc2FtcGxlclxuICAgKi9cbiAgY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlckNsYW1wVG9FZGdlTGluZWFyKCkge1xuICAgIGlmICh0aGlzLl9fc2FtcGxlckNsYW1wVG9FZGdlTGluZWFyVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICAgIGNvbnN0IHNhbXBsZXIgPSBnbC5jcmVhdGVTYW1wbGVyKCkhO1xuICAgICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShzYW1wbGVyKTtcbiAgICAgIHRoaXMuX19zYW1wbGVyQ2xhbXBUb0VkZ2VMaW5lYXJVaWQgPSByZXNvdXJjZUhhbmRsZTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfTUlOX0ZJTFRFUiwgZ2wuTElORUFSKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgZ2wuTElORUFSKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9TLCBnbC5DTEFNUF9UT19FREdFKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9ULCBnbC5DTEFNUF9UT19FREdFKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9SLCBnbC5DTEFNUF9UT19FREdFKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJDbGFtcFRvRWRnZUxpbmVhclVpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIG9yIHJldHVybnMgYW4gZXhpc3RpbmcgdGV4dHVyZSBzYW1wbGVyIHdpdGggY2xhbXAtdG8tZWRnZSB3cmFwcGluZyBhbmQgbmVhcmVzdCBmaWx0ZXJpbmcuXG4gICAqIFRoaXMgbWV0aG9kIGltcGxlbWVudHMgYSBzaW5nbGV0b24gcGF0dGVybiBmb3IgY29tbW9ubHkgdXNlZCBzYW1wbGVyIGNvbmZpZ3VyYXRpb25zLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjbGFtcC10by1lZGdlIG5lYXJlc3Qgc2FtcGxlclxuICAgKi9cbiAgY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlckNsYW1wVG9FZGdlTmVhcmVzdCgpIHtcbiAgICBpZiAodGhpcy5fX3NhbXBsZXJDbGFtcFRvRWRnZU5lYXJlc3RVaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IGdsLmNyZWF0ZVNhbXBsZXIoKSE7XG4gICAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHNhbXBsZXIpO1xuICAgICAgdGhpcy5fX3NhbXBsZXJDbGFtcFRvRWRnZU5lYXJlc3RVaWQgPSByZXNvdXJjZUhhbmRsZTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfTUlOX0ZJTFRFUiwgZ2wuTkVBUkVTVCk7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX01BR19GSUxURVIsIGdsLk5FQVJFU1QpO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9XUkFQX1MsIGdsLkNMQU1QX1RPX0VER0UpO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9XUkFQX1QsIGdsLkNMQU1QX1RPX0VER0UpO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9XUkFQX1IsIGdsLkNMQU1QX1RPX0VER0UpO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLl9fc2FtcGxlckNsYW1wVG9FZGdlTmVhcmVzdFVpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIG9yIHJldHVybnMgYW4gZXhpc3RpbmcgdGV4dHVyZSBzYW1wbGVyIHdpdGggcmVwZWF0IHdyYXBwaW5nIGFuZCBuZWFyZXN0IGZpbHRlcmluZy5cbiAgICogVGhpcyBtZXRob2QgaW1wbGVtZW50cyBhIHNpbmdsZXRvbiBwYXR0ZXJuIGZvciBjb21tb25seSB1c2VkIHNhbXBsZXIgY29uZmlndXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIHJlcGVhdCBuZWFyZXN0IHNhbXBsZXJcbiAgICovXG4gIGNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXROZWFyZXN0KCkge1xuICAgIGlmICh0aGlzLl9fc2FtcGxlclJlcGVhdE5lYXJlc3RVaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IGdsLmNyZWF0ZVNhbXBsZXIoKSE7XG4gICAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHNhbXBsZXIpO1xuICAgICAgdGhpcy5fX3NhbXBsZXJSZXBlYXROZWFyZXN0VWlkID0gcmVzb3VyY2VIYW5kbGU7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX01JTl9GSUxURVIsIGdsLk5FQVJFU1QpO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9NQUdfRklMVEVSLCBnbC5ORUFSRVNUKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9TLCBnbC5SRVBFQVQpO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9XUkFQX1QsIGdsLlJFUEVBVCk7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX1dSQVBfUiwgZ2wuUkVQRUFUKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJSZXBlYXROZWFyZXN0VWlkO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgb3IgcmV0dXJucyBhbiBleGlzdGluZyB0ZXh0dXJlIHNhbXBsZXIgd2l0aCByZXBlYXQgd3JhcHBpbmcgYW5kIGxpbmVhciBmaWx0ZXJpbmcuXG4gICAqIFRoaXMgbWV0aG9kIGltcGxlbWVudHMgYSBzaW5nbGV0b24gcGF0dGVybiBmb3IgY29tbW9ubHkgdXNlZCBzYW1wbGVyIGNvbmZpZ3VyYXRpb25zLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSByZXBlYXQgbGluZWFyIHNhbXBsZXJcbiAgICovXG4gIGNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXRMaW5lYXIoKSB7XG4gICAgaWYgKHRoaXMuX19zYW1wbGVyUmVwZWF0TGluZWFyVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICAgIGNvbnN0IHNhbXBsZXIgPSBnbC5jcmVhdGVTYW1wbGVyKCkhO1xuICAgICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShzYW1wbGVyKTtcbiAgICAgIHRoaXMuX19zYW1wbGVyUmVwZWF0TGluZWFyVWlkID0gcmVzb3VyY2VIYW5kbGU7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX01JTl9GSUxURVIsIGdsLkxJTkVBUik7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX01BR19GSUxURVIsIGdsLkxJTkVBUik7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX1dSQVBfUywgZ2wuUkVQRUFUKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9ULCBnbC5SRVBFQVQpO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9XUkFQX1IsIGdsLlJFUEVBVCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRoaXMuX19zYW1wbGVyUmVwZWF0TGluZWFyVWlkO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgb3IgcmV0dXJucyBhbiBleGlzdGluZyB0ZXh0dXJlIHNhbXBsZXIgd2l0aCByZXBlYXQgd3JhcHBpbmcgYW5kIHRyaWxpbmVhciBmaWx0ZXJpbmcuXG4gICAqIFRoaXMgbWV0aG9kIGltcGxlbWVudHMgYSBzaW5nbGV0b24gcGF0dGVybiBmb3IgY29tbW9ubHkgdXNlZCBzYW1wbGVyIGNvbmZpZ3VyYXRpb25zLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSByZXBlYXQgdHJpbGluZWFyIHNhbXBsZXJcbiAgICovXG4gIGNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXRUcmlMaW5lYXIoKSB7XG4gICAgaWYgKHRoaXMuX19zYW1wbGVyUmVwZWF0VHJpTGluZWFyVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICAgIGNvbnN0IHNhbXBsZXIgPSBnbC5jcmVhdGVTYW1wbGVyKCkhO1xuICAgICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShzYW1wbGVyKTtcbiAgICAgIHRoaXMuX19zYW1wbGVyUmVwZWF0VHJpTGluZWFyVWlkID0gcmVzb3VyY2VIYW5kbGU7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX01JTl9GSUxURVIsIGdsLkxJTkVBUl9NSVBNQVBfTElORUFSKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgZ2wuTElORUFSKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9TLCBnbC5SRVBFQVQpO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9XUkFQX1QsIGdsLlJFUEVBVCk7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX1dSQVBfUiwgZ2wuUkVQRUFUKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJSZXBlYXRUcmlMaW5lYXJVaWQ7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBvciByZXR1cm5zIGFuIGV4aXN0aW5nIHRleHR1cmUgc2FtcGxlciBjb25maWd1cmVkIGZvciBzaGFkb3cgbWFwcGluZy5cbiAgICogVGhpcyBzYW1wbGVyIHVzZXMgbmVhcmVzdCBmaWx0ZXJpbmcgYW5kIGVuYWJsZXMgc2hhZG93IGNvbXBhcmlzb24gZnVuY3Rpb25hbGl0eS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgc2hhZG93IHNhbXBsZXJcbiAgICovXG4gIGNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJTaGFkb3coKSB7XG4gICAgaWYgKHRoaXMuX19zYW1wbGVyU2hhZG93VWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICAgIGNvbnN0IHNhbXBsZXIgPSBnbC5jcmVhdGVTYW1wbGVyKCkhO1xuICAgICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShzYW1wbGVyKTtcbiAgICAgIHRoaXMuX19zYW1wbGVyU2hhZG93VWlkID0gcmVzb3VyY2VIYW5kbGU7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX01JTl9GSUxURVIsIGdsLk5FQVJFU1QpO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9NQUdfRklMVEVSLCBnbC5ORUFSRVNUKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9TLCBnbC5DTEFNUF9UT19FREdFKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9ULCBnbC5DTEFNUF9UT19FREdFKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfQ09NUEFSRV9NT0RFLCBnbC5DT01QQVJFX1JFRl9UT19URVhUVVJFKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfQ09NUEFSRV9GVU5DLCBnbC5MRVNTKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJTaGFkb3dVaWQ7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBvciByZXR1cm5zIGFuIGV4aXN0aW5nIHRleHR1cmUgc2FtcGxlciB3aXRoIHJlcGVhdCB3cmFwcGluZywgYW5pc290cm9waWMgZmlsdGVyaW5nLCBhbmQgbGluZWFyIGZpbHRlcmluZy5cbiAgICogVGhpcyBtZXRob2QgaW1wbGVtZW50cyBhIHNpbmdsZXRvbiBwYXR0ZXJuIGZvciBjb21tb25seSB1c2VkIHNhbXBsZXIgY29uZmlndXJhdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIHJlcGVhdCBhbmlzb3Ryb3B5IGxpbmVhciBzYW1wbGVyXG4gICAqL1xuICBjcmVhdGVPckdldFRleHR1cmVTYW1wbGVyUmVwZWF0QW5pc290cm9weUxpbmVhcigpIHtcbiAgICBpZiAodGhpcy5fX3NhbXBsZXJSZXBlYXRBbmlzb3Ryb3B5TGluZWFyVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICAgIGNvbnN0IHNhbXBsZXIgPSBnbC5jcmVhdGVTYW1wbGVyKCkhO1xuICAgICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShzYW1wbGVyKTtcbiAgICAgIHRoaXMuX19zYW1wbGVyUmVwZWF0QW5pc290cm9weUxpbmVhclVpZCA9IHJlc291cmNlSGFuZGxlO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9NSU5fRklMVEVSLCBnbC5MSU5FQVJfTUlQTUFQX0xJTkVBUik7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX01BR19GSUxURVIsIGdsLkxJTkVBUik7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCBnbC5URVhUVVJFX1dSQVBfUywgZ2wuUkVQRUFUKTtcbiAgICAgIGdsLnNhbXBsZXJQYXJhbWV0ZXJpKHNhbXBsZXIsIGdsLlRFWFRVUkVfV1JBUF9ULCBnbC5SRVBFQVQpO1xuICAgICAgZ2wuc2FtcGxlclBhcmFtZXRlcmkoc2FtcGxlciwgZ2wuVEVYVFVSRV9XUkFQX1IsIGdsLlJFUEVBVCk7XG4gICAgICBnbC5zYW1wbGVyUGFyYW1ldGVyaShzYW1wbGVyLCB0aGlzLl9fZ2x3IS53ZWJnbDJFeHRURkEhLlRFWFRVUkVfTUFYX0FOSVNPVFJPUFlfRVhULCA0KTtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJSZXBlYXRBbmlzb3Ryb3B5TGluZWFyVWlkO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIGZyb20gSW1hZ2VCaXRtYXAgZGF0YSB3aXRoIHNwZWNpZmllZCBwYXJhbWV0ZXJzLlxuICAgKiBUaGlzIG1ldGhvZCBhbGxvY2F0ZXMgdGV4dHVyZSBzdG9yYWdlIGFuZCB1cGxvYWRzIHRoZSBpbWFnZSBkYXRhIHRvIHRoZSBHUFUuXG4gICAqXG4gICAqIEBwYXJhbSBpbWFnZURhdGEgLSBUaGUgSW1hZ2VCaXRtYXAgb3IgSW1hZ2VCaXRtYXBTb3VyY2UgZGF0YSB0byB1cGxvYWRcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0ZXh0dXJlIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuZm9ybWF0IC0gUGl4ZWwgZm9ybWF0IG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zLnR5cGUgLSBEYXRhIHR5cGUgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMuZ2VuZXJhdGVNaXBtYXAgLSBXaGV0aGVyIHRvIGdlbmVyYXRlIG1pcG1hcHMgYXV0b21hdGljYWxseVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB0ZXh0dXJlXG4gICAqL1xuICBhc3luYyBjcmVhdGVUZXh0dXJlRnJvbUltYWdlQml0bWFwRGF0YShcbiAgICBpbWFnZURhdGE6IEltYWdlQml0bWFwRGF0YSxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTxXZWJHTFJlc291cmNlSGFuZGxlPiB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIC8vIE5QT1RcdTMwNkVcdTU4MzRcdTU0MDhcdTMwNkZQT1RcdTMwQjVcdTMwQTRcdTMwQkFcdTMwNkJcdTU5MDlcdTYzREJcbiAgICBsZXQgZmluYWxJbWFnZURhdGE6IEltYWdlQml0bWFwRGF0YSA9IGltYWdlRGF0YTtcbiAgICBsZXQgZmluYWxXaWR0aCA9IHdpZHRoO1xuICAgIGxldCBmaW5hbEhlaWdodCA9IGhlaWdodDtcbiAgICBpZiAoIU1hdGhVdGlsLmlzUG93ZXJPZlR3b1RleHR1cmUod2lkdGgsIGhlaWdodCkgJiYgTWlzY1V0aWwuaXNJT1MoKSkge1xuICAgICAgZmluYWxXaWR0aCA9IERhdGFVdGlsLmdldE5lYXJlc3RQb3dlck9mVHdvKHdpZHRoKTtcbiAgICAgIGZpbmFsSGVpZ2h0ID0gRGF0YVV0aWwuZ2V0TmVhcmVzdFBvd2VyT2ZUd28oaGVpZ2h0KTtcbiAgICAgIGNvbnN0IGNhbnZhcyA9IG5ldyBPZmZzY3JlZW5DYW52YXMoZmluYWxXaWR0aCwgZmluYWxIZWlnaHQpO1xuICAgICAgY29uc3QgY3R4ID0gY2FudmFzLmdldENvbnRleHQoJzJkJykhO1xuICAgICAgY3R4LmRyYXdJbWFnZShpbWFnZURhdGEsIDAsIDAsIGZpbmFsV2lkdGgsIGZpbmFsSGVpZ2h0KTtcbiAgICAgIGZpbmFsSW1hZ2VEYXRhID0gYXdhaXQgY3JlYXRlSW1hZ2VCaXRtYXAoY2FudmFzKTtcbiAgICB9XG5cbiAgICBjb25zdCB0ZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpIGFzIFJuV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHRleHR1cmVIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkQoMTUsIHRleHR1cmUpO1xuICAgIGNvbnN0IGxldmVscyA9IE1hdGguZmxvb3IoTWF0aC5sb2cyKE1hdGgubWF4KGZpbmFsV2lkdGgsIGZpbmFsSGVpZ2h0KSkpICsgMTtcbiAgICBnbC50ZXhTdG9yYWdlMkQoR0xfVEVYVFVSRV8yRCwgbGV2ZWxzLCBpbnRlcm5hbEZvcm1hdC5pbmRleCwgZmluYWxXaWR0aCwgZmluYWxIZWlnaHQpO1xuICAgIGdsLnRleFN1YkltYWdlMkQoZ2wuVEVYVFVSRV8yRCwgMCwgMCwgMCwgZm9ybWF0LmluZGV4LCB0eXBlLmluZGV4LCBmaW5hbEltYWdlRGF0YSk7XG5cbiAgICB0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzQW5kVW5iaW5kKGdsLCBmaW5hbFdpZHRoLCBmaW5hbEhlaWdodCwgZ2VuZXJhdGVNaXBtYXApO1xuXG4gICAgcmV0dXJuIHRleHR1cmVIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgaGVscGVyIG1ldGhvZCBmb3IgY29tbW9uIHRleHR1cmUgc2V0dXAgb3BlcmF0aW9ucy5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyBtaXBtYXAgZ2VuZXJhdGlvbiBhbmQgdGV4dHVyZSBwYXJhbWV0ZXIgc2V0dXAuXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTDIgcmVuZGVyaW5nIGNvbnRleHRcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gZ2VuZXJhdGVNaXBtYXAgLSBXaGV0aGVyIHRvIGdlbmVyYXRlIG1pcG1hcHNcbiAgICovXG4gIHByaXZhdGUgX19nZW5lcmF0ZU1pcG1hcHNBbmRVbmJpbmQoXG4gICAgZ2w6IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsXG4gICAgX3dpZHRoOiBudW1iZXIsXG4gICAgX2hlaWdodDogbnVtYmVyLFxuICAgIF9nZW5lcmF0ZU1pcG1hcDogYm9vbGVhblxuICApIHtcbiAgICAvLyBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlRFWFRVUkVfV1JBUF9TLCB3cmFwUy5pbmRleCk7XG4gICAgLy8gZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFXzJELCBnbC5URVhUVVJFX1dSQVBfVCwgd3JhcFQuaW5kZXgpO1xuICAgIC8vIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV8yRCwgZ2wuVEVYVFVSRV9NQUdfRklMVEVSLCBtYWdGaWx0ZXIuaW5kZXgpO1xuICAgIC8vIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV8yRCwgZ2wuVEVYVFVSRV9NSU5fRklMVEVSLCBtaW5GaWx0ZXIuaW5kZXgpO1xuICAgIC8vIGlmIChpc1ByZW11bHRpcGxpZWRBbHBoYSkge1xuICAgIC8vICAgLy8gZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFXzJELCBnbC5VTlBBQ0tfUFJFTVVMVElQTFlfQUxQSEFfV0VCR0wsIGZhbHNlKTtcbiAgICAvLyB9IGVsc2Uge1xuICAgIC8vICAgLy8gZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFXzJELCBnbC5VTlBBQ0tfUFJFTVVMVElQTFlfQUxQSEFfV0VCR0wsIHRydWUpO1xuICAgIC8vIH1cbiAgICAvLyBpZiAoTWF0aFV0aWwuaXNQb3dlck9mVHdvVGV4dHVyZSh3aWR0aCwgaGVpZ2h0KSkge1xuICAgIC8vIGlmIChhbmlzb3Ryb3B5KSB7XG4gICAgLy8gICBpZiAodGhpcy5fX2dsdyEud2ViZ2wyRXh0VEZBKSB7XG4gICAgLy8gICAgIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV8yRCwgdGhpcy5fX2dsdyEud2ViZ2wyRXh0VEZBIS5URVhUVVJFX01BWF9BTklTT1RST1BZX0VYVCwgNCk7XG4gICAgLy8gICB9XG4gICAgLy8gfVxuXG4gICAgZ2wuZ2VuZXJhdGVNaXBtYXAoZ2wuVEVYVFVSRV8yRCk7XG5cbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkQoMTUpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIGZyb20gYW4gSFRNTCBpbWFnZSBlbGVtZW50IHdpdGggc3BlY2lmaWVkIHBhcmFtZXRlcnMuXG4gICAqIFRoaXMgbWV0aG9kIGFsbG9jYXRlcyB0ZXh0dXJlIHN0b3JhZ2UgYW5kIHVwbG9hZHMgdGhlIGltYWdlIGRhdGEgdG8gdGhlIEdQVS5cbiAgICpcbiAgICogQHBhcmFtIGltYWdlRGF0YSAtIFRoZSBIVE1MIGltYWdlIGVsZW1lbnQgY29udGFpbmluZyB0aGUgaW1hZ2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRleHR1cmUgY3JlYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBQaXhlbCBmb3JtYXQgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMudHlwZSAtIERhdGEgdHlwZSBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcy5nZW5lcmF0ZU1pcG1hcCAtIFdoZXRoZXIgdG8gZ2VuZXJhdGUgbWlwbWFwcyBhdXRvbWF0aWNhbGx5XG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIHRleHR1cmVcbiAgICovXG4gIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tSFRNTEltYWdlRWxlbWVudChcbiAgICBpbWFnZURhdGE6IEhUTUxJbWFnZUVsZW1lbnQsXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgICB3aWR0aDogU2l6ZTtcbiAgICAgIGhlaWdodDogU2l6ZTtcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgICB9XG4gICk6IFByb21pc2U8V2ViR0xSZXNvdXJjZUhhbmRsZT4ge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICAvLyBOUE9UXHUzMDZFXHU1ODM0XHU1NDA4XHUzMDZGUE9UXHUzMEI1XHUzMEE0XHUzMEJBXHUzMDZCXHU1OTA5XHU2M0RCXHVGRjA4aU9TXHU1NDExXHUzMDUxXHVGRjA5XG4gICAgbGV0IGZpbmFsSW1hZ2VEYXRhOiBJbWFnZUJpdG1hcERhdGEgPSBpbWFnZURhdGE7XG4gICAgbGV0IGZpbmFsV2lkdGggPSB3aWR0aDtcbiAgICBsZXQgZmluYWxIZWlnaHQgPSBoZWlnaHQ7XG4gICAgaWYgKCFNYXRoVXRpbC5pc1Bvd2VyT2ZUd29UZXh0dXJlKHdpZHRoLCBoZWlnaHQpICYmIE1pc2NVdGlsLmlzSU9TKCkpIHtcbiAgICAgIGZpbmFsV2lkdGggPSBEYXRhVXRpbC5nZXROZWFyZXN0UG93ZXJPZlR3byh3aWR0aCk7XG4gICAgICBmaW5hbEhlaWdodCA9IERhdGFVdGlsLmdldE5lYXJlc3RQb3dlck9mVHdvKGhlaWdodCk7XG4gICAgICBjb25zdCBjYW52YXMgPSBuZXcgT2Zmc2NyZWVuQ2FudmFzKGZpbmFsV2lkdGgsIGZpbmFsSGVpZ2h0KTtcbiAgICAgIGNvbnN0IGN0eCA9IGNhbnZhcy5nZXRDb250ZXh0KCcyZCcpITtcbiAgICAgIGN0eC5kcmF3SW1hZ2UoaW1hZ2VEYXRhLCAwLCAwLCBmaW5hbFdpZHRoLCBmaW5hbEhlaWdodCk7XG4gICAgICBmaW5hbEltYWdlRGF0YSA9IGF3YWl0IGNyZWF0ZUltYWdlQml0bWFwKGNhbnZhcyk7XG4gICAgfVxuXG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKSBhcyBSbldlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyRCgxNSwgdGV4dHVyZSk7XG4gICAgY29uc3QgbGV2ZWxzID0gZ2VuZXJhdGVNaXBtYXAgPyBNYXRoLm1heChNYXRoLmxvZzIoZmluYWxXaWR0aCksIE1hdGgubG9nMihmaW5hbEhlaWdodCkpIDogMTtcbiAgICBnbC50ZXhTdG9yYWdlMkQoR0xfVEVYVFVSRV8yRCwgbGV2ZWxzLCBpbnRlcm5hbEZvcm1hdC5pbmRleCwgZmluYWxXaWR0aCwgZmluYWxIZWlnaHQpO1xuICAgIGdsLnRleFN1YkltYWdlMkQoZ2wuVEVYVFVSRV8yRCwgMCwgMCwgMCwgZm9ybWF0LmluZGV4LCB0eXBlLmluZGV4LCBmaW5hbEltYWdlRGF0YSk7XG5cbiAgICB0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzQW5kVW5iaW5kKGdsLCBmaW5hbFdpZHRoLCBmaW5hbEhlaWdodCwgZ2VuZXJhdGVNaXBtYXApO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIGFycmF5IHdpdGggc3BlY2lmaWVkIGRpbWVuc2lvbnMgYW5kIGZvcm1hdC5cbiAgICogVGV4dHVyZSBhcnJheXMgYWxsb3cgc3RvcmluZyBtdWx0aXBsZSB0ZXh0dXJlIGxheWVycyBpbiBhIHNpbmdsZSB0ZXh0dXJlIG9iamVjdC5cbiAgICpcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgZWFjaCB0ZXh0dXJlIGxheWVyXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgZWFjaCB0ZXh0dXJlIGxheWVyXG4gICAqIEBwYXJhbSBhcnJheUxlbmd0aCAtIE51bWJlciBvZiB0ZXh0dXJlIGxheWVycyBpbiB0aGUgYXJyYXlcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnQgLSBOdW1iZXIgb2YgbWlwbWFwIGxldmVsc1xuICAgKiBAcGFyYW0gaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIGZvcm1hdCAtIFBpeGVsIGZvcm1hdCBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHR5cGUgLSBEYXRhIHR5cGUgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBpbWFnZURhdGEgLSBUeXBlZCBhcnJheSBjb250YWluaW5nIHRoZSB0ZXh0dXJlIGRhdGFcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB0ZXh0dXJlIGFycmF5XG4gICAqL1xuICBjcmVhdGVUZXh0dXJlQXJyYXkoXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplLFxuICAgIGFycmF5TGVuZ3RoOiBTaXplLFxuICAgIG1pcExldmVsQ291bnQ6IFNpemUsXG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtLFxuICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtLFxuICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtLFxuICAgIGltYWdlRGF0YTogVHlwZWRBcnJheVxuICApOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkRBcnJheSgxNSwgdGV4dHVyZSk7XG4gICAgZ2wudGV4U3RvcmFnZTNEKGdsLlRFWFRVUkVfMkRfQVJSQVksIG1pcExldmVsQ291bnQsIGludGVybmFsRm9ybWF0LmluZGV4LCB3aWR0aCwgaGVpZ2h0LCBhcnJheUxlbmd0aCk7XG5cbiAgICBmb3IgKGxldCBsYXllciA9IDA7IGxheWVyIDwgYXJyYXlMZW5ndGg7IGxheWVyKyspIHtcbiAgICAgIGdsLnRleFN1YkltYWdlM0QoXG4gICAgICAgIGdsLlRFWFRVUkVfMkRfQVJSQVksXG4gICAgICAgIDAsIC8vIE1pcG1hcCBMZXZlbFxuICAgICAgICAwLCAvLyB4IE9mZnNldFxuICAgICAgICAwLCAvLyB5IE9mZnNldFxuICAgICAgICBsYXllciwgLy8geiBPZmZzZXRcbiAgICAgICAgd2lkdGgsXG4gICAgICAgIGhlaWdodCxcbiAgICAgICAgMSwgLy8gZGVwdGhcbiAgICAgICAgZm9ybWF0LmluZGV4LFxuICAgICAgICB0eXBlLmluZGV4LFxuICAgICAgICBpbWFnZURhdGFcbiAgICAgICk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZTJEQXJyYXkoMTUpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIEFsbG9jYXRlcyB0ZXh0dXJlIHN0b3JhZ2Ugd2l0aG91dCB1cGxvYWRpbmcgYW55IGltYWdlIGRhdGEuXG4gICAqIFRoaXMgbWV0aG9kIGNyZWF0ZXMgYW4gZW1wdHkgdGV4dHVyZSB3aXRoIHRoZSBzcGVjaWZpZWQgZm9ybWF0IGFuZCBkaW1lbnNpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRleHR1cmUgYWxsb2NhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5taXBMZXZlbENvdW50IC0gTnVtYmVyIG9mIG1pcG1hcCBsZXZlbHMgdG8gYWxsb2NhdGVcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgYWxsb2NhdGVkIHRleHR1cmVcbiAgICovXG4gIGFsbG9jYXRlVGV4dHVyZSh7XG4gICAgZm9ybWF0LFxuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICBtaXBMZXZlbENvdW50LFxuICB9OiB7XG4gICAgZm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQ7XG4gIH0pOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkQoMTUsIHRleHR1cmUpO1xuICAgIGdsLnRleFN0b3JhZ2UyRChHTF9URVhUVVJFXzJELCBtaXBMZXZlbENvdW50LCBmb3JtYXQuaW5kZXgsIHdpZHRoLCBoZWlnaHQpO1xuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyRCgxNSk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgaW1hZ2UgZGF0YSB0byBhIHNwZWNpZmljIG1pcCBsZXZlbCBvZiBhbiBleGlzdGluZyAyRCB0ZXh0dXJlLlxuICAgKiBUaGlzIG1ldGhvZCBzdXBwb3J0cyB1cGxvYWRpbmcgZGF0YSB3aXRoIHJvdyBwYWRkaW5nLCBleHRyYWN0aW5nIG9ubHkgdGhlIHJlbGV2YW50IHBpeGVscy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciBpbWFnZSBsb2FkaW5nXG4gICAqIEBwYXJhbSBwYXJhbXMubWlwTGV2ZWwgLSBUaGUgbWlwIGxldmVsIHRvIGxvYWQgdGhlIGltYWdlIHRvXG4gICAqIEBwYXJhbSBwYXJhbXMudGV4dHVyZVVpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIHRhcmdldCB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuZm9ybWF0IC0gVGhlIGZvcm1hdCBvZiB0aGUgaW1hZ2VcbiAgICogQHBhcmFtIHBhcmFtcy50eXBlIC0gVGhlIGRhdGEgdHlwZSBvZiB0aGUgaW1hZ2VcbiAgICogQHBhcmFtIHBhcmFtcy54T2Zmc2V0IC0gWCBvZmZzZXQgb2YgdGhlIGNvcHkgcmVnaW9uXG4gICAqIEBwYXJhbSBwYXJhbXMueU9mZnNldCAtIFkgb2Zmc2V0IG9mIHRoZSBjb3B5IHJlZ2lvblxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIGltYWdlIHRvIGNvcHlcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIGltYWdlIHRvIGNvcHlcbiAgICogQHBhcmFtIHBhcmFtcy5yb3dTaXplQnlQaXhlbCAtIFNpemUgb2YgZWFjaCByb3cgaW4gcGl4ZWxzIChpbmNsdWRpbmcgcGFkZGluZylcbiAgICogQHBhcmFtIHBhcmFtcy5kYXRhIC0gVGhlIHR5cGVkIGFycmF5IGNvbnRhaW5pbmcgdGhlIGltYWdlIGRhdGFcbiAgICovXG4gIGxvYWRJbWFnZVRvTWlwTGV2ZWxPZlRleHR1cmUyRCh7XG4gICAgbWlwTGV2ZWwsXG4gICAgdGV4dHVyZVVpZCxcbiAgICBmb3JtYXQsXG4gICAgdHlwZSxcbiAgICB4T2Zmc2V0LFxuICAgIHlPZmZzZXQsXG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIHJvd1NpemVCeVBpeGVsLFxuICAgIGRhdGEsXG4gIH06IHtcbiAgICBtaXBMZXZlbDogSW5kZXg7XG4gICAgdGV4dHVyZVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgICBmb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtO1xuICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgIHhPZmZzZXQ6IG51bWJlcjtcbiAgICB5T2Zmc2V0OiBudW1iZXI7XG4gICAgd2lkdGg6IG51bWJlcjtcbiAgICBoZWlnaHQ6IG51bWJlcjtcbiAgICByb3dTaXplQnlQaXhlbDogbnVtYmVyO1xuICAgIGRhdGE6IFR5cGVkQXJyYXk7XG4gIH0pIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodGV4dHVyZVVpZCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcGl4ZWxGb3JtYXQgPSBUZXh0dXJlRm9ybWF0LmdldFBpeGVsRm9ybWF0RnJvbVRleHR1cmVGb3JtYXQoZm9ybWF0KTtcbiAgICBjb25zdCBjb21wb3NpdGlvbk51bSA9IFBpeGVsRm9ybWF0LmdldENvbXBvc2l0aW9uTnVtRnJvbVBpeGVsRm9ybWF0KHBpeGVsRm9ybWF0KTtcblxuICAgIGNvbnN0IHJlZHVjZWREYXRhID0gbmV3IChkYXRhLmNvbnN0cnVjdG9yIGFzIGFueSkod2lkdGggKiBoZWlnaHQgKiBjb21wb3NpdGlvbk51bSk7XG5cbiAgICBmb3IgKGxldCB5ID0gMDsgeSA8IGhlaWdodDsgeSsrKSB7XG4gICAgICBjb25zdCBzcmNPZmZzZXQgPSB5ICogcm93U2l6ZUJ5UGl4ZWwgKiBjb21wb3NpdGlvbk51bTtcbiAgICAgIGNvbnN0IGRlc3RPZmZzZXQgPSB5ICogd2lkdGggKiBjb21wb3NpdGlvbk51bTtcbiAgICAgIGZvciAobGV0IHggPSAwOyB4IDwgd2lkdGg7IHgrKykge1xuICAgICAgICByZWR1Y2VkRGF0YS5zZXQoXG4gICAgICAgICAgZGF0YS5zdWJhcnJheShzcmNPZmZzZXQgKyB4ICogY29tcG9zaXRpb25OdW0sIHNyY09mZnNldCArICh4ICsgMSkgKiBjb21wb3NpdGlvbk51bSksXG4gICAgICAgICAgZGVzdE9mZnNldCArIHggKiBjb21wb3NpdGlvbk51bVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkQoMTUsIHRleHR1cmUpO1xuICAgIGdsLnRleFN1YkltYWdlMkQoXG4gICAgICBnbC5URVhUVVJFXzJELFxuICAgICAgbWlwTGV2ZWwsXG4gICAgICB4T2Zmc2V0LFxuICAgICAgeU9mZnNldCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgcGl4ZWxGb3JtYXQuaW5kZXgsXG4gICAgICB0eXBlLmluZGV4LFxuICAgICAgcmVkdWNlZERhdGFcbiAgICApO1xuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyRCgxNSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIDJEIHRleHR1cmUgZnJvbSBhIHR5cGVkIGFycmF5IHdpdGggc3BlY2lmaWVkIHBhcmFtZXRlcnMuXG4gICAqIFRoaXMgbWV0aG9kIGlzIHVzZWZ1bCBmb3IgY3JlYXRpbmcgdGV4dHVyZXMgZnJvbSByYXcgcGl4ZWwgZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIGltYWdlRGF0YSAtIFRoZSB0eXBlZCBhcnJheSBjb250YWluaW5nIHRoZSBwaXhlbCBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGV4dHVyZSBjcmVhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcy50eXBlIC0gRGF0YSB0eXBlIG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIGF1dG9tYXRpY2FsbHlcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB0ZXh0dXJlXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlRnJvbVR5cGVkQXJyYXkoXG4gICAgaW1hZ2VEYXRhOiBUeXBlZEFycmF5LFxuICAgIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfToge1xuICAgICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtO1xuICAgICAgd2lkdGg6IFNpemU7XG4gICAgICBoZWlnaHQ6IFNpemU7XG4gICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bTtcbiAgICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gICAgfVxuICApOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkQoMTUsIHRleHR1cmUpO1xuICAgIGNvbnN0IGxldmVscyA9IGdlbmVyYXRlTWlwbWFwID8gTWF0aC5tYXgoTWF0aC5sb2cyKHdpZHRoKSwgTWF0aC5sb2cyKGhlaWdodCkpIDogMTtcbiAgICBnbC50ZXhTdG9yYWdlMkQoR0xfVEVYVFVSRV8yRCwgbGV2ZWxzLCBpbnRlcm5hbEZvcm1hdC5pbmRleCwgd2lkdGgsIGhlaWdodCk7XG4gICAgZ2wudGV4U3ViSW1hZ2UyRChcbiAgICAgIGdsLlRFWFRVUkVfMkQsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdC5pbmRleCxcbiAgICAgIHR5cGUuaW5kZXgsXG4gICAgICBpbWFnZURhdGEgYXMgYW55IGFzIEFycmF5QnVmZmVyVmlld1xuICAgICk7XG5cbiAgICB0aGlzLl9fZ2VuZXJhdGVNaXBtYXBzQW5kVW5iaW5kKGdsLCB3aWR0aCwgaGVpZ2h0LCBnZW5lcmF0ZU1pcG1hcCk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGNvbXByZXNzZWQgdGV4dHVyZSBmcm9tIHByZS10cmFuc2NvZGVkIHRleHR1cmUgZGF0YSBmb3IgbXVsdGlwbGUgbWlwIGxldmVscy5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB2YXJpb3VzIGNvbXByZXNzZWQgdGV4dHVyZSBmb3JtYXRzIGFuZCB1cGxvYWRzIHRoZSBkYXRhIHRvIEdQVS5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVEYXRhQXJyYXkgLSBBcnJheSBvZiB0ZXh0dXJlIGRhdGEgZm9yIGVhY2ggbWlwbWFwIGxldmVsXG4gICAqIEBwYXJhbSBjb21wcmVzc2lvblRleHR1cmVUeXBlIC0gVGhlIGNvbXByZXNzaW9uIGZvcm1hdCB0eXBlIChlLmcuLCBEWFQsIEVUQywgQVNUQylcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgY29tcHJlc3NlZCB0ZXh0dXJlXG4gICAqL1xuICBhc3luYyBjcmVhdGVDb21wcmVzc2VkVGV4dHVyZShcbiAgICB0ZXh0dXJlRGF0YUFycmF5OiBUZXh0dXJlRGF0YVtdLFxuICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGU6IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtXG4gICk6IFByb21pc2U8V2ViR0xSZXNvdXJjZUhhbmRsZT4ge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKSBhcyBSbldlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyRCgxNSwgdGV4dHVyZSk7XG5cbiAgICBjb25zdCBpbnRlcm5hbEZvcm1hdCA9IGNvbXByZXNzaW9uVGV4dHVyZVR5cGUuaW5kZXg7XG5cbiAgICBmb3IgKGNvbnN0IHRleHR1cmVEYXRhIG9mIHRleHR1cmVEYXRhQXJyYXkpIHtcbiAgICAgIGdsLmNvbXByZXNzZWRUZXhJbWFnZTJEKFxuICAgICAgICBnbC5URVhUVVJFXzJELFxuICAgICAgICB0ZXh0dXJlRGF0YS5sZXZlbCxcbiAgICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICAgIHRleHR1cmVEYXRhLndpZHRoLFxuICAgICAgICB0ZXh0dXJlRGF0YS5oZWlnaHQsXG4gICAgICAgIDAsXG4gICAgICAgIHRleHR1cmVEYXRhLmJ1ZmZlclxuICAgICAgKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkQoMTUpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBjb21wcmVzc2VkIHRleHR1cmUgZnJvbSBhIEJhc2lzIFVuaXZlcnNhbCBmaWxlLlxuICAgKiBUaGlzIG1ldGhvZCBhdXRvbWF0aWNhbGx5IGRldGVjdHMgdGhlIGJlc3QgY29tcHJlc3Npb24gZm9ybWF0IHN1cHBvcnRlZCBieSB0aGUgaGFyZHdhcmVcbiAgICogYW5kIHRyYW5zY29kZXMgdGhlIEJhc2lzIGZpbGUgYWNjb3JkaW5nbHkuXG4gICAqXG4gICAqIEBwYXJhbSBiYXNpc0ZpbGUgLSBUaGUgQmFzaXMgVW5pdmVyc2FsIGZpbGUgY29udGFpbmluZyB0aGUgY29tcHJlc3NlZCB0ZXh0dXJlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0ZXh0dXJlIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMuYm9yZGVyIC0gQm9yZGVyIHdpZHRoIChtdXN0IGJlIDAgaW4gV2ViR0wpXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgY29tcHJlc3NlZCB0ZXh0dXJlXG4gICAqL1xuICBjcmVhdGVDb21wcmVzc2VkVGV4dHVyZUZyb21CYXNpcyhcbiAgICBiYXNpc0ZpbGU6IEJhc2lzRmlsZSxcbiAgICB7XG4gICAgICBib3JkZXIsXG4gICAgfToge1xuICAgICAgYm9yZGVyOiBTaXplO1xuICAgIH1cbiAgKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgbGV0IGJhc2lzQ29tcHJlc3Npb25UeXBlOiBCYXNpc0NvbXByZXNzaW9uVHlwZUVudW07XG4gICAgbGV0IGNvbXByZXNzaW9uVHlwZTogSW5kZXg7XG5cbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBjb25zdCB0ZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpIGFzIFJuV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSk7XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlKTtcblxuICAgIGNvbnN0IHMzdGMgPSBnbC5nZXRFeHRlbnNpb24oJ1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9zM3RjJyk7XG4gICAgaWYgKHMzdGMpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuQkMzO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gczN0Yy5DT01QUkVTU0VEX1JHQkFfUzNUQ19EWFQ1X0VYVDtcbiAgICB9XG4gICAgY29uc3QgZXRjMSA9IGdsLmdldEV4dGVuc2lvbignV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2V0YzEnKTtcbiAgICBpZiAoZXRjMSkge1xuICAgICAgYmFzaXNDb21wcmVzc2lvblR5cGUgPSBCYXNpc0NvbXByZXNzaW9uVHlwZS5FVEMxO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gZXRjMS5DT01QUkVTU0VEX1JHQl9FVEMxX1dFQkdMO1xuICAgIH1cbiAgICBjb25zdCBhdGMgPSBnbC5nZXRFeHRlbnNpb24oJ1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hdGMnKTtcbiAgICBpZiAoYXRjKSB7XG4gICAgICBiYXNpc0NvbXByZXNzaW9uVHlwZSA9IEJhc2lzQ29tcHJlc3Npb25UeXBlLkFUQ19SR0JBO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gYXRjLkNPTVBSRVNTRURfUkdCQV9BVENfSU5URVJQT0xBVEVEX0FMUEhBX1dFQkdMO1xuICAgIH1cbiAgICBjb25zdCBldGMyID0gZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfZXRjJyk7XG4gICAgaWYgKGV0YzIpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuRVRDMjtcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IGV0YzIuQ09NUFJFU1NFRF9SR0JBOF9FVEMyX0VBQztcbiAgICB9XG4gICAgY29uc3QgcHZydGMgPVxuICAgICAgZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfcHZydGMnKSB8fCBnbC5nZXRFeHRlbnNpb24oJ1dFQktJVF9XRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfcHZydGMnKTtcbiAgICBpZiAocHZydGMpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuUFZSVEMxX1JHQkE7XG4gICAgICBjb21wcmVzc2lvblR5cGUgPSBwdnJ0Yy5DT01QUkVTU0VEX1JHQkFfUFZSVENfNEJQUFYxX0lNRztcbiAgICB9XG4gICAgY29uc3QgYXN0YyA9IGdsLmdldEV4dGVuc2lvbignV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2FzdGMnKTtcbiAgICBpZiAoYXN0Yykge1xuICAgICAgYmFzaXNDb21wcmVzc2lvblR5cGUgPSBCYXNpc0NvbXByZXNzaW9uVHlwZS5BU1RDO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gYXN0Yy5DT01QUkVTU0VEX1JHQkFfQVNUQ180eDRfS0hSO1xuICAgIH1cbiAgICBjb25zdCBtaXBtYXBEZXB0aCA9IGJhc2lzRmlsZS5nZXROdW1MZXZlbHMoMCk7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1pcG1hcERlcHRoOyBpKyspIHtcbiAgICAgIGNvbnN0IHdpZHRoID0gYmFzaXNGaWxlLmdldEltYWdlV2lkdGgoMCwgaSk7XG4gICAgICBjb25zdCBoZWlnaHQgPSBiYXNpc0ZpbGUuZ2V0SW1hZ2VIZWlnaHQoMCwgaSk7XG4gICAgICBjb25zdCB0ZXh0dXJlU291cmNlID0gdGhpcy5kZWNvZGVCYXNpc0ltYWdlKGJhc2lzRmlsZSwgYmFzaXNDb21wcmVzc2lvblR5cGUhLCAwLCBpKTtcbiAgICAgIGdsLmNvbXByZXNzZWRUZXhJbWFnZTJEKGdsLlRFWFRVUkVfMkQsIGksIGNvbXByZXNzaW9uVHlwZSEsIHdpZHRoLCBoZWlnaHQsIGJvcmRlciwgdGV4dHVyZVNvdXJjZSk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZTJEKDE1KTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWNvZGVzIGEgc3BlY2lmaWMgaW1hZ2UgYW5kIG1pcCBsZXZlbCBmcm9tIGEgQmFzaXMgVW5pdmVyc2FsIGZpbGUgdG8gdGhlIHRhcmdldCBjb21wcmVzc2lvbiBmb3JtYXQuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdGhlIHRyYW5zY29kaW5nIHByb2Nlc3MgZnJvbSBCYXNpcyBmb3JtYXQgdG8gaGFyZHdhcmUtc3BlY2lmaWMgZm9ybWF0cy5cbiAgICpcbiAgICogQHBhcmFtIGJhc2lzRmlsZSAtIFRoZSBCYXNpcyBVbml2ZXJzYWwgZmlsZSBjb250YWluaW5nIHRoZSB0ZXh0dXJlIGRhdGFcbiAgICogQHBhcmFtIGJhc2lzQ29tcHJlc3Npb25UeXBlIC0gVGhlIHRhcmdldCBjb21wcmVzc2lvbiBmb3JtYXQgdG8gdHJhbnNjb2RlIHRvXG4gICAqIEBwYXJhbSBpbWFnZUluZGV4IC0gSW5kZXggb2YgdGhlIGltYWdlIHRvIGRlY29kZSAoZm9yIHRleHR1cmUgYXJyYXlzKVxuICAgKiBAcGFyYW0gbGV2ZWxJbmRleCAtIE1pcCBsZXZlbCBpbmRleCB0byBkZWNvZGVcbiAgICogQHJldHVybnMgVWludDhBcnJheSBjb250YWluaW5nIHRoZSB0cmFuc2NvZGVkIHRleHR1cmUgZGF0YVxuICAgKi9cbiAgcHJpdmF0ZSBkZWNvZGVCYXNpc0ltYWdlKFxuICAgIGJhc2lzRmlsZTogQmFzaXNGaWxlLFxuICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlOiBCYXNpc0NvbXByZXNzaW9uVHlwZUVudW0sXG4gICAgaW1hZ2VJbmRleDogSW5kZXgsXG4gICAgbGV2ZWxJbmRleDogSW5kZXhcbiAgKSB7XG4gICAgY29uc3QgZXh0cmFjdFNpemUgPSBiYXNpc0ZpbGUuZ2V0SW1hZ2VUcmFuc2NvZGVkU2l6ZUluQnl0ZXMoaW1hZ2VJbmRleCwgbGV2ZWxJbmRleCwgYmFzaXNDb21wcmVzc2lvblR5cGUhLmluZGV4KTtcbiAgICBjb25zdCB0ZXh0dXJlU291cmNlID0gbmV3IFVpbnQ4QXJyYXkoZXh0cmFjdFNpemUpO1xuICAgIGlmICghYmFzaXNGaWxlLnRyYW5zY29kZUltYWdlKHRleHR1cmVTb3VyY2UsIGltYWdlSW5kZXgsIGxldmVsSW5kZXgsIGJhc2lzQ29tcHJlc3Npb25UeXBlIS5pbmRleCwgMCwgMCkpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKCdmYWlsZWQgdG8gdHJhbnNjb2RlIHRoZSBpbWFnZS4nKTtcbiAgICB9XG4gICAgcmV0dXJuIHRleHR1cmVTb3VyY2U7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyBmcmFtZWJ1ZmZlciBvYmplY3QgZm9yIG9mZi1zY3JlZW4gcmVuZGVyaW5nLlxuICAgKiBGcmFtZWJ1ZmZlcnMgYXJlIHVzZWQgZm9yIHJlbmRlci10by10ZXh0dXJlIG9wZXJhdGlvbnMgYW5kIHBvc3QtcHJvY2Vzc2luZyBlZmZlY3RzLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIGZyYW1lYnVmZmVyIG9iamVjdFxuICAgKi9cbiAgY3JlYXRlRnJhbWVCdWZmZXJPYmplY3QoKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgY29uc3QgZmJvID0gZ2wuY3JlYXRlRnJhbWVidWZmZXIoKTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGZibyEpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIGEgY29sb3IgYnVmZmVyICh0ZXh0dXJlIG9yIHJlbmRlcmJ1ZmZlcikgdG8gYSBmcmFtZWJ1ZmZlciBvYmplY3QuXG4gICAqIFRoaXMgbWV0aG9kIHN1cHBvcnRzIGJvdGggcmVndWxhciB0ZXh0dXJlcyBhbmQgbXVsdGl2aWV3IFZSIHRleHR1cmVzLlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSBhdHRhY2htZW50SW5kZXggLSBUaGUgY29sb3IgYXR0YWNobWVudCBpbmRleCAoMC1iYXNlZClcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgLSBUaGUgdGV4dHVyZSBvciByZW5kZXJidWZmZXIgdG8gYXR0YWNoXG4gICAqL1xuICBhdHRhY2hDb2xvckJ1ZmZlclRvRnJhbWVCdWZmZXJPYmplY3QoZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyLCBhdHRhY2htZW50SW5kZXg6IEluZGV4LCByZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgY29uc3QgZmJvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKGZyYW1lYnVmZmVyLmZyYW1lYnVmZmVyVUlEKSEgYXMgV2ViR0xGcmFtZWJ1ZmZlcjtcblxuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgZmJvKTtcblxuICAgIGNvbnN0IHJlbmRlcmFibGVXZWJHTFJlc291cmNlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHJlbmRlcmFibGUuX3RleHR1cmVSZXNvdXJjZVVpZCkhIGFzIFdlYkdMVGV4dHVyZTtcbiAgICBjb25zdCBhdHRhY2htZW50SWQgPSB0aGlzLl9fZ2x3IS5jb2xvckF0dGFjaG1lbnQoYXR0YWNobWVudEluZGV4KTtcblxuICAgIGlmIChyZW5kZXJhYmxlIGluc3RhbmNlb2YgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXkpIHtcbiAgICAgIC8vIEl0J3MgbXVzdCBiZSBUZXh0dXJlQXJyYXkgZm9yIE11bHRpVmlldyBWUiBSZW5kZXJpbmdcbiAgICAgIChyZW5kZXJhYmxlIGFzIFJlbmRlclRhcmdldFRleHR1cmUyREFycmF5KS5fZmJvID0gZnJhbWVidWZmZXI7XG4gICAgICBpZiAodGhpcy5fX2dsdyEud2ViZ2wyRXh0TUxUVklFVyEuaXNfbXVsdGlzYW1wbGUpIHtcbiAgICAgICAgdGhpcy5fX2dsdyEud2ViZ2wyRXh0TUxUVklFVyEuZnJhbWVidWZmZXJUZXh0dXJlTXVsdGlzYW1wbGVNdWx0aXZpZXdPVlIoXG4gICAgICAgICAgZ2wuRFJBV19GUkFNRUJVRkZFUixcbiAgICAgICAgICBhdHRhY2htZW50SWQsXG4gICAgICAgICAgcmVuZGVyYWJsZVdlYkdMUmVzb3VyY2UsXG4gICAgICAgICAgMCxcbiAgICAgICAgICA0LCAvLyBzYW1wbGUgY291bnRcbiAgICAgICAgICAwLFxuICAgICAgICAgIHJlbmRlcmFibGUuYXJyYXlMZW5ndGhcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMuX19nbHchLndlYmdsMkV4dE1MVFZJRVchLmZyYW1lYnVmZmVyVGV4dHVyZU11bHRpdmlld09WUihcbiAgICAgICAgICBnbC5EUkFXX0ZSQU1FQlVGRkVSLFxuICAgICAgICAgIGF0dGFjaG1lbnRJZCxcbiAgICAgICAgICByZW5kZXJhYmxlV2ViR0xSZXNvdXJjZSxcbiAgICAgICAgICAwLFxuICAgICAgICAgIDAsXG4gICAgICAgICAgcmVuZGVyYWJsZS5hcnJheUxlbmd0aFxuICAgICAgICApO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAocmVuZGVyYWJsZSBpbnN0YW5jZW9mIFJlbmRlclRhcmdldFRleHR1cmUpIHtcbiAgICAgIChyZW5kZXJhYmxlIGFzIFJlbmRlclRhcmdldFRleHR1cmUpLl9mYm8gPSBmcmFtZWJ1ZmZlcjtcbiAgICAgIGdsLmZyYW1lYnVmZmVyVGV4dHVyZTJEKGdsLkZSQU1FQlVGRkVSLCBhdHRhY2htZW50SWQsIGdsLlRFWFRVUkVfMkQsIHJlbmRlcmFibGVXZWJHTFJlc291cmNlLCAwKTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gSXQncyBtdXN0IGJlIFJlbmRlckJ1ZmZlclxuICAgICAgKHJlbmRlcmFibGUgYXMgUmVuZGVyQnVmZmVyKS5fZmJvID0gZnJhbWVidWZmZXI7XG4gICAgICBnbC5mcmFtZWJ1ZmZlclJlbmRlcmJ1ZmZlcihcbiAgICAgICAgZ2wuRlJBTUVCVUZGRVIsXG4gICAgICAgIGF0dGFjaG1lbnRJZCxcbiAgICAgICAgZ2wuUkVOREVSQlVGRkVSLFxuICAgICAgICByZW5kZXJhYmxlV2ViR0xSZXNvdXJjZSBhcyBhbnkgYXMgV2ViR0xSZW5kZXJidWZmZXJcbiAgICAgICk7XG4gICAgfVxuXG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBudWxsKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBdHRhY2hlcyBhIHNwZWNpZmljIGxheWVyIG9mIGEgdGV4dHVyZSBhcnJheSB0byBhIGZyYW1lYnVmZmVyIG9iamVjdC5cbiAgICogVGhpcyBtZXRob2QgaXMgdXNlZnVsIGZvciByZW5kZXJpbmcgdG8gaW5kaXZpZHVhbCBsYXllcnMgb2YgYSB0ZXh0dXJlIGFycmF5LlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSBhdHRhY2htZW50SW5kZXggLSBUaGUgY29sb3IgYXR0YWNobWVudCBpbmRleCAoMC1iYXNlZClcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgLSBUaGUgdGV4dHVyZSBhcnJheSB0byBhdHRhY2hcbiAgICogQHBhcmFtIGxheWVySW5kZXggLSBUaGUgbGF5ZXIgaW5kZXggd2l0aGluIHRoZSB0ZXh0dXJlIGFycmF5XG4gICAqIEBwYXJhbSBtaXBMZXZlbCAtIFRoZSBtaXAgbGV2ZWwgdG8gYXR0YWNoXG4gICAqL1xuICBhdHRhY2hDb2xvckJ1ZmZlckxheWVyVG9GcmFtZUJ1ZmZlck9iamVjdChcbiAgICBmcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsXG4gICAgYXR0YWNobWVudEluZGV4OiBJbmRleCxcbiAgICByZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSxcbiAgICBsYXllckluZGV4OiBJbmRleCxcbiAgICBtaXBMZXZlbDogSW5kZXhcbiAgKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCBmYm8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UoZnJhbWVidWZmZXIuZnJhbWVidWZmZXJVSUQpISBhcyBXZWJHTEZyYW1lYnVmZmVyO1xuXG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBmYm8pO1xuXG4gICAgY29uc3QgcmVuZGVyYWJsZVdlYkdMUmVzb3VyY2UgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UocmVuZGVyYWJsZS5fdGV4dHVyZVJlc291cmNlVWlkKSEgYXMgV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IGF0dGFjaG1lbnRJZCA9IHRoaXMuX19nbHchLmNvbG9yQXR0YWNobWVudChhdHRhY2htZW50SW5kZXgpO1xuXG4gICAgKHJlbmRlcmFibGUgYXMgUmVuZGVyVGFyZ2V0VGV4dHVyZSkuX2ZibyA9IGZyYW1lYnVmZmVyO1xuICAgIGdsLmZyYW1lYnVmZmVyVGV4dHVyZUxheWVyKGdsLkZSQU1FQlVGRkVSLCBhdHRhY2htZW50SWQsIHJlbmRlcmFibGVXZWJHTFJlc291cmNlLCBtaXBMZXZlbCwgbGF5ZXJJbmRleCk7XG5cbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIGEgc3BlY2lmaWMgZmFjZSBvZiBhIGN1YmUgdGV4dHVyZSB0byBhIGZyYW1lYnVmZmVyIG9iamVjdC5cbiAgICogVGhpcyBtZXRob2QgaXMgdXNlZCBmb3IgcmVuZGVyaW5nIHRvIGluZGl2aWR1YWwgZmFjZXMgb2YgY3ViZSBtYXBzLlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSBhdHRhY2htZW50SW5kZXggLSBUaGUgY29sb3IgYXR0YWNobWVudCBpbmRleCAoMC1iYXNlZClcbiAgICogQHBhcmFtIGZhY2VJbmRleCAtIFRoZSBjdWJlIGZhY2UgaW5kZXggKDAtNTogK1gsIC1YLCArWSwgLVksICtaLCAtWilcbiAgICogQHBhcmFtIG1pcExldmVsIC0gVGhlIG1pcCBsZXZlbCB0byBhdHRhY2hcbiAgICogQHBhcmFtIHJlbmRlcmFibGUgLSBUaGUgY3ViZSB0ZXh0dXJlIHRvIGF0dGFjaFxuICAgKi9cbiAgYXR0YWNoQ29sb3JCdWZmZXJDdWJlVG9GcmFtZUJ1ZmZlck9iamVjdChcbiAgICBmcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsXG4gICAgYXR0YWNobWVudEluZGV4OiBJbmRleCxcbiAgICBmYWNlSW5kZXg6IEluZGV4LFxuICAgIG1pcExldmVsOiBJbmRleCxcbiAgICByZW5kZXJhYmxlOiBJUmVuZGVyYWJsZVxuICApIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IGZibyA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShmcmFtZWJ1ZmZlci5mcmFtZWJ1ZmZlclVJRCkhIGFzIFdlYkdMRnJhbWVidWZmZXI7XG5cbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIGZibyk7XG5cbiAgICBjb25zdCByZW5kZXJhYmxlV2ViR0xSZXNvdXJjZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShyZW5kZXJhYmxlLl90ZXh0dXJlUmVzb3VyY2VVaWQpISBhcyBXZWJHTFRleHR1cmU7XG4gICAgY29uc3QgYXR0YWNobWVudElkID0gdGhpcy5fX2dsdyEuY29sb3JBdHRhY2htZW50KGF0dGFjaG1lbnRJbmRleCk7XG5cbiAgICAocmVuZGVyYWJsZSBhcyBSZW5kZXJCdWZmZXIpLl9mYm8gPSBmcmFtZWJ1ZmZlcjtcbiAgICBnbC5mcmFtZWJ1ZmZlclRleHR1cmUyRChcbiAgICAgIGdsLkZSQU1FQlVGRkVSLFxuICAgICAgYXR0YWNobWVudElkLFxuICAgICAgZ2wuVEVYVFVSRV9DVUJFX01BUF9QT1NJVElWRV9YICsgZmFjZUluZGV4LFxuICAgICAgcmVuZGVyYWJsZVdlYkdMUmVzb3VyY2UsXG4gICAgICBtaXBMZXZlbFxuICAgICk7XG5cbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIGEgZGVwdGggYnVmZmVyIHRvIGEgZnJhbWVidWZmZXIgb2JqZWN0LlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIC0gVGhlIGRlcHRoIHRleHR1cmUgb3IgcmVuZGVyYnVmZmVyIHRvIGF0dGFjaFxuICAgKi9cbiAgYXR0YWNoRGVwdGhCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KGZyYW1lYnVmZmVyOiBGcmFtZUJ1ZmZlciwgcmVuZGVyYWJsZTogSVJlbmRlcmFibGUpIHtcbiAgICB0aGlzLl9fYXR0YWNoRGVwdGhPclN0ZW5jaWxCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KGZyYW1lYnVmZmVyLCByZW5kZXJhYmxlLCAzNjA5Nik7IC8vIGdsLkRFUFRIX0FUVEFDSE1FTlRcbiAgfVxuXG4gIC8qKlxuICAgKiBBdHRhY2hlcyBhIHN0ZW5jaWwgYnVmZmVyIHRvIGEgZnJhbWVidWZmZXIgb2JqZWN0LlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIC0gVGhlIHN0ZW5jaWwgdGV4dHVyZSBvciByZW5kZXJidWZmZXIgdG8gYXR0YWNoXG4gICAqL1xuICBhdHRhY2hTdGVuY2lsQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChmcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXIsIHJlbmRlcmFibGU6IElSZW5kZXJhYmxlKSB7XG4gICAgdGhpcy5fX2F0dGFjaERlcHRoT3JTdGVuY2lsQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdChmcmFtZWJ1ZmZlciwgcmVuZGVyYWJsZSwgMzYxMjgpOyAvLyBnbC5TVEVOQ0lMX0FUVEFDSE1FTlRcbiAgfVxuXG4gIC8qKlxuICAgKiBBdHRhY2hlcyBhIGNvbWJpbmVkIGRlcHRoLXN0ZW5jaWwgYnVmZmVyIHRvIGEgZnJhbWVidWZmZXIgb2JqZWN0LlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIC0gVGhlIGRlcHRoLXN0ZW5jaWwgdGV4dHVyZSBvciByZW5kZXJidWZmZXIgdG8gYXR0YWNoXG4gICAqL1xuICBhdHRhY2hEZXB0aFN0ZW5jaWxCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KGZyYW1lYnVmZmVyOiBGcmFtZUJ1ZmZlciwgcmVuZGVyYWJsZTogSVJlbmRlcmFibGUpIHtcbiAgICB0aGlzLl9fYXR0YWNoRGVwdGhPclN0ZW5jaWxCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KGZyYW1lYnVmZmVyLCByZW5kZXJhYmxlLCAzMzMwNik7IC8vIGdsLkRFUFRIX1NURU5DSUxfQVRUQUNITUVOVFxuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCBmb3IgYXR0YWNoaW5nIGRlcHRoIG9yIHN0ZW5jaWwgYnVmZmVycyB0byBmcmFtZWJ1ZmZlcnMuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdGhlIGNvbW1vbiBsb2dpYyBmb3IgZGVwdGgsIHN0ZW5jaWwsIGFuZCBkZXB0aC1zdGVuY2lsIGF0dGFjaG1lbnRzLlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gYXR0YWNoIHRvXG4gICAqIEBwYXJhbSByZW5kZXJhYmxlIC0gVGhlIHRleHR1cmUgb3IgcmVuZGVyYnVmZmVyIHRvIGF0dGFjaFxuICAgKiBAcGFyYW0gYXR0YWNobWVudFR5cGUgLSBUaGUgV2ViR0wgYXR0YWNobWVudCB0eXBlIGNvbnN0YW50XG4gICAqL1xuICBwcml2YXRlIF9fYXR0YWNoRGVwdGhPclN0ZW5jaWxCdWZmZXJUb0ZyYW1lQnVmZmVyT2JqZWN0KFxuICAgIGZyYW1lYnVmZmVyOiBGcmFtZUJ1ZmZlcixcbiAgICByZW5kZXJhYmxlOiBJUmVuZGVyYWJsZSxcbiAgICBhdHRhY2htZW50VHlwZTogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgY29uc3QgZmJvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKGZyYW1lYnVmZmVyLmZyYW1lYnVmZmVyVUlEKSEgYXMgV2ViR0xGcmFtZWJ1ZmZlcjtcblxuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgZmJvKTtcblxuICAgIGNvbnN0IHJlbmRlcmFibGVXZWJHTFJlc291cmNlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHJlbmRlcmFibGUuX3RleHR1cmVSZXNvdXJjZVVpZCkhIGFzIFdlYkdMVGV4dHVyZTtcblxuICAgIGlmIChyZW5kZXJhYmxlIGluc3RhbmNlb2YgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXkpIHtcbiAgICAgIC8vIEl0J3MgbXVzdCBiZSBUZXh0dXJlQXJyYXkgZm9yIE11bHRpVmlldyBWUiBSZW5kZXJpbmdcbiAgICAgIChyZW5kZXJhYmxlIGFzIFJlbmRlclRhcmdldFRleHR1cmUyREFycmF5KS5fZmJvID0gZnJhbWVidWZmZXI7XG4gICAgICBpZiAodGhpcy5fX2dsdyEud2ViZ2wyRXh0TUxUVklFVyEuaXNfbXVsdGlzYW1wbGUpIHtcbiAgICAgICAgdGhpcy5fX2dsdyEud2ViZ2wyRXh0TUxUVklFVyEuZnJhbWVidWZmZXJUZXh0dXJlTXVsdGlzYW1wbGVNdWx0aXZpZXdPVlIoXG4gICAgICAgICAgZ2wuRFJBV19GUkFNRUJVRkZFUixcbiAgICAgICAgICBhdHRhY2htZW50VHlwZSxcbiAgICAgICAgICByZW5kZXJhYmxlV2ViR0xSZXNvdXJjZSxcbiAgICAgICAgICAwLFxuICAgICAgICAgIDQsIC8vIHNhbXBsZSBjb3VudFxuICAgICAgICAgIDAsXG4gICAgICAgICAgcmVuZGVyYWJsZS5hcnJheUxlbmd0aFxuICAgICAgICApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5fX2dsdyEud2ViZ2wyRXh0TUxUVklFVyEuZnJhbWVidWZmZXJUZXh0dXJlTXVsdGl2aWV3T1ZSKFxuICAgICAgICAgIGdsLkRSQVdfRlJBTUVCVUZGRVIsXG4gICAgICAgICAgYXR0YWNobWVudFR5cGUsXG4gICAgICAgICAgcmVuZGVyYWJsZVdlYkdMUmVzb3VyY2UsXG4gICAgICAgICAgMCxcbiAgICAgICAgICAwLFxuICAgICAgICAgIHJlbmRlcmFibGUuYXJyYXlMZW5ndGhcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKHJlbmRlcmFibGUgaW5zdGFuY2VvZiBSZW5kZXJUYXJnZXRUZXh0dXJlKSB7XG4gICAgICAocmVuZGVyYWJsZSBhcyBSZW5kZXJUYXJnZXRUZXh0dXJlKS5fZmJvID0gZnJhbWVidWZmZXI7XG4gICAgICBnbC5mcmFtZWJ1ZmZlclRleHR1cmUyRChnbC5GUkFNRUJVRkZFUiwgYXR0YWNobWVudFR5cGUsIGdsLlRFWFRVUkVfMkQsIHJlbmRlcmFibGVXZWJHTFJlc291cmNlLCAwKTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gSXQncyBtdXN0IGJlIFJlbmRlckJ1ZmZlclxuICAgICAgKHJlbmRlcmFibGUgYXMgUmVuZGVyQnVmZmVyKS5fZmJvID0gZnJhbWVidWZmZXI7XG4gICAgICBnbC5mcmFtZWJ1ZmZlclJlbmRlcmJ1ZmZlcihcbiAgICAgICAgZ2wuRlJBTUVCVUZGRVIsXG4gICAgICAgIGF0dGFjaG1lbnRUeXBlLFxuICAgICAgICBnbC5SRU5ERVJCVUZGRVIsXG4gICAgICAgIHJlbmRlcmFibGVXZWJHTFJlc291cmNlIGFzIGFueSBhcyBXZWJHTFJlbmRlcmJ1ZmZlclxuICAgICAgKTtcbiAgICB9XG5cbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBSZW5kZXJidWZmZXJcbiAgICovXG4gIGNyZWF0ZVJlbmRlckJ1ZmZlcihcbiAgICB3aWR0aDogU2l6ZSxcbiAgICBoZWlnaHQ6IFNpemUsXG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtLFxuICAgIGlzTVNBQTogYm9vbGVhbixcbiAgICBzYW1wbGVDb3VudE1TQUE6IENvdW50XG4gICkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuICAgIGNvbnN0IHJlbmRlckJ1ZmZlciA9IGdsLmNyZWF0ZVJlbmRlcmJ1ZmZlcigpO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UocmVuZGVyQnVmZmVyISk7XG5cbiAgICBnbC5iaW5kUmVuZGVyYnVmZmVyKGdsLlJFTkRFUkJVRkZFUiwgcmVuZGVyQnVmZmVyKTtcbiAgICBpZiAoaXNNU0FBKSB7XG4gICAgICAoZ2wgYXMgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCkucmVuZGVyYnVmZmVyU3RvcmFnZU11bHRpc2FtcGxlKFxuICAgICAgICBnbC5SRU5ERVJCVUZGRVIsXG4gICAgICAgIHNhbXBsZUNvdW50TVNBQSxcbiAgICAgICAgKGdsIGFzIGFueSlbaW50ZXJuYWxGb3JtYXQuc3RyXSxcbiAgICAgICAgd2lkdGgsXG4gICAgICAgIGhlaWdodFxuICAgICAgKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZ2wucmVuZGVyYnVmZmVyU3RvcmFnZShnbC5SRU5ERVJCVUZGRVIsIChnbCBhcyBhbnkpW2ludGVybmFsRm9ybWF0LnN0cl0sIHdpZHRoLCBoZWlnaHQpO1xuICAgIH1cbiAgICBnbC5iaW5kUmVuZGVyYnVmZmVyKGdsLlJFTkRFUkJVRkZFUiwgbnVsbCk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogc2V0IGRyYXdUYXJnZXRzXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlclxuICAgKi9cbiAgc2V0RHJhd1RhcmdldHMocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgIGlmIChmcmFtZWJ1ZmZlcikge1xuICAgICAgY29uc3QgcmVuZGVyQnVmZmVyVGFyZ2V0RW51bXMgPSByZW5kZXJQYXNzLmdldFJlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHMoKTtcbiAgICAgIGlmIChJcy5leGlzdChyZW5kZXJCdWZmZXJUYXJnZXRFbnVtcykpIHtcbiAgICAgICAgdGhpcy5fX2dsdyEuZHJhd0J1ZmZlcnMocmVuZGVyQnVmZmVyVGFyZ2V0RW51bXMpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5fX2dsdyEuZHJhd0J1ZmZlcnMoZnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50c1JlbmRlckJ1ZmZlclRhcmdldHMpO1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLl9fZ2x3IS5kcmF3QnVmZmVycyhbUmVuZGVyQnVmZmVyVGFyZ2V0LkJhY2tdKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogYmluZCBGcmFtZWJ1ZmZlclxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXJcbiAgICovXG4gIGJpbmRGcmFtZWJ1ZmZlcihmcmFtZWJ1ZmZlcj86IEZyYW1lQnVmZmVyKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgaWYgKGZyYW1lYnVmZmVyKSB7XG4gICAgICBjb25zdCBmYm9VaWQgPSBmcmFtZWJ1ZmZlci5jZ0FwaVJlc291cmNlVWlkO1xuICAgICAgY29uc3QgZmJvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKGZib1VpZCkgYXMgV2ViR0xGcmFtZWJ1ZmZlcjtcbiAgICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgZmJvKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBudWxsKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogdW5iaW5kIEZyYW1lYnVmZmVyXG4gICAqL1xuICB1bmJpbmRGcmFtZWJ1ZmZlcigpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIFJlbmRlclRhcmdldFRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtMFxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIG1pcExldmVsQ291bnQsXG4gICAgZm9ybWF0LFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIG1pcExldmVsQ291bnQ6IENvdW50O1xuICAgIGZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gIH0pIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKSBhcyBSbldlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyRCgxNSwgdGV4dHVyZSk7XG5cbiAgICBnbC50ZXhTdG9yYWdlMkQoZ2wuVEVYVFVSRV8yRCwgbWlwTGV2ZWxDb3VudCwgZm9ybWF0LmluZGV4LCB3aWR0aCwgaGVpZ2h0KTtcblxuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyRCgxNSk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgUmVuZGVyVGFyZ2V0VGV4dHVyZUFycmF5XG4gICAqIEBwYXJhbSBwYXJhbTBcbiAgICogQHJldHVybnNcbiAgICovXG4gIGNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmVBcnJheSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIGludGVybmFsRm9ybWF0LFxuICAgIGFycmF5TGVuZ3RoLFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBhcnJheUxlbmd0aDogQ291bnQ7XG4gIH0pOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKSBhcyBSbldlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyREFycmF5KDE1LCB0ZXh0dXJlKTtcbiAgICBnbC50ZXhTdG9yYWdlM0QoZ2wuVEVYVFVSRV8yRF9BUlJBWSwgMSwgaW50ZXJuYWxGb3JtYXQuaW5kZXgsIHdpZHRoLCBoZWlnaHQsIGFycmF5TGVuZ3RoKTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkRBcnJheSgxNSk7XG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIFJlbmRlclRhcmdldFRleHR1cmVDdWJlXG4gICAqIEBwYXJhbSBwYXJhbTBcbiAgICogQHJldHVybnNcbiAgICovXG4gIGNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmVDdWJlKHtcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgICBmb3JtYXQsXG4gIH06IHtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogU2l6ZTtcbiAgICBmb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICB9KSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlQ3ViZSgxNSwgdGV4dHVyZSk7XG5cbiAgICBnbC50ZXhTdG9yYWdlMkQoZ2wuVEVYVFVSRV9DVUJFX01BUCwgbWlwTGV2ZWxDb3VudCwgZm9ybWF0LmluZGV4LCB3aWR0aCwgaGVpZ2h0KTtcblxuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmVDdWJlKDE1KTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgYSBDdWJlVGV4dHVyZVxuICAgKlxuICAgKiBAcGFyYW0gbWlwTGV2ZWxDb3VudFxuICAgKiBAcGFyYW0gaW1hZ2VzXG4gICAqIEBwYXJhbSB3aWR0aFxuICAgKiBAcGFyYW0gaGVpZ2h0XG4gICAqIEByZXR1cm5zIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgY3JlYXRlQ3ViZVRleHR1cmUoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQsXG4gICAgaW1hZ2VzOiBBcnJheTx7XG4gICAgICBwb3NYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgfT4sXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplXG4gICk6IFtudW1iZXIsIFNhbXBsZXJdIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcblxuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlQ3ViZSgxNSwgdGV4dHVyZSk7XG5cbiAgICBjb25zdCB3cmFwUyA9IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2U7XG4gICAgY29uc3Qgd3JhcFQgPSBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlO1xuICAgIGxldCBtaW5GaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcjtcbiAgICBsZXQgbWFnRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXI7XG4gICAgaWYgKFxuICAgICAgKGltYWdlc1swXS5wb3NYIGFzIGFueSkuaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5IRFJfTElORUFSICYmXG4gICAgICB0aGlzLl9fZ2x3IS5pc05vdFN1cHBvcnRXZWJHTDFFeHRlbnNpb24oZW5naW5lLmNvbmZpZywgV2ViR0xFeHRlbnNpb24uVGV4dHVyZUZsb2F0TGluZWFyKVxuICAgICkge1xuICAgICAgaWYgKG1pcExldmVsQ291bnQgPj0gMikge1xuICAgICAgICBtaW5GaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLk5lYXJlc3RNaXBtYXBOZWFyZXN0O1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgbWluRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5OZWFyZXN0O1xuICAgICAgfVxuICAgICAgbWFnRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5OZWFyZXN0O1xuICAgIH0gZWxzZSB7XG4gICAgICBpZiAobWlwTGV2ZWxDb3VudCA+PSAyKSB7XG4gICAgICAgIG1pbkZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgbWluRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXI7XG4gICAgICB9XG4gICAgICBtYWdGaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcjtcbiAgICB9XG5cbiAgICBjb25zdCBzYW1wbGVyID0gbmV3IFNhbXBsZXIoZW5naW5lLCB7IHdyYXBTLCB3cmFwVCwgbWluRmlsdGVyLCBtYWdGaWx0ZXIgfSk7XG4gICAgc2FtcGxlci5jcmVhdGUoKTtcblxuICAgIGNvbnN0IGxvYWRJbWFnZVRvR1BVID0gKGltYWdlOiBEaXJlY3RUZXh0dXJlRGF0YSwgY3ViZU1hcFNpZGU6IG51bWJlciwgaTogSW5kZXgpID0+IHtcbiAgICAgIGlmICgoaW1hZ2UgYXMgYW55KS5oZHJpRm9ybWF0ID09PSBIZHJpRm9ybWF0LkhEUl9MSU5FQVIpIHtcbiAgICAgICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICAgICAgZ2wudGV4SW1hZ2UyRChcbiAgICAgICAgICBjdWJlTWFwU2lkZSxcbiAgICAgICAgICBpLFxuICAgICAgICAgIGVuZ2luZS5jb25maWcuaXNNb2JpbGUgPyBnbC5SR0IxNkYgOiBnbC5SR0IzMkYsXG4gICAgICAgICAgKGltYWdlIGFzIGFueSkud2lkdGgsXG4gICAgICAgICAgKGltYWdlIGFzIGFueSkuaGVpZ2h0LFxuICAgICAgICAgIDAsXG4gICAgICAgICAgZ2wuUkdCLFxuICAgICAgICAgIGdsLkZMT0FULFxuICAgICAgICAgIChpbWFnZSBhcyBhbnkpLmRhdGFGbG9hdFxuICAgICAgICApO1xuICAgICAgfSBlbHNlIGlmICgoaW1hZ2UgYXMgYW55KS5yZ2I5ZTUgIT0gbnVsbCkge1xuICAgICAgICAvLyBOYXRpdmUgc2hhcmVkLWV4cG9uZW50IEhEUiBmb3JtYXQ6IDQgYnl0ZXMgcGVyIHRleGVsIGFuZCBmaWx0ZXJhYmxlIGJ5IHRoZSBHUFUgaW5cbiAgICAgICAgLy8gbGluZWFyIHJhZGlhbmNlLiBBdm9pZHMgdGhlIGV4dHJhIG1lbW9yeSBvZiBhIGZsb2F0IGN1YmVtYXAuXG4gICAgICAgIGNvbnN0IGdsMiA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgICAgICBnbDIudGV4SW1hZ2UyRChcbiAgICAgICAgICBjdWJlTWFwU2lkZSxcbiAgICAgICAgICBpLFxuICAgICAgICAgIGdsMi5SR0I5X0U1LFxuICAgICAgICAgIChpbWFnZSBhcyBhbnkpLndpZHRoLFxuICAgICAgICAgIChpbWFnZSBhcyBhbnkpLmhlaWdodCxcbiAgICAgICAgICAwLFxuICAgICAgICAgIGdsMi5SR0IsXG4gICAgICAgICAgZ2wyLlVOU0lHTkVEX0lOVF81XzlfOV85X1JFVixcbiAgICAgICAgICAoaW1hZ2UgYXMgYW55KS5yZ2I5ZTVcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSBpZiAoaW1hZ2UgaW5zdGFuY2VvZiBIVE1MSW1hZ2VFbGVtZW50IHx8IGltYWdlIGluc3RhbmNlb2YgSFRNTENhbnZhc0VsZW1lbnQpIHtcbiAgICAgICAgZ2wudGV4SW1hZ2UyRChjdWJlTWFwU2lkZSwgaSwgZ2wuUkdCQSwgZ2wuUkdCQSwgZ2wuVU5TSUdORURfQllURSwgaW1hZ2UpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZ2wudGV4SW1hZ2UyRChcbiAgICAgICAgICBjdWJlTWFwU2lkZSxcbiAgICAgICAgICBpLFxuICAgICAgICAgIGdsLlJHQkEsXG4gICAgICAgICAgd2lkdGggLyAyICoqIGksXG4gICAgICAgICAgaGVpZ2h0IC8gMiAqKiBpLFxuICAgICAgICAgIDAsXG4gICAgICAgICAgZ2wuUkdCQSxcbiAgICAgICAgICBnbC5VTlNJR05FRF9CWVRFLFxuICAgICAgICAgIGltYWdlIGFzIEFycmF5QnVmZmVyVmlld1xuICAgICAgICApO1xuICAgICAgfVxuICAgIH07XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGltYWdlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgaW1hZ2UgPSBpbWFnZXNbaV07XG4gICAgICBsb2FkSW1hZ2VUb0dQVShpbWFnZS5wb3NYLCBnbC5URVhUVVJFX0NVQkVfTUFQX1BPU0lUSVZFX1gsIGkpO1xuICAgICAgbG9hZEltYWdlVG9HUFUoaW1hZ2UubmVnWCwgZ2wuVEVYVFVSRV9DVUJFX01BUF9ORUdBVElWRV9YLCBpKTtcbiAgICAgIGxvYWRJbWFnZVRvR1BVKGltYWdlLnBvc1ksIGdsLlRFWFRVUkVfQ1VCRV9NQVBfUE9TSVRJVkVfWSwgaSk7XG4gICAgICBsb2FkSW1hZ2VUb0dQVShpbWFnZS5uZWdZLCBnbC5URVhUVVJFX0NVQkVfTUFQX05FR0FUSVZFX1ksIGkpO1xuICAgICAgbG9hZEltYWdlVG9HUFUoaW1hZ2UucG9zWiwgZ2wuVEVYVFVSRV9DVUJFX01BUF9QT1NJVElWRV9aLCBpKTtcbiAgICAgIGxvYWRJbWFnZVRvR1BVKGltYWdlLm5lZ1osIGdsLlRFWFRVUkVfQ1VCRV9NQVBfTkVHQVRJVkVfWiwgaSk7XG4gICAgfVxuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmVDdWJlKDE1KTtcblxuICAgIHJldHVybiBbcmVzb3VyY2VIYW5kbGUsIHNhbXBsZXJdO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBDdWJlIFRleHR1cmUgZnJvbSBpbWFnZSBmaWxlcy5cbiAgICogQHBhcmFtIGJhc2VVcmkgdGhlIGJhc2UgdXJpIHRvIGxvYWQgaW1hZ2VzO1xuICAgKiBAcGFyYW0gbWlwTGV2ZWxDb3VudCB0aGUgbnVtYmVyIG9mIG1pcCBsZXZlbHMgKGluY2x1ZGUgcm9vdCBsZXZlbCkuIGlmIG5vIG1pcG1hcCwgdGhlIHZhbHVlIHNob3VsZCBiZSAxO1xuICAgKiBAcmV0dXJucyB0aGUgV2ViR0xSZXNvdXJjZUhhbmRsZSBmb3IgdGhlIGdlbmVyYXRlZCBDdWJlIFRleHR1cmVcbiAgICovXG4gIGFzeW5jIGNyZWF0ZUN1YmVUZXh0dXJlRnJvbUZpbGVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGJhc2VVcmk6IHN0cmluZyxcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudCxcbiAgICBpc05hbWVQb3NOZWc6IGJvb2xlYW4sXG4gICAgaGRyaUZvcm1hdDogSGRyaUZvcm1hdEVudW1cbiAgKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgY29uc3QgZ2wyID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgLy8gUkdCOV9FNSBQTkcgZmlsZXMgc3RvcmUgdGhlIHBhY2tlZCBSR0I5X0U1IHdvcmQ7IHRoZSBuYXRpdmUgdGV4dHVyZSBpcyB1cGxvYWRlZCB3aXRoIHRoZVxuICAgIC8vIGhhcmR3YXJlIHNoYXJlZC1leHBvbmVudCBmb3JtYXQgc28gZmlsdGVyaW5nIGhhcHBlbnMgaW4gbGluZWFyIHJhZGlhbmNlLlxuICAgIGNvbnN0IGlzUmdiOUU1UG5nID0gaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5SR0I5X0U1X1BORztcbiAgICBsZXQgZGVjb2RlVGV4dHVyZTogV2ViR0xUZXh0dXJlIHwgbnVsbCA9IG51bGw7XG4gICAgbGV0IGRlY29kZUZyYW1lYnVmZmVyOiBXZWJHTEZyYW1lYnVmZmVyIHwgbnVsbCA9IG51bGw7XG4gICAgaWYgKGlzUmdiOUU1UG5nKSB7XG4gICAgICBkZWNvZGVUZXh0dXJlID0gZ2wyLmNyZWF0ZVRleHR1cmUoKTtcbiAgICAgIGRlY29kZUZyYW1lYnVmZmVyID0gZ2wyLmNyZWF0ZUZyYW1lYnVmZmVyKCk7XG4gICAgfVxuXG4gICAgY29uc3QgaW1hZ2VBcmdzOiBBcnJheTx7XG4gICAgICBwb3NYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgfT4gPSBbXTtcbiAgICBsZXQgd2lkdGggPSAwO1xuICAgIGxldCBoZWlnaHQgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWlwTGV2ZWxDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBsb2FkT25lTGV2ZWwgPSAoKSA9PiB7XG4gICAgICAgIHJldHVybiBuZXcgUHJvbWlzZTxIVE1MSW1hZ2VFbGVtZW50W10+KChyZXNvbHZlLCByZWplY3QpID0+IHtcbiAgICAgICAgICBsZXQgbG9hZGVkQ291bnQgPSAwO1xuICAgICAgICAgIGNvbnN0IGltYWdlczogSFRNTEltYWdlRWxlbWVudFtdID0gW107XG4gICAgICAgICAgbGV0IGV4dGVuc2lvbiA9ICcuanBnJztcbiAgICAgICAgICBpZiAoaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5IRFJfTElORUFSKSB7XG4gICAgICAgICAgICBleHRlbnNpb24gPSAnLmhkcic7XG4gICAgICAgICAgfSBlbHNlIGlmIChoZHJpRm9ybWF0ID09PSBIZHJpRm9ybWF0LlJHQkVfUE5HKSB7XG4gICAgICAgICAgICBleHRlbnNpb24gPSAnLlJHQkUuUE5HJztcbiAgICAgICAgICB9IGVsc2UgaWYgKGhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuUkdCOV9FNV9QTkcpIHtcbiAgICAgICAgICAgIGV4dGVuc2lvbiA9ICcuUkdCOV9FNS5QTkcnO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGxldCBwb3NYID0gJ19yaWdodF8nO1xuICAgICAgICAgIGxldCBuZWdYID0gJ19sZWZ0Xyc7XG4gICAgICAgICAgbGV0IHBvc1kgPSAnX3RvcF8nO1xuICAgICAgICAgIGxldCBuZWdZID0gJ19ib3R0b21fJztcbiAgICAgICAgICBsZXQgcG9zWiA9ICdfZnJvbnRfJztcbiAgICAgICAgICBsZXQgbmVnWiA9ICdfYmFja18nO1xuICAgICAgICAgIGlmIChpc05hbWVQb3NOZWcpIHtcbiAgICAgICAgICAgIHBvc1ggPSAnX3Bvc3hfJztcbiAgICAgICAgICAgIG5lZ1ggPSAnX25lZ3hfJztcbiAgICAgICAgICAgIHBvc1kgPSAnX3Bvc3lfJztcbiAgICAgICAgICAgIG5lZ1kgPSAnX25lZ3lfJztcbiAgICAgICAgICAgIHBvc1ogPSAnX3Bvc3pfJztcbiAgICAgICAgICAgIG5lZ1ogPSAnX25lZ3pfJztcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBjb25zdCBmYWNlcyA9IFtcbiAgICAgICAgICAgIFtiYXNlVXJpICsgcG9zWCArIGkgKyBleHRlbnNpb24sIGdsLlRFWFRVUkVfQ1VCRV9NQVBfUE9TSVRJVkVfWF0sXG4gICAgICAgICAgICBbYmFzZVVyaSArIG5lZ1ggKyBpICsgZXh0ZW5zaW9uLCBnbC5URVhUVVJFX0NVQkVfTUFQX05FR0FUSVZFX1hdLFxuICAgICAgICAgICAgW2Jhc2VVcmkgKyBwb3NZICsgaSArIGV4dGVuc2lvbiwgZ2wuVEVYVFVSRV9DVUJFX01BUF9QT1NJVElWRV9ZXSxcbiAgICAgICAgICAgIFtiYXNlVXJpICsgbmVnWSArIGkgKyBleHRlbnNpb24sIGdsLlRFWFRVUkVfQ1VCRV9NQVBfTkVHQVRJVkVfWV0sXG4gICAgICAgICAgICBbYmFzZVVyaSArIHBvc1ogKyBpICsgZXh0ZW5zaW9uLCBnbC5URVhUVVJFX0NVQkVfTUFQX1BPU0lUSVZFX1pdLFxuICAgICAgICAgICAgW2Jhc2VVcmkgKyBuZWdaICsgaSArIGV4dGVuc2lvbiwgZ2wuVEVYVFVSRV9DVUJFX01BUF9ORUdBVElWRV9aXSxcbiAgICAgICAgICBdO1xuICAgICAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgZmFjZXMubGVuZ3RoOyBqKyspIHtcbiAgICAgICAgICAgIGNvbnN0IGZhY2UgPSBmYWNlc1tqXVsxXTtcbiAgICAgICAgICAgIGxldCBpbWFnZTogYW55O1xuICAgICAgICAgICAgaWYgKGhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuSERSX0xJTkVBUikge1xuICAgICAgICAgICAgICBpbWFnZSA9IG5ldyBIRFJJbWFnZSgpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgaW1hZ2UgPSBuZXcgSW1hZ2UoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGltYWdlLmhkcmlGb3JtYXQgPSBoZHJpRm9ybWF0O1xuXG4gICAgICAgICAgICAoaW1hZ2UgYXMgYW55KS5zaWRlID0gZmFjZTtcbiAgICAgICAgICAgIChpbWFnZSBhcyBhbnkpLnVyaSA9IGZhY2VzW2pdWzBdO1xuICAgICAgICAgICAgaW1hZ2UuY3Jvc3NPcmlnaW4gPSAnQW5vbnltb3VzJztcbiAgICAgICAgICAgIGltYWdlLm9ubG9hZCA9ICgpID0+IHtcbiAgICAgICAgICAgICAgbG9hZGVkQ291bnQrKztcbiAgICAgICAgICAgICAgaW1hZ2VzLnB1c2goaW1hZ2UpO1xuICAgICAgICAgICAgICBpZiAobG9hZGVkQ291bnQgPT09IDYpIHtcbiAgICAgICAgICAgICAgICByZXNvbHZlKGltYWdlcyk7XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH07XG4gICAgICAgICAgICBpbWFnZS5vbmVycm9yID0gKCkgPT4ge1xuICAgICAgICAgICAgICByZWplY3QoKGltYWdlIGFzIGFueSkudXJpKTtcbiAgICAgICAgICAgIH07XG4gICAgICAgICAgICBpbWFnZS5zcmMgPSBmYWNlc1tqXVswXTtcbiAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgICAgfTtcblxuICAgICAgbGV0IGltYWdlczogSFRNTEltYWdlRWxlbWVudFtdO1xuICAgICAgdHJ5IHtcbiAgICAgICAgaW1hZ2VzID0gYXdhaXQgbG9hZE9uZUxldmVsKCk7XG4gICAgICB9IGNhdGNoIChfZSkge1xuICAgICAgICAvLyBUcnkgYWdhaW4gb25jZVxuICAgICAgICB0cnkge1xuICAgICAgICAgIGltYWdlcyA9IGF3YWl0IGxvYWRPbmVMZXZlbCgpO1xuICAgICAgICB9IGNhdGNoICh1cmkpIHtcbiAgICAgICAgICAvLyBHaXZlIHVwXG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoYGZhaWxlZCB0byBsb2FkICR7dXJpfWApO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBjb25zdCBpbWFnZU9iajoge1xuICAgICAgICBwb3NYPzogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIG5lZ1g/OiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgcG9zWT86IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgICBuZWdZPzogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIHBvc1o/OiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgbmVnWj86IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgfSA9IHt9O1xuICAgICAgZm9yIChjb25zdCBpbWFnZSBvZiBpbWFnZXMhKSB7XG4gICAgICAgIGNvbnN0IGRhdGE6IERpcmVjdFRleHR1cmVEYXRhID0gaXNSZ2I5RTVQbmdcbiAgICAgICAgICA/IHRoaXMuX19kZWNvZGVSZ2I5RTVQbmdUb05hdGl2ZShnbDIsIGltYWdlLCBkZWNvZGVUZXh0dXJlISwgZGVjb2RlRnJhbWVidWZmZXIhKVxuICAgICAgICAgIDogaW1hZ2U7XG4gICAgICAgIHN3aXRjaCAoKGltYWdlIGFzIGFueSkuc2lkZSkge1xuICAgICAgICAgIGNhc2UgZ2wuVEVYVFVSRV9DVUJFX01BUF9QT1NJVElWRV9YOlxuICAgICAgICAgICAgaW1hZ2VPYmoucG9zWCA9IGRhdGE7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlIGdsLlRFWFRVUkVfQ1VCRV9NQVBfUE9TSVRJVkVfWTpcbiAgICAgICAgICAgIGltYWdlT2JqLnBvc1kgPSBkYXRhO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgICAgY2FzZSBnbC5URVhUVVJFX0NVQkVfTUFQX1BPU0lUSVZFX1o6XG4gICAgICAgICAgICBpbWFnZU9iai5wb3NaID0gZGF0YTtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgIGNhc2UgZ2wuVEVYVFVSRV9DVUJFX01BUF9ORUdBVElWRV9YOlxuICAgICAgICAgICAgaW1hZ2VPYmoubmVnWCA9IGRhdGE7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlIGdsLlRFWFRVUkVfQ1VCRV9NQVBfTkVHQVRJVkVfWTpcbiAgICAgICAgICAgIGltYWdlT2JqLm5lZ1kgPSBkYXRhO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgICAgY2FzZSBnbC5URVhUVVJFX0NVQkVfTUFQX05FR0FUSVZFX1o6XG4gICAgICAgICAgICBpbWFnZU9iai5uZWdaID0gZGF0YTtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICAgIGlmIChpID09PSAwKSB7XG4gICAgICAgICAgd2lkdGggPSBpbWFnZS53aWR0aDtcbiAgICAgICAgICBoZWlnaHQgPSBpbWFnZS5oZWlnaHQ7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGltYWdlQXJncy5wdXNoKFxuICAgICAgICBpbWFnZU9iaiBhcyB7XG4gICAgICAgICAgcG9zWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgbmVnWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgcG9zWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgbmVnWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgcG9zWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgbmVnWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIH1cbiAgICAgICk7XG4gICAgfVxuXG4gICAgY29uc3QgW3Jlc291cmNlSGFuZGxlLCBzYW1wbGVyXSA9IHRoaXMuY3JlYXRlQ3ViZVRleHR1cmUoZW5naW5lLCBtaXBMZXZlbENvdW50LCBpbWFnZUFyZ3MsIHdpZHRoLCBoZWlnaHQpO1xuICAgIGlmIChkZWNvZGVUZXh0dXJlICE9IG51bGwpIHtcbiAgICAgIGdsMi5kZWxldGVUZXh0dXJlKGRlY29kZVRleHR1cmUpO1xuICAgIH1cbiAgICBpZiAoZGVjb2RlRnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgZ2wyLmRlbGV0ZUZyYW1lYnVmZmVyKGRlY29kZUZyYW1lYnVmZmVyKTtcbiAgICB9XG4gICAgcmV0dXJuIFtyZXNvdXJjZUhhbmRsZSwgc2FtcGxlciwgd2lkdGgsIGhlaWdodF0gYXMgW251bWJlciwgU2FtcGxlciwgbnVtYmVyLCBudW1iZXJdO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIGJhY2sgYW4gUkdCOV9FNSBQTkcgaW1hZ2UgKGhkcnBuZy5qcyBsYXlvdXQsIGxpdHRsZS1lbmRpYW4gcGFja2VkIHdvcmQpIGFuZCByZXBhY2tzIGl0XG4gICAqIHRvIHRoZSBuYXRpdmUgVU5TSUdORURfSU5UXzVfOV85XzlfUkVWIGxheW91dDogRVszMToyN10sIEJbMjY6MThdLCBHWzE3OjldLCBSWzg6MF0uXG4gICAqL1xuICBwcml2YXRlIF9fZGVjb2RlUmdiOUU1UG5nVG9OYXRpdmUoXG4gICAgZ2wyOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LFxuICAgIGltYWdlOiBIVE1MSW1hZ2VFbGVtZW50LFxuICAgIHRleHR1cmU6IFdlYkdMVGV4dHVyZSxcbiAgICBmcmFtZWJ1ZmZlcjogV2ViR0xGcmFtZWJ1ZmZlclxuICApOiBEaXJlY3RUZXh0dXJlRGF0YSB7XG4gICAgY29uc3Qgd2lkdGggPSBpbWFnZS53aWR0aDtcbiAgICBjb25zdCBoZWlnaHQgPSBpbWFnZS5oZWlnaHQ7XG4gICAgZ2wyLmJpbmRUZXh0dXJlKGdsMi5URVhUVVJFXzJELCB0ZXh0dXJlKTtcbiAgICBnbDIudGV4SW1hZ2UyRChnbDIuVEVYVFVSRV8yRCwgMCwgZ2wyLlJHQkEsIHdpZHRoLCBoZWlnaHQsIDAsIGdsMi5SR0JBLCBnbDIuVU5TSUdORURfQllURSwgaW1hZ2UpO1xuICAgIGdsMi5iaW5kRnJhbWVidWZmZXIoZ2wyLkZSQU1FQlVGRkVSLCBmcmFtZWJ1ZmZlcik7XG4gICAgZ2wyLmZyYW1lYnVmZmVyVGV4dHVyZTJEKGdsMi5GUkFNRUJVRkZFUiwgZ2wyLkNPTE9SX0FUVEFDSE1FTlQwLCBnbDIuVEVYVFVSRV8yRCwgdGV4dHVyZSwgMCk7XG4gICAgY29uc3QgYnl0ZXMgPSBuZXcgVWludDhBcnJheSh3aWR0aCAqIGhlaWdodCAqIDQpO1xuICAgIGdsMi5yZWFkUGl4ZWxzKDAsIDAsIHdpZHRoLCBoZWlnaHQsIGdsMi5SR0JBLCBnbDIuVU5TSUdORURfQllURSwgYnl0ZXMpO1xuICAgIGdsMi5iaW5kRnJhbWVidWZmZXIoZ2wyLkZSQU1FQlVGRkVSLCBudWxsKTtcbiAgICBnbDIuYmluZFRleHR1cmUoZ2wyLlRFWFRVUkVfMkQsIG51bGwpO1xuXG4gICAgY29uc3QgcmdiOWU1ID0gbmV3IFVpbnQzMkFycmF5KHdpZHRoICogaGVpZ2h0KTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHdpZHRoICogaGVpZ2h0OyBpKyspIHtcbiAgICAgIGNvbnN0IHdvcmQgPSBieXRlc1tpICogNF0gfCAoYnl0ZXNbaSAqIDQgKyAxXSA8PCA4KSB8IChieXRlc1tpICogNCArIDJdIDw8IDE2KSB8IChieXRlc1tpICogNCArIDNdIDw8IDI0KTtcbiAgICAgIGNvbnN0IGV4cG9uZW50ID0gd29yZCAmIDMxO1xuICAgICAgY29uc3QgcjkgPSAod29yZCA+Pj4gMjMpICYgNTExO1xuICAgICAgY29uc3QgZzkgPSAod29yZCA+Pj4gMTQpICYgNTExO1xuICAgICAgY29uc3QgYjkgPSAod29yZCA+Pj4gNSkgJiA1MTE7XG4gICAgICByZ2I5ZTVbaV0gPSAoZXhwb25lbnQgPDwgMjcpICsgKGI5IDw8IDE4KSArIChnOSA8PCA5KSArIHI5O1xuICAgIH1cbiAgICByZXR1cm4ge1xuICAgICAgaGRyaUZvcm1hdDogSGRyaUZvcm1hdC5SR0I5X0U1X1BORyxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgcmdiOWU1LFxuICAgIH0gYXMgdW5rbm93biBhcyBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgfVxuXG4gIGNyZWF0ZUN1YmVUZXh0dXJlRnJvbUJhc2lzKFxuICAgIGJhc2lzRmlsZTogQmFzaXNGaWxlLFxuICAgIHtcbiAgICAgIG1hZ0ZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgbWluRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXIsXG4gICAgICB3cmFwUyA9IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0LFxuICAgICAgd3JhcFQgPSBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICAgIGJvcmRlciA9IDAsXG4gICAgfVxuICApIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBsZXQgYmFzaXNDb21wcmVzc2lvblR5cGU6IEJhc2lzQ29tcHJlc3Npb25UeXBlRW51bTtcbiAgICBsZXQgY29tcHJlc3Npb25UeXBlOiBJbmRleDtcblxuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlQ3ViZSgxNSwgdGV4dHVyZSk7XG5cbiAgICBjb25zdCBzM3RjID0gZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfczN0YycpO1xuICAgIGlmIChzM3RjKSB7XG4gICAgICBiYXNpc0NvbXByZXNzaW9uVHlwZSA9IEJhc2lzQ29tcHJlc3Npb25UeXBlLkJDMztcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IHMzdGMuQ09NUFJFU1NFRF9SR0JBX1MzVENfRFhUNV9FWFQ7XG4gICAgfVxuICAgIGNvbnN0IGV0YzEgPSBnbC5nZXRFeHRlbnNpb24oJ1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9ldGMxJyk7XG4gICAgaWYgKGV0YzEpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuRVRDMTtcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IGV0YzEuQ09NUFJFU1NFRF9SR0JfRVRDMV9XRUJHTDtcbiAgICB9XG4gICAgY29uc3QgYXRjID0gZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfYXRjJyk7XG4gICAgaWYgKGF0Yykge1xuICAgICAgYmFzaXNDb21wcmVzc2lvblR5cGUgPSBCYXNpc0NvbXByZXNzaW9uVHlwZS5BVENfUkdCQTtcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IGF0Yy5DT01QUkVTU0VEX1JHQkFfQVRDX0lOVEVSUE9MQVRFRF9BTFBIQV9XRUJHTDtcbiAgICB9XG4gICAgY29uc3QgZXRjMiA9IGdsLmdldEV4dGVuc2lvbignV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2V0YycpO1xuICAgIGlmIChldGMyKSB7XG4gICAgICBiYXNpc0NvbXByZXNzaW9uVHlwZSA9IEJhc2lzQ29tcHJlc3Npb25UeXBlLkVUQzI7XG4gICAgICBjb21wcmVzc2lvblR5cGUgPSBldGMyLkNPTVBSRVNTRURfUkdCQThfRVRDMl9FQUM7XG4gICAgfVxuICAgIGNvbnN0IHB2cnRjID1cbiAgICAgIGdsLmdldEV4dGVuc2lvbignV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3B2cnRjJykgfHwgZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJLSVRfV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3B2cnRjJyk7XG4gICAgaWYgKHB2cnRjKSB7XG4gICAgICBiYXNpc0NvbXByZXNzaW9uVHlwZSA9IEJhc2lzQ29tcHJlc3Npb25UeXBlLlBWUlRDMV9SR0JBO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gcHZydGMuQ09NUFJFU1NFRF9SR0JBX1BWUlRDXzRCUFBWMV9JTUc7XG4gICAgfVxuICAgIGNvbnN0IGFzdGMgPSBnbC5nZXRFeHRlbnNpb24oJ1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hc3RjJyk7XG4gICAgaWYgKGFzdGMpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuQVNUQztcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IGFzdGMuQ09NUFJFU1NFRF9SR0JBX0FTVENfNHg0X0tIUjtcbiAgICB9XG5cbiAgICBjb25zdCBudW1JbWFnZXMgPSBiYXNpc0ZpbGUuZ2V0TnVtSW1hZ2VzKCk7XG4gICAgY29uc3QgbWlwbWFwRGVwdGggPSBiYXNpc0ZpbGUuZ2V0TnVtTGV2ZWxzKDApO1xuXG4gICAgZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFX0NVQkVfTUFQLCBnbC5URVhUVVJFX1dSQVBfUywgd3JhcFMuaW5kZXgpO1xuICAgIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV9DVUJFX01BUCwgZ2wuVEVYVFVSRV9XUkFQX1QsIHdyYXBULmluZGV4KTtcbiAgICBpZiAobWlwbWFwRGVwdGggPj0gMikge1xuICAgICAgZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFX0NVQkVfTUFQLCBnbC5URVhUVVJFX01JTl9GSUxURVIsIG1pbkZpbHRlci5pbmRleCk7XG4gICAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfQ1VCRV9NQVAsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgbWFnRmlsdGVyLmluZGV4KTtcbiAgICB9IGVsc2Uge1xuICAgICAgbGV0IG1pbkZpbHRlcl8gPSBtaW5GaWx0ZXI7XG4gICAgICBpZiAobWluRmlsdGVyID09PSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhck1pcG1hcExpbmVhcikge1xuICAgICAgICBtaW5GaWx0ZXJfID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXI7XG4gICAgICB9XG4gICAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfQ1VCRV9NQVAsIGdsLlRFWFRVUkVfTUlOX0ZJTFRFUiwgbWluRmlsdGVyXy5pbmRleCk7XG4gICAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfQ1VCRV9NQVAsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgbWFnRmlsdGVyLmluZGV4KTtcbiAgICB9XG5cbiAgICAvLyBHZXQgYmFzZSBsZXZlbCAobWlwbWFwIGxldmVsIDApIGRpbWVuc2lvbnNcbiAgICBjb25zdCBiYXNlTGV2ZWxXaWR0aCA9IGJhc2lzRmlsZS5nZXRJbWFnZVdpZHRoKDAsIDApO1xuICAgIGNvbnN0IGJhc2VMZXZlbEhlaWdodCA9IGJhc2lzRmlsZS5nZXRJbWFnZUhlaWdodCgwLCAwKTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWlwbWFwRGVwdGg7IGkrKykge1xuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBudW1JbWFnZXM7IGorKykge1xuICAgICAgICBjb25zdCB3aWR0aCA9IGJhc2lzRmlsZS5nZXRJbWFnZVdpZHRoKGosIGkpO1xuICAgICAgICBjb25zdCBoZWlnaHQgPSBiYXNpc0ZpbGUuZ2V0SW1hZ2VIZWlnaHQoaiwgaSk7XG4gICAgICAgIGNvbnN0IHRleHR1cmVTb3VyY2UgPSB0aGlzLmRlY29kZUJhc2lzSW1hZ2UoYmFzaXNGaWxlLCBiYXNpc0NvbXByZXNzaW9uVHlwZSEsIGosIGkpO1xuICAgICAgICBnbC5jb21wcmVzc2VkVGV4SW1hZ2UyRChcbiAgICAgICAgICBnbC5URVhUVVJFX0NVQkVfTUFQX1BPU0lUSVZFX1ggKyBqLFxuICAgICAgICAgIGksXG4gICAgICAgICAgY29tcHJlc3Npb25UeXBlISxcbiAgICAgICAgICB3aWR0aCxcbiAgICAgICAgICBoZWlnaHQsXG4gICAgICAgICAgYm9yZGVyLFxuICAgICAgICAgIHRleHR1cmVTb3VyY2VcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlQ3ViZSgxNSk7XG5cbiAgICByZXR1cm4geyByZXNvdXJjZUhhbmRsZSwgd2lkdGg6IGJhc2VMZXZlbFdpZHRoLCBoZWlnaHQ6IGJhc2VMZXZlbEhlaWdodCB9O1xuICB9XG5cbiAgY3JlYXRlRHVtbXlCbGFja0N1YmVUZXh0dXJlKGVuZ2luZTogRW5naW5lKSB7XG4gICAgY29uc3QgYmFzZTY0ID0gJ2lWQk9SdzBLR2dvQUFBQU5TVWhFVWdBQUFBRUFBQUFCQ0FZQUFBQWZGY1NKQUFBQURVbEVRVlI0Mm1Oa1lQai9Id0FEQndJQU1DYkhZUUFBQUFCSlJVNUVya0pnZ2c9PSc7XG4gICAgY29uc3QgYXJyYXlCdWZmZXIgPSB0aGlzLl9fY3JlYXRlRHVtbXlUZXh0dXJlSW5uZXIoYmFzZTY0KTtcbiAgICBjb25zdCB0eXBlZEFycmF5ID0gbmV3IFVpbnQ4QXJyYXkoYXJyYXlCdWZmZXIpO1xuICAgIHJldHVybiB0aGlzLmNyZWF0ZUN1YmVUZXh0dXJlKFxuICAgICAgZW5naW5lLFxuICAgICAgMSxcbiAgICAgIFtcbiAgICAgICAge1xuICAgICAgICAgIHBvc1g6IHR5cGVkQXJyYXksXG4gICAgICAgICAgbmVnWDogdHlwZWRBcnJheSxcbiAgICAgICAgICBwb3NZOiB0eXBlZEFycmF5LFxuICAgICAgICAgIG5lZ1k6IHR5cGVkQXJyYXksXG4gICAgICAgICAgcG9zWjogdHlwZWRBcnJheSxcbiAgICAgICAgICBuZWdaOiB0eXBlZEFycmF5LFxuICAgICAgICB9LFxuICAgICAgXSxcbiAgICAgIDEsXG4gICAgICAxXG4gICAgKTtcbiAgfVxuXG4gIGNyZWF0ZUR1bW15Q3ViZVRleHR1cmUoZW5naW5lOiBFbmdpbmUsIHJnYmFTdHIgPSAncmdiYSgwLDAsMCwxKScpIHtcbiAgICBjb25zdCBjYW52YXMgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdjYW52YXMnKTtcbiAgICBjYW52YXMud2lkdGggPSAxO1xuICAgIGNhbnZhcy5oZWlnaHQgPSAxO1xuICAgIGNvbnN0IGN0eCA9IGNhbnZhcy5nZXRDb250ZXh0KCcyZCcpITtcbiAgICBjdHguZmlsbFN0eWxlID0gcmdiYVN0cjtcbiAgICBjdHguZmlsbFJlY3QoMCwgMCwgMSwgMSk7XG5cbiAgICByZXR1cm4gdGhpcy5jcmVhdGVDdWJlVGV4dHVyZShcbiAgICAgIGVuZ2luZSxcbiAgICAgIDEsXG4gICAgICBbXG4gICAgICAgIHtcbiAgICAgICAgICBwb3NYOiBjYW52YXMsXG4gICAgICAgICAgbmVnWDogY2FudmFzLFxuICAgICAgICAgIHBvc1k6IGNhbnZhcyxcbiAgICAgICAgICBuZWdZOiBjYW52YXMsXG4gICAgICAgICAgcG9zWjogY2FudmFzLFxuICAgICAgICAgIG5lZ1o6IGNhbnZhcyxcbiAgICAgICAgfSxcbiAgICAgIF0sXG4gICAgICAxLFxuICAgICAgMVxuICAgICk7XG4gIH1cblxuICBzZXRXZWJHTFRleHR1cmVEaXJlY3RseSh3ZWJHTFRleHR1cmU6IFdlYkdMVGV4dHVyZSkge1xuICAgIGNvbnN0IHRleHR1cmUgPSB3ZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tRGF0YVVyaShcbiAgICBkYXRhVXJpOiBzdHJpbmcsXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfToge1xuICAgICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTxXZWJHTFJlc291cmNlSGFuZGxlPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlPFdlYkdMUmVzb3VyY2VIYW5kbGU+KHJlc29sdmUgPT4ge1xuICAgICAgY29uc3QgaW1nID0gbmV3IEltYWdlKCk7XG4gICAgICBpZiAoIWRhdGFVcmkubWF0Y2goL15kYXRhOi8pKSB7XG4gICAgICAgIGltZy5jcm9zc09yaWdpbiA9ICdBbm9ueW1vdXMnO1xuICAgICAgfVxuICAgICAgaW1nLm9ubG9hZCA9ICgpID0+IHtcbiAgICAgICAgY29uc3Qgd2lkdGggPSBpbWcud2lkdGg7XG4gICAgICAgIGNvbnN0IGhlaWdodCA9IGltZy5oZWlnaHQ7XG5cbiAgICAgICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuY3JlYXRlVGV4dHVyZUZyb21IVE1MSW1hZ2VFbGVtZW50KGltZywge1xuICAgICAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgICAgIHdpZHRoLFxuICAgICAgICAgIGhlaWdodCxcbiAgICAgICAgICBmb3JtYXQsXG4gICAgICAgICAgdHlwZSxcbiAgICAgICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICAgICAgfSk7XG5cbiAgICAgICAgcmVzb2x2ZSh0ZXh0dXJlKTtcbiAgICAgIH07XG5cbiAgICAgIGltZy5zcmMgPSBkYXRhVXJpO1xuICAgIH0pO1xuICB9XG5cbiAgdXBkYXRlTGV2ZWwwVGV4dHVyZUFuZEdlbmVyYXRlTWlwbWFwKFxuICAgIHRleHR1cmVVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgdGV4dHVyZURhdGE6IERpcmVjdFRleHR1cmVEYXRhLFxuICAgIHtcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICB9OiB7XG4gICAgICB3aWR0aDogU2l6ZTtcbiAgICAgIGhlaWdodDogU2l6ZTtcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgfVxuICApIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHRleHR1cmVVaWQpIGFzIFdlYkdMVGV4dHVyZTtcbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlKTtcblxuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgZ2wudGV4U3ViSW1hZ2UyRChcbiAgICAgIGdsLlRFWFRVUkVfMkQsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdC5pbmRleCxcbiAgICAgIHR5cGUuaW5kZXgsXG4gICAgICB0ZXh0dXJlRGF0YSBhcyBhbnkgYXMgQXJyYXlCdWZmZXJWaWV3XG4gICAgKTtcbiAgICBnbC5nZW5lcmF0ZU1pcG1hcChnbC5URVhUVVJFXzJEKTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkQoMTUpO1xuICB9XG5cbiAgdXBkYXRlVGV4dHVyZShcbiAgICB0ZXh0dXJlVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIHRleHR1cmVEYXRhOiBEaXJlY3RUZXh0dXJlRGF0YSxcbiAgICB7XG4gICAgICBsZXZlbCxcbiAgICAgIG9mZnNldFgsXG4gICAgICBvZmZzZXRZLFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgIH06IHtcbiAgICAgIGxldmVsOiBJbmRleDtcbiAgICAgIG9mZnNldFg6IE9mZnNldDtcbiAgICAgIG9mZnNldFk6IE9mZnNldDtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICB9XG4gICkge1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodGV4dHVyZVVpZCkgYXMgV2ViR0xUZXh0dXJlO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyRCgxNSwgdGV4dHVyZSk7XG5cbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGdsLnRleFN1YkltYWdlMkQoXG4gICAgICBnbC5URVhUVVJFXzJELFxuICAgICAgbGV2ZWwsXG4gICAgICBvZmZzZXRYLFxuICAgICAgb2Zmc2V0WSxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LmluZGV4LFxuICAgICAgdHlwZS5pbmRleCxcbiAgICAgIHRleHR1cmVEYXRhIGFzIGFueSBhcyBBcnJheUJ1ZmZlclZpZXdcbiAgICApO1xuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyRCgxNSk7XG4gIH1cblxuICBkZWxldGVGcmFtZUJ1ZmZlck9iamVjdChmcmFtZUJ1ZmZlck9iamVjdEhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IGZibyA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShmcmFtZUJ1ZmZlck9iamVjdEhhbmRsZSkgYXMgV2ViR0xGcmFtZWJ1ZmZlcjtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBpZiAoZmJvICE9IG51bGwpIHtcbiAgICAgIGdsLmRlbGV0ZUZyYW1lYnVmZmVyKGZibyEpO1xuICAgICAgdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmRlbGV0ZShmcmFtZUJ1ZmZlck9iamVjdEhhbmRsZSk7XG4gICAgfVxuICB9XG5cbiAgZGVsZXRlUmVuZGVyQnVmZmVyKHJlbmRlckJ1ZmZlclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuXG4gICAgY29uc3QgcmVuZGVyQnVmZmVyID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHJlbmRlckJ1ZmZlclVpZCkhIGFzIFdlYkdMUmVuZGVyYnVmZmVyO1xuICAgIGdsLmRlbGV0ZVJlbmRlcmJ1ZmZlcihyZW5kZXJCdWZmZXIpO1xuICAgIHRoaXMuX193ZWJnbFJlc291cmNlcy5kZWxldGUocmVuZGVyQnVmZmVyVWlkKTtcbiAgfVxuXG4gIGRlbGV0ZVRleHR1cmUodGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodGV4dHVyZUhhbmRsZSkgYXMgV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuICAgIGlmICh0ZXh0dXJlICE9IG51bGwpIHtcbiAgICAgIGdsLmRlbGV0ZVRleHR1cmUodGV4dHVyZSEpO1xuICAgICAgdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmRlbGV0ZSh0ZXh0dXJlSGFuZGxlKTtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmRlYnVnKGBnbC5kZWxldGVUZXh0dXJlIGNhbGxlZDogJHt0ZXh0dXJlSGFuZGxlfWApO1xuICAgIH1cbiAgfVxuXG4gIGNyZWF0ZUR1bW15VGV4dHVyZShyZ2JhU3RyID0gJ3JnYmEoMjU1LDI1NSwyNTUsMSknKSB7XG4gICAgY29uc3QgY2FudmFzID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnY2FudmFzJyk7XG4gICAgY2FudmFzLndpZHRoID0gMTtcbiAgICBjYW52YXMuaGVpZ2h0ID0gMTtcbiAgICBjb25zdCBjdHggPSBjYW52YXMuZ2V0Q29udGV4dCgnMmQnKSE7XG4gICAgY3R4LmZpbGxTdHlsZSA9IHJnYmFTdHI7XG4gICAgY3R4LmZpbGxSZWN0KDAsIDAsIDEsIDEpO1xuXG4gICAgcmV0dXJuIHRoaXMuY3JlYXRlVGV4dHVyZUZyb21JbWFnZUJpdG1hcERhdGEoY2FudmFzLCB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZUZvcm1hdC5SR0JBOCxcbiAgICAgIHdpZHRoOiAxLFxuICAgICAgaGVpZ2h0OiAxLFxuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZS5VbnNpZ25lZEJ5dGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcDogZmFsc2UsXG4gICAgfSk7XG4gIH1cblxuICBjcmVhdGVEdW1teUJsYWNrVGV4dHVyZSgpIHtcbiAgICBjb25zdCBiYXNlNjQgPSAnaVZCT1J3MEtHZ29BQUFBTlNVaEVVZ0FBQUFFQUFBQUJDQVlBQUFBZkZjU0pBQUFBRFVsRVFWUjQybU5rWVBqL0h3QURCd0lBTUNiSFlRQUFBQUJKUlU1RXJrSmdnZz09JztcbiAgICByZXR1cm4gdGhpcy5fX2NyZWF0ZUR1bW15VGV4dHVyZUlubmVyKGJhc2U2NCk7XG4gIH1cblxuICBjcmVhdGVEdW1teVdoaXRlVGV4dHVyZSgpIHtcbiAgICBjb25zdCBiYXNlNjQgPSAnaVZCT1J3MEtHZ29BQUFBTlNVaEVVZ0FBQUFFQUFBQUJDQVlBQUFBZkZjU0pBQUFBRFVsRVFWUjQybVA4LzUvaFB3QUlBZ0wvNGQxajh3QUFBQUJKUlU1RXJrSmdnZz09JztcbiAgICByZXR1cm4gdGhpcy5fX2NyZWF0ZUR1bW15VGV4dHVyZUlubmVyKGJhc2U2NCk7XG4gIH1cblxuICBjcmVhdGVEdW1teU5vcm1hbFRleHR1cmUoKSB7XG4gICAgY29uc3QgYmFzZTY0ID0gJ2lWQk9SdzBLR2dvQUFBQU5TVWhFVWdBQUFBRUFBQUFCQ0FZQUFBQWZGY1NKQUFBQURVbEVRVlI0Mm1Pc3IvLy9Id0FHZ0FMK3YxUnVtQUFBQUFCSlJVNUVya0pnZ2c9PSc7XG4gICAgcmV0dXJuIHRoaXMuX19jcmVhdGVEdW1teVRleHR1cmVJbm5lcihiYXNlNjQpO1xuICB9XG5cbiAgX19jcmVhdGVEdW1teVRleHR1cmVJbm5lcihiYXNlNjQ6IHN0cmluZykge1xuICAgIGNvbnN0IGFycmF5QnVmZmVyID0gRGF0YVV0aWwuYmFzZTY0VG9BcnJheUJ1ZmZlcihiYXNlNjQpO1xuICAgIHJldHVybiB0aGlzLmNyZWF0ZVRleHR1cmVGcm9tVHlwZWRBcnJheShuZXcgVWludDhBcnJheShhcnJheUJ1ZmZlciksIHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0LlJHQkE4LFxuICAgICAgd2lkdGg6IDEsXG4gICAgICBoZWlnaHQ6IDEsXG4gICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBmYWxzZSxcbiAgICB9KTtcbiAgfVxuXG4gIGdlbmVyYXRlTWlwbWFwczJkKHRleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsIHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgaWYgKCFNYXRoVXRpbC5pc1Bvd2VyT2ZUd29UZXh0dXJlKHdpZHRoLCBoZWlnaHQpICYmIE1pc2NVdGlsLmlzSU9TKCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHRleHR1cmVIYW5kbGUpIGFzIFdlYkdMVGV4dHVyZTtcbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlKTtcbiAgICBnbC5nZW5lcmF0ZU1pcG1hcChnbC5URVhUVVJFXzJEKTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkQoMTUpO1xuICB9XG5cbiAgZ2VuZXJhdGVNaXBtYXBzQ3ViZSh0ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLCBfd2lkdGg6IG51bWJlciwgX2hlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh0ZXh0dXJlSGFuZGxlKSBhcyBXZWJHTFRleHR1cmU7XG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmVDdWJlKDE1LCB0ZXh0dXJlKTtcbiAgICBnbC5nZW5lcmF0ZU1pcG1hcChnbC5URVhUVVJFX0NVQkVfTUFQKTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlQ3ViZSgxNSk7XG4gIH1cblxuICBhc3luYyBnZXRUZXh0dXJlUGl4ZWxEYXRhKFxuICAgIF90ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXIsXG4gICAgZnJhbWVCdWZmZXJVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgY29sb3JBdHRhY2htZW50SW5kZXg6IG51bWJlclxuICApOiBQcm9taXNlPFVpbnQ4QXJyYXk+IHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcblxuICAgIC8vIENyZWF0ZSBhIGZyYW1lYnVmZmVyIGJhY2tlZCBieSB0aGUgdGV4dHVyZVxuICAgIGNvbnN0IGZibyA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShmcmFtZUJ1ZmZlclVpZCkgYXMgV2ViR0xGcmFtZWJ1ZmZlcjtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIGZibyk7XG5cbiAgICAvLyBSZWFkIHRoZSBjb250ZW50cyBvZiB0aGUgZnJhbWVidWZmZXIgKGRhdGEgc3RvcmVzIHRoZSBwaXhlbCBkYXRhKVxuICAgIGNvbnN0IGRhdGEgPSBuZXcgVWludDhBcnJheSh3aWR0aCAqIGhlaWdodCAqIDQpO1xuICAgIGlmICgoZ2wgYXMgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCkucmVhZEJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICAoZ2wgYXMgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCkucmVhZEJ1ZmZlcigzNjA2NCArIGNvbG9yQXR0YWNobWVudEluZGV4KTsgLy8gMzYwNjQgbWVhbnMgZ2wuQ09MT1JfQVRUQUNITUVOVDBcbiAgICB9XG4gICAgZ2wucmVhZFBpeGVscygwLCAwLCB3aWR0aCwgaGVpZ2h0LCBnbC5SR0JBLCBnbC5VTlNJR05FRF9CWVRFLCBkYXRhKTtcblxuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgbnVsbCk7XG5cbiAgICByZXR1cm4gZGF0YTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBwaXhlbCBkYXRhIGZyb20gYSBzcGVjaWZpYyBmYWNlIG9mIGEgY3ViZSB0ZXh0dXJlLlxuICAgKiBUaGlzIGNyZWF0ZXMgYSB0ZW1wb3JhcnkgZnJhbWVidWZmZXIsIGF0dGFjaGVzIHRoZSBjdWJlIGZhY2UsIGFuZCByZWFkcyB0aGUgcGl4ZWxzLlxuICAgKiBGb3IgZmxvYXRpbmctcG9pbnQgdGV4dHVyZXMgKEhEUiksIGl0IHVzZXMgYSBzaGFkZXItYmFzZWQgYXBwcm9hY2ggdG8gc2FtcGxlIGFuZCBjb252ZXJ0LlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgY3ViZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSBmYWNlIHRleHR1cmVcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgZmFjZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBmYWNlSW5kZXggLSBJbmRleCBvZiB0aGUgY3ViZSBmYWNlICgwPStYLCAxPS1YLCAyPStZLCAzPS1ZLCA0PStaLCA1PS1aKVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHJlc29sdmluZyB0byB0aGUgcGl4ZWwgZGF0YSBhcyBhIFVpbnQ4QXJyYXkgKFJHQkEgZm9ybWF0KVxuICAgKi9cbiAgYXN5bmMgZ2V0Q3ViZVRleHR1cmVQaXhlbERhdGEoXG4gICAgdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGZhY2VJbmRleDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpIGFzIFdlYkdMMlJlbmRlcmluZ0NvbnRleHQ7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh0ZXh0dXJlSGFuZGxlKSBhcyBXZWJHTFRleHR1cmU7XG5cbiAgICAvLyBDcmVhdGUgYSB0ZW1wb3JhcnkgZnJhbWVidWZmZXJcbiAgICBjb25zdCBmYm8gPSBnbC5jcmVhdGVGcmFtZWJ1ZmZlcigpO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgZmJvKTtcblxuICAgIC8vIEF0dGFjaCB0aGUgY3ViZSBmYWNlIHRvIHRoZSBmcmFtZWJ1ZmZlclxuICAgIC8vIGZhY2VJbmRleDogMD0rWCwgMT0tWCwgMj0rWSwgMz0tWSwgND0rWiwgNT0tWlxuICAgIGNvbnN0IGN1YmVGYWNlVGFyZ2V0ID0gZ2wuVEVYVFVSRV9DVUJFX01BUF9QT1NJVElWRV9YICsgZmFjZUluZGV4O1xuICAgIGdsLmZyYW1lYnVmZmVyVGV4dHVyZTJEKGdsLkZSQU1FQlVGRkVSLCBnbC5DT0xPUl9BVFRBQ0hNRU5UMCwgY3ViZUZhY2VUYXJnZXQsIHRleHR1cmUsIDApO1xuXG4gICAgLy8gQ2hlY2sgZnJhbWVidWZmZXIgc3RhdHVzXG4gICAgY29uc3Qgc3RhdHVzID0gZ2wuY2hlY2tGcmFtZWJ1ZmZlclN0YXR1cyhnbC5GUkFNRUJVRkZFUik7XG4gICAgaWYgKHN0YXR1cyAhPT0gZ2wuRlJBTUVCVUZGRVJfQ09NUExFVEUpIHtcbiAgICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgbnVsbCk7XG4gICAgICBnbC5kZWxldGVGcmFtZWJ1ZmZlcihmYm8pO1xuXG4gICAgICAvLyBGcmFtZWJ1ZmZlciBpbmNvbXBsZXRlIC0gdXNlIHNoYWRlci1iYXNlZCBhcHByb2FjaCBmb3IgSERSIGN1YmVtYXBzXG4gICAgICAvLyBXaGVuIGZyYW1lYnVmZmVyIGF0dGFjaG1lbnQgZmFpbHMsIGl0J3MgdHlwaWNhbGx5IGJlY2F1c2UgdGhlIHRleHR1cmUgaXMgYSBmbG9hdGluZy1wb2ludCAoSERSKSBmb3JtYXRcbiAgICAgIC8vIHRoYXQgY2Fubm90IGJlIGRpcmVjdGx5IGF0dGFjaGVkIGZvciByZWFkaW5nLCBzbyB3ZSBhc3N1bWUgaXNIZHJGb3JtYXQgPSB0cnVlXG4gICAgICByZXR1cm4gdGhpcy5fX3JlYWRDdWJlVGV4dHVyZVdpdGhTaGFkZXIoZ2wsIHRleHR1cmUsIHdpZHRoLCBoZWlnaHQsIGZhY2VJbmRleCwgdHJ1ZSk7XG4gICAgfVxuXG4gICAgLy8gUmVhZCB0aGUgcGl4ZWwgZGF0YSBkaXJlY3RseSAoZm9yIG5vbi1mbG9hdGluZy1wb2ludCB0ZXh0dXJlcylcbiAgICBjb25zdCBkYXRhID0gbmV3IFVpbnQ4QXJyYXkod2lkdGggKiBoZWlnaHQgKiA0KTtcbiAgICBnbC5yZWFkUGl4ZWxzKDAsIDAsIHdpZHRoLCBoZWlnaHQsIGdsLlJHQkEsIGdsLlVOU0lHTkVEX0JZVEUsIGRhdGEpO1xuXG4gICAgLy8gQ2xlYW51cFxuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgbnVsbCk7XG4gICAgZ2wuZGVsZXRlRnJhbWVidWZmZXIoZmJvKTtcblxuICAgIHJldHVybiBkYXRhO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIGN1YmUgdGV4dHVyZSBkYXRhIHVzaW5nIGEgc2hhZGVyLWJhc2VkIGFwcHJvYWNoLlxuICAgKiBUaGlzIGlzIHVzZWQgZm9yIEhEUi9mbG9hdCB0ZXh0dXJlcyB0aGF0IGNhbm5vdCBiZSByZWFkIGRpcmVjdGx5LlxuICAgKlxuICAgKiBAcGFyYW0gZ2wgLSBXZWJHTDIgcmVuZGVyaW5nIGNvbnRleHRcbiAgICogQHBhcmFtIGN1YmVUZXh0dXJlIC0gVGhlIGN1YmUgdGV4dHVyZSB0byByZWFkIGZyb21cbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSBmYWNlIHRleHR1cmVcbiAgICogQHBhcmFtIGZhY2VJbmRleCAtIEluZGV4IG9mIHRoZSBjdWJlIGZhY2UgKDA9K1gsIDE9LVgsIDI9K1ksIDM9LVksIDQ9K1osIDU9LVopXG4gICAqIEBwYXJhbSBpc0hkckZvcm1hdCAtIFdoZXRoZXIgdGhlIHRleHR1cmUgaXMgSERSIGZvcm1hdCAoYXBwbGllcyB0b25lIG1hcHBpbmcgYW5kIGdhbW1hIGNvcnJlY3Rpb24gaWYgdHJ1ZSlcbiAgICovXG4gIHByaXZhdGUgX19yZWFkQ3ViZVRleHR1cmVXaXRoU2hhZGVyKFxuICAgIGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LFxuICAgIGN1YmVUZXh0dXJlOiBXZWJHTFRleHR1cmUsXG4gICAgd2lkdGg6IG51bWJlcixcbiAgICBoZWlnaHQ6IG51bWJlcixcbiAgICBmYWNlSW5kZXg6IG51bWJlcixcbiAgICBpc0hkckZvcm1hdDogYm9vbGVhblxuICApOiBVaW50OEFycmF5IHtcbiAgICAvLyBTYXZlIGFsbCBXZWJHTCBzdGF0ZSB0aGF0IHdlJ2xsIG1vZGlmeVxuICAgIGNvbnN0IHByZXZWaWV3cG9ydCA9IGdsLmdldFBhcmFtZXRlcihnbC5WSUVXUE9SVCk7XG4gICAgY29uc3QgcHJldlByb2dyYW0gPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQ1VSUkVOVF9QUk9HUkFNKTtcbiAgICBjb25zdCBwcmV2VkFPID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlZFUlRFWF9BUlJBWV9CSU5ESU5HKTtcbiAgICBjb25zdCBwcmV2QXJyYXlCdWZmZXIgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQVJSQVlfQlVGRkVSX0JJTkRJTkcpO1xuICAgIGNvbnN0IHByZXZGcmFtZWJ1ZmZlciA9IGdsLmdldFBhcmFtZXRlcihnbC5GUkFNRUJVRkZFUl9CSU5ESU5HKTtcbiAgICBjb25zdCBwcmV2QWN0aXZlVGV4dHVyZSA9IGdsLmdldFBhcmFtZXRlcihnbC5BQ1RJVkVfVEVYVFVSRSk7XG4gICAgY29uc3QgcHJldlRleHR1cmVDdWJlTWFwID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlRFWFRVUkVfQklORElOR19DVUJFX01BUCk7XG4gICAgY29uc3QgcHJldlRleHR1cmUyRCA9IGdsLmdldFBhcmFtZXRlcihnbC5URVhUVVJFX0JJTkRJTkdfMkQpO1xuXG4gICAgLy8gQ3JlYXRlIHNoYWRlciBwcm9ncmFtIGZvciBzYW1wbGluZyBjdWJlbWFwXG4gICAgY29uc3QgdmVydGV4U2hhZGVyU291cmNlID0gYCN2ZXJzaW9uIDMwMCBlc1xuICAgICAgaW4gdmVjMiBhX3Bvc2l0aW9uO1xuICAgICAgb3V0IHZlYzIgdl90ZXhDb29yZDtcbiAgICAgIHZvaWQgbWFpbigpIHtcbiAgICAgICAgdl90ZXhDb29yZCA9IGFfcG9zaXRpb24gKiAwLjUgKyAwLjU7XG4gICAgICAgIGdsX1Bvc2l0aW9uID0gdmVjNChhX3Bvc2l0aW9uLCAwLjAsIDEuMCk7XG4gICAgICB9XG4gICAgYDtcblxuICAgIGNvbnN0IGZyYWdtZW50U2hhZGVyU291cmNlID0gYCN2ZXJzaW9uIDMwMCBlc1xuICAgICAgcHJlY2lzaW9uIGhpZ2hwIGZsb2F0O1xuICAgICAgdW5pZm9ybSBzYW1wbGVyQ3ViZSB1X2N1YmVtYXA7XG4gICAgICB1bmlmb3JtIGludCB1X2ZhY2VJbmRleDtcbiAgICAgIHVuaWZvcm0gaW50IHVfaXNIZHI7XG4gICAgICBpbiB2ZWMyIHZfdGV4Q29vcmQ7XG4gICAgICBvdXQgdmVjNCBmcmFnQ29sb3I7XG5cbiAgICAgIHZlYzMgZ2V0RGlyZWN0aW9uKGludCBmYWNlLCB2ZWMyIHV2KSB7XG4gICAgICAgIHZlYzIgc3QgPSB1diAqIDIuMCAtIDEuMDtcbiAgICAgICAgaWYgKGZhY2UgPT0gMCkgcmV0dXJuIHZlYzMoIDEuMCwgLXN0LnksIC1zdC54KTsgLy8gK1hcbiAgICAgICAgaWYgKGZhY2UgPT0gMSkgcmV0dXJuIHZlYzMoLTEuMCwgLXN0LnksICBzdC54KTsgLy8gLVhcbiAgICAgICAgaWYgKGZhY2UgPT0gMikgcmV0dXJuIHZlYzMoIHN0LngsICAxLjAsICBzdC55KTsgLy8gK1lcbiAgICAgICAgaWYgKGZhY2UgPT0gMykgcmV0dXJuIHZlYzMoIHN0LngsIC0xLjAsIC1zdC55KTsgLy8gLVlcbiAgICAgICAgaWYgKGZhY2UgPT0gNCkgcmV0dXJuIHZlYzMoIHN0LngsIC1zdC55LCAgMS4wKTsgLy8gK1pcbiAgICAgICAgcmV0dXJuIHZlYzMoLXN0LngsIC1zdC55LCAtMS4wKTsgLy8gLVpcbiAgICAgIH1cblxuICAgICAgdm9pZCBtYWluKCkge1xuICAgICAgICB2ZWMzIGRpciA9IG5vcm1hbGl6ZShnZXREaXJlY3Rpb24odV9mYWNlSW5kZXgsIHZfdGV4Q29vcmQpKTtcbiAgICAgICAgdmVjMyBjb2xvciA9IHRleHR1cmUodV9jdWJlbWFwLCBkaXIpLnJnYjtcblxuICAgICAgICAvLyBPbmx5IGFwcGx5IHRvbmUgbWFwcGluZyBhbmQgZ2FtbWEgY29ycmVjdGlvbiBmb3IgSERSIHRleHR1cmVzXG4gICAgICAgIC8vIExEUiB0ZXh0dXJlcyAoZS5nLiwgUkdCQTgpIHNob3VsZCBwYXNzIHRocm91Z2ggdW5jaGFuZ2VkXG4gICAgICAgIGlmICh1X2lzSGRyICE9IDApIHtcbiAgICAgICAgICAvLyBSZWluaGFyZCB0b25lIG1hcHBpbmdcbiAgICAgICAgICBjb2xvciA9IGNvbG9yIC8gKDEuMCArIGNvbG9yKTtcblxuICAgICAgICAgIC8vIEdhbW1hIGNvcnJlY3Rpb25cbiAgICAgICAgICBjb2xvciA9IHBvdyhjb2xvciwgdmVjMygxLjAgLyAyLjIpKTtcbiAgICAgICAgfVxuXG4gICAgICAgIGZyYWdDb2xvciA9IHZlYzQoY29sb3IsIDEuMCk7XG4gICAgICB9XG4gICAgYDtcblxuICAgIC8vIENvbXBpbGUgc2hhZGVyc1xuICAgIGNvbnN0IHZlcnRleFNoYWRlciA9IGdsLmNyZWF0ZVNoYWRlcihnbC5WRVJURVhfU0hBREVSKSE7XG4gICAgZ2wuc2hhZGVyU291cmNlKHZlcnRleFNoYWRlciwgdmVydGV4U2hhZGVyU291cmNlKTtcbiAgICBnbC5jb21waWxlU2hhZGVyKHZlcnRleFNoYWRlcik7XG5cbiAgICBjb25zdCBmcmFnbWVudFNoYWRlciA9IGdsLmNyZWF0ZVNoYWRlcihnbC5GUkFHTUVOVF9TSEFERVIpITtcbiAgICBnbC5zaGFkZXJTb3VyY2UoZnJhZ21lbnRTaGFkZXIsIGZyYWdtZW50U2hhZGVyU291cmNlKTtcbiAgICBnbC5jb21waWxlU2hhZGVyKGZyYWdtZW50U2hhZGVyKTtcblxuICAgIGNvbnN0IHByb2dyYW0gPSBnbC5jcmVhdGVQcm9ncmFtKCkhO1xuICAgIGdsLmF0dGFjaFNoYWRlcihwcm9ncmFtLCB2ZXJ0ZXhTaGFkZXIpO1xuICAgIGdsLmF0dGFjaFNoYWRlcihwcm9ncmFtLCBmcmFnbWVudFNoYWRlcik7XG4gICAgZ2wubGlua1Byb2dyYW0ocHJvZ3JhbSk7XG5cbiAgICAvLyBDcmVhdGUgYSBkZWRpY2F0ZWQgVkFPIGZvciBvdXIgcXVhZCByZW5kZXJpbmdcbiAgICBjb25zdCB2YW8gPSBnbC5jcmVhdGVWZXJ0ZXhBcnJheSgpO1xuICAgIGdsLmJpbmRWZXJ0ZXhBcnJheSh2YW8pO1xuXG4gICAgLy8gQ3JlYXRlIGZ1bGxzY3JlZW4gcXVhZFxuICAgIGNvbnN0IHF1YWRCdWZmZXIgPSBnbC5jcmVhdGVCdWZmZXIoKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgcXVhZEJ1ZmZlcik7XG4gICAgZ2wuYnVmZmVyRGF0YShnbC5BUlJBWV9CVUZGRVIsIG5ldyBGbG9hdDMyQXJyYXkoWy0xLCAtMSwgMSwgLTEsIC0xLCAxLCAxLCAxXSksIGdsLlNUQVRJQ19EUkFXKTtcblxuICAgIGNvbnN0IHBvc2l0aW9uTG9jID0gZ2wuZ2V0QXR0cmliTG9jYXRpb24ocHJvZ3JhbSwgJ2FfcG9zaXRpb24nKTtcbiAgICBnbC5lbmFibGVWZXJ0ZXhBdHRyaWJBcnJheShwb3NpdGlvbkxvYyk7XG4gICAgZ2wudmVydGV4QXR0cmliUG9pbnRlcihwb3NpdGlvbkxvYywgMiwgZ2wuRkxPQVQsIGZhbHNlLCAwLCAwKTtcblxuICAgIC8vIENyZWF0ZSByZW5kZXIgdGFyZ2V0XG4gICAgY29uc3QgcmVuZGVyVGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKTtcbiAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFXzJELCByZW5kZXJUZXh0dXJlKTtcbiAgICBnbC50ZXhJbWFnZTJEKGdsLlRFWFRVUkVfMkQsIDAsIGdsLlJHQkE4LCB3aWR0aCwgaGVpZ2h0LCAwLCBnbC5SR0JBLCBnbC5VTlNJR05FRF9CWVRFLCBudWxsKTtcbiAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlRFWFRVUkVfTUlOX0ZJTFRFUiwgZ2wuTElORUFSKTtcbiAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgZ2wuTElORUFSKTtcblxuICAgIGNvbnN0IGZibyA9IGdsLmNyZWF0ZUZyYW1lYnVmZmVyKCk7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBmYm8pO1xuICAgIGdsLmZyYW1lYnVmZmVyVGV4dHVyZTJEKGdsLkZSQU1FQlVGRkVSLCBnbC5DT0xPUl9BVFRBQ0hNRU5UMCwgZ2wuVEVYVFVSRV8yRCwgcmVuZGVyVGV4dHVyZSwgMCk7XG5cbiAgICAvLyBSZW5kZXJcbiAgICBnbC52aWV3cG9ydCgwLCAwLCB3aWR0aCwgaGVpZ2h0KTtcbiAgICBnbC51c2VQcm9ncmFtKHByb2dyYW0pO1xuXG4gICAgZ2wuYWN0aXZlVGV4dHVyZShnbC5URVhUVVJFMCk7XG4gICAgZ2wuYmluZFRleHR1cmUoZ2wuVEVYVFVSRV9DVUJFX01BUCwgY3ViZVRleHR1cmUpO1xuICAgIGdsLnVuaWZvcm0xaShnbC5nZXRVbmlmb3JtTG9jYXRpb24ocHJvZ3JhbSwgJ3VfY3ViZW1hcCcpLCAwKTtcbiAgICBnbC51bmlmb3JtMWkoZ2wuZ2V0VW5pZm9ybUxvY2F0aW9uKHByb2dyYW0sICd1X2ZhY2VJbmRleCcpLCBmYWNlSW5kZXgpO1xuICAgIGdsLnVuaWZvcm0xaShnbC5nZXRVbmlmb3JtTG9jYXRpb24ocHJvZ3JhbSwgJ3VfaXNIZHInKSwgaXNIZHJGb3JtYXQgPyAxIDogMCk7XG5cbiAgICBnbC5kcmF3QXJyYXlzKGdsLlRSSUFOR0xFX1NUUklQLCAwLCA0KTtcblxuICAgIC8vIFJlYWQgcGl4ZWxzXG4gICAgY29uc3QgZGF0YSA9IG5ldyBVaW50OEFycmF5KHdpZHRoICogaGVpZ2h0ICogNCk7XG4gICAgZ2wucmVhZFBpeGVscygwLCAwLCB3aWR0aCwgaGVpZ2h0LCBnbC5SR0JBLCBnbC5VTlNJR05FRF9CWVRFLCBkYXRhKTtcblxuICAgIC8vIENsZWFudXAgcmVzb3VyY2VzXG4gICAgZ2wuZGVsZXRlRnJhbWVidWZmZXIoZmJvKTtcbiAgICBnbC5kZWxldGVUZXh0dXJlKHJlbmRlclRleHR1cmUpO1xuICAgIGdsLmRlbGV0ZUJ1ZmZlcihxdWFkQnVmZmVyKTtcbiAgICBnbC5kZWxldGVWZXJ0ZXhBcnJheSh2YW8pO1xuICAgIGdsLmRlbGV0ZVByb2dyYW0ocHJvZ3JhbSk7XG4gICAgZ2wuZGVsZXRlU2hhZGVyKHZlcnRleFNoYWRlcik7XG4gICAgZ2wuZGVsZXRlU2hhZGVyKGZyYWdtZW50U2hhZGVyKTtcblxuICAgIC8vIFJlc3RvcmUgYWxsIFdlYkdMIHN0YXRlXG4gICAgZ2wuYmluZFZlcnRleEFycmF5KHByZXZWQU8pO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCBwcmV2QXJyYXlCdWZmZXIpO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgcHJldkZyYW1lYnVmZmVyKTtcbiAgICBnbC5hY3RpdmVUZXh0dXJlKHByZXZBY3RpdmVUZXh0dXJlKTtcbiAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFX0NVQkVfTUFQLCBwcmV2VGV4dHVyZUN1YmVNYXApO1xuICAgIGdsLmJpbmRUZXh0dXJlKGdsLlRFWFRVUkVfMkQsIHByZXZUZXh0dXJlMkQpO1xuICAgIGdsLnVzZVByb2dyYW0ocHJldlByb2dyYW0pO1xuICAgIGdsLnZpZXdwb3J0KHByZXZWaWV3cG9ydFswXSwgcHJldlZpZXdwb3J0WzFdLCBwcmV2Vmlld3BvcnRbMl0sIHByZXZWaWV3cG9ydFszXSk7XG5cbiAgICByZXR1cm4gZGF0YTtcbiAgfVxuXG4gIGNyZWF0ZVVuaWZvcm1CdWZmZXIoKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGlmIChnbCA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vIFdlYkdMUmVuZGVyaW5nQ29udGV4dCBzZXQgYXMgRGVmYXVsdC4nKTtcbiAgICB9XG5cbiAgICBjb25zdCB1Ym8gPSBnbC5jcmVhdGVCdWZmZXIoKTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHVibyEpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgY3JlYXRlVW5pZm9ybUJ1ZmZlcldpdGhCdWZmZXJWaWV3KGJ1ZmZlclZpZXc6IFR5cGVkQXJyYXkgfCBEYXRhVmlldykge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICBpZiAoZ2wgPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdObyBXZWJHTFJlbmRlcmluZ0NvbnRleHQgc2V0IGFzIERlZmF1bHQuJyk7XG4gICAgfVxuXG4gICAgY29uc3QgdWJvID0gZ2wuY3JlYXRlQnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh1Ym8hKTtcblxuICAgIGdsLmJpbmRCdWZmZXIoZ2wuVU5JRk9STV9CVUZGRVIsIHVibyk7XG4gICAgZ2wuYnVmZmVyRGF0YShnbC5VTklGT1JNX0JVRkZFUiwgYnVmZmVyVmlldywgZ2wuRFlOQU1JQ19EUkFXKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLlVOSUZPUk1fQlVGRkVSLCBudWxsKTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIHVwZGF0ZVVuaWZvcm1CdWZmZXIodWJvVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLCB0eXBlZEFycmF5OiBUeXBlZEFycmF5LCBvZmZzZXRCeXRlOiBCeXRlLCBhcnJheUxlbmd0aDogQnl0ZSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgY29uc3QgdWJvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHVib1VpZCkgYXMgV2ViR0xCdWZmZXI7XG5cbiAgICBnbC5iaW5kQnVmZmVyKGdsLlVOSUZPUk1fQlVGRkVSLCB1Ym8pO1xuICAgIGdsLmJ1ZmZlclN1YkRhdGEoZ2wuVU5JRk9STV9CVUZGRVIsIDAsIHR5cGVkQXJyYXksIG9mZnNldEJ5dGUsIGFycmF5TGVuZ3RoKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLlVOSUZPUk1fQlVGRkVSLCBudWxsKTtcbiAgfVxuXG4gIGJpbmRVbmlmb3JtQmxvY2soc2hhZGVyUHJvZ3JhbVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSwgYmxvY2tOYW1lOiBzdHJpbmcsIGJsb2NrSW5kZXg6IEluZGV4KSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGlmIChnbCA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vIFdlYkdMUmVuZGVyaW5nQ29udGV4dCBzZXQgYXMgRGVmYXVsdC4nKTtcbiAgICB9XG5cbiAgICBjb25zdCBzaGFkZXJQcm9ncmFtID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHNoYWRlclByb2dyYW1VaWQpISBhcyBXZWJHTFByb2dyYW07XG5cbiAgICBjb25zdCBibG9jayA9IGdsLmdldFVuaWZvcm1CbG9ja0luZGV4KHNoYWRlclByb2dyYW0sIGJsb2NrTmFtZSk7XG4gICAgZ2wudW5pZm9ybUJsb2NrQmluZGluZyhzaGFkZXJQcm9ncmFtLCBibG9jaywgYmxvY2tJbmRleCk7XG4gIH1cblxuICBiaW5kVW5pZm9ybUJ1ZmZlckJhc2UoYmxvY2tJbmRleDogSW5kZXgsIHVib1VpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICBpZiAoZ2wgPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdObyBXZWJHTFJlbmRlcmluZ0NvbnRleHQgc2V0IGFzIERlZmF1bHQuJyk7XG4gICAgfVxuXG4gICAgY29uc3QgdWJvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHVib1VpZCkhIGFzIFdlYkdMQnVmZmVyO1xuXG4gICAgZ2wuYmluZEJ1ZmZlckJhc2UoZ2wuVU5JRk9STV9CVUZGRVIsIGJsb2NrSW5kZXgsIHVibyk7XG4gIH1cblxuICBkZWxldGVVbmlmb3JtQnVmZmVyKHVib1VpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuXG4gICAgaWYgKGdsID09IG51bGwpIHtcbiAgICAgIG5ldyBFcnJvcignTm8gV2ViR0xSZW5kZXJpbmdDb250ZXh0IHNldCBhcyBEZWZhdWx0LicpO1xuICAgIH1cblxuICAgIGNvbnN0IHVibyA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh1Ym9VaWQpISBhcyBXZWJHTEJ1ZmZlcjtcbiAgICB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZGVsZXRlKHVib1VpZCk7XG5cbiAgICBnbC5kZWxldGVCdWZmZXIodWJvKTtcbiAgfVxuXG4gIHNldHVwVW5pZm9ybUJ1ZmZlckRhdGFBcmVhKHR5cGVkQXJyYXk/OiBUeXBlZEFycmF5KSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGlmIChnbCA9PSBudWxsKSB7XG4gICAgICBuZXcgRXJyb3IoJ05vIFdlYkdMUmVuZGVyaW5nQ29udGV4dCBzZXQgYXMgRGVmYXVsdC4nKTtcbiAgICB9XG5cbiAgICBjb25zdCB1Ym8gPSBnbC5jcmVhdGVCdWZmZXIoKTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHVibyEpO1xuXG4gICAgY29uc3QgbWF4Q29udmVudGlvbkJsb2NrcyA9IHRoaXMuX19nbHchLmdldE1heENvbnZlbnRpb25Vbmlmb3JtQmxvY2tzKCk7XG4gICAgY29uc3QgYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgPSB0aGlzLl9fZ2x3IS5nZXRBbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSgpO1xuICAgIGNvbnN0IHJlYWxTaXplID0gYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgKiBtYXhDb252ZW50aW9uQmxvY2tzO1xuICAgIGNvbnN0IGFycmF5ID0gbmV3IEZsb2F0MzJBcnJheShyZWFsU2l6ZSAvIDQpO1xuICAgIGlmIChJcy5leGlzdCh0eXBlZEFycmF5KSkge1xuICAgICAgYXJyYXkuc2V0KHR5cGVkQXJyYXkuc3ViYXJyYXkoMCwgYXJyYXkubGVuZ3RoKSk7XG4gICAgfVxuICAgIGdsLmJpbmRCdWZmZXIoZ2wuVU5JRk9STV9CVUZGRVIsIHVibyk7XG4gICAgZ2wuYnVmZmVyRGF0YShnbC5VTklGT1JNX0JVRkZFUiwgYXJyYXksIGdsLkRZTkFNSUNfRFJBVywgMCwgMCk7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1heENvbnZlbnRpb25CbG9ja3M7IGkrKykge1xuICAgICAgZ2wuYmluZEJ1ZmZlclJhbmdlKGdsLlVOSUZPUk1fQlVGRkVSLCBpLCB1Ym8sIGFsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplICogaSwgYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUpO1xuICAgIH1cbiAgICBnbC5iaW5kQnVmZmVyKGdsLlVOSUZPUk1fQlVGRkVSLCBudWxsKTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIHNldFVuaWZvcm1CbG9ja0JpbmRpbmdGb3JNb3JwaE9mZnNldHNBbmRXZWlnaHRzKFxuICAgIHNoYWRlclByb2dyYW1VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgbW9ycGhPZmZzZXRzVUJPVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIG1vcnBoV2VpZ2h0c1VCT1VpZDogV2ViR0xSZXNvdXJjZUhhbmRsZVxuICApIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHNoYWRlclByb2dyYW0gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2Uoc2hhZGVyUHJvZ3JhbVVpZCkhIGFzIFdlYkdMUHJvZ3JhbTtcbiAgICBjb25zdCBtb3JwaE9mZnNldHNVQk8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UobW9ycGhPZmZzZXRzVUJPVWlkKSEgYXMgV2ViR0xCdWZmZXI7XG4gICAgY29uc3QgbW9ycGhXZWlnaHRzVUJPID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKG1vcnBoV2VpZ2h0c1VCT1VpZCkhIGFzIFdlYkdMQnVmZmVyO1xuICAgIGNvbnN0IGJsb2NrT2ZPZmZzZXRzID0gZ2wuZ2V0VW5pZm9ybUJsb2NrSW5kZXgoc2hhZGVyUHJvZ3JhbSwgJ1VuaWZvcm1Nb3JwaE9mZnNldHMnKTtcbiAgICBjb25zdCBibG9ja09mV2VpZ2h0cyA9IGdsLmdldFVuaWZvcm1CbG9ja0luZGV4KHNoYWRlclByb2dyYW0sICdVbmlmb3JtTW9ycGhXZWlnaHRzJyk7XG4gICAgZ2wudW5pZm9ybUJsb2NrQmluZGluZyhzaGFkZXJQcm9ncmFtLCBibG9ja09mT2Zmc2V0cywgMCk7XG4gICAgZ2wudW5pZm9ybUJsb2NrQmluZGluZyhzaGFkZXJQcm9ncmFtLCBibG9ja09mV2VpZ2h0cywgMSk7XG4gICAgZ2wuYmluZEJ1ZmZlckJhc2UoZ2wuVU5JRk9STV9CVUZGRVIsIDAsIG1vcnBoT2Zmc2V0c1VCTyk7XG4gICAgZ2wuYmluZEJ1ZmZlckJhc2UoZ2wuVU5JRk9STV9CVUZGRVIsIDEsIG1vcnBoV2VpZ2h0c1VCTyk7XG4gIH1cblxuICBzZXRVbmlmb3JtQmxvY2tCaW5kaW5nRm9yTW9ycGhPZmZzZXRzQW5kV2VpZ2h0c1dpdGhvdXRTaGFkZXJQcm9ncmFtKFxuICAgIG1vcnBoT2Zmc2V0c1VCT1VpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBtb3JwaFdlaWdodHNVQk9VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGVcbiAgKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCBtb3JwaE9mZnNldHNVQk8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UobW9ycGhPZmZzZXRzVUJPVWlkKSEgYXMgV2ViR0xCdWZmZXI7XG4gICAgY29uc3QgbW9ycGhXZWlnaHRzVUJPID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKG1vcnBoV2VpZ2h0c1VCT1VpZCkhIGFzIFdlYkdMQnVmZmVyO1xuICAgIGdsLmJpbmRCdWZmZXJCYXNlKGdsLlVOSUZPUk1fQlVGRkVSLCAwLCBtb3JwaE9mZnNldHNVQk8pO1xuICAgIGdsLmJpbmRCdWZmZXJCYXNlKGdsLlVOSUZPUk1fQlVGRkVSLCAxLCBtb3JwaFdlaWdodHNVQk8pO1xuICB9XG5cbiAgZ2V0R2xzbFJlbmRlclRhcmdldEJlZ2luU3RyaW5nKHJlbmRlclRhcmdldE51bWJlcjogbnVtYmVyKSB7XG4gICAgbGV0IHRleHQgPSAnJztcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHJlbmRlclRhcmdldE51bWJlcjsgaSsrKSB7XG4gICAgICB0ZXh0ICs9IGBsYXlvdXQobG9jYXRpb24gPSAke2l9KSBvdXQgdmVjNCBydCR7aX07YDtcbiAgICB9XG5cbiAgICByZXR1cm4gdGV4dDtcbiAgfVxuXG4gIGdldEdsc2xEYXRhVUJPRGVmaW5pdGlvblN0cmluZygpOiBzdHJpbmcge1xuICAgIGxldCB0ZXh0ID0gJyc7XG4gICAgY29uc3QgbWF4Q29udmVudGlvbmJsb2NrcyA9IHRoaXMuX19nbHchLmdldE1heENvbnZlbnRpb25Vbmlmb3JtQmxvY2tzKCk7XG4gICAgY29uc3QgYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgPSB0aGlzLl9fZ2x3IS5nZXRBbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSgpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWF4Q29udmVudGlvbmJsb2NrczsgaSsrKSB7XG4gICAgICB0ZXh0ICs9IGBcbmxheW91dCAoc3RkMTQwKSB1bmlmb3JtIFZlYzRCbG9jayR7aX0ge1xuICB2ZWM0IHZlYzRCbG9jayR7aX1bJHthbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSAvIDQgLyA0fV07XG59O1xuYDtcbiAgICB9XG5cbiAgICB0ZXh0ICs9IGBcbnZlYzQgZmV0Y2hWZWM0RnJvbVZlYzRCbG9jayhpbnQgdmVjNElkeCkge1xuICBpbnQgdmVjNElkeEZvckVhY2hCbG9jayA9IHZlYzRJZHggJSBkYXRhVUJPVmVjNFNpemU7XG4gIGlmICh2ZWM0SWR4IDwgZGF0YVVCT1ZlYzRTaXplKSB7XG4gICAgcmV0dXJuIHZlYzRCbG9jazBbdmVjNElkeEZvckVhY2hCbG9ja107XG4gIH1gO1xuICAgIGZvciAobGV0IGkgPSAxOyBpIDwgbWF4Q29udmVudGlvbmJsb2NrczsgaSsrKSB7XG4gICAgICB0ZXh0ICs9IGBcbiBlbHNlIGlmICh2ZWM0SWR4IDwgZGF0YVVCT1ZlYzRTaXplICogJHtpICsgMX0pIHtcbiAgICByZXR1cm4gdmVjNEJsb2NrJHtpfVt2ZWM0SWR4Rm9yRWFjaEJsb2NrXTtcbn1gO1xuICAgIH1cbiAgICB0ZXh0ICs9ICd9XFxuJztcblxuICAgIHJldHVybiB0ZXh0O1xuICB9XG5cbiAgZ2V0R2xzbERhdGFVQk9WZWM0U2l6ZVN0cmluZygpOiBzdHJpbmcge1xuICAgIGNvbnN0IGFsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplID0gdGhpcy5fX2dsdyEuZ2V0QWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUoKTtcbiAgICByZXR1cm4gYGNvbnN0IGludCBkYXRhVUJPVmVjNFNpemUgPSAke2FsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplIC8gNCAvIDR9O2A7XG4gIH1cblxuICBjcmVhdGVNdWx0aXZpZXdGcmFtZWJ1ZmZlcihcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIHNhbXBsZXM6IG51bWJlclxuICApOiBbV2ViR0xSZXNvdXJjZUhhbmRsZSwgV2ViR0xSZXNvdXJjZUhhbmRsZV0ge1xuICAgIGlmIChJcy5ub3QuZXhpc3QodGhpcy5fX2dsdyEud2ViZ2wyRXh0TUxUVklFVykpIHtcbiAgICAgIHJldHVybiBbLTEsIC0xXTtcbiAgICB9XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCBmcmFtZWJ1ZmZlciA9IGdsLmNyZWF0ZUZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3QgZnJhbWVidWZmZXJIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShmcmFtZWJ1ZmZlciEpO1xuXG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkRSQVdfRlJBTUVCVUZGRVIsIGZyYW1lYnVmZmVyKTtcblxuICAgIC8vIGNvbG9yIHRleHR1cmUgLyBhdHRhY2htZW50XG4gICAgY29uc3QgY29sb3JUZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpITtcbiAgICBjb25zdCBjb2xvclRleHR1cmVIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShjb2xvclRleHR1cmUpO1xuICAgIGdsLmJpbmRUZXh0dXJlKGdsLlRFWFRVUkVfMkRfQVJSQVksIGNvbG9yVGV4dHVyZSk7XG4gICAgZ2wudGV4U3RvcmFnZTNEKGdsLlRFWFRVUkVfMkRfQVJSQVksIDEsIGdsLlJHQkE4LCB3aWR0aCwgaGVpZ2h0LCAyKTtcbiAgICBpZiAoIXRoaXMuX19nbHchLndlYmdsMkV4dE1MVFZJRVcuaXNfbXVsdGlzYW1wbGUpXG4gICAgICB0aGlzLl9fZ2x3IS53ZWJnbDJFeHRNTFRWSUVXLmZyYW1lYnVmZmVyVGV4dHVyZU11bHRpdmlld09WUihcbiAgICAgICAgZ2wuRFJBV19GUkFNRUJVRkZFUixcbiAgICAgICAgZ2wuQ09MT1JfQVRUQUNITUVOVDAsXG4gICAgICAgIGNvbG9yVGV4dHVyZSEsXG4gICAgICAgIDAsXG4gICAgICAgIDAsXG4gICAgICAgIDJcbiAgICAgICk7XG4gICAgZWxzZVxuICAgICAgdGhpcy5fX2dsdyEud2ViZ2wyRXh0TUxUVklFVy5mcmFtZWJ1ZmZlclRleHR1cmVNdWx0aXNhbXBsZU11bHRpdmlld09WUihcbiAgICAgICAgZ2wuRFJBV19GUkFNRUJVRkZFUixcbiAgICAgICAgZ2wuQ09MT1JfQVRUQUNITUVOVDAsXG4gICAgICAgIGNvbG9yVGV4dHVyZSEsXG4gICAgICAgIDAsXG4gICAgICAgIHNhbXBsZXMsXG4gICAgICAgIDAsXG4gICAgICAgIDJcbiAgICAgICk7XG5cbiAgICAvLyBkZXB0aCB0ZXh0dXJlIC8gYXR0YWNobWVudFxuICAgIGNvbnN0IGRlcHRoU3RlbmNpbFRleCA9IGdsLmNyZWF0ZVRleHR1cmUoKTtcbiAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFXzJEX0FSUkFZLCBkZXB0aFN0ZW5jaWxUZXgpO1xuICAgIGdsLnRleFN0b3JhZ2UzRChnbC5URVhUVVJFXzJEX0FSUkFZLCAxLCBnbC5ERVBUSDMyRl9TVEVOQ0lMOCwgd2lkdGgsIGhlaWdodCwgMik7XG4gICAgaWYgKCF0aGlzLl9fZ2x3IS53ZWJnbDJFeHRNTFRWSUVXLmlzX211bHRpc2FtcGxlKVxuICAgICAgdGhpcy5fX2dsdyEud2ViZ2wyRXh0TUxUVklFVy5mcmFtZWJ1ZmZlclRleHR1cmVNdWx0aXZpZXdPVlIoXG4gICAgICAgIGdsLkRSQVdfRlJBTUVCVUZGRVIsXG4gICAgICAgIGdsLkRFUFRIX1NURU5DSUxfQVRUQUNITUVOVCxcbiAgICAgICAgZGVwdGhTdGVuY2lsVGV4ISxcbiAgICAgICAgMCxcbiAgICAgICAgMCxcbiAgICAgICAgMlxuICAgICAgKTtcbiAgICBlbHNlXG4gICAgICB0aGlzLl9fZ2x3IS53ZWJnbDJFeHRNTFRWSUVXLmZyYW1lYnVmZmVyVGV4dHVyZU11bHRpc2FtcGxlTXVsdGl2aWV3T1ZSKFxuICAgICAgICBnbC5EUkFXX0ZSQU1FQlVGRkVSLFxuICAgICAgICBnbC5ERVBUSF9TVEVOQ0lMX0FUVEFDSE1FTlQsXG4gICAgICAgIGRlcHRoU3RlbmNpbFRleCEsXG4gICAgICAgIDAsXG4gICAgICAgIHNhbXBsZXMsXG4gICAgICAgIDAsXG4gICAgICAgIDJcbiAgICAgICk7XG5cbiAgICByZXR1cm4gW2ZyYW1lYnVmZmVySGFuZGxlLCBjb2xvclRleHR1cmVIYW5kbGVdO1xuICB9XG5cbiAgY3JlYXRlVHJhbnNmb3JtRmVlZGJhY2soKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCB0cmFuc2Zvcm1GZWVkYmFjayA9IGdsLmNyZWF0ZVRyYW5zZm9ybUZlZWRiYWNrKCk7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0cmFuc2Zvcm1GZWVkYmFjayEpO1xuXG4gICAgZ2wuYmluZFRyYW5zZm9ybUZlZWRiYWNrKGdsLlRSQU5TRk9STV9GRUVEQkFDSywgdHJhbnNmb3JtRmVlZGJhY2spO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgZGVsZXRlVHJhbnNmb3JtRmVlZGJhY2sodHJhbnNmb3JtRmVlZGJhY2tVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuXG4gICAgY29uc3QgdHJhbnNmb3JtRmVlZGJhY2sgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodHJhbnNmb3JtRmVlZGJhY2tVaWQpITtcbiAgICBnbC5kZWxldGVUcmFuc2Zvcm1GZWVkYmFjayh0cmFuc2Zvcm1GZWVkYmFjayBhcyBXZWJHTFRyYW5zZm9ybUZlZWRiYWNrKTtcbiAgICB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZGVsZXRlKHRyYW5zZm9ybUZlZWRiYWNrVWlkKTtcbiAgfVxuXG4gIHNldFZpZXdwb3J0KGVuZ2luZTogRW5naW5lLCB2aWV3cG9ydD86IFZlY3RvcjQpIHtcbiAgICBpZiAodmlld3BvcnQpIHtcbiAgICAgIHRoaXMuX19nbHc/LnNldFZpZXdwb3J0QXNWZWN0b3I0KHZpZXdwb3J0KTtcbiAgICAgIGVuZ2luZS5lbmdpbmVTdGF0ZS52aWV3cG9ydEFzcGVjdFJhdGlvID0gKHZpZXdwb3J0LnogLSB2aWV3cG9ydC54KSAvICh2aWV3cG9ydC53IC0gdmlld3BvcnQueSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX19nbHc/LnNldFZpZXdwb3J0KDAsIDAsIHRoaXMuX19nbHchLndpZHRoLCB0aGlzLl9fZ2x3IS5oZWlnaHQpO1xuICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLnZpZXdwb3J0QXNwZWN0UmF0aW8gPSB0aGlzLl9fZ2x3IS53aWR0aCAvIHRoaXMuX19nbHchLmhlaWdodDtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXBwbGllcyB0aGUgc2Npc3NvciByZWN0YW5nbGUgb2YgYSByZW5kZXIgcGFzcyAoYSBjdWxsaW5nIGhpbnQgZm9yIHRoZSBkcmF3KS5cbiAgICpcbiAgICogVGhlIHJlY3RhbmdsZSB1c2VzIGEgdG9wLWxlZnQgb3JpZ2luOyBXZWJHTCdzIHNjaXNzb3Igb3JpZ2luIGlzIHRoZSBib3R0b20tbGVmdCxcbiAgICogc28gdGhlIHkgY29vcmRpbmF0ZSBpcyBmbGlwcGVkIGFnYWluc3QgdGhlIHJlbmRlciB0YXJnZXQgaGVpZ2h0LlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSBwYXNzIHdob3NlIHNjaXNzb3IgcmVjdGFuZ2xlIGlzIGFwcGxpZWQsIG9yIHVuZGVmaW5lZFxuICAgKiB0byByZW5kZXIgdGhlIHdob2xlIHRhcmdldFxuICAgKi9cbiAgc2V0U2Npc3NvclJlY3QocmVuZGVyUGFzcz86IFJlbmRlclBhc3MpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHJlY3QgPSByZW5kZXJQYXNzPy5nZXRTY2lzc29yUmVjdCgpO1xuICAgIGlmIChyZWN0ID09IG51bGwpIHtcbiAgICAgIGdsLmRpc2FibGUoZ2wuU0NJU1NPUl9URVNUKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzIS5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgIGNvbnN0IHRhcmdldEhlaWdodCA9IGZyYW1lYnVmZmVyPy5oZWlnaHQgPz8gdGhpcy5fX2dsdyEuY2FudmFzLmhlaWdodDtcbiAgICBnbC5lbmFibGUoZ2wuU0NJU1NPUl9URVNUKTtcbiAgICBnbC5zY2lzc29yKHJlY3QueCwgdGFyZ2V0SGVpZ2h0IC0gKHJlY3QueSArIHJlY3QuaGVpZ2h0KSwgcmVjdC53aWR0aCwgcmVjdC5oZWlnaHQpO1xuICB9XG5cbiAgY2xlYXJGcmFtZUJ1ZmZlcihlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgXyA9IDApIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICAvLyBXaGVuIHRoZSByZW5kZXIgcGFzcyB0YXJnZXRzIHRoZSBjYW52YXMgKHNlZSBFbmdpbmUuYmluZEZyYW1lYnVmZmVyV2ViR0wpIGFuZCB0aGUgY2FudmFzIHdhc1xuICAgIC8vIGNyZWF0ZWQgd2l0aG91dCBhIGRlcHRoL3N0ZW5jaWwgYnVmZmVyLCBjbGVhcmluZyBpdCBpcyBhIG5vLW9wLCBzbyB0aGUgYml0cyBhcmUgbGVmdCBvdXQuXG4gICAgY29uc3QgaXNDYW52YXNUYXJnZXQgPVxuICAgICAgcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpID09IG51bGwgJiZcbiAgICAgICEoZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZD8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSAmJlxuICAgICAgIWVuZ2luZS5fd2ViQVJTeXN0ZW1JZkVuYWJsZWQ/LmlzV2ViQVJNb2RlO1xuICAgIGxldCBidWZmZXJCaXQgPSAwO1xuICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlcikge1xuICAgICAgZ2wuY2xlYXJDb2xvcihyZW5kZXJQYXNzLmNsZWFyQ29sb3IueCwgcmVuZGVyUGFzcy5jbGVhckNvbG9yLnksIHJlbmRlclBhc3MuY2xlYXJDb2xvci56LCByZW5kZXJQYXNzLmNsZWFyQ29sb3Iudyk7XG4gICAgICBidWZmZXJCaXQgfD0gZ2wuQ09MT1JfQlVGRkVSX0JJVDtcbiAgICB9XG4gICAgaWYgKHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyICYmICEoaXNDYW52YXNUYXJnZXQgJiYgIXRoaXMuX19nZXRDYW52YXNDb250ZXh0QXR0cmlidXRlcygpLmRlcHRoKSkge1xuICAgICAgZ2wuY2xlYXJEZXB0aChyZW5kZXJQYXNzLmNsZWFyRGVwdGgpO1xuICAgICAgYnVmZmVyQml0IHw9IGdsLkRFUFRIX0JVRkZFUl9CSVQ7XG4gICAgfVxuICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJTdGVuY2lsQnVmZmVyICYmICEoaXNDYW52YXNUYXJnZXQgJiYgIXRoaXMuX19nZXRDYW52YXNDb250ZXh0QXR0cmlidXRlcygpLnN0ZW5jaWwpKSB7XG4gICAgICBnbC5jbGVhclN0ZW5jaWwocmVuZGVyUGFzcy5jbGVhclN0ZW5jaWwpO1xuICAgICAgYnVmZmVyQml0IHw9IGdsLlNURU5DSUxfQlVGRkVSX0JJVDtcbiAgICB9XG4gICAgaWYgKGJ1ZmZlckJpdCAhPT0gMCkge1xuICAgICAgZ2wuY2xlYXIoYnVmZmVyQml0KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgY2FudmFzIChkZWZhdWx0IGZyYW1lYnVmZmVyKSBoYXMgYSBkZXB0aCAvIHN0ZW5jaWwgYnVmZmVyLiBDYWNoZWQgYmVjYXVzZVxuICAgKiBnZXRDb250ZXh0QXR0cmlidXRlcygpIGFsbG9jYXRlcyBhIG5ldyBvYmplY3Qgb24gZXZlcnkgY2FsbC4gV2hpbGUgdGhlIGNvbnRleHQgaXMgbG9zdCB0aGVcbiAgICogYXR0cmlidXRlcyBhcmUgdW5rbm93biwgc28gYm90aCBhcmUgcmVwb3J0ZWQgYXMgcHJlc2VudCBhbmQgbm90aGluZyBpcyBza2lwcGVkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldENhbnZhc0NvbnRleHRBdHRyaWJ1dGVzKCk6IHsgZGVwdGg6IGJvb2xlYW47IHN0ZW5jaWw6IGJvb2xlYW4gfSB7XG4gICAgY29uc3QgZ2x3ID0gdGhpcy5fX2dsdyE7XG4gICAgbGV0IGF0dHJpYnV0ZXMgPSB0aGlzLl9fY2FudmFzQ29udGV4dEF0dHJpYnV0ZXM7XG4gICAgaWYgKGF0dHJpYnV0ZXMgPT0gbnVsbCB8fCB0aGlzLl9fY2FudmFzQ29udGV4dEF0dHJpYnV0ZXNPd25lciAhPT0gZ2x3KSB7XG4gICAgICBjb25zdCBjb250ZXh0QXR0cmlidXRlcyA9IGdsdy5nZXRSYXdDb250ZXh0KCkuZ2V0Q29udGV4dEF0dHJpYnV0ZXMoKTtcbiAgICAgIGlmIChjb250ZXh0QXR0cmlidXRlcyA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiB7IGRlcHRoOiB0cnVlLCBzdGVuY2lsOiB0cnVlIH07XG4gICAgICB9XG4gICAgICBhdHRyaWJ1dGVzID0geyBkZXB0aDogY29udGV4dEF0dHJpYnV0ZXMuZGVwdGggIT09IGZhbHNlLCBzdGVuY2lsOiBjb250ZXh0QXR0cmlidXRlcy5zdGVuY2lsID09PSB0cnVlIH07XG4gICAgICB0aGlzLl9fY2FudmFzQ29udGV4dEF0dHJpYnV0ZXMgPSBhdHRyaWJ1dGVzO1xuICAgICAgdGhpcy5fX2NhbnZhc0NvbnRleHRBdHRyaWJ1dGVzT3duZXIgPSBnbHc7XG4gICAgfVxuICAgIHJldHVybiBhdHRyaWJ1dGVzO1xuICB9XG5cbiAgZGVsZXRlVmVydGV4RGF0YVJlc291cmNlcyh2ZXJ0ZXhIYW5kbGVzOiBWZXJ0ZXhIYW5kbGVzKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG5cbiAgICBjb25zdCBpYm9IYW5kbGUgPSB2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZTtcbiAgICBpZiAoaWJvSGFuZGxlKSB7XG4gICAgICBjb25zdCBpYm8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaWJvSGFuZGxlKSBhcyBXZWJHTEJ1ZmZlcjtcbiAgICAgIGdsLmRlbGV0ZUJ1ZmZlcihpYm8pO1xuICAgICAgdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmRlbGV0ZShpYm9IYW5kbGUpO1xuICAgIH1cblxuICAgIGNvbnN0IHZib0hhbmRsZXMgPSB2ZXJ0ZXhIYW5kbGVzLnZib0hhbmRsZXM7XG4gICAgZm9yIChjb25zdCB2Ym9IYW5kbGUgb2YgdmJvSGFuZGxlcykge1xuICAgICAgY29uc3QgdmJvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHZib0hhbmRsZSkgYXMgV2ViR0xCdWZmZXI7XG4gICAgICBnbC5kZWxldGVCdWZmZXIodmJvKTtcbiAgICAgIHRoaXMuX193ZWJnbFJlc291cmNlcy5kZWxldGUodmJvSGFuZGxlKTtcbiAgICB9XG5cbiAgICBjb25zdCB2YW9IYW5kbGUgPSB2ZXJ0ZXhIYW5kbGVzLnZhb0hhbmRsZTtcbiAgICBjb25zdCB2YW8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodmFvSGFuZGxlKSBhcyBXZWJHTFZlcnRleEFycmF5T2JqZWN0O1xuICAgIHRoaXMuX19nbHchLmRlbGV0ZVZlcnRleEFycmF5KHZhbyk7XG4gICAgdGhpcy5fX3dlYmdsUmVzb3VyY2VzLmRlbGV0ZSh2YW9IYW5kbGUpO1xuICB9XG5cbiAgZGVsZXRlVmVydGV4QXJyYXkodmFvSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAgY29uc3QgdmFvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHZhb0hhbmRsZSkgYXMgV2ViR0xWZXJ0ZXhBcnJheU9iamVjdDtcbiAgICB0aGlzLl9fZ2x3IS5kZWxldGVWZXJ0ZXhBcnJheSh2YW8pO1xuICAgIHRoaXMuX193ZWJnbFJlc291cmNlcy5kZWxldGUodmFvSGFuZGxlKTtcbiAgfVxuXG4gIGRlbGV0ZVZlcnRleEJ1ZmZlcih2Ym9VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBjb25zdCB2Ym8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodmJvVWlkKSBhcyBXZWJHTEJ1ZmZlcjtcbiAgICBnbC5kZWxldGVCdWZmZXIodmJvKTtcbiAgICB0aGlzLl9fd2ViZ2xSZXNvdXJjZXMuZGVsZXRlKHZib1VpZCk7XG4gIH1cblxuICByZXNpemVDYW52YXMod2lkdGg6IFNpemUsIGhlaWdodDogU2l6ZSkge1xuICAgIHRoaXMuX19nbHchLndpZHRoID0gd2lkdGg7XG4gICAgdGhpcy5fX2dsdyEuaGVpZ2h0ID0gaGVpZ2h0O1xuICAgIHRoaXMuX19nbHchLmNhbnZhcy53aWR0aCA9IHdpZHRoO1xuICAgIHRoaXMuX19nbHchLmNhbnZhcy5oZWlnaHQgPSBoZWlnaHQ7XG4gICAgdGhpcy5fX2dsdyEuc2V0Vmlld3BvcnRBc1ZlY3RvcjQoVmVjdG9yNC5mcm9tQ29weUFycmF5KFswLCAwLCB3aWR0aCwgaGVpZ2h0XSkpO1xuICB9XG5cbiAgZ2V0Q2FudmFzU2l6ZSgpOiBbU2l6ZSwgU2l6ZV0ge1xuICAgIHJldHVybiBbdGhpcy5fX2dsdyEuY2FudmFzLndpZHRoLCB0aGlzLl9fZ2x3IS5jYW52YXMuaGVpZ2h0XTtcbiAgfVxuXG4gIHN3aXRjaERlcHRoVGVzdChmbGFnOiBib29sZWFuKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgaWYgKGZsYWcpIHtcbiAgICAgIGdsLmVuYWJsZShnbC5ERVBUSF9URVNUKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZ2wuZGlzYWJsZShnbC5ERVBUSF9URVNUKTtcbiAgICB9XG4gIH1cblxuICByZWJ1aWxkUHJvZ3JhbUJ5U3BlY3RvcihcbiAgICB0aGlzOiBSbldlYkdMUHJvZ3JhbSxcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICB1cGRhdGVkVmVydGV4U291cmNlQ29kZTogc3RyaW5nLCAvLyBUaGUgbmV3IHZlcnRleCBzaGFkZXIgc291cmNlXG4gICAgdXBkYXRlZEZyYWdtZW50U291cmNlQ29kZTogc3RyaW5nLCAvLyBUaGUgbmV3IGZyYWdtZW50IHNoYWRlciBzb3VyY2VcbiAgICBvbkNvbXBpbGVkOiAocHJvZ3JhbTogV2ViR0xQcm9ncmFtKSA9PiB2b2lkLCAvLyBDYWxsYmFjayB0cmlnZ2VyZWQgYnkgeW91ciBlbmdpbmUgd2hlbiB0aGUgY29tcGlsYXRpb24gaXMgc3VjY2Vzc2Z1bC4gSXQgbmVlZHMgdG8gc2VuZCBiYWNrIHRoZSBuZXcgbGlua2VkIHByb2dyYW0uXG4gICAgb25FcnJvcjogKG1lc3NhZ2U6IHN0cmluZykgPT4gdm9pZFxuICApOiBib29sZWFuIHtcbiAgICAvLyBDYWxsYmFjayB0cmlnZ2VyZWQgYnkgeW91ciBlbmdpbmUgaW4gY2FzZSBvZiBlcnJvci4gSXQgbmVlZHMgdG8gc2VuZCB0aGUgV2ViR0wgZXJyb3IgdG8gYWxsb3cgdGhlIGVkaXRvciB0byBkaXNwbGF5IHRoZSBlcnJvciBpbiB0aGUgZ3V0dGVyLlxuXG4gICAgY29uc3QgbWF0ZXJpYWwgPSB0aGlzLl9tYXRlcmlhbC5kZXJlZigpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QobWF0ZXJpYWwpKSB7XG4gICAgICBjb25zdCB3YXJuID0gJ01hdGVyaWFsIE5vdCBmb3VuZCc7XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKHdhcm4pO1xuICAgICAgb25FcnJvcih3YXJuKTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICBjb25zdCBwcm9jZXNzQXBwcm9hY2ggPSBlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFByb2Nlc3NBcHByb2FjaDtcbiAgICBjb25zdCByZW5kZXJpbmdTdHJhdGVneSA9IGdldFJlbmRlcmluZ1N0cmF0ZWd5KHRoaXMuX2VuZ2luZSwgcHJvY2Vzc0FwcHJvYWNoKTtcblxuICAgIGNvbnN0IG1vZGlmaWVkVmVydGV4U291cmNlQ29kZSA9IHVwZGF0ZWRWZXJ0ZXhTb3VyY2VDb2RlLnJlcGxhY2UoLyEgPS9nLCAnIT0nKTtcbiAgICBjb25zdCBtb2RpZmllZFBpeGVsU291cmNlQ29kZSA9IHVwZGF0ZWRGcmFnbWVudFNvdXJjZUNvZGUucmVwbGFjZSgvISA9L2csICchPScpO1xuXG4gICAgY29uc3QgcHJvZ3JhbVVpZCA9IHJlbmRlcmluZ1N0cmF0ZWd5Ll9yZVNldHVwU2hhZGVyRm9yTWF0ZXJpYWxCeVNwZWN0b3IoXG4gICAgICBtYXRlcmlhbCxcbiAgICAgIHRoaXMuX3ByaW1pdGl2ZS5kZXJlZigpISxcbiAgICAgIHtcbiAgICAgICAgdmVydGV4OiBtb2RpZmllZFZlcnRleFNvdXJjZUNvZGUsXG4gICAgICAgIHBpeGVsOiBtb2RpZmllZFBpeGVsU291cmNlQ29kZSxcbiAgICAgIH0sXG4gICAgICBvbkVycm9yXG4gICAgKTtcbiAgICBpZiAocHJvZ3JhbVVpZCA8IDApIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBwcm9ncmFtID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZShwcm9ncmFtVWlkKSBhcyBSbldlYkdMUHJvZ3JhbTtcblxuICAgIGlmIChwcm9ncmFtVWlkID4gMCkge1xuICAgICAgb25Db21waWxlZChwcm9ncmFtKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIGdldFBpeGVsRGF0YUZyb21UZXh0dXJlKHRleFVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSwgeDogbnVtYmVyLCB5OiBudW1iZXIsIHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgY29uc3QgcGl4ZWxzID0gbmV3IFVpbnQ4QXJyYXkoKHdpZHRoIC0geCkgKiAoaGVpZ2h0IC0geSkgKiA0KTtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHRleFVpZCkgYXMgV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IGZibyA9IGdsLmNyZWF0ZUZyYW1lYnVmZmVyKCk7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBmYm8pO1xuICAgIGdsLmZyYW1lYnVmZmVyVGV4dHVyZTJEKGdsLkZSQU1FQlVGRkVSLCBnbC5DT0xPUl9BVFRBQ0hNRU5UMCwgZ2wuVEVYVFVSRV8yRCwgdGV4dHVyZSwgMCk7XG4gICAgZ2wucmVhZFBpeGVscyh4LCB5LCB3aWR0aCwgaGVpZ2h0LCBnbC5SR0JBLCBnbC5VTlNJR05FRF9CWVRFLCBwaXhlbHMpO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgbnVsbCk7XG4gICAgZ2wuZGVsZXRlRnJhbWVidWZmZXIoZmJvKTtcbiAgICByZXR1cm4gcGl4ZWxzO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHBpeGVsIGRhdGEgZGlyZWN0bHkgZnJvbSBhIDJEIHRleHR1cmUgYXN5bmNocm9ub3VzbHkuXG4gICAqIFRoaXMgaXMgdGhlIGFzeW5jIHZlcnNpb24gb2YgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmUgZm9yIEFQSSBjb25zaXN0ZW5jeSB3aXRoIFdlYkdQVS5cbiAgICpcbiAgICogQHBhcmFtIHRleFVpZCAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZSB0byByZWFkIGZyb21cbiAgICogQHBhcmFtIHggLSBYIG9mZnNldCB0byBzdGFydCByZWFkaW5nIGZyb21cbiAgICogQHBhcmFtIHkgLSBZIG9mZnNldCB0byBzdGFydCByZWFkaW5nIGZyb21cbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEByZXR1cm5zIFByb21pc2UgcmVzb2x2aW5nIHRvIHRoZSBwaXhlbCBkYXRhIGFzIGEgVWludDhBcnJheSBpbiBSR0JBIGZvcm1hdFxuICAgKi9cbiAgYXN5bmMgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyhcbiAgICB0ZXhVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgeDogbnVtYmVyLFxuICAgIHk6IG51bWJlcixcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIC8vIFdlYkdMIHJlYWRQaXhlbHMgaXMgc3luY2hyb25vdXMsIHNvIHdlIGp1c3Qgd3JhcCB0aGUgc3luYyB2ZXJzaW9uXG4gICAgcmV0dXJuIHRoaXMuZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmUodGV4VWlkLCB4LCB5LCB3aWR0aCwgaGVpZ2h0KTtcbiAgfVxuXG4gIGdldEN1cnJlbnRUZXh0dXJlMkRCaW5kaW5nc0ZvckVmZmVrc2VlcigpOiB7XG4gICAgdGV4dHVyZUJpbmRpbmdzOiBBcnJheTx7XG4gICAgICB0ZXh0dXJlMkQ6IFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgICBzYW1wbGVyOiBXZWJHTFNhbXBsZXIgfCBudWxsO1xuICAgIH0+O1xuICAgIGFjdGl2ZVRleHR1cmU6IG51bWJlcjtcbiAgICB2ZXJ0ZXhBcnJheTogV2ViR0xWZXJ0ZXhBcnJheU9iamVjdCB8IG51bGw7XG4gICAgYXJyYXlCdWZmZXI6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBlbGVtZW50QXJyYXlCdWZmZXI6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBjdXJyZW50UHJvZ3JhbTogV2ViR0xQcm9ncmFtIHwgbnVsbDtcbiAgfSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCBtYXhUZXh0dXJlVW5pdHMgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuTUFYX0NPTUJJTkVEX1RFWFRVUkVfSU1BR0VfVU5JVFMpIGFzIG51bWJlcjtcbiAgICBjb25zdCB0ZXh0dXJlQmluZGluZ3M6IEFycmF5PHtcbiAgICAgIHRleHR1cmUyRDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICAgIHNhbXBsZXI6IFdlYkdMU2FtcGxlciB8IG51bGw7XG4gICAgfT4gPSBbXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1heFRleHR1cmVVbml0czsgaSsrKSB7XG4gICAgICBnbC5hY3RpdmVUZXh0dXJlKGdsLlRFWFRVUkUwICsgaSk7XG4gICAgICBjb25zdCB0ZXh0dXJlMkQgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuVEVYVFVSRV9CSU5ESU5HXzJEKSBhcyBXZWJHTFRleHR1cmUgfCBudWxsO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IGdsLmdldFBhcmFtZXRlcihnbC5TQU1QTEVSX0JJTkRJTkcpIGFzIFdlYkdMU2FtcGxlciB8IG51bGw7XG4gICAgICB0ZXh0dXJlQmluZGluZ3MucHVzaCh7XG4gICAgICAgIHRleHR1cmUyRCxcbiAgICAgICAgc2FtcGxlcixcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGNvbnN0IGN1cnJlbnRBY3RpdmVUZXh0dXJlID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkFDVElWRV9URVhUVVJFKSBhcyBudW1iZXI7XG4gICAgY29uc3QgdmVydGV4QXJyYXkgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuVkVSVEVYX0FSUkFZX0JJTkRJTkcpIGFzIFdlYkdMVmVydGV4QXJyYXlPYmplY3QgfCBudWxsO1xuICAgIGNvbnN0IGFycmF5QnVmZmVyID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkFSUkFZX0JVRkZFUl9CSU5ESU5HKSBhcyBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gICAgY29uc3QgZWxlbWVudEFycmF5QnVmZmVyID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkVMRU1FTlRfQVJSQVlfQlVGRkVSX0JJTkRJTkcpIGFzIFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBjb25zdCBjdXJyZW50UHJvZ3JhbSA9IGdsLmdldFBhcmFtZXRlcihnbC5DVVJSRU5UX1BST0dSQU0pIGFzIFdlYkdMUHJvZ3JhbSB8IG51bGw7XG4gICAgcmV0dXJuIHtcbiAgICAgIHRleHR1cmVCaW5kaW5nczogdGV4dHVyZUJpbmRpbmdzLFxuICAgICAgYWN0aXZlVGV4dHVyZTogY3VycmVudEFjdGl2ZVRleHR1cmUsXG4gICAgICB2ZXJ0ZXhBcnJheSxcbiAgICAgIGFycmF5QnVmZmVyLFxuICAgICAgZWxlbWVudEFycmF5QnVmZmVyLFxuICAgICAgY3VycmVudFByb2dyYW0sXG4gICAgfTtcbiAgfVxuXG4gIHJlc3RvcmVUZXh0dXJlMkRCaW5kaW5nc0ZvckVmZmVrc2Vlcih7XG4gICAgdGV4dHVyZUJpbmRpbmdzLFxuICAgIGFjdGl2ZVRleHR1cmUsXG4gICAgdmVydGV4QXJyYXksXG4gICAgYXJyYXlCdWZmZXIsXG4gICAgZWxlbWVudEFycmF5QnVmZmVyLFxuICAgIGN1cnJlbnRQcm9ncmFtLFxuICB9OiB7XG4gICAgdGV4dHVyZUJpbmRpbmdzOiBBcnJheTx7XG4gICAgICB0ZXh0dXJlMkQ6IFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgICBzYW1wbGVyOiBXZWJHTFNhbXBsZXIgfCBudWxsO1xuICAgIH0+O1xuICAgIGFjdGl2ZVRleHR1cmU6IG51bWJlcjtcbiAgICB2ZXJ0ZXhBcnJheTogV2ViR0xWZXJ0ZXhBcnJheU9iamVjdCB8IG51bGw7XG4gICAgYXJyYXlCdWZmZXI6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBlbGVtZW50QXJyYXlCdWZmZXI6IFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBjdXJyZW50UHJvZ3JhbTogV2ViR0xQcm9ncmFtIHwgbnVsbDtcbiAgfSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0ZXh0dXJlQmluZGluZ3MubGVuZ3RoOyBpKyspIHtcbiAgICAgIGdsLmFjdGl2ZVRleHR1cmUoZ2wuVEVYVFVSRTAgKyBpKTtcbiAgICAgIGdsLmJpbmRUZXh0dXJlKGdsLlRFWFRVUkVfMkQsIHRleHR1cmVCaW5kaW5nc1tpXS50ZXh0dXJlMkQpO1xuICAgICAgZ2wuYmluZFNhbXBsZXIoaSwgdGV4dHVyZUJpbmRpbmdzW2ldLnNhbXBsZXIpO1xuICAgIH1cbiAgICBnbC5hY3RpdmVUZXh0dXJlKGFjdGl2ZVRleHR1cmUpO1xuICAgIGdsLmJpbmRWZXJ0ZXhBcnJheSh2ZXJ0ZXhBcnJheSk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIGFycmF5QnVmZmVyKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkVMRU1FTlRfQVJSQVlfQlVGRkVSLCBlbGVtZW50QXJyYXlCdWZmZXIpO1xuICAgIGdsLnVzZVByb2dyYW0oY3VycmVudFByb2dyYW0pO1xuICAgIChnbCBhcyBhbnkpLl9fY2hhbmdlZFByb2dyYW0gPSB0cnVlO1xuICB9XG5cbiAgc2V0V2ViR0xTdGF0ZVRvRGVmYXVsdEZvckVmZmVrc2VlcigpIHtcbiAgICAvLyBEbyBub3QgbXV0YXRlIHJhdyBXZWJHTCBzdGF0ZSBiZWZvcmUgRWZmZWtzZWVyIHJlbmRlcmluZy4gRWZmZWtzZWVyIGtlZXBzXG4gICAgLy8gaXRzIG93biBHTCBzdGF0ZSBjYWNoZSwgc28gcHJlLWNsZWFyaW5nIFJob2Rvbml0ZSBiaW5kaW5ncyBjYW4gZGVzeW5jIGl0LlxuICB9XG5cbiAgc2V0V2ViR0xTdGF0ZVRvRGVmYXVsdCgpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuXG4gICAgLy8gVmVydGV4IGFycmF5IGJpbmRpbmcgbXVzdCBiZSByZWxlYXNlZCBmaXJzdCB0byBhdm9pZCB0YW1wZXJpbmcgd2l0aCBpdHMgc3RhdGVcbiAgICBnbC5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG5cbiAgICAvLyBCdWZmZXIgYmluZGluZ3NcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgbnVsbCk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgbnVsbCk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5VTklGT1JNX0JVRkZFUiwgbnVsbCk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5DT1BZX1JFQURfQlVGRkVSLCBudWxsKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkNPUFlfV1JJVEVfQlVGRkVSLCBudWxsKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLlBJWEVMX1BBQ0tfQlVGRkVSLCBudWxsKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLlBJWEVMX1VOUEFDS19CVUZGRVIsIG51bGwpO1xuXG4gICAgLy8gVHJhbnNmb3JtIGZlZWRiYWNrIGJpbmRpbmdcbiAgICBnbC5iaW5kVHJhbnNmb3JtRmVlZGJhY2soZ2wuVFJBTlNGT1JNX0ZFRURCQUNLLCBudWxsKTtcblxuICAgIC8vIEZyYW1lYnVmZmVyIGJpbmRpbmdzXG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLlJFQURfRlJBTUVCVUZGRVIsIG51bGwpO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5EUkFXX0ZSQU1FQlVGRkVSLCBudWxsKTtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIG51bGwpO1xuXG4gICAgLy8gUmVuZGVyYnVmZmVyIGJpbmRpbmdcbiAgICBnbC5iaW5kUmVuZGVyYnVmZmVyKGdsLlJFTkRFUkJVRkZFUiwgbnVsbCk7XG5cbiAgICAvLyBDdXJyZW50IHByb2dyYW1cbiAgICBnbC51c2VQcm9ncmFtKG51bGwpO1xuXG4gICAgLy8gQ2xlYXIgdmFsdWVzXG4gICAgZ2wuY2xlYXJDb2xvcigwLCAwLCAwLCAwKTtcbiAgICBnbC5jbGVhckRlcHRoKDEpO1xuICAgIGdsLmNsZWFyU3RlbmNpbCgwKTtcblxuICAgIC8vIERlcHRoIHN0YXRlc1xuICAgIGdsLmRlcHRoRnVuYyhnbC5MRVNTKTtcbiAgICBnbC5kZXB0aE1hc2sodHJ1ZSk7XG4gICAgZ2wuZGVwdGhSYW5nZSgwLCAxKTtcblxuICAgIC8vIEVuYWJsZWQgc3RhdGVzXG4gICAgZ2wuZGlzYWJsZShnbC5ERVBUSF9URVNUKTtcbiAgICBnbC5kaXNhYmxlKGdsLlNURU5DSUxfVEVTVCk7XG4gICAgZ2wuZGlzYWJsZShnbC5CTEVORCk7XG4gICAgZ2wuZGlzYWJsZShnbC5ESVRIRVIpO1xuICAgIGdsLmRpc2FibGUoZ2wuU0NJU1NPUl9URVNUKTtcbiAgICBnbC5kaXNhYmxlKGdsLlBPTFlHT05fT0ZGU0VUX0ZJTEwpO1xuICAgIGdsLmRpc2FibGUoZ2wuU0FNUExFX0NPVkVSQUdFKTtcbiAgICBnbC5kaXNhYmxlKGdsLlNBTVBMRV9BTFBIQV9UT19DT1ZFUkFHRSk7XG4gICAgZ2wuZGlzYWJsZShnbC5DVUxMX0ZBQ0UpO1xuICAgIGdsLmRpc2FibGUoZ2wuUkFTVEVSSVpFUl9ESVNDQVJEKTtcblxuICAgIC8vIEN1bGwgc3RhdGVzXG4gICAgZ2wuZnJvbnRGYWNlKGdsLkNDVyk7XG4gICAgZ2wuY3VsbEZhY2UoZ2wuQkFDSyk7XG5cbiAgICAvLyBCbGVuZCBzdGF0ZXNcbiAgICBnbC5ibGVuZENvbG9yKDAsIDAsIDAsIDApO1xuICAgIGdsLmJsZW5kRXF1YXRpb25TZXBhcmF0ZShnbC5GVU5DX0FERCwgZ2wuRlVOQ19BREQpO1xuICAgIGdsLmJsZW5kRnVuY1NlcGFyYXRlKGdsLk9ORSwgZ2wuWkVSTywgZ2wuT05FLCBnbC5aRVJPKTtcblxuICAgIC8vIFN0ZW5jaWwgc3RhdGVzXG4gICAgZ2wuc3RlbmNpbE9wU2VwYXJhdGUoZ2wuRlJPTlQsIGdsLktFRVAsIGdsLktFRVAsIGdsLktFRVApO1xuICAgIGdsLnN0ZW5jaWxPcFNlcGFyYXRlKGdsLkJBQ0ssIGdsLktFRVAsIGdsLktFRVAsIGdsLktFRVApO1xuICAgIGdsLnN0ZW5jaWxGdW5jU2VwYXJhdGUoZ2wuRlJPTlQsIGdsLkFMV0FZUywgMCwgMHhmZmZmZmZmZik7XG4gICAgZ2wuc3RlbmNpbEZ1bmNTZXBhcmF0ZShnbC5CQUNLLCBnbC5BTFdBWVMsIDAsIDB4ZmZmZmZmZmYpO1xuICAgIGdsLnN0ZW5jaWxNYXNrU2VwYXJhdGUoZ2wuRlJPTlQsIDB4ZmZmZmZmZmYpO1xuICAgIGdsLnN0ZW5jaWxNYXNrU2VwYXJhdGUoZ2wuQkFDSywgMHhmZmZmZmZmZik7XG5cbiAgICAvLyBDb2xvciBzdGF0ZXNcbiAgICBnbC5jb2xvck1hc2sodHJ1ZSwgdHJ1ZSwgdHJ1ZSwgdHJ1ZSk7XG5cbiAgICAvLyBQb2x5Z29uIG9mZnNldCBzdGF0ZXNcbiAgICBnbC5wb2x5Z29uT2Zmc2V0KDAsIDApO1xuXG4gICAgLy8gU2FtcGxlIGNvdmVyYWdlIHN0YXRlc1xuICAgIGdsLnNhbXBsZUNvdmVyYWdlKDEuMCwgZmFsc2UpO1xuXG4gICAgLy8gU2Npc3NvciBzdGF0ZXMgKGRlZmF1bHQgdG8gZnVsbCB2aWV3cG9ydCAtIHdpbGwgYmUgc2V0IHByb3Blcmx5IHdoZW4gdmlld3BvcnQgaXMga25vd24pXG4gICAgY29uc3QgY2FudmFzID0gdGhpcy5fX2dsdyEuY2FudmFzO1xuICAgIGNvbnN0IG1heFRleHR1cmVVbml0cyA9IGdsLmdldFBhcmFtZXRlcihnbC5NQVhfQ09NQklORURfVEVYVFVSRV9JTUFHRV9VTklUUykgYXMgbnVtYmVyO1xuICAgIGdsLnNjaXNzb3IoMCwgMCwgY2FudmFzLndpZHRoLCBjYW52YXMuaGVpZ2h0KTtcblxuICAgIC8vIFZpZXdwb3J0IHN0YXRlcyAoZGVmYXVsdCB0byBmdWxsIGNhbnZhcylcbiAgICBnbC52aWV3cG9ydCgwLCAwLCBjYW52YXMud2lkdGgsIGNhbnZhcy5oZWlnaHQpO1xuXG4gICAgLy8gTGluZSB3aWR0aFxuICAgIGdsLmxpbmVXaWR0aCgxLjApO1xuXG4gICAgLy8gVGV4dHVyZSBiaW5kaW5nc1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWF4VGV4dHVyZVVuaXRzOyBpKyspIHtcbiAgICAgIGdsLmFjdGl2ZVRleHR1cmUoZ2wuVEVYVFVSRTAgKyBpKTtcbiAgICAgIGdsLmJpbmRUZXh0dXJlKGdsLlRFWFRVUkVfMkQsIG51bGwpO1xuICAgICAgZ2wuYmluZFRleHR1cmUoZ2wuVEVYVFVSRV9DVUJFX01BUCwgbnVsbCk7XG4gICAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFXzNELCBudWxsKTtcbiAgICAgIGdsLmJpbmRUZXh0dXJlKGdsLlRFWFRVUkVfMkRfQVJSQVksIG51bGwpO1xuICAgICAgZ2wuYmluZFNhbXBsZXIoaSwgbnVsbCk7XG4gICAgfVxuXG4gICAgLy8gUmVzdG9yZSBhY3RpdmUgdGV4dHVyZSB0byBURVhUVVJFMFxuICAgIGdsLmFjdGl2ZVRleHR1cmUoZ2wuVEVYVFVSRTApO1xuICB9XG5cbiAgcmVzdG9yZVdlYkdMU3RhdGVzKHdlYkdMU3RhdGVzOiBXZWJHTFN0YXRlcykge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICAvLyBFbmFibGVkIHN0YXRlc1xuICAgIGlmICh3ZWJHTFN0YXRlcy5kZXB0aFRlc3QpIHtcbiAgICAgIGdsLmVuYWJsZShnbC5ERVBUSF9URVNUKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZ2wuZGlzYWJsZShnbC5ERVBUSF9URVNUKTtcbiAgICB9XG4gICAgaWYgKHdlYkdMU3RhdGVzLnN0ZW5jaWxUZXN0KSB7XG4gICAgICBnbC5lbmFibGUoZ2wuU1RFTkNJTF9URVNUKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZ2wuZGlzYWJsZShnbC5TVEVOQ0lMX1RFU1QpO1xuICAgIH1cbiAgICBpZiAod2ViR0xTdGF0ZXMuYmxlbmQpIHtcbiAgICAgIGdsLmVuYWJsZShnbC5CTEVORCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGdsLmRpc2FibGUoZ2wuQkxFTkQpO1xuICAgIH1cbiAgICBpZiAod2ViR0xTdGF0ZXMuZGl0aGVyKSB7XG4gICAgICBnbC5lbmFibGUoZ2wuRElUSEVSKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZ2wuZGlzYWJsZShnbC5ESVRIRVIpO1xuICAgIH1cbiAgICBpZiAod2ViR0xTdGF0ZXMuc2Npc3NvclRlc3QpIHtcbiAgICAgIGdsLmVuYWJsZShnbC5TQ0lTU09SX1RFU1QpO1xuICAgIH0gZWxzZSB7XG4gICAgICBnbC5kaXNhYmxlKGdsLlNDSVNTT1JfVEVTVCk7XG4gICAgfVxuICAgIGlmICh3ZWJHTFN0YXRlcy5wb2x5Z29uT2Zmc2V0RmlsbCkge1xuICAgICAgZ2wuZW5hYmxlKGdsLlBPTFlHT05fT0ZGU0VUX0ZJTEwpO1xuICAgIH0gZWxzZSB7XG4gICAgICBnbC5kaXNhYmxlKGdsLlBPTFlHT05fT0ZGU0VUX0ZJTEwpO1xuICAgIH1cbiAgICBpZiAod2ViR0xTdGF0ZXMuc2FtcGxlQ292ZXJhZ2UpIHtcbiAgICAgIGdsLmVuYWJsZShnbC5TQU1QTEVfQ09WRVJBR0UpO1xuICAgIH0gZWxzZSB7XG4gICAgICBnbC5kaXNhYmxlKGdsLlNBTVBMRV9DT1ZFUkFHRSk7XG4gICAgfVxuICAgIGlmICh3ZWJHTFN0YXRlcy5zYW1wbGVBbHBoYVRvQ292ZXJhZ2UpIHtcbiAgICAgIGdsLmVuYWJsZShnbC5TQU1QTEVfQUxQSEFfVE9fQ09WRVJBR0UpO1xuICAgIH0gZWxzZSB7XG4gICAgICBnbC5kaXNhYmxlKGdsLlNBTVBMRV9BTFBIQV9UT19DT1ZFUkFHRSk7XG4gICAgfVxuICAgIGlmICh3ZWJHTFN0YXRlcy5jdWxsRmFjZSkge1xuICAgICAgZ2wuZW5hYmxlKGdsLkNVTExfRkFDRSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGdsLmRpc2FibGUoZ2wuQ1VMTF9GQUNFKTtcbiAgICB9XG4gICAgaWYgKHdlYkdMU3RhdGVzLnJhc3Rlcml6ZXJEaXNjYXJkKSB7XG4gICAgICBnbC5lbmFibGUoZ2wuUkFTVEVSSVpFUl9ESVNDQVJEKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZ2wuZGlzYWJsZShnbC5SQVNURVJJWkVSX0RJU0NBUkQpO1xuICAgIH1cblxuICAgIC8vIERlcHRoIHN0YXRlc1xuICAgIGdsLmRlcHRoRnVuYyh3ZWJHTFN0YXRlcy5kZXB0aEZ1bmMpO1xuICAgIGdsLmRlcHRoTWFzayh3ZWJHTFN0YXRlcy5kZXB0aFdyaXRlTWFzayk7XG4gICAgZ2wuY2xlYXJEZXB0aCh3ZWJHTFN0YXRlcy5kZXB0aENsZWFyVmFsdWUpO1xuICAgIGdsLmRlcHRoUmFuZ2Uod2ViR0xTdGF0ZXMuZGVwdGhSYW5nZVswXSwgd2ViR0xTdGF0ZXMuZGVwdGhSYW5nZVsxXSk7XG5cbiAgICAvLyBTdGVuY2lsIHN0YXRlc1xuICAgIGdsLnN0ZW5jaWxGdW5jU2VwYXJhdGUoZ2wuRlJPTlQsIHdlYkdMU3RhdGVzLnN0ZW5jaWxGdW5jLCB3ZWJHTFN0YXRlcy5zdGVuY2lsUmVmLCB3ZWJHTFN0YXRlcy5zdGVuY2lsVmFsdWVNYXNrKTtcbiAgICBnbC5zdGVuY2lsRnVuY1NlcGFyYXRlKFxuICAgICAgZ2wuQkFDSyxcbiAgICAgIHdlYkdMU3RhdGVzLnN0ZW5jaWxCYWNrRnVuYyxcbiAgICAgIHdlYkdMU3RhdGVzLnN0ZW5jaWxCYWNrUmVmLFxuICAgICAgd2ViR0xTdGF0ZXMuc3RlbmNpbEJhY2tWYWx1ZU1hc2tcbiAgICApO1xuICAgIGdsLnN0ZW5jaWxPcFNlcGFyYXRlKFxuICAgICAgZ2wuRlJPTlQsXG4gICAgICB3ZWJHTFN0YXRlcy5zdGVuY2lsRmFpbCxcbiAgICAgIHdlYkdMU3RhdGVzLnN0ZW5jaWxQYXNzRGVwdGhGYWlsLFxuICAgICAgd2ViR0xTdGF0ZXMuc3RlbmNpbFBhc3NEZXB0aFBhc3NcbiAgICApO1xuICAgIGdsLnN0ZW5jaWxPcFNlcGFyYXRlKFxuICAgICAgZ2wuQkFDSyxcbiAgICAgIHdlYkdMU3RhdGVzLnN0ZW5jaWxCYWNrRmFpbCxcbiAgICAgIHdlYkdMU3RhdGVzLnN0ZW5jaWxCYWNrUGFzc0RlcHRoRmFpbCxcbiAgICAgIHdlYkdMU3RhdGVzLnN0ZW5jaWxCYWNrUGFzc0RlcHRoUGFzc1xuICAgICk7XG4gICAgZ2wuc3RlbmNpbE1hc2tTZXBhcmF0ZShnbC5GUk9OVCwgd2ViR0xTdGF0ZXMuc3RlbmNpbFdyaXRlTWFzayk7XG4gICAgZ2wuc3RlbmNpbE1hc2tTZXBhcmF0ZShnbC5CQUNLLCB3ZWJHTFN0YXRlcy5zdGVuY2lsQmFja1dyaXRlTWFzayk7XG4gICAgZ2wuY2xlYXJTdGVuY2lsKHdlYkdMU3RhdGVzLnN0ZW5jaWxDbGVhclZhbHVlKTtcblxuICAgIC8vIEJsZW5kIHN0YXRlc1xuICAgIGdsLmJsZW5kRnVuY1NlcGFyYXRlKFxuICAgICAgd2ViR0xTdGF0ZXMuYmxlbmRTcmNSZ2IsXG4gICAgICB3ZWJHTFN0YXRlcy5ibGVuZERzdFJnYixcbiAgICAgIHdlYkdMU3RhdGVzLmJsZW5kU3JjQWxwaGEsXG4gICAgICB3ZWJHTFN0YXRlcy5ibGVuZERzdEFscGhhXG4gICAgKTtcbiAgICBnbC5ibGVuZEVxdWF0aW9uU2VwYXJhdGUod2ViR0xTdGF0ZXMuYmxlbmRFcXVhdGlvblJnYiwgd2ViR0xTdGF0ZXMuYmxlbmRFcXVhdGlvbkFscGhhKTtcbiAgICBnbC5ibGVuZENvbG9yKFxuICAgICAgd2ViR0xTdGF0ZXMuYmxlbmRDb2xvclswXSxcbiAgICAgIHdlYkdMU3RhdGVzLmJsZW5kQ29sb3JbMV0sXG4gICAgICB3ZWJHTFN0YXRlcy5ibGVuZENvbG9yWzJdLFxuICAgICAgd2ViR0xTdGF0ZXMuYmxlbmRDb2xvclszXVxuICAgICk7XG5cbiAgICAvLyBDb2xvciBzdGF0ZXNcbiAgICBnbC5jbGVhckNvbG9yKFxuICAgICAgd2ViR0xTdGF0ZXMuY29sb3JDbGVhclZhbHVlWzBdLFxuICAgICAgd2ViR0xTdGF0ZXMuY29sb3JDbGVhclZhbHVlWzFdLFxuICAgICAgd2ViR0xTdGF0ZXMuY29sb3JDbGVhclZhbHVlWzJdLFxuICAgICAgd2ViR0xTdGF0ZXMuY29sb3JDbGVhclZhbHVlWzNdXG4gICAgKTtcbiAgICBnbC5jb2xvck1hc2soXG4gICAgICB3ZWJHTFN0YXRlcy5jb2xvcldyaXRlTWFza1swXSxcbiAgICAgIHdlYkdMU3RhdGVzLmNvbG9yV3JpdGVNYXNrWzFdLFxuICAgICAgd2ViR0xTdGF0ZXMuY29sb3JXcml0ZU1hc2tbMl0sXG4gICAgICB3ZWJHTFN0YXRlcy5jb2xvcldyaXRlTWFza1szXVxuICAgICk7XG5cbiAgICAvLyBDdWxsIHN0YXRlc1xuICAgIGdsLmN1bGxGYWNlKHdlYkdMU3RhdGVzLmN1bGxGYWNlTW9kZSk7XG4gICAgZ2wuZnJvbnRGYWNlKHdlYkdMU3RhdGVzLmZyb250RmFjZSk7XG5cbiAgICAvLyBQb2x5Z29uIG9mZnNldCBzdGF0ZXNcbiAgICBnbC5wb2x5Z29uT2Zmc2V0KHdlYkdMU3RhdGVzLnBvbHlnb25PZmZzZXRGYWN0b3IsIHdlYkdMU3RhdGVzLnBvbHlnb25PZmZzZXRVbml0cyk7XG5cbiAgICAvLyBTYW1wbGUgY292ZXJhZ2Ugc3RhdGVzXG4gICAgZ2wuc2FtcGxlQ292ZXJhZ2Uod2ViR0xTdGF0ZXMuc2FtcGxlQ292ZXJhZ2VWYWx1ZSwgd2ViR0xTdGF0ZXMuc2FtcGxlQ292ZXJhZ2VJbnZlcnQpO1xuXG4gICAgLy8gU2Npc3NvciBzdGF0ZXNcbiAgICBnbC5zY2lzc29yKFxuICAgICAgd2ViR0xTdGF0ZXMuc2Npc3NvckJveFswXSxcbiAgICAgIHdlYkdMU3RhdGVzLnNjaXNzb3JCb3hbMV0sXG4gICAgICB3ZWJHTFN0YXRlcy5zY2lzc29yQm94WzJdLFxuICAgICAgd2ViR0xTdGF0ZXMuc2Npc3NvckJveFszXVxuICAgICk7XG5cbiAgICAvLyBWaWV3cG9ydCBzdGF0ZXNcbiAgICBnbC52aWV3cG9ydCh3ZWJHTFN0YXRlcy52aWV3cG9ydFswXSwgd2ViR0xTdGF0ZXMudmlld3BvcnRbMV0sIHdlYkdMU3RhdGVzLnZpZXdwb3J0WzJdLCB3ZWJHTFN0YXRlcy52aWV3cG9ydFszXSk7XG5cbiAgICAvLyBMaW5lIHdpZHRoXG4gICAgZ2wubGluZVdpZHRoKHdlYkdMU3RhdGVzLmxpbmVXaWR0aCk7XG5cbiAgICAvLyBCaW5kaW5nIHN0YXRlc1xuICAgIC8vIFJlc3RvcmUgdGV4dHVyZSBiaW5kaW5nc1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgd2ViR0xTdGF0ZXMudGV4dHVyZUJpbmRpbmdzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBnbC5hY3RpdmVUZXh0dXJlKGdsLlRFWFRVUkUwICsgaSk7XG4gICAgICBjb25zdCBiaW5kaW5nID0gd2ViR0xTdGF0ZXMudGV4dHVyZUJpbmRpbmdzW2ldO1xuICAgICAgZ2wuYmluZFRleHR1cmUoZ2wuVEVYVFVSRV8yRCwgYmluZGluZy50ZXh0dXJlMkQpO1xuICAgICAgZ2wuYmluZFRleHR1cmUoZ2wuVEVYVFVSRV9DVUJFX01BUCwgYmluZGluZy50ZXh0dXJlQ3ViZU1hcCk7XG4gICAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFXzNELCBiaW5kaW5nLnRleHR1cmUzRCk7XG4gICAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFXzJEX0FSUkFZLCBiaW5kaW5nLnRleHR1cmUyREFycmF5KTtcbiAgICAgIGdsLmJpbmRTYW1wbGVyKGksIGJpbmRpbmcuc2FtcGxlcik7XG4gICAgfVxuICAgIC8vIFJlc3RvcmUgYWN0aXZlIHRleHR1cmVcbiAgICBnbC5hY3RpdmVUZXh0dXJlKHdlYkdMU3RhdGVzLmFjdGl2ZVRleHR1cmUpO1xuXG4gICAgLy8gUmVzdG9yZSBidWZmZXIgYmluZGluZ3MgKEFSUkFZX0JVRkZFUiBhbmQgb3RoZXIgYnVmZmVycyBjYW4gYmUgYm91bmQgYmVmb3JlIFZBTylcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgd2ViR0xTdGF0ZXMuYXJyYXlCdWZmZXJCaW5kaW5nKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLlVOSUZPUk1fQlVGRkVSLCB3ZWJHTFN0YXRlcy51bmlmb3JtQnVmZmVyQmluZGluZyk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5DT1BZX1JFQURfQlVGRkVSLCB3ZWJHTFN0YXRlcy5jb3B5UmVhZEJ1ZmZlckJpbmRpbmcpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQ09QWV9XUklURV9CVUZGRVIsIHdlYkdMU3RhdGVzLmNvcHlXcml0ZUJ1ZmZlckJpbmRpbmcpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuUElYRUxfUEFDS19CVUZGRVIsIHdlYkdMU3RhdGVzLnBpeGVsUGFja0J1ZmZlckJpbmRpbmcpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuUElYRUxfVU5QQUNLX0JVRkZFUiwgd2ViR0xTdGF0ZXMucGl4ZWxVbnBhY2tCdWZmZXJCaW5kaW5nKTtcblxuICAgIC8vIFJlc3RvcmUgdHJhbnNmb3JtIGZlZWRiYWNrIGJpbmRpbmdcbiAgICBnbC5iaW5kVHJhbnNmb3JtRmVlZGJhY2soZ2wuVFJBTlNGT1JNX0ZFRURCQUNLLCB3ZWJHTFN0YXRlcy50cmFuc2Zvcm1GZWVkYmFja0JpbmRpbmcpO1xuXG4gICAgLy8gUmVzdG9yZSBmcmFtZWJ1ZmZlciBiaW5kaW5nc1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5SRUFEX0ZSQU1FQlVGRkVSLCB3ZWJHTFN0YXRlcy5yZWFkRnJhbWVidWZmZXJCaW5kaW5nKTtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRFJBV19GUkFNRUJVRkZFUiwgd2ViR0xTdGF0ZXMuZHJhd0ZyYW1lYnVmZmVyQmluZGluZyk7XG5cbiAgICAvLyBSZXN0b3JlIHJlbmRlcmJ1ZmZlciBiaW5kaW5nXG4gICAgZ2wuYmluZFJlbmRlcmJ1ZmZlcihnbC5SRU5ERVJCVUZGRVIsIHdlYkdMU3RhdGVzLnJlbmRlcmJ1ZmZlckJpbmRpbmcpO1xuXG4gICAgLy8gUmVzdG9yZSB2ZXJ0ZXggYXJyYXkgYmluZGluZ1xuICAgIC8vIE5vdGU6IEVMRU1FTlRfQVJSQVlfQlVGRkVSIGlzIHBhcnQgb2YgVkFPIHN0YXRlLCBzbyBpdCBtdXN0IGJlIGJvdW5kIGFmdGVyIFZBTyBpcyBib3VuZFxuICAgIGdsLmJpbmRWZXJ0ZXhBcnJheSh3ZWJHTFN0YXRlcy52ZXJ0ZXhBcnJheUJpbmRpbmcpO1xuXG4gICAgLy8gUmVzdG9yZSBFTEVNRU5UX0FSUkFZX0JVRkZFUiBhZnRlciBWQU8gaXMgYm91bmRcbiAgICAvLyBJZiBWQU8gaXMgbnVsbCwgdGhpcyB3aWxsIHNldCB0aGUgZ2xvYmFsIEVMRU1FTlRfQVJSQVlfQlVGRkVSIGJpbmRpbmdcbiAgICAvLyBJZiBWQU8gaXMgbm90IG51bGwsIHRoaXMgd2lsbCB1cGRhdGUgdGhlIFZBTydzIEVMRU1FTlRfQVJSQVlfQlVGRkVSIGJpbmRpbmdcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkVMRU1FTlRfQVJSQVlfQlVGRkVSLCB3ZWJHTFN0YXRlcy5lbGVtZW50QXJyYXlCdWZmZXJCaW5kaW5nKTtcblxuICAgIC8vIFJlc3RvcmUgY3VycmVudCBwcm9ncmFtXG4gICAgZ2wudXNlUHJvZ3JhbSh3ZWJHTFN0YXRlcy5jdXJyZW50UHJvZ3JhbSk7XG4gIH1cblxuICBnZXRDdXJyZW50V2ViR0xTdGF0ZXMoKTogV2ViR0xTdGF0ZXMge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICAvLyBFbmFibGVkIHN0YXRlc1xuICAgIGNvbnN0IGRlcHRoVGVzdCA9IGdsLmlzRW5hYmxlZChnbC5ERVBUSF9URVNUKTtcbiAgICBjb25zdCBzdGVuY2lsVGVzdCA9IGdsLmlzRW5hYmxlZChnbC5TVEVOQ0lMX1RFU1QpO1xuICAgIGNvbnN0IGJsZW5kID0gZ2wuaXNFbmFibGVkKGdsLkJMRU5EKTtcbiAgICBjb25zdCBkaXRoZXIgPSBnbC5pc0VuYWJsZWQoZ2wuRElUSEVSKTtcbiAgICBjb25zdCBzY2lzc29yVGVzdCA9IGdsLmlzRW5hYmxlZChnbC5TQ0lTU09SX1RFU1QpO1xuICAgIGNvbnN0IHBvbHlnb25PZmZzZXRGaWxsID0gZ2wuaXNFbmFibGVkKGdsLlBPTFlHT05fT0ZGU0VUX0ZJTEwpO1xuICAgIGNvbnN0IHNhbXBsZUNvdmVyYWdlID0gZ2wuaXNFbmFibGVkKGdsLlNBTVBMRV9DT1ZFUkFHRSk7XG4gICAgY29uc3Qgc2FtcGxlQWxwaGFUb0NvdmVyYWdlID0gZ2wuaXNFbmFibGVkKGdsLlNBTVBMRV9BTFBIQV9UT19DT1ZFUkFHRSk7XG4gICAgY29uc3QgY3VsbEZhY2UgPSBnbC5pc0VuYWJsZWQoZ2wuQ1VMTF9GQUNFKTtcbiAgICBjb25zdCByYXN0ZXJpemVyRGlzY2FyZCA9IGdsLmlzRW5hYmxlZChnbC5SQVNURVJJWkVSX0RJU0NBUkQpO1xuXG4gICAgLy8gRGVwdGggc3RhdGVzXG4gICAgY29uc3QgZGVwdGhGdW5jID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkRFUFRIX0ZVTkMpIGFzIG51bWJlcjtcbiAgICBjb25zdCBkZXB0aFdyaXRlTWFzayA9IGdsLmdldFBhcmFtZXRlcihnbC5ERVBUSF9XUklURU1BU0spIGFzIGJvb2xlYW47XG4gICAgY29uc3QgZGVwdGhDbGVhclZhbHVlID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkRFUFRIX0NMRUFSX1ZBTFVFKSBhcyBudW1iZXI7XG4gICAgY29uc3QgZGVwdGhSYW5nZSA9IGdsLmdldFBhcmFtZXRlcihnbC5ERVBUSF9SQU5HRSkgYXMgRmxvYXQzMkFycmF5O1xuICAgIGNvbnN0IGRlcHRoUmFuZ2VUdXBsZTogW251bWJlciwgbnVtYmVyXSA9IFtkZXB0aFJhbmdlWzBdLCBkZXB0aFJhbmdlWzFdXTtcblxuICAgIC8vIFN0ZW5jaWwgc3RhdGVzXG4gICAgY29uc3Qgc3RlbmNpbEZ1bmMgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuU1RFTkNJTF9GVU5DKSBhcyBudW1iZXI7XG4gICAgY29uc3Qgc3RlbmNpbFZhbHVlTWFzayA9IGdsLmdldFBhcmFtZXRlcihnbC5TVEVOQ0lMX1ZBTFVFX01BU0spIGFzIG51bWJlcjtcbiAgICBjb25zdCBzdGVuY2lsUmVmID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlNURU5DSUxfUkVGKSBhcyBudW1iZXI7XG4gICAgY29uc3Qgc3RlbmNpbEJhY2tGdW5jID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlNURU5DSUxfQkFDS19GVU5DKSBhcyBudW1iZXI7XG4gICAgY29uc3Qgc3RlbmNpbEJhY2tWYWx1ZU1hc2sgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuU1RFTkNJTF9CQUNLX1ZBTFVFX01BU0spIGFzIG51bWJlcjtcbiAgICBjb25zdCBzdGVuY2lsQmFja1JlZiA9IGdsLmdldFBhcmFtZXRlcihnbC5TVEVOQ0lMX0JBQ0tfUkVGKSBhcyBudW1iZXI7XG4gICAgY29uc3Qgc3RlbmNpbEZhaWwgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuU1RFTkNJTF9GQUlMKSBhcyBudW1iZXI7XG4gICAgY29uc3Qgc3RlbmNpbFBhc3NEZXB0aEZhaWwgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuU1RFTkNJTF9QQVNTX0RFUFRIX0ZBSUwpIGFzIG51bWJlcjtcbiAgICBjb25zdCBzdGVuY2lsUGFzc0RlcHRoUGFzcyA9IGdsLmdldFBhcmFtZXRlcihnbC5TVEVOQ0lMX1BBU1NfREVQVEhfUEFTUykgYXMgbnVtYmVyO1xuICAgIGNvbnN0IHN0ZW5jaWxCYWNrRmFpbCA9IGdsLmdldFBhcmFtZXRlcihnbC5TVEVOQ0lMX0JBQ0tfRkFJTCkgYXMgbnVtYmVyO1xuICAgIGNvbnN0IHN0ZW5jaWxCYWNrUGFzc0RlcHRoRmFpbCA9IGdsLmdldFBhcmFtZXRlcihnbC5TVEVOQ0lMX0JBQ0tfUEFTU19ERVBUSF9GQUlMKSBhcyBudW1iZXI7XG4gICAgY29uc3Qgc3RlbmNpbEJhY2tQYXNzRGVwdGhQYXNzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlNURU5DSUxfQkFDS19QQVNTX0RFUFRIX1BBU1MpIGFzIG51bWJlcjtcbiAgICBjb25zdCBzdGVuY2lsV3JpdGVNYXNrID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlNURU5DSUxfV1JJVEVNQVNLKSBhcyBudW1iZXI7XG4gICAgY29uc3Qgc3RlbmNpbEJhY2tXcml0ZU1hc2sgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuU1RFTkNJTF9CQUNLX1dSSVRFTUFTSykgYXMgbnVtYmVyO1xuICAgIGNvbnN0IHN0ZW5jaWxDbGVhclZhbHVlID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlNURU5DSUxfQ0xFQVJfVkFMVUUpIGFzIG51bWJlcjtcblxuICAgIC8vIEJsZW5kIHN0YXRlc1xuICAgIGNvbnN0IGJsZW5kU3JjUmdiID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkJMRU5EX1NSQ19SR0IpIGFzIG51bWJlcjtcbiAgICBjb25zdCBibGVuZERzdFJnYiA9IGdsLmdldFBhcmFtZXRlcihnbC5CTEVORF9EU1RfUkdCKSBhcyBudW1iZXI7XG4gICAgY29uc3QgYmxlbmRTcmNBbHBoYSA9IGdsLmdldFBhcmFtZXRlcihnbC5CTEVORF9TUkNfQUxQSEEpIGFzIG51bWJlcjtcbiAgICBjb25zdCBibGVuZERzdEFscGhhID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkJMRU5EX0RTVF9BTFBIQSkgYXMgbnVtYmVyO1xuICAgIGNvbnN0IGJsZW5kRXF1YXRpb25SZ2IgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQkxFTkRfRVFVQVRJT05fUkdCKSBhcyBudW1iZXI7XG4gICAgY29uc3QgYmxlbmRFcXVhdGlvbkFscGhhID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkJMRU5EX0VRVUFUSU9OX0FMUEhBKSBhcyBudW1iZXI7XG4gICAgY29uc3QgYmxlbmRDb2xvciA9IGdsLmdldFBhcmFtZXRlcihnbC5CTEVORF9DT0xPUikgYXMgRmxvYXQzMkFycmF5O1xuICAgIGNvbnN0IGJsZW5kQ29sb3JUdXBsZTogW251bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlcl0gPSBbXG4gICAgICBibGVuZENvbG9yWzBdLFxuICAgICAgYmxlbmRDb2xvclsxXSxcbiAgICAgIGJsZW5kQ29sb3JbMl0sXG4gICAgICBibGVuZENvbG9yWzNdLFxuICAgIF07XG5cbiAgICAvLyBDb2xvciBzdGF0ZXNcbiAgICBjb25zdCBjb2xvckNsZWFyVmFsdWUgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQ09MT1JfQ0xFQVJfVkFMVUUpIGFzIEZsb2F0MzJBcnJheTtcbiAgICBjb25zdCBjb2xvckNsZWFyVmFsdWVUdXBsZTogW251bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlcl0gPSBbXG4gICAgICBjb2xvckNsZWFyVmFsdWVbMF0sXG4gICAgICBjb2xvckNsZWFyVmFsdWVbMV0sXG4gICAgICBjb2xvckNsZWFyVmFsdWVbMl0sXG4gICAgICBjb2xvckNsZWFyVmFsdWVbM10sXG4gICAgXTtcbiAgICBjb25zdCBjb2xvcldyaXRlTWFzayA9IGdsLmdldFBhcmFtZXRlcihnbC5DT0xPUl9XUklURU1BU0spIGFzIGJvb2xlYW5bXTtcbiAgICBjb25zdCBjb2xvcldyaXRlTWFza1R1cGxlOiBbYm9vbGVhbiwgYm9vbGVhbiwgYm9vbGVhbiwgYm9vbGVhbl0gPSBbXG4gICAgICBjb2xvcldyaXRlTWFza1swXSxcbiAgICAgIGNvbG9yV3JpdGVNYXNrWzFdLFxuICAgICAgY29sb3JXcml0ZU1hc2tbMl0sXG4gICAgICBjb2xvcldyaXRlTWFza1szXSxcbiAgICBdO1xuXG4gICAgLy8gQ3VsbCBzdGF0ZXNcbiAgICBjb25zdCBjdWxsRmFjZU1vZGUgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQ1VMTF9GQUNFX01PREUpIGFzIG51bWJlcjtcbiAgICBjb25zdCBmcm9udEZhY2UgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuRlJPTlRfRkFDRSkgYXMgbnVtYmVyO1xuXG4gICAgLy8gUG9seWdvbiBvZmZzZXQgc3RhdGVzXG4gICAgY29uc3QgcG9seWdvbk9mZnNldEZhY3RvciA9IGdsLmdldFBhcmFtZXRlcihnbC5QT0xZR09OX09GRlNFVF9GQUNUT1IpIGFzIG51bWJlcjtcbiAgICBjb25zdCBwb2x5Z29uT2Zmc2V0VW5pdHMgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuUE9MWUdPTl9PRkZTRVRfVU5JVFMpIGFzIG51bWJlcjtcblxuICAgIC8vIFNhbXBsZSBjb3ZlcmFnZSBzdGF0ZXNcbiAgICBjb25zdCBzYW1wbGVDb3ZlcmFnZVZhbHVlID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlNBTVBMRV9DT1ZFUkFHRV9WQUxVRSkgYXMgbnVtYmVyO1xuICAgIGNvbnN0IHNhbXBsZUNvdmVyYWdlSW52ZXJ0ID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlNBTVBMRV9DT1ZFUkFHRV9JTlZFUlQpIGFzIGJvb2xlYW47XG5cbiAgICAvLyBTY2lzc29yIHN0YXRlc1xuICAgIGNvbnN0IHNjaXNzb3JCb3ggPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuU0NJU1NPUl9CT1gpIGFzIEludDMyQXJyYXk7XG4gICAgY29uc3Qgc2Npc3NvckJveFR1cGxlOiBbbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyXSA9IFtcbiAgICAgIHNjaXNzb3JCb3hbMF0sXG4gICAgICBzY2lzc29yQm94WzFdLFxuICAgICAgc2Npc3NvckJveFsyXSxcbiAgICAgIHNjaXNzb3JCb3hbM10sXG4gICAgXTtcblxuICAgIC8vIFZpZXdwb3J0IHN0YXRlc1xuICAgIGNvbnN0IHZpZXdwb3J0ID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlZJRVdQT1JUKSBhcyBJbnQzMkFycmF5O1xuICAgIGNvbnN0IHZpZXdwb3J0VHVwbGU6IFtudW1iZXIsIG51bWJlciwgbnVtYmVyLCBudW1iZXJdID0gW3ZpZXdwb3J0WzBdLCB2aWV3cG9ydFsxXSwgdmlld3BvcnRbMl0sIHZpZXdwb3J0WzNdXTtcblxuICAgIC8vIExpbmUgd2lkdGhcbiAgICBjb25zdCBsaW5lV2lkdGggPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuTElORV9XSURUSCkgYXMgbnVtYmVyO1xuXG4gICAgLy8gQmluZGluZyBzdGF0ZXNcbiAgICAvLyBHZXQgdGV4dHVyZSBiaW5kaW5ncyBmb3IgYWxsIGF2YWlsYWJsZSB0ZXh0dXJlIHVuaXRzXG4gICAgY29uc3QgbWF4VGV4dHVyZVVuaXRzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9DT01CSU5FRF9URVhUVVJFX0lNQUdFX1VOSVRTKSBhcyBudW1iZXI7XG4gICAgY29uc3QgdGV4dHVyZUJpbmRpbmdzOiBBcnJheTx7XG4gICAgICB0ZXh0dXJlMkQ6IFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgICB0ZXh0dXJlQ3ViZU1hcDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICAgIHRleHR1cmUzRDogV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICAgIHRleHR1cmUyREFycmF5OiBXZWJHTFRleHR1cmUgfCBudWxsO1xuICAgICAgc2FtcGxlcjogV2ViR0xTYW1wbGVyIHwgbnVsbDtcbiAgICB9PiA9IFtdO1xuXG4gICAgY29uc3QgY3VycmVudEFjdGl2ZVRleHR1cmUgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQUNUSVZFX1RFWFRVUkUpIGFzIG51bWJlcjtcbiAgICBjb25zdCBhY3RpdmVUZXh0dXJlID0gY3VycmVudEFjdGl2ZVRleHR1cmU7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtYXhUZXh0dXJlVW5pdHM7IGkrKykge1xuICAgICAgZ2wuYWN0aXZlVGV4dHVyZShnbC5URVhUVVJFMCArIGkpO1xuICAgICAgY29uc3QgdGV4dHVyZTJEID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlRFWFRVUkVfQklORElOR18yRCkgYXMgV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICAgIGNvbnN0IHRleHR1cmVDdWJlTWFwID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlRFWFRVUkVfQklORElOR19DVUJFX01BUCkgYXMgV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICAgIGNvbnN0IHRleHR1cmUzRCA9IGdsLmdldFBhcmFtZXRlcihnbC5URVhUVVJFX0JJTkRJTkdfM0QpIGFzIFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgICBjb25zdCB0ZXh0dXJlMkRBcnJheSA9IGdsLmdldFBhcmFtZXRlcihnbC5URVhUVVJFX0JJTkRJTkdfMkRfQVJSQVkpIGFzIFdlYkdMVGV4dHVyZSB8IG51bGw7XG4gICAgICBjb25zdCBzYW1wbGVyID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlNBTVBMRVJfQklORElORykgYXMgV2ViR0xTYW1wbGVyIHwgbnVsbDtcblxuICAgICAgdGV4dHVyZUJpbmRpbmdzLnB1c2goe1xuICAgICAgICB0ZXh0dXJlMkQsXG4gICAgICAgIHRleHR1cmVDdWJlTWFwLFxuICAgICAgICB0ZXh0dXJlM0QsXG4gICAgICAgIHRleHR1cmUyREFycmF5LFxuICAgICAgICBzYW1wbGVyLFxuICAgICAgfSk7XG4gICAgfVxuICAgIC8vIFJlc3RvcmUgdGhlIG9yaWdpbmFsIGFjdGl2ZSB0ZXh0dXJlXG4gICAgZ2wuYWN0aXZlVGV4dHVyZShjdXJyZW50QWN0aXZlVGV4dHVyZSk7XG5cbiAgICBjb25zdCBhcnJheUJ1ZmZlckJpbmRpbmcgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQVJSQVlfQlVGRkVSX0JJTkRJTkcpIGFzIFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBjb25zdCBlbGVtZW50QXJyYXlCdWZmZXJCaW5kaW5nID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkVMRU1FTlRfQVJSQVlfQlVGRkVSX0JJTkRJTkcpIGFzIFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBjb25zdCB1bmlmb3JtQnVmZmVyQmluZGluZyA9IGdsLmdldFBhcmFtZXRlcihnbC5VTklGT1JNX0JVRkZFUl9CSU5ESU5HKSBhcyBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gICAgY29uc3QgdHJhbnNmb3JtRmVlZGJhY2tCaW5kaW5nID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlRSQU5TRk9STV9GRUVEQkFDS19CSU5ESU5HKSBhcyBXZWJHTFRyYW5zZm9ybUZlZWRiYWNrIHwgbnVsbDtcbiAgICBjb25zdCBjb3B5UmVhZEJ1ZmZlckJpbmRpbmcgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQ09QWV9SRUFEX0JVRkZFUl9CSU5ESU5HKSBhcyBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gICAgY29uc3QgY29weVdyaXRlQnVmZmVyQmluZGluZyA9IGdsLmdldFBhcmFtZXRlcihnbC5DT1BZX1dSSVRFX0JVRkZFUl9CSU5ESU5HKSBhcyBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gICAgY29uc3QgcGl4ZWxQYWNrQnVmZmVyQmluZGluZyA9IGdsLmdldFBhcmFtZXRlcihnbC5QSVhFTF9QQUNLX0JVRkZFUl9CSU5ESU5HKSBhcyBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gICAgY29uc3QgcGl4ZWxVbnBhY2tCdWZmZXJCaW5kaW5nID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlBJWEVMX1VOUEFDS19CVUZGRVJfQklORElORykgYXMgV2ViR0xCdWZmZXIgfCBudWxsO1xuICAgIGNvbnN0IHJlYWRGcmFtZWJ1ZmZlckJpbmRpbmcgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuUkVBRF9GUkFNRUJVRkZFUl9CSU5ESU5HKSBhcyBXZWJHTEZyYW1lYnVmZmVyIHwgbnVsbDtcbiAgICBjb25zdCBkcmF3RnJhbWVidWZmZXJCaW5kaW5nID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkRSQVdfRlJBTUVCVUZGRVJfQklORElORykgYXMgV2ViR0xGcmFtZWJ1ZmZlciB8IG51bGw7XG4gICAgY29uc3QgcmVuZGVyYnVmZmVyQmluZGluZyA9IGdsLmdldFBhcmFtZXRlcihnbC5SRU5ERVJCVUZGRVJfQklORElORykgYXMgV2ViR0xSZW5kZXJidWZmZXIgfCBudWxsO1xuICAgIGNvbnN0IHZlcnRleEFycmF5QmluZGluZyA9IGdsLmdldFBhcmFtZXRlcihnbC5WRVJURVhfQVJSQVlfQklORElORykgYXMgV2ViR0xWZXJ0ZXhBcnJheU9iamVjdCB8IG51bGw7XG4gICAgY29uc3QgY3VycmVudFByb2dyYW0gPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQ1VSUkVOVF9QUk9HUkFNKSBhcyBXZWJHTFByb2dyYW0gfCBudWxsO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIC8vIEVuYWJsZWQgc3RhdGVzXG4gICAgICBkZXB0aFRlc3QsXG4gICAgICBzdGVuY2lsVGVzdCxcbiAgICAgIGJsZW5kLFxuICAgICAgZGl0aGVyLFxuICAgICAgc2Npc3NvclRlc3QsXG4gICAgICBwb2x5Z29uT2Zmc2V0RmlsbCxcbiAgICAgIHNhbXBsZUNvdmVyYWdlLFxuICAgICAgc2FtcGxlQWxwaGFUb0NvdmVyYWdlLFxuICAgICAgY3VsbEZhY2UsXG4gICAgICByYXN0ZXJpemVyRGlzY2FyZCxcblxuICAgICAgLy8gRGVwdGggc3RhdGVzXG4gICAgICBkZXB0aEZ1bmMsXG4gICAgICBkZXB0aFdyaXRlTWFzayxcbiAgICAgIGRlcHRoQ2xlYXJWYWx1ZSxcbiAgICAgIGRlcHRoUmFuZ2U6IGRlcHRoUmFuZ2VUdXBsZSxcblxuICAgICAgLy8gU3RlbmNpbCBzdGF0ZXNcbiAgICAgIHN0ZW5jaWxGdW5jLFxuICAgICAgc3RlbmNpbFZhbHVlTWFzayxcbiAgICAgIHN0ZW5jaWxSZWYsXG4gICAgICBzdGVuY2lsQmFja0Z1bmMsXG4gICAgICBzdGVuY2lsQmFja1ZhbHVlTWFzayxcbiAgICAgIHN0ZW5jaWxCYWNrUmVmLFxuICAgICAgc3RlbmNpbEZhaWwsXG4gICAgICBzdGVuY2lsUGFzc0RlcHRoRmFpbCxcbiAgICAgIHN0ZW5jaWxQYXNzRGVwdGhQYXNzLFxuICAgICAgc3RlbmNpbEJhY2tGYWlsLFxuICAgICAgc3RlbmNpbEJhY2tQYXNzRGVwdGhGYWlsLFxuICAgICAgc3RlbmNpbEJhY2tQYXNzRGVwdGhQYXNzLFxuICAgICAgc3RlbmNpbFdyaXRlTWFzayxcbiAgICAgIHN0ZW5jaWxCYWNrV3JpdGVNYXNrLFxuICAgICAgc3RlbmNpbENsZWFyVmFsdWUsXG5cbiAgICAgIC8vIEJsZW5kIHN0YXRlc1xuICAgICAgYmxlbmRTcmNSZ2IsXG4gICAgICBibGVuZERzdFJnYixcbiAgICAgIGJsZW5kU3JjQWxwaGEsXG4gICAgICBibGVuZERzdEFscGhhLFxuICAgICAgYmxlbmRFcXVhdGlvblJnYixcbiAgICAgIGJsZW5kRXF1YXRpb25BbHBoYSxcbiAgICAgIGJsZW5kQ29sb3I6IGJsZW5kQ29sb3JUdXBsZSxcblxuICAgICAgLy8gQ29sb3Igc3RhdGVzXG4gICAgICBjb2xvckNsZWFyVmFsdWU6IGNvbG9yQ2xlYXJWYWx1ZVR1cGxlLFxuICAgICAgY29sb3JXcml0ZU1hc2s6IGNvbG9yV3JpdGVNYXNrVHVwbGUsXG5cbiAgICAgIC8vIEN1bGwgc3RhdGVzXG4gICAgICBjdWxsRmFjZU1vZGUsXG4gICAgICBmcm9udEZhY2UsXG5cbiAgICAgIC8vIFBvbHlnb24gb2Zmc2V0IHN0YXRlc1xuICAgICAgcG9seWdvbk9mZnNldEZhY3RvcixcbiAgICAgIHBvbHlnb25PZmZzZXRVbml0cyxcblxuICAgICAgLy8gU2FtcGxlIGNvdmVyYWdlIHN0YXRlc1xuICAgICAgc2FtcGxlQ292ZXJhZ2VWYWx1ZSxcbiAgICAgIHNhbXBsZUNvdmVyYWdlSW52ZXJ0LFxuXG4gICAgICAvLyBTY2lzc29yIHN0YXRlc1xuICAgICAgc2Npc3NvckJveDogc2Npc3NvckJveFR1cGxlLFxuXG4gICAgICAvLyBWaWV3cG9ydCBzdGF0ZXNcbiAgICAgIHZpZXdwb3J0OiB2aWV3cG9ydFR1cGxlLFxuXG4gICAgICAvLyBMaW5lIHdpZHRoXG4gICAgICBsaW5lV2lkdGgsXG5cbiAgICAgIC8vIEJpbmRpbmcgc3RhdGVzXG4gICAgICBhY3RpdmVUZXh0dXJlLFxuICAgICAgdGV4dHVyZUJpbmRpbmdzLFxuICAgICAgYXJyYXlCdWZmZXJCaW5kaW5nLFxuICAgICAgZWxlbWVudEFycmF5QnVmZmVyQmluZGluZyxcbiAgICAgIHVuaWZvcm1CdWZmZXJCaW5kaW5nLFxuICAgICAgdHJhbnNmb3JtRmVlZGJhY2tCaW5kaW5nLFxuICAgICAgY29weVJlYWRCdWZmZXJCaW5kaW5nLFxuICAgICAgY29weVdyaXRlQnVmZmVyQmluZGluZyxcbiAgICAgIHBpeGVsUGFja0J1ZmZlckJpbmRpbmcsXG4gICAgICBwaXhlbFVucGFja0J1ZmZlckJpbmRpbmcsXG4gICAgICByZWFkRnJhbWVidWZmZXJCaW5kaW5nLFxuICAgICAgZHJhd0ZyYW1lYnVmZmVyQmluZGluZyxcbiAgICAgIHJlbmRlcmJ1ZmZlckJpbmRpbmcsXG4gICAgICB2ZXJ0ZXhBcnJheUJpbmRpbmcsXG4gICAgICBjdXJyZW50UHJvZ3JhbSxcbiAgICB9O1xuICB9XG5cbiAgdW5iaW5kVGV4dHVyZVNhbXBsZXJzKCkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgY29uc3QgbWF4VGV4dHVyZVVuaXRzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9DT01CSU5FRF9URVhUVVJFX0lNQUdFX1VOSVRTKSBhcyBudW1iZXI7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtYXhUZXh0dXJlVW5pdHM7IGkrKykge1xuICAgICAgZ2wuYmluZFNhbXBsZXIoaSwgbnVsbCk7XG4gICAgfVxuICB9XG5cbiAgaXNTdXBwb3J0TXVsdGlWaWV3VlJSZW5kZXJpbmcoZW5naW5lOiBFbmdpbmUpOiBib29sZWFuIHtcbiAgICBpZiAoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRQcm9jZXNzQXBwcm9hY2ggPT09IFByb2Nlc3NBcHByb2FjaC5XZWJHTDIpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fZ2x3IS5pc011bHRpdmlldyhlbmdpbmUuY29uZmlnKTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgYmxpdFRvVGV4dHVyZTJkRnJvbVRleHR1cmUyZEFycmF5KFxuICAgIHNyY1RleHR1cmVVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgZHN0RmJvVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIGRzdFdpZHRoOiBudW1iZXIsXG4gICAgZHN0SGVpZ2h0OiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCBzcmNUZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHNyY1RleHR1cmVVaWQpIGFzIFdlYkdMVGV4dHVyZTtcbiAgICBjb25zdCBkc3RGYm8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UoZHN0RmJvVWlkKSBhcyBXZWJHTEZyYW1lYnVmZmVyO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5EUkFXX0ZSQU1FQlVGRkVSLCBkc3RGYm8pO1xuXG4gICAgY29uc3Qgd2ViU3RlcmVvVXRpbCA9IFdlYkdMU3RlcmVvVXRpbC5nZXRJbnN0YW5jZShnbCk7XG4gICAgd2ViU3RlcmVvVXRpbC5ibGl0KHNyY1RleHR1cmUsIDAsIDAsIDEsIDEsIGRzdFdpZHRoLCBkc3RIZWlnaHQpO1xuXG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkRSQVdfRlJBTUVCVUZGRVIsIG51bGwpO1xuICB9XG4gIGJsaXRUb1RleHR1cmUyZEZyb21UZXh0dXJlMmRBcnJheUZha2UoXG4gICAgc3JjVGV4dHVyZVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBkc3RGYm9VaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgZHN0V2lkdGg6IG51bWJlcixcbiAgICBkc3RIZWlnaHQ6IG51bWJlclxuICApIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHNyY1RleHR1cmUgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2Uoc3JjVGV4dHVyZVVpZCkgYXMgV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IGRzdEZibyA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShkc3RGYm9VaWQpIGFzIFdlYkdMRnJhbWVidWZmZXI7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkRSQVdfRlJBTUVCVUZGRVIsIGRzdEZibyk7XG5cbiAgICBjb25zdCB3ZWJTdGVyZW9VdGlsID0gV2ViR0xTdGVyZW9VdGlsLmdldEluc3RhbmNlKGdsKTtcbiAgICB3ZWJTdGVyZW9VdGlsLmJsaXRGYWtlKHNyY1RleHR1cmUsIDAsIDAsIDEsIDEsIGRzdFdpZHRoLCBkc3RIZWlnaHQpO1xuXG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkRSQVdfRlJBTUVCVUZGRVIsIG51bGwpO1xuICB9XG4gIGJsaXRUb1RleHR1cmUyZEZyb21UZXh0dXJlMmRBcnJheTIoXG4gICAgc3JjVGV4dHVyZVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBkc3RUZXh0dXJlVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIGRzdFdpZHRoOiBudW1iZXIsXG4gICAgZHN0SGVpZ2h0OiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCBzcmNUZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHNyY1RleHR1cmVVaWQpIGFzIFdlYkdMVGV4dHVyZTtcbiAgICBjb25zdCBkc3RUZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKGRzdFRleHR1cmVVaWQpIGFzIFdlYkdMVGV4dHVyZTtcbiAgICBjb25zdCB3ZWJTdGVyZW9VdGlsID0gV2ViR0xTdGVyZW9VdGlsLmdldEluc3RhbmNlKGdsKTtcbiAgICB3ZWJTdGVyZW9VdGlsLmJsaXQyKHNyY1RleHR1cmUsIGRzdFRleHR1cmUsIGRzdFdpZHRoLCBkc3RIZWlnaHQpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsT0FBTyxjQUFjO0FBRXJCLFNBQVMsNEJBQTJEO0FBRXBFLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsa0JBQXVDO0FBQ2hELFNBQVMsbUJBQXlDO0FBQ2xELFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsMEJBQTBCO0FBRW5DLFNBQVMscUJBQTZDO0FBQ3RELFNBQVMsd0JBQW1EO0FBQzVELFNBQVMsdUJBQWlEO0FBRzFELFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsZUFBZTtBQUV4QixTQUFTLGdCQUFnQjtBQUN6QixTQUFTLFVBQVU7QUFDbkIsU0FBUyxjQUFjO0FBQ3ZCLFNBQVMsZ0JBQWdCO0FBQ3pCO0FBQUEsRUFDRTtBQUFBLE9BSUs7QUFRUCxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLGtDQUFrQztBQUMzQyxTQUFTLGVBQWU7QUFjeEIsU0FBUyxxQkFBcUI7QUFDOUIsT0FBTywwQkFBMEI7QUFDakMsU0FBUyx3QkFBd0I7QUFFakMsU0FBUywyQkFBMkI7QUFFcEMsU0FBUywyQkFBMkI7QUFFcEMsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyx1QkFBdUI7QUFvSXpCLElBQU0sMEJBQU4sTUFBTSxpQ0FBZ0Msd0JBQTREO0FBQUEsRUFrQi9GLGNBQWM7QUFDcEIsVUFBTTtBQWxCUixTQUFRQSxLQUFvRCxvQkFBSSxJQUFJO0FBT3BFLFNBQVFDLEtBQTRCLHdCQUF3QjtBQUM1RCxTQUFRQyxLQUE0RCxvQkFBSSxJQUFJO0FBQzVFLFNBQVFDLEtBQXFELHdCQUF3QjtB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SyxZQUFZLEdBQUcsR0FBRyxHQUFHLEdBQUcsVUFBVSxTQUFTO0FBRTlELE9BQUcsZ0JBQWdCLEdBQUcsa0JBQWtCLElBQUk7QUFBQSxFQUM5QztBQUFBLEVBQ0Esc0NBQ0UsZUFDQSxXQUNBLFVBQ0EsV0FDQTtBQUNBLFVBQU0sS0FBSyxLQUFLQSxHQUFPLHNCQUFzQjtBQUM3QyxVQUFNLGFBQWEsS0FBSyxpQkFBaUIsYUFBYTtBQUN0RCxVQUFNLFNBQVMsS0FBSyxpQkFBaUIsU0FBUztBQUM5QyxPQUFHLGdCQUFnQixHQUFHLGtCQUFrQixNQUFNO0FBRTlDLFVBQU0sZ0JBQWdCLGdCQUFnQixZQUFZLEVBQUU7QUFDcEQsa0JBQWMsU0FBUyxZQUFZLEdBQUcsR0FBRyxHQUFHLEdBQUcsVUFBVSxTQUFTO0FBRWxFLE9BQUcsZ0JBQWdCLEdBQUcsa0JBQWtCLElBQUk7QUFBQSxFQUM5QztBQUFBLEVBQ0EsbUNBQ0UsZUFDQSxlQUNBLFVBQ0EsV0FDQTtBQUNBLFVBQU0sS0FBSyxLQUFLQSxHQUFPLHNCQUFzQjtBQUM3QyxVQUFNLGFBQWEsS0FBSyxpQkFBaUIsYUFBYTtBQUN0RCxVQUFNLGFBQWEsS0FBSyxpQkFBaUIsYUFBYTtBQUN0RCxVQUFNLGdCQUFnQixnQkFBZ0IsWUFBWSxFQUFFO0FBQ3BELGtCQUFjLE1BQU0sWUFBWSxZQUFZLFVBQVUsU0FBUztBQUFBLEVBQ2pFO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fd2ViZ2xDb250ZXh0cyIsICJfX3Jlc291cmNlQ291bnRlciIsICJfX3dlYmdsUmVzb3VyY2VzIiwgIl9fc2FtcGxlckNsYW1wVG9FZGdlTGluZWFyVWlkIiwgIl9fc2FtcGxlckNsYW1wVG9FZGdlTmVhcmVzdFVpZCIsICJfX3NhbXBsZXJSZXBlYXROZWFyZXN0VWlkIiwgIl9fc2FtcGxlclJlcGVhdExpbmVhclVpZCIsICJfX3NhbXBsZXJTaGFkb3dVaWQiLCAiX19zYW1wbGVyUmVwZWF0VHJpTGluZWFyVWlkIiwgIl9fc2FtcGxlclJlcGVhdEFuaXNvdHJvcHlMaW5lYXJVaWQiLCAiX19tdWx0aURyYXdSZXBvc2l0b3J5IiwgIl9faW5zdGFuY2VTaWRUYWJsZSIsICJfX2dsdyIsICJfX3JlZ2lzdGVyUmVzb3VyY2UiLCAiX19jaGVja1NoYWRlckNvbXBpbGVTdGF0dXMiLCAiX19jaGVja1NoYWRlclByb2dyYW1MaW5rU3RhdHVzIiwgIl9fU1BFQ1RPUl9yZWJ1aWxkUHJvZ3JhbSIsICJfX2dlbmVyYXRlTWlwbWFwc0FuZFVuYmluZCIsICJfX2F0dGFjaERlcHRoT3JTdGVuY2lsQnVmZmVyVG9GcmFtZUJ1ZmZlck9iamVjdCIsICJnbCIsICJpbWFnZXMiLCAiX19kZWNvZGVSZ2I5RTVQbmdUb05hdGl2ZSIsICJfX2NyZWF0ZUR1bW15VGV4dHVyZUlubmVyIiwgIl9fcmVhZEN1YmVUZXh0dXJlV2l0aFNoYWRlciIsICJfX2dldENhbnZhc0NvbnRleHRBdHRyaWJ1dGVzIiwgIl9fY2FudmFzQ29udGV4dEF0dHJpYnV0ZXMiLCAiX19jYW52YXNDb250ZXh0QXR0cmlidXRlc093bmVyIiwgIl9fY2hhbmdlZFByb2dyYW0iXQp9Cg==
