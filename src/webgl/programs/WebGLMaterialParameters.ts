import { CompositionType } from '../../foundation/definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../../foundation/definitions/ShaderSemanticsInfo';
import type { Material } from '../../foundation/materials/core/Material';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle } from '../../types/CommonTypes';
import WebGLStrategyCommonMethod from '../strategy/WebGLStrategyCommonMethod';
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
export function _setupMaterialUniformLocations(
  engine: Engine,
  material: Material,
  shaderProgramUid: CGAPIResourceHandle
): void {
  const webglResourceRepository = engine.webglResourceRepository;

  webglResourceRepository.setupBasicUniformLocations(shaderProgramUid);

  let array: ShaderSemanticsInfo[] = [];
  if (material._materialContent != null) {
    const semanticsInfoArray = material._materialContent._semanticsInfoArray;
    array = array.concat(semanticsInfoArray);
  }
  webglResourceRepository.setupUniformLocations(engine.config, shaderProgramUid, array);

  webglResourceRepository.setupUniformLocations(
    engine.config,
    shaderProgramUid,
    WebGLStrategyCommonMethod.getPointSpriteShaderSemanticsInfoArray()
  );
}

/**
 * Sets the parameters of a material to its shader program: the auto parameters, the per-material parameters of the
 * material content, and the solo datum parameters.
 *
 * @internal Called from WebGLStrategyWebGL2 only, once per material and shader program
 * @param params - Object containing rendering parameters
 */
export function _setMaterialParametersToGpuWebGL({
  engine,
  material,
  shaderProgram,
  firstTime,
  args,
}: {
  engine: Engine;
  material: Material;
  shaderProgram: WebGLProgram;
  firstTime: boolean;
  args: RenderingArgWebGL;
}): void {
  // For Auto Parameters
  __setAutoParametersToGpuWebGL(engine, material, firstTime, shaderProgram);

  // For Custom Setting Parameters
  material._materialContent._setInternalSettingParametersToGpuWebGLPerMaterial({
    engine,
    material,
    shaderProgram,
    firstTime,
    args,
  });

  // For SoloDatum Parameters
  __setSoloDatumParametersToGpuWebGL(engine, material, shaderProgram, firstTime);
}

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
export function _setMaterialParametersToGpuWebGLWithoutInternalSetting(
  engine: Engine,
  material: Material,
  shaderProgram: WebGLProgram,
  firstTime: boolean
): void {
  // For Auto Parameters
  __setAutoParametersToGpuWebGL(engine, material, firstTime, shaderProgram);

  // For SoloDatum Parameters
  __setSoloDatumParametersToGpuWebGL(engine, material, shaderProgram, firstTime);
}

/**
 * Sets automatic parameters to GPU for WebGL rendering.
 * @param firstTime - Whether this is the first time setting parameters
 * @param shaderProgram - The WebGL shader program
 */
function __setAutoParametersToGpuWebGL(
  engine: Engine,
  material: Material,
  firstTime: boolean,
  shaderProgram: WebGLProgram
) {
  const webglResourceRepository = engine.webglResourceRepository;
  for (const [, value] of material._autoTextureFieldVariablesOnly) {
    const info = value.info;
    if (firstTime) {
      webglResourceRepository.setUniform1iForTexture(shaderProgram, info.semantic, value.value);
    } else {
      webglResourceRepository.bindTexture(info, value.value);
    }
  }
  for (const [, value] of material._autoUniformFieldVariablesOnly) {
    const info = value.info;
    if (info.needUniformInDataTextureMode) {
      webglResourceRepository.setUniformValue(shaderProgram, info.semantic, firstTime, value.value);
    }
  }
}

/**
 * Sets solo datum parameters to GPU for WebGL rendering.
 * @param shaderProgram - The WebGL shader program
 * @param firstTime - Whether this is the first time setting parameters
 */
function __setSoloDatumParametersToGpuWebGL(
  engine: Engine,
  material: Material,
  shaderProgram: WebGLProgram,
  firstTime: boolean
) {
  const webglResourceRepository = engine.webglResourceRepository;
  const materialTypeName = material.__materialTypeName;
  const map = engine.materialRepository._soloDatumFields.get(materialTypeName);
  if (map == null) return;
  const values = map.values();
  for (const value of values) {
    const info = value.info;
    if (CompositionType.isTexture(info.compositionType)) {
      if (!info.isInternalSetting) {
        if (firstTime) {
          webglResourceRepository.setUniformValue(shaderProgram, info.semantic, firstTime, value.value);
        } else {
          webglResourceRepository.bindTexture(info, value.value);
        }
      }
    }
  }
}
