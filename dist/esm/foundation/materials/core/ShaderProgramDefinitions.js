import{Component as r}from"../../core/Component.js";function o(i,e,_=""){let n=_;n+=i._materialContent.getDefinitions();let t=i.getShaderDefines();for(let f of t)n+=`#define ${f}
`;return n+=e,n}function s(i){let e="";return i.isBlend()&&(e+=`#define RN_IS_ALPHA_MODE_BLEND
`),i.isMask()&&(e+=`#define RN_IS_ALPHA_MODE_MASK
`),e}function N(i,e,_,n){return r.getStateVersion(i)+i.materialRepository._getBufferViewVersion(e.dg)+e.dg+e._materialContent.getMaterialSemanticsVariantName()+_+e._getFingerPrint()+n}function R(i){let e="",_=i.attributeSemantics;for(let n of _){if(n.indexOf("POSITION")!==-1){e+=`#define RN_USE_POSITION
`;let t=i.getAttribute(n);t.componentType.isFloatingPoint()?e+=`#define RN_USE_POSITION_FLOAT
`:t.componentType.isInteger()?e+=`#define RN_USE_POSITION_INT
`:e+=`#define RN_USE_POSITION_UINT
`}if(n.indexOf("NORMAL")!==-1&&(e+=`#define RN_USE_NORMAL
`),n.indexOf("TANGENT")!==-1&&(e+=`#define RN_USE_TANGENT
`),n.indexOf("TEXCOORD_0")!==-1&&(e+=`#define RN_USE_TEXCOORD_0
`),n.indexOf("TEXCOORD_1")!==-1&&(e+=`#define RN_USE_TEXCOORD_1
`),n.indexOf("COLOR_0")!==-1){e+=`#define RN_USE_COLOR_0
`;let t=i.getAttribute(n);t.normalized||t.componentType.isFloatingPoint()?e+=`#define RN_USE_COLOR_0_FLOAT
`:t.componentType.isInteger()?e+=`#define RN_USE_COLOR_0_INT
`:e+=`#define RN_USE_COLOR_0_UINT
`}n.indexOf("JOINTS_0")!==-1&&(e+=`#define RN_USE_JOINTS_0
`),n.indexOf("WEIGHTS_0")!==-1&&(e+=`#define RN_USE_WEIGHTS_0
`),n.indexOf("FACE_NORMAL")!==-1&&(e+=`#define RN_USE_FACE_NORMAL
`),n.indexOf("BARY_CENTRIC_COORD")!==-1&&(e+=`#define RN_USE_BARY_CENTRIC_COORD
`),n.indexOf("TEXCOORD_2")!==-1&&(e+=`#define RN_USE_TEXCOORD_2
`)}return i.targets!=null&&i.targets.length>0&&(e+=`#define RN_IS_MORPHING
`),e+=`#define RN_USE_INSTANCE
`,e}export{s as getAlphaModeShaderDefinitions,o as getMaterialShaderDefinitions,N as getShaderProgramCacheKeyPrefix,R as getVertexAttributeDefines};
