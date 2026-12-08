import type { Material } from '../../foundation/materials/core/Material';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle } from '../../types/CommonTypes';
import type { RenderingArgWebGL } from '../types/CommonTypes';
/**
 * Sends the parameters of materials to WebGL2 shader programs: the uniform locations of a new program, and the
 * textures and uniforms of a material before it draws.
 *
 * The material holds the values (its auto fields, and the solo datum fields of its material type in the
 * `MaterialRepository`); these functions write them with the `WebGLResourceRepository`. The per-shader-program and
 * per-primitive parameters that a material content sets itself are called by `WebGLStrategyWebGL2` directly.
 */
/**
 * Sets up the uniform locations of a new shader program of a material: the basic uniforms, the uniforms of the
 * material content and the point sprite uniforms.
 *
 * @internal Called from WebGLStrategyWebGL2
 * @param engine - The engine
 * @param material - The material the program was created for
 * @param shaderProgramUid - The new shader program
 */
export declare function _setupMaterialUniformLocations(engine: Engine, material: Material, shaderProgramUid: CGAPIResourceHandle): void;
/**
 * Sets the parameters of a material to its shader program: the auto parameters, the per-material parameters of the
 * material content, and the solo datum parameters.
 *
 * @internal Called from WebGLStrategyWebGL2 only, once per material and shader program
 * @param params - Object containing rendering parameters
 */
export declare function _setMaterialParametersToGpuWebGL({ engine, material, shaderProgram, firstTime, args, }: {
    engine: Engine;
    material: Material;
    shaderProgram: WebGLProgram;
    firstTime: boolean;
    args: RenderingArgWebGL;
}): void;
/**
 * Sets the parameters of a material to its shader program without the parameters of its material content:
 * the auto parameters and the solo datum parameters.
 *
 * @internal Called from WebGLStrategyWebGL2 only, for buffer-less rendering
 * @param engine - The engine
 * @param material - The material
 * @param shaderProgram - The WebGL shader program of the material
 * @param firstTime - Whether this is the first time the parameters are set to this program
 */
export declare function _setMaterialParametersToGpuWebGLWithoutInternalSetting(engine: Engine, material: Material, shaderProgram: WebGLProgram, firstTime: boolean): void;
