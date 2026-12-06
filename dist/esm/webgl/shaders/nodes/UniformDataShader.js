import{RenderBackend as e}from"../../../foundation/definitions/RenderBackend.js";import{StandardShaderPart as r}from"../StandardShaderPart.js";var i=class extends r{constructor(t,a,s){super();this.YS=t;this.p_=a;this.c_=s;this.uV="";this.t$=""}setVariableName(t){this.uV=t}setDefaultValue(t){this.t$=t.toString()}getVertexShaderDefinitions(t){return t.engineState.currentRenderBackend===e.WebGPU?`
// #param ${this.uV}: ${this.p_.toWGSLType(this.c_)}; // initialValue=${this.t$}
fn ${this.YS}(outValue: ptr<function, ${this.p_.toWGSLType(this.c_)}>) {
  *outValue = get_${this.uV}(uniformDrawParameters.materialSid, 0u);
}
`:`
uniform ${this.p_.getGlslStr(this.c_)} u_${this.uV}; // initialValue=${this.t$}
void ${this.YS}(out ${this.p_.getGlslStr(this.c_)} outValue) {
  ${this.getMaterialSIDForWebGL()}

  outValue = get_${this.uV}(materialSID, 0u);
}
`}getPixelShaderDefinitions(t){return t.engineState.currentRenderBackend===e.WebGPU?`
// #param ${this.uV}: ${this.p_.toWGSLType(this.c_)}; // initialValue=${this.t$}
fn ${this.YS}(outValue: ptr<function, ${this.p_.toWGSLType(this.c_)}>) {
  *outValue = get_${this.uV}(uniformDrawParameters.materialSid, 0u);
}
`:`
uniform ${this.p_.getGlslStr(this.c_)} u_${this.uV}; // initialValue=${this.t$}
void ${this.YS}(out ${this.p_.getGlslStr(this.c_)} outValue) {
  ${this.getMaterialSIDForWebGL()}

outValue = get_${this.uV}(materialSID, 0u);
    }
    `}get attributeNames(){return[]}get attributeSemantics(){return[]}get attributeCompositions(){return[]}};export{i as UniformDataShader};
