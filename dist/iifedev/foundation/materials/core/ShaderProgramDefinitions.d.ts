import type { Primitive } from '../../geometry/Primitive';
import type { Engine } from '../../system/Engine';
import type { Material } from './Material';
/**
 * The parts of a shader program that do not depend on the graphics backend: the preprocessor definitions of the
 * material and of the vertex attributes, and the start of the shader program cache key. The backend modules build
 * the GLSL (`webgl/WebGLShaderProgramBuilder`) and WGSL (`webgpu/WebGpuShaderProgramBuilder`) programs from them.
 */
/**
 * Returns the preprocessor definitions of a material: the definitions of its material content, its shader defines,
 * and the vertex attribute definitions.
 *
 * @param material - The material
 * @param vertexAttributeDefines - The definitions returned by {@link getVertexAttributeDefines}
 * @param header - Text put before the definitions
 */
export declare function getMaterialShaderDefinitions(material: Material, vertexAttributeDefines: string, header?: string): string;
/**
 * Returns the alpha mode definitions of a material, which only the pixel shader gets.
 */
export declare function getAlphaModeShaderDefinitions(material: Material): string;
/**
 * Returns the start of the key of the engine's shader program cache: the state that every backend's shader depends
 * on. The backends append the rest of their inputs.
 *
 * @param engine - The engine
 * @param material - The material
 * @param vertexAttributeDefines - The definitions returned by {@link getVertexAttributeDefines}
 * @param definitions - The definitions returned by {@link getMaterialShaderDefinitions}
 */
export declare function getShaderProgramCacheKeyPrefix(engine: Engine, material: Material, vertexAttributeDefines: string, definitions: string): string;
/**
 * Generates preprocessor definitions based on vertex attributes present in a primitive.
 * This function analyzes the vertex attributes of a primitive and creates corresponding
 * shader preprocessor definitions that enable attribute-specific code paths in shaders.
 * It also handles special cases like morphing targets and instancing.
 *
 * @param primitive - The geometric primitive to analyze for vertex attributes
 * @returns A string containing all relevant vertex attribute preprocessor definitions
 */
export declare function getVertexAttributeDefines(primitive: Primitive): string;
