import ShaderityModule, { type ShaderityObject } from 'shaderity';
import { WellKnownComponentTIDs } from '../../foundation/components/WellKnownComponentTIDs';
import { RenderBackend } from '../../foundation/definitions/RenderBackend';
import type {
  getShaderPropertyFuncOfGlobalDataRepository,
  getShaderPropertyFuncOfMaterial,
} from '../../foundation/definitions/ShaderSemantics';
import type { VertexAttributeEnum } from '../../foundation/definitions/VertexAttribute';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { ShaderityUtilityWebGL } from '../../foundation/materials/core/ShaderityUtilityWebGL';
import {
  getAlphaModeShaderDefinitions,
  getMaterialShaderDefinitions,
  getShaderProgramCacheKeyPrefix,
  getVertexAttributeDefines,
} from '../../foundation/materials/core/ShaderProgramDefinitions';
import { Is } from '../../foundation/misc/Is';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import { glslCommonChunks } from '../shaders/glslCommonChunks';
import type { ShaderSources } from '../strategy/WebGLStrategy';
import type { AttributeNames } from '../types/CommonTypes';

/**
 * Builds the GLSL shader programs of materials for WebGL2.
 *
 * The backend-neutral parts (the material and vertex attribute definitions, the start of the cache key) come from
 * `foundation/materials/core/ShaderProgramDefinitions`. The caller registers the returned program to the material
 * with `Material._registerShaderProgram`.
 */

const Shaderity = (ShaderityModule as any).default || ShaderityModule;

/**
 * Creates a complete shader program for WebGL rendering.
 * This function handles the entire shader compilation pipeline including:
 * - Material property extraction and embedding
 * - Shader definition generation
 * - Template filling with runtime values
 * - Final shader compilation and linking
 *
 * @internal Called from WebGLStrategyWebGL2
 * @param engine - The engine instance
 * @param material - The material containing shader templates and properties
 * @param componentDataAccessMethodDefinitionsForVertexShader - method definitions for component data access for vertex shader
 * @param componentDataAccessMethodDefinitionsForPixelShader - method definitions for component data access for pixel shader
 * @param propertySetterOfGlobalDataRepository - Function for setting shader properties of global data repository
 * @param propertySetterOfMaterial - Function for setting shader properties of material
 * @param morphedPositionGetter - Function to get the morphed position
 * @param primitive - The geometric primitive that defines vertex attributes
 * @returns A tuple containing the shader program handle and a boolean indicating if it's newly created
 */
export function _createWebGLShaderProgram(
  engine: Engine,
  material: Material,
  componentDataAccessMethodDefinitionsForVertexShader: string,
  componentDataAccessMethodDefinitionsForPixelShader: string,
  propertySetterOfGlobalDataRepository: getShaderPropertyFuncOfGlobalDataRepository,
  propertySetterOfMaterial: getShaderPropertyFuncOfMaterial,
  morphedPositionGetter: string,
  primitive: Primitive
): [CGAPIResourceHandle, boolean] {
  const vertexAttributeDefines = getVertexAttributeDefines(primitive);
  const materialNode = material._materialContent;
  const definitions = getMaterialShaderDefinitions(material, vertexAttributeDefines);
  const alphaMode = getAlphaModeShaderDefinitions(material);

  // Determine if Multi-View rendering is enabled for WebXR
  const webglResourceRepository = engine.webglResourceRepository;
  const webXRSystem = engine._webXRSystemIfEnabled;
  const isMultiViewVRRendering =
    Is.exist(webXRSystem) && webXRSystem?.isWebXRMode && webglResourceRepository.isSupportMultiViewVRRendering(engine);

  // The getter of the morphed position appears twice in the key. This is redundant but harmless, and the key is
  // kept as it was.
  const cacheQuery =
    getShaderProgramCacheKeyPrefix(engine, material, vertexAttributeDefines, definitions) +
    morphedPositionGetter +
    componentDataAccessMethodDefinitionsForVertexShader +
    componentDataAccessMethodDefinitionsForPixelShader +
    morphedPositionGetter +
    alphaMode +
    (isMultiViewVRRendering ? 'WEBGL2_MULTI_VIEW' : '');

  // Use the engine's shader program cache
  const shaderCache = engine.shaderProgramCache;
  let shaderProgramUid = shaderCache.get(cacheQuery);
  if (shaderProgramUid != null) {
    return [shaderProgramUid, false];
  }

  const { vertexPropertiesStr, pixelPropertiesStr } = material._getProperties(
    engine,
    propertySetterOfGlobalDataRepository,
    propertySetterOfMaterial
  );

  // Shader Code Construction
  let vertexShader = _setupGlobalShaderDefinitionWebGL(engine, material.__materialTypeName, primitive);
  vertexShader += '#define RN_IS_VERTEX_SHADER\n';
  let pixelShader = _setupGlobalShaderDefinitionWebGL(engine, material.__materialTypeName, primitive);
  pixelShader += '#define RN_IS_PIXEL_SHADER\n';

  const glslChunks = glslCommonChunks;
  const vertexShaderityObject = ShaderityUtilityWebGL.fillTemplate(
    engine,
    materialNode.vertexShaderityObject!,
    primitive,
    {
      enableVertexExtensions: glslChunks.enableVertexExtensions,
      glslPrecision: glslChunks.glslPrecision,
      vertexInOut: glslChunks.vertexInOut,
      fullscreen: glslChunks.fullscreen,
      WellKnownComponentTIDs,
      getters: vertexPropertiesStr,
      definitions: definitions,
      prerequisites: glslChunks.prerequisites,
      mainPrerequisites: glslChunks.mainPrerequisites,
      matricesGetters: componentDataAccessMethodDefinitionsForVertexShader + morphedPositionGetter,
      opticalDefinition: glslChunks.opticalDefinition,
      shadowDefinition: glslChunks.shadow,
      pbrDefinition: glslChunks.pbrDefinition,
      iblDefinition: glslChunks.iblDefinition,
      alphaProcess: glslChunks.alphaProcess,
      processGeometry: glslChunks.processGeometry,
      Config: engine.config,
    }
  );

  const pixelShaderityObject = ShaderityUtilityWebGL.fillTemplate(
    engine,
    materialNode.pixelShaderityObject!,
    primitive,
    {
      glslPrecision: glslChunks.glslPrecision,
      WellKnownComponentTIDs,
      vertexIn: glslChunks.vertexIn,
      renderTargetBegin: webglResourceRepository.getGlslRenderTargetBeginString(4),
      getters: pixelPropertiesStr,
      definitions: definitions + alphaMode,
      prerequisites: glslChunks.prerequisites,
      mainPrerequisites: glslChunks.mainPrerequisites,
      matricesGetters: componentDataAccessMethodDefinitionsForPixelShader,
      opticalDefinition: glslChunks.opticalDefinition,
      pbrDefinition: glslChunks.pbrDefinition,
      iblDefinition: glslChunks.iblDefinition,
      alphaProcess: glslChunks.alphaProcess,
      outputSrgb: glslChunks.outputSrgb,
      wireframe: glslChunks.wireframe,
      shadowDefinition: glslChunks.shadow,
      Config: engine.config,
    }
  );

  vertexShader += vertexShaderityObject.code.replace(/#version\s+(100|300\s+es)/, '');
  pixelShader += pixelShaderityObject.code.replace(/#version\s+(100|300\s+es)/, '');

  const { attributeNames, attributeSemantics } = _getAttributeInfo(vertexShaderityObject);
  const vertexAttributesBinding = _outputVertexAttributeBindingInfo(attributeNames, attributeSemantics);
  vertexShader += vertexAttributesBinding;

  const preprocessedVertex = Shaderity.processPragma(
    {
      code: vertexShader,
      shaderStage: 'vertex',
      isFragmentShader: false,
    },
    true
  );
  const preprocessedPixel = Shaderity.processPragma(
    {
      code: pixelShader,
      shaderStage: 'fragment',
      isFragmentShader: true,
    },
    true
  );

  const cgApiResourceRepository = engine.cgApiResourceRepository;
  shaderProgramUid = cgApiResourceRepository.createShaderProgram({
    config: engine.config,
    engine,
    material,
    primitive,
    vertexShaderStr: preprocessedVertex.code,
    fragmentShaderStr: preprocessedPixel.code,
    attributeNames: attributeNames,
    attributeSemantics: attributeSemantics,
  });
  shaderCache.set(cacheQuery, shaderProgramUid);
  return [shaderProgramUid, true];
}

/**
 * Creates a shader program using pre-processed shader sources.
 * This function is used when shader sources have already been updated
 * and processed through the shader compilation pipeline.
 *
 * @internal Called from WebGLStrategyWebGL2
 * @param engine - The engine instance
 * @param material - The material that will use this shader program
 * @param primitive - The geometric primitive that defines vertex attributes
 * @param updatedShaderSources - Pre-processed vertex and fragment shader sources
 * @param onError - Optional error callback function
 * @returns A tuple containing the shader program handle and a boolean indicating if it's newly created
 */
export function _createWebGLShaderProgramFromSources(
  engine: Engine,
  material: Material,
  primitive: Primitive,
  updatedShaderSources: ShaderSources,
  onError?: (message: string) => void
): [CGAPIResourceHandle, boolean] {
  const materialNode = material._materialContent;
  const { attributeNames, attributeSemantics } = _getAttributeInfo(materialNode.vertexShaderityObject!);

  const [shaderProgramUid, newOne] = __createShaderProgramWithCache(
    engine,
    material,
    primitive,
    updatedShaderSources.vertex,
    updatedShaderSources.pixel,
    attributeNames,
    attributeSemantics,
    onError
  );

  return [shaderProgramUid, newOne];
}

/**
 * Creates a shader program or retrieves it from cache if already compiled.
 * This method implements shader program caching to avoid redundant compilation
 * of identical shader combinations. The cache is stored per-Engine instance.
 *
 * @param engine - The engine instance that owns the shader cache
 * @param material - The material that will use this shader program
 * @param primitive - The geometric primitive that defines vertex attributes
 * @param vertexShader - The vertex shader source code
 * @param pixelShader - The fragment/pixel shader source code
 * @param attributeNames - Array of vertex attribute names
 * @param attributeSemantics - Array of vertex attribute semantic meanings
 * @param onError - Optional error callback function
 * @returns A tuple containing the shader program handle and a boolean indicating if it's newly created
 */
function __createShaderProgramWithCache(
  engine: Engine,
  material: Material,
  primitive: Primitive,
  vertexShader: string,
  pixelShader: string,
  attributeNames: AttributeNames,
  attributeSemantics: VertexAttributeEnum[],
  onError?: (message: string) => void
): [CGAPIResourceHandle, boolean] {
  // Use the engine's shader program cache
  const shaderCache = engine.shaderProgramCache;
  const wholeShaderText = __removeCommentsFromShader(vertexShader + pixelShader);
  let shaderProgramUid = shaderCache.get(wholeShaderText);
  if (shaderProgramUid != null) {
    return [shaderProgramUid, false];
  }

  const cgApiResourceRepository = engine.cgApiResourceRepository;
  shaderProgramUid = cgApiResourceRepository.createShaderProgram({
    config: engine.config,
    engine,
    material,
    primitive,
    vertexShaderStr: vertexShader,
    fragmentShaderStr: pixelShader,
    attributeNames: attributeNames,
    attributeSemantics: attributeSemantics,
    onError,
  });
  shaderCache.set(wholeShaderText, shaderProgramUid);
  return [shaderProgramUid, true];
}

/**
 * Removes comments from shader source code to normalize it for caching purposes.
 * This ensures that functionally identical shaders with different comments
 * are properly cached together.
 *
 * @param shader - The shader source code to process
 * @returns The shader source code with comments removed
 */
function __removeCommentsFromShader(shader: string) {
  return shader.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
}

/**
 * Extracts vertex attribute information from a Shaderity object.
 * This includes both attribute names and their semantic meanings,
 * which are essential for proper vertex buffer binding.
 *
 * @param shaderityObject - The Shaderity object containing shader reflection data
 * @returns An object containing attribute names and their corresponding semantics
 */
function _getAttributeInfo(shaderityObject: ShaderityObject) {
  const reflection = ShaderityUtilityWebGL.getAttributeReflection(shaderityObject);
  const attributeNames = reflection.names;
  const attributeSemantics = reflection.semantics;
  return { attributeNames, attributeSemantics };
}

/**
 * Generates a formatted string containing vertex attribute binding information.
 * This is primarily used for debugging and shader inspection purposes,
 * providing clear mapping between attribute names and their semantics.
 *
 * @param attributeNames - Array of vertex attribute names
 * @param attributeSemantics - Array of corresponding vertex attribute semantics
 * @returns A formatted string with attribute binding information
 */
function _outputVertexAttributeBindingInfo(attributeNames: string[], attributeSemantics: VertexAttributeEnum[]) {
  let vertexAttributesBinding = '\n// Vertex Attributes Binding Info\n';
  for (let i = 0; i < attributeNames.length; i++) {
    vertexAttributesBinding += `// ${attributeNames[i]}: ${attributeSemantics[i].str} \n`;
  }
  return vertexAttributesBinding;
}

/**
 * Sets up global shader definitions and preprocessor directives for WebGL.
 * This function configures platform-specific shader features including:
 * - WebGL version detection and GLSL ES version selection
 * - UBO (Uniform Buffer Object) support detection
 * - Multi-view rendering for WebXR
 * - Bone data type definitions
 * - Standard derivatives extension support
 *
 * @param materialTypeName - The name of the material type for debugging
 * @param primitive - The geometric primitive for context-specific definitions
 * @returns A string containing all global shader definitions
 */
function _setupGlobalShaderDefinitionWebGL(engine: Engine, materialTypeName: string, _primitive: Primitive) {
  let definitions = '';
  const webglResourceRepository = engine.webglResourceRepository;
  const glw = webglResourceRepository.currentWebGLContextWrapper as WebGLContextWrapper;
  if (glw.isWebGL2) {
    definitions += '#version 300 es\n#define GLSL_ES3\n';
    if (engine.config.isUboEnabled) {
      definitions += '#define RN_IS_UBO_ENABLED\n';
    }
  }
  definitions += `// RN_MATERIAL_TYPE_NAME: ${materialTypeName}\n`;
  if (RenderBackend.isWebGL2Backend(engine.engineState.currentRenderBackend)) {
    definitions += '#define RN_IS_WEBGL2_MODE\n';
    if (engine.config.isMultiDrawEnabled && webglResourceRepository.isInstanceSidTextureCapable) {
      definitions += '#define RN_USE_INSTANCE_SID_TEXTURE\n';
      definitions += '#define RN_USE_MATERIAL_SID_ATTRIBUTE\n';
    }
  }

  const webXRSystem = engine._webXRSystemIfEnabled;
  if (
    Is.exist(webXRSystem) &&
    webXRSystem?.isWebXRMode &&
    webglResourceRepository.isSupportMultiViewVRRendering(engine)
  ) {
    definitions += '#define WEBGL2_MULTI_VIEW\n';
  }

  // if (glw._isWebXRMode && glw.is_multiview) {
  //   definitions += '#define WEBXR_MULTI_VIEW_VIEW_NUM_2\n';
  // }

  if (glw.isWebGL2 || glw.webgl1ExtDRV) {
    definitions += '#define RN_IS_SUPPORTING_STANDARD_DERIVATIVES\n';
  }
  return definitions;
}
