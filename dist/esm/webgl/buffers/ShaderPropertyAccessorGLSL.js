import{ComponentType as m}from"../../foundation/definitions/ComponentType.js";import{CompositionType as i}from"../../foundation/definitions/CompositionType.js";import{Logger as d}from"../../foundation/misc/Logger.js";import{getGlobalPropertyOffset as y,getMaterialPropertyOffsets as g,getShaderPropertyFetch as h,getShaderPropertyStrides as S}from"../../foundation/renderer/ShaderPropertyLayout.js";var I=new Map([[i.Vec4,"highp vec4"],[i.Vec4Array,"highp vec4"],[i.Vec3Array,"vec3"],[i.Vec2Array,"highp vec2"],[i.Mat4,"mat4"],[i.Mat4Array,"mat4"],[i.Mat3,"mat3"],[i.Mat3Array,"mat3"],[i.Mat2,"mat2"],[i.Mat2Array,"mat2"],[i.Mat4x3Array,"mat4x3"]]);function v(t,e){let{vec4Size:n,scalarSize:r,instanceSize:a,instanceSizeInScalar:o}=t;return t.isArray?`int vec4_idx = ${e.vec4} + ${a} * ${e.instance} + ${n} * int(idxOfArray);
int scalar_idx = ${e.scalar} + ${o} * ${e.instance} + ${r} * int(idxOfArray);
`:`int vec4_idx = ${e.vec4} + ${a} * ${e.instance};
`}function l(t,e){return t.componentType===m.Int?`        int val = int(${e});`:t.componentType===m.Bool?`        bool val = bool(${e});`:`       float val = ${e};`}function x(t){let e=h(t.compositionType);if(e==null)return"";let n=`${e.functionName}(${e.index})`,r=t.componentType===m.Int?"i":"";switch(t.compositionType){case i.Vec3:return`        vec4 col0 = ${n};
        highp ${r}vec3 val = ${r}vec3(col0.xyz);`;case i.Vec2:return`        highp vec4 col0 = ${n};
        highp ${r}vec2 val = ${r}vec2(col0.xy);`;case i.Scalar:return`        vec4 col0 = ${n};
${l(t,"col0.x")}`;case i.ScalarArray:return`        float col0 = ${n};
${l(t,"col0")}`;default:return`        ${I.get(t.compositionType)} val = ${n};
`}}function u(t,e,n){let r=t.compositionType.getGlslStr(t.componentType),a=i.isTexture(t.compositionType),o=t.semantic.replace(".","_"),c="";if(t.needUniformInDataTextureMode||a){let s=t.arrayLength?`[${t.arrayLength}]`:"";c=`  uniform ${r} u_${o}${s};
`}if(a)return c;if(t.needUniformInDataTextureMode){let s=t.arrayLength?"[idxOfArray]":"";return`${c}
${r} get_${o}(highp uint _instanceId, const uint idxOfArray) {
  return u_${o}${s};
}
`}let p=v(S(t),n);return`${c}
${e(r,o,p)}${x(t)}
  return val;
}
`}function V(t,e,n){let r=g(t,e,n.semantic),a=t.materialRepository._getMaterialCountPerBufferView(e),c=`rnOffsets_${n.semantic.replace(".","_")}`,p=`const int ${c}[${r.length}] = int[${r.length}](${r.join(", ")});`;return u(n,(s,f,$)=>`
${p}
${s} get_${f}(highp uint _instanceId, const uint idxOfArray) {
  uint instanceId = _instanceId;
  uint instanceIdOfBufferViews = instanceId / ${a}u;
  uint instanceIdInBufferView = instanceId % ${a}u;
  ${$}
  `,{vec4:`${c}[instanceIdOfBufferViews]`,scalar:`${c}[instanceIdOfBufferViews] * 4`,instance:"int(instanceIdInBufferView)"})}function M(t,e){let n=y(t,e.semantic);return n===-1&&d.default.error("Could not get the location offset of the property."),u(e,(r,a,o)=>`
${r} get_${a}(highp uint _instanceId, const uint idxOfArray) {
  int instanceId = int(_instanceId);
  ${o}
  `,{vec4:`${n}`,scalar:`${n*4}`,instance:"instanceId"})}export{M as getGlslGlobalPropertyAccessor,V as getGlslMaterialPropertyAccessor};
