import{RenderBackend as n}from"../../../foundation/definitions/RenderBackend.js";import{RaymarchingShaderPart as r}from"../RaymarchingShaderPart.js";var a=class extends r{constructor(t,e=[],i=[]){super(),this.yS=t,this.YS=[...e],this.ZS=[...i]}getVertexShaderDefinitions(t){return""}get vertexShaderBody(){return""}getPixelShaderDefinitions(t){return t.engineState.currentRenderBackend===n.WebGPU?`
fn ${this.yS}(value: f32, objectId: f32) {
  var distanceScale = 1.0;
${this.YS.map(e=>`  distanceScale = min(distanceScale, rnRaymarchDistanceScale(get_${e}(uniformDrawParameters.materialSid, 0u)));
`).join("")}${this.ZS.map(e=>`  distanceScale = min(distanceScale, ${e});
`).join("")}  distanceScale = clamp(distanceScale, 0.0001, 1.0);
  let scaledValue = value * distanceScale;
  if (scaledValue < g_distance) {
    g_distance = scaledValue;
    g_hitObjectId = objectId;
  }
}
`:`
void ${this.yS}(in float value, in float objectId) {
  ${this.getMaterialSIDForWebGL()}
  float distanceScale = 1.0;
${this.YS.map(e=>`  distanceScale = min(distanceScale, rnRaymarchDistanceScale(get_${e}(materialSID, 0u)));
`).join("")}${this.ZS.map(e=>`  distanceScale = min(distanceScale, ${e});
`).join("")}  distanceScale = clamp(distanceScale, 0.0001, 1.0);
  float scaledValue = value * distanceScale;
  if (scaledValue < g_distance) {
    g_distance = scaledValue;
    g_hitObjectId = objectId;
  }
}
`}getPixelShaderBody(){return""}get attributeNames(){return[]}get attributeSemantics(){return[]}get attributeCompositions(){return[]}};export{a as OutUnionShader};
