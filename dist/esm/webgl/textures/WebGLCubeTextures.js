import{BasisCompressionType as G}from"../../foundation/definitions/BasisCompressionType.js";import{HdriFormat as P}from"../../foundation/definitions/HdriFormat.js";import{TextureParameter as E}from"../../foundation/definitions/TextureParameter.js";import{decodeBasisImage as W}from"../../foundation/textures/decodeBasisImage.js";import{Sampler as h}from"../../foundation/textures/Sampler.js";import{WebGLExtension as v}from"../context/WebGLExtension.js";import{WebGLCubeTextureFileLoader as y}from"./WebGLCubeTextureFileLoader.js";var I=class{constructor(e){this.tW=e,this.E_=new y({getContextWrapper:()=>this.tW.getContextWrapper(),createCubeTexture:(u,n,c,o,a)=>this.createCubeTexture(u,n,c,o,a)})}get eW(){return this.tW.getContextWrapper()}iW(e){return this.tW.registerResource(e)}getWebGLResource(e){return this.tW.getWebGLResource(e)}createCubeTexture(e,u,n,c,o){let a=this.eW.getRawContext(),t=a.createTexture(),_=this.iW(t);this.eW.bindTextureCube(15,t);let R=E.ClampToEdge,d=E.ClampToEdge,A=E.Linear,b=E.Linear;n[0].posX.hdriFormat===P.HDR_LINEAR&&this.eW.isNotSupportWebGL1Extension(e.config,v.TextureFloatLinear)?(u>=2?A=E.NearestMipmapNearest:A=E.Nearest,b=E.Nearest):(u>=2?A=E.LinearMipmapLinear:A=E.Linear,b=E.Linear);let C=new h(e,{wrapS:R,wrapT:d,minFilter:A,magFilter:b});C.create();let p=(r,i,T)=>{if(r.hdriFormat===P.HDR_LINEAR){let s=this.eW.getRawContextAsWebGL2();s.texImage2D(i,T,e.config.isMobile?s.RGB16F:s.RGB32F,r.width,r.height,0,s.RGB,s.FLOAT,r.dataFloat)}else if(r.rgb9e5!=null){let s=this.eW.getRawContextAsWebGL2();s.texImage2D(i,T,s.RGB9_E5,r.width,r.height,0,s.RGB,s.UNSIGNED_INT_5_9_9_9_REV,r.rgb9e5)}else r instanceof HTMLImageElement||r instanceof HTMLCanvasElement?a.texImage2D(i,T,a.RGBA,a.RGBA,a.UNSIGNED_BYTE,r):a.texImage2D(i,T,a.RGBA,c/2**T,o/2**T,0,a.RGBA,a.UNSIGNED_BYTE,r)};for(let r=0;r<n.length;r++){let i=n[r];p(i.posX,a.TEXTURE_CUBE_MAP_POSITIVE_X,r),p(i.negX,a.TEXTURE_CUBE_MAP_NEGATIVE_X,r),p(i.posY,a.TEXTURE_CUBE_MAP_POSITIVE_Y,r),p(i.negY,a.TEXTURE_CUBE_MAP_NEGATIVE_Y,r),p(i.posZ,a.TEXTURE_CUBE_MAP_POSITIVE_Z,r),p(i.negZ,a.TEXTURE_CUBE_MAP_NEGATIVE_Z,r)}if(this.eW.isWebGL2&&n.length>0){let r=this.eW.getRawContextAsWebGL2();r.texParameteri(r.TEXTURE_CUBE_MAP,r.TEXTURE_MAX_LEVEL,n.length-1)}return this.eW.unbindTextureCube(15),[_,C]}async createCubeTextureFromFiles(e,u,n,c,o){return this.E_.createCubeTextureFromFiles(e,u,n,c,o)}createCubeTextureFromBasis(e,{magFilter:u=E.Linear,minFilter:n=E.LinearMipmapLinear,wrapS:c=E.Repeat,wrapT:o=E.Repeat,border:a=0}){let t=this.eW.getRawContext(),_,R,d=t.createTexture(),A=this.iW(d);this.eW.bindTextureCube(15,d);let b=t.getExtension("WEBGL_compressed_texture_s3tc");b&&(_=G.BC3,R=b.COMPRESSED_RGBA_S3TC_DXT5_EXT);let C=t.getExtension("WEBGL_compressed_texture_etc1");C&&(_=G.ETC1,R=C.COMPRESSED_RGB_ETC1_WEBGL);let p=t.getExtension("WEBGL_compressed_texture_atc");p&&(_=G.ATC_RGBA,R=p.COMPRESSED_RGBA_ATC_INTERPOLATED_ALPHA_WEBGL);let r=t.getExtension("WEBGL_compressed_texture_etc");r&&(_=G.ETC2,R=r.COMPRESSED_RGBA8_ETC2_EAC);let i=t.getExtension("WEBGL_compressed_texture_pvrtc")||t.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");i&&(_=G.PVRTC1_RGBA,R=i.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG);let T=t.getExtension("WEBGL_compressed_texture_astc");T&&(_=G.ASTC,R=T.COMPRESSED_RGBA_ASTC_4x4_KHR);let s=e.getNumImages(),m=e.getNumLevels(0);if(t.texParameteri(t.TEXTURE_CUBE_MAP,t.TEXTURE_WRAP_S,c.index),t.texParameteri(t.TEXTURE_CUBE_MAP,t.TEXTURE_WRAP_T,o.index),m>=2)t.texParameteri(t.TEXTURE_CUBE_MAP,t.TEXTURE_MIN_FILTER,n.index),t.texParameteri(t.TEXTURE_CUBE_MAP,t.TEXTURE_MAG_FILTER,u.index);else{let x=n;n===E.LinearMipmapLinear&&(x=E.Linear),t.texParameteri(t.TEXTURE_CUBE_MAP,t.TEXTURE_MIN_FILTER,x.index),t.texParameteri(t.TEXTURE_CUBE_MAP,t.TEXTURE_MAG_FILTER,u.index)}let L=e.getImageWidth(0,0),B=e.getImageHeight(0,0);for(let x=0;x<m;x++)for(let f=0;f<s;f++){let U=e.getImageWidth(f,x),F=e.getImageHeight(f,x),D=W(e,_,f,x);t.compressedTexImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+f,x,R,U,F,a,D)}return this.eW.unbindTextureCube(15),{resourceHandle:A,width:L,height:B}}async getCubeTexturePixelData(e,u,n,c){let o=this.eW.getRawContext(),a=this.getWebGLResource(e),t=o.createFramebuffer();o.bindFramebuffer(o.FRAMEBUFFER,t);let _=o.TEXTURE_CUBE_MAP_POSITIVE_X+c;if(o.framebufferTexture2D(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0,_,a,0),o.checkFramebufferStatus(o.FRAMEBUFFER)!==o.FRAMEBUFFER_COMPLETE)return o.bindFramebuffer(o.FRAMEBUFFER,null),o.deleteFramebuffer(t),this.A_(o,a,u,n,c,!0);let d=new Uint8Array(u*n*4);return o.readPixels(0,0,u,n,o.RGBA,o.UNSIGNED_BYTE,d),o.bindFramebuffer(o.FRAMEBUFFER,null),o.deleteFramebuffer(t),d}A_(e,u,n,c,o,a){let t=e.getParameter(e.VIEWPORT),_=e.getParameter(e.CURRENT_PROGRAM),R=e.getParameter(e.VERTEX_ARRAY_BINDING),d=e.getParameter(e.ARRAY_BUFFER_BINDING),A=e.getParameter(e.FRAMEBUFFER_BINDING),b=e.getParameter(e.ACTIVE_TEXTURE),C=e.getParameter(e.TEXTURE_BINDING_CUBE_MAP),p=e.getParameter(e.TEXTURE_BINDING_2D),r=`#version 300 es
      in vec2 a_position;
      out vec2 v_texCoord;
      void main() {
        v_texCoord = a_position * 0.5 + 0.5;
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `,i=`#version 300 es
      precision highp float;
      uniform samplerCube u_cubemap;
      uniform int u_faceIndex;
      uniform int u_isHdr;
      in vec2 v_texCoord;
      out vec4 fragColor;

      vec3 getDirection(int face, vec2 uv) {
        vec2 st = uv * 2.0 - 1.0;
        if (face == 0) return vec3( 1.0, -st.y, -st.x); // +X
        if (face == 1) return vec3(-1.0, -st.y,  st.x); // -X
        if (face == 2) return vec3( st.x,  1.0,  st.y); // +Y
        if (face == 3) return vec3( st.x, -1.0, -st.y); // -Y
        if (face == 4) return vec3( st.x, -st.y,  1.0); // +Z
        return vec3(-st.x, -st.y, -1.0); // -Z
      }

      void main() {
        vec3 dir = normalize(getDirection(u_faceIndex, v_texCoord));
        vec3 color = texture(u_cubemap, dir).rgb;

        // Only apply tone mapping and gamma correction for HDR textures
        // LDR textures (e.g., RGBA8) should pass through unchanged
        if (u_isHdr != 0) {
          // Reinhard tone mapping
          color = color / (1.0 + color);

          // Gamma correction
          color = pow(color, vec3(1.0 / 2.2));
        }

        fragColor = vec4(color, 1.0);
      }
    `,T=e.createShader(e.VERTEX_SHADER);e.shaderSource(T,r),e.compileShader(T);let s=e.createShader(e.FRAGMENT_SHADER);e.shaderSource(s,i),e.compileShader(s);let m=e.createProgram();e.attachShader(m,T),e.attachShader(m,s),e.linkProgram(m);let L=e.createVertexArray();e.bindVertexArray(L);let B=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,B),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);let x=e.getAttribLocation(m,"a_position");e.enableVertexAttribArray(x),e.vertexAttribPointer(x,2,e.FLOAT,!1,0,0);let f=e.createTexture();e.bindTexture(e.TEXTURE_2D,f),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,n,c,0,e.RGBA,e.UNSIGNED_BYTE,null),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR);let U=e.createFramebuffer();e.bindFramebuffer(e.FRAMEBUFFER,U),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,f,0),e.viewport(0,0,n,c),e.useProgram(m),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_CUBE_MAP,u),e.uniform1i(e.getUniformLocation(m,"u_cubemap"),0),e.uniform1i(e.getUniformLocation(m,"u_faceIndex"),o),e.uniform1i(e.getUniformLocation(m,"u_isHdr"),a?1:0),e.drawArrays(e.TRIANGLE_STRIP,0,4);let F=new Uint8Array(n*c*4);return e.readPixels(0,0,n,c,e.RGBA,e.UNSIGNED_BYTE,F),e.deleteFramebuffer(U),e.deleteTexture(f),e.deleteBuffer(B),e.deleteVertexArray(L),e.deleteProgram(m),e.deleteShader(T),e.deleteShader(s),e.bindVertexArray(R),e.bindBuffer(e.ARRAY_BUFFER,d),e.bindFramebuffer(e.FRAMEBUFFER,A),e.activeTexture(b),e.bindTexture(e.TEXTURE_CUBE_MAP,C),e.bindTexture(e.TEXTURE_2D,p),e.useProgram(_),e.viewport(t[0],t[1],t[2],t[3]),F}};export{I as WebGLCubeTextures};
