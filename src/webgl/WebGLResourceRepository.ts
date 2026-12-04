import type { Config } from '../foundation/core/Config';
import type { ComponentTypeEnum } from '../foundation/definitions/ComponentType';
import type { CompressionTextureTypeEnum } from '../foundation/definitions/CompressionTextureType';
import type { HdriFormatEnum } from '../foundation/definitions/HdriFormat';
import type { PixelFormatEnum } from '../foundation/definitions/PixelFormat';
import { ProcessApproach } from '../foundation/definitions/ProcessApproach';
import type { ShaderSemanticsInfo } from '../foundation/definitions/ShaderSemanticsInfo';
import type { TextureFormatEnum } from '../foundation/definitions/TextureFormat';
import type { TextureParameterEnum } from '../foundation/definitions/TextureParameter';
import { VertexAttribute, type VertexAttributeEnum } from '../foundation/definitions/VertexAttribute';
import type { Primitive } from '../foundation/geometry/Primitive';
import type { Material } from '../foundation/materials/core/Material';
import { Vector4 } from '../foundation/math/Vector4';
import type { Accessor } from '../foundation/memory/Accessor';
import { Is } from '../foundation/misc/Is';
import { Logger } from '../foundation/misc/Logger';
import { MiscUtil } from '../foundation/misc/MiscUtil';
import {
  CGAPIResourceRepository,
  type DirectTextureData,
  type ICGAPIResourceRepository,
  type ImageBitmapData,
  type TextureData,
  type VertexHandles,
} from '../foundation/renderer/CGAPIResourceRepository';
import type { FrameBuffer } from '../foundation/renderer/FrameBuffer';
import type { RenderPass } from '../foundation/renderer/RenderPass';
import type { Engine } from '../foundation/system/Engine.js';
import type { AbstractTexture } from '../foundation/textures/AbstractTexture';
import type { IRenderable } from '../foundation/textures/IRenderable';
import type { Sampler } from '../foundation/textures/Sampler';
import type { BasisFile } from '../types/BasisTexture';
import type {
  ArrayType,
  Byte,
  CGAPIResourceHandle,
  Count,
  Index,
  Offset,
  Size,
  TypedArray,
  WebGLResourceHandle,
  WebGPUResourceHandle,
} from '../types/CommonTypes';
import getRenderingStrategy from './getRenderingStrategy';
import { InstanceSidTable } from './InstanceSidTable';
import type { MultiDrawGroup } from './MultiDraw';
import { MultiDrawRepository } from './MultiDrawRepository';
import { readColorAttachmentAsRgba8, withReadFramebuffer } from './readColorAttachmentAsRgba8';
import type { AttributeNames } from './types';
import { WebGLContextWrapper } from './WebGLContextWrapper';
import { WebGLCubeTextures } from './WebGLCubeTextures';
import type { RnWebGLProgram } from './WebGLExtendedTypes';
import { WebGLFramebuffers } from './WebGLFramebuffers';
import { WebGLStereoUtil } from './WebGLStereoUtil';
import { WebGLTextures } from './WebGLTextures';
import { WebGLUniforms } from './WebGLUniforms';
import { WebGLVertexBuffers } from './WebGLVertexBuffers';

// Defined with the backend-neutral repository interface; re-exported for compatibility.
export type { TextureData, VertexHandles } from '../foundation/renderer/CGAPIResourceRepository';

export type WebGLStates = {
  // Enabled states (gl.isEnabled)
  depthTest: boolean;
  stencilTest: boolean;
  blend: boolean;
  dither: boolean;
  scissorTest: boolean;
  polygonOffsetFill: boolean;
  sampleCoverage: boolean;
  sampleAlphaToCoverage: boolean;
  cullFace: boolean;
  rasterizerDiscard: boolean;

  // Depth states
  depthFunc: number;
  depthWriteMask: boolean;
  depthClearValue: number;
  depthRange: [number, number];

  // Stencil states
  stencilFunc: number;
  stencilValueMask: number;
  stencilRef: number;
  stencilBackFunc: number;
  stencilBackValueMask: number;
  stencilBackRef: number;
  stencilFail: number;
  stencilPassDepthFail: number;
  stencilPassDepthPass: number;
  stencilBackFail: number;
  stencilBackPassDepthFail: number;
  stencilBackPassDepthPass: number;
  stencilWriteMask: number;
  stencilBackWriteMask: number;
  stencilClearValue: number;

  // Blend states
  blendSrcRgb: number;
  blendDstRgb: number;
  blendSrcAlpha: number;
  blendDstAlpha: number;
  blendEquationRgb: number;
  blendEquationAlpha: number;
  blendColor: [number, number, number, number];

  // Color states
  colorClearValue: [number, number, number, number];
  colorWriteMask: [boolean, boolean, boolean, boolean];

  // Cull states
  cullFaceMode: number;
  frontFace: number;

  // Polygon offset states
  polygonOffsetFactor: number;
  polygonOffsetUnits: number;

  // Sample coverage states
  sampleCoverageValue: number;
  sampleCoverageInvert: boolean;

  // Scissor states
  scissorBox: [number, number, number, number];

  // Viewport states
  viewport: [number, number, number, number];

  // Line width
  lineWidth: number;

  // Binding states
  activeTexture: number;
  textureBindings: Array<{
    texture2D: WebGLTexture | null;
    textureCubeMap: WebGLTexture | null;
    texture3D: WebGLTexture | null;
    texture2DArray: WebGLTexture | null;
    sampler: WebGLSampler | null;
  }>;
  arrayBufferBinding: WebGLBuffer | null;
  elementArrayBufferBinding: WebGLBuffer | null;
  uniformBufferBinding: WebGLBuffer | null;
  transformFeedbackBinding: WebGLTransformFeedback | null;
  copyReadBufferBinding: WebGLBuffer | null;
  copyWriteBufferBinding: WebGLBuffer | null;
  pixelPackBufferBinding: WebGLBuffer | null;
  pixelUnpackBufferBinding: WebGLBuffer | null;
  readFramebufferBinding: WebGLFramebuffer | null;
  drawFramebufferBinding: WebGLFramebuffer | null;
  renderbufferBinding: WebGLRenderbuffer | null;
  vertexArrayBinding: WebGLVertexArrayObject | null;
  currentProgram: WebGLProgram | null;
};

export type WebGLResource =
  | WebGLBuffer
  | WebGLFramebuffer
  | WebGLProgram
  | WebGLRenderbuffer
  | WebGLTexture
  | WebGLTransformFeedback
  | WebGLSampler
  | WebGLVertexArrayObject;

/**
 * A comprehensive repository for managing WebGL resources including buffers, textures, shaders, and framebuffers.
 * This class provides a centralized interface for creating, managing, and disposing of WebGL resources
 * while maintaining resource handles for efficient memory management.
 *
 * @example
 * ```typescript
 * const repository = WebGLResourceRepository.getInstance();
 * const textureHandle = repository.createTextureFromImageBitmapData(imageData, options);
 * ```
 */
export class WebGLResourceRepository extends CGAPIResourceRepository implements ICGAPIResourceRepository {
  private __webglContexts: Map<string, WebGLContextWrapper> = new Map();
  private __glw?: WebGLContextWrapper;
  private __instanceSidTable?: InstanceSidTable;
  private __multiDrawRepository?: MultiDrawRepository;
  /** See __getCanvasContextAttributes(). */
  private __canvasContextAttributes?: { depth: boolean; stencil: boolean };
  private __canvasContextAttributesOwner?: WebGLContextWrapper;
  private __resourceCounter: number = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __webglResources: Map<WebGLResourceHandle, WebGLResource> = new Map();
  private __uniforms = new WebGLUniforms(this);
  private __framebuffers = new WebGLFramebuffers({
    getContextWrapper: () => this.__glw,
    registerResource: obj => this.__registerResource(obj),
    getWebGLResource: handle => this.getWebGLResource(handle),
    deleteWebGLResource: handle => this.__webglResources.delete(handle),
  });
  private __vertexBuffers = new WebGLVertexBuffers({
    getContextWrapper: () => this.__glw,
    registerResource: obj => this.__registerResource(obj),
    getWebGLResource: handle => this.getWebGLResource(handle),
    deleteWebGLResource: handle => this.__webglResources.delete(handle),
  });
  private __textures = new WebGLTextures({
    getContextWrapper: () => this.__glw,
    registerResource: obj => this.__registerResource(obj),
    getWebGLResource: handle => this.getWebGLResource(handle),
    deleteWebGLResource: handle => this.__webglResources.delete(handle),
  });
  private __cubeTextures = new WebGLCubeTextures({
    getContextWrapper: () => this.__glw,
    registerResource: obj => this.__registerResource(obj),
    getWebGLResource: handle => this.getWebGLResource(handle),
  });

  private constructor() {
    super();
  }

  /**
   * Gets the singleton instance of WebGLResourceRepository.
   *
   * @returns The singleton instance of WebGLResourceRepository
   */
  static init(): WebGLResourceRepository {
    return new WebGLResourceRepository();
  }

  /**
   * Adds an existing WebGL2 context to the repository.
   *
   * @param config - The configuration for the WebGL context
   * @param gl - The WebGL2 rendering context to add
   * @param canvas - The HTML canvas element associated with the context
   * @param asCurrent - Whether to set this context as the current active context
   */
  addWebGLContext(config: Config, gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, asCurrent: boolean) {
    const glw = new WebGLContextWrapper(config, gl, canvas);
    this.__webglContexts.set('default', glw);
    if (asCurrent) {
      this.__multiDrawRepository?.invalidateAll();
      this.__multiDrawRepository = undefined;
      this.__instanceSidTable = undefined;
      this.__glw = glw;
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
  generateWebGLContext(
    config: Config,
    canvas: HTMLCanvasElement,
    asCurrent: boolean,
    webglOption?: WebGLContextAttributes
  ) {
    const gl = canvas.getContext('webgl2', webglOption) as WebGL2RenderingContext;
    this.addWebGLContext(config, gl, canvas, asCurrent);

    return gl;
  }

  /**
   * Gets the current WebGL context wrapper.
   *
   * @returns The current WebGLContextWrapper instance or undefined if none is set
   */
  get currentWebGLContextWrapper() {
    return this.__glw;
  }

  /**
   * Gets the engine-wide instance SID table used by multi-draw rendering.
   * The table is created lazily for the current WebGL context.
   */
  get instanceSidTable(): InstanceSidTable {
    if (this.__instanceSidTable == null) {
      if (this.__glw == null) {
        throw new Error('No WebGL context is available for the instance SID table.');
      }
      this.__instanceSidTable = new InstanceSidTable(this.__glw);
    }
    return this.__instanceSidTable;
  }

  /**
   * Whether this context can use the instance SID path used by multi-draw rendering.
   * The instance tables live in the data texture (unit 0), so WebGL2 plus the
   * WEBGL_multi_draw extension are the only requirements.
   */
  get isInstanceSidTextureCapable(): boolean {
    // The `=== true` comparison keeps the return type boolean (an optional chain alone
    // yields boolean | undefined, which strict null checks reject) while still using the
    // optional chain that the lint rule requires.
    return this.__glw?.isWebGL2 === true && this.__glw.webgl2ExtMD != null;
  }

  /**
   * Gets the engine-wide multi-draw group repository, creating it lazily.
   * @param engine - The engine that owns the WebGL context
   */
  getMultiDrawRepository(engine: Engine): MultiDrawRepository {
    if (this.__multiDrawRepository == null) {
      this.__multiDrawRepository = new MultiDrawRepository(engine);
    }
    return this.__multiDrawRepository;
  }

  /**
   * Generates a unique resource handle for WebGL objects.
   *
   * @returns A unique WebGL resource handle
   */
  private getResourceNumber(): WebGLResourceHandle {
    return ++this.__resourceCounter;
  }

  /**
   * Registers a WebGL object and assigns it a unique handle.
   *
   * @param obj - The WebGL object to register
   * @returns The assigned resource handle
   */
  private __registerResource(obj: WebGLResource) {
    const handle = this.getResourceNumber();
    (obj as any)._resourceUid = handle;
    this.__webglResources.set(handle, obj);
    return handle;
  }

  /**
   * Retrieves a WebGL resource by its handle.
   *
   * @param WebGLResourceHandle - The handle of the resource to retrieve
   * @returns The WebGL resource or null if not found
   */
  getWebGLResource(WebGLResourceHandle: WebGLResourceHandle): WebGLResource | null {
    const result = this.__webglResources.get(WebGLResourceHandle);
    return result ?? null;
  }

  /**
   * Creates an index buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing index data
   * @returns The handle of the created index buffer
   * @throws Error if no WebGL context is available
   */
  createIndexBuffer(accessor: Accessor) {
    return this.__vertexBuffers.createIndexBuffer(accessor);
  }

  /**
   * Updates an existing index buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new index data
   * @param resourceHandle - The handle of the index buffer to update
   * @throws Error if no WebGL context is available or IBO not found
   */
  updateIndexBuffer(accessor: Accessor, resourceHandle: number) {
    return this.__vertexBuffers.updateIndexBuffer(accessor, resourceHandle);
  }

  /**
   * Creates a vertex buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBuffer(accessor: Accessor) {
    return this.__vertexBuffers.createVertexBuffer(accessor);
  }

  /**
   * Creates a vertex buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBufferFromTypedArray(typedArray: TypedArray) {
    return this.__vertexBuffers.createVertexBufferFromTypedArray(typedArray);
  }

  /**
   * Creates an index buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing index data
   * @returns The handle of the created index buffer
   */
  createIndexBufferFromTypedArray(typedArray: TypedArray) {
    return this.__vertexBuffers.createIndexBufferFromTypedArray(typedArray);
  }

  /**
   * Updates an existing vertex buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new vertex data
   * @param resourceHandle - The handle of the vertex buffer to update
   * @throws Error if no WebGL context is available or VBO not found
   */
  updateVertexBuffer(accessor: Accessor, resourceHandle: number) {
    return this.__vertexBuffers.updateVertexBuffer(accessor, resourceHandle);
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
  updateVertexBufferWithTypedArray(resourceHandle: WebGLResourceHandle, typedArray: TypedArray) {
    return this.__vertexBuffers.updateVertexBufferWithTypedArray(resourceHandle, typedArray);
  }

  /**
   * Creates a new vertex array object (VAO).
   *
   * @returns The handle of the created VAO or undefined if creation failed
   * @throws Error if no WebGL context is available
   */
  createVertexArray() {
    return this.__vertexBuffers.createVertexArray();
  }

  /**
   * Binds a 2D texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the texture to bind
   */
  bindTexture2D(textureSlotIndex: Index, textureUid: CGAPIResourceHandle) {
    // const texture = this.getWebGLResource(textureUid) as WebGLTexture;
    const texture = this.__webglResources.get(textureUid) as WebGLTexture;
    this.__glw!.bindTexture2D(textureSlotIndex, texture);
  }

  /**
   * Binds a texture sampler to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param samplerUid - The handle of the sampler to bind, or -1 to unbind
   */
  bindTextureSampler(textureSlotIndex: Index, samplerUid: CGAPIResourceHandle) {
    if (samplerUid === -1) {
      this.__glw!.bindTextureSampler(textureSlotIndex, null as any);
    } else {
      const sampler = this.getWebGLResource(samplerUid) as WebGLSampler;
      this.__glw!.bindTextureSampler(textureSlotIndex, sampler);
    }
  }

  /**
   * Binds a cube texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the cube texture to bind
   */
  bindTextureCube(textureSlotIndex: Index, textureUid: CGAPIResourceHandle) {
    const texture = this.getWebGLResource(textureUid) as WebGLTexture;
    this.__glw!.bindTextureCube(textureSlotIndex, texture);
  }

  /**
   * Binds a 2D texture array to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the 2D texture array to bind
   */
  bindTexture2DArray(textureSlotIndex: Index, textureUid: CGAPIResourceHandle) {
    const texture = this.getWebGLResource(textureUid) as WebGLTexture;
    this.__glw!.bindTexture2DArray(textureSlotIndex, texture);
  }

  /**
   * Creates vertex buffers and index buffers for a primitive and returns handles for them.
   * This method processes all vertex attributes of the primitive and creates corresponding VBOs.
   *
   * @param primitive - The primitive object containing vertex and index data
   * @returns VertexHandles object containing all created buffer handles and metadata
   */
  createVertexBufferAndIndexBuffer(primitive: Primitive): VertexHandles {
    return this.__vertexBuffers.createVertexBufferAndIndexBuffer(primitive);
  }

  /**
   * Updates existing vertex buffers and index buffers with new data from a primitive.
   *
   * @param primitive - The primitive object containing updated vertex and index data
   * @param vertexHandles - The handles of the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive: Primitive, vertexHandles: VertexHandles) {
    return this.__vertexBuffers.updateVertexBufferAndIndexBuffer(primitive, vertexHandles);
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
    onError,
  }: {
    config: Config;
    engine: Engine;
    material: Material;
    primitive: Primitive;
    vertexShaderStr: string;
    fragmentShaderStr: string;
    attributeNames: AttributeNames;
    attributeSemantics: VertexAttributeEnum[];
    onError?: (message: string) => void;
  }): WebGPUResourceHandle {
    const gl = this.__glw!.getRawContext();

    if (gl == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }
    const isDebugMode = config.cgApiDebugConsoleOutput;

    const vertexShader = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vertexShader, vertexShaderStr);
    gl.compileShader(vertexShader);
    if (isDebugMode) {
      const result = this.__checkShaderCompileStatus(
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

    const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fragmentShader, fragmentShaderStr);
    gl.compileShader(fragmentShader);
    if (isDebugMode) {
      this.__checkShaderCompileStatus(engine, material.materialTypeName, fragmentShader, fragmentShaderStr, onError);
    }

    const shaderProgram = gl.createProgram()! as RnWebGLProgram;
    shaderProgram._engine = engine;
    shaderProgram._gl = gl;
    shaderProgram._materialTypeName = material.materialTypeName;
    if (isDebugMode) {
      shaderProgram._vertexShaderStr = vertexShaderStr;
      shaderProgram._fragmentShaderStr = fragmentShaderStr;
    }
    shaderProgram._shaderSemanticsInfoMap = new Map();
    shaderProgram._material = new WeakRef(material);
    shaderProgram._primitive = new WeakRef(primitive);

    gl.attachShader(shaderProgram, vertexShader);
    gl.attachShader(shaderProgram, fragmentShader);

    const maxVertexAttribs = gl.getParameter(gl.MAX_VERTEX_ATTRIBS) as number;
    const bindAttribLocation = (index: number, name: string) => {
      // Skipping invalid slots avoids INVALID_VALUE on contexts whose MAX_VERTEX_ATTRIBS is
      // smaller than the engine's fixed slots (e.g. WebGL1 or custom contexts).
      if (index >= 0 && index < maxVertexAttribs) {
        gl.bindAttribLocation(shaderProgram, index, name);
      }
    };
    attributeNames.forEach((attributeName: string, i: number) => {
      bindAttribLocation(attributeSemantics[i].getAttributeSlot(), attributeName);
    });
    // The instance attribute is not part of the primitive's attributes, so bind it explicitly.
    // Only one of the two names exists in a given shader; binding an absent name is a no-op.
    bindAttribLocation(VertexAttribute.Instance.getAttributeSlot(), 'a_instanceBase');
    bindAttribLocation(VertexAttribute.Instance.getAttributeSlot(), 'a_instanceIds');
    // Per-vertex materialSID used by cross-material multi-draw batching.
    bindAttribLocation(VertexAttribute.MaterialSid.getAttributeSlot(), 'a_materialSid');

    gl.linkProgram(shaderProgram);

    if (isDebugMode) {
      const result = this.__checkShaderProgramLinkStatus(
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

    shaderProgram.__SPECTOR_rebuildProgram = this.rebuildProgramBySpector.bind(shaderProgram);

    const resourceHandle = this.__registerResource(shaderProgram);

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
  private __checkShaderCompileStatus(
    engine: Engine,
    materialTypeName: string,
    shader: WebGLShader,
    shaderText: string,
    onError?: (message: string) => void
  ): boolean {
    const glw = this.__glw!;
    const gl = glw!.getRawContext();
    if (Is.false(gl.getShaderParameter(shader, gl.COMPILE_STATUS)) && Is.false(gl.isContextLost())) {
      engine.logger.info(`MaterialTypeName: ${materialTypeName}`);
      const lineNumberedShaderText = MiscUtil.addLineNumberToCode(shaderText);
      engine.logger.info(lineNumberedShaderText);
      const log = gl.getShaderInfoLog(shader);
      if (onError === undefined) {
        engine.logger.error(`An error occurred compiling the shaders:${log}`);
        return false;
      }
      onError(log!);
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
  private __checkShaderProgramLinkStatus(
    engine: Engine,
    materialTypeName: string,
    shaderProgram: WebGLProgram,
    vertexShaderText: string,
    fragmentShaderText: string
  ): boolean {
    const glw = this.__glw!;
    const gl = glw!.getRawContext();

    // If creating the shader program failed, alert
    if (Is.false(gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) && Is.false(gl.isContextLost())) {
      engine.logger.info(`MaterialTypeName: ${materialTypeName}`);
      engine.logger.info(MiscUtil.addLineNumberToCode('Vertex Shader:'));
      engine.logger.info(MiscUtil.addLineNumberToCode(vertexShaderText));
      engine.logger.info(MiscUtil.addLineNumberToCode('Fragment Shader:'));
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
  setupUniformLocations(
    config: Config,
    shaderProgramUid: WebGLResourceHandle,
    infoArray: ShaderSemanticsInfo[]
  ): WebGLProgram {
    return this.__uniforms.setupUniformLocations(config, shaderProgramUid, infoArray);
  }

  /**
   * Sets up basic uniform locations required for data texture operations.
   *
   * @param shaderProgramUid - The handle of the shader program to configure
   */
  setupBasicUniformLocations(shaderProgramUid: WebGLResourceHandle) {
    this.__uniforms.setupBasicUniformLocations(shaderProgramUid);
  }

  /**
   * Sets a uniform value for texture binding and binds the texture to the appropriate slot.
   *
   * @param shaderProgram_ - The shader program to set the uniform for
   * @param semanticStr - The semantic string identifying the uniform
   * @param value - The value array containing texture slot index and texture data
   */
  setUniform1iForTexture(shaderProgram_: WebGLProgram, semanticStr: string, value: any) {
    this.__uniforms.setUniform1iForTexture(shaderProgram_, semanticStr, value);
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
  setUniformValue(shaderProgram_: WebGLProgram, semanticStr: string, _firstTime: boolean, value: any) {
    return this.__uniforms.setUniformValue(shaderProgram_, semanticStr, _firstTime, value);
  }

  /**
   * Binds textures and samplers based on the composition type information.
   * This method handles different texture types including 2D, cube, and texture arrays.
   *
   * @param info - The shader semantics info containing composition type details
   * @param value - Array containing texture slot, texture object, and sampler
   */
  bindTexture(info: ShaderSemanticsInfo, value: [number, AbstractTexture, Sampler]) {
    this.__uniforms.bindTexture(info, value);
  }

  /**
   * Internal method for setting uniform values with proper WebGL calls based on data type.
   * This method handles the actual WebGL uniform* calls with appropriate type conversion.
   *
   * @see WebGLUniforms.setUniformValueInner
   * @returns True if the uniform was successfully set, false if location not found
   */
  setUniformValueInner(
    shaderProgram: WebGLProgram,
    semanticStr: string,
    info: ShaderSemanticsInfo,
    isMatrix: boolean,
    componentNumber: number,
    isVector: boolean,
    value: {
      x: number | ArrayType | boolean;
      y?: number | boolean;
      z?: number | boolean;
      w?: number | boolean;
    }
  ) {
    return this.__uniforms.setUniformValueInner(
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
  setVertexDataToPipeline(
    handles: {
      vaoHandle: WebGLResourceHandle;
      iboHandle?: WebGLResourceHandle;
      vboHandles: Array<WebGLResourceHandle>;
    },
    primitive: Primitive,
    instanceIDBufferUid: WebGLResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid
  ) {
    return this.__vertexBuffers.setVertexDataToPipeline(handles, primitive, instanceIDBufferUid);
  }

  /**
   * Configures a multi-draw group's VAO with the merged vertex buffers, the merged
   * uint32 index buffer, and the per-vertex instanceBase attribute (divisor 0).
   *
   * @param group - The multi-draw group whose vertexHandles/vertices are already created
   */
  setMultiDrawVertexDataToPipeline(
    group: MultiDrawGroup,
    vaoHandle: WebGLResourceHandle = group.vertexHandles?.vaoHandle ?? CGAPIResourceRepository.InvalidCGAPIResourceUid,
    useMaterialSidAttribute = true
  ): void {
    this.__vertexBuffers.setMultiDrawVertexDataToPipeline(group, vaoHandle, useMaterialSidAttribute);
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
    height,
  }: {
    levels: Index;
    internalFormat: TextureParameterEnum | PixelFormatEnum;
    width: Size;
    height: Size;
  }): WebGLResourceHandle {
    return this.__textures.createTexStorage2D({ levels, internalFormat, width, height });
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
    shadowCompareMode,
  }: {
    magFilter: TextureParameterEnum;
    minFilter: TextureParameterEnum;
    wrapS: TextureParameterEnum;
    wrapT: TextureParameterEnum;
    wrapR: TextureParameterEnum;
    anisotropy: boolean;
    shadowCompareMode: boolean;
  }) {
    return this.__textures.createTextureSampler({
      magFilter,
      minFilter,
      wrapS,
      wrapT,
      wrapR,
      anisotropy,
      shadowCompareMode,
    });
  }

  /**
   * Creates or returns an existing texture sampler with clamp-to-edge wrapping and linear filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the clamp-to-edge linear sampler
   */
  createOrGetTextureSamplerClampToEdgeLinear() {
    return this.__textures.createOrGetTextureSamplerClampToEdgeLinear();
  }

  /**
   * Creates or returns an existing texture sampler with repeat wrapping and nearest filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat nearest sampler
   */
  createOrGetTextureSamplerRepeatNearest() {
    return this.__textures.createOrGetTextureSamplerRepeatNearest();
  }

  /**
   * Creates or returns an existing texture sampler with repeat wrapping and trilinear filtering.
   * This method implements a singleton pattern for commonly used sampler configurations.
   *
   * @returns The handle of the repeat trilinear sampler
   */
  createOrGetTextureSamplerRepeatTriLinear() {
    return this.__textures.createOrGetTextureSamplerRepeatTriLinear();
  }

  /**
   * Creates or returns an existing texture sampler configured for shadow mapping.
   * This sampler uses nearest filtering and enables shadow comparison functionality.
   *
   * @returns The handle of the shadow sampler
   */
  createOrGetTextureSamplerShadow() {
    return this.__textures.createOrGetTextureSamplerShadow();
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
  async createTextureFromImageBitmapData(
    imageData: ImageBitmapData,
    {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
    }: {
      internalFormat: TextureFormatEnum;
      width: Size;
      height: Size;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
      generateMipmap: boolean;
    }
  ): Promise<WebGLResourceHandle> {
    return this.__textures.createTextureFromImageBitmapData(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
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
  async createTextureFromHTMLImageElement(
    imageData: HTMLImageElement,
    {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      width: Size;
      height: Size;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
      generateMipmap: boolean;
    }
  ): Promise<WebGLResourceHandle> {
    return this.__textures.createTextureFromHTMLImageElement(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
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
  createTextureArray(
    width: Size,
    height: Size,
    arrayLength: Size,
    mipLevelCount: Size,
    internalFormat: TextureFormatEnum,
    format: PixelFormatEnum,
    type: ComponentTypeEnum,
    imageData: TypedArray
  ): CGAPIResourceHandle {
    return this.__textures.createTextureArray(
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
    mipLevelCount,
  }: {
    format: TextureFormatEnum;
    width: Size;
    height: Size;
    mipLevelCount: Count;
  }): WebGLResourceHandle {
    return this.__textures.allocateTexture({ format, width, height, mipLevelCount });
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
    this.__textures.loadImageToMipLevelOfTexture2D({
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
  createTextureFromTypedArray(
    imageData: TypedArray,
    {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
    }: {
      internalFormat: TextureFormatEnum;
      width: Size;
      height: Size;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
      generateMipmap: boolean;
    }
  ): WebGLResourceHandle {
    return this.__textures.createTextureFromTypedArray(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap,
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
  async createCompressedTexture(
    textureDataArray: TextureData[],
    compressionTextureType: CompressionTextureTypeEnum
  ): Promise<WebGLResourceHandle> {
    return this.__textures.createCompressedTexture(textureDataArray, compressionTextureType);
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
  createCompressedTextureFromBasis(
    basisFile: BasisFile,
    {
      border,
    }: {
      border: Size;
    }
  ): WebGLResourceHandle {
    return this.__textures.createCompressedTextureFromBasis(basisFile, { border });
  }

  /**
   * Creates a new framebuffer object for off-screen rendering.
   * Framebuffers are used for render-to-texture operations and post-processing effects.
   *
   * @returns The handle of the created framebuffer object
   */
  createFrameBufferObject() {
    return this.__framebuffers.createFrameBufferObject();
  }

  /**
   * Attaches a color buffer (texture or renderbuffer) to a framebuffer object.
   * This method supports both regular textures and multiview VR textures.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param attachmentIndex - The color attachment index (0-based)
   * @param renderable - The texture or renderbuffer to attach
   */
  attachColorBufferToFrameBufferObject(framebuffer: FrameBuffer, attachmentIndex: Index, renderable: IRenderable) {
    this.__framebuffers.attachColorBufferToFrameBufferObject(framebuffer, attachmentIndex, renderable);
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
  attachColorBufferLayerToFrameBufferObject(
    framebuffer: FrameBuffer,
    attachmentIndex: Index,
    renderable: IRenderable,
    layerIndex: Index,
    mipLevel: Index
  ) {
    this.__framebuffers.attachColorBufferLayerToFrameBufferObject(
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
  attachColorBufferCubeToFrameBufferObject(
    framebuffer: FrameBuffer,
    attachmentIndex: Index,
    faceIndex: Index,
    mipLevel: Index,
    renderable: IRenderable
  ) {
    this.__framebuffers.attachColorBufferCubeToFrameBufferObject(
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
  attachDepthBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable) {
    this.__framebuffers.attachDepthBufferToFrameBufferObject(framebuffer, renderable);
  }

  /**
   * Attaches a stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The stencil texture or renderbuffer to attach
   */
  attachStencilBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable) {
    this.__framebuffers.attachStencilBufferToFrameBufferObject(framebuffer, renderable);
  }

  /**
   * Attaches a combined depth-stencil buffer to a framebuffer object.
   *
   * @param framebuffer - The framebuffer to attach to
   * @param renderable - The depth-stencil texture or renderbuffer to attach
   */
  attachDepthStencilBufferToFrameBufferObject(framebuffer: FrameBuffer, renderable: IRenderable) {
    this.__framebuffers.attachDepthStencilBufferToFrameBufferObject(framebuffer, renderable);
  }

  /**
   * create Renderbuffer
   */
  createRenderBuffer(
    width: Size,
    height: Size,
    internalFormat: TextureParameterEnum,
    isMSAA: boolean,
    sampleCountMSAA: Count
  ) {
    return this.__framebuffers.createRenderBuffer(width, height, internalFormat, isMSAA, sampleCountMSAA);
  }

  /**
   * set drawTargets
   * @param framebuffer
   */
  setDrawTargets(renderPass: RenderPass) {
    this.__framebuffers.setDrawTargets(renderPass);
  }

  /**
   * bind Framebuffer
   * @param framebuffer
   */
  bindFramebuffer(framebuffer?: FrameBuffer) {
    this.__framebuffers.bindFramebuffer(framebuffer);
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
    format,
  }: {
    width: Size;
    height: Size;
    mipLevelCount: Count;
    format: TextureParameterEnum;
  }) {
    return this.__textures.createRenderTargetTexture({ width, height, mipLevelCount, format });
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
    arrayLength,
  }: {
    width: Size;
    height: Size;
    internalFormat: TextureParameterEnum;
    arrayLength: Count;
  }): WebGLResourceHandle {
    return this.__textures.createRenderTargetTextureArray({ width, height, internalFormat, arrayLength });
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
    format,
  }: {
    width: Size;
    height: Size;
    mipLevelCount: Size;
    format: TextureParameterEnum;
  }) {
    return this.__textures.createRenderTargetTextureCube({ width, height, mipLevelCount, format });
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
    return this.__cubeTextures.createCubeTexture(engine, mipLevelCount, images, width, height);
  }

  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  createCubeTextureFromFiles(
    engine: Engine,
    baseUri: string,
    mipLevelCount: Count,
    isNamePosNeg: boolean,
    hdriFormat: HdriFormatEnum
  ) {
    return this.__cubeTextures.createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat);
  }

  createCubeTextureFromBasis(
    basisFile: BasisFile,
    options: Parameters<WebGLCubeTextures['createCubeTextureFromBasis']>[1]
  ) {
    return this.__cubeTextures.createCubeTextureFromBasis(basisFile, options);
  }

  setWebGLTextureDirectly(webGLTexture: WebGLTexture) {
    return this.__textures.setWebGLTextureDirectly(webGLTexture);
  }

  async createTextureFromDataUri(
    dataUri: string,
    {
      internalFormat,
      format,
      type,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
      generateMipmap: boolean;
    }
  ): Promise<WebGLResourceHandle> {
    return this.__textures.createTextureFromDataUri(dataUri, { internalFormat, format, type, generateMipmap });
  }

  updateTexture(
    textureUid: WebGLResourceHandle,
    textureData: DirectTextureData,
    {
      level,
      offsetX,
      offsetY,
      width,
      height,
      format,
      type,
    }: {
      level: Index;
      offsetX: Offset;
      offsetY: Offset;
      width: Size;
      height: Size;
      format: PixelFormatEnum;
      type: ComponentTypeEnum;
    }
  ) {
    this.__textures.updateTexture(textureUid, textureData, { level, offsetX, offsetY, width, height, format, type });
  }

  deleteFrameBufferObject(frameBufferObjectHandle: WebGLResourceHandle) {
    this.__framebuffers.deleteFrameBufferObject(frameBufferObjectHandle);
  }

  deleteRenderBuffer(renderBufferUid: WebGLResourceHandle) {
    this.__framebuffers.deleteRenderBuffer(renderBufferUid);
  }

  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureView2d(_textureHandle: WebGLResourceHandle): WebGLResourceHandle {
    return this.__textures.createTextureView2d(_textureHandle);
  }

  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureViewAsRenderTarget(_textureHandle: WebGLResourceHandle): WebGLResourceHandle {
    return this.__textures.createTextureViewAsRenderTarget(_textureHandle);
  }

  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the cube texture
   * @returns -1
   */
  createTextureViewCube(_textureHandle: WebGLResourceHandle): WebGLResourceHandle {
    return this.__textures.createTextureViewCube(_textureHandle);
  }

  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the array texture
   * @param _arrayLayerCount - Number of layers of the view
   * @returns -1
   */
  createTextureView2dArray(_textureHandle: WebGLResourceHandle, _arrayLayerCount: Count): WebGLResourceHandle {
    return this.__textures.createTextureView2dArray(_textureHandle, _arrayLayerCount);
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
  createTextureView2dArrayAsRenderTarget(
    _textureHandle: WebGLResourceHandle,
    _arrayIdx: Index,
    _mipLevel: Index
  ): WebGLResourceHandle {
    return this.__textures.createTextureView2dArrayAsRenderTarget(_textureHandle, _arrayIdx, _mipLevel);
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
  createCubeTextureViewAsRenderTarget(
    _textureHandle: WebGLResourceHandle,
    _faceIdx: Index,
    _mipLevel: Index
  ): WebGLResourceHandle {
    return this.__textures.createCubeTextureViewAsRenderTarget(_textureHandle, _faceIdx, _mipLevel);
  }

  deleteTexture(textureHandle: WebGLResourceHandle) {
    this.__textures.deleteTexture(textureHandle);
  }

  generateMipmaps2d(textureHandle: WebGLResourceHandle, width: number, height: number): void {
    this.__textures.generateMipmaps2d(textureHandle, width, height);
  }

  generateMipmapsCube(textureHandle: WebGLResourceHandle, _width: number, _height: number): void {
    this.__textures.generateMipmapsCube(textureHandle, _width, _height);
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
  async getTexturePixelData(
    _textureHandle: WebGLResourceHandle,
    width: number,
    height: number,
    frameBufferUid: WebGLResourceHandle,
    colorAttachmentIndex: number
  ): Promise<Uint8Array> {
    return this.__textures.getTexturePixelData(_textureHandle, width, height, frameBufferUid, colorAttachmentIndex);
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
  getCubeTexturePixelData(
    textureHandle: WebGLResourceHandle,
    width: number,
    height: number,
    faceIndex: number
  ): Promise<Uint8Array> {
    return this.__cubeTextures.getCubeTexturePixelData(textureHandle, width, height, faceIndex);
  }

  createUniformBufferWithBufferView(bufferView: TypedArray | DataView) {
    const gl = this.__glw!.getRawContextAsWebGL2();

    if (gl == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    const ubo = gl.createBuffer();
    const resourceHandle = this.__registerResource(ubo!);

    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferData(gl.UNIFORM_BUFFER, bufferView, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);

    return resourceHandle;
  }

  updateUniformBuffer(uboUid: WebGLResourceHandle, typedArray: TypedArray, offsetByte: Byte, arrayLength: Byte) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const ubo = this.getWebGLResource(uboUid) as WebGLBuffer;

    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, typedArray, offsetByte, arrayLength);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
  }

  deleteUniformBuffer(uboUid: WebGLResourceHandle) {
    const gl = this.__glw!.getRawContext();

    if (gl == null) {
      new Error('No WebGLRenderingContext set as Default.');
    }

    const ubo = this.getWebGLResource(uboUid)! as WebGLBuffer;
    this.__webglResources.delete(uboUid);

    gl.deleteBuffer(ubo);
  }

  setupUniformBufferDataArea(typedArray?: TypedArray) {
    const gl = this.__glw!.getRawContextAsWebGL2();

    if (gl == null) {
      new Error('No WebGLRenderingContext set as Default.');
    }

    const ubo = gl.createBuffer();
    const resourceHandle = this.__registerResource(ubo!);

    const maxConventionBlocks = this.__glw!.getMaxConventionUniformBlocks();
    const alignedMaxUniformBlockSize = this.__glw!.getAlignedMaxUniformBlockSize();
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

  setUniformBlockBindingForMorphOffsetsAndWeights(
    shaderProgramUid: WebGLResourceHandle,
    morphOffsetsUBOUid: WebGLResourceHandle,
    morphWeightsUBOUid: WebGLResourceHandle
  ) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const shaderProgram = this.getWebGLResource(shaderProgramUid)! as WebGLProgram;
    const morphOffsetsUBO = this.getWebGLResource(morphOffsetsUBOUid)! as WebGLBuffer;
    const morphWeightsUBO = this.getWebGLResource(morphWeightsUBOUid)! as WebGLBuffer;
    const blockOfOffsets = gl.getUniformBlockIndex(shaderProgram, 'UniformMorphOffsets');
    const blockOfWeights = gl.getUniformBlockIndex(shaderProgram, 'UniformMorphWeights');
    gl.uniformBlockBinding(shaderProgram, blockOfOffsets, 0);
    gl.uniformBlockBinding(shaderProgram, blockOfWeights, 1);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, morphOffsetsUBO);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, morphWeightsUBO);
  }

  setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(
    morphOffsetsUBOUid: WebGLResourceHandle,
    morphWeightsUBOUid: WebGLResourceHandle
  ) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const morphOffsetsUBO = this.getWebGLResource(morphOffsetsUBOUid)! as WebGLBuffer;
    const morphWeightsUBO = this.getWebGLResource(morphWeightsUBOUid)! as WebGLBuffer;
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, morphOffsetsUBO);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, morphWeightsUBO);
  }

  getGlslRenderTargetBeginString(renderTargetNumber: number) {
    let text = '';
    for (let i = 0; i < renderTargetNumber; i++) {
      text += `layout(location = ${i}) out vec4 rt${i};`;
    }

    return text;
  }

  getGlslDataUBODefinitionString(): string {
    let text = '';
    const maxConventionblocks = this.__glw!.getMaxConventionUniformBlocks();
    const alignedMaxUniformBlockSize = this.__glw!.getAlignedMaxUniformBlockSize();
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
    text += '}\n';

    return text;
  }

  getGlslDataUBOVec4SizeString(): string {
    const alignedMaxUniformBlockSize = this.__glw!.getAlignedMaxUniformBlockSize();
    return `const int dataUBOVec4Size = ${alignedMaxUniformBlockSize / 4 / 4};`;
  }

  createTransformFeedback() {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const transformFeedback = gl.createTransformFeedback();
    const resourceHandle = this.__registerResource(transformFeedback!);

    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, transformFeedback);

    return resourceHandle;
  }

  deleteTransformFeedback(transformFeedbackUid: WebGLResourceHandle) {
    const gl = this.__glw!.getRawContextAsWebGL2();

    const transformFeedback = this.getWebGLResource(transformFeedbackUid)!;
    gl.deleteTransformFeedback(transformFeedback as WebGLTransformFeedback);
    this.__webglResources.delete(transformFeedbackUid);
  }

  setViewport(engine: Engine, viewport?: Vector4) {
    if (viewport) {
      this.__glw?.setViewportAsVector4(viewport);
      engine.engineState.viewportAspectRatio = (viewport.z - viewport.x) / (viewport.w - viewport.y);
    } else {
      this.__glw?.setViewport(0, 0, this.__glw!.width, this.__glw!.height);
      engine.engineState.viewportAspectRatio = this.__glw!.width / this.__glw!.height;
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
  setScissorRect(renderPass?: RenderPass) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const rect = renderPass?.getScissorRect();
    if (rect == null) {
      gl.disable(gl.SCISSOR_TEST);
      return;
    }
    const framebuffer = renderPass!.getFramebuffer();
    const targetHeight = framebuffer?.height ?? this.__glw!.canvas.height;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(rect.x, targetHeight - (rect.y + rect.height), rect.width, rect.height);
  }

  clearFrameBuffer(engine: Engine, renderPass: RenderPass, _ = 0) {
    const gl = this.__glw!.getRawContext();
    // When the render pass targets the canvas (see Engine.bindFramebufferWebGL) and the canvas was
    // created without a depth/stencil buffer, clearing it is a no-op, so the bits are left out.
    const isCanvasTarget =
      renderPass.getFramebuffer() == null &&
      !(engine._webXRSystemIfEnabled?.isWebXRMode && renderPass.isOutputForVr) &&
      !engine._webARSystemIfEnabled?.isWebARMode;
    let bufferBit = 0;
    if (renderPass.toClearColorBuffer) {
      gl.clearColor(renderPass.clearColor.x, renderPass.clearColor.y, renderPass.clearColor.z, renderPass.clearColor.w);
      bufferBit |= gl.COLOR_BUFFER_BIT;
    }
    if (renderPass.toClearDepthBuffer && !(isCanvasTarget && !this.__getCanvasContextAttributes().depth)) {
      gl.clearDepth(renderPass.clearDepth);
      bufferBit |= gl.DEPTH_BUFFER_BIT;
    }
    if (renderPass.toClearStencilBuffer && !(isCanvasTarget && !this.__getCanvasContextAttributes().stencil)) {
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
  private __getCanvasContextAttributes(): { depth: boolean; stencil: boolean } {
    const glw = this.__glw!;
    let attributes = this.__canvasContextAttributes;
    if (attributes == null || this.__canvasContextAttributesOwner !== glw) {
      const contextAttributes = glw.getRawContext().getContextAttributes();
      if (contextAttributes == null) {
        return { depth: true, stencil: true };
      }
      attributes = { depth: contextAttributes.depth !== false, stencil: contextAttributes.stencil === true };
      this.__canvasContextAttributes = attributes;
      this.__canvasContextAttributesOwner = glw;
    }
    return attributes;
  }

  deleteVertexDataResources(vertexHandles: VertexHandles) {
    return this.__vertexBuffers.deleteVertexDataResources(vertexHandles);
  }

  deleteVertexArray(vaoHandle: WebGLResourceHandle) {
    return this.__vertexBuffers.deleteVertexArray(vaoHandle);
  }

  deleteVertexBuffer(vboUid: WebGLResourceHandle) {
    return this.__vertexBuffers.deleteVertexBuffer(vboUid);
  }

  resizeCanvas(width: Size, height: Size) {
    this.__glw!.width = width;
    this.__glw!.height = height;
    this.__glw!.canvas.width = width;
    this.__glw!.canvas.height = height;
    this.__glw!.setViewportAsVector4(Vector4.fromCopyArray([0, 0, width, height]));
  }

  getCanvasSize(): [Size, Size] {
    return [this.__glw!.canvas.width, this.__glw!.canvas.height];
  }

  switchDepthTest(flag: boolean) {
    const gl = this.__glw!.getRawContext();
    if (flag) {
      gl.enable(gl.DEPTH_TEST);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }
  }

  rebuildProgramBySpector(
    this: RnWebGLProgram,
    engine: Engine,
    updatedVertexSourceCode: string, // The new vertex shader source
    updatedFragmentSourceCode: string, // The new fragment shader source
    onCompiled: (program: WebGLProgram) => void, // Callback triggered by your engine when the compilation is successful. It needs to send back the new linked program.
    onError: (message: string) => void
  ): boolean {
    // Callback triggered by your engine in case of error. It needs to send the WebGL error to allow the editor to display the error in the gutter.

    const material = this._material.deref();
    if (Is.not.exist(material)) {
      const warn = 'Material Not found';
      Logger.default.warn(warn);
      onError(warn);
      return false;
    }

    const processApproach = engine.engineState.currentProcessApproach;
    const renderingStrategy = getRenderingStrategy(this._engine, processApproach);

    const modifiedVertexSourceCode = updatedVertexSourceCode.replace(/! =/g, '!=');
    const modifiedPixelSourceCode = updatedFragmentSourceCode.replace(/! =/g, '!=');

    const programUid = renderingStrategy._reSetupShaderForMaterialBySpector(
      material,
      this._primitive.deref()!,
      {
        vertex: modifiedVertexSourceCode,
        pixel: modifiedPixelSourceCode,
      },
      onError
    );
    if (programUid < 0) {
      return false;
    }

    const webglResourceRepository = this._engine.webglResourceRepository;
    const program = webglResourceRepository.getWebGLResource(programUid) as RnWebGLProgram;

    if (programUid > 0) {
      onCompiled(program);
    }

    return true;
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
  getPixelDataFromTexture(texUid: WebGLResourceHandle, x: number, y: number, width: number, height: number) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const texture = this.getWebGLResource(texUid) as WebGLTexture | null;
    if (texture == null || width <= 0 || height <= 0) {
      return new Uint8Array(0);
    }
    const fbo = gl.createFramebuffer()!;
    try {
      return withReadFramebuffer(gl, fbo, gl.COLOR_ATTACHMENT0, () => {
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        const status = gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER);
        if (status !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error(
            `getPixelDataFromTexture: the texture cannot be read back (framebuffer status 0x${status.toString(16)}).`
          );
        }
        return readColorAttachmentAsRgba8(gl, gl.COLOR_ATTACHMENT0, x, y, width, height);
      });
    } finally {
      gl.deleteFramebuffer(fbo);
    }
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
  async getPixelDataFromTextureAsync(
    texUid: WebGLResourceHandle,
    x: number,
    y: number,
    width: number,
    height: number
  ): Promise<Uint8Array> {
    // WebGL readPixels is synchronous, so we just wrap the sync version
    return this.getPixelDataFromTexture(texUid, x, y, width, height);
  }

  getCurrentTexture2DBindingsForEffekseer(): {
    textureBindings: Array<{
      texture2D: WebGLTexture | null;
      sampler: WebGLSampler | null;
    }>;
    activeTexture: number;
    vertexArray: WebGLVertexArrayObject | null;
    arrayBuffer: WebGLBuffer | null;
    elementArrayBuffer: WebGLBuffer | null;
    currentProgram: WebGLProgram | null;
  } {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const maxTextureUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
    const textureBindings: Array<{
      texture2D: WebGLTexture | null;
      sampler: WebGLSampler | null;
    }> = [];
    for (let i = 0; i < maxTextureUnits; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      const texture2D = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
      const sampler = gl.getParameter(gl.SAMPLER_BINDING) as WebGLSampler | null;
      textureBindings.push({
        texture2D,
        sampler,
      });
    }

    const currentActiveTexture = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
    const vertexArray = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null;
    const arrayBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
    const elementArrayBuffer = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
    const currentProgram = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
    return {
      textureBindings: textureBindings,
      activeTexture: currentActiveTexture,
      vertexArray,
      arrayBuffer,
      elementArrayBuffer,
      currentProgram,
    };
  }

  restoreTexture2DBindingsForEffekseer({
    textureBindings,
    activeTexture,
    vertexArray,
    arrayBuffer,
    elementArrayBuffer,
    currentProgram,
  }: {
    textureBindings: Array<{
      texture2D: WebGLTexture | null;
      sampler: WebGLSampler | null;
    }>;
    activeTexture: number;
    vertexArray: WebGLVertexArrayObject | null;
    arrayBuffer: WebGLBuffer | null;
    elementArrayBuffer: WebGLBuffer | null;
    currentProgram: WebGLProgram | null;
  }) {
    const gl = this.__glw!.getRawContextAsWebGL2();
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
    (gl as any).__changedProgram = true;
  }

  setWebGLStateToDefaultForEffekseer() {
    // Do not mutate raw WebGL state before Effekseer rendering. Effekseer keeps
    // its own GL state cache, so pre-clearing Rhodonite bindings can desync it.
  }

  unbindTextureSamplers() {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const maxTextureUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
    for (let i = 0; i < maxTextureUnits; i++) {
      gl.bindSampler(i, null);
    }
  }

  isSupportMultiViewVRRendering(engine: Engine): boolean {
    if (engine.engineState.currentProcessApproach === ProcessApproach.WebGL2) {
      return this.__glw!.isMultiview(engine.config);
    }
    return false;
  }

  blitToTexture2dFromTexture2dArrayFake(
    srcTextureUid: WebGLResourceHandle,
    dstFboUid: WebGLResourceHandle,
    dstWidth: number,
    dstHeight: number
  ) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const srcTexture = this.getWebGLResource(srcTextureUid) as WebGLTexture;
    const dstFbo = this.getWebGLResource(dstFboUid) as WebGLFramebuffer;
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dstFbo);

    const webStereoUtil = WebGLStereoUtil.getInstance(gl);
    webStereoUtil.blitFake(srcTexture, 0, 0, 1, 1, dstWidth, dstHeight);

    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
}
