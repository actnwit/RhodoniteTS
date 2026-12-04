import HDRImage from '../../vendor/hdrpng.js';
import { BasisCompressionType, type BasisCompressionTypeEnum } from '../foundation/definitions/BasisCompressionType';
import { HdriFormat, type HdriFormatEnum } from '../foundation/definitions/HdriFormat';
import { TextureParameter } from '../foundation/definitions/TextureParameter';
import { Logger } from '../foundation/misc/Logger';
import type { DirectTextureData } from '../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../foundation/system/Engine';
import { decodeBasisImage } from '../foundation/textures/decodeBasisImage';
import { Sampler } from '../foundation/textures/Sampler';
import type { BasisFile } from '../types/BasisTexture';
import type { Count, Index, Size, WebGLResourceHandle } from '../types/CommonTypes';
import type { WebGLContextWrapper } from './WebGLContextWrapper';
import type { RnWebGLTexture } from './WebGLExtendedTypes';
import { WebGLExtension } from './WebGLExtension';
import type { WebGLResource } from './WebGLResourceRepository';

/**
 * What `WebGLCubeTextures` needs from the resource repository that owns it.
 */
export interface WebGLCubeTextureResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Registers a WebGL object and returns its resource handle. */
  registerResource(obj: WebGLResource): WebGLResourceHandle;
  /** Returns the WebGL object of a resource handle. */
  getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
}

/**
 * Creates the cube textures of the WebGL2 backend (from decoded images, image files and Basis files) and reads
 * their faces back.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGLCubeTextures {
  private __resources: WebGLCubeTextureResources;

  constructor(resources: WebGLCubeTextureResources) {
    this.__resources = resources;
  }

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.getContextWrapper();
  }

  private __registerResource(obj: WebGLResource): WebGLResourceHandle {
    return this.__resources.registerResource(obj);
  }

  private getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null {
    return this.__resources.getWebGLResource(handle);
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
  createCubeTexture(
    engine: Engine,
    mipLevelCount: Count,
    images: Array<{
      posX: DirectTextureData;
      negX: DirectTextureData;
      posY: DirectTextureData;
      negY: DirectTextureData;
      posZ: DirectTextureData;
      negZ: DirectTextureData;
    }>,
    width: Size,
    height: Size
  ): [number, Sampler] {
    const gl = this.__glw!.getRawContext();

    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTextureCube(15, texture);

    const wrapS = TextureParameter.ClampToEdge;
    const wrapT = TextureParameter.ClampToEdge;
    let minFilter = TextureParameter.Linear;
    let magFilter = TextureParameter.Linear;
    if (
      (images[0].posX as any).hdriFormat === HdriFormat.HDR_LINEAR &&
      this.__glw!.isNotSupportWebGL1Extension(engine.config, WebGLExtension.TextureFloatLinear)
    ) {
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

    const loadImageToGPU = (image: DirectTextureData, cubeMapSide: number, i: Index) => {
      if ((image as any).hdriFormat === HdriFormat.HDR_LINEAR) {
        const gl = this.__glw!.getRawContextAsWebGL2();
        gl.texImage2D(
          cubeMapSide,
          i,
          engine.config.isMobile ? gl.RGB16F : gl.RGB32F,
          (image as any).width,
          (image as any).height,
          0,
          gl.RGB,
          gl.FLOAT,
          (image as any).dataFloat
        );
      } else if ((image as any).rgb9e5 != null) {
        // Native shared-exponent HDR format: 4 bytes per texel and filterable by the GPU in
        // linear radiance. Avoids the extra memory of a float cubemap.
        const gl2 = this.__glw!.getRawContextAsWebGL2();
        gl2.texImage2D(
          cubeMapSide,
          i,
          gl2.RGB9_E5,
          (image as any).width,
          (image as any).height,
          0,
          gl2.RGB,
          gl2.UNSIGNED_INT_5_9_9_9_REV,
          (image as any).rgb9e5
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
          image as ArrayBufferView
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
    // WebGL2 treats a mipmapped texture whose chain stops above 1x1 as mipmap-incomplete and
    // returns black for every sample. The compact specular / sheen IBL bakes intentionally stop
    // at 8x8 (see docs/design-notes/specular-ibl-mip-skip.md), so cap the level range at the
    // last uploaded level to keep the texture complete. Immutable texStorage textures define
    // their range at allocation and do not need this.
    if (this.__glw!.isWebGL2 && images.length > 0) {
      const gl2 = this.__glw!.getRawContextAsWebGL2();
      gl2.texParameteri(gl2.TEXTURE_CUBE_MAP, gl2.TEXTURE_MAX_LEVEL, images.length - 1);
    }
    this.__glw!.unbindTextureCube(15);

    return [resourceHandle, sampler];
  }

  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  async createCubeTextureFromFiles(
    engine: Engine,
    baseUri: string,
    mipLevelCount: Count,
    isNamePosNeg: boolean,
    hdriFormat: HdriFormatEnum
  ) {
    const gl = this.__glw!.getRawContext();
    const gl2 = this.__glw!.getRawContextAsWebGL2();
    // RGB9_E5 PNG files store the packed RGB9_E5 word; the native texture is uploaded with the
    // hardware shared-exponent format so filtering happens in linear radiance.
    const isRgb9E5Png = hdriFormat === HdriFormat.RGB9_E5_PNG;
    let decodeTexture: WebGLTexture | null = null;
    let decodeFramebuffer: WebGLFramebuffer | null = null;
    if (isRgb9E5Png) {
      decodeTexture = gl2.createTexture();
      decodeFramebuffer = gl2.createFramebuffer();
    }

    const imageArgs: Array<{
      posX: DirectTextureData;
      negX: DirectTextureData;
      posY: DirectTextureData;
      negY: DirectTextureData;
      posZ: DirectTextureData;
      negZ: DirectTextureData;
    }> = [];
    let width = 0;
    let height = 0;
    for (let i = 0; i < mipLevelCount; i++) {
      const loadOneLevel = () => {
        return new Promise<HTMLImageElement[]>((resolve, reject) => {
          let loadedCount = 0;
          const images: HTMLImageElement[] = [];
          let extension = '.jpg';
          if (hdriFormat === HdriFormat.HDR_LINEAR) {
            extension = '.hdr';
          } else if (hdriFormat === HdriFormat.RGBE_PNG) {
            extension = '.RGBE.PNG';
          } else if (hdriFormat === HdriFormat.RGB9_E5_PNG) {
            extension = '.RGB9_E5.PNG';
          }

          let posX = '_right_';
          let negX = '_left_';
          let posY = '_top_';
          let negY = '_bottom_';
          let posZ = '_front_';
          let negZ = '_back_';
          if (isNamePosNeg) {
            posX = '_posx_';
            negX = '_negx_';
            posY = '_posy_';
            negY = '_negy_';
            posZ = '_posz_';
            negZ = '_negz_';
          }

          const faces = [
            [baseUri + posX + i + extension, gl.TEXTURE_CUBE_MAP_POSITIVE_X],
            [baseUri + negX + i + extension, gl.TEXTURE_CUBE_MAP_NEGATIVE_X],
            [baseUri + posY + i + extension, gl.TEXTURE_CUBE_MAP_POSITIVE_Y],
            [baseUri + negY + i + extension, gl.TEXTURE_CUBE_MAP_NEGATIVE_Y],
            [baseUri + posZ + i + extension, gl.TEXTURE_CUBE_MAP_POSITIVE_Z],
            [baseUri + negZ + i + extension, gl.TEXTURE_CUBE_MAP_NEGATIVE_Z],
          ];
          for (let j = 0; j < faces.length; j++) {
            const face = faces[j][1];
            let image: any;
            if (hdriFormat === HdriFormat.HDR_LINEAR) {
              image = new HDRImage();
            } else {
              image = new Image();
            }
            image.hdriFormat = hdriFormat;

            (image as any).side = face;
            (image as any).uri = faces[j][0];
            image.crossOrigin = 'Anonymous';
            image.onload = () => {
              loadedCount++;
              images.push(image);
              if (loadedCount === 6) {
                resolve(images);
              }
            };
            image.onerror = () => {
              reject((image as any).uri);
            };
            image.src = faces[j][0];
          }
        });
      };

      let images: HTMLImageElement[];
      try {
        images = await loadOneLevel();
      } catch (_e) {
        // Try again once
        try {
          images = await loadOneLevel();
        } catch (uri) {
          // Give up
          Logger.default.error(`failed to load ${uri}`);
        }
      }
      const imageObj: {
        posX?: DirectTextureData;
        negX?: DirectTextureData;
        posY?: DirectTextureData;
        negY?: DirectTextureData;
        posZ?: DirectTextureData;
        negZ?: DirectTextureData;
      } = {};
      for (const image of images!) {
        const data: DirectTextureData = isRgb9E5Png
          ? this.__decodeRgb9E5PngToNative(gl2, image, decodeTexture!, decodeFramebuffer!)
          : image;
        switch ((image as any).side) {
          case gl.TEXTURE_CUBE_MAP_POSITIVE_X:
            imageObj.posX = data;
            break;
          case gl.TEXTURE_CUBE_MAP_POSITIVE_Y:
            imageObj.posY = data;
            break;
          case gl.TEXTURE_CUBE_MAP_POSITIVE_Z:
            imageObj.posZ = data;
            break;
          case gl.TEXTURE_CUBE_MAP_NEGATIVE_X:
            imageObj.negX = data;
            break;
          case gl.TEXTURE_CUBE_MAP_NEGATIVE_Y:
            imageObj.negY = data;
            break;
          case gl.TEXTURE_CUBE_MAP_NEGATIVE_Z:
            imageObj.negZ = data;
            break;
        }
        if (i === 0) {
          width = image.width;
          height = image.height;
        }
      }
      imageArgs.push(
        imageObj as {
          posX: DirectTextureData;
          negX: DirectTextureData;
          posY: DirectTextureData;
          negY: DirectTextureData;
          posZ: DirectTextureData;
          negZ: DirectTextureData;
        }
      );
    }

    const [resourceHandle, sampler] = this.createCubeTexture(engine, mipLevelCount, imageArgs, width, height);
    if (decodeTexture != null) {
      gl2.deleteTexture(decodeTexture);
    }
    if (decodeFramebuffer != null) {
      gl2.deleteFramebuffer(decodeFramebuffer);
    }
    return [resourceHandle, sampler, width, height] as [number, Sampler, number, number];
  }

  /**
   * Reads back an RGB9_E5 PNG image (hdrpng.js layout, little-endian packed word) and repacks it
   * to the native UNSIGNED_INT_5_9_9_9_REV layout: E[31:27], B[26:18], G[17:9], R[8:0].
   */
  private __decodeRgb9E5PngToNative(
    gl2: WebGL2RenderingContext,
    image: HTMLImageElement,
    texture: WebGLTexture,
    framebuffer: WebGLFramebuffer
  ): DirectTextureData {
    const width = image.width;
    const height = image.height;
    gl2.bindTexture(gl2.TEXTURE_2D, texture);
    gl2.texImage2D(gl2.TEXTURE_2D, 0, gl2.RGBA, width, height, 0, gl2.RGBA, gl2.UNSIGNED_BYTE, image);
    gl2.bindFramebuffer(gl2.FRAMEBUFFER, framebuffer);
    gl2.framebufferTexture2D(gl2.FRAMEBUFFER, gl2.COLOR_ATTACHMENT0, gl2.TEXTURE_2D, texture, 0);
    const bytes = new Uint8Array(width * height * 4);
    gl2.readPixels(0, 0, width, height, gl2.RGBA, gl2.UNSIGNED_BYTE, bytes);
    gl2.bindFramebuffer(gl2.FRAMEBUFFER, null);
    gl2.bindTexture(gl2.TEXTURE_2D, null);

    const rgb9e5 = new Uint32Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const word = bytes[i * 4] | (bytes[i * 4 + 1] << 8) | (bytes[i * 4 + 2] << 16) | (bytes[i * 4 + 3] << 24);
      const exponent = word & 31;
      const r9 = (word >>> 23) & 511;
      const g9 = (word >>> 14) & 511;
      const b9 = (word >>> 5) & 511;
      rgb9e5[i] = (exponent << 27) + (b9 << 18) + (g9 << 9) + r9;
    }
    return {
      hdriFormat: HdriFormat.RGB9_E5_PNG,
      width,
      height,
      rgb9e5,
    } as unknown as DirectTextureData;
  }

  createCubeTextureFromBasis(
    basisFile: BasisFile,
    {
      magFilter = TextureParameter.Linear,
      minFilter = TextureParameter.LinearMipmapLinear,
      wrapS = TextureParameter.Repeat,
      wrapT = TextureParameter.Repeat,
      border = 0,
    }
  ) {
    const gl = this.__glw!.getRawContext();
    let basisCompressionType: BasisCompressionTypeEnum;
    let compressionType: Index;

    const texture = gl.createTexture() as RnWebGLTexture;
    const resourceHandle = this.__registerResource(texture);

    this.__glw!.bindTextureCube(15, texture);

    const s3tc = gl.getExtension('WEBGL_compressed_texture_s3tc');
    if (s3tc) {
      basisCompressionType = BasisCompressionType.BC3;
      compressionType = s3tc.COMPRESSED_RGBA_S3TC_DXT5_EXT;
    }
    const etc1 = gl.getExtension('WEBGL_compressed_texture_etc1');
    if (etc1) {
      basisCompressionType = BasisCompressionType.ETC1;
      compressionType = etc1.COMPRESSED_RGB_ETC1_WEBGL;
    }
    const atc = gl.getExtension('WEBGL_compressed_texture_atc');
    if (atc) {
      basisCompressionType = BasisCompressionType.ATC_RGBA;
      compressionType = atc.COMPRESSED_RGBA_ATC_INTERPOLATED_ALPHA_WEBGL;
    }
    const etc2 = gl.getExtension('WEBGL_compressed_texture_etc');
    if (etc2) {
      basisCompressionType = BasisCompressionType.ETC2;
      compressionType = etc2.COMPRESSED_RGBA8_ETC2_EAC;
    }
    const pvrtc =
      gl.getExtension('WEBGL_compressed_texture_pvrtc') || gl.getExtension('WEBKIT_WEBGL_compressed_texture_pvrtc');
    if (pvrtc) {
      basisCompressionType = BasisCompressionType.PVRTC1_RGBA;
      compressionType = pvrtc.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;
    }
    const astc = gl.getExtension('WEBGL_compressed_texture_astc');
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

    // Get base level (mipmap level 0) dimensions
    const baseLevelWidth = basisFile.getImageWidth(0, 0);
    const baseLevelHeight = basisFile.getImageHeight(0, 0);

    for (let i = 0; i < mipmapDepth; i++) {
      for (let j = 0; j < numImages; j++) {
        const width = basisFile.getImageWidth(j, i);
        const height = basisFile.getImageHeight(j, i);
        const textureSource = decodeBasisImage(basisFile, basisCompressionType!, j, i);
        gl.compressedTexImage2D(
          gl.TEXTURE_CUBE_MAP_POSITIVE_X + j,
          i,
          compressionType!,
          width,
          height,
          border,
          textureSource
        );
      }
    }

    this.__glw!.unbindTextureCube(15);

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
  async getCubeTexturePixelData(
    textureHandle: WebGLResourceHandle,
    width: number,
    height: number,
    faceIndex: number
  ): Promise<Uint8Array> {
    const gl = this.__glw!.getRawContext() as WebGL2RenderingContext;
    const texture = this.getWebGLResource(textureHandle) as WebGLTexture;

    // Create a temporary framebuffer
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    // Attach the cube face to the framebuffer
    // faceIndex: 0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z
    const cubeFaceTarget = gl.TEXTURE_CUBE_MAP_POSITIVE_X + faceIndex;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, cubeFaceTarget, texture, 0);

    // Check framebuffer status
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);

      // Framebuffer incomplete - use shader-based approach for HDR cubemaps
      // When framebuffer attachment fails, it's typically because the texture is a floating-point (HDR) format
      // that cannot be directly attached for reading, so we assume isHdrFormat = true
      return this.__readCubeTextureWithShader(gl, texture, width, height, faceIndex, true);
    }

    // Read the pixel data directly (for non-floating-point textures)
    const data = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);

    // Cleanup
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
  private __readCubeTextureWithShader(
    gl: WebGL2RenderingContext,
    cubeTexture: WebGLTexture,
    width: number,
    height: number,
    faceIndex: number,
    isHdrFormat: boolean
  ): Uint8Array {
    // Save all WebGL state that we'll modify
    const prevViewport = gl.getParameter(gl.VIEWPORT);
    const prevProgram = gl.getParameter(gl.CURRENT_PROGRAM);
    const prevVAO = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const prevArrayBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    const prevFramebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const prevActiveTexture = gl.getParameter(gl.ACTIVE_TEXTURE);
    const prevTextureCubeMap = gl.getParameter(gl.TEXTURE_BINDING_CUBE_MAP);
    const prevTexture2D = gl.getParameter(gl.TEXTURE_BINDING_2D);

    // Create shader program for sampling cubemap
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

    // Compile shaders
    const vertexShader = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vertexShader, vertexShaderSource);
    gl.compileShader(vertexShader);

    const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fragmentShader, fragmentShaderSource);
    gl.compileShader(fragmentShader);

    const program = gl.createProgram()!;
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    // Create a dedicated VAO for our quad rendering
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    // Create fullscreen quad
    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const positionLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

    // Create render target
    const renderTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, renderTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderTexture, 0);

    // Render
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeTexture);
    gl.uniform1i(gl.getUniformLocation(program, 'u_cubemap'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'u_faceIndex'), faceIndex);
    gl.uniform1i(gl.getUniformLocation(program, 'u_isHdr'), isHdrFormat ? 1 : 0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Read pixels
    const data = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);

    // Cleanup resources
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(renderTexture);
    gl.deleteBuffer(quadBuffer);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);

    // Restore all WebGL state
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
}
