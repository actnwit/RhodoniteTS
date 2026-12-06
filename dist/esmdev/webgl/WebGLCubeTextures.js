// src/webgl/WebGLCubeTextures.ts
import { BasisCompressionType } from "../foundation/definitions/BasisCompressionType.js";
import { HdriFormat } from "../foundation/definitions/HdriFormat.js";
import { TextureParameter } from "../foundation/definitions/TextureParameter.js";
import { decodeBasisImage } from "../foundation/textures/decodeBasisImage.js";
import { Sampler } from "../foundation/textures/Sampler.js";
import { WebGLCubeTextureFileLoader } from "./WebGLCubeTextureFileLoader.js";
import { WebGLExtension } from "./WebGLExtension.js";
var WebGLCubeTextures = class {
  constructor(resources) {
    this.fD = resources;
    this.JD = new WebGLCubeTextureFileLoader({
      getContextWrapper: () => this.fD.getContextWrapper(),
      createCubeTexture: (engine, mipLevelCount, images, width, height) => this.createCubeTexture(engine, mipLevelCount, images, width, height)
    });
  }
  get eD() {
    return this.fD.getContextWrapper();
  }
  gD(obj) {
    return this.fD.registerResource(obj);
  }
  getWebGLResource(handle) {
    return this.fD.getWebGLResource(handle);
  }
  /**
   * create a CubeTexture
   *
   * @param mipLevelCount
   * @param images
   * @param width
   * @param height
   * @returns resource handle
   */
  createCubeTexture(engine, mipLevelCount, images, width, height) {
    const gl = this.eD.getRawContext();
    const texture = gl.createTexture();
    const resourceHandle = this.gD(texture);
    this.eD.bindTextureCube(15, texture);
    const wrapS = TextureParameter.ClampToEdge;
    const wrapT = TextureParameter.ClampToEdge;
    let minFilter = TextureParameter.Linear;
    let magFilter = TextureParameter.Linear;
    if (images[0].posX.hdriFormat === HdriFormat.HDR_LINEAR && this.eD.isNotSupportWebGL1Extension(engine.config, WebGLExtension.TextureFloatLinear)) {
      if (mipLevelCount >= 2) {
        minFilter = TextureParameter.NearestMipmapNearest;
      } else {
        minFilter = TextureParameter.Nearest;
      }
      magFilter = TextureParameter.Nearest;
    } else {
      if (mipLevelCount >= 2) {
        minFilter = TextureParameter.LinearMipmapLinear;
      } else {
        minFilter = TextureParameter.Linear;
      }
      magFilter = TextureParameter.Linear;
    }
    const sampler = new Sampler(engine, { wrapS, wrapT, minFilter, magFilter });
    sampler.create();
    const loadImageToGPU = (image, cubeMapSide, i) => {
      if (image.hdriFormat === HdriFormat.HDR_LINEAR) {
        const gl2 = this.eD.getRawContextAsWebGL2();
        gl2.texImage2D(
          cubeMapSide,
          i,
          engine.config.isMobile ? gl2.RGB16F : gl2.RGB32F,
          image.width,
          image.height,
          0,
          gl2.RGB,
          gl2.FLOAT,
          image.dataFloat
        );
      } else if (image.rgb9e5 != null) {
        const gl2 = this.eD.getRawContextAsWebGL2();
        gl2.texImage2D(
          cubeMapSide,
          i,
          gl2.RGB9_E5,
          image.width,
          image.height,
          0,
          gl2.RGB,
          gl2.UNSIGNED_INT_5_9_9_9_REV,
          image.rgb9e5
        );
      } else if (image instanceof HTMLImageElement || image instanceof HTMLCanvasElement) {
        gl.texImage2D(cubeMapSide, i, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      } else {
        gl.texImage2D(
          cubeMapSide,
          i,
          gl.RGBA,
          width / 2 ** i,
          height / 2 ** i,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          image
        );
      }
    };
    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      loadImageToGPU(image.posX, gl.TEXTURE_CUBE_MAP_POSITIVE_X, i);
      loadImageToGPU(image.negX, gl.TEXTURE_CUBE_MAP_NEGATIVE_X, i);
      loadImageToGPU(image.posY, gl.TEXTURE_CUBE_MAP_POSITIVE_Y, i);
      loadImageToGPU(image.negY, gl.TEXTURE_CUBE_MAP_NEGATIVE_Y, i);
      loadImageToGPU(image.posZ, gl.TEXTURE_CUBE_MAP_POSITIVE_Z, i);
      loadImageToGPU(image.negZ, gl.TEXTURE_CUBE_MAP_NEGATIVE_Z, i);
    }
    if (this.eD.isWebGL2 && images.length > 0) {
      const gl2 = this.eD.getRawContextAsWebGL2();
      gl2.texParameteri(gl2.TEXTURE_CUBE_MAP, gl2.TEXTURE_MAX_LEVEL, images.length - 1);
    }
    this.eD.unbindTextureCube(15);
    return [resourceHandle, sampler];
  }
  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  async createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat) {
    return this.JD.createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat);
  }
  createCubeTextureFromBasis(basisFile, {
    magFilter = TextureParameter.Linear,
    minFilter = TextureParameter.LinearMipmapLinear,
    wrapS = TextureParameter.Repeat,
    wrapT = TextureParameter.Repeat,
    border = 0
  }) {
    const gl = this.eD.getRawContext();
    let basisCompressionType;
    let compressionType;
    const texture = gl.createTexture();
    const resourceHandle = this.gD(texture);
    this.eD.bindTextureCube(15, texture);
    const s3tc = gl.getExtension("WEBGL_compressed_texture_s3tc");
    if (s3tc) {
      basisCompressionType = BasisCompressionType.BC3;
      compressionType = s3tc.COMPRESSED_RGBA_S3TC_DXT5_EXT;
    }
    const etc1 = gl.getExtension("WEBGL_compressed_texture_etc1");
    if (etc1) {
      basisCompressionType = BasisCompressionType.ETC1;
      compressionType = etc1.COMPRESSED_RGB_ETC1_WEBGL;
    }
    const atc = gl.getExtension("WEBGL_compressed_texture_atc");
    if (atc) {
      basisCompressionType = BasisCompressionType.ATC_RGBA;
      compressionType = atc.COMPRESSED_RGBA_ATC_INTERPOLATED_ALPHA_WEBGL;
    }
    const etc2 = gl.getExtension("WEBGL_compressed_texture_etc");
    if (etc2) {
      basisCompressionType = BasisCompressionType.ETC2;
      compressionType = etc2.COMPRESSED_RGBA8_ETC2_EAC;
    }
    const pvrtc = gl.getExtension("WEBGL_compressed_texture_pvrtc") || gl.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");
    if (pvrtc) {
      basisCompressionType = BasisCompressionType.PVRTC1_RGBA;
      compressionType = pvrtc.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;
    }
    const astc = gl.getExtension("WEBGL_compressed_texture_astc");
    if (astc) {
      basisCompressionType = BasisCompressionType.ASTC;
      compressionType = astc.COMPRESSED_RGBA_ASTC_4x4_KHR;
    }
    const numImages = basisFile.getNumImages();
    const mipmapDepth = basisFile.getNumLevels(0);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, wrapS.index);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, wrapT.index);
    if (mipmapDepth >= 2) {
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, minFilter.index);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, magFilter.index);
    } else {
      let minFilter_ = minFilter;
      if (minFilter === TextureParameter.LinearMipmapLinear) {
        minFilter_ = TextureParameter.Linear;
      }
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, minFilter_.index);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, magFilter.index);
    }
    const baseLevelWidth = basisFile.getImageWidth(0, 0);
    const baseLevelHeight = basisFile.getImageHeight(0, 0);
    for (let i = 0; i < mipmapDepth; i++) {
      for (let j = 0; j < numImages; j++) {
        const width = basisFile.getImageWidth(j, i);
        const height = basisFile.getImageHeight(j, i);
        const textureSource = decodeBasisImage(basisFile, basisCompressionType, j, i);
        gl.compressedTexImage2D(
          gl.TEXTURE_CUBE_MAP_POSITIVE_X + j,
          i,
          compressionType,
          width,
          height,
          border,
          textureSource
        );
      }
    }
    this.eD.unbindTextureCube(15);
    return { resourceHandle, width: baseLevelWidth, height: baseLevelHeight };
  }
  /**
   * Reads pixel data from a specific face of a cube texture.
   * This creates a temporary framebuffer, attaches the cube face, and reads the pixels.
   * For floating-point textures (HDR), it uses a shader-based approach to sample and convert.
   *
   * @param textureHandle - Handle to the cube texture
   * @param width - Width of the face texture
   * @param height - Height of the face texture
   * @param faceIndex - Index of the cube face (0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z)
   * @returns Promise resolving to the pixel data as a Uint8Array (RGBA format)
   */
  async getCubeTexturePixelData(textureHandle, width, height, faceIndex) {
    const gl = this.eD.getRawContext();
    const texture = this.getWebGLResource(textureHandle);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const cubeFaceTarget = gl.TEXTURE_CUBE_MAP_POSITIVE_X + faceIndex;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, cubeFaceTarget, texture, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      return this.KD(gl, texture, width, height, faceIndex, true);
    }
    const data = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    return data;
  }
  /**
   * Reads cube texture data using a shader-based approach.
   * This is used for HDR/float textures that cannot be read directly.
   *
   * @param gl - WebGL2 rendering context
   * @param cubeTexture - The cube texture to read from
   * @param width - Width of the face texture
   * @param height - Height of the face texture
   * @param faceIndex - Index of the cube face (0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z)
   * @param isHdrFormat - Whether the texture is HDR format (applies tone mapping and gamma correction if true)
   */
  KD(gl, cubeTexture, width, height, faceIndex, isHdrFormat) {
    const prevViewport = gl.getParameter(gl.VIEWPORT);
    const prevProgram = gl.getParameter(gl.CURRENT_PROGRAM);
    const prevVAO = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const prevArrayBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    const prevFramebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const prevActiveTexture = gl.getParameter(gl.ACTIVE_TEXTURE);
    const prevTextureCubeMap = gl.getParameter(gl.TEXTURE_BINDING_CUBE_MAP);
    const prevTexture2D = gl.getParameter(gl.TEXTURE_BINDING_2D);
    const vertexShaderSource = `#version 300 es
      in vec2 a_position;
      out vec2 v_texCoord;
      void main() {
        v_texCoord = a_position * 0.5 + 0.5;
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `;
    const fragmentShaderSource = `#version 300 es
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
    `;
    const vertexShader = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vertexShader, vertexShaderSource);
    gl.compileShader(vertexShader);
    const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragmentShader, fragmentShaderSource);
    gl.compileShader(fragmentShader);
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const positionLoc = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
    const renderTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, renderTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderTexture, 0);
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeTexture);
    gl.uniform1i(gl.getUniformLocation(program, "u_cubemap"), 0);
    gl.uniform1i(gl.getUniformLocation(program, "u_faceIndex"), faceIndex);
    gl.uniform1i(gl.getUniformLocation(program, "u_isHdr"), isHdrFormat ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const data = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(renderTexture);
    gl.deleteBuffer(quadBuffer);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    gl.bindVertexArray(prevVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, prevArrayBuffer);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFramebuffer);
    gl.activeTexture(prevActiveTexture);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, prevTextureCubeMap);
    gl.bindTexture(gl.TEXTURE_2D, prevTexture2D);
    gl.useProgram(prevProgram);
    gl.viewport(prevViewport[0], prevViewport[1], prevViewport[2], prevViewport[3]);
    return data;
  }
};
export {
  WebGLCubeTextures
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMQ3ViZVRleHR1cmVzLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBCYXNpc0NvbXByZXNzaW9uVHlwZSwgdHlwZSBCYXNpc0NvbXByZXNzaW9uVHlwZUVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0Jhc2lzQ29tcHJlc3Npb25UeXBlJztcbmltcG9ydCB7IEhkcmlGb3JtYXQsIHR5cGUgSGRyaUZvcm1hdEVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0hkcmlGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgdHlwZSB7IERpcmVjdFRleHR1cmVEYXRhIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgeyBkZWNvZGVCYXNpc0ltYWdlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9kZWNvZGVCYXNpc0ltYWdlJztcbmltcG9ydCB7IFNhbXBsZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHR5cGUgeyBCYXNpc0ZpbGUgfSBmcm9tICcuLi90eXBlcy9CYXNpc1RleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBDb3VudCwgSW5kZXgsIFNpemUsIFdlYkdMUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdMQ29udGV4dFdyYXBwZXIgfSBmcm9tICcuL1dlYkdMQ29udGV4dFdyYXBwZXInO1xuaW1wb3J0IHsgV2ViR0xDdWJlVGV4dHVyZUZpbGVMb2FkZXIgfSBmcm9tICcuL1dlYkdMQ3ViZVRleHR1cmVGaWxlTG9hZGVyJztcbmltcG9ydCB0eXBlIHsgUm5XZWJHTFRleHR1cmUgfSBmcm9tICcuL1dlYkdMRXh0ZW5kZWRUeXBlcyc7XG5pbXBvcnQgeyBXZWJHTEV4dGVuc2lvbiB9IGZyb20gJy4vV2ViR0xFeHRlbnNpb24nO1xuaW1wb3J0IHR5cGUgeyBXZWJHTFJlc291cmNlIH0gZnJvbSAnLi9XZWJHTFJlc291cmNlUmVwb3NpdG9yeSc7XG5cbi8qKlxuICogV2hhdCBgV2ViR0xDdWJlVGV4dHVyZXNgIG5lZWRzIGZyb20gdGhlIHJlc291cmNlIHJlcG9zaXRvcnkgdGhhdCBvd25zIGl0LlxuICovXG5leHBvcnQgaW50ZXJmYWNlIFdlYkdMQ3ViZVRleHR1cmVSZXNvdXJjZXMge1xuICAvKiogVGhlIGN1cnJlbnQgV2ViR0wgY29udGV4dCB3cmFwcGVyLCB3aGljaCBpcyByZXBsYWNlZCB3aGVuIGEgY29udGV4dCBpcyBhZGRlZC4gKi9cbiAgZ2V0Q29udGV4dFdyYXBwZXIoKTogV2ViR0xDb250ZXh0V3JhcHBlciB8IHVuZGVmaW5lZDtcbiAgLyoqIFJlZ2lzdGVycyBhIFdlYkdMIG9iamVjdCBhbmQgcmV0dXJucyBpdHMgcmVzb3VyY2UgaGFuZGxlLiAqL1xuICByZWdpc3RlclJlc291cmNlKG9iajogV2ViR0xSZXNvdXJjZSk6IFdlYkdMUmVzb3VyY2VIYW5kbGU7XG4gIC8qKiBSZXR1cm5zIHRoZSBXZWJHTCBvYmplY3Qgb2YgYSByZXNvdXJjZSBoYW5kbGUuICovXG4gIGdldFdlYkdMUmVzb3VyY2UoaGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKTogV2ViR0xSZXNvdXJjZSB8IG51bGw7XG59XG5cbi8qKlxuICogQ3JlYXRlcyB0aGUgY3ViZSB0ZXh0dXJlcyBvZiB0aGUgV2ViR0wyIGJhY2tlbmQgKGZyb20gZGVjb2RlZCBpbWFnZXMsIGltYWdlIGZpbGVzIGFuZCBCYXNpcyBmaWxlcykgYW5kIHJlYWRzXG4gKiB0aGVpciBmYWNlcyBiYWNrLlxuICpcbiAqIE93bmVkIGJ5IGBXZWJHTFJlc291cmNlUmVwb3NpdG9yeWAsIHdoaWNoIGV4cG9zZXMgdGhlc2Ugb3BlcmF0aW9ucyB0aHJvdWdoIGl0cyBwdWJsaWMgbWV0aG9kcy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMQ3ViZVRleHR1cmVzIHtcbiAgcHJpdmF0ZSBfX3Jlc291cmNlczogV2ViR0xDdWJlVGV4dHVyZVJlc291cmNlcztcbiAgcHJpdmF0ZSBfX2ZpbGVMb2FkZXI6IFdlYkdMQ3ViZVRleHR1cmVGaWxlTG9hZGVyO1xuXG4gIGNvbnN0cnVjdG9yKHJlc291cmNlczogV2ViR0xDdWJlVGV4dHVyZVJlc291cmNlcykge1xuICAgIHRoaXMuX19yZXNvdXJjZXMgPSByZXNvdXJjZXM7XG4gICAgdGhpcy5fX2ZpbGVMb2FkZXIgPSBuZXcgV2ViR0xDdWJlVGV4dHVyZUZpbGVMb2FkZXIoe1xuICAgICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19yZXNvdXJjZXMuZ2V0Q29udGV4dFdyYXBwZXIoKSxcbiAgICAgIGNyZWF0ZUN1YmVUZXh0dXJlOiAoZW5naW5lLCBtaXBMZXZlbENvdW50LCBpbWFnZXMsIHdpZHRoLCBoZWlnaHQpID0+XG4gICAgICAgIHRoaXMuY3JlYXRlQ3ViZVRleHR1cmUoZW5naW5lLCBtaXBMZXZlbENvdW50LCBpbWFnZXMsIHdpZHRoLCBoZWlnaHQpLFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXQgX19nbHcoKTogV2ViR0xDb250ZXh0V3JhcHBlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0Q29udGV4dFdyYXBwZXIoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19yZWdpc3RlclJlc291cmNlKG9iajogV2ViR0xSZXNvdXJjZSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLnJlZ2lzdGVyUmVzb3VyY2Uob2JqKTtcbiAgfVxuXG4gIHByaXZhdGUgZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiBXZWJHTFJlc291cmNlIHwgbnVsbCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIEN1YmVUZXh0dXJlXG4gICAqXG4gICAqIEBwYXJhbSBtaXBMZXZlbENvdW50XG4gICAqIEBwYXJhbSBpbWFnZXNcbiAgICogQHBhcmFtIHdpZHRoXG4gICAqIEBwYXJhbSBoZWlnaHRcbiAgICogQHJldHVybnMgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBjcmVhdGVDdWJlVGV4dHVyZShcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudCxcbiAgICBpbWFnZXM6IEFycmF5PHtcbiAgICAgIHBvc1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBwb3NZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1k6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICB9PixcbiAgICB3aWR0aDogU2l6ZSxcbiAgICBoZWlnaHQ6IFNpemVcbiAgKTogW251bWJlciwgU2FtcGxlcl0ge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKSBhcyBSbldlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmVDdWJlKDE1LCB0ZXh0dXJlKTtcblxuICAgIGNvbnN0IHdyYXBTID0gVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZTtcbiAgICBjb25zdCB3cmFwVCA9IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2U7XG4gICAgbGV0IG1pbkZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyO1xuICAgIGxldCBtYWdGaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcjtcbiAgICBpZiAoXG4gICAgICAoaW1hZ2VzWzBdLnBvc1ggYXMgYW55KS5oZHJpRm9ybWF0ID09PSBIZHJpRm9ybWF0LkhEUl9MSU5FQVIgJiZcbiAgICAgIHRoaXMuX19nbHchLmlzTm90U3VwcG9ydFdlYkdMMUV4dGVuc2lvbihlbmdpbmUuY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5UZXh0dXJlRmxvYXRMaW5lYXIpXG4gICAgKSB7XG4gICAgICBpZiAobWlwTGV2ZWxDb3VudCA+PSAyKSB7XG4gICAgICAgIG1pbkZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTmVhcmVzdE1pcG1hcE5lYXJlc3Q7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBtaW5GaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLk5lYXJlc3Q7XG4gICAgICB9XG4gICAgICBtYWdGaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLk5lYXJlc3Q7XG4gICAgfSBlbHNlIHtcbiAgICAgIGlmIChtaXBMZXZlbENvdW50ID49IDIpIHtcbiAgICAgICAgbWluRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXI7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBtaW5GaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcjtcbiAgICAgIH1cbiAgICAgIG1hZ0ZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyO1xuICAgIH1cblxuICAgIGNvbnN0IHNhbXBsZXIgPSBuZXcgU2FtcGxlcihlbmdpbmUsIHsgd3JhcFMsIHdyYXBULCBtaW5GaWx0ZXIsIG1hZ0ZpbHRlciB9KTtcbiAgICBzYW1wbGVyLmNyZWF0ZSgpO1xuXG4gICAgY29uc3QgbG9hZEltYWdlVG9HUFUgPSAoaW1hZ2U6IERpcmVjdFRleHR1cmVEYXRhLCBjdWJlTWFwU2lkZTogbnVtYmVyLCBpOiBJbmRleCkgPT4ge1xuICAgICAgaWYgKChpbWFnZSBhcyBhbnkpLmhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuSERSX0xJTkVBUikge1xuICAgICAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgICAgICBnbC50ZXhJbWFnZTJEKFxuICAgICAgICAgIGN1YmVNYXBTaWRlLFxuICAgICAgICAgIGksXG4gICAgICAgICAgZW5naW5lLmNvbmZpZy5pc01vYmlsZSA/IGdsLlJHQjE2RiA6IGdsLlJHQjMyRixcbiAgICAgICAgICAoaW1hZ2UgYXMgYW55KS53aWR0aCxcbiAgICAgICAgICAoaW1hZ2UgYXMgYW55KS5oZWlnaHQsXG4gICAgICAgICAgMCxcbiAgICAgICAgICBnbC5SR0IsXG4gICAgICAgICAgZ2wuRkxPQVQsXG4gICAgICAgICAgKGltYWdlIGFzIGFueSkuZGF0YUZsb2F0XG4gICAgICAgICk7XG4gICAgICB9IGVsc2UgaWYgKChpbWFnZSBhcyBhbnkpLnJnYjllNSAhPSBudWxsKSB7XG4gICAgICAgIC8vIE5hdGl2ZSBzaGFyZWQtZXhwb25lbnQgSERSIGZvcm1hdDogNCBieXRlcyBwZXIgdGV4ZWwgYW5kIGZpbHRlcmFibGUgYnkgdGhlIEdQVSBpblxuICAgICAgICAvLyBsaW5lYXIgcmFkaWFuY2UuIEF2b2lkcyB0aGUgZXh0cmEgbWVtb3J5IG9mIGEgZmxvYXQgY3ViZW1hcC5cbiAgICAgICAgY29uc3QgZ2wyID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgICAgIGdsMi50ZXhJbWFnZTJEKFxuICAgICAgICAgIGN1YmVNYXBTaWRlLFxuICAgICAgICAgIGksXG4gICAgICAgICAgZ2wyLlJHQjlfRTUsXG4gICAgICAgICAgKGltYWdlIGFzIGFueSkud2lkdGgsXG4gICAgICAgICAgKGltYWdlIGFzIGFueSkuaGVpZ2h0LFxuICAgICAgICAgIDAsXG4gICAgICAgICAgZ2wyLlJHQixcbiAgICAgICAgICBnbDIuVU5TSUdORURfSU5UXzVfOV85XzlfUkVWLFxuICAgICAgICAgIChpbWFnZSBhcyBhbnkpLnJnYjllNVxuICAgICAgICApO1xuICAgICAgfSBlbHNlIGlmIChpbWFnZSBpbnN0YW5jZW9mIEhUTUxJbWFnZUVsZW1lbnQgfHwgaW1hZ2UgaW5zdGFuY2VvZiBIVE1MQ2FudmFzRWxlbWVudCkge1xuICAgICAgICBnbC50ZXhJbWFnZTJEKGN1YmVNYXBTaWRlLCBpLCBnbC5SR0JBLCBnbC5SR0JBLCBnbC5VTlNJR05FRF9CWVRFLCBpbWFnZSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBnbC50ZXhJbWFnZTJEKFxuICAgICAgICAgIGN1YmVNYXBTaWRlLFxuICAgICAgICAgIGksXG4gICAgICAgICAgZ2wuUkdCQSxcbiAgICAgICAgICB3aWR0aCAvIDIgKiogaSxcbiAgICAgICAgICBoZWlnaHQgLyAyICoqIGksXG4gICAgICAgICAgMCxcbiAgICAgICAgICBnbC5SR0JBLFxuICAgICAgICAgIGdsLlVOU0lHTkVEX0JZVEUsXG4gICAgICAgICAgaW1hZ2UgYXMgQXJyYXlCdWZmZXJWaWV3XG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgaW1hZ2VzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBpbWFnZSA9IGltYWdlc1tpXTtcbiAgICAgIGxvYWRJbWFnZVRvR1BVKGltYWdlLnBvc1gsIGdsLlRFWFRVUkVfQ1VCRV9NQVBfUE9TSVRJVkVfWCwgaSk7XG4gICAgICBsb2FkSW1hZ2VUb0dQVShpbWFnZS5uZWdYLCBnbC5URVhUVVJFX0NVQkVfTUFQX05FR0FUSVZFX1gsIGkpO1xuICAgICAgbG9hZEltYWdlVG9HUFUoaW1hZ2UucG9zWSwgZ2wuVEVYVFVSRV9DVUJFX01BUF9QT1NJVElWRV9ZLCBpKTtcbiAgICAgIGxvYWRJbWFnZVRvR1BVKGltYWdlLm5lZ1ksIGdsLlRFWFRVUkVfQ1VCRV9NQVBfTkVHQVRJVkVfWSwgaSk7XG4gICAgICBsb2FkSW1hZ2VUb0dQVShpbWFnZS5wb3NaLCBnbC5URVhUVVJFX0NVQkVfTUFQX1BPU0lUSVZFX1osIGkpO1xuICAgICAgbG9hZEltYWdlVG9HUFUoaW1hZ2UubmVnWiwgZ2wuVEVYVFVSRV9DVUJFX01BUF9ORUdBVElWRV9aLCBpKTtcbiAgICB9XG4gICAgLy8gV2ViR0wyIHRyZWF0cyBhIG1pcG1hcHBlZCB0ZXh0dXJlIHdob3NlIGNoYWluIHN0b3BzIGFib3ZlIDF4MSBhcyBtaXBtYXAtaW5jb21wbGV0ZSBhbmRcbiAgICAvLyByZXR1cm5zIGJsYWNrIGZvciBldmVyeSBzYW1wbGUuIFRoZSBjb21wYWN0IHNwZWN1bGFyIC8gc2hlZW4gSUJMIGJha2VzIGludGVudGlvbmFsbHkgc3RvcFxuICAgIC8vIGF0IDh4OCAoc2VlIGRvY3MvZGVzaWduLW5vdGVzL3NwZWN1bGFyLWlibC1taXAtc2tpcC5tZCksIHNvIGNhcCB0aGUgbGV2ZWwgcmFuZ2UgYXQgdGhlXG4gICAgLy8gbGFzdCB1cGxvYWRlZCBsZXZlbCB0byBrZWVwIHRoZSB0ZXh0dXJlIGNvbXBsZXRlLiBJbW11dGFibGUgdGV4U3RvcmFnZSB0ZXh0dXJlcyBkZWZpbmVcbiAgICAvLyB0aGVpciByYW5nZSBhdCBhbGxvY2F0aW9uIGFuZCBkbyBub3QgbmVlZCB0aGlzLlxuICAgIGlmICh0aGlzLl9fZ2x3IS5pc1dlYkdMMiAmJiBpbWFnZXMubGVuZ3RoID4gMCkge1xuICAgICAgY29uc3QgZ2wyID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgICBnbDIudGV4UGFyYW1ldGVyaShnbDIuVEVYVFVSRV9DVUJFX01BUCwgZ2wyLlRFWFRVUkVfTUFYX0xFVkVMLCBpbWFnZXMubGVuZ3RoIC0gMSk7XG4gICAgfVxuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmVDdWJlKDE1KTtcblxuICAgIHJldHVybiBbcmVzb3VyY2VIYW5kbGUsIHNhbXBsZXJdO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBDdWJlIFRleHR1cmUgZnJvbSBpbWFnZSBmaWxlcy5cbiAgICogQHBhcmFtIGJhc2VVcmkgdGhlIGJhc2UgdXJpIHRvIGxvYWQgaW1hZ2VzO1xuICAgKiBAcGFyYW0gbWlwTGV2ZWxDb3VudCB0aGUgbnVtYmVyIG9mIG1pcCBsZXZlbHMgKGluY2x1ZGUgcm9vdCBsZXZlbCkuIGlmIG5vIG1pcG1hcCwgdGhlIHZhbHVlIHNob3VsZCBiZSAxO1xuICAgKiBAcmV0dXJucyB0aGUgV2ViR0xSZXNvdXJjZUhhbmRsZSBmb3IgdGhlIGdlbmVyYXRlZCBDdWJlIFRleHR1cmVcbiAgICovXG4gIGFzeW5jIGNyZWF0ZUN1YmVUZXh0dXJlRnJvbUZpbGVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGJhc2VVcmk6IHN0cmluZyxcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudCxcbiAgICBpc05hbWVQb3NOZWc6IGJvb2xlYW4sXG4gICAgaGRyaUZvcm1hdDogSGRyaUZvcm1hdEVudW1cbiAgKSB7XG4gICAgcmV0dXJuIHRoaXMuX19maWxlTG9hZGVyLmNyZWF0ZUN1YmVUZXh0dXJlRnJvbUZpbGVzKGVuZ2luZSwgYmFzZVVyaSwgbWlwTGV2ZWxDb3VudCwgaXNOYW1lUG9zTmVnLCBoZHJpRm9ybWF0KTtcbiAgfVxuXG4gIGNyZWF0ZUN1YmVUZXh0dXJlRnJvbUJhc2lzKFxuICAgIGJhc2lzRmlsZTogQmFzaXNGaWxlLFxuICAgIHtcbiAgICAgIG1hZ0ZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgbWluRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXIsXG4gICAgICB3cmFwUyA9IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0LFxuICAgICAgd3JhcFQgPSBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICAgIGJvcmRlciA9IDAsXG4gICAgfVxuICApIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBsZXQgYmFzaXNDb21wcmVzc2lvblR5cGU6IEJhc2lzQ29tcHJlc3Npb25UeXBlRW51bTtcbiAgICBsZXQgY29tcHJlc3Npb25UeXBlOiBJbmRleDtcblxuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlQ3ViZSgxNSwgdGV4dHVyZSk7XG5cbiAgICBjb25zdCBzM3RjID0gZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfczN0YycpO1xuICAgIGlmIChzM3RjKSB7XG4gICAgICBiYXNpc0NvbXByZXNzaW9uVHlwZSA9IEJhc2lzQ29tcHJlc3Npb25UeXBlLkJDMztcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IHMzdGMuQ09NUFJFU1NFRF9SR0JBX1MzVENfRFhUNV9FWFQ7XG4gICAgfVxuICAgIGNvbnN0IGV0YzEgPSBnbC5nZXRFeHRlbnNpb24oJ1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9ldGMxJyk7XG4gICAgaWYgKGV0YzEpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuRVRDMTtcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IGV0YzEuQ09NUFJFU1NFRF9SR0JfRVRDMV9XRUJHTDtcbiAgICB9XG4gICAgY29uc3QgYXRjID0gZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfYXRjJyk7XG4gICAgaWYgKGF0Yykge1xuICAgICAgYmFzaXNDb21wcmVzc2lvblR5cGUgPSBCYXNpc0NvbXByZXNzaW9uVHlwZS5BVENfUkdCQTtcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IGF0Yy5DT01QUkVTU0VEX1JHQkFfQVRDX0lOVEVSUE9MQVRFRF9BTFBIQV9XRUJHTDtcbiAgICB9XG4gICAgY29uc3QgZXRjMiA9IGdsLmdldEV4dGVuc2lvbignV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2V0YycpO1xuICAgIGlmIChldGMyKSB7XG4gICAgICBiYXNpc0NvbXByZXNzaW9uVHlwZSA9IEJhc2lzQ29tcHJlc3Npb25UeXBlLkVUQzI7XG4gICAgICBjb21wcmVzc2lvblR5cGUgPSBldGMyLkNPTVBSRVNTRURfUkdCQThfRVRDMl9FQUM7XG4gICAgfVxuICAgIGNvbnN0IHB2cnRjID1cbiAgICAgIGdsLmdldEV4dGVuc2lvbignV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3B2cnRjJykgfHwgZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJLSVRfV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3B2cnRjJyk7XG4gICAgaWYgKHB2cnRjKSB7XG4gICAgICBiYXNpc0NvbXByZXNzaW9uVHlwZSA9IEJhc2lzQ29tcHJlc3Npb25UeXBlLlBWUlRDMV9SR0JBO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gcHZydGMuQ09NUFJFU1NFRF9SR0JBX1BWUlRDXzRCUFBWMV9JTUc7XG4gICAgfVxuICAgIGNvbnN0IGFzdGMgPSBnbC5nZXRFeHRlbnNpb24oJ1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hc3RjJyk7XG4gICAgaWYgKGFzdGMpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuQVNUQztcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IGFzdGMuQ09NUFJFU1NFRF9SR0JBX0FTVENfNHg0X0tIUjtcbiAgICB9XG5cbiAgICBjb25zdCBudW1JbWFnZXMgPSBiYXNpc0ZpbGUuZ2V0TnVtSW1hZ2VzKCk7XG4gICAgY29uc3QgbWlwbWFwRGVwdGggPSBiYXNpc0ZpbGUuZ2V0TnVtTGV2ZWxzKDApO1xuXG4gICAgZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFX0NVQkVfTUFQLCBnbC5URVhUVVJFX1dSQVBfUywgd3JhcFMuaW5kZXgpO1xuICAgIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV9DVUJFX01BUCwgZ2wuVEVYVFVSRV9XUkFQX1QsIHdyYXBULmluZGV4KTtcbiAgICBpZiAobWlwbWFwRGVwdGggPj0gMikge1xuICAgICAgZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFX0NVQkVfTUFQLCBnbC5URVhUVVJFX01JTl9GSUxURVIsIG1pbkZpbHRlci5pbmRleCk7XG4gICAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfQ1VCRV9NQVAsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgbWFnRmlsdGVyLmluZGV4KTtcbiAgICB9IGVsc2Uge1xuICAgICAgbGV0IG1pbkZpbHRlcl8gPSBtaW5GaWx0ZXI7XG4gICAgICBpZiAobWluRmlsdGVyID09PSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhck1pcG1hcExpbmVhcikge1xuICAgICAgICBtaW5GaWx0ZXJfID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXI7XG4gICAgICB9XG4gICAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfQ1VCRV9NQVAsIGdsLlRFWFRVUkVfTUlOX0ZJTFRFUiwgbWluRmlsdGVyXy5pbmRleCk7XG4gICAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfQ1VCRV9NQVAsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgbWFnRmlsdGVyLmluZGV4KTtcbiAgICB9XG5cbiAgICAvLyBHZXQgYmFzZSBsZXZlbCAobWlwbWFwIGxldmVsIDApIGRpbWVuc2lvbnNcbiAgICBjb25zdCBiYXNlTGV2ZWxXaWR0aCA9IGJhc2lzRmlsZS5nZXRJbWFnZVdpZHRoKDAsIDApO1xuICAgIGNvbnN0IGJhc2VMZXZlbEhlaWdodCA9IGJhc2lzRmlsZS5nZXRJbWFnZUhlaWdodCgwLCAwKTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWlwbWFwRGVwdGg7IGkrKykge1xuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBudW1JbWFnZXM7IGorKykge1xuICAgICAgICBjb25zdCB3aWR0aCA9IGJhc2lzRmlsZS5nZXRJbWFnZVdpZHRoKGosIGkpO1xuICAgICAgICBjb25zdCBoZWlnaHQgPSBiYXNpc0ZpbGUuZ2V0SW1hZ2VIZWlnaHQoaiwgaSk7XG4gICAgICAgIGNvbnN0IHRleHR1cmVTb3VyY2UgPSBkZWNvZGVCYXNpc0ltYWdlKGJhc2lzRmlsZSwgYmFzaXNDb21wcmVzc2lvblR5cGUhLCBqLCBpKTtcbiAgICAgICAgZ2wuY29tcHJlc3NlZFRleEltYWdlMkQoXG4gICAgICAgICAgZ2wuVEVYVFVSRV9DVUJFX01BUF9QT1NJVElWRV9YICsgaixcbiAgICAgICAgICBpLFxuICAgICAgICAgIGNvbXByZXNzaW9uVHlwZSEsXG4gICAgICAgICAgd2lkdGgsXG4gICAgICAgICAgaGVpZ2h0LFxuICAgICAgICAgIGJvcmRlcixcbiAgICAgICAgICB0ZXh0dXJlU291cmNlXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZUN1YmUoMTUpO1xuXG4gICAgcmV0dXJuIHsgcmVzb3VyY2VIYW5kbGUsIHdpZHRoOiBiYXNlTGV2ZWxXaWR0aCwgaGVpZ2h0OiBiYXNlTGV2ZWxIZWlnaHQgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBwaXhlbCBkYXRhIGZyb20gYSBzcGVjaWZpYyBmYWNlIG9mIGEgY3ViZSB0ZXh0dXJlLlxuICAgKiBUaGlzIGNyZWF0ZXMgYSB0ZW1wb3JhcnkgZnJhbWVidWZmZXIsIGF0dGFjaGVzIHRoZSBjdWJlIGZhY2UsIGFuZCByZWFkcyB0aGUgcGl4ZWxzLlxuICAgKiBGb3IgZmxvYXRpbmctcG9pbnQgdGV4dHVyZXMgKEhEUiksIGl0IHVzZXMgYSBzaGFkZXItYmFzZWQgYXBwcm9hY2ggdG8gc2FtcGxlIGFuZCBjb252ZXJ0LlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgY3ViZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSBmYWNlIHRleHR1cmVcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgZmFjZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBmYWNlSW5kZXggLSBJbmRleCBvZiB0aGUgY3ViZSBmYWNlICgwPStYLCAxPS1YLCAyPStZLCAzPS1ZLCA0PStaLCA1PS1aKVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHJlc29sdmluZyB0byB0aGUgcGl4ZWwgZGF0YSBhcyBhIFVpbnQ4QXJyYXkgKFJHQkEgZm9ybWF0KVxuICAgKi9cbiAgYXN5bmMgZ2V0Q3ViZVRleHR1cmVQaXhlbERhdGEoXG4gICAgdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGZhY2VJbmRleDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpIGFzIFdlYkdMMlJlbmRlcmluZ0NvbnRleHQ7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh0ZXh0dXJlSGFuZGxlKSBhcyBXZWJHTFRleHR1cmU7XG5cbiAgICAvLyBDcmVhdGUgYSB0ZW1wb3JhcnkgZnJhbWVidWZmZXJcbiAgICBjb25zdCBmYm8gPSBnbC5jcmVhdGVGcmFtZWJ1ZmZlcigpO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgZmJvKTtcblxuICAgIC8vIEF0dGFjaCB0aGUgY3ViZSBmYWNlIHRvIHRoZSBmcmFtZWJ1ZmZlclxuICAgIC8vIGZhY2VJbmRleDogMD0rWCwgMT0tWCwgMj0rWSwgMz0tWSwgND0rWiwgNT0tWlxuICAgIGNvbnN0IGN1YmVGYWNlVGFyZ2V0ID0gZ2wuVEVYVFVSRV9DVUJFX01BUF9QT1NJVElWRV9YICsgZmFjZUluZGV4O1xuICAgIGdsLmZyYW1lYnVmZmVyVGV4dHVyZTJEKGdsLkZSQU1FQlVGRkVSLCBnbC5DT0xPUl9BVFRBQ0hNRU5UMCwgY3ViZUZhY2VUYXJnZXQsIHRleHR1cmUsIDApO1xuXG4gICAgLy8gQ2hlY2sgZnJhbWVidWZmZXIgc3RhdHVzXG4gICAgY29uc3Qgc3RhdHVzID0gZ2wuY2hlY2tGcmFtZWJ1ZmZlclN0YXR1cyhnbC5GUkFNRUJVRkZFUik7XG4gICAgaWYgKHN0YXR1cyAhPT0gZ2wuRlJBTUVCVUZGRVJfQ09NUExFVEUpIHtcbiAgICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgbnVsbCk7XG4gICAgICBnbC5kZWxldGVGcmFtZWJ1ZmZlcihmYm8pO1xuXG4gICAgICAvLyBGcmFtZWJ1ZmZlciBpbmNvbXBsZXRlIC0gdXNlIHNoYWRlci1iYXNlZCBhcHByb2FjaCBmb3IgSERSIGN1YmVtYXBzXG4gICAgICAvLyBXaGVuIGZyYW1lYnVmZmVyIGF0dGFjaG1lbnQgZmFpbHMsIGl0J3MgdHlwaWNhbGx5IGJlY2F1c2UgdGhlIHRleHR1cmUgaXMgYSBmbG9hdGluZy1wb2ludCAoSERSKSBmb3JtYXRcbiAgICAgIC8vIHRoYXQgY2Fubm90IGJlIGRpcmVjdGx5IGF0dGFjaGVkIGZvciByZWFkaW5nLCBzbyB3ZSBhc3N1bWUgaXNIZHJGb3JtYXQgPSB0cnVlXG4gICAgICByZXR1cm4gdGhpcy5fX3JlYWRDdWJlVGV4dHVyZVdpdGhTaGFkZXIoZ2wsIHRleHR1cmUsIHdpZHRoLCBoZWlnaHQsIGZhY2VJbmRleCwgdHJ1ZSk7XG4gICAgfVxuXG4gICAgLy8gUmVhZCB0aGUgcGl4ZWwgZGF0YSBkaXJlY3RseSAoZm9yIG5vbi1mbG9hdGluZy1wb2ludCB0ZXh0dXJlcylcbiAgICBjb25zdCBkYXRhID0gbmV3IFVpbnQ4QXJyYXkod2lkdGggKiBoZWlnaHQgKiA0KTtcbiAgICBnbC5yZWFkUGl4ZWxzKDAsIDAsIHdpZHRoLCBoZWlnaHQsIGdsLlJHQkEsIGdsLlVOU0lHTkVEX0JZVEUsIGRhdGEpO1xuXG4gICAgLy8gQ2xlYW51cFxuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgbnVsbCk7XG4gICAgZ2wuZGVsZXRlRnJhbWVidWZmZXIoZmJvKTtcblxuICAgIHJldHVybiBkYXRhO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIGN1YmUgdGV4dHVyZSBkYXRhIHVzaW5nIGEgc2hhZGVyLWJhc2VkIGFwcHJvYWNoLlxuICAgKiBUaGlzIGlzIHVzZWQgZm9yIEhEUi9mbG9hdCB0ZXh0dXJlcyB0aGF0IGNhbm5vdCBiZSByZWFkIGRpcmVjdGx5LlxuICAgKlxuICAgKiBAcGFyYW0gZ2wgLSBXZWJHTDIgcmVuZGVyaW5nIGNvbnRleHRcbiAgICogQHBhcmFtIGN1YmVUZXh0dXJlIC0gVGhlIGN1YmUgdGV4dHVyZSB0byByZWFkIGZyb21cbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSBmYWNlIHRleHR1cmVcbiAgICogQHBhcmFtIGZhY2VJbmRleCAtIEluZGV4IG9mIHRoZSBjdWJlIGZhY2UgKDA9K1gsIDE9LVgsIDI9K1ksIDM9LVksIDQ9K1osIDU9LVopXG4gICAqIEBwYXJhbSBpc0hkckZvcm1hdCAtIFdoZXRoZXIgdGhlIHRleHR1cmUgaXMgSERSIGZvcm1hdCAoYXBwbGllcyB0b25lIG1hcHBpbmcgYW5kIGdhbW1hIGNvcnJlY3Rpb24gaWYgdHJ1ZSlcbiAgICovXG4gIHByaXZhdGUgX19yZWFkQ3ViZVRleHR1cmVXaXRoU2hhZGVyKFxuICAgIGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LFxuICAgIGN1YmVUZXh0dXJlOiBXZWJHTFRleHR1cmUsXG4gICAgd2lkdGg6IG51bWJlcixcbiAgICBoZWlnaHQ6IG51bWJlcixcbiAgICBmYWNlSW5kZXg6IG51bWJlcixcbiAgICBpc0hkckZvcm1hdDogYm9vbGVhblxuICApOiBVaW50OEFycmF5IHtcbiAgICAvLyBTYXZlIGFsbCBXZWJHTCBzdGF0ZSB0aGF0IHdlJ2xsIG1vZGlmeVxuICAgIGNvbnN0IHByZXZWaWV3cG9ydCA9IGdsLmdldFBhcmFtZXRlcihnbC5WSUVXUE9SVCk7XG4gICAgY29uc3QgcHJldlByb2dyYW0gPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQ1VSUkVOVF9QUk9HUkFNKTtcbiAgICBjb25zdCBwcmV2VkFPID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlZFUlRFWF9BUlJBWV9CSU5ESU5HKTtcbiAgICBjb25zdCBwcmV2QXJyYXlCdWZmZXIgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuQVJSQVlfQlVGRkVSX0JJTkRJTkcpO1xuICAgIGNvbnN0IHByZXZGcmFtZWJ1ZmZlciA9IGdsLmdldFBhcmFtZXRlcihnbC5GUkFNRUJVRkZFUl9CSU5ESU5HKTtcbiAgICBjb25zdCBwcmV2QWN0aXZlVGV4dHVyZSA9IGdsLmdldFBhcmFtZXRlcihnbC5BQ1RJVkVfVEVYVFVSRSk7XG4gICAgY29uc3QgcHJldlRleHR1cmVDdWJlTWFwID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlRFWFRVUkVfQklORElOR19DVUJFX01BUCk7XG4gICAgY29uc3QgcHJldlRleHR1cmUyRCA9IGdsLmdldFBhcmFtZXRlcihnbC5URVhUVVJFX0JJTkRJTkdfMkQpO1xuXG4gICAgLy8gQ3JlYXRlIHNoYWRlciBwcm9ncmFtIGZvciBzYW1wbGluZyBjdWJlbWFwXG4gICAgY29uc3QgdmVydGV4U2hhZGVyU291cmNlID0gYCN2ZXJzaW9uIDMwMCBlc1xuICAgICAgaW4gdmVjMiBhX3Bvc2l0aW9uO1xuICAgICAgb3V0IHZlYzIgdl90ZXhDb29yZDtcbiAgICAgIHZvaWQgbWFpbigpIHtcbiAgICAgICAgdl90ZXhDb29yZCA9IGFfcG9zaXRpb24gKiAwLjUgKyAwLjU7XG4gICAgICAgIGdsX1Bvc2l0aW9uID0gdmVjNChhX3Bvc2l0aW9uLCAwLjAsIDEuMCk7XG4gICAgICB9XG4gICAgYDtcblxuICAgIGNvbnN0IGZyYWdtZW50U2hhZGVyU291cmNlID0gYCN2ZXJzaW9uIDMwMCBlc1xuICAgICAgcHJlY2lzaW9uIGhpZ2hwIGZsb2F0O1xuICAgICAgdW5pZm9ybSBzYW1wbGVyQ3ViZSB1X2N1YmVtYXA7XG4gICAgICB1bmlmb3JtIGludCB1X2ZhY2VJbmRleDtcbiAgICAgIHVuaWZvcm0gaW50IHVfaXNIZHI7XG4gICAgICBpbiB2ZWMyIHZfdGV4Q29vcmQ7XG4gICAgICBvdXQgdmVjNCBmcmFnQ29sb3I7XG5cbiAgICAgIHZlYzMgZ2V0RGlyZWN0aW9uKGludCBmYWNlLCB2ZWMyIHV2KSB7XG4gICAgICAgIHZlYzIgc3QgPSB1diAqIDIuMCAtIDEuMDtcbiAgICAgICAgaWYgKGZhY2UgPT0gMCkgcmV0dXJuIHZlYzMoIDEuMCwgLXN0LnksIC1zdC54KTsgLy8gK1hcbiAgICAgICAgaWYgKGZhY2UgPT0gMSkgcmV0dXJuIHZlYzMoLTEuMCwgLXN0LnksICBzdC54KTsgLy8gLVhcbiAgICAgICAgaWYgKGZhY2UgPT0gMikgcmV0dXJuIHZlYzMoIHN0LngsICAxLjAsICBzdC55KTsgLy8gK1lcbiAgICAgICAgaWYgKGZhY2UgPT0gMykgcmV0dXJuIHZlYzMoIHN0LngsIC0xLjAsIC1zdC55KTsgLy8gLVlcbiAgICAgICAgaWYgKGZhY2UgPT0gNCkgcmV0dXJuIHZlYzMoIHN0LngsIC1zdC55LCAgMS4wKTsgLy8gK1pcbiAgICAgICAgcmV0dXJuIHZlYzMoLXN0LngsIC1zdC55LCAtMS4wKTsgLy8gLVpcbiAgICAgIH1cblxuICAgICAgdm9pZCBtYWluKCkge1xuICAgICAgICB2ZWMzIGRpciA9IG5vcm1hbGl6ZShnZXREaXJlY3Rpb24odV9mYWNlSW5kZXgsIHZfdGV4Q29vcmQpKTtcbiAgICAgICAgdmVjMyBjb2xvciA9IHRleHR1cmUodV9jdWJlbWFwLCBkaXIpLnJnYjtcblxuICAgICAgICAvLyBPbmx5IGFwcGx5IHRvbmUgbWFwcGluZyBhbmQgZ2FtbWEgY29ycmVjdGlvbiBmb3IgSERSIHRleHR1cmVzXG4gICAgICAgIC8vIExEUiB0ZXh0dXJlcyAoZS5nLiwgUkdCQTgpIHNob3VsZCBwYXNzIHRocm91Z2ggdW5jaGFuZ2VkXG4gICAgICAgIGlmICh1X2lzSGRyICE9IDApIHtcbiAgICAgICAgICAvLyBSZWluaGFyZCB0b25lIG1hcHBpbmdcbiAgICAgICAgICBjb2xvciA9IGNvbG9yIC8gKDEuMCArIGNvbG9yKTtcblxuICAgICAgICAgIC8vIEdhbW1hIGNvcnJlY3Rpb25cbiAgICAgICAgICBjb2xvciA9IHBvdyhjb2xvciwgdmVjMygxLjAgLyAyLjIpKTtcbiAgICAgICAgfVxuXG4gICAgICAgIGZyYWdDb2xvciA9IHZlYzQoY29sb3IsIDEuMCk7XG4gICAgICB9XG4gICAgYDtcblxuICAgIC8vIENvbXBpbGUgc2hhZGVyc1xuICAgIGNvbnN0IHZlcnRleFNoYWRlciA9IGdsLmNyZWF0ZVNoYWRlcihnbC5WRVJURVhfU0hBREVSKSE7XG4gICAgZ2wuc2hhZGVyU291cmNlKHZlcnRleFNoYWRlciwgdmVydGV4U2hhZGVyU291cmNlKTtcbiAgICBnbC5jb21waWxlU2hhZGVyKHZlcnRleFNoYWRlcik7XG5cbiAgICBjb25zdCBmcmFnbWVudFNoYWRlciA9IGdsLmNyZWF0ZVNoYWRlcihnbC5GUkFHTUVOVF9TSEFERVIpITtcbiAgICBnbC5zaGFkZXJTb3VyY2UoZnJhZ21lbnRTaGFkZXIsIGZyYWdtZW50U2hhZGVyU291cmNlKTtcbiAgICBnbC5jb21waWxlU2hhZGVyKGZyYWdtZW50U2hhZGVyKTtcblxuICAgIGNvbnN0IHByb2dyYW0gPSBnbC5jcmVhdGVQcm9ncmFtKCkhO1xuICAgIGdsLmF0dGFjaFNoYWRlcihwcm9ncmFtLCB2ZXJ0ZXhTaGFkZXIpO1xuICAgIGdsLmF0dGFjaFNoYWRlcihwcm9ncmFtLCBmcmFnbWVudFNoYWRlcik7XG4gICAgZ2wubGlua1Byb2dyYW0ocHJvZ3JhbSk7XG5cbiAgICAvLyBDcmVhdGUgYSBkZWRpY2F0ZWQgVkFPIGZvciBvdXIgcXVhZCByZW5kZXJpbmdcbiAgICBjb25zdCB2YW8gPSBnbC5jcmVhdGVWZXJ0ZXhBcnJheSgpO1xuICAgIGdsLmJpbmRWZXJ0ZXhBcnJheSh2YW8pO1xuXG4gICAgLy8gQ3JlYXRlIGZ1bGxzY3JlZW4gcXVhZFxuICAgIGNvbnN0IHF1YWRCdWZmZXIgPSBnbC5jcmVhdGVCdWZmZXIoKTtcbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgcXVhZEJ1ZmZlcik7XG4gICAgZ2wuYnVmZmVyRGF0YShnbC5BUlJBWV9CVUZGRVIsIG5ldyBGbG9hdDMyQXJyYXkoWy0xLCAtMSwgMSwgLTEsIC0xLCAxLCAxLCAxXSksIGdsLlNUQVRJQ19EUkFXKTtcblxuICAgIGNvbnN0IHBvc2l0aW9uTG9jID0gZ2wuZ2V0QXR0cmliTG9jYXRpb24ocHJvZ3JhbSwgJ2FfcG9zaXRpb24nKTtcbiAgICBnbC5lbmFibGVWZXJ0ZXhBdHRyaWJBcnJheShwb3NpdGlvbkxvYyk7XG4gICAgZ2wudmVydGV4QXR0cmliUG9pbnRlcihwb3NpdGlvbkxvYywgMiwgZ2wuRkxPQVQsIGZhbHNlLCAwLCAwKTtcblxuICAgIC8vIENyZWF0ZSByZW5kZXIgdGFyZ2V0XG4gICAgY29uc3QgcmVuZGVyVGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKTtcbiAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFXzJELCByZW5kZXJUZXh0dXJlKTtcbiAgICBnbC50ZXhJbWFnZTJEKGdsLlRFWFRVUkVfMkQsIDAsIGdsLlJHQkE4LCB3aWR0aCwgaGVpZ2h0LCAwLCBnbC5SR0JBLCBnbC5VTlNJR05FRF9CWVRFLCBudWxsKTtcbiAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlRFWFRVUkVfTUlOX0ZJTFRFUiwgZ2wuTElORUFSKTtcbiAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgZ2wuTElORUFSKTtcblxuICAgIGNvbnN0IGZibyA9IGdsLmNyZWF0ZUZyYW1lYnVmZmVyKCk7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBmYm8pO1xuICAgIGdsLmZyYW1lYnVmZmVyVGV4dHVyZTJEKGdsLkZSQU1FQlVGRkVSLCBnbC5DT0xPUl9BVFRBQ0hNRU5UMCwgZ2wuVEVYVFVSRV8yRCwgcmVuZGVyVGV4dHVyZSwgMCk7XG5cbiAgICAvLyBSZW5kZXJcbiAgICBnbC52aWV3cG9ydCgwLCAwLCB3aWR0aCwgaGVpZ2h0KTtcbiAgICBnbC51c2VQcm9ncmFtKHByb2dyYW0pO1xuXG4gICAgZ2wuYWN0aXZlVGV4dHVyZShnbC5URVhUVVJFMCk7XG4gICAgZ2wuYmluZFRleHR1cmUoZ2wuVEVYVFVSRV9DVUJFX01BUCwgY3ViZVRleHR1cmUpO1xuICAgIGdsLnVuaWZvcm0xaShnbC5nZXRVbmlmb3JtTG9jYXRpb24ocHJvZ3JhbSwgJ3VfY3ViZW1hcCcpLCAwKTtcbiAgICBnbC51bmlmb3JtMWkoZ2wuZ2V0VW5pZm9ybUxvY2F0aW9uKHByb2dyYW0sICd1X2ZhY2VJbmRleCcpLCBmYWNlSW5kZXgpO1xuICAgIGdsLnVuaWZvcm0xaShnbC5nZXRVbmlmb3JtTG9jYXRpb24ocHJvZ3JhbSwgJ3VfaXNIZHInKSwgaXNIZHJGb3JtYXQgPyAxIDogMCk7XG5cbiAgICBnbC5kcmF3QXJyYXlzKGdsLlRSSUFOR0xFX1NUUklQLCAwLCA0KTtcblxuICAgIC8vIFJlYWQgcGl4ZWxzXG4gICAgY29uc3QgZGF0YSA9IG5ldyBVaW50OEFycmF5KHdpZHRoICogaGVpZ2h0ICogNCk7XG4gICAgZ2wucmVhZFBpeGVscygwLCAwLCB3aWR0aCwgaGVpZ2h0LCBnbC5SR0JBLCBnbC5VTlNJR05FRF9CWVRFLCBkYXRhKTtcblxuICAgIC8vIENsZWFudXAgcmVzb3VyY2VzXG4gICAgZ2wuZGVsZXRlRnJhbWVidWZmZXIoZmJvKTtcbiAgICBnbC5kZWxldGVUZXh0dXJlKHJlbmRlclRleHR1cmUpO1xuICAgIGdsLmRlbGV0ZUJ1ZmZlcihxdWFkQnVmZmVyKTtcbiAgICBnbC5kZWxldGVWZXJ0ZXhBcnJheSh2YW8pO1xuICAgIGdsLmRlbGV0ZVByb2dyYW0ocHJvZ3JhbSk7XG4gICAgZ2wuZGVsZXRlU2hhZGVyKHZlcnRleFNoYWRlcik7XG4gICAgZ2wuZGVsZXRlU2hhZGVyKGZyYWdtZW50U2hhZGVyKTtcblxuICAgIC8vIFJlc3RvcmUgYWxsIFdlYkdMIHN0YXRlXG4gICAgZ2wuYmluZFZlcnRleEFycmF5KHByZXZWQU8pO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCBwcmV2QXJyYXlCdWZmZXIpO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgcHJldkZyYW1lYnVmZmVyKTtcbiAgICBnbC5hY3RpdmVUZXh0dXJlKHByZXZBY3RpdmVUZXh0dXJlKTtcbiAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFX0NVQkVfTUFQLCBwcmV2VGV4dHVyZUN1YmVNYXApO1xuICAgIGdsLmJpbmRUZXh0dXJlKGdsLlRFWFRVUkVfMkQsIHByZXZUZXh0dXJlMkQpO1xuICAgIGdsLnVzZVByb2dyYW0ocHJldlByb2dyYW0pO1xuICAgIGdsLnZpZXdwb3J0KHByZXZWaWV3cG9ydFswXSwgcHJldlZpZXdwb3J0WzFdLCBwcmV2Vmlld3BvcnRbMl0sIHByZXZWaWV3cG9ydFszXSk7XG5cbiAgICByZXR1cm4gZGF0YTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsNEJBQTJEO0FBQ3BFLFNBQVMsa0JBQXVDO0FBQ2hELFNBQVMsd0JBQXdCO0FBR2pDLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMsZUFBZTtBQUl4QixTQUFTLGtDQUFrQztBQUUzQyxTQUFTLHNCQUFzQjtBQXFCeEIsSUFBTSxvQkFBTixNQUF3QjtBQUFBLEVBSTdCLFlBQVksV0FBc0M7QUFDaEQsU0FBS0EsS0FBYztBQUNuQixTQUFLQyxLQUFlLElBQUksMkJBQTJCO0FBQUEsTUFDakQsbUJBQW1CLE1BQU0sS0FBS0QsR0FBWSxrQkFBa0I7QUFBQSxNQUM1RCxtQkFBbUIsQ0FBQyxRQUFRLGVBQWUsUUFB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QUFNLEdBQUcsZUFBZSxJQUFJO0FBQzNGLE9BQUcsY0FBYyxHQUFHLFlBQVksR0FBRyxvQkFBb0IsR0FBRyxNQUFNO0FBQ2hFLE9BQUcsY0FBYyxHQUFHLFlBQVksR0FBRyxvQkFBb0IsR0FBRyxNQUFNO0FBRWhFLFVBQU0sTUFBTSxHQUFHLGtCQUFrQjtBQUNqQyxPQUFHLGdCQUFnQixHQUFHLGFBQWEsR0FBRztBQUN0QyxPQUFHLHFCQUFxQixHQUFHLGFBQWEsR0FBRyxtQkFBbUIsR0FBRyxZQUFZLGVBQWUsQ0FBQztBQUc3RixPQUFHLFNBQVMsR0FBRyxHQUFHLE9BQU8sTUFBTTtBQUMvQixPQUFHLFdBQVcsT0FBTztBQUVyQixPQUFHLGNBQWMsR0FBRyxRQUFRO0FBQzVCLE9BQUcsWUFBWSxHQUFHLGtCQUFrQixXQUFXO0FBQy9DLE9BQUcsVUFBVSxHQUFHLG1CQUFtQixTQUFTLFdBQVcsR0FBRyxDQUFDO0FBQzNELE9BQUcsVUFBVSxHQUFHLG1CQUFtQixTQUFTLGFBQWEsR0FBRyxTQUFTO0FBQ3JFLE9BQUcsVUFBVSxHQUFHLG1CQUFtQixTQUFTLFNBQVMsR0FBRyxjQUFjLElBQUksQ0FBQztBQUUzRSxPQUFHLFdBQVcsR0FBRyxnQkFBZ0IsR0FBRyxDQUFDO0FBR3JDLFVBQU0sT0FBTyxJQUFJLFdBQVcsUUFBUSxTQUFTLENBQUM7QUFDOUMsT0FBRyxXQUFXLEdBQUcsR0FBRyxPQUFPLFFBQVEsR0FBRyxNQUFNLEdBQUcsZUFBZSxJQUFJO0FBR2xFLE9BQUcsa0JBQWtCLEdBQUc7QUFDeEIsT0FBRyxjQUFjLGFBQWE7QUFDOUIsT0FBRyxhQUFhLFVBQVU7QUFDMUIsT0FBRyxrQkFBa0IsR0FBRztBQUN4QixPQUFHLGNBQWMsT0FBTztBQUN4QixPQUFHLGFBQWEsWUFBWTtBQUM1QixPQUFHLGFBQWEsY0FBYztBQUc5QixPQUFHLGdCQUFnQixPQUFPO0FBQzFCLE9BQUcsV0FBVyxHQUFHLGNBQWMsZUFBZTtBQUM5QyxPQUFHLGdCQUFnQixHQUFHLGFBQWEsZUFBZTtBQUNsRCxPQUFHLGNBQWMsaUJBQWlCO0FBQ2xDLE9BQUcsWUFBWSxHQUFHLGtCQUFrQixrQkFBa0I7QUFDdEQsT0FBRyxZQUFZLEdBQUcsWUFBWSxhQUFhO0FBQzNDLE9BQUcsV0FBVyxXQUFXO0FBQ3pCLE9BQUcsU0FBUyxhQUFhLENBQUMsR0FBRyxhQUFhLENBQUMsR0FBRyxhQUFhLENBQUMsR0FBRyxhQUFhLENBQUMsQ0FBQztBQUU5RSxXQUFPO0FBQUEsRUFDVDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX3Jlc291cmNlcyIsICJfX2ZpbGVMb2FkZXIiLCAiX19nbHciLCAiX19yZWdpc3RlclJlc291cmNlIiwgImdsIiwgIl9fcmVhZEN1YmVUZXh0dXJlV2l0aFNoYWRlciJdCn0K
