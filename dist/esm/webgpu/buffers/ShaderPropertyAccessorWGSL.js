import{ComponentType as l}from"../../foundation/definitions/ComponentType.js";import{CompositionType as i}from"../../foundation/definitions/CompositionType.js";import{getTextureAndSamplerNames as d}from"../../foundation/helpers/ShaderHelper.js";import{Logger as y}from"../../foundation/misc/Logger.js";import{getGlobalPropertyOffset as S,getMaterialPropertyOffsets as x,getShaderPropertyFetch as I,getShaderPropertyStrides as h}from"../../foundation/renderer/ShaderPropertyLayout.js";function T(t,e){let{vec4Size:r,scalarSize:n,instanceSize:a,instanceSizeInScalar:s}=t;return t.isArray?`  let vec4_idx: u32 = ${e.vec4} + ${a} * ${e.instance} + ${r}u * idxOfArray;
  let scalar_idx: u32 = ${e.scalar} + ${s} * ${e.instance} + ${n}u * idxOfArray;
`:`  let vec4_idx: u32 = ${e.vec4} + ${a}u * ${e.instance};
`}function u(t,e){switch(t.componentType){case l.Int:return`  let val = i32(${e});`;case l.UnsignedInt:return`  let val = u32(${e});`;case l.Bool:return`  let val = ${e} >= 0.5;`;default:return`  let val = ${e};`}}function v(t,e){let r=I(t.compositionType);if(r==null)return"";let n=`${r.functionName}(${r.index})`;switch(t.compositionType){case i.Vec3:return`  let col0 = ${n};
  let val = ${e}(col0.xyz);`;case i.Vec2:return`  let col0 = ${n};
  let val = ${e}(col0.xy);`;case i.Scalar:return`  let col0 = ${n};
${u(t,"col0.x")}`;case i.ScalarArray:return`  let col0 = ${n};
${u(t,"col0")}`;default:return`  let val = ${n};
`}}function m(t,e){let r="texture_2d<f32>";t.compositionType===i.TextureCube?r="texture_cube<f32>":t.compositionType===i.Texture2DArray&&(r="texture_2d_array<f32>");let{textureName:n,samplerName:a}=d(e);return`
@group(1) @binding(${t.initialValue[0]}) var ${n}: ${r};
@group(2) @binding(${t.initialValue[0]}) var ${a}: sampler;
`}function p(t,e,r){let n=t.compositionType.toWGSLType(t.componentType),a=t.semantic.replace(".","_"),s=T(h(t),r);return`${e(n,a,s)}${v(t,n)}
  return val;
}
`}function O(t,e,r){let n=r.semantic.replace(".","_");if(i.isTexture(r.compositionType))return m(r,n);let a=x(t,e,r.semantic),s=t.materialRepository._getMaterialCountPerBufferView(e),o=`rnOffsets_${n}`,f=`const ${o}: array<u32, ${a.length}> = array<u32, ${a.length}>(${a.map(c=>`${c}u`).join(", ")});`;return p(r,(c,g,$)=>`
${f}
fn get_${g}(instanceId: u32, idxOfArray: u32) -> ${c} {
  let instanceIdOfBufferViews = instanceId / ${s};
  let instanceIdInBufferView = instanceId % ${s};
${$}
`,{vec4:`${o}[instanceIdOfBufferViews]`,scalar:`${o}[instanceIdOfBufferViews] * 4`,instance:"instanceIdInBufferView"})}function w(t,e){let r=e.semantic.replace(".","_");if(i.isTexture(e.compositionType))return m(e,r);let n=S(t,e.semantic);return n===-1&&y.default.error("Could not get the location offset of the property."),p(e,(a,s,o)=>`
fn get_${s}(instanceId: u32, idxOfArray: u32) -> ${a} {
${o}
`,{vec4:`${n}u`,scalar:`${n*4}`,instance:"instanceId"})}export{w as getWgslGlobalPropertyAccessor,O as getWgslMaterialPropertyAccessor};
