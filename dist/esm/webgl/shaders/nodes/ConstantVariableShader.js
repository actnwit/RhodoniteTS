import{ComponentType as o}from"../../../foundation/definitions/ComponentType.js";import{RenderBackend as i}from"../../../foundation/definitions/RenderBackend.js";import{StandardShaderPart as r}from"../StandardShaderPart.js";var n=class extends r{constructor(t,e,p){super();this.YS=t;this.p_=e;this.c_=p;this.oV=""}setConstantValue(t){let e="";this.c_.isFloatingPoint()?e=t.glslStrAsFloat:this.c_.isInteger()?e=t.glslStrAsInt:this.c_.isUnsignedInteger()?e=t.glslStrAsUint:this.c_===o.Bool&&(e=t.x?"true":"false"),this.oV=e}getVertexShaderDefinitions(t){return t.engineState.currentRenderBackend===i.WebGPU?`
      fn ${this.YS}(
        outValue: ptr<function, ${this.p_.toWGSLType(this.c_)}>) {
        *outValue = ${this.oV};
      }
      `:`
      void ${this.YS}(
        out ${this.p_.getGlslStr(this.c_)} outValue) {
        outValue = ${this.oV};
      }
      `}getPixelShaderDefinitions(t){return t.engineState.currentRenderBackend===i.WebGPU?`
      fn ${this.YS}(
        outValue: ptr<function, ${this.p_.toWGSLType(this.c_)}>) {
        *outValue = ${this.oV};
      }
      `:`
      void ${this.YS}(
        out ${this.p_.getGlslStr(this.c_)} outValue) {
        outValue = ${this.oV};
      }
      `}get attributeNames(){return[]}get attributeSemantics(){return[]}get attributeCompositions(){return[]}};export{n as ConstantVariableShader};
