import { ShaderSemantics } from '../../foundation/definitions/ShaderSemantics';
import type { Material } from '../../foundation/materials/core/Material';
import type { Environment, EnvironmentCubeTexture } from '../../foundation/renderer/Environment';
import type { Engine } from '../../foundation/system/Engine';
import type { Sampler } from '../../foundation/textures/Sampler';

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
export function bindEnvironmentTexturesWebGL(
  engine: Engine,
  material: Material,
  shaderProgram: WebGLProgram,
  environment: Environment
): void {
  const samplers = engine.environmentRepository._getCubeSamplers();
  const specular = readyCubeTexture(environment.specularCubeMap);
  bind(
    engine,
    material,
    shaderProgram,
    ShaderSemantics.DiffuseEnvTexture.str,
    readyCubeTexture(environment.diffuseCubeMap),
    samplers.diffuse
  );
  bind(engine, material, shaderProgram, ShaderSemantics.SpecularEnvTexture.str, specular, samplers.specular);
  bind(
    engine,
    material,
    shaderProgram,
    ShaderSemantics.SheenEnvTexture.str,
    readyCubeTexture(environment.sheenCubeMap) ?? specular,
    samplers.specular
  );
}

function readyCubeTexture(texture?: EnvironmentCubeTexture): EnvironmentCubeTexture | undefined {
  return texture?.isTextureReady ? texture : undefined;
}

function bind(
  engine: Engine,
  material: Material,
  shaderProgram: WebGLProgram,
  semantic: string,
  texture: EnvironmentCubeTexture | undefined,
  sampler: Sampler
) {
  const value = material.getTextureParameter(semantic);
  if (value == null) {
    return;
  }
  const slot = value[0];
  engine.webglResourceRepository.setUniform1iForTexture(
    shaderProgram,
    semantic,
    texture != null ? [slot, texture, sampler] : [slot, engine.dummyTextures.dummyBlackCubeTexture]
  );
}
