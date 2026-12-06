import type { Config } from '../../foundation/core/Config';
import type { VertexAttributeEnum } from '../../foundation/definitions/VertexAttribute';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { Is } from '../../foundation/misc/Is';
import { Logger } from '../../foundation/misc/Logger';
import { MiscUtil } from '../../foundation/misc/MiscUtil';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGLResourceHandle, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { RnWebGLProgram } from '../context/WebGLExtendedTypes';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
import getRenderingStrategy from '../strategy/getRenderingStrategy';
import type { AttributeNames } from '../types/index';

/**
 * What `WebGLShaderPrograms` needs from the resource repository that owns it.
 */
export interface WebGLShaderProgramResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Registers a WebGL object and returns its resource handle. */
  registerResource(obj: WebGLResource): WebGLResourceHandle;
}

/**
 * Compiles and links the WebGL shader programs of the materials, reports their compile and link errors, and
 * rebuilds a program after the editor (Spector) changes its source.
 *
 * Owned by `WebGLResourceRepository`, which exposes createShaderProgram through its public methods.
 */
export class WebGLShaderPrograms {
  private __resources: WebGLShaderProgramResources;

  constructor(resources: WebGLShaderProgramResources) {
    this.__resources = resources;
  }

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.getContextWrapper();
  }

  private __registerResource(obj: WebGLResource): WebGLResourceHandle {
    return this.__resources.registerResource(obj);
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

    const renderBackend = engine.engineState.currentRenderBackend;
    const renderingStrategy = getRenderingStrategy(this._engine, renderBackend);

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
}
