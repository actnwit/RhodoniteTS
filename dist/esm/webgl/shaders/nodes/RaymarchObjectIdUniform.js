import{RenderBackend as r}from"../../../foundation/definitions/RenderBackend.js";import{RaymarchingShaderPart as i}from"../RaymarchingShaderPart.js";var e=class extends i{constructor(t){super();this.uV="";this.gS="";this.gS=t}setVariableName(t){this.uV=t}getVertexShaderDefinitions(t){return""}get vertexShaderBody(){return""}getPixelShaderDefinitions(t){return t.engineState.currentRenderBackend===r.WebGPU?`
fn ${this.gS}(outValue: ptr<function, f32>) {
  *outValue = get_${this.uV}(uniformDrawParameters.materialSid, 0u);
}
      `:`
void ${this.gS}(out float outValue) {
  ${this.getMaterialSIDForWebGL()}
  outValue = get_${this.uV}(materialSID, 0u);
}
      `}getPixelShaderBody(){return""}get attributeNames(){return[]}get attributeSemantics(){return[]}get attributeCompositions(){return[]}};export{e as RaymarchObjectIdUniformShader};
