import type { Config } from '../../foundation/core/Config';
import type { ShaderSemanticsInfo } from '../../foundation/definitions/ShaderSemanticsInfo';
import type { AbstractTexture } from '../../foundation/textures/AbstractTexture';
import type { Sampler } from '../../foundation/textures/Sampler';
import type { ArrayType, CGAPIResourceHandle, Index, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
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
export declare class WebGLUniforms {
    private __resources;
    constructor(resources: WebGLUniformResources);
    private get __glw();
    private get currentWebGLContextWrapper();
    private getWebGLResource;
    private bindTexture2D;
    private bindTextureCube;
    private bindTexture2DArray;
    private bindTextureSampler;
    private createOrGetTextureSamplerClampToEdgeLinear;
    private createOrGetTextureSamplerShadow;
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
    setupUniformLocations(config: Config, shaderProgramUid: WebGLResourceHandle, infoArray: ShaderSemanticsInfo[]): WebGLProgram;
    /**
     * Sets up basic uniform locations required for data texture operations.
     *
     * @param shaderProgramUid - The handle of the shader program to configure
     */
    setupBasicUniformLocations(shaderProgramUid: WebGLResourceHandle): void;
    /**
     * Sets a uniform value for texture binding and binds the texture to the appropriate slot.
     *
     * @param shaderProgram_ - The shader program to set the uniform for
     * @param semanticStr - The semantic string identifying the uniform
     * @param value - The value array containing texture slot index and texture data
     */
    setUniform1iForTexture(shaderProgram_: WebGLProgram, semanticStr: string, value: any): void;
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
    setUniformValue(shaderProgram_: WebGLProgram, semanticStr: string, _firstTime: boolean, value: any): boolean;
    /**
     * Binds textures and samplers based on the composition type information.
     * This method handles different texture types including 2D, cube, and texture arrays.
     *
     * @param info - The shader semantics info containing composition type details
     * @param value - Array containing texture slot, texture object, and sampler
     */
    bindTexture(info: ShaderSemanticsInfo, value: [number, AbstractTexture, Sampler]): void;
    /**
     * Returns the sampler used for a texture uniform that was given no sampler: a shadow comparison sampler for
     * `Texture2DShadow`, the recommended sampler of a cube texture (-1 unbinds the sampler when it has none), and a
     * clamp-to-edge linear sampler otherwise.
     */
    private __getDefaultSamplerUid;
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
    setUniformValueInner(shaderProgram: WebGLProgram, semanticStr: string, info: ShaderSemanticsInfo, isMatrix: boolean, componentNumber: number, isVector: boolean, { x, y, z, w, }: {
        x: number | ArrayType | boolean;
        y?: number | boolean;
        z?: number | boolean;
        w?: number | boolean;
    }): boolean;
}
