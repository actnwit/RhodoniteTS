import{RenderBackend as i}from"../../../foundation/definitions/RenderBackend.js";import{ShaderNode as r}from"../../../foundation/definitions/ShaderNode.js";import{StandardShaderPart as o}from"../StandardShaderPart.js";var t=class t extends o{constructor(){super()}static getInstance(){return this.rm||(this.rm=new t),this.rm}getVertexShaderDefinitions(e){return e.engineState.currentRenderBackend===i.WebGPU?`
      fn outPosition(inPosition: vec4<f32>) {
        output.position = inPosition;
      }
      `:`
      void outPosition(in vec4 inPosition) {
        gl_Position = inPosition;
      }
      `}get vertexShaderBody(){return`

    `}getPixelShaderDefinitions(e){return e.engineState.currentRenderBackend===i.WebGPU?`
      fn outColor(inColor: vec4<f32>) {
        rt0 = inColor;
      }
      `:`
      void outColor(in vec4 inColor) {
        rt0 = inColor;
      }
      `}getPixelShaderBody(){return""}get attributeNames(){return[]}get attributeSemantics(){return[]}get attributeCompositions(){return[]}};t.materialElement=r.PBRShading;var n=t;export{n as EndShader};
