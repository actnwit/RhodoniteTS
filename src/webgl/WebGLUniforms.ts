import type { Config } from '../foundation/core/Config';
import { ComponentType } from '../foundation/definitions/ComponentType';
import { CompositionType } from '../foundation/definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../foundation/definitions/ShaderSemanticsInfo';
import { Logger } from '../foundation/misc/Logger';
import type { AbstractTexture } from '../foundation/textures/AbstractTexture';
import type { CubeTexture } from '../foundation/textures/CubeTexture';
import type { Sampler } from '../foundation/textures/Sampler';
import type { ArrayType, CGAPIResourceHandle, Index, WebGLResourceHandle } from '../types/CommonTypes';
import type { WebGLContextWrapper } from './WebGLContextWrapper';
import type { RnWebGLProgram } from './WebGLExtendedTypes';
import type { WebGLResource } from './WebGLResourceRepository';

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
      componentNumber = info.compositionType!.getNumberOfComponents();
    }

    const isCompositionTypeArray =
      info.compositionType === CompositionType.ScalarArray ||
      info.compositionType === CompositionType.Vec4Array ||
      info.compositionType === CompositionType.Vec3Array ||
      info.compositionType === CompositionType.Vec2Array;
    const isCompositionTypeTexture = CompositionType.isTexture(info.compositionType);
    const key = semanticStr;

    let updated = false;
    if (isCompositionTypeTexture) {
      updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, false, {
        x: value[0],
      });
      this.bindTexture(info, value);
    } else if (isCompositionTypeArray) {
      if (value._v == null) {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, true, {
          x: value,
        });
      } else {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, true, {
          x: value._v,
        });
      }
    } else if (info.compositionType === CompositionType.Scalar) {
      if (value._v == null) {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, false, {
          x: value,
        });
      } else {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, true, {
          x: value._v,
        });
      }
    } else {
      // if CompositionType.Vec*|Mat*, then...
      if (value._v == null) {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, false, value);
      } else {
        updated = this.setUniformValueInner(shaderProgram_, key, info, setAsMatrix, componentNumber, true, {
          x: value._v,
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
  bindTexture(info: ShaderSemanticsInfo, value: [number, AbstractTexture, Sampler]) {
    if (
      info.compositionType === CompositionType.Texture2D ||
      info.compositionType === CompositionType.Texture2DShadow
    ) {
      this.bindTexture2D(value[0], value[1]._textureResourceUid);
      if (value[2] != null) {
        // value[2] must be Sampler object
        this.bindTextureSampler(value[0], value[2]._samplerResourceUid);
        // } else {
        //   this.bindTextureSampler(value[0], -1);
        // }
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
        // value[2] must be Sampler object
        this.bindTextureSampler(value[0], value[2]._samplerResourceUid);
      } else {
        // this.bindTextureSampler(value[0], -1);
        const textureCube = value[1] as CubeTexture;
        // const samplerUid = this.createOrGetTextureSamplerRepeatTriLinear();
        this.bindTextureSampler(value[0], textureCube._recommendedTextureSampler?._samplerResourceUid ?? -1);
      }
    } else if (info.compositionType === CompositionType.Texture2DArray) {
      this.bindTexture2DArray(value[0], value[1]._textureResourceUid);
      if (value[2] != null) {
        // value[2] must be Sampler object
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
    const identifier = semanticStr;
    const loc: WebGLUniformLocation = (shaderProgram as any)[identifier];
    if (loc == null) {
      return false;
    }
    const uLocation: WebGLUniformLocation = loc;

    const gl = this.__glw!.getRawContext() as any;

    if (isMatrix) {
      if (componentNumber === 4) {
        gl.uniformMatrix4fv(uLocation, false, x);
      } else {
        gl.uniformMatrix3fv(uLocation, false, x);
      }
    } else if (isVector) {
      const componentType =
        info.componentType === ComponentType.Int ||
        info.componentType === ComponentType.Short ||
        info.componentType === ComponentType.Byte;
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
      const componentType =
        info.componentType === ComponentType.Int ||
        info.componentType === ComponentType.Short ||
        info.componentType === ComponentType.Byte;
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
}
