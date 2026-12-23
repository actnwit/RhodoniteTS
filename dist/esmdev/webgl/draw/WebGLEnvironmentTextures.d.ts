import type { Material } from '../../foundation/materials/core/Material';
import type { Environment } from '../../foundation/renderer/Environment';
import type { Engine } from '../../foundation/system/Engine';
/**
 * Binds the IBL cube maps of an environment to the texture units of the environment textures of a WebGL2 program.
 *
 * The texture units are the slots of the material's `diffuseEnvTexture`, `specularEnvTexture` and
 * `sheenEnvTexture` parameters; materials without them are skipped. A cube map that is not set or not ready yet
 * binds the black cube map, and the sheen texture falls back to the specular cube map.
 *
 * Texture units are context state, so the caller binds again when another program may have used the units, or when
 * the environment or its cube maps changed.
 *
 * @param engine - The engine
 * @param material - The material of the draw, whose env texture parameters give the texture units
 * @param shaderProgram - The current program
 * @param environment - The environment of the render pass
 */
export declare function bindEnvironmentTexturesWebGL(engine: Engine, material: Material, shaderProgram: WebGLProgram, environment: Environment): void;
