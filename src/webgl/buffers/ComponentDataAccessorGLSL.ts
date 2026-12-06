import { Component, type MemberInfo } from '../../foundation/core/Component';
import { CompositionType } from '../../foundation/definitions/CompositionType';
import { ShaderType, type ShaderTypeEnum } from '../../foundation/definitions/ShaderType';
import type { Engine } from '../../foundation/system/Engine';
import type { IndexOf16Bytes } from '../../types/CommonTypes';

/**
 * method definitions for component data access for data texture-based rendering.
 * Provides GLSL functions for accessing component data through data textures.
 * @param shaderType - The shader type (VertexShader or PixelShader)
 * @returns GLSL shader code string for the component data access method definitions
 */
export function getGlslComponentDataAccessors(engine: Engine, shaderType: ShaderTypeEnum): string {
  let str = '';
  const memberInfo = Component.getMemberInfo(engine);
  memberInfo.forEach((mapMemberNameMemberInfo, componentClass) => {
    mapMemberNameMemberInfo.forEach((memberInfo, memberName) => {
      if (memberInfo.shaderType !== shaderType && memberInfo.shaderType !== ShaderType.VertexAndPixelShader) {
        return;
      }
      const componentCountPerBufferView = Component.getComponentCountPerBufferView(engine).get(componentClass) ?? 1;
      if (CompositionType.isArray(memberInfo.compositionType)) {
        processForArrayType(memberInfo, componentClass, memberName, componentCountPerBufferView);
      } else {
        processForNonArrayType(memberInfo, componentClass, memberName, componentCountPerBufferView);
      }
    });
  });

  return str;

  function processForArrayType(
    memberInfo: MemberInfo,
    componentClass: typeof Component,
    memberName: string,
    componentCountPerBufferView: number
  ) {
    let typeStr = '';
    let fetchTypeStr = '';
    switch (memberInfo.compositionType) {
      case CompositionType.Vec4Array:
        typeStr = 'vec4';
        fetchTypeStr = 'fetchVec4';
        break;
      case CompositionType.Mat4Array:
        typeStr = 'mat4';
        fetchTypeStr = 'fetchMat4';
        break;
      case CompositionType.Mat4x3Array:
        typeStr = 'mat4x3';
        fetchTypeStr = 'fetchMat4x3';
        break;
      default:
        throw new Error(`Unsupported composition type: ${memberInfo.compositionType.str}`);
    }

    const vec4SizeOfProperty: IndexOf16Bytes = memberInfo.compositionType.getVec4SizeOfProperty();

    if (memberInfo.isVariableLength === true) {
      // Each instance has its own chunk. Its location is stored in the `${memberName}Location` member,
      // whose getter is generated before this one (it is registered before the variable-length member).
      const radix = Component._variableLengthLocationRadix;
      str += `
  ${typeStr} get_${memberName}(uint instanceId, uint idxOfArray) {
    vec4 location = get_${Component._getVariableLengthLocationMemberName(memberName)}(instanceId);
    int index = int(location.x) * ${radix} + int(location.y) + ${vec4SizeOfProperty} * int(idxOfArray);
    ${typeStr} value = ${fetchTypeStr}(index);
    return value;
  }
`;
      return;
    }

    const locationOffsets_vec4_idx = Component.getLocationOffsetOfMemberOfComponent(engine, componentClass, memberName);
    const arrayLengthMap = Component.getArrayLengthOfMember(engine).get(componentClass) ?? new Map<string, number>();
    const arrayLength = arrayLengthMap.get(memberName) ?? 0;
    const arrayLengthStr = `int arrayLength = ${arrayLength};`;
    // The offsets of the buffer views are a compile-time constant. They must be declared at global scope: a local
    // array initializer runs on every call, which is expensive when a scene has many components of the class
    // (the table has one entry per buffer view, i.e. per camera for cameraComponentCountPerBufferView 1).
    const indicesName = `rnIndices_${memberName}`;
    const indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] + int(instanceIdInBufferView) * ${vec4SizeOfProperty} * arrayLength + ${vec4SizeOfProperty} * int(idxOfArray);`; // vec4_idx
    let conversionStr = '';
    if (memberInfo.convertToBool) {
      conversionStr = 'return (value > 0.5) ? true : false;';
    }
    str += `
  const int ${indicesName}[${locationOffsets_vec4_idx.length}] = int[${locationOffsets_vec4_idx.length}](${locationOffsets_vec4_idx.join(', ')});
  ${memberInfo.convertToBool ? 'bool' : typeStr} get_${memberName}(uint instanceId, uint idxOfArray) {
    uint instanceIdOfBufferViews = instanceId / ${componentCountPerBufferView}u;
    uint instanceIdInBufferView = instanceId % ${componentCountPerBufferView}u;
    ${arrayLengthStr}
    ${indexStr}
    ${typeStr} value = ${fetchTypeStr}(index);
    ${memberInfo.convertToBool ? conversionStr : 'return value;'}
  }
`;
  }
  function processForNonArrayType(
    memberInfo: MemberInfo,
    componentClass: typeof Component,
    memberName: string,
    componentCountPerBufferView: number
  ) {
    let typeStr = '';
    let fetchTypeStr = '';
    switch (memberInfo.compositionType) {
      case CompositionType.Mat4:
        typeStr = 'mat4';
        fetchTypeStr = 'fetchMat4';
        break;
      case CompositionType.Mat3:
        typeStr = 'mat3';
        fetchTypeStr = 'fetchMat3No16BytesAligned';
        break;
      case CompositionType.Vec4:
        typeStr = 'vec4';
        fetchTypeStr = 'fetchVec4';
        break;
      case CompositionType.Vec3:
        typeStr = 'vec3';
        fetchTypeStr = 'fetchVec3No16BytesAligned';
        break;
      case CompositionType.Scalar:
        typeStr = 'float';
        fetchTypeStr = 'fetchScalarNo16BytesAligned';
        break;
      default:
        throw new Error(`Unsupported composition type: ${memberInfo.compositionType.str}`);
    }

    const locationOffsets_vec4_idx = Component.getLocationOffsetOfMemberOfComponent(engine, componentClass, memberName);
    const indicesName = `rnIndices_${memberName}`;
    let indexStr = '';
    switch (memberInfo.compositionType) {
      case CompositionType.Mat4:
        indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] + 4 * int(instanceIdInBufferView);`; // vec4_idx
        break;
      case CompositionType.Mat3:
        indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] * 4 + 9 * int(instanceIdInBufferView);`; // scalar_idx
        break;
      case CompositionType.Vec4:
        indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] + 1 * int(instanceIdInBufferView);`; // vec4_idx
        break;
      case CompositionType.Vec3:
        indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] * 4 + 3 * int(instanceIdInBufferView);`; // scalar_idx
        break;
      case CompositionType.Scalar:
        indexStr = `int index = ${indicesName}[instanceIdOfBufferViews] * 4 + 1 * int(instanceIdInBufferView);`; // scalar_idx
        break;
      default:
        throw new Error(`Unsupported composition type: ${memberInfo.compositionType.str}`);
    }
    let conversionStr = '';
    if (memberInfo.convertToBool) {
      conversionStr = 'return (value > 0.5) ? true : false;';
    }
    // Global const, for the same reason as in processForArrayType.
    str += `
  const int ${indicesName}[${locationOffsets_vec4_idx.length}] = int[${locationOffsets_vec4_idx.length}](${locationOffsets_vec4_idx.join(', ')});
  ${memberInfo.convertToBool ? 'bool' : typeStr} get_${memberName}(uint instanceId) {
    uint instanceIdOfBufferViews = instanceId / ${componentCountPerBufferView}u;
    uint instanceIdInBufferView = instanceId % ${componentCountPerBufferView}u;
    ${indexStr}
    ${typeStr} value = ${fetchTypeStr}(index);
    ${memberInfo.convertToBool ? conversionStr : 'return value;'}
  }
`;
  }
}
