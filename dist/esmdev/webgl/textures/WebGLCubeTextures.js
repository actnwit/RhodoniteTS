// src/webgl/textures/WebGLCubeTextures.ts
import { BasisCompressionType } from "../../foundation/definitions/BasisCompressionType.js";
import { HdriFormat } from "../../foundation/definitions/HdriFormat.js";
import { TextureParameter } from "../../foundation/definitions/TextureParameter.js";
import { decodeBasisImage } from "../../foundation/textures/decodeBasisImage.js";
import { Sampler } from "../../foundation/textures/Sampler.js";
import { WebGLExtension } from "../context/WebGLExtension.js";
import { WebGLCubeTextureFileLoader } from "./WebGLCubeTextureFileLoader.js";
var WebGLCubeTextures = class {
  constructor(resources) {
    this.VC = resources;
    this.mG = new WebGLCubeTextureFileLoader({
      getContextWrapper: () => this.VC.getContextWrapper(),
      createCubeTexture: (engine, mipLevelCount, images, width, height) => this.createCubeTexture(engine, mipLevelCount, images, width, height)
    });
  }
  get UC() {
    return this.VC.getContextWrapper();
  }
  ZC(obj) {
    return this.VC.registerResource(obj);
  }
  getWebGLResource(handle) {
    return this.VC.getWebGLResource(handle);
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
    const gl = this.UC.getRawContext();
    const texture = gl.createTexture();
    const resourceHandle = this.ZC(texture);
    this.UC.bindTextureCube(15, texture);
    const wrapS = TextureParameter.ClampToEdge;
    const wrapT = TextureParameter.ClampToEdge;
    let minFilter = TextureParameter.Linear;
    let magFilter = TextureParameter.Linear;
    if (images[0].posX.hdriFormat === HdriFormat.HDR_LINEAR && this.UC.isNotSupportWebGL1Extension(engine.config, WebGLExtension.TextureFloatLinear)) {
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
        const gl2 = this.UC.getRawContextAsWebGL2();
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
        const gl2 = this.UC.getRawContextAsWebGL2();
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
    if (this.UC.isWebGL2 && images.length > 0) {
      const gl2 = this.UC.getRawContextAsWebGL2();
      gl2.texParameteri(gl2.TEXTURE_CUBE_MAP, gl2.TEXTURE_MAX_LEVEL, images.length - 1);
    }
    this.UC.unbindTextureCube(15);
    return [resourceHandle, sampler];
  }
  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  async createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat) {
    return this.mG.createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat);
  }
  createCubeTextureFromBasis(basisFile, {
    magFilter = TextureParameter.Linear,
    minFilter = TextureParameter.LinearMipmapLinear,
    wrapS = TextureParameter.Repeat,
    wrapT = TextureParameter.Repeat,
    border = 0
  }) {
    const gl = this.UC.getRawContext();
    let basisCompressionType;
    let compressionType;
    const texture = gl.createTexture();
    const resourceHandle = this.ZC(texture);
    this.UC.bindTextureCube(15, texture);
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
    this.UC.unbindTextureCube(15);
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
    const gl = this.UC.getRawContext();
    const texture = this.getWebGLResource(textureHandle);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const cubeFaceTarget = gl.TEXTURE_CUBE_MAP_POSITIVE_X + faceIndex;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, cubeFaceTarget, texture, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      return this.nG(gl, texture, width, height, faceIndex, true);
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
  nG(gl, cubeTexture, width, height, faceIndex, isHdrFormat) {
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3RleHR1cmVzL1dlYkdMQ3ViZVRleHR1cmVzLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBCYXNpc0NvbXByZXNzaW9uVHlwZSwgdHlwZSBCYXNpc0NvbXByZXNzaW9uVHlwZUVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0Jhc2lzQ29tcHJlc3Npb25UeXBlJztcbmltcG9ydCB7IEhkcmlGb3JtYXQsIHR5cGUgSGRyaUZvcm1hdEVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0hkcmlGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgdHlwZSB7IERpcmVjdFRleHR1cmVEYXRhIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgeyBkZWNvZGVCYXNpc0ltYWdlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9kZWNvZGVCYXNpc0ltYWdlJztcbmltcG9ydCB7IFNhbXBsZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHR5cGUgeyBCYXNpc0ZpbGUgfSBmcm9tICcuLi8uLi90eXBlcy9CYXNpc1RleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBDb3VudCwgSW5kZXgsIFNpemUsIFdlYkdMUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdMQ29udGV4dFdyYXBwZXIgfSBmcm9tICcuLi9jb250ZXh0L1dlYkdMQ29udGV4dFdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBSbldlYkdMVGV4dHVyZSB9IGZyb20gJy4uL2NvbnRleHQvV2ViR0xFeHRlbmRlZFR5cGVzJztcbmltcG9ydCB7IFdlYkdMRXh0ZW5zaW9uIH0gZnJvbSAnLi4vY29udGV4dC9XZWJHTEV4dGVuc2lvbic7XG5pbXBvcnQgdHlwZSB7IFdlYkdMUmVzb3VyY2UgfSBmcm9tICcuLi9yZXNvdXJjZXMvV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgV2ViR0xDdWJlVGV4dHVyZUZpbGVMb2FkZXIgfSBmcm9tICcuL1dlYkdMQ3ViZVRleHR1cmVGaWxlTG9hZGVyJztcblxuLyoqXG4gKiBXaGF0IGBXZWJHTEN1YmVUZXh0dXJlc2AgbmVlZHMgZnJvbSB0aGUgcmVzb3VyY2UgcmVwb3NpdG9yeSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR0xDdWJlVGV4dHVyZVJlc291cmNlcyB7XG4gIC8qKiBUaGUgY3VycmVudCBXZWJHTCBjb250ZXh0IHdyYXBwZXIsIHdoaWNoIGlzIHJlcGxhY2VkIHdoZW4gYSBjb250ZXh0IGlzIGFkZGVkLiAqL1xuICBnZXRDb250ZXh0V3JhcHBlcigpOiBXZWJHTENvbnRleHRXcmFwcGVyIHwgdW5kZWZpbmVkO1xuICAvKiogUmVnaXN0ZXJzIGEgV2ViR0wgb2JqZWN0IGFuZCByZXR1cm5zIGl0cyByZXNvdXJjZSBoYW5kbGUuICovXG4gIHJlZ2lzdGVyUmVzb3VyY2Uob2JqOiBXZWJHTFJlc291cmNlKTogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgLyoqIFJldHVybnMgdGhlIFdlYkdMIG9iamVjdCBvZiBhIHJlc291cmNlIGhhbmRsZS4gKi9cbiAgZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiBXZWJHTFJlc291cmNlIHwgbnVsbDtcbn1cblxuLyoqXG4gKiBDcmVhdGVzIHRoZSBjdWJlIHRleHR1cmVzIG9mIHRoZSBXZWJHTDIgYmFja2VuZCAoZnJvbSBkZWNvZGVkIGltYWdlcywgaW1hZ2UgZmlsZXMgYW5kIEJhc2lzIGZpbGVzKSBhbmQgcmVhZHNcbiAqIHRoZWlyIGZhY2VzIGJhY2suXG4gKlxuICogT3duZWQgYnkgYFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5YCwgd2hpY2ggZXhwb3NlcyB0aGVzZSBvcGVyYXRpb25zIHRocm91Z2ggaXRzIHB1YmxpYyBtZXRob2RzLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR0xDdWJlVGV4dHVyZXMge1xuICBwcml2YXRlIF9fcmVzb3VyY2VzOiBXZWJHTEN1YmVUZXh0dXJlUmVzb3VyY2VzO1xuICBwcml2YXRlIF9fZmlsZUxvYWRlcjogV2ViR0xDdWJlVGV4dHVyZUZpbGVMb2FkZXI7XG5cbiAgY29uc3RydWN0b3IocmVzb3VyY2VzOiBXZWJHTEN1YmVUZXh0dXJlUmVzb3VyY2VzKSB7XG4gICAgdGhpcy5fX3Jlc291cmNlcyA9IHJlc291cmNlcztcbiAgICB0aGlzLl9fZmlsZUxvYWRlciA9IG5ldyBXZWJHTEN1YmVUZXh0dXJlRmlsZUxvYWRlcih7XG4gICAgICBnZXRDb250ZXh0V3JhcHBlcjogKCkgPT4gdGhpcy5fX3Jlc291cmNlcy5nZXRDb250ZXh0V3JhcHBlcigpLFxuICAgICAgY3JlYXRlQ3ViZVRleHR1cmU6IChlbmdpbmUsIG1pcExldmVsQ291bnQsIGltYWdlcywgd2lkdGgsIGhlaWdodCkgPT5cbiAgICAgICAgdGhpcy5jcmVhdGVDdWJlVGV4dHVyZShlbmdpbmUsIG1pcExldmVsQ291bnQsIGltYWdlcywgd2lkdGgsIGhlaWdodCksXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIGdldCBfX2dsdygpOiBXZWJHTENvbnRleHRXcmFwcGVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRDb250ZXh0V3JhcHBlcigpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3JlZ2lzdGVyUmVzb3VyY2Uob2JqOiBXZWJHTFJlc291cmNlKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMucmVnaXN0ZXJSZXNvdXJjZShvYmopO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXRXZWJHTFJlc291cmNlKGhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IFdlYkdMUmVzb3VyY2UgfCBudWxsIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRXZWJHTFJlc291cmNlKGhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgQ3ViZVRleHR1cmVcbiAgICpcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnRcbiAgICogQHBhcmFtIGltYWdlc1xuICAgKiBAcGFyYW0gd2lkdGhcbiAgICogQHBhcmFtIGhlaWdodFxuICAgKiBAcmV0dXJucyByZXNvdXJjZSBoYW5kbGVcbiAgICovXG4gIGNyZWF0ZUN1YmVUZXh0dXJlKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIG1pcExldmVsQ291bnQ6IENvdW50LFxuICAgIGltYWdlczogQXJyYXk8e1xuICAgICAgcG9zWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1k6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBwb3NaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgIH0+LFxuICAgIHdpZHRoOiBTaXplLFxuICAgIGhlaWdodDogU2l6ZVxuICApOiBbbnVtYmVyLCBTYW1wbGVyXSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG5cbiAgICBjb25zdCB0ZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpIGFzIFJuV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSk7XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZUN1YmUoMTUsIHRleHR1cmUpO1xuXG4gICAgY29uc3Qgd3JhcFMgPSBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlO1xuICAgIGNvbnN0IHdyYXBUID0gVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZTtcbiAgICBsZXQgbWluRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXI7XG4gICAgbGV0IG1hZ0ZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyO1xuICAgIGlmIChcbiAgICAgIChpbWFnZXNbMF0ucG9zWCBhcyBhbnkpLmhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuSERSX0xJTkVBUiAmJlxuICAgICAgdGhpcy5fX2dsdyEuaXNOb3RTdXBwb3J0V2ViR0wxRXh0ZW5zaW9uKGVuZ2luZS5jb25maWcsIFdlYkdMRXh0ZW5zaW9uLlRleHR1cmVGbG9hdExpbmVhcilcbiAgICApIHtcbiAgICAgIGlmIChtaXBMZXZlbENvdW50ID49IDIpIHtcbiAgICAgICAgbWluRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5OZWFyZXN0TWlwbWFwTmVhcmVzdDtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIG1pbkZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTmVhcmVzdDtcbiAgICAgIH1cbiAgICAgIG1hZ0ZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTmVhcmVzdDtcbiAgICB9IGVsc2Uge1xuICAgICAgaWYgKG1pcExldmVsQ291bnQgPj0gMikge1xuICAgICAgICBtaW5GaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhck1pcG1hcExpbmVhcjtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIG1pbkZpbHRlciA9IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyO1xuICAgICAgfVxuICAgICAgbWFnRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXI7XG4gICAgfVxuXG4gICAgY29uc3Qgc2FtcGxlciA9IG5ldyBTYW1wbGVyKGVuZ2luZSwgeyB3cmFwUywgd3JhcFQsIG1pbkZpbHRlciwgbWFnRmlsdGVyIH0pO1xuICAgIHNhbXBsZXIuY3JlYXRlKCk7XG5cbiAgICBjb25zdCBsb2FkSW1hZ2VUb0dQVSA9IChpbWFnZTogRGlyZWN0VGV4dHVyZURhdGEsIGN1YmVNYXBTaWRlOiBudW1iZXIsIGk6IEluZGV4KSA9PiB7XG4gICAgICBpZiAoKGltYWdlIGFzIGFueSkuaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5IRFJfTElORUFSKSB7XG4gICAgICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgICAgIGdsLnRleEltYWdlMkQoXG4gICAgICAgICAgY3ViZU1hcFNpZGUsXG4gICAgICAgICAgaSxcbiAgICAgICAgICBlbmdpbmUuY29uZmlnLmlzTW9iaWxlID8gZ2wuUkdCMTZGIDogZ2wuUkdCMzJGLFxuICAgICAgICAgIChpbWFnZSBhcyBhbnkpLndpZHRoLFxuICAgICAgICAgIChpbWFnZSBhcyBhbnkpLmhlaWdodCxcbiAgICAgICAgICAwLFxuICAgICAgICAgIGdsLlJHQixcbiAgICAgICAgICBnbC5GTE9BVCxcbiAgICAgICAgICAoaW1hZ2UgYXMgYW55KS5kYXRhRmxvYXRcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSBpZiAoKGltYWdlIGFzIGFueSkucmdiOWU1ICE9IG51bGwpIHtcbiAgICAgICAgLy8gTmF0aXZlIHNoYXJlZC1leHBvbmVudCBIRFIgZm9ybWF0OiA0IGJ5dGVzIHBlciB0ZXhlbCBhbmQgZmlsdGVyYWJsZSBieSB0aGUgR1BVIGluXG4gICAgICAgIC8vIGxpbmVhciByYWRpYW5jZS4gQXZvaWRzIHRoZSBleHRyYSBtZW1vcnkgb2YgYSBmbG9hdCBjdWJlbWFwLlxuICAgICAgICBjb25zdCBnbDIgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICAgICAgZ2wyLnRleEltYWdlMkQoXG4gICAgICAgICAgY3ViZU1hcFNpZGUsXG4gICAgICAgICAgaSxcbiAgICAgICAgICBnbDIuUkdCOV9FNSxcbiAgICAgICAgICAoaW1hZ2UgYXMgYW55KS53aWR0aCxcbiAgICAgICAgICAoaW1hZ2UgYXMgYW55KS5oZWlnaHQsXG4gICAgICAgICAgMCxcbiAgICAgICAgICBnbDIuUkdCLFxuICAgICAgICAgIGdsMi5VTlNJR05FRF9JTlRfNV85XzlfOV9SRVYsXG4gICAgICAgICAgKGltYWdlIGFzIGFueSkucmdiOWU1XG4gICAgICAgICk7XG4gICAgICB9IGVsc2UgaWYgKGltYWdlIGluc3RhbmNlb2YgSFRNTEltYWdlRWxlbWVudCB8fCBpbWFnZSBpbnN0YW5jZW9mIEhUTUxDYW52YXNFbGVtZW50KSB7XG4gICAgICAgIGdsLnRleEltYWdlMkQoY3ViZU1hcFNpZGUsIGksIGdsLlJHQkEsIGdsLlJHQkEsIGdsLlVOU0lHTkVEX0JZVEUsIGltYWdlKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGdsLnRleEltYWdlMkQoXG4gICAgICAgICAgY3ViZU1hcFNpZGUsXG4gICAgICAgICAgaSxcbiAgICAgICAgICBnbC5SR0JBLFxuICAgICAgICAgIHdpZHRoIC8gMiAqKiBpLFxuICAgICAgICAgIGhlaWdodCAvIDIgKiogaSxcbiAgICAgICAgICAwLFxuICAgICAgICAgIGdsLlJHQkEsXG4gICAgICAgICAgZ2wuVU5TSUdORURfQllURSxcbiAgICAgICAgICBpbWFnZSBhcyBBcnJheUJ1ZmZlclZpZXdcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9O1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbWFnZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGltYWdlID0gaW1hZ2VzW2ldO1xuICAgICAgbG9hZEltYWdlVG9HUFUoaW1hZ2UucG9zWCwgZ2wuVEVYVFVSRV9DVUJFX01BUF9QT1NJVElWRV9YLCBpKTtcbiAgICAgIGxvYWRJbWFnZVRvR1BVKGltYWdlLm5lZ1gsIGdsLlRFWFRVUkVfQ1VCRV9NQVBfTkVHQVRJVkVfWCwgaSk7XG4gICAgICBsb2FkSW1hZ2VUb0dQVShpbWFnZS5wb3NZLCBnbC5URVhUVVJFX0NVQkVfTUFQX1BPU0lUSVZFX1ksIGkpO1xuICAgICAgbG9hZEltYWdlVG9HUFUoaW1hZ2UubmVnWSwgZ2wuVEVYVFVSRV9DVUJFX01BUF9ORUdBVElWRV9ZLCBpKTtcbiAgICAgIGxvYWRJbWFnZVRvR1BVKGltYWdlLnBvc1osIGdsLlRFWFRVUkVfQ1VCRV9NQVBfUE9TSVRJVkVfWiwgaSk7XG4gICAgICBsb2FkSW1hZ2VUb0dQVShpbWFnZS5uZWdaLCBnbC5URVhUVVJFX0NVQkVfTUFQX05FR0FUSVZFX1osIGkpO1xuICAgIH1cbiAgICAvLyBXZWJHTDIgdHJlYXRzIGEgbWlwbWFwcGVkIHRleHR1cmUgd2hvc2UgY2hhaW4gc3RvcHMgYWJvdmUgMXgxIGFzIG1pcG1hcC1pbmNvbXBsZXRlIGFuZFxuICAgIC8vIHJldHVybnMgYmxhY2sgZm9yIGV2ZXJ5IHNhbXBsZS4gVGhlIGNvbXBhY3Qgc3BlY3VsYXIgLyBzaGVlbiBJQkwgYmFrZXMgaW50ZW50aW9uYWxseSBzdG9wXG4gICAgLy8gYXQgOHg4IChzZWUgZG9jcy9kZXNpZ24tbm90ZXMvc3BlY3VsYXItaWJsLW1pcC1za2lwLm1kKSwgc28gY2FwIHRoZSBsZXZlbCByYW5nZSBhdCB0aGVcbiAgICAvLyBsYXN0IHVwbG9hZGVkIGxldmVsIHRvIGtlZXAgdGhlIHRleHR1cmUgY29tcGxldGUuIEltbXV0YWJsZSB0ZXhTdG9yYWdlIHRleHR1cmVzIGRlZmluZVxuICAgIC8vIHRoZWlyIHJhbmdlIGF0IGFsbG9jYXRpb24gYW5kIGRvIG5vdCBuZWVkIHRoaXMuXG4gICAgaWYgKHRoaXMuX19nbHchLmlzV2ViR0wyICYmIGltYWdlcy5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zdCBnbDIgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICAgIGdsMi50ZXhQYXJhbWV0ZXJpKGdsMi5URVhUVVJFX0NVQkVfTUFQLCBnbDIuVEVYVFVSRV9NQVhfTEVWRUwsIGltYWdlcy5sZW5ndGggLSAxKTtcbiAgICB9XG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZUN1YmUoMTUpO1xuXG4gICAgcmV0dXJuIFtyZXNvdXJjZUhhbmRsZSwgc2FtcGxlcl07XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlIEN1YmUgVGV4dHVyZSBmcm9tIGltYWdlIGZpbGVzLlxuICAgKiBAcGFyYW0gYmFzZVVyaSB0aGUgYmFzZSB1cmkgdG8gbG9hZCBpbWFnZXM7XG4gICAqIEBwYXJhbSBtaXBMZXZlbENvdW50IHRoZSBudW1iZXIgb2YgbWlwIGxldmVscyAoaW5jbHVkZSByb290IGxldmVsKS4gaWYgbm8gbWlwbWFwLCB0aGUgdmFsdWUgc2hvdWxkIGJlIDE7XG4gICAqIEByZXR1cm5zIHRoZSBXZWJHTFJlc291cmNlSGFuZGxlIGZvciB0aGUgZ2VuZXJhdGVkIEN1YmUgVGV4dHVyZVxuICAgKi9cbiAgYXN5bmMgY3JlYXRlQ3ViZVRleHR1cmVGcm9tRmlsZXMoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgYmFzZVVyaTogc3RyaW5nLFxuICAgIG1pcExldmVsQ291bnQ6IENvdW50LFxuICAgIGlzTmFtZVBvc05lZzogYm9vbGVhbixcbiAgICBoZHJpRm9ybWF0OiBIZHJpRm9ybWF0RW51bVxuICApIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZpbGVMb2FkZXIuY3JlYXRlQ3ViZVRleHR1cmVGcm9tRmlsZXMoZW5naW5lLCBiYXNlVXJpLCBtaXBMZXZlbENvdW50LCBpc05hbWVQb3NOZWcsIGhkcmlGb3JtYXQpO1xuICB9XG5cbiAgY3JlYXRlQ3ViZVRleHR1cmVGcm9tQmFzaXMoXG4gICAgYmFzaXNGaWxlOiBCYXNpc0ZpbGUsXG4gICAge1xuICAgICAgbWFnRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgICBtaW5GaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhck1pcG1hcExpbmVhcixcbiAgICAgIHdyYXBTID0gVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICB3cmFwVCA9IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0LFxuICAgICAgYm9yZGVyID0gMCxcbiAgICB9XG4gICkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuICAgIGxldCBiYXNpc0NvbXByZXNzaW9uVHlwZTogQmFzaXNDb21wcmVzc2lvblR5cGVFbnVtO1xuICAgIGxldCBjb21wcmVzc2lvblR5cGU6IEluZGV4O1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKSBhcyBSbldlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmVDdWJlKDE1LCB0ZXh0dXJlKTtcblxuICAgIGNvbnN0IHMzdGMgPSBnbC5nZXRFeHRlbnNpb24oJ1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9zM3RjJyk7XG4gICAgaWYgKHMzdGMpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuQkMzO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gczN0Yy5DT01QUkVTU0VEX1JHQkFfUzNUQ19EWFQ1X0VYVDtcbiAgICB9XG4gICAgY29uc3QgZXRjMSA9IGdsLmdldEV4dGVuc2lvbignV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2V0YzEnKTtcbiAgICBpZiAoZXRjMSkge1xuICAgICAgYmFzaXNDb21wcmVzc2lvblR5cGUgPSBCYXNpc0NvbXByZXNzaW9uVHlwZS5FVEMxO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gZXRjMS5DT01QUkVTU0VEX1JHQl9FVEMxX1dFQkdMO1xuICAgIH1cbiAgICBjb25zdCBhdGMgPSBnbC5nZXRFeHRlbnNpb24oJ1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hdGMnKTtcbiAgICBpZiAoYXRjKSB7XG4gICAgICBiYXNpc0NvbXByZXNzaW9uVHlwZSA9IEJhc2lzQ29tcHJlc3Npb25UeXBlLkFUQ19SR0JBO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gYXRjLkNPTVBSRVNTRURfUkdCQV9BVENfSU5URVJQT0xBVEVEX0FMUEhBX1dFQkdMO1xuICAgIH1cbiAgICBjb25zdCBldGMyID0gZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfZXRjJyk7XG4gICAgaWYgKGV0YzIpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuRVRDMjtcbiAgICAgIGNvbXByZXNzaW9uVHlwZSA9IGV0YzIuQ09NUFJFU1NFRF9SR0JBOF9FVEMyX0VBQztcbiAgICB9XG4gICAgY29uc3QgcHZydGMgPVxuICAgICAgZ2wuZ2V0RXh0ZW5zaW9uKCdXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfcHZydGMnKSB8fCBnbC5nZXRFeHRlbnNpb24oJ1dFQktJVF9XRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfcHZydGMnKTtcbiAgICBpZiAocHZydGMpIHtcbiAgICAgIGJhc2lzQ29tcHJlc3Npb25UeXBlID0gQmFzaXNDb21wcmVzc2lvblR5cGUuUFZSVEMxX1JHQkE7XG4gICAgICBjb21wcmVzc2lvblR5cGUgPSBwdnJ0Yy5DT01QUkVTU0VEX1JHQkFfUFZSVENfNEJQUFYxX0lNRztcbiAgICB9XG4gICAgY29uc3QgYXN0YyA9IGdsLmdldEV4dGVuc2lvbignV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2FzdGMnKTtcbiAgICBpZiAoYXN0Yykge1xuICAgICAgYmFzaXNDb21wcmVzc2lvblR5cGUgPSBCYXNpc0NvbXByZXNzaW9uVHlwZS5BU1RDO1xuICAgICAgY29tcHJlc3Npb25UeXBlID0gYXN0Yy5DT01QUkVTU0VEX1JHQkFfQVNUQ180eDRfS0hSO1xuICAgIH1cblxuICAgIGNvbnN0IG51bUltYWdlcyA9IGJhc2lzRmlsZS5nZXROdW1JbWFnZXMoKTtcbiAgICBjb25zdCBtaXBtYXBEZXB0aCA9IGJhc2lzRmlsZS5nZXROdW1MZXZlbHMoMCk7XG5cbiAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfQ1VCRV9NQVAsIGdsLlRFWFRVUkVfV1JBUF9TLCB3cmFwUy5pbmRleCk7XG4gICAgZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFX0NVQkVfTUFQLCBnbC5URVhUVVJFX1dSQVBfVCwgd3JhcFQuaW5kZXgpO1xuICAgIGlmIChtaXBtYXBEZXB0aCA+PSAyKSB7XG4gICAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfQ1VCRV9NQVAsIGdsLlRFWFRVUkVfTUlOX0ZJTFRFUiwgbWluRmlsdGVyLmluZGV4KTtcbiAgICAgIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV9DVUJFX01BUCwgZ2wuVEVYVFVSRV9NQUdfRklMVEVSLCBtYWdGaWx0ZXIuaW5kZXgpO1xuICAgIH0gZWxzZSB7XG4gICAgICBsZXQgbWluRmlsdGVyXyA9IG1pbkZpbHRlcjtcbiAgICAgIGlmIChtaW5GaWx0ZXIgPT09IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyKSB7XG4gICAgICAgIG1pbkZpbHRlcl8gPSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcjtcbiAgICAgIH1cbiAgICAgIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV9DVUJFX01BUCwgZ2wuVEVYVFVSRV9NSU5fRklMVEVSLCBtaW5GaWx0ZXJfLmluZGV4KTtcbiAgICAgIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV9DVUJFX01BUCwgZ2wuVEVYVFVSRV9NQUdfRklMVEVSLCBtYWdGaWx0ZXIuaW5kZXgpO1xuICAgIH1cblxuICAgIC8vIEdldCBiYXNlIGxldmVsIChtaXBtYXAgbGV2ZWwgMCkgZGltZW5zaW9uc1xuICAgIGNvbnN0IGJhc2VMZXZlbFdpZHRoID0gYmFzaXNGaWxlLmdldEltYWdlV2lkdGgoMCwgMCk7XG4gICAgY29uc3QgYmFzZUxldmVsSGVpZ2h0ID0gYmFzaXNGaWxlLmdldEltYWdlSGVpZ2h0KDAsIDApO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtaXBtYXBEZXB0aDsgaSsrKSB7XG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IG51bUltYWdlczsgaisrKSB7XG4gICAgICAgIGNvbnN0IHdpZHRoID0gYmFzaXNGaWxlLmdldEltYWdlV2lkdGgoaiwgaSk7XG4gICAgICAgIGNvbnN0IGhlaWdodCA9IGJhc2lzRmlsZS5nZXRJbWFnZUhlaWdodChqLCBpKTtcbiAgICAgICAgY29uc3QgdGV4dHVyZVNvdXJjZSA9IGRlY29kZUJhc2lzSW1hZ2UoYmFzaXNGaWxlLCBiYXNpc0NvbXByZXNzaW9uVHlwZSEsIGosIGkpO1xuICAgICAgICBnbC5jb21wcmVzc2VkVGV4SW1hZ2UyRChcbiAgICAgICAgICBnbC5URVhUVVJFX0NVQkVfTUFQX1BPU0lUSVZFX1ggKyBqLFxuICAgICAgICAgIGksXG4gICAgICAgICAgY29tcHJlc3Npb25UeXBlISxcbiAgICAgICAgICB3aWR0aCxcbiAgICAgICAgICBoZWlnaHQsXG4gICAgICAgICAgYm9yZGVyLFxuICAgICAgICAgIHRleHR1cmVTb3VyY2VcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlQ3ViZSgxNSk7XG5cbiAgICByZXR1cm4geyByZXNvdXJjZUhhbmRsZSwgd2lkdGg6IGJhc2VMZXZlbFdpZHRoLCBoZWlnaHQ6IGJhc2VMZXZlbEhlaWdodCB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHBpeGVsIGRhdGEgZnJvbSBhIHNwZWNpZmljIGZhY2Ugb2YgYSBjdWJlIHRleHR1cmUuXG4gICAqIFRoaXMgY3JlYXRlcyBhIHRlbXBvcmFyeSBmcmFtZWJ1ZmZlciwgYXR0YWNoZXMgdGhlIGN1YmUgZmFjZSwgYW5kIHJlYWRzIHRoZSBwaXhlbHMuXG4gICAqIEZvciBmbG9hdGluZy1wb2ludCB0ZXh0dXJlcyAoSERSKSwgaXQgdXNlcyBhIHNoYWRlci1iYXNlZCBhcHByb2FjaCB0byBzYW1wbGUgYW5kIGNvbnZlcnQuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBjdWJlIHRleHR1cmVcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSBmYWNlIHRleHR1cmVcbiAgICogQHBhcmFtIGZhY2VJbmRleCAtIEluZGV4IG9mIHRoZSBjdWJlIGZhY2UgKDA9K1gsIDE9LVgsIDI9K1ksIDM9LVksIDQ9K1osIDU9LVopXG4gICAqIEByZXR1cm5zIFByb21pc2UgcmVzb2x2aW5nIHRvIHRoZSBwaXhlbCBkYXRhIGFzIGEgVWludDhBcnJheSAoUkdCQSBmb3JtYXQpXG4gICAqL1xuICBhc3luYyBnZXRDdWJlVGV4dHVyZVBpeGVsRGF0YShcbiAgICB0ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXIsXG4gICAgZmFjZUluZGV4OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCkgYXMgV2ViR0wyUmVuZGVyaW5nQ29udGV4dDtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHRleHR1cmVIYW5kbGUpIGFzIFdlYkdMVGV4dHVyZTtcblxuICAgIC8vIENyZWF0ZSBhIHRlbXBvcmFyeSBmcmFtZWJ1ZmZlclxuICAgIGNvbnN0IGZibyA9IGdsLmNyZWF0ZUZyYW1lYnVmZmVyKCk7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBmYm8pO1xuXG4gICAgLy8gQXR0YWNoIHRoZSBjdWJlIGZhY2UgdG8gdGhlIGZyYW1lYnVmZmVyXG4gICAgLy8gZmFjZUluZGV4OiAwPStYLCAxPS1YLCAyPStZLCAzPS1ZLCA0PStaLCA1PS1aXG4gICAgY29uc3QgY3ViZUZhY2VUYXJnZXQgPSBnbC5URVhUVVJFX0NVQkVfTUFQX1BPU0lUSVZFX1ggKyBmYWNlSW5kZXg7XG4gICAgZ2wuZnJhbWVidWZmZXJUZXh0dXJlMkQoZ2wuRlJBTUVCVUZGRVIsIGdsLkNPTE9SX0FUVEFDSE1FTlQwLCBjdWJlRmFjZVRhcmdldCwgdGV4dHVyZSwgMCk7XG5cbiAgICAvLyBDaGVjayBmcmFtZWJ1ZmZlciBzdGF0dXNcbiAgICBjb25zdCBzdGF0dXMgPSBnbC5jaGVja0ZyYW1lYnVmZmVyU3RhdHVzKGdsLkZSQU1FQlVGRkVSKTtcbiAgICBpZiAoc3RhdHVzICE9PSBnbC5GUkFNRUJVRkZFUl9DT01QTEVURSkge1xuICAgICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBudWxsKTtcbiAgICAgIGdsLmRlbGV0ZUZyYW1lYnVmZmVyKGZibyk7XG5cbiAgICAgIC8vIEZyYW1lYnVmZmVyIGluY29tcGxldGUgLSB1c2Ugc2hhZGVyLWJhc2VkIGFwcHJvYWNoIGZvciBIRFIgY3ViZW1hcHNcbiAgICAgIC8vIFdoZW4gZnJhbWVidWZmZXIgYXR0YWNobWVudCBmYWlscywgaXQncyB0eXBpY2FsbHkgYmVjYXVzZSB0aGUgdGV4dHVyZSBpcyBhIGZsb2F0aW5nLXBvaW50IChIRFIpIGZvcm1hdFxuICAgICAgLy8gdGhhdCBjYW5ub3QgYmUgZGlyZWN0bHkgYXR0YWNoZWQgZm9yIHJlYWRpbmcsIHNvIHdlIGFzc3VtZSBpc0hkckZvcm1hdCA9IHRydWVcbiAgICAgIHJldHVybiB0aGlzLl9fcmVhZEN1YmVUZXh0dXJlV2l0aFNoYWRlcihnbCwgdGV4dHVyZSwgd2lkdGgsIGhlaWdodCwgZmFjZUluZGV4LCB0cnVlKTtcbiAgICB9XG5cbiAgICAvLyBSZWFkIHRoZSBwaXhlbCBkYXRhIGRpcmVjdGx5IChmb3Igbm9uLWZsb2F0aW5nLXBvaW50IHRleHR1cmVzKVxuICAgIGNvbnN0IGRhdGEgPSBuZXcgVWludDhBcnJheSh3aWR0aCAqIGhlaWdodCAqIDQpO1xuICAgIGdsLnJlYWRQaXhlbHMoMCwgMCwgd2lkdGgsIGhlaWdodCwgZ2wuUkdCQSwgZ2wuVU5TSUdORURfQllURSwgZGF0YSk7XG5cbiAgICAvLyBDbGVhbnVwXG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBudWxsKTtcbiAgICBnbC5kZWxldGVGcmFtZWJ1ZmZlcihmYm8pO1xuXG4gICAgcmV0dXJuIGRhdGE7XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgY3ViZSB0ZXh0dXJlIGRhdGEgdXNpbmcgYSBzaGFkZXItYmFzZWQgYXBwcm9hY2guXG4gICAqIFRoaXMgaXMgdXNlZCBmb3IgSERSL2Zsb2F0IHRleHR1cmVzIHRoYXQgY2Fubm90IGJlIHJlYWQgZGlyZWN0bHkuXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFdlYkdMMiByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gY3ViZVRleHR1cmUgLSBUaGUgY3ViZSB0ZXh0dXJlIHRvIHJlYWQgZnJvbVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgZmFjZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gZmFjZUluZGV4IC0gSW5kZXggb2YgdGhlIGN1YmUgZmFjZSAoMD0rWCwgMT0tWCwgMj0rWSwgMz0tWSwgND0rWiwgNT0tWilcbiAgICogQHBhcmFtIGlzSGRyRm9ybWF0IC0gV2hldGhlciB0aGUgdGV4dHVyZSBpcyBIRFIgZm9ybWF0IChhcHBsaWVzIHRvbmUgbWFwcGluZyBhbmQgZ2FtbWEgY29ycmVjdGlvbiBpZiB0cnVlKVxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlYWRDdWJlVGV4dHVyZVdpdGhTaGFkZXIoXG4gICAgZ2w6IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsXG4gICAgY3ViZVRleHR1cmU6IFdlYkdMVGV4dHVyZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGZhY2VJbmRleDogbnVtYmVyLFxuICAgIGlzSGRyRm9ybWF0OiBib29sZWFuXG4gICk6IFVpbnQ4QXJyYXkge1xuICAgIC8vIFNhdmUgYWxsIFdlYkdMIHN0YXRlIHRoYXQgd2UnbGwgbW9kaWZ5XG4gICAgY29uc3QgcHJldlZpZXdwb3J0ID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlZJRVdQT1JUKTtcbiAgICBjb25zdCBwcmV2UHJvZ3JhbSA9IGdsLmdldFBhcmFtZXRlcihnbC5DVVJSRU5UX1BST0dSQU0pO1xuICAgIGNvbnN0IHByZXZWQU8gPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuVkVSVEVYX0FSUkFZX0JJTkRJTkcpO1xuICAgIGNvbnN0IHByZXZBcnJheUJ1ZmZlciA9IGdsLmdldFBhcmFtZXRlcihnbC5BUlJBWV9CVUZGRVJfQklORElORyk7XG4gICAgY29uc3QgcHJldkZyYW1lYnVmZmVyID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkZSQU1FQlVGRkVSX0JJTkRJTkcpO1xuICAgIGNvbnN0IHByZXZBY3RpdmVUZXh0dXJlID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkFDVElWRV9URVhUVVJFKTtcbiAgICBjb25zdCBwcmV2VGV4dHVyZUN1YmVNYXAgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuVEVYVFVSRV9CSU5ESU5HX0NVQkVfTUFQKTtcbiAgICBjb25zdCBwcmV2VGV4dHVyZTJEID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlRFWFRVUkVfQklORElOR18yRCk7XG5cbiAgICAvLyBDcmVhdGUgc2hhZGVyIHByb2dyYW0gZm9yIHNhbXBsaW5nIGN1YmVtYXBcbiAgICBjb25zdCB2ZXJ0ZXhTaGFkZXJTb3VyY2UgPSBgI3ZlcnNpb24gMzAwIGVzXG4gICAgICBpbiB2ZWMyIGFfcG9zaXRpb247XG4gICAgICBvdXQgdmVjMiB2X3RleENvb3JkO1xuICAgICAgdm9pZCBtYWluKCkge1xuICAgICAgICB2X3RleENvb3JkID0gYV9wb3NpdGlvbiAqIDAuNSArIDAuNTtcbiAgICAgICAgZ2xfUG9zaXRpb24gPSB2ZWM0KGFfcG9zaXRpb24sIDAuMCwgMS4wKTtcbiAgICAgIH1cbiAgICBgO1xuXG4gICAgY29uc3QgZnJhZ21lbnRTaGFkZXJTb3VyY2UgPSBgI3ZlcnNpb24gMzAwIGVzXG4gICAgICBwcmVjaXNpb24gaGlnaHAgZmxvYXQ7XG4gICAgICB1bmlmb3JtIHNhbXBsZXJDdWJlIHVfY3ViZW1hcDtcbiAgICAgIHVuaWZvcm0gaW50IHVfZmFjZUluZGV4O1xuICAgICAgdW5pZm9ybSBpbnQgdV9pc0hkcjtcbiAgICAgIGluIHZlYzIgdl90ZXhDb29yZDtcbiAgICAgIG91dCB2ZWM0IGZyYWdDb2xvcjtcblxuICAgICAgdmVjMyBnZXREaXJlY3Rpb24oaW50IGZhY2UsIHZlYzIgdXYpIHtcbiAgICAgICAgdmVjMiBzdCA9IHV2ICogMi4wIC0gMS4wO1xuICAgICAgICBpZiAoZmFjZSA9PSAwKSByZXR1cm4gdmVjMyggMS4wLCAtc3QueSwgLXN0LngpOyAvLyArWFxuICAgICAgICBpZiAoZmFjZSA9PSAxKSByZXR1cm4gdmVjMygtMS4wLCAtc3QueSwgIHN0LngpOyAvLyAtWFxuICAgICAgICBpZiAoZmFjZSA9PSAyKSByZXR1cm4gdmVjMyggc3QueCwgIDEuMCwgIHN0LnkpOyAvLyArWVxuICAgICAgICBpZiAoZmFjZSA9PSAzKSByZXR1cm4gdmVjMyggc3QueCwgLTEuMCwgLXN0LnkpOyAvLyAtWVxuICAgICAgICBpZiAoZmFjZSA9PSA0KSByZXR1cm4gdmVjMyggc3QueCwgLXN0LnksICAxLjApOyAvLyArWlxuICAgICAgICByZXR1cm4gdmVjMygtc3QueCwgLXN0LnksIC0xLjApOyAvLyAtWlxuICAgICAgfVxuXG4gICAgICB2b2lkIG1haW4oKSB7XG4gICAgICAgIHZlYzMgZGlyID0gbm9ybWFsaXplKGdldERpcmVjdGlvbih1X2ZhY2VJbmRleCwgdl90ZXhDb29yZCkpO1xuICAgICAgICB2ZWMzIGNvbG9yID0gdGV4dHVyZSh1X2N1YmVtYXAsIGRpcikucmdiO1xuXG4gICAgICAgIC8vIE9ubHkgYXBwbHkgdG9uZSBtYXBwaW5nIGFuZCBnYW1tYSBjb3JyZWN0aW9uIGZvciBIRFIgdGV4dHVyZXNcbiAgICAgICAgLy8gTERSIHRleHR1cmVzIChlLmcuLCBSR0JBOCkgc2hvdWxkIHBhc3MgdGhyb3VnaCB1bmNoYW5nZWRcbiAgICAgICAgaWYgKHVfaXNIZHIgIT0gMCkge1xuICAgICAgICAgIC8vIFJlaW5oYXJkIHRvbmUgbWFwcGluZ1xuICAgICAgICAgIGNvbG9yID0gY29sb3IgLyAoMS4wICsgY29sb3IpO1xuXG4gICAgICAgICAgLy8gR2FtbWEgY29ycmVjdGlvblxuICAgICAgICAgIGNvbG9yID0gcG93KGNvbG9yLCB2ZWMzKDEuMCAvIDIuMikpO1xuICAgICAgICB9XG5cbiAgICAgICAgZnJhZ0NvbG9yID0gdmVjNChjb2xvciwgMS4wKTtcbiAgICAgIH1cbiAgICBgO1xuXG4gICAgLy8gQ29tcGlsZSBzaGFkZXJzXG4gICAgY29uc3QgdmVydGV4U2hhZGVyID0gZ2wuY3JlYXRlU2hhZGVyKGdsLlZFUlRFWF9TSEFERVIpITtcbiAgICBnbC5zaGFkZXJTb3VyY2UodmVydGV4U2hhZGVyLCB2ZXJ0ZXhTaGFkZXJTb3VyY2UpO1xuICAgIGdsLmNvbXBpbGVTaGFkZXIodmVydGV4U2hhZGVyKTtcblxuICAgIGNvbnN0IGZyYWdtZW50U2hhZGVyID0gZ2wuY3JlYXRlU2hhZGVyKGdsLkZSQUdNRU5UX1NIQURFUikhO1xuICAgIGdsLnNoYWRlclNvdXJjZShmcmFnbWVudFNoYWRlciwgZnJhZ21lbnRTaGFkZXJTb3VyY2UpO1xuICAgIGdsLmNvbXBpbGVTaGFkZXIoZnJhZ21lbnRTaGFkZXIpO1xuXG4gICAgY29uc3QgcHJvZ3JhbSA9IGdsLmNyZWF0ZVByb2dyYW0oKSE7XG4gICAgZ2wuYXR0YWNoU2hhZGVyKHByb2dyYW0sIHZlcnRleFNoYWRlcik7XG4gICAgZ2wuYXR0YWNoU2hhZGVyKHByb2dyYW0sIGZyYWdtZW50U2hhZGVyKTtcbiAgICBnbC5saW5rUHJvZ3JhbShwcm9ncmFtKTtcblxuICAgIC8vIENyZWF0ZSBhIGRlZGljYXRlZCBWQU8gZm9yIG91ciBxdWFkIHJlbmRlcmluZ1xuICAgIGNvbnN0IHZhbyA9IGdsLmNyZWF0ZVZlcnRleEFycmF5KCk7XG4gICAgZ2wuYmluZFZlcnRleEFycmF5KHZhbyk7XG5cbiAgICAvLyBDcmVhdGUgZnVsbHNjcmVlbiBxdWFkXG4gICAgY29uc3QgcXVhZEJ1ZmZlciA9IGdsLmNyZWF0ZUJ1ZmZlcigpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCBxdWFkQnVmZmVyKTtcbiAgICBnbC5idWZmZXJEYXRhKGdsLkFSUkFZX0JVRkZFUiwgbmV3IEZsb2F0MzJBcnJheShbLTEsIC0xLCAxLCAtMSwgLTEsIDEsIDEsIDFdKSwgZ2wuU1RBVElDX0RSQVcpO1xuXG4gICAgY29uc3QgcG9zaXRpb25Mb2MgPSBnbC5nZXRBdHRyaWJMb2NhdGlvbihwcm9ncmFtLCAnYV9wb3NpdGlvbicpO1xuICAgIGdsLmVuYWJsZVZlcnRleEF0dHJpYkFycmF5KHBvc2l0aW9uTG9jKTtcbiAgICBnbC52ZXJ0ZXhBdHRyaWJQb2ludGVyKHBvc2l0aW9uTG9jLCAyLCBnbC5GTE9BVCwgZmFsc2UsIDAsIDApO1xuXG4gICAgLy8gQ3JlYXRlIHJlbmRlciB0YXJnZXRcbiAgICBjb25zdCByZW5kZXJUZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpO1xuICAgIGdsLmJpbmRUZXh0dXJlKGdsLlRFWFRVUkVfMkQsIHJlbmRlclRleHR1cmUpO1xuICAgIGdsLnRleEltYWdlMkQoZ2wuVEVYVFVSRV8yRCwgMCwgZ2wuUkdCQTgsIHdpZHRoLCBoZWlnaHQsIDAsIGdsLlJHQkEsIGdsLlVOU0lHTkVEX0JZVEUsIG51bGwpO1xuICAgIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV8yRCwgZ2wuVEVYVFVSRV9NSU5fRklMVEVSLCBnbC5MSU5FQVIpO1xuICAgIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV8yRCwgZ2wuVEVYVFVSRV9NQUdfRklMVEVSLCBnbC5MSU5FQVIpO1xuXG4gICAgY29uc3QgZmJvID0gZ2wuY3JlYXRlRnJhbWVidWZmZXIoKTtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIGZibyk7XG4gICAgZ2wuZnJhbWVidWZmZXJUZXh0dXJlMkQoZ2wuRlJBTUVCVUZGRVIsIGdsLkNPTE9SX0FUVEFDSE1FTlQwLCBnbC5URVhUVVJFXzJELCByZW5kZXJUZXh0dXJlLCAwKTtcblxuICAgIC8vIFJlbmRlclxuICAgIGdsLnZpZXdwb3J0KDAsIDAsIHdpZHRoLCBoZWlnaHQpO1xuICAgIGdsLnVzZVByb2dyYW0ocHJvZ3JhbSk7XG5cbiAgICBnbC5hY3RpdmVUZXh0dXJlKGdsLlRFWFRVUkUwKTtcbiAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFX0NVQkVfTUFQLCBjdWJlVGV4dHVyZSk7XG4gICAgZ2wudW5pZm9ybTFpKGdsLmdldFVuaWZvcm1Mb2NhdGlvbihwcm9ncmFtLCAndV9jdWJlbWFwJyksIDApO1xuICAgIGdsLnVuaWZvcm0xaShnbC5nZXRVbmlmb3JtTG9jYXRpb24ocHJvZ3JhbSwgJ3VfZmFjZUluZGV4JyksIGZhY2VJbmRleCk7XG4gICAgZ2wudW5pZm9ybTFpKGdsLmdldFVuaWZvcm1Mb2NhdGlvbihwcm9ncmFtLCAndV9pc0hkcicpLCBpc0hkckZvcm1hdCA/IDEgOiAwKTtcblxuICAgIGdsLmRyYXdBcnJheXMoZ2wuVFJJQU5HTEVfU1RSSVAsIDAsIDQpO1xuXG4gICAgLy8gUmVhZCBwaXhlbHNcbiAgICBjb25zdCBkYXRhID0gbmV3IFVpbnQ4QXJyYXkod2lkdGggKiBoZWlnaHQgKiA0KTtcbiAgICBnbC5yZWFkUGl4ZWxzKDAsIDAsIHdpZHRoLCBoZWlnaHQsIGdsLlJHQkEsIGdsLlVOU0lHTkVEX0JZVEUsIGRhdGEpO1xuXG4gICAgLy8gQ2xlYW51cCByZXNvdXJjZXNcbiAgICBnbC5kZWxldGVGcmFtZWJ1ZmZlcihmYm8pO1xuICAgIGdsLmRlbGV0ZVRleHR1cmUocmVuZGVyVGV4dHVyZSk7XG4gICAgZ2wuZGVsZXRlQnVmZmVyKHF1YWRCdWZmZXIpO1xuICAgIGdsLmRlbGV0ZVZlcnRleEFycmF5KHZhbyk7XG4gICAgZ2wuZGVsZXRlUHJvZ3JhbShwcm9ncmFtKTtcbiAgICBnbC5kZWxldGVTaGFkZXIodmVydGV4U2hhZGVyKTtcbiAgICBnbC5kZWxldGVTaGFkZXIoZnJhZ21lbnRTaGFkZXIpO1xuXG4gICAgLy8gUmVzdG9yZSBhbGwgV2ViR0wgc3RhdGVcbiAgICBnbC5iaW5kVmVydGV4QXJyYXkocHJldlZBTyk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIHByZXZBcnJheUJ1ZmZlcik7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCBwcmV2RnJhbWVidWZmZXIpO1xuICAgIGdsLmFjdGl2ZVRleHR1cmUocHJldkFjdGl2ZVRleHR1cmUpO1xuICAgIGdsLmJpbmRUZXh0dXJlKGdsLlRFWFRVUkVfQ1VCRV9NQVAsIHByZXZUZXh0dXJlQ3ViZU1hcCk7XG4gICAgZ2wuYmluZFRleHR1cmUoZ2wuVEVYVFVSRV8yRCwgcHJldlRleHR1cmUyRCk7XG4gICAgZ2wudXNlUHJvZ3JhbShwcmV2UHJvZ3JhbSk7XG4gICAgZ2wudmlld3BvcnQocHJldlZpZXdwb3J0WzBdLCBwcmV2Vmlld3BvcnRbMV0sIHByZXZWaWV3cG9ydFsyXSwgcHJldlZpZXdwb3J0WzNdKTtcblxuICAgIHJldHVybiBkYXRhO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyw0QkFBMkQ7QUFDcEUsU0FBUyxrQkFBdUM7QUFDaEQsU0FBUyx3QkFBd0I7QUFHakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyxlQUFlO0FBS3hCLFNBQVMsc0JBQXNCO0FBRS9CLFNBQVMsa0NBQWtDO0FBb0JwQyxJQUFNLG9CQUFOLE1BQXdCO0FBQUEsRUFJN0IsWUFBWSxXQUFzQztBQUNoRCxTQUFLQSxLQUFjO0FBQ25CLFNBQUtDLEtBQWUsSUFBSSwyQkFBMkI7QUFBQSxNQUNqRCxtQkFBbUIsTUFBTSxLQUFLRCxHQUFZLGtCQUFrQjtBQUFBLE1BQzVELG1CQUFtQixDQUFDLFFBQVEsZUFBZSxRQUFRLE9BQU8sV0FDeEQsS0FBSyxrQkFBa0IsUUFBUSxlQUFlLFFBQVEsT0FBTyxNQUFNO0FBQUEsSUFDdkUsQ0FBQztBQUFBLEVBQ0g7QUFBQSxFQUVBLElBQVlFLEtBQXlDO0FBQ25ELFdBQU8sS0FBS0YsR0FBWSxrQkFBa0I7QUFBQSxFQUM1QztBQUFBLEVBRVFHLEdBQW1CLEtBQXlDO0FBQ2xFLFdBQU8sS0FBS0gsR0FBWSxpQkFBaUIsR0FBRztBQUFBLEVBQzlDO0FBQUEsRUFFUSxpQkFBaUIsUUFBbUQ7QUFDMUUsV0FBTyxLQUFLQSxHQUFZLGlCQUFpQixNQUFNO0FBQUEsRUFDakQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVdBLGtCQUNFLFFBQ0EsZUFDQSxRQVFBLE9BQ0EsUUFDbUI7QUFDbkIsVUFBTSxLQUFLLEtBQUtFLEdBQU8sY0FBYztBQUVyQyxVQUFNLFVBQVUsR0FBRyxjQUFjO0FBQ2pDLFVBQU0saUJBQWlCLEtBQUtDLEdBQW1CLE9BQU87QUFFdEQsU0FBS0QsR0FBTyxnQkFBZ0IsSUFBSSxPQUFPO0FBRXZDLFVBQU0sUUFBUSxpQkFBaUI7QUFDL0IsVUFBTSxRQUFRLGlCQUFpQjtBQUMvQixRQUFJLFlBQVksaUJBQWlCO0FBQ2pDLFFBQUksWUFBWSxpQkFBaUI7QUFDakMsUUFDRyxPQUFPLENBQUMsRUFBRSxLQUFhLGVBQWUsV0FBVyxjQUNsRCxLQUFLQSxHQUFPLDRCQUE0QixPQUFPLFFBQVEsZUFBZSxrQkFBa0IsR0FDeEY7QUFDQSxVQUFJLGlCQUFpQixHQUFHO0FBQ3RCLG9CQUFZLGlCQUFpQjtBQUFBLE1BQy9CLE9BQU87QUFDTCxvQkFBWSxpQkFBaUI7QUFBQSxNQUMvQjtBQUNBLGtCQUFZLGlCQUFpQjtBQUFBLElBQy9CLE9BQU87QUFDTCxVQUFJLGlCQUFpQixHQUFHO0FBQ3RCLG9CQUFZLGlCQUFpQjtBQUFBLE1BQy9CLE9BQU87QUFDTCxvQkFBWSxpQkFBaUI7QUFBQSxNQUMvQjtBQUNBLGtCQUFZLGlCQUFpQjtBQUFBLElBQy9CO0FBRUEsVUFBTSxVQUFVLElBQUksUUFBUSxRQUFRLEVBQUUsT0FBTyxPQUFPLFdBQVcsVUFBVSxDQUFDO0FBQzFFLFlBQVEsT0FBTztBQUVmLFVBQU0saUJBQWlCLENBQUMsT0FBMEIsYUFBcUIsTUFBYTtBQUNsRixVQUFLLE1BQWMsZUFBZSxXQUFXLFlBQVk7QUFDdkQsY0FBTUUsTUFBSyxLQUFLRixHQUFPLHNCQUFzQjtBQUM3QyxRQUFBRSxJQUFHO0FBQUEsVUFDRDtBQUFBLFVBQ0E7QUFBQSxVQUNBLE9BQU8sT0FBTyxXQUFXQSxJQUFHLFNBQVNBLElBQUc7QUFBQSxVQUN2QyxNQUFjO0FBQUEsVUFDZCxNQUFjO0FBQUEsVUFDZjtBQUFBLFVBQ0FBLElBQUc7QUFBQSxVQUNIQSxJQUFHO0FBQUEsVUFDRixNQUFjO0FBQUEsUUFDakI7QUFBQSxNQUNGLFdBQVksTUFBYyxVQUFVLE1BQU07QUFHeEMsY0FBTSxNQUFNLEtBQUtGLEdBQU8sc0JBQXNCO0FBQzlDLFlBQUk7QUFBQSxVQUNGO0FBQUEsVUFDQTtBQUFBLFVBQ0EsSUFBSTtBQUFBLFVBQ0gsTUFBYztBQUFBLFVBQ2QsTUFBYztBQUFBLFVBQ2Y7QUFBQSxVQUNBLElBQUk7QUFBQSxVQUNKLElBQUk7QUFBQSxVQUNILE1BQWM7QUFBQSxRQUNqQjtBQUFBLE1BQ0YsV0FBVyxpQkFBaUIsb0JBQW9CLGlCQUFpQixtQkFBbUI7QUFDbEYsV0FBRyxXQUFXLGFBQWEsR0FBRyxHQUFHLE1BQU0sR0FBRyxNQUFNLEdBQUcsZUFBZSxLQUFLO0FBQUEsTUFDekUsT0FBTztBQUNMLFdBQUc7QUFBQSxVQUNEO0FBQUEsVUFDQTtBQUFBLFVBQ0EsR0FBRztBQUFBLFVBQ0gsUUFBUSxLQUFLO0FBQUEsVUFDYixTQUFTLEtBQUs7QUFBQSxVQUNkO0FBQUEsVUFDQSxHQUFHO0FBQUEsVUFDSCxHQUFHO0FBQUEsVUFDSDtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUVBLGFBQVMsSUFBSSxHQUFHLElBQUksT0FBTyxRQUFRLEtBQUs7QUFDdEMsWUFBTSxRQUFRLE9BQU8sQ0FBQztBQUN0QixxQkFBZSxNQUFNLE1BQU0sR0FBRyw2QkFBNkIsQ0FBQztBQUM1RCxxQkFBZSxNQUFNLE1BQU0sR0FBRyw2QkFBNkIsQ0FBQztBQUM1RCxxQkFBZSxNQUFNLE1BQU0sR0FBRyw2QkFBNkIsQ0FBQztBQUM1RCxxQkFBZSxNQUFNLE1BQU0sR0FBRyw2QkFBNkIsQ0FBQztBQUM1RCxxQkFBZSxNQUFNLE1BQU0sR0FBRyw2QkFBNkIsQ0FBQztBQUM1RCxxQkFBZSxNQUFNLE1BQU0sR0FBRyw2QkFBNkIsQ0FBQztBQUFBLElBQzlEO0FBTUEsUUFBSSxLQUFLQSxHQUFPLFlBQVksT0FBTyxTQUFTLEdBQUc7QUFDN0MsWUFBTSxNQUFNLEtBQUtBLEdBQU8sc0JBQXNCO0FBQzlDLFVBQUksY0FBYyxJQUFJLGtCQUFrQixJQUFJLG1CQUFtQixPQUFPLFNBQVMsQ0FBQztBQUFBLElBQ2xGO0FBQ0EsU0FBS0EsR0FBTyxrQkFBa0IsRUFBRTtBQUVoQyxXQUFPLENBQUMsZ0JBQWdCLE9BQU87QUFBQSxFQUNqQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsTUFBTSwyQkFDSixRQUNBLFNBQ0EsZUFDQSxjQUNBLFlBQ0E7QUFDQSxXQUFPLEtBQUtELEdBQWEsMkJBQTJCLFFBQVEsU0FBUyxlQUFlLGNBQWMsVUFBVTtBQUFBLEVBQzlHO0FBQUEsRUFFQSwyQkFDRSxXQUNBO0FBQUEsSUFDRSxZQUFZLGlCQUFpQjtBQUFBLElBQzdCLFlBQVksaUJBQWlCO0FBQUEsSUFDN0IsUUFBUSxpQkFBaUI7QUFBQSxJQUN6QixRQUFRLGlCQUFpQjtBQUFBLElBQ3pCLFNBQVM7QUFBQSxFQUNYLEdBQ0E7QUFDQSxVQUFNLEtBQUssS0FBS0MsR0FBTyxjQUFjO0FBQ3JDLFFBQUk7QUFDSixRQUFJO0FBRUosVUFBTSxVQUFVLEdBQUcsY0FBYztBQUNqQyxVQUFNLGlCQUFpQixLQUFLQyxHQUFtQixPQUFPO0FBRXRELFNBQUtELEdBQU8sZ0JBQWdCLElBQUksT0FBTztBQUV2QyxVQUFNLE9BQU8sR0FBRyxhQUFhLCtCQUErQjtBQUM1RCxRQUFJLE1BQU07QUFDUiw2QkFBdUIscUJBQXFCO0FBQzVDLHdCQUFrQixLQUFLO0FBQUEsSUFDekI7QUFDQSxVQUFNLE9BQU8sR0FBRyxhQUFhLCtCQUErQjtBQUM1RCxRQUFJLE1BQU07QUFDUiw2QkFBdUIscUJBQXFCO0FBQzVDLHdCQUFrQixLQUFLO0FBQUEsSUFDekI7QUFDQSxVQUFNLE1BQU0sR0FBRyxhQUFhLDhCQUE4QjtBQUMxRCxRQUFJLEtBQUs7QUFDUCw2QkFBdUIscUJBQXFCO0FBQzVDLHdCQUFrQixJQUFJO0FBQUEsSUFDeEI7QUFDQSxVQUFNLE9BQU8sR0FBRyxhQUFhLDhCQUE4QjtBQUMzRCxRQUFJLE1BQU07QUFDUiw2QkFBdUIscUJBQXFCO0FBQzVDLHdCQUFrQixLQUFLO0FBQUEsSUFDekI7QUFDQSxVQUFNLFFBQ0osR0FBRyxhQUFhLGdDQUFnQyxLQUFLLEdBQUcsYUFBYSx1Q0FBdUM7QUFDOUcsUUFBSSxPQUFPO0FBQ1QsNkJBQXVCLHFCQUFxQjtBQUM1Qyx3QkFBa0IsTUFBTTtBQUFBLElBQzFCO0FBQ0EsVUFBTSxPQUFPLEdBQUcsYUFBYSwrQkFBK0I7QUFDNUQsUUFBSSxNQUFNO0FBQ1IsNkJBQXVCLHFCQUFxQjtBQUM1Qyx3QkFBa0IsS0FBSztBQUFBLElBQ3pCO0FBRUEsVUFBTSxZQUFZLFVBQVUsYUFBYTtBQUN6QyxVQUFNLGNBQWMsVUFBVSxhQUFhLENBQUM7QUFFNUMsT0FBRyxjQUFjLEdBQUcsa0JBQWtCLEdBQUcsZ0JBQWdCLE1BQU0sS0FBSztBQUNwRSxPQUFHLGNBQWMsR0FBRyxrQkFBa0IsR0FBRyxnQkFBZ0IsTUFBTSxLQUFLO0FBQ3BFLFFBQUksZUFBZSxHQUFHO0FBQ3BCLFNBQUcsY0FBYyxHQUFHLGtCQUFrQixHQUFHLG9CQUFvQixVQUFVLEtBQUs7QUFDNUUsU0FBRyxjQUFjLEdBQUcsa0JBQWtCLEdBQUcsb0JBQW9CLFVBQVUsS0FBSztBQUFBLElBQzlFLE9BQU87QUFDTCxVQUFJLGFBQWE7QUFDakIsVUFBSSxjQUFjLGlCQUFpQixvQkFBb0I7QUFDckQscUJBQWEsaUJBQWlCO0FBQUEsTUFDaEM7QUFDQSxTQUFHLGNBQWMsR0FBRyxrQkFBa0IsR0FBRyxvQkFBb0IsV0FBVyxLQUFLO0FBQzdFLFNBQUcsY0FBYyxHQUFHLGtCQUFrQixHQUFHLG9CQUFvQixVQUFVLEtBQUs7QUFBQSxJQUM5RTtBQUdBLFVBQU0saUJBQWlCLFVBQVUsY0FBYyxHQUFHLENBQUM7QUFDbkQsVUFBTSxrQkFBa0IsVUFBVSxlQUFlLEdBQUcsQ0FBQztBQUVyRCxhQUFTLElBQUksR0FBRyxJQUFJLGFBQWEsS0FBSztBQUNwQyxlQUFTLElBQUksR0FBRyxJQUFJLFdBQVcsS0FBSztBQUNsQyxjQUFNLFFBQVEsVUFBVSxjQUFjLEdBQUcsQ0FBQztBQUMxQyxjQUFNLFNBQVMsVUFBVSxlQUFlLEdBQUcsQ0FBQztBQUM1QyxjQUFNLGdCQUFnQixpQkFBaUIsV0FBVyxzQkFBdUIsR0FBRyxDQUFDO0FBQzdFLFdBQUc7QUFBQSxVQUNELEdBQUcsOEJBQThCO0FBQUEsVUFDakM7QUFBQSxVQUNBO0FBQUEsVUFDQTtBQUFBLFVBQ0E7QUFBQSxVQUNBO0FBQUEsVUFDQTtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUVBLFNBQUtBLEdBQU8sa0JBQWtCLEVBQUU7QUFFaEMsV0FBTyxFQUFFLGdCQUFnQixPQUFPLGdCQUFnQixRQUFRLGdCQUFnQjtBQUFBLEVBQzFFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBYUEsTUFBTSx3QkFDSixlQUNBLE9BQ0EsUUFDQSxXQUNxQjtBQUNyQixVQUFNLEtBQUssS0FBS0EsR0FBTyxjQUFjO0FBQ3JDLFVBQU0sVUFBVSxLQUFLLGlCQUFpQixhQUFhO0FBR25ELFVBQU0sTUFBTSxHQUFHLGtCQUFrQjtBQUNqQyxPQUFHLGdCQUFnQixHQUFHLGFBQWEsR0FBRztBQUl0QyxVQUFNLGlCQUFpQixHQUFHLDhCQUE4QjtBQUN4RCxPQUFHLHFCQUFxQixHQUFHLGFBQWEsR0FBRyxtQkFBbUIsZ0JBQWdCLFNBQVMsQ0FBQztBQUd4RixVQUFNLFNBQVMsR0FBRyx1QkFBdUIsR0FBRyxXQUFXO0FBQ3ZELFFBQUksV0FBVyxHQUFHLHNCQUFzQjtBQUN0QyxTQUFHLGdCQUFnQixHQUFHLGFBQWEsSUFBSTtBQUN2QyxTQUFHLGtCQUFrQixHQUFHO0FBS3hCLGFBQU8sS0FBS0csR0FBNEIsSUFBSSxTQUFTLE9BQU8sUUFBUSxXQUFXLElBQUk7QUFBQSxJQUNyRjtBQUdBLFVBQU0sT0FBTyxJQUFJLFdBQVcsUUFBUSxTQUFTLENBQUM7QUFDOUMsT0FBRyxXQUFXLEdBQUcsR0FBRyxPQUFPLFFBQVEsR0FBRyxNQUFNLEdBQUcsZUFBZSxJQUFJO0FBR2xFLE9BQUcsZ0JBQWdCLEdBQUcsYUFBYSxJQUFJO0FBQ3ZDLE9BQUcsa0JBQWtCLEdBQUc7QUFFeEIsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhUUEsR0FDTixJQUNBLGFBQ0EsT0FDQSxRQUNBLFdBQ0EsYUFDWTtBQUVaLFVBQU0sZUFBZSxHQUFHLGFBQWEsR0FBRyxRQUFRO0FBQ2hELFVBQU0sY0FBYyxHQUFHLGFBQWEsR0FBRyxlQUFlO0FBQ3RELFVBQU0sVUFBVSxHQUFHLGFBQWEsR0FBRyxvQkFBb0I7QUFDdkQsVUFBTSxrQkFBa0IsR0FBRyxhQUFhLEdBQUcsb0JBQW9CO0FBQy9ELFVBQU0sa0JBQWtCLEdBQUcsYUFBYSxHQUFHLG1CQUFtQjtBQUM5RCxVQUFNLG9CQUFvQixHQUFHLGFBQWEsR0FBRyxjQUFjO0FBQzNELFVBQU0scUJBQXFCLEdBQUcsYUFBYSxHQUFHLHdCQUF3QjtBQUN0RSxVQUFNLGdCQUFnQixHQUFHLGFBQWEsR0FBRyxrQkFBa0I7QUFHM0QsVUFBTSxxQkFBcUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQVMzQixVQUFNLHVCQUF1QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBcUM3QixVQUFNLGVBQWUsR0FBRyxhQUFhLEdBQUcsYUFBYTtBQUNyRCxPQUFHLGFBQWEsY0FBYyxrQkFBa0I7QUFDaEQsT0FBRyxjQUFjLFlBQVk7QUFFN0IsVUFBTSxpQkFBaUIsR0FBRyxhQUFhLEdBQUcsZUFBZTtBQUN6RCxPQUFHLGFBQWEsZ0JBQWdCLG9CQUFvQjtBQUNwRCxPQUFHLGNBQWMsY0FBYztBQUUvQixVQUFNLFVBQVUsR0FBRyxjQUFjO0FBQ2pDLE9BQUcsYUFBYSxTQUFTLFlBQVk7QUFDckMsT0FBRyxhQUFhLFNBQVMsY0FBYztBQUN2QyxPQUFHLFlBQVksT0FBTztBQUd0QixVQUFNLE1BQU0sR0FBRyxrQkFBa0I7QUFDakMsT0FBRyxnQkFBZ0IsR0FBRztBQUd0QixVQUFNLGFBQWEsR0FBRyxhQUFhO0FBQ25DLE9BQUcsV0FBVyxHQUFHLGNBQWMsVUFBVTtBQUN6QyxPQUFHLFdBQVcsR0FBRyxjQUFjLElBQUksYUFBYSxDQUFDLElBQUksSUFBSSxHQUFHLElBQUksSUFBSSxHQUFHLEdBQUcsQ0FBQyxDQUFDLEdBQUcsR0FBRyxXQUFXO0FBRTdGLFVBQU0sY0FBYyxHQUFHLGtCQUFrQixTQUFTLFlBQVk7QUFDOUQsT0FBRyx3QkFBd0IsV0FBVztBQUN0QyxPQUFHLG9CQUFvQixhQUFhLEdBQUcsR0FBRyxPQUFPLE9BQU8sR0FBRyxDQUFDO0FBRzVELFVBQU0sZ0JBQWdCLEdBQUcsY0FBYztBQUN2QyxPQUFHLFlBQVksR0FBRyxZQUFZLGFBQWE7QUFDM0MsT0FBRyxXQUFXLEdBQUcsWUFBWSxHQUFHLEdBQUcsT0FBTyxPQUFPLFFBQVEsR0FBRyxHQUFHLE1BQU0sR0FBRyxlQUFlLElBQUk7QUFDM0YsT0FBRyxjQUFjLEdBQUcsWUFBWSxHQUFHLG9CQUFvQixHQUFHLE1BQU07QUFDaEUsT0FBRyxjQUFjLEdBQUcsWUFBWSxHQUFHLG9CQUFvQixHQUFHLE1BQU07QUFFaEUsVUFBTSxNQUFNLEdBQUcsa0JBQWtCO0FBQ2pDLE9BQUcsZ0JBQWdCLEdBQUcsYUFBYSxHQUFHO0FBQ3RDLE9BQUcscUJBQXFCLEdBQUcsYUFBYSxHQUFHLG1CQUFtQixHQUFHLFlBQVksZUFBZSxDQUFDO0FBRzdGLE9BQUcsU0FBUyxHQUFHLEdBQUcsT0FBTyxNQUFNO0FBQy9CLE9BQUcsV0FBVyxPQUFPO0FBRXJCLE9BQUcsY0FBYyxHQUFHLFFBQVE7QUFDNUIsT0FBRyxZQUFZLEdBQUcsa0JBQWtCLFdBQVc7QUFDL0MsT0FBRyxVQUFVLEdBQUcsbUJBQW1CLFNBQVMsV0FBVyxHQUFHLENBQUM7QUFDM0QsT0FBRyxVQUFVLEdBQUcsbUJBQW1CLFNBQVMsYUFBYSxHQUFHLFNBQVM7QUFDckUsT0FBRyxVQUFVLEdBQUcsbUJBQW1CLFNBQVMsU0FBUyxHQUFHLGNBQWMsSUFBSSxDQUFDO0FBRTNFLE9BQUcsV0FBVyxHQUFHLGdCQUFnQixHQUFHLENBQUM7QUFHckMsVUFBTSxPQUFPLElBQUksV0FBVyxRQUFRLFNBQVMsQ0FBQztBQUM5QyxPQUFHLFdBQVcsR0FBRyxHQUFHLE9BQU8sUUFBUSxHQUFHLE1BQU0sR0FBRyxlQUFlLElBQUk7QUFHbEUsT0FBRyxrQkFBa0IsR0FBRztBQUN4QixPQUFHLGNBQWMsYUFBYTtBQUM5QixPQUFHLGFBQWEsVUFBVTtBQUMxQixPQUFHLGtCQUFrQixHQUFHO0FBQ3hCLE9BQUcsY0FBYyxPQUFPO0FBQ3hCLE9BQUcsYUFBYSxZQUFZO0FBQzVCLE9BQUcsYUFBYSxjQUFjO0FBRzlCLE9BQUcsZ0JBQWdCLE9BQU87QUFDMUIsT0FBRyxXQUFXLEdBQUcsY0FBYyxlQUFlO0FBQzlDLE9BQUcsZ0JBQWdCLEdBQUcsYUFBYSxlQUFlO0FBQ2xELE9BQUcsY0FBYyxpQkFBaUI7QUFDbEMsT0FBRyxZQUFZLEdBQUcsa0JBQWtCLGtCQUFrQjtBQUN0RCxPQUFHLFlBQVksR0FBRyxZQUFZLGFBQWE7QUFDM0MsT0FBRyxXQUFXLFdBQVc7QUFDekIsT0FBRyxTQUFTLGFBQWEsQ0FBQyxHQUFHLGFBQWEsQ0FBQyxHQUFHLGFBQWEsQ0FBQyxHQUFHLGFBQWEsQ0FBQyxDQUFDO0FBRTlFLFdBQU87QUFBQSxFQUNUO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fcmVzb3VyY2VzIiwgIl9fZmlsZUxvYWRlciIsICJfX2dsdyIsICJfX3JlZ2lzdGVyUmVzb3VyY2UiLCAiZ2wiLCAiX19yZWFkQ3ViZVRleHR1cmVXaXRoU2hhZGVyIl0KfQo=
