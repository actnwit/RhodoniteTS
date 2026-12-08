import{Component as d}from"../../foundation/core/Component.js";import{CompositionType as r}from"../../foundation/definitions/CompositionType.js";import{ShaderType as T}from"../../foundation/definitions/ShaderType.js";function L(p,x){let u="";return d.getMemberInfo(p).forEach((e,a)=>{e.forEach((n,c)=>{var i;if(n.shaderType!==x&&n.shaderType!==T.VertexAndPixelShader)return;let t=(i=d.getComponentCountPerBufferView(p).get(a))!=null?i:1;r.isArray(n.compositionType)?V(n,a,c,t):B(n,a,c,t)})}),u;function V(e,a,n,c){var h,g;let t="",i="";switch(e.compositionType){case r.Vec4Array:t="vec4",i="fetchVec4";break;case r.Mat4Array:t="mat4",i="fetchMat4";break;case r.Mat4x3Array:t="mat4x3",i="fetchMat4x3";break;default:throw new Error(`Unsupported composition type: ${e.compositionType.str}`)}let s=e.compositionType.getVec4SizeOfProperty();if(e.isVariableLength===!0){let O=d._variableLengthLocationRadix;u+=`
  ${t} get_${n}(uint instanceId, uint idxOfArray) {
    vec4 location = get_${d._getVariableLengthLocationMemberName(n)}(instanceId);
    int index = int(location.x) * ${O} + int(location.y) + ${s} * int(idxOfArray);
    ${t} value = ${i}(index);
    return value;
  }
`;return}let o=d.getLocationOffsetOfMemberOfComponent(p,a,n),w=`int arrayLength = ${(g=((h=d.getArrayLengthOfMember(p).get(a))!=null?h:new Map).get(n))!=null?g:0};`,l=`rnIndices_${n}`,I=`int index = ${l}[instanceIdOfBufferViews] + int(instanceIdInBufferView) * ${s} * arrayLength + ${s} * int(idxOfArray);`,$="";e.convertToBool&&($="return (value > 0.5) ? true : false;"),u+=`
  const int ${l}[${o.length}] = int[${o.length}](${o.join(", ")});
  ${e.convertToBool?"bool":t} get_${n}(uint instanceId, uint idxOfArray) {
    uint instanceIdOfBufferViews = instanceId / ${c}u;
    uint instanceIdInBufferView = instanceId % ${c}u;
    ${w}
    ${I}
    ${t} value = ${i}(index);
    ${e.convertToBool?$:"return value;"}
  }
`}function B(e,a,n,c){let t="",i="";switch(e.compositionType){case r.Mat4:t="mat4",i="fetchMat4";break;case r.Mat3:t="mat3",i="fetchMat3No16BytesAligned";break;case r.Vec4:t="vec4",i="fetchVec4";break;case r.Vec3:t="vec3",i="fetchVec3No16BytesAligned";break;case r.Scalar:t="float",i="fetchScalarNo16BytesAligned";break;default:throw new Error(`Unsupported composition type: ${e.compositionType.str}`)}let s=d.getLocationOffsetOfMemberOfComponent(p,a,n),o=`rnIndices_${n}`,f="";switch(e.compositionType){case r.Mat4:f=`int index = ${o}[instanceIdOfBufferViews] + 4 * int(instanceIdInBufferView);`;break;case r.Mat3:f=`int index = ${o}[instanceIdOfBufferViews] * 4 + 9 * int(instanceIdInBufferView);`;break;case r.Vec4:f=`int index = ${o}[instanceIdOfBufferViews] + 1 * int(instanceIdInBufferView);`;break;case r.Vec3:f=`int index = ${o}[instanceIdOfBufferViews] * 4 + 3 * int(instanceIdInBufferView);`;break;case r.Scalar:f=`int index = ${o}[instanceIdOfBufferViews] * 4 + 1 * int(instanceIdInBufferView);`;break;default:throw new Error(`Unsupported composition type: ${e.compositionType.str}`)}let y="";e.convertToBool&&(y="return (value > 0.5) ? true : false;"),u+=`
  const int ${o}[${s.length}] = int[${s.length}](${s.join(", ")});
  ${e.convertToBool?"bool":t} get_${n}(uint instanceId) {
    uint instanceIdOfBufferViews = instanceId / ${c}u;
    uint instanceIdInBufferView = instanceId % ${c}u;
    ${f}
    ${t} value = ${i}(index);
    ${e.convertToBool?y:"return value;"}
  }
`}}export{L as getGlslComponentDataAccessors};
