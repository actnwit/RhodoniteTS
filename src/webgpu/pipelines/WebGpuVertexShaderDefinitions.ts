import { BlendShapeComponent } from '../../foundation/components/BlendShape/BlendShapeComponent';
import { Component, type MemberInfo } from '../../foundation/core/Component';
import { CompositionType } from '../../foundation/definitions/CompositionType';
import { ShaderType, type ShaderTypeEnum } from '../../foundation/definitions/ShaderType';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Engine } from '../../foundation/system/Engine';
import type { IndexOf16Bytes } from '../../types/CommonTypes';

/**
 * Generates vertex shader method definitions for storage buffer access.
 * These methods provide standardized access to transform matrices, visibility flags,
 * and morphing functionality in vertex shaders.
 *
 * @returns WGSL shader code containing helper functions for storage buffer access
 */
export function getVertexShaderMethodDefinitions_storageBuffer(engine: Engine, shaderType: ShaderTypeEnum) {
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
        typeStr = 'vec4<f32>';
        fetchTypeStr = 'fetchVec4';
        break;
      case CompositionType.Mat4Array:
        typeStr = 'mat4x4<f32>';
        fetchTypeStr = 'fetchMat4';
        break;
      case CompositionType.Mat4x3Array:
        typeStr = 'mat4x3<f32>';
        fetchTypeStr = 'fetchMat4x3';
        break;
      default:
        throw new Error(`Unsupported composition type: ${memberInfo.compositionType.str}`);
    }
    const vec4SizeOfProperty: IndexOf16Bytes = memberInfo.compositionType.getVec4SizeOfProperty();

    if (memberInfo.isVariableLength === true) {
      // Each instance has its own chunk. Its location is stored in the `${memberName}Location` member.
      const radix = Component._variableLengthLocationRadix;
      str += `
  fn get_${memberName}(instanceId: u32, idxOfArray: u32) -> ${typeStr} {
    let location = get_${Component._getVariableLengthLocationMemberName(memberName)}(instanceId);
    let index: u32 = u32(location.x) * ${radix}u + u32(location.y) + ${vec4SizeOfProperty}u * idxOfArray;
    let value = ${fetchTypeStr}(index);
    return value;
  }
  `;
      return;
    }

    const locationOffsets_vec4_idx = Component.getLocationOffsetOfMemberOfComponent(engine, componentClass, memberName);
    const arrayLength = Component.getArrayLengthOfMember(engine).get(componentClass)?.get(memberName) ?? 0;
    const arrayLengthStr = `let arrayLength: u32 = ${arrayLength}u;`;
    // The offsets of the buffer views are a compile-time constant. They must be declared at module scope: a
    // var<function> array is initialized on every call, which is expensive when a scene has many components of
    // the class (the table has one entry per buffer view, i.e. per camera for cameraComponentCountPerBufferView 1).
    const indicesName = `rnIndices_${memberName}`;
    const indexStr = `${indicesName}[instanceIdOfBufferViews] + instanceIdInBufferView * ${vec4SizeOfProperty}u * arrayLength + ${vec4SizeOfProperty}u * idxOfArray;`; // vec4_idx
    let conversionStr = '';
    if (memberInfo.convertToBool) {
      conversionStr = 'if (value > 0.5) { return true; } else { return false; }';
    }
    str += `
  const ${indicesName}: array<u32, ${locationOffsets_vec4_idx.length}> = array<u32, ${locationOffsets_vec4_idx.length}>(${locationOffsets_vec4_idx.map(offset => `${offset}u`).join(', ')});
  fn get_${memberName}(instanceId: u32, idxOfArray: u32) -> ${memberInfo.convertToBool ? 'bool' : typeStr} {
    let instanceIdOfBufferViews = instanceId / ${componentCountPerBufferView};
    let instanceIdInBufferView = instanceId % ${componentCountPerBufferView};
    ${arrayLengthStr}
    let index: u32 = ${indexStr};
    let value = ${fetchTypeStr}(index);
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
        typeStr = 'mat4x4<f32>';
        fetchTypeStr = 'fetchMat4';
        break;
      case CompositionType.Mat3:
        typeStr = 'mat3x3<f32>';
        fetchTypeStr = 'fetchMat3No16BytesAligned';
        break;
      case CompositionType.Vec4:
        typeStr = 'vec4<f32>';
        fetchTypeStr = 'fetchVec4';
        break;
      case CompositionType.Vec3:
        typeStr = 'vec3<f32>';
        fetchTypeStr = 'fetchVec3No16BytesAligned';
        break;
      case CompositionType.Scalar:
        typeStr = 'f32';
        fetchTypeStr = 'fetchScalarNo16BytesAligned';
        break;
      default:
        throw new Error(`Unsupported composition type: ${memberInfo.compositionType.str}`);
    }

    const locationOffsets = Component.getLocationOffsetOfMemberOfComponent(engine, componentClass, memberName);
    const indicesName = `rnIndices_${memberName}`;
    let indexStr = '';
    switch (memberInfo.compositionType) {
      case CompositionType.Mat4:
        indexStr = `${indicesName}[instanceIdOfBufferViews] + 4u * instanceIdInBufferView;`;
        break;
      case CompositionType.Mat3:
        indexStr = `${indicesName}[instanceIdOfBufferViews] * 4u + 9u * instanceIdInBufferView;`;
        break;
      case CompositionType.Vec4:
        indexStr = `${indicesName}[instanceIdOfBufferViews] + 1u * instanceIdInBufferView;`;
        break;
      case CompositionType.Vec3:
        indexStr = `${indicesName}[instanceIdOfBufferViews] * 4u + 3u * instanceIdInBufferView;`;
        break;
      case CompositionType.Scalar:
        indexStr = `${indicesName}[instanceIdOfBufferViews] * 4u + 1u * instanceIdInBufferView;`;
        break;
      default:
        throw new Error(`Unsupported composition type: ${memberInfo.compositionType.str}`);
    }
    let conversionStr = '';
    if (memberInfo.convertToBool) {
      conversionStr = 'if (value > 0.5) { return true; } else { return false; }';
    }
    // Module-scope const, for the same reason as in processForArrayType.
    str += `
  const ${indicesName}: array<u32, ${locationOffsets.length}> = array<u32, ${locationOffsets.length}>(${locationOffsets.map(offset => `${offset}u`).join(', ')});
  fn get_${memberName}(instanceId: u32) -> ${memberInfo.convertToBool ? 'bool' : typeStr} {
    let instanceIdOfBufferViews = instanceId / ${componentCountPerBufferView};
    let instanceIdInBufferView = instanceId % ${componentCountPerBufferView};
    let index: u32 = ${indexStr};
    let value = ${fetchTypeStr}(index);
    ${memberInfo.convertToBool ? conversionStr : 'return value;'}
  }
  `;
  }
}

/**
 * Generates the morphed position getters (blend shapes) used by the vertex shaders.
 * With `Engine._isPreviousMorphWeightsEnabled`, it also declares the getter of the previous frame's morphed
 * position for the motion vectors of temporal anti-aliasing.
 */
export function getMorphedPositionGetter(engine: Engine): string {
  const morphUniformDataTargetNumbers = Primitive.getMorphUniformDataTargetNumbers();
  const morphUniformDataTargetNumbersStr = `
    const rnMorphUniformDataTargetNumbers: array<u32, ${morphUniformDataTargetNumbers.length}> = array<u32, ${morphUniformDataTargetNumbers.length}>(${morphUniformDataTargetNumbers.map(num => `${num}u`).join(', ')});
    `;
  const morphUniformDataOffsets = Primitive.getMorphUniformDataOffsets();
  const morphUniformDataOffsetsStr = `
    const rnMorphUniformDataOffsets: array<u32, ${morphUniformDataOffsets.length}> = array<u32, ${morphUniformDataOffsets.length}>(${morphUniformDataOffsets.map(offset => `${offset}u`).join(', ')});
    `;
  const blendShapeUniformDataOffsets = BlendShapeComponent.getOffsetsInUniform(engine);
  const blendShapeUniformDataOffsetsStr = `
    const rnBlendShapeUniformDataOffsets: array<u32, ${blendShapeUniformDataOffsets.length}> = array<u32, ${blendShapeUniformDataOffsets.length}>(${blendShapeUniformDataOffsets.map(offset => `${offset}u`).join(', ')});
    `;

  // The morphed position with the weights of the previous frame (motion vectors of temporal anti-aliasing).
  const previousMorphedPositionStr = engine._isPreviousMorphWeightsEnabled
    ? `
    fn get_previousMorphedPosition(vertexId: u32, basePosition: vec3<f32>, blendShapeComponentSID: u32) -> vec3<f32> {
      let currentPrimitiveIdx = uniformDrawParameters.currentPrimitiveIdx;
      let offsetInUniform = rnMorphUniformDataOffsets[currentPrimitiveIdx];
      let offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID] + ${BlendShapeComponent._getPreviousMorphWeightsOffset(engine)}u;
      var position = basePosition;
      let scalar_idx = 3u * vertexId;
      for (var i=0u; i<rnMorphUniformDataTargetNumbers[currentPrimitiveIdx]; i++) {
        let idx = offsetInUniform + i;
        let offsets = uniformMorphOffsets.data[ idx / 4u];
        let offsetPosition = offsets[idx % 4u];
        let basePosIn4bytes = offsetPosition * 4u + scalar_idx;
        let addPos = fetchVec3No16BytesAlignedFromBlendShapeBuffer(basePosIn4bytes);
        let idx2 = offsetInUniform2 + i;
        let morphWeights: vec4f = uniformMorphWeights.data[ idx2 / 4u];
        position += addPos * morphWeights[idx2 % 4u];
      }
      return position;
    }`
    : '';
  const morphingStr = `

    #ifdef RN_IS_VERTEX_SHADER
    #ifdef RN_IS_MORPHING
    ${morphUniformDataTargetNumbersStr}
    ${morphUniformDataOffsetsStr}
    ${blendShapeUniformDataOffsetsStr}
    fn get_position(vertexId: u32, basePosition: vec3<f32>, blendShapeComponentSID: u32) -> vec3<f32> {
      let currentPrimitiveIdx = uniformDrawParameters.currentPrimitiveIdx;
      let offsetInUniform = rnMorphUniformDataOffsets[currentPrimitiveIdx];
      let offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID];
      var position = basePosition;
      let scalar_idx = 3u * vertexId;
      for (var i=0u; i<rnMorphUniformDataTargetNumbers[currentPrimitiveIdx]; i++) {
        let idx = offsetInUniform + i;
        let offsets = uniformMorphOffsets.data[ idx / 4u];
        let offsetPosition = offsets[idx % 4u];

        let basePosIn4bytes = offsetPosition * 4u + scalar_idx;
        let addPos = fetchVec3No16BytesAlignedFromBlendShapeBuffer(basePosIn4bytes);

        let idx2 = offsetInUniform2 + i;
        let morphWeights: vec4f = uniformMorphWeights.data[ idx2 / 4u];
        let morphWeight: f32 = morphWeights[idx2 % 4u];

        position += addPos * morphWeight;
      }

      return position;
    }
    ${previousMorphedPositionStr}
    #endif
  #endif
    `;

  return morphingStr;
}
