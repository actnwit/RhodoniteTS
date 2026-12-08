import{RenderBackend as e}from"../../../foundation/definitions/RenderBackend.js";import{StandardShaderPart as r}from"../StandardShaderPart.js";var i=class extends r{constructor(t,a,s){super();this.qS=t;this.p_=a;this.c_=s;this.HS="";this.t$=""}setVariableName(t){this.HS=t}setDefaultValue(t){this.t$=t.toString()}getVertexShaderDefinitions(t){return t.engineState.currentRenderBackend===e.WebGPU?`
// #param ${this.HS}: ${this.p_.toWGSLType(this.c_)}; // initialValue=${this.t$}
fn ${this.qS}(outValue: ptr<function, ${this.p_.toWGSLType(this.c_)}>) {
  *outValue = get_${this.HS}(uniformDrawParameters.materialSid, 0u);
}
`:`
uniform ${this.p_.getGlslStr(this.c_)} u_${this.HS}; // initialValue=${this.t$}
void ${this.qS}(out ${this.p_.getGlslStr(this.c_)} outValue) {
  ${this.getMaterialSIDForWebGL()}

  outValue = get_${this.HS}(materialSID, 0u);
}
`}getPixelShaderDefinitions(t){return t.engineState.currentRenderBackend===e.WebGPU?`
// #param ${this.HS}: ${this.p_.toWGSLType(this.c_)}; // initialValue=${this.t$}
fn ${this.qS}(outValue: ptr<function, ${this.p_.toWGSLType(this.c_)}>) {
  *outValue = get_${this.HS}(uniformDrawParameters.materialSid, 0u);
}
`:`
uniform ${this.p_.getGlslStr(this.c_)} u_${this.HS}; // initialValue=${this.t$}
void ${this.qS}(out ${this.p_.getGlslStr(this.c_)} outValue) {
  ${this.getMaterialSIDForWebGL()}

outValue = get_${this.HS}(materialSID, 0u);
    }
    `}get attributeNames(){return[]}get attributeSemantics(){return[]}get attributeCompositions(){return[]}};export{i as UniformDataShader};
