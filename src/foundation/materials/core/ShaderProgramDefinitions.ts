import { Component } from '../../core/Component';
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
export function getMaterialShaderDefinitions(material: Material, vertexAttributeDefines: string, header = ''): string {
  let definitions = header;
  definitions += material._materialContent.getDefinitions();
  const shaderDefines = material.getShaderDefines();
  for (const shaderDefine of shaderDefines) {
    definitions += `#define ${shaderDefine}\n`;
  }
  definitions += vertexAttributeDefines;
  return definitions;
}

/**
 * Returns the alpha mode definitions of a material, which only the pixel shader gets.
 */
export function getAlphaModeShaderDefinitions(material: Material): string {
  let alphaMode = '';
  if (material.isBlend()) {
    alphaMode += '#define RN_IS_ALPHA_MODE_BLEND\n';
  }
  if (material.isMask()) {
    alphaMode += '#define RN_IS_ALPHA_MODE_MASK\n';
  }
  return alphaMode;
}

/**
 * Returns the start of the key of the engine's shader program cache: the state that every backend's shader depends
 * on. The backends append the rest of their inputs.
 *
 * @param engine - The engine
 * @param material - The material
 * @param vertexAttributeDefines - The definitions returned by {@link getVertexAttributeDefines}
 * @param definitions - The definitions returned by {@link getMaterialShaderDefinitions}
 */
export function getShaderProgramCacheKeyPrefix(
  engine: Engine,
  material: Material,
  vertexAttributeDefines: string,
  definitions: string
): string {
  return (
    Component.getStateVersion(engine) +
    engine.materialRepository._getBufferViewVersion(material.__materialTypeName) +
    material.__materialTypeName +
    material._materialContent.getMaterialSemanticsVariantName() +
    vertexAttributeDefines +
    material._getFingerPrint() +
    definitions
  );
}

/**
 * Generates preprocessor definitions based on vertex attributes present in a primitive.
 * This function analyzes the vertex attributes of a primitive and creates corresponding
 * shader preprocessor definitions that enable attribute-specific code paths in shaders.
 * It also handles special cases like morphing targets and instancing.
 *
 * @param primitive - The geometric primitive to analyze for vertex attributes
 * @returns A string containing all relevant vertex attribute preprocessor definitions
 */
export function getVertexAttributeDefines(primitive: Primitive): string {
  let vertexAttributeDefines = '';
  const attributeSemantics = primitive.attributeSemantics;
  for (const attributeSemantic of attributeSemantics) {
    if (attributeSemantic.indexOf('POSITION') !== -1) {
      vertexAttributeDefines += '#define RN_USE_POSITION\n';
      const accessor = primitive.getAttribute(attributeSemantic);
      if (accessor!.componentType.isFloatingPoint()) {
        vertexAttributeDefines += '#define RN_USE_POSITION_FLOAT\n';
      } else if (accessor!.componentType.isInteger()) {
        vertexAttributeDefines += '#define RN_USE_POSITION_INT\n';
      } else {
        vertexAttributeDefines += '#define RN_USE_POSITION_UINT\n';
      }
    }
    if (attributeSemantic.indexOf('NORMAL') !== -1) {
      vertexAttributeDefines += '#define RN_USE_NORMAL\n';
    }
    if (attributeSemantic.indexOf('TANGENT') !== -1) {
      vertexAttributeDefines += '#define RN_USE_TANGENT\n';
    }
    if (attributeSemantic.indexOf('TEXCOORD_0') !== -1) {
      vertexAttributeDefines += '#define RN_USE_TEXCOORD_0\n';
    }
    if (attributeSemantic.indexOf('TEXCOORD_1') !== -1) {
      vertexAttributeDefines += '#define RN_USE_TEXCOORD_1\n';
    }
    if (attributeSemantic.indexOf('COLOR_0') !== -1) {
      vertexAttributeDefines += '#define RN_USE_COLOR_0\n';
      const accessor = primitive.getAttribute(attributeSemantic);
      if (accessor!.normalized) {
        // A normalized integer attribute is bound with a unorm/snorm WebGPU vertex format,
        // so the shader receives floats in the [0, 1] / [-1, 1] range.
        vertexAttributeDefines += '#define RN_USE_COLOR_0_FLOAT\n';
      } else if (accessor!.componentType.isFloatingPoint()) {
        vertexAttributeDefines += '#define RN_USE_COLOR_0_FLOAT\n';
      } else if (accessor!.componentType.isInteger()) {
        vertexAttributeDefines += '#define RN_USE_COLOR_0_INT\n';
      } else {
        vertexAttributeDefines += '#define RN_USE_COLOR_0_UINT\n';
      }
    }
    if (attributeSemantic.indexOf('JOINTS_0') !== -1) {
      vertexAttributeDefines += '#define RN_USE_JOINTS_0\n';
    }
    if (attributeSemantic.indexOf('WEIGHTS_0') !== -1) {
      vertexAttributeDefines += '#define RN_USE_WEIGHTS_0\n';
    }
    if (attributeSemantic.indexOf('FACE_NORMAL') !== -1) {
      vertexAttributeDefines += '#define RN_USE_FACE_NORMAL\n';
    }
    if (attributeSemantic.indexOf('BARY_CENTRIC_COORD') !== -1) {
      vertexAttributeDefines += '#define RN_USE_BARY_CENTRIC_COORD\n';
    }
    if (attributeSemantic.indexOf('TEXCOORD_2') !== -1) {
      vertexAttributeDefines += '#define RN_USE_TEXCOORD_2\n';
    }
  }
  if (primitive.targets != null && primitive.targets.length > 0) {
    vertexAttributeDefines += '#define RN_IS_MORPHING\n';
  }

  vertexAttributeDefines += '#define RN_USE_INSTANCE\n';
  return vertexAttributeDefines;
}
