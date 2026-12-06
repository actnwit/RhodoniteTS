// src/webgpu/WebGpuCubeTextures.ts
import HDRImage from "../_deps/vendor__hdrpng.js";
import { HdriFormat } from "../foundation/definitions/HdriFormat.js";
import { TextureParameter } from "../foundation/definitions/TextureParameter.js";
import { Logger } from "../foundation/misc/Logger.js";
import { convertHdrpngRgb9E5ToNative, decodePngToRgba8 } from "../foundation/misc/PngDecoder.js";
import { Sampler } from "../foundation/textures/Sampler.js";
import { packRgbaRowsForUpload } from "./packRgbaRowsForUpload.js";
import { cubeTextureReadWgsl } from "./WebGpuCubeTextureShaders.js";
import { drawRgba8AndReadBack } from "./WebGpuTextureReadback.js";
var WebGpuCubeTextures = class {
  constructor(resources) {
    this.fD = resources;
  }
  get jH() {
    return this.fD.getDeviceWrapper();
  }
  gD(obj) {
    return this.fD.registerResource(obj);
  }
  CH(handle) {
    return this.fD.getResource(handle);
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
    var _a;
    const mipmaps = [];
    for (let i = 0; i < mipLevelCount; i++) {
      const imageBitmaps = [];
      if (images[i].posX instanceof ImageBitmap || images[0].posX instanceof HTMLCanvasElement) {
        imageBitmaps.push(images[i].posX);
        imageBitmaps.push(images[i].negX);
        imageBitmaps.push(images[i].posY);
        imageBitmaps.push(images[i].negY);
        imageBitmaps.push(images[i].posZ);
        imageBitmaps.push(images[i].negZ);
      }
      mipmaps.push(imageBitmaps);
    }
    const gpuDevice = this.jH.gpuDevice;
    const isHdrLinear = ((_a = mipmaps[0][0]) == null ? void 0 : _a.hdriFormat) === HdriFormat.HDR_LINEAR;
    const cubemapFormat = isHdrLinear ? gpuDevice.features.has("float32-filterable") ? "rgba32float" : "rgba16float" : "rgba8unorm";
    const cubemapTexture = gpuDevice.createTexture({
      dimension: "2d",
      size: [width, height, 6],
      format: cubemapFormat,
      mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    });
    for (let i = 0; i < mipLevelCount; i++) {
      for (let j = 0; j < mipmaps[i].length; j++) {
        const imageBitmap = mipmaps[i][j];
        if (imageBitmap.hdriFormat === HdriFormat.HDR_LINEAR) {
          const newFloat323Array = new Float32Array(imageBitmap.width * imageBitmap.height * 4);
          const dataFloat = imageBitmap.dataFloat;
          const size = imageBitmap.width * imageBitmap.height;
          for (let k = 0; k < size; k++) {
            newFloat323Array[k * 4] = dataFloat[k * 3];
            newFloat323Array[k * 4 + 1] = dataFloat[k * 3 + 1];
            newFloat323Array[k * 4 + 2] = dataFloat[k * 3 + 2];
            newFloat323Array[k * 4 + 3] = 1;
          }
          const isFloat16 = cubemapFormat === "rgba16float";
          const packed = packRgbaRowsForUpload(newFloat323Array, imageBitmap.width, imageBitmap.height, isFloat16);
          const buffer = gpuDevice.createBuffer({
            size: packed.data.byteLength,
            usage: GPUBufferUsage.COPY_SRC,
            mappedAtCreation: true
          });
          if (isFloat16) {
            new Uint16Array(buffer.getMappedRange()).set(packed.data);
          } else {
            new Float32Array(buffer.getMappedRange()).set(packed.data);
          }
          buffer.unmap();
          const commandEncoder = gpuDevice.createCommandEncoder();
          commandEncoder.copyBufferToTexture(
            {
              buffer,
              bytesPerRow: packed.bytesPerRow,
              rowsPerImage: imageBitmap.height
            },
            { texture: cubemapTexture, origin: [0, 0, j], mipLevel: i },
            [imageBitmap.width, imageBitmap.height, 1]
          );
          const commandBuffer = commandEncoder.finish();
          gpuDevice.queue.submit([commandBuffer]);
        } else {
          gpuDevice.queue.copyExternalImageToTexture(
            { source: imageBitmap },
            { texture: cubemapTexture, origin: [0, 0, j], mipLevel: i },
            [imageBitmap.width, imageBitmap.height, 1]
          );
        }
      }
    }
    const handle = this.gD(cubemapTexture);
    const wrapS = TextureParameter.Repeat;
    const wrapT = TextureParameter.Repeat;
    const minFilter = mipLevelCount === 1 ? TextureParameter.Linear : TextureParameter.LinearMipmapLinear;
    const magFilter = TextureParameter.Linear;
    const sampler = new Sampler(engine, { wrapS, wrapT, minFilter, magFilter, anisotropy: false });
    sampler.create();
    return [handle, sampler];
  }
  /**
   * Create Cube Texture from image files.
   * @param baseUri the base uri to load images;
   * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
   * @returns the WebGLResourceHandle for the generated Cube Texture
   */
  async createCubeTextureFromFiles(engine, baseUri, mipLevelCount, isNamePosNeg, hdriFormat) {
    if (hdriFormat === HdriFormat.RGB9_E5_PNG) {
      return this.OH(engine, baseUri, mipLevelCount, isNamePosNeg);
    }
    const imageArgs = [];
    let width = 0;
    let height = 0;
    for (let i = 0; i < mipLevelCount; i++) {
      const loadOneLevel = () => {
        return new Promise((resolve, reject) => {
          let loadedCount = 0;
          const images2 = [];
          let extension = ".jpg";
          if (hdriFormat === HdriFormat.HDR_LINEAR) {
            extension = ".hdr";
          } else if (hdriFormat === HdriFormat.RGBE_PNG) {
            extension = ".RGBE.PNG";
          }
          let posX = "_right_";
          let negX = "_left_";
          let posY = "_top_";
          let negY = "_bottom_";
          let posZ = "_front_";
          let negZ = "_back_";
          if (isNamePosNeg) {
            posX = "_posx_";
            negX = "_negx_";
            posY = "_posy_";
            negY = "_negy_";
            posZ = "_posz_";
            negZ = "_negz_";
          }
          const faces = [
            [baseUri + posX + i + extension, "posX"],
            [baseUri + negX + i + extension, "negX"],
            [baseUri + posY + i + extension, "posY"],
            [baseUri + negY + i + extension, "negY"],
            [baseUri + posZ + i + extension, "posZ"],
            [baseUri + negZ + i + extension, "negZ"]
          ];
          for (let j = 0; j < faces.length; j++) {
            const face = faces[j][1];
            let image;
            if (hdriFormat === HdriFormat.HDR_LINEAR || hdriFormat === HdriFormat.RGB9_E5_PNG) {
              image = new HDRImage();
            } else {
              image = new Image();
            }
            image.hdriFormat = hdriFormat;
            image.side = face;
            image.uri = faces[j][0];
            image.crossOrigin = "Anonymous";
            image.onload = () => {
              loadedCount++;
              images2.push(image);
              if (loadedCount === 6) {
                resolve(images2);
              }
            };
            image.onerror = () => {
              reject(image.uri);
            };
            image.src = faces[j][0];
          }
        });
      };
      let images;
      try {
        images = await loadOneLevel();
      } catch (_e) {
        try {
          images = await loadOneLevel();
        } catch (uri) {
          Logger.default.error(`failed to load ${uri}`);
        }
      }
      const imageBitmaps = [];
      for (const image of images) {
        if (image.hdriFormat === HdriFormat.HDR_LINEAR) {
          imageBitmaps.push(image);
        } else {
          await image.decode();
          const imageBitmap = await createImageBitmap(image);
          imageBitmaps.push(imageBitmap);
          imageBitmap.side = image.side;
        }
      }
      const imageObj = {};
      for (const imageBitmap of imageBitmaps) {
        switch (imageBitmap.side) {
          case "posX":
            imageObj.posX = imageBitmap;
            break;
          case "posY":
            imageObj.posY = imageBitmap;
            break;
          case "posZ":
            imageObj.posZ = imageBitmap;
            break;
          case "negX":
            imageObj.negX = imageBitmap;
            break;
          case "negY":
            imageObj.negY = imageBitmap;
            break;
          case "negZ":
            imageObj.negZ = imageBitmap;
            break;
        }
        if (i === 0) {
          width = imageBitmap.width;
          height = imageBitmap.height;
        }
      }
      imageArgs.push(
        imageObj
      );
    }
    const [resourceHandle, sampler] = this.createCubeTexture(engine, mipLevelCount, imageArgs, width, height);
    return [resourceHandle, sampler, width, height];
  }
  /**
   * Loads RGB9_E5 PNG cubemap faces and uploads them as a native rgb9e5ufloat cube texture.
   * rgb9e5ufloat is 4 bytes per texel and filterable; the hardware converts the shared-exponent
   * values before filtering, so smooth prefiltered reflections do not band.
   */
  async OH(engine, baseUri, mipLevelCount, isNamePosNeg) {
    const faceNames = isNamePosNeg ? ["posx", "negx", "posy", "negy", "posz", "negz"] : ["right", "left", "top", "bottom", "front", "back"];
    const levels = [];
    let width = 0;
    let height = 0;
    for (let i = 0; i < mipLevelCount; i++) {
      const faces = [];
      for (const face of faceNames) {
        const url = `${baseUri}_${face}_${i}.RGB9_E5.PNG`;
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`Failed to load ${url}: ${response.status}`);
        }
        const png = await decodePngToRgba8(new Uint8Array(await response.arrayBuffer()));
        if (i === 0) {
          width = png.width;
          height = png.height;
        }
        faces.push(convertHdrpngRgb9E5ToNative(png.data, png.width * png.height));
      }
      levels.push(faces);
    }
    const gpuDevice = this.jH.gpuDevice;
    const cubemapTexture = gpuDevice.createTexture({
      dimension: "2d",
      size: [width, height, 6],
      format: "rgb9e5ufloat",
      mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
    });
    for (let i = 0; i < mipLevelCount; i++) {
      const mipWidth = Math.max(1, width >> i);
      const mipHeight = Math.max(1, height >> i);
      for (let face = 0; face < 6; face++) {
        gpuDevice.queue.writeTexture(
          { texture: cubemapTexture, mipLevel: i, origin: [0, 0, face] },
          levels[i][face],
          { bytesPerRow: mipWidth * 4, rowsPerImage: mipHeight },
          { width: mipWidth, height: mipHeight, depthOrArrayLayers: 1 }
        );
      }
    }
    const handle = this.gD(cubemapTexture);
    const sampler = new Sampler(engine, {
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
      minFilter: mipLevelCount === 1 ? TextureParameter.Linear : TextureParameter.LinearMipmapLinear,
      magFilter: TextureParameter.Linear,
      anisotropy: false
    });
    sampler.create();
    return [handle, sampler, width, height];
  }
  /**
   * Reads pixel data from a specific face of a cube texture.
   * Uses a shader-based approach to sample the cubemap and render to a 2D texture,
   * then copies the result to a buffer for CPU access.
   *
   * @param textureHandle - Handle to the cube texture
   * @param width - Width of the face texture
   * @param height - Height of the face texture
   * @param faceIndex - Index of the cube face (0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z)
   * @returns Promise resolving to the pixel data as a Uint8Array (RGBA format)
   */
  async getCubeTexturePixelData(textureHandle, width, height, faceIndex) {
    const gpuTexture = this.CH(textureHandle);
    const gpuDevice = this.jH.gpuDevice;
    const textureFormat = gpuTexture.format;
    const isHdrFormat = textureFormat.includes("float") || textureFormat === "rgb10a2unorm";
    const shaderCode = cubeTextureReadWgsl;
    const sampler = gpuDevice.createSampler({
      magFilter: "linear",
      minFilter: "linear"
    });
    const uniformBuffer = gpuDevice.createBuffer({
      size: 16,
      // Align to 16 bytes (2 i32 values = 8 bytes, padded to 16)
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    gpuDevice.queue.writeBuffer(uniformBuffer, 0, new Int32Array([faceIndex, isHdrFormat ? 1 : 0]));
    try {
      return await drawRgba8AndReadBack(gpuDevice, shaderCode, width, height, [
        { binding: 0, resource: gpuTexture.createView({ dimension: "cube" }) },
        { binding: 1, resource: sampler },
        { binding: 2, resource: { buffer: uniformBuffer } }
      ]);
    } finally {
      uniformBuffer.destroy();
    }
  }
};
export {
  WebGpuCubeTextures
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdwdS9XZWJHcHVDdWJlVGV4dHVyZXMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCBIRFJJbWFnZSBmcm9tICcuLi8uLi92ZW5kb3IvaGRycG5nLmpzJztcbmltcG9ydCB7IEhkcmlGb3JtYXQsIHR5cGUgSGRyaUZvcm1hdEVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0hkcmlGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IGNvbnZlcnRIZHJwbmdSZ2I5RTVUb05hdGl2ZSwgZGVjb2RlUG5nVG9SZ2JhOCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWlzYy9QbmdEZWNvZGVyJztcbmltcG9ydCB0eXBlIHsgRGlyZWN0VGV4dHVyZURhdGEgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IFNhbXBsZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHR5cGUgeyBDb3VudCwgU2l6ZSwgV2ViR1BVUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBwYWNrUmdiYVJvd3NGb3JVcGxvYWQgfSBmcm9tICcuL3BhY2tSZ2JhUm93c0ZvclVwbG9hZCc7XG5pbXBvcnQgeyBjdWJlVGV4dHVyZVJlYWRXZ3NsIH0gZnJvbSAnLi9XZWJHcHVDdWJlVGV4dHVyZVNoYWRlcnMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVEZXZpY2VXcmFwcGVyIH0gZnJvbSAnLi9XZWJHcHVEZXZpY2VXcmFwcGVyJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1UmVzb3VyY2UgfSBmcm9tICcuL1dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBkcmF3UmdiYThBbmRSZWFkQmFjayB9IGZyb20gJy4vV2ViR3B1VGV4dHVyZVJlYWRiYWNrJztcblxuLyoqXG4gKiBXaGF0IGBXZWJHcHVDdWJlVGV4dHVyZXNgIG5lZWRzIGZyb20gdGhlIHJlc291cmNlIHJlcG9zaXRvcnkgdGhhdCBvd25zIGl0LlxuICovXG5leHBvcnQgaW50ZXJmYWNlIFdlYkdwdUN1YmVUZXh0dXJlUmVzb3VyY2VzIHtcbiAgLyoqIFRoZSBkZXZpY2Ugd3JhcHBlciwgd2hpY2ggaXMgc2V0IHdoZW4gdGhlIHJlcG9zaXRvcnkgaXMgZ2l2ZW4gYSBkZXZpY2UuICovXG4gIGdldERldmljZVdyYXBwZXIoKTogV2ViR3B1RGV2aWNlV3JhcHBlciB8IHVuZGVmaW5lZDtcbiAgLyoqIFJlZ2lzdGVycyBhIFdlYkdQVSBvYmplY3QgYW5kIHJldHVybnMgaXRzIHJlc291cmNlIGhhbmRsZS4gKi9cbiAgcmVnaXN0ZXJSZXNvdXJjZShvYmo6IFdlYkdwdVJlc291cmNlKTogV2ViR1BVUmVzb3VyY2VIYW5kbGU7XG4gIC8qKiBSZXR1cm5zIHRoZSBXZWJHUFUgb2JqZWN0IG9mIGEgcmVzb3VyY2UgaGFuZGxlLiAqL1xuICBnZXRSZXNvdXJjZShoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogV2ViR3B1UmVzb3VyY2UgfCB1bmRlZmluZWQ7XG59XG5cbi8qKlxuICogQ3JlYXRlcyB0aGUgY3ViZSB0ZXh0dXJlcyBvZiB0aGUgV2ViR1BVIGJhY2tlbmQgKGZyb20gZGVjb2RlZCBpbWFnZXMgYW5kIGltYWdlIGZpbGVzKSBhbmQgcmVhZHMgdGhlaXIgZmFjZXMgYmFjay5cbiAqXG4gKiBPd25lZCBieSBgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5YCwgd2hpY2ggZXhwb3NlcyB0aGVzZSBvcGVyYXRpb25zIHRocm91Z2ggaXRzIHB1YmxpYyBtZXRob2RzLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR3B1Q3ViZVRleHR1cmVzIHtcbiAgcHJpdmF0ZSBfX3Jlc291cmNlczogV2ViR3B1Q3ViZVRleHR1cmVSZXNvdXJjZXM7XG5cbiAgY29uc3RydWN0b3IocmVzb3VyY2VzOiBXZWJHcHVDdWJlVGV4dHVyZVJlc291cmNlcykge1xuICAgIHRoaXMuX19yZXNvdXJjZXMgPSByZXNvdXJjZXM7XG4gIH1cblxuICBwcml2YXRlIGdldCBfX3dlYkdwdURldmljZVdyYXBwZXIoKTogV2ViR3B1RGV2aWNlV3JhcHBlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0RGV2aWNlV3JhcHBlcigpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3JlZ2lzdGVyUmVzb3VyY2Uob2JqOiBXZWJHcHVSZXNvdXJjZSk6IFdlYkdQVVJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5yZWdpc3RlclJlc291cmNlKG9iaik7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0UmVzb3VyY2UoaGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdwdVJlc291cmNlIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRSZXNvdXJjZShoYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIEN1YmVUZXh0dXJlXG4gICAqXG4gICAqIEBwYXJhbSBtaXBMZXZlbENvdW50XG4gICAqIEBwYXJhbSBpbWFnZXNcbiAgICogQHBhcmFtIHdpZHRoXG4gICAqIEBwYXJhbSBoZWlnaHRcbiAgICogQHJldHVybnMgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBjcmVhdGVDdWJlVGV4dHVyZShcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudCxcbiAgICBpbWFnZXM6IEFycmF5PHtcbiAgICAgIHBvc1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBwb3NZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1k6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICB9PixcbiAgICB3aWR0aDogU2l6ZSxcbiAgICBoZWlnaHQ6IFNpemVcbiAgKTogW251bWJlciwgU2FtcGxlcl0ge1xuICAgIGNvbnN0IG1pcG1hcHM6IChJbWFnZUJpdG1hcCB8IEhUTUxDYW52YXNFbGVtZW50KVtdW10gPSBbXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1pcExldmVsQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgaW1hZ2VCaXRtYXBzOiAoSW1hZ2VCaXRtYXAgfCBIVE1MQ2FudmFzRWxlbWVudClbXSA9IFtdO1xuICAgICAgaWYgKGltYWdlc1tpXS5wb3NYIGluc3RhbmNlb2YgSW1hZ2VCaXRtYXAgfHwgaW1hZ2VzWzBdLnBvc1ggaW5zdGFuY2VvZiBIVE1MQ2FudmFzRWxlbWVudCkge1xuICAgICAgICBpbWFnZUJpdG1hcHMucHVzaChpbWFnZXNbaV0ucG9zWCBhcyBhbnkpO1xuICAgICAgICBpbWFnZUJpdG1hcHMucHVzaChpbWFnZXNbaV0ubmVnWCBhcyBhbnkpO1xuICAgICAgICBpbWFnZUJpdG1hcHMucHVzaChpbWFnZXNbaV0ucG9zWSBhcyBhbnkpO1xuICAgICAgICBpbWFnZUJpdG1hcHMucHVzaChpbWFnZXNbaV0ubmVnWSBhcyBhbnkpO1xuICAgICAgICBpbWFnZUJpdG1hcHMucHVzaChpbWFnZXNbaV0ucG9zWiBhcyBhbnkpO1xuICAgICAgICBpbWFnZUJpdG1hcHMucHVzaChpbWFnZXNbaV0ubmVnWiBhcyBhbnkpO1xuICAgICAgfVxuICAgICAgbWlwbWFwcy5wdXNoKGltYWdlQml0bWFwcyk7XG4gICAgfVxuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgaXNIZHJMaW5lYXIgPSAobWlwbWFwc1swXVswXSBhcyBhbnkpPy5oZHJpRm9ybWF0ID09PSBIZHJpRm9ybWF0LkhEUl9MSU5FQVI7XG4gICAgLy8gQSAzMi1iaXQgZmxvYXQgdGV4dHVyZSBpcyBvbmx5IGZpbHRlcmFibGUgd2l0aCB0aGUgb3B0aW9uYWwgZmxvYXQzMi1maWx0ZXJhYmxlIGZlYXR1cmUuIFRoZVxuICAgIC8vIHRleHR1cmUgYmluZCBncm91cCBsYXlvdXRzIHVzZSB0aGUgZGVmYXVsdCBzYW1wbGVUeXBlICdmbG9hdCcsIHNvIG9uIGRldmljZXMgd2l0aG91dCB0aGVcbiAgICAvLyBmZWF0dXJlIChpT1MgU2FmYXJpKSBiaW5kaW5nIGFuIHJnYmEzMmZsb2F0IHRleHR1cmUgaXMgYSB2YWxpZGF0aW9uIGVycm9yIGFuZCBldmVyeSBkcmF3XG4gICAgLy8gdXNpbmcgaXQgaXMgZHJvcHBlZC4gSGFsZiBmbG9hdCBmaWx0ZXJpbmcgaXMgY29yZSBXZWJHUFUsIHNvIHVzZSBpdCBhcyB0aGUgZmFsbGJhY2suXG4gICAgY29uc3QgY3ViZW1hcEZvcm1hdDogR1BVVGV4dHVyZUZvcm1hdCA9IGlzSGRyTGluZWFyXG4gICAgICA/IGdwdURldmljZS5mZWF0dXJlcy5oYXMoJ2Zsb2F0MzItZmlsdGVyYWJsZScpXG4gICAgICAgID8gJ3JnYmEzMmZsb2F0J1xuICAgICAgICA6ICdyZ2JhMTZmbG9hdCdcbiAgICAgIDogJ3JnYmE4dW5vcm0nO1xuICAgIGNvbnN0IGN1YmVtYXBUZXh0dXJlID0gZ3B1RGV2aWNlLmNyZWF0ZVRleHR1cmUoe1xuICAgICAgZGltZW5zaW9uOiAnMmQnLFxuICAgICAgc2l6ZTogW3dpZHRoLCBoZWlnaHQsIDZdLFxuICAgICAgZm9ybWF0OiBjdWJlbWFwRm9ybWF0LFxuICAgICAgbWlwTGV2ZWxDb3VudDogbWlwTGV2ZWxDb3VudCxcbiAgICAgIHVzYWdlOiBHUFVUZXh0dXJlVXNhZ2UuVEVYVFVSRV9CSU5ESU5HIHwgR1BVVGV4dHVyZVVzYWdlLkNPUFlfRFNUIHwgR1BVVGV4dHVyZVVzYWdlLlJFTkRFUl9BVFRBQ0hNRU5ULFxuICAgIH0pO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtaXBMZXZlbENvdW50OyBpKyspIHtcbiAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgbWlwbWFwc1tpXS5sZW5ndGg7IGorKykge1xuICAgICAgICBjb25zdCBpbWFnZUJpdG1hcCA9IG1pcG1hcHNbaV1bal07XG4gICAgICAgIGlmICgoaW1hZ2VCaXRtYXAgYXMgYW55KS5oZHJpRm9ybWF0ID09PSBIZHJpRm9ybWF0LkhEUl9MSU5FQVIpIHtcbiAgICAgICAgICAvLyBIRFIgaW1hZ2UgaXMgMyBjaGFubmVscywgc28gd2UgbmVlZCB0byBjb252ZXJ0IGl0IHRvIDQgY2hhbm5lbHNcbiAgICAgICAgICBjb25zdCBuZXdGbG9hdDMyM0FycmF5ID0gbmV3IEZsb2F0MzJBcnJheShpbWFnZUJpdG1hcC53aWR0aCAqIGltYWdlQml0bWFwLmhlaWdodCAqIDQpO1xuICAgICAgICAgIGNvbnN0IGRhdGFGbG9hdCA9IChpbWFnZUJpdG1hcCBhcyBhbnkpLmRhdGFGbG9hdDtcbiAgICAgICAgICBjb25zdCBzaXplID0gaW1hZ2VCaXRtYXAud2lkdGggKiBpbWFnZUJpdG1hcC5oZWlnaHQ7XG4gICAgICAgICAgZm9yIChsZXQgayA9IDA7IGsgPCBzaXplOyBrKyspIHtcbiAgICAgICAgICAgIG5ld0Zsb2F0MzIzQXJyYXlbayAqIDRdID0gZGF0YUZsb2F0W2sgKiAzXTtcbiAgICAgICAgICAgIG5ld0Zsb2F0MzIzQXJyYXlbayAqIDQgKyAxXSA9IGRhdGFGbG9hdFtrICogMyArIDFdO1xuICAgICAgICAgICAgbmV3RmxvYXQzMjNBcnJheVtrICogNCArIDJdID0gZGF0YUZsb2F0W2sgKiAzICsgMl07XG4gICAgICAgICAgICBuZXdGbG9hdDMyM0FycmF5W2sgKiA0ICsgM10gPSAxLjA7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgY29uc3QgaXNGbG9hdDE2ID0gY3ViZW1hcEZvcm1hdCA9PT0gJ3JnYmExNmZsb2F0JztcbiAgICAgICAgICBjb25zdCBwYWNrZWQgPSBwYWNrUmdiYVJvd3NGb3JVcGxvYWQobmV3RmxvYXQzMjNBcnJheSwgaW1hZ2VCaXRtYXAud2lkdGgsIGltYWdlQml0bWFwLmhlaWdodCwgaXNGbG9hdDE2KTtcblxuICAgICAgICAgIGNvbnN0IGJ1ZmZlciA9IGdwdURldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgICAgICAgc2l6ZTogcGFja2VkLmRhdGEuYnl0ZUxlbmd0aCxcbiAgICAgICAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5DT1BZX1NSQyxcbiAgICAgICAgICAgIG1hcHBlZEF0Q3JlYXRpb246IHRydWUsXG4gICAgICAgICAgfSk7XG5cbiAgICAgICAgICBpZiAoaXNGbG9hdDE2KSB7XG4gICAgICAgICAgICBuZXcgVWludDE2QXJyYXkoYnVmZmVyLmdldE1hcHBlZFJhbmdlKCkpLnNldChwYWNrZWQuZGF0YSBhcyBVaW50MTZBcnJheSk7XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIG5ldyBGbG9hdDMyQXJyYXkoYnVmZmVyLmdldE1hcHBlZFJhbmdlKCkpLnNldChwYWNrZWQuZGF0YSBhcyBGbG9hdDMyQXJyYXkpO1xuICAgICAgICAgIH1cbiAgICAgICAgICBidWZmZXIudW5tYXAoKTtcblxuICAgICAgICAgIGNvbnN0IGNvbW1hbmRFbmNvZGVyID0gZ3B1RGV2aWNlLmNyZWF0ZUNvbW1hbmRFbmNvZGVyKCk7XG5cbiAgICAgICAgICBjb21tYW5kRW5jb2Rlci5jb3B5QnVmZmVyVG9UZXh0dXJlKFxuICAgICAgICAgICAge1xuICAgICAgICAgICAgICBidWZmZXI6IGJ1ZmZlcixcbiAgICAgICAgICAgICAgYnl0ZXNQZXJSb3c6IHBhY2tlZC5ieXRlc1BlclJvdyxcbiAgICAgICAgICAgICAgcm93c1BlckltYWdlOiBpbWFnZUJpdG1hcC5oZWlnaHQsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgeyB0ZXh0dXJlOiBjdWJlbWFwVGV4dHVyZSwgb3JpZ2luOiBbMCwgMCwgal0sIG1pcExldmVsOiBpIH0sXG4gICAgICAgICAgICBbaW1hZ2VCaXRtYXAud2lkdGgsIGltYWdlQml0bWFwLmhlaWdodCwgMV1cbiAgICAgICAgICApO1xuXG4gICAgICAgICAgY29uc3QgY29tbWFuZEJ1ZmZlciA9IGNvbW1hbmRFbmNvZGVyLmZpbmlzaCgpO1xuICAgICAgICAgIGdwdURldmljZS5xdWV1ZS5zdWJtaXQoW2NvbW1hbmRCdWZmZXJdKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBncHVEZXZpY2UucXVldWUuY29weUV4dGVybmFsSW1hZ2VUb1RleHR1cmUoXG4gICAgICAgICAgICB7IHNvdXJjZTogaW1hZ2VCaXRtYXAgfSxcbiAgICAgICAgICAgIHsgdGV4dHVyZTogY3ViZW1hcFRleHR1cmUsIG9yaWdpbjogWzAsIDAsIGpdLCBtaXBMZXZlbDogaSB9LFxuICAgICAgICAgICAgW2ltYWdlQml0bWFwLndpZHRoLCBpbWFnZUJpdG1hcC5oZWlnaHQsIDFdXG4gICAgICAgICAgKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IGhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGN1YmVtYXBUZXh0dXJlKTtcbiAgICBjb25zdCB3cmFwUyA9IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0O1xuICAgIGNvbnN0IHdyYXBUID0gVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQ7XG4gICAgY29uc3QgbWluRmlsdGVyID0gbWlwTGV2ZWxDb3VudCA9PT0gMSA/IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyIDogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXI7XG4gICAgY29uc3QgbWFnRmlsdGVyID0gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXI7XG5cbiAgICBjb25zdCBzYW1wbGVyID0gbmV3IFNhbXBsZXIoZW5naW5lLCB7IHdyYXBTLCB3cmFwVCwgbWluRmlsdGVyLCBtYWdGaWx0ZXIsIGFuaXNvdHJvcHk6IGZhbHNlIH0pO1xuICAgIHNhbXBsZXIuY3JlYXRlKCk7XG5cbiAgICByZXR1cm4gW2hhbmRsZSwgc2FtcGxlcl07XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlIEN1YmUgVGV4dHVyZSBmcm9tIGltYWdlIGZpbGVzLlxuICAgKiBAcGFyYW0gYmFzZVVyaSB0aGUgYmFzZSB1cmkgdG8gbG9hZCBpbWFnZXM7XG4gICAqIEBwYXJhbSBtaXBMZXZlbENvdW50IHRoZSBudW1iZXIgb2YgbWlwIGxldmVscyAoaW5jbHVkZSByb290IGxldmVsKS4gaWYgbm8gbWlwbWFwLCB0aGUgdmFsdWUgc2hvdWxkIGJlIDE7XG4gICAqIEByZXR1cm5zIHRoZSBXZWJHTFJlc291cmNlSGFuZGxlIGZvciB0aGUgZ2VuZXJhdGVkIEN1YmUgVGV4dHVyZVxuICAgKi9cbiAgYXN5bmMgY3JlYXRlQ3ViZVRleHR1cmVGcm9tRmlsZXMoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgYmFzZVVyaTogc3RyaW5nLFxuICAgIG1pcExldmVsQ291bnQ6IENvdW50LFxuICAgIGlzTmFtZVBvc05lZzogYm9vbGVhbixcbiAgICBoZHJpRm9ybWF0OiBIZHJpRm9ybWF0RW51bVxuICApIHtcbiAgICBpZiAoaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5SR0I5X0U1X1BORykge1xuICAgICAgcmV0dXJuIHRoaXMuX19jcmVhdGVDdWJlVGV4dHVyZVJnYjlFNUZyb21GaWxlcyhlbmdpbmUsIGJhc2VVcmksIG1pcExldmVsQ291bnQsIGlzTmFtZVBvc05lZyk7XG4gICAgfVxuICAgIGNvbnN0IGltYWdlQXJnczogQXJyYXk8e1xuICAgICAgcG9zWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1k6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBwb3NaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgIH0+ID0gW107XG4gICAgbGV0IHdpZHRoID0gMDtcbiAgICBsZXQgaGVpZ2h0ID0gMDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1pcExldmVsQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgbG9hZE9uZUxldmVsID0gKCkgPT4ge1xuICAgICAgICByZXR1cm4gbmV3IFByb21pc2U8SFRNTEltYWdlRWxlbWVudFtdIHwgSFRNTENhbnZhc0VsZW1lbnRbXT4oKHJlc29sdmUsIHJlamVjdCkgPT4ge1xuICAgICAgICAgIGxldCBsb2FkZWRDb3VudCA9IDA7XG4gICAgICAgICAgY29uc3QgaW1hZ2VzOiBIVE1MSW1hZ2VFbGVtZW50W10gPSBbXTtcbiAgICAgICAgICBsZXQgZXh0ZW5zaW9uID0gJy5qcGcnO1xuICAgICAgICAgIGlmIChoZHJpRm9ybWF0ID09PSBIZHJpRm9ybWF0LkhEUl9MSU5FQVIpIHtcbiAgICAgICAgICAgIGV4dGVuc2lvbiA9ICcuaGRyJztcbiAgICAgICAgICB9IGVsc2UgaWYgKGhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuUkdCRV9QTkcpIHtcbiAgICAgICAgICAgIGV4dGVuc2lvbiA9ICcuUkdCRS5QTkcnO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGxldCBwb3NYID0gJ19yaWdodF8nO1xuICAgICAgICAgIGxldCBuZWdYID0gJ19sZWZ0Xyc7XG4gICAgICAgICAgbGV0IHBvc1kgPSAnX3RvcF8nO1xuICAgICAgICAgIGxldCBuZWdZID0gJ19ib3R0b21fJztcbiAgICAgICAgICBsZXQgcG9zWiA9ICdfZnJvbnRfJztcbiAgICAgICAgICBsZXQgbmVnWiA9ICdfYmFja18nO1xuICAgICAgICAgIGlmIChpc05hbWVQb3NOZWcpIHtcbiAgICAgICAgICAgIHBvc1ggPSAnX3Bvc3hfJztcbiAgICAgICAgICAgIG5lZ1ggPSAnX25lZ3hfJztcbiAgICAgICAgICAgIHBvc1kgPSAnX3Bvc3lfJztcbiAgICAgICAgICAgIG5lZ1kgPSAnX25lZ3lfJztcbiAgICAgICAgICAgIHBvc1ogPSAnX3Bvc3pfJztcbiAgICAgICAgICAgIG5lZ1ogPSAnX25lZ3pfJztcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBjb25zdCBmYWNlcyA9IFtcbiAgICAgICAgICAgIFtiYXNlVXJpICsgcG9zWCArIGkgKyBleHRlbnNpb24sICdwb3NYJ10sXG4gICAgICAgICAgICBbYmFzZVVyaSArIG5lZ1ggKyBpICsgZXh0ZW5zaW9uLCAnbmVnWCddLFxuICAgICAgICAgICAgW2Jhc2VVcmkgKyBwb3NZICsgaSArIGV4dGVuc2lvbiwgJ3Bvc1knXSxcbiAgICAgICAgICAgIFtiYXNlVXJpICsgbmVnWSArIGkgKyBleHRlbnNpb24sICduZWdZJ10sXG4gICAgICAgICAgICBbYmFzZVVyaSArIHBvc1ogKyBpICsgZXh0ZW5zaW9uLCAncG9zWiddLFxuICAgICAgICAgICAgW2Jhc2VVcmkgKyBuZWdaICsgaSArIGV4dGVuc2lvbiwgJ25lZ1onXSxcbiAgICAgICAgICBdO1xuICAgICAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgZmFjZXMubGVuZ3RoOyBqKyspIHtcbiAgICAgICAgICAgIGNvbnN0IGZhY2UgPSBmYWNlc1tqXVsxXTtcbiAgICAgICAgICAgIGxldCBpbWFnZTogYW55O1xuICAgICAgICAgICAgaWYgKGhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuSERSX0xJTkVBUiB8fCBoZHJpRm9ybWF0ID09PSBIZHJpRm9ybWF0LlJHQjlfRTVfUE5HKSB7XG4gICAgICAgICAgICAgIGltYWdlID0gbmV3IEhEUkltYWdlKCk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICBpbWFnZSA9IG5ldyBJbWFnZSgpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaW1hZ2UuaGRyaUZvcm1hdCA9IGhkcmlGb3JtYXQ7XG5cbiAgICAgICAgICAgIChpbWFnZSBhcyBhbnkpLnNpZGUgPSBmYWNlO1xuICAgICAgICAgICAgKGltYWdlIGFzIGFueSkudXJpID0gZmFjZXNbal1bMF07XG4gICAgICAgICAgICBpbWFnZS5jcm9zc09yaWdpbiA9ICdBbm9ueW1vdXMnO1xuICAgICAgICAgICAgaW1hZ2Uub25sb2FkID0gKCkgPT4ge1xuICAgICAgICAgICAgICBsb2FkZWRDb3VudCsrO1xuICAgICAgICAgICAgICBpbWFnZXMucHVzaChpbWFnZSk7XG4gICAgICAgICAgICAgIGlmIChsb2FkZWRDb3VudCA9PT0gNikge1xuICAgICAgICAgICAgICAgIHJlc29sdmUoaW1hZ2VzKTtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfTtcbiAgICAgICAgICAgIGltYWdlLm9uZXJyb3IgPSAoKSA9PiB7XG4gICAgICAgICAgICAgIHJlamVjdCgoaW1hZ2UgYXMgYW55KS51cmkpO1xuICAgICAgICAgICAgfTtcbiAgICAgICAgICAgIGltYWdlLnNyYyA9IGZhY2VzW2pdWzBdO1xuICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICB9O1xuXG4gICAgICBsZXQgaW1hZ2VzOiBIVE1MSW1hZ2VFbGVtZW50W10gfCBIVE1MQ2FudmFzRWxlbWVudFtdO1xuICAgICAgdHJ5IHtcbiAgICAgICAgaW1hZ2VzID0gYXdhaXQgbG9hZE9uZUxldmVsKCk7XG4gICAgICB9IGNhdGNoIChfZSkge1xuICAgICAgICAvLyBUcnkgYWdhaW4gb25jZVxuICAgICAgICB0cnkge1xuICAgICAgICAgIGltYWdlcyA9IGF3YWl0IGxvYWRPbmVMZXZlbCgpO1xuICAgICAgICB9IGNhdGNoICh1cmkpIHtcbiAgICAgICAgICAvLyBHaXZlIHVwXG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoYGZhaWxlZCB0byBsb2FkICR7dXJpfWApO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBjb25zdCBpbWFnZUJpdG1hcHM6IEltYWdlQml0bWFwW10gfCBIVE1MQ2FudmFzRWxlbWVudFtdID0gW107XG4gICAgICBmb3IgKGNvbnN0IGltYWdlIG9mIGltYWdlcyEpIHtcbiAgICAgICAgaWYgKChpbWFnZSBhcyBhbnkpLmhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuSERSX0xJTkVBUikge1xuICAgICAgICAgIGltYWdlQml0bWFwcy5wdXNoKGltYWdlIGFzIGFueSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgYXdhaXQgKGltYWdlIGFzIGFueSkuZGVjb2RlKCk7XG4gICAgICAgICAgY29uc3QgaW1hZ2VCaXRtYXAgPSBhd2FpdCBjcmVhdGVJbWFnZUJpdG1hcChpbWFnZSk7XG4gICAgICAgICAgaW1hZ2VCaXRtYXBzLnB1c2goaW1hZ2VCaXRtYXAgYXMgYW55KTtcbiAgICAgICAgICAoaW1hZ2VCaXRtYXAgYXMgYW55KS5zaWRlID0gKGltYWdlIGFzIGFueSkuc2lkZTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgY29uc3QgaW1hZ2VPYmo6IHtcbiAgICAgICAgcG9zWD86IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgICBuZWdYPzogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIHBvc1k/OiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgbmVnWT86IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgICBwb3NaPzogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIG5lZ1o/OiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIH0gPSB7fTtcbiAgICAgIGZvciAoY29uc3QgaW1hZ2VCaXRtYXAgb2YgaW1hZ2VCaXRtYXBzKSB7XG4gICAgICAgIHN3aXRjaCAoKGltYWdlQml0bWFwIGFzIGFueSkuc2lkZSkge1xuICAgICAgICAgIGNhc2UgJ3Bvc1gnOlxuICAgICAgICAgICAgaW1hZ2VPYmoucG9zWCA9IGltYWdlQml0bWFwO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgICAgY2FzZSAncG9zWSc6XG4gICAgICAgICAgICBpbWFnZU9iai5wb3NZID0gaW1hZ2VCaXRtYXA7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlICdwb3NaJzpcbiAgICAgICAgICAgIGltYWdlT2JqLnBvc1ogPSBpbWFnZUJpdG1hcDtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgIGNhc2UgJ25lZ1gnOlxuICAgICAgICAgICAgaW1hZ2VPYmoubmVnWCA9IGltYWdlQml0bWFwO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgICAgY2FzZSAnbmVnWSc6XG4gICAgICAgICAgICBpbWFnZU9iai5uZWdZID0gaW1hZ2VCaXRtYXA7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlICduZWdaJzpcbiAgICAgICAgICAgIGltYWdlT2JqLm5lZ1ogPSBpbWFnZUJpdG1hcDtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICAgIGlmIChpID09PSAwKSB7XG4gICAgICAgICAgd2lkdGggPSBpbWFnZUJpdG1hcC53aWR0aDtcbiAgICAgICAgICBoZWlnaHQgPSBpbWFnZUJpdG1hcC5oZWlnaHQ7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGltYWdlQXJncy5wdXNoKFxuICAgICAgICBpbWFnZU9iaiBhcyB7XG4gICAgICAgICAgcG9zWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgbmVnWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgcG9zWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgbmVnWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgcG9zWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgICAgbmVnWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIH1cbiAgICAgICk7XG4gICAgfVxuICAgIGNvbnN0IFtyZXNvdXJjZUhhbmRsZSwgc2FtcGxlcl0gPSB0aGlzLmNyZWF0ZUN1YmVUZXh0dXJlKGVuZ2luZSwgbWlwTGV2ZWxDb3VudCwgaW1hZ2VBcmdzLCB3aWR0aCwgaGVpZ2h0KTtcbiAgICByZXR1cm4gW3Jlc291cmNlSGFuZGxlLCBzYW1wbGVyLCB3aWR0aCwgaGVpZ2h0XSBhcyBbbnVtYmVyLCBTYW1wbGVyLCBudW1iZXIsIG51bWJlcl07XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgUkdCOV9FNSBQTkcgY3ViZW1hcCBmYWNlcyBhbmQgdXBsb2FkcyB0aGVtIGFzIGEgbmF0aXZlIHJnYjllNXVmbG9hdCBjdWJlIHRleHR1cmUuXG4gICAqIHJnYjllNXVmbG9hdCBpcyA0IGJ5dGVzIHBlciB0ZXhlbCBhbmQgZmlsdGVyYWJsZTsgdGhlIGhhcmR3YXJlIGNvbnZlcnRzIHRoZSBzaGFyZWQtZXhwb25lbnRcbiAgICogdmFsdWVzIGJlZm9yZSBmaWx0ZXJpbmcsIHNvIHNtb290aCBwcmVmaWx0ZXJlZCByZWZsZWN0aW9ucyBkbyBub3QgYmFuZC5cbiAgICovXG4gIHByaXZhdGUgYXN5bmMgX19jcmVhdGVDdWJlVGV4dHVyZVJnYjlFNUZyb21GaWxlcyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBiYXNlVXJpOiBzdHJpbmcsXG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQsXG4gICAgaXNOYW1lUG9zTmVnOiBib29sZWFuXG4gICk6IFByb21pc2U8W251bWJlciwgU2FtcGxlciwgbnVtYmVyLCBudW1iZXJdPiB7XG4gICAgY29uc3QgZmFjZU5hbWVzID0gaXNOYW1lUG9zTmVnXG4gICAgICA/IFsncG9zeCcsICduZWd4JywgJ3Bvc3knLCAnbmVneScsICdwb3N6JywgJ25lZ3onXVxuICAgICAgOiBbJ3JpZ2h0JywgJ2xlZnQnLCAndG9wJywgJ2JvdHRvbScsICdmcm9udCcsICdiYWNrJ107XG4gICAgY29uc3QgbGV2ZWxzOiBVaW50MzJBcnJheVtdW10gPSBbXTtcbiAgICBsZXQgd2lkdGggPSAwO1xuICAgIGxldCBoZWlnaHQgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWlwTGV2ZWxDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBmYWNlczogVWludDMyQXJyYXlbXSA9IFtdO1xuICAgICAgZm9yIChjb25zdCBmYWNlIG9mIGZhY2VOYW1lcykge1xuICAgICAgICBjb25zdCB1cmwgPSBgJHtiYXNlVXJpfV8ke2ZhY2V9XyR7aX0uUkdCOV9FNS5QTkdgO1xuICAgICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGZldGNoKHVybCk7XG4gICAgICAgIGlmICghcmVzcG9uc2Uub2spIHtcbiAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYEZhaWxlZCB0byBsb2FkICR7dXJsfTogJHtyZXNwb25zZS5zdGF0dXN9YCk7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgcG5nID0gYXdhaXQgZGVjb2RlUG5nVG9SZ2JhOChuZXcgVWludDhBcnJheShhd2FpdCByZXNwb25zZS5hcnJheUJ1ZmZlcigpKSk7XG4gICAgICAgIGlmIChpID09PSAwKSB7XG4gICAgICAgICAgd2lkdGggPSBwbmcud2lkdGg7XG4gICAgICAgICAgaGVpZ2h0ID0gcG5nLmhlaWdodDtcbiAgICAgICAgfVxuICAgICAgICBmYWNlcy5wdXNoKGNvbnZlcnRIZHJwbmdSZ2I5RTVUb05hdGl2ZShwbmcuZGF0YSwgcG5nLndpZHRoICogcG5nLmhlaWdodCkpO1xuICAgICAgfVxuICAgICAgbGV2ZWxzLnB1c2goZmFjZXMpO1xuICAgIH1cblxuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG4gICAgY29uc3QgY3ViZW1hcFRleHR1cmUgPSBncHVEZXZpY2UuY3JlYXRlVGV4dHVyZSh7XG4gICAgICBkaW1lbnNpb246ICcyZCcsXG4gICAgICBzaXplOiBbd2lkdGgsIGhlaWdodCwgNl0sXG4gICAgICBmb3JtYXQ6ICdyZ2I5ZTV1ZmxvYXQnLFxuICAgICAgbWlwTGV2ZWxDb3VudCxcbiAgICAgIHVzYWdlOiBHUFVUZXh0dXJlVXNhZ2UuVEVYVFVSRV9CSU5ESU5HIHwgR1BVVGV4dHVyZVVzYWdlLkNPUFlfRFNULFxuICAgIH0pO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWlwTGV2ZWxDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBtaXBXaWR0aCA9IE1hdGgubWF4KDEsIHdpZHRoID4+IGkpO1xuICAgICAgY29uc3QgbWlwSGVpZ2h0ID0gTWF0aC5tYXgoMSwgaGVpZ2h0ID4+IGkpO1xuICAgICAgZm9yIChsZXQgZmFjZSA9IDA7IGZhY2UgPCA2OyBmYWNlKyspIHtcbiAgICAgICAgZ3B1RGV2aWNlLnF1ZXVlLndyaXRlVGV4dHVyZShcbiAgICAgICAgICB7IHRleHR1cmU6IGN1YmVtYXBUZXh0dXJlLCBtaXBMZXZlbDogaSwgb3JpZ2luOiBbMCwgMCwgZmFjZV0gfSxcbiAgICAgICAgICBsZXZlbHNbaV1bZmFjZV0sXG4gICAgICAgICAgeyBieXRlc1BlclJvdzogbWlwV2lkdGggKiA0LCByb3dzUGVySW1hZ2U6IG1pcEhlaWdodCB9LFxuICAgICAgICAgIHsgd2lkdGg6IG1pcFdpZHRoLCBoZWlnaHQ6IG1pcEhlaWdodCwgZGVwdGhPckFycmF5TGF5ZXJzOiAxIH1cbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBoYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShjdWJlbWFwVGV4dHVyZSk7XG4gICAgY29uc3Qgc2FtcGxlciA9IG5ldyBTYW1wbGVyKGVuZ2luZSwge1xuICAgICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0LFxuICAgICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuUmVwZWF0LFxuICAgICAgbWluRmlsdGVyOiBtaXBMZXZlbENvdW50ID09PSAxID8gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIgOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhck1pcG1hcExpbmVhcixcbiAgICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgICBhbmlzb3Ryb3B5OiBmYWxzZSxcbiAgICB9KTtcbiAgICBzYW1wbGVyLmNyZWF0ZSgpO1xuICAgIHJldHVybiBbaGFuZGxlLCBzYW1wbGVyLCB3aWR0aCwgaGVpZ2h0XSBhcyBbbnVtYmVyLCBTYW1wbGVyLCBudW1iZXIsIG51bWJlcl07XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgcGl4ZWwgZGF0YSBmcm9tIGEgc3BlY2lmaWMgZmFjZSBvZiBhIGN1YmUgdGV4dHVyZS5cbiAgICogVXNlcyBhIHNoYWRlci1iYXNlZCBhcHByb2FjaCB0byBzYW1wbGUgdGhlIGN1YmVtYXAgYW5kIHJlbmRlciB0byBhIDJEIHRleHR1cmUsXG4gICAqIHRoZW4gY29waWVzIHRoZSByZXN1bHQgdG8gYSBidWZmZXIgZm9yIENQVSBhY2Nlc3MuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBjdWJlIHRleHR1cmVcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSBmYWNlIHRleHR1cmVcbiAgICogQHBhcmFtIGZhY2VJbmRleCAtIEluZGV4IG9mIHRoZSBjdWJlIGZhY2UgKDA9K1gsIDE9LVgsIDI9K1ksIDM9LVksIDQ9K1osIDU9LVopXG4gICAqIEByZXR1cm5zIFByb21pc2UgcmVzb2x2aW5nIHRvIHRoZSBwaXhlbCBkYXRhIGFzIGEgVWludDhBcnJheSAoUkdCQSBmb3JtYXQpXG4gICAqL1xuICBhc3luYyBnZXRDdWJlVGV4dHVyZVBpeGVsRGF0YShcbiAgICB0ZXh0dXJlSGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGZhY2VJbmRleDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIGNvbnN0IGdwdVRleHR1cmUgPSB0aGlzLl9fZ2V0UmVzb3VyY2UodGV4dHVyZUhhbmRsZSkgYXMgR1BVVGV4dHVyZTtcbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuXG4gICAgLy8gRGV0ZXJtaW5lIGlmIHRleHR1cmUgaXMgSERSIChmbG9hdGluZy1wb2ludCBmb3JtYXQpIG9yIExEUlxuICAgIC8vIEhEUiB0ZXh0dXJlcyBuZWVkIHRvbmUgbWFwcGluZyBhbmQgZ2FtbWEgY29ycmVjdGlvbiwgTERSIHRleHR1cmVzIHNob3VsZCBwYXNzIHRocm91Z2ggdW5jaGFuZ2VkXG4gICAgY29uc3QgdGV4dHVyZUZvcm1hdCA9IGdwdVRleHR1cmUuZm9ybWF0O1xuICAgIC8vIEhEUiBmb3JtYXRzOiBmbG9hdGluZy1wb2ludCBmb3JtYXRzIChyMTZmbG9hdCwgcmcxNmZsb2F0LCByZ2JhMTZmbG9hdCwgcjMyZmxvYXQsIHJnMzJmbG9hdCwgcmdiYTMyZmxvYXQsIHJnMTFiMTB1ZmxvYXQpXG4gICAgLy8gYW5kIHJnYjEwYTJ1bm9ybSB3aGljaCBoYXMgaGlnaGVyIHByZWNpc2lvbiBvZnRlbiB1c2VkIGZvciBIRFIuXG4gICAgLy8gTm90ZTogRG8gTk9UIG1hdGNoIGludGVnZXIgZm9ybWF0cyBsaWtlIHJnYmExNnVpbnQsIHJnYmExNnNpbnQsIHJnYmEzMnVpbnQsIHJnYmEzMnNpbnRcbiAgICBjb25zdCBpc0hkckZvcm1hdCA9IHRleHR1cmVGb3JtYXQuaW5jbHVkZXMoJ2Zsb2F0JykgfHwgdGV4dHVyZUZvcm1hdCA9PT0gJ3JnYjEwYTJ1bm9ybSc7XG5cbiAgICAvLyBTaGFkZXIgdGhhdCBzYW1wbGVzIG9uZSBmYWNlIG9mIHRoZSBjdWJlbWFwXG4gICAgY29uc3Qgc2hhZGVyQ29kZSA9IGN1YmVUZXh0dXJlUmVhZFdnc2w7XG5cbiAgICAvLyBDcmVhdGUgc2FtcGxlclxuICAgIGNvbnN0IHNhbXBsZXIgPSBncHVEZXZpY2UuY3JlYXRlU2FtcGxlcih7XG4gICAgICBtYWdGaWx0ZXI6ICdsaW5lYXInLFxuICAgICAgbWluRmlsdGVyOiAnbGluZWFyJyxcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSB1bmlmb3JtIGJ1ZmZlciBmb3IgZmFjZSBpbmRleCBhbmQgSERSIGZsYWdcbiAgICBjb25zdCB1bmlmb3JtQnVmZmVyID0gZ3B1RGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBzaXplOiAxNiwgLy8gQWxpZ24gdG8gMTYgYnl0ZXMgKDIgaTMyIHZhbHVlcyA9IDggYnl0ZXMsIHBhZGRlZCB0byAxNilcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5VTklGT1JNIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QsXG4gICAgfSk7XG4gICAgZ3B1RGV2aWNlLnF1ZXVlLndyaXRlQnVmZmVyKHVuaWZvcm1CdWZmZXIsIDAsIG5ldyBJbnQzMkFycmF5KFtmYWNlSW5kZXgsIGlzSGRyRm9ybWF0ID8gMSA6IDBdKSk7XG5cbiAgICB0cnkge1xuICAgICAgcmV0dXJuIGF3YWl0IGRyYXdSZ2JhOEFuZFJlYWRCYWNrKGdwdURldmljZSwgc2hhZGVyQ29kZSwgd2lkdGgsIGhlaWdodCwgW1xuICAgICAgICB7IGJpbmRpbmc6IDAsIHJlc291cmNlOiBncHVUZXh0dXJlLmNyZWF0ZVZpZXcoeyBkaW1lbnNpb246ICdjdWJlJyB9KSB9LFxuICAgICAgICB7IGJpbmRpbmc6IDEsIHJlc291cmNlOiBzYW1wbGVyIH0sXG4gICAgICAgIHsgYmluZGluZzogMiwgcmVzb3VyY2U6IHsgYnVmZmVyOiB1bmlmb3JtQnVmZmVyIH0gfSxcbiAgICAgIF0pO1xuICAgIH0gZmluYWxseSB7XG4gICAgICB1bmlmb3JtQnVmZmVyLmRlc3Ryb3koKTtcbiAgICB9XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxPQUFPLGNBQWM7QUFDckIsU0FBUyxrQkFBdUM7QUFDaEQsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyxjQUFjO0FBQ3ZCLFNBQVMsNkJBQTZCLHdCQUF3QjtBQUc5RCxTQUFTLGVBQWU7QUFFeEIsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUywyQkFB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LEVBQUUsT0FBTyxVQUFVLFFBQVEsV0FBVyxvQkFBb0IsRUFBRTtBQUFBLFFBQzlEO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFFQSxVQUFNLFNBQVMsS0FBS0MsR0FBbUIsY0FBYztBQUNyRCxVQUFNLFVBQVUsSUFBSSxRQUFRLFFBQVE7QUFBQSxNQUNsQyxPQUFPLGlCQUFpQjtBQUFBLE1BQ3hCLE9BQU8saUJBQWlCO0FBQUEsTUFDeEIsV0FBVyxrQkFBa0IsSUFBSSxpQkFBaUIsU0FBUyxpQkFBaUI7QUFBQSxNQUM1RSxXQUFXLGlCQUFpQjtBQUFBLE1BQzVCLFlBQVk7QUFBQSxJQUNkLENBQUM7QUFDRCxZQUFRLE9BQU87QUFDZixXQUFPLENBQUMsUUFBUSxTQUFTLE9BQU8sTUFBTTtBQUFBLEVBQ3hDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBYUEsTUFBTSx3QkFDSixlQUNBLE9BQ0EsUUFDQSxXQUNxQjtBQUNyQixVQUFNLGFBQWEsS0FBS0MsR0FBYyxhQUFhO0FBQ25ELFVBQU0sWUFBWSxLQUFLRixHQUF1QjtBQUk5QyxVQUFNLGdCQUFnQixXQUFXO0FBSWpDLFVBQU0sY0FBYyxjQUFjLFNBQVMsT0FBTyxLQUFLLGtCQUFrQjtBQUd6RSxVQUFNLGFBQWE7QUFHbkIsVUFBTSxVQUFVLFVBQVUsY0FBYztBQUFBLE1BQ3RDLFdBQVc7QUFBQSxNQUNYLFdBQVc7QUFBQSxJQUNiLENBQUM7QUFHRCxVQUFNLGdCQUFnQixVQUFVLGFBQWE7QUFBQSxNQUMzQyxNQUFNO0FBQUE7QUFBQSxNQUNOLE9BQU8sZUFBZSxVQUFVLGVBQWU7QUFBQSxJQUNqRCxDQUFDO0FBQ0QsY0FBVSxNQUFNLFlBQVksZUFBZSxHQUFHLElBQUksV0FBVyxDQUFDLFdBQVcsY0FBYyxJQUFJLENBQUMsQ0FBQyxDQUFDO0FBRTlGLFFBQUk7QUFDRixhQUFPLE1BQU0scUJBQXFCLFdBQVcsWUFBWSxPQUFPLFFBQVE7QUFBQSxRQUN0RSxFQUFFLFNBQVMsR0FBRyxVQUFVLFdBQVcsV0FBVyxFQUFFLFdBQVcsT0FBTyxDQUFDLEVBQUU7QUFBQSxRQUNyRSxFQUFFLFNBQVMsR0FBRyxVQUFVLFFBQVE7QUFBQSxRQUNoQyxFQUFFLFNBQVMsR0FBRyxVQUFVLEVBQUUsUUFBUSxjQUFjLEVBQUU7QUFBQSxNQUNwRCxDQUFDO0FBQUEsSUFDSCxVQUFFO0FBQ0Esb0JBQWMsUUFBUTtBQUFBLElBQ3hCO0FBQUEsRUFDRjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX3Jlc291cmNlcyIsICJfX3dlYkdwdURldmljZVdyYXBwZXIiLCAiX19yZWdpc3RlclJlc291cmNlIiwgIl9fZ2V0UmVzb3VyY2UiLCAiX19jcmVhdGVDdWJlVGV4dHVyZVJnYjlFNUZyb21GaWxlcyIsICJpbWFnZXMiXQp9Cg==
