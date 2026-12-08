import type { Config } from '../../foundation/core/Config';
import type { VertexAttributeEnum } from '../../foundation/definitions/VertexAttribute';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGLResourceHandle, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { RnWebGLProgram } from '../context/WebGLExtendedTypes';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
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
export declare class WebGLShaderPrograms {
    private __resources;
    constructor(resources: WebGLShaderProgramResources);
    private get __glw();
    private __registerResource;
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
    createShaderProgram({ config, engine, material, primitive, vertexShaderStr, fragmentShaderStr, attributeNames, attributeSemantics, onError, }: {
        config: Config;
        engine: Engine;
        material: Material;
        primitive: Primitive;
        vertexShaderStr: string;
        fragmentShaderStr: string;
        attributeNames: AttributeNames;
        attributeSemantics: VertexAttributeEnum[];
        onError?: (message: string) => void;
    }): WebGPUResourceHandle;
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
    private __checkShaderCompileStatus;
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
    private __checkShaderProgramLinkStatus;
    rebuildProgramBySpector(this: RnWebGLProgram, engine: Engine, updatedVertexSourceCode: string, // The new vertex shader source
    updatedFragmentSourceCode: string, // The new fragment shader source
    onCompiled: (program: WebGLProgram) => void, // Callback triggered by your engine when the compilation is successful. It needs to send back the new linked program.
    onError: (message: string) => void): boolean;
    getGlslRenderTargetBeginString(renderTargetNumber: number): string;
    getGlslDataUBODefinitionString(): string;
    getGlslDataUBOVec4SizeString(): string;
}
