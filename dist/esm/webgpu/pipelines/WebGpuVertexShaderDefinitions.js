import{BlendShapeComponent as O}from"../../foundation/components/BlendShape/BlendShapeComponent.js";import{Component as d}from"../../foundation/core/Component.js";import{CompositionType as i}from"../../foundation/definitions/CompositionType.js";import{ShaderType as P}from"../../foundation/definitions/ShaderType.js";import{Primitive as B}from"../../foundation/geometry/Primitive.js";function D(f,l){let p="";return d.getMemberInfo(f).forEach((e,a)=>{e.forEach((t,n)=>{var o;if(t.shaderType!==l&&t.shaderType!==P.VertexAndPixelShader)return;let r=(o=d.getComponentCountPerBufferView(f).get(a))!=null?o:1;i.isArray(t.compositionType)?$(t,a,n,r):h(t,a,n,r)})}),p;function $(e,a,t,n){var v,S;let r="",o="";switch(e.compositionType){case i.Vec4Array:r="vec4<f32>",o="fetchVec4";break;case i.Mat4Array:r="mat4x4<f32>",o="fetchMat4";break;case i.Mat4x3Array:r="mat4x3<f32>",o="fetchMat4x3";break;default:throw new Error(`Unsupported composition type: ${e.compositionType.str}`)}let c=e.compositionType.getVec4SizeOfProperty();if(e.isVariableLength===!0){let I=d._variableLengthLocationRadix;p+=`
  fn get_${t}(instanceId: u32, idxOfArray: u32) -> ${r} {
    let location = get_${d._getVariableLengthLocationMemberName(t)}(instanceId);
    let index: u32 = u32(location.x) * ${I}u + u32(location.y) + ${c}u * idxOfArray;
    let value = ${o}(index);
    return value;
  }
  `;return}let s=d.getLocationOffsetOfMemberOfComponent(f,a,t),m=`let arrayLength: u32 = ${(S=(v=d.getArrayLengthOfMember(f).get(a))==null?void 0:v.get(t))!=null?S:0}u;`,g=`rnIndices_${t}`,M=`${g}[instanceIdOfBufferViews] + instanceIdInBufferView * ${c}u * arrayLength + ${c}u * idxOfArray;`,x="";e.convertToBool&&(x="if (value > 0.5) { return true; } else { return false; }"),p+=`
  const ${g}: array<u32, ${s.length}> = array<u32, ${s.length}>(${s.map(I=>`${I}u`).join(", ")});
  fn get_${t}(instanceId: u32, idxOfArray: u32) -> ${e.convertToBool?"bool":r} {
    let instanceIdOfBufferViews = instanceId / ${n};
    let instanceIdInBufferView = instanceId % ${n};
    ${m}
    let index: u32 = ${M};
    let value = ${o}(index);
    ${e.convertToBool?x:"return value;"}
  }
  `}function h(e,a,t,n){let r="",o="";switch(e.compositionType){case i.Mat4:r="mat4x4<f32>",o="fetchMat4";break;case i.Mat3:r="mat3x3<f32>",o="fetchMat3No16BytesAligned";break;case i.Vec4:r="vec4<f32>",o="fetchVec4";break;case i.Vec3:r="vec3<f32>",o="fetchVec3No16BytesAligned";break;case i.Scalar:r="f32",o="fetchScalarNo16BytesAligned";break;default:throw new Error(`Unsupported composition type: ${e.compositionType.str}`)}let c=d.getLocationOffsetOfMemberOfComponent(f,a,t),s=`rnIndices_${t}`,u="";switch(e.compositionType){case i.Mat4:u=`${s}[instanceIdOfBufferViews] + 4u * instanceIdInBufferView;`;break;case i.Mat3:u=`${s}[instanceIdOfBufferViews] * 4u + 9u * instanceIdInBufferView;`;break;case i.Vec4:u=`${s}[instanceIdOfBufferViews] + 1u * instanceIdInBufferView;`;break;case i.Vec3:u=`${s}[instanceIdOfBufferViews] * 4u + 3u * instanceIdInBufferView;`;break;case i.Scalar:u=`${s}[instanceIdOfBufferViews] * 4u + 1u * instanceIdInBufferView;`;break;default:throw new Error(`Unsupported composition type: ${e.compositionType.str}`)}let m="";e.convertToBool&&(m="if (value > 0.5) { return true; } else { return false; }"),p+=`
  const ${s}: array<u32, ${c.length}> = array<u32, ${c.length}>(${c.map(g=>`${g}u`).join(", ")});
  fn get_${t}(instanceId: u32) -> ${e.convertToBool?"bool":r} {
    let instanceIdOfBufferViews = instanceId / ${n};
    let instanceIdInBufferView = instanceId % ${n};
    let index: u32 = ${u};
    let value = ${o}(index);
    ${e.convertToBool?m:"return value;"}
  }
  `}}function _(f){let l=B.getMorphUniformDataTargetNumbers(),p=`
    const rnMorphUniformDataTargetNumbers: array<u32, ${l.length}> = array<u32, ${l.length}>(${l.map(n=>`${n}u`).join(", ")});
    `,y=B.getMorphUniformDataOffsets(),$=`
    const rnMorphUniformDataOffsets: array<u32, ${y.length}> = array<u32, ${y.length}>(${y.map(n=>`${n}u`).join(", ")});
    `,h=O.getOffsetsInUniform(f),e=`
    const rnBlendShapeUniformDataOffsets: array<u32, ${h.length}> = array<u32, ${h.length}>(${h.map(n=>`${n}u`).join(", ")});
    `,a=f._isPreviousMorphWeightsEnabled?`
    fn get_previousMorphedPosition(vertexId: u32, basePosition: vec3<f32>, blendShapeComponentSID: u32) -> vec3<f32> {
      let currentPrimitiveIdx = uniformDrawParameters.currentPrimitiveIdx;
      let offsetInUniform = rnMorphUniformDataOffsets[currentPrimitiveIdx];
      let offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID] + ${O._getPreviousMorphWeightsOffset(f)}u;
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
    }`:"";return`

    #ifdef RN_IS_VERTEX_SHADER
    #ifdef RN_IS_MORPHING
    ${p}
    ${$}
    ${e}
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
    ${a}
    #endif
  #endif
    `}export{_ as getMorphedPositionGetter,D as getVertexShaderMethodDefinitions_storageBuffer};
