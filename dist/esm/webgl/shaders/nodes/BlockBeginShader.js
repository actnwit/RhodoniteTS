import{StandardShaderPart as s}from"../StandardShaderPart.js";var r=class extends s{constructor(o,e,t){super();this.pA=o;this.Qy=e;this.Yy=t}getVertexShaderDefinitions(o){let e=`void ${this.pA}(
in bool context,
      `;for(let t=0;t<this.Qy.length;t++){let i=this.Qy[t],n=i.compositionType.getGlslStr(i.componentType);e+=`
        in ${n} value${t},`}for(let t=0;t<this.Yy.length;t++){let i=this.Yy[t],n=i.compositionType.getGlslStr(i.componentType);e+=`
        out ${n} outValue${t}${t===this.Yy.length-1?"":","}`}e+=`) {
`;for(let t=0;t<this.Yy.length;t++)e+=`
      outValue${t} = value${t};
`;return e+="}",e}getPixelShaderDefinitions(o){return this.getVertexShaderDefinitions(o)}get attributeNames(){return[]}get attributeSemantics(){return[]}get attributeCompositions(){return[]}};export{r as BlockBeginShader};
