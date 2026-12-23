import{ComponentType as o}from"../../../foundation/definitions/ComponentType.js";import{RenderBackend as i}from"../../../foundation/definitions/RenderBackend.js";import{StandardShaderPart as r}from"../StandardShaderPart.js";var n=class extends r{constructor(t,e,p){super();this.pA=t;this.t_=e;this.n_=p;this.oV=""}setConstantValue(t){let e="";this.n_.isFloatingPoint()?e=t.glslStrAsFloat:this.n_.isInteger()?e=t.glslStrAsInt:this.n_.isUnsignedInteger()?e=t.glslStrAsUint:this.n_===o.Bool&&(e=t.x?"true":"false"),this.oV=e}getVertexShaderDefinitions(t){return t.engineState.currentRenderBackend===i.WebGPU?`
      fn ${this.pA}(
        outValue: ptr<function, ${this.t_.toWGSLType(this.n_)}>) {
        *outValue = ${this.oV};
      }
      `:`
      void ${this.pA}(
        out ${this.t_.getGlslStr(this.n_)} outValue) {
        outValue = ${this.oV};
      }
      `}getPixelShaderDefinitions(t){return t.engineState.currentRenderBackend===i.WebGPU?`
      fn ${this.pA}(
        outValue: ptr<function, ${this.t_.toWGSLType(this.n_)}>) {
        *outValue = ${this.oV};
      }
      `:`
      void ${this.pA}(
        out ${this.t_.getGlslStr(this.n_)} outValue) {
        outValue = ${this.oV};
      }
      `}get attributeNames(){return[]}get attributeSemantics(){return[]}get attributeCompositions(){return[]}};export{n as ConstantVariableShader};
