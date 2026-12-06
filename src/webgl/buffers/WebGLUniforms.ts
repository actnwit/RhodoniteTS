import type { Config } from '../../foundation/core/Config';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { CompositionType, type CompositionTypeEnum } from '../../foundation/definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../../foundation/definitions/ShaderSemanticsInfo';
import { Logger } from '../../foundation/misc/Logger';
import type { AbstractTexture } from '../../foundation/textures/AbstractTexture';
import type { CubeTexture } from '../../foundation/textures/CubeTexture';
import type { Sampler } from '../../foundation/textures/Sampler';
import type { ArrayType, CGAPIResourceHandle, Index, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { RnWebGLProgram } from '../context/WebGLExtendedTypes';
import type { WebGLResource } from '../resources/WebGLResourceRepository';

/**
 * What `WebGLUniforms` needs from the resource repository that owns it.
 *
 * The repository passes itself: these methods are called for every texture of every material in every frame, so
 * they are reached without an extra closure.
 */
export interface WebGLUniformResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  readonly currentWebGLContextWrapper: WebGLContextWrapper | undefined;
  /** Returns the WebGL object of a resource handle. */
  getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
  bindTexture2D(textureSlotIndex: Index, textureUid: CGAPIResourceHandle): void;
  bindTextureCube(textureSlotIndex: Index, textureUid: CGAPIResourceHandle): void;
  bindTexture2DArray(textureSlotIndex: Index, textureUid: CGAPIResourceHandle): void;
  bindTextureSampler(textureSlotIndex: Index, samplerUid: CGAPIResourceHandle): void;
  createOrGetTextureSamplerClampToEdgeLinear(): WebGLResourceHandle;
  createOrGetTextureSamplerShadow(): WebGLResourceHandle;
}

/**
 * Looks up the uniform locations of the WebGL2 shader programs and sets their uniform values, binding the textures
 * and samplers of sampler uniforms.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGLUniforms {
  private __resources: WebGLUniformResources;

  constructor(resources: WebGLUniformResources) {
    this.__resources = resources;
  }

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.currentWebGLContextWrapper;
  }

  private get currentWebGLContextWrapper(): WebGLContextWrapper | undefined {
    return this.__resources.currentWebGLContextWrapper;
  }

  private getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null {
    return this.__resources.getWebGLResource(handle);
  }

  private bindTexture2D(textureSlotIndex: Index, textureUid: CGAPIResourceHandle) {
    this.__resources.bindTexture2D(textureSlotIndex, textureUid);
  }

  private bindTextureCube(textureSlotIndex: Index, textureUid: CGAPIResourceHandle) {
    this.__resources.bindTextureCube(textureSlotIndex, textureUid);
  }

  private bindTexture2DArray(textureSlotIndex: Index, textureUid: CGAPIResourceHandle) {
    this.__resources.bindTexture2DArray(textureSlotIndex, textureUid);
  }

  private bindTextureSampler(textureSlotIndex: Index, samplerUid: CGAPIResourceHandle) {
    this.__resources.bindTextureSampler(textureSlotIndex, samplerUid);
  }

  private createOrGetTextureSamplerClampToEdgeLinear(): WebGLResourceHandle {
    return this.__resources.createOrGetTextureSamplerClampToEdgeLinear();
  }

  private createOrGetTextureSamplerShadow(): WebGLResourceHandle {
    return this.__resources.createOrGetTextureSamplerShadow();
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
    const glw = this.__glw!;
    const gl = glw.getRawContext();
    const shaderProgram = this.getWebGLResource(shaderProgramUid) as RnWebGLProgram;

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
        const _shaderProgram = shaderProgram as any;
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
  setupBasicUniformLocations(shaderProgramUid: WebGLResourceHandle) {
    const shaderProgram = this.getWebGLResource(shaderProgramUid) as RnWebGLProgram;
    const gl = this.currentWebGLContextWrapper!.getRawContext();
    (shaderProgram as any).dataTexture = gl.getUniformLocation(shaderProgram, 'u_dataTexture');
    (shaderProgram as any).currentComponentSIDs = gl.getUniformLocation(shaderProgram, 'u_currentComponentSIDs');
    (shaderProgram as any).lightClusterView = gl.getUniformLocation(shaderProgram, 'u_lightClusterView');
  }

  /**
   * Sets a uniform value for texture binding and binds the texture to the appropriate slot.
   *
   * @param shaderProgram_ - The shader program to set the uniform for
   * @param semanticStr - The semantic string identifying the uniform
   * @param value - The value array containing texture slot index and texture data
   */
  setUniform1iForTexture(shaderProgram_: WebGLProgram, semanticStr: string, value: any) {
    const shaderProgram = shaderProgram_ as RnWebGLProgram;
    const info = shaderProgram._shaderSemanticsInfoMap.get(semanticStr);
    if (info == null) {
      return;
    }
    // Sampler uniforms keep their value in the program object, and materials sharing a program
    // usually use the same texture unit, so skip the GL call when the unit is unchanged.
    // With thousands of materials this call was issued for every texture of every material per frame.
    let textureUnits = shaderProgram._textureUnitsOfSamplers;
    if (textureUnits == null) {
      textureUnits = new Map();
      shaderProgram._textureUnitsOfSamplers = textureUnits;
    }
    const textureUnit = value[0];
    if (textureUnits.get(semanticStr) !== textureUnit) {
      const gl = this.__glw!.getRawContext();
      const loc: WebGLUniformLocation = (shaderProgram as any)[semanticStr];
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
  setUniformValue(shaderProgram_: WebGLProgram, semanticStr: string, _firstTime: boolean, value: any) {
    const shaderProgram = shaderProgram_ as RnWebGLProgram;
    const info = shaderProgram._shaderSemanticsInfoMap.get(semanticStr);
    if (info == null) {
      return false;
    }

    const compositionType = info.compositionType!;
    let setAsMatrix = true;
    let componentNumber: number;
    if (compositionType === CompositionType.Mat4 || compositionType === CompositionType.Mat4Array) {
      componentNumber = 4;
    } else if (compositionType === CompositionType.Mat3 || compositionType === CompositionType.Mat3Array) {
      componentNumber = 3;
    } else {
      setAsMatrix = false;
      componentNumber = compositionType.getNumberOfComponents();
    }

    if (CompositionType.isTexture(compositionType)) {
      // value is [texture unit, texture, sampler]
      const updated = this.setUniformValueInner(
        shaderProgram_,
        semanticStr,
        info,
        setAsMatrix,
        componentNumber,
        false,
        {
          x: value[0],
        }
      );
      this.bindTexture(info, value);
      return updated;
    }

    // Math objects (vectors, matrices and scalars) keep their components in a typed array `_v`.
    if (value._v != null) {
      return this.setUniformValueInner(shaderProgram_, semanticStr, info, setAsMatrix, componentNumber, true, {
        x: value._v,
      });
    }
    if (
      compositionType === CompositionType.ScalarArray ||
      compositionType === CompositionType.Vec4Array ||
      compositionType === CompositionType.Vec3Array ||
      compositionType === CompositionType.Vec2Array
    ) {
      return this.setUniformValueInner(shaderProgram_, semanticStr, info, setAsMatrix, componentNumber, true, {
        x: value,
      });
    }
    if (compositionType === CompositionType.Scalar) {
      return this.setUniformValueInner(shaderProgram_, semanticStr, info, setAsMatrix, componentNumber, false, {
        x: value,
      });
    }
    // a plain { x, y, z, w } object
    return this.setUniformValueInner(shaderProgram_, semanticStr, info, setAsMatrix, componentNumber, false, value);
  }

  /**
   * Binds textures and samplers based on the composition type information.
   * This method handles different texture types including 2D, cube, and texture arrays.
   *
   * @param info - The shader semantics info containing composition type details
   * @param value - Array containing texture slot, texture object, and sampler
   */
  bindTexture(info: ShaderSemanticsInfo, value: [number, AbstractTexture, Sampler]) {
    const compositionType = info.compositionType;
    if (compositionType === CompositionType.Texture2D || compositionType === CompositionType.Texture2DShadow) {
      this.bindTexture2D(value[0], value[1]._textureResourceUid);
    } else if (compositionType === CompositionType.TextureCube) {
      this.bindTextureCube(value[0], value[1]._textureResourceUid);
    } else if (compositionType === CompositionType.Texture2DArray) {
      this.bindTexture2DArray(value[0], value[1]._textureResourceUid);
    } else {
      return;
    }

    // value[2] must be a Sampler object when it is given
    const sampler = value[2];
    const samplerUid =
      sampler != null ? sampler._samplerResourceUid : this.__getDefaultSamplerUid(compositionType, value[1]);
    this.bindTextureSampler(value[0], samplerUid);
  }

  /**
   * Returns the sampler used for a texture uniform that was given no sampler: a shadow comparison sampler for
   * `Texture2DShadow`, the recommended sampler of a cube texture (-1 unbinds the sampler when it has none), and a
   * clamp-to-edge linear sampler otherwise.
   */
  private __getDefaultSamplerUid(compositionType: CompositionTypeEnum, texture: AbstractTexture): CGAPIResourceHandle {
    if (compositionType === CompositionType.Texture2DShadow) {
      return this.createOrGetTextureSamplerShadow();
    }
    if (compositionType === CompositionType.TextureCube) {
      return (texture as CubeTexture)._recommendedTextureSampler?._samplerResourceUid ?? -1;
    }
    return this.createOrGetTextureSamplerClampToEdgeLinear();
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
  setUniformValueInner(
    shaderProgram: WebGLProgram,
    semanticStr: string,
    info: ShaderSemanticsInfo,
    isMatrix: boolean,
    componentNumber: number,
    isVector: boolean,
    {
      x,
      y,
      z,
      w,
    }: {
      x: number | ArrayType | boolean;
      y?: number | boolean;
      z?: number | boolean;
      w?: number | boolean;
    }
  ) {
    const loc: WebGLUniformLocation = (shaderProgram as any)[semanticStr];
    if (loc == null) {
      return false;
    }

    const gl = this.__glw!.getRawContext() as any;

    if (isMatrix) {
      if (componentNumber === 4) {
        gl.uniformMatrix4fv(loc, false, x);
      } else {
        gl.uniformMatrix3fv(loc, false, x);
      }
      return true;
    }

    const isInteger =
      info.componentType === ComponentType.Int ||
      info.componentType === ComponentType.Short ||
      info.componentType === ComponentType.Byte;
    if (isVector) {
      // x is an array of all the components
      switch (componentNumber) {
        case 1:
          isInteger ? gl.uniform1iv(loc, x) : gl.uniform1fv(loc, x);
          break;
        case 2:
          isInteger ? gl.uniform2iv(loc, x) : gl.uniform2fv(loc, x);
          break;
        case 3:
          isInteger ? gl.uniform3iv(loc, x) : gl.uniform3fv(loc, x);
          break;
        case 4:
          isInteger ? gl.uniform4iv(loc, x) : gl.uniform4fv(loc, x);
          break;
      }
    } else {
      switch (componentNumber) {
        case 1:
          isInteger ? gl.uniform1i(loc, x) : gl.uniform1f(loc, x);
          break;
        case 2:
          isInteger ? gl.uniform2i(loc, x, y) : gl.uniform2f(loc, x, y);
          break;
        case 3:
          isInteger ? gl.uniform3i(loc, x, y, z) : gl.uniform3f(loc, x, y, z);
          break;
        case 4:
          isInteger ? gl.uniform4i(loc, x, y, z, w) : gl.uniform4f(loc, x, y, z, w);
          break;
      }
    }

    return true;
  }
}
