import{RenderBackend as e}from"../../../foundation/definitions/RenderBackend.js";import{StandardShaderPart as r}from"../StandardShaderPart.js";var i=class extends r{constructor(t,a,s){super();this.pA=t;this.t_=a;this.n_=s;this.uV="";this.t$=""}setVariableName(t){this.uV=t}setDefaultValue(t){this.t$=t.toString()}getVertexShaderDefinitions(t){return t.engineState.currentRenderBackend===e.WebGPU?`
// #param ${this.uV}: ${this.t_.toWGSLType(this.n_)}; // initialValue=${this.t$}
fn ${this.pA}(outValue: ptr<function, ${this.t_.toWGSLType(this.n_)}>) {
  *outValue = get_${this.uV}(uniformDrawParameters.materialSid, 0u);
}
`:`
uniform ${this.t_.getGlslStr(this.n_)} u_${this.uV}; // initialValue=${this.t$}
void ${this.pA}(out ${this.t_.getGlslStr(this.n_)} outValue) {
  ${this.getMaterialSIDForWebGL()}

  outValue = get_${this.uV}(materialSID, 0u);
}
`}getPixelShaderDefinitions(t){return t.engineState.currentRenderBackend===e.WebGPU?`
// #param ${this.uV}: ${this.t_.toWGSLType(this.n_)}; // initialValue=${this.t$}
fn ${this.pA}(outValue: ptr<function, ${this.t_.toWGSLType(this.n_)}>) {
  *outValue = get_${this.uV}(uniformDrawParameters.materialSid, 0u);
}
`:`
uniform ${this.t_.getGlslStr(this.n_)} u_${this.uV}; // initialValue=${this.t$}
void ${this.pA}(out ${this.t_.getGlslStr(this.n_)} outValue) {
  ${this.getMaterialSIDForWebGL()}

outValue = get_${this.uV}(materialSID, 0u);
    }
    `}get attributeNames(){return[]}get attributeSemantics(){return[]}get attributeCompositions(){return[]}};export{i as UniformDataShader};
