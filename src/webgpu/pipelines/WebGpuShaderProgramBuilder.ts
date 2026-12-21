import ShaderityModule from 'shaderity';
import { WellKnownComponentTIDs } from '../../foundation/components/WellKnownComponentTIDs';
import type {
  getShaderPropertyFuncOfGlobalDataRepository,
  getShaderPropertyFuncOfMaterial,
} from '../../foundation/definitions/ShaderSemantics';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { ShaderityUtilityWebGPU } from '../../foundation/materials/core/ShaderityUtilityWebGPU';
import {
  getAlphaModeShaderDefinitions,
  getMaterialShaderDefinitions,
  getShaderProgramCacheKeyPrefix,
  getVertexAttributeDefines,
} from '../../foundation/materials/core/ShaderProgramDefinitions';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle } from '../../types/CommonTypes';
import { applyWgslSamplerAssignment } from './WgslSamplerBindings';
import { wgslCommonChunks } from './wgslCommonChunks';

/**
 * Builds the WGSL shader programs of materials for WebGPU.
 *
 * The backend-neutral parts (the material and vertex attribute definitions, the start of the cache key) come from
 * `foundation/materials/core/ShaderProgramDefinitions`. The caller registers the returned program to the material
 * with `Material._registerShaderProgram`.
 */

const Shaderity = (ShaderityModule as any).default || ShaderityModule;

/**
 * Creates a complete shader program for WebGPU rendering.
 * This function handles the WebGPU-specific shader compilation pipeline including:
 * - WGSL shader template processing
 * - Material property embedding
 * - Pragma preprocessing with Shaderity
 * - WebGPU-specific definitions and configurations
 *
 * @internal Called from WebGpuStrategyBasic
 * @param engine - The engine instance
 * @param material - The material containing shader templates and properties
 * @param primitive - The geometric primitive that defines vertex attributes
 * @param componentDataAccessMethodDefinitionsForVertexShader - method definitions for component data access for vertex shader
 * @param componentDataAccessMethodDefinitionsForPixelShader - method definitions for component data access for pixel shader
 * @param propertySetterOfGlobalDataRepository - Function for setting shader properties of global data repository
 * @param propertySetterOfMaterial - Function for setting shader properties of material
 * @param morphedPositionGetter - Function to get the morphed position
 * @returns The handle to the created shader program
 */
export function _createWebGpuShaderProgram(
  engine: Engine,
  material: Material,
  primitive: Primitive,
  componentDataAccessMethodDefinitionsForVertexShader: string,
  componentDataAccessMethodDefinitionsForPixelShader: string,
  propertySetterOfGlobalDataRepository: getShaderPropertyFuncOfGlobalDataRepository,
  propertySetterOfMaterial: getShaderPropertyFuncOfMaterial,
  morphedPositionGetter: string
): CGAPIResourceHandle {
  const vertexAttributeDefines = getVertexAttributeDefines(primitive);
  const materialNode = material._materialContent;
  const definitions = getMaterialShaderDefinitions(
    material,
    vertexAttributeDefines,
    `// Material Type: ${material.materialTypeName}\n`
  );
  const alphaMode = getAlphaModeShaderDefinitions(material);
  // Textures whose samplers sample identically share a sampler binding, so the bound samplers select the program.
  const samplerAssignment = material._getSamplerAssignment();
  material._shaderSamplerAssignmentKey = samplerAssignment.key;
  const cacheQuery =
    getShaderProgramCacheKeyPrefix(engine, material, vertexAttributeDefines, definitions) +
    componentDataAccessMethodDefinitionsForVertexShader +
    componentDataAccessMethodDefinitionsForPixelShader +
    morphedPositionGetter +
    alphaMode +
    `|samplers:${samplerAssignment.key}`;

  // Use the engine's shader program cache
  const shaderCache = engine.shaderProgramCache;
  let shaderProgramUid = shaderCache.get(cacheQuery);
  if (shaderProgramUid != null) {
    return shaderProgramUid;
  }
  material.updateStateVersion();
  const { vertexPropertiesStr, pixelPropertiesStr } = material._getProperties(
    engine,
    propertySetterOfGlobalDataRepository,
    propertySetterOfMaterial
  );

  const wgslChunks = wgslCommonChunks;
  const vertexShaderityObject = ShaderityUtilityWebGPU.fillTemplate(
    engine,
    materialNode.vertexShaderityObject!,
    primitive,
    {
      WellKnownComponentTIDs,
      vertexInput: wgslChunks.vertexInput,
      vertexOutput: wgslChunks.vertexOutput,
      prerequisites: wgslChunks.prerequisites,
      mainPrerequisites: wgslChunks.mainPrerequisites,
      fullscreen: wgslChunks.fullscreen,
      getters: vertexPropertiesStr,
      definitions: `// RN_IS_VERTEX_SHADER\n#define RN_IS_VERTEX_SHADER\n${definitions}`,
      matricesGetters: componentDataAccessMethodDefinitionsForVertexShader + morphedPositionGetter,
      opticalDefinition: wgslChunks.opticalDefinition,
      shadowDefinition: wgslChunks.shadow,
      pbrDefinition: wgslChunks.pbrDefinition,
      iblDefinition: wgslChunks.iblDefinition,
      alphaProcess: wgslChunks.alphaProcess,
      // The bone decoding is shared with the skinning compute shader (WebGpuVertexDeformer).
      processGeometry: `#ifdef RN_IS_SKINNING\n${wgslChunks.boneDecode}\n#endif\n${wgslChunks.processGeometry}`,
      Config: engine.config,
    }
  );

  const pixelShaderityObject = ShaderityUtilityWebGPU.fillTemplate(
    engine,
    materialNode.pixelShaderityObject!,
    primitive,
    {
      WellKnownComponentTIDs,
      vertexOutput: wgslChunks.vertexOutput,
      prerequisites: wgslChunks.prerequisites,
      mainPrerequisites: wgslChunks.mainPrerequisites,
      getters: pixelPropertiesStr,
      definitions: `// RN_IS_PIXEL_SHADER\n#define RN_IS_PIXEL_SHADER\n${definitions}${alphaMode}`,
      matricesGetters: componentDataAccessMethodDefinitionsForPixelShader,
      opticalDefinition: wgslChunks.opticalDefinition,
      shadowDefinition: wgslChunks.shadow,
      pbrDefinition: wgslChunks.pbrDefinition,
      iblDefinition: wgslChunks.iblDefinition,
      alphaProcess: wgslChunks.alphaProcess,
      outputSrgb: wgslChunks.outputSrgb,
      wireframe: wgslChunks.wireframe,
      Config: engine.config,
    }
  );

  const preprocessedVertex = Shaderity.processPragma(vertexShaderityObject, false);
  const preprocessedPixel = Shaderity.processPragma(pixelShaderityObject, false);

  const cgApiResourceRepository = engine.cgApiResourceRepository;
  shaderProgramUid = cgApiResourceRepository.createShaderProgram({
    config: engine.config,
    engine,
    material,
    primitive,
    vertexShaderStr: applyWgslSamplerAssignment(preprocessedVertex.code, samplerAssignment),
    fragmentShaderStr: applyWgslSamplerAssignment(preprocessedPixel.code, samplerAssignment),
    attributeNames: [],
    attributeSemantics: [],
  });
  shaderCache.set(cacheQuery, shaderProgramUid);
  return shaderProgramUid;
}
